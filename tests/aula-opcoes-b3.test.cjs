'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs');
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ID = 'opcoes-b3';
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), falas = aula.blocos.flatMap((b) => b.f.map((f) => f.d)), fala = falas.join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const d = (n) => '2026-12-' + n, op = (a, n, c) => M.opcao(a, d(n), c), spot = (a, n) => M.cadeia(a, d(n)).spot;

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  assert.ok(aula.fontes.join(' ').includes('007/2026'));
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t); }
  diz('confira antes de operar', 'uma aula só sobre elas');
});

test('o ajuste do dividendo de PETR4 em 22/12', () => {
  const conta = (a) => { const y = new Map(M.cadeia(a, d(22)).series.map((s) => [s.c, s])); return M.cadeia(a, d(21)).series.filter((s) => y.has(s.c)).map((s) => +(s.k - y.get(s.c).k).toFixed(2)); };
  const p = conta('PETR4'); assert.equal(p.length, 208); assert.ok(p.every((x) => x === 1.04));
  for (const [a, n] of [['VALE3', 131], ['BOVA11', 277], ['ITUB4', 120]]) { const x = conta(a); assert.equal(x.length, n); assert.ok(x.every((v) => v === 0)); }
  perto(spot('PETR4', 21), 41.57); perto(spot('PETR4', 22), 40.8); const a = op('PETR4', 21, 'PETRA45'), b = op('PETR4', 22, 'PETRA45'), c = op('PETR4', 21, 'PETRM45'), e = op('PETR4', 22, 'PETRM45');
  perto(a.k, 41.98); perto(b.k, 40.94); perto(a.u, 1.07); perto(b.u, 1.13); perto(c.u, 1.25); perto(e.u, 1.14); perto(c.k, 41.98); perto(e.k, 40.94);
  perto(41.57 - 40.8, 0.77); perto(41.57 - 1.04, 40.53); perto(40.8 - 40.53, 0.27); perto(b.u - a.u, 0.06); perto(41.98 - 40.8, 1.18); perto(40.94 - 40.8, 0.14); assert.ok(1.18 / 40.8 > 0.028 && 1.18 / 40.8 < 0.03);
  perto(42.94 - 41.69, 1.25);
  diz('208', '1,04', '131', '277', '120', '41,57', '40,80', '40,94', '1,07 para 1,13', '40,53', '27 centavos', '1,25 no dia 21 para 1,14', '41,69 a 42,94', 'largura de 1,25');
});

test('garantia e venda descoberta', () => {
  perto(2 * 6000 - 10000, 2000); perto(10000 - 2 * 3000, 4000);
  perto(op('BOVA11', 28, 'BOVAA165').b, 2.51); perto((185 - 165) * 100, 2000); perto((185 - 165 - 2.51) * 100, 1749, 1e-6); assert.ok(1749 / 251 > 6.9);
  diz('faltam 2 mil', '251 reais', '185', 'passa de 1.700');
});

test('quatro pernas: a trava 165 e 170 nos dias 21 e 28', () => {
  const c = (n, k) => op('BOVA11', n, k), a = c(28, 'BOVAA165'), b = c(28, 'BOVAA170');
  assert.equal(a.k, 165); assert.equal(b.k, 170); assert.equal(a.v, '2027-01-15'); assert.equal(a.n, 3389); assert.equal(b.n, 1012);
  perto(a.b, 2.51); perto(a.a, 2.95); perto(b.b, 0.75); perto(b.a, 0.92); perto(a.a - b.b, 2.2); perto(a.b - b.a, 1.59); perto(2.2 - 1.59, 0.61); assert.equal(Math.round((0.61 / 2.2) * 100), 28); perto(a.a - a.b, 0.44); perto(b.a - b.b, 0.17);
  const e = c(21, 'BOVAA165'), f = c(21, 'BOVAA170'); perto(e.a - f.b, 2.21); perto(e.b - f.a, 2.18);
  diz('3.389', '1.012', '2,95', '75 centavos', '92', '2,20', '1,59', '61 reais', '28 por cento', '2,21', '2,18', '44 centavos', 'Na 170, 17');
});

