'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-lateral', M = require('../cursos/videoaulas/' + ID + '.cjs');
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento]. Dividendo não é descontado. */
const D = Object.values(Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })])));
const FALADO = M.blocos.flatMap((b) => [...b.f.map((x) => x[0]), b.q ? b.q.e : '']).join('\n'), fala = (...t) => t.forEach((x) => assert.ok(FALADO.includes(x), 'não se fala: ' + x));
const perto = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const P = (a, d) => { const x = B3[a].find((q) => q[0] === d); assert.ok(x, a + ' ' + d); return x; }, ix = (a, d) => B3[a].findIndex((q) => q[0] === d);
const cem = (s, f) => (100 * s.filter(f).length) / s.length;

/* Faixa: nos 30 pregões anteriores, pelo menos 4 visitas alternadas ao quarto de cima e ao quarto de baixo, e a véspera fechou dentro.
 * Teto e piso ficam congelados até o primeiro fechamento fora (j); a próxima janela começa depois. */
const F = [];
for (const L of D) for (let i = 30; i < L.length; i++) {
  const w = L.slice(i - 30, i), t = Math.max(...w.map((x) => x[2])), p = Math.min(...w.map((x) => x[3])), h = t - p; let seq = '';
  for (const x of w) { const c = x[2] >= t - h / 4 ? 'T' : x[3] <= p + h / 4 ? 'B' : ''; if (c && seq.slice(-1) !== c) seq += c; }
  if (seq.length < 4 || L[i - 1][4] > t || L[i - 1][4] < p) continue;
  let j = i; while (j < L.length && L[j][4] <= t && L[j][4] >= p) j++;
  F.push({ L, i, j, t, p, h, fim: j < L.length ? (L[j][4] > t ? 1 : -1) : 0 }); i = j + 29;
}
const SAIU = F.filter((x) => x.fim);
/* Operação: véspera na zona (terço da borda ou do meio), gatilho pela máxima (mínima) da véspera, stop além da outra ponta da faixa ou da véspera,
 * alvo a 10% da altura antes da borda oposta. Stop e alvo no mesmo candle: stop. Resultado em vezes o risco. Uma posição por vez. */
function opera(lado, meio) {
  const R = [];
  for (const x of F) { let livre = x.i; for (let k = x.i; k <= x.j && k < x.L.length; k++) {
    if (k < livre) continue; const L = x.L, a = L[k - 1], y = L[k], pos = ((lado > 0 ? a[3] : a[2]) - x.p) / x.h, q = lado > 0 ? pos : 1 - pos;
    if (meio ? !(q > 1 / 3 && q < 2 / 3) : q > 1 / 3) continue;
    const g = lado > 0 ? a[2] + 0.01 : a[3] - 0.01; if (!(lado > 0 ? y[2] >= g : y[3] <= g)) continue;
    const ent = lado > 0 ? Math.max(y[1], g) : Math.min(y[1], g), stop = lado > 0 ? Math.min(x.p, a[3]) - 0.01 : Math.max(x.t, a[2]) + 0.01, alvo = lado > 0 ? x.t - x.h / 10 : x.p + x.h / 10, risco = lado * (ent - stop);
    if (lado * (alvo - ent) <= 0 || risco <= 0) continue;
    for (let s = k; s < L.length; s++) {
      const w = L[s], perde = lado > 0 ? w[3] <= stop : w[2] >= stop, ganha = lado > 0 ? w[2] >= alvo : w[3] <= alvo; if (!perde && !ganha) continue;
      const sai = s === k ? (perde ? stop : alvo) : perde ? (lado > 0 ? Math.min(stop, w[1]) : Math.max(stop, w[1])) : (lado > 0 ? Math.max(alvo, w[1]) : Math.min(alvo, w[1]));
      R.push({ res: (lado * (sai - ent)) / risco, rr: (lado * (alvo - ent)) / risco }); livre = s + 1; break;
    }
  } }
  return R;
}

