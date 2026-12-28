'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'psicologia-diario', aula = require('../cursos/videoaulas/' + ID + '.cjs'), J = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = aula.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, b.q.e, ...b.q.o] : [])]).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length, int = Math.round;

/* Séries com as bonificações ajustadas: [data, abertura, máxima, mínima, fechamento]. */
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.filter((x) => x[0] <= '20261221').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const P = (a, d) => B3[a].find((x) => x[0] === d);

/* Rompimento: fechamento acima da maior máxima de 20 pregões. Correção: acima da média de 50, dois fechamentos
 * caindo e fechamento acima da máxima da véspera. Stop: menor mínima de 3 candles. Alvo: q vezes o risco.
 * Stop vale antes do alvo; salto sai na abertura; uma posição por ativo em cada sinal. */
const SINAL = {
  rom: (L, i) => L[i][4] > Math.max(...L.slice(i - 20, i).map((x) => x[2])),
  cor: (L, i) => L[i][4] > media(L.slice(i - 49, i + 1).map((x) => x[4])) && L[i - 1][4] < L[i - 2][4] && L[i - 2][4] < L[i - 3][4] && L[i][4] > L[i - 1][2],
};
function sai(L, i, q) {
  const e = L[i][4], s = Math.min(...L.slice(i - 2, i + 1).map((x) => x[3])), r = e - s; if (r <= 0) return null;
  for (let j = i + 1; j < L.length; j++) { const y = L[j]; if (y[3] <= s) return { e, s, r, j, res: (Math.min(y[1], s) - e) / r }; if (y[2] >= e + q * r) return { e, s, r, j, res: (Math.max(y[1], e + q * r) - e) / r }; }
  return null;
}
const ops = (nome) => { const o = []; for (const [t, L] of Object.entries(D)) for (let i = 50; i < L.length; i++) { if (!SINAL[nome](L, i)) continue; const x = sai(L, i, 2); if (!x) { if (L[i][4] - Math.min(...L.slice(i - 2, i + 1).map((z) => z[3])) <= 0) continue; break; } o.push({ ...x, t, i, d: L[i][0], sd: L[x.j][0], sinal: nome }); i = x.j; } return o; };
const R = ops('rom'), C = ops('cor'), A = [...R, ...C];
const tot = (o) => soma(o.map((x) => x.res)), ganhos = (o) => o.filter((x) => x.res > 0).length;
const semana = (x) => new Date(`${x.d.slice(0, 4)}-${x.d.slice(4, 6)}-${x.d.slice(6)}T12:00Z`).getUTCDay(), dia = (o, w) => o.filter((x) => semana(x) === w);
const meio = (o) => [o.filter((x) => x.d < '20250701'), o.filter((x) => x.d >= '20250701')];

test('aula do diário: 30 minutos, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const n = J.blocos.map((b) => V.texto(b).length); assert.ok(soma(n) / 14.2 >= 1800, soma(n) + ' letras'); assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' '));
  assert.equal(J.blocos.filter((b) => b.q).length, 4); assert.ok(J.fontes.length >= 4);
  assert.ok(!/—/.test(le(`cursos/videoaulas/${ID}.cjs`)));
  for (const b of aula.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) { assert.ok(x[1] >= 0, b.t); assert.ok(x[2].length <= 11, x[2]); }
});

test('os dois sinais: quantidade, ganhos, soma e a entrada sem sinal', () => {
  assert.deepEqual([R.length, ganhos(R), C.length, ganhos(C), A.length], [90, 34, 76, 27, 166]); perto(tot(R), 9.5); perto(tot(C), -3.3); perto(tot(A), 6.1);
  const todo = []; for (const L of Object.values(D)) for (let i = 50; i < L.length; i++) { const x = sai(L, i, 2); if (x) todo.push(x.res); }
  assert.equal(todo.length, 4044); perto(media(todo), 0.09, 0.005); perto(tot(R) / 90, 0.11, 0.006); perto(tot(C) / 76, -0.04, 0.006);
  diz('166 operações', '90 operações e 34 ganhos', '76 operações e 27 ganhos', '9,5 vezes o risco', '3,3 vezes o risco', '4.044 entradas', '0,09 vez o risco', 'mais 0,11', 'menos 0,04', 'quase três anos');
});

test('blocos de 20 em ordem de encerramento e o sorteio', () => {
  const O = [...A].sort((a, b) => a.sd.localeCompare(b.sd) || a.d.localeCompare(b.d) || a.t.localeCompare(b.t)), bl = [];
  for (let k = 0; k + 20 <= O.length; k += 20) bl.push(O.slice(k, k + 20));
  assert.deepEqual(bl.map(ganhos), [4, 3, 7, 5, 14, 16, 5, 7]); perto(100 * tot(bl[1]), -1470, 5); perto(100 * tot(bl[5]), 2800, 5);
  const g = S.rng(11), m = []; for (let v = 0; v < 10000; v++) { let n = 0; for (let k = 0; k < 20; k++) n += A[Math.floor(g() * A.length)].res > 0; m.push(n); } m.sort((a, b) => a - b); assert.deepEqual([m[500], m[9500]], [4, 11]);
  assert.equal(int(166 / 33), 5);
  diz('4, 3, 7, 5, 14, 16, 5 e 7', '15 por cento', '80 por cento', '1.470 reais', '2.800', 'entre 4 e 11', 'de 3 a 16', 'cinco operações por mês');
});

