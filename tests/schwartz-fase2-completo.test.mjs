import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ATIVOS,
  CATALOGO_ATIVOS_AUDITORIA,
  avaliarReacaoAgoraDetalhada,
  reacaoAgora,
  historicoCondicional,
  estatSurpresa,
  montarAnaliseSchwartz20,
  selecionarAtivosContextuais,
  selecionarAtivosContextuaisDetalhado,
  avaliarCanaisTransmissao,
  detectarEventosSimultaneosCruzados,
  compararReacaoComHistorico,
  analisarMudancaEconomica,
  classificarTipoMetrica,
  construirDossieEconomicoV1551,
} from '../cloudflare/diario-noticias/dado-saiu-v1316.mjs';

/* ============================================================================
 * FIXTURES DE TESTE (NÃO SÃO DADOS DE PRODUÇÃO — APENAS CENÁRIOS CONTROLADOS)
 * ============================================================================ */
const FIXTURE_MACRO_GLOBAL = {
  atualizadoEm: '2026-12-17T00:00:00Z',
  paises: {
    '392': {
      n: 'Japão',
      juros: { v: 1.25, per: '2026-11', fonte: 'BIS/BOJ' },
      infl: { v: 2.1, per: '2026-09', fonte: 'BIS/Statistics Bureau' },
      juroReal: { v: -0.83, tipo: 'ex_post', per: '2026-09', metodologia: 'fisher_ex_post' },
    },
    '840': {
      n: 'Estados Unidos',
      juros: { v: 4.25, per: '2026-11', fonte: 'FRED/Fed' },
      infl: { v: 2.7, per: '2026-10', fonte: 'BLS/CPI' },
      juroReal: { v: 1.51, tipo: 'ex_post', per: '2026-10', metodologia: 'fisher_ex_post' },
    },
    '076': {
      n: 'Brasil',
      juros: { v: 14.25, per: '2026-11', fonte: 'BCB/SGS' },
      infl: { v: 4.85, per: '2026-10', fonte: 'IBGE/IPCA' },
      juroReal: { v: 8.97, tipo: 'ex_post', per: '2026-10', metodologia: 'fisher_ex_post' },
    },
  },
};

function gerarSerieDiariaFixture(inicioIso, dias = 260, precoInicial = 100, passoDia = 0.001) {
  const t0 = Math.floor(Date.parse(inicioIso) / 1000);
  const out = [];
  let px = precoInicial;
  for (let i = 0; i < dias; i++) {
    px = +(px * (1 + passoDia)).toFixed(4);
    out.push([t0 + i * 86400, px]);
  }
  return out;
}

