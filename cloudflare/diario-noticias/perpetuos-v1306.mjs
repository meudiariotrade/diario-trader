/* v1306 — Contrato perpétuo 24h de EWZ (Hyperliquid, mercado "xyz"), servido pela borda com cache curto.
 * Rota GET /v1/perpetuos. Dado público de mercado (preço, oráculo, financiamento, posições em aberto);
 * nada privado, nada de usuário. Cache de 20 s na borda: todos os aparelhos dividem a mesma leitura.
 * O preço que se forma no fim de semana, no feriado e de madrugada antecipa a reabertura do EWZ na NYSE. */

const HL = 'https://api.hyperliquid.xyz/info';
export const PERPETUOS_V1306 = Object.freeze({ 'xyz:EWZ': { id: 'EWZ', nome: 'EWZ · Brasil (iShares MSCI Brazil)' } });
const TTL_BORDA = 20;
const TIMEOUT = 8000;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

/** Resposta de metaAndAssetCtxs → contratos da lista, com números prontos (inválida → []). */
export function normalizarPerpetuos(j, lista = PERPETUOS_V1306) {
  const [meta, ctx] = Array.isArray(j) ? j : [];
  const uni = Array.isArray(meta?.universe) ? meta.universe : [];
  const out = [];
  uni.forEach((u, i) => {
    const info = lista[u?.name];
    const c = Array.isArray(ctx) ? ctx[i] : null;
    if (!info || !c) return;
    const mark = num(c.markPx), oraculo = num(c.oraclePx), fin = num(c.funding), oi = num(c.openInterest);
    if (!(mark > 0)) return;
    out.push({
      coin: u.name, id: info.id, nome: info.nome,
      mark, oraculo, meio: num(c.midPx), anterior24h: num(c.prevDayPx),
      premio: oraculo > 0 ? mark / oraculo - 1 : null,
      financiamentoHora: fin, financiamentoAno: fin == null ? null : fin * 24 * 365,
      posicoesUsd: oi != null ? oi * mark : null, volume24hUsd: num(c.dayNtlVlm),
      alavancagemMax: num(u.maxLeverage), suspenso: !!u.isDelisted,
    });
  });
  return out;
}

export async function perpetuosRota(request, env, buscar = fetch) {
  const u = new URL(request.url), o = request.headers.get('origin');
  const cab = (ttl) => ({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl, Vary: 'Origin', ...(o && o === env?.ALLOWED_ORIGIN ? { 'Access-Control-Allow-Origin': o } : {}) });
  const cache = globalThis.caches?.default, chave = new Request(u.origin + '/v1/perpetuos?v=1306');
  if (cache) { try { const hit = await cache.match(chave); if (hit) return new Response(await hit.text(), { status: 200, headers: cab(TTL_BORDA) }); } catch (e) { /* segue para a origem */ } }
  try {
    const r = await buscar(HL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'metaAndAssetCtxs', dex: 'xyz' }), signal: AbortSignal.timeout(TIMEOUT) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const itens = normalizarPerpetuos(await r.json());
    if (!itens.length) throw new Error('contrato não encontrado');
    const txt = JSON.stringify({ versao: 1306, consultadoEm: new Date().toISOString(), fonte: 'Hyperliquid · mercado xyz', itens });
    if (cache) { try { await cache.put(chave, new Response(txt, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + TTL_BORDA } })); } catch (e) { /* segue */ } }
    return new Response(txt, { status: 200, headers: cab(TTL_BORDA) });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Perpétuos indisponíveis agora', detalhe: String(e?.message || e).slice(0, 80) }), { status: 502, headers: cab(0) });
  }
}
