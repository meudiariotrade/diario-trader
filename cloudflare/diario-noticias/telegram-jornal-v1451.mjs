/* v1451 — Jornal do Pregão 2.0 no Telegram.
 * Reaproveita o MESMO bot e o MESMO chat (segredos TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID) e o mesmo KV.
 * Nenhum token sai daqui: respostas e histórico não trazem token nem id do chat.
 *  POST /v1/telegram/jornal/enviar    { edicao:{id,dia,periodo,nome}, modo:'resumo'|'pdf'|'completo', origem:'manual'|'auto',
 *                                      validacao:{status,pendencias}, resumo:{...}, pdfBase64, filename, forcar }
 *  GET  /v1/telegram/jornal/historico  últimos envios (sucesso e falha, com data e hora)
 *  GET  /v1/telegram/jornal/status     configurado? e o tipo do chat (privado, grupo ou canal), sem o id
 * Controles: id único por edição + formato + destinatário (KV), partes já enviadas não se repetem num
 * reenvio, até 3 tentativas com espera (respeita retry_after do 429), automático só com a edição aprovada.
 */
const KV = 'diario:tg:jr1451:';
const TTL = 180 * 86400;
const LIM_HIST = 120;
const PERIODO = { manha: 'Edição da manhã', tarde: 'Edição do pregão', noite: 'Edição da noite', fds: 'Revista da semana' };

export const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const corta = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
function hashChat(id) { let h = 2166136261; for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const limpaId = (s) => String(s || '').replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 80);
function dataBr(dia) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dia || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(dia || ''); }

