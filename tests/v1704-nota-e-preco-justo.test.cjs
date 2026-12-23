'use strict';
/* v1704 — Nota do Brasil com seis pilares de peso igual e preço justo das ações dos EUA. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const I = require('../src/analysis/screeners-inteligencia.js'), J = require('../src/shared/preco-justo-eua-v1704.js'), F = require('../src/shared/dados-certificados-v1699.js'), P = require('../scripts/screeners-publicos-v897.cjs'), X = require('./fixtures/v1702-eua.json');
const linha = { ticker: 'XPTO3', setor: 'Bens Industriais', roe: 18, roic: 15, margem_liquida: 10, pl: 8, ev_ebitda: 6, conversao_caixa: 1.1, volatilidade_12m: 30, dividend_yield: 7, momentum_12_1: 10 };
const nota = (o) => I.diagnostics('BR', { ...linha, ...o }).modelScore;

test('nota: seis pilares que somam 100, e quem oscila menos ou gera mais caixa pontua mais', () => {
  assert.equal(I.weights.BR.length, 6); assert.equal(I.weights.BR.reduce((t, g) => t + g.weight, 0), 100); assert.equal(I.financeWeights.BR.reduce((t, g) => t + g.weight, 0), 100);
  assert.ok(nota({ volatilidade_12m: 20 }) > nota({}) && nota({}) > nota({ volatilidade_12m: 60 })); assert.ok(nota({ conversao_caixa: 1.4 }) > nota({ conversao_caixa: 0.3 }));
});
test('nota: prejuízo vale zero em preço e caixa; antes a linha sem P/L escapava da punição', () => {
  const d = I.diagnostics('BR', { ...linha, roe: -5, margem_liquida: -3, pl: null, conversao_caixa: null }), g = (id) => d.parts.find((p) => p.id === id);
  assert.equal(g('caixa').score, 0); assert.ok(g('valuation').score <= 50); assert.equal(d.coverage, 100, 'não é falta de dado');
});
test('nota: sem oscilação ou caixa os outros dividem o peso, e a soma das partes é a nota; sem lucro nem preço não há nota', () => {
  const d = I.diagnostics('BR', { ...linha, volatilidade_12m: null, conversao_caixa: null }); assert.ok(d.modelScore > 0); assert.ok(Math.abs(d.parts.reduce((t, p) => t + (p.points || 0), 0) - d.modelScore) < 0.05);
  assert.equal(nota({ momentum_12_1: null }), null); assert.equal(I.diagnostics('US', { ticker: 'AAPL', roe: 30 }).modelScore, null);
});
test('oscilação de 12 meses: ignora o mês em aberto e pede 9 retornos', () => {
  const ts = Array.from({ length: 14 }, (_, i) => Date.UTC(2025, 10 + i, 15) / 1000), v = ts.map((_, i) => 100 * (i % 2 ? 1.1 : 1));
  const a = P.volatilidadeDeMeses(ts, v, '2026-12-23'); assert.ok(a > 30 && a < 40, String(a)); const w = [...v]; w[13] = 900; assert.equal(P.volatilidadeDeMeses(ts, w, '2026-12-23'), a); assert.equal(P.volatilidadeDeMeses(ts.slice(0, 8), v, '2026-12-23'), null);
});

const ficha = { ate: '2026-09-30', moeda: 'USD', sic: 3571, fin: false, acoes: 100, rec: 1000, fco: 220, capex: 20, anos: [2022, 2023, 2024, 2025].map((a, i) => ({ a, rec: 800 + i * 50, fcl: (800 + i * 50) * 0.2 })) };
const c = (o = {}, p = {}) => J.calcular({ ...ficha, ...o }, { preco: 30, us10y: 4.5, ...p });
test('EUA: conta refeita à mão, cenários em ordem e crescimento embutido volta ao preço', () => {
  const v = c(), g = v.g / 100, k = 0.09; let f = 200, s = 0; for (let i = 1; i <= 10; i++) { f *= 1 + (i <= 5 ? g : g + (0.025 - g) * (i - 5) / 5); s += f / (1 + k) ** i; } s += f * 1.025 / (k - 0.025) / (1 + k) ** 10;
  assert.ok(Math.abs(v.justo - s / 100) < 0.02, v.justo + ' ' + s / 100); assert.equal(v.ke, 9); assert.ok(v.pess < v.justo && v.justo < v.otim); assert.ok(Math.abs(J.descontar(v.base, v.embute, v.ke) / 100 - 30) < 0.02);
  assert.ok(c({}, { us10y: 6 }).justo < v.justo, 'juro maior, preço justo menor');
});
test('EUA: remuneração em ações é custo e crescimento tem teto', () => {
  assert.ok(c({ sbc: 50 }).justo < c().justo); assert.equal(c({ anos: ficha.anos.map((a, i) => ({ a: a.a, rec: 100 * 3 ** i, fcl: 20 * 3 ** i })) }).g, J.PREMISSAS.tetoCresc);
});
test('EUA: sem base não há número, há motivo', () => {
  for (const [o, p, re] of [[{ fco: 5 }, {}, /negativo/], [{ sic: 6798 }, {}, /REIT/], [{ anos: ficha.anos.slice(0, 2) }, {}, /3 anos/], [{}, { us10y: null }, /juro/], [{ moeda: 'CAD' }, {}, /moeda/], [{ sic: 6211 }, {}, /clientes/], [{ acoes: null }, {}, /ações/], [{}, { preco: 0.5 }, /faixa/]]) { const v = c(o, p); assert.equal(v.justo, null, String(re)); assert.match(v.motivo, re); assert.match(J.explica(v), re); }
});
test('EUA: dados reais. Apple por caixa, JPMorgan por patrimônio', () => {
  const f = (t) => F.fichaUS(t, X.contas[t]), a = J.calcular(f('AAPL'), { preco: X.linhas.AAPL.preco_referencia, us10y: 4.2 }), j = J.calcular(f('JPM'), { preco: X.linhas.JPM.preco_referencia, us10y: 4.2 });
  assert.equal(a.metodo, 'Caixa descontado'); assert.ok(a.sbc > 1e10); assert.ok(a.justo > 50 && a.justo < X.linhas.AAPL.preco_referencia); assert.equal(j.metodo, 'P/VP justificado'); assert.ok(Math.abs(j.pvpJusto - (j.roe - 3) / (j.ke - 3)) < 0.02);
  assert.equal(F.limparFicha(f('AAPL')).sbc, X.contas.AAPL.sbc);
  for (const p of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(p, 'utf8'), /preco-justo-eua-v1704/);
});
test('calculadora DCF dos EUA mostra o resultado: a caixa de saída tem a classe que a conta procura', () => {
  const s = fs.readFileSync('src/analysis/analises-plus.js', 'utf8'), i = s.indexOf('data-calc="dcfus"'); assert.ok(i > 0); assert.match(s.slice(i, i + 2500), /class="ap-res"/); assert.doesNotMatch(s, /ap-calc-out/);
});
