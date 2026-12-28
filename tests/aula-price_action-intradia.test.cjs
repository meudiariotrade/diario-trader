/* Videoaula price_action-intradia: refaz toda conta e estatística falada. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-intradia', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
/* Mesmo período do capítulo (até 18/12/2026), ajustado pelas bonificações; dividendo não é descontado. [data, abertura, máxima, mínima, fechamento] */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (v) => v.reduce((a, b) => a + b, 0) / v.length, em100 = (n, t) => Math.round((100 * n) / t), pct = (v) => Math.round(100 * 100 * media(v)) / 100;
const P = (a, d) => { const x = B3[a].find((y) => y[0] === d); assert.ok(x, a + d); return x; }, ix = (a, d) => B3[a].findIndex((x) => x[0] === d);
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };

const mm = (k, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += k[j][4]; return s / n; };
/* tendência de alta da aula: fechamento acima da média de 50 e média de 20 acima da de 50 */
const alta = (k, i) => k[i][4] > mm(k, i, 50) && mm(k, i, 20) > mm(k, i, 50);
/* noDia: o stop já vale no dia da entrada. Saída no preço, ou na abertura se ela vier além. */
function roda(k, i, ent, stop, alvo, noDia) { for (let q = i; q < k.length; q++) { const [, o, h, l] = k[q]; if ((noDia || q > i) && l <= stop + E) return { g: false, q, s: q > i ? Math.min(stop, o) : stop }; if (h >= alvo - E) return { g: true, q, s: q > i ? Math.max(alvo, o) : alvo }; } return null; }

const minima = (k, de, ate) => Math.min(...k.slice(de, ate).map((x) => x[3]));

test('formato: 30 minutos ou mais, 4 perguntas, limite por bloco, JSON em dia e sem travessão', () => {
  assert.equal(JSON.stringify(aula), G.montar(ID)); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17);
  const n = aula.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0); for (const x of n) assert.ok(x >= 1450 && x <= 1750, String(x)); assert.ok(total >= 25900 && total / 14.2 >= 1800, String(total));
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4); assert.ok(!JSON.stringify(aula).includes('—'));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') for (const [, v] of f.t.i) assert.ok(v >= 0);
});


const A6 = Object.values(D), lado = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3', 'BOVA11'];
const amp = (k, i) => (k[i][2] - k[i][3]) / k[i - 1][4], vezes = (k, i) => { let s = 0; for (let j = i - 20; j < i; j++) s += amp(k, j); return amp(k, i) / (s / 20); };

test('os seis ativos e a abertura da Gerdau', () => {
  assert.deepEqual(Object.keys(D).sort(), [...lado].sort());
  assert.deepEqual(P('GGBR4', '20261023')[4], 25.22); assert.deepEqual(P('GGBR4', '20261026').slice(1, 5), [28.72, 28.72, 24, 25.45]);
  perto(100 * (28.72 / 25.22 - 1), 13.9, 0.05); perto(28.72 - 25.45, 3.27); assert.equal(Math.round(200 * 3.27), 654);
  diz('em 25,22', 'em 28,72', 'quase 14 por cento', 'até 24,00', 'terminou em 25,45', '3,27 abaixo', '200 ações', '654 reais');
});

test('máxima e mínima de ontem, com as linhas emprestadas de outros dias', () => {
  let n = 0, a = 0, b = 0, duas = 0, nada = 0;
  for (const k of A6) for (let i = 21; i < k.length; i++) { const x = k[i][2] >= k[i - 1][2] - E, y = k[i][3] <= k[i - 1][3] + E; n++; a += x; b += y; duas += x && y; nada += !x && !y; }
  assert.deepEqual([n, em100(a, n), em100(b, n), em100(duas, n), em100(nada, n)], [4326, 49, 48, 9, 13]);
  const alem = (lag, cima) => { let t = 0, f = 0; for (const k of A6) for (let i = 41; i < k.length; i++) { const j = i - lag, d = k[j - 1][cima ? 2 : 3] / k[j][1], o = k[i][1], L = o * d; if (cima ? !(d > 1 + E && k[i][2] >= L - E) : !(d < 1 - E && k[i][3] <= L + E)) continue; t++; f += cima ? k[i][4] > L + E : k[i][4] < L - E; } return [t, f]; };
  assert.deepEqual(alem(0, true), [1421, 675]); assert.deepEqual(alem(0, false), [1428, 676]);
  assert.deepEqual([em100(675, 1421), em100(676, 1428)], [48, 47]);
  const emp = (cima) => [5, 10, 20].map((l) => { const [t, f] = alem(l, cima); return em100(f, t); });
  assert.deepEqual([Math.min(...emp(true)), Math.max(...emp(true)), Math.min(...emp(false)), Math.max(...emp(false))], [47, 52, 49, 51]);
  diz('4.326 pregões', 'em 49 de cada 100', 'A mínima, em 48', 'no mesmo dia, em 9', 'em 13 o preço', 'Foram 1.421', 'Em 48 de cada 100', '47 a 52 de cada 100', '47 na mínima de ontem, entre 49 e 51');
});

