'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-contagem', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
/* Mesmo período do capítulo (até 18/12/2026), ajustado pelas bonificações; dividendo não é descontado. [data, abertura, máxima, mínima, fechamento] */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (v) => v.reduce((a, b) => a + b, 0) / v.length, em100 = (n, t) => Math.round((100 * n) / t), pct = (v) => Math.round(100 * 100 * media(v)) / 100;
const P = (a, d) => { const x = B3[a].find((y) => y[0] === d); assert.ok(x, a + d); return x; }, ix = (a, d) => B3[a].findIndex((x) => x[0] === d);
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };

const mm = (k, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += k[j][4]; return s / n; };
/* tendência de alta da aula: fechamento acima da média de 50 e média de 20 acima da de 50 */
const alta = (k, i) => k[i][4] > mm(k, i, 50) && mm(k, i, 20) > mm(k, i, 50);
/* noDia: o stop já vale no dia da entrada. Saída no preço, ou na abertura se ela vier além. */
function roda(k, i, ent, stop, alvo, noDia) { for (let q = i; q < k.length; q++) { const [, o, h, l] = k[q]; if ((noDia || q > i) && l <= stop + E) return { g: false, q, s: q > i ? Math.min(stop, o) : stop }; if (h >= alvo - E) return { g: true, q, s: q > i ? Math.max(alvo, o) : alvo }; } return null; }

const minima = (k, de, ate) => Math.min(...k.slice(de, ate).map((x) => x[3]));

/* Contagem do capítulo 6: o topo é a maior máxima dos 15 candles anteriores; cada tentativa pede nova máxima menor antes. */
function entradas() {
  const o = [];
  for (const k of Object.values(D)) {
    const usado = new Set();
    for (let i = 60; i < k.length; i++) {
      if (!alta(k, i - 1)) continue;
      let T = i - 15; for (let j = i - 14; j < i; j++) if (k[j][2] >= k[T][2]) T = j;
      let num = 0, armado = false, desde = T + 1, agora = false;
      for (let j = T + 1; j <= i; j++) {
        if (k[j][2] < k[j - 1][2] - E) armado = true;
        else if (k[j][2] > k[j - 1][2] + E && armado) { num++; armado = false; if (j === i) agora = true; else desde = j; }
      }
      if (!agora || num > 2 || k[i - 1][2] >= k[T][2] - E || usado.has(T + '/' + num)) continue;
      usado.add(T + '/' + num);
      const ent = Math.max(k[i][1], k[i - 1][2] + 0.01), stop = minima(k, num === 2 ? desde : T + 1, i) - 0.01, alvo = k[T][2];
      if (alvo <= ent) continue;
      const a = roda(k, i, ent, stop, alvo, 0); if (!a) continue;
      const toca = k.slice(T + 1, i).some((x, z) => x[3] <= mm(k, T + 1 + z, 20));
      o.push({ k, i, T, num, ent, stop, alvo, a, b: roda(k, i, ent, stop, alvo, 1), toca });
    }
  }
  return o;
}
const O = entradas(), H1 = O.filter((x) => x.num === 1), H2 = O.filter((x) => x.num === 2);
for (const x of H2) x.h = H1.find((y) => y.k === x.k && y.T === x.T);
const P2 = H2.filter((x) => x.h), acerto = (s, c = 'a') => s.filter((x) => x[c].g).length, ret = (s, c = 'a') => pct(s.map((x) => x[c].s / x.ent - 1));
const taxa = (s, c = 'a') => em100(acerto(s, c), s.length), risco = (s) => pct(s.map((x) => (x.ent - x.stop) / x.ent)), rel = (x) => (x.alvo - x.ent) / (x.ent - x.stop);
const mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];

test('formato: 30 minutos ou mais, 4 perguntas, limite por bloco, JSON em dia e sem travessão', () => {
  assert.equal(JSON.stringify(aula), G.montar(ID)); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17);
  const n = aula.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0); for (const x of n) assert.ok(x >= 1450 && x <= 1750, String(x)); assert.ok(total >= 25900 && total / 14.2 >= 1800, String(total));
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4); assert.ok(!JSON.stringify(aula).includes('—'));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') for (const [, v] of f.t.i) assert.ok(v >= 0);
});

