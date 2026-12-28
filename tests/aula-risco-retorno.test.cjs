'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-retorno', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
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

/** Amplitude média: tamanho médio dos últimos 14 candles, contando o salto contra o fechamento anterior. */
const atr = (L, i) => { let s = 0; for (let j = i - 13; j <= i; j++) s += Math.max(L[j][2] - L[j][3], Math.abs(L[j][2] - L[j - 1][4]), Math.abs(L[j][3] - L[j - 1][4])); return s / 14; };
/** Compra no fechamento, stop 1 amplitude média abaixo, alvo em k vezes essa distância. Entradas a partir do 61º pregão, sobrepostas. */
function entradas(k, filtro = () => true) {
  const o = [];
  for (const L of Object.values(D)) for (let i = 60; i < L.length; i++) {
    if (!filtro(L, i)) continue; const a = atr(L, i), e = L[i][4], x = sai(L, i, e - a, e + k * a);
    if (x) o.push({ L, i, a, e, j: x.j, v: (x.p - e) / a, ok: x.p >= e + k * a - 1e-9 });
  }
  return o;
}
/** Rompimento: fechamento acima da máxima dos 20 pregões anteriores. */
const rompe = (L, i) => L[i][4] > Math.max(...L.slice(i - 20, i).map((x) => x[2]));
const pc = (l) => Math.round(media(l.map((x) => +x.ok)) * 100), m2 = (l) => br(media(l.map((x) => x.v)));