test('como usar o nível: Petrobras e Gerdau', () => {
  assert.equal(P('PETR4', '20261015')[2], 58.09); assert.deepEqual(P('PETR4', '20261016').slice(1, 5).filter((_, i) => i !== 2), [57.66, 59.68, 59.68]);
  assert.equal(P('GGBR4', '20260820')[2], 22.43); assert.deepEqual([P('GGBR4', '20260821')[1], P('GGBR4', '20260821')[2], P('GGBR4', '20260821')[4]], [22.17, 22.83, 22.15]);
  perto(59.68 - 58.10, 1.58); perto(22.44 - 22.15, 0.29); perto(22.83 - 22.43, 0.40);
  diz('58,09', 'em 57,66', 'em 59,68', '22,43', 'em 22,17', 'até 22,83', 'fechamento, 22,15', '40 centavos', '58,10', '1,58 a favor', '22,44', '29 centavos');
});

test('gaps: fechamento no dia, até o terceiro pregão, direção e casos', () => {
  const g = [];
  for (const k of A6) for (let i = 50; i < k.length - 2; i++) {
    const C = k[i - 1][4], v = (k[i][1] - C) / C; if (Math.abs(v) <= E) continue;
    const fecha = (j) => (v > 0 ? k[j][3] <= C + E : k[j][2] >= C - E);
    g.push({ v, grande: Math.abs(v) + E >= 0.01, dia: fecha(i), tres: fecha(i) || fecha(i + 1) || fecha(i + 2) });
  }
  const G1 = g.filter((x) => x.grande);
  assert.deepEqual([g.length, G1.length], [3895, 658]);
  assert.deepEqual([em100(g.filter((x) => x.dia).length, g.length), em100(g.filter((x) => x.tres).length, g.length), em100(G1.filter((x) => x.dia).length, 658), em100(G1.filter((x) => x.tres).length, 658)], [66, 80, 30, 55]);
  let n = 0, c = 0; const lados = [[0, 0], [0, 0]]; let nf = 0, nfa = 0;
  for (const k of A6) for (let i = 50; i < k.length; i++) {
    const C = k[i - 1][4], v = (k[i][1] - C) / C, sobe = k[i][4] > k[i][1] + E; n++; c += sobe;
    if (Math.abs(v) + E < 0.01) continue; const t = lados[v > 0 ? 0 : 1]; t[0]++; t[1] += sobe;
    if (v > 0 && k[i][3] > C + E) { nf++; nfa += sobe; }
  }
  assert.deepEqual([em100(c, n), lados[0][0], em100(lados[0][1], lados[0][0]), lados[1][0], em100(lados[1][1], lados[1][0]), nf, em100(nfa, nf)], [50, 367, 47, 293, 57, 263, 62]);
  // tabela do capítulo
  const cap = le('cursos/price_action/11.md'); for (const t of ['81,5', '56,9', '29,8', '3906']) assert.ok(cap.replace(/(\d)\.(\d{3})/g, '$1$2').includes(t), t);
  diz('3.906 aberturas', 'em 81 de cada 100', 'em 57', 'em só 30', '3.895 aberturas', '66 de cada 100', 'quase 80', '658 gaps', '30 em cada 100', '55 até o terceiro', 'em 50 de cada 100', 'em 367 casos, 47', 'em 293 casos, 57', 'em 62 de cada 100');

  assert.equal(P('PETR4', '20250411')[4], 31.85); assert.deepEqual([P('PETR4', '20250414')[1], P('PETR4', '20250414')[3]], [32.6, 31.44]); perto(100 * (32.6 / 31.85 - 1), 2.4, 0.05);
  assert.equal(P('VALE3', '20250509')[4], 52.95); assert.deepEqual([P('VALE3', '20250512')[1], P('VALE3', '20250512')[3]], [54.56, 54.28]); perto(100 * (54.56 / 52.95 - 1), 3, 0.05);
  for (const x of B3.VALE3.filter((y) => y[0] >= '20250512' && y[0] <= '20250516')) assert.ok(x[3] > 52.95);
  perto(100 * (1 - 18.93 / 22.51), 15.9, 0.05); assert.equal(P('GGBR4', '20240418')[1], 18.93); perto(P('GGBR4', '20240418')[4], 22.51 / 1.2, 0.02); perto((100 * 910) / 130000, 0.7);
  assert.equal(P('PETR4', '20260407')[4], 48.51); assert.deepEqual([P('PETR4', '20260408')[1], P('PETR4', '20260408')[4], P('PETR4', '20260409')[2]], [44.7, 46.61, 48.55]); perto(100 * (1 - 44.7 / 48.51), 7.9, 0.05); perto(48.55 - 44.7, 3.85);
  assert.ok(P('PETR4', '20260408')[2] < 48.51 && P('PETR4', '20260409')[2] >= 48.51);
  assert.equal(P('PETR4', '20260612')[4], 41.18); assert.deepEqual([P('PETR4', '20260615')[1], P('PETR4', '20260615')[4]], [39.84, 39.06]); assert.equal(Math.max(P('PETR4', '20260616')[2], P('PETR4', '20260617')[2]), 38.86);
  diz('31,85', 'em 32,60', 'alta de 2,4 por cento', '31,44', 'De 52,95 para 54,56', '54,28', 'quase 16 por cento', '910 pontos', '0,7 por cento', 'De 48,51 para 44,70', 'em 46,61', 'chegou a 48,55', '3,85 contra', 'De 41,18 para 39,84', 'em 39,06', 'de 38,86');
});

