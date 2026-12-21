/* v1673 — Cotações com o horário verdadeiro e índices dos EUA em tempo real.
 *
 * 1) O scanner do TradingView devolve em update_time a hora da leitura, mas em modo
 *    "delayed_streaming_900" (B3) o preço é de 15 min atrás (600 = 10 min na CME e no S&P).
 *    O app comparava esse horário com o do Profit e às vezes ficava com o preço atrasado.
 *    Aqui o horário passa a ser o do preço (leitura − atraso) e cada item leva atrasoSeg.
 * 2) S&P 500, Nasdaq 100, Nasdaq Composite e Dow Jones: o Yahoo entrega esses índices sem
 *    atraso (regularMarketTime com segundos de idade). Quando o Yahoo está fresco (≤ 120 s) e
 *    o fechamento anterior bate com o da lista (±0,5%), o preço e a variação vêm dele.
 * Sem Supabase. Cache curto em memória (8 s) para não multiplicar pedidos ao Yahoo.
 */
export const VERSAO_TEMPO_REAL = 1673;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const fin = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Segundos de atraso declarados pela fonte ("delayed_streaming_900" → 900). */
export function atrasoSegV1673(modo) {
  const m = /delayed[^0-9]*(\d+)/i.exec(String(modo || ''));
  if (m) return +m[1];
  return /^delayed/i.test(String(modo || '')) ? 900 : 0;
}

/** Desloca o horário do item para a hora real do preço. Não mexe em item já corrigido. */
export function corrigirAtrasoItemV1673(it) {
  if (!it || typeof it !== 'object' || it.atrasoSeg != null) return it;
  const seg = atrasoSegV1673(it.modoAtualizacao ?? it.modo ?? it.update_mode);
  it.atrasoSeg = seg;
  if (!seg) return it;
  for (const k of ['horarioPreco', 'priceAt', 'at']) {
    const t = Date.parse(it[k] || '');
    if (Number.isFinite(t)) it[k] = new Date(t - seg * 1000).toISOString();
  }
  return it;
}

// Símbolo do TradingView (lista) → símbolo do Yahoo em tempo real.
const EUA_VIVO = Object.freeze({
  'SP:SPX': '^GSPC',
  'NASDAQ:NDX': '^NDX',
  'NASDAQ:IXIC': '^IXIC',
  'DJ:DJI': '^DJI',
});
const memo = new Map();

async function yahooVivo(sym, fetcher, agora) {
  const c = memo.get(sym);
  if (c && agora - c.lido < 8000) return c.q;
  let q = null;
  try {
    const r = await fetcher('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=1d&interval=1d', {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) {
      const m = (await r.json())?.chart?.result?.[0]?.meta;
      const px = fin(m?.regularMarketPrice), ts = fin(m?.regularMarketTime);
      const ant = fin(m?.chartPreviousClose ?? m?.previousClose);
      if (px > 0 && ts) q = { px, ant: ant > 0 ? ant : null, at: ts * 1000, max: fin(m?.regularMarketDayHigh), min: fin(m?.regularMarketDayLow) };
    }
  } catch (_) {}
  memo.set(sym, { lido: agora, q });
  return q;
}

/** Troca índices dos EUA atrasados pelo Yahoo em tempo real. Mantém o item original se o Yahoo falhar. */
export async function indicesEuaVivoV1673(itens, fetcher = fetch, agora = Date.now()) {
  const simb = (it) => EUA_VIVO[it?.simboloFonte] || EUA_VIVO[it?.s] || null;
  const alvos = (itens || []).filter((it) => it && simb(it) && atrasoSegV1673(it.modoAtualizacao) > 0);
  await Promise.all(alvos.map(async (it) => {
    const q = await yahooVivo(simb(it), fetcher, agora);
    if (!q || agora - q.at > 120000 || q.at > agora + 60000) return;
    const antLista = fin(it.fechamentoAnterior);
    const ant = q.ant || antLista;
    if (!(ant > 0) || (antLista > 0 && Math.abs(ant / antLista - 1) > 0.005)) return;
    const d1 = +((q.px / ant - 1) * 100).toFixed(4);
    const at = new Date(q.at).toISOString();
    Object.assign(it, {
      px: q.px, d1, dabs: +(q.px - ant).toFixed(4), fechamentoAnterior: ant,
      horarioPreco: at, priceAt: at, modoAtualizacao: 'streaming', atrasoSeg: 0,
      fonte: 'Yahoo (tempo real)', fonteAtraso: 'TradingView ' + (it.modoAtualizacao || ''),
      quoteStatus: 'coerente',
    });
    // v1675: máxima e mínima do dia acompanham o preço ao vivo (a abertura do TradingView não muda).
    if (q.max > 0) it.max = Math.max(q.max, q.px); else if (it.max > 0) it.max = Math.max(it.max, q.px);
    if (q.min > 0) it.min = Math.min(q.min, q.px); else if (it.min > 0) it.min = Math.min(it.min, q.px);
  }));
  return itens;
}

/** Ajusta uma resposta de /v1/macro?modo=cotacoes (itens) ou o painel (mercados.grupos[].itens). */
export async function tempoRealCotacoesV1673(body, fetcher = fetch, agora = Date.now()) {
  if (!body || typeof body !== 'object') return body;
  const listas = [];
  if (Array.isArray(body.itens)) listas.push(body.itens);
  for (const g of body?.mercados?.grupos || []) if (Array.isArray(g?.itens)) listas.push(g.itens);
  for (const l of listas) {
    await indicesEuaVivoV1673(l, fetcher, agora);
    l.forEach(corrigirAtrasoItemV1673);
  }
  return body;
}
