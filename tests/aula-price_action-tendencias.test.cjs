'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-tendencias', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Diário até 18/12/2026, ajustado pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d), IX = (a, d) => B3[a].findIndex((x) => x[0] === d);
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, pc = (a, b) => (100 * a) / b, E = 1e-9;
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const PT = (x, n = 2) => x.toFixed(n).replace('.', ',');
const series = Object.values(D);
/** Média do tamanho (máxima menos mínima) dos n candles que terminam em fim − 1. */
const amp = (v, fim, n = 20) => { let s = 0; for (let q = fim - n; q < fim; q++) s += v[q][2] - v[q][3]; return s / n; };
const mm20 = (v, i) => media(v.slice(i - 19, i + 1).map((x) => x[4]));
const soma = (v) => v.reduce((a, b) => a + b, 0);

test('30 minutos ou mais, 16 blocos no limite, 4 perguntas, fontes, JSON em dia', () => {
  const seg = aula.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.3; assert.ok(seg >= 1800, seg / 60 + ' min');
  assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); for (const b of aula.blocos) assert.ok(V.texto(b).length <= 1750, b.t);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const src = le(`cursos/videoaulas/${ID}.cjs`); assert.ok(!src.includes('—') && !JSON.stringify(aula).includes('—'), 'travessão');
  for (const b of aula.blocos) for (const f of b.f) if (f.t && f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11));
});

test('cem arrancadas: esperar o recuo contra comprar na hora', () => {
  const todas = [];
  for (const v of series) { let ult = -99; for (let i = 25; i < v.length - 15; i++) {
    const C = v[i][4], a = amp(v, i - 2);
    if (!(C > v[i - 1][4] && v[i - 1][4] > v[i - 2][4] && v[i - 2][4] > v[i - 3][4] && C - v[i - 3][4] >= 2 * a) || i - ult <= 10) continue;
    ult = i; const nivel = C - a; let j = 0; for (let q = i + 1; q <= i + 5; q++) if (v[q][3] <= nivel) { j = q; break; }
    todas.push({ j, hora: 100 * (v[i + 10][4] / C - 1), limite: j ? 100 * (v[i + 10][4] / Math.min(nivel, v[j][1]) - 1) : null });
  } }
  const sem = todas.filter((x) => !x.j), com = todas.filter((x) => x.j);
  assert.deepEqual([todas.length, sem.length, com.length], [100, 44, 56]);
  perto(media(sem.map((x) => x.hora)), 2.39); perto(media(com.map((x) => x.hora)), -1.46); perto(media(com.map((x) => x.limite)), 0.73); perto(media(todas.map((x) => x.hora)), 0.23);
  assert.deepEqual([Math.round(soma(todas.map((x) => x.hora))), Math.round(soma(com.map((x) => x.limite)))], [23, 41]);
  const base = []; for (const v of series) for (let i = 25; i < v.length - 15; i++) base.push(100 * (v[i + 10][4] / v[i][4] - 1)); perto(media(base), 0.42);
  diz('Achei 100', 'Em 44 das 100', '2,39 por cento', 'As outras 56', 'perdiam 1,46', '0,23 por cento', 'rendeu 0,42', 'mais 0,73');
});

test('microcanal: superar o topo em 5 pregões depois da primeira quebra', () => {
  const conta = (a, b) => { let n = 0, h = 0; for (const v of series) { let s = 0; for (let i = 21; i < v.length; i++) {
    if (v[i][3] > v[i - 1][3]) { s++; continue; }
    if (s >= a && s <= b && i + 10 < v.length) { n++; const t = Math.max(...v.slice(i - s - 1, i + 1).map((x) => x[2])); if (v.slice(i + 1, i + 6).some((x) => x[2] > t)) h++; }
    s = 0;
  } } return [n, h, Math.round(pc(h, n))]; };
  assert.deepEqual(conta(5, 99), [99, 65, 66]); assert.deepEqual(conta(3, 4), [206, 124, 60]); assert.deepEqual(conta(1, 2), [693, 380, 55]);
  diz('99 microcanais', 'em 65', '66 em cada 100', 'foram 55', 'três ou quatro, 60');
});

test('toque na média de 20 depois de muitos candles acima', () => {
  const conta = (a, b, folga) => { let n = 0, h10 = 0, h20 = 0; for (const v of series) { let s = 0; for (let i = 19; i < v.length; i++) {
    if (v[i][3] > mm20(v, i)) { s++; continue; }
    if (s >= a && s <= b && i + 20 < v.length) { n++; const t = Math.max(...v.slice(i - s, i + 1).map((x) => x[2])) * folga; if (v.slice(i + 1, i + 11).some((x) => x[2] > t)) h10++; if (v.slice(i + 1, i + 21).some((x) => x[2] > t)) h20++; }
    s = 0;
  } } return { n, h10, h20, p: Math.round(pc(h20, n)) }; };
  const muito = conta(20, 999, 1), pouco = conta(1, 4, 1);
  assert.deepEqual([muito.n, muito.h10, muito.h20, muito.p, pouco.p], [30, 8, 15, 50, 65]);
  assert.deepEqual([conta(20, 999, 0.99).p, conta(1, 4, 0.99).p], [63, 79]);
  diz('30 casos', 'em 8 deles', 'em 15 em vinte', '65 de cada 100', 'em 50', '63 contra 79');
});

