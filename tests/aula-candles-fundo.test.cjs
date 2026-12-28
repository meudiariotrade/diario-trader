'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const { AJ, B3, P, acha, mede, med, queda, amp, ampMed, volMed } = R, O = 1, H = 2, L = 3, C = 4;
const ID = 'candles-fundo', A = require('../cursos/videoaulas/' + ID + '.cjs'), FALA = A.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, ...b.q.o, b.q.e] : [])]).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a fala não diz: ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.equal(r(a, n), b, a + ' ≠ ' + b);
const ix = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; }, p = (k, d, n = 0) => B3[k][ix(k, d) + n];
const dia = (k, d, ...v) => assert.deepEqual(p(k, d).slice(1, 1 + v.length), v, k + ' ' + d);
const vol = (k, d) => r(AJ[k][ix(k, d)][5] / volMed(AJ[k], ix(k, d))), am = (k, d) => r(amp(AJ[k][ix(k, d)]) / ampMed(AJ[k], ix(k, d)));
const caso = (n, k, d) => assert.ok(acha(n).some((o) => o.k === k && o.d === d), n + ' ' + k + ' ' + d);
const var10 = (k, d, n = 10) => (p(k, d, n)[C] / p(k, d)[C] - 1) * 100;

/* os seis padrões, um por ativo e dia */
const S = (() => { const m = new Map(); for (const n of ['martelo', 'invertido', 'engolfoAlta', 'haramiAlta', 'perfuracao', 'pincaFundo']) for (const o of acha(n)) { const e = m.get(o.k + o.d) || { ...o, n: 0 }; e.n = Math.max(e.n, P[n][0]); m.set(o.k + o.d, e); } return [...m.values()]; })();
const todos = (f) => Object.entries(AJ).flatMap(([k, v]) => v.map((x, i) => ({ k, i, d: x[0] })).filter((o) => o.i >= 20 && f(v, o.i)));
const CQ = todos(queda);
const piso = (o) => Math.min(...AJ[o.k].slice(o.i - (o.n || 1) + 1, o.i + 1).map((x) => x[L])), teto = (o) => Math.max(...AJ[o.k].slice(o.i - (o.n || 1) + 1, o.i + 1).map((x) => x[H]));
const com10 = (l) => l.filter((o) => o.i + 10 < AJ[o.k].length), segura = (o) => AJ[o.k].slice(o.i + 1, o.i + 11).every((y) => y[L] >= piso(o)), dist = (o) => 1 - piso(o) / AJ[o.k][o.i][C];
const pc = (a, b) => (100 * a) / b;

test('formato: 30 minutos ou mais, 4 perguntas, blocos no limite, fontes e JSON em dia', () => {
  const j = G.montar(ID); assert.equal(fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8'), j);
  const a = JSON.parse(j), n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' ')); assert.ok(total >= 25700 && total <= 27500 && total / 14.2 >= 1800, String(total));
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.equal(new Set(a.blocos.filter((b) => b.q).map((b) => b.q.c)).size, 3); assert.ok(a.fontes.length >= 6);
  for (const b of a.blocos) for (const f of b.f) { if (f.t.k === 'bar') assert.ok(f.t.i.every((z) => z[1] >= 0 && z[2].length <= 11), f.d); if (f.t.k === 'lis') assert.ok(f.t.i.length <= 6 && f.t.i.every((z) => String(z.q || z).length <= 52), f.d); }
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../cursos/videoaulas/' + ID + '.cjs'), 'utf8'), /—|\bR\b(?!\$)/);
});