test('faixas: quantas, quanto duram, lado da saída e retorno', () => {
  assert.equal(F.length, 54); assert.equal(SAIU.length, 52); assert.deepEqual([SAIU.filter((x) => x.fim > 0).length, SAIU.filter((x) => x.fim < 0).length], [25, 27]);
  perto(media(F.map((x) => (100 * x.h) / x.p)), 10, 0.5); perto(media(SAIU.map((x) => x.j - x.i + 1)), 10, 0.5);
  const volta = (x) => x.L.slice(x.j + 1, x.j + 6).some((y) => (x.fim > 0 ? y[4] <= x.t : y[4] >= x.p)), c = SAIU.filter((x) => x.fim > 0), b = SAIU.filter((x) => x.fim < 0);
  assert.deepEqual([SAIU.filter(volta).length, c.filter(volta).length, b.filter(volta).length], [32, 14, 18]); perto(cem(SAIU, volta), 62, 0.6); perto(cem(c, volta), 56); perto(cem(b, volta), 66.7);
  fala('54 faixas', '10 por cento do preço', 'uns dez pregões', '25 saíram por cima e 27 por baixo', '32 das 52, ou 62 em cada 100', '14 de 25', '18 de 27');
});
test('altura projetada contra o meio da faixa', () => {
  const o = { meio: 0, alvo: 0, nada: 0 };
  for (const x of SAIU) { const al = x.fim > 0 ? x.t + x.h : x.p - x.h, m = (x.t + x.p) / 2; let r = 'nada'; for (const y of x.L.slice(x.j + 1)) { if (x.fim > 0 ? y[3] <= m : y[2] >= m) { r = 'meio'; break; } if (x.fim > 0 ? y[2] >= al : y[3] <= al) { r = 'alvo'; break; } } o[r]++; }
  assert.deepEqual(o, { meio: 33, alvo: 18, nada: 1 }); fala('o meio veio primeiro em 33, o alvo em 18, e uma ficou sem desfecho', 'Uma em cada três saídas', 'um de cada três.');
});
test('terços da faixa: cinco pregões depois', () => {
  const T = [[], [], []], base = [];
  for (const x of F) for (let k = x.i; k < x.j && k + 5 < x.L.length; k++) { const c = x.L[k][4], pos = (c - x.p) / x.h; T[pos < 1 / 3 ? 0 : pos > 2 / 3 ? 2 : 1].push((x.L[k + 5][4] / c - 1) * 100); }
  for (const L of D) for (let i = 30; i + 5 < L.length; i++) base.push((L[i + 5][4] / L[i][4] - 1) * 100);
  assert.deepEqual(T.map((t) => t.length), [131, 222, 180]); assert.equal(131 + 222 + 180, 533);
  [49.6, 51.4, 55.6].forEach((v, k) => perto(cem(T[k], (r) => r > 0), v)); perto(cem(base, (r) => r > 0), 52.2);
  [0.4, 0.1, 0.1].forEach((v, k) => perto(media(T[k]), v)); perto(media(base), 0.2);
  fala('131 dias', '49,6 de cada 100', '222 dias, 51,4 de cada 100', '180 dias, 55,6', '52,2', 'mais 0,4 por cento', '533 dias');
});
test('gatilho na borda e no meio', () => {
  const g = (s) => s.filter((x) => x.res > 0).length, v = (s) => [s.length, g(s), +media(s.map((x) => x.res)).toFixed(2), +media(s.map((x) => x.rr)).toFixed(1)];
  assert.deepEqual(v(opera(1, false)), [27, 10, -0.07, 2]); assert.deepEqual(v(opera(-1, false)), [37, 16, -0.1, 2.2]); assert.deepEqual(v(opera(1, true)), [38, 27, -0.05, 0.4]); assert.deepEqual(v(opera(-1, true)), [38, 30, 0.08, 0.4]);
  perto(cem(opera(1, false), (x) => x.res > 0), 37); perto(cem(opera(-1, false), (x) => x.res > 0), 43.2); perto(cem(opera(1, true), (x) => x.res > 0), 71.1); perto(cem(opera(-1, true), (x) => x.res > 0), 78.9);
  perto(200 * 0.07, 15, 1.1); perto(200 * 0.1, 21, 1.1); assert.equal(Math.round(100 / 3), 33); assert.equal(Math.round(100 / 1.4), 71);
  fala('27 operações. Ganharam 10, 37 em cada 100', '0,07 vezes o risco', '37 operações, 16 ganhos, 43 em cada 100', '0,10 vezes o risco', '38 operações e 27 ganhos, 71 em cada 100', '38 operações e 30 ganhos, 79 em cada 100', '0,4 vez o risco', 'menos 0,05', 'mais 0,08', '15 a 21 reais');
});
test('casos reais: Itaú, WEG e Vale, preços do pregão', () => {
  const janela = (a, d) => { const w = B3[a].slice(ix(a, d) - 30, ix(a, d)); return [Math.max(...w.map((x) => x[2])), Math.min(...w.map((x) => x[3]))]; };
  assert.deepEqual(janela('ITUB4', '20250915'), [39.07, 35.03]); assert.deepEqual(janela('WEGE3', '20240429'), [40.02, 37.03]); assert.deepEqual(janela('VALE3', '20260817'), [78.78, 71.09]); assert.deepEqual(janela('WEGE3', '20250128'), [59.83, 51.66]);
  /* Itaú: quatro vendas paradas */
  for (const [d, ent, stop, fim] of [['20250922', 38.44, 39.08, '20250923'], ['20250925', 38.7, 39.15, '20250929'], ['20250930', 38.85, 39.37, '20250930'], ['20251001', 38.71, 39.51, '20251029']]) { const i = ix('ITUB4', d); perto(B3.ITUB4[i - 1][3] - 0.01, ent, 0.001); perto(Math.max(39.07, B3.ITUB4[i - 1][2]) + 0.01, stop, 0.001); assert.ok(P('ITUB4', d)[3] <= ent); assert.equal(B3.ITUB4.slice(i).find((x) => x[2] >= stop - 0.001)[0], fim); }
  perto(39.08 - 38.44, 0.64, 0.001); assert.equal(Math.min(...B3.ITUB4.filter((x) => x[0] > '20250915' && x[0] < '20251029').map((x) => x[3])), 36.96); assert.ok(36.96 > 35.03 + 4.04 / 3); assert.equal(P('ITUB4', '20251009')[3], 36.96); perto(35.03 + 0.404, 35.4);
  assert.equal(B3.ITUB4.find((x) => x[0] > '20250915' && x[4] > 39.07)[0], '20251029'); assert.equal(P('ITUB4', '20251029')[4], 39.34);
  perto(39.07 - 35.03, 4.04, 0.001); perto(39.07 + 4.04, 43.11, 0.001); assert.equal(B3.ITUB4.find((x) => x[0] > '20251029' && x[2] >= 43.11)[0], '20251204'); assert.ok(B3.ITUB4.filter((x) => x[0] > '20251029' && x[0] <= '20251204').every((x) => x[3] > 37.05));
  /* WEG 2024: ganhou, perdeu, ganhou */
  assert.deepEqual([P('WEGE3', '20240502')[3] <= 39.15, P('WEGE3', '20240603')[3], P('WEGE3', '20240605')[3], P('WEGE3', '20240605')[4], P('WEGE3', '20240619')[2], P('WEGE3', '20240620')[4]], [true, 37.32, 36.79, 37.54, 39.82, 40.78]); perto((39.15 - 37.33) / (40.03 - 39.15), 2.07, 0.01); perto((39.72 - 37.76) / (37.76 - 36.78), 2, 0.01); assert.equal(Math.floor(200 / 0.88), 227); assert.equal(Math.round(227 * 1.82), 413); assert.equal(ix('WEGE3', '20240619') - ix('WEGE3', '20240606'), 9);
  /* Vale 2026 */
  assert.deepEqual([P('VALE3', '20260817')[3], P('VALE3', '20260818')[2], P('VALE3', '20260824')[2], P('VALE3', '20260827')[4], P('VALE3', '20260831')[2], P('VALE3', '20260831')[4]], [70.69, 72.71, 78.36, 79.11, 79.7, 77.85]); perto((78.01 - 71.81) / 1.13, 5.49, 0.01); assert.equal(Math.floor(200 / 1.13), 176); assert.equal(Math.round(176 * 6.2), 1091); assert.equal(ix('VALE3', '20260824') - ix('VALE3', '20260818'), 4);
  assert.equal(B3.VALE3.find((x) => x[0] > '20260827' && x[3] <= 74.935)[0], '20260915'); assert.ok(B3.VALE3.filter((x) => x[0] > '20260827' && x[0] <= '20260915').every((x) => x[2] < 86.47)); perto(78.78 + 7.69, 86.47, 0.001);
  /* WEG 2025: três compras paradas e a saída por baixo */
  for (const [d, ent, stop, fim] of [['20250129', 55.45, 51.65, '20250212'], ['20250214', 53.04, 51.65, '20250221'], ['20250224', 52.96, 51.5, '20250224']]) { assert.ok(P('WEGE3', d)[2] >= ent); const i = ix('WEGE3', d); assert.equal(B3.WEGE3.slice(i).find((x) => x[3] <= stop)[0], fim); }
  assert.deepEqual([P('WEGE3', '20250224')[4], P('WEGE3', '20250226')[1], P('WEGE3', '20250226')[4]], [51.55, 49.86, 47.85]); perto(55.45 - 51.65, 3.8, 0.001); assert.deepEqual([3.8, 1.39, 1.46].map((r) => Math.floor(200 / r)), [52, 143, 136]);
  perto(59.83 - 51.66, 8.17, 0.001); perto(51.66 - 8.17, 43.49, 0.001); assert.equal(B3.WEGE3.find((x) => x[0] > '20250224' && x[3] <= 43.49)[0], '20250404'); assert.ok(B3.WEGE3.filter((x) => x[0] > '20250224' && x[0] <= '20250404').every((x) => x[2] < 55.745));
  /* exemplo de conta no mini-dólar */
  assert.equal((5406 - 5397) * 10, 90); assert.equal((5427 - 5406) * 10, 210); assert.equal(Math.floor(200 / 90), 2); perto(420 / 180, 2.3); assert.equal((5415 - 5406) * 10, 90); assert.equal(90 + 210, 300); assert.equal(180 + 5 * 10 * 2, 280);
  fala('35,03 e 39,07', '38,44', '38,70', '38,85', '38,71', '64 centavos', '36,96', '43,11', '39,15', '227 ações', '413 reais', '71,81', '176 ações', '1.091 reais', '86,47', '55,45', '43,49', '600 reais', '400', '90 reais', '210 reais', '300 reais', '100 reais');
});
test('aula: 30 minutos, 4 perguntas, blocos, fontes, telas e JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/' + ID + '.json')), n = a.blocos.map((b) => V.texto(b).length), tot = n.reduce((s, x) => s + x, 0);
  assert.ok(tot / 14.2 >= 1800, tot + ' letras'); assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(n.every((x) => x <= 1750)); assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 4);
  assert.equal(le('src/studies/videoaulas/' + ID + '.json'), G.montar(ID));
  for (const b of M.blocos) for (const [, t] of b.f) if (t.k === 'bar') t.i.forEach((x) => { assert.ok(x[1] >= 0); assert.ok(x[2].length <= 11, x[2]); }); else if (t.i && t.k === 'lis') { assert.ok(t.i.length <= 6); t.i.forEach((x) => assert.ok(x.length <= 52, x)); }
  assert.ok(!le('cursos/videoaulas/' + ID + '.cjs').includes('—'));
});
