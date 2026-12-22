'use strict';
/* Recalcula as contas do curso Fundamentalista e Valuation: node cursos/fundamentos/confere.cjs */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '../..'), ler = (f) => JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos', f), 'utf8'));
const G = require('./graficos.cjs'), BASE = require('../dados-base.json'), CVM = BASE['cvm-historico.json'], F = BASE['fichas-completas-br.json'].empresas, X = BASE['fichas-extras-br.json'].empresas, B3 = ler('curso-casos-b3.json').ativos, TES = BASE['ntnb-tesouro.json'];
let n = 0;
const ok = (v, esperado, casas = 1, msg = '') => { n++; const tol = 0.5 * 10 ** -casas + 1e-9; assert(Math.abs(v - esperado) <= tol, `${msg} calculado ${v}, texto ${esperado}`); };
const A = (t) => CVM.empresas[CVM.tickers[t]].a, anos = ['2021', '2022', '2023', '2024', '2025'], dez = ['2016', '2017', '2018', '2019', '2020', ...anos];
const bi = (v) => v / 1e9, soma = (v) => v.reduce((a, b) => a + b, 0), fech = (t, d) => { const x = B3[t].findLast((l) => l[0] <= d); return x[4]; };
const W = A('WEGE3'), Q = A('GGBR4'), w = W['2025'], g = Q['2025'];
const serie = (nome, i, calc, casas = 2) => G[nome].s[i][1].forEach((v, j) => ok(calc[j], v, casas, nome + ' ' + i + ':' + j));

/* Dados fora da base do app: release anual de 2025 da WEG (R$ mil), aberto em 22/12/2026. */
const R = { cpv25: 27122477, cpv24: 25173096, lb25: 13681633, ebitda25: 9000038, capex25: 2691321, capex24: 1850322, despFin: 2173378, recFin: 2322314, lair: 8147677, ir: 1270231 + 101488, minor: 399739, ctrl: 6376219, lpa: 1.51971 };

/* Capítulo 1 */
ok(bi(w.cx), 7.3); ok(bi(w.receb), 7.8); ok(bi(w.estoq), 9.9); ok(bi(w.imob), 11.5); ok(bi(w.at), 42.6); ok(bi(w.forn), 2.8); ok(bi(w.div), 4.6); ok(bi(w.pl), 18.6);
const outrosAt = w.at - w.cx - w.receb - w.estoq - w.imob; ok(bi(outrosAt), 6.1); ok(bi(w.at - w.forn - w.div - w.pl), 16.7); ok(bi(w.receb + w.estoq), 17.7);
serie('weg-ativo', 0, [w.cx, w.receb, w.estoq, w.imob, outrosAt].map(bi));
serie('weg-pl', 0, anos.map((y) => bi(W[y].luc))); serie('weg-pl', 1, anos.map((y) => bi(W[y].pl)));
serie('weg-receita-lucro', 0, anos.map((y) => bi(W[y].rec))); serie('weg-receita-lucro', 1, anos.map((y) => bi(W[y].luc)));
ok(bi(R.cpv25 * 1e3), 27.1); ok(bi(R.lb25 * 1e3), 13.7); ok(bi(w.luc), 6.8); ok(bi(R.ctrl * 1e3), 6.4);
const div1912 = F['84429695000111'].prov.filter((p) => p.com === '2025-12-19' && p.tipo === 'Dividendo'); ok(soma(div1912.map((p) => p.v)), 1.2384, 4); ok(soma(div1912.map((p) => p.v)) * bi(w.acoes), 5.2);
ok(40 + 60 + 100, 200, 0); ok(200 - 30 - 50, 120, 0); ok(90 - 50 - 15, 25, 0); ok(25 + 90 + 10 + 100, 120 + 25 + 80, 0); ok(500 + 80 - 50 - 20, 510, 0); ok(900 - 350, 550, 0); ok(200 - 130 - 40, 30, 0); ok(600 / 12, 50, 0);

/* Capítulo 2 */
ok(6.45 - 2.91 - 4.36 - 0.23, -1.05, 2); ok(50 + 12 - 25 - 18 + 9, 28, 0); serie('ponte-caixa', 0, [50, 12, -25, -18, 9, 28]);
ok(bi(w.fco), 6.45, 2); ok(bi(R.capex25 * 1e3), 2.69, 2); ok(bi(w.fco - R.capex25 * 1e3), 3.76, 2); ok(bi(W['2024'].fco - R.capex24 * 1e3), 5.40, 2); ok(bi(w.da), 1.0); ok(5.40 + 3.76, 9.16, 2);
serie('weg-lucro-caixa', 0, anos.map((y) => bi(W[y].luc))); serie('weg-lucro-caixa', 1, anos.map((y) => bi(W[y].fco)));
[-3.96, -3.91, -1.34, -2.31, -3.96].forEach((v, i) => ok(bi(W[anos[i]].vgiro), v, 2));
ok((W['2021'].rec / W['2020'].rec - 1) * 100, 35, 0); ok(bi(W['2020'].estoq), 3.7); ok(bi(W['2021'].estoq), 6.5);
ok(bi(soma(anos.map((y) => W[y].fco))), 24.6); ok(bi(soma(anos.map((y) => W[y].luc))), 26.9); ok(soma(anos.map((y) => W[y].fco)) / soma(anos.map((y) => W[y].luc)) * 100, 92, 0);
serie('ggbr-caixa', 0, anos.map((y) => bi(Q[y].luc))); serie('ggbr-caixa', 1, anos.map((y) => bi(Q[y].fco))); serie('ggbr-caixa', 2, anos.map((y) => bi(Q[y].capex)));
ok(bi(Q['2024'].vgiro), 3.9); ok(bi(g.fco - g.capex), 1.1); assert(bi(Q['2021'].fco - Q['2021'].capex) > 9);
ok(90 + 20 + 10 - 35 - 5, 80, 0); ok(300 - 180, 120, 0); ok(200 - 120, 80, 0); ok(500 - -100, 600, 0);

