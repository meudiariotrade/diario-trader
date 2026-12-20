// v1652 — Research, Screener, fichas e PDFs usam a fonte única (DiarioDados): mesmo preço, mesmos múltiplos,
// mesmo Bazin/Graham e o mesmo macro (Selic, IPCA, juro real) em todas as telas.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const PLUS = ler('src/analysis/analises-plus.js');
const AN = ler('src/analysis/analises.js');
const SI_SRC = ler('src/analysis/screeners-inteligencia.js');
const DADOS = ler('src/shared/dados-unicos-v1652.js');
const N = (x) => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const AGORA = Date.parse('2026-12-18T13:00:00Z'); // sexta, pregão aberto (10h em Brasília)

/** Contexto com DiarioDados real e DiarioPreco simulado (TradingView 45,86 para PETR3). */
function contexto(precos = { PETR3: 45.86 }) {
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [AGORA])); } static now() { return AGORA; } }
  const c = { Date: Clock, Intl, N, console, Promise, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} } };
  c.window = c; c.w = c; c.globalThis = c;
  c.DiarioPreco = { get: (tk) => (precos[tk] ? { px: precos[tk], d1: 0.33, at: new Date(AGORA - 60000).toISOString(), fonte: 'TradingView', src: 'TV' } : null), garantir: async () => false };
  vm.createContext(c);
  vm.runInContext(DADOS, c, { filename: 'dados-unicos-v1652.js' });
  return c;
}
const BASE = { ticker: 'PETR3', preco_referencia: 45.71, pl: 4.2, pvp: 1.1, dividend_yield: 8.1, valor_mercado_brl: 6e11, ev_ebitda: 3.5 };

test('v1652 (a): Research (aplicaProfit) fica com o preço único e múltiplos de DiarioDados.multiplos', () => {
  const c = contexto();
  const ini = PLUS.indexOf('function ponteCache('), fim = PLUS.indexOf('function rotacaoArquivo(', ini);
  assert.ok(ini > 0 && fim > ini);
  const row = { ticker: 'PETR3', raw: { ...BASE }, preco: 45.71, pl: 4.2, pvp: 1.1, dy: 8.1, cap: 6e11, ev_ebitda: 3.5 };
  Object.assign(c, { CQ: { owner: 'u1', pf: {}, saved: {} }, SESS: { uid: 'u1' }, st: { rows: { rows: [row] }, X: null } });
  vm.runInContext(PLUS.slice(ini, fim), c);
  vm.runInContext('aplicaProfit()', c);
  const m = c.DiarioDados.multiplos(BASE, 45.86);
  assert.equal(row.preco, 45.86);
  assert.equal(row.pl, m.pl);
  assert.equal(row.dy, m.dy);
  assert.equal(row.pvp, m.pvp);
  assert.equal(row.cap, m.cap);
  assert.equal(+row.pl.toFixed(2), 4.21);
  assert.equal(+row.dy.toFixed(2), 8.07);
  assert.equal(row.precoFonte, 'TradingView');
  // Segunda passada não refaz em cima do refeito.
  vm.runInContext('aplicaProfit()', c);
  assert.equal(row.pl, m.pl);
  // Profit ao vivo no pregão continua marcado como Profit.
  c.DiarioPreco.get = () => ({ px: 46.1, d1: 0.9, at: new Date(AGORA - 30000).toISOString(), src: 'Profit', fonte: 'Profit' });
  vm.runInContext('aplicaProfit()', c);
  assert.equal(row.preco, 46.1); assert.equal(row.profit, 1); assert.equal(row.precoFonte, 'Profit'); assert.equal(c.st.nProfit, 1);
  // LIMITES: P/L além de 200 vira "sem dado".
  const caro = { ticker: 'PETR3', raw: { preco_referencia: 45.71 }, preco: 45.71, pl: 250, pvp: 1, dy: 1, cap: 1 };
  c.st.rows.rows = [caro]; vm.runInContext('aplicaProfit()', c);
  assert.equal(caro.pl, null);
});

