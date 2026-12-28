'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-carteira', aula = require('../cursos/videoaulas/' + ID + '.cjs'), J = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = aula.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, b.q.e, ...b.q.o] : [])]).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length;

/* Séries com as bonificações ajustadas: [data, abertura, máxima, mínima, fechamento]. */
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.filter((x) => x[0] <= '20261221').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const P = (a, d, c = 4) => B3[a].find((x) => x[0] === d)[c], ix = (a, d) => D[a].findIndex((x) => x[0] === d);
const CINCO = ['PETR4', 'VALE3', 'ITUB4', 'GGBR4', 'WEGE3'], N = D.BOVA11.length;
const ret = (t, i) => D[t][i][4] / D[t][i - 1][4] - 1, gap = (t, i) => D[t][i][1] / D[t][i - 1][4] - 1;
const dias = Array.from({ length: N - 1 }, (_, i) => i + 1);
const caidas = (i) => CINCO.filter((t) => ret(t, i) < 0).length;

/* Compra no fechamento acima das 5 máximas anteriores, stop na mínima do período, alvo de 2 vezes o risco, uma posição por ativo. */
function operacoes() {
  const o = [];
  for (const [t, L] of Object.entries(D)) for (let i = 5; i < L.length; i++) {
    const w = L.slice(i - 5, i); if (L[i][4] <= Math.max(...w.map((x) => x[2]))) continue;
    const e = L[i][4], r = e - Math.min(...w.map((x) => x[3]), L[i][3]); if (r <= 0) continue;
    let j = i + 1, res = null;
    for (; j < L.length; j++) { const y = L[j]; if (y[3] <= e - r) { res = (Math.min(y[1], e - r) - e) / r; break; } if (y[2] >= e + 2 * r) { res = (Math.max(y[1], e + 2 * r) - e) / r; break; } }
    if (res === null) break;
    o.push({ t, i, e, r, res, sai: L[j][0] }); i = j;
  }
  return o;
}
/* A mesma entrada. Quando o preço anda 1 vez o risco, compra `mais` (fração da mão) e/ou sobe o stop para a entrada, a partir do candle seguinte. */
function variante({ t, i, e, r }, mais, sobe) {
  const L = D[t]; let s = e - r, ad = null;
  for (let j = i + 1; j < L.length; j++) {
    const y = L[j], fim = (p) => ({ res: (p - e) / r + (ad !== null ? mais * (p - ad) / r : 0), ad: ad !== null });
    if (y[3] <= s) return fim(Math.min(s, y[1]));
    const gat = ad === null && y[2] >= e + r, p2 = gat ? Math.max(y[1], e + r) : null;
    if (y[2] >= e + 2 * r) { if (gat && p2 < e + 2 * r) ad = p2; return fim(Math.max(y[1], e + 2 * r)); }
    if (gat) { ad = p2; if (sobe) s = e; }
  }
  throw Error('sem desfecho');
}

test('30 minutos, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const n = J.blocos.map((b) => V.texto(b).length); assert.ok(soma(n) / 14.2 >= 1800, soma(n) + ' letras'); assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' '));
  assert.equal(J.blocos.filter((b) => b.q).length, 4); assert.ok(J.fontes.length >= 4);
  assert.ok(!/—/.test(le(`cursos/videoaulas/${ID}.cjs`)));
  for (const b of aula.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) { assert.ok(x[1] >= 0, b.t); assert.ok(x[2].length <= 11, x[2]); }
});

test('abril de 2025: as cinco juntas', () => {
  const i = ix('PETR4', '20250404'); assert.equal(caidas(i), 5);
  assert.deepEqual(CINCO.map((t) => +(ret(t, i) * -100).toFixed(1)), [4, 4, 2.6, 4.8, 1.2]);
  assert.equal(Math.round(-soma(CINCO.map((t) => ret(t, i) * 4000))), 668);
  assert.equal(Math.round(soma(CINCO.map((t) => 4000 * (1 - P(t, '20250408') / P(t, '20250325'))))), 2286);
  diz('4,8 por cento', 'caem 4, o Itaú 2,6 e a WEG 1,2', '668 reais', '2.286 reais', 'de 57,34 para 49,20', 'de 17,32 para 14');
});

