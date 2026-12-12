/* v1501 — Meus Estudos: alertas por nível com o app fechado (cron do diario-radar).
 * - Lista: a que o app guarda no KV privado do diario-sync (ligação interna SYNC_INTERNO → InternoV1245).
 *   Só chave do alerta, ativo, nível, tipo e a inscrição de push do aparelho. Nada é lido nem gravado no Supabase.
 * - Cotação: Profit da própria conta (SCREENERS_INTERNO.cotacoesProfit) e, sem Profit válido, a rota pública
 *   /v1/cotacoes-ativos do diario-trader (TradingView; reserva Yahoo; Finnhub nas ações dos EUA). A brapi do
 *   servidor (/v1/precos) não traz o horário do negócio, e cotação sem horário não dispara: por isso fica de fora.
 * - Mesma regra do app (meus-estudos.js): sem horário ou com cotação de mais de 20 min não dispara; depois de
 *   avisar, só volta a valer quando o preço se afasta 0,5% do nível; só confere com o pregão do ativo aberto.
 * - Push: webpush-v1062 (Web Crypto) com as chaves VAPID que já são segredos do Worker (segredos-v1041).
 * - Frequência: a cada 5 min, de segunda a sexta, 12:00–21:55 UTC (09:00–18:55 em Brasília), cobrindo B3
 *   (ações 10:00–18:00, mini-índice e mini-dólar desde 09:00) e EUA (09:30–16:00 em Nova York). Ver devidoV1501.
 * - Dedupe com o app aberto: o app manda cada disparo para o diario-sync (a ocorrência fica consumida no estado)
 *   e o push leva a mesma marca (tag "me-<alerta>") e a ocorrência, que o app aplica sem avisar de novo.
 */
import '../../src/shared/sessoes-mercado.js';
import webpush from './webpush-v1062.mjs';
import { segredoV1041 } from './segredos-v1041.mjs';

export const VERSAO_ESTUDOS_V1501 = 1501;
/** Expressão do agendamento (UTC). Usada como cron próprio, quando houver vaga, ou filtrando o cron de 1 min. */
export const CRON_ESTUDOS_V1501 = '*/5 12-21 * * MON-FRI';
export const ROTA_ESTUDOS_V1501 = '/v1/estudos-alertas/rodar';
const TOQUE = 0.0005;          // 0,05% do nível conta como "atingiu" (igual ao app)
const REARME = 0.005;          // rearma depois de 0,5% de distância (igual ao app)
const MAX_IDADE_MS = 20 * 60e3; // cotação com mais de 20 min não dispara (igual ao app sem a Central de Qualidade)
const FUTURO_MS = 5 * 60e3;
const MODOS = { atingir: 'atingiu', acima: 'cruzou para cima', abaixo: 'cruzou para baixo' };
const BR_RE = /^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/;
const US_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
const FUT_RE = /^(WIN|WDO|IND|DOL)([FGHJKMNQUVXZ]\d{2}|\$N?|\$)?$/;

/** Mesma decisão do app: estado = { lado, armado } do último ciclo; não repete enquanto o preço fica na região. */
export function avaliarAlertaV1501(estado, px, nivel, modo) {
  const lado = px >= nivel ? 'acima' : 'abaixo';
  const dist = Math.abs(px / nivel - 1);
  const prev = estado?.lado || null;
  let armado = estado?.armado !== false;
  let dispara = false;
  if (!prev) { if (modo === 'atingir' && dist < REARME) armado = false; return { lado, armado, dispara }; }
  if (!armado && dist >= REARME) armado = true;
  if (armado) {
    if (modo === 'atingir') dispara = prev !== lado || dist <= TOQUE;
    else if (modo === 'acima') dispara = prev === 'abaixo' && lado === 'acima';
    else if (modo === 'abaixo') dispara = prev === 'acima' && lado === 'abaixo';
  }
  if (dispara) armado = false;
  return { lado, armado, dispara };
}

