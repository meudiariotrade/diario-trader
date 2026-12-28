'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const ID = 'candles-anatomia', J = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8')), ROTEIRO = require('../cursos/videoaulas/' + ID + '.cjs');
const FALA = J.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' '), TELA = JSON.stringify(ROTEIRO.blocos);
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a fala não diz: ' + x)), mostra = (...t) => t.forEach((x) => assert.ok(TELA.includes(x), 'a tela não mostra: ' + x));
const { AJ, B3, O, H, L, C, V: VOL, med, amp, corpo, ampMed, volMed, queda, subida } = R;
const r = (v, n = 1) => Math.round(v * 10 ** n + 1e-7) / 10 ** n, igual = (v, x, n = 2) => assert.equal(r(v, n), x), pct = (a, b) => r((100 * a) / b);
const ix = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; };
const p = (k, d) => B3[k][ix(k, d)], mais = (k, d, n) => B3[k][ix(k, d) + n], dia = (k, d, ...v) => assert.deepEqual(p(k, d).slice(1, 1 + v.length), v, k + ' ' + d);
const TODOS = Object.entries(AJ).flatMap(([k, v]) => v.slice(20).map((_, j) => ({ k, v, i: j + 20, x: v[j + 20] })));
const verde = (x) => x[C] > x[O] + 1e-9, verm = (x) => x[C] < x[O] - 1e-9;
/** h pregões depois: casos, % que fechou acima e variação média em %. */
const depois = (l, h) => { const s = l.filter((o) => o.i + h < o.v.length), q = s.map((o) => o.v[o.i + h][C] / o.v[o.i][C] - 1); return [s.length, pct(q.filter((a) => a > 1e-9).length, s.length), r(100 * med(q), 2)]; };

test('30 minutos, 16 blocos, 4 perguntas, fontes, JSON em dia e sem travessão', () => {
  assert.equal(J.blocos.length, 16); const n = J.blocos.map((b) => V.texto(b).length), tot = n.reduce((a, b) => a + b, 0);
  assert.ok(Math.max(...n) <= G.LIMITE, Math.max(...n)); assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(tot <= 27500);
  const q = J.blocos.filter((b) => b.q).map((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((x) => x.c)).size >= 2); assert.ok(J.fontes.length >= 4);
  assert.equal(fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8'), G.montar(ID));
  assert.ok(!(FALA + TELA + JSON.stringify(q)).includes('—'));
  for (const b of ROTEIRO.blocos) for (const [d, t] of b.f) { assert.ok(d.length >= 90 && d.length <= 330, d.length + ' ' + d); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((x) => x.length <= 52), t.i.join('|')); if (t.k === 'bar') for (const x of t.i) assert.ok(x[1] >= 0 && x[2].length <= 11, x.join(' ')); }
});

const tip = (o) => med(o.v.slice(o.i - 20, o.i).map(corpo));
const elefante = (o) => corpo(o.x) >= 0.7 * amp(o.x) - 1e-9 && corpo(o.x) >= 2 * tip(o) - 1e-9;
const EG = TODOS.filter((o) => elefante(o) && verde(o.x)), ER = TODOS.filter((o) => elefante(o) && verm(o.x));
const de = (k, d) => ({ k, v: AJ[k], i: ix(k, d), x: AJ[k][ix(k, d)] });

test('o candle do Itaú de 04 e 05/12/2025', () => {
  dia('ITUB4', '20251204', 42.36, 43.26, 42.35, 43.26); dia('ITUB4', '20251205', 43.31, 43.4, 41.15, 41.26); assert.equal(p('ITUB4', '20251219')[C], 39.53);
  diz('42,36', '43,26', '43,31', '41,26', '39,53', '90 centavos', '91 centavos', '99 por cento', '42,66', '2,05', '2,25', '91 por cento', '5 por cento da mínima');
  igual(43.26 - 42.36, 0.9); igual(43.26 - 42.35, 0.91); igual(90 / 91 * 100, 99, 0); igual(43.26 - 0.6, 42.66); igual(43.31 - 41.26, 2.05); igual(43.4 - 41.15, 2.25); igual(2.05 / 2.25 * 100, 91, 0); igual((41.26 - 41.15) / 2.25 * 100, 5, 0);
  const a = de('ITUB4', '20251204'), b = de('ITUB4', '20251205'); assert.ok(elefante(a) && elefante(b));
  igual(amp(a.x) / ampMed(a.v, a.i), 1.45); igual(corpo(a.x) / tip(a), 3, 0); igual(amp(b.x) / ampMed(b.v, b.i), 3.6, 1); igual(corpo(b.x) / tip(b), 6.6, 1);
  igual(a.x[VOL] / volMed(a.v, a.i), 0.9, 1); igual(b.x[VOL] / volMed(b.v, b.i), 1.6, 1); diz('quase uma vez e meia', '3 vezes o corpo', '3 vezes e meia', 'mais de 6 vezes', 'quase 60 por cento acima');
});

