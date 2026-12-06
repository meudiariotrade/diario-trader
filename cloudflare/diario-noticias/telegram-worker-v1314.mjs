/**
 * v1314 — Bom Dia, Fechamento e Revista do Fim de Semana no Telegram montados pelo próprio Worker.
 *
 * Antes (v1298) o cron lia a edição pronta no Supabase (analise_cache). As edições pararam de ser gravadas e o
 * Telegram ficava "aguardando" para sempre. Agora o texto sai do que o Worker já tem em cache (rotas públicas
 * /v1/mercado, /v1/juros, /v1/fluxo, /v1/agenda e /v1/mesa), chamadas por dentro, sem rede extra e sem Supabase.
 * Código monta o texto; só os títulos da mesa traduzidos do inglês vêm de IA (e o rodapé diz isso).
 */
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const lista = (v) => (Array.isArray(v) ? v : []);
const corta = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const diaSemSp = (ms) => DIAS[new Date(diaSp(ms) + 'T12:00:00Z').getUTCDay()];
function diaBr(dia) { const d = new Date(dia + 'T12:00:00Z'); return DIAS[d.getUTCDay()] + ' ' + dia.slice(8, 10) + '/' + dia.slice(5, 7); }

export const ROTAS_TG_V1314 = Object.freeze(['/v1/mercado', '/v1/juros', '/v1/fluxo', '/v1/agenda?semana=0', '/v1/agenda?semana=1', '/v1/mesa']);

/** Busca as rotas pelo próprio Worker (buscarLocal(rota) → Response). Falha de uma rota não derruba as outras. */
export async function coletarDadosTelegram(buscarLocal) {
  const out = {};
  await Promise.all(ROTAS_TG_V1314.map(async (r) => {
    try { const res = await buscarLocal(r); out[r] = res && res.ok ? await res.json() : null; } catch { out[r] = null; }
  }));
  return {
    mercado: out['/v1/mercado'], juros: out['/v1/juros'], fluxo: out['/v1/fluxo'],
    agenda: [...lista(out['/v1/agenda?semana=0']?.eventos), ...lista(out['/v1/agenda?semana=1']?.eventos)], mesa: out['/v1/mesa'],
  };
}

/* Cotações na ordem que a mesa lê de manhã. casas: dígitos; un: prefixo. */
const COTAS = [
  [/^CME_MINI:ES1!$/, 'S&P futuro', 0], [/^CME_MINI:NQ1!$/, 'Nasdaq futuro', 0], [/^SP:SPX$/, 'S&P 500', 0], [/^NASDAQ:IXIC$/, 'Nasdaq', 0],
  [/^AMEX:EWZ$/, 'EWZ (Brasil em NY)', 2, 'US$ '], [/^BMFBOVESPA:WIN1!$/, 'WIN', 0], [/^FX_IDC:USDBRL$/, 'Dólar', 4, 'R$ '], [/^BMFBOVESPA:WDO1!$/, 'WDO', 1],
  [/^TVC:DXY$/, 'DXY', 2], [/^TVC:US10Y$/, 'Treasury 10 anos', 3, '', '%'], [/^ICEEUR:BRN1!$/, 'Brent', 2, 'US$ '], [/^SGX:FEF2!$/, 'Minério (SGX)', 2, 'US$ '], [/^TVC:GOLD$/, 'Ouro', 0, 'US$ '],
];
export function linhasCotacoes(mercado, agora, max = 12) {
  const itens = lista(mercado?.mercados?.grupos).flatMap((g) => lista(g?.itens));
  const out = [];
  for (const [re, nome, c, pre = '', suf = ''] of COTAS) {
    const x = itens.find((i) => re.test(String(i?.s || '')));
    const px = Number(x?.px), d1 = Number(x?.d1);
    if (!(px > 0)) continue;
    const t = Date.parse(x.horarioPreco || x.priceAt || '');
    const quando = Number.isFinite(t) ? (diaSp(t) === diaSp(agora) ? horaSp(t) : diaSemSp(t) + ' ' + horaSp(t)) : '';
    out.push(`• ${esc(nome)}: <code>${pre}${nBr(px, c)}${suf}</code>${Number.isFinite(d1) ? ` (${sinal(d1)}%)` : ''}${quando ? ` <i>${esc(quando)}</i>` : ''}`);
    if (out.length >= max) break;
  }
  return out;
}

