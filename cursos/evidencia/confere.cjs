'use strict';
/* Refaz as contas do curso "Indicadores e evidência" e confere os números dos casos reais (B3 até 18/12/2026) e das simulações. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const E = require('./estudo.cjs');
const DIR = __dirname, TXT = Object.fromEntries(fs.readdirSync(DIR).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(DIR, f), 'utf8')]));
const tem = (cap, ...t) => t.forEach((x) => assert.ok(TXT[cap].includes(x), cap + ': falta ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n + 0, ig = (a, b, n = 2) => assert.strictEqual(r(a, n), b, a + ' != ' + b);
const igs = (l, m, n = 2) => assert.deepStrictEqual(l.map((v) => r(v, n)), m);
const idx = (k, d) => { const i = E.AJ[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const [O, H, L, C] = [1, 2, 3, 4], p = (k, d) => E.B3[k][idx(k, d)], rsi = (k, d, n = 14) => E.rsiDe(k, n)[idx(k, d)];
const entre = (k, a, b) => E.AJ[k].map((x, i) => [x, i]).filter(([x]) => x[0] >= a && x[0] <= b);

/* capítulo 1 */
{ const F = E.faixas(), T = F.total;
  igs([T.alta.n, T.baixa.n, T.resto.n], [1577, 1151, 1010], 0); assert.strictEqual(1577 + 1151 + 1010, 3738);
  igs([T.alta.p10, T.alta.med, T.alta.p90, T.baixa.p10, T.baixa.med, T.baixa.p90, T.resto.p10, T.resto.med, T.resto.p90], [44.2, 59.3, 75.2, 33.1, 44.3, 56.9, 32.5, 50.3, 67], 1);
  const cont = (l) => [l.filter((x) => x < 30).length, l.filter((x) => x < 40).length, l.filter((x) => x > 60).length, l.filter((x) => x > 70).length];
  assert.deepStrictEqual([cont(F.bruto.alta), cont(F.bruto.baixa), cont(F.bruto.resto)], [[0, 70, 756, 308], [55, 375, 55, 3], [64, 283, 249, 64]]);
  for (const [k, n, p10, ac] of [['PETR4', 160, 43.5, 31.9], ['VALE3', 173, 45.2, 29.5], ['ITUB4', 323, 41.7, 16.1], ['GGBR4', 305, 47.3, 13.1], ['WEGE3', 288, 45.6, 15.6], ['BOVA11', 328, 44.2, 21]]) { const x = F.por[k].alta; igs([x.n, x.p10, x.ac70], [n, p10, ac], 1); }
  const trecho = (k, a, b) => { const l = entre(k, a, b), v = l.map(([, i]) => E.rsiDe(k)[i]); return [l.length, v.filter((x) => x < 40).length, v.filter((x) => x > 60).length, r(Math.min(...v), 1), r(Math.max(...v), 1)]; };
  assert.deepStrictEqual(trecho('PETR4', '20260121', '20260601'), [89, 7, 56, 32.1, 86.2]); assert.deepStrictEqual(trecho('VALE3', '20260910', '20261218'), [69, 50, 0, 18.9, 55]);
  for (const [k, d, g] of [['PETR4', '20260121', 'alta'], ['PETR4', '20260601', 'alta'], ['VALE3', '20260910', 'baixa'], ['VALE3', '20261218', 'baixa'], ['VALE3', '20260320', 'alta']]) assert.strictEqual(E.regime(E.fech(k), idx(k, d)), g, k + d);
  igs([p('PETR4', '20260121')[C], p('PETR4', '20260601')[C], p('VALE3', '20260910')[C], p('VALE3', '20261218')[C], p('VALE3', '20261022')[C], p('VALE3', '20260320')[C]], [33.43, 42.37, 78.23, 55.02, 61.49, 75.55]);
  ig(rsi('PETR4', '20260130'), 86.2, 1); ig(rsi('VALE3', '20260320'), 31.5, 1); ig(rsi('VALE3', '20261022'), 18.9, 1); assert.ok(61.49 - 55.02 > 6 && p('VALE3', '20260417')[C] > 89);
  const q = E.recuo(10), e = E.resumo(q.ev), b = E.resumo(q.base); igs([e.n, e.ganhos, e.media, b.media, 100 * b.ganhos / b.n], [54, 26, -0.4, 0.43, 52.75]);
  ig(70 / 1577 * 100, 4.4, 1); ig(375 / 1151 * 100, 32.6, 1); ig(32.6 / 4.4, 7.4, 1); ig((55 + 58) / 2, 56.5); ig(3 / 1151 * 100, 0.26); ig(0.43 + 0.4, 0.83); }

