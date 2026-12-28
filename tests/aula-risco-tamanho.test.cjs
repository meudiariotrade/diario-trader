'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-tamanho', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d);
const soma = (v) => v.reduce((a, b) => a + b, 0), media = (v) => soma(v) / v.length, cem = (n, t) => Math.round((n / t) * 100), pos = (v, f) => [...v].sort((a, b) => a - b)[Math.floor(f * v.length)];
/** Contratos ou ações: sempre para baixo. */
const qt = (orc, unidade) => Math.floor(orc / unidade + 1e-9);

/** Amplitude média: máxima menos mínima, média dos 20 pregões até o dia i. */
const amp = (v, i) => soma(v.slice(i - 19, i + 1).map((x) => x[2] - x[3])) / 20;
/** Fundo com 2 dias de cada lado; compra na confirmação; stop 1 centavo abaixo; sai no stop ou no 20º pregão. */
const O = [];
for (const [t, v] of Object.entries(D)) for (let k = 2; k + 2 < v.length; k++) {
  if (![k - 2, k - 1, k + 1, k + 2].every((j) => v[j][3] > v[k][3])) continue; const i = k + 2, e = v[i][4], st = v[k][3] - 0.01;
  if (i < 19 || e <= st || i + 20 >= v.length) continue;
  let px = v[i + 20][4], stop = false, gap = false; for (let j = i + 1; j <= i + 20; j++) if (v[j][3] <= st) { px = Math.min(st, v[j][1]); stop = true; gap = v[j][1] < st; break; }
  const r = e - st, a = amp(v, i), o = v[i][1];
  O.push({ t, v, d: v[i][0], e, st, r, px, stop, gap, dp: r / e, q: qt(200, r), qc: Math.min(qt(200, r), Math.floor(20000 / e)), forte: e > o && e - o >= 0.6 * a });
}
const stops = O.filter((x) => x.stop), total = (l, q) => soma(l.map((x) => q(x) * (x.px - x.e))), perdas = (q) => stops.map((x) => q(x) * (x.e - x.px));

