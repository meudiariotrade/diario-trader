'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs');
const ID = 'opcoes-payoff', le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), A = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = A.blocos.flatMap((b) => b.f.map((x) => x.d)).join(' '), TELA = JSON.stringify(A.blocos.map((b) => b.f.map((x) => x.t)));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'fala sem: ' + x)), na = (...t) => t.forEach((x) => assert.ok(TELA.includes(x), 'tela sem: ' + x));
const br = (x, c = 2) => x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), P = (a, d) => M.H[a].find((x) => x[0] === d)[4];
const op = (a, d, c) => M.opcao(a, `2026-12-${d}`, c), spot = (a, d) => M.cadeia(a, `2026-12-${d}`).spot;
const call = (S, K) => Math.max(0, S - K), put = (S, K) => Math.max(0, K - S);
const E = M.entradas(15), teste = (tp, mult = 1) => E.map((e) => { const p = M.bs(100, 100, 15, e.v * mult, tp).p, v = tp === 'C' ? call(e.F, 100) : put(e.F, 100); return { p: p * 100, v, r: (v - p) * 100, e }; });
const t = (x) => M.media(x) / M.desvio(x) * Math.sqrt(x.length);

test('formato: 30 minutos, blocos no limite, 4 perguntas, fontes e JSON em dia', () => {
  const n = A.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0);
  assert.ok(total / 14.2 >= 1800, total + ' letras'); assert.ok(total >= 25700 && total <= 27500, total + ' letras'); assert.ok(A.blocos.length >= 15 && A.blocos.length <= 17);
  n.forEach((x, i) => assert.ok(x >= 1450 && x <= G.LIMITE, A.blocos[i].t + ': ' + x));
  const q = A.blocos.filter((b) => b.q).map((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((x) => x.c)).size > 1);
  assert.ok(A.fontes.length >= 4); assert.equal(le(`src/studies/videoaulas/${ID}.json`), G.montar(ID));
  assert.ok(!/—/.test(FALA + TELA + JSON.stringify(q)));
  for (const b of A.blocos) for (const f of b.f) { if (f.t.k === 'bar') for (const i of f.t.i) { assert.ok(i[1] >= 0, 'barra negativa'); assert.ok(i[2].length <= 11, i[2]); } if (f.t.k === 'lis') { assert.ok(f.t.i.length <= 6); f.t.i.forEach((x) => assert.ok(x.length <= 52, x)); } }
});
test('contas das perguntas e dos exemplos de cabeça', () => {
  perto(call(170, 165), 5); perto(put(160, 165), 5); perto(put(37, 40) - 1, 2); perto(call(54, 50) - 1.2, 2.8); perto(0.6 - 40, -39.4); perto(39.4 * 100, 3940); perto(call(82, 80) - 2.5, -0.5);
  diz('200 reais num lote'); perto(58.11 * 100, 5811); perto(5811 * 10, 58110); diz('5.811 reais', '58 mil');
  perto(Math.max(2 + 0.2 * 100 - 10, 2 + 0.1 * 100), 12); diz('12 dólares por ação', '1.200 por contrato'); perto(1200 / 200, 6);
});
test('séries reais de dezembro até o vencimento do dia 23', () => {
  const b = spot('BOVA11', 23), h = (c) => [18, 21, 22].map((d) => op('BOVA11', d, c).b), c163 = op('BOVA11', 21, 'BOVAL163W4'), c165 = op('BOVA11', 21, 'BOVAL165W4'), p165 = op('BOVA11', 21, 'BOVAX165W4');
  assert.deepEqual([P('BOVA11', '20261221'), b], [165, 164.69]); assert.deepEqual([c163.k, c163.a, c163.b, c165.k, c165.a, c165.b, p165.k, p165.a, p165.b], [163, 2.65, 2.48, 165, 1.2, 1, 165, 0.85, 0.5]);
  perto(call(b, 163), 1.69); perto(c163.a - 1.69, 0.96); perto(163 + 2.65, 165.65); perto(165.65 - 165, 0.65); perto(165 - b, 0.31); diz('2,65', '1,69', '0,96', '96 reais', '165,65', '0,65', 'Caiu 0,31');
  perto(c163.b - 1.69, 0.79); diz('guardou 0,79'); perto(165 - p165.a, 164.15); perto(put(b, 165), 0.31); perto(p165.a - 0.31, 0.54); perto(p165.b - 0.31, 0.19); perto(165 * 100, 16500); diz('164,15', 'perdeu 0,54', 'ficou com 0,19', '16.500 reais');
  assert.deepEqual(h('BOVAL165W4'), [0.4, 1, 0.25]); assert.deepEqual(h('BOVAL163W4'), [0.77, 2.48, 0.63]); assert.equal(op('BOVA11', 18, 'BOVAL165W4').a, 0.5); assert.equal(call(b, 165), 0); diz('0,77 no dia 18', '2,48 no dia 21', '0,63 no dia 22');
  assert.ok(2.48 / 0.77 > 3); perto(1 - 0.63 / 2.48, 0.75); perto((c165.a - c165.b) * 100, 20);
  const pc = op('PETR4', 21, 'PETRL424W4'), pp = op('PETR4', 21, 'PETRX424W4'), k = op('PETR4', 22, 'PETRL424W4').k, s = spot('PETR4', 23);
  assert.deepEqual([spot('PETR4', 21), pc.k, pc.a, k, pp.k, pp.a, s], [41.57, 41.2, 0.66, 40.16, 41.2, 0.3, 41.04]); perto(41.2 - 40.16, 1.04); perto(call(s, k), 0.88); perto(0.88 - 0.66, 0.22); assert.equal(put(s, k), 0); assert.equal(call(s, 41.2), 0); diz('41,20', '40,16', '41,04', 'rendeu 0,22');
  const vc = op('VALE3', 21, 'VALEL547W4'); assert.deepEqual([vc.k, vc.a, spot('VALE3', 23)], [54.7, 1.16, 55.1]); perto(call(55.1, 54.7), 0.4); perto((vc.a - 0.4) * 100, 76); assert.equal(put(55.1, 54.7), 0); diz('54,70', '1,16', '76 reais');
});
test('casos calculados nos gráficos', () => {
  for (const [a, de, ate, tp, s0, s1, premio, valor] of [['WEGE3', '20250529', '20250620', 'C', 44.02, 41.64, 2.31, 0], ['PETR4', '20260922', '20261014', 'C', 48.35, 58.11, 1.91, 9.76], ['ITUB4', '20261105', '20261127', 'P', 39.97, 42.73, 2.04, 0], ['PETR4', '20261014', '20261105', 'P', 58.11, 45.95, 1.97, 12.16]]) {
    const e = E.find((x) => x.a === a && x.d === de); assert.equal(e.fim, ate); assert.deepEqual([P(a, de), P(a, ate)], [s0, s1]); perto(M.bs(s0, s0, 15, e.v, tp).p, premio); perto(tp === 'C' ? call(s1, s0) : put(s1, s0), valor); diz(br(s0), br(s1), br(premio)); if (valor) diz(br(valor));
  }
  perto(9.76 - 1.91, 7.85); perto(12.16 - 1.97, 10.19); assert.ok(785 / 191 > 4); assert.ok(1019 / 197 > 5); diz('7,85', '785 reais', '10,19', '1.019 reais');
});
test('288 janelas: os quatro lados', () => {
  assert.equal(E.length, 288); const c = teste('C'), p = teste('P');
  for (const [x, premio, g, pe, mg, mp, piorC, piorV] of [[c, 280, 100, 188, 450, 238, 525, 1624], [p, 204, 96, 192, 422, 182, 511, 1754]]) {
    const r = x.map((y) => y.r), win = r.filter((v) => v > 0), loss = r.filter((v) => v <= 0);
    perto(M.media(x.map((y) => y.p)), premio, 0.5); assert.deepEqual([win.length, loss.length], [g, pe]); perto(M.media(win), mg, 0.5); perto(-M.media(loss), mp, 0.5); perto(-Math.min(...r), piorC, 0.5); perto(Math.max(...r), piorV, 140);
    diz(String(premio), String(g), String(pe), String(mg), String(mp), br(piorC, 0), br(piorV, 0));
  }
  assert.equal(c.reduce((a, b) => (b.r < a.r ? b : a)).e.a, 'WEGE3'); assert.equal(c.reduce((a, b) => (b.r > a.r ? b : a)).e.a, 'PETR4'); assert.equal(p.reduce((a, b) => (b.r < a.r ? b : a)).e.a, 'ITUB4'); assert.equal(p.reduce((a, b) => (b.r > a.r ? b : a)).e.a, 'PETR4');
  assert.ok(1624 / 525 > 3); assert.ok(1754 / 182 > 9.5); assert.deepEqual([c.filter((x) => !x.v).length, p.filter((x) => !x.v).length], [130, 158]); diz('130 das 288', '158 das 288');
});
test('média, t e prêmio 15% mais caro', () => {
  const c = teste('C').map((x) => x.r), p = teste('P').map((x) => x.r), c2 = teste('C', 1.15).map((x) => x.r), p2 = teste('P', 1.15).map((x) => x.r);
  perto(M.media(c), 1, 0.5); perto(M.media(p), 19, 0.5); perto(t(c), 0.05); perto(t(p), 0.91); perto(M.media(c2), -35, 0.5); perto(M.media(p2), -16, 0.5); perto(t(c2), -1.46); perto(t(p2), -0.76);
  diz('média de 1 real', '19 reais positivos', '0,05', '0,91', '35 reais negativos', '16 negativos', '1,46', '0,76');
});
test('empate alcançado no caminho e no fim', () => {
  for (const [tp, caminho, fim] of [['C', 191, 100], ['P', 191, 96]]) { let a = 0, b = 0; for (const e of E) { const p = M.bs(100, 100, 15, e.v, tp).p; a += tp === 'C' ? Math.max(...e.dias.map((d) => d.x)) >= 100 + p : Math.min(...e.dias.map((d) => d.n)) <= 100 - p; b += tp === 'C' ? e.F > 100 + p : e.F < 100 - p; } assert.deepEqual([a, b], [caminho, fim]); diz(String(caminho), String(fim)); }
});
test('três carteiras de 10 mil (comparação de Bodie)', () => {
  const carteiras = (mult) => { const A_ = [], B = [], C = []; for (const e of E) { const p = M.bs(100, 100, 15, e.v * mult, 'C').p, v = call(e.F, 100); A_.push(100 * (e.F - 100)); B.push((10000 / p) * v - 10000); C.push(100 * v - 100 * p + (10000 - 100 * p) * (Math.exp((M.R * 15) / 252) - 1)); } return [A_, B, C]; };
  const [a, b, c] = carteiras(1); for (const [x, med] of [[a, 84], [b, -6622], [c, -87]]) perto(M.mediana(x), med, 0.6);
  assert.equal(b.filter((x) => x <= -9999.9).length, 130); perto(130 / 288, 0.45); perto(M.media(b), 1053, 0.6); perto(M.media(a), 58, 0.6); perto(M.media(c), 75, 0.6); perto(M.media(carteiras(1.15)[2]), 39, 0.6);
  perto(Math.min(...a), -2093, 0.6); perto(Math.min(...c), -452, 0.6); perto(Math.max(...c), 1698, 0.6); perto(Math.max(...a), 2019, 0.6); perto(Math.max(...b), 56001, 1); perto(10000 / 280, 35, 1);
  diz('ganhou 84 reais', '6.622', 'perdeu 87', '1.053', '2.093', '452', '1.698', '2.019', '75 reais', 'cai para 39', '66 mil', '35 vezes');
});
test('plano em reais', () => {
  assert.equal(op('BOVA11', 28, 'BOVAA167').a, 1.92); assert.equal(spot('BOVA11', 28), 164.58); perto(167 + 1.92, 168.92); perto((168.92 / 164.58 - 1) * 100, 2.6, 0.05); perto((call(175, 167) - 1.92) * 100, 608); assert.equal(call(160, 167) + call(164.58, 167), 0); diz('168,92', '2,6 por cento', '608 reais', '192');
});
