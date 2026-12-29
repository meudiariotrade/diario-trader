'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const M = require('../cursos/opcoes/medir.cjs'), { bs, iv, media, mediana } = M;
const ID = 'opcoes-premio', aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => M.H[a].find((x) => x[0] === d), fator = (d) => Math.exp((-M.R * d) / 252);
const DIAS = Object.keys(M.DIAS.dias.PETR4), O = (a, d, c) => M.opcao(a, d, c), spot = (a, d) => M.cadeia(a, d).spot;

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  assert.ok(aula.fontes.length >= 3); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t + ' ' + t.i); }
});

test('PETR4 em 22/12, BOVA11 em 21/12 e a mesma série nos cinco dias', () => {
  const a = O('PETR4', '2026-12-21', 'PETRA45'), b = O('PETR4', '2026-12-22', 'PETRA45');
  assert.deepEqual([a.k, a.u, b.k, b.u, spot('PETR4', '2026-12-21'), spot('PETR4', '2026-12-22')], [41.98, 1.07, 40.94, 1.13, 41.57, 40.8]); perto(41.98 - 40.94, 1.04); perto(41.57 - 40.8, 0.77); perto(41.98 - 41.57, 0.41); perto(40.94 - 40.8, 0.14);
  assert.deepEqual(DIAS.map((d) => O('PETR4', d, 'PETRA45').u), [0.76, 1.07, 1.13, 1.22, 1.53]);
  const s = DIAS.map((d) => spot('BOVA11', d)), c = DIAS.map((d) => O('BOVA11', d, 'BOVAA160').u), t = c.map((x, i) => Math.round((x - Math.max(0, s[i] - 160)) * 100) / 100);
  assert.deepEqual(s, [162.3, 165, 163.16, 164.69, 164.58]); assert.deepEqual(c, [5.64, 7.6, 5.73, 6.35, 6.29]); assert.deepEqual(t, [3.34, 2.6, 2.57, 1.66, 1.71]);
  perto(165 - 162.3, 2.7); perto(7.6 - 5.64, 1.96); perto(164.58 - 162.3, 2.28); perto(6.29 - 5.64, 0.65); perto(164.58 - 160, 4.58);
  assert.deepEqual([155, 160, 165, 170, 175].map((k) => { const o = O('BOVA11', '2026-12-21', 'BOVAA' + k); return Math.round((o.u - Math.max(0, 165 - k)) * 100) / 100; }), [1.68, 2.6, 3.77, 1.57, 0.55]);
  perto(P('BOVA11', '20261127')[2], 180.45); perto(623, (175 - 165 - 3.77) * 100, 0.5); perto(2123, (190 - 165 - 3.77) * 100, 0.5);
  diz('41,57', '40,80', '77 centavos', '1,07 para 1,13', '1,04', '41,98', '40,94', '41 centavos', 'faltavam 14', '180,45', '162,30', '5,64', '3,34', '2,60', '1,96', '5,73', '2,57', '6,35', '1,66', '6,29', '1,71', '2,28', '0,65', '1,68 na call 155', '3,77 na 165', '1,57 na 170', '0,55 na 175', '623 reais', '2.123', '1,22 no 23', '1,53 no 28');
});

test('fatia do tempo por distância e puts abaixo do intrínseco (janeiro, 30 negócios ou mais)', () => {
  const faixas = [[-9, -0.05], [-0.05, -0.01], [-0.01, 0.01], [0.01, 0.05], [0.05, 9]], f = faixas.map(() => []), abaixo = { C: [0, 0], P: [0, 0] };
  for (const a of M.ATIVOS) for (const d of DIAS) { const c = M.cadeia(a, d); for (const o of c.series) { if (o.v !== '2027-01-15' || o.n < 30) continue; const fora = (o.t === 'C' ? o.k - c.spot : c.spot - o.k) / c.spot, intr = Math.max(0, o.t === 'C' ? c.spot - o.k : o.k - c.spot); f[faixas.findIndex(([x, y]) => fora > x && fora <= y)].push(Math.max(0, o.u - intr) / o.u); abaixo[o.t][1]++; if (o.u < intr - 1e-9) abaixo[o.t][0]++; } }
  assert.deepEqual(f.map((v) => v.length), [145, 202, 130, 246, 306]); assert.equal(f.flat().length, 1029); assert.equal(246 + 306, 552);
  perto(mediana(f[0]) * 100, 2.3, 0.05); perto(mediana(f[1]) * 100, 32, 0.5); perto(media(f[2]) * 100, 91, 0.5); for (const v of [f[3], f[4]]) assert.ok(v.every((x) => x === 1));
  assert.deepEqual([abaixo.P, abaixo.C], [[77, 502], [0, 527]]);
  diz('1.029', '2,3 por cento', '145 casos', '32 por cento', '202 casos', '552 cotações', '91 por cento', '130 casos', '77 das 502', '527 calls, nenhuma');
});

