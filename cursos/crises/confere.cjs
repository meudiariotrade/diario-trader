'use strict';
/* Refaz as contas do curso e confere os casos da B3 (até 18/12/2026). */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const B3 = JSON.parse(fs.readFileSync(path.join(__dirname, '../../dados-publicos/curso-casos-b3.json'), 'utf8')).ativos, G = require('./graficos.cjs');
const O = 1, H = 2, L = 3, C = 4, V = 5, FIM = '20261218';
const ig = (a, b, d = 2) => assert.ok(Math.abs(a - b) <= 0.5 * 10 ** -d + 1e-9, a + ' != ' + b);
const p = (k, d) => { const x = B3[k].find((y) => y[0] === d); assert.ok(x, k + ' sem ' + d); return x; };
const soma = (l) => l.reduce((a, b) => a + b, 0);
const texto = (n) => fs.readFileSync(path.join(__dirname, n + '.md'), 'utf8');
const tem = (n, ...ss) => ss.forEach((s) => assert.ok(texto(n).includes(s), n + ' sem: ' + s));
/* preços ajustados pelas bonificações */
const BON = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= FIM).map((x) => { let f = 1; for (const [d, q] of BON[k] || []) if (x[0] < d) f *= q; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5]]; })]));

/* capítulo 1: queda de 5% num dia contra dia comum */
{
  const q = [], base = [];
  for (const v of Object.values(AJ)) for (let i = 1; i < v.length - 20; i++) { const y = { d: v[i][0], ret: v[i + 20][C] / v[i][C] - 1 }; base.push(y); if (v[i][C] / v[i - 1][C] - 1 <= -0.05) q.push(y); }
  const up = (l) => l.filter((y) => y.ret > 0).length, med = (l) => 100 * soma(l.map((y) => y.ret)) / l.length;
  assert.deepStrictEqual([q.length, up(q)], [28, 11]); ig(up(q) / q.length * 100, 39, 0); ig(up(base) / base.length * 100, 53, 0); ig(med(q), -0.5); ig(med(base), 0.81);
  tem('01', '28 casos', 'em 11 deles, ou 39%', '53%', '−0,50%', '+0,81%');
}
ig(100 * 1.25 ** 4, 244.14); ig(100 * 1.08 ** 4, 136.05); ig(244.14 / 136.05, 1.79); ig(3e5 * 0.008, 2400); ig(3e5 * 0.012, 3600); ig((196 - 112) / 196 * 100, 42.9, 1); ig((196 / 112 - 1) * 100, 75, 0); ig(1.2 ** 2, 1.44); ig(1.05 ** 2, 1.1025, 4);

/* capítulo 2 */
ig((9300 - 9000), 300); ig((23 / 16 - 1) * 100, 43.75); ig((23 / 16) ** 0.25, 1.095, 3); ig((500 - 229) / 229, 1.18); ig(0.07 / 0.10, 0.7);

/* capítulo 3 */
ig(70 / 0.8, 87.5); ig((100 - 87.5) / 100 * 100, 12.5, 1); ig(8000 * 5 * 0.12, 4800); ig(60 * 1.6, 96); ig(4 * 15, 60);

/* capítulo 4 */
ig(100 * 1.15 ** 5, 201, 0); ig(100 * 1.05 ** 5, 128, 0); ig((201 / 128 - 1) * 100, 57, 0); ig(180000 * 0.65, 117000); ig(2000 * 12 / 5e5 * 100, 4.8, 1); ig(2400 * 12 / 8e5 * 100, 3.6, 1); ig(2000 * 12 / 6e5 * 100, 4, 0);
ig(p('WEGE3', '20241211')[C], 58.55); ig(p('WEGE3', '20250429')[C], 50.47); ig(p('WEGE3', '20250430')[C], 44.64); ig((1 - 44.64 / 50.47) * 100, 11.6, 1); ig(p('WEGE3', '20251008')[C], 35.5);
ig((58.55 - 35.5) / 58.55 * 100, 39.4, 1); ig((58.55 / 35.5 - 1) * 100, 64.9, 1); ig(100 * 0.5 * 1.3, 65); ig(65 * 0.7, 45.5); ig(1.6 * 0.6, 0.96);

/* capítulo 5 */
ig(100 * 1.01 ** 12, 112.68); ig(100 * 1.05 ** 12, 179.59); ig(100 * 1.1 ** 12, 313.84); assert.ok(1000 * 1.1 ** 36 > 30000); ig(1.08 ** 12, 2.518, 3); ig(2.518 * 2.518, 6.34, 2); ig(5000 * 6.341, 31705, 0);
ig(1e6 * 1.1 ** 6, 1771561, 0); ig(0.15 * 0.7, 0.105, 3); ig((1 / 0.895 - 1) * 100, 11.7, 1); ig(8 * 0.7, 5.6, 1); ig(60 * 0.7, 42);

