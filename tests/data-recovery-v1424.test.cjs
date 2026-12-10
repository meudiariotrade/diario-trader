const test = require('node:test');
const assert = require('node:assert/strict');

const rec = require('../src/shared/data-recovery-engine-v1409.js');
const comp = require('../scripts/fundamentos-complemento-v1423.cjs');
const sec = require('../scripts/sec-fundamentos.cjs');

const fimRecente = `${new Date().getUTCFullYear() - 1}-12-31`;
const secCom = (balanco) => ({ gerado_em: new Date().toISOString(), tickers: { TSTX: { cik: '0000000001', balanco } } });
const linhaUs = { ticker: 'TSTX', preco_referencia: 50, roe: null, roic: null, div_liq_ebitda: null, pl: null, margem_liquida: -5 };

test('v1424-1: EUA sem ROE na fonte de mercado recebe ROE calculado pelo 10-K', () => {
  const r = rec.auditarERecuperarAtivo({
    ticker: 'TSTX', mercado: 'US', screenerRow: { ...linhaUs, margem_liquida: 10 }, recuperar: true,
    sec: secCom({ exercicio: fimRecente, moeda: 'USD', namespace: 'us-gaap', formulario: '10-K', lucro_liquido: 120, patrimonio_liquido: 1000,
      ebit: 200, depreciacao_amortizacao: 50, divida_bruta: 400, caixa: 100, imposto_renda: 40, lucro_antes_ir: 160 }),
  });
  assert.equal(r.indicadores.roe.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.roe.valor, 12);
  assert.equal(r.indicadores.dl_ebitda.valor, 1.2);
  assert.equal(r.indicadores.roic.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.roic.valor, 11.54);
});

test('v1424-2: patrimônio e EBITDA negativos viram "base negativa", não pendência', () => {
  const r = rec.auditarERecuperarAtivo({
    ticker: 'TSTX', mercado: 'US', screenerRow: linhaUs, recuperar: true,
    sec: secCom({ exercicio: fimRecente, moeda: 'USD', namespace: 'us-gaap', formulario: '10-K', lucro_liquido: -50, patrimonio_liquido: -300,
      ebit: -80, depreciacao_amortizacao: 10, divida_bruta: 500, caixa: 50 }),
  });
  for (const k of ['roe', 'dl_ebitda', 'pl']) {
    assert.equal(r.indicadores[k].status, rec.ESTADOS.INSUFFICIENT_DATA, k);
    assert.equal(r.indicadores[k].causa, rec.CAUSAS.BASE_NEGATIVA, k);
  }
  // capital investido positivo (dívida > patrimônio negativo): ROIC negativo é um número real
  assert.ok(r.indicadores.roic.valor < 0);
});

test('v1424-3: balanço antigo da SEC não é usado', () => {
  const r = rec.auditarERecuperarAtivo({
    ticker: 'TSTX', mercado: 'US', screenerRow: linhaUs, recuperar: true,
    sec: secCom({ exercicio: '2019-12-31', moeda: 'USD', namespace: 'us-gaap', lucro_liquido: 10, patrimonio_liquido: 100 }),
  });
  assert.equal(r.indicadores.roe.status, rec.ESTADOS.MISSING);
});

test('v1424-4: unit sem ROIC/DL-EBITDA usa a ação da mesma empresa (mesmo CNPJ), nunca de outra', () => {
  const cnpj = '22222222000191';
  const cvm = { gerado_em: '2026-12-09', tickers: { UNIT11: cnpj, OUTR3: '33333333000191' }, empresas: { [cnpj]: { n: 'UNIT SA', a: { '2025': { rec: 10, luc: 1, pl: 10, acoes: 1 } } } } };
  const complementoBR = { rows: [
    { ticker: 'UNIT3', emissor_cnpj: cnpj, preco_referencia: 10, roic: 9.5, div_liq_ebitda: 2.1 },
    { ticker: 'OUTR3', preco_referencia: 10, roic: 50, div_liq_ebitda: 9 },
  ], nao_encontrados: [] };
  const r = rec.auditarERecuperarAtivo({ ticker: 'UNIT11', mercado: 'BR', cvm, complementoBR, recuperar: true,
    screenerRow: { ticker: 'UNIT11', preco_referencia: 30, roe: 10, roic: null, div_liq_ebitda: null } });
  assert.equal(r.indicadores.roic.valor, 9.5);
  assert.equal(r.indicadores.dl_ebitda.valor, 2.1);
  assert.match(r.indicadores.roic.fonte, /UNIT3/);
});

