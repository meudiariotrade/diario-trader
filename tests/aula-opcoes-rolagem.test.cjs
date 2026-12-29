'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), M = require('../cursos/opcoes/medir.cjs');
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ID = 'opcoes-rolagem';
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), falas = aula.blocos.flatMap((b) => b.f.map((f) => f.d)), fala = falas.join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const d = (n) => '2026-12-' + n, spot = (a, n) => M.cadeia(a, d(n)).spot, op = (a, n, c) => M.opcao(a, d(n), c);
const B = (dia, a = 'BOVA11') => M.serie(a).find((x) => x.d === dia).c;

test('30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot >= 25700 && tot <= 27500, tot + ' letras'); assert.ok(tot / 14.2 >= 1800); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  assert.ok(aula.fontes.length >= 3 && aula.fontes.join(' ').includes('Hull'));
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') assert.ok(t.i.length <= 6 && t.i.every((i) => i.length <= 52), t.t); }
});

test('cotações reais: BOVA11 de 18 a 28/12', () => {
  for (const [n, v] of [[18, 162.3], [21, 165], [22, 163.16], [23, 164.69], [28, 164.58]]) perto(spot('BOVA11', n), v);
  const c164 = (n) => op('BOVA11', n, 'BOVAL164W4'), c163 = op('BOVA11', 22, 'BOVAL163W4'), c165 = op('BOVA11', 22, 'BOVAL165W4');
  assert.equal(c164(22).k, 164); assert.equal(c164(22).n, 2695); perto(c164(18).u, 0.64); perto(c164(21).u, 1.78); perto(c164(22).u, 0.43); perto(c165.u, 0.25); assert.equal(c165.k, 165);
  perto(164.69 - 164, 0.69); assert.ok(164.69 < 165); perto(op('BOVA11', 18, 'BOVAL163W4').b, 0.77); perto(c163.u, 0.95); perto(c163.b, 0.63); perto(c163.a, 1.07);
  const jan = [18, 21, 22, 23, 28].map((n) => op('BOVA11', n, 'BOVAA165')); [2.6, 3.77, 2.6, 2.87, 2.84].forEach((v, i) => perto(jan[i].u, v)); assert.equal(jan[0].v, '2027-01-15'); assert.equal(jan[0].k, 165);
  perto(164.58 - 162.3, 2.28); perto(2.84 - 2.6, 0.24); perto(165 - 163.16, 1.84); perto(3.77 - 2.6, 1.17); perto(1.78 - 0.43, 1.35); perto(1000 * 0.43 / 1.78, 242, 0.5); perto(1000 * 2.6 / 3.77, 690, 0.5);
  diz('163,16', '164,69', '43 centavos', '2.695', '25 centavos', '69 centavos', '1,78', '2,60', '3,77', '2,87', '2,84', '162,30', '164,58', '2,28', '24 centavos', '64 centavos', '1,84', '1,17', '1,35', 'uns 240', 'uns 690');
});

test('exercício, trava colada, rolagem real e o dia 28', () => {
  perto(163 * 100, 16300); perto(164.69 * 100, 16469); perto(16469 - 16300, 169); assert.ok(16469 * 0.05 > 800);
  diz('16.300', '16.469', '169 reais', 'mais de 800 reais', '95 reais', '63 centavos');
  const v165 = op('BOVA11', 22, 'BOVAL165W4'); perto(v165.b, 0.25); perto(v165.a, 0.28);
  perto(1.07 - 0.25, 0.82); perto(0.63 - 0.28, 0.35); perto((0.82 - 0.35) * 100, 47, 1e-6); diz('1,07', '82 reais', '35 centavos', '47 reais', '162,90');
  const n = op('BOVA11', 22, 'BOVAL163W5'), n28 = op('BOVA11', 28, 'BOVAL163W5'); assert.equal(n.v, '2026-12-30'); assert.equal(n.k, 163); perto(n.b, 1.65); perto(n28.a, 2.25);
  perto(1.65 - 1.07, 0.58); perto(0.77 - 1.07, -0.3); perto(77 - 107 + 165, 135, 1e-9); perto(163 + 0.77, 163.77); perto(164.58 + (0.77 - 1.07 + 1.65) - 2.25, 163.68); perto(163.77 - 163.68, 0.09);
  diz('1,65', '58 centavos', '30 reais', '135 reais', '163,77', '2,25', '1,35', '163,68', 'Nove centavos', 'vence no dia 30');
});

