/* v1518 — Mesa de opções: marcação pelo prêmio real, calculadora de rolagem e leitura da IV contra a realizada.
 * Só conta; nada de rede nem de DOM aqui (a tela fica em 09-operacoes-e-estudos.js).
 * Convenções do app: perna = {tp:'C'|'P'|'A', lado:'C'|'V', k, venc:'AAAA-MM-DD', pr (prêmio de entrada), q (unidades)};
 * grade = formato da ponte do Profit / COTAHIST: {ativo, spot, series:[{c,t,k,m,v,b,a,u,f,n}], fonte?, data?}.
 * Juro em taxa contínua ao ano (como opR() do app); prazo em dias corridos / 365. */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioOpcoesMesa = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
'use strict';

const LIM_CARA = 1.2, LIM_BARATA = 0.85; // mesmos cortes da Grade (v1305)
const num = (v) => (v == null || v === '' ? null : Number.isFinite(+v) ? +v : null);
const pos = (v) => { const n = num(v); return n != null && n > 0 ? n : null; };
const sinal = (lado) => (lado === 'V' ? -1 : 1);
const dias = (de, ate) => Math.round((Date.parse(String(ate).slice(0, 10) + 'T12:00:00Z') - Date.parse(String(de).slice(0, 10) + 'T12:00:00Z')) / 864e5);

/* Black-Scholes (mesma aproximação da normal usada em OPM, para os números baterem com o resto do app). */
function ncdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
const npdf = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
function bs(S, K, T, r, vol, tp) {
  if (!(S > 0) || !(K > 0)) return 0;
  if (tp === 'A') return S;
  if (T <= 0 || !(vol > 0)) return Math.max(0, tp === 'C' ? S - K : K - S);
  const v = vol * Math.sqrt(T), d1 = (Math.log(S / K) + (r + vol * vol / 2) * T) / v, d2 = d1 - v;
  return tp === 'C' ? S * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2) : K * Math.exp(-r * T) * ncdf(-d2) - S * ncdf(-d1);
}
function gregas(S, K, T, r, vol, tp) {
  if (tp === 'A') return { d: 1, g: 0, th: 0, ve: 0 };
  if (T <= 0 || !(vol > 0) || !(S > 0) || !(K > 0)) {
    const itm = tp === 'C' ? S > K : S < K;
    return { d: itm ? (tp === 'C' ? 1 : -1) : 0, g: 0, th: 0, ve: 0 };
  }
  const v = vol * Math.sqrt(T), d1 = (Math.log(S / K) + (r + vol * vol / 2) * T) / v, d2 = d1 - v, f = npdf(d1), e = Math.exp(-r * T);
  const th = -(S * f * vol) / (2 * Math.sqrt(T)) + (tp === 'C' ? -r * K * e * ncdf(d2) : r * K * e * ncdf(-d2));
  return { d: tp === 'C' ? ncdf(d1) : ncdf(d1) - 1, g: f / (S * v), th: th / 365, ve: (S * f * Math.sqrt(T)) / 100 };
}
function iv(preco, S, K, T, r, tp) {
  if (!(preco > 0) || !(S > 0) || !(K > 0) || !(T > 0) || tp === 'A') return null;
  const intr = Math.max(0, tp === 'C' ? S - K * Math.exp(-r * T) : K * Math.exp(-r * T) - S);
  if (preco < intr * 0.999 || bs(S, K, T, r, 5, tp) < preco) return null;
  let lo = 0.005, hi = 5;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; bs(S, K, T, r, m, tp) > preco ? (hi = m) : (lo = m); }
  return (lo + hi) / 2;
}

/** Prêmio de mercado de uma série: meio do book (compra e venda válidas), senão último, senão fechamento. */
function premioSerie(s) {
  if (!s) return null;
  const b = pos(s.b), a = pos(s.a), u = pos(s.u), f = pos(s.f);
  if (b != null && a != null && a >= b) return { p: (a + b) / 2, base: 'meio do book', b, a };
  if (u != null) return { p: u, base: 'último negócio' };
  if (f != null) return { p: f, base: 'fechamento' };
  return null;
}

