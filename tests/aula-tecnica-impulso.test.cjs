'use strict';
/* Videoaula "Impulso, correção e rompimento": refaz toda conta e estatística falada. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-impulso', AULA = require('../cursos/videoaulas/' + ID + '.cjs'), FALA = AULA.blocos.flatMap((b) => b.f.map((f) => f[0])).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não traz: ' + x); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Ajuste pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento, volume]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5] * f]; })]));
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, perto = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const P = (a, d) => { const x = B3[a].find((q) => q[0] === d); assert.ok(x, a + ' ' + d); return x; }, ix = (a, d) => B3[a].findIndex((q) => q[0] === d);
/* Amplitude verdadeira de cada dia. */
const amplitudes = (L) => L.map((x, i) => (i ? Math.max(x[2], L[i - 1][4]) - Math.min(x[3], L[i - 1][4]) : x[2] - x[3]));
const sim = (v, k) => v.filter((x) => x[k]).length;

/* Topos e fundos alternados pela regra dos n vizinhos. */
function pivos(L, n) {
  const z = [];
  for (let i = n; i < L.length - n; i++) { const w = L.slice(i - n, i + n + 1); for (const [s, col, fn] of [['T', 2, Math.max], ['F', 3, Math.min]]) { if (L[i][col] !== fn(...w.map((x) => x[col]))) continue; const q = [s, i, L[i][col]], u = z.at(-1); if (u && u[0] === s) { if (s === 'T' ? q[2] >= u[2] : q[2] <= u[2]) z[z.length - 1] = q; } else z.push(q); } }
  return z;
}
/* Correção: fundo A, topo B, fundo C acima de A. Compra no fechamento que confirma C; ganha se passar de B antes de perder C
 * (no mesmo dia, conta a perda). "acaso": as mesmas distâncias percentuais aplicadas a todos os dias do mesmo ativo. */
function correcoes(n) {
  const R = [];
  for (const L of Object.values(D)) {
    const z = pivos(L, n);
    for (let i = 2; i < z.length; i++) {
      const [A, B, C] = z.slice(i - 2, i + 1); if (A[0] !== 'F' || C[2] <= A[2]) continue; const j = C[1] + n; if (j >= L.length) continue;
      const px = L[j][4]; if (L.slice(C[1] + 1, j + 1).some((x) => x[2] > B[2] || x[3] < C[2]) || px >= B[2] || px <= C[2]) continue;
      let fim = null; for (let k = j + 1; k < L.length; k++) { if (L[k][3] < C[2]) { fim = 0; break; } if (L[k][2] > B[2]) { fim = 1; break; } } if (fim === null) continue;
      const imp = L.slice(A[1] + 1, B[1] + 1), cor = L.slice(B[1] + 1, C[1] + 1), up = B[2] / px - 1, dn = 1 - C[2] / px; let w = 0, t = 0;
      for (let k = 0; k < L.length - 1; k++) { const p = L[k][4]; for (let m = k + 1; m < L.length; m++) { if (L[m][3] < p * (1 - dn)) { t++; break; } if (L[m][2] > p * (1 + up)) { t++; w++; break; } } }
      R.push({ fim, acaso: w / t, vol: media(cor.map((x) => x[5])) < media(imp.map((x) => x[5])), amp: media(cor.map((x) => x[2] - x[3])) <= media(imp.map((x) => x[2] - x[3])), tempo: cor.length <= imp.length, prof: (B[2] - C[2]) / (B[2] - A[2]) <= 0.5 });
    }
  }
  return R;
}
const taxa = (v) => media(v.map((x) => x.fim)) * 100, acaso = (v) => media(v.map((x) => x.acaso)) * 100;
/* Rompimento: fechamento acima da maior máxima dos 20 pregões anteriores, 10 pregões entre um caso e outro. */
function rompimentos() {
  const R = [];
  for (const L of Object.values(D)) {
    const c = L.map((x) => x[4]), a = amplitudes(L); let ult = -99;
    for (let i = 20; i < L.length - 20; i++) {
      const h = Math.max(...L.slice(i - 20, i).map((x) => x[2])); if (!(c[i] > h && i - ult > 10)) continue; ult = i;
      const atr = media(a.slice(i - 14, i)), v = L.slice(i + 1, i + 21).findIndex((x) => x[3] <= h);
      R.push({ i, L, volta: v >= 0, quando: v + 1, dentro: c.slice(i + 1, i + 6).some((x) => x < h), alta: c[i + 20] > c[i], longe: (c[i] - h) / atr >= 0.5, corpo: (c[i] - L[i][1]) / (L[i][2] - L[i][3]) >= 0.5, est: (c[i - 1] - c[i - 11]) / atr >= 2, segue: c[i + 1] > c[i] });
    }
  }
  return R;
}

