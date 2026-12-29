'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs');
const A = require('../cursos/videoaulas/opcoes-coberta.cjs'), { bs, iv, media, desvio, mediana, opcao, cadeia, H, pregoes, entradas } = M;
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fala = A.blocos.map((b) => b.f.map((f) => f[0]).join(' ')).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(fala.includes(x), 'a fala não traz: ' + x));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const fech = (a, d) => H[a].find((x) => x[0] === d)[4], spot = (a, d) => cadeia(a, d).spot;
const E = entradas(15), t = (v) => (media(v) / desvio(v)) * Math.sqrt(v.length), prem = (e, K, tp = 'C', m = 1) => bs(100, K, 15, e.v * m, tp).p;
const cob = (K, m = 1) => E.map((e) => Math.min(e.F, K) - 100 + prem(e, K, 'C', m)), so = E.map((e) => e.F - 100);
const put = (m = 1) => E.map((e) => prem(e, 95, 'P', m) - Math.max(0, 95 - e.F)), JURO = 95 * (1.1365 ** (15 / 252) - 1);

test('aula de venda coberta: 30 minutos, 16 blocos, 4 perguntas, limite, fontes e JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/opcoes-coberta.json'));
  assert.equal(le('src/studies/videoaulas/opcoes-coberta.json'), G.montar('opcoes-coberta'));
  const n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(total / 14.2 >= 1800, total); assert.ok(total <= 27600, total);
  n.forEach((x, i) => assert.ok(x <= G.LIMITE, `bloco ${i + 1}: ${x}`));
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 4);
  assert.doesNotMatch(JSON.stringify(A.blocos), /—/);
  for (const b of A.blocos) for (const [, tela] of b.f) if (tela.k === 'bar') for (const [, v, txt] of tela.i) assert.ok(v >= 0 && txt.length <= 11, txt);
});

test('abertura: Petrobras em dois períodos, prêmio calculado', () => {
  const um = E.find((e) => e.a === 'PETR4' && e.d === '20260922'), dois = E.find((e) => e.a === 'PETR4' && e.d === '20261014');
  assert.equal(um.fim, '20261014'); assert.equal(dois.fim, '20261105');
  assert.equal(fech('PETR4', '20260922'), 48.35); assert.equal(fech('PETR4', '20261014'), 58.11); assert.equal(fech('PETR4', '20261105'), 45.95);
  const p1 = Math.round(48.35 * prem(um, 105)) / 100, p2 = Math.round(58.11 * prem(dois, 105)) / 100;
  perto(p1, 0.93); perto(p2, 1.22); perto(48.35 * 1.05, 50.77);
  perto((58.11 - 48.35) * 100, 976, 0.5); perto((50.77 - 48.35 + p1) * 100, 335, 0.5);
  perto((58.11 - 45.95) * 100, 1216, 0.5); perto((58.11 - 45.95 - p2) * 100, 1094, 0.5);
  diz('93 reais', '976 reais', '335', '50,77', '122 reais', '1.216 reais');
});

test('Vale 56,89: conta, mesma série em cinco dias e chance do modelo', () => {
  const c = (d) => opcao('VALE3', d, 'VALEA568'), dias = ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'];
  assert.equal(c(dias[0]).k, 56.89); assert.equal(c(dias[0]).b, 0.92); assert.equal(c(dias[0]).n, 211); assert.equal(spot('VALE3', dias[0]), 55.02);
  assert.deepEqual(dias.map((d) => c(d).a), [1.02, 1.09, 0.71, 0.81, 0.72]);
  perto(0.92 / 55.02, 0.017, 0.0005); perto(56.89 - 55.02 + 0.92, 2.79); perto(2.79 / 55.02, 0.051, 0.0005); perto(55.02 - 0.92, 54.1);
  perto((55.02 - 50) * 100, 502, 0.5); perto((50 - 54.1) * 100, -410, 0.5); perto((62 - 55.02) * 100, 698, 0.5); perto(56.89 + 0.92, 57.81);
  perto((spot('VALE3', dias[1]) - 55.02) * 100, 73, 0.5); perto((c(dias[1]).a - 0.92) * 100, 17, 0.5); perto((spot('VALE3', dias[4]) - 55.02) * 100, 20, 0.5); perto((0.92 - c(dias[4]).a) * 100, 20, 0.5);
  const dd = pregoes(dias[0], '2027-01-15'); assert.equal(dd, 16);
  assert.equal(Math.round(bs(55.02, 56.89, dd, iv(0.92, 55.02, 56.89, dd, 'C'), 'C').chance * 100), 34);
  perto((55.02 * 100 - 92), 5410, 0.5);
  diz('0,92', '211 vezes', '1,7 por cento', '279 reais', '5,1 por cento', '54,10', '57,81', '34 em 100', '1,02', '1,09', '0,72');
});