/* Capítulo 3 */
ok(R.lb25 / (w.rec / 1e3) * 100, 33.5); ok(R.ebitda25 / (w.rec / 1e3) * 100, 22.1); ok(w.ebit / w.rec * 100, 19.6); ok(w.luc / w.rec * 100, 16.6);
ok(w.luc / w.pl * 100, 36.5); ok(w.luc / ((w.pl + W['2024'].pl) / 2) * 100, 32.5);
const dup = (a) => [a.luc / a.rec * 100, a.rec / a.at, a.at / a.pl, a.luc / a.pl * 100];
[[w, [16.6, 0.96, 2.30, 36.5]], [g, [2.0, 0.86, 1.52, 2.6]], [A('RADL3')['2025'], [2.9, 1.76, 3.43, 17.7]], [Q['2021'], [19.9, 1.06, 1.72, 36.3]], [Q['2023'], [10.9, 0.92, 1.52, 15.3]]].forEach(([a, t]) => dup(a).forEach((v, i) => ok(v, t[i], i === 1 || i === 2 ? 2 : 1)));
['WEGE3', 'GGBR4', 'RADL3'].forEach((t, i) => serie('margens-comparadas', i, anos.map((y) => A(t)[y].luc / A(t)[y].rec * 100), 1));
const mEbit = dez.map((y) => Q[y].ebit / Q[y].rec * 100); serie('ggbr-margens', 0, mEbit, 1); serie('ggbr-ciclo', 0, mEbit, 1);
const efetiva = R.ir / R.lair; ok(efetiva * 100, 16.8); ok(bi(R.ir * 1e3), 1.37, 2); const cap = (a) => a.pl + a.div - a.cx;
ok(bi(cap(w)), 15.86, 2); ok(bi(w.ebit * (1 - efetiva)), 6.65, 2); ok(w.ebit * (1 - efetiva) / cap(w) * 100, 41.9, 1); ok(w.ebit * (1 - efetiva) / ((cap(w) + cap(W['2024'])) / 2) * 100, 38.5); ok(w.ebit * 0.66 / cap(w) * 100, 33, 0);
ok((0.18 - 0.14) * 1000, 40, 0); ok((0.10 - 0.14) * 1000, -40, 0);
ok(40 / 500 * 500 / 400 * 400 / 160 * 100, 25, 0); ok(120 * 0.66, 79.2); ok(79.2 / (500 + 300 - 140) * 100, 12, 0); ok(20 / 1.25, 16, 0); ok(20 / 5, 4, 0); ok(90 / 360 * 100, 25, 0); ok(5 * 2 * 3, 30, 0); ok(60 / 500 * 100, 12, 0); ok((0.13 - 0.12) * 500, 5, 0);

/* Capítulo 4 */
ok(100 * 0.1375, 13.8, 1);
const ncg = (a) => a.receb + a.estoq - a.forn;
ok(bi(ncg(W['2021'])), 8.69, 2); ok(bi(ncg(w)), 14.96, 2); ok(bi(ncg(w) - ncg(W['2021'])), 6.3); ok(ncg(W['2021']) / W['2021'].rec * 100, 36.9); ok(ncg(w) / w.rec * 100, 36.7);
['receb', 'estoq', 'forn'].forEach((k, i) => serie('weg-ncg', i, anos.map((y) => bi(W[y][k]))));
const prazos = (a, cpv) => [a.receb / a.rec * 365, a.estoq / (cpv * 1e3) * 365, a.forn / (cpv * 1e3) * 365];
[[W['2024'], R.cpv24, [71, 144, 55, 160]], [w, R.cpv25, [70, 133, 38, 166]]].forEach(([a, c, t]) => { const [r, e, p] = prazos(a, c); [r, e, p, r + e - p].forEach((v, i) => ok(v, t[i], 0)); });
ok(w.rec / 365 / 1e6, 112, 0); ok(bi(W['2024'].forn), 3.78, 2); ok(bi(w.forn), 2.79, 2);
const dr = (a) => [a.receb, a.estoq, a.forn].map((v) => v / a.rec * 365);
[['WEGE3', [70, 89, 25, 134]], ['GGBR4', [25, 77, 26, 76]], ['MGLU3', [53, 68, 108, 12]], ['ASAI3', [14, 35, 59, -9]]].forEach(([t, v], i) => { const [r, e, p] = dr(A(t)['2025']); [r, e, p, r + e - p].forEach((x, j) => ok(x, v[j], 0, t)); ok(r + e - p, G['ciclo-comparado'].s[0][1][i], 1, t); });
serie('ciclo-didatico', 0, [60, 45, -40, 60 + 45 - 40]); ok(1000 * 0.3 * 0.3, 90, 0);
ok(90 / 730 * 365, 45, 0); ok(72 / 438 * 365, 60, 0); ok(48 / 438 * 365, 40, 0); ok(438 / 365, 1.2); ok(15 * 1.2 * 0.1375, 2.475, 3); ok(4.1 * 0.367, 1.50, 2); ok(50 / 365 * 365, 50, 0); ok(90 + 30 - 75, 45, 0); ok(0.2 * 500, 100, 0);

/* Capítulo 5 */
ok(bi(w.div), 4.59, 2); ok(bi(w.cx), 7.28, 2); ok(bi(w.cx - w.div), 2.69, 2);
const dl = (a) => a.div - a.cx, ebitda = (a) => a.ebit + a.da;
serie('ggbr-divida', 0, dez.map((y) => bi(dl(Q[y])))); serie('ggbr-divida', 1, dez.map((y) => bi(ebitda(Q[y]))));
[['2016', 14.5, 0.9, 16.1], ['2017', 13.1, 3.2, 4.1], ['2021', 7.3, 23.7, 0.3], ['2025', 7.8, 7.4, 1.1]].forEach(([y, d, e, x]) => { ok(bi(dl(Q[y])), d); ok(bi(ebitda(Q[y])), e); ok(dl(Q[y]) / ebitda(Q[y]), x); });
[['WEGE3', -2.7, 9.0, -0.3], ['GGBR4', 7.8, 7.4, 1.1], ['SUZB3', 69.7, 21.9, 3.2], ['TAEE11', 10.2, 2.8, 3.7]].forEach(([t, d, e, x], i) => { const a = A(t)['2025']; ok(bi(dl(a)), d, 1, t); ok(bi(ebitda(a)), e, 1, t); ok(dl(a) / ebitda(a), x, 1, t); ok(dl(a) / ebitda(a), G['alavancagem-comparada'].s[0][1][i], 2, t); });
ok(bi(R.despFin * 1e3), 2.17, 2); ok(bi(R.recFin * 1e3), 2.32, 2); ok(w.ebit / (R.despFin * 1e3), 3.7);
const dW = X['84429695000111'].divida; ok(bi(dW.curto), 1.92, 2); ok(bi(dW.longo), 1.84, 2); ok(bi(dW.cx), 6.34, 2); assert(dW.cx / dW.curto > 3);
ok(bi(A('SUZB3')['2024'].ebit), 15.7); ok(bi(A('SUZB3')['2024'].luc), -7.0);
const roeAlav = (ebit, juros, pl) => (ebit - juros) * 0.66 / pl * 100;
serie('alavanca', 0, [roeAlav(250, 0, 1000), roeAlav(80, 0, 1000)], 1); serie('alavanca', 1, [roeAlav(250, 70, 500), roeAlav(80, 70, 500)], 1); ok(250 * 0.66, 165, 0); ok(180 * 0.66, 118.8); ok(10 * 0.66, 6.6); ok(14 * 0.66, 9.2);
ok((180 + 620 - 250) / (200 + 75), 2); ok(550 / (275 * 0.6), 3.3); ok(90 / (500 * 0.15), 1.2); ok((90 - 75) / 90 * 100, 17, 0); ok(400 - 550, -150, 0); ok(900 / 300, 3, 0); ok(120 / 300 * 100, 40, 0); ok(roeAlav(70, 70, 500), 0, 0);

