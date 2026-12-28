'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-stop', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d);
const soma = (v) => v.reduce((a, b) => a + b, 0), cem = (n, t) => Math.round((n / t) * 100), meio = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/** Amplitude média: máxima menos mínima, média dos 20 pregões até o dia i. */
const amp = (v, i) => soma(v.slice(i - 19, i + 1).map((x) => x[2] - x[3])) / 20;
/** Fundo: mínima menor que a dos 2 dias antes e dos 2 depois. Compra no fechamento da confirmação (2 dias depois). */
const E = [];
for (const [t, v] of Object.entries(D)) for (let k = 2; k + 2 < v.length; k++) {
  if (![k - 2, k - 1, k + 1, k + 2].every((j) => v[j][3] > v[k][3])) continue; const i = k + 2;
  if (i >= 19 && v[i][4] > v[k][3] - 0.01) E.push({ t, v, k, i, d: v[i][0], e: v[i][4], f: v[k][3], a: amp(v, i) });
}
/** R$ 200 de perda planejada e no máximo R$ 20.000 por ação. */
const qtd = (risco, e) => Math.min(Math.floor(200 / risco + 1e-9), Math.floor(20000 / e));
/** Stop no toque (ou na abertura, se já abriu abaixo) ou só no fechamento; sem stop, sai no fechamento do último pregão do prazo. */
function sai(o, st, fech) {
  for (let j = o.i + 1; j <= o.i + 20; j++) { const x = o.v[j]; if (fech ? x[4] < st : x[3] <= st) return { px: fech ? x[4] : Math.min(st, x[1]), j, stop: true, gap: x[1] < st }; }
  return { px: o.v[o.i + 20][4], j: o.i + 20, stop: false };
}
const O = E.filter((o) => o.i + 20 < o.v.length);
function roda(lista, folga = 0, fech = false) {
  return lista.map((o) => { const st = o.f - folga * o.a - 0.01, s = sai(o, st, fech), r = o.e - st, q = qtd(r, o.e); return { ...o, ...s, st, r, q, din: q * (s.px - o.e), vr: (s.px - o.e) / r }; });
}
const stops = (r) => r.filter((x) => x.stop), total = (r) => Math.round(soma(r.map((x) => x.din)));
const METADE1 = (o) => o.d <= '20250630';