test('todas as H1 e H2: acerto, média, risco, relação e prazo', () => {
  assert.deepEqual([H1.length, H2.length, acerto(H1), acerto(H1, 'b'), acerto(H2), acerto(H2, 'b')], [191, 78, 121, 106, 34, 30]);
  assert.deepEqual([taxa(H1), taxa(H1, 'b'), taxa(H2), taxa(H2, 'b')], [63, 55, 44, 38]);
  perto(ret(H1), 0.08); perto(ret(H1, 'b'), -0.12); perto(ret(H2), -0.25); perto(ret(H2, 'b'), -0.42);
  perto(media(H1.map(rel)), 1.09); perto(media(H2.map(rel)), 1.75); assert.equal(H1.filter((x) => rel(x) < 1).length, 112);
  assert.deepEqual([H1, H2].map((s) => mediana(s.map((x) => x.a.q - x.i))), [1, 2]);
  diz('191 entradas H1', '63 de cada 100', 'em 44', '55 contra 38', 'menos 0,12 e mais 0,08', 'menos 0,42 a menos 0,25', '1,09 no H1 e de 1,75 no H2', 'Em 112 dos 191 H1', 'em até um pregão', 'metade em até dois', 'São 78 casos');
});

test('depois do H1: topo direto ou H2', () => {
  const direto = [], segunda = [];
  for (const h of H1) {
    const { k, i, alvo } = h; let armado = false;
    for (let j = i; j < k.length; j++) {
      if (j > i) { if (k[j][2] < k[j - 1][2] - E) armado = true; else if (k[j][2] > k[j - 1][2] + E && armado) { segunda.push(h); break; } }
      if (k[j][2] >= alvo - E) { direto.push({ ...h, mesmo: j === i }); break; }
    }
  }
  assert.deepEqual([direto.length, segunda.length, direto.filter((x) => x.mesmo).length, acerto(segunda), segunda.length - acerto(segunda)], [112, 79, 68, 13, 66]);
  assert.equal(em100(112, 191), 59); assert.equal(112 - 68, 44);
  diz('Em 112 das 191', '59 em cada 100', '68 daqueles 112', 'Nas outras 79', 'em 66 delas', 'Só em 13');
});

test('contra um dia qualquer: mesmas distâncias em todo dia de alta do mesmo ativo', () => {
  const comum = (s, noDia) => (100 * s.reduce((t, p) => {
    let g = 0, n = 0;
    for (let i = 60; i < p.k.length; i++) { if (!alta(p.k, i - 1)) continue; const e = p.k[i][1], a = roda(p.k, i, e, (e * p.stop) / p.ent, (e * p.alvo) / p.ent, noDia); if (a) { n++; g += a.g; } }
    return t + g / n;
  }, 0)) / s.length;
  assert.deepEqual([comum(H1, 0), comum(H1, 1), comum(H2, 0), comum(H2, 1)].map(Math.round), [62, 55, 48, 46]);
  diz('em 62', '55 e 55', 'em 48', '38 contra 46');
});

test('os 62 pares: a mesma correção com H1 e H2', () => {
  const h1 = P2.map((x) => x.h), c = (a, b) => P2.filter((x) => x.a.g === a && x.h.a.g === b).length;
  assert.deepEqual([P2.length, acerto(h1), acerto(P2), c(true, false), c(false, true), c(false, false), c(true, true)], [62, 12, 28, 16, 0, 34, 12]);
  const barato = P2.filter((x) => x.ent < x.h.ent - E), outro = P2.filter((x) => x.ent >= x.h.ent - E);
  assert.deepEqual([barato.length, acerto(barato), taxa(barato), outro.length, acerto(outro), taxa(outro)], [42, 16, 38, 20, 12, 60]);
  perto(ret(barato), -0.14); perto(ret(outro), 0.06); perto(ret(barato, 'b'), -0.41); perto(ret(outro, 'b'), -0.08);
  perto(risco(barato), 1.9, 0.05); perto(risco(outro), 2.6, 0.05); assert.ok(media(barato.map(rel)) > media(outro.map(rel)));
  diz('Foram 62 pares', '12 vezes. O H2, 28 vezes', 'sozinha em 16', 'Em 34, as duas perderam', 'Em 12, as duas ganharam', 'Em 42, o H2', '38 em cada 100', '60 em cada 100', 'menos 0,14', 'mais 0,06', 'menos 0,41', 'menos 0,08', '1,9 por cento, contra 2,6');
});

test('H2 que tocou a média de 20 na correção', () => {
  const sim = H2.filter((x) => x.toca), nao = H2.filter((x) => !x.toca);
  assert.deepEqual([sim.length, acerto(sim), taxa(sim), nao.length, acerto(nao), taxa(nao)], [49, 18, 37, 29, 16, 55]);
  perto(ret(sim), -0.37); perto(ret(nao), -0.05); perto(ret(sim, 'b'), -0.44); perto(ret(nao, 'b'), -0.38);
  diz('49 casos, 18 chegaram', '37 em cada 100', '29 casos, 16 chegaram', '55 em cada 100', 'menos 0,37', 'menos 0,05', 'menos 0,44', 'menos 0,38');
});

