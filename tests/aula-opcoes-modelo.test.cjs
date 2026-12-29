'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'opcoes-modelo', aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const { bs, iv, hv, serie, media, mediana, desvio, entradas, cadeia, opcao, pregoes, H, N, R } = M;
const P = (a, d) => H[a].find((x) => x[0] === d), J = '2027-01-15', DIAS = Object.keys(M.DIAS.dias.BOVA11), D28 = '2026-12-28';
const S = cadeia('BOVA11', D28).spot, v0 = iv(opcao('BOVA11', D28, 'BOVAA165').u, S, 165, 12, 'C');

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4);
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t + ' ' + t.i); }
});

test('put de 150 contra o modelo com a volatilidade da call de 165', () => {
  assert.equal(S, 164.58); assert.equal(pregoes(D28, J), 12); assert.equal(opcao('BOVA11', D28, 'BOVAM150').u, 0.13); assert.equal(opcao('BOVA11', D28, 'BOVAA165').u, 2.84);
  const m = bs(S, 150, 12, v0, 'P').p; perto(m, 0.01, 0.002); assert.ok(0.13 / m > 12); perto(v0 * 100, 17.7, 0.05); assert.ok(1 - 150 / S > 0.085 && 1 - 150 / S < 0.09);
  diz('164,58', '13 centavos', 'cerca de 1 centavo', 'mais de doze vezes', 'quase 9 por cento', '2,84', '13 reais');
});

test('árvore de um e dois passos, paridade e exercício antecipado', () => {
  const u = 28 / 25, d = 23 / 25, p = (1.01 - d) / (u - d); perto(u, 1.12, 1e-9); perto(d, 0.92, 1e-9); perto(p, 0.45, 1e-9);
  perto(3 / 5, 0.6, 1e-9); const emp = 1380 / 1.01; perto(emp, 1366.34); perto(1500 - emp, 133.66); assert.equal(60 * 25, 1500); assert.equal(60 * 28 - 1380, 300); perto((p * 3) / 1.01, 1.34);
  perto(25 / 1.01, 24.75); perto((p * 3) / 1.01 - 25 + 25 / 1.01, 1.09);
  const f = [25 * u * u, 25 * u * d, 25 * d * d]; perto(f[0], 31.36); perto(f[1], 25.76); perto(f[2], 21.16);
  const volta = (a, b) => (p * a + (1 - p) * b) / 1.01, c = f.map((x) => Math.max(0, x - 25)), cu = volta(c[0], c[1]), cd = volta(c[1], c[2]);
  perto(c[0], 6.36); perto(c[1], 0.76); perto(cu, 3.25); perto(cd, 0.34); perto(volta(cu, cd), 1.63);
  const d0 = (cu - cd) / 5, du = (c[0] - c[1]) / (f[0] - f[1]), dd = (c[1] - c[2]) / (f[1] - f[2]); perto(d0, 0.58); perto(du, 1, 1e-9); perto(dd, 0.17);
  assert.deepEqual([Math.round(d0 * 100), Math.round(du * 100), Math.round(dd * 100), 100 - 58, 58 - 17], [58, 100, 17, 42, 41]);
  const q = f.map((x) => Math.max(0, 26 - x)), pu = volta(q[0], q[1]), pd = volta(q[1], q[2]); perto(q[1], 0.24); perto(q[2], 4.84); perto(pd, 2.74); assert.equal(26 - 23, 3); assert.ok(26 - 28 < 0);
  const eur = volta(pu, pd), ame = volta(pu, Math.max(pd, 3)); perto(eur, 1.55); perto(ame, 1.69); perto(ame - eur, 0.14);
  diz('1 por cento', '0,6', '1.500', '1.380', '1.680', '1.366,34', '133,66', '1,34', '0,45', '24,75', '1,09', '31,36', '25,76', '21,16', '6,36', '3,25', '0,34', '1,63', '0,17', 'mais 42', 'vende 41', '0,24 ou 4,84', '2,74', '1,55', '1,69', '14 centavos');
});

