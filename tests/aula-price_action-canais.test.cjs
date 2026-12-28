'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-canais', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
/* Mesmo período do capítulo (até 18/12/2026), ajustado pelas bonificações; dividendo não é descontado. [data, abertura, máxima, mínima, fechamento] */
const D = Object.values(Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })])));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (v) => v.reduce((a, b) => a + b, 0) / v.length, d1 = (n, t) => Math.round((1000 * n) / t) / 10, pct = (v) => Math.round(10000 * media(v)) / 100;
const P = (a, d) => { const x = B3[a].find((y) => y[0] === d); assert.ok(x, a + d); return x; }, ix = (a, d) => B3[a].findIndex((x) => x[0] === d), passo = (a, de, ate) => ix(a, ate) - ix(a, de);
const max = (k, a, b) => Math.max(...k.slice(a, b).map((x) => x[2])), min = (k, a, b) => Math.min(...k.slice(a, b).map((x) => x[3]));
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };

/* Topo (col 2) ou fundo (col 3) com 3 candles de cada lado. */
function pivos(k, col) { const s = col === 2 ? 1 : -1, o = []; for (let i = 3; i < k.length - 3; i++) { let ok = true; for (let j = 1; j <= 3; j++) if (s * k[i - j][col] >= s * k[i][col] - E || s * k[i + j][col] > s * k[i][col] + E) ok = false; if (ok) o.push(i); } return o; }
/* Do candle seguinte em diante: s=1 compra (stop embaixo), s=-1 venda. O stop só vale se for ultrapassado; no mesmo candle, ele vem primeiro. */
function roda(k, x, alvo, stop, s = 1) { for (let q = x + 1; q < k.length; q++) { const lo = s > 0 ? k[q][3] : k[q][2], hi = s > 0 ? k[q][2] : k[q][3]; if (s * (lo - stop) < -E) return { g: false, q, s: s * (k[q][1] - stop) < 0 ? k[q][1] : stop }; if (s * (hi - alvo) >= -E) return { g: true, q, s: s * (k[q][1] - alvo) > 0 ? k[q][1] : alvo }; } return null; }
/* Dia comum: as mesmas distâncias aplicadas ao fechamento de qualquer dia do mesmo ativo. */
function comum(k, e, alvo, stop, s = 1) { let g = 0, n = 0; for (let y = 20; y < k.length; y++) { const c = k[y][4], u = roda(k, y, (c * alvo) / e, (c * stop) / e, s); if (u) { n++; g += u.g; } } return g / n; }
/* Linhas de tendência: dois fundos subindo, de 5 a 40 pregões um do outro. */
function linhas(f) { for (const k of D) { const p = pivos(k, 3); for (let n = 1; n < p.length; n++) { const i = p[n - 1], j = p[n]; if (k[j][3] <= k[i][3] + E || j - i < 5 || j - i > 40) continue; f(k, i, j, (x) => k[i][3] + ((k[j][3] - k[i][3]) * (x - i)) / (j - i)); } } }
const taxa = (v) => d1(v.filter((x) => x.g).length, v.length), gan = (v) => v.filter((x) => x.g).length, mc = (v) => Math.round(1000 * media(v.map((x) => x.com))) / 10;

test('formato: 30 minutos ou mais, 4 perguntas, limite por bloco, JSON em dia e sem travessão', () => {
  assert.equal(JSON.stringify(aula), G.montar(ID)); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17);
  const n = aula.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0); for (const x of n) assert.ok(x >= 1400 && x <= 1750, String(x)); assert.ok(total >= 25900 && total <= 27600 && total / 14.2 >= 1800, String(total));
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4); assert.ok(!JSON.stringify(aula).includes('—'));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') for (const [, v] of f.t.i) assert.ok(v >= 0);
});

