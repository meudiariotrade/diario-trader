const test = require('node:test');
const assert = require('node:assert/strict');

const rec = require('../src/shared/data-recovery-engine-v1409.js');
const sec = require('../scripts/sec-fundamentos.cjs');
const hist = require('../scripts/cvm-historico.cjs');

const anoPassado = new Date().getUTCFullYear() - 1;
const fimRecente = `${anoPassado}-12-31`;
const secCom = (balanco, extra = {}) => ({ gerado_em: new Date().toISOString(), tickers: { TSTX: { cik: '0000000001', ...extra, balanco } } });
const linhaUs = { ticker: 'TSTX', preco_referencia: 50, market_cap_usd: 5000, roe: null, roic: null, div_liq_ebitda: null, pl: null, eps_growth_yoy: null };
const balBase = { exercicio: fimRecente, moeda: 'USD', namespace: 'us-gaap', formulario: '10-K', lucro_liquido: 250, patrimonio_liquido: 1000,
  ebit: 300, depreciacao_amortizacao: 50, divida_bruta: 400, caixa: 100, imposto_renda: 60, lucro_antes_ir: 300 };

test('v1428-1: P/L, crescimento do lucro e Graham pelo 10-K quando a fonte de mercado não traz', () => {
  const r = rec.auditarERecuperarAtivo({ ticker: 'TSTX', mercado: 'US', screenerRow: linhaUs, recuperar: true,
    sec: secCom({ ...balBase, lucro_liquido_anterior: 200, exercicio_anterior: `${anoPassado - 1}-12-31` }) });
  assert.equal(r.indicadores.pl.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.pl.valor, 20);
  assert.equal(r.indicadores.crescimento_lucros.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.crescimento_lucros.valor, 25);
  assert.equal(r.indicadores.preco_justo.status, rec.ESTADOS.OK);
  // ações = 5000/50 = 100; LPA 2,5; VPA 10; √(22,5 × 2,5 × 10) = 23,72
  assert.equal(r.indicadores.preco_justo.valor, 23.72);
});

test('v1428-2: prejuízo no exercício anterior vira base negativa no crescimento do lucro', () => {
  const r = rec.auditarERecuperarAtivo({ ticker: 'TSTX', mercado: 'US', screenerRow: linhaUs, recuperar: true,
    sec: secCom({ ...balBase, lucro_liquido_anterior: -30, exercicio_anterior: `${anoPassado - 1}-12-31` }) });
  assert.equal(r.indicadores.crescimento_lucros.causa, rec.CAUSAS.BASE_NEGATIVA);
});

test('v1428-3: 10-K sem nenhuma dívida informada calcula ROIC e DL/EBITDA com dívida zero', () => {
  const r = rec.auditarERecuperarAtivo({ ticker: 'TSTX', mercado: 'US', screenerRow: linhaUs, recuperar: true,
    sec: secCom({ ...balBase, divida_bruta: null, sem_divida_informada: true }) });
  assert.equal(r.indicadores.roic.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.dl_ebitda.status, rec.ESTADOS.OK);
  assert.match(r.indicadores.dl_ebitda.metodologia, /não informa dívida/);
});

test('v1428-4: código SIC de banco ou seguradora torna DL/EBITDA não aplicável', () => {
  for (const sic of ['6022', '6331']) {
    const r = rec.auditarERecuperarAtivo({ ticker: 'TSTX', mercado: 'US', screenerRow: { ...linhaUs, setor: 'Finance' }, recuperar: true,
      sec: secCom(balBase, { sic }) });
    assert.equal(r.indicadores.dl_ebitda.status, rec.ESTADOS.NOT_APPLICABLE, sic);
  }
});

test('v1428-5: empresa sem 10-K ainda tem o motivo "não publicado"', () => {
  const s = { gerado_em: new Date().toISOString(), tickers: {}, sem_relatorio_anual: { TSTX: { cik: '1', sic: '2834', ultimo_formulario: 'S-1', ultimo_registro: '2026-10-01' } } };
  const r = rec.auditarERecuperarAtivo({ ticker: 'TSTX', mercado: 'US', screenerRow: linhaUs, recuperar: true, sec: s });
  const pend = Object.values(r.indicadores).filter((x) => x.status === rec.ESTADOS.MISSING);
  assert.ok(pend.length > 0);
  for (const p of pend) assert.equal(p.causa, rec.CAUSAS.NAO_PUBLICADO, p.indicador);
  assert.match(pend[0].metodologia, /S-1 em 2026-10-01/);
});

test('v1428-6: ROIC e DL/EBITDA pela CVM também para ação sem negociação', () => {
  const cnpj = '44444444000191';
  const cvm = { gerado_em: new Date().toISOString(), tickers: { SNEG3: cnpj }, empresas: { [cnpj]: { n: 'SEM NEG SA', a: {
    [String(anoPassado - 1)]: { rec: 900, luc: 80, pl: 1000, div: 300, cx: 100, acoes: 100, ebit: 150, da: 50 },
    [String(anoPassado)]: { rec: 1000, luc: 100, pl: 1000, div: 300, cx: 100, acoes: 100, ebit: 200, da: 50 } } } } };
  const r = rec.auditarERecuperarAtivo({ ticker: 'SNEG3', mercado: 'BR', cvm, recuperar: true, screenerRow: null });
  assert.equal(r.indicadores.roic.status, rec.ESTADOS.OK);
  assert.equal(r.indicadores.roic.valor, 11); // 200 × 0,66 ÷ 1200
  assert.equal(r.indicadores.dl_ebitda.valor, 0.8); // 200 ÷ 250
});

test('v1428-7: SEC escolhe a série mais recente entre conceitos do lucro', () => {
  const fact = (end, val) => ({ end, val, fy: Number(end.slice(0, 4)), fp: 'FY', form: '10-K', start: `${end.slice(0, 4)}-01-01`, accn: '0000000001-25-000001', filed: end });
  const facts = { 'us-gaap': {
    NetIncomeLoss: { units: { USD: [fact('2012-12-31', 10)] } },
    ProfitLoss: { units: { USD: [fact(`${anoPassado}-12-31`, 99)] } },
  } };
  const s = sec.primeiro(facts, ['NetIncomeLoss', 'ProfitLoss']);
  assert.ok(s);
  assert.equal(s.tag, 'ProfitLoss');
});

test('v1428-8: CVM lê EBIT (DRE 3.05) e D&A (ajustes do DFC)', () => {
  const cab = 'CNPJ_CIA;DT_REFER;VERSAO;DENOM_CIA;CD_CVM;GRUPO_DFP;MOEDA;ESCALA_MOEDA;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA;ST_CONTA_FIXA';
  const l = (cd, ds, vl) => `11.111.111/0001-11;2025-12-31;1;X;1;G;REAL;MIL;ÚLTIMO;2025-01-01;2025-12-31;${cd};${ds};${vl};S`;
  const emps = new Map([['11111111000111', { anos: {}, grupo: {} }]]);
  hist.aplicaDRE([cab, l('3.01', 'Receita', '1000'), l('3.05', 'Resultado Antes do Resultado Financeiro e dos Tributos', '150'), l('3.11', 'Lucro', '90')].join('\n'), emps, 2025, 'con');
  hist.aplicaDFC([cab, l('6.01.01.02', 'Depreciação e amortização', '-40'), l('6.01.01.03', 'Amortização de custos de captação', '5'), l('6.01.01.04', 'Exaustão', '10')].join('\n'), emps, 2025, 'con');
  const a = emps.get('11111111000111').anos[2025];
  assert.equal(a.ebit, 150000);
  assert.equal(a.da, 50000);
});
