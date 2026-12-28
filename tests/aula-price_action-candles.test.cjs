'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-candles', A = JSON.parse(le('src/studies/videoaulas/' + ID + '.json')), FALA = A.blocos.flatMap((b) => b.f.map((x) => x.d)).join(' ');
const diz = (...t) => { for (const s of t) assert.ok(FALA.includes(s), 'a fala não traz: ' + s); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento, volume]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5]]; })]));
const E = 1e-9, perto = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (v) => v.reduce((a, b) => a + b, 0) / v.length, parte = (v, f) => (100 * v.filter(f).length) / v.length;
const P = (a, d) => { const x = B3[a].find((q) => q[0] === d); assert.ok(x, a + ' ' + d); return x; }, ix = (a, d) => B3[a].findIndex((x) => x[0] === d), faixa = (a, de, ate) => B3[a].filter((x) => x[0] >= de && x[0] <= ate);

test('formato: 30 minutos ou mais, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  const n = A.blocos.map((b) => V.texto(b).length), tot = n.reduce((a, b) => a + b, 0);
  assert.ok(tot / 14.2 >= 1800 && tot >= 25700 && tot <= 27500, String(tot)); assert.ok(A.blocos.length >= 15 && A.blocos.length <= 17); n.forEach((x) => assert.ok(x >= 1450 && x <= 1750, String(x)));
  assert.equal(A.blocos.filter((b) => b.q).length, 4); assert.ok(A.fontes.length >= 5); assert.equal(le('src/studies/videoaulas/' + ID + '.json'), G.montar(ID));
  const tudo = JSON.stringify(A.blocos); assert.ok(!tudo.includes('—')); assert.ok(!/[+−-]\d+(,\d+)?R\b/.test(tudo));
  for (const b of A.blocos) for (const { t } of b.f) if (t.k === 'bar') { assert.ok(t.i.length <= 6); for (const [, v, s] of t.i) assert.ok(v >= 0 && s.length <= 11); }
});

const RS = Object.values(D), int = Math.round, pc = (a, b) => 100 * (a / b - 1);
const bar = (a, d) => P(a, d).slice(1, 5), junta = (L) => [L[0][1], Math.max(...L.map((x) => x[2])), Math.min(...L.map((x) => x[3])), L.at(-1)[4]];
const amp20 = (L, i) => { let s = 0; for (let k = i - 20; k < i; k++) s += L[k][2] - L[k][3]; return s / 20; };
const faixaFech = (x) => (x[4] - x[3]) / (x[2] - x[3]), corpo = (x) => Math.abs(x[4] - x[1]) / (x[2] - x[3]);
/** Cada pregão a partir do 51º, com a série e a posição, deixando "frente" pregões adiante. */
const dias = (frente) => RS.flatMap((L) => L.slice(50, L.length - frente).map((x, j) => ({ L, i: j + 50, x })));

test('abertura: o bonito que falhou, o feio que andou e as três medidas', () => {
  assert.deepEqual(bar('PETR4', '20260518'), [45.1, 46.46, 44.47, 46.44]); assert.deepEqual([P('PETR4', '20260519')[2], P('PETR4', '20260525')[4]], [46.3, 43.4]); perto(pc(43.4, 46.44), -6.5);
  const i = ix('PETR4', '20260518'); perto((46.46 - 44.47) / amp20(D.PETR4, i), 1.9); perto(corpo(D.PETR4[i]), 2 / 3, 0.02); assert.ok(D.PETR4[i][2] > D.PETR4[i - 1][2] && D.PETR4[i][3] < D.PETR4[i - 1][3]);
  assert.deepEqual(bar('BOVA11', '20260729'), [173.43, 173.5, 170.55, 170.55]); assert.deepEqual([P('BOVA11', '20260730')[2], P('BOVA11', '20260804')[2]], [174.31, 177.75]);
  assert.ok(dias(1).length > 4000); diz('45,10', '44,47', '46,44', '43,40', '6,5 por cento', '173,43', '170,55', '174,31', '177,75', '1 real e 99', '1,9 vez', '4 mil candles');
});

