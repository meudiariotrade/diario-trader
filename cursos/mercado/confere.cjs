'use strict';
/* Recalcula as contas do curso Mercado e futuros: exemplos, tabelas, exercícios, provas e casos reais. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const A = require('../../dados-publicos/curso-casos-b3.json').ativos, G = require('./graficos.cjs');
const TXT = Object.fromEntries(fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(__dirname, f), 'utf8')]));
let n = 0;
const eq = (v, e, casas = 2) => { n++; assert.ok(Math.abs(v - e) < 0.5 * 10 ** -casas + 1e-9, `esperado ${e}, deu ${v}`); };
const tem = (cap, ...t) => { for (const s of t) { n++; assert.ok(TXT[cap].includes(s), `cap ${cap} sem: ${s}`); } };
const WIN = 0.2, WDO = 10, pu = (i, anos) => 100000 / (1 + i) ** anos;
const dia = (k, d) => { const i = A[k].findIndex((x) => x[0] === d), [, o, h, l, c] = A[k][i]; return { o, h, l, c, p: A[k][i - 1][4] }; };
const per = (k) => A[k].map((x, i) => ({ d: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5], a: A[k][i - 1] })).filter((x) => x.d >= '20250101' && x.d <= '20261218' && x.a);
const med = (v) => v.reduce((a, b) => a + b, 0) / v.length;

/* 1 */
eq(300 * 1.2, 360); eq(360 / 12000 * 100, 3); eq(400 * WIN * 3, 240); eq(3 * 160000 * WIN, 96000); eq(150 * 5 / 15, 50); eq(150 * 5.2 / 15, 52); eq(0.96 * 1.03, 0.9888, 4); eq(50 * 0.9888, 49.44); eq(160000 * WIN, 32000);
eq(150000 * WIN * 5, 150000); eq(5400 * WDO, 54000); eq(3 / 120 * 100, 2.5); eq(24 * 0.028 * 400, 268.8);
const amp = (k) => med(per(k).map((x) => (x.h - x.l) / x.a[4] * 100));
eq(amp('BOVA11'), 1.36); const acoes = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3']; eq(Math.min(...acoes.map(amp)), 2.04); eq(Math.max(...acoes.map(amp)), 2.8); eq(per('BOVA11').length, 491, 0);
const fin = (k) => med(per(k).map((x) => x.v * x.c / 1000)); n++; assert.ok(fin('PETR4') > 1500 && fin('VALE3') > 1500 && Math.abs(fin('GGBR4') - 220) < 6);

/* 2 */
const vendas = [[40, 500], [40.01, 900], [40.02, 1600], [40.03, 700]], compras = [[39.98, 800], [39.97, 1500], [39.96, 2200], [39.95, 1000]];
const leva = (livro, q) => { let t = 0; for (const [p, d] of livro) { const x = Math.min(q, d); t += x * p; q -= x; if (!q) break; } return t; };
eq(leva(vendas, 2500), 100031); eq(100031 / 2500, 40.0124, 4); eq(100031 - 2500 * 40, 31);
[500, 1400, 2500, 3000, 3700].forEach((q, i) => eq(leva(vendas, q) - q * 40, G['custo-lote'].s[0][1][i], 0));
eq(leva(compras, 2500), 99931); eq(99931 / 2500, 39.9724, 4); eq((100031 - 99931) / 2500, 0.04); eq(leva(compras, 1200), 47972); eq(47972 / 1200, 39.9767, 4); eq(800 * 39.98 - 0 + 400 * 39.97, 47972); eq(1200 * 39.98 - 47972, 4);
eq(0.02 * 500, 10); eq(10 * 8 * 20, 1600); eq(0.02 / 0.4 * 100, 5); eq(5 * WIN * 4, 4); eq(0.5 * WDO * 4, 20); eq(0.03 * 800, 24); eq(5 * WIN * 6 * 15, 90); eq(0.06 / 15.1 * 100, 0.4); eq(leva(vendas, 1400) / 1400, 40.0064, 4); eq(300 + 200 + 900 - 100, 1300);

