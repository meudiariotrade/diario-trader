'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'opcoes-gregas', aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const { bs, iv, hv, serie, media, entradas, cadeia, opcao, pregoes, H, R, ATIVOS } = M;
const P = (a, d) => H[a].find((x) => x[0] === d)[4], DIAS = Object.keys(M.DIAS.dias.BOVA11);
/* gregas de uma série de BOVA11 num dia, com a implícita do próprio preço */
const g = (d, c, a = 'BOVA11') => { const ch = cadeia(a, d), o = opcao(a, d, c), n = pregoes(d, o.v), v = iv(o.u, ch.spot, o.k, n, o.t); return { ...bs(ch.spot, o.k, n, v, o.t), ...o, S: ch.spot, dias: n, vi: v }; };
const C = (d) => g(d, 'BOVAA165'), Q = (d) => g(d, 'BOVAM165'), D = (n) => `2026-12-${n}`;

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 3);
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t + ' ' + t.i); }
});

test('a call de 165 de 22 para 23/12: esperado, veio e cada parcela', () => {
  const a = C(D(22)), b = C(D(23)), dS = b.S - a.S; assert.deepEqual([a.S, b.S, a.u, b.u], [163.16, 164.69, 2.6, 2.87]); perto(dS, 1.53);
  perto(a.delta, 0.47); perto(a.delta * dS, 0.72); perto(b.u - a.u, 0.27); assert.ok(0.27 / 0.72 > 1 / 3 && 0.27 / 0.72 < 0.4);
  const gm = (a.gama * dS * dS) / 2, vg = a.vega * (b.vi - a.vi) * 100; perto(gm, 0.06); perto(a.teta, -0.14); perto(vg, -0.38); perto(0.72 + 0.06 - 0.14 - 0.38, 0.27, 0.011); perto(a.vi * 100, 19, 0.05); perto(b.vi * 100, 16.5, 0.05);
  diz('163,16', '164,69', '1,53', '47 centavos', '72 centavos', '2,60 para 2,87', '27 centavos', 'mais 72 do delta, mais 6 do gama, menos 14 do teta e menos 38 do vega', 'de 19 para 16,5');
});

test('delta, gama, teta, vega e rô em 28 e 21/12', () => {
  const [a, b, c, d] = ['BOVAA160', 'BOVAA165', 'BOVAA170', 'BOVAA175'].map((k) => g(D(28), k)), p = Q(D(28));
  [0.81, 0.54, 0.25, 0.09].forEach((x, i) => perto([a, b, c, d][i].delta, x)); [0.041, 0.062, 0.051, 0.024].forEach((x, i) => perto([a, b, c, d][i].gama, x, 0.0006));
  perto(p.delta, -0.46); perto(b.delta - p.delta, 1, 0.01); perto(b.teta, -0.149, 0.0006); perto(p.teta, -0.064, 0.0006); perto(b.vega, 0.142, 0.0006); perto(c.vega, 0.114, 0.0006); perto(-b.teta / b.vega, 1, 0.1);
  perto(54 * 164.58, 8900, 20); assert.equal(Math.round(d.u * 100), 27); assert.equal(Math.round(d.delta * 100), 9);
  perto(g(D(28), 'BOVAA165').delta, 0.54); const em = (S) => bs(S, 165, 12, b.vi, 'C').delta; perto(em(165.58), 0.61); perto(em(166.58), 0.66); perto(em(163.58), 0.48);
  perto(0.54 * 2 + 0.01, 1.09); perto((0.062 * 4) / 2, 0.12); perto(1.09 + 0.12, 1.21);
  assert.equal(Math.round(-b.teta * 100), 15); assert.ok(0.15 / 2.84 > 0.05); perto(b.vega * 5 * 100, 71, 0.5); perto(c.vega * 5, 0.57); perto(c.u - bs(c.S, 170, 12, c.vi - 0.05, 'C').p, 0.52); assert.ok(0.52 / c.u > 0.5);
  const d2 = (Math.log(b.S / 165) + (R - b.vi ** 2 / 2) * (12 / 252)) / (b.vi * Math.sqrt(12 / 252)); perto((165 * (12 / 252) * Math.exp((-R * 12) / 252) * M.N(d2)) / 100, 0.04, 0.002);
  perto(C(D(21)).vega, 0.158, 0.0006); const fev = g(D(21), 'BOVAB165'); perto(fev.vega, 0.245, 0.001); perto(fev.u, 6.84); perto(fev.teta, -0.11); perto(C(D(21)).teta, -0.15);
  diz('0,54', '0,81', '0,25', '0,09', 'menos 0,46', '0,062', '0,61', '0,66', '0,48', '1,09', '12 centavos', '15 centavos', '6 centavos', '0,142', '71 reais', '4 centavos', '0,158', '0,245', '0,114', '57 centavos', 'Refazendo a conta, 52', '6,84', '11 centavos por pregão');
});