test('v1424-5: EBITDA negativo no complemento B3 classifica DL/EBITDA como base negativa', () => {
  const cnpj = '44444444000191';
  const cvm = { gerado_em: '2026-12-09', tickers: { NEGA3: cnpj }, empresas: { [cnpj]: { n: 'NEGA SA', a: { '2025': { rec: 10, luc: -1, pl: 10, acoes: 1 } } } } };
  const complementoBR = { rows: [{ ticker: 'NEGA3', preco_referencia: 5, roe: -10, roic: -4, ebitda_ttm: -1000 }], nao_encontrados: [] };
  const r = rec.auditarERecuperarAtivo({ ticker: 'NEGA3', mercado: 'BR', cvm, complementoBR, recuperar: true });
  assert.equal(r.indicadores.dl_ebitda.causa, rec.CAUSAS.BASE_NEGATIVA);
});

test('v1424-6: coletor inclui ON/PN das units e lê EBITDA/dívida líquida à parte', async () => {
  const cvm = { tickers: { ALUP11: '08364948000138' }, empresas: {} };
  const classes = comp.listarClassesDeUnits(cvm);
  assert.deepEqual([...classes.keys()].sort(), ['ALUP3', 'ALUP4']);
  const linha = (tk) => ({ s: 'BMFBOVESPA:' + tk, d: comp.COLUNAS_BR.map((c) => (c === 'close' ? 10 : null)) });
  const consultar = async (parte, _t, colunas) =>
    colunas && colunas !== comp.COLUNAS_BR ? parte.map((tk) => ({ s: 'BMFBOVESPA:' + tk, d: [500, 1000] })) : parte.filter((t) => t !== 'ALUP4').map(linha);
  const res = await comp.coletar(['ALUP11'], consultar, new Date(), classes);
  const alup3 = res.rows.find((r) => r.ticker === 'ALUP3');
  assert.equal(alup3.emissor_cnpj, '08364948000138');
  assert.equal(alup3.ebitda_ttm, 500);
  assert.equal(alup3.divida_liquida, 1000);
  assert.ok(!res.naoEncontrados.includes('ALUP4'), 'classe de unit não vira "sem negociação"');
});

test('v1424-7: SEC lê 20-F em IFRS e soma dívida de curto e longo prazo do mesmo balanço', () => {
  const f = (val, end, start, form = '20-F') => ({ val, end, start, form, accn: '0000000001-25-000001', filed: '2025-03-01' });
  const facts = { 'ifrs-full': {
    ProfitLossAttributableToOwnersOfParent: { units: { EUR: [f(50, '2024-12-31', '2024-01-01')] } },
    Equity: { units: { EUR: [f(400, '2024-12-31')] } },
    NoncurrentBorrowings: { units: { EUR: [f(300, '2024-12-31')] } },
    CurrentBorrowings: { units: { EUR: [f(20, '2024-12-31')] } },
  } };
  const b = sec.balanco(facts);
  assert.equal(b.namespace, 'ifrs-full');
  assert.equal(b.moeda, 'EUR');
  assert.equal(b.divida_bruta, 320);
  assert.equal(b.patrimonio_liquido, 400);
});

test('v1424-8: ROIC BR pelo EBIT 12m e capital da DFP; capital negativo vira base negativa', () => {
  const mk = (pl) => ({ gerado_em: '2026-12-09', tickers: { ROIC3: '55555555000191' },
    empresas: { '55555555000191': { n: 'ROIC SA', a: { '2025': { rec: 1000, luc: 50, pl, div: 400, cx: 100, acoes: 10 } } } } });
  const complementoBR = { rows: [{ ticker: 'ROIC3', preco_referencia: 10, margem_operacional: 20, receita_ttm: 1000 }], nao_encontrados: [] };
  const ok = rec.auditarERecuperarAtivo({ ticker: 'ROIC3', mercado: 'BR', cvm: mk(700), complementoBR, recuperar: true });
  assert.equal(ok.indicadores.roic.status, rec.ESTADOS.OK);
  assert.equal(ok.indicadores.roic.valor, 13.2);
  const neg = rec.auditarERecuperarAtivo({ ticker: 'ROIC3', mercado: 'BR', cvm: mk(-900), complementoBR, recuperar: true });
  assert.equal(neg.indicadores.roic.causa, rec.CAUSAS.BASE_NEGATIVA);
});