export function linhasJuros(j) {
  if (!j || typeof j !== 'object') return [];
  const L = [];
  const s = Number(j.selic?.v), i = Number(j.ipca12?.v);
  if (s > 0) L.push(`• Selic: <code>${nBr(s, 2)}%</code>${i > 0 ? ` · IPCA 12 meses: <code>${nBr(i, 2)}%</code> · juro real: <code>${nBr(((1 + s / 100) / (1 + i / 100) - 1) * 100, 2)}%</code>` : ''}`);
  const r = lista(j.copom_prob?.reunioes)[0];
  if (r && lista(r.cenarios).length) {
    const c = r.cenarios.map((x) => (x.mov_pb === 0 ? 'manter' : (x.mov_pb > 0 ? 'subir ' : 'cortar ') + Math.abs(x.mov_pb) + ' pb') + ' ' + x.prob + '%').join(' · ');
    L.push(`• Copom ${esc(r.nome)} (${r.decisao.slice(8, 10)}/${r.decisao.slice(5, 7)}): a curva de DI precifica ${esc(c)} <i>(taxa de mercado, não previsão)</i>`);
  }
  return L;
}

export function linhaFluxo(f) {
  const u = f?.ultimo, est = Number(u?.est);
  if (!u || !Number.isFinite(est)) return '';
  const mes = Number(f.mes);
  return `• Estrangeiro na B3 em ${esc(u.d.slice(8, 10) + '/' + u.d.slice(5, 7))}: <b>${est >= 0 ? 'entrada' : 'saída'} de R$ ${nBr(Math.abs(est) / 1e3, 2)} bi</b>${Number.isFinite(mes) ? ` · no mês: ${mes >= 0 ? '+' : '−'}R$ ${nBr(Math.abs(mes) / 1e3, 2)} bi` : ''}`;
}

/** Destaques da mesa (nota do código), em português; título traduzido pela IA quando a fonte é em inglês. */
export function linhasDestaques(mesa, agora, horas = 18, max = 5) {
  const ini = agora - horas * 36e5;
  return lista(mesa?.itens)
    .filter((x) => Date.parse(x?.ultima || x?.primeira || '') >= ini)
    .sort((a, b) => (Number(b.nota) || 0) - (Number(a.nota) || 0))
    .map((x) => ({ t: x.ia?.titulo_pt || x.titulo, nota: Number(x.nota) || 0, ia: !!x.ia?.titulo_pt }))
    .filter((x) => x.t && (x.ia || /[ãõçáéíóúâêô]/i.test(x.t)))
    .slice(0, max)
    .map((x) => `• ${esc(corta(x.t, 150))} <i>(nota ${x.nota})</i>`);
}

const TRAD = [[/^interest rate( decision)?$/i, 'Decisão de juros do Fed'], [/^fed interest rate decision$/i, 'Decisão de juros do Fed'], [/^non[- ]farm payrolls$/i, 'Payroll (vagas fora do agro)']];
const traduz = (t, p) => { if (p === 'US') for (const [re, pt] of TRAD) if (re.test(String(t).trim())) return pt; return t; };

