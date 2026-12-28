'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), R = require('../cursos/candles/regras.cjs');
const { AJ, B3, acha, mede, comum, queda, subida, longo, pequeno, doji, volMed, med, O, H, L, C, V: VOL } = R;
const ID = 'candles-tres-candles', raw = fs.readFileSync(path.join(__dirname, '../src/studies/videoaulas/' + ID + '.json'), 'utf8'), aula = JSON.parse(raw), roteiro = require('../cursos/videoaulas/' + ID + '.cjs');
const tudo = roteiro.blocos.flatMap((b) => b.f.map((x) => x[0])).join(' ') + ' ' + JSON.stringify(roteiro.blocos);
const fala = (...t) => t.forEach((x) => assert.ok(tudo.includes(x), 'falta na aula: ' + x));
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n, ig = (a, b, n = 2) => assert.equal(r(a, n), b);
const P = (a, d) => B3[a].find((x) => x[0] === d), ix = (a, d) => B3[a].findIndex((x) => x[0] === d), dep = (a, d, n) => B3[a][ix(a, d) + n];
const all = []; for (const [k, v] of Object.entries(AJ)) for (let i = 20; i < v.length; i++) all.push({ k, i, v, d: v[i][0] });
const alta = (x) => x[C] > x[O], baixa = (x) => x[C] < x[O], meio = (x) => (x[O] + x[C]) / 2, topo = (x) => Math.max(x[O], x[C]), base = (x) => Math.min(x[O], x[C]);
const m = (l, h = 5) => mede(l, h);