test('Vale: put funda e oferta aberta; Petrobras: dividendo no exercício', () => {
  const p = op('VALE3', 22, 'VALEX607W4'), q = op('VALE3', 22, 'VALEX557W4'); assert.equal(p.k, 60.7); perto(p.u, 5.75); perto(p.b, 0.04); perto(spot('VALE3', 22), 54.94); perto(60.7 - 54.94, 5.76);
  assert.equal(q.k, 55.7); perto(q.u, 0.86); perto(q.b, 0.84); perto(q.a, 1.55); perto(spot('VALE3', 23), 55.1); perto(55.7 - 55.1, 0.6); assert.ok(1.55 / 0.86 > 1.75 && 1.55 / 0.6 > 2.5);
  diz('60,70', '5,75', '54,94', '5,76', '4 centavos', '55,70', '86 centavos', '1,55', '55,10', '60 centavos');
  for (const [c, k, antes] of [['PETRL424W4', 40.16, 0.65], ['PETRL434W4', 41.16, 0.09]]) { const x = op('PETR4', 22, c); assert.equal(x.k, k); perto(x.u, antes); }
  perto(op('PETR4', 21, 'PETRL424W4').k, 41.2); perto(41.2 - 40.16, 1.04); assert.equal(op('PETR4', 21, 'PETRL434W4').n, 10582); perto(spot('PETR4', 23) - 40.16, 0.88); assert.ok(spot('PETR4', 23) < 41.16);
  diz('40,16', '65 centavos', '88', '41,16', '9 centavos', '10.582', '1,04', '41,20');
});

test('as 99 séries que venceram em 23/12', () => {
  let n = 0, zero = 0, acima = 0, fora = 0, entrou = 0, dentro = 0, saiu = 0, antes = 0, fim = 0; const comSerie = new Set();
  for (const a of M.ATIVOS) { const c = M.cadeia(a, d(22)), S1 = spot(a, 23);
    for (const s of c.series.filter((x) => x.v === d(23) && x.n >= 10)) { const i = (S) => Math.max(0, s.t === 'C' ? S - s.k : s.k - S), v = i(S1); comSerie.add(a); n++; antes += s.u; fim += v; if (!v) zero++; if (v > s.u) acima++; if (i(c.spot) > 0) { dentro++; if (!v) saiu++; } else { fora++; if (v) entrou++; } } }
  assert.deepEqual([n, zero, acima, fora, entrou, dentro, saiu, comSerie.size], [99, 44, 29, 44, 2, 55, 2, 5]); assert.ok(!comSerie.has('GGBR4')); perto(antes, 313.37); perto(fim, 294.21);
  diz('99', '44 terminaram', '29 terminaram', '313,37', '294,21', 'só 2 entraram', 'só 2 saíram');
});

const E = M.entradas(15);
test('preço colado no exercício', () => {
  assert.equal(E.length, 288);
  assert.equal(E.filter((e) => Math.abs(e.F / 100 - 1) < 0.01).length, 33); assert.equal(E.filter((e) => Math.abs(e.F / 105 - 1) < 0.01).length, 29);
  let n = 0, x = 0, t = 0, y = 0;
  for (const k of [95, 100, 105]) for (const e of E) { const v = e.dias[13].c, troca = (v > k) !== (e.F > k); t++; if (troca) y++; if (Math.abs(v / k - 1) < 0.01) { n++; if (troca) x++; } }
  assert.deepEqual([x, n, y, t], [38, 92, 56, 864]); assert.equal(Math.round((100 * x) / n), 41); perto((100 * y) / t, 6.5, 0.05);
  diz('288', '33 terminaram', 'Com exercício 5 por cento acima, 29', '38 de 92', '41 em cada 100', '56 em 864', '6 e meio em 100');
});