test('estouro da linha de cima do canal: 52 casos', () => {
  const o = [], visto = new Set();
  linhas((k, i, j, tl) => {
    let h = i; for (let x = i; x <= j; x++) if (k[x][2] - tl(x) > k[h][2] - tl(h)) h = x; const ch = (x) => tl(x) + k[h][2] - tl(h);
    for (let x = j + 4; x < Math.min(k.length, j + 44); x++) {
      if (k[x][4] > ch(x) + E) { const id = k[0][4] + '|' + x; if (!visto.has(id) && x + 10 < k.length) { visto.add(id); let v5 = false, v10 = false; for (let z = x + 1; z <= x + 10; z++) if (k[z][4] < ch(z) - E) { v10 = true; if (z <= x + 5) v5 = true; } o.push({ v5, v10, r: k[x + 10][4] / k[x][4] - 1 }); } break; }
      if (k[x][4] < tl(x) - E) break;
    }
  });
  let n = 0, sobe = 0, soma = 0; for (const k of D) for (let i = 20; i + 10 < k.length; i++) { n++; sobe += k[i + 10][4] > k[i][4]; soma += k[i + 10][4] / k[i][4] - 1; }
  const cima = o.filter((x) => x.r > 0).length;
  assert.deepEqual([o.length, o.filter((x) => x.v5).length, o.filter((x) => x.v10).length, cima], [52, 29, 34, 31]);
  assert.deepEqual([d1(29, 52), d1(cima, 52), d1(sobe, n)], [55.8, 59.6, 52.9]); perto(pct(o.map((x) => x.r)), 0.73); perto(Math.round((10000 * soma) / n) / 100, 0.4);
  diz('Foram 52 estouros', 'Em 29 deles', '56 em cada 100', 'voltaram 34', 'Em 18 casos', 'em 31 casos, ou 60 em cada 100', 'a mesma conta dá 53', 'mais 0,73 por cento, contra mais 0,40');
});

test('corte da linha de tendência: 163 casos', () => {
  const o = [], visto = new Set();
  linhas((k, i, j, tl) => {
    for (let x = j + 4; x < Math.min(k.length, j + 64); x++) if (k[x][4] < tl(x) - E) {
      const id = k[0][4] + '|' + x;
      if (!visto.has(id) && x + 20 < k.length) {
        visto.add(id); const topo = max(k, i, x + 1), dist = topo / k[x][4]; let n = 0, g = 0; for (let y = 20; y + 20 < k.length; y++) { n++; g += max(k, y + 1, y + 21) > k[y][4] * dist + E; }
        o.push({ novo: max(k, x + 1, x + 21) > topo + E, perdeu: k.slice(x + 1, x + 21).some((c) => c[4] < k[j][3] - E), com: g / n, r: k[x + 20][4] / k[x][4] - 1 });
      }
      break;
    }
  });
  let n = 0, soma = 0; for (const k of D) for (let i = 20; i + 20 < k.length; i++) { n++; soma += k[i + 20][4] / k[i][4] - 1; }
  const q = (f) => o.filter(f).length;
  assert.deepEqual([o.length, q((x) => x.novo), q((x) => x.perdeu), q((x) => x.novo && x.perdeu), q((x) => !x.novo && !x.perdeu)], [163, 77, 114, 39, 11]);
  assert.deepEqual([d1(77, 163), mc(o), d1(114, 163)], [47.2, 49.8, 69.9]); perto(pct(o.map((x) => x.r)), -0.03); perto(Math.round((10000 * soma) / n) / 100, 0.81);
  diz('Foram 163 cortes', 'em 77 casos, ou 47 em cada 100', '50 vezes em cada 100', 'em 114 casos, ou 70 em cada 100', 'em 39 casos', 'menos 0,03 por cento, contra mais 0,81');
});

test('compra no toque da linha: 68 casos', () => {
  const o = [], visto = new Set();
  linhas((k, i, j, tl) => {
    for (let x = j + 4; x < Math.min(k.length, j + 44); x++) {
      if (k[x][4] < tl(x) - E) break;
      if (k[x][3] <= tl(x) + E) { const id = k[0][4] + '|' + x; if (!visto.has(id)) { visto.add(id); const alvo = max(k, i, x), stop = k[x][3] - 0.01, e = k[x][4]; if (alvo > e + E) { const r = roda(k, x, alvo, stop); if (r) o.push({ g: r.g, com: comum(k, e, alvo, stop), r: r.s / e - 1 }); } } break; }
    }
  });
  assert.deepEqual([o.length, gan(o), taxa(o), mc(o)], [68, 18, 26.5, 29.5]); perto(pct(o.map((x) => x.r)), 0.09);
  diz('Foram 68 compras', 'em 18', '26 em cada 100', '30 vezes em cada 100', 'mais 0,09 por cento');
});