test('séries vencidas em 23/12', () => {
  const o = (a, c) => opcao(a, '2026-12-18', c), f = spot('BOVA11', '2026-12-23');
  assert.equal(spot('BOVA11', '2026-12-18'), 162.3); assert.equal(f, 164.69);
  assert.deepEqual([o('BOVA11', 'BOVAL165W4').b, o('BOVA11', 'BOVAL165W4').n, o('BOVA11', 'BOVAL163W4').b, o('BOVA11', 'BOVAX162W4').b], [0.4, 3160, 0.77, 0.86]);
  perto((f - 162.3) * 100, 239, 0.5); perto((f - 162.3 + 0.4) * 100, 279, 0.5); perto((163 - 162.3 + 0.77) * 100, 147, 0.5); perto(162 * 100, 16200);
  assert.equal(o('VALE3', 'VALEL557W4').b, 0.27); assert.equal(spot('VALE3', '2026-12-23'), 55.1); perto((55.1 - 55.02) * 100, 8, 0.5); perto((55.1 - 55.02 + 0.27) * 100, 35, 0.5);
  perto(162.3 * 100, 16230); perto(40 / 16230 * 100, 0.25, 0.005); perto(16230 * (1.1365 ** (3 / 252) - 1), 25, 0.5); diz('16.230', 'um quarto de 1 por cento');
  perto((165 / 162.3 - 1) * 100, 1.7, 0.05); perto((f / 162.3 - 1) * 100, 1.5, 0.05);
  diz('3.160 negócios', '279', '147 reais', '86 reais', '35 reais');
});

test('put 54,39 e parentesco com a coberta do mesmo exercício', () => {
  const p = (d) => opcao('VALE3', d, 'VALEM562'), call = opcao('VALE3', '2026-12-18', 'VALEA562');
  assert.equal(p('2026-12-18').k, 54.39); assert.equal(call.k, 54.39); assert.equal(p('2026-12-18').b, 1); assert.equal(call.b, 2.08);
  assert.deepEqual(['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'].map((d) => p(d).a), [1.06, 0.88, 1.08, 1, 0.92]);
  const juro = 5439 * (1.1365 ** (16 / 252) - 1); perto(juro, 44, 0.5); perto(54.39 - 1, 53.39);
  perto(55.02 - 2.08, 52.94); perto(54.39 - 52.94, 1.45);
  perto(55.02 * 0.9, 49.52); perto((54.39 - 49.52) * 100, 487, 0.5); perto((54.39 - 49.52 - 1) * 100, 387, 0.5);
  diz('5.439', '53,39', '144 reais', '2,08', '52,94', '1,45', '487 reais', '387 reais');
});

test('teste da venda coberta: 288 entradas', () => {
  assert.equal(E.length, 288);
  const c5 = cob(105), dif = c5.map((x, i) => x - so[i]);
  assert.equal(dif.filter((x) => x > 0).length, 232); assert.equal(E.filter((e) => e.F > 105).length, 70);
  perto(media(c5), 0.646, 0.001); perto(media(so), 0.575, 0.001); perto(media(dif), 0.07, 0.002); perto(t(dif), 0.5, 0.05);
  perto(E.reduce((s, e) => s + Math.max(0, e.F - 105), 0), 259, 0.5); perto(E.reduce((s, e) => s + prem(e, 105), 0), 280, 0.5);
  assert.equal(E.filter((e) => e.dias.some((d) => d.x >= 105)).length, 126);
  perto(mediana(E.map((e) => prem(e, 105))), 0.82); perto(media(E.map((e) => prem(e, 105))), 0.97);
  diz('232 de 288', '80 em 100', '65 centavos', '58', '7 centavos', '0,5', '259 reais', '126 entradas', '0,82', '97 centavos');
});

test('o toque da Weg e o Itaú na queda', () => {
  const w = E.find((e) => e.a === 'WEGE3' && e.d === '20240315'); assert.equal(w.fim, '20240408');
  assert.equal(fech('WEGE3', '20240315'), 38); assert.equal(fech('WEGE3', '20240408'), 38.2); assert.equal(H.WEGE3.find((x) => x[0] === '20240322')[2], 40.02);
  const pw = Math.round(38 * prem(w, 105)) / 100; perto(pw, 0.47); perto(38 * 1.05, 39.9); perto((38.2 - 38 + pw) * 100, 67, 0.5);
  const i = E.find((e) => e.a === 'ITUB4' && e.d === '20261014'); assert.equal(i.fim, '20261105');
  assert.equal(fech('ITUB4', '20261014'), 48.98); assert.equal(fech('ITUB4', '20261105'), 39.97);
  const pi = Math.round(48.98 * prem(i, 95, 'P')) / 100; perto(pi, 0.88); perto(48.98 * 0.95, 46.53);
  perto((46.53 - 39.97) * 100, 656, 0.5); perto((46.53 - 39.97 - pi) * 100, 568, 0.5); perto((48.98 - 39.97) * 100, 901, 0.5); assert.ok(568 / 88 > 6);
  diz('40,02', '39,90', '67', '46,53', '656 reais', '568', '901');
});

