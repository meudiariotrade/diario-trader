'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const { AJ, B3, P, acha, mede, med, subida, queda, amp, ampMed, volMed } = R, O = 1, H = 2, L = 3, C = 4;
const ID = 'candles-topo', A = require('../cursos/videoaulas/' + ID + '.cjs'), FALA = A.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, ...b.q.o, b.q.e] : [])]).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a fala não diz: ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.equal(r(a, n), b, a + ' ≠ ' + b);
const ix = (k, d) => { const i = B3[k].findIndex((x) => x[0] === d); assert.ok(i >= 0, k + ' ' + d); return i; }, p = (k, d, n = 0) => B3[k][ix(k, d) + n];
const dia = (k, d, ...v) => assert.deepEqual(p(k, d).slice(1, 1 + v.length), v, k + ' ' + d);
const vol = (k, d) => r(AJ[k][ix(k, d)][5] / volMed(AJ[k], ix(k, d))), am = (k, d) => r(amp(AJ[k][ix(k, d)]) / ampMed(AJ[k], ix(k, d)));
const caso = (n, k, d) => assert.ok(acha(n).some((o) => o.k === k && o.d === d), n + ' ' + k + ' ' + d);
const var10 = (k, d, n = 10) => (p(k, d, n)[C] / p(k, d)[C] - 1) * 100;

/* os seis padrões de topo, um por ativo e dia */
const Q = (() => { const m = new Map(); for (const n of ['enforcado', 'cadente', 'engolfoBaixa', 'haramiBaixa', 'nuvem', 'pincaTopo']) for (const o of acha(n)) { const e = m.get(o.k + o.d) || { ...o, n: 0 }; e.n = Math.max(e.n, P[n][0]); m.set(o.k + o.d, e); } return [...m.values()]; })();
const todos = (f) => Object.entries(AJ).flatMap(([k, v]) => v.map((x, i) => ({ k, i, d: x[0] })).filter((o) => o.i >= 20 && f(v, o.i)));
const CS = todos(subida);
const piso = (o) => Math.min(...AJ[o.k].slice(o.i - (o.n || 1) + 1, o.i + 1).map((x) => x[L])), teto = (o) => Math.max(...AJ[o.k].slice(o.i - (o.n || 1) + 1, o.i + 1).map((x) => x[H]));
const com10 = (l) => l.filter((o) => o.i + 10 < AJ[o.k].length), segura = (o) => AJ[o.k].slice(o.i + 1, o.i + 11).every((y) => y[H] <= teto(o)), dist = (o) => teto(o) / AJ[o.k][o.i][C] - 1;
const pc = (a, b) => (100 * a) / b, up = (l, h = 10) => { const x = l.filter((o) => o.i + h < AJ[o.k].length); return [x.filter((o) => AJ[o.k][o.i + h][C] > AJ[o.k][o.i][C]).length, x.length]; }, q = (l, h) => pc(...up(l, h));

test('formato: 30 minutos ou mais, 4 perguntas, blocos no limite, fontes e JSON em dia', () => {
  const j = G.montar(ID); assert.equal(fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8'), j);
  const a = JSON.parse(j), n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' ')); assert.ok(total >= 25700 && total <= 27500 && total / 14.2 >= 1800, String(total));
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.equal(new Set(a.blocos.filter((b) => b.q).map((b) => b.q.c)).size, 3); assert.ok(a.fontes.length >= 6);
  for (const b of a.blocos) for (const f of b.f) { if (f.t.k === 'bar') assert.ok(f.t.i.every((z) => z[1] >= 0 && z[2].length <= 11), f.d); if (f.t.k === 'lis') assert.ok(f.t.i.length <= 6 && f.t.i.every((z) => String(z.q || z).length <= 52), f.d); }
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../cursos/videoaulas/' + ID + '.cjs'), 'utf8'), /—|\bR\b(?!\$)/);
});