test('288 entradas: ação sobe e a call calculada perde; casos da B3', () => {
  const E = M.entradas(15); assert.equal(E.length, 288);
  const conta = (h, K) => { const v = E.filter((e) => e.dias[h - 1].c > 100), p = v.filter((e) => bs(e.dias[h - 1].c, K, 15 - h, e.v, 'C').p < bs(100, K, 15, e.v, 'C').p); return [v.length, p.length, Math.round((p.length / v.length) * 100)]; };
  assert.deepEqual(conta(10, 100).slice(0, 2), [158, 45]); assert.equal(conta(10, 100)[2], 28); assert.deepEqual(conta(10, 105).slice(0, 2), [158, 76]); assert.deepEqual(conta(5, 100), [147, 24, 16]); assert.deepEqual(conta(5, 105).slice(0, 2), [147, 44]);
  assert.equal(158 - 45, 113); assert.equal(158 - 76, 82);
  const caso = (a, d, fim, tp) => { const s = M.serie(a), i = s.findIndex((x) => x.d === d), j = i + 15; assert.equal(s[j].d, fim); const k = s[i].c, e = E.find((x) => x.a === a && x.d === d); assert.ok(e, a + d); return [Math.round(bs(k, k, 15, e.v, tp).p * 100), Math.round(Math.max(0, tp === 'C' ? s[j].c - k : k - s[j].c) * 100)]; };
  assert.deepEqual(caso('GGBR4', '20260922', '20261014', 'C'), [95, 30]); assert.deepEqual(caso('WEGE3', '20251003', '20251024', 'C'), [77, 497]); assert.deepEqual(caso('VALE3', '20250227', '20250324', 'C'), [147, 85]); assert.deepEqual(caso('BOVA11', '20260213', '20260310', 'P'), [332, 323]);
  perto(25.64 + 0.95, 26.59); perto(P('GGBR4', '20261005')[2], 27.13); perto(P('GGBR4', '20261014')[4], 25.94); assert.ok(41.37 / 36.4 > 1.13); perto(182.98 - 179.75, 3.23); assert.deepEqual([497 - 77, 147 - 85, 332 - 323, 95 - 30], [420, 62, 9, 65]);
  diz('288 entradas', '158 casos', 'Em 45', '28 em cada 100', '76 dos mesmos 158', '147 vezes', 'em 24', 'em 44', '25,64', '95 reais', '25,94', '30 reais', 'perdeu 65', '27,13', '26,59', '36,40', '77 reais', '41,37', '4,97', 'Ganho de 420', '56,30', '57,15', '147 reais', '85', 'prejuízo de 62', '182,98', '332 reais', '179,75', '323 reais', 'perdeu 9 reais', '3,23');
});

test('prazo: janeiro contra fevereiro, e a tabela do modelo', () => {
  const c = [], p = [], par = [], raiz = [], dias = [];
  for (const a of M.ATIVOS) for (const d of DIAS) {
    const cad = M.cadeia(a, d), f = (t, v) => cad.series.filter((o) => o.t === t && o.v === v && o.n >= 20 && Math.abs(o.k / cad.spot - 1) < 0.02), J = '2027-01-15', F = '2027-02-19';
    for (const t of ['C', 'P']) for (const A of f(t, J)) { const B = f(t, F).find((o) => o.k === A.k); if (!B) continue; (t === 'C' ? c : p).push(B.u / A.u); const r = M.pregoes(d, F) / M.pregoes(d, J); dias.push(r); raiz.push(Math.sqrt(r)); }
    for (const A of f('C', J)) { const B = f('C', F).find((o) => o.k === A.k), Q = f('P', J).find((o) => o.k === A.k), R = f('P', F).find((o) => o.k === A.k); if (B && Q && R) par.push((B.u + R.u) / (A.u + Q.u)); }
  }
  assert.deepEqual([c.length, p.length, par.length], [64, 61, 60]); perto(media(dias), 2.7, 0.05); perto(media(raiz), 1.63); perto(mediana(c), 1.83); perto(mediana(p), 1.54); perto(mediana(par), 1.7);
  for (const [d, v] of [[60, 7.37], [30, 4.9], [15, 3.3], [5, 1.81]]) perto(bs(100, 100, d, 0.3, 'C').p, v); assert.ok(3.3 > 7.37 - 4.9);
  diz('2,7 vezes', '1,63', '64 calls', '1,83', '61 puts', '1,54', '60 casos', '1,70', '7,37', '4,90', '3,30', '1,81');
});

