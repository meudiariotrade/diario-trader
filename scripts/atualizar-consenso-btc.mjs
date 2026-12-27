#!/usr/bin/env node
/* v1235 — Coletor gratuito (R$ 0) de:
 * 1) Consenso Sell-Side & Forward P/E via TradingView Scanner (brazil/scan — ~100 ações líquidas B3)
 * 2) Aluguel de Ações / Short Interest via B3 CSV Bulk Download (LendingOpenPosition)
 * Salva dados-publicos/consenso-btc.json (zero Supabase, roda no GitHub Actions 1x/dia útil).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerJson, montar as montarAluguel } from './atualizar-aluguel-b3.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dados-publicos', 'consenso-btc.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

const B3_LIQUIDAS = [
  'PETR4', 'PETR3', 'VALE3', 'ITUB4', 'ITSA4', 'BBDC4', 'BBDC3', 'BBAS3', 'WEGE3', 'ABEV3',
  'RENT3', 'SUZB3', 'PRIO3', 'B3SA3', 'ELET3', 'ELET6', 'RADL3', 'EQTL3', 'SBSP3', 'CPLE6',
  'GGBR4', 'GOAU4', 'CSNA3', 'USIM5', 'CMIN3', 'EMBR3', 'JBSS3', 'BRFS3', 'MRFG3', 'BEEF3',
  'VIVT3', 'TIMS3', 'UGPA3', 'VBBR3', 'BBSE3', 'CXSE3', 'PSSA3', 'IRBR3', 'CMIG4', 'TAEE11',
  'KLBN11', 'SANB11', 'BPAC11', 'CPFE3', 'SAPR11', 'EGIE3', 'ISAE4', 'CSMG3', 'MULT3', 'ALOS3',
  'IGTI11', 'FLRY3', 'RDOR3', 'HAPV3', 'ODPV3', 'CYRE3', 'DIRR3', 'CURY3', 'EZTC3', 'MRVE3',
  'TOTS3', 'INTB3', 'LWSA3', 'POMO4', 'LEVE3', 'TUPY3', 'KEPL3', 'LREN3', 'MGLU3', 'VIVA3',
  'AZZA3', 'BRAV3', 'RECV3', 'ENGI11', 'ENEV3', 'AURE3', 'NEOE3', 'ALUP11', 'HYPE3', 'RAIL3',
  'CCRO3', 'STBP3', 'CSAN3', 'RAIZ4', 'NTCO3', 'ASAI3', 'CRFB3', 'GMAT3', 'SLCE3', 'SMTO3',
  'BRKM5', 'UNIP6', 'DXCO3', 'VAMO3', 'COGN3', 'YDUQ3', 'FESA4', 'BRAP4', 'PORT3', 'PCAR3',
];

const num = (v) => {
  const n = typeof v === 'object' && v !== null ? Number(v.raw) : Number(v);
  return Number.isFinite(n) ? n : null;
};

/* ---------- 1. TradingView Scanner: Consenso Sell-Side & Forward P/E (1 único POST) ---------- */
function recChavePorNota(nota) {
  if (nota == null) return null;
  if (nota <= 1.75) return 'strong_buy';
  if (nota <= 2.45) return 'buy';
  if (nota <= 3.35) return 'hold';
  if (nota <= 4.15) return 'sell';
  return 'strong_sell';
}

const isoFromSec = (v) => {
  const n = num(v);
  if (!(n > 1e9)) return null;
  const ms = n > 1e12 ? n : n * 1000;
  const dt = new Date(ms);
  return Number.isFinite(dt.getTime()) ? dt.toISOString().slice(0, 10) : null;
};