/* Capítulo 6 */
const tri = F['33611500000119'].tri, T = (d) => tri.find((x) => x.t === d);
const datas = ['2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'];
serie('ggbr-trimestres', 0, datas.map((d) => bi(T(d).luc))); serie('ggbr-trimestres', 1, datas.map((d) => bi(T(d).ebit)));
ok(bi(T('2025-12-31').ebit), -0.8); ok(bi(T('2025-12-31').luc), -1.3); ok(bi(T('2025-12-31').rec), 17, 0); ok(bi(g.luc) + 2, 3.4, 1, 'ajustado'); ok(2000 / 10, 200, 0); [[140, -40], [90, 10], [70, 30]].forEach(([a, b], i) => { ok(a + b, 100, 0); ok(a, G['lucro-alisado'].s[0][1][i], 0); ok(100, G['lucro-alisado'].s[1][1][i], 0); });
[['WEGE3', 26.9, 24.6, 92], ['ABEV3', 73.8, 118.8, 161], ['RADL3', 5.4, 10.2, 190]].forEach(([t, l, f, c], i) => { const sl = soma(anos.map((y) => A(t)[y].luc)), sf = soma(anos.map((y) => A(t)[y].fco)); ok(bi(sl), l, 1, t); ok(bi(sf), f, 1, t); ok(sf / sl * 100, c, 0, t); ok(c, G.conversao.s[0][1][i], 0); });
const m = A('MGLU3')['2025']; ok(bi(m.fco), 15.7); ok(bi(m.luc), 0.2); ok(bi(m.vgiro), 13.1);
[[800, 110, 50], [880, 125, 52], [970, 186, 70]].forEach(([r, c, p]) => ok(c / r * 365, p, 0));
serie('recebiveis', 0, [800, 880, 970].map((v) => v / 8), 1); serie('recebiveis', 1, [110, 125, 186].map((v) => v / 1.1), 1); ok((970 / 880 - 1) * 100, 10, 0); ok((186 / 125 - 1) * 100, 49, 0); ok(970 * 52 / 365, 138, 0);
ok(250 - 90 + 20, 180, 0); ok(2700 / 250, 10.8); ok(2700 / 180, 15, 0); ok((40 + 55 + 35) / 240 * 100, 54, 0); ok(50 * 0.11, 5.5); ok(80 - 30, 50, 0);

/* Capítulo 7 */
const vp = (v, i, anosN) => v / (1 + i) ** anosN;
serie('valor-presente', 0, [0, 2, 4, 6, 8, 10].map((t) => vp(100, 0.07, t)), 2); serie('valor-presente', 1, [0, 2, 4, 6, 8, 10].map((t) => vp(100, 0.12, t)), 2);
const ipcaMais = (ano) => TES.titulos.find((t) => t.codigo === 'NTN-B Principal' && t.vencimento.startsWith(ano)).taxaCompra;
assert.strictEqual(TES.dataBase, '2026-12-18'); serie('ntnb', 0, ['2029', '2032', '2035', '2040', '2045', '2050'].map(ipcaMais), 2);
const nom = (r, i) => ((1 + r) * (1 + i) - 1) * 100;
ok(nom(0.074, 0.045), 12.2); ok(nom(0.124, 0.045), 17.5); ok(0.8 * 17 + 0.2 * 14 * 0.66, 15.4); ok(3 / 50 * 100, 6, 0); ok(12 / 0.08, 150, 0);
ok(vp(50000, 0.12, 3), 35589, 0); ok(1.12 ** 3, 1.4049, 4); ok(nom(0.114, 0.045), 16.4); ok(0.75 * 16 + 0.25 * 13 * 0.66, 14.1); ok(10 / 0.08, 125, 2); ok(10 / 0.09, 111.11, 2); ok(10 / 0.10, 100, 2);
ok(vp(242, 0.1, 2), 200, 0); ok(9 / 0.15, 60, 0); ok(nom(0.06, 0.05), 11.3); ok((0.13 - 2 / 40) * 100, 8, 0);

/* Capítulo 8 */
ok(132 + 40 - 70 - 22, 80, 0); ok((70 - 40 + 22) / 132 * 100, 39, 0); ok(52 / 132 * 25, 9.8); ok(132 * 0.4, 53, 0);
const fl = [1, 2, 3, 4, 5].map((t) => 132 * 1.1 ** t * 0.6), pv = fl.map((v, i) => vp(v, 0.14, i + 1));
serie('dcf-fluxos', 0, fl, 1); serie('dcf-fluxos', 1, pv, 1); ok(soma(pv), 356.2);
const n6 = 132 * 1.1 ** 5 * 1.05, vt = n6 * (1 - 5 / 18) / 0.09, ev = soma(pv) + vp(vt, 0.14, 5);
ok(n6, 223.2); ok(vt, 1791, 0); ok(vp(vt, 0.14, 5), 930, 0); ok(ev, 1287, 0); ok(vp(vt, 0.14, 5) / ev * 100, 72, 0); ok(ev - 250 - 36, 1001, 0); ok((ev - 286) / 50, 20, 0);
serie('dcf-terminal', 0, [soma(pv), vp(vt, 0.14, 5), ev], 0); ok(1287 / 240, 5.4); ok(1.1 ** 5, 1.61, 2); ok(1.1 ** 10, 2.59, 2); ok(1.2 ** 10, 6.19, 2); ok(132 / 0.14, 943, 0);
ok(500 * 0.7 + 80 - 160 - 40, 230, 0); ok(350 * (1 - 8 / 20), 210, 0); ok(90 / 0.09, 1000, 0); ok(90 / 0.07, 1286, 0); ok((1286 / 1000 - 1) * 100, 29, 0); ok(100 + 20 - 45 - 5, 70, 0); ok((900 - 150) / 25, 30, 0);

