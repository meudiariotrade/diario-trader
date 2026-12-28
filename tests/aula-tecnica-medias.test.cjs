'use strict';
/* Videoaula "Médias móveis": refaz toda conta e estatística falada e confere que a fala traz o número. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const A = require('../cursos/videoaulas/tecnica-medias.cjs'), FALADO = A.blocos.flatMap((b) => b.f.map((x) => x[0])).join(' ');
const diz = (...s) => { for (const x of s) assert.ok(FALADO.includes(x), 'a fala não traz: ' + x); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. Dividendo não é descontado. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length, cem = (x) => Math.round(x * 100) / 100, um = (x) => Math.round(x * 10) / 10, n = (v, f) => v.filter(f).length;
const sma = (c, p) => c.map((_, i) => (i < p - 1 ? null : media(c.slice(i - p + 1, i + 1))));
const ema = (c, p) => { const o = Array(c.length).fill(null); let e = media(c.slice(0, p)); o[p - 1] = e; for (let i = p; i < c.length; i++) { e += (2 / (p + 1)) * (c[i] - e); o[i] = e; } return o; };
const ix = (a, d) => { const i = B3[a].findIndex((x) => x[0] === d); assert.ok(i >= 0, a + d); return i; }, P = (a, d) => B3[a][ix(a, d)], M = (a, d, p = 20) => sma(D[a].map((x) => x[4]), p)[ix(a, d)];

/** Compra quando o fechamento cruza a média para cima, sai no primeiro fechamento abaixo. Operação aberta no fim não conta. */
function cruza(p, f = sma, series = D) {
  const o = [];
  for (const [t, L] of Object.entries(series)) { const c = L.map((x) => x[4]), m = f(c, p); let e = null; for (let i = p; i < c.length; i++) { if (e === null && c[i] > m[i] && !(c[i - 1] > m[i - 1])) e = i; else if (e !== null && c[i] < m[i]) { o.push({ t, i: e, s: i, ent: L[e][0], sai: L[i][0], r: c[i] / c[e] - 1, c, m }); e = null; } } }
  return o;
}
const resumo = (o) => ({ n: o.length, g: n(o, (x) => x.r > 0), ac: Math.round((n(o, (x) => x.r > 0) / o.length) * 100), med: cem(media(o.map((x) => x.r)) * 100) });

test('cruzamento da média de 20: três anos, o corte de 2025, o ano da compra e as cinco maiores', () => {
  const o = cruza(20), r = resumo(o); assert.deepEqual(r, { n: 226, g: 72, ac: 32, med: 0.82 });
  const ate25 = resumo(cruza(20, sma, Object.fromEntries(Object.entries(D).map(([k, L]) => [k, L.filter((x) => x[0] < '20260101')])))); assert.deepEqual([ate25.n, ate25.med], [157, 0.1]); assert.equal(Math.round(0.82 / 0.1), 8);
  assert.deepEqual(['2024', '2025', '2026'].map((a) => resumo(o.filter((x) => x.ent.startsWith(a))).med), [0.12, 1.21, 1.2]);
  const g = o.filter((x) => x.r > 0), q = o.filter((x) => x.r <= 0), ganho = um(media(g.map((x) => x.r)) * 100), perda = um(-media(q.map((x) => x.r)) * 100);
  assert.deepEqual([ganho, perda], [6.5, 1.9]); assert.equal(Math.round((perda / (ganho + perda)) * 100), 23); assert.ok(Math.abs(media(q.map((x) => x.r)) / (media(q.map((x) => x.r)) - media(g.map((x) => x.r))) - 0.22) < 0.006);
  const top = [...o].sort((a, b) => b.r - a.r), cinco = top.slice(0, 5);
  assert.deepEqual([Math.round(soma(o.map((x) => x.r)) * 100), Math.round(soma(cinco.map((x) => x.r)) * 100), cem(media(top.slice(5).map((x) => x.r)) * 100), top.length - 5], [184, 182, 0.01, 221]);
  assert.deepEqual(cinco.map((x) => [x.t, Math.round(x.r * 100)]), [['VALE3', 53], ['PETR4', 50], ['WEGE3', 38], ['GGBR4', 24], ['ITUB4', 18]]);
  diz('226 operações', 'mais 0,10 por cento', 'para mais 0,82', 'mais 0,12', 'mais 1,21', 'mais 1,20', '72 ganhos em 226', '32 em cada 100', '6,5 por cento', 'perdeu, 1,9', '22 em cada 100', '184 pontos', 'deram 182', '221', '0,01 por cento', 'com 53 por cento', 'quase 50', 'com 38', 'com 24', 'com 18', 'por oito');
});

