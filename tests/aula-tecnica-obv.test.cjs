'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-obv', A = require('../cursos/videoaulas/' + ID + '.cjs'), FALA = A.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, ...b.q.o, b.q.e] : [])]).join(' ');
const diz = (...t) => t.forEach((x) => assert.ok(FALA.includes(x), 'a fala não diz: ' + x));
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Ajuste pelas bonificações (preço dividido, volume multiplicado); dividendo não é descontado: [data, abertura, máxima, mínima, fechamento, volume em mil ações]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5] * f]; })]));
/* OBV: soma o volume quando o fechamento sobe, subtrai quando cai, mantém quando é igual. */
const obv = (L) => { let s = 0; return L.map((x, i) => { if (i) s += Math.sign(+(x[4] - L[i - 1][4]).toFixed(6)) * x[5]; return s; }); };
const O = Object.fromEntries(Object.entries(D).map(([k, L]) => [k, obv(L)]));
const P = (k, d) => B3[k].find((x) => x[0] === d), ix = (k, d) => B3[k].findIndex((x) => x[0] === d), mi = (k, d) => Math.round(O[k][ix(k, d)] / 100) / 10;
const r2 = (x) => Math.round(x * 100) / 100, ig = (a, b) => assert.equal(r2(a), b), int = (a, b) => Math.round((100 * a) / b), media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const viz = (L, c, n) => L.slice(c - n, c + n + 1), topo = (L, c, n) => L[c][2] === Math.max(...viz(L, c, n).map((x) => x[2])), fundo = (L, c, n) => L[c][3] === Math.min(...viz(L, c, n).map((x) => x[3]));
const junta = (e, z) => { const u = e.at(-1); if (u && u[0] === z[0]) { if (z[0] === 'T' ? z[2] >= u[2] : z[2] <= u[2]) e[e.length - 1] = z; } else e.push(z); }, soma = (L, e, c, n) => { if (topo(L, c, n)) junta(e, ['T', c, L[c][2]]); if (fundo(L, c, n)) junta(e, ['F', c, L[c][3]]); };
/* Pivô de alta com 2 vizinhos; compra no 1º fechamento acima do topo B. */
function pivos(L, n = 2) {
  const e = [], o = []; let usado = '';
  for (let i = 2 * n; i < L.length; i++) { soma(L, e, i - n, n); const [a, b, c] = e.slice(-3); if (!c || c[0] !== 'F' || c[2] <= a[2] || usado === a[1] + '.' + b[1]) continue; if (L.slice(b[1] + 1, i).some((y) => y[4] > b[2])) { usado = a[1] + '.' + b[1]; continue; } if (L[i][4] > b[2]) { usado = a[1] + '.' + b[1]; o.push({ A: a[2], B: b[2], C: c[2], ib: b[1], i, ent: L[i][4] }); } }
  return o;
}
const PV = Object.entries(D).flatMap(([k, L]) => pivos(L).map((p) => ({ ...p, L, o: O[k] })));
const conf = (p) => p.o[p.i] > p.o[p.ib], antes = (p) => p.o.slice(p.ib + 1, p.i).some((v) => v > p.o[p.ib]);
const fim = (p) => { const t = p.B + (p.B - p.A); for (const y of p.L.slice(p.i + 1)) { if (y[3] < p.C) return [false, Math.min(p.C, y[1]) / p.ent - 1]; if (y[2] >= t) return [true, Math.max(t, y[1]) / p.ent - 1]; } return null; };
const chegou = (s) => [s.filter((p) => fim(p)?.[0]).length, s.filter((p) => fim(p)).length];

