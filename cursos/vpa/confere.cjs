'use strict';
/* Recalcula as contas, os casos reais e as estatísticas do curso de volume e preço. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '../..'), A = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const B3 = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218')]));
/* Bonificações: só as estatísticas usam AJ. Dividendos não são ajustados. */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, x] of EVENTOS[k] || []) if (d < ex) f *= x; return [d, o / f, h / f, l / f, c / f, q * f]; })]));
const [D, O, H, L, C, V] = [0, 1, 2, 3, 4, 5];
const TXT = Object.fromEntries(fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(__dirname, f), 'utf8')]));
const tem = (cap, ...t) => t.forEach((x) => assert.ok(TXT[cap].includes(x), cap + ': falta ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n + 1e-7) / 10 ** n, ig = (a, b, n = 2) => assert.strictEqual(r(a, n), b);
const soma = (l) => l.reduce((a, b) => a + b, 0), media = (l) => soma(l) / l.length;
const idx = (k, d) => { const i = B3[k].findIndex((x) => x[D] === d); assert.ok(i >= 0, k + ' ' + d); return i; }, p = (k, d) => B3[k][idx(k, d)];
const feat = (v, i) => { const x = v[i], a = v.slice(i - 20, i), med = media(a.map((y) => y[V])), am = media(a.map((y) => y[H] - y[L])); return { vr: x[V] / med, ar: (x[H] - x[L]) / am, f: (x[C] - x[L]) / (x[H] - x[L]), dir: Math.sign(x[C] - v[i - 1][C]), t10: Math.sign(v[i - 1][C] - v[i - 11][C]), med, am }; };
/* medidas do pregão: preços da tela e volume ajustado, para a média não misturar bonificação */
const med = (k, d) => feat(AJ[k], idx(k, d));
const m = (k, d, vr, ar, f) => { const q = med(k, d); ig(q.vr, vr, 1); if (ar !== null) ig(q.ar, ar, 1); if (f !== null) ig(q.f * 100, f, 0); };
const ohlc = (k, d, o, h, l, c) => { const x = p(k, d); [o, h, l, c].forEach((v, j) => v !== null && ig(x[j + 1], v)); };
const entre = (k, a, b) => B3[k].filter((x) => x[D] >= a && x[D] <= b);
const ret = (k, d, n) => { const i = idx(k, d); return (B3[k][i + n][C] / B3[k][i][C] - 1) * 100; };

/* capítulos 1 e 2 */
ig((20.6 - 20) / 20 * 100, 3); ig(9 / 18, 0.5); ig(40.7 / 22.9, 1.78); m('ITUB4', '20240807', 2.0, null, null);
ohlc('ITUB4', '20240807', null, null, 33.07, 33.77); ig(p('ITUB4', '20240807')[V] / 1000, 40.7, 1); ig(med('ITUB4', '20240807').med / 1000, 22.9, 1);
ig(p('ITUB4', '20240813')[V] / 1000, 39.5, 1); ig(p('ITUB4', '20240814')[V] / 1000, 54.2, 1); ig(p('ITUB4', '20240814')[C], 36.47);
ig(240 / 20, 12); ig(21 / 12, 1.75); ig((19 * 10 + 50) / 20, 12); ig(10 / 12, 0.83); ig(14 / 12, 1.17); ig(14 / 10, 1.4); ig(4e6 / 8000, 500, 0); ig(4e6 * 30, 120000000, 0); ig(8 / 16, 0.5); ig(8 / 6, 1.3, 1); ig(9 / 6, 1.5); ig((6 * 20 - 40) / 19, 4.21);
{
  const t = [], o = [];
  for (const v of Object.values(AJ)) for (let i = 20; i < v.length; i++) { const d = v[i][D], dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6))), q = feat(v, i).vr; (dt.getUTCDay() === 5 && dt.getUTCDate() >= 15 && dt.getUTCDate() <= 21 ? t : o).push(q); }
  const md = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], alto = (l) => 100 * l.filter((x) => x >= 1.5).length / l.length, all = t.concat(o);
  assert.deepStrictEqual([t.length, o.length, all.length], [192, 4140, 4332]); ig(md(t), 1.24); ig(md(o), 0.9); ig(alto(t), 29.2, 1); ig(alto(o), 11.4, 1); ig(md(all), 0.91); ig(media(all), 1.02); ig(alto(all), 12, 0); ig(100 * all.filter((x) => x <= 0.7).length / all.length, 25, 0);
}
m('BOVA11', '20261026', 3.9, null, null); ig(p('BOVA11', '20261026')[V] / 1000, 24.0, 1); ig(p('BOVA11', '20261103')[V] / 1000, 8.1, 1); ig(med('BOVA11', '20261103').vr, 0.97); ig(med('BOVA11', '20261016').med / 1000, 5.3, 1); ig(8.11 / 5.333, 1.5, 1);