/** Cotação com preço, horário do negócio e idade de até 20 min. */
export function cotacaoValidaV1501(q, agora = Date.now()) {
  if (!q || !(Number(q.px) > 0)) return false;
  const t = Date.parse(q.at || '');
  return Number.isFinite(t) && agora - t <= MAX_IDADE_MS && t <= agora + FUTURO_MS;
}

/** Em que pregão o ativo negocia (para o calendário) e por qual rota pública ele pode ser cotado. */
export function classeAtivoV1501(tk) {
  const t = String(tk || '').toUpperCase();
  if (FUT_RE.test(t)) return { mercado: /^(WDO|DOL)/.test(t) ? 'WDO' : 'WIN', publico: null };
  if (BR_RE.test(t)) return { mercado: 'B3', publico: 'br' };
  if (US_RE.test(t)) return { mercado: 'NYSE', publico: 'us' };
  return { mercado: null, publico: null };
}

/** Pregão regular aberto para o ativo agora (feriados e horários de src/shared/sessoes-mercado.js). */
export function pregaoAbertoV1501(tk, agora = Date.now(), S = globalThis.DiarioSessoes) {
  const { mercado } = classeAtivoV1501(tk);
  if (!mercado || !S?.session) return false;
  try { return S.session(mercado, agora)?.tradable === true; } catch { return false; }
}

/** O cron desta rodada é dos alertas? Cron próprio, ou o de 1 min filtrado pela mesma expressão. */
export function devidoV1501(cron, ms, env = {}) {
  if (env.ESTUDOS_ALERTAS_V1501 === '0') return false;
  if (cron === CRON_ESTUDOS_V1501) return true;
  if (cron !== '* * * * *' || env.ESTUDOS_CRON_PROPRIO_V1501 === '1') return false;
  const d = new Date(ms);
  const dia = d.getUTCDay(), h = d.getUTCHours(), m = d.getUTCMinutes();
  return dia >= 1 && dia <= 5 && h >= 12 && h <= 21 && m % 5 === 0;
}

const norm = (tk) => String(tk || '').toUpperCase().trim().replace(/\.SA$/, '');

/** Cotações da rodada. Profit por conta; rota pública para o resto. Nunca inventa preço. */
export async function cotacoesV1501(env, docs, agora = Date.now()) {
  const profit = new Map(), publico = new Map();
  const uids = docs.map((d) => d.uid);
  if (uids.length && env.SCREENERS_INTERNO && typeof env.SCREENERS_INTERNO.cotacoesProfit === 'function') {
    try {
      const linhas = [];
      for (let i = 0; i < uids.length; i += 20) linhas.push(...(await env.SCREENERS_INTERNO.cotacoesProfit(uids.slice(i, i + 20)) || []));
      for (const r of linhas) {
        if (!(Number(r?.ult) > 0)) continue;
        const m = profit.get(r.user_id) || new Map();
        m.set(norm(r.ticker), { px: Number(r.ult), at: r.updated_at || null, fonte: 'Profit' });
        profit.set(r.user_id, m);
      }
    } catch { /* sem Profit nesta rodada: segue para a rota pública */ }
  }
  const br = new Set(), us = new Set();
  for (const d of docs) for (const a of d.alertas) {
    if (!pregaoAbertoV1501(a.tk, agora)) continue;
    const q = profit.get(d.uid)?.get(norm(a.tk));
    if (cotacaoValidaV1501(q, agora)) continue;
    const c = classeAtivoV1501(a.tk);
    if (c.publico === 'br') br.add(norm(a.tk)); else if (c.publico === 'us') us.add(norm(a.tk));
  }
  if ((br.size || us.size) && env.NOTICIAS && typeof env.NOTICIAS.fetch === 'function') {
    try {
      const u = 'https://diario-trader.interno/v1/cotacoes-ativos?br=' + [...br].slice(0, 60).join(',') + '&us=' + [...us].slice(0, 25).join(',');
      const r = await env.NOTICIAS.fetch(u, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      const j = r.ok ? await r.json() : null;
      for (const [k, q] of Object.entries(j?.itens || {})) {
        const tk = k.split(':')[1];
        if (tk && Number(q?.px) > 0) publico.set(tk, { px: Number(q.px), at: q.at || null, fonte: String(q.fonte || 'TradingView').slice(0, 20) });
      }
    } catch { /* sem rota pública nesta rodada: nada dispara */ }
  }
  return { profit, publico };
}

/** Profit primeiro; depois TradingView/Yahoo (rota pública). Só devolve cotação válida. */
export function escolherCotacaoV1501(uid, tk, cot, agora = Date.now()) {
  const t = norm(tk);
  const p = cot.profit.get(uid)?.get(t);
  if (cotacaoValidaV1501(p, agora)) return p;
  const q = cot.publico.get(t);
  return cotacaoValidaV1501(q, agora) ? q : null;
}

const fmt = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2, maximumFractionDigits: Math.abs(n) >= 1000 ? 2 : Math.abs(n) < 10 ? 4 : 2 });

