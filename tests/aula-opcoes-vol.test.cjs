'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const M = require('../cursos/opcoes/medir.cjs'), { bs, iv, hv, media, desvio, serie } = M;
const ID = 'opcoes-vol', aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), pt = (a, b) => perto(a, b, 0.05), DIAS = Object.keys(M.DIAS.dias.PETR4), O = (a, d, c) => M.opcao(a, d, c), spot = (a, d) => M.cadeia(a, d).spot;
const J = '2027-01-15', F = '2027-02-19', T = (d, v = J) => M.pregoes(d, v), ivo = (a, d, o, p = o.u) => iv(p, spot(a, d), o.k, T(d, o.v), o.t) * 100;
const ret = (s, i) => Math.log(s[i].c / s[i - 1].c), realizada = (s, i) => Math.sqrt(media(Array.from({ length: 15 }, (_, j) => ret(s, i + 1 + j) ** 2)) * 252), quando = (a, d) => { const s = serie(a); return [s, s.findIndex((x) => x.d === d)]; };

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  assert.ok(aula.fontes.length >= 3); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t + ' ' + t.i); }
});

test('call 165 do dia 22 ao 23, série nos cinco dias, call da Petrobras e vega', () => {
  const a = O('BOVA11', '2026-12-22', 'BOVAA165'), b = O('BOVA11', '2026-12-23', 'BOVAA165'); assert.deepEqual([a.u, b.u, spot('BOVA11', '2026-12-22'), spot('BOVA11', '2026-12-23')], [2.6, 2.87, 163.16, 164.69]);
  const v22 = ivo('BOVA11', '2026-12-22', a), deveria = bs(164.69, 165, T('2026-12-23'), v22 / 100, 'C').p; pt(v22, 19); pt(ivo('BOVA11', '2026-12-23', b), 16.5); perto(deveria, 3.23); perto(deveria - 2.87, 0.36); perto(deveria - 2.6, 0.63); perto(164.69 - 163.16, 1.53); perto(2.87 - 2.6, 0.27); assert.ok(v22 - ivo('BOVA11', '2026-12-23', b) > 2.4);
  [19.8, 19.4, 19, 16.5, 17.7].forEach((v, i) => pt(ivo('BOVA11', DIAS[i], O('BOVA11', DIAS[i], 'BOVAA165')), v));
  const p = [DIAS[0], DIAS[4]].map((d) => O('PETR4', d, 'PETRA45')); assert.deepEqual(p.map((o) => o.u), [0.76, 1.53]); pt(ivo('PETR4', DIAS[0], p[0]), 28.4); pt(ivo('PETR4', DIAS[4], p[1]), 27.7);
  const vega = bs(165, 165, 15, ivo('BOVA11', '2026-12-21', O('BOVA11', '2026-12-21', 'BOVAA165')) / 100, 'C').vega; perto(vega, 0.16); assert.equal(16 * 3, 48); assert.equal(O('BOVA11', '2026-12-21', 'BOVAA165').u, 3.77);
  diz('163,16', '164,69', '2,60 para 2,87', '1,53', '0,27', '3,23', '36 centavos', '19 para 16,5', '19,8 no dia 18', '19,4 no dia 21', '16,5 no dia 23', '17,7 no dia 28', '0,76', '1,53 no dia 28', '28,4', '27,7', '16 centavos por ponto', '16 reais', '48 reais', '377');
});

test('conta da histórica, atalho do dia e conta do evento', () => {
  const r = [2, -1, 1, -2, 0]; assert.equal(media(r), 0); assert.equal(r.reduce((a, x) => a + x * x, 0), 10); perto(desvio(r), 1.58); perto(desvio(r) * Math.sqrt(252), 25.1, 0.05); perto(Math.sqrt(252), 15.87); perto(32 / 16, 2); assert.equal(36 ** 2 * 10, 12960); assert.equal(28 ** 2 * 9, 7056); assert.equal(12960 - 7056, 5904); perto(Math.sqrt(5904 / 252), 4.8, 0.05);
  diz('somando 10', '2,5', '1,58', '15,87', '25,1', 'quase 16', '12.960', '7.056', '5.904', '4,8 por cento');
});

test('três janelas: EWMA de 0,94 contra 21 e 126 pregões, 246 previsões', () => {
  const e = [[], [], []];
  for (const a of M.ATIVOS) { const s = serie(a); let va = desvio(Array.from({ length: 21 }, (_, j) => ret(s, j + 1))) ** 2; const ew = []; for (let i = 1; i < s.length; i++) { va = 0.94 * va + 0.06 * ret(s, i) ** 2; ew[i] = Math.sqrt(va * 252); }
    for (let i = 126; i + 15 < s.length; i += 15) { const x = realizada(s, i); [hv(s, i, 21), ew[i], hv(s, i, 126)].forEach((v, k) => e[k].push(Math.abs(v - x) * 100)); } }
  assert.equal(e[0].length, 246); pt(media(e[0]), 8.2); pt(media(e[1]), 7.7); pt(media(e[2]), 7.1); assert.equal(e[1].filter((x, i) => x < e[0][i]).length, 142);
  diz('246 previsões', '8,2 pontos', '7,7', '7,1', '142 das 246', '94 por cento', '6 por cento');
});

