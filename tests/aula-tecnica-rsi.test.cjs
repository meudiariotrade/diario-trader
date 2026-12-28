'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), L = require('../src/studies/curso-leitor-v1686.js'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-rsi', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const S = Object.fromEntries(Object.entries(D).map(([t, v]) => { const c = v.map((x) => x[4]); return [t, { v, c, r: L.rsi(c), m: L.media(c, 200) }]; }));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d), ix = (a, d) => D[a].findIndex((x) => x[0] === d), rsi = (a, d) => S[a].r[ix(a, d)];
const pc = (s, n) => Math.round((s / n) * 100), alta = ({ c, m }, i) => c[i] > m[i] && m[i] > m[i - 20], baixa = ({ c, m }, i) => c[i] < m[i] && m[i] < m[i - 20];
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
/** Fechamento mais alto k pregões depois de cada evento [ativo, índice]. */
const depois = (ev, k) => { const v = ev.filter(([t, i]) => i + k < S[t].c.length); return [v.length, v.filter(([t, i]) => S[t].c[i + k] > S[t].c[i]).length]; };
const eventos = (quando, ini = 20) => Object.entries(S).flatMap(([t, s]) => s.c.map((_, i) => [t, i]).filter(([, i]) => i >= ini && quando(s, i)));
/** Dia comum: todo pregão a partir do 21º. */
const comum = (k) => depois(eventos(() => true), k);
/** Pares de pivôs seguidos (3 candles de cada lado, até 60 pregões um do outro). lado 1 = fundos (mínima), −1 = topos (máxima). */
function pares(lado) {
  const o = [], col = lado > 0 ? 3 : 2;
  for (const [t, { v, r }] of Object.entries(S)) { let p = null; for (let i = 3; i < v.length - 3; i++) { if (r[i] === null || !v.slice(i - 3, i + 4).every((x, j) => j === 3 || (x[col] - v[i][col]) * lado > 0)) continue; if (p !== null && i - p <= 60) o.push({ t, p, i, e: i + 3, pxMais: (v[i][col] - v[p][col]) * lado < 0, rsiMais: (r[i] - r[p]) * lado < 0 }); p = i; } }
  return o;
}
const ev = (l) => l.map((x) => [x.t, x.e]);

