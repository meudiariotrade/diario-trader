'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'opcoes-protecao', aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const { bs, media, entradas, serie, H, ATIVOS } = M, r2 = (x) => Math.round(x * 100) / 100, perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const op = (c, d, a = 'BOVA11') => M.opcao(a, d, c), spot = (d, a = 'BOVA11') => M.cadeia(a, d).spot, P = (a, d) => H[a].find((x) => x[0] === d), soma = (v) => v.reduce((a, b) => a + b, 0), conta = (v, f) => v.filter(f).length;
const E = entradas(15), ent = (a, d) => E.find((e) => e.a === a && e.d === d), put = (e, m = 1, n = 15) => bs(100, 95, n, e.v * m, 'P').p, call = (e, m = 1) => bs(100, 105, 15, e.v * m, 'C').p, dev = (e) => Math.max(0, 95 - e.F);
const nada = (e) => e.F - 100, com = (e, m = 1) => nada(e) + dev(e) - put(e, m), colar = (e, m = 1) => com(e, m) + call(e, m) - Math.max(0, e.F - 105);
const stop = (e) => { const x = e.dias.find((y) => y.n <= 95); return x ? Math.min(95, x.a) - 100 : nada(e); };

test('30 minutos, 4 perguntas, limite por bloco, fontes, telas, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4);
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t); }
});

test('casos reais: Petrobras e Itaú no salto, Petrobras no stop que voltou', () => {
  for (const [a, d, c] of [['PETR4', '20261014', 58.11], ['PETR4', '20261023', 58.68], ['PETR4', '20261105', 45.95], ['PETR4', '20240724', 37.73], ['PETR4', '20240814', 37.76], ['PETR4', '20260922', 48.35], ['ITUB4', '20261014', 48.98], ['ITUB4', '20261023', 48.3]]) assert.equal(P(a, d)[4], c, a + d);
  assert.equal(P('PETR4', '20261026')[1], 51.2); assert.equal(P('ITUB4', '20261026')[1], 42); assert.equal(P('PETR4', '20240802')[3], 35.73); assert.equal(P('BOVA11', '20261026')[1], 169); assert.equal(P('BOVA11', '20261023')[4], 201.69);
  const p = ent('PETR4', '20261014'), s = 58.11; perto(s * 0.95, 55.2); perto((s - 51.2) * 100, 691, 0.5); perto(s * 5, 291, 0.5); perto((s - 45.95) * 100, 1216, 0.5); perto(-s * com(p), 377, 0.5); perto(s * put(p), 86, 0.5); assert.equal(E.length, 288); assert.equal(conta(E, (e) => dev(e) === 0), 238);
  const j = ent('PETR4', '20240724'); perto(37.73 * 0.95, 35.84); perto(-37.73 * stop(j), 189, 0.5); perto(37.73 * put(j), 7, 0.5); perto(-37.73 * com(j), 4, 0.5); assert.equal(dev(j), 0);
  const i = ent('ITUB4', '20261014'); perto(48.98 * 0.95, 46.53); perto(48.98 * 5, 245, 0.5); perto((48.98 - 42) * 100, 698, 0.5); perto(-48.98 * com(i), 333, 0.5); perto(48.98 * put(i), 88, 0.5);
  diz('58,11', '55,20', '58,68', '51,20', '691', '291', '45,95', '377', '86', '1.216', '288', '238', '37,73', '35,84', '37,76', '189', '48,98', '48,30', '46,53', '245', '698', '333', '88', '201,69', '169');
});

