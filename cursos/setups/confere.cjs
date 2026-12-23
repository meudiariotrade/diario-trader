'use strict';
/* Recalcula as contas, as estatísticas e os preços de casos reais do curso Zonas, setups e rotina. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const M = require('./motor.cjs'), G = require('./graficos.cjs');
const { B3, AJ, amp, zonas, sinais, resumo, placar, saida, mm200, alvoMedia, toqueMedia, gaps, rejeicao, grande, media, soma, O, H, L, C } = M;
const TXT = Object.fromEntries(fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).map((f) => [f.slice(0, 2), fs.readFileSync(path.join(__dirname, f), 'utf8')]));
const tem = (cap, ...t) => t.forEach((x) => assert.ok(TXT[cap].includes(x), cap + ': falta ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n + Math.sign(v) * 1e-7) / 10 ** n, ig = (a, b, n = 2) => assert.ok(Math.abs(a - b) <= 0.5 * 10 ** -n + 1e-9, a + ' != ' + b);
const idx = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const p = (k, d) => B3[k][idx(k, d)];
const ohlc = (k, d, o, h, l, c) => [o, h, l, c].forEach((v, j) => { if (v !== null) ig(p(k, d)[j + 1], v); });
const A = (k, d) => amp(AJ[k], idx(k, d));
const Z = (k, d) => zonas(AJ[k], idx(k, d)).map((z) => [r(z.de), r(z.ate), z.toques]);
const temZona = (k, d, de, ate) => assert.ok(Z(k, d).some((z) => z[0] === de && z[1] === ate), k + ' ' + d + ' ' + JSON.stringify(Z(k, d)));
const primeiro = (k, a, f) => B3[k].find((x) => x[0] >= a && f(x))?.[0];
const q = sinais(), achar = (n, k, d, s) => { const e = q[n].find((x) => x.k === k && x.d === d && x.s === s); assert.ok(e, n + ' ' + k + ' ' + d); return e; };
const pc = (n, f = () => true) => placar(q[n].filter(f));
assert.ok(Object.values(B3).every((v) => v.at(-1)[0] <= '20261218'));

/* capítulo 1 */
ig((50 + 50 + 52 + 54 + 56) / 5, 52.4); ig(56 - 52.4, 3.6); ig(2.4 / 6, 0.4);
ig((0.9 + 1.1 + 0.8 + 1.3 + 0.9) / 5, 1); ig(A('ITUB4', '20260914'), 0.957, 3); ohlc('ITUB4', '20260914', null, 42.58, 41.65, 42.35); ig(42.58 - 41.65, 0.93); ig(0.93 / 0.957, 0.97); ig(1.2 / 0.6, 2); ig(1.2 / 2.4, 0.5);
temZona('ITUB4', '20260914', 41.18, 41.87); temZona('ITUB4', '20260914', 38.33, 38.8);

/* capítulo 2: zonas e placar */
ig(A('GGBR4', '20261006'), 0.797, 3);
assert.deepStrictEqual(Z('GGBR4', '20261006').filter((z) => z[0] > 22), [[22.23, 22.72, 3], [24.04, 24.77, 10], [25.89, 26.44, 4]]);
ig(22.72 - 22.23, 0.49); ig(24.77 - 24.04, 0.73); ig(26.44 - 25.89, 0.55); ig(30.38 - 30.1, 0.28); ig((30.1 + 30.38) / 2, 30.24); ig(25.89 - 24.9, 0.99); ig(24.9 - 23.8, 1.1); ig(0.99 / 1.1, 0.9, 1);
assert.deepStrictEqual([pc('toque').n, pc('toque').pct, pc('deslocada').n, pc('deslocada').pct, pc('comum').n, pc('comum').pct], [476, 50, 423, 52, 7104, 49]);
tem('02', '| Toque em zona da receita | 476 | 50% |', '| Toque em faixa deslocada | 423 | 52% |', '| Qualquer pregão | 7.104 | 49% |');

