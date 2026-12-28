'use strict';
/* Videoaula "Falsos rompimentos": refaz toda conta e estatística falada e confere que a fala traz o número. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const A = require('../cursos/videoaulas/tecnica-falso.cjs'), FALADO = A.blocos.flatMap((b) => b.f.map((x) => x[0])).join(' ');
const diz = (...s) => { for (const x of s) assert.ok(FALADO.includes(x), 'a fala não traz: ' + x); };
const B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações: [data, abertura, máxima, mínima, fechamento, volume]. Dividendo não é descontado. */
const D = Object.fromEntries(Object.entries(B3).map(([k, L]) => [k, L.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5] * f]; })]));
const media = (x) => x.reduce((a, b) => a + b, 0) / x.length, mediana = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const pc = (v, f) => Math.round((v.filter(f).length / v.length) * 100), n = (v, f) => v.filter(f).length, cem = (x) => Math.round(x * 100) / 100;
const ix = (a, d) => { const i = B3[a].findIndex((x) => x[0] === d); assert.ok(i >= 0, a + d); return i; }, P = (a, d) => B3[a][ix(a, d)];
const maxAntes = (a, d, k = 20) => Math.max(...B3[a].slice(ix(a, d) - k, ix(a, d)).map((x) => x[2])), minAntes = (a, d, k = 20) => Math.min(...B3[a].slice(ix(a, d) - k, ix(a, d)).map((x) => x[3]));

/** Rompimento: fecha acima da maior máxima de 20 pregões; um caso a cada 10 pregões. Falha: fecha de volta abaixo em até 5. */
function rompimentos() {
  const r = [];
  for (const [t, L] of Object.entries(D)) {
    const c = L.map((x) => x[4]); let ult = -99, o = 0; const obv = L.map((x, i) => (i ? (o += c[i] > c[i - 1] ? x[5] : c[i] < c[i - 1] ? -x[5] : 0) : 0));
    for (let i = 20; i < L.length - 10; i++) {
      const h = Math.max(...L.slice(i - 20, i).map((x) => x[2])); if (!(c[i] > h && i - ult > 10)) continue; ult = i; const [, , hi, lo] = L[i], k = L.slice(i + 1, i + 6).findIndex((x) => x[4] < h);
      r.push({ t, dist: c[i] / h - 1, pos: (c[i] - lo) / (hi - lo), acima: i < 199 ? null : c[i] > media(c.slice(i - 199, i + 1)), falha: k >= 0, dia: k + 1, obv: obv[i] > Math.max(...obv.slice(i - 20, i)) });
    }
  }
  return r;
}
/** Nível sem história: à distância d abaixo do fechamento de um dia qualquer. */
function inventado(d) { const v = []; for (const L of Object.values(D)) for (let i = 20; i < L.length - 10; i++) v.push(L.slice(i + 1, i + 6).some((x) => x[4] < L[i][4] / (1 + d))); return pc(v, Boolean); }
/** dir 1: upthrust (fura a máxima de k pregões e fecha nela ou abaixo). dir -1: mola. Um caso a cada 5 pregões. */
function falsos(k, dir) {
  const r = [];
  for (const [t, L] of Object.entries(D)) { let ult = -99; for (let i = k; i < L.length - 10; i++) { const w = L.slice(i - k, i), x = L[i], nivel = dir > 0 ? Math.max(...w.map((y) => y[2])) : Math.min(...w.map((y) => y[3])), outro = dir > 0 ? Math.min(...w.map((y) => y[3])) : Math.max(...w.map((y) => y[2])); if ((dir > 0 ? x[2] > nivel && x[4] <= nivel : x[3] < nivel && x[4] >= nivel) && i - ult > 5) { ult = i; r.push({ t, L, i, nivel, outro, r10: L[i + 10][4] / x[4] - 1, vol: x[5] / media(L.slice(i - 20, i).map((y) => y[5])) }); } } }
  return r;
}
/** Regra da aula: gatilho 1 centavo além do candle falso em até 3 pregões (cancela se o stop passar antes); stop 1 centavo além do falso; alvo entre o nível (0) e a outra ponta (1); no mesmo dia vale o stop. */
function opera(k, dir, q) {
  const o = [];
  for (const f of falsos(k, dir)) {
    const { L } = f, x = L[f.i], gat = dir > 0 ? x[3] - 0.01 : x[2] + 0.01, st = dir > 0 ? x[2] + 0.01 : x[3] - 0.01, alvo = f.nivel - (f.nivel - f.outro) * q; let e = null, j0;
    for (let j = f.i + 1; j <= f.i + 3 && j < L.length; j++) { const y = L[j]; if (dir > 0 ? y[3] <= gat : y[2] >= gat) { e = dir > 0 ? Math.min(gat, y[1]) : Math.max(gat, y[1]); j0 = j; break; } if (dir > 0 ? y[2] >= st : y[3] <= st) break; }
    if (e === null || dir * (e - alvo) <= 0) continue; const risco = Math.abs(st - e);
    for (let j = j0; j < L.length; j++) { const y = L[j]; let p = null; if (dir > 0 ? y[2] >= st : y[3] <= st) p = j === j0 ? st : dir > 0 ? Math.max(st, y[1]) : Math.min(st, y[1]); else if (j > j0 && (dir > 0 ? y[3] <= alvo : y[2] >= alvo)) p = dir > 0 ? Math.min(alvo, y[1]) : Math.max(alvo, y[1]); if (p !== null) { o.push({ t: f.t, d: x[0], e, st, alvo, res: (-dir * (p - e)) / risco, paga: Math.abs(alvo - e) / risco, p, sai: y[0] }); break; } }
  }
  return o;
}
const op = (t, d, k, dir) => opera(k, dir, 1).find((x) => x.t === t && x.d === d);