test('puts reais: Vale, escada de Petrobras, BOVA11 dia a dia, prazo e ajuste do dividendo', () => {
  const D = '2026-12-28', v = op('VALEM54', D, 'VALE3'); assert.deepEqual([spot(D, 'VALE3'), v.k, v.a], [55.22, 52.39, 0.4]);
  const piso = v.k - v.a, perda = spot(D, 'VALE3') - piso; perto(piso, 51.99); perto(perda, 3.23); perto(40 / 5522 * 100, 0.7, 0.05); perto(40 * 21, 840, 0); perto(840 / 5522 * 100, 15, 0.3);
  const L = ['PETRM45', 'PETRM439', 'PETRM429'].map((c) => op(c, D, 'PETR4')), S = spot(D, 'PETR4'); assert.equal(S, 41.63); assert.deepEqual(L.map((x) => [x.k, x.a]), [[40.94, 0.69], [39.94, 0.39], [38.94, 0.21]]);
  assert.deepEqual(L.map((x) => r2(S - x.k + x.a)), [1.38, 2.08, 2.9]); assert.deepEqual(L.map((x) => +((S - x.k) / S * 100).toFixed(1)), [1.7, 4.1, 6.5]); assert.deepEqual(L.map((x) => +(x.a / S * 100).toFixed(1)), [1.7, 0.9, 0.5]);
  assert.equal(op('PETRM439', '2026-12-21', 'PETR4').k, 40.98); assert.equal(op('PETRM439', '2026-12-22', 'PETR4').k, 39.94); perto(40.98 - 39.94, 1.04);
  const d = ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', D]; assert.deepEqual(d.map((x) => op('BOVAM160', x).b), [1.6, 0.94, 1.17, 0.85, 0.74]); assert.equal(op('BOVAM160', d[0]).a, 1.65);
  perto((spot(D) - 162.3) * 100, 228, 0.5); perto((164.58 / 162.3 - 1) * 100, 1.4, 0.05); perto((1.65 - 0.74) * 100, 91, 0.5); perto(228 - 91, 137, 0);
  const f = [op('BOVAN160', d[0]).a, op('BOVAN160', D).b]; assert.deepEqual(f, [3.16, 1.9]); perto((1 - f[1] / f[0]) * 100, 40, 0.5); perto((1 - 0.74 / 1.65) * 100, 55, 0.5);
  assert.deepEqual([M.pregoes(d[0], '2027-01-15'), M.pregoes(d[0], '2027-02-19'), M.pregoes(D, '2027-01-15')], [16, 39, 12]); perto(1.65 / 16, 0.103, 0.001); perto(3.16 / 39, 0.081, 0.001);
  const m = op('BOVAO156', D); assert.deepEqual([m.k, m.b, m.a], [156, 0.92, 5.61]);
  diz('55,22', '52,39', '0,40', '51,99', '3,23', '323 reais', '840', '15 por cento', '0,69', '0,39', '0,21', '1,38', '2,08', '2,90', '1,7, de 4,1 e de 6,5', '40,98', '39,94', '1,04', '1,65', '1,60', '0,94', '1,17', '0,85', '0,74', '228', '91 reais', '3,16', '1,90', '40 por cento', '0,92', '5,61');
});

test('seguro permanente, pior caso e prazo longo', () => {
  perto(soma(E.map((e) => put(e))), 172.9, 0.05); perto(soma(E.map(dev)), 198.8, 0.05); perto(soma(E.map((e) => put(e, 1.15))), 239.9, 0.05); assert.equal(conta(E, (e) => dev(e) > 0), 50);
  const por = ATIVOS.map((a) => { const es = E.filter((e) => e.a === a); assert.equal(es.length, 48); return [+soma(es.map((e) => put(e))).toFixed(1), +soma(es.map(dev)).toFixed(1)]; });
  assert.deepEqual(por, [[34.5, 51.7], [28.1, 33.5], [22.4, 31.9], [39, 35.5], [38.4, 26.3], [10.5, 20]]);
  const anos = 48 * 15 / 252; perto(172.9 / 6 / anos, 10.1, 0.05); perto(239.9 / 6 / anos, 14, 0.05);
  const X = [nada, com].map((f) => E.map((e) => f(e))); perto(-Math.min(...X[0]), 20.93); perto(-Math.min(...X[1]), 7.41); perto(30000 * 0.2093, 6279, 0.5); perto(30000 * 0.0741, 2223, 0.5);
  assert.deepEqual(X.map((x) => conta(x, (y) => y < -7)), [33, 2]); assert.deepEqual(X.map((x) => conta(x, (y) => y < -5.0001)), [50, 56]);
  perto(media(X[0]), 0.58); perto(media(X[1]), 0.67); perto(media(E.map((e) => com(e, 1.15))), 0.43);
  const curtas = [], longa = []; for (const a of ATIVOS) { const s = entradas(15, [a]); for (const e of entradas(90, [a])) { const i = s.findIndex((x) => x.d === e.d); if (i < 0 || i + 6 > s.length) continue; curtas.push(soma(s.slice(i, i + 6).map((x) => put(x)))); longa.push(put(e, 1, 90)); } }
  assert.equal(curtas.length, 48); perto(media(curtas), 3.6); perto(media(longa), 2.02);
  diz('172,9', '198,8', '239,9', '34,5', '51,7', '38,4', '26,3', '10,5', 'uns 10 reais', 'uns 14', '20,93', '7,41', '33 vezes', '2 vezes', 'foram 50 sem proteção e 56', '0,58', '0,67', '0,43', '3,60', '2,02', '48 períodos');
});

