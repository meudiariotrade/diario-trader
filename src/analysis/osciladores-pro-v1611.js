/* v1611/v1716 — Leitura do Técnico: canal de tendência, momento, convergência e força.
 * As contas ficam aqui; o desenho é o gráfico completo do app (grafico-pro-v1715.js, setup 'tecnico'), com tempos, estudos e indicadores. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioOsciladoresPro = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 'v1611';
  const ST = { ticker: '', market: 'BR', tf: '', g: null, _container: null };

  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : NaN; }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

  /* ---------- 2. Tela: gráfico completo (v1715) com o setup do Técnico ---------- */
  const TEMPO = { '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': 'D', '1w': 'S' };
  /** Leitura do setup para as velas que estão no gráfico. Só escreve se mudou. */
  function leitura(L) {
    const el = ST._container?.querySelector('.op1716-lei');
    if (!el || !L?.length) return;
    const r = avaliarSinaisPro(L.slice(-400).map(x => ({ open: x.o, high: x.h, low: x.l, close: x.c, volume: x.v })));
    const c = v => (v > 0 ? 'g' : v < 0 ? 'r' : '');
    const item = (t, v, s) => `<div><span>${t}</span><b class="${c(s)}">${esc(v)}</b></div>`;
    const h = item('Leitura', (r.viesGeral === 'NEUTRO' ? 'NEUTRO' : (r.viesGeral === 'COMPRA' ? '▲ ' : '▼ ') + r.viesGeral) + ' · em formação', r.viesGeral === 'COMPRA' ? 1 : r.viesGeral === 'VENDA' ? -1 : 0)
      + item('Momento', r.momento.vies, r.momento.ultimo >= 0 ? 1 : -1)
      + item('Convergência', r.convergencia.status, r.convergencia.status === 'COMPRADO' ? 1 : -1)
      + item('Força (ADX)', `${r.forca.dir} · ${r.forca.rotulo} · ${r.forca.ultimo.toFixed(1).replace('.', ',')}`, r.forca.dir === 'ALTA' ? 1 : -1);
    if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
  }

  function mount(container, opts = {}) {
    if (!container || !w.DiarioGraficoPro?.embutir) return;
    const tk = String(opts.ticker || ST.ticker || 'PETR4').toUpperCase();
    const mkt = detectarMercado(tk, opts.market);
    if (!container.querySelector('.gpr-lugar')) container.innerHTML = '<div class="op1716-lei"></div><div class="gpr-lugar"></div>';
    const mudouTf = ST.tf && opts.tf && ST.tf !== opts.tf;
    ST._container = container; ST.ticker = tk; ST.market = mkt; ST.tf = opts.tf || ST.tf;
    ST.g = w.DiarioGraficoPro.embutir(container.querySelector('.gpr-lugar'), { sym: tk, nome: tk, market: mkt }, { setup: 'tecnico', aoMudar: leitura });
    if (mudouTf) ST.g?.tempo(TEMPO[opts.tf]);
  }

  function unmount() {
    ST.g?.destruir();
    ST.g = null;
    ST._container = null;
  }

  return Object.freeze({
    VERSAO,
    calcEMA,
    calcRegressaoCanal,
    calcMomento,
    calcConvergencia,
    calcForcaADX,
    avaliarSinaisPro,
    mount,
    unmount,
  });
});
