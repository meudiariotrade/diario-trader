'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-projecao', A = require('../cursos/videoaulas/' + ID + '.cjs'), FALA = A.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, ...b.q.o, b.q.e] : [])]).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a fala não diz: ' + x));
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const P = (k, d) => B3[k].find((x) => x[0] === d), r2 = (x) => Math.round(x * 100) / 100, ig = (a, b) => assert.equal(r2(a), b), media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const viz = (L, c, n) => L.slice(c - n, c + n + 1), topo = (L, c, n) => L[c][2] === Math.max(...viz(L, c, n).map((x) => x[2])), fundo = (L, c, n) => L[c][3] === Math.min(...viz(L, c, n).map((x) => x[3]));
/* Topos e fundos alternados pela regra dos n vizinhos (a mesma da aula de pivôs). */
const junta = (e, z) => { const u = e.at(-1); if (u && u[0] === z[0]) { if (z[0] === 'T' ? z[2] >= u[2] : z[2] <= u[2]) e[e.length - 1] = z; } else e.push(z); }, soma = (L, e, c, n) => { if (topo(L, c, n)) junta(e, ['T', c, L[c][2]]); if (fundo(L, c, n)) junta(e, ['F', c, L[c][3]]); };
/* Pivô de alta: A fundo, B topo, C fundo acima de A, com 2 vizinhos; compra no 1º fechamento acima de B. */
function pivos(L, n = 2) {
  const e = [], o = []; let usado = '';
  for (let i = 2 * n; i < L.length; i++) { soma(L, e, i - n, n); const [a, b, c] = e.slice(-3); if (!c || c[0] !== 'F' || c[2] <= a[2] || usado === a[1] + '.' + b[1]) continue; if (L.slice(b[1] + 1, i).some((y) => y[4] > b[2])) { usado = a[1] + '.' + b[1]; continue; } if (L[i][4] > b[2]) { usado = a[1] + '.' + b[1]; o.push({ A: a[2], B: b[2], C: c[2], i, ent: L[i][4], L }); } }
  return o;
}
const PV = Object.values(D).flatMap((L) => pivos(L));
const alvo = (p, q) => p.C + q * (p.B - p.A);
/* 1 = tocou o alvo antes de perder o stop; 0 = perdeu o stop (no mesmo dia, vale o stop); null = em aberto. */
const corrida = (L, i, t, st) => { for (let j = i + 1; j < L.length; j++) { if (L[j][3] < st) return 0; if (L[j][2] >= t) return 1; } return null; };

