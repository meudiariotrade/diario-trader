'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), L = require('../src/studies/curso-leitor-v1686.js'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-elliott', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d), pc = (s, n) => Math.round((s / n) * 100), media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };

/** Topos e fundos alternados, com n candles de cada lado: [índice, 1 topo | −1 fundo, preço]. */
function pontos(v, n) {
  const p = [], z = [];
  for (let i = n; i < v.length - n; i++) { const w = v.slice(i - n, i + n + 1); if (w.every((x, j) => j === n || x[2] < v[i][2])) p.push([i, 1, v[i][2]]); if (w.every((x, j) => j === n || x[3] > v[i][3])) p.push([i, -1, v[i][3]]); }
  for (const q of p) { const u = z.at(-1); if (u && u[1] === q[1]) { if ((q[2] - u[2]) * q[1] > 0) z[z.length - 1] = q; } else z.push(q); }
  return z;
}
/** Toda sequência de 6 pontos é candidata a 5 ondas. Regras: a 2 não devolve a 1; a 3 não é a menor (em %); a 4 não entra na 1. */
function ondas(series, n) {
  const o = [];
  for (const [t, v] of series) { const z = pontos(v, n); for (let i = 5; i < z.length; i++) { const q = z.slice(i - 5, i + 1), s = -q[0][1], p = q.map((x) => x[2]), w = [[0, 1], [2, 3], [4, 5]].map(([a, b]) => Math.abs(p[b] / p[a] - 1)); const r = [(p[2] - p[0]) * s > 0, !(w[1] < w[0] && w[1] < w[2]), (p[4] - p[1]) * s > 0]; o.push({ t, v, q, s, p, w, r, ok: r.every(Boolean) }); } }
  return o;
}
function rng(s) { return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Mesmos dias (abertura, máxima, mínima e fechamento contra a véspera) em ordem sorteada. */
function embaralha(v, semente) { const b = v.slice(1).map((x, i) => [1, 2, 3, 4].map((j) => x[j] / v[i][4])), r = rng(semente); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } let p = v[0][4]; return [v[0], ...b.map((q, i) => { const x = [v[i + 1][0], ...q.map((k) => p * k)]; p *= q[3]; return x; })]; }
/** Nas válidas: quinta passa do fim da terceira, quinta parecida com a primeira e volta até a onda 4 antes de passar o fim da quinta. */
function depois(validas) {
  let cinco = 0, igual = 0, volta = 0, n = 0;
  for (const { v, q, s, p, w } of validas) { cinco += (p[5] - p[3]) * s > 0; const k = w[2] / w[0]; igual += k >= 0.8 && k <= 1.2; for (let j = q[5][0] + 1; j < v.length; j++) { if (s > 0 ? v[j][2] > p[5] : v[j][3] < p[5]) { n++; break; } if (s > 0 ? v[j][3] <= p[4] : v[j][2] >= p[4]) { n++; volta++; break; } } }
  return { cinco, igual, volta, n };
}
const REAL = ondas(Object.entries(D), 2), VALIDAS = REAL.filter((x) => x.ok);