test(ID + ': 30 minutos ou mais, blocos no limite, 4 perguntas, fontes, JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/' + ID + '.json')), n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(total / 14.2 >= 1800, total); assert.ok(total >= 25700 && total <= 27500, total); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join()); assert.ok(n.length >= 15 && n.length <= 17);
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5); assert.equal(le('src/studies/videoaulas/' + ID + '.json'), G.montar(ID)); assert.doesNotMatch(le('cursos/videoaulas/' + ID + '.cjs'), /—/);
  for (const b of a.blocos) for (const f of b.f) if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11), JSON.stringify(f.t.i));
});

test('abertura e casos do BOVA11 e da Petrobras', () => {
  assert.equal(Math.max(...B3.BOVA11.filter((x) => x[0] >= '20260901' && x[0] < '20261002').map((x) => x[2])), 186.6); assert.equal(P('BOVA11', '20261002')[4], 190); assert.equal(ix('BOVA11', '20261005') - ix('BOVA11', '20261002'), 1); assert.equal(P('BOVA11', '20261005')[4], 204.35); assert.ok(204.35 / 190 - 1 > 0.07); assert.equal(P('BOVA11', '20261103')[4], 163.01);
  assert.equal(ix('PETR4', '20260319') - ix('PETR4', '20260213'), 22); perto(48.13 - 36.53, 11.6, 0.001); assert.ok((48.13 / 36.53 - 1) * 100 > 31 && (48.13 / 36.53 - 1) * 100 < 32); diz('11,60', 'quase 32 por cento', 'Vinte e dois pregões');
  /* junho de 2025: nota alta que falhou */
  const i = (d) => ix('PETR4', d), imp = D.PETR4.slice(i('20250609') + 1, i('20250623') + 1), cor = D.PETR4.slice(i('20250623') + 1, i('20250630') + 1);
  assert.deepEqual([P('PETR4', '20250609')[3], P('PETR4', '20250623')[2], P('PETR4', '20250630')[3], P('PETR4', '20250714')[2], P('PETR4', '20250718')[3]], [28.86, 33.34, 31.1, 32.77, 30.6]); assert.deepEqual([imp.length, cor.length], [9, 5]); perto((33.34 - 31.1) / (33.34 - 28.86), 0.5, 0.001);
  assert.ok(media(cor.map((x) => x[5])) < media(imp.map((x) => x[5])) / 2); assert.ok(media(cor.map((x) => x[2] - x[3])) < media(imp.map((x) => x[2] - x[3])) / 2); assert.ok(D.PETR4.slice(i('20250624'), i('20250718') + 1).every((x) => x[2] < 33.34)); assert.equal(D.PETR4.slice(i('20250701')).find((x) => x[3] < 31.1)[0], '20250718');
  /* março de 2026: a correção feia */
  const im2 = D.PETR4.slice(i('20260213') + 1, i('20260319') + 1), co2 = D.PETR4.slice(i('20260319') + 1, i('20260323') + 1); assert.equal(co2.length, 2); assert.ok(media(co2.map((x) => x[2] - x[3])) / media(im2.map((x) => x[2] - x[3])) > 1.8); assert.ok(media(co2.map((x) => x[5])) > media(im2.map((x) => x[5])));
  perto((48.13 - 44.32) / (48.13 - 36.53), 0.33, 0.005); assert.equal(i('20260326') - i('20260323'), 3); assert.ok(P('PETR4', '20260326')[2] > 48.13); assert.equal(P('PETR4', '20260330')[2], 50.69); assert.ok(50.69 - 44.32 > 6); assert.deepEqual(P('PETR4', '20260323').slice(1, 5), [44.42, 46.18, 44.32, 46.03]);
});