/** Avalia os alertas de uma conta. Não muda o estado de ativo sem pregão ou sem cotação válida. */
export function avaliarContaV1501(doc, cot, agora = Date.now()) {
  const antes = JSON.stringify(doc.estado || {});
  const estado = JSON.parse(antes || '{}');
  estado.v = 1; estado.alertas ||= {};
  const chaves = new Set(doc.alertas.map((a) => a.chave));
  for (const k of Object.keys(estado.alertas)) if (!chaves.has(k)) delete estado.alertas[k];
  const disparos = [];
  for (const a of doc.alertas) {
    let e = estado.alertas[a.chave];
    // Nível ou tipo mudou no app: começa do zero, sem disparo herdado.
    if (e && (e.nivel !== a.nivel || e.modo !== a.modo)) { e = null; delete estado.alertas[a.chave]; }
    if (!pregaoAbertoV1501(a.tk, agora)) continue;
    const q = escolherCotacaoV1501(doc.uid, a.tk, cot, agora);
    if (!q) continue;
    const r = avaliarAlertaV1501(e, q.px, a.nivel, a.modo);
    const novo = { ...(e || {}), lado: r.lado, armado: r.armado, nivel: a.nivel, modo: a.modo };
    if (r.dispara) {
      const ocorrencia = a.chave + '@' + agora;
      novo.ultimo = { em: agora, px: q.px, fonte: q.fonte, at: q.at, origem: 'nuvem', ocorrencia };
      disparos.push({ alerta: a, q, ocorrencia, anterior: e || null });
    }
    estado.alertas[a.chave] = novo;
  }
  return { estado, disparos, mudou: JSON.stringify(estado) !== antes };
}

/** Texto do push (o service worker mostra title/body/tag e repassa data.me ao app). */
export function mensagemV1501(a, q, ocorrencia, agora = Date.now()) {
  return {
    title: 'Meus Estudos · ' + a.tk,
    body: (a.rotulo || 'Nível') + ' (' + fmt(a.nivel) + ') ' + (MODOS[a.modo] || 'atingiu') + '. Preço ' + fmt(q.px) + ' (' + q.fonte + '). Conferido com o app fechado.',
    tag: 'me-' + a.chave,
    data: { go: 'mercado', me: { chave: a.chave, estudo: a.estudo || '', tk: a.tk, nivel: a.nivel, modo: a.modo, rotulo: a.rotulo || '', px: q.px, fonte: q.fonte, cotacaoEm: q.at || '', em: agora, ocorrencia } },
  };
}

let vapidPronto = '';
async function prepararVapid(env) {
  const [pub, pri, sub] = await Promise.all(['diario_vapid_public', 'diario_vapid_private', 'diario_vapid_subject'].map((n) => segredoV1041(env, n)));
  const marca = pub + '|' + sub;
  if (vapidPronto !== marca) { webpush.setVapidDetails(sub, pub, pri); vapidPronto = marca; }
}

