'use strict';
/* Recalcula as contas do curso. Valores de dados públicos ficam fixos aqui (consulta de 22/12/2026); só curso-casos-b3 é lido. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const B3 = require('../../dados-publicos/curso-casos-b3.json').ativos, G = require('./graficos.cjs');
const TXT = {};
for (let i = 1; i <= 12; i++) TXT[i] = fs.readFileSync(path.join(__dirname, String(i).padStart(2, '0') + '.md'), 'utf8');
const br = (v, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
let n = 0; const FALTAS = [];
/* o valor calculado, formatado, precisa aparecer no capítulo */
const tem = (cap, ...s) => { for (const x of s) { n++; if (!TXT[cap].includes(x)) FALTAS.push('cap ' + cap + ': ' + x); } };
const conta = (cap, v, d = 2) => tem(cap, br(v, d));
const perto = (a, b, tol = 0.051) => { n++; assert.ok(Math.abs(a - b) <= tol, a + ' != ' + b); };
const fva = (p, i, m) => (p * ((1 + i) ** m - 1)) / i;
const real = (a, b) => ((1 + a / 100) / (1 + b / 100) - 1) * 100;

// 1
conta(1, 10000 * 1.01 ** 12); conta(1, 10000 * 1.01 ** 12 - 11200);
conta(1, (1.14 ** (1 / 12) - 1) * 100, 4); conta(1, (1.01 ** 12 - 1) * 100);
for (const t of [6, 10, 14]) { conta(1, ((1 + t / 100) ** (1 / 12) - 1) * 100, 4); conta(1, Math.log(2) / Math.log(1 + t / 100), 1); }
conta(1, -real(4.44, 10.06)); conta(1, real(14.33, 4.26)); conta(1, 14.33 * 0.825); conta(1, real(14.33 * 0.825, 4.26));
for (const m of [120, 240, 360]) conta(1, Math.round(fva(500, 0.005, m)), 0);
assert.ok(1 - 180000 / fva(500, 0.005, 360) > 0.6);
conta(1, Math.round(2000 * 1.12 ** 12), 0); conta(1, 8000 * 1.011 ** 6); conta(1, 1.011 ** 6, 5);
conta(1, real(12, 5)); conta(1, (100 * (1 - 1.009 ** -12)) / 0.009); conta(1, (100 * (1 - 1.009 ** -12)) / 0.009 - 1104);
conta(1, (1.0095 ** 12 - 1) * 100); conta(1, 14 * 0.825); conta(1, 5000 * 1.01 ** 24); conta(1, real(10.89, 4.83));
conta(1, fva(500, 0.005, 240) - 120000 > 111019 ? 111020 : 0, 0); conta(1, real(9 * 0.85, 6));

// 2
const pu = (t, a) => 1000 / (1 + t) ** a;
for (const t of [0.13, 0.14, 0.15]) conta(2, pu(t, 3));
conta(2, (pu(0.13, 3) / pu(0.14, 3) - 1) * 100); conta(2, -(pu(0.15, 3) / pu(0.14, 3) - 1) * 100);
const fl = [100, 100, 1100], vp = fl.map((f, i) => f / 1.12 ** (i + 1)), preco = vp.reduce((a, b) => a + b), soma = vp.reduce((a, v, i) => a + Math.round(v * 100) / 100 * (i + 1), 0), dur = soma / preco;
vp.forEach((v) => conta(2, v)); conta(2, preco); conta(2, soma); conta(2, dur); conta(2, dur / 1.12);
const p13 = fl.reduce((a, f, i) => a + f / 1.13 ** (i + 1), 0); conta(2, p13); conta(2, (1 - p13 / preco) * 100);
perto(20 / 1.07, 19, 0.4); conta(2, pu(0.13, 2)); conta(2, pu(0.11, 1)); conta(2, (pu(0.11, 1) / pu(0.13, 2) - 1) * 100);
conta(2, pu(0.12, 5)); conta(2, pu(0.11, 5)); conta(2, (pu(0.11, 5) / pu(0.12, 5) - 1) * 100);