test('casos do BOVA11, da WEG, do Itaú e da Gerdau', () => {
  caso('engolfoBaixa', 'BOVA11', '20260116'); dia('BOVA11', '20260116', p('BOVA11', '20260116')[O], 162.66, 161, 161.57); assert.equal(p('BOVA11', '20260115')[H], 163); assert.equal(vol('BOVA11', '20260116'), 2.14); assert.equal(p('BOVA11', '20260120')[H], 163.31); assert.equal(p('BOVA11', '20260120')[L], 160.38); assert.equal(p('BOVA11', '20260130')[C], 178.2); ig((178.2 / 161.57 - 1) * 100, 10.29);
  diz('161,57', 'acima de 163', 'No segundo pregão', '178,20', '10,3 por cento', 'mais que o dobro');
  caso('cadente', 'WEGE3', '20261013'); dia('WEGE3', '20261013', p('WEGE3', '20261013')[O], 52.05, 50.78, 50.81); assert.equal(vol('WEGE3', '20261013'), 1.31); assert.ok(B3.WEGE3.slice(ix('WEGE3', '20261013') + 1, ix('WEGE3', '20261013') + 11).every((x) => x[H] <= 52.05)); assert.equal(B3.WEGE3.slice(ix('WEGE3', '20261013') + 1).find((x) => x[H] > 52.05)[0], '20261117'); assert.equal(p('WEGE3', '20261013', 10)[C], 46.16); ig(var10('WEGE3', '20261013'), -9.15); assert.equal(p('WEGE3', '20261026')[L], 41.15);
  diz('mais de um mês depois', '52,05', '50,81', '1,31 vez', '46,16', '9,2 por cento', '41,15');
  for (const [k, h, quebra, fim, alta] of [['BOVA11', 185.9, 7, 201.25, 10], ['ITUB4', 43.72, 5, 49.11, 15.9]]) {
    caso('cadente', k, '20260923'); assert.equal(p(k, '20260923')[H], h); assert.equal(B3[k].slice(ix(k, '20260923') + 1).findIndex((x) => x[H] > h) + 1, quebra); assert.equal(p(k, '20261007')[C], fim); ig(var10(k, '20260923'), alta, k === 'BOVA11' ? 0 : 1);
    for (const n of [0, 1]) { const i = ix(k, '20260923') + n; assert.ok(AJ[k][i][5] < volMed(AJ[k], i)); } assert.ok(p(k, '20260923', 1)[C] < p(k, '20260923', 1)[O]);
  }
  diz('185,90', '10 por cento e o Itaú, 15,9', 'cinco a sete pregões'); assert.ok(JSON.stringify(A.blocos).includes('passou no 7º pregão') && JSON.stringify(A.blocos).includes('passou no 5º pregão'));
  caso('engolfoBaixa', 'ITUB4', '20261201'); dia('ITUB4', '20261201', 43.88, 44.14, 42.15, 42.34); assert.equal(am('ITUB4', '20261201'), 1.93); assert.equal(vol('ITUB4', '20261201'), 0.76); assert.equal(p('ITUB4', '20261215')[C], 37.61); ig(var10('ITUB4', '20261201'), -11.17); assert.ok(B3.ITUB4.slice(ix('ITUB4', '20261201') + 1, ix('ITUB4', '20261201') + 11).every((x) => x[H] <= 44.14));
  diz('43,88', '44,14', '42,34', 'quase duas vezes', '11,2 por cento', '0,76');
  caso('engolfoBaixa', 'GGBR4', '20260327'); assert.deepEqual([p('GGBR4', '20260327')[C], p('GGBR4', '20260327')[L], p('GGBR4', '20260326')[H]], [18.13, 18.09, 18.68]); assert.equal(vol('GGBR4', '20260327'), 0.38); dia('GGBR4', '20260331', 18.62, 19); assert.ok(p('GGBR4', '20260327', 1)[H] <= 18.68 && p('GGBR4', '20260327', 2)[H] > 18.68); assert.equal(p('GGBR4', '20260413')[C], 21.12); assert.equal(p('GGBR4', '20260410')[H], 21.57); ig(var10('GGBR4', '20260327'), 16.49);
  diz('18,13', '18,68', '21,12', '16,5 por cento', '0,38 vez');
  ig(18.69 - 18.13, 0.56); ig(280 / 0.56, 500, 0); ig((21.57 - 18.13) * 500, 1720, 0); ig(1720 / 280, 6, 0); diz('18,69', '56 centavos', '280 reais', '500 ações', '21,57', '1.720 reais');
});

