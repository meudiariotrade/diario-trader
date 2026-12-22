/* v1605 — Cliente leve para /v1/itick-vivo (iTick -> TradingView -> Yahoo).
 * Nunca contém token no front. Polling conservador de 60s apenas com aba visível.
 * Mantém Profit (B3), Binance (cripto) e Finnhub (ações EUA) como fontes primárias.
 */
(function (root) {
  'use strict';
  const ALIAS = {
    '^GSPC': 'SPX', 'SP:SPX': 'SPX', 'S&P 500': 'SPX', SPX: 'SPX',
    '^NDX': 'NDX', '^IXIC': 'NDX', 'NASDAQ:NDX': 'NDX', 'NASDAQ 100': 'NDX', NDX: 'NDX',
    '^DJI': 'US30', 'DJ:DJI': 'US30', DJI: 'US30', US30: 'US30', DOW: 'US30',
    '^VIX': 'VIX', 'TVC:VIX': 'VIX', VIX: 'VIX',
    'ES=F': 'ES', 'ES1!': 'ES', 'S&P FUT.': 'ES', ES: 'ES',
    'NQ=F': 'NQ', 'NQ1!': 'NQ', 'NASDAQ FUT.': 'NQ', NQ: 'NQ',
    'YM=F': 'YM', 'YM1!': 'YM', 'DOW FUT.': 'YM', YM: 'YM',
    'CL=F': 'CL', 'CL1!': 'CL', WTI: 'CL', CL: 'CL',
    'GC=F': 'GC', 'GC1!': 'GC', OURO: 'GC', GOLD: 'GC', GC: 'GC',
  };
  const state = { itens: {}, em: '', temTokenItick: false, fontes: {}, ts: 0, loading: false };
  const baseUrl = () => {
    try {
      return String(root.DIARIO_WORKER_URL || 'https://diario-trader.lucianosilva43567.workers.dev').replace(/\/+$/, '');
    } catch (_) {
      return 'https://diario-trader.lucianosilva43567.workers.dev';
    }
  };
  async function atualizar(force) {
    if (state.loading) return state;
    // v1681: sem nenhum ativo na resposta (serviço sem chave), consulta só a cada 10 min.
    const vazio = state.lido && !Object.keys(state.itens).length;
    if (!force && state.lido && Date.now() - state.lido < (vazio ? 600_000 : 55_000)) return state;
    if (typeof document !== 'undefined' && document.hidden && !force) return state;
    if (root.DIARIO_DEMO) return state;
    state.loading = true;
    state.lido = Date.now();
    try {
      const r = await fetch(baseUrl() + '/v1/itick-vivo', {
        method: 'GET',
        credentials: 'omit',
        headers: { accept: 'application/json' },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10_000) : undefined,
      });
      if (r.ok) {
        const j = await r.json();
        if (j && j.itens && typeof j.itens === 'object') {
          state.itens = j.itens;
          state.em = j.em || new Date().toISOString();
          state.temTokenItick = !!j.temTokenItick;
          state.fontes = j.fontes || {};
          state.ts = Date.now();
          try { root.dispatchEvent(new CustomEvent('diario:pulso-vivo', { detail: { fonte: 'itick', em: state.ts } })); } catch (_) {}
        }
      }
    } catch (_) {}
    finally { state.loading = false; }
    return state;
  }
  function get(rawKey) {
    const k = ALIAS[String(rawKey || '').trim().toUpperCase()] || String(rawKey || '').trim().toUpperCase();
    const it = state.itens[k];
    if (!it || !(Number(it.px) > 0)) return null;
    if (state.ts && Date.now() - state.ts > 10 * 60_000) return null;
    return it;
  }
  root.DiarioItickVivo = Object.freeze({
    get,
    atualizar,
    status: () => ({ em: state.em, temTokenItick: state.temTokenItick, fontes: state.fontes, ativos: Object.keys(state.itens).length }),
    cadeia: ['iTick', 'TradingView', 'Yahoo'],
  });
  if (typeof setTimeout === 'function' && typeof setInterval === 'function' && !root.DIARIO_DEMO) {
    setTimeout(() => atualizar(false), 4500);
    setInterval(() => { if (typeof document === 'undefined' || !document.hidden) atualizar(false); }, 60_000);
  }
})(typeof window !== 'undefined' ? window : globalThis);