test('v1652 (a): o Research não tem mais busca nem mapa de preços próprios', () => {
  const seg = PLUS.slice(PLUS.indexOf('const PX1651='), PLUS.indexOf('function aplicaProfit'));
  assert.doesNotMatch(seg, /fetch\(/);
  assert.doesNotMatch(seg, /ROTA_PX1651|PX1651\.map/);
  assert.match(seg, /D\.garantirPrecos\(tks,'BR'\)/);
  assert.doesNotMatch(seg, /setInterval/);
  assert.match(PLUS, /Fundamentos '\+E\(new Date\(st\.snapshotEm\)/);
  assert.match(PLUS, /Preços '\+E\(new Date\(st\.precoMaisNovo1651\)/);
});

test('v1652 (b): tabela do Screener mostra o mesmo preço e os mesmos múltiplos', () => {
  const c = contexto();
  const ini = AN.indexOf('function pxUnico1652('), fim = AN.indexOf('const mny=', ini);
  assert.ok(ini > 0 && fim > ini);
  vm.runInContext(AN.slice(ini, fim), c);
  const mu = vm.runInContext('multUnico1652', c)({ ...BASE }, 'br');
  const m = c.DiarioDados.multiplos(BASE, 45.86);
  assert.equal(mu.preco, 45.86);
  assert.equal(mu.pl, m.pl);
  assert.equal(mu.dy, m.dy);
  // A célula "Cotação" e a barra de DY usam esses números.
  assert.match(AN, /mu1652=multUnico1652\(row,us\?'us':'br'\),preco=Number\(mu1652\.preco\)/);
  assert.match(AN, /barra\(mu1652\.dy==null\?NaN:Number\(mu1652\.dy\),15\)/);
  // Ficha: simulador, prêmio vs. CDI e "Abaixo do teto" com o mesmo preço.
  assert.match(AN, /data-sim-preco="'\+\(pxUnico1652\(row,m\)\|\|''\)/);
  assert.match(AN, /const mu1652=multUnico1652\(row,m\);/);
  assert.match(AN, /preco:pxUnico1652\(r,'br'\)/);
});

test('v1652 (c): Bazin e Graham do Screener são os do motor único (precoJustoAcao)', () => {
  delete globalThis.DiarioDados;
  const SI = require('../src/analysis/screeners-inteligencia.js');
  const rows = [
    { ticker: 'PETR3', setor: 'Petróleo, Gás e Biocombustíveis', preco_referencia: 45.71, pl: 4.2, pvp: 1.1, dividend_yield: 8.1, roe: 25, valor_mercado_brl: 6e11 },
    { ticker: 'WEGE3', setor: 'Bens Industriais', preco_referencia: 40, pl: 28, pvp: 8, dividend_yield: 1.8, roe: 30 },
    { ticker: 'X', preco_referencia: 25, dpa_12m: 2.4, lpa: 4, vpa: 16 }
  ];
  for (const r of rows) {
    const v = SI.valuationBR(r), pj = SI.precoJustoAcao(r, {});
    assert.equal(v.methods.bazin, pj.bazin, r.ticker + ' Bazin');
    assert.equal(v.methods.graham, pj.graham, r.ticker + ' Graham');
  }
  assert.match(SI_SRC, /const dvU=dynamicValuationBR\(row,/);
});

test('v1652 (c): com o preço único, margens e Bazin/Graham batem entre Screener e Rankings', () => {
  const c = contexto();
  globalThis.DiarioDados = c.DiarioDados;
  try {
    delete require.cache[require.resolve('../src/analysis/screeners-inteligencia.js')];
    const SI = require('../src/analysis/screeners-inteligencia.js');
    const row = { ...BASE, setor: 'Petróleo, Gás e Biocombustíveis', roe: 25 };
    const v = SI.valuationBR(row), pj = SI.precoJustoAcao(row, {});
    assert.equal(v.price, 45.86, 'margem pelo preço único');
    assert.equal(v.methods.bazin, pj.bazin);
    assert.equal(v.methods.graham, pj.graham);
    // LPA e VPA não mudam com o preço: Graham igual ao do retrato.
    const lpa = 45.71 / 4.2, vpa = 45.71 / 1.1;
    assert.ok(Math.abs(v.methods.graham - Math.sqrt(22.5 * lpa * vpa)) < 1e-9);
    assert.ok(Math.abs(v.margins.graham - (v.methods.graham - 45.86) / v.methods.graham * 100) < 1e-9);
  } finally { delete globalThis.DiarioDados; }
});

test('v1652 (d): Ke e Bazin dinâmico usam DiarioDados.macro (Selic, IPCA e juro real)', () => {
  delete require.cache[require.resolve('../src/analysis/screeners-inteligencia.js')];
  const SI = require('../src/analysis/screeners-inteligencia.js');
  const pedidos = [];
  globalThis.DiarioDados = { macro: { valor: (k) => { pedidos.push(k); return { selic: 13.75, ipca12: 4.5 }[k] ?? null; }, juroReal: () => ({ v: 9 }), ntnb: () => null } };
  try {
    const macroAntigo = { brasil: { selic_meta: { valor: 15 }, ipca_12m: { valor: 5.5 } } };
    const dv = SI.dynamicValuationBR({ ticker: 'ABCD3', preco_referencia: 10, pl: 8, pvp: 1, dividend_yield: 6 }, macroAntigo);
    assert.ok(pedidos.includes('selic') && pedidos.includes('ipca12'));
    assert.equal(dv.keNominalPct, 17.25); // 13,75 + 3,5
    assert.equal(dv.yieldBazinPct, 10.5); // juro real 9 + 1,5
    // Sem NTN-B e sem juroReal(): Fisher com a Selic e o IPCA centrais.
    globalThis.DiarioDados.macro.juroReal = () => null;
    const dv2 = SI.dynamicValuationBR({ ticker: 'ABCD3', preco_referencia: 10, pl: 8, pvp: 1, dividend_yield: 6 }, {});
    const fisher = Math.round((((1 + 13.75 / 100) / (1 + 4.5 / 100)) - 1) * 10000) / 100;
    assert.equal(dv2.yieldBazinPct, +(fisher + 1.5).toFixed(2));
  } finally { delete globalThis.DiarioDados; }
  assert.match(SI_SRC, /const mu=macroUnico1652\(macro\);/);
});

test('v1652: macro das outras telas vem do módulo central', () => {
  assert.match(AN, /MU\.valor\('selic'\)|v\('selic'\)/);
  assert.match(AN, /sUs10\?\.v\?\?mu\.us_10y\?\.valor/);
  const R = ler('src/analysis/research-teses-quant.js');
  assert.match(R, /macroValor1652\('selic'\)\?\?macroFiscalObj\(\)/);
  assert.match(R, /const c1652=macroV1652\('cdi'\)/);
  assert.match(R, /const D=DD1652\(\);if\(D\?\.preco/);
  const B = ler('src/analysis/biblioteca-fundamentos-v1637.js');
  assert.doesNotMatch(B, /reservas Selic 14,25% e IPCA 4,8%/);
  assert.match(B, /última leitura guardada no aparelho/);
});

test('v1652: ficha de proventos separa o DY do Research da soma de proventos ÷ preço', () => {
  const F = ler('src/shared/fichas-completas-v1633.js');
  assert.match(F, /\['DY \(o mesmo do Research\)'/);
  assert.match(F, /\['Proventos 12 meses ÷ preço'/);
  const H = ler('src/analysis/historico-fundamentos.js');
  assert.match(H, /const pxAtual=pxU\?\?hoje\?\.c\?\?null;/);
});