test('casos da Petrobras, da WEG harami e da Vale', () => {
  caso('enforcado', 'PETR4', '20250402'); dia('PETR4', '20250402', p('PETR4', '20250402')[O], 37.3, 36.83, 37.2); assert.ok(vol('PETR4', '20250402') < 1); assert.equal(p('PETR4', '20250403')[O], 36.15); ig(36.82 - 36.15, 0.67); assert.equal(p('PETR4', '20250416')[C], 31); ig(var10('PETR4', '20250402'), -16.67);
  diz('37,30', '36,83', '36,15', '31,00', '16,7 por cento', '67 centavos', '36,82');
  caso('nuvem', 'PETR4', '20250925'); assert.equal(p('PETR4', '20250924')[C], 32.62); dia('PETR4', '20250925', 32.7, 32.8, p('PETR4', '20250925')[L], 32.36); assert.ok(B3.PETR4.slice(ix('PETR4', '20250925') + 1, ix('PETR4', '20250925') + 11).every((x) => x[H] < 32.8)); assert.equal(p('PETR4', '20251009')[C], 30.21); ig(var10('PETR4', '20250925'), -6.64);
  diz('32,70', '32,62', '32,36', '32,80', '6,6 por cento');
  caso('haramiBaixa', 'WEGE3', '20251014'); assert.deepEqual([p('WEGE3', '20251014')[O], p('WEGE3', '20251014')[C], p('WEGE3', '20251014')[H]], [37.68, 37.33, 38.1]); assert.ok(p('WEGE3', '20251014', 1)[H] <= 38.1); assert.equal(p('WEGE3', '20251014', 2)[H], 38.58); assert.equal(p('WEGE3', '20251014', 3)[H], 40.66); assert.equal(p('WEGE3', '20251014', 10)[C], 42.32); ig(var10('WEGE3', '20251014'), 13.37);
  diz('37,68 a 37,33', 'um dia', '40,66', '42,32', '13,4 por cento');
  assert.equal(p('VALE3', '20260212')[H], 91.62); assert.equal(Math.max(...B3.VALE3.slice(ix('VALE3', '20260108'), ix('VALE3', '20260313') + 1).map((x) => x[H])), 91.62);
  caso('enforcado', 'VALE3', '20260226'); caso('pincaTopo', 'VALE3', '20260227'); caso('enforcado', 'VALE3', '20260303');
  assert.deepEqual([p('VALE3', '20260226')[L], p('VALE3', '20260226')[C], p('VALE3', '20260227')[H], p('VALE3', '20260227')[C], p('VALE3', '20260303')[C], p('VALE3', '20260303')[H], p('VALE3', '20260303')[O], p('VALE3', '20260313')[C]], [87.04, 89.21, 89.5, 88.47, 84.48, 85.31, 85.25, 78.3]); ig((78.3 / 88.47 - 1) * 100, -11.5, 1);
  diz('91,62', '87,04', '89,50', '84,48', '78,30', '11,5 por cento');
  ig((87.03 - 80) * 200, 1406, 0); ig((85.25 - 80) * 200, 1050, 0); ig(1406 - 1050, 356, 0); ig((89.21 - 80) * 100, 921, 0); ig((85.25 - 80) * 100, 525, 0); ig(921 + 525, 1446, 0); ig((78.3 - 80) * 200, -340, 0);
  diz('200 ações', '80 reais', '87,03', '1.406', '1.050', '356', '89,21', '921', '525', '1.446', '340');
  assert.ok(p('ITUB4', '20261007')[C] - 45.27 > 3); diz('3 reais');
});

