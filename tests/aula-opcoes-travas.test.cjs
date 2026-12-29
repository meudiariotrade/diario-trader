'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs');
const A = require('../cursos/videoaulas/opcoes-travas.cjs'), { bs, media, desvio, mediana, opcao, cadeia, H, pregoes, entradas } = M;
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fala = A.blocos.map((b) => b.f.map((f) => f[0]).join(' ')).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(fala.includes(x), 'a fala não traz: ' + x));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const fech = (a, d) => H[a].find((x) => x[0] === d)[4], spot = (a, d) => cadeia(a, d).spot;
const E = entradas(15), t = (v) => (media(v) / desvio(v)) * Math.sqrt(v.length), alta = (F, K) => Math.max(0, F - K), queda = (F, K) => Math.max(0, K - F);
const trava = (K1, K2, m = 1) => E.map((e) => { const c1 = bs(100, K1, 15, e.v * m, 'C').p, d = c1 - bs(100, K2, 15, e.v * m, 'C').p; return { e, d, c1, res: alta(e.F, K1) - alta(e.F, K2) - d, seca: alta(e.F, K1) - c1 }; });
const um = (a, d) => { const e = E.find((x) => x.a === a && x.d === d), S = fech(a, d), F = fech(a, e.fim), c = (S * bs(100, 100, 15, e.v, 'C').p) / 100, d2 = c - (S * bs(100, 105, 15, e.v, 'C').p) / 100; return { e, S, F, c, d: d2, seca: alta(F, S) - c, trava: alta(F, S) - alta(F, S * 1.05) - d2 }; };
const DIAS = ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'];

test('aula de travas: 30 minutos, 16 blocos, 4 perguntas, limite, fontes e JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/opcoes-travas.json'));
  assert.equal(le('src/studies/videoaulas/opcoes-travas.json'), G.montar('opcoes-travas'));
  const n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(total / 14.2 >= 1800, total); assert.ok(total <= 27600, total);
  n.forEach((x, i) => assert.ok(x <= G.LIMITE, `bloco ${i + 1}: ${x}`));
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 4);
  assert.doesNotMatch(JSON.stringify(A.blocos), /—/);
  for (const b of A.blocos) for (const [, tela] of b.f) if (tela.k === 'bar') for (const [, v, txt] of tela.i) assert.ok(v >= 0 && txt.length <= 11, txt);
});

test('Weg e Petrobras: trava contra call em um caso', () => {
  const w = um('WEGE3', '20261105'); assert.equal(w.e.fim, '20261127'); assert.equal(w.S, 48.3); assert.equal(w.F, 49.87); perto((w.F / w.S - 1) * 100, 3.3, 0.05);
  perto(w.c * 100, 237, 0.5); perto((w.F - w.S) * 100, 157, 0.5); perto(w.d * 100, 100, 0.5); perto(w.seca * 100, -80, 0.6); perto(w.trava * 100, 57, 0.6);
  const p = um('PETR4', '20260922'); assert.equal(p.e.fim, '20261014'); perto((p.F / p.S - 1) * 100, 20, 0.3); perto(p.trava * 100, 144, 0.5); perto(p.seca * 100, 785, 0.6);
  diz('48,30', '49,87', '3,3 por cento', '237', '157', '57', '144 reais', '785');
});

test('BOVA11 165 e 170: montagem e cinco dias', () => {
  const c = (d, k) => opcao('BOVA11', d, k), sai = (d) => c(d, 'BOVAA165').b - c(d, 'BOVAA170').a;
  assert.equal(c(DIAS[0], 'BOVAA165').a, 2.71); assert.equal(c(DIAS[0], 'BOVAA165').n, 3778); assert.equal(c(DIAS[0], 'BOVAA170').b, 1.08);
  perto(2.71 - 1.08, 1.63); perto(5 - 1.63, 3.37); perto(165 + 1.63, 166.63); perto((166.63 / 162.3 - 1) * 100, 2.7, 0.05); perto(165 + 2.71, 167.71); perto(1 - 1.63 / 2.71, 0.4, 0.005); perto(167.71 + (170 - 166.63) - 0, 171.08);
  [1.49, 2.18, 1.6, 1.55, 1.59].forEach((v, i) => perto(sai(DIAS[i]), v));
  assert.equal(spot('BOVA11', DIAS[0]), 162.3); assert.equal(spot('BOVA11', DIAS[1]), 165); assert.equal(spot('BOVA11', DIAS[4]), 164.58);
  perto((165 / 162.3 - 1) * 100, 1.7, 0.05); perto((2.18 - 1.63) * 100, 55, 0.5); perto(55 / 337, 0.16, 0.005); perto(337 - 55, 282);
  assert.deepEqual(DIAS.slice(0, 2).concat(DIAS[4]).map((d) => pregoes(d, '2027-01-15')), [16, 15, 12]);
  diz('2,71', '3.778 negócios', '1,08', '1,63', '3,37', '166,63', '171,08', '1,49', '2,18', '1,59', '164,58');
});

