/* Diário de Trader v1563 — Terminal Bloomberg Independente
 * Motor standalone sem menus do Diário, 100% Cloudflare + dados-publicos/*.json, zero Supabase.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc) return;

  const CF_V1 = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const CF_TERM = CF_V1 + 'fn/terminal';
  const RAW_BASE = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
  const SPLIT_KEY = 'diario:bbg:splits:v1563';
  const MAP_CACHE_KEY = 'diario-term-mapa';

  const DEFAULT_SPLITS = {
    gip_h: 65,
    gip_rv: 54,
    hs_h: 65,
    hs_rv: 54,
    lp_h: 50,
    lp_lv: 52,
    lp_rv: 52,
    ficha_h: 58,
    bib_h: 28,
    mapa_h: 64
  };

  /* ---------- Utilitários ---------- */
  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const fmtN = (v, d = 2) => {
    const n = num(v);
    if (n === null) return '—';
    return n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const fmtPct = (v, d = 2) => {
    const n = num(v);
    if (n === null) return '—';
    return (n > 0 ? '+' : '') + fmtN(n, d) + '%';
  };
  const clsChg = (v) => {
    const n = num(v);
    if (n === null || n === 0) return 'flat';
    return n > 0 ? 'up' : 'dn';
  };
  const parseTs = (ts) => {
    if (ts === null || ts === undefined || ts === '') return null;
    if (typeof ts === 'string' && Number.isNaN(Number(ts))) {
      const d = new Date(ts);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const n = Number(ts);
    if (!Number.isFinite(n)) return null;
    const d = new Date(n > 1e12 ? n : n * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const fmtDt = (ts, intraday) => {
    if (!ts) return '';
    const d = parseTs(ts);
    if (!d) return String(ts);
    return intraday
      ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
      : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Sao_Paulo' });
  };
  const fmtTime = (ts) => {
    const d = parseTs(ts);
    if (!d) return '';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  };
  const brtDateKey = (ts) => {
    const d = parseTs(ts);
    if (!d) return '';
    return d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  };

  const SYMBOL_ALIASES = {
    IBOV: { cf: 'IBOV', nome: 'Ibovespa B3', dec: 0 },
    BVSP: { cf: 'IBOV', nome: 'Ibovespa B3', dec: 0 },
    WIN: { cf: 'WIN', nome: 'Mini Índice (Ref. IBOV)', dec: 0 },
    SPX: { cf: 'SPX', nome: 'S&P 500 Index', dec: 2 },
    SP500: { cf: 'SPX', nome: 'S&P 500 Index', dec: 2 },
    NDX: { cf: 'NDX', nome: 'Nasdaq 100', dec: 2 },
    DJI: { cf: 'DJI', nome: 'Dow Jones Industrial', dec: 2 },
    DAX: { cf: 'GER40', nome: 'DAX 40 Alemanha', dec: 2 },
    VIX: { cf: 'VIX', nome: 'CBOE Volatility Index', dec: 2 },
    DXY: { cf: 'DXY', nome: 'US Dollar Index Spot', dec: 3 },
    USDBRL: { cf: 'USDBRL', nome: 'Dólar / Real (Spot)', dec: 4 },
    'USD/BRL': { cf: 'USDBRL', nome: 'Dólar / Real (Spot)', dec: 4 },
    WDO: { cf: 'WDO', nome: 'Dólar Futuro (Ref. Spot)', dec: 2 },
    EURUSD: { cf: 'EURUSD', nome: 'Euro / Dólar', dec: 4 },
    'EUR/USD': { cf: 'EURUSD', nome: 'Euro / Dólar', dec: 4 },
    GBPUSD: { cf: 'GBPUSD', nome: 'Libra / Dólar', dec: 4 },
    'GBP/USD': { cf: 'GBPUSD', nome: 'Libra / Dólar', dec: 4 },
    USDJPY: { cf: 'USDJPY', nome: 'Dólar / Iene', dec: 2 },
    'USD/JPY': { cf: 'USDJPY', nome: 'Dólar / Iene', dec: 2 },
    US10Y: { cf: 'US10Y', nome: 'US Treasury 10Y Yield', dec: 3 },
    US10A: { cf: 'US10Y', nome: 'US Treasury 10Y Yield', dec: 3 },
    USGG10YR: { cf: 'US10Y', nome: 'US Treasury 10Y Yield', dec: 3 },
    US02Y: { cf: 'US02Y', nome: 'US Treasury 2Y Yield', dec: 3 },
    US2A: { cf: 'US02Y', nome: 'US Treasury 2Y Yield', dec: 3 },
    USGG2YR: { cf: 'US02Y', nome: 'US Treasury 2Y Yield', dec: 3 },
    WTI: { cf: 'WTI', nome: 'Petróleo WTI NYMEX', dec: 2 },
    'CL1!': { cf: 'WTI', nome: 'Petróleo WTI NYMEX', dec: 2 },
    BRENT: { cf: 'BRENT', nome: 'Petróleo Brent ICE', dec: 2 },
    'BRN1!': { cf: 'BRENT', nome: 'Petróleo Brent ICE', dec: 2 },
    NG: { cf: 'NG', nome: 'Gás Natural (Henry Hub)', dec: 3 },
    'NG1!': { cf: 'NG', nome: 'Gás Natural (Henry Hub)', dec: 3 },
    OURO: { cf: 'OURO', nome: 'Ouro Futuro COMEX', dec: 2 },
    GOLD: { cf: 'OURO', nome: 'Ouro Futuro COMEX', dec: 2 },
    PRATA: { cf: 'PRATA', nome: 'Prata Futuro COMEX', dec: 2 },
    SILVER: { cf: 'PRATA', nome: 'Prata Futuro COMEX', dec: 2 },
    COBRE: { cf: 'COBRE', nome: 'Cobre Futuro COMEX', dec: 3 },
    'HG1!': { cf: 'COBRE', nome: 'Cobre Futuro COMEX', dec: 3 },
    BTC: { cf: 'BTC', nome: 'Bitcoin / USD', dec: 0 },
    BTCUSD: { cf: 'BTC', nome: 'Bitcoin / USD', dec: 0 },
    ETH: { cf: 'ETH', nome: 'Ethereum / USD', dec: 2 },
    ETHUSD: { cf: 'ETH', nome: 'Ethereum / USD', dec: 2 },
    SOL: { cf: 'SOL', nome: 'Solana / USD', dec: 2 },
    XRP: { cf: 'XRP', nome: 'XRP / USD', dec: 4 },
    EWZ: { cf: 'EWZ', nome: 'iShares MSCI Brazil ETF', dec: 2 }
  };

  function normTicker(raw) {
    const cleaned = String(raw || '').trim().toUpperCase().replace(/^.*:/, '').replace(/\//g, '').replace(/[^A-Z0-9.^=_!-]/g, '');
    return cleaned || 'IBOV';
  }
  function isBRTicker(tk) {
    return /^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}F?$/.test(tk);
  }
  function resolveSymbol(tk) {
    const u = normTicker(tk);
    if (SYMBOL_ALIASES[u]) return { disp: u, ...SYMBOL_ALIASES[u] };
    if (isBRTicker(u)) return { disp: u, cf: u.replace(/F$/, ''), nome: u + ' · B3', dec: 2 };
    return { disp: u, cf: u, nome: u, dec: 2 };
  }

  /* Países do Mapa Mundial (códigos ISO numéricos compatíveis com macro-global-v1315.js e terminal-mapa) */
  const MAP_COUNTRIES = {
    '076': { iso: '076', n: 'Brasil', idx: 'IBOV', fx: 'USDBRL', reg: 'america', x: 5, y: 5 },
    '840': { iso: '840', n: 'Estados Unidos', idx: 'SPX', fx: 'DXY', reg: 'america', x: 2, y: 2 },
    '124': { iso: '124', n: 'Canadá', idx: 'GSPTSE', fx: 'USDCAD', reg: 'america', x: 2, y: 1 },
    '484': { iso: '484', n: 'México', idx: 'MXX', fx: 'USDMXN', reg: 'america', x: 2, y: 3 },
    '032': { iso: '032', n: 'Argentina', idx: 'MERV', fx: 'USDARS', reg: 'america', x: 4, y: 6 },
    '152': { iso: '152', n: 'Chile', idx: 'IPSA', fx: 'USDCLP', reg: 'america', x: 3, y: 6 },
    '170': { iso: '170', n: 'Colômbia', idx: 'COLCAP', fx: 'USDCOP', reg: 'america', x: 3, y: 4 },
    '826': { iso: '826', n: 'Reino Unido', idx: 'FTSE', fx: 'GBPUSD', reg: 'europa', x: 7, y: 2 },
    '276': { iso: '276', n: 'Alemanha', idx: 'DAX', fx: 'EURUSD', reg: 'europa', x: 8, y: 2 },
    '250': { iso: '250', n: 'França', idx: 'CAC', fx: 'EURUSD', reg: 'europa', x: 7, y: 3 },
    '380': { iso: '380', n: 'Itália', idx: 'FTSEMIB', fx: 'EURUSD', reg: 'europa', x: 8, y: 3 },
    '724': { iso: '724', n: 'Espanha', idx: 'IBEX', fx: 'EURUSD', reg: 'europa', x: 7, y: 4 },
    '756': { iso: '756', n: 'Suíça', idx: 'SMI', fx: 'USDCHF', reg: 'europa', x: 8, y: 3 },
    '156': { iso: '156', n: 'China', idx: 'SSEC', fx: 'USDCNY', reg: 'asia', x: 11, y: 3 },
    '392': { iso: '392', n: 'Japão', idx: 'N225', fx: 'USDJPY', reg: 'asia', x: 12, y: 3 },
    '356': { iso: '356', n: 'Índia', idx: 'BSESN', fx: 'USDINR', reg: 'asia', x: 10, y: 4 },
    '410': { iso: '410', n: 'Coreia do Sul', idx: 'KS11', fx: 'USDKRW', reg: 'asia', x: 12, y: 2 },
    '036': { iso: '036', n: 'Austrália', idx: 'AXJO', fx: 'AUDUSD', reg: 'asia', x: 12, y: 6 },
    '710': { iso: '710', n: 'África do Sul', idx: 'JTOPI', fx: 'USDZAR', reg: 'europa', x: 8, y: 6 },
    '792': { iso: '792', n: 'Turquia', idx: 'XU100', fx: 'USDTRY', reg: 'europa', x: 9, y: 3 }
  };

  const MAP_VIEWBOX = {
    mundo: [0, 0, 960, 500],
    america: [40, 20, 420, 460],
    europa: [380, 30, 260, 250],
    asia: [560, 40, 390, 380]
  };

  /* ---------- Estado Global ---------- */
  const state = {
    fn: 'GIP',
    tk: 'IBOV',
    per: '1D',
    chartMode: 'area', // 'area' | 'candle'
    showMA: true,
    monTab: 'WEI', // 'WEI' | 'CMDS' | 'WCRS'
    mapModo: 'juros',
    mapReg: 'mundo',
    mapSel: '076',
    cmdSel: 'COBRE',
    criptoAtivo: 'BTC', newsQ: '', newsTipo: 'all', newsFonte: 'all',
    fxcaVal: 1000,
    fxcaDe: 'USD',
    fxcaPara: 'BRL',
    hsA: 'US10Y',
    hsB: 'US02Y',
    hsOp: '-', // '-' | '/'
    hsPer: '1A',
    bibId: 'fibo',
    bibFilter: '',
    fichaTab: 'resumo',
    cenKey: 'us10y_alta',
    pesqTks: ['PETR4', 'PRIO3', 'VALE3'],
    histIdx: 0,
    extId: 'btc_cap',
    splits: loadSplits(),
    cache: {
      candles: new Map(),
      noticias: null,
      agenda: null,
      juros: null,
      sentimento: null,
      mapaSvg: null,
      macroGlobal: null,
      fredEua: null,
      focusIpca: null,
      commodities: null,
      macroFiscal: null,
      ciclo: null,
      fichasBr: null,
      fundBr: null,
      analisesPlus: null,
      cotacoes: null,
      mundoCmd: null,
      mundoFx: null,
      marcosHist: null,
      macroHist: null,
      cripto: {},
      liveCripto: {},
      liveSources: { cloudflare: true, binance: false, profit: false },
      account: { uid: null, email: null, edgeAt: null, edgeExp: 0 },
      liveProfit: {},
      liveProfitSaved: {},
      prevPx: {},
      tickFlash: {},
      renderSeq: 0,
      snapshot: null
    },
    chartData: null,
    hsData: null
  };

  function loadSplits() {
    try {
      const s = JSON.parse(localStorage.getItem(SPLIT_KEY) || 'null');
      return Object.assign({}, DEFAULT_SPLITS, s && typeof s === 'object' ? s : {});
    } catch {
      return Object.assign({}, DEFAULT_SPLITS);
    }
  }
  function saveSplits() {
    try { localStorage.setItem(SPLIT_KEY, JSON.stringify(state.splits)); } catch {}
  }

  /* ---------- Rede (100% Cloudflare + dados-publicos, zero Supabase) ---------- */
  function setStatus(txt, level) {
    const el = doc.getElementById('bbg-status-pill');
    const dot = doc.getElementById('bbg-net-dot');
    if (el) el.textContent = txt;
    if (dot) {
      dot.className = 'bbg-dot' + (level === 'warn' ? ' warn' : level === 'err' ? ' err' : '');
    }
  }

  async function fetchJson(url, opts = {}, timeoutMs = 12000) {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, Object.assign({ credentials: 'omit', mode: 'cors', signal: ctrl.signal }, opts));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(id);
    }
  }

  async function fetchPublicJson(filename) {
    const urls = ['./dados-publicos/' + filename, RAW_BASE + filename];
    for (const u of urls) {
      try {
        const d = await fetchJson(u, { cache: 'default' }, 9000);
        if (d && typeof d === 'object') return d;
      } catch {}
    }
    return null;
  }

  async function cfTerminal(acao, extra = {}) {
    try {
      const d = await fetchJson(CF_TERM, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ acao }, extra))
      }, 12000);
      if (d && !d.error && !d.erro) return d;
    } catch {}
    return null;
  }

  function resolveIntervalForPer(per) {
    if (per === '5M') return '5m';
    if (per === '15M' || per === '3D') return '15m';
    if (per === '1H') return '60m';
    if (per === '20A') return '1d20a';
    if (per === '10A') return '1d10a';
    if (per === '5A') return '1d5a';
    return '1d';
  }

  async function loadCandles(tk, per, force = false) {
    const sym = resolveSymbol(tk);
    const iv = resolveIntervalForPer(per);
    const key = sym.cf + '|' + iv;
    const ttlMs = (iv === '5m' || iv === '15m' || iv === '60m') ? 30000 : 120000;
    const cached = state.cache.candles.get(key);
    if (!force && cached && Array.isArray(cached.all) && cached.all.length && (Date.now() - (cached.ts || 0)) < ttlMs) {
      return cached;
    }

    // Fallback especial para US10Y / US02Y usando dados-publicos/fred-eua.json quando o worker não retornar
    const parseRawCandles = (raw) => (Array.isArray(raw) ? raw : []).map((c) => {
      if (Array.isArray(c)) return { t: Number(c[0]), o: Number(c[1]), h: Number(c[2]), l: Number(c[3]), c: Number(c[4]), v: Number(c[5] || 0) };
      return { t: Number(c.t || c.time || 0), o: Number(c.o ?? c.open ?? c.c), h: Number(c.h ?? c.high ?? c.c), l: Number(c.l ?? c.low ?? c.c), c: Number(c.c ?? c.close ?? 0), v: Number(c.v ?? c.volume ?? 0) };
    }).filter((x) => x.t > 0 && Number.isFinite(x.c) && x.c > 0).map((x) => {
      const c = x.c;
      const o = (Number.isFinite(x.o) && x.o > 0) ? x.o : c;
      const hRaw = (Number.isFinite(x.h) && x.h > 0) ? x.h : Math.max(o, c);
      const lRaw = (Number.isFinite(x.l) && x.l > 0) ? x.l : Math.min(o, c);
      return { t: x.t, o, h: Math.max(hRaw, o, c), l: Math.min(lRaw, o, c), c, v: Number.isFinite(x.v) && x.v > 0 ? x.v : 0 };
    });
    let rows = [];
    let effectiveIv = iv;
    const tryIntervals = iv === '1d20a' ? ['1d20a', '1w20a', '1d5a'] : iv === '1d10a' ? ['1d10a', '1d5a'] : iv === '1w20a' ? ['1w20a', '1d5a'] : [iv];
    for (const candIv of tryIntervals) {
      try {
        const p = new URLSearchParams({ ativo: sym.cf, intervalo: candIv });
        const res = await fetchJson(CF_V1 + 'candles?' + p.toString(), { cache: 'no-store' }, 12000);
        rows = parseRawCandles(res?.candles);
        if (rows.length) { effectiveIv = candIv; break; }
      } catch {}
    }

    if (!rows.length && (sym.disp === 'US10Y' || sym.disp === 'US02Y' || sym.disp === 'USGG10YR' || sym.disp === 'USGG2YR')) {
      const fred = await ensureFred();
      const sKey = sym.disp.includes('2') ? 'DGS2' : 'DGS10';
      const rawSeries = fred?.series?.[sKey];
      const arr = Array.isArray(rawSeries) ? rawSeries : (rawSeries?.dados || fred?.[sKey] || []);
      if (Array.isArray(arr) && arr.length) {
        rows = arr.map((it) => {
          const dt = Array.isArray(it) ? it[0] : (it.d || it.date);
          const val = Number(Array.isArray(it) ? it[1] : (it.v ?? it.value));
          const ts = Math.floor(Date.parse(dt + 'T16:00:00Z') / 1000);
          return { t: ts, o: val, h: val, l: val, c: val, v: 0 };
        }).filter((x) => x.t > 0 && Number.isFinite(x.c)).sort((a, b) => a.t - b.t);
      }
    }

    // Filtra pelo período selecionado
    const result = { sym, iv: effectiveIv, all: rows, ts: Date.now() };
    if (rows.length) state.cache.candles.set(key, result);
    else if (cached && Array.isArray(cached.all) && cached.all.length) return cached;
    return result;
  }

  function slicePeriod(rows, per) {
    if (!Array.isArray(rows) || !rows.length) return [];
    const lastT = rows[rows.length - 1].t;
    if (per === '5M') {
      const lastDay = brtDateKey(lastT);
      if (lastDay) {
        const sameDay = rows.filter((r) => brtDateKey(r.t) === lastDay);
        if (sameDay.length >= 1) return sameDay;
      }
    }
    const day = 86400;
    const map = {
      '5M': 1.0 * day,
      '15M': 5 * day,
      '3D': 4 * day,
      '1H': 21 * day,
      '1M': 32 * day,
      '6M': 185 * day,
      '1D': 370 * day,
      '1A': 370 * day,
      '5A': 1830 * day,
      '10A': 3660 * day,
      '20A': 7320 * day
    };
    if (per === 'YTD') {
      const yr = new Date(lastT * 1000).getUTCFullYear();
      const start = Math.floor(Date.UTC(yr, 0, 1) / 1000);
      const sl = rows.filter((r) => r.t >= start);
      return sl.length >= 2 ? sl : rows.slice(-60);
    }
    const span = map[per] || 370 * day;
    const sl = rows.filter((r) => r.t >= lastT - span);
    return sl.length >= 2 ? sl : rows.slice(-Math.min(rows.length, 60));
  }

  async function ensureMacroGlobal() {
    if (state.cache.macroGlobal) return state.cache.macroGlobal;
    if (root.DiarioMacroGlobal?.carregar) {
      const d = await root.DiarioMacroGlobal.carregar().catch(() => null);
      if (d) { state.cache.macroGlobal = d; return d; }
    }
    const d = await fetchPublicJson('macro-global.json');
    state.cache.macroGlobal = d;
    return d;
  }

  async function ensureMapaSvg() {
    if (state.cache.mapaSvg) return state.cache.mapaSvg;
    try {
      const cached = JSON.parse(localStorage.getItem(MAP_CACHE_KEY) || 'null');
      if (cached && Array.isArray(cached.paises) && cached.paises.length) {
        state.cache.mapaSvg = cached;
        return cached;
      }
    } catch {}
    const fresh = await cfTerminal('mapa', {});
    if (fresh && Array.isArray(fresh.paises)) {
      state.cache.mapaSvg = fresh;
      try { localStorage.setItem(MAP_CACHE_KEY, JSON.stringify(fresh)); } catch {}
      return fresh;
    }
    return null;
  }

  async function ensureNoticias(force = false) {
    if (state.cache.noticias && !force) return state.cache.noticias;
    try {
      const d = await fetchJson(CF_V1 + 'noticias', {}, 12000);
      if (Array.isArray(d?.itens)) { state.cache.noticias = d.itens; return d.itens; }
    } catch {}
    return state.cache.noticias || [];
  }

  async function ensureAgenda(force = false) {
    if (state.cache.agenda && !force) return state.cache.agenda;
    try {
      const d = await fetchJson(CF_V1 + 'macro?modo=agenda', {}, 12000);
      if (Array.isArray(d?.eventos)) { state.cache.agenda = d.eventos; return d.eventos; }
    } catch {}
    return state.cache.agenda || [];
  }

  async function ensureJuros(force = false) {
    if (state.cache.juros && !force) return state.cache.juros;
    try {
      const d = await fetchJson(CF_V1 + 'juros', {}, 12000);
      if (d && (d.selic || d.curva)) { state.cache.juros = d; return d; }
    } catch {}
    return state.cache.juros || null;
  }

  async function ensureSentimento(force = false) {
    if (state.cache.sentimento && !force) return state.cache.sentimento;
    try {
      const d = await fetchJson(CF_V1 + 'sentimento', {}, 12000);
      if (d && (d.b3 || d.eua || d.cripto)) { state.cache.sentimento = d; return d; }
    } catch {}
    try {
      const local = JSON.parse(localStorage.getItem('diario:pulso:v1') || 'null');
      if (local) return local;
    } catch {}
    return state.cache.sentimento || null;
  }

  async function ensureExtremos(force = false) {
    if (state.cache.extremos && !force) return state.cache.extremos;
    try {
      const d = await fetchJson(CF_V1 + 'extremos', {}, 16000);
      if (d && Array.isArray(d.indices)) { state.cache.extremos = d; return d; }
    } catch {}
    return state.cache.extremos || null;
  }

  async function ensureFluxo(force = false) {
    if (state.cache.fluxo && !force) return state.cache.fluxo;
    try {
      const d = await fetchJson(CF_V1 + 'fluxo', {}, 12000);
      if (d && (Array.isArray(d.linhas) || d.ultimo)) { state.cache.fluxo = d; return d; }
    } catch {}
    return state.cache.fluxo || null;
  }

  async function ensureEwz(force = false) {
    if (state.cache.ewz && !force) return state.cache.ewz;
    try {
      const d = await fetchJson(CF_V1 + 'ewz', {}, 12000);
      if (d && (d.spot != null || d.vol || d.opcoes_tv)) { state.cache.ewz = d; return d; }
    } catch {}
    return state.cache.ewz || null;
  }

  async function ensureFred() {
    if (!state.cache.fredEua) state.cache.fredEua = await fetchPublicJson('fred-eua.json');
    return state.cache.fredEua;
  }
  async function ensureFocus() {
    if (!state.cache.focusIpca) state.cache.focusIpca = await fetchPublicJson('focus-ipca.json');
    return state.cache.focusIpca;
  }
  async function ensureCommodities() {
    if (!state.cache.commodities) state.cache.commodities = await fetchPublicJson('commodities-intel.json');
    return state.cache.commodities;
  }
  async function ensureFiscal() {
    if (!state.cache.macroFiscal) state.cache.macroFiscal = await fetchPublicJson('macro-fiscal.json');
    return state.cache.macroFiscal;
  }
  async function ensureArcabouco() {
    if (!state.cache.arcaboucoFiscal) state.cache.arcaboucoFiscal = await fetchPublicJson('arcabouco-fiscal.json');
    return state.cache.arcaboucoFiscal;
  }
  async function ensureUs10yHist() {
    if (!state.cache.us10yHist) state.cache.us10yHist = await fetchPublicJson('us10y-historia.json');
    return state.cache.us10yHist;
  }
  async function ensureCiclo() {
    if (!state.cache.ciclo) state.cache.ciclo = await fetchPublicJson('ciclo-economico.json');
    return state.cache.ciclo;
  }
  async function ensureFichasBr() {
    if (!state.cache.fichasBr) state.cache.fichasBr = await fetchPublicJson('fichas-extras-br.json');
    return state.cache.fichasBr;
  }
  async function ensureMarcosHist() {
    if (!state.cache.marcosHist) state.cache.marcosHist = await fetchPublicJson('marcos-historicos.json');
    return state.cache.marcosHist;
  }
  async function ensureMacroHist() {
    if (!state.cache.macroHist) state.cache.macroHist = await fetchPublicJson('macro-historica.json');
    return state.cache.macroHist;
  }
  async function ensureValuationCrises() {
    if (!state.cache.valuationCrises) state.cache.valuationCrises = await fetchPublicJson('valuation-crises-b3.json');
    return state.cache.valuationCrises;
  }
  function computeValuationLive(vc) {
    if (!vc || !vc.base_atual) return null;
    const b = vc.base_atual;
    const snap = getUnifiedSnapshot();
    const cotAll = state.cache.cotacoes?.all || [];
    const hitIbov = cotAll.find((x) => /^(IBOV|\^BVSP|BVSP)$/i.test(String(x?.tk || x?.s || x?.simbolo || '')));
    const liveIbov = num(hitIbov?.px ?? hitIbov?.preco ?? hitIbov?.ultimo);
    const ibov = liveIbov && liveIbov > 50000 ? liveIbov : b.ibov;
    const selic = num(snap?.brasil?.selic?.valor) || b.selic;
    const ntnb = b.ntnb_real;
    const factor = ibov / b.ibov;
    const plCheio = b.pl_cheio_1y * factor;
    const plEx = b.pl_ex_comm_mid * factor;
    const ey = 100 / Math.max(0.1, plCheio);
    const erp = ey - ntnb;
    const topo = Math.max(vc.topo_historico?.ibov || 209067, ibov);
    const dd = ((ibov - topo) / topo) * 100;
    return { ibov, selic, ntnb, plCheio, plEx, ey, erp, dd, crises: vc.crises || [], marcos: vc.marcos_evolutivos || [], pontos: vc.serie_historica_pontos || [], corr: vc.correlacoes_historicas || [] };
  }
  async function ensureDadosSaiu(force = false) {
    if (state.cache.dadosSaiu && !force) return state.cache.dadosSaiu;
    try {
      const d = await fetchJson(CF_V1 + 'dados-saiu', {}, 12000);
      if (d && (Array.isArray(d.itens) || Array.isArray(d.dados) || d.surpresa)) { state.cache.dadosSaiu = d; return d; }
    } catch {}
    return state.cache.dadosSaiu || null;
  }
  async function ensureCriptoMesa(ativo = state.criptoAtivo || 'BTC', force = false) {
    if (state.cache.cripto[ativo] && !force) return state.cache.cripto[ativo];
    try {
      const d = await fetchJson(CF_V1 + 'cripto?ativo=' + encodeURIComponent(ativo), {}, 12000);
      if (d && (d.ativo || d.oiAtual || Array.isArray(d.funding))) { state.cache.cripto[ativo] = d; return d; }
    } catch {}
    return state.cache.cripto[ativo] || null;
  }
  async function ensureIndicesB3(force = false) {
    if (state.cache.indicesB3 && !force) return state.cache.indicesB3;
    try {
      const d = await fetchJson(CF_V1 + 'indices-b3', {}, 12000);
      if (d && (d.indices || d.IBOV || d.itens)) { state.cache.indicesB3 = d; return d; }
    } catch {}
    return state.cache.indicesB3 || null;
  }
  async function ensureCvmReleases() {
    if (!state.cache.cvmReleases) state.cache.cvmReleases = await fetchPublicJson('cvm-releases.json');
    return state.cache.cvmReleases;
  }
  async function ensureSecFund() {
    if (!state.cache.secFund) state.cache.secFund = await fetchPublicJson('sec-fundamentos.json');
    return state.cache.secFund;
  }
  async function ensureConsensoBtc() {
    if (!state.cache.consensoBtc) state.cache.consensoBtc = await fetchPublicJson('consenso-btc.json');
    return state.cache.consensoBtc;
  }
  function getUnifiedSnapshot() {
    const api = root.DiarioTerminalSnapshot;
    if (!api || typeof api.normalizarSnapshot !== 'function') return null;
    try {
      const snap = api.normalizarSnapshot({
        cotIdx: state.cache.cotacoes?.idx,
        cotFx: state.cache.cotacoes?.fx,
        cotCmd: state.cache.cotacoes?.cmd,
        cotJur: state.cache.cotacoes?.jur,
        cotCri: state.cache.cotacoes?.cri,
        juros: state.cache.juros,
        macroFiscal: state.cache.macroFiscal,
        focusIpca: state.cache.focusIpca,
        sentimento: state.cache.sentimento,
        fluxo: state.cache.fluxo,
        macroGlobal: state.cache.macroGlobal,
        commodities: state.cache.commodities
      });
      state.cache.snapshot = snap;
      return snap;
    } catch {
      return state.cache.snapshot || null;
    }
  }

  const CRIPTO_LIST = [
    { tk: 'BTC', sym: 'BTCUSDT', nm: 'Bitcoin', dec: 2 },
    { tk: 'ETH', sym: 'ETHUSDT', nm: 'Ethereum', dec: 2 },
    { tk: 'SOL', sym: 'SOLUSDT', nm: 'Solana', dec: 2 },
    { tk: 'XRP', sym: 'XRPUSDT', nm: 'Ripple XRP', dec: 4 },
    { tk: 'BNB', sym: 'BNBUSDT', nm: 'BNB Chain', dec: 2 },
    { tk: 'ADA', sym: 'ADAUSDT', nm: 'Cardano', dec: 4 },
    { tk: 'AVAX', sym: 'AVAXUSDT', nm: 'Avalanche', dec: 2 },
    { tk: 'LINK', sym: 'LINKUSDT', nm: 'Chainlink', dec: 3 },
    { tk: 'DOGE', sym: 'DOGEUSDT', nm: 'Dogecoin', dec: 5 },
    { tk: 'DOT', sym: 'DOTUSDT', nm: 'Polkadot', dec: 3 },
    { tk: 'TON', sym: 'TONUSDT', nm: 'Toncoin', dec: 3 },
    { tk: 'SUI', sym: 'SUIUSDT', nm: 'Sui Network', dec: 4 },
    { tk: 'NEAR', sym: 'NEARUSDT', nm: 'NEAR Protocol', dec: 3 },
    { tk: 'LTC', sym: 'LTCUSDT', nm: 'Litecoin', dec: 2 },
    { tk: 'ARB', sym: 'ARBUSDT', nm: 'Arbitrum', dec: 4 },
    { tk: 'OP', sym: 'OPUSDT', nm: 'Optimism', dec: 4 }
  ];

  let binanceWs = null;
  let liveRenderTimer = 0;
  const PROFIT_EDGE = 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/profit-quotes';

  function applyAccountSync(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.user && typeof msg.user === 'object') {
      state.cache.account.uid = msg.user.uid || state.cache.account.uid;
      state.cache.account.email = msg.user.email || state.cache.account.email;
    }
    if (msg.edgeAt) {
      state.cache.account.edgeAt = msg.edgeAt;
      state.cache.account.edgeExp = Number(msg.edgeExp || 0);
    }
    if (msg.profit && typeof msg.profit === 'object') {
      state.cache.liveProfit = Object.assign({}, state.cache.liveProfit || {}, msg.profit);
    }
    if (msg.profitSaved && typeof msg.profitSaved === 'object') {
      state.cache.liveProfitSaved = Object.assign({}, state.cache.liveProfitSaved || {}, msg.profitSaved);
    }
    const hasFresh = Object.keys(state.cache.liveProfit || {}).some((k) => {
      const q = state.cache.liveProfit[k];
      const ts = Date.parse(q?.em || '');
      return q && num(q.px) > 0 && (!Number.isFinite(ts) || (Date.now() - ts) < 180000);
    });
    if (hasFresh) state.cache.liveSources.profit = true;
    scheduleLiveRefresh();
  }

  function trackTick(key, px) {
    const k = String(key || '').toUpperCase().replace(/^.*:/, '').trim();
    const v = num(px);
    if (!k || v === null) return '';
    const prev = state.cache.prevPx[k];
    if (prev != null && Math.abs(v - prev) > 1e-9) {
      const dir = v > prev ? 'up' : 'dn';
      state.cache.tickFlash[k] = { dir, until: Date.now() + 2400, renderId: 0 };
    }
    state.cache.prevPx[k] = v;
    return state.cache.tickFlash[k]?.dir || '';
  }

  function getTickFlash(key, px) {
    const k = String(key || '').toUpperCase().replace(/^.*:/, '').trim();
    if (!k) return '';
    if (px !== undefined && px !== null) trackTick(k, px);
    const f = state.cache.tickFlash[k];
    if (!f || f.until <= Date.now()) return '';
    const seq = state.cache.renderSeq || 0;
    if (f.renderId === 0 || f.renderId === seq) {
      f.renderId = seq;
      return f.dir;
    }
    return '';
  }

  function tickCellCls(key, px) {
    const d = getTickFlash(key, px);
    return d === 'up' ? 'bbg-tick-up' : d === 'dn' ? 'bbg-tick-dn' : '';
  }

  function tickRowCls(key, px) {
    const d = getTickFlash(key, px);
    return d === 'up' ? 'bbg-row-up' : d === 'dn' ? 'bbg-row-dn' : '';
  }

  async function pollProfitEdge() {
    const acc = state.cache.account;
    if (!acc || !acc.edgeAt) return false;
    if (acc.edgeExp && Date.now() >= acc.edgeExp - 30000) return false;
    try {
      const res = await fetchJson(PROFIT_EDGE, {
        headers: { Authorization: 'Bearer ' + acc.edgeAt },
        cache: 'no-store'
      }, 4000);
      if (res && res.ok === true && Array.isArray(res.cotacoes) && res.cotacoes.length) {
        const age = Date.now() - Date.parse(res.received_at || '');
        if (!Number.isFinite(age) || (age >= -60000 && age <= 45000)) {
          const fresh = {};
          const saved = {};
          for (const o of res.cotacoes) {
            const s = String(o?.ticker || '').toUpperCase();
            const px = num(o?.ult);
            if (!s || !(px > 0)) continue;
            const d1 = num(o?.var);
            const em = o?.updated_at || res.received_at;
            trackTick(s, px);
            const entry = { px, d1, tk: s, em };
            saved[s] = entry;
            const ts = Date.parse(em || '');
            if (!Number.isFinite(ts) || (Date.now() - ts) <= 180000) fresh[s] = entry;
          }
          if (Object.keys(saved).length) state.cache.liveProfitSaved = Object.assign({}, state.cache.liveProfitSaved || {}, saved);
          if (Object.keys(fresh).length) {
            state.cache.liveProfit = Object.assign({}, state.cache.liveProfit || {}, fresh);
            state.cache.liveSources.profit = true;
            return true;
          }
        }
      }
    } catch {}
    return false;
  }

  function scheduleLiveRefresh() {
    if (liveRenderTimer) return;
    liveRenderTimer = setTimeout(() => {
      liveRenderTimer = 0;
      if ((state.fn === 'GIP' || state.fn === 'FICHA') && state.chartData) {
        syncLiveCandle(state.chartData);
      }
      if (state.fn === 'CRIPTO' || state.fn === 'WEI' || state.fn === 'WCRS' || state.fn === 'LAUNCHPAD' || state.fn === 'CMDS' || state.fn === 'WB' || state.fn === 'GIP' || state.fn === 'FICHA') {
        renderWorkspace();
      }
      const srcs = ['Cloudflare (Finnhub/TV)'];
      if (state.cache.liveSources.binance) srcs.unshift('Binance WS');
      if (state.cache.liveSources.profit) srcs.unshift('Profit');
      const accLabel = state.cache.account?.email ? (String(state.cache.account.email).split('@')[0] + ' · ') : (state.cache.account?.uid ? 'Conta · ' : '');
      let horaLive = '';
      try { horaLive = new Date(state.cache.cotacoesUpdatedAt || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }) + ' · '; } catch {}
      setStatus('● Ao Vivo · ' + horaLive + accLabel + srcs.join(' + '), 'ok');
    }, 1000);
  }

  async function fetchBinanceRest() {
    try {
      const syms = encodeURIComponent(JSON.stringify(CRIPTO_LIST.map((c) => c.sym)));
      const arr = await fetchJson('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' + syms, {}, 8000);
      if (Array.isArray(arr)) {
        for (const it of arr) {
          state.cache.liveCripto[it.symbol] = {
            px: num(it.lastPrice),
            d1: num(it.priceChangePercent),
            hi: num(it.highPrice),
            lo: num(it.lowPrice),
            vol: num(it.quoteVolume),
            fonte: 'Binance'
          };
        }
        state.cache.liveSources.binance = true;
      }
    } catch {}
  }

  let binanceRetryCount = 0;
  let binanceReconnectTimer = null;
  let livePollInFlight = false;
  let cotacoesInFlight = null;

  function startBinanceStream() {
    if (typeof WebSocket === 'undefined' || binanceWs) return;
    if (binanceReconnectTimer) { clearTimeout(binanceReconnectTimer); binanceReconnectTimer = null; }
    try {
      const streams = CRIPTO_LIST.map((c) => c.sym.toLowerCase() + '@ticker').join('/');
      binanceWs = new WebSocket('wss://stream.binance.com:9443/stream?streams=' + streams);
      binanceWs.onopen = () => {
        binanceRetryCount = 0;
        state.cache.liveSources.binance = true;
        scheduleLiveRefresh();
      };
      binanceWs.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const d = msg?.data;
          if (!d || !d.s) return;
          trackTick(d.s, d.c);
          trackTick(String(d.s).replace(/USDT$/, ''), d.c);
          state.cache.liveCripto[d.s] = {
            px: num(d.c),
            d1: num(d.P),
            hi: num(d.h),
            lo: num(d.l),
            vol: num(d.q),
            fonte: 'Binance WS'
          };
          state.cache.liveSources.binance = true;
          scheduleLiveRefresh();
        } catch {}
      };
      binanceWs.onerror = () => {
        try { binanceWs?.close(); } catch {}
      };
      binanceWs.onclose = () => {
        binanceWs = null;
        state.cache.liveSources.binance = false;
        if (!binanceReconnectTimer && typeof setTimeout === 'function') {
          const delay = Math.min(30000, 1000 * Math.pow(2, binanceRetryCount++));
          binanceReconnectTimer = setTimeout(() => {
            binanceReconnectTimer = null;
            if (!doc?.hidden) startBinanceStream();
          }, delay);
        }
      };
    } catch {}
  }

  async function pollLiveFeeds() {
    if (typeof doc !== 'undefined' && doc?.hidden) return;
    if (livePollInFlight) return;
    livePollInFlight = true;
    try {
      const [cot, edgeOk, localOk] = await Promise.all([
        ensureCotacoes(true),
        pollProfitEdge(),
        fetch('http://127.0.0.1:8766/health', { signal: AbortSignal.timeout(800) }).then((r) => r.ok).catch(() => false)
      ]);
      if (cot) state.cache.liveSources.cloudflare = true;
      const hasProfitCache = Object.keys(state.cache.liveProfit || {}).length > 0;
      state.cache.liveSources.profit = !!(edgeOk || localOk || hasProfitCache);
      scheduleLiveRefresh();
    } catch {}
    finally { livePollInFlight = false; }
  }
  function lookupFicha(data, tk) {
    if (!data || !tk) return null;
    const key = String(tk).toUpperCase().replace(/\.SA$/, '');
    if (Array.isArray(data)) {
      return data.find((x) => x && String(x.ticker || x.tk || '').toUpperCase() === key) || null;
    }
    if (Array.isArray(data.rows)) {
      const hit = data.rows.find((x) => x && String(x.ticker || x.tk || '').toUpperCase() === key);
      if (hit) return hit;
    }
    if (data.tickers && data.empresas && data.tickers[key]) {
      const cnpj = String(data.tickers[key]);
      if (data.empresas[cnpj]) return data.empresas[cnpj];
    }
    if (data.itens && typeof data.itens === 'object') {
      return Array.isArray(data.itens)
        ? (data.itens.find((x) => x && String(x.ticker || x.tk || '').toUpperCase() === key) || null)
        : (data.itens[key] || null);
    }
    return data[key] || null;
  }
  async function ensureFundBr() {
    if (!state.cache.fundBr) state.cache.fundBr = await fetchPublicJson('fundamentos-complemento-br.json');
    return state.cache.fundBr;
  }
  async function ensureFiis() {
    if (!state.cache.fiisBr) state.cache.fiisBr = await fetchPublicJson('fiis.json');
    return state.cache.fiisBr;
  }

  async function ensureCotacoes(force = false) {
    if (state.cache.cotacoes && !force) return state.cache.cotacoes;
    if (cotacoesInFlight) return cotacoesInFlight;
    cotacoesInFlight = (async () => {
      try {
        const abas = ['idx', 'cmd', 'fx', 'jur', 'cri'];
        const res = await Promise.allSettled(
          abas.map((aba) => fetchJson(CF_V1 + 'macro?modo=cotacoes&aba=' + aba, { cache: 'no-store' }, 12000))
        );
        const out = { idx: [], cmd: [], fx: [], jur: [], cri: [], all: [] };
        let okCount = 0;
        res.forEach((r, i) => {
          if (r.status === 'fulfilled' && Array.isArray(r.value?.itens)) {
            for (const it of r.value.itens) {
              const p = num(it?.px ?? it?.preco ?? it?.ultimo ?? it?.v);
              if (p !== null) {
                if (it?.c) trackTick(it.c, p);
                if (it?.s) trackTick(it.s, p);
              }
            }
            out[abas[i]] = r.value.itens;
            out.all.push(...r.value.itens);
            okCount++;
          } else if (state.cache.cotacoes?.[abas[i]]?.length) {
            out[abas[i]] = state.cache.cotacoes[abas[i]];
            out.all.push(...state.cache.cotacoes[abas[i]]);
          }
        });
        if (okCount > 0 || !state.cache.cotacoes) {
          state.cache.cotacoes = out;
          if (okCount > 0) state.cache.cotacoesUpdatedAt = Date.now();
        }
        return state.cache.cotacoes;
      } finally {
        cotacoesInFlight = null;
      }
    })();
    return cotacoesInFlight;
  }

  /* ---------- Splitters Arrastáveis ---------- */
  let activeSplitterCleanup = null;
  function attachSplitter(gutterEl, paneA, paneB, splitKey, axis, minPct = 18, maxPct = 82) {
    if (!gutterEl || !paneA || !paneB) return;
    const apply = (pct) => {
      const p = Math.max(minPct, Math.min(maxPct, pct));
      state.splits[splitKey] = p;
      paneA.style.flex = `0 0 ${p}%`;
      paneB.style.flex = `1 1 ${100 - p}%`;
    };
    apply(state.splits[splitKey] ?? DEFAULT_SPLITS[splitKey] ?? 50);
    if (gutterEl.dataset?.bbgSplitterBound === '1') return;
    if (gutterEl.dataset) gutterEl.dataset.bbgSplitterBound = '1';

    gutterEl.addEventListener('dblclick', () => {
      apply(DEFAULT_SPLITS[splitKey] ?? 50);
      saveSplits();
      scheduleRedraw();
    });

    gutterEl.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (activeSplitterCleanup) activeSplitterCleanup();
      const parent = gutterEl.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      gutterEl.classList.add('dragging');
      doc.body.classList.add(axis === 'h' ? 'bbg-resizing-h' : 'bbg-resizing-v');
      gutterEl.setPointerCapture?.(ev.pointerId);

      const onMove = (e) => {
        const pct = axis === 'h'
          ? ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
          : ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        apply(pct);
        scheduleRedraw();
      };
      const cleanup = () => {
        gutterEl.classList.remove('dragging');
        doc.body.classList.remove('bbg-resizing-h', 'bbg-resizing-v');
        root.removeEventListener('pointermove', onMove);
        root.removeEventListener('pointerup', onUp);
        root.removeEventListener('pointercancel', onUp);
        if (activeSplitterCleanup === cleanup) activeSplitterCleanup = null;
      };
      const onUp = () => {
        cleanup();
        saveSplits();
        scheduleRedraw();
      };
      activeSplitterCleanup = cleanup;
      root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerup', onUp);
      root.addEventListener('pointercancel', onUp);
    });
  }

  let redrawRaf = 0;
  function scheduleRedraw() {
    if (redrawRaf) return;
    redrawRaf = requestAnimationFrame(() => {
      redrawRaf = 0;
      if (state.fn === 'GIP' || state.fn === 'FICHA') paintGipCanvas();
      if (state.fn === 'HS') paintHsCanvases();
      if (state.fn === 'COPOM') paintCopomCanvas();
      if (state.fn === 'PULSO') paintExtremosCanvas();
    });
  }
  root.addEventListener('resize', scheduleRedraw);

  /* ---------- Canvas GIP Bloomberg ---------- */
  let gipHoverIdx = -1;
  const gipView = { key: '', start: 0, end: null, yScale: 1 };
  function syncGipViewKey() {
    if (!state.chartData || !state.chartData.rows.length) return;
    const k = (state.chartData.sym?.cf || '') + '|' + state.per + '|' + state.chartData.rows.length;
    if (gipView.key !== k) {
      gipView.key = k;
      gipView.start = 0;
      gipView.end = state.chartData.rows.length;
      gipView.yScale = 1;
    }
  }
  function getGipVisibleRows() {
    const all = state.chartData?.rows || [];
    if (!all.length) return [];
    syncGipViewKey();
    const s = Math.max(0, Math.min(all.length - 1, Math.floor(gipView.start || 0)));
    const e = Math.max(s + 1, Math.min(all.length, Math.ceil(gipView.end ?? all.length)));
    return all.slice(s, e);
  }
  function getLivePriceForSym(sym) {
    if (!sym) return null;
    const disp = String(sym.disp || '').toUpperCase().trim();
    const cf = String(sym.cf || disp).toUpperCase().trim();
    const baseCrypto = disp.replace(/USDT?$/i, '');
    const pf = state.cache.liveProfit || {};
    const pfSaved = state.cache.liveProfitSaved || {};
    const cr = state.cache.liveCripto || {};
    const liveIdx = buildQuoteIndex(extractMarketRows());
    const candidates = [
      pf[disp], pf[cf], pf[disp.replace(/\.SA$/, '')],
      cr[disp], cr[disp + 'USDT'], cr[baseCrypto + 'USDT'],
      liveIdx.get(disp), liveIdx.get(cf), liveIdx.get(disp.replace(/\//g, '')),
      pfSaved[disp], pfSaved[cf]
    ];
    for (const hit of candidates) {
      const p = num(hit?.px ?? hit?.preco ?? hit?.ult ?? hit?.c);
      if (p != null && p > 0) return p;
    }
    try {
      const it = root.DiarioItickVivo?.state?.itens || [];
      const ach = it.find((x) => {
        const k = String(x?.simbolo || x?.id || '').toUpperCase().replace(/\.SA$/, '');
        return k === disp || k === cf;
      });
      const p = num(ach?.preco);
      if (p != null && p > 0) return p;
    } catch {}
    return null;
  }

  function syncLiveCandle(cd) {
    if (!cd || !Array.isArray(cd.rows) || !cd.rows.length) return null;
    const livePx = getLivePriceForSym(cd.sym);
    if (livePx == null || !(livePx > 0)) return cd.rows[cd.rows.length - 1]?.c ?? null;
    const last = cd.rows[cd.rows.length - 1];
    if (last && last.c > 0 && Math.abs(livePx - last.c) / last.c < 0.25) {
      last.c = livePx;
      if (livePx > last.h) last.h = livePx;
      if (livePx < last.l || !(last.l > 0)) last.l = livePx;
      cd.livePx = livePx;
      return livePx;
    }
    return last?.c ?? livePx;
  }

  function paintGipCanvas() {
    if (state.chartData) syncLiveCandle(state.chartData);
    const canvas = doc.getElementById('gip-canvas');
    if (!canvas || !state.chartData || !state.chartData.rows.length) return;
    const wrap = canvas.parentElement;
    const W = Math.max(240, wrap.clientWidth);
    const H = Math.max(180, wrap.clientHeight);
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rows = getGipVisibleRows();
    if (!rows.length) return;
    const dec = state.chartData.sym.dec ?? 2;
    const isNarrow = W <= 480;
    const padL = isNarrow ? 8 : 14, padR = isNarrow ? 54 : 66, padT = 18, padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const volH = Math.round(plotH * 0.16);

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, W, H);

    let minP = Infinity, maxP = -Infinity, maxV = 0;
    for (const r of rows) {
      const loBar = r.l > 0 ? r.l : r.c;
      const hiBar = r.h > 0 ? r.h : r.c;
      if (loBar < minP) minP = loBar;
      if (hiBar > maxP) maxP = hiBar;
      if (r.v > maxV) maxV = r.v;
    }
    const rawMinPositive = minP > 0;
    const prevClose = state.chartData.prevClose || rows[0].o || rows[0].c;
    if (prevClose > 0 && gipView.start === 0 && (gipView.end ?? state.chartData.rows.length) >= state.chartData.rows.length) {
      minP = Math.min(minP, prevClose);
      maxP = Math.max(maxP, prevClose);
    }
    const rng = Math.max(1e-6, maxP - minP);
    const midP = (maxP + minP) / 2;
    const halfSpan = (rng * 0.56) / Math.max(0.35, Math.min(3.0, gipView.yScale || 1));
    minP = rawMinPositive ? Math.max(1e-6, midP - halfSpan) : (midP - halfSpan);
    maxP = midP + halfSpan;

    const edgePad = Math.max(8, Math.min(22, Math.round(plotW * 0.025)));
    const innerW = Math.max(20, plotW - edgePad * 2);
    const xAt = (i) => padL + edgePad + (rows.length > 1 ? (i / (rows.length - 1)) * innerW : innerW / 2);
    const yAt = (p) => padT + (1 - (p - minP) / (maxP - minP)) * (plotH - volH * 0.5);

    // Grade tracejada
    ctx.strokeStyle = '#141a24';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    const ySteps = 6;
    ctx.font = '10.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = '#8b9ab0';
    ctx.textAlign = 'left';
    for (let k = 0; k <= ySteps; k++) {
      const p = minP + (k / ySteps) * (maxP - minP);
      const y = yAt(p);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(fmtN(p, dec), W - padR + 6, y + 3);
    }
    const isIntraday = state.chartData.iv === '5m' || state.chartData.iv === '15m' || state.chartData.iv === '60m';
    const isSingleDay = state.per === '5M' && state.chartData.iv === '5m';
    const minLblGap = isSingleDay ? 56 : (isIntraday ? 84 : 74);
    const maxXSteps = Math.max(2, Math.min(7, Math.floor(plotW / minLblGap)));
    const xSteps = Math.min(maxXSteps, rows.length - 1);
    ctx.textAlign = 'center';
    let lastLblX = -999;
    for (let k = 0; k <= xSteps; k++) {
      const idx = Math.round((k / Math.max(1, xSteps)) * (rows.length - 1));
      const x = xAt(idx);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke();
      if (x - lastLblX >= minLblGap - 6 && x >= padL + 18 && x <= W - padR - 18) {
        const isLong20 = state.per === '20A' || state.per === '10A' || state.chartData.iv === '1d20a' || state.chartData.iv === '1d10a' || state.chartData.iv === '1w20a';
        const lbl = isSingleDay ? fmtTime(rows[idx].t) : (isLong20 ? (parseTs(rows[idx].t)?.toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }) || fmtDt(rows[idx].t, false)) : fmtDt(rows[idx].t, isIntraday));
        ctx.fillText(lbl, x, H - 8);
        lastLblX = x;
      }
    }
    ctx.setLineDash([]);

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();
    // Volume discreto na base
    if (maxV > 0) {
      const bw = Math.max(1, Math.min(6, plotW / rows.length * 0.65));
      for (let i = 0; i < rows.length; i++) {
        const vh = (rows[i].v / maxV) * volH;
        ctx.fillStyle = rows[i].c >= rows[i].o ? 'rgba(0,230,118,0.22)' : 'rgba(255,59,48,0.22)';
        ctx.fillRect(xAt(i) - bw / 2, H - padB - vh, bw, vh);
      }
    }

    // Linha pontilhada do Fechamento Anterior (assinatura Bloomberg)
    const yPrev = yAt(prevClose);
    ctx.strokeStyle = '#ffb000';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(padL, yPrev); ctx.lineTo(W - padR, yPrev); ctx.stroke();
    ctx.setLineDash([]);

    // Série principal: Área Bloomberg ou Candles
    if (state.chartMode === 'candle') {
      const cw = Math.max(1, Math.min(9, (plotW / rows.length) * 0.7));
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const x = xAt(i);
        const up = r.c >= r.o;
        const col = up ? '#00e676' : '#ff3b30';
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, yAt(r.h));
        ctx.lineTo(x, yAt(r.l));
        ctx.stroke();
        const top = yAt(Math.max(r.o, r.c));
        const bot = yAt(Math.min(r.o, r.c));
        ctx.fillRect(x - cw / 2, top, cw, Math.max(1.5, bot - top));
      }
    } else {
      const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
      grad.addColorStop(0, 'rgba(30, 96, 200, 0.62)');
      grad.addColorStop(0.75, 'rgba(22, 68, 150, 0.28)');
      grad.addColorStop(1, 'rgba(10, 26, 64, 0.04)');
      ctx.beginPath();
      ctx.moveTo(xAt(0), H - padB);
      for (let i = 0; i < rows.length; i++) ctx.lineTo(xAt(i), yAt(rows[i].c));
      ctx.lineTo(xAt(rows.length - 1), H - padB);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < rows.length; i++) {
        if (i === 0) ctx.moveTo(xAt(i), yAt(rows[i].c));
        else ctx.lineTo(xAt(i), yAt(rows[i].c));
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Médias móveis opcionais (MM20 âmbar, MM200 ciano)
    if (state.showMA && rows.length >= 20) {
      const drawMA = (period, color) => {
        if (rows.length < period) return;
        ctx.beginPath();
        let sum = 0, started = false;
        for (let i = 0; i < rows.length; i++) {
          sum += rows[i].c;
          if (i >= period) sum -= rows[i - period].c;
          if (i >= period - 1) {
            const x = xAt(i), y = yAt(sum / period);
            if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
          }
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      };
      drawMA(20, 'rgba(255,176,0,0.85)');
      drawMA(50, 'rgba(0,212,255,0.75)');
    }

    ctx.restore();
    // Rótulo do último preço no eixo Y direito
    const last = rows[rows.length - 1];
    const yLast = yAt(last.c);
    const isUp = last.c >= prevClose;
    ctx.fillStyle = isUp ? '#00e676' : '#ff3b30';
    ctx.fillRect(W - padR + 1, yLast - 9, padR - 3, 18);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(fmtN(last.c, dec), W - padR + 5, yLast + 4);

    // Crosshair interativo
    if (gipHoverIdx >= 0 && gipHoverIdx < rows.length) {
      const r = rows[gipHoverIdx];
      const cx = xAt(gipHoverIdx);
      const cy = yAt(r.c);
      ctx.strokeStyle = 'rgba(255,176,0,0.65)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, H - padB); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, cy); ctx.lineTo(W - padR, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffb000';
      ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function bindGipMouse() {
    const canvas = doc.getElementById('gip-canvas');
    const tip = doc.getElementById('gip-tooltip');
    if (!canvas) return;
    let dragMode = null, dragX = 0, dragY = 0, dragStart = 0, dragEnd = 0, dragYScale = 1;

    canvas.addEventListener('mousedown', (e) => {
      if (!state.chartData || !state.chartData.rows.length) return;
      syncGipViewKey();
      const rect = canvas.getBoundingClientRect();
      const padR = rect.width <= 480 ? 52 : 64;
      dragX = e.clientX;
      dragY = e.clientY;
      dragStart = gipView.start;
      dragEnd = gipView.end ?? state.chartData.rows.length;
      dragYScale = gipView.yScale || 1;
      dragMode = (e.clientX - rect.left >= rect.width - padR) ? 'yscale' : 'pan';
      canvas.style.cursor = dragMode === 'yscale' ? 'ns-resize' : 'grabbing';
    });

    const stopDrag = () => {
      if (dragMode) { dragMode = null; canvas.style.cursor = 'crosshair'; }
    };
    window.addEventListener('mouseup', stopDrag);

    canvas.addEventListener('mousemove', (e) => {
      const all = state.chartData?.rows || [];
      if (!all.length) return;
      syncGipViewKey();
      const rect = canvas.getBoundingClientRect();
      const isNarrow = rect.width <= 480;
      const padL = isNarrow ? 4 : 10, padR = isNarrow ? 52 : 64;
      const plotW = Math.max(1, rect.width - padL - padR);

      if (dragMode === 'pan') {
        const span = dragEnd - dragStart;
        const deltaBars = Math.round(((dragX - e.clientX) / plotW) * span);
        const ns = Math.max(0, Math.min(all.length - span, dragStart + deltaBars));
        gipView.start = ns;
        gipView.end = ns + span;
        paintGipCanvas();
        return;
      }
      if (dragMode === 'yscale') {
        const dy = dragY - e.clientY;
        gipView.yScale = Math.max(0.35, Math.min(3.0, dragYScale * Math.exp(dy / 160)));
        paintGipCanvas();
        return;
      }

      const vis = getGipVisibleRows();
      if (!vis.length) return;
      const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / plotW));
      const idx = Math.round(rel * (vis.length - 1));
      gipHoverIdx = idx;
      paintGipCanvas();
      if (tip) {
        const r = vis[idx];
        const dec = state.chartData.sym.dec ?? 2;
        tip.classList.add('on');
        tip.innerHTML = `<div class="amb">${E(fmtDt(r.t, state.chartData.iv === '5m'))}</div>` +
          `<div>Ab <b>${fmtN(r.o, dec)}</b> · Mx <b>${fmtN(r.h, dec)}</b></div>` +
          `<div>Mn <b>${fmtN(r.l, dec)}</b> · Fec <b>${fmtN(r.c, dec)}</b></div>`;
      }
    });

    canvas.addEventListener('wheel', (e) => {
      const all = state.chartData?.rows || [];
      if (all.length < 12) return;
      e.preventDefault();
      syncGipViewKey();
      const rect = canvas.getBoundingClientRect();
      const isNarrow = rect.width <= 480;
      const padL = isNarrow ? 4 : 10, padR = isNarrow ? 52 : 64;
      const plotW = Math.max(1, rect.width - padL - padR);
      if (e.shiftKey || (e.clientX - rect.left >= rect.width - padR)) {
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        gipView.yScale = Math.max(0.35, Math.min(3.0, (gipView.yScale || 1) * factor));
        paintGipCanvas();
        return;
      }
      const curSpan = (gipView.end ?? all.length) - gipView.start;
      const factor = e.deltaY > 0 ? 1.18 : 0.84;
      const newSpan = Math.max(12, Math.min(all.length, Math.round(curSpan * factor)));
      const anchor = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / plotW));
      const center = gipView.start + anchor * curSpan;
      let ns = Math.round(center - anchor * newSpan);
      ns = Math.max(0, Math.min(all.length - newSpan, ns));
      gipView.start = ns;
      gipView.end = ns + newSpan;
      gipHoverIdx = -1;
      paintGipCanvas();
    }, { passive: false });

    canvas.addEventListener('dblclick', () => {
      if (!state.chartData?.rows?.length) return;
      gipView.start = 0;
      gipView.end = state.chartData.rows.length;
      gipView.yScale = 1;
      gipHoverIdx = -1;
      paintGipCanvas();
    });

    canvas.addEventListener('mouseleave', () => {
      gipHoverIdx = -1;
      paintGipCanvas();
      if (tip) tip.classList.remove('on');
    });

    // Touch (celular/tablet): pinça = zoom horizontal, 1 dedo = pan/crosshair, 1 dedo no eixo Y = escala vertical, toque duplo = reset
    let tMode = null, tStartX = 0, tStartY = 0, tStartBar = 0, tEndBar = 0, tYScale = 1, tPinchDist = 0, lastTapAt = 0;
    const pinchDist = (ts) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
    canvas.addEventListener('touchstart', (e) => {
      const all = state.chartData?.rows || [];
      if (!all.length) return;
      syncGipViewKey();
      const rect = canvas.getBoundingClientRect();
      const isNarrow = rect.width <= 480;
      const padR = isNarrow ? 52 : 64;
      if (e.touches.length === 2) {
        e.preventDefault();
        tMode = 'pinch';
        tPinchDist = Math.max(10, pinchDist(e.touches));
        tStartBar = gipView.start;
        tEndBar = gipView.end ?? all.length;
        return;
      }
      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapAt < 300) {
          e.preventDefault();
          gipView.start = 0; gipView.end = all.length; gipView.yScale = 1; gipHoverIdx = -1;
          paintGipCanvas();
          if (tip) tip.classList.remove('on');
          lastTapAt = 0;
          tMode = null;
          return;
        }
        lastTapAt = now;
        const tc = e.touches[0];
        tStartX = tc.clientX;
        tStartY = tc.clientY;
        tStartBar = gipView.start;
        tEndBar = gipView.end ?? all.length;
        tYScale = gipView.yScale || 1;
        tMode = (tc.clientX - rect.left >= rect.width - padR) ? 'yscale' : 'pan';
      }
    }, { passive: false });

    canvas.addEventListener('touchmove', (e) => {
      const all = state.chartData?.rows || [];
      if (!all.length || !tMode) return;
      e.preventDefault();
      syncGipViewKey();
      const rect = canvas.getBoundingClientRect();
      const isNarrow = rect.width <= 480;
      const padL = isNarrow ? 4 : 10, padR = isNarrow ? 52 : 64;
      const plotW = Math.max(1, rect.width - padL - padR);

      if (tMode === 'pinch' && e.touches.length === 2 && all.length >= 12) {
        const d = Math.max(10, pinchDist(e.touches));
        const curSpan = tEndBar - tStartBar;
        const newSpan = Math.max(12, Math.min(all.length, Math.round(curSpan * (tPinchDist / d))));
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const anchor = Math.max(0, Math.min(1, (midX - rect.left - padL) / plotW));
        const center = tStartBar + anchor * curSpan;
        let ns = Math.round(center - anchor * newSpan);
        ns = Math.max(0, Math.min(all.length - newSpan, ns));
        gipView.start = ns;
        gipView.end = ns + newSpan;
        gipHoverIdx = -1;
        paintGipCanvas();
        return;
      }

      if (e.touches.length !== 1) return;
      const tc = e.touches[0];
      if (tMode === 'yscale') {
        const dy = tStartY - tc.clientY;
        gipView.yScale = Math.max(0.35, Math.min(3.0, tYScale * Math.exp(dy / 140)));
        paintGipCanvas();
        return;
      }
      if (tMode === 'pan') {
        const span = tEndBar - tStartBar;
        if (span < all.length) {
          const deltaBars = Math.round(((tStartX - tc.clientX) / plotW) * span);
          const ns = Math.max(0, Math.min(all.length - span, tStartBar + deltaBars));
          gipView.start = ns;
          gipView.end = ns + span;
          paintGipCanvas();
        } else {
          const vis = getGipVisibleRows();
          if (!vis.length) return;
          const rel = Math.max(0, Math.min(1, (tc.clientX - rect.left - padL) / plotW));
          const idx = Math.round(rel * (vis.length - 1));
          gipHoverIdx = idx;
          paintGipCanvas();
          if (tip) {
            const r = vis[idx];
            const dec = state.chartData.sym.dec ?? 2;
            tip.classList.add('on');
            tip.innerHTML = `<div class="amb">${E(fmtDt(r.t, state.chartData.iv === '5m'))}</div>` +
              `<div>Ab <b>${fmtN(r.o, dec)}</b> · Mx <b>${fmtN(r.h, dec)}</b></div>` +
              `<div>Mn <b>${fmtN(r.l, dec)}</b> · Fec <b>${fmtN(r.c, dec)}</b></div>`;
          }
        }
      }
    }, { passive: false });

    const endTouch = () => { tMode = null; };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
  }

  /* ---------- Canvas HS (Análise de Spread) ---------- */
  function calcSpreadStats(arr) {
    if (!arr.length) return null;
    const vals = arr.map((x) => x.sp);
    const sorted = [...vals].sort((a, b) => a - b);
    const n = vals.length;
    const last = vals[n - 1];
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const med = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    const variance = n > 1 ? vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
    const std = Math.sqrt(variance);
    const z = (n >= 5 && std > 0) ? (last - mean) / std : null;
    const below = sorted.filter((v) => v <= last).length;
    const pct = (below / n) * 100;
    let hi = arr[0], lo = arr[0];
    for (const x of arr) {
      if (x.sp > hi.sp) hi = x;
      if (x.sp < lo.sp) lo = x;
    }
    return { last, mean, diff: last - mean, med, std, z, n, pct, hi, lo };
  }

  function paintHsCanvases() {
    if (!state.hsData || !state.hsData.aligned.length) return;
    const arr = state.hsData.aligned;
    const stats = state.hsData.stats;

    // 1) Dual-line superior com preenchimento verde/vermelho
    const cTop = doc.getElementById('hs-top-canvas');
    if (cTop) {
      const W = Math.max(200, cTop.parentElement.clientWidth);
      const H = Math.max(120, cTop.parentElement.clientHeight);
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      cTop.width = Math.round(W * dpr); cTop.height = Math.round(H * dpr);
      const ctx = cTop.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#020408'; ctx.fillRect(0, 0, W, H);

      const padL = 10, padR = 58, padT = 18, padB = 18;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      let minV = Infinity, maxV = -Infinity;
      for (const x of arr) {
        minV = Math.min(minV, x.a, x.b);
        maxV = Math.max(maxV, x.a, x.b);
      }
      const rng = Math.max(1e-6, maxV - minV);
      minV -= rng * 0.08; maxV += rng * 0.08;
      const xAt = (i) => padL + (i / Math.max(1, arr.length - 1)) * plotW;
      const yAt = (v) => padT + (1 - (v - minV) / (maxV - minV)) * plotH;

      // Grade
      ctx.strokeStyle = '#141a24'; ctx.setLineDash([2, 3]);
      ctx.font = '10px "JetBrains Mono", monospace'; ctx.fillStyle = '#8b9ab0';
      for (let k = 0; k <= 4; k++) {
        const v = minV + (k / 4) * (maxV - minV), y = yAt(v);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
        ctx.fillText(fmtN(v, 2), W - padR + 5, y + 3);
      }
      ctx.setLineDash([]);

      // Preenchimento verde (A >= B) / vermelho (A < B)
      for (let i = 0; i < arr.length - 1; i++) {
        const x1 = xAt(i), x2 = xAt(i + 1);
        ctx.fillStyle = arr[i].a >= arr[i].b ? 'rgba(0,230,118,0.28)' : 'rgba(255,59,48,0.28)';
        ctx.beginPath();
        ctx.moveTo(x1, yAt(arr[i].a));
        ctx.lineTo(x2, yAt(arr[i + 1].a));
        ctx.lineTo(x2, yAt(arr[i + 1].b));
        ctx.lineTo(x1, yAt(arr[i].b));
        ctx.closePath();
        ctx.fill();
      }
      // Linha A (branca) e Linha B (laranja)
      const drawLine = (key, col) => {
        ctx.beginPath();
        arr.forEach((x, i) => i ? ctx.lineTo(xAt(i), yAt(x[key])) : ctx.moveTo(xAt(i), yAt(x[key])));
        ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
      };
      drawLine('a', '#ffffff');
      drawLine('b', '#ff9900');

      ctx.fillStyle = '#ffffff'; ctx.fillText(state.hsA + ' ' + fmtN(arr[arr.length - 1].a, 3), padL + 6, 13);
      ctx.fillStyle = '#ff9900'; ctx.fillText(state.hsB + ' ' + fmtN(arr[arr.length - 1].b, 3), padL + 135, 13);
    }

    // 2) Gráfico inferior do Spread
    const cBot = doc.getElementById('hs-bot-canvas');
    if (cBot) {
      const W = Math.max(200, cBot.parentElement.clientWidth);
      const H = Math.max(110, cBot.parentElement.clientHeight);
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      cBot.width = Math.round(W * dpr); cBot.height = Math.round(H * dpr);
      const ctx = cBot.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#020408'; ctx.fillRect(0, 0, W, H);

      const padL = 10, padR = 58, padT = 16, padB = 22;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      let minS = stats.lo.sp, maxS = stats.hi.sp;
      const rng = Math.max(1e-6, maxS - minS);
      minS -= rng * 0.1; maxS += rng * 0.1;
      const xAt = (i) => padL + (i / Math.max(1, arr.length - 1)) * plotW;
      const yAt = (v) => padT + (1 - (v - minS) / (maxS - minS)) * plotH;
      const yZero = Math.max(padT, Math.min(H - padB, yAt(0)));

      // Área verde acima de 0 / vermelha abaixo de 0
      for (let i = 0; i < arr.length - 1; i++) {
        const x1 = xAt(i), x2 = xAt(i + 1);
        ctx.fillStyle = arr[i].sp >= 0 ? 'rgba(0,230,118,0.45)' : 'rgba(255,59,48,0.45)';
        ctx.beginPath();
        ctx.moveTo(x1, yZero);
        ctx.lineTo(x1, yAt(arr[i].sp));
        ctx.lineTo(x2, yAt(arr[i + 1].sp));
        ctx.lineTo(x2, yZero);
        ctx.closePath();
        ctx.fill();
      }
      // Linha média âmbar
      const yMean = yAt(stats.mean);
      ctx.strokeStyle = '#ffb000'; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(padL, yMean); ctx.lineTo(W - padR, yMean); ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '10px "JetBrains Mono", monospace'; ctx.fillStyle = '#ffb000';
      ctx.fillText(`SPREAD (${state.hsA} ${state.hsOp} ${state.hsB}): ${fmtN(stats.last, 3)}`, padL + 6, 12);
      ctx.fillStyle = '#8b9ab0';
      ctx.fillText(fmtN(maxS, 2), W - padR + 5, padT + 6);
      ctx.fillText(fmtN(stats.last, 2), W - padR + 5, yAt(stats.last) + 3);
      ctx.fillText(fmtN(minS, 2), W - padR + 5, H - padB);
    }

    // 3) Histograma Horizontal + Curva Normal
    const cHist = doc.getElementById('hs-hist-canvas');
    if (cHist) {
      const W = Math.max(160, cHist.parentElement.clientWidth - 8);
      const H = Math.max(120, cHist.parentElement.clientHeight - 8);
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      cHist.width = Math.round(W * dpr); cHist.height = Math.round(H * dpr);
      const ctx = cHist.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#05070b'; ctx.fillRect(0, 0, W, H);

      const bins = 18;
      const minS = stats.lo.sp, maxS = stats.hi.sp;
      const step = Math.max(1e-6, (maxS - minS) / bins);
      const counts = new Array(bins).fill(0);
      for (const x of arr) {
        const bi = Math.max(0, Math.min(bins - 1, Math.floor((x.sp - minS) / step)));
        counts[bi]++;
      }
      const maxC = Math.max(1, ...counts);
      const padL = 8, padR = 10, padT = 12, padB = 12;
      const bw = W - padL - padR, bh = (H - padT - padB) / bins;

      for (let i = 0; i < bins; i++) {
        const val = minS + (i + 0.5) * step;
        const y = H - padB - (i + 1) * bh;
        const len = (counts[i] / maxC) * bw;
        ctx.fillStyle = val >= 0 ? 'rgba(0,230,118,0.62)' : 'rgba(255,59,48,0.62)';
        ctx.fillRect(padL, y + 1, len, Math.max(2, bh - 2));
      }
      // Curva normal sobreposta
      ctx.beginPath();
      for (let py = padT; py <= H - padB; py += 2) {
        const v = maxS - ((py - padT) / (H - padT - padB)) * (maxS - minS);
        const g = stats.std > 0 ? Math.exp(-0.5 * ((v - stats.mean) / stats.std) ** 2) : 0;
        const px = padL + g * bw * 0.92;
        if (py === padT) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 1.6; ctx.stroke();

      // Marca do último valor
      const yLast = H - padB - ((stats.last - minS) / Math.max(1e-6, maxS - minS)) * (H - padT - padB);
      ctx.strokeStyle = '#ffffff'; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(padL, yLast); ctx.lineTo(W - padR, yLast); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /* ---------- Canvas COPOM / WIRP ---------- */
  function paintCopomCanvas() {
    const canvas = doc.getElementById('copom-canvas');
    const juros = state.cache.juros;
    const curva = Array.isArray(juros?.curva) ? juros.curva : [];
    if (!canvas || !curva.length) return;
    const W = Math.max(260, canvas.parentElement.clientWidth);
    const H = Math.max(180, canvas.parentElement.clientHeight);
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#020408'; ctx.fillRect(0, 0, W, H);

    const padL = 44, padR = 24, padT = 22, padB = 30;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const vals = curva.map((c) => Number(c.taxa ?? c.v ?? c.valor ?? 0)).filter(Number.isFinite);
    if (!vals.length) return;
    const minY = Math.min(...vals) - 0.5;
    const maxY = Math.max(...vals) + 0.5;
    const yAt = (v) => padT + (1 - (v - minY) / Math.max(0.1, maxY - minY)) * plotH;

    // Grade
    ctx.strokeStyle = '#161d29'; ctx.font = '10.5px "JetBrains Mono", monospace'; ctx.fillStyle = '#8b9ab0';
    for (let k = 0; k <= 4; k++) {
      const v = minY + (k / 4) * (maxY - minY), y = yAt(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(fmtN(v, 2) + '%', 4, y + 3);
    }

    // Barras laranja estilo WIRP + Linha azul
    const slot = plotW / curva.length;
    const bw = Math.max(10, Math.min(40, slot * 0.62));
    const lblStep = Math.max(1, Math.ceil(46 / Math.max(1, slot)));
    curva.forEach((c, i) => {
      const v = Number(c.taxa ?? c.v ?? c.valor ?? 0);
      const x = padL + i * slot + slot / 2;
      const y = yAt(v);
      ctx.fillStyle = 'rgba(255, 160, 0, 0.82)';
      ctx.fillRect(x - bw / 2, y, bw, H - padB - y);
      const showLbl = (i % lblStep === 0) || (i === curva.length - 1 && (curva.length - 1) % lblStep >= Math.ceil(lblStep / 2));
      if (showLbl) {
        ctx.fillStyle = '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.fillText(String(c.rotulo || c.nome || c.cod || c.venc || i + 1).slice(0, 7), x, H - 10);
        ctx.fillStyle = '#fff';
        ctx.fillText(fmtN(v, 2), x, Math.max(padT - 6, y - 5));
      }
    });

    ctx.beginPath();
    curva.forEach((c, i) => {
      const v = Number(c.taxa ?? c.v ?? c.valor ?? 0);
      const x = padL + i * slot + slot / 2;
      const y = yAt(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2.2; ctx.stroke();
  }

  function paintExtremosCanvas() {
    const canvas = doc.getElementById('extremos-canvas');
    const ext = state.cache.extremos;
    const list = Array.isArray(ext?.indices) ? ext.indices : [];
    const sel = list.find((x) => x.id === state.extId) || list[0];
    const serie = Array.isArray(sel?.serie) ? sel.serie : [];
    if (!canvas || serie.length < 2) return;
    const W = Math.max(260, canvas.parentElement.clientWidth);
    const H = Math.max(170, canvas.parentElement.clientHeight);
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#020408'; ctx.fillRect(0, 0, W, H);

    const padL = 12, padR = 46, padT = 22, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const vals = serie.map((p) => Number(p.v)).filter(Number.isFinite);
    if (!vals.length) return;
    const minY = Math.max(0, Math.min(...vals) * 0.85);
    const maxY = Math.max(...vals) * 1.12;
    const xAt = (i) => padL + (i / Math.max(1, serie.length - 1)) * plotW;
    const yAt = (v) => padT + (1 - (v - minY) / Math.max(1, maxY - minY)) * plotH;

    // Grade horizontal + eixo Y à direita
    ctx.strokeStyle = '#161d29'; ctx.lineWidth = 1;
    ctx.font = '10px "JetBrains Mono", monospace'; ctx.fillStyle = '#8b9ab0'; ctx.textAlign = 'left';
    for (let k = 0; k <= 4; k++) {
      const v = minY + (k / 4) * (maxY - minY), y = yAt(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(fmtN(v, 0), W - padR + 6, y + 3);
    }

    // Eixo X (anos)
    const maxXLbl = Math.max(3, Math.floor(plotW / 54));
    const step = Math.max(1, Math.floor((serie.length - 1) / maxXLbl));
    ctx.textAlign = 'center';
    for (let i = 0; i < serie.length; i += step) {
      const x = xAt(i);
      const yr = String(serie[i].d || '').slice(0, 4);
      if (yr) ctx.fillText(yr, x, H - 7);
    }

    // Área + linha ciano/cor do termômetro
    const lineCol = sel.cor || '#22d3ee';
    const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
    grad.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
    grad.addColorStop(1, 'rgba(34, 211, 238, 0.01)');
    ctx.beginPath();
    serie.forEach((p, i) => { const x = xAt(i), y = yAt(Number(p.v)); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.lineTo(xAt(serie.length - 1), H - padB);
    ctx.lineTo(xAt(0), H - padB);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    ctx.beginPath();
    serie.forEach((p, i) => { const x = xAt(i), y = yAt(Number(p.v)); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.strokeStyle = lineCol; ctx.lineWidth = 1.8; ctx.stroke();

    // Marcos de crises históricas
    const crises = Array.isArray(sel.crises) ? sel.crises : [];
    crises.forEach((cr) => {
      const idx = serie.findIndex((p) => String(p.d || '').slice(0, 7) === String(cr.d || '').slice(0, 7));
      if (idx < 0) return;
      const x = xAt(idx), y = yAt(Number(cr.v ?? serie[idx].v));
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.font = '9.5px "JetBrains Mono", monospace';
      ctx.textAlign = x > W * 0.72 ? 'right' : (x < W * 0.22 ? 'left' : 'center');
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(String(cr.label || '').slice(0, 16), x, Math.max(11, y - 6));
    });

    // Pill do valor atual
    const lastV = Number(sel.valor ?? serie[serie.length - 1].v);
    const yL = yAt(lastV);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(245,158,11,0.55)';
    ctx.beginPath(); ctx.moveTo(padL, yL); ctx.lineTo(W - padR, yL); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = sel.status?.cor || '#f59e0b';
    ctx.fillRect(W - padR + 2, yL - 8, padR - 4, 16);
    ctx.fillStyle = '#000'; ctx.font = 'bold 10px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
    ctx.fillText(fmtN(lastV, 1), W - padR + 5, yL + 3);
  }

  /* ---------- Renderizadores de Componentes ---------- */
  function renderMapHtml(fullMode) {
    const MG = root.DiarioMacroGlobal;
    const mgd = state.cache.macroGlobal;
    const svgData = state.cache.mapaSvg;
    const modos = [
      ['juros', 'Juros básicos'], ['jreal', 'Juro real'], ['infl', 'Inflação'],
      ['des', 'Desemprego'], ['pib', 'PIB'], ['ciclo', 'Ciclo de juros']
    ];
    const regs = [['mundo', 'Mundo'], ['america', 'Américas'], ['europa', 'Europa'], ['asia', 'Ásia']];

    const bar = `<div class="wmap-bar">${modos.map(([k, lbl]) =>
      `<button type="button" class="pbtn${state.mapModo === k ? ' on' : ''}" data-map-modo="${k}">${lbl}</button>`
    ).join('')}<span style="width:6px"></span>${regs.map(([k, lbl]) =>
      `<button type="button" class="pbtn${state.mapReg === k ? ' on' : ''}" data-map-reg="${k}">${lbl}</button>`
    ).join('')}</div>`;

    const colorOf = (iso) => {
      if (MG && mgd && MG.MODOS && MG.MODOS[state.mapModo]) {
        const res = MG.cor(mgd, iso, state.mapModo);
        if (res && res.c) return res;
      }
      const p = mgd?.paises?.[iso];
      if (!p) return { c: '#1a202c', txt: '' };
      const v = state.mapModo === 'juros' ? p.juros?.v : state.mapModo === 'infl' ? p.infl?.v : state.mapModo === 'pib' ? p.pib?.v : p.juroReal?.v;
      if (v == null) return { c: '#1a202c', txt: '' };
      return { c: v >= 0 ? 'rgba(0,200,110,0.65)' : 'rgba(235,65,55,0.75)', txt: fmtN(v, 2) + '%' };
    };

    let visual = '';
    if (svgData && Array.isArray(svgData.paises) && svgData.paises.length) {
      const vb = (MAP_VIEWBOX[state.mapReg] || [0, 0, svgData.w || 960, svgData.h || 500]).join(' ');
      visual = `<div class="wmap-svg-wrap${fullMode ? ' wmap-full' : ''}"><svg class="wmap-svg" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${svgData.paises.map((p) => {
        const meta = MAP_COUNTRIES[p.id];
        const col = meta ? colorOf(p.id) : { c: '#161b24', txt: '' };
        const sel = state.mapSel === p.id ? ' sel' : '';
        return `<path d="${p.d}" fill="${col.c}" class="${meta ? 'clickable' : ''}${sel}"${meta ? ` data-map-sel="${p.id}"` : ''}><title>${E(meta ? meta.n : p.n)} ${E(col.txt || '')}</title></path>`;
      }).join('')}</svg></div>`;
    } else {
      const list = Object.values(MAP_COUNTRIES).filter((c) => state.mapReg === 'mundo' || c.reg === state.mapReg);
      visual = `<div class="wmap-tiles">${list.map((c) => {
        const col = colorOf(c.iso);
        const p = mgd?.paises?.[c.iso];
        const val = p?.juros?.v != null ? fmtN(p.juros.v, 2) + '%' : '—';
        return `<button type="button" class="wmap-tile${state.mapSel === c.iso ? ' sel' : ''}" style="background:${col.c}" data-map-sel="${c.iso}">${E(c.n.slice(0, 3).toUpperCase())}<em>${E(col.curto || val)}</em></button>`;
      }).join('')}</div>`;
    }

    const sel = MAP_COUNTRIES[state.mapSel] || MAP_COUNTRIES['076'];
    const mp = mgd?.paises?.[sel.iso];
    const linhas = (MG && mgd && MG.linhasPais) ? MG.linhasPais(mgd, sel.iso) : [];
    const raioX = linhas.length
      ? `<table class="bbg-tbl"><thead><tr><th>Indicador</th><th class="num">Atual</th><th class="num">Ant.</th><th>Per.</th></tr></thead><tbody>${linhas.map((l) =>
          `<tr><td>${E(l[0])} <small class="flat">${E(l[4] || '')}</small></td><td class="num amb">${E(l[1])}</td><td class="num flat">${E(l[2])}</td><td class="flat">${E(l[3])}</td></tr>`
        ).join('')}</tbody></table>`
      : (mp
          ? `<div class="wmap-kpis"><span>Juros: <b class="amb">${fmtN(mp.juros?.v, 2)}%</b></span><span>Inflação: <b>${fmtN(mp.infl?.v, 2)}%</b></span><span>Juro Real: <b>${fmtN(mp.juroReal?.v, 2)}%</b></span><span>PIB: <b>${fmtN(mp.pib?.v, 2)}%</b></span><span>Dívida/PIB: <b>${fmtN(mp.divida?.v, 1)}%</b></span></div>`
          : '<div class="empty-msg">Carregando Raio-X macro (BIS / FMI / Eurostat)…</div>');

    const countryCard = `<div class="wmap-country">
      <div class="wmap-country-hd">
        <b>${E(sel.n)}</b>
        <div class="pane-tools">
          <button type="button" class="pbtn" data-open-tk="${E(sel.idx)}">Gráfico ${E(sel.idx)}</button>
          ${fullMode ? '' : '<button type="button" class="pbtn" data-fn="MAPA">Expandir Mapa</button>'}
        </div>
      </div>
      ${raioX}
    </div>`;

    return bar + visual + countryCard;
  }

  function extractMarketRows(aba) {
    const raw = state.cache.cotacoes;
    if (!raw) return [];
    if (aba && Array.isArray(raw[aba])) return raw[aba];
    if (Array.isArray(raw.all)) return raw.all;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.itens)) return raw.itens;
    return [];
  }

  function buildQuoteIndex(itens) {
    const bySym = new Map();
    for (const it of itens || []) {
      if (!it) continue;
      const keys = [
        it.c,
        it.s,
        it.simbolo,
        it.tk,
        String(it.s || '').replace(/^.*:/, ''),
        String(it.c || '').replace(/\//g, '')
      ];
      for (const rawK of keys) {
        const k = String(rawK || '').trim().toUpperCase();
        if (k && !bySym.has(k)) bySym.set(k, it);
      }
    }
    const pf = state.cache.liveProfit || {};
    const pfKeys = Object.keys(pf);
    for (const k of pfKeys) {
      const q = pf[k];
      const px = num(q?.px);
      if (px === null || px <= 0) continue;
      const base = bySym.get(k) || {};
      const merged = Object.assign({}, base, {
        c: base.c || k,
        tk: k,
        px,
        preco: px,
        d1: q.d1 !== null && q.d1 !== undefined ? num(q.d1) : base.d1,
        fonte: 'Profit'
      });
      bySym.set(k, merged);
      if (k === '@WIN') bySym.set('WINFUT', merged);
      if (k === '@WDO') bySym.set('WDOFUT', merged);
      if (k === 'WINFUT' && !bySym.has('WIN')) bySym.set('WIN', merged);
      if (k === 'WDOFUT' && !bySym.has('WDO')) bySym.set('WDO', merged);
    }
    return bySym;
  }

  function fredFallbackQuote(tk) {
    const u = String(tk || '').trim().toUpperCase();
    const is10 = u === 'US10Y' || u === 'US10A' || u === 'TVC:US10Y' || u === 'USGG10YR';
    const is2 = u === 'US02Y' || u === 'US2A' || u === 'TVC:US02Y' || u === 'USGG2YR';
    if (!is10 && !is2) return null;
    const sKey = is2 ? 'DGS2' : 'DGS10';
    const rawSeries = state.cache.fredEua?.series?.[sKey];
    const arr = Array.isArray(rawSeries) ? rawSeries : (rawSeries?.dados || state.cache.fredEua?.[sKey] || []);
    if (Array.isArray(arr) && arr.length) {
      const last = arr[arr.length - 1];
      const prev = arr.length >= 2 ? arr[arr.length - 2] : null;
      const px = num(Array.isArray(last) ? last[1] : (last?.v ?? last?.value));
      const pv = prev ? num(Array.isArray(prev) ? prev[1] : (prev?.v ?? prev?.value)) : null;
      if (px !== null) {
        const chg = (pv !== null && pv !== 0) ? ((px / pv) - 1) * 100 : null;
        return { px, d1: chg, dp: 2, fonte: 'FRED ' + sKey };
      }
    }
    if (is10) {
      const u10 = num(state.cache.us10yHist?.atual?.us10y ?? state.cache.commodities?.painel_macro?.us10y);
      if (u10 !== null) return { px: u10, d1: null, dp: 2, fonte: 'FRED DGS10' };
    }
    return null;
  }

  function renderWeiTable(compact) {
    const defaults = [
      { grp: 'Américas', tk: 'IBOV', nm: 'Ibovespa B3', keys: ['IBOV', 'BMFBOVESPA:IBOV'] },
      { grp: 'Américas', tk: 'SPX', nm: 'S&P 500', keys: ['SPX', 'SP:SPX'] },
      { grp: 'Américas', tk: 'NDX', nm: 'Nasdaq 100', keys: ['NDX', 'NASDAQ:NDX'] },
      { grp: 'Américas', tk: 'DJI', nm: 'Dow Jones', keys: ['DJI', 'DJ:DJI'] },
      { grp: 'Américas', tk: 'VIX', nm: 'VIX Volatilidade', keys: ['VIX', 'TVC:VIX'] },
      { grp: 'Europa & Ásia', tk: 'DAX', nm: 'DAX 40 Alemanha', keys: ['DAX', 'XETR:DAX'] },
      { grp: 'Europa & Ásia', tk: 'UKX', nm: 'FTSE 100 Londres', keys: ['UKX', 'TVC:UKX'] },
      { grp: 'Europa & Ásia', tk: 'N225', nm: 'Nikkei 225 Japão', keys: ['N225', 'TVC:NI225'] },
      { grp: 'Global & Macro', tk: 'DXY', nm: 'Dollar Index DXY', keys: ['DXY', 'TVC:DXY'] },
      { grp: 'Global & Macro', tk: 'US10Y', nm: 'US Treasury 10Y', keys: ['US10A', 'TVC:US10Y', 'US10Y'] },
      { grp: 'Global & Macro', tk: 'USDBRL', nm: 'Dólar / Real', keys: ['USDBRL', 'USD/BRL', 'FX_IDC:USDBRL'] },
      { grp: 'Global & Macro', tk: 'BTC', nm: 'Bitcoin / USD', keys: ['BTC', 'BTCUSD', 'BITSTAMP:BTCUSD'] }
    ];
    const bySym = buildQuoteIndex(extractMarketRows());
    let lastGrp = '';
    const rows = defaults.map((d) => {
      let hit = null;
      for (const k of d.keys) { if (bySym.has(k)) { hit = bySym.get(k); break; } }
      if (!hit) hit = fredFallbackQuote(d.tk);
      const px = hit ? num(hit.px ?? hit.preco ?? hit.ultimo ?? hit.v) : null;
      const chg = hit ? num(hit.d1 ?? hit.var ?? hit.variacao ?? hit.chgPct) : null;
      const dec = hit && Number.isFinite(hit.dp) ? hit.dp : resolveSymbol(d.tk).dec;
      let grpHtml = '';
      if (!compact && d.grp !== lastGrp) {
        lastGrp = d.grp;
        grpHtml = `<tr class="grp-row"><td colspan="4">${E(d.grp)}</td></tr>`;
      }
      const fRow = tickRowCls(d.tk, px);
      const fCell = tickCellCls(d.tk, px);
      return grpHtml + `<tr class="clickable ${fRow}" data-open-tk="${E(d.tk)}"><td class="tk">${E(d.tk)}</td><td class="nm">${E(d.nm)}</td><td class="num ${fCell}">${px !== null ? fmtN(px, dec) : '—'}</td><td class="num ${clsChg(chg)} ${fCell}">${fmtPct(chg)}</td></tr>`;
    }).join('');
    return `<table class="bbg-tbl"><thead><tr><th>Ticker</th><th>Índice / Ativo</th><th class="num">Último</th><th class="num">Var%</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function renderCmdsTable() {
    const liveCmd = extractMarketRows('cmd');
    const cData = state.cache.commodities;
    const intelList = Array.isArray(cData?.itens) ? cData.itens : (Array.isArray(cData?.commodities) ? cData.commodities : []);
    const liveIdx = buildQuoteIndex(liveCmd);

    let src = [];
    if (liveCmd.length) {
      src = liveCmd.map((it) => ({
        tk: it.c || String(it.s || '').replace(/^.*:/, '') || 'WTI',
        s: it.s || '',
        nome: it.n || it.c || 'Commodity',
        px: num(it.px),
        d1: num(it.d1),
        dp: Number.isFinite(it.dp) ? it.dp : 2
      }));
    } else if (intelList.length) {
      src = intelList.map((it) => {
        const rawSym = String(it.simbolo || it.tk || it.ticker || '').toUpperCase();
        const hit = liveIdx.get(rawSym) || liveIdx.get(rawSym.replace(/^.*:/, '')) || null;
        return {
          tk: it.c || rawSym.replace(/^.*:/, '') || 'WTI',
          s: rawSym,
          nome: it.nome || it.titulo || rawSym,
          px: num(hit?.px ?? it.preco ?? it.px ?? it.ultimo),
          d1: num(hit?.d1 ?? it.d1 ?? it.var1d ?? it.variacao),
          dp: 2
        };
      });
    } else {
      src = [
        { tk: 'WTI', nome: 'Petróleo WTI NYMEX', px: null, d1: null, dp: 2 },
        { tk: 'BRENT', nome: 'Petróleo Brent ICE', px: null, d1: null, dp: 2 },
        { tk: 'OURO', nome: 'Ouro COMEX', px: null, d1: null, dp: 2 },
        { tk: 'PRATA', nome: 'Prata COMEX', px: null, d1: null, dp: 2 },
        { tk: 'COBRE', nome: 'Cobre COMEX', px: null, d1: null, dp: 3 }
      ];
    }

    const rows = src.map((it) => {
      const fRow = tickRowCls(it.tk, it.px);
      const fCell = tickCellCls(it.tk, it.px);
      return `<tr class="clickable ${fRow}" data-open-tk="${E(it.tk)}"><td class="tk">${E(it.tk)}</td><td class="nm">${E(it.nome)}</td><td class="num ${fCell}">${it.px !== null ? fmtN(it.px, it.dp) : '—'}</td><td class="num ${clsChg(it.d1)} ${fCell}">${fmtPct(it.d1)}</td></tr>`;
    }).join('');
    return `<table class="bbg-tbl"><thead><tr><th>Ticker</th><th>Commodity</th><th class="num">Preço</th><th class="num">Var%</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function getFxCatalog() {
    const liveFx = extractMarketRows('fx');
    const bySym = buildQuoteIndex(liveFx);
    const allLive = buildQuoteIndex(extractMarketRows());
    const defaults = [
      { grp: 'Brasil & LatAm', tk: 'USDBRL', nm: 'Dólar / Real (BRL)', iso: '076', keys: ['USDBRL', 'USD/BRL', 'FX_IDC:USDBRL'], dec: 4 },
      { grp: 'Brasil & LatAm', tk: 'EURBRL', nm: 'Euro / Real (BRL)', iso: 'XM', keys: ['EURBRL', 'EUR/BRL', 'FX_IDC:EURBRL'], dec: 4 },
      { grp: 'Brasil & LatAm', tk: 'USDMXN', nm: 'Dólar / Peso MXN', iso: '484', keys: ['USDMXN', 'USD/MXN', 'FX_IDC:USDMXN'], dec: 4 },
      { grp: 'Brasil & LatAm', tk: 'USDCLP', nm: 'Dólar / Peso CLP', iso: '152', keys: ['USDCLP', 'USD/CLP', 'FX_IDC:USDCLP'], dec: 2 },
      { grp: 'G10 Principais', tk: 'DXY', nm: 'Dollar Index (DXY)', iso: '840', keys: ['DXY', 'TVC:DXY'], dec: 2 },
      { grp: 'G10 Principais', tk: 'EURUSD', nm: 'Euro / Dólar', iso: 'XM', keys: ['EURUSD', 'EUR/USD', 'FX:EURUSD'], dec: 4 },
      { grp: 'G10 Principais', tk: 'GBPUSD', nm: 'Libra / Dólar', iso: '826', keys: ['GBPUSD', 'GBP/USD', 'FX:GBPUSD'], dec: 4 },
      { grp: 'G10 Principais', tk: 'USDJPY', nm: 'Dólar / Iene (JPY)', iso: '392', keys: ['USDJPY', 'USD/JPY', 'FX:USDJPY'], dec: 2 },
      { grp: 'G10 Principais', tk: 'USDCHF', nm: 'Dólar / Franco Suíço', iso: '756', keys: ['USDCHF', 'USD/CHF', 'FX:USDCHF'], dec: 4 },
      { grp: 'G10 Principais', tk: 'USDCAD', nm: 'Dólar / Dólar Canadense', iso: '124', keys: ['USDCAD', 'USD/CAD', 'FX:USDCAD'], dec: 4 },
      { grp: 'G10 Principais', tk: 'AUDUSD', nm: 'Dólar Australiano / USD', iso: '036', keys: ['AUDUSD', 'AUD/USD', 'FX:AUDUSD'], dec: 4 },
      { grp: 'G10 Principais', tk: 'NZDUSD', nm: 'Dólar Neozelandês / USD', iso: '', keys: ['NZDUSD', 'NZD/USD', 'FX:NZDUSD'], dec: 4 },
      { grp: 'Ásia & Emergentes', tk: 'USDCNY', nm: 'Dólar / Yuan Chinês', iso: '156', keys: ['USDCNY', 'USDCNH', 'USD/CNY', 'FX_IDC:USDCNY'], dec: 4 },
      { grp: 'Ásia & Emergentes', tk: 'USDZAR', nm: 'Dólar / Rand Sul-Africano', iso: '710', keys: ['USDZAR', 'USD/ZAR', 'FX_IDC:USDZAR'], dec: 4 }
    ];
    const seen = new Set(defaults.map((d) => d.tk));
    const extras = [];
    for (const it of liveFx) {
      const tk = String(it.c || it.simbolo || it.s || '').replace(/^.*:/, '').replace(/\//g, '').toUpperCase();
      if (!tk || seen.has(tk)) continue;
      seen.add(tk);
      extras.push({ grp: 'Outros Pares', tk, nm: it.n || tk, iso: '', keys: [tk, it.s, it.c].filter(Boolean), dec: Number.isFinite(it.dp) ? Math.min(it.dp, 4) : 4 });
    }
    const mgd = state.cache.macroGlobal?.paises || {};
    const fedRate = num(mgd['840']?.juros?.v);
    return defaults.concat(extras).map((p) => {
      let hit = null;
      for (const k of p.keys) { if (bySym.has(k)) { hit = bySym.get(k); break; } if (allLive.has(k)) { hit = allLive.get(k); break; } }
      const px = hit ? num(hit.px) : null;
      const chg = hit ? num(hit.d1) : null;
      const dec = hit && Number.isFinite(hit.dp) ? Math.min(hit.dp, 4) : p.dec;
      const jLocal = p.iso && mgd[p.iso]?.juros?.v != null ? num(mgd[p.iso].juros.v) : null;
      const carry = (jLocal !== null && fedRate !== null && p.iso !== '840') ? (jLocal - fedRate) : null;
      return { ...p, px, chg, dec, jLocal, carry };
    });
  }

  function renderWcrsTable(showCarry = false) {
    const items = getFxCatalog();
    let lastGrp = '';
    const rows = items.map((p) => {
      let grpHtml = '';
      if (showCarry && p.grp !== lastGrp) {
        lastGrp = p.grp;
        grpHtml = `<tr class="grp-row"><td colspan="7">${E(p.grp)}</td></tr>`;
      }
      let fill = '';
      if (p.chg !== null && p.chg !== 0) {
        const w = Math.min(48, Math.max(4, Math.abs(p.chg) * 20));
        const left = p.chg > 0 ? 50 : (50 - w);
        const col = p.chg > 0 ? 'var(--green)' : 'var(--red)';
        fill = `<span class="wcrs-bar-fill" style="left:${left}%;width:${w}%;background:${col}"></span>`;
      }
      const bar = `<span class="wcrs-bar-wrap"><span class="wcrs-bar-mid"></span>${fill}</span>`;
      const extraCols = showCarry
        ? `<td class="num">${p.jLocal !== null ? fmtN(p.jLocal, 2) + '%' : '—'}</td><td class="num ${clsChg(p.carry)}">${p.carry !== null ? (p.carry > 0 ? '+' : '') + fmtN(p.carry, 2) + ' pp' : '—'}</td>`
        : '';
      const fRow = tickRowCls(p.tk, p.px);
      const fCell = tickCellCls(p.tk, p.px);
      return grpHtml + `<tr class="clickable ${fRow}" data-open-tk="${E(p.tk)}"><td class="tk">${E(p.tk)}</td><td class="nm">${E(p.nm)}</td><td class="num ${fCell}">${p.px !== null ? fmtN(p.px, p.dec) : '—'}</td><td class="num ${clsChg(p.chg)} ${fCell}">${fmtPct(p.chg)}</td>${extraCols}<td>${bar}</td></tr>`;
    }).join('');
    const head = showCarry
      ? '<tr><th>Par</th><th>Moeda</th><th class="num">Preço</th><th class="num">Var%</th><th class="num">Juro</th><th class="num">Carry vs Fed</th><th>Força</th></tr>'
      : '<tr><th>Par</th><th>Moeda</th><th class="num">Preço</th><th class="num">Var%</th><th>Força</th></tr>';
    return `<table class="bbg-tbl"><thead>${head}</thead><tbody>${rows}</tbody></table>`;
  }

  function renderWbTable(extended = false) {
    const mgd = state.cache.macroGlobal;
    const paises = mgd?.paises ? Object.values(mgd.paises) : [];
    if (!paises.length) return '<div class="empty-msg">Carregando taxas soberanas globais (BIS / FMI)…</div>';
    const fedRate = num(mgd?.paises?.['840']?.juros?.v);
    const sorted = paises.filter((p) => p.juros?.v != null).sort((a, b) => (b.juros.v - a.juros.v));
    const rows = sorted.slice(0, extended ? 24 : 18).map((p) => {
      const fase = p.ciclo?.movimento_atual || p.ciclo?.fase || '—';
      const tend = p.ciclo?.tendencia_6m ? ' · ' + p.ciclo.tendencia_6m : '';
      const fCls = fase === 'cortando' ? 'up' : fase === 'subindo' ? 'dn' : 'flat';
      const spreadUs = (fedRate !== null && p.juros?.v != null && p.iso2 !== 'US') ? (p.juros.v - fedRate) : null;
      const exAnte = p.juroRealExAnte?.disponivel && p.juroRealExAnte?.v != null ? fmtN(p.juroRealExAnte.v, 2) + '%' : '—';
      const extra = extended
        ? `<td class="num">${exAnte}</td><td class="num ${clsChg(spreadUs)}">${spreadUs !== null ? (spreadUs > 0 ? '+' : '') + fmtN(spreadUs, 2) + ' pp' : '—'}</td>`
        : '';
      return `<tr class="clickable" data-map-jump="${E(p.iso3 || p.n)}"><td class="tk">${E(p.n)}</td><td class="num amb">${fmtN(p.juros?.v, 2)}%</td><td class="num">${p.infl?.v != null ? fmtN(p.infl.v, 2) + '%' : '—'}</td><td class="num ${clsChg(p.juroReal?.v)}">${p.juroReal?.v != null ? fmtN(p.juroReal.v, 2) + '%' : '—'}</td>${extra}<td class="${fCls}">${E(fase + (extended ? tend : ''))}</td></tr>`;
    }).join('');
    const head = extended
      ? '<tr><th>País</th><th class="num">Juro Bás.</th><th class="num">Inflação</th><th class="num">Ex-Post</th><th class="num">Ex-Ante</th><th class="num">Spread EUA</th><th>Ciclo (Atual · 6m)</th></tr>'
      : '<tr><th>País</th><th class="num">Juro Bás.</th><th class="num">Inflação</th><th class="num">Juro Real</th><th>Ciclo</th></tr>';
    return `<table class="bbg-tbl"><thead>${head}</thead><tbody>${rows}</tbody></table>`;
  }

  const NEWS_ALIASES = {
    VALE: ['VALE', 'MINERIO DE FERRO'],
    PETR: ['PETROBRAS', 'PETR4', 'PETR3'],
    ITUB: ['ITAU', 'ITAÚ'],
    BBDC: ['BRADESCO'],
    BBAS: ['BANCO DO BRASIL'],
    ABEV: ['AMBEV'],
    WEGE: ['WEG'],
    SUZB: ['SUZANO'],
    ELET: ['ELETROBRAS', 'AXIA'],
    EMBR: ['EMBRAER'],
    PRIO: ['PRIO', 'PETRORIO'],
    RENT: ['LOCALIZA'],
    B3SA: ['B3'],
    MGLU: ['MAGALU', 'MAGAZINE LUIZA'],
    IBOV: ['IBOVESPA', 'IBOV', 'B3'],
    AAPL: ['APPLE'],
    NVDA: ['NVIDIA'],
    MSFT: ['MICROSOFT'],
    TSLA: ['TESLA'],
    AMZN: ['AMAZON'],
    META: ['META'],
    GOOG: ['GOOGLE', 'ALPHABET'],
    BTC: ['BITCOIN', 'BTC']
  };

  function stripAccents(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  }

  function buildNewsTerms(filterTk, empresaNome) {
    const tk = stripAccents(filterTk).replace(/\.SA$/, '');
    const terms = new Set();
    if (tk) terms.add(tk);
    const root4 = tk.replace(/[0-9]+$/, '');
    if (root4.length >= 4) terms.add(root4);
    if (NEWS_ALIASES[tk]) NEWS_ALIASES[tk].forEach((a) => terms.add(stripAccents(a)));
    if (NEWS_ALIASES[root4]) NEWS_ALIASES[root4].forEach((a) => terms.add(stripAccents(a)));
    if (empresaNome) {
      const cleanEmp = stripAccents(empresaNome)
        .replace(/\b(S\.?A\.?|SA|LTDA|ON|PN|PFD|HOLDING|PARTICIPACOES|BRASIL|COMPANHIA|CIA|CORP|INC|PLC)\b/g, ' ')
        .replace(/[^A-Z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const firstWord = cleanEmp.split(' ')[0];
      if (firstWord && firstWord.length >= 4) terms.add(firstWord);
      if (cleanEmp.length >= 4 && cleanEmp.length <= 24) terms.add(cleanEmp);
    }
    return [...terms].filter((t) => t.length >= 3);
  }

  const NEWS_LOGOS = [
    [/valor/i, 'VE', '#15803d', '#ffffff', 'serif'],
    [/brazil journal/i, 'BJ', '#18181b', '#f59e0b', 'serif'],
    [/infomoney/i, 'IM', '#ea580c', '#ffffff', 'sans'],
    [/money times/i, 'MT', '#1d4ed8', '#ffffff', 'sans'],
    [/investing/i, 'IN', '#d97706', '#ffffff', 'sans'],
    [/estad[aã]o/i, 'E', '#1e40af', '#ffffff', 'serif'],
    [/folha/i, 'F', '#1e293b', '#f8fafc', 'serif'],
    [/\bg1\b/i, 'g1', '#dc2626', '#ffffff', 'sans'],
    [/exame/i, 'EX', '#b91c1c', '#ffffff', 'sans'],
    [/seu dinheiro/i, 'SD', '#047857', '#ffffff', 'sans'],
    [/neofeed/i, 'NF', '#6d28d9', '#ffffff', 'sans'],
    [/bloomberg/i, 'BB', '#09090b', '#fbbf24', 'sans'],
    [/reuters/i, 'RT', '#ea580c', '#ffffff', 'ring'],
    [/cnbc/i, 'CN', '#0369a1', '#ffffff', 'arc'],
    [/wsj/i, 'WSJ', '#27272a', '#f4f4f5', 'serif'],
    [/financial times|\bft\b/i, 'FT', '#9d174d', '#fce7f3', 'serif'],
    [/cvm/i, 'CVM', '#0f766e', '#fef08a', 'shield'],
    [/\bb3\b/i, '[B]³', '#0284c7', '#ffffff', 'b3'],
    [/coindesk|cointelegraph|decrypt|block|bitcoin/i, '₿', '#b45309', '#fef3c7', 'sans'],
    [/x\s*·|@|squawk/i, '𝕏', '#09090b', '#f8fafc', 'sans']
  ];
  function newsLogoBadge(srcName) {
    const s = String(srcName || 'Wire');
    const hit = NEWS_LOGOS.find(([re]) => re.test(s));
    const sigla = hit ? hit[1] : (s.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'NW');
    const bg = hit ? hit[2] : '#334155';
    const fg = hit ? hit[3] : '#f8fafc';
    const kind = hit ? hit[4] : 'sans';
    let inner = '';
    if (kind === 'shield') {
      inner = `<path d="M9 2 L15 5 V9.5 C15 13 12.2 15.3 9 16 C5.8 15.3 3 13 3 9.5 V5 Z" fill="#10b981" stroke="#fef08a" stroke-width="1"/><path d="M6 9 L9 6.5 L12 9 L9 12.5 Z" fill="#fef08a"/>`;
    } else if (kind === 'b3') {
      inner = `<text x="9" y="12.5" text-anchor="middle" fill="${fg}" font-family="system-ui,sans-serif" font-size="8.2" font-weight="800">[B]³</text>`;
    } else if (kind === 'ring') {
      inner = `<circle cx="9" cy="9" r="6.2" fill="none" stroke="${fg}" stroke-width="1.5" stroke-dasharray="1.6 1.5"/><text x="9" y="11.5" text-anchor="middle" fill="${fg}" font-family="system-ui,sans-serif" font-size="6.8" font-weight="800">R</text>`;
    } else if (kind === 'arc') {
      inner = `<path d="M4.5 10.5 A4.5 4.5 0 0 1 13.5 10.5" fill="none" stroke="#fbbf24" stroke-width="1.6"/><text x="9" y="14.5" text-anchor="middle" fill="${fg}" font-family="system-ui,sans-serif" font-size="5.5" font-weight="800">CNBC</text>`;
    } else {
      const ff = kind === 'serif' ? 'Georgia,serif' : 'system-ui,sans-serif';
      const fs = sigla.length >= 3 ? '6.6' : (sigla.length === 2 ? '8.4' : '10');
      inner = `<text x="9" y="12.2" text-anchor="middle" fill="${fg}" font-family="${ff}" font-size="${fs}" font-weight="800">${E(sigla)}</text>`;
    }
    return `<svg width="18" height="18" viewBox="0 0 18 18" style="display:inline-block;vertical-align:middle;border-radius:4px;flex-shrink:0;margin-right:5px;border:1px solid rgba(255,255,255,.16)" aria-hidden="true"><rect width="18" height="18" rx="4" fill="${bg}"/>${inner}</svg>`;
  }
  const NEWS_TICKER_ALIASES = [
    [/\bpetrobras\b/i, 'PETR4'], [/\bvale\b/i, 'VALE3'], [/\bita[uú]\b/i, 'ITUB4'],
    [/\bbradesco\b/i, 'BBDC4'], [/\bbanco do brasil\b/i, 'BBAS3'], [/\bb3\b/i, 'B3SA3'],
    [/\bweg\b/i, 'WEGE3'], [/\bambev\b/i, 'ABEV3'], [/\beletrobras\b/i, 'ELET3'],
    [/\bsuzano\b/i, 'SUZB3'], [/\blocaliza\b/i, 'RENT3'], [/\bprio\b/i, 'PRIO3'],
    [/\bbitcoin\b|\bbtc\b/i, 'BTCUSD']
  ];
  function detectNewsTickers(n) {
    const set = new Set();
    if (Array.isArray(n?.ativos)) n.ativos.forEach((a) => { if (a) set.add(String(a).toUpperCase().replace(/\.SA$/, '')); });
    if (n?.tk) set.add(String(n.tk).toUpperCase().replace(/\.SA$/, ''));
    const txt = String(n?.t || n?.titulo || '');
    const m = txt.match(/\b[A-Z]{4}(?:3|4|5|6|11)\b/g);
    if (m) m.forEach((t) => set.add(t));
    for (const [re, tk] of NEWS_TICKER_ALIASES) { if (re.test(txt)) set.add(tk); }
    return [...set].slice(0, 3);
  }
  function getUnifiedNewsList() {
    const rawNot = Array.isArray(state.cache.noticias) ? state.cache.noticias.filter(Boolean) : [];
    const base = rawNot.map((n) => ({
      t: n.t || n.titulo || '',
      u: n.u || n.url || n.link || '#',
      h: n.h || n.hora || (n.ts ? fmtDt(n.ts, true) : ''),
      ts: Number(n.ts || 0),
      f: n.f || n.fonte || 'Wire',
      tipo: /provento|dividend|jcp/i.test(n.t || n.titulo || '') ? 'provento' : 'noticia',
      ativos: detectNewsTickers(n)
    }));
    const cvmCand = state.cache.cvmReleases?.itens || state.cache.cvmReleases?.releases || state.cache.cvmReleases;
    const cvmRaw = Array.isArray(cvmCand) ? cvmCand.filter(Boolean) : [];
    const cvm = cvmRaw.slice(0, 60).map((c) => {
      const ttl = c.titulo || c.assunto || c.descricao || '';
      const isProv = /provento|dividend|jcp/i.test(ttl + ' ' + (c.categoria || ''));
      return {
        t: (c.empresa || c.cia || c.tk ? `[${c.tk || c.empresa || c.cia}] ` : '') + ttl,
        u: c.url || c.link || '#',
        h: c.data || c.dt || '',
        ts: c.ts ? Number(c.ts) : (Date.parse(c.data || c.dt || '') || 0),
        f: isProv ? 'B3' : 'CVM',
        tipo: isProv ? 'provento' : 'cvm',
        ativos: detectNewsTickers({ t: ttl, tk: c.tk })
      };
    });
    return [...base, ...cvm].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }

  function renderNewsHtml(filterTk, empresaNome, withControls = false) {
    const itens = getUnifiedNewsList();
    if (!itens.length) return '<div class="empty-msg">Carregando feed de notícias Mesa &amp; Wire…</div>';
    let show = itens;
    if (filterTk) {
      const tkList = Array.isArray(filterTk) ? filterTk.filter(Boolean) : [filterTk];
      const allTerms = new Set();
      tkList.forEach((tk, idx) => {
        const emp = Array.isArray(empresaNome) ? empresaNome[idx] : (idx === 0 ? empresaNome : '');
        buildNewsTerms(tk, emp).forEach((t) => allTerms.add(t));
      });
      const regexes = [...allTerms].map((t) => new RegExp('(^|[^A-Z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Z0-9]|$)'));
      show = itens.filter((n) => {
        const hay = stripAccents((n.t || '') + ' ' + (n.ativos || []).join(' '));
        return regexes.some((re) => re.test(hay));
      });
      if (!show.length) {
        const lbl = tkList.join(', ');
        return `<div class="empty-msg">Nenhuma notícia específica sobre <b>${E(lbl)}</b> no wire atual.<div style="margin-top:8px"><button type="button" class="pbtn" data-fn="NEWS">Ver todas as notícias (TOP)</button></div></div>`;
      }
    } else if (withControls) {
      if (state.newsTipo && state.newsTipo !== 'all') show = show.filter((n) => n.tipo === state.newsTipo);
      if (state.newsFonte && state.newsFonte !== 'all') show = show.filter((n) => n.f === state.newsFonte);
      if (state.newsQ) {
        const q = stripAccents(state.newsQ.trim());
        show = show.filter((n) => stripAccents(n.t + ' ' + n.f + ' ' + (n.ativos || []).join(' ')).includes(q));
      }
    }
    const fontesUnicas = [...new Set(itens.map((n) => n.f).filter(Boolean))].sort();
    const totalCvmProv = itens.filter((n) => n.tipo === 'cvm' || n.tipo === 'provento').length;
    const totalComTk = itens.filter((n) => n.ativos && n.ativos.length).length;
    const headerHtml = withControls ? `
      <div class="card-grid" style="padding:0;margin:0 0 10px">
        <div class="kpi-card"><div class="kpi-lbl">Feed Unificado</div><div class="kpi-val amb">${itens.length}</div><div class="kpi-sub">Wire + CVM + B3</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Fontes Ativas</div><div class="kpi-val up">${fontesUnicas.length}</div><div class="kpi-sub">BR, Exterior, Cripto &amp; X</div></div>
        <div class="kpi-card"><div class="kpi-lbl">CVM &amp; Proventos</div><div class="kpi-val">${totalCvmProv}</div><div class="kpi-sub">na mesma linha do tempo</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Com Ticker</div><div class="kpi-val amb">${totalComTk}</div><div class="kpi-sub">clique no ticker p/ GIP</div></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <input id="bbg-news-q" type="text" value="${E(state.newsQ || '')}" placeholder="Buscar ticker, empresa ou assunto…" style="flex:1;min-width:170px;background:#0b0f17;border:1px solid #1e293b;color:#e2e8f0;padding:5px 8px;border-radius:4px;font-size:11px" />
        <button type="button" class="pbtn ${state.newsTipo === 'all' ? 'on' : ''}" data-news-tipo="all">Tudo</button>
        <button type="button" class="pbtn ${state.newsTipo === 'noticia' ? 'on' : ''}" data-news-tipo="noticia">Notícias</button>
        <button type="button" class="pbtn ${state.newsTipo === 'cvm' ? 'on' : ''}" data-news-tipo="cvm">CVM</button>
        <button type="button" class="pbtn ${state.newsTipo === 'provento' ? 'on' : ''}" data-news-tipo="provento">Proventos</button>
        <select id="bbg-news-fonte" style="background:#0b0f17;border:1px solid #1e293b;color:#cbd5e1;padding:4px 6px;border-radius:4px;font-size:11px">
          <option value="all">Fontes: Todas (${fontesUnicas.length})</option>
          ${fontesUnicas.map((f) => `<option value="${E(f)}" ${state.newsFonte === f ? 'selected' : ''}>${E(f)}</option>`).join('')}
        </select>
      </div>` : '';

    return `${headerHtml}<div class="news-list">${show.slice(0, 60).map((n) => {
      const catBadge = n.tipo === 'cvm' ? '<span class="tag-pill" style="font-size:9px;padding:1px 5px">Fato relevante</span>'
        : n.tipo === 'provento' ? '<span class="tag-pill up" style="font-size:9px;padding:1px 5px">Provento</span>'
        : '<span class="tag-pill amb" style="font-size:9px;padding:1px 5px">Notícia</span>';
      const tkBtns = (n.ativos || []).map((tk) => `<button type="button" class="pbtn" style="padding:1px 5px;font-size:10px" data-open-tk="${E(tk)}">${E(tk)}</button>`).join('');
      return `<div class="news-it" style="display:block"><div class="news-meta" style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap"><span>${E(n.h)} · ${newsLogoBadge(n.f)}<span class="news-src">${E(n.f)}</span> ${catBadge}</span><span style="display:inline-flex;gap:4px">${tkBtns}</span></div><a class="news-ttl" href="${E(n.u)}" target="_blank" rel="noopener noreferrer" style="display:block;margin-top:4px;color:inherit;text-decoration:none">${E(n.t)}</a></div>`;
    }).join('')}</div>`;
  }

  function renderEcoHtml() {
    const evs = state.cache.agenda || [];
    if (!evs.length) return '<div class="empty-msg">Carregando Agenda Econômica (ECO)…</div>';
    const rows = evs.slice(0, 40).map((ev) => {
      const hr = ev.h || ev.hora || (ev.em ? fmtDt(ev.em, true) : '');
      const p = ev.p || ev.pais || '';
      const t = ev.t || ev.titulo || ev.evento || '';
      return `<tr><td class="num amb">${E(hr)}</td><td class="tk">${E(p)}</td><td>${E(t)}</td><td class="num">${E(ev.atual ?? '—')}</td><td class="num flat">${E(ev.prev ?? ev.proj ?? '—')}</td><td class="num flat">${E(ev.ant ?? '—')}</td></tr>`;
    }).join('');
    return `<table class="bbg-tbl"><thead><tr><th class="num">Hora</th><th>País</th><th>Evento</th><th class="num">Atual</th><th class="num">Proj.</th><th class="num">Ant.</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  /* ---------- Views Principais ---------- */
  function renderGipPanelHtml() {
    const sym = resolveSymbol(state.tk);
    const cd = state.chartData;
    const rows = cd?.rows || [];
    if (cd && rows.length) syncLiveCandle(cd);
    const last = rows[rows.length - 1];
    const livePxRaw = getLivePriceForSym(sym);
    const useLivePx = livePxRaw != null && livePxRaw > 0 && (!last || (last.c > 0 && Math.abs(livePxRaw - last.c) / last.c < 0.25));
    const gipPx = useLivePx ? livePxRaw : (last ? last.c : null);
    const gipFlash = tickCellCls(sym.disp, gipPx);
    const prev = cd?.prevClose || (rows.length > 1 ? rows[0].o : null);
    const chg = (gipPx != null && prev) ? (gipPx - prev) : null;
    const chgPct = (gipPx != null && prev && prev !== 0) ? ((gipPx - prev) / prev) * 100 : null;
    const hi = rows.length ? Math.max(...rows.map((r) => r.h)) : null;
    const lo = rows.length ? Math.min(...rows.map((r) => (r.l > 0 ? r.l : r.c))) : null;
    const avg = rows.length ? rows.reduce((a, r) => a + r.c, 0) / rows.length : null;
    const dec = sym.dec ?? 2;

    const pers = ['5M', '15M', '1H', '1D', '6M', '1A', '5A', '10A', '20A'];
    const rawIv = state.chartData?.iv || resolveIntervalForPer(state.per);
    const ivIsIntraday = rawIv === '5m' || rawIv === '15m' || rawIv === '60m';
    const ivTxt = rawIv === '5m' ? '5m' : rawIv === '15m' ? '15m' : rawIv === '60m' ? '1h' : rawIv === '1w20a' ? 'Semanal' : 'Diário';
    const rangeInfo = rows.length
      ? `${ivTxt} · ${rows.length} barras (${fmtDt(rows[0].t, ivIsIntraday)} → ${fmtDt(rows[rows.length - 1].t, ivIsIntraday)})`
      : '';
    return `<section class="pane">
      <div class="pane-hd">
        <div class="pane-title">GIP · ${E(sym.disp)} <span class="pane-badge">${E(state.per)}</span>${rangeInfo ? `<span class="mut" style="font-size:10px;font-weight:500;margin-left:6px">${E(rangeInfo)}</span>` : ''}</div>
        <div class="pane-tools">
          ${pers.map((p) => `<button type="button" class="pbtn${state.per === p ? ' on' : ''}" data-per="${p}">${p}</button>`).join('')}
          <button type="button" class="pbtn${state.chartMode === 'area' ? ' on' : ''}" data-cmode="area">Área</button>
          <button type="button" class="pbtn${state.chartMode === 'candle' ? ' on' : ''}" data-cmode="candle">Candles</button>
          <button type="button" class="pbtn${state.showMA ? ' on' : ''}" data-toggle-ma="1">MM</button>
          <button type="button" class="pbtn" data-gip-zin="1" title="Aproximar zoom">+</button><button type="button" class="pbtn" data-gip-zout="1" title="Afastar zoom">−</button><button type="button" class="pbtn" data-gip-reset="1" title="Resetar zoom e escala (ou duplo clique no gráfico)">Reset</button>
          <button type="button" class="pbtn" data-fn="FICHA">Ficha ↗</button>
          <button type="button" class="pbtn" data-send-aurea="1" title="Enviar ativo + contexto macro para Áurea">Áurea ✦</button>
        </div>
      </div>
      <div class="gip-ohlc">
        <span class="gip-sym">${E(sym.disp)}</span>
        <span class="gip-name">${E(sym.nome)}</span>
        <span class="gip-px ${gipFlash}">${gipPx != null ? fmtN(gipPx, dec) : '…'}</span>
        <span class="gip-chg ${clsChg(chg)} ${gipFlash}">${chg != null ? (chg > 0 ? '+' : '') + fmtN(chg, dec) : ''} (${fmtPct(chgPct)})</span>
        <span class="gip-kv">Ab <b>${rows[0] ? fmtN(rows[0].o, dec) : '—'}</b></span>
        <span class="gip-kv">Mx <b>${hi != null ? fmtN(hi, dec) : '—'}</b></span>
        <span class="gip-kv">Mn <b>${lo != null ? fmtN(lo, dec) : '—'}</b></span>
        <span class="gip-kv">Ant <b>${prev != null ? fmtN(prev, dec) : '—'}</b></span>
      </div>
      <div class="gip-canvas-wrap">
        <canvas id="gip-canvas"></canvas>
        <div class="gip-stats-box">
          <div class="gip-stats-row"><span>Último</span><b class="${gipFlash}">${gipPx != null ? fmtN(gipPx, dec) : '—'}</b></div>
          <div class="gip-stats-row"><span>Fechamento Ant.</span><b class="amb">${prev != null ? fmtN(prev, dec) : '—'}</b></div>
          <div class="gip-stats-row"><span>Alta (${E(state.per)})</span><b class="up">${hi != null ? fmtN(hi, dec) : '—'}</b></div>
          <div class="gip-stats-row"><span>Média</span><b>${avg != null ? fmtN(avg, dec) : '—'}</b></div>
          <div class="gip-stats-row"><span>Baixa (${E(state.per)})</span><b class="dn">${lo != null ? fmtN(lo, dec) : '—'}</b></div>
        </div>
        <div class="gip-tooltip" id="gip-tooltip"></div>
      </div>
    </section>`;
  }


  /* ---------- Telas Desktop Completas (v1575/v1576 · Onda 1) ---------- */
  function renderWeiDesktop() {
    const itens = extractMarketRows('idx').concat(extractMarketRows('fx'));
    const bySym = buildQuoteIndex(itens);
    const idxs = ['IBOV', 'SPX', 'NDX', 'DJI', 'DAX', 'FTSE', 'N225', 'VIX'];
    let up = 0, dn = 0, sum = 0, cnt = 0;
    for (const k of idxs) {
      const q = bySym.get(k);
      const d1 = num(q?.d1 ?? q?.var ?? q?.variacao);
      if (d1 !== null) {
        if (d1 > 0) up++; else if (d1 < 0) dn++;
        sum += d1; cnt++;
      }
    }
    const avg = cnt ? (sum / cnt) : null;

    // IBOV: Quem move os pontos (peso * var%)
    const ibovItens = Array.isArray(state.cache.indicesB3?.indices?.IBOV?.itens) ? state.cache.indicesB3.indices.IBOV.itens : [];
    const movers = ibovItens.map((row) => {
      const tk = Array.isArray(row) ? String(row[0] || '').toUpperCase() : String(row?.tk || row?.codigo || '').toUpperCase();
      const peso = Array.isArray(row) ? num(row[2]) : num(row?.peso ?? row?.participacao);
      const q = bySym.get(tk) || state.cache.liveProfit?.[tk];
      const px = num(q?.px ?? q?.preco ?? q?.ult);
      const d1 = num(q?.d1 ?? q?.var);
      const score = (peso !== null && d1 !== null) ? (peso * d1) : null;
      return { tk, peso, px, d1, score };
    }).filter((x) => x.tk && x.peso !== null);
    movers.sort((a, b) => Math.abs(b.score ?? b.peso ?? 0) - Math.abs(a.score ?? a.peso ?? 0));
    const moversRows = movers.slice(0, 12).map((m) => {
      const fRow = tickRowCls(m.tk, m.px);
      const fCell = tickCellCls(m.tk, m.px);
      return `<tr class="${fRow}">
      <td class="tk"><button type="button" class="link-tk" data-open-tk="${E(m.tk)}">${E(m.tk)}</button></td>
      <td class="num">${fmtN(m.peso, 2)}%</td>
      <td class="num ${fCell}">${m.px != null ? fmtN(m.px, 2) : '—'}</td>
      <td class="num ${clsChg(m.d1)} ${fCell}">${m.d1 != null ? fmtPct(m.d1, 2) : '—'}</td>
      <td class="num ${clsChg(m.score)}">${m.score != null ? (m.score > 0 ? '+' : '') + fmtN(m.score, 2) : '—'}</td>
    </tr>`;
    }).join('');

    // Extremos / MOST
    const ext = state.cache.extremos || {};
    const anom = Array.isArray(ext.anomalias) ? ext.anomalias.slice(0, 8) : [];
    const anomRows = anom.map((a) => `<tr>
      <td class="tk"><button type="button" class="link-tk" data-open-tk="${E(String(a.tk || a.ativo || '').replace(/\.SA$/, ''))}">${E(a.nome || a.tk || a.ativo || '—')}</button></td>
      <td>${E(a.tipo || a.sinal || a.regime || '—')}</td>
      <td class="num ${clsChg(a.z ?? a.desvio ?? a.d1)}">${a.z != null ? fmtN(a.z, 2) + 'σ' : (a.d1 != null ? fmtPct(a.d1, 2) : '—')}</td>
    </tr>`).join('');

    return `<div class="dt-desk-grid" style="grid-template-columns:54% 1fr">
      <div class="dt-desk-col">
        <section class="pane dt-pane-grow">
          <div class="pane-hd">
            <div class="pane-title">WEI · Índices de Ações Mundiais</div>
            <span class="pane-badge">${up}↑ / ${dn}↓ · Média ${avg != null ? fmtPct(avg, 2) : '—'}</span>
          </div>
          <div class="pane-body">${renderWeiTable(false)}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">IBOV · Quem Move os Pontos</div><span class="pane-badge">${E(state.cache.indicesB3?.indices?.IBOV?.data || 'B3')}</span></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ativo</th><th class="num">Peso</th><th class="num">Último</th><th class="num">Var%</th><th class="num">Impacto</th></tr></thead><tbody>${moversRows || '<tr><td colspan="5" class="empty-msg">Sem composição IBOV carregada.</td></tr>'}</tbody></table></div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">MOST · Extremos &amp; Anomalias Globais</div><span class="pane-badge">${anom.length} sinais</span></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ativo / Índice</th><th>Sinal</th><th class="num">Desvio</th></tr></thead><tbody>${anomRows || '<tr><td colspan="3" class="empty-msg">Sem anomalias no momento.</td></tr>'}</tbody></table></div>
        </section>
      </div>
    </div>`;
  }

  function renderCmdsScoreBar(titulo, score, fatores, leitura) {
    const sc = Math.max(-10, Math.min(10, Number(score || 0)));
    const pct = ((sc + 10) / 20) * 100;
    const cor = sc >= 2 ? '#10b981' : sc <= -2 ? '#ef4444' : '#f5b800';
    const veredito = sc >= 3 ? 'VIÉS COMPRADOR' : sc <= -3 ? 'VIÉS VENDEDOR' : 'NEUTRO / AGUARDAR';
    return `<div style="margin-top:10px;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:8px;background:rgba(10,14,20,.65)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <b>${E(titulo)} · Score Composto (${sc >= 0 ? '+' : ''}${sc.toFixed(1)} / ±10)</b>
        <span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${cor}22;color:${cor};border:1px solid ${cor}66">${veredito}</span>
      </div>
      <div style="height:8px;border-radius:4px;background:rgba(255,255,255,.08);margin:8px 0;position:relative;overflow:hidden">
        <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(255,255,255,.35)"></div>
        <div style="position:absolute;top:0;bottom:0;left:${Math.min(50, pct)}%;width:${Math.abs(pct - 50)}%;background:${cor}"></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;font-size:11px">
        ${fatores.map(([k, v]) => `<div style="padding:4px 6px;border-radius:4px;background:rgba(255,255,255,.03)"><span>${E(k)}: </span><b style="color:${v >= 0 ? '#34d399' : '#f87171'}">${v >= 0 ? '+' : ''}${v.toFixed(1)}</b></div>`).join('')}
      </div>
      <div style="margin-top:8px;font-size:12px;color:#cbd5e1;line-height:1.45"><b>Leitura automática:</b> ${E(leitura)}</div>
    </div>`;
  }

  function renderCmdsDualSvg(lblA, valA, lblB, valB, un) {
    const a = Number(valA), b = Number(valB);
    if (!(a > 0) || !(b > 0)) return '<div class="empty-msg" style="margin-top:8px">Aguardando cotações para plotar comparativo B3 × Internacional.</div>';
    const maxV = Math.max(a, b) * 1.08;
    const wA = Math.max(8, Math.min(100, (a / maxV) * 100));
    const wB = Math.max(8, Math.min(100, (b / maxV) * 100));
    return `<div style="margin-top:10px;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:8px;background:rgba(10,14,20,.65)">
      <div style="font-size:11px;color:#94a3b8;margin-bottom:6px">COMPARATIVO DIRETO NA MESMA BASE (${E(un)})</div>
      <svg viewBox="0 0 420 68" style="width:100%;max-height:76px;display:block">
        <text x="2" y="16" fill="#f5b800" font-size="11" font-family="monospace">${E(lblA)}</text>
        <rect x="135" y="6" width="${(wA * 2.1).toFixed(1)}" height="14" rx="3" fill="#f5b800"/>
        <text x="${(142 + wA * 2.1).toFixed(1)}" y="17" fill="#fff" font-size="11" font-family="monospace">${fmtN(a, 2)}</text>
        <text x="2" y="48" fill="#10b981" font-size="11" font-family="monospace">${E(lblB)}</text>
        <rect x="135" y="38" width="${(wB * 2.1).toFixed(1)}" height="14" rx="3" fill="#10b981"/>
        <text x="${(142 + wB * 2.1).toFixed(1)}" y="49" fill="#fff" font-size="11" font-family="monospace">${fmtN(b, 2)}</text>
      </svg>
    </div>`;
  }

  function renderCmdsNewsSetor(setorKey, titulo, fontesPref) {
    const all = Array.isArray(state.cache.noticias?.itens) ? state.cache.noticias.itens : [];
    const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const reMap = {
      milho: /milho|corn|safrinha|safra|conab|usda|wasde|cepea|etanol|graos|agro|el nino|la nina/,
      boi: /boi|gado|arroba|cattle|frigorifico|carne|abate|pecuaria|bezerro|agro/,
      petroleo: /petroleo|brent|wti|crude|oil|opep|opec|eia|diesel|gasolina|petrobras|refino|ormuz|oilprice/,
      biofuels: /etanol|biodiesel|acucar|cana|diesel|gasolina|petrobras|combustivel|milho|soja/,
      agro: /milho|soja|boi|cafe|acucar|safra|conab|usda|wasde|cepea|agro|pecuaria|clima|el nino|la nina/,
      minerio: /minerio|iron|vale|ouro|gold|prata|silver|cobre|copper|china|siderurgia/
    };
    const re = reMap[setorKey] || reMap.agro;
    const itens = all.filter((n) => re.test(norm((n.t || n.titulo || '') + ' ' + (n.fonte || '') + ' ' + (n.tema || '')))).slice(0, 6);
    if (!state.cache.noticias && typeof ensureNoticias === 'function') {
      ensureNoticias().then(() => { if (state.fn === 'CMDS') renderWorkspace(); });
    }
    return `<div style="margin-top:10px;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:8px;background:rgba(10,14,20,.55)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px">
        <b>📰 Notícias Preferenciais · ${E(titulo)}</b>
        <span style="font-size:11px;color:#94a3b8">${E(fontesPref)}</span>
      </div>
      ${itens.length ? itens.map((n) => `<div class="eco-row" style="justify-content:space-between;gap:8px"><a href="${E(n.l || n.url || '#')}" target="_blank" rel="noopener noreferrer" style="color:#e2e8f0;text-decoration:none">${E(n.t || n.titulo)}</a><span style="font-size:11px;color:#f5b800;white-space:nowrap">${E(n.fonte || '')}</span></div>`).join('')
        : '<div class="empty-msg">Nenhuma manchete específica deste setor nas últimas 24h no feed atual.</div>'}
    </div>`;
  }

  function renderCmdsDesktop() {
    const intel = state.cache.commodities || {};
    const list = Array.isArray(intel.commodities) ? intel.commodities : (Array.isArray(intel.itens) ? intel.itens : []);
    const sub = state.cmdsSub || 'GERAL';
    const byId = (id) => list.find((c) => c && (c.id === id || c.ticker === id || c.simbolo === id)) || null;
    const pxItem = (it) => {
      const p = num(it?.cotacao?.preco ?? it?.preco ?? it?.ultimo);
      return p != null && p > 0 ? p : null;
    };
    const varItem = (it) => num(it?.cotacao?.var_pct ?? it?.var_pct ?? it?.d1) || 0;
    const fxRows = buildQuoteIndex(extractMarketRows('fx'));
    const usdBrl = num(fxRows.get('USDBRL')?.px ?? fxRows.get('USDBRL')?.preco ?? intel?.painel_macro?.usd_brl?.valor);

    const navBar = `<div style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(15,20,27,.9)">
      ${[
        ['GERAL', '📊 Visão Geral'],
        ['MILHO', '🌽 Cockpit Milho'],
        ['BOI', '🐂 Cockpit Boi'],
        ['PETROLEO', '🛢️ Petróleo & EIA'],
        ['BIOFUELS', '⛽ Biofuels & Defasagem'],
        ['SAZONAL', '🌡️ Sazonal & Termômetro'],
        ['AGENDA', '📅 Calendário & Notícias'],
        ['BASIS_CLIMA', '🌦️ Basis, Clima & Rotas']
      ].map(([k, lbl]) => `<button type="button" class="pbtn${sub === k ? ' on' : ''}" data-cmds-sub="${k}">${lbl}</button>`).join('')}
      <button type="button" class="pbtn" data-fn="MAPA" data-mapa-modo="rotas" style="margin-left:auto">🚢 Rotas &amp; Clima</button>
    </div>`;

    if (sub === 'MILHO') {
      const ccm = byId('milho_b3'), zc = byId('milho_cbot');
      const pCcm = pxItem(ccm), pZc = pxItem(zc);
      const zcUsd = pZc != null ? (pZc > 25 ? pZc / 100 : pZc) : null;
      const zcBrl = (zcUsd != null && usdBrl) ? zcUsd * 2.3621 * usdBrl : null;
      const spreadInt = (pCcm != null && zcBrl != null) ? pCcm - zcBrl : null;
      const spot = num(ccm?.referencia_fisica_spot?.valor);
      const basis = (spot != null && pCcm != null) ? spot - pCcm : null;
      const fMom = Math.max(-3, Math.min(3, varItem(ccm) * 1.2));
      const fZc = Math.max(-2.5, Math.min(2.5, varItem(zc) * 1.0));
      const fCftc = zc?.cftc?.mm_net_pct_52s != null ? ((zc.cftc.mm_net_pct_52s - 50) / 25) : 0;
      const fBasis = basis != null ? Math.max(-2, Math.min(2, basis / 3)) : 0;
      const score = fMom + fZc + fCftc + fBasis;
      const leitura = `CCM1! negocia a ${pCcm != null ? 'R$ ' + fmtN(pCcm, 2) + '/sc' : '—'} contra paridade Chicago de ${zcBrl != null ? 'R$ ' + fmtN(zcBrl, 2) + '/sc' : '—'} (USD/BRL ${usdBrl ? fmtN(usdBrl, 4) : '—'}). ${spreadInt != null ? (spreadInt >= 0 ? 'Mercado doméstico com prêmio sobre Chicago.' : 'Mercado doméstico com desconto frente à paridade internacional.') : ''} CFTC percentil 52s em ${zc?.cftc?.mm_net_pct_52s ?? '—'}.`;
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🌽 COCKPIT MILHO · B3 (CCM1!) × CHICAGO (ZC1!)</div><button type="button" class="pbtn on" data-cmd-open-ficha="milho_b3">Abrir Ficha Completa</button></div>
        <div class="pane-body">
          <div class="card-grid">
            <div class="kpi-card"><div class="kpi-lbl">CCM1! B3 (R$/sc 60kg)</div><div class="kpi-val amb ${tickCellCls('CCM1!', pCcm)}">${pCcm != null ? 'R$ ' + fmtN(pCcm, 2) : '—'}</div><div class="kpi-sub">Lote: 450 sacas · ${E(ccm?.vencimento_ref || '1º Venc.')}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">ZC1! Chicago (CBOT)</div><div class="kpi-val ${tickCellCls('MILHO', pZc)}">${pZc != null ? fmtN(pZc, 2) : '—'}</div><div class="kpi-sub">${E(zc?.unidade || '¢/bushel')} · Equiv. ${zcBrl != null ? 'R$ ' + fmtN(zcBrl, 2) + '/sc' : '—'}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Spread B3 − Chicago</div><div class="kpi-val ${spreadInt != null ? (spreadInt >= 0 ? 'up' : 'dn') : ''}">${spreadInt != null ? (spreadInt >= 0 ? '+' : '') + 'R$ ' + fmtN(spreadInt, 2) : '—'}</div><div class="kpi-sub">USD/BRL ${usdBrl ? 'R$ ' + fmtN(usdBrl, 4) : '—'}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Basis Físico − B3</div><div class="kpi-val">${basis != null ? (basis >= 0 ? '+' : '') + 'R$ ' + fmtN(basis, 2) : 'Aguardando CEPEA'}</div><div class="kpi-sub">CFTC Fundos: ${E(zc?.cftc?.mm_net != null ? zc.cftc.mm_net + ' ctv' : '—')}</div></div>
          </div>
          ${renderCmdsDualSvg('B3 CCM1! (R$/sc)', pCcm, 'Chicago ZC equiv.', zcBrl, 'R$/saca 60 kg')}
          ${renderCmdsScoreBar('Milho CCM1!', score, [['Momentum B3', fMom], ['Chicago ZC', fZc], ['Fluxo CFTC', fCftc], ['Basis Físico', fBasis]], leitura)}
          ${renderCmdsNewsSetor('milho', 'Milho & Grãos', 'Notícias Agrícolas · G1 Agro · Canal Rural')}
        </div></section>`;
    }

    if (sub === 'BOI') {
      const bgi = byId('boi_b3'), le = byId('boi_cme');
      const pBgi = pxItem(bgi), pLe = pxItem(le);
      const leUsd = pLe != null ? (pLe > 10 ? pLe / 100 : pLe) : null;
      const leBrl = (leUsd != null && usdBrl) ? leUsd * 33.0693 * usdBrl : null;
      const spreadInt = (pBgi != null && leBrl != null) ? pBgi - leBrl : null;
      const spot = num(bgi?.referencia_fisica_spot?.valor);
      const basis = (spot != null && pBgi != null) ? spot - pBgi : null;
      const fMom = Math.max(-3, Math.min(3, varItem(bgi) * 1.2));
      const fLe = Math.max(-2.5, Math.min(2.5, varItem(le) * 1.0));
      const fCftc = le?.cftc?.mm_net_pct_52s != null ? ((le.cftc.mm_net_pct_52s - 50) / 25) : 0;
      const fBasis = basis != null ? Math.max(-2, Math.min(2, basis / 6)) : 0;
      const score = fMom + fLe + fCftc + fBasis;
      const leitura = `BGI1! negocia a ${pBgi != null ? 'R$ ' + fmtN(pBgi, 2) + '/@' : '—'} contra Live Cattle convertido em ${leBrl != null ? 'R$ ' + fmtN(leBrl, 2) + '/@' : '—'}. Acompanhar escala de abate dos frigoríficos, embarques à China e relação de troca Boi × Milho.`;
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🐂 COCKPIT BOI GORDO · B3 (BGI1!) × CHICAGO (LE1!)</div><button type="button" class="pbtn on" data-cmd-open-ficha="boi_b3">Abrir Ficha Completa</button></div>
        <div class="pane-body">
          <div class="card-grid">
            <div class="kpi-card"><div class="kpi-lbl">BGI1! B3 (R$/@ 15kg)</div><div class="kpi-val amb ${tickCellCls('BGI1!', pBgi)}">${pBgi != null ? 'R$ ' + fmtN(pBgi, 2) : '—'}</div><div class="kpi-sub">Lote: 330 arrobas · ${E(bgi?.vencimento_ref || '1º Venc.')}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">LE1! Live Cattle (CME)</div><div class="kpi-val ${tickCellCls('LE1!', pLe)}">${pLe != null ? fmtN(pLe, 2) : '—'}</div><div class="kpi-sub">Equiv. ${leBrl != null ? 'R$ ' + fmtN(leBrl, 2) + '/@' : '—'}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Spread B3 − CME</div><div class="kpi-val ${spreadInt != null ? (spreadInt >= 0 ? 'up' : 'dn') : ''}">${spreadInt != null ? (spreadInt >= 0 ? '+' : '') + 'R$ ' + fmtN(spreadInt, 2) : '—'}</div><div class="kpi-sub">USD/BRL ${usdBrl ? 'R$ ' + fmtN(usdBrl, 4) : '—'}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Basis Físico CEPEA − B3</div><div class="kpi-val">${basis != null ? (basis >= 0 ? '+' : '') + 'R$ ' + fmtN(basis, 2) : 'Aguardando CEPEA'}</div><div class="kpi-sub">CFTC Fundos: ${E(le?.cftc?.mm_net != null ? le.cftc.mm_net + ' ctv' : '—')}</div></div>
          </div>
          ${renderCmdsDualSvg('B3 BGI1! (R$/@)', pBgi, 'CME LE1! equiv.', leBrl, 'R$/arroba 15 kg')}
          ${renderCmdsScoreBar('Boi Gordo BGI1!', score, [['Momentum B3', fMom], ['CME Live Cattle', fLe], ['Fluxo CFTC', fCftc], ['Basis CEPEA', fBasis]], leitura)}
          ${renderCmdsNewsSetor('boi', 'Pecuária & Boi Gordo', 'Notícias Agrícolas · Canal Rural · G1 Agro')}
        </div></section>`;
    }

    if (sub === 'PETROLEO') {
      const brent = byId('brent'), wti = byId('wti'), ng = byId('gas_natural');
      const pBr = pxItem(brent), pWti = pxItem(wti), pNg = pxItem(ng);
      const spBW = (pBr != null && pWti != null) ? pBr - pWti : null;
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🛢️ PETRÓLEO, ENERGIA &amp; MARGEM DE REFINO (EIA · CRACK 3:2:1)</div><button type="button" class="pbtn on" data-cmd-open-ficha="brent">Abrir Ficha Brent</button></div>
        <div class="pane-body">
          <div class="card-grid">
            <div class="kpi-card"><div class="kpi-lbl">Brent (ICEEUR)</div><div class="kpi-val amb ${tickCellCls('BRENT', pBr)}">${pBr != null ? 'US$ ' + fmtN(pBr, 2) : '—'}</div><div class="kpi-sub">Referência global / Petrobras</div></div>
            <div class="kpi-card"><div class="kpi-lbl">WTI (NYMEX)</div><div class="kpi-val ${tickCellCls('WTI', pWti)}">${pWti != null ? 'US$ ' + fmtN(pWti, 2) : '—'}</div><div class="kpi-sub">Referência EUA (Cushing)</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Spread Brent − WTI</div><div class="kpi-val up">${spBW != null ? 'US$ ' + fmtN(spBW, 2) + '/bbl' : '—'}</div><div class="kpi-sub">Prêmio marítimo / Ormuz</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Gás Natural (NYMEX)</div><div class="kpi-val ${tickCellCls('NG', pNg)}">${pNg != null ? 'US$ ' + fmtN(pNg, 3) : '—'}</div><div class="kpi-sub">Custo fertilizantes / energia</div></div>
          </div>
          ${renderCmdsDualSvg('Brent (US$/bbl)', pBr, 'WTI (US$/bbl)', pWti, 'US$/barril')}
          <div class="eco-row" style="margin-top:8px"><b>Estoques Semanais EIA:</b><span>Quarta-feira (Cru Comercial, Destilados/Diesel e Gasolina).</span></div>
          <div class="eco-row"><b>Crack Spread 3:2:1:</b><span>(2×Gasolina RB + 1×Diesel HO − 3×WTI) / 3 · Faixa normal: US$ 10–30/bbl.</span></div>
          <div class="eco-row"><b>Estrutura a Termo (M1−M2):</b><span>Backwardation (&gt;0) = físico apertado · Contango (&lt;0) = físico frouxo.</span></div>
          ${renderCmdsNewsSetor('petroleo', 'Petróleo & Energia', 'OilPrice · Bloomberg Línea · CNBC')}
        </div></section>`;
    }

    if (sub === 'BIOFUELS') {
      const pBr = pxItem(byId('brent')), pAc = pxItem(byId('acucar_ny')), pCcm = pxItem(byId('milho_b3')), pSoja = pxItem(byId('soja_cbot'));
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">⛽ BIOFUELS (ETANOL / BIODIESEL) &amp; DEFASAGEM DE COMBUSTÍVEIS</div><span class="pane-badge">Energia × Agro</span></div>
        <div class="pane-body">
          <div class="card-grid">
            <div class="kpi-card"><div class="kpi-lbl">Brent (Base PPI)</div><div class="kpi-val amb">${pBr != null ? 'US$ ' + fmtN(pBr, 2) : '—'}</div><div class="kpi-sub">USD/BRL ${usdBrl ? fmtN(usdBrl, 4) : '—'}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Açúcar NY (SB1!)</div><div class="kpi-val">${pAc != null ? fmtN(pAc, 2) + ' ¢/lb' : '—'}</div><div class="kpi-sub">Mix usinas: Açúcar × Etanol</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Milho B3 (Etanol Milho)</div><div class="kpi-val">${pCcm != null ? 'R$ ' + fmtN(pCcm, 2) : '—'}</div><div class="kpi-sub">Demanda estrutural MT/GO</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Soja CBOT (Biodiesel)</div><div class="kpi-val">${pSoja != null ? fmtN(pSoja, 2) : '—'}</div><div class="kpi-sub">Mandato mistura biodiesel BR</div></div>
          </div>
          <div class="eco-row" style="margin-top:10px"><b>Defasagem Diesel / Gasolina (PPI):</b><span>Brent em R$ (${pBr != null && usdBrl ? 'R$ ' + fmtN(pBr * usdBrl, 2) + '/bbl' : '—'}) define a pressão sobre o diesel rodoviário (frete MT→Santos) e paridade de etanol hidratado na bomba (regra dos 70%).</span></div>
          <div class="eco-row"><b>Efeito no Agro:</b><span>Etanol competitivo sustenta preço piso do milho (usinas de etanol de milho no Centro-Oeste) e reduz oferta de açúcar no Centro-Sul.</span></div>
          ${renderCmdsNewsSetor('biofuels', 'Biofuels & Combustíveis', 'OilPrice · Notícias Agrícolas · G1 Agro')}
        </div></section>`;
    }

    if (sub === 'SAZONAL') {
      const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
      const mapa = [
        ['Milho B3 (CCM)',  ['+','+','=','-','-','-','-','=','+','+','+','+']],
        ['Boi Gordo (BGI)', ['-','-','-','-','=','+','+','+','+','+','+','=']],
        ['Soja CBOT (ZS)',  ['+','+','=','-','-','+','+','-','-','=','+','+']],
        ['Café NY (KC)',    ['=','=','=','=','-','+','+','=','+','+','+','=']],
        ['Petróleo Brent',  ['+','+','+','+','=','+','+','=','-','-','-','=']]
      ];
      const cftcExt = list.filter((c) => c.cftc && c.cftc.mm_net_pct_52s != null).slice(0, 8);
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🌡️ MAPA SAZONAL (JAN–DEZ) &amp; TERMÔMETRO DE EXTREMOS CFTC</div><span class="pane-badge">Régua Histórica</span></div>
        <div class="pane-body">
          <table class="bbg-tbl"><thead><tr><th>Ativo</th>${meses.map((m) => `<th style="text-align:center">${m}</th>`).join('')}</tr></thead><tbody>
            ${mapa.map(([nm, arr]) => `<tr><td class="tk">${E(nm)}</td>${arr.map((s) => `<td style="text-align:center;font-weight:700;color:${s === '+' ? '#34d399' : s === '-' ? '#f87171' : '#94a3b8'}">${s === '+' ? '▲' : s === '-' ? '▼' : '•'}</td>`).join('')}</tr>`).join('')}
          </tbody></table>
          <div style="margin-top:12px;font-size:12px;font-weight:700;color:#f5b800">TERMÔMETRO DE POSICIONAMENTO CFTC (PERCENTIL 52 SEMANAS)</div>
          <div class="card-grid" style="margin-top:6px">
            ${cftcExt.length ? cftcExt.map((c) => `<div class="kpi-card"><div class="kpi-lbl">${E(c.nome)}</div><div class="kpi-val ${c.cftc.mm_net_pct_52s >= 80 ? 'up' : c.cftc.mm_net_pct_52s <= 20 ? 'dn' : 'amb'}">P${c.cftc.mm_net_pct_52s}</div><div class="kpi-sub">Net: ${c.cftc.mm_net > 0 ? '+' : ''}${c.cftc.mm_net} ctv</div></div>`).join('') : '<div class="empty-msg">Carregando dados CFTC…</div>'}
          </div>
        </div></section>`;
    }

    if (sub === 'AGENDA') {
      const eventos = [
        ['Quarta-feira · 11h30/12h30 BRT', 'EIA Weekly Petroleum Status', 'Petróleo / Diesel / Gasolina', 'Alto'],
        ['Sexta-feira · 16h30/17h30 BRT', 'CFTC Disaggregated COT', 'Posicionamento Fundos (Todos)', 'Alto'],
        ['Segunda-feira · 17h00 BRT (abr–nov)', 'USDA Crop Progress', 'Milho & Soja EUA (Plantio/Colheita)', 'Alto'],
        ['Quinta-feira · 09h30 BRT', 'USDA Export Sales', 'Embarques Semanais EUA', 'Médio'],
        ['Mensal (dia 9–12 · 13h00 BRT)', 'USDA WASDE', 'Estoques Globais & Safra Mundial', 'Crítico'],
        ['Mensal (1ª quinzena · 09h00 BRT)', 'CONAB Levantamento de Safra', 'Milho 1ª/2ª Safra & Soja Brasil', 'Alto']
      ];
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">📅 CALENDÁRIO OFICIAL DE COMMODITIES &amp; NOTÍCIAS POR SETOR</div><span class="pane-badge">Horário de Brasília</span></div>
        <div class="pane-body">
          <table class="bbg-tbl"><thead><tr><th>Cadência</th><th>Relatório Oficial</th><th>Mercado Afetado</th><th>Impacto</th></tr></thead><tbody>
            ${eventos.map(([cad, nom, mkt, imp]) => `<tr><td>${E(cad)}</td><td class="tk">${E(nom)}</td><td>${E(mkt)}</td><td class="${imp === 'Crítico' || imp === 'Alto' ? 'amb' : ''}">${E(imp)}</td></tr>`).join('')}
          </tbody></table>
          ${renderCmdsNewsSetor('agro', 'Agro & Grãos (Milho, Soja, Boi, Café)', 'Notícias Agrícolas · G1 Agro · Canal Rural')}
          ${renderCmdsNewsSetor('petroleo', 'Energia & Petróleo', 'OilPrice · Bloomberg Línea · CNBC')}
          ${renderCmdsNewsSetor('minerio', 'Metais & Minério', 'Bloomberg Línea · InfoMoney · Investing')}
        </div></section>`;
    }

    if (sub === 'BASIS_CLIMA') {
      const itensPar = [
        ['Milho (CCM × ZC)', pxItem(byId('milho_b3')), pxItem(byId('milho_cbot')) != null && usdBrl ? ((pxItem(byId('milho_cbot')) > 25 ? pxItem(byId('milho_cbot')) / 100 : pxItem(byId('milho_cbot'))) * 2.3621 * usdBrl) : null, 'R$/sc'],
        ['Boi (BGI × LE)', pxItem(byId('boi_b3')), pxItem(byId('boi_cme')) != null && usdBrl ? ((pxItem(byId('boi_cme')) > 10 ? pxItem(byId('boi_cme')) / 100 : pxItem(byId('boi_cme'))) * 33.0693 * usdBrl) : null, 'R$/@'],
        ['Soja (ZS equiv.)', null, pxItem(byId('soja_cbot')) != null && usdBrl ? ((pxItem(byId('soja_cbot')) > 40 ? pxItem(byId('soja_cbot')) / 100 : pxItem(byId('soja_cbot'))) * 2.2046 * usdBrl) : null, 'R$/sc'],
        ['Café (ICF × KC)', pxItem(byId('cafe_b3')), pxItem(byId('cafe_ny')) != null ? ((pxItem(byId('cafe_ny')) > 20 ? pxItem(byId('cafe_ny')) / 100 : pxItem(byId('cafe_ny'))) * 132.277) : null, 'US$/sc']
      ];
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🌦️ BASIS, PARIDADE, CLIMA (NOAA ENSO) &amp; ROTAS DO AGRO (NASA EONET)</div><button type="button" class="pbtn on" data-fn="MAPA" data-mapa-modo="rotas">Abrir Rotas &amp; Clima</button></div>
        <div class="pane-body">
          <table class="bbg-tbl"><thead><tr><th>Commodity</th><th class="num">B3</th><th class="num">Intl. Equiv.</th><th class="num">Spread</th><th>Unid.</th></tr></thead><tbody>
            ${itensPar.map(([nm, b3, eq, un]) => {
              const sp = (b3 != null && eq != null) ? b3 - eq : null;
              return `<tr><td class="tk">${E(nm)}</td><td class="num">${b3 != null ? fmtN(b3, 2) : '—'}</td><td class="num amb">${eq != null ? fmtN(eq, 2) : '—'}</td><td class="num ${sp != null ? (sp >= 0 ? 'up' : 'dn') : ''}">${sp != null ? (sp >= 0 ? '+' : '') + fmtN(sp, 2) : '—'}</td><td>${E(un)}</td></tr>`;
            }).join('')}
          </tbody></table>
          <div class="eco-row" style="margin-top:10px"><b>Clima &amp; Satélite:</b><span>NOAA ONI (El Niño / La Niña) · NASA EONET (eventos climáticos ativos) · NASA FIRMS (focos de calor em regiões produtoras).</span></div>
          <div class="eco-row"><b>Portos Brasileiros Monitorados:</b><span>Santos (SP), Paranaguá (PR), Barcarena (PA), Itaqui (MA) e Rio Grande (RS).</span></div>
          <div class="eco-row"><b>Zonas de Tensão Marítima:</b><span>Estreito de Ormuz (petróleo), Canal de Suez / Mar Vermelho e Canal do Panamá (restrição hídrica de graneleiros).</span></div>
        </div></section>`;
    }

    const sel = list.find((c) => c && (c.id === state.cmdSel || c.ticker === state.cmdSel || c.simbolo === state.cmdSel)) || list[0] || null;
    const drivers = Array.isArray(sel?.drivers) ? sel.drivers : [];
    const spreads = Array.isArray(intel.spreads) ? intel.spreads.slice(0, 8) : [];
    const spreadRows = spreads.map((s) => `<tr>
      <td class="tk">${E(s.titulo || s.nome || s.par || '—')}</td>
      <td class="num amb">${s.valor != null ? fmtN(s.valor, 2) : '—'}</td>
      <td>${E(s.leitura || s.nota || s.status || '—')}</td>
    </tr>`).join('');

    return `<div style="display:flex;flex-direction:column;height:100%;min-height:0">${navBar}<div class="dt-desk-grid" style="grid-template-columns:52% 1fr;flex:1;min-height:0">
      <div class="dt-desk-col">
        <section class="pane dt-pane-grow">
          <div class="pane-hd"><div class="pane-title">CMDS · Commodities Globais</div><span class="pane-badge">${E((() => {
            const cmdLive = state.cache.cotacoes?.cmd || [];
            let maxTs = 0;
            for (const x of cmdLive) {
              const t = Date.parse(x?.horarioPreco || x?.priceAt || '');
              if (Number.isFinite(t) && t > maxTs) maxTs = t;
            }
            if (!maxTs && state.cache.cotacoesUpdatedAt) maxTs = state.cache.cotacoesUpdatedAt;
            return maxTs ? ('Ao Vivo · ' + fmtDt(Math.floor(maxTs / 1000), true)) : (intel.atualizado_em ? fmtDt(intel.atualizado_em, true) : 'Ao Vivo');
          })())}</span></div>
          <div class="pane-body">${renderCmdsTable()}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Ficha CFTC &amp; Drivers · ${E(sel?.nome || sel?.ticker || 'Commodity')}</div>${sel ? `<button type="button" class="pbtn on" data-cmd-open-ficha="${E(sel.id || sel.simbolo)}">Ficha Completa</button>` : '<span class="pane-badge">Global</span>'}</div>
          <div class="pane-body">
            ${sel ? `<div class="card-grid">
              <div class="kpi-card"><div class="kpi-lbl">Vencimento / Unidade</div><div class="kpi-val">${E(sel.vencimento_ref || '—')}</div><div class="kpi-sub">${E(sel.unidade || '')}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Posicionamento CFTC</div><div class="kpi-val amb">${E(sel.cftc?.mm_net ?? sel.cftc?.saldo_liq ?? sel.cftc?.net ?? '—')}</div><div class="kpi-sub">${E(sel.cftc_nota || 'COT Semanal')}</div></div>
            </div>
            <div style="margin-top:8px">${drivers.length ? drivers.map((d) => `<div class="eco-row"><b>•</b><span>${E(typeof d === 'string' ? d : (d.titulo || d.texto || JSON.stringify(d)))}</span></div>`).join('') : '<div class="empty-msg">Selecione uma commodity na tabela ao lado.</div>'}</div>`
            : '<div class="empty-msg">Carregando inteligência de commodities…</div>'}
          </div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">CCRV · Spreads &amp; Relações</div></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Spread</th><th class="num">Valor</th><th>Leitura</th></tr></thead><tbody>${spreadRows || '<tr><td colspan="3" class="empty-msg">Sem spreads disponíveis.</td></tr>'}</tbody></table></div>
        </section>
      </div>
    </div></div>`;
  }

  function renderWcrsDesktop() {
    const bySym = buildQuoteIndex(extractMarketRows('fx'));
    const getPx = (k) => num(bySym.get(k)?.px ?? bySym.get(k)?.preco);
    const usdBrl = getPx('USDBRL') || 5.8;
    const eurUsd = getPx('EURUSD') || 1.08;
    const gbpUsd = getPx('GBPUSD') || 1.27;
    const usdJpy = getPx('USDJPY') || 152.0;

    const rates = { USD: 1, BRL: usdBrl, EUR: 1 / eurUsd, GBP: 1 / gbpUsd, JPY: usdJpy };
    const curs = ['USD', 'BRL', 'EUR', 'GBP', 'JPY'];
    const mtxHead = curs.map((c) => `<th class="num">${c}</th>`).join('');
    const mtxBody = curs.map((r) => {
      const cells = curs.map((c) => {
        if (r === c) return '<td class="num mut">1,0000</td>';
        const val = rates[c] / rates[r];
        return `<td class="num">${fmtN(val, c === 'JPY' ? 2 : 4)}</td>`;
      }).join('');
      return `<tr><td class="tk">${r}</td>${cells}</tr>`;
    }).join('');

    const btc = state.cache.liveCripto?.BTCUSDT;
    const eth = state.cache.liveCripto?.ETHUSDT;

    return `<div class="dt-desk-grid" style="grid-template-columns:54% 1fr">
      <div class="dt-desk-col">
        <section class="pane dt-pane-grow">
          <div class="pane-hd"><div class="pane-title">WCRS · Moedas Globais (Tempo Real)</div><span class="pane-badge">${state.cache.liveSources.profit ? 'Profit + TV' : 'TradingView'}</span></div>
          <div class="pane-body">${renderWcrsTable()}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">FXC · Matriz de Taxas Cruzadas (Ao Vivo)</div></div>
          <div class="pane-body">
            <table class="bbg-tbl dt-mtx"><thead><tr><th>Base</th>${mtxHead}</tr></thead><tbody>${mtxBody}</tbody></table>
          </div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Mesa Cripto &amp; Liquidez Câmbio</div><button type="button" class="pbtn" data-fn="CRIPTO">Abrir CRIPTO →</button></div>
          <div class="pane-body">
            <div class="card-grid">
              <div class="kpi-card"><div class="kpi-lbl">BTC / USDT (Binance)</div><div class="kpi-val amb">${btc?.px != null ? 'US$ ' + fmtN(btc.px, 2) : '—'}</div><div class="kpi-sub ${clsChg(btc?.d1)}">${btc?.d1 != null ? fmtPct(btc.d1, 2) : 'Conectando…'}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">ETH / USDT (Binance)</div><div class="kpi-val">${eth?.px != null ? 'US$ ' + fmtN(eth.px, 2) : '—'}</div><div class="kpi-sub ${clsChg(eth?.d1)}">${eth?.d1 != null ? fmtPct(eth.d1, 2) : 'Conectando…'}</div></div>
            </div>
          </div>
        </section>
      </div>
    </div>`;
  }

  function renderWbDesktop() {
    const snap = getUnifiedSnapshot();
    const mf = state.cache.macroFiscal || {};
    const arc = state.cache.arcaboucoFiscal || {};
    const termFisc = arc?.termometro_fiscal || mf?.termometro_fiscal || {};
    const liq = mf.liquidez_sistemica || {};
    const cotRows = extractMarketRows('br', 'us', 'fx', 'cri');
    const qIdx = buildQuoteIndex(cotRows);

    const u10 = fredFallbackQuote('US10Y') || qIdx.get('US10Y') || qIdx.get('TVC:US10Y');
    const u02 = fredFallbackQuote('US02Y') || qIdx.get('US02Y') || qIdx.get('TVC:US02Y');
    const dxy = qIdx.get('DXY') || qIdx.get('TVC:DXY');
    const brl = qIdx.get('USDBRL') || qIdx.get('FX_IDC:USDBRL');
    const vix = qIdx.get('VIX') || qIdx.get('TVC:VIX');
    const u10Px = num(u10?.px ?? u10?.preco);
    const u02Px = num(u02?.px ?? u02?.preco);
    const spreadEua = (u10Px != null && u02Px != null) ? (u10Px - u02Px) : null;

    const selicVal = num(snap?.brasil?.selic?.valor ?? mf.brasil?.selic_meta?.valor);
    const ipcaVal = num(snap?.brasil?.ipca12m?.valor ?? mf.brasil?.ipca_12m?.valor);
    const juroRealBr = (selicVal != null && ipcaVal != null) ? (((1 + selicVal / 100) / (1 + ipcaVal / 100) - 1) * 100) : null;
    const carryBrUs = (selicVal != null && u10Px != null) ? (selicVal - u10Px) : null;

    let liqItens = Array.isArray(liq.itens) && liq.itens.length ? liq.itens.slice(0, 10) : [];
    if (!liqItens.length) {
      const auto = [];
      if (u10Px != null) auto.push({ nome: 'Treasury 10 Anos (US10Y)', valor_txt: fmtN(u10Px, 2) + '%', status: u10Px >= 4.5 ? 'atencao' : 'normal' });
      if (u02Px != null) auto.push({ nome: 'Treasury 2 Anos (US02Y)', valor_txt: fmtN(u02Px, 2) + '%', status: u02Px >= 4.5 ? 'atencao' : 'normal' });
      if (spreadEua != null) auto.push({ nome: 'Inclinação Curva EUA (10Y − 2Y)', valor_txt: (spreadEua > 0 ? '+' : '') + fmtN(spreadEua, 2) + ' p.p.', status: spreadEua < 0 ? 'estresse' : 'normal' });
      if (num(dxy?.px ?? dxy?.preco) != null) {
        const dv = num(dxy?.px ?? dxy?.preco);
        auto.push({ nome: 'Índice Dólar Global (DXY)', valor_txt: fmtN(dv, 2), status: dv >= 106 ? 'estresse' : (dv >= 103 ? 'atencao' : 'normal') });
      }
      if (num(brl?.px ?? brl?.preco) != null) {
        const bv = num(brl?.px ?? brl?.preco);
        auto.push({ nome: 'Câmbio USD/BRL', valor_txt: 'R$ ' + fmtN(bv, 3), status: bv >= 6.0 ? 'estresse' : (bv >= 5.6 ? 'atencao' : 'normal') });
      }
      if (num(vix?.px ?? vix?.preco) != null) {
        const vv = num(vix?.px ?? vix?.preco);
        auto.push({ nome: 'Volatilidade Implícita (VIX)', valor_txt: fmtN(vv, 2), status: vv >= 25 ? 'estresse' : (vv >= 18 ? 'atencao' : 'normal') });
      }
      if (selicVal != null) auto.push({ nome: 'Selic Meta (BCB)', valor_txt: fmtN(selicVal, 2) + '% a.a.', status: selicVal >= 13 ? 'atencao' : 'normal' });
      if (juroRealBr != null) auto.push({ nome: 'Juro Real Ex-Post Brasil', valor_txt: fmtN(juroRealBr, 2) + '% a.a.', status: juroRealBr >= 8 ? 'atencao' : 'normal' });
      if (num(termFisc?.score) != null) {
        const fs = num(termFisc.score);
        auto.push({ nome: 'Termômetro Fiscal BR', valor_txt: Math.round(fs) + '/100', status: fs >= 70 ? 'estresse' : (fs >= 50 ? 'atencao' : 'normal') });
      }
      liqItens = auto;
    }
    const liqRows = liqItens.map((it) => `<tr>
      <td class="tk">${E(it.nome || it.titulo || it.id || '—')}</td>
      <td class="num">${E(it.valor_txt || (it.valor != null ? fmtN(it.valor, 2) : '—'))}</td>
      <td><span class="tag-pill ${it.status === 'estresse' ? 'err' : (it.status === 'atencao' ? 'amb' : 'ok')}">${E(String(it.status || 'normal').toUpperCase())}</span></td>
    </tr>`).join('');

    return `<div class="dt-desk-grid" style="grid-template-columns:54% 1fr">
      <div class="dt-desk-col">
        <section class="pane dt-pane-grow">
          <div class="pane-hd"><div class="pane-title">WB · Títulos Mundiais &amp; Juros Soberanos</div><button type="button" class="pbtn" data-fn="COPOM">Abrir COPOM →</button></div>
          <div class="pane-body">${renderWbTable()}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Liquidez &amp; Risco Sistêmico (FRED / BCB)</div><span class="pane-badge">${E(String(liq.nivel_geral || (spreadEua != null && spreadEua < 0 ? 'Atenção' : 'Monitorado')).toUpperCase())}</span></div>
          <div class="pane-body">
            <div class="card-grid" style="margin-bottom:8px">
              <div class="kpi-card"><div class="kpi-lbl">US10Y − US02Y</div><div class="kpi-val ${clsChg(spreadEua)}">${spreadEua != null ? (spreadEua > 0 ? '+' : '') + fmtN(spreadEua, 2) + ' p.p.' : (u10Px != null ? fmtN(u10Px, 2) + '% (10Y)' : '—')}</div><div class="kpi-sub">Inclinação Curva EUA</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Selic · Carry BR−EUA</div><div class="kpi-val amb">${selicVal != null ? fmtN(selicVal, 2) + '%' : '—'}</div><div class="kpi-sub">${carryBrUs != null ? 'Carry +' + fmtN(carryBrUs, 2) + ' p.p.' : 'IPCA: ' + (ipcaVal != null ? fmtN(ipcaVal, 2) + '%' : '—')}</div></div>
            </div>
            <table class="bbg-tbl"><thead><tr><th>Indicador de Liquidez</th><th class="num">Leitura</th><th>Estado</th></tr></thead><tbody>${liqRows || '<tr><td colspan="3" class="empty-msg">Sem indicadores disponíveis.</td></tr>'}</tbody></table>
          </div>
        </section>
      </div>
    </div>`;
  }

  function renderEcoDesktop() {
    const ds = state.cache.dadosSaiu || {};
    const dsItens = Array.isArray(ds.itens) ? ds.itens.slice(0, 10) : [];
    const dsRows = dsItens.map((it) => `<tr>
      <td class="tk">${E(it.p || '')} · ${E(it.t || it.orig || '—')}</td>
      <td class="num amb">${E(it.atual ?? it.v ?? '—')}</td>
      <td class="num mut">${E(it.prev ?? it.previsao ?? '—')}</td>
      <td class="num mut">${E(it.ant ?? it.anterior ?? '—')}</td>
    </tr>`).join('');

    const cvmObj = state.cache.cvmReleases?.itens || {};
    const cvmList = Object.keys(cvmObj).slice(0, 8).map((tk) => {
      const rel = Array.isArray(cvmObj[tk]?.releases) ? cvmObj[tk].releases[0] : cvmObj[tk];
      return `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(tk)}">${E(tk)}</button></td><td>${E(rel?.titulo || rel?.ref || 'Release CVM')}</td><td class="num">${E(rel?.data || '—')}</td></tr>`;
    }).join('');

    const secObj = state.cache.secFund?.tickers || {};
    const secList = Object.keys(secObj).slice(0, 6).map((tk) => {
      const it = secObj[tk] || {};
      const ult = Array.isArray(it.serie_receita) && it.serie_receita.length ? it.serie_receita[it.serie_receita.length - 1] : null;
      return `<tr><td class="tk">${E(tk)}</td><td>${E(it.sic_descricao || 'SEC')}</td><td class="num">${ult?.fim ? E(ult.fim) : '—'}</td></tr>`;
    }).join('');

    return `<div class="dt-desk-grid" style="grid-template-columns:50% 1fr">
      <div class="dt-desk-col">
        <section class="pane dt-pane-grow">
          <div class="pane-hd"><div class="pane-title">ECO · Agenda Econômica Global</div></div>
          <div class="pane-body">${renderEcoHtml()}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Saiu o Dado · Leituras &amp; Surpresas</div><span class="pane-badge">${dsItens.length} recentes</span></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Indicador</th><th class="num">Atual</th><th class="num">Prev.</th><th class="num">Ant.</th></tr></thead><tbody>${dsRows || '<tr><td colspan="4" class="empty-msg">Carregando leituras…</td></tr>'}</tbody></table></div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Balanços B3 (CVM) &amp; EUA (SEC)</div></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ticker</th><th>Release / Setor</th><th class="num">Data</th></tr></thead><tbody>${cvmList}${secList}</tbody></table></div>
        </section>
      </div>
    </div>`;
  }

  function renderCriptoDesktop() {
    const cotRows = extractMarketRows('cri');
    const bySym = buildQuoteIndex(cotRows);
    const liveStats = [];
    const rowsHtml = CRIPTO_LIST.map((c) => {
      const live = state.cache.liveCripto?.[c.sym] || {};
      const q = bySym.get(c.tk) || bySym.get(c.sym) || {};
      const px = num(live.px ?? q.px ?? q.preco);
      const d1 = num(live.d1 ?? q.d1 ?? q.var);
      const hi = num(live.hi);
      const lo = num(live.lo);
      const src = live.fonte || q.fonte || 'Binance';
      const ampPct = (hi != null && lo != null && lo > 0) ? ((hi - lo) / lo) * 100 : null;
      const posRange = (px != null && hi != null && lo != null && hi > lo) ? ((px - lo) / (hi - lo)) * 100 : null;
      liveStats.push({ tk: c.tk, nm: c.nm, px, d1, ampPct, posRange });
      const fRow = tickRowCls(c.tk, px);
      const fCell = tickCellCls(c.tk, px);
      return `<tr class="row-click ${fRow}" data-open-tk="${E(c.tk)}">
        <td class="tk">${E(c.tk)}</td>
        <td>${E(c.nm)}</td>
        <td class="num amb ${fCell}">${px != null ? 'US$ ' + fmtN(px, c.dec) : '—'}</td>
        <td class="num ${clsChg(d1)} ${fCell}">${d1 != null ? fmtPct(d1, 2) : '—'}</td>
        <td class="num mut">${hi != null && lo != null ? fmtN(lo, c.dec) + ' / ' + fmtN(hi, c.dec) : '—'}</td>
        <td class="num mut">${E(src)}</td>
      </tr>`;
    }).join('');

    const ativo = state.criptoAtivo || 'BTC';
    const mesa = state.cache.cripto?.[ativo] || {};
    const oiEntries = mesa.oiAtual && typeof mesa.oiAtual === 'object' ? Object.entries(mesa.oiAtual) : [];
    const oiTotal = oiEntries.reduce((acc, [, v]) => acc + (Number(v) || 0), 0);
    const fundArr = Array.isArray(mesa.funding) ? mesa.funding : [];
    const fundRates = fundArr.map((f) => num(f.atual)).filter((v) => v != null);
    const fundAvg8h = fundRates.length ? (fundRates.reduce((a, b) => a + b, 0) / fundRates.length) * 100 : null;
    const fundAnn = fundAvg8h != null ? fundAvg8h * 3 * 365 : null;
    const cons = state.cache.consensoBtc || {};
    const sent = state.cache.sentimento?.cripto || {};
    const sentVal = num(sent.valor ?? sent.score ?? sent.v);

    const btcStat = liveStats.find((s) => s.tk === 'BTC');
    const ethStat = liveStats.find((s) => s.tk === 'ETH');
    const ethBtc = (btcStat?.px && ethStat?.px) ? (ethStat.px / btcStat.px) : null;
    const comVar = liveStats.filter((s) => s.d1 != null);
    const emAlta = comVar.filter((s) => s.d1 > 0).length;
    const lider = comVar.slice().sort((a, b) => b.d1 - a.d1)[0];
    const lanterna = comVar.slice().sort((a, b) => a.d1 - b.d1)[0];
    const ampMedia = liveStats.filter((s) => s.ampPct != null);
    const ampMedVal = ampMedia.length ? ampMedia.reduce((a, b) => a + b.ampPct, 0) / ampMedia.length : null;
    const regimeTxt = fundAvg8h != null
      ? (fundAvg8h > 0.015 ? 'Alavancagem Long Alta' : (fundAvg8h < -0.005 ? 'Risco de Short Squeeze' : 'Derivativos Equilibrados'))
      : 'Monitorando';

    const topMovers = liveStats
      .filter((s) => s.d1 != null)
      .sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1))
      .slice(0, 6);

    return `<div class="dt-desk-grid" style="grid-template-columns:52% 1fr">
      <div class="dt-desk-col">
        <section class="pane dt-pane-grow">
          <div class="pane-hd">
            <div class="pane-title">CRIPTO · Tempo Real (16 Pares · Binance WS)</div>
            <span class="pane-badge">${state.cache.liveSources.binance ? '● Binance WS Ativo' : 'Binance REST'}</span>
          </div>
          <div class="pane-body">
            <table class="bbg-tbl"><thead><tr><th>Ticker</th><th>Ativo</th><th class="num">Preço (USD)</th><th class="num">24h%</th><th class="num">Mín / Máx 24h</th><th class="num">Fonte</th></tr></thead><tbody>${rowsHtml}</tbody></table>
          </div>
        </section>
      </div>
      <div class="dt-desk-col">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd">
            <div class="pane-title">Mesa Cripto · ${E(ativo)} (OI, Funding &amp; Alavancagem)</div>
            <div class="pane-tools">
              <button type="button" class="pbtn${ativo === 'BTC' ? ' on' : ''}" data-cripto-ativo="BTC">BTC</button>
              <button type="button" class="pbtn${ativo === 'ETH' ? ' on' : ''}" data-cripto-ativo="ETH">ETH</button>
            </div>
          </div>
          <div class="pane-body">
            <div class="card-grid" style="margin-bottom:8px">
              <div class="kpi-card"><div class="kpi-lbl">OI Total (${oiEntries.length} bolsas)</div><div class="kpi-val amb">${oiTotal > 0 ? 'US$ ' + fmtN(oiTotal / 1e9, 2) + ' bi' : '—'}</div><div class="kpi-sub">${E(regimeTxt)}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Funding Médio 8h</div><div class="kpi-val ${clsChg(fundAvg8h)}">${fundAvg8h != null ? fmtPct(fundAvg8h, 4) : '—'}</div><div class="kpi-sub">Anual: ${fundAnn != null ? fmtPct(fundAnn, 1) : '—'}</div></div>
              ${oiEntries.map(([ex, val]) => `<div class="kpi-card"><div class="kpi-lbl">OI · ${E(ex)}</div><div class="kpi-val">US$ ${fmtN(Number(val) / 1e9, 2)} bi</div><div class="kpi-sub">${oiTotal > 0 ? fmtN((Number(val) / oiTotal) * 100, 1) + '% share' : ''}</div></div>`).join('')}
            </div>
            <table class="bbg-tbl"><thead><tr><th>Exchange</th><th class="num">Funding 8h</th><th class="num">Anualizado</th><th>Leitura</th></tr></thead><tbody>
              ${fundArr.map((f) => {
                const rate = num(f.atual);
                const pct8 = rate != null ? rate * 100 : null;
                const ann = pct8 != null ? pct8 * 3 * 365 : null;
                const pos = pct8 == null ? '—' : (pct8 > 0.01 ? 'Longs pagam' : (pct8 < 0 ? 'Shorts pagam' : 'Neutro'));
                return `<tr><td class="tk">${E(f.ex || '—')}</td><td class="num ${clsChg(pct8)}">${pct8 != null ? fmtPct(pct8, 4) : '—'}</td><td class="num ${clsChg(ann)}">${ann != null ? fmtPct(ann, 1) : '—'}</td><td class="mut">${E(pos)}</td></tr>`;
              }).join('') || '<tr><td colspan="4" class="empty-msg">Carregando derivativos cripto…</td></tr>'}
            </tbody></table>
          </div>
        </section>
        <section class="pane dt-pc-only" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Amplitude, Força Relativa &amp; Regime (16 Pares)</div><span class="pane-badge">${emAlta}/${comVar.length} em alta</span></div>
          <div class="pane-body">
            <div class="card-grid" style="margin-bottom:8px">
              <div class="kpi-card"><div class="kpi-lbl">Sentimento Cripto</div><div class="kpi-val ${sentVal != null ? (sentVal <= 25 ? 'dn' : sentVal >= 70 ? 'up' : 'amb') : 'flat'}">${sentVal != null ? Math.round(sentVal) + '/100' : '—'}</div><div class="kpi-sub">${E(sent.rotulo || (sentVal != null ? (sentVal <= 25 ? 'Medo Extremo' : sentVal <= 45 ? 'Medo' : sentVal <= 55 ? 'Neutro' : 'Ganância') : 'Cobertura ' + (cons.cripto_cobertos ?? '—')))}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Ratio ETH / BTC</div><div class="kpi-val">${ethBtc != null ? fmtN(ethBtc, 5) : '—'}</div><div class="kpi-sub">Amp. média 24h: ${ampMedVal != null ? fmtN(ampMedVal, 1) + '%' : '—'}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Líder 24h</div><div class="kpi-val up">${lider ? E(lider.tk) + ' ' + fmtPct(lider.d1, 2) : '—'}</div><div class="kpi-sub">Pior: ${lanterna ? E(lanterna.tk) + ' ' + fmtPct(lanterna.d1, 2) : '—'}</div></div>
            </div>
            <table class="bbg-tbl"><thead><tr><th>Maior Mov.</th><th class="num">24h%</th><th class="num">Range 24h</th><th class="num">Pos. no Range</th></tr></thead><tbody>
              ${topMovers.map((m) => `<tr class="row-click" data-open-tk="${E(m.tk)}"><td class="tk">${E(m.tk)}</td><td class="num ${clsChg(m.d1)}">${fmtPct(m.d1, 2)}</td><td class="num mut">${m.ampPct != null ? fmtN(m.ampPct, 1) + '%' : '—'}</td><td class="num ${m.posRange != null ? (m.posRange >= 70 ? 'up' : m.posRange <= 30 ? 'dn' : 'amb') : 'mut'}">${m.posRange != null ? Math.round(m.posRange) + '%' : '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-msg">Aguardando pares Binance…</td></tr>'}
            </tbody></table>
          </div>
        </section>
      </div>
    </div>`;
  }

  function renderWorkspace() {
    if (activeSplitterCleanup) activeSplitterCleanup();
    const ws = doc.getElementById('bbg-workspace');
    if (!ws) return;
    state.cache.renderSeq = (state.cache.renderSeq || 0) + 1;

    // Marca tecla ativa
    doc.querySelectorAll('#bbg-fn-bar .bk').forEach((b) => {
      b.classList.toggle('active', b.dataset.fn === state.fn);
    });
    doc.querySelectorAll('#bbg-quick-tickers .bbg-qt').forEach((b) => {
      b.classList.toggle('on', b.dataset.tk === state.tk);
    });

    if (state.fn === 'GIP') {
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-gip-l">${renderGipPanelHtml()}</div>
        <div class="gutter gutter-h" id="gt-gip-h" title="Arraste para redimensionar (duplo clique restaura)"></div>
        <div class="split-pane" id="sp-gip-r">
          <div class="split-v">
            <div class="split-pane" id="sp-gip-rt">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">WMAP · Mapa Mundial Macro</div><div class="pane-tools"><button type="button" class="pbtn" data-fn="MAPA">Tela cheia</button></div></div>
                <div class="pane-body">${renderMapHtml(false)}</div>
              </section>
            </div>
            <div class="gutter gutter-v" id="gt-gip-rv" title="Arraste para redimensionar (duplo clique restaura)"></div>
            <div class="split-pane" id="sp-gip-rb">
              <section class="pane">
                <div class="pane-hd">
                  <div class="pane-title">MONITOR GLOBAL</div>
                  <div class="pane-tools">
                    <button type="button" class="pbtn${state.monTab === 'WEI' ? ' on' : ''}" data-montab="WEI">WEI</button>
                    <button type="button" class="pbtn${state.monTab === 'CMDS' ? ' on' : ''}" data-montab="CMDS">CMDS</button>
                    <button type="button" class="pbtn${state.monTab === 'WCRS' ? ' on' : ''}" data-montab="WCRS">WCRS</button>
                    <button type="button" class="pbtn${state.monTab === 'NEWS' ? ' on' : ''}" data-montab="NEWS">NEWS</button>
                  </div>
                </div>
                <div class="pane-body">${state.monTab === 'CMDS' ? renderCmdsTable() : state.monTab === 'WCRS' ? renderWcrsTable() : state.monTab === 'NEWS' ? renderNewsHtml() : renderWeiTable(true)}</div>
              </section>
            </div>
          </div>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-gip-h'), doc.getElementById('sp-gip-l'), doc.getElementById('sp-gip-r'), 'gip_h', 'h', 35, 82);
      attachSplitter(doc.getElementById('gt-gip-rv'), doc.getElementById('sp-gip-rt'), doc.getElementById('sp-gip-rb'), 'gip_rv', 'v', 25, 78);
      bindGipMouse();
      paintGipCanvas();
      return;
    }

    if (state.fn === 'HS') {
      const st = state.hsData?.stats;
      const statsHtml = st ? `
        <div class="hs-stat-r"><span>Último</span><b class="amb">${fmtN(st.last, 4)}</b></div>
        <div class="hs-stat-r"><span>Média</span><b>${fmtN(st.mean, 4)}</b></div>
        <div class="hs-stat-r"><span>Fora média</span><b class="${clsChg(st.diff)}">${fmtN(st.diff, 4)}</b></div>
        <div class="hs-stat-r"><span>Mediana</span><b>${fmtN(st.med, 4)}</b></div>
        <div class="hs-stat-r"><span>DesvPdr</span><b>${fmtN(st.std, 4)}</b></div>
        <div class="hs-stat-r"><span>DsvPd de média</span><b class="${clsChg(st.z)}">${st.z != null ? fmtN(st.z, 2) + 'σ' : '— (amostra)'}</b></div>
        <div class="hs-stat-r"><span>Percentil</span><b>${fmtN(st.pct, 1)}%</b></div>
        <div class="hs-stat-r"><span>Alta</span><b class="up">${fmtN(st.hi.sp, 4)}</b></div>
        <div class="hs-stat-r"><span>Baixa</span><b class="dn">${fmtN(st.lo.sp, 4)}</b></div>` : '<div class="empty-msg">Calculando spread…</div>';

      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-hs-l">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">HS · Análise de Spread <span class="pane-badge">${E(state.hsA)} ${E(state.hsOp)} ${E(state.hsB)}</span></div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-hs-preset="US10Y|US02Y|-">US10Y-2Y</button>
                <button type="button" class="pbtn" data-hs-preset="IBOV|USDBRL|/">IBOV/USD</button>
                <button type="button" class="pbtn" data-hs-preset="PETR4|VALE3|/">PETR4/VALE3</button>
                <button type="button" class="pbtn" data-hs-preset="SPX|DXY|/">SPX/DXY</button>
              </div>
            </div>
            <div class="hs-bar">
              <span>Cmp</span><input class="hs-inp" id="hs-inp-a" value="${E(state.hsA)}">
              <select class="hs-select" id="hs-sel-op"><option value="-"${state.hsOp === '-' ? ' selected' : ''}>- (Diferença)</option><option value="/"${state.hsOp === '/' ? ' selected' : ''}>/ (Razão)</option></select>
              <span>Vnd</span><input class="hs-inp" id="hs-inp-b" value="${E(state.hsB)}">
              <button type="button" class="pbtn on" id="hs-run-btn">Calcular</button>
              ${['6M', '1A', '5A', '10A', '20A'].map((p) => `<button type="button" class="pbtn${state.hsPer === p ? ' on' : ''}" data-hs-per="${p}">${p}</button>`).join('')}
            </div>
            <div class="hs-grid">
              <div class="hs-charts">
                <div class="hs-top-c"><canvas id="hs-top-canvas"></canvas></div>
                <div class="hs-bot-c"><canvas id="hs-bot-canvas"></canvas></div>
              </div>
              <div class="hs-side">
                <div class="hs-stats"><div class="hs-stats-title">Resumo de Spread</div>${statsHtml}</div>
                <div class="hs-hist"><canvas id="hs-hist-canvas"></canvas></div>
              </div>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-hs-h"></div>
        <div class="split-pane" id="sp-hs-r">
          <div class="split-v">
            <div class="split-pane" id="sp-hs-rt">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">TOP · Notícias Mesa &amp; Wire</div></div>
                <div class="pane-body">${renderNewsHtml()}</div>
              </section>
            </div>
            <div class="gutter gutter-v" id="gt-hs-rv"></div>
            <div class="split-pane" id="sp-hs-rb">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">ECO · Agenda Econômica</div></div>
                <div class="pane-body">${renderEcoHtml()}</div>
              </section>
            </div>
          </div>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-hs-h'), doc.getElementById('sp-hs-l'), doc.getElementById('sp-hs-r'), 'hs_h', 'h', 40, 82);
      attachSplitter(doc.getElementById('gt-hs-rv'), doc.getElementById('sp-hs-rt'), doc.getElementById('sp-hs-rb'), 'hs_rv', 'v', 25, 78);
      paintHsCanvases();
      return;
    }

    if (state.fn === 'LAUNCHPAD') {
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-lp-l">
          <div class="split-v">
            <div class="split-pane" id="sp-lp-lt">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">WEI · Índices de Ações Mundiais</div><button type="button" class="pbtn" data-fn="WEI">Expandir</button></div>
                <div class="pane-body">${renderWeiTable(false)}</div>
              </section>
            </div>
            <div class="gutter gutter-v" id="gt-lp-lv"></div>
            <div class="split-pane" id="sp-lp-lb">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">WCRS · Moedas Globais</div><button type="button" class="pbtn" data-fn="WCRS">Expandir</button></div>
                <div class="pane-body">${renderWcrsTable()}</div>
              </section>
            </div>
          </div>
        </div>
        <div class="gutter gutter-h" id="gt-lp-h"></div>
        <div class="split-pane" id="sp-lp-r">
          <div class="split-v">
            <div class="split-pane" id="sp-lp-rt">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">CMDS · Commodities Globais</div><button type="button" class="pbtn" data-fn="CMDS">Expandir</button></div>
                <div class="pane-body">${renderCmdsTable()}</div>
              </section>
            </div>
            <div class="gutter gutter-v" id="gt-lp-rv"></div>
            <div class="split-pane" id="sp-lp-rb">
              <section class="pane">
                <div class="pane-hd"><div class="pane-title">WB · Juros Mundiais &amp; Macro</div><button type="button" class="pbtn" data-fn="MAPA">Mapa ↗</button></div>
                <div class="pane-body">${renderWbTable()}</div>
              </section>
            </div>
          </div>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-lp-h'), doc.getElementById('sp-lp-l'), doc.getElementById('sp-lp-r'), 'lp_h', 'h', 25, 75);
      attachSplitter(doc.getElementById('gt-lp-lv'), doc.getElementById('sp-lp-lt'), doc.getElementById('sp-lp-lb'), 'lp_lv', 'v', 25, 75);
      attachSplitter(doc.getElementById('gt-lp-rv'), doc.getElementById('sp-lp-rt'), doc.getElementById('sp-lp-rb'), 'lp_rv', 'v', 25, 75);
      return;
    }

    if (state.fn === 'MAPA') {
      const mModo = state.mapaModo || 'macro';
      const swHtml = `<div style="flex:0 0 auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 8px;background:#0c121b;border-bottom:1px solid #223045;width:100%;box-sizing:border-box">
        <button type="button" class="pbtn ${mModo === 'macro' ? 'on' : ''}" data-mapa-switch="macro" style="height:24px;padding:0 10px;line-height:22px;flex:0 0 auto">🌍 Mapa Macro (WMAP)</button>
        <button type="button" class="pbtn ${mModo === 'rotas' ? 'on' : ''}" data-mapa-switch="rotas" style="height:24px;padding:0 10px;line-height:22px;flex:0 0 auto">🚢 Rotas, Portos &amp; Clima</button>
      </div>`;
      if (mModo === 'rotas') {
        ws.innerHTML = `<div style="display:flex;flex-direction:column;width:100%;height:100%;min-height:0;min-width:0">${swHtml}<section class="pane" style="flex:1;min-height:0;display:flex;flex-direction:column"><div id="rc1602-mount" class="pane-body" style="flex:1;overflow:auto"></div></section></div>`;
        const el = doc.getElementById('rc1602-mount');
        if (el && root.DiarioRotasClima) root.DiarioRotasClima.mount(el);
        else if (el) el.innerHTML = '<div style="padding:18px;color:#94a3b8">Módulo de Rotas, Portos & Clima carregando…</div>';
        return;
      }
      ws.innerHTML = `<div style="display:flex;flex-direction:column;width:100%;height:100%;min-height:0;min-width:0">${swHtml}<div class="split-h" style="flex:1;min-height:0;width:100%">
        <div class="split-pane" id="sp-mp-l">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">WMAP · Mapa Mundial Macro Interativo</div><span class="pane-badge">BIS · FMI · Eurostat</span></div>
            <div class="pane-body">${renderMapHtml(true)}</div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-mp-h"></div>
        <div class="split-pane" id="sp-mp-r">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">WB · Comparativo Global de Juros</div></div>
            <div class="pane-body">${renderWbTable()}</div>
          </section>
        </div>
      </div></div>`;
      attachSplitter(doc.getElementById('gt-mp-h'), doc.getElementById('sp-mp-l'), doc.getElementById('sp-mp-r'), 'mapa_h', 'h', 40, 82);
      return;
    }

    if (state.fn === 'COPOM') {
      const juros = state.cache.juros || {};
      const focus = state.cache.focusIpca || {};
      const fiscal = state.cache.macroFiscal || {};
      const arcabouco = state.cache.arcaboucoFiscal || {};
      const snap = getUnifiedSnapshot();
      const selicVal = num(snap?.brasil?.selic?.valor ?? juros.selic?.v ?? juros.selic?.valor ?? juros.selic ?? fiscal?.brasil?.selic_meta?.valor);
      const curva = Array.isArray(juros.curva) ? juros.curva : [];
      const curvaRows = curva.map((c) => {
        const lbl = c.rotulo ? `${c.rotulo}${c.cod ? ' · ' + c.cod : ''}` : (c.nome || c.venc || c.contrato || '');
        const vp = num(c.var_pb ?? c.var ?? c.d1);
        const vpTxt = vp != null ? `${vp > 0 ? '+' : ''}${fmtN(vp, 1)} pb` : '—';
        return `<tr><td class="tk">${E(lbl)}</td><td class="num amb">${fmtN(c.taxa ?? c.v ?? c.valor, 2)}%</td><td class="num ${clsChg(vp)}">${E(vpTxt)}</td></tr>`;
      }).join('');
      const term = arcabouco?.termometro_fiscal || fiscal?.termometro_fiscal;
      const focusDt = focus.gerado || focus.atualizadoEm || '';
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" style="flex:0 0 60%">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">COPOM / WIRP · Curva DI Futuro &amp; Selic</div><span class="pane-badge">Selic: ${selicVal != null ? fmtN(selicVal, 2) + '%' : '—'}</span></div>
            <div class="pane-body no-scroll">
              <div style="flex:1;min-height:220px;position:relative"><canvas id="copom-canvas" style="width:100%;height:100%;display:block"></canvas></div>
              <div style="max-height:220px;overflow:auto;border-top:1px solid var(--line-hi)">
                <table class="bbg-tbl"><thead><tr><th>Vencimento DI</th><th class="num">Taxa Implícita</th><th class="num">Var (pb)</th></tr></thead><tbody>${curvaRows || '<tr><td colspan="3" class="empty-msg">Carregando curva DI…</td></tr>'}</tbody></table>
              </div>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h"></div>
        <div class="split-pane" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">Boletim Focus &amp; Termômetro Fiscal</div></div>
            <div class="pane-body">
              <div class="card-grid">
                <div class="kpi-card"><div class="kpi-lbl">Selic Meta</div><div class="kpi-val amb">${selicVal != null ? fmtN(selicVal, 2) + '%' : '—'}</div><div class="kpi-sub">Banco Central</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Termômetro Fiscal${arcabouco?.rtn_mudou ? ' · NOVO' : ''}</div><div class="kpi-val ${term?.score >= 60 ? 'dn' : 'amb'}">${term?.score != null ? term.score + '/100' : '—'}</div><div class="kpi-sub">${E(term?.faixa || 'Dívida & Primário')}</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Focus Atualizado</div><div class="kpi-val" style="font-size:13px">${E(focusDt ? String(focusDt).slice(0, 10) : '—')}</div><div class="kpi-sub">BCB Olinda</div></div>
              </div>
              ${(() => {
                const fSer = focus?.series || {};
                const fRows = ['2026', '2027', '2028'].map((yr) => {
                  const arr = Array.isArray(fSer[yr]) ? fSer[yr] : [];
                  const u = arr[arr.length - 1];
                  const p = arr.length > 1 ? arr[arr.length - 2] : null;
                  const v = num(u?.v ?? u?.valor ?? (Array.isArray(u) ? u[1] : null));
                  const pv = num(p?.v ?? p?.valor ?? (Array.isArray(p) ? p[1] : null));
                  const dlt = (v != null && pv != null) ? (v - pv) : null;
                  return v != null ? `<tr><td class="tk">IPCA Focus ${yr}</td><td class="num amb">${fmtN(v, 2)}%</td><td class="num ${clsChg(dlt != null ? -dlt : null)}">${dlt != null ? (dlt > 0 ? '+' : '') + fmtN(dlt, 2) + ' pp' : '—'}</td></tr>` : '';
                }).join('');
                return fRows ? `<div class="hs-stats-title" style="margin:8px 0 4px">Boletim Focus · Expectativa IPCA (3 anos)</div><table class="bbg-tbl"><thead><tr><th>Horizonte</th><th class="num">Mediana</th><th class="num">Var. Sem.</th></tr></thead><tbody>${fRows}</tbody></table>` : '';
              })()}
              ${Array.isArray(term?.componentes) && term.componentes.length ? `<div class="hs-stats-title" style="margin:10px 0 4px">Arcabouço Fiscal · 5 Pilares</div><table class="bbg-tbl"><thead><tr><th>Pilar</th><th>Dado</th><th class="num">Score</th></tr></thead><tbody>${term.componentes.map((c) => `<tr><td class="tk">${E(c.nome)}</td><td>${E(c.dado)}</td><td class="num ${num(c.score) >= 60 ? 'dn' : 'amb'}">${c.score != null ? c.score + '/100' : '—'}</td></tr>`).join('')}</tbody></table>` : ''}
              ${renderWbTable()}
            </div>
          </section>
        </div>
      </div>`;
      paintCopomCanvas();
      return;
    }

    if (state.fn === 'GEX') {
      ws.innerHTML = `<section class="pane" style="height:100%"><div class="pane-hd"><div class="pane-title">GEX · Vanna &amp; Charm (Fluxo de Dealers · Opções EUA)</div><div class="pane-tools"><button type="button" class="pbtn" data-fn="FLUXO">Fluxo B3/EWZ</button></div></div><div class="pane-body" id="bbg-gex-root" style="padding:10px;overflow:auto"></div></section>`;
      const el = ws.querySelector('#bbg-gex-root');
      if (el && root.DiarioGexFlow) root.DiarioGexFlow.mount(el);
      return;
    }

    if (state.fn === 'FLUXO') {
      const fl = state.cache.fluxo || {};
      const flUlt = fl.ultimo || {};
      const flLinhas = Array.isArray(fl.linhas) ? fl.linhas.slice(-15).reverse() : [];
      const ewz = state.cache.ewz || {};
      const ewzVol = ewz.vol || {};
      const ewzOps = Array.isArray(ewz.opcoes_tv?.contratos) ? ewz.opcoes_tv.contratos.slice(0, 12) : [];
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">FLUXO · Investidor Estrangeiro na B3 (R$ mi)</div><span class="pane-badge">${E(fl.sentido || 'B3')} · ${E(fl.dias_seguidos ?? '—')}d seguidos</span></div>
            <div class="pane-body">
              <div class="card-grid">
                <div class="kpi-card"><div class="kpi-lbl">Estrangeiro (Último · ${E(flUlt.d || flUlt.data || '—')})</div><div class="kpi-val ${clsChg(flUlt.est)}">${flUlt.est != null ? (flUlt.est > 0 ? '+' : '') + fmtN(flUlt.est, 1) + ' mi' : '—'}</div><div class="kpi-sub">B3 à vista</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Saldo no Mês</div><div class="kpi-val ${clsChg(fl.mes)}">${fl.mes != null ? (fl.mes > 0 ? '+' : '') + fmtN(fl.mes, 1) + ' mi' : '—'}</div><div class="kpi-sub">${E(fl.sequencia_dias || fl.dias_seguidos || '—')} pregões</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Institucional (Último)</div><div class="kpi-val ${clsChg(flUlt.inst)}">${flUlt.inst != null ? (flUlt.inst > 0 ? '+' : '') + fmtN(flUlt.inst, 1) + ' mi' : '—'}</div><div class="kpi-sub">Pessoa Física: ${flUlt.pf != null ? fmtN(flUlt.pf, 1) + ' mi' : '—'}</div></div>
              </div>
              <table class="bbg-tbl"><thead><tr><th>Pregão</th><th class="num">Estrangeiro</th><th class="num">Institucional</th><th class="num">Pessoa Física</th></tr></thead>
              <tbody>${flLinhas.map((l) => `<tr><td class="tk">${E(l.data)}</td><td class="num ${clsChg(l.est)}">${fmtN(l.est, 1)}</td><td class="num ${clsChg(l.inst)}">${fmtN(l.inst, 1)}</td><td class="num ${clsChg(l.pf)}">${fmtN(l.pf, 1)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-msg">Sem dados de fluxo.</td></tr>'}</tbody></table>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h"></div>
        <div class="split-pane" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">EWZ · Brasil em NY &amp; Cadeia OPRA</div><div class="pane-tools"><button type="button" class="pbtn on" data-fn="GEX">⚡ GEX · Vanna &amp; Charm</button></div><span class="pane-badge">${ewz.spot != null ? 'US$ ' + fmtN(ewz.spot, 2) : '—'}</span></div>
            <div class="pane-body">
              <div class="card-grid">
                <div class="kpi-card"><div class="kpi-lbl">EWZ Spot</div><div class="kpi-val amb">${ewz.spot != null ? 'US$ ' + fmtN(ewz.spot, 2) : '—'}</div><div class="kpi-sub">NYSE Arca</div></div>
                <div class="kpi-card"><div class="kpi-lbl">HV20 vs IV30</div><div class="kpi-val">${ewzVol.hv20 != null ? fmtN(ewzVol.hv20 * 100, 1) + '%' : '—'} / ${ewzVol.iv30 != null ? fmtN(ewzVol.iv30 * 100, 1) + '%' : '—'}</div><div class="kpi-sub">Volatilidade realizada × implícita</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Opções OPRA</div><div class="kpi-val amb">${ewz.opcoes_tv?.total ?? ewzOps.length ?? '—'}</div><div class="kpi-sub">Contratos monitorados</div></div>
              </div>
              ${ewzOps.length ? `<table class="bbg-tbl"><thead><tr><th>Vencimento</th><th>Tipo</th><th class="num">Strike</th><th class="num">Último</th><th class="num">IV</th></tr></thead><tbody>${ewzOps.map((o) => `<tr><td class="tk">${E(o.venc || o.exp || '')}</td><td>${E(o.tipo || o.side || '')}</td><td class="num">${fmtN(o.strike, 2)}</td><td class="num amb">${fmtN(o.last ?? o.preco, 2)}</td><td class="num">${o.iv != null ? fmtN(o.iv * 100, 1) + '%' : '—'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty-msg" style="padding:10px">Cadeia de opções EWZ sem contratos ativos no momento.</div>'}
              ${(() => {
                const serie = Array.isArray(fl.linhas) ? fl.linhas.slice(-15) : [];
                if (serie.length < 2) return '';
                let aEst = 0, aInst = 0, aPf = 0;
                const ptsEst = [], ptsInst = [], ptsPf = [];
                for (const l of serie) {
                  aEst += num(l.est) || 0; aInst += num(l.inst) || 0; aPf += num(l.pf) || 0;
                  ptsEst.push(aEst); ptsInst.push(aInst); ptsPf.push(aPf);
                }
                const allV = [...ptsEst, ...ptsInst, ...ptsPf, 0];
                const mn = Math.min(...allV), mx = Math.max(...allV), sp = Math.max(1, mx - mn);
                const x0 = 56, x1 = 445, yTop = 18, yBot = 158, h = yBot - yTop;
                const mapY = (v) => (yBot - ((v - mn) / sp) * h);
                const toPts = (arr) => arr.map((v, i) => `${(x0 + (i / (arr.length - 1)) * (x1 - x0)).toFixed(1)},${mapY(v).toFixed(1)}`).join(' ');
                const yZero = mapY(0).toFixed(1);
                const fmtK = (v) => (Math.abs(v) >= 1000 ? (v > 0 ? '+' : '') + fmtN(v / 1000, 1) + 'bi' : (v > 0 ? '+' : '') + fmtN(v, 0) + 'm');
                const dt0 = String(serie[0]?.data || serie[0]?.d || '').slice(5);
                const dtMid = String(serie[Math.floor(serie.length / 2)]?.data || serie[Math.floor(serie.length / 2)]?.d || '').slice(5);
                const dt1 = String(serie[serie.length - 1]?.data || serie[serie.length - 1]?.d || '').slice(5);
                return `<div class="dt-pc-only" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">
                  <div class="kpi-lbl" style="margin-bottom:6px">Fluxo Acumulado (${serie.length} pregões · R$): <span class="dn">● Estrangeiro ${fmtK(aEst)}</span> · <span class="up">● Institucional ${fmtK(aInst)}</span> · <span style="color:#60a5fa">● PF ${fmtK(aPf)}</span></div>
                  <svg viewBox="0 0 510 185" style="width:100%;height:195px;background:#070a0f;border:1px solid var(--line);border-radius:3px">
                    <line x1="${x0}" y1="${yTop}" x2="${x1}" y2="${yTop}" stroke="#1e293b" stroke-dasharray="2 3"/>
                    <line x1="${x0}" y1="${yBot}" x2="${x1}" y2="${yBot}" stroke="#1e293b" stroke-dasharray="2 3"/>
                    <line x1="${x0}" y1="${yZero}" x2="${x1}" y2="${yZero}" stroke="#64748b" stroke-width="1.2" stroke-dasharray="4 3"/>
                    <text x="${x0 - 6}" y="${yTop + 4}" text-anchor="end" fill="#94a3b8" font-size="9.5" font-family="monospace">${fmtK(mx)}</text>
                    <text x="${x0 - 6}" y="${Number(yZero) + 3}" text-anchor="end" fill="#cbd5e1" font-size="9.5" font-weight="700" font-family="monospace">0</text>
                    <text x="${x0 - 6}" y="${yBot + 3}" text-anchor="end" fill="#94a3b8" font-size="9.5" font-family="monospace">${fmtK(mn)}</text>
                    <polyline fill="none" stroke="#ff453a" stroke-width="2.3" points="${toPts(ptsEst)}"/>
                    <polyline fill="none" stroke="#00e676" stroke-width="2.1" points="${toPts(ptsInst)}"/>
                    <polyline fill="none" stroke="#60a5fa" stroke-width="1.9" points="${toPts(ptsPf)}"/>
                    <text x="${x1 + 5}" y="${mapY(aEst).toFixed(1)}" fill="#ff6961" font-size="9.5" font-weight="700" font-family="monospace" dominant-baseline="middle">EST ${fmtK(aEst)}</text>
                    <text x="${x1 + 5}" y="${mapY(aInst).toFixed(1)}" fill="#4ade80" font-size="9.5" font-weight="700" font-family="monospace" dominant-baseline="middle">INST ${fmtK(aInst)}</text>
                    <text x="${x1 + 5}" y="${mapY(aPf).toFixed(1)}" fill="#93c5fd" font-size="9.5" font-weight="700" font-family="monospace" dominant-baseline="middle">PF ${fmtK(aPf)}</text>
                    <text x="${x0}" y="176" text-anchor="start" fill="#94a3b8" font-size="9.5" font-family="monospace">${E(dt0)}</text>
                    <text x="${((x0 + x1) / 2).toFixed(0)}" y="176" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-family="monospace">${E(dtMid)}</text>
                    <text x="${x1}" y="176" text-anchor="end" fill="#94a3b8" font-size="9.5" font-family="monospace">${E(dt1)}</text>
                  </svg>
                </div>`;
              })()}
            </div>
          </section>
        </div>
      </div>`;
      return;
    }

    if (state.fn === 'PULSO') {
      const s = state.cache.sentimento || {};
      const fiscal = state.cache.macroFiscal || {};
      const arcabouco = state.cache.arcaboucoFiscal || {};
      const ext = state.cache.extremos || {};
      const fluxo = state.cache.fluxo || {};
      const ewz = state.cache.ewz || {};
      const term = arcabouco?.termometro_fiscal || fiscal?.termometro_fiscal;
      const b3 = num(s.b3?.valor ?? s.b3?.score ?? s.b3?.v ?? s.b3);
      const eua = num(s.eua?.valor ?? s.eua?.score ?? s.eua?.v ?? s.us);
      const cri = num(s.cripto?.valor ?? s.cripto?.score ?? s.cripto?.v ?? s.cri);
      const sparkSvg = (hist, stroke) => {
        const arr = Array.isArray(hist) ? hist.map((p) => Number(p.v ?? p.valor)).filter(Number.isFinite) : [];
        if (arr.length < 3) return '';
        const mn = Math.min(...arr), mx = Math.max(...arr), span = Math.max(1, mx - mn);
        const pts = arr.map((v, i) => `${((i / (arr.length - 1)) * 120).toFixed(1)},${(26 - ((v - mn) / span) * 22).toFixed(1)}`).join(' ');
        return `<svg viewBox="0 0 120 28" style="width:100%;height:26px;margin-top:4px;display:block"><polyline fill="none" stroke="${stroke}" stroke-width="1.6" points="${pts}"/></svg>`;
      };
      const gauge = (lbl, val, sub, customFaixa, invertColor, hist) => {
        const pct = val != null ? Math.max(2, Math.min(98, val)) : 50;
        const cls = val == null ? 'flat'
          : invertColor ? (val >= 76 ? 'dn' : val >= 51 ? 'amb' : 'up')
          : (val <= 25 ? 'dn' : val >= 75 ? 'up' : 'amb');
        const stroke = cls === 'dn' ? '#ff3b30' : cls === 'up' ? '#00e676' : '#f59e0b';
        const faixa = customFaixa || (val == null ? 'Indisponível' : val <= 25 ? 'Medo Extremo' : val <= 45 ? 'Medo' : val <= 55 ? 'Neutro' : val <= 75 ? 'Ganância' : 'Euforia');
        return `<div class="kpi-card">
          <div class="kpi-lbl">${E(lbl)}</div>
          <div class="kpi-val ${cls}">${val != null ? Math.round(val) + '/100' : '—'}</div>
          <div class="gauge-bar"><div class="gauge-pin" style="left:${pct}%"></div></div>
          ${sparkSvg(hist, stroke)}
          <div class="kpi-sub">${E(faixa)} ${sub ? '· ' + E(sub) : ''}</div>
        </div>`;
      };
      const pilares = Array.isArray(term?.componentes) ? term.componentes : [];
      const extList = Array.isArray(ext.indices) ? ext.indices : [];
      const extSel = extList.find((x) => x.id === state.extId) || extList[0] || null;
      const flLinhas = Array.isArray(fluxo.linhas) ? fluxo.linhas.slice(0, 8) : [];
      const flUlt = fluxo.ultimo || flLinhas[0] || null;
      const fmtMi = (v) => { const n = num(v); if (n === null) return '—'; return (n > 0 ? '+' : '') + 'R$ ' + fmtN(n, 0) + ' mi'; };

      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" style="flex:0 0 62%">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">PULSO · Sentimento Global, Estresse &amp; Fluxo</div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-fn="MAPA">Mapa Mundial</button>
                <button type="button" class="pbtn" data-fn="COPOM">Curva DI</button>
                <button type="button" class="pbtn" data-fn="ECO">Agenda ECO</button>
              </div>
            </div>
            <div class="pane-body">
              <div class="card-grid">
                ${gauge('Sentimento B3 (Brasil)', b3, '30d · Ibov/USD', s.b3?.rotulo, false, s.b3?.hist)}
                ${gauge('Medo & Ganância EUA', eua, '30d · CNN F&G', s.eua?.rotulo, false, s.eua?.hist)}
                ${gauge('Sentimento Cripto', cri, '30d · BTC/Alt', s.cripto?.rotulo, false, s.cripto?.hist)}
                ${gauge('Termômetro Fiscal BR', num(term?.score), `${term?.pilares_validos ?? 5}/${term?.total_pilares ?? 5} Pilares`, term?.faixa, true)}
              </div>
              ${extSel ? `<div style="padding:0 10px 10px;border-top:1px solid var(--line-hi)">
                <div class="hs-stats-title" style="margin:8px 0 6px">Termômetros Históricos de Estresse &amp; Capitulação (2017–hoje)</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
                  ${extList.map((x) => `<button type="button" class="pbtn${x.id === extSel.id ? ' on' : ''}" data-ext-id="${E(x.id)}">${E(x.categoria)} · ${fmtN(x.valor, 1)} (P${Math.round(x.percentil || 0)})</button>`).join('')}
                </div>
                <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px">
                  <b style="font-size:12px;color:var(--txt)">${E(extSel.titulo)}</b>
                  <span class="tag-pill amb">${fmtN(extSel.valor, 1)}${E(extSel.unidade || '')} · P${Math.round(extSel.percentil || 0)} · ${E(extSel.status?.rot || '')}</span>
                </div>
                <div style="height:190px;position:relative;border:1px solid var(--line-hi);border-radius:4px;overflow:hidden"><canvas id="extremos-canvas" style="width:100%;height:100%;display:block"></canvas></div>
                ${Array.isArray(extSel.texto) && extSel.texto[0] ? `<p style="font-size:11.5px;color:var(--txt-dim);margin:6px 0 0;line-height:1.45">${E(extSel.texto[0])}</p>` : ''}
              </div>` : ''}
              <div style="padding:8px 10px;border-top:1px solid var(--line-hi);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <span class="mut" style="font-size:11.5px">Fluxo Estrangeiro B3 (${E(flUlt?.d || 'Último')}: <b class="${clsChg(flUlt?.est)}">${fmtMi(flUlt?.est)}</b> · Mês: <b class="${clsChg(fluxo.mes)}">${fmtMi(fluxo.mes)}</b>) &amp; EWZ (${ewz.spot != null ? 'US$ ' + fmtN(ewz.spot, 2) : '—'})</span>
                <button type="button" class="pbtn" data-fn="FLUXO">Abrir Painel FLUXO →</button>
              </div>
              <div style="padding:0 10px 10px;border-top:1px solid var(--line-hi)">
                <div class="hs-stats-title" style="margin:8px 0 6px">Pilares do Termômetro Fiscal (Zero IA · BCB / Tesouro)</div>
                <table class="bbg-tbl"><thead><tr><th>Pilar</th><th class="num">Valor</th><th class="num">Nota</th><th>Leitura</th></tr></thead><tbody>${pilares.length ? pilares.map((c) => `<tr><td class="tk">${E(c.nome || c.id)}</td><td class="num">${E(c.dado ?? c.valorFmt ?? c.valor ?? '—')}</td><td class="num amb">${E(c.score ?? c.nota ?? '—')}</td><td class="flat">${E(c.faixa_pilar || c.leitura || c.status || '')}</td></tr>`).join('') : '<tr><td colspan="4" class="empty-msg">Sem pilares fiscais carregados.</td></tr>'}</tbody></table>
              </div>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h"></div>
        <div class="split-pane" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">Notícias &amp; Catalisadores do Dia</div></div>
            <div class="pane-body">${renderNewsHtml()}</div>
          </section>
        </div>
      </div>`;
      paintExtremosCanvas();
      return;
    }

    if (state.fn === 'FICHA') {
      const tk = normTicker(state.tk);
      const extras = lookupFicha(state.cache.fichasBr, tk);
      const fund = lookupFicha(state.cache.fundBr, tk);
      const fii = lookupFicha(state.cache.fiisBr, tk);
      const f = Object.assign({}, fii || {}, fund || {}, extras || {});
      const fmtBi = (v) => {
        const n = num(v);
        if (n === null) return null;
        if (Math.abs(n) >= 1e9) return 'R$ ' + fmtN(n / 1e9, 2) + ' bi';
        if (Math.abs(n) >= 1e6) return 'R$ ' + fmtN(n / 1e6, 1) + ' mi';
        return 'R$ ' + fmtN(n, 0);
      };
      const fmtValPct = (v) => { const n = num(v); return n === null ? null : fmtN(n, 2) + '%'; };
      const dyVal = f.dividend_yield ?? f.dy ?? f.DY;
      const pvpVal = f.pvp ?? f.p_vp ?? f.PVP;
      const evVal = f.ev_ebitda ?? f.evEbitda ?? f.evebitda;
      const mLiqVal = f.margem_liquida ?? f.margemLiq;
      const mBrutaVal = f.margem_bruta;
      const dlVal = f.div_liq_ebitda ?? f.divLiqEbitda ?? f.dlEbitda;
      const metricas = [
        ['Empresa', f.empresa || null],
        ['Setor / Seg.', f.setor || f.segmento || null],
        ['Valor de Mercado', fmtBi(f.valor_mercado_brl ?? f.valor_mercado)],
        ['P/L', num(f.pl ?? f.PL)],
        ['P/VP', num(pvpVal)],
        ['Dividend Yield', fmtValPct(dyVal)],
        ['ROE', fmtValPct(f.roe ?? f.ROE)],
        ['ROIC', fmtValPct(f.roic)],
        ['EV/EBITDA', num(evVal)],
        ['FCF Yield', fmtValPct(f.fcf_yield)],
        ['Margem Bruta', fmtValPct(mBrutaVal)],
        ['Margem Líq.', fmtValPct(mLiqVal)],
        ['Dív.Líq/EBITDA', num(dlVal)],
        ['Receita LTM (CVM)', fmtBi(f.ltm?.rec)],
        ['Free Float', fmtValPct(f.ff?.pct)],
        ['FFO Yield (FII)', fmtValPct(f.ffo_yield)],
        ['Cap Rate (FII)', fmtValPct(f.cap_rate)],
        ['Vacância (FII)', fmtValPct(f.vacancia)]
      ].filter(([, v]) => v !== null && v !== undefined && v !== '');

      const acionistas = Array.isArray(f.acionistas) ? f.acionistas.slice(0, 5) : [];
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-fc-l">${renderGipPanelHtml()}</div>
        <div class="gutter gutter-h" id="gt-fc-h"></div>
        <div class="split-pane" id="sp-fc-r">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">FICHA BLOOMBERG · ${E(tk)}</div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-hs-preset="${E(tk)}|IBOV|/">Spread vs IBOV</button>
                <button type="button" class="pbtn" data-fn="BIBLIOTECA">Biblioteca</button>
              </div>
            </div>
            <div class="pane-body">
              <div class="card-grid">
                ${metricas.length
                  ? metricas.map(([k, v]) => `<div class="kpi-card"><div class="kpi-lbl">${E(k)}</div><div class="kpi-val" style="font-size:14px">${typeof v === 'number' ? fmtN(v, 2) : E(v)}</div></div>`).join('')
                  : `<div class="kpi-card" style="grid-column:1/-1"><div class="kpi-lbl">Ativo ${E(tk)}</div><div class="kpi-sub">Sem múltiplos cadastrados para ${E(tk)} na base fundamentalista local (386 ações B3 e 220 FIIs). Use o gráfico GIP ao lado para análise técnica.</div></div>`}
              </div>
              ${acionistas.length ? `<div style="padding:0 10px 10px"><div class="hs-stats-title" style="margin:6px 0">Principais Acionistas (CVM FRE)</div><table class="bbg-tbl"><thead><tr><th>Acionista</th><th class="num">Part.%</th></tr></thead><tbody>${acionistas.map((a) => `<tr><td class="nm">${E(a.nome)}</td><td class="num amb">${fmtN(a.pct, 2)}%</td></tr>`).join('')}</tbody></table></div>` : ''}
              <div class="pane-hd" style="border-top:1px solid var(--line-hi)"><div class="pane-title">Notícias Relacionadas · ${E(tk)}</div></div>
              ${renderNewsHtml(tk, f.empresa)}
            </div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-fc-h'), doc.getElementById('sp-fc-l'), doc.getElementById('sp-fc-r'), 'ficha_h', 'h', 35, 78);
      bindGipMouse();
      paintGipCanvas();
      return;
    }

    if (state.fn === 'BIBLIOTECA') {
      const api = root.DiarioEstrategiasBiblioteca;
      const all = api?.list?.() || [];
      const q = state.bibFilter.trim().toLowerCase();
      const list = q ? all.filter((s) => (s.nome + ' ' + s.autor + ' ' + s.mercado).toLowerCase().includes(q)) : all;
      const st = api?.get?.(state.bibId) || list[0] || all[0];

      const detailHtml = st ? `<div class="bib-detail">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div>
            <h2>${E(st.nome)}</h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
              <span class="tag-pill amb">${E(st.autor)}</span>
              <span class="tag-pill">${E(st.mercado)}</span>
              <span class="tag-pill">${E(st.horizonte)}</span>
            </div>
          </div>
          <div class="pane-tools">
            <button type="button" class="pbtn on" id="bib-export-md">Exportar Markdown</button>
          </div>
        </div>
        <p class="lead">${E(st.resumo)}</p>
        ${api?.exampleChartSvg ? `<div class="bib-svg-wrap"><div class="hs-stats-title">Exemplo Gráfico Estrutural</div>${api.exampleChartSvg(st.diagrama)}</div>` : ''}
        <div class="bib-cols">
          <div class="bib-box"><h4>Identificação Objetiva</h4><ul>${st.identificacao.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>
          <div class="bib-box"><h4>Entrada e Confirmação</h4><ul>${st.entrada.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>
          <div class="bib-box"><h4>Stops, Alvos e Invalidação</h4><ul>${st.gestao.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>
          <div class="bib-box"><h4>Erros Comuns</h4><ul>${st.erros.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div>
        </div>
        <div class="bib-cols">
          <div class="bib-box"><h4 class="up">Regime Favorável</h4><p style="font-size:11.5px">${E(st.favoravel.join(' '))}</p></div>
          <div class="bib-box"><h4 class="dn">Regime Desfavorável</h4><p style="font-size:11.5px">${E(st.desfavoravel.join(' '))}</p></div>
        </div>
        ${api?.mindMapSvg ? `<div class="bib-svg-wrap"><div class="hs-stats-title">Mapa Mental Estrutural</div>${api.mindMapSvg(st)}</div>` : ''}
      </div>` : '<div class="empty-msg">Biblioteca de Estratégias indisponível.</div>';

      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-bib-l">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">BIBLIOTECA (${all.length} ESTRATÉGIAS)</div></div>
            <div style="padding:6px;border-bottom:1px solid var(--line)">
              <input id="bib-search" type="text" class="hs-inp" style="width:100%;text-transform:none" placeholder="Filtrar estratégia…" value="${E(state.bibFilter)}">
            </div>
            <div class="pane-body">${list.map((s) => `<div class="bib-item${st && s.id === st.id ? ' on' : ''}" data-bib-id="${E(s.id)}"><b>${E(s.nome)}</b><small>${E(s.horizonte)} · ${E(s.mercado)}</small></div>`).join('')}</div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-bib-h"></div>
        <div class="split-pane" id="sp-bib-r">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">PLAYBOOK QUANTITATIVO · ${E(st ? st.id.toUpperCase() : '')}</div></div>
            <div class="pane-body">${detailHtml}</div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-bib-h'), doc.getElementById('sp-bib-l'), doc.getElementById('sp-bib-r'), 'bib_h', 'h', 18, 45);
      return;
    }

    if (state.fn === 'REL') {
      const s = state.cache.sentimento || {};
      const bySym = buildQuoteIndex(extractMarketRows());
      const qOf = (keys) => { for (const k of keys) { if (bySym.has(k)) return bySym.get(k); } return null; };
      const pares = [
        { par: 'IBOV × USDBRL', a: 'IBOV', b: 'USDBRL', ka: ['IBOV', 'BMFBOVESPA:IBOV'], kb: ['USDBRL', 'USD/BRL', 'FX_IDC:USDBRL'], op: '/', rel: 'Inversa clássica', leitura: 'Dólar em alta tende a pressionar Ibovespa e juros longos (DI).' },
        { par: 'US10Y × US02Y', a: 'US10Y', b: 'US02Y', ka: ['US10A', 'US10Y', 'TVC:US10Y'], kb: ['US2A', 'US02Y', 'TVC:US02Y'], op: '-', rel: 'Inclinação da Curva EUA', leitura: 'Desinversão ou abertura de 10A sinaliza prêmio fiscal/inflação ou ciclo de cortes.' },
        { par: 'SPX × DXY', a: 'SPX', b: 'DXY', ka: ['SPX', 'SP:SPX'], kb: ['DXY', 'TVC:DXY'], op: '/', rel: 'Liquidez Global', leitura: 'DXY forte drena liquidez de emergentes e commodities; DXY fraco favorece risco.' },
        { par: 'SPX × VIX', a: 'SPX', b: 'VIX', ka: ['SPX', 'SP:SPX'], kb: ['VIX', 'TVC:VIX'], op: '/', rel: 'Regime de Volatilidade', leitura: 'VIX acima de 20 com SPX em queda confirma regime defensivo (risk-off).' },
        { par: 'BRENT × USDBRL', a: 'BRENT', b: 'USDBRL', ka: ['BRENT', 'ICEEUR:BRN1!'], kb: ['USDBRL', 'USD/BRL', 'FX_IDC:USDBRL'], op: '/', rel: 'Termos de Troca BR', leitura: 'Petróleo forte ajuda balança comercial e Petrobras, mas pressiona inflação global.' },
        { par: 'OURO × DXY', a: 'OURO', b: 'DXY', ka: ['OURO', 'GOLD', 'TVC:GOLD'], kb: ['DXY', 'TVC:DXY'], op: '/', rel: 'Proteção Real', leitura: 'Ouro forte mesmo com DXY firme indica busca por proteção fiscal/geopolítica.' },
        { par: 'PETR4 × WTI', a: 'PETR4', b: 'WTI', ka: ['PETR4'], kb: ['WTI', 'NYMEX:CL1!'], op: '/', rel: 'Beta Petróleo', leitura: 'Aderência da Petrobras ao petróleo bruto e prêmio de risco local.' },
        { par: 'BTC × NDX', a: 'BTC', b: 'NDX', ka: ['BTC', 'BITSTAMP:BTCUSD'], kb: ['NDX', 'NASDAQ:NDX'], op: '/', rel: 'Apetite a Risco / Liquidez', leitura: 'Cripto costuma antecipar expansão ou contração de liquidez em tech (Nasdaq).' }
      ];
      const b3 = num(s.b3?.valor ?? s.b3?.score ?? s.b3?.v ?? s.b3);
      const rg = b3 == null ? 'Neutro' : b3 <= 30 ? `Risk-Off (Defensivo · B3 ${Math.round(b3)}/100)` : b3 >= 65 ? `Risk-On (Construtivo · B3 ${Math.round(b3)}/100)` : `Transição (B3 ${Math.round(b3)}/100)`;
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-rel-l" style="flex:0 0 62%">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">REL · Relações Entre Mercados Agora <span class="pane-badge">${E(rg)}</span></div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-fn="CEN">Cenários</button>
                <button type="button" class="pbtn" data-fn="HIST">Biblioteca Histórica</button>
                <button type="button" class="pbtn" data-fn="PULSO">Pulso</button>
              </div>
            </div>
            <div class="pane-body">
              <table class="bbg-tbl">
                <thead><tr><th>Relação</th><th>Agora (Var%)</th><th>Mecanismo</th><th>Leitura Operacional</th><th>Ação</th></tr></thead>
                <tbody>${pares.map((x) => {
                  const qa = qOf(x.ka) || fredFallbackQuote(x.a), qb = qOf(x.kb) || fredFallbackQuote(x.b);
                  const da = qa ? num(qa.d1 ?? qa.var) : null;
                  const db = qb ? num(qb.d1 ?? qb.var) : null;
                  const liveHtml = `<span class="${clsChg(da)}">${E(x.a)} ${fmtPct(da)}</span><br><span class="${clsChg(db)}">${E(x.b)} ${fmtPct(db)}</span>`;
                  return `<tr>
                    <td class="tk amb">${E(x.par)}</td>
                    <td class="num" style="white-space:nowrap;font-size:11px">${liveHtml}</td>
                    <td><span class="tag-pill">${E(x.rel)}</span></td>
                    <td style="color:var(--txt-dim)">${E(x.leitura)}</td>
                    <td style="white-space:nowrap">
                      <button type="button" class="pbtn" data-hs-preset="${E(x.a)}|${E(x.b)}|${E(x.op)}">Spread HS</button>
                      <button type="button" class="pbtn" data-open-tk="${E(x.a)}">GIP</button>
                    </td>
                  </tr>`;
                }).join('')}</tbody>
              </table>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-rel-h"></div>
        <div class="split-pane" id="sp-rel-r" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">Painel de Referências Globais</div></div>
            <div class="pane-body">${renderWeiTable(false)}</div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-rel-h'), doc.getElementById('sp-rel-l'), doc.getElementById('sp-rel-r'), 'gip_h', 'h', 35, 80);
      return;
    }

    if (state.fn === 'HIST') {
      const mh = state.cache.marcosHist || {};
      const mHist = state.cache.macroHist || {};
      const itens = Array.isArray(mh.itens) ? mh.itens : (Array.isArray(mh.marcos) ? mh.marcos : []);
      const sel = itens[state.histIdx] || itens[0] || null;
      const listHtml = itens.length
        ? itens.map((m, idx) => {
            const titulo = m.n || m.titulo || m.nome || m.k || ('Marco ' + (idx + 1));
            const sub = [m.grp, m.rotulo || m.data].filter(Boolean).join(' · ');
            return `<div class="bib-item${idx === state.histIdx ? ' on' : ''}" data-hist-idx="${idx}"><b>${E(titulo)}</b><small>${E(sub)}</small></div>`;
          }).join('')
        : '<div class="empty-msg">Carregando Marcos Históricos (dados-publicos/marcos-historicos.json)…</div>';

      const cur = sel?.cur ? sel.cur + ' ' : '';
      const dec = Number.isFinite(sel?.casas) ? sel.casas : 2;
      const openTk = sel ? String(sel.s || sel.k || 'IBOV').replace(/\.SA$/i, '').toUpperCase() : 'IBOV';
      const macroSeries = mHist.series && typeof mHist.series === 'object' ? Object.entries(mHist.series).map(([k, arr]) => {
        const list = Array.isArray(arr) ? arr : [];
        const last = list[list.length - 1];
        const prev = list.length > 1 ? list[list.length - 2] : null;
        const val = Array.isArray(last) ? last[1] : (last?.v ?? last?.valor);
        const dt = Array.isArray(last) ? last[0] : (last?.d || last?.data || '');
        const pVal = Array.isArray(prev) ? prev[1] : (prev?.v ?? prev?.valor);
        return last ? { k, d: dt, v: val, prev: pVal } : null;
      }).filter(Boolean) : [];
      const MACRO_LABELS = { ipca12: 'IPCA 12m (BR)', divBruta: 'Dívida Bruta / PIB', credPJ: 'Crédito PJ', preCurto: 'Juro Pré Curto', preLongo: 'Juro Pré Longo', nfci: 'Cond. Financeiras EUA (NFCI)', vix: 'VIX (Volatilidade)', cpiEua: 'CPI EUA 12m', ibovUsdMedia5a: 'Ibovespa em USD (vs 5A)' };

      const detHtml = sel ? `<div class="bib-detail">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <h2>${E(sel.n || sel.titulo || sel.nome || 'Marco Histórico')}</h2>
          <button type="button" class="pbtn on" data-open-tk="${E(openTk)}">Abrir GIP ${E(openTk)}</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px">
          ${sel.grp ? `<span class="tag-pill amb">${E(sel.grp)}</span>` : ''}
          ${sel.tipo_marco ? `<span class="tag-pill">${sel.tipo_marco === 'minima' ? 'Marco de Mínima' : sel.tipo_marco === 'maxima' ? 'Marco de Máxima' : E(sel.tipo_marco)}</span>` : ''}
          ${sel.data ? `<span class="tag-pill">Ref: ${E(sel.data)}</span>` : ''}
          ${sel.desde_serie ? `<span class="tag-pill">Série desde ${E(sel.desde_serie)}</span>` : ''}
        </div>
        ${sel.rotulo || sel.resumo || sel.descricao ? `<p class="lead">${E(sel.rotulo || sel.resumo || sel.descricao)}</p>` : ''}
        <div class="card-grid" style="padding:0;margin:10px 0">
          ${sel.preco != null ? `<div class="kpi-card"><div class="kpi-lbl">Preço Atual</div><div class="kpi-val amb">${E(cur)}${fmtN(sel.preco, dec)}</div><div class="kpi-sub">${E(sel.periodicidade || 'semanal')}</div></div>` : ''}
          ${sel.percentil != null ? `<div class="kpi-card"><div class="kpi-lbl">Percentil Histórico</div><div class="kpi-val ${sel.percentil <= 20 ? 'dn' : sel.percentil >= 80 ? 'up' : 'amb'}">${Math.round(sel.percentil)}%</div><div class="kpi-sub">na série desde ${E(String(sel.desde_serie || '').slice(0, 4))}</div></div>` : ''}
          ${sel.dist_topo_pct != null ? `<div class="kpi-card"><div class="kpi-lbl">Distância do Topo</div><div class="kpi-val ${clsChg(sel.dist_topo_pct)}">${fmtPct(sel.dist_topo_pct)}</div><div class="kpi-sub">Máx: ${E(cur)}${fmtN(sel.max_serie, dec)}</div></div>` : ''}
          ${sel.dist_fundo_pct != null ? `<div class="kpi-card"><div class="kpi-lbl">Distância do Fundo</div><div class="kpi-val ${clsChg(sel.dist_fundo_pct)}">${fmtPct(sel.dist_fundo_pct)}</div><div class="kpi-sub">Mín: ${E(cur)}${fmtN(sel.min_serie, dec)}</div></div>` : ''}
        </div>
        ${Array.isArray(sel.b3) && sel.b3.length ? `<div class="bib-box" style="margin-top:10px"><h4>Ativos B3 Relacionados</h4><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${sel.b3.map((b) => `<button type="button" class="pbtn" data-open-tk="${E(b)}">${E(b)}</button>`).join('')}</div></div>` : ''}
        ${macroSeries.length ? `<div style="margin-top:14px"><div class="hs-stats-title" style="margin-bottom:6px">Séries Macro Históricas (desde ${E(mHist.inicio || '2000')})</div><table class="bbg-tbl"><thead><tr><th>Indicador</th><th class="num">Último</th><th class="num">Anterior</th><th class="num">Data</th></tr></thead><tbody>${macroSeries.map((r) => `<tr><td class="tk">${E(MACRO_LABELS[r.k] || r.k)}</td><td class="num amb">${fmtN(r.v, 2)}</td><td class="num flat">${fmtN(r.prev, 2)}</td><td class="num flat">${E(r.d)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${(() => {
          const vl = computeValuationLive(state.cache.valuationCrises);
          if (!vl) return '';
          return `<div class="bib-box" style="margin-top:14px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">
              <h4 style="margin:0">Estudo Vivo · Valuation & Crises B3 (1994–2026+)</h4>
              <span class="tag-pill amb">${vl.pontos.length} pontos gravados · ${vl.marcos.length} marcos</span>
            </div>
            <div class="card-grid" style="padding:0;margin:6px 0 10px">
              <div class="kpi-card"><div class="kpi-lbl">IBOV Ao Vivo</div><div class="kpi-val amb">${fmtN(vl.ibov, 0)}</div><div class="kpi-sub">${fmtPct(vl.dd)} do topo</div></div>
              <div class="kpi-card"><div class="kpi-lbl">P/L Cheio · Ex-Comm</div><div class="kpi-val">${fmtN(vl.plCheio, 2)}x · <span class="amb">${fmtN(vl.plEx, 2)}x</span></div><div class="kpi-sub">Piso década: 8,2x–8,8x</div></div>
              <div class="kpi-card"><div class="kpi-lbl">EY · ERP s/ NTN-B</div><div class="kpi-val up">${fmtN(vl.ey, 2)}%</div><div class="kpi-sub">+${fmtN(vl.erp, 2)} p.p. (NTN-B ${fmtN(vl.ntnb, 2)}%)</div></div>
            </div>
            ${vl.corr.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${vl.corr.map((c) => `<span class="tag-pill">Correlação ${E(c.label)}: <b>${E(c.afinidade_pct)}%</b></span>`).join('')}</div>` : ''}
            <table class="bbg-tbl"><thead><tr><th>Episódio</th><th class="num">Selic</th><th class="num">P/L Cheio</th><th class="num">Ex-Comm</th><th>Pós-12m</th></tr></thead><tbody>
              <tr style="background:rgba(245,158,11,0.12)"><td class="tk amb">HOJE (Ao Vivo)</td><td class="num">${fmtN(vl.selic, 2)}%</td><td class="num amb">${fmtN(vl.plCheio, 2)}x</td><td class="num amb">${fmtN(vl.plEx, 2)}x</td><td class="flat">Em acompanhamento</td></tr>
              ${vl.crises.slice().reverse().slice(0, 6).map((c) => `<tr><td class="tk">${E(c.label)}</td><td class="num">${fmtN(c.selic, 2)}%</td><td class="num">${fmtN(c.pl_cheio, 1)}x</td><td class="num">${fmtN(c.pl_ex, 1)}x</td><td class="up">${E(c.pos_12m)}</td></tr>`).join('')}
            </tbody></table>
          </div>`;
        })()}
      </div>` : '<div class="empty-msg">Selecione um marco histórico à esquerda.</div>';

      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-hist-l" style="flex:0 0 30%">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">HIST · Biblioteca Histórica (${itens.length})</div></div>
            <div class="pane-body">${listHtml}</div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-hist-h"></div>
        <div class="split-pane" id="sp-hist-r" style="flex:1">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">ESTUDO DE MARCO HISTÓRICO</div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-fn="BIBLIOTECA">14 Estratégias</button>
                <button type="button" class="pbtn" data-fn="CEN">Cenários</button>
              </div>
            </div>
            <div class="pane-body">${detHtml}</div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-hist-h'), doc.getElementById('sp-hist-l'), doc.getElementById('sp-hist-r'), 'bib_h', 'h', 18, 48);
      return;
    }

    if (state.fn === 'CEN') {
      const CENARIOS = [
        { id: 'us10y_alta', nome: 'Juros americanos sobem (US10Y ↑)', driver: 'US10Y / Fed', impacto: [
          ['Nasdaq / Growth (NDX)', 'Compressão de múltiplos', 'dn', 'NDX'],
          ['Dólar Global (DXY)', 'Fortalecimento', 'up', 'DXY'],
          ['Curva DI Brasil', 'Abertura na ponta longa', 'dn', 'COPOM'],
          ['Emergentes / IBOV', 'Saída de fluxo estrangeiro', 'dn', 'IBOV']
        ], nota: 'Gatilhos típicos: leilões fracos do Tesouro EUA, CPI/PCE acima do esperado ou discurso duro do Fed.' },
        { id: 'us10y_queda', nome: 'Juros americanos caem (US10Y ↓)', driver: 'US10Y / Fed', impacto: [
          ['Nasdaq / S&P 500', 'Alívio na taxa de desconto', 'up', 'SPX'],
          ['Ouro (GOLD)', 'Menor custo de oportunidade', 'up', 'OURO'],
          ['Dólar (USDBRL)', 'Alívio cambial em emergentes', 'dn', 'USDBRL'],
          ['Ibovespa / Small Caps', 'Rotação pró-risco', 'up', 'IBOV']
        ], nota: 'Atenção à causa: queda de US10Y por desinflação favorece bolsas; por recessão pode pesar em lucros.' },
        { id: 'dolar_alta', nome: 'Dólar sobe forte (USDBRL ↑)', driver: 'USDBRL / DXY', impacto: [
          ['Ibovespa (IBOV)', 'Pressão de venda', 'dn', 'IBOV'],
          ['Curva DI (DI1F29/31)', 'Abertura de taxas', 'dn', 'COPOM'],
          ['Exportadoras (VALE3, SUZB3, WEGE3)', 'Defesa / Receita em USD', 'up', 'VALE3'],
          ['Domésticas / Varejo', 'Maior sensibilidade negativa', 'dn', 'LREN3']
        ], nota: 'Cenário condicional baseado em dinâmica histórica de prêmio de risco e fluxo cambial; não é previsão.' },
        { id: 'dolar_queda', nome: 'Dólar cai forte (USDBRL ↓)', driver: 'USDBRL / Fluxo', impacto: [
          ['Ibovespa / Domésticas', 'Alívio inflacionário e entrada de fluxo', 'up', 'IBOV'],
          ['Curva DI', 'Fechamento de taxas futuras', 'up', 'COPOM'],
          ['Exportadoras (SUZB3, VALE3)', 'Pressão de curto prazo na conversão', 'dn', 'SUZB3']
        ], nota: 'Comum em dias de fluxo gringo na B3, diferencial de juros atrativo ou DXY em queda.' },
        { id: 'petroleo_alta', nome: 'Petróleo Brent/WTI sobe (BRENT ↑)', driver: 'BRENT / WTI', impacto: [
          ['PETR4 / PRIO3', 'Fluxo comprador direto', 'up', 'PETR4'],
          ['Inflação Implícita / DI', 'Pressão altista em combustíveis', 'dn', 'COPOM'],
          ['Aéreas / Transporte', 'Compressão de margem', 'dn', 'IBOV']
        ], nota: 'Choques de oferta de energia elevam receita de petroleiras mas pressionam inflação.' },
        { id: 'petroleo_queda', nome: 'Petróleo cai forte (BRENT ↓)', driver: 'BRENT / WTI', impacto: [
          ['PETR4 / PRIO3', 'Compressão de margens esperadas', 'dn', 'PETR4'],
          ['Inflação / Curva DI', 'Alívio em combustíveis e juros', 'up', 'COPOM'],
          ['Consumo / Transportes', 'Redução de custo logístico', 'up', 'RENT3']
        ], nota: 'Quedas bruscas de petróleo frequentemente sinalizam desaceleração de demanda chinesa ou global.' },
        { id: 'spx_queda', nome: 'Bolsa americana cai forte (SPX ↓)', driver: 'SPX / VIX', impacto: [
          ['VIX', 'Expansão rápida de vol', 'up', 'VIX'],
          ['EWZ / Ibovespa', 'Aversão a risco global', 'dn', 'IBOV'],
          ['Bitcoin (BTC)', 'Correlação com liquidez', 'dn', 'BTC'],
          ['USDBRL', 'Busca por proteção em dólar', 'up', 'USDBRL']
        ], nota: 'Em dias de risk-off agudo, correlações entre ativos de risco convergem para 1.' },
        { id: 'vix_alta', nome: 'Medo sobe · VIX dispara (VIX ↑)', driver: 'VIX', impacto: [
          ['S&P 500 / Nasdaq 100', 'Desalavancagem rápida', 'dn', 'SPX'],
          ['Ouro (GOLD)', 'Busca por proteção', 'up', 'OURO'],
          ['USDBRL', 'Busca por proteção em dólar', 'up', 'USDBRL']
        ], nota: 'VIX acima de 20–25 indica estresse elevado; reduzir tamanho de posição e alavancagem.' },
        { id: 'ouro_alta', nome: 'Ouro sobe forte (OURO ↑)', driver: 'OURO / DXY', impacto: [
          ['Mineradoras / Metais', 'Fluxo para ativos reais', 'up', 'VALE3'],
          ['DXY / Juros Reais', 'Recuo ou estresse fiscal', 'dn', 'DXY'],
          ['Ibovespa / Hedge', 'Demanda por reserva de valor', 'amb', 'IBOV']
        ], nota: 'Alta sustentada do ouro sinaliza hedge contra dívida soberana, geopolítica ou corte de juros reais.' },
        { id: 'selic_corte', nome: 'Curva DI fecha (-15 pb) / Ciclo de cortes', driver: 'COPOM / DI', impacto: [
          ['Small Caps / Imobiliário', 'Alívio financeiro e valuation', 'up', 'IBOV'],
          ['Utilities / Elétricas', 'Prêmio de dividendos atrativo', 'up', 'ELET3'],
          ['Ibovespa', 'Expansão de múltiplo P/L', 'up', 'IBOV']
        ], nota: 'Fechamento sustentado da ponta longa do DI depende de ancoragem fiscal e inflação.' }
      ];
      const sel = CENARIOS.find((c) => c.id === state.cenKey) || CENARIOS[0];
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-cen-l" style="flex:0 0 30%">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">CEN · Cenários Condicionais (${CENARIOS.length})</div></div>
            <div class="pane-body">${CENARIOS.map((c) => `<div class="bib-item${c.id === sel.id ? ' on' : ''}" data-cen-id="${E(c.id)}"><b>${E(c.nome)}</b><small>Driver: ${E(c.driver)}</small></div>`).join('')}</div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-cen-h"></div>
        <div class="split-pane" id="sp-cen-r" style="flex:1">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">MATRIZ DE IMPACTO · ${E(sel.driver)}</div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-fn="HS">Testar em Spread HS</button>
                <button type="button" class="pbtn" data-fn="REL">Relações</button>
              </div>
            </div>
            <div class="pane-body">
              <div class="bib-detail">
                <h2>${E(sel.nome)}</h2>
                <p class="lead">${E(sel.nota)}</p>
                ${(() => {
                  const vl = computeValuationLive(state.cache.valuationCrises);
                  if (!vl) return '';
                  return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px">
                    <span class="tag-pill ${vl.plEx <= 8.8 ? 'up' : 'amb'}">P/L Ex-Comm: ${fmtN(vl.plEx, 2)}x (${vl.plEx <= 8.8 ? 'Piso OK' : 'Acima piso'})</span>
                    <span class="tag-pill ${vl.erp >= 5.2 ? 'up' : 'amb'}">ERP s/ NTN-B: +${fmtN(vl.erp, 2)} p.p.</span>
                    <span class="tag-pill ${vl.ntnb <= 6.8 ? 'up' : 'amb'}">NTN-B: ${fmtN(vl.ntnb, 2)}% (${vl.ntnb <= 6.8 ? 'Alívio' : 'Aguarda ≤6,8%'})</span>
                  </div>`;
                })()}
                <table class="bbg-tbl">
                  <thead><tr><th>Classe / Ativo</th><th>Reação Típica</th><th>Abrir no Terminal</th></tr></thead>
                  <tbody>${sel.impacto.map(([nm, rx, cls, tk]) => `<tr>
                    <td class="tk">${E(nm)}</td>
                    <td class="${cls}">${E(rx)}</td>
                    <td>${tk === 'COPOM' ? '<button type="button" class="pbtn" data-fn="COPOM">COPOM</button>' : `<button type="button" class="pbtn" data-open-tk="${E(tk)}">GIP ${E(tk)}</button>`}</td>
                  </tr>`).join('')}</tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-cen-h'), doc.getElementById('sp-cen-l'), doc.getElementById('sp-cen-r'), 'bib_h', 'h', 18, 45);
      return;
    }

    if (state.fn === 'PESQ') {
      const tks = state.pesqTks.length ? state.pesqTks : ['PETR4', 'PRIO3', 'VALE3'];
      const rows = tks.map((tk) => {
        const f = Object.assign({}, lookupFicha(state.cache.fiisBr, tk) || {}, lookupFicha(state.cache.fundBr, tk) || {}, lookupFicha(state.cache.fichasBr, tk) || {});
        return {
          tk,
          pl: f.pl ?? f.PL ?? null,
          pvp: f.pvp ?? f.p_vp ?? f.PVP ?? null,
          dy: f.dividend_yield ?? f.dy ?? f.DY ?? null,
          roe: f.roe ?? f.ROE ?? null,
          ev: f.ev_ebitda ?? f.evEbitda ?? f.evebitda ?? null,
          dl: f.div_liq_ebitda ?? f.divLiqEbitda ?? f.dlEbitda ?? null,
          setor: f.setor || f.segmento || '—'
        };
      });
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-pq-l" style="flex:0 0 62%">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">PESQ · Pesquisa Comparativa <span class="pane-badge">${E(tks.join(' × '))}</span></div>
              <div class="pane-tools">
                <button type="button" class="pbtn" data-pesq-preset="PETR4,PRIO3,VALE3">Commodities BR</button>
                <button type="button" class="pbtn" data-pesq-preset="ITUB4,BBAS3,BBDC4">Bancos BR</button>
                <button type="button" class="pbtn" data-pesq-preset="WEGE3,ELET3,SUZB3">Qualidade BR</button>
              </div>
            </div>
            <div class="hs-bar">
              <span>Ativos (vírgula):</span>
              <input id="pesq-inp" class="hs-inp" style="width:240px" value="${E(tks.join(', '))}">
              <button type="button" class="pbtn on" id="pesq-run-btn">Comparar</button>
            </div>
            <div class="pane-body">
              <table class="bbg-tbl">
                <thead><tr><th>Ticker</th><th>Setor</th><th class="num">P/L</th><th class="num">P/VP</th><th class="num">DY</th><th class="num">ROE</th><th class="num">EV/EBITDA</th><th class="num">Dív/EBITDA</th><th>Abrir</th></tr></thead>
                <tbody>${rows.map((r) => `<tr>
                  <td class="tk amb">${E(r.tk)}</td>
                  <td class="nm">${E(r.setor)}</td>
                  <td class="num">${fmtN(r.pl, 2)}</td>
                  <td class="num">${fmtN(r.pvp, 2)}</td>
                  <td class="num up">${r.dy != null ? fmtPct(r.dy) : '—'}</td>
                  <td class="num">${r.roe != null ? fmtPct(r.roe) : '—'}</td>
                  <td class="num">${fmtN(r.ev, 2)}</td>
                  <td class="num">${fmtN(r.dl, 2)}</td>
                  <td style="white-space:nowrap">
                    <button type="button" class="pbtn" data-open-tk="${E(r.tk)}">GIP</button>
                    <button type="button" class="pbtn" data-ficha-tk="${E(r.tk)}">Ficha</button>
                  </td>
                </tr>`).join('')}</tbody>
              </table>
              <div style="padding:10px;display:flex;gap:8px;flex-wrap:wrap">
                ${tks.length >= 2 ? `<button type="button" class="pbtn on" data-hs-preset="${E(tks[0])}|${E(tks[1])}|/">Abrir Spread ${E(tks[0])} / ${E(tks[1])} em HS ↗</button>` : ''}
              </div>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-pq-h"></div>
        <div class="split-pane" id="sp-pq-r" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">Notícias dos Ativos Comparados</div></div>
            <div class="pane-body">${renderNewsHtml(tks, rows.map((r) => lookupFicha(state.cache.fundBr, r.tk)?.empresa || ''))}</div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-pq-h'), doc.getElementById('sp-pq-l'), doc.getElementById('sp-pq-r'), 'gip_h', 'h', 40, 82);
      return;
    }

    // Telas focadas desktop (WEI, CMDS, WCRS, WB, ECO) com 2 colunas + fallback mobile enxuto
    if (state.fn === 'WEI') { ws.innerHTML = renderWeiDesktop(); return; }
    if (state.fn === 'CMDS') { ws.innerHTML = renderCmdsDesktop(); return; }
    if (state.fn === 'WCRS') { ws.innerHTML = renderWcrsDesktop(); return; }
    if (state.fn === 'WB') { ws.innerHTML = renderWbDesktop(); return; }
    if (state.fn === 'ECO') { ws.innerHTML = renderEcoDesktop(); return; }
    if (state.fn === 'CRIPTO') { ws.innerHTML = renderCriptoDesktop(); return; }

    const body = renderNewsHtml(null, null, true);
    ws.innerHTML = `<section class="pane" style="width:100%;height:100%">
      <div class="pane-hd"><div class="pane-title">TOP · Notícias Mesa &amp; Wire</div><button type="button" class="pbtn" data-fn="GIP">Voltar ao GIP</button></div>
      <div class="pane-body">${body}</div>
    </section>`;
  }

  /* ---------- Orquestração de Dados ---------- */
  let loadSeq = 0;
  async function loadCurrentView(force = false) {
    const seq = ++loadSeq;
    setStatus('Atualizando ' + state.fn + '…', 'warn');
    try { renderWorkspace(); } catch {}
    try {
      if (state.fn === 'GIP' || state.fn === 'FICHA') {
        const [cdRes] = await Promise.allSettled([
          loadCandles(state.tk, state.per, force),
          ensureMacroGlobal(),
          ensureMapaSvg(),
          ensureCotacoes(force),
          ensureCommodities(),
          state.fn === 'FICHA' ? ensureFichasBr() : null,
          state.fn === 'FICHA' ? ensureFundBr() : null,
          state.fn === 'FICHA' ? ensureFiis() : null,
          state.fn === 'FICHA' ? ensureNoticias(force) : null
        ]);
        const cd = (cdRes && cdRes.status === 'fulfilled' && cdRes.value)
          ? cdRes.value
          : { sym: resolveSymbol(state.tk), iv: resolveIntervalForPer(state.per), all: [] };
        const rows = slicePeriod(cd.all, state.per);
        let prevClose = null;
        if (rows.length && cd.all.length) {
          if (state.per === '5M') {
            const curDay = brtDateKey(rows[0].t);
            for (let i = cd.all.length - 1; i >= 0; i--) {
              if (brtDateKey(cd.all[i].t) < curDay) { prevClose = cd.all[i].c; break; }
            }
          } else if (state.per === '1D') {
            prevClose = rows.length >= 2 ? rows[rows.length - 2].c : (rows[0]?.o || null);
          } else {
            const idx0 = cd.all.indexOf(rows[0]);
            if (idx0 > 0) prevClose = cd.all[idx0 - 1].c;
          }
        }
        if (prevClose == null) prevClose = rows[0]?.o || null;
        state.chartData = { sym: cd.sym, iv: cd.iv, rows, prevClose };
        syncLiveCandle(state.chartData);
      } else if (state.fn === 'HS') {
        const [cARes, cBRes] = await Promise.allSettled([
          loadCandles(state.hsA, state.hsPer, force),
          loadCandles(state.hsB, state.hsPer, force),
          ensureNoticias(force),
          ensureAgenda(force)
        ]);
        const cA = (cARes && cARes.status === 'fulfilled' && cARes.value) ? cARes.value : { all: [] };
        const cB = (cBRes && cBRes.status === 'fulfilled' && cBRes.value) ? cBRes.value : { all: [] };
        const rA = slicePeriod(cA.all, state.hsPer);
        const rB = slicePeriod(cB.all, state.hsPer);
        const mapB = new Map();
        for (const r of rB) mapB.set(new Date(r.t * 1000).toISOString().slice(0, 10), r.c);
        const aligned = [];
        for (const r of rA) {
          const day = new Date(r.t * 1000).toISOString().slice(0, 10);
          const vb = mapB.get(day);
          if (vb != null && vb !== 0) {
            const sp = state.hsOp === '/' ? (r.c / vb) : (r.c - vb);
            aligned.push({ t: r.t, a: r.c, b: vb, sp });
          }
        }
        state.hsData = { aligned, stats: calcSpreadStats(aligned) };
      } else if (state.fn === 'LAUNCHPAD' || state.fn === 'WEI' || state.fn === 'CMDS' || state.fn === 'WCRS' || state.fn === 'WB') {
        await Promise.allSettled([
          ensureCotacoes(force),
          ensureCommodities(),
          ensureMacroGlobal(),
          ensureFred(),
          state.fn === 'WEI' ? ensureExtremos(force) : null,
          state.fn === 'WEI' ? ensureIndicesB3(force) : null,
          state.fn === 'WCRS' ? ensureCriptoMesa(state.criptoAtivo, force) : null,
          state.fn === 'WB' ? ensureUs10yHist() : null,
          state.fn === 'WB' ? ensureFiscal() : null,
          state.fn === 'WB' ? ensureArcabouco() : null
        ]);
      } else if (state.fn === 'FLUXO') {
        await Promise.allSettled([ensureFluxo(force), ensureEwz(force)]);
      } else if (state.fn === 'MAPA') {
        await Promise.allSettled([ensureMapaSvg(), ensureMacroGlobal()]);
      } else if (state.fn === 'COPOM') {
        await Promise.allSettled([ensureJuros(force), ensureFocus(), ensureFiscal(), ensureArcabouco(), ensureMacroGlobal()]);
      } else if (state.fn === 'PULSO') {
        await Promise.allSettled([ensureSentimento(force), ensureFiscal(), ensureArcabouco(), ensureExtremos(force), ensureFluxo(force), ensureEwz(force), ensureCiclo(), ensureNoticias(force)]);
      } else if (state.fn === 'NEWS') {
        await Promise.allSettled([ensureNoticias(force), ensureCvmReleases()]);
      } else if (state.fn === 'ECO') {
        await Promise.allSettled([ensureAgenda(force), ensureDadosSaiu(force), ensureCvmReleases(), ensureSecFund()]);
      } else if (state.fn === 'CRIPTO') {
        startBinanceStream();
        await Promise.allSettled([ensureCotacoes(force), fetchBinanceRest(), ensureCriptoMesa(state.criptoAtivo, force), ensureConsensoBtc(), ensureSentimento(force)]);
      } else if (state.fn === 'REL') {
        await Promise.allSettled([ensureSentimento(force), ensureCotacoes(force), ensureFred()]);
      } else if (state.fn === 'HIST') {
        await Promise.allSettled([ensureMarcosHist(), ensureMacroHist(), ensureCiclo(), ensureValuationCrises(), ensureCotacoes(force)]);
      } else if (state.fn === 'CEN') {
        await Promise.allSettled([ensureValuationCrises(), ensureCotacoes(force)]);
      } else if (state.fn === 'PESQ') {
        await Promise.allSettled([ensureFichasBr(), ensureFundBr(), ensureFiis(), ensureNoticias(force)]);
      }
      if (seq !== loadSeq) return;
      getUnifiedSnapshot();
      renderWorkspace();
      setStatus('Cloudflare · ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), 'ok');
    } catch (err) {
      if (seq !== loadSeq) return;
      try { renderWorkspace(); } catch {}
      setStatus('Parcial · ' + String(err?.message || 'erro'), 'err');
    }
  }

  /* ---------- Parser de Comandos Bloomberg ---------- */
  const FN_SET = new Set(['GIP', 'HS', 'LAUNCHPAD', 'WEI', 'CMDS', 'WCRS', 'WB', 'CRIPTO', 'MAPA', 'COPOM', 'NEWS', 'ECO', 'PULSO', 'FLUXO', 'GEX', 'FICHA', 'BIBLIOTECA', 'REL', 'HIST', 'CEN', 'PESQ']);
  const FN_ALIASES = { TOP: 'NEWS', CRYPTO: 'CRIPTO', CRIPTOS: 'CRIPTO', WMAP: 'MAPA', MAP: 'MAPA', WIRP: 'COPOM', DIFUT: 'COPOM', GC: 'COPOM', GLCO: 'CMDS', FX: 'WCRS', G: 'GIP', GP: 'GIP', BIB: 'BIBLIOTECA', ESTRATEGIAS: 'BIBLIOTECA', RELACOES: 'REL', CENARIOS: 'CEN', PESQUISA: 'PESQ', HISTORICO: 'HIST', VANNA: 'GEX', CHARM: 'GEX', '0DTE': 'GEX', DEALER: 'GEX' };

  function execCommand(raw) {
    const txt = String(raw || '').trim().toUpperCase();
    if (!txt) return;
    // Spread inline: "US10Y - US02Y" ou "PETR4 / VALE3 HS"
    const mSp = txt.match(/^([A-Z0-9.^=]+)\s*([-+/])\s*([A-Z0-9.^=]+)(?:\s+HS)?$/);
    if (mSp) {
      state.hsA = normTicker(mSp[1]);
      state.hsOp = mSp[2] === '/' ? '/' : '-';
      state.hsB = normTicker(mSp[3]);
      state.fn = 'HS';
      syncUrl();
      loadCurrentView();
      return;
    }
    const parts = txt.split(/\s+/);
    const first = FN_ALIASES[parts[0]] || parts[0];
    if (FN_SET.has(first)) {
      state.fn = first;
      if (parts[1]) {
        if (first === 'BIBLIOTECA') state.bibId = parts[1].toLowerCase();
        else if (first === 'PESQ') state.pesqTks = parts.slice(1).map(normTicker).slice(0, 6);
        else state.tk = normTicker(parts[1]);
      }
      syncUrl();
      loadCurrentView();
      return;
    }
    // Padrão "TICKER COMANDO" (ex: "PETR4 G", "VALE3 FICHA")
    state.tk = normTicker(parts[0]);
    const sec = parts[1] ? (FN_ALIASES[parts[1]] || parts[1]) : 'GIP';
    if (parts[1] && !FN_SET.has(sec)) {
      setStatus('Comando desconhecido: ' + parts[1] + ' (abrindo GIP de ' + state.tk + ')', 'warn');
    }
    state.fn = FN_SET.has(sec) ? sec : 'GIP';
    syncUrl();
    loadCurrentView();
  }

  function syncUrl() {
    try {
      const p = new URLSearchParams();
      p.set('fn', state.fn);
      if (state.fn === 'GIP' || state.fn === 'FICHA') p.set('tk', state.tk);
      if (state.fn === 'BIBLIOTECA') p.set('est', state.bibId);
      if (state.fn === 'HS') { p.set('a', state.hsA); p.set('b', state.hsB); p.set('op', state.hsOp); }
      history.replaceState(null, '', '?' + p.toString());
    } catch {}
  }

  function applyParams(params) {
    if (!params) return;
    const fnRaw = String(params.fn || '').toUpperCase();
    const fn = FN_ALIASES[fnRaw] || fnRaw;
    if (FN_SET.has(fn)) state.fn = fn;
    if (params.mapaModo === 'rotas' || params.mapaModo === 'macro') state.mapaModo = params.mapaModo;
    if (params.tk) state.tk = normTicker(params.tk);
    if (params.est) state.bibId = String(params.est).toLowerCase();
    if (params.cen) state.cenKey = String(params.cen).toLowerCase();
    if (params.tks) state.pesqTks = String(params.tks).split(/[\s,;]+/).map(normTicker).filter(Boolean).slice(0, 6);
    if (params.a) state.hsA = normTicker(params.a);
    if (params.b) state.hsB = normTicker(params.b);
    if (params.op === '/' || params.op === '-') state.hsOp = params.op;
    if (params.cmd) { execCommand(params.cmd); return; }
    syncUrl();
    loadCurrentView();
  }

  /* ---------- Eventos & Interação ---------- */
  doc.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;

    const mapaSw = t.closest('[data-mapa-switch]');
    if (mapaSw) {
      const modo = mapaSw.dataset.mapaSwitch === 'rotas' ? 'rotas' : 'macro';
      state.fn = 'MAPA';
      state.mapaModo = modo;
      syncUrl();
      renderWorkspace();
      return;
    }

    const fnBtn = t.closest('[data-fn]');
    if (fnBtn) {
      const rawFn = String(fnBtn.dataset.fn || '').trim().toUpperCase();
      const mappedFn = FN_ALIASES[rawFn] || rawFn;
      if (fnBtn.dataset.mapaModo === 'rotas' || fnBtn.dataset.mapaModo === 'macro') {
        state.mapaModo = fnBtn.dataset.mapaModo;
      }
      if (FN_SET.has(mappedFn)) {
        state.fn = mappedFn;
        syncUrl();
        loadCurrentView();
      }
      return;
    }
    const qt = t.closest('[data-tk]');
    if (qt && qt.classList.contains('bbg-qt')) {
      state.tk = normTicker(qt.dataset.tk);
      if (state.fn !== 'FICHA') state.fn = 'GIP';
      syncUrl();
      loadCurrentView();
      return;
    }
    const sendAurea = t.closest('[data-send-aurea]');
    if (sendAurea) {
      const sym = resolveSymbol(state.tk);
      const rows = state.chartData?.rows || [];
      const last = rows[rows.length - 1];
      const px = last ? fmtN(last.c, sym.dec ?? 2) : '';
      const payload = { type: 'dt1571:aurea', ticker: sym.disp, per: state.per, px };
      try { if (root.parent && root.parent !== root) root.parent.postMessage(payload, root.location.origin); } catch {}
      try { if (root.opener && !root.opener.closed) { root.opener.postMessage(payload, root.location.origin); root.opener.focus(); } } catch {}
      try { const ch = new BroadcastChannel('diario-terminal-v1563'); ch.postMessage(payload); ch.close(); } catch {}
      if (root.parent === root && (!root.opener || root.opener.closed)) {
        try { root.location.href = 'index.html?aurea=' + encodeURIComponent(sym.disp); } catch {}
      }
      setStatus('Enviado ' + sym.disp + ' para Áurea', 'ok');
      return;
    }
    const openTk = t.closest('[data-open-tk]');
    if (openTk) {
      state.tk = normTicker(openTk.dataset.openTk);
      state.fn = 'GIP';
      syncUrl();
      loadCurrentView();
      return;
    }
    const perBtn = t.closest('[data-per]');
    if (perBtn) {
      state.per = perBtn.dataset.per;
      loadCurrentView();
      return;
    }
    const cmBtn = t.closest('[data-cmode]');
    if (cmBtn) {
      state.chartMode = cmBtn.dataset.cmode;
      renderWorkspace();
      return;
    }
    if (t.closest('[data-gip-zin]') || t.closest('[data-gip-zout]')) {
      const all = state.chartData?.rows || [];
      if (all.length >= 12) {
        syncGipViewKey();
        const isIn = !!t.closest('[data-gip-zin]');
        const curSpan = (gipView.end ?? all.length) - gipView.start;
        const newSpan = Math.max(12, Math.min(all.length, Math.round(curSpan * (isIn ? 0.72 : 1.38))));
        const rightEdge = gipView.end ?? all.length;
        let ns = Math.max(0, rightEdge - newSpan);
        if (ns + newSpan > all.length) ns = all.length - newSpan;
        gipView.start = ns; gipView.end = ns + newSpan; gipHoverIdx = -1;
        paintGipCanvas();
      }
      return;
    }
    if (t.closest('[data-gip-reset]')) {
      if (state.chartData?.rows?.length) {
        gipView.start = 0; gipView.end = state.chartData.rows.length; gipView.yScale = 1; gipHoverIdx = -1;
        paintGipCanvas();
      }
      return;
    }
    if (t.closest('[data-toggle-ma]')) {
      state.showMA = !state.showMA;
      renderWorkspace();
      return;
    }
    const monBtn = t.closest('[data-montab]');
    if (monBtn) {
      state.monTab = monBtn.dataset.montab;
      if (state.monTab === 'NEWS') ensureNoticias().then(() => renderWorkspace());
      else renderWorkspace();
      return;
    }
    const cmdsSubBtn = t.closest('[data-cmds-sub]');
    if (cmdsSubBtn) {
      state.cmdsSub = cmdsSubBtn.dataset.cmdsSub;
      renderWorkspace();
      return;
    }
    const cmdFichaBtn = t.closest('[data-cmd-open-ficha]');
    if (cmdFichaBtn) {
      const cmdId = String(cmdFichaBtn.dataset.cmdOpenFicha || '').trim();
      if (root.DiarioCommoditiesFicha?.abrir) {
        root.DiarioCommoditiesFicha.abrir(cmdId);
      } else if (cmdId) {
        const mapTk = { brent: 'BRENT', wti: 'WTI', ouro: 'OURO', prata: 'PRATA', cobre: 'COBRE', gas: 'NG', milho_b3: 'CCM1!', boi_b3: 'BGI1!' };
        state.tk = normTicker(mapTk[cmdId.toLowerCase()] || cmdId);
        state.fn = 'FICHA';
        syncUrl();
        loadCurrentView();
      }
      return;
    }
    const mapModo = t.closest('[data-map-modo]');
    if (mapModo) { state.mapModo = mapModo.dataset.mapModo; renderWorkspace(); return; }
    const mapReg = t.closest('[data-map-reg]');
    if (mapReg) { state.mapReg = mapReg.dataset.mapReg; renderWorkspace(); return; }
    const mapSel = t.closest('[data-map-sel]');
    if (mapSel) { state.mapSel = mapSel.dataset.mapSel; renderWorkspace(); return; }

    const hsPreset = t.closest('[data-hs-preset]');
    if (hsPreset) {
      const [a, b, op] = hsPreset.dataset.hsPreset.split('|');
      state.hsA = a; state.hsB = b; state.hsOp = op || '-';
      state.fn = 'HS';
      syncUrl();
      loadCurrentView();
      return;
    }
    const hsPer = t.closest('[data-hs-per]');
    if (hsPer) { state.hsPer = hsPer.dataset.hsPer; loadCurrentView(); return; }
    if (t.closest('#hs-run-btn')) {
      state.hsA = normTicker(doc.getElementById('hs-inp-a')?.value || state.hsA);
      state.hsB = normTicker(doc.getElementById('hs-inp-b')?.value || state.hsB);
      state.hsOp = doc.getElementById('hs-sel-op')?.value || '-';
      syncUrl();
      loadCurrentView();
      return;
    }
    const fichaTk = t.closest('[data-ficha-tk]');
    if (fichaTk) {
      state.tk = normTicker(fichaTk.dataset.fichaTk);
      state.fn = 'FICHA';
      syncUrl();
      loadCurrentView();
      return;
    }
    const ntTipo = t.closest('[data-news-tipo]');
    if (ntTipo) { state.newsTipo = ntTipo.dataset.newsTipo; renderWorkspace(); return; }
    const histIt = t.closest('[data-hist-idx]');
    if (histIt) {
      state.histIdx = Number(histIt.dataset.histIdx) || 0;
      renderWorkspace();
      return;
    }
    const cenIt = t.closest('[data-cen-id]');
    if (cenIt) {
      state.cenKey = cenIt.dataset.cenId;
      renderWorkspace();
      return;
    }
    const extBtn = t.closest('[data-ext-id]');
    if (extBtn) {
      state.extId = extBtn.dataset.extId;
      renderWorkspace();
      return;
    }
    const pesqPre = t.closest('[data-pesq-preset]');
    if (pesqPre) {
      state.pesqTks = pesqPre.dataset.pesqPreset.split(',').map(normTicker).filter(Boolean);
      loadCurrentView();
      return;
    }
    if (t.closest('#pesq-run-btn')) {
      const val = doc.getElementById('pesq-inp')?.value || '';
      const arr = val.split(/[\s,;]+/).map(normTicker).filter(Boolean).slice(0, 6);
      if (arr.length) state.pesqTks = arr;
      loadCurrentView();
      return;
    }
    const bibItem = t.closest('[data-bib-id]');
    if (bibItem) {
      state.bibId = bibItem.dataset.bibId;
      syncUrl();
      renderWorkspace();
      return;
    }
    if (t.closest('#bib-export-md')) {
      const api = root.DiarioEstrategiasBiblioteca;
      const st = api?.get?.(state.bibId);
      if (st && api.exportMarkdown) {
        const md = api.exportMarkdown(st);
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url; a.download = 'estrategia-' + st.id + '.md';
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      return;
    }
  });

  doc.addEventListener('click', (e) => {
    const t = e.target;
    if (!t?.closest) return;
    const cmdSel = t.closest('[data-cmd-sel]');
    if (cmdSel) {
      state.cmdSel = cmdSel.dataset.cmdSel;
      renderWorkspace();
      return;
    }
    const crBtn = t.closest('[data-cripto-ativo]');
    if (crBtn) {
      state.criptoAtivo = crBtn.dataset.criptoAtivo;
      ensureCriptoMesa(state.criptoAtivo).then(() => renderWorkspace());
      renderWorkspace();
      return;
    }
  });

  doc.addEventListener('input', (e) => {
    if (e.target?.id === 'bbg-news-q') { state.newsQ = e.target.value; renderWorkspace(); const el = doc.getElementById('bbg-news-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  });
  doc.addEventListener('change', (e) => {
    if (e.target?.id === 'bbg-news-fonte') { state.newsFonte = e.target.value; renderWorkspace(); return; }
    if (e.target?.id === 'fxca-de') { state.fxcaDe = e.target.value; renderWorkspace(); }
    if (e.target?.id === 'fxca-para') { state.fxcaPara = e.target.value; renderWorkspace(); }
  });

  doc.addEventListener('input', (e) => {
    if (e.target?.id === 'fxca-val') {
      state.fxcaVal = e.target.value;
      const out = doc.querySelector('.dt-fxca-out');
      if (out) {
        const items = getFxCatalog();
        const r = { USD: 1 };
        const gp = (tk) => items.find((x) => x.tk === tk)?.px ?? null;
        if (gp('USDBRL')) r.BRL = gp('USDBRL');
        if (gp('EURUSD')) r.EUR = 1 / gp('EURUSD');
        if (gp('GBPUSD')) r.GBP = 1 / gp('GBPUSD');
        if (gp('USDJPY')) r.JPY = gp('USDJPY');
        if (gp('USDCHF')) r.CHF = gp('USDCHF');
        if (gp('USDCAD')) r.CAD = gp('USDCAD');
        const v = (r[state.fxcaDe] && r[state.fxcaPara]) ? (Number(state.fxcaVal || 0) * (r[state.fxcaPara] / r[state.fxcaDe])) : null;
        out.textContent = v !== null ? fmtN(v, state.fxcaPara === 'JPY' ? 0 : 2) + ' ' + state.fxcaPara : '—';
      }
      return;
    }
    if (e.target?.id === 'bib-search') {
      state.bibFilter = e.target.value;
      renderWorkspace();
      const inp = doc.getElementById('bib-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  });

  // Linha de comando + autocomplete
  const cmdInput = doc.getElementById('bbg-cmd-input');
  const cmdGo = doc.getElementById('bbg-cmd-go');
  const cmdSug = doc.getElementById('bbg-cmd-suggest');
  const SUGGESTIONS = [
    ['GIP', 'Gráfico Intraday & Multi-período em destaque'],
    ['HS', 'Análise de Spread com Histograma e Curva Normal'],
    ['LAUNCHPAD', '4 Quadrantes Redimensionáveis (WEI, CMDS, WCRS, WB)'],
    ['MAPA', 'Mapa Mundial Macro Interativo (BIS/FMI/Eurostat)'],
    ['GEX', 'Fluxo de Opções: GEX, Vanna & Charm (SPX, SPY, QQQ, EWZ)'],
    ['PULSO', 'Sentimento B3, EUA, Cripto e Termômetro Fiscal'],
    ['FICHA', 'Ficha Completa do Ativo no visual Bloomberg'],
    ['BIBLIOTECA', 'Biblioteca das 14 Estratégias Quantitativas'],
    ['COPOM', 'Curva DI Futuro, Selic e Boletim Focus (WIRP)'],
    ['WEI', 'Índices de Ações Mundiais'],
    ['CMDS', 'Commodities Globais'],
    ['WCRS', 'Moedas Globais'],
    ['ECO', 'Agenda Econômica'],
    ['TOP', 'Notícias Mesa & Wire'],
    ['PETR4', 'Petrobras PN · B3'],
    ['VALE3', 'Vale ON · B3'],
    ['ITUB4', 'Itaú Unibanco PN · B3'],
    ['WEGE3', 'WEG ON · B3'],
    ['IBOV', 'Índice Bovespa'],
    ['DXY', 'US Dollar Index Spot'],
    ['US10Y - US02Y HS', 'Spread Treasury 10A vs 2A'],
    ['IBOV / USDBRL HS', 'Ibovespa Dolarizado']
  ];

  function showSug() {
    if (!cmdInput || !cmdSug) return;
    const q = cmdInput.value.trim().toUpperCase();
    const hits = SUGGESTIONS.filter(([k, d]) => !q || k.includes(q) || d.toUpperCase().includes(q)).slice(0, 8);
    if (!hits.length) { cmdSug.classList.remove('open'); return; }
    cmdSug.innerHTML = hits.map(([k, d]) => `<div class="bbg-sug-it" data-sug="${E(k)}"><b>${E(k)}</b><span>${E(d)}</span></div>`).join('');
    cmdSug.classList.add('open');
  }
  cmdInput?.addEventListener('focus', showSug);
  cmdInput?.addEventListener('input', showSug);
  cmdInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      cmdSug?.classList.remove('open');
      execCommand(cmdInput.value);
      cmdInput.value = '';
    } else if (e.key === 'Escape') {
      cmdSug?.classList.remove('open');
      cmdInput.blur();
    }
  });
  cmdGo?.addEventListener('click', () => {
    cmdSug?.classList.remove('open');
    execCommand(cmdInput?.value || '');
    if (cmdInput) cmdInput.value = '';
  });
  cmdSug?.addEventListener('mousedown', (e) => {
    const it = e.target.closest?.('[data-sug]');
    if (!it) return;
    e.preventDefault();
    cmdSug.classList.remove('open');
    execCommand(it.dataset.sug);
    if (cmdInput) cmdInput.value = '';
  });
  doc.addEventListener('click', (e) => {
    if (!e.target.closest?.('.bbg-cmd-wrap')) cmdSug?.classList.remove('open');
  });

  // Atalho '/' foca a barra de comando
  doc.addEventListener('keydown', (e) => {
    if (e.key === '/' && doc.activeElement !== cmdInput && doc.activeElement?.tagName !== 'INPUT') {
      e.preventDefault();
      cmdInput?.focus();
    }
  });

  // Botões utilitários do topo
  doc.getElementById('bbg-refresh')?.addEventListener('click', () => {
    state.cache.candles.clear();
    loadCurrentView(true);
  });
  doc.getElementById('bbg-reset-split')?.addEventListener('click', () => {
    state.splits = Object.assign({}, DEFAULT_SPLITS);
    saveSplits();
    renderWorkspace();
  });
  doc.getElementById('bbg-back-diario')?.addEventListener('click', () => {
    if (root.opener && !root.opener.closed) {
      try { root.opener.focus(); return; } catch {}
    }
    root.location.assign('./index.html');
  });

  // Relógio BRT ao vivo
  function tickClock() {
    const el = doc.getElementById('bbg-clock');
    if (!el) return;
    try {
      el.textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }) + ' BRT';
    } catch {}
  }
  tickClock();
  setInterval(tickClock, 1000);
  if (typeof root.window !== 'undefined') {
    startBinanceStream();
    setInterval(pollLiveFeeds, 5000);
    doc?.addEventListener?.('visibilitychange', () => {
      if (!doc.hidden) { startBinanceStream(); pollLiveFeeds(); }
    });
  }

  // Canal de sincronização unificada com a conta e Profit do Diário principal
  let bridgeBc = null;
  try {
    bridgeBc = new BroadcastChannel('diario-terminal-v1563');
    bridgeBc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'navigate') {
        applyParams(msg);
        try { root.focus(); } catch {}
      } else if (msg.type === 'dt1575:account-sync') {
        applyAccountSync(msg);
      }
    };
  } catch {}

  root.addEventListener('message', (ev) => {
    try {
      if (ev.origin !== root.location.origin) return;
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'dt1563:navigate') {
        applyParams(msg);
      } else if (msg.type === 'dt1575:account-sync') {
        applyAccountSync(msg);
      }
    } catch {}
  });

  // Pede sincronização imediata da conta e Profit ao app principal (iframe ou janela PC)
  try {
    if (root.opener && !root.opener.closed && root.opener.SESS) {
      applyAccountSync({
        user: { uid: root.opener.SESS.uid || null, email: root.opener.SESS.email || '' },
        edgeAt: root.opener.SESS.at || null,
        edgeExp: Number(root.opener.SESS.exp || 0),
        profit: root.opener.CQ?.pf || {},
        profitSaved: root.opener.CQ?.saved || {}
      });
    }
  } catch {}
  try { if (root.parent && root.parent !== root) root.parent.postMessage({ type: 'dt1575:request-sync' }, root.location.origin); } catch {}
  try { if (bridgeBc) bridgeBc.postMessage({ type: 'dt1575:request-sync' }); } catch {}

  // Boot inicial via query string
  const qs = new URLSearchParams(root.location.search);
  const isEmbedded = qs.get('embed') === '1' || (() => { try { return root.self !== root.top; } catch { return true; } })();
  if (isEmbedded) {
    doc.body?.classList?.add('bbg-embedded');
    const backBtn = doc.getElementById('bbg-back-diario');
    if (backBtn) backBtn.style.display = 'none';
  }
  applyParams({
    fn: qs.get('fn') || 'GIP',
    tk: qs.get('tk') || 'IBOV',
    est: qs.get('est') || '',
    cen: qs.get('cen') || '',
    tks: qs.get('tks') || '',
    a: qs.get('a') || '',
    b: qs.get('b') || '',
    op: qs.get('op') || '',
    cmd: qs.get('cmd') || ''
  });

  root.DiarioTerminalProApp = Object.freeze({ VERSION: 'v1584', execCommand, applyParams, state });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
