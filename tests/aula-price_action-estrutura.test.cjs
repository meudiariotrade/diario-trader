'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-estrutura', A = JSON.parse(le('src/studies/videoaulas/' + ID + '.json')), FALA = A.blocos.flatMap((b) => b.f.map((x) => x.d)).join(' ');
const diz = (...t) => { for (const s of t) assert.ok(FALA.includes(s), 'a fala não traz: ' + s); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const E = 1e-9, perto = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (v) => v.reduce((a, b) => a + b, 0) / v.length, parte = (v, f) => (100 * v.filter(f).length) / v.length;
const P = (a, d) => { const x = B3[a].find((q) => q[0] === d); assert.ok(x, a + ' ' + d); return x; }, ix = (a, d) => B3[a].findIndex((x) => x[0] === d), faixa = (a, de, ate) => B3[a].filter((x) => x[0] >= de && x[0] <= ate);

/** Topo ou fundo com três vizinhos de cada lado, como no capítulo. */
function marcas(L) {
  const t = [], f = [];
  for (let i = 3; i < L.length - 3; i++) { let a = 1, b = 1; for (let j = 1; j <= 3; j++) { if (L[i - j][2] >= L[i][2] - E || L[i + j][2] > L[i][2] + E) a = 0; if (L[i - j][3] <= L[i][3] + E || L[i + j][3] < L[i][3] - E) b = 0; } if (a) t.push(i); if (b) f.push(i); }
  return { t, f };
}
/** Estado no pregão d, só com pontos já confirmados: dois últimos topos e dois últimos fundos. */
function estado(L, p, d) {
  const t = p.t.filter((i) => i + 3 <= d).slice(-2), f = p.f.filter((i) => i + 3 <= d).slice(-2); if (t.length < 2 || f.length < 2) return null;
  const a = L[t[1]][2] > L[t[0]][2], b = L[f[1]][3] > L[f[0]][3]; return { e: a && b ? 'alta' : !a && !b ? 'baixa' : 'indef', T: L[t[1]][2], F: L[f[1]][3], ti: t[1], fi: f[1] };
}
const ATIVOS = Object.values(D).map((L) => ({ L, p: marcas(L) }));
/** Avanço sobre caminho nos w pregões que terminam em i, com sinal. */
const efic = (L, i, w) => { let s = 0; for (let j = i - w + 1; j <= i; j++) s += Math.abs(L[j][4] - L[j - 1][4]); return s ? (L[i][4] - L[i - w][4]) / s : 0; };

test('formato: 30 minutos ou mais, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  const n = A.blocos.map((b) => V.texto(b).length), tot = n.reduce((a, b) => a + b, 0);
  assert.ok(tot / 14.2 >= 1800 && tot >= 25700 && tot <= 27500, String(tot)); assert.ok(A.blocos.length >= 15 && A.blocos.length <= 17); n.forEach((x) => assert.ok(x >= 1450 && x <= 1750, String(x)));
  assert.equal(A.blocos.filter((b) => b.q).length, 4); assert.ok(A.fontes.length >= 5); assert.equal(le('src/studies/videoaulas/' + ID + '.json'), G.montar(ID));
  const tudo = JSON.stringify(A.blocos); assert.ok(!tudo.includes('—')); assert.ok(!/[+−-]\d+(,\d+)?R\b/.test(tudo));
  for (const b of A.blocos) for (const { t } of b.f) if (t.k === 'bar') { assert.ok(t.i.length <= 6); for (const [, v, s] of t.i) assert.ok(v >= 0 && s.length <= 11); }
});

