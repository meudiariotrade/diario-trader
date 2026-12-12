/* v1518 — Backtest anual dos métodos de preço-teto (Bazin, Bazin dinâmico, novo Bazin, Graham) em ações da B3.
 * Módulo puro (sem rede): recebe o histórico CVM e preços mensais já baixados e devolve o resultado completo.
 * Decisão no mês de maio do ano Y usando só exercícios ≤ Y−1 (DFP pública até 31/mar de Y): sem look-ahead.
 * Preços: { TICKER: [{ t:'AAAA-MM', c: fechamento não ajustado, a: fechamento ajustado, v: volume em ações }] }, ordem crescente. */
;(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioBacktestPrecoJusto = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
'use strict';

const PADRAO = Object.freeze({
  n: 10,                 // ativos por carteira
  yieldBazin: 0.06,      // Bazin e Bazin dinâmico
  yieldProprio: 0.07,    // novo Bazin
  grahamK: 22.5,
  liquidezMin: 20e6,     // R$/mês, média dos 12 meses anteriores à decisão
  mesDecisao: 5,
  anosDinamico: 5, minAnosDinamico: 3,
  anosPayout: 3, minAnosPayout: 2,
  ref: 'BOVA11',
});
const METODOS = ['bazin', 'bazinDinamico', 'proprio', 'graham'];

const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);
const r2 = (x) => (fin(x) ? Math.round(x * 1e2) / 1e2 : null);
const mi = (t) => { const [y, m] = String(t).split('-').map(Number); return y * 12 + (m - 1); };
const mes = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
const ehUnit = (t) => /11$/.test(String(t));
const media = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** Tetos de preço de uma empresa para decisão no ano Y. Só lê exercícios Y−1 e anteriores. */
function tetos(emp, Y, cfg) {
  const c = { ...PADRAO, ...(cfg || {}) };
  const out = { bazin: null, bazinDinamico: null, proprio: null, graham: null };
  const a = (emp && emp.a) || {};
  const ex = (ano) => (ano <= Y - 1 ? a[ano] || null : null); // trava anti look-ahead
  const dpa = (ano) => { const e = ex(ano); return e && fin(e.dvd) && fin(e.acoes) && e.acoes > 0 ? e.dvd / e.acoes : null; };

  const d1 = dpa(Y - 1);
  if (d1 !== null) out.bazin = d1 / c.yieldBazin;

  const dps = [];
  for (let k = 1; k <= c.anosDinamico; k++) { const d = dpa(Y - k); if (d !== null) dps.push(d); }
  if (dps.length >= c.minAnosDinamico) out.bazinDinamico = media(dps) / c.yieldBazin;

  const e1 = ex(Y - 1);
  if (e1 && fin(e1.luc) && e1.luc > 0 && fin(e1.acoes) && e1.acoes > 0) {
    const pays = [];
    for (let k = 1; k <= c.anosPayout; k++) {
      const e = ex(Y - k);
      if (e && fin(e.luc) && e.luc > 0 && fin(e.dvd)) pays.push(Math.min(1, Math.max(0, e.dvd / e.luc)));
    }
    if (pays.length >= c.minAnosPayout) out.proprio = (e1.luc * media(pays)) / e1.acoes / c.yieldProprio;
  }

  if (e1 && fin(e1.luc) && fin(e1.pl) && fin(e1.acoes) && e1.acoes > 0) {
    const lpa = e1.luc / e1.acoes, vpa = e1.pl / e1.acoes;
    if (lpa > 0 && vpa > 0) out.graham = Math.sqrt(c.grahamK * lpa * vpa);
  }
  return out;
}

/** Top-N por margem (>0), empate por ticker. cands: [{ticker, margem, ...}] */
function selecionar(cands, n = PADRAO.n) {
  return (cands || [])
    .filter((x) => fin(x.margem) && x.margem > 0)
    .sort((x, y) => y.margem - x.margem || (x.ticker < y.ticker ? -1 : x.ticker > y.ticker ? 1 : 0))
    .slice(0, n);
}