/* capítulo 3 */
ohlc('ITUB4', '20260909', null, null, null, 41.59); ohlc('ITUB4', '20260910', null, null, null, 42.35); ohlc('ITUB4', '20260921', null, 43.25, null, null); ohlc('ITUB4', '20260923', null, 43.72, null, null); ohlc('ITUB4', '20260928', null, null, 41.53, null);
{ const e = achar('reteste', 'ITUB4', '20260914', 1); assert.strictEqual(e.rompeu, '20260910'); assert.strictEqual(e.fim, 'alvo'); assert.strictEqual(B3.ITUB4[e.j][0], '20260921'); }
ig(41.65 - 0.1 * 0.957, 41.55); ig(42.35 - 41.55, 0.8); ig(42.35 + 0.8, 43.15);
temZona('WEGE3', '20260414', 50.72, 51.65); ohlc('WEGE3', '20260408', null, null, null, 52.77); ohlc('WEGE3', '20260414', null, null, 50.59, 51.9); ohlc('WEGE3', '20260415', null, null, 49.31, null);
{ const e = achar('reteste', 'WEGE3', '20260414', 1); assert.strictEqual(e.fim, 'stop'); ig(50.59 - 0.1 * A('WEGE3', '20260414'), 50.47); ig(51.9 - 50.47, 1.43); }
const fim = q.romp.reduce((a, x) => ((a[x.fim] = (a[x.fim] || 0) + 1), a), {});
assert.deepStrictEqual([q.romp.length, fim.sem, fim.segurou, fim.voltou], [403, 76, 159, 168]); ig(76 / 403 * 100, 19, 0); ig(159 / 403 * 100, 39, 0); ig(168 / 403 * 100, 42, 0); ig((403 - 159) / 403, 0.605, 3);
assert.deepStrictEqual([pc('rompe').n, pc('rompe').pct, pc('reteste').n, pc('reteste').pct], [408, 54, 159, 55]);
assert.deepStrictEqual([pc('reteste', (x) => x.d < '20260101').pct, pc('reteste', (x) => x.d >= '20260101').pct], [56, 54]);
assert.deepStrictEqual([pc('reteste', (x) => x.s < 0).n, pc('reteste', (x) => x.s < 0).pct, pc('reteste', (x) => x.s > 0).n, pc('reteste', (x) => x.s > 0).pct, pc('comum', (x) => x.s > 0).pct, pc('comum', (x) => x.s < 0).pct], [86, 55, 73, 56, 53, 46]);
tem('03', '| Não voltou em 10 pregões | 76 | 19% |', '| Voltou e fechou fora (sinal) | 159 | 39% |', '| Voltou e fechou dentro ou além | 168 | 42% |', '| Fechamento da volta | 159 | 55% |');
assert.strictEqual(Math.floor(200 / 0.8), 250); ig(250 * 42.35, 10587.5); ig(42.35 - 40.94, 1.41); assert.strictEqual(Math.floor(200 / 1.41), 141); ig(42.35 + 1.41, 43.76); ig(72.6 - 71, 1.6); ig(71 - 1.6, 69.4);