/* capítulo 3 */
ig((31 - 29) / 1, 2); ig((30.1 - 29) / 2 * 100, 55, 0); ig((60 / 5), 12); ig(24 / 3, 8);
ohlc('WEGE3', '20240731', 47.22, 50.88, 47.14, 50.66); m('WEGE3', '20240731', 3.8, 4.4, 94); ohlc('WEGE3', '20240801', null, 52.93, null, 52.84); m('WEGE3', '20240801', 2.1, null, null);
ohlc('WEGE3', '20240802', 52.65, null, 49.67, 49.82); m('WEGE3', '20240802', 2.2, null, 5); assert.ok(p('WEGE3', '20240809')[C] < 50.66);
ig(15 / 9, 1.67); ig((30.8 - 29) / 2 * 100, 90, 0); ig(0.3 / 0.5, 0.6); ig(0.1 / 0.3 * 100, 33, 0); ig(50.66 - 47.1, 3.56); ig(356 / 3.56, 100);

/* estatísticas: aposta no sentido sgn; dia comum = todos os pregões do mesmo ativo, no mesmo contexto */
function run(cond, sgn, n, ctx) {
  let k = 0, ok = 0, re = 0, ck = 0, cr = 0;
  for (const v of Object.values(AJ)) {
    const all = []; for (let i = 20; i < v.length - n; i++) all.push({ i, q: feat(v, i), r: v[i + n][C] / v[i][C] - 1 });
    for (const e of all) { const s = sgn(e.q, v, e.i); if (s && cond(e.q, v, e.i)) { k++; ok += s * e.r > 0 ? 1 : 0; re += s * e.r; const c = ctx ? all.filter((y) => ctx(v, y.i, y.q) === ctx(v, e.i, e.q)) : all; ck += c.filter((y) => s * y.r > 0).length / c.length; cr += media(c.map((y) => s * y.r)); } }
  }
  return { k, ok, pc: Math.round(100 * ok / k), re: r(100 * re / k), ctl: 100 * ck / k, cre: r(100 * cr / k) };
}
const T10 = (v, i, q) => q.t10;
const par = (x) => [x.ok, x.k];
/* capítulo 3: candle largo */
{ const esp = { 1: [[122, 252], [48, 81]], 3: [[138, 252], [39, 81]], 5: [[133, 252], [36, 81]], 10: [[126, 252], [35, 81]] };
  for (const n of [1, 3, 5, 10]) { const a = run((q) => q.ar >= 1.5 && q.vr >= 1.5, (q) => q.dir, n, T10), b = run((q) => q.ar >= 1.5 && q.vr < 1, (q) => q.dir, n, T10); assert.deepStrictEqual([par(a), par(b)], esp[n]); assert.ok(Math.abs(a.ctl - 50) < 1.6, 'ctl ' + a.ctl); } }
