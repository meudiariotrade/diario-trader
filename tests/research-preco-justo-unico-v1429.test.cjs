const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SI = require('../src/analysis/screeners-inteligencia.js');

const macro = { brasil: { selic_meta: { valor: 14.0 }, ipca_12m: { valor: 4.5 } } };
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v1429: preço justo único = média dos métodos do perfil (mesmos números do valuation dinâmico)', () => {
  const row = { ticker: 'EGIE3', setor: 'Energia Elétrica', preco_referencia: 40, pl: 10, pvp: 2.5, dividend_yield: 7.0, roe: 22 };
  const pj = SI.precoJustoAcao(row, macro);
  const dv = SI.dynamicValuationBR(row, macro);
  assert.equal(pj.graham, dv.graham);
  assert.equal(pj.bazin, dv.bazinDin);
  assert.equal(pj.gordon, dv.gordonDin);
  assert.equal(pj.justo, dv.justo);
  { const j = Math.round(pj.justo * 100) / 100; assert.ok(Math.abs(pj.margem - ((j - 40) / j) * 100) < 1e-9); };
  assert.ok(Math.abs(pj.upside - (pj.justo / 40 - 1) * 100) < 1e-9);
});

test('v1429: cíclicas misturam EV/EBITDA de ciclo (65%) no preço justo', () => {
  const row = { ticker: 'VALE3', setor: 'Mineração', preco_referencia: 60, pl: 6, pvp: 1.3, ev_ebitda: 4, div_liq_ebitda: 0.5, dividend_yield: 8, roe: 19, valor_mercado_brl: 270e9 };
  const pj = SI.precoJustoAcao(row, macro);
  const dv = SI.dynamicValuationBR(row, macro);
  assert.ok(pj.cicloEvEbitda > 0);
  assert.ok(Math.abs(pj.justo - (dv.justo * 0.35 + pj.cicloEvEbitda * 0.65)) < 1e-9);
  assert.match(pj.metodo, /ciclo/);
});

test('v1429: Rankings, PDF de valuation, Análises e PDF de cobertura leem a mesma fonte', () => {
  assert.match(ler('src/analysis/analises-plus.js'), /SI\.precoJustoAcao\(rRec,macro,\{isBanco\}\)/);
  assert.match(ler('src/analysis/screeners-relatorio.js'), /precoJustoAcao/);
  assert.match(ler('src/analysis/analises.js'), /precoJustoAcao/);
  const plus = ler('src/analysis/analises-plus.js');
  assert.match(plus, /const alvo=N\(teseAt\?\.alvo\)\|\|r\.justo\|\|base;/);
  assert.doesNotMatch(plus, /const met=semDivVal\?/);
});
