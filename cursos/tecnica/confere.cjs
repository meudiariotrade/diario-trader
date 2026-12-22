'use strict';
/* Curso de Análise técnica: refaz as contas sobre dados-publicos/curso-casos-b3.json (só pregões de 2024 e 2025)
 * e confere cada número citado nos capítulos. graficos.cjs usa as mesmas funções.
 * Uso: node cursos/tecnica/confere.cjs */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const RAIZ = path.join(__dirname, '..', '..'), L = require(path.join(RAIZ, 'src/studies/curso-leitor-v1686.js'));
const BRUTO = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos/curso-casos-b3.json'), 'utf8')).ativos).map(([t, v]) => [t, v.filter((x) => x[0] < '20260101')]));
/* Bonificação não é queda: preços anteriores à data ex são divididos pelo fator (o volume é multiplicado).
 * Dividendos NÃO são ajustados, a não ser onde o texto avisa (VALE3). */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(BRUTO).map(([t, v]) => [t, v.map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, k] of EVENTOS[t] || []) if (d < ex) f *= k; return [d, o / f, h / f, l / f, c / f, q * f]; })]));

const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const mediana = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const ix = (t, d) => { const i = D[t].findIndex((x) => x[0] === d); assert.ok(i >= 0, t + ' ' + d); return i; };
const dia = (t, d) => BRUTO[t].find((x) => x[0] === d);
const faixa = (v) => v.map((x, i) => (i ? Math.max(x[2], v[i - 1][4]) - Math.min(x[3], v[i - 1][4]) : x[2] - x[3]));
const atr = (t, d, n = 14) => { const i = ix(t, d); return media(faixa(BRUTO[t]).slice(i - n + 1, i + 1)); };