test('alvo mais longe é tocado menos; dia comum contra rompimento de 20 dias', () => {
  const ks = [0.5, 1, 2, 3, 5], c = ks.map((k) => entradas(k)), r = ks.map((k) => entradas(k, rompe));
  assert.deepEqual(c.map(pc), [67, 53, 39, 30, 21]); for (const x of c) assert.ok(x.length > 4000 && x.length < 4100);
  assert.deepEqual(ks.map((k) => Math.round(100 / (1 + k))), [67, 50, 33, 25, 17]); assert.deepEqual(r.map(pc), [69, 53, 38, 30, 21]); assert.equal(r[2].length, 309);
  assert.deepEqual([c[1], c[2], c[4], r[2]].map(m2), ['0,05', '0,12', '0,22', '0,09']);
  diz('cerca de 4 mil entradas', 'em 67 de cada 100. O de uma vez, em 53. O de duas, em 39. O de três, em 30. O de cinco, em 21', 'de 53 para 21', '67, 50, 33, 25 e 17');
  diz('0,05 vez o risco no alvo de uma vez, 0,12 no de duas e 0,22 no de cinco', '309 casos', 'o acerto foi 38 em cada 100, contra 39', '0,09 vez o risco, contra 0,12', '21 de cada 100, igual ao dia comum', '53 contra 53');
  const meio = media([c[1], c[2]].map((l) => media(l.map((x) => x.v)))); assert.equal(br(meio), '0,09'); diz('0,05 e o de duas, 0,12. Metade e metade dá perto de 0,09');
});
test('topo no caminho: três grupos de distância', () => {
  const topo = (L, c) => [c - 2, c - 1, c + 1, c + 2].every((j) => L[j] && L[j][2] < L[c][2]);
  const g = [[], [], []];
  for (const x of entradas(2)) { let ob = Infinity; for (let c = x.i - 60; c <= x.i - 2; c++) if (x.L[c][2] > x.e && topo(x.L, c)) ob = Math.min(ob, x.L[c][2]); const d = (ob - x.e) / x.a; g[d < 1 ? 0 : d < 2 ? 1 : 2].push(x); }
  assert.deepEqual(g.map((l) => l.length), [2200, 882, 973]); assert.deepEqual(g.map(pc), [38, 37, 43]); assert.deepEqual(g.map(m2), ['0,11', '0,01', '0,24']);
  diz('2.200 entradas e o alvo veio em 38', '882 entradas e 37', '973 entradas e 43', '0,24 vez o risco por operação. O topo colado, 0,11. O topo no meio, 0,01', 'de 37 para 43');
});
test('três quartos do caminho, stop na entrada e operações que demoram', () => {
  const todas = entradas(2); let n = 0, foi = 0, andou = 0, salvou = 0, tirou = 0; const nova = [];
  for (const x of todas) {
    const { L, i, e, a } = x, meio = sai(L, i, e - a, e + 1.5 * a);
    if (meio && meio.p >= e + 1.5 * a - 1e-9) { if (meio.p >= e + 2 * a - 1e-9) { n++; foi++; } else { const z = sai(L, meio.j, e - a, e + 2 * a); if (z) { n++; foi += z.p >= e + 2 * a - 1e-9; } } }
    const um = sai(L, i, e - a, e + a); let r = x.v, ok = x.ok;
    if (um && um.p >= e + a - 1e-9 && um.p < e + 2 * a - 1e-9) { const w = sai(L, um.j, e, e + 2 * a); if (!w) continue; andou++; r = (w.p - e) / a; ok = w.p >= e + 2 * a - 1e-9; if (x.ok && !ok) tirou++; if (!x.ok && r > x.v) salvou++; }
    nova.push({ v: r, ok });
  }
  assert.deepEqual([n, Math.round((foi / n) * 100), andou, salvou, tirou], [1826, 84, 2130, 559, 360]);
  assert.equal(Math.round((2.5 / 3) * 100), 83); perto(0.84 * 0.5, 0.42, 1e-9); perto(0.16 * 2.5, 0.4, 1e-9);
  diz('1.826 casos', '84 em cada 100 chegaram ao alvo', 'uma moeda daria 83', '2.130 andaram uma vez o risco', '559 perdas viraram zero', '360 operações');
  assert.deepEqual([m2(todas), m2(nova), pc(todas), pc(nova)], ['0,12', '0,11', 39, 30]); diz('de 0,12 para 0,11', 'caiu para 30');
  /* rompimentos com o stop na entrada */
  const rb = []; for (const x of entradas(2, rompe)) { const { L, i, e, a } = x, um = sai(L, i, e - a, e + a); let r = x.v; if (um && um.p >= e + a - 1e-9 && um.p < e + 2 * a - 1e-9) { const w = sai(L, um.j, e, e + 2 * a); if (!w) continue; r = (w.p - e) / a; } rb.push({ v: r }); }
  assert.equal(m2(rb), '0,14'); diz('subiu de 0,09 para 0,14');
  const dur = todas.map((x) => x.j - x.i).sort((p, q) => p - q), abertas = todas.filter((x) => x.j - x.i > 10);
  assert.equal(dur[dur.length >> 1], 4); assert.equal(abertas.length, 469); assert.equal(pc(abertas), 53); diz('em até 4 pregões', '469 ainda abertas depois de 10, 53 em cada 100');
});
test('casos reais falados e contas em reais', () => {
  const dia = (a, d) => ix(a, d), caso = (a, d, k = 2) => { const L = B3[a], i = dia(a, d), m = atr(L, i), e = L[i][4]; return { L, i, m, e, stop: e - m, alvo: e + k * m, x: sai(L, i, e - m, e + k * m) }; };
  /* BOVA11, novembro de 2025 */
  const b = caso('BOVA11', '20251110'); assert.ok(rompe(b.L, b.i)); assert.deepEqual([br(b.e), br(b.stop), br(b.alvo)], ['152,25', '150,67', '155,40']);
  assert.equal(P('BOVA11', '20251111')[2], 155.31); perto(155.4 - 155.31, 0.09, 1e-9); assert.equal(b.L[b.x.j][0], '20251121'); assert.equal(b.x.j - b.i, 8); assert.equal(P('BOVA11', '20251121')[3], 150.49);
  assert.equal(Math.floor(200 / 1.58), 126); assert.deepEqual([br(126 * 1.58), br(126 * 3.15)], ['199,08', '396,90']); diz('126 cotas', 'R$ 199,08', 'R$ 396,90', '155,31. Faltaram 9 centavos', 'Oito pregões depois');
  perto(152.25 + 1.5 * 1.58, 154.62); assert.equal(br((155.4 - 153.25) / (153.25 - 150.67)), '0,83'); assert.equal(Math.round(100 / (1 + 2.15 / 2.58)), 55);
  assert.equal(br((155.4 + 1.5 * 150.67) / 2.5), '152,56'); perto(151.5 - 150.67, 0.83, 1e-9); perto(155.4 - 151.5, 3.9, 1e-9); diz('vira 0,83', 'para 55 em cada 100', 'perto de 152,56', '83 centavos de risco e 3 reais e 90');
  /* custos: 0,1% do preço */
  const custo = 152.25 * 0.001, emp = (risco) => (1 + custo / risco) / 3; assert.equal(br(custo), '0,15'); assert.equal(br(emp(1.58) * 100, 1), '36,5'); assert.equal(Math.round((custo / 0.4) * 100), 38); assert.equal(Math.round(emp(0.4) * 100), 46);
  perto(1.5 / 20, 0.075, 1e-9); perto(1.5 / 10, 0.15, 1e-9); diz('sobe de 33,3 para 36,5', '38 por cento do risco. O empate vai para 46', '7,5 por cento');
  /* Vale com topo no caminho e BOVA11 livre */
  const v = caso('VALE3', '20250220'); assert.ok(rompe(v.L, v.i)); assert.deepEqual([br(v.e), br(v.stop), br(v.alvo)], ['57,74', '56,76', '59,70']);
  assert.equal(P('VALE3', '20241125')[2], 58.56); assert.equal(P('VALE3', '20250224')[2], 58.57); assert.equal(v.L[v.x.j][0], '20250226'); diz('fecha em 57,74', 'a máxima foi 58,57');
  const l = caso('BOVA11', '20251029'); assert.deepEqual([br(l.e), br(l.stop), br(l.alvo), l.L[l.x.j][0], l.x.j - l.i], ['145,30', '143,71', '148,47', '20251105', 5]); assert.ok(Math.max(...l.L.slice(l.i - 60, l.i).map((x) => x[2])) < l.e);
  /* Petrobras: salto além do stop */
  const p = caso('PETR4', '20261013'); assert.deepEqual([br(p.e), br(p.stop), br(p.alvo)], ['56,85', '55,18', '60,20']); assert.equal(P('PETR4', '20261023')[2], 59.79); assert.equal(P('PETR4', '20261026')[1], 51.2);
  assert.equal(p.x.p, 51.2); assert.equal(br((51.2 - p.e) / p.m), '-3,37'); assert.equal(br((59.79 - p.e) / p.m), '1,76'); diz('3,37 vezes o risco', '1,76 vez o risco');
  assert.equal(br(300 / ((4 * 150 + 510) / 5)), '1,35'); assert.equal((4 * 150 + 510) / 5, 222); diz('R$ 222', 'cai para 1,35');
  /* WEG: stop na entrada */
  const w = caso('WEGE3', '20240715'); assert.deepEqual([br(w.e), br(w.stop), br(w.alvo), w.L[w.x.j][0]], ['46,51', '45,60', '48,34', '20240731']);
  assert.ok(P('WEGE3', '20240719')[2] > w.e + w.m); assert.ok(P('WEGE3', '20240724')[3] <= w.e); assert.equal(P('WEGE3', '20240725')[3], 45.67); perto(45.67 - 45.6, 0.07, 1e-9); diz('45,67, ainda 7 centavos');
});
test('contas de empate, mínimos e exemplos', () => {
  const e = (r) => 1 / (1 + r); assert.deepEqual([e(0.5), e(1), e(2), e(3)].map((x) => br(x * 100, 1)), ['66,7', '50,0', '33,3', '25,0']); assert.equal(Math.round(e(5) * 100), 17);
  assert.equal(Math.round(e(300 / 120) * 100), 29); assert.equal(e(1.5) * 100, 40); assert.equal(e(4) * 100, 20); perto(0.6 - 0.4, 0.2, 1e-9); perto(0.4 * 2 - 0.6, 0.2, 1e-9);
  assert.deepEqual([45, 35, 30].map((a) => br((100 - a) / a)), ['1,22', '1,86', '2,33']); assert.ok(0.15 * 3 < 0.85); perto(3 / 13, 0.23, 0.005); perto((112 - 100) / (100 - 96), 3, 1e-9);
  diz('1,22', 'mais de 2,33', 'o empate é 20 em cada 100');
});