test('dia seguinte ao dia limpo', () => {
  const tipo = (x) => { const [, o, h, l, c] = x, r = h - l; if (!r) return ''; const a = (o - l) / r, f = (c - l) / r; return a <= 0.2 + E && f >= 0.8 - E ? 'alta' : a >= 0.8 - E && f <= 0.2 + E ? 'baixa' : ''; };
  const r = { alta: [0, 0, 0], baixa: [0, 0, 0], todos: [0, 0, 0] };
  for (const v of series) for (let i = 50; i < v.length - 1; i++) { if (v[i][2] === v[i][3]) continue; for (const k of ['todos', tipo(v[i])]) if (k) { r[k][0]++; if (v[i + 1][4] > v[i][4]) r[k][1]++; if (tipo(v[i + 1])) r[k][2]++; } }
  assert.deepEqual([r.alta[0], r.baixa[0]], [354, 389]);
  assert.deepEqual(['alta', 'baixa', 'todos'].map((k) => Math.round(pc(r[k][1], r[k][0]))), [47, 52, 50]);
  assert.deepEqual(['alta', 'baixa', 'todos'].map((k) => Math.round(pc(r[k][2], r[k][0]))), [19, 17, 18]);
  diz('354 casos', 'Só 47 em cada 100', 'Um dia qualquer dá 50', '52 fecharam acima', '19 de cada 100', '17 depois de baixa', 'contra 18');
});

test('clímax: candle com o dobro do tamanho depois de subir 5 por cento', () => {
  const conta = (f) => { let n = 0, s = 0, t = 0; const m = []; for (const v of series) for (let i = 30; i < v.length - 10; i++) { if (!f(v, i)) continue; n++; if (v[i + 10][4] > v[i][4]) s++; if (v.slice(i + 1, i + 11).some((x) => x[2] > v[i][2])) t++; m.push(100 * (v[i + 10][4] / v[i][4] - 1)); } return { n, s, t, m: media(m) }; };
  const c = conta((v, i) => v[i][4] > v[i][1] && v[i][2] - v[i][3] >= 2 * amp(v, i) && v[i - 1][4] / v[i - 11][4] - 1 >= 0.05), d = conta(() => true);
  assert.deepEqual([c.n, c.s, c.t], [25, 13, 20]); assert.equal(Math.round(pc(c.s, c.n)), 52); assert.equal(Math.round(pc(d.s, d.n)), 53); perto(c.m, -0.7); perto(d.m, 0.37);
  diz('25 casos', '13 estavam acima', '52 em 100', '53 em 100', 'menos 0,70', 'mais 0,37', 'em 20 dos 25');
});

