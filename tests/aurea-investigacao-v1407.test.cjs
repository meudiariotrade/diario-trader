const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const inv = require('../src/shared/aurea-investigacao-v1407.js');

const ROOT = path.resolve(__dirname, '..');
const cvmReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8'));
const secReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-fundamentos.json'), 'utf8'));

// Universo real carregado diretamente dos arquivos públicos do repositório
const universoReal = inv.normalizarUniversoQuant({
  cvm: cvmReal,
  sec: secReal,
  screenerBR: [
    { ticker: 'WEGE3', pl: 31.5, pvp: 10.2, roic: 33.4, dy: 1.5, preco: 52.4, fcf: 3800000000 },
    { ticker: 'ITUB4', pl: 8.9, pvp: 1.7, roic: 18.0, dy: 6.8, preco: 34.1 },
    { ticker: 'BBAS3', pl: 4.8, pvp: 0.9, roic: 17.5, dy: 9.2, preco: 28.5 },
  ],
  screenerUS: [
    { ticker: 'MSFT', nome: 'Microsoft Corp.', setor: 'Technology', roe: 36.2, roic: 26.5, pl: 32.0, pvp: 11.4, margemLiquida: 35.8, preco: 430.0, dividaPl: 0.28 },
    { ticker: 'AAPL', nome: 'Apple Inc.', setor: 'Technology', roe: 145.0, roic: 52.0, pl: 31.2, pvp: 45.0, margemLiquida: 26.4, preco: 235.0, dividaPl: 1.45 },
  ],
});

test('1. Cobertura real BR (CVM) + EUA (SEC) sem inflar cobertura global', () => {
  assert.ok(universoReal.cobertura.total_br >= 400, 'Deve carregar >400 tickers B3 da CVM');
  assert.ok(universoReal.cobertura.total_us >= 500, 'Deve carregar >500 tickers EUA da SEC');
  assert.deepEqual(universoReal.cobertura.mercados_suportados, ['BR', 'US']);
  assert.match(universoReal.cobertura.limitacao_cobertura, /Europa|Ásia|exclusivamente Brasil/i);
});

test('2. Filtros progressivos acumulam critérios sem perder os anteriores', () => {
  let d = inv.criarDossie({ cobertura: universoReal.cobertura });

  // Etapa 1: Brasil + EUA com lucro crescente
  let r1 = inv.executarEtapaInvestigacao(
    d,
    'Quero encontrar empresas brasileiras e americanas com crescimento recorrente dos lucros nos últimos 5 anos',
    universoReal
  );
  d = r1.dossie;
  assert.equal(d.filtros_ativos.length, 2);
  const n1 = d.encontradas.length;
  assert.ok(n1 > 10, `Esperado >10 empresas na etapa 1, veio ${n1}`);
  assert.ok(d.encontradas.some((e) => e.mercado === 'BR'), 'Deve incluir empresas BR');
  assert.ok(d.encontradas.some((e) => e.mercado === 'US'), 'Deve incluir empresas US');

  // Etapa 2: adicionar ROE > 15% mantendo os anteriores
  let r2 = inv.executarEtapaInvestigacao(d, 'Mantenha apenas empresas com ROE acima de 15%', universoReal);
  d = r2.dossie;
  assert.equal(d.filtros_ativos.length, 3);
  assert.ok(d.encontradas.length <= n1, 'Lista deve afunilar progressivamente');
  assert.ok(d.encontradas.every((e) => e.roe >= 15), 'Todas devem ter ROE >= 15%');

  // Etapa 3: adicionar baixa dívida mantendo os 3 anteriores
  let r3 = inv.executarEtapaInvestigacao(d, 'Agora filtre apenas empresas com baixa dívida', universoReal);
  d = r3.dossie;
  assert.equal(d.filtros_ativos.length, 4);
  assert.ok(d.encontradas.length <= r2.dossie.encontradas.length);
  assert.equal(d.historico_etapas.length, 3);
});