/** Série da grade que corresponde à perna: mesmo tipo, strike (±0,5 centavo) e vencimento (dia ou, sem ele, mês). */
function acharSerie(grade, perna) {
  if (!grade || !Array.isArray(grade.series) || !perna || perna.tp === 'A') return null;
  const k = num(perna.k), venc = String(perna.venc || '').slice(0, 10);
  if (k == null || !venc) return null;
  const cand = grade.series.filter((s) => s && s.t === perna.tp && Math.abs(num(s.k) - k) < 0.005);
  return cand.find((s) => String(s.v || '').slice(0, 10) === venc) ||
    cand.find((s) => !s.v && String(s.m || '') === venc.slice(0, 7)) || null;
}

/** Marca a mercado as pernas abertas. Resultado = Σ lado × q × (atual − entrada). Ação (tp 'A') usa o spot da grade. */
function marcar(pernas, grade) {
  const out = []; let pl = 0, achadas = 0, opcoes = 0;
  const spot = pos(grade && grade.spot);
  for (const l of Array.isArray(pernas) ? pernas : []) {
    const q = num(l.q) || 0, pr = num(l.pr) || 0;
    if (l.tp === 'A') {
      const atual = spot;
      if (atual != null) pl += sinal(l.lado) * q * (atual - pr);
      out.push({ ...l, atual, base: atual != null ? 'preço do ativo' : null, codigo: null });
      continue;
    }
    opcoes++;
    const s = acharSerie(grade, l), pm = premioSerie(s);
    if (pm) { achadas++; pl += sinal(l.lado) * q * (pm.p - pr); }
    out.push({ ...l, atual: pm ? pm.p : null, base: pm ? pm.base : null, codigo: s ? s.c || null : null, negocios: s ? num(s.n) : null });
  }
  return { pernas: out, pl: achadas === opcoes ? pl : null, plParcial: pl, achadas, opcoes, completo: opcoes > 0 && achadas === opcoes };
}

/** Resultado no vencimento de uma perna isolada (por unidade), para ganho/perda máximos. */
function extremosPerna(tp, lado, k, premio, q) {
  const vendida = lado === 'V';
  if (tp === 'C') return vendida ? { ganho: premio * q, perda: null, perdaIlimitada: true } : { ganho: null, ganhoIlimitado: true, perda: premio * q };
  return vendida ? { ganho: premio * q, perda: Math.max(0, k - premio) * q } : { ganho: Math.max(0, k - premio) * q, perda: premio * q };
}

/**
 * Rolagem de uma perna: zera a atual pelo preço de agora e abre a nova (mesmo lado).
 * Entrada: {atual, nova, spot, r, hoje, ivAtual?, ivNova?}; atual.pr = prêmio de entrada; atual.agora = preço para zerar;
 * nova.pr = prêmio da nova. Saída em R$ (q já é o nº de opções).
 */