test('abertura colada num extremo do dia', () => {
  let n = 0, c = 0;
  for (const a of lado) for (const x of B3[a].filter((y) => y[0] <= '20261218')) { const r = x[2] - x[3]; if (r <= 0) continue; n++; c += x[1] - x[3] <= 0.1 * r + E || x[2] - x[1] <= 0.1 * r + E; }
  assert.equal(em100(c, n), 26); diz('em 26 de cada 100 pregões');
});

test('o dia grande puxa outro', () => {
  const t = [];
  for (const k of A6) for (let i = 21; i < k.length - 1; i++) { let s = 0; for (let j = i - 20; j < i; j++) s += amp(k, j); const m = s / 20; t.push({ r: amp(k, i) / m, s: amp(k, i + 1) / m }); }
  const g = t.filter((x) => x.r >= 1.5 - E), p = t.filter((x) => x.r <= 0.7 + E), acima = (s) => em100(s.filter((x) => x.s > 1).length, s.length), med = (s) => media(s.map((x) => x.s));
  assert.deepEqual([t.length, g.length, p.length], [4320, 517, 1007]);
  perto(med(t), 1.02); perto(med(g), 1.26); perto(med(p), 0.93); assert.deepEqual([acima(t), acima(g), acima(p)], [41, 60, 33]); assert.equal(Math.round(4320 / 517), 8);
  diz('1,02 vez', '1,26', '0,93', '60 em cada 100', 'um qualquer, 41', '517 casos em 4.320', 'um em cada oito', 'um em cada três');
  const v = (a, d) => vezes(B3[a].map((x) => x), ix(a, d));
  perto(v('BOVA11', '20260121'), 2.5, 0.05); assert.ok(v('BOVA11', '20260122') > v('BOVA11', '20260121'));
  assert.deepEqual([P('BOVA11', '20260121')[3], P('BOVA11', '20260121')[2], P('BOVA11', '20260122')[3], P('BOVA11', '20260122')[2]], [164.93, 168.95, 169.29, 174.73]);
  assert.deepEqual([P('PETR4', '20260618')[3], P('PETR4', '20260618')[2], P('PETR4', '20260619')[3], P('PETR4', '20260619')[2]], [37.41, 39.09, 38.62, 39.11]); perto(v('PETR4', '20260618'), 2.2, 0.05);
  perto(v('GGBR4', '20261026'), 5.8, 0.05); perto(v('GGBR4', '20261027'), 1.5, 0.05);
  diz('164,93 a 168,95', 'duas vezes e meia', '169,29 a 174,73', '37,41 a 39,09', '38,62 a 39,11', 'quase seis vezes', 'uma vez e meia');
});

test('contas do mini-índice (R$ 0,20 por ponto)', () => {
  const c = (pts, n = 1) => Math.round(pts * 0.2 * n * 100) / 100;
  assert.deepEqual([c(250, 4), c(450, 4), c(150), c(190), c(300), c(100, 6), c(100, 3)], [200, 360, 30, 38, 60, 120, 60]);
  assert.deepEqual([150, 190, 200, 300].map((p) => Math.floor(200 / c(p))), [6, 5, 5, 3]); assert.equal(Math.floor(240 / c(300)), 4);
  assert.equal(130455 - 130200, 255); assert.equal(c(255), 51); assert.equal(c(255, 4), 204);
  diz('200 reais', '360 reais', '30 reais por contrato. Cabem 6', '38 reais por contrato. Cabem 5', '60 reais por contrato. Cabem 3', '255 pontos, 51 reais', '204 reais', 'valem 120 reais', 'valem 60');
});
