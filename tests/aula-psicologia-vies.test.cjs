'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'psicologia-vies', aula = require('../cursos/videoaulas/' + ID + '.cjs'), J = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = aula.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, b.q.e, ...b.q.o] : [])]).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length;
const parte = (x) => (100 * x.filter((v) => v > 0).length) / x.length, int = Math.round;

/* Séries com as bonificações ajustadas: [data, abertura, máxima, mínima, fechamento, volume]. */
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.filter((x) => x[0] <= '20261221').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5]]; })]));
const SERIES = Object.values(D), P = (a, d) => B3[a].find((x) => x[0] === d), ix = (a, d) => B3[a].findIndex((x) => x[0] === d), fecha = (a, d) => P(a, d)[4];

test('aula de vieses: 30 minutos, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const n = J.blocos.map((b) => V.texto(b).length); assert.ok(soma(n) / 14.2 >= 1800, soma(n) + ' letras'); assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' '));
  assert.equal(J.blocos.filter((b) => b.q).length, 4); assert.ok(J.fontes.length >= 4);
  assert.ok(!/—/.test(le(`cursos/videoaulas/${ID}.cjs`)));
  for (const b of aula.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) { assert.ok(x[1] >= 0, b.t); assert.ok(x[2].length <= 11, x[2]); }
});

/* Compra no fechamento; vira caso se um fechamento cair 5% antes de a máxima subir 5%. Espera 60 pregões pela volta. Um caso por vez por ativo. */
test('voltar ao preço pago: 65 casos, 44 voltaram, contra um dia comum', () => {
  const o = [], comum = [];
  for (const L of SERIES) {
    let e = 0;
    while (e < L.length - 1) {
      const p = L[e][4]; let j = -1; for (let i = e + 1; i < L.length; i++) { if (L[i][2] >= p * 1.05) break; if (L[i][4] <= p * 0.95) { j = i; break; } }
      if (j < 0) { e++; continue; } if (j + 60 >= L.length) break;
      const w = L.slice(j + 1, j + 61), k = w.findIndex((x) => x[2] >= p), low = Math.min(...w.slice(0, k < 0 ? 60 : k + 1).map((x) => x[3]));
      o.push({ volta: k >= 0, pior: low / p - 1, fim: w.at(-1)[4] / p - 1 }); e = j + (k < 0 ? 60 : k + 1);
    }
    for (let i = 0; i + 60 < L.length; i++) comum.push(L.slice(i + 1, i + 61).some((x) => x[2] >= L[i][4] / 0.95) ? 1 : 0);
  }
  const nv = o.filter((x) => !x.volta);
  assert.deepEqual([o.length, o.length - nv.length, nv.length, o.filter((x) => x.pior <= -0.1).length], [65, 44, 21, 32]);
  assert.equal(int((100 * 44) / 65), 68); assert.equal(int(100 * media(comum)), 71); perto(-100 * media(nv.map((x) => x.fim)), 12.7);
  diz('65 casos', 'em 44 deles', '68 em cada 100', '71 em cada 100', 'Em 32 dos 65', 'os 21 que não voltaram', '12,7 por cento');
});

test('longe da máxima de 120 pregões: dias e um caso por mergulho', () => {
  const ev = [], all = [], ep = [];
  for (const L of SERIES) { let dentro = false; for (let i = 120; i + 60 < L.length; i++) { const mx = Math.max(...L.slice(i - 120, i + 1).map((x) => x[2])), r = L[i + 60][4] / L[i][4] - 1; all.push(r); if (L[i][4] <= mx * 0.85) { ev.push(r); if (!dentro) { ep.push(r); dentro = true; } } if (L[i][4] > mx * 0.925) dentro = false; } }
  assert.deepEqual([int(parte(ev)), int(parte(all))], [59, 55]); perto(100 * media(ev), 3.4); perto(100 * media(all), 3.1, 0.06);
  assert.equal(ep.length, 20); assert.equal(int(parte(ep)), 60); perto(100 * media(ep), 2);
  diz('59 de cada 100', 'em 55', '3,4 por cento contra 3,1', 'sobram 20 casos', '60 em 100', 'média de 2 por cento');
});

