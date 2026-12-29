'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'opcoes-volatilidade', aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const { bs, media, desvio, entradas, serie, H } = M, r2 = (x) => Math.round(x * 100) / 100, perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const op = (c, d, a = 'BOVA11') => M.opcao(a, d, c), spot = (d, a = 'BOVA11') => M.cadeia(a, d).spot, P = (a, d) => H[a].find((x) => x[0] === d), dt = (m) => media(m) / desvio(m) * Math.sqrt(m.length);
const E = entradas(15), par = (e, m = 1) => bs(100, 100, 15, e.v * m, 'C').p + bs(100, 100, 15, e.v * m, 'P').p, mov = (e) => Math.abs(e.F - 100), ent = (a, d) => E.find((e) => e.a === a && e.d === d);

test('30 minutos, 4 perguntas, limite por bloco, fontes, telas, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4);
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t); }
});

test('straddle real de BOVA11 nos cinco pregões', () => {
  const D = ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28'], c = D.map((d) => op('BOVAA162', d).b), p = D.map((d) => op('BOVAM162', d).b);
  assert.deepEqual(D.map((d) => spot(d)), [162.3, 165, 163.16, 164.69, 164.58]); assert.deepEqual(c, [3.89, 4.55, 3.7, 4.7, 4.25]); assert.deepEqual(p, [2.29, 1.29, 1.7, 1.16, 1.11]);
  assert.deepEqual(c.map((x, i) => r2(x + p[i])), [6.18, 5.84, 5.4, 5.86, 5.36]);
  const custo = r2(op('BOVAA162', D[0]).a + op('BOVAM162', D[0]).a); assert.equal(custo, 6.91); assert.equal(Math.round((custo - 5.36) * 100), 155); perto(custo - 6.18, 0.73);
  perto(c[4] - c[0], 0.36); perto(p[0] - p[4], 1.18); assert.equal(M.pregoes(D[0], '2027-01-15'), 16);
  perto(162 - custo, 155.09); perto(162 + custo, 168.91); perto((1 - 155.09 / 162.3) * 100, 4.4, 0.05); perto((168.91 / 162.3 - 1) * 100, 4.1, 0.05);
  for (const [F, r] of [[150, 5.09], [158, -2.91], [165, -3.91], [175, 6.09]]) perto(Math.abs(F - 162) - custo, r);
  diz('162,30', '6,91', '164,58', '5,36', '155 reais', '6,18', '5,84', '5,40', '5,86', '155,09', '168,91', '5,09', '2,91', '3,91', '6,09', '691 reais', '609', '3,89', '4,55', '3,70', '4,70', '4,25', '2,29', '1,29', '1,70', '1,16', '1,11', '36 centavos', '1,18', '16 pregões');
});

test('casos reais do teste: Vale, Weg, Gerdau e Petrobras', () => {
  for (const [a, d, c] of [['VALE3', '20260102', 72.38], ['VALE3', '20260123', 85.02], ['WEGE3', '20251003', 36.4], ['WEGE3', '20251024', 41.37], ['WEGE3', '20250801', 37.18], ['WEGE3', '20250822', 37.5], ['GGBR4', '20250414', 15.15], ['GGBR4', '20250508', 14.9], ['GGBR4', '20240925', 18.27], ['GGBR4', '20241007', 19.42], ['GGBR4', '20241016', 18.26], ['PETR4', '20260922', 48.35], ['PETR4', '20261014', 58.11], ['PETR4', '20261105', 45.95]]) assert.equal(P(a, d)[4], c, a + d);
  for (const [a, d, custo, res] of [['VALE3', '20260102', 5.35, 12.11], ['WEGE3', '20251003', 3.49, 10.16], ['WEGE3', '20250801', 7.92, -7.06], ['GGBR4', '20250414', 8.9, -7.25], ['GGBR4', '20240925', 5.55, -5.49], ['PETR4', '20260922', 7.13, 13.06], ['PETR4', '20261014', 7.53, 13.4]]) { const e = ent(a, d); perto(par(e), custo); perto(mov(e) - par(e), res); }
  const v = ent('VALE3', '20260102'); perto(72.38 * par(v), 388, 1); perto(72.38 * (mov(v) - par(v)), 876, 1); perto(mov(v), 17, 0.5); perto(mov(ent('WEGE3', '20251003')), 14, 0.5);
  const longe = (a, d) => Math.max(...ent(a, d).dias.map((x) => Math.abs(x.c - 100))); perto(longe('WEGE3', '20250801'), 4.9); perto(longe('GGBR4', '20250414'), 3.56); perto(longe('GGBR4', '20240925'), 6.29);
  diz('72,38', '85,02', '5,35', '12,11', '36,40', '41,37', '3,49', '10,16', '37,18', '37,50', '7,92', '7,06', '15,15', '14,90', '8,90', '7,25', '18,27', '5,55', '19,42', '18,26', '5,49', '48,35', '58,11', '45,95', '7,13', '7,53', '13,06', '13,40', '388', '876');
});

