'use strict';
/* Refaz as contas e confere os números de casos reais do curso Derivativos e proteção. Taxas e prêmios do texto são hipotéticos. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '../..'), A = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const B3 = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218')]));
/* Bonificações: preço anterior à data ex dividido pelo fator. Dividendos não são ajustados. Só as estatísticas de seis ativos usam AJ. */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, x] of EVENTOS[k] || []) if (d < ex) f *= x; return [d, o / f, h / f, l / f, c / f, q * f]; })]));
const SEIS = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3', 'BOVA11'];
const TXT = Object.fromEntries(fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(__dirname, f), 'utf8')]));
const tem = (cap, ...t) => t.forEach((x) => assert.ok(TXT[cap].includes(x), cap + ': falta ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.strictEqual(r(a, n) + 0, b);
const soma = (l) => l.reduce((a, b) => a + b, 0);
const [, H, L, C] = [1, 2, 3, 4];
const p = (k, d) => { const x = B3[k].find((y) => y[0] === d); assert.ok(x, k + ' ' + d); return x; };
const f = (taxa, du) => (1 + taxa) ** (du / 252);

/* capítulo 1 */
for (const [ptax, semC, comT, comE] of [[5.00, 1.00e6, 1.12e6, 1160000], [5.60, 1.12e6, 1.12e6, 1160000], [5.80, 1.16e6, 1.12e6, 1160000], [6.20, 1.24e6, 1.12e6, 1080000], [7.00, 1.40e6, 1.12e6, 920000]]) {
  ig(200000 * ptax, semC, 0); ig(200000 * 5.6, comT, 0); ig(200000 * ptax + 200000 * (5.8 - ptax) - 200000 * Math.max(ptax - 5.8, 0), comE, 0);
}
ig(p('BOVA11', '20261023')[C], 201.69); ig(p('BOVA11', '20261026')[C], 172.42);
ig((172.42 / 201.69 - 1) * 100, -14.51); ig((172.42 - 201.69) * 1000, -29270, 0); ig(200000 * 0.145, 29000, 0); ig(200000 * 0.15, 30000, 0);
ig(100 + 100 + 80, 280, 0); ig(100 - 80, 20, 0); ig((6.00 - 5.80) * 400000, 80000, 0);
tem('01', '201,69', '172,42', '14,5%');

/* capítulo 2 */
ig(p('PETR4', '20261218')[C], 40.69); ig(f(0.12, 63), 1.02874, 5); ig(40.69 * f(0.12, 63), 41.86);
ig(1 / f(0.12, 21), 0.9906, 4); ig((40.69 - 1 / f(0.12, 21)) * f(0.12, 63), 40.84);
ig(43 - 41.86, 1.14); ig(((41.95 / 40.69) ** 4 - 1) * 100, 12.97);
ig(5.5 * f(0.12, 126) / 1.025, 5.6787, 4);
ig(100000 * (5.90 - 5.68), 22000, 0); ig(100000 * 5.93 - 22000, 571000, 0);
ig(45 * f(0.12, 42), 45.858, 3); ig((45 * f(0.12, 42) - 41.86) / f(0.12, 42), 3.92);
ig(p('PETR4', '20260701')[C], 37.83); ig(37.83 * f(0.12, 63), 38.92); ig(p('PETR4', '20260929')[C], 49.10); ig((49.10 - 38.92) * 1000, 10180, 0);
ig((27 - 30) * 500, -1500, 0); ig(100 * 1.12, 112);
tem('02', '40,69', '41,86', '1,02874', '37,83', '38,92', '49,10');

/* capítulo 3 */
const ajustes = ['20261023', '20261026', '20261027', '20261028', '20261029', '20261030'].map((d) => p('BOVA11', d)[C]);
assert.deepStrictEqual(ajustes, [201.69, 172.42, 173.00, 168.47, 166.51, 165.40]);
const dia = ajustes.slice(1).map((v, i) => r((v - ajustes[i]) * 1000, 0));
assert.deepStrictEqual(dia, [-29270, 580, -4530, -1960, -1110]); ig(soma(dia), -36290, 0);
ig(29270 * (f(0.12, 4) - 1), 52.7, 1); ig(100 / f(0.12, 126), 94.5, 1); ig(1000 / f(0.12, 126), 944.9, 1);
for (const [du, s, fut, base] of [[126, 100, 105.83, 5.83], [105, 104, 109.03, 5.03], [84, 98, 101.77, 3.77], [63, 101, 103.90, 2.90], [42, 95, 96.81, 1.81], [21, 99, 99.94, 0.94], [0, 102, 102, 0]]) { ig(s * f(0.12, du), fut); ig(fut - s, base); }
ig(105.83 + (95 - 96.81), 104.02); ig((48.20 - 50) * 500, -900, 0); ig(101.77 + (90 - 91.50), 100.27);
tem('03', '201,69', '172,42', '165,40', '104,02');

/* capítulo 4 */
const pu = (taxa, du) => 100000 / f(taxa, du);
ig(pu(0.115, 126), 94702.74); ig(pu(0.12, 252), 89285.71); ig(pu(0.126, 504), 78872.07); ig(pu(0.129, 756), 69489.34);
const termo = (a, da, b, db) => ((f(b, db) / f(a, da)) ** (252 / (db - da)) - 1) * 100;
ig(termo(0.115, 126, 0.12, 252), 12.50, 1); ig(termo(0.12, 252, 0.126, 504), 13.20, 1); ig(termo(0.126, 504, 0.129, 756), 13.50, 1);
ig(f(0.126, 504), 1.267876, 6); ig(f(0.126, 504) / 1.12, 1.132032, 6); ig(Math.log(1.12) * 100, 11.33);
const f378 = 1.12 * (f(0.126, 504) / 1.12) ** 0.5; ig(f378, 1.191646, 6); ig((f378 ** (252 / 378) - 1) * 100, 12.40); ig((12 + 12.6) / 2, 12.30);
ig(pu(0.13, 252) - pu(0.12, 252), -790, -1); ig(pu(0.139, 756) - pu(0.129, 756), -1814, 0);
ig((1.12 / (5.70 / 5.50) - 1) * 360 / 365 * 100, 7.96); ig(1.12 / (5.70 / 5.50), 1.08070, 5); ig(5.70 / 5.50, 1.03636, 5);
const fx = [1000000 / 1.12, 1000000 / f(0.126, 504)]; ig(fx[0], 892857, 0); ig(fx[1], 788721, 0); ig(fx[0] + fx[1], 1681578, 0);
ig(1000000 / f(0.136, 504), 774896, 0); ig(788721 - 774896, 13825, 0);
tem('04', '13,20%', '12,40%', '7,96%');

/* capítulo 5 */
for (const [di, v] of [[0.10, -200000], [0.12, 0], [0.14, 200000]]) { ig(10e6 * (1 + di) - 10e6 * 1.12, v, 0); ig(10e6 * (1 + di) - v, 11.2e6, 0); }
const marca = (mkt) => 10.6e6 - 11.2e6 / f(mkt, 126);
ig(marca(0.11), -30570, 0); ig(marca(0.12), 16995, 0); ig(marca(0.13), 63926, 0); ig(f(0.11, 126), 1.05357, 5); ig(f(0.13, 126), 1.06301, 5); ig(11.2e6 / f(0.13, 126), 10536074, 0);
const du105 = (1 + 1.05 * (1.12 ** (1 / 252) - 1)) ** 252 - 1; ig(du105 * 100, 12.64); ig(1.12 * 1.02, 1.1424, 4); ig(5e6 * 1.11 - 5e6 * 1.12, -50000, 0);
tem('05', '63.926');

/* capítulo 6 */
ig(1e6 * 1.06, 1.06e6, 0); ig(5.5e6 * 1.12, 6.16e6, 0);
for (const [s, divida, sw] of [[5.00, 5.3e6, -860000], [5.50, 5.83e6, -330000], [6.20, 6.572e6, 412000]]) { ig(1.06e6 * s, divida, 0); ig(1.06e6 * s - 6.16e6, sw, 0); }
ig(6.16e6 / 1.06e6, 5.8113, 4); ig(1e6 / 1.06, 943396, 0); ig(6254000 / f(0.12, 126), 5909475, 0); ig(6254000 / f(0.12, 126) - 5.83e6, 79475, 0);
for (const [ipca, ponta, v] of [[0.04, 11024000, -176000], [0.08, 11448000, 248000]]) { ig(10e6 * (1 + ipca) * 1.06, ponta, 0); ig(ponta - 11.2e6, v, 0); }
ig((1.12 / 1.06 - 1) * 100, 5.66); ig(1000 * 50000, 50e6, 0); ig(50e6 * 5.50 * 0.01, 2750000, 0);
ig(0.5 * (1.06e6 * 6.20 - 6.16e6), 206000, 0); ig(1.06e6 * 6.20 - 206000, 6366000, 0); ig(0.5 * (1.06e6 * 5 - 6.16e6), -430000, 0); ig(1.06e6 * 5 + 430000, 5730000, 0);
ig(5e6 * 1.10 * 1.04, 5720000, 0); ig(5720000 - 5600000, 120000, 0); ig(500000 / 1.05, 476190, 0); ig((1.12 / 1.07 - 1) * 100, 4.67);
tem('06', '5,8113', '5,66%');

/* capítulo 7 */
ig(40 + (3.20 - 1.35) * f(0.12, 63), 41.90); ig(40.69 - (3.20 - 1.35), 38.84); ig(40 / 38.84, 1.02987, 5); ig(((40 / 38.84) ** 4 - 1) * 100, 12.5, 1);
ig(0.4 * 41.86 * 0.30 * 0.5, 2.51); ig(0.4 * 41.86 * 0.30 * 0.5 / f(0.12, 63), 2.44);
const N = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), y = 1 - Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? y : 1 - y; };
const F = 40.69 * f(0.12, 63), black = (vol) => F * (N(vol * 0.25) - N(-vol * 0.25)) / f(0.12, 63);
ig(black(0.20), 1.62); ig(black(0.30), 2.43); ig(black(0.40), 3.24);
ig(0.4 * 100 * 0.2 / 1.12, 7.14); ig(50 - 45 / 1.02, 5.88); ig(50 - 40 / 1.02, 10.78);
const desvio = (l) => { const med = soma(l) / l.length; return Math.sqrt(soma(l.map((x) => (x - med) ** 2)) / (l.length - 1)); };
const rets = (v) => v.slice(1).map((x, i) => x[C] / v[i][C] - 1);
const blocos = (v) => { const s = v.findIndex((x) => x[0] >= '20240103'), ret = rets(v).slice(s - 1 < 0 ? 0 : s - 1), o = []; for (let i = 0; i + 63 <= ret.length; i += 63) o.push(desvio(ret.slice(i, i + 63)) * Math.sqrt(252) * 100); return o; };
assert.deepStrictEqual(blocos(B3.VALE3).map((x) => r(x, 1)), [22.0, 19.5, 25.8, 26.9, 26.3, 27.6, 18.0, 20.8, 31.8, 29.3, 25.0]);
const pares = SEIS.flatMap((k) => { const b = blocos(AJ[k]); return b.slice(1).map((x, i) => x / b[i]); });
ig(pares.length, 60, 0); ig(pares.filter((x) => x > 1.25 || x < 0.8).length, 20, 0); ig(Math.max(...pares), 2.26);
tem('07', '40,69', '41,90', '2,26');