// 3 (Tesouro IPCA+, data base 18/12/2026)
for (const [c, v] of [[4083.98, 4068.96], [2640.67, 2613.47], [954.72, 928.97]]) { conta(3, c); conta(3, v); conta(3, (1 - v / c) * 100); }
conta(3, 2640.67 - 2613.47); conta(3, 4083.98 - 4068.96); conta(3, 2640.67 / 2);
perto(-G['td-queda'].s[0][1][0], 2, 0.3); perto(-G['td-queda'].s[0][1][5], 20, 0.5);
perto((50000 - 10000) * 0.002, 80); perto(50000 * 0.002, 100); perto(1400 * 0.175, 245); perto(11400 - 245, 11155);
perto(100 * (1 - 0.66) * (1 - 0.225), 26.35, 0.001); perto((25000 - 10000) * 0.002, 30); perto(500 * 0.15, 75); perto(8000 * 0.002, 16);
tem(3, 'R$ 80 por ano', 'R$ 100', 'R$ 245,00', 'R$ 11.155,00', 'R$ 26,35', 'R$ 30.', 'R$ 75.', 'R$ 16 por ano');

// 4
for (const a of [22.5, 20, 17.5, 15]) conta(4, 90 / (1 - a / 100), 1);
conta(4, (1.085 / 1.0742 - 1) * 100); perto(2 * 0.6, 1.2); conta(4, 88 / 0.825, 1); conta(4, 230000 * 1.14 - 250000, 0);
conta(4, Math.floor(250000 / 1.14), 0); conta(4, (1.09 / 1.0742 - 1) * 100); perto(3 * 0.7, 2.1); perto(100 / 8, 12.5);

// 5 (cotações e pagamentos de 22/12/2026)
const knip = [0.7, 0.7, 0.65, 1.05, 1.1, 1.25, 1.12, 0.95, 0.65, 0.6, 0.71, 1.0], hglg = [1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.17, 1.17, 1.17, 1.17, 1.17];
assert.deepEqual(G['fii-rendimentos'].s.map((s) => s[1]), [knip, hglg]);
const s12 = (v) => v.reduce((a, b) => a + b);
conta(5, (1.17 / 147) * 100, 3); conta(5, s12(hglg)); conta(5, (s12(hglg) / 147) * 100); conta(5, s12(knip)); conta(5, (s12(knip) / 88.8) * 100);
conta(5, 147 / 166.9082); conta(5, 103.26 / 149.886); conta(5, 147 / 1.17, 1);
tem(5, '126 cotas', '91 cotas', '89 cotas', '148 cotas', '102 cotas', '96 cotas', '110 cotas', '121 cotas', '855 cotas', '141 cotas');
assert.deepEqual([147 / 1.17, 8.59 / 0.095, 88.8, 88.8 / 0.6, 88.8 / (s12(knip) / 12), 87.82 / 0.92, 87.82 / 0.8, 101.48 / 0.84, 1000 / 1.17, 154.4 / 1.1].map(Math.ceil), [126, 91, 89, 148, 102, 96, 110, 121, 855, 141]);
conta(5, 126 * 147); conta(5, 126 * 1.17); conta(5, 91 * 8.59); conta(5, s12(knip) / 12, 3);
conta(5, 1450 / 15); conta(5, (0.84 / 101.48) * 100, 3); conta(5, 121 * 101.48); conta(5, -(0.8 / 0.92 - 1) * 100, 1); conta(5, 855 * 147, 0);

