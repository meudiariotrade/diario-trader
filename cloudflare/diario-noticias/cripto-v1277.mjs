/* v1277 — Mesa de cripto: derivativos e liquidez de fontes públicas gratuitas, buscados na borda (Cloudflare) com cache.
 * Rota /v1/cripto?ativo=BTC|ETH. Cada bloco diz de qual corretora veio; uma fonte que falha (ex.: Binance devolve 451
 * para alguns IPs dos EUA) não derruba as outras. Aqui só normalizamos e somamos o livro (para não trafegar o livro inteiro);
 * percentis, quadrantes e zonas estimadas são calculados no aparelho (motor central). Nada privado, nada de usuário.
 * Fontes: Binance USDⓈ-M, Bybit v5, OKX v5, Coinbase Exchange, Deribit, DefiLlama (stablecoins), Yahoo (futuro CME). */

const TIMEOUT = 8000;
const UA = { 'User-Agent': 'Mozilla/5.0 (DiarioTrader)', Accept: 'application/json' };
const ATIVOS = { BTC: { okxCt: 0.01, cme: 'BTC=F' }, ETH: { okxCt: 0.1, cme: 'ETH=F' } };

async function pegar(url, fontes, id) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(TIMEOUT), cf: { cacheTtl: 60 } });
    if (!r.ok) { fontes.push({ id, ok: false, erro: 'HTTP ' + r.status, ms: Date.now() - t0 }); return null; }
    const j = await r.json();
    fontes.push({ id, ok: true, ms: Date.now() - t0 });
    return j;
  } catch (e) {
    fontes.push({ id, ok: false, erro: String(e?.name === 'TimeoutError' ? 'tempo esgotado' : e?.message || e).slice(0, 80), ms: Date.now() - t0 });
    return null;
  }
}
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const asc = (L) => L.filter((x) => x.every((v) => v != null)).sort((a, b) => a[0] - b[0]);
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes + 1, 0));
/** Vencimento do contrato CME de cripto: última sexta-feira do mês (se já passou, a do mês seguinte). */
export function vencimentoCme(agora = Date.now()) {
  const d = new Date(agora);
  for (let k = 0; k < 3; k++) {
    const u = ultimoDia(d.getUTCFullYear(), d.getUTCMonth() + k);
    u.setUTCDate(u.getUTCDate() - ((u.getUTCDay() + 2) % 7)); // volta até sexta
    u.setUTCHours(15, 0, 0, 0); // 16h Londres ≈ 15h UTC (inverno)
    if (u.getTime() > agora + 36e5) return u.getTime();
  }
  return null;
}
/** Soma o livro em US$ dentro de ±1% e ±2% do meio. bids/asks: [[preço, quantidade]]. */
export function somaLivro(bids, asks) {
  const b = (bids || []).map(([p, q]) => [num(p), num(q)]).filter(([p, q]) => p > 0 && q > 0);
  const a = (asks || []).map(([p, q]) => [num(p), num(q)]).filter(([p, q]) => p > 0 && q > 0);
  if (!b.length || !a.length) return null;
  const mid = (Math.max(...b.map((x) => x[0])) + Math.min(...a.map((x) => x[0]))) / 2;
  const s = (L, lo, hi) => L.reduce((t, [p, q]) => (p >= lo && p <= hi ? t + p * q : t), 0);
  const cobre = (L, lado) => (lado < 0 ? Math.min(...L.map((x) => x[0])) <= mid * 0.98 : Math.max(...L.map((x) => x[0])) >= mid * 1.02);
  return { mid, bid1: s(b, mid * 0.99, mid), ask1: s(a, mid, mid * 1.01), bid2: s(b, mid * 0.98, mid), ask2: s(a, mid, mid * 1.02), completo: cobre(b, -1) && cobre(a, 1) };
}