/* Capítulo 9 */
const acW = X['84429695000111'].acoes.n, ltmW = X['84429695000111'].ltm, pW = fech('WEGE3', '20261221'), vmW = pW * acW;
const acG = X['33611500000119'].acoes.n, ltmG = X['33611500000119'].ltm, pG = fech('GGBR4', '20261221'), vmG = pG * acG;
const evW = vmW + dW.curto + dW.longo - dW.cx;
ok(pW, 47.64, 2); ok(acW / 1e9, 4.196, 3); ok(bi(vmW), 199.9); ok(vmW / ltmW.luc, 29.9); ok(bi(ltmW.luc), 6.69, 2); ok(bi(evW), 197.3); ok(bi(ltmW.ebit), 7.88, 2); ok(bi(ltmW.ebit + w.da), 8.89, 2); ok(evW / (ltmW.ebit + w.da), 22.2);
ok(pG, 24.49, 2); ok(acG / 1e9, 1.96, 2); ok(bi(vmG), 48.0); ok(vmG / ltmG.luc, 17.5); ok(bi(ltmG.luc), 2.75, 2); serie('multiplos-hoje', 0, [vmW / ltmW.luc, vmG / ltmG.luc], 1);
const pl = (t, y) => fech(t, y + '1231') * A(t)[y].acoes / A(t)[y].luc;
serie('pl-historico', 0, [pl('WEGE3', '2024'), pl('WEGE3', '2025'), vmW / ltmW.luc], 1); serie('pl-historico', 1, [pl('GGBR4', '2024'), pl('GGBR4', '2025'), vmG / ltmG.luc], 1); ok(fech('GGBR4', '20241231'), 18.14, 2); ok(fech('GGBR4', '20251231'), 20.39, 2);
const plj = (d, gg, ke) => d * (1 + gg) / (ke - gg);
ok(plj(0.5, 0.08, 0.16), 6.75, 2); ok(plj(0.5, 0.12, 0.16), 14, 0); ok(plj(0.5, 0.08, 0.18), 5.4);
[0.16, 0.18].forEach((ke, i) => serie('pl-justo', i, [0.04, 0.06, 0.08, 0.10, 0.12].map((x) => plj(0.5, x, ke)), 2));
ok(Math.ceil(100 / 0.9), 112, 0); ok(100 / 0.9, 111.1); ok(18 / 2.4, 7.5); ok(18 / 12, 1.5); ok((800 + 400) / 200, 6, 0); ok((7 * 200 - 400) / 800 * 100 - 100, 25, 0); ok(plj(0.4, 0.10, 0.16), 7.3); ok(80 / 0.75, 106.7); ok(100 / 8, 12.5);

/* Capítulo 10 */
const itau = A('ITUB4'), bbse = A('BBSE3');
ok(bi(itau['2025'].luc), 45.8); ok(bi(itau['2025'].pl), 215.1); ok(itau['2025'].luc / itau['2025'].pl * 100, 21.3);
serie('roe-financeiras', 0, anos.map((y) => itau[y].luc / itau[y].pl * 100), 1); serie('roe-financeiras', 1, anos.map((y) => bbse[y].luc / bbse[y].pl * 100), 1);
const pvp = (roe, gg, ke) => (roe - gg) / (ke - gg);
ok(pvp(20, 8, 17), 1.33, 2); ok(pvp(17, 8, 17), 1, 0); ok(pvp(13, 8, 17), 0.56, 2);
[17, 14].forEach((ke, i) => serie('pvp-justo', i, [11, 14, 17, 20, 23].map((r) => pvp(r, 8, ke)), 2));
const pI = fech('ITUB4', '20261221'), vmI = pI * X['60872504000123'].acoes.n; ok(pI, 39.17, 2); ok(X['60872504000123'].acoes.n / 1e9, 11.02, 2); ok(bi(vmI), 431.7); ok(vmI / itau['2025'].pl, 2.0); ok(8 + 2 * 9, 26, 0); ok(8 + 2 * 7, 22, 0); ok(12 * 2, 24, 0);
ok(bi(bbse['2025'].luc), 9.0); ok(bi(bbse['2025'].pl), 10.4); ok(bi(bbse['2025'].dvd), 8.3); ok(bbse['2025'].dvd / bbse['2025'].luc * 100, 92, 0); ok(bbse['2025'].luc / bbse['2025'].pl * 100, 87, 0);
const media = soma(mEbit) / 10; ok(media, 10.7); serie('ggbr-ciclo', 1, dez.map(() => media), 1); ok(bi(g.rec), 69.9); ok(bi(g.rec) * media / 100, 7.5); ok(bi(g.ebit), 3.7); ok(mEbit[0], -4.3); ok(mEbit[5], 26.8);
ok(pvp(18, 6, 16), 1.2); ok((560 + 230 + 160) / 1000 * 100, 95, 0); ok(90 / 100, 0.9); ok(0.81 * 12 / 90 * 100, 10.8); ok(90 / 0.81, 111.1); ok(pvp(15, 5, 15), 1, 0); ok(4 / 50 * 100, 8, 0); ok(20 * 0.12, 2.4); ok(10 * 3, 30, 0);