// 6 (B3)
const rets = (t, ano) => B3[t].slice(1).map((x, i) => [x[0], x[4] / B3[t][i][4] - 1]).filter((x) => x[0].startsWith(ano));
const vol = (t) => { const r = rets(t, '2026').map((x) => x[1]), m = s12(r) / r.length; return Math.sqrt((s12(r.map((v) => (v - m) ** 2)) / (r.length - 1)) * 252) * 100; };
const queda = (t) => { let mx = 0, dd = 0; for (const x of B3[t]) { if (x[0] > '20261221') break; mx = Math.max(mx, x[4]); dd = Math.min(dd, x[4] / mx - 1); } return dd * 100; };
G['etf-vol'].x.forEach((t, i) => { perto(vol(t), G['etf-vol'].s[0][1][i]); perto(queda(t), G['etf-queda'].s[0][1][i]); });
conta(6, vol('BOVA11'), 1);
const corr = (a, b) => { const mb = new Map(rets(b, '202')), p = rets(a, '202').filter((x) => mb.has(x[0])).map((x) => [x[1], mb.get(x[0])]), mx = s12(p.map((q) => q[0])) / p.length, my = s12(p.map((q) => q[1])) / p.length; return s12(p.map(([x, y]) => (x - mx) * (y - my))) / Math.sqrt(s12(p.map(([x]) => (x - mx) ** 2)) * s12(p.map(([, y]) => (y - my) ** 2))); };
conta(6, corr('ITUB4', 'BOVA11')); conta(6, corr('WEGE3', 'BOVA11'));
const cart = (k) => 30 * Math.sqrt(1 / k + (1 - 1 / k) * 0.35);
for (const k of [1, 5, 10, 30]) tem(6, br(cart(k), 1) + '%');
conta(6, 30 * Math.sqrt(0.35), 1); tem(6, 'R$ 257 mil', 'R$ 216 mil'); perto(100 * 1.099 ** 10, 257, 0.5); perto(100 * 1.08 ** 10, 216, 0.5);
conta(6, (200 * 5.6759) / 10); conta(6, (1.1 * 0.95 - 1) * 100, 1); perto(cart(4) / 30 * 30, 21.5); perto(40 * 0.5, 20); perto((50 * 5.6) / 4, 70, 0.001); conta(6, -(1.05 * 0.95 - 1) * 100); conta(6, (0.92 * 1.1 - 1) * 100, 1); perto(90 * 1.1, 99, 0.001); perto(80 * 1.2, 96, 0.001);

// 7
conta(7, 6 / 0.09); conta(7, 6 / 0.07); conta(7, (6 / 0.07 / (6 / 0.09) - 1) * 100, 1); conta(7, real(14.01, 7.47));
const bAno = (ini, fim) => (fim / ini - 1) * 100, fecha = (t, d) => B3[t].filter((x) => x[0] <= d).at(-1)[4];
const bova = [bAno(B3.BOVA11[0][4], fecha('BOVA11', '20241231')), bAno(fecha('BOVA11', '20241231'), fecha('BOVA11', '20251231')), bAno(fecha('BOVA11', '20251231'), fecha('BOVA11', '20261221'))];
bova.forEach((v, i) => { perto(v, G['juro-bova'].s[0][1][i]); conta(7, Math.abs(v), 1); });
[15.67 - 10.16, 13.6 - 15.67, 14.01 - 13.6].forEach((v, i) => perto(v, G['juro-bova'].s[1][1][i], 0.001));
perto(4.98 - 4.81, 0.17, 0.001); perto(10 / 0.08, 125, 0.001); perto(10 / 0.1, 100, 0.001); conta(7, real(13, 7)); conta(7, 1 / 0.009); conta(7, 1 / 0.011); conta(7, (1 - 0.009 / 0.011) * 100, 1); perto(5 / 0.1, 50, 0.001); conta(7, real(14, 7.5));

// 8
conta(8, 5.6759, 4); conta(8, (5.6759 * 1.1365) / 1.0414); conta(8, 5.6759 * 10000, 0); perto(100 - 57.6 - 13.6 - 11.9, 16.9, 0.001);
perto(9.1 + 4.2 + 3.6, 16.9, 0.001); perto(8 * 10 * 2, 160, 0.001); perto(5675.9 * 0.01, 57, 0.5);
for (const [a, c, t] of G['dolar-composicao'].x.map((_, i) => G['dolar-composicao'].s.map((s) => s[1][i]))) perto(((1 + a / 100) * (1 + c / 100) - 1) * 100, t, 0.001);
conta(8, (0.9 * 5.68 / 5 - 1) * 100); conta(8, (5.5 * 1.12) / 1.04, 3); perto(7 * 10 * 3, 210, 0.001); perto(1.12 * 0.9 - 1, 0.008, 1e-9); perto(25 * 10 * 2, 500, 0.001);