test('corte por dia da semana e o embaralhamento', () => {
  const q = dia(C, 4); assert.deepEqual([q.length, ganhos(q)], [14, 1]); perto(-tot(q), 12.8); assert.ok(tot(meio(q)[1]) / meio(q)[1].length < tot(meio(q)[0]) / meio(q)[0].length);
  const sorteio = (o) => { const g = S.rng(7), w = o.map(semana), res = o.map((x) => x.res), pior = Math.min(...[1, 2, 3, 4, 5].map((d) => media(res.filter((_, i) => w[i] === d)))); let n = 0; for (let v = 0; v < 10000; v++) { const b = [...res]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(g() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } n += Math.min(...[1, 2, 3, 4, 5].map((d) => media(b.filter((_, i) => w[i] === d)))) <= pior; } return n / 100; };
  assert.equal(int(sorteio(C)), 6); assert.equal(int(sorteio(A)), 31);
  perto(media(dia(A, 4).map((x) => x.res)), -0.33, 0.006); perto(media(dia(A, 2).map((x) => x.res)), -0.32, 0.006);
  assert.equal([1, 2, 3, 4, 5].sort((a, b) => media(dia(R, b).map((x) => x.res)) - media(dia(R, a).map((x) => x.res)))[0], 1);
  diz('14 operações e um único ganho', 'quase 13 vezes o risco', '6 de cada 100', 'menos 0,33', '31 de cada 100', 'segunda-feira apareceu como o melhor dia');
});

test('metade contra metade, Vale da abertura e sair no alvo de 1 vez', () => {
  const [a, b] = meio(R); assert.deepEqual([a.length, ganhos(a), b.length, ganhos(b)], [39, 8, 51, 26]); perto(-tot(a), 15.7); perto(tot(b), 25.2, 0.3);
  const v = (o) => meio(o.filter((x) => x.t === 'VALE3')).map((m) => media(m.map((x) => x.res))); perto(v(R)[0], -1.05); perto(v(R)[1], 0.83); perto(v(C)[0], -1.27); perto(v(C)[1], 1.27);
  const vr = R.filter((x) => x.t === 'VALE3'); assert.deepEqual(vr.slice(0, 11).map((x) => x.res > 0), [...Array(5).fill(false), ...Array(6).fill(true)]); assert.deepEqual([vr[0].d.slice(0, 6), vr[4].d, vr[5].d, vr[10].d.slice(0, 6)], ['202405', '20250702', '20250905', '202601']);
  const um = (o) => o.map((x) => sai(D[x.t], x.i, 1)); assert.deepEqual([ganhos(um(A)), ganhos(A)], [92, 61]); perto(tot(um(A)), 16.3); perto(tot(um(R)), 8.9); perto(tot(um(C)), 7.4);
  diz('39 operações, 8 ganhos', 'quase 16 vezes o risco', '51, com 26 ganhos', 'lucro de 25', 'menos 1 vez', 'mais 0,8', 'menos 1,3 para mais 1,3', '92 ganhos', '16 vezes o risco de lucro', '8,9 contra 9,5', 'menos 3,3 para mais 7,4');
});

test('perdas além do previsto e até onde o preço foi', () => {
  const perdas = A.filter((x) => x.res <= 0), alem = A.filter((x) => x.res < -1.000001); assert.deepEqual([perdas.length, alem.length], [105, 29]); perto(soma(alem.map((x) => -1 - x.res)), 12.47, 0.05);
  const favor = [], contra = [];
  for (const x of A) { const L = D[x.t], w = L.slice(x.i + 1, x.j + (x.res > 0 ? 1 : 0)); if (x.res > 0) contra.push((x.e - Math.min(x.e, ...w.map((y) => y[3]))) / x.r); else favor.push((Math.max(x.e, ...w.map((y) => y[2])) - x.e) / x.r); }
  assert.deepEqual([favor.filter((v) => v >= 1).length, favor.filter((v) => v >= 0.5).length, favor.filter((v) => v < 0.25).length, contra.length, contra.filter((v) => v >= 0.5).length, contra.filter((v) => v < 0.25).length], [31, 58, 32, 61, 22, 20]);
  diz('29 das 105 perdas', '12 vezes o risco', '1.200 reais', 'Em 31 delas', 'Em 58', 'E 32 quase não saíram', 'Dos 61 ganhos, 22', 'E 20 quase não incomodaram');
});

test('casos com preço e contas em reais', () => {
  const um = (l, t, d) => l.find((x) => x.t === t && x.d === d);
  const v = um(R, 'VALE3', '20250905'); assert.deepEqual([v.e, v.s], [56.22, 55.24]); perto(v.e + 2 * v.r, 58.18, 0.001); assert.equal(Math.floor(100 / v.r + 1e-9), 102);
  const p = um(R, 'PETR4', '20250910'); assert.deepEqual([p.e, p.s, p.sd], [31.51, 30.51, '20251007']); perto(p.res, -1, 0.001); assert.ok(P('PETR4', '20250924')[2] >= 32.6); perto(sai(D.PETR4, p.i, 1).res, 1, 0.001);
  const w = um(R, 'WEGE3', '20240816'); assert.equal(w.e, 53.25); perto(w.e + 2 * w.r, 57.95, 0.001); assert.equal(w.sd, '20241211'); perto(w.res, 2, 0.001);
  const g = um(R, 'PETR4', '20261013'); assert.deepEqual([g.e, g.s, g.sd, P('PETR4', '20261026')[1]], [56.85, 54.73, '20261026', 51.2]); perto(-g.res, 2.7);
  assert.equal(um(R, 'VALE3', '20251201').sd, '20251204'); assert.equal(um(R, 'VALE3', '20251029').res > 0, true);
  assert.deepEqual([200 * 0.2 * 2, 4 * 100, 4 * 100 * 12], [80, 400, 4800]); assert.ok(2 * 4 > tot(A));
  diz('98 centavos', '102 ações', '56,85', '54,73', '51,20', '2,7 vezes o risco', '80 reais', '400 reais', '4.800');
});