/* 3 */
eq((dia('ITUB4', '20261026').o / dia('ITUB4', '20261026').p - 1) * 100, -13.04); eq(dia('ITUB4', '20261026').p, 48.3); eq(dia('ITUB4', '20261026').o, 42); eq(dia('ITUB4', '20261026').l, 39.59); eq(dia('ITUB4', '20261026').h, 42.15);
eq((48 - 47) * 300, 300); eq((48 - 42) * 300, 1800);
for (const [k, toc, ab, mdn, max] of [['BOVA11', 235, 83, 0.3, 15.6], ['PETR4', 219, 68, 0.56], ['VALE3', 233, 78, 0.6], ['ITUB4', 235, 63, 0.38, 11.63]]) {
  const t = per(k).filter((x) => x.l <= x.a[3]), a = t.filter((x) => x.o < x.a[3]).map((x) => (x.a[3] - x.o) / x.a[3] * 100).sort((p, q) => p - q);
  eq(t.length, toc, 0); eq(a.length, ab, 0); eq(a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2, mdn); if (max) eq(a.at(-1), max);
}
eq(10 * WIN * 4 * 60, 480); eq(15 * WIN * 4 * 35, 420); eq(480 + 420, 900); eq(900 / 2400 * 100, 37.5); eq(10 * WIN * 4, 8); eq(15 * WIN * 4, 12);
eq(1.5 * WDO * 5, 75); eq(215 * WIN * 3, 129); eq(1.9 * 400, 760); eq(10 * WIN * 6 * 40, 480);

/* 4 */
const leilao = [[9000, 3000], [7500, 4500], [6000, 6500], [3500, 8000]].map(([c, v]) => Math.min(c, v)); assert.deepStrictEqual(leilao, [3000, 4500, 6000, 3500]); n++;
eq(Math.min(5000, 2000), 2000); eq(Math.min(3000, 4000), 3000); eq(160000 * 0.9, 144000); eq(160000 * 0.85, 136000); eq(160000 * 0.8, 128000); eq((201.69 - 169) * 200, 6538); eq(89 / 491 * 100, 18.1, 1);
const gaps = (k, lim) => per(k).filter((x) => Math.abs(x.o / x.a[4] - 1) > lim).length;
eq(gaps('GGBR4', 0.01), 89, 0); eq(gaps('PETR4', 0.01), 105, 0); eq(gaps('BOVA11', 0.02), 7, 0); eq(gaps('PETR4', 0.02), 42, 0);
const b26 = dia('BOVA11', '20261026'); eq(b26.p, 201.69); eq(b26.o, 169); eq(b26.l, 165.06); eq(b26.c, 172.42); eq((b26.o / b26.p - 1) * 100, -16.21); const b05 = dia('BOVA11', '20261005'); eq((b05.o / b05.p - 1) * 100, 7.16);

/* 5 */
const justo = (s, du, i = 0.12) => s * (1 + i) ** (du / 252);
eq(1.12 ** (42 / 252), 1.01907, 5); eq(justo(160000, 42), 163051, 0); eq(justo(160000, 63), 164598, 0); eq(justo(160000, 21), 161518, 0); tem('05', '164.598'); eq((163051 - 161518) / 21, 73, 0);
eq(1.12 ** 0.25, 1.02874, 5); eq(50 * 1.02874, 51.44); eq(51.44 - 0.6, 50.84); eq(163800 - 163051, 749); eq(749 / 163051 * 100, 0.46); eq(150000 * 1.00949, 151424, 0);
eq(500 * WIN * 3, 300); eq(-1300 * WIN * 3, -780); eq(500 * WIN * 3, 300); eq(1300 * WIN * 3, 780); eq(G['ajuste-diario'].s[0][1].reduce((a, b) => a + b), 600); eq(1000 * WIN * 3, 600);
eq(6 * 160000 * WIN, 192000); eq(192000 / 8000, 24); eq(1600 * WIN * 6, 1920); eq(700 * WIN * 4, 560); eq(5 * 160000 * WIN / 10000, 16);
eq((5400 - 5412) * WDO * 2, -240); eq((5412 - 5389.5) * WDO * 2, 450); eq(2200 * WIN * 3, 1320); eq(163100 - 160200, 2900);

