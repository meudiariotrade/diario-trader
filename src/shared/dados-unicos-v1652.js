/* v1652 — Dados únicos: uma fonte e uma regra para cada tipo de dado, usadas por todas as telas
 * (app, Terminal, Research, Screener, fichas, PDFs, carteira). Se duas telas mostram o mesmo dado,
 * as duas chamam a mesma função daqui e mostram o mesmo número.
 *
 * Preço: Profit ao vivo (≤ 3 min) → entre Profit salvo, leituras de Cotações e a rota pública
 *   /v1/cotacoes-ativos (TradingView), fica a mais nova. Empate de até 1 s: Profit.
 * Fundamentos: P/L, P/VP, DY e valor de mercado da coleta, refeitos pelo preço único
 *   (P/L e P/VP sobem com o preço, DY cai). Limites iguais em todas as telas: P/L > 200,
 *   P/VP > 50, EV/EBITDA > 100 e DY > 35% viram "sem dado".
 * Macro: taxas-registro-v1699.js (uma entrada por taxa: fonte, faixa, prazo e conferência). Sem valor fixo de reserva.
 * Fundamentos certificados: dados-certificados-v1699.js com a ficha oficial de dados-publicos/fiscal-dados.json.
 * Sem Supabase e sem timer: carrega sob demanda e guarda a última leitura no aparelho.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.DiarioDados) root.DiarioDados = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1652;
  const CF = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const PROFIT_FRESCO = 180000;
  const num = (x) => { if (x === null || x === undefined || x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  const hora = (o) => {
    if (!o) return null;
    const v = o.at ?? o.em ?? o.horarioPreco ?? o.priceAt ?? o.dado_em ?? o.data ?? null;
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000;
    const t = Date.parse(v || '');
    return Number.isFinite(t) ? t : null;
  };

  /* ------------------------------------------------------------------ PREÇO */
  /** Regra única de preço. c = {profit, profitSalvo, outros:[...]} com {px, at|em, d1, ant, fonte}. */
  function escolherPreco(c, agora = Date.now()) {
    const ok = (q) => q && num(q.px ?? q.preco ?? q.ult) > 0;
    const norm = (q, fonte) => {
      const px = num(q.px ?? q.preco ?? q.ult), ant = num(q.ant ?? q.fechamentoAnterior ?? q.pc);
      const d1 = num(q.d1 ?? q.var ?? q.chg) ?? (ant > 0 ? (px / ant - 1) * 100 : null);
      const h = hora(q);
      return { px, d1, ant: ant ?? (d1 != null ? px / (1 + d1 / 100) : null), at: h ? new Date(h).toISOString() : null, fonte: fonte || q.fonte || 'TradingView', src: (fonte || q.fonte) === 'Profit' ? 'Profit' : (q.src || 'TV') };
    };
    const pf = c?.profit;
    if (ok(pf)) { const h = hora(pf); if (h && h <= agora + 60000 && agora - h < PROFIT_FRESCO) return Object.assign(norm(pf, 'Profit'), { aoVivo: true }); }
    const lista = [];
    if (ok(c?.profitSalvo)) lista.push(norm(c.profitSalvo, 'Profit'));
    if (ok(pf)) lista.push(norm(pf, 'Profit'));
    for (const q of c?.outros || []) if (ok(q)) lista.push(norm(q));
    if (!lista.length) return null;
    lista.sort((a, b) => {
      const ha = hora(a), hb = hora(b);
      if (ha && hb && Math.abs(ha - hb) > 1000) return hb - ha;
      if (ha && !hb) return -1;
      if (hb && !ha) return 1;
      return (b.fonte === 'Profit') - (a.fonte === 'Profit');
    });
    return lista[0];
  }
  /** Preço único do ativo (app e Terminal). Usa DiarioPreco quando existe. */
  function preco(tk, mk, agora = Date.now()) {
    try { return w.DiarioPreco?.get?.(tk, mk, agora) || null; } catch { return null; }
  }
  function px(tk, mk, reserva) { const q = preco(tk, mk); return q && q.px > 0 ? q.px : (num(reserva) > 0 ? num(reserva) : null); }
  /** Garante o preço de uma lista de ativos (um pedido em lotes de 60). */
  function garantirPrecos(tks, mk) {
    try { return w.DiarioPreco?.garantir ? w.DiarioPreco.garantir(tks, mk) : Promise.resolve(false); } catch { return Promise.resolve(false); }
  }

  /* ----------------------------------------------------------- FUNDAMENTOS */
  const LIMITES = Object.freeze({ pl: 200, pvp: 50, ev_ebitda: 100, dy: 35 });
  const precoBase = (r) => num(r?.preco_base1652 ?? r?.preco_referencia ?? r?.preco_coleta ?? r?.close ?? r?.preco);
  /** Múltiplos refeitos pelo preço único. row: linha da coleta; pxAgora: preço único (opcional). */
  function multiplos(row, pxAgora) {
    if (!row) return null;
    const base = precoBase(row);
    const p = num(pxAgora) > 0 ? num(pxAgora) : base;
    const f = base > 0 && p > 0 ? p / base : 1;
    const pl0 = num(row.pl ?? row.p_l ?? row.price_earnings_ttm), pvp0 = num(row.pvp ?? row.p_vp ?? row.price_book_fq);
    const dy0 = num(row.dividend_yield ?? row.dy ?? row.dividends_yield_current), cap0 = num(row.valor_mercado_brl ?? row.market_cap_usd ?? row.market_cap ?? row.cap);
    const ev0 = num(row.ev_ebitda);
    const corta = (v, lim, k) => (v == null ? null : (k === 'dy' ? (v < 0 || v > lim ? null : v) : (Math.abs(v) > lim ? null : v)));
    return {
      preco: p, precoBase: base, fator: f,
      pl: corta(pl0 == null ? null : pl0 * f, LIMITES.pl, 'pl'),
      pvp: corta(pvp0 == null ? null : pvp0 * f, LIMITES.pvp, 'pvp'),
      dy: corta(dy0 == null ? null : dy0 / f, LIMITES.dy, 'dy'),
      ev_ebitda: corta(ev0, LIMITES.ev_ebitda, 'ev'),
      cap: cap0 == null ? null : cap0 * f
    };
  }
  /** v1654: fundamentos de uma ação dos EUA, iguais no Research e no Terminal. row: linha do screener US
   * (/v1/screeners?market=US); cons: consenso (consenso-btc.json, consenso_us[tk]) quando houver.
   * P/L projetado: consenso refeito pelo preço único (P/L × preço ÷ preço do consenso); sem consenso, o
   * forward da coleta refeito do mesmo jeito. Yields caem quando o preço sobe. */
  function fundamentosUS(row, pxAgora, cons) {
    if (!row) return null;
    const m = multiplos(row, pxAgora);
    const p = m.preco, f = m.fator;
    const fc = cons && num(cons.close) > 0 && p > 0 ? p / num(cons.close) : null;
    const fwdC = num(cons?.forwardPE), fwdR = num(row.forward_pe);
    let peProj = fwdC != null && fc ? fwdC * fc : (fwdR != null ? fwdR * f : null);
    if (peProj != null && Math.abs(peProj) > LIMITES.pl) peProj = null;
    const yieldF = (v) => { const n = num(v); return n == null ? null : n / f; };
    const tsy = yieldF(row.total_shareholder_yield ?? row.dividend_yield);
    return {
      preco: p, fator: f, pl: m.pl, peProj, pvp: m.pvp, dy: m.dy, cap: m.cap, ev_ebitda: m.ev_ebitda,
      fcf_yield: yieldF(row.fcf_yield), tsy: tsy != null && (tsy < 0 || tsy > LIMITES.dy) ? null : tsy,
      roe: num(row.roe), roic: num(row.roic), margem_liquida: num(row.margem_liquida), fcf_margin: num(row.fcf_margin),
      peg: num(row.peg_ratio), divida_ebitda: num(row.net_debt_ebitda), receita_cresc: num(row.revenue_growth_yoy), lpa_cresc: num(row.eps_growth_yoy),
      empresa: row.empresa || row.company_name || null, setor: row.setor || row.sector || null
    };
  }
  /* v1754: os outros múltiplos que andam com o preço. EV anda só pela parte do valor de mercado. */
  const COM_PRECO = Object.freeze(['p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro']);
  /** Aplica multiplos() na própria linha (guarda a base uma vez para não refazer em cima de refeito). */
  function reprecificar(row, pxAgora) {
    if (!row) return row;
    if (row.preco_base1652 == null) row.preco_base1652 = precoBase(row);
    if (row._fund1652 == null) row._fund1652 = { pl: row.pl, pvp: row.pvp, dy: row.dividend_yield ?? row.dy, cap: row.valor_mercado_brl, ev: row.ev_ebitda, dp: row.dividendo_pago, v1754: Object.fromEntries([...COM_PRECO, 'ev_ebit'].filter((k) => num(row[k]) != null).map((k) => [k, row[k]])) };
    const b = row._fund1652;
    const m = multiplos({ preco_base1652: row.preco_base1652, pl: b.pl, pvp: b.pvp, dividend_yield: b.dy, valor_mercado_brl: b.cap, ev_ebitda: b.ev }, pxAgora);
    if (!m) return row;
    row.pl = m.pl; row.pvp = m.pvp; if ('dividend_yield' in row || b.dy != null) row.dividend_yield = m.dy; if ('dy' in row) row.dy = m.dy;
    if (num(b.dp) != null) row.dividendo_pago = num(b.dp) / m.fator; // v1751: o pago também anda com o preço
    if (b.cap != null) row.valor_mercado_brl = m.cap; row.ev_ebitda = m.ev_ebitda;
    for (const [k, v] of Object.entries(b.v1754 || {})) if (k !== 'ev_ebit') row[k] = v * m.fator; else if (num(b.ev) > 0 && num(m.ev_ebitda) > 0) row[k] = v * (m.ev_ebitda / b.ev); // o numerador é o mesmo do EV/EBITDA
    return row;
  }

  /* ----------------------------------------------------------------- MACRO */
  const LS = 'diario-dados-unicos-v1652';
  const cache = { mf: null, juros: null, fred: null, jur: null, ntnb: null, fiscal: null, em: 0 };
  try { const s = JSON.parse(w.localStorage?.getItem(LS) || 'null'); if (s && typeof s === 'object') Object.assign(cache, s); } catch {}
  const guarda = () => { try { w.localStorage?.setItem(LS, JSON.stringify({ mf: cache.mf, juros: cache.juros, fred: cache.fred, jur: cache.jur, ntnb: cache.ntnb, em: cache.em })); } catch {} };
  const mf = () => { try { const g = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; return (g && g.brasil) ? g : cache.mf; } catch { return cache.mf; } };
  /* v1699: toda taxa vem do registro único (taxas-registro-v1699.js), que confere faixa, prazo e uma segunda conta.
   * Sem fonte, a taxa fica vazia. O valor fixo que existia aqui escondia a falha e envelhecia calado. */
  const TX = () => w.DiarioTaxas || (typeof require === 'function' ? require('./taxas-registro-v1699.js') : null);
  let memo = null;
  function taxas(agora = Date.now()) {
    const T = TX(); if (!T) return {};
    const m = mf(), k = [cache.em, cache.juros, cache.fred, cache.jur, cache.ntnb, m];
    if (memo && Math.abs(agora - memo.em) < 60000 && memo.k.every((x, i) => x === k[i])) return memo.L;
    memo = { em: agora, k, L: T.ler({ juros: cache.juros, macroFiscal: m, fred: cache.fred, jur: cache.jur, ntnb: cache.ntnb }, agora) };
    return memo.L;
  }
  /** Taxa com valor, data, fonte e situação (st). Sem valor confiável: null. */
  const taxa = (id) => { const t = taxas()[id]; return t && num(t.v) != null ? t : null; };
  const selic = () => taxa('selic'), cdi = () => taxa('cdi'), ipca12 = () => taxa('ipca12'), focus12m = () => taxa('focus12m'), ntnb = () => taxa('ntnb');
  const juroReal = () => taxa('juroReal'), fed = () => taxa('fed'), us10y = () => taxa('us10y'), us2y = () => taxa('us2y');
  /** Só o número. Sem fonte oficial: undefined, para Number() não virar zero (a tela mostra que falta). */
  function valor(nome) { const t = taxa(nome); return t ? t.v : undefined; }
  function fmt(v, d = 2) { const n = num(v); return n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /* v1699: ficha oficial de cada ação (ronda do Fiscal dos Dados, dias úteis). Um arquivo, uma leitura por 6 horas. */
  let vooF = null;
  const fiscal = () => cache.fiscal;
  const fichaFiscal = (tk) => cache.fiscal?.br?.[String(tk || '').toUpperCase()] || null;
  function carregarFiscal() {
    if (cache.fiscal && Date.now() - (cache.fiscalEm || 0) < 6 * 3600e3) return Promise.resolve(cache.fiscal);
    if (vooF) return vooF;
    vooF = jget('dados-publicos/fiscal-dados.json', 15000).then((j) => { if (j?.br) { cache.fiscal = j; cache.fiscalEm = Date.now(); } return cache.fiscal; }).finally(() => { vooF = null; });
    return vooF;
  }
  /* v1702: 12 meses da SEC das ações dos EUA. Só carrega quando um relatório ou um duelo americano pede. */
  let vooUS = null;
  function carregarFiscalUS() {
    if (cache.sec12 && Date.now() - (cache.sec12Em || 0) < 6 * 3600e3) return Promise.resolve(cache.sec12);
    if (vooUS) return vooUS;
    vooUS = jget('dados-publicos/sec-12m.json', 20000).then((j) => { if (j?.empresas) { cache.sec12 = j; cache.sec12Em = Date.now(); } return cache.sec12 || null; }).finally(() => { vooUS = null; });
    return vooUS;
  }
  const fichaFiscalUS = (tk) => { const t = String(tk || '').toUpperCase(), x = cache.sec12?.empresas?.[t]; return x && w.DiarioFiscal?.fichaUS ? w.DiarioFiscal.fichaUS(t, x) : null; };
  /** Linha de Ranking com os números conferidos. Brasil: ficha da CVM; EUA: contas da coleta entre si e com a SEC. */
  function certificarLinha(row, mk = 'BR') {
    const F = w.DiarioFiscal; if (!F || !row) return row;
    try { if (mk === 'US') { const f = fichaFiscalUS(row.ticker), L = row.fiscal && !(f && !row.fiscal.of) ? row : F.aplicarUS(row, null, f); if (!f || L.margem_ebit !== undefined || !F.NOVOS) return L; const c = F.aplicarUS(L, null, f, { completa: true }), n = {}; for (const k of F.NOVOS) if (c[k] != null) n[k] = c[k]; return { ...L, ...n }; } /* v1754: ficha completa também nos EUA */ const f = fichaFiscal(row.ticker); return comNota(f || !row.fiscal?.ate ? F.aplicar(row, f, { preco: row.preco_referencia }) : row); } catch { return row; }
  }
  /** v1754: a nota nasce aqui, junto com a linha certificada. Quem lê a linha lê a mesma nota: ficha, Rankings, carteiras, PDF e Terminal. */
  function comNota(row) {
    if (row.fiscal?.ate && row.pl_ativo === undefined) return row; // linha de coleta antiga, sem a ficha completa: fica a nota que veio com ela
    const d = w.DiarioScreenersInteligencia?.diagnostics?.('BR', row); if (!d) return row;
    return { ...row, score_quant_br: d.modelScore, score_model_version: d.expectedVersion, pilares: Object.fromEntries(d.parts.map((p) => [p.id, p.score])) };
  }

  let voo = null;
  async function jget(url, ms = 9000) {
    if (typeof fetch !== 'function') return null;
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), ms) : null;
    try { const r = await fetch(url, { signal: ac?.signal, credentials: 'omit' }); return r.ok ? await r.json() : null; } catch { return null; } finally { if (t) clearTimeout(t); }
  }
  /** Carrega as fontes de macro (uma vez a cada 10 min, ou forçado). */
  function carregar(forcar = false) {
    if (voo) return voo;
    if (!forcar && Date.now() - (cache.em || 0) < 600000 && cache.juros && cache.fred) return Promise.resolve(api);
    voo = Promise.all([jget(CF + 'juros'), jget('dados-publicos/fred-eua.json'), jget(CF + 'macro?modo=cotacoes&aba=jur'), jget('dados-publicos/macro-fiscal.json'), jget('dados-publicos/ntnb-tesouro.json')])
      .then(([j, f, jur, m, nt]) => {
        if (j) cache.juros = j; if (f?.series) cache.fred = { versao: f.versao, gerado_em: f.gerado_em, series: Object.fromEntries(Object.entries(f.series).map(([k, s]) => [k, (s || []).slice(-400)])) };
        if (jur) cache.jur = jur; if (m?.brasil) cache.mf = m; if (nt?.titulos) cache.ntnb = nt;
        cache.em = Date.now(); guarda();
        try { w.dispatchEvent?.(new CustomEvent('diario:dados', { detail: { versao: VERSAO } })); } catch {}
        return api;
      }).finally(() => { voo = null; });
    return voo;
  }
  /** Para testes e para o Terminal, que já tem os arquivos carregados: injeta as fontes. */
  function alimentar(o = {}) {
    if (o.juros) cache.juros = o.juros; if (o.fred) cache.fred = o.fred.series ? o.fred : { series: o.fred }; if (o.jur) cache.jur = o.jur; if (o.macroFiscal) cache.mf = o.macroFiscal; if (o.ntnb) cache.ntnb = o.ntnb; if (o.sec12) { cache.sec12 = o.sec12; cache.sec12Em = Date.now(); } if (o.fiscal) { cache.fiscal = o.fiscal; cache.fiscalEm = Date.now(); } memo = null;
    cache.em = Date.now();
    return api;
  }

  const api = Object.freeze({
    versao: VERSAO, escolherPreco, preco, px, garantirPrecos,
    LIMITES, multiplos, reprecificar, fundamentosUS,
    macro: Object.freeze({ selic, cdi, ipca12, focus12m, ntnb, juroReal, fed, us10y, us2y, valor, taxas, taxa }),
    fiscal, fichaFiscal, carregarFiscal, carregarFiscalUS, fichaFiscalUS, certificarLinha,
    carregar, alimentar, fmt, _cache: cache
  });
  return api;
});
