// v1263 — Canal institucional automático no Telegram (entradas, saídas com autópsia, rebalanceamentos e PDFs).
// Roda 100% no Cloudflare Worker (zero egress no Supabase; token e chat_id ficam só como secrets do Worker).
const MODELO = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const KV_PREFIX = 'diario:tg:v1:';
const KV_TTL = 180 * 86400; // 180 dias de deduplicação

const escHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fmtDataBr(iso) {
  if (!iso) return 'agora';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(d);
}

function textoFallback(tipo, p) {
  const dtEnt = fmtDataBr(p.criadaEm || p.data);
  const cur = p.market === 'US' || p.market === 'CRYPTO' ? 'US$' : 'R$';
  if (tipo === 'entrada' && p.categoria === 'opcoes') {
    return [
      `<b>📌 Nova entrada simulada · Opções · ${escHtml(p.ticker)}</b>`,
      `<i>Data da entrada: ${escHtml(dtEnt)} (horário de Brasília)</i>`,
      '',
      `Montamos uma <b>${escHtml(p.estrutura || 'Trava de risco definido')}</b> em <b>${escHtml(p.ticker)}</b> com vencimento em <b>${escHtml(p.vencimento || '—')}</b>.`,
      p.codCompra && p.codVenda
        ? `• <b>Contratos Profit:</b> Compra ${escHtml(p.codCompra)} (K ${cur} ${escHtml(p.strikeCompra)}) / Venda ${escHtml(p.codVenda)} (K ${cur} ${escHtml(p.strikeVenda)})`
        : `• <b>Strikes:</b> Compra K ${cur} ${escHtml(p.strikeCompra)} / Venda K ${cur} ${escHtml(p.strikeVenda)}`,
      `• <b>Débito / Risco máximo travado:</b> ${cur} ${escHtml(p.riscoMax)} · <b>Ganho máx.:</b> ${cur} ${escHtml(p.ganhoMax)} · <b>Payoff:</b> ${escHtml(p.payoff)}x`,
      `• <b>Ponto de equilíbrio (Breakeven):</b> ${cur} ${escHtml(p.breakeven)}${p.ivCompra ? ` · <b>IV:</b> ${escHtml(p.ivCompra)}%` : ''}`,
      '',
      `<b>Contexto &amp; Tese:</b> ${escHtml(p.explicacao || p.tese || 'Confluência quantitativa com risco definido.')}`,
      p.regime ? `<i>Regime de mercado: ${escHtml(p.regime)}</i>` : '',
      '',
      '<i>Ambiente simulado · Mesa Quantitativa Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }
  if (tipo === 'entrada') {
    const mktTag = p.market === 'US' ? 'Ações EUA' : p.market === 'CRYPTO' ? 'Cripto' : 'B3';
    return [
      `<b>📈 Nova entrada simulada · Swing Trade (${mktTag}) · ${escHtml(p.ticker)}</b>`,
      `<i>Data da entrada: ${escHtml(dtEnt)} (horário de Brasília)</i>`,
      '',
      `• <b>Entrada:</b> ${cur} ${escHtml(p.entrada)} · <b>Stop técnico:</b> ${cur} ${escHtml(p.stop)}`,
      `• <b>Alvos:</b> ${cur} ${escHtml(p.alvo1)}${p.alvo2 ? ` / ${cur} ${escHtml(p.alvo2)}` : ''} · <b>Risco/Retorno:</b> ${escHtml(p.rr)}x`,
      '',
      `<b>Contexto &amp; Motivo:</b> ${escHtml(p.explicacao || 'Setup técnico validado com confluência quantitativa.')}`,
      p.regime ? `<i>Regime de mercado: ${escHtml(p.regime)}</i>` : '',
      '',
      '<i>Ambiente simulado · Mesa Quantitativa Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }
  if (tipo === 'saida') {
    const ok = Number(p.resultadoR ?? p.retornoPct ?? 0) >= 0;
    const dtSai = fmtDataBr(p.encerradaEm);
    return [
      `<b>${ok ? '✅' : '🛑'} Saída simulada · ${escHtml(p.categoria === 'opcoes' ? 'Opções' : 'Swing Trade')} · ${escHtml(p.ticker)}</b>`,
      `<i>Entrada: ${escHtml(dtEnt)} → Saída: ${escHtml(dtSai)}${p.duracaoDias != null ? ` (${escHtml(p.duracaoDias)}d)` : ''}</i>`,
      '',
      `• <b>Motivo:</b> ${escHtml(p.motivo || 'Encerramento')}`,
      p.entrada != null && p.saida != null ? `• <b>Preços:</b> ${cur} ${escHtml(p.entrada)} → ${cur} ${escHtml(p.saida)}` : '',
      `• <b>Resultado:</b> ${p.resultadoR != null ? `${Number(p.resultadoR) >= 0 ? '+' : ''}${escHtml(p.resultadoR)}R` : ''}${p.retornoPct != null ? ` (${Number(p.retornoPct) >= 0 ? '+' : ''}${escHtml(p.retornoPct)}%)` : ''}`,
      '',
      ok
        ? '<b>Leitura da saída:</b> A tese evoluiu conforme o planejado e o modelo realizou o lucro preservando assimetria.'
        : '<b>O que pode ter dado errado:</b> O ativo perdeu tração ou sofreu pressão do fluxo/regime de mercado contra a direção da operação. O stop cumpriu seu papel de limitar a perda e proteger o capital para as próximas assimetrias.',
      '',
      '<i>Ambiente simulado · Mesa Quantitativa Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }
  return [
    `<b>📊 Rebalanceamento · ${escHtml(p.carteira || 'Carteira Quant')} (${escHtml(p.mesRef || '')})</b>`,
    `<i>Data: ${escHtml(dtEnt)} (horário de Brasília)</i>`,
    p.regime ? `• <b>Regime atual:</b> ${escHtml(p.regime)}` : '',
    p.entradas?.length ? `• <b>Entraram (${p.entradas.length}):</b> ${escHtml(p.entradas.map(x => typeof x === 'string' ? x : x.ticker).join(', '))}` : '• <b>Entradas:</b> Carteira mantida por histerese (sem trocas desnecessárias).',
    p.saidas?.length ? `• <b>Saíram (${p.saidas.length}):</b> ${escHtml(p.saidas.map(x => typeof x === 'string' ? x : x.ticker).join(', '))}` : '',
    p.retornoPct != null ? `• <b>Retorno acumulado:</b> ${Number(p.retornoPct) >= 0 ? '+' : ''}${escHtml(p.retornoPct)}%` : '',
    '',
    '<i>Ambiente simulado · Mesa Quantitativa Diário de Trader</i>'
  ].filter(Boolean).join('\n');
}

async function redigirNotaIA(env, tipo, payload) {
  if (!env.AI || typeof env.AI.run !== 'function') return null;
  const sistema = [
    'Você é o Head de Research e Gestor de uma mesa quantitativa escrevendo no grupo de Telegram para seus clientes.',
    'Escreva em português natural, fluido, humano e profissional — como um gestor experiente conversando com clientes (NUNCA pareça um robô ou lista seca).',
    'REGRAS OBRIGATÓRIAS:',
    '1. Use APENAS os números, datas, strikes, códigos, stops e fatos presentes no JSON fornecido. NUNCA invente nenhum preço, indicador ou notícia.',
    '2. Cite SEMPRE a data e hora exata da entrada (horário de Brasília) e, se for saída, também a data da saída e a duração.',
    '3. Se for ENTRADA: explique o contexto de mercado (regime/Pulso), por que o ativo entrou (fundamento/técnico), a estrutura exata (se for trava de opções, deixe claro que é risco definido, os strikes/códigos, débito, breakeven e payoff; se for swing trade, entrada, stop e alvos) e o que invalidaria a tese.',
    '4. Se for SAÍDA: traga o placar transparente. Se deu prejuízo/stop, faça uma autópsia honesta e detalhada do que pode ter dado errado (mudança de regime, perda de suporte, fluxo contra, theta/IV na trava) e reforce a disciplina do stop.',
    '5. Se for REBALANCEAMENTO: explique o regime do mês, por que cada ativo novo entrou e por que cada ativo saiu (histerese/realização/queda de score).',
    '6. Formatação Telegram HTML simples: use apenas <b>, <i> e quebras de linha. NUNCA use Markdown (** ou #). Máximo 1.800 caracteres.',
    '7. Termine sempre com uma linha discreta em itálico: <i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>.'
  ].join('\n');

  const pedido = `Tipo do evento: ${tipo}\nData/hora de entrada formatada: ${fmtDataBr(payload.criadaEm || payload.data)}\n${payload.encerradaEm ? `Data/hora de saída formatada: ${fmtDataBr(payload.encerradaEm)}\n` : ''}Dados exatos (JSON):\n${JSON.stringify(payload).slice(0, 3200)}`;
  try {
    const out = await Promise.race([
      env.AI.run(MODELO, { messages: [{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max_tokens: 720, temperature: 0.28 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 14000))
    ]);
    let txt = typeof out === 'string' ? out : (out?.response || out?.result?.response || out?.choices?.[0]?.message?.content || '');
    txt = String(txt || '').trim();
    if (txt.length < 80) return null;
    // Sanitiza tags não suportadas pelo Telegram HTML (mantém só <b>, <i>, <code>)
    txt = txt
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/<(?!\/?(?:b|i|code)\b)[^>]+>/gi, '')
      .slice(0, 3900);
    return txt;
  } catch {
    return null;
  }
}

async function enviarMensagemTelegram(token, chatId, html) {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true }),
    signal: AbortSignal.timeout(12000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || `Telegram HTTP ${r.status}`);
  return j.result?.message_id || null;
}

async function enviarPdfTelegram(token, chatId, filename, caption, pdfBase64) {
  const bin = atob(pdfBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const fd = new FormData();
  fd.append('chat_id', String(chatId));
  fd.append('document', new Blob([bytes], { type: 'application/pdf' }), filename || 'carteira-diario-trader.pdf');
  if (caption) {
    fd.append('caption', String(caption).slice(0, 1000));
    fd.append('parse_mode', 'HTML');
  }
  const r = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: 'POST',
    body: fd,
    signal: AbortSignal.timeout(20000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || `Telegram PDF HTTP ${r.status}`);
  return j.result?.message_id || null;
}

export async function telegramRotaV1263(req, env, E) {
  const path = new URL(req.url).pathname;
  const origin = req.headers.get('origin');
  const cors = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    ...(origin && (!env.ALLOWED_ORIGIN || origin === env.ALLOWED_ORIGIN) ? { 'Access-Control-Allow-Origin': origin } : {})
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return E({ ok: false, erro: 'metodo_invalido' }, req, env, 405);

  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) {
    return E({ ok: false, motivo: 'telegram_nao_configurado' }, req, env, 200, 'no-store');
  }

  let body;
  try { body = await req.json(); } catch { return E({ ok: false, erro: 'json_invalido' }, req, env, 400, 'no-store'); }

  const id = String(body?.id || '').replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 120);
  const forcar = !!body?.forcar;
  const kvKey = id ? KV_PREFIX + id : '';

  if (kvKey && !forcar && env.NEWS_CACHE) {
    const ja = await env.NEWS_CACHE.get(kvKey).catch(() => null);
    if (ja) return E({ ok: true, duplicado: true, id }, req, env, 200, 'no-store');
  }

  try {
    if (path === '/v1/telegram/pdf') {
      const pdfBase64 = String(body?.pdfBase64 || '');
      if (!pdfBase64 || pdfBase64.length > 8_000_000) return E({ ok: false, erro: 'pdf_invalido' }, req, env, 400, 'no-store');
      const filename = String(body?.filename || 'dossie-carteiras.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
      const caption = String(body?.caption || '<b>📑 Dossiê das Carteiras · Diário de Trader</b>');
      const msgId = await enviarPdfTelegram(token, chatId, filename, caption, pdfBase64);
      if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo: 'pdf', msgId }), { expirationTtl: KV_TTL }).catch(() => {});
      return E({ ok: true, msgId, id }, req, env, 200, 'no-store');
    }

    const tipo = ['entrada', 'saida', 'rebalanceamento'].includes(body?.tipo) ? body.tipo : 'entrada';
    const payload = body?.payload && typeof body.payload === 'object' ? body.payload : {};
    const html = (await redigirNotaIA(env, tipo, payload)) || textoFallback(tipo, payload);
    const msgId = await enviarMensagemTelegram(token, chatId, html);
    if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo, msgId }), { expirationTtl: KV_TTL }).catch(() => {});
    return E({ ok: true, msgId, id, ia: true }, req, env, 200, 'no-store');
  } catch (err) {
    return E({ ok: false, erro: String(err?.message || err).slice(0, 180) }, req, env, 502, 'no-store');
  }
}