test('perda por pregão pelo prazo e pelo exercício', () => {
  for (const [n, x] of [[60, 1], [15, 3.7], [5, 10.7], [2, 26.1]]) { const q = bs(100, 100, n, 0.3, 'C'); perto((-q.teta / q.p) * 100, x, 0.05); }
  [['BOVAA160', 2.2], ['BOVAA165', 5.3], ['BOVAA170', 11.3], ['BOVAA175', 19.3]].forEach(([k, x]) => { const q = g(D(28), k); perto((-q.teta / q.u) * 100, x, 0.15); });
  const a = g(D(28), 'BOVAA160'), b = C(D(28)); assert.equal(Math.round(a.delta * 100), 81); assert.equal(Math.round(a.u * 100), 629); assert.deepEqual([b.n, a.n, b.b, b.a], [3389, 396, 2.51, 2.95]); perto((b.a - b.b) / -b.teta, 3, 0.1);
  assert.equal(Math.round(-g(D(28), 'BOVAA175').teta * 100), 5); assert.ok(175 / 164.58 - 1 > 0.06);
  diz('1 por cento', 'quase 4 por cento', 'quase 11 por cento', 'um quarto', '2,2 por cento', '5,3', '11,3', '19,3 por cento', '81 cotas', '629 reais', '3.389', '396', '2,51', '2,95', '44 centavos');
});

test('o movimento que paga o dia, em 288 entradas', () => {
  const emp = (q) => Math.sqrt((2 * -q.teta) / q.gama); const a = C(D(21)), b = C(D(28)); perto(-a.teta, 0.148, 0.0006); perto(a.gama, 0.05, 0.0006); perto(emp(a), 2.43); perto(emp(a) / a.S, 0.015, 0.001); perto(emp(b), 2.19); perto(emp(b) / b.S, 0.013, 0.001);
  const conta = (f) => { const q = []; for (const e of entradas(15)) { const lim = emp(bs(100, 100, 15, e.v * f, 'C')); let ant = 100; for (const x of e.dias) { q.push(((x.c - ant) / lim) ** 2); ant = x.c; } } const o = [...q].sort((x, y) => y - x), soma = (v) => v.reduce((s, x) => s + x, 0); return [q.length, q.filter((x) => x > 1).length, media(q), soma(o.slice(0, Math.round(q.length / 20))) / soma(q)]; };
  const x = conta(1); assert.deepEqual(x.slice(0, 2), [4320, 955]); assert.equal(4320 - 955, 3365); assert.equal(Math.round((955 / 4320) * 100), 22); assert.equal(Math.round(x[2] * 100), 95); assert.equal(Math.round(x[3] * 100), 46); assert.equal(Math.round(conta(1.15)[2] * 100), 75);
  diz('2,43', '1,5 por cento', '4.320', '22 de cada 100', '95 por cento', '46 por cento', '75 por cento', '2,19', '1,3 por cento');
});

