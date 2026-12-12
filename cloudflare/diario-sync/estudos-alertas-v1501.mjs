/* v1501 — Meus Estudos: alertas com o app fechado.
 * O app manda para cá só o necessário para conferir os alertas ativos: chave do alerta, ativo, nível, tipo
 * (atingir, cruzar para cima, cruzar para baixo), a identificação curta do nível e a inscrição de push deste
 * aparelho. Tudo no KV privado (FILES_KV) deste Worker, separado por conta (uid do login). Nada no Supabase.
 * O Worker diario-radar lê a lista pela ligação interna (InternoV1245), confere a cotação no cron e avisa por push.
 * Chaves no KV:
 *   estudos-alertas:<uid>         → { v, alertas, inscricao, atualizadoEm }   (só o app grava)
 *   estudos-alertas-estado:<uid>  → { v, alertas: { <chave>: { lado, armado, nivel, modo, ultimo } }, inscricaoVencida }
 *                                   (o cron grava só quando algo muda; o app grava ao avisar com o app aberto)
 * Deduplicação com o app aberto: quando o app avisa, ele manda o disparo (POST /disparo) e a ocorrência fica
 * consumida aqui; o cron só volta a avisar esse alerta depois que o preço se afasta 0,5% do nível (mesma regra do app).
 */
export const PREFIXO_LISTA_V1501 = 'estudos-alertas:';
export const PREFIXO_ESTADO_V1501 = 'estudos-alertas-estado:';
export const MAX_ALERTAS_V1501 = 120;
const MODOS = new Set(['atingir', 'acima', 'abaixo']);
const CHAVE_RE = /^[A-Za-z0-9_.-]{1,120}$/;
const TK_RE = /^[A-Z0-9.^=_!:$-]{1,24}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const B64U = /^[A-Za-z0-9_-]+={0,2}$/;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const texto = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** Lista vinda do app → só os campos aceitos. Devolve null se algo não confere. */
export function limparAlertasV1501(lista) {
  if (!Array.isArray(lista) || lista.length > MAX_ALERTAS_V1501) return null;
  const out = [], vistos = new Set();
  for (const a of lista) {
    const chave = String(a?.chave || ''), tk = String(a?.tk || '').toUpperCase();
    const nivel = Number(a?.nivel), modo = String(a?.modo || 'atingir');
    if (!CHAVE_RE.test(chave) || !TK_RE.test(tk) || !fin(nivel) || !(nivel > 0) || !MODOS.has(modo)) return null;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    out.push({ chave, tk, nivel, modo, rotulo: texto(a?.rotulo, 40), estudo: texto(a?.estudo, 40) });
  }
  return out;
}

/** Inscrição de push do aparelho (PushSubscription.toJSON()) → só endpoint e chaves. */
export function limparInscricaoV1501(sub) {
  if (sub == null) return null;
  const endpoint = String(sub?.endpoint || ''), p256dh = String(sub?.keys?.p256dh || ''), auth = String(sub?.keys?.auth || '');
  let u; try { u = new URL(endpoint); } catch { return undefined; }
  if (u.protocol !== 'https:' || endpoint.length > 1024 || !B64U.test(p256dh) || !B64U.test(auth) || p256dh.length < 80 || p256dh.length > 100 || auth.length < 16 || auth.length > 32) return undefined;
  return { endpoint, keys: { p256dh, auth } };
}

export const chaveListaV1501 = (uid) => PREFIXO_LISTA_V1501 + uid;
export const chaveEstadoV1501 = (uid) => PREFIXO_ESTADO_V1501 + uid;
async function lerJson(kv, k) { try { const v = await kv.get(k, 'json'); return v && typeof v === 'object' ? v : null; } catch { return null; } }

/** Resumo do estado para o app (sem dados de outros alertas nem da inscrição). */
export function resumoEstadoV1501(estado) {
  const out = {};
  for (const [k, v] of Object.entries(estado?.alertas || {})) if (v && typeof v === 'object') out[k] = { lado: v.lado || null, armado: v.armado !== false, ultimo: v.ultimo || null };
  return { alertas: out, inscricaoVencida: estado?.inscricaoVencida || null, conferidoEm: estado?.conferidoEm || null };
}