/* 1–4. OS QUATRO CASOS JAPONESES OBRIGATÓRIOS (NOV/2026 — FIXTURES) */
test('Casos JP 1–4: distingue índice absoluto, mensal 0,00%, anual 2,18%, ativos JP, juro real e estrutura 5 blocos', () => {
  const em = '2026-12-17T23:30:00.000Z';
  const emMs = Date.parse(em);

  // Caso 1: CPI ex Fresh Food (índice absoluto 103,7 vs 102,9)
  const c1 = { id: 'jp1', p: 'JP', t: 'CPI ex Fresh Food', orig: 'CPI Index ex Fresh Food', em, per: 'Nov', atual: 103.7, ant: 102.9, proj: null, un: '', escala: '' };
  assert.equal(classificarTipoMetrica(c1), 'nivel_indice');
  const m1 = analisarMudancaEconomica(c1);
  assert.equal(m1.mudanca_efetiva.direcao, 'alta_nivel_indice');

  // Caso 2: CPI Index geral (103,6 vs 103,1) + seleção contextual JP
  const c2 = { id: 'jp2', p: 'JP', t: 'CPI Index geral', orig: 'CPI Index', em, per: 'Nov', atual: 103.6, ant: 103.1, proj: null, un: '', escala: '' };
  const selJp = selecionarAtivosContextuaisDetalhado(c2);
  assert.equal(selJp.pais, 'JP');
  assert.ok(selJp.selecionados.slice(0, 3).map((x) => x.k).includes('usdjpy'));
  assert.ok(selJp.selecionados.slice(0, 3).map((x) => x.k).includes('jp10y'));
  assert.ok(selJp.selecionados.every((x) => typeof x.justificativa === 'string' && x.justificativa.length > 10));
  assert.ok(selJp.indisponiveis_no_catalogo.some((x) => x.k === 'jp2y' && x.status === 'indisponivel'));

  // Caso 3: CPI ex All Food and Energy mensal (0,00% vs 0,68%) -> não é deflação nem tendência estrutural
  const c3 = { id: 'jp3', p: 'JP', t: 'CPI ex All Food and Energy mensal', orig: 'Core CPI MoM', em, per: 'Nov', atual: 0.0, ant: 0.68, proj: null, un: '%', escala: '' };
  assert.equal(classificarTipoMetrica(c3), 'taxa_mensal');
  const m3 = analisarMudancaEconomica(c3);
  assert.equal(m3.mudanca_efetiva.direcao, 'estabilidade_mensal_apos_alta');

  // Caso 4: CPI ex All Food and Energy anual (2,18% vs 2,18%) -> estabilidade + proxy juro real ex post 8 campos + 4 etapas
  const c4 = { id: 'jp4', p: 'JP', t: 'CPI ex All Food and Energy anual', orig: 'Core CPI YoY', em, per: '2026-11', atual: 2.18, ant: 2.18, proj: null, un: '%', escala: '' };
  const m4 = analisarMudancaEconomica(c4);
  const dossie4 = construirDossieEconomicoV1551({ ...c4, mudanca: m4 }, { macroGlobal: FIXTURE_MACRO_GLOBAL });
  const proxy = dossie4.C_contexto_macro.proxy_juro_real_ex_post;
  assert.ok(proxy && proxy.resultado_pct === -0.91);
  assert.equal(proxy.taxa_nominal_pct, 1.25);
  assert.equal(proxy.inflacao_ou_expectativa_pct, 2.18);
  assert.ok(proxy.fontes?.nominal && proxy.fontes?.inflacao);
  assert.ok(proxy.datas_referencia?.nominal && proxy.datas_referencia?.inflacao);
  assert.equal(proxy.horizonte, '12m_ex_post');
  assert.ok(Array.isArray(proxy.limitacoes) && proxy.limitacoes.length >= 1);
  assert.equal(dossie4.C_contexto_macro.juro_real_ex_ante.disponivel, false);
  assert.ok(dossie4.C_contexto_macro.juro_real_ex_post_detalhado.limitacoes.some((l) => /não sincronizados/i.test(l)));
  assert.ok(dossie4.C_contexto_macro.analise_monetaria_4_etapas.possivel_reacao_bc.includes('não obriga'));

  // Estrutura FATO / INTERPRETAÇÃO / REAÇÃO / CONCLUSÃO / MUNGER preservada
  const pre = { usdjpy: { px: 154.0, t: '2026-12-17T23:25:00Z' }, jp10y: { px: 1.05, t: '2026-12-17T23:25:00Z' } };
  const posItens = [
    { s: 'FX:USDJPY', px: 153.4, horarioPreco: '2026-12-17T23:35:00Z' },
    { s: 'TVC:JP10Y', px: 1.08, horarioPreco: '2026-12-17T23:35:00Z' },
  ];
  const rx = reacaoAgora(pre, posItens, emMs, { ativosPrioritarios: selecionarAtivosContextuais(c4), filtrarInativos: true });
  const analise = montarAnaliseSchwartz20({ ...c4, reacao: rx, mudanca: m4 });
  assert.ok(analise.estrutura_4.fato);
  assert.ok(analise.estrutura_4.interpretacao);
  assert.ok(analise.estrutura_4.reacao_mercado);
  assert.ok(analise.estrutura_4.conclusao);
  assert.ok(analise.estrutura_4.conclusao_estruturada.comprovado);
  assert.ok(analise.estrutura_4.conclusao_estruturada.nao_concluivel);
  assert.ok(analise.munger);
});

/* 5. AUDITORIA DE TICKERS (FRENTE 2) */
test('Frente 2: catálogo corrige us2y (2YY=F), nasdaq (NDX/^NDX), inclui jp10y/us30y/br10y e marca indisponíveis', () => {
  const us2y = ATIVOS.find((a) => a.k === 'us2y');
  const nasdaq = ATIVOS.find((a) => a.k === 'nasdaq');
  const jp10y = ATIVOS.find((a) => a.k === 'jp10y');
  const us30y = ATIVOS.find((a) => a.k === 'us30y');
  assert.equal(us2y.y, '2YY=F');
  assert.equal(nasdaq.y, '^NDX');
  assert.ok(nasdaq.re.test('NASDAQ:NDX') && !nasdaq.re.test('NASDAQ:IXIC'));
  assert.ok(jp10y && jp10y.re.test('TVC:JP10Y'));
  assert.ok(us30y && us30y.re.test('TVC:US30Y'));
  assert.ok(CATALOGO_ATIVOS_AUDITORIA.some((x) => x.k === 'jp2y' && x.status === 'indisponivel'));
  assert.ok(CATALOGO_ATIVOS_AUDITORIA.some((x) => x.k === 'us2y' && x.status === 'corrigido'));
  assert.ok(CATALOGO_ATIVOS_AUDITORIA.some((x) => x.k === 'nasdaq' && x.status === 'corrigido'));
});

