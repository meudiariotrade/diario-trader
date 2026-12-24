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

/** Situação conhecida no fim de cada pregão: os 2 últimos topos e os 2 últimos fundos confirmados (5 vizinhos). */
function estados(L) { const e = [], N = L.length, o = Array(N).fill(null), T = [], F = []; for (let i = 10; i < N; i++) { const c = i - 5; if (topo(L, c, 5) || fundo(L, c, 5)) { soma(L, e, c, 5); T.length = F.length = 0; for (const z of e.slice(-6)) (z[0] === 'T' ? T : F).push(z[2]); } if (T.length > 1 && F.length > 1) o[i] = (T.at(-1) > T.at(-2) ? '+' : '-') + (F.at(-1) > F.at(-2) ? '+' : '-'); } return o; }
const mede = (DD) => { const n = { '++': 0, '--': 0, '+-': 0, '-+': 0 }, dur = []; for (const L of DD) { let a = null, k = 0; for (const x of [...estados(L), null]) { if (x) n[x]++; if (x === a) k++; else { if (a === '++' || a === '--') dur.push(k); a = x; k = 1; } } } const t = Object.values(n).reduce((a, b) => a + b); return { pct: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, (v / t) * 100])), dur: media(dur) }; };
const real = Object.values(D), depois = (L, i, h = 20) => (L[i + h][4] / L[i][4] - 1) * 100, mm = (L, i) => media(L.slice(i - 199, i + 1).map((x) => x[4]));

test('aula base: 30 minutos ou mais, 4 perguntas, publicada, e as aulas já narradas não mudaram uma letra', () => {
  const a = JSON.parse(le('src/studies/videoaulas/tecnica-base.json')), seg = a.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.02; assert.equal(JSON.stringify(a), G.montar('tecnica-base')); assert.ok(seg >= 1800, seg / 60 + ' min'); assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(le('publication.manifest.json').includes('tecnica-base.json'));
  const h = V.convites('tecnica-dow'); assert.ok(h.indexOf('data-videoaula="tecnica-base"') < h.indexOf('data-videoaula="tecnica-dow"') && h.includes('tecnica-base')); assert.equal((h.match(/<button/g) || []).length, 2); assert.match(V.convites('tecnica-pivos'), /Assistir à videoaula/); assert.equal(V.convites('nao-existe'), '');
});
test('os dois gráficos da abertura: A é o BOVA11, B tem os mesmos dias em ordem sorteada', () => {
  const s = require('../cursos/videoaulas/tecnica-base.cjs').series, A = G.serie(s['Gráfico A']), B = G.serie(s['Gráfico B']), L = B3.BOVA11, r = (X) => X.map((x, i) => (x[4] / (i ? X[i - 1][4] : 100)).toFixed(3)).sort(); perto(A.at(-1)[4], (L.at(-1)[4] / L[0][4]) * 100, 0.02); perto(A.at(-1)[4], B.at(-1)[4], 0.02); const a = r(A), b = r(B); assert.ok(a.filter((x, i) => Math.abs(x - b[i]) > 0.0011).length === 0); assert.notDeepEqual(A.map((x) => x[4]), B.map((x) => x[4]));
});
test('as quatro combinações, o sorteio e o que vem depois de alta e de baixa', { timeout: 120000 }, () => {
  const m = mede(real); assert.deepEqual(Object.values(m.pct).map(Math.round), [33, 29, 22, 16]); perto(m.dur, 23.4, 0.1); perto(m.pct['+-'] + m.pct['-+'], 38, 0.5);
  let s = 27; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, r = []; for (let k = 0; k < 100; k++) r.push(mede(real.map((L) => { const b = L.slice(1).map((x, i) => [1, 2, 3, 4].map((j) => x[j] / L[i][4])); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } let p = 100; return [[0, p, p, p, p], ...b.map((v) => { const x = [0, ...v.map((q) => q * p)]; p = x[4]; return x; })]; }))); perto(media(r.map((x) => x.pct['++'] + x.pct['--'])), 65, 1); perto(media(r.map((x) => x.dur)), 23.7, 0.6);
  const g = { '++': [], '--': [] }, tudo = [], ac = [], ab = []; for (const L of real) { const e = estados(L); for (let i = 0; i + 20 < L.length; i++) { const v = depois(L, i); tudo.push(v); g[e[i]]?.push(v); if (i >= 200) (L[i][4] > mm(L, i) ? ac : ab).push(v); } } perto(media(g['++']), 1.21, 0.01); perto(media(g['--']), 0.35, 0.01); perto(media(tudo), 0.8, 0.01); perto(media(ac), 0.7, 0.01); perto(media(ab), 0.96, 0.01);
});
test('surpresas a favor da maré: 44 dos 100 maiores dias, e a maior foi contra', () => {
  const S = []; for (const [k, L] of Object.entries(D)) for (let i = 200; i < L.length; i++) S.push([Math.abs(L[i][4] / L[i - 1][4] - 1), L[i][4] > L[i - 1][4], L[i - 1][4] > mm(L, i - 1), k, L[i][0]]); S.sort((a, b) => b[0] - a[0]); assert.equal(S.slice(0, 100).filter((x) => x[1] === x[2]).length, 44); assert.deepEqual(S[0].slice(1), [false, true, 'BOVA11', '20261026']); perto(S[0][0] * 100, 14.5);
});
test('meio-sinal de alta: 35 casos, 19 subiram mais 5% e 16 fizeram fundo novo', () => {
  let c = 0, n = 0; for (const L of real) { const e = []; let us = -1; for (let i = 10; i < L.length; i++) { soma(L, e, i - 5, 5); const T = e.filter((z) => z[0] === 'T').slice(-2), F = e.filter((z) => z[0] === 'F').slice(-2); if (T.length < 2 || F.length < 2 || T[1][2] >= T[0][2] || F[1][2] >= F[0][2] || L[i][4] <= T[1][2] || us === T[1][1]) continue; us = T[1][1]; const lo = Math.min(...L.slice(F[1][1], i + 1).map((x) => x[3])), y = L.slice(i + 1).find((q) => q[3] < lo || q[4] > L[i][4] * 1.05); y[3] < lo ? n++ : c++; } } assert.deepEqual([c, n], [19, 16]);
});
test('casos falados: aperto, abertura, Vale e a leitura final', () => {
  const d = (a, b) => ix('BOVA11', b) - ix('BOVA11', a), F = (x, y) => D.BOVA11.filter((q) => q[0] > x && q[0] <= y); assert.equal(d('20251205', '20260114'), 24); assert.equal(F('20251217', '20261231').find((x) => x[4] > 159.83)[0], '20260106'); assert.equal(F('20251217', '20261231').find((x) => x[4] > 161.74)[0], '20260114');
  assert.equal(d('20260804', '20260814'), 8); const q = F('20260804', '20260901').find((x) => x[4] < 169.25); assert.deepEqual([q[0], q[4]], ['20260811', 165.05]); assert.equal(ix('VALE3', '20250731') - ix('VALE3', '20250722'), 7); assert.equal(B3.VALE3.find((x) => x[0] > '20250625' && x[4] > 54.05)[0], '20250702');
  const i = ix('BOVA11', '20261204'); assert.equal(estados(D.BOVA11)[i], '+-'); assert.notEqual(estados(D.BOVA11)[i - 1], '+-');
});