test('3. Remover filtro específico preserva demais critérios e registra histórico', () => {
  let d = inv.criarDossie({ cobertura: universoReal.cobertura });
  d = inv.executarEtapaInvestigacao(d, 'Empresas brasileiras com ROE acima de 15% e baixa dívida', universoReal).dossie;
  const antes = d.encontradas.length;
  assert.ok(d.filtros_ativos.some((f) => f.id === 'divida_baixa'));

  d = inv.removerFiltroPorId(d, 'divida_baixa', universoReal);
  assert.ok(!d.filtros_ativos.some((f) => f.id === 'divida_baixa'));
  assert.ok(d.filtros_ativos.some((f) => f.id === 'roe_min'), 'ROE deve continuar ativo');
  assert.ok(d.filtros_ativos.some((f) => f.id === 'mercado'), 'Mercado BR deve continuar ativo');
  assert.ok(d.encontradas.length >= antes);
  assert.equal(d.filtros_removidos.length, 1);
});

test('4. Desfazer último filtro e restaurar etapa anterior funcionam com precisão', () => {
  let d = inv.criarDossie({ cobertura: universoReal.cobertura });
  d = inv.executarEtapaInvestigacao(d, 'Empresas brasileiras com ROE acima de 15%', universoReal).dossie;
  const nEtapa1 = d.encontradas.length;

  d = inv.executarEtapaInvestigacao(d, 'Apenas com margens melhorando e baixa dívida', universoReal).dossie;
  assert.ok(d.encontradas.length <= nEtapa1);

  // Desfazer volta à etapa 1
  d = inv.executarEtapaInvestigacao(d, 'desfazer', universoReal).dossie;
  assert.equal(d.encontradas.length, nEtapa1);

  // Adicionar nova etapa e restaurar etapa 0 explicitamente
  d = inv.executarEtapaInvestigacao(d, 'Apenas setor energia', universoReal).dossie;
  const restaurado = inv.restaurarEtapaDossie(d, 0, universoReal);
  assert.equal(restaurado.encontradas.length, nEtapa1);
  assert.equal(restaurado.historico_etapas.length, 1);
});

test('5. Empresas eliminadas registram motivo explícito e separam dado indisponível', () => {
  let d = inv.criarDossie({ cobertura: universoReal.cobertura });
  d = inv.executarEtapaInvestigacao(d, 'Empresas brasileiras e americanas com ROIC acima de 12%', universoReal).dossie;
  assert.ok(d.eliminadas.length > 0);
  assert.ok(d.eliminadas_por_dado_ausente > 0, 'Deve contabilizar empresas sem ROIC como dado ausente');
  const semDado = d.eliminadas.find((e) => e.dado_ausente);
  assert.ok(semDado, 'Deve existir eliminada marcada com dado_ausente=true');
  assert.match(semDado.motivo, /DADO INDISPONÍVEL/);
});

test('6. Persistência de múltiplos dossiês sobrevive fechar/reabrir o app', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  let d1 = inv.criarDossie({ perguntaOriginal: 'Investigação BR Dividendos', cobertura: universoReal.cobertura });
  d1 = inv.executarEtapaInvestigacao(d1, 'Empresas brasileiras que pagam dividendos consistentes', universoReal).dossie;

  let d2 = inv.criarDossie({ perguntaOriginal: 'Investigação EUA Tech FCF', cobertura: universoReal.cobertura });
  d2 = inv.executarEtapaInvestigacao(d2, 'Empresas americanas com fluxo de caixa livre positivo', universoReal).dossie;

  assert.equal(inv.salvarDossies([d1, d2], mockStorage), true);

  // Simula recarga limpa do app
  const recarregados = inv.carregarDossies(mockStorage);
  assert.equal(recarregados.length, 2);
  assert.equal(recarregados[0].id, d1.id);
  assert.equal(recarregados[1].id, d2.id);
  assert.equal(recarregados[0].filtros_ativos.length, d1.filtros_ativos.length);
  assert.ok(recarregados[0].encontradas.length > 0);
  assert.ok(recarregados[1].encontradas.length > 0);
});