/* 6–7. INFLAÇÃO EUA ACIMA E ABAIXO DO CONSENSO + CANAIS DE TRANSMISSÃO */
test('Cenários EUA: CPI acima e abaixo do consenso selecionam ativos US e verificam canais nos dados', () => {
  const em = '2026-12-17T13:30:00.000Z';
  const cpiAcima = { p: 'US', t: 'CPI anual', orig: 'Inflation Rate YoY', em, atual: 3.2, proj: 2.9, ant: 2.9, un: '%' };
  const cpiAbaixo = { p: 'US', t: 'CPI anual', orig: 'Inflation Rate YoY', em, atual: 2.5, proj: 2.9, ant: 2.9, un: '%' };

  const selUs = selecionarAtivosContextuais(cpiAcima);
  assert.ok(selUs.includes('us2y') && selUs.includes('us10y') && selUs.includes('dxy') && selUs.includes('nasdaq'));

  const rxHawk = [
    { k: 'us2y', n: 'Treasury 2 anos', v: 9.5, pb: true },
    { k: 'dxy', n: 'DXY', v: 0.45, pb: false },
    { k: 'nasdaq', n: 'Nasdaq 100', v: -0.9, pb: false },
  ];
  const canaisAcima = avaliarCanaisTransmissao(cpiAcima, rxHawk);
  assert.ok(canaisAcima.resumo.confirmados >= 3);

  const canaisAbaixo = avaliarCanaisTransmissao(cpiAbaixo, rxHawk);
  assert.ok(canaisAbaixo.resumo.contrariados >= 3);
});

/* 8–12. FED, IPCA BR, COPOM BR, EMPREGO EUA, ATIVIDADE CHINA */
test('Seleção dinâmica varia conforme país e categoria (Fed, IPCA BR, Copom, Payroll EUA, PMI China)', () => {
  const fed = selecionarAtivosContextuais({ p: 'US', orig: 'Fed Interest Rate Decision' });
  const ipca = selecionarAtivosContextuais({ p: 'BR', orig: 'IPCA Inflation Rate MoM' });
  const copom = selecionarAtivosContextuais({ p: 'BR', orig: 'Copom Selic Interest Rate Decision' });
  const payroll = selecionarAtivosContextuais({ p: 'US', orig: 'Non Farm Payrolls' });
  const china = selecionarAtivosContextuais({ p: 'CN', orig: 'Manufacturing PMI' });

  assert.ok(fed[0] === 'dxy' && fed.includes('us2y') && fed.includes('nasdaq'));
  assert.ok(ipca.includes('dolar') && ipca.includes('br10y') && ipca.includes('ibov'));
  assert.ok(copom.includes('dolar') && copom.includes('br10y') && copom.includes('ibov'));
  assert.ok(payroll.includes('us2y') && payroll.includes('us10y') && payroll.includes('spx'));
  assert.ok(china[0] === 'usdcny' && china.includes('ibov') && china.includes('ouro'));
  assert.notDeepEqual(fed, china);
  assert.notDeepEqual(ipca, payroll);
});

/* 13. EVENTOS SIMULTÂNEOS EM PAÍSES DIFERENTES */
test('Frente 5: eventos simultâneos cross-country identificam ativos sobrepostos e marcam atribuição inconclusiva', () => {
  const evUs = { id: 'us1', p: 'US', orig: 'CPI YoY', em: '2026-12-17T13:30:00Z' };
  const evBr = { id: 'br1', p: 'BR', orig: 'IPCA MoM', em: '2026-12-17T13:30:00Z' };
  const sim = detectarEventosSimultaneosCruzados(evUs, [evUs, evBr], 30 * 60e3);
  assert.equal(sim.total, 1);
  assert.equal(sim.outros_paises.length, 1);
  assert.ok(sim.ativos_sobrepostos.includes('dxy') || sim.ativos_sobrepostos.includes('us10y') || sim.ativos_sobrepostos.includes('dolar'));
  assert.equal(sim.atribuicao_causal, 'inconclusiva');
});

