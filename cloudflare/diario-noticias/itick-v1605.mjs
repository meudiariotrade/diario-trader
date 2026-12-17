/**
 * v1605 — Feed triplo resiliente para índices e futuros EUA:
 *   1) iTick ao vivo (quando env.ITICK_TOKEN estiver configurado no Cloudflare; nunca no código)
 *   2) TradingView Scanner (2ª opção automática)
 *   3) Yahoo Finance Chart API (3ª opção permanente — garante que nunca fique sem dados)
 *
 * Respeita o limite grátis da iTick (5 req REST/min) via cache compartilhado de 60s
 * e rotação conservadora de no máximo 4 símbolos por janela.
 */

const ITICK_MAP = Object.freeze([
  { k: 'SPX', tipo: 'indices', region: 'US', code: 'SPX', tv: 'SP:SPX', yahoo: '^GSPC', nome: 'S&P 500' },
  { k: 'NDX', tipo: 'indices', region: 'US', code: 'NDX', tv: 'NASDAQ:NDX', yahoo: '^NDX', nome: 'Nasdaq 100' },
  { k: 'US30', tipo: 'indices', region: 'US', code: 'US30', tv: 'DJ:DJI', yahoo: '^DJI', nome: 'Dow Jones' },
  { k: 'VIX', tipo: 'indices', region: 'US', code: 'VIX', tv: 'TVC:VIX', yahoo: '^VIX', nome: 'VIX' },
  { k: 'ES', tipo: 'future', region: 'US', code: 'ES', tv: 'CME_MINI:ES1!', yahoo: 'ES=F', nome: 'S&P 500 fut.' },
  { k: 'NQ', tipo: 'future', region: 'US', code: 'NQ', tv: 'CME_MINI:NQ1!', yahoo: 'NQ=F', nome: 'Nasdaq 100 fut.' },
  { k: 'YM', tipo: 'future', region: 'US', code: 'YM', tv: 'CBOT_MINI:YM1!', yahoo: 'YM=F', nome: 'Dow fut.' },
  { k: 'CL', tipo: 'future', region: 'US', code: 'CL', tv: 'NYMEX:CL1!', yahoo: 'CL=F', nome: 'WTI' },
  { k: 'GC', tipo: 'future', region: 'US', code: 'GC', tv: 'COMEX:GC1!', yahoo: 'GC=F', nome: 'Ouro' },
]);

const memCacheV1605 = { ts: 0, cursor: 0, data: null };
const CACHE_TTL_MS = 60_000;
const ITICK_BATCH_MAX = 4; // teto seguro para plano grátis (5 REST/min)

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

async function lerItickUm(item, token, fetcher, baseUrl = 'https://api-free.itick.org') {
  const ep = item.tipo === 'future' ? 'future' : 'indices';
  const base = String(baseUrl || 'https://api-free.itick.org').replace(/\/+$/, '');
  const url = `${base}/${ep}/quote?region=${encodeURIComponent(item.region)}&code=${encodeURIComponent(item.code)}`;
  const r = await fetcher(url, {
    headers: { accept: 'application/json', token },
    signal: AbortSignal.timeout(4500),
  });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  const d = j?.data || j;
  const px = num(d?.ld ?? d?.last ?? d?.price ?? d?.c);
  if (!(px > 0)) return null;
  const pc = num(d?.p ?? d?.prevClose ?? d?.pc);
  let d1 = num(d?.chp ?? d?.changePct);
  if (d1 === null && pc && pc > 0) d1 = ((px - pc) / pc) * 100;
  const ts = num(d?.t);
  return {
    k: item.k,
    nome: item.nome,
    px,
    d1,
    fonte: 'iTick',
    live: true,
    atraso: false,
    em: new Date(ts && ts > 1e11 ? ts : Date.now()).toISOString(),
  };
}

async function lerTradingViewBatch(itens, fetcher) {
  const out = {};
  if (!itens.length) return out;
  const tickers = itens.map((x) => x.tv);
  const r = await fetcher('https://scanner.tradingview.com/global/scan', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ symbols: { tickers, query: { types: [] } }, columns: ['close', 'change', 'update_mode'] }),
    signal: AbortSignal.timeout(5500),
  });
  if (!r.ok) return out;
  const j = await r.json().catch(() => null);
  const rows = Array.isArray(j?.data) ? j.data : [];
  for (const row of rows) {
    const it = itens.find((x) => x.tv === row?.s);
    if (!it) continue;
    const px = num(row?.d?.[0]);
    const d1 = num(row?.d?.[1]);
    const mode = String(row?.d?.[2] || '');
    if (!(px > 0)) continue;
    out[it.k] = {
      k: it.k,
      nome: it.nome,
      px,
      d1,
      fonte: 'TradingView',
      live: mode === 'streaming',
      atraso: /^delayed/i.test(mode) || !mode,
      em: new Date().toISOString(),
    };
  }
  return out;
}

