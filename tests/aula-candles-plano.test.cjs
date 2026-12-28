'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ID = 'candles-plano', A = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = A.blocos.flatMap((b) => b.f.map((f) => f.d).concat(b.q ? [b.q.p, ...b.q.o, b.q.e] : [])).join(' '), TELA = JSON.stringify(A.blocos.map((b) => b.f.map((f) => f.t)));
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'fala sem: ' + x)), mostra = (...t) => t.forEach((x) => assert.ok(TELA.includes(x), 'tela sem: ' + x));
const { AJ, acha, O, H, L, C, V: VOL } = R, c = (v) => +v.toFixed(2), media = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, ix = (k, d) => B3[k].findIndex((x) => x[0] === d), P = (k, d) => B3[k][ix(k, d)];
const eng = acha('engolfoAlta').sort((a, b) => a.d.localeCompare(b.d)), achado = (k, d) => eng.find((o) => o.k === k && o.d === d);
/* operação de compra: entrada no fechamento ou na abertura seguinte, stop abaixo do padrão, alvo em vezes o risco, 10 pregões */
function op(o, { abre = false, folga = 0, alvo = 0, n = 2, sobe = false } = {}) {
  const v = AJ[o.k], stop0 = Math.min(...v.slice(o.i - n + 1, o.i + 1).map((x) => x[L])) - (folga ? folga * R.ampMed(v, o.i) : 0.01), ent = abre ? v[o.i + 1][O] : v[o.i][C];
  if (ent <= stop0) return null;
  const meta = alvo ? ent + alvo * (ent - stop0) : Infinity; let stop = stop0, sai, tipo = 'prazo', dia = 10;
  for (let j = o.i + 1; j <= o.i + 10; j++) { if (sobe && j >= o.i + 3) stop = Math.max(stop, v[j - 1][L] - 0.01); if (v[j][L] <= stop + 1e-9) { sai = Math.min(v[j][O], stop); tipo = 'stop'; dia = j - o.i; break; } if (v[j][H] >= meta - 1e-9) { sai = Math.max(v[j][O], meta); tipo = 'alvo'; dia = j - o.i; break; } }
  sai ??= v[o.i + 10][C]; return { o, ent, stop: stop0, sai, tipo, dia, ret: sai / ent - 1, vezes: (sai - ent) / (ent - stop0) };
}
const todas = (q) => eng.map((o) => op(o, q)).filter(Boolean), pct = (l) => c(media(l.map((x) => x.ret)) * 100), ganhos = (l) => l.filter((x) => x.ret > 0).length, stops = (l) => l.filter((x) => x.tipo === 'stop').length;