/* Três topos (col 2) ou três fundos (col 3), a até 30 pregões um do outro; entra 3 pregões depois do terceiro. */
function cunhas(col) {
  const s = col === 2 ? 1 : -1, o = [];
  for (const k of D) {
    const p = pivos(k, col);
    for (let n = 2; n < p.length; n++) {
      const [i, j, q] = p.slice(n - 2, n + 1), t1 = k[i][col], t2 = k[j][col], t3 = k[q][col], c = q + 3;
      if (!(s * (t2 - t1) > E && s * (t3 - t2) > E) || j - i > 30 || q - j > 30 || c >= k.length) continue;
      const ext = (a, b) => (s > 0 ? min(k, a, b + 1) : max(k, a, b + 1)), alvo = ext(i, j), e = k[c][4];
      if (!(s * (e - alvo) > E && s * (t3 - e) > E)) continue;
      const r = roda(k, c, alvo, t3, -s); if (r) o.push({ k, g: r.g, q: r.q, t3, alvo, f2: ext(j, q), min: s * (t2 - t1) > s * (t3 - t2) + E, com: comum(k, e, alvo, t3, -s), r: (s > 0 ? -1 : 1) * (r.s / e - 1) });
    }
  }
  return o;
}

test('cunhas de topo e de fundo, e a cunha que falha', () => {
  const t = cunhas(2), m = t.filter((x) => x.min), a = t.filter((x) => !x.min), f = cunhas(3);
  assert.deepEqual([t.length, gan(t), m.length, gan(m), a.length, gan(a), f.length, gan(f)], [108, 41, 53, 20, 55, 21, 90, 34]);
  assert.deepEqual([taxa(t), taxa(m), taxa(a), taxa(f), mc(m), mc(a)], [38, 37.7, 38.2, 37.8, 26.8, 31]); perto(pct(m.map((x) => x.r)), 0.45); perto(pct(a.map((x) => x.r)), 0.53);
  const falha = [];
  for (const x of t.filter((y) => !y.g)) { const { k, q, t3, alvo, f2 } = x, e = Math.max(k[q][1], t3), meta = t3 + (t3 - alvo), r = roda(k, q, meta, f2); if (r) falha.push({ g: r.g, com: comum(k, e, meta, f2) }); }
  assert.deepEqual([falha.length, gan(falha), taxa(falha), mc(falha)], [67, 39, 58.2, 49.9]);
  diz('108 figuras', 'em 41, ou 38 em cada 100', '53 casos, 20 no alvo', '55 casos, 21 no alvo', '27 vezes no primeiro grupo e 31 no segundo', 'mais 0,45 por cento na que encolhe e 0,53', '34 de 90', 'estouraram: 67', 'a medida em 39', '58 em cada 100', 'dá 50', 'Em 28 dos 67', 'em sessenta e duas', 'os mesmos 38 em cada 100');
});

