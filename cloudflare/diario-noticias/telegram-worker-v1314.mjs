/**
 * v1314 — Bom Dia, Fechamento e Revista do Fim de Semana no Telegram montados pelo próprio Worker.
 *
 * Antes (v1298) o cron lia a edição pronta no Supabase (analise_cache). As edições pararam de ser gravadas e o
 * Telegram ficava "aguardando" para sempre. Agora o texto sai do que o Worker já tem em cache (rotas públicas
 * /v1/mercado, /v1/juros, /v1/fluxo, /v1/agenda e /v1/mesa), chamadas por dentro, sem rede extra e sem Supabase.
 * Código monta o texto; só os títulos da mesa traduzidos do inglês vêm de IA (e o rodapé diz isso).
 */
import { ADR_LISTA_PADRAO, extrairAdrsPreMercado, gerarBriefingEditorialBomDia, formatarBomDiaEditorialHtml } from './bom-dia-editorial-v1413.mjs';
import { blocosContexto, htmlBlocos } from './editorial-contexto-v1493.mjs';
import { formatarBomDiaPautaHtml } from './bom-dia-curto-v1791.mjs';
import { montarPauta, fatosDeCotacao } from './pauta-v1815.mjs';
export { ADR_LISTA_PADRAO, extrairAdrsPreMercado, gerarBriefingEditorialBomDia, formatarBomDiaEditorialHtml };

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

export const ROTA_ADRS_V1314 = '/v1/adrs?s=' + ADR_LISTA_PADRAO.join(',');
export const ROTAS_TG_V1314 = Object.freeze(['/v1/mercado', ROTA_ADRS_V1314, '/v1/juros', '/v1/fluxo', '/v1/agenda?semana=0', '/v1/agenda?semana=1', '/v1/mesa', '/v1/extremos']);