async function coletarConsensoTradingView(tickers) {
  const out = {};
  const cols = [
    'price_target_1y',
    'price_target_average',
    'price_target_low',
    'price_target_high',
    'recommendation_mark',
    'price_earnings_forward_fy',
    'earnings_per_share_diluted_yoy_growth_ttm',
    'total_revenue_yoy_growth_ttm',
    'close',
    'earnings_release_next_date',
    'earnings_per_share_fq',
    'earnings_per_share_forecast_fq',
  ];
  const chunkSize = 50;
  for (let i = 0; i < tickers.length; i += chunkSize) {
    const part = tickers.slice(i, i + chunkSize);
    try {
      const r = await fetch('https://scanner.tradingview.com/brazil/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': UA,
          Origin: 'https://www.tradingview.com',
          Referer: 'https://www.tradingview.com/',
        },
        body: JSON.stringify({
          symbols: { tickers: part.map((t) => `BMFBOVESPA:${t}`), query: { types: [] } },
          columns: cols,
        }),
        signal: AbortSignal.timeout(18000),
      });
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        console.warn(`TradingView scan HTTP ${r.status}: ${txt.slice(0, 140)}`);
        continue;
      }
      const j = await r.json();
      for (const item of j?.data || []) {
        const tk = String(item.s || '').split(':').pop().toUpperCase();
        const d = item.d || [];
        const alvo1y = num(d[0]);
        const alvoAvg = num(d[1]);
        const alvoMedio = alvoAvg ?? alvo1y;
        const alvoMin = num(d[2]);
        const alvoMax = num(d[3]);
        const recNota = num(d[4]);
        const forwardPE = num(d[5]);
        const crescLucro = num(d[6]);
        const crescRec = num(d[7]);
        const proxBalanco = isoFromSec(d[9]);
        const epsReal = num(d[10]);
        const epsEst = num(d[11]);
        const epsSurpresaPct = epsReal != null && epsEst != null && Math.abs(epsEst) > 0.01 ? +(((epsReal - epsEst) / Math.abs(epsEst)) * 100).toFixed(1) : null;
        const recChave = recChavePorNota(recNota);
        if (alvoMedio != null || forwardPE != null || recChave || proxBalanco) {
          out[tk] = {
            alvoMedio: alvoMedio != null && alvoMedio > 0 ? +alvoMedio.toFixed(2) : null,
            alvoMin: alvoMin != null && alvoMin > 0 ? +alvoMin.toFixed(2) : null,
            alvoMax: alvoMax != null && alvoMax > 0 ? +alvoMax.toFixed(2) : null,
            nAnalistas: null,
            forwardPE: forwardPE != null && forwardPE > 0 && forwardPE < 150 ? +forwardPE.toFixed(1) : null,
            crescLucroPct: crescLucro != null ? +crescLucro.toFixed(1) : null,
            crescRecPct: crescRec != null ? +crescRec.toFixed(1) : null,
            proxBalanco,
            epsSurpresaPct,
            recChave,
            recNota: recNota != null ? +recNota.toFixed(2) : null,
            fonte: 'TradingView',
          };
        }
      }
    } catch (e) {
      console.warn('TradingView scan erro:', e?.message || e);
    }
  }
  console.log(`TradingView Consenso BR OK: ${Object.keys(out).length} ativos`);
  return out;
}