/* capítulo 2 */
{ const P = E.periodos([3, 5, 9, 14, 21, 28]);
  igs(P.map((x) => x.pct), [56.5, 41.8, 24.2, 13.2, 6.5, 4.1], 1); igs(P.map((x) => x.porAno), [45.7, 30.1, 17.4, 8.2, 4.1, 2.7], 1);
  igs(P.map((x) => x.p05), [9.8, 18.5, 26.8, 32, 36, 38.3], 1); igs(P.map((x) => x.p95), [93.4, 86.5, 79.5, 74.6, 71.2, 69.1], 1);
  const pico = (n) => Math.max(...entre('PETR4', '20260105', '20260227').map(([, i]) => E.rsiDe('PETR4', n)[i])); igs([pico(5), pico(14), pico(28)], [98.4, 86.2, 74.7], 1);
  for (const [n, niv, q, g, m] of [[5, 30, 129, 63, -0.01], [5, 20, 71, 37, 0.57], [14, 30, 25, 15, 1.31]]) { const x = E.resumo(E.eventos((k, i) => E.rsiDe(k, n)[i] < niv && E.rsiDe(k, n)[i - 1] >= niv).ev); igs([x.n, x.ganhos, x.media], [q, g, m]); }
  const c = E.ciclos(8), v = (x) => [x.n, x.min, x.med, x.max]; assert.deepStrictEqual([v(c.alta), v(c.queda), v(c.entre)], [[54, 4, 28, 318], [52, 4, 29.5, 114], [48, 23, 64.5, 405]]); igs([c.alta.media, c.queda.media], [43.7, 36.8], 1); assert.ok(c.por.VALE3.includes(29) && c.por.VALE3.includes(188)); assert.strictEqual(E.ciclos(5).entre.med, 34);
  ig(3738 * 0.132, 493.4, 1); assert.strictEqual(34 + 66 + 102 + 82 + 36, 320); ig(5 / 30, 0.167, 3); ig(5 / 6, 0.833, 3); }

/* capítulo 3 */
{ for (const [h, esp] of [[5, [0.47, -0.89, 0.28, -0.06, 0.2]], [10, [0.06, -1.87, -0.29, 0.78, 0.43]], [20, [-0.21, -0.17, 1.36, 1.68, 0.88]]]) { const q = E.medeSinais(h), l = [q.divAlta, q.divBaixa, q.revAlta, q.revBaixa, q.base]; igs(l.map((x) => x.media), esp); if (h === 10) assert.deepStrictEqual(l.map((x) => [x.n, x.ganhos]), [[21, 10], [25, 10], [25, 14], [20, 10], [3678, 1940]]); }
  const ret = (k, b) => { const i = idx(k, b) + 5, c = E.fech(k); return 100 * (c[i + 10] / c[i] - 1); };
  igs([p('PETR4', '20250311')[L], p('PETR4', '20250505')[L], rsi('PETR4', '20250311'), rsi('PETR4', '20250505'), ret('PETR4', '20250505')], [33.91, 29.66, 27.49, 30.35, -1.11]);
  igs([p('ITUB4', '20260129')[H], p('ITUB4', '20260211')[H]], [47.05, 49.67]); igs([rsi('ITUB4', '20260129'), rsi('ITUB4', '20260211'), ret('ITUB4', '20260211')], [81.1, 78.1, -12.8], 1);
  const par = E.sinais().divBaixa.find((e) => e.k === 'ITUB4' && E.AJ.ITUB4[e.b][0] === '20250527'); assert.strictEqual(E.AJ.ITUB4[par.a][0], '20250519'); igs([E.AJ.ITUB4[par.a][H], E.AJ.ITUB4[par.b][H], ret('ITUB4', '20250527')], [37.47, 37.5, 0.05]); igs([E.rsiDe('ITUB4')[par.a], E.rsiDe('ITUB4')[par.b]], [78.3, 69.6], 1);
  ig(p('PETR4', '20250609')[L], 28.86);
  ig(25 * 0.53, 13.25); ig(19.4 / 20 - 1, -0.03); }