test('simples contra exponencial, períodos vizinhos e as quatro médias do Luciano', () => {
  const e = resumo(cruza(20, ema)); assert.deepEqual([e.n, e.med, e.ac], [255, 0.68, 29]); assert.equal(cem(0.82 - 0.68), 0.14);
  assert.deepEqual([17, 18, 19, 20, 21, 22, 23].map((p) => resumo(cruza(p)).med), [0.65, 0.71, 0.86, 0.82, 0.81, 0.75, 0.7]); assert.equal(cem(0.86 - 0.82), 0.04);
  const q = [20, 50, 150, 200].map((p) => resumo(cruza(p)));
  assert.deepEqual(q.map((x) => x.n), [226, 142, 82, 60]); assert.deepEqual(q.map((x) => x.ac), [32, 22, 16, 13]); assert.deepEqual(q.map((x) => x.med), [0.82, 0.63, 0.45, 0.6]); assert.equal(q[3].g, 8);
  for (const p of [20, 50, 150, 200]) { const perda = -media(cruza(p).filter((x) => x.r <= 0).map((x) => x.r)) * 100; assert.ok(perda > 1.7 && perda < 2.2, p + ': ' + perda); }
  diz('foram 255', '0,68', '29 em cada 100', '14 centésimos', '17, 18, 19, 20, 21, 22 e 23', '0,65, 0,71, 0,86, 0,82, 0,81, 0,75 e 0,70', '4 centésimos', 'Com 50, 22', 'Com 150, 16', 'Com 200, 13', 'mais 0,63', 'mais 0,45', 'mais 0,60', '60 operações e 8 ganhos', 'perto de 2 por cento');
  /* contas de mão */
  assert.equal(cem(100 + (2 / 21) * 10), 100.95); assert.ok(Math.abs(2 / 21 - 0.1) < 0.01); assert.equal((20 - 1) / 2, 9.5); diz('100,95', '9 reais e 50', '2 dividido por 21');
});

test('sequências de perdas, lateralidade e quanto o risco pesa', () => {
  const o = cruza(20), seq = (t) => { let c = 0, m = { n: 0 }, de; for (const x of o.filter((y) => y.t === t)) { if (x.r <= 0) { if (!c) de = x.ent; if (++c > m.n) m = { n: c, de, ate: x.ent }; } else c = 0; } return m; };
  assert.deepEqual(seq('WEGE3'), { n: 17, de: '20240911', ate: '20250910' }); assert.deepEqual(seq('GGBR4'), { n: 9, de: '20250121', ate: '20250428' }); assert.ok(Object.keys(D).every((t) => seq(t).n <= 17));
  assert.deepEqual([Math.round((1 - 0.99 ** 17) * 100), Math.round((1 - 0.95 ** 17) * 100)], [16, 58]); diz('17 operações seguidas', 'nove seguidas', 'perto de 16 por cento', 'perto de 58');
  const cruzes = (x) => { let k = 0; for (let j = x.i - 20; j < x.i; j++) if (x.c[j] > x.m[j] !== x.c[j - 1] > x.m[j - 1]) k++; return k; };
  const v = o.filter((x) => x.i >= 40), muito = v.filter((x) => cruzes(x) > 4), pouco = v.filter((x) => cruzes(x) <= 4);
  assert.deepEqual([muito.length, resumo(muito).g, resumo(muito).med, pouco.length, resumo(pouco).g, resumo(pouco).med], [40, 7, -0.34, 175, 62, 1.13]); diz('40 compras, só 7 ganhos', 'menos 0,34', '175 compras, 62 ganhos', 'mais 1,13');
  for (const [d, p] of [['20250121', 17.91], ['20250127', 17.75], ['20250210', 17.57], ['20250314', 16.91], ['20250428', 15.55]]) assert.equal(P('GGBR4', d)[4], p);
  assert.deepEqual([cem(M('GGBR4', '20250127')), cem(M('GGBR4', '20250428'))], [17.57, 15.32]);
});

