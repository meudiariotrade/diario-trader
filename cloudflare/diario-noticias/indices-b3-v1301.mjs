/* v1301 — Carteira teórica dos índices da B3 (dado público oficial), servida pela borda com cache.
 * Rota GET /v1/indices-b3. Para cada índice devolve a quantidade teórica de cada ação e o redutor,
 * que é exatamente o que a B3 usa para calcular o índice: nível = Σ(quantidade × preço) ÷ redutor.
 * Com isso o aparelho calcula a contribuição de cada ação em pontos sem aproximação.
 * A carteira muda só no rebalanceamento (a cada 4 meses) e nos ajustes de proventos: cache de 6 h na borda
 * e a última leitura boa guardada no KV (se a B3 falhar, devolve a anterior marcada como "antiga").
 * Nada privado, nada de usuário. */

const B3 = 'https://sistemaswebb3-listados.b3.com.br/indexProxy/indexCall/GetPortfolioDay/';
// v1644: ISE B3 (ISEE) e Carbono Eficiente (ICO2) para a tela ESG do Terminal.
export const INDICES_V1301 = Object.freeze(['IBOV', 'SMLL', 'IFNC', 'IMOB', 'IDIV', 'UTIL', 'ICON', 'IMAT', 'IEEX', 'INDX', 'ISEE', 'ICO2']);
export const NOMES_V1301 = Object.freeze({
  IBOV: 'Ibovespa', SMLL: 'Small Cap', IFNC: 'Financeiro', IMOB: 'Imobiliário', IDIV: 'Dividendos',
  UTIL: 'Utilidade Pública', ICON: 'Consumo', IMAT: 'Materiais Básicos', IEEX: 'Energia Elétrica', INDX: 'Industrial',
  ISEE: 'ISE B3 (sustentabilidade)', ICO2: 'Carbono Eficiente',
});
const KV_CHAVE = 'diario:indices-b3:v1301';
const TTL_BORDA = 6 * 3600;
const TIMEOUT = 9000;

/** "13.961.580,48956946" → 13961580.48956946 */
export function numeroB3(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const n = Number(s.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
/** "07/12/26" → "2026-12-07" */
export function dataB3(v) {
  const m = String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{2,4})$/);
  if (!m) return null;
  const ano = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${ano}-${m[2]}-${m[1]}`;
}
/** Resposta da B3 → { data, redutor, itens: [[ticker, quantidadeTeorica, participacao%]] } (inválida → null). */
export function normalizarCarteira(j) {
  const redutor = numeroB3(j?.header?.reductor);
  const res = Array.isArray(j?.results) ? j.results : [];
  const itens = [];
  for (const r of res) {
    const t = String(r?.cod || '').trim().toUpperCase();
    const q = numeroB3(r?.theoricalQty), p = numeroB3(r?.part);
    if (/^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t) && q > 0 && p >= 0) itens.push([t, q, p]);
  }
  if (!(redutor > 0) || itens.length < 5) return null;
  const soma = itens.reduce((s, x) => s + x[2], 0);
  if (soma < 95 || soma > 105) return null; // participação precisa fechar ~100%
  return { data: dataB3(j?.header?.date), redutor, itens };
}

async function umaCarteira(indice, buscar) {
  const corpo = { language: 'pt-br', pageNumber: 1, pageSize: 200, index: indice, segment: '1' };
  const url = B3 + btoa(JSON.stringify(corpo));
  const r = await buscar(url, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (DiarioTrader)' }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const c = normalizarCarteira(await r.json());
  if (!c) throw new Error('carteira inválida');
  return c;
}

/** Busca todas as carteiras (uma de cada vez, para não pressionar a B3). */
export async function carteirasB3(buscar = fetch) {
  const indices = {}, fontes = [];
  for (const i of INDICES_V1301) {
    const t0 = Date.now();
    try { indices[i] = { nome: NOMES_V1301[i], ...(await umaCarteira(i, buscar)) }; fontes.push({ id: i, ok: true, ms: Date.now() - t0 }); }
    catch (e) { fontes.push({ id: i, ok: false, erro: String(e?.message || e).slice(0, 80), ms: Date.now() - t0 }); }
  }
  return { indices, fontes };
}

export async function indicesB3Rota(request, env, buscar = fetch) {
  const u = new URL(request.url), o = request.headers.get('origin');
  const cab = (ttl) => ({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl, Vary: 'Origin', ...(o && o === env?.ALLOWED_ORIGIN ? { 'Access-Control-Allow-Origin': o } : {}) });
  const cache = globalThis.caches?.default, chave = new Request(u.origin + '/v1/indices-b3?v=1644');
  if (cache) { try { const hit = await cache.match(chave); if (hit) return new Response(await hit.text(), { status: 200, headers: cab(3600) }); } catch (e) { /* segue para a origem */ } }
  let anterior = null;
  try { anterior = await env?.NEWS_CACHE?.get(KV_CHAVE, 'json'); } catch (e) { anterior = null; }
  const { indices, fontes } = await carteirasB3(buscar);
  const okIbov = !!indices.IBOV;
  let corpo;
  if (okIbov) {
    // índice que falhou agora mantém a última carteira boa
    for (const i of INDICES_V1301) if (!indices[i] && anterior?.indices?.[i]) indices[i] = { ...anterior.indices[i], antiga: true };
    corpo = { versao: 1301, consultadoEm: new Date().toISOString(), fonte: 'B3 · carteira teórica do dia', indices, fontes };
    try { await env?.NEWS_CACHE?.put(KV_CHAVE, JSON.stringify(corpo)); } catch (e) { /* cache é opcional */ }
  } else if (anterior?.indices?.IBOV) {
    corpo = { ...anterior, antiga: true, fontes };
  } else {
    return new Response(JSON.stringify({ error: 'B3 indisponível agora', fontes }), { status: 502, headers: cab(0) });
  }
  const txt = JSON.stringify(corpo);
  if (cache && okIbov) { try { await cache.put(chave, new Response(txt, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + TTL_BORDA } })); } catch (e) { /* segue */ } }
  return new Response(txt, { status: 200, headers: cab(okIbov ? 3600 : 300) });
}
