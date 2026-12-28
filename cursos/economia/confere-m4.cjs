'use strict';
/* Refaz as contas do módulo 4 de Economia e confere os números reais nos JSON. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const DADOS = require('./dados.json');
const H = DADOS['macro-historica'], G = require('./graficos.cjs');
const ig = (a, b, d = 2) => assert.ok(Math.abs(a - b) <= 0.5 * 10 ** -d + 1e-9, a + ' != ' + b);
const texto = (n) => fs.readFileSync(path.join(__dirname, n + '.md'), 'utf8');
const tem = (n, ...ss) => ss.forEach((s) => assert.ok(texto(n).includes(s), n + ' sem: ' + s));
const br = (v, d = 2) => v.toFixed(d).replace('.', ',');
const S = (k, m) => { const x = H.series[k].find((y) => y[0] === m); assert.ok(x, k + ' sem ' + m); return x[1]; };
const serie = (g, i = 0) => G[g].s[i][1];

/* capítulo 10 */
ig(1000 - 800, 200); ig(800 / 1000, 0.8); ig(100 * 0.8, 80); ig(80 * 0.8, 64); ig(64 * 0.8, 51.2);
serie('eco10-rodadas').forEach((v, i) => ig(100 * 0.8 ** i, v));
ig(1 - 0.8, 0.2); ig(100 / 0.2, 500); ig(1 / 0.2, 5); ig(1 / (1 - 0.75), 4); ig(1 / (1 - 0.6), 2.5); ig(1 / (1 - 0.9), 10);
G['eco10-multi'].x.forEach((x, i) => ig(1 / (1 - Number(x.replace(',', '.'))), serie('eco10-multi')[i]));
ig(1 - 0.25, 0.75); ig(0.75 * 0.8, 0.6); ig(0.6 * (1 - 1 / 6), 0.5); ig(1 / (1 - 0.5), 2);
ig(1 / 0.25 * 40, 160); ig(1 / 0.4 * 40, 100); ig(160 - 100, 60); ig(200 * 0.9, 180); ig(180 * 0.9, 162); ig(200 + 180 + 162, 542); ig(200 / 0.1, 2000);
tem('10', 'R$ 500 milhões', 'O multiplicador é 5', 'o multiplicador é 4', 'é 2,5', '1 ÷ (1 − 0,5) = 2', 'Com 0,5, é 2. Com 0,8, é 5.', 'R$ 160 milhões', 'R$ 100 milhões', 'R$ 60 milhões', 'R$ 542', 'R$ 2.000', '51,2', '14% ao ano', '10%', '16%');
/* card, prova e aula do 10 */
ig(1 / 0.25 * 20, 80); ig(50 / 0.4, 125);

/* capítulo 11 */
ig(100 - 80, 20); ig(80 - 70, 10);
serie('eco11-poder', 0).forEach((v, i) => ig(1000 / 1.05 ** i, v)); serie('eco11-poder', 1).forEach((v, i) => ig(1000 / 1.1 ** i, v));
tem('11', 'R$ ' + br(1000 / 1.05 ** 5, 0), 'R$ ' + br(1000 / 1.1 ** 5, 0));
ig(200 * 5 / 500, 2); ig(220 * 5 / 500, 2.2); ig((2.2 / 2 - 1) * 100, 10); ig(220 * 5 / 550, 2); ig((550 / 500 - 1) * 100, 10);
ig(1.06 ** 5, 1.3382, 4); ig(1.12 ** 5, 1.7623, 4); ig(1500 / 1.06 ** 5, 1121, 0); ig(1500 / 1.12 ** 5, 851, 0); ig(1121 - 1000, 121); ig(1000 - 851, 149);
[0.06, 0.08, 0.1, 0.12].forEach((j, i) => { ig(1500 / (1 + j) ** 5, serie('eco11-projeto')[i]); ig(serie('eco11-projeto', 1)[i], 1000); });
ig(2000 / 1.08, 1851.85); ig(2000 - 1851.85, 148.15); ig(1.08 ** 4, 1.3605, 4); ig(1.14 ** 4, 1.689, 4); ig(800 / 1.08 ** 4, 588, 0); ig(800 / 1.14 ** 4, 474, 0);
ig(3000 / 1.2, 2500);
tem('11', 'M × V = P × Y', '200 × 5 ÷ 500 = 2', '2,2', '1,3382 = 1.121', '1,7623 = 851', 'sobram 121', 'faltam 149', 'R$ 1.851,85', 'R$ 148,15', '1,3605 = 588', '1,6890 = 474', 'R$ 20', 'R$ 10 por unidade');