/* capítulo 8 */
ig(200000 * 5.50, 1.1e6, 0); ig((5.50 + 0.5 * (6.20 - 5.50)) * 200000, 1.17e6, 0); ig((5.70 - 5.50) / 0.5 + 5.50, 5.90);
ig(p('PETR4', '20260831')[C], 45.02); ig(45.02 * 1.15, 51.77);
const depois = B3.PETR4.slice(B3.PETR4.findIndex((x) => x[0] === '20260831') + 1);
assert.strictEqual(depois.find((x) => x[H] >= 51.77)[0], '20261005'); assert.strictEqual(depois[62][0], '20261202'); ig(depois[62][C], 41.81);
let n = 0, tocaA = 0, fimA = 0, tocaB = 0, fimB = 0;
for (const k of SEIS) for (let i = 0, v = AJ[k]; i + 63 < v.length; i++) { const x = v[i][C], jan = v.slice(i + 1, i + 64); n++; if (jan.some((y) => y[H] >= 1.15 * x)) tocaA++; if (v[i + 63][C] >= 1.15 * x) fimA++; if (jan.some((y) => y[L] <= 0.85 * x)) tocaB++; if (v[i + 63][C] <= 0.85 * x) fimB++; }
assert.deepStrictEqual([n, tocaA, fimA, tocaB, fimB], [4074, 1208, 684, 652, 244]);
ig(tocaA / n * 100, 29.7, 1); ig(fimA / n * 100, 16.8, 1); ig(tocaB / n * 100, 16.0, 1); ig(fimB / n * 100, 6.0, 1);
ig((5.40 + 5.80 + 5.35) / 3, 5.5167, 4); ig(5.50 + 0.4 * 0.5, 5.70);
tem('08', '45,02', '51,77', '41,81', '29,7%', '16,8%');

