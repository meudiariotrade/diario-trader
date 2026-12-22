'use strict';
/* Recalcula as contas dos textos, tabelas, exercícios, provas e casos reais do curso de risco. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = require('./sim.cjs'), G = require('./graficos.cjs');
const eq = (a, b, d = 2) => assert.ok(Math.abs(a - b) < 0.5 * 10 ** -d + 1e-9, a + ' != ' + b);
const texto = fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).sort().map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
const tem = (cap, s) => assert.ok(texto[cap - 1].includes(s), 'cap ' + cap + ' sem: ' + s);
const pct = (v, c = 1) => (v * 100).toFixed(c).replace('.', ',') + '%';
const dia = (t, d) => S.pregoes(t).find((x) => x[0] === d);
const win = (pts, n = 1) => pts * 0.2 * n, qtd = (orc, unidade) => Math.floor(orc / unidade + 1e-9);

/* 1. stop */
eq(131230 - 30, 131200); eq(win(250, 4), 200); eq(9 * 10 * 2, 180); eq(win(1000, 4) / 200, 4);
eq(131450 - 131200, 250); eq(131040 - 30, 131010); eq(130560 - 30, 130530); eq(win(270, 3), 162);
assert.deepEqual([200, 400, 600, 1000, 2000].map((p) => win(p, 5)), G['custo-tirar'].s[0][1]);
assert.equal(dia('VALE3', '20260901')[3], 77.35); assert.equal(dia('VALE3', '20260910')[3], 77.18); assert.equal(dia('VALE3', '20260910')[4], 78.23);
assert.deepEqual(dia('VALE3', '20260914').slice(1, 2), [76.5]); assert.equal(dia('VALE3', '20260914')[4], 75.48);
assert.equal(Math.min(...S.pregoes('VALE3').filter((x) => x[0] >= '20260901' && x[0] <= '20261030').map((x) => x[3])), 59.42);
eq(80 - 59.42, 20.58); eq(80 - 77.25, 2.75); eq((80 - 59.42) / 2.75, 7.5, 1);

/* 2. tamanho */
assert.equal(qtd(200, win(300)), 3); assert.deepEqual([100, 150, 200, 300, 400, 600].map((p) => qtd(200, win(p))), G['contratos-stop'].s[0][1]);
assert.deepEqual([100, 150, 200, 300, 400, 600].map((p) => win(p, qtd(200, win(p)))), G['mao-fixa'].s[1][1]);
assert.equal(qtd(200, win(200) + 1.5), 4); assert.equal(qtd(100, win(150) + 1.5), 3); eq(3 * 31.5, 94.5); assert.equal(qtd(100, 8 * 10 + 6), 1);
assert.equal(qtd(250, 0.8), 312); eq(312 * 18.5, 5772, 0); assert.equal(qtd(200, 1.6), 125); assert.equal(qtd(3000, 155), 19); eq(win(200, 19), 760);
assert.equal(qtd(120, win(180)), 3); assert.equal(qtd(120, 37.5), 3); eq(win(250, 6), 300); assert.equal(qtd(60, win(350)), 0);

/* 3. retorno */
eq(1 / 3, 0.333, 3); eq(1.1 / 2, 0.55); eq(1.1 / 3, 0.367, 3); eq(1.075 / 2, 0.5375, 4); eq(140 / 175, 0.8); eq(1 / 1.8, 0.556, 3);
assert.deepEqual(G['custo-stop'].s[0][1], [15, 7.5, 5, 3.8, 2.5, 1.5]); eq(win(200, 4), 160); eq(win(600, 4), 480); eq(win(200, 2) + win(600, 2), 320);
eq(1 / 2.5, 0.4); eq(1.05 / 2.5, 0.42); eq(win(150, 6), 180); eq(win(375, 6), 450);

/* 4. expectativa */
const ex = (a, g, p, c = 0) => a * g - (1 - a) * p - c;
eq(ex(0.4, 200, 100), 20); eq(ex(0.8, 40, 200), -8); eq(ex(0.5, 130, 100), 15); eq(ex(0.3, 350, 100), 35); eq(ex(0.6, 50, 100), -10);
eq(ex(0.45, 150, 100, 8), 4.5); eq(0.45 * 150 - 0.45 * 100 - 0.1 * 400 - 8, -25.5); eq(ex(0.5, 120, 100, 12), -2); eq((2 - 1 - 1 + 3 - 1) / 5, 0.4);
assert.deepEqual(G['tres-caminhos'].s.map((s) => s[1].at(-1)), [-400, 2000, 4400]);
eq(400 + 300 + 250, 950); assert.deepEqual(G['um-ganho'].s[0][1], [500, 500 - 400, 500 - 700, 500 - 950]);

