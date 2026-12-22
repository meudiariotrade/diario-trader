'use strict';
/* Recalcula as contas, as estatísticas e os casos reais do curso Candles na prática. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const R = require('./regras.cjs'), { B3, AJ, acha, mede, comum, opera, queda, subida, O, H, L, C } = R;
const TXT = Object.fromEntries(fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(__dirname, f), 'utf8')]));
const tem = (cap, ...t) => t.forEach((x) => assert.ok(TXT[cap].includes(x), cap + ': falta ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.strictEqual(r(a, n), b, a + ' != ' + b);
const idx = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const p = (k, d) => B3[k][idx(k, d)];
const dia = (k, d, ...v) => assert.deepStrictEqual(p(k, d).slice(1, 1 + v.length), v, k + ' ' + d);
const vol = (k, d, n = 2) => { const i = idx(k, d); return r(AJ[k][i][5] / R.volMed(AJ[k], i), n); };
const amp = (k, d, n = 2) => { const i = idx(k, d); return r(R.amp(AJ[k][i]) / R.ampMed(AJ[k], i), n); };
const caso = (n, k, d) => assert.ok(acha(n).some((o) => o.k === k && o.d === d), n + ' ' + k + ' ' + d);
const entre = (k, a, b) => B3[k].filter((x) => x[0] >= a && x[0] <= b), maxH = (k, a, b) => Math.max(...entre(k, a, b).map((x) => x[H])), minL = (k, a, b) => Math.min(...entre(k, a, b).map((x) => x[L]));
const mais = (k, d, n) => B3[k][idx(k, d) + n];

/* capítulo 1 */
dia('ITUB4', '20260119', 39.72, 39.87, 39.53, 39.55); dia('ITUB4', '20260120', 39.35, 40.09, 39.07, 39.92); dia('ITUB4', '20260121', 40.27, 41.77, 40.24, 41.67);
ig(40.09 - 39.07, 1.02); ig(0.57 / 1.02 * 100, 56, 0); ig(0.28 / 1.02 * 100, 27, 0); ig(0.17 / 1.02 * 100, 17, 0); ig((39.92 - 39.07) / 1.02 * 100, 83, 0); ig((39.55 - 39.53) / 0.34 * 100, 6, 0);
ig(1.40 / 1.53 * 100, 92, 0); ig((41.67 - 40.24) / 1.53 * 100, 93, 0); assert.strictEqual(amp('ITUB4', '20260120'), 1.79);
ig(maxH('ITUB4', '20260119', '20260123'), 43.91); ig(minL('ITUB4', '20260119', '20260123'), 39.07); ig(p('ITUB4', '20260123')[C], 43.57); ig(3.85 / 4.84 * 100, 80, 0);
ig(1 / 40 * 100, 2.5); ig((50.2 - 50) / 2, 0.1); ig((50.2 - 49) / 2, 0.6); ig(0.6 / 1.2, 0.5); ig(3 / 5, 0.6); ig(500 / 800 * 100, 63, 0); ig(700 / 800 * 100, 88, 0);

/* capítulo 2 */
const m5 = (l) => mede(l, 5), pc = (o, n, pct) => { assert.strictEqual(o.n, n); assert.strictEqual(o.pct, pct); };
pc(m5(acha('martelo')), 32, 31.3); pc(m5(acha('marteloSolto')), 84, 45.2); pc(m5(acha('engolfoAlta')), 70, 51.4); pc(m5(acha('engolfoAltaSolto')), 161, 48.4);
let tot = 0, ga = 0, gb = 0; const fech = { a: [0, 0], b: [0, 0] };
for (const v of Object.values(AJ)) for (let i = 20; i < v.length; i++) {
  tot++; const a = v[i][L] > v[i - 1][H], b = v[i][H] < v[i - 1][L]; if (a) ga++; if (b) gb++;
  if ((a || b) && i < v.length - 10) { const q = fech[a ? 'a' : 'b']; q[0]++; if (v.slice(i + 1, i + 11).some((y) => (a ? y[L] <= v[i - 1][H] : y[H] >= v[i - 1][L]))) q[1]++; }
}
assert.deepStrictEqual([tot, ga, gb], [4332, 206, 181]); assert.deepStrictEqual(fech, { a: [205, 132], b: [176, 113] }); ig(132 / 205 * 100, 64, 0); ig(113 / 176 * 100, 64, 0);
dia('ITUB4', '20250317', 34.29, 35.45, 34.25, 35.34); dia('ITUB4', '20250318', 32.31); ig(35.34 / 1.1, 32.13); ig(32.31 - 32.13, 0.18); ig((32.31 / 32.13 - 1) * 100, 0.6, 1); ig((1 - 32.31 / 35.34) * 100, 8.6, 1); ig(25.3 - 25.1, 0.2);