/** Rotas do app: GET/PUT/DELETE /v1/estudos/alertas e POST /v1/estudos/alertas/disparo. */
export async function rotaEstudosAlertasV1501(req, env, uid, url, origin, out) {
  const kv = env.FILES_KV;
  if (!kv) return out({ error: 'kv_indisponivel' }, 503, origin, env);
  if (!UUID.test(uid)) return out({ error: 'login_invalido' }, 401, origin, env);
  const kL = chaveListaV1501(uid), kE = chaveEstadoV1501(uid);
  if (url.pathname === '/v1/estudos/alertas/disparo') {
    if (req.method !== 'POST') return out({ error: 'metodo_invalido' }, 405, origin, env);
    let b; try { b = await req.json(); } catch { return out({ error: 'json_invalido' }, 400, origin, env); }
    const chave = String(b?.chave || ''), em = Number(b?.em), px = Number(b?.px);
    if (!CHAVE_RE.test(chave) || !Number.isSafeInteger(em) || em <= 0 || em > Date.now() + 300000 || !fin(px) || !(px > 0)) return out({ error: 'disparo_invalido' }, 400, origin, env);
    const lista = await lerJson(kv, kL);
    const a = (lista?.alertas || []).find((x) => x.chave === chave);
    if (!a) return out({ ok: true, ignorado: 'alerta_fora_da_lista' }, 200, origin, env);
    const estado = (await lerJson(kv, kE)) || { v: 1, alertas: {} };
    estado.alertas ||= {};
    const ant = estado.alertas[chave];
    // Mesmo disparo (ou um mais antigo) não regrava: economiza escrita no KV.
    if (ant?.ultimo && Number(ant.ultimo.em) >= em) return out({ ok: true, ja: true }, 200, origin, env);
    estado.alertas[chave] = { lado: px >= a.nivel ? 'acima' : 'abaixo', armado: false, nivel: a.nivel, modo: a.modo, ultimo: { em, px, fonte: texto(b?.fonte, 20), origem: 'app', ocorrencia: chave + '@' + em } };
    await kv.put(kE, JSON.stringify(estado));
    return out({ ok: true }, 200, origin, env);
  }
  if (url.pathname !== '/v1/estudos/alertas') return out({ error: 'nao_encontrado' }, 404, origin, env);
  if (req.method === 'GET') {
    const lista = await lerJson(kv, kL), estado = await lerJson(kv, kE);
    return out({ ok: true, alertas: (lista?.alertas || []).length, temInscricao: !!lista?.inscricao, atualizadoEm: lista?.atualizadoEm || null, estado: resumoEstadoV1501(estado) }, 200, origin, env);
  }
  if (req.method === 'DELETE') {
    await kv.delete(kL); await kv.delete(kE);
    return out({ ok: true, apagado: true }, 200, origin, env);
  }
  if (req.method !== 'PUT') return out({ error: 'metodo_invalido' }, 405, origin, env);
  const bruto = await req.text();
  if (bruto.length > 60000) return out({ error: 'muito_grande' }, 413, origin, env);
  let b; try { b = JSON.parse(bruto); } catch { return out({ error: 'json_invalido' }, 400, origin, env); }
  const alertas = limparAlertasV1501(b?.alertas);
  if (!alertas) return out({ error: 'alertas_invalidos' }, 400, origin, env);
  const inscricao = limparInscricaoV1501(b?.inscricao);
  if (inscricao === undefined) return out({ error: 'inscricao_invalida' }, 400, origin, env);
  const anterior = await lerJson(kv, kL);
  if (!alertas.length && !inscricao) {
    await kv.delete(kL); await kv.delete(kE);
    return out({ ok: true, alertas: 0, temInscricao: false, estado: resumoEstadoV1501(null) }, 200, origin, env);
  }
  await kv.put(kL, JSON.stringify({ v: 1, alertas, inscricao, atualizadoEm: new Date().toISOString() }));
  let estado = await lerJson(kv, kE);
  // Inscrição nova depois de uma vencida: libera o envio de novo.
  if (estado?.inscricaoVencida && inscricao && inscricao.endpoint !== anterior?.inscricao?.endpoint) {
    delete estado.inscricaoVencida;
    await kv.put(kE, JSON.stringify(estado));
  }
  return out({ ok: true, alertas: alertas.length, temInscricao: !!inscricao, estado: resumoEstadoV1501(estado) }, 200, origin, env);
}

/** Leitura interna (cron do diario-radar): todas as contas com alertas e inscrição de push. */
export async function lerTodosEstudosAlertasV1501(kv, limite = 50) {
  if (!kv) return [];
  const out = [];
  let cursor, voltas = 0;
  do {
    const pagina = await kv.list({ prefix: PREFIXO_LISTA_V1501, cursor, limit: 1000 });
    for (const k of pagina.keys || []) {
      const uid = String(k.name || '').slice(PREFIXO_LISTA_V1501.length);
      if (!UUID.test(uid) || out.length >= limite) continue;
      const lista = await lerJson(kv, k.name);
      if (!lista?.alertas?.length || !lista.inscricao) continue;
      out.push({ uid, alertas: lista.alertas, inscricao: lista.inscricao, estado: (await lerJson(kv, chaveEstadoV1501(uid))) || { v: 1, alertas: {} } });
    }
    cursor = pagina.list_complete ? undefined : pagina.cursor;
  } while (cursor && ++voltas < 5 && out.length < limite);
  return out;
}

/** Gravação interna do estado (cron do diario-radar). Só aceita a forma esperada. */
export async function gravarEstadoEstudosV1501(kv, uid, estado) {
  if (!kv || !UUID.test(String(uid || '')) || !estado || typeof estado !== 'object' || typeof estado.alertas !== 'object') return false;
  const s = JSON.stringify(estado);
  if (s.length > 60000) return false;
  await kv.put(chaveEstadoV1501(uid), s);
  return true;
}