/* ---------- 1B. TradingView Scanner EUA: Consenso de Wall Street (Top 250 US por Market Cap) ---------- */
async function coletarConsensoUsTradingView() {
  const out = {};
  const cols = [
    'name',
    'price_target_1y',
    'price_target_average',
    'price_target_low',
    'price_target_high',
    'recommendation_mark',
    'price_earnings_forward_fy',
    'earnings_per_share_diluted_yoy_growth_ttm',
    'total_revenue_yoy_growth_ttm',
    'close',
    'earnings_release_next_date',
    'earnings_per_share_fq',
    'earnings_per_share_forecast_fq',
  ];
  try {
    const r = await fetch('https://scanner.tradingview.com/america/scan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/',
      },
      body: JSON.stringify({
        filter: [
          { left: 'type', operation: 'equal', right: 'stock' },
          { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ'] },
          { left: 'market_cap_basic', operation: 'greater', right: 15000000000 },
        ],
        columns: cols,
        sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
        range: [0, 260],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      console.warn(`TradingView US scan HTTP ${r.status}: ${txt.slice(0, 140)}`);
      return out;
    }
    const j = await r.json();
    for (const item of j?.data || []) {
      const d = item.d || [];
      const tk = String(d[0] || String(item.s || '').split(':').pop() || '').toUpperCase();
      if (!tk || out[tk]) continue;
      const alvo1y = num(d[1]);
      const alvoAvg = num(d[2]);
      const alvoMedio = alvoAvg ?? alvo1y;
      const alvoMin = num(d[3]);
      const alvoMax = num(d[4]);
      const recNota = num(d[5]);
      const forwardPE = num(d[6]);
      const crescLucro = num(d[7]);
      const crescRec = num(d[8]);
      const close = num(d[9]);
      const proxBalanco = isoFromSec(d[10]);
      const epsReal = num(d[11]);
      const epsEst = num(d[12]);
      const epsSurpresaPct = epsReal != null && epsEst != null && Math.abs(epsEst) > 0.01 ? +(((epsReal - epsEst) / Math.abs(epsEst)) * 100).toFixed(1) : null;
      const recChave = recChavePorNota(recNota);
      if (alvoMedio != null || forwardPE != null || recChave || proxBalanco) {
        out[tk] = {
          alvoMedio: alvoMedio != null && alvoMedio > 0 ? +alvoMedio.toFixed(2) : null,
          alvoMin: alvoMin != null && alvoMin > 0 ? +alvoMin.toFixed(2) : null,
          alvoMax: alvoMax != null && alvoMax > 0 ? +alvoMax.toFixed(2) : null,
          forwardPE: forwardPE != null && forwardPE > 0 && forwardPE < 150 ? +forwardPE.toFixed(1) : null,
          crescLucroPct: crescLucro != null ? +crescLucro.toFixed(1) : null,
          crescRecPct: crescRec != null ? +crescRec.toFixed(1) : null,
          close: close != null && close > 0 ? +close.toFixed(2) : null,
          proxBalanco,
          epsSurpresaPct,
          recChave,
          recNota: recNota != null ? +recNota.toFixed(2) : null,
          fonte: 'Wall St. / TradingView',
        };
      }
    }
  } catch (e) {
    console.warn('TradingView US scan erro:', e?.message || e);
  }
  console.log(`TradingView Consenso US OK: ${Object.keys(out).length} ativos`);
  return out;
}

/* ---------- 1C. Derivativos Cripto (Funding Rate 8h + Open Interest USD · Bybit / OKX / Binance público) ---------- */
const CRIPTO_TOP = [
  'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'AVAXUSDT',
  'LINKUSDT', 'DOTUSDT', 'NEARUSDT', 'SUIUSDT', 'TONUSDT', 'APTUSDT', 'ARBUSDT', 'OPUSDT',
  'INJUSDT', 'LTCUSDT', 'BCHUSDT', 'UNIUSDT', 'AAVEUSDT', 'ATOMUSDT', 'TRXUSDT', 'RENDERUSDT',
];

async function coletarCriptoDerivativos() {
  const out = {};
  const setTop = new Set(CRIPTO_TOP);
  // 1) Hyperliquid public API (global, sem geo-block nos runners EUA · Funding 1h→8h + Open Interest USD)
  try {
    const r = await fetch('https://api.hyperliquid.xyz/info', {
      method: 'POST',
      headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) {
      const [meta, ctxs] = await r.json();
      const uni = meta?.universe || [];
      for (let i = 0; i < uni.length && i < (ctxs?.length || 0); i++) {
        const coin = String(uni[i]?.name || '').toUpperCase();
        const sym = coin + 'USDT';
        if (!setTop.has(sym)) continue;
        const c = ctxs[i] || {};
        const fr1h = num(c.funding);
        const oiCoins = num(c.openInterest);
        const mark = num(c.markPx);
        const oiUsd = oiCoins != null && mark != null ? Math.round(oiCoins * mark) : null;
        if (fr1h != null || oiUsd != null) {
          out[sym] = {
            fundingPct: fr1h != null ? +(fr1h * 8 * 100).toFixed(4) : null,
            oiUsd: oiUsd > 0 ? oiUsd : null,
            markPrice: mark != null && mark > 0 ? +mark.toFixed(4) : null,
            fonte: 'Hyperliquid Perp',
          };
        }
      }
    } else {
      console.warn(`Hyperliquid HTTP ${r.status}`);
    }
  } catch (e) {
    console.warn('Hyperliquid erro:', e?.message || e);
  }
  // 2) Fallback OKX / Bybit se Hyperliquid falhar
  if (Object.keys(out).length < 5) {
    try {
      const r = await fetch('https://api.bybit.com/v5/market/tickers?category=linear', {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) {
        const j = await r.json();
        for (const it of j?.result?.list || []) {
          const sym = String(it.symbol || '').toUpperCase();
          if (!setTop.has(sym)) continue;
          const fr = num(it.fundingRate);
          const oiUsd = num(it.openInterestValue);
          const mark = num(it.markPrice);
          if (fr != null || oiUsd != null) {
            out[sym] = {
              fundingPct: fr != null ? +(fr * 100).toFixed(4) : null,
              oiUsd: oiUsd != null && oiUsd > 0 ? Math.round(oiUsd) : null,
              markPrice: mark != null && mark > 0 ? +mark.toFixed(4) : null,
              fonte: 'Bybit Perp',
            };
          }
        }
      }
    } catch (e) {
      console.warn('Bybit linear erro:', e?.message || e);
    }
  }
  console.log(`Cripto Derivativos OK: ${Object.keys(out).length} pares`);
  return out;
}

/* ---------- 2. B3 BDI Oficial: Empréstimo de Ativos / Posições em Aberto (BTB/BTC) ---------- */
async function bdiPost(tabela, iso, page = 1, pageSize = 1000) {
  const url = `https://arquivos.b3.com.br/bdi/table/${tabela}/${iso}/${iso}/${page}/${pageSize}`;
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: 'https://arquivos.b3.com.br',
      Referer: 'https://arquivos.b3.com.br/bdi/tabelas',
    },
    body: '{}',
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) return { ok: false, status: r.status };
  const j = await r.json();
  return { ok: true, data: j };
}

function parseBrNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v ?? '').trim();
  if (!s) return 0;
  if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.')) || 0;
  return Number(s) || 0;
}