/* 6 */
for (const [q, v, c] of [[1, 32000, 20], [3, 96000, 60], [6, 192000, 120], [10, 320000, 200]]) { eq(160000 * WIN * q, v); eq(100 * WIN * q, c); }
eq(0.12 * 3 + 0.09 * 2 - 0.07 * 1 - 0.72 * 0.4, 0.18); eq(160000 * 0.0018, 288); eq(160000 * 0.0036, 576);
const ret = (k) => per(k).map((x) => x.c / x.a[4] - 1), rb = ret('BOVA11');
const est = (r) => { const a = med(r), b = med(rb); let c = 0, va = 0, vb = 0; r.forEach((x, i) => { c += (x - a) * (rb[i] - b); va += (x - a) ** 2; vb += (rb[i] - b) ** 2; }); return { beta: c / vb, corr: c / Math.sqrt(va * vb) }; };
eq(est(ret('ITUB4')).beta, 1.06); eq(est(ret('ITUB4')).corr, 0.81); eq(est(ret('WEGE3')).beta, 0.41); eq(est(ret('WEGE3')).corr, 0.28);
const op = (k) => ret(k).filter((x, i) => x * rb[i] < 0).length; eq(op('ITUB4'), 103, 0); eq(op('WEGE3'), 183, 0); eq(103 / 491 * 100, 21, 1);
eq((b26.c / b26.p - 1) * 100, -14.51); const v26 = dia('VALE3', '20261026'); eq(v26.p, 61.9); eq(v26.c, 64.38); eq(v26.o, 67.97); eq((v26.c / v26.p - 1) * 100, 4, 1);
eq(163051 - 160000, 3051); eq(250 * WIN * 3, 150); eq(600 * WIN * 3, 360); eq(250 * WIN * 6, 300); eq(510 / 300, 1.7); eq(350 * WIN * 4, 280); eq(160000 * 0.005, 800); eq(240 / (300 * WIN), 4); eq(450 * WIN * 5, 450); eq(0.08 * 4, 0.32); eq(150 * WIN * 3, 90); eq(300 * WIN * 3, 180); eq(justo(160000, 42) - 160000, 3051, 0);
const quarta = (y, m) => { const d = new Date(Date.UTC(y, m - 1, 15)); const dif = ((3 - d.getUTCDay() + 7) % 7); d.setUTCDate(15 + (dif <= 3 ? dif : dif - 7)); return d.getUTCDate(); };
eq(quarta(2026, 12), 16, 0); eq(quarta(2027, 2), 17, 0); eq(quarta(2026, 8), 12, 0);

/* 7 */
eq(0.001 * 10000, WDO); eq(0.5 * WDO, 5); eq(54 * WDO, 540); eq(1600 * WIN, 320); eq(12 * WDO * 2, 240); eq(5425 - 5402, 23); eq(5418 - 5400, 18);
eq(1.12 ** (21 / 252), 1.00949, 5); eq(1 + 0.05 * 30 / 360, 1.00417, 5); eq(justo(5400, 21) / (1 + 0.05 * 30 / 360), 5428.6, 1); eq(8 * WDO * 3, 240); eq(400 * WIN * 3, 240); eq(20 * WDO, 200); eq(50 * WDO * 3, 1500);
eq(12.5 * WDO * 3, 375); eq(240 / 60, 4); eq(7 * WDO * 4, 280); eq(5300 * 1.00949, 5350.3, 1); eq(5350.3 / 1.00417, 5328.1, 1); eq(7.5 * WDO * 4, 300); eq(5412 - 5397.5, 14.5);

/* 8 */
for (const [i, a, b, c] of [[0.10, 90909, 82645, 62092], [0.12, 89286, 79719, 56743], [0.14, 87719, 76947, 51937]]) { eq(pu(i, 1), a, 0); eq(pu(i, 2), b, 0); eq(pu(i, 5), c, 0); }
eq(pu(0.12, 1), 89285.71); eq(pu(0.121, 1), 89206.07); const d1 = pu(0.12, 1) - pu(0.121, 1); eq(d1, 79.65); eq(d1 * 10, 796.48); tem('08', '79,65', '796,48');
eq(pu(0.12, 5), 56742.69); eq(pu(0.121, 5), 56490.05); eq(pu(0.12, 5) - pu(0.121, 5), 252.64); tem('08', '56.490,05', '252,64'); eq(89286 / 1.12 * 0.0001, 7.97);
eq(1.12 ** (1 / 252), 1.00045, 5); eq(89286 * 1.00045, 89326, 0); eq(89326 - 89250, 76); eq((89206 - 89230) * 10, -240); eq(89230 * 1.00045, 89270, 0); eq((89270 - 89200) * 10, 700); eq(700 - 240, 460);
eq(1.125 ** 2 / 1.12 - 1, 0.13, 4); eq(pu(0.11, 1), 90090, 0); eq(Math.sqrt(1.25), 1.11803, 5); eq(pu(0.118, 1), 89445.44); eq(pu(0.118, 1) - pu(0.12, 1), 159.72); eq((pu(0.118, 1) - pu(0.12, 1)) * 5, 798.62);
eq(pu(0.13, 1), 88496, 0); eq((1.11 ** 2 / 1.1 - 1) * 100, 12.01); eq(90000 * 1.0004, 90036);

