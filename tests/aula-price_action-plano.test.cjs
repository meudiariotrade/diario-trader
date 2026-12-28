/* Videoaula price_action-plano: refaz toda conta e estatística falada. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-plano', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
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
test('formato: 30 minutos ou mais, 4 perguntas, limite por bloco, JSON em dia e sem travessão', () => {
  assert.equal(JSON.stringify(aula), G.montar(ID)); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17);
  const n = aula.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0); for (const x of n) assert.ok(x >= 1450 && x <= 1750, String(x)); assert.ok(total >= 25900 && total / 14.2 >= 1800, String(total));
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4); assert.ok(!JSON.stringify(aula).includes('—'));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') for (const [, v] of f.t.i) assert.ok(v >= 0);
});

const menor = (k, j) => k[j][2] < k[j - 1][2] - E, maxima = (k, de, ate) => Math.max(...k.slice(de, ate).map((x) => x[2]));

/* A regra do capítulo: duas máximas descendentes e o gatilho, uma operação por vez em cada ativo. */
function pullbacks() {
  const o = [];
  for (const k of Object.values(D)) {
    let livre = 0;
    for (let i = 60; i < k.length; i++) {
      if (i < livre || !alta(k, i - 1) || !(menor(k, i - 1) && menor(k, i - 2) && k[i][2] > k[i - 1][2] + E)) continue;
      const ent = Math.max(k[i][1], k[i - 1][2] + 0.01), alvo = maxima(k, i - 15, i), stop = minima(k, i - 3, i) - 0.01; if (alvo <= ent) continue;
      const a = roda(k, i, ent, stop, alvo, 0); if (!a) continue; const b = roda(k, i, ent, stop, alvo, 1); let n = 0; for (let j = i - 1; menor(k, j); j--) n++;
      o.push({ k, i, ent, stop, alvo, a, b, n, gap: k[i][1] > k[i - 1][2] + 0.01 + E }); livre = a.q + 1;
    }
  }
  return o;
}

/* Quatro saídas sobre a mesma entrada e o mesmo stop inicial; devolve o retorno (fração) e o candle da última saída. */
function sai(x, modo, noDia) {
  const { k, i, ent, stop } = x, r = ent - stop; let st = stop, parte = 0, resto = 1;
  const alvo = modo === 'topo' ? x.alvo : modo === 'dois' ? ent + 2 * r : null;
  for (let q = i; q < k.length; q++) {
    const [, o, h, l] = k[q];
    if (modo === 'movel' && q >= i + 2) st = Math.max(st, k[q - 1][3] - 0.01);
    if ((noDia || q > i) && l <= st + E) { const s = q > i ? Math.min(st, o) : st; return { p: parte + resto * (s / ent - 1), q, s }; }
    const vende = (n) => (q > i ? Math.max(n, o) : n);
    if (modo === 'metade' && resto === 1 && h >= ent + r - E) { parte = 0.5 * (vende(ent + r) / ent - 1); resto = 0.5; st = ent; if (h >= ent + 2 * r - E) return { p: parte + 0.5 * (vende(ent + 2 * r) / ent - 1), q }; continue; }
    if (alvo !== null && h >= alvo - E) return { p: parte + resto * (vende(alvo) / ent - 1), q, s: vende(alvo) };
    if (modo === 'metade' && resto === 0.5 && h >= ent + 2 * r - E) return { p: parte + resto * (vende(ent + 2 * r) / ent - 1), q };
  }
  return null;
}
const MODOS = ['topo', 'dois', 'metade', 'movel'], porData = [...H1].sort((a, b) => a.k[a.i][0].localeCompare(b.k[b.i][0]));
const taxa1 = (s) => em100(s.filter((x) => x.a.g).length, s.length), rel = (x) => (x.alvo - x.ent) / (x.ent - x.stop), mediana = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const res = (s, m, nd = 0) => s.map((x) => sai(x, m, nd)).filter(Boolean), ganhos = (r) => r.filter((x) => x.p > 0), med = (r) => pct(r.map((x) => x.p)), por100 = (r) => (100 * ganhos(r).length) / r.length;
const comum = (s, noDia) => (100 * s.reduce((t, p) => {
  let g = 0, n = 0;
  for (let i = 60; i < p.k.length; i++) { if (!alta(p.k, i - 1)) continue; const e = p.k[i][1], a = roda(p.k, i, e, (e * p.stop) / p.ent, (e * p.alvo) / p.ent, noDia); if (a) { n++; g += a.g; } }
  return t + g / n;
}, 0)) / s.length;

