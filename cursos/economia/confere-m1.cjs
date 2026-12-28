'use strict';
/* Refaz as contas do módulo 1 (capítulos 1 a 3) e confere que o texto traz os números. */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const DADOS = require('./dados.json');
const G = require('./graficos.cjs');
const ig = (a, b, d = 2) => assert.ok(Math.abs(a - b) <= 0.5 * 10 ** -d + 1e-9, a + ' != ' + b);
const eq = assert.deepStrictEqual;
const arq = (n) => fs.readFileSync(path.join(__dirname, n), 'utf8');
const tem = (n, ...ss) => ss.forEach((s) => assert.ok(arq(n).includes(s), n + ' sem: ' + s));
const br = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const s = (g, i = 0) => G[g].s[i][1];

/* ---------- capítulo 1 ---------- */
{
  const pre = DADOS['macro-historica'].series.preCurto.find((x) => x[0] === '2026-11')[1];
  ig(pre, 13.63); ig(20000 * pre / 100, 2726);
  tem('01.md', br(pre, 2) + '% ao ano', 'R$ ' + br(20000 * pre / 100), 'R$ 20.000', 'novembro de 2026');
  const alt = 20000 * 0.01, sobra = 500 - alt; eq([alt, sobra, sobra / 40], [200, 300, 7.5]); tem('01.md', 'R$ 200', 'R$ 300', 'R$ 7,50', '40 horas'); tem('cards.md', 'R$ 7,50', br(pre, 2) + '%', 'R$ 85');
  const ben = [90, 70, 45, 20], custo = 40; let a = 0; const acum = ben.map((b) => (a += b - custo));
  eq(acum, [50, 80, 85, 65]); eq(Math.max(...acum), 85); ig(ben[2] - custo, 5); ig(ben[3] - custo, -20);
  ben.forEach((b, i) => tem('01.md', '| ' + (i + 1) + 'ª | R$ ' + b + ' | R$ ' + custo + ' | R$ ' + acum[i] + ' |'));
  tem('01.md', 'soma R$ 5', 'tira R$ 20', 'R$ 65');
  eq(s('eco1-margem'), ben); eq(s('eco1-margem', 1), ben.map(() => custo));
  const horas = [100, 90, 70, 40, 0], passo = horas.slice(1).map((h, i) => horas[i] - h); eq(passo, [10, 20, 30, 40]); eq(s('eco1-fronteira'), horas); tem('01.md', '90 horas', '70', '40 horas');
  /* vantagem comparativa: por hora */
  const A = { pao: 6, bolo: 3 }, B = { pao: 2, bolo: 2 };
  eq([A.pao / A.bolo, B.pao / B.bolo, A.bolo / A.pao, B.bolo / B.pao], [2, 1, 0.5, 1]);
  const sa = [4 * A.pao, 4 * A.bolo], sb = [4 * B.pao, 4 * B.bolo]; eq([sa, sb], [[24, 12], [8, 8]]); eq([sa[0] + sb[0], sa[1] + sb[1]], [32, 20]);
  const ea = [6 * A.pao, 2 * A.bolo], eb = [0, 8 * B.bolo]; eq([ea, eb], [[36, 6], [0, 16]]); eq([ea[0] + eb[0], ea[1] + eb[1]], [36, 22]);
  const fa = [ea[0] - 9, ea[1] + 6], fb = [eb[0] + 9, eb[1] - 6]; eq([fa, fb], [[27, 12], [9, 10]]); ig(9 / 6, 1.5); assert.ok(fa[0] > sa[0] && fa[1] >= sa[1] && fb[0] > sb[0] && fb[1] > sb[1]);
  tem('01.md', '32 pães e 20 bolos', '36 pães e 22 bolos', '10 bolos e 9 pães', '12 bolos e 27 pães', '1,5 pão');
  /* exemplos e exercícios */
  eq(Math.max(180, 100), 180); eq(5000 - 3000 - 1000, 1000); tem('01.md', 'R$ 180', 'R$ 2.000', 'R$ 1.000 a mais'); ig(10000 * 0.01, 100); tem('01.md', '! R$ 100, antes de imposto');
  eq([60, 35].filter((b) => b > 50).length + 2, 3);
}