test('paridade em todos os pares, caixa de quatro pernas e piso', () => {
  const pares = (d) => M.ATIVOS.flatMap((a) => { const c = M.cadeia(a, d); return c.series.filter((o) => o.t === 'C').flatMap((C) => { const Q = c.series.find((o) => o.t === 'P' && o.k === C.k && o.v === C.v); if (!Q) return []; const teo = c.spot - C.k * fator(M.pregoes(d, C.v)); return [{ a, C, Q, teo, e: C.u - Q.u - teo }]; }); });
  const x = pares('2026-12-21'), abs = x.map((r) => Math.abs(r.e)); assert.equal(x.length, 380); perto(media(abs), 0.145, 0.0006); perto(mediana(abs), 0.11, 0.005); assert.equal(DIAS.reduce((n, d) => n + pares(d).length, 0), 1782);
  const big = x.reduce((a, b) => (Math.abs(b.e) > Math.abs(a.e) ? b : a)); assert.deepEqual([big.a, big.C.k, big.Q.n], ['VALE3', 62.39, 8]); perto(Math.abs(big.e), 0.91);
  const q = x.filter((r) => [r.C.b, r.C.a, r.Q.b, r.Q.a].every((v) => v != null)), folga = q.filter((r) => r.C.b - r.Q.a - r.teo > 1e-4 || r.teo - (r.C.a - r.Q.b) > 1e-4); assert.deepEqual([q.length, folga.length], [118, 10]);
  perto(fator(15), 0.99241, 0.00001); perto(165 * fator(15), 163.75); perto(165 - 165 * fator(15), 1.25); perto(3.77 - 2.31, 1.46);
  const o = (c) => O('BOVA11', '2026-12-21', c), c1 = o('BOVAA160'), c2 = o('BOVAA170'), p1 = o('BOVAM160'), p2 = o('BOVAM170');
  perto(c1.u - c2.u + p2.u - p1.u, 10.09); perto(10 * fator(15), 9.92); perto(c1.a - c2.b + p2.a - p1.b, 10.18); const venda = c1.b - c2.a + p2.b - p1.a; perto(venda, 10.04); perto((venda / fator(15) - 10) * 100, 12, 0.5);
  const put = O('BOVA11', '2026-12-18', 'BOVAM170'); assert.equal(put.u, 7.05); perto(170 - 162.3, 7.7); perto(170 * fator(M.pregoes('2026-12-18', put.v)) - 162.3, 6.32);
  const i = o('BOVAA155'); assert.equal(i.u, 11.68); assert.equal(i.b, null); perto((11.68 - 10) * 100, 168);
  diz('380 pares', '14 centavos e meio', '11 centavos', '1.782', '91 centavos', '62,39', '8 negócios', '118 pares', '10 pares', '0,99241', '163,75', '1,25', '1,46', '9,92', '10,09', '10,18', '10,04', '12 reais', '7,05', '7,70', '6,32', '11,68', '168 reais');
});

test('preço velho, oferta larga e o tamanho em reais', () => {
  const v = O('BOVA11', '2026-12-28', 'BOVAA156'); assert.equal(v.u, 9.5); perto(spot('BOVA11', '2026-12-28') - 156 * fator(M.pregoes('2026-12-28', v.v)), 9.53); assert.ok(iv(9.5, 164.58, 156, 12, 'C') < 0.01);
  const w = O('BOVA11', '2026-12-28', 'BOVAA160'); assert.deepEqual([w.u, w.b, w.a], [6.29, 4.98, 6.39]); perto(6.29 - 4.98, 1.31); perto(6.39 - 4.98, 1.41); perto((1.41 / 4.98) * 100, 28, 0.5);
  const g = O('GGBR4', '2026-12-18', 'GGBRA234'); assert.deepEqual([g.k, g.n, g.b, g.a], [23.53, 148, 1.01, 1.51]);
  assert.equal(O('BOVA11', '2026-12-28', 'BOVAA165').u, 2.84); assert.equal(O('BOVA11', '2026-12-28', 'BOVAA170').u, 0.92); perto((170.92 / 164.58 - 1) * 100, 3.9, 0.05); assert.equal(10000 * 0.01, 100); assert.equal(Math.floor(100 / 92), 1); assert.equal(2 * 92, 184);
  diz('9,50', '9,53', '4,98', '6,39', '131 reais', '1,41', '28 por cento', '148 negócios', '1,01', '1,51', '284 reais', '92', '170,92', '3,9 por cento', '184 reais');
});