test('velocidade, extremos marcados depois, noite e dia', () => {
  const tudo = Object.values(AJ), j5 = tudo.flatMap((v) => v.slice(5).map((x, i) => x[C] / v[i][C] - 1)), d1 = tudo.flatMap((v) => v.slice(1).map((x, i) => x[C] / v[i][C] - 1));
  assert.deepEqual([j5.length, j5.filter((x) => x >= 0.07).length, j5.filter((x) => x <= -0.07).length], [4422, 142, 138]); assert.deepEqual([d1.filter((x) => x >= 0.04).length, d1.filter((x) => x <= -0.04).length], [64, 64]);
  ig(100 * med(d1.filter((x) => x > 0)), 1.2); ig(-100 * med(d1.filter((x) => x < 0)), 1.16);
  diz('4.422', '142', '138', '64', '1,2 por cento', '1,16');
  const ext = (topo) => Object.entries(AJ).flatMap(([k, v]) => v.map((x, i) => ({ k, i })).filter(({ i }) => i >= 20 && i + 10 < v.length && v.slice(i - 10, i + 11).every((y) => (topo ? v[i][H] >= y[H] : v[i][L] <= y[L]))));
  const m = (topo) => { const l = ext(topo), e = (o) => AJ[o.k][o.i][topo ? H : L]; return { n: l.length, amp: med(l.map((o) => amp(AJ[o.k][o.i]) / ampMed(AJ[o.k], o.i))), vol: med(l.map((o) => AJ[o.k][o.i][5] / volMed(AJ[o.k], o.i))), forte: pc(l.filter((o) => AJ[o.k][o.i][5] >= 1.3 * volMed(AJ[o.k], o.i)).length, l.length), longe: 100 * med(l.map((o) => Math.abs(AJ[o.k][Math.min(o.i + 5, AJ[o.k].length - 1)][C] / e(o) - 1))), perto: med(l.map((o) => AJ[o.k].slice(o.i - 10, o.i + 11).filter((y) => Math.abs(y[topo ? H : L] / e(o) - 1) <= 0.02).length)) }; };
  const t = m(true), f = m(false); assert.deepEqual([t.n, f.n], [135, 130]); ig(t.amp, 1.4); ig(f.amp, 1.22); ig(t.vol, 1.28); ig(f.vol, 1.14); ig(t.forte, 41.5, 1); ig(f.forte, 31.5, 1); ig(t.longe, 4.9, 1); ig(f.longe, 5.6, 1); ig(t.perto, 7.2, 1); ig(f.perto, 7.2, 1);
  diz('135 topos', '130 fundos', '1,40 vez', '1,22', '1,28 vez', '1,14', '41 de cada 100', '31 de cada 100', '5,6 por cento', '4,9 por cento', '21 pregões', 'pouco mais de 7');
  const nd = (k) => { let n = 1, d = 1, tot = 1; const v = AJ[k]; for (let i = 1; i < v.length; i++) { n *= v[i][O] / v[i - 1][C]; d *= v[i][C] / v[i][O]; tot *= v[i][C] / v[i - 1][C]; } return [(tot - 1) * 100, (n - 1) * 100, (d - 1) * 100]; };
  const b = nd('BOVA11'), v = nd('VALE3'), it = nd('ITUB4'); ig(b[0], 26, 0); ig(b[1], 21.7, 1); ig(b[2], 3.5, 1); ig(v[1], 26.1, 1); ig(v[2], -43.4, 1); ig(it[1], 53.7, 1); ig(it[2], -15.6, 1); assert.ok(Object.keys(AJ).every((k) => nd(k)[1] > 0));
  diz('26 por cento', '21,7', '3,5', 'perda de 43', '53,7', '15,6');
});

test('a máxima aguenta: com e sem padrão, mesma distância e por ano', () => {
  assert.equal(Q.length, 283); const s = com10(Q), c = com10(CS); assert.deepEqual([s.filter(segura).length, s.length, c.filter(segura).length, c.length], [68, 282, 325, 2014]);
  ig(pc(68, 282), 24, 0); ig(pc(325, 2014), 16, 0); ig(100 * med(Q.map(dist)), 1.5, 1); ig(100 * med(CS.map(dist)), 1.02);
  const cortes = [0, 0.005, 0.01, 0.015, 0.02, 0.03, 9]; let esp = 0;
  for (let n = 0; n < 6; n++) { const f = (o) => dist(o) >= cortes[n] && dist(o) < cortes[n + 1], cb = c.filter(f); esp += (s.filter(f).length * cb.filter(segura).length) / cb.length; }
  ig(pc(esp, s.length), 21.4, 1); ig(pc(61, 233), 26, 0); ig(pc(336, 1728), 19, 0);
  diz('283 sinais', '68 de 282', '24 em cada 100', 'só 16', '21,4', '24,1', '26', '19');
  for (const [ano, a, b, x, y] of [['2024', 51.3, 46.3, 15, 18], ['2025', 57.4, 55.2, 27, 14], ['2026', 50.6, 56.6, 28, 17]]) {
    const f = (o) => o.d.startsWith(ano); ig(q(s.filter(f), 10), a, 1); ig(q(c.filter(f), 10), b, 1); ig(pc(s.filter(f).filter(segura).length, s.filter(f).length), x, 0); ig(pc(c.filter(f).filter(segura).length, c.filter(f).length), y, 0);
  }
  const tela = JSON.stringify(A.blocos);
  for (const t of ['2024: 15% contra 18%', '2025: 27% contra 14%', '2026: 28% contra 17%', '2024: 51% contra 46%', '2025: 57% contra 55%', '2026: 51% contra 57%']) assert.ok(tela.includes(t), t);
  ig(pc(2014 - 325, 2014), 84, 0); ig(pc(1728 - 336, 1728), 81, 0); ig(pc(282 - 68, 282), 76, 0); ig(pc(68, 282) - pc(esp, s.length), 2.7, 1); diz('84 de 100', 'Depois de queda, em 81', 'três em cada quatro', 'quase três pontos');
});

