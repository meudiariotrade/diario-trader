'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs');
const ID = 'opcoes-call-put', le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), A = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = A.blocos.flatMap((b) => b.f.map((x) => x.d)).join(' '), TELA = JSON.stringify(A.blocos.map((b) => b.f.map((x) => x.t)));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'fala sem: ' + x)), na = (...t) => t.forEach((x) => assert.ok(TELA.includes(x), 'tela sem: ' + x));
const br = (x, c = 2) => x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), D = Object.keys(M.DIAS.dias.BOVA11), P = (a, d) => M.H[a].find((x) => x[0] === d)[4];
const op = (a, d, c) => M.opcao(a, `2026-12-${d}`, c), spot = (a, d) => M.cadeia(a, `2026-12-${d}`).spot;

test('formato: 30 minutos, blocos no limite, 4 perguntas, fontes e JSON em dia', () => {
  const n = A.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0);
  assert.ok(total / 14.2 >= 1800, total + ' letras'); assert.ok(total >= 25700 && total <= 27500, total + ' letras'); assert.ok(A.blocos.length >= 15 && A.blocos.length <= 17);
  n.forEach((x, i) => assert.ok(x >= 1450 && x <= G.LIMITE, A.blocos[i].t + ': ' + x));
  const q = A.blocos.filter((b) => b.q).map((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((x) => x.c)).size > 1);
  assert.ok(A.fontes.length >= 3); assert.equal(le(`src/studies/videoaulas/${ID}.json`), G.montar(ID));
  assert.ok(!/—/.test(FALA + TELA + JSON.stringify(q)));
  for (const b of A.blocos) for (const f of b.f) { if (f.t.k === 'bar') for (const i of f.t.i) { assert.ok(i[1] >= 0, 'barra negativa'); assert.ok(i[2].length <= 11, i[2]); } if (f.t.k === 'lis') { assert.ok(f.t.i.length <= 6); f.t.i.forEach((x) => assert.ok(x.length <= 52, x)); } }
});
test('BOVA11 e a call e a put 165 de janeiro nos cinco pregões', () => {
  assert.deepEqual([P('BOVA11', '20261218'), P('BOVA11', '20261221'), spot('BOVA11', 28)], [162.3, 165, 164.58]); perto(164.58 - 162.3, 2.28); diz('alta de 2,28 por cota');
  const c = D.map((d) => M.opcao('BOVA11', d, 'BOVAA165')), p = D.map((d) => M.opcao('BOVA11', d, 'BOVAM165')), s = D.map((d) => M.cadeia('BOVA11', d).spot);
  assert.deepEqual(s, [162.3, 165, 163.16, 164.69, 164.58]); assert.deepEqual(c.map((x) => [x.b, x.a]), [[2.6, 2.71], [3.77, 3.78], [2.6, 2.69], [2.65, 2.87], [2.51, 2.95]]); assert.deepEqual(p.map((x) => [x.b, x.a]), [[3.3, 3.62], [2.23, 2.48], [2.74, 3.39], [2.41, 3], [2.1, 2.53]]);
  for (const x of [...c, ...p]) { assert.equal(x.k, 165); diz(br(x.b)); }
  perto(c[0].a * 100, 271); perto(c[4].b * 100, 251); diz('271 reais', '251 reais', 'Vinte a menos'); perto(271 - 251, 20); perto(c[1].a * 100 - c[4].b * 100, 127); diz('127 reais a menos'); perto(165 - 164.58, 0.42); diz('0,42 abaixo');
  perto(c[0].a * 300, 813); diz('813'); perto(c[0].b * 100, 260); diz('260 reais por lote'); perto(c[0].a - c[0].b, 0.11); diz('11 centavos'); perto(100 * 162.3, 16230); diz('16.230 reais'); assert.ok(16230 / 2.71 > 5900 && 16230 / 2.71 < 6000); diz('quase 6.000 calls');
});
test('salto de 26/10 e a put 192 por exercício', () => {
  const x = M.H.BOVA11.find((y) => y[0] === '20261026'); assert.deepEqual([P('BOVA11', '20261023'), x[1], x[4]], [201.69, 169, 172.42]); perto((192 - 172.42) * 100, 1958, 0.01); diz('19,58', '1.958 reais');
});
test('PETR4: exercício que caiu com o provento', () => {
  const s = [21, 22, 23, 28].map((d) => spot('PETR4', d)), c = [21, 22, 28].map((d) => op('PETR4', d, 'PETRA45')), p = [21, 22, 23, 28].map((d) => op('PETR4', d, 'PETRM45'));
  assert.deepEqual([s[0], s[1], s[3]], [41.57, 40.8, 41.63]); assert.deepEqual(c.map((x) => [x.k, x.u]), [[41.98, 1.07], [40.94, 1.13], [40.94, 1.53]]); assert.deepEqual(p.map((x) => x.u), [1.25, 1.14, 0.93, 0.6]); assert.equal(op('PETR4', 28, 'PETRM45').k, 40.94);
  perto(41.98 - 40.94, 1.04); perto(41.57 - 40.8, 0.77); perto(41.98 - 41.57, 0.41); perto(40.94 - 40.8, 0.14); perto(1.04 * 100, 104); diz('caiu 1,04', 'queda de 0,77', '0,41 abaixo', '0,14 abaixo', 'mais de 100 reais num lote', '41,98', '40,94', 'em 41,63'); na('R$ 104');
});
test('compra e venda: calls 164 e 167, pedágio e séries vazias', () => {
  const a = op('BOVA11', 28, 'BOVAA164'), b = op('BOVA11', 28, 'BOVAA167'), w = op('WEGE3', 28, 'WEGEA499'), g = op('GGBR4', 28, 'GGBRA255');
  assert.deepEqual([a.b, a.a, b.b, b.a, b.n], [3.01, 3.48, 1.86, 1.92, 488]); perto(100 * (a.a - a.b), 47); perto((a.a - a.b) / a.a * 100, 13.5, 0.05); perto((b.a - b.b) / b.a * 100, 3.1, 0.05); perto((a.a + a.b) / 2, 3.245); perto(a.a - 3.245, 0.235); diz('47 reais, 13,5 por cento', '3,245', '0,235', '23,50 reais', '1,86 e 1,92', '3,1 por cento');
  assert.ok(13.5 / 3.1 > 4); assert.deepEqual([w.k, w.n, w.b, w.a, w.u], [49.71, 7, 0.18, 2.39, 0.3]); perto(100 * (w.a - w.b), 221); assert.ok((w.a - w.b) / w.a > 0.92); diz('49,71', '221 reais', '239 reais');
  assert.deepEqual([g.k, g.n, g.b, g.a, g.u], [25.53, 22, 0.02, 0.6, 0.57]); diz('25,53', '0,57');
  perto(0.23 * 100, 23); diz('23 reais', '230 reais');
});
test('medição: ida e volta por distância e negócios, e último fora das ofertas', () => {
  const g = {}; let tot = 0, dois = 0, fora = 0;
  for (const a of M.ATIVOS) for (const d of D) { const c = M.cadeia(a, d); for (const x of c.series) { const q = Math.abs(x.k / c.spot - 1), k = (q <= 0.03 ? 'perto' : q <= 0.07 ? 'medio' : 'longe') + (x.n >= 100 ? '+' : '-'); tot++; if (x.b && x.a && x.a >= x.b) { dois++; (g[k] ||= []).push((x.a - x.b) / x.a * 100); if (x.u < x.b - 1e-9 || x.u > x.a + 1e-9) fora++; } } }
  assert.deepEqual([tot, dois, fora, tot - dois], [4594, 2471, 47, 2123]); diz('De 4.594 cotações do arquivo, só 2.471', 'em 47 de 2.471');
  for (const [k, m] of [['perto+', 23], ['medio+', 20], ['longe+', 26.3], ['perto-', 50], ['medio-', 57.7], ['longe-', 57.1]]) perto(M.mediana(g[k]), m, 0.05);
  assert.deepEqual(['perto+', 'medio+', 'longe+'].map((k) => g[k].length), [434, 270, 135]); diz('23 por cento', '20.', '26,3', '50 por cento', '57,7', '57,1', '434, 270 e 135');
});
test('medição: séries quase paradas e concentração nas dez maiores', () => {
  let s = 0, m = 0, t = 0, n = 0; const por = {};
  for (const a of M.ATIVOS) { let x = 0, y = 0; for (const d of D) { const r = M.DIAS.resumo[a][d]; x += r.series; y += r.menos5; t += r.top10; n += r.neg; } s += x; m += y; por[a] = y / x * 100; }
  assert.deepEqual([s, m], [11330, 5469]); perto(t / n * 100, 42, 0.5); assert.ok(300 / s < 0.03); diz('11.330', '5.469', '42 por cento', 'menos de 3 linhas em cada 100');
  for (const [a, v] of [['BOVA11', 39.6], ['ITUB4', 46.4], ['PETR4', 48.8], ['VALE3', 53], ['WEGE3', 58.8], ['GGBR4', 65.7]]) { perto(por[a], v, 0.05); diz(br(v, v % 1 ? 1 : 0)); }
  const r = M.DIAS.resumo.BOVA11['2026-12-28']; assert.deepEqual([r.series, r.menos5, r.top10, r.neg], [611, 232, 38508, 104633]); diz('611', '232', '38.508', '104.633');
});
test('casos calculados: Vale que pagou e Gerdau que subiu e a call perdeu', () => {
  for (const [a, de, ate, s0, s1, premio, valor] of [['VALE3', '20260102', '20260123', 72.38, 85.02, 2.21, 12.64], ['GGBR4', '20260310', '20260331', 18.85, 19, 0.56, 0.15]]) {
    const e = M.entradas(15, [a]).find((x) => x.d === de); assert.equal(e.fim, ate); assert.deepEqual([P(a, de), P(a, ate)], [s0, s1]); const p = M.bs(s0, s0, 15, e.v, 'C').p; perto(p, premio); perto(s1 - s0, valor); diz(br(s0), br(s1), br(premio), br(valor));
  }
  assert.ok(12.64 / 2.21 > 5.5 && 12.64 / 2.21 < 6); diz('quase 6 vezes'); perto((0.564 - 0.15) / 0.564 * 100, 73, 0.6); diz('73 por cento', '19,41', '41 centavos', '74,59'); perto(18.85 + 0.56, 19.41); perto(72.38 + 2.21, 74.59);
});
test('plano em reais', () => {
  const c = (n) => op('BOVA11', 28, n); assert.equal(c('BOVAA165').a, 2.95); assert.equal(c('BOVAA167').a, 1.92); perto(20000 * 0.01, 200); perto(167 + 1.92, 168.92); perto(168.92 - 164.58, 4.34); perto(4.34 / 164.58 * 100, 2.6, 0.05); diz('200 reais', '295 reais', '192 reais', '168,92', '4,34', '2,6 por cento'); perto(1000 * 41, 41000); diz('41 mil reais');
});
