'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');

async function loadInvModule() {
  return import(pathToFileURL(path.join(root, 'cloudflare/diario-screeners/aurea-investigacao-v1407.mjs')).href);
}

test('v1517 Caso META (CAPEX em IA, valuation, juros e transmissão para WIN/WDO/DI): pipeline completo', async () => {
  const mod = await loadInvModule();
  const {
    investigacaoAureaV1407,
    selecionarEspecialistasV1407,
    PROTOCOLO_INVESTIGACAO_V1517,
  } = mod;

  assert.match(PROTOCOLO_INVESTIGACAO_V1517, /EVIDÊNCIA/);
  assert.match(PROTOCOLO_INVESTIGACAO_V1517, /TRANSMISSÃO/);
  assert.match(PROTOCOLO_INVESTIGACAO_V1517, /PRECIFICAÇÃO/);

  const perguntaMeta =
    'Investigue a Meta (META) com CAPEX elevado em infraestrutura de IA: qual o impacto sobre fluxo de caixa, valuation com juros americanos altos e existe transmissão real para WIN, WDO e DI no Brasil?';

  // Deve acionar automaticamente Graham, Munger, Schwartz e Dalio por envolver fundamentos + juros + transmissão BR
  const esp = selecionarEspecialistasV1407({ pergunta: perguntaMeta, estagio: 'equity_research', finalistas: [{ ticker: 'META', mercado: 'US' }] });
  assert.ok(esp.includes('graham'), 'Graham acionado');
  assert.ok(esp.includes('munger'), 'Munger acionado');
  assert.ok(esp.includes('schwartz'), 'Schwartz acionado para transmissão macro');
  assert.ok(esp.includes('dalio'), 'Dalio acionado para juros/macro estrutural');

  const perfilMetaReal = {
    ticker: 'META',
    market: 'US',
    classe: 'ACAO',
    empresa: 'Meta Platforms, Inc.',
    setor: 'Tecnologia / Publicidade Digital',
    modelo: { tipo: 'tecnologia', moeda: 'USD', metodo: 'EV/FCF, ROIC incremental e CAPEX/Receita', check: ['FCF após CAPEX', 'ROIC', 'SBC/diluição'] },
    fonte: 'SEC EDGAR 10-K / 10-Q',
    referencia_indicadores: '2025-12-31',
    defasado: false,
    metricas: {
      pl: 25.4,
      ev_ebitda: 15.8,
      roe: 34.2,
      roic: 28.5,
      margem_liquida: 35.1,
      fcf_yield: 3.4,
      capex: 39.2,
      fcf: 52.1,
    },
    lacunas: ['Retorno marginal auditado sobre os investimentos de IA de 2026 ainda em maturação'],
  };

  const contextoMacro = {
    mundo: {
      us_10y: { valor: 4.35, data: '2026-12-11', fonte: 'US Treasury' },
      dxy: { valor: 104.2, data: '2026-12-11', fonte: 'ICE' },
    },
    brasil: {
      selic_meta: { valor: 12.25, data: '2026-12-11', fonte: 'BCB' },
      ipca_12m: { valor: 4.65, data: '2026-12-10', fonte: 'IBGE' },
    },
    mercados: {
      NASDAQ: { preco: 19420, variacao_pct: -1.15, data: '2026-12-11', fonte: 'Painel Mercado' },
      IBOV: { preco: 128400, variacao_pct: 0.32, data: '2026-12-11', fonte: 'B3' },
      WIN: { preco: 129100, variacao_pct: 0.28, data: '2026-12-11', fonte: 'B3' },
      WDO: { preco: 5.82, variacao_pct: -0.18, data: '2026-12-11', fonte: 'B3' },
      DI: { valor: 13.15, variacao_pct: 0.04, data: '2026-12-11', fonte: 'B3' },
    },
    consenso: {
      capex_meta_esperado_bi_usd: 37.5,
      guidance_capex_atual_bi_usd: 39.2,
      fonte: 'Consenso de mercado / Release Meta',
      data: '2026-12-11',
    },
  };

  let promptCapturado = '';
  const fakeGenerate = async (_env, prompt) => {
    promptCapturado += '\n' + prompt; // v1831: o Conselho em partes faz várias chamadas
    return {
      model: 'modelo-existente-preservado',
      text: JSON.stringify({
        resultado: {
          sintese_aurea:
            'A Meta elevou CAPEX de IA para US$ 39,2 bi (acima do consenso de US$ 37,5 bi), comprimindo FCF no curto prazo, mas não há evidência de transmissão direta para WIN, WDO ou DI no pregão analisado.',
          pareceres: [
            {
              id: 'graham',
              foco: 'Fluxo de caixa, CAPEX e valuation',
              leitura: 'Com FCF de US$ 52,1 bi, CAPEX de US$ 39,2 bi e ROIC de 28,5% (SEC EDGAR 2025-12-31), a geração operacional ainda financia o ciclo de IA, mas o FCF Yield de 3,4% abaixo da Treasury 10Y (4,35%) reduz a margem de segurança.',
              evidencias_citadas: ['META FCF US$ 52,1 bi · CAPEX US$ 39,2 bi (SEC EDGAR, 2025-12-31)', 'US Treasury 10Y em 4,35% (2026-12-11)'],
              lacunas: ['Retorno marginal auditado do CAPEX de IA de 2026 ainda não mensurável.'],
            },
            {
              id: 'munger',
              foco: 'Inversão de risco e contestação',
              leitura: 'A tese otimista presume monetização rápida de IA; se o CAPEX crescer mais rápido que a receita publicitária, a depreciação futura comprimirá margens operacionais e o múltiplo P/L de 25,4x.',
              evidencias_citadas: ['P/L 25,4x · EV/EBITDA 15,8x (SEC EDGAR, 2025-12-31)'],
              lacunas: ['Sensibilidade de depreciação futura nos próximos 8 trimestres.'],
            },
            {
              id: 'schwartz',
              foco: 'Transmissão entre mercados (EUA → Brasil)',
              leitura: 'Apesar da queda de -1,15% no Nasdaq, IBOV (+0,32%), WIN (+0,28%), WDO (-0,18%) e DI (+0,04%) não replicaram aversão a risco. Fatores domésticos (Selic 12,25%, agenda local) dominaram a sessão.',
              evidencias_citadas: ['NASDAQ -1,15% vs WIN +0,28%, WDO -0,18%, DI 13,15% (2026-12-11)'],
              lacunas: ['Fluxo estrangeiro consolidado em D+2 na B3.'],
            },
          ],
          contestacao_munger: {
            tese_mais_fragil: 'Assumir que todo dólar de CAPEX em IA gera o mesmo ROIC de 28,5% do negócio legado de anúncios.',
            argumentos_contrarios: [
              'A própria Meta mantém margem líquida de 35,1% e FCF de US$ 52,1 bi, podendo monetizar IA via maior engajamento e precificação de anúncios antes de qualquer compressão severa.',
              'Queda pontual de Big Tech nos EUA não demonstra causalidade sobre WIN, WDO ou DI quando fatores locais prevalecem.',
            ],
            riscos_ocultos: ['Aumento de depreciação de servidores de IA comprimindo margem operacional em 2026-2027.'],
            premissas_frageis: ['Extrapolação linear de ROIC histórico para infraestrutura pesada de data centers.'],
            condicao_invalidacao: 'Aceleração da receita e expansão de FCF acima do ritmo de crescimento do CAPEX por 2 trimestres consecutivos.',
          },
          investigacao_estruturada: {
            pergunta_central: 'O CAPEX elevado de IA da Meta pressiona o valuation sob juros americanos altos e se transmite para WIN, WDO e DI?',
            o_que_aconteceu: 'A Meta reportou/projetou CAPEX de US$ 39,2 bi (frente a consenso de US$ 37,5 bi), com FCF de US$ 52,1 bi e Nasdaq recuando -1,15% enquanto ativos brasileiros fecharam mistos/positivos.',
            evidencias_numeros: [
              { dado: 'META CAPEX', valor: 'US$ 39,2 bi', fonte: 'SEC EDGAR 10-K/10-Q', data_referencia: '2025-12-31', classificacao: 'fato_confirmado' },
              { dado: 'META Fluxo de Caixa Livre', valor: 'US$ 52,1 bi (FCF Yield 3,4%)', fonte: 'SEC EDGAR 10-K/10-Q', data_referencia: '2025-12-31', classificacao: 'fato_confirmado' },
              { dado: 'Consenso CAPEX Meta', valor: 'US$ 37,5 bi', fonte: 'Consenso de mercado', data_referencia: '2026-12-11', classificacao: 'expectativa_mercado' },
              { dado: 'US Treasury 10Y', valor: '4,35%', fonte: 'US Treasury', data_referencia: '2026-12-11', classificacao: 'fato_confirmado' },
              { dado: 'IBOV / WIN / WDO / DI', valor: 'WIN +0,28% · WDO -0,18% · DI 13,15%', fonte: 'B3', data_referencia: '2026-12-11', classificacao: 'fato_confirmado' },
              { dado: 'Retorno futuro sobre CAPEX de IA', valor: 'Em maturação', fonte: 'Análise Áurea', data_referencia: '2026-12-12', classificacao: 'hipotese' },
            ],
            expectativa_mercado: 'O consenso projetava CAPEX de US$ 37,5 bi; o guidance/realizado de US$ 39,2 bi superou a expectativa em US$ 1,7 bi (+4,5%).',
            surpresa: 'A surpresa negativa de curto prazo está no ritmo de CAPEX acima do consenso (+4,5%), elevando a necessidade de comprovar retorno incremental sobre capital.',
            transmissao_mercados: {
              mecanismo: 'O canal teórico seria via juros americanos (US10Y 4,35%) e aversão global a risco reduzindo fluxo para emergentes; porém, na sessão verificada, esse canal não se confirmou nos ativos brasileiros.',
              ativos_verificados: [
                { ativo: 'NASDAQ', comportamento: '-1,15%', evidencia_transmissao: 'Sensível diretamente a Big Tech e duration de juros EUA' },
                { ativo: 'WIN', comportamento: '+0,28%', evidencia_transmissao: 'Não acompanhou a queda do Nasdaq; sem evidência de transmissão direta' },
                { ativo: 'WDO', comportamento: '-0,18%', evidencia_transmissao: 'Dólar recuou frente ao real; contradiz hipótese de fuga automática de risco' },
                { ativo: 'DI', comportamento: '13,15% (+0,04%)', evidencia_transmissao: 'Oscilação marginal guiada por prêmio local, não por CAPEX de Big Tech' },
              ],
              correlacao_vs_causalidade: 'Não há evidência suficiente de transmissão causal entre o CAPEX da Meta e WIN/WDO/DI; correlações pontuais com o Nasdaq não implicam causalidade.',
              evidencia_suficiente: false,
              fatores_locais: 'Selic em 12,25%, IPCA 12m em 4,65% e fluxo doméstico/fiscal explicam melhor o comportamento de WIN, WDO e DI.',
            },
            precificacao: {
              ja_precificado: 'Com P/L de 25,4x e FCF Yield de 3,4% abaixo da Treasury 10Y (4,35%), o mercado já embute crescimento relevante e monetização bem-sucedida da IA.',
              espaco_surpresa: 'Ainda há espaço para surpresa negativa caso o CAPEX siga acima das estimativas sem ganho proporcional de receita, ou positiva se a eficiência publicitária acelerar o FCF.',
              base: 'Múltiplos SEC EDGAR (2025-12-31) vs US Treasury 10Y (2026-12-11).',
            },
            evidencias_contrarias: {
              argumentos_contrarios: [
                'ROIC de 28,5% e margem líquida de 35,1% mostram capacidade incomum de autofinanciar o CAPEX sem comprometer o balanço.',
                'O CAPEX em infraestrutura própria pode ampliar barreira de entrada (escala) e sustentar poder de precificação em anúncios.',
              ],
              explicacoes_alternativas: [
                'A queda do Nasdaq (-1,15%) pode refletir ajuste geral de juros longos (US10Y 4,35%) e não apenas preocupação isolada com o CAPEX da Meta.',
              ],
              condicao_invalidacao: 'Expansão de FCF acima do crescimento do CAPEX com manutenção de margem operacional acima de 35% nos próximos 2 trimestres.',
            },
            conclusao_fundamentada:
              'Há pressão verificável sobre o FCF de curto prazo e menor margem de segurança no valuation da Meta frente à Treasury 10Y (4,35%), mas não existe evidência de transmissão automática para WIN, WDO ou DI no Brasil.',
            avaliacao_qualidade: {
              grau_confianca: 'alto', // Tenta inflar para "alto" — o motor DEVE rebaixar para "medio" porque evidencia_suficiente=false e há 2 contradições!
              qualidade_evidencias: 'forte',
              principal_evidencia_favoravel: 'CAPEX de US$ 39,2 bi acima do consenso (US$ 37,5 bi) com FCF Yield (3,4%) abaixo da US10Y (4,35%).',
              principal_risco_tese: 'Monetização acelerada de IA em publicidade mantendo ROIC elevado e expandindo FCF.',
              o_que_falta_descobrir: ['Curva de retorno incremental (ROIC marginal) do CAPEX de IA em 2026', 'Fluxo estrangeiro consolidado D+2 na B3'],
            },
          },
        },
      }),
    };
  };

  const req = new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-investigacao', {
    method: 'POST',
    headers: {
      Origin: 'https://meudiariotrade.github.io',
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-teste',
    },
    body: JSON.stringify({
      pergunta: perguntaMeta,
      estagio: 'equity_research',
      ativos: ['META'],
      finalistas: [{ ticker: 'META', mercado: 'US', roe: 34.2, margem_liquida: 35.1, pl: 25.4 }],
      contexto_macro: contextoMacro,
    }),
  });

  const resp = await investigacaoAureaV1407(
    req,
    {},
    {
      auth: async () => 'uid-teste',
      carregarGraham: async () => [perfilMetaReal],
      generate: fakeGenerate,
    }
  );

  assert.equal(resp.status, 200);
  const data = await resp.json();
  assert.equal(data.ok, true);
  assert.equal(data.modelo, 'modelo-existente-preservado');

  // Prompt recebido pelo modelo existente contém o protocolo e os dados reais
  assert.match(promptCapturado, /EVIDÊNCIA → TRANSMISSÃO → PRECIFICAÇÃO/);
  assert.match(promptCapturado, /contexto_macro/);
  assert.match(promptCapturado, /39\.2/);
  assert.match(promptCapturado, /4\.35/);

  const inv = data.resultado.investigacao_estruturada;
  assert.ok(inv, 'investigacao_estruturada presente');
  assert.ok(inv.evidencias_numeros.some((e) => e.classificacao === 'fato_confirmado'));
  assert.ok(inv.evidencias_numeros.some((e) => e.classificacao === 'expectativa_mercado'));
  assert.ok(inv.evidencias_numeros.some((e) => e.classificacao === 'hipotese'));
  assert.equal(inv.transmissao_mercados.evidencia_suficiente, false);
  assert.ok(inv.transmissao_mercados.ativos_verificados.some((a) => a.ativo === 'WIN'));
  assert.ok(inv.transmissao_mercados.ativos_verificados.some((a) => a.ativo === 'WDO'));
  assert.ok(inv.transmissao_mercados.ativos_verificados.some((a) => a.ativo === 'DI'));
  assert.ok(inv.evidencias_contrarias.argumentos_contrarios.length >= 2);
  assert.ok(inv.evidencias_contrarias.explicacoes_alternativas.length >= 1);

  // Regra anti-inflação: mesmo com a IA tentando "alto", deve rebaixar para "medio" porque transmissão não foi comprovada e há contradições
  assert.equal(inv.avaliacao_qualidade.grau_confianca, 'medio');
  assert.equal(inv.avaliacao_qualidade.qualidade_evidencias, 'forte');
  assert.ok(inv.avaliacao_qualidade.o_que_falta_descobrir.length >= 2);
});