/** Métricas de uma série anual [{ano, retorno, parcial}] (ano parcial fica fora) e, opcional, a referência no mesmo formato. */
function metricas(anos, ref) {
  const cheios = (anos || []).filter((x) => x && fin(x.retorno) && !x.parcial);
  const parc = (anos || []).find((x) => x && x.parcial && fin(x.retorno));
  const n = cheios.length;
  const base = { anos: n, cagr: null, acumulado: null, desvioPadrao: null, piorAno: null, maiorQueda: null, acimaBova: { x: 0, y: 0 }, parcial: parc ? { ano: parc.ano, retorno: r4(parc.retorno) } : null };
  if (!n) return base;
  let eq = 1, pico = 1, mdd = 0;
  for (const x of cheios) { eq *= 1 + x.retorno; if (eq > pico) pico = eq; mdd = Math.min(mdd, eq / pico - 1); }
  const rs = cheios.map((x) => x.retorno), m = media(rs);
  const pior = cheios.reduce((p, x) => (x.retorno < p.retorno ? x : p), cheios[0]);
  base.acumulado = r4(eq - 1);
  base.cagr = eq > 0 ? r4(Math.pow(eq, 1 / n) - 1) : -1;
  base.desvioPadrao = n >= 2 ? r4(Math.sqrt(rs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1))) : null;
  base.piorAno = { ano: pior.ano, retorno: r4(pior.retorno) };
  base.maiorQueda = r4(mdd);
  if (ref) {
    const rm = new Map(ref.filter((x) => x && fin(x.retorno) && !x.parcial).map((x) => [x.ano, x.retorno]));
    const par = cheios.filter((x) => rm.has(x.ano));
    base.acimaBova = { x: par.filter((x) => x.retorno > rm.get(x.ano)).length, y: par.length };
  }
  return base;
}