test('gatilho e tamanho da mão', () => {
  assert.equal(P('PETR4', '20260323')[2], 46.18); assert.equal(P('PETR4', '20260324')[1], 46.4); perto(46.4 - 44.31, 2.09, 0.001); assert.equal(Math.floor(300 / 2.09), 143); assert.equal(Math.floor(600 / 2.09), 287); perto(48.13 - 46.4, 1.73, 0.001); perto(50.69 - 46.4, 4.29, 0.001);
  perto(48.14 - 44.31, 3.83, 0.001); assert.equal(Math.floor(300 / 3.83), 78); perto(50.69 - 48.14, 2.55, 0.001); assert.equal(Math.round(78 * 2.55), 199); assert.equal(Math.round(143 * 4.29), 613);
  assert.equal(171205 - 170695, 510); perto(510 * 0.2, 102, 0.001); assert.equal(Math.floor(300 / 102), 2);
  diz('46,18', '46,40', '44,31', '2,09', '143 ações', '1,73', '4,29', '48,14', '3,83', '78 ações', '2,55', '199 reais', '613', '510 pontos', '102 reais');
});

test('nota da correção contra um dia comum', () => {
  const R = correcoes(2); assert.equal(R.length, 146); perto(taxa(R), 52.1); perto(acaso(R), 52.5);
  const q = (x) => ['vol', 'amp', 'tempo', 'prof'].filter((k) => x[k]).length; perto(taxa(R.filter((x) => q(x) >= 3)), 49.2); perto(taxa(R.filter((x) => q(x) <= 2)), 54.3);
  for (const [k, a, b] of [['vol', 49.5, 56.9], ['amp', 51.1, 53.4], ['tempo', 50.8, 57.1]]) { perto(taxa(R.filter((x) => x[k])), a); perto(taxa(R.filter((x) => !x[k])), b); }
  const r3 = correcoes(3), r5 = correcoes(5); assert.deepEqual([r3.length, r5.length], [98, 59]); perto(taxa(r3), 48); perto(acaso(r3), 52.4); perto(taxa(r5), 52.5); perto(acaso(r5), 51.3);
  diz('146 correções', '52 em cada 100', '52 e meio', '49 em 100', 'Com dois ou menos, 54', '49 e meio', '57 quando', '98 casos: 48', '59 casos: 52 e meio');
});

test('três a cinco barras vermelhas numa alta', () => {
  const sma = (c, p, i) => media(c.slice(i - p + 1, i + 1)), base = [], g = { 3: [], 4: [], 5: [] };
  for (const L of Object.values(D)) { const c = L.map((x) => x[4]); for (let i = 59; i < L.length - 5; i++) { if (!(sma(c, 20, i) > sma(c, 50, i))) continue; const r = { s: c[i + 5] > c[i], r: c[i + 5] / c[i] - 1 }; base.push(r); let n = 0; while (L[i - n][4] < L[i - n][1]) n++; if (g[n]) g[n].push(r); } }
  const t = (v) => media(v.map((x) => x.s)) * 100; assert.deepEqual([g[3].length, g[4].length, g[5].length], [127, 67, 38]); perto(t(base), 49.4); perto(t(g[3]), 43.3); perto(t(g[4]), 41.8); perto(t(g[5]), 36.8); perto(media(g[5].map((x) => x.r)) * 100, -1.3); perto(media(base.map((x) => x.r)) * 100, 0);
  assert.equal(P('ITUB4', '20261019')[4], 47.9); assert.equal(P('ITUB4', '20261026')[4], 41.7); assert.equal(ix('ITUB4', '20261026') - ix('ITUB4', '20261019'), 5); assert.equal(P('ITUB4', '20261030')[4], 38.69);
  for (const d of ['20261019', '20261030']) { const i = ix('ITUB4', d); assert.ok(B3.ITUB4.slice(i - 4, i + 1).every((x) => x[4] < x[1])); }
  const alta = B3.ITUB4[ix('ITUB4', '20261030') + 5][4] / 38.69 - 1; assert.ok(alta > 0.075 && alta < 0.08, alta);
  diz('49 vezes', 'em 43', 'quatro, 42', 'cinco, 37', 'só 38 casos', '47,90', '41,70', '38,69', 'quase 8 por cento', 'menos 1,3 por cento');
});