test('acima contra abaixo da média de 200', () => {
  const a = [], b = [], t = [];
  for (const L of Object.values(D)) { const c = L.map((x) => x[4]), m = sma(c, 200); for (let i = 199; i < c.length - 20; i++) { const r = (c[i + 20] / c[i] - 1) * 100; t.push(r); (c[i] > m[i] ? a : b).push(r); } }
  const alta = (v) => um((n(v, (x) => x > 0) / v.length) * 100);
  assert.deepEqual([alta(a), alta(b), alta(t)], [52.8, 54.2, 53.3]); assert.deepEqual([a, b, t].map((v) => cem(media(v))), [0.71, 0.95, 0.8]); diz('52,8 por cento', 'em 54,2', '53,3', 'mais 0,71', 'mais 0,95');
});

test('toque na média de 20, com e sem o gatilho de pullback, contra o dia comum', () => {
  const toques = [], gat = [], base = [];
  for (const L of Object.values(D)) {
    const c = L.map((x) => x[4]), m = sma(c, 20), m5 = sma(c, 50); let ult = -99;
    for (let i = 55; i < L.length - 20; i++) {
      base.push((c[i + 10] / c[i] - 1) * 100);
      if (!(i - ult > 10 && m[i] > m[i - 5] && c[i - 1] > m5[i - 1] && L[i - 1][3] > m[i - 1] && L[i][3] <= m[i])) continue; ult = i; toques.push((c[i + 10] / c[i] - 1) * 100);
      for (let j = i + 1; j <= i + 5; j++) if (L[j][2] > L[j - 1][2]) { gat.push((c[j + 10] / Math.max(L[j][1], L[j - 1][2] + 0.01) - 1) * 100); break; }
    }
  }
  const sobe = (v) => n(v, (x) => x > 0), pc = (v) => Math.round((sobe(v) / v.length) * 100);
  assert.deepEqual([toques.length, sobe(toques), pc(toques), pc(base), cem(media(toques)), cem(media(base))], [104, 44, 42, 54, -0.27, 0.48]);
  assert.deepEqual([gat.length, sobe(gat), pc(gat), cem(media(gat))], [94, 41, 44, 0.01]);
  diz('104 toques', 'em só 44 deles, 42 em cada 100', 'em 54', 'menos 0,27', 'mais 0,48', '94 deram esse gatilho', '41 dos 94, 44 em cada 100', 'mais 0,01');
  assert.equal(cem(50.81 - 49.59), 1.22); assert.equal(Math.round(244 / 1.22), 200); diz('50,81', '49,59', '244 reais', '200 ações');
});

test('vinte candles sem encostar na média de 20', () => {
  const casos = [], base = [];
  for (const [t, L] of Object.entries(D)) { const c = L.map((x) => x[4]), m = sma(c, 20); let k = 0; for (let i = 20; i < L.length - 20; i++) { if (L[i][3] > m[i]) { k++; continue; } if (k >= 20) { const topo = Math.max(...L.slice(i - k, i).map((x) => x[2])); casos.push({ t, d: L[i][0], k, topo, dist: topo / c[i] - 1, novo: L.slice(i + 1, i + 21).some((x) => x[2] > topo) }); } k = 0; } }
  const s = casos.map((x) => x.dist).sort((a, b) => a - b), med = s[(s.length - 1) / 2];
  for (const L of Object.values(D)) for (let i = 20; i < L.length - 20; i++) base.push(L.slice(i + 1, i + 21).some((x) => x[2] > L[i][4] * (1 + med)));
  assert.deepEqual([casos.length, n(casos, (x) => x.novo), Math.round((n(casos, (x) => x.novo) / casos.length) * 100), um(med * 100), Math.round((n(base, Boolean) / base.length) * 100)], [29, 15, 52, 4.7, 54]);
  diz('29 casos', 'Em 15', '52 em cada 100', '4,7 por cento', '54 de cada 100');
  const v = casos.find((x) => x.t === 'VALE3' && x.d === '20251121'), b = casos.find((x) => x.t === 'BOVA11' && x.d === '20260302');
  assert.deepEqual([v.k, v.topo, v.novo, b.k, b.topo, b.novo], [36, 66.45, true, 41, 188.96, false]); assert.equal(ix('VALE3', '20251126') - ix('VALE3', '20251121'), 3); diz('36 candles', '66,45', 'Três pregões depois', '41 candles', '188,96');
});