/* Capítulo 11 */
[0.12, 0.13, 0.14].forEach((wc, i) => serie('sens-wacc', i, [0.04, 0.05, 0.06].map((x) => 100 / (wc - x)), 0)); ok((1667 / 1000 - 1) * 100, 67, 0);
ok(0.3 * 9 + 0.5 * 16 + 0.2 * 24, 15.5); serie('cenarios', 0, [9, 16, 24, 15.5]); ok((16 - 12) / 16 * 100, 25, 0); ok((16 - 12) / 12 * 100, 33.3);
[[8, 50, 100], [12, 25, 33], [16, 0, 0], [20, -25, -20]].forEach(([p, ms, up]) => { ok((16 - p) / 16 * 100, ms, 0); ok((16 - p) / p * 100, up, 0); });
const dps = (t) => anos.map((y) => A(t)[y].dvd / A(t)[y].acoes), dw = dps('WEGE3'), dg = dps('GGBR4'), med = (v) => soma(v) / v.length;
serie('dividendos', 0, dw, 2); serie('dividendos', 1, dg, 2); ok(med(dw), 0.68, 2); ok(med(dg), 1.93, 2); ok(med(dw) / 0.06, 11, 0); ok(med(dg) / 0.06, 32, 0); ok(med(dg.slice(2)) / 0.06, 17, 0);
const graham = (l, v) => Math.sqrt(22.5 * l * v), vpaW = w.pl / w.acoes, vpaG = g.pl / g.acoes;
ok(R.lpa, 1.52, 2); ok(vpaW, 4.42, 2); ok(graham(R.lpa, vpaW), 12.3); ok(g.luc / g.acoes, 0.72, 2); ok(vpaG, 27.24, 2); ok(graham(g.luc / g.acoes, vpaG), 21.0); ok(3.4e9 / g.acoes, 1.72, 2); ok(graham(3.4e9 / g.acoes, vpaG), 32.5);
ok(3 * 0.6 / 0.09, 20, 0); ok(20 * 0.75, 15, 0); ok(40 * 0.7, 28, 0); ok((40 - 28) / 28 * 100, 42.9); ok(5 + 17 + 12.5, 34.5); ok((34.5 - 30) / 34.5 * 100, 13, 0); ok(10 / 30 * 100, 33, 0);
ok((1.1 + 0.9 + 2.6 + 1 + 0.9) / 5 / 0.06, 21.67, 2); ok(1 / 0.06, 16.67, 2); ok((21.67 / 16.67 - 1) * 100, 30, 0); ok(15 / 60 * 100, 25, 0); ok(50 / 0.10, 500, 0); ok(2.1 / 0.06, 35, 0); ok(graham(4, 10), 30, 0); ok(5 * 0.4 / 0.08, 25, 0);

/* Capítulo 12 */
const serie10 = (nome, i, t, k) => serie(nome, i, dez.map((y) => bi(A(t)[y][k])));
serie10('weg-dez-anos', 0, 'WEGE3', 'rec'); serie10('weg-dez-anos', 1, 'WEGE3', 'luc'); serie10('lucros-comparados', 0, 'WEGE3', 'luc'); serie10('lucros-comparados', 1, 'GGBR4', 'luc');
ok(bi(W['2016'].rec), 9.4); ok(bi(W['2016'].luc), 1.13, 2); ok(((w.rec / W['2016'].rec) ** (1 / 9) - 1) * 100, 17.8); ok(((w.luc / W['2016'].luc) ** (1 / 9) - 1) * 100, 22, 0); ok(bi(ltmW.rec), 40.7);
ok(24299630 / (w.rec / 1e3) * 100, 59.6);
const roic = anos.map((y) => W[y].ebit * 0.66 / cap(W[y]) * 100); serie('weg-roic', 0, roic, 1);
[['2021', 15.5, 21.8, 135], ['2023', 18.1, 31.3, 123], ['2025', 16.6, 33.3, 134]].forEach(([y, mg, rc, c]) => { const [r, e, p] = dr(W[y]); ok(W[y].luc / W[y].rec * 100, mg); ok(W[y].ebit * 0.66 / cap(W[y]) * 100, rc); ok(r + e - p, c, 0, y); });
ok(R.capex25 * 1e3 / w.da, 2.7); ok(vmW / F['84429695000111'].tri[0].pl, 9.4); ok(bi(F['84429695000111'].tri[0].pl), 21.4);
const nop0 = ltmW.ebit * 0.83 / 1e6, caixaLiq = (dW.cx - dW.curto - dW.longo) / 1e6, minor = R.minor / (w.luc / 1e3);
ok(nop0 / 1e3, 6.54, 2); ok(caixaLiq / 1e3, 2.59, 2); ok(minor * 100, 5.9);
const aPagar = soma(F['84429695000111'].prov.filter((p) => p.com <= '2026-12-21' && p.pag > '2026-12-21').map((p) => p.v)); ok(aPagar, 1.22, 2); ok(aPagar * bi(acW), 5.1); ok(bi(evW) + aPagar * bi(acW), 202.4); ok((evW + aPagar * acW) / (ltmW.ebit + w.da), 22.8);
function weg(wacc, cres) {
  let x = nop0, p = 0; for (let t = 1; t <= 10; t++) { x *= 1 + cres; p += vp(x * (1 - cres / 0.30), wacc, t); }
  const term = vp(x * 1.06 * (1 - 0.06 / 0.20) / (wacc - 0.06), wacc, 10);
  return { preco: (p + term + caixaLiq) * (1 - minor) / (acW / 1e6) - aPagar, parte: term / (p + term), nop10: x };
}
[[0.08, 19.15, 56], [0.12, 23.97, 65], [0.20, 38.40, 82]].forEach(([c, p, s], i) => { const r = weg(0.125, c); ok(r.preco, p, 2); ok(r.parte * 100, s, 0); ok(r.preco, G['weg-cenarios'].s[0][1][i], 2); });
const tresT = [0.125, 0.145, 0.17];
[[0.08, 19.15, 14.41, 10.92], [0.12, 23.97, 17.44, 12.73], [0.16, 30.25, 21.31, 14.98], [0.20, 38.40, 26.23, 17.75]].forEach(([c, ...v]) => tresT.forEach((wc, i) => { ok(weg(wc, c).preco, v[i], 2); assert(weg(wc, c).preco < pW); }));
tresT.forEach((wc, i) => { serie('weg-exigido', i, [0.16, 0.18, 0.20, 0.22, 0.24].map((c) => weg(wc, c).preco), 2); serie('weg-cenarios', i, [0.08, 0.12, 0.20].map((c) => weg(wc, c).preco), 2); });
const exige = (wc) => { let c = 0.1; while (weg(wc, c).preco < pW) c += 0.0005; return c; }; ok(exige(0.125) * 100, 24, 0); ok(exige(0.145) * 100, 31, 0); ok(exige(0.115) * 100, 20, 0); assert(exige(0.17) > 0.40); ok(weg(0.125, exige(0.125)).nop10 / 1e3, 54, 0);
ok(weg(0.125, 0.12).nop10 / 1e3, 20.3); ok(1.12 ** 10, 3.106, 3); ok(6.544 * 1.12 * 0.6, 4.40, 2); ok((23.97 - pW) / pW * 100, -50, 0); ok(23.97 - pW, -23.67, 2); ok((1 - 0.80 / 0.83) * 100, 3.6);
ok(bi(ltmG.rec), 70.3); const dlG = (tri[0].div - tri[0].cx) / 1e6; ok(dlG / 1e3, 7.7); ok(tri[0].ebit / tri[0].rec * 100, 14.5);
const ggbr = (mg, wc) => (mg * (ltmG.rec / 1e6) * 0.7 * 1.05 * (1 - 0.05 / 0.12) / (wc - 0.05) - dlG) / (acG / 1e6);
[0.12, 0.14, 0.17].forEach((wc, i) => serie('ggbr-faixa', i, [0.08, media / 100, 0.14].map((mg) => ggbr(mg, wc)), 2));

