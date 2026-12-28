'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const ID = 'candles-contexto', J = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8')), ROTEIRO = require('../cursos/videoaulas/' + ID + '.cjs');
const FALA = J.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' '), TELA = JSON.stringify(ROTEIRO.blocos);
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a fala não diz: ' + x)), mostra = (...t) => t.forEach((x) => assert.ok(TELA.includes(x), 'a tela não mostra: ' + x));
const { AJ, B3, O, H, L, C, V: VOL, med, amp, corpo, ampMed, volMed, queda, subida } = R;
const r = (v, n = 1) => Math.round(v * 10 ** n + 1e-7) / 10 ** n, igual = (v, x, n = 2) => assert.equal(r(v, n), x), pct = (a, b) => r((100 * a) / b);
const ix = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const p = (k, d) => B3[k][ix(k, d)], mais = (k, d, n) => B3[k][ix(k, d) + n], dia = (k, d, ...v) => assert.deepEqual(p(k, d).slice(1, 1 + v.length), v, k + ' ' + d);
const TODOS = Object.entries(AJ).flatMap(([k, v]) => v.slice(20).map((_, j) => ({ k, v, i: j + 20, x: v[j + 20] })));
const verde = (x) => x[C] > x[O] + 1e-9, verm = (x) => x[C] < x[O] - 1e-9;
/** h pregões depois: casos, % que fechou acima e variação média em %. */
const depois = (l, h) => { const s = l.filter((o) => o.i + h < o.v.length), q = s.map((o) => o.v[o.i + h][C] / o.v[o.i][C] - 1); return [s.length, pct(q.filter((a) => a > 1e-9).length, s.length), r(100 * med(q), 2)]; };

test('30 minutos, 16 blocos, 4 perguntas, fontes, JSON em dia e sem travessão', () => {
  assert.equal(J.blocos.length, 16); const n = J.blocos.map((b) => V.texto(b).length), tot = n.reduce((a, b) => a + b, 0);
  assert.ok(Math.max(...n) <= G.LIMITE, Math.max(...n)); assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(tot <= 27500);
  const q = J.blocos.filter((b) => b.q).map((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((x) => x.c)).size >= 2); assert.ok(J.fontes.length >= 4);
  assert.equal(fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8'), G.montar(ID));
  assert.ok(!(FALA + TELA + JSON.stringify(q)).includes('—'));
  for (const b of ROTEIRO.blocos) for (const [d, t] of b.f) { assert.ok(d.length >= 90 && d.length <= 330, d.length + ' ' + d); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((x) => x.length <= 52), t.i.join('|')); if (t.k === 'bar') for (const x of t.i) assert.ok(x[1] >= 0 && x[2].length <= 11, x.join(' ')); }
});

const m10 = (v, i) => med(v.slice(i - 10, i).map((x) => x[C]));
const vesp = (k, d) => { const v = AJ[k], i = ix(k, d); return [r(v[i - 1][C], 2), r(v[i - 6][C], 2), r(m10(v, i), 2)]; };
const tem = (n, k, d) => assert.ok(R.acha(n).some((o) => o.k === k && o.d === d), n + ' ' + k + ' ' + d);

test('os dois martelos, o stop e a regra da queda', () => {
  tem('martelo', 'VALE3', '20250624'); tem('martelo', 'ITUB4', '20260424');
  assert.deepEqual(vesp('VALE3', '20250624'), [50.55, 52.13, 52.2]); assert.deepEqual(vesp('ITUB4', '20260424'), [44.18, 47.04, 46.06]); diz('50,55', '52,13', '52,20', '44,18', '47,04', '46,06');
  igual((mais('VALE3', '20250624', 10)[C] / p('VALE3', '20250624')[C] - 1) * 100, 8, 0); igual((mais('ITUB4', '20260424', 10)[C] / p('ITUB4', '20260424')[C] - 1) * 100, -9.1, 1); diz('8 por cento acima', '9 por cento abaixo');
  assert.equal(p('VALE3', '20250624')[L], 50.14); assert.equal(mais('VALE3', '20250624', 1)[L], 49.72); assert.ok(mais('ITUB4', '20260424', 1)[L] > 43.88 && mais('ITUB4', '20260424', 2)[L] < 43.88); diz('49,72', 'dois pregões depois');
});

