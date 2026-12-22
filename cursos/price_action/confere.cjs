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
/* Bonificação em ações não é queda: preços anteriores à data ex são divididos pelo fator. Dividendos ficam sem ajuste. */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
const lista = {}, guarda = (n, v) => { (lista[n] = lista[n] || []).push(v); };
for (const [ativo, todos] of Object.entries(B3)) {
  const k = todos.filter((x) => x[0] <= FIM).map(([d, o, h, l, c]) => { let f = 1; for (const [ex, q] of EVENTOS[ativo] || []) if (d < ex) f *= q; return [d, o / f, h / f, l / f, c / f]; }), H = (i) => k[i][2], L = (i) => k[i][3], O = (i) => k[i][1], C = (i) => k[i][4];
  const mm = (i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += C(j); return s / n; };
  const amp = (i) => { let s = 0; for (let j = i - 20; j < i; j++) s += H(j) - L(j); return s / 20; };
  for (let i = 50; i < k.length; i++) {
    const r = H(i) - L(i), alto = r > 0 && (H(i) - C(i)) / r <= 0.2 + E, forca = alto && (C(i) - O(i)) / r >= 0.6 - E && r > amp(i);
    if (alto && !forca && i + 1 < k.length) add('altoSupera', H(i + 1) > H(i) + E);
    if (i + 1 < k.length) { add('baseSupera', H(i + 1) > H(i) + E); add('baseFecha', C(i + 1) > C(i) + E); if (forca) { add('forcaSupera', H(i + 1) > H(i) + E); add('forcaFecha', C(i + 1) > C(i) + E); } }
    const gap = (O(i) - C(i - 1)) / C(i - 1); if (Math.abs(gap) > E) { const g = Math.abs(gap) + E, fechou = gap > 0 ? L(i) <= C(i - 1) + E : H(i) >= C(i - 1) - E; add('gapTodos', fechou); add(g < 0.005 ? 'gapP' : g < 0.01 ? 'gapM' : 'gapG', fechou); if (g >= 0.005) add(gap > 0 ? 'gapAlta' : 'gapBaixa', fechou); }
    if (r > 0) { const po = (O(i) - L(i)) / r, pc = (C(i) - L(i)) / r; add('diaAlta', po <= 0.2 + E && pc >= 0.8 - E); add('diaBaixa', po >= 0.8 - E && pc <= 0.2 + E); add('abreExtremo', po <= 0.1 + E || po >= 0.9 - E); }
    if (i + 5 < k.length && C(i - 1) < C(i - 6) - E) { /* engolfo e martelo depois de queda de 5 pregões */
      const corpo = Math.abs(C(i) - O(i)), baixo = Math.min(O(i), C(i)) - L(i), cima = H(i) - Math.max(O(i), C(i)), sobe = C(i + 5) > C(i) + E, ret = 100 * (C(i + 5) / C(i) - 1);
      const engolfo = C(i - 1) < O(i - 1) - E && C(i) > O(i) + E && O(i) <= C(i - 1) + E && C(i) >= O(i - 1) - E && corpo > O(i - 1) - C(i - 1) + E;
      const martelo = r > 0 && baixo >= 2 * corpo - E && cima <= 0.1 * r + E && corpo >= 0.05 * r - E;
      add('queda5', sobe); guarda('queda5', ret); if (engolfo) { add('engolfo', sobe); guarda('engolfo', ret); } if (martelo) { add('martelo', sobe); guarda('martelo', ret); }
    }
  }
  let ult = -99;
  for (let i = 50; i + 10 < k.length; i++) {
    add('base10', C(i + 10) > C(i) + E);
    const nivel = Math.max(...k.slice(i - 20, i).map((x) => x[2]));
    if (C(i) > nivel + E && i - ult > 10) {
      ult = i; const prox = k.slice(i + 1, i + 6), volta = prox.some((x) => x[4] < nivel - E);
      add('volta', volta); add('toca', prox.some((x) => x[3] <= nivel + E)); add('sobe10', C(i + 10) > C(i) + E); add((C(i) - L(i)) / (H(i) - L(i)) >= 0.75 - E ? 'forteVolta' : 'fracoVolta', volta);
    }
  }
  const piv = [];
  for (let i = 3; i < k.length - 3; i++) { let ok = true; for (let j = 1; j <= 3; j++) if (L(i - j) <= L(i) + E || L(i + j) < L(i) - E) ok = false; if (ok) piv.push(i); }
  for (let p = 1; p < piv.length; p++) {
    const i = piv[p - 1], j = piv[p]; if (j - i < 5 || j - i > 40 || j < 50 || Math.abs(L(j) / L(i) - 1) > 0.015 + E) continue;
    const topo = Math.max(...k.slice(i, j + 1).map((x) => x[2])), fundo = Math.min(L(i), L(j)); if (topo / fundo - 1 < 0.03 - E || k.slice(j + 1, j + 4).some((x) => x[4] > topo)) continue;
    let conf = -1, fim = null; for (let q = j + 4; q < Math.min(k.length, j + 41); q++) { if (C(q) > topo) { fim = 'topo'; conf = q; break; } if (C(q) < fundo) { fim = 'fundo'; break; } }
    if (!fim) continue; add('duploConfirma', fim === 'topo'); if (fim !== 'topo') continue;
    const alvo = topo + (topo - fundo); let res = null, sai = 0; for (let q = conf + 1; q < k.length; q++) { if (L(q) < fundo - E) { res = false; sai = Math.min(fundo, O(q)); break; } if (H(q) >= alvo - E) { res = true; sai = Math.max(alvo, O(q)); break; } }
    if (res !== null) { add('duploAlvo', res); ac('dRel', (alvo - C(conf)) / (C(conf) - fundo)); ac('dRes', (sai - C(conf)) / C(conf)); }
  }
  let livre = 0;
  for (let i = 60; i < k.length; i++) {
    if (i < livre || !(C(i - 1) > mm(i - 1, 50) && mm(i - 1, 20) > mm(i - 1, 50)) || !(H(i - 1) < H(i - 2) - E && H(i - 2) < H(i - 3) - E && H(i) > H(i - 1) + E)) continue;
    const ent = Math.max(O(i), H(i - 1) + 0.01), alvo = Math.max(...k.slice(i - 15, i).map((x) => x[2])), stop = Math.min(...k.slice(i - 3, i).map((x) => x[3])) - 0.01;
    if (alvo <= ent) continue;
    const roda = (noDia) => { for (let q = i; q < k.length; q++) { if ((noDia || q > i) && L(q) <= stop + E) return [false, q, q > i ? Math.min(stop, O(q)) : stop]; if (H(q) >= alvo - E) return [true, q, q > i ? Math.max(alvo, O(q)) : alvo]; } return null; };
    const a = roda(false); if (!a) continue; const b = roda(true);
    add('pull', a[0]); add('pullDia', b[0]); add('pullTocaDia', L(i) <= stop + E); guarda(a[0] ? 'relGanha' : 'relPerde', (alvo - ent) / (ent - stop)); ac('pRel', (alvo - ent) / (ent - stop)); ac('pA', (a[2] - ent) / ent); ac('pB', (b[2] - ent) / ent); livre = a[1] + 1;
  }
  /* primeira (H1) e segunda (H2) entrada da mesma correção, com o topo dela como alvo */
  const usado = new Set();
  for (let i = 60; i < k.length; i++) {
    if (!(C(i - 1) > mm(i - 1, 50) && mm(i - 1, 20) > mm(i - 1, 50))) continue;
    let t = i - 15; for (let j = i - 14; j < i; j++) if (H(j) >= H(t)) t = j;
    let num = 0, armado = false, desde = t + 1, agora = false;
    for (let j = t + 1; j <= i; j++) { if (H(j) < H(j - 1) - E) armado = true; else if (H(j) > H(j - 1) + E && armado) { num++; armado = false; if (j === i) agora = true; else desde = j; } }
    if (!agora || num > 2 || H(i - 1) >= H(t) - E || usado.has(t + '/' + num)) continue; usado.add(t + '/' + num);
    const de = num === 2 ? desde : t + 1, ent = Math.max(O(i), H(i - 1) + 0.01), stop = Math.min(...k.slice(de, i).map((x) => x[3])) - 0.01, alvo = H(t); if (alvo <= ent) continue;
    for (const noDia of [0, 1]) for (let q = i; q < k.length; q++) {
      const bateu = (noDia || q > i) && L(q) <= stop + E, foi = !bateu && H(q) >= alvo - E; if (!bateu && !foi) continue;
      const sai = q === i ? (bateu ? stop : alvo) : bateu ? Math.min(stop, O(q)) : Math.max(alvo, O(q));
      add('H' + num + (noDia ? 'dia' : ''), foi); guarda('H' + num + (noDia ? 'dia' : ''), 100 * (sai / ent - 1)); if (!noDia) { guarda('risco' + num, 100 * (ent - stop) / ent); guarda('rel' + num, (alvo - ent) / (ent - stop)); } break;
    }
  }
}
const pc = (n) => Math.round((1000 * T[n][0]) / T[n][1]) / 10;
const bate = (n, casos, total, p) => { assert.deepEqual(T[n], [casos, total], n + ' ' + T[n]); assert.equal(pc(n), p, n); };
bate('forcaSupera', 233, 298, 78.2); bate('forcaFecha', 149, 298, 50); bate('altoSupera', 369, 481, 76.7); bate('baseSupera', 2009, 4146, 48.5); bate('baseFecha', 2090, 4146, 50.4);
bate('queda5', 960, 1936, 49.6); bate('engolfo', 35, 79, 44.3); bate('martelo', 13, 39, 33.3);
bate('volta', 66, 118, 55.9); bate('toca', 89, 118, 75.4); bate('sobe10', 60, 118, 50.8); bate('base10', 2171, 4092, 53.1); bate('forteVolta', 43, 79, 54.4); bate('fracoVolta', 23, 39, 59);
bate('gapTodos', 2577, 3906, 66); bate('gapP', 1766, 2166, 81.5); bate('gapM', 614, 1080, 56.9); bate('gapG', 197, 660, 29.8); bate('gapAlta', 416, 934, 44.5); bate('gapBaixa', 395, 806, 49);
bate('diaAlta', 355, 4152, 8.6); bate('diaBaixa', 389, 4152, 9.4); bate('abreExtremo', 1084, 4152, 26.1);
bate('duploConfirma', 38, 63, 60.3); bate('duploAlvo', 28, 38, 73.7); perto(soma.dRel / 38, 0.70, 0.005); perto((100 * soma.dRes) / 38, 1.92, 0.006);
bate('pull', 79, 162, 48.8); bate('pullDia', 68, 162, 42); assert.equal(T.pullTocaDia[0], 31); perto(soma.pRel / 162, 1.75, 0.005); perto((100 * soma.pA) / 162, 0, 0.005); perto((100 * soma.pB) / 162, -0.25, 0.006);
bate('H1', 121, 191, 63.4); bate('H1dia', 106, 191, 55.5); bate('H2', 34, 78, 43.6); bate('H2dia', 30, 78, 38.5);
const md = (n) => lista[n].reduce((s, x) => s + x, 0) / lista[n].length;
perto(md('queda5'), 0.03, 0.006); perto(md('engolfo'), 0.29, 0.006); perto(md('martelo'), -0.78, 0.006); perto(md('relGanha'), 1.25, 0.005); perto(md('relPerde'), 2.22, 0.006);
perto(md('H1'), 0.08, 0.006); perto(md('H1dia'), -0.12, 0.006); perto(md('H2'), -0.25, 0.006); perto(md('H2dia'), -0.42, 0.006); assert.ok(md('rel2') > md('rel1'));
/* faixa plausível do acerto (Wilson, 95%) */
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, m = (p + z * z / 2 / n) / d, s = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / d; return [Math.round(100 * (m - s)), Math.round(100 * (m + s))]; };
assert.deepEqual(wilson(79, 162), [41, 56]); assert.deepEqual(wilson(28, 38), [58, 85]); assert.deepEqual(wilson(22, 50), [31, 58]);
/* gráficos de barras usam os mesmos números */
assert.deepEqual(G['candle-medida'].s, [['Candle de força', [pc('forcaSupera'), pc('forcaFecha')]], ['Todos os dias', [pc('baseSupera'), pc('baseFecha')]]]);
assert.deepEqual(G['dia-tendencia'].s[0][1], [pc('diaAlta'), pc('diaBaixa'), Math.round(3408 / 4.152) / 10]);
assert.deepEqual(G['pullback-medido'].s[0][1], [pc('pull'), pc('pullDia')]);
assert.deepEqual(G['romp-medido'].s[0][1], [pc('toca'), pc('volta')]);
assert.deepEqual(G['gap-medido'].s[0][1], [pc('gapP'), pc('gapM'), pc('gapG')]);
assert.deepEqual(G['padroes-candle'].s[0][1], [pc('engolfo'), pc('martelo'), pc('queda5')]);
assert.deepEqual(G['entradas-medidas'].s.map((x) => x[1]), [[pc('H1'), pc('H2')], [pc('H1dia'), pc('H2dia')]]);
assert.equal(355 + 389, 744); assert.equal(4152 - 744, 3408); perto(3408 / 41.52, 82.1); perto(744 / 41.52, 17.9); assert.equal(298 - 233, 65); perto(65 / 2.98, 21.8); assert.equal(118 - 66, 52); perto(52 / 1.18, 44.1);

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

