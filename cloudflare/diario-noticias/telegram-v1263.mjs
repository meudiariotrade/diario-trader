// v1283 — Canal institucional automático no Telegram (gráfico PNG limpo + análise técnica CNPI-T + PDFs + horário de pregão honesto).
// Roda 100% no Cloudflare Worker (zero egress no Supabase; token e chat_id ficam só como secrets do Worker).
const MODELO = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const KV_PREFIX = 'diario:tg:v1:';
const KV_TTL = 180 * 86400; // 180 dias de deduplicação
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

const escHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function partesBr(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime())) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d).map(x => [x.type, x.value]));
  return {
    d,
    wk: parts.weekday,
    dataBr: `${parts.day}/${parts.month}/${parts.year}`,
    horaBr: `${parts.hour}:${parts.minute}`,
    min: Number(parts.hour) * 60 + Number(parts.minute)
  };
}

function sessaoHonesta(iso, market = 'BR') {
  const p = partesBr(iso);
  if (!p) return 'Referência recente';
  const mkt = String(market || 'BR').toUpperCase();
  if (mkt === 'CRYPTO') return `${p.dataBr} às ${p.horaBr} (Mercado Cripto 24/7)`;
  const fds = p.wk === 'Sat' || p.wk === 'Sun';
  const abre = mkt === 'US' ? 630 : 600;   // 10:30 US / 10:00 B3
  const fecha = mkt === 'US' ? 1020 : 1075; // 17:00 US / 17:55 B3
  if (!fds && p.min >= abre && p.min <= fecha) {
    return `${p.dataBr} às ${p.horaBr} (durante o pregão · Brasília)`;
  }
  return `Sinal gerado após o fechamento (${p.dataBr}) · gatilho válido para abertura do próximo pregão`;
}