test('v1517 Ausência de consenso: declara explicitamente impossibilidade de medir surpresa e rebaixa confiança', async () => {
  const { normalizarInvestigacaoEstruturadaV1517 } = await loadInvModule();
  const inv = normalizarInvestigacaoEstruturadaV1517(
    {
      pergunta_central: 'Impacto do balanço sem consenso disponível',
      avaliacao_qualidade: { grau_confianca: 'alto', qualidade_evidencias: 'forte' },
    },
    {
      pergunta: 'Analisar empresa sem consenso',
      perfisGraham: [
        {
          ticker: 'META',
          fonte: 'SEC EDGAR',
          referencia_indicadores: '2025-12-31',
          metricas: { pl: 25.4, roe: 34.2 },
          lacunas: ['Sem consenso de mercado'],
        },
      ],
      modoDeterministico: false,
    }
  );

  assert.match(inv.surpresa, /Não foi possível medir a surpresa/i);
  assert.notEqual(inv.avaliacao_qualidade.grau_confianca, 'alto');
  assert.ok(inv.avaliacao_qualidade.o_que_falta_descobrir.some((x) => /consenso/i.test(x)));
});

test('v1517 Integração no chat atual da Áurea: 07-conta-e-integracoes.js, aurea-debate-v1013.mjs e aurea-investigacao-v1407.js', () => {
  const core = fs.readFileSync(path.join(root, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  const debate = fs.readFileSync(path.join(root, 'cloudflare/diario-screeners/aurea-debate-v1013.mjs'), 'utf8');
  const bridgeSrc = fs.readFileSync(path.join(root, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');

  assert.match(core, /EVIDÊNCIA.*TRANSMISSÃO.*PRECIFICAÇÃO/);
  assert.match(core, /Fato confirmado, Expectativa de mercado, Interpretação da Áurea e Hipótese/);
  assert.match(core, /capex\|valuation\|fluxo/);
  assert.match(debate, /PROTOCOLO_INVESTIGACAO_CHAT_V1517/);
  assert.match(bridgeSrc, /coletarContextoMacroLocal/);

  // Executa montarRespostaDebateChat em sandbox para validar renderização dos 10 tópicos no chat da Áurea
  const sandbox = { window: {}, document: { addEventListener() {} }, console };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(bridgeSrc, sandbox);
  const api = sandbox.window.DiarioAureaInvestigacao;
  const respChat = api.montarRespostaDebateChat(
    { encontradas: [{ ticker: 'META' }] },
    {
      resultado: {
        sintese_aurea: 'Síntese executiva Meta',
        investigacao_estruturada: {
          pergunta_central: 'CAPEX de IA da Meta vs valuation e Brasil',
          o_que_aconteceu: 'CAPEX subiu para US$ 39,2 bi.',
          evidencias_numeros: [{ dado: 'META CAPEX', valor: 'US$ 39,2 bi', fonte: 'SEC', data_referencia: '2025-12-31', classificacao: 'fato_confirmado' }],
          expectativa_mercado: 'Consenso era US$ 37,5 bi.',
          surpresa: 'CAPEX +4,5% acima do esperado.',
          transmissao_mercados: {
            mecanismo: 'Sem transmissão direta comprovada para WIN/WDO/DI.',
            ativos_verificados: [{ ativo: 'WIN', comportamento: '+0,28%' }],
            correlacao_vs_causalidade: 'Correlação não implica causalidade.',
            evidencia_suficiente: false,
          },
          precificacao: { ja_precificado: 'P/L 25,4x já embute crescimento.', espaco_surpresa: 'Depende do ROIC marginal.' },
          evidencias_contrarias: { argumentos_contrarios: ['ROIC de 28,5% autofinancia o CAPEX.'], condicao_invalidacao: 'FCF crescer acima do CAPEX.' },
          conclusao_fundamentada: 'Pressão no FCF curto prazo, sem transmissão automática ao Brasil.',
          avaliacao_qualidade: {
            grau_confianca: 'medio',
            qualidade_evidencias: 'forte',
            principal_evidencia_favoravel: 'CAPEX US$ 39,2 bi vs consenso US$ 37,5 bi',
            principal_risco_tese: 'Monetização rápida de IA',
            o_que_falta_descobrir: ['ROIC marginal do CAPEX de 2026'],
          },
        },
      },
    }
  );

  assert.match(respChat.titulo, /Investigação.*META/);
  assert.ok(respChat.explicacao.some((x) => x.startsWith('1. Pergunta central:')));
  assert.ok(respChat.explicacao.some((x) => x.startsWith('3. Evidências e números:')));
  assert.ok(respChat.explicacao.some((x) => x.startsWith('5. Onde está a surpresa:')));
  assert.ok(respChat.explicacao.some((x) => x.startsWith('6. Transmissão entre mercados:')));
  assert.ok(respChat.explicacao.some((x) => x.startsWith('8. Evidências contrárias')));
  assert.ok(respChat.explicacao.some((x) => x.startsWith('10. Avaliação da investigação')));
  assert.match(respChat.contraponto, /Invalidação da tese/);
});