/* eficiência da PETR4, gatilho da ITUB4, H1 da BOVA11, salto de 26/10/2026 e bonificação da GGBR4 */
const efic = (c) => { let s = 0; for (let i = 1; i < c.length; i++) s += Math.abs(c[i] - c[i - 1]); return [Math.abs(c[c.length - 1] - c[0]), s, 100 * Math.abs(c[c.length - 1] - c[0]) / s]; };
const fe = (a, de, ate) => faixa(a, de, ate).map((x) => x[4]);
efic(fe('PETR4', '20250801', '20260115')).forEach((x, i) => perto(x, [0.42, 33.08, 1.3][i], [0.001, 0.001, 0.05][i])); efic(fe('PETR4', '20260122', '20260330')).forEach((x, i) => perto(x, [16.09, 26.97, 59.7][i], [0.001, 0.001, 0.05][i]));
perto(efic([100, 103, 101, 104, 102])[2], 20, 0.001); perto(efic([20, 21, 20, 22, 23])[2], 60, 0.001); perto(efic([50, 52, 51, 54])[2], 66.7);
perto(36.43 + 0.01 - 35.88, 0.56, 0.001); perto(0.62 / 0.56, 1.107, 0.001); perto(38.27 - 36.85, 1.42, 0.001); assert.ok(1.42 / (36.85 - 35.88) < 1.5); assert.ok(dia('PETR4', '20251124').h < 32.74 + 0.03);
assert.equal(minima('BOVA11', '20251211', '20260114'), 153.41);
assert.equal(minima('BOVA11', '20261005', '20261023'), 199.89); assert.equal(dia('BOVA11', '20261023').c, 201.69); assert.equal(dia('BOVA11', '20261026').a, 169);
assert.equal(dia('GGBR4', '20240417').c, 22.51); assert.equal(dia('GGBR4', '20240418').a, 18.93); perto(100 * (1 - 18.93 / 22.51), 15.9); perto(22.51 / 1.2, 18.76, 0.005); perto(100 * (18.93 / (22.51 / 1.2) - 1), 0.9);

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
  /* acréscimos da revisão */
  [0.488 * 1.75 - 0.512, 0.342], [0.488 * 1.25 - 0.512, 0.098], [0.5 * 1.1 - 0.5, 0.05], [0.5 * 2 - 0.5, 0.5], [24.95 - 24.44, 0.51], [24.81 - 24.44, 0.37], [Math.round(51 / 37 * 100), 138],
  [rs(200, 2), 80], [rs(400, 2) + rs(200, 2), 240], [rs(300, 3), 180], [(195 - 190) * 100, 500], [(169 - 190) * 100, -2100], [2 * 200, 400], [5 * 200, 1000], [131005 - 130945, 60],
  [130150 - 129920, 230], [130750 - 130150, 600], [Math.round(230 / 830 * 1000) / 10, 27.7], [130450 - 129920, 530], [130750 - 130450, 300], [Math.round(530 / 830 * 1000) / 10, 63.9], [Math.round(400 / 600 * 1000) / 10, 66.7], [500 / 800, 0.625],
  [(104 - 100) / 10, 0.4], [(112 - 104) / 10, 0.8], [0.35 * 150 - 65, -12.5], [0.35 * 250 - 65, 22.5], [Math.round(1000 / 1.7) / 10, 58.8], [600 / 30 * 5, 100], [30 / 5 * 30, 180], [450 / 25 * 5, 90],
  [rs(200, 5), 200], [rs(500, 5), 500], [rs(150, 6), rs(300, 3)], [33 / 1.1, 30], [Math.round((30.1 / 30 - 1) * 1000) / 10, 0.3], [0.62 * 80 - 0.38 * 150, -7.4], [Math.round(1000 * 100 / 280) / 10, 35.7], [0.7 * 60 - 0.3 * 160, -6],
  /* provas */
  [Math.round(5 / 7 * 100), 71], [130505 - 130295, 210], [Math.floor(180 / rs(250, 1)), 3], [Math.round((28.9 - 27.41) / (27.41 - 26.89) * 10) / 10, 2.9], [(49 - 40) / 3, 3], [32.5 + 2.5, 35], [0.4 * 250 - 0.6 * 100, 40], [(46.37 - 45.11) / (45.11 - 44.69), 3],
];
eq.forEach(([a, b], i) => assert.ok(Math.abs(a - b) < 0.006, 'conta ' + i + ': ' + a + ' != ' + b));
/* expectativa desenhada */
G.expectativa.s.forEach(([, v], j) => v.forEach((y, i) => perto(y, [0.3, 0.4, 0.5, 0.6][i] * 100 * (j + 1) - (1 - [0.3, 0.4, 0.5, 0.6][i]) * 100, 0.001)));
/* provas: uma certa por questão e no máximo 9 certas estritamente mais longas */
const quest = fs.readFileSync(path.join(__dirname, 'provas.md'), 'utf8').split(/\n(?=\? )/).slice(1).map((q) => [...q.matchAll(/^([-*]) (.*)$/gm)].map((m) => [m[1], m[2].length]));
assert.equal(quest.length, 36); quest.forEach((q) => { assert.equal(q.length, 4); assert.equal(q.filter((x) => x[0] === '*').length, 1); });
assert.ok(quest.filter((q) => q.find((x) => x[0] === '*')[1] > Math.max(...q.filter((x) => x[0] === '-').map((x) => x[1]))).length <= 9, 'certa quase sempre a mais longa');
assert.ok(!/[+−-]\d+(,\d+)?R\b/.test(TXT), 'notação em R');
console.log('price_action: contas e casos conferidos (' + eq.length + ' contas)');
