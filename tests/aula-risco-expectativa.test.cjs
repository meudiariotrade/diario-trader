'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-expectativa', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (x) => x.reduce((a, b) => a + b, 0) / x.length, soma = (x) => x.reduce((a, b) => a + b, 0);
const P = (a, d) => B3[a].find((x) => x[0] === d), ix = (a, d) => B3[a].findIndex((x) => x[0] === d), br = (v, c = 2) => v.toFixed(c).replace('.', ',');
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
/** Sai no stop ou no alvo a partir do pregão seguinte. Abertura além de um deles sai na abertura; os dois no mesmo dia contam como stop. */
function sai(L, i, stop, alvo) { for (let j = i + 1; j < L.length; j++) { const [, o, h, l] = L[j]; if (o <= stop || o >= alvo) return { p: o, j }; if (l <= stop) return { p: stop, j }; if (h >= alvo) return { p: alvo, j }; } return null; }

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia, sem travessão', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = soma(tam);
  assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(tot <= 27500, tot + ' letras'); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const roteiro = le(`cursos/videoaulas/${ID}.cjs`); assert.doesNotMatch(roteiro, /—/); assert.doesNotMatch(fala, /\bR\b(?!\$)/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') { assert.ok(t.i.length <= 6, t.t); for (const x of t.i) assert.ok(x.length <= 52, x); } }
});

const sma = (L, i, n) => media(L.slice(i - n + 1, i + 1).map((x) => x[4]));
const rompeVespera = (L, i) => L[i][4] > L[i - 1][2];
/** Tendência (ontem acima da média de 50, que subiu em 10 pregões), duas máximas caindo e fechamento acima da máxima de ontem. */
const correcao = (L, i) => L[i - 1][4] > sma(L, i - 1, 50) && sma(L, i - 1, 50) > sma(L, i - 11, 50) && L[i - 1][2] < L[i - 2][2] && L[i - 2][2] < L[i - 3][2] && rompeVespera(L, i);
/** Saída sem alvo: stop inicial, ou fechamento abaixo da menor mínima dos 10 pregões anteriores. */
function semAlvo(L, i, s) { for (let j = i + 1; j < L.length; j++) { const [, o, , l, c] = L[j]; if (o <= s) return { p: o, j }; if (l <= s) return { p: s, j }; if (c < Math.min(...L.slice(j - 10, j).map((x) => x[3]))) return { p: c, j }; } return null; }
/** Stop 1 centavo abaixo da mínima de 3 candles, a 1% ou mais da entrada. Uma operação por ativo enquanto a saída sem alvo está aberta. */
function opera(filtro) {
  const o = [];
  for (const [a, L] of Object.entries(D)) { let livreAte = 0; for (let i = 60; i < L.length; i++) {
    if (i < livreAte || !filtro(L, i)) continue; const e = L[i][4], s = Math.min(Math.min(L[i - 2][3], L[i - 1][3], L[i][3]) - 0.01, e * 0.99), longa = semAlvo(L, i, s); if (!longa) continue; livreAte = longa.j + 1;
    const x = [sai(L, i, s, e + 0.5 * (e - s)), sai(L, i, s, e + 2 * (e - s)), longa]; if (x.some((y) => !y)) continue;
    o.push({ a, d: L[i][0], e, s, c: (0.001 * e) / (e - s), v: x.map((y) => (y.p - e) / (e - s)), p: x.map((y) => y.p), x: x.map((y) => L[y.j][0]) });
  } }
  return o;
}
const R = opera(correcao), C = opera(rompeVespera), liq = (l, k) => l.map((z) => z.v[k] - z.c), ganhos = (v) => v.filter((x) => x > 0), perdas = (v) => v.filter((x) => x <= 0);
const sem3 = (v) => soma([...v].sort((a, b) => b - a).slice(3)), fator = (v) => soma(ganhos(v)) / -soma(perdas(v));