test('288 entradas: straddle, strangle, caminho e calma contra agitação', () => {
  assert.equal(E.length, 288);
  const st = (m) => E.map((e) => mov(e) - par(e, m)), sg = (m) => E.map((e) => Math.max(0, e.F - 103) + Math.max(0, 97 - e.F) - bs(100, 103, 15, e.v * m, 'C').p - bs(100, 97, 15, e.v * m, 'P').p), g = (v) => v.filter((x) => x > 0).length;
  assert.equal(g(st(1)), 132); assert.equal(g(st(1.15)), 110); perto(media(st(1)), 0.21); perto(media(st(1.15)), -0.51); perto(dt(st(1)), 0.9, 0.05); perto(dt(st(1.15)), -2.1, 0.05);
  perto(media(E.map((e) => par(e))), 4.85); perto(media(E.map(mov)), 5.05);
  assert.deepEqual(M.ATIVOS.map((a) => E.filter((e) => e.a === a && mov(e) > par(e)).length), [22, 24, 25, 20, 22, 19]); assert.ok(M.ATIVOS.every((a) => E.filter((e) => e.a === a).length === 48));
  assert.equal(g(sg(1)), 111); perto(media(sg(1)), 0.09); perto(media(sg(1.15)), -0.54);
  const tocou = (m) => E.filter((e) => e.dias.some((x) => Math.abs(x.c - 100) > par(e, m))); assert.equal(tocou(1).length, 199); assert.equal(tocou(1.15).length, 165); assert.equal(tocou(1).filter((e) => mov(e) <= par(e)).length, 67);
  const grupos = [[], []]; for (const a of M.ATIVOS) { const es = E.filter((e) => e.a === a), med = M.mediana(es.map((e) => e.v)); for (const e of es) grupos[e.v <= med ? 0 : 1].push(e); }
  const ret = (i, m) => grupos[i].map((e) => (mov(e) - par(e, m)) / par(e, m) * 100), pts = (i, m) => grupos[i].map((e) => mov(e) - par(e, m));
  assert.deepEqual(grupos.map((x) => x.length), [144, 144]); assert.deepEqual([g(ret(0, 1)), g(ret(1, 1))], [74, 58]);
  for (const [i, m, r, t] of [[0, 1, 31, 3], [1, 1, -5, null], [0, 1.15, 15, 1.2], [1, 1.15, -18, -3.7]]) { perto(media(ret(i, m)), r, 0.6); if (t !== null) perto(dt(pts(i, m)), t, 0.05); }
  diz('288', '132', '110', '4,85', '5,05', '0,21', '0,9', '0,51', '2,1', 'em 22 das 48', 'a Vale em 24', 'o Itaú em 25', 'a Gerdau em 20', 'a Weg em 22', 'BOVA11 em 19', '111', '0,09', '0,54', '199', '67', '165', '74 de 144', '58 de 144', '31 por cento', 't de 3', '5 por cento', '15 por cento', '1,2', '18 por cento', '3,7');
});

test('o movimento que o preço real cobrava em 28/12', () => {
  const E12 = entradas(12), D = '2026-12-28'; assert.equal(M.pregoes(D, '2027-01-15'), 12);
  for (const [a, c, p, pct, n] of [['PETR4', 'PETRA457', 'PETRM457', 5.2, 30], ['VALE3', 'VALEA553', 'VALEM553', 5, 24], ['ITUB4', 'ITUBA393', 'ITUBM393', 4.8, 20], ['BOVA11', 'BOVAA165', 'BOVAM165', 3.3, 21]]) {
    const q = (op(c, D, a).a + op(p, D, a).a) / spot(D, a) * 100, s = E12.filter((e) => e.a === a); perto(q, pct, 0.05); assert.equal(s.length, 60); assert.equal(s.filter((e) => mov(e) > q).length, n, a);
  }
  perto(spot(D, 'PETR4') * 0.052, 2.16, 0.01); diz('5,2 por cento', '4,8', '3,3', '30 das 60', '24 de 60', '20 de 60', '21 de 60', '12 pregões', '41,63', '2,16');
});

