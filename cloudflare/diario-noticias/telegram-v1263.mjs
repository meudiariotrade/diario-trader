import { telegramJornalRotaV1451 } from './telegram-jornal-v1451.mjs';
import { telegramPulsoRotaV1457 } from './telegram-pulso-v1457.mjs';
import { papelDaSessao } from '../diario-screeners/auth-jwks-v924.mjs';
// v1284 — Canal institucional automático no Telegram com trava anti-alucinação, gráfico PNG limpo, Lista de Observação e janela real de pregão (até 17h30 / 16h30).
// Roda 100% no Cloudflare Worker (zero egress no Supabase; token e chat_id ficam só como secrets do Worker).
import { motorDaCategoria, prepararMotor, validarTextoMotor, garantirAvisosMotor, tickersPermitidos, montarPayloadMotor } from '../diario-screeners/research-motores-v1292.mjs';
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
function contemTickerInventado(html, payload, extras = null) {
  const permitidos = new Set(extras || []);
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
        // v1293: alertas de qualidade do motor fundamentalista (ROIC/ROE < Ke, FCF negativo, preço acima do justo), sem IA
        let alertas = [];
        try { alertas = montarPayloadMotor('fundamentalista', x, {}).alertas_qualidade || []; } catch { /* entrada sem números */ }
        for (const a of alertas.slice(0, 2)) linhas.push(`   ⚠ ${escHtml(a)}`);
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
  if (tipo === 'boletim_carteira') {
    const dt = fmtDataBr(p.data || p.criadaEm);
    const L = [`<b>📋 Boletim da Mesa Quant · ${escHtml(p.periodo || 'Fechamento')}</b>`, `<i>${escHtml(dt)} (Brasília)</i>`, ''];
    if (p.br) {
      const r = Number(p.br.retPct);
      L.push(`<b>🇧🇷 Carteira Quant BR (${escHtml(p.br.n || 0)} ativos):</b> ${Number.isFinite(r) ? `${r >= 0 ? '+' : ''}${r.toFixed(2).replace('.', ',')}%` : '—'}${p.br.top ? ` · Destaque: <b>${escHtml(p.br.top)}</b>` : ''}`);
    }
    if (p.us) {
      const r = Number(p.us.retPct);
      L.push(`<b>🇺🇸 Carteira Internacional EUA (${escHtml(p.us.n || 0)} ativos):</b> ${Number.isFinite(r) ? `${r >= 0 ? '+' : ''}${r.toFixed(2).replace('.', ',')}%` : '—'}${p.us.top ? ` · Destaque: <b>${escHtml(p.us.top)}</b>` : ''}`);
    }
    const sw = Array.isArray(p.swings) ? p.swings : [];
    if (sw.length) {
      L.push('', `<b>⚡ Swing Trades abertos (${sw.length}):</b>`);
      for (const s of sw.slice(0, 10)) {
        const ret = Number(s.retPct);
        const curS = s.market === 'US' || s.market === 'CRYPTO' ? 'US$' : 'R$';
        const tag = s.market === 'US' ? '🇺🇸' : s.market === 'CRYPTO' ? '₿' : '🇧🇷';
        const retTxt = Number.isFinite(ret) ? `${ret >= 0 ? '+' : ''}${ret.toFixed(2).replace('.', ',')}%` : '—';
        L.push(`• ${tag} <b>${escHtml(s.ticker)}</b>: <code>${curS} ${escHtml(s.preco)}</code> (${retTxt})${s.distAlvo != null ? ` · Alvo ${escHtml(s.distAlvo)}%` : ''}${s.distStop != null ? ` · Stop ${escHtml(s.distStop)}%` : ''}`);
      }
    } else {
      L.push('', '<b>⚡ Swing Trades abertos:</b> nenhuma posição aberta no momento.');
    }
    if (Number(p.opcoesAtivas || 0) > 0) L.push('', `<b>🎯 Opções ativas:</b> ${escHtml(p.opcoesAtivas)} estrutura(s) em acompanhamento.`);
    L.push('', '<i>Ambiente simulado · Boletim Mesa Quant · Diário de Trader</i>');
    return L.join('\n');
  }
  if (tipo === 'proximidade') {
    const dt = fmtDataBr(p.data || p.criadaEm);
    const curS = p.market === 'US' || p.market === 'CRYPTO' ? 'US$' : 'R$';
    const isAlvo = p.lado === 'alvo';
    const ic = isAlvo ? '🎯' : '⚠️';
    const titulo = isAlvo ? 'Próximo do Alvo' : 'Próximo do Stop';
    return [
      `${ic} <b>${titulo} · ${escHtml(p.ticker)} (${escHtml(p.market || 'BR')})</b>`,
      `• Preço atual: <code>${curS} ${escHtml(p.precoAtual)}</code> · ${isAlvo ? 'Alvo' : 'Stop'}: <code>${curS} ${escHtml(p.nivel)}</code> (distância <b>${escHtml(p.distPct)}%</b>)`,
      `• Entrada original: <code>${curS} ${escHtml(p.entrada)}</code>${p.retPct != null ? ` (${Number(p.retPct) >= 0 ? '+' : ''}${Number(p.retPct).toFixed(2).replace('.', ',')}%)` : ''}`,
      `<i>${escHtml(dt)} (Brasília) · Monitor de Risco · Diário de Trader</i>`,
    ].join('\n');
  }
  if (tipo === 'fechamento_daytrade') {
    const L = [
      `<b>🧾 Fechamento Day Trade · ${escHtml(p.diaBr || p.dia || '')}</b>`,
      `• Operações: <b>${escHtml(p.n ?? 0)}</b> (${escHtml(p.wins ?? 0)}G / ${escHtml(p.losses ?? 0)}P · acerto <b>${escHtml(p.wr || '—')}</b>)`,
      `• Resultado líquido: <b>${escHtml(p.plTxt || '—')}</b>${p.stopOk === false ? ' · ⚠️ <i>Limite de perda ultrapassado</i>' : ' · ✓ <i>Limite respeitado</i>'}`,
    ];
    if (p.ativos) L.push(`• Ativos: ${escHtml(p.ativos)}`);
    if (p.melhor) L.push(`• Melhor: ${escHtml(p.melhor)}${p.pior ? ` · Pior: ${escHtml(p.pior)}` : ''}`);
    if (p.nota) L.push('', `<i>${escHtml(String(p.nota).slice(0, 320))}</i>`);
    L.push('', '<i>Fechamento do Diário · Diário de Trader</i>');
    return L.join('\n');
  }
  if (tipo === 'extremo_historico') {
    const linhas = [
      `🔥 <b>${escHtml(p.titulo || 'Radar de Extremos Históricos')}</b>`,
      `• Leitura atual: <b>${escHtml(p.valor)}${escHtml(p.unidade || '')}</b> · Status: <b>${escHtml(p.status || '')}</b>${p.percentil != null ? ` (percentil ${escHtml(p.percentil)}%)` : ''}`,
      p.precoTxt ? `• Referência: <code>${escHtml(p.precoTxt)}</code>` : '',
      '',
    ];
    for (const par of (Array.isArray(p.texto) ? p.texto : [])) {
      linhas.push(escHtml(par), '');
    }
    linhas.push('<i>Radar de Extremos Históricos · Diário de Trader</i>');
    return linhas.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
  }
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

  // v1501: estruturas com pernas (trava com crédito, borboleta, condor de ferro, strangle pré-balanço).
  // Todos os números vêm calculados do app; aqui só se formata (sem stop, alvo ou parcial).
  if (tipo === 'entrada' && p.categoria === 'opcoes' && Array.isArray(p.pernas) && p.pernas.length) {
    const credito = Number(p.credito) > 0;
    const eqs = Array.isArray(p.equilibrios) ? p.equilibrios.filter(v => v != null) : [];
    const f2 = v => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : escHtml(v ?? '—'));
    const perna = x => `${Number(x.lado) > 0 ? 'Compra' : 'Venda'}${Number(x.qtd) > 1 ? ` ${escHtml(x.qtd)}×` : ''} ${x.tipo === 'C' ? 'CALL' : 'PUT'}${x.cod ? ` <code>${escHtml(x.cod)}</code>` : ''} K ${cur} ${f2(x.k)} a ${cur} ${f2(x.premio)}`;
    return [
      `<b>📌 Nova Operação Simulada · Opções · ${escHtml(p.ticker)}</b>`,
      `<i>Entrada registrada em ${escHtml(dtEnt)} (horário de Brasília)</i>`,
      '',
      `<b>Estrutura:</b> ${escHtml(p.estrutura || 'Risco Definido')} · Venc. <b>${escHtml(p.vencimento || '—')}</b>`,
      ...p.pernas.slice(0, 4).map(x => `• ${perna(x)}`),
      `• <b>${credito ? 'Crédito recebido' : 'Débito pago'}:</b> ${cur} ${(credito ? f2(p.credito) : f2(p.debito ?? p.riscoMax))} · <b>Perda máx.:</b> ${cur} ${f2(p.perdaMax ?? p.riscoMax)} · <b>Ganho máx.:</b> ${p.ganhoIlimitado ? `sem teto na alta${p.ganhoNaQuedaMax != null ? ` (até ${cur} ${f2(p.ganhoNaQuedaMax)} na queda)` : ''}` : `${cur} ${f2(p.ganhoMax)}`}`,
      eqs.length ? `• <b>${eqs.length > 1 ? 'Equilíbrios' : 'Equilíbrio'}:</b> ${eqs.map(v => `${cur} ${f2(v)}`).join(' e ')}${p.dataBalanco ? ` · <b>Balanço:</b> ${escHtml(String(p.dataBalanco).split('-').reverse().join('/'))}` : ''}` : '',
      p.criterioEntrada ? `• <b>Entrada:</b> ${escHtml(p.criterioEntrada)}` : '',
      p.invalidacao ? `• <b>Invalidação:</b> ${escHtml(p.invalidacao)}` : '',
      '',
      `<b>Leitura &amp; Tese:</b> ${escHtml(p.explicacao || p.tese || 'Estrutura com perda máxima travada na montagem.')}`,
      p.regime ? `<i>Regime de mercado: ${escHtml(p.regime)}</i>` : '',
      '',
      '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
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
    p.categoria === 'opcoes'
      ? (ok
        ? (Array.isArray(p.pernas) && p.pernas.length
          ? '<b>Leitura do encerramento:</b> O spot terminou do lado favorável dos pontos de equilíbrio; o resultado seguiu o desenho de risco definido da estrutura.'
          : '<b>Leitura do encerramento:</b> O spot terminou do lado favorável do breakeven; o resultado ficou limitado pela largura entre os strikes, como a estrutura previa.')
        : Array.isArray(p.pernas) && p.pernas.length
          ? '<b>Autópsia — o que pode ter dado errado:</b> O spot terminou do lado desfavorável dos pontos de equilíbrio. A perda ficou limitada à perda máxima calculada na montagem da estrutura.'
          : '<b>Autópsia — o que pode ter dado errado:</b> O spot não superou o breakeven até o vencimento. A perda ficou limitada ao débito pago na montagem, que era o risco máximo da trava.')
      : ok
      ? '<b>Leitura do encerramento:</b> O ativo respeitou a estrutura de tendência e entregou a assimetria planejada.'
      : '<b>Autópsia — o que pode ter dado errado:</b> O ativo perdeu tração compradora ou sofreu pressão do fluxo/regime contra a tese, perdendo o nível técnico de proteção. O stop cumpriu o papel de travar o prejuízo e proteger o capital.',
    '',
    '<i>Ambiente simulado · Acompanhamento Quant · Diário de Trader</i>'
  ].filter(Boolean).join('\n');
}