test('casos da Vale, da Petrobras (martelo e invertido) e da WEG', () => {
  caso('martelo', 'VALE3', '20250624'); dia('VALE3', '20250624', 50.74, 50.75, 50.14, 50.54); ig(50.54 - 50.13, 0.41); assert.equal(p('VALE3', '20250624', 1)[L], 49.72); ig(50.13 - 49.72, 0.41); assert.equal(p('VALE3', '20250624', 3)[H], 53.09); assert.equal(p('VALE3', '20250624', 6)[H], 55.7);
  diz('50,14', 'fecha em 50,54', 'Quarenta e um centavos', '49,72', 'Três pregões depois', '53,09', 'No sexto, a 55,70', '41 centavos abaixo');
  caso('martelo', 'PETR4', '20260522'); dia('PETR4', '20260522', 44.74, 44.75, 43.87, 44.48); assert.equal(p('PETR4', '20260522', 1)[O], 43.49); ig(44.48 - 43.86, 0.62); ig(44.48 - 43.49, 0.99); assert.equal(p('PETR4', '20260522', 10)[C], 41.22);
  diz('44,75', '43,87', '44,48', '43,86', '43,49', '62 centavos', '99', '41,22');
  caso('invertido', 'PETR4', '20260109'); dia('PETR4', '20260109', 30.17, 30.74, 30.14, 30.3); assert.equal(p('PETR4', '20260113')[C], 31.14); assert.equal(p('PETR4', '20260109', 10)[C], 35.04); assert.ok(B3.PETR4.slice(ix('PETR4', '20260109') + 1, ix('PETR4', '20260109') + 11).every((x) => x[L] >= 30.14));
  diz('30,74', '30,30', '30,14', '31,14', '35,04');
  caso('invertido', 'PETR4', '20261030'); dia('PETR4', '20261030', 52.45, 53.66, 52.36, 52.71); assert.equal(p('PETR4', '20261030', 1)[O], 51.2); assert.equal(p('PETR4', '20261030', 10)[C], 44.02); ig(var10('PETR4', '20261030'), -16.49);
  diz('53,66', '52,71', '52,36', '51,20', '44,02', '16,5 por cento');
  caso('engolfoAlta', 'WEGE3', '20261026'); dia('WEGE3', '20261026', 41.48, 45.81, 41.15, 44.53); assert.equal(p('WEGE3', '20261023')[C], 42.73); assert.equal(p('WEGE3', '20261026', -1)[O], 44.37); assert.equal(p('WEGE3', '20261016')[C], 47.99); assert.equal(ix('WEGE3', '20261023') - ix('WEGE3', '20261016'), 5);
  assert.equal(am('WEGE3', '20261026'), 3.16); assert.equal(vol('WEGE3', '20261026'), 2.8); ig(var10('WEGE3', '20261026'), 14.42); ig(44.53 - 41.14, 3.39); ig(pc(3.39, 44.53), 7.61);
  diz('44,37 a 42,73', '41,48', '41,15', '44,53', 'mais de três vezes', 'quase três vezes', '14,4 por cento', '41,14', '3 reais e 39 centavos', 'quase 8 por cento', '47,99 para 42,73');
});

