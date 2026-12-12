/* v1457 — Card do Pulso no Telegram: ações que mais somaram e mais tiraram pontos do Ibovespa.
 * Mesmo card de Mercado › Pulso ("Mais somaram (pts)" / "Mais tiraram (pts)"), enviado sozinho pelo cron do Worker
 * às 10:30, 12:00, 15:00 e 17:30 (Brasília), só em dia de pregão.
 * Conta exata da B3: pontos da ação = quantidade teórica × (preço − fechamento anterior) ÷ redutor
 * (carteira teórica oficial de /v1/indices-b3; preços do preço único v1454: TradingView, Yahoo de reserva).
 * Nunca inventa número: sem carteira recente, sem cotação de hoje, com preço velho ou cobertura baixa, não envia.
 * Mesmo bot e mesmo grupo dos jornais (segredos TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID). Sem Supabase.
 * Liga só com a variável PULSO_TELEGRAM = "1". Uma mensagem por horário (trava no KV, inclusive em reenvio).
 * v1501: envio idempotente de verdade. Antes de mandar, a rodada reserva a chave "dia + horário" numa tabela do D1
 * (HISTORICO, já ligado a este Worker): INSERT OR IGNORE é atômico, então só uma rodada ganha, mesmo com duas
 * execuções do cron ao mesmo tempo ou o KV demorando a propagar. Sem D1, reserva no KV com marca única e releitura.
 * Erro de rede ou 5xx (pode ter entregado) não repete; só o 400/403 do Telegram (não entregou) libera a reserva.
 * Rotas (GET, exigem o cabeçalho x-pulso-chave = SHA-256 de "pulso-telegram-v1457:" + token do bot):
 *   /v1/telegram/pulso/previa     monta o card agora, sem enviar
 *   /v1/telegram/pulso/historico  últimas tentativas do cron (sem token e sem id do chat)
 */
import { indicesB3Rota } from './indices-b3-v1301.mjs';
import { cotarAtivos } from './cotacoes-ativos-v1454.mjs';
import { chamarTelegram } from './telegram-jornal-v1451.mjs';

