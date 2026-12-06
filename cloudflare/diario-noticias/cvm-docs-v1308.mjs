/* v1308 — Fatos relevantes e comunicados ao mercado (CVM · RAD/ENET) das empresas da carteira.
 * Rota GET /v1/cvm-docs?r=PETR,VALE (raízes de ticker, até 40). Dado público; o aparelho manda só as raízes.
 * - Raiz → código CVM: lista oficial de empresas da B3, guardada no KV por 30 dias.
 * - Documentos: consulta do RAD dos últimos 7 dias (Fato Relevante e Comunicado ao Mercado), uma leitura
 *   compartilhada por todos com cache de 15 min na borda; o filtro pela carteira é feito depois, sem nova consulta. */

const RAD = 'https://www.rad.cvm.gov.br/ENET/frmConsultaExternaCVM.aspx/ListarDocumentos';
const B3 = 'https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetInitialCompanies/';
export const CATEGORIAS_V1308 = Object.freeze({ IPE_4_: 'Fato Relevante', IPE_6_: 'Comunicado ao Mercado' });
const KV_COD = 'diario:cvm-codigos:v1308';
const TTL_DOCS = 900, TTL_COD = 30 * 86400e3, DIAS = 7, TIMEOUT = 12000;
const UA = { 'User-Agent': 'Mozilla/5.0 (DiarioTrader)' };

/** "01444-3" ou "14443" → "14443" (mesma chave para RAD e B3). */
export const codigoCVM = (v) => String(v ?? '').replace(/\D/g, '').replace(/^0+/, '');
const semTag = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const dataBR = (d) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;

/** Texto "dados" do RAD → [{cod, empresa, categoria, assunto, entrega (ISO -03:00), protocolo}]. */
export function lerRAD(dados) {
  const out = [];
  for (const reg of String(dados || '').split('&*')) {
    const c = reg.split('$&');
    if (c.length < 12) continue;
    const cod = codigoCVM(c[0]);
    const m = semTag(c[6]).match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
    const prot = (reg.match(/NumeroProtocoloEntrega=(\d+)/) || [])[1];
    if (!cod || !m || !prot) continue;
    const tipo = semTag(c[3]).replace(/^-?\s*$/, '');
    const assunto = semTag(c[c.length - 1]) || semTag(c[4]).replace(/^\s*-\s*$|\s*-\s*$/, '') || tipo || semTag(c[2]);
    out.push({ cod, empresa: semTag(c[1]), categoria: semTag(c[2]), tipo, assunto, entrega: `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00-03:00`, protocolo: prot });
  }
  return out;
}

async function radCategoria(cat, de, ate, buscar) {
  const corpo = { dataDe: dataBR(de), dataAte: dataBR(ate), empresa: '', setorAtividade: '-1', categoriaEmissor: '-1', situacaoEmissor: '-1', tipoParticipante: '-1', dataReferencia: '', categoria: cat + '-1_-1', periodo: '2', horaIni: '', horaFim: '', palavraChave: '', ultimaDtRef: 'false', tipoEmpresa: '0', token: '', versaoCaptcha: '' };
  const r = await buscar(RAD, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', ...UA }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) throw new Error('RAD HTTP ' + r.status);
  const j = await r.json();
  if (j?.d?.temErro) throw new Error('RAD: ' + String(j.d.msgErro || 'erro').slice(0, 60));
  return lerRAD(j?.d?.dados);
}

/** Documentos dos últimos 7 dias, todas as empresas (cache compartilhado). */
async function documentos(u, buscar, agora) {
  const cache = globalThis.caches?.default, chave = new Request(u.origin + '/v1/cvm-docs?base=1308');
  if (cache) { try { const hit = await cache.match(chave); if (hit) return await hit.json(); } catch (e) { /* segue */ } }
  const ate = new Date(agora), de = new Date(agora - DIAS * 86400e3);
  const docs = [];
  for (const cat of Object.keys(CATEGORIAS_V1308)) docs.push(...await radCategoria(cat, de, ate, buscar));
  const base = { consultadoEm: new Date(agora).toISOString(), docs };
  if (cache) { try { await cache.put(chave, new Response(JSON.stringify(base), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + TTL_DOCS } })); } catch (e) { /* segue */ } }
  return base;
}

/** Raiz do ticker → código CVM pela lista da B3 (busca só as raízes que faltam). */
async function codigos(raizes, env, buscar, agora) {
  let mapa = {};
  try { mapa = (await env?.NEWS_CACHE?.get(KV_COD, 'json')) || {}; } catch (e) { mapa = {}; }
  let mudou = false;
  for (const r of raizes) {
    if (mapa[r] && agora - (mapa[r].em || 0) < TTL_COD) continue;
    try {
      const q = btoa(JSON.stringify({ language: 'pt-br', pageNumber: 1, pageSize: 20, company: r }));
      const x = await buscar(B3 + q, { headers: { Accept: 'application/json', ...UA }, signal: AbortSignal.timeout(TIMEOUT) });
      if (!x.ok) continue;
      const hit = ((await x.json())?.results || []).find((e) => String(e.issuingCompany || '').toUpperCase() === r);
      mapa[r] = { cod: hit ? codigoCVM(hit.codeCVM) : '', nome: hit?.tradingName || '', em: agora };
      mudou = true;
    } catch (e) { /* tenta na próxima */ }
  }
  if (mudou) { try { await env?.NEWS_CACHE?.put(KV_COD, JSON.stringify(mapa)); } catch (e) { /* opcional */ } }
  return mapa;
}

export function raizesDe(param) {
  return [...new Set(String(param || '').toUpperCase().split(',').map((t) => t.trim().replace(/\.SA$/, '').match(/^([A-Z][A-Z0-9]{3})\d{1,2}$/)?.[1] || (/^[A-Z][A-Z0-9]{3}$/.test(t.trim()) ? t.trim() : '')).filter(Boolean))].sort().slice(0, 40);
}

export async function cvmDocsRota(request, env, buscar = fetch, agora = Date.now()) {
  const u = new URL(request.url), o = request.headers.get('origin');
  const cab = (ttl) => ({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl, Vary: 'Origin', ...(o && o === env?.ALLOWED_ORIGIN ? { 'Access-Control-Allow-Origin': o } : {}) });
  const raizes = raizesDe(u.searchParams.get('r'));
  if (!raizes.length) return new Response(JSON.stringify({ error: 'informe r=PETR,VALE' }), { status: 400, headers: cab(0) });
  try {
    const [base, mapa] = await Promise.all([documentos(u, buscar, agora), codigos(raizes, env, buscar, agora)]);
    const porCod = new Map(raizes.filter((r) => mapa[r]?.cod).map((r) => [mapa[r].cod, r]));
    const itens = base.docs.filter((d) => porCod.has(d.cod)).map((d) => ({ ...d, raiz: porCod.get(d.cod), link: 'https://www.rad.cvm.gov.br/ENET/frmExibirArquivoIPEExterno.aspx?NumeroProtocoloEntrega=' + d.protocolo }))
      .sort((a, b) => (a.entrega < b.entrega ? 1 : -1));
    const semCodigo = raizes.filter((r) => !mapa[r]?.cod);
    return new Response(JSON.stringify({ versao: 1308, consultadoEm: base.consultadoEm, dias: DIAS, fonte: 'CVM · RAD (Fato Relevante e Comunicado ao Mercado)', raizes, semCodigo, totalMercado: base.docs.length, itens }), { status: 200, headers: cab(300) });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'CVM indisponível agora', detalhe: String(e?.message || e).slice(0, 80) }), { status: 502, headers: cab(0) });
  }
}
