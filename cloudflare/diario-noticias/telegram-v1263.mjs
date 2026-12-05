// v1284 — Canal institucional automático no Telegram com trava anti-alucinação, gráfico PNG limpo, Lista de Observação e janela real de pregão (até 17h30 / 16h30).
// Roda 100% no Cloudflare Worker (zero egress no Supabase; token e chat_id ficam só como secrets do Worker).
const MODELO = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const KV_PREFIX = 'diario:tg:v1:';
const KV_TTL = 180 * 86400; // 180 dias de deduplicação
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

const escHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fmtDataBr(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime())) return String(iso || 'agora');
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(d);
}

/** Trava anti-alucinação: bloqueia a resposta da IA se inventar qualquer ticker B3 que não exista no JSON real. */
function contemTickerInventado(html, payload) {
  const permitidos = new Set();
  const add = v => {
    const s = String(v || '').toUpperCase().trim();
    if (s) permitidos.add(s);
  };
  add(payload.ticker);
  add(payload.codCompra);
  add(payload.codVenda);
  for (const arr of [payload.entradas, payload.saidas, payload.posicoes]) {
    if (!Array.isArray(arr)) continue;
    for (const x of arr) add(typeof x === 'string' ? x : x?.ticker);
  }
  const encontrados = String(html || '').match(/\b[A-Z]{4}\d{1,2}\b/g) || [];
  for (const tk of encontrados) {
    if (!permitidos.has(tk)) return tk;
  }
  return null;
}

function textoRebalanceamentoDeterministico(p) {
  const dt = fmtDataBr(p.data || p.criadaEm);
  const ent = Array.isArray(p.entradas) ? p.entradas : [];
  const sai = Array.isArray(p.saidas) ? p.saidas : [];
  const linhas = [
    `<b>📊 Rebalanceamento · ${escHtml(p.carteira || 'Carteira Quant')} (${escHtml(p.mesRef || '')})</b>`,
    `<i>Executado em ${escHtml(dt)} (horário de Brasília)</i>`,
    ''
  ];
  if (p.regime) {
    linhas.push(`<b>Regime de mercado:</b> ${escHtml(p.regime)}${p.pctAcimaMM200 != null ? ` (${escHtml(p.pctAcimaMM200)}% dos ativos acima da MM200)` : ''}.`);
  }
  if (p.retornoPct != null) {
    const n = Number(p.retornoPct);
    linhas.push(`<b>Retorno acumulado da carteira:</b> ${n >= 0 ? '+' : ''}${escHtml(n.toFixed(2).replace('.', ','))}%`);
  }
  linhas.push('');
  if (ent.length) {
    linhas.push(`<b>🟢 Entraram na carteira (${ent.length}):</b>`);
    for (const x of ent) {
      if (typeof x === 'string') {
        linhas.push(`• <b>${escHtml(x)}</b>`);
      } else {
        linhas.push(`• <b>${escHtml(x.ticker)}</b>${x.saude5 != null ? ` (Saúde ${escHtml(x.saude5)}/5)` : ''}: ${escHtml(x.motivo || 'Selecionada pelos critérios quantitativos da régua mensal.')}`);
      }
    }
    linhas.push('');
  }
  if (sai.length) {
    linhas.push(`<b>🔴 Saíram da carteira (${sai.length}):</b>`);
    for (const x of sai) {
      if (typeof x === 'string') {
        linhas.push(`• <b>${escHtml(x)}</b> — substituída na regra de histerese mensal por perda relativa de score.`);
      } else {
        linhas.push(`• <b>${escHtml(x.ticker)}</b>: ${escHtml(x.motivo || 'Substituída na regra de histerese mensal.')}`);
      }
    }
    linhas.push('');
  }
  if (!ent.length && !sai.length) {
    linhas.push('<b>Posições mantidas:</b> nenhuma troca necessária neste ciclo (regra de histerese preservando a carteira atual).');
    linhas.push('');
  }
  if (Array.isArray(p.posicoes) && p.posicoes.length) {
    linhas.push(`<b>Carteira vigente (${p.posicoes.length} ativos):</b> ${escHtml(p.posicoes.map(x => x.ticker).join(', '))}.`);
    linhas.push('');
  }
  linhas.push('<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>');
  return linhas.join('\n');
}

