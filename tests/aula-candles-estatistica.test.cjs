'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ID = 'candles-estatistica', A = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = A.blocos.flatMap((b) => b.f.map((f) => f.d).concat(b.q ? [b.q.p, ...b.q.o, b.q.e] : [])).join(' '), TELA = JSON.stringify(A.blocos.map((b) => b.f.map((f) => f.t)));
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'fala sem: ' + x)), mostra = (...t) => t.forEach((x) => assert.ok(TELA.includes(x), 'tela sem: ' + x));
const { AJ, acha, mede, comum, queda, O, H, L, C } = R;
const um = (v) => +v.toFixed(1), dois = (v) => +v.toFixed(2), media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const data = (o) => new Date(o.d.replace(/(....)(..)(..)/, '$1-$2-$3') + 'T12:00Z').getUTCDay();
const eng = acha('engolfoAlta').sort((a, b) => a.d.localeCompare(b.d)), mar = acha('martelo');
const ret = (o, h = 10) => AJ[o.k][o.i + h][C] / AJ[o.k][o.i][C] - 1;
/* compra no fechamento, stop 1 centavo abaixo dos dois candles, sai no 10º pregão */
const ops = eng.map((o) => { const v = AJ[o.k], e = v[o.i][C], s = Math.min(v[o.i][L], v[o.i - 1][L]) - 0.01; for (let j = o.i + 1; j <= o.i + 10; j++) if (v[j][L] <= s + 1e-9) return { o, r: Math.min(v[j][O], s) / e - 1 }; return { o, r: ret(o) }; });
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, P = (k, d) => B3[k].find((x) => x[0] === d), passo = (k, d, n) => B3[k][B3[k].findIndex((x) => x[0] === d) + n];

