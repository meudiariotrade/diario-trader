'use strict';
/* Recalcula as contas do curso de Commodities. Cotações do app fixadas em 22/12/2026. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '../..');
const B3 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const G = require('./graficos.cjs');
const ler = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const TXT = fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).sort().map(ler).join('\n');
const br = (v, c = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
let n = 0;
const eq = (real, esperado, casas = 2, nome = '') => { n++; assert.equal(Number(real.toFixed(casas)), esperado, `${nome} ${real} != ${esperado}`); };
const tem = (t) => { n++; assert.ok(TXT.includes(t), 'texto ausente: ' + t); };

/* valores fixados em 22/12/2026 */
const FX = 5.6419, CCM = 67.55, BGI = 395.5, ICF = 357, ZC = 447, ZS = 1293.75, KC = 286.35, LE = 225.075, BRENT = 90.42, WTI = 81.44;
const SC_MI = 60 / 25.401, SC_SO = 60 / 27.216, LB_SC = 60 / 0.45359237, LB_ARR = 15 / 0.45359237;
eq(SC_MI, 2.3621, 4); eq(SC_SO, 2.2046, 4); eq(LB_SC, 132.277, 3); eq(LB_ARR, 33.069, 3);

/* cap 1 */
eq(9000 / 450, 20, 0); eq(4500 / 450, 10, 0); eq(3.5 * 330, 1155, 0); eq(3.5 * 330 * 2, 2310, 0);
eq(CCM * 450, 30397.5); eq(ICF * 100 * FX, 201415.83); eq(BGI * 330 / 1000, 130.5, 1); eq(CCM * 450 / 1000, 30.4, 1); eq(ICF * 100 * FX / 1000, 201.4, 1);
eq((1 - 55.02 / 91.62) * 100, 39.9, 1);

/* cap 2 */
eq(31.7 + 113.25 + 2.66, 147.61); eq(31.7 / 147.6 * 100, 21.5, 1); eq(113.25 / 147.6 * 100, 76.7, 1); eq(2.66 / 147.6 * 100, 1.8, 1);
eq(ZC / 100 * SC_MI * FX, 59.57);
G['paridade-dolar'].s[0][1].forEach((v, i) => eq(4.47 * SC_MI * [5, 5.3, FX, 6][i], v));
const porto = (4.47 + 0.8) * SC_MI; eq(porto, 12.45); eq(porto * FX, 70.23); eq(porto * FX - 18, 52.23);
eq(4.47 * 0.1 * SC_MI, 1.06); eq(4.47 * 0.2 * SC_MI, 2.11); eq(4.47 * 0.2 * SC_MI * 450, 950, 0);
eq(5 * SC_MI, 11.81); eq(5 * SC_MI * 5.5, 64.96); eq(1.5 * 450 * 3, 2025, 0); eq(11.325 / 147.6 * 100, 7.7, 1);
eq(0.5 * 450 * 4, 900, 0); eq(4.5 * SC_MI * 6, 63.78); eq(1.4 * 450 * 2, 1260, 0); eq(1.4 * 450, 630, 0);

/* cap 3 */
eq(560 * 0.54, 302.4, 1); eq(302.4 / 15, 20.16); eq(20.16 * BGI, 7973.28); eq(5.6 / 15 * BGI, 148, 0); eq(330 / 16.5, 20, 0);
eq(7000 / 20, 350, 0); eq(LE / 100 * LB_ARR * FX, 419.93); eq(BGI * 0.54, 213.57);
eq((405.1 / 405.85 - 1) * 100, -0.18); eq(405.85 * 330, 133930.5); eq(5 * 330, 1650, 0); eq(12 * 330, 3960, 0);
eq(540 * 0.53 / 15, 19.08); eq(100 * 19.8 / 330, 6, 0); eq(19 * 400 - 6750, 850, 0); eq(7400 / 20, 370, 0); eq(4 * 16.5 * 2, 132, 0);

