'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-rompimentos', M = require('../cursos/videoaulas/' + ID + '.cjs');
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. Dividendo não é descontado. */
const D = Object.values(Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })])));
const FALADO = M.blocos.flatMap((b) => [...b.f.map((x) => x[0]), b.q ? b.q.e : '']).join('\n'), fala = (...t) => t.forEach((x) => assert.ok(FALADO.includes(x), 'não se fala: ' + x));
const perto = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const P = (a, d) => { const x = B3[a].find((q) => q[0] === d); assert.ok(x, a + ' ' + d); return x; }, ix = (a, d) => B3[a].findIndex((q) => q[0] === d);
const pct = (a, b) => (b / a - 1) * 100, cem = (s, f) => (100 * s.filter(f).length) / s.length;

/* Rompimento: fechamento acima da maior máxima dos 20 pregões anteriores; no máximo um a cada 10 pregões por ativo, com 10 pregões à frente. */
const R = [], COMUM = [];
for (const L of D) { let u = -99; for (let i = 21; i + 10 < L.length; i++) {
  COMUM.push(pct(L[i][4], L[i + 10][4]));
  const n = Math.max(...L.slice(i - 20, i).map((x) => x[2])); if (!(L[i][4] > n && i - u > 10)) continue; u = i;
  const amp = (k) => media(L.slice(i - k, i).map((x) => x[2] - x[3])), am = amp(20), prox = L.slice(i + 1, i + 6);
  let dentro = -1; for (let q = i + 1; q <= i + 5; q++) if (L[q][4] < n) { dentro = q; break; }
  let saiu = -1; if (dentro > 0) for (let q = dentro + 1; q <= dentro + 5 && q < L.length; q++) if (L[q][4] > n) { saiu = q; break; }
  R.push({ L, i, n, dentro, saiu, volta: dentro > 0, toca: prox.some((x) => x[3] <= n), seg: L[i + 1][4] > L[i][4], r10: pct(L[i][4], L[i + 10][4]),
    /* aperto: 5 candles anteriores menores que a média de 20 e todos fechando a menos de 2 candles médios do nível */
    aperto: amp(5) < am && L.slice(i - 5, i).every((x) => x[4] >= n - 2 * am) });
} }