test('30 minutos, limite por bloco, 4 perguntas, fontes, JSON em dia, sem travessão', () => {
  const n = aula.blocos.map((b) => V.texto(b).length), tot = n.reduce((a, b) => a + b, 0);
  assert.ok(tot / 14.2 >= 1800, 'segundos ' + tot / 14.2); assert.ok(tot >= 25700 && tot <= 27500, 'letras ' + tot); assert.ok(n.every((x) => x <= G.LIMITE));
  assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), raw);
  assert.ok(!/—/.test(raw)); assert.ok(!/\bR\b(?!\$)/.test(tudo));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11), b.t);
});
test('funil da estrela da manhã e estrelas pela regra completa', () => {
  assert.equal(all.length, 4332); let f = all.filter((o) => queda(o.v, o.i - 2)); assert.equal(f.length, 1770);
  f = f.filter((o) => baixa(o.v[o.i - 2]) && longo(o.v, o.i - 2)); assert.equal(f.length, 187);
  f = f.filter((o) => pequeno(o.v[o.i - 1])); assert.equal(f.length, 63);
  f = f.filter((o) => topo(o.v[o.i - 1]) <= o.v[o.i - 2][C] + 1e-9); assert.equal(f.length, 23);
  f = f.filter((o) => alta(o.v[o.i]) && o.v[o.i][C] > meio(o.v[o.i - 2])); assert.equal(f.length, 1);
  assert.equal(acha('estrelaManha').length, 1); assert.equal(acha('estrelaNoite').length, 2); fala('4.332', '1.770', '187', 'Sobraram 63', 'Sobraram 23', 'Sobrou um', 'duas vezes');
});
test('estrela solta: casos, extremo furado, dia comum e volume', () => {
  const solta = all.filter((o) => queda(o.v, o.i - 2) && baixa(o.v[o.i - 2]) && pequeno(o.v[o.i - 1]) && alta(o.v[o.i]) && o.v[o.i][C] > meio(o.v[o.i - 2]));
  const soltaT = all.filter((o) => subida(o.v, o.i - 2) && alta(o.v[o.i - 2]) && pequeno(o.v[o.i - 1]) && baixa(o.v[o.i]) && o.v[o.i][C] < meio(o.v[o.i - 2]));
  const fura = (l, s) => { let t = 0, b = 0; for (const o of l) { const v = o.v; if (o.i + 10 >= v.length) continue; t++; const j = v.slice(o.i - 2, o.i + 1), ex = s > 0 ? Math.min(...j.map((x) => x[L])) : Math.max(...j.map((x) => x[H])); if (v.slice(o.i + 1, o.i + 11).some((y) => (s > 0 ? y[L] < ex : y[H] > ex))) b++; } return [b, t, r((100 * b) / t, 1)]; };
  assert.deepEqual([solta.length, soltaT.length], [89, 104]); assert.deepEqual(fura(solta, 1), [51, 85, 60]); assert.equal(fura(soltaT, -1)[2], 55.8);
  assert.equal(fura(all.filter((o) => queda(o.v, o.i - 2)), 1)[2], 66.3); assert.equal(fura(all.filter((o) => subida(o.v, o.i - 2)), -1)[2], 72.8);
  assert.equal(m(solta).pct, 44.7); assert.equal(comum(null, 5).pct, 52.3);
  const va = solta.filter((o) => o.v[o.i][VOL] > volMed(o.v, o.i)), vb = solta.filter((o) => !(o.v[o.i][VOL] > volMed(o.v, o.i)));
  assert.deepEqual([va.length, m(va).pct, vb.length, m(vb).pct], [44, 37.5, 45, 51.1]);
  assert.equal(all.filter((o) => [0, 1, 2].every((j) => doji(o.v[o.i - j]))).length, 5);
  fala('89 casos', '104', '51 furaram', '60 em cada 100', '66 de cada 100', '56 de cada 100', 'contra 73', '45 de cada 100', 'média de 52', '44 casos', '37 de cada 100', 'em 51', 'Foram 5 vezes');
});
test('preço da espera e contas de tamanho', () => {
  const dist = (l, n) => r(med(l.map((o) => { const v = AJ[o.k]; return 100 * (1 - Math.min(...v.slice(o.i - n + 1, o.i + 1).map((x) => x[L])) / v[o.i][C]); })));
  const solta = all.filter((o) => queda(o.v, o.i - 2) && baixa(o.v[o.i - 2]) && pequeno(o.v[o.i - 1]) && alta(o.v[o.i]) && o.v[o.i][C] > meio(o.v[o.i - 2]));
  assert.deepEqual([dist(acha('martelo'), 1), dist(acha('engolfoAlta'), 2), dist(solta, 3)], [1.32, 2.51, 2.5]); fala('1,32 por cento', '2,51', '2,5.');
  ig(52 - 49.71, 2.29); assert.equal(Math.floor(500 / 2.29), 218); ig(200 * 2.29, 458, 0); ig(500 * 2.29, 1145, 0); assert.equal(500 / (40 - 38), 250);
  assert.equal(Math.min(P('VALE3', '20250624')[3], P('VALE3', '20250625')[3], P('VALE3', '20250626')[3]), 49.72); assert.equal(P('VALE3', '20250702')[2], 55.7);
  ig(39 - 37.86, 1.14); assert.equal(Math.floor(300 / 1.14), 263); ig(200 * 1.14, 228, 0);
  fala('2,29', '218', '458', '229 reais', '1.145', '1,14 por ação', '263', '228 reais');
});
test('três dias seguidos, soldados e corvos', () => {
  const seq = (v, i, s) => [0, 1, 2].every((j) => (v[i - j][C] - v[i - j][O]) * s > 0 && (v[i - j][C] - v[i - j - 1][C]) * s > 0);
  const a = all.filter((o) => seq(o.v, o.i, 1)), b = all.filter((o) => seq(o.v, o.i, -1));
  assert.deepEqual([a.length, m(a, 1).pct, m(a, 5).pct, m(b, 1).pct, comum(null, 1).pct], [330, 43.8, 51.7, 46.4, 50.3]);
  const p = a.filter((o) => !seq(o.v, o.i - 1, 1)), q = a.filter((o) => seq(o.v, o.i - 1, 1)); assert.deepEqual([m(p, 1).pct, q.length, m(q, 1).pct], [45.3, 128, 41.4]); ig(m(a, 1).media, -0.1);
  assert.equal(acha('soldados').length, 2); assert.equal(acha('corvos').length, 7); assert.equal(m(acha('corvos')).sobe, 4);
  { const i = ix('VALE3', '20260525'); ig(R.amp(AJ.VALE3[i]) / R.ampMed(AJ.VALE3, i), 0.58); ig(AJ.VALE3[i][5] / volMed(AJ.VALE3, i), 0.35); fala('0,58', '0,35'); }
  ig((1 - dep('PETR4', '20240509', 5)[4] / P('PETR4', '20240509')[4]) * 100, 10.5, 1); ig((1 - dep('VALE3', '20260525', 5)[4] / P('VALE3', '20260525')[4]) * 100, 2.3, 1);
  fala('330', '44 de cada 100', 'sobe em 50', '52 de cada 100', '46 de cada 100', '128', '41 de cada 100', '10,5 por cento', '7 casos', 'em quatro');
  for (const c of ['20241216', '20240802']) assert.ok(acha('corvos').some((o) => o.d === c));
  assert.ok(Math.max(...B3.BOVA11.slice(ix('BOVA11', '20241216') + 1, ix('BOVA11', '20241216') + 11).map((x) => x[2])) < P('BOVA11', '20241212')[2]);
});
test('dois corvos, bebê abandonado e a confirmação de Martins', () => {
  const dc = all.filter((o) => { const v = o.v, a = v[o.i - 2], b = v[o.i - 1], c = v[o.i]; return subida(v, o.i - 2) && alta(a) && baixa(b) && baixa(c) && b[O] > a[C] && b[C] > a[C] && c[O] > b[C] && c[C] < b[C] && c[C] > a[O]; });
  assert.deepEqual([dc.length, m(dc, 5).sobe, m(dc, 10).sobe, m(dc, 10).media], [8, 5, 6, 2.76]);
  assert.deepEqual([acha('bebeTopo').length, acha('bebeFundo').length], [2, 0]); assert.ok(acha('bebeTopo').some((o) => o.d === '20240425'));
  assert.deepEqual([acha('bebeCorpoFundo').length, m(acha('bebeCorpoFundo')).pct, acha('bebeCorpoTopo').length, m(acha('bebeCorpoTopo')).pct, comum(queda, 5).pct], [37, 37.8, 35, 62.9, 50.5]);
  const cf = all.filter((o) => { const v = o.v, a = v[o.i - 2], b = v[o.i - 1], c = v[o.i]; return baixa(a) && alta(c) && topo(b) < base(a) && topo(b) < base(c) && a[L] < v[o.i - 3][L]; });
  const ct = all.filter((o) => { const v = o.v, a = v[o.i - 2], b = v[o.i - 1], c = v[o.i]; return alta(a) && baixa(c) && base(b) > topo(a) && base(b) > topo(c) && a[H] > v[o.i - 3][H]; });
  assert.deepEqual([cf.length, m(cf).pct, ct.length, m(ct).pct], [43, 34.9, 42, 57.1]);
  ig((1 - dep('PETR4', '20261030', 5)[4] / 52.71) * 100, 14.3, 1); ig((dep('VALE3', '20250626', 5)[4] / 52 - 1) * 100, 5.8, 1);
  ig(52.71 - 51.2, 1.51); ig(52.71 - 45.19, 7.52); assert.equal(dep('PETR4', '20261030', 1)[1], 51.2); assert.equal(dep('PETR4', '20261030', 5)[4], 45.19);
  fala('8 vezes', 'em 5 delas', '6 das 8', '2,76', '2 casos de topo', '37 casos de fundo', '38 de cada 100', '35 de topo', '63 de cada 100', '43 casos', '35 de cada 100', '42 casos', '57 de cada 100', '14,3 por cento', '5,8 por cento', '1,51', '7,52');
});
test('preços falados dos casos reais e perdas com salto', () => {
  assert.deepEqual([P('PETR4', '20240507')[1], P('PETR4', '20240509')[4], P('PETR4', '20240515')[1]], [40.15, 41.67, 37.6]);
  assert.deepEqual(P('ITUB4', '20260813').slice(1, 5).filter((_, i) => i === 0 || i === 3), [38.38, 38.31]); assert.equal(P('ITUB4', '20260814')[3], 37.87); assert.equal(P('ITUB4', '20260820')[3], 37.35); ig(volMed(AJ.ITUB4, ix('ITUB4', '20260814')) && AJ.ITUB4[ix('ITUB4', '20260814')][5] / volMed(AJ.ITUB4, ix('ITUB4', '20260814')), 1.83);
  ig((18.45 + 19) / 2, 18.73); assert.equal(P('GGBR4', '20240717')[2], 19.13); ig(19.13 - 18.68, 0.45); ig(19 - 18.68, 0.32); assert.equal(P('GGBR4', '20240718')[4], 18.68); assert.equal(P('GGBR4', '20240724')[3], 17.61);
  assert.deepEqual([P('BOVA11', '20241216')[4], P('BOVA11', '20241230')[4], P('ITUB4', '20240802')[4], P('ITUB4', '20240814')[4]], [120.22, 117.27, 32.95, 36.47]);
  assert.deepEqual([P('VALE3', '20240424')[4], P('VALE3', '20240425')[4], P('VALE3', '20240507')[4]], [63.56, 62.22, 64.58]);
  ig(41.67 - 40.14, 1.53); ig(41.67 - 37.6, 4.07);
  fala('40,15', '41,67', '37,60', '38,38', '38,31', '1,83', '37,35', '18,72', '19,13', '45 centavos', '32 centavos', '17,61', '120,22', '117,27', '32,95', '36,47', '63,56', '62,22', '64,58', '1,53', '4,07');
});
