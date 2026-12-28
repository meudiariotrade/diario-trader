'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), S = require('../cursos/risco/sim.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'psicologia-tilt', B3 = S.B3, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
/* Séries ajustadas pelas bonificações (dividendo não é descontado): [data, abertura, máxima, mínima, fechamento]. */
const D = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f]; })]));
const aula = JSON.parse(le(`src/studies/videoaulas/${ID}.json`)), fala = aula.blocos.flatMap((b) => b.f.map((f) => f.d)).join(' ');
const diz = (...t) => { for (const x of t) assert.ok(fala.includes(x), 'a fala não diz: ' + x); };
const perto = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), P = (a, d) => B3[a].find((x) => x[0] === d);
const soma = (v) => v.reduce((a, b) => a + b, 0), media = (v) => soma(v) / v.length, cem = (n, t) => Math.round((n / t) * 100), meio = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const qtd = (risco, orc = 100) => Math.floor(orc / risco + 1e-9);


/** Correção: duas máximas cada vez menores e o dia passa a máxima anterior. Stop 1 centavo abaixo das 3 últimas mínimas. */
const E = [];
for (const [t, v] of Object.entries(D)) for (let i = 5; i < v.length; i++) {
  if (!(v[i - 1][2] < v[i - 2][2] && v[i - 2][2] < v[i - 3][2] && v[i][2] > v[i - 1][2])) continue;
  const e = Math.max(v[i - 1][2] + 0.01, v[i][1]), st = Math.min(v[i - 1][3], v[i - 2][3], v[i - 3][3]) - 0.01;
  if (e > st) E.push({ t, v, i, d: v[i][0], e, st, r: e - st });
}
/** Stop (ou abertura, se abriu abaixo), alvo de 2 vezes, ou fechamento do 20º pregão. A partir do dia seguinte; no dia com os dois, vale o stop. */
function op(v, i, e, st) { const alvo = e + 2 * (e - st); for (let j = i + 1; j <= i + 20; j++) { const x = v[j]; if (x[3] <= st) return { px: Math.min(st, x[1]), j, w: 'stop' }; if (x[2] >= alvo) return { px: Math.max(alvo, x[1]), j, w: 'alvo' }; } return { px: v[i + 20][4], j: i + 20, w: 'prazo' }; }
const C = E.filter((o) => o.i + 60 < o.v.length).map((o) => { const s = op(o.v, o.i, o.e, o.st); return { ...o, ...s, vr: (s.px - o.e) / o.r }; });
const STOPS = C.filter((o) => o.w === 'stop');
/** Recompra no fechamento do dia do stop, mesma distância. */
const volta = (o, j) => { const e = o.v[j][4], q = op(o.v, j, e, e - o.r); return { ...q, e, vr: (q.px - e) / o.r }; };
const SEGURA = STOPS.map((o) => { let k = o.j + 1; while (k <= o.i + 60 && o.v[k][2] < o.e) k++; const voltou = k <= o.i + 60, pior = Math.min(...o.v.slice(o.j, (voltou ? k : o.i + 60) + 1).map((x) => x[3])), piorTudo = Math.min(...o.v.slice(o.j, o.i + 61).map((x) => x[3]));
  return { ...o, voltou, dias: k - o.j, vr2: voltou ? 0 : (o.v[o.i + 60][4] - o.e) / o.r, fundoAte: (pior - o.e) / o.r, piorTudo }; });
const na = (o) => o.d <= '20250630';