/* ---------- medições do curso ---------- */
function rompimentos() {
  const r = [];
  for (const [t, v] of Object.entries(D)) {
    const c = v.map((x) => x[4]); let ult = -99;
    for (let i = 40; i < v.length - 20; i++) {
      const h = Math.max(...v.slice(i - 40, i).map((x) => x[2]));
      if (c[i] > h && i - ult > 20) { ult = i; r.push({ t, d: v[i][0], volta: v.slice(i + 1, i + 21).some((x) => x[3] <= h), falha: c.slice(i + 1, i + 6).some((x) => x < h), alta: c[i + 20] > c[i], forte: v[i][5] / media(v.slice(i - 20, i).map((x) => x[5])) >= 1.5 }); }
    }
  }
  return r;
}
/** Em qualquer dia, com que frequência o fechamento estava mais alto k pregões depois. */
function base(k, ini) { let n = 0, s = 0; for (const v of Object.values(D)) for (let i = ini; i < v.length - k; i++) { n++; s += v[i + k][4] > v[i][4]; } return { n, p: s / n }; }
function rsiExtremos() {
  const ob = [], os = [];
  for (const v of Object.values(D)) { const c = v.map((x) => x[4]), r = L.rsi(c); for (let i = 20; i < v.length - 10; i++) { if (r[i - 1] && r[i] > 70 && r[i - 1] <= 70) ob.push(c[i + 10] / c[i] - 1); if (r[i - 1] && r[i] < 30 && r[i - 1] >= 30) os.push(c[i + 10] / c[i] - 1); } }
  return { ob, os };
}
/** Compra no fechamento acima da média de 20, sai no fechamento abaixo. dias = fechamentos seguidos exigidos. */
function cruzamento(dias = 1) {
  const ops = [], ativo = {};
  for (const [t, v] of Object.entries(D)) {
    const c = v.map((x) => x[4]), m = L.media(c, 20), lado = (i, s) => (s > 0 ? c[i] > m[i] : c[i] < m[i]); let p = null; ativo[t] = { n: 0, soma: 0, segurar: c.at(-1) / c[20] - 1 };
    for (let i = 19 + dias; i < c.length; i++) {
      const seg = (s) => Array.from({ length: dias }, (_, j) => lado(i - j, s)).every(Boolean);
      if (p === null && seg(1) && !(c[i - dias] > m[i - dias])) p = c[i];
      else if (p !== null && seg(-1)) { const r = c[i] / p - 1; ops.push(r); ativo[t].n++; ativo[t].soma += r; p = null; }
    }
  }
  const g = ops.filter((x) => x > 0), q = ops.filter((x) => x <= 0);
  return { n: ops.length, g: g.length, ganho: media(g), perda: media(q), media: media(ops), ativo };
}
function afastamento() { const r = {}; for (const [t, v] of Object.entries(D)) { const c = v.map((x) => x[4]), m = L.media(c, 20), a = c.map((x, i) => (m[i] === null ? 0 : x / m[i] - 1)); r[t] = [Math.min(...a), Math.max(...a)]; } return r; }
/** Primeiro dia com fechamento 2,5 ATR acima da média de 20 (um caso a cada 20 pregões) e o que veio nos 20 seguintes. */
function elastico(lim = 2.5) {
  const r = [];
  for (const v of Object.values(D)) {
    const c = v.map((x) => x[4]), m = L.media(c, 20), a = L.media(faixa(v), 14); let ult = -99;
    for (let i = 20; i < v.length - 20; i++) if ((c[i] - m[i]) / a[i] >= lim && i - ult > 20) { ult = i; let k = -1; for (let j = i + 1; j <= i + 20; j++) if (v[j][3] <= m[j]) { k = j; break; } r.push({ tocou: k > 0, dif: k > 0 ? m[k] / c[i] - 1 : null, alta10: c[i + 10] > c[i] }); }
  }
  return r;
}
/** Topos e fundos alternados pela regra dos n vizinhos. */
function pivos(v, n) {
  const p = [], z = [];
  for (let i = n; i < v.length - n; i++) { const w = v.slice(i - n, i + n + 1); if (w.every((x, j) => j === n || x[2] < v[i][2])) p.push([i, 1, v[i][2]]); if (w.every((x, j) => j === n || x[3] > v[i][3])) p.push([i, -1, v[i][3]]); }
  for (const q of p) { const u = z.at(-1); if (u && u[1] === q[1]) { if ((q[2] - u[2]) * q[1] > 0) z[z.length - 1] = q; } else z.push(q); }
  return z;
}
function correcoes(n = 5) { const r = []; for (const v of Object.values(D)) { const z = pivos(v, n); for (let i = 2; i < z.length; i++) r.push((z[i - 1][2] - z[i][2]) / (z[i - 1][2] - z[i - 2][2])); } return r; }
const FIB = [0.382, 0.5, 0.618, 0.786];
const perto = (rs, tol, desloca = 0) => rs.filter((r) => FIB.some((l) => Math.abs(r - l - desloca) <= tol)).length;
const DESLOCA = [-0.08, -0.07, -0.06, -0.05, 0.05, 0.06, 0.07, 0.08];
const FAIXAS = [[0, 0.382], [0.382, 0.5], [0.5, 0.618], [0.618, 0.786], [0.786, 1]];
const profundidade = () => { const rs = correcoes().filter((r) => r > 0 && r < 1); return FAIXAS.map(([a, b]) => rs.filter((r) => r >= a && r < b).length); };
/** Pivôs de alta (n = 3) acionados depois da confirmação de C: alvo de 100% ou stop abaixo de C, o que vier antes. No mesmo dia, conta o stop. */
function pivosAcionados(n = 3) {
  const r = [];
  for (const [t, v] of Object.entries(D)) {
    const z = pivos(v, n);
    for (let i = 2; i < z.length; i++) {
      const [A, B, C] = [z[i - 2], z[i - 1], z[i]]; if (B[1] !== 1 || C[2] <= A[2]) continue; let e = -1;
      for (let j = C[0] + 1; j < v.length; j++) { if (v[j][3] < C[2]) break; if (v[j][2] > B[2]) { e = j; break; } }
      if (e < 0 || e <= C[0] + n) continue;
      const px = Math.max(v[e][1], B[2] + 0.01), st = C[2] - 0.01, alvo = C[2] + B[2] - A[2]; let fim = 'aberto';
      for (let j = e; j < v.length; j++) { if (v[j][3] <= st) { fim = 'stop'; break; } if (v[j][2] >= alvo) { fim = 'alvo'; break; } }
      r.push({ t, d: v[e][0], funda: (B[2] - C[2]) / (B[2] - A[2]) >= 0.5, paga: (alvo - px) / (px - st), fim });
    }
  }
  return r;
}
/** Reta que sai do fundo de 09/04/2025 e sobe u reais por pregão. */
function leque(u, ate = '20251230') { const v = D.BOVA11, i0 = ix('BOVA11', '20250409'), i1 = ix('BOVA11', ate); return v.slice(i0, i1 + 1).map((x, k) => ({ d: x[0], c: x[4], l: 120.06 + u * k })); }