test('rolar contra entregar: 158 decisões', () => {
  const df = Math.exp((M.R * 15) / 252);
  const roda = (mult, sobe) => { const r = []; for (let i = 0; i + 1 < E.length; i++) { const e = E[i], g = E[i + 1]; if (e.a !== g.a || g.d !== e.fim || e.F <= 100) continue; const S = e.F, K = sobe ? S : 100, P = M.bs(S, K, 15, g.v * mult, 'C').p, F = (g.F * S) / 100; r.push({ dif: Math.min(F, K) + (P - (S - 100)) * df - 100 * df, cred: P - (S - 100) }); } return r; };
  const resumo = (r) => { const v = r.map((x) => x.dif), m = M.media(v); return { n: v.length, ganhou: v.filter((x) => x > 0).length, m, t: (m / M.desvio(v)) * Math.sqrt(v.length), pior: Math.min(...v), max: Math.max(...v) }; };
  const a = roda(1), ra = resumo(a), rb = resumo(roda(1.15)), up = resumo(roda(1, true));
  assert.deepEqual([ra.n, ra.ganhou, rb.ganhou, up.ganhou, up.n], [158, 124, 127, 100, 158]); assert.ok(a.every((x) => x.cred > 0)); assert.equal(ra.n - ra.ganhou, 34);
  perto(ra.m, -0.41); perto(ra.max, 2.84); perto(ra.pior, -11.39); perto(-ra.t, 2.1, 0.05); perto(rb.m, -0.18); perto(-rb.t, 0.9, 0.05); perto(up.m, -0.59); perto(up.pior, -21.05); perto(-ra.pior * 100, 1139, 0.5);
  diz('158', '124', '41 centavos', '2,84', '11,39', '41 reais', '1.139', '127', '18 centavos', '2,1', '0,9', '100 de 158', '59 centavos', '21,05');
});

test('os dois finais no gráfico e a put dobrada', () => {
  const rola = (a, d0, d1, d2) => { const s = M.serie(a), i = s.findIndex((x) => x.d === d1), K = s.find((x) => x.d === d0).c, S = s[i].c, F = s.find((x) => x.d === d2).c, P = M.bs(S, K, 15, M.hv(s, i), 'C').p, df = Math.exp((M.R * 15) / 252); return { K, S, F, P, rec: S - K, cred: P - (S - K), dif: Math.min(F, K) + (P - (S - K)) * df - K * df }; };
  const g = rola('GGBR4', '20250529', '20250620', '20250711'); perto(g.K, 15.75); perto(g.S, 16.01); perto(g.F, 16.69); perto(g.rec, 0.26); perto(g.P, 0.82); perto(g.dif * 100, 45, 0.6);
  const b = rola('BOVA11', '20260922', '20261014', '20261105'); perto(b.K, 184.3); perto(b.S, 203.65); perto(b.F, 163.03); perto(b.rec, 19.35); perto(b.P, 21.14); perto(b.cred, 1.79); assert.ok(-b.dif * 100 > 2000);
  diz('15,75', '16,01', '16,69', '26 centavos', 'calculada em 82', 'cerca de 45 reais', '184,30', '203,65', '19,35', '21,14', '1,79', '163,03', 'passa de 2 mil reais');
  const s = M.serie('PETR4'), px = (x) => s.findIndex((q) => q.d === x), p = ['20261023', '20261116', '20261208'].map((x) => { const i = px(x); return { S: s[i].c, P: M.bs(s[i].c, s[i].c, 15, M.hv(s, i), 'P').p }; });
  assert.equal(px('20261116') - px('20261023'), 15); assert.equal(px('20261208') - px('20261116'), 15);
  [58.68, 44.02, 40.59].forEach((v, i) => perto(p[i].S, v)); perto(p[0].P, 1.98); perto(p[1].P, 1.85); perto(58.68 - 44.02, 14.66); perto(44.02 - 40.59, 3.43);
  const c1 = p[0].P * 100 - 1466, c3 = c1 + p[1].P * 200 - 686 + p[2].P * 400; perto(-c1, 1268, 0.6); perto(-c3, 1123, 0.6); perto(p[2].P * 400, 460, 2); perto(p[1].P * 200, 370, 1);
  perto(B('20261221', 'PETR4'), 41.57); perto(58.68 * 100, 5868); perto(40.59 * 400, 16236);
  diz('58,68', '198 reais', '44,02', '14,66', '1.466', '1,85', '370', '40,59', '686', '460', 'mais de 1.100 reais', '1.268', '41,57', '5.868', '16.236');
});

test('preços de gráfico citados e contas de tamanho', () => {
  perto(B('20260930', 'ITUB4'), 44.28); perto(B('20261006', 'ITUB4'), 50.45); perto(B('20261030', 'ITUB4'), 38.69); diz('44,28', '50,45', '38,69');
  perto(10000 * 0.01, 100, 1e-9); assert.ok(0.95 * 100 <= 100 && 3.77 * 100 > 100);
});