test('rompimentos: amostra, dia comum, aperto', () => {
  assert.equal(R.length, 123); assert.equal(R.filter((x) => x.r10 > 0).length, 63); perto(cem(R, (x) => x.r10 > 0), 51.2); perto(cem(COMUM, (x) => x > 0), 52.8); perto(media(COMUM), 0.4);
  fala('123 rompimentos', 'em 63 deles, 51 em cada 100', 'Num dia qualquer, 53.');
  const a = R.filter((x) => x.aperto), s = R.filter((x) => !x.aperto); assert.deepEqual([a.length, a.filter((x) => x.r10 > 0).length, s.length, s.filter((x) => x.r10 > 0).length], [40, 18, 83, 45]);
  perto(cem(a, (x) => x.r10 > 0), 45); perto(cem(s, (x) => x.r10 > 0), 54.2); perto(cem(a, (x) => x.volta), 55); perto(cem(s, (x) => x.volta), 55.4);
  fala('40 tinham aperto', 'só 18 estavam mais altos, 45 em cada 100', 'Os outros 83', 'em 45 casos, 54 em cada 100', '55 em cada 100 nos dois grupos', 'São 40 casos');
});
test('continuação no dia seguinte: segura o nível e não paga quem compra depois', () => {
  const s = R.filter((x) => x.seg), n = R.filter((x) => !x.seg), v = (x) => x.L.slice(x.i + 2, x.i + 7).some((y) => y[4] < x.n), d = (g) => media(g.map((x) => pct(x.n, x.L[x.i + 1][4])));
  assert.deepEqual([s.length, n.length, s.filter(v).length, n.filter(v).length], [57, 66, 23, 45]); perto(cem(s, v), 40.4); perto(cem(n, v), 68.2); perto(d(s), 2.7); perto(d(n), 0.1);
  const r = (g) => g.map((x) => pct(x.L[x.i + 1][4], x.L[x.i + 11][4])); assert.ok(R.every((x) => x.L[x.i + 11]));
  assert.deepEqual([r(s).filter((x) => x > 0).length, r(n).filter((x) => x > 0).length], [28, 39]); perto(media(r(s)), -0.6); perto(media(r(n)), 0.7);
  fala('57 tiveram, 66 não', 'em 23 casos, 40 em cada 100', 'em 45, ou 68', '2,7 por cento acima do nível', '0,1 por cento', '28 dos 57 casos, 49 em cada 100', 'menos 0,6 por cento', '39 dos 66, 59 em cada 100', 'mais 0,7 por cento');
});
test('tocar o nível ou não: a diferença está só nos cinco primeiros pregões', () => {
  const g = R.filter((x) => x.L[x.i + 15]); assert.equal(g.length, 123); const t = g.filter((x) => x.toca), n = g.filter((x) => !x.toca);
  assert.deepEqual([t.length, n.length], [92, 31]); const antes = (s) => media(s.map((x) => pct(x.L[x.i][4], x.L[x.i + 5][4]))), dep = (s) => s.map((x) => pct(x.L[x.i + 5][4], x.L[x.i + 15][4]));
  perto(antes(n), 3.7); perto(antes(t), -0.8); assert.deepEqual([dep(n).filter((x) => x > 0).length, dep(t).filter((x) => x > 0).length], [15, 45]); assert.ok(media(dep(n)) < 0 && media(dep(t)) < 0);
  fala('Tocaram 92. Não tocaram 31', '3,7 por cento', '0,8 por cento abaixo', '15 de 31, 48 em cada 100', '45 de 92, 49 em cada 100');
});
test('falha que falha: 68 voltaram, 40 saíram de novo', () => {
  const v = R.filter((x) => x.volta), s = v.filter((x) => x.saiu > 0); assert.deepEqual([v.length, s.length], [68, 40]); perto((100 * 40) / 68, 59, 0.5);
  assert.ok(s.every((x) => x.L[x.saiu + 10])); const r = s.map((x) => pct(x.L[x.saiu][4], x.L[x.saiu + 10][4])); assert.equal(r.filter((x) => x > 0).length, 23); perto((100 * 23) / 40, 57.5, 0.01); perto(media(r), 0.6); assert.equal(r.length - 23, 17);
  fala('Dos 68 que voltaram para dentro, 40', '59 em cada 100', 'em 23, quase 58 em cada 100', 'mais 0,6 por cento', '53 em cada 100 e média de mais 0,4', 'que deu 51', '17 dos 40 casos');
});
test('casos reais falados e contas em reais', () => {
  const nivel = (a, d) => Math.max(...B3[a].slice(ix(a, d) - 20, ix(a, d)).map((x) => x[2])), d10 = (a, d) => B3[a][ix(a, d) + 10];
  for (const [a, d, n, c] of [['PETR4', '20260114', 31.9, 31.99], ['PETR4', '20260223', 38.58, 38.59], ['PETR4', '20261002', 50.7, 51.17], ['WEGE3', '20250424', 47.64, 48.59], ['VALE3', '20240517', 65.18, 66.18], ['VALE3', '20260114', 77.34, 78.92], ['BOVA11', '20251029', 144.95, 145.3]]) { assert.equal(nivel(a, d), n, a + d); assert.equal(P(a, d)[4], c); }
  assert.deepEqual([P('PETR4', '20260115')[4], P('PETR4', '20260115')[3], P('PETR4', '20260116')[4], P('PETR4', '20260116')[2], P('PETR4', '20260130')[4]], [31.79, 31.44, 32.04, 32.2, 37.76]); assert.equal(d10('PETR4', '20260116')[0], '20260130'); assert.deepEqual([P('PETR4', '20260114')[2], P('PETR4', '20260114')[3]], [32.53, 31.2]); assert.ok(P('PETR4', '20260128')[4] > 37);
  assert.equal(Math.floor(200 / (32.04 - 31.43)), 327); assert.ok((37.76 - 32.04) / 0.61 > 9);
  assert.deepEqual([P('WEGE3', '20250425')[4], P('WEGE3', '20250429')[4], P('WEGE3', '20250430')[1], P('WEGE3', '20250430')[4], P('WEGE3', '20250424')[3], P('WEGE3', '20250507')[4]], [49.89, 50.47, 47, 44.64, 46.39, 41.95]); assert.equal(d10('WEGE3', '20250424')[4], 41.79); assert.equal(ix('WEGE3', '20250430') - ix('WEGE3', '20250424'), 4);
  perto(48.59 - 46.39, 2.2, 0.001); assert.equal(Math.round(220 / 2.2), 100); assert.equal(Math.round(220 / 0.55), 400); perto(pct(48.59, 50.47), 3.9); perto((48.59 - 47) * 100, 159, 0.001); perto((48.59 - 47.63) * 100, 96, 0.001);
  perto(pct(38.59, d10('PETR4', '20260223')[4]), 11.8); assert.equal(d10('PETR4', '20260223')[4], 43.16); assert.ok(B3.PETR4.slice(ix('PETR4', '20260223') + 1, ix('PETR4', '20260223') + 6).every((x) => x[3] > 38.58));
  /* sem voltar para dentro, e o fundo da volta da Vale */
  assert.ok(B3.BOVA11.slice(ix('BOVA11', '20251029') + 1, ix('BOVA11', '20251029') + 11).every((x) => x[4] > 144.95));
  assert.ok(B3.PETR4.slice(ix('PETR4', '20261002') + 1, ix('PETR4', '20261002') + 6).every((x) => x[3] > 50.7));
  assert.equal(Math.min(...B3.VALE3.slice(ix('VALE3', '20240521'), ix('VALE3', '20240527') + 1).map((x) => x[3])), 64.58);
  assert.equal(P('PETR4', '20261005')[4], 55.36); perto(pct(51.17, d10('PETR4', '20261002')[4]), 13.3);
  assert.deepEqual([P('VALE3', '20260115')[4], d10('VALE3', '20260114')[4]], [78.85, 86.97]);
  assert.deepEqual([P('VALE3', '20240520')[4], P('VALE3', '20240523')[4], P('VALE3', '20240527')[4], P('VALE3', '20240528')[3], d10('VALE3', '20240517')[4]], [66.15, 65.05, 65.3, 63.35, 61.87]); assert.equal(P('VALE3', '20240523')[3], 64.58); perto(pct(66.18, 61.87), -6.5); assert.equal(Math.floor(200 / 0.73), 273); perto(65.3 - 61.87, 3.43, 0.001); assert.ok(3.43 / 0.73 > 4.6);
  assert.deepEqual([P('BOVA11', '20251030')[3], P('BOVA11', '20251030')[4], P('BOVA11', '20251030')[2], P('BOVA11', '20251031')[2], d10('BOVA11', '20251029')[4]], [144.4, 145.7, 146.16, 146.75, 154.44]); perto(pct(145.3, 154.44), 6.3); perto(146.17 - 144.39, 1.78, 0.001); assert.equal(Math.floor(200 / 1.78), 112);
  /* exemplo de conta no mini-índice */
  assert.equal(178090 - 177845, 245); assert.equal(Math.round(245 * 0.2), 49); assert.equal(Math.floor(200 / 49), 4); assert.equal(178045 - 177950, 95); assert.equal(95 * 0.2, 19); assert.equal(Math.floor(200 / 19), 10); perto(655 / 95, 6.9); perto(610 / 245, 2.5); assert.equal(178700 - 178045, 655); assert.equal(178700 - 178090, 610); assert.equal(178250 - 178090, 160);
  fala('Quatro pregões depois do rompimento', '31,90', '31,99', 'acima de 37 reais', '44,64', '41,79', '50,47', '2,20', '100 ações', '159 reais', '11,8 por cento', '13,3 por cento', '327 ações', '37,76', '112 cotas', '273 ações', '86,97', '6,3 por cento', '245 pontos', '49 reais', '95 pontos', '19 reais', '655 pontos', '610 para 245');
});
test('aula: 30 minutos, 4 perguntas, blocos, fontes, telas e JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/' + ID + '.json')), n = a.blocos.map((b) => V.texto(b).length), tot = n.reduce((s, x) => s + x, 0);
  assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x <= 1750)); assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5);
  assert.equal(le('src/studies/videoaulas/' + ID + '.json'), G.montar(ID));
  for (const b of M.blocos) for (const [, t] of b.f) if (t.k === 'bar') t.i.forEach((x) => { assert.ok(x[1] >= 0); assert.ok(x[2].length <= 11, x[2]); }); else if (t.i && t.k === 'lis') { assert.ok(t.i.length <= 6); t.i.forEach((x) => assert.ok(x.length <= 52, x)); }
  assert.ok(!le('cursos/videoaulas/' + ID + '.cjs').includes('—'));
});