/* capítulos 4 e 10: anomalias */
const par13 = (n) => { const x = run((q) => q.ar >= 1.3 && q.vr <= 0.8, (q) => -q.dir, n, T10); return [x.ok, x.k]; };
{ const esf = { 1: [28, 62, 45], 3: [32, 61, 52], 5: [33, 61, 54], 10: [31, 59, 53] }, res = { 1: [10, 22, 45], 3: [13, 22, 59], 5: [16, 22, 73], 10: [14, 22, 64] }, ct = { 1: [49, -0.03, -0.11], 3: [49, -0.06, 0.03], 5: [50, -0.01, -0.28], 10: [51, 0.3, -0.42] };
  for (const n of [1, 3, 5, 10]) {
    const a = run((q) => q.vr >= 1.5 && q.ar <= 0.8, (q) => -q.t10, n, T10), b = run((q) => q.ar >= 1.5 && q.vr <= 0.8, (q) => -q.dir, n, T10);
    assert.deepStrictEqual([a.ok, a.k, a.pc], esf[n]); assert.deepStrictEqual([b.ok, b.k, b.pc], res[n]); assert.deepStrictEqual([Math.round(a.ctl), a.cre, a.re], ct[n]); assert.ok(b.ctl > 48.5 && b.ctl < 51.5);
  }
  for (const [n, a] of [[5, [38, 65]], [10, [29, 65]]]) assert.deepStrictEqual(par13(n), a); }
ohlc('BOVA11', '20240409', 125.71, 126.21, 125.43, 126.21); m('BOVA11', '20240409', 1.5, 0.6, 100); ohlc('BOVA11', '20240410', 125.6, null, null, 124.15); m('BOVA11', '20240410', 1.6, null, 9); ig(p('BOVA11', '20240418')[L], 119.81);
ohlc('GGBR4', '20240531', null, 18.31, 17.96, 18.11); m('GGBR4', '20240531', 1.5, 0.7, null); ig(p('GGBR4', '20240617')[L], 16.68);
ohlc('ITUB4', '20250703', 36.84, 37.8, null, 37.71); m('ITUB4', '20250703', 0.7, 1.6, null); ig(p('ITUB4', '20250710')[L], 35.24); ig(p('ITUB4', '20250704')[V] / 1000, 7.3, 1);
ig(27 / 12, 2.25); ig(0.3 / 0.75, 0.4); ig(126.22 - 124.15, 2.07); ig(2.07 * 100, 207); ig((124.15 - 120.54) * 100, 361); ig(361 / 207, 1.7, 1); ig(33 / 61 * 100, 54.1, 1);

/* capítulo 5 */
ohlc('GGBR4', '20260320', null, null, 17.19, 17.45); m('GGBR4', '20260320', 1.6, null, null); ig(p('GGBR4', '20260319')[L], 16.79);
for (const d of ['20260324', '20260325', '20260326', '20260327', '20260330']) { const v = med('GGBR4', d).vr; assert.ok(r(v, 1) >= 0.4 && r(v, 1) <= 0.7, d); }
m('GGBR4', '20260331', 1.2, null, null); m('GGBR4', '20260401', 1.6, null, null); ig(p('GGBR4', '20260401')[C], 19.72); ohlc('GGBR4', '20260410', null, 21.57, null, 21.29);
ig(p('ITUB4', '20260128')[H], 46.42); ig(p('ITUB4', '20261006')[H], 50.85);
{ const s3 = (v, i) => v[i][C] > v[i - 1][C] && v[i - 1][C] > v[i - 2][C] && v[i - 2][C] > v[i - 3][C];
  const sobe = (q, v, i) => s3(v, i) && v[i][V] > v[i - 1][V] && v[i - 1][V] > v[i - 2][V], cai = (q, v, i) => s3(v, i) && v[i][V] < v[i - 1][V] && v[i - 1][V] < v[i - 2][V];
  for (const [n, a, b, c] of [[5, [82, 137], [38, 76], 52], [10, [83, 137], [34, 76], 53]]) { const x = run(sobe, () => 1, n), y = run(cai, () => 1, n); assert.deepStrictEqual([par(x), par(y)], [a, b]); assert.ok(Math.abs(x.ctl - c) < 0.8); } }
ig(45 / 3, 15); ig(40 / 1.5, 26.7, 1); ig(26.7 / 15, 1.8, 1); ig(83 / 137 * 100, 61, 0); ig(72 / 6, 12); ig(34 / 4, 8.5);

