'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const { AJ, B3, acha, mede, comum, queda, subida, longo, amp, ampMed, med, O, H, L, C } = R;
const ID = 'candles-continuacao', raw = fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8'), aula = JSON.parse(raw), roteiro = require('../cursos/videoaulas/' + ID + '.cjs');
const tudo = JSON.stringify(roteiro.blocos);
const fala = (...t) => t.forEach((x) => assert.ok(tudo.includes(x), 'falta na aula: ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.equal(r(a, n), b);
const P = (a, d) => B3[a].find((x) => x[0] === d), ix = (a, d) => B3[a].findIndex((x) => x[0] === d);
const all = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) all.push({ k, i, v, d: v[i][0] });
const alta = (x) => x[C] > x[O], baixa = (x) => x[C] < x[O], dentro = (v, i) => v[i][H] < v[i - 1][H] && v[i][L] > v[i - 1][L];
const m = (l, h = 5) => mede(l, h), sma = (v, i, n) => med(v.slice(i - n + 1, i + 1).map((x) => x[C]));
const tend = (v, i) => i >= 60 && v[i][C] > sma(v, i, 50) && sma(v, i, 50) > sma(v, i - 10, 50);
const recuo = (n) => all.filter((o) => { for (let j = 0; j < n; j++) if (!(o.v[o.i - j][C] < o.v[o.i - j - 1][C])) return false; return tend(o.v, o.i); });

test('30 minutos, limite por bloco, 4 perguntas, fontes, JSON em dia, sem travessão', () => {
  const n = aula.blocos.map((b) => V.texto(b).length), tot = n.reduce((a, b) => a + b, 0);
  assert.ok(tot / 14.2 >= 1800, 'segundos ' + tot / 14.2); assert.ok(tot >= 25700 && tot <= 27500, 'letras ' + tot); assert.ok(n.every((x) => x <= G.LIMITE));
  assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), raw);
  assert.ok(!/—/.test(raw)); assert.ok(!/\bR\b(?!\$)/.test(tudo));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11), b.t);
});
test('candle dentro: contagem, lado rompido primeiro e dois dentro seguidos', () => {
  assert.equal(acha('dentro').length, 547);
  const lado = (l) => { const o = [0, 0, 0]; for (const { v, i } of l) { const mae = v[i - 1]; let q = 2; if (i + 5 >= v.length) continue; for (let j = i + 1; j <= i + 5; j++) { const a = v[j][H] > mae[H], b = v[j][L] < mae[L]; if (a && b) break; if (a) { q = 0; break; } if (b) { q = 1; break; } } o[q]++; } return o; };
  const a = all.filter((o) => dentro(o.v, o.i) && alta(o.v[o.i - 1]) && longo(o.v, o.i - 1) && subida(o.v, o.i - 1)), b = all.filter((o) => dentro(o.v, o.i) && baixa(o.v[o.i - 1]) && longo(o.v, o.i - 1) && queda(o.v, o.i - 1));
  assert.deepEqual([a.length, lado(a), b.length, lado(b)], [41, [23, 15, 3], 44, [12, 29, 3]]); assert.equal(m(a).pct, 53.7); assert.equal(comum(subida, 5).pct, 54.4);
  ig(med(a.map((o) => (o.v[o.i][C] - o.v[o.i - 1][L]) / amp(o.v[o.i - 1]))) * 100, 53, 0);
  assert.equal(all.filter((o) => dentro(o.v, o.i) && dentro(o.v, o.i - 1)).length, 23);
  fala('547', '41 casos', 'Em 23', 'Em 15', '44 casos', 'Em 29', 'Em 12', '54 de cada 100', '53 por cento', '23 vezes');
});
test('barra estreita: tamanho dos cinco candles seguintes e distância andada', () => {
  const nr = all.filter((o) => [1, 2, 3, 4, 5, 6].every((j) => amp(o.v[o.i]) < amp(o.v[o.i - j]))), big = all.filter((o) => amp(o.v[o.i]) >= 2 * ampMed(o.v, o.i));
  const tam = (l) => r(med(l.filter((o) => o.i + 5 < o.v.length).map((o) => med(o.v.slice(o.i + 1, o.i + 6).map(amp)) / ampMed(o.v, o.i)))), anda = (l) => r(med(l.filter((o) => o.i + 5 < o.v.length).map((o) => Math.abs(o.v[o.i + 5][C] / o.v[o.i][C] - 1) * 100)));
  assert.deepEqual([nr.length, big.length, tam(nr), tam(all), tam(big), anda(nr), anda(all), anda(big)], [626, 175, 0.97, 1.03, 1.27, 2.74, 2.84, 3.24]);
  fala('626', '0,97', '1,03', '175', '1,27', '2,74', '2,84', '3,24');
});
test('recuo de três dias em tendência, com e sem a entrada na máxima', () => {
  const l = recuo(3).filter((o) => o.i + 11 < o.v.length); assert.equal(l.length, 137);
  assert.equal(m(l).pct, 43.8); assert.equal(m(all.filter((o) => tend(o.v, o.i))).pct, 53.1);
  const passou = (o) => o.v[o.i + 1][H] > o.v[o.i][H], sim = l.filter(passou), nao = l.filter((o) => !passou(o)); assert.deepEqual([sim.length, nao.length, m(sim).pct, m(nao).pct], [45, 92, 57.8, 37]);
  const opera = (lista, n) => { const R2 = []; let stop = 0; for (const o of lista) { const { v, i } = o; if (i + 11 >= v.length || !passou(o)) continue; const ent = Math.max(v[i][H] + 0.01, v[i + 1][O]), st = Math.min(...v.slice(i - n + 1, i + 1).map((x) => x[L])) - 0.01; let sai = null; for (let j = i + 2; j <= i + 10; j++) if (v[j][L] <= st) { sai = Math.min(v[j][O], st); stop++; break; } R2.push((sai ?? v[i + 10][C]) / ent - 1); } return [R2.length, R2.filter((x) => x > 0).length, stop, r(100 * med(R2))]; };
  assert.deepEqual(opera(l, 3), [45, 16, 29, 0.48]); assert.equal(opera(all.filter((o) => tend(o.v, o.i)), 3)[3], 0.55);
  assert.deepEqual([recuo(4).length, m(recuo(4)).pct, recuo(5).length, m(recuo(5)).pct], [55, 47.3, 22, 50]);
  fala('137', '44 de cada 100', 'em 53', 'disparou em 45', 'outras 92', '16 ganharam', '29 bateram', '0,48', '0,55', '37 em cada 100', 'contra 58', '55 casos', '22 de cinco', '47 e 50');
});
test('quanto a pausa devolveu', () => {
  const g = [[0, 0], [0, 0]];
  for (const v of Object.values(AJ)) {
    const e = [], usado = {}; const junta = (z) => { const u = e.at(-1); if (u && u.t === z.t) { if (z.t === 'T' ? z.p >= u.p : z.p <= u.p) e[e.length - 1] = z; } else e.push(z); };
    for (let i = 6; i < v.length; i++) {
      const c = i - 3, w = v.slice(c - 3, c + 4); if (v[c][H] === Math.max(...w.map((x) => x[H]))) junta({ t: 'T', i: c, p: v[c][H] }); if (v[c][L] === Math.min(...w.map((x) => x[L]))) junta({ t: 'F', i: c, p: v[c][L] });
      const [A, B, P2] = e.slice(-3); if (!P2 || P2.t !== 'F' || P2.p <= A.p || usado[A.i + '.' + B.i]) continue; usado[A.i + '.' + B.i] = 1; if (v.slice(B.i + 1, i + 1).some((y) => y[H] > B.p || y[L] < P2.p)) continue;
      const q = g[(B.p - P2.p) / (B.p - A.p) < 0.5 ? 0 : 1]; for (let j = i + 1; j < v.length; j++) { const up = v[j][H] > B.p, dn = v[j][L] < P2.p; if (up || dn) { q[0]++; if (up && !dn) q[1]++; break; } }
    }
  }
  assert.deepEqual(g, [[30, 14], [75, 32]]); ig((14 / 30) * 100, 47, 0); ig((32 / 75) * 100, 43, 0);
  ig(((54.78 - 52.17) / (54.78 - 45.67)) * 100, 29, 0); ig(((47.37 - 42.46) / (47.37 - 41.67)) * 100, 86, 0); assert.equal((30 - 26) / (30 - 20), 0.4);
  fala('30 casos, topo novo em 14', '47 de cada 100', '75 casos, topo novo em 32', 'ou 43', '29 por cento', '86 por cento');
});
test('três métodos, separação, gap tasuki e gap simples', () => {
  assert.deepEqual([acha('metodoAlta').length, acha('metodoBaixa').length], [1, 0]);
  const s = m(acha('separaAlta')); assert.deepEqual([s.n, s.sobe, s.media], [17, 9, -0.63]);
  const tk = all.filter((o) => { const v = o.v, a = v[o.i - 2], b = v[o.i - 1], c = v[o.i]; return alta(a) && alta(b) && b[L] > a[H] && baixa(c) && c[O] <= b[C] && c[O] >= b[O] && c[C] < b[O] && c[C] > a[H] && subida(v, o.i - 2); });
  const tb = all.filter((o) => { const v = o.v, a = v[o.i - 2], b = v[o.i - 1], c = v[o.i]; return baixa(a) && baixa(b) && b[H] < a[L] && alta(c) && c[O] >= b[C] && c[O] <= b[O] && c[C] > b[O] && c[C] < a[L] && queda(v, o.i - 2); });
  assert.deepEqual([tk.map((o) => o.k + o.d), tb.length], [['VALE320261110', 'GGBR420260507', 'BOVA1120240228'], 0]);
  const q = tk.map((o) => (o.v[o.i + 5][C] / o.v[o.i][C] - 1) * 100); ig(q[0], -6.9, 1); assert.ok(q[1] < 0 && q[1] > -1 && q[2] < 0 && q[2] > -1);
  assert.deepEqual([acha('gapAlta').length, m(acha('gapAlta')).pct], [117, 55.6]);
  fala('1 caso', '17 casos', 'em 9', '0,63', '3 casos de alta', '6,9 por cento', '117', '56 de cada 100', 'contra 54');
});
test('casos reais: preços, saltos e contas de tamanho', () => {
  ig(48.76 - 47.7, 1.06); ig(48.76 - 42, 6.76); ig((1 - 42 / 48.76) * 100, 13.9, 1); assert.equal(P('ITUB4', '20261026')[1], 42); assert.ok(P('ITUB4', '20261019')[2] === 48.75 && P('ITUB4', '20261020')[2] > 48.75);
  assert.ok((500 * 6.76) / 1.06 > 3000); assert.deepEqual([P('VALE3', '20261106')[2], P('VALE3', '20261109')[4], P('VALE3', '20261110')[4], P('VALE3', '20261117')[4]], [64.28, 66.11, 64.8, 60.34]); fala('mais de 3 mil', '64,28', '66,11', '64,80', '60,34');
  ig(66.9 - 65.9, 1); ig(67.7 - 65.9, 1.8); assert.equal(P('VALE3', '20251128')[1], 67.7); assert.equal(P('VALE3', '20251204')[2], 72.39);
  ig(59.69 - 57.53, 2.16); ig(59.69 - 51.2, 8.49); ig(200 * 8.49, 1698, 0); ig(200 * 2.16, 432, 0); assert.ok(P('PETR4', '20261020')[3] < 57.53 && P('PETR4', '20261023')[2] > 59.69);
  ig(34.89 - 34.41, 0.48); ig((38.3 / 34.89 - 1) * 100, 9.8, 1); assert.equal(P('ITUB4', '20250520')[4], 38.3);
  ig(61.36 - 60.13, 1.23); assert.equal(Math.floor(400 / 1.23), 325); ig(300 * 1.23, 369, 0); ig((66.17 - 61.36) / 1.23, 3.9, 1); assert.equal(300 * 0.2, 60); assert.equal(300 / 60, 5);
  assert.ok(P('ITUB4', '20250314')[3] >= 33.3 && P('ITUB4', '20250317')[3] >= 33.3);
  fala('48,76', '42,00', 'quase 14', '1,06', '6,76', '67,70', '1,80', '72,39', '2,16', '8,49', '1.700', '34,89', '9,8 por cento', '61,36', '60,13', '1,23', '325', '369', '66,17', '5 contratos');
});
