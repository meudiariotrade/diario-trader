/**
 * v1298 — Jornais no Telegram: Bom Dia Mercado (edição da manhã), Jornal do Pregão (versão de mesa da manhã),
 * Fechamento do Pregão (edição da noite) e Revista do Fim de Semana (edição "fds": o que rolou no fim de semana
 * e o que espera a semana).
 *
 * Como roda: no cron do Worker diario-trader (a cada 2 min), em horários fixos de Brasília (minuto múltiplo de 10
 * dentro da janela de cada edição) e só enquanto a edição não foi enviada (trava no KV).
 * v1314: sem Supabase. O texto é montado pelo código (telegram-worker-v1314.mjs) com os dados que o próprio Worker
 * já tem em cache. Token e chat_id ficam só como secrets do Worker.
 */
import { coletarDadosTelegram, escolherCapaTelegram, montarTelegramV1314 } from './telegram-worker-v1314.mjs';
import { coletarContextoEditorial } from './editorial-contexto-v1493.mjs';
import { semanaGlobal } from './dado-saiu-v1316.mjs';
import { reservarEnvio, fecharReserva } from './telegram-pulso-v1457.mjs';

const KV_PREFIX = 'diario:tg:jornal:v1298:';
const KV_TTL = 30 * 86400;
const LIMITE_MSG = 3900; // Telegram aceita 4096 caracteres por mensagem
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const txt = (v, n = 400) => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; if (!s || s === '–') return ''; return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const lista = (v) => (Array.isArray(v) ? v : []);
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });

/** Data e minuto do dia em Brasília (sem horário de verão desde 2019, mas usa o fuso oficial). */
export function brasilia(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const w = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { dia: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, w };
}

/* Janelas de envio (minuto do dia, Brasília). A geração roda antes: manhã 07h30, mesa 07h50, noite 18h30,
 * fim de semana sábado 09h30 e domingo 18h30 (agenda do Worker diario-radar). */
export const JANELAS_TG_JORNAL = Object.freeze([
  { tipo: 'bomdia', ed: 'manha', fonte: 'jornal', dias: [1, 2, 3, 4, 5], ini: 460, fim: 570 },
  // v1314: o Jornal do Pregão (plano da mesa) dependia da edição gravada no Supabase e saiu do Telegram.
  { tipo: 'fechamento', ed: 'tarde', fonte: 'jornal', dias: [1, 2, 3, 4, 5], ini: 1120, fim: 1230 },
  { tipo: 'fds', ed: 'fds', fonte: 'jornal', dias: [6], ini: 590, fim: 690 },
  { tipo: 'fds', ed: 'fds', fonte: 'jornal', dias: [0], ini: 1130, fim: 1230 },
]);

/** Envios devidos neste minuto (só em minutos múltiplos de 10, para limitar as leituras). */
export function enviosDevidos(ms) {
  const b = brasilia(ms);
  if (b.min % 10 !== 0) return [];
  return JANELAS_TG_JORNAL.filter((j) => j.dias.includes(b.w) && b.min >= j.ini && b.min <= j.fim)
    .map((j) => ({ ...j, dia: b.dia, chave: (j.fonte === 'mesa' ? 'mesa:' : '') + `jornal:${b.dia}:${j.ed}`, id: `${j.tipo}:${b.dia}` }));
}