/* capítulo 6 */
{ const up20 = (v, i) => v[i - 1][C] > v[i - 20][C], cx = (v, i) => up20(v, i);
  const ev = [
    [run((q) => q.vr >= 2 && q.ar >= 1.5 && q.t10 < 0 && q.f >= 0.5, () => 1, 5, T10), [12, 25], 51],
    [run((q) => q.vr >= 2 && q.ar >= 1.5 && q.t10 > 0 && q.f <= 0.5, () => -1, 5, T10), [14, 27], 47],
    [run((q, v, i) => q.t10 < 0 && q.vr >= 1.5 && q.f >= 0.6 && (Math.min(v[i][O], v[i][C]) - v[i][L]) / (v[i][H] - v[i][L]) >= 0.5, () => 1, 5, T10), [10, 23], 52],
    [run((q, v, i) => up20(v, i) && q.vr <= 0.7 && q.ar <= 0.8 && v[i][L] < Math.min(v[i - 1][L], v[i - 2][L]) && q.f >= 0.5, () => 1, 5, cx), [20, 42], 50],
    [run((q, v, i) => !up20(v, i) && q.vr <= 0.7 && q.ar <= 0.8 && v[i][H] > Math.max(v[i - 1][H], v[i - 2][H]) && q.f <= 0.5, () => -1, 5, cx), [13, 30], 45]];
  for (const [x, a, c] of ev) { assert.deepStrictEqual(par(x), a); assert.strictEqual(Math.round(x.ctl), c, 'ctl ' + x.ctl); } }
ohlc('PETR4', '20240308', 35.9, null, 35.1, 36.12); ig(p('PETR4', '20240307')[C], 40.39); ig(p('PETR4', '20240308')[V] / 1000, 230.4, 1); m('PETR4', '20240308', 6.3, null, null);
{ const i = idx('PETR4', '20240308'), a = B3.PETR4.slice(i + 1, i + 11); ig(Math.min(...a.map((y) => y[L])), 35.3); ig(Math.max(...a.map((y) => y[H])), 37.74); }
ohlc('WEGE3', '20260722', 44.8, 47.06, 44.8, 46.74); m('WEGE3', '20260722', 5.6, null, null);
{ const i = idx('WEGE3', '20260722'), a = B3.WEGE3.slice(i + 1, i + 11).map((y) => y[C]); ig(Math.min(...a), 45.64); ig(Math.max(...a), 49.17); }
ohlc('PETR4', '20250402', null, null, 36.83, 37.2); m('PETR4', '20250402', 0.6, null, null); ig(med('PETR4', '20250402').vr, 0.55); ig(p('PETR4', '20250409')[L], 31.04);
ohlc('ITUB4', '20250506', null, null, 34.42, 34.66); m('ITUB4', '20250506', 0.6, null, null); ig(ret('ITUB4', '20250506', 10), 10.5, 1);
ig(p('PETR4', '20250403')[O], 36.15); ig(37.2 - 36.15, 1.05);
ig(30 / 12, 2.5); ig((19.4 - 18) / 2 * 100, 70, 0); ig((19.2 - 18) / 2 * 100, 60, 0); ig(37.2 - 36.8, 0.4); ig(200 / 0.4, 500, 0); ig(10 / 23 * 100, 43, 0); ig(13 / 23 * 100, 57, 0);

/* capítulo 7 */
function toques(teto, a = '2024', b = '2027') {
  const R = { baixo: [0, 0], normal: [0, 0], alto: [0, 0] };
  for (const v of Object.values(AJ)) for (let i = 40; i < v.length - 5; i++) {
    if (v[i][D] < a || v[i][D] >= b) continue;
    const q = feat(v, i), s = v.slice(i - 40, i - 3), lo = Math.min(...s.map((y) => y[L])), hi = Math.max(...s.map((y) => y[H]));
    if (!(teto ? v[i][H] >= hi - 0.25 * q.am && v[i][C] <= hi && v[i - 1][C] < hi : v[i][L] <= lo + 0.25 * q.am && v[i][C] >= lo && v[i - 1][C] > lo)) continue;
    const g = q.vr <= 0.8 ? 'baixo' : q.vr >= 1.5 ? 'alto' : 'normal'; R[g][0] += v.slice(i + 1, i + 6).some((y) => (teto ? y[C] > hi : y[C] < lo)) ? 1 : 0; R[g][1]++;
  }
  return R;
}
assert.deepStrictEqual(toques(false), { baixo: [26, 62], normal: [57, 106], alto: [17, 24] }); assert.deepStrictEqual(toques(true), { baixo: [41, 78], normal: [69, 133], alto: [16, 30] });
{ const a = toques(false, '2024', '2026'), b = toques(false, '2026'); assert.deepStrictEqual([a.baixo, b.baixo, a.alto, b.alto], [[17, 39], [9, 23], [8, 14], [9, 10]]); }
{ const rompe = (v, i) => i > 20 && v[i][C] > Math.max(...v.slice(i - 20, i).map((y) => y[H])) && !(v[i - 1][C] > Math.max(...v.slice(i - 21, i - 1).map((y) => y[H])));
  for (const [n, a, b, t, re] of [[5, [34, 69], [34, 60], [112, 210], [0.86, -0.19]], [10, [31, 69], [30, 60], [106, 210], [0.55, -0.56]]]) {
    const x = run((q, v, i) => rompe(v, i) && q.vr >= 1.5, () => 1, n), y = run((q, v, i) => rompe(v, i) && q.vr < 1, () => 1, n), z = run((q, v, i) => rompe(v, i), () => 1, n);
    assert.deepStrictEqual([par(x), par(y), par(z), [x.re, y.re]], [a, b, t, re]); assert.ok(z.ctl > 51.8 && z.ctl < 53.2);
  } }