test('a mesma entrada com três saídas', () => {
  assert.equal(R.length, 50); assert.deepEqual([0, 1, 2].map((k) => Math.round(media(liq(R, k).map((x) => +(x > 0))) * 100)), [58, 34, 28]);
  assert.deepEqual([0, 1, 2].map((k) => [br(media(ganhos(liq(R, k)))), br(-media(perdas(liq(R, k))))]), [['0,53', '1,13'], ['2,06', '1,12'], ['6,83', '1,14']]);
  assert.deepEqual([0, 1, 2].map((k) => br(media(liq(R, k)))), ['-0,17', '-0,04', '1,09']); assert.equal(br(media(R.map((z) => z.v[1])), 3), '0,008'); assert.equal(br(media(R.map((z) => z.c)), 3), '0,045');
  assert.equal(Math.round((1.13 / (1.13 + 0.53)) * 100), 68); assert.deepEqual([0, 1, 2].map((k) => br(fator(liq(R, k)))), ['0,65', '0,95', '2,33']);
  diz('50 operações', '58 em cada 100. Alvo de duas vezes: 34. Sem alvo: 28', '0,53 vez o risco e a perda média, 1,13', '2,06 contra 1,12', '6,83 contra 1,14', 'menos 0,17', 'menos 0,04', 'mais 1,09', '0,008', '0,045', 'acertar 68', '0,65 no alvo curto, 0,95 no de duas vezes e 2,33');
  assert.deepEqual([0, 1, 2].map((k) => Math.round(soma(liq(R, k)) * 10) * 10), [-830, -190, 5470]); diz('R$ 830', 'R$ 190', 'R$ 5.470');
});
test('saltos, três maiores ganhos e anos', () => {
  const l = liq(R, 2), ord = [...l].sort((a, b) => b - a);
  assert.equal(br(soma(l), 1), '54,7'); assert.deepEqual(ord.slice(0, 3).map((x) => br(x, 1)), ['35,3', '14,3', '10,1']); assert.equal(br(sem3(l), 1), '-5,0'); assert.ok(fator([...l].sort((a, b) => b - a).slice(3)) < 1);
  const pior = [...l].sort((a, b) => a - b).slice(0, 3); assert.ok(pior.every((x) => x < -2 && x > -3)); perto(sem3(l) * 100, -500, 5);
  diz('54,7', '35,3, depois 14,3 e 10,1', '5 vezes o risco negativo', 'R$ 500 negativos', 'entre 2 e 3 vezes o risco');
  const alem = R.filter((z) => z.v[1] < -1.01); assert.equal(alem.length, 6); assert.equal(br(Math.min(...R.map((z) => z.v[1]))), '-2,73'); diz('6 perderam mais que uma vez o risco', '2,73 vezes o risco');
  const ano = (a, k) => liq(R.filter((z) => z.d.startsWith(a)), k), anos = ['2024', '2025', '2026'];
  assert.deepEqual(anos.map((a) => [ano(a, 2).length, br(media(ano(a, 2))), br(media(ano(a, 1)))]), [[14, '-0,37', '-0,55'], [16, '3,86', '0,63'], [20, '-0,09', '-0,21']]);
  diz('14 operações, média de menos 0,37', '16 operações, mais 3,86', '20 operações e menos 0,09', 'menos 0,55, depois mais 0,63, depois menos 0,21');
  /* as três grandes estavam abertas ao mesmo tempo */
  const top3 = [...R].sort((a, b) => b.v[2] - a.v[2]).slice(0, 3); assert.deepEqual(top3.map((z) => z.a).sort(), ['BOVA11', 'PETR4', 'VALE3']); assert.ok(top3.every((z) => z.d <= '20260213' && z.x[2] >= '20260213'));
});
test('dia comum, reamostragem e amostra', () => {
  assert.equal(C.length, 186); assert.deepEqual([br(media(liq(C, 1))), br(media(liq(C, 2)))], ['0,17', '0,46']); diz('186 operações', 'mais 0,17', 'mais 0,46');
  const v = liq(R, 2), r = S.rng(7), m = []; for (let b = 0; b < 10000; b++) { let s = 0; for (let i = 0; i < v.length; i++) s += v[Math.floor(r() * v.length)]; m.push(s / v.length); } m.sort((a, b) => a - b);
  assert.deepEqual([br(m[250]), br(m[9750]), Math.round(m.filter((x) => x <= 0).length / 100)], ['-0,28', '2,96', 8]); diz('menos 0,28 e mais 2,96', 'Em 8 de cada 100', '10 mil rodadas');
  const dp = Math.sqrt(media(v.map((x) => (x - media(v)) ** 2))); assert.equal(br(media(v) / dp), '0,18'); diz('ficou em 0,18', '0,25');
  assert.equal(Math.round(100 / Math.sqrt(50)), 14); assert.equal(Math.round(100 / Math.sqrt(200)), 7); diz('uns 14 pontos', 'entre 14 e 42', 'De 50 para 200');
  assert.equal((S.chanceNegativo(100, 0.6, 1) * 100).toFixed(1), '1.7'); assert.equal((S.chanceNegativo(100, 0.2, 5) * 100).toFixed(1), '19.2'); diz('de 1,7 para 19,2'); assert.equal(Math.round(-media(liq(R, 0)) * 50), 8); diz('cerca de 8 vezes o risco');
});
test('casos reais falados', () => {
  const de = (a, d) => R.find((z) => z.a === a && z.d === d);
  const v = de('VALE3', '20250903'); assert.deepEqual([br(v.e), br(v.s), br(v.p[1]), v.x[1], br(v.p[2]), v.x[2], Math.round(v.v[2])], ['55,60', '54,80', '57,20', '20250909', '83,92', '20260218', 35]); assert.equal(ix('VALE3', v.x[1]) - ix('VALE3', v.d), 4);
  const g = de('VALE3', '20241007'); assert.deepEqual([br(g.e), br(g.s), br(g.p[1]), br(g.e - g.s), br(g.e - g.p[1])], ['63,03', '62,29', '61,01', '0,74', '2,02']); diz('74 centavos virou 2 reais e 2');
  const p = de('PETR4', '20260209'); assert.deepEqual([br(p.e), br(p.s), br(p.p[2]), p.x[1], p.x[2]], ['37,32', '36,44', '46,22', '20260223', '20260507']); assert.ok(p.v[2] > 10); assert.equal(P('PETR4', '20260213')[3], 36.53); perto(36.53 - p.s, 0.09); assert.ok(de('PETR4', '20260203').v[1] < 0);
  const b = de('BOVA11', '20250313'); assert.deepEqual([br(b.e), br(b.s), br(b.p[2]), b.x[1], b.x[2]], ['122,51', '119,59', '124,05', '20250318', '20250404']); assert.equal(Math.max(...B3.BOVA11.filter((x) => x[0] > b.d && x[0] <= b.x[2]).map((x) => x[2])), 130.59); perto((130.59 - b.e) / (b.e - b.s), 2.8, 0.05);
  const o = de('BOVA11', '20260930'); assert.deepEqual([br(o.e), br(o.p[1]), br(o.p[2]), br(o.v[1], 1), br(o.v[2], 1)], ['184,08', '203,61', '169,00', '3,6', '-2,8']);
});
test('contas dos exemplos', () => {
  const ex = (a, g, p, c = 0) => a * g - (1 - a) * p - c;
  perto(ex(0.4, 60, 30), 6); perto(ex(0.4, 60, 30, 1.5), 4.5); perto(ex(0.8, 40, 200), -8); perto(ex(0.3, 350, 100), 35); perto(ex(0.62, 43, 78), -2.98); perto(78 / 121, 0.645, 0.0005);
  perto(ex(0.7, 50, 150), -10); perto(ex(0.7, 100, 100), 40); assert.equal(0.3 * 150 * 12, 540); perto(3000 / 2000, 1.5); perto((3000 - 1200) / 2000, 0.9);
  const mes = [-200, 300, -200, -200, 500, -200, 100, -200, -600, 900], g = ganhos(mes), q = perdas(mes);
  assert.deepEqual([soma(g), -soma(q), soma(mes), g.length, soma(mes) / 200, br(media(g) / 200), br(-media(q) / 200), br(fator(mes))], [1800, 1600, 200, 4, 1, '2,25', '1,33', '1,13']); assert.equal(soma(mes) + 400, 600); assert.equal(soma(mes) - 900, -700);
  diz('4 reais e 50', 'R$ 1.800', 'R$ 1.600', 'R$ 700 negativos', '1,13');
});