/* capítulo 4 */
{ const c = E.fech('PETR4'), [g, l] = E.wilder(c).at(-1);
  assert.strictEqual(E.AJ.PETR4.at(-1)[0], '20261218'); ig(c.at(-1), 40.69); igs([g, l], [0.3036, 0.4343], 4); ig(E.rsiDe('PETR4').at(-1), 41.1, 1);
  igs([30, 50, 70].map((v) => E.precoParaRsi(c, v)), [37.13, 42.39, 49.92]); ig(40.69 - 37.13, 3.56); assert.ok(49.92 / 40.69 - 1 > 0.22);
  for (const v of [30, 50, 70]) ig(E.L.rsi([...c, E.precoParaRsi(c, v)]).at(-1), v, 6);
  const alvo = (k, d) => E.alvos(20).lista.find((e) => e.k === k && E.AJ[k][e.b][0] === d), b = alvo('BOVA11', '20251010');
  assert.deepStrictEqual([E.AJ.BOVA11[b.a][0], E.AJ.BOVA11[b.y][0], b.d, b.hit], ['20250821', '20250919', '20251017', true]); igs([p('BOVA11', '20250821')[C], p('BOVA11', '20251010')[C], p('BOVA11', '20250919')[C], b.alvo, b.ent], [131.63, 137.81, 142.79, 148.97, 140.4]);
  const v = alvo('VALE3', '20260219'); assert.deepStrictEqual([E.AJ.VALE3[v.a][0], E.AJ.VALE3[v.y][0], v.hit], ['20251212', '20260123', false]); igs([p('VALE3', '20251212')[C], p('VALE3', '20260219')[C], p('VALE3', '20260123')[C], v.alvo, v.ent], [68.61, 84.09, 85.02, 100.5, 89.21]);
  const a2 = E.alvos(20), a4 = E.alvos(40); igs([a2.n, a2.hit, a2.base, a4.n, a4.hit, a4.base], [22, 7, 37, 22, 9, 52], 0); ig(7 / 22 * 100, 32, 0); ig(9 / 22 * 100, 41, 0);
  const q = E.confluencia(); assert.deepStrictEqual([q.zona, q.solo, q.sorteado], [{ n: 80, seg: 32 }, { n: 206, seg: 92 }, { n: 1666, seg: 805 }]); igs([32 / 80, 92 / 206, 805 / 1666].map((x) => 100 * x), [40, 45, 48], 0);
  for (const [a, b2] of [[[8, 0.02], [41, 44]], [[5, 0.01], [44, 47]]]) { const x = E.confluencia(...a); igs([100 * x.zona.seg / x.zona.n, 100 * x.solo.seg / x.solo.n], b2, 0); }
  ig((50.58 / 50 - 1) * 100, 1.2, 1); ig(58 - 0.618 * 12, 50.58); ig(33 + 0.618 * 6, 36.71); ig(33 + 1.618 * 6, 42.71); ig(13 * (0.2 / (40 / 60) - 0.2), 1.3); ig(1.3 / 30 * 100, 4.3, 1); ig(24 + 1.5, 25.5); ig((25.5 - 22.3) / 1.6, 2); ig(22 * 0.37, 8.1, 1); ig(45 - 2, 43); }

