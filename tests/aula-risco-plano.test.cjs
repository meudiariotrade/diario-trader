'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-plano', aula = require('../cursos/videoaulas/' + ID + '.cjs'), J = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = aula.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, b.q.e, ...b.q.o] : [])]).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length;

/* Séries com as bonificações ajustadas: [data, abertura, máxima, mínima, fechamento]. */
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.filter((x) => x[0] <= '20261221').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const P = (a, d, c = 4) => B3[a].find((x) => x[0] === d)[c], ix = (a, d) => D[a].findIndex((x) => x[0] === d);

/* Molde da aula de sequências: compra no fechamento acima das N máximas anteriores, stop na mínima do período, alvo em vezes o risco, uma posição por ativo. */
function operacoes(n = 5, alvo = 2) {
  const o = [];
  for (const [t, L] of Object.entries(D)) for (let i = n; i < L.length; i++) {
    const w = L.slice(i - n, i); if (L[i][4] <= Math.max(...w.map((x) => x[2]))) continue;
    const e = L[i][4], r = e - Math.min(...w.map((x) => x[3]), L[i][3]); if (r <= 0) continue;
    let j = i + 1, res = null;
    for (; j < L.length; j++) { const y = L[j]; if (y[3] <= e - r) { res = (Math.min(y[1], e - r) - e) / r; break; } if (y[2] >= e + alvo * r) { res = (Math.max(y[1], e + alvo * r) - e) / r; break; } }
    if (res === null) break;
    o.push({ t, i, e, r, res, ent: L[i][0], sai: L[j][0] }); i = j;
  }
  return o;
}
const O = operacoes(), RES = O.map((x) => x.res);
/* Conta de R$ 10.000: entra na ordem das entradas (empate em ordem alfabética), risco de 1% do saldo do dia; queda medida só nas encerradas. */
function carteira({ teto = 99, meia = false, parada = 0, risco = 0.01 } = {}) {
  const ev = [...O].sort((a, b) => a.ent.localeCompare(b.ent) || a.t.localeCompare(b.t));
  let s = 10000, pico = s, dd = 0, abertas = [], stop = null, n = 0, max = 0, metade = false; const fora = [];
  const fecha = (ate) => { abertas.sort((a, b) => a.sai.localeCompare(b.sai)); while (abertas.length && abertas[0].sai <= ate) { const o = abertas.shift(); s += o.res * o.risco; pico = Math.max(pico, s); const q = 1 - s / pico; dd = Math.max(dd, q); if (meia) { if (q >= 0.05) metade = true; else if (q < 0.025) metade = false; } if (parada && q >= parada && !stop) stop = { d: o.sai, s, pico }; } };
  for (const o of ev) { fecha(o.ent); if (stop || abertas.length >= teto) { fora.push(o); continue; } abertas.push({ ...o, risco: s * risco * (metade ? 0.5 : 1) }); n++; max = Math.max(max, abertas.length); }
  fecha('99999999'); return { fim: s, dd: dd * 100, n, max, stop, fora };
}
const op = (t, d) => O.find((x) => x.t === t && x.ent === d);

test('30 minutos, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const n = J.blocos.map((b) => V.texto(b).length); assert.ok(soma(n) / 14.2 >= 1800, soma(n) + ' letras'); assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' '));
  assert.equal(J.blocos.filter((b) => b.q).length, 4); assert.ok(J.fontes.length >= 4);
  assert.ok(!/—/.test(le(`cursos/videoaulas/${ID}.cjs`)));
  for (const b of aula.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) { assert.ok(x[1] >= 0, b.t); assert.ok(x[2].length <= 11, x[2]); }
});

test('as compras reais: preços, quantidades e resultado em reais', () => {
  const caso = (t, d, e, s, q) => { const o = op(t, d); perto(o.e, e, 0.005); perto(o.e - o.r, s, 0.005); assert.equal(Math.floor(100 / (e - s) + 1e-9), q); assert.equal(P(t, d), e); return o; };
  const it = caso('ITUB4', '20260825', 39.44, 37.35, 47), va = caso('VALE3', '20261002', 72.1, 68.67, 29), pe = caso('PETR4', '20260831', 45.02, 40.97, 24);
  assert.equal(it.sai, '20260923'); perto(it.res, 2, 0.001); assert.equal(Math.round(47 * 2 * 2.09), 196); assert.equal(va.sai, '20261007'); assert.equal(ix('VALE3', '20261007') - ix('VALE3', '20261002'), 3); assert.equal(Math.round(29 * 3.43), 99);
  assert.equal(Math.round(47 * 39.44), 1854); assert.equal(Math.round(29 * 72.1), 2091);
  assert.equal(pe.sai, '20261005'); assert.equal(P('PETR4', '20261005', 1), 53.16); assert.equal(Math.round(24 * (53.16 - 45.02)), 195);
  const g = op('GGBR4', '20251020'); perto(g.e, 18.26, 0.005); perto(g.e - g.r, 17.53, 0.005); assert.equal(g.sai, '20251203'); assert.ok(g.res > 0);
  diz('em 39,44', 'fica em 37,35', '72,10', '68,67', 'ganhou 196', 'perdeu 99', '47 ações, 1.854 reais', '29 ações, 2.091 reais', '24 ações', 'Ganho de 195 reais');
});

