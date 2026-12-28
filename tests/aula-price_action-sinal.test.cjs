'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-sinal', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Diário até 18/12/2026, ajustado pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d), IX = (a, d) => B3[a].findIndex((x) => x[0] === d);
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, pc = (a, b) => (100 * a) / b, E = 1e-9;
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
/** Altura média dos 20 candles anteriores, na série crua. */
const amp = (v, i) => { let s = 0; for (let q = i - 20; q < i; q++) s += v[q][2] - v[q][3]; return s / 20; };
const tam = (a, d) => { const i = IX(a, d); return (B3[a][i][2] - B3[a][i][3]) / amp(B3[a], i); };

/* Regra nova: compra 1 centavo acima da máxima do candle i, válida por `val` pregões; proteção 1 centavo abaixo da mínima;
 * alvo de k vezes o risco; proteção e alvo no mesmo candle contam como perda. `meio`: sai no fechamento da entrada se ele
 * ficar abaixo do meio do sinal. `sobe`: depois do candle de entrada, a proteção vai para a mínima dele. */
function roda(v, i, k, o = {}) {
  const H = v[i][2], Lo = v[i][3], gat = H + (o.folga || 0.01), stop = Lo - 0.01;
  for (let j = i + 1; j <= i + (o.val || 1) && j < v.length; j++) {
    if (v[j][2] < gat - E) continue;
    const ent = Math.max(gat, v[j][1]), risco = ent - stop, alvo = ent + k * risco, base = { j, ent, risco, dia: j - i };
    for (let q = j; q < v.length; q++) {
      const [, O, h, l, c] = v[q];
      if (l <= stop + E) return { ...base, q, r: ((q > j ? Math.min(O, stop) : stop) - ent) / risco, hit: false };
      if (h >= alvo - E) return { ...base, q, r: ((q > j ? Math.max(O, alvo) : alvo) - ent) / risco, hit: true };
      if (o.meio && q === j && c < (H + Lo) / 2) return { ...base, q, r: (c - ent) / risco, hit: false };
      if (o.sobe && q === j) {
        const s2 = l - 0.01;
        for (let z = q + 1; z < v.length; z++) { const [, O2, h2, l2] = v[z]; if (l2 <= s2 + E) return { ...base, q: z, r: (Math.min(O2, s2) - ent) / risco, hit: false }; if (h2 >= alvo - E) return { ...base, q: z, r: (Math.max(O2, alvo) - ent) / risco, hit: true }; }
        return { ...base, aberto: 1 };
      }
    }
    return { ...base, aberto: 1 };
  }
  return null;
}
function estudo(f, k = 1, o = {}, de = '0', ate = '9') {
  let n = 0, disp = 0; const ops = [];
  for (const v of Object.values(D)) for (let i = 20; i < v.length - (o.val || 1); i++) { if (!f(v, i) || v[i][0] < de || v[i][0] > ate) continue; n++; const x = roda(v, i, k, o); if (!x) continue; disp++; if (!x.aberto) ops.push({ ...x, v, i }); }
  const hit = ops.filter((x) => x.hit).length;
  return { n, disp, ops, hit, fech: ops.length, pDisp: pc(disp, n), acerto: pc(hit, ops.length), m: media(ops.map((x) => x.r)) };
}
const todos = () => true, alta = (v, i) => v[i][4] > v[i][1] + E, baixa = (v, i) => v[i][4] < v[i][1] - E;
const estreito = (v, i) => v[i][2] - v[i][3] <= 0.7 * amp(v, i), largo = (v, i) => v[i][2] - v[i][3] >= 1.3 * amp(v, i);