/* cap 4 */
eq(ZS / 100 * SC_SO * FX, 160.92);
const noPorto = (premio) => (ZS + premio) / 100 * SC_SO * FX;
G['premio-porto'].s[0][1].forEach((v, i) => eq(noPorto([-50, 0, 50, 100, 150][i]), v));
G['premio-porto'].s[1][1].forEach((v, i) => eq(noPorto([-50, 0, 50, 100, 150][i]) - 28, v));
eq(noPorto(100), 173.36); eq(noPorto(100) - 28, 145.36);
eq(7.715 + 6.514 - 12.9375, 1.29); eq(6.514 / (6.514 + 7.715) * 100, 45.8, 1); eq(ZS / ZC, 2.89);
eq(0.2 * SC_SO * 5.64, 2.49); eq((12.9375 + 1.2) * SC_SO * 0.14, 4.36);
eq(12.6 * SC_SO, 27.78); eq(12.6 * SC_SO * 5.5, 152.78); eq(350 * 0.022 + 55 * 0.11 - 11, 2.75); eq(12 * 50 * FX, 3385.14);
eq(10 * SC_SO, 22.046, 3); eq(0.6 * SC_SO * FX, 7.46); eq(1100 / 500, 2.2, 1);

/* cap 5 */
const k = LB_SC / 100;
eq(k, 1.32277, 5); eq(KC * k, 378.78); eq(ICF - KC * k, -21.78); eq(3 * k * 100, 396.83);
eq(300 * k - 22, 375, 0); eq(260 * k - 22, 322, 0);
eq((458.35 - 287.55) * 100, 17080, 0); eq(17080 * FX / 1000, 96, 0); eq(800 * FX, 4513.52); eq(ICF * FX, 2014.16); eq(ICF * FX * 0.05, 100.71);
eq(12 * 100 * 2 * 5.6, 13440, 0); eq(2500 / 100, 25, 0); eq(5 * FX, 28.21); eq(5 * 375, 1875, 0);

/* cap 6 */
eq(BRENT - WTI, 8.98); const g = 2.4759 * 42, d = 3.3676 * 42; eq(g, 103.99); eq(d, 141.44); eq((2 * g + d - 3 * 81.45) / 3, 35.02);
eq((1 - 40.69 / 59.79) * 100, 31.9, 1); eq((40.69 / 30.82 - 1) * 100, 32.0, 1);
eq(2 * 84 + 105 - 210, 63, 0); eq(63 / 3, 21, 0); eq(1.2 * 300, 360, 0); eq(2.5 * 300, 750, 0); eq(2500 * FX, 14104.75); eq(250 * 0.2 * 4, 200, 0);

/* cap 7 */
eq(60 * 0.03 + 2.1 + 60, 63.9); eq(3.9 / 60 * 100, 6.5, 1); eq((70.89 / CCM - 1) * 100, 4.94);
eq((85.05 / 90.43 - 1) * 100, -5.95); eq((79.89 / 81.94 - 1) * 100, -2.5, 1); eq((469.25 / 447 - 1) * 100, 4.98); eq((217.15 / 225.075 - 1) * 100, -3.52);
eq((72.65 - CCM) * 450, 2295, 0); eq((3 - 1.72) * 450, 576, 0); eq(1.72 * 450, 774, 0); eq(-2.5 / 70 * 100, -3.57);
eq(68 * 1.02 + 1.5, 70.86); eq(1.2 * 450 * 3, 1620, 0); eq((90.43 - 85.05) * 1000, 5380, 0);
G.rolagem.s[0][1].forEach((v, i) => eq(-2 * 450 * (i + 1), v, 0));

/* cap 8 */
eq(60 - 8 - (60 - 8), 0, 0); eq(48 + (70 - 60), 58, 0); eq((-9 - 12 - 8 - 20 - 10) / 5, -11.8, 1); eq(72 - 7, 65, 0);
const binom = (nn, kk) => { let r = 1; for (let i = 1; i <= kk; i++) r = r * (nn - i + 1) / i; return r; };
eq([8, 9, 10].reduce((a, i) => a + binom(10, i), 0), 56, 0); eq(56 / 1024 * 100, 5.5, 1); eq(7 * 12, 84, 0); eq(84 * 56 / 1024, 4.6, 1);