/* capítulo 3 */
caso('engolfoAlta', 'ITUB4', '20260120'); assert.strictEqual(vol('ITUB4', '20260120'), 1.13); ig(p('ITUB4', '20260129')[H], 47.05); assert.strictEqual(mais('ITUB4', '20260120', 7)[0], '20260129');
caso('pincaFundo', 'WEGE3', '20241126'); caso('haramiAlta', 'WEGE3', '20241126'); ig(p('WEGE3', '20241125')[L], 52.08); ig(p('WEGE3', '20241126')[L], 52.03); ig(p('WEGE3', '20241127')[L], 51.9); ig(mais('WEGE3', '20241126', 10)[C], 56.88);
caso('martelo', 'PETR4', '20261103'); caso('marteloRigido', 'PETR4', '20261103'); dia('PETR4', '20261103', 51.2, 51.21, 49.15, 50.71); ig((50.71 - 49.15) / 0.49, 3.2, 1); assert.strictEqual(vol('PETR4', '20261103', 1), 1.6); dia('PETR4', '20261104', 50.04, 50.31, 46.64, 47.12); ig(p('PETR4', '20261111')[L], 43.3);
assert.strictEqual(acha('perfuracao').length, 7); ig(0.9 / 0.4, 2.25); ig(39.92 - 39.06, 0.86); ig(0.86 / 39.92 * 100, 2.2, 1); ig(50.71 - 49.14, 1.57); ig(1.57 / 50.71 * 100, 3.1, 1);

/* capítulo 4 */
caso('engolfoBaixa', 'GGBR4', '20260129'); dia('GGBR4', '20260128', 23.63, 24.08, 23.48, 23.73); dia('GGBR4', '20260129', 23.8, 24.03, 22.66, 22.74); assert.strictEqual(vol('GGBR4', '20260129'), 1.86); assert.strictEqual(amp('GGBR4', '20260129'), 2.28);
ig(maxH('GGBR4', '20260130', '20260212'), 23.22); ig(p('GGBR4', '20260205')[L], 21.68); ig(1.65 * 300, 495);
caso('enforcado', 'ITUB4', '20261002'); dia('ITUB4', '20261002', 45.25, 45.27, 43.1, 44.83); assert.strictEqual(vol('ITUB4', '20261002'), 1.64); dia('ITUB4', '20261005', 48.8, 50.68); assert.strictEqual(new Date(Date.UTC(2026, 9, 2)).getUTCDay(), 5);
ig(45.28 - 44.83, 0.45); ig(48.8 - 44.83, 3.97); ig(3.97 / 0.45, 8.8, 1);
caso('cadente', 'WEGE3', '20251104'); dia('WEGE3', '20251104', 42.8, 43.19, 42.73, 42.75); assert.strictEqual(vol('WEGE3', '20251104'), 0.62); assert.ok(amp('WEGE3', '20251104') < 0.5); ig(p('WEGE3', '20251111')[H], 46.64); assert.ok(p('WEGE3', '20251105')[C] > 43.19);
for (const [n, q, v] of [['enforcado', 38, 52.6], ['cadente', 56, 57.1], ['engolfoBaixa', 86, 46.5], ['haramiBaixa', 28, 64.3], ['pincaTopo', 117, 50.4]]) { const o = acha(n), m = m5(o); assert.strictEqual(o.length, q, n); assert.strictEqual(m.pct, v, n); }
assert.strictEqual(comum(subida, 5).n, 2019); assert.strictEqual(comum(subida, 5).pct, 54.4); assert.strictEqual(acha('nuvem').length, 2);