/** Pivôs de alta (2 vizinhos) acionados no fechamento; stop 1 centavo abaixo de C, alvo B + (B − A), R$ 200 de risco. No mesmo dia, conta o stop. */
function operacoes() {
  const o = [];
  for (const [t, v] of Object.entries(D)) {
    const c = v.map((x) => x[4]), m = L.media(c, 200), e = []; let usado = '';
    const junta = (z) => { const u = e.at(-1); if (u && u[0] === z[0]) { if (z[0] === 'T' ? z[2] >= u[2] : z[2] <= u[2]) e[e.length - 1] = z; } else e.push(z); };
    for (let i = 4; i < v.length; i++) {
      const k = i - 2, w = v.slice(k - 2, k + 3); if (v[k][2] === Math.max(...w.map((x) => x[2]))) junta(['T', k, v[k][2]]); if (v[k][3] === Math.min(...w.map((x) => x[3]))) junta(['F', k, v[k][3]]);
      const [A, B, C] = e.slice(-3); if (!C || C[0] !== 'F' || C[2] <= A[2] || usado === A[1] + '.' + B[1]) continue;
      if (v.slice(B[1] + 1, i).some((y) => y[4] > B[2])) { usado = A[1] + '.' + B[1]; continue; } if (v[i][4] <= B[2]) continue; usado = A[1] + '.' + B[1];
      const ent = v[i][4], st = C[2] - 0.01, alvo = B[2] + (B[2] - A[2]), q = Math.floor(200 / (ent - st)); let px = null;
      for (let j = i + 1; j < v.length; j++) { if (v[j][3] < C[2]) { px = Math.min(st, v[j][1]); break; } if (v[j][2] >= alvo) { px = Math.max(alvo, v[j][1]); break; } }
      if (px !== null) o.push({ t, d: v[i][0], res: q * (px - ent), paga: (alvo - ent) / (ent - st), lado: m[i] != null && m[i - 20] != null ? c[i] > m[i] && m[i] > m[i - 20] : null });
    }
  }
  return o.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
const soma = (v) => v.reduce((s, x) => s + x.res, 0), ganhos = (v) => v.filter((x) => x.res > 0).length;

test('aula de Elliott: 30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = tam.reduce((a, b) => a + b, 0);
  assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(tot <= 27500); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/); for (const b of aula.blocos) for (const { t } of b.f) if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]);
});
test('o gráfico do começo é sorteio e cumpre as três regras', () => {
  const s = G.serie({ origem: 'BOVA11', semente: 1 }), d = (x) => s.find((y) => y[0] === x), p = [d('20250707')[3], d('20250708')[2], d('20250715')[3], d('20250815')[2], d('20250822')[3], d('20250826')[2]];
  assert.deepEqual(p, [115.19, 126.31, 123.45, 141.38, 137.49, 142.35]); assert.ok(p[2] > p[0] && p[4] > p[1] && p[3] / p[2] > p[1] / p[0] && p[3] / p[2] > p[5] / p[4]);
});
test('909 sequências, 71 válidas, contra 200 sorteios', () => {
  assert.equal(REAL.length, 909); assert.equal(VALIDAS.length, 71); perto((71 / 909) * 100, 7.8, 0.05); assert.deepEqual([0, 1, 2].map((i) => pc(REAL.filter((x) => x.r[i]).length, 909)), [48, 67, 13]);
  const t = { seq: 0, ok: 0, cinco: 0, igual: 0, volta: 0, n: 0, val: 0 }, taxas = [];
  for (let k = 1; k <= 200; k++) { const m = ondas(Object.entries(D).map(([a, v]) => [a, embaralha(v, k * 7 + 1)]), 2), val = m.filter((x) => x.ok), d = depois(val); t.seq += m.length; t.ok += val.length; t.val += val.length; t.cinco += d.cinco; t.igual += d.igual; t.volta += d.volta; t.n += d.n; taxas.push((val.length / m.length) * 100); }
  taxas.sort((a, b) => a - b); perto((t.ok / t.seq) * 100, 7, 0.05); assert.ok(Math.abs(taxas[5] - 5) < 0.5 && Math.abs(taxas[194] - 9) < 0.5);
  const d = depois(VALIDAS); assert.deepEqual([d.cinco, d.igual, d.volta, d.n], [50, 17, 44, 70]); assert.deepEqual([pc(17, 71), pc(44, 70)], [24, 63]);
  assert.deepEqual([pc(t.igual, t.val), pc(t.volta, t.n), 100 - pc(t.cinco, t.val)], [21, 62, 35]);
  diz('909 sequências', 'três regras 71', '7,8 em cada 100', '13 em cada 100', '200 vezes', '7 em cada 100', 'uns 5 a uns 9', 'em 17', '24 em cada 100', '21 em cada 100', '44 de 70', '63 em cada 100', 'deu 62', 'em 50', 'em 21', '35 vezes em 100');
});
test('volume da quinta onda menor que o da terceira', () => {
  for (const [n, k, tot] of [[2, 49, 71], [3, 32, 42], [5, 20, 29]]) {
    const todas = ondas(Object.entries(D), n), vol = (x, a, b) => media(B3[x.t].slice(x.q[a][0] + 1, x.q[b][0] + 1).map((y) => y[5])), menor = (v) => v.filter((x) => vol(x, 4, 5) < vol(x, 2, 3)).length, val = todas.filter((x) => x.ok);
    assert.deepEqual([menor(val), val.length], [k, tot]); if (n === 2) { assert.deepEqual([menor(todas), todas.length], [453, 909]); assert.equal(pc(453, 909), 50); assert.equal(pc(49, 71), 69); }
  }
  diz('quinta teve volume menor que a terceira em 49', '69 em cada 100', 'metade', '31 de cada 100');
});
test('96 pivôs com R$ 200 de risco: total, alvo que paga, lado e sequência de perdas', () => {
  const o = operacoes(); assert.equal(o.length, 96); assert.equal(Math.round(soma(o)), -58);
  const a = o.filter((x) => x.paga >= 1.5), b = o.filter((x) => x.paga < 1.5); assert.deepEqual([a.length, Math.round(soma(a)), b.length, Math.round(soma(b))], [32, 2658, 64, -2716]); assert.equal(Math.round(soma(o.filter((x) => x.paga >= 1))), -434);
  const s = o.filter((x) => x.lado === true), n = o.filter((x) => x.lado === false); assert.deepEqual([s.length, ganhos(s), Math.round(soma(s)), n.length, ganhos(n), Math.round(soma(n))], [44, 24, 2007, 23, 8, -1029]); assert.equal(Math.round(soma(s) / s.length), 46); assert.equal(s.filter((x) => x.paga >= 1.5).length, 14);
  let seq = [], maior = [], saldo = 0, pico = 0, queda = 0; for (const x of o) { seq = x.res <= 0 ? [...seq, x] : []; if (seq.length > maior.length) maior = seq; saldo += x.res; pico = Math.max(pico, saldo); queda = Math.max(queda, pico - saldo); }
  assert.deepEqual([maior.length, maior[0].d.slice(0, 6), maior.at(-1).d.slice(0, 6), Math.round(-soma(maior)), Math.round(queda)], [12, '202502', '202508', 2402, 4292]);
  perto((4292 / 20000) * 100, 21, 0.5); perto((2 * 4292 / 20000) * 100, 43, 0.5); perto((2400 / 20000) * 100, 12); assert.equal(180 * 0.2, 36); assert.equal(Math.floor(200 / 36), 5); assert.equal(5 * 36, 180); assert.equal(200 * 3, 600);
  diz('96 operações', 'menos 58 reais', '32 operações', '2.658', '64 somaram menos 2.716', '434', '44 operações, 24 ganhos', '2.007', '23 operações, 8 ganhos', '1.029', '46 reais', '14 operações', '12 seguidas', '2.402', '4.292', '21 por cento', '43 por cento', '36 reais por contrato', '5 contratos');
});
test('casos reais: regra quebrada, falha da quinta, igualdade e canal', () => {
  const ok = (l) => { for (const [a, d, c, v] of l) perto(P(a, d)[c], v); };
  ok([['WEGE3', '20250106', 3, 51.66], ['WEGE3', '20250110', 2, 54.47], ['WEGE3', '20250114', 3, 52.57], ['WEGE3', '20250124', 2, 57.9], ['WEGE3', '20250127', 3, 52.8], ['WEGE3', '20250127', 4, 53.31], ['WEGE3', '20250131', 2, 56.41], ['WEGE3', '20250226', 4, 47.85]]); assert.ok(52.8 < 54.47 && 52.8 > 52.57);
  ok([['WEGE3', '20251121', 3, 42.69], ['WEGE3', '20251202', 2, 45.94], ['WEGE3', '20251204', 3, 44.65], ['WEGE3', '20251219', 2, 50.72], ['WEGE3', '20251222', 3, 47.18], ['WEGE3', '20260102', 2, 49.1], ['WEGE3', '20260108', 4, 45.71]]);
  for (const [a, b, v] of [[45.94, 42.69, 7.6], [50.72, 44.65, 13.6], [49.1, 47.18, 4.1], [42, 36.53, 15], [48.13, 39.93, 20.5], [50.69, 44.32, 14.4]]) perto((a / b - 1) * 100, v, 0.05);
  const i = (d) => D.PETR4.findIndex((x) => x[0] === d), incl = (48.13 - 42) / (i('20260319') - i('20260303')), linha = 39.93 + incl * (i('20260323') - i('20260304')); perto(linha, 46.57, 0.05); assert.ok(linha - 44.32 > 2 && 44.32 > 42);
  perto((131 / 110 - 1) * 100, 19, 0.1); perto((120 / 100 - 1) * 100, 20); perto((160 / 125 - 1) * 100, 28);
});
test('as três folhas em reais', () => {
  perto(P('PETR4', '20260306')[4], 42.11); assert.equal(P('PETR4', '20260304')[3], 39.93); assert.equal(Math.floor(200 / 2.19), 91); perto(91 * 42.11, 3832, 1); perto(42 + (42 - 36.53), 47.47); perto((47.47 - 42.11) / 2.19, 2.45);
  const d = D.PETR4.find((x) => x[0] > '20260306' && x[2] >= 47.47); assert.equal(d[0], '20260319'); assert.ok(D.PETR4.filter((x) => x[0] > '20260306' && x[0] <= d[0]).every((x) => x[3] > 39.92)); perto(91 * (47.47 - 42.11), 488, 0.5); perto(P('PETR4', '20240219')[2], 42.94);
  perto(P('WEGE3', '20260212')[4], 54.03); assert.equal(Math.floor(200 / 2.85), 70); perto(70 * 2.85, 199.5); perto(54 + (54 - 45.5), 62.5); assert.equal(D.WEGE3.find((x) => x[0] > '20260212' && x[3] <= 51.18)[0], '20260219'); perto(P('WEGE3', '20260225')[4], 50.28);
  perto(P('PETR4', '20260708')[4], 39.65); perto(38.46 + (38.46 - 37.4), 39.52); assert.equal(Math.floor(200 / 2.05), 97); perto(97 * (P('PETR4', '20260709')[1] - 39.65), 8.73, 0.01); assert.ok(97 * 2.05 < 200);
  assert.equal(Math.floor(150 / 1.5), 100);
  diz('42,11', '39,92', '91 ações', '47,47', '488 reais', '42,94', '54,03', '51,18', '70 ações', '62,50', '199 reais e 50', '39,65', '39,52', 'menos de 9 reais');
});