/** Uma rodada: lê as listas, cota, avalia, avisa e grava o estado que mudou. */
export async function rodadaEstudosV1501(env, agora = Date.now(), deps = {}) {
  const sync = deps.sync || env.SYNC_INTERNO;
  const enviar = deps.enviar || ((sub, payload, op) => webpush.sendNotification(sub, payload, op));
  const resumo = { versao: VERSAO_ESTUDOS_V1501, contas: 0, alertas: 0, disparos: 0, enviados: 0, falhas: 0, vencidas: 0, gravados: 0 };
  if (!sync || typeof sync.estudosAlertas !== 'function') return { ...resumo, erro: 'sem_ligacao_sync' };
  const docs = (await sync.estudosAlertas(50) || []).filter((d) => d && d.uid && Array.isArray(d.alertas) && d.alertas.length && d.inscricao && !d.estado?.inscricaoVencida);
  resumo.contas = docs.length;
  resumo.alertas = docs.reduce((s, d) => s + d.alertas.length, 0);
  if (!docs.length) return resumo;
  // Nenhum ativo da lista em pregão: nem cota (economiza chamadas).
  if (!docs.some((d) => d.alertas.some((a) => pregaoAbertoV1501(a.tk, agora)))) return { ...resumo, foraDoPregao: true };
  const cot = deps.cotacoes ? await deps.cotacoes(docs, agora) : await cotacoesV1501(env, docs, agora);
  let vapidOk = !!deps.enviar;
  for (const doc of docs) {
    const r = avaliarContaV1501(doc, cot, agora);
    resumo.disparos += r.disparos.length;
    for (const d of r.disparos) {
      try {
        if (!vapidOk) { await prepararVapid(env); vapidOk = true; }
        await enviar(doc.inscricao, JSON.stringify(mensagemV1501(d.alerta, d.q, d.ocorrencia, agora)), { TTL: 900, urgency: 'high' });
        resumo.enviados++;
      } catch (e) {
        const st = Number(e?.statusCode) || 0;
        if (st === 404 || st === 410) { r.estado.inscricaoVencida = agora; resumo.vencidas++; }
        else {
          // Falha passageira: volta o estado deste alerta, para a próxima rodada tentar de novo.
          resumo.falhas++;
          if (d.anterior) r.estado.alertas[d.alerta.chave] = d.anterior; else delete r.estado.alertas[d.alerta.chave];
        }
      }
    }
    if (JSON.stringify(r.estado) !== JSON.stringify(doc.estado || {}) && typeof sync.estudosAlertasEstado === 'function') {
      try { if (await sync.estudosAlertasEstado(doc.uid, r.estado)) resumo.gravados++; } catch { /* tenta de novo na próxima rodada */ }
    }
  }
  return resumo;
}

const iguais = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
};

/** POST /v1/estudos-alertas/rodar — só pela chamada interna do cron (x-cron-secret), invocação própria. */
export async function rotaRodadaEstudosV1501(request, env) {
  const h = { 'Cache-Control': 'no-store' };
  if (request.method !== 'POST') return Response.json({ error: 'metodo_invalido' }, { status: 405, headers: h });
  if (!(typeof env.CRON_SECRET === 'string' && env.CRON_SECRET.length >= 16 && iguais(request.headers.get('x-cron-secret') || '', env.CRON_SECRET)))
    return Response.json({ error: 'nao_autorizado' }, { status: 401, headers: h });
  let ms = Date.now();
  try { const b = await request.json(); if (Number.isSafeInteger(b?.ms) && Math.abs(b.ms - Date.now()) < 10 * 60e3) ms = b.ms; } catch { /* usa agora */ }
  try { return Response.json(await rodadaEstudosV1501(env, ms), { headers: h }); }
  catch (e) { return Response.json({ error: String(e?.message || e).slice(0, 160) }, { status: 500, headers: h }); }
}
