'use strict';
/* Refaz as contas do curso de Price Action: exemplos, exercícios, provas, estatísticas e casos da B3. */
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const RAIZ = path.join(__dirname, '../..'), B3 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const G = require('./graficos.cjs'), FIM = '20261218', TXT = fs.readdirSync(__dirname).filter((f) => f.endsWith('.md')).map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const perto = (a, b, t = 0.051) => assert.ok(Math.abs(a - b) <= t, a + ' != ' + b);
const dia = (a, d) => { const x = B3[a].find((v) => v[0] === d); assert.ok(x, a + ' sem ' + d); return { a: x[1], h: x[2], l: x[3], c: x[4] }; };
const faixa = (a, de, ate) => B3[a].filter((x) => x[0] >= de && x[0] <= ate);
const maxima = (a, de, ate) => Math.max(...faixa(a, de, ate).map((x) => x[2])), minima = (a, de, ate) => Math.min(...faixa(a, de, ate).map((x) => x[3]));
const media = (a, d, n) => { const k = B3[a], i = k.findIndex((x) => x[0] === d); return k.slice(i - n + 1, i + 1).reduce((s, x) => s + x[4], 0) / n; };
const rs = (pontos, contratos) => Math.round(pontos * 0.2 * contratos * 100) / 100;

/* ---------- estatísticas ---------- */
const T = {}, add = (n, c) => { T[n] = T[n] || [0, 0]; T[n][1]++; if (c) T[n][0]++; }, soma = {}, ac = (n, v) => { soma[n] = (soma[n] || 0) + v; };
for (const todos of Object.values(B3)) {
  const k = todos.filter((x) => x[0] <= FIM), H = (i) => k[i][2], L = (i) => k[i][3], O = (i) => k[i][1], C = (i) => k[i][4];
  const mm = (i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += C(j); return s / n; };
  const amp = (i) => { let s = 0; for (let j = i - 20; j < i; j++) s += H(j) - L(j); return s / 20; };
  for (let i = 50; i < k.length; i++) {
    const r = H(i) - L(i), forca = r > 0 && (C(i) - O(i)) / r >= 0.6 && (H(i) - C(i)) / r <= 0.2 && r > amp(i);
    if (i + 1 < k.length) { add('baseSupera', H(i + 1) > H(i)); add('baseFecha', C(i + 1) > C(i)); if (forca) { add('forcaSupera', H(i + 1) > H(i)); add('forcaFecha', C(i + 1) > C(i)); } }
    const gap = (O(i) - C(i - 1)) / C(i - 1); if (Math.abs(gap) >= 0.005) add(gap > 0 ? 'gapAlta' : 'gapBaixa', gap > 0 ? L(i) <= C(i - 1) : H(i) >= C(i - 1));
    if (r > 0) { const po = (O(i) - L(i)) / r, pc = (C(i) - L(i)) / r; add('diaAlta', po <= 0.2 && pc >= 0.8); add('diaBaixa', po >= 0.8 && pc <= 0.2); add('abreExtremo', po <= 0.1 || po >= 0.9); }
  }
  let ult = -99;
  for (let i = 50; i + 10 < k.length; i++) {
    add('base10', C(i + 10) > C(i));
    const nivel = Math.max(...k.slice(i - 20, i).map((x) => x[2]));
    if (C(i) > nivel && i - ult > 10) {
      ult = i; const prox = k.slice(i + 1, i + 6), volta = prox.some((x) => x[4] < nivel);
      add('volta', volta); add('toca', prox.some((x) => x[3] <= nivel)); add('sobe10', C(i + 10) > C(i)); add((C(i) - L(i)) / (H(i) - L(i)) >= 0.75 ? 'forteVolta' : 'fracoVolta', volta);
    }
  }
  const piv = [];
  for (let i = 3; i < k.length - 3; i++) { let ok = true; for (let j = 1; j <= 3; j++) if (L(i - j) <= L(i) || L(i + j) < L(i)) ok = false; if (ok) piv.push(i); }
  for (let p = 1; p < piv.length; p++) {
    const i = piv[p - 1], j = piv[p]; if (j - i < 5 || j - i > 40 || j < 50 || Math.abs(L(j) / L(i) - 1) > 0.015) continue;
    const topo = Math.max(...k.slice(i, j + 1).map((x) => x[2])), fundo = Math.min(L(i), L(j)); if (topo / fundo - 1 < 0.03 || k.slice(j + 1, j + 4).some((x) => x[4] > topo)) continue;
    let conf = -1, fim = null; for (let q = j + 4; q < Math.min(k.length, j + 41); q++) { if (C(q) > topo) { fim = 'topo'; conf = q; break; } if (C(q) < fundo) { fim = 'fundo'; break; } }
    if (!fim) continue; add('duploConfirma', fim === 'topo'); if (fim !== 'topo') continue;
    const alvo = topo + (topo - fundo); let res = null; for (let q = conf + 1; q < k.length; q++) { if (L(q) < fundo) { res = false; break; } if (H(q) >= alvo) { res = true; break; } }
    if (res !== null) { add('duploAlvo', res); ac('dRel', (alvo - C(conf)) / (C(conf) - fundo)); ac('dRes', ((res ? alvo : fundo) - C(conf)) / C(conf)); }
  }
  let livre = 0;
  for (let i = 60; i < k.length; i++) {
    if (i < livre || !(C(i - 1) > mm(i - 1, 50) && mm(i - 1, 20) > mm(i - 1, 50)) || !(H(i - 1) < H(i - 2) && H(i - 2) < H(i - 3) && H(i) > H(i - 1))) continue;
    const ent = Math.max(O(i), H(i - 1) + 0.01), alvo = Math.max(...k.slice(i - 15, i).map((x) => x[2])), stop = Math.min(...k.slice(i - 3, i).map((x) => x[3])) - 0.01;
    if (alvo <= ent) continue;
    const roda = (noDia) => { for (let q = i; q < k.length; q++) { if ((noDia || q > i) && L(q) <= stop) return [false, q]; if (H(q) >= alvo) return [true, q]; } return null; };
    const a = roda(false); if (!a) continue; const b = roda(true);
    add('pull', a[0]); add('pullDia', b[0]); add('pullTocaDia', L(i) <= stop); ac('pRel', (alvo - ent) / (ent - stop)); ac('pA', ((a[0] ? alvo : stop) - ent) / ent); ac('pB', ((b[0] ? alvo : stop) - ent) / ent); livre = a[1] + 1;
  }
}
const pc = (n) => Math.round((1000 * T[n][0]) / T[n][1]) / 10;
const bate = (n, casos, total, p) => { assert.deepEqual(T[n], [casos, total], n + ' ' + T[n]); assert.equal(pc(n), p, n); };
bate('forcaSupera', 231, 297, 77.8); bate('forcaFecha', 148, 297, 49.8); bate('baseSupera', 2007, 4146, 48.4); bate('baseFecha', 2087, 4146, 50.3);
bate('volta', 65, 117, 55.6); bate('toca', 88, 117, 75.2); bate('sobe10', 60, 117, 51.3); bate('base10', 2156, 4092, 52.7); bate('forteVolta', 43, 79, 54.4); bate('fracoVolta', 22, 38, 57.9);
bate('gapAlta', 414, 931, 44.5); bate('gapBaixa', 393, 807, 48.7); bate('diaAlta', 354, 4152, 8.5); bate('diaBaixa', 386, 4152, 9.3); bate('abreExtremo', 1084, 4152, 26.1);
bate('duploConfirma', 40, 66, 60.6); bate('duploAlvo', 29, 40, 72.5); perto(soma.dRel / 40, 0.66, 0.005); perto((100 * soma.dRes) / 40, 1.29, 0.006);
bate('pull', 76, 158, 48.1); bate('pullDia', 65, 158, 41.1); assert.equal(T.pullTocaDia[0], 31); perto(soma.pRel / 158, 1.76, 0.005); perto((100 * soma.pA) / 158, 0.10, 0.006); perto((100 * soma.pB) / 158, -0.18, 0.006);
/* gráficos de barras usam os mesmos números */
assert.deepEqual(G['candle-medida'].s, [['Candle de força', [pc('forcaSupera'), pc('forcaFecha')]], ['Todos os dias', [pc('baseSupera'), pc('baseFecha')]]]);
assert.deepEqual(G['dia-tendencia'].s[0][1], [pc('diaAlta'), pc('diaBaixa'), Math.round((100 - pc('diaAlta') - pc('diaBaixa')) * 10) / 10]);
assert.deepEqual(G['pullback-medido'].s[0][1], [pc('pull'), pc('pullDia')]);
assert.deepEqual(G['romp-medido'].s[0][1], [pc('toca'), pc('volta')]);
assert.deepEqual(G['gap-medido'].s[0][1], [pc('gapAlta'), pc('gapBaixa')]);
assert.equal(354 + 386, 740); assert.equal(4152 - 740, 3412); perto(3412 / 41.52, 82.2); assert.equal(297 - 231, 66); perto(66 / 2.97, 22.2); assert.equal(117 - 65, 52); perto(52 / 1.17, 44.4);