test('7. Matriz de Evidências distingue status oficiais e metadados obrigatórios', () => {
  const wege = universoReal.empresas.find((e) => e.ticker === 'WEGE3' && e.mercado === 'BR');
  assert.ok(wege, 'WEGE3 deve existir na base real CVM');
  const matrizBR = inv.construirMatrizEvidencias(wege);
  assert.ok(matrizBR.length >= 8);
  const statuses = new Set(matrizBR.map((m) => m.status));
  assert.ok(statuses.has(inv.STATUS_EVIDENCIA.CONFIRMADO));
  for (const row of matrizBR) {
    assert.ok(row.indicador && row.periodo && row.fonte && row.data && row.status && row.metodologia);
  }

  const msft = universoReal.empresas.find((e) => e.ticker === 'MSFT' && e.mercado === 'US');
  assert.ok(msft, 'MSFT deve existir na base real SEC');
  const matrizUS = inv.construirMatrizEvidencias(msft);
  const lucroUS = matrizUS.find((m) => /lucro|eps/i.test(m.indicador));
  assert.equal(lucroUS.status, inv.STATUS_EVIDENCIA.INCOMPLETO, 'SEC compacto deve declarar série 5a como DADO INCOMPLETO');
});

test('8. Relatório comparativo separa as 5 dimensões e perguntas contextuais não repetem filtros ativos', () => {
  let d = inv.criarDossie({ cobertura: universoReal.cobertura });
  d = inv.executarEtapaInvestigacao(d, 'Empresas brasileiras com ROE acima de 15% e baixa dívida', universoReal).dossie;

  assert.ok(d.relatorio_comparativo.length > 0);
  const item = d.relatorio_comparativo[0];
  assert.ok(item.qualidade_empresa);
  assert.ok(item.qualidade_financeira);
  assert.ok(item.preco_acao);
  assert.ok(item.potencial_crescimento);
  assert.ok(item.atratividade);

  // Perguntas sugeridas NÃO devem sugerir "ROE" nem "baixa dívida" novamente
  for (const p of d.perguntas_abertas) {
    assert.ok(!/roe acima de 15/i.test(p), `Não deveria repetir filtro ROE: ${p}`);
    assert.ok(!/baixa d[ií]vida/i.test(p), `Não deveria repetir filtro dívida: ${p}`);
  }
});