test('rompimentos de 20 pregões: quantos voltam, contra um nível inventado, por distância, pavio, OBV e média de 200', () => {
  const r = rompimentos(), falha = (x) => x.falha;
  assert.deepEqual([r.length, n(r, falha), pc(r, falha), n(r, (x) => x.falha && x.dia <= 2), inventado(mediana(r.map((x) => x.dist)))], [123, 68, 55, 46, 58]);
  assert.equal(r.length - 68, 55); diz('123 rompimentos', '68 fecharam de volta', '55 em cada 100', '46 já tinham voltado', '58 em cada 100', '55 em 123');
  const perto = r.filter((x) => x.dist < 0.01), longe = r.filter((x) => x.dist >= 0.01);
  assert.deepEqual([perto.length, n(perto, falha), pc(perto, falha), longe.length, n(longe, falha), pc(longe, falha), inventado(mediana(perto.map((x) => x.dist))), inventado(mediana(longe.map((x) => x.dist)))], [78, 49, 63, 45, 19, 42, 65, 36]);
  diz('49 de 78 casos', '63 em cada 100', '19 de 45', '42 em cada 100', '65 de cada 100', 'contra 63', 'em 36, contra 42');
  const cima = r.filter((x) => x.pos >= 2 / 3), baixo = r.filter((x) => x.pos < 0.5);
  assert.deepEqual([cima.length, n(cima, falha), pc(cima, falha), baixo.length, n(baixo, falha)], [94, 52, 55, 11, 5]); diz('52 de 94 casos', '5 de 11');
  const com = r.filter((x) => x.obv), sem = r.filter((x) => !x.obv);
  assert.deepEqual([com.length, n(com, falha), pc(com, falha), sem.length, n(sem, falha), pc(sem, falha)], [76, 40, 53, 47, 28, 60]); diz('40 de 76', '53 em cada 100', '28 de 47', '60 em cada 100', 'sete pontos');
  const a = r.filter((x) => x.acima === true), b = r.filter((x) => x.acima === false);
  assert.deepEqual([a.length, n(a, falha), pc(a, falha), b.length, n(b, falha), pc(b, falha)], [78, 40, 51, 13, 9, 69]); diz('40 de 78', '51 em cada 100', '9 de 13', '69 em cada 100');
});