test('casos da abertura, da eficiência e do dia em que o fundo cede', () => {
  assert.deepEqual([P('GGBR4', '20250430')[3], P('GGBR4', '20250507')[4], P('GGBR4', '20250610')[2]], [14.69, 14.61, 17.93]); assert.ok(17.93 - 14.61 > 3); diz('14,61', '14,69', '17,93', 'mais de 3 reais');
  assert.deepEqual([P('WEGE3', '20260422')[3], P('WEGE3', '20260429')[4], Math.min(...faixa('WEGE3', '20260429', '20260612').map((x) => x[3]))], [46.62, 44.1, 41.29]); diz('46,62', '44,10', '41,29');
  for (const [a, d] of [['GGBR4', '20250507'], ['WEGE3', '20260429']]) { const L = D[a], i = ix(a, d), s = estado(L, marcas(L), i - 1); assert.equal(s.e, 'alta'); assert.ok(L[i][4] < s.F); }
  const trecho = (a, de, ate) => { const c = faixa(a, de, ate).map((x) => x[4]); let s = 0; for (let i = 1; i < c.length; i++) s += Math.abs(c[i] - c[i - 1]); return { n: c.length - 1, s, av: c.at(-1) - c[0], alta: 100 * (c.at(-1) / c[0] - 1) }; };
  const w = trecho('WEGE3', '20260707', '20260804'), b = trecho('BOVA11', '20260807', '20260904'); assert.equal(w.n, 20); assert.equal(b.n, 20);
  perto(w.s, 17.08, 0.005); perto(w.av, 3.3, 0.005); perto(w.alta, 7.2); perto((100 * w.av) / w.s, 19, 0.5); perto(b.s, 24.99, 0.005); perto(b.av, 12.57, 0.005); perto(b.alta, 7.4); perto((100 * b.av) / b.s, 50, 0.5); diz('17,08', '3,30', '19 por cento', '7,2 por cento', '24,99', '12,57', '50 por cento', '7,4 por cento');
  assert.equal(2 + 1 + 3, 6); perto((100 * 4) / 6, 67, 0.5); diz('67 por cento. Se fosse');
  assert.deepEqual([P('VALE3', '20260209')[3], P('VALE3', '20260218')[4], P('VALE3', '20260225')[2], P('VALE3', '20260309')[3]], [84.63, 83.92, 90.33, 76.55]); assert.ok(90.33 > P('VALE3', '20260204')[2]); diz('83,92', '84,63', '90,33', '76,55');
});

test('o sorteio desenhado e a contagem de trechos com direção, real contra 200 sorteios', () => {
  const v = G.serie({ origem: 'VALE3', semente: 42 }).filter((x) => x[0] >= '20260302' && x[0] <= '20260429'); assert.equal(Math.round(v[0][4]), 66); assert.ok(v.at(-1)[4] > 83 && v.at(-1)[4] < 84); diz('De 66 a quase 84');
  const conta = (series) => { let n = 0, d = 0; for (const c of series) for (let i = 20; i < c.length; i++) { let s = 0; for (let j = i - 19; j <= i; j++) s += Math.abs(c[j] - c[j - 1]); n++; if (Math.abs(c[i] - c[i - 20]) / s >= 0.3) d++; } return (100 * d) / n; };
  const real = conta(Object.values(D).map((L) => L.map((x) => x[4])));
  const sorteio = (semente) => conta(Object.values(D).map((L) => { const r = L.slice(1).map((x, i) => x[4] / L[i][4]); let s = semente >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } const c = [100]; for (const q of r) c.push(c.at(-1) * q); return c; }));
  const s = Array.from({ length: 200 }, (_, i) => sorteio(i + 1));
  assert.equal(Math.round(real), 36); assert.equal(Math.round(media(s)), 34); assert.equal(Math.round(Math.min(...s)), 28); assert.equal(Math.round(Math.max(...s)), 39); diz('36 em cada 100', '34 em cada 100', 'com 28', 'com 39', '200 vezes');
});

test('depois de um mês em linha', () => {
  const alta = [], queda = [], todos = []; for (const { L } of ATIVOS) for (let i = 20; i + 20 < L.length; i++) { const e = efic(L, i, 20), r = L[i + 20][4] > L[i][4] + E; todos.push(r); if (e >= 0.4) alta.push(r); if (e <= -0.4) queda.push(r); }
  assert.deepEqual([alta, todos, queda].map((v) => Math.round(parte(v, Boolean))), [55, 53, 67]); diz('em 55 por cento dos casos', 'qualquer, 53', 'em 67 por cento dos casos');
});

test('estado pela regra: quanto tempo em cada um e o que veio 20 pregões depois', () => {
  const o = { alta: [], baixa: [], indef: [] }, todos = []; for (const { L, p } of ATIVOS) for (let d = 50; d + 20 < L.length; d++) { const s = estado(L, p, d); if (!s) continue; const r = 100 * (L[d + 20][4] / L[d][4] - 1); o[s.e].push(r); todos.push(r); }
  assert.equal(todos.length, 4038); assert.deepEqual(['alta', 'baixa', 'indef'].map((k) => Math.round((100 * o[k].length) / todos.length)), [34, 31, 35]);
  const up = (v) => parte(v, (x) => x > E); perto(up(o.alta), 54.5); perto(up(o.baixa), 55); perto(up(o.indef), 51.6); perto(up(todos), 53.6); perto(media(o.alta), 0.6); perto(media(o.baixa), 1.5); perto(media(o.indef), 0.6); perto(media(todos), 0.9);
  diz('34 por cento em alta, 31 em baixa e 35 indefinido', '54,5 por cento', 'Depois de um dia em baixa, 55', '51,6', 'mais 0,6 por cento', 'mais 1,5', '4.038 dias', '53,6 por cento', '0,9 por cento');
});