/* capítulo 5 */
caso('estrelaNoite', 'VALE3', '20260130'); dia('VALE3', '20260128', 85.29); ig(p('VALE3', '20260128')[C], 86.97); dia('VALE3', '20260129', 88, 89.5); ig(p('VALE3', '20260129')[C], 87.41); dia('VALE3', '20260130', 85.67); ig(p('VALE3', '20260130')[C], 84.32); ig((85.29 + 86.97) / 2, 86.13); ig(p('VALE3', '20260204')[H], 89.59);
caso('estrelaManha', 'ITUB4', '20260814'); assert.strictEqual(acha('estrelaManha').length, 1); assert.strictEqual(acha('estrelaNoite').length, 2); assert.strictEqual(vol('ITUB4', '20260814'), 1.83); ig(p('ITUB4', '20260814')[L], 37.87); ig(p('ITUB4', '20260820')[L], 37.35); ig(p('ITUB4', '20260812')[C], 38.43); ig(p('ITUB4', '20260813')[C], 38.31);
caso('soldados', 'VALE3', '20260525'); assert.strictEqual(acha('soldados').length, 2); ig(p('VALE3', '20260521')[O], 81.36); ig(p('VALE3', '20260525')[C], 83.59); assert.strictEqual(amp('VALE3', '20260525'), 0.58); assert.strictEqual(vol('VALE3', '20260525'), 0.35); ig((1 - mais('VALE3', '20260525', 5)[C] / 83.59) * 100, 2.3, 1);
caso('corvos', 'BOVA11', '20251002'); assert.strictEqual(acha('corvos').length, 7); assert.strictEqual(m5(acha('corvos')).sobe, 4); ig(p('BOVA11', '20250930')[O], 144.11); ig(p('BOVA11', '20251002')[C], 140.99); ig(p('BOVA11', '20251010')[L], 137.3); ig(3.12 / 144.11 * 100, 2.2, 1);
assert.strictEqual(acha('bebeTopo').length, 2); assert.strictEqual(acha('bebeFundo').length, 0);
assert.deepStrictEqual([acha('bebeCorpoFundo').length, m5(acha('bebeCorpoFundo')).pct, acha('bebeCorpoTopo').length, m5(acha('bebeCorpoTopo')).pct, comum(queda, 5).pct], [37, 37.8, 35, 62.9, 50.5]);
assert.strictEqual(Math.floor(300 / 1.14), 263); ig(200 * 1.14, 228); ig(4 / 50 * 100, 8);

/* capítulo 6 */
assert.strictEqual(acha('dentro').length, 547); assert.strictEqual(acha('metodoAlta').length, 1); assert.strictEqual(acha('metodoBaixa').length, 0); caso('metodoAlta', 'WEGE3', '20260624');
ig(p('WEGE3', '20260618')[O], 43.81); ig(p('WEGE3', '20260618')[C], 45.81); ig(p('WEGE3', '20260624')[C], 46.61); ig(minL('WEGE3', '20260625', '20260703'), 45.91); ig(maxH('WEGE3', '20260625', '20260703'), 47.37);
caso('separaAlta', 'ITUB4', '20250313'); dia('ITUB4', '20250312', 32.72); ig(p('ITUB4', '20250312')[C], 32.7); ig(p('ITUB4', '20250313')[O], 32.7); ig(p('ITUB4', '20250313')[C], 33.23); ig(p('ITUB4', '20250317')[H], 35.45);
assert.deepStrictEqual([m5(acha('separaAlta')).n, m5(acha('separaAlta')).pct, m5(acha('separaAlta')).media], [17, 52.9, -0.63]);
assert.deepStrictEqual([acha('gapAlta').length, m5(acha('gapAlta')).pct, acha('gapBaixa').length, m5(acha('gapBaixa')).pct], [117, 55.6, 81, 48.1]);
ig(2 / 6 * 100, 33, 0); assert.strictEqual(Math.floor(500 / 2.45), 204); ig(46.25 - 43.8, 2.45); ig(200 * 2.45, 490); ig(3 / 5, 0.6); ig(44.45 - 40, 4.45);