/* ---------- casos reais ---------- */
assert.equal(minima('PETR4', '20250801', '20260115'), 29.31); assert.equal(maxima('PETR4', '20250801', '20260115'), 33.44); perto(4.13 / 29.31 * 100, 14.1);
assert.ok(faixa('PETR4', '20251112', '20260121').every((x) => x[4] <= 33.44)); assert.equal(dia('PETR4', '20260122').c, 33.58); assert.equal(dia('PETR4', '20260330').h, 50.69);
let v = dia('GGBR4', '20260715'); assert.deepEqual([v.a, v.h, v.l, v.c], [23.15, 24.42, 23.09, 24.2]); assert.equal(dia('GGBR4', '20260716').h, 24.37); assert.equal(dia('GGBR4', '20260716').c, 23.91); assert.equal(dia('GGBR4', '20260721').l, 23.42); assert.ok(minima('GGBR4', '20260716', '20260721') > 23.09);
assert.deepEqual([dia('ITUB4', '20250819').h, dia('ITUB4', '20250820').h, dia('ITUB4', '20250821').h], [36.92, 36.53, 36.43]); assert.equal(dia('ITUB4', '20250822').a, 36.5); perto(minima('ITUB4', '20250819', '20250821') - 0.01, 35.88, 0.001); assert.ok(dia('ITUB4', '20250828').h >= 38.27); perto(1.77 / 0.62, 2.85, 0.005);
assert.equal(dia('PETR4', '20251124').h, 32.75); assert.equal(dia('PETR4', '20251121').h, 32.74); assert.equal(dia('PETR4', '20251125').l, 32.09); perto(32.75 - 32.35, 0.40, 0.001);
assert.ok(faixa('VALE3', '20260102', '20260130').every((x) => x[4] > media('VALE3', x[0], 20))); assert.equal(dia('VALE3', '20260102').c, 72.38); assert.equal(dia('VALE3', '20260129').h, 89.5); assert.equal(dia('VALE3', '20260123').c, 85.02); assert.equal(dia('VALE3', '20260126').l, 82.18); assert.equal(dia('VALE3', '20260130').c, 84.32); perto(2.84 / 85.02 * 100, 3.3);
assert.deepEqual(['20251009', '20251010', '20251013'].map((d) => dia('BOVA11', d).h), [140.26, 139.45, 139.3]); assert.ok(dia('BOVA11', '20251014').h >= 139.31); assert.equal(dia('BOVA11', '20251016').c, 139.16); assert.equal(faixa('BOVA11', '20251014', '20261231').find((x) => x[2] >= 144.64)[0], '20251027'); assert.ok(minima('BOVA11', '20251014', '20251027') > 137.29); assert.equal(dia('BOVA11', '20251027').h, 144.95); assert.equal(faixa('BOVA11', '20251015', '20251027').length, 9); perto(5.33 / 139.31 * 100, 3.8); perto(5.33 / 2.02, 2.6);
assert.equal(dia('GGBR4', '20260213').h, 21.65); assert.equal(dia('GGBR4', '20260218').a, 21.7); assert.ok(dia('GGBR4', '20260224').l <= 21.04); assert.equal(minima('GGBR4', '20260301', '20260331') <= 18.77, true); assert.equal(dia('GGBR4', '20260128').h, 24.08); perto(0.66 / 21.7 * 100, 3.0);
assert.equal(dia('BOVA11', '20251205').h, 161.74); assert.equal(dia('BOVA11', '20251205').c, 154.18); assert.equal(dia('BOVA11', '20251209').l, 152.04); assert.ok(dia('BOVA11', '20251210').h > dia('BOVA11', '20251209').h); assert.equal(dia('BOVA11', '20251209').h, 155.67); assert.equal(dia('BOVA11', '20251215').h, 159.83); assert.equal(dia('BOVA11', '20251217').l, 153.41); assert.equal(dia('BOVA11', '20251217').h, 154.99); assert.ok(dia('BOVA11', '20251218').h > 154.99); assert.equal(dia('BOVA11', '20260114').h, 162.24);
perto(155.68 - 152.03, 3.65, 0.001); perto(161.74 - 155.68, 6.06, 0.001); perto(155 - 153.4, 1.6, 0.001); perto(161.74 - 155, 6.74, 0.001); perto(6.06 / 3.65, 1.66, 0.005); perto(6.74 / 1.6, 4.21, 0.005);
assert.equal(dia('BOVA11', '20260710').c, 175.01); assert.equal(dia('BOVA11', '20260716').c, 170.77); assert.equal(Math.max(...faixa('BOVA11', '20260612', '20260709').slice(-20).map((x) => x[2])), 171.72); assert.equal(dia('BOVA11', '20260721').l, 169.25); assert.ok(maxima('BOVA11', '20260722', '20260731') > 175);
assert.equal(dia('BOVA11', '20261002').c, 190); assert.ok(faixa('BOVA11', '20261005', '20261009').every((x) => x[4] > 186.6)); assert.equal(dia('BOVA11', '20261005').h, 207); assert.equal(dia('BOVA11', '20261030').l, 164.21);
assert.equal(dia('GGBR4', '20250610').h, 17.93); assert.equal(dia('GGBR4', '20250625').l, 15.69); assert.equal(maxima('GGBR4', '20250602', '20250930'), 17.93); assert.equal(minima('GGBR4', '20250602', '20250930'), 15.69); assert.equal(maxima('GGBR4', '20250701', '20250731'), 17.47); assert.equal(maxima('GGBR4', '20250801', '20250831'), 17.06); assert.equal(maxima('GGBR4', '20250901', '20250930'), 17.69); assert.equal(minima('GGBR4', '20250701', '20250731'), 15.81); assert.equal(minima('GGBR4', '20250801', '20250831'), 15.81); assert.equal(maxima('GGBR4', '20251001', '20251031'), 19.25);
perto(17.93 - 15.69, 2.24, 0.001); perto(15.69 + 2.24 / 3, 16.44, 0.01); perto(17.93 - 2.24 / 3, 17.18, 0.01); perto(1.21 / 2.24 * 100, 54, 0.1);
assert.equal(dia('BOVA11', '20260129').h, 183.14); assert.equal(dia('BOVA11', '20260225').h, 188.96); assert.equal(dia('BOVA11', '20260417').h, 195.73); assert.equal(minima('BOVA11', '20260130', '20260224'), 176.65); assert.equal(minima('BOVA11', '20260226', '20260416'), 171.59); assert.equal(dia('BOVA11', '20260619').l, 164.61); perto(188.96 / 183.14, 1.0318, 0.0001); perto(195.73 / 188.96, 1.0358, 0.0001);
assert.equal(dia('PETR4', '20260618').l, 37.41); assert.equal(dia('PETR4', '20260701').l, 37.4); assert.equal(maxima('PETR4', '20260618', '20260701'), 39.57); assert.equal(dia('PETR4', '20260708').c, 39.65); assert.equal(faixa('PETR4', '20260709', '20261231').find((x) => x[2] >= 41.74)[0], '20260722'); perto(39.57 + 2.17, 41.74, 0.001); perto(39.65 - 37.39, 2.26, 0.001); perto(41.74 - 39.65, 2.09, 0.001);
assert.equal(dia('WEGE3', '20250306').l, 46.28); assert.equal(dia('WEGE3', '20250314').l, 46.04); assert.equal(maxima('WEGE3', '20250306', '20250314'), 48.34); assert.equal(maxima('WEGE3', '20250317', '20250415'), 48.26); assert.equal(dia('WEGE3', '20250320').h, 48.26); assert.equal(dia('WEGE3', '20250407').l, 42.65);

