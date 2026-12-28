'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-sequencias', aula = require('../cursos/videoaulas/' + ID + '.cjs'), J = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = aula.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, b.q.e, ...b.q.o] : [])]).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length;

/* Séries com as bonificações ajustadas: [data, abertura, máxima, mínima, fechamento]. */
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.filter((x) => x[0] <= '20261221').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));

/* Molde de contagem: compra no fechamento acima da maior máxima dos n pregões anteriores; stop na menor mínima
 * desses dias e do dia; alvo de 2 vezes o risco; uma posição por ativo; stop vale antes do alvo; gap sai na abertura. */
function operacoes(n) {
  const o = [];
  for (const [t, L] of Object.entries(D)) for (let i = n; i < L.length; i++) {
    const w = L.slice(i - n, i); if (L[i][4] <= Math.max(...w.map((x) => x[2]))) continue;
    const e = L[i][4], s = Math.min(...w.map((x) => x[3]), L[i][3]), r = e - s; if (r <= 0) continue;
    let j = i + 1, res = null;
    for (; j < L.length; j++) { const y = L[j]; if (y[3] <= s) { res = (Math.min(y[1], s) - e) / r; break; } if (y[2] >= e + 2 * r) { res = (Math.max(y[1], e + 2 * r) - e) / r; break; } }
    if (res === null) break;
    o.push({ t, ent: L[i][0], sai: L[j][0], e, s, res, dias: j - i }); i = j;
  }
  return o;
}
const porSaida = (o) => [...o].sort((a, b) => a.sai.localeCompare(b.sai) || a.ent.localeCompare(b.ent) || a.t.localeCompare(b.t));
const porEntrada = (o) => [...o].sort((a, b) => a.ent.localeCompare(b.ent) || a.t.localeCompare(b.t));
const fila = (g) => { let c = 0, m = 0; for (const x of g) { c = x ? 0 : c + 1; m = Math.max(m, c); } return m; };
const O = porSaida(operacoes(5)), RES = O.map((x) => x.res), ACERTOS = RES.map((x) => x > 0);
const embaralha = (R, a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const conta = (q, f) => { let s = 10000, topo = s, dd = 0, min = s; for (const g of q) { s *= 1 + g * f; topo = Math.max(topo, s); dd = Math.max(dd, 1 - s / topo); min = Math.min(min, s); } return { fim: s, dd: dd * 100, topo, min }; };
const depois = (lista) => { const p = [0, 0], g = [0, 0]; for (let i = 1; i < lista.length; i++) { const z = lista[i - 1].res > 0 ? g : p; z[0] += lista[i].res > 0; z[1]++; } return { p, g }; };

test('aula de sequências: 30 minutos, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const n = J.blocos.map((b) => V.texto(b).length); assert.ok(soma(n) / 14.2 >= 1800, soma(n) + ' letras'); assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' '));
  assert.equal(J.blocos.filter((b) => b.q).length, 4); assert.ok(J.fontes.length >= 4);
  assert.ok(!/—/.test(le(`cursos/videoaulas/${ID}.cjs`)));
  for (const b of aula.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) { assert.ok(x[1] >= 0, b.t); assert.ok(x[2].length <= 11, x[2]); }
});

test('o molde: 106 operações, 44 ganhos, média, duração e saldo por ativo', () => {
  assert.equal(O.length, 106); assert.equal(ACERTOS.filter(Boolean).length, 44); perto(media(RES), 0.24, 0.005);
  perto(media(O.filter((x) => x.res > 0).map((x) => x.dias)), 40, 0.5); perto(media(O.filter((x) => x.res <= 0).map((x) => x.dias)), 24, 0.5);
  const por = Object.fromEntries(Object.keys(D).map((t) => { const a = O.filter((x) => x.t === t); return [t, [a.length, fila(a.map((x) => x.res > 0)), +soma(a.map((x) => x.res)).toFixed(1)]]; }));
  assert.deepEqual(Object.fromEntries(Object.entries(por).map(([t, v]) => [t, v[1]])), { PETR4: 5, VALE3: 3, ITUB4: 3, GGBR4: 4, WEGE3: 6, BOVA11: 4 });
  assert.deepEqual([por.WEGE3[0], por.WEGE3[2], por.PETR4[0], por.PETR4[2], por.ITUB4[0], por.ITUB4[2]], [18, 0.1, 14, -0.1, 21, 8.9]); assert.ok(Object.values(por).every((v) => v[0] < 25));
  diz('106 operações', 'Ganharam 44', '41 em 100', '0,24 vez o risco', '24 pregões', 'leva 40', '8,9 vezes o risco', 'WEG, seis', 'Petrobras, cinco');
});