test('a ordem dentro do candle, contada nas semanas', () => {
  const alta = [0, 0, 0], queda = [0, 0, 0];
  for (const L of RS) { const s = new Map(); for (const x of L) { const t = new Date(Date.UTC(+x[0].slice(0, 4), +x[0].slice(4, 6) - 1, +x[0].slice(6))); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); const k = t.toISOString().slice(0, 10); s.set(k, [...(s.get(k) || []), x]); }
    for (const w of s.values()) { if (w.length < 3) continue; const [o, h, l, c] = junta(w), a = w.findIndex((x) => x[2] === h), b = w.findIndex((x) => x[3] === l), v = c > o ? alta : c < o ? queda : null; if (v) v[b < a ? 0 : a < b ? 1 : 2]++; } }
  assert.deepEqual(alta, [408, 50, 16]); assert.deepEqual(queda, [49, 391, 14]); perto((100 * 408) / 474, 90, 5);
  assert.deepEqual(junta(faixa('WEGE3', '20250728', '20250801')), [36.1, 37.94, 35.75, 37.18]); assert.deepEqual([P('WEGE3', '20250729')[2], P('WEGE3', '20250730')[3]], [37.94, 35.75]);
  diz('474 semanas', 'Em 408', 'Em 50', 'outras 16', '36,10', '37,94', '35,75', '37,18', '454 delas', '391', 'em 49');
});

test('o corte do relógio: dois recortes da Petrobras e candles de força por começo', () => {
  const s = junta(faixa('PETR4', '20260323', '20260327')), d = junta(faixa('PETR4', '20260319', '20260325'));
  assert.equal(faixa('PETR4', '20260319', '20260325').length, 5); assert.deepEqual(s, [44.42, 49.44, 44.32, 49.41]); assert.deepEqual(d, [47.2, 48.13, 44.32, 47.5]);
  assert.equal(int((100 * (s[3] - s[0])) / (s[1] - s[2])), 97); assert.equal(int((100 * (d[3] - d[0])) / (d[1] - d[2])), 8);
  const conta = (w, ini) => RS.reduce((n, L) => { const B = []; for (let i = ini; i + w <= L.length; i += w) B.push(junta(L.slice(i, i + w))); for (let i = 20; i < B.length; i++) { const [o, h, l, c] = B[i], r = h - l; let a = 0; for (let k = i - 20; k < i; k++) a += B[k][1] - B[k][2]; if ((h - c) / r <= 0.2 + E && (c - o) / r >= 0.6 - E && r > a / 20) n++; } return n; }, 0);
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => conta(5, k)), [88, 77, 73, 89, 88]); assert.deepEqual([0, 1].map((k) => conta(2, k)), [186, 173]);
  diz('44,42', '49,41', '47,20', '47,50', '44,32', '73 a 89', '186', '173');
});

test('dois candles viram um', () => {
  assert.deepEqual(junta(faixa('GGBR4', '20260811', '20260812')), [24.85, 25.01, 24.08, 24.88]); assert.equal(P('GGBR4', '20260812')[3], 24.18); assert.equal(P('GGBR4', '20260819')[4], 22.94); perto(pc(22.94, 24.88), -7.8);
  assert.deepEqual(junta(faixa('WEGE3', '20260729', '20260730')), [46.61, 46.96, 45.33, 46.82]); assert.equal(P('WEGE3', '20260806')[4], 48.4); perto(pc(48.4, 46.82), 3.4);
  assert.equal(ix('GGBR4', '20260819') - ix('GGBR4', '20260812'), 5); assert.equal(ix('WEGE3', '20260806') - ix('WEGE3', '20260730'), 5);
  perto(24.88 - 24.08, 0.8, 0.001); perto(46.82 - 46.61, 0.21, 0.001); perto(20.1 - 20, 0.1, 0.001); perto(20.2 - 17.8, 2.4, 0.001);
  diz('24,85', '24,88', '24,08', '22,94', '7,8 por cento', '46,61', '45,33', '46,82', '48,40', '3,4 por cento', '80 centavos', '24,18', '21 centavos');
});

