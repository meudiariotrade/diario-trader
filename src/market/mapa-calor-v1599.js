/* v1599 — Mapa de Calor Setorial Ao Vivo (Mercado > 1ª aba, antes de Cotações).
 * Cotações em tempo real em cascata limpa:
 *   1) Profit (ponte local) para B3
 *   2) Binance WebSocket público + REST 24h para Cripto
 *   3) Finnhub WS cache para EUA
 *   4) Worker Cloudflare (/v1/macro + /v1/cotacoes-ativos) + CQ.d + DiarioMarketData
 *   5) Alternância opcional para widget TradingView Heatmap
 * Mobile edge-to-edge sem caixas aninhadas; Desktop (>=1024px) em mosaico multi-coluna.
 * Zero Supabase. Nenhum preço fabricado.
 */
;(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioMapaCalor) return;

  const WORKER_BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const BINANCE_WS = 'wss://stream.binance.com:9443/stream?streams=';
  const BINANCE_REST = 'https://api.binance.com/api/v3/ticker/24hr?symbols=';

  const SETORES = [
    // B3 Brasil
    {
      id: 'b3-bancos', market: 'BR', label: 'B3 · BANCOS',
      ativos: [
        { tk: 'ITUB4', nome: 'Itaú Unibanco', w: 26 },
        { tk: 'BBAS3', nome: 'Banco do Brasil', w: 19 },
        { tk: 'BBDC4', nome: 'Bradesco', w: 17 },
        { tk: 'BPAC11', nome: 'BTG Pactual', w: 16 },
        { tk: 'ITSA4', nome: 'Itaúsa', w: 12 },
        { tk: 'SANB11', nome: 'Santander BR', w: 10 },
      ],
    },
    {
      id: 'b3-petroleo', market: 'BR', label: 'B3 · PETRÓLEO & GÁS',
      ativos: [
        { tk: 'PETR4', nome: 'Petrobras PN', w: 34 },
        { tk: 'PETR3', nome: 'Petrobras ON', w: 22 },
        { tk: 'PRIO3', nome: 'PRIO', w: 15 },
        { tk: 'VBBR3', nome: 'Vibra', w: 11 },
        { tk: 'UGPA3', nome: 'Ultrapar', w: 10 },
        { tk: 'CSAN3', nome: 'Cosan', w: 8 },
      ],
    },
    {
      id: 'b3-mineracao', market: 'BR', label: 'B3 · MINERAÇÃO & SIDER.',
      ativos: [
        { tk: 'VALE3', nome: 'Vale', w: 38 },
        { tk: 'GGBR4', nome: 'Gerdau', w: 18 },
        { tk: 'CSNA3', nome: 'CSN', w: 13 },
        { tk: 'CMIN3', nome: 'CSN Mineração', w: 12 },
        { tk: 'GOAU4', nome: 'Metal. Gerdau', w: 10 },
        { tk: 'USIM5', nome: 'Usiminas', w: 9 },
      ],
    },
    {
      id: 'b3-energia', market: 'BR', label: 'B3 · ENERGIA & SANEAM.',
      ativos: [
        { tk: 'ELET3', nome: 'Eletrobras', w: 24 },
        { tk: 'EQTL3', nome: 'Equatorial', w: 18 },
        { tk: 'SBSP3', nome: 'Sabesp', w: 17 },
        { tk: 'ENEV3', nome: 'Eneva', w: 12 },
        { tk: 'CPLE6', nome: 'Copel', w: 11 },
        { tk: 'CMIG4', nome: 'Cemig', w: 10 },
        { tk: 'TAEE11', nome: 'Taesa', w: 8 },
      ],
    },
    {
      id: 'b3-consumo', market: 'BR', label: 'B3 · CONSUMO & VAREJO',
      ativos: [
        { tk: 'ABEV3', nome: 'Ambev', w: 26 },
        { tk: 'RADL3', nome: 'Raia Drogasil', w: 18 },
        { tk: 'ASAI3', nome: 'Assaí', w: 15 },
        { tk: 'LREN3', nome: 'Lojas Renner', w: 15 },
        { tk: 'SMFT3', nome: 'Smart Fit', w: 14 },
        { tk: 'MGLU3', nome: 'Magalu', w: 12 },
      ],
    },
    {
      id: 'b3-industria', market: 'BR', label: 'B3 · INDÚSTRIA & FIN.',
      ativos: [
        { tk: 'WEGE3', nome: 'WEG', w: 26 },
        { tk: 'EMBR3', nome: 'Embraer', w: 18 },
        { tk: 'SUZB3', nome: 'Suzano', w: 17 },
        { tk: 'B3SA3', nome: 'B3', w: 15 },
        { tk: 'RENT3', nome: 'Localiza', w: 13 },
        { tk: 'RDOR3', nome: "Rede D'Or", w: 11 },
      ],
    },
    // EUA Wall Street
    {
      id: 'us-bigtech', market: 'US', label: 'EUA · BIG TECH & IA',
      ativos: [
        { tk: 'NVDA', nome: 'NVIDIA', w: 22 },
        { tk: 'AAPL', nome: 'Apple', w: 21 },
        { tk: 'MSFT', nome: 'Microsoft', w: 20 },
        { tk: 'AMZN', nome: 'Amazon', w: 16 },
        { tk: 'META', nome: 'Meta', w: 14 },
        { tk: 'GOOGL', nome: 'Alphabet', w: 15 },
        { tk: 'AVGO', nome: 'Broadcom', w: 12 },
        { tk: 'ORCL', nome: 'Oracle', w: 10 },
      ],
    },
    {
      id: 'us-semi', market: 'US', label: 'EUA · SEMICOND. & CLOUD',
      ativos: [
        { tk: 'TSM', nome: 'TSMC', w: 24 },
        { tk: 'AMD', nome: 'AMD', w: 18 },
        { tk: 'NFLX', nome: 'Netflix', w: 17 },
        { tk: 'PLTR', nome: 'Palantir', w: 15 },
        { tk: 'CRM', nome: 'Salesforce', w: 14 },
        { tk: 'INTC', nome: 'Intel', w: 12 },
      ],
    },
    {
      id: 'us-consumo', market: 'US', label: 'EUA · CONSUMO & AUTO',
      ativos: [
        { tk: 'TSLA', nome: 'Tesla', w: 28 },
        { tk: 'WMT', nome: 'Walmart', w: 22 },
        { tk: 'COST', nome: 'Costco', w: 19 },
        { tk: 'HD', nome: 'Home Depot', w: 17 },
        { tk: 'MCD', nome: "McDonald's", w: 14 },
      ],
    },
    {
      id: 'us-saude', market: 'US', label: 'EUA · SAÚDE & FARMA',
      ativos: [
        { tk: 'LLY', nome: 'Eli Lilly', w: 28 },
        { tk: 'UNH', nome: 'UnitedHealth', w: 22 },
        { tk: 'JNJ', nome: 'Johnson & J.', w: 19 },
        { tk: 'ABBV', nome: 'AbbVie', w: 17 },
        { tk: 'MRK', nome: 'Merck', w: 14 },
      ],
    },
    {
      id: 'us-fin', market: 'US', label: 'EUA · FINANCEIRO',
      ativos: [
        { tk: 'JPM', nome: 'JPMorgan', w: 28 },
        { tk: 'V', nome: 'Visa', w: 22 },
        { tk: 'MA', nome: 'Mastercard', w: 19 },
        { tk: 'BAC', nome: 'Bank of America', w: 17 },
        { tk: 'GS', nome: 'Goldman Sachs', w: 14 },
      ],
    },
    {
      id: 'us-energia', market: 'US', label: 'EUA · ENERGIA & INDÚST.',
      ativos: [
        { tk: 'XOM', nome: 'ExxonMobil', w: 30 },
        { tk: 'CVX', nome: 'Chevron', w: 24 },
        { tk: 'CAT', nome: 'Caterpillar', w: 24 },
        { tk: 'GE', nome: 'GE Aerospace', w: 22 },
      ],
    },
    // Cripto 24h (Binance Spot USDT)
    {
      id: 'cr-majors', market: 'CRYPTO', label: 'CRIPTO · MAJORS 24H',
      ativos: [
        { tk: 'BTC', pair: 'BTCUSDT', nome: 'Bitcoin', w: 32 },
        { tk: 'ETH', pair: 'ETHUSDT', nome: 'Ethereum', w: 22 },
        { tk: 'SOL', pair: 'SOLUSDT', nome: 'Solana', w: 15 },
        { tk: 'BNB', pair: 'BNBUSDT', nome: 'BNB', w: 12 },
        { tk: 'XRP', pair: 'XRPUSDT', nome: 'XRP', w: 10 },
        { tk: 'ADA', pair: 'ADAUSDT', nome: 'Cardano', w: 9 },
      ],
    },
    {
      id: 'cr-defi', market: 'CRYPTO', label: 'CRIPTO · DEFI & ORÁCULOS',
      ativos: [
        { tk: 'LINK', pair: 'LINKUSDT', nome: 'Chainlink', w: 24 },
        { tk: 'AAVE', pair: 'AAVEUSDT', nome: 'Aave', w: 20 },
        { tk: 'UNI', pair: 'UNIUSDT', nome: 'Uniswap', w: 16 },
        { tk: 'ENA', pair: 'ENAUSDT', nome: 'Ethena', w: 14 },
        { tk: 'PENDLE', pair: 'PENDLEUSDT', nome: 'Pendle', w: 13 },
        { tk: 'LDO', pair: 'LDOUSDT', nome: 'Lido', w: 13 },
      ],
    },
    {
      id: 'cr-l1', market: 'CRYPTO', label: 'CRIPTO · ALTA BETA & L1',
      ativos: [
        { tk: 'DOGE', pair: 'DOGEUSDT', nome: 'Dogecoin', w: 22 },
        { tk: 'SUI', pair: 'SUIUSDT', nome: 'Sui', w: 20 },
        { tk: 'AVAX', pair: 'AVAXUSDT', nome: 'Avalanche', w: 18 },
        { tk: 'NEAR', pair: 'NEARUSDT', nome: 'Near', w: 15 },
        { tk: 'ONDO', pair: 'ONDOUSDT', nome: 'Ondo', w: 13 },
        { tk: 'PEPE', pair: 'PEPEUSDT', nome: 'Pepe', w: 12 },
      ],
    },
  ];

  const ALL_CRYPTO_PAIRS = SETORES.filter(s => s.market === 'CRYPTO')
    .flatMap(s => s.ativos.map(a => a.pair))
    .filter(Boolean);

  const st = {
    filtro: 'ALL', // ALL | BR | US | CRYPTO
    modoTV: false,
    quotes: new Map(), // tk -> { px, chg, src, ts, dir }
    fontesAtivas: new Set(),
    ws: null,
    timer: null,
    lastFetch: 0,
    busy: false,
    cssInjetado: false,
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const num = v => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };
  const fmtChg = v => {
    if (!Number.isFinite(v)) return '—';
    const s = v > 0 ? '+' : v < 0 ? '−' : '';
    return s + Math.abs(v).toFixed(2).replace('.', ',') + '%';
  };
  const fmtPx = (v, mkt) => {
    if (!Number.isFinite(v) || v <= 0) return '';
    const dec = mkt === 'CRYPTO' ? (v < 0.01 ? 6 : v < 2 ? 4 : 2) : 2;
    const pre = mkt === 'BR' ? 'R$ ' : '$';
    return pre + v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };

  function corTile(chg, mkt) {
    if (!Number.isFinite(chg)) return { bg: '#1a2230', fg: '#9aa7b8', bd: 'rgba(148,163,184,.18)' };
    const cap = mkt === 'CRYPTO' ? 6 : 3.5;
    const t = Math.max(-1, Math.min(1, chg / cap));
    if (Math.abs(chg) < 0.08) return { bg: '#262f3f', fg: '#e2e8f0', bd: 'rgba(148,163,184,.22)' };
    if (t > 0) {
      const a = 0.24 + t * 0.62;
      return {
        bg: `rgba(16, 185, 129, ${a.toFixed(2)})`,
        fg: t > 0.45 ? '#ecfdf5' : '#d1fae5',
        bd: `rgba(52, 211, 153, ${(0.28 + t * 0.4).toFixed(2)})`,
      };
    }
    const a = 0.24 + Math.abs(t) * 0.62;
    return {
      bg: `rgba(239, 68, 68, ${a.toFixed(2)})`,
      fg: Math.abs(t) > 0.45 ? '#fef2f2' : '#fee2e2',
      bd: `rgba(248, 113, 113, ${(0.28 + Math.abs(t) * 0.4).toFixed(2)})`,
    };
  }

  function setQuote(tk, px, chg, src) {
    const key = String(tk || '').toUpperCase().replace(/USDT$/, '');
    if (!key) return false;
    const prev = st.quotes.get(key);
    const p = num(px);
    const c = num(chg);
    if (p === null && c === null) return false;
    let dir = 0;
    if (prev && p !== null && prev.px !== null && p !== prev.px) dir = p > prev.px ? 1 : -1;
    else if (prev && c !== null && prev.chg !== null && c !== prev.chg) dir = c > prev.chg ? 1 : -1;
    st.quotes.set(key, {
      px: p !== null ? p : (prev?.px ?? null),
      chg: c !== null ? c : (prev?.chg ?? null),
      src: src || prev?.src || 'Worker',
      ts: Date.now(),
      dir,
    });
    if (src) st.fontesAtivas.add(src);
    return dir !== 0 || !prev;
  }

  /* 1. Coleta síncrona dos caches locais em tempo real (Profit, Finnhub, Binance WS, CQ.d, DiarioMarketData) */
  function lerCachesLocais() {
    let mudou = false;
    // a) Profit (Ponte local B3)
    try {
      const pfSources = [];
      if (typeof root.CQ === 'object' && root.CQ?.pf) pfSources.push(root.CQ.pf);
      if (root.TRM?.TR?.profit) pfSources.push(root.TRM.TR.profit);
      for (const bag of pfSources) {
        for (const [k, row] of Object.entries(bag)) {
          if (!row || String(k).startsWith('@')) continue;
          const tk = String(row.tk || row.ticker || k).toUpperCase();
          const px = num(row.px ?? row.ult);
          let d1 = num(row.d1 ?? row.var);
          if (d1 === null && px > 0 && num(row.fec) > 0) d1 = (px / num(row.fec) - 1) * 100;
          if (px > 0 || d1 !== null) {
            if (setQuote(tk, px, d1, 'Profit')) mudou = true;
          }
        }
      }
      if (typeof root.TRM?.profitDe === 'function') {
        for (const s of SETORES) {
          if (s.market !== 'BR') continue;
          for (const a of s.ativos) {
            const row = root.TRM.profitDe(a.tk);
            if (!row) continue;
            const px = num(row.px ?? row.ult);
            let d1 = num(row.d1 ?? row.var);
            if (d1 === null && px > 0 && num(row.fec) > 0) d1 = (px / num(row.fec) - 1) * 100;
            if (px > 0 || d1 !== null) {
              if (setQuote(a.tk, px, d1, 'Profit')) mudou = true;
            }
          }
        }
      }
    } catch {}

    // b) Finnhub WS cache (EUA)
    try {
      const pxMap = root.TRM?.TR?.px || {};
      for (const s of SETORES) {
        if (s.market !== 'US') continue;
        for (const a of s.ativos) {
          const fh = pxMap['FH:' + a.tk] || root.DiarioFinnhubAnalises?.get?.(a.tk);
          if (!fh) continue;
          const px = num(fh.price ?? fh.px ?? fh.ult ?? fh.c);
          const prev = st.quotes.get(a.tk);
          let d1 = num(fh.change_pct ?? fh.d1 ?? fh.var);
          if (d1 === null && px > 0 && prev?.px > 0 && prev?.chg !== null) {
            const openEst = prev.px / (1 + prev.chg / 100);
            if (openEst > 0) d1 = (px / openEst - 1) * 100;
          }
          if (px > 0) {
            if (setQuote(a.tk, px, d1, 'Finnhub')) mudou = true;
          }
        }
      }
    } catch {}

    // c) Caches já carregados em CQ.d (Cotações B3, EUA, Cripto)
    try {
      const d = root.CQ?.d || {};
      for (const bag of Object.values(d)) {
        const itens = Array.isArray(bag?.itens) ? bag.itens : [];
        for (const it of itens) {
          const tk = String(it?.c || it?.tk || it?.ticker || '').toUpperCase().replace(/\.SA$/, '').replace(/-USD$/, '');
          if (!tk) continue;
          const px = num(it.px ?? it.ult ?? it.p);
          const d1 = num(it.d1 ?? it.var ?? it.chg);
          if ((px > 0 || d1 !== null) && !st.quotes.has(tk)) {
            if (setQuote(tk, px, d1, 'Worker')) mudou = true;
          }
        }
      }
    } catch {}

    // d) DiarioMarketData / TapeLiveQuote
    try {
      const md = root.DiarioMarketData;
      if (md && typeof md.get === 'function') {
        for (const s of SETORES) {
          for (const a of s.ativos) {
            const k = s.market === 'CRYPTO' ? a.tk + '-USD' : a.tk;
            const q = md.get(k) || md.get(a.tk);
            if (q && (num(q.px) > 0 || num(q.d1 ?? q.chg) !== null)) {
              if (!st.quotes.has(a.tk) || st.quotes.get(a.tk).src === 'Worker') {
                if (setQuote(a.tk, q.px, q.d1 ?? q.chg, q.fonte || 'Worker')) mudou = true;
              }
            }
          }
        }
      }
    } catch {}

    return mudou;
  }

  /* 2. Fetch Worker (B3 + EUA) + Binance REST 24h (Cripto) */
  async function carregarRemoto(forca) {
    if (st.busy) return;
    if (!forca && Date.now() - st.lastFetch < 25000) return;
    st.busy = true;
    st.lastFetch = Date.now();
    try {
      const brTks = SETORES.filter(s => s.market === 'BR').flatMap(s => s.ativos.map(a => a.tk));
      const usTks = SETORES.filter(s => s.market === 'US').flatMap(s => s.ativos.map(a => a.tk));
      const reqs = [
        fetch(`${WORKER_BASE}/v1/macro?aba=br`, { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`${WORKER_BASE}/v1/macro?aba=us`, { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`${WORKER_BASE}/v1/cotacoes-ativos?tickers=${encodeURIComponent([...brTks, ...usTks].join(','))}`, { credentials: 'omit', signal: AbortSignal.timeout(8500) }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(BINANCE_REST + encodeURIComponent(JSON.stringify(ALL_CRYPTO_PAIRS)), { credentials: 'omit', signal: AbortSignal.timeout(7000) }).then(r => r.ok ? r.json() : null).catch(() => null),
      ];
      const [mBr, mUs, cotAtivos, binArr] = await Promise.all(reqs);

      const ingerirLista = (lista, src) => {
        if (!Array.isArray(lista)) return;
        for (const it of lista) {
          const tk = String(it?.c || it?.tk || it?.ticker || it?.symbol || '').toUpperCase().replace(/\.SA$/, '').replace(/-USD$/, '');
          if (!tk) continue;
          const prev = st.quotes.get(tk);
          if (prev && prev.src === 'Profit' && Date.now() - prev.ts < 60000) continue;
          setQuote(tk, it.px ?? it.ult ?? it.p ?? it.price, it.d1 ?? it.var ?? it.chg ?? it.changePct, src);
        }
      };

      ingerirLista(mBr?.itens, 'Worker');
      ingerirLista(mUs?.itens, 'Worker');
      if (cotAtivos) {
        if (Array.isArray(cotAtivos.itens)) ingerirLista(cotAtivos.itens, 'Worker');
        else if (cotAtivos.cotacoes && typeof cotAtivos.cotacoes === 'object') {
          for (const [tk, v] of Object.entries(cotAtivos.cotacoes)) {
            const prev = st.quotes.get(tk.toUpperCase());
            if (prev && prev.src === 'Profit' && Date.now() - prev.ts < 60000) continue;
            setQuote(tk, v?.px ?? v?.ult ?? v?.p ?? v?.price, v?.d1 ?? v?.var ?? v?.chg ?? v?.changePct, 'Worker');
          }
        }
      }
      if (Array.isArray(binArr)) {
        for (const b of binArr) {
          if (!b?.symbol) continue;
          setQuote(b.symbol, b.lastPrice, b.priceChangePercent, 'Binance');
        }
      }
      lerCachesLocais();
      atualizarDOM();
    } finally {
      st.busy = false;
    }
  }

  /* 3. Binance WebSocket em tempo real (apenas enquanto a aba Mapa de Calor estiver visível) */
  function iniciarBinanceWS() {
    if (st.ws || typeof root.WebSocket !== 'function') return;
    try {
      const streams = ALL_CRYPTO_PAIRS.map(p => p.toLowerCase() + '@miniTicker').join('/');
      const ws = new root.WebSocket(BINANCE_WS + streams);
      st.ws = ws;
      ws.onmessage = ev => {
        if (st.ws !== ws || typeof ev?.data !== 'string') return;
        let msg = null;
        try { msg = JSON.parse(ev.data); } catch { return; }
        const d = msg?.data || msg;
        if (!d || d.e !== '24hrMiniTicker' || !d.s) return;
        const px = num(d.c), op = num(d.o);
        if (!(px > 0) || !(op > 0)) return;
        const chg = (px / op - 1) * 100;
        if (setQuote(d.s, px, chg, 'Binance')) {
          atualizarTileIncremental(d.s.replace(/USDT$/, ''));
        }
      };
      ws.onerror = () => {};
      ws.onclose = () => { if (st.ws === ws) st.ws = null; };
    } catch { st.ws = null; }
  }

  function pararStreams() {
    if (st.ws) {
      try { st.ws.close(); } catch {}
      st.ws = null;
    }
    if (st.timer) {
      clearInterval(st.timer);
      st.timer = null;
    }
  }

  function setoresVisiveis() {
    return st.filtro === 'ALL' ? SETORES : SETORES.filter(s => s.market === st.filtro);
  }

  function calcularAmplitude() {
    let alta = 0, baixa = 0, soma = 0, n = 0;
    for (const s of setoresVisiveis()) {
      for (const a of s.ativos) {
        const q = st.quotes.get(a.tk);
        if (!q || !Number.isFinite(q.chg)) continue;
        n++;
        soma += q.chg;
        if (q.chg > 0.05) alta++;
        else if (q.chg < -0.05) baixa++;
      }
    }
    const pctAlta = (alta + baixa) > 0 ? Math.round((alta / (alta + baixa)) * 100) : 0;
    const media = n > 0 ? soma / n : null;
    return { alta, baixa, n, pctAlta, media };
  }

  function injetarCSS() {
    if (st.cssInjetado || doc.getElementById('mc1599-css')) return;
    st.cssInjetado = true;
    const el = doc.createElement('style');
    el.id = 'mc1599-css';
    el.textContent = `
.mc1599{margin:0;padding:0;color:var(--tx,#e6edf3)}
.mc1599-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:8px 2px 6px;border-bottom:1px solid rgba(148,163,184,.14)}
.mc1599-amp{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;flex-wrap:wrap}
.mc1599-amp .up{color:#22c55e}.mc1599-amp .dn{color:#ef4444}.mc1599-amp .mut{color:var(--mut,#8b98a8);font-weight:500}
.mc1599-srcs{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.mc1599-src{font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:rgba(34,197,94,.12);color:#4ade80;border:1px solid rgba(34,197,94,.28);letter-spacing:.2px}
.mc1599-src.idle{background:rgba(148,163,184,.1);color:#94a3b8;border-color:rgba(148,163,184,.2)}
.mc1599-ctrl{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 0;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.mc1599-ctrl::-webkit-scrollbar{display:none}
.mc1599-pills{display:flex;align-items:center;gap:5px;flex-wrap:nowrap;flex-shrink:0}
.mc1599-pill{background:rgba(255,255,255,.04);color:var(--tx,#cbd5e1);border:1px solid rgba(148,163,184,.2);border-radius:999px;padding:5px 10px;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer}
.mc1599-pill.on{background:rgba(234,179,8,.16);color:#facc15;border-color:rgba(234,179,8,.65)}
.mc1599-acts{display:flex;align-items:center;gap:5px;flex-shrink:0}
.mc1599-btn{background:rgba(255,255,255,.05);color:var(--tx,#cbd5e1);border:1px solid rgba(148,163,184,.22);border-radius:8px;padding:5px 9px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer}
.mc1599-btn.on{border-color:#facc15;color:#facc15;background:rgba(234,179,8,.14)}
.mc1599-grid{display:grid;grid-template-columns:1fr;gap:8px;padding:4px 0 8px}
@media(min-width:640px){.mc1599-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}
@media(min-width:1024px){.mc1599-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}}
@media(min-width:1400px){.mc1599-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}}
.mc1599-sec{background:rgba(15,20,30,.55);border:1px solid rgba(148,163,184,.14);border-radius:10px;padding:6px}
.mc1599-shd{display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:800;letter-spacing:.5px;color:#94a3b8;padding:0 2px 5px;text-transform:uppercase}
.mc1599-tiles{display:flex;flex-wrap:wrap;gap:4px}
.mc1599-tile{flex:1 1 calc(33.33% - 4px);min-width:74px;min-height:54px;border-radius:7px;padding:6px 5px;border:1px solid transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;cursor:pointer;transition:transform .12s ease,filter .18s ease;position:relative;overflow:hidden}
.mc1599-tile.lg{flex:1 1 calc(48% - 4px);min-height:62px}
.mc1599-tile:active{transform:scale(.97)}
.mc1599-tile:hover{filter:brightness(1.12)}
.mc1599-tk{font-size:12px;font-weight:800;letter-spacing:.2px;line-height:1.15}
.mc1599-chg{font-size:11px;font-weight:700;margin-top:2px;line-height:1.1}
.mc1599-px{font-size:9.5px;opacity:.82;margin-top:1px;line-height:1.1}
.mc1599-tile.flash-up{box-shadow:0 0 0 2px rgba(74,222,128,.85) inset}
.mc1599-tile.flash-dn{box-shadow:0 0 0 2px rgba(248,113,113,.85) inset}
.mc1599-leg{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 2px 2px;font-size:10.5px;color:var(--mut,#8b98a8)}
.mc1599-scale{flex:1;height:5px;border-radius:999px;background:linear-gradient(90deg,#dc2626 0%,#7f1d1d 35%,#334155 50%,#14532d 65%,#16a34a 100%)}
.mc1599-tv{min-height:540px;border-radius:10px;overflow:hidden;border:1px solid rgba(148,163,184,.16);margin-top:6px}
@media(max-width:639px){
  .mc1599-sec{border-radius:8px;padding:5px;border-left:0;border-right:0;border-radius:0;background:transparent}
  .mc1599-grid{gap:4px}
  .mc1599-tile{min-height:48px;padding:5px 3px}
  .mc1599-tile.lg{min-height:54px}
}
`;
    doc.head.appendChild(el);
  }

  function renderHtml() {
    injetarCSS();
    const amp = calcularAmplitude();
    const mediaCls = amp.media > 0 ? 'up' : amp.media < 0 ? 'dn' : 'mut';
    const srcs = ['Profit', 'Binance', 'Finnhub', 'Worker'].map(s => {
      const ok = st.fontesAtivas.has(s);
      return `<span class="mc1599-src${ok ? '' : ' idle'}">${ok ? '● ' : ''}${s}</span>`;
    }).join('');

    const filtros = [
      ['ALL', 'Todos'],
      ['BR', 'B3 Brasil'],
      ['US', 'EUA · Wall St'],
      ['CRYPTO', 'Cripto 24h'],
    ].map(([id, rot]) => `<button type="button" class="mc1599-pill${st.filtro === id ? ' on' : ''}" data-mc-flt="${id}">${rot}</button>`).join('');

    const corpo = st.modoTV
      ? `<div class="mc1599-tv" id="mc1599-tv-slot"></div>`
      : `<div class="mc1599-grid">${setoresVisiveis().map(sec => {
          const medSec = (() => {
            let s = 0, c = 0;
            for (const a of sec.ativos) {
              const q = st.quotes.get(a.tk);
              if (q && Number.isFinite(q.chg)) { s += q.chg; c++; }
            }
            return c ? s / c : null;
          })();
          const sCls = medSec > 0 ? 'color:#4ade80' : medSec < 0 ? 'color:#f87171' : '';
          return `<section class="mc1599-sec" data-mc-sec="${sec.id}">
            <div class="mc1599-shd"><span>${esc(sec.label)}</span><span style="${sCls}">${fmtChg(medSec)}</span></div>
            <div class="mc1599-tiles">${sec.ativos.map((a, idx) => {
              const q = st.quotes.get(a.tk);
              const cor = corTile(q?.chg, sec.market);
              const lg = idx < 2 && a.w >= 22 ? ' lg' : '';
              const title = `${a.nome} (${a.tk})${q?.px ? ' · ' + fmtPx(q.px, sec.market) : ''}${q?.src ? ' · ' + q.src : ''}`;
              return `<button type="button" class="mc1599-tile${lg}" data-mc-tk="${esc(a.tk)}" data-mc-mkt="${sec.market}" title="${esc(title)}" style="background:${cor.bg};color:${cor.fg};border-color:${cor.bd}">
                <span class="mc1599-tk">${esc(a.tk)}</span>
                <span class="mc1599-chg">${fmtChg(q?.chg)}</span>
                <span class="mc1599-px">${q?.px ? esc(fmtPx(q.px, sec.market)) : ''}</span>
              </button>`;
            }).join('')}</div>
          </section>`;
        }).join('')}</div>
        <div class="mc1599-leg"><span>−3%</span><div class="mc1599-scale"></div><span>+3%</span></div>
        <div class="sm mut" style="text-align:center;font-size:11px;padding:4px 0 8px">Toque em qualquer bloco para abrir a Ficha do ativo · Tempo real via Profit, Binance, Finnhub e Worker.</div>`;

    return `<div class="mc1599" id="mc1599-root">
      <div class="mc1599-bar">
        <div class="mc1599-amp">
          <span>Amplitude: <b class="up">${amp.alta} ▲</b> / <b class="dn">${amp.baixa} ▼</b>${amp.n ? ` <span class="mut">(${amp.pctAlta}% alta)</span>` : ''}</span>
          <span>Média: <b class="${mediaCls}">${fmtChg(amp.media)}</b></span>
        </div>
        <div class="mc1599-srcs">${srcs}</div>
      </div>
      <div class="mc1599-ctrl">
        <div class="mc1599-pills">${filtros}</div>
        <div class="mc1599-acts">
          <button type="button" class="mc1599-btn${st.modoTV ? ' on' : ''}" data-mc-tv title="Alternar mapa TradingView">TV</button>
          <button type="button" class="mc1599-btn" data-mc-rf title="Atualizar agora">↻</button>
          <button type="button" class="mc1599-btn" data-mc-print title="Baixar Print PNG">Print</button>
        </div>
      </div>
      ${corpo}
    </div>`;
  }

  function atualizarDOM() {
    const el = doc.getElementById('mc1599-root');
    if (!el) return;
    const tmp = doc.createElement('div');
    tmp.innerHTML = renderHtml();
    const novo = tmp.firstElementChild;
    if (novo) el.replaceWith(novo);
    if (st.modoTV) montarWidgetTV();
  }

  function atualizarTileIncremental(tk) {
    const tile = doc.querySelector(`#mc1599-root .mc1599-tile[data-mc-tk="${tk}"]`);
    if (!tile) return;
    const q = st.quotes.get(tk);
    if (!q) return;
    const mkt = tile.dataset.mcMkt || 'CRYPTO';
    const cor = corTile(q.chg, mkt);
    tile.style.background = cor.bg;
    tile.style.color = cor.fg;
    tile.style.borderColor = cor.bd;
    const chgEl = tile.querySelector('.mc1599-chg');
    const pxEl = tile.querySelector('.mc1599-px');
    if (chgEl) chgEl.textContent = fmtChg(q.chg);
    if (pxEl) pxEl.textContent = q.px ? fmtPx(q.px, mkt) : '';
    if (q.dir !== 0) {
      const cls = q.dir > 0 ? 'flash-up' : 'flash-dn';
      tile.classList.remove('flash-up', 'flash-dn');
      void tile.offsetWidth;
      tile.classList.add(cls);
      setTimeout(() => tile.classList.remove(cls), 650);
    }
  }

  function montarWidgetTV() {
    const slot = doc.getElementById('mc1599-tv-slot');
    if (!slot) return;
    slot.innerHTML = '<div class="tradingview-widget-container" style="height:540px;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>';
    const sc = doc.createElement('script');
    const isCripto = st.filtro === 'CRYPTO';
    sc.src = isCripto
      ? 'https://s3.tradingview.com/external-embedding/embed-widget-crypto-coins-heatmap.js'
      : 'https://s3.tradingview.com/external-embedding/embed-widget-stock-heatmap.js';
    sc.async = true;
    sc.innerHTML = JSON.stringify({
      dataSource: isCripto ? 'Crypto' : (st.filtro === 'BR' ? 'IBOV' : 'SPX500'),
      blockSize: 'market_cap_basic',
      blockColor: 'change',
      grouping: 'sector',
      locale: 'br',
      colorTheme: 'dark',
      hasTopBar: false,
      isZoomEnabled: true,
      hasSymbolTooltip: true,
      width: '100%',
      height: 540,
    });
    slot.firstChild.appendChild(sc);
  }

  function exportarPrintPNG() {
    try {
      const canvas = doc.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 760;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const amp = calcularAmplitude();
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('DIÁRIO DE TRADER · MAPA DE CALOR SETORIAL', 28, 42);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 15px system-ui, sans-serif';
      const dt = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      ctx.fillText(`Amplitude: ${amp.alta} ▲ / ${amp.baixa} ▼ (${amp.pctAlta}% alta) · Média ${fmtChg(amp.media)} · ${dt} BRT`, 28, 68);

      const secs = setoresVisiveis().slice(0, 12);
      const cols = secs.length <= 4 ? 2 : 4;
      const rows = Math.ceil(secs.length / cols);
      const pad = 16, startY = 88;
      const cw = (canvas.width - pad * (cols + 1)) / cols;
      const ch = (canvas.height - startY - pad * (rows + 1)) / rows;

      secs.forEach((sec, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x = pad + col * (cw + pad), y = startY + row * (ch + pad);
        ctx.fillStyle = '#131822';
        ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.strokeRect(x, y, cw, ch);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText(sec.label, x + 8, y + 18);

        const ativos = sec.ativos.slice(0, 6);
        const tCols = 3, tRows = Math.ceil(ativos.length / tCols);
        const tw = (cw - 16 - (tCols - 1) * 4) / tCols;
        const th = (ch - 32 - (tRows - 1) * 4) / tRows;
        ativos.forEach((a, j) => {
          const tc = j % tCols, tr = Math.floor(j / tCols);
          const tx = x + 8 + tc * (tw + 4), ty = y + 26 + tr * (th + 4);
          const q = st.quotes.get(a.tk);
          const cor = corTile(q?.chg, sec.market);
          ctx.fillStyle = cor.bg;
          ctx.fillRect(tx, ty, tw, th);
          ctx.fillStyle = cor.fg;
          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(a.tk, tx + tw / 2, ty + th / 2 - 2);
          ctx.font = '600 11px system-ui, sans-serif';
          ctx.fillText(fmtChg(q?.chg), tx + tw / 2, ty + th / 2 + 13);
          ctx.textAlign = 'left';
        });
      });

      canvas.toBlob(async blob => {
        if (!blob) return;
        const nome = `mapa-calor-diario-trader-${Date.now()}.png`;
        try {
          if (navigator.share && navigator.canShare) {
            const file = new File([blob], nome, { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: 'Mapa de Calor Setorial' });
              return;
            }
          }
        } catch {}
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = nome;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, 'image/png');
    } catch {}
  }

  function abrirAtivo(tk, mkt) {
    try {
      if (mkt === 'CRYPTO' && typeof root.DiarioAnalises?.abrirCripto === 'function') {
        root.DiarioAnalises.abrirCripto(tk);
        return;
      }
      if (mkt === 'US' && typeof root.DiarioAnalises?.abrirUs === 'function') {
        root.DiarioAnalises.abrirUs(tk);
        return;
      }
      if (typeof root.DiarioAnalises?.abrirAtivo === 'function') {
        root.DiarioAnalises.abrirAtivo(tk);
        return;
      }
      if (typeof root.irPara === 'function') {
        root.irPara('analises');
      }
    } catch {}
  }

  function view() {
    lerCachesLocais();
    return renderHtml();
  }

  function mount() {
    const ativo = doc.getElementById('mc1599-root');
    if (!ativo) {
      pararStreams();
      return;
    }
    lerCachesLocais();
    if (st.modoTV) montarWidgetTV();
    else {
      carregarRemoto(false);
      iniciarBinanceWS();
      if (!st.timer) {
        st.timer = setInterval(() => {
          if (doc.hidden || !doc.getElementById('mc1599-root')) {
            if (!doc.getElementById('mc1599-root')) pararStreams();
            return;
          }
          if (lerCachesLocais()) atualizarDOM();
          carregarRemoto(false);
        }, 12000);
      }
    }
  }

  doc.addEventListener('click', ev => {
    const rootEl = ev.target?.closest?.('#mc1599-root');
    if (!rootEl) return;
    const flt = ev.target.closest('[data-mc-flt]');
    if (flt) {
      st.filtro = flt.dataset.mcFlt || 'ALL';
      atualizarDOM();
      return;
    }
    const tv = ev.target.closest('[data-mc-tv]');
    if (tv) {
      st.modoTV = !st.modoTV;
      atualizarDOM();
      return;
    }
    const rf = ev.target.closest('[data-mc-rf]');
    if (rf) {
      lerCachesLocais();
      carregarRemoto(true);
      return;
    }
    const pr = ev.target.closest('[data-mc-print]');
    if (pr) {
      exportarPrintPNG();
      return;
    }
    const tile = ev.target.closest('[data-mc-tk]');
    if (tile) {
      abrirAtivo(tile.dataset.mcTk, tile.dataset.mcMkt);
    }
  });

  const aoRender = () => {
    setTimeout(mount, 0);
  };
  root.TraderUI?.onRender?.('mapa-calor-v1599', aoRender);
  doc.addEventListener('diario:render', aoRender);

  root.DiarioMapaCalor = Object.freeze({
    VERSION: 'v1599',
    SETORES,
    view,
    mount,
    pararStreams,
    lerCachesLocais,
    calcularAmplitude,
    corTile,
  });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