test('aula do stop: 30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = soma(tam);
  assert.ok(tot >= 25900 && tot <= 27500 && tot / 14.2 >= 1800, tot + ' letras'); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/); for (const b of aula.blocos) for (const { t } of b.f) if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]);
});
test('539 compras em fundo confirmado, contra um dia comum', () => {
  const r = roda(O); assert.equal(O.length, 539); assert.equal(stops(r).length, 358); assert.equal(cem(358, 539), 66);
  /* mesma distância percentual em todos os dias do mesmo ativo */
  const comum = r.map((o) => { let h = 0, n = 0; const dist = o.r / o.e; for (let i = 19; i + 20 < o.v.length; i++) { const st = o.v[i][4] * (1 - dist); n++; if (o.v.slice(i + 1, i + 21).some((x) => x[3] <= st)) h++; } return h / n; });
  assert.equal(Math.round((soma(comum) / comum.length) * 100), 64); perto(meio(r.map((o) => o.r / o.e)) * 100, 2.3, 0.05);
  diz('Foram 539 compras', 'tocado em 358', '66 em cada 100', '64 de cada 100', '2,3 por cento');
});
test('violinada: fechou acima no mesmo dia e voltou à compra em 10 pregões', () => {
  const s = stops(roda(O)), dia = s.filter((x) => x.v[x.j][4] > x.st).length, com = s.filter((x) => x.j + 10 < x.v.length), volta = com.filter((x) => x.v.slice(x.j, x.j + 11).some((y) => y[4] > x.e)).length;
  assert.deepEqual([dia, cem(dia, 358), volta, com.length, cem(volta, com.length)], [158, 44, 179, 357, 50]);
  diz('Aconteceu em 158', '44 em cada 100', '179 de 357', 'Metade');
});
test('folga: toques, quantidade, soma em reais e primeira metade', () => {
  const res = [0, 0.25, 0.5, 1].map((f) => roda(O, f));
  assert.deepEqual(res.map((r) => cem(stops(r).length, 539)), [66, 61, 56, 45]);
  assert.deepEqual([meio(res[0].map((x) => x.q)), meio(res[3].map((x) => x.q))], [173, 95]);
  assert.deepEqual(res.map(total), [15605, 13336, 6971, 11602]);
  assert.deepEqual([0, 0.25, 0.5, 1].map((f) => total(roda(O.filter(METADE1), f))), [-8472, -10613, -10700, -7136]);
  const top = res[0].map((x) => x.din).sort((a, b) => b - a).slice(0, 20); assert.ok(soma(top) > 15605);
  diz('66 stops em cada 100', 'quarto da amplitude, 61', 'metade, 56', 'folga, 45', '173 ações', 'para 95', '15.605', '13.336', '6.971', '11.602', 'Menos 8.472', 'menos 10.613', 'menos 10.700', 'menos 7.136', '20 melhores');
});
test('stops pegos já na abertura', () => {
  const g = stops(roda(O)).filter((x) => x.gap), v = g.map((x) => -x.vr).sort((a, b) => a - b); assert.equal(g.length, 60); assert.equal(cem(60, 358), 17);
  const med = (v[29] + v[30]) / 2; perto(med, 1.3, 0.05); perto(soma(v) / 60, 2, 0.05); assert.equal(Math.round(med * 200), 267); assert.equal(Math.round((soma(v) / 60) * 200), 403);
  const p = g.find((x) => x.t === 'VALE3' && x.d === '20240813'); perto(p.r, 0.03, 0.001); assert.ok(-p.vr > 18.5 && -p.vr < 19 && Math.max(...v) === -p.vr);
  diz('em 60 o dia', '17 em cada 100', '1,3 vez', '2 vezes o risco', 'em média 400', 'quase 19 vezes');
});
test('toque contra fechamento', () => {
  const a = roda(O), b = roda(O, 0, true), m = (r) => -soma(stops(r).map((x) => x.vr)) / stops(r).length;
  assert.deepEqual([cem(stops(a).length, 539), cem(stops(b).length, 539)], [66, 59]); perto(m(a), 1.17, 0.005); perto(m(b), 1.79, 0.005);
  assert.deepEqual([a.filter((x) => x.vr < -1.5).length, b.filter((x) => x.vr < -1.5).length, total(a), total(b)], [25, 117, 15605, 10215]);
  const h = O.filter(METADE1), x = total(roda(h)), y = total(roda(h, 0, true)); assert.ok(x < 0 && y < x);
  diz('59', '1,17', '1,79', 'de 25 para 117', '10.215', 'seis vezes o planejado');
});
/** Jeitos de subir o stop, em até 40 pregões. */
function movel(o, m) {
  const { v, i, e } = o; let st = o.f - 0.01, verdes = 0, pico = i, dia2 = null; const s0 = st;
  for (let j = i + 1; j <= i + 40; j++) {
    const x = v[j]; if (x[3] <= st) return { px: Math.min(st, x[1]), j, st };
    if (m === 'barra') { if (x[4] > x[1]) verdes++; if (verdes >= 2) st = Math.max(st, x[3] - 0.01); }
    if (m === 'fundo') { const k = j - 2; if (k > i - 2 && [k - 2, k - 1, k + 1, k + 2].every((z) => v[z][3] > v[k][3])) st = Math.max(st, v[k][3] - 0.01); }
    if (m === 'zero' && x[4] >= e + (e - s0)) st = Math.max(st, e);
    if (m === 'tres') { if (x[2] > v[pico][2]) { pico = j; dia2 = null; } else if (dia2 === null) { if (x[4] < v[pico][3]) dia2 = j; } else if (x[4] < v[dia2][3]) return { px: x[4], j, st }; }
  }
  return { px: v[i + 40][4], j: i + 40, st };
}
const O40 = E.filter((o) => o.i + 40 < o.v.length);
const moveis = (lista, m) => lista.map((o) => { const s = movel(o, m), r = o.e - o.f + 0.01; return { din: qtd(r, o.e) * (s.px - o.e), vr: (s.px - o.e) / r, dur: s.j - o.i }; });
test('stop parado, por fundos novos, barra a barra, zero a zero e a regra de três dias', () => {
  assert.equal(O40.length, 526); const ms = ['fixo', 'fundo', 'barra', 'zero'], res = ms.map((m) => moveis(O40, m)), tres = moveis(O40, 'tres');
  assert.deepEqual(res.map((r) => cem(r.filter((x) => x.din > 0).length, 526)), [23, 29, 42, 15]);
  assert.deepEqual(res.map(total), [33073, 20505, 5594, 25046]); assert.deepEqual([cem(tres.filter((x) => x.din > 0).length, 526), total(tres)], [30, 16029]);
  assert.deepEqual([0, 1, 2].map((i) => res[i].filter((x) => x.vr > 3).length), [62, 49, 27]); assert.deepEqual(res.map((r) => meio(r.map((x) => x.dur))), [8, 7, 4, 7]);
  assert.deepEqual(ms.map((m) => total(moveis(O40.filter(METADE1), m))), [-5653, -7099, 967, -9115]);
  diz('526 operações', 'Parado, 23', 'fundos novos, 29', 'Barra a barra, 42', 'só 15', '33.073', '25.046', '20.505', '5.594', '62 passassem', 'só 27', '967 positivos', '30 de cada 100', '16.029');
});
test('casos reais e contas dos exemplos', () => {
  const ok = (l) => { for (const [a, d, c, v] of l) perto(P(a, d)[c], v); };
  ok([['BOVA11', '20250228', 3, 119.62], ['BOVA11', '20250306', 4, 120.4], ['BOVA11', '20250307', 1, 119.63], ['BOVA11', '20250307', 3, 119.3], ['BOVA11', '20250307', 4, 121.95], ['BOVA11', '20250319', 2, 129.86]]);
  assert.equal(Math.floor(200 / 0.79), 253); assert.equal(Math.floor(20000 / 120.4), 166);
  const b = E.find((o) => o.t === 'BOVA11' && o.d === '20250306'); perto(b.a, 1.5, 0.05); perto(b.f - 0.25 * b.a - 0.01, 119.24, 0.01); perto(119.3 - 119.24, 0.06, 0.001);
  ok([['ITUB4', '20260309', 3, 42.35], ['ITUB4', '20260311', 4, 43.89], ['ITUB4', '20260312', 3, 42.3], ['ITUB4', '20260316', 4, 43], ['ITUB4', '20260317', 3, 42.27], ['ITUB4', '20260320', 3, 41.2], ['ITUB4', '20260324', 4, 42.54], ['ITUB4', '20260327', 3, 41.18], ['ITUB4', '20260417', 2, 47.9]]);
  perto(42.54 - 41.19, 1.35); assert.equal(Math.floor(200 / 1.35), 148);
  ok([['PETR4', '20240215', 3, 40.85], ['PETR4', '20240219', 4, 42.9], ['PETR4', '20240228', 3, 39.83]]); const p = E.find((o) => o.t === 'PETR4' && o.d === '20240219'); perto(p.f - p.a - 0.01, 39.98); perto(p.v[sai(p, p.f - 0.01).j + 10][4], 36.38);
  ok([['PETR4', '20261020', 3, 56.91], ['PETR4', '20261022', 4, 57.83], ['PETR4', '20261023', 4, 58.68], ['PETR4', '20261026', 1, 51.2], ['PETR4', '20261026', 2, 54.23]]);
  assert.equal(Math.floor(200 / 0.93), 215); assert.equal(Math.round(215 * (57.83 - 51.2)), 1425); assert.equal(Math.round(215 * 57.83), 12433); perto((1 - 51.2 / 58.68) * 100, 12.7, 0.05);
  ok([['ITUB4', '20261019', 3, 47.71], ['ITUB4', '20261021', 4, 48.9], ['ITUB4', '20261023', 3, 47.53], ['ITUB4', '20261023', 4, 48.3], ['ITUB4', '20261026', 1, 42], ['ITUB4', '20261026', 4, 41.7]]); assert.equal(Math.round((48.9 - 41.7) / (48.9 - 47.7)), 6);
  ok([['BOVA11', '20251209', 3, 152.04], ['BOVA11', '20251211', 4, 156.19], ['BOVA11', '20251216', 1, 157.5], ['BOVA11', '20260211', 4, 185.99]]);
  const c = O40.find((o) => o.t === 'BOVA11' && o.d === '20251211'); assert.equal(c.v[movel(c, 'barra').j][0], '20251216'); assert.equal(c.v[movel(c, 'fixo').j][0], '20260211');
  ok([['BOVA11', '20260327', 3, 177.6], ['BOVA11', '20260331', 4, 184.28], ['BOVA11', '20260414', 2, 195.72]]); const m = O40.find((o) => o.t === 'BOVA11' && o.d === '20260331');
  [['barra', 194.39], ['fundo', 181.02], ['fixo', 177.59]].forEach(([k, px]) => perto(movel(m, k).px, px)); perto(194.39 - 184.28, 10.11); perto(184.28 - 181.02, 3.26); perto(184.28 - 177.59, 6.69);
  perto(200 / 5 * 10, 400); perto(200 / 1 * 10, 2000); assert.equal(10 / 5, 2); assert.equal(3 * -1 + 10, 7); assert.deepEqual([200 / 5 * 50, 200 / 1 * 50], [2000, 10000]); assert.equal((56 - 50) / (50 - 48), 3);
  assert.ok((2 - 0.06) && 2 / 0.06 > 30);
  assert.equal(139750 - 30, 139720); assert.equal(140000 - 139720, 280); perto(280 * 0.2, 56); assert.equal(Math.floor(200 / 56), 3); assert.deepEqual([3 * 56, 4 * 56], [168, 224]); assert.equal((5413 - 5400) * 10, 130); perto(1200 * 0.2, 240); assert.equal(140300 - 30, 140270); perto(270 * 0.2 * 3, 162); assert.equal(200 / 4, 50);
  diz('129,86', '166 cotas', '119,24', '6 centavos', '148 ações', '39,98', '36,38', '1.425', '12.433', '12,7 por cento', 'seis vezes o planejado', '185,99', '194,39', '181,02', '177,59', '139.720', '56 reais', '168 reais', '130 reais', '162 reais');
});
