'use strict';
/* Refaz as contas do módulo 2 e confere os números reais nos JSON. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const DADOS = require('./dados.json');
const ler = (n) => DADOS[n];
const G = require('./graficos.cjs');
const ig = (a, b, d = 2) => assert.ok(Math.abs(a - b) <= 0.5 * 10 ** -d + 1e-9, a + ' != ' + b);
const eq = (a, b) => assert.deepStrictEqual(a, b);
const soma = (l) => l.reduce((a, b) => a + b, 0);
const texto = (n) => fs.readFileSync(path.join(__dirname, n + '.md'), 'utf8');
const tem = (n, ...ss) => ss.forEach((s) => assert.ok(texto(n).includes(s), n + ' sem: ' + s));
const s = (g, i = 0) => G[g].s[i][1];

/* capítulo 4 */
{
  const q = [100, 200, 300, 400, 500, 600], fixo = 3000, total = [4200, 5000, 5700, 6600, 8000, 10200], ant = [fixo, ...total];
  const med = total.map((t, i) => t / q[i]), mg = total.map((t, i) => (t - ant[i]) / 100), vm = total.map((t, i) => (t - fixo) / q[i]);
  eq([med, mg, vm], [s('eco4-medio'), s('eco4-medio', 1), s('eco4-medio', 2)]);
  eq(Math.min(...med), 16); eq(q[med.indexOf(16)], 500);
  const br = (v) => v.toLocaleString('pt-BR'), d2 = (v) => v.toFixed(2).replace('.', ',');
  q.forEach((n, i) => tem('04', `| ${n} | ${br(total[i])} | ${mg[i]} | ${d2(med[i])} |`));
  const rec = [300, 400, 500, 600].map((n) => n * 18); eq(rec, s('eco4-receita')); eq(total.slice(2), s('eco4-receita', 1));
  eq(rec.map((r, i) => r - total[i + 2]), [-300, 600, 1000, 600]);
  tem('04', 'resultado de −300', 'lucro de 1.000', 'sobe R$ 1.400', 'R$ 14 por marmita', 'R$ 16,50');
  eq(12 * 400 - total[3], -1800); tem('04', 'prejuízo de 1.800', 'prejuízo é de 3.000');
  assert.ok(12 >= Math.min(...vm) && 12 < Math.min(...med));
  tem('cards', 'R$ 16 |', 'De 400 para 500 cada unidade custa 14', 'De 500 para 600 cada unidade custa 22', 'lucro de 1.000');
}
/* alavancagem operacional */
{ const l = (k) => 1000 * k - 400 * k - 400; eq([l(1), Math.round(l(1.1)), Math.round(l(0.9))], [200, 260, 140]); tem('04', 'O lucro é 200', 'lucro a 260: alta de 30%', 'lucro vai a 140: queda de 30%'); }
/* lucro econômico */
{ const c = 360000 - 300000, o = 48000 + 200000 * 0.1; eq([c, o, c - o], [60000, 68000, -8000]); eq([c / 1000, o / 1000], s('eco4-oportunidade')); tem('04', '= 60.000', '68.000', '= −8.000'); tem('cards', '−8 mil', '60 mil'); }
/* monopólio, ROIC, exemplos e exercícios */
eq([[10, 100], [9, 120], [8, 140]].map(([p, q]) => (p - 6) * q), [400, 360, 280]); tem('04', 'lucro de 400', 'lucro de 360', 'lucro de 280');
eq([4 * 5, 20 * 0.5, 8 * 2, 6 * 3, 5 * 3], [20, 10, 16, 18, 15]); tem('04', 'ROIC de 20%', 'ROIC de 10%', '! 16%.'); tem('cards', '20% | ROIC');
eq([5000 + 12 * 1000, (5000 + 12 * 2000) / 2000, 200 * 15 - 200 * 12], [17000, 14.5, 600]); tem('04', 'R$ 17 por peça', 'R$ 14,50', 'Sobra: 600');
eq([(9600 - 9000) / 50, 90000 - 110000], [12, -20000]); tem('04', 'R$ 12.', '−R$ 20.000');

