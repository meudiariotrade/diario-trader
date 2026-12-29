'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'opcoes-eua', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, BASE = JSON.parse(le(`cursos/videoaulas/dados/${ID}-base.json`)).mensal;
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), falas = aula.blocos.flatMap((b) => b.f.map((f) => f.d)), fala = falas.join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d), r2 = (x) => Math.round(x * 100) / 100;
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;

test('30 minutos, 4 perguntas, limite por bloco, crédito, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25900 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  for (const x of ['Robert J. Shiller', 'Yale University: Open Yale Courses', 'https://oyc.yale.edu/economics/econ-252-11/lecture-17', 'CC BY-NC-SA 3.0']) assert.ok(aula.fontes[0].includes(x), x);
  diz('Robert Shiller', 'Yale', 'aula 17', 'confira antes de operar');
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t); }
});

test('BOVA11 em outubro e novembro de 2026: cotas sozinhas contra cotas com put', () => {
  perto(P('BOVA11', '20261021')[4], 203.5); perto(P('BOVA11', '20261026')[1], 169); perto(P('BOVA11', '20261023')[4], 201.69); perto(P('BOVA11', '20261123')[4], 162.35);
  const so = (203.5 - 162.35) * 100, put = (200 - 162.35 - 6) * 100; perto(so, 4115); perto(so - put, 950); perto(6 * 100, 600);
  diz('203,50', '169', '201,69', '162,35', '4.115', '950 reais', '600 reais');
});

test('cotação de 2002: custo, empate, intrínseco, tempo, paridade e a trava 20 e 25', () => {
  const S = 21.85, op = [['c', 20, 2.55], ['p', 20, 0.85], ['c', 25, 0.45], ['p', 25, 3.6]].map(([t, k, p]) => { const i = Math.max(0, t === 'c' ? S - k : k - S); return [r2(p * 100), r2(t === 'c' ? k + p : k - p), r2(i), r2(p - i)]; });
  assert.deepEqual(op, [[255, 22.55, 1.85, 0.7], [85, 19.15, 0, 0.85], [45, 25.45, 0, 0.45], [360, 21.4, 3.15, 0.45]]);
  perto(25 + 0.45 - 3.6, 21.85); perto(20 + 2.55 - 0.85, 21.7); perto(2.55 - 0.45, 2.1); perto((1 - 19.15 / S) * 100, 12, 0.5); perto((25.45 / S - 1) * 100, 16, 0.5); perto(1.85 * 100 - 255, -70);
  assert.equal(Math.round((2.1 / 5) * 100), 42); perto((2.55 - 2.45) * 100, 10);
  diz('21,85', '2,55', '0,85', '0,45', '3,60', '255 dólares', '1,85', '0,70', '22,55', '70 dólares', '85 dólares', '19,15', '12 por cento', '25,45', '16 por cento', '360 dólares', '3,15', '21,40', '255, 85, 45 e 360', '21,70', '15 centavos', '2,10', '42 por cento');
});

test('árvore de um passo: cópia da call, put pela mesma árvore e pela paridade', () => {
  const S = 50, u = 1.2, d = 0.8, K = 52, j = 1.02, Cu = Math.max(0, S * u - K), Cd = Math.max(0, S * d - K), H = (Cu - Cd) / ((u - d) * S), emprestimo = (100 * H * S * d - 100 * Cd) / j, custo = 100 * H * S - emprestimo;
  perto(H, 0.4, 1e-9); perto(100 * H * S, 2000); perto(100 * H * S * d, 1600); perto(100 * H * S * u - 1600, 100 * Cu); perto(emprestimo, 1568.63); perto(custo, 431.37); perto(custo / 100, 4.31);
  const Pu = Math.max(0, K - S * u), Pd = Math.max(0, K - S * d), Hp = (Pu - Pd) / ((u - d) * S), put = Hp * S + (Pu - Hp * S * u) / j; perto(put, 5.29); perto(r2(custo / 100) - 50 + 52 / j, 5.29); perto(52 / j, 50.98);
  diz('8 dividido por 20, ou 0,4', '40 ações', '2 mil dólares', '1.600', '1.568,63', '431,37', '2.400', '800', '4,31', '50,98', '5,29');
});

