'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-retracao', A = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), FALA = A.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...s) => { for (const x of s) assert.ok(FALA.includes(x), 'a fala não traz: ' + x); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. Dividendo não é descontado. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, mediana = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const ix = (t, d) => { const i = D[t].findIndex((x) => x[0] === d); assert.ok(i >= 0, t + ' ' + d); return i; }, P = (t, d) => B3[t][ix(t, d)];
/* Topos e fundos alternados pela regra dos n vizinhos (a mesma do confere.cjs do curso): [índice, +1 topo / −1 fundo, preço]. */
function pivos(v, n) {
  const p = [], z = [];
  for (let i = n; i < v.length - n; i++) { const w = v.slice(i - n, i + n + 1); if (w.every((x, j) => j === n || x[2] < v[i][2])) p.push([i, 1, v[i][2]]); if (w.every((x, j) => j === n || x[3] > v[i][3])) p.push([i, -1, v[i][3]]); }
  for (const q of p) { const u = z.at(-1); if (u && u[1] === q[1]) { if ((q[2] - u[2]) * q[1] > 0) z[z.length - 1] = q; } else z.push(q); }
  return z;
}
/* Ordem de compra parada na retração r, só depois de o topo B estar confirmado (5 candles) e sem o preço ter passado pelo nível antes.
 * Alvo: topo B. Stop: abaixo de A. No dia da compra só o stop vale. Salto de abertura executa na abertura.
 * Gatilho: depois do toque, o primeiro candle que supera a máxima do anterior; stop na menor mínima até a véspera
 * (no dia da entrada conta como perda se abriu acima do stop e furou, como no capítulo 3). */
function testa(r) {
  const toque = [], gat = [];
  for (const [t, v] of Object.entries(D)) {
    const z = pivos(v, 5);
    for (let k = 1; k < z.length; k++) {
      if (z[k][1] !== 1) continue; const a = z[k - 1][2], Bi = z[k][0], b = z[k][2], lv = b - r * (b - a), s = Bi + 6;
      if (s >= v.length || v.slice(Bi + 1, s).some((x) => x[3] <= lv || x[2] > b)) continue;
      let e = -1; for (let j = s; j < v.length; j++) { if (v[j][2] > b) break; if (v[j][3] <= lv) { e = j; break; } } if (e < 0) continue;
      const sai = (i, px, st, parada) => {
        if (!parada && v[i][3] < st && v[i][1] > st) return { r: (st / px - 1) * 100 };
        for (let j = i; j < v.length; j++) { if ((j > i || parada) && v[j][3] < st) return { r: (Math.min(st, v[j][1]) / px - 1) * 100, fim: v[j][0], p: Math.min(st, v[j][1]) }; if (j > i && v[j][2] >= b) return { r: (Math.max(b, v[j][1]) / px - 1) * 100, fim: v[j][0] }; }
        return null;
      };
      const pl = Math.min(lv, v[e][1]), x = sai(e, pl, a, true); if (!x) continue;
      const o = { t, d: v[e][0], lv, px: pl, a, b, ...x, g: null }; toque.push(o);
      let low = v[e][3];
      for (let j = e + 1; j < v.length; j++) {
        if (v[j][2] > v[j - 1][2]) { const px = Math.max(v[j][1], v[j - 1][2] + 0.01); if (low < a || px >= b) break; o.g = { d: v[j][0], px, st: low, ...sai(j, px, low, false) }; gat.push(o); break; }
        low = Math.min(low, v[j][3]); if (low < a || v[j][2] > b) break;
      }
    }
  }
  return { toque, gat };
}
const ganhos = (v) => v.filter((x) => x > 0).length, perdas = (v) => v.filter((x) => x <= 0), pct = (a, n) => Math.round((a / n) * 100);

test('formato: 30 minutos, blocos, 4 perguntas, fontes, JSON em dia e sem travessão', () => {
  const n = A.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0);
  assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join()); assert.ok(total >= 25700 && total <= 27500, total); assert.ok(total / 14.2 >= 1800, total / 14.2 + ' s');
  const q = A.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(A.fontes.length >= 6);
  assert.equal(le(`src/studies/videoaulas/${ID}.json`), G.montar(ID)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of A.blocos) for (const f of b.f) { if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11)); if (f.t.k === 'lis') assert.ok(f.t.i.length <= 6 && f.t.i.every((x) => x.length <= 52), f.t.i.join()); }
});
test('ordem parada no nível contra o acaso', () => {
  for (const [r, n, taxa, res] of [[0.382, 22, 59, 0.53], [0.45, 31, 52], [0.5, 32, 50, -0.01], [0.55, 40, 43], [0.618, 48, 29, -0.63], [0.7, 63, 27], [0.786, 65, 22, 0.39]]) {
    const v = testa(r).toque.map((x) => x.r); assert.deepEqual([v.length, pct(ganhos(v), v.length)], [n, taxa], 'nível ' + r); if (res !== undefined) perto(media(v), res);
  }
  assert.deepEqual([0.382, 0.5, 0.618, 0.786].map((r) => Math.round((1 - r) * 100)), [62, 50, 38, 21]);
  diz('22 casos, com 59 em cada 100', 'O acaso daria 62', '32 casos, 50 em cada 100', '65 casos e 22 em cada 100', '48 casos: só 29 chegaram', '52, 43 e 27', 'mais 0,53', 'menos 0,01', 'menos 0,63', 'mais 0,39');
});
test('toque contra gatilho', () => {
  for (const [r, nt, gt, ng, gg, pt, pg, mt, mg] of [[0.5, 32, 16, 28, 9, -6.24, -2.15, -0.01, 0.45], [0.618, 48, 14, 35, 7, -4.37, -2.42, -0.63, -0.45]]) {
    const o = testa(r), a = o.toque.map((x) => x.r), b = o.gat.map((x) => x.g.r);
    assert.deepEqual([a.length, ganhos(a), b.length, ganhos(b)], [nt, gt, ng, gg]); perto(media(perdas(a)), pt); perto(media(perdas(b)), pg); perto(media(a), mt); perto(media(b), mg);
    if (r === 0.5) perto(media(o.gat.map((x) => x.r)), 0.33);
  }
  assert.deepEqual([32 - 28, 48 - 35], [4, 13]);
  diz('32 casos e 16 ganhos', 'ganhou só 9', '6,24', '2,15', 'mais 0,45', '14 ganhos em 48', '7 em 35', '4,37 contra 2,42', 'menos 0,63 e menos 0,45', 'quatro casos assim na metade e treze', 'mais 0,33');
});
test('profundidade, tempo e alternância', () => {
  /* n = 3: a profundidade só conta depois de C confirmado; fora quem já tinha superado B na confirmação. */
  const o = []; for (const v of Object.values(D)) { const z = pivos(v, 3); for (let k = 2; k < z.length; k++) { const [a, b, c] = [z[k - 2], z[k - 1], z[k]]; if (b[1] !== 1 || c[2] <= a[2] || c[2] >= b[2] || v.slice(c[0] + 1, c[0] + 4).some((x) => x[2] > b[2])) continue; for (let j = c[0] + 4; j < v.length; j++) { const fim = v[j][3] < c[2] ? 'perde' : v[j][2] > b[2] ? 'topo' : null; if (fim) { o.push({ r: (b[2] - c[2]) / (b[2] - a[2]), topo: fim === 'topo', tc: (c[0] - b[0]) / (b[0] - a[0]) }); break; } } } }
  const g = (f) => { const x = o.filter(f); return [x.filter((y) => y.topo).length, x.length]; };
  assert.deepEqual([g(() => true), g((x) => x.r < 0.382), g((x) => x.r >= 0.382 && x.r < 0.618), g((x) => x.r >= 0.618)], [[46, 96], [11, 18], [11, 31], [24, 47]]);
  assert.equal(o.filter((x) => x.tc > 1).length, 24); assert.equal(mediana(o.map((x) => x.tc)), 0.5);
  diz('96 correções', '46 das 96', '11 de 18', '11 de 31', '24 de 47', 'metade do tempo', 'Em 24 delas');
  /* Alternância: duas correções seguidas em fundos ascendentes (n = 5). */
  const al = []; for (const v of Object.values(D)) { const z = pivos(v, 5); let ant = null; for (let k = 2; k < z.length; k++) { const [a, b, c] = [z[k - 2], z[k - 1], z[k]]; if (b[1] !== 1) continue; const r = (b[2] - c[2]) / (b[2] - a[2]); if (c[2] <= a[2] || r <= 0) { ant = null; continue; } if (ant !== null) al.push([ant, r]); ant = r; } }
  const f = al.filter((x) => x[0] >= 0.5), rasa = al.filter((x) => x[0] < 0.5), n = (v) => v.filter((x) => x[1] < 0.5).length;
  assert.deepEqual([n(f), f.length, n(rasa), rasa.length], [15, 36, 4, 10]); diz('15 de 36', '4 de 10');
});
test('casos reais falados', () => {
  assert.deepEqual([P('PETR4', '20250609')[3], P('PETR4', '20250623')[2], P('PETR4', '20250630')[3]], [28.86, 33.34, 31.1]); perto((33.34 - 31.1) / (33.34 - 28.86), 0.5);
  assert.equal(D.PETR4.slice(ix('PETR4', '20250630') + 1).findIndex((x) => x[3] < 31.1) + 1, 14);
  perto((55.67 - 52.21) / (55.67 - 48.77), 0.5, 0.002); assert.equal(D.VALE3.slice(ix('VALE3', '20250430') + 1).findIndex((x) => x[2] > 55.67) + 1, 9);
  for (const [a, m] of [[67.72, 79.67], [64.13, 77.875], [49.72, 70.67]]) perto(91.62 - 0.5 * (91.62 - a), m);
  assert.deepEqual([P('VALE3', '20251212')[3], P('VALE3', '20251121')[3], P('VALE3', '20250625')[3], P('VALE3', '20260212')[2]], [67.72, 64.13, 49.72, 91.62]);
  const M = testa(0.5), S = testa(0.618), de = (o, t, d) => o.toque.find((x) => x.t === t && x.d === d);
  const gg = de(M, 'GGBR4', '20260819'); perto(gg.lv, 23.465); assert.equal(gg.g.d, '20260821'); perto(gg.g.px, 22.44); perto(gg.g.st, 21.64); assert.ok(gg.g.r > gg.r); perto((21.64 / gg.px - 1) * 100, -7.8, 0.05); assert.equal(P('GGBR4', '20261005')[2], 27.13);
  const we = de(S, 'WEGE3', '20260108'); perto(we.lv, 45.76); assert.equal(we.g.d, '20260112'); perto(we.g.px, 46.39); perto(we.g.st, 45.66); perto(we.r, 10.85); perto(we.g.r, -1.57); assert.equal(ix('WEGE3', '20260116') - ix('WEGE3', '20260112'), 4);
  const va = de(M, 'VALE3', '20260306'); perto(va.lv, 79.67); perto(va.r, -15, 0.005); assert.equal(va.g.d, '20260310'); perto(va.g.px, 80.16); perto(va.g.st, 76.55); perto(va.g.p, 74.17); perto(va.g.r, -7.47);
  assert.equal(va.p, 67.72);
  diz('28,86', '33,34', '31,10', 'catorze pregões', 'nove pregões', '79,67', '77,88', '70,67', '23,47', '22,44', '21,64', '46,39', '45,66', '80,16', '74,17', 'quase 11 por cento', 'com 15 por cento');
});
test('stop por retração de 62% na Vale', () => {
  const v = D.VALE3, i0 = ix('VALE3', '20251212'); let H = 0, st = 67.72, saiu = null; const marcas = {};
  for (let j = i0; j < v.length; j++) { if (j > i0 && v[j][3] <= st) { saiu = v[j][0]; break; } if (v[j][2] > H) { H = v[j][2]; st = Math.max(st, H - 0.618 * (H - 67.72)); marcas[H] = st; } }
  assert.equal(saiu, '20260309'); perto(marcas[75.99], 70.88); perto(marcas[87.49], 75.27); perto(marcas[91.62], 76.85); perto(91.62 - 76.85, 14.77); assert.equal(P('VALE3', '20260219')[3], 82.33);
  diz('75,99', '70,88', '87,49', '75,27', '76,85', 'quase 15 reais', '82,33');
});
test('contas de papel e do mini-índice', () => {
  for (const [r, n] of [[0.382, 141236], [0.5, 141000], [0.618, 140764]]) perto(142000 - 2000 * r, n, 0.5);
  perto((33.34 - 31.1) / 4.48, 0.5); perto(36 - 6 * 0.618, 32.29); perto(50 - 3.82, 46.18); perto(50 - 6.18, 43.82); assert.equal((50 - 46) / 10, 0.4);
  perto((141050 - 140745) * 0.2, 61); assert.equal(Math.floor(250 / 61), 4); assert.equal(142000 - 141050, 950); assert.ok(950 / 305 > 3); perto((141000 - 139995) * 0.2, 201); assert.equal(Math.floor(250 / 201), 1); assert.ok(4 * (325 * 0.2) > 250);
  assert.ok(le('cursos/tecnica/08.md').includes('ou 33%') && le('cursos/tecnica/08.md').includes('ou 28%'));
  diz('141.050', '140.745', '305 pontos', '61 reais', '4 contratos', '950 pontos', '1.005 pontos', '201 reais', '3,82', '6,18', '32,29');
});
