'use strict';
/* Regras dos padrões de candle do curso e a medição nos seis ativos (B3, 2024 a 18/12/2026). */
const fs = require('node:fs'), path = require('node:path');
const A = JSON.parse(fs.readFileSync(path.join(__dirname, '../../dados-publicos/curso-casos-b3.json'), 'utf8')).ativos;
const B3 = Object.fromEntries(Object.entries(A).map(([k, v]) => [k, v.filter((x) => x[0] <= '20261218')]));
/* Bonificações: preço anterior à data ex dividido pelo fator e volume multiplicado. Dividendos não são ajustados. */
const EVENTOS = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] };
const AJ = Object.fromEntries(Object.entries(B3).map(([k, v]) => [k, v.map(([d, o, h, l, c, q]) => { let f = 1; for (const [ex, x] of EVENTOS[k] || []) if (d < ex) f *= x; return [d, o / f, h / f, l / f, c / f, q * f]; })]));
const O = 1, H = 2, L = 3, C = 4, V = 5, E = 1e-9, INI = 20;
const soma = (l) => l.reduce((a, b) => a + b, 0), med = (l) => soma(l) / l.length;
const amp = (x) => x[H] - x[L], corpo = (x) => Math.abs(x[C] - x[O]), topoC = (x) => Math.max(x[O], x[C]), baseC = (x) => Math.min(x[O], x[C]);
const alta = (x) => x[C] > x[O] + E, baixa = (x) => x[C] < x[O] - E, sup = (x) => x[H] - topoC(x), inf = (x) => baseC(x) - x[L];
const ampMed = (v, i) => med(v.slice(i - 20, i).map(amp)), volMed = (v, i) => med(v.slice(i - 20, i).map((x) => x[V]));
/* corpo longo: pelo menos 60% da amplitude e amplitude de pelo menos a média dos 20 anteriores */
const longo = (v, i) => corpo(v[i]) >= 0.6 * amp(v[i]) - E && amp(v[i]) >= ampMed(v, i) - E;
const pequeno = (x) => corpo(x) <= 0.3 * amp(x) + E;
const doji = (x) => corpo(x) <= 0.1 * amp(x) + E;
/* movimento anterior ao padrão que começa em s: fechamento da véspera contra o de 5 pregões antes e a média de 10 */
const queda = (v, s) => v[s - 1][C] < v[s - 6][C] - E && v[s - 1][C] < med(v.slice(s - 10, s).map((x) => x[C]));
const subida = (v, s) => v[s - 1][C] > v[s - 6][C] + E && v[s - 1][C] > med(v.slice(s - 10, s).map((x) => x[C]));
const martelo = (x, k = 2) => amp(x) > 0 && inf(x) >= k * corpo(x) - E && sup(x) <= 0.1 * amp(x) + E && corpo(x) >= 0.05 * amp(x) - E;
const invertido = (x, k = 2) => amp(x) > 0 && sup(x) >= k * corpo(x) - E && inf(x) <= 0.1 * amp(x) + E && corpo(x) >= 0.05 * amp(x) - E;
const meio = (x) => (x[O] + x[C]) / 2;
/* cada padrão: n candles, lado (1 alta, -1 baixa, 0 neutro), movimento pedido e desenho em v[i-n+1..i] */
const P = {
  martelo: [1, 1, queda, (v, i) => martelo(v[i])],
  marteloRigido: [1, 1, queda, (v, i) => martelo(v[i], 2.5)],
  marteloSolto: [1, 0, null, (v, i) => martelo(v[i])],
  invertido: [1, 1, queda, (v, i) => invertido(v[i])],
  engolfoAlta: [2, 1, queda, (v, i) => baixa(v[i - 1]) && alta(v[i]) && v[i][O] <= v[i - 1][C] + E && v[i][C] >= v[i - 1][O] - E && corpo(v[i]) > corpo(v[i - 1]) + E],
  engolfoAltaSolto: [2, 0, null, (v, i) => P.engolfoAlta[3](v, i)],
  haramiAlta: [2, 1, queda, (v, i) => baixa(v[i - 1]) && longo(v, i - 1) && alta(v[i]) && v[i][O] >= v[i - 1][C] - E && v[i][C] <= v[i - 1][O] + E && corpo(v[i]) <= 0.5 * corpo(v[i - 1])],
  perfuracao: [2, 1, queda, (v, i) => baixa(v[i - 1]) && longo(v, i - 1) && alta(v[i]) && v[i][O] < v[i - 1][C] - E && v[i][C] > meio(v[i - 1]) && v[i][C] < v[i - 1][O] - E],
  pincaFundo: [2, 1, queda, (v, i) => baixa(v[i - 1]) && alta(v[i]) && Math.abs(v[i][L] - v[i - 1][L]) <= 0.1 * ampMed(v, i - 1) + E],
  enforcado: [1, -1, subida, (v, i) => martelo(v[i])],
  cadente: [1, -1, subida, (v, i) => invertido(v[i])],
  engolfoBaixa: [2, -1, subida, (v, i) => alta(v[i - 1]) && baixa(v[i]) && v[i][O] >= v[i - 1][C] - E && v[i][C] <= v[i - 1][O] + E && corpo(v[i]) > corpo(v[i - 1]) + E],
  haramiBaixa: [2, -1, subida, (v, i) => alta(v[i - 1]) && longo(v, i - 1) && baixa(v[i]) && v[i][O] <= v[i - 1][C] + E && v[i][C] >= v[i - 1][O] - E && corpo(v[i]) <= 0.5 * corpo(v[i - 1])],
  nuvem: [2, -1, subida, (v, i) => alta(v[i - 1]) && longo(v, i - 1) && baixa(v[i]) && v[i][O] > v[i - 1][C] + E && v[i][C] < meio(v[i - 1]) && v[i][C] > v[i - 1][O] + E],
  pincaTopo: [2, -1, subida, (v, i) => alta(v[i - 1]) && baixa(v[i]) && Math.abs(v[i][H] - v[i - 1][H]) <= 0.1 * ampMed(v, i - 1) + E],
  estrelaManha: [3, 1, queda, (v, i) => baixa(v[i - 2]) && longo(v, i - 2) && pequeno(v[i - 1]) && topoC(v[i - 1]) <= v[i - 2][C] + E && alta(v[i]) && v[i][C] > meio(v[i - 2])],
  estrelaNoite: [3, -1, subida, (v, i) => alta(v[i - 2]) && longo(v, i - 2) && pequeno(v[i - 1]) && baseC(v[i - 1]) >= v[i - 2][C] - E && baixa(v[i]) && v[i][C] < meio(v[i - 2])],
  soldados: [3, 1, queda, (v, i) => [i - 2, i - 1, i].every((j) => alta(v[j]) && corpo(v[j]) >= 0.5 * amp(v[j]) - E) && v[i - 1][C] > v[i - 2][C] && v[i][C] > v[i - 1][C] && [i - 1, i].every((j) => v[j][O] >= v[j - 1][O] - E && v[j][O] <= v[j - 1][C] + E)],
  corvos: [3, -1, subida, (v, i) => [i - 2, i - 1, i].every((j) => baixa(v[j]) && corpo(v[j]) >= 0.5 * amp(v[j]) - E) && v[i - 1][C] < v[i - 2][C] && v[i][C] < v[i - 1][C] && [i - 1, i].every((j) => v[j][O] <= v[j - 1][O] + E && v[j][O] >= v[j - 1][C] - E)],
  bebeFundo: [3, 1, queda, (v, i) => doji(v[i - 1]) && baixa(v[i - 2]) && alta(v[i]) && v[i - 1][H] < v[i - 2][L] - E && v[i - 1][H] < v[i][L] - E],
  bebeTopo: [3, -1, subida, (v, i) => doji(v[i - 1]) && alta(v[i - 2]) && baixa(v[i]) && v[i - 1][L] > v[i - 2][H] + E && v[i - 1][L] > v[i][H] + E],
  bebeCorpoFundo: [3, 1, queda, (v, i) => baixa(v[i - 2]) && alta(v[i]) && topoC(v[i - 1]) < baseC(v[i - 2]) - E && topoC(v[i - 1]) < baseC(v[i]) - E],
  bebeCorpoTopo: [3, -1, subida, (v, i) => alta(v[i - 2]) && baixa(v[i]) && baseC(v[i - 1]) > topoC(v[i - 2]) + E && baseC(v[i - 1]) > topoC(v[i]) + E],
  /* continuação: a alta (ou queda) é a do candle longo que abre o padrão */
  metodoAlta: [5, 1, subida, (v, i) => alta(v[i - 4]) && longo(v, i - 4) && [i - 3, i - 2, i - 1].every((j) => v[j][H] <= v[i - 4][H] + E && v[j][L] >= v[i - 4][L] - E) && alta(v[i]) && v[i][C] > v[i - 4][C]],
  metodoBaixa: [5, -1, queda, (v, i) => baixa(v[i - 4]) && longo(v, i - 4) && [i - 3, i - 2, i - 1].every((j) => v[j][H] <= v[i - 4][H] + E && v[j][L] >= v[i - 4][L] - E) && baixa(v[i]) && v[i][C] < v[i - 4][C]],
  gapAlta: [1, 1, subida, (v, i) => v[i][L] > v[i - 1][H] + E],
  gapBaixa: [1, -1, queda, (v, i) => v[i][H] < v[i - 1][L] - E],
  separaAlta: [2, 1, subida, (v, i) => baixa(v[i - 1]) && alta(v[i]) && longo(v, i) && Math.abs(v[i][O] - v[i - 1][O]) <= 0.1 * ampMed(v, i - 1) + E],
  dentro: [2, 0, null, (v, i) => v[i][H] < v[i - 1][H] - E && v[i][L] > v[i - 1][L] + E],
  doji: [1, 0, null, (v, i) => doji(v[i])],
  piao: [1, 0, null, (v, i) => !doji(v[i]) && pequeno(v[i]) && sup(v[i]) >= corpo(v[i]) - E && inf(v[i]) >= corpo(v[i]) - E],
  forcaAlta: [1, 1, null, (v, i) => alta(v[i]) && corpo(v[i]) >= 0.8 * amp(v[i]) - E && amp(v[i]) >= 1.5 * ampMed(v, i) - E],
  forcaBaixa: [1, -1, null, (v, i) => baixa(v[i]) && corpo(v[i]) >= 0.8 * amp(v[i]) - E && amp(v[i]) >= 1.5 * ampMed(v, i) - E],
};
/* todas as ocorrências. extra(v, i, nome) filtra (volume, média, suporte). de/ate recortam o período. */
function acha(nome, extra, de = '0', ate = '99999999') {
  const [n, , ctx, f] = P[nome], out = [];
  for (const [k, v] of Object.entries(AJ)) for (let i = INI; i < v.length; i++) {
    const s = i - n + 1; if (v[i][0] < de || v[i][0] > ate) continue;
    if (f(v, i) && (!ctx || ctx(v, s)) && (!extra || extra(v, i, nome))) out.push({ k, i, d: v[i][0] });
  }
  return out;
}
/* h pregões depois: quantos fecharam acima e a variação média, contado do fechamento do padrão */
function mede(oc, h = 5) {
  const l = oc.filter((o) => o.i + h < AJ[o.k].length).map((o) => AJ[o.k][o.i + h][C] / AJ[o.k][o.i][C] - 1);
  return { n: l.length, sobe: l.filter((r) => r > E).length, pct: l.length ? +(100 * l.filter((r) => r > E).length / l.length).toFixed(1) : 0, media: l.length ? +(100 * med(l)).toFixed(2) : 0 };
}
/* dia comum: todo candle, opcionalmente só depois de queda ou de subida (mesmo filtro de movimento) */
function comum(ctx, h = 5, extra) { const oc = []; for (const [k, v] of Object.entries(AJ)) for (let i = INI; i < v.length; i++) if ((!ctx || ctx(v, i)) && (!extra || extra(v, i))) oc.push({ k, i, d: v[i][0] }); return mede(oc, h); }
/* operação mecânica de compra: entra no fechamento, stop 1 centavo abaixo da mínima do padrão, alvo mult vezes o risco (ou nenhum), sai no fechamento do h-ésimo pregão */
function opera(oc, nome, h = 10, mult = 0) {
  const n = P[nome][0], R = [];
  for (const o of oc) {
    const v = AJ[o.k]; if (o.i + h >= v.length) continue; const ent = v[o.i][C], stop = Math.min(...v.slice(o.i - n + 1, o.i + 1).map((x) => x[L])) - 0.01, alvo = mult ? ent + mult * (ent - stop) : Infinity; let sai = null, tipo = 'prazo';
    for (let j = o.i + 1; j <= o.i + h; j++) { if (v[j][L] <= stop + E) { sai = Math.min(v[j][O], stop); tipo = 'stop'; break; } if (v[j][H] >= alvo - E) { sai = Math.max(v[j][O], alvo); tipo = 'alvo'; break; } }
    R.push({ tipo, ret: (sai ?? v[o.i + h][C]) / ent - 1, risco: 1 - stop / ent });
  }
  return { n: R.length, ganho: R.filter((r) => r.ret > 0).length, stop: R.filter((r) => r.tipo === 'stop').length, alvo: R.filter((r) => r.tipo === 'alvo').length, media: +(100 * med(R.map((r) => r.ret))).toFixed(2), risco: +(100 * med(R.map((r) => r.risco))).toFixed(2) };
}
module.exports = { B3, AJ, P, acha, mede, comum, opera, queda, subida, martelo, invertido, longo, doji, pequeno, amp, corpo, sup, inf, ampMed, volMed, med, soma, O, H, L, C, V };