test('aula do tilt: 30 minutos, 4 perguntas, limite por bloco, fontes, JSON em dia', () => {
  const tam = aula.blocos.map((b) => V.texto(b).length), tot = soma(tam);
  assert.ok(tot >= 25900 && tot <= 27500 && tot / 14.2 >= 1800, tot + ' letras'); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17); assert.ok(Math.max(...tam) <= G.LIMITE);
  assert.equal(aula.blocos.filter((b) => b.q).length, 4); assert.ok(aula.fontes.length >= 4); assert.equal(G.montar(ID), le(`src/studies/videoaulas/${ID}.json`));
  assert.doesNotMatch(le(`cursos/videoaulas/${ID}.cjs`), /—/); for (const b of aula.blocos) for (const { t } of b.f) { if (t.k === 'bar') for (const i of t.i) assert.ok(i[1] >= 0 && i[2].length <= 11, i[2]); if (t.k === 'lis') { assert.ok(t.i.length <= 6); for (const i of t.i) assert.ok(i.length <= 52, i); } }
});
test('a fila com stop: 490 compras', () => {
  assert.equal(C.length, 490); assert.deepEqual(['stop', 'alvo', 'prazo'].map((w) => C.filter((o) => o.w === w).length), [296, 177, 17]); perto(media(C.map((o) => o.vr)), 0.11);
  diz('Foram 490 compras', '296 pararam no stop', '177 chegaram ao alvo', '0,11 vez o risco');
});
test('revanche contra um dia comum e contra o próximo sinal', () => {
  const r = STOPS.map((o) => volta(o, o.j)); assert.equal(r.length, 296); assert.deepEqual([r.filter((x) => x.w === 'stop').length, r.filter((x) => x.w === 'alvo').length], [182, 105]); perto(media(r.map((x) => x.vr)), 0.09);
  const comum = STOPS.map((o) => { const dist = o.r / o.e, l = []; for (let i = 5; i + 20 < o.v.length; i++) { const e = o.v[i][4]; l.push((op(o.v, i, e, e - e * dist).px - e) / (e * dist)); } return media(l); }); perto(media(comum), 0.1);
  const prox = STOPS.map((o) => C.find((p) => p.t === o.t && p.i > o.j)).filter(Boolean); perto(media(prox.map((o) => o.vr)), 0.11);
  diz('182 pararam no stop', '105 chegaram ao alvo', '0,09 vez o risco', 'média de 0,10', 'depois do stop: 0,11');
});
test('até três recompras em fila', () => {
  const f = STOPS.map((o) => { let j = o.j, n = 0, s = -1; while (n < 3) { const q = volta(o, j); n++; s += q.vr; if (q.w !== 'stop') return { s, todas: false }; j = q.j; } return { s, todas: true }; });
  const t = f.filter((x) => x.todas).length; assert.deepEqual([t, cem(t, 296)], [52, 18]); perto(media(f.map((x) => x.s)), -0.61); perto(Math.min(...f.map((x) => x.s)), -9.25, 0.01);
  diz('Em 52 das 296', '18 em cada 100', 'passou de 9 vezes', 'menos 0,61');
});
test('segurar até voltar, contra o stop', () => {
  const v = SEGURA.filter((x) => x.voltou), n = SEGURA.filter((x) => !x.voltou); assert.deepEqual([v.length, n.length], [265, 31]); assert.equal(cem(265, 296), 90); assert.equal(meio(v.map((x) => x.dias)), 4);
  perto(media(SEGURA.map((x) => x.vr2)), -0.61); perto(media(STOPS.map((x) => x.vr)), -1.11);
  perto(media(SEGURA.filter(na).map((x) => x.vr2)), -0.83); perto(media(STOPS.filter(na).map((x) => x.vr)), -1.15); perto(media(SEGURA.filter((o) => !na(o)).map((x) => x.vr2)), -0.33); perto(media(STOPS.filter((o) => !na(o)).map((x) => x.vr)), -1.07);
  perto(media(n.map((x) => x.vr2)), -5.87); perto(Math.min(...n.map((x) => x.vr2)), -12.8, 0.01); assert.equal(v.filter((x) => x.fundoAte <= -3).length, 77);
  diz('em 265 das 296', 'Quase 90 em cada 100', 'quatro pregões', 'menos 0,61', 'menos 1,11', 'menos 0,83 contra 1,15', 'menos 0,33 contra 1,07', 'quase 6 vezes', 'quase 13 vezes', '1.280', 'Em 77 delas');
});
test('preço médio: dobra no preço do stop', () => {
  const r = STOPS.map((o) => { const e2 = Math.min(o.st, o.v[o.j][1]), med = (o.e + e2) / 2, fundo = o.st - o.r;
    for (let j = o.j; j <= o.i + 60; j++) { const x = o.v[j]; if (x[3] <= fundo) return { w: 'fundo', vr: (2 * Math.min(fundo, x[1]) - o.e - e2) / o.r }; if (j > o.j && x[2] >= med) return { w: 'medio', vr: (2 * Math.max(med, x[1]) - o.e - e2) / o.r }; }
    return { w: 'prazo', vr: (2 * o.v[o.i + 60][4] - o.e - e2) / o.r }; });
  assert.deepEqual(['medio', 'fundo', 'prazo'].map((w) => r.filter((x) => x.w === w).length), [161, 135, 0]); perto(media(r.filter((x) => x.w === 'fundo').map((x) => x.vr)), -3, 0.05); perto(media(r.map((x) => x.vr)), -1.16);
  diz('Em 161 vezes', 'Em 135', '3 vezes o risco inicial', 'menos 1,16', 'menos 1,11');
});
test('dobrar a mão na fila de 490 e numa conta de 10 mil', () => {
  const fila = [...C].sort((a, b) => a.d.localeCompare(b.d) || a.t.localeCompare(b.t)); let c = 0, mx = 0; for (const o of fila) { c = o.vr < 0 ? c + 1 : 0; mx = Math.max(mx, c); }
  assert.deepEqual([fila.filter((o) => o.vr < 0).length, mx, 100 * 2 ** mx], [297, 13, 819200]);
  const conta = {}; for (const t of Object.keys(D)) { let s = 10000, aposta = 100, i = 0, quebra = null, seq = 0, maior = 0; const l = fila.filter((o) => o.t === t);
    for (const o of l) { seq = o.vr < 0 ? seq + 1 : 0; maior = Math.max(maior, seq); } for (const o of l) { if (aposta > s) { quebra = i; break; } s += aposta * o.vr; aposta = o.vr < 0 ? aposta * 2 : 100; i++; }
    conta[t] = { s: Math.round(s), quebra, fixa: Math.round(10000 + 100 * soma(l.map((o) => o.vr))), maior, prox: aposta }; }
  assert.deepEqual(Object.keys(conta).filter((t) => conta[t].quebra !== null), ['PETR4', 'VALE3', 'WEGE3']);
  assert.deepEqual(['PETR4', 'VALE3', 'WEGE3'].map((t) => conta[t].fixa), [9197, 11851, 11055]); assert.deepEqual(['ITUB4', 'GGBR4', 'BOVA11'].map((t) => conta[t].s), [37670, 27994, 33434]); assert.deepEqual(['ITUB4', 'GGBR4', 'BOVA11'].map((t) => conta[t].fixa), [11668, 11469, 10316]);
  assert.deepEqual([conta.VALE3.quebra, conta.VALE3.prox, conta.VALE3.s, 10000 - conta.VALE3.s], [6, 6400, 3070, 6930]); assert.deepEqual([conta.PETR4.maior, 100 * 2 ** 12], [12, 409600]); assert.ok(Object.values(conta).every((x) => x.fixa > 0));
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => 100 * 2 ** n), [200, 400, 800, 1600, 3200]); assert.equal(100 + 200 + 400 + 800 + 1600, 3100);
  diz('297 deram perda', 'foi de 13', '819.200', '12 stops seguidos', '409.600', '9.197, 11.851 e 11.055', '37.670', '27.994', '33.434', '11.668, 11.469 e 10.316', 'Na sétima operação');
});
test('casos reais e contas dos exemplos', () => {
  const ok = (l) => { for (const [a, d, c, v] of l) perto(P(a, d)[c], v); }, acha = (t, d) => C.find((o) => o.t === t && o.d === d);
  const w = acha('WEGE3', '20250214'); perto(w.e, 53.04); perto(w.st, 51.59); assert.equal(w.v[w.j][0], '20250221');
  const a = volta(w, w.j), b = volta(w, a.j), c = volta(w, b.j); assert.deepEqual([a.e, b.e, c.e], [52.95, 51.55, 47.85]); assert.deepEqual([a.w, b.w, c.w], ['stop', 'stop', 'stop']); assert.equal(c.j && w.v[c.j][0], '20250306');
  assert.equal(Math.round(qtd(w.r) * (w.e - w.px + a.e - a.px + b.e - b.px + c.e - c.px)), 411); diz('custaram 411');
  const bo = acha('BOVA11', '20240417'); perto(bo.st, 120.14); assert.equal(bo.v[bo.j][0], '20240418'); const rb = volta(bo, bo.j); perto(rb.e, 120.48); assert.equal(rb.w, 'alvo'); assert.equal(bo.v[rb.j][0], '20240429');
  const va = SEGURA.find((o) => o.t === 'VALE3' && o.d === '20240111'); perto(va.e, 72.8); perto(va.st, 71.94); assert.equal(va.v[va.j][0], '20240112'); assert.equal(va.voltou, false); assert.equal(va.v[va.i + 60][0], '20240409'); perto(va.vr2, -11.9, 0.05); perto(va.e - 62.55, 10.25); ok([['VALE3', '20240112', 3, 71.64], ['VALE3', '20240409', 4, 62.55]]);
  const g = SEGURA.find((o) => o.t === 'GGBR4' && o.d === '20250324'); perto(g.e, 17.26); perto(g.st, 17.01); assert.equal(g.voltou, true); perto(g.fundoAte, -14.08, 0.01); ok([['GGBR4', '20250409', 3, 13.74], ['GGBR4', '20250609', 2, 17.92]]); perto((17.26 - 13.74) / 17.26, 0.2, 0.005);
  const bm = acha('BOVA11', '20240731'); perto(bm.e, 123.44); perto(bm.st, 122.43); ok([['BOVA11', '20240805', 1, 119.88], ['BOVA11', '20240802', 3, 122.2]]); assert.equal(qtd(bm.r), 99); assert.equal(Math.round(99 * (123.44 - 119.88 + 122.43 - 119.88)), 605);
  const p = acha('PETR4', '20240306'); perto(p.e, 40.38); perto(p.st, 39.6); ok([['PETR4', '20240308', 1, 35.9]]); assert.equal(Math.round(qtd(p.r) * (p.e - 35.9)), 573);
  /* mini-índice: R$ 0,20 o ponto */
  assert.equal(150 * 0.2 * 4, 120); assert.deepEqual([250 - 120, 250 - 240, 150 * 0.2], [130, 10, 30]); diz('120 reais por tentativa', 'sobram 10 reais', 'custaria 30');
});