module.exports = { profundidade, leque };
if (require.main !== module) return;

/* ---------- conferência ---------- */
let contas = 0; const TXT = {};
const ler = (f) => (TXT[f] ??= fs.readFileSync(path.join(__dirname, f), 'utf8'));
const tem = (f, ...s) => { for (const x of s) { contas++; assert.ok(ler(f).includes(x), f + ' não traz: ' + x); } };
const ig = (a, b, t = 0.0051) => { contas++; assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b); };
const eq = (a, b) => { contas++; assert.deepStrictEqual(a, b); };
const p1 = (x) => Math.round(x * 1000) / 10, p0 = (x) => Math.round(x * 100);
if (process.argv.includes('--mostra')) {
  const r = correcoes(), d = r.filter((x) => x > 0 && x < 1); console.log('correções', r.length, 'abaixo de 100%', d.length, 'mediana', mediana(d), 'passaram de 50%', r.filter((x) => x >= 0.5).length, 'chegaram a 100%', r.filter((x) => x >= 1).length, profundidade());
  console.log(elastico().length, cruzamento(2), base(10, 20), base(20, 40));
}

/* Capítulo 1 */
const B = (d) => dia('BOVA11', d), G17 = dia('GGBR4', '20240417'), G18 = dia('GGBR4', '20240418');
eq([B('20240617')[3], B('20240828')[2], B('20250114')[3], B('20250327')[2], B('20250409')[3], B('20250424')[4], B('20250513')[4], B('20251205')[2]], [115.23, 133.78, 115.26, 130.59, 120.06, 131.38, 135.61, 161.74]);
eq(BRUTO.BOVA11.find((x) => x[0] > '20250409' && x[4] > 130.59)[0], '20250424'); ig(161.74 / 120.06 - 1, 0.347, 0.0005); ig((130.59 - 120.06) / 15.33, 0.687, 0.0005);
eq([G17[4], G18[4]], [22.51, 18.77]); ig(1 - 18.77 / 22.51, 0.166, 0.0005); ig(18.77 * 1.2, 22.52); ig(31.9 / 1.1, 29); ig(33 / 1.1, 30); ig(3.6 / 9, 0.4); ig(42 / 60, 0.7);
/* Capítulo 2 */
eq([B('20250408').slice(2, 4), B('20250409').slice(1, 5), B('20250410').slice(2, 4)], [[124.68, 120.49], [120.4, 125.78, 120.06, 124.55], [124.59, 121.93]]); assert.ok(B('20250407')[2] > 124.68 && B('20250407')[3] > 120.49);
eq(pivos(D.BOVA11, 2).some((x) => x[0] === ix('BOVA11', '20250409') && x[1] === -1), true); eq(D.BOVA11[ix('BOVA11', '20250409') + 2][0], '20250411');
{ const [, , h, l, c] = B('20251205'), P = (h + l + c) / 3; ig(P, 156.55); ig(2 * P - l, 159.37); ig(2 * P - h, 151.36); ig(P + (h - l), 164.56); ig(P - (h - l), 148.54); eq(B('20251208').slice(2, 5), [156.07, 154.3, 155.25]); }
ig(410 * 0.2, 82); eq(Math.floor(250 / 82), 3); ig(660 * 0.2, 132); eq(Math.floor(250 / 132), 1); ig(16310 / 3, 5436.67); ig(2 * 16310 / 3 - 5418, 5455.33); ig(2 * 16310 / 3 - 5462, 5411.33); ig(2 * 292 / 3 - 94, 100.67); ig(2 * 292 / 3 - 100, 94.67);
/* Capítulo 3 */
const R = rompimentos(), conta = (v, k) => v.filter((x) => x[k]).length, f1 = R.filter((x) => x.forte), f0 = R.filter((x) => !x.forte), b20 = base(20, 40), b10 = base(10, 20);
eq([R.length, conta(R, 'volta'), conta(R, 'falha'), conta(R, 'alta')], [39, 34, 23, 23]); eq([p0(34 / 39), p0(23 / 39), p0(b20.p)], [87, 59, 54]); tem('03.md', '| 34 (87%) |', '**qualquer** pregão tinha 54%', '- Nos dados medidos, 87%');
eq((ler('03.md').match(/\| 23 \(59%\) \|/g) || []).length, 2);
/* Gatilhos da correção: compra 1 centavo acima da máxima anterior (ou na abertura, se maior); stop 1 centavo abaixo da menor mínima da correção até a véspera. Mínima do dia da entrada além do stop conta como perda. */
function gatilhos(topo, ate) { const v = BRUTO.BOVA11, a = ix('BOVA11', topo), r = []; let p = null; for (let i = a + 2; i <= ix('BOVA11', ate); i++) { if (p && v[i][3] <= p.st) { p.sai = v[i][0]; p.exec = Math.min(v[i][1], p.st); p = null; } if (!p && v[i][2] > v[i - 1][2]) { p = { d: v[i][0], e: Math.max(v[i][1], v[i - 1][2] + 0.01), st: Math.min(...v.slice(a + 1, i).map((x) => x[3])) - 0.01 }; r.push(p); if (v[i][3] <= p.st && v[i][1] > p.st) { p.sai = v[i][0]; p.exec = p.st; p = null; } } } return r; }
{ const j = gatilhos('20250704', '20250829'); eq(j.map((x) => x.d), ['20250715', '20250717', '20250722', '20250723', '20250730']); j.forEach((x, i) => { ig(x.e, [132.9, 132.67, 131.9, 132.29, 130.44][i]); ig(x.st, [131.84, 131.27, 130.29, 129.98, 128.69][i]); });
  const perdas = j.slice(0, 4).map((x) => x.e - x.exec); [1.06, 1.4, 1.61, 2.31].forEach((x, i) => ig(perdas[i], x)); ig(perdas.reduce((a, b) => a + b), 6.38); eq(j[4].sai, undefined); ig(138.45 - 130.44, 8.01); ig(8.01 - 6.38, 1.63); ig(138.5 - 128.69, 9.81); ig(9.81 / 1.75, 5.6, 0.05); }