ig(p('GGBR4', '20240617')[C], 16.89); ohlc('GGBR4', '20240617', null, null, 16.68, null); m('GGBR4', '20240617', 0.6, null, null); assert.ok(entre('GGBR4', '20240618', '20240624').every((x) => x[C] >= 16.78));
ig(Math.max(...B3.GGBR4.slice(idx('GGBR4', '20260602') - 20, idx('GGBR4', '20260602')).map((x) => x[H])), 24.61); ohlc('GGBR4', '20260602', null, 24.65, null, 24.65); m('GGBR4', '20260602', 1.9, 2.1, null);
ig(ret('GGBR4', '20260602', 5), -4.9, 1); ig(ret('GGBR4', '20260602', 10), -7.5, 1);
for (const [k, d, v, x] of [['ITUB4', '20260930', 3.0, 10.9], ['GGBR4', '20260727', 0.7, 4.7], ['GGBR4', '20261126', 0.5, -5.1]]) { m(k, d, v, null, null); ig(ret(k, d, 5), x, 1); }
ig(0.4 / 4, 0.1); ig(16.78 + 0.1, 16.88); ig(26 / 62 * 100, 41.9, 1); ig(17 / 24 * 100, 70.8, 1); ig(50.2 - 49.6, 0.6); ig(300 / 0.6, 500, 0); ig((52 - 50.2) * 500, 900); ig(1.8 / 0.6, 3); ig(0.68 / 4, 0.17); ig(24.61 + 0.17, 24.78);

/* capítulo 8 */
const razao = (v, i) => { const u = [], d = []; for (let j = i - 19; j <= i; j++) { if (v[j][C] > v[j - 1][C]) u.push(v[j][V]); else if (v[j][C] < v[j - 1][C]) d.push(v[j][V]); } return { r: media(u) / media(d), u, d }; };
for (const [n, a, b, c] of [[5, [360, 648], [230, 411], [572, 1245]], [10, [375, 646], [227, 410], [540, 1244]]]) {
  const g = { a: [0, 0], m: [0, 0], b: [0, 0] };
  for (const v of Object.values(AJ)) for (let i = 20; i < v.length - n; i++) { if (!(v[i][C] > v[i - 20][C])) continue; const q = razao(v, i).r, k = q >= 1.2 ? 'a' : q < 0.9 ? 'b' : 'm'; g[k][0] += v[i + n][C] > v[i][C] ? 1 : 0; g[k][1]++; }
  assert.deepStrictEqual([g.a, g.b, g.m], [a, b, c]); ig((a[0] + b[0] + c[0]) / (a[1] + b[1] + c[1]) * 100, 50, 0);
}
{ const q = razao(B3.ITUB4, idx('ITUB4', '20260129')); ig(q.r, 1.58); assert.deepStrictEqual([q.u.length, q.d.length], [12, 8]); ig(media(q.u) / 1000, 29.2, 1); ig(media(q.d) / 1000, 18.5, 1); ig(razao(B3.ITUB4, idx('ITUB4', '20260227')).r, 1.01); }
ohlc('ITUB4', '20260129', null, 47.05, null, 46.15); ig(p('ITUB4', '20260320')[L], 41.2);
ig((240 / 12) / (128 / 8), 1.25); ig(187 / 11, 17); ig(126 / 9, 14); ig(17 / 14, 1.21); ig(2 / 6 * 100, 33, 0); ig((35.3 - 34.5) * 300, 240);