test('o que o curso mediu: H1, H2, dia comum e pullback', () => {
  const H2 = O.filter((x) => x.num === 2), PB = pullbacks();
  assert.deepEqual([H1.length, taxa1(H1), taxa1(H2), Math.round(comum(H1, 0)), Math.round(comum(H2, 0)), PB.length, taxa1(PB), Math.round(comum(PB, 0))], [191, 63, 44, 62, 48, 162, 49, 48]);
  assert.match(le('cursos/price_action/12.md'), /só 38 casos/);
  diz('63 de cada 100', 'Um dia comum, na mesma alta: 62', 'ficou em 44, contra 48', 'ficou em 49, contra 48', 'em 162 casos', 'só 38 casos', '191 entradas');
});

test('quatro saídas nas 191 entradas', () => {
  const R = MODOS.map((m) => res(H1, m));
  assert.deepEqual(R.map((r) => r.length), [191, 191, 191, 191]);
  assert.deepEqual(R.map((r) => Math.round(por100(r))), [63, 35, 52, 39]);
  [0.08, -0.11, -0.03, 0.03].forEach((v, j) => { perto(med(R[j]), v); assert.ok(Math.abs(med(R[j])) < 0.25); });
  MODOS.forEach((m, j) => perto(med(res(H1, m, 1)), [-0.12, -0.22, -0.18, -0.18][j]));
  perto(med(ganhos(R[0])), 1.37); perto(med(R[0].filter((x) => x.p < 0)), -2.16); perto(med(ganhos(R[3])), 2.51); perto(med(R[3].filter((x) => x.p < 0)), -1.54);
  assert.equal(Math.round(100 - por100(R[3])), 61);
  assert.equal(mediana(H1.map((x) => sai(x, 'topo', 0).q - x.i)), 1);
  perto(0.08 - 0.10, -0.02);
  diz('63 ganhos em 100', 'o risco, 35', 'Na parcial, 52', 'móvel, 39', 'mais 0,08 por cento', 'menos 0,11', 'menos 0,03', 'mais 0,03', 'menos 0,12, menos 0,22, menos 0,18 e menos 0,18', '1,37', '2,16', '2,51', '1,54', '61 vezes em 100', 'até o pregão seguinte', 'Passa a menos 0,02');
});

test('o item 6 posto à prova, os empates e as duas metades', () => {
  const sim = H1.filter((x) => rel(x) >= 1.5 - E), nao = H1.filter((x) => rel(x) < 1.5 - E), a = res(sim, 'topo'), b = res(nao, 'topo');
  assert.deepEqual([sim.length, nao.length, Math.round(por100(a)), Math.round(por100(b))], [41, 150, 29, 73]);
  perto(med(a), -0.20); perto(med(b), 0.15); perto(med(res(sim, 'topo', 1)), -0.53); perto(med(res(nao, 'topo', 1)), -0.01);
  const g = (r) => med(ganhos(r)), p = (r) => -med(r.filter((x) => x.p <= 0));
  perto(g(a), 3.90); perto(p(a), 1.89); perto(g(b), 1.10); perto(p(b), 2.35);
  assert.equal(Math.round((100 * 1.89) / 5.79), 33); perto(3.90 + 1.89, 5.79); assert.equal(Math.round((100 * 2.35) / (1.10 + 2.35)), 68);
  const meio = (s, de, ate) => s.filter((x) => x.k[x.i][0] >= de && x.k[x.i][0] < ate);
  const m = [['0', '20250701'], ['20250701', '9']].map(([de, ate]) => [meio(sim, de, ate).length, med(res(meio(sim, de, ate), 'topo')), med(res(meio(nao, de, ate), 'topo'))]);
  assert.deepEqual(m.map((x) => x[0]), [21, 20]); perto(m[0][1], -0.44); perto(m[0][2], -0.02); perto(m[1][1], 0.06); perto(m[1][2], 0.24);
  assert.equal(Math.round(191 / 41), 5);
  diz('Passaram no filtro 41', 'recusadas 150', '29 de cada 100', '73 de cada 100', 'menos 0,20', 'mais 0,15', 'menos 0,53', 'menos 0,01', '3,90', '1,89', '5,79', '33 em 100', '1,10', '2,35', '68 em 100', 'menos 0,44', 'menos 0,02', 'mais 0,06', 'mais 0,24', '21 e 20 casos', 'sobrariam 41', 'quase cinco vezes');
});

