'use strict';
/* Videoaula "Confirmação: volume, suporte e sinais repetidos": refaz toda conta e estatística falada e confere que a fala traz o número. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { B3, AJ, acha, mede, comum, queda, amp, ampMed, volMed, med, P, O, H, L, C } = R, VOL = R.V, ID = 'candles-confirmacao';
const A = require('../cursos/videoaulas/' + ID + '.cjs');
const FALA = A.blocos.flatMap((b) => [...b.f.map((f) => f[0] + ' ' + JSON.stringify(f[1])), b.q ? JSON.stringify(b.q) : '']).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a aula não traz: ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n + Math.sign(v) * 1e-7) / 10 ** n, ig = (a, b, n = 2) => assert.equal(r(a, n), b, a + ' != ' + b), pct = (a, b) => r((100 * a) / b, 1);
const ix = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const p = (k, d) => B3[k][ix(k, d)], mais = (k, d, n) => B3[k][ix(k, d) + n], var5 = (k, d) => (mais(k, d, 5)[C] / p(k, d)[C] - 1) * 100;
const vol = (k, d) => { const i = ix(k, d); return AJ[k][i][VOL] / volMed(AJ[k], i); };

const NOMES = ['martelo', 'invertido', 'engolfoAlta', 'haramiAlta', 'perfuracao', 'pincaFundo', 'estrelaManha'], mapa = new Map();
for (const n of NOMES) for (const o of acha(n)) { const e = mapa.get(o.k + o.d) || { ...o, nomes: [], n: 0 }; e.nomes.push(n); e.n = Math.max(e.n, P[n][0]); mapa.set(o.k + o.d, e); }
const S = [...mapa.values()];
const piso = (o) => { const v = AJ[o.k], s = o.i - o.n + 1; return Math.min(...v.slice(Math.max(0, s - 60), s - 5).map((x) => x[L])); };
const fSup = (o) => Math.abs(Math.min(...AJ[o.k].slice(o.i - o.n + 1, o.i + 1).map((x) => x[L])) - piso(o)) <= 0.5 * ampMed(AJ[o.k], o.i);
const fVol = (o) => AJ[o.k][o.i][VOL] >= 1.2 * volMed(AJ[o.k], o.i), depois = (l) => l.map((o) => ({ ...o, i: o.i + 1 })), tem = (o, n) => o.i + n < AJ[o.k].length;
const m = (l, h) => { const x = mede(l, h); return [x.n, x.sobe, x.pct]; };
const todos = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) todos.push({ k, i });

test('30 minutos, 16 blocos, 4 perguntas, limite por bloco, fontes e JSON em dia', () => {
  const s = le(`src/studies/videoaulas/${ID}.json`), a = JSON.parse(s), n = a.blocos.map((b) => V.texto(b).length), seg = n.reduce((x, y) => x + y, 0) / 14.2;
  assert.ok(seg >= 1800, seg / 60 + ' min'); assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x <= G.LIMITE), n.join());
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5); assert.equal(s, G.montar(ID));
  for (const b of A.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) assert.ok(x[1] >= 0 && x[2].length <= 11, x.join());
  assert.ok(!/—|\p{Extended_Pictographic}|\d ?R\b|[+−-]\d+(,\d+)?R\b/u.test(FALA));
});

test('235 sinais, dia comum e volume', () => {
  assert.equal(S.length, 235); assert.deepEqual([m(S, 5)[2], m(S, 10)[2], comum(queda, 5).pct, comum(queda, 10).pct], [52.6, 54.5, 50.5, 54]);
  const a = S.filter(fVol), b = S.filter((o) => !fVol(o)); assert.deepEqual([a.length, b.length, m(a, 5)[2], m(b, 5)[2], m(a, 10)[2], m(b, 10)[2]], [48, 187, 52.1, 52.7, 60.4, 53]);
  diz('235 sinais', '52,6 em 100', '54,5', '50,5 e 54', '48 sinais', '52,1 por cento', '187', '52,7', '60,4 contra 53');
  ig(13 / 10, 1.3); ig(vol('ITUB4', '20250805'), 2.2, 1); ig(var5('ITUB4', '20250805'), 6.6, 1); ig(vol('ITUB4', '20260805'), 1.7, 1); ig(-var5('ITUB4', '20260805'), 9.3, 1);
  ig(p('ITUB4', '20260805')[L] - 0.01, 42.27); ig(42.38 - 42.27, 0.11); assert.ok(mais('ITUB4', '20260805', 1)[L] < 42.27); ig(42.38 - 38.43, 3.95);
  for (const d of ['20250805', '20260805']) assert.ok(S.some((o) => o.k === 'ITUB4' && o.d === d));
  diz('35,69', '38,03', '6,6 por cento', '9,3 por cento', '42,27', 'R$ 3,95');
});

test('volume no dia seguinte, saldo de volume e volume seco', () => {
  const tarde = S.filter((o) => tem(o, 1) && !fVol(o) && AJ[o.k][o.i + 1][VOL] >= 1.2 * volMed(AJ[o.k], o.i + 1)), alta = tarde.filter((o) => AJ[o.k][o.i + 1][C] > AJ[o.k][o.i + 1][O]);
  assert.deepEqual([m(depois(tarde), 5), m(depois(tarde), 10)].map((x) => [x[0], x[2]]), [[34, 47.1], [34, 67.6]]);
  assert.deepEqual([m(depois(alta), 5), m(depois(alta), 10)].map((x) => [x[0], x[2]]), [[20, 50], [20, 70]]);
  ig(vol('ITUB4', '20260929'), 0.72); ig(vol('ITUB4', '20260930'), 3, 0); assert.deepEqual([p('ITUB4', '20260929')[C], p('ITUB4', '20260930')[C], mais('ITUB4', '20260929', 5)[C]], [42.3, 44.28, 50.45]);
  ig(42.3 - 41.5, 0.8); ig(44.28 - 41.5, 2.78); ig(50.45 - 44.28, 6.17); assert.ok(6.17 / 2.78 > 2);
  const saldo = (o) => { let a = 0, b = 0; for (let j = o.i - 19; j <= o.i; j++) { const v = AJ[o.k]; if (v[j][C] > v[j - 1][C]) a += v[j][VOL]; else if (v[j][C] < v[j - 1][C]) b += v[j][VOL]; } return a > b; };
  const f = S.filter(saldo), c = S.filter((o) => !saldo(o)); assert.deepEqual([f.length, c.length, m(f, 5)[2], m(c, 5)[2], m(f, 10)[2], m(c, 10)[2]], [88, 147, 55.7, 50.7, 52.3, 55.9]);
  const seco = S.filter((o) => AJ[o.k][o.i][VOL] < 0.8 * volMed(AJ[o.k], o.i)); assert.deepEqual([seco.length, m(seco, 5)[2], m(seco, 10)[2]], [85, 54.1, 54.1]);
  diz('34 casos', '47,1 em 100', '67,6 em 100', '20 casos', '50 em 100 em cinco', '70 em dez', '0,72 vez', '3 vezes', '44,28', '50,45', '88 sinais', '55,7 em 100', '147 sinais', '50,7', '52,3 a favor e 55,9', 'foram 85', '54,1 por cento', 'mais de duas vezes', '6,17');
});

test('suporte: com padrão, sem padrão, por ano e por ativo, e os casos', () => {
  const s = S.filter(fSup), semS = todos.filter((o) => fSup({ ...o, n: 1 }) && !mapa.has(o.k + B3[o.k][o.i][0]));
  assert.deepEqual([s.length, m(s, 5), m(s, 10)[2]], [29, [28, 23, 82.1], 71.4]); assert.deepEqual([semS.length, m(semS, 5)[2], m(semS, 10)[2]], [309, 55, 62.5]);
  const por = (f) => { const x = mede(s.filter(f), 5); return [x.sobe, x.n]; };
  assert.deepEqual(['2024', '2025', '2026'].map((a) => por((o) => o.d.startsWith(a))), [[4, 5], [7, 9], [12, 14]]);
  assert.deepEqual(['WEGE3', 'BOVA11', 'PETR4', 'VALE3', 'ITUB4', 'GGBR4'].map((k) => por((o) => o.k === k)), [[7, 8], [7, 9], [4, 4], [3, 5], [1, 1], [1, 1]]);
  diz('309 dias', '55 em 100', '62,5', '82,1 em cinco', '71,4 em dez', '29 sinais', '4 de 5', '7 de 9', '12 de 14', 'WEG deu 7 de 8', 'BOVA11 7 de 9', 'Petrobras 4 de 4', 'Vale 3 de 5', '5 falhas em 28');
  const caso = (k, d) => { const o = S.find((x) => x.k === k && x.d === d); assert.ok(o && fSup(o), k + d); return o; };
  let o = caso('PETR4', '20260107'); assert.equal(piso(o), 29.31); assert.equal(p('PETR4', '20251017')[L], 29.31); ig(ampMed(AJ.PETR4, o.i), 0.54); ig(29.53 - 29.31, 0.22); ig(var5('PETR4', '20260107'), 7.2, 1); assert.equal(mais('PETR4', '20260107', 10)[C], 33.43); ig((33.43 / 29.83 - 1) * 100, 12.1, 1); ig(vol('PETR4', '20260107'), 0.77);
  ig(29.83 - 29.52, 0.31); assert.equal(Math.floor(300 / 0.31), 967); ig(967 * 29.83, 28845.61);
  o = caso('WEGE3', '20250318'); assert.equal(piso(o), 46.28); ig(46.84 - 46.28, 0.56); ig(ampMed(AJ.WEGE3, o.i) / 2, 0.61); assert.equal(mais('WEGE3', '20250318', 10)[C], 45.35); ig(-(45.35 / 47.65 - 1) * 100, 4.8, 1); assert.ok(mais('WEGE3', '20250318', 6)[L] <= 46.83);
  o = caso('BOVA11', '20250723'); assert.equal(piso(o), 129.72); assert.equal(mais('BOVA11', '20250723', 5)[C], 130.93); assert.equal(p('BOVA11', '20250728')[L], 128.7);
  diz('29,31', '29,53', '54 centavos', 'de 22', '7,2 por cento', '12,1', '0,77', '967 ações', 'R$ 28.846', '56 centavos', 'limite de 61', '4,8 por cento', '129,72', '130,93', '128,70');
});

test('confirmação do dia seguinte: a conta que ilude e a conta do preço pago', () => {
  const x = S.filter((o) => tem(o, 1)), ok = (o) => AJ[o.k][o.i + 1][C] > AJ[o.k][o.i][H], c = x.filter(ok), n = x.filter((o) => !ok(o));
  assert.equal(c.length, 66); assert.deepEqual([m(c, 5)[2], m(n, 5)[2]], [63.6, 48.2]);
  assert.deepEqual([m(depois(c), 5), m(depois(n), 5)[2], m(depois(c), 10)[2], m(depois(n), 10)[2]], [[66, 23, 34.8], 52.1, 51.5, 57.8]);
  ig(100 * med(c.map((o) => AJ[o.k][o.i + 1][C] / AJ[o.k][o.i][C] - 1)), 1.87);
  const d = (k) => r(100 * med(c.map((o) => 1 - (Math.min(...AJ[o.k].slice(o.i - o.n + 1, o.i + 1).map((y) => y[L])) - 0.01) / AJ[o.k][o.i + k][C])), 2);
  assert.deepEqual([d(0), d(1)], [1.69, 3.47]);
  diz('66 confirmaram', '63,6 por cento', '48,2', '1,87 por cento', '23 dos 66', '34,8 em 100', '52,1', '51,5', '57,8', '1,69 por cento', '3,47');
});

test('os casos da confirmação: Petrobras, WEG e o tamanho', () => {
  const o = S.find((y) => y.k === 'PETR4' && y.d === '20261112'); assert.deepEqual(o.nomes.sort(), ['engolfoAlta', 'pincaFundo']); assert.ok(!fSup(o) && !fVol(o));
  assert.deepEqual([p('PETR4', '20261023')[H], p('PETR4', '20261112')[L], p('PETR4', '20261112')[H], mais('PETR4', '20261112', 1)[C], mais('PETR4', '20261112', 5)[C]], [59.79, 43.23, 44.97, 45.3, 42.67]);
  assert.ok(mais('PETR4', '20261113', 2)[L] > 43.22 && p('PETR4', '20261118')[L] === 42.51);
  ig(vol('PETR4', '20261112'), 0.64); ig(43.23 - piso(o), 2.26); ig(44.7 - 43.22, 1.48); ig(45.3 - 43.22, 2.08); assert.equal(Math.floor(300 / 1.48), 202); assert.equal(Math.floor(300 / 2.08), 144); ig(1.48 * 2, 2.96);
  const w = S.find((y) => y.k === 'WEGE3' && y.d === '20260709'); assert.ok(w && mais('WEGE3', '20260709', 1)[C] > p('WEGE3', '20260709')[H] && mais('WEGE3', '20260709', 1)[C] === 46.51); assert.ok(mais('WEGE3', '20260709', 2)[L] <= 45.11); assert.equal(mais('WEGE3', '20260710', 5)[C], 43.63); ig(vol('WEGE3', '20260709'), 0.65);
  assert.equal(Math.floor(240 / 1.6), 150);
  diz('42,67', '45,30', '42,51', '1,48', '2,08', '202 ações', '144', '46,51', '43,63', '0,65', '0,64', '2 reais e 26 centavos', '150 ações');
});

test('índice no mesmo dia e sinais em bando', () => {
  const B = new Map(AJ.BOVA11.map((x, i) => [x[0], i])), acoes = S.filter((o) => o.k !== 'BOVA11'), up = (o) => AJ.BOVA11[B.get(o.d)][C] > AJ.BOVA11[B.get(o.d) - 1][C];
  const a = acoes.filter(up), b = acoes.filter((o) => !up(o)); assert.deepEqual([acoes.length, a.length, b.length], [192, 110, 82]);
  assert.deepEqual([mede(a, 5).pct, mede(b, 5).pct, mede(a, 10).pct, mede(b, 10).pct, mede(a, 10).media, mede(b, 10).media], [52.7, 51.9, 57.3, 51.3, 1.25, -0.08]);
  ig((p('BOVA11', '20250409')[C] / mais('BOVA11', '20250409', -1)[C] - 1) * 100, 2.9, 1);
  const dia = S.filter((o) => o.d === '20250409'); assert.equal(new Set(dia.map((o) => o.k)).size, 6);
  for (const [k, v] of [['ITUB4', 2.9], ['VALE3', 1.4], ['WEGE3', 0.9], ['BOVA11', 0.6], ['GGBR4', 0.5], ['PETR4', -6.9]]) ig(var5(k, '20250409'), v, 1);
  const q = {}; for (const o of S) q[o.d] = (q[o.d] || 0) + 1; const l = Object.values(q); assert.deepEqual([l.length, l.filter((x) => x >= 3).length, Math.max(...l)], [184, 8, 6]);
  assert.deepEqual([mede(S.filter((o) => q[o.d] === 1), 5).pct, mede(S.filter((o) => q[o.d] > 1), 5).pct], [51.4, 54.4]);
  diz('192 sinais', '110', '82', '52,7 contra 51,9', '57,3 contra 51,3', '1,25 por cento', '0,08', '2,9 por cento', '6,9 por cento', '184 datas', '8 dessas datas', '51,4 em 100', '54,4', '1.200');
});