function arvore(n) { const dt = 12 / 252 / n, u = Math.exp(v0 * Math.sqrt(dt)), q = (Math.exp(R * dt) - 1 / u) / (u - 1 / u), f = Math.exp(-R * dt); let v = Array.from({ length: n + 1 }, (_, j) => Math.max(0, S * u ** (2 * j - n) - 165)); for (let i = n; i > 0; i--) v = v.slice(1).map((x, j) => f * (q * x + (1 - q) * v[j])); return v[0]; }
test('árvore com muitos passos chega à fórmula; cinco entradas, juro, delta e chance', () => {
  for (const [n, x] of [[1, 3.44], [2, 2.65], [3, 3.04], [4, 2.76], [5, 2.96], [10, 2.82], [11, 2.89], [50, 2.85], [200, 2.84]]) perto(arvore(n), x);
  const b = bs(S, 165, 12, v0, 'C'); perto(b.p, 2.84); perto(12 / 252, 0.048, 0.001);
  perto(bs(S + 1, 165, 12, v0, 'C').p, 3.41); perto(bs(S, 165, 12, v0 + 0.05, 'C').p, 3.55); perto(bs(S, 165, 6, v0, 'C').p, 1.84); perto(bs(S, 166, 12, v0, 'C').p, 2.35); perto(b.delta, 0.54); perto(b.chance, 0.53);
  const d2 = (Math.log(S / 165) + (R - v0 * v0 / 2) * (12 / 252)) / (v0 * Math.sqrt(12 / 252)); perto((165 * (12 / 252) * Math.exp(-R * 12 / 252) * N(d2)) / 100, 0.04, 0.002);
  diz('3,44', '2,65', '3,04', '2,82', '2,84', '3,41', '57 centavos', '3,55', '1,84', '2,35', '4 centavos', '0,54', '0,53', '0,048');
});

test('a call de 165 e a put de 160 nos cinco pregões, e o sorriso de 28/12', () => {
  const h = (c) => DIAS.map((d) => opcao('BOVA11', d, c).u), spots = DIAS.map((d) => cadeia('BOVA11', d).spot);
  assert.deepEqual(spots, [162.3, 165, 163.16, 164.69, 164.58]); assert.deepEqual(h('BOVAA165'), [2.6, 3.77, 2.6, 2.87, 2.84]); assert.deepEqual(h('BOVAM160'), [1.69, 0.94, 1.28, 0.9, 0.74]); assert.ok(1 - 0.74 / 1.69 > 0.5);
  assert.deepEqual(DIAS.map((d) => pregoes(d, J)), [16, 15, 14, 13, 12]); const vi = DIAS.map((d, i) => iv(h('BOVAA165')[i], spots[i], 165, pregoes(d, J), 'C') * 100);
  [19.8, 19.4, 19.0, 16.5, 17.7].forEach((x, i) => perto(vi[i], x, 0.05)); perto((165 / 162.3 - 1) * 100, 1.7, 0.05); perto((3.77 / 2.6 - 1) * 100, 45, 0.5); perto(3.77 - 2.6, 1.17); perto(165 - 162.3, 2.7); assert.ok(163.16 - 162.3 > 0.85 && 163.16 - 162.3 < 0.9);
  for (const [c, k, t, x] of [['BOVAM150', 150, 'P', 25.4], ['BOVAM155', 155, 'P', 20.9], ['BOVAM160', 160, 'P', 18.7], ['BOVAA165', 165, 'C', 17.7], ['BOVAA170', 170, 'C', 17.4], ['BOVAA175', 175, 'C', 18.5]]) perto(iv(opcao('BOVA11', D28, c).u, S, k, 12, t) * 100, x, 0.05);
  assert.equal(opcao('BOVA11', D28, 'BOVAA156').u, 9.5); const minimo = S - 156 * Math.exp((-R * 12) / 252); perto(minimo, 9.53); assert.ok(9.5 < minimo);
  diz('162,30', '3,77', '1,7 por cento', '45 por cento', '163,16', '19,8 para 19', '16,5', '1,69', '0,94', '1,28', '0,90', '0,74', 'ganhou 1,17', '2,70', '25,4', '20,9', '18,7', '17,4', '18,5', '9,50', '9,53');
});