test('casos reais falados', () => {
  const ok = (l) => { for (const [a, d, c, x] of l) perto(P(a, d)[c], x); };
  const mais = (a, d, n) => B3[a][IX(a, d) + n], faixa = (a, de, ate) => B3[a].filter((x) => x[0] >= de && x[0] <= ate);
  const minima = (a, de, ate) => Math.min(...faixa(a, de, ate).map((x) => x[3])), maxima = (a, de, ate) => Math.max(...faixa(a, de, ate).map((x) => x[2]));
  /* quantas mínimas seguidas subiram depois de `de`, até `ate` */
  const fila = (a, de, ate) => { const v = faixa(a, de, ate); for (let i = 1; i < v.length; i++) assert.ok(v[i][3] > v[i - 1][3], a + ' ' + v[i][0]); return v.length - 1; };
  /* GGBR4: arrancada sem recuo */
  ok([['GGBR4', '20260824', 4, 22.14], ['GGBR4', '20260827', 4, 23.97]]);
  { const v = B3.GGBR4, i = IX('GGBR4', '20260827'); perto(v[i][4] - amp(v, i - 2), 23.13); }
  perto(minima('GGBR4', '20260828', '20260903'), 23.52); assert.equal(mais('GGBR4', '20260827', 5)[0], '20260903'); assert.equal(mais('GGBR4', '20260827', 10)[0], '20260911'); perto(P('GGBR4', '20260911')[4], 26.1); assert.ok(26.1 / 23.97 > 1.085 && 26.1 / 23.97 < 1.09);
  /* VALE3: arrancada sem recuo que virou, e com recuo que também virou */
  ok([['VALE3', '20260414', 4, 88.3], ['VALE3', '20260429', 4, 79.44], ['VALE3', '20261109', 4, 66.11], ['VALE3', '20261124', 4, 55.19]]);
  assert.equal(mais('VALE3', '20260414', 10)[0], '20260429'); assert.equal(Math.round(100 * (1 - 79.44 / 88.3)), 10);
  assert.equal(mais('VALE3', '20261109', 10)[0], '20261124'); assert.ok(P('VALE3', '20261110')[3] <= 64.33);
  /* VALE3: os dois microcanais */
  assert.equal(fila('VALE3', '20251121', '20251204'), 9); ok([['VALE3', '20251121', 3, 64.13], ['VALE3', '20251204', 2, 72.39], ['VALE3', '20251205', 3, 69.92]]);
  perto(maxima('VALE3', '20251208', '20251212'), 72.37); perto(P('VALE3', '20251211')[2], 72.37); perto(minima('VALE3', '20251208', '20251212'), 67.72);
  assert.equal(fila('VALE3', '20251212', '20251226'), 8); ok([['VALE3', '20251212', 3, 67.72], ['VALE3', '20251229', 2, 73.74], ['VALE3', '20251229', 3, 71.7], ['VALE3', '20260106', 2, 75.99]]);
  /* PETR4: 16 mínimas, quebra que não voltou ao topo no prazo, e o que veio depois */
  assert.equal(fila('PETR4', '20260107', '20260129'), 16); ok([['PETR4', '20260105', 3, 29.73], ['PETR4', '20260129', 2, 38.58], ['PETR4', '20260130', 3, 37.02], ['PETR4', '20260203', 2, 38.32], ['PETR4', '20260330', 2, 50.69]]);
  perto(maxima('PETR4', '20260202', '20260206'), 38.32); assert.ok(le('cursos/price_action/01.md').includes('50,69 em 30/03/2026'));
  /* clímax: WEGE3 e PETR4 */
  ok([['WEGE3', '20250424', 4, 48.59], ['WEGE3', '20250429', 2, 50.86], ['WEGE3', '20250509', 4, 41.79], ['PETR4', '20260121', 4, 33.43], ['PETR4', '20260204', 4, 37.52]]);
  assert.equal(mais('WEGE3', '20250424', 10)[0], '20250509'); assert.equal(mais('PETR4', '20260121', 10)[0], '20260204'); assert.equal(Math.round(100 * (37.52 / 33.43 - 1)), 12);
  /* BOVA11: toques na média */
  ok([['BOVA11', '20251205', 3, 153.73], ['BOVA11', '20251205', 4, 154.18], ['BOVA11', '20251205', 1, 161.29], ['BOVA11', '20251208', 4, 155.25], ['BOVA11', '20260924', 3, 180.87], ['BOVA11', '20261002', 2, 190]]);
  for (const d of ['20251205', '20260924']) { const v = D.BOVA11, i = v.findIndex((x) => x[0] === d); for (let q = i - 20; q < i; q++) assert.ok(v[q][3] > mm20(v, q)); assert.ok(v[i][3] <= mm20(v, i)); }
  assert.equal(B3.BOVA11.find((x) => x[0] > '20251205' && x[2] > P('BOVA11', '20251205')[2])[0], '20260114'); assert.equal(mais('BOVA11', '20260924', 6)[0], '20261002');
  /* GGBR4: força para baixo */
  ok([['GGBR4', '20260805', 4, 26.31], ['GGBR4', '20260805', 2, 26.44], ['GGBR4', '20260805', 3, 24.44], ['GGBR4', '20260811', 4, 24.16], ['GGBR4', '20260820', 3, 21.64]]);
  { const v = B3.GGBR4, i = IX('GGBR4', '20260805'), x = (v[i][2] - v[i][3]) / amp(v, i); assert.ok(x > 2.8 && x < 3.3); } assert.equal(mais('GGBR4', '20260805', 11)[0], '20260820'); perto(26.44 - 21.64, 4.8);
  diz(...[23.97, 23.13, 23.52, 26.1, 88.3, 79.44, 66.11, 64.33, 55.19, 64.13, 72.39, 72.37, 67.72, 73.74, 29.73, 38.32, 38.58, 50.69, 48.59, 41.79, 33.43, 37.52, 153.73, 180.87, 154.18, 155.25, 26.31, 24.16, 21.64].map((x) => PT(x)), 'quase 9 por cento', 'Nove mínimas', 'oito mínimas', 'dezesseis mínimas', 'quase 5 reais em onze pregões');
});

test('contas de mão em mini-índice, mini-dólar e ações', () => {
  assert.equal(130700 - 129950, 750); perto(750 * 0.2, 150); assert.equal(300 / 150, 2); perto(250 * 0.2, 50); assert.equal(300 / 50, 6); assert.equal(20 * 10, 200); assert.equal(300 / 1.5, 200); assert.equal(300 / 3, 100);
  diz('750 pontos', '150 reais por contrato', 'cabem 2', 'caberiam 6', '200 por contrato', 'são 200 ações', 'são 100');
});