/* 5. sequências: probabilidade exata e simulação com semente */
const tab = { 5: ['97,6%', '81,0%', '45,9%'], 6: ['87,3%', '54,6%', '21,2%'], 8: ['49,0%', '17,0%', '3,6%'], 10: ['20,5%', '4,4%', '0,6%'] };
for (const [k, v] of Object.entries(tab)) { assert.deepEqual([0.4, 0.5, 0.6].map((a) => pct(S.chanceSequencia(100, +k, a))), v); tem(5, '| ' + k + ' perdas seguidas | ' + v.join(' | ') + ' |'); }
eq(S.chanceSequencia(300, 8, 0.4), 0.878, 3); eq(S.chanceSequencia(100, 4, 0.5), 0.973, 3); eq(S.chanceSequencia(100, 5, 0.4), 0.976, 3);
assert.equal(pct(S.chanceSequencia(100, 4, 0.4)), '99,9%');
eq(0.6 ** 3, 0.216, 3); eq(0.6 ** 5, 0.078, 3); eq(0.4 ** 3, 0.064, 3); eq(0.5 ** 4, 0.0625, 4);
for (const [r, a, b, c] of [[0.01, 4.9, 7.7, 9.6], [0.02, 9.6, 14.9, 18.3], [0.05, 22.6, 33.7, 40.1], [0.1, 41, 57, 65.1]]) [5, 8, 10].forEach((k, i) => eq((1 - (1 - r) ** k) * 100, [a, b, c][i], 1));
const q = G['queda-risco'].s; assert.deepEqual(q[0][1].slice(0, 3), [0.3, 18.6, 98.6]); assert.ok(q[0][1][3] > 99.9); assert.deepEqual(q[1][1], [0, 0.4, 49.5, 99.3]);
assert.deepEqual([0.01, 0.02, 0.05].map((r) => Math.round(S.chanceQueda({ risco: r, acerto: 0.33 }) * 1000) / 10), [16.1, 74.6, 100]);
const cu = S.curvas({ riscos: [0.01, 0.05, 0.2], semente: 2 }); assert.equal(cu.fila.filter(Boolean).length, 39);
assert.deepEqual(cu.series.map((s) => Math.round(s.at(-1))), [11726, 18008, 6130]); assert.equal(Math.round(Math.max(...cu.series[2])), 44253); assert.equal(Math.round(Math.min(...cu.series[2])), 1410);
eq(0.4 - 0.6 / 2, 0.1); eq(8000 * 0.98 ** 5, 7231, 0); eq(12 / 8, 1.5);

/* 6. drawdown */
assert.deepEqual(G.recuperacao.s[0][1], [5.3, 11.1, 25, 42.9, 66.7, 100]); eq((12000 - 10500) / 12000, 0.125, 3);
eq((11800 - 10620) / 11800, 0.1, 3); eq(0.25 / 0.75, 0.333, 3); eq((6000 - 5100) / 6000, 0.15);
assert.equal(qtd(250 - 180, win(150)), 2); assert.equal(qtd(250 - 184, win(200)), 1); eq(500 - (250 - 80 + 250), 80); assert.equal(qtd(200 - 130, 30), 2);
const rm = G['reduz-mao'].s; assert.deepEqual(rm.map((s) => [Math.min(...s[1]), s[1].at(-1)]), [[8600, 11500], [9100, 10850]]); assert.equal(rm[0][1].length, 61);

/* 7. carteira, gaps e correlação */
eq(win(200, 3), 120); eq(win(200, 3) + win(600, 3), 480);
const c = (a, b) => S.correlacao(a, b).toFixed(2);
assert.deepEqual([c('ITUB4', 'BOVA11'), c('VALE3', 'BOVA11'), c('PETR4', 'BOVA11'), c('VALE3', 'GGBR4'), c('PETR4', 'VALE3'), c('PETR4', 'WEGE3')], ['0.80', '0.41', '0.40', '0.42', '0.08', '0.03']);
for (const t of ['BOVA11', 'ITUB4', 'WEGE3', 'GGBR4', 'VALE3', 'PETR4']) { const g = S.gaps(t); assert.equal(g.n, { ITUB4: 739, GGBR4: 740 }[t] || 741); assert.ok(t === 'GGBR4' ? pct(-g.pior.g) === '3,4%' : -g.pior.g > 0.05); tem(7, '| ' + t + ' | ' + pct(g.med, 2) + ' | ' + pct(g.p99, 2) + ' | ' + g.mais2 + ' |'); }
assert.equal(pct(dia('GGBR4', '20240418')[1] / S.pregoes('GGBR4')[S.pregoes('GGBR4').indexOf(dia('GGBR4', '20240418')) - 1][4] - 1), '-15,9%');
assert.equal(dia('BOVA11', '20261002')[4], 190); assert.equal(dia('BOVA11', '20261005')[1], 203.61); assert.equal(dia('BOVA11', '20261023')[4], 201.69);
assert.equal(dia('BOVA11', '20261026')[1], 169); assert.equal(dia('BOVA11', '20261026')[2], 176.6); assert.ok(dia('BOVA11', '20261022')[3] === 199.89);
eq(203.61 / 190 - 1, 0.072, 3); eq(169 / 201.69 - 1, -0.162, 3); eq(201.69 - 199.89, 1.8); eq(201.69 - 169, 32.69); assert.equal(Math.round(32.69 / 1.8), 18);
eq(1200 / 0.15, 8000, 0); eq(600 - 470, 130); eq(5 / 1.5, 3.3, 1); eq(500 / 0.1, 5000, 0); eq(30000 * 0.08, 2400, 0);
eq(4000 + 6000 + 3000, 13000); eq(200 + 150 + 180, 530); eq(400 + 600 + 300, 1300);

