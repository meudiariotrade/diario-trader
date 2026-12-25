/* v1727 — "EUA hoje" e "Semana nos EUA" no Telegram, com os mesmos dados da Rotina e de Mercado › Pulso e Fluxo.
 * Seg a sex às 08:35 (Brasília): o que mudou. Sábado às 10:00: resumo da semana e compras para estudar.
 * O texto de sábado já vem pronto de scripts/eua-hoje.cjs: o Worker lê um arquivo pequeno e não faz conta (limite de CPU). Reserva única do envio como na v1501. Sem Supabase.
 * Dado velho não é enviado. Liga e desliga pela variável EUA_TELEGRAM ("1" = ligado). */
import { brasiliaPulso, reservarEnvio, fecharReserva } from './telegram-pulso-v1457.mjs';
import { chamarTelegram } from './telegram-jornal-v1451.mjs';

const RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/', KV = 'diario:tg:eua:v1727:', JANELA = 20;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const N = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−'), P = (v, c = 1) => (v > 0 ? '+' : '') + N(v, c) + '%';
const usd = (v) => { const a = Math.abs(v); return 'US$ ' + (a >= 1e9 ? N(a / 1e9, 1) + ' bi' : a >= 1e6 ? N(a / 1e6, 1) + ' mi' : N(a / 1e3) + ' mil'); }, dia = (d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7);