test('30 minutos ou mais, 16 blocos no limite, 4 perguntas, fontes, JSON em dia', () => {
  const seg = aula.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.2; assert.ok(seg >= 1800, seg / 60 + ' min');
  assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); for (const b of aula.blocos) assert.ok(V.texto(b).length <= 1750, b.t);
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3);
  assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const src = le(`cursos/videoaulas/${ID}.cjs`); assert.ok(!src.includes('—') && !JSON.stringify(aula).includes('—'), 'travessão');
  for (const b of aula.blocos) for (const f of b.f) if (f.t && f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11));
});
test('candle de alta contra candle de baixa como sinal', () => {
  const t = estudo(todos), a = estudo(alta), b = estudo(baixa), a2 = estudo(alta, 2), b2 = estudo(baixa, 2);
  assert.equal(t.n, 4326); assert.deepEqual([Math.round(a.pDisp), Math.round(b.pDisp), Math.round(a.acerto), Math.round(b.acerto), Math.round(a2.acerto)], [65, 32, 49, 45, 35]);
  perto(a.m, -0.04); perto(b.m, -0.11); perto(a2.m, 0.03); perto(b2.m, -0.08); perto(t.m, -0.06);
  assert.ok(estudo(alta, 1, {}, '0', '20250630').m < estudo(baixa, 1, {}, '0', '20250630').m, 'na primeira metade a vantagem não aparece');
  diz('4.326 candles', '65 casos em 100', 'em 32', '49 de cada 100', 'em 45', '0,04 vezes o risco', '0,11', 'mais 0,03', 'menos 0,08', 'Menos 0,06 vezes o risco', 'até a metade de 2025 ela nem apareceu');
});
test('estreito contra largo, também contando o candle duvidoso como ganho', () => {
  const e = estudo(estreito), l = estudo(largo), e2 = estudo(estreito, 2), l2 = estudo(largo, 2);
  assert.deepEqual([Math.round(e.pDisp), Math.round(l.pDisp), Math.round(e.acerto), Math.round(l.acerto), e.fech, l.fech], [57, 39, 41, 53, 578, 319]);
  perto(e.m, -0.19); perto(l.m, 0.05); perto(e2.m, -0.15); perto(l2.m, 0.19);
  for (const [de, ate] of [['0', '20250630'], ['20250701', '9']]) for (const k of [1, 2]) assert.ok(estudo(largo, k, {}, de, ate).m > estudo(estreito, k, {}, de, ate).m);
  for (const k of [1, 2]) { const r = estudo(estreito, k).ops.map((x) => { const [, , h, lo] = x.v[x.q]; return lo <= x.v[x.i][3] - 0.01 + E && h >= x.ent + k * x.risco - E ? k : x.r; }); assert.ok(media(r) < 0); }
  diz('57 vezes em 100', 'contra 39', 'acertou 41 em 100', '0,19 vezes o risco', 'acertou 53', 'em 0,05', 'Menos 0,15 no estreito, mais 0,19 no largo', 'menos de 600 operações', 'pouco mais de 300');
});
test('salto por cima, folga, validade, regra do meio e proteção na entrada', () => {
  const t = estudo(todos), t2 = estudo(todos, 2);
  let disp = 0, ate3 = 0, um = 0, acima = 0; const extra = [];
  for (const v of Object.values(D)) for (let i = 20; i < v.length - 1; i++) { const H = v[i][2], x = v[i + 1]; if (x[2] < H + 0.01 - E) continue; disp++; if (x[2] - H <= 0.031) ate3++; if (x[2] - H <= 0.011) um++; if (x[1] > H + 0.01 + E) { acima++; extra.push((x[1] - (H + 0.01)) / (H + 0.01 - (v[i][3] - 0.01))); } }
  assert.deepEqual([disp, ate3, um], [2093, 89, 30]); assert.equal(Math.round(pc(acima, disp)), 28); perto(media(extra), 0.39);
  const f3 = estudo(todos, 1, { folga: 0.03 }); perto(t.acerto, 47.7, 0.05); perto(f3.acerto, 48, 0.05); perto(f3.m, -0.06);
  const v3 = estudo(todos, 1, { val: 3 }), d = [1, 2, 3].map((n) => v3.ops.filter((x) => x.dia === n));
  assert.deepEqual(d.map((x) => x.length), [2084, 542, 299]); perto(media(d[0].map((x) => x.r)), -0.06); perto(media(d[1].map((x) => x.r)), -0.07); perto(media(d[2].map((x) => x.r)), -0.16);
  d.forEach((x, i) => perto(pc(x.filter((y) => y.hit).length, x.length), [47.6, 47.2, 42.8][i], 0.05)); assert.equal(Math.round(100 - v3.pDisp), 32);
  let tocou = 0; for (const x of t.ops) if (x.v[x.j][3] <= x.v[x.i][3] - 0.01) tocou++; assert.equal(Math.round(pc(tocou, t.disp)), 18);
  const m = estudo(todos, 1, { meio: 1 }); assert.deepEqual([t.hit, m.hit], [995, 973]); perto(t.m, -0.063, 0.001); perto(m.m, -0.057, 0.001); perto(t2.m, 0, 0.005); perto(estudo(todos, 2, { meio: 1 }).m, 0, 0.005);
  const s2 = estudo(todos, 2, { sobe: 1 }); assert.deepEqual([t2.hit, s2.hit], [708, 513]); assert.ok((708 - 513) / 708 > 0.25); assert.ok(s2.m < t2.m && t2.m - s2.m < 0.03);
  diz('28 em cada 100', '39 por cento', '89 em 2.093', 'só 30', '47,7 para 48', '2.084 operações', '542 operações', '299 operações', 'menos 0,16', '47,6 no primeiro para 42,8', '32 ordens em cada 100', '18 de cada 100', 'menos 0,063', 'menos 0,057', '708 operações', 'sobraram 513');
});
test('casos reais falados', () => {
  const ok = (l) => { for (const [a, d, c, x] of l) perto(P(a, d)[c], x); }, amanha = (a, d) => B3[a][IX(a, d) + 1];
  ok([['PETR4', '20250409', 1, 31.31], ['PETR4', '20250409', 2, 33.58], ['PETR4', '20250409', 3, 31.04], ['PETR4', '20250409', 4, 33.3], ['PETR4', '20250410', 2, 33.02], ['PETR4', '20250410', 4, 31.23], ['PETR4', '20250430', 4, 29.99], ['PETR4', '20250411', 3, 30.78]]);
  assert.ok(tam('PETR4', '20250409') > 3 && P('PETR4', '20250410')[3] > 31.03 && 33.3 - 31.03 > 2);
  /* ITUB4, estreito que deu certo */
  ok([['ITUB4', '20241203', 3, 32.18], ['ITUB4', '20241203', 2, 32.52], ['ITUB4', '20241205', 2, 33.5]]); perto(tam('ITUB4', '20241203'), 0.5, 0.02); perto(amp(B3.ITUB4, IX('ITUB4', '20241203')), 0.67);
  assert.ok(amanha('ITUB4', '20241203')[1] <= 32.53 && amanha('ITUB4', '20241203')[2] >= 32.53 && amanha('ITUB4', '20241203')[3] > 32.17); perto(32.53 + 2 * 0.36, 33.25); assert.equal(Math.round(180 / 0.36), 500); perto(0.72 * 500, 360); perto(500 * 32.53, 16000, 500);
  /* PETR4, estreito que falhou */
  ok([['PETR4', '20251217', 3, 30.82], ['PETR4', '20251217', 2, 31.08], ['PETR4', '20251218', 1, 31.2], ['PETR4', '20251223', 1, 30.55]]); assert.ok(tam('PETR4', '20251217') < 0.5); perto(31.09 - 30.81, 0.28); perto(31.2 - 30.55, 0.65); assert.ok(0.65 > 2 * 0.28);
  assert.ok(['20251218', '20251219', '20251222'].every((d) => P('PETR4', d)[3] > 30.81));
  /* saltos */
  ok([['PETR4', '20240731', 3, 36.96], ['PETR4', '20240731', 2, 37.41], ['PETR4', '20240801', 1, 37.75], ['PETR4', '20240801', 3, 36.79]]); perto(37.42 - 36.95, 0.47); perto(37.75 - 36.95, 0.8); perto((0.8 / 0.47 - 1) * 100, 70, 0.5);
  ok([['VALE3', '20261126', 2, 58.73], ['VALE3', '20261126', 4, 58.73], ['VALE3', '20261127', 1, 59.5], ['VALE3', '20261127', 3, 56.89]]); perto(58.74 - 57.53, 1.21); perto(59.5 - 57.53, 1.97);
  /* WEGE3: salto que não anulou */
  ok([['WEGE3', '20250407', 3, 42.65], ['WEGE3', '20250407', 2, 44.11], ['WEGE3', '20250408', 1, 44.52], ['WEGE3', '20250424', 2, 48.98]]); perto(44.12 - 42.64, 1.48); perto(44.52 - 42.64, 1.88); perto(44.52 + 2 * 1.88, 48.28);
  const w = B3.WEGE3.slice(IX('WEGE3', '20250408')); assert.equal(w.find((x) => x[2] >= 48.28)[0], '20250424'); assert.ok(w.slice(0, 11).every((x) => x[3] > 42.64));
  assert.equal(Math.floor(300 / 1.48), 202); perto(200 * 1.88, 376); assert.equal(Math.floor(300 / 1.88), 159);
  /* regra do meio: salva e custa */
  ok([['PETR4', '20240306', 2, 40.84], ['PETR4', '20240306', 3, 40.11], ['PETR4', '20240307', 4, 40.39], ['PETR4', '20240308', 1, 35.9]]); assert.ok(40.39 < (40.84 + 40.11) / 2 && P('PETR4', '20240307')[3] > 40.1); perto(40.85 - 40.39, 0.46); perto(40.85 - 35.9, 4.95); perto(4.95 / 0.75, 7, 0.45); assert.equal(Math.round(180 / 0.75), 240); perto(4.95 * 240, 1188);
  ok([['PETR4', '20260226', 2, 39.8], ['PETR4', '20260227', 1, 39.92], ['PETR4', '20260227', 4, 39.33], ['PETR4', '20260302', 1, 41.3], ['PETR4', '20260303', 2, 42]]); assert.ok(39.33 < (39.8 + 38.97) / 2); perto(39.92 + 2 * (39.92 - 38.96), 41.84); assert.ok(P('PETR4', '20260302')[2] < 41.84);
  /* ITUB4: proteção na mínima da entrada */
  ok([['ITUB4', '20250106', 3, 30.11], ['ITUB4', '20250107', 1, 31.32], ['ITUB4', '20250107', 3, 31.24], ['ITUB4', '20250108', 1, 31.22], ['ITUB4', '20250108', 3, 30.86], ['ITUB4', '20250130', 2, 34.18]]); perto(31.32 - 30.1, 1.22); perto(31.32 - 31.23, 0.09); perto(31.32 - 31.22, 0.1); perto(31.32 + 2 * 1.22, 33.76); perto(33.76 - 31.32, 2.44);
  const it = B3.ITUB4.slice(IX('ITUB4', '20250107')); assert.ok(it.slice(0, it.findIndex((x) => x[2] >= 33.76) + 1).every((x) => x[3] > 30.1));
  diz('31,31', '31,04', '33,30', '33,59', '33,02', '31,23', '29,99', '30,78', '32,18 a 32,52', '32,53', '32,17', '33,25', '500 ações', '30,82 a 31,08', '31,20', '30,55', '65 centavos', '37,75', '80 centavos', '70 por cento', '58,73', '59,50', '1,97', '42,65 a 44,11', '44,52', '48,28', '376 reais', '40,85', '40,39', '35,90', '4,95', '39,92', '41,84', '39,33', '31,24', '30,86', '31,22', '2,44', '1.188');
});
test('contas de exemplo em mini-índice e da pergunta', () => {
  assert.equal(131725 - 131555, 170); perto(170 * 0.2, 34); assert.equal(Math.floor(200 / 34), 5); assert.equal(131800 - 131555, 245); perto(245 * 0.2, 49); assert.equal(49 * 5, 245); assert.equal(5 * 5 * 0.2, 5); assert.equal(15 * 0.2, 3); assert.equal(0.02 * 200, 4);
  assert.equal((23 - 21) / (21 - 20), 2); assert.equal((46 - 42) / (42 - 40), 2);
  diz('170 pontos', '34 reais por contrato', 'cabem 5', '245 pontos', '49 reais', '245 reais', '15 pontos, 3 reais');
});