test('onde fechou: máxima, mínima, distância, fechamento e média do dia seguinte', () => {
  const q = [[], [], [], [], []];
  for (const { L, i, x } of dias(1)) if (x[2] > x[3]) q[Math.min(4, Math.floor(faixaFech(x) * 5 + 1e-9))].push({ h: L[i + 1][2] > x[2] + E, l: L[i + 1][3] < x[3] - E, c: L[i + 1][4] > x[4] + E, r: pc(L[i + 1][4], x[4]), falta: (x[2] - x[4]) / (x[2] - x[3]) });
  assert.equal(q.flat().length, 4152); const col = (k) => q.map((v) => int(parte(v, (y) => y[k])));
  assert.deepEqual(col('h'), [20, 35, 52, 61, 77]); assert.deepEqual(col('l'), [71, 62, 44, 33, 21]); assert.deepEqual(col('c'), [51, 51, 53, 50, 47]); assert.deepEqual(q.map((v) => int(100 * media(v.map((y) => y.falta)))), [91, 71, 50, 30, 9]);
  [0.05, 0, 0.08, 0.03, 0.05].forEach((v, i) => perto(media(q[i].map((y) => y.r)), v, 0.006)); perto((46.44 - 44.47) / (46.46 - 44.47), 0.99, 0.005);
  assert.deepEqual(bar('GGBR4', '20260602').slice(1), [24.65, 23.24, 24.65]); assert.deepEqual([P('GGBR4', '20260603')[2], P('GGBR4', '20260608')[4]], [24.24, 23.68]);
  diz('4.152', '20 por cento na faixa 1', '35, 52, 61 e 77', '71, 62, 44, 33 e 21', '51 por cento', '1,97 dividido por 1,99', '99 por cento', 'um décimo', 'nove décimos', 'menos de um décimo por cento', '24,65', '24,24', '23,68', '5 centavos');
});

test('corpo pequeno, tamanho por ativo e doji grande', () => {
  const nomes = Object.keys(D), por = (m) => nomes.map((a) => parte(D[a].slice(50), (x) => x[2] > x[3] && corpo(x) <= m + E));
  const p10 = por(0.1), p30 = por(0.3); assert.deepEqual([int(Math.min(...p10)), int(Math.max(...p10))], [9, 12]); assert.deepEqual([int(Math.min(...p30)), int(Math.max(...p30))], [31, 34]);
  const am = (a) => media(D[a].slice(50).map((x) => (100 * (x[2] - x[3])) / x[4])); [['BOVA11', 1.26], ['VALE3', 1.93], ['PETR4', 2.12], ['WEGE3', 2.45], ['GGBR4', 2.67]].forEach(([a, v]) => perto(am(a), v, 0.006));
  const g = dias(5).filter(({ L, i, x }) => x[2] - x[3] >= 1.5 * amp20(L, i) - E && Math.abs(x[4] - x[1]) <= 0.1 * (x[2] - x[3]) + E).map(({ L, i, x }) => pc(L[i + 5][4], x[4]));
  assert.equal(g.length, 5); assert.equal(g.filter((v) => v > 0).length, 3); perto(media(g.map(Math.abs)), 3.64, 0.006); perto(media(dias(5).map(({ L, i, x }) => Math.abs(pc(L[i + 5][4], x[4])))), 2.86, 0.006);
  assert.deepEqual(bar('PETR4', '20260309'), [43.25, 44.27, 42.67, 43.16]); perto(44.27 - 42.67, 1.6, 0.001); perto(43.25 - 43.16, 0.09, 0.001); perto(pc(P('PETR4', '20260316')[4], 43.16), 5.6);
  assert.deepEqual(bar('ITUB4', '20261026'), [42, 42.15, 39.59, 41.7]); assert.ok(42.15 - 39.59 > 2.5); assert.equal(P('ITUB4', '20261103')[4], 38.49); perto(pc(38.49, 41.7), -7.7);
  diz('9 a 12 de cada 100', 'um em cada três', '1,3 por cento', '2,7 por cento', 'apareceram só 5', '3,6 por cento', 'contra 2,9', '1 real e 60', '9 centavos', '5,6 por cento', '38,49', '7,7 por cento');
});

test('três corpos pequenos com fechamentos subindo', () => {
  const conta = (m) => dias(5).filter(({ L, i }) => [0, 1, 2].every((j) => corpo(L[i - j]) <= m + E && L[i - j][4] > L[i - j - 1][4])).map(({ L, i, x }) => L[i + 5][4] > x[4] + E);
  const a = conta(0.4), b = conta(0.3); assert.equal(a.length, 46); perto(parte(a, Boolean), 56.5); assert.equal(b.length, 14); perto(parte(b, Boolean), 42.9);
  perto(parte(dias(5), ({ L, i, x }) => L[i + 5][4] > x[4] + E), 52.3);
  assert.deepEqual([P('WEGE3', '20250422')[4], P('WEGE3', '20250429')[4]], [46.24, 50.47]); perto(pc(50.47, 46.24), 9.1); assert.deepEqual([P('VALE3', '20260909')[4], P('VALE3', '20260916')[4]], [79.1, 73]); perto(pc(73, 79.1), -7.7);
  diz('46 casos', '56,5 por cento', '52,3', '14 casos', '43 por cento', '46,24', '50,47', '9,1 por cento', '79,10', '7,7 por cento');
});

