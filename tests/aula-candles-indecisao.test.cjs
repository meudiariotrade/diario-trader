'use strict';
/* Videoaula "Indecisão: doji, piões e o dia seguinte": refaz toda conta e estatística falada e confere que a fala traz o número. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { B3, AJ, acha, mede, comum, queda, subida, doji, amp, corpo, ampMed, volMed, med, P, O, H, L, C } = R, ID = 'candles-indecisao';
const A = require('../cursos/videoaulas/' + ID + '.cjs');
const FALA = A.blocos.flatMap((b) => [...b.f.map((f) => f[0] + ' ' + JSON.stringify(f[1])), b.q ? JSON.stringify(b.q) : '']).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a aula não traz: ' + x));
const E = 1e-9, r = (v, n = 2) => Math.round(v * 10 ** n + Math.sign(v) * 1e-7) / 10 ** n, ig = (a, b, n = 2) => assert.equal(r(a, n), b, a + ' != ' + b);
const ix = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const p = (k, d) => B3[k][ix(k, d)], mais = (k, d, n) => B3[k][ix(k, d) + n], var5 = (k, d) => (mais(k, d, 5)[C] / p(k, d)[C] - 1) * 100;
const am = (k, d) => { const i = ix(k, d); return amp(AJ[k][i]) / ampMed(AJ[k], i); }, pos = (x) => ((x[C] - x[L]) / (x[H] - x[L])) * 100;
const todos = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) todos.push({ k, i });
const D = acha('doji'), tem = (o, n) => o.i + n < AJ[o.k].length, pct = (a, b) => r((100 * a) / b, 1);
const conta = (l, f) => { const x = l.filter((o) => tem(o, 5)); const q = x.filter(f || (() => true)); return { n: q.length, sobe: q.filter((o) => AJ[o.k][o.i + 5][C] > AJ[o.k][o.i][C] + E).length }; };

test('30 minutos, 16 blocos, 4 perguntas, limite por bloco, fontes e JSON em dia', () => {
  const s = le(`src/studies/videoaulas/${ID}.json`), a = JSON.parse(s), n = a.blocos.map((b) => V.texto(b).length), seg = n.reduce((x, y) => x + y, 0) / 14.2;
  assert.ok(seg >= 1800, seg / 60 + ' min'); assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x <= G.LIMITE), n.join());
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5); assert.equal(s, G.montar(ID));
  for (const b of A.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) assert.ok(x[1] >= 0 && x[2].length <= 11, x.join());
  assert.ok(!/—|\p{Extended_Pictographic}|\d ?R\b|[+−-]\d+(,\d+)?R\b/u.test(FALA));
});

test('casos reais de abertura, forma do doji e piões', () => {
  assert.deepEqual([p('PETR4', '20250401')[O], p('PETR4', '20250401')[C], mais('PETR4', '20250401', 5)[C]], [37.3, 37.3, 32]); ig(-var5('PETR4', '20250401'), 14.2, 1);
  assert.deepEqual([p('WEGE3', '20260120')[O], p('WEGE3', '20260120')[C], mais('WEGE3', '20260120', 5)[C]], [46.54, 46.43, 52.7]); ig(var5('WEGE3', '20260120'), 13.5, 1);
  for (const [k, d] of [['PETR4', '20250401'], ['WEGE3', '20260120'], ['GGBR4', '20260813'], ['GGBR4', '20260227'], ['PETR4', '20260708'], ['GGBR4', '20260824']]) assert.ok(doji(AJ[k][ix(k, d)]), k + d);
  ig(-var5('GGBR4', '20260813'), 10.6, 1); assert.equal(mais('GGBR4', '20260813', 5)[C], 22.15);
  assert.deepEqual([p('GGBR4', '20260227')[H], p('GGBR4', '20260227')[C], mais('GGBR4', '20260227', 5)[C]], [20.99, 20.99, 18.9]); ig(-var5('GGBR4', '20260227'), 10, 1); assert.ok(am('GGBR4', '20260227') < 0.5);
  ig(pos(p('PETR4', '20260708')), 87, 0); assert.ok(subida(AJ.PETR4, ix('PETR4', '20260708'))); ig((mais('PETR4', '20260708', 1)[C] / 39.65 - 1) * -100, 1.1, 1); ig(var5('PETR4', '20260708'), 2.4, 1);
  ig(am('GGBR4', '20260824'), 1.7, 1); ig(23.25 - 21.91, 1.34); assert.equal(mais('GGBR4', '20260824', 3)[H], 24.14); ig((mais('GGBR4', '20260824', 3)[C] / 22.14 - 1) * 100, 8.3, 1); assert.equal(Math.floor(200 / 1.36), 147);
  for (const [k, d] of [['ITUB4', '20260827'], ['ITUB4', '20260831'], ['WEGE3', '20250718']]) { assert.ok(acha('piao').some((o) => o.k === k && o.d === d)); assert.ok(subida(AJ[k], ix(k, d))); }
  ig(var5('ITUB4', '20260827'), 7.2, 1); assert.ok(var5('ITUB4', '20260831') > 7); assert.equal(ix('ITUB4', '20260831') - ix('ITUB4', '20260827'), 2); ig(-var5('WEGE3', '20250718'), 14.6, 1);
  diz('14,2 por cento', '13,5 por cento', '10,6 por cento', '18,90', '87 por cento', '1,1 por cento', '2,4 por cento', '8,3 por cento', '1,7 vez', '147 ações', '7,2 por cento', '14,6 por cento');
});

test('doji e pião depois de alta e de queda, volume e tamanho', () => {
  const caso = (l, f) => conta(l, (o) => f(AJ[o.k], o.i));
  assert.deepEqual(caso(D, subida), { n: 211, sobe: 120 }); assert.deepEqual(caso(D, queda), { n: 184, sobe: 101 }); ig(pct(120, 211), 56.9, 1); ig(pct(101, 184), 54.9, 1);
  assert.deepEqual([comum(subida, 5).pct, comum(queda, 5).pct, comum(null, 5).pct], [54.4, 50.5, 52.3]);
  const Pi = acha('piao'), a = caso(Pi, subida), q = caso(Pi, queda); assert.deepEqual([a.n, pct(a.sobe, a.n), q.n, pct(q.sobe, q.n)], [288, 59.7, 225, 44]);
  const alto = conta(D, (o) => AJ[o.k][o.i][5] >= 1.2 * volMed(AJ[o.k], o.i)), baixo = conta(D, (o) => AJ[o.k][o.i][5] < 0.8 * volMed(AJ[o.k], o.i));
  assert.deepEqual([alto, baixo], [{ n: 66, sobe: 36 }, { n: 208, sobe: 114 }]);
  const g = conta(D, (o) => amp(AJ[o.k][o.i]) >= ampMed(AJ[o.k], o.i)); assert.deepEqual([g.n, pct(g.sobe, g.n)], [95, 48.4]);
  const dois = conta(D, (o) => doji(AJ[o.k][o.i - 1])); assert.deepEqual(dois, { n: 50, sobe: 25 });
  assert.equal(todos.filter((o) => o.i >= 21 && P.dentro[3](AJ[o.k], o.i) && P.dentro[3](AJ[o.k], o.i - 1)).length, 23);
  diz('211 dojis', '56,9 em 100', '54,4', '184 casos', '54,9 em 100', '50,5', '288 piões', '59,7 em 100', '225 piões', '44 em 100', '66 casos, 36', '208 casos, 114', '95 casos', '48,4 em 100', '50 casos', '23 casos');
});

test('onde fecha o dia seguinte ao doji', () => {
  const x = D.filter((o) => tem(o, 1)), n = (o, f) => f(AJ[o.k][o.i], AJ[o.k][o.i + 1]);
  const acima = x.filter((o) => n(o, (a, b) => b[C] > a[H])).length, abaixo = x.filter((o) => n(o, (a, b) => b[C] < a[L])).length, up = x.filter((o) => n(o, (a, b) => b[H] > a[H])).length, dn = x.filter((o) => n(o, (a, b) => b[L] < a[L])).length;
  assert.deepEqual([x.length, acima, abaixo, x.length - acima - abaixo, up, dn], [461, 116, 123, 222, 233, 246]);
  assert.deepEqual([pct(acima, 461), pct(abaixo, 461), pct(222, 461), pct(acima, up), pct(abaixo, dn)], [25.2, 26.7, 48.2, 49.8, 50]);
  const t = todos.filter((o) => tem(o, 1)); ig(pct(t.filter((o) => n(o, (a, b) => b[C] > a[H])).length, t.filter((o) => n(o, (a, b) => b[H] > a[H])).length), 53.5, 1);
  diz('461 dojis', '25,2 por cento', '26,7', '222 casos', '233 dias', 'Só em 116', '49,8 por cento', '53,5 por cento');
});

const menor7 = () => todos.filter(({ k, i }) => AJ[k].slice(i - 6, i).every((x) => amp(x) > amp(AJ[k][i])));
test('a menor barra em sete dias não explode, e depois do doji o candle de força não aumenta', () => {
  const N = menor7().filter((o) => tem(o, 5)), T = todos.filter((o) => tem(o, 5)), Dj = D.filter((o) => tem(o, 5));
  const d1 = (l) => r(med(l.map((o) => amp(AJ[o.k][o.i + 1]) / ampMed(AJ[o.k], o.i))), 2), s5 = (l) => r(med(l.map((o) => med(AJ[o.k].slice(o.i + 1, o.i + 6).map(amp)) / ampMed(AJ[o.k], o.i))), 2);
  const grande = (l) => pct(l.filter((o) => amp(AJ[o.k][o.i + 1]) >= 1.5 * ampMed(AJ[o.k], o.i + 1)).length, l.length), forca = (l) => pct(l.filter((o) => P.forcaAlta[3](AJ[o.k], o.i + 1) || P.forcaBaixa[3](AJ[o.k], o.i + 1)).length, l.length);
  assert.equal(N.length, 623); assert.deepEqual([d1(N), d1(T), s5(N), s5(T), s5(Dj)], [0.98, 1.02, 0.97, 1.03, 1]); assert.deepEqual([grande(N), grande(T)], [11.6, 12.3]); assert.deepEqual([forca(Dj), forca(T)], [2.2, 3.6]);
  ig(med(N.map((o) => amp(AJ[o.k][o.i]) / ampMed(AJ[o.k], o.i))), 0.59); ig(0.98 / 0.59 - 1, 0.66);
  diz('623', '0,98 vez', '1,02', '0,97 vez', '1,03', '1,00', '11,6 por cento', '12,3', '0,59 vez', 'dois terços maior', '2,2 por cento', '3,6');
});

/* Compra no dia seguinte, 1 centavo acima da máxima; stop 1 centavo abaixo da mínima; sai no h-ésimo pregão. */
function compra(l, h) {
  const R1 = [];
  for (const o of l) { const v = AJ[o.k]; if (o.i + 1 + h >= v.length) continue; const b = v[o.i], n = v[o.i + 1]; if (!(n[H] > b[H])) continue;
    const ent = Math.max(n[O], b[H] + 0.01), st = b[L] - 0.01; let sai = null; for (let j = o.i + 1; j <= o.i + h; j++) if (v[j][L] <= st) { sai = j === o.i + 1 ? st : Math.min(v[j][O], st); break; }
    sai ??= v[o.i + h][C]; R1.push({ ret: sai / ent - 1, d: 1 - st / ent }); }
  return { n: R1.length, g: R1.filter((x) => x.ret > 0).length, m: r(100 * med(R1.map((x) => x.ret))), d: r(100 * med(R1.map((x) => x.d))) };
}
test('a compra de Velez: barra estreita depois de queda', () => {
  const Q = todos.filter((o) => queda(AJ[o.k], o.i)), est = Q.filter((o) => amp(AJ[o.k][o.i]) <= 0.7 * ampMed(AJ[o.k], o.i)), e = compra(est, 3), t = compra(Q, 3);
  assert.deepEqual([e.n, e.g, e.m, e.d, t.n, t.m, t.d], [243, 82, -0.27, 1.59, 798, -0.17, 2.17]); assert.equal(243 - 82, 161);
  for (const h of [3, 5, 10]) assert.ok(compra(est, h).m < compra(Q, h).m, 'prazo ' + h);
  diz('243 entradas', 'Ganharam 82', '0,27 por cento', '0,17', '798 entradas', '1,59 por cento', '2,17');
  assert.ok(am('ITUB4', '20261103') < 0.5 && queda(AJ.ITUB4, ix('ITUB4', '20261103'))); assert.deepEqual([mais('ITUB4', '20261103', 1)[O], mais('ITUB4', '20261103', 3)[C], mais('ITUB4', '20261103', 5)[C]], [39.3, 40.53, 41.2]);
  ig(38.78 - 38.1, 0.68); ig(39.3 - 38.1, 1.2);
  assert.ok(am('ITUB4', '20261210') <= 0.7); assert.equal(mais('ITUB4', '20261210', 1)[O], 38.98); assert.ok(mais('ITUB4', '20261210', 2)[L] > 38.27 && mais('ITUB4', '20261210', 3)[L] <= 38.27); ig(38.69 - 38.27, 0.42); ig(38.98 - 38.27, 0.71);
  diz('39,30', '40,53', '41,20', '0,68', '1,20', '38,98', '37,61', '42 centavos', 'Saiu 71');
});