/** Simulação completa. historico = cvm-historico.json; precos = { TICKER: [barras mensais] }. */
function simular(historico, precos, cfg) {
  const c = { ...PADRAO, ...(cfg || {}) };
  const px = {};
  for (const [t, bars] of Object.entries(precos || {})) {
    const m = new Map(), arr = [];
    for (const b of bars || []) { if (b && b.t && fin(b.c) && b.c > 0 && fin(b.a) && b.a > 0) { m.set(b.t, b); arr.push(b); } }
    if (arr.length) px[t] = { m, arr, ult: arr[arr.length - 1].t };
  }
  const ref = px[c.ref];
  const exs = (historico && historico.exercicios) || [];
  const advertencias = [
    'Viés de sobrevivência: o Yahoo Finance não tem empresas deslistadas; só entram papéis que ainda têm cotação. Isso tende a inflar o retorno de todos os métodos.',
    'Lucro realizado do último exercício no lugar do lucro projetado no método novo Bazin (não existe projeção ponto-no-tempo no histórico).',
    'Ações em circulação são as do fim de cada exercício (CVM); preço e ações podem diferir por desdobramentos/bonificações posteriores e, em empresas com mais de uma classe (ON/PN), o total de ações é dividido pelo preço de uma só classe.',
    'Sem custos, corretagem, impostos nem slippage; carteira de pesos iguais mantida 12 meses, sem rebalanceamento intra-período.',
    'Preço de decisão = fechamento não ajustado da barra mensal de maio (fechamento do mês); retorno = variação do fechamento ajustado (inclui proventos) entre as barras mensais de entrada e saída.',
    'Units (tickers terminados em 11) ficam fora porque o número de ações da CVM não corresponde ao preço da unit. Dividendo ausente na DFC conta como dado ausente, não como zero.',
    'Amostra pequena: poucos anos (cada ano é uma carteira só, com no máximo ' + c.n + ' ativos); frequência histórica não é probabilidade futura.',
  ];
  const vazio = { parametros: c, periodo: null, advertencias, metodos: {}, referencia: {}, universoPorAno: [], cobertura: { tickersComPreco: Object.keys(px).length } };
  if (!ref || exs.length < 2) return vazio;

  const ultimoMes = ref.ult;
  const porCnpj = {};
  for (const [t, cn] of Object.entries(historico.tickers || {})) if (!ehUnit(t)) (porCnpj[cn] = porCnpj[cn] || []).push(t);

  // Volume financeiro médio dos 12 meses anteriores à decisão (volume em ações × fechamento).
  const liquidez = (t, dec) => {
    const p = px[t]; if (!p) return null;
    const d = mi(dec), v = [];
    for (const b of p.arr) { const k = mi(b.t); if (k >= d - 12 && k < d && fin(b.v)) v.push(b.v * b.c); }
    return v.length >= 6 ? v.reduce((s, x) => s + x, 0) / 12 : null;
  };
  // Retorno ajustado de entrada (barra da decisão) até a saída (barra do mês de saída ou última disponível).
  const retorno = (t, dec, saida) => {
    const p = px[t], e = p && p.m.get(dec); if (!e) return null;
    let s = p.m.get(saida);
    if (!s) { for (let i = p.arr.length - 1; i >= 0; i--) if (p.arr[i].t <= saida) { s = p.arr[i]; break; } }
    if (!s || s.t < dec) s = e;
    return { r: s.a / e.a - 1, sem: s.t < saida };
  };

  const anosSaida = {}; for (const m of METODOS) anosSaida[m] = [];
  const anosUni = [], anosRef = [], universoPorAno = [];
  let semCotacao = 0;
  for (let Y = exs[0] + 1; Y <= exs[1] + 1; Y++) {
    const dec = mes(Y, c.mesDecisao);
    if (mi(dec) >= mi(ultimoMes) || !ref.m.get(dec)) continue; // sem barra de decisão (ou sem nenhum mês depois)
    const saidaPlan = mes(Y + 1, c.mesDecisao);
    const parcial = mi(saidaPlan) > mi(ultimoMes);
    const saida = parcial ? ultimoMes : saidaPlan;

    // Universo do ano: um ticker por CNPJ (o de maior volume) com preço e liquidez mínima.
    const cands = []; let comPreco = 0, naoUnit = 0;
    for (const [cn, ts] of Object.entries(porCnpj)) {
      const emp = historico.empresas && historico.empresas[cn];
      if (!emp) continue;
      naoUnit++;
      let melhor = null, vm = -1;
      for (const t of ts) {
        if (!px[t] || !px[t].m.get(dec)) continue;
        const l = liquidez(t, dec);
        if (l !== null && l > vm) { vm = l; melhor = t; }
      }
      if (px[ts.find((t) => px[t] && px[t].m.get(dec)) || ''] ) comPreco++;
      if (!melhor || vm < c.liquidezMin) continue;
      cands.push({ ticker: melhor, emp, preco: px[melhor].m.get(dec).c });
    }
    universoPorAno.push({ ano: Y, empresasNaoUnit: naoUnit, comPrecoNaDecisao: comPreco, elegiveis: cands.length });

    const rets = new Map();
    for (const x of cands) rets.set(x.ticker, retorno(x.ticker, dec, saida));
    const pegar = (tk) => { const q = rets.get(tk); return q ? q.r : null; };

    const linhaUni = cands.map((x) => pegar(x.ticker)).filter(fin);
    anosUni.push({ ano: Y, decisao: dec, saida, parcial, retorno: linhaUni.length ? r4(media(linhaUni)) : null, n: linhaUni.length });
    const rb = retorno(c.ref, dec, saida);
    anosRef.push({ ano: Y, decisao: dec, saida, parcial, retorno: rb ? r4(rb.r) : null, n: 1 });

    for (const m of METODOS) {
      const lista = [];
      for (const x of cands) {
        const teto = tetos(x.emp, Y, c)[m];
        if (fin(teto)) lista.push({ ticker: x.ticker, teto, preco: x.preco, margem: teto / x.preco - 1 });
      }
      const sel = selecionar(lista, c.n).map((x) => {
        const q = rets.get(x.ticker);
        if (q && q.sem) semCotacao++;
        return { ticker: x.ticker, margem: r4(x.margem), teto: r2(x.teto), preco: r2(x.preco), retorno: q ? r4(q.r) : null };
      });
      const rr = sel.map((x) => x.retorno).filter(fin);
      anosSaida[m].push({ ano: Y, decisao: dec, saida, parcial, carteira: sel, retorno: rr.length ? r4(media(rr)) : null, n: sel.length });
    }
  }

  const metodos = {};
  for (const m of METODOS) metodos[m] = { anos: anosSaida[m], metricas: metricas(anosSaida[m], anosRef) };
  // Referências só nos anos em que algum método formou carteira (comparação no mesmo período).
  const comCarteira = new Set(METODOS.flatMap((m) => anosSaida[m].filter((x) => x.n > 0).map((x) => x.ano)));
  if (comCarteira.size) {
    const so = (arr) => arr.filter((x) => comCarteira.has(x.ano));
    anosRef.splice(0, anosRef.length, ...so(anosRef));
    anosUni.splice(0, anosUni.length, ...so(anosUni));
  }
  const comPrecoTodos = Object.keys(px).filter((t) => t !== c.ref).length;
  return {
    parametros: c,
    periodo: anosRef.length ? { de: anosRef[0].decisao, ate: anosRef[anosRef.length - 1].saida } : null,
    advertencias,
    metodos,
    referencia: { bova11: { anos: anosRef, metricas: metricas(anosRef, anosRef) }, universo: { anos: anosUni, metricas: metricas(anosUni, anosRef) } },
    universoPorAno,
    cobertura: { tickersComPreco: comPrecoTodos, semCotacaoAteOFim: semCotacao },
  };
}

