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
  // v1648: barra diária carimbada à 00:00 UTC (câmbio e cripto no Yahoo) é o dia UTC; em Brasília cairia no dia anterior
  // e desalinharia o dólar das ações por 1 pregão (beta, correlação, último candle).
  const diaBarra = (ts) => {
    const d = parseTs(ts);
    if (!d) return '';
    return d.getTime() % 86400000 === 0 ? d.toISOString().slice(0, 10) : brtDateKey(ts);
  };
  // v1648: cotação do Profit só vale como "ao vivo" até 180 s após o próprio carimbo 'em'
  const PROFIT_MAX_IDADE_MS = 180000;
  const profitFresco = (q, agora = Date.now()) => {
    if (!q || !(num(q.px ?? q.preco ?? q.ult) > 0)) return false;
    const ts = Date.parse(q.em || '');
    if (!Number.isFinite(ts)) return false;
    const idade = agora - ts;
    return idade <= PROFIT_MAX_IDADE_MS && idade >= -60000;
  };
  // v1652: dados únicos — preço (DiarioPreco), fundamentos e macro (DiarioDados) com a mesma regra do app.
  // Sem os módulos (testes que carregam só este arquivo) cada tela cai no cálculo antigo.
  const dadosUnicos = () => root.DiarioDados || null;
  const macroUnico = (nome) => { try { const f = dadosUnicos()?.macro?.[nome]; return typeof f === 'function' ? f() : null; } catch { return null; } };
  /* v1805: Terminal aberto pelo app (janela, quadro ou painel): a cotação sai do mesmo lugar central do app
     (DiarioMarketData e DiarioPreco de lá), para a fita, o Início e o Terminal mostrarem o mesmo número. */
  function appCentral() {
    const vistos = new Set();
    for (const f of [() => root.opener, () => root.parent, () => root.parent?.opener, () => root.top?.opener]) {
      let w = null;
      try { w = f(); } catch { w = null; }
      if (!w || w === root || vistos.has(w)) continue;
      vistos.add(w);
      try { if (!w.closed && w.location.origin === root.location.origin && w.DiarioMarketData && typeof w.DiarioMarketData.get === 'function') return w; } catch {}
    }
    return null;
  }
  /** v1652: preço único de uma ação (B3 ou EUA) no formato que as telas do Terminal usam: {px, ant, d1, fonte, at}. */
  function precoUnico(tk, mk) {
    const P = (typeof appCentral === 'function' ? appCentral()?.DiarioPreco : null) || root.DiarioPreco; // v1805
    if (!P || typeof P.get !== 'function') return undefined; // undefined = módulo ausente (usa o caminho antigo)
    let q = null;
    try { q = P.get(tk, mk); } catch { q = null; }
    const px = num(q?.px);
    if (!(px > 0)) return null;
    const d1 = num(q.d1);
    const ant = num(q.ant ?? q.fechamentoAnterior) ?? (d1 != null ? px / (1 + d1 / 100) : null);
    return { px, ant, d1: d1 ?? (ant > 0 ? (px / ant - 1) * 100 : null), fonte: q.fonte || (q.src === 'Profit' ? 'Profit' : 'TradingView'), at: q.at || null };
  }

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
    DXY: { cf: 'DXY', nome: 'Índice do dólar (DXY)', dec: 3 },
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
  // v1730: painel do MONTAR (terminal.html?pane=1 dentro do Terminal). Lê a rede e as cotações pelo Terminal de fora:
  // seis painéis abertos pedem à nuvem o mesmo que um só.
  const PANE = (() => { try { return new URLSearchParams(root.location.search).get('pane') === '1' && root.parent !== root && root.parent.DiarioTerminalProApp ? root.parent : null; } catch { return null; } })();
  if (PANE) root.fetch = (u, o) => PANE.fetch(typeof u === 'string' ? u : u?.url || String(u), o);

  const state = {
    fn: 'GIP',
    tk: 'IBOV',
    per: '1D',
    chartMode: 'area', // 'area' | 'candle'
    showMA: true,
    showEvents: true,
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
    bibAba: 'estrategias', // v1637: estrategias | valuation | qualidade | selecao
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

  // v1652: ponte do Profit para o DiarioPreco, que lê CQ.pf (fresco) e CQ.saved (último conhecido).
  // O terminal.html não tem o CQ do app: o Terminal cria o seu e espelha liveProfit/liveProfitSaved nele.
  // Se já existe um CQ (de quem abriu/embutiu), não mexe.
  let cqDoTerminal = null;
  try { if (!root.CQ) { cqDoTerminal = { pf: {}, saved: {}, d: {} }; root.CQ = cqDoTerminal; } } catch {}
  function espelharProfitCQ() {
    if (!cqDoTerminal || root.CQ !== cqDoTerminal) return;
    Object.assign(cqDoTerminal.pf, state.cache.liveProfit || {});
    Object.assign(cqDoTerminal.saved, state.cache.liveProfitSaved || {});
  }
  // v1652: entrega ao DiarioDados os arquivos de macro que o Terminal já carregou (sem novo pedido de rede).
  function alimentarDadosUnicos() {
    const D = dadosUnicos();
    if (!D || typeof D.alimentar !== 'function') return;
    try {
      const jurItens = state.cache.cotacoes?.jur;
      D.alimentar({
        juros: state.cache.juros && (state.cache.juros.selic || state.cache.juros.cdi) ? state.cache.juros : null,
        fred: state.cache.fredEua?.series ? state.cache.fredEua : null,
        jur: Array.isArray(jurItens) && jurItens.length ? { itens: jurItens, em: state.cache.cotacoesUpdatedAt ? new Date(state.cache.cotacoesUpdatedAt).toISOString() : null } : null,
        macroFiscal: state.cache.macroFiscal?.brasil ? state.cache.macroFiscal : null
      });
    } catch {}
  }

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

  /** Projeção cilíndrica de Miller recortada entre 84°N e 57°S; pontos a menos de `tol` px do anterior são descartados. */
  function topoParaPaths(topo, W = 1000, tol = 0.7) {
    const tr = topo?.transform, arcsQ = Array.isArray(topo?.arcs) ? topo.arcs : [];
    const geoms = topo?.objects?.countries?.geometries || [];
    if (!arcsQ.length || !geoms.length) throw new Error('Mapa vazio.');
    const miller = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
    const yN = miller(84), yS = miller(-57), H = Math.round(W * (yN - yS) / (2 * Math.PI));
    const px = (lon, lat) => [((lon + 180) / 360) * W, ((yN - miller(Math.max(-57, Math.min(84, lat)))) / (yN - yS)) * H];
    const arcs = arcsQ.map((a) => { let x = 0, y = 0; return a.map((p) => { if (tr) { x += p[0]; y += p[1]; return px(x * tr.scale[0] + tr.translate[0], y * tr.scale[1] + tr.translate[1]); } return px(p[0], p[1]); }); });
    const arco = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
    const anel = (idx) => { const pts = []; idx.forEach((i, k) => { const a = arco(i); pts.push(...(k ? a.slice(1) : a)); }); return pts; };
    const dAnel = (pts) => {
      if (pts.length < 3) return '';
      let s = '', lx = NaN, ly = NaN, n = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = pts[i];
        if (i && i < pts.length - 1 && Math.abs(x - lx) < tol && Math.abs(y - ly) < tol) continue;
        if (i && Math.abs(x - lx) > W / 2) { s += 'M'; } else s += i ? 'L' : 'M'; // atravessa a linha de data: começa outro trecho
        s += Math.round(x * 10) / 10 + ',' + Math.round(y * 10) / 10; lx = x; ly = y; n++;
      }
      return n >= 3 ? s + 'Z' : '';
    };
    const paises = geoms.map((g) => {
      const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
      const d = polys.map((p) => p.map((r) => dAnel(anel(r))).join('')).join('');
      return { id: String(g.id ?? ''), n: String(g.properties?.name || ''), d };
    }).filter((p) => p.d && p.n !== 'Antarctica');
    return { w: W, h: H, paises };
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
    /* v1684: o desenho vem direto do atlas público (Natural Earth). A rota do Worker exige login e o Terminal pede
       sem login: sem cópia salva no aparelho, o mapa virava uma grade de quadradinhos. */
    let fresh = null;
    for (const u of ['https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json', 'https://unpkg.com/world-atlas@2.0.2/countries-110m.json']) {
      try { fresh = topoParaPaths(await fetchJson(u, { cache: 'force-cache' }, 15000)); break; } catch {}
    }
    if (!fresh) fresh = await cfTerminal('mapa', {});
    if (fresh && Array.isArray(fresh.paises) && fresh.paises.length) {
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
      if (Array.isArray(d?.itens)) {
        state.cache.noticias = d.itens;
        state.cache.noticiasDesatualizado = d.desatualizado === true; // v1648: worker marca feed parado (>15 min)
        return d.itens;
      }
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
      if (d && (d.selic || d.curva)) { state.cache.juros = d; alimentarDadosUnicos(); return d; } // v1652: Selic/CDI únicos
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
    if (!state.cache.fredEua) { state.cache.fredEua = await fetchPublicJson('fred-eua.json'); alimentarDadosUnicos(); } // v1652: Fed/Treasuries únicos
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
    if (!state.cache.macroFiscal) { state.cache.macroFiscal = await fetchPublicJson('macro-fiscal.json'); alimentarDadosUnicos(); } // v1652: reserva do BCB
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
    // v1652: Selic única (DiarioDados: BCB /v1/juros → macro-fiscal); sem ela, a do retrato
    const selic = dadosUnicos()?.macro?.valor?.('selic') ?? (num(snap?.brasil?.selic?.valor) || b.selic);
    const ntnb = dadosUnicos()?.macro?.valor?.('ntnb') ?? b.ntnb_real; // v1699: a do dia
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
    if (!state.cache.cvmReleases) {
      const j = state.cache.cvmReleases = await fetchPublicJson('cvm-releases.json');
      // v1751: a CVM junta vários assuntos com "||"; na tela vira " · ".
      for (const x of Object.values(j?.itens || {})) for (const r of x?.releases || []) if (typeof r.titulo === 'string') r.titulo = r.titulo.replace(/\s*\|\|\s*/g, ' · ');
    }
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
    if (Array.isArray(msg.opcoes) && msg.opcoes.length) { // v1652: grade da ponte do Profit (a mesma do Research)
      const m = {};
      for (const r of msg.opcoes) if (r && r.ativo && Array.isArray(r.series)) m[String(r.ativo).toUpperCase()] = r;
      state.cache.opcPonte = m;
    }
    if (msg.carteira && typeof msg.carteira === 'object') state.cache.carteira = msg.carteira; // v1730: PORT e ALRT
    if (Array.isArray(msg.alertas)) { state.cache.alertas = msg.alertas; try { doc.dispatchEvent(new CustomEvent('dt1730:conta')); } catch {} }
    if (msg.profitSaved && typeof msg.profitSaved === 'object') {
      state.cache.liveProfitSaved = Object.assign({}, state.cache.liveProfitSaved || {}, msg.profitSaved);
    }
    espelharProfitCQ(); // v1652: DiarioPreco lê o Profit do CQ (vale também para o caminho da janela que abriu o Terminal)
    const hasFresh = Object.values(state.cache.liveProfit || {}).some((q) => profitFresco(q)); // v1648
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
    /* v1683: mercado fechado, o Profit não manda preço novo: 5 min em vez de 5 s. */
    if ((window.DiarioNuvem?.nivel?.() || 0) > 0 && state.cache.liveProfitSaved && Date.now() - (state.cache.profitEm || 0) < 300000) return false;
    state.cache.profitEm = Date.now();
    try {
      const res = await fetchJson(PROFIT_EDGE, {
        headers: { Authorization: 'Bearer ' + acc.edgeAt },
        cache: 'no-store'
      }, 4000);
      if (res && res.ok === true && Array.isArray(res.cotacoes) && res.cotacoes.length) {
        const age = Date.now() - Date.parse(res.received_at || '');
        if (!Number.isFinite(age) || (age >= -60000 && age <= 180000)) {
          const fresh = {};
          const saved = {};
          const idxMap = { BVSP: 'IBOV', '^BVSP': 'IBOV', IBOVESPA: 'IBOV', 'IBOV.SA': 'IBOV', IBRX: 'IBXX', IBRX100: 'IBXX', IBX100: 'IBXX', 'IBXX.SA': 'IBXX' };
          for (const o of res.cotacoes) {
            const s = String(o?.ticker || '').toUpperCase();
            const px = num(o?.ult);
            if (!s || !(px > 0)) continue;
            const d1 = num(o?.var);
            const em = o?.updated_at || res.received_at;
            trackTick(s, px);
            const entry = { px, d1, tk: s, em };
            saved[s] = entry;
            if (idxMap[s] && !saved[idxMap[s]]) saved[idxMap[s]] = entry;
            const ts = Date.parse(em || '');
            if (!Number.isFinite(ts) || (Date.now() - ts) <= 180000) {
              fresh[s] = entry;
              if (idxMap[s] && !fresh[idxMap[s]]) fresh[idxMap[s]] = entry;
            }
          }
          if (Object.keys(saved).length) state.cache.liveProfitSaved = Object.assign({}, state.cache.liveProfitSaved || {}, saved);
          if (Object.keys(fresh).length) state.cache.liveProfit = Object.assign({}, state.cache.liveProfit || {}, fresh);
          espelharProfitCQ(); // v1652: mesma cotação do Profit no DiarioPreco
          if (Object.keys(fresh).length) {
            state.cache.liveSources.profit = true;
            return true;
          }
        }
      }
    } catch {}
    return false;
  }

  // v1648: estado da sessão pelo calendário oficial (src/shared/sessoes-mercado.js → window.DiarioSessoes).
  // Retorna 'aberto' | 'fechado'; sem o helper, cai no fim de semana em São Paulo.
  function sessaoEstadoV1648(inst = 'B3', agora = Date.now()) {
    try {
      const S = root.DiarioSessoes;
      if (S && typeof S.session === 'function') {
        if (inst === 'B3') {
          const b3 = S.session('B3', agora), win = S.session('WIN', agora);
          if (b3?.state === 'regular' || b3?.state === 'leilao' || win?.phase === 'during') return 'aberto';
          if (b3?.state && b3.state !== 'desconhecido') return 'fechado';
        } else {
          const st = S.session(inst, agora);
          if (st?.state === 'fechado') return 'fechado';
          if (st?.state && st.state !== 'desconhecido') return 'aberto';
        }
      }
    } catch {}
    const dia = new Date(agora).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Sao_Paulo' });
    return dia === 'Sat' || dia === 'Sun' ? 'fechado' : 'aberto';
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
      if (state.cache.liveSources.profit && Object.values(state.cache.liveProfit || {}).some((q) => profitFresco(q))) srcs.unshift('Profit'); // v1648: pill só com cotação fresca
      const accLabel = state.cache.account?.email ? (String(state.cache.account.email).split('@')[0] + ' · ') : (state.cache.account?.uid ? 'Conta · ' : '');
      let horaLive = '';
      try { horaLive = new Date(state.cache.cotacoesUpdatedAt || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }) + ' · '; } catch {}
      // v1648: só Profit fresco é tempo real; TradingView (B3) tem ~15 min de atraso; fora do pregão, "Fechado"
      const profitVivo = srcs[0] === 'Profit';
      const rotuloVivo = profitVivo ? '● Ao Vivo · ' : (sessaoEstadoV1648('B3') === 'fechado' ? '● Fechado · ' : '● Atrasado 15 min · ');
      setStatus(rotuloVivo + horaLive + accLabel + srcs.join(' + '), 'ok');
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

  /* v1730: no painel, preço ao vivo, conta e velas são os do Terminal de fora. */
  if (PANE) for (const k of ['cotacoes', 'cotacoesUpdatedAt', 'liveCripto', 'liveProfit', 'liveProfitSaved', 'liveSources', 'account', 'candles', 'opcPonte', 'profitEm', 'carteira', 'alertas']) {
    Object.defineProperty(state.cache, k, { configurable: true, enumerable: true, get: () => PANE.DiarioTerminalProApp.state.cache[k], set: (v) => { PANE.DiarioTerminalProApp.state.cache[k] = v; } });
  }
  const usaTk = (fn = state.fn) => fn === 'GIP' || fn === 'FICHA' || fn === 'OMON' || !!EXT_FNS.get(fn)?.tk;
  /** Toque num ativo dentro de uma lista do painel: vai para o grupo da mesma cor. Verdadeiro se alguém recebeu. */
  const mandaGrupo = (tk) => { try { return !!(PANE && tk && !usaTk() && root.frameElement?.__envia?.(normTicker(tk))); } catch { return false; } };

  function startBinanceStream() {
    if (PANE || typeof WebSocket === 'undefined' || binanceWs) return;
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

  let lastProfitClosedPoll = 0;
  function b3AbertaTerm1681() {
    const s = root.DiarioSessoes?.session?.('B3', Date.now());
    if (s?.verified) return !['fechado', 'post'].includes(s.state);
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
      if (p.weekday === 'Sat' || p.weekday === 'Sun') return false;
      const m = Number(p.hour) * 60 + Number(p.minute);
      return m >= 540 && m <= 1110;
    } catch { return true; }
  }
  async function pollLiveFeeds() {
    if (typeof doc !== 'undefined' && doc?.hidden) return;
    if (livePollInFlight) return;
    livePollInFlight = true;
    try {
      if (PANE) { espelharProfitCQ(); scheduleLiveRefresh(); const x = EXT_FNS.get(state.fn); if (x?.live) await x.live(extApi); return; }
      const deveProfit = b3AbertaTerm1681() || Date.now() - lastProfitClosedPoll >= 900000;
      if (deveProfit && !b3AbertaTerm1681()) lastProfitClosedPoll = Date.now();
      const [cot, edgeOk, localOk] = await Promise.all([
        // v1681: listas públicas a cada 10 s (é o tempo de vida delas na nuvem); Profit e Binance seguem no ritmo rápido.
        Date.now() - (state.cache.cotacoesUpdatedAt || 0) >= 9500 ? ensureCotacoes(true) : state.cache.cotacoes,
        deveProfit ? pollProfitEdge() : Promise.resolve(false),
        fetch('http://127.0.0.1:8766/health', { signal: AbortSignal.timeout(800) }).then((r) => r.ok).catch(() => false)
      ]);
      if (cot) state.cache.liveSources.cloudflare = true;
      // v1648: Profit conta como fonte viva só se há cotação com menos de 180 s (cache velho não mantém o selo)
      const hasProfitCache = Object.values(state.cache.liveProfit || {}).some((q) => profitFresco(q));
      state.cache.liveSources.profit = !!((edgeOk || localOk || hasProfitCache) && hasProfitCache);
      scheduleLiveRefresh();
      const extLive = EXT_FNS.get(state.fn);
      if (extLive?.live) await extLive.live(extApi);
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
    await certificarFundBr();
    return state.cache.fundBr;
  }
  /* v1751: os mesmos números do Research. Cada linha passa pela ficha oficial (Fiscal dos Dados) antes de chegar à FICHA,
   * BQ, RV, EQS, PESQ, WPE e às outras telas. Sem isto, o dividendo da WEG saía 4,2% aqui e 0,85% lá. Sem a ficha, tenta de novo na próxima tela. */
  async function certificarFundBr() {
    const fb = state.cache.fundBr, D = dadosUnicos();
    if (!Array.isArray(fb?.rows) || fb.certificado || typeof D?.certificarLinha !== 'function') return;
    try {
      if (!D.fiscal?.()?.br) { const f = await fetchPublicJson('fiscal-dados.json'); if (f?.br) D.alimentar({ fiscal: f }); }
      if (!D.fiscal?.()?.br || fb.certificado) return;
      /* v1754: a base dos Rankings (preço, momento e oscilação) entra por cima da coleta do Terminal. É ela que faz a nota daqui ser a mesma de lá. */
      let sc = null; for (const url of [URL_FUND_BR, URL_FUND_BR_RESERVA]) { try { sc = await fetchJson(url, { credentials: 'omit' }, 15000); } catch { sc = null; } if (sc?.universe_rows?.length) break; }
      const S = new Map((sc?.universe_rows || []).map((r) => [r.ticker, r])), cheio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ''));
      const vistos = new Set(fb.rows.map((r) => r.ticker)), todas = [...fb.rows.map((r) => (S.has(r.ticker) ? { ...r, ...cheio(S.get(r.ticker)) } : r)), ...[...S.values()].filter((r) => !vistos.has(r.ticker))];
      fb.rows = todas.map((r) => D.certificarLinha(r)); fb.certificado = true;
    } catch { /* fica a coleta, como antes */ }
  }
  const SETOR_PT = {'Finance':'Financeiro','Energy Minerals':'Petróleo e gás','Non-Energy Minerals':'Mineração e siderurgia','Utilities':'Energia e saneamento','Retail Trade':'Varejo','Consumer Non-Durables':'Consumo básico','Consumer Durables':'Bens duráveis','Consumer Services':'Serviços ao consumidor','Process Industries':'Indústria de base','Producer Manufacturing':'Bens de capital','Transportation':'Transporte e logística','Technology Services':'Tecnologia','Electronic Technology':'Tecnologia (hardware)','Health Services':'Saúde','Health Technology':'Saúde (farma)','Communications':'Telecom','Industrial Services':'Serviços industriais','Commercial Services':'Serviços','Distribution Services':'Distribuição','Miscellaneous':'Outros','Government':'Governo'};
  const setorPT = (x) => SETOR_PT[x] || x;
  // v1654: fundamentos dos EUA na FICHA — a mesma base do Research (screener US no Cloudflare, com a cópia
  // do GitHub de reserva) e o mesmo consenso; os números saem de DiarioDados.fundamentosUS, iguais às duas telas.
  const URL_FUND_BR = 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=BR&snapshot=1&universe=1';
  const URL_FUND_BR_RESERVA = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/screeners-BR.json';
  const URL_FUND_US = 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=US&snapshot=1&universe=1';
  const URL_FUND_US_RESERVA = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/screeners-US.json';
  async function ensureFundUs() {
    if (state.cache.fundUs) return state.cache.fundUs;
    let j = null;
    for (const url of [URL_FUND_US + '&v=v1169-' + Math.floor(Date.now() / (30 * 60000)), URL_FUND_US_RESERVA]) {
      try { j = await fetchJson(url, { cache: 'no-store', credentials: 'omit' }, 15000); } catch { j = null; }
      if (j && Array.isArray(j.universe_rows) && j.universe_rows.length) break;
      j = null;
    }
    const mapa = {};
    for (const r of j?.universe_rows || []) if (r?.ticker) mapa[String(r.ticker).toUpperCase()] = r;
    state.cache.fundUs = { em: j?.last_update || null, mapa };
    if (!state.cache.consensoBtc) { try { state.cache.consensoBtc = await fetchPublicJson('consenso-btc.json'); } catch {} }
    return state.cache.fundUs;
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
            // v1805: item mais velho que o da leitura anterior não volta no tempo (cache mais velho da borda)
            const mesclar = root.DiarioPreco?.mesclarItens;
            const itens = typeof mesclar === 'function' ? mesclar(state.cache.cotacoes?.[abas[i]] || [], r.value.itens) : r.value.itens;
            out[abas[i]] = itens;
            out.all.push(...itens);
            okCount++;
          } else if (state.cache.cotacoes?.[abas[i]]?.length) {
            out[abas[i]] = state.cache.cotacoes[abas[i]];
            out.all.push(...state.cache.cotacoes[abas[i]]);
          }
        });
        if (okCount > 0 || !state.cache.cotacoes) {
          state.cache.cotacoes = out;
          if (okCount > 0) state.cache.cotacoesUpdatedAt = Date.now();
          alimentarDadosUnicos(); // v1652: Treasuries do dia (aba jur) para o DiarioDados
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
  // v1652: ação dos EUA (ticker simples, não é índice/par/cripto conhecido) — usa o preço único do mercado 'US'
  const ehAcaoUs = (u) => /^[A-Z]{1,5}(\.[A-Z])?$/.test(u) && !SYMBOL_ALIASES[u] && !CRIPTO_LIST.some((c) => c.tk === u) && !(state.cache.liveCripto || {})[u + 'USDT'];
  /** v1652: preço único do símbolo do gráfico (só ações B3/EUA); null para índices, câmbio e cripto. */
  function precoUnicoSym(sym) {
    if (!sym) return null;
    const disp = String(sym.disp || '').toUpperCase().trim();
    if (!disp || SYMBOL_ALIASES[disp]) return null;
    if (isBRTicker(disp)) return precoUnico(String(sym.cf || disp).toUpperCase().trim(), 'BR') || null;
    if (ehAcaoUs(disp)) return precoUnico(disp, 'US') || null;
    return null;
  }
  /* v1705: fechamento anterior que veio junto com a cotação. A série do gráfico pode vir sem o pregão de ontem, e aí a variação do dia saía errada (IBOV −1,05% no gráfico e −0,19% na tabela). */
  function antDaCotacao(q) {
    if (!q) return null;
    const a = num(q.ant ?? q.fec ?? q.fechamentoAnterior), p = num(q.px ?? q.preco ?? q.ult), d = num(q.d1 ?? q.chg ?? q.var);
    return a > 0 ? a : p > 0 && d != null && d > -99 ? p / (1 + d / 100) : null;
  }
  function getLivePriceForSym(sym, comAnterior = false) {
    if (!sym) return null;
    // v1652: ação da B3/EUA → mesma regra do app (Profit fresco → o mais novo entre Profit salvo e a rota pública)
    const pu = precoUnicoSym(sym);
    if (pu && pu.px > 0) return comAnterior ? antDaCotacao(pu) : pu.px;
    const disp = String(sym.disp || '').toUpperCase().trim();
    const cf = String(sym.cf || disp).toUpperCase().trim();
    const baseCrypto = disp.replace(/USDT?$/i, '');
    const pf = state.cache.liveProfit || {};
    const cr = state.cache.liveCripto || {};
    const liveIdx = buildQuoteIndex(extractMarketRows());
    // v1648: Profit só entra se fresco (≤180 s); o salvo (pfSaved) é último fechamento, não preço vivo → fora daqui
    const pfOk = (q) => (profitFresco(q) ? q : null);
    const idxAlias = ({ BVSP: 'IBOV', '^BVSP': 'IBOV', IBOVESPA: 'IBOV', IBRX: 'IBXX', IBRX100: 'IBXX', IBX100: 'IBXX' })[disp] || disp;
    const candidates = [
      pfOk(pf[disp]), pfOk(pf[cf]), pfOk(pf[disp.replace(/\.SA$/, '')]), pfOk(pf[idxAlias]),
      cr[disp], cr[disp + 'USDT'], cr[baseCrypto + 'USDT'],
      liveIdx.get(disp), liveIdx.get(cf), liveIdx.get(disp.replace(/\//g, ''))
    ];
    for (const hit of candidates) {
      const p = num(hit?.px ?? hit?.preco ?? hit?.ult ?? hit?.c);
      if (p != null && p > 0) return comAnterior ? antDaCotacao(hit) : p;
    }
    if (comAnterior) return null;
    try {
      const fh = root.useFinnhubTicker?.get?.(disp === 'USDBRL' ? 'USD/BRL' : disp) || root.useFinnhubTicker?.get?.(cf);
      const pf = num(fh?.px);
      if (pf != null && pf > 0) return pf;
    } catch {}
    try {
      const itk = root.DiarioItickVivo?.get?.(disp) || root.DiarioItickVivo?.get?.(cf);
      const p = num(itk?.px ?? itk?.preco);
      if (p != null && p > 0) return p;
    } catch {}
    return null;
  }

  function syncLiveCandle(cd) {
    if (!cd || !Array.isArray(cd.rows) || !cd.rows.length) return null;
    const livePx = getLivePriceForSym(cd.sym);
    if (livePx == null || !(livePx > 0)) return cd.rows[cd.rows.length - 1]?.c ?? null;
    const last = cd.rows[cd.rows.length - 1];
    // v1648: só funde o preço vivo se o último candle é de HOJE (fuso de São Paulo); não sobrescreve barra de dia passado
    const hojeBr = brtDateKey(Date.now());
    if (!last || (brtDateKey(last.t) !== hojeBr && diaBarra(last.t) !== hojeBr)) return last?.c ?? null;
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
    ctx.strokeStyle = '#ffa028';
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
      drawMA(20, 'rgba(255,160,40,0.85)');
      drawMA(50, 'rgba(0,212,255,0.75)');
    }

    if (state.showEvents && root.DiarioTerminalEventosGrafico?.desenhar) {
      root.DiarioTerminalEventosGrafico.desenhar(ctx, { rows, xAt, padT, padB, H, tk: state.tk, brtDateKey, isIntraday });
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
      ctx.strokeStyle = 'rgba(255,160,40,0.65)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, H - padB); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, cy); ctx.lineTo(W - padR, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffa028';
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
        const evTip = state.showEvents ? (root.DiarioTerminalEventosGrafico?.tooltipHtml?.(state.tk, brtDateKey(r.t)) || '') : '';
        tip.innerHTML = `<div class="amb">${E(fmtDt(r.t, state.chartData.iv === '5m'))}</div>` +
          `<div>Ab <b>${fmtN(r.o, dec)}</b> · Mx <b>${fmtN(r.h, dec)}</b></div>` +
          `<div>Mn <b>${fmtN(r.l, dec)}</b> · Fec <b>${fmtN(r.c, dec)}</b></div>${evTip}`;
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
      ctx.strokeStyle = '#ffa028'; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(padL, yMean); ctx.lineTo(W - padR, yMean); ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '10px "JetBrains Mono", monospace'; ctx.fillStyle = '#ffa028';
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
      ctx.strokeStyle = '#ffa028'; ctx.lineWidth = 1.6; ctx.stroke();

      // Marca do último valor
      const yLast = H - padB - ((stats.last - minS) / Math.max(1e-6, maxS - minS)) * (H - padT - padB);
      ctx.strokeStyle = '#ffffff'; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(padL, yLast); ctx.lineTo(W - padR, yLast); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // v1805: posições do eixo X com um ano só uma vez, sem encostar no rótulo anterior (minPx).
  // v1805: nome do termômetro de capitulação em português (o arquivo antigo do Worker ainda pode chegar em inglês).
  const ptExtremo = (t) => String(t ?? '').replace(/Capitulation Pressure Index/g, 'Índice de Pressão de Capitulação');
  function rotulosAnoEixo(serie, xAt, minPx = 40) {
    const out = [];
    let ultAno = '', ultX = -Infinity;
    (Array.isArray(serie) ? serie : []).forEach((p, i) => {
      const ano = String(p?.d || '').slice(0, 4);
      if (!/^\d{4}$/.test(ano) || ano === ultAno) return;
      ultAno = ano;
      const x = xAt(i);
      if (x - ultX < minPx) return;
      ultX = x;
      out.push({ i, ano });
    });
    return out;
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

    // Eixo X (anos). v1805: um rótulo por ano, na primeira semana dele; antes o passo fixo repetia "2018 2018".
    ctx.textAlign = 'center';
    for (const { i, ano } of rotulosAnoEixo(serie, xAt, 40)) ctx.fillText(ano, xAt(i), H - 7);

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
  // v1805: o mapa-múndi traz o nome em inglês; o título do país sai em português (código ISO numérico → região → Intl).
  const ISO_NUM_A2 = '004AF,008AL,010AQ,012DZ,016AS,020AD,024AO,028AG,031AZ,032AR,036AU,040AT,044BS,048BH,050BD,051AM,052BB,056BE,060BM,064BT,068BO,070BA,072BW,074BV,076BR,084BZ,086IO,090SB,092VG,096BN,100BG,104MM,108BI,112BY,116KH,120CM,124CA,132CV,136KY,140CF,144LK,148TD,152CL,156CN,158TW,162CX,166CC,170CO,174KM,175YT,178CG,180CD,184CK,188CR,191HR,192CU,196CY,203CZ,204BJ,208DK,212DM,214DO,218EC,222SV,226GQ,231ET,232ER,233EE,234FO,238FK,239GS,242FJ,246FI,248AX,250FR,254GF,258PF,260TF,262DJ,266GA,268GE,270GM,275PS,276DE,288GH,292GI,296KI,300GR,304GL,308GD,312GP,316GU,320GT,324GN,328GY,332HT,334HM,336VA,340HN,344HK,348HU,352IS,356IN,360ID,364IR,368IQ,372IE,376IL,380IT,384CI,388JM,392JP,398KZ,400JO,404KE,408KP,410KR,414KW,417KG,418LA,422LB,426LS,428LV,430LR,434LY,438LI,440LT,442LU,446MO,450MG,454MW,458MY,462MV,466ML,470MT,474MQ,478MR,480MU,484MX,492MC,496MN,498MD,499ME,500MS,504MA,508MZ,512OM,516NA,520NR,524NP,528NL,531CW,533AW,534SX,535BQ,540NC,548VU,554NZ,558NI,562NE,566NG,570NU,574NF,578NO,580MP,581UM,583FM,584MH,585PW,586PK,591PA,598PG,600PY,604PE,608PH,612PN,616PL,620PT,624GW,626TL,630PR,634QA,638RE,642RO,643RU,646RW,652BL,654SH,659KN,660AI,662LC,663MF,666PM,670VC,674SM,678ST,682SA,686SN,688RS,690SC,694SL,702SG,703SK,704VN,705SI,706SO,710ZA,716ZW,724ES,728SS,729SD,732EH,740SR,744SJ,748SZ,752SE,756CH,760SY,762TJ,764TH,768TG,772TK,776TO,780TT,784AE,788TN,792TR,795TM,796TC,798TV,800UG,804UA,807MK,818EG,826GB,831GG,832JE,833IM,834TZ,840US,850VI,854BF,858UY,860UZ,862VE,876WF,882WS,887YE,894ZM';
  let isoNumA2 = null, nomesRegiao = null;
  function nomePaisPt(id, mgd, nomeEn) {
    const k = String(id ?? '').padStart(3, '0');
    const n = mgd?.paises?.[k]?.n || MAP_COUNTRIES[k]?.n;
    if (n) return n;
    try {
      if (!isoNumA2) isoNumA2 = new Map(ISO_NUM_A2.split(',').map((x) => [x.slice(0, 3), x.slice(3)]));
      if (!nomesRegiao) nomesRegiao = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
      const a2 = isoNumA2.get(k) || (/kosovo/i.test(String(nomeEn || '')) ? 'XK' : null);
      const pt = a2 ? nomesRegiao.of(a2) : null;
      if (pt && pt !== a2) return pt;
    } catch {}
    return String(nomeEn || '');
  }
  function renderMapHtml(fullMode) {
    const MG = root.DiarioMacroGlobal;
    const mgd = macroGlobalComFed(state.cache.macroGlobal); // v1652: EUA = Fed único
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
        return `<path d="${p.d}" fill="${col.c}" class="${meta ? 'clickable' : ''}${sel}"${meta ? ` data-map-sel="${p.id}"` : ''}><title>${E(nomePaisPt(p.id, mgd, p.n))} ${E(col.txt || '')}</title></path>`;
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
    const linhas0 = (MG && mgd && MG.linhasPais) ? MG.linhasPais(mgd, sel.iso) : [];
    // v1652: nos EUA a linha de juros mostra a faixa do Fed (ex.: 4,00–4,25%), a mesma das outras telas
    const fedTxt = sel.iso === '840' ? mgd?.paises?.['840']?.juros?.txt : null;
    const linhas1 = fedTxt ? linhas0.map((l, i) => (i === 0 ? [l[0], fedTxt, l[2], l[3], 'Fed (FRED)'] : l)) : linhas0;
    // v1805: o ciclo é o que o banco central já fez (BIS, 6 e 12 meses), não a aposta da próxima reunião (essa fica no COPOM e na Agenda)
    const linhas = linhas1.map((l) => (/^Ciclo:/.test(l[0]) ? [l[0], String(l[1]).replace('(6m)', 'nos últimos 6 meses'), String(l[2]).replace('(12m)', 'em 12 meses'), l[3], 'movimentos já feitos, BIS · não é previsão'] : l));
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
      if (!profitFresco(q)) continue; // v1648: Profit parado há mais de 180 s não substitui a cotação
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
    return typeof cotacaoCentral === 'function' ? cotacaoCentral(bySym) : bySym; // v1805
  }
  /** v1805: com o app aberto, cada símbolo que o app conhece usa a cotação central dele (a mesma da fita e do
   *  Início), quando ela é tão nova quanto a do Terminal. Taxas (juros) ficam com a lista do Terminal. */
  const horaDe1805 = (q) => { const t = Date.parse(q?.horarioPreco || q?.priceAt || q?.dadoEm || q?.em || ''); return Number.isFinite(t) ? t : null; };
  function cotacaoCentral(bySym) {
    const app = appCentral();
    const md = app?.DiarioMarketData;
    if (!md || app.DIARIO_DEMO) return bySym;
    const lidas = new Map();
    for (const [k, base] of [...bySym]) {
      if (isTaxaQuote(k, base)) continue;
      let ck = null;
      try { ck = md.key(k); } catch { ck = null; }
      if (!ck) continue;
      if (!lidas.has(ck)) { let q = null; try { q = md.get(ck); } catch { q = null; } lidas.set(ck, q); }
      const q = lidas.get(ck), px = num(q?.px);
      if (!(px > 0)) continue;
      const hb = horaDe1805(base), hq = horaDe1805(q);
      if (hb && hq && hq < hb - 1000) continue;
      const ant = num(q.fechamentoAnterior);
      const d1 = num(q.d1 ?? q.chg);
      bySym.set(k, Object.assign({}, base, {
        px, preco: px, d1: d1 ?? base.d1, dabs: ant > 0 ? px - ant : base.dabs,
        fechamentoAnterior: ant ?? base.fechamentoAnterior, horarioPreco: q.horarioPreco || base.horarioPreco,
        fonte: q.fonte || base.fonte, atrasoSeg: q.atrasoSeg ?? base.atrasoSeg, central: true
      }));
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
        // v1648: taxa → variação absoluta (dabs, em p.p.) e data do fechamento FRED
        const dt = String(Array.isArray(last) ? last[0] : (last?.d || last?.data || ''));
        return { px, d1: chg, dabs: pv !== null ? px - pv : null, un: '%', dp: 2, fonte: 'FRED ' + sKey, fred: true, data: dt };
      }
    }
    if (is10) {
      const u10 = num(state.cache.us10yHist?.atual?.us10y ?? state.cache.commodities?.painel_macro?.us10y);
      if (u10 !== null) return { px: u10, d1: null, dabs: null, un: '%', dp: 2, fonte: 'FRED DGS10', fred: true, data: '' };
    }
    return null;
  }

  // v1648: juros/yields → variação em pontos-base (dabs × 100), não % relativo do nível da taxa
  const TAXA_TKS = new Set(['US10Y', 'US02Y', 'US10A', 'US2A', 'US30A', 'US30Y', 'BR2A', 'BR5A', 'BR10A', 'DE10A', 'JP10A', 'USGG10YR', 'USGG2YR', 'TVC:US10Y', 'TVC:US02Y', 'TVC:US30Y', 'DI']);
  function isTaxaQuote(tk, q) {
    const u = String(tk || '').trim().toUpperCase();
    return TAXA_TKS.has(u) || /^DI1[A-Z]\d{2}/.test(u) || String(q?.un || '').trim() === '%';
  }
  function chgBp(q) {
    const d = num(q?.dabs ?? q?.d1abs ?? q?.cha);
    return d === null ? null : d * 100;
  }
  const fmtBp = (bp) => (bp === null || bp === undefined ? '—' : (bp > 0 ? '+' : '') + fmtN(bp, 1) + ' pb');
  // v1648: cotação vinda do FRED é fechamento diário, não preço "agora"
  const fredTag = (q) => {
    if (!q?.fred) return '';
    const m = String(q.data || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return ' · fechamento FRED' + (m ? ` ${m[3]}/${m[2]}` : '');
  };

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
      { grp: 'Global & Macro', tk: 'DXY', nm: 'Índice do dólar (DXY)', keys: ['DXY', 'TVC:DXY'] },
      { grp: 'Global & Macro', tk: 'US10Y', nm: 'US Treasury 10Y', keys: ['US10A', 'TVC:US10Y', 'US10Y'] },
      { grp: 'Global & Macro', tk: 'USDBRL', nm: 'Dólar / Real', keys: ['USDBRL', 'USD/BRL', 'FX_IDC:USDBRL'] },
      { grp: 'Global & Macro', tk: 'BTC', nm: 'Bitcoin / USD', keys: ['BTC', 'BTCUSD', 'BITSTAMP:BTCUSD'] }
    ];
    const bySym = buildQuoteIndex(extractMarketRows());
    let lastGrp = '';
    const rows = defaults.map((d) => {
      let hit = null;
      for (const k of d.keys) { if (bySym.has(k)) { hit = bySym.get(k); break; } }
      // v1805: linha da lista sem preço (US10Y "— —") não esconde a taxa única do ECST/WB nem a reserva do FRED
      const semPx = (q) => !q || num(q.px ?? q.preco ?? q.ultimo ?? q.v) == null;
      if (semPx(hit) && d.tk === 'US10Y') { const t = macroUnico('us10y'); if (t && num(t.v) != null) hit = { px: num(t.v), d1: null, dabs: null, un: '%', dp: 2, fonte: t.fonte, fred: /FRED/.test(String(t.fonte || '')), data: t.data }; }
      if (semPx(hit)) hit = fredFallbackQuote(d.tk) || hit;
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
      // v1648: taxa mostra variação em pb; FRED marcado como fechamento
      const taxa = hit && isTaxaQuote(d.tk, hit);
      const bp = taxa ? chgBp(hit) : null;
      const chgTxt = taxa ? fmtBp(bp) : fmtPct(chg);
      return grpHtml + `<tr class="clickable ${fRow}" data-open-tk="${E(d.tk)}"><td class="tk">${E(d.tk)}</td><td class="nm">${E(d.nm)}${E(fredTag(hit))}</td><td class="num ${fCell}">${px !== null ? fmtN(px, dec) : '—'}</td><td class="num ${clsChg(taxa ? bp : chg)} ${fCell}">${chgTxt}</td></tr>`;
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
        dp: Number.isFinite(it.dp) ? it.dp : 2,
        un: it.un || '' // v1648: unidade (US$/oz, ¢/bu, ¢/lb…)
      }));
    } else if (intelList.length) {
      src = intelList.map((it) => {
        const rawSym = String(it.simbolo || it.tk || it.ticker || '').toUpperCase();
        const hit = liveIdx.get(rawSym) || liveIdx.get(rawSym.replace(/^.*:/, '')) || null;
        return {
          tk: it.c || rawSym.replace(/^.*:/, '') || 'WTI',
          s: rawSym,
          nome: it.nome || it.titulo || rawSym,
          px: num(hit?.px ?? it.cotacao?.preco ?? it.preco ?? it.px ?? it.ultimo),
          d1: num(hit?.d1 ?? it.cotacao?.var_pct ?? it.d1 ?? it.var1d ?? it.variacao),
          dp: 2,
          un: hit?.un || it.un || it.unidade || '' // v1648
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
      return `<tr class="clickable ${fRow}" data-open-tk="${E(it.tk)}"><td class="tk">${E(it.tk)}</td><td class="nm">${E(it.nome)}</td><td class="num ${fCell}">${it.px !== null ? fmtN(it.px, it.dp) + (it.un ? ' <span class="un-1681">' + E(it.un) + '</span>' : '') : '—'}</td><td class="num ${clsChg(it.d1)} ${fCell}">${fmtPct(it.d1)}</td></tr>`;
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
      { grp: 'G10 Principais', tk: 'DXY', nm: 'Índice do dólar (DXY)', iso: '840', keys: ['DXY', 'TVC:DXY'], dec: 2 },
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
    const fedRate = fedPoliticaAtual()?.v ?? null; // v1648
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

  // v1648: juro básico dos EUA = ponto médio da faixa do Fed (FRED DFEDTARU/DFEDTARL, diário). O BIS só publica o fim do mês
  // e ficava um mês atrás depois de cada reunião (ex.: 3,88% em dez/2026 quando a faixa já era 4,00–4,25%).
  function fedPoliticaAtual() {
    // v1652: Fed único (DiarioDados.macro.fed(): faixa DFEDTARL–DFEDTARU do FRED; contas pelo ponto médio .v,
    // texto da faixa em .texto). Com o módulo carregado, nunca cai no BIS nem na taxa efetiva.
    if (dadosUnicos()) {
      const f = macroUnico('fed');
      return f && num(f.v) != null ? { v: num(f.v), d: f.data, faixa: f.texto, texto: f.texto, piso: f.piso, teto: f.teto, efetiva: f.efetiva, fonte: 'Fed (FRED)' } : null;
    }
    const u = serieFred('DFEDTARU'), l = serieFred('DFEDTARL');
    const bis = state.cache.macroGlobal?.paises?.['840']?.juros;
    if (u.length && l.length) {
      const du = u[u.length - 1], dl = l[l.length - 1];
      if (du[0] === dl[0] && (!bis?.per || du[0].slice(0, 7) >= bis.per)) return { v: (du[1] + dl[1]) / 2, d: du[0], faixa: dl[1] + '–' + du[1], fonte: 'Fed (FRED)' };
    }
    return bis?.v != null ? { v: num(bis.v), d: bis.per, fonte: 'BIS (ponto médio, fim do mês)' } : null;
  }
  // v1652: EUA no WMAP/WB/ranking = Fed único (meio da faixa), nunca o BIS do fim do mês; juro real ex-post e ex-ante
  // refeitos por Fisher com o mesmo Fed (inflação e expectativa continuam as do arquivo macro global).
  function macroGlobalComFed(mgd) {
    const p = mgd?.paises?.['840'];
    if (!p || !dadosUnicos()) return mgd;
    const fed = fedPoliticaAtual();
    if (!fed) return mgd;
    const fisher = (j, i) => (((1 + j / 100) / (1 + i / 100)) - 1) * 100;
    const jBis = num(p.juros?.v), infl = num(p.infl?.v);
    const juroReal = infl != null ? { ...(p.juroReal || {}), v: Math.round(fisher(fed.v, infl) * 100) / 100, fonte: 'cálculo Fisher: Fed (meio da faixa) vs inflação 12 meses' } : p.juroReal;
    let exAnte = p.juroRealExAnte;
    if (exAnte?.disponivel && num(exAnte.v) != null && jBis != null) {
      const expInfl = ((1 + jBis / 100) / (1 + num(exAnte.v) / 100) - 1) * 100; // expectativa embutida no cálculo do arquivo
      exAnte = { ...exAnte, v: Math.round(fisher(fed.v, expInfl) * 100) / 100 };
    }
    const juros = { ...(p.juros || {}), v: fed.v, txt: fed.texto || null, per: fed.d, ant: p.juros?.ant, antigo: false, status: 'atualizado', fonte: 'Fed (FRED, meio da faixa)' };
    return { ...mgd, paises: { ...mgd.paises, '840': { ...p, juros, juroReal, juroRealExAnte: exAnte } } };
  }
  function renderWbTable(extended = false) {
    const mgd = macroGlobalComFed(state.cache.macroGlobal); // v1652
    const paises = mgd?.paises ? Object.values(mgd.paises) : [];
    if (!paises.length) return '<div class="empty-msg">Carregando taxas soberanas globais (BIS / FMI)…</div>';
    const fedRate = fedPoliticaAtual()?.v ?? null; // v1648
    // v1648: juro 'vencido'/'defasado'/antigo não entra no ranking atual → vai para o fim, com o mês de referência
    const jVelho = (p) => !!(p.juros?.antigo || p.juros?.status === 'vencido' || p.juros?.status === 'defasado');
    const fedAt = fedPoliticaAtual();
    // v1652: com o DiarioDados o país 840 já vem com o Fed único (macroGlobalComFed); sem ele, a troca antiga
    const paisesAj = dadosUnicos() ? paises : paises.map((p) => (p.iso2 === 'US' && fedAt && fedAt.fonte.startsWith('Fed') ? { ...p, juros: { ...p.juros, v: fedAt.v, per: fedAt.d, antigo: false, status: 'atualizado' } } : p));
    const sorted = paisesAj.filter((p) => p.juros?.v != null).sort((a, b) => (jVelho(a) - jVelho(b)) || (b.juros.v - a.juros.v));
    const rows = sorted.slice(0, extended ? 24 : 18).map((p) => {
      const refVelho = jVelho(p) ? ` (ref. ${p.juros?.per || '?'})` : '';
      const fase = p.ciclo?.movimento_atual || p.ciclo?.fase || '—';
      const tend = p.ciclo?.tendencia_6m ? ' · ' + p.ciclo.tendencia_6m : '';
      const fCls = fase === 'cortando' ? 'up' : fase === 'subindo' ? 'dn' : 'flat';
      const spreadUs = (fedRate !== null && p.juros?.v != null && p.iso2 !== 'US') ? (p.juros.v - fedRate) : null;
      const exAnte = p.juroRealExAnte?.disponivel && p.juroRealExAnte?.v != null ? fmtN(p.juroRealExAnte.v, 2) + '%' : '—';
      const extra = extended
        ? `<td class="num">${exAnte}</td><td class="num ${clsChg(spreadUs)}">${spreadUs !== null ? (spreadUs > 0 ? '+' : '') + fmtN(spreadUs, 2) + ' pp' : '—'}</td>`
        : '';
      return `<tr class="clickable" data-map-jump="${E(p.iso3 || p.n)}"><td class="tk">${E(p.n)}${E(refVelho)}</td><td class="num amb">${p.juros?.txt ? E(p.juros.txt) : fmtN(p.juros?.v, 2) + '%'}</td><td class="num">${p.infl?.v != null ? fmtN(p.infl.v, 2) + '%' : '—'}</td><td class="num ${clsChg(p.juroReal?.v)}">${p.juroReal?.v != null ? fmtN(p.juroReal.v, 2) + '%' : '—'}</td>${extra}<td class="${fCls}">${E(fase + (extended ? tend : ''))}</td></tr>`;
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
    const base = rawNot.map((n) => {
      // v1648: worker manda {t, l, fonte, d, tema, fid}; link em n.l e hora em n.d (ISO)
      const tsN = Number(n.ts || 0) || Date.parse(n.d || '') || 0;
      return {
      t: n.t || n.titulo || '',
      u: n.l || n.u || n.url || n.link || '#',
      h: n.h || n.hora || (tsN ? fmtDt(tsN, true) : ''),
      ts: tsN,
      f: n.f || n.fonte || 'Wire',
      tipo: /provento|dividend|jcp/i.test(n.t || n.titulo || '') ? 'provento' : 'noticia',
      ativos: detectNewsTickers(n)
      };
    });
    const cvmCand = state.cache.cvmReleases?.itens || state.cache.cvmReleases?.releases || state.cache.cvmReleases;
    // v1648: cvm-releases.json.itens é objeto por ticker ({BBAS3: {releases: [...]}}) → achatar
    let cvmRaw = [];
    if (Array.isArray(cvmCand)) cvmRaw = cvmCand.filter(Boolean);
    else if (cvmCand && typeof cvmCand === 'object') {
      Object.entries(cvmCand).forEach(([tk, o]) => {
        (Array.isArray(o?.releases) ? o.releases : []).forEach((r) => { if (r) cvmRaw.push({ ...r, tk: r.tk || tk }); });
      });
      cvmRaw.sort((a, b) => (Date.parse(b.data || b.dt || '') || 0) - (Date.parse(a.data || a.dt || '') || 0));
    }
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

    // v1648: feed parado no worker → avisar "atrasado" em vez de parecer ao vivo
    const atrasoHtml = state.cache.noticiasDesatualizado ? '<div class="tag-pill" style="font-size:9px;padding:1px 5px;margin-bottom:6px;display:inline-block">atrasado</div>' : '';
    return `${headerHtml}${atrasoHtml}<div class="news-list">${show.slice(0, 60).map((n) => {
      const catBadge = n.tipo === 'cvm' ? '<span class="tag-pill" style="font-size:9px;padding:1px 5px">Fato relevante</span>'
        : n.tipo === 'provento' ? '<span class="tag-pill up" style="font-size:9px;padding:1px 5px">Provento</span>'
        : '<span class="tag-pill amb" style="font-size:9px;padding:1px 5px">Notícia</span>';
      const tkBtns = (n.ativos || []).map((tk) => `<button type="button" class="pbtn" style="padding:1px 5px;font-size:10px" data-open-tk="${E(tk)}">${E(tk)}</button>`).join('');
      return `<div class="news-it" style="display:block"><div class="news-meta" style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap"><span>${E(n.h)} · ${newsLogoBadge(n.f)}<span class="news-src">${E(n.f)}</span> ${catBadge}</span><span style="display:inline-flex;gap:4px">${tkBtns}</span></div><a class="news-ttl" href="${E(n.u)}" target="_blank" rel="noopener noreferrer" style="display:block;margin-top:4px;color:inherit;text-decoration:none">${E(n.t)}</a></div>`;
    }).join('')}</div>`;
  }

  /** v1805: "Atual" da agenda só depois do horário do evento (antes, o TradingView trazia o anterior). */
  function atualAgV1805(ev) {
    const t = Date.parse(ev?.em || '');
    if (Number.isFinite(t) && t > Date.now()) return '—';
    return ev?.atual ?? '—';
  }

  function renderEcoHtml() {
    const evs = state.cache.agenda || [];
    if (!evs.length) return '<div class="empty-msg">Carregando Agenda Econômica (ECO)…</div>';
    // v1648: semana inteira começa na segunda → mostrar só eventos a partir de agora−2h e sem rotina (leilões etc.)
    const corteEco = Date.now() - 2 * 3600e3;
    let evsEco = evs.filter((ev) => !ev?.rotina && (() => { const t = Date.parse(ev?.em || ''); return !Number.isFinite(t) || t >= corteEco; })());
    if (!evsEco.length) evsEco = evs.slice(-40);
    const rows = evsEco.slice(0, 40).map((ev) => {
      const hr = ev.h || ev.hora || (ev.em ? fmtDt(ev.em, true) : '');
      const p = ev.p || ev.pais || '';
      const t = ev.t || ev.titulo || ev.evento || '';
      return `<tr><td class="num amb">${E(hr)}</td><td class="tk">${E(p)}</td><td>${E(t)}</td><td class="num">${E(atualAgV1805(ev))}</td><td class="num flat">${E(ev.prev ?? ev.proj ?? '—')}</td><td class="num flat">${E(ev.ant ?? '—')}</td></tr>`;
    }).join('');
    return `<table class="bbg-tbl"><thead><tr><th class="num">Hora</th><th>País</th><th>Evento</th><th class="num">Atual</th><th class="num">Proj.</th><th class="num">Ant.</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  /* ---------- Views Principais ---------- */
  // v1805: faixa do cabeçalho do GIP. No 1D as barras são diárias de um ano: Ab/Mx/Mn vêm da última barra (o dia).
  function gipFaixaDia(rows, per) {
    if (!Array.isArray(rows) || !rows.length) return { ab: null, hi: null, lo: null };
    const base = per === '1D' ? [rows[rows.length - 1]] : rows;
    return {
      ab: base[0].o > 0 ? base[0].o : base[0].c,
      hi: Math.max(...base.map((r) => r.h)),
      lo: Math.min(...base.map((r) => (r.l > 0 ? r.l : r.c)))
    };
  }
  function renderGipPanelHtml() {
    const sym = resolveSymbol(state.tk);
    const cd = state.chartData;
    const rows = cd?.rows || [];
    if (cd && rows.length) syncLiveCandle(cd);
    if (cd?.prevDiario && cd.prevClose > 0) { const ant = getLivePriceForSym(sym, true); if (ant > 0 && Math.abs(ant / cd.prevClose - 1) < 0.25) cd.prevClose = ant; }
    const last = rows[rows.length - 1];
    const livePxRaw = getLivePriceForSym(sym);
    // v1652: o "Último" mostra o preço único sempre que existe; os 25% só protegem contra mapeamento errado
    // (cotação de outro ativo): cai no candle apenas se a diferença para o último candle passar de 25%.
    const useLivePx = livePxRaw != null && livePxRaw > 0 && (!last || !(last.c > 0) || Math.abs(livePxRaw - last.c) / last.c <= 0.25);
    const gipPx = useLivePx ? livePxRaw : (last ? last.c : null);
    const gipFlash = tickCellCls(sym.disp, gipPx);
    const prev = cd?.prevClose || (rows.length > 1 ? rows[0].o : null);
    const chg = (gipPx != null && prev) ? (gipPx - prev) : null;
    const chgPct = (gipPx != null && prev && prev !== 0) ? ((gipPx - prev) / prev) * 100 : null;
    // v1805: no 1D (velas diárias de um ano) abertura, máxima e mínima são as do último pregão, não as do ano
    const faixa = gipFaixaDia(rows, state.per);
    const hi = faixa.hi, lo = faixa.lo;
    const avg = rows.length ? rows.reduce((a, r) => a + r.c, 0) / rows.length : null;
    const dec = sym.dec ?? 2;
    // v1648: fora do diário, a base é o fechamento antes do início da janela → rótulos de período
    const baseDiaria = !!cd?.prevDiario;
    const rotBaseCurto = baseDiaria ? 'Ant' : 'Início';
    const rotBaseLongo = baseDiaria ? 'Fechamento Ant.' : 'Início do período';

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
          <button type="button" class="pbtn${state.showEvents ? ' on' : ''}" data-toggle-ev="1" title="Marcadores de Dividendos (D), Balanços (B) e Fed (C)">Eventos</button>
          <button type="button" class="pbtn" data-gip-zin="1" title="Aproximar zoom">+</button><button type="button" class="pbtn" data-gip-zout="1" title="Afastar zoom">−</button><button type="button" class="pbtn" data-gip-reset="1" title="Resetar zoom e escala (ou duplo clique no gráfico)">Reset</button>
          <button type="button" class="pbtn" data-fn="FICHA">Ficha ↗</button>
          <button type="button" class="pbtn" data-send-aurea="1" title="Enviar ativo + contexto macro para Áurea">Áurea ✦</button>
        </div>
      </div>
      <div class="gip-ohlc">
        <span class="gip-sym">${E(sym.disp)}</span>
        <span class="gip-name">${E(sym.nome)}</span>
        <span class="gip-px ${gipFlash}">${gipPx != null ? fmtN(gipPx, dec) : '…'}</span>
        <span class="gip-chg ${clsChg(chg)} ${gipFlash}">${baseDiaria ? '' : 'Var. período '}${chg != null ? (chg > 0 ? '+' : '') + fmtN(chg, dec) : ''} (${fmtPct(chgPct)})</span>
        <span class="gip-kv">Ab <b>${faixa.ab != null ? fmtN(faixa.ab, dec) : '—'}</b></span>
        <span class="gip-kv">Mx <b>${hi != null ? fmtN(hi, dec) : '—'}</b></span>
        <span class="gip-kv">Mn <b>${lo != null ? fmtN(lo, dec) : '—'}</b></span>
        <span class="gip-kv">${rotBaseCurto} <b>${prev != null ? fmtN(prev, dec) : '—'}</b></span>
      </div>
      <div class="gip-canvas-wrap">
        <canvas id="gip-canvas"></canvas>
        <div class="gip-stats-box">
          <div class="gip-stats-row"><span>Último</span><b class="${gipFlash}">${gipPx != null ? fmtN(gipPx, dec) : '—'}</b></div>
          <div class="gip-stats-row"><span>${rotBaseLongo}</span><b class="amb">${prev != null ? fmtN(prev, dec) : '—'}</b></div>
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
    const idxs = ['IBOV', 'SPX', 'NDX', 'DJI', 'DAX', 'UKX', 'N225']; // v1648: VIX fora da média de bolsas; FTSE no TV é 'UKX'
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
    // v1630: preço das ações pela cotação da B3 (Profit primeiro) e impacto em pontos pela conta da B3.
    const ibc = ibovCalc();
    const ptsDe = new Map((ibc?.itens || []).map((x) => [x.t, x.pts]));
    const movers = ibovItens.map((row) => {
      const tk = Array.isArray(row) ? String(row[0] || '').toUpperCase() : String(row?.tk || row?.codigo || '').toUpperCase();
      const peso = Array.isArray(row) ? num(row[2]) : num(row?.peso ?? row?.participacao);
      const q = b3Quote(tk) || bySym.get(tk);
      const px = num(q?.px ?? q?.preco ?? q?.ult);
      const d1 = num(q?.d1 ?? q?.var);
      const score = ptsDe.get(tk) ?? null;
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
        <section class="pane dt-pc-only" style="flex:0 0 auto">
          <div class="pane-hd"><div class="pane-title">Bolsas do mundo · horário e situação</div><div class="pane-tools"><button type="button" class="pbtn" data-fn="MOST">MOST</button><button type="button" class="pbtn" data-fn="IMAP">IMAP</button></div></div>
          <div class="pane-body" style="overflow:visible">${bolsasHtml()}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">IBOV · Quem Move os Pontos</div><span class="pane-badge">${E(state.cache.indicesB3?.indices?.IBOV?.data || 'B3')}</span></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ativo</th><th class="num">Peso</th><th class="num">Último</th><th class="num">Var%</th><th class="num">Pontos</th></tr></thead><tbody>${moversRows || '<tr><td colspan="5" class="empty-msg">Sem composição IBOV carregada.</td></tr>'}</tbody></table></div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">MOST · Extremos &amp; Anomalias Globais</div><span class="pane-badge">${anom.length} sinais</span></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ativo / Índice</th><th>Sinal</th><th class="num">Desvio</th></tr></thead><tbody>${anomRows || '<tr><td colspan="3" class="empty-msg">Sem anomalias no momento.</td></tr>'}</tbody></table></div>
        </section>
      </div>
    </div>`;
  }

  /* ---------- v1629: Commodities do Terminal — dados das sub-abas ---------- */
  async function ensureCmdsTerminal() {
    if (!state.cache.cmdsTerm) state.cache.cmdsTerm = await fetchPublicJson('commodities-terminal.json');
    return state.cache.cmdsTerm;
  }

  async function ensureFutCmds(force = false) {
    if (state.cache.futCmd && !force) return state.cache.futCmd;
    try {
      const d = await fetchJson(CF_V1 + 'macro?modo=cotacoes&aba=fut', { cache: 'no-store' }, 12000);
      if (Array.isArray(d?.itens)) {
        for (const it of d.itens) { const p = num(it?.px); if (p !== null && it?.s) trackTick(it.s, p); }
        state.cache.futCmd = d.itens;
      }
    } catch {}
    return state.cache.futCmd || [];
  }

  const CMDS_PROFIT_RAIZ = { milho_b3: 'CCM', boi_b3: 'BGI', cafe_b3: 'ICF' };
  const CMDS_MES = { F: 1, G: 2, H: 3, J: 4, K: 5, M: 6, N: 7, Q: 8, U: 9, V: 10, X: 11, Z: 12 };
  const CMDS_MES_ROT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  /** Contratos B3 de uma raiz vindos do Profit (ex.: CCMF27, CCMH27), do mais próximo ao mais longe. */
  function cmdsProfitContratos(raiz) {
    const now = new Date();
    const ymNow = now.getUTCFullYear() * 12 + now.getUTCMonth() + 1;
    const out = [];
    const fontes = [[state.cache.liveProfit || {}, true], [state.cache.liveProfitSaved || {}, false]];
    const vistos = new Set();
    for (const [mapa, fresco] of fontes) { // v1648: 'fresco' também exige carimbo ≤180 s (profitFresco)
      for (const [k, q] of Object.entries(mapa)) {
        const m = /^([A-Z]{3})([FGHJKMNQUVXZ])(\d{2})$/.exec(String(k).toUpperCase());
        if (!m || m[1] !== raiz || vistos.has(k)) continue;
        const px = num(q?.px);
        if (!(px > 0)) continue;
        const ym = (2000 + Number(m[3])) * 12 + CMDS_MES[m[2]];
        if (ym < ymNow) continue;
        vistos.add(k);
        out.push({ tk: k, ym, px, d1: num(q?.d1), em: q?.em || null, fresco: fresco && profitFresco(q), rot: CMDS_MES_ROT[CMDS_MES[m[2]] - 1] + '/' + m[3] });
      }
    }
    return out.sort((a, b) => a.ym - b.ym);
  }

  /** Preço de uma commodity: Profit primeiro, depois a cotação ao vivo (TradingView), depois o último fechamento salvo. */
  function cmdsPreco(id) {
    const list = state.cache.commodities?.commodities || state.cache.commodities?.itens || [];
    const item = list.find((c) => c && c.id === id) || null;
    const raiz = CMDS_PROFIT_RAIZ[id];
    if (raiz) {
      const ct = cmdsProfitContratos(raiz);
      const front = ct.find((c) => c.fresco) || ct[0];
      if (front) return { px: front.px, d1: front.d1, fonte: 'Profit · ' + front.tk, vivo: !!front.fresco, item };
    }
    const sym = String(item?.simbolo || '').toUpperCase();
    if (sym) {
      const idx = buildQuoteIndex([...(state.cache.futCmd || []), ...extractMarketRows('cmd')]);
      const hit = idx.get(sym) || idx.get(sym.replace(/^.*:/, ''));
      const p = num(hit?.px);
      if (p != null && p > 0) return { px: p, d1: num(hit?.d1), fonte: 'Ao vivo · TradingView', vivo: true, item };
    }
    const c = item?.cotacao;
    const p = num(c?.preco);
    if (p != null && p > 0) return { px: p, d1: num(c?.var_pct), fonte: 'Fechamento ' + (c?.data ? c.data.split('-').reverse().slice(0, 2).join('/') : '') + ' · ' + (c?.fonte || 'TradingView'), vivo: false, item };
    return { px: null, d1: null, fonte: '', vivo: false, item };
  }

  const cmdsKpi = (lbl, val, sub, cls = '') => `<div class="kpi-card"><div class="kpi-lbl">${E(lbl)}</div><div class="kpi-val ${cls}">${val}</div><div class="kpi-sub">${sub}</div></div>`;
  const cmdsPctTxt = (v) => (v == null ? '—' : (v > 0 ? '▲ +' : v < 0 ? '▼ ' : '• ') + fmtN(v, 2) + '%');
  const cmdsCls = (v) => (v == null ? '' : v > 0 ? 'up' : v < 0 ? 'dn' : 'amb');
  const cmdsBox = (titulo, corpo, extra = '') => `<div style="margin-top:10px;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:8px;background:rgba(10,14,20,.6)"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px"><b>${titulo}</b>${extra}</div>${corpo}</div>`;
  const cmdsBarato = (dataIso) => {
    if (!dataIso) return '';
    const t = String(dataIso);
    if (t.length > 10) { const d = parseTs(t); if (d) return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }); }
    return t.slice(0, 10).split('-').reverse().join('/');
  };

  /** Linha simples em SVG (valores na ordem do tempo). */
  function cmdsLinhaSvg(series, opts = {}) {
    const w = opts.w || 420, h = opts.h || 120, pad = 22;
    const all = series.flatMap((s) => s.v.filter((x) => num(x) != null));
    if (all.length < 2) return '';
    let lo = Math.min(...all), hi = Math.max(...all);
    if (opts.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi === lo) { hi += 1; lo -= 1; }
    const nMax = Math.max(...series.map((s) => s.v.length));
    const x = (i) => pad + (i / Math.max(1, nMax - 1)) * (w - pad - 6);
    const y = (v) => 6 + (1 - (v - lo) / (hi - lo)) * (h - 22);
    const paths = series.map((s) => {
      if (s.banda) {
        const top = s.v.map((v, i) => [i, s.banda[i]?.max]).filter((p) => num(p[1]) != null);
        const bot = s.v.map((v, i) => [i, s.banda[i]?.min]).filter((p) => num(p[1]) != null).reverse();
        if (top.length < 2) return '';
        return `<path d="M${top.map(([i, v]) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' L')} L${bot.map(([i, v]) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' L')} Z" fill="rgba(148,163,184,.13)" stroke="none"/>`;
      }
      let d = '', pen = false;
      s.v.forEach((v, i) => { if (num(v) == null) { pen = false; return; } d += (pen ? ' L' : ' M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); pen = true; });
      return `<path d="${d.trim()}" fill="none" stroke="${s.cor}" stroke-width="${s.larg || 1.8}" stroke-linejoin="round"/>`;
    }).join('');
    const zeroLn = opts.zero ? `<line x1="${pad}" x2="${w - 6}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 3"/>` : '';
    const fmtEixo = (v) => (opts.pct ? fmtN(v, 0) + '%' : fmtN(v, opts.dec ?? 0));
    const lbls = `<text x="2" y="12" fill="#94a3b8" font-size="9" font-family="monospace">${E(fmtEixo(hi))}</text><text x="2" y="${h - 14}" fill="#94a3b8" font-size="9" font-family="monospace">${E(fmtEixo(lo))}</text>`;
    const eixoX = (opts.rotulosX || []).map(([i, t]) => `<text x="${x(i).toFixed(1)}" y="${h - 2}" fill="#7A8494" font-size="9" text-anchor="middle" font-family="monospace">${E(t)}</text>`).join('');
    const legenda = series.filter((s) => s.nome && !s.banda).map((s) => `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px"><span style="width:10px;height:2px;background:${s.cor};display:inline-block"></span>${E(s.nome)}</span>`).join('') + (series.some((s) => s.banda) ? '<span style="display:inline-flex;align-items:center;gap:4px"><span style="width:10px;height:8px;background:rgba(148,163,184,.3);display:inline-block"></span>Mínima–máxima</span>' : '');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;max-height:${opts.maxH || 200}px;display:block" role="img" aria-label="${E(opts.aria || 'Gráfico')}">${zeroLn}${paths}${lbls}${eixoX}</svg><div style="font-size:11px;color:#94a3b8;margin-top:4px">${legenda}</div>`;
  }

  /** Cartões técnicos de uma commodity (regime, estocástico, faixa do mês e desempenho). */
  function cmdsTecnicoCards(id, casas = 2) {
    const t = state.cache.cmdsTerm?.tecnico?.[id];
    if (!t) return '<div class="empty-msg" style="margin-top:8px">O técnico desta commodity entra na próxima coleta do fechamento (dias úteis, 17h45 e 19h40).</div>';
    const rg = t.regime || {};
    const k = t.stoch_k_120 ?? t.stoch_k_60 ?? t.stoch_k;
    const kLbl = t.stoch_k_120 != null ? 'Estocástico 120 min' : t.stoch_k_60 != null ? 'Estocástico 60 min' : 'Estocástico diário';
    const kTxt = k == null ? '—' : 'K = ' + fmtN(k, 1);
    const kSub = k == null ? 'sem dado' : k >= 80 ? '⚠ Sobrecompra (acima de 80)' : k <= 20 ? '⚠ Sobrevenda (abaixo de 20)' : 'Neutro (entre 20 e 80)';
    const z = t.zona;
    const p = t.perf || {};
    return `<div class="card-grid" style="margin-top:8px">
      ${cmdsKpi('Regime (ADX diário)', E(rg.regime || '—'), rg.adx != null ? `ADX ${fmtN(rg.adx, 1)} · direção ${E(rg.direcao)}` : 'sem ADX', rg.direcao === 'alta' ? 'up' : rg.direcao === 'baixa' ? 'dn' : 'amb')}
      ${cmdsKpi(kLbl, kTxt, kSub, k == null ? '' : k >= 80 || k <= 20 ? 'amb' : '')}
      ${cmdsKpi('Faixa de 1 mês', z ? E(z.zona) : '—', z ? `sup ${fmtN(z.suporte, casas)} · res ${fmtN(z.resistencia, casas)} · ${fmtN(z.posicao_pct, 0)}% da faixa` : 'sem máxima e mínima do mês')}
      ${cmdsKpi('Desempenho', `<span class="${cmdsCls(p.mes)}">${p.mes != null ? (p.mes > 0 ? '+' : '') + fmtN(p.mes, 1) + '% mês' : '—'}</span>`, `semana ${p.semana != null ? fmtN(p.semana, 1) + '%' : '—'} · 3 meses ${p.tri != null ? fmtN(p.tri, 1) + '%' : '—'} · ano ${p.ano != null ? fmtN(p.ano, 1) + '%' : '—'}`)}
    </div>`;
  }

  /** Curva de vencimentos: Profit (contratos B3 reais) quando houver dois ou mais; senão a coleta M1–M4. */
  function cmdsCurva(id) {
    const raiz = CMDS_PROFIT_RAIZ[id];
    const ct = raiz ? cmdsProfitContratos(raiz) : [];
    let pontos, fonte;
    if (ct.length >= 2) { pontos = ct.slice(0, 4).map((c) => ({ rot: c.rot, preco: c.px })); fonte = 'Profit'; }
    else {
      const cv = state.cache.cmdsTerm?.curvas?.[id];
      pontos = cv?.pontos || [];
      fonte = cv ? 'TradingView · fechamento de ' + cmdsBarato(state.cache.cmdsTerm?.atualizado_em) : '';
    }
    if (pontos.length < 2) return { tipo: null, spread: null, html: '' };
    const a = pontos[0].preco, b = pontos[pontos.length - 1].preco;
    const spread = ((b - a) / a) * 100;
    const tipo = Math.abs(spread) < 0.25 ? 'PLANA' : spread > 0 ? 'CONTANGO' : 'BACKWARDATION';
    const cel = pontos.map((p) => `<td class="num">${fmtN(p.preco, 2)}</td>`).join('');
    const salto = pontos.length >= 3 ? Math.abs(pontos[0].preco - pontos[1].preco) / pontos[1].preco * 100 : 0;
    const aviso = salto > 4 ? `<div style="font-size:11px;color:#f5b800;margin-top:4px">⚠ O 1º vencimento está ${fmtN(salto, 1)}% longe do 2º. Pode ser um negócio isolado ou preço parado na fonte; com o Profit aberto vale o preço dele.</div>` : '';
    const html = `<table class="bbg-tbl" style="margin-top:6px"><thead><tr><th>Vencimento</th>${pontos.map((p) => `<th class="num">${E(p.rot)}</th>`).join('')}</tr></thead><tbody><tr><td class="tk">Preço</td>${cel}</tr></tbody></table><div style="font-size:11px;color:#94a3b8;margin-top:4px">${E(tipo)} ${spread >= 0 ? '+' : ''}${fmtN(spread, 1)}% do 1º ao último · ${E(fonte)}. Contango: vencimentos longos mais caros (custo de carregar). Backwardation: o físico de agora vale mais (oferta apertada).</div>${aviso}`;
    return { tipo, spread, html };
  }

  function cmdsCftcLinha(it) {
    const c = it?.cftc;
    if (!c) return null;
    return `Fundos (Managed Money) ${c.mm_net > 0 ? '+' : ''}${fmtN(c.mm_net, 0)} contratos líquidos, ${c.mm_net_var_sem > 0 ? '+' : ''}${fmtN(c.mm_net_var_sem, 0)} na semana · percentil ${E(c.mm_net_pct_52s)} em 52 semanas (${E(c.leitura || '')}) · COT de ${E(cmdsBarato(c.data))}`;
  }

  /** Lista de fundamentos de um cockpit, só com o que tem fonte e data. */
  function cmdsFundamentosLista(linhas) {
    const ok = linhas.filter(Boolean);
    if (!ok.length) return '';
    return cmdsBox('📊 Fundamentos', ok.map((l) => `<div class="eco-row"><b>•</b><span>${l}</span></div>`).join(''));
  }

  /** Termômetro risk-on / risk-off: preço ao vivo quando há; senão a foto do último fechamento. */
  function cmdsTermometro() {
    const base = state.cache.cmdsTerm?.termometro;
    const idx = buildQuoteIndex(extractMarketRows());
    const viva = (s) => { const h = idx.get(String(s).toUpperCase()) || idx.get(String(s).toUpperCase().replace(/^.*:/, '')); return num(h?.d1); };
    const pesoK = { spx: 40, ndx: 40, vix: 8, cobre: 30, ouro: 30, ibov: 40, usdbrl: 60 };
    const comps = (base?.componentes || []).map((c) => {
      const v = viva(c.simbolo); const vv = v != null ? v : c.var_pct;
      const sc = vv == null ? null : Math.max(-100, Math.min(100, c.sinal * vv * (pesoK[c.id] || 30)));
      return { ...c, var_pct: vv, score: sc, vivo: v != null };
    });
    const amp = (base?.amplitude || []).map((a) => { const v = viva(a.simbolo); return v != null ? v : a.var_pct; }).filter((v) => v != null);
    const sobe = amp.filter((v) => v > 0).length, cai = amp.filter((v) => v < 0).length;
    const ampScore = amp.length ? ((sobe - cai) / amp.length) * 100 : null;
    const med = (arr) => { const a = arr.filter((x) => x != null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
    const global = med([...comps.filter((c) => c.grupo === 'global').map((c) => c.score), ampScore]);
    const brasil = med(comps.filter((c) => c.grupo === 'brasil').map((c) => c.score));
    const comp = global != null && brasil != null ? global * 0.6 + brasil * 0.4 : (global ?? brasil);
    if (comp == null) return '<div class="empty-msg" style="margin-top:8px">O termômetro entra com as cotações do dia ou com a próxima coleta do fechamento.</div>';
    const rot = (v) => (v == null ? '—' : v >= 25 ? 'RISK-ON' : v <= -25 ? 'RISK-OFF' : 'NEUTRO');
    const cor = (v) => (v == null ? '#94a3b8' : v >= 25 ? '#10b981' : v <= -25 ? '#ef4444' : '#f5b800');
    const ang = Math.PI * (1 - (Math.max(-100, Math.min(100, comp)) + 100) / 200);
    const nx = 110 + Math.cos(ang) * 78, ny = 100 - Math.sin(ang) * 78;
    const arco = (a0, a1, c) => { const p = (a) => [110 + Math.cos(a) * 88, 100 - Math.sin(a) * 88]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A88,88 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}" stroke="${c}" stroke-width="14" fill="none"/>`; };
    const gauge = `<svg viewBox="0 0 220 112" style="width:100%;max-width:260px;display:block;margin:0 auto" role="img" aria-label="Termômetro ${E(rot(comp))} ${fmtN(comp, 0)}">${arco(Math.PI, Math.PI * 0.62, '#ef4444')}${arco(Math.PI * 0.62, Math.PI * 0.38, '#f5b800')}${arco(Math.PI * 0.38, 0, '#10b981')}<line x1="110" y1="100" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#fff" stroke-width="2.5"/><circle cx="110" cy="100" r="4" fill="#fff"/><text x="110" y="78" text-anchor="middle" fill="${cor(comp)}" font-size="20" font-weight="700" font-family="monospace">${comp > 0 ? '+' : ''}${fmtN(comp, 0)}</text></svg>`;
    const linhas = comps.map((c) => `<tr><td class="tk">${E(c.nome)}</td><td class="num ${cmdsCls(c.var_pct)}">${c.var_pct != null ? (c.var_pct > 0 ? '+' : '') + fmtN(c.var_pct, 2) + '%' : '—'}</td><td class="num ${cmdsCls(c.score)}">${c.score != null ? (c.score > 0 ? '+' : '') + fmtN(c.score, 0) : '—'}</td></tr>`).join('');
    const algumVivo = comps.some((c) => c.vivo);
    return `<div class="card-grid" style="margin-top:8px">
        ${cmdsKpi('Composto do dia', `<span style="color:${cor(comp)}">${comp > 0 ? '+' : ''}${fmtN(comp, 1)}</span>`, E(rot(comp)) + ' · 60% global + 40% Brasil')}
        ${cmdsKpi('Maré global', `<span style="color:${cor(global)}">${global != null ? (global > 0 ? '+' : '') + fmtN(global, 1) : '—'}</span>`, E(rot(global)) + (amp.length ? ` · amplitude ${sobe} sobem / ${cai} caem de ${amp.length}` : ''))}
        ${cmdsKpi('Barco Brasil', `<span style="color:${cor(brasil)}">${brasil != null ? (brasil > 0 ? '+' : '') + fmtN(brasil, 1) : '—'}</span>`, E(rot(brasil)) + ' · Ibovespa e dólar')}
      </div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:10px;align-items:center;margin-top:8px">${gauge}
        <table class="bbg-tbl"><thead><tr><th>Componente</th><th class="num">Dia</th><th class="num">Score</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <div style="font-size:11px;color:#94a3b8;margin-top:6px">${algumVivo ? 'Com preço ao vivo do Terminal.' : 'Foto do fechamento de ' + E(cmdsBarato(base?.data)) + '.'} Cada componente vale a variação do dia com o sinal do risco (VIX, ouro e dólar em alta pesam contra), limitado a ±100. Acima de +25 é risk-on, abaixo de −25 é risk-off. É leitura do regime do dia, não sinal de entrada.</div>`;
  }

  /** Sazonalidade medida: curva acumulada no ano (média, faixa e ano atual) e tabela mês a mês. */
  function cmdsSazonalHtml() {
    const sz = state.cache.cmdsTerm?.sazonalidade || {};
    const ids = Object.keys(sz);
    if (!ids.length) return '';
    const sel = sz[state.cmdsSazId] ? state.cmdsSazId : ids[0];
    const s = sz[sel];
    const btns = ids.map((id) => `<button type="button" class="pbtn${id === sel ? ' on' : ''}" data-cmds-saz="${E(id)}">${E(sz[id].nome)}</button>`).join('');
    const rotX = [[0, 'jan'], [8, 'mar'], [17, 'mai'], [26, 'jul'], [34, 'set'], [43, 'nov'], [51, 'dez']];
    const graf = cmdsLinhaSvg([
      { v: s.semanas.map((w) => w.media), banda: s.semanas },
      { v: s.semanas.map((w) => w.media), cor: '#f5b800', nome: `Média ${s.periodo} (${s.anos} anos)` },
      { v: s.ano_atual?.semanas || [], cor: '#10b981', nome: `Ano atual (${s.ano_atual?.ano})`, larg: 2.4 }
    ], { zero: true, pct: true, h: 170, maxH: 240, rotulosX: rotX, aria: 'Sazonalidade de ' + s.nome });
    const hdr = CMDS_MES_ROT.map((m) => `<th class="num">${m}</th>`).join('');
    const cel = (m) => {
      if (m.media == null) return '<td class="num">—</td>';
      const a = Math.min(1, Math.abs(m.media) / 6);
      const bg = m.media >= 0 ? `rgba(16,185,129,${(0.12 + a * 0.45).toFixed(2)})` : `rgba(239,68,68,${(0.12 + a * 0.45).toFixed(2)})`;
      return `<td class="num" style="background:${bg}" title="Média ${fmtN(m.media, 2)}% · mediana ${fmtN(m.mediana, 2)}% · subiu em ${m.pct_alta}% dos ${m.n} anos">${m.media > 0 ? '+' : ''}${fmtN(m.media, 1)}<div style="font-size:9px;color:#cbd5e1">${m.pct_alta}%↑</div></td>`;
    };
    const tabela = ids.map((id) => `<tr><td class="tk">${E(sz[id].nome)}</td>${sz[id].meses.map(cel).join('')}</tr>`).join('');
    const ytd = s.ano_atual?.ytd_pct;
    const semAtual = (s.ano_atual?.semanas || []).length;
    const medHoje = semAtual ? s.semanas[semAtual - 1]?.media : null;
    return cmdsBox(`🌡️ Sazonalidade medida · ${E(s.nome)}`, `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px">${btns}</div>
        <div class="card-grid">${cmdsKpi('Ano atual (acumulado)', `<span class="${cmdsCls(ytd)}">${ytd != null ? (ytd > 0 ? '+' : '') + fmtN(ytd, 1) + '%' : '—'}</span>`, 'desde o último fechamento do ano anterior')}${cmdsKpi('Média histórica na mesma semana', `<span class="${cmdsCls(medHoje)}">${medHoje != null ? (medHoje > 0 ? '+' : '') + fmtN(medHoje, 1) + '%' : '—'}</span>`, `${s.anos} anos completos (${E(s.periodo)})`)}</div>
        ${graf}
        <div style="margin-top:10px;font-size:12px;font-weight:700;color:#f5b800">RETORNO MÉDIO POR MÊS (% e quantos anos subiram)</div>
        <div style="overflow-x:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y"><table class="bbg-tbl"><thead><tr><th>Ativo</th>${hdr}</tr></thead><tbody>${tabela}</tbody></table></div>
        <div style="font-size:11px;color:#94a3b8;margin-top:4px">Fechamento diário do Yahoo Finance, anos completos (o ano corrente fica fora da média). Frequência passada não garante o próximo ano.</div>`);
  }

  /** Próximas datas dos relatórios semanais e eventos de commodities da agenda. */
  function cmdsAgendaHtml() {
    const agora = new Date();
    const prox = (dow, hBrt, mBrt, regraMes) => {
      for (let i = 0; i < 14; i++) {
        const d = new Date(agora.getTime() + i * 86400000);
        const loc = new Date(d.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
        if (loc.getDay() !== dow) continue;
        if (regraMes && !regraMes(loc.getMonth() + 1)) continue;
        const alvo = new Date(Date.UTC(loc.getFullYear(), loc.getMonth(), loc.getDate(), hBrt + 3, mBrt));
        if (alvo.getTime() > agora.getTime()) return alvo;
      }
      return null;
    };
    const semanais = [
      [prox(3, 12, 30), 'EIA · Estoques semanais de petróleo', 'Cru, destilados e gasolina (EUA)', 'Alto'],
      [prox(4, 12, 30), 'EIA · Estoque de gás natural', 'Gás natural (Henry Hub)', 'Médio'],
      [prox(4, 9, 30), 'USDA · Export Sales', 'Vendas semanais de grãos dos EUA', 'Médio'],
      [prox(5, 16, 30), 'CFTC · Commitments of Traders', 'Posição dos fundos (base terça)', 'Alto'],
      [prox(1, 17, 0, (m) => m >= 4 && m <= 11), 'USDA · Crop Progress', 'Plantio e colheita EUA (abr–nov)', 'Alto']
    ].filter((e) => e[0]).sort((a, b) => a[0] - b[0]);
    const fmtQuando = (d) => {
      const txt = d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
      const h = (d.getTime() - agora.getTime()) / 3600000;
      return txt + (h < 48 ? ` · em ${h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : Math.round(h) + ' h'}` : '');
    };
    const re = /eia|petr[oó]leo|crude|oil|gasolin|diesel|g[aá]s natural|natural gas|usda|wasde|conab|safra|crop|export sales|cftc|\bcot\b|opep|opec|caf[eé]|milho|soja|corn|soy|boi|cattle|a[cç][uú]car|sugar|min[eé]rio|ouro|gold|cobre|copper/i;
    const evs = (state.cache.agenda || []).filter((ev) => re.test(String(ev?.t || ev?.titulo || ev?.evento || ''))).filter((ev) => !ev.em || Date.parse(ev.em) > agora.getTime() - 3600000).slice(0, 12);
    const linhasAg = evs.map((ev) => `<tr><td class="num amb">${E(ev.em ? fmtDt(ev.em, true) : (ev.h || ''))}</td><td class="tk">${E(ev.p || ev.pais || '')}</td><td>${E(ev.t || ev.titulo || ev.evento || '')}</td><td class="num">${E(atualAgV1805(ev))}</td><td class="num flat">${E(ev.prev ?? ev.proj ?? '—')}</td></tr>`).join('');
    return `<table class="bbg-tbl"><thead><tr><th>Próxima divulgação (Brasília)</th><th>Relatório</th><th>Mercado</th><th>Impacto</th></tr></thead><tbody>
        ${semanais.map(([d, nom, mkt, imp]) => `<tr><td class="num amb">${E(fmtQuando(d))}</td><td class="tk">${E(nom)}</td><td>${E(mkt)}</td><td class="${imp === 'Alto' ? 'amb' : ''}">${E(imp)}</td></tr>`).join('')}
        <tr><td class="num">Mensal (dia 9 a 12, 14h)</td><td class="tk">USDA · WASDE</td><td>Oferta e demanda mundial</td><td class="amb">Crítico</td></tr>
        <tr><td class="num">Mensal (1ª quinzena)</td><td class="tk">CONAB · Safra de grãos</td><td>Milho e soja Brasil</td><td class="amb">Alto</td></tr>
      </tbody></table>
      <div style="font-size:11px;color:#94a3b8;margin-top:4px">Datas semanais calculadas pelo calendário oficial de cada órgão. Feriado nos EUA costuma adiar a divulgação em um dia.</div>
      ${cmdsBox('📅 Na agenda econômica do app', evs.length ? `<table class="bbg-tbl"><thead><tr><th class="num">Quando</th><th>País</th><th>Evento</th><th class="num">Atual</th><th class="num">Proj.</th></tr></thead><tbody>${linhasAg}</tbody></table>` : '<div class="empty-msg">A agenda econômica dos próximos dias não traz evento de commodities agora.</div>')}`;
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
    const all = Array.isArray(state.cache.noticias) ? state.cache.noticias : (Array.isArray(state.cache.noticias?.itens) ? state.cache.noticias.itens : []);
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
    if (!state.cache.noticias && !state.cache.noticiasCmdsPedido && typeof ensureNoticias === 'function') {
      state.cache.noticiasCmdsPedido = true;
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
    const term = state.cache.cmdsTerm || {};
    const list = Array.isArray(intel.commodities) ? intel.commodities : (Array.isArray(intel.itens) ? intel.itens : []);
    const sub = state.cmdsSub || 'GERAL';
    const byId = (id) => list.find((c) => c && (c.id === id || c.ticker === id || c.simbolo === id)) || null;
    const pq = (id) => cmdsPreco(id);
    const pxItem = (it) => (it?.id ? pq(it.id).px : null);
    const varItem = (it) => (it?.id ? (pq(it.id).d1 || 0) : 0);
    const fxRows = buildQuoteIndex(extractMarketRows('fx'));
    const usdBrl = num(fxRows.get('USDBRL')?.px ?? fxRows.get('USDBRL')?.preco ?? intel?.painel_macro?.usd_brl?.valor);
    const fonteTxt = (q) => (q?.fonte ? E(q.fonte) : '');

    const navBar = `<div role="tablist" aria-label="Sub-abas de Commodities" style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(15,20,27,.9)">
      ${[
        ['GERAL', '📊 Visão Geral'],
        ['MILHO', '🌽 Cockpit Milho'],
        ['BOI', '🐂 Cockpit Boi'],
        ['PETROLEO', '🛢️ Petróleo & EIA'],
        ['BIOFUELS', '⛽ Biofuels & Defasagem'],
        ['SAZONAL', '🌡️ Sazonal & Termômetro'],
        ['AGENDA', '📅 Calendário & Notícias'],
        ['BASIS_CLIMA', '🌦️ Basis, Clima & Rotas']
      ].map(([k, lbl]) => `<button type="button" role="tab" aria-selected="${sub === k}" class="pbtn${sub === k ? ' on' : ''}" data-cmds-sub="${k}">${lbl}</button>`).join('')}
      <button type="button" class="pbtn" data-fn="MAPA" data-mapa-modo="rotas" style="margin-left:auto">🚢 Rotas &amp; Clima</button>
    </div>`;
    const rodapeDados = term.atualizado_em ? `<div style="font-size:11px;color:#7A8494;margin-top:10px">Técnico, curva, EIA e sazonalidade: coleta de ${E(fmtDt(term.atualizado_em, true))} (dias úteis, depois do fechamento). Preço: Profit primeiro, depois TradingView.</div>` : '';

    /* Cockpit genérico B3 × internacional (milho e boi) */
    const cockpit = (cfg) => {
      const qB3 = pq(cfg.b3), qInt = pq(cfg.int);
      const itB3 = byId(cfg.b3), itInt = byId(cfg.int);
      const pB3 = qB3.px, pInt = qInt.px;
      const intUsd = pInt != null ? cfg.paraUsd(pInt) : null;
      const intBrl = (intUsd != null && usdBrl) ? intUsd * cfg.fator * usdBrl : null;
      const spreadInt = (pB3 != null && intBrl != null) ? pB3 - intBrl : null;
      const spot = num(itB3?.referencia_fisica_spot?.valor);
      const basis = (spot != null && pB3 != null) ? spot - pB3 : null;
      const curva = cmdsCurva(cfg.b3);
      const tB3 = term.tecnico?.[cfg.b3], tInt = term.tecnico?.[cfg.int];
      const k = tB3?.stoch_k_120 ?? tB3?.stoch_k_60 ?? tB3?.stoch_k;
      const fMom = Math.max(-3, Math.min(3, (qB3.d1 || 0) * 1.2));
      const fInt = Math.max(-2.5, Math.min(2.5, (qInt.d1 || 0) * 1.0));
      const fCftc = itInt?.cftc?.mm_net_pct_52s != null ? ((itInt.cftc.mm_net_pct_52s - 50) / 25) : 0;
      const fBasis = basis != null ? Math.max(-2, Math.min(2, basis / cfg.basisDiv)) : 0;
      const rg = tB3?.regime;
      const fReg = rg?.regime === 'TENDÊNCIA' ? (rg.direcao === 'alta' ? 2 : rg.direcao === 'baixa' ? -2 : 0) : 0;
      const fCurva = curva.spread != null ? Math.max(-1.5, Math.min(1.5, -curva.spread / 2)) : 0;
      const fStoch = k == null ? 0 : k >= 80 ? -1 : k <= 20 ? 1 : 0;
      const score = fMom + fInt + fCftc + fBasis + fReg + fCurva + fStoch;
      const perfInt = tInt?.perf || {};
      const intVsMedia = (tInt?.preco != null && tInt?.sma20 != null) ? (tInt.preco >= tInt.sma20 ? 'acima' : 'abaixo') + ' da média de 20 dias (' + fmtN(tInt.sma20, 2) + ')' : null;
      const fundamentos = [
        `${E(cfg.intNome)} ${pInt != null ? fmtN(pInt, 2) + ' ' + E(cfg.intUn) : '—'} (${cmdsPctTxt(qInt.d1)} hoje)${intVsMedia ? ', ' + E(intVsMedia) : ''}${perfInt.mes != null ? ' · mês ' + fmtN(perfInt.mes, 1) + '%' : ''}`,
        cmdsCftcLinha(itInt) ? E(cmdsCftcLinha(itInt)) : null,
        curva.tipo ? `Curva B3 ${E(curva.tipo)} ${curva.spread >= 0 ? '+' : ''}${fmtN(curva.spread, 1)}% entre o 1º e o último vencimento` : null,
        usdBrl ? `Dólar R$ ${fmtN(usdBrl, 4)} · paridade ${E(cfg.intNome)} em R$ ${intBrl != null ? fmtN(intBrl, 2) + E(cfg.b3Un) : '—'}` : null,
        spot != null ? `Físico ${E(itB3?.referencia_fisica_spot?.nome || 'CEPEA')} R$ ${fmtN(spot, 2)} (${E(cmdsBarato(itB3?.referencia_fisica_spot?.data))}) · basis ${basis >= 0 ? '+' : ''}R$ ${fmtN(basis, 2)}` : null,
        ...(cfg.extras ? cfg.extras() : [])
      ];
      const leitura = `${cfg.b3Tk} em ${pB3 != null ? 'R$ ' + fmtN(pB3, 2) + cfg.b3Un : '—'} contra paridade internacional de ${intBrl != null ? 'R$ ' + fmtN(intBrl, 2) + cfg.b3Un : '—'}${spreadInt != null ? (spreadInt >= 0 ? ' (prêmio doméstico de R$ ' + fmtN(spreadInt, 2) + ')' : ' (desconto doméstico de R$ ' + fmtN(Math.abs(spreadInt), 2) + ')') : ''}. Regime ${rg?.regime || '—'}${rg?.adx != null ? ' (ADX ' + fmtN(rg.adx, 1) + ')' : ''}, estocástico ${k != null ? fmtN(k, 1) : '—'}, curva ${curva.tipo || '—'}, fundos no percentil ${itInt?.cftc?.mm_net_pct_52s ?? '—'} de 52 semanas.`;
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">${cfg.titulo}</div><button type="button" class="pbtn on" data-cmd-open-ficha="${cfg.b3}">Abrir Ficha Completa</button></div>
        <div class="pane-body">
          <div class="card-grid">
            ${cmdsKpi(cfg.b3Lbl, `<span class="amb ${tickCellCls(cfg.b3Tk, pB3)}">${pB3 != null ? 'R$ ' + fmtN(pB3, 2) : '—'}</span>`, `<span class="${cmdsCls(qB3.d1)}">${cmdsPctTxt(qB3.d1)} hoje</span> · ${fonteTxt(qB3)}`)}
            ${cmdsKpi(cfg.intLbl, `<span class="${tickCellCls(cfg.intTk, pInt)}">${pInt != null ? fmtN(pInt, 2) : '—'}</span>`, `<span class="${cmdsCls(qInt.d1)}">${cmdsPctTxt(qInt.d1)} hoje</span> · ${E(cfg.intUn)} · equiv. ${intBrl != null ? 'R$ ' + fmtN(intBrl, 2) : '—'}`)}
            ${cmdsKpi('Curva de futuros B3', E(curva.tipo || '—'), curva.spread != null ? `${curva.spread >= 0 ? '+' : ''}${fmtN(curva.spread, 1)}% do 1º ao último vencimento` : 'aguardando vencimentos', curva.tipo === 'BACKWARDATION' ? 'up' : curva.tipo === 'CONTANGO' ? 'amb' : '')}
            ${cmdsKpi('Spread B3 − internacional', `<span class="${spreadInt != null ? (spreadInt >= 0 ? 'up' : 'dn') : ''}">${spreadInt != null ? (spreadInt >= 0 ? '+' : '') + 'R$ ' + fmtN(spreadInt, 2) : '—'}</span>`, `USD/BRL ${usdBrl ? 'R$ ' + fmtN(usdBrl, 4) : '—'}`)}
          </div>
          ${cmdsTecnicoCards(cfg.b3)}
          ${renderCmdsDualSvg(cfg.dualA, pB3, cfg.dualB, intBrl, cfg.dualUn)}
          ${curva.html ? cmdsBox('📈 Curva de vencimentos', curva.html) : ''}
          ${renderCmdsScoreBar(cfg.scoreNome, score, [['Momentum B3', fMom], [cfg.intFator, fInt], ['Fluxo CFTC', fCftc], ['Basis físico', fBasis], ['Regime ADX', fReg], ['Curva', fCurva], ['Estocástico', fStoch]], leitura)}
          ${cmdsFundamentosLista(fundamentos)}
          ${renderCmdsNewsSetor(cfg.news, cfg.newsTitulo, cfg.newsFontes)}
          ${rodapeDados}
        </div></section>`;
    };

    if (sub === 'MILHO') {
      return cockpit({
        b3: 'milho_b3', int: 'milho_cbot', b3Tk: 'CCM1!', intTk: 'MILHO', titulo: '🌽 COCKPIT MILHO · B3 (CCM) × CHICAGO (ZC)',
        b3Lbl: 'CCM B3 (R$/sc 60 kg)', intLbl: 'ZC Chicago (CBOT)', intNome: 'Chicago ZC', intUn: '¢/bu', b3Un: '/sc', intFator: 'Chicago ZC',
        paraUsd: (p) => (p > 25 ? p / 100 : p), fator: 2.3621, basisDiv: 3,
        dualA: 'B3 CCM (R$/sc)', dualB: 'Chicago ZC equiv.', dualUn: 'R$/saca 60 kg', scoreNome: 'Milho CCM',
        news: 'milho', newsTitulo: 'Milho & Grãos', newsFontes: 'Notícias Agrícolas · G1 Agro · Canal Rural',
        extras: () => {
          const sj = term.soja_complexo; const sz = term.sazonalidade?.milho_cbot;
          const out = [];
          const pS = pq('soja_cbot').px, pM = pq('milho_cbot').px;
          if (pS && pM) out.push(`Relação soja/milho em Chicago ${fmtN(pS / pM, 2)} (acima de 2,5 favorece área de soja nos EUA; abaixo de 2,2, de milho)`);
          if (sz?.ano_atual?.ytd_pct != null) out.push(`Chicago no ano ${sz.ano_atual.ytd_pct > 0 ? '+' : ''}${fmtN(sz.ano_atual.ytd_pct, 1)}% · média de ${sz.anos} anos na mesma semana ${fmtN(sz.semanas[(sz.ano_atual.semanas.length || 1) - 1]?.media, 1)}%`);
          if (term.enso?.fase) out.push(`ENSO ${E(term.enso.fase)} (ONI ${fmtN(term.enso.ultimo?.anom, 2)} no trimestre ${E(term.enso.ultimo?.tri)} ${E(term.enso.ultimo?.ano)}, NOAA)`);
          if (sj?.oil_share_pct != null) out.push(`Etanol de milho e biodiesel disputam demanda: oil share da soja ${fmtN(sj.oil_share_pct, 1)}% pelos futuros`);
          return out;
        }
      });
    }

    if (sub === 'BOI') {
      return cockpit({
        b3: 'boi_b3', int: 'boi_cme', b3Tk: 'BGI1!', intTk: 'LE1!', titulo: '🐂 COCKPIT BOI GORDO · B3 (BGI) × CHICAGO (LE)',
        // v1648: LE é ¢/lb de PESO VIVO; × 33,0693 dá R$/15 kg vivo. A arroba da B3 é de carcaça e o rendimento (~54%) NÃO é aplicado → rotular
        b3Lbl: 'BGI B3 (R$/@ 15 kg)', intLbl: 'LE Live Cattle (CME)', intNome: 'Live Cattle (peso vivo)', intUn: '¢/lb', b3Un: '/@', intFator: 'CME Live Cattle',
        paraUsd: (p) => (p > 10 ? p / 100 : p), fator: 33.0693, basisDiv: 6,
        dualA: 'B3 BGI (R$/@)', dualB: 'CME LE equiv. (peso vivo)', dualUn: 'R$/arroba 15 kg', scoreNome: 'Boi Gordo BGI',
        news: 'boi', newsTitulo: 'Pecuária & Boi Gordo', newsFontes: 'Notícias Agrícolas · Canal Rural · G1 Agro',
        extras: () => {
          const out = ['Paridade de Chicago em peso vivo (¢/lb × 33,0693 × dólar): a arroba da B3 é de carcaça e o rendimento de carcaça (~54%) não foi aplicado, então o spread não é uma comparação direta'];
          const pB = pq('boi_b3').px, pM = pq('milho_b3').px;
          if (pB && pM) out.push(`Relação de troca boi × milho: 1 arroba compra ${fmtN(pB / pM, 2)} sacas de milho (quanto maior, melhor para o confinamento)`);
          const sz = term.sazonalidade?.boi_cme;
          if (sz?.ano_atual?.ytd_pct != null) out.push(`Live Cattle no ano ${sz.ano_atual.ytd_pct > 0 ? '+' : ''}${fmtN(sz.ano_atual.ytd_pct, 1)}% · média de ${sz.anos} anos na mesma semana ${fmtN(sz.semanas[(sz.ano_atual.semanas.length || 1) - 1]?.media, 1)}%`);
          return out;
        }
      });
    }

    if (sub === 'PETROLEO') {
      const qBr = pq('brent'), qWti = pq('wti'), qNg = pq('gas_natural');
      const pBr = qBr.px, pWti = qWti.px, pNg = qNg.px;
      const spBW = (pBr != null && pWti != null) ? pBr - pWti : null;
      const en = term.energia || {};
      const eia = en.eia || {};
      const crack = en.crack_321_usd_bbl;
      const eiaCard = (k) => {
        const e = eia[k];
        if (!e) return cmdsKpi(k === 'cru' ? 'Petróleo cru (comercial)' : k === 'destilados' ? 'Destilados' : 'Gasolina total', '—', 'aguardando a coleta da EIA');
        const mi = e.valor_mil_bbl / 1000;
        const vs = e.var_semana_mil_bbl;
        return cmdsKpi(e.nome, `${fmtN(mi, 1)} mi bbl`, `<span class="${vs > 0 ? 'dn' : vs < 0 ? 'up' : ''}">${vs > 0 ? '+' : ''}${fmtN(vs / 1000, 1)} mi na semana</span> · ${e.vs_media5a_pct != null ? (e.vs_media5a_pct > 0 ? '+' : '') + fmtN(e.vs_media5a_pct, 1) + '% vs média 5 anos' : (e.vs_ano_ant_pct != null ? (e.vs_ano_ant_pct > 0 ? '+' : '') + fmtN(e.vs_ano_ant_pct, 1) + '% vs ano anterior' : '')} · ${E(cmdsBarato(e.data))}`);
      };
      const grafEia = eia.cru?.serie_52s?.length ? cmdsLinhaSvg([{ v: eia.cru.serie_52s.map((p) => p[1] / 1000), cor: '#f5b800', nome: 'Petróleo cru comercial (mi bbl)' }, ...(eia.gasolina ? [{ v: eia.gasolina.serie_52s.map((p) => p[1] / 1000), cor: '#60a5fa', nome: 'Gasolina (mi bbl)' }] : [])], { dec: 0, h: 140, aria: 'Estoques EIA em 52 semanas', rotulosX: [[0, eia.cru.serie_52s[0][0].slice(2, 7)], [eia.cru.serie_52s.length - 1, eia.cru.serie_52s[eia.cru.serie_52s.length - 1][0].slice(2, 7)]] }) : '';
      const curvaBr = cmdsCurva('brent'), curvaWti = cmdsCurva('wti');
      const tBr = term.tecnico?.brent;
      const spotBr = byId('brent')?.referencia_fisica_spot;
      const cftcWti = cmdsCftcLinha(byId('wti'));
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🛢️ PETRÓLEO, ENERGIA &amp; MARGEM DE REFINO (EIA · CRACK 3:2:1)</div><button type="button" class="pbtn on" data-cmd-open-ficha="brent">Abrir Ficha Brent</button></div>
        <div class="pane-body">
          <div class="card-grid">
            ${cmdsKpi('Brent (ICE Londres)', `<span class="amb ${tickCellCls('BRENT', pBr)}">${pBr != null ? 'US$ ' + fmtN(pBr, 2) : '—'}</span>`, `<span class="${cmdsCls(qBr.d1)}">${cmdsPctTxt(qBr.d1)}</span> · ${fonteTxt(qBr)}`)}
            ${cmdsKpi('WTI (NYMEX)', `<span class="${tickCellCls('WTI', pWti)}">${pWti != null ? 'US$ ' + fmtN(pWti, 2) : '—'}</span>`, `<span class="${cmdsCls(qWti.d1)}">${cmdsPctTxt(qWti.d1)}</span> · Cushing (EUA)`)}
            ${cmdsKpi('Spread Brent − WTI', spBW != null ? 'US$ ' + fmtN(spBW, 2) : '—', 'prêmio do petróleo marítimo')}
            ${cmdsKpi('Gás natural (Henry Hub)', `<span class="${tickCellCls('NG', pNg)}">${pNg != null ? 'US$ ' + fmtN(pNg, 3) : '—'}</span>`, `<span class="${cmdsCls(qNg.d1)}">${cmdsPctTxt(qNg.d1)}</span> · custo de fertilizantes`)}
          </div>
          ${cmdsBox('🛢️ Estoques semanais dos EUA (EIA)', `<div class="card-grid">${eiaCard('cru')}${eiaCard('destilados')}${eiaCard('gasolina')}</div>${grafEia}<div style="font-size:11px;color:#94a3b8;margin-top:4px">Relatório semanal da EIA, divulgado às quartas-feiras. Estoque caindo (verde) aperta a oferta; subindo (vermelho) folga.</div>`)}
          ${cmdsBox('⚙️ Crack spread 3:2:1 · margem de refino', `<div class="card-grid">
              ${cmdsKpi('Crack 3:2:1', `<span class="${crack == null ? '' : crack > 30 ? 'amb' : crack < 10 ? 'dn' : 'up'}">${crack != null ? 'US$ ' + fmtN(crack, 2) + '/bbl' : '—'}</span>`, crack == null ? 'aguardando RB e HO' : crack > 30 ? 'acima da faixa normal (US$ 10–30): refino aquecido' : crack < 10 ? 'abaixo da faixa normal: margem apertada' : 'dentro da faixa normal de US$ 10–30')}
              ${cmdsKpi('Gasolina RBOB (RB)', en.rb_usd_gal != null ? 'US$ ' + fmtN(en.rb_usd_gal, 3) + '/gal' : '—', 'NYMEX')}
              ${cmdsKpi('Diesel / heating oil (HO)', en.ho_usd_gal != null ? 'US$ ' + fmtN(en.ho_usd_gal, 3) + '/gal' : '—', 'NYMEX')}
              ${cmdsKpi('WTI usado na conta', en.wti_usd_bbl != null ? 'US$ ' + fmtN(en.wti_usd_bbl, 2) : '—', 'fechamento de ' + E(cmdsBarato(en.data)))}
            </div><div style="font-size:11px;color:#94a3b8;margin-top:4px">(2 × gasolina + 1 × diesel, em US$/galão × 42) − 3 × WTI, dividido por 3. Fechamento da coleta, não é preço ao vivo.</div>`)}
          ${curvaBr.html || curvaWti.html ? cmdsBox('📈 Estrutura a termo', (curvaBr.html ? '<div style="font-size:12px;font-weight:700">Brent</div>' + curvaBr.html : '') + (curvaWti.html ? '<div style="font-size:12px;font-weight:700;margin-top:8px">WTI</div>' + curvaWti.html : '')) : ''}
          ${cmdsFundamentosLista([
            spotBr?.valor != null ? `Brent físico (spot Europa, EIA) US$ ${fmtN(spotBr.valor, 2)} em ${E(cmdsBarato(spotBr.data))}${pBr != null ? ' · futuro ' + (pBr - spotBr.valor >= 0 ? '+' : '') + 'US$ ' + fmtN(pBr - spotBr.valor, 2) + ' acima do físico' : ''}` : null,
            cftcWti ? E(cftcWti) + ' (WTI)' : null,
            tBr?.regime?.regime ? `Brent em ${E(tBr.regime.regime)} (ADX ${fmtN(tBr.regime.adx, 1)}, direção ${E(tBr.regime.direcao)}) · mês ${tBr.perf?.mes != null ? fmtN(tBr.perf.mes, 1) + '%' : '—'}` : null,
            intel?.painel_macro?.dxy?.valor != null ? `Dólar global (DXY) ${fmtN(intel.painel_macro.dxy.valor, 2)} (${cmdsPctTxt(intel.painel_macro.dxy.var_pct)})` : null
          ])}
          ${renderCmdsNewsSetor('petroleo', 'Petróleo & Energia', 'OilPrice · Bloomberg Línea · CNBC')}
          ${rodapeDados}
        </div></section>`;
    }

    if (sub === 'BIOFUELS') {
      const pBr = pxItem(byId('brent')), pAc = pxItem(byId('acucar_ny')), pCcm = pxItem(byId('milho_b3')), pSoja = pxItem(byId('soja_cbot'));
      const en = term.energia || {};
      const lt = (gal) => (gal != null && usdBrl ? (gal / 3.78541) * usdBrl : null);
      const rbL = lt(en.rb_usd_gal), hoL = lt(en.ho_usd_gal);
      const sj = term.soja_complexo;
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">⛽ BIOFUELS (ETANOL / BIODIESEL) &amp; DEFASAGEM DE COMBUSTÍVEIS</div><span class="pane-badge">Energia × Agro</span></div>
        <div class="pane-body">
          <div class="card-grid">
            ${cmdsKpi('Brent (base da paridade)', `<span class="amb">${pBr != null ? 'US$ ' + fmtN(pBr, 2) : '—'}</span>`, `${pBr != null && usdBrl ? 'R$ ' + fmtN(pBr * usdBrl, 2) + '/bbl' : ''} · USD/BRL ${usdBrl ? fmtN(usdBrl, 4) : '—'}`)}
            ${cmdsKpi('Açúcar NY (SB)', pAc != null ? fmtN(pAc, 2) + ' ¢/lb' : '—', 'mix das usinas: açúcar × etanol')}
            ${cmdsKpi('Milho B3 (etanol de milho)', pCcm != null ? 'R$ ' + fmtN(pCcm, 2) : '—', 'demanda das usinas de MT e GO')}
            ${cmdsKpi('Soja CBOT (biodiesel)', pSoja != null ? fmtN(pSoja, 2) + ' ¢/bu' : '—', 'mistura obrigatória de biodiesel')}
          </div>
          ${cmdsBox('⛽ Referência internacional em reais (Golfo dos EUA)', `<div class="card-grid">
              ${cmdsKpi('Gasolina RBOB em R$/litro', rbL != null ? 'R$ ' + fmtN(rbL, 3) : '—', en.rb_usd_gal != null ? 'US$ ' + fmtN(en.rb_usd_gal, 3) + '/gal × dólar ÷ 3,785 L' : 'aguardando RB')}
              ${cmdsKpi('Diesel (HO) em R$/litro', hoL != null ? 'R$ ' + fmtN(hoL, 3) : '—', en.ho_usd_gal != null ? 'US$ ' + fmtN(en.ho_usd_gal, 3) + '/gal × dólar ÷ 3,785 L' : 'aguardando HO')}
              ${cmdsKpi('Crack 3:2:1', en.crack_321_usd_bbl != null ? 'US$ ' + fmtN(en.crack_321_usd_bbl, 2) + '/bbl' : '—', 'margem de refino dos EUA')}
            </div><div style="font-size:11px;color:#94a3b8;margin-top:4px">É o produto na bolsa de Nova York convertido em reais, sem frete, impostos nem margem. Para saber a defasagem da Petrobras, compare com o preço de refinaria divulgado por ela; a paridade oficial de importação (ABICOM) não entra aqui.</div>`)}
          ${sj ? cmdsBox('🫘 Complexo soja pelos futuros (CBOT)', `<div class="card-grid">
              ${cmdsKpi('Oil share', fmtN(sj.oil_share_pct, 1) + '%', 'parte do valor do esmagamento que vem do óleo')}
              ${cmdsKpi('Crush (board crush)', sj.crush_usd_bu != null ? 'US$ ' + fmtN(sj.crush_usd_bu, 2) + '/bu' : '—', 'óleo + farelo − grão, por bushel')}
              ${cmdsKpi('Óleo por bushel', 'US$ ' + fmtN(sj.oleo_usd_bu, 2), '11 lb de óleo (ZL)')}
              ${cmdsKpi('Farelo por bushel', 'US$ ' + fmtN(sj.farelo_usd_bu, 2), '44 lb de farelo (ZM)')}
            </div><div style="font-size:11px;color:#94a3b8;margin-top:4px">${E(sj.fonte)} · ${E(cmdsBarato(sj.data))}. Oil share alto mostra o biodiesel puxando o óleo de soja.</div>`) : ''}
          <div class="eco-row" style="margin-top:10px"><b>Efeito no agro:</b><span>Etanol competitivo sustenta um piso para o milho nas usinas do Centro-Oeste e tira açúcar do mercado no Centro-Sul. Na bomba, etanol compensa quando custa até 70% da gasolina.</span></div>
          ${renderCmdsNewsSetor('biofuels', 'Biofuels & Combustíveis', 'OilPrice · Notícias Agrícolas · G1 Agro')}
          ${rodapeDados}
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
      const cftcExt = list.filter((c) => c.cftc && c.cftc.mm_net_pct_52s != null).sort((a, b) => Math.abs(b.cftc.mm_net_pct_52s - 50) - Math.abs(a.cftc.mm_net_pct_52s - 50)).slice(0, 8);
      const medida = cmdsSazonalHtml();
      const qualitativa = `<div style="font-size:12px;font-weight:700;color:#f5b800">MAPA SAZONAL QUALITATIVO (sem série medida ainda)</div><table class="bbg-tbl"><thead><tr><th>Ativo</th>${meses.map((m) => `<th style="text-align:center">${m}</th>`).join('')}</tr></thead><tbody>
            ${mapa.map(([nm, arr]) => `<tr><td class="tk">${E(nm)}</td>${arr.map((s) => `<td style="text-align:center;font-weight:700;color:${s === '+' ? '#34d399' : s === '-' ? '#f87171' : '#94a3b8'}">${s === '+' ? '▲' : s === '-' ? '▼' : '•'}</td>`).join('')}</tr>`).join('')}
          </tbody></table>`;
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🌡️ SAZONALIDADE, TERMÔMETRO RISK-ON / RISK-OFF &amp; EXTREMOS CFTC</div><span class="pane-badge">Régua histórica</span></div>
        <div class="pane-body">
          ${cmdsBox('🌡️ Termômetro risk-on / risk-off', cmdsTermometro())}
          ${medida || qualitativa}
          <div style="margin-top:12px;font-size:12px;font-weight:700;color:#f5b800">TERMÔMETRO DE POSICIONAMENTO CFTC (PERCENTIL 52 SEMANAS, OS MAIS EXTREMOS PRIMEIRO)</div>
          <div class="card-grid" style="margin-top:6px">
            ${cftcExt.length ? cftcExt.map((c) => `<div class="kpi-card"><div class="kpi-lbl">${E(c.nome)}</div><div class="kpi-val ${c.cftc.mm_net_pct_52s >= 80 ? 'up' : c.cftc.mm_net_pct_52s <= 20 ? 'dn' : 'amb'}">P${c.cftc.mm_net_pct_52s}</div><div class="kpi-sub">Líquido ${c.cftc.mm_net > 0 ? '+' : ''}${fmtN(c.cftc.mm_net, 0)} ctv · ${c.cftc.mm_net_var_sem > 0 ? '+' : ''}${fmtN(c.cftc.mm_net_var_sem, 0)} na semana</div></div>`).join('') : '<div class="empty-msg">Carregando dados CFTC…</div>'}
          </div>
          ${rodapeDados}
        </div></section>`;
    }

    if (sub === 'AGENDA') {
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">📅 CALENDÁRIO OFICIAL DE COMMODITIES &amp; NOTÍCIAS POR SETOR</div><span class="pane-badge">Horário de Brasília</span></div>
        <div class="pane-body">
          ${cmdsAgendaHtml()}
          ${renderCmdsNewsSetor('agro', 'Agro & Grãos (Milho, Soja, Boi, Café)', 'Notícias Agrícolas · G1 Agro · Canal Rural')}
          ${renderCmdsNewsSetor('petroleo', 'Energia & Petróleo', 'OilPrice · Bloomberg Línea · CNBC')}
          ${renderCmdsNewsSetor('minerio', 'Metais & Minério', 'Bloomberg Línea · InfoMoney · Investing')}
        </div></section>`;
    }

    if (sub === 'BASIS_CLIMA') {
      const pCbot = pxItem(byId('milho_cbot')), pLe = pxItem(byId('boi_cme')), pZs = pxItem(byId('soja_cbot')), pKc = pxItem(byId('cafe_ny'));
      const itensPar = [
        ['Milho (CCM × ZC)', pxItem(byId('milho_b3')), pCbot != null && usdBrl ? ((pCbot > 25 ? pCbot / 100 : pCbot) * 2.3621 * usdBrl) : null, 'R$/sc'],
        ['Boi (BGI × LE peso vivo)', pxItem(byId('boi_b3')), pLe != null && usdBrl ? ((pLe > 10 ? pLe / 100 : pLe) * 33.0693 * usdBrl) : null, 'R$/@'],
        ['Soja (ZS equiv.)', null, pZs != null && usdBrl ? ((pZs > 40 ? pZs / 100 : pZs) * 2.2046 * usdBrl) : null, 'R$/sc'],
        ['Café (ICF × KC)', pxItem(byId('cafe_b3')), pKc != null ? ((pKc > 20 ? pKc / 100 : pKc) * 132.277) : null, 'US$/sc']
      ];
      const en = term.enso;
      const corEnso = en?.fase === 'EL NIÑO' ? '#f87171' : en?.fase === 'LA NIÑA' ? '#60a5fa' : '#f5b800';
      const ensoHtml = en ? `<div class="card-grid">
          ${cmdsKpi('ENSO agora', `<span style="color:${corEnso}">${E(en.fase)}</span>`, `ONI ${en.ultimo.anom > 0 ? '+' : ''}${fmtN(en.ultimo.anom, 2)} °C no trimestre ${E(en.ultimo.tri)} ${E(en.ultimo.ano)} · NOAA`)}
          ${cmdsKpi('O que costuma trazer', en.fase === 'EL NIÑO' ? 'Sul chuvoso, Norte seco' : en.fase === 'LA NIÑA' ? 'Sul seco, Norte chuvoso' : 'Sem viés forte', en.fase === 'EL NIÑO' ? 'risco de seca no Norte/Nordeste; Argentina tende a colher bem' : en.fase === 'LA NIÑA' ? 'risco para a safra no Sul e na Argentina' : 'clima segue padrões locais')}
        </div>${cmdsLinhaSvg([{ v: en.ultimos_12.map((x) => x.anom), cor: corEnso, nome: 'ONI (anomalia °C), últimos 12 trimestres' }], { zero: true, dec: 1, h: 110, aria: 'ONI últimos 12 trimestres', rotulosX: [[0, en.ultimos_12[0].tri + ' ' + String(en.ultimos_12[0].ano).slice(2)], [en.ultimos_12.length - 1, en.ultimo.tri + ' ' + String(en.ultimo.ano).slice(2)]] })}<div style="font-size:11px;color:#94a3b8;margin-top:4px">El Niño a partir de +0,5 °C e La Niña a partir de −0,5 °C, por cinco trimestres seguidos na regra oficial da NOAA.</div>` : '<div class="empty-msg">O ENSO entra na próxima coleta do fechamento.</div>';
      return `<section class="pane dt-pane-grow">${navBar}
        <div class="pane-hd"><div class="pane-title">🌦️ BASIS, PARIDADE, CLIMA (NOAA ENSO) &amp; ROTAS DO AGRO (NASA EONET)</div><button type="button" class="pbtn on" data-fn="MAPA" data-mapa-modo="rotas">Abrir Rotas &amp; Clima</button></div>
        <div class="pane-body">
          <table class="bbg-tbl"><thead><tr><th>Commodity</th><th class="num">B3</th><th class="num">Intl. Equiv.</th><th class="num">Spread</th><th>Unid.</th></tr></thead><tbody>
            ${itensPar.map(([nm, b3, eq, un]) => {
              const sp = (b3 != null && eq != null) ? b3 - eq : null;
              return `<tr><td class="tk">${E(nm)}</td><td class="num">${b3 != null ? fmtN(b3, 2) : '—'}</td><td class="num amb">${eq != null ? fmtN(eq, 2) : '—'}</td><td class="num ${sp != null ? (sp >= 0 ? 'up' : 'dn') : ''}">${sp != null ? (sp >= 0 ? '+' : '') + fmtN(sp, 2) : '—'}</td><td>${E(un)}</td></tr>`;
            }).join('')}
          </tbody></table>
          <div class="mut v1630-nota">Boi: equivalente de Chicago em peso vivo (¢/lb × 33,0693); a arroba da B3 é de carcaça e o rendimento (~54%) não foi aplicado.</div>
          ${cmdsBox('🌊 El Niño / La Niña (NOAA ONI)', ensoHtml)}
          <div class="eco-row" style="margin-top:10px"><b>Clima &amp; Satélite:</b><span>NOAA ONI (El Niño / La Niña) · NASA EONET (eventos climáticos ativos) · NASA FIRMS (focos de calor em regiões produtoras) no mapa de Rotas &amp; Clima.</span></div>
          <div class="eco-row"><b>Portos Brasileiros Monitorados:</b><span>Santos (SP), Paranaguá (PR), Barcarena (PA), Itaqui (MA) e Rio Grande (RS).</span></div>
          <div class="eco-row"><b>Zonas de Tensão Marítima:</b><span>Estreito de Ormuz (petróleo), Canal de Suez / Mar Vermelho e Canal do Panamá (restrição hídrica de graneleiros).</span></div>
          ${rodapeDados}
        </div></section>`;
    }

    const selKey = String(state.cmdSel || '').toLowerCase();
    const sel = list.find((c) => c && (String(c.id || '').toLowerCase() === selKey || String(c.ticker || '').toLowerCase() === selKey || String(c.simbolo || '').toLowerCase() === selKey)) || list[0] || null;
    const drivers = Array.isArray(sel?.drivers) ? sel.drivers : [];
    const spreads = Array.isArray(intel.spreads) ? intel.spreads.slice(0, 8) : [];
    const spreadRows = spreads.map((s) => `<tr>
      <td class="tk">${E(s.titulo || s.nome || s.par || '—')}</td>
      <td class="num amb">${s.valor != null ? fmtN(s.valor, 2) : '—'}</td>
      <td>${E(s.leitura || s.nota || s.status || '—')}</td>
    </tr>`).join('');
    const pm = intel.painel_macro || {};
    const tSel = sel?.id ? term.tecnico?.[sel.id] : null;
    const macroCards = `<div class="card-grid" style="padding:8px 8px 0">
        ${cmdsKpi('Dólar global (DXY)', pm.dxy?.valor != null ? fmtN(pm.dxy.valor, 2) : '—', `<span class="${cmdsCls(pm.dxy?.var_pct)}">${cmdsPctTxt(pm.dxy?.var_pct)}</span> · DXY forte pesa nas commodities`)}
        ${cmdsKpi('Dólar / real', usdBrl ? 'R$ ' + fmtN(usdBrl, 4) : '—', 'converte Chicago para a B3')}
        ${cmdsKpi('Treasury 10 anos', (() => { const t = macroUnico('us10y'); const v = t && num(t.v) != null ? num(t.v) : num(pm.us10y?.valor); return v != null ? fmtN(v, 2) + '%' : '—'; })(), /* v1652: Treasury 10 anos único (DiarioDados), o mesmo do WB e do ECST */ pm.juro_real_eua?.valor != null ? 'juro real ' + fmtN(pm.juro_real_eua.valor, 2) + '% (custo de carregar estoque)' : '')}
        ${cmdsKpi('China', pm.china?.pib != null ? 'PIB ' + fmtN(pm.china.pib, 1) + '%' : '—', pm.china ? `juros ${fmtN(pm.china.juros, 2)}% · inflação ${fmtN(pm.china.inflacao, 1)}%` : 'maior compradora de grãos e minério')}
      </div>`;

    return `<div style="display:flex;flex-direction:column;height:100%;min-height:0">${navBar}${macroCards}<div class="dt-desk-grid" style="grid-template-columns:52% 1fr;flex:1;min-height:0">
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
            // v1648: cotações de commodities vêm do TradingView com atraso; fora da sessão (calendário CME) → "Fechado"
            const rotCmd = sessaoEstadoV1648('ES') === 'fechado' ? 'Fechado' : 'Atrasado 15 min';
            return maxTs ? (rotCmd + ' · ' + fmtDt(Math.floor(maxTs / 1000), true)) : (intel.atualizado_em ? fmtDt(intel.atualizado_em, true) : rotCmd);
          })())}</span></div>
          <div class="pane-body">${renderCmdsTable()}</div>
        </section>
      </div>
      <div class="dt-desk-col">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Ficha CFTC &amp; Drivers · ${E(sel?.nome || sel?.ticker || 'Commodity')}</div>${sel ? `<button type="button" class="pbtn on" data-cmd-open-ficha="${E(sel.id || sel.simbolo)}">Ficha Completa</button>` : '<span class="pane-badge">Global</span>'}</div>
          <div class="pane-body">
            ${sel ? `<div class="card-grid">
              <div class="kpi-card"><div class="kpi-lbl">Vencimento / Unidade</div><div class="kpi-val">${E(sel.vencimento_ref || '—')}</div><div class="kpi-sub">${E(sel.unidade || '')}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Posicionamento CFTC</div><div class="kpi-val amb">${sel.cftc?.mm_net != null ? (sel.cftc.mm_net > 0 ? '+' : '') + fmtN(sel.cftc.mm_net, 0) : '—'}</div><div class="kpi-sub">${E(sel.cftc ? 'P' + sel.cftc.mm_net_pct_52s + ' em 52 semanas · ' + (sel.cftc.leitura || '') : (sel.cftc_nota || 'COT semanal'))}</div></div>
              ${tSel ? cmdsKpi('Regime (ADX)', E(tSel.regime?.regime || '—'), tSel.regime?.adx != null ? 'ADX ' + fmtN(tSel.regime.adx, 1) + ' · ' + E(tSel.regime.direcao) : '') : ''}
              ${tSel ? cmdsKpi('Desempenho no mês', `<span class="${cmdsCls(tSel.perf?.mes)}">${tSel.perf?.mes != null ? (tSel.perf.mes > 0 ? '+' : '') + fmtN(tSel.perf.mes, 1) + '%' : '—'}</span>`, `ano ${tSel.perf?.ano != null ? fmtN(tSel.perf.ano, 1) + '%' : '—'} · RSI ${tSel.rsi != null ? fmtN(tSel.rsi, 0) : '—'}`) : ''}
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
    // v1648: sem taxas inventadas — cotação faltando deixa a célula com "—"
    const posPx = (k) => { const v = getPx(k); return v != null && v > 0 ? v : null; };
    const usdBrl = posPx('USDBRL');
    const eurUsd = posPx('EURUSD');
    const gbpUsd = posPx('GBPUSD');
    const usdJpy = posPx('USDJPY');

    const rates = { USD: 1, BRL: usdBrl, EUR: eurUsd != null ? 1 / eurUsd : null, GBP: gbpUsd != null ? 1 / gbpUsd : null, JPY: usdJpy };
    const curs = ['USD', 'BRL', 'EUR', 'GBP', 'JPY'];
    const mtxHead = curs.map((c) => `<th class="num">${c}</th>`).join('');
    const mtxBody = curs.map((r) => {
      const cells = curs.map((c) => {
        if (r === c) return '<td class="num mut">1,0000</td>';
        if (rates[c] == null || rates[r] == null) return '<td class="num mut">—</td>'; // v1648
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
          <div class="pane-hd"><div class="pane-title">WCRS · Moedas Globais (Tempo Real)</div><span class="pane-badge">${state.cache.liveSources.profit && Object.values(state.cache.liveProfit || {}).some((q) => profitFresco(q)) ? 'Profit + TV' : 'TradingView'}</span></div>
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
              <div class="kpi-card"><div class="kpi-lbl">BTC / USDT (Binance)</div><div class="kpi-val amb">${btc?.px != null ? 'USDT ' + fmtN(btc.px, 2) : '—'}</div><div class="kpi-sub ${clsChg(btc?.d1)}">${btc?.d1 != null ? fmtPct(btc.d1, 2) : 'Conectando…'}</div></div>
              <div class="kpi-card"><div class="kpi-lbl">ETH / USDT (Binance)</div><div class="kpi-val">${eth?.px != null ? 'USDT ' + fmtN(eth.px, 2) : '—'}</div><div class="kpi-sub ${clsChg(eth?.d1)}">${eth?.d1 != null ? fmtPct(eth.d1, 2) : 'Conectando…'}</div></div>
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

    // v1648: cotação ao vivo primeiro; FRED (fechamento diário) só como reserva
    const comPx = (q) => (q && num(q.px ?? q.preco) != null ? q : null);
    // v1652: Treasuries únicos (DiarioDados.macro.us10y/us2y: cotação do dia e, sem ela, FRED) — iguais ao ECST
    const tUnico = (nome) => { const t = macroUnico(nome); return t && num(t.v) != null ? { px: num(t.v), fonte: t.fonte, fred: /FRED/.test(String(t.fonte || '')), data: t.data } : null; };
    const u10 = (dadosUnicos() ? tUnico('us10y') : null) || comPx(qIdx.get('US10Y')) || comPx(qIdx.get('TVC:US10Y')) || fredFallbackQuote('US10Y');
    const u02 = (dadosUnicos() ? tUnico('us2y') : null) || comPx(qIdx.get('US02Y')) || comPx(qIdx.get('TVC:US02Y')) || fredFallbackQuote('US02Y');
    const dxy = qIdx.get('DXY') || qIdx.get('TVC:DXY');
    const brl = qIdx.get('USDBRL') || qIdx.get('FX_IDC:USDBRL');
    const vix = qIdx.get('VIX') || qIdx.get('TVC:VIX');
    const u10Px = num(u10?.px ?? u10?.preco);
    const u02Px = num(u02?.px ?? u02?.preco);
    let spreadEua = (u10Px != null && u02Px != null) ? (u10Px - u02Px) : null;
    // v1648: as duas pernas do FRED → usar a última data em comum das séries DGS10 e DGS2
    if (u10?.fred && u02?.fred) {
      const serF = (k) => { const r = state.cache.fredEua?.series?.[k]; const a = Array.isArray(r) ? r : (r?.dados || []); return new Map(a.map((p) => [String(Array.isArray(p) ? p[0] : p?.d), num(Array.isArray(p) ? p[1] : p?.v)]).filter((x) => x[0] && x[1] != null)); };
      const m10 = serF('DGS10'), m02 = serF('DGS2');
      const dc = [...m10.keys()].filter((d) => m02.has(d)).sort().pop();
      spreadEua = dc ? m10.get(dc) - m02.get(dc) : null;
    }

    // v1652: Selic, IPCA 12 m e juro real ex-post do DiarioDados (mesmos números do ECST, COPOM e do app)
    const selicVal = dadosUnicos() ? num(macroUnico('selic')?.v) : num(snap?.brasil?.selic?.valor ?? mf.brasil?.selic_meta?.valor);
    const ipcaVal = dadosUnicos() ? num(macroUnico('ipca12')?.v) : num(snap?.brasil?.ipca12m?.valor ?? mf.brasil?.ipca_12m?.valor);
    const juroRealBr = dadosUnicos() ? num(macroUnico('juroReal')?.v) : ((selicVal != null && ipcaVal != null) ? (((1 + selicVal / 100) / (1 + ipcaVal / 100) - 1) * 100) : null);
    // v1648: carry BR−EUA = Selic − juro básico do Fed (mesma fonte do WCRS), não Selic − Treasury 10 anos
    const fedPol = fedPoliticaAtual()?.v ?? null;
    const carryBrUs = (selicVal != null && fedPol != null) ? (selicVal - fedPol) : null;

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
          <div class="pane-body">${renderWbTable()}${wbCurvas('di')}</div>
        </section>
      </div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Liquidez &amp; Risco Sistêmico (FRED / BCB)</div><span class="pane-badge">${E(String(liq.nivel_geral || (spreadEua != null && spreadEua < 0 ? 'Atenção' : 'Monitorado')).toUpperCase())}</span></div>
          <div class="pane-body">
            <div class="card-grid" style="margin-bottom:8px">
              <div class="kpi-card"><div class="kpi-lbl">US10Y − US02Y</div><div class="kpi-val ${clsChg(spreadEua)}">${spreadEua != null ? (spreadEua > 0 ? '+' : '') + fmtN(spreadEua, 2) + ' p.p.' : (u10Px != null ? fmtN(u10Px, 2) + '% (10Y)' : '—')}</div><div class="kpi-sub">Inclinação Curva EUA</div></div>
              <div class="kpi-card"><div class="kpi-lbl">Selic · Carry BR−EUA</div><div class="kpi-val amb">${selicVal != null ? fmtN(selicVal, 2) + '%' : '—'}</div><div class="kpi-sub">${carryBrUs != null ? 'Carry vs Fed ' + (carryBrUs > 0 ? '+' : '') + fmtN(carryBrUs, 2) + ' p.p.' : 'IPCA: ' + (ipcaVal != null ? fmtN(ipcaVal, 2) + '%' : '—')}</div></div>
            </div>
            <table class="bbg-tbl"><thead><tr><th>Indicador de Liquidez</th><th class="num">Leitura</th><th>Estado</th></tr></thead><tbody>${liqRows || '<tr><td colspan="3" class="empty-msg">Sem indicadores disponíveis.</td></tr>'}</tbody></table>
            ${wbCurvas('eua')}
          </div>
        </section>
      </div>
    </div>`;
  }

  // v1805: Balanços do ECO. CVM: o mais novo primeiro, um por documento, título cortado com reticências.
  // SEC: serie_receita vem do mais novo para o mais velho; vale o maior fim, e período com mais de 18 meses não entra.
  function balancosRecentes(cvmRel, secFund, agora = Date.now()) {
    const RESULTADO = /resultado|desempenho|release|ITR|DFP|demonstra|balan[çc]o|[1-4]T\d{2}/i;
    const vistos = new Set(), cvmTodos = [];
    for (const [tk, it] of Object.entries(cvmRel?.itens || {})) {
      const rel = Array.isArray(it?.releases) ? it.releases[0] : it;
      if (!rel) continue;
      const chave = rel.link || (rel.titulo || '') + '|' + (rel.data || '');
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      let titulo = String(rel.titulo || rel.ref || 'Release CVM').trim();
      if (titulo.length >= 138) titulo = titulo.replace(/[\s·|,;:–—-]+$/, '') + '…';
      cvmTodos.push({ tk, titulo, data: String(rel.data || ''), resultado: RESULTADO.test(titulo) });
    }
    const ord = (a, b) => b.data.localeCompare(a.data);
    const so = cvmTodos.filter((x) => x.resultado).sort(ord);
    const cvm = (so.length ? so : cvmTodos.sort(ord)).slice(0, 8);
    const limite = new Date(agora - 548 * 864e5).toISOString().slice(0, 10);
    const sec = Object.entries(secFund?.tickers || {}).map(([tk, it]) => {
      const fins = (Array.isArray(it?.serie_receita) ? it.serie_receita : []).map((r) => String(r?.fim || '')).filter((f) => /^\d{4}-\d{2}-\d{2}/.test(f));
      return { tk, setor: it?.sic_descricao || 'SEC', fim: fins.length ? fins.reduce((a, b) => (b > a ? b : a)) : '' };
    }).filter((x) => x.fim && x.fim >= limite).sort((a, b) => b.fim.localeCompare(a.fim)).slice(0, 6);
    return { cvm, sec };
  }

  function renderEcoDesktop() {
    const ds = state.cache.dadosSaiu || {};
    const dsItens = Array.isArray(ds.itens) ? ds.itens.slice(0, 10) : [];
    // v1648: worker manda proj (projeção), un (unidade) e escala (K/M/B) → usar e mostrar a unidade
    const fmtDado = (v, it) => {
      if (v == null || v === '') return '—';
      const n = num(v);
      if (n == null) return String(v);
      const un = String(it?.un || '').trim(), esc = String(it?.escala || '').trim();
      const casas = un === '%' ? 2 : (Number.isInteger(n) ? 0 : (Math.abs(n) >= 10 ? 1 : 2));
      return fmtN(n, casas) + esc + (un === '%' ? '%' : (un ? ' ' + un : ''));
    };
    const dsRows = dsItens.map((it) => `<tr>
      <td class="tk">${E(it.p || '')} · ${E(it.t || it.orig || '—')}</td>
      <td class="num amb">${E(fmtDado(it.atual ?? it.v, it))}</td>
      <td class="num mut">${E(fmtDado(it.proj ?? it.prev ?? it.previsao, it))}</td>
      <td class="num mut">${E(fmtDado(it.ant ?? it.anterior, it))}</td>
    </tr>`).join('');

    const { cvm: cvmLinhas, sec: secLinhas } = balancosRecentes(state.cache.cvmReleases, state.cache.secFund);
    const cvmList = cvmLinhas.map((x) => `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(x.tk)}">${E(x.tk)}</button></td><td>${E(x.titulo)}</td><td class="num">${E(dataBrCompleta(x.data) || '—')}</td></tr>`).join('');
    // v1648: fim é o fim do período fiscal, não a data de entrega
    const secList = secLinhas.map((x) => `<tr><td class="tk">${E(x.tk)}</td><td>${E(x.setor)}</td><td class="num">período ${E(dataBrCompleta(x.fim))}</td></tr>`).join('');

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
      // v1648: Binance cota em USDT; sem dado a fonte é "—"; variação do TV é da sessão, não 24h
      const pxDeBinance = num(live.px) != null;
      const unPx = pxDeBinance || /USDT$/i.test(String(q.s || '')) ? 'USDT ' : 'US$ ';
      const d1Sessao = num(live.d1) == null && d1 != null;
      const src = live.fonte || q.fonte || (px != null ? (pxDeBinance ? 'Binance' : 'TradingView') : '—');
      const ampPct = (hi != null && lo != null && lo > 0) ? ((hi - lo) / lo) * 100 : null;
      const posRange = (px != null && hi != null && lo != null && hi > lo) ? ((px - lo) / (hi - lo)) * 100 : null;
      liveStats.push({ tk: c.tk, nm: c.nm, px, d1, ampPct, posRange });
      const fRow = tickRowCls(c.tk, px);
      const fCell = tickCellCls(c.tk, px);
      return `<tr class="row-click ${fRow}" data-open-tk="${E(c.tk)}">
        <td class="tk">${E(c.tk)}</td>
        <td>${E(c.nm)}</td>
        <td class="num amb ${fCell}">${px != null ? unPx + fmtN(px, c.dec) : '—'}</td>
        <td class="num ${clsChg(d1)} ${fCell}">${d1 != null ? fmtPct(d1, 2) + (d1Sessao ? ' (sessão)' : '') : '—'}</td>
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
            <table class="bbg-tbl"><thead><tr><th>Ticker</th><th>Ativo</th><th class="num">Preço</th><th class="num">24h%</th><th class="num">Mín / Máx 24h</th><th class="num">Fonte</th></tr></thead><tbody>${rowsHtml}</tbody></table>
            ${criptoTiles(liveStats)}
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
            ${criptoGrafico(ativo)}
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

  /* ---------- v1630: telas cheias e funções novas (MOST, IMAP, ECST, ADR e correlações) ---------- */
  // Cotação de ações da B3: Profit aberto primeiro; sem ele, a rota pública /v1/cotacoes-ativos
  // (TradingView, com Yahoo de reserva na própria rota). Lotes de 60, cache de 60 s no aparelho.
  const B3Q_TTL = 60000;
  const tkB3 = (t) => /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(String(t || ''));
  async function ensureB3Quotes(tks, force = false) {
    const cache = state.cache.b3q || (state.cache.b3q = { ts: 0, map: {} });
    const lista = [...new Set((tks || []).map((t) => String(t || '').toUpperCase()).filter(tkB3))];
    // v1652: com o DiarioPreco, a busca é a mesma do app (garantir → /v1/cotacoes-ativos) e o mapa sai da regra única
    if (root.DiarioPreco && typeof root.DiarioPreco.garantir === 'function') {
      try { await ((typeof appCentral === 'function' ? appCentral()?.DiarioPreco : null) || root.DiarioPreco).garantir(lista, 'BR'); } catch {} // v1805: mesma memória que o app lê
      for (const t of lista) { const q = precoUnico(t, 'BR'); if (q) cache.map[t] = q; }
      cache.ts = Date.now();
      return cache.map;
    }
    const velho = force || Date.now() - cache.ts > B3Q_TTL;
    const pedir = velho ? lista : lista.filter((t) => !cache.map[t]);
    for (let i = 0; i < pedir.length; i += 60) {
      const lote = pedir.slice(i, i + 60);
      try {
        const j = await fetchJson(CF_V1 + 'cotacoes-ativos?br=' + encodeURIComponent(lote.join(',')), { cache: 'no-store' }, 12000);
        for (const [k, q] of Object.entries(j?.itens || {})) {
          if (!/^BR:/.test(k)) continue;
          const px = num(q?.px), ant = num(q?.ant);
          if (px > 0) cache.map[k.slice(3)] = { px, ant, d1: num(q?.d1) ?? (ant > 0 ? (px / ant - 1) * 100 : null), fonte: q?.fonte || 'TradingView', at: q?.at || null };
        }
      } catch {}
    }
    if (pedir.length) cache.ts = Date.now();
    return cache.map;
  }
  async function ensureUsQuotes(tks, force = false) {
    const cache = state.cache.usq || (state.cache.usq = { ts: 0, map: {} });
    const lista = [...new Set((tks || []).map((t) => String(t || '').toUpperCase()).filter(Boolean))];
    // v1652: mesma busca e mesma regra de preço do app (DiarioPreco) para ações dos EUA
    if (root.DiarioPreco && typeof root.DiarioPreco.garantir === 'function') {
      try { await ((typeof appCentral === 'function' ? appCentral()?.DiarioPreco : null) || root.DiarioPreco).garantir(lista, 'US'); } catch {} // v1805
      for (const t of lista) { const q = precoUnico(t, 'US'); if (q) cache.map[t] = q; }
      cache.ts = Date.now();
      return cache.map;
    }
    if (!force && Date.now() - cache.ts < B3Q_TTL && lista.every((t) => cache.map[t])) return cache.map;
    for (let i = 0; i < lista.length; i += 60) {
      const lote = lista.slice(i, i + 60);
      try {
        const j = await fetchJson(CF_V1 + 'cotacoes-ativos?us=' + encodeURIComponent(lote.join(',')), { cache: 'no-store' }, 12000);
        for (const [k, q] of Object.entries(j?.itens || {})) {
          if (!/^US:/.test(k)) continue;
          const px = num(q?.px), ant = num(q?.ant);
          if (px > 0) cache.map[k.slice(3)] = { px, ant, d1: num(q?.d1) ?? (ant > 0 ? (px / ant - 1) * 100 : null), fonte: q?.fonte || 'TradingView', at: q?.at || null };
        }
      } catch {}
    }
    cache.ts = Date.now();
    return cache.map;
  }
  function b3Quote(tk) {
    // v1652: preço único do app (DiarioPreco.get 'BR'); o código abaixo fica só para quando o módulo não está carregado
    const pu = precoUnico(tk, 'BR');
    if (pu !== undefined) return pu || state.cache.b3q?.map?.[tk] || null;
    const pf = state.cache.liveProfit?.[tk];
    const pfPx = num(pf?.px ?? pf?.preco ?? pf?.ult);
    if (pfPx > 0 && profitFresco(pf)) { // v1648: só Profit fresco (≤180 s)
      const ant = num(pf?.fechamentoAnterior ?? pf?.pc ?? pf?.ant);
      const d1 = num(pf?.d1) ?? (ant > 0 ? (pfPx / ant - 1) * 100 : null);
      return { px: pfPx, ant: ant ?? (d1 != null ? pfPx / (1 + d1 / 100) : null), d1, fonte: 'Profit' };
    }
    return state.cache.b3q?.map?.[tk] || null;
  }
  // v1652: cotação de ação dos EUA pela mesma regra (DiarioPreco.get 'US'); sem o módulo, o mapa de ensureUsQuotes
  function usQuote(tk) {
    const pu = precoUnico(tk, 'US');
    if (pu !== undefined) return pu || state.cache.usq?.map?.[tk] || null;
    return state.cache.usq?.map?.[tk] || null;
  }

  // Ibovespa pela conta da B3: pontos da ação = quantidade teórica × (preço − fechamento anterior) ÷ redutor.
  function ibovCalc() {
    const ib = state.cache.indicesB3?.indices?.IBOV;
    if (!ib || !(num(ib.redutor) > 0) || !Array.isArray(ib.itens)) return null;
    const R = num(ib.redutor);
    const itens = [];
    let cobertura = 0;
    for (const row of ib.itens) {
      const t = String(row[0] || '').toUpperCase(), q = num(row[1]), part = num(row[2]) || 0;
      const c = b3Quote(t);
      if (!c || !(c.px > 0) || !(c.ant > 0) || !(q > 0)) { itens.push({ t, q, part, px: null, v: null, pts: null }); continue; }
      cobertura += part;
      itens.push({ t, q, part, px: c.px, ant: c.ant, v: (c.px / c.ant - 1) * 100, pts: q * (c.px - c.ant) / R, fonte: c.fonte });
    }
    const ok = itens.filter((x) => x.px != null);
    const pts = ok.reduce((s, x) => s + x.pts, 0);
    const fontes = [...new Set(ok.map((x) => x.fonte))];
    return {
      data: ib.data, itens, ok, pts, cobertura: Math.min(100, cobertura), fontes,
      altas: ok.filter((x) => x.v > 0.005).length, baixas: ok.filter((x) => x.v < -0.005).length,
      estaveis: ok.filter((x) => Math.abs(x.v) <= 0.005).length
    };
  }
  // Setor de cada ação pela carteira dos índices setoriais da B3 (sem lista inventada).
  const SETORES_B3 = [['IFNC', 'Financeiro'], ['IMAT', 'Materiais básicos'], ['IEEX', 'Energia elétrica'], ['UTIL', 'Saneamento e utilidades'], ['IMOB', 'Imobiliário'], ['ICON', 'Consumo'], ['INDX', 'Indústria e outros']];
  const PETRO_B3 = new Set(['PETR3', 'PETR4', 'PRIO3', 'RECV3', 'BRAV3', 'CSAN3', 'UGPA3', 'VBBR3', 'RAIZ4']);
  function setorB3(tk) {
    if (PETRO_B3.has(tk)) return 'Petróleo e gás';
    const ix = state.cache.indicesB3?.indices || {};
    for (const [id, nome] of SETORES_B3) if (Array.isArray(ix[id]?.itens) && ix[id].itens.some((r) => r[0] === tk)) return nome;
    return 'Indústria e outros';
  }
  function heatColor(v) {
    if (v == null) return 'background:#141923;color:#64748b';
    const a = Math.min(1, Math.abs(v) / 3);
    const bg = v >= 0 ? `rgba(0,${Math.round(110 + 90 * a)},${Math.round(70 + 40 * a)},${(0.22 + 0.6 * a).toFixed(2)})` : `rgba(${Math.round(150 + 90 * a)},${Math.round(40 - 10 * a)},${Math.round(40 - 10 * a)},${(0.22 + 0.6 * a).toFixed(2)})`;
    return `background:${bg};color:#fff`;
  }

  // Gráfico de linhas em SVG (várias séries de [x(0..1), y]). Sem biblioteca, desenha no aparelho.
  function svgLinhas(series, { altura = 190, rotY = (v) => fmtN(v, 2), rotX = [], base = null } = {}) {
    const todos = series.flatMap((s) => s.pts.map((p) => p[1])).filter(Number.isFinite);
    if (todos.length < 2) return '';
    if (base != null) todos.push(base);
    const mn = Math.min(...todos), mx = Math.max(...todos), sp = Math.max(1e-9, mx - mn);
    const W = 600, x0 = 52, x1 = W - 92, y0 = 12, y1 = altura - 22, H = y1 - y0;
    const Y = (v) => (y1 - ((v - mn) / sp) * H);
    const linhas = series.map((s) => {
      const pts = s.pts.filter((p) => Number.isFinite(p[1]));
      if (pts.length < 2) return '';
      const ult = pts[pts.length - 1];
      return `<polyline fill="none" stroke="${s.cor}" stroke-width="${s.w || 1.8}" points="${pts.map((p) => `${(x0 + p[0] * (x1 - x0)).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}"/>
        <text x="${x1 + 5}" y="${Y(ult[1]).toFixed(1)}" fill="${s.cor}" font-size="10" font-weight="700" font-family="monospace" dominant-baseline="middle">${E(s.rot)} ${E(rotY(ult[1]))}</text>`;
    }).join('');
    const marcas = rotX.map(([p, txt], i) => `<text x="${(x0 + p * (x1 - x0)).toFixed(0)}" y="${altura - 6}" text-anchor="${i === 0 ? 'start' : i === rotX.length - 1 ? 'end' : 'middle'}" fill="#94a3b8" font-size="9.5" font-family="monospace">${E(txt)}</text>`).join('');
    const lb = base != null ? `<line x1="${x0}" y1="${Y(base).toFixed(1)}" x2="${x1}" y2="${Y(base).toFixed(1)}" stroke="#64748b" stroke-dasharray="4 3"/>` : '';
    return `<svg viewBox="0 0 ${W} ${altura}" preserveAspectRatio="none" style="width:100%;height:${altura}px;display:block;background:#070a0f;border:1px solid var(--line);border-radius:3px">
      <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="#1e293b" stroke-dasharray="2 3"/>
      <line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="#1e293b" stroke-dasharray="2 3"/>
      <text x="${x0 - 6}" y="${y0 + 4}" text-anchor="end" fill="#94a3b8" font-size="9.5" font-family="monospace">${E(rotY(mx))}</text>
      <text x="${x0 - 6}" y="${y1 + 3}" text-anchor="end" fill="#94a3b8" font-size="9.5" font-family="monospace">${E(rotY(mn))}</text>
      ${lb}${linhas}${marcas}
    </svg>`;
  }
  // Barras horizontais com valor (lista ordenada).
  function barrasHtml(itens, { fmt = (v) => fmtN(v, 2), max = null } = {}) {
    const m = max ?? Math.max(1e-9, ...itens.map((x) => Math.abs(num(x.v) || 0)));
    return `<div class="v1630-barras">${itens.map((x) => {
      const v = num(x.v);
      const w = v == null ? 0 : Math.max(1, Math.abs(v) / m * 100);
      return `<div class="v1630-bar"${x.tk ? ` data-open-tk="${E(x.tk)}" role="button" tabindex="0"` : ''}><span class="v1630-bar-l">${E(x.rot)}</span><span class="v1630-bar-t"><i class="${x.barra || (v != null && v < 0 ? 'neg' : 'pos')}" style="width:${w.toFixed(1)}%"></i></span><b class="num ${x.cls || clsChg(v)}">${v == null ? '—' : E(fmt(v))}</b></div>`;
    }).join('')}</div>`;
  }
  const serieFred = (k) => {
    const raw = state.cache.fredEua?.series?.[k];
    const arr = Array.isArray(raw) ? raw : (raw?.dados || []);
    return arr.map((p) => [String(Array.isArray(p) ? p[0] : p.d), num(Array.isArray(p) ? p[1] : p.v)]).filter((p) => p[0] && p[1] != null);
  };
  // v1648: data de coleta em horário de Brasília (o ISO em UTC depois das 21h mostrava o dia seguinte)
  const dataBrIso = (iso) => { const t = Date.parse(String(iso || '')); return Number.isFinite(t) ? brtDateKey(t / 1000) : String(iso || '').slice(0, 10); };
  // v1805: data ISO (aaaa-mm-dd) → dd/mm/aaaa; o que não é ISO passa como veio.
  const dataBrCompleta = (s) => { const m = String(s ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s ?? ''); };
  // v1805: chance do próximo Copom pela curva de DI (/v1/juros → copom_prob), a mesma que a Agenda › Bancos centrais mostra.
  function copomProximo(juros) {
    const hoje = brtDateKey(Date.now());
    const r = (juros?.copom_prob?.reunioes || []).find((x) => String(x?.decisao || '') >= hoje);
    const cs = [...(r?.cenarios || r?.chances || [])].filter((c) => Number.isFinite(c?.prob) && Number.isFinite(c?.mov_pb)).sort((a, b) => b.prob - a.prob);
    if (!r || !cs.length) return null;
    const rot = (m) => (Math.abs(m) < 3 ? 'Manter' : (m > 0 ? 'Subir ' : 'Cortar ') + fmtN(Math.abs(m) / 100, 2));
    return { data: r.decisao, top: rot(cs[0].mov_pb) + ' ' + Math.round(cs[0].prob) + '%', resto: cs.slice(1).map((c) => rot(c.mov_pb) + ' ' + Math.round(c.prob) + '% · ').join('') };
  }
  const dataCurta = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/); return m ? (m[3] ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : `${m[2]}/${m[1].slice(2)}`) : String(s || ''); };

  // Correlação dos retornos diários (Pearson), alinhados por data comum de cada par.
  const CORR_ATIVOS = ['IBOV', 'USDBRL', 'SPX', 'NDX', 'DXY', 'US10Y', 'BRENT', 'OURO', 'BTC', 'VIX'];
  async function ensureCorr(force = false) {
    if (!force && state.cache.corr && Date.now() - state.cache.corr.ts < 10 * 60000) return state.cache.corr;
    const res = await Promise.allSettled(CORR_ATIVOS.map((a) => loadCandles(a, '1A', force)));
    const series = {};
    res.forEach((r, i) => {
      const rows = r.status === 'fulfilled' ? (r.value?.all || []) : [];
      const m = new Map();
      for (const x of rows) if (x.c > 0) m.set(new Date(x.t * 1000).toISOString().slice(0, 10), x.c);
      if (m.size > 40) series[CORR_ATIVOS[i]] = m;
    });
    state.cache.corr = { ts: Date.now(), series };
    return state.cache.corr;
  }
  function pearson(a, b) {
    const n = a.length; if (n < 3) return null;
    const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
    let num1 = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num1 += x * y; da += x * x; db += y * y; }
    return da > 0 && db > 0 ? num1 / Math.sqrt(da * db) : null;
  }
  // v1648: interseção das datas de PREÇO primeiro; retornos calculados só entre datas comuns consecutivas
  // (antes cada ativo tinha retornos no próprio calendário e um retorno de 2 dias podia casar com um de 1 dia)
  function corrPar(sa, sb, janela, taxaA, taxaB) {
    const ds = [...sa.keys()].filter((d) => sb.has(d)).sort().slice(-(janela + 1));
    const ra = [], rb = [], dd = [];
    for (let i = 1; i < ds.length; i++) {
      const a0 = sa.get(ds[i - 1]), a1 = sa.get(ds[i]), b0 = sb.get(ds[i - 1]), b1 = sb.get(ds[i]);
      if (!(a0 > 0 && a1 > 0 && b0 > 0 && b1 > 0)) continue;
      ra.push(taxaA ? a1 - a0 : Math.log(a1 / a0));
      rb.push(taxaB ? b1 - b0 : Math.log(b1 / b0));
      dd.push(ds[i]);
    }
    return dd.length >= 20 ? { c: pearson(ra, rb), n: dd.length, de: dd[0], ate: dd[dd.length - 1] } : null;
  }
  function corrMatriz(series, janela) {
    const ks = CORR_ATIVOS.filter((k) => series[k]);
    const M = {};
    for (const a of ks) for (const b of ks) {
      if (a === b) { M[a + '|' + b] = { c: 1, n: null }; continue; }
      M[a + '|' + b] = corrPar(series[a], series[b], janela, a === 'US10Y', b === 'US10Y');
    }
    return { ks, M };
  }
  function corrHtml(janela = 60) {
    const cr = state.cache.corr;
    if (!cr) return '<div class="empty-msg" style="padding:10px">Calculando correlações (1 ano de preços diários)…</div>';
    const { ks, M } = corrMatriz(cr.series, janela);
    if (ks.length < 3) return '<div class="empty-msg" style="padding:10px">Séries diárias insuficientes para a matriz agora.</div>';
    let n = null, de = '', ate = '';
    for (const v of Object.values(M)) if (v?.n) { n = Math.max(n || 0, v.n); de = de && de < v.de ? de : v.de; ate = ate > v.ate ? ate : v.ate; }
    const cel = (v) => {
      if (!v || v.c == null) return '<td class="num flat">—</td>';
      if (v.n == null) return '<td class="num" style="background:#1a2030;color:#64748b">1</td>';
      const a = Math.min(1, Math.abs(v.c));
      const bg = v.c >= 0 ? `rgba(0,200,110,${(0.08 + 0.55 * a).toFixed(2)})` : `rgba(255,59,48,${(0.08 + 0.55 * a).toFixed(2)})`;
      return `<td class="num" style="background:${bg};color:#fff" title="${v.n} pregões em comum">${v.c >= 0 ? '+' : '−'}${fmtN(Math.abs(v.c), 2)}</td>`;
    };
    return `<table class="bbg-tbl v1630-corr"><thead><tr><th></th>${ks.map((k) => `<th class="num">${E(k)}</th>`).join('')}</tr></thead>
      <tbody>${ks.map((a) => `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(a)}">${E(a)}</button></td>${ks.map((b) => cel(M[a + '|' + b])).join('')}</tr>`).join('')}</tbody></table>
      <div class="mut v1630-nota">Correlação de Pearson dos retornos diários (US10Y: variação da taxa) nos últimos ${janela} pregões em comum de cada par${n ? `, até ${n} pregões entre ${E(dataCurta(de))} e ${E(dataCurta(ate))}` : ''}. Mercados com feriados diferentes usam só as datas em comum. Correlação passada não garante a futura.</div>`;
  }
  function corrMudancas() {
    const cr = state.cache.corr;
    if (!cr) return [];
    const a = corrMatriz(cr.series, 60), b = corrMatriz(cr.series, 250);
    const out = [];
    for (let i = 0; i < a.ks.length; i++) for (let j = i + 1; j < a.ks.length; j++) {
      const k = a.ks[i] + '|' + a.ks[j], c60 = a.M[k]?.c, c250 = b.M[k]?.c;
      if (c60 != null && c250 != null) out.push({ par: a.ks[i] + ' × ' + a.ks[j], c60, c250, d: c60 - c250, n60: a.M[k].n, n250: b.M[k].n });
    }
    return out.sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 10);
  }

  // Horário das bolsas (fuso local de cada praça; feriados não entram, por isso o aviso).
  const BOLSAS = [
    { id: 'B3', nome: 'B3 São Paulo', tz: 'America/Sao_Paulo', ab: '10:00', fe: '17:00', idx: 'IBOV' },
    { id: 'NYSE', nome: 'NYSE / Nasdaq', tz: 'America/New_York', ab: '09:30', fe: '16:00', idx: 'SPX' },
    { id: 'LSE', nome: 'Londres (LSE)', tz: 'Europe/London', ab: '08:00', fe: '16:30', idx: 'UKX' },
    { id: 'XETRA', nome: 'Frankfurt (Xetra)', tz: 'Europe/Berlin', ab: '09:00', fe: '17:30', idx: 'DAX' },
    { id: 'TSE', nome: 'Tóquio (TSE)', tz: 'Asia/Tokyo', ab: '09:00', fe: '15:30', idx: 'N225' },
    { id: 'HKEX', nome: 'Hong Kong (HKEX)', tz: 'Asia/Hong_Kong', ab: '09:30', fe: '16:00', idx: 'HSI' },
    { id: 'SSE', nome: 'Xangai (SSE)', tz: 'Asia/Shanghai', ab: '09:30', fe: '15:00', idx: 'SHCOMP' },
    { id: 'ASX', nome: 'Sydney (ASX)', tz: 'Australia/Sydney', ab: '10:00', fe: '16:00', idx: 'AS51' }
  ];
  function bolsasHtml(agora = Date.now()) {
    const linhas = BOLSAS.map((b) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: b.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
      const min = +p.hour * 60 + +p.minute;
      const [ah, am] = b.ab.split(':').map(Number), [fh, fm] = b.fe.split(':').map(Number);
      const abre = ah * 60 + am, fecha = fh * 60 + fm;
      const fimSemana = p.weekday === 'Sat' || p.weekday === 'Sun';
      const aberta = !fimSemana && min >= abre && min < fecha;
      const falta = aberta ? fecha - min : (!fimSemana && min < abre ? abre - min : null);
      const hm = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
      const quando = aberta ? `fecha em ${hm(falta)}` : falta != null ? `abre em ${hm(falta)}` : fimSemana ? 'fim de semana' : 'encerrada hoje';
      return `<tr><td class="tk">${E(b.nome)}</td><td class="num">${E(p.hour + ':' + p.minute)}</td><td class="num flat">${E(b.ab)}–${E(b.fe)}</td><td><span class="tag-pill ${aberta ? 'ok' : ''}">${aberta ? 'ABERTA' : 'FECHADA'}</span></td><td class="flat">${E(quando)}</td></tr>`;
    }).join('');
    return `<table class="bbg-tbl"><thead><tr><th>Bolsa</th><th class="num">Hora local</th><th class="num">Pregão</th><th>Situação</th><th>Próximo</th></tr></thead><tbody>${linhas}</tbody></table>
      <div class="mut v1630-nota">Pregão regular no horário local de cada praça; feriados e leilões não entram nesta conta.</div>`;
  }

  // ADRs brasileiros em Nova York × ação na B3 (variação do dia lado a lado; sem conversão de lotes).
  const ADRS_BR = [
    ['PBR.A', 'PETR4', 'Petrobras PN'], ['PBR', 'PETR3', 'Petrobras ON'], ['VALE', 'VALE3', 'Vale'], ['ITUB', 'ITUB4', 'Itaú Unibanco'],
    ['BBD', 'BBDC4', 'Bradesco'], ['ABEV', 'ABEV3', 'Ambev'], ['SBS', 'SBSP3', 'Sabesp'], ['EMBJ', 'EMBJ3', 'Embraer'],
    ['GGB', 'GGBR4', 'Gerdau'], ['SID', 'CSNA3', 'CSN'], ['CIG', 'CMIG4', 'Cemig'], ['UGP', 'UGPA3', 'Ultrapar'],
    ['SUZ', 'SUZB3', 'Suzano'], ['BAK', 'BRKM5', 'Braskem'], ['BSBR', 'SANB11', 'Santander Brasil'],
    ['TIMB', 'TIMS3', 'TIM'], ['VIV', 'VIVT3', 'Vivo'], ['CSAN', 'CSAN3', 'Cosan'], ['EWZ', 'IBOV', 'ETF Brasil (EWZ)']
  ];
  async function ensureAdrs(force = false) {
    await Promise.allSettled([
      ensureUsQuotes(ADRS_BR.map((a) => a[0]), force),
      ensureB3Quotes(ADRS_BR.map((a) => a[1]), force),
      ensureCotacoes(force)
    ]);
  }

  function spark(arr, cor = '#ffa028', w = 90, h = 20) {
    const v = arr.filter(Number.isFinite);
    if (v.length < 3) return '';
    const mn = Math.min(...v), mx = Math.max(...v), sp = Math.max(1e-9, mx - mn);
    return `<svg viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px;display:block" aria-hidden="true"><polyline fill="none" stroke="${cor}" stroke-width="1.4" points="${v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 2 - (x - mn) / sp * (h - 4)).toFixed(1)}`).join(' ')}"/></svg>`;
  }

  function renderMostDesktop() {
    const c = ibovCalc();
    if (!c) return `<section class="pane" style="height:100%"><div class="pane-hd"><div class="pane-title">MOST · Destaques do Ibovespa</div></div><div class="pane-body"><div class="empty-msg" style="padding:14px">Carregando a carteira do Ibovespa (B3) e as cotações…</div></div></section>`;
    const ok = c.ok;
    // v1805: mesma régua do placar "▲ · ▼" (±0,005%) e sem corte em 28, para a lista bater com a contagem
    const altas = [...ok].sort((a, b) => b.v - a.v).filter((x) => x.v > 0.005);
    const baixas = [...ok].sort((a, b) => a.v - b.v).filter((x) => x.v < -0.005);
    const pos = [...ok].sort((a, b) => b.pts - a.pts).filter((x) => x.pts > 0).slice(0, 12);
    const neg = [...ok].sort((a, b) => a.pts - b.pts).filter((x) => x.pts < 0).slice(0, 12);
    const ibq = buildQuoteIndex(extractMarketRows()).get('IBOV');
    const ibPx = num(ibq?.px ?? ibq?.preco), ibD1 = num(ibq?.d1 ?? ibq?.var);
    const ibPts = ibPx != null && ibD1 != null ? ibPx - ibPx / (1 + ibD1 / 100) : null;
    const linha = (x) => `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(x.t)}">${E(x.t)}</button></td><td class="nm">${E(setorB3(x.t))}</td><td class="num">${fmtN(x.px, 2)}</td><td class="num ${clsChg(x.v)}">${fmtPct(x.v, 2)}</td><td class="num ${clsChg(x.pts)}">${x.pts > 0 ? '+' : ''}${fmtN(x.pts, 1)}</td></tr>`;
    const tab = (rows) => `<table class="bbg-tbl"><thead><tr><th>Ação</th><th>Setor</th><th class="num">Último</th><th class="num">Var%</th><th class="num">Pontos</th></tr></thead><tbody>${rows.map(linha).join('') || '<tr><td colspan="5" class="empty-msg">Sem cotações agora.</td></tr>'}</tbody></table>`;
    const fonte = c.fontes.length ? c.fontes.join(' + ') : '—';
    const amp = ok.length ? Math.round(c.altas / ok.length * 100) : null;
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 1fr 1fr">
      <div class="dt-desk-col">
        <section class="pane" style="flex:0 0 auto">
          <div class="pane-hd"><div class="pane-title">MOST · Ibovespa agora</div><span class="pane-badge">Carteira B3 ${E(c.data || '')}</span></div>
          <div class="pane-body" style="overflow:visible"><div class="card-grid">
            <div class="kpi-card"><div class="kpi-lbl">Pontos no dia (soma)</div><div class="kpi-val ${clsChg(c.pts)}">${c.pts > 0 ? '+' : ''}${fmtN(c.pts, 0)}</div><div class="kpi-sub">${ok.length} de ${c.itens.length} ações · ${fmtN(c.cobertura, 0)}% do peso${ibPts != null ? ` · índice oficial ${ibPts > 0 ? '+' : ''}${fmtN(ibPts, 0)}` : ''}</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Altas × baixas</div><div class="kpi-val">${c.altas} <span class="up">▲</span> · ${c.baixas} <span class="dn">▼</span></div><div class="kpi-sub">${amp != null ? amp + '% das ações em alta' : '—'} · ${c.estaveis} estáveis</div></div>
            <div class="kpi-card"><div class="kpi-lbl">Fonte das cotações</div><div class="kpi-val" style="font-size:13px">${E(fonte)}</div><div class="kpi-sub">Profit primeiro quando aberto. A soma pode diferir do índice oficial quando uma cotação está atrasada.</div></div>
          </div></div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Quem mais somou pontos</div></div>
          <div class="pane-body">${barrasHtml(pos.map((x) => ({ rot: x.t, v: x.pts, tk: x.t })), { fmt: (v) => (v > 0 ? '+' : '') + fmtN(v, 1) + ' pts' })}</div>
        </section>
        <section class="pane" style="flex:1;min-height:0">
          <div class="pane-hd"><div class="pane-title">Quem mais tirou pontos</div></div>
          <div class="pane-body">${barrasHtml(neg.map((x) => ({ rot: x.t, v: x.pts, tk: x.t })), { fmt: (v) => fmtN(v, 1) + ' pts' })}</div>
        </section>
      </div>
      <div class="dt-desk-col"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">Maiores altas</div><span class="pane-badge">${altas.length}</span></div><div class="pane-body">${tab(altas)}</div></section></div>
      <div class="dt-desk-col"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">Maiores baixas</div><span class="pane-badge">${baixas.length}</span></div><div class="pane-body">${tab(baixas)}</div></section></div>
    </div>`;
  }

  function renderImapDesktop() {
    const c = ibovCalc();
    if (!c) return `<section class="pane" style="height:100%"><div class="pane-hd"><div class="pane-title">IMAP · Mapa de calor do Ibovespa</div></div><div class="pane-body"><div class="empty-msg" style="padding:14px">Carregando a carteira do Ibovespa (B3) e as cotações…</div></div></section>`;
    const grupos = new Map();
    for (const x of c.itens) {
      const s = setorB3(x.t);
      if (!grupos.has(s)) grupos.set(s, []);
      grupos.get(s).push(x);
    }
    const setores = [...grupos.entries()].map(([nome, arr]) => {
      const ok = arr.filter((x) => x.v != null);
      const pw = ok.reduce((s, x) => s + x.part, 0);
      const v = pw > 0 ? ok.reduce((s, x) => s + x.v * x.part, 0) / pw : null;
      return { nome, arr: arr.sort((a, b) => b.part - a.part), peso: arr.reduce((s, x) => s + x.part, 0), v, pts: ok.reduce((s, x) => s + x.pts, 0) };
    }).sort((a, b) => b.peso - a.peso);
    const W = 190, H = 100;
    const blocos = squarify(setores.map((s) => ({ valor: Math.max(s.peso, 0.4), s })), 0, 0, W, H).map((r) => {
      const s = r.item.s;
      const area = (r.w * r.h) / (W * H);
      const ih = Math.max(r.h - 4.5, 1);
      const tiles = squarify(s.arr.map((x) => ({ valor: Math.max(x.part, 0.05), x })), 0, 0, r.w, ih).map((t) => {
        const x = t.item.x;
        const frac = (t.w * t.h) / (W * H);
        const tam = frac > 0.012 ? 'g' : frac > 0.004 ? 'm' : frac > 0.0015 ? 'p' : 'xs';
        return `<button type="button" class="v1630-tile v1636-t-${tam}" data-open-tk="${E(x.t)}" style="left:${(t.x / r.w * 100).toFixed(3)}%;top:${(t.y / ih * 100).toFixed(3)}%;width:${(t.w / r.w * 100).toFixed(3)}%;height:${(t.h / ih * 100).toFixed(3)}%;${heatColor(x.v)}" title="${E(x.t)} · ${x.v != null ? fmtPct(x.v, 2) : '—'} · peso ${fmtN(x.part, 2)}%"><b>${E(x.t)}</b><span class="num">${x.v != null ? fmtPct(x.v, 2) : '—'}</span></button>`;
      }).join('');
      return `<div class="v1630-imap-set${area < 0.04 ? ' v1636-set-p' : ''}" style="left:${(r.x / W * 100).toFixed(3)}%;top:${(r.y / H * 100).toFixed(3)}%;width:${(r.w / W * 100).toFixed(3)}%;height:${(r.h / H * 100).toFixed(3)}%">
      <div class="v1630-imap-hd"><b>${E(s.nome)}</b><span class="num">${fmtN(s.peso, 1)}% · <span class="${clsChg(s.v)}">${s.v != null ? fmtPct(s.v, 2) : '—'}</span></span></div>
      <div class="v1630-imap-tiles">${tiles}</div>
    </div>`;
    }).join('');
    const comPts = c.ok.filter((x) => x.pts != null).sort((a, b) => b.pts - a.pts);
    const linhaPts = (x) => `<tr><td class="tk"><button type="button" class="pbtn" data-open-tk="${E(x.t)}">${E(x.t)}</button></td><td class="flat" style="font-size:10.5px">${E(setorB3(x.t))}</td><td class="num ${clsChg(x.v)}">${fmtPct(x.v, 2)}</td><td class="num ${clsChg(x.pts)}">${x.pts > 0 ? '+' : ''}${fmtN(x.pts, 0)}</td></tr>`;
    const sobem = comPts.filter((x) => x.pts > 0).slice(0, 6), caem = comPts.filter((x) => x.pts < 0).slice(-6).reverse();
    const altas = c.ok.filter((x) => x.v > 0).length, baixas = c.ok.filter((x) => x.v < 0).length;
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 300px">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">IMAP · Mapa de calor do Ibovespa por setor</div><span class="pane-badge">${c.ok.length}/${c.itens.length} ações · ${E(c.fontes.join(' + ') || '—')}</span></div>
        <div class="pane-body v1636-imap-body"><div class="v1630-imap">${blocos}</div>
        <div class="mut v1630-nota">Tamanho pelo peso na carteira teórica da B3 (${E(c.data || '')}); setor pela participação nos índices setoriais da B3 (petróleo e gás separados). Cor pela variação do dia: verde alta, vermelho queda, até ±3%.</div></div>
      </section></div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:0 0 auto">
          <div class="pane-hd"><div class="pane-title">Setores no dia</div><span class="pane-badge">${altas} sobem · ${baixas} caem</span></div>
          <div class="pane-body">${barrasHtml(setores.map((s) => ({ rot: s.nome, v: s.v })), { fmt: (v) => fmtPct(v, 2) })}
          <table class="bbg-tbl" style="margin-top:8px"><thead><tr><th>Setor</th><th class="num">Peso</th><th class="num">Pontos</th></tr></thead><tbody>${setores.map((s) => `<tr><td class="tk">${E(s.nome)}</td><td class="num">${fmtN(s.peso, 1)}%</td><td class="num ${clsChg(s.pts)}">${s.pts > 0 ? '+' : ''}${fmtN(s.pts, 0)}</td></tr>`).join('')}</tbody></table></div>
        </section>
        <section class="pane dt-pane-grow">
          <div class="pane-hd"><div class="pane-title">Quem mais move o índice</div><span class="pane-badge">pontos</span></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ação</th><th>Setor</th><th class="num">Dia</th><th class="num">Pontos</th></tr></thead><tbody>${sobem.map(linhaPts).join('')}${caem.length ? '<tr><td colspan="4" style="height:6px;padding:0"></td></tr>' : ''}${caem.map(linhaPts).join('')}</tbody></table></div>
        </section>
      </div>
    </div>`;
  }

  // Treemap "squarified" (Bruls et al.): preenche o retângulo inteiro, sem sobra.
  function squarify(itens, x0, y0, w0, h0) {
    const tot = itens.reduce((a, b) => a + b.valor, 0);
    if (!tot || w0 <= 0 || h0 <= 0) return [];
    const esc = (w0 * h0) / tot;
    const fila = itens.map((it) => ({ item: it, a: it.valor * esc })).sort((a, b) => b.a - a.a);
    const out = [];
    let x = x0, y = y0, w = w0, h = h0;
    const pior = (linha, lado) => {
      const s = linha.reduce((a, b) => a + b.a, 0);
      let m = 0;
      for (const r of linha) { const q = Math.max((lado * lado * r.a) / (s * s), (s * s) / (lado * lado * r.a)); if (q > m) m = q; }
      return m;
    };
    const fixa = (linha) => {
      const s = linha.reduce((a, b) => a + b.a, 0);
      if (w >= h) {
        const lw = s / h; let yy = y;
        for (const r of linha) { const rh = r.a / lw; out.push({ item: r.item, x, y: yy, w: lw, h: rh }); yy += rh; }
        x += lw; w -= lw;
      } else {
        const lh = s / w; let xx = x;
        for (const r of linha) { const rw = r.a / lh; out.push({ item: r.item, x: xx, y, w: rw, h: lh }); xx += rw; }
        y += lh; h -= lh;
      }
    };
    let linha = [];
    for (const r of fila) {
      const lado = Math.min(w, h);
      if (!linha.length || pior(linha.concat(r), lado) <= pior(linha, lado)) linha.push(r);
      else { fixa(linha); linha = [r]; }
    }
    if (linha.length) fixa(linha);
    return out;
  }

  function renderEcstDesktop() {
    // v1648: YoY por data (mesmo mês do ano anterior), não por índice — séries do FRED têm meses faltando (ex.: 2025-10)
    const yoy = (s) => {
      const mapa = new Map(s.map((p) => [String(p[0]).slice(0, 7), p[1]]));
      const out = [];
      for (const p of s) {
        const m = String(p[0]).match(/^(\d{4})-(\d{2})/);
        if (!m) continue;
        const base = mapa.get(`${Number(m[1]) - 1}-${m[2]}`);
        if (base == null || !(base !== 0)) continue;
        out.push([p[0], (p[1] / base - 1) * 100]);
      }
      return out;
    };
    // v1648: variação mensal só entre meses consecutivos (mês faltando não vira variação de 2 meses)
    const mesAnt = (d) => { const m = String(d).match(/^(\d{4})-(\d{2})/); if (!m) return ''; const y = Number(m[1]), mo = Number(m[2]); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };
    const consec = (a, b) => String(a[0]).slice(0, 7) === mesAnt(b[0]);
    const mom = (s) => s.slice(1).map((p, i) => (consec(s[i], p) ? [p[0], (p[1] / s[i][1] - 1) * 100] : null)).filter(Boolean);
    const dif = (s) => s.slice(1).map((p, i) => (consec(s[i], p) ? [p[0], p[1] - s[i][1]] : null)).filter(Boolean);
    /* v1818: a coluna Ref. diz de quando é o número (mês, trimestre ou dia) e marca VELHO quando passou do prazo da série. */
    const MD1818 = root.DiarioMacroData;
    const refCel1818 = (md, bruto) => (MD1818 ? MD1818.html(MD1818.rotulo(md), { curto: true }) : E(dataCurta(bruto)));
    const linhaE = (nome, s, fmt, fonte, inverter = false, freq = 'mensal') => {
      if (!s.length) return '';
      const u = s[s.length - 1], a = s.length > 1 ? s[s.length - 2] : null;
      const dlt = a ? u[1] - a[1] : null;
      const cls = dlt == null ? 'flat' : (inverter ? clsChg(-dlt) : clsChg(dlt));
      return `<tr><td class="tk">${E(nome)}</td><td class="num amb">${E(fmt(u[1]))}</td><td class="num flat">${a ? E(fmt(a[1])) : '—'}</td><td class="num ${cls}">${dlt != null ? (dlt > 0 ? '▲' : dlt < 0 ? '▼' : '■') : ''}</td><td class="num flat">${refCel1818({ freq, ref: u[0], atualizado: state.cache.fredEua?.gerado_em }, u[0])}</td><td>${spark(s.slice(-24).map((p) => p[1]))}</td><td class="flat" style="font-size:10px">${E(fonte)}</td></tr>`;
    };
    const p1 = (v) => fmtN(v, 1) + '%', p2 = (v) => fmtN(v, 2) + '%';
    const cpi = serieFred('CPIAUCSL'), core = serieFred('CPILFESL'), pce = serieFred('PCEPILFE'), ahe = serieFred('CES0500000003');
    const pay = dif(serieFred('PAYEMS'));
    // v1652: Fed = faixa do FOMC (DFEDTARL–DFEDTARU) com o ponto médio nas contas — o mesmo DiarioDados.macro.fed()
    const fedU = new Map(serieFred('DFEDTARU')), fedTxt = new Map();
    const fedMeio = serieFred('DFEDTARL').filter((p) => fedU.has(p[0])).map((p) => {
      const m = (p[1] + fedU.get(p[0])) / 2;
      fedTxt.set(m, fmtN(p[1], 2) + '–' + fmtN(fedU.get(p[0]), 2) + '%');
      return [p[0], m];
    });
    const fedUnico = fedPoliticaAtual();
    if (dadosUnicos() && fedUnico && fedMeio.length) { const u = fedMeio[fedMeio.length - 1]; if (u[1] !== fedUnico.v) fedMeio.push([fedUnico.d || u[0], fedUnico.v]); if (fedUnico.texto) fedTxt.set(fedUnico.v, fedUnico.texto); }
    // v1652: Treasuries = DiarioDados.macro.us10y/us2y (cotação do dia; sem ela, FRED). A série do FRED fica no gráfico.
    const comAtual = (ser, nome) => {
      const t = dadosUnicos() ? macroUnico(nome) : null;
      if (!t || num(t.v) == null) return { s: ser, fonte: 'Tesouro EUA · FRED' };
      const dt = String(t.data || '');
      const d = /^\d{4}-\d{2}-\d{2}$/.test(dt) ? dt : (/^\d{4}-\d{2}-\d{2}T/.test(dt) ? (brtDateKey(Date.parse(dt)) || dt.slice(0, 10)) : brtDateKey(Date.now()));
      const u = ser[ser.length - 1];
      const out = !u || d > u[0] ? ser.concat([[d, num(t.v)]]) : ser.slice(0, -1).concat([[u[0], num(t.v)]]);
      return { s: out, fonte: /FRED/.test(String(t.fonte || '')) ? 'Tesouro EUA · FRED' : 'TradingView (dia) · FRED' };
    };
    const t2 = comAtual(serieFred('DGS2'), 'us2y'), t10 = comAtual(serieFred('DGS10'), 'us10y');
    const eua = [
      linhaE('Inflação CPI (12 meses)', yoy(cpi), p1, 'BLS · FRED', true),
      linhaE('Núcleo do CPI (12 meses)', yoy(core), p1, 'BLS · FRED', true),
      linhaE('Núcleo do PCE (12 meses)', yoy(pce), p1, 'BEA · FRED', true),
      linhaE('Salário por hora (12 meses)', yoy(ahe), p1, 'BLS · FRED'),
      linhaE('Desemprego', serieFred('UNRATE'), p1, 'BLS · FRED', true),
      linhaE('Vagas criadas no mês (mil)', pay, (v) => (v > 0 ? '+' : '') + fmtN(v, 0), 'BLS · FRED'),
      linhaE('Pedidos de seguro-desemprego', serieFred('ICSA'), (v) => fmtN(v / 1000, 0) + ' mil', 'DOL · FRED', true, 'semanal'),
      linhaE('PIB (tri. anualizado)', serieFred('A191RL1Q225SBEA'), p1, 'BEA · FRED', false, 'trimestral'),
      linhaE('Vendas no varejo (mês)', mom(serieFred('RSAFS')), p1, 'Census · FRED'),
      linhaE('Produção industrial (mês)', mom(serieFred('INDPRO')), p1, 'Fed · FRED'),
      linhaE('Confiança do consumidor (Michigan)', serieFred('UMCSENT'), (v) => fmtN(v, 1), 'U. Michigan · FRED'),
      linhaE('Fed Funds (faixa da meta)', fedMeio, (v) => fedTxt.get(v) || p2(v), 'Fed · FRED (contas pelo meio da faixa)', false, 'diaria'), // v1652
      linhaE('Fed Funds (taxa efetiva)', serieFred('EFFR'), p2, 'NY Fed · FRED', false, 'diaria'), // v1652: efetiva rotulada, não é "o Fed"
      linhaE('Treasury 2 anos', t2.s, p2, t2.fonte, false, 'diaria'), // v1652
      linhaE('Treasury 10 anos', t10.s, p2, t10.fonte, false, 'diaria') // v1652
    ].join('');
    const br = state.cache.macroFiscal?.brasil || {};
    const ptData = (d) => { const m = String(d || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(d || ''); };
    const linhaB = (nome, o, fmt, fonte, inverter = false, md = {}) => {
      const v = num(o?.valor ?? o), a = num(o?.anterior);
      if (v == null) return '';
      const dlt = a != null ? v - a : null;
      const cls = dlt == null ? 'flat' : (inverter ? clsChg(-dlt) : clsChg(dlt));
      const ref = 'ref' in md ? md.ref : (o && typeof o === 'object' ? o.data : null);
      return `<tr><td class="tk">${E(nome)}</td><td class="num amb">${E(fmt(v))}</td><td class="num flat">${a != null ? E(fmt(a)) : '—'}</td><td class="num ${cls}">${dlt != null ? (dlt > 0 ? '▲' : dlt < 0 ? '▼' : '■') : ''}</td><td class="num flat">${refCel1818({ ...md, ref, atualizado: state.cache.macroFiscal?.gerado_em }, ptData(o?.data))}</td><td></td><td class="flat" style="font-size:10px">${E(fonte)}</td></tr>`;
    };
    // v1648: descarta o mês corrente (ainda incompleto) e posteriores, no fuso de São Paulo
    const mesHojeBr = brtDateKey(Date.now()).slice(0, 7);
    const cdi = (Array.isArray(br.cdi_mensal) ? br.cdi_mensal : []).filter((p) => Array.isArray(p) && String(p[0]).slice(0, 7) < mesHojeBr);
    // v1648: Selic meta com data futura (próxima reunião) → mostra "vigente" e esconde "Anterior" igual ao atual
    const hojeIsoBr = brtDateKey(Date.now());
    const selicO = (() => {
      const o = br.selic_meta;
      if (!o || typeof o !== 'object') return o;
      const dIso = ptData(o.data);
      const futura = /^\d{4}-\d{2}-\d{2}$/.test(dIso) && dIso > hojeIsoBr;
      if (!futura) return o;
      const igual = num(o.anterior) != null && num(o.anterior) === num(o.valor);
      return { ...o, data: 'vigente', anterior: igual ? null : o.anterior };
    })();
    const cdi12 = cdi.length >= 12 ? (cdi.slice(-12).reduce((s, p) => s * (1 + num(p[1]) / 100), 1) - 1) * 100 : null;
    // v1652: Selic, CDI (taxa atual) e IPCA 12 m do DiarioDados — os mesmos do WB, COPOM e do app.
    // "CDI acumulado 12 meses" é outra medida (soma dos meses fechados) e continua com esse rótulo.
    const selicU = macroUnico('selic'), cdiU = macroUnico('cdi'), ipcaU = macroUnico('ipca12');
    const selicLinha = selicU && selicO && typeof selicO === 'object' ? { ...selicO, valor: selicU.v } : (selicU ? { valor: selicU.v, data: selicU.data } : selicO);
    const ipcaLinha = ipcaU && br.ipca_12m && typeof br.ipca_12m === 'object' ? { ...br.ipca_12m, valor: ipcaU.v } : (ipcaU ? { valor: ipcaU.v, data: ipcaU.data } : br.ipca_12m);
    const isoParaPt = (d) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : d; };
    const brasil = [
      linhaB('Selic meta', selicLinha, p2, 'BCB', true, { id: 'selic', ref: selicU?.data ?? (/^\d{2}\/\d{2}\/\d{4}$/.test(String(selicLinha?.data || '')) ? selicLinha.data : br.selic_meta?.mudou_em ?? null) }),
      cdiU ? linhaB('CDI (taxa atual, a.a.)', { valor: cdiU.v, data: isoParaPt(cdiU.data) }, p2, 'BCB', false, { id: 'cdi' }) : '', // v1652
      cdi12 != null ? `<tr><td class="tk">CDI acumulado 12 meses</td><td class="num amb">${p2(cdi12)}</td><td class="num flat">—</td><td></td><td class="num flat">${refCel1818({ id: 'cdi_mensal', ref: cdi[cdi.length - 1][0], atualizado: state.cache.macroFiscal?.gerado_em }, cdi[cdi.length - 1][0])}</td><td>${spark(cdi.slice(-24).map((p) => num(p[1])))}</td><td class="flat" style="font-size:10px">BCB</td></tr>` : '',
      linhaB('IPCA (12 meses)', ipcaLinha, p2, 'IBGE · BCB', true, { id: 'ipca12' }), // v1652
      linhaB('IPCA (mês)', br.ipca_mes, p2, 'IBGE · BCB', true, { id: 'ipca_mes' }),
      linhaB('IGP-M (12 meses)', br.igpm_12m, p2, 'FGV · BCB', true, { id: 'igpm12' }),
      linhaB('Focus 12 meses: IPCA à frente', br.focus_ipca_12m, p2, 'BCB Focus', true, { id: 'focus12m' }), // v1652: horizonte de 12 meses (o COPOM mostra o Focus por ano)
      linhaB('Juro real ex-ante', br.juro_real_exante, p2, 'cálculo: Selic × Focus', false, { id: 'juro_real_exante', ref: br.juro_real_exante?.data_expectativa ?? null }),
      linhaB('Desemprego (PNAD)', br.desemprego_pnad, p1, 'IBGE', true, { id: 'desemprego' }),
      linhaB('IBC-Br (mês × mesmo mês do ano anterior)', br.ibc_br_12m, p2, 'BCB', false, { id: 'ibc_br' }), // v1648: bcbYoY(24363) é variação de 1 mês contra o mesmo mês do ano anterior
      linhaB('Dívida bruta / PIB', br.divida_bruta_pib, p1, 'BCB', true, { id: 'divida_bruta' }),
      linhaB('Dívida líquida / PIB', br.divida_liquida_pib, p1, 'BCB', true, { id: 'divida_liquida' }),
      linhaB('Reservas internacionais', br.reservas_usd_bi, (v) => 'US$ ' + fmtN(v, 1) + ' bi', 'BCB', false, { id: 'reservas' }),
      linhaB('Dólar PTAX', br.dolar_ptax, (v) => 'R$ ' + fmtN(v, 4), 'BCB', false, { id: 'ptax' })
    ].join('');
    const cab = '<thead><tr><th>Indicador</th><th class="num">Último</th><th class="num">Anterior</th><th class="num"></th><th class="num">Ref.</th><th>24 leituras</th><th>Fonte</th></tr></thead>';
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 1fr">
      <div class="dt-desk-col"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">ECST · Estados Unidos</div><span class="pane-badge">FRED ${E(dataCurta(dataBrIso(state.cache.fredEua?.gerado_em)))}</span></div>
        <div class="pane-body"><table class="bbg-tbl">${cab}<tbody>${eua || '<tr><td colspan="7" class="empty-msg">Carregando FRED…</td></tr>'}</tbody></table>
        <div class="mut v1630-nota">Seta compara com a leitura anterior; nas linhas de inflação, desemprego e dívida, subir aparece em vermelho.</div>
        ${(() => {
          const a = yoy(cpi).slice(-36), b = yoy(core).slice(-36), c2 = yoy(pce).slice(-36);
          if (a.length < 6) return '';
          const pos = (arr) => arr.map((p, i) => [i / Math.max(1, arr.length - 1), p[1]]);
          return `<div class="dt-pc-only" style="padding:8px 0"><div class="hs-stats-title" style="margin-bottom:6px">Inflação nos EUA em 12 meses · últimas ${a.length} leituras</div>${svgLinhas([{ rot: 'CPI', cor: '#ffa028', pts: pos(a) }, { rot: 'Núcleo', cor: '#00d4ff', pts: pos(b) }, { rot: 'PCE núcleo', cor: '#c084fc', pts: pos(c2) }], { altura: 230, rotY: (v) => fmtN(v, 1) + '%', base: 2, rotX: [[0, dataCurta(a[0][0])], [1, dataCurta(a[a.length - 1][0])]] })}<div class="mut v1630-nota">Linha tracejada: meta de 2% do Fed (medida pelo PCE).</div></div>`;
        })()}</div></section></div>
      <div class="dt-desk-col"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">ECST · Brasil</div><div class="pane-tools"><button type="button" class="pbtn" data-fn="COPOM">Curva DI</button><button type="button" class="pbtn" data-fn="ECO">Agenda</button></div></div>
        <div class="pane-body"><table class="bbg-tbl">${cab}<tbody>${brasil || '<tr><td colspan="7" class="empty-msg">Carregando BCB / IBGE…</td></tr>'}</tbody></table>
        ${(() => {
          const ser = cdi.slice(-36).map((p) => [p[0], num(p[1])]).filter((p) => p[1] != null);
          if (ser.length < 6) return '';
          const anual = ser.map((p) => [p[0], (Math.pow(1 + p[1] / 100, 12) - 1) * 100]);
          return `<div class="dt-pc-only" style="padding:8px 0"><div class="hs-stats-title" style="margin-bottom:6px">CDI do mês anualizado · últimos ${ser.length} meses</div>${svgLinhas([{ rot: 'CDI', cor: '#00e676', pts: anual.map((p, i) => [i / Math.max(1, anual.length - 1), p[1]]) }], { altura: 230, rotY: (v) => fmtN(v, 1) + '%', rotX: [[0, dataCurta(anual[0][0])], [1, dataCurta(anual[anual.length - 1][0])]] })}<div class="mut v1630-nota">CDI de cada mês (BCB) levado a 12 meses; meses com menos dias úteis aparecem mais baixos.</div></div>`;
        })()}</div></section></div>
    </div>`;
  }

  function renderAdrDesktop() {
    const bySym = buildQuoteIndex(extractMarketRows());
    const brl = bySym.get('USDBRL') || bySym.get('FX_IDC:USDBRL');
    const brlD1 = num(brl?.d1 ?? brl?.var);
    const ibovQ = bySym.get('IBOV');
    const linhas = ADRS_BR.map(([adr, b3, nome]) => {
      const a = usQuote(adr); // v1652: preço único (EUA)
      const b = b3 === 'IBOV' ? (ibovQ ? { px: num(ibovQ.px ?? ibovQ.preco), d1: num(ibovQ.d1 ?? ibovQ.var), fonte: 'TradingView' } : null) : b3Quote(b3);
      const dif = a?.d1 != null && b?.d1 != null ? a.d1 - b.d1 : null;
      return { adr, b3, nome, a, b, dif };
    });
    const semNy = linhas.filter((x) => !x.a).map((x) => x.nome);
    const rows = linhas.filter((x) => x.a).map((x) => `<tr>
      <td class="tk">${E(x.nome)}</td>
      <td class="tk amb">${E(x.adr)}</td><td class="num">${x.a ? 'US$ ' + fmtN(x.a.px, 2) : '—'}</td><td class="num ${clsChg(x.a?.d1)}">${x.a?.d1 != null ? fmtPct(x.a.d1, 2) : '—'}</td>
      <td class="tk"><button type="button" class="link-tk" data-open-tk="${E(x.b3)}">${E(x.b3)}</button></td><td class="num">${x.b ? fmtN(x.b.px, 2) : '—'}</td><td class="num ${clsChg(x.b?.d1)}">${x.b?.d1 != null ? fmtPct(x.b.d1, 2) : '—'}</td>
      <td class="num ${clsChg(x.dif)}">${x.dif != null ? (x.dif > 0 ? '+' : '') + fmtN(x.dif, 2) + ' p.p.' : '—'}</td>
    </tr>`).join('');
    const com = linhas.filter((x) => x.dif != null);
    const media = com.length ? com.reduce((s, x) => s + x.dif, 0) / com.length : null;
    return `<div class="dt-desk-grid" style="grid-template-columns:62% 1fr">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">ADR · Brasileiras em Nova York × B3</div><span class="pane-badge">${com.length}/${linhas.length} pares</span></div>
        <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Empresa</th><th>ADR</th><th class="num">NY</th><th class="num">Var% NY</th><th>B3</th><th class="num">B3 (R$)</th><th class="num">Var% B3</th><th class="num">NY − B3</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="mut v1630-nota">Variação de cada mercado sobre o próprio fechamento anterior. A diferença inclui o dólar do dia (${brlD1 != null ? 'USD/BRL ' + fmtPct(brlD1, 2) : 'sem leitura do dólar'}) e o horário: depois das 17h da B3 o ADR continua negociando em NY. Não é paridade por lote.${semNy.length ? ` Sem cotação em NY agora: ${E(semNy.join(', '))}.` : ''}</div></div>
      </section></div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:0 0 auto"><div class="pane-hd"><div class="pane-title">Resumo</div></div><div class="pane-body" style="overflow:visible"><div class="card-grid">
          <div class="kpi-card"><div class="kpi-lbl">Média NY − B3</div><div class="kpi-val ${clsChg(media)}">${media != null ? (media > 0 ? '+' : '') + fmtN(media, 2) + ' p.p.' : '—'}</div><div class="kpi-sub">${com.length} pares com as duas cotações</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Dólar no dia</div><div class="kpi-val ${clsChg(brlD1)}">${brlD1 != null ? fmtPct(brlD1, 2) : '—'}</div><div class="kpi-sub">USD/BRL</div></div>
        </div></div></section>
        <section class="pane" style="flex:1;min-height:0"><div class="pane-hd"><div class="pane-title">Diferença NY − B3 por papel</div></div>
          <div class="pane-body">${barrasHtml([...com].sort((a, b) => b.dif - a.dif).map((x) => ({ rot: x.adr + ' / ' + x.b3, v: x.dif, tk: x.b3 })), { fmt: (v) => (v > 0 ? '+' : '') + fmtN(v, 2) + ' p.p.' })}</div>
        </section>
      </div>
    </div>`;
  }

  // TOP: coluna lateral com o que mais aparece no feed.
  function renderNewsSide() {
    const itens = getUnifiedNewsList();
    if (!itens.length) return '<div class="empty-msg" style="padding:10px">Carregando…</div>';
    const cont = (arr) => { const m = new Map(); for (const k of arr) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const tks = cont(itens.flatMap((n) => n.ativos || [])).slice(0, 12);
    const fts = cont(itens.map((n) => n.f)).slice(0, 10);
    const cvm = itens.filter((n) => n.tipo === 'cvm' || n.tipo === 'provento').sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 8);
    const hora = (ts) => ts ? new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '';
    return `<div class="hs-stats-title" style="margin:2px 0 6px">Ativos mais citados (${itens.length} notícias)</div>
      ${barrasHtml(tks.map(([tk, n]) => ({ rot: tk, v: n, tk, cls: 'amb', barra: 'neu' })), { fmt: (v) => fmtN(v, 0) })}
      <div class="hs-stats-title" style="margin:12px 0 6px">Fontes que mais publicaram</div>
      ${barrasHtml(fts.map(([f, n]) => ({ rot: f, v: n, cls: 'flat', barra: 'neu' })), { fmt: (v) => fmtN(v, 0) })}
      <div class="hs-stats-title" style="margin:12px 0 6px">CVM e proventos mais recentes</div>
      ${cvm.length ? cvm.map((n) => `<div class="v1630-mini"><span class="flat">${E(hora(n.ts))} · ${E(n.f || '')}</span>${(n.ativos || []).slice(0, 2).map((t) => `<button type="button" class="pbtn" data-open-tk="${E(t)}">${E(t)}</button>`).join('')}<div>${E(n.t || '')}</div></div>`).join('') : '<div class="empty-msg">Sem comunicados no feed agora.</div>'}`;
  }

  // MAPA: ranking do indicador escolhido, na região escolhida.
  function renderMapaRanking() {
    const MG = root.DiarioMacroGlobal, mgd = macroGlobalComFed(state.cache.macroGlobal); // v1652: EUA = Fed único
    if (!mgd || state.mapModo === 'ciclo') return '';
    // Juros básicos não estão nos modos do DiarioMacroGlobal: lê direto do país.
    const valorDe = (iso) => (MG?.MODOS?.[state.mapModo] && MG.cor ? MG.cor(mgd, iso, state.mapModo)?.v : num(mgd?.paises?.[iso]?.[state.mapModo]?.v)) ?? null;
    const lista = Object.values(MAP_COUNTRIES).filter((c) => state.mapReg === 'mundo' || c.reg === state.mapReg)
      .map((c) => ({ rot: c.n, v: valorDe(c.iso) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v);
    if (lista.length < 3) return '';
    const nome = { juros: 'Juros básicos', jreal: 'Juro real', infl: 'Inflação', des: 'Desemprego', pib: 'PIB' }[state.mapModo] || 'Indicador';
    return `<div class="dt-pc-only" style="padding:8px 10px;border-top:1px solid var(--line-hi)"><div class="hs-stats-title" style="margin-bottom:6px">Ranking · ${E(nome)} (${lista.length} países)</div>
      <div class="v1630-2col">${barrasHtml(lista.slice(0, Math.ceil(lista.length / 2)), { fmt: (v) => fmtN(v, 2) + '%' })}${barrasHtml(lista.slice(Math.ceil(lista.length / 2)), { fmt: (v) => fmtN(v, 2) + '%', max: Math.max(...lista.map((x) => Math.abs(x.v))) })}</div></div>`;
  }

  // CEN: o mercado de hoje parece com qual cenário? Compara o sentido do dia do motor e das reações típicas.
  // Mínimo (em %) para o dia contar como "forte" no motor do cenário. US10Y: % da taxa (4,20 → 4,26 = +1,4%).
  const CEN_MIN = { USDBRL: 0.5, US10Y: 1.5, BRENT: 1.5, SPX: 1, VIX: 5, OURO: 1 };
  const CEN_DO_APP = { us10y_sobe: 'us10y_alta', us10y_cai: 'us10y_queda', dolar_sobe: 'dolar_alta', dolar_cai: 'dolar_queda', brent_sobe: 'petroleo_alta', brent_cai: 'petroleo_queda', spx_cai: 'spx_queda', vix_sobe: 'vix_alta', ouro_sobe: 'ouro_alta', selic_corte: 'selic_corte' };
  const CEN_DRIVER = { us10y_alta: ['US10Y', 1], us10y_queda: ['US10Y', -1], dolar_alta: ['USDBRL', 1], dolar_queda: ['USDBRL', -1], petroleo_alta: ['BRENT', 1], petroleo_queda: ['BRENT', -1], spx_queda: ['SPX', -1], vix_alta: ['VIX', 1], ouro_alta: ['OURO', 1], selic_corte: ['IBOV', 0] };
  function quoteDia(tk) {
    const bySym = buildQuoteIndex(extractMarketRows());
    const alias = { OURO: ['OURO', 'GOLD', 'TVC:GOLD'], BRENT: ['BRENT', 'ICEEUR:BRN1!'], USDBRL: ['USDBRL', 'FX_IDC:USDBRL', 'USD/BRL'], US10Y: ['US10Y', 'TVC:US10Y', 'US10A'] }[tk] || [tk];
    for (const k of alias) { const q = bySym.get(k); const d1 = num(q?.d1 ?? q?.var); if (d1 != null) return d1; }
    const b = b3Quote(tk);
    return b?.d1 ?? null;
  }
  function cenRadar(cenarios) {
    return cenarios.map((c) => {
      const [drv, sent] = CEN_DRIVER[c.id] || [null, 0];
      const dDrv = drv ? quoteDia(drv) : null;
      let ok = 0, tot = 0;
      for (const [, , cls, tk] of c.impacto) {
        if (tk === 'COPOM' || cls === 'amb') continue;
        const d = quoteDia(tk);
        if (d == null) continue;
        tot++;
        if ((cls === 'up' && d > 0) || (cls === 'dn' && d < 0)) ok++;
      }
      /* v1805: o motor só "bate" quando anda no sentido do cenário E acima do mínimo de um dia forte
         (antes VIX +0,26% punha "VIX dispara" em 1º, e Dólar sobe/cai mostravam o mesmo gatilho). */
      const lim = CEN_MIN[drv] ?? 0;
      const sentido = sent === 0 || dDrv == null || dDrv === 0 ? null : Math.sign(dDrv) === sent;
      const motorOk = sentido == null ? null : sentido && Math.abs(dDrv) >= lim ? true : false;
      return { id: c.id, nome: c.nome, drv, dDrv, sentido, lim, motorOk, ok, tot };
    });
  }

  // PESQ: desempenho de preço dos ativos comparados (base 100 no início de 1 ano).
  const PESQ_CORES = ['#ffa028', '#00d4ff', '#00e676', '#ff6b6b', '#c084fc', '#f472b6'];
  function pesqDesempenho(tks) {
    const ser = tks.map((tk, i) => ({ tk, rows: state.cache.pesqVelas?.[tk] || [], cor: PESQ_CORES[i % PESQ_CORES.length] })).filter((s) => s.rows.length > 20);
    if (!ser.length) return '<div class="empty-msg" style="padding:10px">Carregando 1 ano de preços diários…</div>';
    const t0 = Math.max(...ser.map((s) => s.rows[0].t)), t1 = Math.min(...ser.map((s) => s.rows[s.rows.length - 1].t));
    const linhas = ser.map((s) => {
      const r = s.rows.filter((x) => x.t >= t0 && x.t <= t1);
      const b = r[0]?.c;
      return { rot: s.tk, cor: s.cor, pts: b > 0 ? r.map((x) => [(x.t - t0) / Math.max(1, t1 - t0), x.c / b * 100]) : [] };
    });
    const ret = (rows, dias) => { const u = rows[rows.length - 1]; const alvo = u.t - dias * 86400; const p = [...rows].reverse().find((x) => x.t <= alvo); return p ? (u.c / p.c - 1) * 100 : null; };
    const dd = (rows) => { let pico = 0, pior = 0; for (const x of rows) { pico = Math.max(pico, x.c); pior = Math.min(pior, (x.c / pico - 1) * 100); } return pior; };
    const tabela = ser.map((s) => `<tr><td class="tk" style="color:${s.cor}">${E(s.tk)}</td>${[30, 91, 182, 365].map((d) => { const v = ret(s.rows, d); return `<td class="num ${clsChg(v)}">${v != null ? fmtPct(v, 1) : '—'}</td>`; }).join('')}<td class="num dn">${fmtPct(dd(s.rows), 1)}</td></tr>`).join('');
    const fmtD = (t) => new Date(t * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    return `${svgLinhas(linhas, { altura: 220, rotY: (v) => fmtN(v, 0), base: 100, rotX: [[0, fmtD(t0)], [0.5, fmtD((t0 + t1) / 2)], [1, fmtD(t1)]] })}
      <table class="bbg-tbl" style="margin-top:8px"><thead><tr><th>Ativo</th><th class="num">1 mês</th><th class="num">3 meses</th><th class="num">6 meses</th><th class="num">12 meses</th><th class="num">Maior queda (1 ano)</th></tr></thead><tbody>${tabela}</tbody></table>
      <div class="mut v1630-nota">Preço de fechamento diário sem proventos, base 100 no primeiro pregão em comum.</div>`;
  }

  // WB: curvas de juros (Treasuries pelo FRED e DI pela curva do Worker).
  function wbCurvas(parte) {
    // v1652: linha do Fed = meio da faixa (DFEDTARL–DFEDTARU), o mesmo número do DiarioDados.macro.fed().v (antes: teto)
    const ffU = new Map(serieFred('DFEDTARU'));
    const d2 = serieFred('DGS2').slice(-260), d10 = serieFred('DGS10').slice(-260), ff = serieFred('DFEDTARL').filter((p) => ffU.has(p[0])).map((p) => [p[0], (p[1] + ffU.get(p[0])) / 2]).slice(-370);
    let eua = '';
    if (d10.length > 20) {
      const t = (s) => Date.parse(s + 'T00:00:00Z');
      const a = t(d10[0][0]), b = t(d10[d10.length - 1][0]);
      const pos = (s) => (t(s[0]) - a) / Math.max(1, b - a);
      const ffr = ff.filter((p) => t(p[0]) >= a);
      eua = svgLinhas([
        { rot: '10A', cor: '#ffa028', pts: d10.map((p) => [pos(p), p[1]]) },
        { rot: '2A', cor: '#00d4ff', pts: d2.filter((p) => t(p[0]) >= a).map((p) => [pos(p), p[1]]) },
        { rot: 'Fed (meio)', cor: '#94a3b8', w: 1.2, pts: ffr.map((p) => [pos(p), p[1]]) }
      ], { altura: 200, rotY: (v) => fmtN(v, 2) + '%', rotX: [[0, dataCurta(d10[0][0])], [1, dataCurta(d10[d10.length - 1][0])]] });
    }
    const curva = Array.isArray(state.cache.juros?.curva) ? state.cache.juros.curva : [];
    const pts = curva.map((c) => ({ rot: c.rotulo || c.cod || c.venc || '', v: num(c.taxa ?? c.v ?? c.valor) })).filter((x) => x.v != null);
    let di = '';
    if (pts.length >= 3) {
      di = svgLinhas([{ rot: 'DI', cor: '#00e676', pts: pts.map((p, i) => [i / (pts.length - 1), p.v]) }], { altura: 170, rotY: (v) => fmtN(v, 2) + '%', rotX: [[0, pts[0].rot], [0.5, pts[Math.floor(pts.length / 2)].rot], [1, pts[pts.length - 1].rot]] });
    }
    if (parte === 'eua') return eua ? `<div class="dt-pc-only" style="padding:0 10px 10px"><div class="hs-stats-title" style="margin:10px 0 6px">Treasuries 2 e 10 anos × Fed, meio da faixa (1 ano)</div>${eua}<div class="mut v1630-nota">FRED, fechamento do dia útil anterior.</div></div>` : '';
    return di ? `<div class="dt-pc-only" style="padding:0 10px 10px"><div class="hs-stats-title" style="margin:10px 0 6px">Curva DI futuro (Brasil) · ${pts.length} vencimentos</div>${di}<div class="mut v1630-nota">Taxas da curva DI do Worker, do vencimento mais curto ao mais longo.</div></div>` : '';
  }

  // FLUXO: números da série inteira do estrangeiro.
  function fluxoExtras(fl) {
    const s = (Array.isArray(fl.linhas) ? fl.linhas : []).map((l) => ({ d: l.data || l.d || '', v: num(l.est) })).filter((x) => x.v != null);
    if (s.length < 5) return '';
    const ult = s.slice(0, 20).reverse(); // v1648: linhas vêm do mais novo p/ o mais velho; gráfico antigo→novo
    const media = ult.reduce((a, x) => a + x.v, 0) / ult.length;
    const ent = s.filter((x) => x.v > 0).length;
    const maior = s.reduce((a, x) => (x.v > a.v ? x : a), s[0]), menor = s.reduce((a, x) => (x.v < a.v ? x : a), s[0]);
    const W = 600, H = 150, mx = Math.max(1, ...ult.map((x) => Math.abs(x.v))), bw = W / ult.length;
    const barras = ult.map((x, i) => { const h = Math.abs(x.v) / mx * (H / 2 - 8); return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(x.v >= 0 ? H / 2 - h : H / 2).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${x.v >= 0 ? '#00c86e' : '#ff453a'}"><title>${E(x.d)} ${fmtN(x.v, 1)} mi</title></rect>`; }).join('');
    return `<div class="dt-pc-only" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">
      <div class="card-grid" style="padding:0;margin-bottom:8px">
        <div class="kpi-card"><div class="kpi-lbl">Média de ${ult.length} pregões</div><div class="kpi-val ${clsChg(media)}">${media > 0 ? '+' : ''}${fmtN(media, 0)} mi</div><div class="kpi-sub">por pregão</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Dias de entrada</div><div class="kpi-val">${ent}/${s.length}</div><div class="kpi-sub">na série carregada</div></div>
        <div class="kpi-card"><div class="kpi-lbl">Maior entrada · saída</div><div class="kpi-val" style="font-size:13px"><span class="up">+${fmtN(maior.v, 0)}</span> · <span class="dn">${fmtN(menor.v, 0)}</span></div><div class="kpi-sub">${E(dataCurta(maior.d))} · ${E(dataCurta(menor.d))}</div></div>
      </div>
      <div class="kpi-lbl" style="margin-bottom:6px">Saldo diário do estrangeiro · últimos ${ult.length} pregões (R$ mi)</div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block;background:#070a0f;border:1px solid var(--line);border-radius:3px"><line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#64748b" stroke-dasharray="4 3"/>${barras}</svg>
    </div>`;
  }

  // CRIPTO: mapa de calor dos pares.
  function criptoTiles(stats) {
    const ok = stats.filter((s) => s.d1 != null);
    if (!ok.length) return '';
    return `<div class="dt-pc-only" style="padding:8px;border-top:1px solid var(--line-hi)"><div class="hs-stats-title" style="margin-bottom:6px">Mapa de calor · variação em 24 horas</div>
      <div class="v1630-imap-tiles">${stats.map((s) => `<button type="button" class="v1630-tile" data-open-tk="${E(s.tk)}" style="flex:1 1 88px;min-height:52px;${heatColor(s.d1 != null ? s.d1 / 2 : null)}"><b>${E(s.tk)}</b><span class="num">${s.d1 != null ? fmtPct(s.d1, 2) : '—'}</span></button>`).join('')}</div>
      <div class="mut v1630-nota">Cor até ±6% em 24 horas.</div></div>`;
  }
  function criptoGrafico(ativo) {
    const rows = state.cache.cripto6m?.[ativo] || [];
    if (rows.length < 20) return '';
    const b = rows[0].t, e = rows[rows.length - 1].t;
    const fmtD = (t) => new Date(t * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `<div class="dt-pc-only" style="padding:8px 0 0"><div class="hs-stats-title" style="margin-bottom:6px">${E(ativo)} · 6 meses (fechamento diário)</div>${svgLinhas([{ rot: ativo, cor: '#ffa028', pts: rows.map((x) => [(x.t - b) / Math.max(1, e - b), x.c]) }], { altura: 170, rotY: (v) => 'US$ ' + fmtN(v, v >= 1000 ? 0 : 2), rotX: [[0, fmtD(b)], [0.5, fmtD((b + e) / 2)], [1, fmtD(e)]] })}</div>`;
  }

  /* ---------- v1630: mais telas do app no Terminal (OMON, EQS, FII, EVTS) ---------- */
  async function ensureOpcoesB3(tk) {
    const c = state.cache.opcB3 || (state.cache.opcB3 = {});
    if (!c.indice) c.indice = await fetchPublicJson('opcoes-b3/indice.json');
    if (tk && c.indice?.ativos?.[tk] && !c[tk]) c[tk] = await fetchPublicJson('opcoes-b3/' + tk + '.json');
    return c;
  }
  const hojeIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

  // v1652: grade de opções única. Com a ponte do Profit (a mesma grade do Research) mais nova que o
  // fechamento da B3, ela vale; sem ela, o arquivo COTAHIST da B3. O preço à vista é o preço único do app.
  function omonDados(tk) {
    const c = state.cache.opcB3 || {};
    const b3 = tk ? c[tk] : null;
    const pt = tk ? state.cache.opcPonte?.[tk] : null;
    const diaPonte = pt?.updated_at ? new Date(pt.updated_at).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) : '';
    let d = b3, fonte = 'b3';
    if (pt && Array.isArray(pt.series) && pt.series.length && (!b3?.data || diaPonte >= String(b3.data))) {
      d = { data: diaPonte, spot: pt.spot, series: pt.series.map((x) => ({ c: x.c, t: x.t, k: num(x.k), v: x.v || '', b: num(x.b), a: num(x.a), u: num(x.u ?? x.f), n: num(x.n) || 0 })).filter((x) => x.k != null && x.v) };
      fonte = 'ponte';
    }
    if (!d) return null;
    const pu = tk ? b3Quote(tk) : null;
    let spot = num(pu?.px) > 0 ? num(pu.px) : null, spotFonte = pu?.fonte || '';
    if (!(spot > 0) && tk) {
      try {
        const pf = state.cache.liveProfit?.[tk];
        if (pf && profitFresco(pf) && num(pf.px) > 0) { spot = num(pf.px); spotFonte = 'Profit'; }
      } catch {}
    }
    if (!(spot > 0) && tk) {
      try {
        const md = root.DiarioMarketData?.get?.(tk);
        if (md && num(md.px) > 0) { spot = num(md.px); spotFonte = md.fonte || 'TradingView'; }
      } catch {}
    }
    if (!(spot > 0)) { spot = num(d.spot); spotFonte = fonte === 'ponte' ? 'Profit' : 'B3 fechamento'; }
    return Object.assign({}, d, { spot, spotFonte, fonte, em: fonte === 'ponte' ? pt.updated_at : null });
  }
  function renderOmonDesktop() {
    const c = state.cache.opcB3 || {};
    const ativos = Object.assign({}, c.indice?.ativos || {}, Object.fromEntries(Object.keys(state.cache.opcPonte || {}).map((k) => [k, true])));
    const tk = ativos[state.tk] ? state.tk : (ativos.PETR4 ? 'PETR4' : Object.keys(ativos)[0]);
    const d = omonDados(tk);
    const topo = `<div class="hs-bar"><span>Ativo:</span>${['PETR4', 'VALE3', 'BOVA11', 'ITUB4', 'BBAS3', 'PRIO3', 'BBDC4', 'B3SA3'].filter((t) => ativos[t]).map((t) => `<button type="button" class="pbtn${t === tk ? ' on' : ''}" data-open-omon="${E(t)}">${E(t)}</button>`).join('')}<span class="mut" style="margin-left:8px">ou digite "VALE3 OMON" · ${Object.keys(ativos).length} ativos com opções</span></div>`;
    if (!d || !Array.isArray(d.series)) return `<section class="pane" style="height:100%"><div class="pane-hd"><div class="pane-title">OMON · Opções da B3</div></div>${topo}<div class="pane-body"><div class="empty-msg" style="padding:14px">${c.indice ? 'Carregando a grade de opções…' : 'Carregando a lista de opções da B3…'}</div></div></section>`;
    const hoje = hojeIso();
    const vivas = d.series.filter((x) => String(x.v) >= hoje);
    const vencs = [...new Set(vivas.map((x) => x.v))].sort();
    const venc = vencs.includes(state.omonVenc) ? state.omonVenc : vencs[0];
    const doV = vivas.filter((x) => x.v === venc);
    const ks = [...new Set(doV.map((x) => x.k))].sort((a, b) => a - b);
    const spot = num(d.spot);
    const atm = spot != null && ks.length ? ks.reduce((a, k) => (Math.abs(k - spot) < Math.abs(a - spot) ? k : a), ks[0]) : null;
    // Até 12 strikes de cada lado do preço à vista.
    const iAtm = ks.indexOf(atm);
    const faixa = iAtm >= 0 ? ks.slice(Math.max(0, iAtm - 12), iAtm + 13) : ks.slice(0, 25);
    const de = (k, t) => doV.find((x) => x.k === k && x.t === t);
    const cel = (o) => o ? `<td class="num">${o.b != null ? fmtN(o.b, 2) : '—'}</td><td class="num">${o.a != null ? fmtN(o.a, 2) : '—'}</td><td class="num amb">${fmtN(o.u, 2)}</td><td class="num flat">${fmtN(o.n, 0)}</td>` : '<td class="num flat">—</td><td class="num flat">—</td><td class="num flat">—</td><td class="num flat">—</td>';
    const linhas = faixa.map((k) => {
      const C = de(k, 'C'), P = de(k, 'P');
      const itm = spot != null ? (k < spot ? 'C' : 'P') : '';
      return `<tr${k === atm ? ' style="background:rgba(255,160,40,.12)"' : ''}><td class="tk ${itm === 'C' ? 'up' : ''}">${E(C?.c || '')}</td>${cel(C)}<td class="num" style="background:#141923;font-weight:800">${fmtN(k, 2)}</td>${cel(P)}<td class="tk ${itm === 'P' ? 'dn' : ''}">${E(P?.c || '')}</td></tr>`;
    }).join('');
    const nC = doV.filter((x) => x.t === 'C').reduce((s, x) => s + (num(x.n) || 0), 0), nP = doV.filter((x) => x.t === 'P').reduce((s, x) => s + (num(x.n) || 0), 0);
    const mais = [...vivas].sort((a, b) => (b.n || 0) - (a.n || 0)).slice(0, 14);
    const porVenc = vencs.slice(0, 8).map((v) => ({ rot: dataCurta(v), v: vivas.filter((x) => x.v === v).reduce((s, x) => s + (num(x.n) || 0), 0) }));
    const gradeLbl = d.fonte === 'ponte' ? 'Grade: Profit ' + E(new Date(d.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })) : 'Grade: B3 fechamento ' + E(dataCurta(d.data));
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 330px">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">OMON · Grade de opções · ${E(tk)}</div><span class="pane-badge">À vista ${spot != null ? 'R$ ' + fmtN(spot, 2) + (d.spotFonte ? ' (' + E(d.spotFonte) + ')' : '') : '—'} · ${gradeLbl}</span></div>
        ${topo}
        <div class="hs-bar"><span>Vencimento:</span>${vencs.slice(0, 8).map((v) => `<button type="button" class="pbtn${v === venc ? ' on' : ''}" data-omon-venc="${E(v)}">${E(dataCurta(v))}</button>`).join('')}</div>
        <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Call</th><th class="num">Compra</th><th class="num">Venda</th><th class="num">Último</th><th class="num">Negócios</th><th class="num">Strike</th><th class="num">Compra</th><th class="num">Venda</th><th class="num">Último</th><th class="num">Negócios</th><th>Put</th></tr></thead><tbody>${linhas || '<tr><td colspan="11" class="empty-msg">Sem séries neste vencimento.</td></tr>'}</tbody></table>
        <div class="mut v1630-nota">${d.fonte === 'ponte' ? 'Grade do Profit enviada pela ponte (a mesma do Research)' : 'Sem grade de opções viva da ponte Profit agora — exibindo fechamento da B3 (COTAHIST) do dia ' + E(dataCurta(d.data))}; o preço à vista acima já usa a melhor fonte ao vivo disponível.</div></div>
      </section></div>
      <div class="dt-desk-col dt-pc-only">
        <section class="pane" style="flex:0 0 auto"><div class="pane-hd"><div class="pane-title">Neste vencimento</div></div><div class="pane-body" style="overflow:visible"><div class="card-grid">
          <div class="kpi-card"><div class="kpi-lbl">Negócios em puts ÷ calls</div><div class="kpi-val">${nC > 0 ? fmtN(nP / nC, 2) : '—'}</div><div class="kpi-sub">${fmtN(nP, 0)} puts · ${fmtN(nC, 0)} calls</div></div>
          <div class="kpi-card"><div class="kpi-lbl">Séries</div><div class="kpi-val">${doV.length}</div><div class="kpi-sub">${ks.length} strikes</div></div>
        </div></div></section>
        <section class="pane" style="flex:1;min-height:0"><div class="pane-hd"><div class="pane-title">Mais negociadas (todos os vencimentos)</div></div>
          <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Série</th><th>Tipo</th><th class="num">Strike</th><th class="num">Venc.</th><th class="num">Negócios</th></tr></thead><tbody>${mais.map((x) => `<tr><td class="tk">${E(x.c)}</td><td class="${x.t === 'C' ? 'up' : 'dn'}">${x.t === 'C' ? 'CALL' : 'PUT'}</td><td class="num">${fmtN(x.k, 2)}</td><td class="num flat">${E(dataCurta(x.v))}</td><td class="num amb">${fmtN(x.n, 0)}</td></tr>`).join('')}</tbody></table>
          <div class="hs-stats-title" style="margin:10px 0 6px">Negócios por vencimento</div>${barrasHtml(porVenc.map((x) => ({ ...x, barra: 'neu', cls: 'amb' })), { fmt: (v) => fmtN(v, 0) })}</div>
        </section>
      </div>
    </div>`;
  }

  // v1648: limites documentados na BIBLIOTECA (q-multiplos): P/L > 200, P/VP > 50, EV/EBITDA > 100 e DY > 35% viram N/D
  // v1652: os números vêm de DiarioDados.LIMITES (os mesmos do app, Research e Screener); sem o módulo, os de sempre
  const FUND_CAPS = (() => { const L = root.DiarioDados?.LIMITES; return L ? { pl: L.pl, pvp: L.pvp, ev_ebitda: L.ev_ebitda, dividend_yield: L.dy } : { pl: 200, pvp: 50, ev_ebitda: 100, dividend_yield: 35 }; })();
  const fundCapRow = (r) => {
    const o = { ...r, _nd: {} };
    for (const [k, lim] of Object.entries(FUND_CAPS)) { const n = num(r?.[k]); if (n !== null && n > lim) { o[k] = null; o._nd[k] = true; } }
    return o;
  };
  /** v1652: múltiplos da ação refeitos pelo preço único (DiarioDados.multiplos com b3Quote): FICHA, EQS, PESQ e WPE
   * mostram os mesmos P/L, P/VP, DY, valor de mercado e EV/EBITDA. _nd marca o que tinha dado e passou do limite. */
  const fundUnico = (r, pxAgora) => {
    const D = dadosUnicos();
    if (!r || !D || typeof D.multiplos !== 'function') return r ? fundCapRow(r) : r;
    const tk = String(r.ticker || '').toUpperCase();
    const q = pxAgora == null && tk ? b3Quote(tk) : null;
    const px = num(pxAgora) > 0 ? num(pxAgora) : (num(q?.px) > 0 ? num(q.px) : null);
    const m = D.multiplos(r, px);
    if (!m) return fundCapRow(r);
    const tinha = { pl: num(r.pl ?? r.p_l ?? r.price_earnings_ttm), pvp: num(r.pvp ?? r.p_vp ?? r.price_book_fq), dividend_yield: num(r.dividend_yield ?? r.dy ?? r.dividends_yield_current), ev_ebitda: num(r.ev_ebitda) };
    const o = { ...r, _nd: {}, pl: m.pl, pvp: m.pvp, dividend_yield: m.dy, ev_ebitda: m.ev_ebitda, preco_unico: m.preco, fontePxUnico: q?.fonte || null };
    /* v1754: os outros múltiplos que andam com o preço, pela mesma conta do Research. */
    if (px > 0 && D.reprecificar) { const rp = D.reprecificar({ ...r, _fund1652: null, preco_base1652: null }, px); for (const k of ['p_receita', 'p_ebitda', 'p_ebit', 'p_ativo', 'p_cap_giro', 'ev_ebit', 'dividendo_pago']) if (num(r[k]) != null) o[k] = rp[k]; }
    if ('dy' in r) o.dy = m.dy;
    if ('p_vp' in r) o.p_vp = m.pvp;
    if (m.cap != null) o.valor_mercado_brl = m.cap;
    for (const k of Object.keys(tinha)) if (tinha[k] != null && o[k] == null) o._nd[k] = true;
    return o;
  };
  // v1648: mesma regra de banco/seguradora do analises-plus (ehBancoPerfilV1425): financialSubtype ou texto do setor
  const ehBancoV1648 = (r) => {
    try { const fs = root.DiarioScreenersInteligencia?.financialSubtype; if (typeof fs === 'function' && fs(r)) return true; } catch {}
    if (r?.isBanco === true) return true;
    const txt = String((r?.setor || r?.sector || '') + ' ' + (r?.segmento || '') + ' ' + (r?.empresa || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /banc|segur|intermediarios financeiros|previdencia e seguros/i.test(txt);
  };
  // v1648: FCF yield acima de ±50% é distorção (ou não se aplica a banco) → não mostrar
  const fcfYieldOk = (v, r) => { const n = num(v); return n !== null && Math.abs(n) <= 50 && !ehBancoV1648(r) ? n : null; };

  // EQS: filtro de ações da B3 com os fundamentos públicos (TradingView, coleta no GitHub).
  const EQS_PRESETS = {
    nota: { nome: 'Nota', regra: 'Nota do app de 60 ou mais', f: (r) => num(r.score_quant_br) >= 60, ord: (a, b) => b.score_quant_br - a.score_quant_br },
    valor: { nome: 'Valor', regra: 'P/L entre 0 e 10 e P/VP abaixo de 1,5', f: (r) => r.pl > 0 && r.pl <= 10 && r.pvp > 0 && r.pvp < 1.5, ord: (a, b) => a.pl - b.pl },
    dividendos: { nome: 'Dividendos', regra: 'Dividend yield acima de 6%', f: (r) => r.dividend_yield > 6, ord: (a, b) => b.dividend_yield - a.dividend_yield },
    qualidade: { nome: 'Qualidade', regra: 'ROE acima de 15% e dívida líquida/EBITDA abaixo de 2', f: (r) => r.roe > 15 && (r.div_liq_ebitda == null || r.div_liq_ebitda < 2), ord: (a, b) => b.roe - a.roe },
    momento: { nome: 'Tendência', regra: 'Acima da média de 200 dias e RSI(14) entre 50 e 70', f: (r) => r.dist_mm200_pct > 0 && r.rsi_14 >= 50 && r.rsi_14 <= 70, ord: (a, b) => b.dist_mm200_pct - a.dist_mm200_pct }
  };
  function renderEqsDesktop() {
    const fb = state.cache.fundBr;
    const base = (Array.isArray(fb?.rows) ? fb.rows : []).filter((r) => num(r.liquidez_diaria_brl) >= 1e6).map((r) => fundUnico(r)); // v1652: preço único + DiarioDados.multiplos (limites N/D)
    const pr = EQS_PRESETS[state.eqsPreset] || EQS_PRESETS.valor;
    const lista = base.filter((r) => { try { return pr.f(r); } catch { return false; } }).sort(pr.ord).slice(0, 40);
    const setores = new Map();
    for (const r of lista) setores.set(r.setor || '—', (setores.get(r.setor || '—') || 0) + 1);
    const rows = lista.map((r) => `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(r.ticker)}">${E(r.ticker)}</button></td><td class="nm">${E(r.empresa || '')}</td><td class="nm">${E(setorPT(r.setor || ''))}</td><td class="num amb">${num(r.score_quant_br) != null ? fmtN(r.score_quant_br, 0) : '—'}</td><td class="num">${fmtN(r.preco_unico ?? r.preco_referencia, 2)}</td><td class="num">${r._nd?.pl ? 'N/D' : fmtN(r.pl, 1)}</td><td class="num">${r._nd?.pvp ? 'N/D' : fmtN(r.pvp, 2)}</td><td class="num up">${r._nd?.dividend_yield ? 'N/D' : (r.dividend_yield != null ? fmtN(r.dividend_yield, 1) + '%' : '—')}</td><td class="num">${r.roe != null ? fmtN(r.roe, 1) + '%' : '—'}</td><td class="num">${r._nd?.ev_ebitda ? 'N/D' : fmtN(r.ev_ebitda, 1)}</td><td class="num">${fmtN(r.div_liq_ebitda, 1)}</td><td class="num ${clsChg(r.dist_mm200_pct)}">${r.dist_mm200_pct != null ? fmtPct(r.dist_mm200_pct, 1) : '—'}</td><td class="num flat">${r.liquidez_diaria_brl ? 'R$ ' + fmtN(r.liquidez_diaria_brl / 1e6, 1) + ' mi' : '—'}</td></tr>`).join('');
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 300px">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">EQS · Filtro de ações da B3</div><span class="pane-badge">${lista.length} de ${base.length} ações líquidas</span></div>
        <div class="hs-bar">${Object.entries(EQS_PRESETS).map(([k, p]) => `<button type="button" class="pbtn${p === pr ? ' on' : ''}" data-eqs-preset="${k}">${E(p.nome)}</button>`).join('')}<span class="mut" style="margin-left:8px">Regra: ${E(pr.regra)} · liquidez diária acima de R$ 1 mi</span></div>
        <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Ticker</th><th>Empresa</th><th>Setor</th><th class="num">Nota</th><th class="num">Preço</th><th class="num">P/L</th><th class="num">P/VP</th><th class="num">DY</th><th class="num">ROE</th><th class="num">EV/EBITDA</th><th class="num">Dív/EBITDA</th><th class="num">vs MM200</th><th class="num">Liquidez</th></tr></thead><tbody>${rows || `<tr><td colspan="12" class="empty-msg">${fb ? 'Nenhuma ação passa nesse filtro hoje.' : 'Carregando os fundamentos…'}</td></tr>`}</tbody></table>
        <div class="mut v1630-nota">Fundamentos do TradingView coletados no GitHub em ${E(dataCurta(dataBrIso(fb?.gerado_em)))}. Filtro não é recomendação: confira a Ficha antes de operar.</div></div>
      </section></div>
      <div class="dt-desk-col dt-pc-only"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">Setores no filtro</div></div>
        <div class="pane-body">${barrasHtml([...setores.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ rot: setorPT(s), v: n, barra: 'neu', cls: 'amb' })), { fmt: (v) => fmtN(v, 0) })}
        <div class="hs-stats-title" style="margin:12px 0 6px">Abrir no Terminal</div><div style="display:flex;gap:6px;flex-wrap:wrap">${lista.slice(0, 3).length >= 2 ? `<button type="button" class="pbtn" data-pesq-preset="${E(lista.slice(0, 3).map((r) => r.ticker).join(','))}">Comparar os 3 primeiros no PESQ</button>` : ''}<button type="button" class="pbtn" data-fn="FII">FIIs</button></div></div>
      </section></div>
    </div>`;
  }

  // v1648: em FII de papel/FOF, vacância e cap rate 0 significam "não se aplica"; DY 0 = sem dado → "—" e fora das médias
  const fiiSemImovel = (r) => /^(papel|fof)$/i.test(String(r?.tipo || '').trim());
  const fiiVal = (r, k) => {
    const n = num(r?.[k]);
    if (n === null) return null;
    if (n === 0 && (k === 'dy' || ((k === 'vacancia' || k === 'cap_rate') && fiiSemImovel(r)))) return null;
    return n;
  };
  // v1648: preço do FII pela regra do app (Profit aberto primeiro; sem ele, TradingView pela rota /v1/cotacoes-ativos).
  // O arquivo do Fundamentus traz o preço do dia da coleta; DY, P/VP e FFO yield são refeitos com o preço atual
  // (rendimentos de 12 meses, VP e FFO por cota continuam os da coleta).
  const fiiAoVivo = (r) => {
    const q = r?.ticker ? b3Quote(String(r.ticker).toUpperCase()) : null;
    const px = num(q?.px), c0 = num(r?.cotacao);
    if (!(px > 0) || !(c0 > 0)) return r;
    const f = c0 / px;
    const dy = num(r.dy), pvp = num(r.p_vp), ffo = num(r.ffo_yield);
    return { ...r, cotacao: px, cotacao_coleta: c0, dy: dy != null ? dy * f : r.dy, p_vp: pvp != null ? pvp / f : r.p_vp, ffo_yield: ffo != null ? ffo * f : r.ffo_yield, fontePx: q.fonte || 'TradingView' };
  };
  function renderFiiDesktop() {
    const d = state.cache.fiisBr;
    const rows0 = (Array.isArray(d?.rows) ? d.rows : []).map(fiiAoVivo);
    const fontesPx = [...new Set(rows0.map((r) => r.fontePx).filter(Boolean))];
    const tipos = ['Todos', ...[...new Set(rows0.map((r) => r.tipo).filter(Boolean))]];
    const tipo = tipos.includes(state.fiiTipo) ? state.fiiTipo : 'Todos';
    const lista = rows0.filter((r) => tipo === 'Todos' || r.tipo === tipo).filter((r) => num(r.liquidez) >= 5e5).sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 40);
    const seg = new Map();
    for (const r of rows0) { const dy = fiiVal(r, 'dy'); if (dy == null) continue; const k = r.segmento || '—'; const x = seg.get(k) || { s: 0, n: 0 }; x.s += dy; x.n++; seg.set(k, x); } // v1648
    const segs = [...seg.entries()].filter(([, x]) => x.n >= 3).map(([k, x]) => ({ rot: k, v: x.s / x.n, n: x.n })).sort((a, b) => b.v - a.v).slice(0, 14);
    const rows = lista.map((r) => `<tr><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(r.ticker)}">${E(r.ticker)}</button></td><td class="nm">${E(r.segmento || '')}</td><td class="flat">${E(r.tipo || '')}</td><td class="num">${fmtN(r.cotacao, 2)}</td><td class="num up">${fiiVal(r, 'dy') != null ? fmtN(r.dy, 1) + '%' : '—'}</td><td class="num">${fmtN(r.p_vp, 2)}</td><td class="num">${r.ffo_yield != null ? fmtN(r.ffo_yield, 1) + '%' : '—'}</td><td class="num">${fiiVal(r, 'vacancia') != null ? fmtN(r.vacancia, 1) + '%' : '—'}</td><td class="num amb">${fmtN(r.score, 0)}</td><td class="flat" style="font-size:10px;white-space:normal">${E((r.alertas || []).slice(0, 1).join(''))}</td></tr>`).join('');
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 320px">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">FII · Fundos imobiliários</div><span class="pane-badge">${rows0.length} fundos · NTN-B ref. ${d?.ntnb_ref != null ? fmtN(d.ntnb_ref, 1) + '%' : '—'}</span></div>
        <div class="hs-bar">${tipos.map((t) => `<button type="button" class="pbtn${t === tipo ? ' on' : ''}" data-fii-tipo="${E(t)}">${E(t)}</button>`).join('')}<span class="mut" style="margin-left:8px">Ordem pela nota do app · liquidez diária acima de R$ 500 mil</span></div>
        <div class="pane-body"><table class="bbg-tbl"><thead><tr><th>Fundo</th><th>Segmento</th><th>Tipo</th><th class="num">Cotação</th><th class="num">DY 12m</th><th class="num">P/VP</th><th class="num">FFO yield</th><th class="num">Vacância</th><th class="num">Nota</th><th>Alerta</th></tr></thead><tbody>${rows || `<tr><td colspan="10" class="empty-msg">${d ? 'Sem fundos neste filtro.' : 'Carregando FIIs…'}</td></tr>`}</tbody></table>
        <div class="mut v1630-nota">Rendimentos, VP e vacância do Fundamentus/CVM em ${E(dataCurta(dataBrIso(d?.gerado_em)))}. ${fontesPx.length ? `Preço atual pelo ${E(fontesPx.join(' e '))} (Profit quando aberto), com DY e P/VP refeitos por esse preço.` : 'Preço da coleta (cotações ao vivo indisponíveis agora).'} DY alto com P/VP muito baixo pode ser armadilha: o alerta da linha diz quando.</div></div>
      </section></div>
      <div class="dt-desk-col dt-pc-only"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">DY médio por segmento</div></div>
        <div class="pane-body">${barrasHtml(segs.map((x) => ({ rot: x.rot + ' (' + x.n + ')', v: x.v })), { fmt: (v) => fmtN(v, 1) + '%' })}<div class="mut v1630-nota">Média simples do DY de 12 meses dos fundos de cada segmento com pelo menos 3 fundos.</div></div>
      </section></div>
    </div>`;
  }

  function renderEvtsDesktop() {
    const cr = state.cache.cvmReleases;
    const itens = cr?.itens && typeof cr.itens === 'object' ? cr.itens : {};
    const todos = [];
    for (const [tk, x] of Object.entries(itens)) for (const r of (x?.releases || [])) todos.push({ tk, ...r });
    todos.sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const recentes = todos.slice(0, 45);
    const porDia = new Map();
    for (const r of todos.slice(0, 400)) porDia.set(r.data, (porDia.get(r.data) || 0) + 1);
    const dias = [...porDia.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([d0, n]) => ({ rot: dataCurta(d0), v: n, barra: 'neu', cls: 'amb' }));
    const tom = (t) => { const s = num(t?.score); return s == null ? '—' : `<span class="${s > 55 ? 'up' : s < 45 ? 'dn' : 'flat'}">${s}</span>`; };
    const linhas = recentes.map((r) => `<tr><td class="num flat">${E(dataCurta(r.data))}</td><td class="tk"><button type="button" class="link-tk" data-open-tk="${E(r.tk)}">${E(r.tk)}</button></td><td style="white-space:normal">${/^https:\/\/www\.rad\.cvm\.gov\.br\//.test(r.link || '') ? `<a href="${E(r.link)}" target="_blank" rel="noopener noreferrer" style="color:var(--txt)">${E(r.titulo || '')}</a>` : E(r.titulo || '')}</td><td class="num flat">${E(dataCurta(r.ref))}</td><td class="num">${tom(r.tom)}</td></tr>`).join('');
    return `<div class="dt-desk-grid" style="grid-template-columns:1fr 300px">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">EVTS · Resultados e comunicados na CVM</div><span class="pane-badge">${E(String(cr?.tickers_cobertos ?? '—'))} empresas · ${todos.length} documentos</span></div>
        <div class="pane-body"><table class="bbg-tbl"><thead><tr><th class="num">Entregue</th><th>Ativo</th><th>Documento</th><th class="num">Referência</th><th class="num">Tom</th></tr></thead><tbody>${linhas || `<tr><td colspan="5" class="empty-msg">${cr ? 'Sem documentos.' : 'Carregando CVM…'}</td></tr>`}</tbody></table>
        <div class="mut v1630-nota">CVM Dados Abertos (IPE), atualizado em ${E(dataCurta(dataBrIso(cr?.atualizado_em)))}. Tom de 0 a 100 contado nas palavras do documento (50 = neutro); ${E(String(cr?.pdfs_analisados ?? '—'))} PDFs lidos.</div></div>
      </section></div>
      <div class="dt-desk-col dt-pc-only"><section class="pane dt-pane-grow"><div class="pane-hd"><div class="pane-title">Entregas por dia</div><div class="pane-tools"><button type="button" class="pbtn" data-fn="ECO">Agenda ECO</button></div></div>
        <div class="pane-body">${barrasHtml(dias, { fmt: (v) => fmtN(v, 0) })}</div>
      </section></div>
    </div>`;
  }

  function renderWorkspace() {
    if (activeSplitterCleanup) activeSplitterCleanup();
    const ws = doc.getElementById('bbg-workspace');
    if (!ws) return;
    state.cache.renderSeq = (state.cache.renderSeq || 0) + 1;
    // v1644: funções novas de módulos externos (terminal-funcoes-v1644.js) desenham a tela inteira.
    const extDef = EXT_FNS.get(state.fn);
    if (extDef?.montar && ws.__montado === state.fn && ws.firstElementChild) return; // v1730: tela que se redesenha sozinha (painéis não recarregam)
    ws.__montado = extDef?.montar ? state.fn : null;
    if (extDef) {
      doc.querySelectorAll('#bbg-fn-bar .bk').forEach((b) => { b.classList.toggle('active', b.dataset.fn === state.fn); });
      const fc = doc.activeElement, dig = fc?.id && ws.contains(fc) && fc.tagName === 'INPUT' ? [fc.id, fc.value] : null; // v1730: dado que chega não apaga o que está sendo digitado
      try { ws.innerHTML = extDef.render(extApi); } catch (err) { ws.innerHTML = `<section class="pane" style="height:100%"><div class="pane-hd"><div class="pane-title">${E(state.fn)}</div></div><div class="pane-body"><div class="empty-msg" style="padding:14px">Não consegui montar esta tela: ${E(err?.message || 'erro')}</div></div></section>`; }
      const nv = dig && doc.getElementById(dig[0]); if (nv) { nv.value = dig[1]; nv.focus({ preventScroll: true }); }
      if (extDef.montar) try { extDef.montar(extApi, ws); } catch {}
      return;
    }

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
            <div class="pane-body">${renderMapHtml(true)}${renderMapaRanking()}</div>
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
      // v1652: Selic única (DiarioDados) — a mesma do WB, ECST e do app
      const selicVal = dadosUnicos() ? num(macroUnico('selic')?.v) : num(snap?.brasil?.selic?.valor ?? juros.selic?.v ?? juros.selic?.valor ?? juros.selic ?? fiscal?.brasil?.selic_meta?.valor);
      const curva = Array.isArray(juros.curva) ? juros.curva : [];
      const curvaRows = curva.map((c) => {
        const lbl = c.rotulo ? `${c.rotulo}${c.cod ? ' · ' + c.cod : ''}` : (c.nome || c.venc || c.contrato || '');
        const vp = num(c.var_pb ?? c.var ?? c.d1);
        const vpTxt = vp != null ? `${vp > 0 ? '+' : ''}${fmtN(vp, 1)} pb` : '—';
        return `<tr><td class="tk">${E(lbl)}</td><td class="num amb">${fmtN(c.taxa ?? c.v ?? c.valor, 2)}%</td><td class="num ${clsChg(vp)}">${E(vpTxt)}</td></tr>`;
      }).join('');
      const term = arcabouco?.termometro_fiscal || fiscal?.termometro_fiscal;
      // v1648: data do Focus = última data 'd' das séries (não a hora em que o arquivo foi gerado)
      const focusDtSer = (() => {
        let mx = '';
        Object.values(focus?.series || {}).forEach((arr) => { if (Array.isArray(arr)) arr.forEach((x) => { const d = String(x?.d || (Array.isArray(x) ? x[0] : '') || ''); if (d > mx) mx = d; }); });
        return mx;
      })();
      const focusDt = focusDtSer || focus.gerado || focus.atualizadoEm || '';
      const cdiVal = dadosUnicos() ? num(macroUnico('cdi')?.v) : num(juros.cdi?.v);
      const copomProx = copomProximo(juros);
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
                <div class="kpi-card"><div class="kpi-lbl">Selic Meta</div><div class="kpi-val amb">${selicVal != null ? fmtN(selicVal, 2) + '%' : '—'}</div><div class="kpi-sub">${cdiVal != null ? `CDI ${fmtN(cdiVal, 2)}% · o DI curto acompanha o CDI (Selic − 0,10), não indica corte` : 'Banco Central'}</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Próximo Copom${copomProx ? ' · ' + E(dataBrCompleta(copomProx.data)) : ''}</div><div class="kpi-val">${copomProx ? E(copomProx.top) : '—'}</div><div class="kpi-sub">${copomProx ? E(copomProx.resto) + 'curva de DI, a mesma conta da Agenda' : 'Sem a chance da curva de DI agora'}</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Termômetro Fiscal${arcabouco?.rtn_mudou ? ' · NOVO' : ''}</div><div class="kpi-val ${term?.score >= 60 ? 'dn' : 'amb'}">${term?.score != null ? term.score + '/100' : '—'}</div><div class="kpi-sub">${E(term?.faixa || 'Dívida & Primário')}</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Focus Atualizado</div><div class="kpi-val" style="font-size:13px">${E(focusDt ? dataBrCompleta(String(focusDt).slice(0, 10)) : '—')}</div><div class="kpi-sub">BCB Olinda</div></div>
              </div>
              ${(() => {
                const fSer = focus?.series || {};
                // v1648: anos vêm das chaves do arquivo (ano corrente em diante, até 3)
                const anoBr = brtDateKey(Date.now()).slice(0, 4);
                const anosF = Object.keys(fSer).filter((k) => /^\d{4}$/.test(k) && k >= anoBr).sort().slice(0, 3);
                const dataPt = (x) => String(x?.d || (Array.isArray(x) ? x[0] : '') || '');
                const fRows = anosF.map((yr) => {
                  const arr = Array.isArray(fSer[yr]) ? fSer[yr] : [];
                  const u = arr[arr.length - 1];
                  // v1648: "Var. Sem." compara com a última leitura com data ≥ 7 dias antes (dados são diários)
                  const dU = Date.parse(dataPt(u) + 'T12:00:00Z');
                  let p = null;
                  if (Number.isFinite(dU)) {
                    for (let i = arr.length - 2; i >= 0; i--) {
                      const di = Date.parse(dataPt(arr[i]) + 'T12:00:00Z');
                      if (Number.isFinite(di) && dU - di >= 7 * 864e5) { p = arr[i]; break; }
                    }
                  }
                  const v = num(u?.v ?? u?.valor ?? (Array.isArray(u) ? u[1] : null));
                  const pv = num(p?.v ?? p?.valor ?? (Array.isArray(p) ? p[1] : null));
                  const dlt = (v != null && pv != null) ? (v - pv) : null;
                  return v != null ? `<tr><td class="tk">IPCA Focus ${yr}</td><td class="num amb">${fmtN(v, 2)}%</td><td class="num ${clsChg(dlt != null ? -dlt : null)}">${dlt != null ? (dlt > 0 ? '+' : '') + fmtN(dlt, 2) + ' pp' : '—'}</td></tr>` : '';
                }).join('');
                return fRows ? `<div class="hs-stats-title" style="margin:8px 0 4px">Boletim Focus · Expectativa IPCA (${anosF.length} anos)</div><table class="bbg-tbl"><thead><tr><th>Horizonte</th><th class="num">Mediana</th><th class="num">Var. Sem.</th></tr></thead><tbody>${fRows}</tbody></table>` : '';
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
      const flLinhas = Array.isArray(fl.linhas) ? fl.linhas.slice(0, 24) : []; // v1648: worker já manda do mais novo p/ o mais velho
      // v1648: "Saldo no Mês" conta fl.dias_no_mes (não dias_seguidos)
      const ewz = state.cache.ewz || {};
      const ewzVol = ewz.vol || {};
      // v1648: opcoes_tv.contratos é um NÚMERO (contagem); a cadeia resumida vem em opcoes_tv.termo[] {venc, dias, iv(%), k}
      const ewzNContr = num(ewz.opcoes_tv?.contratos);
      const ewzTermo = Array.isArray(ewz.opcoes_tv?.termo) ? ewz.opcoes_tv.termo.filter(Boolean).slice(0, 12) : [];
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">FLUXO · Investidor Estrangeiro na B3 (R$ mi)</div><span class="pane-badge">${E(fl.sentido || 'B3')} · ${E(fl.dias_seguidos ?? '—')}d seguidos</span></div>
            <div class="pane-body">
              <div class="card-grid">
                <div class="kpi-card"><div class="kpi-lbl">Estrangeiro (Último · ${E(dataBrCompleta(flUlt.d || flUlt.data || '—'))})</div><div class="kpi-val ${clsChg(flUlt.est)}">${flUlt.est != null ? (flUlt.est > 0 ? '+' : '') + fmtN(flUlt.est, 1) + ' mi' : '—'}</div><div class="kpi-sub">B3 à vista</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Saldo no Mês</div><div class="kpi-val ${clsChg(fl.mes)}">${fl.mes != null ? (fl.mes > 0 ? '+' : '') + fmtN(fl.mes, 1) + ' mi' : '—'}</div><div class="kpi-sub">${fl.dias_no_mes != null ? E(fl.dias_no_mes) + ' pregões no mês' : (fl.dias_seguidos != null ? E(fl.dias_seguidos) + ' dias seguidos no mesmo sentido' : '—')}</div></div>
                <div class="kpi-card"><div class="kpi-lbl">Institucional (Último)</div><div class="kpi-val ${clsChg(flUlt.inst)}">${flUlt.inst != null ? (flUlt.inst > 0 ? '+' : '') + fmtN(flUlt.inst, 1) + ' mi' : '—'}</div><div class="kpi-sub">Pessoa Física: ${flUlt.pf != null ? fmtN(flUlt.pf, 1) + ' mi' : '—'}</div></div>
              </div>
              <table class="bbg-tbl"><thead><tr><th>Pregão</th><th class="num">Estrangeiro</th><th class="num">Institucional</th><th class="num">Pessoa Física</th></tr></thead>
              <tbody>${flLinhas.map((l) => `<tr><td class="tk">${E(dataCurta(l.data || l.d || ''))}</td><td class="num ${clsChg(l.est)}">${fmtN(l.est, 1)}</td><td class="num ${clsChg(l.inst)}">${fmtN(l.inst, 1)}</td><td class="num ${clsChg(l.pf)}">${fmtN(l.pf, 1)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-msg">Sem dados de fluxo.</td></tr>'}</tbody></table>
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
                <div class="kpi-card"><div class="kpi-lbl">Opções OPRA</div><div class="kpi-val amb">${ewzNContr != null ? fmtN(ewzNContr, 0) : '—'}</div><div class="kpi-sub">Contratos monitorados</div></div>
              </div>
              ${ewzTermo.length ? `<table class="bbg-tbl"><thead><tr><th>Vencimento</th><th class="num">Dias</th><th class="num">IV ATM</th><th class="num">Strike ATM</th></tr></thead><tbody>${ewzTermo.map((o) => `<tr><td class="tk">${E(dataCurta(o.venc || ''))}</td><td class="num">${o.dias != null ? E(o.dias) : '—'}</td><td class="num amb">${num(o.iv) != null ? fmtN(o.iv, 1) + '%' : '—'}</td><td class="num">${num(o.k) != null ? 'US$ ' + fmtN(o.k, 2) : '—'}</td></tr>`).join('')}</tbody></table>` : ''}
              ${(() => {
                const serie = Array.isArray(fl.linhas) ? fl.linhas.slice(0, 15).reverse() : []; // v1648: 15 pregões mais recentes, antigo→novo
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
              ${fluxoExtras(fl)}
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
                  <b style="font-size:12px;color:var(--txt)">${E(ptExtremo(extSel.titulo))}</b>
                  <span class="tag-pill amb">${fmtN(extSel.valor, 1)}${E(extSel.unidade || '')} · P${Math.round(extSel.percentil || 0)} · ${E(extSel.status?.rot || '')}</span>
                </div>
                <div style="height:190px;position:relative;border:1px solid var(--line-hi);border-radius:4px;overflow:hidden"><canvas id="extremos-canvas" style="width:100%;height:100%;display:block"></canvas></div>
                ${Array.isArray(extSel.texto) && extSel.texto[0] ? `<p style="font-size:11.5px;color:var(--txt-dim);margin:6px 0 0;line-height:1.45">${E(ptExtremo(extSel.texto[0]))}</p>` : ''}
              </div>` : ''}
              <div style="padding:8px 10px;border-top:1px solid var(--line-hi);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <span class="mut" style="font-size:11.5px">Fluxo Estrangeiro B3 (${E(flUlt?.d ? dataBrCompleta(flUlt.d) : 'Último')}: <b class="${clsChg(flUlt?.est)}">${fmtMi(flUlt?.est)}</b> · Mês: <b class="${clsChg(fluxo.mes)}">${fmtMi(fluxo.mes)}</b>) &amp; EWZ (${ewz.spot != null ? 'US$ ' + fmtN(ewz.spot, 2) : '—'})</span>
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

    if (state.fn === 'FICHA' && !isBRTicker(normTicker(state.tk)) && state.cache.fundUs?.mapa?.[normTicker(state.tk)]) {
      // v1654: ação dos EUA — mesmos números da ficha do Research (DiarioDados.fundamentosUS, preço único US).
      const tk = normTicker(state.tk);
      const row = state.cache.fundUs.mapa[tk];
      const cons = state.cache.consensoBtc?.consenso_us?.[tk] || null;
      const q = usQuote(tk);
      const D = dadosUnicos();
      const fu = D?.fundamentosUS ? D.fundamentosUS(row, num(q?.px) > 0 ? num(q.px) : null, cons) : null;
      const usd = (v) => { const n = num(v); if (n === null) return null; return Math.abs(n) >= 1e12 ? 'US$ ' + fmtN(n / 1e12, 2) + ' tri' : Math.abs(n) >= 1e9 ? 'US$ ' + fmtN(n / 1e9, 1) + ' bi' : 'US$ ' + fmtN(n / 1e6, 0) + ' mi'; };
      const pct = (v) => { const n = num(v); return n === null ? null : fmtN(n, 2) + '%'; };
      const x = (v) => { const n = num(v); return n === null ? null : fmtN(n, 2); };
      const metricas = fu ? [
        ['Empresa', fu.empresa], ['Setor', setorPT(fu.setor)], ['Valor de Mercado', usd(fu.cap)],
        ['P/L (12 meses)', x(fu.pl)], ['P/L projetado', x(fu.peProj)], ['P/VP', x(fu.pvp)],
        ['Dividend Yield', pct(fu.dy)], ['Retorno ao acionista', pct(fu.tsy)], ['EV/EBITDA', x(fu.ev_ebitda)],
        ['ROE', pct(fu.roe)], ['ROIC', pct(fu.roic)], ['Margem Líq.', pct(fu.margem_liquida)],
        ['Margem FCF', pct(fu.fcf_margin)], ['FCF Yield', pct(fu.fcf_yield)], ['PEG', x(fu.peg)],
        ['Dív.Líq/EBITDA', x(fu.divida_ebitda)], ['Cresc. receita (ano)', pct(fu.receita_cresc)], ['Cresc. lucro por ação (ano)', pct(fu.lpa_cresc)]
      ].filter(([, v]) => v !== null && v !== undefined && v !== '') : [];
      const base = state.cache.fundUs.em ? new Date(state.cache.fundUs.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-fc-l">${renderGipPanelHtml()}</div>
        <div class="gutter gutter-h" id="gt-fc-h"></div>
        <div class="split-pane" id="sp-fc-r">
          <section class="pane">
            <div class="pane-hd">
              <div class="pane-title">FICHA BLOOMBERG · ${E(tk)}</div>
              <div class="pane-tools"><button type="button" class="pbtn" data-fn="BIBLIOTECA">Biblioteca</button></div>
            </div>
            <div class="pane-body">
              <div class="card-grid">
                ${metricas.length
                  ? metricas.map(([k, v]) => `<div class="kpi-card"><div class="kpi-lbl">${E(k)}</div><div class="kpi-val" style="font-size:14px">${E(v)}</div></div>`).join('')
                  : `<div class="kpi-card" style="grid-column:1/-1"><div class="kpi-lbl">Ativo ${E(tk)}</div><div class="kpi-sub">Sem fundamentos de ${E(tk)} na base dos EUA.</div></div>`}
              </div>
              <div class="mut v1630-nota">Base dos EUA do Research${base ? ' (coleta de ' + E(base) + ')' : ''}; múltiplos refeitos pelo preço ${q?.fonte ? 'do ' + E(q.fonte) : 'atual'}, os mesmos da ficha do Research.</div>
              <div class="pane-hd" style="border-top:1px solid var(--line-hi)"><div class="pane-title">Notícias Relacionadas · ${E(tk)}</div></div>
              ${renderNewsHtml(tk, fu?.empresa)}
            </div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-fc-h'), doc.getElementById('sp-fc-l'), doc.getElementById('sp-fc-r'), 'ficha_h', 'h', 35, 78);
      bindGipMouse();
      paintGipCanvas();
      return;
    }

    if (state.fn === 'FICHA') {
      const tk = normTicker(state.tk);
      const extras = lookupFicha(state.cache.fichasBr, tk);
      const fund = lookupFicha(state.cache.fundBr, tk);
      const fii0 = lookupFicha(state.cache.fiisBr, tk);
      const fii = fii0 ? fiiAoVivo(fii0) : null; // v1648: preço atual (Profit → TradingView)
      const fundU = fund && !fii0 ? fundUnico(fund) : fund; // v1652: múltiplos pelo preço único (iguais a EQS, PESQ e WPE)
      const f = Object.assign({}, fii || {}, fundU || {}, extras || {});
      const fmtBi = (v) => {
        const n = num(v);
        if (n === null) return null;
        if (Math.abs(n) >= 1e9) return 'R$ ' + fmtN(n / 1e9, 2) + ' bi';
        if (Math.abs(n) >= 1e6) return 'R$ ' + fmtN(n / 1e6, 1) + ' mi';
        return 'R$ ' + fmtN(n, 0);
      };
      const fmtValPct = (v) => { const n = num(v); return n === null ? null : fmtN(n, 2) + '%'; };
      // v1648: limites da BIBLIOTECA (N/D) e FCF yield só quando plausível e não-banco
      const capNd = (v, lim, fmt, k) => { if (k && f._nd?.[k]) return 'N/D'; const n = num(v); if (n === null) return null; if (n > lim) return 'N/D'; return fmt ? fmt(n) : n; }; // v1652: _nd de fundUnico
      const dyVal = f.dividend_yield ?? f.dy ?? f.DY;
      const pvpVal = f.pvp ?? f.p_vp ?? f.PVP;
      const evVal = f.ev_ebitda ?? f.evEbitda ?? f.evebitda;
      const mLiqVal = f.margem_liquida ?? f.margemLiq;
      const mBrutaVal = f.margem_bruta;
      const dlVal = f.div_liq_ebitda ?? f.divLiqEbitda ?? f.dlEbitda;
      const CAT = !fii && f.fiscal ? root.DiarioCatalogo : null; // v1754: ação com ficha oficial mostra o catálogo inteiro, o mesmo da ficha do Research
      const metricas = CAT ? [
        ['Empresa', f.empresa || null], ['Setor / Seg.', setorPT(f.setor || f.segmento || null)], ['Valor de Mercado', fmtBi(f.valor_mercado_brl)], ['Nota do app', num(f.score_quant_br) != null ? fmtN(f.score_quant_br, 0) + ' de 100' : null],
        ...CAT.pares(f, 2).map(([k, v]) => [k, v]), ['Receita 12 meses (CVM)', fmtBi(f.ltm?.rec)], ['Free Float', fmtValPct(f.ff?.pct)]
      ].filter(([, v]) => v !== null && v !== undefined && v !== '') : [
        ['Empresa', f.empresa || null],
        ['Setor / Seg.', setorPT(f.setor || f.segmento || null)],
        ['Valor de Mercado', fmtBi(f.valor_mercado_brl ?? f.valor_mercado)],
        ['P/L', capNd(f.pl ?? f.PL, FUND_CAPS.pl, null, 'pl')],
        ['P/VP', capNd(pvpVal, FUND_CAPS.pvp, null, 'pvp')],
        ['Dividendo anunciado 12m', capNd(fii && num(dyVal) === 0 ? null : dyVal, FUND_CAPS.dividend_yield, fmtValPct, 'dividend_yield')], // v1648: DY 0 de FII = sem dado
        ...(f.dividendo_pago != null ? [['Dividendo pago 12m', fmtValPct(f.dividendo_pago)]] : []), // v1751: pelo fluxo de caixa
        ['ROE', fmtValPct(f.roe ?? f.ROE)],
        ['ROIC', fmtValPct(f.roic)],
        ['EV/EBITDA', capNd(evVal, FUND_CAPS.ev_ebitda, null, 'ev_ebitda')],
        ['FCF Yield', fmtValPct(fcfYieldOk(f.fcf_yield, f))],
        ['Margem Bruta', fmtValPct(mBrutaVal)],
        ['Margem Líq.', fmtValPct(mLiqVal)],
        ['Dív.Líq/EBITDA', num(dlVal)],
        ['Receita LTM (CVM)', fmtBi(f.ltm?.rec)],
        ['Free Float', fmtValPct(f.ff?.pct)],
        ['FFO Yield (FII)', fmtValPct(f.ffo_yield)],
        ['Cap Rate (FII)', fii ? fmtValPct(fiiVal(f, 'cap_rate')) : fmtValPct(f.cap_rate)], // v1648: 0 em papel/FOF = sem dado
        ['Vacância (FII)', fii ? fmtValPct(fiiVal(f, 'vacancia')) : fmtValPct(f.vacancia)]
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
                ${root.DiarioVideoaula?.liberada?.('tela-empresa') ? '<button type="button" class="pbtn" data-videoaula="tela-empresa">▶ Entender esta tela</button>' : ''}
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
              ${root.DiarioFiscal?.dividendos?.(f).texto ? `<div class="mut" style="padding:0 10px 10px;line-height:1.45">${E(root.DiarioFiscal.dividendos(f).texto)}</div>` : ''}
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
      const fund = root.DiarioBibliotecaFundamentos;
      const all = api?.list?.() || [];
      const q = state.bibFilter.trim().toLowerCase();
      // v1637: abas da Biblioteca — estratégias e as fórmulas/seleção da análise fundamentalista.
      const grupos = fund?.grupos?.() || [];
      const itemFund = fund?.get?.(state.bibId) || null;
      if (itemFund) state.bibAba = itemFund.grupo;
      else if (all.some((x) => x.id === state.bibId)) state.bibAba = 'estrategias';
      if (state.bibAba !== 'estrategias' && !grupos.some((g) => g.id === state.bibAba)) state.bibAba = 'estrategias';
      const aba = state.bibAba;
      const abasHtml = `<div role="tablist" class="bib-abas" style="display:flex;flex-wrap:wrap;gap:6px;padding:6px;border-bottom:1px solid var(--line)">
        <button type="button" role="tab" class="pbtn${aba === 'estrategias' ? ' on' : ''}" data-bib-aba="estrategias" aria-selected="${aba === 'estrategias'}">Estratégias (${all.length})</button>
        ${grupos.map((g) => `<button type="button" role="tab" class="pbtn${aba === g.id ? ' on' : ''}" data-bib-aba="${E(g.id)}" aria-selected="${aba === g.id}" title="${E(g.desc)}">${E(g.nome)} (${fund.list(g.id).length})</button>`).join('')}
      </div>`;
      const searchHtml = `<div style="padding:6px;border-bottom:1px solid var(--line)">
              <input id="bib-search" type="text" class="hs-inp" style="width:100%;text-transform:none" placeholder="${aba === 'estrategias' ? 'Filtrar estratégia…' : 'Filtrar fórmula ou regra…'}" value="${E(state.bibFilter)}">
            </div>`;

      if (aba !== 'estrategias' && fund) {
        const grupo = grupos.find((g) => g.id === aba);
        const todos = fund.list(aba);
        const lista = q ? todos.filter((x) => (x.nome + ' ' + x.oque + ' ' + x.telas).toLowerCase().includes(q)) : todos;
        const it = (itemFund && itemFund.grupo === aba ? itemFund : null) || lista[0] || todos[0];
        const ul = (arr) => `<ul>${(arr || []).map((x) => `<li>${E(x)}</li>`).join('')}</ul>`;
        const detalhe = it ? `<div class="bib-detail">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div>
              <h2>${E(it.nome)}</h2>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
                <span class="tag-pill amb">${E(grupo?.nome || '')}</span>
                <span class="tag-pill">${E(it.telas)}</span>
              </div>
            </div>
            <div class="pane-tools">
              <button type="button" class="pbtn on" id="bib-export-md">Exportar Markdown</button>
            </div>
          </div>
          <p class="lead">${E(it.oque)}</p>
          <div class="bib-cols">
            <div class="bib-box"><h4>Fórmula e regras</h4>${ul(it.formula)}</div>
            <div class="bib-box"><h4>De onde vêm os dados</h4>${ul(it.dados)}</div>
          </div>
          <div class="bib-cols">
            <div class="bib-box"><h4 class="up">Exemplo</h4>${ul(it.exemplo)}</div>
            <div class="bib-box"><h4>Onde aparece</h4><p style="font-size:11.5px">${E(it.telas)}</p>${it.atencao && it.atencao.length ? `<h4 class="dn" style="margin-top:10px">Atenção: diferenças entre telas</h4>${ul(it.atencao)}` : ''}</div>
          </div>
        </div>` : '<div class="empty-msg">Nenhum item encontrado.</div>';
        ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-bib-l">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">BIBLIOTECA · ${E((grupo?.nome || '').toUpperCase())} (${todos.length})</div></div>
            ${abasHtml}
            ${searchHtml}
            <div class="pane-body">${lista.map((x) => `<div class="bib-item${it && x.id === it.id ? ' on' : ''}" data-bib-id="${E(x.id)}"><b>${E(x.nome)}</b><small>${E(x.telas)}</small></div>`).join('')}</div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-bib-h"></div>
        <div class="split-pane" id="sp-bib-r">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">${E((grupo?.desc || '').toUpperCase())} · ${E(it ? it.nome.toUpperCase() : '')}</div></div>
            <div class="pane-body">${detalhe}</div>
          </section>
        </div>
      </div>`;
        attachSplitter(doc.getElementById('gt-bib-h'), doc.getElementById('sp-bib-l'), doc.getElementById('sp-bib-r'), 'bib_h', 'h', 18, 45);
        return;
      }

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
            ${abasHtml}
            ${searchHtml}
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
                  // v1648: taxa em pb; cotação do FRED marcada como fechamento (não "Agora")
                  const perna = (tk, q) => {
                    if (q && isTaxaQuote(tk, q)) { const bp = chgBp(q); return `<span class="${clsChg(bp)}">${E(tk)} ${fmtBp(bp)}${E(fredTag(q))}</span>`; }
                    const d = q ? num(q.d1 ?? q.var) : null;
                    return `<span class="${clsChg(d)}">${E(tk)} ${fmtPct(d)}${E(fredTag(q))}</span>`;
                  };
                  const liveHtml = `${perna(x.a, qa)}<br>${perna(x.b, qb)}`;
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
              <div style="padding:8px 10px;border-top:1px solid var(--line-hi)">
                <div class="hs-stats-title" style="margin-bottom:6px">CORR · Matriz de correlação (60 pregões)</div>
                ${corrHtml(60)}
              </div>
            </div>
          </section>
        </div>
        <div class="gutter gutter-h" id="gt-rel-h"></div>
        <div class="split-pane" id="sp-rel-r" style="flex:1">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">Painel de Referências Globais</div></div>
            <div class="pane-body">${renderWeiTable(false)}${(() => {
              const mud = corrMudancas();
              if (!mud.length) return '';
              return `<div class="dt-pc-only" style="padding:8px 10px;border-top:1px solid var(--line-hi)"><div class="hs-stats-title" style="margin-bottom:6px">Correlações que mais mudaram · 60 pregões × 1 ano</div>
                <table class="bbg-tbl"><thead><tr><th>Par</th><th class="num">60 pregões</th><th class="num">1 ano</th><th class="num">Mudança</th></tr></thead><tbody>${mud.map((m) => `<tr><td class="tk">${E(m.par)}</td><td class="num ${clsChg(m.c60)}">${fmtN(m.c60, 2)}</td><td class="num flat">${fmtN(m.c250, 2)}</td><td class="num amb">${m.d > 0 ? '+' : ''}${fmtN(m.d, 2)}</td></tr>`).join('')}</tbody></table>
                <div class="mut v1630-nota">Amostra: ${mud[0].n60} e ${mud[0].n250} pregões em comum no primeiro par.</div></div>`;
            })()}</div>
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
          ['Utilities / Elétricas', 'Prêmio de dividendos atrativo', 'up', 'AXIA3'],
          ['Ibovespa', 'Expansão de múltiplo P/L', 'up', 'IBOV']
        ], nota: 'Fechamento sustentado da ponta longa do DI depende de ancoragem fiscal e inflação.' }
      ];
      const sel = CENARIOS.find((c) => c.id === state.cenKey) || CENARIOS[0];
      ws.innerHTML = `<div class="split-h">
        <div class="split-pane" id="sp-cen-l" style="flex:0 0 30%">
          <section class="pane">
            <div class="pane-hd"><div class="pane-title">CEN · Cenários Condicionais (${CENARIOS.length})</div></div>
            <div class="pane-body">${CENARIOS.map((c) => `<div class="bib-item${c.id === sel.id ? ' on' : ''}" data-cen-id="${E(c.id)}"><b>${E(c.nome)}</b><small>Driver: ${E(c.driver)}</small></div>`).join('')}
              ${(() => {
                const rad = cenRadar(CENARIOS).filter((r) => r.tot > 0 || r.dDrv != null);
                if (!rad.length) return '';
                rad.sort((a, b) => (b.motorOk === true) - (a.motorOk === true) || (b.sentido === true) - (a.sentido === true) || (b.tot ? b.ok / b.tot : 0) - (a.tot ? a.ok / a.tot : 0));
                return `<div class="dt-pc-only" style="padding:8px 10px;border-top:1px solid var(--line-hi)"><div class="hs-stats-title" style="margin-bottom:6px">Radar · o dia de hoje parece com</div>
                  <table class="bbg-tbl"><thead><tr><th>Cenário</th><th class="num">Motor hoje</th><th class="num">Reações</th></tr></thead><tbody>${rad.map((r) => `<tr class="row-click" data-cen-id="${E(r.id)}"><td class="tk" style="white-space:normal">${E(r.nome)}</td><td class="num ${r.motorOk === true ? 'up' : 'flat'}">${!r.drv || r.dDrv == null ? 'sem cotação' : r.sentido === false ? 'contrário' : E(r.drv) + ' ' + fmtPct(r.dDrv, 2) + (r.motorOk === true ? '' : ' (fraco)')}</td><td class="num ${r.tot && r.ok / r.tot >= 0.75 ? 'up' : 'flat'}">${r.tot ? r.ok + ' de ' + r.tot : '—'}</td></tr>`).join('')}</tbody></table>
                  <div class="mut v1630-nota">Compara o sentido da variação de hoje do motor e de cada ativo com a reação típica do cenário. "Fraco": no sentido certo, mas abaixo de um dia forte (dólar 0,5%, US10Y 1,5% da taxa, Brent 1,5%, S&amp;P 1%, VIX 5%, ouro 1%). É uma leitura do dia, não uma previsão.</div></div>`;
              })()}</div>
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
                  <thead><tr><th>Classe / Ativo</th><th>Reação Típica</th><th class="num">Hoje</th><th>Abrir no Terminal</th></tr></thead>
                  <tbody>${sel.impacto.map(([nm, rx, cls, tk]) => `<tr>
                    <td class="tk">${E(nm)}</td>
                    <td class="${cls}">${E(rx)}</td>
                    <td class="num ${clsChg(tk === 'COPOM' ? null : quoteDia(tk))}">${tk === 'COPOM' ? 'ver COPOM' : (quoteDia(tk) != null ? E(tk) + ' ' + fmtPct(quoteDia(tk), 2) : 'sem cotação')}</td>
                    <td>${tk === 'COPOM' ? '<button type="button" class="pbtn" data-fn="COPOM">COPOM</button>' : `<button type="button" class="pbtn" data-open-tk="${E(tk)}">GIP ${E(tk)}</button>`}</td>
                  </tr>`).join('')}</tbody>
                </table>
                ${(() => {
                  const drv = (CEN_DRIVER[sel.id] || [])[0];
                  const rows = drv ? (state.cache.cenVelas?.[drv] || []) : [];
                  /* v1805: depois da consulta (mesmo sem resposta) diz que não veio, em vez de "Carregando…" para sempre. */
                  const veio = !!(drv && state.cache.cenVelas && drv in state.cache.cenVelas);
                  if (rows.length < 20) return drv ? `<div class="empty-msg" style="padding:10px">${veio ? 'Sem 6 meses de preço de ' + E(drv) + ' agora.' : 'Carregando 6 meses do motor do cenário…'}</div>` : '';
                  const b = rows[0].t, e = rows[rows.length - 1].t;
                  const fmtD = (t) => new Date(t * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
                  return `<div class="dt-pc-only" style="margin-top:12px"><div class="hs-stats-title" style="margin-bottom:6px">Motor do cenário · ${E(drv)} em 6 meses</div>${svgLinhas([{ rot: drv, cor: '#ffa028', pts: rows.map((x) => [(x.t - b) / Math.max(1, e - b), x.c]) }], { altura: 330, rotY: (v) => fmtN(v, v >= 1000 ? 0 : 2), rotX: [[0, fmtD(b)], [0.5, fmtD((b + e) / 2)], [1, fmtD(e)]] })}</div>`;
                })()}
              </div>
            </div>
          </section>
        </div>
      </div>`;
      attachSplitter(doc.getElementById('gt-cen-h'), doc.getElementById('sp-cen-l'), doc.getElementById('sp-cen-r'), 'bib_h', 'h', 18, 45);
      return;
    }

    if (state.fn === 'PESQ') {
      // v1648: DY e ROE são níveis (sem sinal "+"); múltiplos fora dos limites da BIBLIOTECA viram N/D
      const tks = state.pesqTks.length ? state.pesqTks : ['PETR4', 'PRIO3', 'VALE3'];
      const rows = tks.map((tk) => {
        // v1652: mesma composição da FICHA — FII pelo fiiAoVivo, ação pelo fundUnico (preço único + DiarioDados.multiplos)
        const fii0 = lookupFicha(state.cache.fiisBr, tk), fund0 = lookupFicha(state.cache.fundBr, tk);
        const fundU = fund0 && !fii0 ? fundUnico(fund0) : fund0;
        const f = Object.assign({}, fii0 ? fiiAoVivo(fii0) : {}, fundU || {}, lookupFicha(state.cache.fichasBr, tk) || {});
        return {
          tk, nd: f._nd || {},
          pl: f.pl ?? f.PL ?? null,
          pvp: f.pvp ?? f.p_vp ?? f.PVP ?? null,
          dy: f.dividend_yield ?? f.dy ?? f.DY ?? null,
          roe: f.roe ?? f.ROE ?? null,
          ev: f.ev_ebitda ?? f.evEbitda ?? f.evebitda ?? null,
          dl: f.div_liq_ebitda ?? f.divLiqEbitda ?? f.dlEbitda ?? null,
          setor: setorPT(f.setor || f.segmento || '—')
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
                  <td class="num">${r.nd.pl || num(r.pl) > FUND_CAPS.pl ? 'N/D' : fmtN(r.pl, 2)}</td>
                  <td class="num">${r.nd.pvp || num(r.pvp) > FUND_CAPS.pvp ? 'N/D' : fmtN(r.pvp, 2)}</td>
                  <td class="num up">${r.nd.dividend_yield || num(r.dy) > FUND_CAPS.dividend_yield ? 'N/D' : (num(r.dy) != null ? fmtN(r.dy, 2) + '%' : '—')}</td>
                  <td class="num">${num(r.roe) != null ? fmtN(r.roe, 2) + '%' : '—'}</td>
                  <td class="num">${r.nd.ev_ebitda || num(r.ev) > FUND_CAPS.ev_ebitda ? 'N/D' : fmtN(r.ev, 2)}</td>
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
              <div style="padding:0 10px 10px"><div class="hs-stats-title" style="margin-bottom:6px">Desempenho de preço · base 100 (1 ano)</div>${pesqDesempenho(tks)}</div>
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
    if (state.fn === 'MOST') { ws.innerHTML = renderMostDesktop(); return; }
    if (state.fn === 'IMAP') { ws.innerHTML = renderImapDesktop(); return; }
    if (state.fn === 'ECST') { ws.innerHTML = renderEcstDesktop(); return; }
    if (state.fn === 'ADR') { ws.innerHTML = renderAdrDesktop(); return; }
    if (state.fn === 'OMON') { ws.innerHTML = renderOmonDesktop(); return; }
    if (state.fn === 'EQS') { ws.innerHTML = renderEqsDesktop(); return; }
    if (state.fn === 'FII') { ws.innerHTML = renderFiiDesktop(); return; }
    if (state.fn === 'EVTS') { ws.innerHTML = renderEvtsDesktop(); return; }
    if (state.fn === 'WEI') { ws.innerHTML = renderWeiDesktop(); return; }
    if (state.fn === 'CMDS') { ws.innerHTML = renderCmdsDesktop(); return; }
    if (state.fn === 'WCRS') { ws.innerHTML = renderWcrsDesktop(); return; }
    if (state.fn === 'WB') { ws.innerHTML = renderWbDesktop(); return; }
    if (state.fn === 'ECO') { ws.innerHTML = renderEcoDesktop(); return; }
    if (state.fn === 'CRIPTO') { ws.innerHTML = renderCriptoDesktop(); return; }

    const body = renderNewsHtml(null, null, true);
    ws.innerHTML = `<div class="dt-desk-grid" style="grid-template-columns:1fr 340px">
      <div class="dt-desk-col"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">TOP · Notícias Mesa &amp; Wire</div><button type="button" class="pbtn" data-fn="GIP">Voltar ao GIP</button></div>
        <div class="pane-body">${body}</div>
      </section></div>
      <div class="dt-desk-col dt-pc-only"><section class="pane dt-pane-grow">
        <div class="pane-hd"><div class="pane-title">No feed agora</div></div>
        <div class="pane-body" style="padding:8px 10px">${renderNewsSide()}</div>
      </section></div>
    </div>`;
  }

  /* ---------- Orquestração de Dados ---------- */
  let loadSeq = 0;
  async function loadCurrentView(force = false) {
    const seq = ++loadSeq;
    setStatus('Atualizando ' + state.fn + '…', 'warn');
    try { renderWorkspace(); } catch {}
    try {
      if (EXT_FNS.has(state.fn)) {
        await EXT_FNS.get(state.fn).load?.(extApi, force, () => seq === loadSeq);
      } else if (state.fn === 'GIP' || state.fn === 'FICHA') {
        const [cdRes] = await Promise.allSettled([
          loadCandles(state.tk, state.per, force),
          ensureMacroGlobal(),
          ensureMapaSvg(),
          ensureCotacoes(force),
          ensureCommodities(),
          state.fn === 'GIP' ? ensureFred() : null, // v1805: reserva do US10Y no Monitor Global (WEI)
          state.fn === 'FICHA' ? ensureFichasBr() : null,
          state.fn === 'FICHA' ? ensureFundBr() : null,
          state.fn === 'FICHA' ? ensureFiis() : null,
          state.fn === 'FICHA' ? ensureNoticias(force) : null,
          state.fn === 'FICHA' && /11$/.test(normTicker(state.tk)) ? ensureB3Quotes([normTicker(state.tk)], force) : null, // v1648: preço atual do FII na ficha
          // v1652: ação da B3/EUA → preço único já na abertura (cabeçalho do GIP e múltiplos da FICHA)
          !/11$/.test(normTicker(state.tk)) && isBRTicker(normTicker(state.tk)) ? ensureB3Quotes([normTicker(state.tk).replace(/F$/, '')], force) : null,
          !isBRTicker(normTicker(state.tk)) && ehAcaoUs(normTicker(state.tk)) ? ensureUsQuotes([normTicker(state.tk)], force) : null,
          state.fn === 'FICHA' && !isBRTicker(normTicker(state.tk)) && ehAcaoUs(normTicker(state.tk)) ? ensureFundUs() : null // v1654: fundamentos dos EUA
        ]);
        const cd = (cdRes && cdRes.status === 'fulfilled' && cdRes.value)
          ? cdRes.value
          : { sym: resolveSymbol(state.tk), iv: resolveIntervalForPer(state.per), all: [] };
        const rows = slicePeriod(cd.all, state.per);
        let prevClose = null;
        let prevDiario = false; // v1648: true só quando prevClose é de fato o fechamento do dia anterior
        if (rows.length && cd.all.length) {
          if (state.per === '5M') {
            const curDay = brtDateKey(rows[0].t);
            for (let i = cd.all.length - 1; i >= 0; i--) {
              if (brtDateKey(cd.all[i].t) < curDay) { prevClose = cd.all[i].c; prevDiario = true; break; }
            }
          } else if (state.per === '1D') {
            prevClose = rows.length >= 2 ? rows[rows.length - 2].c : (rows[0]?.o || null);
            prevDiario = rows.length >= 2;
          } else {
            const idx0 = cd.all.indexOf(rows[0]);
            if (idx0 > 0) prevClose = cd.all[idx0 - 1].c;
          }
        }
        if (prevClose == null) prevClose = rows[0]?.o || null;
        state.chartData = { sym: cd.sym, iv: cd.iv, rows, prevClose, prevDiario };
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
          state.fn === 'WB' ? ensureArcabouco() : null,
          state.fn === 'WB' ? ensureJuros(force) : null,
          state.fn === 'CMDS' ? ensureCmdsTerminal() : null,
          state.fn === 'CMDS' ? ensureFutCmds(force) : null,
          state.fn === 'CMDS' ? ensureAgenda(force) : null,
          state.fn === 'CMDS' ? ensureNoticias(force) : null
        ]);
        if (state.fn === 'WEI') await ensureB3Quotes((state.cache.indicesB3?.indices?.IBOV?.itens || []).map((r) => r[0]), force);
      } else if (state.fn === 'MOST' || state.fn === 'IMAP') {
        await Promise.allSettled([ensureIndicesB3(force), ensureCotacoes(force)]);
        await ensureB3Quotes((state.cache.indicesB3?.indices?.IBOV?.itens || []).map((r) => r[0]), force);
      } else if (state.fn === 'ECST') {
        await Promise.allSettled([ensureFred(), ensureFiscal(), ensureJuros(force), ensureCotacoes(force)]); // v1652: Selic/CDI e Treasuries únicos
      } else if (state.fn === 'ADR') {
        await ensureAdrs(force);
      } else if (state.fn === 'OMON') {
        await ensureOpcoesB3(normTicker(state.tk));
      } else if (state.fn === 'EQS') {
        await ensureFundBr();
        await ensureB3Quotes((state.cache.fundBr?.rows || []).filter((r) => num(r.liquidez_diaria_brl) >= 1e6).map((r) => r.ticker), force); // v1652: coluna Preço = preço único
      } else if (state.fn === 'FII') {
        await ensureFiis();
        await ensureB3Quotes((state.cache.fiisBr?.rows || []).map((r) => r.ticker), force); // v1648: preço atual do FII
      } else if (state.fn === 'EVTS') {
        await ensureCvmReleases();
      } else if (state.fn === 'FLUXO') {
        await Promise.allSettled([ensureFluxo(force), ensureEwz(force)]);
      } else if (state.fn === 'MAPA') {
        await Promise.allSettled([ensureMapaSvg(), ensureMacroGlobal(), ensureFred()]); // v1652: EUA = Fed único (FRED)
      } else if (state.fn === 'COPOM') {
        await Promise.allSettled([ensureJuros(force), ensureFocus(), ensureFiscal(), ensureArcabouco(), ensureMacroGlobal(), ensureFred()]); // v1652: Fed na tabela WB
      } else if (state.fn === 'PULSO') {
        await Promise.allSettled([ensureSentimento(force), ensureFiscal(), ensureArcabouco(), ensureExtremos(force), ensureFluxo(force), ensureEwz(force), ensureCiclo(), ensureNoticias(force)]);
      } else if (state.fn === 'NEWS') {
        await Promise.allSettled([ensureNoticias(force), ensureCvmReleases()]);
      } else if (state.fn === 'ECO') {
        await Promise.allSettled([ensureAgenda(force), ensureDadosSaiu(force), ensureCvmReleases(), ensureSecFund()]);
      } else if (state.fn === 'CRIPTO') {
        startBinanceStream();
        const atv = state.criptoAtivo || 'BTC';
        await Promise.allSettled([ensureCotacoes(force), fetchBinanceRest(), ensureCriptoMesa(state.criptoAtivo, force), ensureConsensoBtc(), ensureSentimento(force),
          loadCandles(atv, '6M', force).then((cd) => { (state.cache.cripto6m || (state.cache.cripto6m = {}))[atv] = slicePeriod(cd?.all || [], '6M'); })]);
      } else if (state.fn === 'REL') {
        await Promise.allSettled([ensureSentimento(force), ensureCotacoes(force), ensureFred()]);
        if (seq === loadSeq) renderWorkspace();
        await ensureCorr(force);
      } else if (state.fn === 'HIST') {
        await Promise.allSettled([ensureMarcosHist(), ensureMacroHist(), ensureCiclo(), ensureValuationCrises(), ensureCotacoes(force)]);
      } else if (state.fn === 'CEN') {
        const drv = (CEN_DRIVER[state.cenKey] || [])[0];
        await Promise.allSettled([
          ensureValuationCrises(), ensureCotacoes(force),
          ensureB3Quotes(['VALE3', 'LREN3', 'SUZB3', 'PETR4', 'PRIO3', 'RENT3', 'AXIA3'], force),
          drv ? loadCandles(drv, '6M', force).then((cd) => { (state.cache.cenVelas || (state.cache.cenVelas = {}))[drv] = slicePeriod(cd?.all || [], '6M'); }, () => { const cv = state.cache.cenVelas || (state.cache.cenVelas = {}); if (!cv[drv]) cv[drv] = []; }) : null
        ]);
      } else if (state.fn === 'PESQ') {
        const tksP = state.pesqTks.length ? state.pesqTks : ['PETR4', 'PRIO3', 'VALE3'];
        await Promise.allSettled([ensureFichasBr(), ensureFundBr(), ensureFiis(), ensureNoticias(force), ensureB3Quotes(tksP, force), // v1652: múltiplos pelo preço único
          ...tksP.map((tk) => loadCandles(tk, '1A', force).then((cd) => { (state.cache.pesqVelas || (state.cache.pesqVelas = {}))[tk] = slicePeriod(cd?.all || [], '1A'); }))]);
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

  /* ---------- v1644: registro de funções externas (Bloomberg que faltavam) ---------- */
  // Módulos como terminal-funcoes-v1644.js registram { fn, aliases, tk, titulo, load, render, click, live }.
  // O núcleo só entrega os utilitários e as fontes que já existem; nada de Supabase.
  const EXT_FNS = new Map();
  const extApi = {
    state, E, num, fmtN, fmtPct, clsChg, fmtDt, fmtTime, brtDateKey, diaBarra, dataCurta, hojeIso, normTicker, isBRTicker, resolveSymbol,
    loadCandles, slicePeriod, fetchJson, fetchPublicJson, svgLinhas, barrasHtml, heatColor, setorB3, b3Quote, ibovCalc,
    ensureIndicesB3, ensureB3Quotes, ensureUsQuotes, ensureFundBr, ensureFichasBr, ensureOpcoesB3, ensureCvmReleases, ensureSecFund,
    ensureFiscal, ensureJuros, ensureAgenda, ensureCotacoes, ensureFred,
    usQuote, fundUnico, macroUnico, fedPoliticaAtual, // v1652: mesmas regras de preço, fundamentos e macro nas funções externas
    CF_V1, renderWorkspace: () => renderWorkspace(), setStatus,
    ensureNoticias, renderNewsHtml, ensureConsensoBtc, ensureFundUs, ensureMacroGlobal, usaTk, noPainel: !!PANE, // v1730
    comandos: () => SUGGESTIONS.filter(([k]) => FN_SET.has(FN_ALIASES[k] || k)), executar: (c) => execCommand(c),
    abrir: (fn, tk) => { if (tk && mandaGrupo(tk)) return; if (tk) state.tk = normTicker(tk); const f = FN_ALIASES[String(fn || '').toUpperCase()] || String(fn || '').toUpperCase(); if (FN_SET.has(f)) state.fn = f; syncUrl(); loadCurrentView(); },
    recarregar: (force = false) => loadCurrentView(force),
    funcoes: () => [...EXT_FNS.values()]
  };
  function registerExtFn(def) {
    if (!def || !/^[A-Z0-9]{1,8}$/.test(String(def.fn || '')) || typeof def.render !== 'function') return false;
    EXT_FNS.set(def.fn, def);
    FN_SET.add(def.fn); delete FN_ALIASES[def.fn]; // v1730: comando próprio vale mais que apelido antigo (GC, WIRP)
    for (const a of def.aliases || []) if (/^[A-Z0-9]{2,12}$/.test(a) && !FN_SET.has(a) && !FN_ALIASES[a]) FN_ALIASES[a] = def.fn;
    if (def.titulo && !SUGGESTIONS.some(([k]) => k === def.fn)) SUGGESTIONS.push([def.fn, def.titulo]);
    return true;
  }
  function extClick(t) {
    const def = EXT_FNS.get(state.fn);
    try { if (def?.click && def.click(extApi, t) === true) return true; } catch {}
    const ab = t.closest('[data-x-fn]');
    if (ab) { extApi.abrir(ab.dataset.xFn, ab.dataset.xTk || null); return true; }
    return false;
  }

  /* ---------- Parser de Comandos Bloomberg ---------- */
  const FN_SET = new Set(['GIP', 'HS', 'LAUNCHPAD', 'WEI', 'CMDS', 'WCRS', 'WB', 'CRIPTO', 'MAPA', 'COPOM', 'NEWS', 'ECO', 'PULSO', 'FLUXO', 'GEX', 'FICHA', 'BIBLIOTECA', 'REL', 'HIST', 'CEN', 'PESQ', 'MOST', 'IMAP', 'ECST', 'ADR', 'OMON', 'EQS', 'FII', 'EVTS']);
  const FN_ALIASES = { TOP: 'NEWS', CRYPTO: 'CRIPTO', CRIPTOS: 'CRIPTO', WMAP: 'MAPA', MAP: 'MAPA', WIRP: 'COPOM', DIFUT: 'COPOM', GC: 'COPOM', GLCO: 'CMDS', FX: 'WCRS', G: 'GIP', GP: 'GIP', BIB: 'BIBLIOTECA', ESTRATEGIAS: 'BIBLIOTECA', RELACOES: 'REL', CENARIOS: 'CEN', PESQUISA: 'PESQ', HISTORICO: 'HIST', VANNA: 'GEX', CHARM: 'GEX', '0DTE': 'GEX', DEALER: 'GEX', MOV: 'MOST', ALTAS: 'MOST', BAIXAS: 'MOST', HEAT: 'IMAP', CALOR: 'IMAP', ECON: 'ECST', MACRO: 'ECST', ADRS: 'ADR', CORR: 'REL', CORRELACAO: 'REL', OPCOES: 'OMON', OPC: 'OMON', SCREENER: 'EQS', FILTRO: 'EQS', FIIS: 'FII', EVENTOS: 'EVTS', RESULTADOS: 'EVTS', CVM: 'EVTS' };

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
      if (state.fn === 'GIP' || state.fn === 'FICHA' || state.fn === 'OMON' || EXT_FNS.get(state.fn)?.tk) p.set('tk', state.tk);
      if (state.fn === 'BIBLIOTECA') p.set('est', state.bibId);
      if (state.fn === 'HS') { p.set('a', state.hsA); p.set('b', state.hsB); p.set('op', state.hsOp); }
      if (PANE) { root.frameElement?.__mudou?.(p.toString(), state.fn, state.tk); p.set('pane', '1'); p.set('embed', '1'); }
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
    /* v1805: o Pulso manda os nomes do app (dolar_sobe…); sem a tradução o CEN abria sempre o 1º cenário (juros americanos). */
    if (params.cen) { const ck = String(params.cen).toLowerCase(); state.cenKey = CEN_DO_APP[ck] || ck; }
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
    if (extClick(t)) return;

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
    if (openTk && mandaGrupo(openTk.dataset.openTk)) return;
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
    if (t.closest('[data-toggle-ev]')) {
      state.showEvents = !state.showEvents;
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
    const cmdsSazBtn = t.closest('[data-cmds-saz]');
    if (cmdsSazBtn) {
      state.cmdsSazId = cmdsSazBtn.dataset.cmdsSaz;
      renderWorkspace();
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
    if (fichaTk && mandaGrupo(fichaTk.dataset.fichaTk)) return;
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
    const omonTk = t.closest('[data-open-omon]');
    if (omonTk) { state.tk = normTicker(omonTk.dataset.openOmon); state.omonVenc = null; state.fn = 'OMON'; syncUrl(); loadCurrentView(); return; }
    const omonV = t.closest('[data-omon-venc]');
    if (omonV) { state.omonVenc = omonV.dataset.omonVenc; renderWorkspace(); return; }
    const eqsP = t.closest('[data-eqs-preset]');
    if (eqsP) { state.eqsPreset = eqsP.dataset.eqsPreset; renderWorkspace(); return; }
    const fiiT = t.closest('[data-fii-tipo]');
    if (fiiT) { state.fiiTipo = fiiT.dataset.fiiTipo; renderWorkspace(); return; }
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
    const bibAba = t.closest('[data-bib-aba]');
    if (bibAba) {
      // v1637: troca de aba da Biblioteca (Estratégias, Valuation, Qualidade, Seleção).
      const aba = bibAba.dataset.bibAba;
      const fund = root.DiarioBibliotecaFundamentos;
      state.bibAba = aba;
      state.bibFilter = '';
      state.bibId = aba === 'estrategias' ? 'fibo' : (fund?.list?.(aba)?.[0]?.id || 'fibo');
      syncUrl();
      renderWorkspace();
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
      const fundIt = root.DiarioBibliotecaFundamentos?.get?.(state.bibId);
      if (fundIt) {
        const md = root.DiarioBibliotecaFundamentos.exportMarkdown(fundIt);
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url; a.download = 'biblioteca-' + fundIt.id + '.md';
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        return;
      }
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
    ['BIBLIOTECA', 'Biblioteca: 14 estratégias, fórmulas fundamentalistas e seleção dos ativos'],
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
    ['DXY', 'Índice do dólar (DXY)'],
    ['US10Y - US02Y HS', 'Spread Treasury 10A vs 2A'],
    ['IBOV / USDBRL HS', 'Ibovespa Dolarizado']
  ];

  function showSug() {
    if (!cmdInput || !cmdSug) return;
    const q = cmdInput.value.trim().toUpperCase();
    const hits = SUGGESTIONS.filter(([k, d]) => !q || k.includes(q) || d.toUpperCase().includes(q)).sort((a, b) => (b[0] === q) - (a[0] === q) || b[0].startsWith(q) - a[0].startsWith(q)).slice(0, 10);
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
  // v1805: o navegador quase sempre ignora o foco na outra janela (opener.focus) e o botão parecia morto.
  // Tenta a janela do Diário; se esta continuar com o foco, abre o app aqui mesmo.
  doc.getElementById('bbg-back-diario')?.addEventListener('click', () => voltarAoDiario());
  function voltarAoDiario() {
    const ir = () => root.location.assign('./index.html');
    let op = null;
    try { op = root.opener && !root.opener.closed ? root.opener : null; } catch { op = null; }
    if (!op) { ir(); return; }
    try { op.focus(); } catch { ir(); return; }
    setTimeout(() => { try { if (doc.hasFocus()) ir(); } catch { ir(); } }, 250);
  }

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
  if (!PANE) try {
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
  try { if (!PANE && root.parent && root.parent !== root) root.parent.postMessage({ type: 'dt1575:request-sync' }, root.location.origin); } catch {}
  try { if (bridgeBc) bridgeBc.postMessage({ type: 'dt1575:request-sync' }); } catch {}

  // v1644: registra as funções externas carregadas antes deste arquivo e aceita as que vierem depois.
  root.DiarioTerminalProExt = Object.freeze({ register: (d) => registerExtFn(d), api: extApi });
  for (const d of (Array.isArray(root.__dtProExtFila) ? root.__dtProExtFila.splice(0) : [])) registerExtFn(d);

  // Boot inicial via query string
  const qs = new URLSearchParams(root.location.search);
  const isEmbedded = qs.get('embed') === '1' || (() => { try { return root.self !== root.top; } catch { return true; } })();
  if (isEmbedded) {
    doc.body?.classList?.add('bbg-embedded'); if (PANE) doc.body?.classList?.add('bbg-pane');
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

  root.DiarioTerminalProApp = Object.freeze({ VERSION: 'v1584', execCommand, applyParams, state, usaTk });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