/* capítulo 5 */
{ const T = E.tabelaRegras(), l = Object.values(T); igs(l.map((x) => x.comprado), [55, 11, 56, 100], 0); igs(l.map((x) => x.bruto), [8.3, 4.1, 1.5, 7.1], 1); igs(l.map((x) => x.limpo), [4.1, 3.4, -3, 0], 1);
  igs(Object.values(E.medias()), [3.8, -4.1, 11.9, 12.4, 5.9, 12.4], 1);
  const ret = [2, -1, 3, 0, 1], pos = [1, 1, 1, 0, 0], m = E.media(ret); assert.strictEqual(m, 1); assert.strictEqual(E.soma(ret.map((x, i) => x * pos[i])), 4); assert.strictEqual(E.soma(ret.map((x, i) => (x - m) * pos[i])), 1);
  ig(250 * 0.8 * 0.05, 10); ig(3.37 / 0.111, 30.4, 1); }

/* capítulo 6 */
{ const a = E.aleatorios(); assert.deepStrictEqual([a.comTend, a.rsi70, a.comDiv, a.div, a.alta], [477, 874, 742, 1506, 741]); ig(741 / 1506 * 100, 49, 0); ig(10 / 21 * 100, 48, 0); ig(0.5 ** 5, 0.031, 3);
  let q = 0; const comb = (n, k) => (k ? comb(n - 1, k - 1) * n / k : 1); for (let k = 15; k <= 20; k++) q += comb(20, k) / 2 ** 20; ig(q, 0.02, 2); }

/* capítulo 7 */
{ const q = E.recuo(10), t = E.teste(q.ev, E.resumo(q.base).media); igs([t.media, t.desvio, t.ep, t.t, t.p], [-0.4, 5.58, 0.76, -1.09, 0.27]); ig(2 * (1 - E.phi(1.09)), 0.28); igs(t.ic, [-1.89, 1.09]);
  for (const [k, d, v] of [['ITUB4', '20260113', 15.7], ['WEGE3', '20260108', 7.7], ['VALE3', '20260514', 1.32], ['GGBR4', '20260616', -10.78], ['PETR4', '20261026', -16.57]]) { const e = q.ev.find((x) => x.k === k && x.d === d); ig(e.ret, v); }
  const l = [15.7, 7.7, 1.32, -10.78, -16.57]; ig(E.soma(l), -2.63); ig(E.media(l), -0.53); ig(E.desvio(l), 13.2, 1); ig(E.soma(l.map((x) => (x - E.media(l)) ** 2)), 696.9, 1);
  for (const [t0, v] of [[1, 0.32], [1.65, 0.1], [1.96, 0.05], [2.58, 0.01]]) ig(2 * (1 - E.phi(t0)), v);
  ig((1.96 * 5.58) ** 2, 120, 0); ig((1.96 * 5.58 / 0.5) ** 2, 478, 0); ig(Math.sqrt(0.53 * 0.47 / 54), 0.068, 3); ig(Math.sqrt(0.53 * 0.47 / 30), 0.09, 2); ig(6 / 9, 0.67); ig(1.96 * 0.8, 1.57); ig((1.96 * 4.8 / 0.8) ** 2, 138.3, 1); }