test('salto na abertura e tamanho em reais', () => {
  assert.ok(am('GGBR4', '20261023') < 0.5 && queda(AJ.GGBR4, ix('GGBR4', '20261023'))); assert.deepEqual([mais('GGBR4', '20261023', 1)[O], mais('GGBR4', '20261023', 1)[L]], [28.72, 24]);
  ig(25.59 - 25.17, 0.42); assert.equal(Math.floor(200 / 0.42), 476); ig(28.72 - 25.17, 3.55); assert.ok(3.55 / 0.42 > 8); ig(476 * 3.55, 1689.8); assert.equal(Math.floor(5000 / 25.59), 195);
  assert.equal(Math.floor(200 / 1.3), 153); ig(153 * 5.41, 827.73); ig(153 * 1.3, 198.9); assert.deepEqual([300 * 1.3, 300 * 1.36, 300 * 3.55].map((x) => r(x, 0)), [390, 408, 1065]);
  assert.equal(Math.floor(200 / (310 * 0.2)), 3); ig(310 * 0.2, 62); assert.equal(Math.floor(150 / (12.5 - 11.98)), 288); ig(21 - 19.85, 1.15); assert.ok(1.15 / 0.2 > 5.5);
  ig((29.98 - 30) * -1, 0.02); ig(30.02 - 28.5, 1.52); assert.ok(0.02 <= 0.1 * 1.52);
  diz('476 ações', '3,55', 'quase 1.700 reais', '195 ações', '153 ações', '827 reais', '198,90', '390 reais', '408', '62 reais');
});