/** Agenda BR/EUA de impacto ≥ 1 entre dois dias (Brasília, inclusive), agrupada por dia. Copom entra pela data oficial. */
export function linhasAgenda(eventos, de, ate, juros, max = 12) {
  const ev = lista(eventos).filter((e) => e?.em && Number(e.imp) >= 1 && /^(BR|US)$/.test(e.p))
    .map((e) => ({ dia: diaSp(Date.parse(e.em)), hora: horaSp(Date.parse(e.em)), p: e.p === 'BR' ? '🇧🇷' : '🇺🇸', t: traduz(e.t, e.p) }))
    .filter((e) => e.dia >= de && e.dia <= ate);
  const r = lista(juros?.copom_prob?.reunioes)[0];
  if (r?.decisao >= de && r.decisao <= ate && !ev.some((e) => /copom/i.test(e.t))) ev.push({ dia: r.decisao, hora: '18:30', p: '🇧🇷', t: 'Decisão do Copom (Selic)' });
  const vistos = new Set(), L = [];
  let diaAtual = '';
  for (const e of ev.sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora))) {
    const k = e.dia + e.t; if (vistos.has(k)) continue; vistos.add(k);
    if (L.length >= max) break;
    if (de !== ate && e.dia !== diaAtual) { L.push(`<u>${esc(diaBr(e.dia))}</u>`); diaAtual = e.dia; }
    L.push(`• <code>${esc(e.hora)}</code> ${e.p} ${esc(corta(e.t, 90))}`);
  }
  return L;
}

const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rodape = (agora) => `<i>Montado pelo código às ${esc(horaSp(agora))} (Brasília) com cotações atrasadas do TradingView, Selic/IPCA e curva de DI, fluxo da B3 e agenda econômica. Títulos de fontes em inglês traduzidos por IA. Informativo, sem recomendação de compra ou venda.</i>`;

/** tipo: 'bomdia' | 'fechamento' | 'fds'. dia: AAAA-MM-DD (Brasília). Retorna '' sem conteúdo mínimo. */
export function montarTelegramV1314(tipo, d, dia, agora = Date.now()) {
  const cot = linhasCotacoes(d?.mercado, agora);
  if (cot.length < 3) return '';
  const L = [];
  const ju = linhasJuros(d?.juros), fl = linhaFluxo(d?.fluxo);
  if (tipo === 'bomdia') {
    L.push(`☀️ <b>Bom Dia Mercado</b> · ${esc(diaBr(dia))}`, '', '<b>📈 Mercados</b>', ...cot);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    const de = linhasDestaques(d?.mesa, agora, 18);
    if (de.length) L.push('', '<b>🔎 Destaques da mesa</b>', ...de);
    const ag = linhasAgenda(d?.agenda, dia, dia, d?.juros);
    L.push('', '<b>🗓️ Agenda de hoje (BR e EUA)</b>', ...(ag.length ? ag : ['• Sem evento de impacto no Brasil e nos EUA hoje.']));
  } else if (tipo === 'fechamento') {
    L.push(`🔔 <b>Fechamento do Pregão</b> · ${esc(diaBr(dia))}`, '', '<b>📈 Como fechou</b>', ...cot);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    const de = linhasDestaques(d?.mesa, agora, 12);
    if (de.length) L.push('', '<b>🔎 O que mexeu hoje</b>', ...de);
    const am = somaDias(dia, new Date(dia + 'T12:00:00Z').getUTCDay() === 5 ? 3 : 1);
    const ag = linhasAgenda(d?.agenda, am, am, d?.juros, 8);
    if (ag.length) L.push('', `<b>🗓️ ${esc(diaBr(am))}</b>`, ...ag);
  } else if (tipo === 'fds') {
    const w = new Date(dia + 'T12:00:00Z').getUTCDay(), seg = somaDias(dia, w === 6 ? 2 : 1);
    L.push(`🗞️ <b>Revista do Fim de Semana</b> · ${esc(diaBr(dia))}`, '<i>Bolsas fechadas: o que ficou de sexta e o que vem na semana</i>', '', '<b>📈 Último fechamento</b>', ...cot);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    const de = linhasDestaques(d?.mesa, agora, 48, 6);
    if (de.length) L.push('', '<b>📰 No fim de semana</b>', ...de);
    if (lista(d?.global).length) L.push('', ...d.global);
    const ag = linhasAgenda(d?.agenda, seg, somaDias(seg, 4), d?.juros, 16);
    L.push('', '<b>🗓️ Agenda da semana (BR e EUA)</b>', ...(ag.length ? ag : ['• A agenda da semana ainda não foi publicada pela fonte.']));
  } else return '';
  L.push('', rodape(agora));
  return L.join('\n');
}
