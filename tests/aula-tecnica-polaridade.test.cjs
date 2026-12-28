'use strict';
/* Videoaula "Suporte, resistência e polaridade": refaz toda conta e estatística falada. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'tecnica-polaridade', AULA = require('../cursos/videoaulas/' + ID + '.cjs'), FALA = AULA.blocos.flatMap((b) => b.f.map((f) => f[0])).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não traz: ' + x); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Ajuste pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento, volume]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5] * f]; })]));
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length, perto = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const P = (a, d) => { const x = B3[a].find((q) => q[0] === d); assert.ok(x, a + ' ' + d); return x; }, ix = (a, d) => B3[a].findIndex((q) => q[0] === d);
/* Amplitude verdadeira de cada dia. */
const amplitudes = (L) => L.map((x, i) => (i ? Math.max(x[2], L[i - 1][4]) - Math.min(x[3], L[i - 1][4]) : x[2] - x[3]));
const sim = (v, k) => v.filter((x) => x[k]).length;

test(ID + ': 30 minutos ou mais, blocos no limite, 4 perguntas, fontes, JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/' + ID + '.json')), n = a.blocos.map((b) => V.texto(b).length), total = n.reduce((s, x) => s + x, 0);
  assert.ok(total / 14.2 >= 1800, total); assert.ok(total >= 25700 && total <= 27500, total); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join()); assert.ok(n.length >= 15 && n.length <= 17);
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5); assert.equal(le('src/studies/videoaulas/' + ID + '.json'), G.montar(ID)); assert.doesNotMatch(le('cursos/videoaulas/' + ID + '.cjs'), /—/);
  for (const b of a.blocos) for (const f of b.f) if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11), JSON.stringify(f.t.i));
});

/* Zona de um nível: 0,4 amplitude média de 14 dias (até o dia) para cada lado. */
const atr = (t, d) => { const i = ix(t, d); return media(amplitudes(B3[t]).slice(i - 13, i + 1)); };
/* Primeiro furo de cada fundo de 5 vizinhos: depois de confirmado, o 1º dia com mínima abaixo dele.
 * furo = distância abaixo, em amplitudes médias dos 14 dias anteriores. */
function furos() {
  const R = [];
  for (const L of Object.values(D)) { const a = amplitudes(L); for (let i = 15; i < L.length - 5; i++) { const s = L[i][3]; if (s !== Math.min(...L.slice(i - 5, i + 6).map((x) => x[3]))) continue; const k = L.findIndex((x, j) => j > i + 5 && x[3] < s); if (k < 0) continue; R.push({ volta: L[k][4] >= s, furo: (s - L[k][3]) / media(a.slice(k - 14, k)) }); } }
  return R;
}
/* Toques: fundo de n vizinhos, zona de z amplitudes. Toque novo só depois de o preço se afastar 2 amplitudes e voltar à zona.
 * "perdeu": fechamento abaixo da zona no dia do toque ou nos h seguintes. */
function toques(n, z, h) {
  const G = {};
  for (const L of Object.values(D)) { const a = amplitudes(L); for (let i = Math.max(n, 15); i < L.length - n; i++) { const s = L[i][3]; if (s !== Math.min(...L.slice(i - n, i + n + 1).map((x) => x[3]))) continue; const v = media(a.slice(i - 14, i + 1)), lo = s - z * v, hi = s + z * v; let tk = 1, fora = false; for (let k = i + n + 1; k < L.length - h; k++) { if (L[k][4] < lo) break; if (!fora) { if (L[k][3] > s + 2 * v) fora = true; continue; } if (L[k][3] <= hi) { tk++; (G[Math.min(tk, 3)] ||= []).push(L.slice(k, k + h + 1).some((x) => x[4] < lo)); fora = false; } } } }
  return G;
}
/* Polaridade: topo de n vizinhos rompido no fechamento; 1ª volta, em até 60 pregões, ao nível = topo + desloca amplitudes. */
function voltas(n, desloca) {
  const R = [];
  for (const L of Object.values(D)) { const a = amplitudes(L); for (let i = n; i < L.length - n; i++) { const h = L[i][2]; if (h !== Math.max(...L.slice(i - n, i + n + 1).map((x) => x[2]))) continue; const b = L.findIndex((x, j) => j > i + n && x[4] > h); if (b < 15) continue; const lv = h + desloca * media(a.slice(b - 14, b)); if (L[b][4] <= lv) continue; let v = -1; for (let k = b + 1; k < Math.min(b + 61, L.length - 10); k++) if (L[k][3] <= lv) { v = k; break; } if (v >= 0) R.push({ dia: L[v][4] >= lv, dez: L[v + 10][4] > lv }); } }
  return R;
}
const pct = (v, k) => (v.filter((x) => (k ? x[k] : x)).length / v.length) * 100;