async function coletarBtcB3() {
  const out = {};
  let dataRef = null;
  const hoje = new Date();
  for (let d = 1; d <= 10; d++) {
    const dt = new Date(hoje.getTime() - d * 86400000);
    if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
    const iso = dt.toISOString().slice(0, 10);
    try {
      const p1 = await bdiPost('BTBLendingOpenPosition', iso, 1, 1000);
      if (!p1.ok) {
        if (d <= 3) console.warn(`B3 BDI BTBLendingOpenPosition ${iso}: HTTP ${p1.status}`);
        continue;
      }
      const root = p1.data?.table || p1.data;
      const cols = (root?.columns || []).map((c) => String(c?.name ?? c?.friendlyName ?? c ?? '').toLowerCase());
      const rows1 = root?.values || root?.rows || [];
      if (!rows1.length) {
        if (d <= 3) console.warn(`B3 BDI ${iso}: 0 linhas (keys=${Object.keys(p1.data || {}).join(',')})`);
        continue;
      }
      const iTk = cols.findIndex((x) => x === 'tckrsymb' || x.includes('ticker') || x.includes('codigo') || x.includes('ativo'));
      const iQtd = cols.findIndex((x) => x === 'stockbalance' || x.includes('balqty') || x.includes('qtd') || x.includes('quant') || x.includes('qty'));
      const iVol = cols.findIndex((x) => x === 'balance' || x.includes('balval') || x.includes('vol') || x.includes('val') || x.includes('saldo'));
      const totalPages = Math.min(10, Number(root?.pageCount || p1.data?.pageCount || 1));
      const allRows = [...rows1];
      for (let pg = 2; pg <= totalPages; pg++) {
        const pn = await bdiPost('BTBLendingOpenPosition', iso, pg, 1000);
        if (pn.ok) {
          const rN = (pn.data?.table || pn.data)?.values || (pn.data?.table || pn.data)?.rows || [];
          allRows.push(...rN);
        }
      }
      if (iTk < 0 || iQtd < 0) {
        console.warn(`B3 BDI ${iso} colunas nao mapeadas: ${cols.join(' | ')} (amostra=${JSON.stringify(rows1[0]).slice(0, 140)})`);
        continue;
      }
      // v1754: a B3 manda uma linha por mercado e outra "Total". Somar as duas dobrava o aluguel de todas as ações.
      // Mesma conta do aluguel-b3.json: quem tem "Total" vale por ele.
      const m = montarAluguel(lerJson({ columns: root.columns, values: allRows }), iso, null).ativos;
      for (const [tk, x] of Object.entries(m)) if (/^[A-Z]{4}\d{1,2}$/.test(tk)) out[tk] = { qtd: x.q, volBrl: x.v };
      if (!Object.keys(out).length) for (const row of allRows) {
        const tk = String(Array.isArray(row) ? row[iTk] : row?.[cols[iTk]] || '').trim().toUpperCase();
        if (!/^[A-Z]{4}\d{1,2}$/.test(tk)) continue;
        const qtd = parseBrNum(Array.isArray(row) ? row[iQtd] : row?.[cols[iQtd]]);
        const vol = iVol >= 0 ? parseBrNum(Array.isArray(row) ? row[iVol] : row?.[cols[iVol]]) : 0;
        if (!(qtd > 0)) continue;
        const cur = out[tk] || { qtd: 0, volBrl: 0 };
        cur.qtd += qtd;
        cur.volBrl += vol;
        out[tk] = cur;
      }
      if (Object.keys(out).length >= 30) {
        dataRef = iso;
        console.log(`B3 BDI BTC OK (${iso}, ${totalPages}p): ${Object.keys(out).length} ativos`);
        return { dataRef, itens: out };
      }
    } catch (e) {
      if (d <= 3) console.warn(`B3 BDI ${iso} erro:`, e?.message || e);
    }
  }
  return { dataRef, itens: out };
}