test('put mais cara que a call: cinco pregões, PETR4 e VALE3', () => {
  const D = ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'];
  const K = { PETR4: [[38.73, 42.73], [39.73, 43.73], [38.69, 42.94], [38.94, 42.94], [39.69, 43.69]], VALE3: [[52.39, 57.89], [52.89, 58.39], [52.39, 57.89], [52.39, 57.89], [52.39, 58.39]] };
  let n = 0; const iv = {};
  for (const [a, L] of Object.entries(K)) L.forEach(([kp, kc], i) => { const x = M.cadeia(a, D[i]), v = (t, k) => { const s = x.series.find((q) => q.t === t && q.k === k && q.v === '2027-01-15' && q.b && q.a); return M.iv((s.a + s.b) / 2, x.spot, k, M.pregoes(D[i], '2027-01-15'), t) * 100; }; const p = v('P', kp), c = v('C', kc); iv[a + i] = [+p.toFixed(1), +c.toFixed(1)]; assert.ok(p > c, a + D[i]); n++; });
  assert.equal(n, 10); assert.deepEqual([iv.PETR40, iv.PETR44, iv.VALE34], [[32.2, 29.1], [28.7, 25.1], [30.2, 25.5]]); diz('32,2', '29,1', '28,7', '25,1', '30,2', '25,5', 'Dez comparações');
});

test('stop: quantas vezes disparou, voltou e saltou', () => {
  const t = E.filter((e) => e.dias.some((x) => x.n <= 95)); assert.equal(t.length, 103); assert.equal(E.length - t.length, 185); assert.equal(conta(t, (e) => e.F > 95), 53);
  const salto = t.map((e) => 95 - e.dias.find((x) => x.n <= 95).a).filter((x) => x > 0); assert.equal(salto.length, 13); perto(media(salto), 3.29); perto(Math.max(...salto), 12.01);
  perto(media(E.map(stop)), 0.52); perto(-Math.min(...E.map(stop)), 17.01);
  diz('103', '53', '13 foram', '3,29', '12 pontos', '185', '0,52', '17,01');
});

test('colar real, colar no passado e meia posição', () => {
  const D = '2026-12-28', S = spot(D, 'PETR4'), a = op('PETRM439', D, 'PETR4'), c = op('PETRA458', D, 'PETR4'), a2 = op('PETRM456', D, 'PETR4'), c2 = op('PETRA463', D, 'PETR4');
  assert.deepEqual([a.k, a.a, c.k, c.b, a2.k, a2.a, c2.k, c2.b], [39.94, 0.39, 43.69, 0.28, 40.19, 0.41, 42.94, 0.39]); const l = a.a - c.b; perto(l, 0.11); perto(S - a.k + l, 1.8); perto(c.k - S - l, 1.95); perto(a2.a - c2.b, 0.02); perto((1 - a2.k / S) * 100, 3.5, 0.05); perto((c2.k / S - 1) * 100, 3.1, 0.05);
  const k = E.map((e) => colar(e)); perto(media(k), 0.74); perto(-Math.min(...k), 4.95); perto(media(E.map((e) => colar(e, 1.15))), 0.8);
  assert.equal(conta(E, (e) => e.F > 105), 70); assert.equal(conta(E, (e) => e.F < 95), 50); perto(soma(E.map((e) => Math.max(0, e.F - 105))), 259, 0.5);
  const x = ent('PETR4', '20260922'); perto(nada(x), 20.19); perto(com(x), 18.86); perto(colar(x), 5.59);
  const h = E.map((e) => nada(e) / 2); perto(media(h), 0.29); perto(-Math.min(...h), 10.46); assert.equal(conta(h, (y) => y < -7), 3);
  diz('43,69', '0,28', '0,11', '1,80', '1,95', '40,19', '0,41', '42,94', '2 centavos', '4,95', '0,74', '0,80', '70 das 288', '259', '18,9', '5,6', '10,46', '0,29', '3 vezes com meia posição');
});
