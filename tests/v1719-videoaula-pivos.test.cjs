'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (x) => x.reduce((a, b) => a + b, 0) / x.length, P = (a, d) => B3[a].find((x) => x[0] === d), ix = (a, d) => B3[a].findIndex((x) => x[0] === d);
const viz = (L, c, n) => L.slice(c - n, c + n + 1), topo = (L, c, n) => L[c][2] === Math.max(...viz(L, c, n).map((x) => x[2])), fundo = (L, c, n) => L[c][3] === Math.min(...viz(L, c, n).map((x) => x[3]));
/** Junta topos e fundos alternados; dois do mesmo lado ficam com o mais extremo. */
const junta = (e, z) => { const u = e.at(-1); if (u && u[0] === z[0]) { if (z[0] === 'T' ? z[2] >= u[2] : z[2] <= u[2]) e[e.length - 1] = z; } else e.push(z); }, soma = (L, e, c, n) => { if (topo(L, c, n)) junta(e, ['T', c, L[c][2]]); if (fundo(L, c, n)) junta(e, ['F', c, L[c][3]]); };
function pivos(L, n, col) {
  const e = [], o = []; let usado = '';
  for (let i = 2 * n; i < L.length; i++) { soma(L, e, i - n, n); const [A, B, C] = e.slice(-3); if (!C || C[0] !== 'F' || C[2] <= A[2] || usado === A[1] + '.' + B[1]) continue; if (L.slice(B[1] + 1, i).some((y) => y[col] > B[2])) { usado = A[1] + '.' + B[1]; continue; } if (L[i][col] > B[2]) { usado = A[1] + '.' + B[1]; o.push({ A: A[2], B: B[2], C: C[2], i, ent: col === 4 ? L[i][4] : Math.max(B[2], L[i][1]) }); } }
  return o;
}
const todos = (col) => Object.values(D).flatMap((L) => pivos(L, 2, col).map((p) => ({ ...p, L })));
const opera = (ps, q) => ps.map((p) => { const alvo = p.B + q * (p.B - p.A); for (const y of p.L.slice(p.i + 1)) { if (y[3] < p.C) return (Math.min(p.C, y[1]) / p.ent - 1) * 100; if (y[2] >= alvo) return (Math.max(alvo, y[1]) / p.ent - 1) * 100; } throw Error('operação sem desfecho'); });