test('formato: 30 minutos ou mais, 4 perguntas, blocos no limite, fontes e JSON em dia', () => {
  const j = G.montar(ID); assert.equal(le('src/studies/videoaulas/' + ID + '.json'), j);
  const a = JSON.parse(j), n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' ')); assert.ok(total >= 25700 && total <= 27500 && total / 14.2 >= 1800, String(total));
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.equal(new Set(a.blocos.filter((b) => b.q).map((b) => b.q.c)).size, 3); assert.ok(a.fontes.length >= 6);
  for (const b of a.blocos) for (const f of b.f) { if (f.t.k === 'bar') assert.ok(f.t.i.every((z) => z[1] >= 0 && z[2].length <= 11), f.d); if (f.t.k === 'lis') assert.ok(f.t.i.length <= 6 && f.t.i.every((z) => String(z.q || z).length <= 52), f.d); }
  assert.doesNotMatch(le('cursos/videoaulas/' + ID + '.cjs'), /—|(?<![\p{L}])R(?![\p{L}$])/u);
});
test('96 pivôs: quantos alvos já tinham passado na compra e quanto o de 100% pagava', () => {
  assert.equal(PV.length, 96); assert.deepEqual([0.618, 1, 1.618].map((q) => PV.filter((p) => p.ent >= alvo(p, q)).length), [62, 23, 2]);
  const resta = PV.filter((p) => p.ent < alvo(p, 1)); assert.equal(resta.length, 73); ig(media(resta.map((p) => (alvo(p, 1) - p.ent) / (p.ent - p.C))), 0.85);
  diz('96 pivôs', 'ficado para trás em 62 deles', 'Entre os 73', '0,85 vez');
});
test('alvo contra um dia comum com as mesmas distâncias, e a média por operação', () => {
  const esperado = [[0.618, 34, 74, 73, 0.3], [1, 73, 60, 66, -0.1], [1.618, 94, 46, 52, 0.1]];
  for (const [q, n, pivo, comum, ret] of esperado) {
    const R = PV.filter((p) => p.ent < alvo(p, q)).map((p) => [p, corrida(p.L, p.i, alvo(p, q), p.C)]).filter((x) => x[1] !== null); assert.equal(R.length, n);
    assert.equal(Math.round((100 * R.filter((x) => x[1]).length) / n), pivo); if (q === 1) assert.equal(R.filter((x) => x[1]).length, 44);
    const c = R.map(([p]) => { const up = alvo(p, q) / p.ent - 1, dn = 1 - p.C / p.ent; let w = 0, m = 0; for (let i = 20; i < p.L.length - 1; i++) { const e = p.L[i][4], o = corrida(p.L, i, e * (1 + up), e * (1 - dn)); if (o !== null) { m++; w += o; } } return w / m; });
    assert.equal(Math.round(100 * media(c)), comum);
    const g = R.map(([p]) => { const t = alvo(p, q); for (const y of p.L.slice(p.i + 1)) { if (y[3] < p.C) return Math.min(p.C, y[1]) / p.ent - 1; if (y[2] >= t) return Math.max(t, y[1]) / p.ent - 1; } });
    assert.equal(Math.round(1000 * media(g)) / 10, ret);
  }
  diz('44 de 73', '60 em 100', '66 de cada 100', '74 contra 73', '46 contra 52', 'menos 0,1 por cento', 'mais 0,3 em 34', 'mais 0,1 em 94');
});
test('tamanho da segunda perna e a concentração nos níveis de Fibonacci contra níveis deslocados', () => {
  /* Perna CD ÷ perna AB, em alta e em baixa, só quando C segurou acima (abaixo) de A e D passou de B. */
  const pernas = (n) => { const r = []; for (const L of Object.values(D)) { const e = []; for (let c = n; c < L.length - n; c++) soma(L, e, c, n); for (let i = 0; i + 3 < e.length; i++) { const [a, b, c, d] = e.slice(i, i + 4), s = a[0] === 'F' ? 1 : -1; if (s * (c[2] - a[2]) > 0 && s * (d[2] - b[2]) > 0) r.push((d[2] - c[2]) / (b[2] - a[2])); } } return r; };
  const perto = (r, d) => r.filter((x) => [0.618, 1, 1.618].some((v) => Math.abs(x - v - d) <= 0.07)).length;
  const r = pernas(2); assert.equal(r.length, 318); ig([...r].sort((a, b) => a - b)[318 / 2 - 1], 0.99); ig([...r].sort((a, b) => a - b)[318 / 2], 0.99);
  const ate = (v) => r.filter((x) => x < v).length; assert.deepEqual([ate(0.618), ate(1) - ate(0.618), ate(1.618) - ate(1), 318 - ate(1.618)], [68, 94, 96, 60]);
  assert.deepEqual([0, -0.2, -0.15, 0.15, 0.2].map((d) => perto(r, d)), [70, 75, 88, 67, 69]);
  const r5 = pernas(5); assert.equal(r5.length, 124); assert.deepEqual([0, -0.2, -0.15, 0.15, 0.2].map((d) => perto(r5, d)), [30, 26, 30, 27, 29]);
  diz('318 casos', 'andou 0,99', '68 pararam antes', '94 ficaram', '96 entre', '60 passaram', 'Foram 70', 'de 67 a 88', '124 casos: 30', '26 a 30');
});
test('alvo em reais contra alvo em porcentagem', () => {
  const t = PV.map((p) => [p.C + p.B - p.A, (p.C * p.B) / p.A]), d = t.map(([a, b]) => Math.abs(b / a - 1) * 100);
  assert.equal(Math.round(media(d) * 10) / 10, 0.4); assert.equal(Math.round(Math.max(...d) * 10) / 10, 2.8);
  for (const k of [0, 1]) assert.equal(PV.filter((p, i) => corrida(p.L, p.i, t[i][k], p.C) === 1).length, 67);
  ig(44.32 + 48.13 - 39.93, 52.52); ig((44.32 * 48.13) / 39.93, 53.42); assert.equal(P('PETR4', '20260330')[2], 50.69);
  diz('de 0,4 por cento', 'a maior, 2,8', '67 chegaram', '52,52', '53,42');
});
test('casos reais falados: cada alvo, data, stop e conta em reais', () => {
  const alvos = (a, b, c) => [0.618, 1, 1.618].map((q) => r2(c + q * (b - a)));
  const depois = (k, d, f) => B3[k].find((x) => x[0] > d && f(x))?.[0], min = (k, de, ate) => Math.min(...B3[k].filter((x) => x[0] >= de && x[0] <= ate).map((x) => x[3])), max = (k, de, ate) => Math.max(...B3[k].filter((x) => x[0] >= de && x[0] <= ate).map((x) => x[2]));
  /* Itaú 2026 */
  assert.deepEqual(alvos(37.35, 40.16, 38.73), [40.47, 41.54, 43.28]); assert.equal(P('ITUB4', '20260902')[4], 41.41); ig((50.85 - 38.73) / (40.16 - 37.35), 4.31); assert.equal(max('ITUB4', '20260902', '20261006'), 50.85);
  assert.equal(depois('ITUB4', '20260902', (x) => x[2] >= 41.54), '20260903'); assert.equal(depois('ITUB4', '20260903', (x) => x[3] <= 41.41), '20260904'); assert.equal(P('ITUB4', '20260904')[3], 41.39); assert.ok(min('ITUB4', '20260902', '20261006') > 38.73);
  ig(41.54 - 41.41, 0.13); ig(43.28 - 41.41, 1.87); ig(41.41 - 38.72, 2.69);
  /* WEG 2026, falhou */
  ig((54.53 - 51.19) / (54 - 45.5), 0.39); assert.equal(P('WEGE3', '20260212')[4], 54.03); assert.equal(depois('WEGE3', '20260212', (x) => x[3] < 51.19), '20260219'); assert.ok(P('WEGE3', '20260219')[1] > 51.18);
  ig(54.03 - 51.18, 2.85); assert.equal(Math.floor(300 / 2.85), 105); ig(2.85 * 100, 285);
  /* Petrobras 2024 */
  assert.deepEqual(alvos(34.6, 38.79, 36.86).slice(0, 2), [39.45, 41.05]); assert.equal(P('PETR4', '20240826')[4], 39.57); assert.equal(max('PETR4', '20240826', '20240912'), 39.86); assert.equal(depois('PETR4', '20240826', (x) => x[3] < 36.86), '20240912'); ig(38.79 - 34.6, 4.19); ig(0.618 * 4.19, 2.59);
  /* Petrobras 2026 */
  assert.deepEqual(alvos(36.53, 42, 39.93), [43.31, 45.4, 48.78]); ig(42 - 36.53, 5.47); assert.equal(depois('PETR4', '20260306', (x) => x[2] >= 45.4), '20260312'); assert.equal(depois('PETR4', '20260306', (x) => x[2] >= 48.78), '20260327'); assert.equal(max('PETR4', '20260306', '20260401'), 50.69);
  ig(42.11 - 39.92, 2.19); ig(45.4 - 42.11, 3.29); ig(48.78 - 42.11, 6.67); ig(3.29 / 2.19, 1.5); assert.equal(Math.round((6.67 / 2.19) * 10) / 10, 3); assert.equal(Math.floor(300 / 2.19), 136); ig(2.19 * 100, 219);
  /* WEG 2024, faltaram 5 centavos */
  assert.equal(alvos(52.39, 56.37, 53.29)[1], 57.27); assert.equal(max('WEGE3', '20241015', '20241031'), 57.22); ig(57.27 - 57.22, 0.05); assert.equal(depois('WEGE3', '20241016', (x) => x[3] < 53.29), '20241031');
  /* Vale 2025 */
  assert.equal(alvos(49.72, 55.88, 53.75)[1], 59.91); assert.equal(P('VALE3', '20250711')[4], 56); assert.equal(max('VALE3', '20250709', '20250718'), 57.12); assert.equal(depois('VALE3', '20250711', (x) => x[3] < 53.75), '20250715'); assert.equal(P('VALE3', '20250224')[2], 58.57);
  /* WEG 2025 e Gerdau 2025 */
  assert.deepEqual(alvos(51.66, 54.47, 52.57), [54.31, 55.38, 57.12]); assert.equal(P('WEGE3', '20250120')[4], 55.13); assert.equal(max('WEGE3', '20250120', '20250124'), 57.9); ig(55.13 - 52.56, 2.57); ig(57.12 - 55.13, 1.99); ig(55.38 - 55.13, 0.25);
  assert.deepEqual(alvos(14.48, 15.98, 15.2).slice(0, 2), [16.13, 16.7]); assert.equal(P('GGBR4', '20250527')[4], 16.08); assert.equal(max('GGBR4', '20250527', '20250530'), 16.28); assert.equal(depois('GGBR4', '20250527', (x) => x[3] < 15.2), '20250530'); ig(16.08 - 15.19, 0.89);
  /* contas sem ativo */
  ig(300 / 80, 3.75); ig(400 * 0.2, 80); assert.equal(Math.round(100 / 2.5), 40); assert.equal(100 / 4, 25); assert.equal(20 + (30 - 10), 40); assert.equal((20 * 30) / 10, 60);
});
