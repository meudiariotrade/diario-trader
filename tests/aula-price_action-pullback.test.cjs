'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-pullback', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
/* Mesmo período do capítulo (até 18/12/2026), ajustado pelas bonificações; dividendo não é descontado. [data, abertura, máxima, mínima, fechamento] */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (v) => v.reduce((a, b) => a + b, 0) / v.length, em100 = (n, t) => Math.round((100 * n) / t), pct = (v) => Math.round(100 * 100 * media(v)) / 100;
const P = (a, d) => { const x = B3[a].find((y) => y[0] === d); assert.ok(x, a + d); return x; }, ix = (a, d) => B3[a].findIndex((x) => x[0] === d);
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };

const mm = (k, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += k[j][4]; return s / n; };
/* tendência de alta da aula: fechamento acima da média de 50 e média de 20 acima da de 50 */
const alta = (k, i) => k[i][4] > mm(k, i, 50) && mm(k, i, 20) > mm(k, i, 50);
/* noDia: o stop já vale no dia da entrada. Saída no preço, ou na abertura se ela vier além. */
function roda(k, i, ent, stop, alvo, noDia) { for (let q = i; q < k.length; q++) { const [, o, h, l] = k[q]; if ((noDia || q > i) && l <= stop + E) return { g: false, q, s: q > i ? Math.min(stop, o) : stop }; if (h >= alvo - E) return { g: true, q, s: q > i ? Math.max(alvo, o) : alvo }; } return null; }
const menor = (k, j) => k[j][2] < k[j - 1][2] - E, minima = (k, de, ate) => Math.min(...k.slice(de, ate).map((x) => x[3])), maxima = (k, de, ate) => Math.max(...k.slice(de, ate).map((x) => x[2]));

/* A regra do capítulo: duas máximas descendentes e o gatilho, uma operação por vez em cada ativo. */
function pullbacks() {
  const o = [];
  for (const k of Object.values(D)) {
    let livre = 0;
    for (let i = 60; i < k.length; i++) {
      if (i < livre || !alta(k, i - 1) || !(menor(k, i - 1) && menor(k, i - 2) && k[i][2] > k[i - 1][2] + E)) continue;
      const ent = Math.max(k[i][1], k[i - 1][2] + 0.01), alvo = maxima(k, i - 15, i), stop = minima(k, i - 3, i) - 0.01; if (alvo <= ent) continue;
      const a = roda(k, i, ent, stop, alvo, 0); if (!a) continue; const b = roda(k, i, ent, stop, alvo, 1); let n = 0; for (let j = i - 1; menor(k, j); j--) n++;
      o.push({ k, i, ent, stop, alvo, a, b, n, gap: k[i][1] > k[i - 1][2] + 0.01 + E }); livre = a.q + 1;
    }
  }
  return o;
}
const PB = pullbacks(), acerto = (s, c = 'a') => s.filter((x) => x[c].g).length, ret = (s, c = 'a') => pct(s.map((x) => x[c].s / x.ent - 1));

test('formato: 30 minutos ou mais, 4 perguntas, limite por bloco, JSON em dia e sem travessão', () => {
  assert.equal(JSON.stringify(aula), G.montar(ID)); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17);
  const n = aula.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0); for (const x of n) assert.ok(x >= 1450 && x <= 1750, String(x)); assert.ok(total >= 25900 && total / 14.2 >= 1800, String(total));
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4); assert.ok(!JSON.stringify(aula).includes('—'));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') for (const [, v] of f.t.i) assert.ok(v >= 0);
});

test('capítulo: 162 casos, 49 e 42 em cada 100, e as aberturas acima do disparo', () => {
  assert.equal(PB.length, 162); assert.equal(em100(acerto(PB), 162), 49); assert.equal(em100(acerto(PB, 'b'), 162), 42);
  const g = PB.filter((x) => x.gap), s = PB.filter((x) => !x.gap); assert.deepEqual([g.length, s.length, em100(acerto(g), g.length), em100(acerto(s), s.length), em100(g.length, 162)], [46, 116, 52, 47, 28]);
  diz('em 46 das 162 entradas', '52 em 100 contra 47', 'em 162 pullbacks', '49 de cada 100');
});

test('contra um dia qualquer: mesmas distâncias em todo dia de alta do mesmo ativo', () => {
  const t = [0, 0];
  for (const p of PB) for (const noDia of [0, 1]) {
    let g = 0, n = 0;
    for (let i = 60; i < p.k.length; i++) { if (!alta(p.k, i - 1)) continue; const e = p.k[i][1], a = roda(p.k, i, e, (e * p.stop) / p.ent, (e * p.alvo) / p.ent, noDia); if (a) { n++; g += a.g; } }
    t[noDia] += g / n;
  }
  perto((100 * t[0]) / PB.length, 48.4, 0.06); perto((100 * t[1]) / PB.length, 45.7, 0.06); diz('48 de cada 100', 'o pullback fez 42 e o dia qualquer, 46');
});