test('cachos: dia grande puxa dia grande', () => {
  let apos = 0, aposG = 0, todos = 0, todosG = 0;
  for (const a of M.ATIVOS) { const s = serie(a); for (let i = 22; i < s.length - 1; i++) { const d = hv(s, i - 1) / Math.sqrt(252), prox = Math.abs(ret(s, i + 1)) > 2 * d; todos++; if (prox) todosG++; if (Math.abs(ret(s, i)) > 2 * d) { apos++; if (prox) aposG++; } } }
  assert.deepEqual([todos, apos, aposG], [4320, 327, 58]); perto((todosG / todos) * 100, 7.6, 0.05); pt((aposG / apos) * 100, 17.7); assert.equal(327 - 58, 269);
  for (const [d, v] of [['20260922', 15.4], ['20261014', 29.2], ['20261105', 55.5]]) { const [s, i] = quando('BOVA11', d); pt(hv(s, i) * 100, v); } assert.ok(55.5 / 15.4 > 3);
  diz('7,6 em 100', '4.320', '17,7 em 100', '327', '15,4', '29,2', '55,5', '203,65', '201,69', '169');
});

test('depois de alta e de baixa; WEG, Itaú e BOVA11', () => {
  const x = [];
  for (const a of M.ATIVOS) { const s = serie(a); for (let i = 126; i + 15 < s.length; i += 15) x.push({ h: hv(s, i), l: hv(s, i, 126), r: realizada(s, i) }); }
  const alta = x.filter((q) => q.h > 1.3 * q.l), baixa = x.filter((q) => q.h < q.l / 1.3);
  assert.deepEqual([alta.length, alta.filter((q) => q.r < q.h).length, baixa.length, baixa.filter((q) => q.r > q.h).length, x.length], [41, 31, 41, 34, 246]); assert.deepEqual([Math.round((31 / 41) * 100), Math.round((34 / 41) * 100), Math.round((x.filter((q) => q.r < q.h).length / 246) * 100)], [76, 83, 51]);
  pt(media(alta.map((q) => q.h)) * 100, 35.4); pt(media(alta.map((q) => q.r)) * 100, 28); pt(media(alta.map((q) => q.l)) * 100, 24.5);
  for (const [a, d, antes, depois] of [['WEGE3', '20250508', 52.9, 23], ['ITUB4', '20261014', 42.6, 65.4], ['BOVA11', '20251114', 8.8, 23]]) { const [s, i] = quando(a, d); pt(hv(s, i) * 100, antes); pt(realizada(s, i) * 100, depois); }
  perto(bs(48.98, 48.98, 15, 0.426, 'P').p, 1.84); perto(48.98 - 39.97, 9.01);
  diz('31 de 41', '76 em cada 100', 'em 51', '34 de 41', '83 em cada 100', '35,4 para 28', '24,5', '52,9', 'de 23', '42,6', '65,4', '48,98 para 39,97', '1,84', '9,01', '8,8', '23 por cento', '155,25');
});

test('fim de semana: fechamento três dias depois contra um dia depois', () => {
  const um = [], tres = [], dia = (d) => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6));
  for (const a of M.ATIVOS) { const s = serie(a); for (let i = 1; i < s.length; i++) { const g = (dia(s[i].d) - dia(s[i - 1].d)) / 864e5; if (g === 1) um.push(ret(s, i) ** 2); if (g === 3) tres.push(ret(s, i) ** 2); } }
  assert.deepEqual([tres.length, um.length], [882, 3450]); perto(media(tres) / media(um), 1.19); perto(Math.sqrt(media(um)) * 100, 1.64); perto(Math.sqrt(media(tres)) * 100, 1.78);
  const corta = (v) => media([...v].sort((a, b) => a - b).slice(0, Math.floor(v.length * 0.99))); perto(corta(tres) / corta(um), 0.99); assert.equal(new Date(dia('20261026')).getUTCDay(), 1);
  diz('882', '3.450', '1,19', '19 por cento', '1,78', '1,64', '0,99', '11 a 22 por cento');
});

test('oferta larga, sorriso e prazos', () => {
  const g = O('GGBR4', '2026-12-18', 'GGBRA234'); assert.deepEqual([g.k, g.u, g.b, g.a], [23.53, 1.51, 1.01, 1.51]); pt(ivo('GGBR4', '2026-12-18', g), 39.6); pt(ivo('GGBR4', '2026-12-18', g, 1.26), 27.8);
  const w = O('BOVA11', '2026-12-28', 'BOVAA160'); assert.deepEqual([w.b, w.a], [4.98, 6.39]); pt(ivo('BOVA11', '2026-12-28', w), 18.7); pt(ivo('BOVA11', '2026-12-28', w, (4.98 + 6.39) / 2), 11);
  for (const [a, c, v] of [['BOVA11', 'BOVAM152', 22.9], ['BOVA11', 'BOVAM160', 18.7], ['BOVA11', 'BOVAM165', 17.4], ['BOVA11', 'BOVAM170', 17.2], ['PETR4', 'PETRM439', 31], ['PETR4', 'PETRA449', 25.9]]) pt(ivo(a, '2026-12-28', O(a, '2026-12-28', c)), v);
  assert.deepEqual([O('PETR4', '2026-12-28', 'PETRM439').k, O('PETR4', '2026-12-28', 'PETRA449').k], [39.94, 42.69]);
  diz('39,6', '27,8', '18,7', '11 pelo meio', '4,98', '6,39', '22,9', '17,4', '17,2', '31 por cento', '25,9');
});