test('cor contra variação, WIN e cortes de corpo', () => {
  dia('BOVA11', '20261026', 169); assert.equal(p('BOVA11', '20261026')[C], 172.42); assert.equal(p('BOVA11', '20261023')[C], 201.69); assert.ok(1 - 172.42 / 201.69 > 0.14); diz('172,42', '201,69', 'mais de 14 por cento');
  igual(500 / 800 * 100, 63, 0); igual((130500 - 129800) / 800 * 100, 88, 0); diz('63 por cento', 'a posição é 88'); diz('pelo menos 60 por cento', 'no máximo 30', 'no máximo 10');
});

test('quantos elefantes, o dia seguinte e a conta dos 82%', () => {
  assert.deepEqual([TODOS.length, EG.length, ER.length], [4332, 228, 204]); diz('228 elefantes verdes', '204 vermelhos', '4.332 candles');
  const seg = (l) => { const s = l.filter((o) => o.i + 1 < o.v.length && (verde(o.x) || verm(o.x))), n = o => o.v[o.i + 1]; return [s.length, pct(s.filter((o) => (verde(o.x) ? verde(n(o)) : verm(n(o)))).length, s.length), pct(s.filter((o) => (verde(o.x) ? n(o)[H] > o.x[H] : n(o)[L] < o.x[L])).length, s.length)]; };
  const e = seg([...EG, ...ER]), t = seg(TODOS), c = seg(TODOS.filter((o) => corpo(o.x) >= 0.7 * amp(o.x)));
  assert.deepEqual([e[1], t[1], e[2], t[2], c[2]], [53, 51.3, 71.1, 63, 71.2]); diz('53 por cento', 'Num candle qualquer, 51', '71 por cento', 'contra 63', 'Também deu 71', '82 por cento');
  assert.deepEqual([depois(EG, 5)[1], depois(ER, 5)[1], depois(TODOS, 5)[1]], [52.6, 47.5, 52.3]); diz('52,6 por cento', 'em 52,3', 'Após o vermelho, 47,5');
});

test('ignição contra exaustão, verde e vermelho', () => {
  const ig = EG.filter((o) => !subida(o.v, o.i)), ex = EG.filter((o) => subida(o.v, o.i));
  assert.deepEqual(depois(ig, 5), [122, 47.5, -0.3]); assert.deepEqual(depois(ex, 5), [106, 58.5, 0.8]); diz('47,5 por cento das vezes, em 122 casos', '58,5 por cento, em 106 casos', 'menos 0,3 por cento', 'mais 0,8');
  const iv = depois(ER.filter((o) => !queda(o.v, o.i)), 5), ev = depois(ER.filter((o) => queda(o.v, o.i)), 5); assert.deepEqual([iv[0], iv[1], ev[0], ev[1]], [98, 43.9, 106, 50.9]); diz('44 por cento', 'em 51');
  assert.ok(!subida(AJ.WEGE3, ix('WEGE3', '20240708')) && !queda(AJ.WEGE3, ix('WEGE3', '20240708')) && !subida(AJ.GGBR4, ix('GGBR4', '20240301')));
  assert.ok(subida(AJ.PETR4, ix('PETR4', '20260121')) && subida(AJ.WEGE3, ix('WEGE3', '20250424')));
  for (const [k, d] of [['WEGE3', '20240708'], ['GGBR4', '20240301'], ['PETR4', '20260121'], ['WEGE3', '20250424'], ['PETR4', '20261016']]) assert.ok(elefante(de(k, d)), k + d);
  igual(corpo(de('WEGE3', '20240708').x) / tip(de('WEGE3', '20240708')), 7, 0); assert.equal(mais('WEGE3', '20240708', 9)[C] > 47, true); assert.equal(mais('GGBR4', '20240301', 10)[C] < 21, true);
  assert.equal(mais('PETR4', '20260121', 5)[C], 37.34); assert.equal(mais('WEGE3', '20250424', 4)[C], 44.64); diz('fechou a 33,43', '37,34', '48,59', '44,64', '22,43');
});