/* capítulo 12: dados reais */
const DV = ['2013-12', '2015-12', '2017-12', '2019-12', '2020-12', '2021-12', '2022-12', '2024-12', '2026-10'];
DV.forEach((m, i) => ig(S('divBruta', m), serie('eco12-divida')[i]));
['2019-12', '2020-12', '2021-12', '2022-12', '2023-12', '2024-12', '2025-12', '2026-11'].forEach((m, i) => { ig(S('preCurto', m), serie('eco12-curva', 0)[i]); ig(S('preLongo', m), serie('eco12-curva', 1)[i]); });
tem('12', br(S('divBruta', '2013-12')) + '%', br(S('divBruta', '2020-12')) + '%', br(S('divBruta', '2026-10')) + '%', br(S('preCurto', '2020-12')) + '%', br(S('preLongo', '2020-12')) + '%', br(S('preCurto', '2021-12')) + '%', br(S('preLongo', '2021-12')) + '%', br(S('ipca12', '2021-12')) + '%', br(S('ipca12', '2025-12')) + '%', br(S('ipca12', '2026-11')) + '%', '13522', '13762');
assert.ok(S('divBruta', '2021-12') < S('divBruta', '2020-12') && S('divBruta', '2022-12') < S('divBruta', '2021-12'));
assert.ok(fs.readFileSync(path.join(__dirname, 'cards.md'), 'utf8').includes(br(S('ipca12', '2026-11')) + '%') && fs.readFileSync(path.join(__dirname, 'cards.md'), 'utf8').includes(br(S('divBruta', '2026-10')) + '%'));
/* capítulo 12: exemplos */
serie('eco12-phillips', 1).forEach((v, i) => ig(v - serie('eco12-phillips', 0)[i], 4));
ig(7 - 3, 4); ig(80 * 1.1, 88); ig(100 * 1.07, 107); ig(88 / 107 * 100, 82.2, 1); ig(0.8 * 107, 85.6); ig(88 - 85.6, 2.4); ig(2.4 / 107 * 100, 2.2, 1);
ig((1.005 ** 12 - 1) * 100, 6.17); ig(0.7 - 0.5, 0.2); ig(0.3 - 0.5, -0.2); ig(0.4 - 0.6, -0.2);
ig(100 / 1.06 ** 10, 55.84); ig(100 / 1.1 ** 10, 38.55);
ig(1.05 / 1.008, 1.0417, 4); ig(1.0417 * 1.005, 1.0469, 4); ig((1.05 / 1.008 * 1.005 - 1) * 100, 4.69);
ig(100 - 150, -50); ig(50 / 150, 1 / 3); ig((1.004 ** 12 - 1) * 100, 4.91); ig((260 - 200) / 200 * 100, 30);
tem('12', '80 × 1,10 = 88', '100 × 1,07 = 107', '82,2%', '85,6', '2,2% do PIB', '6,17%', '+0,20 ponto', '−0,20 ponto', 'R$ 55,84', 'R$ 38,55', '1,0417', '1,0469', '4,69%', '−50 mil', '4,91%', 'a inflação fica 4 pontos maior');
console.log('economia m4: contas e números conferidos');