test('martelo e engolfo com e sem queda, e o lugar', () => {
  const m = (n) => { const o = R.mede(R.acha(n), 5); return [o.n, o.pct]; };
  assert.deepEqual([m('martelo'), m('marteloSolto'), m('engolfoAlta'), m('engolfoAltaSolto')], [[32, 31.3], [84, 45.2], [70, 51.4], [161, 48.4]]); assert.equal(R.comum(queda, 5).pct, 50.5);
  diz('45 por cento, em 84 casos', '31 por cento, em 32 casos', '50,5', '51,4 por cento, em 70 casos', '48,4');
  const fundo = (n, k) => (v, i) => Math.min(...v.slice(i - k + 1, i + 1).map((x) => x[L])) <= Math.min(...v.slice(i - 19, i + 1).map((x) => x[L]));
  const lugar = (n, k) => [true, false].map((dentro) => { const o = R.mede(R.acha(n, (v, i) => fundo(n, k)(v, i) === dentro), 5); return [o.n, o.pct]; });
  assert.deepEqual([lugar('martelo', 1), lugar('engolfoAlta', 2)], [[[13, 30.8], [19, 31.6]], [[31, 45.2], [39, 56.4]]]); diz('31 por cento no fundo, em 13 casos, e 32 fora dele, em 19', '45 por cento, contra 56');
  tem('engolfoAlta', 'GGBR4', '20260319'); tem('engolfoAlta', 'WEGE3', '20261126'); tem('martelo', 'GGBR4', '20260304');
  assert.equal(p('GGBR4', '20260319')[C], 17.49); assert.equal(mais('GGBR4', '20260319', 10)[C], 19.81); assert.equal(p('GGBR4', '20260318')[C], 17.39); assert.equal(mais('GGBR4', '20260304', 10)[C], 17.39); assert.ok(1 - 17.39 / 19.86 > 0.12); diz('17,49', '19,81', '17,39', 'mais de 12 por cento', '51,36');
  assert.equal(p('WEGE3', '20261126')[C], 51.36); assert.ok(p('WEGE3', '20261203')[L] < 48.57);
});

test('vácuo: elefante verde contra o topo de 60 pregões', () => {
  const tip = (o) => med(o.v.slice(o.i - 20, o.i).map(corpo));
  const eg = TODOS.filter((o) => verde(o.x) && corpo(o.x) >= 0.7 * amp(o.x) - 1e-9 && corpo(o.x) >= 2 * tip(o) - 1e-9 && o.i >= 60);
  const topo = (o) => Math.max(...o.v.slice(o.i - 60, o.i).map((x) => x[H]));
  const g = [eg.filter((o) => o.x[C] > topo(o)), eg.filter((o) => o.x[C] <= topo(o) && topo(o) / o.x[C] < 1.02), eg.filter((o) => topo(o) / o.x[C] >= 1.02)].map((l) => depois(l, 10).slice(0, 2));
  assert.deepEqual(g, [[51, 54.9], [34, 47.1], [130, 53.8]]); assert.equal(depois(TODOS, 10)[1], 52.9); diz('em 55 por cento', '2 por cento, 47', 'que isso, 54', 'dia comum fez 53', '34 casos', '130 elefantes', '51 acima');
  dia('PETR4', '20250924', 32.16, 32.63, 32.06, 32.62); igual(topo({ v: AJ.PETR4, i: ix('PETR4', '20250924') }), 32.94); assert.equal(mais('PETR4', '20250924', 10)[C], 30.65);
  assert.ok(p('GGBR4', '20250609')[C] > topo({ v: AJ.GGBR4, i: ix('GGBR4', '20250609') })); igual((mais('GGBR4', '20250609', 10)[C] / 17.76 - 1) * 100, -9, 0); diz('32,62', '32,94', '30,65', '17,76', '9 por cento');
});