/* capítulo 4 */
temZona('WEGE3', '20260311', 45.5, 46.64); ig(A('WEGE3', '20260325'), 1.371, 3); ohlc('WEGE3', '20260311', null, null, 46.6, null); ohlc('WEGE3', '20260319', null, null, 44.95, 46.59); ohlc('WEGE3', '20260325', null, null, null, 48.18); ohlc('WEGE3', '20260401', null, 51.65, null, null);
{ const e = achar('duplo', 'WEGE3', '20260325', 1); assert.strictEqual(e.primeiro, '20260311'); assert.strictEqual(e.fim, 'alvo'); assert.strictEqual(B3.WEGE3[e.j][0], '20260401'); }
ig(44.95 - 0.1 * 1.371, 44.81); ig(48.18 - 44.81, 3.37); ig(3.37 / 1.371, 2.5, 1); ig(48.18 + 3.37, 51.55);
temZona('BOVA11', '20260716', 170.3, 171.72); ohlc('BOVA11', '20260722', null, null, null, 174.7); ohlc('BOVA11', '20260805', null, null, null, 174.7);
{ const e = achar('duplo', 'BOVA11', '20260722', 1); assert.strictEqual(e.fim, 'prazo'); ig(e.res, 0); ig(174.7 - 169.05, 5.65); ig(174.7 + 5.65, 180.35); }
ohlc('GGBR4', '20260708', null, 22.15, 21.42, 22.14); ohlc('GGBR4', '20260707', null, 22.05, null, null); ig(A('GGBR4', '20260708'), 0.56, 3); ig(0.73 / 0.56, 1.3); assert.ok(grande(AJ.GGBR4, idx('GGBR4', '20260708'), 1));
{ const e = achar('grandeZona', 'GGBR4', '20260708', 1); assert.strictEqual(B3.GGBR4[e.j][0], '20260710'); assert.strictEqual(e.fim, 'alvo'); ig(22.14 - 21.36, 0.78); ig(22.14 + 0.78, 22.92); }
ohlc('BOVA11', '20241122', null, 126.02, 123.93, 126.02); ig((126.02 - 123.93) / A('BOVA11', '20241122'), 1.8, 1); assert.strictEqual(achar('grandeZona', 'BOVA11', '20241122', 1).fim, 'stop'); ohlc('BOVA11', '20241128', null, null, 121.12, null); ohlc('BOVA11', '20241127', null, null, 123.52, null);
assert.deepStrictEqual([pc('duplo').n, pc('duplo').favor, pc('duplo').pct, pc('grandeZona').n, pc('grandeZona').pct, pc('grandeFora').n, pc('grandeFora').pct], [59, 33, 56, 184, 49, 167, 47]);
assert.deepStrictEqual([pc('grandeZona', (x) => x.s > 0).pct, pc('grandeZona', (x) => x.s < 0).pct], [54, 44]);
tem('04', '| Duplo toque confirmado | 59 | 56% |', '| Candle grande na zona | 184 | 49% |', '| Candle grande fora de zona | 167 | 47% |');
const margem = (p1, n) => 2 * Math.sqrt((p1 * (1 - p1)) / n);
ig(margem(0.56, 59), 0.13); assert.strictEqual(Math.floor(300 / 3.37), 89); ig(1.37 * 0.1, 0.14); ig((22.14 - 21.42) / 0.73 * 100, 99, 0);

/* capítulo 5 */
temZona('BOVA11', '20260805', 173.84, 175.47); ohlc('BOVA11', '20260805', 175.53, 177.21, 174.59, 174.7); ig(A('BOVA11', '20260805'), 2.036, 3); ig(2.62 / 2.036, 1.29); ig(1.68 / 2.62 * 100, 64, 0); ig((174.7 - 174.59) / 2.62 * 100, 4, 0); assert.ok(rejeicao(AJ.BOVA11, idx('BOVA11', '20260805'), -1));
ig(177.21 + 0.2036, 177.41); ig(177.41 - 174.7, 2.71); ig(174.7 - 2.71, 171.99); ohlc('BOVA11', '20260807', null, null, 169.15, null); { const e = achar('pavioZona', 'BOVA11', '20260805', -1); assert.strictEqual(e.fim, 'alvo'); assert.strictEqual(B3.BOVA11[e.j][0], '20260807'); }
temZona('GGBR4', '20241220', 18.56, 18.95); ohlc('GGBR4', '20241220', 19.31, 19.4, 18.89, 19.25); ig(A('GGBR4', '20241220'), 0.489, 3); assert.ok(rejeicao(AJ.GGBR4, idx('GGBR4', '20241220'), 1)); ig(0.36 / 0.51 * 100, 71, 0); ig(18.89 - 0.0489, 18.84); ig(19.25 - 18.84, 0.41); assert.strictEqual(achar('pavioZona', 'GGBR4', '20241220', 1).fim, 'stop'); ohlc('GGBR4', '20241223', null, null, 18.72, null); ohlc('GGBR4', '20250109', null, null, null, 17.1);
assert.deepStrictEqual([pc('pavioZona').n, pc('pavioZona').pct, pc('pavioFora').n, pc('pavioFora').pct], [71, 46, 111, 55]);
assert.deepStrictEqual(['pavioZona', 'pavioFora'].flatMap((n) => [pc(n, (x) => x.d < '20260101').pct, pc(n, (x) => x.d >= '20260101').pct]), [46, 48, 51, 60]);
ig(margem(0.46, 71), 0.12); ig(margem(0.55, 111), 0.09); assert.ok(q.pavioZona.length + q.pavioFora.length < 200);
tem('05', '| Pavio dentro de zona | 71 | 46% |', '| Pavio fora de zona | 111 | 55% |');
assert.strictEqual(Math.floor(300 / 2.71), 110); ig(0.3 / 0.6, 0.5); ig((130340 - 130000) / 400 * 100, 85, 0); ig((130340 - 129995) * 0.2, 69, 0);

