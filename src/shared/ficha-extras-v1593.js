/* v1593 — Extras Unificados da Tela Principal de Ativo:
 * 1) Mini gráfico de candles SVG (6M / 1A / 5A / 20A) com MM20, MM50 e MM200
 * 2) Régua de 52 semanas, distância das médias, RSI(14), ATR(14) e range do dia
 * 3) Notas rápidas e níveis (Suporte / Resistência / Plano) salvos por ativo
 * 4) Arbitragem ADR × B3 ao vivo (prêmio/desconto ajustado pelo USD/BRL e fator)
 * 5) Força Relativa EUA vs. ETF Setorial e SPY (1M / 3M / 12M)
 * 6) Moedas (FX): Diferencial de Juros (Carry Trade), Range médio 14d e Correlação 60d com drivers
 * 7) Cripto: Termômetro de Alavancagem Binance Futures (Funding Rate, Open Interest, Long/Short) + ATH e Correlação com NDX/DXY
 * Zero Supabase; 100% dados reais do Worker Cloudflare e Binance Futures público. */
;(function (w, d) {
  'use strict';
  if (!d) return;

  const PUB = 'https://diario-trader.lucianosilva43567.workers.dev';
  const K_NOTAS = 'dt-niveis-ativo-v1593';
  const cacheCandles = new Map();
  let macroCache = null, macroTs = 0;

  const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = (v, c = 2) => (v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
  const Sgn = (v, c = 2) => (v == null || !Number.isFinite(+v) ? '—' : `${+v > 0 ? '+' : ''}${N(v, c)}%`);
  const norm = (tk) => String(tk || '').trim().toUpperCase().replace(/\//g, '').replace(/\.SA$/, '');

  const ADR_CONV = {
    PBR: { b3: 'PETR4', fator: 2 },
    VALE: { b3: 'VALE3', fator: 1 },
    ITUB: { b3: 'ITUB4', fator: 1 },
    BBD: { b3: 'BBDC4', fator: 1 },
    ABEV: { b3: 'ABEV3', fator: 1 },
    SBS: { b3: 'SBSP3', fator: 1 },
    ERJ: { b3: 'EMBR3', fator: 4 },
    GGB: { b3: 'GGBR4', fator: 1 },
    SID: { b3: 'CSNA3', fator: 1 },
    SUZ: { b3: 'SUZB3', fator: 1 },
    CIG: { b3: 'CMIG4', fator: 1 },
    BSBR: { b3: 'SANB11', fator: 1 },
    NU: { b3: 'ROXO34', fator: 6 },
    XP: { b3: 'XPBR31', fator: 1 },
    STNE: { b3: 'STOC31', fator: 1 },
    PAGS: { b3: 'PAGS34', fator: 1 },
  };

  const SETOR_ETF_US = {
    AAPL: 'XLK', MSFT: 'XLK', ORCL: 'XLK', CRM: 'XLK', ADBE: 'XLK', CSCO: 'XLK', IBM: 'XLK', NOW: 'XLK', INTU: 'XLK', PANW: 'XLK', CRWD: 'XLK', PLTR: 'XLK', SNOW: 'XLK', NET: 'XLK', ANET: 'XLK', DELL: 'XLK', SAP: 'XLK',
    NVDA: 'SMH', AVGO: 'SMH', AMD: 'SMH', TSM: 'SMH', ASML: 'SMH', ARM: 'SMH', MU: 'SMH', INTC: 'SMH', QCOM: 'SMH', TXN: 'SMH', AMAT: 'SMH', LRCX: 'SMH', KLAC: 'SMH', SNPS: 'SMH', CDNS: 'SMH', MRVL: 'SMH', SMCI: 'SMH',
    GOOGL: 'XLC', META: 'XLC', NFLX: 'XLC', DIS: 'XLC', SPOT: 'XLC', T: 'XLC', RDDT: 'XLC', PINS: 'XLC', SNAP: 'XLC', RBLX: 'XLC',
    AMZN: 'XLY', TSLA: 'XLY', HD: 'XLY', LOW: 'XLY', MCD: 'XLY', SBUX: 'XLY', NKE: 'XLY', BKNG: 'XLY', MAR: 'XLY', CMG: 'XLY', TJX: 'XLY', ABNB: 'XLY', F: 'XLY', GM: 'XLY', MELI: 'XLY', BABA: 'XLY', PDD: 'XLY', JD: 'XLY',
    WMT: 'XLP', COST: 'XLP', KO: 'XLP', PEP: 'XLP', PG: 'XLP', TGT: 'XLP',
    JPM: 'XLF', 'BRK.B': 'XLF', V: 'XLF', MA: 'XLF', BAC: 'XLF', MS: 'XLF', C: 'XLF', GS: 'XLF', WFC: 'XLF', AXP: 'XLF', BLK: 'XLF', SCHW: 'XLF', SPGI: 'XLF', MCO: 'XLF', PYPL: 'XLF', COIN: 'XLF', SOFI: 'XLF', HOOD: 'XLF', ICE: 'XLF',
    LLY: 'XLV', UNH: 'XLV', JNJ: 'XLV', ABBV: 'XLV', MRK: 'XLV', PFE: 'XLV', TMO: 'XLV', ABT: 'XLV', DHR: 'XLV', ISRG: 'XLV', AMGN: 'XLV', NVO: 'XLV',
    XOM: 'XLE', CVX: 'XLE', COP: 'XLE',
    CAT: 'XLI', DE: 'XLI', GE: 'XLI', BA: 'XLI', LMT: 'XLI', RTX: 'XLI', UPS: 'XLI', UBER: 'XLI',
    FCX: 'XLB',
  };

  const FX_DRIVERS = {
    USDBRL: [['DXY', 'Dollar Index'], ['EWZ', 'EWZ Brasil'], ['BZ=F', 'Petróleo Brent']],
    EURBRL: [['USDBRL', 'USD/BRL'], ['EURUSD', 'EUR/USD'], ['DXY', 'Dollar Index']],
    EURUSD: [['DXY', 'Dollar Index'], ['GBPUSD', 'GBP/USD'], ['USDJPY', 'USD/JPY']],
    GBPUSD: [['DXY', 'Dollar Index'], ['EURUSD', 'EUR/USD']],
    USDJPY: [['DXY', 'Dollar Index'], ['EURUSD', 'EUR/USD']],
    DXY: [['EURUSD', 'EUR/USD'], ['USDJPY', 'USD/JPY'], ['GC=F', 'Ouro']],
    XAUUSD: [['DXY', 'Dollar Index'], ['USDJPY', 'USD/JPY'], ['SPX', 'S&P 500']],
  };

  const BINANCE_SYM = {
    BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT', XRP: 'XRPUSDT', BNB: 'BNBUSDT',
    ADA: 'ADAUSDT', DOGE: 'DOGEUSDT', AVAX: 'AVAXUSDT', LINK: 'LINKUSDT', DOT: 'DOTUSDT',
    LTC: 'LTCUSDT', TON: 'TONUSDT',
  };

  /* ---------- armazenamento local de notas/níveis ---------- */
  function lerNotas() {
    try { return JSON.parse(localStorage.getItem(K_NOTAS) || '{}') || {}; } catch { return {}; }
  }
  function salvarNota(tk, obj) {
    const all = lerNotas(), k = norm(tk);
    if (!obj || (!obj.sup && !obj.res && !obj.nota)) delete all[k];
    else all[k] = { sup: obj.sup || '', res: obj.res || '', nota: obj.nota || '', em: new Date().toISOString().slice(0, 10) };
    try { localStorage.setItem(K_NOTAS, JSON.stringify(all)); } catch {}
    return all[k] || null;
  }

  function sanitizarCandle(x) {
    if (!x || !Number.isFinite(x.c) || x.c <= 0) return null;
    const c = x.c;
    const o = Number.isFinite(x.o) && x.o > 0 && x.o >= c * 0.25 && x.o <= c * 4 ? x.o : c;
    const baseMin = Math.min(o, c), baseMax = Math.max(o, c);
    const lRaw = Number.isFinite(x.l) && x.l > 0 && x.l >= baseMin * 0.25 ? x.l : baseMin;
    const hRaw = Number.isFinite(x.h) && x.h > 0 && x.h <= baseMax * 4 ? x.h : baseMax;
    return { t: x.t, o, h: Math.max(hRaw, baseMax), l: Math.min(lRaw, baseMin), c, v: Number.isFinite(x.v) ? x.v : 0 };
  }

  /* ---------- busca de candles no Worker ---------- */
  async function fetchCandles(ativo, intervalo = '1d', sig) {
    const key = `${ativo}|${intervalo}`;
    const hit = cacheCandles.get(key);
    if (hit && Date.now() - hit.ts < 600000) return hit.candles;
    const url = `${PUB}/v1/candles?ativo=${encodeURIComponent(ativo)}&intervalo=${encodeURIComponent(intervalo)}`;
    const r = await fetch(url, { signal: sig, cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    const raw = Array.isArray(j?.candles) ? j.candles : [];
    const candles = raw
      .map((x) => (Array.isArray(x) ? { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +(x[5] || 0) } : { t: +x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +(x.v || 0) }))
      .map(sanitizarCandle)
      .filter(Boolean);
    if (candles.length) cacheCandles.set(key, { ts: Date.now(), candles });
    return candles.length ? candles : null;
  }

  async function fetchCandlesJanela(ativo, janela, sig) {
    if (janela === '20A') {
      return (await fetchCandles(ativo, '1d20a', sig)) || (await fetchCandles(ativo, '1w20a', sig)) || (await fetchCandles(ativo, '1d5a', sig));
    }
    if (janela === '5A') {
      return (await fetchCandles(ativo, '1d5a', sig)) || (await fetchCandles(ativo, '1d', sig));
    }
    const c = await fetchCandles(ativo, '1d', sig);
    if (!c) return null;
    return c;
  }

  /* ---------- indicadores técnicos reais ---------- */
  function sma(arr, n) {
    const out = new Array(arr.length).fill(null);
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
      sum += arr[i];
      if (i >= n) sum -= arr[i - n];
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }

  function calcRSI14(closes) {
    if (closes.length < 16) return null;
    let g = 0, l = 0;
    for (let i = 1; i <= 14; i++) {
      const d0 = closes[i] - closes[i - 1];
      if (d0 >= 0) g += d0; else l -= d0;
    }
    let avgG = g / 14, avgL = l / 14;
    for (let i = 15; i < closes.length; i++) {
      const d0 = closes[i] - closes[i - 1];
      avgG = (avgG * 13 + (d0 > 0 ? d0 : 0)) / 14;
      avgL = (avgL * 13 + (d0 < 0 ? -d0 : 0)) / 14;
    }
    if (avgL === 0) return 100;
    return 100 - 100 / (1 + avgG / avgL);
  }

  function calcATR14(candles) {
    if (candles.length < 16) return null;
    const trs = [];
    for (let i = 1; i < candles.length; i++) {
      const cur = candles[i], prev = candles[i - 1];
      trs.push(Math.max(cur.h - cur.l, Math.abs(cur.h - prev.c), Math.abs(cur.l - prev.c)));
    }
    let atr = trs.slice(0, 14).reduce((a, b) => a + b, 0) / 14;
    for (let i = 14; i < trs.length; i++) atr = (atr * 13 + trs[i]) / 14;
    return atr;
  }

  function pearsonCorr(cA, cB, dias = 60) {
    if (!cA?.length || !cB?.length) return null;
    const mapB = new Map();
    for (const x of cB) {
      const dk = new Date(x.t < 1e12 ? x.t * 1000 : x.t).toISOString().slice(0, 10);
      mapB.set(dk, x.c);
    }
    const pares = [];
    for (const x of cA) {
      const dk = new Date(x.t < 1e12 ? x.t * 1000 : x.t).toISOString().slice(0, 10);
      if (mapB.has(dk)) pares.push([x.c, mapB.get(dk)]);
    }
    const sl = pares.slice(-(dias + 1));
    if (sl.length < 20) return null;
    const rA = [], rB = [];
    for (let i = 1; i < sl.length; i++) {
      if (sl[i - 1][0] > 0 && sl[i - 1][1] > 0) {
        rA.push(sl[i][0] / sl[i - 1][0] - 1);
        rB.push(sl[i][1] / sl[i - 1][1] - 1);
      }
    }
    const n = rA.length;
    if (n < 15) return null;
    const mA = rA.reduce((a, b) => a + b, 0) / n;
    const mB = rB.reduce((a, b) => a + b, 0) / n;
    let num = 0, dA = 0, dB = 0;
    for (let i = 0; i < n; i++) {
      const x = rA[i] - mA, y = rB[i] - mB;
      num += x * y; dA += x * x; dB += y * y;
    }
    if (dA <= 0 || dB <= 0) return null;
    return num / Math.sqrt(dA * dB);
  }

  /* ---------- SVG Mini Gráfico de Candles ---------- */
  function downsampleOHLC(candles, maxBars = 130) {
    if (candles.length <= maxBars) return candles;
    const step = candles.length / maxBars;
    const out = [];
    for (let i = 0; i < maxBars; i++) {
      const a = Math.floor(i * step), b = Math.min(candles.length, Math.floor((i + 1) * step));
      const grp = candles.slice(a, Math.max(a + 1, b));
      out.push({
        t: grp[grp.length - 1].t,
        o: grp[0].o,
        h: Math.max(...grp.map((x) => x.h)),
        l: Math.min(...grp.map((x) => x.l)),
        c: grp[grp.length - 1].c,
      });
    }
    return out;
  }

  function renderMiniSvg(allCandlesRaw, janela, casas = 2) {
    const allCandles = Array.isArray(allCandlesRaw) ? allCandlesRaw.map(sanitizarCandle).filter(Boolean) : [];
    if (allCandles.length < 5) return '<p class="ap-mut">Histórico indisponível para esta janela.</p>';
    const closesAll = allCandles.map((x) => x.c);
    const m20All = sma(closesAll, 20), m50All = sma(closesAll, 50), m200All = sma(closesAll, 200);
    const sliceN = janela === '6M' ? 126 : janela === '1A' ? 252 : allCandles.length;
    const startIdx = Math.max(0, allCandles.length - sliceN);
    const visRaw = allCandles.slice(startIdx).map((c, idx) => ({
      ...c,
      m20: m20All[startIdx + idx],
      m50: m50All[startIdx + idx],
      m200: m200All[startIdx + idx],
    }));

    const vis = visRaw.length > 130 ? downsampleOHLC(visRaw, 130).map((b, i, arr) => {
      const origIdx = Math.min(visRaw.length - 1, Math.round((i / Math.max(1, arr.length - 1)) * (visRaw.length - 1)));
      return { ...b, m20: visRaw[origIdx].m20, m50: visRaw[origIdx].m50, m200: visRaw[origIdx].m200 };
    }) : visRaw;

    const W = 640, H = 210, padL = 8, padR = 64, padT = 12, padB = 22;
    const pW = W - padL - padR, pH = H - padT - padB;
    let hi = -Infinity, lo = Infinity;
    for (const c of vis) {
      if (c.h > hi) hi = c.h;
      if (c.l < lo) lo = c.l;
      for (const m of [c.m20, c.m50, c.m200]) {
        if (m != null) { if (m > hi) hi = m; if (m < lo) lo = m; }
      }
    }
    if (!(hi > lo)) { hi = lo * 1.02 + 0.01; }
    const rng = hi - lo;
    const yOf = (v) => padT + ((hi - v) / rng) * pH;
    const xOf = (i) => padL + ((i + 0.5) / vis.length) * pW;
    const bw = Math.max(1.5, Math.min(6, (pW / vis.length) * 0.65));

    const bars = vis.map((c, i) => {
      const x = xOf(i), up = c.c >= c.o, col = up ? '#10b981' : '#ef4444';
      const yH = yOf(c.h), yL = yOf(c.l), yO = yOf(c.o), yC = yOf(c.c);
      const top = Math.min(yO, yC), bh = Math.max(1.2, Math.abs(yC - yO));
      return `<line x1="${x.toFixed(1)}" y1="${yH.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yL.toFixed(1)}" stroke="${col}" stroke-width="1"/><rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="0.5"/>`;
    }).join('');

    const linePath = (prop, col) => {
      let dStr = '';
      vis.forEach((c, i) => {
        if (c[prop] == null) return;
        dStr += (dStr ? 'L' : 'M') + xOf(i).toFixed(1) + ',' + yOf(c[prop]).toFixed(1);
      });
      return dStr ? `<path d="${dStr}" fill="none" stroke="${col}" stroke-width="1.3" opacity="0.9"/>` : '';
    };

    const last = vis[vis.length - 1];
    const yLast = yOf(last.c);
    const dtIni = new Date(vis[0].t < 1e12 ? vis[0].t * 1000 : vis[0].t).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    const dtFim = new Date(last.t < 1e12 ? last.t * 1000 : last.t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' });
    const retJan = vis[0].c > 0 ? (last.c / vis[0].c - 1) * 100 : null;

    return `<div class="fe1593-svg-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="fe1593-svg" role="img" aria-label="Gráfico de candles ${E(janela)}">
        <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>
        <line x1="${padL}" y1="${(padT + pH / 2).toFixed(1)}" x2="${W - padR}" y2="${(padT + pH / 2).toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>
        ${bars}
        ${linePath('m200', '#a78bfa')}
        ${linePath('m50', '#38bdf8')}
        ${linePath('m20', '#f59e0b')}
        <line x1="${padL}" y1="${yLast.toFixed(1)}" x2="${W - padR}" y2="${yLast.toFixed(1)}" stroke="#fbbf24" stroke-width="0.9" stroke-dasharray="3 3" opacity="0.75"/>
        ${Math.abs(yLast - (padT + 9)) >= 14 ? `<text x="${W - padR + 5}" y="${padT + 9}" fill="var(--gf-tx2,#94a3b8)" font-size="10">${E(N(hi, casas))}</text>` : ''}
        ${Math.abs(yLast - (H - padB)) >= 14 ? `<text x="${W - padR + 5}" y="${H - padB}" fill="var(--gf-tx2,#94a3b8)" font-size="10">${E(N(lo, casas))}</text>` : ''}
        <rect x="${W - padR + 2}" y="${(yLast - 8).toFixed(1)}" width="${padR - 4}" height="16" rx="4" fill="#fbbf24"/>
        <text x="${W - padR + 5}" y="${yLast.toFixed(1)}" fill="#0f172a" font-size="10" font-weight="800" dy="3.5">${E(N(last.c, casas))}</text>
        <text x="${padL}" y="${H - 5}" fill="var(--gf-mut,#64748b)" font-size="10">${E(dtIni)}</text>
        <text x="${W - padR - 4}" y="${H - 5}" fill="var(--gf-mut,#64748b)" font-size="10" text-anchor="end">${E(dtFim)}</text>
      </svg>
      <div class="fe1593-leg">
        <span><i style="background:#f59e0b"></i>MM20</span>
        <span><i style="background:#38bdf8"></i>MM50</span>
        <span><i style="background:#a78bfa"></i>MM200</span>
        <span class="fe1593-ret ${(retJan || 0) >= 0 ? 'pos' : 'neg'}">${E(janela)}: <b>${E(Sgn(retJan, 1))}</b></span>
      </div>
    </div>`;
  }

  /* ---------- Régua 52 semanas + Esticamento & ATR ---------- */
  function renderRegua52(candlesRaw, casas = 2) {
    const candles = Array.isArray(candlesRaw) ? candlesRaw.map(sanitizarCandle).filter(Boolean) : [];
    if (candles.length < 20) return '';
    const ano = candles.slice(-252);
    const hi52 = Math.max(...ano.map((x) => x.h));
    const lo52 = Math.min(...ano.map((x) => x.l));
    const last = ano[ano.length - 1];
    const pos52 = hi52 > lo52 ? Math.max(0, Math.min(100, ((last.c - lo52) / (hi52 - lo52)) * 100)) : 50;
    const closes = candles.map((x) => x.c);
    const m20 = sma(closes, 20).at(-1), m50 = sma(closes, 50).at(-1), m200 = sma(closes, 200).at(-1);
    const dist = (m) => (m > 0 ? (last.c / m - 1) * 100 : null);
    const rsi = calcRSI14(closes);
    const atr = calcATR14(candles);
    const atrPct = atr && last.c > 0 ? (atr / last.c) * 100 : null;
    const rngHoje = last.h - last.l;
    const usoAtr = atr > 0 ? (rngHoje / atr) * 100 : null;
    const rsiLbl = rsi == null ? '—' : rsi >= 70 ? `${N(rsi, 0)} (Sobrecomprado)` : rsi <= 30 ? `${N(rsi, 0)} (Sobrevendido)` : `${N(rsi, 0)} (Neutro)`;

    return `<div class="fe1593-regua-box">
      <div class="fe1593-regua-hd"><span>Mín 52s: <b>${E(N(lo52, casas))}</b></span><span class="fe1593-pos52">Posição 52s: <b>${N(pos52, 0)}%</b></span><span>Máx 52s: <b>${E(N(hi52, casas))}</b></span></div>
      <div class="fe1593-bar"><div class="fe1593-fill" style="width:${pos52.toFixed(1)}%"></div><i class="fe1593-pin" style="left:${pos52.toFixed(1)}%"></i></div>
      <div class="fe1593-kpis">
        <div><span>Dist. MM20</span><b class="${(dist(m20) || 0) >= 0 ? 'pos' : 'neg'}">${E(Sgn(dist(m20), 1))}</b></div>
        <div><span>Dist. MM50</span><b class="${(dist(m50) || 0) >= 0 ? 'pos' : 'neg'}">${E(Sgn(dist(m50), 1))}</b></div>
        <div><span>Dist. MM200</span><b class="${(dist(m200) || 0) >= 0 ? 'pos' : 'neg'}">${E(Sgn(dist(m200), 1))}</b></div>
        <div><span>RSI (14)</span><b>${E(rsiLbl)}</b></div>
        <div><span>ATR (14d)</span><b>${atr != null ? `${E(N(atr, casas))} (${N(atrPct, 1)}%)` : '—'}</b></div>
        <div><span>Range hoje / ATR</span><b>${usoAtr != null ? `${N(usoAtr, 0)}%` : '—'}</b></div>
      </div>
    </div>`;
  }

  /* ---------- Bloco de Notas & Níveis salvos ---------- */
  function htmlNotas(tk) {
    const k = norm(tk), n = lerNotas()[k] || {};
    const tem = !!(n.sup || n.res || n.nota);
    return `<details class="ap-card fe1593-card fe1593-notas"${tem ? ' open' : ''} data-fe1593-notas="${E(k)}">
      <summary><span>📝 Níveis &amp; Plano Rápido (${E(tk)})</span>${tem ? '<small class="fe1593-badge ok">Salvo</small>' : '<small class="ap-mut">Toque para anotar</small>'}</summary>
      <div class="fe1593-nform">
        <div class="fe1593-n2">
          <label>Suporte<input type="text" data-fe1593-in="sup" value="${E(n.sup || '')}" placeholder="Ex: 36,50"></label>
          <label>Resistência<input type="text" data-fe1593-in="res" value="${E(n.res || '')}" placeholder="Ex: 41,20"></label>
        </div>
        <label>Nota / Plano do dia<textarea rows="2" data-fe1593-in="nota" placeholder="Ex: Observar rompimento com volume acima da MM20…">${E(n.nota || '')}</textarea></label>
        <div class="fe1593-nacts">
          <button type="button" class="btn s" data-fe1593-salvar="${E(k)}">Salvar níveis</button>
          ${tem ? `<button type="button" class="btn s" data-fe1593-limpar="${E(k)}">Limpar</button>` : ''}
          <span class="ap-mut" data-fe1593-msg>${n.em ? 'Atualizado em ' + E(n.em) : ''}</span>
        </div>
      </div>
    </details>`;
  }

  /* ---------- Preço auxiliar (ao vivo ou último candle) ---------- */
  async function precoOuCandle(tk, sig) {
    try {
      // v1652: TRM.melhorPx já devolve o preço único (DiarioPreco) para ações.
      const q = w.TRM?.melhorPx?.(tk);
      if (q && q.px > 0) return { px: +q.px, fonte: q.fonte || 'Ao vivo' };
    } catch {}
    try {
      // v1652: sem TRM, o próprio preço único (moedas de 6 letras ficam com as Cotações abaixo).
      if (!/^[A-Z]{6}$/.test(norm(tk))) { const q = w.DiarioPreco?.get?.(tk); if (q && q.px > 0) return { px: +q.px, fonte: q.fonte || 'Preço único' }; }
    } catch {}
    try {
      const d0 = w.CQ?.d;
      if (d0) {
        const k = norm(tk), kPar = k.length === 6 ? k.slice(0, 3) + '/' + k.slice(3) : '';
        const h = d0[tk] || d0[k] || (kPar && d0[kPar]);
        if (h && Number(h.ult ?? h.px) > 0) return { px: Number(h.ult ?? h.px), fonte: 'Cotações ao vivo' };
      }
    } catch {}
    const c = await fetchCandles(tk, '1d', sig);
    if (c?.length) return { px: c[c.length - 1].c, fonte: 'Último fechamento' };
    return null;
  }

  /* ---------- 1) Arbitragem ADR × B3 ---------- */
  async function renderArbitragemAdr(tk, box, sig) {
    const conv = ADR_CONV[norm(tk)];
    if (!conv) return;
    box.innerHTML = '<p class="ap-mut">Calculando paridade ADR × B3 ao vivo…</p>';
    const [pAdr, pB3, pFx] = await Promise.all([
      precoOuCandle(tk, sig),
      precoOuCandle(conv.b3, sig),
      precoOuCandle('USDBRL', sig),
    ]);
    if (sig.aborted) return;
    if (!pAdr || !pB3 || !pFx) {
      box.innerHTML = '<p class="ap-mut">Sem cotações simultâneas suficientes para calcular a paridade agora.</p>';
      return;
    }
    const paridadeB3 = (pAdr.px * pFx.px) / conv.fator;
    const spreadPct = ((paridadeB3 / pB3.px) - 1) * 100;
    const cls = spreadPct > 0.15 ? 'pos' : spreadPct < -0.15 ? 'neg' : '';
    const sinalTxt = spreadPct > 0.15 ? `NY ${Sgn(spreadPct, 2)} acima da B3` : spreadPct < -0.15 ? `NY ${Sgn(spreadPct, 2)} abaixo da B3` : `Em linha (${Sgn(spreadPct, 2)})`;
    box.innerHTML = `<div class="fe1593-hd"><h4>⚖️ Arbitragem ADR × B3 (${E(tk)} ↔ ${E(conv.b3)})</h4><span class="fe1593-badge ${cls}">${E(sinalTxt)}</span></div>
      <div class="fe1593-kpis">
        <div><span>${E(tk)} (NY)</span><b>US$ ${E(N(pAdr.px, 2))}</b></div>
        <div><span>USD/BRL</span><b>R$ ${E(N(pFx.px, 4))}</b></div>
        <div><span>Fator conversão</span><b>${conv.fator} ${E(conv.b3)} / ADR</b></div>
        <div><span>Paridade implícita</span><b>R$ ${E(N(paridadeB3, 2))}</b></div>
        <div><span>${E(conv.b3)} (B3)</span><b>R$ ${E(N(pB3.px, 2))}</b></div>
        <div><span>Prêmio / Desconto</span><b class="${cls}">${E(Sgn(spreadPct, 2))}</b></div>
      </div>`;
  }

  /* ---------- 2) Força Relativa EUA vs Setor & SPY ---------- */
  async function renderForcaRelativaUS(tk, cAtivo, box, sig) {
    const etf = SETOR_ETF_US[norm(tk)] || 'SPY';
    const [cEtf, cSpy] = await Promise.all([
      fetchCandles(etf, '1d', sig),
      etf !== 'SPY' ? fetchCandles('SPY', '1d', sig) : Promise.resolve(null),
    ]);
    if (sig.aborted || !cAtivo?.length || !cEtf?.length) { box.innerHTML = ''; return; }
    const ret = (c, d0) => {
      if (!c || c.length < d0 + 1) return null;
      const a = c[c.length - 1].c, b = c[c.length - 1 - d0].c;
      return b > 0 ? (a / b - 1) * 100 : null;
    };
    const linha = (nome, d0) => {
      const rA = ret(cAtivo, d0), rE = ret(cEtf, d0), rS = cSpy ? ret(cSpy, d0) : rE;
      const alfaE = rA != null && rE != null ? rA - rE : null;
      const alfaS = rA != null && rS != null ? rA - rS : null;
      return `<div><span>${nome} (${E(tk)})</span><b class="${(rA || 0) >= 0 ? 'pos' : 'neg'}">${E(Sgn(rA, 1))}</b></div>` +
        `<div><span>Alpha vs ${E(etf)}</span><b class="${(alfaE || 0) >= 0 ? 'pos' : 'neg'}">${E(Sgn(alfaE, 1))}</b></div>` +
        (etf !== 'SPY' ? `<div><span>Alpha vs SPY</span><b class="${(alfaS || 0) >= 0 ? 'pos' : 'neg'}">${E(Sgn(alfaS, 1))}</b></div>` : '');
    };
    box.innerHTML = `<div class="fe1593-hd"><h4>📊 Força Relativa vs. Setor (${E(etf)}) &amp; S&amp;P 500</h4></div>
      <div class="fe1593-kpis">${linha('1 mês', 21)}${linha('3 meses', 63)}${linha('12 meses', 250)}</div>`;
  }

  /* ---------- 3) Moedas (FX): Carry Trade + Correlações 60d ---------- */
  async function getMacroTaxas(sig) {
    if (macroCache && Date.now() - macroTs < 900000) return macroCache;
    try {
      // v1652: Selic e Fed do módulo central (DiarioDados.macro), os mesmos de todas as telas. Os campos lidos antes
      // (/v1/macro mercados.fed.valor e /v1/juros rJ.fed) não existiam. Com o módulo, /v1/juros não é pedido aqui.
      const D = w.DiarioDados;
      const [rJ, rM] = await Promise.all([
        D?.carregar ? D.carregar().then(() => null).catch(() => null) : fetch(`${PUB}/v1/juros`, { signal: sig }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`${PUB}/v1/macro`, { signal: sig }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      const taxas = {};
      const cSelic = D?.macro?.selic?.(), cFed = D?.macro?.fed?.();
      const selic = Number(cSelic?.v ?? rJ?.selic?.taxa ?? rJ?.selic?.v ?? rJ?.selic ?? rM?.brasil?.selic?.valor ?? rM?.brasil?.selic);
      if (Number.isFinite(selic) && selic > 0) taxas.BRL = { v: selic, nome: 'Selic' };
      const fed = Number(cFed?.v ?? rM?.mercados?.fed?.valor ?? rM?.mercados?.us_rate ?? rJ?.fed);
      if (Number.isFinite(fed) && fed > 0) taxas.USD = { v: fed, nome: cFed?.texto ? 'Fed Funds (' + cFed.texto + ')' : 'Fed Funds' };
      const bce = Number(rM?.mercados?.bce?.valor ?? rM?.mercados?.ecb);
      if (Number.isFinite(bce) && bce > 0) taxas.EUR = { v: bce, nome: 'BCE' };
      const boe = Number(rM?.mercados?.boe?.valor);
      if (Number.isFinite(boe) && boe > 0) taxas.GBP = { v: boe, nome: 'BoE' };
      const boj = Number(rM?.mercados?.boj?.valor);
      if (Number.isFinite(boj)) taxas.JPY = { v: boj, nome: 'BoJ' };
      macroCache = taxas; macroTs = Date.now();
      return taxas;
    } catch { return {}; }
  }

  async function renderFxExtras(tk, cAtivo, box, sig) {
    const k = norm(tk);
    const base = k.length === 6 ? k.slice(0, 3) : k;
    const cot = k.length === 6 ? k.slice(3) : '';
    const drivers = FX_DRIVERS[k] || [['DXY', 'Dollar Index'], ['USDBRL', 'USD/BRL'], ['SPX', 'S&P 500']];
    const [taxas, ...cDrv] = await Promise.all([
      getMacroTaxas(sig),
      ...drivers.map(([s]) => fetchCandles(s, '1d', sig).catch(() => null)),
    ]);
    if (sig.aborted) return;

    let carryHtml = '';
    if (taxas[base] && taxas[cot]) {
      const diff = taxas[cot].v - taxas[base].v;
      carryHtml = `<div class="fe1593-sub"><b>Diferencial de Juros (Carry Trade):</b> ${E(taxas[cot].nome)} (${N(taxas[cot].v, 2)}%) − ${E(taxas[base].nome)} (${N(taxas[base].v, 2)}%) = <b class="${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : ''}${N(diff, 2)} p.p.</b></div>`;
    } else if (taxas[base] || taxas[cot]) {
      const t = taxas[cot] || taxas[base];
      carryHtml = `<div class="fe1593-sub"><b>Taxa básica de referência:</b> ${E(t.nome)} em <b>${N(t.v, 2)}% a.a.</b></div>`;
    }

    const corrCards = drivers.map(([sym, nome], i) => {
      const r = pearsonCorr(cAtivo, cDrv[i], 60);
      const cls = r == null ? '' : r >= 0.45 ? 'pos' : r <= -0.45 ? 'neg' : '';
      return `<button type="button" class="fe1593-drv" data-fe1593-ir="${E(sym)}"><span>${E(nome)}</span><b class="${cls}">${r != null ? (r >= 0 ? '+' : '') + N(r, 2) : '—'}</b></button>`;
    }).join('');

    box.innerHTML = `<div class="fe1593-hd"><h4>💱 Carry Trade &amp; Correlação 60d (Drivers)</h4></div>
      ${carryHtml}
      <div class="fe1593-drvs">${corrCards}</div>`;
  }

  /* ---------- 4) Cripto: Alavancagem Binance Futures + ATH + Correlação ---------- */
  async function renderCriptoExtras(tk, cAtivo, box, sig) {
    const k = norm(tk).replace(/(USDT|USD|BRL|EUR)$/, '');
    const sym = BINANCE_SYM[k] || `${k}USDT`;
    const [prem, oi, ls, cNdx, cDxy, c5a] = await Promise.all([
      fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${sym}`, { signal: sig }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${sym}`, { signal: sig }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=1h&limit=1`, { signal: sig }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetchCandles('NDX', '1d', sig).catch(() => null),
      fetchCandles('DXY', '1d', sig).catch(() => null),
      fetchCandles(k, '1d5a', sig).catch(() => null),
    ]);
    if (sig.aborted) return;

    const fr = prem?.lastFundingRate != null ? Number(prem.lastFundingRate) * 100 : null;
    const frAnual = fr != null ? fr * 3 * 365 : null;
    const markPx = prem?.markPrice != null ? Number(prem.markPrice) : (cAtivo?.at(-1)?.c || null);
    const oiQty = oi?.openInterest != null ? Number(oi.openInterest) : null;
    const oiUsd = oiQty && markPx ? oiQty * markPx : null;
    const lsRec = Array.isArray(ls) ? ls[0] : null;
    const longPct = lsRec?.longAccount != null ? Number(lsRec.longAccount) * 100 : null;
    const shortPct = lsRec?.shortAccount != null ? Number(lsRec.shortAccount) * 100 : null;

    let sqLbl = 'Alavancagem equilibrada', sqCls = '';
    if (fr != null && fr >= 0.03) { sqLbl = '⚠ Funding alto (risco de Long Squeeze)'; sqCls = 'neg'; }
    else if (fr != null && fr <= -0.02) { sqLbl = '⚡ Funding negativo (risco de Short Squeeze)'; sqCls = 'pos'; }

    const athCandles = c5a?.length ? c5a : cAtivo;
    const ath = athCandles?.length ? Math.max(...athCandles.map((x) => x.h)) : null;
    const distAth = ath && markPx ? ((markPx / ath) - 1) * 100 : null;
    const corrNdx = pearsonCorr(cAtivo, cNdx, 60);
    const corrDxy = pearsonCorr(cAtivo, cDxy, 60);

    const fmtBi = (v) => (v == null ? '—' : v >= 1e9 ? `US$ ${N(v / 1e9, 2)} bi` : `US$ ${N(v / 1e6, 0)} mi`);

    box.innerHTML = `<div class="fe1593-hd"><h4>⚡ Termômetro Cripto (Binance Futures · ${E(sym)})</h4><span class="fe1593-badge ${sqCls}">${E(sqLbl)}</span></div>
      <div class="fe1593-kpis">
        <div><span>Funding Rate (8h)</span><b class="${(fr || 0) > 0.03 ? 'neg' : (fr || 0) < 0 ? 'pos' : ''}">${fr != null ? `${fr >= 0 ? '+' : ''}${N(fr, 4)}%` : '—'}</b></div>
        <div><span>Funding Anualizado</span><b>${frAnual != null ? `${frAnual >= 0 ? '+' : ''}${N(frAnual, 1)}% a.a.` : '—'}</b></div>
        <div><span>Open Interest</span><b>${E(fmtBi(oiUsd))}</b></div>
        <div><span>Long / Short (1h)</span><b>${longPct != null ? `${N(longPct, 0)}% / ${N(shortPct, 0)}%` : '—'}</b></div>
        <div><span>Distância Máx. 5A</span><b class="${(distAth || 0) > -10 ? 'pos' : 'neg'}">${E(Sgn(distAth, 1))}</b></div>
        <div><span>Corr. 60d (NDX / DXY)</span><b>${corrNdx != null ? N(corrNdx, 2) : '—'} / ${corrDxy != null ? N(corrDxy, 2) : '—'}</b></div>
      </div>`;
  }

  /* ---------- v1683: Desempenho e risco (todas as classes) ----------
   * Conta no aparelho, com 5 anos de candles diários do próprio ativo e 2 anos da referência (Ibovespa ou S&P 500).
   * Preço sem proventos. Toda estatística sai com período e número de pregões. */
  const REF = { br: ['IBOV', 'Ibovespa'], fii: ['IBOV', 'Ibovespa'], etf: ['IBOV', 'Ibovespa'], us: ['SPX', 'S&P 500'], adr: ['SPX', 'S&P 500'], cripto: ['SPX', 'S&P 500'], commodity: ['SPX', 'S&P 500'], moeda: ['IBOV', 'Ibovespa'] };
  /* Candle do futuro da B3 vem do ativo de referência: a tela precisa dizer. */
  const HIST_DE = { WIN: 'Ibovespa à vista', IND: 'Ibovespa à vista', WDO: 'dólar à vista', DOL: 'dólar à vista' };
  const diaDe = (x) => new Date(x.t < 1e12 ? x.t * 1000 : x.t).toISOString().slice(0, 10);
  const media = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const desvio = (a) => { const m = media(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  function desempenho(raw, ref, classe) {
    const c = (raw || []).map(sanitizarCandle).filter(Boolean);
    if (c.length < 30) return null;
    const n = c.length, ult = c[n - 1], hoje = diaDe(ult), anoDias = classe === 'cripto' ? 365 : 252;
    /* preço do último pregão até a data pedida; null se o histórico não chega lá */
    const ate = (alvo) => { if (diaDe(c[0]) > alvo) return null; let r = null; for (const x of c) { if (diaDe(x) > alvo) break; r = x; } return r; };
    const volta = (meses, dias = 0) => {
      const d0 = new Date(hoje + 'T12:00:00Z'), dia = d0.getUTCDate();
      if (dias) d0.setUTCDate(dia - dias);
      else { d0.setUTCDate(1); d0.setUTCMonth(d0.getUTCMonth() - meses); d0.setUTCDate(Math.min(dia, new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 0)).getUTCDate())); }
      return ate(d0.toISOString().slice(0, 10));
    };
    const ret = (b) => (b && b !== ult ? (ult.c / b.c - 1) * 100 : null);
    const ini5 = c[0], anos = (Date.parse(hoje) - Date.parse(diaDe(ini5))) / 31557600000;
    const retornos = { semana: ret(volta(0, 7)), mes: ret(volta(1)), tri: ret(volta(3)), sem: ret(volta(6)), ano: ret(ate(+hoje.slice(0, 4) - 1 + '-12-31')), m12: ret(volta(12)), a5: anos >= 4.8 ? ret(ini5) : null };
    const a = c.slice(-anoDias - 1), d = [];
    for (let i = 1; i < a.length; i++) d.push({ r: (a[i].c / a[i - 1].c - 1) * 100, dia: diaDe(a[i]) });
    const rs = d.map((x) => x.r), anual = (l) => (l.length >= 15 ? desvio(l) * Math.sqrt(anoDias) : null);
    const queda = (l) => { let p = l[0].c, q = 0; for (const x of l) { p = Math.max(p, x.c); q = Math.min(q, x.c / p - 1); } return q * 100; };
    const ord = [...rs].sort((x, y) => x - y);
    let seq = 0; for (let i = rs.length - 1; i >= 0; i--) { const s = Math.sign(rs[i]); if (!s || (seq && Math.sign(seq) !== s)) break; seq += s; }
    const max5 = Math.max(...c.map((x) => x.h));
    /* volume: só pregões completos (o de hoje pode estar pela metade) */
    const comp = c.slice(0, -1).filter((x) => x.v > 0).slice(-20);
    const vol = comp.length === 20 ? { med: media(comp.map((x) => x.v)), fin: media(comp.map((x) => x.v * x.c)), ult: comp[19].v / media(comp.map((x) => x.v)) } : null;
    let beta = null, corr = null, nRef = 0;
    if (ref?.length) {
      const m = new Map(ref.map((x) => [diaDe(x), x.c])), p = a.filter((x) => m.has(diaDe(x))).map((x) => [x.c, m.get(diaDe(x))]), A = [], B = [];
      for (let i = 1; i < p.length; i++) { A.push(p[i][0] / p[i - 1][0] - 1); B.push(p[i][1] / p[i - 1][1] - 1); }
      nRef = A.length;
      if (nRef >= 60) { const mA = media(A), mB = media(B); let cov = 0, vB = 0, vA = 0; A.forEach((x, i) => { cov += (x - mA) * (B[i] - mB); vB += (B[i] - mB) ** 2; vA += (x - mA) ** 2; }); if (vB > 0 && vA > 0) { beta = cov / vB; corr = cov / Math.sqrt(vA * vB); } }
    }
    /* mês corrente nos anos anteriores: fechamento do mês contra o fechamento do mês anterior */
    const fim = new Map(); for (const x of c) fim.set(diaDe(x).slice(0, 7), x.c);
    const mm = hoje.slice(5, 7), mesR = [];
    for (const [k, v] of fim) { if (k.slice(5) !== mm || k === hoje.slice(0, 7)) continue; const y = +k.slice(0, 4), ant = fim.get(mm === '01' ? y - 1 + '-12' : y + '-' + String(+mm - 1).padStart(2, '0')); if (ant) mesR.push((v / ant - 1) * 100); }
    return { retornos, pregoes: rs.length, anos: Math.round(anos * 10) / 10, volat21: anual(rs.slice(-21)), volat: rs.length >= 200 ? anual(rs) : null, queda12: queda(a), queda5: anos >= 4.8 ? queda(c) : null, distMax: (ult.c / max5 - 1) * 100,
      altas: rs.filter((x) => x > 0).length / rs.length * 100, seq, melhor: d.reduce((x, y) => (y.r > x.r ? y : x)), pior: d.reduce((x, y) => (y.r < x.r ? y : x)), var95: rs.length >= 100 ? ord[Math.floor(ord.length * 0.05)] : null, vol, beta, corr, nRef, mes: mesR.length >= 3 ? { n: mesR.length, media: media(mesR), pos: mesR.filter((x) => x > 0).length } : null, em: hoje };
  }
  const cor = (v) => (v == null ? '' : v >= 0 ? 'pos' : 'neg');
  const mi = (v) => (v >= 1e9 ? N(v / 1e9, 2) + ' bi' : v >= 1e6 ? N(v / 1e6, 1) + ' mi' : v >= 1e3 ? N(v / 1e3, 0) + ' mil' : N(v, 0));
  function htmlDesempenho(x, tk, classe, refNome) {
    if (!x) return '';
    const dm = (s) => s.slice(8) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4), R = x.retornos;
    const kv = (t, v, k = '', dica = '') => (v == null || v === '' ? '' : `<div${dica ? ` title="${E(dica)}"` : ''}><span>${E(t)}</span><b class="${k}">${E(v)}</b></div>`);
    const p = (t, v, dica) => (v == null ? '' : kv(t, Sgn(v, Math.abs(v) >= 100 ? 0 : 1), cor(v), dica));
    const mes = new Date(x.em + 'T12:00:00Z').toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });
    const finUn = classe === 'us' || classe === 'adr' || classe === 'cripto' ? 'US$ ' : 'R$ ', comFin = ['br', 'fii', 'us', 'adr', 'cripto'].includes(classe);
    return `<div class="fe1593-hd"><h4>Desempenho e risco</h4><small class="ap-mut">até ${E(dm(x.em))} · preço, sem proventos</small></div>
      <h5 class="fe1683-t">Quanto rendeu</h5><div class="fe1593-kpis">${p('1 semana', R.semana)}${p('1 mês', R.mes)}${p('3 meses', R.tri)}${p('6 meses', R.sem)}${p('No ano', R.ano)}${p('12 meses', R.m12)}${p('5 anos', R.a5)}</div>
      <h5 class="fe1683-t">Quanto balança <small>(${x.pregoes} pregões)</small></h5><div class="fe1593-kpis">${kv('Volatilidade 12 meses', x.volat == null ? null : N(x.volat, 1) + '% a.a.')}${kv('Volatilidade 21 dias', x.volat21 == null ? null : N(x.volat21, 1) + '% a.a.')}${p('Maior queda em 12 meses', x.queda12, 'Do topo ao fundo, pelo fechamento')}${p('Maior queda em 5 anos', x.queda5, 'Do topo ao fundo, pelo fechamento')}${p('Do topo de ' + (x.anos >= 4.8 ? '5 anos' : N(x.anos, 1) + ' anos'), x.distMax)}${kv('Dia ruim (1 em cada 20)', x.var95 == null ? null : Sgn(x.var95, 1) + ' ou pior', 'neg', 'Em 5% dos pregões do período o ativo caiu isso ou mais. Passado, não garantia.')}${x.melhor ? kv('Melhor dia', Sgn(x.melhor.r, 1) + ' · ' + dm(x.melhor.dia), 'pos') : ''}${x.pior ? kv('Pior dia', Sgn(x.pior.r, 1) + ' · ' + dm(x.pior.dia), 'neg') : ''}</div>
      <h5 class="fe1683-t">Ritmo e companhia</h5><div class="fe1593-kpis">${kv('Pregões em alta (12 m)', N(x.altas, 0) + '%')}${kv('Sequência', x.seq ? Math.abs(x.seq) + (Math.abs(x.seq) > 1 ? ' dias de ' : ' dia de ') + (x.seq > 0 ? 'alta' : 'queda') : null, cor(x.seq))}${x.beta == null ? '' : kv('Beta × ' + refNome, N(x.beta, 2), '', 'Quanto o ativo costuma andar quando a referência anda 1%. ' + x.nRef + ' pregões.')}${x.corr == null ? '' : kv('Correlação × ' + refNome, (x.corr > 0 ? '+' : '') + N(x.corr, 2), '', x.nRef + ' pregões em comum')}${x.vol && classe !== 'moeda' && classe !== 'futuro' ? kv('Volume médio (20 pregões)', mi(x.vol.med)) + (comFin ? kv('Giro médio por dia', finUn + mi(x.vol.fin)) : '') + kv('Último pregão completo', N(x.vol.ult, 1) + '× a média', '', 'Volume contra a média de 20 pregões') : ''}${x.mes ? kv(mes[0].toUpperCase() + mes.slice(1) + ' em outros anos', Sgn(x.mes.media, 1) + ' · subiu ' + x.mes.pos + ' de ' + x.mes.n, cor(x.mes.media), 'Média do mês. Só ' + x.mes.n + ' anos: amostra pequena, não é previsão.') : ''}</div>
      ${x.mes ? `<p class="ap-mut">Mês em outros anos: só ${x.mes.n} casos, amostra pequena. Passado não garante futuro.</p>` : ''}`;
  }
  async function pintaDesempenho(tk, cls, box, sig) {
    const [ref, nome] = cls === 'indice' ? (/^(IBOV|\^BVSP|SPX)$/.test(tk) ? [null, ''] : ['SPX', 'S&P 500']) : /^(WIN|IND)/.test(tk) ? ['SPX', 'S&P 500'] : REF[cls] || (/\d$/.test(tk) ? REF.br : ['IBOV', 'Ibovespa']);
    const [c5, cr] = await Promise.all([fetchCandles(tk, '1d5a', sig).catch(() => null), ref && ref !== tk ? fetchCandles(ref, '1d', sig).catch(() => null) : null]);
    if (sig.aborted || !box.isConnected) return;
    const h = htmlDesempenho(desempenho(c5 || (await fetchCandles(tk, '1d', sig).catch(() => null)), cr, cls), tk, cls, nome);
    if (h && box.__h !== h) { box.innerHTML = h; box.__h = h; }
  }

  /* ---------- HTML principal do slot ---------- */
  function htmlSlot(tk, classe) {
    const k = norm(tk);
    /* v1681: abertura, máxima, mínima, volume… do dia, para todas as classes. Fica escondido enquanto não há dado. */
    const dia = w.DiarioHoverCotacao?.htmlDia?.(k) || '';
    return `<section class="dia1681" data-dia1681="${E(k)}" aria-label="O dia do ativo"${dia ? '' : ' hidden'}>${dia}</section><section class="ap-card fe1593-card" data-fe1593-root="${E(k)}" data-fe1593-cls="${E(classe || '')}" data-fe1593-jan="1A">
      <div class="fe1593-hd">
        <h3>📈 Gráfico Rápido &amp; Raio-X Técnico</h3>
        <div class="fe1593-jabs" role="tablist">
          ${['6M', '1A', '5A', '20A'].map((j) => `<button type="button" data-fe1593-janbtn="${j}" aria-selected="${j === '1A'}">${j}</button>`).join('')}
        </div>
      </div>
      <div class="fe1593-chart"><p class="ap-mut">Carregando candles diários…</p></div>
      <button type="button" class="btn s gpr-abrir" data-abrir-grafico="${E(k)}" data-nome="${E(k)}">Abrir gráfico completo</button>
      <div class="fe1593-regua"></div>
      ${HIST_DE[k.slice(0, 3)] && classe === 'futuro' ? `<p class="ap-mut">Gráfico, 52 semanas e desempenho usam o ${HIST_DE[k.slice(0, 3)]}, que tem histórico contínuo. O preço do contrato está no topo.</p>` : ''}
      <div class="fe1593-cls-extra"></div>
      <div class="fe1683-dr"></div>
    </section>${htmlNotas(tk)}`;
  }

  /* ---------- Hidratação assíncrona ---------- */
  async function carregarSlot(rootEl, janela) {
    if (!rootEl || !rootEl.isConnected) return;
    const tk = rootEl.dataset.fe1593Root;
    const cls = rootEl.dataset.fe1593Cls || '';
    if (!tk) return;
    rootEl._ctrl?.abort();
    const ctrl = new AbortController();
    rootEl._ctrl = ctrl;
    const sig = ctrl.signal;

    const chartBox = rootEl.querySelector('.fe1593-chart');
    const reguaBox = rootEl.querySelector('.fe1593-regua');
    const extraBox = rootEl.querySelector('.fe1593-cls-extra');
    const casas = cls === 'moeda' ? 4 : /^(WIN|IND|IBOV)/.test(tk) ? 0 : 2;

    if (chartBox) chartBox.innerHTML = `<p class="ap-mut">Carregando janela ${E(janela)}…</p>`;
    const candlesJan = await fetchCandlesJanela(tk, janela, sig).catch(() => null);
    if (sig.aborted || !rootEl.isConnected) return;
    if (chartBox) chartBox.innerHTML = renderMiniSvg(candlesJan, janela, casas);

    // Régua 52s e extras de classe usam candles 1d (carregados 1 vez)
    if (!rootEl.dataset.fe1593Hydrated) {
      rootEl.dataset.fe1593Hydrated = '1';
      const c1d = janela === '1A' || janela === '6M' ? candlesJan : await fetchCandles(tk, '1d', sig).catch(() => null);
      if (sig.aborted || !rootEl.isConnected) return;
      if (reguaBox && c1d?.length) reguaBox.innerHTML = renderRegua52(c1d, casas);
      const drBox = rootEl.querySelector('.fe1683-dr');
      if (drBox) void pintaDesempenho(tk, cls, drBox, sig).catch(() => {});
      if (extraBox) {
        if (cls === 'adr' || ADR_CONV[tk]) void renderArbitragemAdr(tk, extraBox, sig);
        else if (cls === 'us') void renderForcaRelativaUS(tk, c1d, extraBox, sig);
        else if (cls === 'moeda') void renderFxExtras(tk, c1d, extraBox, sig);
        else if (cls === 'cripto') void renderCriptoExtras(tk, c1d, extraBox, sig);
      }
    }
  }

  function hidratar(container) {
    if (!container) return;
    const rootEl = container.querySelector('[data-fe1593-root]');
    if (!rootEl || rootEl.dataset.fe1593Init === '1') return;
    rootEl.dataset.fe1593Init = '1';
    void carregarSlot(rootEl, rootEl.dataset.fe1593Jan || '1A');
  }

  /* ---------- Eventos delegados ---------- */
  d.addEventListener('click', (ev) => {
    const jb = ev.target?.closest?.('[data-fe1593-janbtn]');
    if (jb) {
      const rootEl = jb.closest('[data-fe1593-root]');
      if (!rootEl) return;
      const j = jb.dataset.fe1593Janbtn;
      rootEl.dataset.fe1593Jan = j;
      rootEl.querySelectorAll('[data-fe1593-janbtn]').forEach((b) => b.setAttribute('aria-selected', String(b === jb)));
      void carregarSlot(rootEl, j);
      return;
    }
    const sv = ev.target?.closest?.('[data-fe1593-salvar],[data-fe1593-limpar]');
    if (sv) {
      const box = sv.closest('[data-fe1593-notas]');
      if (!box) return;
      const tk = sv.dataset.fe1593Salvar || sv.dataset.fe1593Limpar;
      if (sv.dataset.fe1593Limpar) {
        salvarNota(tk, null);
        box.querySelectorAll('[data-fe1593-in]').forEach((i) => { i.value = ''; });
        const msg = box.querySelector('[data-fe1593-msg]');
        if (msg) msg.textContent = 'Níveis limpos.';
      } else {
        const obj = {
          sup: box.querySelector('[data-fe1593-in="sup"]')?.value?.trim() || '',
          res: box.querySelector('[data-fe1593-in="res"]')?.value?.trim() || '',
          nota: box.querySelector('[data-fe1593-in="nota"]')?.value?.trim() || '',
        };
        salvarNota(tk, obj);
        const msg = box.querySelector('[data-fe1593-msg]');
        if (msg) msg.textContent = 'Salvo neste aparelho ✓';
      }
      return;
    }
    const ir = ev.target?.closest?.('[data-fe1593-ir]');
    if (ir) {
      const tk = ir.dataset.fe1593Ir;
      if (tk && w.DiarioFicha?.abrir) w.DiarioFicha.abrir(tk);
    }
  });

  /* ---------- CSS ---------- */
  const st = d.createElement('style');
  st.textContent = `
    .fe1593-card{margin:10px 0}
    .fe1593-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
    .fe1593-hd h3,.fe1593-hd h4{margin:0;font-size:13.5px;font-weight:700}
    .fe1593-jabs{display:flex;gap:4px}
    .fe1593-jabs button{min-height:40px;min-width:40px;padding:3px 9px;border-radius:8px;border:1px solid var(--bd,rgba(255,255,255,.12));background:transparent;color:var(--mut,#94a3b8);font-size:11.5px;font-weight:700;cursor:pointer}
    .fe1593-jabs button[aria-selected="true"]{background:rgba(245,158,11,.18);border-color:rgba(245,158,11,.5);color:#fbbf24}
    .fe1593-svg-wrap{background:var(--gf-l2,rgba(2,6,23,.45));border:1px solid var(--bd,rgba(255,255,255,.07));border-radius:10px;padding:6px}
    .fe1593-svg{width:100%;height:auto;display:block}
    .fe1593-leg{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:11px;color:var(--gf-tx2,#94a3b8);padding:4px 4px 0}
    .fe1593-leg i{display:inline-block;width:10px;height:2px;margin-right:4px;vertical-align:middle}
    .fe1593-ret{margin-left:auto}
    .fe1593-regua-box{margin-top:10px;padding-top:10px;border-top:1px solid var(--bd,rgba(255,255,255,.07))}
    .fe1593-regua-hd{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--gf-tx2,#94a3b8);margin-bottom:6px;flex-wrap:wrap}
    .fe1593-bar{position:relative;height:7px;border-radius:999px;background:rgba(148,163,184,.18);overflow:visible;margin-bottom:10px}
    .fe1593-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#ef4444,#f59e0b,#10b981)}
    .fe1593-pin{position:absolute;top:-3px;width:13px;height:13px;border-radius:50%;background:#fff;border:2px solid #f59e0b;transform:translateX(-50%)}
    .fe1593-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:6px 10px;margin-top:6px}
    .fe1593-kpis > div{background:rgba(255,255,255,.03);border:1px solid var(--bd,rgba(255,255,255,.06));border-radius:8px;padding:6px 8px}
    .fe1593-kpis span{display:block;font-size:11px;color:var(--gf-tx2,#94a3b8)}
    .fe1593-kpis b{font-size:12.5px;font-variant-numeric:tabular-nums}
    .fe1683-dr{margin-top:10px;padding-top:10px;border-top:1px solid var(--bd,rgba(255,255,255,.07))}.fe1683-dr:empty{display:none}
    .fe1683-t{margin:10px 0 2px;font-size:12px;font-weight:700;color:var(--gf-tx2,#cbd5e1)}.fe1683-t small{font-weight:500}
    .fe1593-cls-extra{margin-top:10px;padding-top:10px;border-top:1px solid var(--bd,rgba(255,255,255,.07))}
    .fe1593-cls-extra:empty{display:none;margin:0;padding:0;border:0}
    .fe1593-badge{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(148,163,184,.15);color:var(--gf-tx,#e2e8f0)}
    .fe1593-badge.pos,.fe1593-badge.ok{background:rgba(16,185,129,.16);color:#34d399}
    .fe1593-badge.neg{background:rgba(239,68,68,.16);color:#f87171}
    .fe1593-card .pos{color:#34d399}.fe1593-card .neg{color:#f87171}
    .fe1593-sub{font-size:12.5px;margin:4px 0 8px;color:#cbd5e1}
    .fe1593-drvs{display:flex;flex-wrap:wrap;gap:6px}
    .fe1593-drv{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:9px;border:1px solid var(--bd,rgba(255,255,255,.1));background:rgba(255,255,255,.04);color:#e2e8f0;font-size:12px;cursor:pointer}
    .fe1593-notas summary{cursor:pointer;display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:13px}
    .fe1593-nform{display:grid;gap:8px;margin-top:10px}
    .fe1593-n2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .fe1593-nform label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--gf-tx2,#94a3b8)}
    .fe1593-nform input,.fe1593-nform textarea{border-radius:8px;border:1px solid var(--bd,rgba(255,255,255,.12));background:rgba(2,6,23,.5);color:#e2e8f0;padding:7px 9px;font-size:13px}
    .fe1593-nacts{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  `;
  d.head.appendChild(st);

  w.DiarioFichaExtras1593 = Object.freeze({
    desempenho, htmlDesempenho,
    htmlSlot,
    hidratar,
    ADR_CONV,
    SETOR_ETF_US,
    lerNotas,
    salvarNota,
  });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