/* no dinheiro: exercício mais perto do preço que tenha call e put; média das duas implícitas do último negócio */
const atm = (a, d, v) => { const c = M.cadeia(a, d), s = c.series.filter((o) => o.v === v), ks = [...new Set(s.map((o) => o.k))].filter((k) => s.filter((o) => o.k === k).length === 2).sort((x, y) => Math.abs(x - c.spot) - Math.abs(y - c.spot)); return ks.length ? media(s.filter((o) => o.k === ks[0]).map((o) => ivo(a, d, o))) : null; };
/* histórica de 21 pregões até o dia: B3 até 21/12 mais os fechamentos da cadeia; PETR4 com o dividendo de 1,04 de 22/12 somado */
const hist = (a, d) => { const s = serie(a).slice(); for (const x of DIAS.slice(2)) s.push({ d: x.replace(/-/g, ''), c: spot(a, x) }); if (a === 'PETR4') { const i = s.findIndex((q) => q.d === '20261222'), f = s[i].c / (s[i].c + 1.04); for (let j = 0; j < i; j++) s[j] = { ...s[j], c: s[j].c * f }; } return hv(s, s.findIndex((q) => q.d === d.replace(/-/g, ''))) * 100; };
test('implícita contra histórica (30) e janeiro contra fevereiro (28)', () => {
  const abaixo = Object.fromEntries(M.ATIVOS.map((a) => [a, DIAS.filter((d) => atm(a, d, J) < hist(a, d)).length])); assert.deepEqual(abaixo, { PETR4: 5, VALE3: 4, ITUB4: 5, GGBR4: 0, WEGE3: 0, BOVA11: 5 });
  assert.ok(atm('VALE3', DIAS[4], J) > hist('VALE3', DIAS[4]));
  for (const [a, i, h] of [['BOVA11', 17.6, 27.4], ['PETR4', 26.7, 32.1], ['GGBR4', 34.8, 29.4]]) { pt(atm(a, DIAS[4], J), i); pt(hist(a, DIAS[4]), h); }
  const par = M.ATIVOS.flatMap((a) => DIAS.map((d) => [a, Math.round(atm(a, d, J) * 10), atm(a, d, F)]).filter((x) => x[2] != null).map(([k, j, f]) => [k, Math.round(f * 10) - j]));
  assert.deepEqual([par.length, par.filter((x) => x[1] > 0).length, par.filter((x) => x[1] === 0).length, par.filter((x) => x[1] < 0).length], [28, 23, 1, 4]); assert.ok(par.filter((x) => x[0] === 'BOVA11').every((x) => x[1] > 0)); pt(atm('BOVA11', DIAS[4], F), 18.8);
  diz('30 comparações', 'em 19 e acima em 11', '17,6', '27,4', '26,7', '32,1', '34,8', '29,4', '28 comparações', '23 das 28', 'empatou em 1', 'menos em 4', '18,8');
});

test('faixa de um e dois desvios nas 288 entradas e a régua em reais', () => {
  const E = M.entradas(15), dentro = (k) => E.filter((e) => Math.abs(Math.log(e.F / 100)) <= k * e.v * Math.sqrt(15 / 252)).length;
  assert.deepEqual([E.length, dentro(1), dentro(2)], [288, 186, 259]); assert.deepEqual([Math.round((186 / 288) * 100), Math.round((259 / 288) * 100), Math.round((29 / 288) * 100)], [65, 90, 10]); assert.equal(288 - 259, 29);
  const r = Math.sqrt(15 / 252); perto(r, 0.244, 0.001); pt(17.6 * r, 4.3); perto(164.58 * 0.176 * r, 7.07, 0.01); pt(26.7 * r, 6.5); perto(41.63 * 0.267 * r, 2.71, 0.01); assert.deepEqual([spot('BOVA11', DIAS[4]), spot('PETR4', DIAS[4])], [164.58, 41.63]);
  for (const [a, b, sinal] of [['20260922', '20261014', 1], ['20261014', '20261105', -1]]) { const [s, i] = quando('BOVA11', a), [, j] = quando('BOVA11', b); assert.equal(j - i, 15); assert.ok((Math.log(s[j].c / s[i].c) / (hv(s, i) * r)) * sinal > 2); }
  diz('0,244', '4,3 por cento', '7,07', '6,5 por cento', '2,71', '288 entradas', '186', '65 em cada 100', '259', '90 em cada 100', 'ficaram 29', '184,30', '203,65', '163,03');
});
