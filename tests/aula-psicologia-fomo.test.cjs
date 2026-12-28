'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'psicologia-fomo', B3 = S.B3, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d);
const soma = (v) => v.reduce((a, b) => a + b, 0), media = (v) => soma(v) / v.length, cem = (n, t) => Math.round((n / t) * 100), meio = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const qtd = (risco, orc = 200) => Math.floor(orc / risco + 1e-9);

/** Rompimento: fechamento acima da maior máxima de 20 pregões, sem outro nos 10 anteriores. Stop: mínima de 10 pregões menos 1 centavo. */
const SINAIS = [];
for (const [t, v] of Object.entries(D)) { let ult = -99; for (let i = 20; i < v.length; i++) { const teto = Math.max(...v.slice(i - 20, i).map((x) => x[2])); if (v[i][4] <= teto) continue; if (i - ult > 10) { const e = v[i][4], st = Math.min(...v.slice(i - 9, i + 1).map((x) => x[3])) - 0.01; SINAIS.push({ t, v, i, d: v[i][0], teto, e, st, r: e - st, alvo: e + 2 * (e - st) }); } ult = i; } }
/** Sai no stop (ou na abertura, se já abriu abaixo), no alvo, ou no fechamento do pregão `fim`. No dia com os dois, vale o stop. */
function sai(v, i, st, alvo, fim) { for (let j = i + 1; j <= fim; j++) { const x = v[j]; if (x[3] <= st) return { px: Math.min(st, x[1]), j, w: 'stop' }; if (x[2] >= alvo) return { px: Math.max(alvo, x[1]), j, w: 'alvo' }; } return { px: v[fim][4], j: fim, w: 'prazo' }; }
const plano = (o) => sai(o.v, o.i, o.st, o.alvo, o.i + 40);
const F = SINAIS.filter((o) => o.i + 43 < o.v.length);
function atraso(k) {
  const q = { sobe: [], abaixo: 0, stop: 0, alvo: 0 };
  for (const o of F) {
    const meioCaminho = o.v.slice(o.i + 1, o.i + k + 1); if (meioCaminho.some((x) => x[3] <= o.st)) { q.stop++; continue; } if (meioCaminho.some((x) => x[2] >= o.alvo)) { q.alvo++; continue; }
    const c = o.v[o.i + k][4]; if (c <= o.e) { q.abaixo++; continue; }
    const p = plano(o), a = sai(o.v, o.i + k, o.st, o.alvo, o.i + 40), r2 = c - o.st;
    q.sobe.push({ pv: (p.px - o.e) / o.r, pd: qtd(o.r) * (p.px - o.e), av: (a.px - c) / r2, ad: qtd(r2) * (a.px - c), cheia: qtd(o.r) * (a.px - c), perda: qtd(o.r) * r2, dist: (c - o.e) / o.r });
  }
  return q;
}
const col = (q, k) => q.sobe.map((x) => x[k]);

