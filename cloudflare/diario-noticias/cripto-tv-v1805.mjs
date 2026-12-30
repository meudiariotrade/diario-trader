/* v1805 — Cripto pelo TradingView na borda: reserva de quando o WebSocket/REST da Binance não conecta no aparelho
 * (rede, bloqueador ou país). GET /v1/cripto-tv?s=BTC,ETH,AVAX (até 40 códigos, pares em USDT da Binance no TradingView).
 * Cada item: preço, variação de 24 h, horário do preço e símbolo. Dado público, cache de borda de 30 s. Sem Supabase, sem chave.
 * Cripto é 24/7: nada aqui diz "mercado fechado". */
export const VERSAO_CRIPTO_TV = 1805;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const COLS = ['close', 'change', 'update_time', 'description'];
const MAX = 40;
const fin = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

export const limparCripto = (s) => {
  const t = String(s || '').trim().toUpperCase().replace(/^(?:BINANCE|CRYPTO):/, '').replace(/USDT$/, '');
  return /^[A-Z0-9]{2,10}$/.test(t) ? t : '';
};
export function codigos(params) {
  return [...new Set(String(params.get('s') || '').split(',').map(limparCripto).filter(Boolean))].sort().slice(0, MAX);
}
/** Linha do scanner → { px, d1, at, fonte, simbolo }. */
export function linhaCriptoTv(row, agora = Date.now()) {
  const d = Array.isArray(row?.d) ? row.d : [];
  const px = fin(d[0]);
  if (!(px > 0)) return null;
  const ts = fin(d[2]);
  return { px, d1: fin(d[1]), at: ts && ts * 1000 <= agora + 60000 ? new Date(ts * 1000).toISOString() : new Date(agora).toISOString(), fonte: 'TradingView', simbolo: row.s, nome: d[3] || null };
}
export async function cotarCriptoTv(lista, fetcher = fetch, agora = Date.now()) {
  const r = await fetcher('https://scanner.tradingview.com/crypto/scan', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
    body: JSON.stringify({ symbols: { tickers: lista.map((k) => 'BINANCE:' + k + 'USDT'), query: { types: [] } }, columns: COLS }),
  });
  if (!r.ok) throw new Error('TradingView ' + r.status);
  const j = await r.json();
  const itens = {};
  for (const row of Array.isArray(j?.data) ? j.data : []) {
    const k = limparCripto(String(row?.s || '').split(':')[1]);
    const q = linhaCriptoTv(row, agora);
    if (k && q && lista.includes(k)) itens[k] = q;
  }
  return { versao: VERSAO_CRIPTO_TV, consultadoEm: new Date(agora).toISOString(), itens, faltam: lista.filter((k) => !itens[k]) };
}
export async function criptoTvRotaV1805(req, env, E, fetcher = fetch) {
  const u = new URL(req.url), lista = codigos(u.searchParams);
  if (!lista.length) return E({ versao: VERSAO_CRIPTO_TV, itens: {}, faltam: [], erro: 'sem_ativos' }, req, env, 400, 'no-store');
  const cache = globalThis.caches?.default;
  const chave = new Request(u.origin + '/v1/cripto-tv?s=' + lista.join(',') + '&v=' + VERSAO_CRIPTO_TV);
  if (cache) {
    const hit = await cache.match(chave).catch(() => null);
    if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=30');
  }
  try {
    const body = await cotarCriptoTv(lista, fetcher);
    if (cache && Object.keys(body.itens).length) await cache.put(chave, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=30' } })).catch(() => {});
    return E(body, req, env, 200, Object.keys(body.itens).length ? 'public, max-age=30' : 'no-store');
  } catch (e) {
    return E({ versao: VERSAO_CRIPTO_TV, itens: {}, faltam: lista, erro: String(e?.message || e).slice(0, 160) }, req, env, 502, 'no-store');
  }
}