test('primeiro toque na média de 200, plana ou inclinada', () => {
  const r = [];
  for (const [t, L] of Object.entries(D)) { const c = L.map((x) => x[4]), m = sma(c, 200); let ult = -99; for (let i = 220; i < L.length - 10; i++) if (c[i - 1] > m[i - 1] && L[i - 1][3] > m[i - 1] && L[i][3] <= m[i] && i - ult > 10) { ult = i; r.push({ t, d: L[i][0], plana: Math.abs(m[i] / m[i - 20] - 1) < 0.01, sobe: c[i + 10] > c[i] }); } }
  const p = r.filter((x) => x.plana), q = r.filter((x) => !x.plana); assert.deepEqual([p.length, n(p, (x) => x.sobe), q.length, n(q, (x) => x.sobe)], [16, 8, 20, 7]); diz('16 toques na plana', '20 na inclinada', '8 dos 16', '7 dos 20');
  for (const [t, d, mm, lo, fe, depois] of [['WEGE3', '20261103', 47.83, 47.17, 49.17, 51.15], ['BOVA11', '20250219', 124, 123.89, 124.01, 121.95]]) { assert.ok(p.some((x) => x.t === t && x.d === d)); assert.equal(cem(M(t, d, 200)), mm); assert.deepEqual([P(t, d)[3], P(t, d)[4], B3[t][ix(t, d) + 10][4]], [lo, fe, depois]); }
  diz('47,83', '47,17', '49,17', '51,15', '124,00', '124,01', '121,95');
});

test('casos reais: a operação da Vale e a da Petrobras', () => {
  const o = cruza(20), v = o.find((x) => x.t === 'VALE3' && x.ent === '20250822'), p = o.find((x) => x.t === 'PETR4' && x.ent === '20260113');
  assert.deepEqual([P('VALE3', '20250822')[4], cem(M('VALE3', '20250822')), v.sai, P('VALE3', v.sai)[4], cem(M('VALE3', v.sai)), um(v.r * 100)], [54.79, 54.12, '20260218', 83.92, 85.86, 53.2]);
  assert.deepEqual([P('PETR4', '20260113')[4], cem(M('PETR4', '20260113')), p.sai, P('PETR4', p.sai)[4]], [31.14, 30.7, '20260408', 46.61]);
  assert.equal(cem(54.79 - 54.12), 0.67); assert.equal(Math.floor(200 / 0.67), 298); assert.equal(Math.round(298 * (83.92 - 54.79)), 8681);
  diz('54,79', '83,92', '53,2 por cento', '31,14', '46,61', '67 centavos', '298 ações', '8.681 reais', '53 por cento');
  const q = A.blocos.filter((b) => b.q).map((b) => b.q); assert.equal(Math.floor(300 / 1.5), 200); assert.equal(q[3].o[q[3].c], '200'); assert.ok(new Set(q.map((x) => x.c)).size >= 3);
});

test('tamanho, formato, fontes e JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/tecnica-medias.json')), letras = a.blocos.map((b) => V.texto(b).length), total = letras.reduce((x, y) => x + y, 0);
  assert.equal(le('src/studies/videoaulas/tecnica-medias.json'), G.montar('tecnica-medias')); assert.ok(total / 14.2 >= 1800, total); assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(letras.every((x) => x <= G.LIMITE), letras.join());
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5); assert.doesNotMatch(JSON.stringify(a), /—/);
  for (const b of a.blocos) for (const f of b.f) if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11), JSON.stringify(f.t.i));
});