test('aula do FOMO: 30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = soma(tam);
  assert.ok(tot >= 25900 && tot <= 27500 && tot / 14.2 >= 1800, tot + ' letras'); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/); for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') { assert.ok(t.i.length <= 6); for (const i of t.i) assert.ok(i.length <= 52, i); } }
});
test('atraso de 3 pregões: 45 operações contra o plano', () => {
  assert.equal(F.length, 95); const q = atraso(3);
  assert.deepEqual([q.sobe.length, q.abaixo, q.stop, q.alvo], [45, 44, 5, 1]); assert.equal(44 + 5 + 1, 50);
  perto(media(col(q, 'pv')), 0.39); perto(media(col(q, 'av')), 0.08); assert.deepEqual([Math.round(soma(col(q, 'pd'))), Math.round(soma(col(q, 'ad'))), Math.round(soma(col(q, 'cheia')))], [3482, 793, 535]);
  assert.deepEqual([col(q, 'pd').filter((x) => x > 0).length, col(q, 'ad').filter((x) => x > 0).length], [25, 24]); assert.equal(Math.round(meio(col(q, 'perda'))), 247); perto(meio(col(q, 'dist')), 0.25);
  diz('Foram 95 sinais', 'em 45 sinais', 'em média 0,39', 'O atrasado, 0,08', '3.482', '793', '25 contra 24', 'um quarto do risco', '535', '247 em vez de 200', 'Em 50 sinais', 'só uma operação em 95');
});
test('outros atrasos: 1, 2 e 5 pregões', () => {
  for (const [k, n, p, a] of [[1, 45, 0.23, 0.01], [2, 49, 0.37, 0.12], [5, 50, 0.52, 0.02]]) { const q = atraso(k); assert.equal(q.sobe.length, n); perto(media(col(q, 'pv')), p); perto(media(col(q, 'av')), a); }
  diz('o plano 0,23', 'o atrasado 0,01', 'em 49 casos: 0,37 contra 0,12', 'em 50 casos: 0,52 contra 0,02');
});
test('dias de disparada contra um dia qualquer', () => {
  const todos = []; for (const v of Object.values(D)) for (let i = 1; i + 10 < v.length; i++) { const c = v[i][4], depois = v.slice(i + 1, i + 11); todos.push({ alta: c / v[i - 1][4] - 1, dez: depois.some((y) => y[3] < c), um: depois[0][3] < c, metade: depois.some((y) => y[3] <= (v[i][2] + v[i][3]) / 2), acima: v[i + 10][4] > c, cinco: (v[i + 5][4] / c - 1) * 100 }); }
  const big = todos.filter((x) => x.alta >= 0.03), four = todos.filter((x) => x.alta >= 0.04), n = (a, k) => a.filter((x) => x[k]).length;
  assert.equal(big.length, 164); assert.equal(n(big, 'dez'), 154); assert.deepEqual([cem(154, 164), cem(n(todos, 'dez'), todos.length), cem(n(big, 'um'), 164), cem(n(todos, 'um'), todos.length)], [94, 94, 81, 81]);
  perto(n(big, 'metade') / 164, 0.75, 0.03); assert.deepEqual([cem(n(big, 'acima'), 164), cem(n(todos, 'acima'), todos.length)], [51, 52]);
  assert.equal(four.length, 64); perto(media(big.map((x) => x.cinco)), 0.55); perto(media(todos.map((x) => x.cinco)), 0.17); perto(media(four.map((x) => x.cinco)), -0.06);
  diz('Foram 164', 'Em 154', '94 em cada 100', 'foram 81', '3 de cada 4', '51 em cada 100', 'contra 52', '0,55', '0,17', 'em 64 casos', 'menos 0,06');
});
test('volta ao nível rompido, grupos e ordem no nível', () => {
  const L = SINAIS.filter((o) => o.i + 40 < o.v.length); assert.equal(L.length, 95);
  const voltou = (o) => o.v.slice(o.i + 1, o.i + 11).some((x) => x[3] <= o.teto), A = L.filter(voltou), N = L.filter((o) => !voltou(o)), vr = (o) => (plano(o).px - o.e) / o.r;
  assert.deepEqual([A.length, N.length], [76, 19]); perto(media(A.map(vr)), -0.08); perto(media(N.map(vr)), 0.65); assert.deepEqual([A.filter((o) => plano(o).w === 'stop').length, N.filter((o) => plano(o).w === 'stop').length], [40, 3]);
  /* dia comum: mesmo recuo percentual, em todos os dias do mesmo ativo */
  const comum = L.map((o) => { const dist = (o.e - o.teto) / o.e; let h = 0, n = 0; for (let i = 20; i + 40 < o.v.length; i++) { n++; if (o.v.slice(i + 1, i + 11).some((x) => x[3] <= o.v[i][4] * (1 - dist))) h++; } return h / n; });
  assert.deepEqual([Math.round(media(comum) * 100), cem(76, 95)], [79, 80]);
  const nivel = []; for (const o of A) { const j = o.v.findIndex((x, k) => k > o.i && x[3] <= o.teto), e = Math.min(o.teto, o.v[j][1]); const px = o.v[j][3] <= o.st ? Math.min(o.st, e) : sai(o.v, j, o.st, o.alvo, o.i + 40).px; nivel.push(qtd(e - o.st) * (px - e)); }
  const sinal = L.map((o) => qtd(o.r) * (plano(o).px - o.e));
  assert.deepEqual([nivel.length, nivel.filter((x) => x > 0).length, Math.round(soma(nivel))], [76, 28, 1142]); assert.deepEqual([sinal.filter((x) => x > 0).length, Math.round(soma(sinal))], [40, 1226]);
  diz('em 76', 'Não voltou em 19', '79 em cada 100, contra 80', 'menos 0,08', '0,65 positivo', 'só 3 pararam', 'foram 40', 'Entraram 76 operações, 28 no lucro, somando 1.142', '40 no lucro e 1.226');
});
test('entrada máxima: quantas vezes o limite foi passado', () => {
  const lim = (o) => o.e + o.r / 4; assert.equal(F.filter((o) => o.v[o.i + 1][1] > lim(o)).length, 3); assert.equal(F.filter((o) => o.v[o.i + 3][4] > lim(o)).length, 22);
  diz('só em 3', 'em 22');
});
test('casos reais e contas dos exemplos', () => {
  const ok = (l) => { for (const [a, d, c, v] of l) perto(P(a, d)[c], v); };
  const sinal = (t, d) => SINAIS.find((o) => o.t === t && o.d === d);
  ok([['GGBR4', '20241106', 1, 19], ['GGBR4', '20241106', 4, 19.96], ['GGBR4', '20241107', 2, 20.67], ['GGBR4', '20250102', 3, 17.76]]); perto((19.96 / P('GGBR4', '20241105')[4] - 1) * 100, 9.6, 0.05);
  const g = sinal('GGBR4', '20241106'); perto(g.st, 17.82); perto(g.r, 2.14); perto(g.r / 4, 0.535); perto(g.e + g.r / 4, 20.49); assert.equal(plano(g).w, 'stop'); assert.equal(g.v[plano(g).j][0], '20250102');
  /* mini-índice: R$ 0,20 o ponto, 2 contratos */
  assert.deepEqual([200, 600, 500, 300].map((p) => p * 0.2 * 2), [80, 240, 200, 120]); perto(120 / 200, 0.6); perto(1 / 1.6, 0.625); diz('80 reais para buscar 240', 'arrisca 200 para buscar 120', '0,6 vez o risco', 'quase 63 em cada 100');
  const w = sinal('WEGE3', '20240220'); ok([['WEGE3', '20240220', 4, 34.27], ['WEGE3', '20240223', 4, 35.98]]); perto(w.st, 32.49); perto(w.alvo, 37.83); assert.equal(w.v[plano(w).j][0], '20240312');
  assert.deepEqual([qtd(w.r), qtd(35.98 - w.st), Math.round(qtd(w.r) * 2 * w.r), Math.round(qtd(35.98 - w.st) * (w.alvo - 35.98))], [112, 57, 399, 105]); diz('112 ações e ganhou 399', 'só 57, e ganhou 105');
  const i = sinal('ITUB4', '20260121'); ok([['ITUB4', '20260121', 4, 41.67], ['ITUB4', '20260122', 1, 41.96], ['ITUB4', '20260126', 4, 44.15]]); perto(i.st, 39.06); perto(i.alvo, 46.89); assert.equal(i.v[plano(i).j][0], '20260129');
  perto((i.alvo - 44.15) / (44.15 - i.st), 0.54); assert.equal(qtd(i.r), 76); assert.equal(Math.round(76 * (44.15 - i.st)), 387); perto(i.r, 2.61); perto(i.e + i.r / 4, 42.32); assert.equal(Math.floor(76 / 3), 25); assert.equal(Math.round(25 * (44.15 - i.st)), 127);
  diz('No atraso, 0,54', '76 ações', '387 reais', 'perto de 42,32', '127 reais', 'Entrada máxima perto de 20,49');
  const v = sinal('VALE3', '20240924'); ok([['VALE3', '20240924', 4, 60.34], ['VALE3', '20240927', 4, 63.96], ['VALE3', '20241121', 4, 57.62]]); perto(v.st, 56.59); perto((60.34 / P('VALE3', '20240923')[4] - 1) * 100, 4.9, 0.05);
  assert.equal(v.v[plano(v).j][0], '20241121'); assert.deepEqual([Math.round(qtd(v.r) * (57.62 - 60.34)), Math.round(qtd(63.96 - v.st) * (57.62 - 63.96)), Math.round(qtd(v.r) * (57.62 - 63.96))], [-144, -171, -336]); diz('144 reais', 'mão menor, 171', 'teria sido 336');
  const p = sinal('PETR4', '20261002'); ok([['PETR4', '20261002', 4, 51.17], ['PETR4', '20261007', 4, 54.33], ['PETR4', '20261016', 2, 59.68]]); perto(p.st, 47.29); perto(p.alvo, 58.93); assert.equal(p.v[plano(p).j][0], '20261016'); perto((p.alvo - 54.33) / (54.33 - p.st), 0.65); diz('Ganhou 0,65');
  const b = sinal('BOVA11', '20260331'); ok([['BOVA11', '20260331', 4, 184.28], ['BOVA11', '20260406', 4, 184.56]]); perto(b.st, 171.58); assert.equal(b.v[plano(b).j][0], '20260519'); assert.equal(plano(b).w, 'stop'); perto((184.28 / P('BOVA11', '20260330')[4] - 1) * 100, 3, 0.1);
});
