'use strict';
/* Recalcula as contas e os números de casos reais do curso Wyckoff. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '../..'), A = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const B3 = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218')]));
/* Bonificações: preço anterior à data ex dividido pelo fator e volume multiplicado. Dividendos NÃO são ajustados. Só as estatísticas usam AJ. */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, x] of EVENTOS[k] || []) if (d < ex) f *= x; return [d, o / f, h / f, l / f, c / f, q * f]; })]));
const EPS = 1e-9;
const DIR = __dirname, TXT = Object.fromEntries(fs.readdirSync(DIR).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(DIR, f), 'utf8')]));
const tem = (cap, ...t) => t.forEach((x) => assert.ok(TXT[cap].includes(x), cap + ': falta ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.strictEqual(r(a, n), b);
const soma = (l) => l.reduce((a, b) => a + b, 0), idx = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const [O, H, L, C, V] = [1, 2, 3, 4, 5], p = (k, d) => B3[k][idx(k, d)];
const medidas = (k, d) => { const i = idx(k, d), x = B3[k][i], a = B3[k].slice(i - 20, i); return { v: x[V] / (soma(a.map((y) => y[V])) / 20), a: (x[H] - x[L]) / (soma(a.map((y) => y[H] - y[L])) / 20), f: (x[C] - x[L]) / (x[H] - x[L]), med: soma(a.map((y) => y[V])) / 20 }; };
const m = (k, d, v, a, f) => { const q = medidas(k, d); ig(q.v, v, 1); if (a !== null) ig(q.a, a, 1); if (f !== null) ig(q.f * 100, f, 0); };
const entre = (k, a, b) => B3[k].filter((x) => x[0] >= a && x[0] <= b), maxH = (k, a, b) => Math.max(...entre(k, a, b).map((x) => x[H])), minL = (k, a, b) => Math.min(...entre(k, a, b).map((x) => x[L]));
const primeiro = (k, a, f) => B3[k].find((x) => x[0] >= a && f(x))?.[0];

/* capítulo 1 */
ig(minL('VALE3', '20241101', '20251010'), 48.77); ig(maxH('VALE3', '20260101', '20261218'), 91.62); ig(minL('VALE3', '20260101', '20261218'), 54.23);
ig((91.62 - 54.23) / 91.62 * 100, 40.8, 1); ig((91.62 - 54.23) / 54.23 * 100, 68.9, 1); ig(22.5 > 0 ? (24 - 22.5) / 4 * 100 : 0, 38, 0); ig((36 - 33) / 6, 0.5); ig(4.5 / 6, 0.75); ig(0.08 * 10e6, 800000, 0); ig(2e6 / 8e5, 2.5); ig(3 / 12, 0.25);

ig(p('GGBR4', '20240417')[C], 22.51); ig(p('GGBR4', '20240418')[C], 18.77); ig((1 - 18.77 / 22.51) * 100, 16.6, 1); ig(22.51 / 1.2, 18.76);
{ const i = idx('GGBR4', '20240418'); ig(Math.min(...B3.GGBR4.slice(i - 20, i).map((x) => x[L])), 21.26); assert.ok(Math.min(...AJ.GGBR4.slice(i - 20, i).map((x) => x[L])) < 18.71); ig(12500 / (soma(B3.GGBR4.slice(i - 20, i).map((x) => x[V])) / 20), 1.3, 1); ig(12500 / (soma(AJ.GGBR4.slice(i - 20, i).map((x) => x[V])) / 20), 1.1, 1); }
ig(minL('VALE3', '20240101', '20241231'), 53.33); ig(38 - 36, 2); ig(38.5 - 38, 0.5); ig(38.6 - 38.5, 0.1); ig(38.6 - 34.5, 4.1); ig(38.5 - 4, 34.5); ig(33 / 1.1, 30); ig(30.3 / 30, 1.01);

/* capítulo 2 */
ig(220.3 - 173.1, 47.2, 1); ig(47.2 / 24.4, 1.9, 1); ig(173.1 / 220.3 * 100, 79, 0); ig(p('VALE3', '20250116')[O], 52.29); ig((90 - 66) / 15, 1.6);
ig(300 + 500 + 100, 900, 0); ig(40 + 30 + 1, 71, 0);
ig(p('VALE3', '20250116')[V] / 1000, 220.3, 1); ig(medidas('VALE3', '20250116').med / 1000, 24.4, 1); m('VALE3', '20250116', 9.0, 1.2, null);
m('VALE3', '20250408', 2.0, 3.4, null); m('VALE3', '20250409', 2.3, 2.7, null); m('VALE3', '20250625', 1.2, 1.0, null); m('VALE3', '20250702', 2.9, 2.0, null);
ig(p('VALE3', '20250113')[L], 50.87); ig(maxH('VALE3', '20250113', '20250228'), 58.57); ig(p('VALE3', '20250702')[C], 55.3); ig(p('VALE3', '20250702')[H], 55.7);
ig(30 / 12, 2.5); ig(0.4 / 0.8, 0.5); ig(3.5 / 1.2, 2.9, 1); ig(45 / 15, 3); ig(80 / 4, 20); ig(90 / 1.5, 60);

/* capítulo 3 */
ig((24.8 - 24) / 1, 0.8); ig(18 / 12, 1.5); m('VALE3', '20250404', 2.1, 1.8, null); m('VALE3', '20250408', 2.0, 3.4, 5); m('VALE3', '20250409', 2.3, 2.7, 94);
ig((40 - 38.5) / 0.75, 2); ig(14 / 8, 1.75); ig((38.8 - 38.5) / 1.5, 0.2); ig(48 / 4, 12); ig(72 / 8, 9); ig((51.85 - 48.77) / (52.06 - 48.77) * 100, 94, 0); ig(90 / 6, 15); ig(45 / 5, 9);

ig((19 * 24 + 220) / 20, 33.8); ig(24 / 33.8, 0.7, 1); ig(13.2 / 12, 1.1);

/* capítulo 4 */
{ const f = 1 - 2.14 / 57.02; ig(p('VALE3', '20250307')[C], 57.02); ig(f, 0.9625, 4); ig(50.87 * f, 48.96); ig(58.57 * f, 56.37); assert.ok(p('VALE3', '20250408')[C] > 50.87 * f); ig(48.96 - 48.77, 0.19); assert.strictEqual(primeiro('VALE3', '20250310', (x) => x[C] > 58.57 * f), '20250317'); ig(p('VALE3', '20250317')[C], 57.1); ig(30 * (1 - 1.2 / 32), 28.88); }
assert.strictEqual(new Date(Date.UTC(2024, 11, 20)).getUTCDay(), 5); assert.ok(20 >= 15 && 20 <= 21);
for (const [d, c, v] of [['20241220', L, 53.33], ['20250113', L, 50.87], ['20250224', H, 58.57], ['20250409', L, 48.77], ['20250625', L, 49.72], ['20250702', C, 55.3], ['20250820', L, 52.86], ['20251002', C, 58.7]]) ig(p('VALE3', d)[c], v);
m('VALE3', '20241220', 2.8, null, null); m('VALE3', '20250617', 2.7, null, null); m('VALE3', '20250820', 0.4, null, null);
ig(maxH('VALE3', '20251001', '20251210'), 72.39); ig((72.39 - 48.77), 23.62); ig(23.62 / 48.77 * 100, 48.4, 1);
ig(p('PETR4', '20250409')[L], 31.04); m('PETR4', '20250409', 2.9, null, null); ig(minL('PETR4', '20250501', '20250531'), 29.66); ig(p('PETR4', '20250609')[L], 28.86); ig(p('PETR4', '20251017')[L], 29.31); ig(p('PETR4', '20260107')[L], 29.53); m('PETR4', '20260107', 0.8, null, null);
ig(p('PETR4', '20260122')[C], 33.58); m('PETR4', '20260122', 1.9, null, null); ig(maxH('PETR4', '20250501', '20251231'), 33.44); ig(maxH('PETR4', '20260301', '20260331'), 50.69);
ig(0.4 / 3 * 100, 13, 0); ig(58.57 - 50.87, 7.7); ig(7.7 / 50.87 * 100, 15.1, 1); ig((72 - 58.8) / (58.8 - 56.5), 5.7, 1);

/* capítulo 5: estatística */
function stat(N, up) {
  const q = { s: [], f: [], base: [] };
  for (const [k, v] of Object.entries(AJ)) for (let i = N; i < v.length - 10; i++) {
    const a = v.slice(i - N, i), x = v[i], ret = v[i + 10][C] / x[C] - 1, ext = up ? Math.max(...a.map((y) => y[H])) : Math.min(...a.map((y) => y[L]));
    const px = v.slice(i + 1, i + 11), dist = x[C] / x[L] - 1; q.base.push({ k, d: x[0], ret, dist, perdeu: px.some((y) => y[L] < x[L] - EPS) });
    if (up ? x[H] > ext + EPS : x[L] < ext - EPS) { const perdeu = px.some((y) => (up ? y[H] > x[H] + EPS : y[L] < x[L] - EPS)); const volta = up ? x[C] < ext - EPS : x[C] > ext + EPS; (volta ? q.s : q.f).push({ k, d: x[0], ret, perdeu, dist, vr: x[V] / (soma(a.map((y) => y[V])) / N), prof: Math.abs(ext - (up ? x[H] : x[L])) / (soma(a.map((y) => y[H] - y[L])) / N) }); }
  }
  const res = (l) => ({ n: l.length, a: l.filter((y) => y.ret > 0).length, med: r(100 * soma(l.map((y) => y.ret)) / l.length), pe: l.filter((y) => y.perdeu).length });
  return { s: res(q.s), f: res(q.f), base: res(q.base), q, res };
}
const sp = stat(20), sp40 = stat(40), ut = stat(20, true);
assert.deepStrictEqual(sp.s, { n: 217, a: 135, med: 1.28, pe: 150 }); assert.deepStrictEqual([sp.f.n, sp.f.a, sp.f.med], [272, 147, 0.8]); assert.deepStrictEqual([sp.base.n, sp.base.med], [4272, 0.4]); ig(sp.base.a / sp.base.n * 100, 53, 0);
ig(135 / 217 * 100, 62, 0); ig(147 / 272 * 100, 54, 0); ig(150 / 217 * 100, 69, 0); assert.deepStrictEqual([sp40.s.n, sp40.s.a], [140, 89]); ig(89 / 140 * 100, 64, 0);
{
  const S = sp.q.s, T = sp.q.base, pc = (l) => Math.round(100 * l.filter((y) => y.ret > 0).length / l.length), so = (l) => { const x = sp.res(l); return [x.n, pc(l), x.med]; };
  ig(sp.base.pe / sp.base.n * 100, 79, 0); assert.strictEqual(new Set(S.map((y) => y.d)).size, 174);
  const w = S.filter((y) => y.k === 'WEGE3'), o = S.filter((y) => y.k !== 'WEGE3'); assert.deepStrictEqual([w.length, sp.res(w).a, o.length, sp.res(o).a, pc(o)], [36, 30, 181, 105, 58]);
  assert.deepStrictEqual([so(S.filter((y) => y.vr < 1)), so(S.filter((y) => y.vr >= 1.5)), so(S.filter((y) => y.vr < 1 && y.prof < 0.25))], [[106, 65, 1.95], [39, 56, 0.4], [80, 70, 2.45]]);
  /* mínima perdida em dias sem spring, com a mesma distância entre fechamento e mínima (quintos dos springs) */
  const ds = S.map((y) => y.dist).sort((a, b) => a - b), corte = [1, 2, 3, 4].map((j) => ds[Math.floor(ds.length * j / 5)]), faixa = (d) => corte.filter((c) => d >= c).length, ch = new Set(S.map((y) => y.k + y.d));
  let par = 0; for (let b = 0; b < 5; b++) { const l = T.filter((y) => !ch.has(y.k + y.d) && faixa(y.dist) === b); par += S.filter((y) => faixa(y.dist) === b).length * l.filter((y) => y.perdeu).length / l.length; } ig(par / S.length * 100, 74, 0);
  /* sorteio de meses: vantagem de 9 pontos, intervalo de 95% perto de 2 a 16 */
  const ms = [...new Set(T.map((y) => y.d.slice(0, 6)))], c = Object.fromEntries(ms.map((x) => [x, [0, 0, 0, 0]])); for (const y of S) { c[y.d.slice(0, 6)][0]++; if (y.ret > 0) c[y.d.slice(0, 6)][1]++; } for (const y of T) { c[y.d.slice(0, 6)][2]++; if (y.ret > 0) c[y.d.slice(0, 6)][3]++; }
  let sem = 7; const al = () => (sem = (sem * 48271) % 2147483647) / 2147483647, dif = [];
  for (let n = 0; n < 5000; n++) { const t = [0, 0, 0, 0]; for (let j = 0; j < ms.length; j++) c[ms[Math.floor(al() * ms.length)]].forEach((x, i) => { t[i] += x; }); dif.push(100 * (t[1] / t[0] - t[3] / t[2])); }
  dif.sort((a, b) => a - b); assert.ok(Math.abs(dif[125] - 2) < 1 && Math.abs(dif[4875] - 16) < 1, dif[125] + ' ' + dif[4875]);
}
assert.deepStrictEqual([ut.s.n, ut.s.a, ut.s.med], [299, 167, 0.3]); ig(167 / 299 * 100, 56, 0);
function sim(gap, todos) {
  const R = [];
  for (const v of Object.values(AJ)) { let ult = -99; for (let i = 20; i < v.length - 10; i++) {
    const x = v[i], piso = Math.min(...v.slice(i - 20, i).map((y) => y[L]));
    if (!todos && (!(x[L] < piso - EPS && x[C] > piso + EPS) || i - ult <= gap)) continue; ult = i;
    const s = x[L] - 0.01; let sai = null; for (const y of v.slice(i + 1, i + 11)) if (y[L] <= s) { sai = Math.min(y[O], s); break; }
    R.push({ stop: sai !== null, ret: (sai ?? v[i + 10][C]) / x[C] - 1 });
  } }
  const g = R.filter((y) => y.ret > 0), q = R.filter((y) => y.ret <= 0);
  return { n: R.length, stop: R.filter((y) => y.stop).length, g: g.length, med: r(100 * soma(R.map((y) => y.ret)) / R.length), gm: r(100 * soma(g.map((y) => y.ret)) / g.length, 1), pm: r(100 * soma(q.map((y) => y.ret)) / q.length, 1) };
}
assert.deepStrictEqual(sim(0), { n: 217, stop: 149, g: 60, med: 0.61, gm: 5.9, pm: -1.4 }); const s10 = sim(10); assert.deepStrictEqual([s10.n, s10.g, s10.med], [109, 28, 0.41]); ig(60 / 217 * 100, 28, 0); const s0 = sim(0, true); assert.strictEqual(s0.med, 0.22); ig(s0.stop / s0.n * 100, 79, 0);
tem('05', '| Spring | 217 | 135 (62%) | +1,28% |', '| Perdeu e fechou fora | 272 | 147 (54%) | +0,80% |', '| Todos os pregões | 4.272 | 53% | +0,40% |', '| Upthrust de 20 | 299 | 167 (56%) | +0,30% |', '89 de 140', '109 operações, 28 com ganho', '+0,61%', '105 de 181', '+0,22%');

/* capítulo 5: casos */
ig(minL('PETR4', '20250301', '20250331'), 33.91); ig(p('PETR4', '20250404')[L], 33.81); ig(p('PETR4', '20250404')[C], 34.55); m('PETR4', '20250404', 2.9, null, 62); ig(p('PETR4', '20250407')[C], 33.18); ig(p('PETR4', '20250409')[L], 31.04);
assert.strictEqual(primeiro('PETR4', '20250407', (x) => x[L] <= 33.8), '20250407'); ig(34.55 - 33.8, 0.75); ig((34.55 - 29.66) / 34.55 * 100, 14, 0);
ig(p('VALE3', '20250409')[C], 51.85); ig(minL('VALE3', '20250410', '20251001'), 49.72); ig(51.85 - 48.76, 3.09); assert.strictEqual(primeiro('VALE3', '20250410', (x) => x[H] >= 58.57), '20251001'); ig(58.57 - 51.85, 6.72); ig(6.72 / 3.09, 2.2, 1);
ig(30.25 - 29.69, 0.56); assert.strictEqual(Math.floor(300 / 0.56), 535); ig(0.28 * 5.9 - 0.72 * 1.4, 0.64); ig(0.75 * 200, 150);
ig((130065 - 129820) * 0.2, 49); ig(49 * 4, 196); ig((130700 - 130065) * 0.2 * 4, 508); ig(508 / 196, 2.6, 1);

/* capítulo 6 */
ig(maxH('BOVA11', '20250101', '20250710'), 138.45); ig(p('BOVA11', '20250704')[H], 138.45); ig(p('BOVA11', '20250609')[L], 131.07); ig(p('BOVA11', '20250728')[L], 128.7); m('BOVA11', '20250728', 0.8, null, null); ig(medidas('BOVA11', '20250728').v, 0.85);
assert.strictEqual(primeiro('BOVA11', '20250728', (x) => x[C] > 131.07), '20250806'); ig(medidas('BOVA11', '20250807').v, 1.85); ig(p('BOVA11', '20250829')[C], 138.5); m('BOVA11', '20250829', 1.7, null, null); ig(p('BOVA11', '20250903')[L], 136.65); ig(medidas('BOVA11', '20250903').v, 0.45); ig(p('BOVA11', '20251010')[L], 137.3);
ig(138.45 + (138.45 - 128.7), 148.2); assert.strictEqual(primeiro('BOVA11', '20250828', (x) => x[H] >= 148.2), '20251105'); assert.ok(maxH('BOVA11', '20251201', '20251231') > 160);
ig(minL('WEGE3', '20240101', '20240229'), 32.09); ig(maxH('WEGE3', '20241001', '20241031'), 57.22); ig(p('WEGE3', '20250106')[L], 51.66); ig(p('WEGE3', '20250212')[L], 51.6); ig(p('WEGE3', '20250212')[C], 52.7); m('WEGE3', '20250212', 1.4, null, 74);
ig(p('WEGE3', '20250214')[H], 54.23); ig(p('WEGE3', '20250224')[L], 51.42); ig(p('WEGE3', '20250226')[C], 47.85); m('WEGE3', '20250226', 3.9, null, null); m('WEGE3', '20250127', 4.7, 3.4, null); assert.strictEqual(primeiro('WEGE3', '20250213', (x) => x[L] <= 51.59), '20250221'); ig(p('WEGE3', '20250221')[L], 51.51); ig(p('WEGE3', '20250221')[C], 52.95);
ig(52.7 - 51.59, 1.11); ig(1.11 / 52.7 * 100, 2.1, 1); ig((52.7 - 35.25) / 52.7 * 100, 33.1, 1); ig(17.45, 17.45);
ig(5 / 12 * 100, 42, 0); ig((136.8 - 134.8) * 30, 60); ig((148.2 - 136.8) * 30, 342); ig(342 / 60, 5.7, 1); ig(23 + 3, 26);
ig((130885 - 130710) * 0.2 * 3, 105); ig((131500 - 130885) * 0.2 * 3, 369);

ig(5 / 100 * 140, 7); ig((50 - 48.5) / 50, 0.03); ig(30.6 - 29.95, 0.65); ig((32.5 - 30.6) / 0.65, 2.9, 1);

/* capítulo 7 */
ig(p('VALE3', '20260129')[H], 89.5); ig(p('VALE3', '20260212')[H], 91.62); ig(p('VALE3', '20260212')[C], 89.23); m('VALE3', '20260212', 1.4, null, 6); ig(p('VALE3', '20260319')[L], 74.06); ig(p('VALE3', '20260319')[C], 76.63); m('VALE3', '20260319', 1.1, null, 97); ig(p('VALE3', '20260417')[H], 89.75);
ig(p('VALE3', '20260514')[H], 85.41); ig(p('VALE3', '20260602')[H], 85.08); ig(p('VALE3', '20260609')[L], 76.83); assert.strictEqual(primeiro('VALE3', '20260501', (x) => x[C] < 76.83), '20260707'); assert.strictEqual(primeiro('VALE3', '20260501', (x) => x[C] < 74.06), '20260708'); ig(p('VALE3', '20261216')[L], 54.23);
ig(91.62 - 74.06, 17.56); ig(74.06 - 17.56, 56.5); assert.strictEqual(primeiro('VALE3', '20260501', (x) => x[L] < 56.5), '20261124');
ig(p('PETR4', '20260225')[H], 39.97); ig(p('PETR4', '20260225')[C], 39.57); ig(p('PETR4', '20260302')[O], 41.3); ig(p('PETR4', '20260302')[C], 41.13); m('PETR4', '20260302', 2.1, null, null); ig(p('PETR4', '20260330')[H], 50.69);
assert.strictEqual(primeiro('PETR4', '20260226', (x) => x[H] >= 40), '20260227'); ig(40 - 39.57, 0.43); ig((50.69 - 39.57) / 39.57 * 100, 28.1, 1);
ig((85.41 - 74.06) / 17.56 * 100, 65, 0); ig(18 * 200 + 4 * 200, 4400); ig(4 * 400, 1600); assert.strictEqual(Math.floor(200 / 0.43), 465); ig((74.06 - 54.23) / 74.06 * 100, 26.8, 1);

ig((60 + 52) / 2, 56);

/* capítulo 8 */
ig(maxH('WEGE3', '20241201', '20241231'), 59.83); ig(p('WEGE3', '20250407')[L], 42.65); ig(p('WEGE3', '20250429')[H], 50.86); m('WEGE3', '20250430', 4.7, null, 0); ig(p('WEGE3', '20250430')[C], 44.64);
ig(p('WEGE3', '20250516')[H], 45.5); ig(p('WEGE3', '20250623')[L], 40.85); ig(p('WEGE3', '20250626')[H], 43.62); ig(p('WEGE3', '20250708')[C], 40.61); m('WEGE3', '20250708', 1.8, 2.2, null); ig(p('WEGE3', '20250718')[H], 42.88); assert.strictEqual(primeiro('WEGE3', '20250709', (x) => x[H] > 40.9), '20250716'); ig(p('WEGE3', '20250724')[C], 36.23); ig(minL('WEGE3', '20250801', '20250831'), 35.25);
ig(40.85 - (45.5 - 40.85), 36.2); assert.strictEqual(primeiro('WEGE3', '20250701', (x) => x[L] <= 36.2), '20250724'); ig(maxH('WEGE3', '20260201', '20260228'), 54.53); ig((23.2 - 20) / 4, 0.8); ig((22.4 - 20) / 4, 0.6);
ig(minL('VALE3', '20260708', '20260810'), 71.57); ig(maxH('VALE3', '20260708', '20260810'), 77.07); ig((71.57 + 77.07) / 2, 74.32); ig(74.4 - 71.57, 2.83); ig(2.83 / 2.8, 1, 1); ig(p('VALE3', '20260814')[C], 71.3); assert.strictEqual(primeiro('VALE3', '20260825', (x) => x[C] < 77.07), '20260914'); ig(p('VALE3', '20260914')[C], 75.48); ig(5 / 5.5, 0.9, 1);
ig(minL('VALE3', '20260708', '20260823'), 70.69); ig(maxH('VALE3', '20260715', '20260823'), 77.07); m('VALE3', '20260811', 2.4, null, null); ig(p('VALE3', '20260811')[C], 74.4); ig(p('VALE3', '20260817')[L], 70.69); ig(p('VALE3', '20260824')[C], 77.13); assert.strictEqual(primeiro('VALE3', '20260812', (x) => x[H] >= 77.2), '20260824'); ig(p('VALE3', '20260903')[H], 81.99); m('VALE3', '20260903', 1.6, null, null); ig(77.2 - 74.4, 2.8);
ig((42 - 36.2) / (43.7 - 42), 3.4, 1); ig(2.8 * 100, 280); ig(2.8 / 74.4 * 100, 3.8, 1); ig(24 / 60 * 100, 40); ig(6 / 42 * 100, 14, 0);
assert.strictEqual(Math.floor(300 / 2.8), 107); ig(300 / 1.2, 250); ig((129300 - 129145) * 0.2 * 4, 124); ig(129200 - 128850, 350); ig(128850 - 350, 128500); ig((129145 - 128500) * 0.2 * 4, 516); ig(516 / 124, 4.2, 1);

/* capítulo 9 */
for (const [k, teto, piso, cima, alvo, d] of [['VALE3', 58.57, 48.77, 1, 68.37, '20251202'], ['PETR4', 33.44, 28.86, 1, 38.02, '20260129'], ['BOVA11', 138.45, 128.7, 1, 148.2, '20251105'], ['WEGE3', 45.5, 40.85, 0, 36.2, '20250724'], ['VALE3', 91.62, 74.06, 0, 56.5, '20261124']]) {
  ig(cima ? teto + teto - piso : piso - (teto - piso), alvo); const ini = { '20251202': '20251001', '20260129': '20260101', '20251105': '20250828', '20250724': '20250701', '20261124': '20260501' }[d];
  assert.strictEqual(primeiro(k, ini, (x) => (cima ? x[H] >= alvo : x[L] <= alvo)), d, k);
}
function rompimentos(frac) {
  const q = { n: 0, alvo: 0, outra: 0, nada: 0, volta: 0, ev: [] };
  for (const v of Object.values(AJ)) { let ult = -999; for (let i = 40; i < v.length - 60; i++) {
    const a = v.slice(i - 40, i), teto = Math.max(...a.map((y) => y[H])), piso = Math.min(...a.map((y) => y[L])), c = v[i][C], up = c > teto + EPS && v[i - 1][C] <= teto, dn = c < piso - EPS && v[i - 1][C] >= piso;
    if (!(up || dn) || i - ult < 40) continue; ult = i; q.n++;
    const alvo = up ? teto + frac * (teto - piso) : piso - frac * (teto - piso); let fim = 'nada', volta = false, sai = v[i + 60][C]; const alt = teto - piso, sg = up ? 1 : -1, outra = up ? piso : teto;
    for (const y of v.slice(i + 1, i + 61)) { if (up ? y[C] < teto : y[C] > piso) volta = true; if (up ? y[H] >= alvo : y[L] <= alvo) { fim = 'alvo'; sai = alvo; break; } if (up ? y[C] < piso : y[C] > teto) { fim = 'outra'; sai = y[C]; break; } }
    q[fim]++; if (volta) q.volta++; q.ev.push({ v, up, sg, fim, vr: v[i][V] / (soma(v.slice(i - 20, i).map((y) => y[V])) / 20), res: sg * (sai - c) / alt, a: Math.abs(alvo - c) / alt, o: Math.abs(c - outra) / alt });
  } }
  return q;
}
const meia = rompimentos(0.5), cheia = rompimentos(1);
assert.deepStrictEqual([meia.n, meia.alvo, meia.outra, meia.nada], [70, 45, 13, 12]); assert.deepStrictEqual([cheia.alvo, cheia.outra, cheia.nada, cheia.volta], [23, 19, 28, 61]);
/* controle: as mesmas distâncias, na mesma direção, aplicadas a todos os pregões do mesmo ativo */
function controle(q) {
  let t = 0;
  for (const e of q.ev) { let n = 0, ok = 0; for (let i = 40; i < e.v.length - 60; i++) {
    const a = e.v.slice(i - 40, i), alt = Math.max(...a.map((y) => y[H])) - Math.min(...a.map((y) => y[L])), c = e.v[i][C], alvo = c + e.sg * e.a * alt, outra = c - e.sg * e.o * alt; n++;
    for (let j = i + 1; j <= i + 60; j++) { const y = e.v[j]; if (e.up ? y[H] >= alvo : y[L] <= alvo) { ok++; break; } if (e.up ? y[C] < outra : y[C] > outra) break; }
  } t += ok / n; }
  return 100 * t / q.ev.length;
}
ig(controle(meia), 61, 0); ig(controle(cheia), 30, 0); ig(soma(cheia.ev.map((e) => e.res)) / 70, -0.04); ig(soma(cheia.ev.map((e) => 1 - e.a)) / 70, 0.08);
assert.deepStrictEqual([cheia.ev.filter((e) => e.up).length, cheia.ev.filter((e) => e.up && e.fim === 'alvo').length, cheia.ev.filter((e) => !e.up && e.fim === 'alvo').length], [39, 17, 6]);
{ const g = cheia.ev.filter((e) => e.vr >= 1.5), d = cheia.ev.filter((e) => e.vr < 1.5), n = (l) => l.filter((e) => e.fim === 'alvo').length; assert.deepStrictEqual([g.length, n(g), d.length, n(d)], [26, 7, 44, 16]); ig(700 / 26, 27, 0); ig(1600 / 44, 36, 0); tem('03', '| Alto | 26 | 7 (27%) |', '| Demais | 44 | 16 (36%) |'); }
ig(4500 / 70, 64, 0); ig(1300 / 70, 19, 0); ig(1200 / 70, 17, 0); ig(2300 / 70, 33, 0); ig(1900 / 70, 27, 0); ig(2800 / 70, 40, 0); ig(58.57 + 58.57 - 50.87, 66.27); ig(1 / 2.5, 0.4);
tem('09', '| Chegou ao alvo | 45 (64%) | 23 (33%) |', '| Fechou além da outra ponta | 13 (19%) | 19 (27%) |', '| Nem um nem outro | 12 (17%) | 28 (40%) |');
function pf(fech, caixa) {
  const cols = [], base = Math.floor(fech[0] / caixa); let c = null;
  for (const x of fech) {
    const u = Math.floor(x / caixa), d = Math.ceil(x / caixa);
    if (!c) { if (u >= base + 1) c = ['X', base, u]; else if (d <= base - 1) c = ['O', d, base]; continue; }
    if (c[0] === 'X') { if (u > c[2]) c[2] = u; else if (d <= c[2] - 3) { cols.push(c); c = ['O', d, c[2] - 1]; } } else if (d < c[1]) c[1] = d; else if (u >= c[1] + 3) { cols.push(c); c = ['X', c[1] + 1, u]; }
  }
  cols.push(c); return cols;
}
const fv = entre('VALE3', '20241101', '20251010').map((x) => x[C]);
/* colunas contadas até o último suporte: [caixa, primeira, última] */
for (const [cx, a, b, n, proj, alvo] of [[0.5, 6, 24, 19, 28.5, 81.5], [1, 2, 10, 9, 27, 80], [2, 1, 3, 3, 18, 68]]) {
  const cols = pf(fv, cx); assert.strictEqual(b - a + 1, n); assert.strictEqual(cols[b - 1][0], 'O'); ig(n * cx * 3, proj); ig(cols[b - 1][1] * cx + proj, alvo); assert.ok(maxH('VALE3', '20251010', '20261218') >= alvo);
}
assert.deepStrictEqual(pf([20, 22, 24, 23, 21, 22, 25, 24, 22], 1).map((c) => c[0]), ['X', 'O', 'X', 'O']);
ig(24 + 4, 28); ig(20 - 4, 16); ig(40 ** 1 * 0 + 20 * 2, 40); ig(10 * 0.5, 5); ig(33.5 - 29, 4.5); ig(33.5 + 2.25, 35.75); ig(33.5 + 4.5, 38); ig(12 * 0.5 * 3, 18); ig(24 + 18, 42); ig(0.33 * 0.92 - 0.27 * 1.08, 0.01); ig(50 - 8, 42); ig(7 * 3, 21); ig(400 * 0.2 * 5, 400);

/* capítulo 10 */
ig(p('VALE3', '20251002')[C], 58.7); ig(p('VALE3', '20251007')[L], 58.75); ig(p('VALE3', '20251008')[C], 59.2); ig(p('VALE3', '20251001')[L], 57.76); ig(59.2 - 57.7, 1.5); ig(300 / 1.5, 200);
ig(58.57 + (58.57 - 48.77) / 2, 63.47); assert.strictEqual(primeiro('VALE3', '20251009', (x) => x[H] >= 63.47), '20251029'); assert.ok(minL('VALE3', '20251009', '20251202') > 57.7);
ig(100 * (63.47 - 59.2), 427, 0); ig(100 * (68.37 - 59.2), 917, 0); ig(427 + 917, 1344, 0); ig(1344 / 300, 4.5, 1); ig((68.37 - 59.2) * 200, 1834, 0);
ig(p('PETR4', '20260121')[L], 32.43); ig(33.58 - 32.4, 1.18); assert.strictEqual(Math.floor(300 / 1.18), 254); ig(38.02 - 33.58, 4.44); ig(4.44 * 254, 1128, 0); ig(4.44 / 1.18, 3.8, 1); assert.ok(minL('PETR4', '20260123', '20260129') > 32.4);
ig(p('GGBR4', '20260601')[L], 22.45); ig(p('GGBR4', '20260601')[C], 23.14); ig(p('GGBR4', '20260602')[C], 24.65); ig(p('GGBR4', '20260602')[H], 24.65); assert.strictEqual(primeiro('GGBR4', '20260602', (x) => x[L] <= 22.44), '20260618'); assert.ok(p('GGBR4', '20260618')[O] > 22.44);
ig(p('GGBR4', '20260618')[C], 21.65); ig(p('GGBR4', '20260618')[L], 21.61); ig(23.14 - 22.44, 0.7); assert.strictEqual(primeiro('GGBR4', '20260619', (x) => x[H] >= 23.55), '20260715'); ig(minL('GGBR4', '20260619', '20260715'), 20.49); ig(22.45 - (24.65 - 22.45), 20.25); ig(23.55 - 21.65, 1.9); ig(maxH('GGBR4', '20260801', '20260831'), 26.44);
ig(maxH('GGBR4', '20260505', '20260529'), 24.61); ig(minL('GGBR4', '20260506', '20260529'), 22.72); ig(p('GGBR4', '20260504')[L], 22.4); ig(1.4 / 1.9, 0.7, 1); ig(22.45 - 1.1, 21.35); ig(0.3 / 1.9, 0.2, 1); ig(24.61 + (24.61 - 22.45) / 2, 25.69); ig(2.55 / 0.7, 3.6, 1); ig(300 / 0.01, 30000); assert.strictEqual(12000 * 0.01 / 60, 2);
assert.strictEqual(Math.floor(300 / 0.7), 428); assert.strictEqual(Math.floor(300 / 1.9), 157); ig(428 * 0.7 + 157 * 1.9, 598, 0);
assert.strictEqual(Math.floor(300 / (300 * 0.2)), 5); assert.strictEqual(Math.floor(300 / (600 * 0.2)), 2); assert.strictEqual(250 / (250 * 0.2), 5); ig(300 * 0.2 * 2 + 600 * 0.2 * 2, 360); assert.strictEqual(180 / 60, 3);
assert.strictEqual(Math.floor(300 / 1.1), 272); ig(2.5 / 1.1, 2.3, 1); ig(6.5 / 1.1, 5.9, 1); ig(150 * 0.2, 30);

/* provas */
ig(36 / 12, 3); ig((51 - 48) / 4, 0.75); ig(300 / 0.6, 500, 0); ig(36 + 6, 42); ig(8 * 3, 24); ig(320 / (400 * 0.2), 4); ig(50 - 7, 43); ig(200 / 0.8, 250, 0);
const L1 = require(path.join(RAIZ, 'src/studies/curso-leitor-v1686.js'));
const ids = Object.keys(TXT).sort().map((k) => TXT[k]).map((t) => /^# (\S+) \|/.exec(t)[1]); assert.deepStrictEqual(ids, L1.CURSOS.wyckoff.caps);
for (const [n, t] of Object.entries(TXT)) { const s = (t.match(/^## \d+\. /gm) || []).length; assert.ok(s >= 6 && s <= 9, n + ' seções ' + s); assert.ok(t.split(/\s+/).length >= 2100, n + ' palavras'); assert.ok((t.match(/^### /gm) || []).length >= 3 && (t.match(/^\? /gm) || []).length >= 6, n); assert.ok(!/[`]|—/.test(t), n + ' marcação'); }
console.log('Wyckoff: contas conferidas.');