test('formato: 30 minutos, 4 perguntas, limite por bloco, fontes e JSON em dia', () => {
  const n = A.blocos.map((b) => V.texto(b).length), t = n.reduce((a, b) => a + b, 0);
  assert.ok(t / 14.2 >= 1800, t / 14.2 / 60 + ' min'); assert.ok(t >= 25700 && t <= 27500, 'letras ' + t); assert.ok(A.blocos.length >= 15 && A.blocos.length <= 17); n.forEach((x, i) => assert.ok(x >= 1450 && x <= 1750, A.blocos[i].t + ' ' + x));
  assert.equal(A.blocos.filter((b) => b.q).length, 4); assert.ok(A.fontes.length >= 4); assert.equal(le(`src/studies/videoaulas/${ID}.json`), G.montar(ID));
  assert.ok(!/—/.test(FALA + TELA)); assert.ok(!/\bR\b(?!\$)/.test(FALA + TELA));
  for (const b of A.blocos) for (const f of b.f) { if (f.t.k === 'bar') for (const i of f.t.i) { assert.ok(i[1] >= 0, b.t); assert.ok(i[2].length <= 11, i[2]); } if (f.t.k === 'lis') { assert.ok(f.t.i.length <= 6, f.t.t); f.t.i.forEach((x) => assert.ok(x.length <= 52, x)); } }
});
test('abertura e metades: martelo antes e depois de julho de 2025', () => {
  const m = (l) => mede(l, 10), a = m(mar.filter((o) => o.d < '20250701')), b = m(mar.filter((o) => o.d >= '20250701'));
  assert.deepEqual([a.n, a.sobe, a.pct, b.n, b.sobe, b.pct], [14, 9, 64.3, 18, 5, 27.8]); diz('14 martelos', 'em 9 deles', '64 em cada 100', '18 martelos, e só 5 subiram', 'de 64 para 28', '64 em 100', 'disse 28', '14 casos de um lado e 18 do outro'); mostra('9 de 14 e 5 de 18', '27,8%');
  for (const [k, d] of [['VALE3', '20240816'], ['GGBR4', '20260304']]) assert.ok(mar.some((o) => o.k === k && o.d === d), k + d);
  assert.deepEqual([P('VALE3', '20240816')[4], passo('VALE3', '20240816', 10)[4], P('GGBR4', '20260304')[4], passo('GGBR4', '20260304', 10)[4]], [56.08, 59.58, 19.86, 17.39]); assert.equal(um((59.58 / 56.08 - 1) * 100), 6.2); assert.equal(um((1 - 17.39 / 19.86) * 100), 12.4); diz('Subiu 6,2 por cento', 'Queda de 12,4 por cento');
  const c = (f) => { const l = []; for (const v of Object.values(AJ)) for (let i = 20; i < v.length - 10; i++) if (queda(v, i) && f(v[i][0])) l.push(v[i + 10][C] > v[i][C] ? 1 : 0); return um(media(l) * 100); };
  assert.deepEqual([c((d) => d < '20250701'), c((d) => d >= '20250701')], [55.1, 52.8]); diz('55,1 e 52,8');
});
test('contando juntos: os 7 engolfos da Vale e o peso de um caso', () => {
  const v = eng.filter((o) => o.k === 'VALE3'); assert.deepEqual(v.map((o) => [o.d, ret(o) > 0]), [['20240327', true], ['20241011', false], ['20250609', false], ['20251121', true], ['20260810', true], ['20260820', true], ['20261030', false]]);
  diz('A Vale teve 7 engolfos', '4 sim e 3 não', '0,57', '57 por cento', '43 por cento', 'cada um vale 14 pontos', 'Com 20, vale 5', 'meio ponto'); assert.deepEqual([dois(4 / 7), Math.round(400 / 7), Math.round(300 / 7), Math.round(100 / 7)], [0.57, 57, 43, 14]);
  assert.deepEqual([P('VALE3', '20251121')[4], passo('VALE3', '20251121', 10)[4], P('VALE3', '20250609')[4], passo('VALE3', '20250609', 10)[4]], [65.16, 70.22, 53.29, 50.54]); assert.deepEqual([12 / 20, 11 / 20], [0.6, 0.55]);
});
test('engolfo contra o dia comum, em pontos e em casos', () => {
  const e = mede(eng, 10), c = comum(queda, 10); assert.deepEqual([e.n, e.sobe, e.pct, c.n, c.pct], [70, 45, 64.3, 1728, 54]); assert.equal(um(e.pct - c.pct), 10.3); assert.equal(Math.round(0.54 * 70), 38); assert.equal(45 - 38, 7);
  diz('70 casos. Em 45', '64,3 por cento', '1.728 dias', '54 de cada 100', '10,3 pontos', 'uns 38 casos', 'Foram 45', 'são 7 casos');
  assert.equal(P('GGBR4', '20260319')[4], 17.49); assert.ok(passo('GGBR4', '20260319', 10)[4] / 17.49 > 1.1);
  assert.deepEqual([mede(eng, 5).sobe, mede(eng, 5).pct, comum(queda, 5).pct], [36, 51.4, 50.5]); diz('36 de 70, ou 51,4 por cento', '50,5', '64,3 contra 54');
});
test('média por operação, concentração nos melhores e sequência de perdas', () => {
  const g = ops.filter((x) => x.r > 0).map((x) => x.r * 100), p = ops.filter((x) => x.r <= 0).map((x) => -x.r * 100), m = (l) => dois(media(l.map((x) => x.r)) * 100);
  assert.deepEqual([ops.length, g.length, p.length, dois(media(g)), dois(media(p)), m(ops)], [70, 30, 40, 6.28, 2.17, 1.45]);
  assert.deepEqual([um(30 * media(g)), um(40 * media(p)), um(30 * media(g) - 40 * media(p))], [188.4, 86.7, 101.7]); diz('só 30 ganharam', '6,28 por cento', 'em média 2,17', '188,4', '86,7', '101,7', '1,45 por cento');
  assert.equal(5000 * 0.0145, 72.5); diz('72 reais e meio', '62 e meio'); assert.deepEqual([8 * 100, 2 * 500], [800, 1000]); diz('somam 800', 'somam 1.000', 'devendo 200');
  const s = [...ops].sort((a, b) => b.r - a.r); assert.deepEqual([m(s.slice(3)), m(s.slice(5))], [0.83, 0.45]); diz('cai para 0,83', 'sobra 0,45');
  assert.ok(s.slice(0, 5).some((x) => x.o.k === 'ITUB4' && x.o.d === '20260929')); assert.deepEqual([P('ITUB4', '20260929')[4], passo('ITUB4', '20260929', 10)[4]], [42.3, 48.98]); assert.equal(um((48.98 / 42.3 - 1) * 100), 15.8); diz('quase 16 por cento');
  let f = 0, max = 0; for (const x of ops) { f = x.r <= 0 ? f + 1 : 0; max = Math.max(max, f); } assert.equal(max, 9); assert.deepEqual([9 * 200, 1800 / 400, 9000 / 400], [1800, 4.5, 22.5]); diz('9 perdas seguidas', '1.800 reais', '4,5 por cento', 'levaria 9 mil');
});
test('sorteio de dias comuns e a conta de bolso', () => {
  const com = []; for (const v of Object.values(AJ)) for (let i = 20; i < v.length - 10; i++) if (queda(v, i)) com.push(v[i + 10][C] > v[i][C] ? 1 : 0);
  const faixa = (n) => { let s = 7; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, a = []; for (let t = 0; t < 10000; t++) { let x = 0; for (let j = 0; j < n; j++) x += com[Math.floor(r() * com.length)]; a.push((100 * x) / n); } a.sort((p, q) => p - q); return [a[250], a[9750]]; };
  const perto = (a, b) => assert.ok(Math.abs(a[0] - b[0]) < 0.06 && Math.abs(a[1] - b[1]) < 0.06, a + ' != ' + b); perto(faixa(30), [36.7, 70]); perto(faixa(70), [42.9, 65.7]); perto(faixa(400), [49.25, 58.75]);
  diz('entre 36,7 e 70', 'entre 42,9 e 65,7', 'de 49,2 a 58,8', 'dez mil vezes');
  assert.deepEqual([25, 100, 400].map((n) => 100 / Math.sqrt(n)), [20, 10, 5]); assert.equal(um(Math.sqrt(70)), 8.4); assert.equal(Math.round(100 / Math.sqrt(70)), 12); assert.equal(Math.round(100 / Math.sqrt(32)), 18); assert.ok(100 / Math.sqrt(29) > 18); assert.equal(Math.round(100 / Math.sqrt(49)), 14); assert.deepEqual([57 - 14, 57 + 14], [43, 71]); assert.equal(Math.round(100 / Math.sqrt(36)), 17); assert.equal(Math.round(100 / Math.sqrt(11)), 30);
  diz('uns 8,4', 'dá 12 pontos', 'perto de 18 pontos', 'Raiz de 49 é 7', 'uns 14 pontos', 'sobram 43'); mostra('Faixa: de 43 a 71');
});
test('recortes: dia da semana e centavo', () => {
  const d = (n) => mede(eng.filter((o) => data(o) === n), 10);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => [d(n).sobe, d(n).n, d(n).pct]), [[7, 11, 63.6], [15, 20, 75], [10, 13, 76.9], [9, 15, 60], [4, 11, 36.4]]); diz('10 de 13 subiram: 76,9', '4 de 11: 36,4', '15 de 20', '11 a 20 casos');
  const w = (n) => { const l = []; for (const v of Object.values(AJ)) for (let i = 20; i < v.length - 10; i++) if (queda(v, i) && data({ d: v[i][0] }) === n) l.push(v[i + 10][C] > v[i][C] ? 1 : 0); return um(media(l) * 100); };
  assert.deepEqual([w(5), w(3)], [52.1, 56.6]); diz('52,1 por cento', '56,6');
  for (const [k, dd] of [['VALE3', '20251121'], ['GGBR4', '20260220']]) assert.ok(eng.some((o) => o.k === k && o.d === dd && data(o) === 5)); assert.deepEqual([P('GGBR4', '20260220')[4], passo('GGBR4', '20260220', 10)[4]], [21.64, 18.9]); assert.equal(um((70.22 / 65.16 - 1) * 100), 7.8); assert.equal(um((1 - 18.9 / 21.64) * 100), 12.7); diz('subiu 7,8 por cento', 'caiu 12,7');
  const par = (o) => Math.round(AJ[o.k][o.i][C] * 100) % 2 === 0, a = mede(eng.filter((o) => !par(o)), 10), b = mede(eng.filter(par), 10); assert.deepEqual([a.n, a.sobe, a.pct, b.n, b.sobe, b.pct], [30, 20, 66.7, 40, 25, 62.5]); diz('30 casos, 20 subiram, 66,7', '40 casos, 25 subiram, 62,5');
});
test('quedas seguidas e a troca de prazo', () => {
  const q = (n) => { const oc = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) { let ok = true; for (let j = 0; j < n; j++) if (!(v[i - j][C] < v[i - j - 1][C] - 1e-9)) ok = false; if (ok) oc.push({ k, i, d: v[i][0] }); } return mede(oc, 5); };
  assert.deepEqual([3, 4, 5].map((n) => q(n).pct), [47.6, 44.7, 40.8]); assert.deepEqual([q(3).n, q(5).n, comum(null, 5).pct], [521, 130, 52.3]); diz('521 casos', '47,6 por cento', '52,3', '44,7', '40,8, em 130 casos');
  const cinco = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); for (let j = 0; j < 5; j++) assert.ok(B3[k][i - j][4] < B3[k][i - j - 1][4], k + d); return [B3[k][i - 5][4], B3[k][i][4], B3[k][i + 5][4], B3[k][i + 10][4]]; };
  assert.deepEqual(cinco('PETR4', '20261109'), [52.71, 45.19, 44.02, 40.55]); assert.deepEqual(cinco('BOVA11', '20260818').slice(1, 4).filter((_, i) => i !== 1), [163.55, 177.1]); assert.deepEqual(cinco('WEGE3', '20250711').slice(1), [39.75, 42.37, 36.17]);
  diz('de 52,71 até 45,19', '40,55', '163,55', '177,10', '39,75', '42,37', '36,17');
});