/* ---------- Cartão HTML ---------- */
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = (v, d = 1) => Number(v).toFixed(d).replace('.', ',');
const pct = (v) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v) * 100) + '%' : '—');
const cls = (v) => (fin(v) ? (v > 0 ? 'g' : v < 0 ? 'r' : '') : '');
const cel = (v) => `<td class="${cls(v)}" style="text-align:right">${pct(v)}</td>`;
const NOMES = { bazin: 'Bazin (6%)', bazinDinamico: 'Bazin dinâmico (5 anos)', proprio: 'Novo Bazin (payout × lucro, 7%)', graham: 'Graham' };
const ESTILO = '<style>.bt1518{font-variant-numeric:tabular-nums}.bt1518-t{width:100%;border-collapse:collapse;font-size:13px;margin:8px 0}.bt1518-t th{text-align:left;color:var(--mut);font-weight:600;border-bottom:1px solid var(--bd);padding:4px 6px}.bt1518-t th.n{text-align:right!important}.bt1518-t td{padding:4px 6px;border-bottom:1px solid var(--bd);color:var(--tx);font-variant-numeric:tabular-nums}.bt1518 details{margin:4px 0}.bt1518 summary{cursor:pointer}.bt1518 small,.bt1518 li{color:var(--mut)}.bt1518 .t-wrap{overflow-x:auto}</style>';