test('a regra dos 2/3', () => {
  const s = EG.filter((o) => o.i + 11 < o.v.length).map((o) => ({ ...o, d: (o.x[C] - o.v[o.i + 1][C]) / (o.x[C] - o.x[O]) }));
  const nova = (l) => pct(l.filter((o) => o.v.slice(o.i + 2, o.i + 12).some((y) => y[H] > o.x[H])).length, l.length), dp = (l) => depois(l.map((o) => ({ ...o, i: o.i + 1 })), 5);
  const seg = s.filter((o) => o.d < 2 / 3), ap = s.filter((o) => o.d >= 2 / 3), a1 = s.filter((o) => o.d > 0 && o.d < 1 / 3), a2 = s.filter((o) => o.d >= 1 / 3 && o.d < 2 / 3);
  assert.deepEqual([seg.length, ap.length, nova(seg), nova(ap), dp(seg)[1], dp(ap)[1], nova(a1), nova(a2)], [205, 23, 93.7, 47.8, 57.1, 34.8, 91.7, 89.7]);
  diz('94 por cento dos casos', 'em 48 por cento', 'em 57 por cento', 'em 35', '23 casos', '92 por cento', 'em 90'); mostra('Segurou: 205 casos');
  dia('PETR4', '20261016', 57.66, 59.68, 57.53, 59.68); assert.equal(p('PETR4', '20261019')[C], 58); igual((59.68 - 58) / (59.68 - 57.66) * 100, 83, 0); igual(p('PETR4', '20261023')[H] - 59.68, 0.11); assert.equal(p('PETR4', '20261030')[C], 52.71); diz('83 por cento', '11 centavos', '52,71');
});

test('corpo pequeno e barra estreita', () => {
  const peq = (o) => corpo(o.x) <= 0.3 * amp(o.x) + 1e-9, q = TODOS.filter((o) => queda(o.v, o.i)), s = TODOS.filter((o) => subida(o.v, o.i));
  assert.deepEqual(depois(q.filter(peq), 5).slice(0, 2), [562, 50]); assert.equal(depois(q, 5)[1], 50.5); assert.equal(depois(q.filter((o) => corpo(o.x) >= 0.7 * amp(o.x)), 5)[1], 49.4);
  assert.deepEqual(depois(s.filter(peq), 5).slice(0, 2), [677, 56.4]); assert.equal(depois(s, 5)[1], 54.4); diz('50 por cento das vezes', 'em 562 casos', '50,5', '49,4', '56 por cento das vezes, em 677 casos', 'em subida, 54');
  dia('ITUB4', '20241125', 34.09, 34.21, 33.97, 34.1); assert.equal(p('ITUB4', '20241126')[H], 35.16); assert.ok(p('ITUB4', '20241127')[L] < 33.97); assert.equal(p('ITUB4', '20241202')[C], 32.12); diz('34,09', '34,10', '35,16', '32,12');
  const est = TODOS.filter((o) => amp(o.x) <= 0.6 * ampMed(o.v, o.i)), lar = TODOS.filter((o) => amp(o.x) >= 1.5 * ampMed(o.v, o.i));
  const um = (l) => r(med(l.filter((o) => o.i + 1 < o.v.length).map((o) => amp(o.v[o.i + 1]) / ampMed(o.v, o.i))), 2), big = (l) => { const c = l.filter((o) => o.i + 5 < o.v.length); return pct(c.filter((o) => o.v.slice(o.i + 1, o.i + 6).some((y) => amp(y) >= 2 * ampMed(o.v, o.i))).length, c.length); };
  assert.deepEqual([um(est), um(TODOS), um(lar), big(est), big(TODOS), big(lar)], [0.91, 1.02, 1.27, 10.5, 17.1, 28.1]); diz('0,91', '1,27', '1,02', '10,5 por cento', 'em 28', 'em 17');
  const v = ix('VALE3', '20261023'); assert.ok(amp(B3.VALE3[v]) <= 0.6 * ampMed(B3.VALE3, v)); dia('VALE3', '20261023', 61.65, 62.26, 61.5); assert.ok(amp(B3.VALE3[v + 1]) > 3.8 && amp(B3.VALE3[v + 1]) < 4);
  const w = ix('PETR4', '20250506'); assert.ok(queda(B3.PETR4, w) && amp(B3.PETR4[w]) <= 0.6 * ampMed(B3.PETR4, w)); assert.ok(B3.PETR4.slice(w + 1, w + 6).every((y) => amp(y) < 2 * ampMed(B3.PETR4, w))); assert.equal(B3.PETR4[w][C], 30.15); assert.equal(p('PETR4', '20250513')[C], 32.13); diz('30,15', '32,13');
});