test('quebra do último fundo numa alta: estado depois, preço depois e o que veio primeiro', () => {
  const casos = [], base = { 10: [], 20: [] };
  for (const { L, p } of ATIVOS) { let usado = -1; for (let d = 50; d < L.length; d++) { for (const h of [10, 20]) if (d + h < L.length) base[h].push(100 * (L[d + h][4] / L[d][4] - 1)); const s = estado(L, p, d - 1); if (!s || s.e !== 'alta' || s.fi === usado || !(L[d][4] < s.F - E)) continue; usado = s.fi; casos.push({ L, p, d, s }); } }
  assert.equal(casos.length, 54);
  const depois = (h) => casos.filter((c) => c.d + h < c.L.length), ret = (h) => depois(h).map((c) => 100 * (c.L[c.d + h][4] / c.L[c.d][4] - 1)), est = depois(20).map((c) => estado(c.L, c.p, c.d + 20).e);
  assert.deepEqual(['alta', 'indef', 'baixa'].map((k) => est.filter((e) => e === k).length), [12, 19, 21]); assert.equal(depois(10).length, 52); diz('54 vezes', 'Em 12, já era alta', 'Em 19, indefinido', 'Em 21, baixa', '52 delas');
  const up = (v) => Math.round(parte(v, (x) => x > E)); assert.deepEqual([up(ret(10)), up(base[10]), up(ret(20)), up(base[20])], [42, 53, 56, 54]); perto(media(ret(10)), -0.4); perto(media(base[10]), 0.4); diz('em 42 por cento das vezes', 'Num dia qualquer, 53', 'menos 0,4 por cento', 'mais 0,4', '56 contra 54');
  let volta = 0, cai = 0; for (const { L, d, s } of casos) { const topo = Math.max(...L.slice(s.fi, d + 1).map((x) => x[2]), s.T), dist = topo - L[d][4]; for (let q = d + 1; q < L.length; q++) { if (L[q][4] > topo) { volta++; break; } if (L[q][4] < L[d][4] - dist) { cai++; break; } } }
  assert.deepEqual([volta, cai], [27, 22]); diz('49 casos com desfecho', 'ao topo em 27', 'distância em 22');
});

test('faixa de 60 pregões: borda de cima contra borda de baixo, com e sem dias repetidos', () => {
  const conta = (salto) => { const g = { cima: [], baixo: [] }; for (const { L } of ATIVOS) { let livre = 0; for (let d = 60; d + 10 < L.length; d++) { if (Math.abs(efic(L, d, 59)) > 0.1 || d < livre) continue; if (salto) livre = d + salto; const w = L.slice(d - 59, d + 1), hi = Math.max(...w.map((x) => x[2])), lo = Math.min(...w.map((x) => x[3])), pos = (L[d][4] - lo) / (hi - lo), r = 100 * (L[d + 10][4] / L[d][4] - 1); if (pos < 1 / 3) g.baixo.push(r); else if (pos > 2 / 3) g.cima.push(r); } } return g; };
  const base = []; for (const { L } of ATIVOS) for (let d = 60; d + 10 < L.length; d++) base.push(L[d + 10][4] > L[d][4] + E);
  const up = (v) => Math.round(parte(v, (x) => x > E)), a = conta(0), b = conta(10);
  assert.deepEqual([up(a.cima), up(a.baixo), up(b.cima), up(b.baixo), Math.round(parte(base, Boolean))], [41, 55, 45, 49, 53]); assert.deepEqual([b.cima.length, b.baixo.length], [51, 71]); perto(media(b.cima), -1.1); perto(media(b.baixo), 0.5);
  diz('em 41 por cento das vezes', 'de baixo, 55', 'caiu para 49 por cento', 'ficou em 45', 'qualquer, 53', 'menos 1,1 por cento', 'mais 0,5', '51 e 71 casos');
  for (const [a2, de, ate, c1, c2] of [['VALE3', '20250327', '20250410', 58.15, 52.78], ['PETR4', '20260820', '20260903', 44.32, 47.56], ['WEGE3', '20260610', '20260624', 42.39, 46.61], ['VALE3', '20261008', '20261023', 67.64, 61.9]]) { assert.deepEqual([P(a2, de)[4], P(a2, ate)[4], ix(a2, ate) - ix(a2, de)], [c1, c2, 10]); }
  assert.equal(P('VALE3', '20250224')[2], 58.57); assert.equal(P('WEGE3', '20260603')[3], 41.29); diz('58,15', '58,57', '52,78', '44,32', '47,56', '42,39', '46,61', '67,64', '61,90');
});