test('as 30 travas e o que cabe em 1%', () => {
  const P = [];
  for (const a of M.ATIVOS) for (const dia of Object.keys(M.DIAS.dias[a])) { const c = M.cadeia(a, dia), cs = c.series.filter((s) => s.v === '2027-01-15' && s.t === 'C').sort((x, y) => x.k - y.k), p = cs.find((s) => s.k >= c.spot), q = p && cs.find((s) => s.k >= p.k * 1.025); if (q) P.push({ a, dia, p, q, ok: !!(p.a && p.b && q.a && q.b) }); }
  const ok = P.filter((x) => x.ok).map((x) => ({ deb: x.p.a - x.q.b, custo: x.p.a - x.q.b - (x.p.b - x.q.a) }));
  assert.equal(P.length, 30); assert.equal(ok.length, 24); assert.equal(P.filter((x) => x.a === 'WEGE3' && x.ok).length, 1);
  perto(Math.round(M.mediana(ok.map((x) => (100 * x.custo) / x.deb))), 48); perto(M.mediana(ok.map((x) => 100 * x.custo)), 39.5); assert.equal(ok.filter((x) => x.custo / x.deb > 0.25).length, 18);
  assert.equal(ok.filter((x) => x.deb * 100 <= 100 + 1e-6).length, 17); assert.equal(ok.filter((x) => x.deb * 100 <= 200 + 1e-6).length, 20);
  const calls = P.map((x) => x.p.a).filter((x) => x != null); assert.equal(calls.length, 26); assert.equal(calls.filter((x) => x * 100 <= 100).length, 5); perto(M.mediana(calls) * 100, 126, 0.5);
  diz('30 travas', 'Só 24', '48 por cento', '39 e 50', 'Em 18 das 24', '17 custavam até 100 reais e 20 até 200', '5 de 26', '126 reais');
  const a = op('PETR4', 28, 'PETRA457'), b = op('PETR4', 28, 'PETRA463'); perto(a.k, 41.69); perto(b.k, 42.94); perto(a.a - b.b, 0.69); perto(b.k - a.k - 0.69, 0.56); perto(a.b - b.a, 0.51); perto(a.k + 0.69, 42.38);
  diz('69 reais', '56 reais', '51 dos 69', '42,38');
});

test('imposto', () => {
  perto(5 - 2.2, 2.8); perto(280 * 0.15, 42); perto(280 - 42, 238); perto(165 + 2.2, 167.2); perto(spot('BOVA11', 28), 164.58); perto(167.2 - 164.58, 2.62);
  perto((540 - 180) * 0.15, 54); perto((700 - 400) * 0.15, 45); perto(100 * 0.2, 20); perto(45 + 20, 65);
  perto(165 + 2.95, 167.95); perto(170 + 0.75, 170.75); perto(170.75 - 167.95, 2.8); perto(53.39 - 0.52, 52.87);
  diz('280 reais', '42 reais', '238', '167,20', '2,62', '360', '54 reais', '45 reais', 'Total de 65', '167,95', '170,75', '2,80', '52,87', '20 por cento', '15 por cento', '6015', '0,005', '20 mil', '1.585', '11.033');
});