test('casos de harami, perfuração, pinça, Coulling e o exemplo escolhido', () => {
  caso('haramiAlta', 'PETR4', '20260107'); dia('PETR4', '20260107', 29.67, 29.83, 29.53, 29.83); assert.deepEqual([p('PETR4', '20260106')[O], p('PETR4', '20260106')[C]], [30.37, 29.64]); ig(var10('PETR4', '20260107'), 12.07); ig(29.83 - 29.52, 0.31);
  diz('30,37 para 29,64', '29,53 e 29,83', '12,1 por cento', '31 centavos');
  caso('haramiAlta', 'GGBR4', '20241216'); caso('pincaFundo', 'GGBR4', '20241216'); assert.equal(p('GGBR4', '20250103')[C], 17.32); ig(var10('GGBR4', '20241216'), -13.96); assert.ok(p('GGBR4', '20241216', 2)[L] < 19.85); diz('17,32', '14 por cento', 'Dois dias depois');
  caso('perfuracao', 'VALE3', '20250409'); dia('VALE3', '20250409', 49.15, 52.06, 48.77, 51.85); assert.deepEqual([p('VALE3', '20250408')[O], p('VALE3', '20250408')[C]], [52.35, 49.2]); ig(var10('VALE3', '20250409'), 3.86);
  caso('perfuracao', 'PETR4', '20250409'); dia('PETR4', '20250409', 31.31, 33.58, 31.04, 33.3); assert.equal(vol('PETR4', '20250409'), 2.86); assert.ok(p('PETR4', '20250409', 2)[L] < 31.04); assert.equal(p('PETR4', '20250409', 10)[C], 30.52); ig(var10('PETR4', '20250409'), -8.35);
  diz('52,35 a 49,20', '49,15', '48,77', '51,85', '3,9 por cento', '31,31', '33,30', '31,04', '30,52', '8,3 por cento', 'quase três vezes o volume');
  assert.equal(acha('perfuracao').length, 7);
  caso('pincaFundo', 'PETR4', '20241106'); assert.deepEqual([p('PETR4', '20241105')[L], p('PETR4', '20241106')[L], p('PETR4', '20241106')[C], p('PETR4', '20241106', 10)[C]], [35.03, 35.04, 35.4, 39.42]); ig(35.4 - 35.02, 0.38); diz('35,03', '35,04', '35,40', '38 centavos', '39,42'); ig(0.8 / 10, 0.08); diz('80 centavos', '8 centavos');
  caso('martelo', 'VALE3', '20241010'); caso('martelo', 'VALE3', '20241015'); assert.ok(vol('VALE3', '20241010') < 1 && vol('VALE3', '20241015') < 1); assert.equal(p('VALE3', '20241023')[L], 59.15); assert.equal(Math.min(...B3.VALE3.slice(ix('VALE3', '20241010'), ix('VALE3', '20241010') + 15).map((x) => x[L])), 59.15);
  for (const [d, l] of [['20241010', 60.75], ['20241015', 60.57]]) { assert.equal(p('VALE3', d)[L], l); assert.ok([1, 2, 3].some((n) => p('VALE3', d, n)[L] < l)); }
  diz('60,75', '60,57', '59,15');
  caso('martelo', 'PETR4', '20250310'); assert.equal(p('PETR4', '20250310')[L], 34); assert.equal(p('PETR4', '20250310', 1)[L], 33.91); ig(var10('PETR4', '20250310'), 6.15); diz('34,00', '33,91', '6,2 por cento');
});

test('a mínima aguenta: com e sem padrão, mesma distância e por faixa', () => {
  assert.equal(S.length, 235); const s = com10(S), c = com10(CQ); assert.deepEqual([s.filter(segura).length, s.length, c.filter(segura).length, c.length], [61, 233, 336, 1728]);
  ig(pc(61, 233), 26.18); ig(pc(336, 1728), 19.44); ig(100 * med(S.map(dist)), 1.5, 1); ig(100 * med(CQ.map(dist)), 0.99);
  const cortes = [0, 0.005, 0.01, 0.015, 0.02, 0.03, 9]; let esp = 0;
  for (let b = 0; b < 6; b++) { const f = (o) => dist(o) >= cortes[b] && dist(o) < cortes[b + 1], cb = c.filter(f); esp += (s.filter(f).length * cb.filter(segura).length) / cb.length; }
  ig(pc(esp, s.length), 25, 0);
  for (const [a, z, v] of [[0, 0.01, 17], [0.01, 0.02, 22.5], [0.02, 9, 45.8]]) { const l = s.filter((o) => dist(o) >= a && dist(o) < z); ig(pc(l.filter(segura).length, l.length), v, 1); }
  diz('235 sinais', '61 de 233', '26 em cada 100', '19 de cada 100', '1,5 por cento, contra 1 por cento', '25 em cada 100', 'O padrão fez 26', '17 de 100', '22 e meio', 'quase 46');
});