test('os dois casos da Vale e o do BOVA11, com prêmio calculado', () => {
  const caso = (a, d) => { const s = serie(a), i = s.findIndex((x) => x.d === d), K = s[i].c, v = hv(s, i); return { s, i, em: (j) => (j < 15 ? { ...bs(s[i + j].c, K, 15 - j, v, 'C'), S: s[i + j].c, d: s[i + j].d } : { p: Math.max(0, s[i + 15].c - K), S: s[i + 15].c, d: s[i + 15].d }) }; };
  const a = caso('VALE3', '20260102'); perto(a.em(0).S, 72.38); perto(a.em(0).p, 2.21); perto(a.em(0).delta, 0.56); perto(a.em(0).gama, 0.081, 0.001); perto(a.em(0).teta, -0.083, 0.001);
  perto(a.em(3).S, 76.32); perto(a.em(3).delta, 0.85); assert.equal(a.em(3).d, '20260107'); perto(a.em(8).S, 78.92); perto(a.em(8).delta, 0.98); assert.ok(a.em(8).gama < 0.02); perto(a.em(15).S, 85.02); perto(a.em(15).p, 12.64); perto(12.64 / 2.21, 6, 0.3); perto((85.02 / 72.38 - 1) * 100, 17, 0.5);
  perto(0.56 * (85.02 - 72.38), 7.08); assert.ok(12.64 - 2.21 > 10); assert.ok(-a.em(14).teta < 0.04);
  const b = caso('VALE3', '20260608'); perto(b.em(0).S, 78.07); perto(b.em(0).p, 2.59); perto(b.em(0).delta, 0.56); perto(b.em(5).S, 81.16); perto(b.em(5).p, 4.13); perto(b.em(5).delta, 0.78); perto(b.em(10).S, 80.91); perto(b.em(10).p, 3.37); perto(b.em(10).delta, 0.82); perto(b.em(13).p, 1.22); perto(b.em(13).delta, 0.63); perto(b.em(15).S, 78.13); perto(b.em(15).p, 0.06); perto((4.13 / 2.59 - 1) * 100, 59, 0.5);
  const c = caso('BOVA11', '20260629'); perto(c.em(0).S, 170.21); perto(c.em(0).p, 3.18); perto(c.em(15).S, 170.3); perto(c.em(15).p, 0.09); assert.ok(Math.max(...c.s.slice(c.i, c.i + 16).map((x) => x.c)) > 174);
  diz('72,38', '2,21', '0,081', '76,32', '0,85', '78,92', '0,98', '85,02', '12,64', '17 por cento', '78,07', '2,59', '81,16', '4,13', '0,78', '80,91', '3,37', '1,22', '78,13', '6 centavos', '59 por cento', '170,21', '170,30', '3,18', '9 centavos');
});

/* pares de um pregão para o outro: 100 negócios ou mais nos dois, vencimento de 15/1 em diante, sem a PETR4 de 21 para 22 (dividendo) */
const PARES = (() => { const r = []; for (const a of ATIVOS) for (let i = 0; i < 4; i++) { const [d0, d1] = [DIAS[i], DIAS[i + 1]]; if (a === 'PETR4' && d0 === '2026-12-21') continue; const c0 = cadeia(a, d0), c1 = cadeia(a, d1); for (const s of c0.series) { if (s.n < 100 || s.v < '2027-01-15' || !(s.u > 0)) continue; const t = c1.series.find((x) => x.c === s.c); if (!t || t.n < 100 || !(t.u > 0) || t.k !== s.k) continue; const n0 = pregoes(d0, s.v), n1 = pregoes(d1, s.v), v0 = iv(s.u, c0.spot, s.k, n0, s.t), v1 = iv(t.u, c1.spot, t.k, n1, t.t); if (v0 < 0.05 || v0 > 2 || v1 < 0.05 || v1 > 2) continue; const q = bs(c0.spot, s.k, n0, v0, s.t), dS = c1.spot - c0.spot, e1 = q.delta * dS, e2 = e1 + (q.gama * dS * dS) / 2 + q.teta * (n0 - n1); r.push({ a, t: s.t, dS, real: t.u - s.u, e1, e2, e3: e2 + q.vega * (v1 - v0) * 100 }); } } return r; })();
test('422 mudanças reais: erro com delta, com gama e teta, e com vega', () => {
  assert.equal(PARES.length, 422); assert.deepEqual([...new Set(PARES.map((r) => r.a))].sort(), ['BOVA11', 'ITUB4', 'PETR4', 'VALE3']);
  const err = (k) => PARES.map((r) => Math.abs(r[k] - r.real)), s = (v) => v.reduce((a, b) => a + b, 0);
  perto(media(err('e1')) * 100, 10.6, 0.05); perto(media(err('e2')) * 100, 9.1, 0.05); perto(media(err('e3')) * 100, 1.3, 0.05); perto(media(PARES.map((r) => Math.abs(r.real))) * 100, 42.6, 0.05);
  assert.equal(PARES.filter((r) => Math.abs(r.e2 - r.real) < Math.abs(r.e1 - r.real)).length, 277); assert.deepEqual(['e1', 'e2', 'e3'].map((k) => Math.round(s(err(k)) * 100)), [4477, 3827, 548]);
  const c = PARES.filter((r) => r.t === 'C' && r.dS > 0), p = PARES.filter((r) => r.t === 'P' && r.dS < 0); assert.deepEqual([c.length, c.filter((r) => r.real < 0).length, p.length, p.filter((r) => r.real < 0).length], [154, 14, 72, 28]);
  assert.deepEqual([...new Set(p.filter((r) => r.real < 0).map((r) => `${r.a} ${r.dS.toFixed(2)}`))], ['BOVA11 -0.11']);
  diz('mesmo dia', '11 centavos', '422', '10,6 centavos', '42,6 centavos', '9,1 centavos', '277 dos 422', '1,3 centavo', '4.477 reais', '3.827', '548', 'Em 154 vezes', 'caiu em 14', 'em 72 vezes', 'em 28');
});