// 9
const no26 = (t) => bAno(fecha(t, '20251231'), fecha(t, '20261221'));
G['com-acoes'].x.forEach((t, i) => perto(no26(t), G['com-acoes'].s[0][1][i]));
conta(9, no26('PETR4'), 1); conta(9, -no26('VALE3'), 1); conta(9, corr('GGBR4', 'BOVA11'));
const sem = (d) => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6))); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
G['com-brent-petr'].x.forEach((r, i) => { const u = B3.PETR4.filter((x) => x[0] >= '20260101' && sem(x[0]) === +r.slice(1)).at(-1); perto(bAno(fecha('PETR4', '20251231'), u[4]), G['com-brent-petr'].s[1][1][i]); });
let pr = 0; for (const k of [7, 8, 9, 10]) { let c = 1; for (let i = 0; i < k; i++) c = (c * (10 - i)) / (i + 1); pr += c / 1024; } perto(pr * 100, 17, 0.3);
perto(60 / 100 - 1, -0.4, 1e-9); perto(0.88 * 1.08, 0.9504, 1e-9); conta(9, (60 / 58.8 - 1) * 100); conta(9, -(100 / 102 - 1) * 100); perto((80 / 81.2 - 1) * 100, -1.5, 0.05);

// 10
conta(10, (41.57 * 2) / 5.6759); assert.equal(fecha('PETR4', '20261221'), 41.57); assert.equal(fecha('VALE3', '20261221'), 55.75);
const s = B3.BOVA11.filter((x) => x[0] <= '20261221'), i26 = s.findIndex((x) => x[0] === '20261026'), ab = s[i26][1], ant = s[i26 - 1][4];
conta(10, ab); conta(10, ant); conta(10, (1 - ab / ant) * 100, 1); conta(10, s[i26][4]);
assert.ok((ant - ab) / (ant - 200) > 19); perto(100 * (ant - 200), 169, 0.5); assert.ok(100 * (ant - ab) > 3000); perto((s[i26][4] / ab - 1) * 100, 2, 0.05);
const gaps = s.slice(1).map((x, i) => [x[1] / s[i][4] - 1, x[4] / x[1] - 1]).filter((g) => Math.abs(g[0]) > 0.01);
const alta = gaps.filter((g) => g[0] > 0), baixa = gaps.filter((g) => g[0] < 0), cont = (v) => v.filter((g) => g[0] * g[1] > 0).length;
assert.deepEqual(G['adr-gap-stats'].s.map((q) => q[1]), [[alta.length, baixa.length], [cont(alta), cont(baixa)]]);
tem(10, s.length - 1 + ' pregões', gaps.length + ' aberturas', 'em ' + cont(gaps) + ' casos, e não em ' + (gaps.length - cont(gaps)), Math.round((cont(gaps) / gaps.length) * 100) + '%');
conta(10, 7 * 5.7); conta(10, (0.98 * 1.03 - 1) * 100, 1); conta(10, (42 / 41 - 1) * 100); conta(10, -(1.02 * 0.98 - 1) * 100); conta(10, 55.75 / 5.6759); conta(10, 4.5 * 5.6);
perto(200 / (200 * 0.2), 5, 0.001); perto(Math.floor(200 / (500 * 0.2)), 2, 0.001); perto(120 / (300 * 0.2), 2, 0.001);