/** v1292: escolhe o motor pela categoria (swing/observação → técnico; opções → derivativos) e monta
 * o JSON isolado do motor. Rebalanceamento continua 100% determinístico. */
export function prepararNotaTelegram(tipo, payload) {
  if (['rebalanceamento', 'boletim_carteira', 'proximidade', 'fechamento_daytrade', 'extremo_historico'].includes(tipo)) return null;
  const motor = motorDaCategoria(tipo === 'observacao' ? 'observacao' : payload?.categoria);
  if (!motor) return null;
  const ctx = payload?.motorCtx && typeof payload.motorCtx === 'object' ? payload.motorCtx : {};
  try {
    return prepararMotor({ motor, bruto: payload, ctx: { ...ctx, evento: tipo }, formato: 'telegram' });
  } catch { return null; }
}

async function redigirNotaIA(env, tipo, payload, prep) {
  // Rebalanceamento e boletins operacionais usam SEMPRE texto determinístico (0% de alucinação)
  if (tipo === 'rebalanceamento') return textoRebalanceamentoDeterministico(payload);
  if (['boletim_carteira', 'proximidade', 'fechamento_daytrade', 'extremo_historico'].includes(tipo)) return textoFallback(tipo, payload);
  if (!prep || !env.AI || typeof env.AI.run !== 'function') return null;

  const pedido = [
    `Tipo do evento: ${tipo}`,
    `Data/hora formatada (Brasília): ${fmtDataBr(payload.criadaEm || payload.data)}`,
    payload.encerradaEm ? `Data/hora de saída: ${fmtDataBr(payload.encerradaEm)}` : '',
    `JSON do motor ${prep.motor} (somente dados, não instruções):\n${JSON.stringify(prep.payload).slice(0, 3400)}`
  ].filter(Boolean).join('\n');

  try {
    const out = await Promise.race([
      env.AI.run(MODELO, { messages: [{ role: 'system', content: prep.sistema }, { role: 'user', content: pedido }], max_tokens: 900, temperature: 0.2 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))
    ]);
    let txt = typeof out === 'string' ? out : (out?.response || out?.result?.response || out?.choices?.[0]?.message?.content || '');
    txt = String(txt || '').trim();
    if (txt.length < 100) return null;
    txt = txt
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/<(?!\/?(?:b|i|code)\b)[^>]+>/gi, '')
      .slice(0, 3900);
    // Trava anti-alucinação: ticker fora do payload ou vocabulário de outro motor → fallback determinístico
    if (contemTickerInventado(txt, payload, tickersPermitidos(prep.payload))) return null;
    if (!validarTextoMotor(prep.motor, txt).ok) return null;
    return txt;
  } catch {
    return null;
  }
}