/* ---------- 3. Deribit Public API: Opções Cripto (BTC & ETH · IV %, Put/Call Ratio, OI USD) ---------- */
async function coletarOpcoesDeribit() {
  const out = {};
  for (const cur of ['BTC', 'ETH']) {
    try {
      const r = await fetch(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${cur}&kind=option`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) { console.warn(`Deribit ${cur} HTTP ${r.status}`); continue; }
      const j = await r.json();
      const arr = Array.isArray(j?.result) ? j.result : [];
      let callOi = 0, putOi = 0, ivSum = 0, ivW = 0, pxRef = 0;
      for (const it of arr) {
        const oi = num(it.open_interest) || 0;
        const name = String(it.instrument_name || '');
        const iv = num(it.mark_iv);
        const und = num(it.underlying_price);
        if (und > 0) pxRef = und;
        if (oi <= 0) continue;
        if (name.endsWith('-C')) callOi += oi;
        else if (name.endsWith('-P')) putOi += oi;
        if (iv > 5 && iv < 300) { ivSum += iv * oi; ivW += oi; }
      }
      const totOi = callOi + putOi;
      if (totOi > 0) {
        out[cur + 'USDT'] = {
          ivPct: ivW > 0 ? +(ivSum / ivW).toFixed(1) : null,
          pcRatio: callOi > 0 ? +(putOi / callOi).toFixed(2) : null,
          oiUsd: pxRef > 0 ? Math.round(totOi * pxRef) : null,
          callOi: Math.round(callOi),
          putOi: Math.round(putOi),
          fonte: 'Deribit Options',
        };
      }
    } catch (e) {
      console.warn(`Deribit ${cur} erro:`, e?.message || e);
    }
  }
  console.log(`Deribit Opções Cripto OK: ${Object.keys(out).length} moedas`);
  return out;
}

/* ---------- 4. Histórico rolante (60d) para Revisões de Consenso 30d (Earnings/Target Revisions) ---------- */
function atualizarHistoricoRevisoes(anteriorHist, consBr, consUs) {
  const hoje = new Date().toISOString().slice(0, 10);
  const hist = (anteriorHist && typeof anteriorHist === 'object') ? { ...anteriorHist } : {};
  // Guarda snapshot diário compacto (apenas alvoMedio) e remove datas > 65 dias
  const snapBr = {}, snapUs = {};
  for (const [k, v] of Object.entries(consBr || {})) if (v?.alvoMedio > 0) snapBr[k] = v.alvoMedio;
  for (const [k, v] of Object.entries(consUs || {})) if (v?.alvoMedio > 0) snapUs[k] = v.alvoMedio;
  hist[hoje] = { br: snapBr, us: snapUs };
  const datas = Object.keys(hist).sort();
  const corte = Date.now() - 65 * 86400000;
  for (const d of datas) {
    if (Date.parse(d + 'T00:00:00Z') < corte) delete hist[d];
  }
  // Limita a 24 snapshots (mantém sempre o mais antigo dentro de 35d e os mais recentes)
  const validas = Object.keys(hist).sort();
  while (validas.length > 24) {
    const rm = validas.splice(1, 1)[0];
    delete hist[rm];
  }
  // Encontra data de referência ~30 dias atrás (ou mais antiga >= 5 dias atrás)
  const hojeMs = Date.parse(hoje + 'T00:00:00Z');
  let refData = null;
  for (const d of validas) {
    const diffD = Math.round((hojeMs - Date.parse(d + 'T00:00:00Z')) / 86400000);
    if (diffD >= 5 && diffD <= 45) {
      if (!refData || Math.abs(diffD - 30) < Math.abs(Math.round((hojeMs - Date.parse(refData + 'T00:00:00Z')) / 86400000) - 30)) {
        refData = d;
      }
    }
  }
  if (refData && hist[refData]) {
    const refBr = hist[refData].br || {}, refUs = hist[refData].us || {};
    for (const [k, v] of Object.entries(consBr || {})) {
      if (v?.alvoMedio > 0 && refBr[k] > 0) v.rev30dPct = +(((v.alvoMedio / refBr[k]) - 1) * 100).toFixed(1);
    }
    for (const [k, v] of Object.entries(consUs || {})) {
      if (v?.alvoMedio > 0 && refUs[k] > 0) v.rev30dPct = +(((v.alvoMedio / refUs[k]) - 1) * 100).toFixed(1);
    }
  }
  return { hist, refData };
}

async function main() {
  let anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}

  const [consenso, consensoUs, criptoDeriv, opcoesCripto, btc] = await Promise.all([
    coletarConsensoTradingView(B3_LIQUIDAS),
    coletarConsensoUsTradingView(),
    coletarCriptoDerivativos(),
    coletarOpcoesDeribit(),
    coletarBtcB3(),
  ]);

  const consFinal = Object.keys(consenso).length >= 10 ? consenso : (anterior?.consenso || consenso);
  const consUsFinal = Object.keys(consensoUs).length >= 20 ? consensoUs : (anterior?.consenso_us || consensoUs);
  const criptoFinal = Object.keys(criptoDeriv).length >= 5 ? criptoDeriv : (anterior?.cripto_deriv || criptoDeriv);
  const opcFinal = Object.keys(opcoesCripto).length >= 1 ? opcoesCripto : (anterior?.opcoes_cripto || opcoesCripto);
  const btcFinal = Object.keys(btc.itens).length >= 20 ? btc.itens : (anterior?.btc || btc.itens);
  const { hist, refData } = atualizarHistoricoRevisoes(anterior?.hist_alvos, consFinal, consUsFinal);

  const payload = {
    versao: 4,
    atualizado_em: new Date().toISOString(),
    btc_data: btc.dataRef || anterior?.btc_data || null,
    rev_ref_data: refData,
    consenso_cobertos: Object.keys(consFinal).length,
    consenso_us_cobertos: Object.keys(consUsFinal).length,
    cripto_cobertos: Object.keys(criptoFinal).length,
    opcoes_cripto_cobertos: Object.keys(opcFinal).length,
    btc_cobertos: Object.keys(btcFinal).length,
    consenso: consFinal,
    consenso_us: consUsFinal,
    cripto_deriv: criptoFinal,
    opcoes_cripto: opcFinal,
    btc: btcFinal,
    hist_alvos: hist,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload));
  console.log(`consenso-btc.json: br=${payload.consenso_cobertos}, us=${payload.consenso_us_cobertos}, cripto=${payload.cripto_cobertos}, opc=${payload.opcoes_cripto_cobertos}, btc=${payload.btc_cobertos}, hist=${Object.keys(hist).length}d (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