test('121 rompimentos: força, esticado, continuidade e volta ao nível', () => {
  const R = rompimentos(); assert.equal(R.length, 121); assert.equal(sim(R, 'alta'), 60);
  let n = 0, s = 0; for (const L of Object.values(D)) for (let i = 20; i < L.length - 21; i++) { n++; s += L[i + 20][4] > L[i][4]; } perto((s / n) * 100, 53.3);
  const par = (k) => [R.filter((x) => x[k]), R.filter((x) => !x[k])];
  const [lo, co] = par('longe'); assert.deepEqual([lo.length, sim(lo, 'dentro'), sim(lo, 'alta'), co.length, sim(co, 'dentro'), sim(co, 'alta')], [51, 21, 25, 70, 45, 35]);
  const [cg, cp] = par('corpo'); assert.deepEqual([cg.length, sim(cg, 'alta'), cp.length, sim(cp, 'alta')], [91, 40, 30, 20]);
  const [es, ca] = par('est'); assert.deepEqual([es.length, sim(es, 'alta'), sim(es, 'volta'), ca.length, sim(ca, 'alta'), sim(ca, 'volta')], [39, 24, 35, 82, 36, 70]);
  const [sg, ns] = par('segue'); assert.deepEqual([sg.length, sim(sg, 'alta'), ns.length, sim(ns, 'alta')], [56, 34, 65, 26]);
  /* a partir do fechamento do dia seguinte, quando dá para saber */
  const dep = (v) => v.map((x) => x.L[x.i + 21][4] / x.L[x.i + 1][4] - 1), a = dep(sg), b = dep(ns); assert.deepEqual([a.filter((x) => x > 0).length, b.filter((x) => x > 0).length], [28, 30]); perto(media(a) * 100, -0.14, 0.006); perto(media(b) * 100, -0.06, 0.006);
  assert.deepEqual([sim(R, 'volta'), sim(R, 'dentro'), R.filter((x) => x.quando === 1).length, R.filter((x) => x.quando >= 1 && x.quando <= 3).length], [105, 66, 56, 83]);
  diz('121 rompimentos', '60 dos 121', '53 em cada 100', '41 em cada 100', '64.', '91 casos', '44 em cada 100', '30 de corpo pequeno', 'ou 67', '39 casos', 'Os outros 82', '62 de cada 100', '90 contra 85', '61 em cada 100', '50 em cada 100', '0,14', '0,06', '105 tocaram', '87 em cada 100', '66 chegaram', 'Entre os 105 que voltaram, 56', '83 nos três');
});

test('casos reais de rompimento', () => {
  const caso = (t, d) => { const i = ix(t, d); return { h: Math.max(...B3[t].slice(i - 20, i).map((x) => x[2])), c: B3[t][i][4], prox: B3[t][i + 1][4], v: B3[t][i + 20], i }; };
  const w = caso('WEGE3', '20240620'); assert.deepEqual([w.h, w.c, w.v[0], w.v[4]], [39.82, 40.78, '20240718', 47.4]); assert.ok(B3.WEGE3.slice(w.i + 1, w.i + 21).every((x) => x[3] > w.h));
  const f = caso('WEGE3', '20250424'); assert.deepEqual([f.h, f.c, f.prox], [47.64, 48.59, 49.89]); assert.equal(P('WEGE3', '20250430')[4], 44.64); assert.ok(P('WEGE3', '20250430')[1] < P('WEGE3', '20250429')[3]); assert.equal(Math.round((f.v[4] / f.c - 1) * 100), -10);
  const p = caso('PETR4', '20260915'); assert.deepEqual([p.h, p.c, p.prox, p.v[0], p.v[4]], [49.73, 50.43, 48.65, '20261014', 58.11]);
  const q = caso('PETR4', '20241007'); assert.deepEqual([q.h, q.c, q.prox, q.v[0], q.v[4]], [38.25, 38.37, 37.6, '20241104', 35.5]); perto(38.37 - 38.25, 0.12, 0.001);
});