/* capítulo 7 */
caso('doji', 'BOVA11', '20260930'); dia('BOVA11', '20260930', 183.99, 185.04, 181.89, 184.08); ig(0.09 / 3.15 * 100, 2.9, 1); ig((184.08 - 181.89) / 3.15 * 100, 70, 0); dia('BOVA11', '20261005', 203.61, 207); assert.ok(207 / 184.08 > 1.1);
assert.strictEqual(acha('doji').length, 461); assert.strictEqual(acha('piao').length, 576); assert.deepStrictEqual([m5(acha('doji')).n, m5(acha('doji')).pct, comum(null, 5).pct], [456, 54.2, 52.3]);
function rompe(l) { let n = 0, max = 0, min = 0, amb = 0; for (const o of l) { const v = AJ[o.k]; if (o.i + 1 >= v.length) continue; n++; const a = v[o.i + 1][H] > v[o.i][H], b = v[o.i + 1][L] < v[o.i][L]; if (a) max++; if (b) min++; if (a && b) amb++; } return { n, max, min, amb }; }
const todos = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) todos.push({ k, i });
const pct = (a, b) => r(100 * a / b, 1);
for (const [nome, n, a, b] of [['doji', 461, 50.5, 53.4], ['piao', 573, 54.8, 46.8], ['dentro', 547, 53.7, 56.9]]) { const q = rompe(acha(nome)); assert.deepStrictEqual([q.n, pct(q.max, q.n), pct(q.min, q.n)], [n, a, b], nome); }
const qc = rompe(todos); assert.deepStrictEqual([qc.n, qc.max, qc.min], [4326, 2098, 2014]); assert.deepStrictEqual([pct(qc.max, qc.n), pct(qc.min, qc.n)], [48.5, 46.6]); assert.strictEqual(rompe(acha('doji')).amb, 58); ig(58 / 461 * 100, 13, 0);
const fa = rompe(acha('forcaAlta')), fb = rompe(acha('forcaBaixa'));
assert.deepStrictEqual([fa.n, fa.max, pct(fa.max, fa.n), pct(fa.min, fa.n), fb.n, fb.min, pct(fb.min, fb.n), pct(fb.max, fb.n)], [81, 63, 77.8, 6.2, 73, 48, 65.8, 5.5]);
assert.deepStrictEqual([m5(acha('forcaAlta')).pct, m5(acha('forcaBaixa')).pct], [55.6, 47.9]); ig(0.62 * 300, 186);

/* capítulo 8: confirmações sobre os sete padrões de fundo, um por ativo e dia */
const NOMES = ['martelo', 'invertido', 'engolfoAlta', 'haramiAlta', 'perfuracao', 'pincaFundo', 'estrelaManha'], mapa = new Map();
for (const n of NOMES) for (const o of acha(n)) { const e = mapa.get(o.k + o.d) || { ...o, nomes: [], n: 0 }; e.nomes.push(n); e.n = Math.max(e.n, R.P[n][0]); mapa.set(o.k + o.d, e); }
const S = [...mapa.values()];
const fVol = (o) => AJ[o.k][o.i][5] >= 1.2 * R.volMed(AJ[o.k], o.i);
const fMm = (o) => o.i >= 49 && AJ[o.k][o.i][C] > R.med(AJ[o.k].slice(o.i - 49, o.i + 1).map((x) => x[C]));
const fSup = (o) => { const v = AJ[o.k], s = o.i - o.n + 1, piso = Math.min(...v.slice(Math.max(0, s - 60), s - 5).map((x) => x[L])), lo = Math.min(...v.slice(s, o.i + 1).map((x) => x[L])); return Math.abs(lo - piso) <= 0.5 * R.ampMed(v, o.i); };
const par = (l) => [l.length, mede(l, 5).pct, mede(l, 10).pct];
assert.deepStrictEqual(par(S), [235, 52.6, 54.5]); assert.deepStrictEqual(par(S.filter(fVol)), [48, 52.1, 60.4]); assert.deepStrictEqual(par(S.filter((o) => !fVol(o))), [187, 52.7, 53]); assert.deepStrictEqual(par(S.filter(fMm)), [76, 50, 56.6]); assert.deepStrictEqual(par(S.filter(fSup)), [29, 82.1, 71.4]);
assert.deepStrictEqual([mede(S.filter(fSup), 5).n, mede(S.filter(fSup), 5).sobe], [28, 23]);
for (const [q, v] of [[0, [99, 47.5, 48]], [1, [119, 55.9, 57.6]], [2, [17, 58.8, 70.6]], [3, [0, 0, 0]]]) assert.deepStrictEqual(par(S.filter((o) => fVol(o) + fMm(o) + fSup(o) === q)), v, 'confirmações ' + q);
assert.strictEqual(S.filter((o) => o.nomes.length > 1).length, 28); assert.strictEqual(mede(S.filter((o) => o.nomes.length > 1), 5).pct, 50); assert.strictEqual(mede(S.filter((o) => o.nomes.length === 1), 5).pct, 52.9);
assert.strictEqual(acha('engolfoAlta').filter(fVol).length, 19);
caso('engolfoAlta', 'VALE3', '20260820'); ig(p('VALE3', '20260820')[L], 71.25); ig(p('VALE3', '20260721')[L], 71.57); assert.strictEqual(vol('VALE3', '20260820'), 1.44); ig((mais('VALE3', '20260820', 10)[C] / p('VALE3', '20260820')[C] - 1) * 100, 6, 0);
{ const o = S.find((x) => x.k === 'VALE3' && x.d === '20260820'); assert.ok(fSup(o) && fVol(o) && !fMm(o)); }
caso('martelo', 'BOVA11', '20260522'); ig(p('BOVA11', '20260522')[L], 171.68); ig(p('BOVA11', '20260320')[L], 171.59); assert.strictEqual(vol('BOVA11', '20260522'), 1.14); ig(mais('BOVA11', '20260522', 5)[L], 169.52); ig(p('BOVA11', '20260608')[L], 165.06);
ig(p('WEGE3', '20240910')[L], 51.95); assert.strictEqual(vol('WEGE3', '20241126'), 1.36); ig(9 / 8, 1.125, 3); ig(71.57 - 71.25, 0.32); ig(23 / 28 * 100, 82.1, 1); ig(5 / 28 * 100, 17.9, 1);