function diaBr(dia) {
  const d = new Date(dia + 'T12:00:00Z');
  return DIAS[d.getUTCDay()] + ' ' + dia.slice(8, 10) + '/' + dia.slice(5, 7);
}
function linhaCotacao(x) {
  const px = Number(x?.px);
  if (!(px > 0)) return '';
  const k = String(x?.k || ''), casas = k === 'dolar' ? 4 : k.startsWith('di') ? 3 : k === 'wdo' ? 1 : k === 'win' || k === 'ibov' ? 0 : 2;
  const d1 = Number(x?.d1);
  const varTxt = Number.isFinite(d1) && x?.d1 != null ? ` (${d1 > 0 ? '+' : d1 < 0 ? '−' : ''}${nBr(Math.abs(d1), 2)}%)` : '';
  return `${esc(txt(x?.n, 30) || k.toUpperCase())}: <code>${nBr(px, casas)}</code>${varTxt}`;
}
function blocoCotacoes(d, max = 8) {
  const L = lista(d?.cotacoes).map(linhaCotacao).filter(Boolean).slice(0, max);
  return L.length ? ['<b>📈 Mercados</b>', ...L.map((l) => '• ' + l)] : [];
}
function blocoMaterias(d, titulo, max) {
  const L = lista(d?.materias).filter((m) => txt(m?.titulo)).slice(0, max)
    .map((m) => `• <b>${esc(txt(m.titulo, 120))}</b>${txt(m.linha_fina) ? ' — ' + esc(txt(m.linha_fina, 220)) : ''}`);
  return L.length ? [`<b>${titulo}</b>`, ...L] : [];
}
function blocoNotas(d, titulo, max = 6) {
  const L = lista(d?.em_poucas_linhas).map((x) => txt(x, 260)).filter(Boolean).slice(0, max);
  return L.length ? [`<b>${titulo}</b>`, ...L.map((x) => '• ' + esc(x))] : [];
}
function blocoRiscos(d) {
  const L = lista(d?.cinco_coisas).filter((x) => txt(x?.titulo)).slice(0, 5)
    .map((x) => `• <b>${esc(txt(x.titulo, 120))}</b>${txt(x.texto) ? ' — ' + esc(txt(x.texto, 220)) : ''}`);
  return L.length ? ['<b>⚠️ No radar</b>', ...L] : [];
}
function itemAgenda(a) {
  const ev = txt(a?.evento, 140);
  if (!ev) return '';
  const quando = txt(a?.horario, 5) || txt(a?.quando, 40);
  const pais = txt(a?.pais, 20);
  return `• ${quando ? '<code>' + esc(quando) + '</code> ' : ''}${pais ? esc(pais) + ' · ' : ''}${esc(ev)}${txt(a?.por_que) ? ' — <i>' + esc(txt(a.por_que, 160)) + '</i>' : ''}`;
}
function blocoAgendaDia(d, titulo, max = 8) {
  const L = lista(d?.agenda).map(itemAgenda).filter(Boolean).slice(0, max);
  return L.length ? [`<b>${titulo}</b>`, ...L] : [];
}
/** Agenda da semana agrupada por dia (edição de fim de semana). */
export function agendaPorDia(agenda, max = 18) {
  const grupos = new Map();
  for (const a of lista(agenda).slice(0, 40)) {
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(a?.data || '')) ? a.data : '';
    const it = itemAgenda(a);
    if (!it) continue;
    const k = dia || 'sem data';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(it);
  }
  const out = [];
  let n = 0;
  for (const k of [...grupos.keys()].sort()) {
    if (n >= max) break;
    out.push(`<u>${k === 'sem data' ? 'Data a confirmar' : esc(diaBr(k))}</u>`);
    for (const it of grupos.get(k)) { if (n >= max) break; out.push(it); n++; }
  }
  return out;
}
function rodape(d) {
  const ger = d?.gerado || d?.gerado_em;
  let hora = '';
  try { if (ger) hora = new Date(ger).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch { /* sem hora */ }
  return `<i>🤖 Texto gerado por IA a partir de fontes públicas${hora ? ' · edição das ' + esc(hora) + ' (Brasília)' : ''}. Conteúdo informativo, sem recomendação de compra ou venda.</i>`;
}

/** Monta o HTML de uma edição. Retorna '' quando a edição não tem conteúdo mínimo. */
export function formatarJornalTelegram(tipo, d, dia) {
  if (!d || typeof d !== 'object') return '';
  if (tipo === 'pregao') return formatarPregao(d, dia);
  const man = d.manchete || {};
  if (!txt(man.titulo)) return '';
  const L = [];
  if (tipo === 'bomdia') {
    L.push(`☀️ <b>Bom Dia Mercado</b> · ${esc(diaBr(dia))}`, '');
    L.push(`<b>${esc(txt(man.titulo, 140))}</b>`);
    if (txt(man.linha_fina)) L.push(esc(txt(man.linha_fina, 300)));
    if (txt(man.por_que_importa)) L.push(`<i>Por que importa:</i> ${esc(txt(man.por_que_importa, 260))}`);
    for (const b of [blocoCotacoes(d), blocoMaterias(d, '🔎 Destaques', 6), blocoNotas(d, '⚡ Em poucas linhas'), blocoRiscos(d), blocoAgendaDia(d, '🗓️ Agenda')]) if (b.length) L.push('', ...b);
    const r = d.radar_mesa;
    if (r && (txt(r.win) || txt(r.wdo) || txt(r.di))) {
      L.push('', '<b>🧭 Radar da mesa</b>');
      for (const [k, n] of [['win', 'WIN'], ['wdo', 'WDO'], ['di', 'DI']]) if (txt(r[k])) L.push(`• <b>${n}</b>: ${esc(txt(r[k], 180))}`);
    }
  } else if (tipo === 'fechamento') {
    L.push(`🔔 <b>Fechamento do Pregão</b> · ${esc(diaBr(dia))}`, '');
    L.push(`<b>${esc(txt(man.titulo, 140))}</b>`);
    if (txt(man.linha_fina)) L.push(esc(txt(man.linha_fina, 300)));
    if (txt(d.fechamento_texto)) L.push('', esc(txt(d.fechamento_texto, 700)));
    for (const b of [blocoCotacoes(d), blocoMaterias(d, '🔎 O que mexeu com os preços', 6), blocoNotas(d, '⚡ Em poucas linhas'), blocoAgendaDia(d, '🗓️ Para amanhã', 6)]) if (b.length) L.push('', ...b);
  } else if (tipo === 'fds') {
    L.push(`🗞️ <b>Revista do Fim de Semana</b> · ${esc(diaBr(dia))}`, '<i>O que rolou no fim de semana e o que espera a semana</i>', '');
    L.push(`<b>${esc(txt(man.titulo, 140))}</b>`);
    if (txt(man.linha_fina)) L.push(esc(txt(man.linha_fina, 300)));
    for (const b of [blocoMaterias(d, '📰 No fim de semana e na semana que vem', 7), blocoNotas(d, '⚡ Em poucas linhas')]) if (b.length) L.push('', ...b);
    const ag = agendaPorDia(d.agenda);
    if (ag.length) L.push('', '<b>🗓️ Agenda da semana</b>', ...ag);
    if (d.analise && txt(d.analise.texto)) L.push('', `<b>🔭 ${esc(txt(d.analise.titulo, 100) || 'O que esperar da semana')}</b>`, esc(txt(d.analise.texto, 900)));
    const cot = blocoCotacoes(d, 6);
    if (cot.length) L.push('', '<b>📈 Último fechamento</b>', ...cot.slice(1));
  } else return '';
  L.push('', rodape(d));
  return L.join('\n');
}

function formatarPregao(d, dia) {
  const capa = d.capa || {};
  if (!txt(capa.manchete)) return '';
  const L = [`📋 <b>Jornal do Pregão</b> · ${esc(diaBr(dia))}`, '', `<b>${esc(txt(capa.manchete, 120))}</b>`];
  if (txt(capa.subtitulo)) L.push(esc(txt(capa.subtitulo, 240)));
  const cinco = lista(capa.cinco).map((x) => txt(x, 180)).filter(Boolean);
  if (cinco.length) L.push('', '<b>5 coisas para saber</b>', ...cinco.map((x) => '• ' + esc(x)));
  for (const [k, nome, casas] of [['win', 'WIN', 0], ['wdo', 'WDO', 1]]) {
    const p = d.plano?.[k] || {}, nv = d.niveis?.[k];
    const linhas = [];
    if (txt(p.vies)) linhas.push(`Viés: <b>${esc(txt(p.vies, 20))}</b>${txt(p.leitura) ? ' — ' + esc(txt(p.leitura, 200)) : ''}`);
    if (nv && [nv.R2, nv.R1, nv.P, nv.S1, nv.S2].every((v) => Number.isFinite(Number(v)))) linhas.push(`Níveis (pivô clássico): <code>R2 ${nBr(nv.R2, casas)} · R1 ${nBr(nv.R1, casas)} · P ${nBr(nv.P, casas)} · S1 ${nBr(nv.S1, casas)} · S2 ${nBr(nv.S2, casas)}</code>`);
    if (txt(p.gatilho_alta)) linhas.push(`▲ ${esc(txt(p.gatilho_alta, 200))}`);
    if (txt(p.gatilho_baixa)) linhas.push(`▼ ${esc(txt(p.gatilho_baixa, 200))}`);
    if (linhas.length) L.push('', `<b>🎯 Plano ${nome}</b>`, ...linhas);
  }
  const ev = lista(d.agenda?.eventos).filter((x) => txt(x?.evento)).slice(0, 8)
    .map((x) => `• ${txt(x.hora, 12) ? '<code>' + esc(txt(x.hora, 12)) + '</code> ' : ''}${txt(x.pais, 10) ? esc(txt(x.pais, 10)) + ' · ' : ''}${esc(txt(x.evento, 120))}${x.relevancia === 'Alta' ? ' <b>(alta)</b>' : ''}`);
  if (ev.length) L.push('', '<b>🗓️ Agenda do dia</b>', ...ev);
  L.push('', rodape(d));
  if (txt(d.aviso)) L.push(`<i>${esc(txt(d.aviso, 300))}</i>`);
  return L.join('\n');
}

/** Divide em mensagens de até LIMITE_MSG caracteres, sempre em quebra de linha (as tags HTML ficam numa linha só). */
export function dividirMensagem(html, limite = LIMITE_MSG) {
  const out = [];
  let atual = '';
  for (const linha of String(html || '').split('\n')) {
    const l = linha.length > limite ? linha.slice(0, limite - 1) + '…' : linha;
    if (atual && atual.length + 1 + l.length > limite) { out.push(atual); atual = l; }
    else atual = atual ? atual + '\n' + l : l;
  }
  if (atual.trim()) out.push(atual);
  return out;
}


async function enviar(token, chatId, html, f = fetch) {
  const r = await f(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true }),
    signal: AbortSignal.timeout(12000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || `Telegram HTTP ${r.status}`);
  return j.result?.message_id || null;
}