/* cap 9 */
eq(20.5 / (104.8 + 43) * 100, 13.9, 1); eq(20.5 / 147.8 * 365, 51, 0);
eq(1.2 * 450 * 2, 1080, 0); eq(2.5 * 450 * 2, 2250, 0); eq(10 + 100 + 2 - 70 - 30, 12, 0); eq((12 - 7) / 12 * 100, 42, 0); eq(0.1 / 1.758 * 100, 5.7, 1);

/* cap 10 */
eq(199841 - 386031, -186190, 0); eq(166299 - 41917, 124382, 0); eq(142987 - 143632, -645, 0); eq(25768 - 23716, 2052, 0); eq(65072 - 33361, 31711, 0);
eq((124382 - 14624) / (265159 - 14624) * 100, 43.8, 1); eq(186190 / 1850368 * 100, 10.1, 1); eq(-645 - 7030, -7675, 0); eq(16.75 * 50, 837.5, 1); eq(447 - 430.25, 16.75);

/* cap 11 */
eq(70 * 450, 31500, 0); eq(1.5 * 450, 675, 0); eq(BGI * 330, 130515, 0); eq(BGI * 330 * 0.03, 3915.45); eq(CCM * 450 * 0.03, 912, 0); eq(ICF * 100 * 0.03 * FX, 6042, 0);
let ant = 70, ac = 0; [69.2, 68.1, 68.9, 71].forEach((a, i) => { const v = (a - ant) * 900; ant = a; ac += v; eq(v, G['ajuste-diario'].s[0][1][i], 0); eq(ac, G['ajuste-diario'].s[1][1][i], 0); });
eq(600 / 450, 1.33); eq(750 / 360, 2.08); eq(4 * 330, 1320, 0); eq(3 * 450, 1350, 0); eq(400 * 40.69, 16276, 0); eq(5 * 200 * 0.2, 200, 0);
eq(0.6 ** 6 * 100, 4.7, 1); [[0.01, 94.1], [0.02, 88.6], [0.05, 73.5], [0.1, 53.1]].forEach(([p, s]) => eq((1 - p) ** 6 * 100, s, 1)); eq((1 / 0.9 ** 6 - 1) * 100, 88, 0);
eq(0.05 * 450, 22.5, 1); eq(3 * BGI * 330, 391545, 0); eq(400 * FX, 2256.76); eq(6 * 300 * 0.2, 360, 0);

/* cap 12 */
eq(KC * k * FX, 2137, 0); eq(LE * 0.33069, 74.43); eq(1.858e9 * 25.401 / 1e9, 47.2, 1); eq(3684 / 60, 61.4, 1);
eq(1000 / 25.40117, 39.368, 3); eq(1000 / 27.216, 36.743, 3); eq(160.92 * (SC_MI / SC_SO - 1), 11.5, 1);
eq(5.2 * SC_MI, 12.283, 3); eq(12.283 * 5.4, 66.33); eq(11 * 36.744, 404.18); eq(320 * 1000 / 907.185, 352.74); eq(108 * 25 / 450, 6, 0);
eq(10 - 7.98, 2.02); eq(2.02 * 450 * 4, 3636, 0); eq(CCM - 59.57, 7.98);

G['chicago-em-reais'].s[0][1].forEach((x, i) => eq([(CCM / (ZC / 100 * SC_MI * FX) - 1) * 100, (ICF / (KC * k) - 1) * 100][i], x, 1));
/* provas */
eq(4050 / 450, 9, 0); eq(4 * SC_MI * 5.5, 51.97); eq(500 * 0.54 / 15, 18, 0); eq(250 * k, 330.69); eq((2 * 84 + 126 - 240) / 3, 18, 0); eq(1 / 0.7 * 100 - 100, 42.9, 1); eq(15 / 150 * 100, 10, 0);
const perguntas = ler('provas.md').split(/^\? /m).slice(1); const pos = [0, 0, 0, 0]; let maisLonga = 0;
for (const q of perguntas) { const o = q.split('\n').filter((l) => /^[*-] /.test(l)); n++; assert.equal(o.length, 4, q); assert.equal(o.filter((l) => l[0] === '*').length, 1, q); const c = o.findIndex((l) => l[0] === '*'); pos[c]++; if (o.every((l, i) => i === c || l.length < o[c].length)) maisLonga++; }
assert.equal(perguntas.length, 36); assert.ok(Math.min(...pos) >= 6, 'posições ' + pos); assert.ok(maisLonga <= 9, 'certa mais longa em ' + maisLonga);