test('a moeda não lembra: dia seguinte a sequências de queda e de alta', () => {
  const base = [0, 0], cai = {}, sobe = {};
  for (const L of Object.values(D)) { let q = 0, a = 0; for (let i = 1; i < L.length; i++) { const r = L[i][4] - L[i - 1][4]; if (i > 1) { base[0] += r > 0; base[1]++; for (let k = 1; k <= 5; k++) { if (q >= k) { (cai[k] ||= [0, 0])[0] += r > 0; cai[k][1]++; } if (a >= k) { (sobe[k] ||= [0, 0])[0] += r > 0; sobe[k][1]++; } } } q = r < 0 ? q + 1 : 0; a = r > 0 ? a + 1 : 0; } }
  const pc = (v) => +((100 * v[0]) / v[1]).toFixed(1);
  perto(pc(base), 50); assert.deepEqual([1, 2, 3, 4, 5].map((k) => pc(cai[k])), [49.8, 48.1, 49.7, 48.7, 50]); assert.deepEqual([cai[4][1], cai[5][1]], [275, 140]);
  assert.deepEqual([pc(sobe[3]), pc(sobe[5]), sobe[3][1], sobe[5][1]], [46.7, 46.3, 550, 121]);
  diz('50 de cada 100', '49,8', 'o seguinte subiu 49,8', '48.', '49,7', '48,7', '275 casos', '140 casos', '46,7', '46,3', '550 e de 121');
});

test('depois de perda e depois de ganho, no mesmo ativo e nas duas ordens', () => {
  const m = { p: [0, 0], g: [0, 0] }; for (const t of Object.keys(D)) { const d = depois(O.filter((x) => x.t === t).sort((a, b) => a.ent.localeCompare(b.ent))); for (const k of ['p', 'g']) { m[k][0] += d[k][0]; m[k][1] += d[k][1]; } }
  assert.deepEqual([m.p, m.g], [[23, 56], [18, 44]]); assert.equal(Math.round((100 * 23) / 56), 41); assert.equal(Math.round((100 * 18) / 44), 41);
  assert.deepEqual(depois(O).p, [15, 61]); assert.deepEqual(depois(porEntrada(O)).p, [23, 61]);
  diz('56 casos, 23 ganhos', '44 casos, 18 ganhos', '41 por cento de acerto', '15 vezes em 61', '23 em 61');
});

test('chances de sequência com o acerto do molde e a fila real', () => {
  const a = 44 / 106, c = (k) => Math.round(100 * S.chanceSequencia(106, k, a));
  assert.deepEqual([5, 8, 10, 12, 14].map(c), [97, 45, 18, 6, 2]); perto(100 * (1 - a) ** 3, 20, 0.5); assert.equal(Math.round(100 * (1 - a)), 58);
  diz('62 em 106', '58 em 100', '20 por cento', '97 em 100', '45 em 100', '18 em 100', '6 chances em 100', 'Catorze, 2 em 100');
  assert.equal(fila(ACERTOS), 8);
  const R = S.rng(7), mx = []; for (let v = 0; v < 10000; v++) mx.push(fila(embaralha(R, ACERTOS))); mx.sort((x, y) => x - y);
  assert.equal(mx[5000], 7); assert.equal(Math.round((100 * mx.filter((x) => x >= 8).length) / 1e4), 44); assert.equal(Math.round(mx.filter((x) => x >= 11).length / 100), 8);
  diz('A maior fila típica foi de sete', '44 de cada 100', '8 de cada 100 ordens, a fila chegou a onze ou mais');
  let cur = [], pior = []; for (const x of O) { cur = x.res <= 0 ? [...cur, x] : []; if (cur.length > pior.length) pior = cur; }
  assert.deepEqual(pior.map((x) => x.t).sort(), ['GGBR4', 'ITUB4', 'PETR4', 'PETR4', 'VALE3', 'WEGE3', 'WEGE3', 'WEGE3']); assert.ok(pior[0].sai >= '20260420' && pior.at(-1).sai <= '20260710');
  for (const [n, q, f] of [[10, 70, 7], [20, 42, 6]]) { const o = porSaida(operacoes(n)); assert.deepEqual([o.length, fila(o.map((x) => x.res > 0))], [q, f]); }
  diz('70 operações e fila máxima de sete', '42 operações e fila de seis');
});