test('dias em bloco, contra moedas independentes e nos dias de queda forte do índice', () => {
  assert.equal(dias.length, 742);
  const p = CINCO.map((t) => dias.filter((i) => ret(t, i) < 0).length / 742);
  perto(742 * p.reduce((a, b) => a * b, 1), 21, 0.5); perto(742 * p.reduce((a, b) => a * (1 - b), 1), 26, 0.5);
  assert.equal(dias.filter((i) => caidas(i) === 5).length, 56); assert.equal(dias.filter((i) => caidas(i) === 0).length, 70);
  const f = dias.filter((i) => ret('BOVA11', i) <= -0.015); assert.equal(f.length, 39);
  assert.equal(f.filter((i) => caidas(i) === 5).length, 15); assert.equal(f.filter((i) => caidas(i) === 4).length, 16);
  assert.ok((15 + 16) / 39 > 0.75);
  assert.equal(P('VALE3', '20240805', 1), 56.31); assert.equal(P('VALE3', '20240802'), 59.41); assert.equal(P('WEGE3', '20240805', 1), 48); assert.equal(P('WEGE3', '20240802'), 49.82);
  diz('742 pregões', 'Cinquenta e seis vezes', 'uns 21 dias', 'caiu: 70', 'uns 26', 'Foram 39', 'Em 15 desses dias', 'outros 16', '31 de 39');
});

test('correlação no período, em janelas de 60 pregões e nos dois trimestres', () => {
  const corr = (a, b, ds) => { const x = ds.map((i) => ret(a, i)), y = ds.map((i) => ret(b, i)), mx = media(x), my = media(y); return soma(x.map((v, k) => (v - mx) * (y[k] - my))) / Math.sqrt(soma(x.map((v) => (v - mx) ** 2)) * soma(y.map((v) => (v - my) ** 2))); };
  const janelas = (a, b) => dias.slice(59).map((_, k) => ({ c: corr(a, b, dias.slice(k, k + 60)), de: D[a][dias[k]][0], ate: D[a][dias[k + 59]][0] })).sort((p, q) => p.c - q.c);
  perto(corr('ITUB4', 'BOVA11', dias), 0.8, 0.005); perto(corr('PETR4', 'VALE3', dias), 0.08, 0.005);
  const a = janelas('ITUB4', 'BOVA11'); perto(a[0].c, 0.39, 0.005); perto(a.at(-1).c, 0.93, 0.006);
  const b = janelas('PETR4', 'VALE3'); perto(b[0].c, -0.5, 0.005); perto(b.at(-1).c, 0.62, 0.005);
  assert.deepEqual([b[0].de, b[0].ate, b.at(-1).de, b.at(-1).ate], ['20260414', '20260709', '20250114', '20250409']);
  perto((1 - P('PETR4', '20260709') / P('PETR4', '20260414')) * 100, 18.1); perto((1 - P('VALE3', '20260709') / P('VALE3', '20260414')) * 100, 17.2);
  assert.equal(P('VALE3', '20250114'), P('VALE3', '20250409'));
  diz('0,39 até 0,93', 'menos 0,50 até 0,62', 'de 47,88 para 39,21', 'de 88,30 para 73,15', 'perto de 18 e de 17 por cento', 'de 36,82 para 33,30', 'em 51,85');
});

test('oscilação da carteira de cinco, o piso de Bodie e o exemplo de Tharp', () => {
  const dp = (v) => Math.sqrt(soma(v.map((x) => (x - media(v)) ** 2)) / (v.length - 1)) * 100;
  const s = CINCO.map((t) => dp(dias.map((i) => ret(t, i)))), c = dp(dias.map((i) => media(CINCO.map((t) => ret(t, i)))));
  perto(media(s), 1.73, 0.005); perto(c, 1.02, 0.005); perto(Math.sqrt(soma(s.map((x) => x * x))) / 5, 0.78, 0.005); perto((1 - c / media(s)) * 100, 41, 0.5);
  perto(Math.sqrt(0.4) * 100, 63, 0.5);
  diz('1,73 por cento', '1,02 por cento', '41 por cento', '0,78 por cento', '63 por cento', '1,7 por cento', 'perto de 0,35');
});