test('stop menor que um candle médio contra stop largo', () => {
  const amp = (x) => media(x.k.slice(x.i - 20, x.i).map((y) => y[2] - y[3]));
  const c = H1.filter((x) => x.ent - x.stop < amp(x)), l = H1.filter((x) => x.ent - x.stop >= amp(x)), a = res(c, 'topo'), b = res(l, 'topo');
  assert.deepEqual([c.length, l.length, Math.round(por100(a)), Math.round(por100(b))], [115, 76, 59, 70]); perto(med(a), -0.04); perto(med(b), 0.25);
  diz('59 de cada 100', 'menos 0,04', '70 em 100', 'mais 0,25');
});

test('ritmo, blocos de 30, a conta dos 50 e a pausa', () => {
  const pregoes = D.PETR4.length - 60, mes = 191 / (pregoes / 21), ano = 191 / 6 / (pregoes / 250);
  perto(mes, 5.9, 0.05); assert.equal(Math.round(ano), 12); perto(50 / mes, 8.5, 0.1); assert.ok(50 / ano > 4);
  const S = res(porData, 'topo'), blocos = []; for (let i = 0; i + 30 <= S.length; i++) blocos.push(S.slice(i, i + 30));
  const g = blocos.map((b) => ganhos(b).length), m = blocos.map(med);
  assert.deepEqual([blocos.length, Math.max(...g), Math.min(...g), blocos.filter((b) => media(b.map((x) => x.p)) > 0).length], [162, 28, 14, 96]); perto(Math.min(...m), -0.52); perto(Math.max(...m), 0.87);
  const z = 1.96, p = 22 / 50, d = 1 + (z * z) / 50, c = (p + (z * z) / 100) / d, h = (z * Math.sqrt((p * (1 - p)) / 50 + (z * z) / 10000)) / d;
  assert.deepEqual([Math.round(100 * (c - h)), Math.round(100 * (c + h))], [31, 58]); perto((100 * 100) / 280, 35.7, 0.05); assert.equal(10 * 150, 1500);
  diz('5,9 operações por mês', 'umas 12 por ano', 'oito meses e meio', 'mais de quatro anos', '162 blocos', '28 ganhos em 30', 'O pior, 14', 'menos 0,52', 'mais 0,87', '96 tiveram', '22 acertos em 50', 'entre 31 e 58', 'empate pede 35,7', 'são 1.500');
});

const linha = (a, d, ent) => { const x = H1.find((y) => y.k === D[a] && y.k[y.i][0] === d); assert.ok(x, a + d); perto(x.ent * fator(a, d), ent); return x; };
const fator = (a, d) => (AJ[a] || []).reduce((f, [q, m]) => (d < q ? f * m : f), 1);
/* os casos da aula, com os preços de tela (sem ajuste) */
const caso = (a, d) => { const x = linha(a, d, ENT[a + d]); const f = fator(a, d), k = B3[a].map((y) => y.slice(0, 5)); const i = k.findIndex((y) => y[0] === d); return { k, i, ent: ENT[a + d], stop: Math.round((x.stop * f) * 100) / 100, alvo: Math.round((x.alvo * f) * 100) / 100 }; };
const ENT = { ITUB420250224: 32.87, GGBR420250916: 16.82, ITUB420250507: 34.92, PETR420260402: 49.3, BOVA1120260930: 183.99, VALE320260203: 86.42 };

test('Itaú de fevereiro e Gerdau de setembro', () => {
  const i = caso('ITUB4', '20250224'); assert.deepEqual([i.stop, i.alvo], [32.53, 35.3]); assert.equal(P('ITUB4', '20250224')[1], 32.87); assert.equal(P('ITUB4', '20250224')[3], 32.32);
  perto((i.alvo - i.ent) / (i.ent - i.stop), 7, 0.2); assert.equal(Math.floor(200 / 0.34), 588); perto(588 * 32.87, 19300, 50); assert.ok(P('ITUB4', '20250218')[1] < P('ITUB4', '20250217')[3]);
  const g = caso('GGBR4', '20250916'); assert.deepEqual([g.stop, g.alvo], [16.22, 17.69]); assert.ok((g.alvo - g.ent) / (g.ent - g.stop) < 1.5);
  assert.equal(B3.GGBR4.slice(g.i + 1).find((x) => x[2] >= 17.69)[0], '20251009'); perto(100 * (17.69 / 16.82 - 1), 5.2, 0.05);
  const dois = sai(g, 'dois', 0), mov = sai(g, 'movel', 0); perto(16.82 + 2 * 0.6, 18.02); assert.equal(g.k[dois.q][0], '20251017'); perto(100 * dois.p, 7.1, 0.05);
  assert.equal(g.k[mov.q][0], '20250919'); perto(mov.s, 16.66); perto(100 * mov.p, -1, 0.06);
  diz('em 32,87', 'em 32,53', 'em 35,30', 'sete vezes', '32,32', '588', '19 mil e 300', '18 de fevereiro', 'em 16,82', 'em 16,22', 'em 17,69', '9 de outubro', 'mais 5,2 por cento', '18,02: mais 7,1', 'em 16,66', 'Perda de 1 por cento');
});