function html(json, opts) {
  const o = opts || {};
  const vazio = !json || !json.metodos || !Object.keys(json.metodos).length;
  if (vazio) {
    return `${ESTILO}<section class="card bt1518"><h3>Backtest do preço justo</h3><p>O backtest ainda não foi gerado. Ele roda pelo GitHub Actions (fluxo "backtest-preco-justo", mensal ou manual) e grava dados-publicos/backtest-preco-justo.json.</p></section>`;
  }
  const ms = METODOS.filter((m) => json.metodos[m]);
  const ref = (json.referencia && json.referencia.bova11) || { anos: [], metricas: {} };
  const uni = (json.referencia && json.referencia.universo) || { anos: [], metricas: {} };
  const anos = ref.anos.map((x) => x.ano);
  // Período mostrado = anos com pelo menos uma carteira formada (a CVM só traz ações em circulação a partir de certo exercício).
  const comCart = anos.filter((a) => ms.some((m) => (json.metodos[m].anos || []).some((x) => x.ano === a && x.n > 0)));
  const de = comCart.length ? comCart[0] : anos[0] ?? '', ate = comCart.length ? comCart[comCart.length - 1] : anos[anos.length - 1] ?? '';
  const titulo = o.titulo || `Backtest do preço justo (${E(de)}–${E(ate)})`;

  const linha = (nome, mt, n, semBova) => {
    const mm = mt || {}, ab = mm.acimaBova || { x: 0, y: 0 };
    return `<tr><td>${E(nome)}</td>${cel(mm.cagr)}${cel(mm.acumulado)}${cel(mm.piorAno && mm.piorAno.retorno)}<td style="text-align:right">${ab.y && !semBova ? `${E(ab.x)} de ${E(ab.y)}` : '—'}</td><td style="text-align:right">${fin(n) ? fmt(n, 1) : '—'}</td></tr>`;
  };
  const medN = (anosM) => { const v = (anosM || []).filter((x) => !x.parcial).map((x) => x.n).filter(fin); return v.length ? media(v) : null; };
  let t1 = `<div class="t-wrap"><table class="bt1518-t"><thead><tr><th>Método</th><th class="n">CAGR</th><th class="n">Acumulado</th><th class="n">Pior ano</th><th class="n">Anos acima do BOVA11</th><th class="n">Ativos (média)</th></tr></thead><tbody>`;
  for (const m of ms) t1 += linha(NOMES[m], json.metodos[m].metricas, medN(json.metodos[m].anos));
  t1 += linha('Universo igual-ponderado', uni.metricas, medN(uni.anos));
  t1 += linha('BOVA11', ref.metricas, 1, true);
  t1 += '</tbody></table></div>';

  const mapa = (arr) => new Map((arr || []).map((x) => [x.ano, x]));
  const mm = ms.map((m) => mapa(json.metodos[m].anos)), mu = mapa(uni.anos), mr = mapa(ref.anos);
  let t2 = `<div class="t-wrap"><table class="bt1518-t"><thead><tr><th>Ano</th>${ms.map((m) => `<th class="n">${E(NOMES[m])}</th>`).join('')}<th class="n">Universo</th><th class="n">BOVA11</th></tr></thead><tbody>`;
  for (const a of comCart.length ? comCart : anos) {
    const r = mr.get(a), marca = r && r.parcial ? '*' : '';
    t2 += `<tr><td>${E(a)}${marca}</td>${mm.map((x) => cel(x.get(a) && x.get(a).retorno)).join('')}${cel(mu.get(a) && mu.get(a).retorno)}${cel(r && r.retorno)}</tr>`;
  }
  t2 += '</tbody></table></div>';

  let cart = '';
  for (const a of comCart.length ? comCart : anos) {
    let corpo = '';
    for (const m of ms) {
      const y = mm[ms.indexOf(m)].get(a);
      const l = y && y.carteira && y.carteira.length ? y.carteira.map((p) => `${E(p.ticker)} (${pct(p.margem)} de margem; ${pct(p.retorno)})`).join(', ') : 'sem ativos elegíveis';
      corpo += `<li><b>${E(NOMES[m])}</b>: ${l}</li>`;
    }
    cart += `<details><summary>Carteiras de ${E(a)}${mr.get(a) && mr.get(a).parcial ? ' (parcial)' : ''}</summary><ul>${corpo}</ul></details>`;
  }

  const ult = ms.length ? json.metodos[ms[0]].anos : [];
  const cheios = ult.filter((x) => !x.parcial).length;
  const adv = (json.advertencias || []).map((x) => `<li>${E(x)}</li>`).join('');
  const amostra = `Amostra: ${E(cheios)} carteiras anuais completas por método, até ${E((json.parametros && json.parametros.n) || PADRAO.n)} ativos cada` +
    (json.cobertura && json.cobertura.tickersComPreco != null ? `; ${E(json.cobertura.tickersComPreco)} tickers com preço` : '') +
    (json.periodo ? `; período ${E(json.periodo.de)} a ${E(json.periodo.ate)}` : '') + (json.gerado_em ? `; gerado em ${E(String(json.gerado_em).slice(0, 10))}` : '') +
    '. Linhas com * são parciais (ficam fora do CAGR e do acumulado).';
  return `${ESTILO}<section class="card bt1518"><h3>${titulo}</h3>
<small>Decisão no fechamento de maio de cada ano com dados da CVM até o exercício anterior; carteira de pesos iguais por 12 meses; retorno com proventos. Resultado histórico, não previsão.</small>
${t1}${t2}<div>${cart}</div>
<details><summary>Como ler / limitações</summary><p><small>${amostra}</small></p><ul>${adv}</ul></details></section>`;
}

return Object.freeze({ versao: 1518, PADRAO, METODOS, tetos, selecionar, simular, metricas, html });
});