/* 9 */
eq(100000 / 32000, 3.125, 3); eq(62000 / 32000, 1.94); eq(0.5 * 1.2 + 0.5 * 0.4, 0.8); eq(3 * 140000 * WIN, 84000);
const cart = rb.map((_, i) => med(acoes.map((k) => ret(k)[i]))), ec = est(cart); eq(ec.beta, 0.62); eq(ec.corr, 0.76);
const dp = (v) => { const m = med(v); return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)); };
eq(dp(cart) * 100, 1.09); eq(dp(cart.map((x, i) => x - ec.beta * rb[i])) * 100, 0.7); eq((1.09 - 0.70) / 1.09 * 100, 36, 0);
const mes = (k, m) => { const x = per(k).filter((y) => y.d.startsWith(m)); return (x.at(-1).c / x[0].a[4] - 1) * 100; };
for (const [m, c, b, h] of [['202605', -4.14, -7.25, 0.36], ['202610', -3.06, -10.15, 3.23], ['202503', -0.96, 6.07, -4.72], ['202612', -6.66, -7.77, -1.84]]) { const cm = med(acoes.map((k) => mes(k, m))); eq(cm, c); eq(mes('BOVA11', m), b); eq(c - 0.62 * b, h); }
eq(3000 * WIN * 2, 1200);
for (const [s, pag, fut] of [[4.9, 98000, -11000], [5.45, 109000, 0], [5.9, 118000, 9000]]) { eq(20000 * s, pag); eq((s * 1000 - 5450) * WDO * 2, fut); eq(pag - fut, 109000); }
eq((5450 - 5100) * WDO * 2, 7000); eq(200000 * 0.9 / 32000, 5.625, 3); eq(9600 - 9000, 600); eq((5420 - 5200) * WDO * 3, 6600); eq(30000 * 5.2 + 6600, 162600); eq(-3 + 0.62 * 5, 0.1);

/* 10 */
eq(4 * 0.5 + 10 * WIN * 4, 10); eq(10 / (WIN * 4), 12.5, 1); eq(15 * 10 * 20, 3000); eq((6 * 0.5 + 5 * WIN * 6) / (WIN * 6), 7.5, 1);
let prej = 0; const imp = [-1000, 600, 2000].map((v) => { const b = v - prej; if (b < 0) { prej = -b; return 0; } prej = 0; return b * 0.2; }); assert.deepStrictEqual(imp, [0, 0, 320]); n++;
eq(3000 * 0.2 - 30, 570); eq(800 - 500, 300); eq((1000 - 250) * 0.2, 150); eq(12 * 9 * 20, 2160);
const sem = G['amp-semana'].s[0][1]; eq(sem[0], 1.15); eq(sem[3], 1.3); eq(sem[4], 1.3);

/* provas */
eq(2 * 160000 * WIN, 64000); eq(0.02 * 1000, 20); eq(800 * WIN * 3, 480); eq(10.5 * WDO * 2, 210); eq((2000 - 400) * 0.2, 320);
const pr = fs.readFileSync(path.join(__dirname, 'provas.md'), 'utf8').split(/^\? /m).slice(1);
const pos = [0, 0, 0, 0]; for (const q of pr) { const o = q.split('\n').filter((l) => /^[*-] /.test(l)); assert.strictEqual(o.length, 4, q); assert.strictEqual(o.filter((l) => l[0] === '*').length, 1, q); pos[o.findIndex((l) => l[0] === '*')]++; }
assert.strictEqual(pr.length, 36); n++;
console.log('ok:', n, 'conferências; posição da certa', pos.join('/'));