test('candle dentro: o dia seguinte, o volume e os dois casos', () => {
  const todos = dias(1).map(({ L, i, x }) => { const p = L[i - 1], n = L[i + 1], a = amp20(L, i); return { dentro: x[2] < p[2] - E && x[3] > p[3] + E, menor: x[5] < p[5], amp: (n[2] - n[3]) / a, h: n[2] > x[2] + E, l: n[3] < x[3] - E }; });
  const d = todos.filter((y) => y.dentro), m = (v) => media(v.map((y) => y.amp));
  assert.equal(d.length, 522); perto(m(d), 0.99, 0.006); perto(m(todos), 1.02, 0.006);
  assert.deepEqual([(y) => y.h && !y.l, (y) => y.l && !y.h, (y) => y.h && y.l, (y) => !y.h && !y.l].map((f) => int(parte(d, f))), [38, 41, 16, 5]); assert.equal(int(parte(todos, (y) => y.h && y.l)), 9); assert.equal(int(parte(d, (y) => y.h || y.l)), 95);
  const bx = d.filter((y) => y.menor), al = d.filter((y) => !y.menor); assert.deepEqual([bx.length, al.length], [396, 126]); perto(m(bx), 0.98, 0.006); perto(m(al), 1.02, 0.006);
  for (const [a, dt] of [['VALE3', '20260109'], ['WEGE3', '20260424']]) { const i = ix(a, dt); assert.ok(D[a][i][2] < D[a][i - 1][2] && D[a][i][3] > D[a][i - 1][3]); }
  assert.deepEqual([P('VALE3', '20260114')[4], P('WEGE3', '20260429')[4]], [78.92, 44.1]); assert.equal(ix('VALE3', '20260114') - ix('VALE3', '20260109'), 3); assert.equal(ix('WEGE3', '20260429') - ix('WEGE3', '20260424'), 3);
  diz('522 candles', '0,99', '1,02', '95 por cento', 'os dois lados em 16', 'rompidos em 9', '396', '0,98', 'outros 126', '78,92', '44,10', '16 de cada 100');
});

/** Candle externo: passa da máxima e da mínima da véspera. */
const externo = ({ L, i, x }) => x[2] > L[i - 1][2] + E && x[3] < L[i - 1][3] - E;

test('candle externo: o dia seguinte, o tamanho e o volume', () => {
  const e = dias(1).filter(externo).map(({ L, i, x }) => { const n = L[i + 1], a = amp20(L, i); return { fica: n[2] <= x[2] + E && n[3] >= x[3] - E, amp: (n[2] - n[3]) / a, t: (x[2] - x[3]) / a, mais: x[5] > L[i - 1][5] }; });
  assert.equal(e.length, 367); assert.equal(int(parte(e, (y) => y.fica)), 21); assert.equal(int(parte(dias(1), ({ L, i, x }) => L[i + 1][2] <= x[2] + E && L[i + 1][3] >= x[3] - E)), 14);
  perto(media(e.map((y) => y.amp)), 1.07, 0.006); perto(media(e.map((y) => y.t)), 1.36, 0.006);
  const a = e.filter((y) => y.mais), b = e.filter((y) => !y.mais); assert.deepEqual([a.length, b.length], [227, 140]); perto(media(a.map((y) => y.amp)), 1.13, 0.006); perto(media(b.map((y) => y.amp)), 0.98, 0.006);
  diz('367 candles', '21 por cento', 'acontece em 14', '1,07', '1,36 vez', 'em 227 casos', '1,13', 'em 140', '0,98');
});