/* capítulo 6 */
ohlc('BOVA11', '20261002', null, null, null, 190); ohlc('BOVA11', '20261005', 203.61, null, 202.5, null); ohlc('BOVA11', '20261023', null, null, null, 201.69); ohlc('BOVA11', '20261026', 169, 176.6, null, null);
ig((203.61 / 190 - 1) * 100, 7.2, 1); ig((1 - 169 / 201.69) * 100, 16.2, 1); ig(A('BOVA11', '20261005'), 2.83); ig(203.61 - 190, 13.61); ig(13.61 / 2.83, 4.8, 1);
{ const g = gaps(); assert.deepStrictEqual(g.map((x) => x.n), [2245, 1485, 347]); assert.deepStrictEqual(g.map((x) => x.fecha), [1873, 756, 70]); assert.deepStrictEqual(g.map((x) => Math.round(100 * x.fecha / x.n)), [83, 51, 20]); assert.deepStrictEqual(g.map((x) => Math.round(100 * x.segue / x.n)), [49, 47, 46]); }
tem('06', '| Menos de 0,25 | 2.245 | 83% |', '| De 0,25 a 0,75 | 1.485 | 51% |', '| 0,75 ou mais | 347 | 20% |');
ig((130655 - 130195) * 0.2, 92); ig(200 / 92, 2.17); ig((130200 + 130650) / 2, 130425, 0); ig((130655 - 130425) * 0.2, 46); assert.strictEqual(Math.floor(200 / 46), 4); ig((5428.5 - 5420) * 10, 85); ig((130720 - 130195), 525, 0); ig(525 * 0.2 * 2, 210); ig(460 * 0.2 * 2, 184); ig(200 / 1600, 0.125, 3);

/* capítulo 7 */
ohlc('BOVA11', '20261218', null, null, null, 162.3); ig(mm200(AJ.BOVA11, idx('BOVA11', '20261218')), 176.26);
assert.ok(B3.BOVA11[199][0] >= '20241001' && B3.BOVA11[199][0] <= '20241031');
ohlc('VALE3', '20251230', null, null, null, 71.96); ig(mm200(AJ.VALE3, idx('VALE3', '20251230')), 57.98); ig((71.96 - 57.98) / A('VALE3', '20251230'), 10.5, 1); ig(A('VALE3', '20251230'), 1.33); assert.ok(Math.max(...B3.VALE3.filter((x) => x[0] > '20251230' && x[0] < '20260301').map((x) => x[H])) > 89);
ig((p('PETR4', '20251230')[C] - mm200(AJ.PETR4, idx('PETR4', '20251230'))) / A('PETR4', '20251230'), -1.7, 1);
const lado = (e) => { const m = mm200(AJ[e.k], e.i); return m === null ? null : (AJ[e.k][e.i][C] > m) === (e.s > 0); };
const par = (n, s) => [true, false].map((v) => pc(n, (x) => lado(x) === v && (!s || x.s === s)));
assert.deepStrictEqual(par('comum').map((x) => x.pct), [51, 48]); assert.deepStrictEqual(par('comum', 1).map((x) => x.pct), [54, 52]); assert.deepStrictEqual(par('comum', -1).map((x) => x.pct), [46, 45]);
assert.deepStrictEqual(par('reteste').flatMap((x) => [x.pct, x.n]), [56, 80, 55, 67]); assert.deepStrictEqual(par('toque').flatMap((x) => [x.pct, x.n]), [48, 211, 50, 212]); assert.deepStrictEqual(par('pavioZona').flatMap((x) => [x.pct, x.n]), [47, 32, 37, 30]);
tem('07', '| Volta à zona | 56% em 80 | 55% em 67 |', '| Toque em zona | 48% em 211 | 50% em 212 |', '| Pavio na zona | 47% em 32 | 37% em 30 |');
for (const [a, b, prazo, n, na, esp] of [[1, 3, 10, 800, 40, 40], [1, 3, 20, 800, 55, 56], [3, 6, 20, 902, 22, 28]]) { const x = alvoMedia(a, b, prazo); assert.deepStrictEqual([x.n, Math.round(100 * x.na / x.n), Math.round(100 * x.esp / x.n)], [n, na, esp]); }
tem('07', '| 1 a 3 amplitudes, 10 pregões | 800 | 40% | 40% |', '| 1 a 3 amplitudes, 20 pregões | 800 | 55% | 56% |', '| 3 a 6 amplitudes, 20 pregões | 902 | 22% | 28% |');
{ const t = placar(toqueMedia()); assert.deepStrictEqual([t.n, t.pct], [66, 38]); ig(margem(0.38, 66), 0.12); }
ig(100 + (110 - 90) / 200, 100.1); ig(3 / 1.2, 2.5);