async function enviarFotoUrl(token, chatId, url, caption, f = fetch) {
  const r = await f(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, photo: url, caption: String(caption || '').slice(0, 1000), parse_mode: 'HTML' }),
    signal: AbortSignal.timeout(12000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || `Telegram Photo HTTP ${r.status}`);
  return j.result?.message_id || null;
}

/** Rodada do cron: envia capa cinematográfica + edição devida e ainda não enviada. Retorna o que fez (para testes).
 * v1314: sem Supabase. buscarLocal(rota) chama as rotas do próprio Worker; o texto é montado pelo código. */
export async function cronTelegramJornal(ms, env, f = fetch, buscarLocal = null) {
  const token = String(env?.TELEGRAM_BOT_TOKEN || '').trim(), chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId || !env?.NEWS_CACHE || typeof buscarLocal !== 'function') return [];
  const feitos = [];
  let dados = null;
  for (const e of enviosDevidos(ms)) {
    const kv = KV_PREFIX + e.id;
    if (await env.NEWS_CACHE.get(kv).catch(() => null)) continue;
    dados = dados || await coletarDadosTelegram(buscarLocal).catch(() => null);
    if (dados && e.tipo === 'fds' && !dados.global) dados.global = await semanaGlobal(env, ms, f).catch(() => []); // v1317: Dalio
    // v1493: contexto editorial (pontos do Ibovespa, Medo e Ganância, sazonalidade) de cada edição, sem mensagem nova.
    if (dados) dados.contexto = await coletarContextoEditorial(env, ms, e.tipo, e.dia, { fetchFn: f, buscarLocal }).catch(() => null);
    const html = dados ? montarTelegramV1314(e.tipo, dados, e.dia, ms) : '';
    if (!html) { feitos.push({ id: e.id, status: 'sem_conteudo' }); continue; }
    // v1791: trava também no D1. Com o limite de gravações do KV estourado, a trava do KV não gravava e a edição saía de novo a cada 10 min.
    const chaveRes = 'tg-jornal:' + e.id, res = await reservarEnvio(env, chaveRes, ms).catch(() => ({ ok: false }));
    if (!res?.ok) { feitos.push({ id: e.id, status: 'ja_reservado' }); continue; }
    const ids = [];
    let capaId = null;
    try {
      const capa = escolherCapaTelegram(e.tipo, dados, e.dia, ms);
      if (capa?.url) capaId = await enviarFotoUrl(token, chatId, capa.url, capa.caption, f).catch(() => null);
    } catch { /* capa opcional: nunca bloqueia o envio da edição */ }
    try { for (const parte of dividirMensagem(html)) ids.push(await enviar(token, chatId, parte, f)); }
    catch (err) {
      // Parte já enviada não se repete: marca como enviada; nada enviado → tenta de novo na próxima janela.
      if (ids.length) await env.NEWS_CACHE.put(kv, JSON.stringify({ em: new Date(ms).toISOString(), ids, capaId, parcial: true }), { expirationTtl: KV_TTL }).catch(() => {});
      await fecharReserva(env, res, chaveRes, ids.length || capaId ? { estado: 'parcial' } : { liberar: true });
      feitos.push({ id: e.id, status: 'erro', erro: String(err?.message || err).slice(0, 120) });
      continue;
    }
    await fecharReserva(env, res, chaveRes, { estado: 'enviado' });
    await env.NEWS_CACHE.put(kv, JSON.stringify({ em: new Date(ms).toISOString(), ids, capaId }), { expirationTtl: KV_TTL }).catch(() => {});
    feitos.push({ id: e.id, status: 'enviado', partes: ids.length, capa: !!capaId });
  }
  return feitos;
}