/* capítulo 9 */
const linha = (l) => { const a = mede(l, 5), b = mede(l, 10); return [l.length, a.pct, a.media, b.pct, b.media]; };
for (const [n, v] of [['martelo', [32, 31.3, -0.95, 43.8, -1.6]], ['invertido', [55, 60, 0.02, 53.7, 0.36]], ['engolfoAlta', [70, 51.4, 0.92, 64.3, 2.11]], ['haramiAlta', [31, 58.1, -0.16, 51.6, 0.8]], ['pincaFundo', [67, 56.1, 0.66, 53, 1.16]]]) assert.deepStrictEqual(linha(acha(n)), v, n);
const c5 = comum(queda, 5), c10 = comum(queda, 10); assert.deepStrictEqual([c5.n, c5.pct, c5.media, c10.n, c10.pct, c10.media], [1750, 50.5, 0.06, 1728, 54, 0.54]);
assert.deepStrictEqual([mede(acha('marteloRigido'), 5).n, mede(acha('marteloRigido'), 5).pct], [26, 26.9]); assert.strictEqual(mede(acha('engolfoAlta'), 5).sobe, 36);
/* sorteio de meses inteiros: intervalo de 95% da diferença de frequência para o dia comum */
function sorteio(oc, h) {
  const c = {}, add = (m, i, up) => { c[m] ??= [0, 0, 0, 0]; c[m][i]++; c[m][i + 1] += up; };
  for (const o of oc) { const v = AJ[o.k]; if (o.i + h < v.length) add(v[o.i][0].slice(0, 6), 0, v[o.i + h][C] > v[o.i][C] ? 1 : 0); }
  for (const v of Object.values(AJ)) for (let i = 20; i < v.length - h; i++) if (queda(v, i)) add(v[i][0].slice(0, 6), 2, v[i + h][C] > v[i][C] ? 1 : 0);
  const ms = Object.keys(c).sort(), dif = []; let sem = 7; const al = () => (sem = (sem * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 5000; n++) { const t = [0, 0, 0, 0]; for (let j = 0; j < ms.length; j++) c[ms[Math.floor(al() * ms.length)]].forEach((x, i) => { t[i] += x; }); dif.push(100 * (t[1] / t[0] - t[3] / t[2])); }
  dif.sort((a, b) => a - b); return [dif[125], dif[4875]];
}
const perto = (l, a, b) => assert.ok(Math.abs(l[0] - a) < 1 && Math.abs(l[1] - b) < 1, l.join(' '));
perto(sorteio(acha('engolfoAlta'), 10), -4, 22); perto(sorteio(acha('martelo'), 5), -37, -2);
const eng = acha('engolfoAlta');
assert.deepStrictEqual(['2024', '2025', '2026'].map((a) => { const m = mede(eng.filter((o) => o.d.startsWith(a)), 10); return [m.n, m.sobe]; }), [[21, 13], [23, 15], [26, 17]]);
assert.deepStrictEqual(Object.keys(AJ).map((k) => { const m = mede(eng.filter((o) => o.k === k), 10); return [k, m.sobe, m.n]; }), [['PETR4', 5, 11], ['VALE3', 4, 7], ['ITUB4', 10, 16], ['GGBR4', 9, 11], ['WEGE3', 12, 16], ['BOVA11', 5, 9]]);
const op = (l, n, m) => { const q = opera(l, n, 10, m); return [q.n, q.ganho, q.stop, q.media]; };
assert.deepStrictEqual([op(eng, 'engolfoAlta', 0), op(eng, 'engolfoAlta', 1), op(eng, 'engolfoAlta', 2), op(acha('martelo'), 'martelo', 0)], [[70, 30, 37, 1.45], [70, 42, 28, 0.58], [70, 32, 35, 0.84], [32, 3, 29, -1.04]]);
const comQ = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) if (queda(v, i - 1)) comQ.push({ k, i });
assert.deepStrictEqual(op(comQ, 'engolfoAlta', 0), [1724, 424, 1241, 0.23]);
for (const [n, a, b] of [['engolfoAlta', 49, 70], ['martelo', 16, 32], ['cadente', 38, 56]]) { const q = rompe(acha(n)); assert.deepStrictEqual([n === 'cadente' ? q.min : q.max, q.n], [a, b], n); }
assert.deepStrictEqual([rompe(acha('engolfoBaixa')).min, rompe(acha('engolfoBaixa')).n], [47, 86]); ig(49 / 70 * 100, 70, 0);
ig(29 / 32 * 100, 90.6, 1); ig(3 / 32 * 100, 9.4, 1); ig(5000 * 0.0145, 72.5); ig(72.5 - 10, 62.5);