/* capítulo 9 */
{ const perfil = [40, 90, 180, 300, 210, 120, 60]; ig(soma(perfil), 1000); ig(300 + 210 + 180 + 120, 810); ig(500 * 0.7, 350); ig((120 + 200 + 90) / 500 * 100, 82, 0);
  const s = entre('ITUB4', '20260501', '20260630'), lo = Math.min(...s.map((y) => y[L])), hi = Math.max(...s.map((y) => y[H])), w = (hi - lo) / 10, h = Array(10).fill(0);
  assert.strictEqual(s.length, 41); ig(lo, 38.43); ig(hi, 43.29); ig(w, 0.49);
  for (const y of s) for (let b = 0; b < 10; b++) h[b] += Math.max(0, Math.min(lo + (b + 1) * w, y[H]) - Math.max(lo + b * w, y[L])) / (y[H] - y[L]) * y[V];
  assert.deepStrictEqual(h.map((x) => r(x / 1000, 1)), [85.7, 154.7, 266.1, 298.9, 162.5, 122.8, 78.2, 72.3, 67, 22.1]); ig(soma(h) / 1000, 1330, 0); ig(soma(h) * 0.7 / 1000, 931, 0);
  ig(lo + 3.5 * w, 40.13); ig(299 + 266 + 163 + 155 + 123, 1006); ig(1006 / 1330 * 100, 76, 0); ig(lo + w, 38.92); ig(lo + 6 * w, 41.35); }
{ let n = 0, a = 0, b = 0;
  for (const v of Object.values(AJ)) { let ult = -99; for (let i = 40; i < v.length - 10; i++) {
    const s = v.slice(i - 39, i + 1), lo = Math.min(...s.map((y) => y[L])), w = (Math.max(...s.map((y) => y[H])) - lo) / 20, h = Array(20).fill(0);
    for (const y of s) { const d = y[H] - y[L]; for (let j = 0; j < 20; j++) { const l = lo + j * w, u = l + w; h[j] += (d > 0 ? Math.max(0, Math.min(u, y[H]) - Math.max(l, y[L])) / d : y[C] >= l && y[C] < u ? 1 : 0) * y[V]; } }
    const poc = lo + (h.indexOf(Math.max(...h)) + 0.5) * w, c = v[i][C];
    if (Math.abs(c - poc) < 2 * feat(v, i).am || i - ult < 10) continue; ult = i; n++;
    const esp = 2 * c - poc, up = poc > c, f = v.slice(i + 1, i + 11);
    a += f.some((y) => (up ? y[H] >= poc : y[L] <= poc)) ? 1 : 0; b += f.some((y) => (up ? y[L] <= esp : y[H] >= esp)) ? 1 : 0;
  } }
  assert.deepStrictEqual([n, a, b], [296, 63, 69]); ig(63 / 296 * 100, 21, 0); ig(69 / 296 * 100, 23, 0); }
ig(2000 + 6300 + 13200, 21500); ig(21500 / 1000, 21.5);
{ const d = ['20260626', '20260629', '20260630'].map((x) => p('ITUB4', x)), tp = d.map((x) => r((x[H] + x[L] + x[C]) / 3));
  assert.deepStrictEqual(tp, [42.06, 42.35, 42.11]); assert.deepStrictEqual(d.map((x) => x[V]), [23048, 21151, 40172]); ig(soma(d.map((x, j) => tp[j] * x[V])) / soma(d.map((x) => x[V])), 42.16); }
{ const vw = (v, i) => { const a = v.slice(i - 19, i + 1); return soma(a.map((y) => (y[H] + y[L] + y[C]) / 3 * y[V])) / soma(a.map((y) => y[V])); }, mm = (v, i) => media(v.slice(i - 19, i + 1).map((y) => y[C]));
  const cruza = (f) => (q, v, i) => i > 20 && v[i][C] > f(v, i) && v[i - 1][C] <= f(v, i - 1);
  const a = run(cruza(vw), () => 1, 5), b = run(cruza(vw), () => 1, 10), c = run(cruza(mm), () => 1, 5);
  assert.deepStrictEqual([a.k, a.pc, b.pc, c.pc], [227, 54, 49, 58]); }