test('comprar na descida contra esperar o gatilho; dias até o gatilho', () => {
  const sem = [], com = [];
  for (const k of Object.values(D)) for (let i = 60; i < k.length - 1; i++) {
    if (!alta(k, i) || !(menor(k, i) && menor(k, i - 1) && !menor(k, i - 2))) continue;
    const alvo = maxima(k, i - 14, i + 1), e = k[i][4], st = minima(k, i - 2, i + 1) - 0.01;
    if (e < alvo) { const r = roda(k, i + 1, e, st, alvo, 1); if (r) sem.push({ a: r, ent: e, stop: st }); }
    let j = i + 1; while (j < k.length && !(k[j][2] > k[j - 1][2] + E)) j++; if (j >= k.length) continue;
    const en = Math.max(k[j][1], k[j - 1][2] + 0.01), s2 = minima(k, j - 3, j) - 0.01; if (en >= alvo) continue;
    const a = roda(k, j, en, s2, alvo, 0), b = roda(k, j, en, s2, alvo, 1); if (a && b) com.push({ a, b, ent: en, stop: s2, dias: j - i });
  }
  const risco = (s) => pct(s.map((x) => (x.ent - x.stop) / x.ent));
  assert.deepEqual([sem.length, com.length, em100(acerto(sem), sem.length), em100(acerto(com), com.length)], [215, 211, 28, 43]);
  perto(risco(sem), 1.1, 0.05); perto(risco(com), 2.04, 0.02); perto(ret(sem), 0.01); perto(ret(com), -0.19); perto(ret(com, 'b'), -0.38);
  const d = [1, 2, 3].map((n) => com.filter((x) => x.dias === n).length); assert.deepEqual([...d, com.filter((x) => x.dias > 3).length], [97, 47, 34, 33]); perto(media(com.map((x) => x.dias)), 2.28, 0.01);
  diz('Foram 215 casos', 'Foram 211 casos', '43 vezes em cada 100', 'só 28', '1,1 por cento', 'contra 2 por cento', 'praticamente zero, mais 0,01', 'menos 0,19', 'menos 0,38', 'Em 97', 'Em 47', 'Em 34', 'pouco mais de dois candles');
});

test('alvo perto contra alvo longe, e a correção comprida', () => {
  const rel = (x) => (x.alvo - x.ent) / (x.ent - x.stop), perti = PB.filter((x) => rel(x) < 1), longe = PB.filter((x) => rel(x) >= 1);
  assert.deepEqual([perti.length, em100(acerto(perti), perti.length), longe.length, em100(acerto(longe), longe.length)], [50, 78, 112, 36]);
  perto(ret(perti), 0.31); perto(ret(longe), -0.14); perto(ret(perti, 'b'), 0.12); perto(ret(longe, 'b'), -0.42);
  const n = [PB.filter((x) => x.n === 2), PB.filter((x) => x.n === 3), PB.filter((x) => x.n >= 4)];
  assert.deepEqual(n.map((s) => s.length), [80, 37, 45]); assert.deepEqual(n.map((s) => em100(acerto(s), s.length)), [54, 54, 36]); [-0.18, 0.44, -0.04].forEach((v, i) => perto(ret(n[i]), v));
  diz('50 casos, 78 em cada 100', '112 casos, só 36', 'mais 0,31', 'menos 0,14', 'mais 0,12 e menos 0,42', '80 casos, 54 em cada 100', '37 casos, também 54', '45 casos, só 36', 'menos 0,04', 'menos 0,18');
  assert.deepEqual([50, 100 / 3, 25].map(Math.round), [50, 33, 25]);
});