test('aula do tamanho: 30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = soma(tam);
  assert.ok(tot >= 25900 && tot <= 27500 && tot / 14.2 >= 1800, tot + ' letras'); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/); for (const b of aula.blocos) for (const { t } of b.f) if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]);
});
test('a distância do stop varia e a quantidade vai junto', () => {
  assert.equal(O.length, 539); const dp = O.map((x) => x.dp), q = O.map((x) => x.q);
  perto(pos(dp, 0.1) * 100, 1, 0.05); perto(pos(dp, 0.5) * 100, 2.3, 0.05); perto(pos(dp, 0.9) * 100, 5.5, 0.05);
  assert.deepEqual([pos(q, 0.1), pos(q, 0.5), pos(q, 0.9)], [66, 186, 555]);
  const comum = []; for (const v of Object.values(D)) for (let i = 19; i + 20 < v.length; i++) comum.push((v[i][4] - (Math.min(...v.slice(i - 4, i + 1).map((x) => x[3])) - 0.01)) / v[i][4]); perto(pos(comum, 0.5) * 100, 2.1, 0.05);
  assert.deepEqual([150, 300, 600].map((p) => [qt(200, p * 0.2), qt(200, p * 0.2) * p * 0.2]), [[6, 180], [3, 180], [1, 120]]);
  diz('539 compras', '2,3 por cento', '5,5 por cento', '2,1 por cento', '66 ações', '186', '555');
});
test('100 ações fixas contra a mão calculada com teto de 20 mil', () => {
  assert.equal(stops.length, 358); const f = perdas(() => 100), c = perdas((x) => x.qc);
  assert.ok(Math.min(...f) < 4); assert.deepEqual([Math.round(Math.max(...f)), Math.round(pos(f, 0.5)), Math.floor(pos(f, 0.9) / 10) * 10], [1541, 96, 290]);
  assert.deepEqual([Math.round(pos(c, 0.5)), Math.round(Math.max(...c)), c.filter((x) => x > 400).length], [200, 1425, 12]); assert.ok(stops.filter((x) => x.qc * (x.e - x.px) > 400).every((x) => x.gap));
  assert.deepEqual([Math.round(total(O, (x) => x.qc)), Math.round(total(O, () => 100)), Math.round(media(O.map((x) => 100 * x.r)))], [15605, 2895, 148]);
  const h = O.filter((x) => x.d <= '20250630'), k = O.filter((x) => x.d > '20250630'); assert.deepEqual([Math.round(total(h, (x) => x.qc)), Math.round(total(h, () => 100))], [-8472, -6536]); assert.ok(total(k, (x) => x.qc) > 0 && total(k, () => 100) > 0);
  diz('358', '1.541', 'do meio foi de 96', '290', 'Só 12 das 358', '15.605', '2.895', '148 reais', '8.472 contra 6.536');
});
test('stop curto: quantidade grande e salto pior', () => {
  assert.deepEqual([O.filter((x) => x.q * x.e > 20000).length, O.filter((x) => x.q * x.e > 40000).length], [56, 13]);
  const m = pos(O.map((x) => x.dp), 0.5), lados = [O.filter((x) => x.dp < m), O.filter((x) => x.dp >= m)];
  const r = lados.map((g) => { const s = g.filter((x) => x.stop), gp = s.filter((x) => x.gap), vr = gp.map((x) => (x.e - x.px) / x.r); return [cem(s.length, g.length), cem(gp.length, s.length), +media(vr).toFixed(1), Math.round(media(vr) * 200), vr.filter((x) => x > 2).length]; });
  assert.deepEqual(r.map((x) => [x[0], x[1], x[2], x[4]]), [[78, 18, 2.4, 14], [55, 15, 1.4, 2]]); perto(r[0][3], 477, 1); perto(r[1][3], 273, 1);
  diz('56 das 539', '13 pediriam', '78 em cada 100', '55.', '18 em cada 100', '15 na larga', '2,4 vezes', '1,4 vez', '14 casos contra 2');
});
test('oscilação: a quantidade muda com o papel', () => {
  const par = {}; for (const [t, v] of Object.entries(D)) { const a = v.map((_, i) => (i < 19 ? null : amp(v, i))).filter((x) => x != null); par[t] = [qt(200, Math.min(...a)), qt(200, Math.max(...a))]; }
  assert.deepEqual([par.BOVA11, par.PETR4, par.WEGE3, par.VALE3], [[214, 50], [455, 120], [351, 102], [316, 80]]); assert.ok(Object.values(par).every(([a, b]) => a / b >= 3));
  const v = D.VALE3, i = (d) => v.findIndex((x) => x[0] === d); perto(amp(v, i('20250908')), 0.63); perto(amp(v, i('20260220')), 2.49); assert.equal(qt(20000 * 0.01, 1.1), 181); assert.equal(qt(200, 0.4), 500);
  diz('63 centavos', '316 ações', '2,49', '80 ações', '214 cotas a 50', '455 a 120', '351 a 102', '181 ações');
});
test('lote de 100 e sinal com candle forte', () => {
  const cabem = O.filter((x) => x.q >= 100); assert.deepEqual([cabem.length, O.length - cabem.length], [413, 126]); assert.equal(Math.round(media(cabem.map((x) => Math.floor(x.q / 100) * 100 * x.r))), 164); assert.equal(O.filter((x) => qt(30, x.r) < 100).length, 507);
  const f = O.filter((x) => x.forte), n = O.filter((x) => !x.forte), ganho = (l) => cem(l.filter((x) => x.px > x.e).length, l.length), vr = (l) => +media(l.map((x) => (x.px - x.e) / x.r)).toFixed(2);
  assert.equal(f.length, 99); assert.deepEqual([ganho(f), ganho(n)], [38, 27]); assert.deepEqual([f, n].map((l) => Math.round(total(l, (x) => x.qc) / l.length)), [22, 31]); assert.deepEqual([vr(f), vr(n)], [0.11, 0.12]);
  const a = (l) => l.filter((x) => x.d <= '20250630'), b = (l) => l.filter((x) => x.d > '20250630'); assert.deepEqual([vr(a(f)), vr(a(n)), vr(b(f)), vr(b(n))], [0.24, -0.37, -0.02, 0.64]); assert.deepEqual([a(f).length, b(f).length], [49, 50]);
  diz('em 126 não cabia', '413', '164 reais', '507 das 539', 'Foram 99', '38 em cada 100', 'contra 27', '22 reais', '31', '0,11 contra 0,12', 'divididos em dois pedaços');
});
test('casos reais e contas dos exemplos', () => {
  const ok = (l) => { for (const [a, d, c, v] of l) perto(P(a, d)[c], v); };
  ok([['VALE3', '20240809', 3, 56.5], ['VALE3', '20240813', 4, 56.52], ['VALE3', '20240814', 1, 55.96]]); assert.equal(qt(200, 56.52 - 56.49), 6666); assert.equal(Math.round(6666 * 56.52 / 1000), 377); assert.equal(Math.round(6666 * 0.56), 3733); assert.ok(3733 / 200 > 18.5); assert.equal(Math.floor(20000 / 56.52), 353); assert.equal(Math.round(353 * 0.56), 198);
  ok([['PETR4', '20260408', 3, 44.53], ['PETR4', '20260410', 4, 49.03], ['PETR4', '20260417', 3, 44.87], ['PETR4', '20260512', 4, 45.68]]); assert.equal(qt(200, 4.51), 44); assert.equal(Math.round(44 * 49.03), 2157); assert.equal(Math.round(44 * 4.51), 198); assert.equal(Math.round(44 * 3.35), 147); assert.equal(Math.round(500 * 3.35), 1675); assert.equal(Math.round(44 * (49.03 - 44.87)), 183); assert.equal(Math.round(500 * (49.03 - 44.87)), 2080); assert.equal(qt(200, 46 - 44.52), 135);
  ok([['ITUB4', '20260105', 3, 39.06], ['ITUB4', '20260107', 4, 39.32], ['ITUB4', '20260204', 4, 44.62]]); assert.equal(qt(200, 0.27), 740); assert.equal(Math.round(740 * 5.3), 3922); assert.equal(Math.floor(20000 / 39.32), 508); assert.equal(Math.round(508 * 5.3), 2692);
  ok([['PETR4', '20261022', 4, 57.83], ['PETR4', '20261026', 1, 51.2]]); assert.equal(qt(200, 0.93), 215); assert.equal(Math.round(215 * (57.83 - 51.2)), 1425); assert.equal(Math.round(215 * 57.83 * 0.1), 1243);
  ok([['WEGE3', '20250715', 3, 39.22], ['WEGE3', '20250717', 4, 42.09], ['WEGE3', '20250723', 3, 38.01]]); assert.equal(qt(200, 42.09 - 39.21), 69); assert.equal(Math.round(69 * 2.88), 199); assert.equal(Math.round(500 * 2.88), 1440);
  ok([['VALE3', '20250908', 2, 56.62], ['VALE3', '20260220', 2, 86.81]]);
  assert.equal(qt(200, 1.6), 125); assert.equal(125 * 32, 4000); assert.equal(qt(200, 1.5), 133); assert.equal(Math.min(1000, qt(12000, 30)), 400);
  assert.equal(Math.round(qt(5000, 49.03) * 4.51), 456); assert.equal(Math.round(qt(5000, 39.32) * 0.27), 34);
  assert.equal((50000 - 5000) * 0.01, 450); assert.equal(40000 + 15000 + 7000 - 2000, 60000); assert.equal(100000 * 0.99, 99000); perto(99000 * 0.99, 98010);
  perto(200 * 0.2 + 1.5, 41.5); assert.deepEqual([qt(200, 40), qt(200, 41.5)], [5, 4]); assert.deepEqual([1.5 / (50 * 0.2), 1.5 / (500 * 0.2)].map((x) => +(x * 100).toFixed(1)), [15, 1.5]); assert.equal(40 * 250, 10000);
  assert.equal(qt(3000, 155), 19); assert.equal(19 * 200 * 0.2, 760); assert.equal(150 * 0.2, 30); assert.equal(8 * 10 + 6, 86); assert.deepEqual([qt(100, 86), qt(80, 86)], [1, 0]);
  assert.deepEqual([150, 200, 300, 400].map((p) => qt(200, p * 0.2)), [6, 5, 3, 2]); assert.equal(qt(200, 1001 * 0.2), 0); assert.equal(qt(60, 301 * 0.2), 0);
  diz('6.666 ações', '376 mil', '3.733', '353 ações', '198 reais', '44 ações', '2.157', '147 reais', '1.675', '135', '740 ações', '3.922', '508 ações', '2.692', '1.425', '1.243', '69 ações', '1.440', '456 reais', '41,50', '19 contratos', '760 reais', '86 por contrato');
});