test('confirmação, filas de velas verdes e volume de clímax', () => {
  const conf = (l) => { const x = { n: 0, ok: [], perdeu: 0 }; for (const o of l) { const v = AJ[o.k]; if (o.i + 3 >= v.length) continue; x.n++; for (let j = o.i + 1; j <= o.i + 3; j++) { if (v[j][H] > teto(o)) { x.perdeu++; break; } if (v[j][C] < piso(o)) { x.ok.push({ ...o, j }); break; } } } return x; };
  const s = conf(Q), c = conf(CS); assert.deepEqual([s.ok.length, s.perdeu], [111, 150]); ig(pc(111, s.n), 39, 0); ig(pc(c.ok.length, c.n), 30.5, 1);
  ig(-100 * med(s.ok.map((o) => AJ[o.k][o.j][C] / AJ[o.k][o.i][C] - 1)), 1.8, 1); ig(100 * med(s.ok.map((o) => teto(o) / AJ[o.k][o.j][C] - 1)), 3.65);
  const de = (l) => l.map((o) => ({ k: o.k, i: o.j })), a = de(s.ok), b = de(c.ok); assert.deepEqual(up(a), [50, 110]); ig(q(a, 10), 45, 0); ig(q(b, 10), 51, 0); ig(100 * med(a.filter((o) => o.i + 10 < AJ[o.k].length).map((o) => AJ[o.k][o.i + 10][C] / AJ[o.k][o.i][C] - 1)), -0.42);
  // lado dos fundos, só para a comparação falada
  const Fu = new Map(); for (const n of ['martelo', 'invertido', 'engolfoAlta', 'haramiAlta', 'perfuracao', 'pincaFundo']) for (const o of acha(n)) { const x = Fu.get(o.k + o.d) || { ...o, n: 0 }; x.n = Math.max(x.n, P[n][0]); Fu.set(o.k + o.d, x); }
  const okF = [...Fu.values()].flatMap((o) => { const v = AJ[o.k]; if (o.i + 3 >= v.length) return []; for (let j = o.i + 1; j <= o.i + 3; j++) { if (v[j][L] < piso(o)) return []; if (v[j][C] > teto(o)) return [{ k: o.k, i: j }]; } return []; });
  ig(q(okF, 10), 53, 0);
  const okC = todos(queda).flatMap((o) => { const v = AJ[o.k]; if (o.i + 3 >= v.length) return []; for (let j = o.i + 1; j <= o.i + 3; j++) { if (v[j][L] < v[o.i][L]) return []; if (v[j][C] > v[o.i][H]) return [{ k: o.k, i: j }]; } return []; });
  ig(q(okC, 10), 54, 0); diz('53 contra 54');
  diz('111', '150', '30,5', '39', '1,8 por cento', '1,5', '3,65', '45 em 100', '51', '110 casos', '0,42');
  const fila = (n) => mede(todos((v, i) => i - n + 1 >= 0 && v.slice(i - n + 1, i + 1).every((x) => x[C] > x[O])), 5);
  assert.deepEqual([3, 4, 5].map((n) => Math.round(fila(n).pct)), [55, 58, 62]); assert.equal(fila(5).n, 126); ig(mede(todos(() => true), 5).pct, 52, 0); diz('55', '58', '62', '52', '126');
  const forte = Q.filter((o) => AJ[o.k][o.i][5] >= 2 * volMed(AJ[o.k], o.i)); assert.equal(forte.length, 6); assert.deepEqual(up(forte), [6, 6]);
  assert.deepEqual(['enforcado', 'cadente', 'engolfoBaixa'].map((n) => acha(n).filter((o) => AJ[o.k][o.i][5] >= 2 * volMed(AJ[o.k], o.i)).length), [0, 0, 5]);
  const e = (verm) => acha('enforcado').filter((o) => (AJ[o.k][o.i][C] < AJ[o.k][o.i][O]) === verm);
  assert.deepEqual([e(true).length, e(false).length], [22, 16]); ig(q(e(true), 5), 45, 0); ig(q(e(false), 5), 63, 0); ig(q(e(true), 10), 45, 0); ig(q(e(false), 10), 38, 0);
});