function simularRolagem(o) {
  const a = o && o.atual, n = o && o.nova;
  const S = pos(o && o.spot), r = num(o && o.r) ?? Math.log(1.15), hoje = String((o && o.hoje) || '').slice(0, 10);
  if (!a || !n || a.tp === 'A' || n.tp === 'A') return { erro: 'Escolha uma perna de opção (call ou put).' };
  const qa = num(a.q) || 0, qn = num(n.q) || 0, pr = num(a.pr), pz = num(a.agora), pn = num(n.pr), ka = num(a.k), kn = num(n.k);
  if (!(qa > 0) || !(qn > 0)) return { erro: 'Quantidade precisa ser maior que zero.' };
  if (pr == null || pz == null || pn == null || pz < 0 || pn < 0) return { erro: 'Informe o prêmio de entrada, o preço para zerar a atual e o prêmio da nova.' };
  if (!(ka > 0) || !(kn > 0) || !n.venc) return { erro: 'Informe strike e vencimento da nova opção.' };
  const s = sinal(a.lado);
  // Caixa: vendida → recompra (sai dinheiro) e vende a nova (entra); comprada → vende a atual (entra) e compra a nova (sai).
  const caixaZerar = s * pz * qa, caixaAbrir = -s * pn * qn, caixaLiquido = caixaZerar + caixaAbrir;
  const realizado = s * (pz - pr) * qa;
  const vendida = a.lado === 'V';
  // Crédito (vendida) ou custo (comprada) acumulado por opção da nova perna, somando o resultado da que foi zerada.
  const acumulado = vendida ? pn + (realizado / qn) : pn - (realizado / qn);
  const be = n.tp === 'C' ? kn + pn : kn - pn;
  const beAcum = n.tp === 'C' ? kn + acumulado : kn - acumulado;
  const ext = extremosPerna(n.tp, a.lado, kn, pn, qn);
  const T = (v) => Math.max(0, dias(hoje || v, v)) / 365;
  const volA = pos(o.ivAtual) ?? (S ? iv(pz, S, ka, T(a.venc), r, a.tp) : null);
  const volN = pos(o.ivNova) ?? (S ? iv(pn, S, kn, T(n.venc), r, n.tp) : null);
  const gr = (tp, k, venc, vol, q) => {
    if (!S || !vol) return null;
    const g = gregas(S, k, T(venc), r, vol, tp);
    return { d: s * q * g.d, g: s * q * g.g, th: s * q * g.th, ve: s * q * g.ve, vol };
  };
  const antes = gr(a.tp, ka, a.venc, volA, qa), depois = gr(n.tp, kn, n.venc, volN, qn);
  const avisos = [];
  if (a.tp !== n.tp) avisos.push(`Troca de ${a.tp === 'C' ? 'call' : 'put'} para ${n.tp === 'C' ? 'call' : 'put'}: muda a direção da posição.`);
  if (String(n.venc) < String(a.venc)) avisos.push('O vencimento novo é anterior ao atual.');
  if (String(n.venc) === String(a.venc) && Math.abs(kn - ka) < 0.005) avisos.push('Mesmo strike e mesmo vencimento: não é rolagem.');
  if (vendida && caixaLiquido < 0) avisos.push('Rolagem a débito: você paga para rolar uma posição vendida.');
  if (S && (n.tp === 'C' ? S > kn : S < kn)) avisos.push(`A nova ${n.tp === 'C' ? 'call' : 'put'} já está dentro do dinheiro (ativo ${S.toFixed(2)} × strike ${kn.toFixed(2)}).`);
  if (qn !== qa) avisos.push(`Quantidade muda de ${qa} para ${qn}.`);
  const dte = hoje ? dias(hoje, n.venc) : null;
  return {
    caixaZerar, caixaAbrir, caixaLiquido, realizado,
    premioAcumulado: acumulado, breakeven: be, breakevenAcumulado: beAcum,
    ganhoMax: ext.ganho, perdaMax: ext.perda, ganhoIlimitado: !!ext.ganhoIlimitado, perdaIlimitada: !!ext.perdaIlimitada,
    precoEfetivoExercicio: vendida ? beAcum : null,
    gregasAntes: antes, gregasDepois: depois,
    deltaGregas: antes && depois ? { d: depois.d - antes.d, g: depois.g - antes.g, th: depois.th - antes.th, ve: depois.ve - antes.ve } : null,
    diasNova: dte, avisos,
  };
}

/** IV da perna × realizada de 20 pregões do ativo. l = DiarioVolOpc.leitura(closes) → {hv, pct, n}. */
function leituraIV(ivPerna, l, perna) {
  const v = pos(ivPerna);
  if (v == null || !l || !(l.hv > 0)) return null;
  const razao = v / l.hv, nivel = razao >= LIM_CARA ? 'cara' : razao <= LIM_BARATA ? 'barata' : 'neutra';
  const p = (x) => Math.round(x * 100) + '%';
  const f = (x) => x.toFixed(2).replace('.', ',');
  const lado = perna && perna.lado === 'V' ? 'vendida' : 'comprada', tp = perna && perna.tp === 'P' ? 'Put' : 'Call';
  const base = `IV ${p(v)} = ${f(razao)}× a volatilidade realizada de 20 pregões (${p(l.hv)})`;
  const ctx = l.pct != null ? `; realizada no percentil ${Math.round(l.pct * 100)} de ${l.n} janelas de 1 ano` : '';
  let txt = null;
  if (nivel === 'cara') txt = `${tp} ${lado} com IV cara: ${base}${ctx}. Corte usado: ≥ ${f(LIM_CARA)}×.`;
  else if (nivel === 'barata') txt = `${tp} ${lado} com IV barata: ${base}${ctx}. Corte usado: ≤ ${f(LIM_BARATA)}×.`;
  return { razao, nivel, iv: v, hv: l.hv, txt };
}

return Object.freeze({ versao: 1518, LIM_CARA, LIM_BARATA, bs, gregas, iv, premioSerie, acharSerie, marcar, simularRolagem, leituraIV, dias });
});