/* 8. FOMO */
eq(win(130150 - 130000, 3), 90); eq(win(130850 - 130000, 3), 510); eq(win(130950 - 130150, 3), 480); eq(win(130950 - 130850, 3), 60);
eq(480 / 90, 5.3, 1); eq(60 / 510, 0.12); eq(1 / (1 + 60 / 510), 0.89); assert.equal(Math.floor((130950 + 2 * 130000) / 3), 130316);
eq(300 / 500, 0.6); eq((131600 + 1.5 * 130800) / 2.5, 131120, 0); assert.equal(qtd(180, 40), 4); assert.equal(qtd(180, 100), 1); eq((130700 + 2 * 129800) / 3, 130100, 0); assert.equal(qtd(100, win(500)), 1);

/* 9. tirar o stop: simulação com semente */
const s = S.tiraStop(), v = (o) => ['2', '0', '-1', '-6'].map((k) => pct(o.q[k]));
assert.deepEqual(v(s.com), ['33,2%', '0,0%', '66,8%', '0,0%']); assert.deepEqual(v(s.sem), ['33,5%', '55,5%', '0,0%', '11,0%']);
assert.ok(Math.abs(s.com.media) < 0.02 && Math.abs(s.sem.media) < 0.02);
const m = S.meses(), lin = (o) => ['positivo', 'perde1000', 'perde2000', 'queda2000'].map((k) => pct(o[k]));
assert.deepEqual(lin(m.com), ['43,5%', '17,2%', '3,4%', '10,5%']); assert.deepEqual(lin(m.sem), ['48,5%', '30,0%', '14,9%', '43,7%']); assert.equal(m.com.pior, -3600); assert.equal(m.sem.pior, -8200);
const f = S.fila({ semente: 45 }); assert.equal(f.sem[60] - f.com[60], 1400); assert.equal(f.com[120] - f.sem[120], 1900);
assert.equal(dia('VALE3', '20250113')[3], 50.87); assert.equal(dia('VALE3', '20250409')[3], 48.77); assert.ok(dia('VALE3', '20250411')[2] > 54);
assert.deepEqual([3, 6, 12, 24].map((n) => win(200, n)), G['dobrar-mao'].s[0][1]); eq(120 + 240 + 480 + 960 + 1920, 3720);
eq((720 - 120) / 240, 2.5, 1); eq(win(150, 4) * 7, 840); eq(win(200, 32), 1280); eq(80 + 160 + 320 + 640 + 1280, 2480); eq(0.335 * 2 - 0.11 * 6, 0.01);

/* 10 a 12 */
eq(0.8 * 4000, 3200, 0); eq(0.8 * 280, 224, 0); eq(19 / 4, 4.75); eq(0.5 * 500, 250);
assert.deepEqual(G['por-entrada'].s[0][1], [620, 260, 40, -780]);
const d = G['com-desvio'].s; assert.equal(d[0][1].at(-1), 630); assert.equal(d[1][1].at(-1), -810);
const passos = (x) => x.slice(1).map((y, i) => y - x[i]), dif = passos(d[0][1]).filter((y, i) => y !== passos(d[1][1])[i]); assert.equal(dif.length, 3);
eq((900 - 150) / 5, 150); eq(9 / 4, 2.25); eq(600 / 3, 200);
for (const [p, n, r] of [[100, 4, 86], [150, 3, 94.5], [200, 2, 83], [300, 1, 61.5]]) { assert.equal(qtd(100, win(p) + 1.5), n); eq(n * (win(p) + 1.5), r); }
eq(win(200, 6) + 6 * 1.5, 249); eq(6000 * 0.12 / 10, 72); eq(2.5 * 72, 180); assert.equal(qtd(72, 37.5), 1); eq(250 - (94.5 - 40), 195.5); assert.equal(qtd(150, 51.5), 2);
eq(250 - 83, 167, 0); eq(win(150 * 1.5, 3) - 4.5, 130.5, 1); eq(130.5 - 83, 47.5, 1); eq(win(450) + 1.5, 91.5); eq(250 - 90 - 150, 10);