test('furos de fundos antigos', () => {
  const R = furos(), v = R.filter((x) => x.volta).map((x) => x.furo).sort((a, b) => a - b); assert.deepEqual([R.length, v.length, v.filter((x) => x <= 0.3).length, v.filter((x) => x <= 0.4).length, R.filter((x) => x.furo > 0.4).length], [200, 86, 68, 73, 80]); perto(v[v.length >> 1], 0.14, 0.005); perto((v.length / R.length) * 100, 43, 0.5);
  diz('200 furos', 'Em 86 deles', '43 em cada 100', '0,14', 'Em 73 casos', 'em 80 o furo'); perto(40 - 0.4 * 1, 39.6, 1e-9);
});

test('contagem de toques', () => {
  const g = toques(5, 0.4, 10), n = (v) => [v.filter(Boolean).length, v.length]; assert.deepEqual([n(g[2]), n(g[3])], [[64, 113], [15, 25]]); perto(pct(g[2]), 56.6); perto(pct(g[3]), 60); diz('64 de 113', '57 em cada 100', '15 de 25', 'ou 60', 'só 25 casos');
});

test('volta ao topo rompido contra linhas erradas', () => {
  const r = voltas(5, 0); assert.deepEqual([r.length, r.filter((x) => x.dia).length, r.filter((x) => x.dez).length], [205, 93, 103]); perto(pct(r, 'dia'), 45.4);
  perto(pct(voltas(5, -0.5), 'dia'), 46.4); perto(pct(voltas(5, -1), 'dia'), 41.3); perto(pct(voltas(5, 0.5), 'dia'), 37); for (const d of [-1, -0.5, 0.5]) assert.ok(voltas(5, d).length >= 30);
  const d10 = voltas(10, 0); assert.deepEqual([d10.length, d10.filter((x) => x.dia).length], [100, 44]);
  diz('205 voltas', 'em 93', '45 em cada 100', '46 de cada 100', 'em 41', 'em 37', '100 voltas, e 44');
});

test('números redondos: preço de tela, sem ajuste', () => {
  const tudo = Object.values(B3).flat(), taxa = (col, ok) => (tudo.filter((x) => ok(Math.round(x[col] * 100) % 100)).length / tudo.length) * 100, r = (c) => c === 0 || c === 50, dez = (c) => c % 10 === 0;
  assert.equal(tudo.length, 4458); perto(taxa(2, r), 3.1); perto(taxa(3, r), 3); perto(taxa(4, r), 4.1); perto(taxa(1, r), 6.7); perto(taxa(2, dez), 12.9); perto(taxa(3, dez), 13.5);
  diz('4.458 pregões', '3,1 em cada 100', 'Na mínima, 3.', '4,1', '6,7', '12,9', '13,5');
});

test('Vale, Petrobras e WEG: os casos de polaridade', () => {
  assert.equal(P('VALE3', '20240223')[2], 69.07); assert.ok(B3.VALE3.slice(ix('VALE3', '20240226'), ix('VALE3', '20251203')).every((x) => x[4] < 69.07)); assert.deepEqual([P('VALE3', '20251203')[4], P('VALE3', '20251204')[2], P('VALE3', '20251209')[3], P('VALE3', '20251209')[4], P('VALE3', '20251222')[4]], [70.69, 72.39, 68.9, 69.78, 72.92]);
  assert.equal(P('VALE3', '20241023')[3], 59.15); assert.ok(B3.VALE3.slice(ix('VALE3', '20241024'), ix('VALE3', '20241111')).every((x) => x[4] > 59.15)); assert.deepEqual([P('VALE3', '20241111')[4], P('VALE3', '20241129')[2], P('VALE3', '20241129')[4], P('VALE3', '20241219')[3]], [58.65, 59.21, 58.78, 53.6]);
  assert.equal(P('WEGE3', '20250721')[2], 43.05); assert.equal(B3.WEGE3.find((x) => x[0] > '20250721' && x[4] > 43.05)[0], '20251105'); assert.equal(P('WEGE3', '20251105')[4], 43.51); assert.equal(ix('WEGE3', '20251111') - ix('WEGE3', '20251105'), 4); assert.equal(ix('WEGE3', '20251121') - ix('WEGE3', '20251105'), 11); diz('demorou onze pregões');
  assert.deepEqual([P('WEGE3', '20251111')[2], P('WEGE3', '20251121')[3], P('WEGE3', '20251121')[4], P('WEGE3', '20251219')[2]], [46.64, 42.69, 43.22, 50.72]); const a = atr('WEGE3', '20251121'); perto(a, 0.9, 0.005); perto(43.05 - 0.4 * a, 42.69, 0.006); perto(43.05 + 0.4 * a, 43.41, 0.006); assert.ok((43.05 - 42.69) / 43.05 < 0.01);
  perto(43.3 - 42.68, 0.62, 1e-9); perto(46.64 - 43.3, 3.34, 1e-9); assert.ok(3.34 / 0.62 > 5);
  assert.equal(P('PETR4', '20260330')[2], 50.69); assert.equal(B3.PETR4.find((x) => x[0] > '20260330' && x[4] > 50.69)[0], '20261002'); assert.deepEqual([P('PETR4', '20261002')[4], P('PETR4', '20261103')[3], P('PETR4', '20261103')[4], P('PETR4', '20261117')[4]], [51.17, 49.15, 50.71, 43.98]); assert.equal(ix('PETR4', '20261117') - ix('PETR4', '20261103'), 10); perto(atr('PETR4', '20261103'), 2, 0.1); perto(50.69 - 0.4 * 2, 49.89, 1e-9); assert.ok(P('PETR4', '20261104')[3] < 49.89);
  assert.deepEqual([P('PETR4', '20250523')[3], P('PETR4', '20250603')[4], P('PETR4', '20250612')[2], P('PETR4', '20250623')[2]], [30.87, 30.18, 31.91, 33.34]); assert.ok(P('PETR4', '20250612')[4] > 30.87);
});