test('gráficos da B3: mês parado, Itaú, WEG, Gerdau e as opções de exemplo', () => {
  perto(P('BOVA11', '20240312')[4], 123.81); perto(P('BOVA11', '20240411')[4], 123.72); perto(P('BOVA11', '20240409')[2], 126.21); assert.ok(123.72 > 120 && 123.72 < 126 && 126.21 > 126); assert.equal(12 * 200, 2400); perto((2400 / 12381) * 100, 20, 1);
  perto(P('ITUB4', '20260930')[4], 44.28); perto(P('ITUB4', '20261006')[2], 50.85); perto(P('ITUB4', '20261006')[4], 50.45); perto(P('ITUB4', '20261030')[4], 38.69); perto((50.45 - 46) * 100, 445);
  perto(P('WEGE3', '20240703')[4], 42.11); perto(P('WEGE3', '20240801')[4], 52.84); perto(P('WEGE3', '20240802')[4], 49.82); perto(52.84 - 44, 8.84); perto((52.84 - 44) * 100, 884); perto((49.82 - 44) * 100, 582);
  perto(P('GGBR4', '20250310')[4], 16.86); perto(P('GGBR4', '20250408')[4], 14); perto((16.86 - 14) * 100, 286); perto(0.6 * 100, 60); assert.ok(14 < 17);
  diz('123,81', '123,72', '200 reais', '2.400 reais', '44,28', '50,85', '38,69', '4,45', '42,11', '52,84', '8,84', '49,82', '884', '582', '16,86', '60 reais', '286');
});

/* Blocos de 21 pregões sem sobrepor; variação do fechamento, com bonificação ajustada e sem descontar dividendo. */
const AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const MESES = Object.fromEntries(Object.entries(B3).map(([k, v]) => { const c = v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return x[4] / f; }), b = []; for (let i = 0; i + 21 < c.length; i += 21) b.push((c[i + 21] / c[i] - 1) * 100); return [k, b]; }));
test('210 meses de ativo: empate de 3%, depois do tombo e depois da alta', () => {
  const todos = Object.values(MESES).flat(), depois = (cond) => Object.values(MESES).flatMap((b) => b.filter((_, i) => i && cond(b[i - 1]))), n = (v, f) => v.filter(f).length, em100 = (a, b) => Math.round((a / b) * 100);
  assert.equal(B3.PETR4.at(-1)[0], '20261221'); assert.equal(todos.length, 210);
  assert.deepEqual([n(todos, (r) => r > 3), n(todos, (r) => r < -3), n(todos, (r) => Math.abs(r) <= 3)], [80, 68, 62]); assert.equal(em100(80, 210), 38);
  const q = depois((r) => r < -5), a = depois((r) => r > 5);
  assert.deepEqual([q.length, n(q, (r) => r < -5), n(todos, (r) => r < -5)], [40, 7, 44]); assert.deepEqual([em100(7, 40), em100(44, 210)], [18, 21]);
  assert.deepEqual([a.length, n(a, (r) => r > 5), n(todos, (r) => r > 5)], [53, 15, 53]); assert.deepEqual([em100(15, 53), em100(53, 210)], [28, 25]);
  assert.deepEqual(['BOVA11', 'PETR4'].map((k) => [n(MESES[k], (r) => Math.abs(r) > 5), MESES[k].length]), [[12, 35], [20, 35]]);
  diz('210 meses', '80 dos 210', '38 em cada 100', 'veio em 68', 'Foram 40', 'mais em 7', '18 em cada 100, contra 21', 'em 53 meses', 'em 15', '28 em cada 100, contra 25', 'em 12 de 35', 'em 20 de 35');
});