/** Busca as rotas pelo próprio Worker (buscarLocal(rota) → Response). Falha de uma rota não derruba as outras. */
export async function coletarDadosTelegram(buscarLocal) {
  const out = {};
  await Promise.all(ROTAS_TG_V1314.map(async (r) => {
    try { const res = await buscarLocal(r); out[r] = res && res.ok ? await res.json() : null; } catch { out[r] = null; }
  }));
  return {
    mercado: out['/v1/mercado'], adrs: out[ROTA_ADRS_V1314], juros: out['/v1/juros'], fluxo: out['/v1/fluxo'],
    agenda: [...lista(out['/v1/agenda?semana=0']?.eventos), ...lista(out['/v1/agenda?semana=1']?.eventos)], mesa: out['/v1/mesa'],
    extremos: out['/v1/extremos'],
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

/** v1815: linhas de cotação a partir da pauta única: o mesmo nome, número e estado do Bom Dia e do app.
 * Taxa (Treasury) vai em pontos-base; o que não é de hoje leva o dia e a hora. */
export function linhasCotacoesPauta(pauta, agora, max = 12) {
  const out = [];
  for (const f of fatosDeCotacao(pauta)) {
    if (!(Number(f.valor) > 0)) continue;
    const t = Date.parse(f.hora || '');
    const quando = Number.isFinite(t) ? (diaSp(t) === diaSp(agora) ? horaSp(t) : diaSemSp(t) + ' ' + horaSp(t)) : '';
    const v = f.variacao == null ? '' : f.unidade === 'pb' ? ` (${sinal(Number(f.variacao), 0)} pb)` : ` (${sinal(Number(f.variacao))}%)`;
    out.push(`• ${esc(f.nome)}: <code>${f.pre || ''}${nBr(f.valor, f.casas ?? 2)}${f.suf || ''}</code>${v}${quando ? ` <i>${esc(quando)}</i>` : ''}`);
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

const STOP = new Set(['para', 'com', 'sem', 'por', 'das', 'dos', 'que', 'uma', 'uns', 'mais', 'como', 'sobre', 'entre', 'apos', 'antes', 'pelo', 'pela', 'ante', 'hoje', 'ontem', 'mercado', 'mercados']);
function tokensTit(s) {
  return new Set(String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));
}
function titSimilar(a, b) {
  const ta = tokensTit(a), tb = tokensTit(b);
  if (!ta.size || !tb.size) return String(a || '').slice(0, 28).toLowerCase() === String(b || '').slice(0, 28).toLowerCase();
  let com = 0;
  for (const w of ta) if (tb.has(w)) com++;
  return com / Math.min(ta.size, tb.size) >= 0.55;
}

/** Destaques da mesa (nota do código), em português e sem manchetes repetidas. */
export function linhasDestaques(mesa, agora, horas = 18, max = 5) {
  const ini = agora - horas * 36e5;
  const cand = lista(mesa?.itens)
    .filter((x) => Date.parse(x?.ultima || x?.primeira || '') >= ini)
    .sort((a, b) => (Number(b.nota) || 0) - (Number(a.nota) || 0))
    .map((x) => ({ t: x.ia?.titulo_pt || x.titulo, nota: Number(x.nota) || 0, ia: !!x.ia?.titulo_pt }))
    .filter((x) => x.t && (x.ia || /[ãõçáéíóúâêô]/i.test(x.t)));
  const escolhidos = [];
  for (const x of cand) {
    if (escolhidos.length >= max) break;
    if (escolhidos.some((p) => titSimilar(p.t, x.t))) continue;
    escolhidos.push(x);
  }
  return escolhidos.map((x) => `• ${esc(corta(x.t, 150))}`);
}

/** Resumo compacto da Máquina do Tempo (Termômetros + Hoje × Passado) para o Telegram. */
export function linhasMaquinaTempo(extremos) {
  if (!extremos || typeof extremos !== 'object') return [];
  const L = [];
  const inds = lista(extremos.indices).filter((x) => x && Number.isFinite(Number(x.valor)));
  if (inds.length) {
    const resumo = inds.slice(0, 5).map((x) => {
      const n = String(x.categoria || x.titulo || x.id || '').replace(/ ·.*/, '').slice(0, 14);
      return `${esc(n)} <code>${nBr(Number(x.valor), 0)}</code>`;
    }).join(' · ');
    L.push(`• Termômetros: ${resumo}`);
  }
  const an = lista(extremos.maquina?.hojeVsPassado)[0];
  if (an && an.d) {
    const dep = an.depois || {};
    const m1 = [];
    if (Number.isFinite(Number(dep.ibov?.s4))) m1.push(`IBOV ${sinal(Number(dep.ibov.s4), 1)}%`);
    if (Number.isFinite(Number(dep.spx?.s4))) m1.push(`S&amp;P ${sinal(Number(dep.spx.s4), 1)}%`);
    if (Number.isFinite(Number(dep.brl?.s4))) m1.push(`Dólar ${sinal(Number(dep.brl.s4), 1)}%`);
    L.push(`• <b>Hoje × Passado</b>: semana mais parecida <b>${esc(an.d.slice(0, 7))}</b> · <code>${esc(an.sim)}%</code>${m1.length ? ` — 1 mês depois: ${m1.join(' · ')}` : ''}`);
  }
  return L;
}

const CAPA_BASE_URL = 'https://meudiariotrade.github.io/diario-trader/assets/capas/tg/';

/** Escolhe automaticamente a cena cinematográfica e legenda de capa para o Telegram (sem repetir títulos genéricos). */
export function escolherCapaTelegram(tipo, d, dia, agora = Date.now()) {
  const itens = lista(d?.mercado?.mercados?.grupos).flatMap((g) => lista(g?.itens));
  const find = (re) => itens.find((i) => re.test(String(i?.s || '')));
  // v1815: S&P, EWZ e dólar da legenda saem da pauta única (o mesmo número e estado do texto da edição).
  const P = new Map(lista(montarPauta(d, dia, agora)?.fatos).map((f) => [f.id, f]));
  const doFato = (f) => (f && Number(f.valor) > 0 ? { px: f.valor, d1: f.variacao, ehPreMercado: f.estado === 'pre' } : null);
  const sp = doFato(P.get('es')) || doFato(P.get('spx')), ewz = doFato(P.get('ewz')), dol = doFato(P.get('usdbrl')), btc = find(/^(BINANCE:BTCUSDT|CRYPTO:BTCUSD)$/);
  const topNoticia = lista(d?.mesa?.itens)
    .sort((a, b) => (Number(b?.nota) || 0) - (Number(a?.nota) || 0))
    .map((x) => String(x?.ia?.titulo_pt || x?.titulo || '').trim())
    .find((t) => t.length >= 14 && /[ãõçáéíóúâêô]/i.test(t)) || '';
  const txt = topNoticia.toLowerCase();
  let cena = 'bolsa-cautela';
  if (/petr[oó]le|brent|opep|petrobras/.test(txt)) cena = 'petroleo';
  else if (/min[eé]rio|vale|china|sider/.test(txt)) cena = 'minerio';
  else if (/bitcoin|cripto|btc/.test(txt)) cena = 'cripto';
  else if (/selic|copom|fed|fomc|juros|ipca|infla/.test(txt)) cena = 'juros';
  else if (/d[oó]lar|c[aâ]mbio|ptax/.test(txt)) cena = 'dolar';
  else if (/balan[cç]o|lucro|dividendo|resultado/.test(txt)) cena = 'balancos';
  else if (/wall street|s&p|nasdaq|payroll|cpi|eua/.test(txt)) cena = 'eua';
  else {
    const v = Number(ewz?.d1 ?? sp?.d1);
    if (Number.isFinite(v)) cena = v >= 0.5 ? 'bolsa-alta' : v <= -0.5 ? 'bolsa-baixa' : 'bolsa-cautela';
  }
  const rotuloEd = tipo === 'bomdia' ? '☀️ Bom Dia Mercado' : tipo === 'fechamento' ? '🔔 Fechamento do Pregão' : '🗞️ Revista do Fim de Semana';
  const an = lista(d?.extremos?.maquina?.hojeVsPassado)[0];
  const kpis = [
    sp?.px > 0 ? `S&P ${nBr(sp.px, 0)} (${sinal(sp.d1 || 0)}%)` : '',
    ewz?.px > 0 ? `EWZ US$ ${nBr(ewz.px, 2)} (${sinal(ewz.d1 || 0)}%${ewz.ehPreMercado ? ' pré' : ''})` : '',
    dol?.px > 0 ? `Dólar R$ ${nBr(dol.px, 4)} (${sinal(dol.d1 || 0)}%)` : '',
    !ewz?.px && btc?.px > 0 ? `BTC US$ ${nBr(btc.px, 0)} (${sinal(btc.d1 || 0)}%)` : '',
  ].filter(Boolean).join(' · ');
  const cap = [
    `${rotuloEd} · <b>${esc(diaBr(dia))}</b>`,
    topNoticia ? `\n<b>${esc(corta(topNoticia, 140))}</b>` : '',
    kpis ? `\n<code>${esc(kpis)}</code>` : '',
    an?.d ? `\n⏳ <i>Hoje × Passado: ${esc(an.d.slice(0, 7))} (${esc(an.sim)}%)</i>` : '',
  ].filter(Boolean).join('');
  return { cena, url: CAPA_BASE_URL + cena + '.jpg', caption: cap.slice(0, 980) };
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
const rodape = (agora) => `<i>Montado pelo código às ${esc(horaSp(agora))} (Brasília) com cotações atrasadas do TradingView, Selic/IPCA e curva de DI, fluxo da B3, Máquina do Tempo e agenda econômica. Títulos de fontes em inglês traduzidos por IA. Informativo, sem recomendação de compra ou venda.</i>`;

/** tipo: 'bomdia' | 'fechamento' | 'fds'. dia: AAAA-MM-DD (Brasília). Retorna '' sem conteúdo mínimo. */
export function montarTelegramV1314(tipo, d, dia, agora = Date.now()) {
  // v1815: as cotações das três edições saem da pauta única (nomes, números e estados iguais aos do app).
  const pauta = montarPauta(d, dia, agora);
  const cot = linhasCotacoesPauta(pauta, agora);
  if (cot.length < 3) return '';
  const L = [];
  const ju = linhasJuros(d?.juros), fl = linhaFluxo(d?.fluxo), mt = linhasMaquinaTempo(d?.extremos);
  if (tipo === 'bomdia') {
    // v1791: Bom Dia curto, numa mensagem só. v1815: escrito a partir da pauta (o briefing segue alimentando a Rádio).
    return formatarBomDiaPautaHtml(pauta, dia, agora);
  } else if (tipo === 'fechamento') {
    L.push(`🔔 <b>Fechamento do Pregão</b> · ${esc(diaBr(dia))}`, '', '<b>📈 Como fechou</b>', ...cot);
    for (const [t, l] of blocosContexto('fechamento', d?.contexto, dia)) L.push('', `<b>${esc(t)}</b>`, ...l); // v1493
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    if (mt.length) L.push('', '<b>⏳ Máquina do Tempo</b>', ...mt);
    const de = linhasDestaques(d?.mesa, agora, 12);
    if (de.length) L.push('', '<b>🔎 O que mexeu hoje</b>', ...de);
    const am = somaDias(dia, new Date(dia + 'T12:00:00Z').getUTCDay() === 5 ? 3 : 1);
    const ag = linhasAgenda(d?.agenda, am, am, d?.juros, 8);
    if (ag.length) L.push('', `<b>🗓️ ${esc(diaBr(am))}</b>`, ...ag);
  } else if (tipo === 'fds') {
    const w = new Date(dia + 'T12:00:00Z').getUTCDay(), seg = somaDias(dia, w === 6 ? 2 : 1);
    L.push(`🗞️ <b>Revista do Fim de Semana</b> · ${esc(diaBr(dia))}`, '<i>Bolsas fechadas: o que ficou de sexta e o que vem na semana</i>', '', '<b>📈 Último fechamento</b>', ...cot);
    if (ju.length || fl) L.push('', '<b>🏦 Juros e fluxo</b>', ...ju, ...(fl ? [fl] : []));
    if (mt.length) L.push('', '<b>⏳ Máquina do Tempo</b>', ...mt);
    const de = linhasDestaques(d?.mesa, agora, 48, 6);
    if (de.length) L.push('', '<b>📰 No fim de semana</b>', ...de);
    if (lista(d?.global).length) L.push('', ...d.global);
    for (const [t, l] of blocosContexto('fds', d?.contexto, dia)) L.push('', `<b>${esc(t)}</b>`, ...l); // v1493
    const ag = linhasAgenda(d?.agenda, seg, somaDias(seg, 4), d?.juros, 16);
    L.push('', '<b>🗓️ Agenda da semana (BR e EUA)</b>', ...(ag.length ? ag : ['• A agenda da semana ainda não foi publicada pela fonte.']));
  } else return '';
  L.push('', rodape(agora));
  return L.join('\n');
}