test('baixa com puts no mesmo dia: as duas perderam até o dia 28', () => {
  const p = (d, k) => opcao('BOVA11', d, k);
  assert.equal(p(DIAS[0], 'BOVAM165').a, 3.62); assert.equal(p(DIAS[0], 'BOVAM160').b, 1.6); perto(3.62 - 1.6, 2.02); perto(5 - 2.02, 2.98);
  const sai = p(DIAS[4], 'BOVAM165').b - p(DIAS[4], 'BOVAM160').a; perto(sai, 1.33); perto((sai - 2.02) * 100, -69, 0.5); perto((1.59 - 1.63) * 100, -4, 0.5);
  diz('3,62', '2,02', '2,98', '1,33', '69 reais');
});

test('travas que venceram em 23/12', () => {
  const c = (k) => opcao('BOVA11', DIAS[0], k), f = spot('BOVA11', '2026-12-23');
  assert.deepEqual([c('BOVAL163W4').a, c('BOVAL165W4').b, c('BOVAL165W4').a, c('BOVAL168W4').b, f], [1.45, 0.4, 0.5, 0.03, 164.69]);
  perto((1.45 - 0.4) * 100, 105, 0.5); perto(alta(f, 163) - alta(f, 165), 1.69); perto((1.69 - 1.05) * 100, 64, 0.5); perto(163 + 1.05, 164.05); perto((0.5 - 0.03) * 100, 47, 0.5); assert.equal(alta(f, 165), 0);
  perto(3 - 0.47, 2.53); perto(0.95 / 1.05, 0.9); perto(2.53 / 0.47, 5.38); perto((164.05 / 162.3 - 1) * 100, 1.08); perto((165.47 / 162.3 - 1) * 100, 1.95);
  diz('105 reais', '169 reais', '64 reais', '164,05', '47 reais', '253');
});

test('Vale: crédito com puts em cinco dias, e débito contra crédito no BOVA11', () => {
  const v = (d, k) => opcao('VALE3', d, k);
  assert.equal(v(DIAS[0], 'VALEM562').b, 1); assert.equal(v(DIAS[0], 'VALEM528').a, 0.62); assert.equal(v(DIAS[0], 'VALEM528').k, 52.89);
  [0.5, 0.45, 0.63, 0.57, 0.5].forEach((x, i) => perto(v(DIAS[i], 'VALEM562').a - v(DIAS[i], 'VALEM528').b, x));
  perto(1.5 - 0.38, 1.12); perto(54.39 - 0.38, 54.01); perto(1.12 / 1.5, 0.75, 0.005); assert.equal(spot('VALE3', DIAS[4]), 55.22);
  const b = (k) => opcao('BOVA11', DIAS[1], k), deb = b('BOVAA165').a - b('BOVAA170').b, cred = b('BOVAM170').b - b('BOVAM165').a;
  perto(deb, 2.21); perto(cred, 2.52); perto(5 - deb, 2.79); perto(5 - cred, 2.48);
  perto((deb - (b('BOVAA165').b - b('BOVAA170').a)) * 100, 3, 0.5); perto((b('BOVAM170').a - b('BOVAM165').b - cred) * 100, 29, 0.5);
  const dif = E.map((e) => { const d = alta(e.F, 100) - alta(e.F, 105) - (bs(100, 100, 15, e.v, 'C').p - bs(100, 105, 15, e.v, 'C').p), c = bs(100, 105, 15, e.v, 'P').p - bs(100, 100, 15, e.v, 'P').p - queda(e.F, 105) + queda(e.F, 100); return d - c; });
  dif.forEach((x) => perto(x, 0.038, 0.001));
  diz('0,38', '1,12', '54,01', '75 em 100', '4 centavos', '2,21', '2,52', '2,48', '29');
});

test('a caixa (box spread) com cotação real', () => {
  const b = (k) => opcao('BOVA11', DIAS[1], k);
  const compra = b('BOVAA165').a - b('BOVAA170').b + b('BOVAM170').a - b('BOVAM165').b, vende = b('BOVAA165').b - b('BOVAA170').a + b('BOVAM170').b - b('BOVAM165').a;
  perto(compra, 5.02); perto(vende, 4.7); perto(5 / 1.1365 ** (15 / 252), 4.96); perto((compra - vende) * 100, 32, 0.5);
  diz('4,96', '5,02', '470', '32 reais', '5,10', '4,93', '5,26');
});