/** Resumo executivo em HTML do Telegram, partido em mensagens de até 3.900 caracteres. */
export function formatarResumoJornal(r, ed, { comPdf = false, pendencias = 0 } = {}) {
  const L = [];
  L.push(`<b>Jornal do Pregão</b> · ${escHtml(dataBr(ed?.dia || r?.dia))} · ${escHtml(PERIODO[ed?.periodo || r?.periodo] || ed?.nome || r?.nome || '')}`);
  if (r?.manchete?.titulo) {
    L.push('', '<b>Principal notícia</b>', escHtml(corta(r.manchete.titulo, 220)));
    if (r.manchete.porque) L.push(escHtml(corta(r.manchete.porque, 360)));
  }
  const bloco = (titulo, itens) => {
    if (!Array.isArray(itens) || !itens.length) return;
    L.push('', `<b>${titulo}</b>`);
    for (const x of itens.slice(0, 4)) L.push('• ' + escHtml(corta(x.titulo, 180)) + (x.porque ? ' — ' + escHtml(corta(x.porque, 200)) : ''));
  };
  bloco('Economia', r?.economia);
  bloco('Empresas e resultados', r?.empresas);
  bloco('Mercado internacional', r?.internacional);
  if (Array.isArray(r?.agenda) && r.agenda.length) {
    L.push('', '<b>Agenda</b>');
    for (const a of r.agenda.slice(0, 6)) L.push('• ' + escHtml(corta([a.quando, a.evento].filter(Boolean).join(' '), 160)));
  }
  if (Array.isArray(r?.riscos) && r.riscos.length) {
    L.push('', '<b>Principais riscos</b>');
    for (const x of r.riscos.slice(0, 4)) L.push('• ' + escHtml(corta(x, 240)));
  }
  L.push('');
  if (pendencias > 0) L.push(`<i>Validação: ${pendencias} ponto(s) em aberto nesta edição; confira no app.</i>`);
  L.push(comPdf ? '<i>Edição completa no PDF enviado a seguir.</i>' : '<i>Edição completa no app, em Mercado › Jornal.</i>');
  L.push('<i>Conteúdo do app com apoio de IA. Não é recomendação de investimento.</i>');
  const partes = []; let atual = '';
  for (const linha of L) {
    if ((atual + '\n' + linha).length > 3900 && atual) { partes.push(atual); atual = linha; } else atual = atual ? atual + '\n' + linha : linha;
  }
  if (atual) partes.push(atual);
  return partes;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** Chamada ao Telegram com até 3 tentativas. Não repete erro definitivo (400/401/403). */
/* v1501: soRepeteSeguro = repete só o 429 (o Telegram recusou e diz quando voltar). Erro de rede, tempo esgotado ou 5xx
 * podem ter entregado a mensagem: aí não repete e devolve incerto=true, para quem não pode mandar em dobro (Pulso). */
export async function chamarTelegram(token, metodo, corpo, { fetchFn = fetch, tentativas = 3, dormir = espera, soRepeteSeguro = false } = {}) {
  let ultimo = null;
  for (let t = 1; t <= tentativas; t++) {
    try {
      const ehForm = typeof FormData !== 'undefined' && corpo instanceof FormData;
      const res = await fetchFn(`https://api.telegram.org/bot${token}/${metodo}`, ehForm ? { method: 'POST', body: corpo, signal: AbortSignal.timeout?.(20000) } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout?.(15000) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.ok) return { ok: true, tentativas: t, result: j.result };
      ultimo = { status: res.status, descricao: String(j.description || '').slice(0, 160) };
      if (res.status === 429) { await dormir(Math.min(10, +j.parameters?.retry_after || 2) * 1000); continue; }
      if (res.status >= 500) { if (soRepeteSeguro) return { ok: false, tentativas: t, erro: `telegram_${res.status}`, descricao: ultimo.descricao, incerto: true }; await dormir(800 * t); continue; }
      return { ok: false, tentativas: t, erro: `telegram_${res.status}`, descricao: ultimo.descricao };
    } catch (e) {
      ultimo = { status: 0, descricao: String(e?.message || e).replace(/bot\d+:[\w-]+/g, 'bot***').slice(0, 160) };
      if (soRepeteSeguro) return { ok: false, tentativas: t, erro: 'telegram_incerto', descricao: ultimo.descricao, incerto: true };
      if (t < tentativas) await dormir(800 * t);
    }
  }
  return { ok: false, tentativas, erro: ultimo?.status ? `telegram_${ultimo.status}` : 'telegram_indisponivel', descricao: ultimo?.descricao || '' };
}

function b64ParaBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

async function lerHist(env) { try { const t = await env.NEWS_CACHE.get(KV + 'historico'); const v = typeof t === 'string' ? JSON.parse(t) : t; return Array.isArray(v) ? v : []; } catch { return []; } }
async function gravarHist(env, item) {
  if (!env.NEWS_CACHE) return;
  const h = await lerHist(env);
  h.unshift(item);
  await env.NEWS_CACHE.put(KV + 'historico', JSON.stringify(h.slice(0, LIM_HIST)), { expirationTtl: TTL }).catch(() => {});
}

export async function telegramJornalRotaV1451(req, env, E, deps = {}) {
  const u = new URL(req.url);
  const path = u.pathname.replace(/\/+$/, '');
  const fetchFn = deps.fetchFn || fetch;
  const dormir = deps.dormir || espera;
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();

  if (path === '/v1/telegram/jornal/historico' && req.method === 'GET') {
    const h = env.NEWS_CACHE ? await lerHist(env) : [];
    return E({ ok: true, envios: h.slice(0, 60) }, req, env, 200, 'no-store');
  }
  if (path === '/v1/telegram/jornal/status' && req.method === 'GET') {
    if (!token || !chatId) return E({ ok: true, configurado: false }, req, env, 200, 'no-store');
    let tipo = null;
    const ck = KV + 'tipo:' + hashChat(chatId);
    if (env.NEWS_CACHE) tipo = await env.NEWS_CACHE.get(ck).catch(() => null);
    if (!tipo) {
      const r = await chamarTelegram(token, 'getChat', { chat_id: chatId }, { fetchFn, dormir, tentativas: 2 });
      tipo = r.ok ? String(r.result?.type || 'desconhecido') : null;
      if (tipo && env.NEWS_CACHE) await env.NEWS_CACHE.put(ck, tipo, { expirationTtl: 86400 }).catch(() => {});
    }
    return E({ ok: true, configurado: true, tipo_chat: tipo || 'desconhecido' }, req, env, 200, 'no-store');
  }
  if (path !== '/v1/telegram/jornal/enviar' || req.method !== 'POST') return E({ ok: false, erro: 'rota_invalida' }, req, env, 404, 'no-store');
  if (!token || !chatId) return E({ ok: false, motivo: 'telegram_nao_configurado' }, req, env, 200, 'no-store');

  let b;
  try { b = await req.json(); } catch { return E({ ok: false, erro: 'json_invalido' }, req, env, 400, 'no-store'); }
  const ed = b?.edicao || {};
  const id = limpaId(ed.id || `jr-${ed.dia}-${ed.periodo}`);
  const modo = ['resumo', 'pdf', 'completo'].includes(b?.modo) ? b.modo : 'completo';
  const origem = b?.origem === 'auto' ? 'auto' : 'manual';
  const status = String(b?.validacao?.status || '');
  const pend = Math.max(0, Math.min(99, +b?.validacao?.pendencias || 0));
  const forcar = !!b?.forcar && origem === 'manual';
  const registro = { em: new Date().toISOString(), edicao: id, modo, origem, validacao: status || 'desconhecida' };
  if (!/^jr-\d{4}-\d{2}-\d{2}-[a-z]+$/.test(id)) return E({ ok: false, motivo: 'edicao_invalida' }, req, env, 400, 'no-store');
  // 9.5: automático só com a edição aprovada.
  if (origem === 'auto' && status !== 'aprovada') {
    await gravarHist(env, { ...registro, ok: false, motivo: 'bloqueado_validacao' });
    return E({ ok: false, motivo: 'bloqueado_validacao' }, req, env, 200, 'no-store');
  }
  const partes = modo === 'completo' ? ['resumo', 'pdf'] : [modo];
  if (partes.includes('resumo') && !b?.resumo?.manchete) return E({ ok: false, motivo: 'resumo_ausente' }, req, env, 400, 'no-store');
  if (partes.includes('pdf') && (typeof b?.pdfBase64 !== 'string' || b.pdfBase64.length < 100 || b.pdfBase64.length > 8000000)) return E({ ok: false, motivo: 'pdf_invalido' }, req, env, 400, 'no-store');

  const base = KV + 'env:' + hashChat(chatId) + ':' + id + ':';
  const kv = env.NEWS_CACHE;
  const lock = base + 'trava';
  if (kv && !forcar && await kv.get(lock).catch(() => null)) return E({ ok: false, motivo: 'envio_em_andamento' }, req, env, 200, 'no-store');
  if (kv) await kv.put(lock, '1', { expirationTtl: 60 }).catch(() => {});

  const feitos = [], pulados = [];
  let falha = null;
  try {
    for (const p of partes) {
      const k = base + p;
      if (kv && !forcar && await kv.get(k).catch(() => null)) { pulados.push(p); continue; }
      let r;
      if (p === 'resumo') {
        const msgs = formatarResumoJornal(b.resumo, ed, { comPdf: partes.includes('pdf'), pendencias: pend });
        // Mensagens longas: guarda quais pedaços já foram, para o reenvio não repetir.
        for (let i = 0; i < msgs.length; i++) {
          const kp = k + ':' + i;
          if (kv && !forcar && await kv.get(kp).catch(() => null)) continue;
          r = await chamarTelegram(token, 'sendMessage', { chat_id: chatId, text: msgs[i], parse_mode: 'HTML', disable_web_page_preview: true }, { fetchFn, dormir });
          if (!r.ok) break;
          if (kv) await kv.put(kp, '1', { expirationTtl: TTL }).catch(() => {});
        }
      } else {
        const fd = new FormData();
        fd.append('chat_id', chatId);
        const cap = `<b>Jornal do Pregão</b> · ${escHtml(dataBr(ed.dia))} · ${escHtml(PERIODO[ed.periodo] || ed.nome || '')}` + (b?.resumo?.manchete?.titulo ? '\n' + escHtml(corta(b.resumo.manchete.titulo, 300)) : '');
        fd.append('caption', cap.slice(0, 1000));
        fd.append('parse_mode', 'HTML');
        const nome = String(b.filename || `jornal-do-pregao-${ed.dia}-${ed.periodo}.pdf`).replace(/[^\w.-]/g, '_').slice(0, 80);
        fd.append('document', new Blob([b64ParaBytes(b.pdfBase64)], { type: 'application/pdf' }), nome.endsWith('.pdf') ? nome : nome + '.pdf');
        r = await chamarTelegram(token, 'sendDocument', fd, { fetchFn, dormir });
      }
      if (!r || !r.ok) { falha = r || { erro: 'falha' }; break; }
      feitos.push(p);
      if (kv) await kv.put(k, new Date().toISOString(), { expirationTtl: TTL }).catch(() => {});
    }
  } finally {
    if (kv) await kv.delete(lock).catch(() => {});
  }
  const ok = !falha;
  const duplicado = ok && !feitos.length && pulados.length > 0;
  await gravarHist(env, { ...registro, ok, enviados: feitos, ja_enviados: pulados, motivo: falha ? (falha.erro + (falha.descricao ? ': ' + falha.descricao : '')) : duplicado ? 'ja_enviado' : '' });
  return E(ok ? { ok: true, enviados: feitos, ja_enviados: pulados, duplicado } : { ok: false, motivo: falha.erro, descricao: falha.descricao || '', enviados: feitos }, req, env, 200, 'no-store');
}