test('formato: 30 minutos ou mais, 4 perguntas, blocos no limite, fontes e JSON em dia', () => {
  const j = G.montar(ID); assert.equal(le('src/studies/videoaulas/' + ID + '.json'), j);
  const a = JSON.parse(j), n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' ')); assert.ok(total >= 25700 && total <= 27500 && total / 14.2 >= 1800, String(total));
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.equal(new Set(a.blocos.filter((b) => b.q).map((b) => b.q.c)).size, 3); assert.ok(a.fontes.length >= 5);
  for (const b of a.blocos) for (const f of b.f) { if (f.t.k === 'bar') assert.ok(f.t.i.every((z) => z[1] >= 0 && z[2].length <= 11), f.d); if (f.t.k === 'lis') assert.ok(f.t.i.length <= 6 && f.t.i.every((z) => String(z.q || z).length <= 52), f.d); if (f.t.k === 'des') assert.ok((f.t.r || []).every(([i]) => i >= 0 && i < f.t.p.length), f.d); }
  assert.doesNotMatch(le('cursos/videoaulas/' + ID + '.cjs'), /—|(?<![\p{L}])R(?![\p{L}$])/u);
});
test('a linha copia o preço: máximas de 20 pregões', () => {
  let p = 0, o = 0, b = 0; for (const [k, L] of Object.entries(D)) { const c = L.map((x) => x[4]), v = O[k]; for (let i = 20; i < L.length; i++) { const hp = c[i] > Math.max(...c.slice(i - 20, i)), ho = v[i] > Math.max(...v.slice(i - 20, i)); p += hp; o += ho; b += hp && ho; } }
  assert.deepEqual([p, o, b], [612, 584, 415]); assert.equal(int(b, p), 68); assert.equal(int(b, o), 71); diz('612', 'Em 415 deles', '68 em cada 100', '584', '71 em cada 100');
});
test('rompimento do pivô com e sem o OBV', () => {
  const s = PV.filter(conf), n = PV.filter((p) => !conf(p)); assert.deepEqual([PV.length, s.length, n.length], [96, 80, 16]);
  assert.deepEqual([chegou(s), chegou(n)], [[34, 80], [9, 16]]);
  const volta = (l) => l.filter((p) => p.L.slice(p.i + 1, p.i + 11).some((y) => y[4] < p.B)).length; assert.deepEqual([volta(s), volta(n)], [50, 14]);
  assert.equal(Math.round(media(s.map((p) => fim(p)[1])) * 1000) / 10, -0.6); assert.equal(Math.round(media(n.map((p) => fim(p)[1])) * 1000) / 10, 1);
  assert.deepEqual([chegou(s.filter(antes)), chegou(s.filter((p) => !antes(p)))], [[26, 59], [8, 21]]);
  diz('96 pivôs', 'Confirmaram 80', '34 de 80', '9 de 16', '50 de 80', '14 de 16', 'menos 0,6 por cento', 'mais 1 por cento', '26 de 59', '8 de 21');
});
test('OBV rompendo antes do preço, contra dias à mesma distância do teto', () => {
  const faixa = (d) => [0.005, 0.01, 0.02, 0.03, 0.05].filter((x) => d >= x).length;
  for (const [N, n, hit, comum, todos] of [[20, 97, 57, 57, 33], [40, 66, 47, 52, 24]]) {
    const ev = [], ctl = [];
    for (const [k, L] of Object.entries(D)) { const c = L.map((x) => x[4]), v = O[k]; let ult = -99; for (let i = N; i < L.length - 10; i++) { const mc = Math.max(...c.slice(i - N, i)); if (c[i] > mc) continue; const x = { dist: mc / c[i] - 1, hit: c.slice(i + 1, i + 11).some((y) => y > mc) }; if (v[i] > Math.max(...v.slice(i - N, i))) { if (i - ult > 10) { ult = i; ev.push(x); } } else ctl.push(x); } }
    assert.equal(ev.length, n); assert.equal(int(ev.filter((x) => x.hit).length, n), hit); assert.equal(Math.floor((100 * ctl.filter((x) => x.hit).length) / ctl.length), todos);
    const taxa = [0, 1, 2, 3, 4, 5].map((f) => { const g = ctl.filter((x) => faixa(x.dist) === f); return g.filter((x) => x.hit).length / g.length; });
    assert.equal(Math.round(100 * media(ev.map((x) => taxa[faixa(x.dist)]))), comum);
    if (N === 20) { assert.equal(ev.filter((x) => x.hit).length, 55); const d = ev.map((x) => x.dist).sort((a, b) => a - b)[48]; assert.ok(d > 0.01 && d < 0.015); }
  }
  diz('97 casos', 'em 55 deles', '57 em cada 100', '33 em cada 100', '66 casos e 47 em cada 100', 'contra 52');
});
/* Topo mais alto (fundo mais baixo) que o anterior da mesma regra, a mais de n pregões; conta a partir da confirmação. */
function extremos(n, s) {
  const div = [], ok = [];
  for (const [k, L] of Object.entries(D)) { const v = O[k], e = []; for (let i = 2 * n; i < L.length; i++) { const c = i - n; if (!(s > 0 ? topo(L, c, n) : fundo(L, c, n))) continue; const val = L[c][s > 0 ? 2 : 3], a = e.at(-1); e.push({ c, val }); if (!a || s * (val - a.val) <= 0 || c - a.c <= n) continue; (s * (v[c] - v[a.c]) < 0 ? div : ok).push({ L, i }); } }
  return [div, ok];
}
/* Quantos andaram contra o extremo (s=1: fechou mais baixo; s=-1: fechou mais alto) h pregões depois. */
const vira = (l, s, h) => { const q = l.filter((x) => x.i + h < x.L.length); return int(q.filter((x) => s * (x.L[x.i + h][4] - x.L[x.i][4]) < 0).length, q.length); };
test('divergências de topo e de fundo contra quem não divergiu e contra um dia comum', () => {
  const [td, to] = extremos(3, 1), [fd, fo] = extremos(3, -1);
  assert.deepEqual([td.length, to.length, fd.length], [53, 174, 51]); assert.equal(fo.filter((x) => x.i + 10 < x.L.length).length, 143);
  assert.deepEqual([vira(td, 1, 10), vira(to, 1, 10), vira(td, 1, 20), vira(to, 1, 20)], [47, 51, 50, 52]);
  assert.deepEqual([vira(fd, -1, 10), vira(fo, -1, 10), vira(fd, -1, 20), vira(fo, -1, 20)], [49, 58, 53, 60]);
  const [d2, o2] = extremos(2, -1); assert.deepEqual([vira(d2, -1, 20), vira(o2, -1, 20)], [61, 57]);
  const comum = (h, s) => { let n = 0, k = 0; for (const L of Object.values(D)) for (let i = 20; i < L.length - h; i++) { n++; k += s * (L[i + h][4] - L[i][4]) < 0; } return int(k, n); };
  assert.deepEqual([comum(10, 1), comum(20, 1), comum(10, -1)], [47, 47, 53]);
  diz('foram 53', 'acompanhando, 174', '47 de cada 100 divergentes', 'Nos que acompanharam, 51', '50 nos divergentes, 52 nos outros, 47', '51 fundos divergentes', '49 de cada 100', '143, subiram em 58', '61 para os divergentes, contra 57');
});
test('números do OBV ditos e desenhados', () => {
  for (const [k, d, v] of [['ITUB4', '20260908', 969.8], ['ITUB4', '20260922', 952.3], ['GGBR4', '20250306', -135.3], ['GGBR4', '20250327', -141.3], ['GGBR4', '20251113', -194.8], ['GGBR4', '20251204', -215.5]]) assert.equal(mi(k, d), v, k + ' ' + d);
  assert.deepEqual([Math.floor(mi('PETR4', '20260303')), Math.floor(mi('PETR4', '20260306')), Math.round(mi('ITUB4', '20250912')), Math.round(mi('ITUB4', '20251009'))], [34, 123, 351, 379]);
  for (const b of A.blocos) for (const [, t] of b.f) if (t.k === 'des') for (const [i, r] of t.r || []) if (/^−?\d+,\d$/.test(r)) assert.equal(t.p[i][1], +r.replace('−', '-').replace(',', '.'), r);
  assert.ok(mi('PETR4', '20240826') > mi('PETR4', '20240821')); assert.ok(mi('VALE3', '20261001') > mi('VALE3', '20260916')); assert.ok(mi('WEGE3', '20240813') > 0 && O.WEGE3[ix('WEGE3', '20240813')] > Math.max(...O.WEGE3.slice(ix('WEGE3', '20240813') - 20, ix('WEGE3', '20240813')))); assert.ok(O.PETR4[ix('PETR4', '20261020')] > Math.max(...O.PETR4.slice(ix('PETR4', '20261020') - 20, ix('PETR4', '20261020'))));
});
test('casos reais falados', () => {
  const min = (k, de, ate) => Math.min(...B3[k].filter((x) => x[0] >= de && x[0] <= ate).map((x) => x[3])), max = (k, de, ate) => Math.max(...B3[k].filter((x) => x[0] >= de && x[0] <= ate).map((x) => x[2])), maxF = (k, d) => Math.max(...B3[k].slice(ix(k, d) - 20, ix(k, d)).map((x) => x[4]));
  assert.equal(P('ITUB4', '20260922')[4], 43.18); assert.equal(P('ITUB4', '20260908')[2], 43.15); assert.equal(max('ITUB4', '20260922', '20261006'), 50.85); assert.ok(min('ITUB4', '20260922', '20261006') > 41.2);
  /* Gerdau 10/06/2026 e a fórmula de Chaikin */
  const [, o, h, l, c, q] = P('GGBR4', '20260610'); assert.deepEqual([o, h, c, P('GGBR4', '20260609')[4]], [23.27, 23.53, 23.43, 23.47]); const f = (c - l - (h - c)) / (h - l); assert.equal(Math.round(f * 100), 57); assert.equal(Math.round(q / 100) / 10, 18.3); assert.equal(Math.round((f * q) / 100) / 10, 10.5);
  /* Petrobras 2024 e 2026 */
  assert.equal(P('PETR4', '20240826')[4], 39.57); assert.equal(max('PETR4', '20240826', '20240912'), 39.86); assert.equal(B3.PETR4.find((x) => x[0] > '20240826' && x[3] < 36.86)[0], '20240912'); ig(P('PETR4', '20240826')[5] / P('PETR4', '20240821')[5], 2.66);
  assert.equal(P('PETR4', '20260306')[4], 42.11); assert.equal(max('PETR4', '20260306', '20260330'), 50.69);
  ig(39.57 - 36.85, 2.72); assert.equal(Math.floor(300 / 2.72), 110); ig(2.72 * 100, 272); ig(2.72 * 200, 544);
  /* aviso antes do preço */
  assert.equal(P('WEGE3', '20240813')[4], 51.13); assert.equal(maxF('WEGE3', '20240813'), 52.84); assert.equal(B3.WEGE3.find((x) => x[0] > '20240813' && x[4] > 52.84)[0], '20240816');
  assert.equal(P('PETR4', '20261020')[4], 58.21); assert.equal(maxF('PETR4', '20261020'), 59.68); assert.equal(B3.PETR4[ix('PETR4', '20261020') + 10][4], 47.12); assert.ok(B3.PETR4.slice(ix('PETR4', '20261020') + 1, ix('PETR4', '20261020') + 11).every((x) => x[4] < 59.68)); assert.equal(Math.round((1 - 47.12 / 58.21) * 100), 19);
  /* divergências */
  assert.deepEqual([P('GGBR4', '20250401')[4], P('GGBR4', '20250502')[4]], [16.61, 14.94]); assert.ok(min('GGBR4', '20250328', '20250401') < 16.26);
  assert.deepEqual([P('GGBR4', '20251209')[4], P('GGBR4', '20260112')[4]], [19.08, 21.25]); assert.equal(Math.round((21.25 / 19.08 - 1) * 100), 11); assert.ok(min('GGBR4', '20251209', '20260112') > 18.24);
  assert.deepEqual([P('ITUB4', '20251014')[4], P('ITUB4', '20251111')[4], P('VALE3', '20261006')[4], P('VALE3', '20261105')[4]], [37.45, 41.22, 70.37, 62.67]);
});