test('casos um a um: Petrobras, Vale, a put e a call do mesmo exercício e o feriado', () => {
  for (const [c, u0, u1, prev, v0, v1] of [['PETRA442', 1.36, 1.84, 0.49, null, null], ['PETRA429', 1.83, 2.27, 0.57, 30.9, 27]]) { const a = g(D(18), c, 'PETR4'), b = g(D(21), c, 'PETR4'); assert.deepEqual([a.u, b.u, a.k], [u0, u1, c === 'PETRA442' ? 40.73 : 39.98]); perto(a.delta * (b.S - a.S), prev); if (v0) { perto(a.vi * 100, v0, 0.05); perto(b.vi * 100, v1, 0.05); } }
  const a = g(D(22), 'VALEA558', 'VALE3'), b = g(D(23), 'VALEA558', 'VALE3'); assert.deepEqual([a.k, a.u, b.u, a.S, b.S], [55.89, 1.17, 1.04, 54.94, 55.1]); perto(a.vi * 100, 27.5, 0.05); perto(b.vi * 100, 24.7, 0.05);
  const x = C(D(23)), y = C(D(28)); assert.deepEqual([x.u, y.u, x.dias - y.dias], [2.87, 2.84, 1]); perto(x.teta, -0.14); perto(x.vi * 100, 16.5, 0.05); perto(y.vi * 100, 17.7, 0.05);
  diz('40,73', '1,36 para 1,84', '48.', '39,98', '1,83 para 2,27', '30,9 para 27', '55,89', '1,17 para 1,04', '54,94 para 55,10', '27,5 para 24,7', '2,87 para 2,84', '16,5');
});

test('soma das pernas: o par de 165 e a trava 165 com 170', () => {
  const c = C(D(22)), p = Q(D(22)), c1 = C(D(23)), p1 = Q(D(23)), dS = c1.S - c.S;
  perto(c.u + p.u, 5.7); perto(c1.u + p1.u, 5.34); perto(c1.u + p1.u - c.u - p.u, -0.36); perto(p.delta, -0.53); perto(c.delta + p.delta, -0.06); perto(c.teta + p.teta, -0.19); perto(c.vega + p.vega, 0.31);
  const part = [(c.delta + p.delta) * dS, ((c.gama + p.gama) * dS * dS) / 2, c.teta + p.teta, c.vega * (c1.vi - c.vi) * 100 + p.vega * (p1.vi - p.vi) * 100]; [-0.09, 0.13, -0.19, -0.2].forEach((x, i) => perto(part[i], x)); perto(part.reduce((a, b) => a + b, 0), -0.35);
  const v = g(D(22), 'BOVAA170'), v1 = g(D(23), 'BOVAA170'); perto(c.delta - v.delta, 0.24); perto(c.teta - v.teta, -0.04); perto(c.vega - v.vega, 0.04); perto(c1.u - v1.u - (c.u - v.u), 0.19); assert.equal(Math.round(-c.teta * 100), 14);
  const b = C(D(28)), w = g(D(28), 'BOVAA170'); for (const [S, x] of [[155, 0.17], [160, 0.78], [165, 2.04], [170, 3.5], [175, 4.47], [180, 4.85]]) perto(bs(S, 165, 12, b.vi, 'C').p - bs(S, 170, 12, w.vi, 'C').p, x);
  diz('5,70', 'menos 0,53', '19 reais por pregão', '31 reais por ponto', '5,34', '36 centavos', 'menos 9 centavos', 'mais 13', 'menos 19', 'menos 20', 'menos 35', 'delta 0,24', 'ganhou 19');
});

