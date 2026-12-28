'use strict';
/* Módulo 3: refaz as contas do texto, dos gráficos e dos cards. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const DADOS = require('./dados.json');
const G = require('./graficos.cjs'), J = (n) => DADOS[n];
const ig = (a, b, d = 2) => assert.ok(Math.abs(a - b) <= 0.5 * 10 ** -d + 1e-9, a + ' != ' + b);
const texto = (n) => fs.readFileSync(path.join(__dirname, n), 'utf8');
const tem = (n, ...ss) => ss.forEach((s) => assert.ok(texto(n).includes(s), n + ' sem: ' + s));
const br = (v, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const serie = (g, j = 0) => G[g].s[j][1];
const vp = (f, i, n) => f / (1 + i) ** n;

/* ---------- capítulo 7 ---------- */
{
  const rod = [0, 1, 2, 3, 4, 5].map((i) => 1000 * 0.9 ** i);
  rod.forEach((v, i) => ig(v, serie('eco7-multiplicador')[i]));
  ig(1000 / 0.1, 10000); ig(1000 / 0.2, 5000); ig(1 / 0.1, 10); ig(1000 * 0.1, 100); ig(900 * 0.1, 90);
  tem('07.md', 'guarda 100 e empresta 900', 'guarda 90 e empresta 810', '729, 656,10 e 590,49', 'R$ 10.000', 'multiplicador é 10', 'é 5', 'R$ 5.000');
  ig(200 * 5, 1000); ig(1000 / 500, 2); ig(220 * 5, 1100); ig(1100 / 510, 2.16); ig((1100 / 510 / 2 - 1) * 100, 7.8, 1); ig(200 * 1.1, 220); ig(500 * 1.02, 510);
  tem('07.md', 'cerca de 2,16', 'perto de 7,8%', 'uns 8%');
  /* M2 e CPI dos EUA */
  const E = J('macro-eua-90').series, meses = [[2019, 12], [2020, 12], [2021, 12], [2022, 12], [2023, 12], [2024, 12], [2025, 12], [2026, 11]];
  ['M2SL', 'CPIAUCSL'].forEach((k, j) => {
    const v = (a, m) => E[k].s[(a - 1988) * 12 + m - 1 - +E[k].i];
    meses.forEach(([a, m], i) => ig(v(a, m) / v(2019, 12) * 100, serie('eco7-m2', j)[i], 1));
  });
  tem('07.md', br(serie('eco7-m2', 0).at(-1), 1), br(serie('eco7-m2', 1).at(-1), 1));
  ig(1000 / 1.1, 909.09); ig((1 - 1 / 1.1) * 100, 9.1, 1); tem('07.md', 'R$ 909,09', '9,1%');
  ig(1.4 ** 12, 56.7, 1); ig(100 / 1.4, 71.43); tem('07.md', 'por 56,7', 'R$ 71,43'); tem('cards.md', '56,7');
  serie('eco7-urv').forEach((v, i) => ig(v, 2 * 750 * 1.4 ** i)); ig(2 * 1050, 2100); tem('07.md', 'CR$ 750, são CR$ 1.500', 'CR$ 1.050', 'CR$ 2.100');
  ig(2750 / 647, 4.25); ig(((2750 / 647) ** 0.25 - 1) * 100, 43.6, 1); tem('07.md', 'CR$ 647', 'CR$ 2.750', 'por 4,25', '43,6%'); tem('cards.md', '2.750');
  ig(2000 / 0.25, 8000); ig(8000 - 2000, 6000); ig((1.12 / 1.03 - 1) * 100, 8.7, 1); ig(1.12 / 1.03, 1.0874, 4);
  ig(1.02 ** 12, 1.2682, 4); ig(500 / 1.02 ** 12, 394.25);
  tem('07.md', 'R$ 8.000', 'R$ 6.000', '1,0874', '8,7%', '1,2682', '26,82%', '394,25');
}
/* ---------- capítulo 8 ---------- */
{
  ig(1000 * 1.1 ** 3, 1331); tem('08.md', '1.100, depois 1.210, depois 1.331');
  [0.05, 0.1, 0.15].forEach((i, k) => { ig(vp(1000, i, 10), serie('eco8-vp')[k]); tem('08.md', br(serie('eco8-vp')[k])); });
  tem('cards.md', br(vp(1000, 0.1, 10)));
  ig((1.12 / 1.05 - 1) * 100, 6.67); tem('08.md', '6,67%'); tem('cards.md', '6,67%');
  /* CDI no fim do ano (decisões) e IPCA de dezembro */
  const cdi = J('rf-series').cdi, ipca = Object.fromEntries(J('macro-historica').series.ipca12);
  G['eco8-real'].x.forEach((a, i) => {
    const c = cdi.filter((x) => x[0] < Date.UTC(+a + 1, 0, 1) / 1000).at(-1)[1];
    ig(c, serie('eco8-real', 0)[i]); ig(ipca[a + '-12'], serie('eco8-real', 1)[i]);
  });
  const real = (a) => { const i = G['eco8-real'].x.indexOf(a); return ((1 + serie('eco8-real', 0)[i] / 100) / (1 + serie('eco8-real', 1)[i] / 100) - 1) * 100; };
  ig(real('2020'), -2.5, 1); ig(real('2025'), 10.2, 1); tem('08.md', '1,90%', '4,52%', '−2,5%', '14,90%', '4,26%', '10,2%');
  /* curva dos EUA */
  const C = J('curva-eua'), d = C.dias.find((x) => x[0] === '2026-12-22'), nomes = C.prazos.map((p) => p[1]);
  ['3 meses', '1 ano', '2 anos', '5 anos', '10 anos', '30 anos'].forEach((n, i) => ig(d[1 + nomes.indexOf(n)], serie('eco8-curva')[i]));
  tem('08.md', '4,45%', '5,02%', '5,41%', '22/12/2026');
  ig((1.11 ** 2 / 1.1 - 1) * 100, 12.0, 1); tem('08.md', '12,0%');
  ig(vp(1000, 0.1, 5), 620.92); ig(vp(1000, 0.12, 5), 567.43); ig((vp(1000, 0.12, 5) / vp(1000, 0.1, 5) - 1) * 100, -8.6, 1);
  ig(vp(1000, 0.1, 1), 909.09); ig(vp(1000, 0.12, 1), 892.86); ig((vp(1000, 0.12, 1) / vp(1000, 0.1, 1) - 1) * 100, -1.8, 1);
  tem('08.md', 'R$ 620,92', 'R$ 567,43', '8,6%', 'R$ 909,09', 'R$ 892,86', '1,8%'); tem('cards.md', '8,6%');
  ig(10 / 0.1, 100); ig(10 / 0.12, 83.33); ig(10 / 0.08, 125); ig(10 / 0.1, 100); ig((100 / 125 - 1) * 100, -20); tem('08.md', 'R$ 83,33', 'R$ 125', 'queda de 20%');
  ig(1.08 ** 3, 1.2597, 4); ig(vp(5000, 0.08, 3), 3969.16); tem('08.md', '1,2597', '3.969,16');
  ig((1.09 / 1.06 - 1) * 100, 2.83); ig(1.09 / 1.06, 1.0283, 4); tem('08.md', '2,83%');
  ig(6 / 0.08, 75); ig(6 / 0.12, 50); ig((50 / 75 - 1) * 100, -33.3, 1); tem('08.md', '−33,3%'); tem('cards.md', '33,3%');
}
/* ---------- capítulo 9 ---------- */
{
  const p0 = 100, p1 = p0 * 1.2, c0 = 1000, c1 = 900, q0 = 400, q1 = 500;
  const cons = (p1 - p0) * (c0 + c1) / 2, prod = (p1 - p0) * (q0 + q1) / 2, gov = (p1 - p0) * (c1 - q1);
  ig(c0 - q0, 600); ig(c1 - q1, 400); ig(cons, 19000); ig(prod, 9000); ig(gov, 8000); ig(cons - prod - gov, 2000);
  tem('09.md', 'R$ 19.000', 'R$ 9.000', 'R$ 8.000', 'R$ 2.000');
  const E = J('macro-eua-90').series, ano = (k, a) => { let s = 0; for (let m = 0; m < 12; m++) { const v = E[k].s[(a - 1988) * 12 + m - +E[k].i]; assert.ok(Number.isFinite(v), k + a); s += v; } return s / 1000; };
  const bens = -ano('BOPGTB', 2025), serv = ano('BOPSTB', 2025), tot = -ano('BOPGSTB', 2025);
  [bens, serv, tot].forEach((v, i) => ig(v, serie('eco9-eua')[i], 1));
  tem('09.md', br(bens, 1), br(serv, 1), br(tot, 1)); tem('cards.md', '932 bi');
  G['eco9-china'].x.forEach((a, i) => ig(ano('IMPCH', +a), serie('eco9-china')[i], 1));
  ig(ano('IMPCH', 2017), 505, 0); ig(ano('IMPCH', 2025), 309, 0); ig(-ano('BOPGSTB', 2017), 497.8, 1);
  tem('09.md', 'US$ 505 bilhões', 'US$ 309 bilhões', 'US$ 497,8 bilhões');
  ig(50 - 40 - 30 + 5, -15); tem('09.md', 'em −15');
  ig((1 - 5 / 5.5) * 100, 9.1, 1); ig(1 / 5.5, 0.182, 3); tem('09.md', '9,1%', 'US$ 0,182');
  ig(5 * 100, 500); ig(500 / 400, 1.25); ig(400 * 1.1, 440); ig(5 * 103, 515); ig(515 / 440, 1.17); ig((1 - 515 / 440 / 1.25) * 100, 6.4, 1); ig(5 * 1.1 / 1.03, 5.34);
  tem('09.md', 'R$ 440', 'R$ 515', '1,17', '6,4%', 'R$ 5,34'); tem('cards.md', '1,25');
  const fim = [5, 5 * 1.12 / 1.04, 5.6, 6], usd = fim.map((e) => 5000 * 1.12 / e);
  usd.forEach((u, i) => ig((u / 1000 - 1) * 100, serie('eco9-carry')[i], 1));
  ig(usd[0], 1120); ig(usd[1], 1040, 0); ig(usd[3], 933.33); ig(fim[1], 5.38);
  tem('09.md', 'US$ 1.120', 'US$ 1.040', 'US$ 933,33', '6,7%', '5,38'); tem('cards.md', '5,38', '933,33');
  ig(10 * 5 - 40, 10); ig(10 * 5.5 - 40, 15); ig((15 / 10 - 1) * 100, 50); tem('09.md', 'resultado 50% acima');
  ig((5 / 4 - 1) * 100, 25); ig((0.2 / 0.25 - 1) * 100, -20); tem('09.md', 'subiu 25% e o real caiu 20%');
  ig(5 * 1.06 / 1.02, 5.2); ig((1 - 5 / (5 * 1.06 / 1.02)) * 100, 3.8, 1); tem('09.md', '5,20', 'cerca de 4%');
}
/* acréscimos: regra dos 72 e tarifa de 50% */
{
  ig(72 / 8, 9); ig(72 / 12, 6); ig(1.08 ** 9, 2, 1); ig(1.12 ** 6, 2, 1); tem('08.md', 'cerca de 9 anos', 'em cerca de 6');
  const cons = 50 * (1000 + 750) / 2, prod = 50 * (400 + 650) / 2, gov = 50 * (750 - 650);
  ig(750 - 650, 100); ig(gov, 5000); ig(cons, 43750); ig(prod, 26250); ig(cons - prod - gov, 12500); ig(12500 / 2000, 6.25); ig(50 / 20, 2.5); assert.ok(gov < 8000);
  tem('09.md', '43.750', '26.250', '12.500', '2,5 vezes', '6,25 vezes');
}
/* ---------- provas, final e aulas ---------- */
ig(1000 / 0.2, 5000); ig((1.09 / 1.03 - 1) * 100, 6, 0); ig((1.15 / 1.08 - 1) * 100, 6.48); ig((1 - 5 / 6) * 100, 16.7, 1);
ig(8 / 0.1, 80); ig(8 / 0.16, 50);
console.log('módulo 3: contas conferidas');