test('caudas de dois terços e a cor da cauda', () => {
  const fundo = TODOS.filter((o) => Math.min(o.x[O], o.x[C]) - o.x[L] >= 2 / 3 * amp(o.x) && queda(o.v, o.i)), topo = TODOS.filter((o) => o.x[H] - Math.max(o.x[O], o.x[C]) >= 2 / 3 * amp(o.x) && subida(o.v, o.i));
  assert.deepEqual([...depois(fundo, 5).slice(0, 2), ...depois(topo, 5).slice(0, 2)], [86, 48.8, 99, 60.6]); diz('em 49 por cento, com 86 casos', '61 por cento ficaram mais altos, com 99 casos');
  assert.deepEqual([fundo, fundo, topo, topo].map((l, j) => depois(l.filter((o) => (j === 0 || j === 3 ? verde : verm)(o.x)), 5).slice(0, 2)), [[31, 45.2], [49, 51], [48, 58.3], [43, 60.5]]); diz('a verde deu 45 por cento e a vermelha, 51', 'vermelha 58 e verde 60');
  dia('VALE3', '20241002', 64.42, 65.35, 63.97, 64.17); igual((65.35 - 64.42) / (65.35 - 63.97) * 100, 67, 0); assert.ok(p('VALE3', '20241009')[C] < 62);
  dia('ITUB4', '20260923', 42.7, 43.72, 42.35, 42.37); igual((43.72 - 42.7) / (43.72 - 42.35) * 100, 74, 0); assert.equal(mais('ITUB4', '20260923', 10)[C], 49.11);
  dia('BOVA11', '20240806', 122.18, 123.49, 117.94, 122.74); igual((122.18 - 117.94) / (123.49 - 117.94) * 100, 76, 0); diz('93 centavos', '1,38', '67 por cento', 'No Itaú, 74', '76 por cento', '49,11');
});

test('compra acima da máxima e as contas em reais', () => {
  const gat = (l, mult) => { const o = { tot: 0, fora: 0, alvo: 0, stop: 0, prazo: 0, q: [] }; for (const { v, i } of l) { if (i + 11 >= v.length) continue; o.tot++; if (v[i + 1][H] <= v[i][H]) { o.fora++; continue; } const e = Math.max(v[i][H] + 0.01, v[i + 1][O]), st = v[i][L] - 0.01, al = e + mult * (e - st); let sai = null; for (let j = i + 1; j <= i + 10; j++) { if (v[j][L] <= st) { sai = j === i + 1 ? st : Math.min(v[j][O], st); o.stop++; break; } if (v[j][H] >= al) { sai = j > i + 1 ? Math.max(al, v[j][O]) : al; o.alvo++; break; } } if (sai === null) o.prazo++; o.q.push((sai ?? v[i + 10][C]) / e - 1); } return [o.tot, o.tot - o.fora, o.alvo, o.stop, o.prazo, r(100 * med(o.q), 2)]; };
  assert.deepEqual(gat(EG, 1), [228, 171, 73, 76, 22, 0.02]); assert.deepEqual(gat(EG, 2), [228, 171, 37, 84, 50, 0.32]); assert.equal(gat(TODOS, 2)[5], 0.04);
  diz('171 foram acionados', '73 chegaram no alvo, 76 no stop e 22', '0,02 por cento', 'só 37 chegaram, 84', '0,32 por cento', 'foi de 0,04', '57 elefantes');
  dia('WEGE3', '20240708', 42.19, 44.47, 42.18, 44.47); igual(44.48 - 42.17, 2.31); assert.equal(Math.floor(300 / 2.31), 129); igual(44.48 + 2.31, 46.79); assert.ok(p('WEGE3', '20240716')[H] >= 46.79 && B3.WEGE3.slice(ix('WEGE3', '20240709'), ix('WEGE3', '20240716') + 1).every((x) => x[L] > 42.17)); igual(129 * 44.48, 5737.92); diz('44,48', '42,17', '2,31', '129 ações', '46,79', '5.738');
  dia('GGBR4', '20240301', 21.58, 22.43, 21.58); assert.ok(p('GGBR4', '20240304')[H] > 22.43 && p('GGBR4', '20240304')[L] > 21.57); assert.equal(p('GGBR4', '20240305')[L], 21.53); igual(22.44 - 21.57, 0.87); assert.equal(Math.floor(300 / 0.87), 344); diz('22,44', '21,57', '21,53', '87 centavos', '344 ações');
  igual(710 * 0.2, 142); assert.equal(Math.floor(300 / 142), 2); diz('142 reais', 'são 2 contratos'); assert.equal(400 / 1.6, 250);
});