export const VERSAO_PULSO_TG = 1457;
/** Horários de envio em minutos do dia (Brasília). */
export const HORARIOS_PULSO = Object.freeze([630, 720, 900, 1050]); // 10:30, 12:00, 15:00, 17:30
const JANELA = 10;              // tenta de novo por até 10 min se o dado ainda não estiver pronto
const MAX_IDADE_MIN = 40;       // preço mais novo com no máximo 40 min (B3 grátis tem atraso de ~15 min)
const COBERTURA_MIN = 90;       // % da carteira do Ibovespa com preço de hoje
const CARTEIRA_MAX_DIAS = 6;    // carteira teórica com no máximo 6 dias corridos
const TOP = 5;
const KV = 'diario:tg:pulso:v1457:';
const TTL = 40 * 86400;
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const hhmm = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
function hashChat(id) { let h = 2166136261; for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

/** Data, minuto e dia da semana em Brasília. */
export function brasiliaPulso(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, w: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}

/** Horário devido neste minuto (ou null). Seg a sex, dentro da janela de cada horário. */
export function horarioDevido(ms) {
  const b = brasiliaPulso(ms);
  if (b.w < 1 || b.w > 5) return null;
  const alvo = HORARIOS_PULSO.find((h) => b.min >= h && b.min < h + JANELA);
  return alvo == null ? null : { ...b, alvo, rotulo: hhmm(alvo), ultima: b.min >= alvo + JANELA - 2 };
}

/** Conta da B3 (igual a src/shared/indices-b3-v1301.js › calcIndice). cotas: {TICKER:{px, base, at}}. */
export function calcularContribuicao(carteira, cotas) {
  if (!carteira || !(carteira.redutor > 0) || !Array.isArray(carteira.itens)) return null;
  const R = carteira.redutor, itens = [];
  let soma = 0, somaAnt = 0, cobertura = 0;
  for (const [t, q, part] of carteira.itens) {
    const c = cotas?.[t];
    if (!c || !(c.px > 0) || !(c.base > 0) || !(q > 0)) continue;
    soma += q * c.px; somaAnt += q * c.base; cobertura += part || 0;
    itens.push({ t, part: part || 0, px: c.px, base: c.base, at: c.at || null, v: (c.px / c.base - 1) * 100, pts: q * (c.px - c.base) / R });
  }
  if (!itens.length) return null;
  itens.sort((a, b) => b.pts - a.pts);
  const nivel = soma / R, anterior = somaAnt / R;
  return {
    nivel, anterior, pts: nivel - anterior, var: (nivel / anterior - 1) * 100,
    cobertura: Math.min(100, cobertura), n: itens.length, total: carteira.itens.length, itens,
    pos: itens.filter((x) => x.pts > 0).slice(0, TOP),
    neg: itens.filter((x) => x.pts < 0).reverse().slice(0, TOP),
  };
}

/** Confere se o dado serve para enviar agora. Devolve { ok, motivo, ... }. */
export function conferirFrescor(calc, carteira, ms) {
  const hoje = brasiliaPulso(ms).dia;
  if (!carteira?.redutor) return { ok: false, motivo: 'sem_carteira' };
  if (carteira.data) {
    const dias = (Date.parse(hoje + 'T12:00:00Z') - Date.parse(carteira.data + 'T12:00:00Z')) / 86400e3;
    if (!(dias >= 0 && dias <= CARTEIRA_MAX_DIAS)) return { ok: false, motivo: 'carteira_antiga', carteira: carteira.data };
  } else return { ok: false, motivo: 'carteira_sem_data' };
  if (!calc) return { ok: false, motivo: 'sem_cotacoes' };
  if (calc.cobertura < COBERTURA_MIN) return { ok: false, motivo: 'cobertura_baixa', cobertura: +calc.cobertura.toFixed(1) };
  const ats = calc.itens.map((x) => Date.parse(x.at)).filter(Number.isFinite);
  if (!ats.length) return { ok: false, motivo: 'sem_horario_das_cotacoes' };
  const ultimo = Math.max(...ats);
  if (ultimo > ms + 120e3) return { ok: false, motivo: 'horario_invalido' };
  const deHoje = calc.itens.filter((x) => Number.isFinite(Date.parse(x.at)) && brasiliaPulso(Date.parse(x.at)).dia === hoje).reduce((s, x) => s + x.part, 0);
  if (deHoje < COBERTURA_MIN) return { ok: false, motivo: 'cotacoes_de_outro_dia', deHoje: +deHoje.toFixed(1), ultimo: new Date(ultimo).toISOString() };
  const idade = (ms - ultimo) / 60e3;
  if (idade > MAX_IDADE_MIN) return { ok: false, motivo: 'cotacoes_velhas', idadeMin: Math.round(idade), ultimo: new Date(ultimo).toISOString() };
  return { ok: true, ultimo: new Date(ultimo).toISOString(), idadeMin: Math.round(idade), cobertura: +calc.cobertura.toFixed(1) };
}

function linhaTabela(x) {
  return x.t.padEnd(7) + (sinal(x.v) + '%').padStart(9) + (sinal(x.pts, 1) + ' pts').padStart(13);
}

/** HTML do Telegram. horaRotulo: "10:30" (horário do envio). */
export function formatarCardPulso(calc, { dia, horaRotulo, ultimo, carteiraData, fonte }) {
  if (!calc) return '';
  const d = new Date(dia + 'T12:00:00Z');
  const diaTxt = DIAS[d.getUTCDay()] + ' ' + dia.slice(8, 10) + '/' + dia.slice(5, 7);
  const seta = calc.pts > 0 ? '▲' : calc.pts < 0 ? '▼' : '■';
  const L = [`📊 <b>Ibovespa: quem mais mexeu</b> · ${esc(diaTxt)}${horaRotulo ? ' · ' + esc(horaRotulo) : ''}`,
    `Ibovespa <b>${nBr(calc.nivel, 0)}</b> ${seta} ${sinal(calc.var)}% (${sinal(calc.pts, 0)} pts)`, ''];
  L.push('<b>▲ Mais somaram (pts)</b>');
  L.push(calc.pos.length ? '<pre>' + calc.pos.map(linhaTabela).map(esc).join('\n') + '</pre>' : '<i>Nenhuma ação somou pontos agora.</i>');
  L.push('', '<b>▼ Mais tiraram (pts)</b>');
  L.push(calc.neg.length ? '<pre>' + calc.neg.map(linhaTabela).map(esc).join('\n') + '</pre>' : '<i>Nenhuma ação tirou pontos agora.</i>');
  let ate = '';
  try { if (ultimo) ate = new Date(ultimo).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch { /* sem hora */ }
  const cart = carteiraData && /^\d{4}-\d{2}-\d{2}$/.test(carteiraData) ? carteiraData.slice(8, 10) + '/' + carteiraData.slice(5, 7) : '';
  L.push('', `<i>Preços até ${esc(ate || '—')} (${esc(fonte || 'TradingView')}, com atraso)${cart ? ', carteira teórica da B3 de ' + esc(cart) : ''}. Informativo, sem recomendação de compra ou venda.</i>`);
  return L.join('\n');
}

/** Lê a carteira do Ibovespa pela rota do próprio Worker (cache de borda + KV). */
export async function carteiraIbov(env) {
  const r = await indicesB3Rota(new Request('https://diario-trader.interno/v1/indices-b3'), env);
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  const c = j?.indices?.IBOV;
  return c?.redutor > 0 && Array.isArray(c.itens) ? c : null;
}

/** Monta o card com dados do momento. Não envia. */
export async function montarPulso(env, ms = Date.now(), deps = {}) {
  const fetcher = deps.fetchFn || fetch;
  const carteira = deps.carteira || await carteiraIbov(env).catch(() => null);
  if (!carteira) return { pronto: false, motivo: 'sem_carteira', html: '' };
  const br = carteira.itens.map((x) => x[0]);
  const cot = deps.cotacoes || await cotarAtivos({ br, us: [] }, fetcher, ms);
  const cotas = {};
  const fontes = new Set();
  for (const t of br) {
    const q = cot?.itens?.['BR:' + t];
    if (q && q.px > 0 && q.ant > 0) { cotas[t] = { px: q.px, base: q.ant, at: q.at }; fontes.add(q.fonte || 'TradingView'); }
  }
  const calc = calcularContribuicao(carteira, cotas);
  const fr = conferirFrescor(calc, carteira, ms);
  const b = brasiliaPulso(ms);
  const html = calc ? formatarCardPulso(calc, { dia: b.dia, horaRotulo: deps.horaRotulo || hhmm(b.min), ultimo: fr.ultimo || null, carteiraData: carteira.data, fonte: [...fontes].join(' e ') || 'TradingView' }) : '';
  return { pronto: !!(fr.ok && html), motivo: fr.ok ? '' : fr.motivo, checagem: fr, html, resumo: calc ? { nivel: Math.round(calc.nivel), var: +calc.var.toFixed(2), pts: Math.round(calc.pts), cobertura: +calc.cobertura.toFixed(1), acoes: calc.n + '/' + calc.total } : null };
}

/* ---------- v1501: reserva única do envio ---------- */
const TABELA_ENVIO = 'tg_envio_unico_v1501';
const esperaMs = (ms) => new Promise((ok) => setTimeout(ok, ms));
function marcaUnica() { try { return crypto.randomUUID(); } catch { return Date.now().toString(36) + Math.random().toString(36).slice(2); } }
/** Reserva a chave do envio. { ok:true } só para uma rodada; as outras recebem { ok:false, estado }. */
export async function reservarEnvio(env, chave, ms, deps = {}) {
  const db = env?.HISTORICO;
  if (db && typeof db.prepare === 'function') {
    try {
      await db.prepare(`CREATE TABLE IF NOT EXISTS ${TABELA_ENVIO} (chave TEXT PRIMARY KEY, em INTEGER NOT NULL, estado TEXT NOT NULL, msg_id INTEGER)`).run();
      const r = await db.prepare(`INSERT OR IGNORE INTO ${TABELA_ENVIO} (chave, em, estado) VALUES (?1, ?2, 'enviando')`).bind(chave, ms).run();
      if (Number(r?.meta?.changes) === 1) {
        // limpeza leve: reservas com mais de 40 dias
        await db.prepare(`DELETE FROM ${TABELA_ENVIO} WHERE em < ?1`).bind(ms - TTL * 1000).run().catch(() => {});
        return { ok: true, via: 'd1' };
      }
      const row = await db.prepare(`SELECT estado FROM ${TABELA_ENVIO} WHERE chave = ?1`).bind(chave).first().catch(() => null);
      return { ok: false, via: 'd1', estado: row?.estado || 'reservado' };
    } catch { /* D1 indisponível: cai para o KV */ }
  }
  const kv = env?.NEWS_CACHE;
  if (!kv) return { ok: false, via: 'nenhum', estado: 'sem_armazenamento' };
  const k = chave + ':reserva';
  const ja = await kv.get(k).catch(() => null);
  if (ja) return { ok: false, via: 'kv', estado: 'reservado' };
  const marca = marcaUnica();
  await kv.put(k, marca, { expirationTtl: TTL }).catch(() => {});
  // releitura depois de uma pausa: se outra rodada gravou por cima, ela fica com o envio
  await (deps.dormir || esperaMs)(1500);
  const lido = await kv.get(k).catch(() => null);
  return lido === marca ? { ok: true, via: 'kv', marca } : { ok: false, via: 'kv', estado: 'reservado' };
}
/** Depois do envio: 'enviado' fecha a reserva; liberar (Telegram recusou, nada foi entregue) apaga para tentar de novo. */
export async function fecharReserva(env, reserva, chave, { estado = 'enviado', msgId = null, liberar = false } = {}) {
  if (!reserva?.ok) return;
  if (reserva.via === 'd1') {
    const db = env.HISTORICO;
    try {
      if (liberar) await db.prepare(`DELETE FROM ${TABELA_ENVIO} WHERE chave = ?1`).bind(chave).run();
      else await db.prepare(`UPDATE ${TABELA_ENVIO} SET estado = ?2, msg_id = ?3 WHERE chave = ?1`).bind(chave, estado, msgId).run();
    } catch { /* a reserva continua valendo: melhor faltar um card do que repetir */ }
  } else if (reserva.via === 'kv' && liberar) await env.NEWS_CACHE?.delete?.(chave + ':reserva').catch(() => {});
}

async function lerHist(env) { try { const t = await env.NEWS_CACHE.get(KV + 'historico'); const v = typeof t === 'string' ? JSON.parse(t) : t; return Array.isArray(v) ? v : []; } catch { return []; } }
async function gravarHist(env, item) {
  if (!env?.NEWS_CACHE) return;
  const h = await lerHist(env);
  h.unshift(item);
  await env.NEWS_CACHE.put(KV + 'historico', JSON.stringify(h.slice(0, 60)), { expirationTtl: TTL }).catch(() => {});
}

/** Rodada do cron. Retorna o que fez (para testes). */
export async function cronPulsoTelegramV1457(ms, env, deps = {}) {
  const h = horarioDevido(ms);
  if (!h) return { status: 'fora_do_horario' };
  if (String(env?.PULSO_TELEGRAM || '') !== '1') return { status: 'desligado' };
  const token = String(env?.TELEGRAM_BOT_TOKEN || '').trim(), chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  const kv = env?.NEWS_CACHE;
  if (!token || !chatId || !kv) return { status: 'nao_configurado' };
  const pregao = (deps.ehPregao || globalThis.DiarioSessoes?.tradingDay)?.('B3', h.dia);
  if (pregao === false) return { status: 'sem_pregao' };
  // Chave por grupo + dia + horário (10:30, 12:00, 15:00 e 17:30).
  const chave = KV + 'env:' + hashChat(chatId) + ':' + h.dia + ':' + h.rotulo;
  if (await kv.get(chave).catch(() => null)) return { status: 'ja_enviado' };
  const m = await montarPulso(env, ms, { ...deps, horaRotulo: h.rotulo });
  const registro = { em: new Date(ms).toISOString(), dia: h.dia, horario: h.rotulo };
  if (!m.pronto) {
    // Dado ainda não serve: tenta de novo na próxima rodada; registra só na última tentativa da janela.
    if (h.ultima) await gravarHist(env, { ...registro, ok: false, motivo: m.motivo || 'sem_dados', checagem: m.checagem || null });
    return { status: 'sem_dados', motivo: m.motivo };
  }
  // v1501: reserva atômica logo antes de mandar; quem não ganhou a reserva não manda.
  const reserva = await reservarEnvio(env, chave, ms, deps);
  if (!reserva.ok) return { status: reserva.estado === 'enviado' ? 'ja_enviado' : 'em_andamento', via: reserva.via };
  const r = await chamarTelegram(token, 'sendMessage', { chat_id: chatId, text: m.html, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: false }, { fetchFn: deps.fetchFn || fetch, dormir: deps.dormir, soRepeteSeguro: true });
  if (!r.ok) {
    // incerto (rede/5xx): pode ter chegado, então a reserva fica e não há segunda tentativa neste horário
    await fecharReserva(env, reserva, chave, r.incerto ? { estado: 'incerto' } : { liberar: true });
    await gravarHist(env, { ...registro, ok: false, motivo: r.erro + (r.descricao ? ': ' + r.descricao : '') + (r.incerto ? ' (sem repetir: pode ter sido entregue)' : '') });
    return { status: r.incerto ? 'incerto' : 'erro', erro: r.erro };
  }
  await fecharReserva(env, reserva, chave, { estado: 'enviado', msgId: r.result?.message_id || null });
  await kv.put(chave, JSON.stringify({ em: registro.em, id: r.result?.message_id || null }), { expirationTtl: TTL }).catch(() => {});
  await gravarHist(env, { ...registro, ok: true, resumo: m.resumo, checagem: m.checagem });
  return { status: 'enviado', html: m.html };
}

async function sha256Hex(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** Chave das rotas: derivada do token do bot (o token nunca viaja). */
export async function chavePulso(token) { return sha256Hex('pulso-telegram-v' + VERSAO_PULSO_TG + ':' + token); }
function iguais(a, b) { a = String(a || ''); b = String(b || ''); if (a.length !== b.length || !a) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export async function telegramPulsoRotaV1457(req, env, E, deps = {}) {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  if (req.method !== 'GET') return E({ ok: false, erro: 'metodo_invalido' }, req, env, 405, 'no-store');
  const token = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) return E({ ok: false, motivo: 'telegram_nao_configurado' }, req, env, 503, 'no-store');
  if (!iguais(req.headers.get('x-pulso-chave'), await chavePulso(token))) return E({ ok: false, erro: 'nao_autorizado' }, req, env, 401, 'no-store');
  if (path === '/v1/telegram/pulso/historico') {
    return E({ ok: true, ligado: String(env?.PULSO_TELEGRAM || '') === '1', horarios: HORARIOS_PULSO.map(hhmm), envios: env?.NEWS_CACHE ? (await lerHist(env)).slice(0, 40) : [] }, req, env, 200, 'no-store');
  }
  if (path === '/v1/telegram/pulso/previa') {
    const m = await montarPulso(env, Date.now(), deps).catch((e) => ({ pronto: false, motivo: 'erro: ' + String(e?.message || e).slice(0, 80), html: '' }));
    return E({ ok: true, versao: VERSAO_PULSO_TG, ligado: String(env?.PULSO_TELEGRAM || '') === '1', horarios: HORARIOS_PULSO.map(hhmm), ...m }, req, env, 200, 'no-store');
  }
  return E({ ok: false, erro: 'rota_invalida' }, req, env, 404, 'no-store');
}