test('zona, redondo, vazio, ajuste e plano', () => {
  assert.deepEqual([P('PETR4', '20251031')[3], P('PETR4', '20260107')[3], P('PETR4', '20260107')[4], P('PETR4', '20260129')[2]], [29.55, 29.53, 29.83, 38.58]); assert.equal(ix('PETR4', '20260129') - ix('PETR4', '20260107'), 16); const a = atr('PETR4', '20260107'); perto(a, 0.55, 0.005); perto(29.55 - 0.4 * a, 29.33, 0.006); perto(29.55 + 0.4 * a, 29.77, 0.006);
  const out = B3.PETR4.filter((x) => x[0] >= '20251013' && x[0] <= '20251031'); assert.deepEqual([Math.min(...out.map((x) => x[3])), Math.min(...out.map((x) => x[4]))], [29.31, 29.45]);
  assert.deepEqual([P('BOVA11', '20250821')[3], P('BOVA11', '20250828')[4]], [131, 138.31]); assert.equal(ix('BOVA11', '20250828') - ix('BOVA11', '20250821'), 5); assert.ok(B3.BOVA11.slice(ix('BOVA11', '20250822')).slice(0, 5).every((x) => x[3] > 131));
  assert.deepEqual([P('VALE3', '20240723')[3], P('VALE3', '20240801')[2], P('VALE3', '20240802')[4], P('VALE3', '20240805')[1]], [60, 61.87, 59.41, 56.31]); assert.equal(ix('VALE3', '20240802') - ix('VALE3', '20240723'), 8); assert.ok(B3.VALE3.slice(ix('VALE3', '20240724'), ix('VALE3', '20240802')).every((x) => x[3] > 59.95));
  assert.deepEqual([P('WEGE3', '20260203')[2], P('WEGE3', '20260203')[4], P('WEGE3', '20260210')[4], P('WEGE3', '20260316')[4]], [54, 54, 52.4, 45.97]); assert.equal(ix('WEGE3', '20260210') - ix('WEGE3', '20260203'), 5);
  assert.deepEqual([P('VALE3', '20240802')[3], P('VALE3', '20240805')[2], P('VALE3', '20240806')[2], P('VALE3', '20240807')[2], P('VALE3', '20240808')[2], P('VALE3', '20240814')[3], P('VALE3', '20240827')[2], P('VALE3', '20240910')[3]], [59.36, 57.39, 57.52, 57.59, 57.5, 55.48, 60.14, 55.93]);
});

test('contas faladas: contrato, bonificação, espaço e mão', () => {
  assert.equal(174900 - 172300, 2600); assert.equal(170500 + 2600, 173100); perto(33 / 1.1, 30, 1e-9); perto(24 / 1.2, 20, 1e-9); perto(48.7 - 47.95, 0.75, 1e-9); perto(49.6 - 48.7, 0.9, 1e-9); perto(0.9 / 0.75, 1.2, 1e-9); assert.equal(Math.floor(300 / 0.75 + 1e-9), 400); perto(300 * 0.2, 60, 1e-9); assert.equal(300 / 60, 5); perto((25.8 - 25) / (25 - 24.5), 1.6, 1e-9); assert.ok(51.17 / 50.69 - 1 < 0.011);
  diz('172.300', '174.900', '2.600 pontos', '173.100', 'divida por 1,1', 'vale 20 depois', '48,70', '47,95', '49,60', '1,2 vez', '400 ações', 'cabem 5');
});