test('mola e upthrust contra o dia comum, e o volume da mola', () => {
  const m = falsos(20, -1), u = falsos(20, 1), todos = [];
  for (const L of Object.values(D)) for (let i = 20; i < L.length - 10; i++) todos.push(L[i + 10][4] / L[i][4] - 1);
  assert.deepEqual([m.length, n(m, (x) => x.r10 > 0), pc(m, (x) => x.r10 > 0), pc(todos, (x) => x > 0)], [131, 80, 61, 53]); assert.equal(100 - 61, 39);
  assert.equal(media(m.map((x) => x.r10 * 100)).toFixed(1), '1.3'); assert.equal(media(todos.map((x) => x * 100)).toFixed(1), '0.4');
  assert.deepEqual([u.length, n(u, (x) => x.r10 < 0), pc(u, (x) => x.r10 < 0), pc(todos, (x) => x < 0)], [173, 80, 46, 47]);
  const m40 = falsos(40, -1); assert.ok(pc(m40, (x) => x.r10 > 0) > 53 && media(m40.map((x) => x.r10)) > media(todos));
  diz('131 molas', 'em 80 delas, 61 em cada 100', '53 de cada 100', '1,3 por cento', '0,4', '173 casos', '46 em cada 100. Num dia comum, 47', 'em 39 de cada 100');
  const baixo = m.filter((x) => x.vol < 1), alto = m.filter((x) => x.vol >= 1), sobe = (x) => x.r10 > 0;
  assert.deepEqual([baixo.length, n(baixo, sobe), pc(baixo, sobe), alto.length, n(alto, sobe), pc(alto, sobe)], [59, 40, 68, 72, 40, 56]); diz('40 de 59', '68 em cada 100', '40 de 72', '56 em cada 100', 'Doze pontos');
  assert.ok([D.PETR4, D.ITUB4, D.GGBR4, D.WEGE3, D.BOVA11, D.VALE3].filter((L) => L.at(-1)[4] > L[0][4]).length === 5); diz('cinco desses seis ativos');
});

test('operar a falha: venda no upthrust, compra na mola, alvo no meio e níveis de 40 pregões', () => {
  const g = (x) => x.res > 0, res = (v) => cem(media(v.map((x) => x.res)));
  const conta = (k, dir, q) => { const v = opera(k, dir, q); return [v.length, n(v, g), res(v)]; };
  assert.deepEqual(conta(20, 1, 1), [104, 22, -0.16]); assert.deepEqual(conta(20, -1, 1), [85, 19, 0.08]); assert.deepEqual([104 - 22, 85 - 19], [82, 66]);
  assert.deepEqual(conta(20, 1, 0.5), [98, 32, -0.17]); assert.deepEqual(conta(20, -1, 0.5), [85, 38, 0.08]);
  assert.deepEqual(conta(40, 1, 1), [57, 8, -0.41]); assert.deepEqual(conta(40, -1, 1), [49, 9, 0.5]);
  assert.equal(Math.round(22 / 1.04), 21); assert.equal(Math.round(19 / 0.85), 22); assert.equal(200 * 0.16, 32); assert.equal(200 * 0.08, 16);
  const paga = mediana([...opera(20, 1, 1), ...opera(20, -1, 1)].map((x) => x.paga)); assert.ok(paga > 3.7 && paga < 4.3, paga); assert.equal(1 / (1 + 4), 0.2);
  const forte = opera(40, -1, 1).map((x) => x.res).sort((a, b) => b - a); assert.ok(media(forte.slice(2)) < media(forte) / 2, 'sem as duas maiores muda a história');
  diz('104 operações encerradas', 'só 22 ganhos, 21 em cada 100', 'menos 0,16', '32 reais', '85 operações e 19 ganhos', '22 em cada 100', 'mais 0,08', '16 reais', '32 em 98', 'menos 0,17', '38 em 85', '57 operações, 8 ganhos, menos 0,41', '49 operações, 9 ganhos, mais 0,50', '104 vendas');
});