/** Envio devido neste minuto: 'dia' (seg a sex, 08:35) ou 'semana' (sábado, 10:00). Tenta por até 20 min. */
export function euaDevido(ms) {
  const b = brasiliaPulso(ms), alvo = b.w >= 1 && b.w <= 5 ? 515 : b.w === 6 ? 600 : null;
  return alvo != null && b.min >= alvo && b.min < alvo + JANELA ? { tipo: b.w === 6 ? 'semana' : 'dia', dia: b.dia } : null;
}
const ICONE = { forca: '🇺🇸', prev: '🌡️', ins: '👔', fun: '🏦', fx: '💱', red: '💬' };
export function textoDia(j) { return `<b>🇺🇸 EUA hoje · ${dia(j.dia)}</b>\n\n${j.linhas.map((x) => `${ICONE[x.k] || '•'} ${esc(x.t)}`).join('\n\n')}\n\n<i>Detalhe no app: Mercado › Pulso e Fluxo.</i>`; }
const linhaCompra = (x) => `• <b>${esc(x.t)}</b> ${esc(x.nome)}: ${[x.dir && `${N(x.dir[1])} ${x.dir[1] > 1 ? 'diretores compraram' : 'diretor comprou'} ${usd(x.dir[0])}`, x.fun && `${N(x.fun[0])} grandes fundos compraram`, x.alta && 'acima da média de 200 dias'].filter(Boolean).join(', ')}`;
/** Resumo de sábado. forca, ins e etf podem faltar: a parte sem dado some, nada é estimado. */
export function textoSemana(j, { forca, ins, etf } = {}, hoje = j.dia) {
  const o = [`<b>🇺🇸 Semana nos EUA · até ${dia(hoje)}</b>`], de = new Date(Date.parse(hoje + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10), S = (forca?.dias || []).filter((x) => x[0] > de);
  if (S.length >= 2) { const a = forca.dias[forca.dias.length - S.length - 1] || S[0], u = S.at(-1), p = (x) => Math.round((x[4] / x[1]) * 100), alta = S.filter((x) => x[2] > x[3]).length; o.push(`<b>Força do S&amp;P 500</b>\n${p(u)}% das ações acima da média de 50 dias (eram ${p(a)}% uma semana antes). Mais altas do que quedas em ${alta} de ${S.length} pregões.`); }
  const L = (ins?.linhas || []).filter((x) => x.e > de && ['ceo', 'cfo', 'dir', 'con'].includes(x.r)); if (L.length) { const soma = (c) => { const m = new Map(); for (const x of L) if (x.c === c) m.set(x.tk, (m.get(x.tk) || 0) + x.usd); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, v]) => `${esc(t)} ${usd(v)}`).join(' · '); }, c = soma('P'), v = soma('S'); o.push(`<b>Diretores e conselheiros</b>${c ? '\nMais compraram: ' + c : ''}${v ? '\nMais venderam: ' + v : ''}`); }
  const F = Object.entries(etf?.etfs || {}).map(([k, x]) => [k, Number(x.fluxo)]).filter(([, v]) => Number.isFinite(v) && v !== 0).sort((a, b) => b[1] - a[1]); if (F.length >= 6) o.push(`<b>Dinheiro em ETFs, no mês</b>\nEntrou: ${F.slice(0, 3).filter((x) => x[1] > 0).map(([k, v]) => `${esc(k)} ${usd(v)}`).join(' · ') || 'nenhum'}\nSaiu: ${F.slice(-3).reverse().filter((x) => x[1] < 0).map(([k, v]) => `${esc(k)} ${usd(v)}`).join(' · ') || 'nenhum'}`);
  if (j.sinais?.length) { const passou = Object.values(j.teste?.sinais || {}).some((x) => x?.passa); o.push(`<b>Compras para estudar</b>\n${j.sinais.slice(0, 6).map(linhaCompra).join('\n')}${passou ? '' : '\n<i>Não é sinal de compra: em 10 anos de teste, essas compras não bateram a média das ações.</i>'}`); }
  return o.length > 1 ? o.join('\n\n') + '\n\n<i>Fontes: SEC, Yahoo Finance e TradingView.</i>' : '';
}
async function ler(f, buscar) { try { const r = await buscar(RAW + f + '?t=' + Math.floor(Date.now() / 6e5), { signal: AbortSignal.timeout(15_000) }); return r.ok ? await r.json() : null; } catch { return null; } }
/** Monta o texto do envio. Sem arquivo ou com arquivo velho (mais de 30 h), não envia. */
export async function montarEua(tipo, ms, buscar = fetch) {
  const j = await ler('eua-hoje.json', buscar); if (!j?.linhas?.length) return { pronto: false, motivo: 'sem_dados' };
  if (ms - Date.parse(j.gerado_em) > 30 * 36e5) return { pronto: false, motivo: 'dado_velho' };
  const html = tipo === 'dia' ? textoDia(j) : j.semana;
  return html ? { pronto: true, html: html.slice(0, 4000) } : { pronto: false, motivo: 'sem_dados' };
}
export async function cronTelegramEua(ms, env, deps = {}) {
  const h = euaDevido(ms); if (!h) return { status: 'fora_do_horario' }; if (String(env?.EUA_TELEGRAM || '') !== '1') return { status: 'desligado' };
  const token = String(env?.TELEGRAM_BOT_TOKEN || '').trim(), chatId = String(env?.TELEGRAM_CHAT_ID || '').trim(); if (!token || !chatId || !env?.NEWS_CACHE) return { status: 'nao_configurado' };
  const chave = KV + h.tipo + ':' + h.dia; if (await env.NEWS_CACHE.get(chave).catch(() => null)) return { status: 'ja_enviado' };
  const m = await montarEua(h.tipo, ms, deps.buscar || fetch); if (!m.pronto) return { status: 'sem_dados', motivo: m.motivo };
  const reserva = await reservarEnvio(env, chave, ms, deps); if (!reserva.ok) return { status: reserva.estado === 'enviado' ? 'ja_enviado' : 'em_andamento' };
  const r = await chamarTelegram(token, 'sendMessage', { chat_id: chatId, text: m.html, parse_mode: 'HTML', disable_web_page_preview: true }, { fetchFn: deps.fetchFn || fetch, dormir: deps.dormir, soRepeteSeguro: true });
  if (!r.ok) { await fecharReserva(env, reserva, chave, r.incerto ? { estado: 'incerto' } : { liberar: true }); return { status: r.incerto ? 'incerto' : 'erro', erro: r.erro }; }
  await fecharReserva(env, reserva, chave, { estado: 'enviado', msgId: r.result?.message_id || null }); await env.NEWS_CACHE.put(chave, '1', { expirationTtl: 40 * 86400 }).catch(() => {}); return { status: 'enviado', html: m.html };
}