test('uma volatilidade só contra a tela: 569 comparações', () => {
  const L = [];
  for (const modo of ['atm', 'hv']) for (const a of ['PETR4', 'VALE3', 'BOVA11']) for (const d of DIAS) {
    const c = cadeia(a, d), n = pregoes(d, J), s = serie(a), i = s.findIndex((x) => x.d === d.replace(/-/g, ''));
    const atm = c.series.filter((x) => x.v === J && x.t === 'C' && x.n >= 50 && x.u > 0).sort((x, y) => Math.abs(x.k - c.spot) - Math.abs(y.k - c.spot))[0];
    const vol = modo === 'atm' ? iv(atm.u, c.spot, atm.k, n, 'C') : hv(s, i >= 0 ? i : s.length - 1);
    for (const x of c.series.filter((z) => z.v === J && z.n >= 100 && z.u >= 0.05)) { const m = bs(c.spot, x.k, n, vol, x.t).p; L.push({ modo, t: x.t, mo: (x.k / c.spot - 1) * 100, abaixo: m < x.u, rel: (m / x.u - 1) * 100 }); }
  }
  const A = L.filter((x) => x.modo === 'atm'), pertoDoPreco = A.filter((x) => Math.abs(x.mo) <= 2), put = A.filter((x) => x.t === 'P' && x.mo < -4), call = A.filter((x) => x.t === 'C' && x.mo > 4);
  assert.equal(A.length, 569); assert.equal(pertoDoPreco.length, 161); perto(mediana(pertoDoPreco.map((x) => x.rel)), -0.1, 0.05);
  assert.deepEqual([put.length, put.filter((x) => x.abaixo).length], [91, 90]); perto(mediana(put.map((x) => x.rel)), -41, 0.5);
  assert.deepEqual([call.length, call.filter((x) => Math.abs(x.rel) <= 5).length], [98, 17]); perto(mediana(call.map((x) => x.rel)), -1, 0.1);
  perto(mediana(L.filter((x) => x.modo === 'hv').map((x) => x.rel)), 29, 0.5);
  for (const [a, c, k, u, m] of [['PETR4', 'PETRM429', 38.94, 0.19, 0.11], ['VALE3', 'VALEM533', 53.39, 0.56, 0.41]]) { const ch = cadeia(a, D28), atm = ch.series.filter((x) => x.v === J && x.t === 'C' && x.n >= 50 && x.u > 0).sort((x, y) => Math.abs(x.k - ch.spot) - Math.abs(y.k - ch.spot))[0], o = opcao(a, D28, c); assert.equal(o.k, k); assert.equal(o.u, u); perto(bs(ch.spot, k, 12, iv(atm.u, ch.spot, atm.k, 12, 'C'), 'P').p, m); }
  diz('569 comparações', '161 casos', '0,1 por cento', '91 casos', 'Em 90', '41 por cento', '38,94', '19 centavos', 'dava 11', '53,39', '56 centavos', 'dava 41', '29 por cento', '17 de 98');
});

test('dias extremos nos seis ativos contra a curva normal', () => {
  const tot = [0, 0, 0]; let n = 0, bova;
  for (const a of M.ATIVOS) { const s = serie(a), r = s.slice(1).map((x, i) => Math.log(x.c / s[i].c)), m = media(r), sd = desvio(r), o = [2, 3, 4].map((k) => r.filter((x) => Math.abs(x - m) > k * sd).length); o.forEach((x, i) => (tot[i] += x)); n += r.length; if (a === 'BOVA11') bova = [r.length, ...o]; }
  const prev = (q, k) => q * 2 * (1 - N(k));
  assert.equal(n, 4452); assert.deepEqual(tot, [227, 44, 17]); assert.equal(Math.round(prev(n, 2)), 203); assert.equal(Math.round(prev(n, 3)), 12); assert.ok(prev(n, 4) < 1);
  assert.deepEqual(bova, [742, 28, 4, 3]); assert.equal(Math.round(prev(742, 2)), 34); assert.ok(prev(742, 4) < 0.1);
  perto((44.64 / 50.47 - 1) * 100, -11.55); assert.equal(P('WEGE3', '20250429')[4], 50.47); assert.equal(P('WEGE3', '20250430')[4], 44.64);
  const w = serie('WEGE3'), i = w.findIndex((x) => x.d === '20250430'); perto((hv(w, i - 1) / Math.sqrt(252)) * 100, 1.6, 0.05);
  assert.equal(P('PETR4', '20240308')[1], 35.9); perto((P('PETR4', '20240308')[4] / P('PETR4', '20240307')[4] - 1) * 100, -10.57); assert.ok(P('PETR4', '20240308')[2] < 39);
  perto((19.96 / 18.21 - 1) * 100, 9.61); assert.equal(P('GGBR4', '20241106')[4], 19.96); perto((172.42 / 201.69 - 1) * 100, -14.5, 0.05);
  diz('4.452 dias', '227, contra 203', '44, contra 12', 'De quatro, 17', '28 dias', '34 previstos', '11,55 por cento', '1,6 por cento', '10,57 por cento', '9,61 por cento', '14,5 por cento');
});