test('o prazo: a operação da Petrobras que ficou 177 pregões', () => {
  const o = op('PETR4', '20240620'); perto(o.e, 36.5, 0.005); perto(o.e - o.r, 34.15, 0.005); assert.equal(o.sai, '20250306'); perto(o.res, -1, 0.001);
  assert.equal(ix('PETR4', o.sai) - ix('PETR4', o.ent), 177); assert.ok(P('PETR4', '20240702', 2) >= o.e + o.r);
  diz('36,50', '34,15', '177 pregões', 'oito meses');
});

test('contas do plano em reais, tabela de contratos e a semana', () => {
  assert.equal(1000 / 10, 100); assert.equal(40 * 250, 10000); assert.equal(10000 / 20000, 0.5); assert.equal(10000 / 100000, 0.1); assert.equal(3 * 90, 270); assert.equal(250 - 180, 70);
  const un = (p) => p * 0.2 + 1.5, q = (p) => Math.floor(100 / un(p) + 1e-9);
  assert.deepEqual([100, 150, 200, 300].map(q), [4, 3, 2, 1]); assert.equal(q(490), 1); assert.equal(q(495), 0); assert.equal(6 * un(200), 249); assert.equal(2 * un(200), 83);
  perto((0.1 / 0.9) * 100, 11.1); perto((0.34 / 0.66) * 100, 51.5); assert.equal(3 * 50 * 0.2, 30);
  const seg = [2 * un(200), 3 * un(150), 1 * un(200)]; assert.deepEqual(seg, [83, 94.5, 41.5]); perto(250 - seg[0] - seg[1], 72.5, 1e-9); perto(soma(seg), 219, 1e-9);
  const ganho = 3 * 150 * 1.5 * 0.2 - 3 * 1.5; assert.equal(ganho, 130.5);
  const qua = [2 * un(200), 4 * un(100)], qui = [3 * un(150), 2 * un(200), 1 * un(300)]; assert.deepEqual(qua, [83, 86]); assert.deepEqual(qui, [94.5, 83, 61.5]);
  let semana = -soma(seg) + ganho; perto(semana, -88.5, 1e-9); semana -= soma(qua); perto(semana, -257.5, 1e-9);
  for (const [k, x] of qui.entries()) assert.ok(x <= 500 + semana - soma(qui.slice(0, k)) && x <= 250 - soma(qui.slice(0, k)), 'não cabia: ' + x);
  semana -= soma(qui); perto(semana, -496.5, 1e-9); perto(soma(qui), 239, 1e-9);
  diz('100 reais por operação', '10 mil reais no ano', 'somam 270', '249 reais', '490 pontos', 'menos 219', '130 e 50', 'menos 88 e 50', 'menos 257 e 50', '496 e 50', 'Sobram 3 e 50');
});

test('o molde: 106 operações e a fórmula de Kelly', () => {
  assert.equal(O.length, 106); const g = RES.filter((x) => x > 0), p = RES.filter((x) => x <= 0); assert.equal(g.length, 44); assert.equal(p.length, 62);
  perto(media(g), 2.03, 0.005); perto(-media(p), 1.02, 0.005);
  const a = 44 / 106; perto((a - (1 - a) / (media(g) / -media(p))) * 100, 12, 0.5); perto(carteira({ risco: 0.05 }).dd, 44, 0.5);
  diz('106 operações', 'com 44 ganhos', '2,03 vezes', '1,02', 'perto de 12 por cento', 'queda de 44 por cento');
});