function textoFallback(tipo, p) {
  if (tipo === 'rebalanceamento') return textoRebalanceamentoDeterministico(p);
  const dtEnt = fmtDataBr(p.criadaEm || p.data);
  const cur = p.market === 'US' || p.market === 'CRYPTO' ? 'US$' : 'R$';
  const tec = p.tecnico || {};
  const mktTag = p.market === 'US' ? 'Ações EUA' : p.market === 'CRYPTO' ? 'Cripto 24/7' : 'B3';

  if (tipo === 'observacao') {
    const st = p.setup || null;
    const gat = p.gatilho ?? p.rompimento;
    if (st && st.tipo === 'pullback') {
      const vd = p.dir === 'sell' || st.dir === 'sell';
      return [
        `<b>🎯 Pullback ${vd ? 'de venda' : 'de compra'} armado · ${mktTag} · ${escHtml(p.ticker)}</b>`,
        `<i>Atualizado em ${escHtml(dtEnt)} · Aguardando o gatilho no pregão</i>`,
        '',
        vd
          ? `• <b>Preço atual:</b> ${cur} ${escHtml(p.precoAtual)} · <b>Gatilho:</b> ${cur} ${escHtml(gat)} (mínima do candle anterior; vende na perda, sem esperar o fechamento${p.distRompPct != null ? `, ${escHtml(p.distRompPct)}%` : ''})`
          : `• <b>Preço atual:</b> ${cur} ${escHtml(p.precoAtual)} · <b>Gatilho:</b> ${cur} ${escHtml(gat)} (máxima do candle anterior; entra no rompimento, sem esperar o fechamento${p.distRompPct != null ? `, +${escHtml(p.distRompPct)}%` : ''})`,
        vd
          ? `• <b>Repique:</b> ${escHtml(st.barrasCorrecao)} candles, devolveu ${escHtml(st.retracaoPct)}% da queda · fundo anterior em ${cur} ${escHtml(st.topo)} · topo do repique em ${cur} ${escHtml(st.fundoCorrecao)}${st.mm20 ? ` · MM20 em ${cur} ${escHtml(st.mm20)}` : ''}`
          : `• <b>Correção:</b> ${escHtml(st.barrasCorrecao)} candles, devolveu ${escHtml(st.retracaoPct)}% do impulso · topo em ${cur} ${escHtml(st.topo)} · fundo da correção em ${cur} ${escHtml(st.fundoCorrecao)}${st.mm20 ? ` · MM20 em ${cur} ${escHtml(st.mm20)}` : ''}`,
        `• <b>Plano se ${vd ? 'perder' : 'romper'}:</b> Stop em ${cur} ${escHtml(p.stop)} (${vd ? 'acima do topo do repique' : 'abaixo do fundo da correção'}) · Alvo 1 em ${cur} ${escHtml(p.alvo1)} (${vd ? 'fundo anterior' : 'topo anterior'}) · Alvo 2 em ${cur} ${escHtml(p.alvo2)}${p.rr ? ` (${escHtml(p.rr)} vezes o risco)` : ''}`,
        '',
        `<b>Leitura:</b> ${escHtml(p.explicacao || (vd ? 'Repique curto em tendência de baixa, aguardando retomada da queda.' : 'Correção curta em tendência de alta, aguardando retomada.'))}`,
        `• <b>Invalidação:</b> ${vd ? 'passar do topo do repique' : 'perder o fundo da correção'} antes do gatilho. Se o preço passar do gatilho e o alvo não pagar mais 2 vezes o risco, a entrada é descartada (atrasada).`,
        '',
        '<i>Setup armado (não é entrada ativa ainda) · Diário de Trader</i>'
      ].filter(Boolean).join('\n');
    }
    return [
      `<b>👀 Lista de Observação · ${mktTag} · ${escHtml(p.ticker)}</b>`,
      `<i>Atualizado em ${escHtml(dtEnt)} · Aguardando rompimento no pregão</i>`,
      '',
      `• <b>Preço atual:</b> ${cur} ${escHtml(p.precoAtual)} · <b>Gatilho de rompimento:</b> ${cur} ${escHtml(gat)}${p.distRompPct != null ? ` (+${escHtml(p.distRompPct)}%)` : ''}`,
      `• <b>Plano se romper:</b> Stop técnico em ${cur} ${escHtml(p.stop)} · Alvo 1 em ${cur} ${escHtml(p.alvo1)} · Alvo 2 em ${cur} ${escHtml(p.alvo2)}${p.rr ? ` (R/R ${escHtml(p.rr)}x)` : ''}`,
      '',
      `<b>Por que está no radar:</b> ${escHtml(p.explicacao || 'Ativo em tendência primária de alta se aproximando da resistência de 20 pregões.')}`,
      tec.sup20 && tec.res20 ? `• <b>Estrutura 1D:</b> suporte em ${cur} ${escHtml(tec.sup20)}, resistência em ${cur} ${escHtml(tec.res20)}${tec.mm20 ? `, MM20 em ${cur} ${escHtml(tec.mm20)}` : ''}.` : '',
      '',
      '<i>Observação técnica (não é entrada ativa ainda) · Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }

  if (tipo === 'entrada' && p.categoria === 'opcoes') {
    return [
      `<b>📌 Nova Operação Simulada · Opções · ${escHtml(p.ticker)}</b>`,
      `<i>Entrada registrada em ${escHtml(dtEnt)} (horário de Brasília)</i>`,
      '',
      `<b>Estrutura:</b> ${escHtml(p.estrutura || 'Trava Vertical (Risco Definido)')} · Venc. <b>${escHtml(p.vencimento || '—')}</b>`,
      p.codCompra && p.codVenda
        ? `• <b>Contratos Profit:</b> Compra <code>${escHtml(p.codCompra)}</code> (K ${cur} ${escHtml(p.strikeCompra)}) / Venda <code>${escHtml(p.codVenda)}</code> (K ${cur} ${escHtml(p.strikeVenda)})`
        : `• <b>Strikes:</b> Compra K ${cur} ${escHtml(p.strikeCompra)} / Venda K ${cur} ${escHtml(p.strikeVenda)}`,
      `• <b>Débito (Risco Máx.):</b> ${cur} ${escHtml(p.riscoMax)} · <b>Ganho Máx.:</b> ${cur} ${escHtml(p.ganhoMax)} · <b>Payoff:</b> ${escHtml(p.payoff)}x`,
      `• <b>Breakeven:</b> ${cur} ${escHtml(p.breakeven)}${p.ivCompra ? ` · <b>IV:</b> ${escHtml(p.ivCompra)}%` : ''}`,
      '',
      `<b>Leitura Técnica &amp; Tese:</b> ${escHtml(p.explicacao || p.tese || 'Confluência quantitativa com risco máximo travado na montagem.')}`,
      tec.sup20 && tec.res20 ? `• <b>Referências no gráfico 1D:</b> suporte recente em ${cur} ${escHtml(tec.sup20)} e resistência em ${cur} ${escHtml(tec.res20)}${tec.mm20 ? ` · MM20 em ${cur} ${escHtml(tec.mm20)}` : ''}.` : '',
      p.regime ? `<i>Regime de mercado: ${escHtml(p.regime)}</i>` : '',
      '',
      '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }

  if (tipo === 'entrada') {
    const vd = p.dir === 'sell';
    return [
      `<b>${vd ? '📉 Nova Operação Simulada · Venda' : '📈 Nova Operação Simulada'} · Swing Trade (${mktTag}) · ${escHtml(p.ticker)}</b>`,
      `<i>Entrada executada em ${escHtml(dtEnt)} (horário de Brasília)</i>`,
      '',
      `• <b>Entrada:</b> ${cur} ${escHtml(p.entrada)}`,
      `• <b>Stop técnico:</b> ${cur} ${escHtml(p.stop)}${tec.distStopPct ? ` (${vd ? '+' : '-'}${escHtml(tec.distStopPct)}%${tec.stopEmAtrs ? ` · ${escHtml(tec.stopEmAtrs)}× ATR14` : ''})` : ''}`,
      `• <b>Alvo 1 (parcial):</b> ${cur} ${escHtml(p.alvo1)}${tec.distAlvo1Pct ? ` (${vd ? '-' : '+'}${escHtml(tec.distAlvo1Pct)}%)` : ''} · <b>Alvo 2 (final):</b> ${cur} ${escHtml(p.alvo2)}${tec.distAlvo2Pct ? ` (${vd ? '-' : '+'}${escHtml(tec.distAlvo2Pct)}%)` : ''} · <b>R/R:</b> ${escHtml(p.rr)}x`,
      '',
      `<b>Leitura Técnica (1D):</b> ${escHtml(p.explicacao || 'Tendência primária de alta alinhada com momentum comprador.')}`,
      p.setup && p.setup.tipo === 'pullback' ? (vd
        ? `• <b>Setup:</b> pullback de venda, repique de ${escHtml(p.setup.barrasCorrecao)} candles (${escHtml(p.setup.retracaoPct)}% da queda); entrada na perda da mínima do candle anterior (${cur} ${escHtml(p.gatilho ?? p.entrada)}); stop acima do topo do repique (${cur} ${escHtml(p.setup.fundoCorrecao)}).`
        : `• <b>Setup:</b> pullback de ${escHtml(p.setup.barrasCorrecao)} candles (${escHtml(p.setup.retracaoPct)}% do impulso); entrada no rompimento da máxima do candle anterior (${cur} ${escHtml(p.gatilho ?? p.entrada)}); stop abaixo do fundo da correção (${cur} ${escHtml(p.setup.fundoCorrecao)}).`) : '',
      tec.sup20 && tec.res20 ? `• <b>Estrutura do gráfico:</b> suporte de 20 pregões em ${cur} ${escHtml(tec.sup20)}, resistência em ${cur} ${escHtml(tec.res20)}${tec.mm20 ? `, MM20 em ${cur} ${escHtml(tec.mm20)}` : ''}${tec.volRel ? ` e volume ${escHtml(tec.volRel)}x a média` : ''}.` : '',
      `• <b>Gestão:</b> realização parcial no Alvo 1 trazendo o stop para o ponto de entrada; invalidação imediata se ${vd ? 'passar de' : 'perder'} ${cur} ${escHtml(p.stop)}.`,
      '',
      '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
    ].filter(Boolean).join('\n');
  }

  const ok = Number(p.resultadoR ?? p.retornoPct ?? 0) >= 0;
  const dtSai = fmtDataBr(p.encerradaEm);
  return [
    `<b>${ok ? '✅' : '🛑'} Encerramento Simulado · ${escHtml(p.categoria === 'opcoes' ? 'Opções' : 'Swing Trade')} · ${escHtml(p.ticker)}</b>`,
    `<i>Entrada: ${escHtml(dtEnt)} → Saída: ${escHtml(dtSai)}${p.duracaoDias != null ? ` (${escHtml(p.duracaoDias)}d)` : ''}</i>`,
    '',
    `• <b>Motivo:</b> ${escHtml(p.motivo || 'Encerramento')}`,
    p.entrada != null && p.saida != null ? `• <b>Preços:</b> ${cur} ${escHtml(p.entrada)} → ${cur} ${escHtml(p.saida)}` : '',
    `• <b>Resultado:</b> ${p.resultadoR != null ? `${Number(p.resultadoR) >= 0 ? '+' : ''}${escHtml(p.resultadoR)}R` : ''}${p.retornoPct != null ? ` (${Number(p.retornoPct) >= 0 ? '+' : ''}${escHtml(p.retornoPct)}%)` : ''}`,
    '',
    ok
      ? '<b>Leitura do encerramento:</b> O ativo respeitou a estrutura de tendência e entregou a assimetria planejada.'
      : '<b>Autópsia — o que pode ter dado errado:</b> O ativo perdeu tração compradora ou sofreu pressão do fluxo/regime contra a tese, perdendo o nível técnico de proteção. O stop cumpriu o papel de travar o prejuízo e proteger o capital.',
    '',
    '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
  ].filter(Boolean).join('\n');
}

async function redigirNotaIA(env, tipo, payload) {
  // Rebalanceamento usa SEMPRE texto determinístico para garantir 0% de alucinação de tickers/preços
  if (tipo === 'rebalanceamento') return textoRebalanceamentoDeterministico(payload);
  if (!env.AI || typeof env.AI.run !== 'function') return null;

  const sistema = [
    'Você é um Analista Técnico Sênior (CNPI-T) e Gestor Quantitativo escrevendo uma nota de operação para clientes no Telegram.',
    'Escreva em português impecável, fluido, técnico e natural — NUNCA use frases rasas como "está em uma boa situação", "vamos monitorar e ajustar se necessário".',
    'REGRAS INEGOCIÁVEIS:',
    '1. ZERO INVENÇÃO: cite APENAS tickers, preços, datas, suportes, resistências, ATR, MM20, MM200, RSI e volumes presentes no JSON. Jamais mencione outro ativo que não esteja no JSON.',
    '2. Se for OBSERVAÇÃO: deixe 100% claro que NÃO é entrada ativa ainda. Se payload.setup.tipo for "pullback", explique: correção (barrasCorrecao candles, retracaoPct% do impulso, topo e fundoCorrecao), que a entrada acontece no instante em que o preço romper o gatilho (máxima do candle anterior), sem esperar o fechamento do candle, o stop abaixo do fundo da correção, alvo 1 no topo anterior e alvo 2 com pelo menos 2 vezes o risco. Caso contrário, explique o ponto de rompimento a observar e o plano de stop/alvos.',
    '3. Se for ENTRADA (Swing Trade ou Opções): estruture em blocos claros:',
    '   - Título em negrito + linha em itálico com a data/hora exata da entrada.',
    '   - <b>Leitura Técnica do Gráfico (1D):</b> posição vs MM200 e MM20, momentum/RSI, volume relativo (se presente), suporte recente (sup20) e resistência (res20). Se payload.setup.tipo for "pullback", descreva a correção (candles, % do impulso, topo, fundoCorrecao) e diga que a entrada foi o rompimento da máxima do último candle da correção (gatilho).',
    '   - Nunca use a notação "R" ou "R-múltiplo"; escreva "vezes o risco".',
    '   - <b>Por que o Stop e os Alvos estão aí:</b> no pullback, o stop fica logo abaixo do fundo da correção, o Alvo 1 é o topo anterior e o Alvo 2 a projeção do impulso; nos demais, justifique o stop pela distância em % e em múltiplos de ATR(14) abaixo do suporte. Explique o plano de parcial no Alvo 1 + condução até Alvo 2. Se for Opções/Trava, deixe claro que é risco definido, contratos/strikes, débito, breakeven e payoff.',
    '   - <b>Filtro Fundamentalista &amp; Regime:</b> conecte Saúde/5 e o regime atual de mercado.',
    '4. Se for SAÍDA: traga datas exatas, duração, resultado em % e R. Se foi STOP/PREJUÍZO, faça uma autópsia técnica honesta do que pode ter falhado.',
    '5. Formatação: use apenas Telegram HTML simples (<b>, <i>, <code>). NUNCA use Markdown (** ou #). Entre 750 e 1.850 caracteres.',
    '6. Termine com: <i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>.'
  ].join('\n');

  const pedido = [
    `Tipo do evento: ${tipo}`,
    `Data/hora formatada (Brasília): ${fmtDataBr(payload.criadaEm || payload.data)}`,
    payload.encerradaEm ? `Data/hora de saída: ${fmtDataBr(payload.encerradaEm)}` : '',
    `Dados exatos (JSON):\n${JSON.stringify(payload).slice(0, 3400)}`
  ].filter(Boolean).join('\n');

  try {
    const out = await Promise.race([
      env.AI.run(MODELO, { messages: [{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max_tokens: 900, temperature: 0.2 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))
    ]);
    let txt = typeof out === 'string' ? out : (out?.response || out?.result?.response || out?.choices?.[0]?.message?.content || '');
    txt = String(txt || '').trim();
    if (txt.length < 100) return null;
    txt = txt
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/<(?!\/?(?:b|i|code)\b)[^>]+>/gi, '')
      .slice(0, 3900);
    // Trava anti-alucinação: se inventou qualquer ticker fora do payload, descarta e usa fallback determinístico
    if (contemTickerInventado(txt, payload)) return null;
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

    const tipo = ['entrada', 'saida', 'rebalanceamento', 'observacao'].includes(body?.tipo) ? body.tipo : 'entrada';
    const payload = body?.payload && typeof body.payload === 'object' ? body.payload : {};
    const html = (await redigirNotaIA(env, tipo, payload)) || textoFallback(tipo, payload);

    let photoMsgId = null;
    if (path === '/v1/telegram/foto' && body?.pngBase64 && String(body.pngBase64).length < 4_000_000) {
      const fname = String(body?.filename || `grafico-${payload.ticker || 'ativo'}.png`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const shortCap = String(body?.caption || `<b>📊 ${escHtml(payload.ticker || '')}</b>`).slice(0, 950);
      photoMsgId = await enviarFotoTelegram(token, chatId, fname, shortCap, String(body.pngBase64));
    }

    const msgId = await enviarMensagemTelegram(token, chatId, html);
    if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo, msgId, photoMsgId }), { expirationTtl: KV_TTL }).catch(() => {});
    return E({ ok: true, msgId, photoMsgId, id }, req, env, 200, 'no-store');
  } catch (err) {
    return E({ ok: false, erro: String(err?.message || err).slice(0, 180) }, req, env, 502, 'no-store');
  }
}
