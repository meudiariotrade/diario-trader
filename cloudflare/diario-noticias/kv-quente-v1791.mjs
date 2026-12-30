/**
 * v1791 — Notícias, mesa e cotações gravadas no D1 (HISTORICO), não no KV.
 *
 * O plano grátis da Cloudflare dá 1000 gravações de KV por dia (zera às 21h de Brasília). Só esses três blobs, reescritos
 * a cada rodada do cron, gastavam ~830 por dia útil: o limite estourava entre 16h30 e 18h30 e, até as 21h, nenhuma
 * gravação passava (cotações paradas, /v1/mercado em 503, Fechamento sem sair ou repetido). O D1 grátis aceita 100 mil
 * linhas gravadas por dia. A leitura cai no KV se o D1 estiver vazio ou velho (primeiro deploy, D1 fora do ar).
 */
const T = 'kv_quente_v1791';
const MAX = 1_800_000; // D1 aceita até 2 MB por linha
const FRESCO_MS = 15 * 60_000;
let pronto = null;
function preparar(db) {
  if (!pronto) pronto = db.prepare(`CREATE TABLE IF NOT EXISTS ${T} (k TEXT PRIMARY KEY, v TEXT NOT NULL, em INTEGER NOT NULL)`).run().catch((e) => { pronto = null; throw e; });
  return pronto;
}
/** Grava no D1; só usa o KV se o D1 falhar. Devolve onde gravou ('d1' | 'kv'). */
export async function gravarQuente(env, k, v, opcoesKv = undefined) {
  const db = env?.HISTORICO;
  if (db?.prepare && typeof v === 'string' && v.length < MAX) {
    try {
      await preparar(db);
      await db.prepare(`INSERT INTO ${T} (k, v, em) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = ?2, em = ?3`).bind(k, v, Date.now()).run();
      return 'd1';
    } catch { /* cai no KV */ }
  }
  await env.NEWS_CACHE.put(k, v, opcoesKv);
  return 'kv';
}
/** Momento do dado guardado no próprio JSON (atualizadoEm, gerado…); sem ele, 0. */
function momento(txt) {
  try { const j = JSON.parse(txt); const t = Date.parse(j?.atualizadoEm || j?.geradoEm || j?.gerado || j?.em || ''); return Number.isFinite(t) ? t : 0; } catch { return 0; }
}
/** Texto mais novo entre o D1 e o KV.
 * v1797: antes, com o D1 passando de 15 min (uma coleta que falhou), a leitura voltava para o KV, que desde a v1795 só tem a
 * cópia de antes da publicação: horas de atraso, e /v1/panorama respondia 503 (29/12, 18h20). Agora o KV só ganha se for mais novo. */
export async function lerQuenteTexto(env, k) {
  const db = env?.HISTORICO;
  let r = null;
  if (db?.prepare) { try { await preparar(db); r = await db.prepare(`SELECT v, em FROM ${T} WHERE k = ?1`).bind(k).first(); } catch { r = null; } }
  if (r && Date.now() - Number(r.em) < FRESCO_MS) return r.v;
  const bruto = env?.NEWS_CACHE ? await env.NEWS_CACHE.get(k).catch(() => null) : null;
  const kv = typeof bruto === 'string' ? bruto : bruto != null ? JSON.stringify(bruto) : null;
  if (!r?.v) return kv ?? null;
  if (!kv) return r.v;
  const tD1 = momento(r.v) || Number(r.em) || 0, tKv = momento(kv);
  return tKv > tD1 ? kv : r.v;
}
export async function lerQuente(env, k) {
  const t = await lerQuenteTexto(env, k);
  if (!t) return null;
  try { return JSON.parse(t); } catch { return null; }
}
export const TABELA_QUENTE_V1791 = T;