test('perto ou longe: exercício, desvio e pior caso', () => {
  for (const [K, pm, ex, md, dv, pior] of [[100, 2.8, 158, 0.564, 3.62, -16.78], [103, 1.51, 98, 0.616, 4.59, null], [105, 0.97, 70, 0.646, 5.13, -18.82]]) {
    perto(media(E.map((e) => prem(e, K))), pm); assert.equal(E.filter((e) => e.F > K).length, ex); perto(media(cob(K)), md, 0.001); perto(desvio(cob(K)), dv); if (pior) perto(Math.min(...cob(K)), pior);
  }
  perto(desvio(so), 6.43); perto(Math.min(...so), -20.93);
  perto(5000 * 0.1678, 839, 0.5); perto(5000 * 0.1882, 941, 0.5); perto(5000 * 0.2093, 1046, 0.6);
  diz('2,80', '158 das 288', '1,51 e 98', '0,97 e 70', '6,43', '3,62', '4,59', '5,13', '16,78', '18,82', '20,93', '839', '941', '1.046');
});

test('preço do prêmio: 15% a mais e volatilidade alta contra baixa', () => {
  const c = cob(105, 1.15), d = c.map((x, i) => x - so[i]); perto(media(c), 0.944, 0.001); perto(t(d), 2.6, 0.05);
  const md = mediana(E.map((e) => e.v));
  for (const [f, p, dif] of [[(e) => e.v > md, 1.51, 0.54], [(e) => e.v <= md, 0.43, -0.39]]) {
    const s = E.filter(f), x = s.map((e) => Math.min(e.F, 105) - 100 + prem(e, 105) - (e.F - 100));
    assert.equal(s.length, 144); perto(media(s.map((e) => prem(e, 105))), p); perto(media(x), dif); assert.ok(Math.abs(t(x)) > 2);
  }
  diz('94 centavos', '2,6', '1,51', '54 centavos', '0,43', '39 centavos');
});

test('put no passado, quedas e a paridade nas 288', () => {
  const p = put(); assert.equal(p.filter((x) => x > 0).length, 244); assert.equal(E.filter((e) => e.F < 95).length, 50);
  perto(media(p), -0.09); perto(Math.min(...p), -14.44); perto(JURO, 0.73); perto(media(p) + JURO, 0.636); perto(media(put(1.15)), 0.143); perto(t(put(1.15)), 1.1, 0.05);
  perto(mediana(E.map((e) => prem(e, 95, 'P'))), 0.45); perto(1444 / 45, 32, 0.2);
  const q = E.filter((e) => e.F <= 95); assert.equal(q.length, 50); perto(media(q.map((e) => e.F - 100)), -8.98); perto(media(q.map((e) => prem(e, 105))), 1.23);
  assert.ok(q.some((e) => e.F < 85)); perto(1.23 / 8.98, 0.14, 0.005);
  const c = cob(105), ic = E.map((e) => prem(e, 105, 'P') - Math.max(0, 105 - e.F)); c.forEach((x, i) => perto(x - ic[i], 105 * (1 - 1.1365 ** (-15 / 252)), 0.001));
  diz('244', '50', '9 centavos', '14,44', '73 centavos', '64 centavos', '14 centavos', '1,1', '45 centavos', '8,98', '1,23');
});

test('garantia, salto, tamanho e custo', () => {
  const m = Math.max(0.92 + 0.2 * 55.02 - (56.89 - 55.02), 0.92 + 0.1 * 55.02); perto(m * 100, 1005, 0.5); assert.ok((55.02 * 100) / (m * 100) > 5);
  perto(55.02 * 1.1, 60.52); perto((60.52 - 56.89 - 0.92) * 100, 271, 0.5); perto(55.02 * 1.2, 66.02); perto((66.02 - 56.89 - 0.92) * 100, 821, 0.5); assert.ok(821 / 92 > 8.8);
  assert.equal(fech('BOVA11', '20261023'), 201.69); assert.equal(H.BOVA11.find((x) => x[0] === '20261026')[1], 169); perto((1 - fech('BOVA11', '20261026') / 201.69) * 100, 14.5, 0.05);
  perto(55.02 * 0.145 * 100, 798, 0.5); perto(10 / 92, 0.11, 0.005);
  diz('1.005 reais', '271 reais', '821', '14,5 por cento', '798 reais', '11 por cento');
});