test('9. Backend: seleção seletiva de especialistas, debate com divergência e fallback determinístico na falha da IA', async () => {
  const mod = await import('../cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');

  // 9a) Seleção seletiva (não aciona os 8 especialistas sem necessidade)
  const esp1 = mod.selecionarEspecialistasV1407({
    pergunta: 'Empresas brasileiras com lucro crescente e margens altas',
    estagio: 'triagem',
    finalistas: [{ ticker: 'WEGE3', mercado: 'BR' }],
  });
  assert.ok(esp1.length >= 2 && esp1.length <= 5, `Esperado 2–5 especialistas, veio ${esp1.length}`);
  assert.ok(esp1.includes('graham'));
  assert.ok(esp1.includes('munger'));
  assert.ok(!esp1.includes('dow'), 'Não deve acionar Dow sem pedido educacional');

  // 9b) Debate simulado com divergência explícita e contestação de Munger
  const mockReq = new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-investigacao', {
    method: 'POST',
    headers: {
      Origin: 'https://meudiariotrade.github.io',
      'Content-Type': 'application/json',
      Authorization: 'Bearer fake-token',
    },
    body: JSON.stringify({
      pergunta: 'Comparar WEGE3 e MSFT em qualidade e valuation',
      estagio: 'final',
      filtros: [{ id: 'roe_min', campo: 'roe', label: 'ROE >= 15%' }],
      finalistas: [
        { ticker: 'WEGE3', mercado: 'BR', roe: 32, pl: 31.5 },
        { ticker: 'MSFT', mercado: 'US', roe: 36.2, pl: 32.0 },
      ],
    }),
  });

  const respOk = await mod.investigacaoAureaV1407(
    mockReq,
    {},
    {
      auth: async () => 'user-test-1',
      generate: async () => ({
        model: 'gemini-test-mock',
        text: JSON.stringify({
          resultado: {
            sintese_aurea: 'Ambas mostram alta qualidade operacional, mas negociam acima de 31x P/L.',
            pareceres: [
              { id: 'graham', foco: 'Valuation', leitura: 'P/L acima de 31x reduz margem de segurança imediata.', evidencias_citadas: ['WEGE3 P/L 31,5x'], lacunas: [] },
              { id: 'munger', foco: 'Inversão', leitura: 'Qualidade excelente, mas risco de compressão de múltiplos se o crescimento desacelerar.', evidencias_citadas: ['MSFT P/L 32,0x'], lacunas: [] },
            ],
            contestacao_munger: {
              tese_mais_fragil: 'Assumir que múltiplos acima de 30x se sustentam indefinidamente.',
              riscos_ocultos: ['Desaceleração de capex em nuvem ou indústria'],
              condicao_invalidacao: 'Queda de margem operacional por dois trimestres seguidos.',
            },
            concordancias: ['ROE acima de 30% nas duas candidatas.'],
            divergencias: [
              {
                tema: 'Preço vs Qualidade',
                lado_a: 'Graham: múltiplo exige cautela',
                lado_b: 'Helmer: fosso estrutural justifica prêmio parcial',
                resumo: 'Tensão clássica entre margem de segurança no múltiplo e durabilidade do fosso.',
              },
            ],
            riscos_nao_resolvidos: ['Câmbio BRL/USD na comparação direta.'],
            comparativo_dimensoes: [],
            perguntas_sugeridas: ['Filtrar apenas empresas com P/L abaixo de 20x?'],
          },
        }),
      }),
    }
  );
  assert.equal(respOk.status, 200);
  const dataOk = await respOk.json();
  assert.equal(dataOk.ok, true);
  assert.equal(dataOk.fallback_deterministico, false);
  assert.equal(dataOk.resultado.divergencias.length, 1);
  assert.ok(dataOk.resultado.contestacao_munger.tese_mais_fragil.length > 10);

  // 9c) Fallback determinístico quando provedores de IA falham (simulado)
  const mockReqFail = new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-investigacao', {
    method: 'POST',
    headers: {
      Origin: 'https://meudiariotrade.github.io',
      'Content-Type': 'application/json',
      Authorization: 'Bearer fake-token',
    },
    body: JSON.stringify({
      pergunta: 'Analisar finalistas com IA offline',
      estagio: 'debate',
      finalistas: [{ ticker: 'WEGE3', mercado: 'BR', roe: 32, margem_liquida: 16.5 }],
    }),
  });
  const respFb = await mod.investigacaoAureaV1407(
    mockReqFail,
    {},
    {
      auth: async () => 'user-test-1',
      generate: async () => {
        throw new Error('Provider timeout');
      },
    }
  );
  assert.equal(respFb.status, 200);
  const dataFb = await respFb.json();
  assert.equal(dataFb.ok, true);
  assert.equal(dataFb.fallback_deterministico, true);
  assert.match(dataFb.resultado.rotulo_interpretacao, /DETERMINÍSTICO/);
});

test('10. Chat da Áurea: "Quais ações estão em crescimento recorrente?" ativa investigação real sem interferir em tickers/macro', () => {
  assert.equal(inv.ehPerguntaInvestigacaoChat('Quais ações estão em crescimento recorrente?'), true);
  assert.equal(inv.ehPerguntaInvestigacaoChat('Analise VALE3'), false);
  assert.equal(inv.ehPerguntaInvestigacaoChat('O que da agenda econômica ainda pode mexer no pregão?'), false);

  const d0 = inv.criarDossie({ cobertura: universoReal.cobertura });
  const { dossie, comando } = inv.executarEtapaInvestigacao(d0, 'Quais ações estão em crescimento recorrente?', universoReal);
  assert.equal(comando.acao, 'filtrar');
  assert.ok(dossie.encontradas.length > 10, 'Deve retornar empresas reais BR e EUA');

  const respChat = inv.montarRespostaChatAurea(dossie, comando);
  assert.match(respChat.titulo, /Triagem do Research/);
  assert.ok(respChat.explicacao.length >= 5);
  assert.ok(respChat.o_que_observar.length >= 2);
});