test('formato: 30 minutos, 4 perguntas, limite por bloco, fontes e JSON em dia', () => {
  const n = A.blocos.map((b) => V.texto(b).length), t = n.reduce((a, b) => a + b, 0);
  assert.ok(t / 14.2 >= 1800, t / 14.2 / 60 + ' min'); assert.ok(t >= 25700 && t <= 27500, 'letras ' + t); assert.ok(A.blocos.length >= 15 && A.blocos.length <= 17); n.forEach((x, i) => assert.ok(x >= 1450 && x <= 1750, A.blocos[i].t + ' ' + x));
  assert.equal(A.blocos.filter((b) => b.q).length, 4); assert.ok(A.fontes.length >= 4); assert.equal(le(`src/studies/videoaulas/${ID}.json`), G.montar(ID));
  assert.ok(!/—/.test(FALA + TELA)); assert.ok(!/\bR\b(?!\$)/.test(FALA + TELA));
  for (const b of A.blocos) for (const f of b.f) { if (f.t.k === 'bar') for (const i of f.t.i) { assert.ok(i[1] >= 0, b.t); assert.ok(i[2].length <= 11, i[2]); } if (f.t.k === 'lis') { assert.ok(f.t.i.length <= 6, f.t.t); f.t.i.forEach((x) => assert.ok(x.length <= 52, x)); } }
});
test('BOVA11 de abril de 2025: stop pulado na abertura', () => {
  assert.ok(achado('BOVA11', '20250401')); assert.equal(P('BOVA11', '20250401')[4], 128.04); assert.equal(c(Math.min(P('BOVA11', '20250331')[3], P('BOVA11', '20250401')[3]) - 0.01), 126.93);
  assert.deepEqual([P('BOVA11', '20250402')[3], P('BOVA11', '20250403')[3], P('BOVA11', '20250404')[1], P('BOVA11', '20250409')[3]], [127.24, 127.18, 125.41, 120.06]);
  assert.deepEqual([c(128.04 - 126.93), Math.floor(200 / 1.11), c(180 * 1.11), c(180 * (128.04 - 125.41)), c(127.18 - 126.93), c((128.04 - 125.41) / 1.11), c(126.93 - 125.41)], [1.11, 180, 199.8, 473.4, 0.25, 2.37, 1.52]); assert.equal((473.4 / 400).toFixed(1), '1.2');
  diz('1,11 por cota', '180 cotas', '199 reais e 80 centavos', '473 reais e 40 centavos', '2,37 vezes', 'a 25 centavos', '120,06', '1,2 por cento'); mostra('1,52 por cota', 'R$ 473,40');
});
test('o caso Petrobras: regra, níveis, caminho dia a dia e saída', () => {
  const o = achado('PETR4', '20260922'), v = AJ.PETR4, i = o.i;
  assert.deepEqual(P('PETR4', '20260922').slice(1, 5), [47.56, 48.54, 47.3, 48.35]); assert.deepEqual([P('PETR4', '20260921')[1], P('PETR4', '20260921')[3], P('PETR4', '20260921')[4]], [48.21, 47.8, 48]);
  assert.deepEqual([P('PETR4', '20260915')[2], P('PETR4', '20260910')[2]], [50.7, 49.6]); assert.equal(c(v[i][VOL] / R.volMed(v, i)), 1.04); assert.equal(c(media(v.slice(i - 49, i + 1).map((x) => x[C]))), 44.03); assert.deepEqual([c(48.35 - 47.56), c(48.21 - 48)], [0.79, 0.21]);
  const t = op(o, { alvo: 2 }); assert.deepEqual([c(t.stop), c(t.ent - t.stop), c(t.ent + 2 * (t.ent - t.stop)), t.tipo, t.dia, v[i + t.dia][0]], [47.29, 1.06, 50.47, 'alvo', 8, '20261002']);
  assert.deepEqual(['20260923', '20260924', '20260925', '20260928', '20260929', '20260930', '20261001', '20261005'].map((d) => P('PETR4', d)[4]), [49.6, 49.26, 47.99, 48.72, 49.1, 49.12, 49.77, 55.36]); assert.deepEqual([P('PETR4', '20260923')[2], P('PETR4', '20260925')[3], P('PETR4', '20261002')[2]], [50.06, 47.92, 51.35]);
  assert.deepEqual([c(50.47 - 50.06), c(47.92 - 47.29), Math.floor(200 / 1.06), c(188 * 1.06), c(188 * 2.12), c(100 * 2.12), c(188 * 48.35)], [0.41, 0.63, 188, 199.28, 398.56, 212, 9089.8]); assert.deepEqual([Math.floor(50 / 1.06), 40000 * 0.005], [47, 200]);
  diz('1,04 vez', '44,03', '1,06 por ação', '50,47', 'Faltaram 41 centavos', 'Faltavam 63 centavos', '188 ações', '106 reais', '199 reais e 28 centavos', '398 reais e 56 centavos', 'ou 212', '47 ações', '55,36'); mostra('R$ 9.090', 'Corpo de 0,79 contra 0,21');
  /* nenhum outro engolfo dos seis ativos aberto no fim do dia 22 */
  assert.equal(todas().filter((x) => x.o !== o && x.o.d !== o.d && AJ[x.o.k][x.o.i][0] <= '20260922' && AJ[x.o.k][x.o.i + x.dia][0] > '20260922' && !(x.o.k === o.k && x.o.i === o.i)).length, 0);
});
test('entrada, folga do stop e saídas medidas nos 70 engolfos', () => {
  assert.equal(eng.length, 70);
  const g = eng.map((o) => AJ[o.k][o.i + 1][O] / AJ[o.k][o.i][C] - 1); assert.deepEqual([g.filter((x) => x > 1e-9).length, g.filter((x) => x < -1e-9).length, g.filter((x) => Math.abs(x) <= 1e-9).length, c(media(g) * 100)], [33, 33, 4, 0.08]);
  const f = todas(), a = todas({ abre: true }); assert.deepEqual([pct(f), pct(a), eng.length - a.length], [1.45, 1.39, 1]); diz('33 vezes', 'igual 4 vezes', '0,08 por cento', '1,45 por cento de média', '1,39');
  const fol = [f, todas({ folga: 0.25 }), todas({ folga: 0.5 })]; assert.deepEqual(fol.map(stops), [37, 28, 25]); assert.deepEqual(fol.map((l) => c(media(l.map((x) => x.vezes)))), [0.55, 0.54, 0.48]); diz('37 operações', 'um quarto de candle, 28', 'meio candle, 25', '0,55, 0,54 e 0,48');
  const al = todas({ alvo: 2 }), sb = todas({ sobe: true }); assert.deepEqual([pct(al), ganhos(al), ganhos(f), pct(sb), ganhos(sb)], [0.84, 32, 30, 0.68, 36]); diz('0,84', '32 contra 30', 'ganhou 36 vezes', '0,68 por cento'); assert.equal(eng.length - stops(f), 33);
});
test('quantidade: lote fixo, candle grande, candle pequeno e teto', () => {
  const f = todas(), risco = f.map((x) => 300 * (x.ent - x.stop)); assert.deepEqual([Math.round(Math.min(...risco)), Math.round(Math.max(...risco))], [78, 1350]); diz('de 78 a 1.350 reais');
  const q = f.map((x) => Math.floor(200 / (x.ent - x.stop))); assert.equal(Math.max(...q), 769); const m = f[q.indexOf(769)]; assert.deepEqual([m.o.k, m.o.d, c(m.ent - m.stop)], ['GGBR4', '20250917', 0.26]); const x = f.find((y) => y.o.k === 'BOVA11' && y.o.d === '20240618'), valor = f.map((y) => Math.floor(200 / (y.ent - y.stop)) * y.ent); assert.equal(Math.round(Math.max(...valor)), 25779); assert.equal(Math.round(Math.floor(200 / (x.ent - x.stop)) * x.ent), 25779); diz('a 26 centavos', '769 ações', '25.779 reais');
  for (const [k, d, ent, stop, qt, inv, meta, dia, vol] of [['WEGE3', '20261026', 44.53, 41.14, 58, 2583, 51.31, 10, 2.8], ['ITUB4', '20260929', 42.3, 41.5, 250, 10575, 43.9, 1]]) {
    const o = achado(k, d), t = op(o, { alvo: 2 }); assert.deepEqual([t.ent, c(t.stop), Math.floor(200 / (ent - stop) + 1e-9), Math.round(qt * ent), c(t.sai), t.tipo, t.dia], [ent, stop, qt, inv, meta, 'alvo', dia]); if (vol) assert.equal(+(AJ[k][o.i][VOL] / R.volMed(AJ[k], o.i)).toFixed(1), vol);
  }
  assert.deepEqual([c(58 * 6.78), c(250 * 1.6), 200 / 1.6], [393.24, 400, 125]); diz('58 ações', '3,39', '393 reais e 24 centavos', '250 ações', '43,90', '2,8 vezes', '2.583', '10.575');
});
test('vários sinais no mesmo dia e posições ao mesmo tempo', () => {
  const dia = (d) => eng.filter((o) => o.d === d).map((o) => o.k).sort(); assert.deepEqual(dia('20250409'), ['BOVA11', 'GGBR4', 'ITUB4', 'WEGE3']); assert.deepEqual(dia('20260319'), ['BOVA11', 'GGBR4', 'ITUB4']);
  assert.ok(eng.filter((o) => o.d === '20250409').every((o) => op(o).ret > 0)); assert.deepEqual(['ITUB4', 'BOVA11'].map((k) => [op(achado(k, '20260319')).tipo, op(achado(k, '20260319')).dia]), [['stop', 1], ['stop', 1]]); assert.ok(op(achado('GGBR4', '20260319')).ret > 0.1); assert.equal(c(op(achado('GGBR4', '20260319')).stop), 16.78);
  assert.deepEqual([4 * 200, (800 / 40000) * 100, 40000 * 0.015], [800, 2, 600]); diz('800 reais, 2 por cento', '1,5 por cento');
  const ab = todas().map((x) => [x.o.d, AJ[x.o.k][x.o.i + x.dia][0]]), n = ab.map(([d]) => ab.filter(([a, b]) => a <= d && b > d).length); assert.deepEqual([Math.max(...n), n.filter((x) => x > 1).length], [5, 29]); diz('cinco abertos', '29 deles'); mostra('Sozinhas');
});
test('stop furado, o caso Weg e a conta das 70', () => {
  const st = ['engolfoAlta', 'martelo'].flatMap((n) => acha(n).map((o) => op(o, { n: R.P[n][0] })).filter((x) => x.tipo === 'stop')), pior = st.filter((x) => x.sai < x.stop - 1e-9).length; assert.deepEqual([st.length, pior, st.length - pior], [66, 9, 57]); diz('66 operações foram estopadas', 'em 9 delas');
  const w = achado('WEGE3', '20240604'), v = AJ.WEGE3; assert.deepEqual([P('WEGE3', '20240604')[4], c(op(w).stop), P('WEGE3', '20240605')[1], P('WEGE3', '20240605')[3], P('WEGE3', '20240628')[4]], [37.8, 37.17, 37.09, 36.79, 42.19]); assert.equal(op(w, { abre: true }), null);
  const s = op(w, { folga: 0.25 }); assert.deepEqual([c(s.stop), s.tipo, s.dia, v[w.i + 1][0]], [37.04, 'stop', 1, '20240605']); diz('37,09', '42,19', '37,04', '36,79');
  for (const [alvo, total, queda] of [[2, 3281, 1591], [0, 7683, 1738]]) {
    let s2 = 0, pico = 0, dd = 0; for (const x of todas({ alvo }).sort((a, b) => AJ[a.o.k][a.o.i + a.dia][0].localeCompare(AJ[b.o.k][b.o.i + b.dia][0]))) { s2 += Math.floor(200 / (x.ent - x.stop) + 1e-9) * (x.sai - x.ent); pico = Math.max(pico, s2); dd = Math.max(dd, pico - s2); }
    assert.deepEqual([Math.round(s2), Math.round(dd)], [total, queda]);
  }
  diz('3.281', '1.591', '7.683', '1.738'); assert.deepEqual([200 * (40 - 37.5), 40 - 37.5], [500, 2.5]);
});