test('externo depois de queda e depois de alta', () => {
  const s = dias(5).map((o) => ({ ...o, r: pc(o.L[o.i + 5][4], o.x[4]), queda: o.L[o.i - 1][4] < o.L[o.i - 6][4], alta: o.L[o.i - 1][4] > o.L[o.i - 6][4] }));
  const q = s.filter((o) => o.queda && externo(o) && faixaFech(o.x) >= 2 / 3 - E), a = s.filter((o) => o.alta && externo(o) && faixaFech(o.x) <= 1 / 3 + E), mais = (o) => o.x[5] > o.L[o.i - 1][5], r = (v) => v.map((o) => o.r);
  assert.equal(q.length, 62); assert.equal(int(parte(q, (o) => o.r > 0)), 55); assert.equal(int(parte(s.filter((o) => o.queda), (o) => o.r > 0)), 50); perto(media(r(q)), 0.4); perto(media(r(s.filter((o) => o.queda))), 0);
  perto(Math.max(...r(q)), 19.3); perto(Math.min(...r(q)), -15.7); assert.deepEqual([q.filter(mais).length, q.filter((o) => mais(o) && o.r > 0).length], [33, 19]);
  const tres = q.filter(({ L, i, x }) => [1, 2, 3].every((k) => x[2] > L[i - k][2] + E && x[3] < L[i - k][3] - E)); assert.equal(tres.length, 8);
  assert.equal(a.length, 77); assert.equal(int(parte(a, (o) => o.r < 0)), 57); assert.equal(int(parte(s.filter((o) => o.alta), (o) => o.r < 0)), 45); perto(media(r(a)), -0.8); perto(media(r(s.filter((o) => o.alta))), 0.3);
  const por = Object.values(D).map((L) => a.filter((o) => o.L === L).length); assert.deepEqual([Math.min(...por), Math.max(...por)], [12, 14]); assert.deepEqual([a.filter(mais).length, a.filter((o) => mais(o) && o.r < 0).length], [46, 27]);
  assert.equal(100 - 57, 43); perto(62 * 0.05, 3, 0.2);
  diz('62 casos', '55 por cento', 'depois de queda, 50', '0,4 por cento', '19 por cento', 'quase 16', '33 casos', '19 subiram', '8 casos', '77 casos', '57 por cento', 'de alta, 45', '0,8 por cento', 'entre 12 e 14', '27 quedas em 46', '43');
});

test('os casos do externo na tela', () => {
  for (const [a, d, c, depois, v] of [['VALE3', '20260820', 74.02, '20260827', 6.9], ['PETR4', '20260518', 46.44, '20260525', -6.5], ['ITUB4', '20260804', 42.1, '20260811', -7.4], ['PETR4', '20260716', 39.89, '20260723', 7.7]]) {
    const i = ix(a, d); assert.ok(externo({ L: D[a], i, x: D[a][i] }), a + d); assert.equal(P(a, d)[4], c); assert.equal(ix(a, depois) - i, 5); perto(pc(P(a, depois)[4], c), v);
  }
  assert.ok(Math.min(...faixa('VALE3', '20260821', '20260827').map((x) => x[3])) > 71.25);
  assert.deepEqual([P('VALE3', '20260827')[4], P('ITUB4', '20260804')[1], P('ITUB4', '20260811')[4], P('PETR4', '20260716')[3], P('PETR4', '20260723')[4]], [79.11, 43.82, 39, 39.89, 42.95]);
  diz('74,02', '79,11', '6,9 por cento', '43,82', '42,10', '39,00', '7,4 por cento', '39,89', '42,95', '7,7 por cento');
});

test('contas em reais: mini-índice e a régua do candle', () => {
  assert.equal(130390 - 130050, 340); assert.equal(340 * 0.2, 68); assert.equal(68 * 3, 204); assert.equal(130390 - 130000, 390); assert.equal(130050 - 130000, 50);
  assert.equal(P('VALE3', '20260820')[3], 71.25); perto(74.02 - 71.24, 2.78, 0.001); assert.equal(Math.floor(300 / 2.78), 107); assert.ok(Math.min(...faixa('VALE3', '20260821', '20260826').map((x) => x[3])) > 71.24);
  assert.equal(P('VALE3', '20260826')[2], 79.58); perto(74.02 + 2 * 2.78, 79.58, 0.001); perto(5.56 * 107, 595, 0.5);
  perto(46.44 - 44.46, 1.98, 0.001); assert.equal(Math.floor(300 / 1.98), 151); perto(151 * 1.98, 299, 0.05); assert.ok(faixa('PETR4', '20260519', '20260521').every((x) => x[3] > 44.46)); assert.ok(P('PETR4', '20260522')[3] < 44.46); assert.equal(ix('PETR4', '20260522') - ix('PETR4', '20260518'), 4);
  perto(46.46 - 46.44, 0.02, 0.001); assert.equal(300 / (20 - 18.5), 200); assert.equal((100 * 0.05) / 100, 0.05);
  diz('340 pontos', '68 reais por contrato', '204 reais', '2,78', '107 ações', '79,58', '595 reais', '1,98', '151 ações', '299 reais', '2 centavos');
});