/* Capítulo 3: lucro econômico, forças e estratégia */
const le = (a, k) => (a.ebit * 0.66 - k * cap(a)) / 1e9;
serie('lucro-economico', 0, anos.map((y) => le(W[y], 0.145))); serie('lucro-economico', 1, anos.map((y) => le(Q[y], 0.145)));
ok(soma(anos.map((y) => le(W[y], 0.145))), 9.9); ok(soma(anos.map((y) => le(Q[y], 0.145))), -1.2); ok(soma(anos.map((y) => le(W[y], 0.17))), 8.0); ok(soma(anos.map((y) => le(Q[y], 0.17))), -8.3);
ok(le(w, 0.145) - 0.145 * 5.2, 2.22, 2);
ok(nop0 / 1e3 / 0.145, 45.1); ok(bi(evW) - nop0 / 1e3 / 0.145, 152.2); ok((1 - nop0 / 1e3 / 0.145 / bi(evW)) * 100, 77, 0);
ok(340 / 2000 * 100, 17, 0); ok(340 - 0.15 * 2000, 40, 0); ok(340 / 0.15, 2267, 0); ok(340 / 0.15 - 2000, 267, 0);
[[97, 70, 9, 25], [100, 70 * 1.04, 9.2, 23], [90, 63, 9, 25], [94, 70, 6, 50]].forEach(([r, c, e, q]) => { ok(r - c - 18, e); ok((1 - (r - c - 18) / 12) * 100, q, 0); });
ok(0.20 * 0.8 * 100, 16, 0); ok(0.04 * 4 * 100, 16, 0); ok(100 / 0.8, 125, 0); ok(100 / 4, 25, 0);
ok((98 - 80) / 125 * 100, 14.4); ok((98 - 96) / 25 * 100, 8, 0); ok(2 / 96 * 100, 2.1); ok(100 - 60 - 30, 10, 0); ok(100 - 63 - 30, 7, 0);