/* capítulo 5 */
{
  const prod = [10, 18, 24, 28, 30], extra = prod.map((p, i) => p - (prod[i - 1] || 0)), val = extra.map((x) => x * 50);
  eq(val, s('eco5-contratar')); eq(s('eco5-contratar', 1), Array(5).fill(250));
  prod.forEach((p, i) => tem('05', `| ${i + 1} | ${p} | ${extra[i]} | ${val[i]} |`)); eq(val.filter((v) => v > 250).length, 3); eq(extra[3] * 70, 280); tem('05', 'R$ 280');
}
{
  const t = (d, f) => 100 * d / f;
  eq([552 + 48, 552 + 48 + 400], [600, 1000]); ig(t(48, 600), 8); ig(t(600, 1000), 60); ig(t(552, 1000), 55.2); ig(t(28, 580), 4.8, 1);
  eq(s('eco5-desalento'), [8, 4.8]); tem('05', '= 8%', '= 60%', '= 55,2%', 'vai a 4,8%'); tem('cards', '28 em 580 dão 4,8%', '8% | desemprego');
}
const F = ler('fred-eua').series, M = ler('macro-eua-90').series;
const v = (k, d) => { const x = F[k].find((y) => y[0] === d); assert.ok(x, k + ' sem ' + d); return x[1]; };
eq(['2019-12', '2020-04', '2021-12', '2023-12', '2025-12', '2026-11'].map((d) => v('UNRATE', d + '-01')), s('eco5-eua'));
eq(v('UNRATE', '2026-11-01'), 4); eq([M.U6RATE.s.at(-1), M.CIVPART.s.at(-1)], [7.5, 61.8]); assert.ok(M.U6RATE.u.startsWith('2026-11') && M.CIVPART.u.startsWith('2026-11'));
tem('05', '4,0% na série UNRATE', '7,5% na série U6RATE', '61,8% (série CIVPART)'); tem('cards', '7,5% |', 'contra 4,0% oficial');
eq([v('PAYEMS', '2026-10-01'), v('PAYEMS', '2026-11-01')], [159215, 159209]); tem('05', '159.215 mil', '159.209 mil', '6 mil vagas');
{
  const br = ler('macro-global').paises['076'].des; eq([br.ant, br.v, br.per], [6.9, 6, '2025']); tem('05', 'de 6,9% em 2024 para 6,0% em 2025');
  const w0 = v('CES0500000003', '2025-11-01'), w1 = v('CES0500000003', '2026-11-01'), c0 = v('CPIAUCSL', '2025-11-01'), c1 = v('CPIAUCSL', '2026-11-01');
  eq([w0, w1], [37, 38.1]); ig((w1 / w0 - 1) * 100, 2.97); ig((c1 / c0 - 1) * 100, 3.73); ig((w1 / w0 / (c1 / c0) - 1) * 100, -0.73);
  tem('05', '37,00', '38,10', '2,97%', '3,73%', 'queda de 0,73%'); tem('cards', '−0,73%');
}
eq([2 + 2 + 3 + 3 + 30, (3 + 4 + 5 + 6 + 32) / 5], [40, 10]); tem('05', 'A média é 8 mil', 'A mediana é 3 mil', 'Média 10 e mediana 5');
ig(100 * 1000 / 1500, 66.7, 1); ig(1.07 / 1.05, 1.019, 3); ig((1.03 / 1.06 - 1) * 100, -2.8, 1); eq([5 * 40, 30 / (470 + 30), 50 / 500, 100 / 1000], [200, 0.06, 0.1, 0.1]);
tem('05', '66,7%', '1,019', 'cerca de 2,8%', '= 6%');