test('vender a put de 155: conta e janelas de 12 pregões', () => {
  assert.equal(opcao('BOVA11', D28, 'BOVAM155').u, 0.24); assert.equal(Math.round(0.24 * 1000), 240); assert.equal((155 - 140) * 1000 - 240, 14760); assert.ok(60 * 240 < 14760);
  const s = serie('BOVA11'); let cai = 0, tot = 0; for (let i = 0; i + 12 < s.length; i++) { tot++; if (s[i + 12].c / s[i].c < 155 / S) cai++; }
  assert.deepEqual([tot, cai, tot - cai], [731, 32, 699]); assert.equal(Math.round((cai / tot) * 100), 4); perto((1 - 155 / S) * 100, 5.8, 0.05);
  diz('24 centavos', '240 reais', '155 mil reais', '14.760', '731 janelas', 'Em 32', '4 em cada 100', 'sessenta acertos');
});

test('chance do modelo contra a frequência em 288 entradas', () => {
  const E = entradas(15); assert.equal(E.length, 288);
  const conta = (K, f) => [Math.round(E.reduce((s, e) => s + bs(100, K, 15, e.v * f, 'C').chance, 0)), E.filter((e) => e.F > K).length];
  assert.deepEqual([95, 100, 105, 110].map((K) => conta(K, 1)), [[242, 238], [157, 158], [63, 70], [21, 21]]);
  assert.deepEqual([95, 100, 105].map((K) => conta(K, 1.15)), [[233, 238], [154, 158], [70, 70]]);
  assert.equal(Math.round(media(E.map((e) => bs(100, 100, 15, e.v, 'C').delta)) * 100), 57); assert.equal(Math.round(158 / 2.88), 55);
  for (const [a, d, fim, s0, s1] of [['PETR4', '20260922', '20261014', 48.35, 58.11], ['BOVA11', '20261014', '20261105', 203.65, 163.03]]) { const s = serie(a), i = s.findIndex((x) => x.d === d); assert.equal(s[i + 15].d, fim); perto(s[i].c, s0); perto(s[i + 15].c, s1); perto(bs(s0, s0, 15, hv(s, i), 'C').chance, 0.53, 0.04); }
  const p = serie('PETR4'); perto(bs(48.35, 48.35, 15, hv(p, p.findIndex((x) => x.d === '20260922')), 'C').p, 1.91); perto(58.11 - 48.35, 9.76);
  diz('288 entradas', '242', 'houve 238', 'previa 157, houve 158', 'previa 63, houve 70', '57 em cada 100', '55 que aconteceram', 'vai a 154', 'vai a 70', '233', 'previa 21 e vieram 21', '48,35', '58,11', '1,91', '9,76', '203,65', '163,03');
});

test('PETRA45: tela, histórica, ofertas e tamanho', () => {
  const o = opcao('PETR4', D28, 'PETRA45'), s = serie('PETR4'); assert.deepEqual([o.k, o.u, o.b, o.a], [40.94, 1.53, 1.3, 1.53]);
  perto(iv(1.53, 41.63, 40.94, 12, 'C') * 100, 27.7, 0.05); perto(hv(s, s.length - 1) * 100, 34.9, 0.05); perto(bs(41.63, 40.94, 12, hv(s, s.length - 1), 'C').p, 1.78);
  assert.equal(Math.round(1.53 * 100), 153); assert.equal(Math.round(1.53 * 200), 306); perto(1.53 - 1.3, 0.23);
  diz('40,94', '1,53', '27,7', '34,9', '1,78', '153 reais', '306', '1,30', '23 centavos');
});
