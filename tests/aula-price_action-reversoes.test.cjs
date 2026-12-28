'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ID = 'price_action-reversoes', B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, AJ = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, E = 1e-9;
/* Mesmo período do capítulo (até 18/12/2026), ajustado pelas bonificações; dividendo não é descontado. [data, abertura, máxima, mínima, fechamento] */
const D = Object.values(Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218').map((x) => { let f = 1; for (const [d, m] of AJ[k] || []) if (x[0] < d) f *= m; return [x[0], x[1] / f, x[2] / f, x[3] / f, x[4] / f, x[5]]; })])));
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
test('formato: 30 minutos ou mais, 4 perguntas, limite por bloco, JSON em dia e sem travessão', () => {
  assert.equal(JSON.stringify(aula), G.montar(ID)); assert.ok(aula.blocos.length >= 15 && aula.blocos.length <= 17);
  const n = aula.blocos.map((b) => V.texto(b).length), total = n.reduce((a, b) => a + b, 0); for (const x of n) assert.ok(x >= 1400 && x <= 1750, String(x)); assert.ok(total >= 25900 && total <= 27600 && total / 14.2 >= 1800, String(total));
  const q = aula.blocos.filter((b) => b.q); assert.equal(q.length, 4); assert.ok(new Set(q.map((b) => b.q.c)).size >= 3); assert.ok(aula.fontes.length >= 4); assert.ok(!JSON.stringify(aula).includes('—'));
  for (const b of aula.blocos) for (const f of b.f) if (f.t.k === 'bar') for (const [, v] of f.t.i) assert.ok(v >= 0);
});

const taxa = (v) => d1(v.filter((x) => x.g).length, v.length), gan = (v) => v.filter((x) => x.g).length, mc = (v) => Math.round(1000 * media(v.map((x) => x.com))) / 10;

/* Duplo: s=1 é fundo duplo (dois fundos), s=-1 é topo duplo. Decide pelo fechamento, do 4º ao 40º pregão depois do segundo extremo. */
function duplos(s) {
  const col = s > 0 ? 3 : 2, o = [];
  for (const k of D) {
    const p = pivos(k, col);
    for (let n = 1; n < p.length; n++) {
      const i = p[n - 1], j = p[n];
      if (j - i < 5 || j - i > 40 || j < 50 || Math.abs(k[j][col] / k[i][col] - 1) > 0.015 + E) continue;
      const mid = s > 0 ? max(k, i, j + 1) : min(k, i, j + 1), ext = s > 0 ? Math.min(k[i][3], k[j][3]) : Math.max(k[i][2], k[j][2]);
      if ((s * (mid - ext)) / Math.min(mid, ext) < 0.03 - E || k.slice(j + 1, j + 4).some((x) => s * (x[4] - mid) > 0)) continue;
      let q = j + 4, conf = null; for (; q < Math.min(k.length, j + 41); q++) { if (s * (k[q][4] - mid) > 0) { conf = true; break; } if (s * (k[q][4] - ext) < 0) { conf = false; break; } }
      if (conf === null) continue;
      const x = { k, conf, q, mid, ext, fura: s * (k[j][col] - k[i][col]) < 0, seco: k[j][5] < k[i][5], antes: s * (k[i][col] / k[Math.max(0, i - 20)][4] - 1) };
      if (conf) {
        const e = k[q][4], alvo = mid + (mid - ext), r = roda(k, q, alvo, ext, s);
        if (r) { let v = false; for (let y = q + 1; y <= Math.min(k.length - 1, q + 10); y++) if (s * (k[y][col] - mid) <= E) v = true; Object.assign(x, { r: true, g: r.g, ret: s * (r.s / e - 1), com: comum(k, e, alvo, ext, s), volta: v, janela: q + 10 < k.length, forte: k[q][5] > media(k.slice(q - 20, q).map((c) => c[5])) }); }
      } else {
        /* A falha: entra contra o padrão no fechamento que passou do extremo, stop no meio, alvo na altura da figura. */
        const e = k[q][4], alvo = e - (mid - ext), r = roda(k, q, alvo, mid, -s); if (r) x.falha = { g: r.g, com: comum(k, e, alvo, mid, -s) };
      }
      o.push(x);
    }
  }
  return o;
}
const F = duplos(1), Tp = duplos(-1), n = (v, f = () => true) => v.filter(f).length, par = (v, f) => [n(v, f), v.length], alvo = (v) => [gan(v), v.length];

test('fundo duplo e topo duplo: confirmação, alvo e dia comum', () => {
  const cf = F.filter((x) => x.r), ct = Tp.filter((x) => x.r);
  assert.deepEqual([F.length, n(F, (x) => x.conf), Tp.length, n(Tp, (x) => x.conf)], [63, 38, 66, 30]);
  assert.deepEqual([alvo(cf), alvo(ct), taxa(cf), mc(cf), taxa(ct), mc(ct)], [[28, 38], [15, 30], 73.7, 65.9, 50, 49.2]);
  assert.deepEqual([d1(38, 63), d1(30, 66)], [60.3, 45.5]); perto(pct(cf.map((x) => x.ret)), 1.92); perto(pct(ct.map((x) => x.ret)), -0.91);
  diz('Em 63 casos', '28 de 38 casos, quase 74', '66 vezes em cada 100', 'No fundo duplo, 74', '8 pontos', 'Foram 66 topos duplos', 'Só 30 confirmaram, ou 45 em cada 100', 'tinham sido 60', 'em 15. Metade', 'um dia comum, 49', 'menos 0,91 por cento');
});

test('segundo fundo que fura, volume e queda anterior', () => {
  const fura = F.filter((x) => x.fura), acima = F.filter((x) => !x.fura), seco = F.filter((x) => x.seco), cheio = F.filter((x) => !x.seco), cai = F.filter((x) => x.antes <= -0.08), sem = F.filter((x) => x.antes > -0.08), conf = (x) => x.conf;
  assert.deepEqual([par(fura, conf), par(acima, conf), par(seco, conf), par(cheio, conf), par(cai, conf), par(sem, conf)], [[25, 35], [13, 28], [21, 32], [17, 31], [9, 15], [29, 48]]);
  assert.deepEqual([alvo(seco.filter((x) => x.r)), alvo(cheio.filter((x) => x.r)), alvo(cai.filter((x) => x.r))], [[17, 21], [11, 17], [8, 9]]);
  assert.deepEqual([d1(25, 35), d1(13, 28), d1(21, 32), d1(17, 31), d1(17, 21), d1(11, 17), d1(9, 15), d1(29, 48)], [71.4, 46.4, 65.6, 54.8, 81, 64.7, 60, 60.4]);
  const ts = Tp.filter((x) => x.seco), tc = Tp.filter((x) => !x.seco); assert.deepEqual([Math.round((100 * n(ts, conf)) / ts.length), Math.round((100 * n(tc, conf)) / tc.length)], [45, 45]);
  const r = F.filter((x) => x.r); assert.ok(taxa(r.filter((x) => x.forte)) < taxa(r.filter((x) => !x.forte)));
  diz('foram 35 casos, e 25 confirmaram', 'São 71 em cada 100', '28 casos e 13 confirmações, ou 46', '21 de 32 confirmaram, ou 66', '17 de 31, ou 55', '17 de 21', '11 de 17', 'confirmaram 45 em cada 100', 'não chegou mais vezes ao alvo', '9 de 15', '29 de 48', '60 em cada 100 nos dois', '8 de 9');
});

test('volta ao topo do meio depois do rompimento', () => {
  const r = F.filter((x) => x.r && x.janela), v = r.filter((x) => x.volta), s = r.filter((x) => !x.volta);
  assert.deepEqual([r.length, alvo(v), alvo(s), d1(29, 38)], [38, [19, 29], [9, 9], 76.3]);
  diz('Foram 29', '76 em cada 100', '19 chegaram ao alvo', 'os 9 chegaram');
});

test('quando o padrão falha', () => {
  const f = F.filter((x) => x.falha).map((x) => x.falha), t = Tp.filter((x) => x.falha).map((x) => x.falha);
  assert.deepEqual([alvo(f), taxa(f), mc(f), alvo(t), taxa(t), mc(t)], [[15, 24], 62.5, 45.5, [16, 35], 45.7, 60.9]);
  diz('24 casos se resolveram', 'O alvo veio em 15', '62 em cada 100, contra 45', 'Foram 35 casos', 'em 16, ou 46 em cada 100', 'as mesmas distâncias, 61', 'Em 19 dos 35 casos');
});

test('casos reais falados', () => {
  const v = (a, d, c, val) => perto(P(a, d)[c], val);
  v('PETR4', '20260915', 2, 50.7); v('PETR4', '20260922', 3, 47.3); v('PETR4', '20260924', 2, 50.24); v('PETR4', '20261023', 2, 59.79); assert.ok(B3.PETR4.filter((x) => x[0] > '20260924' && x[0] <= '20261023').every((x) => x[4] > 47.3)); assert.equal(passo('PETR4', '20260924', '20261023'), 20);
  v('VALE3', '20240805', 3, 55.9); v('VALE3', '20240814', 3, 55.48); v('VALE3', '20240807', 2, 57.59); v('VALE3', '20240821', 4, 58.3); v('VALE3', '20240827', 2, 60.14); v('VALE3', '20240814', 2, 56.09); v('VALE3', '20240815', 2, 56.36); v('VALE3', '20240816', 3, 55.53); assert.equal(passo('VALE3', '20240814', '20240821'), 5); perto(P('VALE3', '20240805')[5] / 1000, 25, 0.5); perto(P('VALE3', '20240814')[5] / P('VALE3', '20240805')[5], 2, 0.15);
  perto(57.59 - 55.48, 2.11); perto(57.59 + 2.11, 59.7); perto(58.3 - 55.47, 2.83); perto(59.7 - 58.3, 1.4); assert.equal(Math.floor(300 / 2.83), 106); perto(100 * 2.83, 283); perto(56.1 - 55.47, 0.63); perto(59.7 - 56.1, 3.6); perto(3.6 / 0.63, 5.7, 0.05); assert.equal(Math.floor(300 / 0.63 / 100) * 100, 400); perto(400 * 0.63, 252);
  v('BOVA11', '20260610', 3, 165.01); v('BOVA11', '20260619', 3, 164.61); v('BOVA11', '20260615', 2, 171.2); v('BOVA11', '20260710', 4, 175.01); v('BOVA11', '20260804', 2, 177.75); v('BOVA11', '20260812', 3, 164.34); perto(171.2 + 6.59, 177.79); perto(177.79 - 177.75, 0.04); perto(175.01 - 164.6, 10.41); perto(177.79 - 175.01, 2.78); perto(2.78 / 10.41, 0.27, 0.005);
  v('BOVA11', '20241101', 3, 124.58); v('BOVA11', '20241113', 3, 123.5); v('BOVA11', '20241107', 2, 127.83); v('BOVA11', '20241128', 4, 121.3); v('BOVA11', '20241227', 3, 117.02); perto(127.83 - 123.5, 4.33); perto(123.5 - 4.33, 119.17);
  v('PETR4', '20260413', 2, 50.24); v('PETR4', '20260417', 3, 44.87); v('PETR4', '20260504', 2, 49.85); v('PETR4', '20260513', 4, 44.57); v('PETR4', '20260615', 3, 39.06); assert.equal(passo('PETR4', '20260504', '20260513'), 7); perto(50.24 - 44.87, 5.37); perto(44.87 - 5.37, 39.5); perto(50.25 - 44.57, 5.68); perto(44.57 - 39.5, 5.07); assert.equal(Math.floor(300 / 5.68), 52);
  v('VALE3', '20250414', 2, 54.88); v('VALE3', '20250424', 2, 55.67); v('VALE3', '20250416', 3, 52.42); v('VALE3', '20250530', 4, 52.1); v('VALE3', '20250702', 2, 55.7); perto(52.42 - (55.67 - 52.42), 49.17); perto(55.68 - 52.1, 3.58); perto(55.7 - 55.67, 0.03); assert.ok(B3.VALE3.filter((x) => x[0] > '20250530' && x[0] <= '20250702').every((x) => x[3] > 49.17));
  v('WEGE3', '20260108', 3, 45.66); v('WEGE3', '20260116', 3, 45.5); v('WEGE3', '20260122', 4, 49.23); v('WEGE3', '20260123', 2, 51.2); perto(47.81 + (47.81 - 45.5), 50.12);
  diz('59,79', '58,30', '59,70', '177,75', '177,79', 'dá 119,17', '117,02', '39,06', '55,70', '50,12');
});

test('contas de exemplo', () => {
  assert.equal(130405 - 130295, 110); perto(110 * 0.2, 22); assert.equal(Math.floor(100 / 22), 4); assert.equal(130600 - 130405, 195); perto(4 * 195 * 0.2, 156); assert.equal(6 * 30, 180);
  diz('22 reais por contrato', 'cabem 4 contratos, 88 reais', '195 pontos, ou 156 reais');
});