/* capítulo 8 */
{ igs(E.campeas().map((x) => x.media), [0.04, 1.59, 2.57, 3.31]); igs(E.campeas().map((x) => x.p95), [1.67, 2.66, 3.37, 3.97]); igs(E.campeas([10, 100], 96).map((x) => x.media), [0.79, 1.28]);
  const U = E.universo(), por = (q) => [...U].sort((a, b) => b[q].limpo - a[q].limpo), de = (n, ent, sai) => U.find((u) => u.n === n && u.ent === ent && u.sai === sai);
  assert.strictEqual(U.length, 432); assert.strictEqual(E.AJ.PETR4[E.corte()][0], '20250918');
  assert.deepStrictEqual(['tudo', 'a', 'b'].map((q) => U.filter((u) => u[q].limpo > 0).length), [208, 386, 149]); assert.strictEqual(U.filter((u) => u.tudo.bruto > 0).length, 268);
  igs(['tudo', 'a', 'b'].map((q) => E.mediana(U.map((u) => u[q].limpo))), [0, 5.41, -2.09]);
  assert.strictEqual(por('tudo')[0], de(18, 30, 75)); ig(de(18, 30, 75).tudo.limpo, 5.62); ig(de(18, 30, 75).tudo.comprado, 39, 0);
  assert.strictEqual(por('a')[0], de(14, 45, 60)); assert.strictEqual(por('b')[0], de(30, 40, 70)); assert.strictEqual(por('b').indexOf(de(14, 45, 60)) + 1, 254); assert.strictEqual(por('a').indexOf(de(30, 40, 70)) + 1, 422);
  igs([de(14, 45, 60).a.limpo, de(14, 45, 60).b.limpo, de(30, 40, 70).a.limpo, de(30, 40, 70).b.limpo, de(18, 30, 75).a.limpo, de(18, 30, 75).b.limpo], [12.53, -7.74, -1.09, 12.13, 1.64, 11.01]);
  const xs = U.map((u) => u.a.limpo), ys = U.map((u) => u.b.limpo), mx = E.media(xs), my = E.media(ys); ig(E.soma(xs.map((x, i) => (x - mx) * (ys[i] - my))) / Math.sqrt(E.soma(xs.map((x) => (x - mx) ** 2)) * E.soma(ys.map((y) => (y - my) ** 2))), -0.44);
  const lote = (N) => { const rnd = E.sorteio(3), v = []; for (let t = 0; t < 500; t++) { let m = -1e9; for (let i = 0; i < N; i++) m = Math.max(m, U[Math.floor(rnd() * U.length)].a.limpo); v.push(m); } return E.media(v); };
  igs([1, 6, 36, 432].map(lote), [4.8, 8.8, 10.7, 12.3], 1);
  const viz = U.filter((u) => [14, 18, 21].includes(u.n) && [25, 30, 35].includes(u.ent) && u.sai === 75 && !(u.n === 18 && u.ent === 30)).map((u) => u.tudo.limpo); igs([Math.min(...viz), Math.max(...viz)], [1.2, 5.5], 1);
  ig((1 - 0.975 ** 10) * 100, 22, 0); ig((1 - 0.975 ** 100) * 100, 92, 0); ig(12.53 + 7.74, 20.27); ig(2.57 / 1.28, 2, 1); assert.strictEqual(8 * 5 * 4, 160); }

/* capítulo 9 */
{ const d = [2, -1, 1, -2], pares = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) pares.push(d[i] + d[j]); assert.deepStrictEqual(pares, [1, 3, 0, 0, -3, -1]);
  igs([[4, 4, -2, 5, 1], [-3, -2, -3, 1, 4], [5, -2, 5, -3, 1], [4, -2, 1, -3, 5]].map(E.media), [2.4, -0.6, 1.2, 1]);
  const U = E.universo(), R = E.realidade(U), best = U[R.best]; assert.deepStrictEqual([best.n, best.ent, best.sai, R.n], [18, 30, 75, 622]);
  igs([R.obs, R.pUma, R.pTodas], [5.62, 0.14, 0.64]); igs([R.q95um, R.q95max, R.maxMed], [8.8, 19.5, 8.7], 1);
  for (const [f, v, pv] of [[E.posRsi(best), 5.62, 0.07], [E.REGRAS['RSI abaixo de 30 até passar de 50'], 3.37, 0.1], [E.REGRAS['RSI acima de 50'], 4.08, 0.18]]) { const x = E.permuta(f); igs([x.obs, x.p], [v, pv]); }
  const b = E.bootstrap(E.recuo(10).ev.map((e) => e.ret)); igs([b.lo, b.hi], [-1.9, 1.08]); ig(b.neg * 100, 70, 0); ig(134 / 2000, 0.067, 3); ig(Math.sqrt(0.05 * 0.95 / 1000) * 100, 0.7, 1); ig(Math.sqrt(0.05 * 0.95 / 10000) * 100, 0.2, 1); }