const E = M.entradas(15), compra = (mult) => E.map((e) => { const P = M.bs(100, 100, 15, e.v * mult, 'C').p; return { a: e.a, d: e.d, v: e.v, F: e.F, r: (Math.max(0, e.F - 100) - P) / P, z: e.F <= 100 }; });
test('288 compras de call: filas, janelas de 30 e tamanho', () => {
  const C = compra(1); assert.equal(C.length, 288); assert.equal(C.filter((x) => x.z).length, 130); assert.equal(Math.round((13000) / 288), 45);
  const fila = M.ATIVOS.map((a) => { let s = 0, m = 0; for (const x of C.filter((y) => y.a === a)) { s = x.z ? s + 1 : 0; m = Math.max(m, s); } return m; });
  assert.deepEqual(fila, [4, 5, 3, 4, 4, 4]);
  const ord = [...C].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : M.ATIVOS.indexOf(x.a) - M.ATIVOS.indexOf(y.a))), jan = [], bl = [];
  for (let i = 0; i + 30 <= ord.length; i++) { const m = M.media(ord.slice(i, i + 30).map((x) => x.r)); jan.push(m); if (i % 30 === 0) bl.push(m); }
  assert.deepEqual([jan.length, jan.filter((x) => x > 0).length, bl.length, bl.filter((x) => x > 0).length], [259, 128, 9, 4]); perto(Math.min(...jan), -0.67); perto(Math.max(...jan), 1.57);
  perto(M.media(C.map((x) => x.r)), 0.105); perto(M.media(compra(1.15).map((x) => x.r)), -0.015);
  diz('288', 'Em 130', '45 em cada 100', '259 janelas', 'Em 128', '131', '67 por cento', '157 por cento', '10,5 por cento', 'menos 1,5', 'são só 9, e 4');
  const saldo = (a, f) => { let c = 10000, baixo = c; for (const x of C.filter((y) => y.a === a)) { c *= 1 + f * x.r; baixo = Math.min(baixo, c); } return [Math.round(c), Math.round(baixo)]; };
  assert.equal(C.filter((x) => x.a === 'VALE3').length, 48);
  assert.deepEqual([0.01, 0.05, 0.2].map((f) => saldo('VALE3', f)[0]), [9803, 8345, 1691]);
  assert.deepEqual([0.01, 0.05, 0.2].map((f) => saldo('ITUB4', f)[0]), [11177, 15492, 13412]); assert.equal(saldo('ITUB4', 0.2)[1], 6053);
  assert.deepEqual([0.01, 0.05, 0.2].map((f) => saldo('BOVA11', f)[0]), [10253, 10311, 3535]);
  assert.deepEqual([0.01, 0.05, 0.2].map((f) => saldo('BOVA11', f)[1]), [9324, 6820, 1348]);
  const tres = ['VALE3', 'ITUB4', 'BOVA11']; assert.ok(tres.every((a) => saldo(a, 0.01)[1] > 8800)); assert.equal(tres.filter((a) => saldo(a, 0.2)[1] < 1400).length, 2);
  perto(100 * 0.99 ** 5, 95.1, 0.05); perto(100 * 0.8 ** 5, 32.8, 0.05);
  diz('9.803', '8.345', '1.691', '11.177', '15.492', '13.412', '6.053', '10.253, 10.311 e 3.535', '9.324 para 6.820', '8.800', '1.400');
});

test('os trechos de VALE3 e ITUB4', () => {
  const S = (a) => M.serie(a), c = (a, x) => S(a).find((q) => q.d === x).c;
  const reais = (a, x) => { const s = S(a), i = s.findIndex((q) => q.d === x); return M.bs(s[i].c, s[i].c, 15, M.hv(s, i), 'C').p * 100; };
  const fila = ['20260831', '20260922', '20261014', '20261105', '20261127'];
  perto(fila.reduce((t, x) => t + reais('VALE3', x), 0), 1093, 2);
  for (const [i, x] of fila.entries()) assert.ok(c('VALE3', fila[i + 1] || '20261218') < c('VALE3', x));
  perto(c('VALE3', '20260102'), 72.38); perto(c('VALE3', '20260123'), 85.02); perto(reais('VALE3', '20260102'), 221, 1); perto((85.02 - 72.38) * 100, 1264);
  perto(c('ITUB4', '20260922'), 43.18); perto(c('ITUB4', '20261014'), 48.98); perto(reais('ITUB4', '20260922'), 98, 1); perto((48.98 - 43.18) * 100, 580); perto(c('ITUB4', '20261030'), 38.69);
  diz('1.093', '72,38', '85,02', '221 reais', '1.264', '43,18', '48,98', '98 reais', '580', '38,69');
});