/* capítulo 9 */
ig((200000 - 500000) * 1, -300000, 0); ig(300000 - 900000, -600000, 0); ig(600000 / 10000, 60, 0); ig(600000 / 50000, 12, 0); ig(600000 * 0.10, 60000, 0);
ig(700000 * 6.10, 4270000, 0); ig(3770000 / 700000, 5.39); ig(170 / 200 * 100, 85, 0); ig(0.9 ** 2 * 100, 81, 0); ig(0.5 ** 2 * 100, 25, 0); ig(0.7 ** 2 * 100, 49, 0);
const junto = (() => { const b = new Map(B3.BOVA11.map((x, i) => [x[0], i])); const x = [], y = []; B3.PETR4.forEach((v, i) => { const j = b.get(v[0]); if (v[0] >= '20250101' && v[0] <= '20251231' && i && j) { y.push(v[C] / B3.PETR4[i - 1][C] - 1); x.push(B3.BOVA11[j][C] / B3.BOVA11[j - 1][C] - 1); } }); return { x, y }; })();
const media = (l) => soma(l) / l.length, cov = soma(junto.x.map((v, i) => (v - media(junto.x)) * (junto.y[i] - media(junto.y)))) / (junto.x.length - 1);
const beta = cov / desvio(junto.x) ** 2, corr = cov / desvio(junto.x) / desvio(junto.y);
ig(junto.x.length, 250, 0); ig(beta, 0.71); ig(corr, 0.48); ig(corr ** 2, 0.23);
const fecha = (k, ate) => B3[k].filter((x) => x[0] <= ate).at(-1)[C];
const meses = (k) => Array.from({ length: 12 }, (_, i) => (fecha(k, '2026' + String(i + 1).padStart(2, '0') + '31') / fecha(k, i ? '2026' + String(i).padStart(2, '0') + '31' : '20251231') - 1) * 100);
const mp = meses('PETR4'), mb = meses('BOVA11'), prot = mp.map((v, i) => v - 0.71 * mb[i]), ief = mp.map((v, i) => 0.71 * mb[i] / v * 100);
assert.deepStrictEqual(mp.map((v) => r(v)), [22.52, 4.16, 23.75, 0.84, -14.43, -10, 14.87, 3.68, 9.11, 7.31, -20.64, -2.73]);
assert.deepStrictEqual(mb.map((v) => r(v)), [12.78, 3.91, -0.48, -0.10, -7.25, -1.00, 3.53, -0.14, 5.32, -10.15, 6.39, -7.77]);
assert.deepStrictEqual(prot.map((v) => r(v)), [13.44, 1.38, 24.09, 0.92, -9.28, -9.29, 12.36, 3.78, 5.33, 14.51, -25.18, 2.79]);
ig(ief.filter((v) => v >= 80 && v <= 125).length, 0, 0); ig(ief[2], -1, 0); ig(ief[9], -99, 0); ig(ief[10], -22, 0); ig(ief[11], 202, 0);
tem('09', '0,71', '0,48', '+23,75', '+14,51');