/* capítulo 8 */
const S = { um: { alvo: 1 }, dois: { alvo: 2 }, tres: { alvo: 3 }, zona: { zona: true }, parcial: { alvo: 2, parcial: true }, movel: { movel: true }, prazo: {} };
const itub = achar('reteste', 'ITUB4', '20260914', 1);
assert.deepStrictEqual(Object.values(S).filter((_, j) => j !== 2).map((o) => r(saida(itub, o))), [1, 2, 0.82, 1.5, -0.24, 5.2]);
ig(Math.min(41.18, 41.65) - 0.25 * 0.957, 40.94); ig(42.35 + 2 * 1.41, 45.17); ohlc('ITUB4', '20260930', null, 44.67, null, null); ohlc('ITUB4', '20261002', null, 45.27, null, null); temZona('ITUB4', '20260914', 43.5, 44.28); ig((42.01 - 42.35) / 1.41, -0.24);
assert.strictEqual(primeiro('ITUB4', '20260915', (x) => x[H] >= 45.17), '20261002'); ig(Math.min(...['20260915', '20260916', '20260917'].map((d) => p('ITUB4', d)[L])), 42.01); ohlc('ITUB4', '20260918', null, null, 41.98, null);
const tab = (n) => Object.fromEntries(Object.entries(S).map(([k, o]) => { const l = q[n].map((e) => saida(e, o)); return [k, [l.filter((x) => x > 0).length, Math.round(100 * l.filter((x) => x > 0).length / l.length), r(media(l)), l]]; }));
const rt = tab('reteste'), tq = tab('toque'), sem = (t, ks) => ks.map((k) => t[k].slice(0, 3));
assert.deepStrictEqual(sem(rt, Object.keys(S)), [[83, 52, 0.02], [62, 39, 0.07], [53, 33, 0.11], [89, 56, 0.05], [82, 52, 0.05], [59, 37, 0.19], [49, 31, 0.12]]);
assert.deepStrictEqual(sem(tq, ['um', 'dois', 'zona', 'parcial', 'movel']), [[228, 48, -0.11], [161, 34, -0.1], [195, 41, -0.08], [224, 47, -0.1], [127, 27, 0.04]]);
ig(-media(tq.um[3].filter((x) => x <= 0)), 1.13);
tem('08', '| Alvo de 1 vez | 83 (52%) | 0,02 |', '| Stop móvel | 59 (37%) | 0,19 |', '| Só o prazo | 49 (31%) | 0,12 |', '| Alvo de 1 vez | 228 (48%) | −0,11 |', '| Stop móvel | 127 (27%) | 0,04 |');
ig(200 * 0.19, 38, 0); ig((4 * 2 - 6) / 10, 0.2); ig((4 * 1.5 + 2 * 0.5 - 4) / 10, 0.3); ig(5 * 2 - 5, 5, 0); ig(5 * 1.5 + 0.5 - 4, 4, 0); ig(100 * 1.41 + 100 * 2.82, 423); ig((9 * 2 - 11) / 20, 0.35);