test('casos reais falados: Itaú, Vale e Petrobras', () => {
  /* Itaú */
  assert.equal(maxAntes('ITUB4', '20260921'), 43.15); assert.deepEqual([P('ITUB4', '20260921')[2], P('ITUB4', '20261006')[2], maxAntes('ITUB4', '20261006')], [43.25, 50.85, 50.68]); assert.ok(P('ITUB4', '20260921')[4] < 43.15 && P('ITUB4', '20261006')[4] < 50.68); assert.ok(P('ITUB4', '20261028')[3] < 40);
  const a = op('ITUB4', '20260921', 20, 1), b = op('ITUB4', '20261006', 20, 1); assert.deepEqual([cem(a.e), cem(a.st), a.res, a.sai], [42.69, 43.26, -1, '20260922']); assert.deepEqual([cem(b.e), cem(b.st), cem(b.alvo), cem(b.res), b.sai], [49.72, 50.86, 41.2, 7.47, '20261026']); assert.equal(P('ITUB4', '20260922')[2], 43.44);
  diz('43,25', '50,85', '42,69', '43,26', '43,44', '49,72', '50,86', '41,20', '7,47 vezes');
  /* Vale, mola de agosto de 2024 */
  assert.equal(minAntes('VALE3', '20240814'), 55.9); assert.deepEqual(P('VALE3', '20240814').slice(2, 5), [56.09, 55.48, 56]); const v = op('VALE3', '20240814', 20, -1);
  assert.deepEqual([cem(v.e), cem(v.st), v.alvo, cem(v.res), v.sai, v.p], [56.1, 55.47, 62.02, 10.32, '20240926', 62.6]); assert.equal(Math.floor(200 / 0.63), 317); assert.equal(Math.round((317 * (62.6 - 56.1)) / 10) * 10, 2060); assert.equal(P('VALE3', '20240910')[3], 55.93);
  assert.ok(Math.abs(falsos(20, -1).find((x) => x.t === 'VALE3' && x.L[x.i][0] === '20240814').vol - 2) < 0.1);
  diz('55,90', '55,48', '56,00', '56,09', '56,10', '55,47', '63 centavos', '317 ações', '62,02', '55,93', '62,60', '10,32 vezes', '2.060 reais');
  /* Petrobras, salto de março de 2024 */
  assert.equal(minAntes('PETR4', '20240305'), 39.83); assert.deepEqual(P('PETR4', '20240305').slice(3, 5), [39.61, 39.96]); const p = op('PETR4', '20240305', 20, -1);
  assert.deepEqual([cem(p.e), cem(p.st), p.p, p.sai, cem(p.res)], [40.38, 39.6, 35.9, '20240308', -5.74]); assert.equal(Math.floor(200 / 0.78), 256); assert.equal(cem(40.38 - 35.9), 4.48); assert.equal(Math.round(256 * 4.48), 1147);
  diz('39,83', '39,61', '39,96', '40,38', '39,60', '78 centavos', '256 ações', '35,90', '4,48', '5,74 vezes', '1.147');
  /* Vale, upthrust de março de 2025 */
  assert.equal(maxAntes('VALE3', '20250327'), 58.24); assert.deepEqual([P('VALE3', '20250327')[2], P('VALE3', '20250327')[4]], [58.45, 58.15]); const w = op('VALE3', '20250327', 20, 1);
  assert.deepEqual([cem(w.e), cem(w.st), w.alvo, cem(w.res)], [57.6, 58.46, 53.15, 5.17]); assert.equal(ix('VALE3', w.sai) - ix('VALE3', '20250327'), 6); diz('58,24', '58,45', '58,15', '57,60', '58,46', '53,15', '5,17 vezes', 'Seis pregões depois');
});

test('contas de mão: ações, mini-índice e perguntas', () => {
  assert.deepEqual([Math.round(240 / 0.4), Math.round(240 / 1.2)], [600, 200]); diz('600 ações', '200 no segundo');
  assert.equal(180265 - 179875, 390); assert.equal(390 * 0.2, 78); assert.equal(Math.floor(240 / 78), 3); diz('179.875', '180.265', '390 pontos', '78 reais', '3 contratos');
  assert.equal(Math.floor(250 / (500 * 0.2)), 2); const q = A.blocos.filter((b) => b.q).map((b) => b.q); assert.equal(q[3].o[q[3].c], '2'); assert.ok(new Set(q.map((x) => x.c)).size >= 3);
});

test('tamanho, formato, fontes e JSON em dia', () => {
  const a = JSON.parse(le('src/studies/videoaulas/tecnica-falso.json')), letras = a.blocos.map((b) => V.texto(b).length), total = letras.reduce((x, y) => x + y, 0);
  assert.equal(le('src/studies/videoaulas/tecnica-falso.json'), G.montar('tecnica-falso')); assert.ok(total / 14.2 >= 1800, total); assert.ok(a.blocos.length >= 15 && a.blocos.length <= 17); assert.ok(letras.every((x) => x <= G.LIMITE), letras.join());
  assert.equal(a.blocos.filter((b) => b.q).length, 4); assert.ok(a.fontes.length >= 5); assert.doesNotMatch(JSON.stringify(a), /—/);
  for (const b of a.blocos) for (const f of b.f) if (f.t.k === 'bar') assert.ok(f.t.i.every((x) => x[1] >= 0 && x[2].length <= 11), JSON.stringify(f.t.i));
});