/* capítulo 10 */
const s21 = 0.15 * Math.sqrt(21 / 252); ig(s21, 0.0433, 4);
ig(11e6 * 1.645 * 0.15 / Math.sqrt(252), 170982, 0); ig(11e6 * 1.645 * s21, 783536, 0); ig(11e6 * 2.326 * s21, 1107906, 0);
for (const [k, e95, e99] of [['BOVA11', 21, 9], ['VALE3', 25, 14], ['PETR4', 33, 12]]) {
  const v = B3[k], ret = rets(v); let q = 0, a = 0, b = 0;
  for (let i = 252; i < ret.length; i++) { if (v[i + 1][0] < '20250101') continue; const s = desvio(ret.slice(i - 252, i)); q++; if (ret[i] < -1.645 * s) a++; if (ret[i] < -2.326 * s) b++; }
  assert.deepStrictEqual([q, a, b], [489, e95, e99], k);
}
{ const v = B3.BOVA11, i = v.findIndex((x) => x[0] === '20261023'), ret = rets(v), s = desvio(ret.slice(i - 252, i)); ig(s * 1.645 * 100, 2.1, 1); ig(14.51 / (s * 164.5), 7, 0); }
ig(11e6 * 0.15, 1.65e6, 0); ig(11e6 * 0.30, 3.3e6, 0);
const anos = [0, 0, 0, 0, 0]; for (let lote = 1; lote <= 5; lote++) for (let ano = 0; ano < lote; ano++) anos[ano] += 8000 / lote;
assert.deepStrictEqual(anos.map((v) => r(v)), [18266.67, 10266.67, 6266.67, 3600, 1600]); ig(soma(anos), 40000, 0);
ig(1e6 * 1.645 * 0.2, 329000, 0); ig(10000 * Math.sqrt(4), 20000, 0); ig(14 / 489 * 100, 2.9, 1);
tem('10', '489', '14,51%', '2,1%');

console.log('Derivativos: contas e casos conferidos.');