/* VIX e S&P 500 no último dia de cada mês; posição 0 = jan/1988. O mês de dez/2026 é parcial e não entra no "mês seguinte". */
const i = (ym) => (+ym.slice(0, 4) - 1988) * 12 + +ym.slice(5) - 1, V0 = BASE.VIXCLS.i, VIX = BASE.VIXCLS.s.map((x, j) => [V0 + j, x]), spx = (k) => BASE.GSPC.s[k - BASE.GSPC.i], vx = (ym) => BASE.VIXCLS.s[i(ym) - V0];
const frente = (h, cond) => VIX.filter(([k, x]) => cond(x) && k + h <= i('2026-11')).map(([k, x]) => ({ x, r: (spx(k + h) / spx(k) - 1) * 100 }));
test('VIX: níveis, episódios, o que o S&P fez depois e o tamanho esperado', () => {
  const xs = VIX.map((v) => v[1]), so = [...xs].sort((a, b) => a - b);
  assert.equal(xs.length, 444); assert.equal(V0, i('1990-01')); assert.equal(r2((so[221] + so[222]) / 2), 17.44); assert.equal(vx('2026-12'), 14.82);
  assert.equal(so[0], 9.51); assert.equal(vx('2017-09'), 9.51); assert.equal(so.at(-1), 59.89); assert.deepEqual([vx('2008-10'), vx('2020-03'), vx('1998-08'), vx('2009-02')], [59.89, 53.54, 44.28, 46.35]);
  const eps = []; let e = null; for (const [k, x] of VIX) { if (x > 30) { if (!e) eps.push((e = { k, n: 0 })); e.n++; } else e = null; }
  assert.equal(xs.filter((x) => x > 30).length, 33); assert.ok((33 / 444) * 100 < 8); assert.equal(eps.length, 17); assert.equal(eps.filter((x) => x.n === 1).length, 10);
  const maior = eps.reduce((a, b) => (b.n > a.n ? b : a)); assert.deepEqual([maior.k, maior.n], [i('2008-09'), 8]);
  perto(spx(i('2007-10')), 1549, 0.5); perto(spx(i('2009-02')), 735, 0.5); perto(spx(i('2008-10')), 969, 0.5); perto((1 - spx(i('2009-02')) / spx(i('2008-10'))) * 100, 24, 0.5);
  const alto = frente(1, (x) => x > 30), tudo = frente(1, () => true), up = (v) => v.filter((q) => q.r > 0).length, pc = (v) => Math.round((up(v) / v.length) * 100), mov = (v) => media(v.map((q) => Math.abs(q.r)));
  assert.deepEqual([up(alto), alto.length, pc(alto), up(tudo), tudo.length, pc(tudo)], [24, 33, 73, 281, 442, 64]); perto(mov(alto), 6.84, 0.005); perto(mov(tudo), 3.35, 0.005);
  const a12 = frente(12, (x) => x > 30), t12 = frente(12, () => true); assert.deepEqual([up(a12), a12.length, pc(a12), pc(t12)], [29, 33, 88, 80]); perto(Math.min(...a12.map((q) => q.r)), -22, 0.5);
  const dentro = tudo.filter((q) => Math.abs(q.r) <= q.x / Math.sqrt(12)).length; assert.deepEqual([dentro, Math.round((dentro / 442) * 100)], [371, 84]);
  perto(Math.sqrt(12), 3.46, 0.005); perto(15 / Math.sqrt(12), 4.33); perto(30 / Math.sqrt(12), 8.66); perto(14.82 / Math.sqrt(12), 4.3, 0.05); perto(spx(i('2026-12')), 7419, 0.5); perto((7419 * 0.1482) / Math.sqrt(12), 317, 0.5);
  diz('17,44', '14,82', '442 meses', 'em 371', '84 em cada 100', 'uns 68', '16 em 100', '33 dos 444', '17 episódios', '10 deles', 'oito meses', '1.549', '735', '969', '24 por cento', 'em 24, ou 73', '64 em cada 100', '6,8 por cento', '3,35', '29 dos 33', '80 em cada 100', '22 por cento', '9,51', '7.419', '317 pontos', '4,3 por cento', 'quase 8,7');
});

test('contratos, dólar e a trava da primeira operação', () => {
  perto(7400 * 100, 740000); perto(740 * 100, 74000);
  perto(255 * 5, 1275); perto(300 * 4.6, 1380); perto((300 / 255 - 1) * 100, 17.6, 0.05); perto((1380 / 1275 - 1) * 100, 8.2, 0.05);
  perto(255 * 5.5, 1402.5); perto(270 * 5, 1350); perto(1402.5 - 1350, 52.5); assert.equal(270 - 255, 15);
  const debito = 3 - 1.4; perto(debito * 100, 160); perto((5 - debito) * 100, 340); perto(100 + debito, 101.6); assert.equal(10000 * 0.02, 200); assert.equal(10000 * 0.01, 100); assert.ok(debito * 100 <= 200 && debito * 100 > 100);
  diz('740 mil', '74 mil', '255 dólares', '17,6 por cento', '1.275', '1.380', '8,2', '5,50', '270', '52 reais e 50', '160 dólares', '340', '101,60', '10 mil dólares', '2 por cento', '25 mil dólares', '4 de junho de 2026', '20 de outubro de 2027', '15 por cento', '14.754');
});