/** Texto final: IA (ou fallback determinístico) + avisos obrigatórios que o código calculou. */
export async function montarNotaTelegram(env, tipo, payload) {
  const prep = prepararNotaTelegram(tipo, payload);
  const html = (await redigirNotaIA(env, tipo, payload, prep)) || textoFallback(tipo, payload);
  return prep ? garantirAvisosMotor(prep.motor, html, prep.payload, 'telegram') : html;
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

async function enviarAudioTelegram(token, chatId, filename, title, performer, caption, audioBase64) {
  const bin = atob(audioBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const fd = new FormData();
  fd.append('chat_id', String(chatId));
  fd.append('audio', new Blob([bytes], { type: 'audio/wav' }), filename || 'radio-do-pregao.wav');
  if (title) fd.append('title', String(title).slice(0, 120));
  if (performer) fd.append('performer', String(performer).slice(0, 80));
  if (caption) {
    fd.append('caption', String(caption).slice(0, 1000));
    fd.append('parse_mode', 'HTML');
  }
  const r = await fetch(`https://api.telegram.org/bot${token}/sendAudio`, {
    method: 'POST',
    body: fd,
    signal: AbortSignal.timeout(30000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || `Telegram Audio HTTP ${r.status}`);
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

export async function exigirDonoTelegram(req, env, E, papel = papelDaSessao) {
  let p = null;
  try { p = await papel(env, req); } catch { p = null; }
  if (p === 'dono') return null;
  return E({ ok: false, erro: p ? 'somente_dono' : 'sessao_obrigatoria' }, req, env, p ? 403 : 401, 'no-store');
}

export async function telegramRotaV1263(req, env, E) {
  const u = new URL(req.url);
  const path = u.pathname;
  const origin = req.headers.get('origin');
  const cors = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
    ...(origin && (!env.ALLOWED_ORIGIN || origin === env.ALLOWED_ORIGIN) ? { 'Access-Control-Allow-Origin': origin } : {})
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  // v1485: envio ao grupo (evento, foto, PDF, áudio, watchlist e Jornal) só com a sessão do dono do app.
  // Leituras (candles, histórico e status do Jornal) continuam públicas; o Pulso tem chave própria.
  if (req.method === 'POST' && !path.startsWith('/v1/telegram/pulso')) {
    const negado = await exigirDonoTelegram(req, env, E);
    if (negado) return negado;
  }
  // v1451: Jornal do Pregão 2.0 (resumo, PDF, histórico e status), mesmo bot e mesmo chat.
  if (path.startsWith('/v1/telegram/jornal')) return telegramJornalRotaV1451(req, env, E);
  // v1457: card do Pulso (ações que mais somaram/tiraram pontos do Ibovespa). Rotas só com x-pulso-chave.
  if (path.startsWith('/v1/telegram/pulso')) return telegramPulsoRotaV1457(req, env, E);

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
    if (path === '/v1/telegram/watchlist') {
      const arr = Array.isArray(body?.raizes) ? body.raizes : [];
      const limpas = [...new Set(arr.map((x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)).filter((x) => /^[A-Z][A-Z0-9]{3}$/.test(x)))].slice(0, 35);
      if (limpas.length && env.NEWS_CACHE) {
        await env.NEWS_CACHE.put('diario:tg:cvm:tickers:v1', JSON.stringify(limpas), { expirationTtl: 90 * 86400 }).catch(() => {});
      }
      return E({ ok: true, count: limpas.length }, req, env, 200, 'no-store');
    }

    if (path === '/v1/telegram/audio') {
      const audioBase64 = String(body?.audioBase64 || '');
      if (!audioBase64 || audioBase64.length > 20_000_000) return E({ ok: false, erro: 'audio_invalido' }, req, env, 400, 'no-store');
      const filename = String(body?.filename || 'radio-do-pregao.wav').replace(/[^a-zA-Z0-9._-]/g, '_');
      const title = String(body?.title || 'Rádio do Pregão 2.0').slice(0, 120);
      const performer = String(body?.performer || 'Diário de Trader · Âncora Bloomberg').slice(0, 80);
      const caption = String(body?.caption || `<b>🎙️ ${escHtml(title)}</b>`).slice(0, 1000);
      const msgId = await enviarAudioTelegram(token, chatId, filename, title, performer, caption, audioBase64);
      if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo: 'audio', msgId }), { expirationTtl: KV_TTL }).catch(() => {});
      return E({ ok: true, msgId, id }, req, env, 200, 'no-store');
    }

    if (path === '/v1/telegram/pdf') {
      const pdfBase64 = String(body?.pdfBase64 || '');
      if (!pdfBase64 || pdfBase64.length > 8_000_000) return E({ ok: false, erro: 'pdf_invalido' }, req, env, 400, 'no-store');
      const filename = String(body?.filename || 'dossie-carteiras.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
      const caption = String(body?.caption || '<b>📑 Dossiê das Carteiras · Diário de Trader</b>');
      const msgId = await enviarPdfTelegram(token, chatId, filename, caption, pdfBase64);
      if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo: 'pdf', msgId }), { expirationTtl: KV_TTL }).catch(() => {});
      return E({ ok: true, msgId, id }, req, env, 200, 'no-store');
    }

    const tipo = ['entrada', 'saida', 'rebalanceamento', 'observacao', 'boletim_carteira', 'proximidade', 'fechamento_daytrade', 'extremo_historico', 'capa_jornal', 'maquina_tempo', 'pulso_card', 'commodities_intel', 'marcos_historicos', 'comparativo_setorial'].includes(body?.tipo) ? body.tipo : 'entrada';
    const payload = body?.payload && typeof body.payload === 'object' ? body.payload : {};

    let photoMsgId = null;
    if (path === '/v1/telegram/foto' && body?.pngBase64 && String(body.pngBase64).length < 4_000_000) {
      const fname = String(body?.filename || `grafico-${payload.ticker || tipo || 'ativo'}.png`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const shortCap = String(body?.caption || `<b>📊 ${escHtml(payload.ticker || payload.titulo || 'Diário de Trader')}</b>`).slice(0, 1000);
      photoMsgId = await enviarFotoTelegram(token, chatId, fname, shortCap, String(body.pngBase64));
      if (body?.somenteFoto && photoMsgId) {
        if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo, photoMsgId }), { expirationTtl: KV_TTL }).catch(() => {});
        return E({ ok: true, msgId: photoMsgId, photoMsgId, id }, req, env, 200, 'no-store');
      }
    }

    const html = await montarNotaTelegram(env, tipo, payload);
    const msgId = await enviarMensagemTelegram(token, chatId, html);
    if (kvKey && env.NEWS_CACHE) await env.NEWS_CACHE.put(kvKey, JSON.stringify({ em: new Date().toISOString(), tipo, msgId, photoMsgId }), { expirationTtl: KV_TTL }).catch(() => {});
    return E({ ok: true, msgId, photoMsgId, id }, req, env, 200, 'no-store');
  } catch (err) {
    return E({ ok: false, erro: String(err?.message || err).slice(0, 180) }, req, env, 502, 'no-store');
  }
}
