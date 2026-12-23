/* v1611 — Modo Pro: Gráfico com Canal de Tendência + 3 Osciladores Sincronizados + Candle em Tempo Real
 * - Zero API paga: usa candles já carregados pelo app ou busca direta (Binance REST/WS, Worker/TradingView/Yahoo).
 * - Painéis sincronizados (estilo chiualgo):
 *   • Principal: Candles + Canal de Regressão (SUP/INF) + setas LONG/SHORT + badge "em formação"
 *   • Volume
 *   • 1 · Momento (histograma + linha + marcadores LONG/SHORT + viés)
 *   • 2 · Convergência (MACD em torno do EIXO 0 + COMPRADO/VENDIDO)
 *   • 3 · Força (ADX / +DI / -DI com linhas FIRME 25 e FORTE 35)
 * - Tempo real:
 *   • Cripto (*USDT): Binance WebSocket @kline_<tf> atualiza o último candle tick a tick.
 *   • B3 / EUA: polling leve (12s) via Worker/Profit + API pública atualizarCandleVivo(px, vol).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioOsciladoresPro = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 'v1611';
  const WORKER = 'https://diario-trader.lucianosilva43567.workers.dev';
  const BINANCE_REST = 'https://api.binance.com/api/v3/klines';
  const BINANCE_WS = 'wss://stream.binance.com:9443/ws/';
  const TFS = ['15m', '30m', '1h', '4h', '1d'];

  const ST = {
    ticker: '',
    market: 'BR',
    tf: '1d',
    candles: [],
    fonte: '',
    loading: false,
    erro: '',
    _ws: null,
    _timer: null,
    _raf: 0,
    _container: null,
    _resizeObs: null,
  };

  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : NaN; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmtPx(v) {
    const n = num(v);
    if (!Number.isFinite(n)) return '—';
    const abs = Math.abs(n);
    const dec = abs >= 100 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 8;
    return n.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  /* ---------- 1. Matemática pura dos indicadores (testável em Node) ---------- */
  function calcEMA(vals, period) {
    const out = new Array(vals.length).fill(null);
    const p = Math.max(1, Number(period) || 1);
    const k = 2 / (p + 1);
    let prev = null;
    for (let i = 0; i < vals.length; i++) {
      const v = num(vals[i]);
      if (!Number.isFinite(v)) continue;
      if (prev === null) prev = v;
      else prev = v * k + prev * (1 - k);
      if (i >= p - 1) out[i] = prev;
    }
    return out;
  }

  function calcRegressaoCanal(closes, period = 34, mult = 1.8) {
    const n = closes.length;
    const mid = new Array(n).fill(null);
    const sup = new Array(n).fill(null);
    const inf = new Array(n).fill(null);
    let slopeLast = 0;
    const p = Math.max(5, Number(period) || 34);
    for (let i = p - 1; i < n; i++) {
      let sx = 0, sy = 0, sxx = 0, sxy = 0, cnt = 0;
      for (let j = 0; j < p; j++) {
        const y = num(closes[i - p + 1 + j]);
        if (!Number.isFinite(y)) continue;
        sx += j; sy += y; sxx += j * j; sxy += j * y; cnt++;
      }
      if (cnt < 5) continue;
      const denom = cnt * sxx - sx * sx;
      if (denom === 0) continue;
      const m = (cnt * sxy - sx * sy) / denom;
      const b = (sy - m * sx) / cnt;
      let ss = 0;
      for (let j = 0; j < p; j++) {
        const y = num(closes[i - p + 1 + j]);
        if (!Number.isFinite(y)) continue;
        const yhat = m * j + b;
        ss += (y - yhat) * (y - yhat);
      }
      const sd = Math.sqrt(ss / cnt);
      const cur = m * (p - 1) + b;
      mid[i] = cur;
      sup[i] = cur + mult * sd;
      inf[i] = cur - mult * sd;
      if (i === n - 1) slopeLast = m;
    }
    return { mid, sup, inf, slopeLast, tendencia: slopeLast >= 0 ? 'ALTA' : 'BAIXA' };
  }

  function calcMomento(candles, fast = 9, slow = 21, sig = 9) {
    const closes = candles.map(c => num(c.close));
    const eF = calcEMA(closes, fast);
    const eS = calcEMA(closes, slow);
    const diff = closes.map((_, i) => (eF[i] !== null && eS[i] !== null ? eF[i] - eS[i] : null));
    const base = closes[closes.length - 1] || 1;
    const norm = diff.map(d => (d === null ? null : (d / Math.max(1e-12, Math.abs(base))) * 1000));
    const sinal = calcEMA(norm.map(v => (v === null ? NaN : v)), sig);
    const hist = norm.map((v, i) => (v !== null && sinal[i] !== null ? v - sinal[i] : null));
    const markers = [];
    for (let i = 1; i < candles.length; i++) {
      if (hist[i - 1] === null || hist[i] === null) continue;
      if (hist[i - 1] <= 0 && hist[i] > 0) markers.push({ idx: i, tipo: 'LONG' });
      else if (hist[i - 1] >= 0 && hist[i] < 0) markers.push({ idx: i, tipo: 'SHORT' });
    }
    const last = hist.filter(v => v !== null).slice(-1)[0] ?? 0;
    return {
      linha: norm,
      sinal,
      hist,
      markers,
      ultimo: last,
      vies: last >= 0 ? 'Força compradora' : 'Força vendedora',
    };
  }

  function calcConvergencia(closes, fast = 12, slow = 26, sig = 9) {
    const eF = calcEMA(closes, fast);
    const eS = calcEMA(closes, slow);
    const macd = closes.map((_, i) => (eF[i] !== null && eS[i] !== null ? eF[i] - eS[i] : null));
    const sinal = calcEMA(macd.map(v => (v === null ? NaN : v)), sig);
    const lastM = macd.filter(v => v !== null).slice(-1)[0] ?? 0;
    const lastS = sinal.filter(v => v !== null).slice(-1)[0] ?? 0;
    const comprado = lastM >= lastS;
    return {
      macd,
      sinal,
      ultimoMacd: lastM,
      ultimoSinal: lastS,
      status: comprado ? 'COMPRADO' : 'VENDIDO',
    };
  }

  function calcForcaADX(candles, period = 14) {
    const n = candles.length;
    const adx = new Array(n).fill(null);
    const plusDI = new Array(n).fill(null);
    const minusDI = new Array(n).fill(null);
    if (n < period + 2) {
      return { adx, plusDI, minusDI, ultimo: 0, dir: 'LATERAL', rotulo: 'LATERAL' };
    }
    const tr = [0], pdm = [0], mdm = [0];
    for (let i = 1; i < n; i++) {
      const h = num(candles[i].high), l = num(candles[i].low), pc = num(candles[i - 1].close);
      const ph = num(candles[i - 1].high), pl = num(candles[i - 1].low);
      tr.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
      const up = h - ph, dn = pl - l;
      pdm.push(up > dn && up > 0 ? up : 0);
      mdm.push(dn > up && dn > 0 ? dn : 0);
    }
    let sTR = 0, sP = 0, sM = 0;
    for (let i = 1; i <= period; i++) { sTR += tr[i]; sP += pdm[i]; sM += mdm[i]; }
    const dx = new Array(n).fill(null);
    for (let i = period; i < n; i++) {
      if (i > period) {
        sTR = sTR - sTR / period + tr[i];
        sP = sP - sP / period + pdm[i];
        sM = sM - sM / period + mdm[i];
      }
      const pdi = sTR > 0 ? (sP / sTR) * 100 : 0;
      const mdi = sTR > 0 ? (sM / sTR) * 100 : 0;
      plusDI[i] = pdi;
      minusDI[i] = mdi;
      const sum = pdi + mdi;
      dx[i] = sum > 0 ? (Math.abs(pdi - mdi) / sum) * 100 : 0;
    }
    let sumDX = 0, cntDX = 0, prevADX = null;
    for (let i = period; i < n; i++) {
      if (dx[i] === null) continue;
      if (prevADX === null) {
        sumDX += dx[i]; cntDX++;
        if (cntDX === period) { prevADX = sumDX / period; adx[i] = prevADX; }
      } else {
        prevADX = (prevADX * (period - 1) + dx[i]) / period;
        adx[i] = prevADX;
      }
    }
    const lastA = adx.filter(v => v !== null).slice(-1)[0] ?? 0;
    const lastP = plusDI.filter(v => v !== null).slice(-1)[0] ?? 0;
    const lastM = minusDI.filter(v => v !== null).slice(-1)[0] ?? 0;
    const dir = lastP >= lastM ? 'ALTA' : 'BAIXA';
    const rotulo = lastA >= 35 ? 'FORTE' : lastA >= 25 ? 'FIRME' : 'LATERAL';
    return { adx, plusDI, minusDI, ultimo: lastA, dir, rotulo };
  }

  function avaliarSinaisPro(candles) {
    const closes = candles.map(c => num(c.close));
    const canal = calcRegressaoCanal(closes, Math.min(34, Math.max(10, Math.floor(candles.length / 3))), 1.8);
    const momento = calcMomento(candles);
    const convergencia = calcConvergencia(closes);
    const forca = calcForcaADX(candles);
    const ultimo = candles[candles.length - 1] || null;
    const viesGeral = (momento.ultimo >= 0 && convergencia.status === 'COMPRADO')
      ? 'COMPRA'
      : (momento.ultimo < 0 && convergencia.status === 'VENDIDO')
        ? 'VENDA'
        : 'NEUTRO';
    return { canal, momento, convergencia, forca, ultimo, viesGeral, emFormacao: true };
  }

  /* ---------- 2. Dados & Tempo Real ---------- */
  function detectarMercado(tk, mktHint) {
    const u = String(tk || '').trim().toUpperCase();
    if (mktHint === 'CRYPTO' || /USDT$/i.test(u) || /^(BTC|ETH|SOL|BNB|XRP|ADA|AVAX|LINK|DOT|DOGE|ATOM|NEAR|ARB|OP|SUI|PEPE)$/.test(u)) return 'CRYPTO';
    if (mktHint === 'US' || (!/\d$/.test(u) && /^[A-Z]{1,5}$/.test(u))) return 'US';
    return 'BR';
  }

  function parBinance(tk) {
    const u = String(tk || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return u.endsWith('USDT') ? u : u + 'USDT';
  }

  function pararStreams() {
    if (ST._ws) {
      try { ST._ws.close(); } catch (_) {}
      ST._ws = null;
    }
    if (ST._timer) {
      clearInterval(ST._timer);
      ST._timer = null;
    }
    if (ST._raf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(ST._raf);
      ST._raf = 0;
    }
  }

  function agendarPintura() {
    if (ST._raf || typeof requestAnimationFrame !== 'function') return;
    ST._raf = requestAnimationFrame(() => {
      ST._raf = 0;
      desenharCanvas();
    });
  }

  function atualizarCandleVivo(px, vol) {
    const p = num(px);
    if (!Number.isFinite(p) || p <= 0 || !ST.candles.length) return false;
    const c = ST.candles[ST.candles.length - 1];
    c.close = p;
    if (p > c.high) c.high = p;
    if (p < c.low) c.low = p;
    if (Number.isFinite(num(vol)) && num(vol) >= 0) c.volume = num(vol);
    c.live = true;
    agendarPintura();
    return true;
  }

  function iniciarBinanceWS(tk, tf) {
    if (typeof w.WebSocket !== 'function') return;
    pararStreams();
    try {
      const interval = TFS.includes(tf) ? tf : '1d';
      const stream = parBinance(tk).toLowerCase() + '@kline_' + interval;
      const ws = new w.WebSocket(BINANCE_WS + stream);
      ST._ws = ws;
      ws.onmessage = ev => {
        if (ST._ws !== ws || typeof ev?.data !== 'string') return;
        let msg = null;
        try { msg = JSON.parse(ev.data); } catch { return; }
        const k = msg?.k;
        if (!k) return;
        const t = Math.floor(Number(k.t) / 1000);
        const candle = {
          time: t,
          open: num(k.o),
          high: num(k.h),
          low: num(k.l),
          close: num(k.c),
          volume: num(k.v),
          live: !k.x,
        };
        if (!ST.candles.length) ST.candles.push(candle);
        else {
          const last = ST.candles[ST.candles.length - 1];
          if (last.time === candle.time) ST.candles[ST.candles.length - 1] = candle;
          else if (candle.time > last.time) {
            ST.candles.push(candle);
            if (ST.candles.length > 220) ST.candles.shift();
          }
        }
        ST.fonte = 'Binance WS · ao vivo';
        agendarPintura();
      };
      ws.onerror = () => {};
      ws.onclose = () => { if (ST._ws === ws) ST._ws = null; };
    } catch (_) {}
  }

  async function carregarCandles(tk, mkt, tf) {
    ST.loading = true;
    ST.erro = '';
    ST.candles = [];
    const limpo = String(tk || '').trim().toUpperCase().replace(/\.SA$/, '');
    try {
      if (mkt === 'CRYPTO') {
        const pair = parBinance(limpo);
        const interval = TFS.includes(tf) ? tf : '1d';
        const r = await fetch(`${BINANCE_REST}?symbol=${encodeURIComponent(pair)}&interval=${encodeURIComponent(interval)}&limit=140`);
        if (!r.ok) throw new Error('Binance indisponível (' + r.status + ')');
        const arr = await r.json();
        if (Array.isArray(arr) && arr.length) {
          ST.candles = arr.map(k => ({
            time: Math.floor(Number(k[0]) / 1000),
            open: num(k[1]),
            high: num(k[2]),
            low: num(k[3]),
            close: num(k[4]),
            volume: num(k[5]),
          })).filter(c => Number.isFinite(c.close));
          ST.fonte = 'Binance REST';
          iniciarBinanceWS(limpo, interval);
        }
      } else {
        // B3 / EUA: busca histórico pelo endpoint real do Worker (/v1/candles)
        const mapIntervalo = t => t === '1h' ? '60m' : (t === '30m' ? '15m' : (t === '4h' ? '60m' : (t === '15m' ? '15m' : '1d')));
        const iv = mapIntervalo(tf);
        const sub = mkt === 'BR' ? 'br' : 'us';
        const r = await fetch(`${WORKER}/v1/candles?ativo=${encodeURIComponent(limpo)}&sub=${encodeURIComponent(sub)}&intervalo=${encodeURIComponent(iv)}`, { cache: 'no-cache' });
        if (r.ok) {
          const j = await r.json().catch(() => ({}));
          const rows = Array.isArray(j.candles) ? j.candles : (Array.isArray(j.itens) ? j.itens : []);
          if (rows.length) {
            ST.candles = rows.slice(-160).map(k => Array.isArray(k)
              ? {
                  time: Number(k[0] || 0),
                  open: num(k[1]),
                  high: num(k[2]),
                  low: num(k[3]),
                  close: num(k[4]),
                  volume: num(k[5] ?? 0),
                }
              : {
                  time: Number(k.time ?? k.t ?? 0),
                  open: num(k.open ?? k.o ?? k.close ?? k.c),
                  high: num(k.high ?? k.h ?? k.close ?? k.c),
                  low: num(k.low ?? k.l ?? k.close ?? k.c),
                  close: num(k.close ?? k.c),
                  volume: num(k.volume ?? k.v ?? 0),
                }
            ).filter(c => Number.isFinite(c.close) && c.close > 0);
            ST.fonte = j.fonte || 'Worker · Yahoo';
          }
        }
        // Fallback 1: cache validado do Técnico (IndexedDB / DiarioTecnico.candles)
        if (!ST.candles.length && typeof w.DiarioTecnico?.candles === 'function') {
          try {
            const loc = await w.DiarioTecnico.candles({ ticker: limpo, market: mkt }, tf === '15m' ? '15m' : (tf === '1h' ? '1h' : '1d'));
            const rows = Array.isArray(loc?.candles) ? loc.candles : [];
            if (rows.length) {
              ST.candles = rows.slice(-160).map(k => Array.isArray(k)
                ? { time: Number(k[0] || 0), open: num(k[1]), high: num(k[2]), low: num(k[3]), close: num(k[4]), volume: num(k[5] ?? 0) }
                : { time: Number(k.time ?? k.t ?? 0), open: num(k.open ?? k.o ?? k.close ?? k.c), high: num(k.high ?? k.h ?? k.close ?? k.c), low: num(k.low ?? k.l ?? k.close ?? k.c), close: num(k.close ?? k.c), volume: num(k.volume ?? k.v ?? 0) }
              ).filter(c => Number.isFinite(c.close) && c.close > 0);
              ST.fonte = loc.source || 'Cache Técnico';
            }
          } catch (_) {}
        }
        // Fallback 2: aproveita candles do scanner local (se já estiverem em memória)
        if (!ST.candles.length && w.DiarioTecnicoCandles && Array.isArray(w.DiarioTecnicoCandles[limpo])) {
          ST.candles = w.DiarioTecnicoCandles[limpo].slice(-140);
          ST.fonte = 'Cache local';
        }
        // Polling leve para atualizar o último candle vivo (Profit / Worker)
        if (!ST._timer && typeof setInterval === 'function') {
          ST._timer = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            try {
              const p = w.DiarioProfit?.quote?.(limpo)?.last ?? w.DiarioProfit?.quote?.(limpo)?.preco;
              if (p > 0) {
                ST.fonte = 'Profit · ao vivo';
                atualizarCandleVivo(p);
                return;
              }
            } catch (_) {}
            try {
              const it = w.DiarioItickVivo?.state?.itens || [];
              const ach = it.find(x => String(x.simbolo || x.id || '').toUpperCase() === limpo);
              if (ach && ach.preco > 0) {
                ST.fonte = (ach.fonte || 'iTick') + ' · ao vivo';
                atualizarCandleVivo(ach.preco);
              }
            } catch (_) {}
          }, 12000);
        }
      }
      if (!ST.candles.length) ST.erro = 'Sem histórico suficiente para ' + limpo + ' agora.';
    } catch (e) {
      ST.erro = String(e?.message || e);
    } finally {
      ST.loading = false;
      renderEstrutura();
      desenharCanvas();
    }
  }

  /* ---------- 3. Renderização HTML + Canvas Multi-Painel ---------- */
  function renderEstrutura() {
    const el = ST._container;
    if (!el) return;
    const res = ST.candles.length ? avaliarSinaisPro(ST.candles) : null;
    const lastPx = res?.ultimo?.close;
    const tfBtns = TFS.map(tf =>
      `<button type="button" data-op-tf="${tf}" style="padding:4px 8px;border-radius:6px;border:1px solid ${ST.tf === tf ? '#f59e0b' : '#223045'};background:${ST.tf === tf ? 'rgba(245,158,11,.18)' : '#0f1722'};color:${ST.tf === tf ? '#fbbf24' : '#94a3b8'};font-size:11px;font-weight:700;cursor:pointer">${tf.toUpperCase()}</button>`
    ).join('');
    const badgeCor = res?.viesGeral === 'COMPRA' ? '#22c55e' : res?.viesGeral === 'VENDA' ? '#ef4444' : '#f59e0b';
    const badgeBg = res?.viesGeral === 'COMPRA' ? 'rgba(34,197,94,.16)' : res?.viesGeral === 'VENDA' ? 'rgba(239,68,68,.16)' : 'rgba(245,158,11,.14)';

    el.innerHTML = `<div class="op1611" style="background:rgb(var(--gf-nv1,7 11 18)/1);border:1px solid rgb(var(--gf-nvb,30 41 59)/1);border-radius:12px;overflow:hidden;color:#e8edf5;font-family:system-ui,-apple-system,sans-serif">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:8px 10px;background:rgb(var(--gf-nv2,12 18 27)/1);border-bottom:1px solid rgb(var(--gf-nvb,30 41 59)/1)">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <b style="font-size:13px">${esc(ST.ticker)}</b>
          <span style="font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;background:${badgeBg};color:${badgeCor};border:1px solid ${badgeCor}55">${res ? esc(res.viesGeral) + ' · em formação' : 'Carregando'}</span>
          ${Number.isFinite(lastPx) ? `<span style="font-size:12px;font-weight:700;font-variant-numeric:tabular-nums">${fmtPx(lastPx)}</span>` : ''}
          <span style="font-size:10px;color:#94a3b8">${esc(ST.fonte || '—')}</span>
        </div>
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">${tfBtns}<button type="button" class="btn s" data-abrir-grafico="${esc(ST.ticker)}">Gráfico completo</button></div>
      </div>
      ${ST.erro
        ? `<div style="padding:26px 14px;text-align:center;color:#94a3b8;font-size:12px">${esc(ST.erro)}</div>`
        : `<canvas class="op1611-cv" style="display:block;width:100%;height:500px"></canvas>`}
      ${res ? `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:8px 10px;background:rgb(var(--gf-nv2,12 18 27)/1);border-top:1px solid rgb(var(--gf-nvb,30 41 59)/1);font-size:11px">
        <div><span style="color:#94a3b8;display:block;font-size:10px">1 · MOMENTO</span><b style="color:${res.momento.ultimo >= 0 ? '#4ade80' : '#f87171'}">${esc(res.momento.vies)}</b></div>
        <div><span style="color:#94a3b8;display:block;font-size:10px">2 · CONVERGÊNCIA</span><b style="color:${res.convergencia.status === 'COMPRADO' ? '#4ade80' : '#f87171'}">${esc(res.convergencia.status)}</b></div>
        <div><span style="color:#94a3b8;display:block;font-size:10px">3 · FORÇA (ADX)</span><b style="color:${res.forca.dir === 'ALTA' ? '#4ade80' : '#f87171'}">${esc(res.forca.dir)} · ${esc(res.forca.rotulo)} · ${res.forca.ultimo.toFixed(1)}</b></div>
      </div>` : ''}
    </div>`;

    if (!el._op1611Bound) {
      el._op1611Bound = true;
      el.addEventListener('click', ev => {
        const b = ev.target?.closest?.('[data-op-tf]');
        if (!b) return;
        const novo = b.dataset.opTf;
        if (novo && novo !== ST.tf) {
          ST.tf = novo;
          void carregarCandles(ST.ticker, ST.market, ST.tf);
        }
      });
    }
  }

  function desenharCanvas() {
    const el = ST._container;
    if (!el || !ST.candles.length) return;
    const cv = el.querySelector('.op1611-cv');
    if (!cv || typeof cv.getContext !== 'function') return;
    const dpr = Math.min(2, Number(w.devicePixelRatio) || 1);
    const W = Math.max(300, cv.clientWidth || 360);
    const H = 500;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, W, H);

    const view = ST.candles.slice(-80);
    const offset = ST.candles.length - view.length;
    const full = avaliarSinaisPro(ST.candles);
    const padL = 8, padR = 58;
    const plotW = W - padL - padR;
    const stepX = plotW / Math.max(1, view.length);
    const cx = i => padL + i * stepX + stepX / 2;

    // Alturas dos painéis
    const pPrice = { y: 12, h: 210 };
    const pVol   = { y: 230, h: 42 };
    const pMom   = { y: 286, h: 62 };
    const pConv  = { y: 362, h: 58 };
    const pForca = { y: 434, h: 56 };

    const gridLine = (y, txt, cor) => {
      ctx.strokeStyle = cor || 'rgba(148,163,184,0.12)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      if (txt) {
        ctx.fillStyle = '#64748b'; ctx.font = '10px system-ui, sans-serif';
        ctx.fillText(txt, W - padR + 5, y + 3);
      }
    };

    // ---- Painel principal: Candles + Canal ----
    let hi = -Infinity, lo = Infinity;
    for (let i = 0; i < view.length; i++) {
      const c = view[i];
      if (c.high > hi) hi = c.high;
      if (c.low < lo) lo = c.low;
      const s = full.canal.sup[offset + i], f = full.canal.inf[offset + i];
      if (s !== null && s > hi) hi = s;
      if (f !== null && f < lo) lo = f;
    }
    const rng = Math.max(1e-9, hi - lo);
    const py = v => pPrice.y + (1 - (v - lo) / rng) * pPrice.h;

    for (let k = 0; k <= 4; k++) {
      const val = lo + (rng * k) / 4;
      gridLine(py(val), fmtPx(val));
    }

    // Faixa do canal de tendência
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < view.length; i++) {
      const v = full.canal.sup[offset + i];
      if (v === null) continue;
      if (!started) { ctx.moveTo(cx(i), py(v)); started = true; }
      else ctx.lineTo(cx(i), py(v));
    }
    for (let i = view.length - 1; i >= 0; i--) {
      const v = full.canal.inf[offset + i];
      if (v === null) continue;
      ctx.lineTo(cx(i), py(v));
    }
    if (started) {
      ctx.closePath();
      ctx.fillStyle = full.canal.tendencia === 'ALTA' ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)';
      ctx.fill();
    }
    // Linhas SUP / INF
    const drawLine = (arr, color, yFn, dash) => {
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 1.4;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      let st = false;
      for (let i = 0; i < view.length; i++) {
        const v = arr[offset + i];
        if (v === null || !Number.isFinite(v)) continue;
        if (!st) { ctx.moveTo(cx(i), yFn(v)); st = true; }
        else ctx.lineTo(cx(i), yFn(v));
      }
      ctx.stroke();
      ctx.restore();
    };
    drawLine(full.canal.sup, 'rgba(34,197,94,0.75)', py);
    drawLine(full.canal.mid, 'rgba(148,163,184,0.45)', py, [4, 4]);
    drawLine(full.canal.inf, 'rgba(239,68,68,0.75)', py);

    // Candles
    const bw = Math.max(2, stepX * 0.62);
    for (let i = 0; i < view.length; i++) {
      const c = view[i], x = cx(i);
      const up = c.close >= c.open;
      ctx.strokeStyle = up ? '#22c55e' : '#ef4444';
      ctx.fillStyle = up ? '#22c55e' : '#ef4444';
      ctx.beginPath(); ctx.moveTo(x, py(c.high)); ctx.lineTo(x, py(c.low)); ctx.stroke();
      const top = py(Math.max(c.open, c.close));
      const bot = py(Math.min(c.open, c.close));
      ctx.fillRect(x - bw / 2, top, bw, Math.max(1.5, bot - top));
    }

    // Setas LONG / SHORT no gráfico principal
    for (const mk of full.momento.markers) {
      const i = mk.idx - offset;
      if (i < 0 || i >= view.length) continue;
      const c = view[i], x = cx(i);
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (mk.tipo === 'LONG') {
        ctx.fillStyle = '#22c55e';
        ctx.fillText('▲', x, Math.min(pPrice.y + pPrice.h - 2, py(c.low) + 12));
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('▼', x, Math.max(pPrice.y + 10, py(c.high) - 5));
      }
      ctx.textAlign = 'left';
    }

    // Preço atual
    const lastC = view[view.length - 1];
    const lpY = py(lastC.close);
    ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = lastC.close >= lastC.open ? '#22c55e' : '#ef4444';
    ctx.beginPath(); ctx.moveTo(padL, lpY); ctx.lineTo(W - padR, lpY); ctx.stroke(); ctx.restore();
    ctx.fillStyle = lastC.close >= lastC.open ? '#16a34a' : '#dc2626';
    ctx.fillRect(W - padR + 1, lpY - 8, padR - 2, 16);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 9.5px system-ui, sans-serif';
    ctx.fillText(fmtPx(lastC.close), W - padR + 4, lpY + 3);

    // ---- Volume ----
    const maxV = Math.max(1, ...view.map(c => c.volume || 0));
    ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('Volume', padL, pVol.y + 9);
    for (let i = 0; i < view.length; i++) {
      const c = view[i], h = ((c.volume || 0) / maxV) * (pVol.h - 10);
      ctx.fillStyle = c.close >= c.open ? 'rgba(34,197,94,0.38)' : 'rgba(239,68,68,0.38)';
      ctx.fillRect(cx(i) - bw / 2, pVol.y + pVol.h - h, bw, h);
    }

    // ---- 1 · Momento ----
    ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('1 · Momento', padL, pMom.y - 3);
    ctx.fillStyle = full.momento.ultimo >= 0 ? '#4ade80' : '#f87171';
    ctx.fillText(full.momento.vies, padL + 74, pMom.y - 3);
    const mVals = full.momento.hist.slice(offset).filter(v => v !== null);
    const mAbs = Math.max(0.5, ...mVals.map(v => Math.abs(v)));
    const my = v => pMom.y + pMom.h / 2 - (v / mAbs) * (pMom.h * 0.44);
    gridLine(my(0), '0', 'rgba(148,163,184,0.28)');
    for (let i = 0; i < view.length; i++) {
      const h = full.momento.hist[offset + i];
      if (h === null) continue;
      ctx.fillStyle = h >= 0 ? 'rgba(34,197,94,0.45)' : 'rgba(239,68,68,0.45)';
      const y0 = my(0), y1 = my(h);
      ctx.fillRect(cx(i) - bw / 2, Math.min(y0, y1), bw, Math.max(1, Math.abs(y1 - y0)));
    }
    drawLine(full.momento.linha, '#22c55e', my);

    // ---- 2 · Convergência ----
    ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('2 · Convergência', padL, pConv.y - 3);
    ctx.fillStyle = full.convergencia.status === 'COMPRADO' ? '#4ade80' : '#f87171';
    ctx.fillText(full.convergencia.status, padL + 98, pConv.y - 3);
    const cVals = [...full.convergencia.macd.slice(offset), ...full.convergencia.sinal.slice(offset)].filter(v => v !== null);
    const cAbs = Math.max(1e-6, ...cVals.map(v => Math.abs(v)));
    const cy = v => pConv.y + pConv.h / 2 - (v / cAbs) * (pConv.h * 0.42);
    gridLine(cy(0), 'EIXO 0', 'rgba(148,163,184,0.32)');
    drawLine(full.convergencia.macd, '#22c55e', cy);
    drawLine(full.convergencia.sinal, '#ef4444', cy);

    // ---- 3 · Força (ADX/DI) ----
    ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('3 · Força', padL, pForca.y - 3);
    ctx.fillStyle = full.forca.dir === 'ALTA' ? '#4ade80' : '#f87171';
    ctx.fillText(`${full.forca.dir} · ${full.forca.rotulo} · ${full.forca.ultimo.toFixed(1)}`, padL + 58, pForca.y - 3);
    const fy = v => pForca.y + pForca.h - (clamp(v, 0, 60) / 60) * pForca.h;
    gridLine(fy(25), 'FIRME 25', 'rgba(34,197,94,0.28)');
    gridLine(fy(35), 'FORTE 35', 'rgba(239,68,68,0.28)');
    drawLine(full.forca.plusDI, '#22c55e', fy);
    drawLine(full.forca.minusDI, '#ef4444', fy);
    drawLine(full.forca.adx, '#facc15', fy);
  }

  function mount(container, opts = {}) {
    if (!container) return;
    const nextTk = String(opts.ticker || ST.ticker || 'PETR4').toUpperCase();
    const nextMkt = detectarMercado(nextTk, opts.market);
    const nextTf = TFS.includes(opts.tf) ? opts.tf : (ST.tf || '1d');
    const sameMount = ST._container === container && ST.ticker === nextTk && ST.market === nextMkt && ST.tf === nextTf && (ST.candles.length > 0 || ST.loading);
    if (sameMount && !opts.force) return;
    ST._container = container;
    ST.ticker = nextTk;
    ST.market = nextMkt;
    ST.tf = nextTf;
    renderEstrutura();
    void carregarCandles(ST.ticker, ST.market, ST.tf);
    if (typeof ResizeObserver === 'function' && !ST._resizeObs) {
      ST._resizeObs = new ResizeObserver(() => agendarPintura());
      ST._resizeObs.observe(container);
    }
  }

  function unmount() {
    pararStreams();
    if (ST._resizeObs) {
      try { ST._resizeObs.disconnect(); } catch (_) {}
      ST._resizeObs = null;
    }
    ST._container = null;
  }

  return Object.freeze({
    VERSAO,
    TFS,
    calcEMA,
    calcRegressaoCanal,
    calcMomento,
    calcConvergencia,
    calcForcaADX,
    avaliarSinaisPro,
    atualizarCandleVivo,
    mount,
    unmount,
  });
});