/* capítulo 9 */
ig(margem(0.5, 30), 0.18); ig(margem(0.5, 100), 0.1); ig(margem(0.5, 400), 0.05); ig(margem(0.5, 1600), 0.025, 3);
const regras = []; for (let d = 1; d <= 28; d++) for (const s of [1, -1]) { const f = (x) => x.s === s && +x.d.slice(6) === d; regras.push({ d, s, a: pc('comum', (x) => f(x) && x.d < '20260101'), b: pc('comum', (x) => f(x) && x.d >= '20260101') }); }
regras.sort((x, y) => y.a.favor / y.a.n - x.a.favor / x.a.n); assert.strictEqual(regras.length, 56);
assert.deepStrictEqual(regras.slice(0, 2).map((x) => [x.d, x.s, x.a.favor, x.a.n, x.a.pct, x.b.pct]), [[6, 1, 49, 72, 68, 57], [10, 1, 54, 84, 64, 44]]);
assert.deepStrictEqual([pc('toque', (x) => x.d < '20260101').pct, pc('toque', (x) => x.d >= '20260101').pct], [49, 52]);
ig(margem(0.6, 40), 0.155, 3); ig(0.25 / 0.025 ** 2, 400, 0); ig(100 / 3 / 12, 2.8, 1); ig(56 * 0.05, 2.8); ig(8 * 150, 1200, 0);

/* capítulo 10 */
{ const u = q.reteste.filter((x) => x.k === 'GGBR4').at(-1); assert.deepStrictEqual([u.d, u.rompeu, u.s, u.fim], ['20261112', '20261109', 1, 'stop']); }
temZona('GGBR4', '20261109', 24.04, 24.77); temZona('GGBR4', '20261109', 25.45, 26.28); ig(A('GGBR4', '20261112'), 1.105, 3);
ohlc('GGBR4', '20261106', null, null, null, 24.15); ohlc('GGBR4', '20261109', null, null, null, 25.26); ohlc('GGBR4', '20261112', null, null, 24.69, 24.97); ohlc('GGBR4', '20261113', null, null, 24.53, null);
ig(24.04 - 1.105 / 4, 23.76); ig(24.97 - 23.76, 1.21); ig(25.45 - 24.97, 0.48); ig(0.48 / 1.21, 0.4, 1); ig(24.69 - 0.1105, 24.58); ig(24.97 - 24.58, 0.39); ig(0.48 / 0.39, 1.2, 1);
assert.strictEqual(primeiro('GGBR4', '20261113', (x) => x[H] >= 25.45), '20261118'); assert.strictEqual(primeiro('GGBR4', '20261113', (x) => x[L] < 23.76), '20261214'); ohlc('GGBR4', '20261214', null, null, 23.55, null); assert.ok(Math.max(...B3.GGBR4.filter((x) => x[0] > '20261113' && x[0] <= '20261126').map((x) => x[H])) > 25.8);
assert.strictEqual(Math.floor(150 / 1.21), 123); ig(123 * 0.48, 59, 0); ig(24.97 + 1.21, 26.18); ig(2.5 - 3.5, -1); ig(7 * 150, 1050, 0); ig(1050 / 15000 * 100, 7, 0);

/* gráficos: toda zona desenhada em pregão real existe pela receita em alguma data da janela */
for (const [nome, g] of Object.entries(G)) if (g.b3 && g.z) for (const [de, ate] of g.z) assert.ok(B3[g.b3].some((x, i) => i >= 130 && x[0] >= g.de && x[0] <= g.ate && zonas(AJ[g.b3], i).some((z) => r(z.de) === de && r(z.ate) === ate)), nome + ' zona ' + de);
for (const [nome, v] of [['zona-placar', [50, 52, 49]], ['reteste-placar', [54, 55, 49]], ['reversao-placar', [56, 49, 47, 49]], ['pavio-placar', [46, 55, 49]], ['gap-placar', [83, 51, 20]]]) assert.deepStrictEqual(G[nome].s[0][1], v);
assert.deepStrictEqual(G['saidas-placar'].s[0][1], Object.values(rt).map((x) => x[2]));
console.log('setups: contas, estatísticas e casos conferidos');
