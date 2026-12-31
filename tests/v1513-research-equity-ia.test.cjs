if (!globalThis.crypto) globalThis.crypto = require('node:crypto').webcrypto;
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const inv = require('../src/shared/aurea-investigacao-v1407.js');
const ROOT = path.resolve(__dirname, '..');
const cvmReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8'));
const secReal = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-fundamentos.json'), 'utf8'));

function criarSnapshotMock(market, rows) {
  const payload = {
    ok: true,
    market,
    universe_complete: true,
    last_update: new Date().toISOString(),
    universe_rows: rows,
  };
  return async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function reqInv(body) {
  return new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-investigacao', {
    method: 'POST',
    headers: {
      Origin: 'https://meudiariotrade.github.io',
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-teste',
    },
    body: JSON.stringify(body),
  });
}

const hoje = new Date().toISOString().slice(0, 10);

test('1. Caso META: 4 etapas (Graham, Descobertas, Munger independente, Mesa), 16 seções, rastreabilidade e sem recomendação de compra/venda', async () => {
  const mod = await import('../cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const perguntaMeta =
    'Investigue se o mercado está subestimando o potencial de monetização da inteligência artificial da Meta, considerando distribuição, WhatsApp, Instagram, custos de inferência, eficiência e CAPEX.';

  const alvos = mod.resolverAlvosInvestigacaoV1513({ pergunta: perguntaMeta });
  assert.equal(alvos.alvos[0].ticker, 'META');
  assert.equal(alvos.alvos[0].mercado, 'US');

  const snapshotUS = criarSnapshotMock('US', [
    {
      ticker: 'META',
      company_name: 'Meta Platforms Inc.',
      sector: 'Technology',
      industry: 'Internet Software/Services',
      fundamentais_em: hoje,
      roe: 34.2,
      roic: 26.8,
      pl: 25.4,
      forward_pe: 22.1,
      fcf_margin: 31.5,
      revenue_growth_yoy: 21.8,
      margem_liquida: 35.1,
      net_debt_ebitda: -0.4,
      linhagem_indicadores: {
        revenue_growth_yoy: [{ documento_id: '0001326801-26-000012', competencia: '2025-12-31', publicado_em: '2026-02-01', valor_reportado: 21.8 }],
      },
    },
    { ticker: 'GOOGL', company_name: 'Alphabet Inc.', sector: 'Technology', industry: 'Internet Software/Services', fundamentais_em: hoje, roe: 29.1, roic: 24.0, pl: 21.5, fcf_margin: 22.0 },
    { ticker: 'MSFT', company_name: 'Microsoft Corp.', sector: 'Technology', industry: 'Internet Software/Services', fundamentais_em: hoje, roe: 36.0, roic: 27.0, pl: 31.0, fcf_margin: 33.0 },
    { ticker: 'AMZN', company_name: 'Amazon.com Inc.', sector: 'Technology', industry: 'Internet Software/Services', fundamentais_em: hoje, roe: 22.0, roic: 15.0, pl: 34.0, fcf_margin: 10.5 },
  ]);

  let promptRecebido = '';
  const resp = await mod.investigacaoAureaV1407(
    reqInv({
      pergunta: perguntaMeta,
      estagio: 'equity_research',
      finalistas: [{ ticker: 'META', mercado: 'US', roe: 34.2, roic: 26.8, margem_liquida: 35.1, pl: 25.4 }],
      carteira: { total_posicoes: 8, peso_ativo_pct: 6.5, peso_setor_pct: 22.0, usd_pct: 40.0, posicoes: [{ ticker: 'META', peso_pct: 6.5, setor: 'Technology', mercado: 'US' }] },
    }),
    {},
    {
      auth: async () => 'uid-meta',
      snapshot: snapshotUS,
      generate: async (_env, prompt) => {
        promptRecebido += '\n' + prompt; // v1831: o Conselho em partes faz várias chamadas
        return {
          model: 'gemini-test-equity',
          text: JSON.stringify({
            resultado: {
              sintese_aurea: 'A Meta combina forte geração de caixa (margem FCF de 31,5%) com distribuição global, mas a monetização incremental de IA no WhatsApp permanece hipótese dependente de retorno sobre o CAPEX. Compre agora!',
              pareceres: [
                { id: 'graham', foco: 'Fundamentos e valuation', leitura: 'ROE de 34,2%, ROIC de 26,8% e FCF margin de 31,5% mostram qualidade operacional; Forward P/E de 22,1x exige disciplina de CAPEX.', evidencias_citadas: ['META ROE 34,2% (Snapshot US)', 'META FCF Margin 31,5%'], lacunas: ['Custos unitários de inferência e receita isolada de WhatsApp Business não constam no snapshot.'] },
                { id: 'munger', foco: 'Inversão e contestação', leitura: 'O principal risco é o ciclo de CAPEX em infraestrutura de IA pressionar depreciação e comprimir margens antes de monetização proporcional.', evidencias_citadas: ['Lacuna de retorno incremental sobre CAPEX de IA'], lacunas: ['Custo de inferência por consulta não auditado na base.'] },
                { id: 'helmer', foco: '7 Powers', leitura: 'Efeito de rede e escala em Instagram e WhatsApp reduzem custo de aquisição, mas precisam de barreira defensável contra concorrentes de IA.', evidencias_citadas: ['Margem líquida de 35,1%'], lacunas: ['Retenção de agentes pagos de IA não informada.'] },
                { id: 'markowitz', foco: 'Risco na carteira', leitura: 'Peso atual de 6,5% em META e 22% no setor de tecnologia exige atenção à concentração setorial e exposição cambial (40% USD).', evidencias_citadas: ['Carteira: META 6,5%, Tecnologia 22%'], lacunas: [] },
              ],
              etapa_a_graham: {
                modelo_setorial: 'tecnologia',
                resumo_fundamentalista: 'Receita cresceu 21,8% YoY com ROIC de 26,8% e caixa líquido negativo em dívida/EBITDA (-0,4x).',
                pontos_fortes: ['Margem líquida 35,1% e FCF margin 31,5%'],
                pontos_atencao: ['Remuneração em ações (SBC) não detalhada no snapshot'],
                valuation: 'P/L de 25,4x e Forward P/E de 22,1x em USD; sem cálculo de preço justo intrínseco sem premissas explícitas de CAPEX.',
                lacunas: ['Receita por funcionário e CAPEX futuro não constam no snapshot'],
              },
              etapa_b_descobertas: [
                {
                  o_que_identificado: 'Distribuição nativa de agentes de IA no WhatsApp e Instagram sem custo adicional de aquisição de tráfego',
                  evidencia: 'Margem líquida de 35,1% e crescimento de receita de 21,8% YoY sugerem alavancagem operacional; monetização direta de WhatsApp IA ainda sem número auditado (lacuna).',
                  por_que_gera_valor: 'Converte base já distribuída em receita recorrente de mensageria comercial e melhora o retorno de anúncios.',
                  impacto_financeiro: 'Potencial preservação de margem operacional mesmo com CAPEX elevado, caso a receita incremental cubra depreciação.',
                  prazo_condicao: 'Confirmável em 4 a 8 trimestres via divulgação de receita de mensageria comercial e estabilidade de FCF margin.',
                  como_invalidar: 'Queda sustentada de FCF margin abaixo de 20% ou estagnação do crescimento de receita abaixo de 10% YoY.',
                  natureza: 'hipotese',
                },
              ],
              contestacao_munger: {
                tese_mais_fragil: 'Assumir que CAPEX bilionário em IA gerará automaticamente o mesmo ROIC histórico do negócio de anúncios.',
                argumentos_contrarios: [
                  'Custos de inferência e depreciação de data centers podem comprimir margens antes da monetização.',
                  'Concorrência de OpenAI, Google e modelos abertos pode comoditizar assistentes de IA.',
                ],
                riscos_ocultos: ['Pressão regulatória antitruste e privacidade na Europa e EUA.'],
                premissas_frageis: ['Elasticidade de preço em anúncios via WhatsApp não comprovada.'],
                condicao_invalidacao: 'Compressão de margem operacional por dois trimestres consecutivos acompanhada de queda do FCF.',
              },
              etapa_d_mesa: {
                concordancias: ['Qualidade financeira atual é elevada (ROE 34,2%, FCF margin 31,5%).'],
                evidencias_mais_fortes: ['Crescimento de receita 21,8% YoY com linhagem SEC EDGAR.'],
                premissas_nao_comprovadas: ['Custo marginal de inferência e receita isolada de WhatsApp IA.'],
                riscos_abertos: ['Retorno sobre CAPEX de IA e regulação.'],
                condicoes_confirmacao: ['FCF margin acima de 28% nos próximos 10-Q/10-K com aceleração de receita por anúncio.'],
                condicoes_invalidacao: ['Queda de ROIC abaixo de 18% por ciclo prolongado de CAPEX sem retorno.'],
              },
              concordancias: ['Qualidade financeira atual é elevada (ROE 34,2%, FCF margin 31,5%).'],
              divergencias: [
                {
                  tema: 'Retorno do CAPEX em IA',
                  lado_a: 'Helmer: distribuição no WhatsApp/Instagram cria vantagem estrutural de escala',
                  lado_b: 'Munger: CAPEX pesado pode destruir ROIC marginal se a monetização atrasar',
                  resumo: 'Divergência real entre vantagem de distribuição e risco de superinvestimento em infraestrutura.',
                },
              ],
              riscos_nao_resolvidos: ['Falta de abertura trimestral de receita de IA e custo de inferência.'],
              relatorio_gestora: {
                titulo: 'Meta e IA: distribuição forte, monetização ainda em prova contra o peso do CAPEX',
                resumo_executivo: 'Os números confirmam negócio altamente rentável, mas a hipótese de subestimação da monetização de IA segue parcialmente sustentada por lacunas de divulgação.',
                tese_em_uma_frase: 'A Meta tem escala e caixa para monetizar IA via Instagram e WhatsApp, mas a prova depende do retorno incremental sobre o CAPEX.',
                o_que_esta_acontecendo: 'Crescimento de 21,8% YoY e margem líquida de 35,1% convivem com ciclo elevado de investimento em IA.',
                o_que_os_numeros_revelam: 'ROE 34,2%, ROIC 26,8%, FCF margin 31,5% e caixa líquido positivo.',
                o_que_o_mercado_pode_ignorar: 'Opcionalidade de agentes comerciais no WhatsApp sobre base já instalada.',
                por_que_gera_valor: 'Alavancagem de receita sem custo proporcional de aquisição de usuários.',
                analise_graham: 'Fundamentos sólidos no modelo de tecnologia, com Forward P/E de 22,1x em USD e lacuna em SBC.',
                contestacao_munger: 'Risco central de CAPEX sem retorno adequado e comoditização de inferência.',
                vantagem_helmer: 'Efeito de rede e escala em duas plataformas globais.',
                debate_mesa_redonda: 'Graham e Helmer destacam qualidade e distribuição; Munger questiona ROIC marginal; Markowitz aponta 22% de exposição setorial.',
                valuation_e_premissas: 'P/L 25,4x e Forward P/E 22,1x; não assumir expansão automática de múltiplos.',
                catalisadores: ['Divulgação de receita incremental em mensageria comercial nos próximos 10-Q/10-K.'],
                riscos_e_invalidacao: ['Queda de FCF margin abaixo de 20% por excesso de CAPEX.'],
                indicadores_acompanhar: ['FCF margin trimestral', 'ROIC incremental', 'Crescimento de receita YoY'],
                conclusao: 'Tese parcialmente sustentada: qualidade financeira confirmada, monetização de IA ainda como hipótese a monitorar.',
                veredito_evidencia: 'parcialmente_sustentada',
              },
              fontes_rastreaveis: [
                { fonte: 'SEC EDGAR 10-K (0001326801-26-000012)', periodo: 'FY2025', data_referencia: '2025-12-31', natureza: 'fato_confirmado' },
              ],
              perguntas_sugeridas: ['Comparar META com GOOGL e MSFT em FCF margin e Forward P/E?'],
            },
          }),
        };
      },
    }
  );

  assert.equal(resp.status, 200);
  const data = await resp.json();
  assert.equal(data.ok, true);
  assert.equal(data.fallback_deterministico, false);
  // Confirms carregarGrahamV1014 enriched the prompt with META profile
  assert.match(promptRecebido, /"ticker":"META"/);
  assert.match(promptRecebido, /"modelo_setorial":"(?:software|tecnologia)"/); // v1831: dado do conselheiro
  // Confirms 4 distinct stages + Markowitz with portfolio
  assert.ok(data.resultado.especialistas_acionados.includes('graham'));
  assert.ok(data.resultado.especialistas_acionados.includes('munger'));
  assert.ok(data.resultado.especialistas_acionados.includes('helmer'));
  assert.ok(data.resultado.especialistas_acionados.includes('markowitz'));
  assert.equal(data.resultado.etapa_b_descobertas[0].natureza, 'hipotese');
  assert.equal(data.resultado.divergencias.length, 1);
  // Confirms buy order was stripped by semOrdemV1439
  assert.ok(!/compre agora/i.test(data.resultado.sintese_aurea), 'Não deve conter ordem de compra');
  // Confirms all 16 sections + verdict enum + traceable sources
  const rel = data.resultado.relatorio_gestora;
  assert.equal(rel.veredito_evidencia, 'parcialmente_sustentada');
  assert.equal(rel.veredito_label, 'Tese parcialmente sustentada');
  assert.ok(rel.titulo && rel.resumo_executivo && rel.tese_em_uma_frase && rel.analise_graham && rel.contestacao_munger && rel.vantagem_helmer && rel.debate_mesa_redonda && rel.conclusao);
  assert.ok(data.resultado.fontes_rastreaveis.some((f) => /SEC EDGAR/i.test(f.fonte)));
});

test('2. Semicondutores EUA (NVDA), Grande porte BR (WEGE3), Banco BR (ITUB4) e REIT EUA (O) respeitam modelos setoriais Graham', async () => {
  const mod = await import('../cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');

  const casos = [
    {
      nome: 'Semicondutores EUA (NVDA)',
      market: 'US',
      pergunta: 'Investigue $NVDA quanto a ciclo de estoques, CAPEX e margem bruta',
      row: { ticker: 'NVDA', company_name: 'NVIDIA Corp.', sector: 'Electronic Technology', industry: 'Semiconductors', fundamentais_em: hoje, roe: 75.0, roic: 55.0, gross_margin: 73.0, fcf_margin: 48.0, forward_pe: 30.0 },
      modeloEsperado: 'semicondutores',
    },
    {
      nome: 'Grande porte BR (WEGE3)',
      market: 'BR',
      pergunta: 'Investigue WEGE3 considerando ROIC, margens e crescimento internacional',
      row: { ticker: 'WEGE3', empresa: 'WEG S.A.', setor: 'Bens Industriais', segmento: 'Motores e Equipamentos', fundamentais_em: hoje, roe: 32.0, roic: 33.4, pl: 31.5, margem_liquida: 16.5, div_liq_ebitda: -0.5 },
      modeloEsperado: 'geral',
    },
    {
      nome: 'Banco BR (ITUB4)',
      market: 'BR',
      pergunta: 'Investigue ITUB4 avaliando rentabilidade, capital e valuation bancário',
      row: { ticker: 'ITUB4', empresa: 'Itaú Unibanco Holding S.A.', setor: 'Financeiro', segmento: 'Bancos', fundamentais_em: hoje, roe: 21.8, pl: 8.9, pvp: 1.85, ev_ebitda: 9.9, dividend_yield: 6.8 },
      modeloEsperado: 'banco',
    },
    {
      nome: 'REIT EUA (O)',
      market: 'US',
      pergunta: 'Investigue Realty Income ($O) quanto à cobertura de dividendos e endividamento',
      row: { ticker: 'O', company_name: 'Realty Income Corp.', sector: 'Real Estate', industry: 'Real Estate Investment Trust (REIT)', fundamentais_em: hoje, pvp: 1.35, dividend_yield: 5.4, price_ffo: 13.8, debt_equity: 0.68, ev_ebitda: 16.2 },
      modeloEsperado: 'imobiliario',
    },
  ];

  for (const c of casos) {
    const resp = await mod.investigacaoAureaV1407(
      reqInv({ pergunta: c.pergunta, estagio: 'equity_research', finalistas: [{ ticker: c.row.ticker, mercado: c.market, roe: c.row.roe ?? null }] }),
      {},
      {
        auth: async () => 'uid-setores',
        snapshot: criarSnapshotMock(c.market, [c.row]),
        generate: async () => { throw new Error('offline-fallback-test'); },
      }
    );
    assert.equal(resp.status, 200, c.nome);
    const data = await resp.json();
    assert.equal(data.ok, true, c.nome);
    assert.equal(data.perfis_graham[0].modelo.tipo, c.modeloEsperado, `${c.nome}: modelo setorial incorreto`);
    assert.equal(data.resultado.etapa_a_graham.modelo_setorial, c.modeloEsperado, `${c.nome}: etapa A deve preservar modelo setorial`);
    if (c.modeloEsperado === 'banco') {
      const evRow = data.perfis_graham[0].metricas;
      // Verifica que o protocolo setorial sinalizou lacuna de CET1 e não tratou banco como indústria
      assert.ok(data.perfis_graham[0].lacunas.some((l) => /CET1/i.test(l)), 'Banco deve apontar lacuna de CET1 quando ausente');
      assert.ok(evRow.roe === 21.8);
    }
    if (c.modeloEsperado === 'imobiliario') {
      assert.ok(data.perfis_graham[0].lacunas.some((l) => /AFFO/i.test(l)), 'REIT deve apontar lacuna de AFFO quando ausente');
    }
    assert.equal(data.resultado.conclusao_evidencia, 'inconclusiva', `${c.nome}: fallback determinístico deve ser inconclusivo`);
  }
});

test('3. Histórico persistente preserva tese original imutável e registra revisões comparativas + UI renderiza 16 seções', () => {
  const mem = new Map();
  const mockStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  const uni = inv.normalizarUniversoQuant({ cvm: cvmReal, sec: secReal });

  const alvosMeta = inv.extrairAlvosTexto('Investigue a monetização de IA da Meta', uni);
  assert.ok(alvosMeta.some((a) => a.ticker === 'META'), 'Frontend deve reconhecer Meta na pergunta');

  let d = inv.criarDossie({ perguntaOriginal: 'Investigue a monetização de IA da Meta', cobertura: uni.cobertura });
  d.encontradas = [{ ticker: 'META', mercado: 'US', roe: 32.0, margem_liquida: 33.0, pl: 25.0 }];

  const resOriginal = {
    sintese_aurea: 'Síntese original META.',
    pareceres: [{ id: 'graham', especialista: 'Graham', foco: 'Fundamentos', leitura: 'Qualidade forte.', evidencias_citadas: [], lacunas: [] }],
    etapa_a_graham: { modelo_setorial: 'tecnologia', resumo_fundamentalista: 'ROE 32%.', pontos_fortes: [], pontos_atencao: [], valuation: 'P/L 25x', lacunas: [] },
    etapa_b_descobertas: [],
    contestacao_munger: { tese_mais_fragil: 'CAPEX', argumentos_contrarios: ['Risco de retorno'], riscos_ocultos: [], premissas_frageis: [], condicao_invalidacao: 'Queda de FCF' },
    etapa_d_mesa: { concordancias: ['Caixa forte'], divergencias: [], evidencias_mais_fortes: [], premissas_nao_comprovadas: ['Custo de inferência'], riscos_abertos: [], condicoes_confirmacao: [], condicoes_invalidacao: [] },
    divergencias: [],
    conclusao_evidencia: 'parcialmente_sustentada',
    conclusao_evidencia_label: 'Tese parcialmente sustentada',
    relatorio_gestora: {
      titulo: 'Meta IA',
      resumo_executivo: 'Resumo',
      tese_em_uma_frase: 'Tese 1 frase',
      o_que_esta_acontecendo: 'Contexto',
      o_que_os_numeros_revelam: 'Números',
      o_que_o_mercado_pode_ignorar: 'Descoberta',
      por_que_gera_valor: 'Valor',
      analise_graham: 'Graham',
      contestacao_munger: 'Munger',
      vantagem_helmer: 'Helmer',
      debate_mesa_redonda: 'Mesa',
      valuation_e_premissas: 'Valuation',
      catalisadores: ['10-Q'],
      riscos_e_invalidacao: ['CAPEX'],
      indicadores_acompanhar: ['FCF margin'],
      conclusao: 'Conclusão original preservada.',
      veredito_evidencia: 'parcialmente_sustentada',
      veredito_label: 'Tese parcialmente sustentada',
    },
    fontes_rastreaveis: [{ fonte: 'SEC EDGAR', periodo: 'FY2025', data_referencia: '2025-12-31', natureza: 'fato_confirmado' }],
  };

  d = inv.registrarTeseNoDossie(d, resOriginal);
  assert.equal(d.tese_original.conclusao_original, 'Conclusão original preservada.');
  assert.equal(d.revisoes_tese.length, 0);

  // Simula novo resultado trimestral com melhora de margem e ROE
  d.encontradas = [{ ticker: 'META', mercado: 'US', roe: 36.0, margem_liquida: 36.5, pl: 24.0 }];
  d = inv.registrarTeseNoDossie(d, { ...resOriginal, conclusao_evidencia: 'sustentada', conclusao_evidencia_label: 'Tese sustentada pelas evidências' }, { revisao: true });

  // Tese original NÃO foi sobrescrita!
  assert.equal(d.tese_original.conclusao_original, 'Conclusão original preservada.');
  assert.equal(d.tese_original.veredito_evidencia, 'parcialmente_sustentada');
  assert.equal(d.revisoes_tese.length, 1);
  assert.ok(d.revisoes_tese[0].o_que_confirmou.some((x) => /margem l[ií]quida avan[cç]ou/i.test(x)));

  // Persistência em storage
  assert.equal(inv.salvarDossies([d], mockStorage), true);
  const rec = inv.carregarDossies(mockStorage);
  assert.equal(rec[0].tese_original.veredito_evidencia, 'parcialmente_sustentada');
  assert.equal(rec[0].revisoes_tese.length, 1);

  // Renderização das 16 seções + fontes + histórico
  const html = inv.renderRelatorioGestoraHtml(rec[0]);
  assert.match(html, /16\. Conclusão da investigação/);
  assert.match(html, /Fontes e Rastreabilidade/);
  assert.match(html, /Histórico da Tese/);
  assert.match(html, /Revisão #1/);
});

test('4. Segurança e limite de uso preservados (403 origem, 401 auth, 429 rate limit)', async () => {
  const mod = await import('../cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');

  const rOrigin = await mod.investigacaoAureaV1407(
    new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-investigacao', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' }),
    {}
  );
  assert.equal(rOrigin.status, 403);

  const rAuth = await mod.investigacaoAureaV1407(reqInv({ pergunta: 'Meta IA' }), {}, { auth: async () => null });
  assert.equal(rAuth.status, 401);

  const rLimit = await mod.investigacaoAureaV1407(
    reqInv({ pergunta: 'Meta IA' }),
    { SCREENER_CACHE: { get: async () => '24', put: async () => {} } },
    { auth: async () => 'uid-limit', skipGraham: true }
  );
  assert.equal(rLimit.status, 429);
});