function textoFallback(tipo, p) {
  const sessao = sessaoHonesta(p.criadaEm || p.data, p.market);
  const cur = p.market === 'US' || p.market === 'CRYPTO' ? 'US$' : 'R$';
  const tec = p.tecnico || {};
  if (tipo === 'entrada' && p.categoria === 'opcoes') {
    return [
      `<b>📌 Nova Operação Simulada · Opções · ${escHtml(p.ticker)}</b>`,
      `<i>${escHtml(sessao)}</i>`,
      '',
      `<b>Estrutura:</b> ${escHtml(p.estrutura || 'Trava Vertical (Risco Definido)')} · Venc. <b>${escHtml(p.vencimento || '—')}</b>`,
      p.codCompra && p.codVenda
        ? `• <b>Contratos Profit:</b> Compra <code>${escHtml(p.codCompra)}</code> (K ${cur} ${escHtml(p.strikeCompra)}) / Venda <code>${escHtml(p.codVenda)}</code> (K ${cur} ${escHtml(p.strikeVenda)})`
        : `• <b>Strikes:</b> Compra K ${cur} ${escHtml(p.strikeCompra)} / Venda K ${cur} ${escHtml(p.strikeVenda)}`,
      `• <b>Débito (Risco Máx.):</b> ${cur} ${escHtml(p.riscoMax)} · <b>Ganho Máx.:</b> ${cur} ${escHtml(p.ganhoMax)} · <b>Payoff:</b> ${escHtml(p.payoff)}x`,
      `• <b>Breakeven:</b> ${cur} ${escHtml(p.breakeven)}${p.ivCompra ? ` · <b>IV:</b> ${escHtml(p.ivCompra)}%` : ''}`,
      '',
      `<b>Leitura Técnica &amp; Tese:</b> ${escHtml(p.explicacao || p.tese || 'Confluência quantitativa com risco máximo travado na montagem.')}`,
      tec.sup20 && tec.res20 ? `• <b>Referências no gráfico diário:</b> suporte recente em ${cur} ${escHtml(tec.sup20)} e resistência em ${cur} ${escHtml(tec.res20)}${tec.mm20 ? ` · MM20 em ${cur} ${escHtml(tec.mm20)}` : ''}.` : '',
      p.regime ? `<i>Regime de mercado: ${escHtml(p.regime)}</i>` : '',
      '',
      '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }
  if (tipo === 'entrada') {
    const mktTag = p.market === 'US' ? 'Ações EUA' : p.market === 'CRYPTO' ? 'Cripto 24/7' : 'B3';
    return [
      `<b>📈 Nova Operação Simulada · Swing Trade (${mktTag}) · ${escHtml(p.ticker)}</b>`,
      `<i>${escHtml(sessao)}</i>`,
      '',
      `• <b>Entrada de referência:</b> ${cur} ${escHtml(p.entrada)}`,
      `• <b>Stop técnico:</b> ${cur} ${escHtml(p.stop)}${tec.distStopPct ? ` (-${escHtml(tec.distStopPct)}%${tec.stopEmAtrs ? ` · ${escHtml(tec.stopEmAtrs)}× ATR14` : ''})` : ''}`,
      `• <b>Alvo 1 (parcial):</b> ${cur} ${escHtml(p.alvo1)}${tec.distAlvo1Pct ? ` (+${escHtml(tec.distAlvo1Pct)}%)` : ''} · <b>Alvo 2 (final):</b> ${cur} ${escHtml(p.alvo2)}${tec.distAlvo2Pct ? ` (+${escHtml(tec.distAlvo2Pct)}%)` : ''} · <b>R/R:</b> ${escHtml(p.rr)}x`,
      '',
      `<b>Leitura Técnica:</b> ${escHtml(p.explicacao || 'Tendência primária de alta alinhada com momentum comprador.')}`,
      tec.sup20 && tec.res20 ? `• <b>Estrutura do gráfico (1D):</b> suporte de 20 pregões em ${cur} ${escHtml(tec.sup20)}, resistência em ${cur} ${escHtml(tec.res20)}${tec.mm20 ? `, MM20 em ${cur} ${escHtml(tec.mm20)}` : ''}${tec.volRel ? ` e volume ${escHtml(tec.volRel)}x a média` : ''}.` : '',
      `• <b>Gestão:</b> realização parcial no Alvo 1 trazendo o stop para o ponto de entrada; invalidação imediata caso perca o stop técnico em ${cur} ${escHtml(p.stop)}.`,
      '',
      '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }
  if (tipo === 'saida') {
    const ok = Number(p.resultadoR ?? p.retornoPct ?? 0) >= 0;
    const sEnt = sessaoHonesta(p.criadaEm, p.market);
    const sSai = sessaoHonesta(p.encerradaEm, p.market);
    return [
      `<b>${ok ? '✅' : '🛑'} Encerramento Simulado · ${escHtml(p.categoria === 'opcoes' ? 'Opções' : 'Swing Trade')} · ${escHtml(p.ticker)}</b>`,
      `<i>Entrada: ${escHtml(sEnt)}</i>`,
      `<i>Saída: ${escHtml(sSai)}${p.duracaoDias != null ? ` · Duração: ${escHtml(p.duracaoDias)}d` : ''}</i>`,
      '',
      `• <b>Motivo:</b> ${escHtml(p.motivo || 'Encerramento')}`,
      p.entrada != null && p.saida != null ? `• <b>Preços:</b> ${cur} ${escHtml(p.entrada)} → ${cur} ${escHtml(p.saida)}` : '',
      `• <b>Resultado:</b> ${p.resultadoR != null ? `${Number(p.resultadoR) >= 0 ? '+' : ''}${escHtml(p.resultadoR)}R` : ''}${p.retornoPct != null ? ` (${Number(p.retornoPct) >= 0 ? '+' : ''}${escHtml(p.retornoPct)}%)` : ''}`,
      '',
      ok
        ? '<b>Leitura do encerramento:</b> O ativo respeitou a estrutura de tendência e entregou a assimetria planejada sem comprometer o risco.'
        : '<b>Autópsia — o que pode ter dado errado:</b> O ativo perdeu tração compradora ou sofreu pressão do fluxo/regime macro contra a tese, perdendo o nível técnico de proteção. O stop cumpriu o papel de travar o prejuízo e preservar o capital.',
      '',
      '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }
  return [
    `<b>📊 Rebalanceamento · ${escHtml(p.carteira || 'Carteira Quant')} (${escHtml(p.mesRef || '')})</b>`,
    `<i>${escHtml(sessao)}</i>`,
    p.regime ? `• <b>Regime atual:</b> ${escHtml(p.regime)}` : '',
    p.entradas?.length ? `• <b>Entraram (${p.entradas.length}):</b> ${escHtml(p.entradas.map(x => typeof x === 'string' ? x : x.ticker).join(', '))}` : '• <b>Entradas:</b> Carteira mantida por histerese (sem trocas desnecessárias).',
    p.saidas?.length ? `• <b>Saíram (${p.saidas.length}):</b> ${escHtml(p.saidas.map(x => typeof x === 'string' ? x : x.ticker).join(', '))}` : '',
    p.retornoPct != null ? `• <b>Retorno acumulado:</b> ${Number(p.retornoPct) >= 0 ? '+' : ''}${escHtml(p.retornoPct)}%` : '',
    '',
    '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
  ].filter(Boolean).join('\n');
}

async function redigirNotaIA(env, tipo, payload) {
  if (!env.AI || typeof env.AI.run !== 'function') return null;
  const sessaoEnt = sessaoHonesta(payload.criadaEm || payload.data, payload.market);
  const sessaoSai = payload.encerradaEm ? sessaoHonesta(payload.encerradaEm, payload.market) : '';
  const sistema = [
    'Você é um Analista Técnico Sênior (CNPI-T) e Gestor Quantitativo escrevendo uma nota de operação para clientes no Telegram.',
    'Seu texto precisa ter profundidade técnica REAL, explicando a estrutura do gráfico e o porquê de cada nível — NUNCA escreva frases rasas ou genéricas como "está em uma boa situação", "vamos monitorar e ajustar se necessário" ou "ótima oportunidade".',
    'REGRAS OBRIGATÓRIAS:',
    '1. Use APENAS números, datas, strikes, códigos, suportes, resistências, ATR, MM20, MM200, RSI e volumes presentes no JSON. NUNCA invente nenhum número.',
    '2. HORÁRIO HONESTO: use EXATAMENTE o texto de sessão fornecido ("Sessão da entrada"). Se o mercado estiver fechado, deixe claro que é um sinal pós-fechamento para o próximo pregão — NUNCA diga que entrou na bolsa às 22h ou de madrugada.',
    '3. Se for ENTRADA (Swing Trade ou Opções): estruture em blocos curtos e claros:',
    '   - Título em negrito com ativo, mercado e modalidade + linha em itálico com a sessão/data.',
    '   - <b>Leitura Técnica do Gráfico (1D):</b> explique a tendência (posição vs MM200 e MM20), o momentum/RSI, o volume relativo (se veio no JSON), onde está o suporte recente (sup20) que protege a operação e onde está a resistência (res20).',
    '   - <b>Por que o Stop e os Alvos estão aí:</b> justifique o stop pela distância em % e em múltiplos de ATR(14) abaixo do suporte (evitando violino) e o plano de gestão (realização parcial no Alvo 1 + condução até Alvo 2). Se for Opções/Trava, explique claramente que é risco definido, os contratos/strikes, débito, breakeven e payoff.',
    '   - <b>Filtro Fundamentalista &amp; Regime:</b> conecte Saúde/5 e o regime atual de mercado (ex.: se defensivo, destaque por que esse ativo se sobressai e exige disciplina de mão).',
    '4. Se for SAÍDA: traga datas exatas, duração, resultado em % e R. Se foi STOP/PREJUÍZO, faça uma autópsia técnica honesta e específica do que pode ter falhado (perda de suporte, mudança de regime, ruído, theta/IV na trava) e reforce a proteção de capital.',
    '5. Se for REBALANCEAMENTO: explique o regime do mês, por que cada ativo novo entrou e por que os antigos saíram.',
    '6. Use apenas Telegram HTML simples (<b>, <i>, <code> e quebras de linha). NUNCA use Markdown (** ou #). Entre 750 e 1.900 caracteres.',
    '7. Termine sempre com: <i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>.'
  ].join('\n');

  const pedido = [
    `Tipo do evento: ${tipo}`,
    `Sessão da entrada: ${sessaoEnt}`,
    sessaoSai ? `Sessão da saída: ${sessaoSai}` : '',
    `Dados exatos (JSON):\n${JSON.stringify(payload).slice(0, 3400)}`
  ].filter(Boolean).join('\n');

  try {
    const out = await Promise.race([
      env.AI.run(MODELO, { messages: [{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max_tokens: 900, temperature: 0.25 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))
    ]);
    let txt = typeof out === 'string' ? out : (out?.response || out?.result?.response || out?.choices?.[0]?.message?.content || '');
    txt = String(txt || '').trim();
    if (txt.length < 100) return null;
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

async function enviarFotoTelegram(token, chatId, filename, caption, pngBase64) {
  const bin = atob(pngBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const fd = new FormData();
  fd.append('chat_id', String(chatId));
  fd.append('photo', new Blob([bytes], { type: 'image/png' }), filename || 'grafico-operacao.png');
  if (caption) {
    fd.append('caption', String(caption).slice(0, 980));
    fd.append('parse_mode', 'HTML');
  }
  const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: 'POST',
    body: fd,
    signal: AbortSignal.timeout(20000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || `Telegram Photo HTTP ${r.status}`);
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

async function buscarCandlesYahoo(tkRaw, mktRaw) {
  const tk = String(tkRaw || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 16);
  const mkt = String(mktRaw || 'BR').toUpperCase();
  if (!tk) return [];
  const sym = mkt === 'CRYPTO'
    ? (tk.includes('-') ? tk : `${tk}-USD`)
    : mkt === 'US'
      ? tk
      : (tk.endsWith('.SA') ? tk : `${tk}.SA`);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`;
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return [];
  const j = await r.json().catch(() => null);
  const res = j?.chart?.result?.[0];
  const ts = res?.timestamp || [];
  const q = res?.indicators?.quote?.[0] || {};
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const o = Number(q.open?.[i]), h = Number(q.high?.[i]), l = Number(q.low?.[i]), c = Number(q.close?.[i]), v = Number(q.volume?.[i] || 0);
    if (c > 0 && o > 0 && h > 0 && l > 0) out.push({ t: ts[i] * 1000, o, h, l, c, v });
  }
  return out;
}

export async function telegramRotaV1263(req, env, E) {
  const u = new URL(req.url);
  const path = u.pathname;
  const origin = req.headers.get('origin');
  const cors = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    ...(origin && (!env.ALLOWED_ORIGIN || origin === env.ALLOWED_ORIGIN) ? { 'Access-Control-Allow-Origin': origin } : {})
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  // GET /v1/telegram/candles?tk=ASAI3&mkt=BR — candles diários reais via edge cache (zero egress Supabase)
  if (path === '/v1/telegram/candles' && req.method === 'GET') {
    const tk = u.searchParams.get('tk') || '';
    const mkt = u.searchParams.get('mkt') || 'BR';
    const cache = globalThis.caches?.default;
    const ck = new Request(`${u.origin}/v1/telegram/candles?tk=${encodeURIComponent(tk.toUpperCase())}&mkt=${encodeURIComponent(mkt.toUpperCase())}`);
    if (cache) {
      const hit = await cache.match(ck);
      if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=900');
    }
    const candles = await buscarCandlesYahoo(tk, mkt).catch(() => []);
    const body = { ok: candles.length > 0, tk: tk.toUpperCase(), mkt: mkt.toUpperCase(), candles };
    if (cache && candles.length > 0) {
      await cache.put(ck, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=900' } }));
    }
    return E(body, req, env, 200, 'public, max-age=900');
  }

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

    let photoMsgId = null;
    if (path === '/v1/telegram/foto' && body?.pngBase64 && String(body.pngBase64).length < 4_000_000) {
      const fname = String(body?.filename || `grafico-${payload.ticker || 'ativo'}.png`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const shortCap = String(body?.caption || `<b>📊 ${escHtml(payload.ticker || '')} · ${escHtml(payload.categoria === 'opcoes' ? 'Opções' : 'Swing Trade')}</b>`).slice(0, 950);
      photoMsgId = await enviarFotoTelegram(token, chatId, fname, shortCap, String(body.pngBase64));
    }

    const msgId = await enviarMensagemTelegram(token, chatId, html);
    if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo, msgId, photoMsgId }), { expirationTtl: KV_TTL }).catch(() => {});
    return E({ ok: true, msgId, photoMsgId, id, ia: true }, req, env, 200, 'no-store');
  } catch (err) {
    return E({ ok: false, erro: String(err?.message || err).slice(0, 180) }, req, env, 502, 'no-store');
  }
}