/* capítulo 6 */
eq([100, 180 - 100, 300 - 180], [100, 80, 120]); eq(100 + 180 + 300, 580); tem('06', 'daria 580');
eq([650 + 170 + 200 + (140 - 160), 520 + 330 + 150], [1000, 1000]); eq(700 + 180 + 190 + (120 - 90), 1100); tem('06', '= 1.000', 'somam 1.000', '= 1.100'); tem('cards', '1.000 |');
{ const n = [100 * 5, 110 * 6], r = [100 * 5, 110 * 5]; eq([n, r], [s('eco6-nominal'), s('eco6-nominal', 1)]); ig((n[1] / n[0] - 1) * 100, 32); ig((r[1] / r[0] - 1) * 100, 10); ig(n[1] / r[1] * 100, 120); ig(1.1 * 1.2, 1.32); tem('06', '660, alta de 32%', 'vale 550', '= 120'); tem('cards', 'Real de 550 e deflator de 120'); }
eq(F.A191RL1Q225SBEA.at(-1), ['2026-07-01', 4.3]); ig((1.043 ** 0.25 - 1) * 100, 1.06); tem('06', '4,3%', '1,06%');
ig(0.6 * 10 + 0.4 * -5, 4); ig(0.6 * 10 + 0.3 * 4 + 0.1 * 6, 7.8); tem('06', '= 4%', 'sobe 7,8%');
{
  const r = ler('rf-series').ipca.slice(-3); eq(r.map((x) => x[1]), [0.82, 0.14, 0.36]); assert.strictEqual(new Date(r[2][0] * 1000).toISOString().slice(0, 7), '2026-11');
  ig((r.reduce((a, x) => a * (1 + x[1] / 100), 1) - 1) * 100, 1.32); tem('06', '0,82%, 0,14% e 0,36%', 'ou 1,32%');
  const h = Object.fromEntries(ler('macro-historica').series.ipca12);
  eq(['2015-12', '2017-12', '2019-12', '2021-12', '2023-12', '2025-12', '2026-11'].map((d) => h[d]), s('eco6-ipca'));
  const anos = [2021, 2022, 2023, 2024, 2025].map((a) => h[a + '-12']); eq(anos, [10.06, 5.79, 4.62, 4.83, 4.26]);
  ig((anos.reduce((a, x) => a * (1 + x / 100), 1) - 1) * 100, 33.1, 1); tem('06', '10,06%, 5,79%, 4,62%, 4,83% e 4,26%', '33,1%'); tem('cards', '33,1%');
  const c = (k) => (v(k, '2026-11-01') / v(k, '2025-11-01') - 1) * 100; ig(c('CPIAUCSL'), 3.73); ig(c('CPILFESL'), 2.93); tem('06', '3,73%', '2,93%');
}
['1% ao ano', '2% ao ano', '4% ao ano'].forEach((_, i) => { const t = [1, 2, 4][i]; eq([0, 10, 20, 30, 40].map((a) => Math.round(100 * (1 + t / 100) ** a)), s('eco6-crescer', i)); });
eq([70 / 2, Math.round(70 / 4), 70 / 5], [35, 18, 14]); tem('06', '149 com 1% ao ano, 221 com 2% e 480 com 4%', 'Cerca de 14 anos'); tem('cards', '480 |');
ig((1.02 / 1.005 - 1) * 100, 1.49); ig((1.12 / 1.05 - 1) * 100, 6.67); ig(2310 / 2100 * 100, 110); ig(4000 * 1.03 * 1.05, 4326); ig((1.03 * 1.05 - 1) * 100, 8.15); ig((1.1 / 1.06 - 1) * 100, 3.8, 1); ig((1.01 * 1.02 - 1) * 100, 3.02);
tem('06', '1,49%', '6,67%', 'Deflator de 110', 'R$ 4.326', '8,15%', '3,8%', '3,02%');

/* provas e aulas */
eq([(2360 - 2000) / 30, 9 - 7, 40 / 800, 1320 / 1200 * 100 > 109.99, 5 * 3, 200 + 150 + 250], [12, 2, 0.05, true, 15, 600]);
tem('provas', '* R$ 12,00', '* 5%', '* 110'); tem('provas', '* 15%', '* 600');
eq([6 * 3, 100 * 50 / 500], [18, 10]); ig((1.02 * 1.03 - 1) * 100, 5.06);
console.log('módulo 2: contas e dados conferidos');
ig((210 / 200 - 1) * 100, 5); eq([2, 4].map((t) => Math.round(100 * (1 + t / 100) ** 20)), [149, 219]); tem('06', 'de 200 para 210', 'em 149 e a segunda em 219', '221 contra 480');