/* provas: 4 alternativas, uma certa, explicação, posição variada */
const provas = fs.readFileSync(path.join(__dirname, 'provas.md'), 'utf8').split(/^## /m).slice(1); assert.equal(provas.length, 5);
const posicoes = [0, 0, 0, 0]; let longa = 0, total = 0;
provas.forEach((p, i) => { const qs = p.split(/^\? /m).slice(1); assert.equal(qs.length, i === 4 ? 12 : 6); for (const x of qs) { const o = x.split('\n').filter((l) => /^[*-] /.test(l)); assert.equal(o.length, 4); assert.equal(o.filter((l) => l[0] === '*').length, 1); assert.ok(/^! /m.test(x)); const k = o.findIndex((l) => l[0] === '*'); posicoes[k]++; total++; if (o.every((l, j) => j === k || l.length < o[k].length)) longa++; } });
assert.ok(posicoes.every((n) => n >= 6), 'posições ' + posicoes); assert.ok(longa / total < 0.4, 'certa mais longa demais ' + longa);
eq(qtd(80, win(200)), 2); eq(0.7 * 50 - 0.3 * 150, -10); eq(10000 * 0.12, 1200, 0);

/* contas acrescentadas na revisão v1690 */
eq(win(80, 4), 64); eq(win(200, 4), 160); eq(240 / 2, 120);
assert.equal(qtd(200, 1.1), 181); assert.equal(qtd(200, 0.4), 500); assert.equal(qtd(120, 0.8), 150);
assert.deepEqual(G['relacao-viva'].s.map((x) => x[1]), [[3, 1.29, 0.6, 0.23, 0.07], [3, 2.25, 1.5, 0.75, 0.25]]); eq(150 / 200, 0.75); eq((130450 - 130300) / (130300 - 129850), 0.33); eq(450 / 150, 3);
eq(ex(0.62, 43, 78), -2.98); eq(78 / 121, 0.645, 3); eq(ex(0.6, 1, 1), 0.2); eq(ex(0.2, 5, 1), 0.2);
assert.equal(pct(S.chanceNegativo(100, 0.6, 1)), '1,7%'); assert.equal(pct(S.chanceNegativo(100, 0.2, 5)), '19,2%');
assert.deepEqual(G.bloco.s.map((x) => x[1]), [[6.5, 0.4], [G.bloco.s[1][1][0], 22.3]]); eq(G.bloco.s[1][1][0], 62.9, 0); tem(5, '6,5% para 62,9%');
eq(500 / 100, 5); eq(300 / 50, 6); eq(700 / 25, 28); eq(5 + 6 + 28, 39); eq(1500 / 100, 15); eq(500 / 100 + 500 / 50, 15);
assert.deepEqual(G['aumento-ganho'].s.map((x) => x[1]), [[80, 240, 480], [0, 240, 600], [-80, 240, 720]]); eq((4 * 130000 + 2 * 130450) / 6, 130150, 0); eq(1 - 5 / 6, 0.167, 3); eq(1 - 4 / 5, 0.2);
assert.deepEqual(G['gap-eleicao'].x.map((t, i) => t + G['gap-eleicao'].s[0][1][i]), ['PETR4-12.7', 'VALE39.8', 'ITUB4-13', 'GGBR413.9', 'WEGE3-2.9', 'BOVA11-16.2']);
eq((130950 + 2 * 130000) / 3, 130316.7, 1); eq(130850 - 130670, 180); eq((131300 - 130850) / 180, 2.5); eq((130950 - 130850) / 180, 0.56); eq((130900 - 130600) / (130600 - 130480), 2.5);
assert.equal(Math.round(100 * s.sem.q[0] / (s.sem.q[0] + s.sem.q['-6'])), 83); eq(960 - 840, 120); eq(800 - 700, 100);
eq(10000 * 0.5 ** 5, 312.5, 0); eq(4000 * 0.5 ** 3, 500, 0); eq(54 / 60, 0.9); eq(46 / 50, 0.92); eq(win(50, 3), 30); eq(win(120, 4), 96);
console.log('confere: ok');