// 11 (CDI mensal do Banco Central)
const CDI = [0.97, 0.8, 0.83, 0.89, 0.83, 0.79, 0.91, 0.87, 0.84, 0.93, 0.79, 0.93, 1.01, 0.99, 0.96, 1.06, 1.14, 1.1, 1.28, 1.16, 1.22, 1.28, 1.05, 1.22, 1.16, 1.0, 1.21, 1.09, 1.07, 1.12, 1.22, 1.09, 1.08, 1.07, 0.97, 0.71];
const mes = new Map(); for (const x of s) mes.set(x[0].slice(0, 6), x[4]);
const px = [s[0][4], ...mes.values()]; assert.equal(px.length, 37);
function sim(peso, modo) {
  let a = 1e5 * (1 - peso), b = 1e5 * peso, mx = 1e5, dd = 0, k = 0; const v = [100], w = [peso * 100];
  CDI.forEach((c, i) => { a *= 1 + c / 100; b *= px[i + 1] / px[i]; const t = a + b; if ((modo === 'ano' && i % 12 === 11) || (modo === 'faixa' && Math.abs(b / t - peso) > 0.05)) { a = t * (1 - peso); b = t * peso; k++; } mx = Math.max(mx, t); dd = Math.min(dd, t / mx - 1); if (i % 3 === 2) { v.push(t / 1000); w.push((b / (a + b)) * 100); } });
  return { fim: Math.round(a + b), dd: -dd * 100, k, v, w, peso: (b / (a + b)) * 100 };
}
const cdi = sim(0), bv = sim(1), par = sim(0.5), an = sim(0.5, 'ano'), fx = sim(0.5, 'faixa');
for (const q of [cdi, bv, par, an]) conta(11, q.fim, 0);
for (const q of [bv, par, an]) conta(11, q.dd, 1);
assert.equal(an.k, 3); assert.equal(fx.k, 0); conta(11, an.fim - par.fim, 0); conta(11, par.peso, 1);
[cdi, bv, an].forEach((q, j) => q.v.forEach((v, i) => perto(v, G['reb-simulacao'].s[j][1][i], 0.06)));
par.w.forEach((v, i) => perto(v, G['reb-pesos'].s[0][1][i]));
perto(100 * 1.4 * 0.5 + 50, 120, 0.001); perto(70 * 0.7 + 50, 99, 0.001); perto(60 * 0.7 + 60, 102, 0.001);
for (const [rv, q] of [[0.2, 8], [0.4, 16], [0.7, 28]]) perto(rv * 40, q, 0.001);
perto(72 + 30 + 18, 120, 0.001); conta(11, (72 / 126) * 100, 1); conta(11, (2 / 3) * 100, 1);

// 12
assert.ok(fva(1000, 0.009, 20) >= 21000 && fva(1000, 0.009, 19) < 21000);
const pmt = (f, i, m) => (f * i) / ((1 + i) ** m - 1);
conta(12, pmt(100000, 0.004, 120)); conta(12, pmt(100000, 0.004, 240)); conta(12, 1.004 ** 36, 5); conta(12, pmt(30000, 0.004, 36));
G['plano-aportes'].s[0][1].forEach((v, i) => perto(v, pmt(100000, 0.004, 60 * (i + 1)), 0.6));
perto(3000 / 0.0035 / 1000, 857, 0.5); perto(3000 / 0.005, 600000, 1); conta(12, (3500 / 26000) * 100); conta(12, (6 / 55) * 100, 1);
perto(19200 - 4000, 15200, 0.001); assert.equal(Math.ceil(15200 / 1500), 11); assert.equal(Math.ceil(12400 / 800), 16);