test('strangle, strip, strap, borboleta, condor real e calendário', () => {
  const D = '2026-12-28', C = op('BOVAA165', D).a, Pv = op('BOVAM165', D).a, sg = r2(op('BOVAA170', D).a + op('BOVAM160', D).a);
  assert.equal(sg, 1.69); assert.equal(r2(C + Pv), 5.48); perto(160 - sg, 158.31); perto(170 + sg, 171.69);
  const strip = r2(C + 2 * Pv), strap = r2(2 * C + Pv); assert.equal(strip, 8.01); assert.equal(strap, 8.43); perto(165 + strip, 173.01); perto(165 - strip / 2, 161, 0.01);
  const [a, m, b] = ['BOVAA160', 'BOVAA165', 'BOVAA170'].map((c) => op(c, D)), ult = r2(a.u - 2 * m.u + b.u), of = r2(a.a - 2 * m.b + b.a);
  assert.equal(ult, 1.53); assert.equal(of, 2.29); perto(5 - ult, 3.47); perto(5 - of, 2.71); perto(of - ult, 0.76); perto(160 + of, 162.29); perto(170 - of, 167.71); assert.deepEqual([a.u, m.u, b.u], [6.29, 2.84, 0.92]);
  const A = '2026-12-18', entra = r2(op('BOVAM157', A).b - op('BOVAM152', A).a + op('BOVAA168', A).b - op('BOVAA173', A).a), sai = r2(op('BOVAM157', D).a - op('BOVAM152', D).b + op('BOVAA168', D).a - op('BOVAA173', D).b);
  assert.equal(entra, 0.85); assert.equal(sai, 1.85); perto(5 - entra, 4.15);
  const u = (d) => op('BOVAM157', d).u - op('BOVAM152', d).u + op('BOVAA168', d).u - op('BOVAA173', d).u; assert.equal(Math.round((u(A) - u(D)) * 100), 27);
  const jan = (d) => op('PETRA459', d, 'PETR4'), fev = (d) => op('PETRB459', d, 'PETR4'), A2 = '2026-12-22';
  assert.equal(jan(A2).k, 41.94); assert.equal(fev(A2).k, 41.94); assert.equal(fev(A2).a, 1.75); assert.equal(jan(A2).b, 0.68); assert.equal(fev(D).b, 1.92); assert.equal(jan(D).a, 0.99);
  perto((fev(D).b - jan(D).a) - (fev(A2).a - jan(A2).b), -0.14); perto((fev(D).u - jan(D).u) - (fev(A2).u - jan(A2).u), 0.1); assert.equal(spot(A2, 'PETR4'), 40.8);
  diz('1,69', '5,48', '158,31', '171,69', '8,01', '8,43', '173,01', '1,53', '3,47', '2,29', '2,71', '76 centavos', '162,29', '167,71', '0,85', '4,15', '415 reais', '1,85', '100 reais', '27 reais', '41,94', '1,75', '0,68', '1,07', '1,92', '0,99', '0,93', '14 reais', '10 reais', '40,80');
});

test('condor no passado, miolo e venda descoberta', () => {
  const cr = (e, m) => bs(100, 103, 15, e.v * m, 'C').p + bs(100, 97, 15, e.v * m, 'P').p - bs(100, 106, 15, e.v * m, 'C').p - bs(100, 94, 15, e.v * m, 'P').p;
  const res = (m) => E.map((e) => cr(e, m) - Math.min(3, Math.max(0, e.F - 103)) - Math.min(3, Math.max(0, 97 - e.F))), r = res(1), g = r.filter((x) => x > 0), p = r.filter((x) => x <= 0), dentro = E.filter((e) => e.F >= 97 && e.F <= 103);
  assert.equal(dentro.length, 105); assert.equal(g.length, 148); assert.equal(p.length, 140); perto(media(g), 1.1); perto(-media(p), 1.38); perto(media(r), -0.11); perto(dt(r), -1.4, 0.05); perto(media(res(1.15)), 0.06); perto(dt(res(1.15)), 0.7, 0.05);
  assert.equal(dentro.filter((e) => e.dias.some((x) => x.c < 97 || x.c > 103)).length, 77);
  assert.equal(E.filter((e) => mov(e) >= 6).length, 96); assert.equal(288 - 105 - 96, 87); assert.equal(E.filter((e) => mov(e) <= 1).length, 33);
  const bid = op('BOVAA162', '2026-12-18').b + op('BOVAM162', '2026-12-18').b, put = 162 - 162.3 * 0.8; assert.equal(Math.round(bid * 100), 618); perto(put, 32.16); assert.equal(Math.round((put - bid) * 100), 2598);
  diz('105', '148', '1,10', '1,38', '0,11', '1,4', '0,06', '0,7', '77', '96 das 288', '33 das 288', '618 reais', '32,16', '2.598');
});