eq([B('20250704')[2], B('20250728')[3], B('20250829')[4]], [138.45, 128.7, 138.5]); ig(9.75 / 18.39, 0.53, 0.0005); eq(ix('BOVA11', '20250704') - ix('BOVA11', '20250409'), 58); eq(ix('BOVA11', '20250728') - ix('BOVA11', '20250704'), 16); ig(1.89 / 130.59, 0.014, 0.0005);
ig(550 / 1200, 0.458, 0.0005); ig(455 * 0.2, 91); ig(455 / 100, 4.5, 0.06); ig(560 / 100, 5.6);
/* Capítulo 4 */
ig(atr('BOVA11', '20250409'), 2.48); ig(0.4 * 2.48, 0.99); ig(120 - 0.99, 119.01); ig(atr('BOVA11', '20250725'), 1.52); ig(130.59 - 0.4 * atr('BOVA11', '20250725'), 129.98); ig(129.98 - 128.7, 1.28);
ig(130000 * 1.01 * 1.01, 132613); ig(133950 - 131400, 2550); ig(130200 + 2550, 132750); ig(129000 + 130500 - 128300, 131200); eq(B('20250115').slice(1, 5), [117.39, 119.92, 117.12, 119.57]); ig(119.57 / 115.26 - 1, 0.037, 0.0005); ig(1.5 / 0.85, 1.76); ig(1 / 2.76, 0.36); ig((50.2 + 2 * 47.85) / 3, 48.63);
{ const i = ix('BOVA11', '20250115'); assert.ok(BRUTO.BOVA11.slice(i - 5, i).every((x) => x[5] < BRUTO.BOVA11[i][5])); }
/* Capítulo 5 */
eq([f1.length, conta(f1, 'falha'), conta(f1, 'alta'), f0.length, conta(f0, 'falha'), conta(f0, 'alta')], [18, 10, 8, 21, 13, 15]); eq([10 / 18, 8 / 18, 13 / 21, 15 / 21].map(p0), [56, 44, 62, 71]); tem('05.md', '| 10 (56%) | 8 (44%) |', '| 13 (62%) | 15 (71%) |', '23 de 39');
const V = (d) => dia('VALE3', d), iv = ix('VALE3', '20250310'), fv = 1 - 2.141847479 / BRUTO.VALE3[iv - 1][4], iw = ix('VALE3', '20240312'), fw = 1 - 2.738617408 / BRUTO.VALE3[iw - 1][4];
eq([V('20250113')[3], V('20250408')[3], V('20250408')[4], V('20250409')[3], V('20250409')[2], V('20250409')[4], V('20250410')[1], V('20250410')[4], V('20250416')[3]], [50.87, 49.02, 49.2, 48.77, 52.06, 51.85, 52.1, 52.78, 52.42]);
ig(50.87 * fv, 48.96); ig(50.87 - 48.77, 2.1); ig(48.96 - 48.77, 0.19); assert.ok(49.2 > 48.96); ig(52.1 - 48.76, 3.34); ig(3.34 / 52.1, 0.064, 0.0005); ig(3.21 / 3.34, 0.96); eq(Math.max(...BRUTO.VALE3.slice(ix('VALE3', '20250409') + 1, ix('VALE3', '20250409') + 16).map((x) => x[4])), 55.31); ig(1 - 1.5 / 45, 0.9667, 0.0001); ig(40 * (1 - 1.5 / 45), 38.67);
const PT = (d) => dia('PETR4', d); eq(['20240826', '20240828', '20240829', '20240830'].map((d) => PT(d)[2]), [39.61, 39.86, 39.83, 39.65]); eq(['20240828', '20240829', '20240830'].map((d) => PT(d)[4]), [39.6, 39.33, 39.37]); ig(PT('20240826')[5] / PT('20240827')[5], 2.9, 0.05); eq(Math.min(...BRUTO.PETR4.slice(ix('PETR4', '20240829') + 1, ix('PETR4', '20240829') + 16).map((x) => x[4])), 36.15); ig(1 - 36.15 / 39.6, 0.087, 0.0005);
ig(735 / 310, 2.37); ig(0.4 * 180 - 60, 12); ig(0.36 * 180 - 0.64 * 60, 26.4);
/* Capítulo 6 */
const c1 = cruzamento(1), c2 = cruzamento(2);
eq([c1.n, c1.g, c2.n, c2.g], [157, 45, 99, 30]); eq([c1.ganho, c1.perda, c2.ganho, c2.perda].map(p1), [4.5, -1.7, 5.8, -3.2]); ig(c1.media * 100, 0.1); ig(c2.media * 100, -0.49); eq([p0(45 / 157), p0(30 / 99)], [29, 30]);
for (const [t, n, s, q] of [['BOVA11', 31, '+14,8%', '+27,9%'], ['ITUB4', 21, '+29,4%', '+37,1%'], ['WEGE3', 26, '+30,7%', '+47,0%'], ['PETR4', 23, '−0,6%', '−23,6%'], ['VALE3', 26, '−35,8%', '+4,6%'], ['GGBR4', 30, '−22,2%', '+15,0%']]) { const a = c1.ativo[t], num = (x) => +x.replace('−', '-').replace(',', '.').replace('%', ''); eq(a.n, n); ig(a.soma * 100, num(s), 0.051); ig(a.segurar * 100, num(q), 0.051); tem('06.md', `| ${t} | ${n} | ${s} | ${q} |`); }
ig(4.5 / 1.7, 2.65); ig(1 / 3.65, 0.274, 0.0005); ig(45 / 157, 0.287, 0.0005);
function cruzes(t) { const c = BRUTO[t].map((x) => x[4]), a = L.media(c, 50), b = L.media(c, 200), r = []; for (let i = 200; i < c.length; i++) if (Math.sign(a[i] - b[i]) !== Math.sign(a[i - 1] - b[i - 1])) r.push([BRUTO[t][i][0], c[i], Math.sign(a[i] - b[i])]); return r; }
eq(cruzes('BOVA11').at(-1), ['20250424', 131.38, 1]); eq(cruzes('WEGE3'), [['20250327', 46.39, -1], ['20251210', 48.47, 1]]); eq(cruzes('PETR4'), [['20250130', 37.39, 1], ['20250206', 36.79, -1]]); eq(dia('WEGE3', '20250820')[3], 35.25); ig(2.08 / 46.39, 0.045, 0.0005);
/* Capítulo 7 */
const af = afastamento(); for (const [t, a, b] of [['BOVA11', -4.6, 6.5], ['ITUB4', -6.8, 9.3], ['VALE3', -12, 10.3], ['PETR4', -12.9, 9.3], ['WEGE3', -11.7, 13.6], ['GGBR4', -15.4, 11.6]]) { eq(af[t].map(p1), [a, b]); tem('07.md', `| ${t} | ${('' + a.toFixed(1)).replace('-', '−').replace('.', ',')}% | +${b.toFixed(1).replace('.', ',')}% |`); }
{ const c = BRUTO.GGBR4.map((x) => x[4]), m = L.media(c, 20), i = BRUTO.GGBR4.findIndex((x) => x[0] === '20240418'); ig(c[i] / m[i] - 1, -0.157, 0.0005); }
{ const e = elastico(), t = e.filter((x) => x.tocou); eq([e.length, t.length, t.filter((x) => x.dif > 0).length, e.filter((x) => x.alta10).length], [37, 29, 8, 17]); ig(mediana(t.map((x) => x.dif)), -0.022, 0.0005); eq([p0(29 / 37), p0(17 / 37), p0(b10.p)], [78, 46, 53]); }
eq([B('20251111')[4], B('20251204')[4], B('20251205')[4]], [154.8, 161.29, 154.18]); ig(161.29 / 154.8 - 1, 0.042, 0.0005); eq([PT('20240307')[4], PT('20240308')[1], PT('20240308')[2], PT('20240308')[3], PT('20240308')[4], PT('20240311')[4]], [40.39, 35.9, 37.06, 35.1, 36.12, 35.65]); ig(40.39 - 35.1, 5.29); ig(1 - 36.12 / 40.39, 0.106, 0.0005); assert.ok(PT('20240308')[5] / PT('20240307')[5] > 4); ig(atr('PETR4', '20240307'), 0.92);
{ const c = BRUTO.PETR4.map((x) => x[4]), i = ix('PETR4', '20240311'); ig(L.media(c, 20)[i] - c[i], 5.27); }
/* Capítulo 8 */
{ const t = correcoes(), r = t.filter((x) => x > 0 && x < 1), des = (tol) => media(DESLOCA.map((d) => perto(r, tol, d))); eq(r.length, 133); eq(profundidade(), [17, 16, 24, 39, 37]); eq(p0(17 / 133), 13); ig(mediana(r), 0.67); eq([perto(r, 0.03), Math.round(des(0.03)), perto(r, 0.02), Math.round(des(0.02))], [44, 37, 34, 24]); eq([p0(44 / 133), p0(des(0.03) / 133)], [33, 28]); eq([t.filter((x) => x >= 0.5).length, t.filter((x) => x >= 1).length, p0(135 / 235)], [235, 135, 57]); }
[[0.382, 124.73], [0.5, 122.93], [0.618, 121.12], [0.786, 118.54], [0.625, 121.01]].forEach(([r, p]) => ig(130.59 - 15.33 * r, p, 0.0101)); ig(Math.sqrt(0.618), 0.786, 0.0005); ig(138.45 - 18.39 / 2, 129.26); ig(96 - 16 * 0.375, 90); ig(96 - 16 * 0.625, 86); ig(30 - 10 * 0.618, 23.82); ig(42 / 80, 0.525); ig(5420 + 80 * 0.618, 5469.44);
{ const j = gatilhos('20250327', '20250408'); eq(j.map((x) => x.d), ['20250401', '20250402']); ig(j[0].e, 128.01); ig(j[0].e - j[0].exec, 1.01); ig(j[1].e, 128.87); ig(j[1].st, 126.93); eq(j[1].sai, '20250404'); ig(j[1].exec, 125.41); ig(j[1].e - j[1].exec, 3.46); ig(128.87 - 126.93, 1.94); ig(124.69 - 120.05, 4.64); }
eq(B('20250307')[3], 119.3); ig(10.53 / (130.59 - 119.3), 0.933, 0.0005);
/* Capítulo 9 */
for (const [d, a, b] of [[0.382, 1.62, 3.24], [0.5, 1, 2.24], [0.618, 0.62, 1.62], [0.786, 0.27, 1.06], [0.25, 3, 5.47]]) { ig((1 - d) / d, a); ig((1.618 - d) / d, b); }
{ const p = pivosAcionados(), f = p.filter((x) => x.fim !== 'aberto'); eq([p.length, f.length], [31, 29]); const sal = (v) => media(v.map((x) => (x.fim === 'alvo' ? x.paga : -1))); for (const [fu, n, k, pg, s] of [[false, 8, 4, 2.53, 0.97], [true, 21, 15, 0.38, -0.08]]) { const q = f.filter((x) => x.funda === fu); eq([q.length, q.filter((x) => x.fim === 'alvo').length], [n, k]); ig(media(q.map((x) => x.paga)), pg); ig(sal(q), s); } eq(p0(15 / 21), 71); }
{ const v = (u) => leque(u), ab = (u) => v(u).slice(1).filter((x) => x.c < x.l).map((x) => x.d); eq(ab(0.1), []); ig(v(0.1).at(-1).l, 138.26); ig(v(0.2).at(-1).l, 156.46); ig(v(0.3).at(-1).l, 174.66); eq(ab(0.2)[0], '20250714'); const l2 = v(0.2), q = l2.findIndex((x) => x.d === '20250714'); eq(l2.slice(q).find((x) => x.c >= x.l).d.slice(0, 6), '202509'); eq(ab(0.3)[0].slice(0, 6), '202506'); const l3 = v(0.3); assert.ok(l3.slice(l3.findIndex((x) => x.d === '20250707')).every((x) => x.c < x.l) && l3[l3.findIndex((x) => x.d === '20250707') - 1].c >= l3[l3.findIndex((x) => x.d === '20250707') - 1].l); }
ig(120.06 + 15.33 * 0.618, 129.53); ig(120.06 + 15.33, 135.39); ig(120.06 + 15.33 * 1.618, 144.86); ig(128.7 + 18.39 * 0.618, 140.07); ig(128.7 + 18.39, 147.09); ig(128.7 + 18.39 * 1.618, 158.46); ig(4.01 / 11.33, 0.35); ig(13.48 / 11.33, 1.19); ig(11.33 / 131.38, 0.086, 0.0005); ig(695 / 110, 6.3, 0.05); ig(0.71 * 0.38 - 0.29, -0.02);
for (const [p, de, q] of [[129.53, '20250409', '20250423'], [135.39, '20250409', '20250513'], [144.86, '20250409', '20251027'], [140.07, '20250829', '20250905'], [147.09, '20250728', '20251103'], [158.46, '20250728', '20251203']]) eq(BRUTO.BOVA11.find((x) => x[0] > de && x[2] >= p)[0], q);
/* Capítulos 10 e 11 */
{ const o = L.obv(BRUTO.VALE3), c = BRUTO.VALE3.map((x) => x[4]), r = L.rsi(c), adj = L.rsi(c.map((x, i) => x * (i < iv ? fv : 1) * (i < iw ? fw : 1))), i = (d) => ix('VALE3', d); eq([o[i('20250113')], o[i('20250409')]], [-1124147, -799519]); eq([r[i('20240205')], r[i('20250113')], r[i('20250409')], adj[i('20250113')], adj[i('20250409')]].map((x) => Math.round(x * 10) / 10), [18.4, 28.7, 37.8, 28.7, 38.9]); ig(59.76 / 65.51 - 1, -0.088, 0.0005); ig(59.76 / (65.51 * fw) - 1, -0.047, 0.0005); eq(V('20250625')[3], 49.72); }
ig(25 * (1 - 1 / 28), 24.11);
{ const { ob, os } = rsiExtremos(), al = (v) => v.filter((x) => x > 0).length; eq([ob.length, al(ob), os.length, al(os)], [54, 31, 26, 16]); eq([p0(31 / 54), p0(16 / 26), p1(mediana(ob)), p1(mediana(os))], [57, 62, 0.6, 1.6]); eq([b10.n, Math.round(b10.n * b10.p)], [2826, 1508]); tem('11.md', '| 54 | 31 (57%) | +0,6% |', '| 26 | 16 (62%) | +1,6% |', '| 2.826 | 1.508 (53%) |'); }
{ const w = BRUTO.WEGE3, r = L.rsi(w.map((x) => x[4])), i = ix('WEGE3', '20240620'); assert.ok(r.slice(i, i + 25).every((x) => x > 70) && r[i - 1] <= 70 && r[i + 25] <= 70); eq([w[i][4], w[i + 24][4], w[i + 24][0]], [40.78, 46.65, '20240724']); ig(46.65 / 40.78 - 1, 0.144, 0.0005); }
ig(100 - 100 / (1 + (0.4 * 13 / 14) / ((0.2 * 13 + 0.3) / 14)), 64.2, 0.05); ig(0.58 * 50, 29); ig(0.55 * 50, 27.5);
/* Capítulo 12 */
eq([B('20250725')[4], B('20250728')[4]], [130.45, 129.25]); ig(33.04 / 18.39, 1.8); ig(131 / 110 - 1, 0.191, 0.0005); ig(160 / 125 - 1, 0.28); ig(65.5 / 55 - 1, 0.191, 0.0005); ig(620 / 1200, 0.517, 0.0005); ig(505 / 120, 4.2, 0.05); ig(130480 + 1200, 131680); ig(6 * 24, 144); ig(192 - 32.36, 159.64);
/* Provas: tamanho e posição da resposta certa */
{ const q = []; for (const l of ler('provas.md').split('\n')) { if (l.startsWith('? ')) q.push([]); else if (/^[*-] /.test(l)) q.at(-1).push(l); } eq(q.length, 36); const longa = q.filter((o) => { const c = o.find((x) => x[0] === '*').length; return o.every((x) => x[0] === '*' || x.length < c); }).length, pos = [0, 1, 2, 3].map((k) => q.filter((o) => o[k][0] === '*').length); assert.ok(longa <= 9, 'certa mais longa em ' + longa); assert.ok(Math.min(...pos) >= 6, 'posições ' + pos); }
/* Nada de resultado em R */
for (const f of fs.readdirSync(__dirname).filter((x) => x.endsWith('.md'))) assert.doesNotMatch(ler(f), /[+−-]?\d+([.,]\d+)?R\b(?!\$)/, f);
console.log('Curso de Análise técnica: ' + contas + ' conferências certas.');