test('primeiro toque na média de 20 depois de 20 candles ou mais sem tocar', () => {
  const T = [];
  for (const [a, k] of Object.entries(D)) { let c = 0; for (let i = 20; i < k.length; i++) { if (k[i][3] <= mm(k, i, 20)) { if (c >= 20) T.push({ a, k, i, c, top: maxima(k, i - c, i + 1) }); c = 0; } else c++; } }
  const passou = (x, h) => x.k.slice(x.i + 1, x.i + 1 + h).some((y) => y[2] > x.top);
  const comum = (x, h) => { let g = 0, n = 0; const d = x.top / x.k[x.i][4]; for (let j = 60; j + h < x.k.length; j++) { n++; g += x.k.slice(j + 1, j + 1 + h).some((y) => y[2] > x.k[j][4] * d); } return g / n; };
  for (const [h, casos, p, base] of [[20, 15, 52, 54], [10, 8, 28, 38]]) { const s = T.filter((x) => x.i + h < x.k.length), g = s.filter((x) => passou(x, h)).length; assert.deepEqual([s.length, g, em100(g, s.length), Math.round(100 * media(s.map((x) => comum(x, h))))], [29, casos, p, base]); }
  const caso = (a, mes) => T.find((x) => x.a === a && x.k[x.i][0].startsWith(mes)), w = caso('WEGE3', '202409'), b = caso('BOVA11', '202603');
  assert.deepEqual([w.c, passou(w, 20), w.top, b.c, passou(b, 20), b.top], [55, true, 54.78, 41, false, 188.96]);
  diz('29 casos', 'Em 15', '52 em cada 100', 'deu 54', '28 contra 38', '55 pregões', '41 pregões', '14 não passaram');
});

test('casos reais falados', () => {
  assert.equal(P('GGBR4', '20250610')[2], 17.93); assert.deepEqual([P('GGBR4', '20250623')[2], P('GGBR4', '20250624')[1], P('GGBR4', '20250625')[3]], [16.09, 16.18, 15.69]); perto(Math.min(...['20250620', '20250623', '20250618'].map((d) => P('GGBR4', d)[3])) - 0.01, 15.79);
  perto(16.18 - 15.79, 0.39); perto(17.93 - 16.18, 1.75); perto(1.75 / 0.39, 4.5, 0.05); perto((100 * 0.39) / 16.18, 2.4, 0.05); assert.ok(P('GGBR4', '20250616')[2] > P('GGBR4', '20250613')[2] && P('GGBR4', '20250617')[3] <= 16.64);
  assert.deepEqual([P('BOVA11', '20251111')[2], P('BOVA11', '20251121')[3], P('BOVA11', '20251126')[2]], [155.31, 150.49, 155.74]); perto(151.96 - 150.48, 1.48); perto(155.31 - 151.96, 3.35); perto(155.31 - 150.49, 4.82); perto((100 * 3.35) / 151.96, 2.2, 0.05); assert.equal(Math.floor(150 / 1.48), 101); perto(101 * 3.35, 338, 0.5);
  assert.deepEqual([P('VALE3', '20260212')[2], P('VALE3', '20260225')[2], P('VALE3', '20260305')[3]], [91.62, 90.33, 80.55]); perto(84.36 - 82.32, 2.04); perto(91.62 - 84.36, 7.26); perto((90.33 - 84.36) / 2.04, 2.93, 0.01); assert.equal(Math.floor(300 / 2.04), 147); perto(147 * (90.33 - 84.36), 877, 1);
  assert.deepEqual([P('VALE3', '20251006')[2], P('VALE3', '20251009')[1]], [59.97, 59.86]); perto(59.97 - 59.86, 0.11); perto(59.86 - 58.74, 1.12); assert.ok(P('VALE3', '20251009')[2] >= 59.97);
  assert.deepEqual([P('WEGE3', '20251111')[2], P('WEGE3', '20251125')[1], P('WEGE3', '20251121')[3], P('WEGE3', '20251205')[2]], [46.64, 43.43, 42.69, 46.89]); assert.equal(ix('WEGE3', '20251205') - ix('WEGE3', '20251125'), 8);
  for (let i = ix('WEGE3', '20251112'); i <= ix('WEGE3', '20251124'); i++) assert.ok(B3.WEGE3[i][2] < B3.WEGE3[i - 1][2]); assert.equal(ix('WEGE3', '20251124') - ix('WEGE3', '20251111'), 8); perto(43.43 - 42.68, 0.75); perto(46.64 - 43.43, 3.21);
});

test('contas de exemplo em reais', () => {
  assert.equal(130505 - 130195, 310); perto(310 * 0.2, 62); assert.equal(Math.floor(200 / 62), 3); perto(3 * 62, 186); assert.equal(131100 - 130505, 595); perto(595 * 0.2 * 3, 357); perto(595 / 310, 1.9, 0.02);
  perto(620 * 0.2, 124); assert.equal(Math.floor(200 / 124), 1); assert.equal(130055 - 129795, 260); perto(260 * 0.2, 52); assert.equal(Math.floor(160 / 52), 3);
  assert.equal((34 - 30) / (30 - 28), 2); assert.equal((34 - 31) / (31 - 30), 3);
  diz('62 reais por contrato', '186 reais em risco', '357 reais', '147 ações', '124 reais', '52 reais por contrato');
});