test('casos reais falados', () => {
  const v = (a, d, n, val) => perto(P(a, d)[n], val);
  /* Vale: a cunha da abertura */
  v('VALE3', '20251023', 2, 62.54); v('VALE3', '20251105', 2, 66.17); v('VALE3', '20251113', 2, 66.45); v('VALE3', '20251118', 4, 65.02); v('VALE3', '20251024', 3, 61.33); v('VALE3', '20251126', 2, 66.89); v('VALE3', '20251204', 2, 72.39); v('VALE3', '20260129', 2, 89.5);
  perto(66.17 - 62.54, 3.63); perto(66.45 - 66.17, 0.28); perto(89.5 - 66.45, 23, 0.1); perto(66.46 - 65.02, 1.44); perto(65.02 - 61.33, 3.69); perto(3.69 / 1.44, 2.6, 0.05); perto(66.45 - 61.33, 5.12); perto(66.45 + 5.12, 71.57); assert.equal(passo('VALE3', '20251126', '20251204'), 6);
  assert.deepEqual([Math.floor(300 / 1.44), Math.floor(208 / 100) * 100], [208, 200]); perto(200 * 1.44, 288);
  /* estouros */
  v('PETR4', '20260206', 3, 36.45); v('PETR4', '20260213', 3, 36.53); v('PETR4', '20260223', 4, 38.59); v('PETR4', '20260309', 4, 43.16); assert.equal(passo('PETR4', '20260223', '20260309'), 10);
  v('ITUB4', '20251105', 3, 39.3); v('ITUB4', '20251121', 3, 39.55); v('ITUB4', '20251202', 4, 42.22); v('ITUB4', '20251205', 2, 43.4); v('ITUB4', '20251205', 4, 41.26); v('ITUB4', '20251216', 4, 39.32); assert.equal(passo('ITUB4', '20251202', '20251216'), 10); perto(39.32 / 42.22 - 1, -0.069, 0.001);
  { const a = ix('ITUB4', '20251105'), b = ix('ITUB4', '20251121'), x = ix('ITUB4', '20251202'), L = B3.ITUB4, tl = (i) => L[a][3] + ((L[b][3] - L[a][3]) * (i - a)) / (b - a); let h = a; for (let i = a; i <= b; i++) if (L[i][2] - tl(i) > L[h][2] - tl(h)) h = i; perto(tl(x) + L[h][2] - tl(h), 41.69); }
  /* cortes */
  v('BOVA11', '20250821', 3, 131); v('BOVA11', '20250902', 3, 136.61); v('BOVA11', '20250908', 4, 138.8); v('BOVA11', '20250905', 2, 140.4); v('BOVA11', '20250929', 2, 144.64);
  v('VALE3', '20260505', 3, 77.97); v('VALE3', '20260519', 3, 80.17); v('VALE3', '20260601', 4, 81.7); v('VALE3', '20260602', 2, 85.08); v('VALE3', '20260514', 2, 85.41); v('VALE3', '20260609', 3, 76.83); assert.equal(passo('VALE3', '20260601', '20260609'), 5); assert.ok(B3.VALE3.filter((x) => x[0] > '20260601' && x[0] <= '20260630').every((x) => x[2] < 85.41));
  /* toques */
  v('ITUB4', '20250407', 3, 30.54); v('ITUB4', '20250506', 3, 34.42); v('ITUB4', '20250523', 3, 36.36); v('ITUB4', '20250523', 4, 37.72); v('ITUB4', '20250523', 2, 37.72); v('ITUB4', '20250519', 2, 38.59); v('ITUB4', '20250527', 2, 38.62); assert.equal(passo('ITUB4', '20250523', '20250527'), 2); perto(37.72 - 36.35, 1.37); perto(38.59 - 37.72, 0.87);
  v('GGBR4', '20250821', 3, 15.81); v('GGBR4', '20250903', 3, 16.51); v('GGBR4', '20250910', 3, 16.81); v('GGBR4', '20250910', 4, 16.92); v('GGBR4', '20250908', 2, 17.69); v('GGBR4', '20250911', 3, 16.73); v('GGBR4', '20250915', 3, 16.23); perto(16.92 - 16.8, 0.12);
  /* BOVA11: cunha de topo e as duas de fundo */
  v('BOVA11', '20250923', 2, 144.12); v('BOVA11', '20251002', 4, 140.99); v('BOVA11', '20250908', 3, 138.36); v('BOVA11', '20251007', 3, 138.18); perto(144.12 - 140.4, 3.72); perto(144.64 - 144.12, 0.52); perto(144.65 - 140.99, 3.66); perto(140.99 - 138.36, 2.63); assert.ok(max(B3.BOVA11, ix('BOVA11', '20251008'), ix('BOVA11', '20251031') + 1) > 144.64);
  v('BOVA11', '20260429', 3, 181.03); v('BOVA11', '20260519', 3, 170.3); v('BOVA11', '20260610', 3, 165.01); v('BOVA11', '20260617', 3, 164.79); v('BOVA11', '20260619', 3, 164.61); v('BOVA11', '20260624', 4, 167.61); v('BOVA11', '20260728', 2, 175.56); assert.equal(passo('BOVA11', '20260615', '20260617'), 2);
  perto(max(B3.BOVA11, ix('BOVA11', '20260519'), ix('BOVA11', '20260610') + 1), 175.47); perto(167.61 - 164.61, 3); perto(175.47 - 167.61, 7.86); perto(7.86 / 3, 2.6, 0.05);
  /* Petrobras: ritmo e o stop por onze centavos */
  v('PETR4', '20260929', 3, 47.89); v('PETR4', '20261005', 2, 56.75); v('PETR4', '20261007', 3, 53.55); v('PETR4', '20261016', 2, 59.68); v('PETR4', '20260924', 2, 50.24); v('PETR4', '20261021', 4, 57.75); v('PETR4', '20261023', 2, 59.79); v('PETR4', '20261026', 1, 51.2); v('PETR4', '20261104', 4, 47.12);
  assert.deepEqual([passo('PETR4', '20260929', '20261005'), passo('PETR4', '20261007', '20261016'), passo('PETR4', '20261021', '20261023')], [4, 6, 2]); perto((56.75 - 47.89) / 4, 2.22); perto((59.68 - 53.55) / 6, 1.02); perto(59.79 - 59.68, 0.11);
});

test('contas de exemplo', () => {
  assert.equal(132305 - 131995, 310); perto(310 * 0.2, 62); assert.equal(Math.floor(200 / 62), 3); assert.equal(3 * 62, 186); assert.equal(131995 - 131200, 795); perto(795 * 0.2, 159); assert.equal(3 * 159, 477); assert.deepEqual([800 / 8, 500 / 10, 300 / 150], [100, 50, 2]);
  diz('62 reais por contrato', 'cabem 3 contratos, 186 reais', '159 reais por contrato, 477 nos três', '288 reais');
});