test('aula de pivôs: 30 minutos ou mais no ritmo medido, 4 perguntas, publicada e com fontes', () => {
  const a = JSON.parse(le('src/studies/videoaulas/tecnica-pivos.json')), seg = a.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.02; assert.ok(seg >= 1800, seg / 60 + ' min'); assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 10); assert.ok(V.AULAS['tecnica-pivos']); assert.ok(le('publication.manifest.json').includes('tecnica-pivos.json')); assert.match(V.convite('tecnica-pivos'), /videoaula/); assert.equal(G.falar('S1 e R1, Gann'), 'ésse 1 e érre 1, Guén');
});
test('custo da espera e quantidade de fundos por número de vizinhos', () => {
  for (const [n, q, m] of [[1, 1066, 2.1], [2, 596, 2.9], [5, 249, 4.7], [10, 135, 7.1]]) { const r = []; for (const L of Object.values(D)) for (let c = n; c < L.length - n; c++) if (fundo(L, c, n)) r.push((L[c + n][4] / L[c][3] - 1) * 100); assert.equal(r.length, q); perto(media(r), m); }
  assert.equal(P('BOVA11', '20250411')[4], 124.72); assert.equal(ix('BOVA11', '20250416') - ix('BOVA11', '20250409'), 5); assert.equal(P('BOVA11', '20250416')[4], 125.28);
});
test('correções: 201 subidas, uma em cada cinco entre um e dois terços', () => {
  const r = []; for (const L of Object.values(D)) { const e = []; for (let c = 5; c < L.length - 5; c++) soma(L, e, c, 5); for (let i = 0; i + 2 < e.length; i++) if (e[i][0] === 'F') r.push((e[i + 1][2] - e[i + 2][2]) / (e[i + 1][2] - e[i][2])); }
  assert.equal(r.length, 201); assert.deepEqual([r.filter((x) => x < 1 / 3).length, r.filter((x) => x >= 1 / 3 && x <= 2 / 3).length, r.filter((x) => x > 2 / 3 && x < 1).length, r.filter((x) => x >= 1).length], [14, 44, 45, 98]);
});
test('pivô de alta: alvos, passagem contra fechamento e resultado médio', () => {
  const f = todos(4), p = todos(2); assert.equal(f.length, 96); assert.equal(p.length, 113); assert.equal(p.filter((x) => x.L[x.i][4] <= x.B).length, 47);
  const chega = (q) => f.filter((x) => { for (const y of x.L.slice(x.i + 1)) { if (y[3] < x.C) return false; if (y[2] >= x.B + q * (x.B - x.A)) return true; } return false; }).length; assert.deepEqual([chega(0.618), chega(1), chega(1.618)], [56, 43, 36]);
  const r = opera(f, 1), g = r.filter((x) => x > 0); assert.equal(g.length, 42); perto(media(g), 5.6); perto(media(r.filter((x) => x <= 0)), -5); perto(media(r), -0.4); const r2 = opera(f, 1.618); assert.equal(Math.round(r2.filter((x) => x > 0).length / 0.96), 36); perto(media(r2), 0.4); perto(media(opera(p, 1)), 0.1);
  assert.equal(p.filter((x) => x.L[x.i][3] < x.C).length, 0, 'no dia da passagem o ponto C não foi perdido');
});
test('meio-sinal: 35 casos, 21 com topo novo antes de cair mais 5%', () => {
  const o = { novo: 0, cai: 0, nada: 0 }; for (const L of Object.values(D)) { const e = []; let us = -1; for (let i = 10; i < L.length; i++) { soma(L, e, i - 5, 5); const T = e.filter((z) => z[0] === 'T').slice(-2), F = e.filter((z) => z[0] === 'F').slice(-2); if (T.length < 2 || F.length < 2 || T[1][2] <= T[0][2] || F[1][2] <= F[0][2] || L[i][4] >= F[1][2] || us === F[1][1]) continue; us = F[1][1]; const hi = Math.max(...L.slice(T[1][1], i + 1).map((x) => x[2])), fim = L.slice(i + 1).find((y) => y[2] > hi || y[4] < L[i][4] * 0.95); o[!fim ? 'nada' : fim[2] > hi ? 'novo' : 'cai']++; } }
  assert.deepEqual(o, { novo: 21, cai: 13, nada: 1 });
});
test('ponto de pivô do dia: toca em 83% dos dias e segura tanto quanto linha de um dia errado', () => {
  let n = 0, um = 0, cen = 0, ac = 0, sobe = 0; const conta = (des) => { let t = 0, v = 0; for (const L of Object.values(D)) for (let i = des + 1; i < L.length; i++) { const f = L[i - 1][4], [, , h, l, c] = L[i - 1 - des], [, O, H, W, X] = L[i], p = (h + l + c) / 3, r = ((2 * p - l) / c) * f, s = ((2 * p - h) / c) * f; if (O < r && H >= r) { t++; v += X < r; } if (O > s && W <= s) { t++; v += X > s; } } return (v / t) * 100; };
  for (const L of Object.values(D)) for (let i = 1; i < L.length; i++) { const [, , h, l, c] = L[i - 1], [, O, H, W, X] = L[i], p = (h + l + c) / 3; n++; um += H >= 2 * p - l || W <= 2 * p - h; cen += W <= p && p <= H; if (O > p) { ac++; sobe += X > O; } }
  assert.equal(n, 4452); perto((um / n) * 100, 83, 0.5); perto((cen / n) * 100, 63, 0.5); perto((sobe / ac) * 100, 50, 0.5); perto(conta(0), 52, 0.5); for (const d of [3, 5, 7, 10, 20, 40]) { const x = conta(d); assert.ok(x >= 51.5 && x <= 54, d + ': ' + x); }
  const [, , h, l, c] = P('BOVA11', '20251205'), p = (h + l + c) / 3; perto(p, 156.55, 0.005); perto(2 * p - l, 159.37, 0.006); perto(2 * p - h, 151.36, 0.006);
});
test('casos reais falados: abertura, Vale, dia do susto, linha de contagem e dias de alta', () => {
  const L = B3.BOVA11; assert.equal(ix('BOVA11', '20240821') - ix('BOVA11', '20240806'), 11); assert.ok(P('BOVA11', '20240902')[3] < 131.16 && ix('BOVA11', '20240902') - ix('BOVA11', '20240828') === 3); assert.ok(Math.max(...L.filter((x) => x[0] >= '20240828' && x[0] <= '20240902').map((x) => x[2])) < 134.62);
  assert.equal(ix('BOVA11', '20251111') - ix('BOVA11', '20251010'), 22); assert.equal(ix('BOVA11', '20251121') - ix('BOVA11', '20251111'), 7); perto((155.31 - 150.49) / (155.31 - 137.3) * 100, 27, 0.5);
  const v = B3.VALE3.filter((x) => x[0] > '20260106'), i = v.findIndex((x) => x[2] >= 79.76); assert.equal(v[i][0], '20260120'); assert.equal(i, 9); assert.ok(Math.min(...v.slice(0, i + 1).map((x) => x[3])) > 71.65);
  assert.deepEqual([P('BOVA11', '20261127')[4], P('BOVA11', '20261130')[2], P('BOVA11', '20261201')[2]], [174.01, 176.26, 176.5]);
  const conta = (i, col, s) => { const o = [L[i][col]]; for (let j = i - 1; o.length < 3; j--) if (s * L[j][col] > s * o.at(-1)) o.push(L[j][col]); return o; }; assert.deepEqual(conta(ix('BOVA11', '20250409'), 2, 1), [125.78, 126.76, 129.44]); let k = L.findIndex((x) => x[0] > '20250409' && x[4] > 129.44); assert.equal(L[k][0], '20250424'); assert.equal(L[++k][1], 131.23);
  let stop = 0, hi = 0; for (; ; k++) { if (L[k][4] < stop) break; if (L[k][2] > hi) { hi = L[k][2]; stop = Math.max(stop, conta(k, 3, -1)[2]); } } assert.deepEqual([L[k][0], L[k][4], stop], ['20250505', 130.34, 130.95]);
  assert.equal(L.length - 1, 742); assert.equal(L.filter((x, j) => j && x[4] > L[j - 1][4]).length, 372); perto((L.at(-1)[4] / L[0][4] - 1) * 100, 28, 0.5);
});