/* 14–15. MERCADO FECHADO VS SEM MOVIMENTO VS COTAÇÃO INDISPONÍVEL */
test('Frente 1: diferencia mercado_fechado, sem_dados e sem_movimento sem nunca substituir ausência por 0,00%', () => {
  const emMs = Date.parse('2026-12-17T23:30:00Z');
  const pre = {
    usdjpy: { px: 154.0, t: '2026-12-17T23:25:00Z' },
    jp10y: { px: 1.05, t: '2026-12-17T23:25:00Z' },
    nikkei: { px: 39000, t: '2026-12-17T23:25:00Z' },
    dxy: { px: 106.5, t: '2026-12-17T23:25:00Z' },
    // ouro ausente em pre -> sem_dados
  };
  const agora = [
    { s: 'FX:USDJPY', px: 154.0, horarioPreco: '2026-12-17T23:36:00Z' }, // tr=true, timestamp novo, 0.00% -> sem_movimento
    { s: 'TVC:JP10Y', px: 1.07, horarioPreco: '2026-12-17T23:36:00Z' },  // valido (+2 pb)
    { s: 'TVC:NI225', px: 39000, horarioPreco: '2026-12-17T23:25:00Z' }, // timestamp congelado -> mercado_fechado
    // dxy ausente em agora -> sem_dados
  ];
  const det = avaliarReacaoAgoraDetalhada(pre, agora, emMs, {
    ativosPrioritarios: ['usdjpy', 'jp10y', 'nikkei', 'dxy', 'ouro'],
    filtrarInativos: true,
    maxAtivos: 6,
  });

  assert.equal(det.validos.length, 2);
  assert.equal(det.validos.find((x) => x.k === 'usdjpy').estado_cotacao, 'sem_movimento');
  assert.equal(det.validos.find((x) => x.k === 'jp10y').estado_cotacao, 'valido');
  assert.equal(det.descartados.find((x) => x.k === 'nikkei').status, 'mercado_fechado');
  assert.equal(det.descartados.find((x) => x.k === 'dxy').status, 'sem_dados');
  assert.equal(det.descartados.find((x) => x.k === 'ouro').status, 'sem_dados');
  assert.equal(det.resumo_cobertura.ativos_com_dados_validos, 2);
  assert.equal(det.resumo_cobertura.mercado_fechado, 1);
  assert.equal(det.resumo_cobertura.sem_dados, 2);
});

/* 16. HISTÓRICO CONDICIONAL (D0, D+1, D+5, D+20 + MÉTRICAS) E AMOSTRA INSUFICIENTE */
test('Frente 4: calcula D0, D+1, D+5, D+20 com média, mediana, dispersão, amplitude e trava amostra insuficiente', () => {
  // Fixture controlada com 8 eventos positivos e série de 260 dias
  const hist = Array.from({ length: 8 }, (_, i) => ({
    em: new Date(Date.UTC(2025, i, 15, 13, 30)).toISOString(),
    atual: 3.3,
    proj: 3.0,
  }));
  const est = estatSurpresa(hist, 3.3, 3.0);
  const serieDxy = gerarSerieDiariaFixture('2025-01-01T00:00:00Z', 320, 100, 0.002);
  const hc = historicoCondicional(hist, est, { dxy: serieDxy }, ['dxy']);
  assert.ok(hc && hc.ativos.length === 1);
  const a = hc.ativos[0];
  assert.ok(a.amostra >= 5);
  assert.equal(typeof a.media, 'number');
  assert.equal(typeof a.mediana, 'number');
  assert.equal(typeof a.dispersao, 'number');
  assert.equal(typeof a.amplitude, 'number');
  assert.ok(a.d1 && a.d5 && a.d20);

  const comp = compararReacaoComHistorico([{ k: 'dxy', n: 'DXY', v: 0.4, pb: false }], hc);
  assert.equal(comp.disponivel, true);
  assert.equal(comp.amostra_insuficiente, false);
  assert.ok(/Correlação histórica não comprova causalidade/i.test(comp.nota));

  // Amostra insuficiente (n=3) deve bloquear conclusividade
  const compInsuf = compararReacaoComHistorico(
    [{ k: 'dxy', n: 'DXY', v: 0.4, pb: false }],
    { n: 3, ativos: [{ k: 'dxy', n: 'DXY', amostra: 3, mediana: 0.3, media: 0.3, dispersao: 0.1, consistencia: 'amostra_insuficiente' }] }
  );
  assert.equal(compInsuf.amostra_insuficiente, true);
  assert.equal(compInsuf.alinhamento_geral, 'inconclusivo');
});