/* Capítulo 7: retorno, risco e custo médio com dados reais */
const c0 = (d) => B3.WEGE3.findLast((l) => l[0] <= d)[4];
ok(c0('20240102'), 36.57, 2); ok(c0('20241230'), 52.77, 2); ok(c0('20251230'), 48.51, 2);
const d24 = W['2024'].dvd / W['2024'].acoes, d25 = w.dvd / w.acoes; ok(d24, 0.70, 2); ok(d25, 1.28, 2);
ok((c0('20241230') / c0('20240102') - 1) * 100, 44.3); ok((c0('20241230') + d24 - c0('20240102')) / c0('20240102') * 100, 46.2); ok((c0('20251230') / c0('20241230') - 1) * 100, -8.1); ok((c0('20251230') + d25 - c0('20241230')) / c0('20241230') * 100, -5.6);
const marcos = ['20240102', '20240628', '20241230', '20250630', '20251230', '20260630', '20261218'];
['WEGE3', 'BOVA11'].forEach((t, i) => serie('retorno-base100', i, marcos.map((d) => B3[t].findLast((l) => l[0] <= d)[4] / B3[t].findLast((l) => l[0] <= marcos[0])[4] * 100), 1));
ok(0.25 * 32 + 0.5 * 44 + 0.25 * 54, 43.5); ok((43.5 + 1.5 - 40) / 40 * 100, 12.5); ok(45 / 1.175, 38.30, 2); ok(0.4 * 32 + 0.5 * 44 + 0.1 * 54, 40.2); ok((22 - 20 + 1) / 20 * 100, 15, 0);
const media_ = (v) => soma(v) / v.length, cov = (a, b) => { const x = media_(a), y = media_(b); return soma(a.map((v, i) => (v - x) * (b[i] - y))) / (a.length - 1); };
const ex = [2, -1, 3, -2, -2]; ok(Math.sqrt(cov(ex, ex)), 2.35, 2); ok(Math.sqrt(cov(ex, ex) * 252), 37.2); ok(cov([2, -3, 1], [1, -2, 1]) / cov([1, -2, 1], [1, -2, 1]), 1.5);
const BON = { GGBR4: { 20240418: 1.2 }, ITUB4: { 20250318: 1.1, 20251226: 1.03 } }, cinco = ['WEGE3', 'GGBR4', 'PETR4', 'VALE3', 'ITUB4'];
const rets = Object.fromEntries([...cinco, 'BOVA11'].map((t) => { const k = B3[t].filter((l) => l[0] >= '20240102' && l[0] <= '20261218'); return [t, new Map(k.slice(1).map((l, i) => [l[0], l[4] * (BON[t]?.[l[0]] || 1) / k[i][4] - 1]))]; }));
const dias = [...rets.BOVA11.keys()].filter((d) => cinco.every((t) => rets[t].has(d))); assert.strictEqual(dias.length, 741); assert.strictEqual(dias[0], '20240103');
const S = (t, y = '') => dias.filter((d) => d.startsWith(y)).map((d) => rets[t].get(d)), vol = (v) => Math.sqrt(cov(v, v) * 252) * 100, beta = (t, y) => cov(S(t, y), S('BOVA11', y)) / cov(S('BOVA11', y), S('BOVA11', y));
const cesta = dias.map((d) => media_(cinco.map((t) => rets[t].get(d))));
serie('diversificacao', 0, [...cinco.map((t) => vol(S(t))), vol(cesta), vol(S('BOVA11'))], 1); ok(media_(cinco.map((t) => vol(S(t)))), 27.5);
[['WEGE3', 0.58, 0.57, 0.35, 0.43], ['ITUB4', 0.90, 1.03, 1.08, 1.04], ['GGBR4', 0.84, 0.91, 0.44, 0.61], ['PETR4', 0.79, 0.71, 0.50, 0.59], ['VALE3', 0.81, 0.71, 0.42, 0.55]].forEach(([t, ...v]) => ['2024', '2025', '2026', ''].forEach((y, i) => ok(beta(t, y), v[i], 2, t + ' ' + y)));
const ordem = ['WEGE3', 'ITUB4', 'GGBR4', 'PETR4', 'VALE3']; serie('beta-b3', 0, ordem.map((t) => beta(t, '2025')), 2); serie('beta-b3', 1, ordem.map((t) => beta(t, '2026')), 2);
const corr = (t) => cov(S(t), S('BOVA11')) / Math.sqrt(cov(S(t), S(t)) * cov(S('BOVA11'), S('BOVA11'))); ok(corr('WEGE3'), 0.28, 2); ok(corr('ITUB4'), 0.80, 2);
const dvW = (dW.curto + dW.longo) / 1e9, plW = bi(F['84429695000111'].tri[0].pl), wacc = (e, d, ke) => (e * ke + d * 14 * 0.66) / (e + d);
ok(dvW, 3.75, 2); ok(bi(vmW) / (bi(vmW) + dvW) * 100, 98.2); ok(plW / (plW + dvW) * 100, 85.1); ok(wacc(bi(vmW), dvW, 17.5), 17.3); ok(wacc(plW, dvW, 17.5), 16.3);
const dvG = bi(tri[0].div / 1) ; const ke = (b) => nom(0.074 + b * 0.05, 0.045);
ok(dvG, 13.73, 2); ok(bi(vmG) / (bi(vmG) + dvG) * 100, 77.8); ok(ke(0.61), 15.4); ok(ke(1.2), 18.5); ok(wacc(bi(vmG), dvG, ke(0.61)), 14.0); ok(wacc(bi(vmG), dvG, ke(1.2)), 16.4);
ok(100 / (wacc(bi(vmG), dvG, ke(0.61)) / 100 - 0.05), 1105, 0); ok(100 / (wacc(bi(vmG), dvG, ke(1.2)) / 100 - 0.05), 874, 0); ok((1 - 874 / 1105) * 100, 21, 0);

ok(1000 * 0.14 - 120, 20, 0); ok(120 / 800 * 100, 15, 0); ok(120 - 0.14 * 800, 8, 0); ok(0.14 * 1200 - 140, 28, 0);
ok(100 * 0.97 - 70 * 1.04 - 18, 6.2); ok((12 - 6.2) / 12 * 100, 48, 0);
ok(1.443 * 0.919, 1.326, 3); ok((Math.sqrt(1.443 * 0.919) - 1) * 100, 15.2); ok((44.3 - 8.1) / 2, 18.1);
ok(14 * 0.66, 9.24, 2); ok(0.75 * 17 + 0.25 * 9.24, 15.06, 2); ok(0.5 * 17 + 0.5 * 9.24, 13.12, 2);
ok(0.6 * 1.04 + 0.4 * 0.43, 0.80, 2); ok(0.08 * 50000, 4000, 0);
/* Capítulo 9: preço alvo */
ok((36 + 1.2 - 30) / 30 * 100, 24, 0); ok((36 + 1.2 - 33) / 33 * 100, 12.7); ok(2.4 / 0.08, 30, 0); ok(2.4 / 0.09, 26.67, 2); ok((1 - 26.67 / 30) * 100, 11, 0);
/* Capítulo 11: varejista */
ok(1000 - 700 - 220, 80, 0); ok(950 - 665 - 220, 65, 0); ok(15 / 80 * 100, 19, 0); ok(300 * 0.03, 9, 0); ok(15 + 9, 24, 0);

/* Capítulo 11: câmbio, juro e contas públicas */
const rec2 = 100 - 0.1 * 59.6; ok(rec2, 94.04, 2);
[[0, 80.40, 13.64, 14.5], [0.3, 77.99, 16.05, 17.1], [0.6, 75.58, 18.46, 19.6]].forEach(([s, c, e, m2], i) => { const custo = 80.4 * (1 - 0.1 * s); ok(custo, c, 2); ok(rec2 - custo, e, 2); ok((rec2 - custo) / rec2 * 100, m2); ok(m2, G['cambio-margem'].s[0][1][i]); });
ok((1 - 13.64 / 19.6) * 100, 30, 0); ok((1 - 18.46 / 19.6) * 100, 6, 0); ok(4000 * 0.02, 80, 0); ok(80 / 900 * 100, 8.9);
ok(100 / (0.124 - 0.02), 962, 0); ok(100 / (0.134 - 0.02), 877, 0); ok((1 - (100 / 0.114) / (100 / 0.104)) * 100, 8.8);

/* Capítulo 12: lucro econômico por nível de retorno */
ok(bi(cap(w)) + 5.2, 21.06, 2); ok((0.25 - 0.145) * 21.06, 2.21, 2); ok((0.20 - 0.145) * 21.06, 1.16, 2);