/* Plano de dois lados: ordens por 2 pregões, sai no 5º (contando o da entrada) ou no stop; as duas no mesmo dia = perda cheia. */
function plano(l, h = 5) {
  const out = []; let dup = 0, salto = 0;
  for (const o of l) { const v = AJ[o.k]; if (o.i + 2 + h >= v.length) continue; const b = v[o.i], up = b[H] + 0.01, dn = b[L] - 0.01;
    for (let j = o.i + 1; j <= o.i + 2; j++) { const y = v[j], a = y[H] >= up - E, z = y[L] <= dn + E; if (!a && !z) continue; if (a && z) { out.push(-1); dup++; break; }
      const s = a ? 1 : -1, ent = a ? Math.max(y[O], up) : Math.min(y[O], dn), st = a ? dn : up; if (a ? y[O] > up + E : y[O] < dn - E) salto++; let sai = null;
      for (let m = j + 1; m <= j + h - 1; m++) { const w = v[m]; if (a ? w[L] <= st : w[H] >= st) { sai = a ? Math.min(w[O], st) : Math.max(w[O], st); break; } }
      sai ??= v[j + h - 1][C]; out.push((s * (sai - ent)) / (s * (ent - st))); break; } }
  return { n: out.length, g: out.filter((x) => x > 0).length, m: r(med(out)), dup, salto };
}
test('o plano de dois lados, medido, e os casos falados', () => {
  const d = plano(D), t = plano(todos); assert.deepEqual([d.n, d.g, d.m, d.dup, d.salto, t.n, t.g, t.m], [451, 165, -0.02, 62, 110, 4107, 1650, 0.01]);
  assert.deepEqual([d.n - d.dup, pct(110, 389), pct(165, 451), pct(1650, 4107)], [389, 28.3, 36.6, 40.2]); ig(451 / 62, 7, 0);
  assert.deepEqual([plano(D, 3).m, plano(D, 10).m, plano(acha('piao')).m, plano(acha('dentro')).m + 0], [-0.04, 0.01, -0.01, 0]);
  diz('451 operações', 'Ganharam 165', '0,02 vez', '0,01 vez', '4.107', '62 vezes', '110 das 389', '28 em cada 100', '0,04 vez');
  /* WEG, Petrobras, Vale e Gerdau */
  assert.equal(mais('WEGE3', '20260120', 5)[C], 52.7); ig(52.7 - 47.29, 5.41); assert.ok(5.41 / 1.3 > 4);
  assert.equal(mais('PETR4', '20250401', 1)[L] <= 37.19, true); assert.ok(5.19 / 0.79 > 6);
  assert.equal(mais('VALE3', '20260424', 5)[C], 78.66); assert.ok((85.74 - 78.66) / (87 - 85.74) > 5);
  assert.equal(mais('GGBR4', '20260813', 1)[O], 24.65); assert.ok(mais('GGBR4', '20260824', 1)[L] <= 21.9 && mais('GGBR4', '20260824', 3)[H] >= 23.26);
  /* Itaú, dois dojis seguidos */
  for (const x of ['20260903', '20260904']) assert.ok(doji(AJ.ITUB4[ix('ITUB4', x)]), x);
  assert.deepEqual([p('ITUB4', '20260904')[L], p('ITUB4', '20260908')[O], p('ITUB4', '20260909')[L]], [41.39, 42.63, 41.26]); assert.ok(corpo(p('ITUB4', '20260903')) >= 0);
});
