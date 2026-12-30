/* v1599 — Mapa de Calor Setorial Ao Vivo (Mercado > 1ª aba, antes de Cotações).
 * ~196 ativos reais em 21 setores (B3 Brasil, EUA Wall Street e Cripto 24h) + descoberta dinâmica de caches vivos.
 * Cotações em tempo real em cascata limpa:
 *   1) Profit (ponte local) para B3
 *   2) Binance WebSocket público + REST 24h para Cripto (36 pares)
 *   3) Finnhub WS cache para EUA
 *   4) Worker Cloudflare (/v1/macro + /v1/cotacoes-ativos em lotes) + CQ.d + DiarioMarketData
 *   5) Alternância opcional para widget TradingView Heatmap
 * Mobile enxuto (Principais por padrão, 1 toque para Todos); Desktop (>=1024px) amplo em mosaico multi-coluna.
 * Nenhum preço fabricado.
 */
;(function (root, doc) {
  'use strict';
  if (!doc || root.DiarioMapaCalor) return;

  const WORKER_BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const BINANCE_WS = 'wss://stream.binance.com:9443/stream?streams=';
  const BINANCE_REST = 'https://api.binance.com/api/v3/ticker/24hr?symbols=';

  const SETORES = [
    // ================= B3 BRASIL (10 setores, 84 ativos) =================
    {
      id: 'b3-bancos', market: 'BR', label: 'B3 · BANCOS & FINANÇAS',
      ativos: [
        { tk: 'ITUB4', nome: 'Itaú Unibanco', w: 26 },
        { tk: 'BBAS3', nome: 'Banco do Brasil', w: 20 },
        { tk: 'BBDC4', nome: 'Bradesco', w: 18 },
        { tk: 'BPAC11', nome: 'BTG Pactual', w: 17 },
        { tk: 'ITSA4', nome: 'Itaúsa', w: 14 },
        { tk: 'B3SA3', nome: 'B3', w: 14 },
        { tk: 'SANB11', nome: 'Santander BR', w: 12 },
        { tk: 'BBSE3', nome: 'BB Seguridade', w: 11 },
        { tk: 'CXSE3', nome: 'Caixa Seguridade', w: 10 },
        { tk: 'IRBR3', nome: 'IRB Re', w: 8 },
      ],
    },
    {
      id: 'b3-petroleo', market: 'BR', label: 'B3 · PETRÓLEO, GÁS & BIO',
      ativos: [
        { tk: 'PETR4', nome: 'Petrobras PN', w: 32 },
        { tk: 'PETR3', nome: 'Petrobras ON', w: 24 },
        { tk: 'PRIO3', nome: 'PRIO', w: 16 },
        { tk: 'VBBR3', nome: 'Vibra', w: 12 },
        { tk: 'UGPA3', nome: 'Ultrapar', w: 11 },
        { tk: 'CSAN3', nome: 'Cosan', w: 10 },
        { tk: 'BRAV3', nome: 'Brava Energia', w: 9 },
        { tk: 'RECV3', nome: 'PetroRecôncavo', w: 8 },
      ],
    },
    {
      id: 'b3-mineracao', market: 'BR', label: 'B3 · MINERAÇÃO & SIDER.',
      ativos: [
        { tk: 'VALE3', nome: 'Vale', w: 34 },
        { tk: 'GGBR4', nome: 'Gerdau', w: 18 },
        { tk: 'CSNA3', nome: 'CSN', w: 13 },
        { tk: 'CMIN3', nome: 'CSN Mineração', w: 12 },
        { tk: 'GOAU4', nome: 'Metal. Gerdau', w: 11 },
        { tk: 'USIM5', nome: 'Usiminas', w: 10 },
        { tk: 'CBAV3', nome: 'CBA', w: 8 },
        { tk: 'AURA33', nome: 'Aura Minerals', w: 8 },
      ],
    },
    {
      id: 'b3-energia', market: 'BR', label: 'B3 · ENERGIA & SANEAM.',
      ativos: [
        { tk: 'AXIA3', nome: 'Axia Energia ON', w: 24 },
        { tk: 'EQTL3', nome: 'Equatorial', w: 19 },
        { tk: 'SBSP3', nome: 'Sabesp', w: 18 },
        { tk: 'ENEV3', nome: 'Eneva', w: 13 },
        { tk: 'CPLE3', nome: 'Copel ON', w: 12 },
        { tk: 'CMIG4', nome: 'Cemig', w: 12 },
        { tk: 'ENGI11', nome: 'Energisa', w: 11 },
        { tk: 'EGIE3', nome: 'Engie Brasil', w: 11 },
        { tk: 'CPFE3', nome: 'CPFL Energia', w: 10 },
        { tk: 'TAEE11', nome: 'Taesa', w: 10 },
        { tk: 'AURE3', nome: 'Auren Energia', w: 9 },
        { tk: 'SAPR11', nome: 'Sanepar', w: 8 },
      ],
    },
    {
      id: 'b3-consumo', market: 'BR', label: 'B3 · CONSUMO & VAREJO',
      ativos: [
        { tk: 'ABEV3', nome: 'Ambev', w: 26 },
        { tk: 'RADL3', nome: 'Raia Drogasil', w: 19 },
        { tk: 'ASAI3', nome: 'Assaí', w: 15 },
        { tk: 'LREN3', nome: 'Lojas Renner', w: 15 },
        { tk: 'SMFT3', nome: 'Smart Fit', w: 14 },
        { tk: 'MGLU3', nome: 'Magalu', w: 12 },
        { tk: 'VIVA3', nome: 'Vivara', w: 11 },
        { tk: 'CEAB3', nome: 'C&A', w: 10 },
        { tk: 'ALPA4', nome: 'Alpargatas', w: 9 },
        { tk: 'NATU3', nome: 'Natura', w: 9 },
      ],
    },
    {
      id: 'b3-industria', market: 'BR', label: 'B3 · INDÚSTRIA & TRANSP.',
      ativos: [
        { tk: 'WEGE3', nome: 'WEG', w: 28 },
        { tk: 'EMBJ3', nome: 'Embraer', w: 20 },
        { tk: 'RENT3', nome: 'Localiza', w: 17 },
        { tk: 'RAIL3', nome: 'Rumo', w: 15 },
        { tk: 'MOTV3', nome: 'Motiva', w: 13 },
        { tk: 'POMO4', nome: 'Marcopolo', w: 11 },
        { tk: 'ECOR3', nome: 'EcoRodovias', w: 9 },
        { tk: 'TUPY3', nome: 'Tupy', w: 9 },
        { tk: 'AZUL3', nome: 'Azul', w: 8 },
      ],
    },
    {
      id: 'b3-agro', market: 'BR', label: 'B3 · AGRO, PROTEÍNA & PAPEL',
      ativos: [
        { tk: 'SUZB3', nome: 'Suzano', w: 25 },
        { tk: 'KLBN11', nome: 'Klabin', w: 19 },
        { tk: 'JBSS32', nome: 'JBS (BDR)', w: 22 },
        { tk: 'MBRF3', nome: 'MBRF Global Foods', w: 20 },
        { tk: 'BEEF3', nome: 'Minerva', w: 11 },
        { tk: 'SLCE3', nome: 'SLC Agrícola', w: 11 },
        { tk: 'SMTO3', nome: 'São Martinho', w: 10 },
      ],
    },
    {
      id: 'b3-saude', market: 'BR', label: 'B3 · SAÚDE & EDUCAÇÃO',
      ativos: [
        { tk: 'RDOR3', nome: "Rede D'Or", w: 26 },
        { tk: 'HAPV3', nome: 'Hapvida', w: 19 },
        { tk: 'HYPE3', nome: 'Hypera', w: 16 },
        { tk: 'FLRY3', nome: 'Fleury', w: 13 },
        { tk: 'COGN3', nome: 'Cogna', w: 11 },
        { tk: 'YDUQ3', nome: 'Yduqs', w: 10 },
      ],
    },
    {
      id: 'b3-imob', market: 'BR', label: 'B3 · CONSTRUÇÃO & SHOPPINGS',
      ativos: [
        { tk: 'CYRE3', nome: 'Cyrela', w: 22 },
        { tk: 'MULT3', nome: 'Multiplan', w: 20 },
        { tk: 'ALOS3', nome: 'Allos', w: 17 },
        { tk: 'IGTI11', nome: 'Iguatemi', w: 15 },
        { tk: 'DIRR3', nome: 'Direcional', w: 14 },
        { tk: 'MRVE3', nome: 'MRV', w: 12 },
        { tk: 'EZTC3', nome: 'EZTEC', w: 11 },
      ],
    },
    {
      id: 'b3-tech', market: 'BR', label: 'B3 · TELECOM & TECH BR',
      ativos: [
        { tk: 'VIVT3', nome: 'Vivo', w: 28 },
        { tk: 'TIMS3', nome: 'TIM', w: 22 },
        { tk: 'TOTS3', nome: 'Totvs', w: 22 },
        { tk: 'INTB3', nome: 'Intelbras', w: 14 },
        { tk: 'LWSA3', nome: 'LWSA', w: 11 },
      ],
    },

    // ================= EUA WALL STREET (7 setores, 76 ativos) =================
    {
      id: 'us-bigtech', market: 'US', label: 'EUA · BIG TECH & IA',
      ativos: [
        { tk: 'NVDA', nome: 'NVIDIA', w: 24 },
        { tk: 'AAPL', nome: 'Apple', w: 23 },
        { tk: 'MSFT', nome: 'Microsoft', w: 22 },
        { tk: 'AMZN', nome: 'Amazon', w: 19 },
        { tk: 'GOOGL', nome: 'Alphabet', w: 18 },
        { tk: 'META', nome: 'Meta', w: 17 },
        { tk: 'AVGO', nome: 'Broadcom', w: 15 },
        { tk: 'ORCL', nome: 'Oracle', w: 13 },
        { tk: 'NOW', nome: 'ServiceNow', w: 11 },
        { tk: 'IBM', nome: 'IBM', w: 10 },
      ],
    },
    {
      id: 'us-semi', market: 'US', label: 'EUA · SEMICOND. & CLOUD',
      ativos: [
        { tk: 'TSM', nome: 'TSMC', w: 24 },
        { tk: 'AMD', nome: 'AMD', w: 19 },
        { tk: 'QCOM', nome: 'Qualcomm', w: 16 },
        { tk: 'PLTR', nome: 'Palantir', w: 16 },
        { tk: 'CRM', nome: 'Salesforce', w: 15 },
        { tk: 'TXN', nome: 'Texas Instr.', w: 14 },
        { tk: 'MU', nome: 'Micron', w: 14 },
        { tk: 'AMAT', nome: 'Applied Mat.', w: 13 },
        { tk: 'LRCX', nome: 'Lam Research', w: 12 },
        { tk: 'KLAC', nome: 'KLA Corp', w: 11 },
        { tk: 'INTC', nome: 'Intel', w: 11 },
        { tk: 'SNOW', nome: 'Snowflake', w: 10 },
      ],
    },
    {
      id: 'us-consumo', market: 'US', label: 'EUA · CONSUMO, VAREJO & AUTO',
      ativos: [
        { tk: 'TSLA', nome: 'Tesla', w: 26 },
        { tk: 'WMT', nome: 'Walmart', w: 22 },
        { tk: 'COST', nome: 'Costco', w: 19 },
        { tk: 'HD', nome: 'Home Depot', w: 17 },
        { tk: 'PG', nome: 'Procter & G.', w: 16 },
        { tk: 'KO', nome: 'Coca-Cola', w: 15 },
        { tk: 'PEP', nome: 'PepsiCo', w: 14 },
        { tk: 'MCD', nome: "McDonald's", w: 14 },
        { tk: 'LOW', nome: "Lowe's", w: 12 },
        { tk: 'NKE', nome: 'Nike', w: 11 },
        { tk: 'SBUX', nome: 'Starbucks', w: 11 },
        { tk: 'TGT', nome: 'Target', w: 10 },
      ],
    },
    {
      id: 'us-saude', market: 'US', label: 'EUA · SAÚDE & FARMA',
      ativos: [
        { tk: 'LLY', nome: 'Eli Lilly', w: 28 },
        { tk: 'UNH', nome: 'UnitedHealth', w: 22 },
        { tk: 'JNJ', nome: 'Johnson & J.', w: 19 },
        { tk: 'ABBV', nome: 'AbbVie', w: 17 },
        { tk: 'MRK', nome: 'Merck', w: 15 },
        { tk: 'TMO', nome: 'Thermo Fisher', w: 14 },
        { tk: 'ABT', nome: 'Abbott', w: 13 },
        { tk: 'ISRG', nome: 'Intuitive Surg.', w: 12 },
        { tk: 'AMGN', nome: 'Amgen', w: 12 },
        { tk: 'PFE', nome: 'Pfizer', w: 11 },
      ],
    },
    {
      id: 'us-fin', market: 'US', label: 'EUA · FINANCEIRO & PAGAM.',
      ativos: [
        { tk: 'JPM', nome: 'JPMorgan', w: 26 },
        { tk: 'V', nome: 'Visa', w: 22 },
        { tk: 'MA', nome: 'Mastercard', w: 20 },
        { tk: 'BAC', nome: 'Bank of America', w: 18 },
        { tk: 'WFC', nome: 'Wells Fargo', w: 16 },
        { tk: 'GS', nome: 'Goldman Sachs', w: 15 },
        { tk: 'MS', nome: 'Morgan Stanley', w: 14 },
        { tk: 'BLK', nome: 'BlackRock', w: 14 },
        { tk: 'AXP', nome: 'American Exp.', w: 13 },
        { tk: 'C', nome: 'Citigroup', w: 12 },
        { tk: 'SCHW', nome: 'Charles Schwab', w: 11 },
        { tk: 'COIN', nome: 'Coinbase', w: 11 },
      ],
    },
    {
      id: 'us-energia', market: 'US', label: 'EUA · ENERGIA & INDÚSTRIA',
      ativos: [
        { tk: 'XOM', nome: 'ExxonMobil', w: 26 },
        { tk: 'CVX', nome: 'Chevron', w: 21 },
        { tk: 'GE', nome: 'GE Aerospace', w: 19 },
        { tk: 'CAT', nome: 'Caterpillar', w: 18 },
        { tk: 'RTX', nome: 'RTX Corp', w: 16 },
        { tk: 'UNP', nome: 'Union Pacific', w: 15 },
        { tk: 'HON', nome: 'Honeywell', w: 14 },
        { tk: 'COP', nome: 'ConocoPhillips', w: 14 },
        { tk: 'BA', nome: 'Boeing', w: 13 },
        { tk: 'SLB', nome: 'SLB', w: 11 },
      ],
    },
    {
      id: 'us-midia', market: 'US', label: 'EUA · MÍDIA, CYBER & GROWTH',
      ativos: [
        { tk: 'NFLX', nome: 'Netflix', w: 24 },
        { tk: 'DIS', nome: 'Disney', w: 19 },
        { tk: 'UBER', nome: 'Uber', w: 18 },
        { tk: 'PANW', nome: 'Palo Alto', w: 16 },
        { tk: 'CRWD', nome: 'CrowdStrike', w: 15 },
        { tk: 'SHOP', nome: 'Shopify', w: 15 },
        { tk: 'MELI', nome: 'MercadoLibre', w: 15 },
        { tk: 'SPOT', nome: 'Spotify', w: 14 },
        { tk: 'ABNB', nome: 'Airbnb', w: 13 },
        { tk: 'MSTR', nome: 'Strategy', w: 13 },
      ],
    },

    // ================= CRIPTO 24H — BINANCE SPOT (4 setores, 36 pares) =================
    {
      id: 'cr-majors', market: 'CRYPTO', label: 'CRIPTO · MAJORS 24H',
      ativos: [
        { tk: 'BTC', pair: 'BTCUSDT', nome: 'Bitcoin', w: 30 },
        { tk: 'ETH', pair: 'ETHUSDT', nome: 'Ethereum', w: 23 },
        { tk: 'SOL', pair: 'SOLUSDT', nome: 'Solana', w: 17 },
        { tk: 'BNB', pair: 'BNBUSDT', nome: 'BNB', w: 15 },
        { tk: 'XRP', pair: 'XRPUSDT', nome: 'XRP', w: 14 },
        { tk: 'ADA', pair: 'ADAUSDT', nome: 'Cardano', w: 12 },
        { tk: 'TRX', pair: 'TRXUSDT', nome: 'TRON', w: 11 },
        { tk: 'TON', pair: 'TONUSDT', nome: 'Toncoin', w: 11 },
        { tk: 'BCH', pair: 'BCHUSDT', nome: 'Bitcoin Cash', w: 10 },
      ],
    },
    {
      id: 'cr-defi', market: 'CRYPTO', label: 'CRIPTO · DEFI & ORÁCULOS',
      ativos: [
        { tk: 'LINK', pair: 'LINKUSDT', nome: 'Chainlink', w: 24 },
        { tk: 'AAVE', pair: 'AAVEUSDT', nome: 'Aave', w: 20 },
        { tk: 'UNI', pair: 'UNIUSDT', nome: 'Uniswap', w: 17 },
        { tk: 'ENA', pair: 'ENAUSDT', nome: 'Ethena', w: 15 },
        { tk: 'PENDLE', pair: 'PENDLEUSDT', nome: 'Pendle', w: 14 },
        { tk: 'LDO', pair: 'LDOUSDT', nome: 'Lido', w: 13 },
        { tk: 'INJ', pair: 'INJUSDT', nome: 'Injective', w: 13 },
        { tk: 'MKR', pair: 'MKRUSDT', nome: 'Maker', w: 12 },
        { tk: 'CRV', pair: 'CRVUSDT', nome: 'Curve', w: 11 },
      ],
    },
    {
      id: 'cr-l1', market: 'CRYPTO', label: 'CRIPTO · LAYER 1 & LAYER 2',
      ativos: [
        { tk: 'SUI', pair: 'SUIUSDT', nome: 'Sui', w: 22 },
        { tk: 'AVAX', pair: 'AVAXUSDT', nome: 'Avalanche', w: 20 },
        { tk: 'NEAR', pair: 'NEARUSDT', nome: 'Near', w: 17 },
        { tk: 'APT', pair: 'APTUSDT', nome: 'Aptos', w: 15 },
        { tk: 'ARB', pair: 'ARBUSDT', nome: 'Arbitrum', w: 14 },
        { tk: 'OP', pair: 'OPUSDT', nome: 'Optimism', w: 13 },
        { tk: 'DOT', pair: 'DOTUSDT', nome: 'Polkadot', w: 13 },
        { tk: 'ATOM', pair: 'ATOMUSDT', nome: 'Cosmos', w: 12 },
        { tk: 'SEI', pair: 'SEIUSDT', nome: 'Sei', w: 11 },
      ],
    },
    {
      id: 'cr-ai', market: 'CRYPTO', label: 'CRIPTO · IA, RWA & ALTA BETA',
      ativos: [
        { tk: 'ONDO', pair: 'ONDOUSDT', nome: 'Ondo', w: 20 },
        { tk: 'RENDER', pair: 'RENDERUSDT', nome: 'Render', w: 19 },
        { tk: 'FET', pair: 'FETUSDT', nome: 'Fetch AI', w: 17 },
        { tk: 'TAO', pair: 'TAOUSDT', nome: 'Bittensor', w: 17 },
        { tk: 'DOGE', pair: 'DOGEUSDT', nome: 'Dogecoin', w: 20 },
        { tk: 'PEPE', pair: 'PEPEUSDT', nome: 'Pepe', w: 16 },
        { tk: 'SHIB', pair: 'SHIBUSDT', nome: 'Shiba Inu', w: 14 },
        { tk: 'WIF', pair: 'WIFUSDT', nome: 'dogwifhat', w: 13 },
        { tk: 'TIA', pair: 'TIAUSDT', nome: 'Celestia', w: 13 },
      ],
    },
  ];

  const KNOWN_SET = new Set(SETORES.flatMap(s => s.ativos.map(a => a.tk)));
  const ALL_CRYPTO_PAIRS = SETORES.filter(s => s.market === 'CRYPTO')
    .flatMap(s => s.ativos.map(a => a.pair))
    .filter(Boolean);

  const isDesktopInicial = () => (typeof root.innerWidth === 'number' ? root.innerWidth >= 1024 : false);

  const st = {
    filtro: 'ALL', // ALL | BR | US | CRYPTO
    densidade: isDesktopInicial() ? 'ALL' : 'TOP', // TOP (compacto mobile) | ALL (todos ~196+ ativos)
    busca: '',
    modoTV: false,
    quotes: new Map(), // tk -> { px, chg, src, ts, dir }
    extrasBR: new Map(), // descobertos dinamicamente dos caches do app
    extrasUS: new Map(),
    fontesAtivas: new Set(),
    ws: null,
    timer: null,
    lastFetch: 0,
    busy: false,
    cssInjetado: false,
    largura: 0, // v1647: largura medida da grade no PC
    porLinhaUsado: 0,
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

  // v1636: códigos antigos da B3 que já estão no mapa com o código novo
  // (Embraer EMBJ3, Eletrobras AXIA, Copel CPLE3, BRF incorporada na MBRF3, JBS em BDR).
  const CODIGOS_ANTIGOS_BR = new Set(['EMBR3', 'ELET3', 'ELET6', 'CPLE6', 'BRFS3', 'JBSS3', 'MRFG3']);

  function registrarExtra(tk, nome, mkt) {
    if (!tk || KNOWN_SET.has(tk)) return;
    if (mkt === 'BR' && CODIGOS_ANTIGOS_BR.has(tk)) return;
    if (mkt === 'BR' && /^[A-Z]{4}(?:3|4|5|6|11)$/.test(tk) && !st.extrasBR.has(tk) && st.extrasBR.size < 60) {
      st.extrasBR.set(tk, { tk, nome: nome || tk, w: 10 });
    } else if (mkt === 'US' && /^[A-Z]{1,5}$/.test(tk) && !st.extrasUS.has(tk) && st.extrasUS.size < 60) {
      st.extrasUS.set(tk, { tk, nome: nome || tk, w: 10 });
    }
  }

  function setQuote(tk, px, chg, src, unico) {
    const key = String(tk || '').toUpperCase().replace(/USDT$/, '');
    if (!key) return false;
    // v1652: ação com preço único não é sobrescrita por outra leitura (evita o número piscar entre fontes).
    if (!unico && st.unico && st.unico.has(key)) return false;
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
    // v1652: quais ações já têm o preço único (as leituras abaixo não as sobrescrevem).
    st.unico = new Map();
    try {
      const P = root.DiarioPreco;
      if (P && typeof P.get === 'function') for (const [tk, mk] of acoesDoMapa()) { const q = P.get(tk, mk); if (q && num(q.px) > 0) st.unico.set(tk, q); }
    } catch {}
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
            registrarExtra(tk, row.n || row.nome || tk, 'BR');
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
          if (fh && fh.d1 == null && fh.chg == null && fh.px > 0 && root.FH?.pc?.[a.tk] > 0) {
            fh.d1 = ((fh.px - root.FH.pc[a.tk]) / root.FH.pc[a.tk]) * 100;
          }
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

    // c) Caches já carregados em CQ.d (Cotações B3, EUA, Cripto) + descoberta dinâmica
    try {
      const d = root.CQ?.d || {};
      for (const [aba, bag] of Object.entries(d)) {
        const itens = Array.isArray(bag?.itens) ? bag.itens : [];
        const mkt = aba === 'br' ? 'BR' : (aba === 'us' ? 'US' : null);
        for (const it of itens) {
          const tk = String(it?.c || it?.tk || it?.ticker || '').toUpperCase().replace(/\.SA$/, '').replace(/-USD$/, '');
          if (!tk) continue;
          const px = num(it.px ?? it.ult ?? it.p);
          const d1 = num(it.d1 ?? it.var ?? it.chg);
          if (px > 0 || d1 !== null) {
            if (mkt) registrarExtra(tk, it.n || it.nome || tk, mkt);
            if (!st.quotes.has(tk)) {
              if (setQuote(tk, px, d1, 'Worker')) mudou = true;
            }
          }
        }
      }
    } catch {}

    // d) DiarioMarketData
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

    // e) v1652: ações da B3 e dos EUA terminam no preço único do app (DiarioPreco), o mesmo do gráfico,
    //    Ranking, Research e Carteira. As leituras acima ficam só para quem o preço único ainda não cobre.
    try {
      for (const [tk, q] of st.unico) {
        if (setQuote(tk, q.px, q.d1, q.fonte === 'Profit' ? 'Profit' : (q.fonte || 'Preço único'), true)) mudou = true;
      }
    } catch {}

    return mudou;
  }

  /** v1652: ações (B3 e EUA) do mapa, setores fixos e extras, como [ticker, mercado]. */
  function acoesDoMapa() {
    const l = new Map();
    for (const s of SETORES) if (s.market === 'BR' || s.market === 'US') for (const a of s.ativos) l.set(a.tk, s.market);
    for (const tk of st.extrasBR.keys()) l.has(tk) || l.set(tk, 'BR');
    for (const tk of st.extrasUS.keys()) l.has(tk) || l.set(tk, 'US');
    return [...l.entries()];
  }

  /* 2. Fetch Worker (B3 + EUA em lotes) + Binance REST 24h (36 pares Cripto) */
  async function carregarRemoto(forca) {
    if (st.busy) return;
    if (!forca && Date.now() - st.lastFetch < 25000) return;
    st.busy = true;
    st.lastFetch = Date.now();
    try {
      const brEq = SETORES.filter(s => s.market === 'BR').flatMap(s => s.ativos.map(a => a.tk));
      const usEq = SETORES.filter(s => s.market === 'US').flatMap(s => s.ativos.map(a => a.tk));
      const urlsCot = [];
      // v1652: com o preço único carregado, as ações são pedidas por DiarioPreco.garantir (mesma rota, mesma
      // memória das outras telas); o pedido próprio a /v1/cotacoes-ativos fica só como reserva sem o módulo.
      const PU = root.DiarioPreco;
      const puPedido = PU && typeof PU.garantir === 'function'
        ? Promise.all([
            PU.garantir([...new Set([...brEq, ...st.extrasBR.keys()])], 'BR'),
            PU.garantir([...new Set([...usEq, ...st.extrasUS.keys()])], 'US'),
          ]).catch(() => null)
        : null;
      if (!puPedido) {
        for (let i = 0; i < brEq.length; i += 50) urlsCot.push(`${WORKER_BASE}/v1/cotacoes-ativos?br=${encodeURIComponent(brEq.slice(i, i + 50).join(','))}`);
        for (let i = 0; i < usEq.length; i += 40) urlsCot.push(`${WORKER_BASE}/v1/cotacoes-ativos?us=${encodeURIComponent(usEq.slice(i, i + 40).join(','))}`);
      }

      const reqs = [
        fetch(`${WORKER_BASE}/v1/macro?modo=cotacoes&aba=br`, { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`${WORKER_BASE}/v1/macro?modo=cotacoes&aba=us`, { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(BINANCE_REST + encodeURIComponent(JSON.stringify(ALL_CRYPTO_PAIRS)), { credentials: 'omit', signal: AbortSignal.timeout(7000) }).then(r => r.ok ? r.json() : null).catch(() => null),
        ...urlsCot.map(u =>
          fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(8500) })
            .then(r => r.ok ? r.json() : null)
            .catch(() => null)
        ),
      ];
      const [mBr, mUs, binArr, ...cotLotes] = await Promise.all(reqs);
      if (puPedido) await puPedido; // v1652

      const ingerirLista = (lista, src, mktExtra) => {
        if (!Array.isArray(lista)) return;
        for (const it of lista) {
          const tk = String(it?.c || it?.tk || it?.ticker || it?.symbol || '').toUpperCase().replace(/\.SA$/, '').replace(/-USD$/, '');
          if (!tk) continue;
          if (mktExtra) registrarExtra(tk, it.n || it.nome || tk, mktExtra);
          const prev = st.quotes.get(tk);
          if (prev && prev.src === 'Profit' && Date.now() - prev.ts < 60000) continue;
          setQuote(tk, it.px ?? it.ult ?? it.p ?? it.price, it.d1 ?? it.var ?? it.chg ?? it.changePct, src);
        }
      };

      ingerirLista(mBr?.itens, 'Worker', 'BR');
      ingerirLista(mUs?.itens, 'Worker', 'US');
      for (const cotAtivos of cotLotes) {
        if (!cotAtivos) continue;
        if (Array.isArray(cotAtivos.itens)) ingerirLista(cotAtivos.itens, 'Worker', null);
        else {
          const mapa = (cotAtivos.itens && typeof cotAtivos.itens === 'object' ? cotAtivos.itens : null) || cotAtivos.cotacoes || cotAtivos.ativos || cotAtivos.dados || (typeof cotAtivos === 'object' ? cotAtivos : null);
          if (mapa && typeof mapa === 'object') {
            for (const [rawTk, v] of Object.entries(mapa)) {
              if (!v || typeof v !== 'object') continue;
              const tk = String(rawTk).replace(/^(?:BR|US):/i, '').toUpperCase();
              const prev = st.quotes.get(tk);
              if (prev && prev.src === 'Profit' && Date.now() - prev.ts < 60000) continue;
              const pxV = v?.px ?? v?.ult ?? v?.p ?? v?.price ?? v?.close;
              const d1V = v?.d1 ?? v?.var ?? v?.chg ?? v?.changePct ?? v?.change;
              if (pxV != null || d1V != null) setQuote(tk, pxV, d1V, 'Worker');
            }
          }
        }
      }
      if (Array.isArray(binArr)) {
        for (const b of binArr) {
          if (!b?.symbol) continue;
          setQuote(b.symbol, b.lastPrice, b.priceChangePercent, 'Binance');
        }
      }
      /* v1805: a Binance não responde em alguns aparelhos (rede, bloqueador, país) e metade das criptos ficava sem dado.
         Reserva: o TradingView pela Cloudflare, num pedido só, só para os pares que a Binance não trouxe. */
      const faltaCripto = ALL_CRYPTO_PAIRS.map((p) => p.replace(/USDT$/, '')).filter((tk) => { const q = st.quotes.get(tk); return !q || (q.px == null && q.chg == null); });
      if (faltaCripto.length && Date.now() - (st.tvTs || 0) >= 60000) {
        st.tvTs = Date.now();
        const tv = await fetch(`${WORKER_BASE}/v1/cripto-tv?s=${encodeURIComponent(faltaCripto.slice(0, 40).join(','))}`, { credentials: 'omit', signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        for (const [tk, q] of Object.entries(tv?.itens || {})) setQuote(tk, q?.px, q?.d1, 'TradingView');
      }
      lerCachesLocais();
      atualizarDOM();
    } finally {
      st.busy = false;
    }
  }

  /* 3. Binance WebSocket em tempo real (36 pares, fecha automaticamente ao sair da aba) */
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

  function montarSetoresComExtras() {
    const base = SETORES.slice();
    if (st.densidade === 'ALL') {
      const comCotacao = (m) => [...m.values()].filter((a) => { const q = st.quotes.get(a.tk); return q && (q.px > 0 || Number.isFinite(q.chg)); });
      const br = comCotacao(st.extrasBR), us = comCotacao(st.extrasUS);
      if (br.length) base.push({ id: 'b3-outros', market: 'BR', label: 'B3 · OUTROS ATIVOS', ativos: br });
      if (us.length) base.push({ id: 'us-outros', market: 'US', label: 'EUA · OUTROS ATIVOS', ativos: us });
    }
    return base;
  }

  function totalAtivosCatalogo() {
    return SETORES.reduce((acc, s) => acc + s.ativos.length, 0) + st.extrasBR.size + st.extrasUS.size;
  }

  function setoresVisiveis() {
    const q = String(st.busca || '').trim().toUpperCase();
    const lista = montarSetoresComExtras().filter(s => st.filtro === 'ALL' || s.market === st.filtro);
    return lista.map(sec => {
      let ativos = sec.ativos;
      if (q) {
        const secMatch = sec.label.toUpperCase().includes(q);
        if (!secMatch) ativos = ativos.filter(a => a.tk.includes(q) || a.nome.toUpperCase().includes(q));
      } else if (st.densidade === 'TOP') {
        ativos = ativos.slice(0, 6);
      }
      return ativos.length ? { ...sec, ativos } : null;
    }).filter(Boolean);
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
.mc1599-ctrl{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 0 4px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.mc1599-ctrl::-webkit-scrollbar{display:none}
.mc1599-pills{display:flex;align-items:center;gap:5px;flex-wrap:nowrap;flex-shrink:0}
.mc1599-pill{background:rgba(255,255,255,.04);color:var(--tx,#cbd5e1);border:1px solid rgba(148,163,184,.2);border-radius:999px;padding:5px 10px;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer}
.mc1599-pill.on{background:rgba(234,179,8,.16);color:#facc15;border-color:rgba(234,179,8,.65)}
.mc1599-acts{display:flex;align-items:center;gap:5px;flex-shrink:0}
.mc1599-btn{background:rgba(255,255,255,.05);color:var(--tx,#cbd5e1);border:1px solid rgba(148,163,184,.22);border-radius:8px;padding:5px 9px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer}
.mc1599-btn.on{border-color:#facc15;color:#facc15;background:rgba(234,179,8,.14)}
.mc1599-search-row{display:flex;align-items:center;gap:6px;padding:2px 0 6px}
.mc1599-search{flex:1;background:rgba(255,255,255,.04);color:var(--tx,#e6edf3);border:1px solid rgba(148,163,184,.2);border-radius:8px;padding:6px 10px;font-size:12px;outline:none}
.mc1599-search:focus{border-color:rgba(234,179,8,.6)}
.mc1599-grid{display:grid;grid-template-columns:1fr;gap:8px;padding:4px 0 8px}
@media(min-width:640px){.mc1599-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}
@media(min-width:1024px){.mc1599-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}}
@media(min-width:1400px){.mc1599-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}}
/* v1647: no PC os blocos vão em colunas equilibradas (cada coluna empilha os seus), sem buracos. */
@media(min-width:1024px){.mc1599-grid.mc1647-cols{grid-template-columns:repeat(var(--mc-cols,4),minmax(0,1fr));align-items:start}.mc1647-col{display:flex;flex-direction:column;gap:10px;min-width:0}}
.mc1599-sec{background:rgba(15,20,30,.55);border:1px solid rgba(148,163,184,.14);border-radius:10px;padding:6px}
.mc1599-shd{display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:800;letter-spacing:.5px;color:#94a3b8;padding:0 2px 5px;text-transform:uppercase}
#mc1599-root .mc1599-tiles{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px!important;width:100%!important;box-sizing:border-box!important}
@media(min-width:540px){#mc1599-root .mc1599-tiles{grid-template-columns:repeat(auto-fill,minmax(92px,1fr))!important}}
#mc1599-root .mc1599-tile{min-width:0!important;width:100%!important;height:auto!important;min-height:66px!important;max-height:none!important;border-radius:9px!important;padding:8px 5px!important;border:1px solid transparent!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:2px!important;text-align:center!important;white-space:normal!important;line-height:1.15!important;cursor:pointer;transition:transform .12s,filter .12s;overflow:hidden!important;box-sizing:border-box!important;user-select:none;-webkit-tap-highlight-color:transparent}
#mc1599-root .mc1599-tile:focus-visible{outline:2px solid #facc15;outline-offset:1px}
#mc1599-root .mc1599-tile.lg{min-height:70px!important}
#mc1599-root .mc1599-tk{display:block!important;font-size:12px!important;font-weight:800!important;line-height:1.15!important;white-space:nowrap!important}
#mc1599-root .mc1599-chg{display:block!important;font-size:11px!important;font-weight:700!important;line-height:1.15!important;white-space:nowrap!important;margin-top:1px!important}
#mc1599-root .mc1599-px{display:block!important;font-size:10px!important;opacity:.88!important;line-height:1.15!important;white-space:nowrap!important;margin-top:1px!important}
/* v1606: submenu de Mercado sempre em 1 linha rolável no mobile */
nav[aria-label*="Mercado"], .mkt-tabs, .subtabs:has([data-mkt]), div:has(> [data-mtab="mc"]), div:has(> button[data-mtab="mc"]){display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;white-space:nowrap!important;gap:4px!important;scrollbar-width:none;-webkit-overflow-scrolling:touch}
nav[aria-label*="Mercado"]::-webkit-scrollbar, .mkt-tabs::-webkit-scrollbar, div:has(> [data-mtab="mc"])::-webkit-scrollbar{display:none}
nav[aria-label*="Mercado"] > button, .mkt-tabs > button, div:has(> [data-mtab="mc"]) > button{flex:0 0 auto!important;white-space:nowrap!important}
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
  .mc1599-sec{padding:5px 2px;border-left:0;border-right:0;border-radius:0;background:transparent}
  .mc1599-grid{gap:4px}
  .mc1599-tile{min-height:64px!important;padding:8px 5px!important}
  .mc1599-tile.lg{min-height:68px!important}
}
`;
    doc.head.appendChild(el);
  }

  /* v1647: grade do PC em colunas equilibradas.
   * Cada bloco vai para a coluna mais baixa até ali (na ordem B3 → EUA → Cripto), e um bloco
   * muito maior que a média (ex.: EUA · Outros ativos) é dividido em partes, para nenhuma coluna
   * sobrar vazia. As alturas saem da contagem de linhas de blocos, sem medir a tela. */
  const TILE_MIN = 92, TILE_GAP = 6;
  function colunasPC() {
    const w = root.innerWidth || 0;
    if (w < 1024) return 0;
    return w >= 1400 ? 4 : 3;
  }
  function larguraGrade() {
    if (st.largura > 0) return st.largura;
    const app = doc.querySelector('#app:not(.v503-fantasma)') || doc.getElementById('app');
    const w = app?.getBoundingClientRect?.().width || ((root.innerWidth || 1440) - 280);
    return Math.max(600, w - 24);
  }
  function porLinha(cols) {
    const colW = (larguraGrade() - (cols - 1) * 10) / cols;
    const interno = colW - 14; // padding 6 + borda 1 de cada lado
    return Math.max(2, Math.floor((interno + TILE_GAP) / (TILE_MIN + TILE_GAP)));
  }
  function gradeColunas(secs, cols, secHtml) {
    const pl = porLinha(cols);
    st.porLinhaUsado = pl;
    const peso = n => 0.45 + Math.ceil(n / pl); // cabeçalho ≈ meia linha de blocos
    const total = secs.reduce((a, s) => a + peso(s.ativos.length), 0);
    const alvo = total / cols;
    // Bloco maior que ~50% da altura média de uma coluna vira partes do mesmo tamanho.
    const maxLinhas = Math.max(3, Math.floor(alvo * 0.5));
    const pedacos = [];
    for (const sec of secs) {
      const linhas = Math.ceil(sec.ativos.length / pl);
      if (linhas <= maxLinhas || cols < 2) { pedacos.push(sec); continue; }
      const n = Math.ceil(linhas / maxLinhas);
      const porParte = Math.ceil(sec.ativos.length / n / pl) * pl;
      for (let i = 0; i < n; i++) {
        const ativos = sec.ativos.slice(i * porParte, (i + 1) * porParte);
        if (ativos.length) pedacos.push({ ...sec, ativos, parte: [i + 1, n] });
      }
    }
    // Maiores primeiro, cada um na coluna mais baixa; depois cada coluna volta à ordem original dos setores.
    const colunas = Array.from({ length: cols }, () => ({ h: 0, itens: [] }));
    pedacos.forEach((p, i) => { p.ordem = i; });
    for (const p of pedacos.slice().sort((a, b) => peso(b.ativos.length) - peso(a.ativos.length) || a.ordem - b.ordem)) {
      const c = colunas.reduce((m, x) => (x.h < m.h - 0.01 ? x : m), colunas[0]);
      c.itens.push(p);
      c.h += peso(p.ativos.length);
    }
    for (const c of colunas) c.itens.sort((a, b) => a.ordem - b.ordem);
    colunas.sort((a, b) => (a.itens[0]?.ordem ?? 1e9) - (b.itens[0]?.ordem ?? 1e9));
    return `<div class="mc1599-grid mc1647-cols" style="--mc-cols:${cols}" data-mc-pl="${pl}">${colunas.map(c => `<div class="mc1647-col">${c.itens.map(secHtml).join('')}</div>`).join('')}</div>`;
  }

  function renderHtml() {
    injetarCSS();
    const secs = setoresVisiveis();
    const visCount = secs.reduce((a, s) => a + s.ativos.length, 0);
    const totCount = totalAtivosCatalogo();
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

    const secHtml = sec => {
            const medSec = (() => {
              let s = 0, c = 0;
              for (const a of sec.ativos) {
                const q = st.quotes.get(a.tk);
                if (q && Number.isFinite(q.chg)) { s += q.chg; c++; }
              }
              return c ? s / c : null;
            })();
            const sCls = medSec > 0 ? 'color:#4ade80' : medSec < 0 ? 'color:#f87171' : '';
            const nRot = sec.parte ? `${sec.ativos.length} · parte ${sec.parte[0]}/${sec.parte[1]}` : sec.ativos.length;
            return `<section class="mc1599-sec" data-mc-sec="${sec.id}${sec.parte ? '-' + sec.parte[0] : ''}">
              <div class="mc1599-shd"><span>${esc(sec.label)} (${nRot})</span><span style="${sCls}">${fmtChg(medSec)}</span></div>
              <div class="mc1599-tiles" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;width:100%;box-sizing:border-box">${sec.ativos.map((a, idx) => {
                const q = st.quotes.get(a.tk);
                const cor = corTile(q?.chg, sec.market);
                const lg = idx < 2 && a.w >= 22 ? ' lg' : '';
                const title = `${a.nome} (${a.tk})${q?.px ? ' · ' + fmtPx(q.px, sec.market) : ''}${q?.src ? ' · ' + q.src : ''}`;
                return `<div role="button" tabindex="0" class="mc1599-tile${lg}" data-mc-tk="${esc(a.tk)}" data-mc-mkt="${sec.market}" title="${esc(title)}" style="background:${cor.bg};color:${cor.fg};border:1px solid ${cor.bd};border-radius:9px;min-height:${lg ? 70 : 66}px;padding:8px 5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center;cursor:pointer;overflow:hidden;box-sizing:border-box;width:100%;min-width:0;line-height:1.15">
                  ${root.DiarioLogos?.html?.(String(a.tk || '').replace(/USDT$/i, ''), 18) || ''}
                  <span class="mc1599-tk" style="display:block;font-size:12px;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">${esc(a.tk)}</span>
                  <span class="mc1599-chg" style="display:block;font-size:11px;font-weight:700;line-height:1.15;white-space:nowrap">${fmtChg(q?.chg)}</span>
                  <span class="mc1599-px" style="display:block;font-size:10px;opacity:.88;line-height:1.15;white-space:nowrap">${q?.px ? esc(fmtPx(q.px, sec.market)) : ''}</span>
                </div>`;
              }).join('')}</div>
            </section>`;
    };
    const pcCols = colunasPC();
    const grade = pcCols ? gradeColunas(secs, pcCols, secHtml) : `<div class="mc1599-grid">${secs.map(secHtml).join('')}</div>`;
    const corpo = st.modoTV
      ? `<div class="mc1599-tv" id="mc1599-tv-slot"></div>`
      : (secs.length
        ? `${grade}
          <div class="mc1599-leg"><span>−3%</span><div class="mc1599-scale"></div><span>+3%</span></div>
          <div class="sm mut" style="text-align:center;font-size:11px;padding:4px 0 8px">Exibindo ${visCount} de ${totCount} ativos · Toque em qualquer bloco para abrir a Ficha · Profit, Binance, Finnhub e Worker.</div>`
        : `<div class="sm mut" style="padding:18px 8px;text-align:center">Nenhum ativo encontrado para "${esc(st.busca)}".</div>`);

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
          <button type="button" class="mc1599-btn${st.densidade === 'ALL' ? ' on' : ''}" data-mc-dens title="Alternar entre principais e todos os ativos">${st.densidade === 'ALL' ? `Todos (${totCount})` : `Principais · +${Math.max(0, totCount - visCount)}`}</button>
          <button type="button" class="mc1599-btn${st.modoTV ? ' on' : ''}" data-mc-tv title="Alternar mapa TradingView">TV</button>
          <button type="button" class="mc1599-btn" data-mc-rf title="Atualizar agora">↻</button>
          <button type="button" class="mc1599-btn" data-mc-print title="Baixar Print PNG">Print</button>
        </div>
      </div>
      ${st.modoTV ? '' : `<div class="mc1599-search-row"><input type="search" class="mc1599-search" data-mc-busca value="${esc(st.busca)}" placeholder="Filtrar ticker ou setor (ex.: PETR4, NVDA, BTC, Bancos…)" autocomplete="off"></div>`}
      ${corpo}
    </div>`;
  }

  // v1647: a grade do PC já sai montada em colunas; aqui só confere a largura real.
  // Se a conta de blocos por linha mudar com a largura medida, monta de novo uma vez.
  function arrumarGrade() {
    const grid = doc.querySelector('#mc1599-root .mc1599-grid');
    if (!grid) return;
    const w = grid.getBoundingClientRect().width;
    if (!(w > 0)) return;
    const mudouLargura = Math.abs((st.largura || 0) - w) > 8;
    st.largura = w;
    const cols = colunasPC();
    if (!cols || !mudouLargura) return;
    if (porLinha(cols) !== st.porLinhaUsado || !grid.classList.contains('mc1647-cols')) atualizarDOM(true);
  }
  let arrumarPend = 0;
  const agendarGrade = () => {
    if (arrumarPend) return;
    arrumarPend = 1;
    (root.requestAnimationFrame || setTimeout)(() => { arrumarPend = 0; arrumarGrade(); });
  };
  if (root.addEventListener) root.addEventListener('resize', () => { st.largura = 0; agendarGrade(); });

  function atualizarDOM(preservarFocoBusca) {
    const el = doc.getElementById('mc1599-root');
    if (!el) return;
    let selStart = null;
    if (preservarFocoBusca && doc.activeElement?.matches?.('[data-mc-busca]')) {
      selStart = doc.activeElement.selectionStart;
    }
    // v1647: a troca do mapa não pode mudar a rolagem (antes a tela voltava sozinha para o topo).
    const rolagem = root.scrollY || 0;
    const tmp = doc.createElement('div');
    tmp.innerHTML = renderHtml();
    const novo = tmp.firstElementChild;
    if (novo) el.replaceWith(novo);
    if (Math.abs((root.scrollY || 0) - rolagem) > 1) root.scrollTo?.(root.scrollX || 0, rolagem);
    if (selStart !== null) {
      const inp = doc.querySelector('#mc1599-root [data-mc-busca]');
      if (inp) { inp.focus(); try { inp.setSelectionRange(selStart, selStart); } catch {} }
    }
    if (st.modoTV) montarWidgetTV();
    else agendarGrade();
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
      const limpo = String(tk || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/USDT$/i, '');
      if (!limpo) return;
      if (mkt === 'CRYPTO') {
        if (typeof root.DiarioCriptoFicha?.abrir === 'function') {
          root.DiarioCriptoFicha.abrir(limpo);
          return;
        }
        if (typeof root.DiarioAnalises?.abrirBusca949 === 'function') {
          root.DiarioAnalises.abrirBusca949('geral', limpo);
          return;
        }
      }
      if (typeof root.DiarioAnalises?.abrirFicha === 'function') {
        root.DiarioAnalises.abrirFicha(limpo);
        return;
      }
      if (typeof root.DiarioAnalises?.abrirBusca949 === 'function') {
        const tipo = mkt === 'US' ? 'us' : 'ativo';
        root.DiarioAnalises.abrirBusca949(tipo, limpo);
        return;
      }
      if (typeof root.irPara === 'function') root.irPara('analises');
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
      agendarGrade();
      carregarRemoto(false);
      iniciarBinanceWS();
      if (!st.timer) {
        st.timer = setInterval(() => {
          if (doc.hidden || !doc.getElementById('mc1599-root')) {
            if (!doc.getElementById('mc1599-root')) pararStreams();
            return;
          }
          if (lerCachesLocais()) atualizarDOM(true);
          carregarRemoto(false);
        }, 12000);
      }
    }
  }

  doc.addEventListener('input', ev => {
    const inp = ev.target?.closest?.('#mc1599-root [data-mc-busca]');
    if (!inp) return;
    st.busca = inp.value || '';
    atualizarDOM(true);
  });

  doc.addEventListener('click', ev => {
    const rootEl = ev.target?.closest?.('#mc1599-root');
    if (!rootEl) return;
    const flt = ev.target.closest('[data-mc-flt]');
    if (flt) {
      st.filtro = flt.dataset.mcFlt || 'ALL';
      atualizarDOM(false);
      return;
    }
    const dens = ev.target.closest('[data-mc-dens]');
    if (dens) {
      st.densidade = st.densidade === 'ALL' ? 'TOP' : 'ALL';
      atualizarDOM(false);
      return;
    }
    const tv = ev.target.closest('[data-mc-tv]');
    if (tv) {
      st.modoTV = !st.modoTV;
      atualizarDOM(false);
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

  doc.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const tile = ev.target?.closest?.('#mc1599-root [data-mc-tk]');
    if (!tile) return;
    ev.preventDefault();
    abrirAtivo(tile.dataset.mcTk, tile.dataset.mcMkt);
  });

  const aoRender = () => {
    setTimeout(mount, 0);
  };
  root.TraderUI?.onRender?.('mapa-calor-v1599', aoRender);
  doc.addEventListener('diario:render', aoRender);

  root.DiarioMapaCalor = Object.freeze({
    VERSION: 'v1599',
    SETORES,
    totalAtivosCatalogo,
    view,
    mount,
    pararStreams,
    lerCachesLocais,
    calcularAmplitude,
    corTile,
  });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