/* capítulo 10 */
caso('engolfoAlta', 'GGBR4', '20260825'); dia('GGBR4', '20260825', 22.09, 22.45, 21.81, 22.45); ig(p('GGBR4', '20260824')[O] - p('GGBR4', '20260824')[C], 0.06); assert.strictEqual(vol('GGBR4', '20260825'), 0.79);
{ const o = S.find((x) => x.k === 'GGBR4' && x.d === '20260825'); assert.ok(!fSup(o) && !fVol(o) && !fMm(o)); }
ig(22.45 - 21.8, 0.65); ig(22.45 + 1.3, 23.75); ig(p('GGBR4', '20260826')[L], 22.47); ig(p('GGBR4', '20260827')[H], 24.14); assert.strictEqual(Math.floor(200 / 0.65), 307); ig(300 * 0.65, 195); ig(1.3 * 300, 390);
assert.strictEqual(Math.floor(200 / 1.57), 127); ig(100 * 1.57, 157); ig((50.71 - 47.12) * 100, 359, 0); { const i = idx('PETR4', '20261103'); assert.ok(fMm({ k: 'PETR4', i })); }
ig(25000 * 0.01, 250); assert.strictEqual(Math.floor(250 / 0.86), 290); ig(200 * 0.86, 172); ig((50.71 - 48) * 100, 271); assert.strictEqual(150 / 0.5, 300); ig(300 / 0.8, 375);

/* texto e provas */
tem('03', '| Martelo | Fechar acima da máxima dele |'); tem('09', '| Engolfo de alta | 70 | 51,4% | +0,92% | 64,3% | +2,11% |', '| Qualquer dia | 1.750 | 50,5% | +0,06% | 54,0% | +0,54% |');
tem('08', '| Sobre suporte | 29 | 82,1% | 71,4% |'); tem('07', '| Doji | 461 | 50,5% | 53,4% |');
for (const [n, t] of Object.entries(TXT)) assert.ok(!/—|\bR\b(?!\$)/.test(t), n + ': travessão ou notação proibida');
const pos = [0, 0, 0, 0]; let q = [];
for (const l of fs.readFileSync(path.join(__dirname, 'provas.md'), 'utf8').split('\n')) { if (l.startsWith('? ')) q = []; else if (/^[*-] /.test(l)) q.push(l); else if (l.startsWith('! ')) { assert.strictEqual(new Set(q.map((x) => x.slice(2))).size, 4); assert.strictEqual(q.filter((x) => x[0] === '*').length, 1); pos[q.findIndex((x) => x[0] === '*')]++; } }
assert.ok(pos.every((x) => x <= 15), 'posições ' + pos);
assert.strictEqual(JSON.parse(fs.readFileSync(path.join(__dirname, 'aulas.json'), 'utf8')).length, 10);
console.log('candles: contas conferidas. Certa por posição:', pos.join(' '));