test('Itaú de maio nas quatro saídas', () => {
  const c = caso('ITUB4', '20250507'); assert.deepEqual([c.stop, c.alvo], [34.41, 35.68]); const acoes = Math.floor(200 / 0.51); assert.equal(acoes, 392);
  const [t, d, m, v] = MODOS.map((x) => sai(c, x, 0)); assert.deepEqual([c.k[t.q][0], c.k[d.q][0], c.k[m.q][0], c.k[v.q][0]], ['20250508', '20250508', '20250508', '20250521']);
  [2.2, 2.9, 2.4, 8.4].forEach((p, j) => perto(100 * [t, d, m, v][j].p, p, 0.05)); perto(v.s, 37.85); perto(34.92 + 0.51, 35.43); perto(34.92 + 1.02, 35.94); assert.equal(P('ITUB4', '20250508')[1], 35.6);
  [[t, 298], [d, 400], [m, 333], [v, 1149]].forEach(([x, r]) => perto(x.p * c.ent * acoes, r, 1));
  diz('em 34,92', 'em 34,41', 'em 35,68', '51 centavos', '392 ações', '2,2 por cento', '298 reais', '35,94', '2,9 por cento', '400 reais', '35,43', '2,4 por cento', '35,60', '333 reais', '37,85', '8,4 por cento', '1.149 reais');
});

test('BOVA11, Vale e o salto da Petrobras', () => {
  const b = caso('BOVA11', '20260930'); assert.deepEqual([b.stop, b.alvo], [178.67, 185.9]);
  const [t, d, , v] = MODOS.map((x) => sai(b, x, 0)); assert.deepEqual([b.k[t.q][0], b.k[d.q][0], b.k[v.q][0]], ['20261002', '20261005', '20261006']); perto(d.s, 203.61); perto(v.s, 202.49);
  perto(100 * t.p, 1.7, 0.05); perto(100 * d.p, 10.7, 0.05); perto(100 * v.p, 10.1, 0.05);
  const x = caso('VALE3', '20260203'); assert.deepEqual([x.stop, x.alvo], [83.99, 89.5]); const [a, e, , f] = MODOS.map((m) => sai(x, m, 0));
  assert.deepEqual([x.k[a.q][0], x.k[e.q][0], x.k[f.q][0]], ['20260204', '20260212', '20260205']); perto(100 * a.p, 3.6, 0.05); perto(100 * e.p, 5.6, 0.05); perto(100 * f.p, 1.3, 0.05); assert.equal(Math.floor(200 / 2.43), 82); perto(82 * (89.5 - 86.42), 253, 0.5);
  const p = caso('PETR4', '20260402'); assert.equal(p.stop, 46.76); assert.equal(P('PETR4', '20260408')[1], 44.7); const s = sai(p, 'topo', 0); assert.equal(p.k[s.q][0], '20260408'); perto(s.s, 44.7);
  assert.equal(Math.floor(200 / 2.54), 78); perto(78 * 2.54, 198, 0.5); perto(78 * 4.6, 358, 1);
  diz('em 183,99', 'em 185,90', '1,7 por cento', '203,61', 'mais 10,7', 'mais 10,1', 'em 86,42', 'em 89,50', 'mais 3,6', '253 reais', 'mais 5,6', 'com 1,3', 'em 49,30', 'em 46,76', '78 ações', 'em 44,70', '198 reais', 'A real, 358');
});

test('mini-índice e travas da folha', () => {
  assert.equal(300 * 0.2, 60); assert.equal(Math.floor(150 / 60), 2); assert.equal(3 * 150, 450); assert.ok(3 * 60 > 150);
  diz('300 pontos custa 60 reais', 'Cabem 2 contratos, 120 reais', '450 de perda');
});