/* Compra um fechamento a cada 10 pregões. "cedo": sai em +3%, perda segurada. "corta": sai em -3%, ganho segurado. Prazo de 60. */
test('disposição: 414 compras, acerto, tamanho, duração e pior caso', () => {
  const A = [], C = [];
  for (const L of SERIES) for (let i = 0; i + 60 < L.length; i += 10) {
    const p = L[i][4]; let a = null, c = null;
    for (let k = 1; k <= 60; k++) { const y = L[i + k]; if (!a && y[2] >= p * 1.03) a = { r: Math.max(y[1], p * 1.03) / p - 1, d: k }; if (!c && y[3] <= p * 0.97) c = { r: Math.min(y[1], p * 0.97) / p - 1, d: k }; }
    A.push(a || { r: L[i + 60][4] / p - 1, d: 60 }); C.push(c || { r: L[i + 60][4] / p - 1, d: 60 });
  }
  assert.equal(A.length, 414);
  const m = (x) => { const g = x.filter((y) => y.r > 0), q = x.filter((y) => y.r <= 0); return [int((100 * g.length) / x.length), media(g.map((y) => y.r)) * 100, media(q.map((y) => y.r)) * 100, media(g.map((y) => y.d)), media(q.map((y) => y.d)), media(x.map((y) => y.r)) * 100, Math.min(...x.map((y) => y.r)) * 100]; };
  const a = m(A), c = m(C);
  assert.deepEqual([a[0], c[0]], [84, 25]); perto(a[1], 3.1); perto(a[2], -9.6); perto(c[1], 14.9); perto(c[2], -3.2); perto(a[3], 12, 0.5); assert.equal(a[4], 60); perto(a[5], 1.1); perto(c[5], 1.3); perto(a[6], -28.2); perto(c[6], -11);
  diz('414', 'acerta 84 vezes em cada 100', 'só 25', '3,1 por cento', '9,6', '14,9', '3,2', 'duram 12 pregões', 'as perdedoras, 60', '1,1 por cento', '1,3 no', 'menos 28 por cento', 'menos 11');
});

test('recência: depois de alta ou queda de 8% em 20 pregões', () => {
  const g = { alta: [], queda: [], all: [] };
  for (const L of SERIES) for (let i = 20; i + 20 < L.length; i++) { const p = L[i][4] / L[i - 20][4] - 1, r = L[i + 20][4] / L[i][4] - 1; g.all.push(r); if (p >= 0.08) g.alta.push(r); if (p <= -0.08) g.queda.push(r); }
  assert.deepEqual([int(parte(g.alta)), int(parte(g.all)), int(parte(g.queda))], [51, 53, 61]); perto(100 * media(g.alta), -0.1); perto(100 * media(g.all), 0.8); perto(100 * media(g.queda), 2.2);
  assert.equal(int(100 * (fecha('ITUB4', '20261005') / fecha('ITUB4', '20260904') - 1)), 18);
  diz('51 de cada 100', 'menos 0,1 por cento', 'O dia comum deu 53 e mais 0,8', '61 em 100', 'média de 2,2 por cento', '18 por cento');
});

test('depois do tombo de 3%: outro tombo e direção em 10 pregões', () => {
  const t = [], todos = [], rt = [], ra = [];
  for (const L of SERIES) { const r = L.map((x, i) => (i ? x[4] / L[i - 1][4] - 1 : 0)); for (let i = 1; i + 10 < L.length; i++) { const rep = r.slice(i + 1, i + 11).some((x) => x <= -0.03) ? 1 : 0, f = L[i + 10][4] / L[i][4] - 1; todos.push(rep); ra.push(f); if (r[i] <= -0.03) { t.push(rep); rt.push(f); } } }
  assert.equal(t.length, 140); assert.deepEqual([int(100 * media(t)), int(100 * media(todos)), int(parte(rt)), int(parte(ra))], [36, 26, 50, 52]);
  const i = ix('GGBR4', '20250331'), r = (j) => B3.GGBR4[j][4] / B3.GGBR4[j - 1][4] - 1; perto(-100 * r(i), 4.3); assert.equal([...Array(10).keys()].filter((k) => r(i + 1 + k) <= -0.04).length, 2);
  diz('36 de cada 100', 'em 26', '50 de cada 100', 'No dia comum, 52', '4,3 por cento', 'mais dois dias', '140 casos');
});