test('aula de RSI: 30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(tot <= 27500); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/); for (const b of aula.blocos) for (const { t } of b.f) if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]);
});
test('Petrobras de 2026: 27 pregões acima de 70 e a conta do dia 23', () => {
  const s = S.PETR4, i = ix('PETR4', '20260223'); assert.ok(s.r[i - 1] <= 70 && s.r.slice(i, i + 27).every((x) => x > 70) && s.r[i + 27] <= 70); assert.equal(s.v[i + 27][0], '20260401');
  assert.deepEqual([P('PETR4', '20260223')[4], P('PETR4', '20260330')[2], P('PETR4', '20260401')[4]], [38.59, 50.69, 47.37]); perto((47.37 / 38.59 - 1) * 100, 22.8, 0.05); perto(rsi('PETR4', '20260223'), 71.5, 0.05); perto(rsi('PETR4', '20260220'), 68.4, 0.05);
  let g = 0, q = 0; const m = {}; for (let j = 1; j <= i; j++) { const d = s.c[j] - s.c[j - 1], u = Math.max(d, 0), b = Math.max(-d, 0); if (j <= 14) { g += u / 14; q += b / 14; } else { g = (g * 13 + u) / 14; q = (q * 13 + b) / 14; } m[s.v[j][0]] = [g, q]; }
  const [a, b] = m['20260223'], [va, vb] = m['20260220']; assert.deepEqual([a, b, va, vb].map((x) => Math.round(x * 100)), [32, 13, 30, 14]); perto(a / b, 2.5, 0.05); perto(s.c[i] - s.c[i - 1], 0.62); perto((30 * 13 + 62) / 14, 32.3, 0.05); perto(32 / 45 * 100, 71, 0.2);
  diz('38,59', '27 pregões', '50,69', '47,37', '32 centavos', '13 centavos', 'duas vezes e meia', 'subiu 62', '71 e meio');
  assert.deepEqual([P('PETR4', '20260211')[4], P('PETR4', '20260212')[4]], [38.08, 37.11]); perto(rsi('PETR4', '20260211'), 75.5, 0.05); assert.equal(Math.floor(rsi('PETR4', '20260212')), 64); assert.equal(i - ix('PETR4', '20260212'), 5); diz('Cinco pregões depois'); perto(P('WEGE3', '20251008')[4], 35.5);
});
test('quanto tempo fica acima de 70 e abaixo de 30', () => {
  const visitas = (lim, s) => Object.entries(S).flatMap(([t, { r, v }]) => { const o = []; let n = 0; for (let i = 15; i < r.length; i++) { if (s * (r[i] - lim) > 0) n++; else if (n) { o.push([n, t, v[i - n][0]]); n = 0; } } return o; }).sort((a, b) => b[0] - a[0]);
  const a = visitas(70, 1), b = visitas(30, -1), c = (v, x, y) => v.filter(([n]) => n >= x && n <= y).length;
  assert.deepEqual([a.length, c(a, 1, 1), c(a, 2, 3), c(a, 4, 9), c(a, 10, 99), c(a, 1, 3)], [93, 34, 26, 24, 9, 60]); assert.deepEqual(a.slice(0, 3).map((x) => [x[0], x[1], x[2].slice(0, 4)]), [[27, 'PETR4', '2026'], [25, 'WEGE3', '2024'], [15, 'BOVA11', '2025']]);
  assert.deepEqual([b.length, c(b, 1, 3), c(b, 4, 9), c(b, 10, 99), b[0][0], b[0][1], b[0][2].slice(0, 6)], [49, 34, 12, 3, 16, 'VALE3', '202401']);
  diz('93 visitas', 'Em 34, durou um dia', 'Em 60', 'nas 9 que', 'com 27', 'uma de 25', '49 visitas', '34 duraram', '16 pregões');
});
test('faixas por tendência (média de 200 subindo ou caindo em 20 pregões)', () => {
  const a = eventos(alta, 220).map(([t, i]) => S[t].r[i]), b = eventos(baixa, 220).map(([t, i]) => S[t].r[i]), f = (v, lo, hi) => (v.filter((x) => x >= lo && x < hi).length / v.length) * 100;
  assert.deepEqual([a.length, b.length], [1685, 901]); perto(f(a, 40, 80), 86, 0.5); perto(f(a, 0, 30), 1.4, 0.05); perto(f(a, 30, 40), 9.8, 0.05); perto(f(b, 20, 60), 94, 0.5); perto(f(b, 70, 101), 1, 0.5);
  diz('1.685 dias', '86 de cada 100', '1 em cada 100', '901 dias', '94 de cada 100', '1 por cento');
});
test('queda do RSI até 45 em dia de alta: sem vantagem', () => {
  const e = eventos((s, i) => alta(s, i) && s.r[i] < 45 && s.r[i - 1] >= 45, 220); assert.deepEqual(depois(e, 20), [58, 30]); const d = depois(eventos(alta, 220), 20); assert.equal(pc(d[1], d[0]), 53); assert.equal(pc(30, 58), 52);
  assert.deepEqual(depois(e.filter((x) => x[0] === 'PETR4'), 20), [5, 0]); assert.deepEqual(depois(e.filter((x) => x[0] === 'ITUB4'), 20), [12, 8]); assert.ok(e.filter((x) => x[0] === 'PETR4').every(([t, i]) => S[t].v[i][0].startsWith('2026')));
  diz('58 vezes', 'em 30 delas', '52 em cada 100', '53 de cada 100', 'apareceu 5 vezes', '12 vezes, e em 8');
});
test('reversões positiva e negativa, divergências e o dia comum', () => {
  const f = pares(1), t = pares(-1), rp = f.filter((x) => !x.pxMais && x.rsiMais), rn = t.filter((x) => !x.pxMais && x.rsiMais), da = f.filter((x) => x.pxMais && !x.rsiMais), db = t.filter((x) => x.pxMais && !x.rsiMais), b10 = comum(10), b20 = comum(20);
  assert.deepEqual([pc(b10[1], b10[0]), pc(b20[1], b20[0])], [53, 53]); assert.deepEqual(depois(ev(rp), 10), [46, 24]); assert.deepEqual(depois(ev(rn), 10), [36, 22]); assert.equal(pc(22, 36), 61);
  assert.deepEqual(depois(ev(da), 10), [39, 21]); assert.deepEqual(depois(ev(db), 10), [49, 21]); const d20 = depois(ev(db), 20); assert.equal(pc(d20[1], d20[0]), 54);
  diz('Foram 46', 'mais alto em 24', '36 reversões negativas', 'mais alto em 22', '61 em cada 100', '49 divergências', '43 em cada 100', '54.', '39 casos', '54 de cada 100');
});
test('alvo de Cardwell pelos fechamentos: não bate uma distância igual sem sinal', () => {
  let n = 0, chega = 0, acaso = 0;
  for (const x of pares(1)) { const { c, r, v } = S[x.t]; if (!(!x.pxMais && x.rsiMais && c[x.i] > c[x.p] && x.e + 20 < v.length)) continue; let y = x.p; for (let j = x.p; j <= x.i; j++) if (r[j] > r[y]) y = j; const alvo = c[y] + c[x.i] - c[x.p], d = alvo / c[x.e] - 1; if (d <= 0) continue;
    n++; chega += v.slice(x.e + 1, x.e + 21).some((z) => z[2] >= alvo); let a = 0, m = 0; for (const w of Object.values(D)) for (let k = 20; k < w.length - 20; k++) { m++; a += w.slice(k + 1, k + 21).some((z) => z[2] >= w[k][4] * (1 + d)); } acaso += a / m; }
  assert.deepEqual([n, chega, pc(chega, n), pc(acaso, n)], [23, 9, 39, 49]); assert.equal(44 + (41 - 40), 45); diz('23 casos', 'em 9 deles', '39 em cada 100', '49 de cada 100');
});
test('volta acima de 30: 31 de 45, por ano', () => {
  const e = eventos((s, i) => s.r[i] > 30 && s.r[i - 1] <= 30).filter(([t, i]) => i + 20 < S[t].c.length); assert.deepEqual(depois(e, 20), [45, 31]); assert.equal(pc(31, 45), 69);
  for (const [a, n, k] of [['2024', 13, 10], ['2025', 15, 9], ['2026', 17, 12]]) assert.deepEqual(depois(e.filter(([t, i]) => D[t][i][0].startsWith(a)), 20), [n, k]);
  diz('45 casos', '20 pregões depois em 31', '69 em cada 100', '10 de 13', '9 de 15', '12 de 17');
});
test('casos reais falados e as contas de posição', () => {
  for (const [a, d, c, v, r] of [['BOVA11', '20260506', 2, 185.27, 47], ['BOVA11', '20260525', 2, 174.56, 40], ['BOVA11', '20260602', 2, 171.83, 38], ['BOVA11', '20260519', 3, 170.3, 30], ['ITUB4', '20260910', 3, 41.2, 62], ['ITUB4', '20260918', 3, 41.98, 59], ['BOVA11', '20260320', 3, 171.59, 40], ['BOVA11', '20260429', 3, 181.03, 38], ['WEGE3', '20250923', 2, 37.41, 45], ['VALE3', '20251105', 2, 66.17, 79], ['VALE3', '20251113', 2, 66.45, 71], ['VALE3', '20251211', 2, 72.37, 75], ['VALE3', '20251229', 2, 73.74, 64], ['GGBR4', '20260304', 4, 19.86, 31], ['GGBR4', '20260323', 4, 18, 32], ['PETR4', '20260507', 4, 46.22, 45], ['PETR4', '20260615', 4, 39.06, 26]]) { perto(P(a, d)[c], v); perto(rsi(a, d), r, 0.6); }
  perto(P('BOVA11', '20260610')[3], 165.01); perto(P('WEGE3', '20251003')[2], 37.15); assert.ok(rsi('WEGE3', '20251003') > rsi('WEGE3', '20250923') && rsi('WEGE3', '20251003') - rsi('WEGE3', '20250923') < 1);
  perto((P('ITUB4', '20261022')[4] / P('ITUB4', '20260923')[4] - 1) * 100, 13.3, 0.4); assert.equal(ix('ITUB4', '20261022') - ix('ITUB4', '20260923'), 20); perto((P('BOVA11', '20260602')[4] / P('BOVA11', '20260505')[4] - 1) * 100, -6.46, 0.5); perto((P('WEGE3', '20251105')[4] / P('WEGE3', '20251008')[4] - 1) * 100, 22.6, 0.1); perto(P('VALE3', '20260129')[2], 89.5);
  /* Gerdau: 12 pregões seguidos abaixo de 30 e a compra de 23/3 */
  { const i = ix('GGBR4', '20260305'); assert.ok(S.GGBR4.r.slice(i, i + 12).every((x) => x < 30) && S.GGBR4.r[i + 12] > 30); assert.equal(ix('GGBR4', '20260422') - ix('GGBR4', '20260323'), 20); perto((21.72 / 18 - 1) * 100, 20.67, 0.05); perto(P('GGBR4', '20260319')[3], 16.79); assert.equal(Math.floor(200 / 1.22), 163); perto(163 * (21.72 - 18), 606, 0.5); assert.ok(D.GGBR4.slice(ix('GGBR4', '20260324'), ix('GGBR4', '20260422') + 1).every((x) => x[3] > 16.78)); }
  /* BOVA11: reversão que falhou */
  perto(200 / 2.25, 88.9, 0.05); assert.equal(88 * 2.25, 198); perto(P('BOVA11', '20260505')[4], 183.27); assert.equal(D.BOVA11.find((x) => x[0] > '20260505' && x[3] <= 181.02)[0], '20260507');
  /* BOVA11: entrada, stop e saída */
  { assert.equal(P('BOVA11', '20260320')[2], 176.28); assert.ok(P('BOVA11', '20260323')[2] > 176.28 && P('BOVA11', '20260323')[1] < 176.29); assert.equal(P('BOVA11', '20260320')[3], 171.59); const q = Math.floor(200 / (176.29 - 171.58)); assert.equal(q, 42); perto(q * 176.29, 7404, 1); perto((188.96 - 176.29) / 4.71, 2.69, 0.01); assert.equal(P('BOVA11', '20260225')[2], 188.96);
    const k = D.BOVA11.find((x) => x[0] > '20260323' && x[2] >= 188.96); assert.deepEqual([k[0], k[1]], ['20260408', 190.87]); assert.ok(D.BOVA11.filter((x) => x[0] > '20260323' && x[0] <= k[0]).every((x) => x[3] > 171.58)); perto(q * (190.87 - 176.29), 612, 0.5); }
  /* Petrobras: entrada e stop */
  { assert.ok(P('PETR4', '20260515')[2] > P('PETR4', '20260514')[2] && P('PETR4', '20260515')[1] === 45.39); for (const d of ['20260511', '20260512', '20260513', '20260514']) assert.ok(P('PETR4', d)[2] <= D.PETR4[ix('PETR4', d) - 1][2], d);
    perto(Math.min(...D.PETR4.slice(ix('PETR4', '20260507'), ix('PETR4', '20260515')).map((x) => x[3])), 44.36); assert.equal(Math.floor(200 / 1.04), 192); perto(192 * 1.04, 199.68); assert.equal(D.PETR4.find((x) => x[0] > '20260515' && x[3] <= 44.35)[0], '20260522'); perto(44.35 - 39.06, 5.29); }
  diz('176,29', '171,58', '42 ações', '612 reais', '45,39', '44,35', '192 ações', '199 reais e 68', '88 ações', '198 reais', '163 ações', '606 reais');
});
