'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-alinhamento', A = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), FALA = A.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...s) => { for (const x of s) assert.ok(FALA.includes(x), 'a fala não traz: ' + x); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. Dividendo não é descontado. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, mediana = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), alta = (v) => v.filter((x) => x > 0).length;
const sma = (c, n) => c.map((_, i) => (i < n - 1 ? null : media(c.slice(i - n + 1, i + 1))));
/* Média exponencial, começando pela média simples dos n primeiros. */
const ema = (c, n) => { let e = media(c.slice(0, n)); return c.map((x, i) => { if (i >= n) e = (x * 2) / (n + 1) + e * (1 - 2 / (n + 1)); return i < n - 1 ? null : e; }); };
const atr = (v) => sma(v.map((x, i) => (i ? Math.max(x[2], v[i - 1][4]) - Math.min(x[3], v[i - 1][4]) : x[2] - x[3])), 14);
/* Uma ficha por ativo: fechamentos, médias de 20/50/200, ATR e distância do fechamento à média de 20 em ATR. */
const F = Object.fromEntries(Object.entries(D).map(([t, v]) => { const c = v.map((x) => x[4]), m = sma(c, 20), a = atr(v); return [t, { v, c, m, a, m50: sma(c, 50), m200: sma(c, 200), z: c.map((x, i) => (m[i] === null ? null : (x - m[i]) / a[i])) }]; }));
const ix = (t, d) => { const i = D[t].findIndex((x) => x[0] === d); assert.ok(i >= 0, t + ' ' + d); return i; }, em = (t, d, k) => F[t][k][ix(t, d)], P = (t, d) => B3[t][ix(t, d)];

test('formato: 30 minutos, blocos, 4 perguntas, fontes, JSON em dia e sem travessão', () => {
  const n = A.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0);
  assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join()); assert.ok(total >= 25700 && total <= 27500, total); assert.ok(total / 14.2 >= 1800, total / 14.2 + ' s');
  const q = A.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(A.fontes.length >= 6);
  assert.equal(le(`src/studies/videoaulas/${ID}.json`), G.montar(ID)); assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/);
  for (const b of A.blocos) for (const f of b.f) { if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11)); if (f.t.k === 'lis') assert.ok(f.t.i.length <= 6 && f.t.i.every((x) => x.length <= 52), f.t.i.join()); }
});

/* Alinhado para cima: 20 > 50 > 200, as três mais altas que 5 pregões antes. Para baixo, o espelho. Começa quando há 200 pregões e a inclinação (índice 204). */
const estado = (f, i) => { const { m, m50, m200 } = f, sobe = (x) => x[i] > x[i - 5], desce = (x) => x[i] < x[i - 5]; return m[i] > m50[i] && m50[i] > m200[i] && sobe(m) && sobe(m50) && sobe(m200) ? 'alta' : m[i] < m50[i] && m50[i] < m200[i] && desce(m) && desce(m50) && desce(m200) ? 'baixa' : 'outro'; };