/* capítulo 6 */
for (const [d, v] of [['20250403', 128.1], ['20250408', 121.04], ['20250409', 124.55]]) ig(p('BOVA11', d)[C], v);
ig(p('VALE3', '20250403')[C], 54.87); ig(p('VALE3', '20250408')[C], 49.2); ig((1 - 121.04 / 128.1) * 100, 5.5, 1); ig((128.1 / 121.04 - 1) * 100, 5.8, 1);
ig(p('BOVA11', '20261023')[C], 201.69); ig(p('BOVA11', '20261026')[O], 169); ig((1 - 169 / 201.69) * 100, 16.2, 1);
{ const i = B3.BOVA11.findIndex((x) => x[0] === '20261026'), m = soma(B3.BOVA11.slice(i - 20, i).map((x) => x[V])) / 20; assert.ok(B3.BOVA11[i][V] / m > 3.7 && B3.BOVA11[i][V] / m < 4.1); }
G['gap-seis'].x.forEach((k, j) => ig((p(k, '20261026')[O] / p(k, '20261023')[C] - 1) * 100, G['gap-seis'].s[0][1][j], 1));
ig((190 - 185) * 500, 2500); ig((190 - 169) * 500, 10500); ig(10500 / 2500, 4.2, 1); ig(100 * 1.01 * 1.15, 116.15); ig(116.15 - 111, 5.15); ig(10 * 5.6 - 10 * 4, 16); tem('06', 'R$ 116,15', 'R$ 5,15');

/* capítulo 7 */
ig(20 + 18 + 10 + 2, 50); ig(50 / 0.9, 55.56); ig(55.56 - 50, 5.56); ig((320 - 250) / 320 * 100, 22, 0);

/* capítulo 8 */
ig(100 / 30, 3.33); ig(3000 * 0.98 - 2900, 40); ig(3000 * 0.96 - 2900, -20); ig(3e5 * 0.95 - 3e5 * 0.7, 75000); ig(1200 / 4000, 0.3); ig(1750 / 4000 * 100, 43.75); ig((1750 / 1200 - 1) * 100, 45.8, 1);

/* capítulo 9 */
ig((2 / 1.21 - 1) * 100, 65, 0); ig((1 - 1.21 / 2) * 100, 39.5, 1); ig((1 - 29400 / 73500) * 100, 60, 0); ig((73500 / 29400 - 1) * 100, 150, 0); ig((800 / 125) ** 0.1, 1.204, 3);
ig((1 - 63500 / 119500) * 100, 47, 0); ig(100000 / 4, 25000); ig(80000 / 5, 16000); ig((1.12 / 1.08 - 1) * 100, 3.7, 1); ig(p('BOVA11', '20261005')[H], 207); ig(p('BOVA11', '20261026')[O], 169);
assert.strictEqual(Math.max(...B3.BOVA11.filter((x) => x[0] <= FIM).map((x) => x[H])), 207);

/* capítulo 10: preço esticado */
function esticado(ate) {
  const s = [], b = []; let ep = 0;
  for (const [k, v] of Object.entries(AJ)) { let ult = -99; for (let i = 199; i < v.length - 60; i++) {
    if (ate && v[i + 60][0] >= ate) continue;
    const c = v[i][C], mm = soma(v.slice(i - 199, i + 1).map((x) => x[C])) / 200, y = { k, d: v[i][0], up: v[i + 60][C] > c, q: Math.min(...v.slice(i + 1, i + 61).map((x) => x[L])) / c - 1 <= -0.1 };
    b.push(y); if (c > mm * 1.15) { s.push(y); if (i - ult > 60) ep++; ult = i; }
  } }
  const pc = (l, f) => Math.round(100 * l.filter((y) => y[f]).length / l.length);
  return { n: s.length, r: [pc(s, 'up'), pc(b, 'up'), pc(s, 'q'), pc(b, 'q')], ep, ds: s.map((y) => y.d).sort() };
}
{
  const e = esticado(); assert.deepStrictEqual([e.n, e.r, e.ep], [615, [36, 56, 54, 35], 8]); assert.ok(e.ds[0].startsWith('202410') && e.ds.at(-1).startsWith('202609'));
  const f = esticado('20261026'); e.r.forEach((x, i) => assert.ok(Math.abs(x - f.r[i]) <= 3));
  assert.deepStrictEqual(G.esticado.s.map((s) => s[1]), [[36, 54], [56, 35]]);
  tem('10', '615 dias', '36% deles, contra 56%', 'em 54%, contra 35%', 'são apenas 8');
}
{ let n = 0, q = 0; for (const v of Object.values(AJ)) for (let i = 1; i < v.length; i++) { n++; if (v[i][O] / v[i - 1][C] - 1 <= -0.03) q++; } assert.deepStrictEqual([q, n], [35, 4446]); tem('10', '35 de 4.446'); }
G.recuperacao.x.forEach((_, i) => { const q = [0.1, 0.2, 0.4, 0.6][i]; ig((1 / (1 - q) - 1) * 100, G.recuperacao.s[0][1][i], 1); });
ig(p('ITUB4', '20261023')[C], 48.3); ig(p('ITUB4', '20261026')[O], 42); assert.ok(p('ITUB4', '20261023')[L] > 46);
ig(48.3 - 46, 2.3); ig(48.3 - 42, 6.3); ig(6.3 / 2.3, 2.7, 1); assert.strictEqual(Math.floor(1000 / 2.3), 434); ig(434 * 48.3, 20962, 0); assert.strictEqual(Math.floor(20000 / 48.3), 414); ig(414 * 6.3, 2608.2); ig(3 / 15 * 100, 20); ig((1 / 0.75 - 1) * 100, 33.3, 1); ig(30000 / 4000, 7.5, 1); ig(50000 * 0.02 * 4, 4000);

/* datas dos gráficos reais existem no pregão */
for (const [n, g] of Object.entries(G)) if (g.b3) for (const [d] of g.m || []) assert.ok(d <= FIM && p(g.b3, d), n);
console.log('crises: contas e casos conferidos');