test('proteger o delta nas 288 entradas', () => {
  const E = entradas(15), roda = (passo) => E.map((e) => { const g0 = bs(100, 100, 15, e.v, 'C'), S = [100, ...e.dias.map((x) => x.c)]; let caixa = g0.p, h = 0; for (let j = 0; j < 15; j++) { if (passo && j % passo === 0) { const d = bs(S[j], 100, 15 - j, e.v, 'C').delta; caixa -= (d - h) * S[j]; h = d; } caixa *= Math.exp(R / 252); } return (caixa + h * S[15] - Math.max(0, S[15] - 100)) / g0.p; });
  const dp = (v) => Math.round(M.desvio(v) * 100), pior = (v) => +(-Math.min(...v)).toFixed(1); const [a, b, c] = [0, 5, 1].map(roda);
  assert.deepEqual([dp(a), dp(b), dp(c)], [158, 64, 40]); assert.deepEqual([pior(a), pior(b), pior(c)], [5.6, 4.2, 1.6]);
  assert.equal(P('PETR4', '20260922'), 48.35); assert.equal(P('PETR4', '20261014'), 58.11);
  diz('288 entradas', '158 por cento', '64 por cento', 'todo dia, 40', '5,6 vezes', '4,2', '1,6', '48,35', '58,11');
});

test('o salto do Itaú e os cenários', () => {
  const a = bs(48.3, 46, 15, 0.43, 'P'), b = bs(41.7, 46, 14, 0.6, 'P'); assert.equal(P('ITUB4', '20261023'), 48.3); assert.equal(P('ITUB4', '20261026'), 41.7); assert.equal(H.ITUB4.find((x) => x[0] === '20261026')[1], 42); assert.equal(P('ITUB4', '20261030'), 38.69);
  perto(a.p, 0.92); perto(a.delta, -0.28); perto(b.p, 4.94); perto((41.7 / 48.3 - 1) * 100, -13.7, 0.05); perto(48.3 - 41.7, 6.6); perto(-a.delta * 6.6, 1.83); perto(b.p - a.p, 4.02); assert.ok(4.02 > 2 * 1.83); perto(4.94 * 1000 - 920, 4020, 0.1); perto(46 - 41.7, 4.3);
  const c = C(D(28)), em = (q, dv) => bs(c.S * (1 + q), 165, 11, c.vi + dv, 'C').p; perto(c.delta * c.S * 0.05, 4.48); perto(em(-0.05, 0), 0.27); perto(c.u - 0.27, 2.57); perto(em(0.05, 0), 8.96); perto(8.96 - c.u, 6.12);
  const p = g(D(28), 'BOVAM160'); assert.equal(p.u, 0.74); perto(-p.delta * p.S * 0.1 + p.u, 3.95); perto(bs(p.S * 0.9, 160, 11, p.vi + 0.1, 'P').p, 11.51); perto((P('BOVA11', '20261026') / P('BOVA11', '20261023') - 1) * 100, -14.5, 0.05);
  diz('48,30', '92 centavos', 'menos 0,28', '41,70', '13,7 por cento', '4,94', '1,83', '4,02', '920 reais', '4.940', '4.020', '46 mil reais', '38,69', '4,48', '27 centavos', '8,96', '6,12', '74 centavos', '3,95', '11,51', '14,5 por cento');
});

test('o plano em reais: 200 calls de 165', () => {
  const c = C(D(28)); assert.equal(Math.round(200 * c.u), 568); assert.ok(200 * c.u <= 600); assert.equal(Math.round(200 * c.delta), 109); assert.equal(Math.round(-200 * c.teta), 30); assert.equal(Math.round(200 * c.vega), 28);
  perto(200 * (c.u - bs(c.S, 165, 7, c.vi, 'C').p), 163, 0.5);
  assert.equal(Math.round(300 * c.u), 852);
  diz('852 reais', '600 reais', '2,84', '568 reais', '108 cotas', '30 reais por pregão', '28 reais por ponto', '163 reais');
});