async function lerYahooUm(item, fetcher) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(item.yahoo)}?range=2d&interval=1d`;
  const r = await fetcher(url, {
    headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(4500),
  });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  const meta = j?.chart?.result?.[0]?.meta;
  const px = num(meta?.regularMarketPrice);
  const pc = num(meta?.chartPreviousClose ?? meta?.previousClose);
  if (!(px > 0)) return null;
  const d1 = pc && pc > 0 ? ((px - pc) / pc) * 100 : null;
  return {
    k: item.k,
    nome: item.nome,
    px,
    d1,
    fonte: 'Yahoo',
    live: false,
    atraso: true,
    em: new Date(meta?.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now()).toISOString(),
  };
}

export async function coletarItickComFallbackV1605(env = {}, fetcher = fetch, now = Date.now()) {
  if (memCacheV1605.data && now - memCacheV1605.ts < CACHE_TTL_MS) return memCacheV1605.data;
  const token = String(env?.ITICK_TOKEN || '').trim();
  const itens = {};
  const prevItens = memCacheV1605.data?.itens || {};
  const fontes = { itick: 0, tradingview: 0, yahoo: 0 };

  // 1) iTick ao vivo (rotativo, max 4 req/min quando ITICK_TOKEN estiver configurado)
  if (token.length >= 10) {
    const start = memCacheV1605.cursor % ITICK_MAP.length;
    const lote = [];
    for (let i = 0; i < Math.min(ITICK_BATCH_MAX, ITICK_MAP.length); i++) {
      lote.push(ITICK_MAP[(start + i) % ITICK_MAP.length]);
    }
    memCacheV1605.cursor = (start + lote.length) % ITICK_MAP.length;
    const baseItick = String(env?.ITICK_BASE_URL || 'https://api-free.itick.org').trim();
    const res = await Promise.allSettled(lote.map((it) => lerItickUm(it, token, fetcher, baseItick)));
    res.forEach((p, idx) => {
      if (p.status === 'fulfilled' && p.value) {
        itens[lote[idx].k] = p.value;
        fontes.itick++;
      }
    });
    // Reaproveita snapshots recentes da iTick (< 3 min) dos demais ativos fora do lote
    for (const it of ITICK_MAP) {
      if (!itens[it.k] && prevItens[it.k]?.fonte === 'iTick') {
        const age = now - Date.parse(prevItens[it.k].em || '');
        if (Number.isFinite(age) && age < 180_000) itens[it.k] = prevItens[it.k];
      }
    }
  }

  // 2) TradingView (2ª opção automática para quem faltou)
  const faltamTv = ITICK_MAP.filter((it) => !itens[it.k]);
  if (faltamTv.length) {
    try {
      const tvMap = await lerTradingViewBatch(faltamTv, fetcher);
      for (const [k, v] of Object.entries(tvMap)) {
        itens[k] = v;
        fontes.tradingview++;
      }
    } catch {}
  }

  // 3) Yahoo Finance (3ª opção permanente para garantir cobertura total)
  const faltamYh = ITICK_MAP.filter((it) => !itens[it.k]);
  if (faltamYh.length) {
    const res = await Promise.allSettled(faltamYh.map((it) => lerYahooUm(it, fetcher)));
    res.forEach((p, idx) => {
      if (p.status === 'fulfilled' && p.value) {
        itens[faltamYh[idx].k] = p.value;
        fontes.yahoo++;
      }
    });
  }

  const payload = {
    ok: Object.keys(itens).length > 0,
    em: new Date(now).toISOString(),
    temTokenItick: token.length >= 10,
    cadeia: ['iTick', 'TradingView', 'Yahoo'],
    fontes,
    itens,
  };
  memCacheV1605.ts = now;
  memCacheV1605.data = payload;
  return payload;
}

export async function rotaItickVivoV1605(req, env, responderJson, fetcher = fetch) {
  if (req.method === 'OPTIONS') return responderJson({}, env, req, 204);
  try {
    const data = await coletarItickComFallbackV1605(env, fetcher);
    return responderJson(data, env, req, data.ok ? 200 : 503, 'public, max-age=30, s-maxage=60');
  } catch (err) {
    return responderJson({ ok: false, erro: String(err?.message || err), cadeia: ['iTick', 'TradingView', 'Yahoo'], itens: {} }, env, req, 502, 'no-store');
  }
}

export { ITICK_MAP };