test('condições em cima do rompimento: casos e resultado em 10 pregões', () => {
  const res = [[], [], [], [], []];
  for (const L of SERIES) for (let i = 50; i + 10 < L.length; i++) {
    const r = L[i + 10][4] / L[i][4] - 1; res[0].push(r);
    const c = [L[i][4] > Math.max(...L.slice(i - 20, i).map((x) => x[2])), L[i][4] > media(L.slice(i - 49, i + 1).map((x) => x[4])), L[i][5] > 1.5 * media(L.slice(i - 20, i).map((x) => x[5])), (L[i][4] - L[i][3]) / (L[i][2] - L[i][3] || 1) >= 0.75];
    for (let k = 0; k < 4 && c[k]; k++) res[k + 1].push(r);
  }
  assert.deepEqual(res.slice(1).map((x) => x.length), [310, 306, 102, 51]); assert.deepEqual([int(parte(res[1])), int(parte(res[4])), int(parte(res[0]))], [50, 45, 53]);
  assert.deepEqual([fecha('GGBR4', '20250609'), fecha('GGBR4', '20250624'), ix('GGBR4', '20250624') - ix('GGBR4', '20250609')], [17.76, 16.09, 10]); assert.deepEqual([fecha('ITUB4', '20260121'), fecha('ITUB4', '20260204'), ix('ITUB4', '20260204') - ix('ITUB4', '20260121')], [41.67, 44.62, 10]);
  diz('310 vezes', 'Com a média, 306', 'Com o volume, 102', '51.', 'em 50 de cada 100', 'em 45', 'O dia comum, em 53', '16,09', '44,62');
});

/* Martelo: sombra de baixo >= 2 x corpo, sombra de cima <= corpo, fechamento abaixo do de 5 pregões antes. */
test('martelo: 91 casos, 34 altas, contra os dias sem sinal', () => {
  const t = [0, 0, 0, 0];
  for (const L of SERIES) for (let i = 20; i + 5 < L.length; i++) { const [, o, h, l, c] = L[i], corpo = Math.abs(c - o), s = Math.min(o, c) - l >= 2 * corpo && h - Math.max(o, c) <= corpo && c < L[i - 5][4]; t[(s ? 0 : 2) + (L[i + 5][4] > c ? 0 : 1)]++; }
  assert.deepEqual(t.slice(0, 2), [34, 57]); assert.equal(int((100 * t[0]) / (t[0] + t[1])), 37); assert.equal(int((100 * t[2]) / (t[2] + t[3])), 53);
  diz('91 martelos', 'Em 34', 'Em 57', '53 de cada 100', 'em 37');
});

test('casos reais, contas em reais e números citados dos livros', () => {
  assert.deepEqual([fecha('VALE3', '20260825'), fecha('VALE3', '20260915'), P('VALE3', '20261123')[3]], [78.7, 74.6, 57.67]); assert.ok(78.7 / 57.67 > 4 / 3);
  assert.ok(B3.VALE3.filter((x) => x[0] > '20260915' && x[0] <= '20261221').every((x) => x[2] < 78.7), 'a Vale não voltou a 78,70'); assert.equal(int(100 * (1 - 74.6 / 78.7)), 5);
  assert.ok(1 - 16.79 / 23.08 > 0.25); assert.ok(P('GGBR4', '20260429')[2] >= 23.08);
  assert.deepEqual([fecha('VALE3', '20240102'), fecha('VALE3', '20240328'), fecha('WEGE3', '20250724'), fecha('WEGE3', '20251230')], [77.05, 60.83, 36.23, 48.51]);
  assert.ok(P('PETR4', '20260121')[2] >= 31.79 * 1.03); assert.equal(fecha('PETR4', '20260414'), 47.88); assert.equal(int(100 * (1 - fecha('PETR4', '20260626') / fecha('PETR4', '20260330'))), 23); assert.equal(Math.floor(23 / 3), 7); assert.ok(B3.PETR4.slice(ix('PETR4', '20260330') + 1, ix('PETR4', '20260330') + 61).every((x) => x[2] < 49.67 * 1.03));
  const c = (orc, pts) => Math.floor(orc / (pts * 0.2)); assert.deepEqual([c(120, 200), c(120, 300), 2 * 200 * 0.2, 2 * 300 * 0.2, 2 * 150 * 0.2], [3, 2, 80, 120, 60]);
  diz('78,70', '74,60', '57,67', 'mais de um terço', '16,79', '23,08', '47,88', '38,06', 'cabem 3 contratos', 'cabem 2', '60 reais', '120 reais', '85 por cento', '88 por cento', '20 por cento dos casos');
});