// revisão v1690
const eq = (p, du, ir, t = 0) => { const d = 1.1365 ** (1 / 252) - 1, L = ((1 + (p / 100) * d) ** du - 1) * (1 - t); return (((1 + L / (1 - ir)) ** (1 / du) - 1) / d) * 100; };
const mk = (1.005 ** 12 + 0.01) ** (1 / 12) - 1;
for (const v of [fva(500, 0.005, 60), fva(550, 0.005, 60), fva(500, mk, 60), fva(500, mk, 360), fva(550, 0.005, 360)]) conta(1, v, 0);
conta(1, real(13, 5)); conta(1, real(13, 9)); conta(1, (1 - Math.sqrt(1.5 * 0.6)) * 100); perto(0.8 * 1.25, 1, 1e-9);
perto((1 - (1.001 / 1.003) ** 5) * 100, 1, 0.02); perto((1 - (1.02 / 1.04) ** 5) * 100, 9.25, 0.01);
const D20 = 20 / 1.07, C20 = 420 / 1.07 ** 2; conta(2, D20); conta(2, C20, 1);
for (const x of [1, 3, -3]) { conta(2, Math.abs(D20 * x)); conta(2, Math.abs(-D20 * x + (0.5 * C20 * x * x) / 100)); conta(2, Math.abs(((1.07 / (1.07 + x / 100)) ** 20 - 1) * 100)); }
const acum = (y, T) => fl.reduce((a, f, i) => a + f * (1 + y) ** (T - i - 1), 0); for (const y of [0.1, 0.12, 0.14]) for (const T of [1, 2.7287, 3]) conta(2, acum(y, T));
perto(-20 + 2.4, -17.6, 1e-9);
[2.81, 4.44, 11.83, 12.38, 15.36, 14.33].forEach((v) => tem(2, br(v) + '%')); assert.deepEqual(G['rf-pre-historico'].s[0][1], [4.54, 2.81, 11.83, 12.93, 9.91, 15.36]);
const anosAte = (v) => (Date.parse(v) - Date.parse('2026-12-18')) / 315576e5, n35 = anosAte('2035-05-15'); conta(3, n35); conta(3, (1.0742 ** (n35 / (n35 - 1)) - 1) * 100);
const folga = G['td-colchao'].s[0][1]; perto(folga[2], 1.04, 0.001); perto(folga[5], 0.33, 0.001); assert.ok(folga[0] > 5); conta(3, Math.round(50000 * 1.05 ** 10), 0); conta(3, (1.07 ** 1.25 - 1) * 100); perto((1.07 ** 1.25 - 1) * 100 - 7, 1.83, 0.005);
for (const a of [22.5, 20, 17.5, 15]) tem(4, br(85.5 / (1 - a / 100), 1) + '%');
tem(4, br(eq(90, 756, 0.15), 1) + '%', br(eq(88, 345, 0.175), 1) + '%'); conta(4, (92 * 0.95) / 0.8);
const nomT = 1.05 * 1.0742 - 1, liqT = ((1 + ((1 + nomT) ** 8 - 1) * 0.85) ** (1 / 8) / 1.05 - 1) * 100; conta(4, liqT); conta(4, (1.065 / (1 + liqT / 100) - 1) * 100);
conta(4, 0.95 * 1150 + 0.05 * 460); perto(1115.5 / 1000, 1.1155, 1e-9); conta(4, (1 - 0.98 ** 5) * 100, 1); conta(4, (1 - 0.98 ** 10) * 100, 1); conta(4, 400 / 90, 1);
conta(5, (5.4 / 70) * 100); perto(1 - 0.3 - 0.05, 0.65, 1e-9); assert.equal(Math.ceil(100 / 0.6), 167); perto(0.8 * 0.75 - 0.04, 0.56, 1e-9); perto(0.56 / 0.8, 0.7, 1e-9); perto(0.5 * 0.05, 0.025, 1e-9);
const corrAno = (a, b, y) => { const mb = new Map(rets(b, y)), p = rets(a, y).map((x) => [x[1], mb.get(x[0])]).filter((q) => q[1] !== undefined), mx = s12(p.map((q) => q[0])) / p.length, my = s12(p.map((q) => q[1])) / p.length; return s12(p.map(([x, z]) => (x - mx) * (z - my))) / Math.sqrt(s12(p.map(([x]) => (x - mx) ** 2)) * s12(p.map(([, z]) => (z - my) ** 2))); };
for (const y of ['2024', '2025', '2026']) conta(6, corrAno('ITUB4', 'BOVA11', y)); perto(corrAno('GGBR4', 'BOVA11', '2026'), 0.35, 0.005);
perto(5 * 0.1 + 0.8, 1.3, 1e-9); perto(5 * 0.3 + 0.05, 1.55, 1e-9); conta(6, 0.75 / 0.2); perto(10000 * 0.021, 210, 0.001); perto(2 * 0.2 + 0.6, 1, 1e-9); perto(2 * 0.4 + 0.1, 0.9, 1e-9);
conta(7, ((1.1401 ** 5 / 1.1353) ** 0.25 - 1) * 100); perto(80 * (1.07 / 1.02) ** 10, 129, 0.5); perto(80 * (1.03 / 1.02) ** 10, 88, 0.5); perto(80 * (1.07 / 1.02 - 1), 3.9); conta(7, (60 * 1.05) / 1.03, 1);
conta(8, (1.1365 / 1.0414 - 1) * 100); conta(8, (1.05 / 1.03 - 1) * 100); conta(8, 5.6759 * (1.05 / 1.03) ** 10); conta(8, (1.13 / 1.04 - 1) * 100);
conta(9, 88 * 5.4); conta(9, 88 * 5.4 - 300); conta(9, (1 - (88 * 5.4 - 300) / 200) * 100, 1); perto((1 - (1 - pr) ** 12) * 100, 90, 0.5); perto(1 - pr, 0.828, 0.0005); perto(50 / 4, 12.5, 1e-9); perto(36 / 3, 12, 1e-9);
conta(10, 201.69 * 0.162); assert.equal(Math.floor(500 / (201.69 * 0.162)), 15); perto(Math.sqrt(74) / 2, 4.3); perto((37 - 30) / (Math.sqrt(74) / 2), 1.6); perto(300 / 4, 75, 1e-9);
for (const k of [1, 4, 9]) { conta(11, Math.round(261 / Math.sqrt(k)) / 10, 1); conta(11, 26.1 * Math.sqrt(k), 1); } perto((1 / 0.6 - 1) * 100, 66.7);
const saca = (v) => v.reduce((a, q) => (a - 36) * (1 + q / 100), 600), ruim = saca([-20, -10, 15, 15, 15]), bom = saca([15, 15, 15, -10, -20]); conta(12, ruim, 1); conta(12, bom, 1); perto(bom - ruim, 74, 0.5); perto((5000 * 12 * 35) / 1e6, 2.1, 1e-9);
perto(1000 * 1.5 * 0.6, 900, 0.001); perto((90 * 0.95) / 0.8, 106.9); perto((80 * 1.07) / 1.02, 83.9);