test('obstáculo e stop: os quatro casos e as contas em reais', () => {
  const caso = (a, d, teto, stop) => { const L = B3[a], i = ix(a, d), c = L[i][4]; const k = L.findIndex((y, j) => j > i && (y[3] < stop || y[2] >= teto)); return { c, n: k - i, teto: L[k][2] >= teto, abre: L[k][1], espaco: teto - c, risco: c - stop }; };
  const v = caso('VALE3', '20251110', 66.17, 56.54); assert.ok(v.teto && v.n === 3); perto(v.espaco, 0.96, 0.001); perto(v.risco, 8.67, 0.001); perto(v.risco / v.espaco, 9, 0.05); perto(v.espaco / v.risco, 0.11, 0.005);
  const p = caso('PETR4', '20260423', 50.24, 44.87); assert.ok(!p.teto && p.n === 13); perto(p.espaco, 2.47, 0.001); perto(p.risco, 2.9, 0.001); perto(p.espaco / p.risco, 0.85, 0.005);
  const v2 = caso('VALE3', '20250715', 57.12, 53.75); assert.ok(v2.teto && v2.n === 5); perto(v2.espaco, 3.21, 0.001); perto(v2.risco, 0.16, 0.001); perto(v2.espaco / v2.risco, 20, 0.1); assert.equal(Math.floor(200 / 0.16 + 1e-6), 1250); assert.ok(1250 * v2.c > 67000);
  const w = caso('WEGE3', '20260223', 54.53, 51.19); assert.ok(!w.teto && w.n === 2 && w.abre === 51.13); assert.ok(w.espaco / w.risco > 3); perto(w.risco, 0.78, 0.001); assert.equal(Math.floor(300 / 0.78), 384); perto(w.c - 51.13, 0.84, 0.001); perto(384 * 0.84, 322.56, 0.001);
  diz('65,21', '66,17', '56,54', '96 centavos', '8 reais e 67', 'três pregões depois', '47,77', '2,47', '2,90', 'treze pregões', '0,11 vez', '0,85 vez', '53,91', '53,75', '57,12', '16 centavos', '3 reais e 21', '1.250 ações', '67 mil', '51,97', '51,19', '54,53', '51,13', '384 ações', '322,56');
});

test('teto perto contra teto longe', () => {
  const g = { perto: [], longe: [] };
  for (const { L, p } of ATIVOS) { const visto = new Set(); for (let d = 50; d < L.length; d++) { const s = estado(L, p, d); if (!s || s.e !== 'alta') continue; const c = L[d][4]; if (!(c < s.T && c > s.F) || visto.has(s.ti + '.' + s.fi)) continue; visto.add(s.ti + '.' + s.fi); let r = null; for (let k = d + 1; k < L.length; k++) { if (L[k][3] < s.F - E) { r = [false, Math.min(s.F, L[k][1]) / c - 1]; break; } if (L[k][2] >= s.T - E) { r = [true, Math.max(s.T, L[k][1]) / c - 1]; break; } } if (r) g[s.T - c < c - s.F ? 'perto' : 'longe'].push({ ok: r[0], r: 100 * r[1], q: (s.T - c) / (c - s.F) }); } }
  const res = (v) => ({ n: v.length, ac: parte(v, (x) => x.ok), g: media(v.filter((x) => x.ok).map((x) => x.r)), p: media(v.filter((x) => !x.ok).map((x) => x.r)), m: media(v.map((x) => x.r)), q: media(v.map((x) => x.q)) });
  const a = res(g.perto), b = res(g.longe); assert.deepEqual([a.n, b.n, Math.round(a.ac), Math.round(b.ac)], [141, 94, 72, 31]);
  perto(a.g, 1.8); perto(a.p, -5); perto(a.m, -0.14, 0.006); perto(b.g, 4.7); perto(b.p, -2); perto(b.m, 0.05, 0.006); perto(a.q, 0.37, 0.006); perto(b.q, 5.67, 0.006);
  assert.equal(Math.round((100 * -a.p) / (a.g - a.p)), 74); assert.equal(Math.round((100 * -b.p) / (b.g - b.p)), 30);
  diz('141 casos', '94 casos', '72 por cento', 'só 31', '1,8 por cento', '5 por cento', 'menos 0,14 por cento', '4,7, perdeu 2', 'mais 0,05', '0,37 vez', '5,67 vezes', '74 por cento', '30 por cento');
});

test('contas de exemplo com o mini-índice e a ação', () => {
  assert.equal(300 * 0.2, 60); assert.equal(240 / 60, 4); assert.equal(600 * 0.2, 120); assert.equal(240 / 120, 2); assert.equal(200 * 0.2 * 4, 160); assert.equal(4 * 120, 480); assert.equal(400 * 0.2, 80); assert.equal(240 / 80, 3); assert.equal(300 / (60 - 55), 60);
  diz('300 pontos', '60 reais por contrato', '4 contratos', '600 pontos', 'cabem só 2', '160 reais', '480', 'cabem 60 ações');
});
