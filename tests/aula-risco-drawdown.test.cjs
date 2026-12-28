'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'risco-drawdown', aula = require('../cursos/videoaulas/' + ID + '.cjs'), J = JSON.parse(le(`src/studies/videoaulas/${ID}.json`));
const FALA = aula.blocos.flatMap((b) => [...b.f.map((x) => x[0]), ...(b.q ? [b.q.p, b.q.e, ...b.q.o] : [])]).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(FALA.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.051) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), soma = (x) => x.reduce((a, b) => a + b, 0), media = (x) => soma(x) / x.length;

/* Séries com as bonificações ajustadas: [data, abertura, máxima, mínima, fechamento]. */
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.filter((x) => x[0] <= '20261221').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const P = (a, d) => B3[a].find((x) => x[0] === d)[4], ix = (a, d) => D[a].findIndex((x) => x[0] === d);

/* A mesma fila da aula de sequências: compra acima da máxima de 5 pregões, stop na mínima do período, alvo de 2 vezes. */
function operacoes() {
  const o = [];
  for (const [t, L] of Object.entries(D)) for (let i = 5; i < L.length; i++) {
    const w = L.slice(i - 5, i); if (L[i][4] <= Math.max(...w.map((x) => x[2]))) continue;
    const e = L[i][4], s = Math.min(...w.map((x) => x[3]), L[i][3]), r = e - s; if (r <= 0) continue;
    let j = i + 1, res = null;
    for (; j < L.length; j++) { const y = L[j]; if (y[3] <= s) { res = (Math.min(y[1], s) - e) / r; break; } if (y[2] >= e + 2 * r) { res = (Math.max(y[1], e + 2 * r) - e) / r; break; } }
    if (res === null) break;
    o.push({ t, ent: L[i][0], sai: L[j][0], res }); i = j;
  }
  return o.sort((a, b) => a.sai.localeCompare(b.sai) || a.ent.localeCompare(b.ent) || a.t.localeCompare(b.t));
}
const O = operacoes(), RES = O.map((x) => x.res);
/** Regra de redução: cada degrau [queda, fator] vale até a queda voltar a ficar abaixo de 2,5%. */
function conta(q, degraus = [], base = 0.02) {
  let s = 10000, topo = s, dd = 0, nivel = 0; const saldo = [s];
  for (const g of q) {
    const d = 1 - s / topo; let alvo = 0; degraus.forEach(([lim], k) => { if (d >= lim - 1e-12) alvo = k + 1; });
    if (alvo > nivel) nivel = alvo; else if (d < 0.025) nivel = 0;
    s *= 1 + g * base * (nivel ? degraus[nivel - 1][1] : 1); topo = Math.max(topo, s); dd = Math.max(dd, 1 - s / topo); saldo.push(s);
  }
  return { fim: s, dd: dd * 100, saldo };
}
const embaralha = (R, a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const med = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

test('aula de queda da conta: 30 minutos, 16 blocos, 4 perguntas, fontes e JSON em dia', () => {
  assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  const n = J.blocos.map((b) => V.texto(b).length); assert.ok(soma(n) / 14.2 >= 1800, soma(n) + ' letras'); assert.ok(n.length >= 15 && n.length <= 17); assert.ok(n.every((x) => x >= 1450 && x <= 1750), n.join(' '));
  assert.equal(J.blocos.filter((b) => b.q).length, 4); assert.ok(J.fontes.length >= 4);
  assert.ok(!/—/.test(le(`cursos/videoaulas/${ID}.cjs`)));
  for (const b of aula.blocos) for (const [, t] of b.f) if (t.k === 'bar') for (const x of t.i) { assert.ok(x[1] >= 0, b.t); assert.ok(x[2].length <= 11, x[2]); }
});

test('maior queda de cada ativo, ganho para voltar e quem voltou', () => {
  const r = {};
  for (const [t, L] of Object.entries(D)) {
    let topo = 0, ti = 0, q = 0, fundo, no; L.forEach((x, i) => { if (x[4] > topo) { topo = x[4]; ti = i; } if (1 - x[4] / topo > q) { q = 1 - x[4] / topo; fundo = i; no = ti; } });
    const volta = L.findIndex((x, i) => i > fundo && x[4] >= L[no][4]); r[t] = { q: q * 100, sobe: (q / (1 - q)) * 100, fundo: L[fundo][0], volta, queda: fundo - no, subida: volta - fundo, hoje: (1 - L.at(-1)[4] / topo) * 100 };
  }
  for (const [t, q] of [['BOVA11', 22], ['ITUB4', 25.5], ['GGBR4', 33.8], ['PETR4', 34.8], ['VALE3', 39.4], ['WEGE3', 39.4]]) perto(r[t].q, q);
  perto(r.BOVA11.sobe, 28.2); perto(r.GGBR4.sobe, 51, 0.1); perto(r.VALE3.sobe, 65); perto(r.WEGE3.sobe, 65, 0.1);
  assert.deepEqual(Object.keys(r).filter((t) => r[t].volta > 0), ['GGBR4']); assert.deepEqual([r.GGBR4.queda, r.GGBR4.subida], [80, 187]);
  assert.ok(['VALE3', 'PETR4', 'ITUB4', 'BOVA11'].every((t) => r[t].fundo >= '20261201'));
  assert.deepEqual([P('GGBR4', '20241209'), P('GGBR4', '20250408'), P('GGBR4', '20260107')], [21.15, 14, 21.27]);
  assert.ok(D.GGBR4.filter((x) => x[0] > '20241209' && x[0] < '20260107').every((x) => x[4] <= 21.15));
  assert.deepEqual([P('VALE3', '20260211'), P('VALE3', '20261216'), P('WEGE3', '20241211'), P('WEGE3', '20251008'), P('WEGE3', '20261221')], [90.09, 54.59, 58.55, 35.5, 47.64]);
  perto(100 * (1 - 47.64 / 58.55), 19, 0.5);
  assert.deepEqual([22, 25.5, 39.4].map((q) => Math.round((20000 * (1 - q / 100)) / 100) * 100), [15600, 14900, 12100]);
  diz('34 por cento', 'alta de 51', '22 por cento', 'Itaú, 25 e meio', 'Vale e WEG, 39 por cento', '65 por cento', 'Uma só', '187 pregões', '19 por cento abaixo', 'subir 28 por cento', '12.100');
});

test('os 23 episódios de queda de 10% e o dia comum', () => {
  const ep = [];
  for (const [t, L] of Object.entries(D)) { let topo = L[0][4], armado = true; L.forEach((x, i) => { if (x[4] > topo) { topo = x[4]; armado = true; } else if (armado && x[4] <= topo * 0.9) { armado = false; const resto = L.slice(i + 1), k = resto.findIndex((y) => y[4] >= topo), ate = k < 0 ? resto : resto.slice(0, k); ep.push({ t, d: x[0], volta: k < 0 ? null : k + 1, sobra: resto.length, fundo: 1 - Math.min(x[4], ...ate.map((y) => y[4])) / topo }); } }); }
  assert.equal(ep.length, 23); assert.equal(ep.filter((e) => e.fundo >= 0.2).length, 12);
  const prazo = (h) => { const v = ep.filter((e) => e.sobra >= h); return [v.filter((e) => e.volta && e.volta <= h).length, v.length]; };
  assert.deepEqual([prazo(60), prazo(120)], [[6, 19], [12, 18]]);
  const comum = (h) => { let n = 0, g = 0; for (const L of Object.values(D)) for (let i = 0; i + h < L.length; i++) { n++; if (L.slice(i + 1, i + 1 + h).some((x) => x[4] >= L[i][4] / 0.9)) g++; } return Math.round((100 * g) / n); };
  assert.deepEqual([comum(60), comum(120)], [39, 55]); perto(100 / 9, 11.1);
  assert.equal(ep.find((e) => e.t === 'ITUB4' && e.d === '20250728').volta, 23); assert.equal(ep.find((e) => e.t === 'WEGE3' && e.d === '20240118').volta, 26); assert.ok(ep.some((e) => e.t === 'BOVA11' && e.d === '20261026'));
  assert.deepEqual([P('ITUB4', '20250519'), P('ITUB4', '20250728'), P('ITUB4', '20250828'), P('WEGE3', '20240103'), P('WEGE3', '20240118'), P('WEGE3', '20240131'), P('WEGE3', '20240227'), P('BOVA11', '20261009'), P('BOVA11', '20261215')], [38.35, 34.47, 38.35, 36.85, 33.14, 32.34, 36.96, 205.55, 160.3]);
  diz('23 episódios', '19 casos', 'em 6', '12 de 18', '39 vezes em 100', 'Em 120, 55', 'doze chegaram', 'Vinte e três pregões', '26 pregões');
});

test('a curva da fila de exemplo, os meses e a trava de três stops', () => {
  assert.equal(O.length, 106); const c = conta(RES), s = c.saldo;
  assert.equal(Math.round(c.fim), 15922); perto(c.dd, 20.4);
  assert.deepEqual([s[39], s[56]].map(Math.round), [11686, 9307]); assert.deepEqual([O[38].sai.slice(0, 6), O[55].sai.slice(0, 6)], ['202503', '202508']); perto(100 * (1 - s[56] / 10000), 6.9);
  const volta = s.findIndex((x, i) => i > 56 && x >= s[39]); assert.equal(O[volta - 1].sai.slice(0, 6), '202511'); assert.ok(Math.max(...s.slice(56)) > 18000);
  const curva = aula.blocos.find((b) => b.t === 'A curva da sua conta').f[0][1].p;
  assert.deepEqual(curva, [0, 5, 10, 15, 20, 25, 30, 35, 39, 45, 50, 56, 60, 65, 70, 75, 80, 85, 90, 95, 100, 106].map((n) => [Math.round(n * 0.9), Math.round((Math.round(s[n]) - 8500) / 90)]));
  const mes = {}; for (const x of O) (mes[x.sai.slice(0, 6)] ||= []).push(x.res);
  const t = Object.entries(mes).map(([k, v]) => [k, +soma(v).toFixed(2), v]);
  assert.deepEqual([t.length, t.filter((x) => x[1] > 0).length, t.filter((x) => x[1] < 0).length, t.filter((x) => x[1] === 0).length, t.filter((x) => x[1] <= -3).length], [33, 16, 13, 4, 8]);
  const pior = t.reduce((a, b) => (b[1] < a[1] ? b : a)); assert.deepEqual([pior[0], pior[2].length, pior[2].every((x) => x < 0)], ['202403', 4, true]); perto(pior[1], -4.8);
  assert.ok(t.some((x) => x[1] >= 8));
  const fora = O.filter((x) => O.filter((y) => y.res <= 0 && y.sai.slice(0, 6) === x.ent.slice(0, 6) && y.sai < x.ent).length >= 3);
  assert.deepEqual([fora.length, fora.filter((x) => x.res > 0).length], [9, 3]); perto(soma(fora.map((x) => x.res)), -0.14, 0.005);
  diz('106 operações', '11.686', '9.307', 'menos de 7', '15.922', 'mais de 18 mil', '33 meses', '16 positivos, 13 negativos e 4 no zero', 'menos 4,8 vezes', 'cerca de 960', '2.400', '9 compras', '3 ganhos e 6 perdas');
});

test('o dia depois de uma queda de 3%', () => {
  const tudo = [], cai = [], sobe = [];
  for (const L of Object.values(D)) for (let i = 1; i < L.length - 1; i++) { const a = (L[i + 1][2] - L[i + 1][3]) / L[i][4], r = L[i][4] / L[i - 1][4] - 1; tudo.push(a); if (r <= -0.03) cai.push(a); if (r >= 0.03) sobe.push(a); }
  const tipico = med(tudo), acima = (v) => Math.round((100 * v.filter((x) => x > tipico).length) / v.length);
  assert.equal(cai.length, 144); perto(100 * media(cai), 2.88, 0.006); perto(100 * media(tudo), 2.05, 0.006); perto(100 * (media(cai) / media(tudo) - 1), 40, 1);
  assert.deepEqual([acima(cai), acima(sobe)], [73, 79]);
  const dia = (t, d) => { const i = ix(t, d), L = D[t]; return [100 * (L[i][4] / L[i - 1][4] - 1), 100 * ((L[i + 1][2] - L[i + 1][3]) / L[i][4])]; };
  for (const [t, d, q, a] of [['GGBR4', '20250404', -4.8, 7], ['PETR4', '20250808', -6.1, 1.5], ['WEGE3', '20250723', -8, 6.6]]) { const [x, y] = dia(t, d); perto(x, q); perto(y, a); }
  diz('144 casos', '2,9 por cento', '73 de cada 100', '79 em cada 100', 'cai 4,8 por cento', '7 por cento', 'cai 6,1 por cento', 'só 1,5', 'caiu 8 por cento', '6,6');
});

test('reduzir a mão: ordem real e dez mil ordens', () => {
  const um = [[0.05, 0.5]], dois = [[0.05, 0.5], [0.08, 0.25]];
  const r = conta(RES, um); assert.equal(Math.round(r.fim), 13741); perto(r.dd, 14);
  const R = S.rng(13), a = [], b = [], c = []; let melhor = 0;
  for (let v = 0; v < 10000; v++) { const q = embaralha(R, RES), x = conta(q), y = conta(q, um), z = conta(q, dois); a.push(x); b.push(y); c.push(z); if (y.fim > x.fim) melhor++; }
  const dd = (v) => med(v.map((x) => x.dd)), fim = (v) => Math.round(med(v.map((x) => x.fim))), caiu15 = (v) => v.filter((x) => x.dd >= 15).length / 100;
  perto(dd(a), 17.5); perto(dd(b), 12); perto(dd(c), 10.1); assert.deepEqual([fim(a), fim(b), fim(c)], [15922, 13526, 12254]);
  assert.equal(Math.round(melhor / 100), 1); assert.equal(Math.round(caiu15(a)), 75); assert.equal(Math.round(caiu15(b)), 14); perto(caiu15(c), 0.3);
  diz('13.741', 'pior queda de 14', 'de 17,5 para 12 por cento', '13.526', '1 de cada 100', '75 em 100 para 14 em 100', '12.254', 'menos de 1 de cada 100');
});

test('contas em reais dos limites e dos contratos', () => {
  perto((23500 - 21150) / 23500, 0.1, 1e-9); perto(100 * (0.1 / 0.9), 11.1); assert.equal(21150 - 20000, 1150); assert.equal(23500 - 21150, 2350); perto(0.2 / 0.8, 0.25, 1e-9);
  assert.equal(500 - 190 - 180, 130); assert.equal(Math.floor(130 / (250 * 0.2)), 2); assert.equal(Math.floor(130 / (7 * 10)), 1); assert.equal(15 * 10, 150); assert.equal(130 - 80, 50);
  assert.equal(1000 + (-400 + 150 - 500), 250); assert.equal(Math.floor((500 - 420) / 50), 1); assert.equal(3 * 500, 1500); assert.equal(4.8 * 200, 960); assert.equal(4.8 * 500, 2400);
  assert.equal(Math.floor(200 / (200 * 0.2)), 5); assert.equal(Math.round(200 * 1.4), 280); assert.equal(Math.floor(200 / (280 * 0.2)), 3); assert.equal(Math.floor(200 / 80), 2); assert.equal(Math.floor(200 / 120), 1);
  assert.equal(50 / 0.2, 250); assert.equal(50 / 10, 5); assert.deepEqual([0.01, 0.025, 0.05, 0.1].map((x) => x * 5000), [50, 125, 250, 500]);
  diz('11,1 por cento', 'Sobram 130 reais', 'Entram 2 contratos', 'sobram 250', 'Cabem 3', 'até 250 pontos', 'até 5 pontos', '1,66');
});