test('sequências de cor e rompimento pela cor da véspera', () => {
  const seq = (n, f, g) => { const l = TODOS.filter((o) => o.i + 1 < o.v.length && Array.from({ length: n }, (_, j) => o.v[o.i - j]).every(f)); return [l.length, pct(l.filter((o) => g(o.v[o.i + 1])).length, l.length)]; };
  assert.deepEqual([seq(4, verde, verm), seq(5, verde, verm), seq(4, verm, verde), seq(5, verm, verde)], [[276, 53.6], [126, 57.9], [284, 49.3], [142, 50]]);
  const s = TODOS.filter((o) => o.i + 1 < o.v.length); assert.equal(Math.round(pct(s.filter((o) => verm(o.v[o.i + 1])).length, s.length)), 49);
  assert.equal(depois(TODOS.filter((o) => [0, 1, 2, 3, 4].every((j) => verde(o.v[o.i - j]))), 5)[1], 61.9); diz('em 54 por cento', 'em 58', 'é vermelho em 49', 'em 49 por cento. Depois de cinco, em 50', '62 por cento', '276 casos', '126 de cinco', '70 por cento');
  assert.equal(p('GGBR4', '20250725')[C], 17.18); assert.equal(mais('GGBR4', '20250725', 5)[C], 16.05); assert.ok([0, 1, 2, 3, 4].every((j) => verde(mais('GGBR4', '20250725', -j))));
  assert.ok([0, 1, 2, 3, 4].every((j) => verde(mais('BOVA11', '20261002', -j)))); assert.equal(p('BOVA11', '20261002')[C], 190); assert.equal(p('BOVA11', '20261005')[O], 203.61); diz('17,18', '16,05', '203,61');
  const max = (o, i) => Math.max(...o.v.slice(i - 20, i).map((x) => x[H])), rom = TODOS.filter((o) => o.x[C] > max(o, o.i) && o.v[o.i - 1][C] <= max(o, o.i - 1));
  assert.equal(rom.length, 210); const vm = depois(rom.filter((o) => verm(o.v[o.i - 1])), 10), vd = depois(rom.filter((o) => verde(o.v[o.i - 1])), 10); assert.deepEqual([vm, vd], [[66, 43.9, -0.85], [143, 53.1, 0.97]]); diz('Foram 210', 'em 44 por cento das vezes, em 66 casos', 'em 53, em 143 casos', 'menos 0,85', 'mais 0,97');
  for (const [k, d] of [['PETR4', '20260302'], ['VALE3', '20260417']]) assert.ok(rom.some((o) => o.k === k && o.x[0] === d) && verm(mais(k, d, -1)));
  igual((mais('PETR4', '20260302', 10)[C] / p('PETR4', '20260302')[C] - 1) * 100, 10.8, 1); assert.equal(p('VALE3', '20260417')[C], 89.75); assert.equal(mais('VALE3', '20260417', 10)[C], 78.39); diz('quase 11 por cento', '89,75', '78,39');
});

test('gaps: quantos, fecham, dão direção e passam do stop', () => {
  const ga = TODOS.filter((o) => o.x[L] > o.v[o.i - 1][H] + 1e-9), gb = TODOS.filter((o) => o.x[H] < o.v[o.i - 1][L] - 1e-9); assert.deepEqual([ga.length, gb.length], [206, 181]);
  const aa = TODOS.filter((o) => o.x[O] > o.v[o.i - 1][H]), ab = TODOS.filter((o) => o.x[O] < o.v[o.i - 1][L]);
  assert.deepEqual([aa.length, pct(aa.filter((o) => o.x[L] <= o.v[o.i - 1][H]).length, aa.length), ab.length, pct(ab.filter((o) => o.x[H] >= o.v[o.i - 1][L]).length, ab.length)], [620, 66.8, 555, 67.4]);
  const dez = (l, alta) => { const c = l.filter((o) => o.i < o.v.length - 10); return [c.length, c.filter((o) => o.v.slice(o.i + 1, o.i + 11).some((y) => (alta ? y[L] <= o.v[o.i - 1][H] : y[H] >= o.v[o.i - 1][L]))).length]; };
  const a = dez(ga, true), b = dez(gb, false); igual((100 * a[1]) / a[0], 64, 0); igual((100 * b[1]) / b[0], 64, 0);
  diz('206 gaps de alta e 181', 'cerca de 67'.replace('cerca', 'Em cerca'), '72 por cento em ações e 56', '64 por cento fecharam');
  assert.deepEqual([depois(ga, 5)[1], depois(gb, 5)[1], depois(TODOS, 5)[1]], [51, 50.6, 52.3]);
  const c = [ga.filter((o) => subida(o.v, o.i)), ga.filter((o) => !subida(o.v, o.i)), gb.filter((o) => queda(o.v, o.i)), gb.filter((o) => !queda(o.v, o.i))].map((l) => depois(l, 10).slice(0, 2)); assert.deepEqual(c, [[117, 53], [88, 54.5], [79, 51.9], [97, 47.4]]); diz('em 51 por cento', 'em 50,6', '52,3', 'deu 53 por cento', 'Sem subida antes, 54,5', 'depois de queda, 52. Sem queda, 47');
  const ab2 = TODOS.map((o) => (o.x[O] / o.v[o.i - 1][C] - 1) * 100); assert.deepEqual([-1, -2, -3].map((t) => ab2.filter((x) => x <= t).length), [305, 93, 35]); assert.equal(ab2.filter((x) => x >= 1).length, 376); diz('em 93', 'em 35', 'foram 376, contra 305', 'um em cada 47'); igual(4332 / 93, 47, 0);
  assert.equal(p('WEGE3', '20260724')[C], 45.99); assert.equal(p('WEGE3', '20260727')[O], 48.05); assert.ok(p('WEGE3', '20260727')[L] <= p('WEGE3', '20260724')[H]); assert.equal(p('PETR4', '20240307')[C], 40.39); assert.equal(p('PETR4', '20240308')[O], 35.9); assert.equal(Math.max(...B3.PETR4.slice(ix('PETR4', '20240311'), ix('PETR4', '20240320') + 1).map((x) => x[H])), 37.74); assert.equal(ix('PETR4', '20240320') - ix('PETR4', '20240308'), 8); diz('45,99', '48,05', '45,47', '40,39', '35,90', '37,74');
  assert.equal(p('BOVA11', '20261023')[C], 201.69); assert.equal(p('BOVA11', '20261026')[O], 169); igual((1 - 169 / 201.69) * 100, 16, 0); diz('201,69', '169');
});