test('a fila real com 1, 2, 5, 10 e 20 por cento, e as dez mil ordens', () => {
  const r = Object.fromEntries([0.01, 0.02, 0.05, 0.1, 0.2].map((f) => [f, conta(RES, f)]));
  assert.deepEqual([0.01, 0.02, 0.05, 0.1].map((f) => [Math.round(r[f].fim), +r[f].dd.toFixed(1)]), [[12772, 10.7], [15922, 20.4], [26829, 44.9], [41183, 73]]);
  assert.deepEqual([r[0.2].topo, r[0.2].min, r[0.2].fim].map(Math.round), [126248, 738, 20824]);
  assert.deepEqual([0.01, 0.05, 0.1].map((f) => +(100 * (1 - (1 - f) ** 8)).toFixed(1)), [7.7, 33.7, 57]);
  diz('12.772', '10,7 por cento', '15.922', '26.829', '41.183', '73 por cento', 'sobraram 27', '7,7 por cento', 'Custa 34', '57 com risco de 10', '126 mil', '738 reais', '20.824');
  const t = {}; for (const f of [0.01, 0.02, 0.05, 0.1]) { const R = S.rng(9); let a = 0, b = 0; for (let v = 0; v < 10000; v++) { const d = conta(embaralha(R, RES), f).dd; if (d >= 30) a++; if (d >= 50) b++; } t[f] = [a / 100, b / 100]; }
  assert.equal(t[0.01][0], 0); perto(t[0.02][0], 1.5); assert.equal(Math.round(t[0.05][0]), 92); assert.equal(Math.round(t[0.1][0]), 100);
  assert.deepEqual([t[0.01][1], t[0.02][1], Math.round(t[0.05][1]), Math.round(t[0.1][1])], [0, 0, 13, 97]);
  diz('1,5 em cada 100', '92 em cada 100', 'Com 10, todas', '13 em cada 100', '97 em cada 100');
});

test('casos no gráfico: WEG, posições juntas, gap da Petrobras', () => {
  const w = O.filter((x) => x.t === 'WEGE3' && x.ent >= '20250401' && x.ent <= '20250830').sort((a, b) => a.ent.localeCompare(b.ent));
  assert.deepEqual(w.map((x) => [x.ent, x.e, x.res > 0]), [['20250424', 48.59, false], ['20250513', 44, false], ['20250626', 43.07, false], ['20250716', 41.12, false], ['20250806', 38.16, false], ['20250822', 37.5, true]]);
  assert.equal(w[0].s, 45.21); assert.equal(w[5].sai, '20251027'); perto(w[5].e + 2 * (w[5].e - w[5].s), 42);
  perto(100 * (1 - 0.99 ** 5), 5, 0.15);
  const abertas = (d) => O.filter((x) => x.ent <= d && x.sai > d), dias = D.PETR4.map((x) => x[0]);
  assert.equal(Math.max(...dias.map((d) => abertas(d).length)), 6); assert.deepEqual([abertas('20240621').length, abertas('20240621').filter((x) => x.res > 0).length], [6, 5]);
  const p = O.find((x) => x.t === 'PETR4' && x.ent === '20240125'); assert.deepEqual([p.e, p.s, p.sai], [39.28, 37.23, '20240308']); perto(p.res, -1.65, 0.005);
  assert.ok(O.some((x) => x.t === 'BOVA11' && x.sai === '20240308' && x.res < 0));
  diz('48,59', '45,21', '41,12', '38,16', '37,50', '42 reais', '39,28', '37,23', '1,65 vez o risco', '21 de junho de 2024', 'cinco ganharam e uma perdeu');
});

test('contas em reais e os números do simulador de Tharp', () => {
  assert.equal(0.12 * 8000, 960); assert.equal(960 / 10, 96); assert.equal(200 * 0.2, 40); assert.equal(Math.floor(96 / 40), 2); assert.equal(8 * 10, 80); assert.equal(12 * 10, 120); assert.equal(10 * 80, 800);
  assert.equal(0.12 * 6000, 720); assert.equal(Math.floor(72 / 40), 1); assert.equal(Math.round(100 / 3), 33);
  diz('960 reais', '96 reais', '40 reais por contrato', '80 reais', '120', '720 reais', '72 por operação', '33');
  /* Citados do livro (Super Trader, tabela do simulador): não são contas nossas. */
  diz('20 em cada 100', '0,8 vez o risco', '98,7 em 100', '46,6 em 100', 'ruína é de 31', '0,8 em 100', '10,5', '12 perdas');
});