test('dez pregões depois do stop do H2', () => {
  const f = H2.filter((x) => !x.a.g && x.a.q + 10 < x.k.length), r = f.map((x) => x.k[x.a.q + 10][4] / x.k[x.a.q][4] - 1);
  let n = 0, baixo = 0, soma = 0;
  for (const k of Object.values(D)) for (let i = 60; i + 10 < k.length; i++) { n++; baixo += k[i + 10][4] < k[i][4]; soma += k[i + 10][4] / k[i][4] - 1; }
  const abaixo = r.filter((v) => v < 0).length;
  assert.deepEqual([f.length, abaixo, em100(abaixo, f.length), em100(baixo, n)], [43, 16, 37, 47]); perto(pct(r), -0.15); perto((100 * soma) / n, 0.4);
  diz('43 casos', 'do stop em 16', '37 em cada 100', 'seriam 47', 'menos 0,15', 'mais 0,40');
});

test('casos reais falados', () => {
  assert.deepEqual([P('BOVA11', '20260225')[2], P('BOVA11', '20260304')[1], P('BOVA11', '20260305')[3], P('BOVA11', '20260312')[3]], [188.96, 182.07, 176.41, 175.02]);
  perto(P('BOVA11', '20260306')[2] + 0.01, 177.75); perto(182.07 - 176.95, 5.12); perto(177.75 - 175.10, 2.65); assert.ok(182.07 - 177.75 > 4);
  assert.deepEqual([P('WEGE3', '20240801')[2], P('WEGE3', '20240805')[3], P('WEGE3', '20240808')[2], P('WEGE3', '20240809')[2], P('WEGE3', '20240815')[2]], [52.93, 47.57, 50.15, 50.1, 53.08]);
  perto(49.15 - 47.56, 1.59); perto(52.93 - 49.15, 3.78); perto(50.11 - 48.24, 1.87); perto(52.93 - 50.11, 2.82); perto(3.78 / 1.59, 2.4, 0.05); perto(2.82 / 1.87, 1.5, 0.05); perto(50.11 - 49.15, 1, 0.05);
  assert.deepEqual([P('PETR4', '20260903')[2], P('PETR4', '20260904')[2], P('PETR4', '20260910')[2], P('PETR4', '20260915')[2]], [49.19, 47.45, 49.6, 50.7]); assert.ok(P('PETR4', '20261023')[2] > 59);
  assert.deepEqual([P('WEGE3', '20260805')[2], P('WEGE3', '20260814')[3], P('WEGE3', '20260826')[2]], [49.96, 46.66, 50.52]); perto(P('WEGE3', '20260811')[2] + 0.01, 47.95); perto(P('WEGE3', '20260814')[2] + 0.01, 47.62);
  perto(47.62 - 46.65, 0.97); perto(49.96 - 47.62, 2.34); perto(2.34 / 0.97, 2.4, 0.05); assert.equal(ix('WEGE3', '20260826') - ix('WEGE3', '20260817'), 7);
  assert.deepEqual([P('ITUB4', '20261006')[2], P('ITUB4', '20261014')[3], P('ITUB4', '20261023')[3]], [50.85, 48.14, 47.53]); perto(P('ITUB4', '20261008')[2] + 0.01, 49.86); perto(P('ITUB4', '20261019')[2] + 0.01, 48.76);
  assert.deepEqual(P('ITUB4', '20261026').slice(1, 5), [42, P('ITUB4', '20261026')[2], 39.59, 41.7]);
});

test('contas de exemplo', () => {
  assert.deepEqual([Math.floor(300 / 5.12), Math.floor(300 / 2.65)], [58, 113]); perto(58 * 5.12, 300, 5); perto(113 * 2.65, 300, 1);
  assert.equal(127645 - 127295, 350); perto(350 * 0.2, 70); assert.equal(Math.floor(300 / 70), 4); assert.equal(4 * 70, 280); assert.equal(127300 - 5, 127295); assert.equal(127640 + 5, 127645);
  /* máximas da pergunta falada: 40, 39, 38, 39, 38,50, 40 */
  const conta = (m) => { let n = 0, armado = false; const o = []; for (let j = 1; j < m.length; j++) { if (m[j] < m[j - 1]) armado = true; else if (m[j] > m[j - 1] && armado) { o.push(j); n++; armado = false; } } return o; };
  assert.deepEqual(conta([40, 39, 38, 39, 38.5, 40]), [3, 5]); assert.deepEqual(conta([30, 29, 28, 29, 30, 31]), [3]);
  diz('58 cotas no H1 e 113 no H2', '350 pontos, 70 reais', '4 contratos, 280 reais', '20 centavos', '10 reais', 'perto de 600 reais');
});
