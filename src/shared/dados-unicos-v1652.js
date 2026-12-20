/* v1652 — Dados únicos: uma fonte e uma regra para cada tipo de dado, usadas por todas as telas
 * (app, Terminal, Research, Screener, fichas, PDFs, carteira). Se duas telas mostram o mesmo dado,
 * as duas chamam a mesma função daqui e mostram o mesmo número.
 *
 * Preço: Profit ao vivo (≤ 3 min) → entre Profit salvo, leituras de Cotações e a rota pública
 *   /v1/cotacoes-ativos (TradingView), fica a mais nova. Empate de até 1 s: Profit.
 * Fundamentos: P/L, P/VP, DY e valor de mercado da coleta, refeitos pelo preço único
 *   (P/L e P/VP sobem com o preço, DY cai). Limites iguais em todas as telas: P/L > 200,
 *   P/VP > 50, EV/EBITDA > 100 e DY > 35% viram "sem dado".
 * Macro: Selic, CDI e IPCA 12 m pelo Banco Central (/v1/juros, reserva macro-fiscal.json);
 *   Fed = faixa do FOMC no FRED (DFEDTARL–DFEDTARU), contas pelo ponto médio;
 *   Treasury 10 e 2 anos = cotação do dia (TradingView) e, sem ela, FRED; juro real = Fisher.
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
  /** Aplica multiplos() na própria linha (guarda a base uma vez para não refazer em cima de refeito). */
  function reprecificar(row, pxAgora) {
    if (!row) return row;
    if (row.preco_base1652 == null) row.preco_base1652 = precoBase(row);
    if (row._fund1652 == null) row._fund1652 = { pl: row.pl, pvp: row.pvp, dy: row.dividend_yield ?? row.dy, cap: row.valor_mercado_brl, ev: row.ev_ebitda };
    const b = row._fund1652;
    const m = multiplos({ preco_base1652: row.preco_base1652, pl: b.pl, pvp: b.pvp, dividend_yield: b.dy, valor_mercado_brl: b.cap, ev_ebitda: b.ev }, pxAgora);
    if (!m) return row;
    row.pl = m.pl; row.pvp = m.pvp; if ('dividend_yield' in row || b.dy != null) row.dividend_yield = m.dy; if ('dy' in row) row.dy = m.dy;
    if (b.cap != null) row.valor_mercado_brl = m.cap; row.ev_ebitda = m.ev_ebitda;
    return row;
  }

  /* ----------------------------------------------------------------- MACRO */
  const LS = 'diario-dados-unicos-v1652';
  const cache = { mf: null, juros: null, fred: null, jur: null, em: 0 };
  try { const s = JSON.parse(w.localStorage?.getItem(LS) || 'null'); if (s && typeof s === 'object') Object.assign(cache, s); } catch {}
  const guarda = () => { try { w.localStorage?.setItem(LS, JSON.stringify({ mf: cache.mf, juros: cache.juros, fred: cache.fred, jur: cache.jur, em: cache.em })); } catch {} };
  const mf = () => { try { const g = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; return (g && g.brasil) ? g : cache.mf; } catch { return cache.mf; } };
  const ultimo = (serie) => (Array.isArray(serie) && serie.length ? serie[serie.length - 1] : null);
  const sinal = (v, data, fonte) => (num(v) == null ? null : { v: num(v), data: data || null, fonte });
  const fredSerie = (id) => cache.fred?.series?.[id] || null;
  const jurItem = (nomes) => {
    const l = cache.jur?.itens || cache.jur?.dados || (Array.isArray(cache.jur) ? cache.jur : []);
    for (const it of l || []) { const k = String(it?.s ?? it?.n ?? it?.nome ?? it?.c ?? '').toUpperCase(); if (nomes.some((n) => k === n || k.endsWith(':' + n))) return it; }
    return null;
  };

  function selic() {
    const j = cache.juros?.selic; const a = num(j?.v ?? j?.valor);
    if (a > 0 && a < 60) return sinal(a, j.d || j.data, 'Banco Central (SGS 432)');
    const m = mf()?.brasil?.selic_meta; return m ? sinal(m.valor, m.data, 'Banco Central (SGS 432)') : null;
  }
  function cdi() {
    const j = cache.juros?.cdi; const a = num(j?.v ?? j?.valor);
    if (a > 0 && a < 60) return sinal(a, j.d || j.data, 'Banco Central (SGS 4389)');
    const s = selic(); return s ? sinal(Math.round((s.v - 0.10) * 100) / 100, s.data, 'Selic − 0,10 (sem o CDI do dia)') : null;
  }
  function ipca12() {
    const m = mf()?.brasil?.ipca_12m; if (m && num(m.valor) != null) return sinal(m.valor, m.data, 'IBGE via Banco Central');
    const j = cache.juros?.ipca12; return j ? sinal(j.v, j.d, 'IBGE via Banco Central') : null;
  }
  function focus12m() {
    const m = mf()?.brasil?.focus_ipca_12m; const v = num(m?.valor ?? m);
    if (v != null) return sinal(v, m?.data, 'Focus (12 meses)');
    const j = cache.juros?.focus?.ipca12m; return j ? sinal(j.v, j.data, 'Focus (12 meses)') : null;
  }
  function ntnb() { const m = mf()?.brasil?.ntnb_real; return m ? sinal(m.valor ?? m, m.data, 'Tesouro (NTN-B)') : null; }
  /** Juro real ex-post por Fisher: (1+Selic)/(1+IPCA 12 m) − 1. */
  function juroReal() {
    const s = selic(), i = ipca12(); if (!s || !i) return null;
    return sinal(Math.round((((1 + s.v / 100) / (1 + i.v / 100)) - 1) * 10000) / 100, i.data, 'Selic e IPCA 12 m (Fisher)');
  }
  /** Fed: faixa do FOMC (FRED DFEDTARL–DFEDTARU); contas pelo ponto médio. */
  function fed() {
    const u = ultimo(fredSerie('DFEDTARU')), l = ultimo(fredSerie('DFEDTARL'));
    const teto = num(u?.[1]), piso = num(l?.[1]);
    if (teto == null || piso == null) return null;
    const ef = ultimo(fredSerie('EFFR'));
    return { v: (teto + piso) / 2, meio: (teto + piso) / 2, piso, teto, efetiva: num(ef?.[1]), data: u[0], fonte: 'Fed (FRED)', texto: fmt(piso) + '–' + fmt(teto) + '%' };
  }
  function treasury(nomes, serie) {
    const it = jurItem(nomes); const v = num(it?.p ?? it?.px ?? it?.preco ?? it?.valor ?? it?.close);
    const t = hora(it) || hora(cache.jur);
    if (v != null && v > 0 && v < 30 && (!t || Date.now() - t < 36 * 3600e3)) return { v, data: t ? new Date(t).toISOString() : null, fonte: 'TradingView (dia)', d1: num(it?.v ?? it?.var_pct) };
    const f = ultimo(fredSerie(serie)); return f ? sinal(f[1], f[0], 'FRED (fechamento)') : null;
  }
  const us10y = () => treasury(['US10Y', 'US10A', '^TNX'], 'DGS10');
  const us2y = () => treasury(['US02Y', 'US2Y', 'US02A'], 'DGS2');

  /** Valor numérico com a mesma reserva para todas as telas (última leitura guardada no aparelho). */
  const RESERVA = Object.freeze({ selic: 13.75, cdi: 13.65, ipca12: 4.82, fed: 4.125, us10y: 4.5, juroReal: 8.5 });
  function valor(nome) {
    const f = { selic, cdi, ipca12, fed, us10y, us2y, juroReal, focus12m, ntnb }[nome];
    const s = f ? f() : null;
    return s && num(s.v) != null ? s.v : (RESERVA[nome] ?? null);
  }
  function fmt(v, d = 2) { const n = num(v); return n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }); }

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
    voo = Promise.all([jget(CF + 'juros'), jget('dados-publicos/fred-eua.json'), jget(CF + 'macro?modo=cotacoes&aba=jur'), jget('dados-publicos/macro-fiscal.json')])
      .then(([j, f, jur, m]) => {
        if (j) cache.juros = j; if (f?.series) cache.fred = { versao: f.versao, gerado_em: f.gerado_em, series: Object.fromEntries(Object.entries(f.series).map(([k, s]) => [k, (s || []).slice(-400)])) };
        if (jur) cache.jur = jur; if (m?.brasil) cache.mf = m;
        cache.em = Date.now(); guarda();
        try { w.dispatchEvent?.(new CustomEvent('diario:dados', { detail: { versao: VERSAO } })); } catch {}
        return api;
      }).finally(() => { voo = null; });
    return voo;
  }
  /** Para testes e para o Terminal, que já tem os arquivos carregados: injeta as fontes. */
  function alimentar(o = {}) {
    if (o.juros) cache.juros = o.juros; if (o.fred) cache.fred = o.fred.series ? o.fred : { series: o.fred }; if (o.jur) cache.jur = o.jur; if (o.macroFiscal) cache.mf = o.macroFiscal;
    cache.em = Date.now();
    return api;
  }

  const api = Object.freeze({
    versao: VERSAO, escolherPreco, preco, px, garantirPrecos,
    LIMITES, multiplos, reprecificar, fundamentosUS,
    macro: Object.freeze({ selic, cdi, ipca12, focus12m, ntnb, juroReal, fed, us10y, us2y, valor, RESERVA }),
    carregar, alimentar, fmt, _cache: cache
  });
  return api;
});