/* ---------- capítulo 2 ---------- */
const Qd = (p) => 300 - 10 * p, Qo = (p) => 15 * p - 75, Qn = (p) => 350 - 10 * p, P = [11, 13, 15, 17, 19];
{
  ig(375 / 25, 15); eq([Qd(15), Qo(15)], [150, 150]);
  eq(s('eco2-equilibrio'), P.map(Qd)); eq(s('eco2-equilibrio', 1), P.map(Qo));
  P.forEach((p) => { const d = Qd(p), o = Qo(p); tem('02.md', '| R$ ' + p + ' | ' + d + ' | ' + o + ' | ' + (d === o ? 'equilíbrio' : d > o ? 'falta ' + (d - o) : 'sobra ' + (o - d)) + ' |'); });
  tem('02.md', 'Qd = 300 − 10 × P', 'Qo = 15 × P − 75', '375 = 25 × P', 'querem 170 e oferecem 120', 'Falta de 50');
  ig(425 / 25, 17); eq([Qn(17), Qo(17)], [180, 180]); eq(s('eco2-deslocamento'), P.map(Qd)); eq(s('eco2-deslocamento', 1), P.map(Qn)); eq(s('eco2-deslocamento', 2), P.map(Qo));
  tem('02.md', 'Qd = 350 − 10 × P', '425 = 25 × P', 'P = 17', 'de 150 para 180');
  const rec = [10 * 100, 11 * 80, 11 * 97]; eq(rec, [1000, 880, 1067]); eq(s('eco2-receita'), rec); ig(20 / 10, 2); ig(3 / 10, 0.3);
  tem('02.md', 'Elasticidade: 20 ÷ 10 = 2', 'Elasticidade: 3 ÷ 10 = 0,3', 'R$ 880', 'R$ 1.067', 'R$ 1.000');
  ig(100 / 5, 20); eq([100 - 2 * 20, 3 * 20], [60, 60]); tem('02.md', 'P = 20', 'quantidade 60');
  ig((60 - 50) / 50, 0.2); ig((1000 - 900) / 1000, 0.1); ig(0.1 / 0.2, 0.5); eq([50 * 1000, 60 * 900], [50000, 54000]); tem('02.md', 'R$ 50.000 para R$ 54.000', '10 ÷ 20 = 0,5');
  ig(15 / 5, 3); assert.ok(1.05 * 0.85 < 1); tem('02.md', 'Elasticidade 3');
  tem('cards.md', 'R$ 15', '150 vendas', '375 = 25 × P'); ig(200 / 10, 20); ig(5 * 20, 100);
}

/* ---------- capítulo 3 ---------- */
{
  eq([Qd(12), Qo(12), Qd(12) - Qo(12), 150 - Qo(12)], [180, 105, 75, 45]); eq([Qd(18), Qo(18), Qo(18) - Qd(18)], [120, 195, 75]);
  eq(s('eco3-teto-piso'), [12, 15, 18].map(Qd)); eq(s('eco3-teto-piso', 1), [12, 15, 18].map(Qo));
  tem('03.md', '300 − 10 × 12 = 180', '15 × 12 − 75 = 105', '180 − 105 = 75', '45 marmitas a menos', '300 − 10 × 18 = 120', '15 × 18 − 75 = 195', '195 − 120 = 75', 'querem vender 195 e comprar 120');
  eq([950, 1080 - 950, 1000 - 950, 1080 - 1000], [950, 130, 50, 80]); tem('03.md', '950', '1.080', 'Sobram 130', '50 perderam', '80 passaram');
  const imp = (t) => { const p = (375 + 15 * t) / 25, q = Qd(p); assert.ok(Math.abs(Qo(p - t) - q) < 1e-9); return { p, q, arr: t * q, pm: t * (150 - q) / 2 }; };
  const v = [5, 10, 15, 20].map(imp);
  eq(v.map((x) => x.q), [120, 90, 60, 30]); eq(s('eco3-imposto'), v.map((x) => x.arr)); eq(s('eco3-imposto', 1), v.map((x) => x.pm));
  eq([v[0].p, v[0].p - 5, v[0].p - 15, 15 - (v[0].p - 5)], [18, 13, 3, 2]); ig(3 / 5, 0.6); ig(v[1].pm / v[0].pm, 4);
  tem('03.md', '450 = 25 × P', 'P = 18', '18 − 5 = 13', '60% do imposto', '5 × 120 = R$ 600', '5 × 30 ÷ 2 = R$ 75', 'R$ 900', 'R$ 300', 'R$ 675', 'R$ 1.200'); tem('cards.md', '60%', '4 vezes', '900');
  ig(375 + 15 * 5, 450);
  ig(3 * 20, 60); eq([100 - 2 * 15, 3 * 15, 70 - 45], [70, 45, 25]); tem('03.md', 'Faltam 25 unidades', 'só 45, contra 60');
  eq([4 * 400, 500 - 400, 4 * 100 / 2], [1600, 100, 200]); tem('03.md', 'R$ 1.600', 'R$ 200'); eq(6 * 40 / 2, 120); tem('03.md', '6 × 40 ÷ 2 = 120');
  tem('03.md', '900 mercadorias e 130 serviços', 'Em 301', '28 de fevereiro de 1986', '65 funcionários', 'seis meses');
}

/* ---------- provas, final e aulas ---------- */
eq(Math.max(200, 150), 200); ig(20 / 10, 2); ig(8 * (300 - 250) / 2, 200); tem('provas.md', '* R$ 200');
ig(10 * 60 / 2, 300); assert.ok(60 > 50 && 35 < 50); tem('aulas.json', 'R$ 7,50', 'R$ 880', 'de 15 para 18', 'R$ 300');
console.log('m1 ok');