// provas
const P = fs.readFileSync(path.join(__dirname, 'provas.md'), 'utf8');
const q = P.split(/^\? /m).slice(1).map((b) => b.split('\n').filter((l) => /^[*-] /.test(l)));
assert.equal(q.length, 36); const pos = [0, 0, 0, 0];
for (const o of q) { assert.equal(o.length, 4); assert.equal(o.filter((l) => l[0] === '*').length, 1); pos[o.findIndex((l) => l[0] === '*')]++; }
assert.ok(Math.min(...pos) >= 5, 'posições ' + pos);
perto((1.01 ** 12 - 1) * 100, 12.68, 0.005); perto(real(10, 6), 3.77, 0.005); perto(6 / 1.08, 5.56, 0.005); perto(90 / 0.85, 105.9); assert.equal(Math.ceil(96 / 0.9), 107);
perto((1.06 * 0.94 - 1) * 100, -0.36, 0.005); perto(8 / 0.08, 100, 0.001); perto((28 / 20 - 1) * 100, 40, 0.001); perto((16 * 5.5) / 2, 44, 0.001); perto(200 * 0.35, 70, 0.001); perto(real(8, 6.5), 1.41, 0.005); perto((1.03 * 0.97 - 1) * 100, -0.09, 0.005);

let longas = 0; for (const o of q) { const c = o.find((l) => l[0] === '*').length; if (o.every((l) => l[0] === '*' || l.length < c)) longas++; }
assert.ok(longas <= 9, 'certas mais longas: ' + longas);
assert.deepEqual(FALTAS, []);
console.log('ok:', n, 'conferências; posições das certas', pos.join('/'), '; certas mais longas', longas);