test('confirmação em até três pregões', () => {
  const conf = (l) => { const x = { n: 0, ok: [], perdeu: 0 }; for (const o of l) { const v = AJ[o.k]; if (o.i + 3 >= v.length) continue; x.n++; for (let j = o.i + 1; j <= o.i + 3; j++) { if (v[j][L] < piso(o)) { x.perdeu++; break; } if (v[j][C] > teto(o)) { x.ok.push({ ...o, j }); break; } } } return x; };
  const s = conf(S), c = conf(CQ); assert.deepEqual([s.n, s.ok.length, s.perdeu, s.n - s.ok.length - s.perdeu], [235, 87, 126, 22]); ig(pc(87, 235), 37, 0); ig(pc(c.ok.length, c.n), 33, 0);
  ig(100 * med(s.ok.map((o) => AJ[o.k][o.j][C] / AJ[o.k][o.i][C] - 1)), 2.1, 1); ig(100 * med(s.ok.map((o) => 1 - piso(o) / AJ[o.k][o.j][C])), 3.9, 1);
  const up = (l) => { const x = l.filter((o) => o.j + 10 < AJ[o.k].length); return [x.filter((o) => AJ[o.k][o.j + 10][C] > AJ[o.k][o.j][C]).length, x.length]; };
  assert.deepEqual(up(s.ok), [46, 87]); ig(pc(46, 87), 53, 0); const [a, b] = up(c.ok); ig(pc(a, b), 54, 0);
  diz('87 confirmaram', 'Em 126', 'outros 22', '33 em cada 100, contra 37', '2,1 por cento', 'passou para 3,9', '46 de 87', '53 em cada 100', '54 em cada 100');
  ig(300 / 0.015, 20000, 0); assert.ok(300 / 0.039 < 8000); diz('perto de 20 mil', 'menos de 8 mil');
});

test('validação pelo volume do dia seguinte (Debastiani)', () => {
  const s = S.filter((o) => o.i + 1 < AJ[o.k].length), ok = (o) => { const v = AJ[o.k], j = o.i + 1; return v[j][C] > v[j][O] && v[j][5] > volMed(v, j); };
  const m = (l, h) => { const x = l.filter((o) => o.i + 1 + h < AJ[o.k].length); return [x.filter((o) => AJ[o.k][o.i + 1 + h][C] > AJ[o.k][o.i + 1][C]).length, x.length]; }, q = (l, h) => pc(...m(l, h));
  assert.deepEqual(m(s.filter(ok), 10), [31, 50]); ig(q(s.filter(ok), 10), 62, 0); ig(q(s.filter((o) => !ok(o)), 10), 54, 0); ig(q(CQ, 10), 54, 0); ig(q(s.filter(ok), 5), 46, 0); ig(q(CQ, 5), 51, 0); ig((0.62 - 0.54) * 50, 4, 0);
  diz('50 casos', '31 dos 50', '62 em cada 100', 'Sem a validação, 54', '46 de cada 100', 'fez 51', 'quatro acertos');
});

test('filas de velas vermelhas (Velez)', () => {
  const fila = (v, i, n) => i - n + 1 >= 0 && v.slice(i - n + 1, i + 1).every((x) => x[C] < x[O]);
  const f = (n) => mede(todos((v, i) => fila(v, i, n)), 5);
  assert.deepEqual([3, 4, 5].map((n) => Math.round(f(n).pct)), [49, 46, 41]); assert.equal(f(5).n, 140); ig(mede(todos(() => true), 5).pct, 52, 0);
  const apos = mede(S.filter((o) => fila(AJ[o.k], o.i - o.n, 3)), 5); assert.equal(apos.n, 64); ig(apos.pct, 45, 0);
  diz('em 49 de cada 100', 'em 46', 'em 41', 'fez 52', '140 ocorrências', 'Foram 64', '45 de cada 100');
});

test('contas em reais', () => {
  assert.equal(Math.floor(300 / 3.39), 88); ig(88 * 44.53, 3918.64); assert.equal(Math.floor(300 / 0.41), 731); ig(731 * 50.54, 36944.74); assert.equal(Math.floor(300 / 0.31), 967); assert.ok(967 * 29.83 < 29000);
  diz('300 reais', '88 ações', 'menos de 4 mil', '731 ações', 'quase 37 mil', '731 reais', '967', 'quase 29 mil');
});