test('alinhamento: 819 dias contra um dia qualquer, 20 pregões depois', () => {
  const r = { alta: [], baixa: [], outro: [] }; for (const f of Object.values(F)) for (let i = 204; i < f.c.length - 20; i++) r[estado(f, i)].push(f.c[i + 20] / f.c[i] - 1);
  const todos = Object.values(r).flat(), pct = (v) => Math.round((alta(v) / v.length) * 100);
  assert.deepEqual([r.alta.length, pct(r.alta), pct(r.baixa), pct(todos)], [819, 52, 58, 54]); perto(media(r.alta) * 100, 0.5); perto(media(todos) * 100, 0.8);
  diz('819 dias', 'Em 52 de cada 100', '54 em cada 100', 'meio por cento', 'contra 0,8', '58 em cada 100');
});
test('alinhamento: 33 entradas no primeiro dia, saída quando a ordem se desfaz', () => {
  const eps = []; for (const [t, f] of Object.entries(F)) { let p = null; for (let i = 204; i < f.c.length; i++) { const up = estado(f, i) === 'alta'; if (up && p === null && i > 204) p = i; else if (!up && p !== null) { eps.push({ t, de: f.v[p][0], ate: f.v[i][0], r: f.c[i] / f.c[p] - 1, n: i - p }); p = null; } } assert.equal(p, null, 'não há alinhamento em aberto'); }
  const r = eps.map((e) => e.r), g = r.filter((x) => x > 0), q = r.filter((x) => x <= 0);
  assert.deepEqual([eps.length, g.length], [33, 10]); perto(mediana(r) * 100, -2.2); perto(media(r) * 100, 0.4); perto(media(g) * 100, 13.7); perto(media(q) * 100, -5.3);
  diz('Foram 33 vezes', 'só 10 deram lucro', 'perdeu 2,2 por cento', 'mais 0,4 por cento', '13,7 por cento', '5,3');
  const va = eps.find((e) => e.t === 'VALE3' && e.de === '20251006'); assert.equal(va.ate, '20260305'); assert.equal(va.n, 101); assert.equal(Math.round(va.r * 100), 36); diz('36 por cento, em 101 pregões', '59,59', '81,29'); assert.ok(Math.abs(91.62 - 81.29 - 10) < 0.5); assert.equal(P('VALE3', '20260212')[2], 91.62);
  const gg = eps.find((e) => e.t === 'GGBR4' && e.de === '20260728'); assert.equal(gg.ate, '20260820'); perto(gg.r * 100, -11.9); assert.equal(Math.round(em('GGBR4', '20260728', 'z')), 3); assert.equal(P('GGBR4', '20260805')[2], 26.44); diz('25,14', '26,44', '22,15', '11,9 por cento');
});
test('elástico: faixas de ATR, 10 pregões depois', () => {
  /* Cada faixa conta no máximo um caso a cada 10 pregões por ativo; "um dia qualquer" são todos os dias. */
  const FX = [[-Infinity, -2], [-2, -1], [-1, 1], [1, 2], [2, Infinity]], ev = FX.map(() => []), dias = FX.map(() => []), todos = [];
  for (const f of Object.values(F)) { const u = FX.map(() => -99); for (let i = 20; i < f.c.length - 10; i++) { const r = f.c[i + 10] / f.c[i] - 1, k = FX.findIndex(([a, b]) => f.z[i] >= a && f.z[i] < b); todos.push(r); dias[k].push(r); if (i - u[k] > 10) { ev[k].push(r); u[k] = i; } } }
  const pct = (v) => Math.round((alta(v) / v.length) * 100);
  assert.deepEqual([ev[4].length, pct(ev[4]), ev[0].length, pct(ev[0]), pct(todos), pct(ev[3]), pct(dias[0])], [120, 56, 95, 48, 53, 52, 58]); perto(media(ev[4]) * 100, 0.36, 0.006); perto(media(ev[0]) * 100, 0.26, 0.006); perto(media(todos) * 100, 0.39, 0.006);
  diz('120 casos', '56 de cada 100', '53 em cada 100', '95 casos, mais alto em 48', '58 em 100', '37 casos');
  assert.ok(le('cursos/tecnica/07.md').includes('| 29 de 37 |') && le('cursos/tecnica/07.md').includes('| 8 de 29 |')); diz('8 de 29 reencontros');
});
test('Brooks: primeiro toque na média exponencial depois de 20 candles acima', () => {
  /* Corrida: mínimas acima da EMA20. No primeiro toque, o topo da corrida é superado em até 20 pregões? */
  const conta = (min, max) => { const r = []; for (const f of Object.values(F)) { const m = ema(f.c, 20); let n = 0, ini = 0; for (let i = 19; i < f.v.length; i++) { if (f.v[i][3] > m[i]) { if (!n) ini = i; n++; continue; } if (n >= min && n <= max && i + 20 < f.v.length) { const hi = Math.max(...f.v.slice(ini, i).map((x) => x[2])); r.push({ ok: f.v.slice(i + 1, i + 21).some((x) => x[2] > hi), falta: hi / f.c[i] - 1 }); } n = 0; } } return r; };
  const L = conta(20, Infinity), C = conta(1, 4), ok = (v) => v.filter((x) => x.ok).length;
  assert.deepEqual([L.length, ok(L), Math.round((ok(C) / C.length) * 100)], [25, 12, 77]); perto(mediana(L.map((x) => x.falta)) * 100, 5.3); perto(mediana(C.map((x) => x.falta)) * 100, 2.3);
  diz('Foram 25 casos. Em 12', '77 em cada 100', 'mais que o dobro', '28 pregões', '17 pregões depois', '41 pregões');
  for (const [t, d, n] of [['BOVA11', '20251002', 28], ['VALE3', '20260218', 41]]) { const f = F[t], m = ema(f.c, 20), i = ix(t, d); let k = 0; while (f.v[i - 1 - k][3] > m[i - 1 - k]) k++; assert.equal(k, n); assert.ok(f.v[i][3] <= m[i]); }
  assert.equal(D.BOVA11.slice(ix('BOVA11', '20251002') + 1).findIndex((x) => x[2] > 144.64) + 1, 17); assert.ok(D.VALE3.slice(ix('VALE3', '20260218') + 1, ix('VALE3', '20260218') + 21).every((x) => x[2] < 91.62));
});
test('Velez: preço esticado com a média de 20 longe ou perto da de 200', () => {
  const r = []; for (const f of Object.values(F)) { let u = -99; for (let i = 199; i < f.c.length - 20; i++) if (f.z[i] >= 2 && i - u > 10) { u = i; r.push({ longe: (f.m[i] - f.m200[i]) / f.a[i], toca: f.v.slice(i + 1, i + 21).some((x, k) => x[3] <= f.m[i + 1 + k]), a10: f.c[i + 10] > f.c[i], a20: f.c[i + 20] > f.c[i] }); } }
  const med = mediana(r.map((x) => x.longe)), g = r.filter((x) => x.longe > med), p = r.filter((x) => x.longe <= med), n = (v, k) => v.filter((x) => x[k]).length;
  assert.deepEqual([r.length, g.length, p.length, n(g, 'toca'), n(p, 'toca'), n(g, 'a10'), n(p, 'a10'), n(g, 'a20'), n(p, 'a20')], [87, 43, 44, 34, 36, 28, 23, 20, 26]);
  diz('87 dias', '34 de 43', '36 de 44', '20 de 43, contra 26 de 44'); assert.ok(JSON.stringify(A).includes('10 pregões: 28 de 43 × 23 de 44'));
});
test('casos reais falados', () => {
  /* Itaú, outubro de 2026 (depois da última bonificação: preço de tela). */
  assert.deepEqual([P('ITUB4', '20261023')[4], P('ITUB4', '20261026')[1], P('ITUB4', '20261005')[4]], [48.3, 42, 49.48]); perto(em('ITUB4', '20261023', 'm'), 47.26, 0.006); perto(em('ITUB4', '20261023', 'm50'), 43.33, 0.006); perto(em('ITUB4', '20261023', 'm200'), 42.91, 0.006); assert.equal(Math.round((1 - 42 / 48.3) * 100), 13);
  perto(em('ITUB4', '20261005', 'm'), 43.05, 0.006); perto(em('ITUB4', '20261005', 'a'), 1.44, 0.006); perto(49.48 - 43.05, 6.43, 0.001); perto(em('ITUB4', '20261005', 'z'), 4.5); perto((49.48 / em('ITUB4', '20261005', 'm') - 1) * 100, 14.9); perto(em('ITUB4', '20261022', 'm'), 46.94, 0.006); assert.ok(Math.abs(em('ITUB4', '20261022', 'z')) < 1);
  /* Vale: o reencontro veio pelo tempo. */
  perto(em('VALE3', '20251029', 'm'), 60.39, 0.006); assert.equal(P('VALE3', '20251029')[4], 63.33); { const f = F.VALE3, i = ix('VALE3', '20251029'), k = f.v.slice(i + 1).findIndex((x, j) => x[3] <= f.m[i + 1 + j]) + 1; assert.equal(k, 16); perto(f.m[i + k], 64.56, 0.006); }
  /* Esticado que seguiu e que caiu. */
  perto(em('BOVA11', '20260121', 'z'), 4.3); perto(em('BOVA11', '20260121', 'm'), 159.75, 0.006); assert.ok(D.BOVA11.slice(ix('BOVA11', '20260121') + 1, ix('BOVA11', '20260121') + 21).every((x, j) => x[3] > F.BOVA11.m[ix('BOVA11', '20260121') + 1 + j]));
  assert.equal(P('BOVA11', '20260128')[4], 181.4); perto((181.4 / 168.95 - 1) * 100, 7.4); perto(em('WEGE3', '20250429', 'z'), 3.8); perto(em('WEGE3', '20250429', 'm'), 46.11, 0.006); assert.equal(P('WEGE3', '20250430')[4], 44.64); perto((44.64 / 50.47 - 1) * 100, -11.6);
  /* Esticado para baixo. */
  assert.equal(Math.round(em('WEGE3', '20260721', 'z')), -3); assert.equal(ix('WEGE3', '20260804') - ix('WEGE3', '20260721'), 10); perto((49.17 / 42.47 - 1) * 100, 15.8); perto(em('PETR4', '20261104', 'z'), -3.6); assert.equal(ix('PETR4', '20261118') - ix('PETR4', '20261104'), 10); assert.equal(ix('PETR4', '20261203') - ix('PETR4', '20261104'), 20); assert.equal(Math.round((41.39 / 47.12 - 1) * 100), -12);
  diz('48,30', '42,00', 'Treze por cento', '4,5 vezes', '14,9 por cento', '46,94', '64,56', '168,95', '181,40', '44,64', 'quase 12', '46,74', '43,17', '41,39');
});
test('contas em reais', () => {
  assert.equal(Math.floor(300 / (50 - 48.5)), 200); assert.equal(Math.floor(300 / (49.48 - 43)), 46); assert.equal((33 - 30) / 1.2, 2.5); assert.equal(900 / 300, 3); assert.equal(3 / 1.5, 2);
  diz('cabem 200 ações', 'cabem 46 ações', '900 pontos', '1,50 por ação', '6,48 por ação');
});