ig((2000 + 8800) / 1000, 10.8); ig((30.6 + 29.7 + 30.3) / 3, 30.2); ig(3 / 3, 1); ig((46 - 40.5) / 0.9, 6, 0);

/* capítulo 10 */
{ const sinais = [];
  for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length - 5; i++) { const q = feat(v, i); if (q.vr >= 1.5 && q.ar <= 0.8 && q.t10) { const s = -q.t10; sinais.push({ k, i, v, d: v[i][D], s, re: s * (v[i + 5][C] / v[i][C] - 1) }); } }
  const g = (f) => { const l = sinais.filter(f); return [l.length, l.filter((e) => e.re > 0).length, r(100 * media(l.map((e) => e.re)))]; };
  assert.deepStrictEqual([g((e) => e.s < 0), g((e) => e.s > 0)], [[26, 13, -0.57], [35, 20, -0.06]]);
  assert.deepStrictEqual(['2024', '2025', '2026'].map((y) => g((e) => e.d.startsWith(y))), [[17, 11, 0.21], [21, 12, 0.02], [23, 10, -0.91]]);
  const pa = Object.fromEntries(Object.keys(AJ).map((k) => [k, g((e) => e.k === k)])); assert.ok(pa.VALE3[2] > 0 && pa.WEGE3[2] > 0 && pa.PETR4[2] < -2 && pa.GGBR4[2] < -2); assert.deepStrictEqual([Math.min(...Object.values(pa).map((x) => x[0])), Math.max(...Object.values(pa).map((x) => x[0]))], [7, 17]);
  const conf = sinais.filter((e) => e.i < e.v.length - 6 && e.s * (e.v[e.i + 1][C] - e.v[e.i][C]) > 0).map((e) => e.s * (e.v[e.i + 6][C] / e.v[e.i + 1][C] - 1));
  assert.deepStrictEqual([conf.length, conf.filter((x) => x > 0).length, r(100 * media(conf))], [27, 14, -0.21]);
  const ep = 1.96 * Math.sqrt(0.54 * 0.46 / 61) * 100; ig(54 - ep, 41, 0); ig(54 + ep, 67, 0); }
ig(p('BOVA11', '20240417')[C], 120.54); assert.strictEqual(idx('BOVA11', '20240417') - idx('BOVA11', '20240409'), 6); ig(500 / 2.07, 241.5, 1); ig((124.15 - 120.54) * 241, 870.01);
ohlc('ITUB4', '20241220', null, 31.52, 31.06, 31.5); m('ITUB4', '20241220', 1.9, 0.7, null); ig(p('ITUB4', '20241223')[C], 30.89); ig(p('ITUB4', '20250103')[L], 29.82); ohlc('ITUB4', '20241223', 31.13, null, 30.75, null);
ig(61 * 0.5, 30.5); ig((31.5 - 31.05) * 1000, 450); ig(0.54 * 2 - 0.46 * 2.6, -0.12); ig(414 / 2.07, 200, 0);

/* tabelas do texto */
tem('02', '| Terceira sexta do mês | 192 | 1,24 | 29,2% |', '| Demais dias | 4.140 | 0,90 | 11,4% |');
tem('03', '| 1 pregão | 122 (48%) | 48 (59%) |', '| 10 pregões | 126 (50%) | 35 (43%) |');
tem('07', '| Baixo (até 0,8) | 62 | 26 (42%) | 78 | 41 (53%) |', '| Alto (1,5 ou mais) | 24 | 17 (71%) | 30 | 16 (53%) |');
tem('10', '| 5 pregões | 61 | 33 (54%) | 50% | −0,28% | −0,01% |');
console.log('vpa: contas, casos e estatísticas conferidos');