/* Revisão v1690: contas acrescentadas */
ok(100 * 0.5, 50, 0); ok(1.045 ** 5, 1.246, 3); ok(100 * 1.045 ** 5 - 100, 24.6);
ok(500 - 200 - 120, 180, 0); ok(300 - 180 + 50 * 0.66, 153, 0);
const dvA = 1.2384 * w.acoes, capA = cap(w) + dvA; ok(bi(capA), 21.06, 2); ok(w.ebit * (1 - efetiva) / capA * 100, 31.6); ok(w.ebit * 0.66 / capA * 100, 25.1); ok(bi(w.rec) * 0.02, 0.82, 2); ok(w.ebit * (1 - efetiva) / (cap(w) + 0.02 * w.rec) * 100, 39.9);
ok(bi((w.ebit - W['2021'].ebit) * 0.66), 2.53, 2); ok(bi(capA - cap(W['2021'])), 8.48, 2); ok((w.ebit - W['2021'].ebit) * 0.66 / (capA - cap(W['2021'])) * 100, 30, 0); ok(160 / 800, 0.2); ok(160 / 1000 * 100, 16, 0);
ok(300 + 400 - 150, 550, 0); ok(550 - 250, 300, 0); ok(40.8 * 0.045 * 0.367, 0.67, 2); ok(((100 / 98) ** (365 / 30) - 1) * 100, 27.9);
ok(540 / 200, 2.7); ok(300 / 140, 2.1); ok(300 / 200, 1.5); ok(bi(dvA) - bi(w.cx - w.div), 2.5); ok(bi(dl(g)) / 10.1, 0.8);
const US = BASE['us10y-historia.json'].atual; assert(US.us10y === 4.98 && US.us10y_data === '2026-12-18'); const emReais = (u) => ((1 + u / 100) * 1.045 / 1.025 - 1) * 100;
ok(4.98 + 7.47, 12.45, 2); ok(4.23 + 3.24, 7.47, 2); ok(emReais(12.45), 14.6); ok(4.98 + 4.23 + 0.4 * 3.24, 10.5); ok(emReais(4.98 + 4.23 + 0.4 * 3.24), 12.7); serie('ke-rotas', 0, [emReais(4.98 + 4.23 + 0.4 * 3.24), emReais(12.45), nom(0.124, 0.045)], 1);
const bd = 1.1 / (1 + 0.66 * 0.25); ok(bd, 0.94, 2); ok(bd * (1 + 0.66 * 0.6), 1.32, 2); ok((bd * (1 + 0.66 * 0.6) - 1.1) * 5, 1.1); ok(0.6 * 17 + 0.4 * 9.24, 13.9); ok(16 * 0.66, 10.56, 2); ok(0.6 * 19 + 0.4 * 10.56, 15.6);
ok(n6 / 0.14, 1594, 0); ok(vp(n6 / 0.14, 0.14, 5), 828, 0); const evP = soma(pv) + vp(n6 / 0.14, 0.14, 5); ok(evP, 1184, 0); ok((1 - evP / ev) * 100, 8, 0); ok(150 / 0.12, 1250, 0);
const plR = (b, r) => (1 - b) / (0.16 - r * b); [[0.12, 5.8, 5.0], [0.16, 6.3, 6.3], [0.20, 6.8, 8.3]].forEach(([r, a, b]) => { ok(plR(0.25, r), a); ok(plR(0.5, r), b); }); [0.25, 0.5].forEach((b, i) => serie('pl-roe', i, [0.12, 0.14, 0.16, 0.18, 0.20].map((r) => plR(b, r)), 2));
ok(1 / 0.15, 6.7); ok((10 / (1 / 0.15) - 1) * 100, 50, 0); ok((800 - 200) / 100, 6, 0);
ok((1 - 50 / 55) * 100, 9, 0); ok(20 * 50 / 55, 18.2); ok(pvp(20 * 50 / 55, 8, 17), 1.13, 2); ok(12 * 0.95, 11.4);
ok((g.ebit + 2e9) / g.rec * 100, 8.2); ok(media + 2e9 / g.rec * 10, 11.0); ok(90 - 60 - 27, 3, 0); ok(90 - 20 - 63, 7, 0);
[[0.04, 1222], [0.05, 1250], [0.06, 1286]].forEach(([x, v], i) => { ok(150 * (1 - x / 0.15) / (0.13 - x), v, 0); ok(v, G['sens-reinveste'].s[1][1][i], 0); }); serie('sens-reinveste', 0, [0.04, 0.05, 0.06].map((x) => 100 / (0.13 - x)), 0); ok((1429 / 1111 - 1) * 100, 29, 0); ok((1286 / 1222 - 1) * 100, 5, 0);
ok(1 - 0.175, 0.825, 3); ok(0.825 / 0.06, 13.75, 2);

/* Provas */
[[90 - 50 - 25, 15], [40 + 10 - 15, 35], [120 - 140, -20], [4 * 2 * 2.5, 20], [66 / 600 * 100, 11], [50 + 40 - 60, 30], [80 / 730 * 365, 40], [(900 - 300) / 200, 3], [100 - 30, 70], [vp(121, 0.1, 2), 100], [nom(0.07, 0.05), 12.35], [0.5 * 16, 8], [(400 + 200) / 100, 6], [pvp(18, 6, 14), 1.5], [(40 - 30) / 40 * 100, 25], [1.5 / 0.06, 25], [24 / 1.5, 16], [24 / 6, 4], [(2000 - 500 - 100) / 70, 20], [120 / 1, 120]].forEach(([a, b]) => ok(a, b, 2, 'prova'));
const provas = fs.readFileSync(path.join(__dirname, 'provas.md'), 'utf8').split(/^## /m).filter(Boolean);
assert.deepStrictEqual(provas.map((p) => (p.match(/^\? /gm) || []).length), [6, 6, 6, 6, 12]);
let longas = 0;
for (const q of provas.join('\n').split(/^\? /m).slice(1)) { const o = q.split('\n').filter((l) => /^[*-] /.test(l)); const tam = (l) => l.length; if (o.every((l) => l[0] === '*' || tam(l) < tam(o.find((x) => x[0] === '*')))) longas++; assert(o.length === 4 && o.filter((l) => l[0] === '*').length === 1, q); }
assert(longas <= 9, 'certas mais longas: ' + longas);
const L = require(path.join(RAIZ, 'src/studies/curso-leitor-v1686.js'));
const ids = fs.readdirSync(__dirname).filter((f) => /^\d\d\.md$/.test(f)).sort().map((f) => /^# (\S+) /.exec(fs.readFileSync(path.join(__dirname, f), 'utf8'))[1]);
assert.deepStrictEqual(ids, L.CURSOS.fundamentos.caps);
console.log('fundamentos: ' + n + ' contas conferidas');