/* ---------- exemplos, exercícios e provas ---------- */
const eq = [
  [(130600 - 130300), 300], [rs(300, 3), 180], [rs(200, 3), 120], [500 / 250, 2],
  [Math.round(7 / 9 * 100), 78], [Math.round(8 / 9 * 100), 89], [Math.round(0.9 / 1.2 * 100), 75], [Math.round(1.1 / 1.2 * 100), 92], [450 - 100, 350], [rs(800, 1), 160], [Math.round(0.3 / 3 * 100), 10],
  [130400 + 5, 130405], [130405 - 130145, 260], [rs(260, 3), 156], [(38.27 - 36.5) * 100, 177], [(36.5 - 35.88) * 100, 62], [rs(250, 1), 50], [Math.floor(200 / rs(250, 1)), 4], [Math.floor(200 / rs(400, 1)), 2], [24.8 + 0.01, 24.81], [24.45 - 0.01, 24.44], [Math.floor(150 / rs(300, 1)), 2], [rs(5, 3) * 2, 6], [6 * 200, 1200],
  [2 / 2, 1], [(50.1 - 50) / 2, 0.05], [(51.8 - 50) / 2, 0.9], [360 / rs(600, 1), 3], [270 / rs(450, 1), 3], [600 / 250, 2.4],
  [33.21 - 32.69, 0.52], [34.6 - 33.21, 1.39], [Math.round(1.39 / 0.52 * 100) / 100, 2.67], [rs(260, 4), 208], [130055 - 129795, 260], [129795 - 129300, 495], [Math.floor(160 / rs(260, 1)), 3], [rs(260, 3), 156], [0.84 / 0.42, 2],
  [rs(290, 3), 174], [0.54 * 200, 108], [12 / 50, 0.24],
  [40.41 - 39.89, 0.52], [42 - 40.41, 1.59], [Math.round(1.59 / 0.52 * 10) / 10, 3.1], [131355 - 130995, 360], [130995 - 130200, 795], [Math.round(795 / 360 * 10) / 10, 2.2], [rs(160, 5), 160], [rs(595, 5), 595], [Math.round(595 / 160 * 10) / 10, 3.7], [0.32 * 300, 96],
  [900 / 3, 300], [rs(230, 3), 138], [rs(550, 3), 330], [Math.round(330 / 138 * 10) / 10, 2.4], [rs(300, 2), 120], [rs(600, 2), 240], [rs(230, 4), 184], [120 - rs(230, 2), 28], [6 / 3, 2],
  [132305 - 131995, 310], [131995 - 131200, 795], [Math.round(795 / 310 * 10) / 10, 2.6], [800 / 8, 100], [500 / 10, 50], [600 / 5, 120], [360 / 6, 60],
  [21.5 + 1.5, 23], [21.6 - 19.99, 1.61], [Math.round(1.4 / 1.61 * 100) / 100, 0.87], [2.09 * 200, 418], [2.26 * 200, 452], [48 + 3, 51], [130405 - 130295, 110], [130600 - 130405, 195], [Math.round(195 / 110 * 10) / 10, 1.8], [130600 + 400, 131000],
  [Math.round(910 / 130000 * 1000) / 10, 0.7], [130455 - 130200, 255], [rs(255, 4), 204], [240 / rs(400, 1), 3], [rs(250, 5), 250], [rs(100, 3), 60], [rs(100, 6), 120],
  [0.4 * 200 - 0.6 * 100, 20], [22 * 180, 3960], [28 * 100, 2800], [1160 / 50, 23.2], [100 / 250, 0.4], [rs(150, 6), 180], [rs(200, 3), 120], [rs(400, 3), 240], [0.45 * 160 - 0.55 * 100, 17], [1 / 4, 0.25], [120 * 3, 360], [150 * 3, 450], [150 * 5, 750], [Math.round(0.6 ** 5 * 1000) / 10, 7.8],
  /* provas */
  [Math.round(5 / 7 * 100), 71], [130505 - 130295, 210], [Math.floor(180 / rs(250, 1)), 3], [Math.round((28.9 - 27.41) / (27.41 - 26.89) * 10) / 10, 2.9], [(49 - 40) / 3, 3], [32.5 + 2.5, 35], [0.4 * 250 - 0.6 * 100, 40], [(46.37 - 45.11) / (45.11 - 44.69), 3],
];
eq.forEach(([a, b], i) => assert.ok(Math.abs(a - b) < 0.006, 'conta ' + i + ': ' + a + ' != ' + b));
/* expectativa desenhada */
G.expectativa.s.forEach(([, v], j) => v.forEach((y, i) => perto(y, [0.3, 0.4, 0.5, 0.6][i] * 100 * (j + 1) - (1 - [0.3, 0.4, 0.5, 0.6][i]) * 100, 0.001)));
assert.ok(!/[+−-]\d+(,\d+)?R\b/.test(TXT), 'notação em R');
console.log('price_action: contas e casos conferidos (' + eq.length + ' contas)');