test('aumento de posição: as somas, os casos e o salto', () => {
  const o = operacoes(); assert.equal(o.length, 106);
  const v = (m, s) => o.map((x) => variante(x, m, s)), tot = (m, s) => soma(v(m, s).map((x) => x.res)), pior = (m, s) => Math.min(...v(m, s).map((x) => x.res));
  perto(tot(0, false), 25.7); perto(soma(o.map((x) => x.res)), tot(0, false), 1e-6); perto(tot(0, true), 13); perto(tot(0.5, true), 10.7); perto(tot(1, true), 8.4); perto(tot(0.5, false), 29.7);
  perto(pior(0, false), -1.65, 0.005); perto(pior(0.5, true), -2.97, 0.005); perto(pior(1, true), -4.3, 0.005); perto(pior(0.5, false), -2.97, 0.005);
  perto(tot(0, false) / 106, 0.24, 0.005); perto(tot(0.5, true) / 106, 0.1, 0.006);
  const h = v(0.5, true), c = h.map((x, k) => [x, o[k]]).filter(([x]) => x.ad);
  assert.equal(c.length, 61); assert.equal(c.filter(([x]) => x.res > 0).length, 31);
  const virou = c.filter(([x, b]) => x.res <= 0 && b.res > 0); assert.equal(virou.length, 13); for (const [x] of virou) perto(x.res, -0.5, 0.02);
  assert.equal(c.filter(([x, b]) => x.res <= 0 && b.res <= 0).length, 17);
  const caso = (t, d) => { const k = o.findIndex((x) => x.t === t && D[t][x.i][0] === d); return { ...o[k], com: h[k].res }; };
  const va = caso('VALE3', '20250411'); perto(va.e, 53.66, 0.005); perto(va.e - va.r, 48.77, 0.005); perto(va.e + va.r, 58.55, 0.005); perto(va.e + 2 * va.r, 63.44, 0.005); perto(va.res, 2, 0.005); perto(va.com, 2.5, 0.005);
  const gg = caso('GGBR4', '20240621'); perto(gg.e, 17.74, 0.005); perto(gg.e - gg.r, 16.68, 0.005); perto(gg.e + gg.r, 18.8, 0.005); perto(gg.res, 2, 0.005); perto(gg.com, -0.5, 0.005); assert.equal(gg.sai.slice(0, 6), '202411'); assert.equal(P('GGBR4', '20240708', 3), 17.7);
  const pe = caso('PETR4', '20240125'); perto(pe.e, 39.28, 0.005); perto(pe.e + pe.r, 41.33, 0.005); perto(pe.res, -1.65, 0.005); perto(pe.com, -2.97, 0.005); perto(0.5 * (35.9 - 41.33) / pe.r, -1.32, 0.006);
  assert.equal(P('PETR4', '20240308', 1), 35.9); assert.equal(P('PETR4', '20240307'), 40.39);
  diz('São 106 operações', 'foi de 25,7 vezes o risco', 'na entrada, 10,7', '61 operações', 'Em 31', 'Em 13', 'E 17 eram', 'para 8,4', 'menos 4,3 vezes', 'de 25,7 para 13', 'sobe para 29,7', 'perto de 0,24', 'Aumentando, 0,10', 'quase 3', 'menos 2,97');
});

test('o risco medido do preço de hoje', () => {
  assert.equal(Math.floor(200 / (53.66 - 48.77)), 40); assert.equal(P('VALE3', '20250411'), 53.66); assert.equal(P('VALE3', '20250925'), 58.21);
  perto(40 * 4.89, 195.6, 0.001); perto(40 * (58.21 - 48.77), 377.6, 0.001); perto(40 * (58.21 - 53.66), 182, 0.001); perto(600 - 377.6, 222.4, 0.001);
  diz('cabem 40 ações', '195 reais e 60', 'fecha em 58,21', '377 reais e 60', '182 são lucro', 'ocupa 377');
});

test('salto de abertura na carteira', () => {
  const n = (c) => [soma(CINCO.map((t) => dias.filter((i) => gap(t, i) <= c).length)), dias.filter((i) => media(CINCO.map((t) => gap(t, i))) <= c)];
  const [a, da] = n(-0.02); assert.equal(a, 89); assert.equal(da.length, 5); assert.equal(Math.round(a / 5), 18); assert.equal(da.filter((i) => CINCO.every((t) => gap(t, i) < 0)).length, 4);
  const [b, db] = n(-0.03); assert.equal(Math.round(b / 5), 7); assert.equal(db.length, 0);
  const [c, dc] = n(-0.05); assert.equal(c, 9); assert.equal(dc.length, 0);
  assert.equal(P('WEGE3', '20250430', 1), 47); assert.equal(P('WEGE3', '20250429'), 50.47);
  diz('89 vezes', 'perto de 18 vezes', 'só 5 dias', 'perto de 7 vezes', '9 casos', 'em 4 as cinco');
});

test('contas em reais', () => {
  assert.equal(5 * 1, 5); assert.equal(200 * 2, 400); assert.equal(200 * 2.5, 500); assert.equal(200 * 0.5, 100);
  perto(1000 / 0.1, 10000, 1e-6); assert.equal(10000 / 5, 2000); perto(140000 * 0.2, 28000, 1e-6); perto(28000 * 0.05, 1400, 1e-6); perto(600 / 0.12, 5000, 1e-6);
  assert.equal(4000 + 5000 + 3000, 12000); assert.equal(200 + 150 + 180, 530); assert.equal(12000 * 0.1, 1200); assert.equal(600 - 530, 70); assert.equal(1200 - 1000, 200); assert.equal((1200 - 1000) / 0.1, 2000);
  diz('1.000 dividido por 0,10 dá 10 mil', '28 mil reais', '1.400 reais', '12 mil aplicados, 530 reais', '1.200 num salto', '70 de espaço');
  assert.equal(S.B3.BOVA11.length >= 700, true);
});