export async function criptoMesa(ativo = 'BTC', agora = Date.now()) {
  const A = String(ativo || 'BTC').toUpperCase();
  const cfg = ATIVOS[A];
  if (!cfg) return { status: 400, body: { erro: 'ativo_nao_suportado', aceitos: Object.keys(ATIVOS) } };
  const sym = A + 'USDT', okxSwap = A + '-USDT-SWAP', fontes = [];
  const B = 'https://fapi.binance.com', BY = 'https://api.bybit.com', OK = 'https://www.okx.com';
  const fim = agora, ini90 = agora - 90 * 864e5;
  const [
    bKl, bOi, bFr, bPi, bTop, bGlob, bTaker, bDepth, bSpot,
    yKl, yOi, yFr, yTk, yRatio,
    oOi, oFr, oFrNow, oLs, oTaker, oLiq,
    cbTk, cbBook, dvol, dBook, llama, cme
  ] = await Promise.all([
    pegar(`${B}/fapi/v1/klines?symbol=${sym}&interval=1h&limit=49`, fontes, 'binance.preco'),
    pegar(`${B}/futures/data/openInterestHist?symbol=${sym}&period=1h&limit=49`, fontes, 'binance.oi'),
    pegar(`${B}/fapi/v1/fundingRate?symbol=${sym}&startTime=${ini90}&limit=1000`, fontes, 'binance.funding'),
    pegar(`${B}/fapi/v1/premiumIndex?symbol=${sym}`, fontes, 'binance.funding_atual'),
    pegar(`${B}/futures/data/topLongShortPositionRatio?symbol=${sym}&period=1h&limit=24`, fontes, 'binance.top'),
    pegar(`${B}/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=1h&limit=24`, fontes, 'binance.varejo'),
    pegar(`${B}/futures/data/takerlongshortRatio?symbol=${sym}&period=1h&limit=24`, fontes, 'binance.taker'),
    pegar(`https://api.binance.com/api/v3/depth?symbol=${sym}&limit=5000`, fontes, 'binance.livro'),
    pegar(`https://api.binance.com/api/v3/ticker/price?symbol=${sym}`, fontes, 'binance.spot'),
    pegar(`${BY}/v5/market/kline?category=linear&symbol=${sym}&interval=60&limit=49`, fontes, 'bybit.preco'),
    pegar(`${BY}/v5/market/open-interest?category=linear&symbol=${sym}&intervalTime=1h&limit=49`, fontes, 'bybit.oi'),
    pegar(`${BY}/v5/market/funding/history?category=linear&symbol=${sym}&startTime=${ini90}&endTime=${fim}&limit=200`, fontes, 'bybit.funding'),
    pegar(`${BY}/v5/market/tickers?category=linear&symbol=${sym}`, fontes, 'bybit.ticker'),
    pegar(`${BY}/v5/market/account-ratio?category=linear&symbol=${sym}&period=1h&limit=24`, fontes, 'bybit.varejo'),
    pegar(`${OK}/api/v5/rubik/stat/contracts/open-interest-volume?ccy=${A}&period=1H`, fontes, 'okx.oi'),
    pegar(`${OK}/api/v5/public/funding-rate-history?instId=${okxSwap}&limit=100`, fontes, 'okx.funding'),
    pegar(`${OK}/api/v5/public/funding-rate?instId=${okxSwap}`, fontes, 'okx.funding_atual'),
    pegar(`${OK}/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=${A}&period=1H`, fontes, 'okx.varejo'),
    pegar(`${OK}/api/v5/rubik/stat/taker-volume?ccy=${A}&instType=CONTRACTS&period=1H`, fontes, 'okx.taker'),
    pegar(`${OK}/api/v5/public/liquidation-orders?instType=SWAP&uly=${A}-USDT&state=filled&limit=100`, fontes, 'okx.liquidacoes'),
    pegar(`https://api.exchange.coinbase.com/products/${A}-USD/ticker`, fontes, 'coinbase.spot'),
    pegar(`https://api.exchange.coinbase.com/products/${A}-USD/book?level=2`, fontes, 'coinbase.livro'),
    pegar(`https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=${A}&start_timestamp=${agora - 200 * 864e5}&end_timestamp=${agora}&resolution=1D`, fontes, 'deribit.dvol'),
    pegar(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${A}&kind=option`, fontes, 'deribit.opcoes'),
    pegar('https://stablecoins.llama.fi/stablecoincharts/all', fontes, 'defillama.stablecoins'),
    pegar(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cfg.cme)}?range=5d&interval=1h`, fontes, 'yahoo.cme')
  ]);

  /* Preço do perpétuo (hora a hora): Binance; se bloqueada, Bybit. */
  let preco = null;
  if (Array.isArray(bKl) && bKl.length) preco = { ex: 'Binance', h1: asc(bKl.map((k) => [Math.floor(k[0] / 1000), num(k[4])])) };
  else if (Array.isArray(yKl?.result?.list)) preco = { ex: 'Bybit', h1: asc(yKl.result.list.map((k) => [Math.floor(+k[0] / 1000), num(k[4])])) };

  /* Contratos em aberto (US$) por corretora. Bybit informa em moedas: converte pelo preço da mesma hora. */
  const oi = [];
  if (Array.isArray(bOi) && bOi.length) oi.push({ ex: 'Binance', h1: asc(bOi.map((x) => [Math.floor(x.timestamp / 1000), num(x.sumOpenInterestValue)])) });
  if (Array.isArray(yOi?.result?.list) && preco) {
    const px = new Map(preco.h1.map(([t, c]) => [t, c]));
    const L = asc(yOi.result.list.map((x) => { const t = Math.floor(+x.timestamp / 1000); return [t, px.has(t) ? num(x.openInterest) * px.get(t) : null]; }));
    if (L.length) oi.push({ ex: 'Bybit', h1: L });
  }
  if (Array.isArray(oOi?.data) && oOi.data.length) oi.push({ ex: 'OKX', h1: asc(oOi.data.slice(0, 49).map((x) => [Math.floor(+x[0] / 1000), num(x[1])])) });

  /* Funding: histórico de 90 dias + taxa atual por corretora (taxa por período de 8 h). */
  const funding = [];
  if (Array.isArray(bFr) && bFr.length) funding.push({ ex: 'Binance', atual: num(bPi?.lastFundingRate), hist: asc(bFr.map((x) => [Math.floor(x.fundingTime / 1000), num(x.fundingRate)])) });
  if (Array.isArray(yFr?.result?.list)) funding.push({ ex: 'Bybit', atual: num(yTk?.result?.list?.[0]?.fundingRate), hist: asc(yFr.result.list.map((x) => [Math.floor(+x.fundingRateTimestamp / 1000), num(x.fundingRate)])) });
  if (Array.isArray(oFr?.data)) funding.push({ ex: 'OKX', atual: num(oFrNow?.data?.[0]?.fundingRate), hist: asc(oFr.data.map((x) => [Math.floor(+x.fundingTime / 1000), num(x.realizedRate ?? x.fundingRate)])) });
  const oiAtual = {};
  oi.forEach((s) => { oiAtual[s.ex] = s.h1.at(-1)?.[1] ?? null; });

  /* Long/short: grandes contas (Binance top traders, por posição) × varejo (contas) + agressão (taker). */
  const ls = {
    topBinance: Array.isArray(bTop) ? asc(bTop.map((x) => [Math.floor(x.timestamp / 1000), num(x.longShortRatio)])) : null,
    varejoBinance: Array.isArray(bGlob) ? asc(bGlob.map((x) => [Math.floor(x.timestamp / 1000), num(x.longShortRatio)])) : null,
    varejoBybit: Array.isArray(yRatio?.result?.list) ? asc(yRatio.result.list.map((x) => { const b = num(x.buyRatio), s = num(x.sellRatio); return [Math.floor(+x.timestamp / 1000), b && s ? b / s : null]; })) : null,
    varejoOkx: Array.isArray(oLs?.data) ? asc(oLs.data.slice(0, 24).map((x) => [Math.floor(+x[0] / 1000), num(x[1])])) : null,
    takerBinance: Array.isArray(bTaker) ? asc(bTaker.map((x) => [Math.floor(x.timestamp / 1000), num(x.buyVol), num(x.sellVol)])) : null,
    takerOkx: Array.isArray(oTaker?.data) ? asc(oTaker.data.slice(0, 24).map((x) => [Math.floor(+x[0] / 1000), num(x[2]), num(x[1])])) : null
  };

  /* Liquidações executadas na OKX (as últimas 100 que a API devolve). */
  let liq = null;
  const det = oLiq?.data?.[0]?.details;
  if (Array.isArray(det)) {
    let longUsd = 0, shortUsd = 0, desde = Infinity;
    const lista = det.map((x) => { const usd = num(x.sz) * cfg.okxCt * num(x.bkPx); const t = +x.ts; desde = Math.min(desde, t); const lado = x.posSide === 'long' || (x.posSide === 'net' && x.side === 'sell') ? 'long' : 'short'; if (lado === 'long') longUsd += usd; else shortUsd += usd; return { t: Math.floor(t / 1000), lado, px: num(x.bkPx), usd }; })
      .filter((x) => x.usd > 0);
    liq = { ex: 'OKX', n: lista.length, longUsd, shortUsd, desde: Number.isFinite(desde) ? Math.floor(desde / 1000) : null, maiores: lista.sort((a, b) => b.usd - a.usd).slice(0, 8) };
  }

  /* Prêmio Coinbase: spot em dólar (Coinbase) contra spot em USDT (Binance; se bloqueada, Bybit spot pelo ticker linear não serve). */
  const cb = num(cbTk?.price), bn = num(bSpot?.price);
  const premio = cb && bn ? { coinbase: cb, binance: bn, pct: (cb / bn - 1) * 100, nota: 'Binance cotada em USDT; o desvio do USDT contra o dólar entra no número.' } : null;

  /* Basis do futuro CME (Yahoo, contrato contínuo) anualizado até o vencimento estimado. */
  let basis = null;
  const fut = num(cme?.chart?.result?.[0]?.meta?.regularMarketPrice), spot = cb || bn;
  if (fut && spot) {
    const venc = vencimentoCme(agora), dias = venc ? (venc - agora) / 864e5 : null;
    basis = { fonte: 'Yahoo ' + cfg.cme, futuro: fut, spot, spotFonte: cb ? 'Coinbase' : 'Binance', pct: (fut / spot - 1) * 100, dias, anual: dias > 2 ? (fut / spot - 1) * 365 / dias * 100 : null, venc };
  }

  /* DVOL (índice de volatilidade implícita de 30 dias da Deribit), diário. */
  const dvolL = Array.isArray(dvol?.result?.data) ? asc(dvol.result.data.map((x) => [Math.floor(x[0] / 1000), num(x[4])])) : null;
  /* Inclinação (skew): IV de put 10% abaixo − IV de call 10% acima, no vencimento mais próximo de 30 dias. */
  let skew = null;
  if (Array.isArray(dBook?.result) && dBook.result.length) {
    const M = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
    const op = dBook.result.map((x) => { const m = /^[A-Z]+-(\d{1,2})([A-Z]{3})(\d{2})-(\d+)-([CP])$/.exec(x.instrument_name || ''); if (!m) return null;
      return { venc: Date.UTC(2000 + +m[3], M[m[2]], +m[1], 8), k: +m[4], tipo: m[5], iv: num(x.mark_iv), s: num(x.underlying_price) }; }).filter((x) => x && x.iv > 0 && x.s > 0);
    const vencs = [...new Set(op.map((x) => x.venc))].filter((v) => v > agora + 7 * 864e5);
    const alvo = vencs.sort((a, b) => Math.abs(a - agora - 30 * 864e5) - Math.abs(b - agora - 30 * 864e5))[0];
    if (alvo) {
      const L = op.filter((x) => x.venc === alvo), s = L[0].s;
      const perto = (tipo, k) => L.filter((x) => x.tipo === tipo).sort((a, b) => Math.abs(a.k - k) - Math.abs(b.k - k))[0];
      const p = perto('P', s * 0.9), c = perto('C', s * 1.1), atm = perto('C', s);
      if (p && c) skew = { fonte: 'Deribit', venc: alvo, dias: (alvo - agora) / 864e5, s, put: { k: p.k, iv: p.iv }, call: { k: c.k, iv: c.iv }, atm: atm ? atm.iv : null, rr: p.iv - c.iv };
    }
  }
  /* Stablecoins (DefiLlama): oferta total em dólar, diária, últimos 120 dias. */
  const stable = Array.isArray(llama) ? asc(llama.slice(-120).map((x) => [num(x.date), num(x.totalCirculatingUSD?.peggedUSD)])) : null;

  /* Profundidade do livro spot: Binance (USDT) e Coinbase (USD). */
  const prof = [];
  const lb = bDepth && somaLivro(bDepth.bids, bDepth.asks); if (lb) prof.push({ ex: 'Binance', par: A + '/USDT', ...lb });
  const lc = cbBook && somaLivro(cbBook.bids, cbBook.asks); if (lc) prof.push({ ex: 'Coinbase', par: A + '/USD', ...lc });

  const body = { v: 1277, ativo: A, em: new Date(agora).toISOString(), fontes, preco, oi, oiAtual, funding, ls, liq, premio, basis, dvol: dvolL, skew, stable, prof };
  const ok = fontes.filter((f) => f.ok).length;
  return { status: ok ? 200 : 502, body, ttl: ok >= fontes.length / 2 ? 300 : 120 };
}

/** Rota pública /v1/cripto no Worker de produção: cache de borda (5 min com a maioria das fontes; 2 min se poucas responderam). */
export async function criptoRotaV1277(request, env) {
  const u = new URL(request.url), a = (u.searchParams.get('ativo') || 'BTC').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
  const o = request.headers.get('origin');
  const cab = (ttl) => ({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl, Vary: 'Origin', ...(o && o === env?.ALLOWED_ORIGIN ? { 'Access-Control-Allow-Origin': o } : {}) });
  const cache = globalThis.caches?.default, chave = new Request(u.origin + '/v1/cripto?ativo=' + a);
  if (cache) { const hit = await cache.match(chave); if (hit) return new Response(await hit.text(), { status: 200, headers: cab(60) }); }
  try {
    const r = await criptoMesa(a);
    const txt = JSON.stringify(r.body);
    if (r.status === 200 && cache) await cache.put(chave, new Response(txt, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + r.ttl } }));
    return new Response(txt, { status: r.status, headers: cab(r.status === 200 ? 60 : 0) });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), { status: 502, headers: cab(0) });
  }
}