/* capítulo 10 */
{ for (const [n, niv, q, m] of [[14, 45, 36, -0.1], [14, 50, 54, -0.4], [14, 55, 58, -1.04], [9, 50, 64, -0.34], [21, 50, 38, -0.73]]) { const x = E.resumo(E.recuo(10, niv, n).ev); igs([x.n, x.media], [q, m]); }
  const q = E.recuo(10), m = E.corte(), mt = (l, f) => E.resumo(l.filter(f));
  const a = mt(q.ev, (e) => e.i < m), b = mt(q.ev, (e) => e.i >= m); igs([a.n, a.media, b.n, b.media, mt(q.base, (e) => e.i < m).media, mt(q.base, (e) => e.i >= m).media], [19, 0.15, 35, -0.7, 0.09, 0.78]);
  for (const [k, n, v] of [['PETR4', 6, -4.71], ['VALE3', 4, -1.83], ['ITUB4', 12, 1.35], ['GGBR4', 13, -0.77], ['WEGE3', 9, 0.02], ['BOVA11', 10, 0.77]]) { const x = mt(q.ev, (e) => e.k === k); igs([x.n, x.media], [n, v]); }
  const pos = E.REGRAS['RSI abaixo de 30 até passar de 50']; let ops = 0, dias = 0; for (const k of E.NOMES) { const s = pos(k); for (let i = E.INICIO; i < s.length - 1; i++) { dias++; if (s[i] && (i === E.INICIO || !s[i - 1])) ops++; } } assert.deepStrictEqual([ops, dias], [24, 3732]);
  igs([E.mede(pos, E.INICIO, m).limpo, E.mede(pos, m).limpo], [5.67, 1.62]);
  const viz = [[14, 25, 50], [14, 35, 50], [9, 30, 50], [21, 30, 50], [14, 30, 60], [14, 30, 45]].map(([n, ent, sai]) => E.mede(E.posRsi({ n, ent, sai })).limpo); igs(viz, [3.93, 4.49, 2.27, 0.58, 2.12, 2.07]);
  ig(24 * 0.1 / 3732 * 250, 0.16); ig(3.37 - 0.16, 3.21); ig(-0.4 - 0.1, -0.5);
  for (const [k, d, c, s] of [['PETR4', '20261026', 53.88, 49.8], ['PETR4', '20261110', 44.95, null], ['GGBR4', '20260616', 23.29, 49.5]]) { ig(p(k, d)[C], c); if (s) ig(rsi(k, d), s, 1); }
  assert.strictEqual(idx('PETR4', '20261110') - idx('PETR4', '20261026'), 10); ig(20 / 21 * 100, 95, 0); }

/* forma */
const L1 = require(path.join(DIR, '../../src/studies/curso-leitor-v1686.js'));
assert.deepStrictEqual(Object.keys(TXT).sort().map((k) => /^# (\S+) \|/.exec(TXT[k])[1]), L1.CURSOS.evidencia.caps);
for (const [n, t] of Object.entries(TXT)) { const w = t.trim().split(/\s+/).length; assert.ok(w >= 2150 && w <= 2600, n + ' palavras ' + w); assert.ok((t.match(/^### /gm) || []).length >= 3 && (t.match(/^\? /gm) || []).length >= 6 && (t.match(/^!graf /gm) || []).length >= 2, n); assert.ok(!/`|—/.test(t), n + ' marcação'); const sec = [...t.matchAll(/^## (.+)$/gm)].map((x) => x[1]); assert.deepStrictEqual(sec.slice(-5), ['Exemplos resolvidos', 'Erros comuns', 'Exercícios', 'Resumo', 'Fontes'], n); }
console.log('Indicadores e evidência: contas conferidas.');