/* revisão v1690: contas novas */
const OURO = 3624.15, SOJA_SC = ZS / 100 * SC_SO;
eq(9000 * 80, 720000, 0); eq(9000 * 10, 90000, 0); eq(630000 / 9000, 70, 0); eq(OURO * FX / 1000, 20.4, 1); eq(3600 * 5.6, 20160, 0);
G.protecao.s[0][1].forEach((v, i) => { eq(9000 * [50, 60, 70, 80, 90][i] / 1000, v, 0); eq((9000 * [50, 60, 70, 80, 90][i] + 20 * 450 * (70 - [50, 60, 70, 80, 90][i])) / 1000, G.protecao.s[1][1][i], 0); });
eq(5400 / 450, 12, 0); eq(8 * 450 * 10, 36000, 0); assert.ok(10 * 450 < 5400); eq(6750 / 450 - 4500 / 450, 5, 0);
eq(200 * 20 / 330, 12.1, 1); eq(200 * 8 * 100 / 60, 2667, 0); eq(160000 / 60 / 450, 5.9, 1); eq(160000 / 60 * 10, 26667, 0); eq(6 * 450 * 10, 27000, 0);
eq(0.9 * 8 / 9, 0.8); eq(3960 / 330, 12, 0); eq(3960 * 0.8 / 330, 9.6, 1); eq(0.9 * 0.9, 0.81); eq(0.8 * 9 / 12, 0.6);
eq(SOJA_SC, 28.52); eq(SOJA_SC * 450, 12835, 0); eq(SOJA_SC * 450 * FX / 1000, 72.4, 1); eq(SOJA_SC * 9000, 256696, 0); eq((FX - 5.3619) * SOJA_SC * 9000, 71875, 0); eq(SOJA_SC * 9000 / 10000, 25.7, 1); eq((FX - 5.3619) * 1000, 280, 0); eq(280 * 10 * 25, 70000, 0); eq(0.4 * 450 * 2, 360, 0);
eq(37500 / LB_SC, 283.5, 1); eq(2835 / 283.5, 10, 0); eq(2835 / 100, 28, 0); eq(4 * 283.5, 1134, 0); eq(ICF * 0.05, 17.85); eq(ICF * 5 * FX, 10070.79); eq(1785 / 800, 2.2, 1);
eq((105 - 90) * 1000, 15000, 0); eq((51.2 / 58.68 - 1) * 100, -12.7, 1); eq((58.68 - 57) * 300, 504, 0); eq((58.68 - 51.2) * 300, 2244, 0); assert.ok(2244 / 504 > 4); assert.ok(12.7 / 3 > 4);
eq(B3.PETR4.find((x) => x[0] === '20261023')[4], 58.68); eq(B3.PETR4.find((x) => x[0] === '20261026')[1], 51.2);
eq(72.65 - CCM, 5.1); eq(5.1 / CCM * 100, 7.55); eq(CCM * 0.024 + 1.4, 3.02); eq(5.1 - 3.02, 2.08); eq(OURO * 1.02, 3696.63); eq((79.89 / 81.45 - 1) * 100, -1.9, 1); eq(2 * 450, 900, 0); eq(65 * 0.025 + 1.6, 3.225, 3); eq(69 - 68.225, 0.775, 3);
eq(70 + 1, 71, 0); eq(71 - 68, 3, 0); eq(70 - 2 - 9, 59, 0); eq(70 - 9, 61, 0); eq(72 - 3, 69, 0);
eq(3275 - 3175, 100, 0); eq(1858 - 1758, 100, 0); eq(2 / 100 * 365, 7, 0); eq(1 / 52 * 100, 1.9, 1);
eq(186190 * 5000 / 1e6, 931, 0); eq(186190 * 5000 / 15.893e9 * 100, 5.9, 1); eq(186190 * 5000 * 4.47 / 1e9, 4.2, 1);
eq(6000 - 1300, 4700, 0); assert.ok(4700 < 5000); eq(6000 - 4700, 1300, 0); eq(5000 - 4700, 300, 0); eq(2000 / 330, 6.06); eq(2000 / 330 / BGI * 100, 1.5, 1); eq(1800 / 900, 2, 0);
eq(OURO / 31.1035 * FX, 657.39); eq((31.1035 / 28.35 - 1) * 100, 9.7, 1); eq(0.25 * FX, 1.41); eq(40 * 4.5, 180, 0); eq(40 * 16.5, 660, 0); eq(3110.35 / 31.1035 * 5.5, 550, 0);
eq(60 * 1.02 + 1.3, 62.5, 1); eq(3300 / 660, 5, 0);
for (const f of ['01.md', '02.md', '03.md', '04.md', '05.md', '06.md', '07.md', '08.md', '09.md', '10.md', '11.md', '12.md']) { const ns = [...ler(f).matchAll(/^## (\d+)\./gm)].map((m) => +m[1]); n++; assert.deepEqual(ns, ns.map((_, i) => i + 1), 'numeração em ' + f); }

/* casos reais da B3 (sem ajuste de proventos) */
const dia = (t, dt) => B3[t].find((x) => x[0] === dt);
const faixa = (t, de, ate) => B3[t].filter((x) => x[0] >= de && x[0] <= ate);
const min = (s) => s.reduce((a, b) => (b[3] < a[3] ? b : a)), max = (s) => s.reduce((a, b) => (b[2] > a[2] ? b : a));
const v = faixa('VALE3', '20250101', '20261218'), p = faixa('PETR4', '20250101', '20261218');
assert.deepEqual([min(v)[0], min(v)[3], max(v)[0], max(v)[2]], ['20250409', 48.77, '20260212', 91.62]); n++;
assert.deepEqual([min(p)[0], min(p)[3], max(p)[0], max(p)[2]], ['20250609', 28.86, '20261023', 59.79]); n++;
for (const [t, a, b, var_] of [['VALE3', 71.96, 55.02, -23.5], ['GGBR4', 20.39, 24.31, 19.2], ['PETR4', 30.82, 40.69, 32]]) {
  eq(dia(t, '20251230')[4], a); eq(dia(t, '20261218')[4], b); eq((b / a - 1) * 100, var_, 1); tem(br(a)); tem(br(b));
}
G['tres-acoes'].s[0][1].forEach((x, i) => eq((dia(['VALE3', 'GGBR4', 'PETR4'][i], '20261218')[4] / dia(['VALE3', 'GGBR4', 'PETR4'][i], '20251230')[4] - 1) * 100, x, 1));
const s = faixa('PETR4', '20251230', '20261218'); const pior = Math.min(...s.slice(1).map((x, i) => x[4] / s[i][4] - 1)) * 100;
console.log('PETR4 pior fechamento a fechamento 2026:', pior.toFixed(2), '% =', (pior / 100 * 16276).toFixed(0));
eq(-pior, 8.18, 2); { const i = s.findIndex((x) => x[0] === '20261026'); eq((s[i][4] / s[i - 1][4] - 1) * 100, -8.18); } eq(8.18 / 100 * 16276, 1331, 0); tem("8,18%"); tem("R$ 1.330");

/* arquivos do app: só avisa se mudaram depois de 22/12/2026 */
const T = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/commodities-terminal.json'), 'utf8'));
if (T.atualizado_em.startsWith('2026-12-22')) {
  assert.equal(T.curvas.milho_b3.pontos.map((x) => x.preco).join(), '67.55,72.65,70.93,70.89');
  assert.equal(T.enso.ultimos_12.map((x) => x.anom).join(), G.oni.s[0][1].join());
  for (const [id, gr] of [['milho_cbot', 'saz-milho'], ['soja_cbot', 'saz-soja'], ['cafe_ny', 'saz-cafe']]) assert.equal(T.sazonalidade[id].meses.map((m) => m.media).join(), G[gr].s[0][1].join());
  n += 5;
}
console.log('ok:', n, 'conferências; posições das certas', pos.join('/'), '; certa mais longa', maisLonga);