test('tipo de mercado, inspirado em Tharp: 63 pregões do BOVA11', () => {
  const L = D.BOVA11, tipo = (i) => { const v = L[i][4] / L[i - 63][4] - 1; return v > 0.055 ? 'alta' : v < -0.055 ? 'baixa' : 'lado'; };
  const dias = {}; for (let i = 63; i < L.length; i++) dias[tipo(i)] = (dias[tipo(i)] || 0) + 1; assert.deepEqual([dias.alta, dias.lado, dias.baixa, L.length - 63], [274, 291, 115, 680]);
  const g = { alta: [], lado: [], baixa: [], sem: [] }; for (const o of O) { const i = ix('BOVA11', o.ent); g[i < 63 ? 'sem' : tipo(i)].push(o.res); }
  assert.deepEqual([g.alta.length, g.lado.length, g.baixa.length, g.sem.length], [37, 41, 17, 11]); perto(media(g.alta), 0.46, 0.005); perto(media(g.lado), -0.2, 0.005); perto(media(g.baixa), 0.61, 0.005);
  for (const [d, v] of [['20240320', 125.45], ['20240409', 126.21], ['20240426', 122.83]]) { const o = op('BOVA11', d); perto(o.e, v, 0.005); assert.ok(o.res < 0); }
  diz('37 operações', 'mais 0,46', '41 operações', 'menos 0,20', 'mais 0,61', '17 casos', '680 pregões', '274 estavam', '291 de lado', '115 em baixa');
});

test('16 versões, escolha numa metade e conferência na outra', () => {
  const m = [];
  for (const n of [3, 5, 10, 20]) for (const a of [1, 1.5, 2, 3]) { const o = operacoes(n, a), h = (f) => o.filter(f).map((x) => x.res); const u = h((x) => x.ent < '20250701'), v = h((x) => x.ent >= '20250701'); m.push({ n, a, u: media(u), v: media(v), nu: u.length, nv: v.length }); }
  assert.equal(m.length, 16); perto(media(m.map((x) => x.u)), 0.06, 0.005); perto(media(m.map((x) => x.v)), 0.45, 0.005);
  assert.equal(m.filter((x) => x.u < 0).length, 6); assert.equal(m.filter((x) => x.v > 0).length, 16);
  const s = [...m].sort((p, q) => q.u - p.u), best = s[0], pior = s.at(-1);
  assert.deepEqual([best.n, best.a, best.nu, best.nv], [10, 3, 31, 16]); perto(best.u, 0.28, 0.006); perto(best.v, 0.76, 0.005);
  assert.deepEqual([pior.n, pior.a], [3, 1]); perto(pior.u, -0.07, 0.005); perto(pior.v, 0.22, 0.005);
  diz('16 versões', '0,06 vez', 'Seis tiveram', '0,45', 'as 16 ficaram positivas', 'de 0,28 para 0,76', '31 operações na primeira metade e 16', 'menos 0,07 para mais 0,22');
});

test('alarme de 50 operações negativas', () => {
  let n = 0, neg = 0; const ord = [...O].sort((a, b) => a.sai.localeCompare(b.sai) || a.ent.localeCompare(b.ent) || a.t.localeCompare(b.t)).map((x) => x.res);
  for (let i = 0; i + 50 <= ord.length; i++) { n++; if (soma(ord.slice(i, i + 50)) < 0) neg++; }
  assert.deepEqual([n, neg], [57, 5]); perto(S.chanceNegativo(50, 44 / 106, 2) * 100, 11, 0.5); perto(S.chanceNegativo(50, 1 / 3, 2) * 100, 49, 0.5);
  diz('há 57 blocos', 'Em 5 deles', '11 vezes em 100');
});

test('teto de posições abertas, parada e meia mão', () => {
  const sem = carteira(), com = carteira({ teto: 3 }), meia = carteira({ teto: 3, meia: true }), para = carteira({ parada: 0.1 }), paraT = carteira({ teto: 3, parada: 0.1 });
  assert.equal(Math.round(sem.fim), 12607); perto(sem.dd, 10.5); assert.equal(sem.max, 6); assert.equal(sem.n, 106);
  assert.equal(Math.round(com.fim), 11625); perto(com.dd, 8.2); assert.equal(com.n, 55); assert.equal(com.fora.length, 51); perto(soma(com.fora.map((x) => x.res)), 9.4); assert.equal(com.fora.filter((x) => x.res > 0).length, 20);
  assert.equal(para.stop.d, '20250815'); assert.equal(Math.round(para.stop.s), 9704); assert.equal(paraT.stop, null);
  assert.equal(Math.round(meia.fim), 11543); perto(meia.dd, 7.3);
  diz('12.607 reais', '10,5 por cento', 'só 55 compras', '11.625', '8,2 por cento', '51 compras recusadas', '9,4 vezes', '20 ganhadoras', '15 de agosto de 2025', '9.704 reais', '7,3 por cento', '11.543');
});