test('três travas e trava contra call nas 288', () => {
  assert.equal(E.length, 288);
  for (const [K1, K2, custo, cheia, m] of [[95, 100, 3.52, 158, -0.067], [100, 105, 1.83, 70, 0.082], [105, 110, 0.66, 21, 0.044]]) {
    const r = trava(K1, K2); perto(media(r.map((x) => x.d)), custo); assert.equal(E.filter((e) => e.F >= K2).length, cheia); perto(media(r.map((x) => x.res)), m, 0.001); assert.ok(Math.abs(t(r.map((x) => x.res))) < 2);
  }
  const r = trava(100, 105), res = r.map((x) => x.res), seca = r.map((x) => x.seca);
  assert.equal(E.filter((e) => e.F <= 100).length, 130); assert.equal(E.filter((e) => e.F > 100 && e.F < 105).length, 88); assert.equal(trava(105, 110).filter((x) => x.e.F <= 105).length, 218);
  assert.equal(r.filter((x) => x.res > x.seca).length, 232); perto(media(seca), 0.011, 0.001); perto(media(r.map((x) => x.c1)), 2.8);
  perto((media(res) / 1.832) * 100, 4.5, 0.05); perto(t(res), 0.65); assert.ok((media(seca) / 2.803) * 100 < 0.5); perto(Math.max(...res), 3.74); perto(Math.max(...seca), 16.24);
  assert.equal(res.filter((x) => x > 0).length, 123); assert.equal(seca.filter((x) => x > 0).length, 100);
  const a = trava(105, 110); perto(media(a.map((x) => x.seca)), -0.071, 0.001); assert.equal(a.filter((x) => x.res > x.seca).length, 268);
  diz('3,52', '158', '1,83', '0,66', '218', '232 das 288', '2,80', '0,65', '268', '3,74', '16,24', '123 das 288');
});

test('opção 15% mais cara e as duas metades do período', () => {
  const r = trava(100, 105, 1.15); perto(media(r.map((x) => x.res)), 0.023, 0.001); perto(media(r.map((x) => x.seca)), -0.346, 0.001);
  const a = trava(105, 110, 1.15); perto(media(a.map((x) => x.res)), -0.086, 0.001); perto(media(a.map((x) => x.seca)), -0.369, 0.001);
  const o = trava(100, 105).sort((x, y) => x.e.d.localeCompare(y.e.d)), h = [o.slice(0, 144), o.slice(144)];
  perto(media(h[0].map((x) => x.res)), -0.13); perto(media(h[0].map((x) => x.seca)), -0.53); perto(media(h[1].map((x) => x.res)), 0.29); perto(media(h[1].map((x) => x.seca)), 0.55);
  diz('35 centavos', '2 centavos', '13 centavos', '53', '29', '55', '37 centavos', 'menos 9');
});

test('crédito 95 e 90 nas 288', () => {
  const faz = (m) => E.map((e) => { const c = bs(100, 95, 15, e.v * m, 'P').p - bs(100, 90, 15, e.v * m, 'P').p; return { c, r: c - queda(e.F, 95) + queda(e.F, 90) }; });
  const x = faz(1), res = x.map((v) => v.r); perto(media(x.map((v) => v.c)), 0.45); assert.equal(res.filter((v) => v > 0).length, 242); assert.equal(E.filter((e) => e.F <= 90).length, 16);
  perto(media(res), -0.07); perto(Math.min(...res), -4.73); assert.ok(4.73 / 0.45 > 10); assert.ok(Math.abs(t(res)) < 2);
  const y = faz(1.15).map((v) => v.r); perto(media(y), 0.064, 0.001); assert.ok(Math.abs(t(y)) < 2);
  assert.equal(Math.floor(455 / 45), 10); assert.ok((16 / 288) * 100 > 5 && (16 / 288) * 100 < 6); assert.equal(Math.round((242 / 288) * 100), 84);
  diz('45 centavos', '242 das 288', '84 em cada 100', '16 vezes', '7 centavos', '4,73', '6 centavos');
});

test('tempo conforme o preço, e a Gerdau que tocou e voltou', () => {
  const teta = (S) => (bs(S, 165, 15, 0.19, 'C').teta - bs(S, 170, 15, 0.19, 'C').teta) * 100;
  [[163, -4.1], [165, -2.8], [167.5, -0.8], [170, 1.1], [172, 2.3]].forEach(([S, v]) => perto(teta(S), v, 0.05));
  const g = um('GGBR4', '20261014'); assert.equal(g.e.fim, '20261105'); assert.equal(g.S, 25.94); assert.equal(g.F, 23.99); assert.equal(H.GGBR4.find((x) => x[0] === '20261026')[2], 28.72);
  perto(25.94 * 1.05, 27.24); perto(g.d * 100, 52, 0.5);
  diz('3 reais', '28,72', '27,24', '23,99', '52 reais');
});

test('tamanho, custo e a trava do exemplo', () => {
  assert.equal(20000 * 0.01, 200); assert.ok(163 <= 200 && 326 > 200); perto(20 / 337, 0.06, 0.001); assert.equal(500 - 450, 50);
  diz('20 mil reais', '326', '6 por cento', '450', '163 reais, 337 reais e 166,63');
});