test('provento, semana de cinco pregões e os planos em reais', () => {
  assert.equal(p('VALE3', '20251211')[C], 72); dia('VALE3', '20251212', 67.75, 68.98, 67.72, 68.61); igual(72 - 3.58, 68.42); igual((1 - 67.75 / 68.42) * 100, 1, 0); igual((1 - 67.75 / 72) * 100, 5.9, 1); diz('3,58', '68,42', '67,75', '68,61'); igual(35.34 / 1.1, 32.13); assert.equal(p('ITUB4', '20250317')[C], 35.34); diz('35,34');
  const s = B3.GGBR4.slice(ix('GGBR4', '20260316'), ix('GGBR4', '20260320') + 1), w = [s[0][O], Math.max(...s.map((x) => x[H])), Math.min(...s.map((x) => x[L])), s[4][C]]; assert.deepEqual(w, [18.01, 18.07, 16.79, 17.45]); igual((100 * (w[0] - w[3])) / (w[1] - w[2]), 44, 0); assert.equal(p('GGBR4', '20260323')[O], 17.84); assert.equal(p('GGBR4', '20260327')[C], 18.13); diz('18,01', '18,07', '16,79', '17,45', 'de 17,84 a 18,13');
  assert.equal(p('ITUB4', '20261023')[C], 48.3); assert.equal(p('ITUB4', '20261026')[O], 42); igual(48.3 - 47, 1.3); igual(48.3 - 42, 6.3); igual(6.3 / 1.3, 4.8, 1); assert.equal(Math.round(200 * 1.3), 260); assert.equal(Math.round(200 * 6.3), 1260); diz('6,30', '260 reais', '1.260');
  assert.equal(p('GGBR4', '20260319')[H], 17.54); assert.ok(p('GGBR4', '20260320')[H] <= 17.54); assert.equal(p('GGBR4', '20260323')[O], 17.84); igual(17.55 - 16.78, 0.77); igual(17.84 - 16.78, 1.06); igual((1.06 / 0.77 - 1) * 100, 38, 0); assert.equal(Math.floor(300 / 0.77), 389); assert.equal(Math.floor(300 / 1.06), 283); diz('29 centavos', '77 centavos', '1,06', '38 por cento', '389 ações', '283');
  igual(Math.min(p('GGBR4', '20260318')[L], p('GGBR4', '20260319')[L]) - 0.01, 16.78); igual(17.49 - 16.78, 0.71); assert.equal(Math.floor(300 / 0.71), 422); assert.ok(B3.GGBR4.slice(ix('GGBR4', '20260320'), ix('GGBR4', '20260402') + 1).every((x) => x[L] > 16.78));
  igual(Math.min(p('WEGE3', '20261125')[L], p('WEGE3', '20261126')[L]) - 0.01, 48.56); igual(51.36 - 48.56, 2.8); assert.equal(Math.floor(300 / 2.8), 107); assert.equal(B3.WEGE3.slice(ix('WEGE3', '20261127')).find((x) => x[L] <= 48.56)[0], '20261203'); assert.equal(p('WEGE3', '20261126')[H], 51.98); assert.equal(p('WEGE3', '20261127')[H], 51.75); diz('422 ações', '48,56', '107 ações', '3 de dezembro', '51,98', '51,75');
  assert.equal(300 / 1.5, 200);
});
