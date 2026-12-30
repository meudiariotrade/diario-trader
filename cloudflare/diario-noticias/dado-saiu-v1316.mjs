import { reservarEnvio, fecharReserva } from './telegram-pulso-v1457.mjs'; // v1791: trava de envio no D1
import {
  formatarDeltaHumano,
  sanitizarEscalaIA,
  montarDeltasHumanos,
  buscarContextoWire,
  regrasEstiloMesa,
} from './schwartz-desk-flash-v1612.mjs';
/**
 * v1316 — "Saiu o dado": alerta no Telegram e no app quando sai um indicador econômico importante.
 *
 * O código calcula (Regra §9 — código calcula, IA interpreta):
 *  - esperado (consenso) × veio × anterior, direto do calendário econômico do TradingView;
 *  - tamanho da surpresa em desvios-padrão das surpresas anteriores do MESMO indicador (amostra e período ditos);
 *  - reação agora: cotações em tempo real (dólar, DXY, Treasury 10 anos, ouro) antes × depois da divulgação;
 *    cotações atrasadas só entram quando o horário delas já é posterior à divulgação;
 *  - histórico: nas divulgações anteriores com surpresa no mesmo sentido, como fecharam dólar, Ibovespa, S&P 500,
 *    DXY e Treasury 10 anos naquele dia (Yahoo, diário; frequência, nunca probabilidade garantida).
 * O Schwartz (Economista Macro do Conselho) só escreve a leitura, recebendo esses números num JSON fechado; o
 * outro Worker confere os números do texto. Sem chave ou sem resposta, o alerta sai só com os números.
 *
 * Placar (v1316): cada leitura guarda uma direção esperada (ex.: "dólar sobe no dia"). Depois do fechamento o
 * código confere o que aconteceu e soma no placar do conselheiro. As últimas leituras do mesmo indicador voltam
 * para o Schwartz como memória curta. Tudo no KV da Cloudflare; zero Supabase.
 */

import {
  analisarMudancaEconomica,
  agruparEventosRelacionados,
  classificarPapelEvento,
  validarTemporalEQualidade,
  selecionarAtivosContextuais,
  selecionarAtivosContextuaisDetalhado,
  MATRIZ_SENSIBILIDADE_MACRO,
  inferirReferenciaSemConsenso,
  avaliarCanaisTransmissao,
  detectarEventosSimultaneosCruzados,
  compararReacaoComHistorico,
  classificarReacaoV2,
  calcularConfiancaAnalise,
  gerarContrapontoMungerPadrao,
  montarEstrutura10Blocos,
  montarAuditoriaSchwartz20,
  classificarFonte,
  avaliarFontesEDivergencias,
  detectarNaturezaIndicador,
  classificarTipoMetrica,
  classificarDirecaoVisual,
  montarEstrutura4Blocos,
  ESTADOS_PUBLICACAO,
  diagnosticarQualidadeDados,
  construirMatrizCoberturaRelatorio,
  validarApresentacaoCanal,
  validarConsistenciaCanais,
  avaliarGateEditorialPrePublicacao,
  sanitizarLogExecucao,
  calcularEstadoPublicacaoCanais,
  criarRegistroExecucaoEditorial,
  gerarCorrelacaoId,
  formatarRessalvasEditoriaisDetalhadas,
  executarRevisaoCriticaMunger,
  sintetizarSchwartzEMunger,
  montarHierarquiaEditorialV1625,
  montarRoteiroRadioJornalistico,
  construirAcompanhamentoOperacional,
  classificarAlertaInteligente,
  processarAprovacaoManualEditorial,
  construirResumoObservabilidadeOperacional,
} from './schwartz-motor-v1411.mjs';
import {
  construirDossieEconomicoV1551,
  numerosDossieV1551,
} from './dossie-economico-v1551.mjs';

export {
  analisarMudancaEconomica,
  agruparEventosRelacionados,
  classificarPapelEvento,
  validarTemporalEQualidade,
  selecionarAtivosContextuais,
  selecionarAtivosContextuaisDetalhado,
  MATRIZ_SENSIBILIDADE_MACRO,
  inferirReferenciaSemConsenso,
  avaliarCanaisTransmissao,
  detectarEventosSimultaneosCruzados,
  compararReacaoComHistorico,
  classificarReacaoV2,
  calcularConfiancaAnalise,
  gerarContrapontoMungerPadrao,
  montarEstrutura10Blocos,
  montarAuditoriaSchwartz20,
  classificarFonte,
  avaliarFontesEDivergencias,
  detectarNaturezaIndicador,
  classificarTipoMetrica,
  classificarDirecaoVisual,
  montarEstrutura4Blocos,
  ESTADOS_PUBLICACAO,
  diagnosticarQualidadeDados,
  construirMatrizCoberturaRelatorio,
  validarApresentacaoCanal,
  validarConsistenciaCanais,
  avaliarGateEditorialPrePublicacao,
  sanitizarLogExecucao,
  calcularEstadoPublicacaoCanais,
  criarRegistroExecucaoEditorial,
  construirDossieEconomicoV1551,
  numerosDossieV1551,
};

const KV_LISTA = 'diario:dados-saiu:v1';
const KV_PLACAR = 'diario:placar-conselho:v1';
const KV_PRE = 'diario:dado-pre:v1:';
const KV_ENV = 'diario:dado-env:v1:';
const KV_LOGS_EXEC = 'diario:schwartz:logs:v1';
const KV_HIST = 'diario:dado-hist:v1:';
const KV_SERIE = 'diario:serie-diaria:v1:';
const KV_SURP = 'diario:surpresa-pais:v1';
const MAX_LISTA = 80;

export const PAISES_ALERTA = Object.freeze(['US', 'BR', 'EU', 'DE', 'CN', 'GB', 'JP']);
export const BANDEIRA = Object.freeze({ US: '🇺🇸', BR: '🇧🇷', EU: '🇪🇺', DE: '🇩🇪', CN: '🇨🇳', GB: '🇬🇧', JP: '🇯🇵', CA: '🇨🇦' });
const NOME_PAIS = Object.freeze({ US: 'EUA', BR: 'Brasil', EU: 'Zona do Euro', DE: 'Alemanha', CN: 'China', GB: 'Reino Unido', JP: 'Japão', CA: 'Canadá' });

/* Ativos da reação. tr = tempo real no TradingView (streaming); pb = variação em pontos-base (juros). */
export const ATIVOS = Object.freeze([
  { k: 'dolar', n: 'Dólar (USDBRL)', re: /^FX_IDC:USDBRL$/, y: 'BRL=X', tr: true },
  { k: 'dxy', n: 'DXY', re: /^TVC:DXY$/, y: 'DX-Y.NYB', tr: true },
  { k: 'us2y', n: 'Treasury 2 anos', re: /^TVC:US0?2Y$/, y: '2YY=F', tr: true, pb: true },
  { k: 'us10y', n: 'Treasury 10 anos', re: /^TVC:US10Y$/, y: '^TNX', tr: true, pb: true },
  { k: 'ouro', n: 'Ouro', re: /^TVC:GOLD$/, y: 'GC=F', tr: true },
  { k: 'spx', n: 'S&P 500', re: /^SP:SPX$/, y: '^GSPC' },
  { k: 'nasdaq', n: 'Nasdaq 100', re: /^NASDAQ:NDX$/, y: '^NDX' },
  { k: 'ibov', n: 'Ibovespa', re: /^BMFBOVESPA:WIN1!$/, y: '^BVSP' },
  { k: 'btc', n: 'Bitcoin', re: /^(?:BINANCE:BTCUSDT|BITSTAMP:BTCUSD)$/, y: 'BTC-USD', tr: true },
  /* v1551 / P-06: ativos regionais já cotados em /v1/mercado (Japão, Europa, Reino Unido, China) */
  { k: 'usdjpy', n: 'USD/JPY', re: /^(?:FX:USDJPY|FX_IDC:USDJPY)$/, y: 'JPY=X', tr: true },
  { k: 'jp10y', n: 'JGB 10 anos', re: /^TVC:JP10Y$/, y: null, tr: true, pb: true },
  { k: 'nikkei', n: 'Nikkei 225', re: /^TVC:NI225$/, y: '^N225' },
  { k: 'eurusd', n: 'EUR/USD', re: /^(?:FX:EURUSD|FX_IDC:EURUSD)$/, y: 'EURUSD=X', tr: true },
  { k: 'stoxx', n: 'Euro Stoxx 50', re: /^TVC:SX5E$/, y: '^STOXX50E' },
  { k: 'gbpusd', n: 'GBP/USD', re: /^(?:FX:GBPUSD|FX_IDC:GBPUSD)$/, y: 'GBPUSD=X', tr: true },
  { k: 'usdcny', n: 'USD/CNY', re: /^(?:FX_IDC:USDCNY|FX:USDCNH)$/, y: 'CNY=X', tr: true },
  /* Fase 2 (Frente 2): vértices adicionais já verificados em /v1/mercado (Se.jur) */
  { k: 'us30y', n: 'Treasury 30 anos', re: /^TVC:US30Y$/, y: '^TYX', tr: true, pb: true },
  { k: 'br10y', n: 'Juro BR 10 anos', re: /^TVC:BR10Y$/, y: null, tr: true, pb: true },
]);

/** Fase 2 (Frente 2): Matriz auditada de ativos, tickers, provedores e status real na infraestrutura. */
export const CATALOGO_ATIVOS_AUDITORIA = Object.freeze([
  { ativo: 'Dólar (USDBRL)', k: 'dolar', ticker_tv: 'FX_IDC:USDBRL', ticker_yahoo: 'BRL=X', provedor: 'TradingView / Yahoo', classe: 'cambio', pais: 'BR', prazo: null, status: 'validado', evidencia: 'Presente em Se.fx e an de /v1/mercado.' },
  { ativo: 'DXY', k: 'dxy', ticker_tv: 'TVC:DXY', ticker_yahoo: 'DX-Y.NYB', provedor: 'TradingView / Yahoo', classe: 'cambio', pais: 'US', prazo: null, status: 'validado', evidencia: 'Presente em Se.fx e an de /v1/mercado.' },
  { ativo: 'Treasury 2 anos', k: 'us2y', ticker_tv: 'TVC:US02Y', ticker_yahoo: '2YY=F', provedor: 'TradingView / Yahoo', classe: 'juros', pais: 'US', prazo: '2Y', status: 'corrigido', evidencia: 'Yahoo corrigido de ^IRX (T-Bill 13s) para 2YY=F; TVC:US02Y verificado em Se.jur.' },
  { ativo: 'Treasury 10 anos', k: 'us10y', ticker_tv: 'TVC:US10Y', ticker_yahoo: '^TNX', provedor: 'TradingView / Yahoo', classe: 'juros', pais: 'US', prazo: '10Y', status: 'validado', evidencia: 'Presente em Se.jur e an de /v1/mercado.' },
  { ativo: 'Treasury 30 anos', k: 'us30y', ticker_tv: 'TVC:US30Y', ticker_yahoo: '^TYX', provedor: 'TradingView / Yahoo', classe: 'juros', pais: 'US', prazo: '30Y', status: 'validado', evidencia: 'Verificado em Se.jur de producao-snapshot-v894.mjs e juros.mjs.' },
  { ativo: 'Ouro', k: 'ouro', ticker_tv: 'TVC:GOLD', ticker_yahoo: 'GC=F', provedor: 'TradingView / Yahoo', classe: 'commodity', pais: 'GLOBAL', prazo: null, status: 'validado', evidencia: 'Presente em Se.cmd e an de /v1/mercado.' },
  { ativo: 'S&P 500', k: 'spx', ticker_tv: 'SP:SPX', ticker_yahoo: '^GSPC', provedor: 'TradingView / Yahoo', classe: 'indice', pais: 'US', prazo: null, status: 'validado', evidencia: 'Presente em Se.idx e an de /v1/mercado.' },
  { ativo: 'Nasdaq 100', k: 'nasdaq', ticker_tv: 'NASDAQ:NDX', ticker_yahoo: '^NDX', provedor: 'TradingView / Yahoo', classe: 'indice', pais: 'US', prazo: null, status: 'corrigido', evidencia: 'Corrigido de NASDAQ:IXIC / ^IXIC (Composite) para NASDAQ:NDX / ^NDX (Nasdaq 100).' },
  { ativo: 'Ibovespa', k: 'ibov', ticker_tv: 'BMFBOVESPA:WIN1!', ticker_yahoo: '^BVSP', provedor: 'TradingView / Yahoo', classe: 'indice', pais: 'BR', prazo: null, status: 'validado', evidencia: 'Mini índice futuro WIN1! em /v1/mercado; histórico diário ^BVSP no Yahoo.' },
  { ativo: 'Juro BR 10 anos', k: 'br10y', ticker_tv: 'TVC:BR10Y', ticker_yahoo: null, provedor: 'TradingView', classe: 'juros', pais: 'BR', prazo: '10Y', status: 'validado', evidencia: 'Verificado em Se.jur (TVC:BR10Y); sem série Yahoo equivalente.' },
  { ativo: 'Bitcoin', k: 'btc', ticker_tv: 'BITSTAMP:BTCUSD', ticker_yahoo: 'BTC-USD', provedor: 'TradingView / Yahoo', classe: 'cripto', pais: 'GLOBAL', prazo: null, status: 'validado', evidencia: 'Presente em Se.cri (24/7).' },
  { ativo: 'USD/JPY', k: 'usdjpy', ticker_tv: 'FX:USDJPY', ticker_yahoo: 'JPY=X', provedor: 'TradingView / Yahoo', classe: 'cambio', pais: 'JP', prazo: null, status: 'validado', evidencia: 'Presente em Se.fx.' },
  { ativo: 'JGB 10 anos', k: 'jp10y', ticker_tv: 'TVC:JP10Y', ticker_yahoo: null, provedor: 'TradingView', classe: 'juros', pais: 'JP', prazo: '10Y', status: 'validado', evidencia: 'Verificado em Se.jur; integrado à reação contextual JP; sem histórico diário Yahoo.' },
  { ativo: 'Nikkei 225', k: 'nikkei', ticker_tv: 'TVC:NI225', ticker_yahoo: '^N225', provedor: 'TradingView / Yahoo', classe: 'indice', pais: 'JP', prazo: null, status: 'validado', evidencia: 'Presente em Se.idx.' },
  { ativo: 'EUR/USD', k: 'eurusd', ticker_tv: 'FX:EURUSD', ticker_yahoo: 'EURUSD=X', provedor: 'TradingView / Yahoo', classe: 'cambio', pais: 'EU', prazo: null, status: 'validado', evidencia: 'Presente em Se.fx.' },
  { ativo: 'Euro Stoxx 50', k: 'stoxx', ticker_tv: 'TVC:SX5E', ticker_yahoo: '^STOXX50E', provedor: 'TradingView / Yahoo', classe: 'indice', pais: 'EU', prazo: null, status: 'validado', evidencia: 'Presente em Se.idx.' },
  { ativo: 'GBP/USD', k: 'gbpusd', ticker_tv: 'FX:GBPUSD', ticker_yahoo: 'GBPUSD=X', provedor: 'TradingView / Yahoo', classe: 'cambio', pais: 'GB', prazo: null, status: 'validado', evidencia: 'Presente em Se.fx.' },
  { ativo: 'USD/CNY', k: 'usdcny', ticker_tv: 'FX_IDC:USDCNY', ticker_yahoo: 'CNY=X', provedor: 'TradingView / Yahoo', classe: 'cambio', pais: 'CN', prazo: null, status: 'validado', evidencia: 'Presente em Se.fx.' },
  { ativo: 'JGB 2 anos', k: 'jp2y', ticker_tv: null, ticker_yahoo: null, provedor: null, classe: 'juros', pais: 'JP', prazo: '2Y', status: 'indisponivel', evidencia: 'Não consta em Se.jur nem em an; classificado formalmente como indisponível sem inventar ticker.' },
  { ativo: 'TOPIX', k: 'topix', ticker_tv: null, ticker_yahoo: null, provedor: null, classe: 'indice', pais: 'JP', prazo: null, status: 'indisponivel', evidencia: 'Não integrado ao snapshot de /v1/mercado; classificado formalmente como indisponível.' },
  { ativo: 'DI Futuro (B3)', k: 'di_futuro', ticker_tv: 'BMFBOVESPA:DI11!', ticker_yahoo: null, provedor: 'TradingView (/v1/juros)', classe: 'juros', pais: 'BR', prazo: 'curva', status: 'indisponivel', evidencia: 'Disponível em /v1/juros (juros.mjs), mas fora do feed intradiário /v1/mercado de reação imediata.' },
  { ativo: 'IMA-B / NTN-B', k: 'imab', ticker_tv: null, ticker_yahoo: null, provedor: null, classe: 'juros_reais', pais: 'BR', prazo: 'curva', status: 'indisponivel', evidencia: 'Sem feed intradiário disponível na infraestrutura atual.' },
]);
const NOME_ATIVO = Object.fromEntries(ATIVOS.map((a) => [a.k, a.n]));

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nBr = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const sinal = (v, c = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + nBr(Math.abs(v), c);
const lista = (v) => (Array.isArray(v) ? v : []);
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const mesAno = (ms) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'short', year: 'numeric' }).replace('.', '').replace(' de ', '/');

/* ---------- conta pura (testada) ---------- */

const RE_MACRO_CHAVE = /\b(interest rate|taxa de juros|selic|copom|fomc|boj|ecb|boe|gdp growth|pib\b|cpi\b|ipca|pce\b|non.?farm|payroll)\b/i;

/** Eventos do calendário que pedem ação agora: snapshot antes (pre) ou conferência do resultado (pos). */
export function candidatos(agenda, agora) {
  const pre = [], pos = [];
  for (const e of lista(agenda?.eventos)) {
    if (!e || !PAISES_ALERTA.includes(e.p) || e.rotina || e.extra) continue;
    const imp = e.imp | 0;
    // v1466: o título em português também conta ("Inflação ao consumidor (CPI) mensal" tem orig "Inflation Rate MoM").
    const chave = imp === 0 && RE_MACRO_CHAVE.test(String(e.orig || '') + ' ' + String(e.t || ''));
    if (imp < 1 && !chave) continue;
    const t = Date.parse(e.em);
    if (!Number.isFinite(t)) continue;
    if (t > agora && t - agora <= 8 * 60e3) pre.push(e);
    else if (agora - t >= 3 * 60e3 && agora - t <= 45 * 60e3) pos.push(e);
  }
  return { pre, pos };
}

/** v1466: IPCA oficial do IBGE (SIDRA, tabela 1737) quando o calendário do TradingView demora a preencher o resultado. */
export const VAR_IPCA_IBGE = Object.freeze({ 'Inflation Rate MoM': '63', 'Inflation Rate YoY': '2265' });
/** Mês de referência (AAAAMM): o mês anterior ao da divulgação, no horário de Brasília. */
export function periodoReferencia(emIso) {
  const t = Date.parse(emIso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t - 3 * 3600e3);
  let y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (m === 0) { y--; m = 12; }
  return `${y}${String(m).padStart(2, '0')}`;
}
/** Valor de uma variável do agregado do IBGE no período pedido; null se o período ainda não saiu. */
export function valorIbge(json, variavel, periodo) {
  const v = lista(json).find((x) => String(x?.id) === String(variavel));
  return num(v?.resultados?.[0]?.series?.[0]?.serie?.[periodo]);
}
const numBr = (v) => (v == null ? null : num(String(v).replace(/[%\s]/g, '').replace(/\./g, '').replace(',', '.')));
/** Evento da agenda → mesmo formato de eventoTV (projeção e anterior vêm do texto da agenda). */
export function eventoAgenda(e) {
  return { id: String(e.id ?? ''), p: String(e.p || ''), orig: String(e.orig || e.t || ''), em: e.em || null, per: '', data_divulgacao: e.em || null, data_vigencia: null, fonte: '', coletado_em: new Date().toISOString(), atual: null, proj: numBr(e.proj), ant: numBr(e.ant), un: '%', escala: '' };
}
/** Completa o resultado do IPCA com o número oficial do IBGE do mês de referência certo (nunca de outro mês). */
export function completarIpcaIbge(e, ev, json) {
  const variavel = e?.p === 'BR' ? VAR_IPCA_IBGE[e.orig] : null;
  if (!variavel || (ev && ev.atual != null)) return ev;
  const periodo = periodoReferencia(e.em);
  const v = periodo ? valorIbge(json, variavel, periodo) : null;
  if (v == null) return ev;
  const ag = eventoAgenda(e);
  const base = ev || ag;
  return { ...base, proj: base.proj ?? ag.proj, ant: base.ant ?? ag.ant, atual: v, un: '%', fonte: 'IBGE (SIDRA, tabela 1737, ' + periodo + ')' };
}

/** Evento bruto do TradingView → números (sem formatação). */
export function eventoTV(r) {
  if (!r) return null;
  const unit = r.unit === '%' ? '%' : r.unit ? String(r.unit) : '';
  return {
    id: String(r.id ?? ''), p: String(r.country || '').toUpperCase(), orig: String(r.title || r.indicator || '').trim(),
    em: r.date ? new Date(r.date).toISOString() : null, per: r.period || '',
    data_divulgacao: r.date ? new Date(r.date).toISOString() : null,
    data_vigencia: r.effectiveDate ? new Date(r.effectiveDate).toISOString() : (r.data_vigencia || null),
    fonte: String(r.source || 'TradingView Economic Calendar').trim(),
    coletado_em: new Date().toISOString(),
    atual: num(r.actual), proj: num(r.forecast), ant: num(r.previous), un: unit, escala: String(r.scale || ''),
  };
}

/** Surpresa atual em desvios-padrão das surpresas anteriores do mesmo indicador. */
export function estatSurpresa(hist, atual, proj) {
  const s = atual != null && proj != null ? Math.round((atual - proj) * 1e6) / 1e6 : null;
  const ant = lista(hist).filter((h) => h.atual != null && h.proj != null).map((h) => ({ em: h.em, s: h.atual - h.proj }));
  const out = { surpresa: s, n: ant.length, desde: ant.length ? ant[0].em : null, z: null, maiorDesde: null, pequena: ant.length < 10 };
  if (s == null || ant.length < 6) return out;
  const media = 0; // surpresa esperada = 0 (consenso não viesado); desvio em torno de zero
  const dp = Math.sqrt(ant.reduce((a, x) => a + (x.s - media) ** 2, 0) / ant.length);
  if (!(dp > 0)) return out;
  out.z = Math.round((s / dp) * 10) / 10;
  // última vez com surpresa de tamanho igual ou maior (no mesmo sentido)
  const maior = [...ant].reverse().find((x) => Math.sign(x.s) === Math.sign(s) && Math.abs(x.s) >= Math.abs(s));
  out.maiorDesde = maior ? maior.em : 'nunca';
  return out;
}

/**
 * Reação entre o snapshot antes e as cotações agora.
 * Só conta cotação com horário depois da divulgação.
 * P-06: quando opcoes.ativosPrioritarios é informado, prioriza a seleção contextual
 * por país + classe do indicador e filtra ativos inativos/fora de pregão (0,00% sem negociação).
 */
/**
 * Fase 2 (Frente 1): Avalia cada ativo consultado diferenciando explicitamente:
 * - 'valido' (com variação real pós-divulgação)
 * - 'sem_movimento' (mercado ativo com timestamp novo, variação 0,00%)
 * - 'mercado_fechado' (fora de pregão / timestamp congelado / não-tr sem negócio)
 * - 'sem_dados' (ausente no snapshot pré ou pós, preço inválido ou timestamp anterior à divulgação)
 * Nunca substitui cotação ausente por 0,00% e calcula cobertura somente sobre dados válidos.
 */
export function avaliarReacaoAgoraDetalhada(pre, agoraItens, emMs, opcoes = {}) {
  const prio = Array.isArray(opcoes?.ativosPrioritarios) && opcoes.ativosPrioritarios.length
    ? opcoes.ativosPrioritarios
    : null;
  const filtrarInativos = Boolean(opcoes?.filtrarInativos);
  const maxAtivos = Number.isFinite(opcoes?.maxAtivos) ? opcoes.maxAtivos : (prio ? 6 : ATIVOS.length);

  const ordemAtivos = prio
    ? [
        ...prio.map((k) => ATIVOS.find((a) => a.k === k)).filter(Boolean),
        ...ATIVOS.filter((a) => !prio.includes(a.k) && a.tr),
      ]
    : ATIVOS;

  const validos = [];
  const descartados = [];
  for (const a of ordemAtivos) {
    const p = pre?.[a.k], x = lista(agoraItens).find((i) => a.re.test(String(i?.s || '')));
    const px = num(x?.px), t = Date.parse(x?.horarioPreco || x?.priceAt || '');
    const ehContextual = prio ? prio.includes(a.k) : true;
    if (!p || !(p.px > 0)) {
      if (ehContextual) descartados.push({ k: a.k, n: a.n, status: 'sem_dados', motivo: 'Sem cotação pré-divulgação válida.' });
      continue;
    }
    if (!(px > 0) || !Number.isFinite(t)) {
      if (ehContextual) descartados.push({ k: a.k, n: a.n, status: 'sem_dados', motivo: 'Cotação pós-divulgação ausente ou inválida (não substituída por 0,00%).' });
      continue;
    }
    if (t < emMs + 60e3) {
      if (ehContextual) descartados.push({ k: a.k, n: a.n, status: 'mercado_fechado', motivo: 'Último negócio anterior à divulgação (mercado fechado ou sem atualização).' });
      continue;
    }
    const tPre = p.t ? Date.parse(p.t) : NaN;
    const semMovimento = Math.abs(px - p.px) < 1e-9;
    const mesmoTimestamp = Number.isFinite(tPre) && t <= tPre;
    if (mesmoTimestamp || (filtrarInativos && !a.tr && semMovimento)) {
      if (ehContextual) descartados.push({ k: a.k, n: a.n, status: 'mercado_fechado', motivo: mesmoTimestamp ? 'Timestamp congelado (sem novo negócio após a divulgação).' : 'Ativo fora de sessão regular sem variação.' });
      continue;
    }
    const v = a.pb ? (px - p.px) * 100 : (px / p.px - 1) * 100;
    const vAbs = Math.round((px - p.px) * 1e4) / 1e4;
    validos.push({
      k: a.k, n: a.n, v: Math.round(v * 100) / 100, pb: !!a.pb, hora: horaSp(t), min: Math.round((t - emMs) / 60e3),
      cotacao_anterior: p.px, cotacao_posterior: px, variacao_abs: vAbs,
      horario_pre: p.t || null, horario_pos: new Date(t).toISOString(),
      fonte: String(x?.fonte || 'TradingView'), qualidade: a.tr ? 'tempo_real' : 'padrao',
      estado_cotacao: semMovimento ? 'sem_movimento' : 'valido',
      ...(prio ? { contextual: ehContextual } : {}),
    });
    if (validos.length >= maxAtivos) break;
  }

  const totalPrioritarios = prio ? prio.length : ATIVOS.length;
  const semDadosN = descartados.filter((d) => d.status === 'sem_dados').length;
  const fechadosN = descartados.filter((d) => d.status === 'mercado_fechado').length;
  const semMovN = validos.filter((v) => v.estado_cotacao === 'sem_movimento').length;
  const taxaCoberturaValida = totalPrioritarios > 0 ? Math.round((validos.length / totalPrioritarios) * 100) / 100 : 0;

  return {
    validos,
    descartados,
    resumo_cobertura: {
      prioritarios_consultados: totalPrioritarios,
      ativos_com_dados_validos: validos.length,
      sem_movimento_mercado_aberto: semMovN,
      mercado_fechado: fechadosN,
      sem_dados: semDadosN,
      taxa_cobertura_valida: taxaCoberturaValida,
    },
  };
}

export function reacaoAgora(pre, agoraItens, emMs, opcoes = {}) {
  return avaliarReacaoAgoraDetalhada(pre, agoraItens, emMs, opcoes).validos;
}

/** Snapshot das cotações (antes da divulgação). */
export function snapshot(itens) {
  const out = {};
  for (const a of ATIVOS) {
    const x = lista(itens).find((i) => a.re.test(String(i?.s || '')));
    const px = num(x?.px);
    if (px > 0) out[a.k] = { px, t: x.horarioPreco || x.priceAt || null };
  }
  return out;
}

/** Variação no dia de um evento numa série diária [[t(s), fechamento]]. Evento depois das 21h UTC conta no dia seguinte. */
export function variacaoDia(serie, emMs, pb = false) {
  return variacaoHorizonte(serie, emMs, 0, pb);
}

/** v1551: Variação entre o fechamento anterior ao evento (D-1) e o fechamento em D+offset (0=D0, 1=D+1, 5=D+5 pregões). */
export function variacaoHorizonte(serie, emMs, offset = 0, pb = false) {
  if (!Array.isArray(serie) || serie.length < 2) return null;
  const d = new Date(emMs);
  const alvo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (d.getUTCHours() >= 21 ? 1 : 0))) / 1000;
  const i = serie.findIndex((x) => x[0] >= alvo);
  const j = i + (offset | 0);
  if (i < 1 || j < 1 || j >= serie.length || serie[i][0] - alvo > 4 * 86400) return null;
  const a = serie[i - 1][1], b = serie[j][1];
  if (!(a > 0) || !(b > 0)) return null;
  return pb ? (b - a) * 100 : (b / a - 1) * 100;
}

function resumoAmostra(vs) {
  if (!vs.length) return null;
  const n = vs.length;
  const ord = [...vs].sort((x, y) => x - y), m = n >> 1;
  const mediana = n % 2 ? ord[m] : (ord[m - 1] + ord[m]) / 2;
  const media = vs.reduce((a, b) => a + b, 0) / n;
  const varAmostral = n > 1 ? vs.reduce((a, b) => a + (b - media) ** 2, 0) / (n - 1) : 0;
  const dispersao = n > 1 ? Math.sqrt(varAmostral) : 0;
  const sobe = vs.filter((v) => v > 0).length;
  const cai = vs.filter((v) => v < 0).length;
  const freqPos = Math.round((sobe / n) * 100);
  const freqNeg = Math.round((cai / n) * 100);
  const min = ord[0], max = ord[n - 1];
  const amplitude = max - min;
  const dom = Math.max(freqPos, freqNeg);
  const consistencia = n < 5 ? 'amostra_insuficiente' : (dom >= 70 ? 'alta' : dom >= 60 ? 'moderada' : 'baixa');
  const r2 = (x) => Math.round(x * 100) / 100;
  return {
    amostra: n,
    sobe,
    cai,
    media: r2(media),
    mediana: r2(mediana),
    dispersao: r2(dispersao),
    freq_positiva_pct: freqPos,
    freq_negativa_pct: freqNeg,
    min: r2(min),
    max: r2(max),
    amplitude: r2(amplitude),
    consistencia,
  };
}

/** Nas divulgações anteriores com surpresa no mesmo sentido, como fechou cada ativo em D0, D+1, D+5 e D+20. */
export function historicoCondicional(hist, est, series, ativosFiltro = null) {
  if (est?.z == null || Math.abs(est.z) < 0.15) return null;
  const absZ = Math.abs(est.z);
  const corte = absZ >= 0.5 ? 0.5 : 0.15;
  const magnitude = absZ >= 0.5 ? 'expressiva' : 'moderada';
  const dp = Math.abs(est.surpresa / est.z);
  const mesmos = lista(hist).filter((h) => h.atual != null && h.proj != null && Math.sign(h.atual - h.proj) === Math.sign(est.surpresa) && Math.abs(h.atual - h.proj) >= corte * dp);
  const listaAtivos = Array.isArray(ativosFiltro) && ativosFiltro.length
    ? ATIVOS.filter((a) => ativosFiltro.includes(a.k))
    : ATIVOS;
  const out = { n: mesmos.length, amostra_insuficiente: mesmos.length < 5, magnitude, corte_z: corte, ativos: [] };
  for (const a of listaAtivos) {
    const s = series?.[a.k];
    if (!Array.isArray(s) || s.length < 2) continue;
    const pares = mesmos.map((h) => {
      const t = Date.parse(h.em);
      const d0 = variacaoHorizonte(s, t, 0, a.pb);
      const d1 = variacaoHorizonte(s, t, 1, a.pb);
      const d5 = variacaoHorizonte(s, t, 5, a.pb);
      const d20 = variacaoHorizonte(s, t, 20, a.pb);
      return { d0, d1, d5, d20 };
    }).filter((x) => x.d0 != null && Number.isFinite(x.d0));
    if (pares.length < 3) continue;
    const r0 = resumoAmostra(pares.map((x) => x.d0));
    const r1 = resumoAmostra(pares.map((x) => x.d1).filter((v) => v != null && Number.isFinite(v)));
    const r5 = resumoAmostra(pares.map((x) => x.d5).filter((v) => v != null && Number.isFinite(v)));
    const r20 = resumoAmostra(pares.map((x) => x.d20).filter((v) => v != null && Number.isFinite(v)));
    const pD1 = pares.filter((x) => x.d1 != null && Math.abs(x.d0) > 1e-6);
    const pD5 = pares.filter((x) => x.d5 != null && Math.abs(x.d0) > 1e-6);
    const pD20 = pares.filter((x) => x.d20 != null && Math.abs(x.d0) > 1e-6);
    const contD1 = pD1.length >= 3 ? Math.round((pD1.filter((x) => Math.sign(x.d1) === Math.sign(x.d0)).length / pD1.length) * 100) : null;
    const contD5 = pD5.length >= 3 ? Math.round((pD5.filter((x) => Math.sign(x.d5) === Math.sign(x.d0)).length / pD5.length) * 100) : null;
    const contD20 = pD20.length >= 3 ? Math.round((pD20.filter((x) => Math.sign(x.d20) === Math.sign(x.d0)).length / pD20.length) * 100) : null;
    out.ativos.push({
      k: a.k, n: a.n, amostra: r0.amostra, sobe: r0.sobe, cai: r0.cai,
      media: r0.media, mediana: r0.mediana, dispersao: r0.dispersao,
      freq_positiva_pct: r0.freq_positiva_pct, freq_negativa_pct: r0.freq_negativa_pct,
      min: r0.min, max: r0.max, amplitude: r0.amplitude, consistencia: r0.consistencia,
      pb: !!a.pb,
      ...(r1 ? { d1: r1 } : {}),
      ...(r5 ? { d5: r5 } : {}),
      ...(r20 ? { d20: r20 } : {}),
      ...(contD1 != null ? { continuidade_d1_pct: contD1 } : {}),
      ...(contD5 != null ? { continuidade_d5_pct: contD5 } : {}),
      ...(contD20 != null ? { continuidade_d20_pct: contD20 } : {}),
    });
  }
  return out.ativos.length ? out : null;
}

/** Placar: confere a direção da leitura com a variação do dia. */
export function conferirDirecao(direcao, d1) {
  if (!direcao || !['sobe', 'cai'].includes(direcao.sentido) || !Number.isFinite(d1)) return null;
  if (Math.abs(d1) < 0.05) return { d1, acerto: null, nota: 'variação menor que 0,05%: não conta' };
  return { d1: Math.round(d1 * 100) / 100, acerto: direcao.sentido === 'sobe' ? d1 > 0 : d1 < 0 };
}
export function somarPlacar(placar, conselheiro, orig, acerto, meta = null) {
  const P = placar && typeof placar === 'object' ? placar : {};
  const c = (P[conselheiro] ||= { n: 0, acertos: 0, desde: new Date().toISOString().slice(0, 10), porEvento: {} });
  if (acerto == null) return P;
  const hor = meta?.horizonte || 'd0';
  if (hor === 'd0') {
    c.n++; if (acerto) c.acertos++;
    const e = (c.porEvento[orig] ||= { n: 0, acertos: 0 });
    e.n++; if (acerto) e.acertos++;
    if (meta?.pais) {
      c.porPais ||= {};
      const pp = (c.porPais[meta.pais] ||= { n: 0, acertos: 0 });
      pp.n++; if (acerto) pp.acertos++;
    }
    if (meta?.ativo) {
      c.porAtivo ||= {};
      const pa = (c.porAtivo[meta.ativo] ||= { n: 0, acertos: 0 });
      pa.n++; if (acerto) pa.acertos++;
    }
  }
  if (meta) {
    c.porHorizonte ||= {};
    const ph = (c.porHorizonte[hor] ||= { n: 0, acertos: 0 });
    ph.n++; if (acerto) ph.acertos++;
  }
  return P;
}
/* ---------- v1501: placar medido do preço da previsão até o horizonte ---------- */
/** Horizonte da direção: o fechamento (19h de Brasília = 22h UTC) do mesmo dia útil, ou do dia útil seguinte quando a
 * leitura sai depois disso ou no fim de semana. */
export function horizontePlacar(emMs) {
  if (!Number.isFinite(emMs)) return null;
  const d = new Date(emMs);
  let fim = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 22, 0, 0);
  if (fim <= emMs) fim += 864e5;
  for (let i = 0; i < 4 && [0, 6].includes(new Date(fim).getUTCDay()); i++) fim += 864e5;
  return fim;
}
/** Preço de referência do ativo da direção no momento da leitura (cotação com horário até o momento, de no máximo 30 min). */
export function referenciaDirecao(direcao, itens, emMs, reacao = []) {
  const a = direcao && ATIVOS.find((x) => x.k === direcao.ativo);
  if (!a || !Number.isFinite(emMs)) return null;
  const x = lista(itens).find((i) => a.re.test(String(i?.s || '')));
  const px = num(x?.px), t = Date.parse(x?.horarioPreco || x?.priceAt || '');
  const fim = horizontePlacar(emMs);
  if (px > 0 && Number.isFinite(t) && t <= emMs + 60e3 && emMs - t <= 30 * 60e3) return { ativo: a.k, px, em: new Date(t).toISOString(), ate: new Date(fim).toISOString(), fonte: String(x?.fonte || 'TradingView').slice(0, 40), versao: 1501 };
  // sem cotação boa agora: a cotação pós-divulgação da reação (mesma rodada) serve como referência
  const r = lista(reacao).find((y) => y?.k === a.k && num(y.cotacao_posterior) > 0 && Number.isFinite(Date.parse(y.horario_pos || '')));
  if (r && Date.parse(r.horario_pos) <= emMs + 60e3) return { ativo: a.k, px: num(r.cotacao_posterior), em: new Date(Date.parse(r.horario_pos)).toISOString(), ate: new Date(fim).toISOString(), fonte: String(r.fonte || 'TradingView').slice(0, 40), versao: 1501 };
  return null;
}
/** Variação do preço da previsão até agora, só com cotação POSTERIOR à referência e já no horizonte. */
export function variacaoDesdePrevisao(ref, itens, agoraMs) {
  const a = ref && ATIVOS.find((x) => x.k === ref.ativo);
  if (!a || !(ref.px > 0)) return null;
  const x = lista(itens).find((i) => a.re.test(String(i?.s || '')));
  const px = num(x?.px), t = Date.parse(x?.horarioPreco || x?.priceAt || '');
  const t0 = Date.parse(ref.em), fim = Date.parse(ref.ate);
  if (!(px > 0) || !Number.isFinite(t) || !(t > t0) || t > agoraMs + 60e3) return null;
  // cotação de antes do horizonte (ex.: ativo parado desde cedo) não serve: precisa ser de perto do fechamento
  if (Number.isFinite(fim) && (t < fim - 4 * 3600e3 || t > fim + 6 * 3600e3)) return null;
  return { v: (px / ref.px - 1) * 100, px, em: new Date(t).toISOString() };
}
/** Uma vez: o placar que media o dia inteiro fica guardado à parte ("schwartz_dia_inteiro") e o novo começa do zero. */
export function separarPlacarAntigo(placar, hojeIso) {
  const P = placar && typeof placar === 'object' ? { ...placar } : {};
  if (P.schwartz && P.schwartz.medida !== 'desde_previsao') {
    if (!P.schwartz_dia_inteiro) P.schwartz_dia_inteiro = { ...P.schwartz, medida: 'dia_inteiro', ate: hojeIso };
    P.schwartz = { n: 0, acertos: 0, desde: hojeIso, porEvento: {}, medida: 'desde_previsao' };
  }
  if (!P.schwartz) P.schwartz = { n: 0, acertos: 0, desde: hojeIso, porEvento: {}, medida: 'desde_previsao' };
  return P;
}

/** Memória curta: as últimas 3 leituras do mesmo indicador, com o que aconteceu. */
export function memoria(listaRegs, orig) {
  return lista(listaRegs).filter((r) => r.orig === orig && r.leitura?.direcao).slice(0, 3)
    .map((r) => ({ em: r.em.slice(0, 10), surpresa_z: r.est?.z ?? null, direcao: r.leitura.direcao, resultado: r.resultado ? (r.resultado.acerto == null ? 'neutro' : r.resultado.acerto ? 'acertou' : 'errou') : 'pendente' }));
}

/* ---------- v1317: índice de surpresa por país ---------- */
const JANELA_SURP = 90 * 86400e3, MEIA_VIDA = 30 * 86400e3;
const corta3 = (z) => Math.max(-3, Math.min(3, z));
/** Surpresas (em desvios) das divulgações dos últimos 90 dias, cada uma medida só com as divulgações ANTERIORES a ela
 * (sem olhar o futuro). hist em ordem cronológica. */
export function pontosSurpresa(p, orig, hist, agora) {
  const h = lista(hist), out = [];
  for (let i = 0; i < h.length; i++) {
    const t = Date.parse(h[i].em);
    if (!(agora - t <= JANELA_SURP) || t > agora) continue;
    const z = estatSurpresa(h.slice(0, i), h[i].atual, h[i].proj).z;
    if (z != null) out.push({ p, orig, em: h[i].em, z: corta3(z) });
  }
  return out;
}
/** Junta pontos novos aos guardados: sem repetição (país|indicador|data) e só dentro da janela. */
export function juntarPontos(antigos, novos, agora) {
  const m = new Map();
  for (const x of [...lista(antigos), ...lista(novos)]) if (x && Number.isFinite(x.z) && agora - Date.parse(x.em) <= JANELA_SURP) m.set(x.p + '|' + x.orig + '|' + x.em, x);
  return [...m.values()].sort((a, b) => a.em.localeCompare(b.em)).slice(-600);
}
/** Índice por país: média das surpresas com peso que cai à metade a cada 30 dias. Precisa de 5 divulgações. */
export function indiceSurpresa(pontos, agora) {
  const g = {};
  for (const x of lista(pontos)) {
    const age = agora - Date.parse(x.em);
    if (!(age >= 0 && age <= JANELA_SURP)) continue;
    const w = Math.pow(0.5, age / MEIA_VIDA), o = (g[x.p] ||= { sw: 0, swz: 0, n: 0, acima: 0, abaixo: 0, ind: new Set() });
    o.sw += w; o.swz += w * x.z; o.n++; o.ind.add(x.orig);
    if (x.z >= 0.5) o.acima++; else if (x.z <= -0.5) o.abaixo++;
  }
  const out = {};
  for (const [p, o] of Object.entries(g)) out[p] = { v: o.n >= 5 ? Math.round((o.swz / o.sw) * 100) / 100 : null, n: o.n, indicadores: o.ind.size, acima: o.acima, abaixo: o.abaixo };
  return out;
}

/* ---------- v1317: semana global (Revista do Fim de Semana + Dalio) ---------- */
/** Resumo da semana pelo código: dados que saíram nos últimos 7 dias, índice de surpresa e placar. */
export function resumoSemana(regs, surp, placar, agora) {
  const sem = lista(regs).filter((r) => agora - Date.parse(r.em) <= 7 * 86400e3 && agora >= Date.parse(r.em));
  const dados = sem.map((r) => ({ pais: NOME_PAIS[r.p] || r.p, p: r.p, titulo: r.t, veio: r.atual, esperado: r.proj, desvios: r.est?.z ?? null, grande: !!r.grande }));
  const paises = Object.entries(surp || {}).map(([p, o]) => ({ p, pais: NOME_PAIS[p] || p, ...o })).sort((a, b) => (b.v ?? -9) - (a.v ?? -9));
  // v1501: a semana só conta as direções medidas do preço da previsão (as antigas, do dia inteiro, ficam fora)
  const conf = sem.filter((r) => r.resultado && r.resultado.acerto != null && r.resultado.medida !== 'dia_inteiro');
  return { dados, paises, semana: { n: conf.length, acertos: conf.filter((r) => r.resultado.acerto).length }, total: placar?.schwartz || null };
}
/** Linhas do bloco "Semana global" (HTML do Telegram). */
export function linhasSemanaGlobal(rs, dalio, ciclo = null) {
  if (!rs || (!rs.dados.length && !rs.paises.some((x) => x.v != null))) return [];
  const L = ['<b>🌍 Semana global</b>'];
  const top = [...rs.dados].filter((d) => d.desvios != null).sort((a, b) => Math.abs(b.desvios) - Math.abs(a.desvios)).slice(0, 5);
  for (const d of top) L.push(`• ${BANDEIRA[d.p] || '🌐'} ${esc(d.titulo)}: <code>${sinal(d.desvios, 1)}</code> desvio${Math.abs(d.desvios) >= 1.95 ? 's' : ''} ${d.desvios >= 0 ? 'acima' : 'abaixo'} do esperado`);
  if (rs.dados.length > top.length) L.push(`<i>${rs.dados.length} dados de alta importância na semana; acima, as maiores surpresas medidas.</i>`);
  const ps = rs.paises.filter((x) => x.v != null);
  if (ps.length) {
    L.push('', '<b>Índice de surpresa (90 dias)</b>');
    L.push(ps.map((x) => `${BANDEIRA[x.p] || ''} ${esc(x.pais)} <code>${sinal(x.v)}</code> (${x.n})`).join(' · '));
    L.push('<i>Média das surpresas em desvios, peso maior para as recentes (meia-vida de 30 dias); positivo = dados vindo acima do consenso. Entre parênteses, quantas divulgações.</i>');
  }
  if (ciclo) L.push(`Bancos centrais (saldo dos juros em 6 meses; BCE contado uma vez): <code>${ciclo.cortando}</code> cortando · <code>${ciclo.subindo}</code> subindo · <code>${ciclo.parado}</code> parados`);
  if (rs.semana.n) L.push(`Schwartz na semana: acertou <code>${rs.semana.acertos} de ${rs.semana.n}</code> direções${rs.total?.n ? ` · desde o início: <code>${rs.total.acertos} de ${rs.total.n}</code>` : ''}${(rs.total?.n || 0) < 20 ? ' <i>(amostra pequena)</i>' : ''}`);
  if (dalio?.texto) {
    L.push('', '🧭 <b>Leitura do Dalio</b> <i>(gerada por IA a partir dos números acima)</i>', esc(dalio.texto));
    if (dalio.confirma) L.push(`✅ <b>Confirma:</b> ${esc(dalio.confirma)}`);
    if (dalio.invalida) L.push(`❌ <b>Invalida:</b> ${esc(dalio.invalida)}`);
  }
  return L;
}
export function numerosSemana(rs, ciclo) {
  const S = new Set();
  const add = (v) => { if (Number.isFinite(v)) { S.add(Math.round(Math.abs(v) * 100) / 100); S.add(Math.round(Math.abs(v) * 10) / 10); S.add(Math.round(Math.abs(v))); } };
  lista(rs?.dados).forEach((d) => { add(d.veio); add(d.esperado); add(d.desvios); });
  lista(rs?.paises).forEach((x) => { add(x.v); add(x.n); add(x.acima); add(x.abaixo); });
  add(rs?.semana?.n); add(rs?.semana?.acertos); add(rs?.dados?.length);
  if (ciclo) Object.values(ciclo).forEach(add);
  return [...S];
}

/** Metas oficiais de inflação dos principais bancos centrais (para conferência numérica sem falso positivo). */
export const METAS_INFLACAO_BC = Object.freeze({
  US: [2], JP: [2], EU: [2], GB: [2], CH: [2],
  CA: [2, 1, 3], AU: [2, 3], NZ: [2, 1, 3],
  BR: [3, 1.5, 4.5], CN: [3], MX: [3, 2, 4],
});

/** P-04: Resume os últimos 6–12 pontos da série histórica do indicador para envio no payload do Schwartz. */
export function resumirSerieHistorica(hist, limite = 12) {
  const validos = lista(hist)
    .filter((h) => h && Number.isFinite(Number(h.atual)))
    .slice(-limite)
    .map((h) => ({
      em: h.em || null,
      per: h.per || null,
      atual: Number(h.atual),
      ...(h.proj != null && Number.isFinite(Number(h.proj)) ? { proj: Number(h.proj) } : {}),
      ...(h.ant != null && Number.isFinite(Number(h.ant)) ? { ant: Number(h.ant) } : {}),
    }));
  if (!validos.length) return null;
  const vals = validos.map((x) => x.atual);
  const ult6 = vals.slice(-6);
  const media = (arr) => arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100 : null;
  return {
    amostra: validos.length,
    media_6m: media(ult6),
    min_6m: Math.min(...ult6),
    max_6m: Math.max(...ult6),
    media_12m: media(vals),
    ultimas_leituras: validos.slice(-6),
  };
}

/** Números que o texto da IA pode citar (para conferência). */
export function numerosPermitidos(reg) {
  const S = new Set();
  const add = (v) => { if (Number.isFinite(v)) { S.add(Math.round(Math.abs(v) * 100) / 100); S.add(Math.round(Math.abs(v) * 10) / 10); S.add(Math.round(Math.abs(v))); } };
  [
    reg.atual, reg.proj, reg.ant, reg.est?.surpresa, reg.est?.z, reg.est?.n,
    // P-02: incluir variações calculadas pelo motor e revisões do anterior
    reg.mudanca?.mudanca_efetiva?.valor,
    reg.mudanca?.mudanca_efetiva?.contra_anterior_original,
    reg.mudanca?.variacao_pct_sobre_anterior,
    reg.mudanca?.revisao?.diferenca,
    reg.mudanca?.revisao?.anterior_original,
  ].forEach(add);
  // P-02: metas oficiais de inflação do banco central do país (ex.: 2% do BOJ/Fed/BCE)
  const metas = METAS_INFLACAO_BC[String(reg.p || '').toUpperCase()];
  if (metas) metas.forEach(add);
  // P-04: números da série histórica recente enviada no payload
  if (reg.serie_historica_recente) {
    const sh = reg.serie_historica_recente;
    [sh.amostra, sh.media_6m, sh.min_6m, sh.max_6m, sh.media_12m].forEach(add);
    lista(sh.ultimas_leituras).forEach((x) => { add(x.atual); add(x.ant); add(x.proj); });
  }
  // P-05: números dos indicadores associados consolidados no mesmo lote
  lista(reg.relacao?.associados).forEach((a) => {
    add(a.atual); add(a.ant); add(a.proj); add(a.variacao_pct); add(a.delta);
  });
  lista(reg.reacao).forEach((x) => add(x.v));
  lista(reg.hist?.ativos).forEach((x) => {
    add(x.mediana); add(x.amostra); add(x.sobe);
    if (x.d1) { add(x.d1.mediana); add(x.d1.amostra); add(x.d1.sobe); }
    if (x.d5) { add(x.d5.mediana); add(x.d5.amostra); add(x.d5.sobe); }
    add(x.continuidade_d1_pct); add(x.continuidade_d5_pct);
  });
  if (reg.dossie_economico) numerosDossieV1551(reg.dossie_economico).forEach((n) => S.add(n));
  return [...S];
}

const RE_MOEDA = /[$€£¥]|R\$|USD|BRL|EUR|GBP|JPY|CNY/i;

/** Valor com unidade, formatado em pt-BR conforme tipo (percentual 2 casas, moeda/escala com vírgula, índice padrão). */
export function fmtValor(v, un, escala) {
  if (v == null) return '—';
  const u = String(un || '').trim(), escStr = String(escala || '').trim();
  const temCent = Math.abs(Math.round(v * 100) % 10) > 0;
  if (u === '%') return nBr(v, 2) + '%';
  if (RE_MOEDA.test(u) || (escStr && /^(?:B|M|T)$/i.test(escStr))) {
    const casas = temCent ? 2 : (Number.isInteger(v) && !escStr && !RE_MOEDA.test(u) ? 0 : 1);
    return nBr(v, casas) + escStr + (u ? ' ' + u : '');
  }
  const c = Number.isInteger(v) ? 0 : (temCent ? 2 : (Math.abs(v) >= 10 ? 1 : 2));
  return nBr(v, c) + escStr + (u ? ' ' + u : '');
}

/** Rótulo consistente de desvio-padrão (sem contradição de sinal quando z≈0). */
export function rotuloDesvio(surpresa, z, comDoEsperado = false) {
  if (z == null || !Number.isFinite(Number(z))) return '';
  const az = Math.abs(Number(z));
  if (az < 0.1) return '0,0 desvio · em linha';
  const dir = surpresa != null ? (surpresa < 0 ? 'abaixo' : 'acima') : (z < 0 ? 'abaixo' : 'acima');
  return `${nBr(az, 1)} desvio${az >= 1.95 ? 's' : ''} ${dir}${comDoEsperado ? ' do esperado' : ''}`;
}

/** v1411 (Schwartz 2.0): valida realizado, esperado, anterior, datas (divulgação/referência/vigência), revisões, fontes e cotações. */
export function validarDadoMacro(ev, hist = [], reacao = [], opcoes = {}) {
  return validarTemporalEQualidade(ev, hist, reacao, opcoes);
}

/** v1411 (Schwartz 2.0): classifica reação com cobertura de amostra, fatores concorrentes e rótulo complementar SEM SURPRESA. */
export function classificarReacaoMacro(reg, opcoes = {}) {
  return classificarReacaoV2(reg, opcoes);
}

/** v1407 (Schwartz 2.0): constrói a análise estruturada canônica (fonte única de verdade para Telegram e Rádio 2.0). */
export function montarAnaliseSchwartz20(reg, statusTelegram = 'pendente') {
  const em = Date.parse(reg.em);
  const v = (x) => fmtValor(x, reg.un, reg.escala);
  const e = reg.est || {};
  const validacao = reg.validacao || validarDadoMacro(reg, reg.histBruto || [], reg.reacao || []);
  const mudanca = reg.mudanca || analisarMudancaEconomica(reg, reg.histBruto || [], e);
  const classificacao = classificarReacaoMacro(reg);
  const confianca = calcularConfiancaAnalise(reg, validacao, classificacao);
  const munger = gerarContrapontoMungerPadrao(reg, mudanca, validacao, classificacao);
  const relacao = reg.relacao || { consolidado: false, associados: [], resumo_relacao: '' };
  const estrutura_4 = montarEstrutura4Blocos(reg, { mudanca, validacao, classificacao, confianca, munger, relacao });
  const estrutura_10 = montarEstrutura10Blocos(reg, { mudanca, validacao, classificacao, confianca, munger, relacao });
  const qualidade_dados = reg.qualidade_dados || diagnosticarQualidadeDados(reg, { validacao, mudanca });
  const matriz_cobertura = reg.matriz_cobertura || construirMatrizCoberturaRelatorio(reg, {
    mudanca,
    selecaoDetalhada: reg.selecao_ativos || null,
    reacaoDetalhada: reg.reacao_detalhada || null,
    canaisTransmissao: reg.canais_transmissao || null,
  });
  const gate_editorial = reg.gate_editorial || null;
  const auditoria = montarAuditoriaSchwartz20(reg, {
    mudanca, validacao, classificacao, confianca, munger, relacao,
    guardrails: reg?.leitura?.guardrails || [],
    qualidadeDados: qualidade_dados,
    matrizCobertura: matriz_cobertura,
    gateEditorial: gate_editorial,
    consistenciaCanais: reg.consistencia_canais || null,
    estadoPublicacao: reg.estado_publicacao || null,
    traceId: reg.trace_id || null,
  });
  const casasSurp = reg.un === '%' ? 2 : (Math.abs(Math.round((e.surpresa || 0) * 100) % 10) > 0 ? 2 : (RE_MOEDA.test(String(reg.un || '')) || /^(?:B|M|T)$/i.test(String(reg.escala || '')) ? 1 : (Number.isInteger(e.surpresa) || Math.abs(e.surpresa || 0) >= 100 ? 0 : 2)));
  const surpStr = e.surpresa != null
    ? `${sinal(e.surpresa, casasSurp)}${reg.un === '%' ? ' p.p.' : (reg.escala || '')}${rotuloDesvio(e.surpresa, e.z, true) ? ' (' + rotuloDesvio(e.surpresa, e.z, true) + ')' : ''}`
    : 'Sem consenso publicado (não foi possível calcular surpresa).';
  const histResumo = reg.hist?.ativos?.length
    ? `Amostra de ${reg.hist.n} divulgações anteriores no mesmo sentido${reg.hist.n < 5 ? ' (amostra insuficiente — não constitui evidência robusta)' : (reg.hist.n < 10 ? ' (amostra histórica limitada)' : '')}: ` +
      reg.hist.ativos.slice(0, 5).map((a) => `${a.n} subiu em ${a.sobe} de ${a.amostra} com mediana de ${a.pb ? sinal(a.mediana, 1) + ' pb' : sinal(a.mediana) + '%'}`).join('; ') +
      '. Frequência passada não constitui previsão nem garantia.'
    : (e.n > 0 ? `Amostra histórica limitada (${e.n} divulgações com consenso) ou surpresa pequena demais para histórico condicional.` : 'Sem série histórica comparável disponível.');
  const reacaoResumo = lista(reg.reacao).length
    ? reg.reacao.map((x) => `${x.n} ${x.pb ? sinal(x.v, 1) + ' pb' : sinal(x.v) + '%'}`).join('; ') + (reg.reacao[0]?.hora ? ` (até ${reg.reacao[0].hora})` : '')
    : 'Ainda sem cotações pós-divulgação suficientes.';
  const le = reg.leitura || {};
  const interpretacao = le.interpretacao || le.texto || (e.surpresa == null
    ? 'Sem consenso publicado, ainda não existem evidências suficientes para inferir impacto direcional isolado.'
    : `O resultado ${e.surpresa > 0 ? 'acima' : e.surpresa < 0 ? 'abaixo' : 'em linha com'} o consenso é compatível com reprecificação condicional, mas exige confirmação no comportamento dos ativos.`);
  const conclusao = le.conclusao || (classificacao.codigo === 'REAÇÃO INCOMPLETA' || classificacao.codigo === 'CONFLITO MACRO'
    ? `Classificação ${classificacao.codigo}: ${classificacao.justificativa} Ainda não confirma uma direção única.`
    : `Classificação ${classificacao.codigo}: ${classificacao.justificativa}`);
  const plantaoElegivel = Boolean(reg.grande || (e.z != null && Math.abs(e.z) >= 1.5));
  const correlacao_id = reg.correlacao_id || gerarCorrelacaoId(reg, Number.isFinite(em) ? em : Date.now());
  const revisao_munger = executarRevisaoCriticaMunger(reg, {
    ...estrutura_4, classificacao, confianca, mudanca_economica: mudanca, validacao, qualidade_dados, munger,
  }, { classificacao, mudanca, validacao, qualidadeDados: qualidade_dados, munger });
  const integracao_schwartz_munger = sintetizarSchwartzEMunger(reg, estrutura_4, revisao_munger);
  const hierarquia_editorial = montarHierarquiaEditorialV1625(reg, {
    estrutura_4, classificacao, confianca, mudanca,
    canaisTransmissao: reg.canais_transmissao || null,
    historicoResumo: histResumo,
    revisaoMunger: revisao_munger,
    gate: gate_editorial,
    limitacoes: auditoria?.limitacoes || [],
    interpretacao,
    conclusao,
  });
  const ressalvas_detalhadas = formatarRessalvasEditoriaisDetalhadas(gate_editorial);
  const alerta_inteligente = classificarAlertaInteligente(reg, {
    classificacao, gate_editorial, qualidade_dados, chave_idempotencia: `${reg.id}:${reg.atual}`,
  });
  const acompanhamento_operacional = reg.acompanhamento_operacional || construirAcompanhamentoOperacional(
    reg,
    { estrutura_4, conclusao, correlacao_id },
    reg.observacoes_acompanhamento || {},
    { correlacaoId: correlacao_id },
  );
  const roteiro_radio = montarRoteiroRadioJornalistico(reg, {
    pais: NOME_PAIS[reg.p] || reg.p || '',
    indicador: reg.t || reg.orig || '',
    classificacao,
    estrutura_4,
    integracao_schwartz_munger,
    munger,
    mudanca_economica: mudanca,
    direcao_visual: mudanca.direcao_visual,
    hierarquia_editorial,
    interpretacao,
    conclusao,
    chave_idempotencia: `${reg.id}:${reg.atual}`,
    correlacao_id,
  }, { correlacaoId: correlacao_id });
  return {
    versao: 2,
    contrato_versao: 'v1625',
    correlacao_id,
    id: String(reg.id || ''),
    chave_idempotencia: `${reg.id}:${reg.atual}`,
    indicador: reg.t || reg.orig || '',
    pais: NOME_PAIS[reg.p] || reg.p || '',
    codigo_pais: reg.p || '',
    em: reg.em,
    hora_brasilia: Number.isFinite(em) ? horaSp(em) : '',
    fato: `${reg.t || reg.orig} veio em ${v(reg.atual)}${reg.per ? ' (' + reg.per + ')' : ''}${validacao.preliminar ? ' [preliminar]' : validacao.revisado ? ' [revisado]' : ''}; anterior em ${v(reg.ant)}.`,
    expectativa: reg.proj != null ? `Consenso esperado de ${v(reg.proj)}.` : 'Sem consenso publicado.',
    surpresa: surpStr,
    amostra_n: e.n ?? 0,
    amostra_pequena: e.pequena ?? ((e.n ?? 0) < 10),
    historico: histResumo,
    reacao_atual: reacaoResumo,
    classificacao,
    interpretacao,
    conclusao,
    confirma: le.confirma || '',
    invalida: le.invalida || '',
    risco: le.risco || '',
    direcao_visual: mudanca.direcao_visual,
    mudanca_economica: mudanca,
    confianca,
    munger,
    eventos_relacionados: relacao,
    estrutura_4,
    estrutura_10,
    auditoria,
    temporal: validacao.temporal,
    validacao,
    plantao_elegivel: plantaoElegivel,
    qualidade_dados,
    matriz_cobertura,
    gate_editorial,
    ressalvas_detalhadas,
    hierarquia_editorial,
    integracao_schwartz_munger,
    roteiro_radio,
    acompanhamento_operacional,
    alerta_inteligente,
    estado_publicacao: reg.estado_publicacao || ESTADOS_PUBLICACAO.EM_PROCESSAMENTO,
    status: { telegram: statusTelegram, radio: roteiro_radio?.audio_status === 'falha_sintese' ? 'falha' : 'disponivel' },
  };
}

/** Mensagem do Telegram (HTML) — v1417: identidade visual com setas, sem bolinhas coloridas,
 * omissão completa de reação sem cotações suficientes, Schwartz em 4 blocos e Munger específico. */
export function montarAlerta(reg, agora = Date.now()) {
  const L = [];
  const v = (x) => fmtValor(x, reg.un, reg.escala);
  const e = reg.est || {};
  const s20 = reg.schwartz20 || montarAnaliseSchwartz20(reg);
  const mud = s20.mudanca_economica;
  const dv = s20.direcao_visual || mud?.direcao_visual || classificarDirecaoVisual(reg, mud);
  const cls = s20.classificacao;
  const exibirReacao = Boolean(cls?.exibir_reacao);

  // Cabeçalho limpo: bandeira + nome + período
  const perTxt = reg.per ? ` · ${esc(reg.per)}` : '';
  L.push(`${BANDEIRA[reg.p] || '🌐'} <b>${esc(reg.t)}</b>${perTxt}`);
  L.push('');

  // Números em linhas separadas (Atual / Previsão / Anterior + revisão quando relevante)
  L.push(`Atual: <code>${esc(v(reg.atual))}</code>`);
  L.push(`Previsão: <code>${reg.proj != null ? esc(v(reg.proj)) : 'Não disponível'}</code>`);
  const revTxt = mud?.revisao?.houve ? ` <i>(revisado de ${esc(v(mud.revisao.anterior_original))})</i>` : '';
  L.push(`Anterior: <code>${esc(v(reg.ant))}</code>${revTxt}`);
  L.push('');

  // Classificação principal com setas/símbolos (zero bolinhas coloridas)
  L.push(`<b>${esc(dv.simbolo)} ${esc(dv.rotulo)}</b>`);

  if (e.surpresa != null) {
    const rDesv = rotuloDesvio(e.surpresa, e.z, true);
    const tam = rDesv ? ` (${rDesv})` : '';
    const desde = e.maiorDesde === 'nunca'
      ? `; maior nesse sentido em ${e.n} divulgações desde ${mesAno(Date.parse(e.desde))}`
      : e.maiorDesde ? `; maior nesse sentido desde ${mesAno(Date.parse(e.maiorDesde))}` : '';
    const casasSurp = reg.un === '%' ? 2 : (Math.abs(Math.round(e.surpresa * 100) % 10) > 0 ? 2 : (RE_MOEDA.test(String(reg.un || '')) || /^(?:B|M|T)$/i.test(String(reg.escala || '')) ? 1 : (Number.isInteger(e.surpresa) || Math.abs(e.surpresa) >= 100 ? 0 : 2)));
    const deltaHum = /^(?:M|B|T)$/i.test(String(reg.escala || '')) && Math.abs(Number(e.surpresa)) > 0 && Math.abs(Number(e.surpresa)) < 1 ? ` · ${formatarDeltaHumano(e.surpresa, reg.escala, reg.un)}` : '';
    L.push(`Surpresa: <code>${sinal(e.surpresa, casasSurp)}${reg.un === '%' ? ' p.p.' : reg.escala ? reg.escala : ''}</code>${deltaHum}${tam}${desde}`);
  } else {
    L.push('<i>Sem consenso publicado. Comparação realizada somente com o período anterior.</i>');
  }

  // Diferenciação de nível de índice absoluto vs taxa percentual
  if (mud?.tipo_metrica === 'nivel_indice' && mud.variacao_pct_sobre_anterior != null) {
    L.push(`<i>Nível de índice (${dv.variacao_anterior?.simbolo || '→'} ${sinal(mud.variacao_pct_sobre_anterior, 2)}% frente ao anterior).</i>`);
  }

  if (s20.eventos_relacionados?.consolidado && s20.eventos_relacionados.resumo_relacao) {
    L.push(`<b>Eventos relacionados:</b> ${esc(s20.eventos_relacionados.resumo_relacao)}`);
  }

  // Reação do mercado: EXIBIR SOMENTE quando houver cotações pós-divulgação suficientes (validos >= 2)
  if (exibirReacao) {
    const reacaoValida = lista(reg.reacao).filter((x) => x && Number.isFinite(Number(x.v)));
    L.push('', '<b>Reação do mercado</b> (antes × depois)');
    L.push(reacaoValida.map((x) => `${esc(x.n)} <code>${x.pb ? sinal(x.v, 1) + ' pb' : sinal(x.v) + '%'}</code>`).join(' · ') + (reacaoValida[0]?.hora ? ` <i>(até ${esc(reacaoValida[0].hora)})</i>` : ''));
    const compNomes = (cls.ativos_compativeis || []).map((a) => a.n).join(', ');
    const contNomes = (cls.ativos_contrarios || []).map((a) => a.n).join(', ');
    const cob = cls.cobertura;
    const confReac = s20.confianca?.dimensoes?.reacao_mercado;
    const rotReacao = cls.codigo === 'REAÇÃO INCOMPLETA' ? (cls.categoria_v2 && cls.categoria_v2 !== 'REAÇÃO INCOMPLETA' ? cls.categoria_v2 : 'INCONCLUSIVO') : cls.codigo;
    L.push(`<b>Classificação da reação:</b> <code>${esc(rotReacao)}</code> · <b>Leitura dos ativos:</b> <code>${esc(cls.veredito_ativos)}</code>`);
    if (compNomes) L.push(`• Compatíveis: ${esc(compNomes)}`);
    if (contNomes) L.push(`• Contrários: ${esc(contNomes)}`);
    L.push(`<i>Cobertura: ${cob.validos}/${cob.consultados} ativos válidos${confReac ? ` · Confiança na reação: ${esc(confReac.nivel)} (${confReac.score}/100)` : ''}.</i>`);
  }

  // Confiança separada em dimensões (sem penalizar interpretação pela falta de cotações)
  const dims = s20.confianca?.dimensoes;
  if (dims) {
    const pConf = [
      `Dados: <code>${esc(dims.dados.nivel)}</code>`,
      `Interpretação: <code>${esc(dims.interpretacao_economica.nivel)}</code>`,
    ];
    if (exibirReacao && dims.reacao_mercado?.disponivel) {
      pConf.push(`Reação: <code>${esc(dims.reacao_mercado.nivel)}</code>`);
    }
    L.push(`<b>Confiança:</b> ${pConf.join(' · ')}`);
  }

  // Histórico condicional (quando válido)
  if (reg.hist?.ativos?.length) {
    L.push('', `<b>Histórico</b> (${reg.hist.n} divulgações no mesmo sentido desde ${esc(mesAno(Date.parse(e.desde)))})`);
    for (const a of reg.hist.ativos.slice(0, 5)) {
      L.push(`• ${esc(a.n)}: subiu em ${a.sobe} de ${a.amostra} · mediana <code>${a.pb ? sinal(a.mediana, 1) + ' pb' : sinal(a.mediana) + '%'}</code>`);
    }
    L.push(reg.hist.n < 10 ? '<i>Amostra pequena: frequência passada, não garantia.</i>' : '<i>Frequência passada, não garantia.</i>');
  }

  // Análise Macroeconômica do Schwartz em 4 blocos obrigatórios + Munger específico
  const le = reg.leitura;
  const e4 = s20.estrutura_4;
  if (le?.texto) {
    const _san = (txt) => sanitizarEscalaIA(txt, reg.escala);
    L.push('', '🧠 <b>Leitura do Schwartz</b> <i>(gerada por IA · estilo desk macro)</i>');
    if (e4?.fato) L.push(`<b>FATO</b>\n${esc(_san(e4.fato))}`);
    L.push(`<b>INTERPRETAÇÃO</b>\n${esc(_san(e4?.interpretacao || le.interpretacao || le.texto))}`);
    if (exibirReacao && e4?.reacao_mercado) {
      L.push(`<b>REAÇÃO DO MERCADO</b>\n${esc(_san(e4.reacao_mercado))}`);
    }
    L.push(`<b>CONCLUSÃO</b>\n${esc(_san(e4?.conclusao || le.conclusao || le.texto))}`);
    const riscos = lista(s20.munger?.riscos_concretos);
    if (le.risco || riscos.length) {
      L.push(`<b>Munger — O que pode dar errado</b>\n${esc(_san(le.risco || riscos[0]))}`);
    }
  }

  const ressalvasGate = lista(s20.gate_editorial?.ressalvas_visiveis);
  if (s20.gate_editorial?.status === 'APROVADO COM RESSALVAS' && ressalvasGate.length) {
    L.push('', `<b>Ressalvas editoriais (${esc(s20.gate_editorial.status)}):</b>`);
    for (const rv of ressalvasGate.slice(0, 3)) {
      L.push(`• ${esc(rv)}`);
    }
  }

  L.push('', `<i>${/^IBGE/.test(String(reg.fonte || '')) ? 'Resultado: IBGE; consenso: TradingView' : 'Calendário: TradingView'}. Reação: TradingView; histórico: Yahoo. ${esc(horaSp(agora))} (BRT). Informativo, sem recomendação.</i>`);
  return L.join('\n');
}

/* ---------- efeitos (KV, rede) ---------- */
const UA = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' };
async function calendario(f, de, ate, pais) {
  const u = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(new Date(de).toISOString())}&to=${encodeURIComponent(new Date(ate).toISOString())}&countries=${pais}`;
  const r = await f(u, { headers: UA, signal: AbortSignal.timeout(12e3) });
  if (!r.ok) throw new Error('calendário ' + r.status);
  const j = await r.json();
  return lista(j?.result ?? j);
}
async function ipcaIbge(f, periodo) {
  if (!/^\d{6}$/.test(String(periodo || ''))) return null;
  const r = await f(`https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/${periodo}/variaveis/63|2265?localidades=N1[all]`, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10e3) });
  if (!r.ok) throw new Error('ibge ' + r.status);
  return r.json();
}
/** Divulgações anteriores do mesmo indicador (até 5 anos), cache de 20 dias no KV. */
async function historicoEvento(env, f, ev) {
  const chave = KV_HIST + ev.p + '|' + ev.orig;
  const c = await env.NEWS_CACHE.get(chave, 'json').catch(() => null);
  if (c && Date.now() - c.em < 20 * 86400e3) return c.itens;
  const itens = [];
  const fim = Date.parse(ev.em) - 3600e3;
  for (let a = 0; a < 5; a++) {
    const ate = fim - a * 365 * 86400e3, de = ate - 365 * 86400e3;
    try {
      for (const r of await calendario(f, de, ate, ev.p)) {
        const x = eventoTV(r);
        if (x && x.orig === ev.orig && x.atual != null) itens.push({ em: x.em, atual: x.atual, proj: x.proj });
      }
    } catch { break; }
  }
  itens.sort((x, y) => x.em.localeCompare(y.em));
  const uniq = [...new Map(itens.map((x) => [x.em, x])).values()];
  await env.NEWS_CACHE.put(chave, JSON.stringify({ em: Date.now(), itens: uniq }), { expirationTtl: 40 * 86400 }).catch(() => {});
  return uniq;
}
/** Série diária de 5 anos do Yahoo, compacta, cache de 1 dia. */
async function serieDiaria(env, f, y) {
  const chave = KV_SERIE + y;
  const c = await env.NEWS_CACHE.get(chave, 'json').catch(() => null);
  if (c && Date.now() - c.em < 86400e3) return c.s;
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const r = await f(`https://${host}/v8/finance/chart/${encodeURIComponent(y)}?range=5y&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
      if (!r.ok) continue;
      const j = await r.json(), res = j?.chart?.result?.[0];
      const ts = lista(res?.timestamp), cl = lista(res?.indicators?.quote?.[0]?.close);
      const s = ts.map((t, i) => [t, cl[i]]).filter((x) => x[1] > 0).map(([t, v]) => [t, Math.round(v * 1e4) / 1e4]);
      if (s.length > 100) { await env.NEWS_CACHE.put(chave, JSON.stringify({ em: Date.now(), s }), { expirationTtl: 3 * 86400 }).catch(() => {}); return s; }
    } catch { /* tenta o outro host */ }
  }
  return c?.s || null;
}
/** P-10: Trunca HTML do Telegram sem cortar no meio de tags nem deixar tags abertas. */
export function cortarHtmlTelegramSeguro(html, limite = 4000) {
  const s = String(html || '');
  if (s.length <= limite) return s;
  const margem = Math.max(200, limite - 48);
  let sub = s.slice(0, margem);
  // Evita cortar no meio de uma tag HTML (ex.: "<b" ou "</cod")
  const ultimoAbre = sub.lastIndexOf('<');
  const ultimoFecha = sub.lastIndexOf('>');
  if (ultimoAbre > ultimoFecha) sub = sub.slice(0, ultimoAbre);
  // Prefere cortar em quebra de linha ou espaço
  const nl = sub.lastIndexOf('\n');
  if (nl >= Math.floor(margem * 0.6)) sub = sub.slice(0, nl);
  else sub = sub.replace(/\s+\S*$/, '');
  sub = sub.trimEnd();
  // Fecha quaisquer tags HTML de formatação do Telegram ainda abertas
  const pilha = [];
  const tags = sub.matchAll(/<(\/)?(b|i|code|u|s|pre|a)\b[^>]*>/gi);
  for (const m of tags) {
    const fechando = Boolean(m[1]);
    const nome = m[2].toLowerCase();
    if (!fechando) pilha.push(nome);
    else {
      const idx = pilha.lastIndexOf(nome);
      if (idx >= 0) pilha.splice(idx, 1);
    }
  }
  const fechamento = pilha.reverse().map((t) => `</${t}>`).join('');
  return `${sub}${fechamento}`;
}

async function enviarTelegram(token, chatId, html, f) {
  const textoSeguro = cortarHtmlTelegramSeguro(html, 4000);
  const r = await f(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: textoSeguro, parse_mode: 'HTML', disable_web_page_preview: true }),
    signal: AbortSignal.timeout(12e3),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.description || 'Telegram ' + r.status);
  return j.result?.message_id || null;
}
const itensMercado = (m) => lista(m?.mercados?.grupos).flatMap((g) => lista(g?.itens));

const ATIVOS_REF_PAIS = Object.freeze({
  BR: ['WDO (Dólar Futuro)', 'Curva DI (Juros Futuros)', 'IBOV / WIN'],
  US: ['DXY', 'US10Y', 'S&P 500', 'Petróleo / Ouro'],
  CN: ['USD/CNH', 'DXY', 'Minério de Ferro / Petróleo', 'S&P 500'],
  EU: ['EUR/USD', 'Bund 10Y / Yields Zona do Euro', 'DXY'],
  DE: ['EUR/USD', 'Bund 10Y', 'DXY'],
  GB: ['GBP/USD', 'Gilt 10Y', 'DXY'],
  JP: ['USD/JPY', 'JGB 10Y', 'DXY'],
});

const URL_DOSSIE_10 = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/dossie-macro-10.json';
const URL_MACRO_GLOBAL = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-global.json';

async function carregarContextoCentralV1551(f) {
  const getJson = async (u) => {
    try {
      const r = await f(u, { signal: AbortSignal.timeout(6000), cf: { cacheTtl: 3600 } });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  };
  const [dossie10, macroGlobal] = await Promise.all([getJson(URL_DOSSIE_10), getJson(URL_MACRO_GLOBAL)]);
  return { dossie10, macroGlobal };
}

/** v1551: Captura janelas fixas de reação pós-divulgação (15m e 60m) nos registros recentes. */
export function capturarJanelasReacaoV1551(regs, itens, ms) {
  let mudou = false;
  for (const r of lista(regs)) {
    const t = Date.parse(r?.em || '');
    const snap = r?.pre_evento?.snap;
    if (!Number.isFinite(t) || !snap || typeof snap !== 'object') continue;
    const min = (ms - t) / 60e3;
    if (min < 12 || min > 85) continue;
    r.reacao_janelas ||= {};
    if (min >= 12 && min <= 25 && !r.reacao_janelas.m15) {
      const rx = reacaoAgora(snap, itens, t);
      if (rx.length) { r.reacao_janelas.m15 = { capturado_em: new Date(ms).toISOString(), min: Math.round(min), ativos: rx }; mudou = true; }
    }
    if (min >= 55 && min <= 80 && !r.reacao_janelas.m60) {
      const rx = reacaoAgora(snap, itens, t);
      if (rx.length) { r.reacao_janelas.m60 = { capturado_em: new Date(ms).toISOString(), min: Math.round(min), ativos: rx }; mudou = true; }
    }
  }
  return mudou;
}

/** Soma N dias úteis a um timestamp UTC (para horizontes D+1 e D+5 do placar). */
export function somarDiasUteisUtc(ms, diasUteis) {
  let cur = ms, rest = Math.max(0, diasUteis | 0);
  while (rest > 0) {
    cur += 864e5;
    const w = new Date(cur).getUTCDay();
    if (w >= 1 && w <= 5) rest--;
  }
  return cur;
}

/** Leitura do Schwartz (e, em evento grande, a linha do Munger) pelo Worker do Conselho. Falha → null. */
async function leituraConselho(env, reg, memo) {
  const c = env.CONSELHO;
  if (!c || typeof c.leituraMacro !== 'function') return null;
  const _deltas1612 = montarDeltasHumanos(reg, reg.mudanca || analisarMudancaEconomica(reg, [], reg.est));
  const _wire1612 = await buscarContextoWire(env, reg.p, 3).catch(() => []);
  const payload = {
    modo: 'pos_divulgacao',
    idioma_obrigatorio: 'pt-BR',
    evento: { pais: NOME_PAIS[reg.p] || reg.p, codigo_pais: reg.p, titulo: reg.t, titulo_original: reg.orig, periodo: reg.per, hora_brasilia: horaSp(Date.parse(reg.em)) },
    numeros: { veio: reg.atual, esperado: reg.proj, anterior: reg.ant, unidade: reg.un, escala: reg.escala },
    surpresa: reg.est ? { valor: reg.est.surpresa, unidade_diferenca: reg.un === '%' ? 'p.p.' : (reg.escala || reg.un || ''), desvios: reg.est.z, amostra: reg.est.n, amostra_pequena: reg.est.pequena } : null,
    mudanca_economica: reg.mudanca || analisarMudancaEconomica(reg, [], reg.est),
    temporal: reg.validacao?.temporal || null,
    validacao_dados: reg.validacao || null,
    classificacao_preliminar: classificarReacaoMacro(reg),
    confianca_preliminar: calcularConfiancaAnalise(reg, reg.validacao || validarDadoMacro(reg, []), classificarReacaoMacro(reg)),
    eventos_relacionados: reg.relacao || null,
    eventos_concorrentes: lista(reg.eventos_concorrentes),
    reacao_agora: reg.reacao, historico_mesmo_sentido: reg.hist, memoria_do_conselheiro: memo,
    serie_historica_recente: reg.serie_historica_recente || null,
    validacao_cruzada_fonte: { realizada: false, fonte_primaria: reg.fonte || 'TradingView' },
    dossie_economico: reg.dossie_economico || null,
    ativos_referencia_pais: ATIVOS_REF_PAIS[reg.p] || ATIVOS_REF_PAIS.US,
    ativos_validos_para_direcao: ATIVOS.map((a) => a.k), evento_grande: reg.grande,
    deltas_humanos: _deltas1612,
    regras_estilo_mesa: regrasEstiloMesa(reg, _deltas1612, lista(reg.eventos_concorrentes), _wire1612),
  };
  try {
    const r = await Promise.race([c.leituraMacro(payload, numerosPermitidos(reg)), new Promise((ok) => setTimeout(() => ok(null), 25e3))]);
    return r && r.texto ? r : null;
  } catch { return null; }
}
const GRANDE = /nonfarm|payroll|\bCPI\b|consumer price|interest rate|fed |fomc|copom|selic|gdp|ipca|pce/i;

/**
 * Fase 3 (Seções 6, 7 e 8): Publicação controlada, atômica e recuperável sem duplicação.
 * Executa validação pré-publicação (Gate P0/P1/P2), consistência entre canais (Telegram/App/PDF),
 * bloqueio automático para relatórios inválidos, idempotência por evento+valor e recuperação parcial.
 */
export async function executarPublicacaoControlada({
  reg,
  env,
  f = fetch,
  ms = Date.now(),
  gerarPdf = null,
  regsExistentes = null,
  lockAnterior = undefined,
  fontesConsultadas = null,
  indicadoresRecebidos = null,
  traceId = null,
} = {}) {
  const tid = traceId || `schwartz:${reg?.id || 'sem_id'}:${ms}`;
  const kv = env?.NEWS_CACHE || null;
  const lockKey = KV_ENV + reg?.id;
  const lockPrev = lockAnterior !== undefined
    ? lockAnterior
    : (kv ? await kv.get(lockKey, 'json').catch(() => null) : null);

  // 1. Idempotência: se mesmo evento + mesmo valor já foi publicado integralmente, não duplica
  const mesmoValor = lockPrev && lockPrev.atual != null && reg?.atual != null && Number(lockPrev.atual) === Number(reg.atual);
  if (mesmoValor && lockPrev.estado_publicacao === ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE) {
    return {
      status: 'ja_publicado',
      duplicado_evitado: true,
      estado_publicacao: ESTADOS_PUBLICACAO.PUBLICADO_INTEGRALMENTE,
      canais: lockPrev.canais || {},
      gate: lockPrev.gate || null,
      telegram_enviado: Boolean(lockPrev.canais?.telegram?.ok),
      trace_id: lockPrev.trace_id || tid,
    };
  }

  // Se o evento foi atualizado (novo valor), descarta canais antigos para não publicar conteúdo obsoleto
  const canaisPrevios = (mesmoValor && lockPrev?.estado_publicacao === ESTADOS_PUBLICACAO.PUBLICADO_PARCIALMENTE)
    ? (lockPrev.canais || {})
    : {};

  // 2. Estado: em_validacao — monta artefatos dos canais e roda Gate Editorial
  reg.trace_id = tid;
  reg.estado_publicacao = ESTADOS_PUBLICACAO.EM_VALIDACAO;
  if (!reg.schwartz20) reg.schwartz20 = montarAnaliseSchwartz20(reg, 'pendente');

  const telegramHtml = montarAlerta(reg, ms);
  let pdfPayload = null;
  let erroPdf = null;
  const temCanalPdf = typeof gerarPdf === 'function';
  if (temCanalPdf) {
    if (canaisPrevios.pdf?.ok) {
      pdfPayload = canaisPrevios.pdf.resumo || { paginas: 1, bytes: 1024, texto: telegramHtml.replace(/<[^>]+>/g, ' '), atual: reg.atual, consenso: reg.proj, anterior: reg.ant };
    } else {
      try {
        pdfPayload = await gerarPdf(reg, reg.schwartz20);
      } catch (err) {
        erroPdf = String(err?.message || err).slice(0, 120);
        pdfPayload = { status: 'falha', erro: erroPdf, paginas: 0, bytes: 0, texto: '' };
      }
    }
  }

  const consistencia = validarConsistenciaCanais({
    canonico: reg,
    telegramHtml,
    pdf: (temCanalPdf && !erroPdf) ? pdfPayload : null,
  });

  const gate = avaliarGateEditorialPrePublicacao({
    reg,
    s20: reg.schwartz20,
    qualidadeDados: diagnosticarQualidadeDados(reg, { agoraMs: ms }),
    matrizCobertura: reg.schwartz20.matriz_cobertura,
    consistenciaCanais: consistencia,
    telegramHtml,
    pdf: (temCanalPdf && !erroPdf) ? pdfPayload : null,
    agoraMs: ms,
  });

  reg.gate_editorial = gate;
  reg.consistencia_canais = consistencia;
  reg.schwartz20.gate_editorial = gate;
  reg.schwartz20.ressalvas_detalhadas = formatarRessalvasEditoriaisDetalhadas(gate);
  reg.schwartz20.alerta_inteligente = classificarAlertaInteligente(reg, reg.schwartz20);
  if (reg.schwartz20.hierarquia_editorial?.nivel_3_evidencias_limitacoes) {
    reg.schwartz20.hierarquia_editorial.nivel_3_evidencias_limitacoes.ressalvas_editoriais = reg.schwartz20.ressalvas_detalhadas;
  }
  const telegramHtmlFinal = (gate.status === 'APROVADO COM RESSALVAS' && lista(gate.ressalvas_visiveis).length)
    ? montarAlerta(reg, ms)
    : telegramHtml;
  if (reg.schwartz20.auditoria) {
    reg.schwartz20.auditoria.gate_editorial = gate;
    reg.schwartz20.auditoria.consistencia_canais = consistencia;
    reg.schwartz20.auditoria.trace_id = tid;
    reg.schwartz20.auditoria.correlacao_id = reg.schwartz20.correlacao_id || tid;
  }

  const salvarLog = async (logEntry) => {
    if (!kv) return;
    try {
      const logsAtuais = lista(await kv.get(KV_LOGS_EXEC, 'json').catch(() => null));
      await kv.put(KV_LOGS_EXEC, JSON.stringify([logEntry, ...logsAtuais].slice(0, 50)));
    } catch { /* log não interrompe fluxo */ }
  };

  // 3. Bloqueio obrigatório para relatórios BLOQUEADOS ou PENDENTES DE REVISÃO
  if (!gate.pode_publicar) {
    reg.estado_publicacao = ESTADOS_PUBLICACAO.BLOQUEADO;
    reg.schwartz20.estado_publicacao = ESTADOS_PUBLICACAO.BLOQUEADO;
    reg.schwartz20.status.telegram = 'bloqueado';
    const logBloq = criarRegistroExecucaoEditorial({
      reg,
      fontesConsultadas: fontesConsultadas || [reg.fonte || 'TradingView'],
      indicadoresRecebidos: indicadoresRecebidos || [reg.orig || reg.t || reg.id],
      gate,
      resultadosCanais: {},
      erros: gate.problemas.filter((p) => p.gravidade === 'P0' || p.gravidade === 'P1').map((p) => `${p.codigo}: ${p.descricao}`),
      traceId: tid,
      agoraMs: ms,
    });
    await salvarLog(logBloq);
    return {
      status: 'bloqueado',
      estado_publicacao: ESTADOS_PUBLICACAO.BLOQUEADO,
      gate,
      consistencia,
      canais: {},
      telegram_enviado: false,
      log: logBloq,
      trace_id: tid,
    };
  }

  // 4. Publicação controlada por canal com recuperação sem duplicidade
  reg.estado_publicacao = ESTADOS_PUBLICACAO.APROVADO;
  const resultadosCanais = {};
  const erros = [];

  // Canal Telegram
  const token = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  let telegramEnviado = false;
  if (token && chatId) {
    if (canaisPrevios.telegram?.ok) {
      telegramEnviado = true;
      resultadosCanais.telegram = { ...canaisPrevios.telegram, reutilizado_recuperacao: true };
      reg.schwartz20.status.telegram = 'enviado';
    } else {
      // v1791: a trava do KV não grava depois que o limite diário estoura; o D1 garante um envio só por evento e valor.
      const chaveRes = `dado-saiu:${reg?.id}:${reg?.atual}`;
      const res = env?.HISTORICO ? await reservarEnvio(env, chaveRes, ms).catch(() => ({ ok: true, via: 'nenhum' })) : { ok: true, via: 'nenhum' };
      if (!res.ok) {
        telegramEnviado = true;
        resultadosCanais.telegram = { ok: true, habilitado: true, reservado_antes: true, em: ms };
        reg.schwartz20.status.telegram = 'enviado';
      } else try {
        const msgId = await enviarTelegram(token, chatId, telegramHtmlFinal, f);
        telegramEnviado = true;
        resultadosCanais.telegram = { ok: true, habilitado: true, message_id: msgId, em: ms };
        reg.schwartz20.status.telegram = 'enviado';
        await fecharReserva(env, res, chaveRes, { estado: 'enviado', msgId: Number(msgId) || null });
      } catch (err) {
        await fecharReserva(env, res, chaveRes, { liberar: true });
        const msgErr = String(err?.message || err).slice(0, 100);
        reg.erroEnvio = msgErr;
        erros.push(`telegram: ${msgErr}`);
        resultadosCanais.telegram = { ok: false, habilitado: true, erro: msgErr, em: ms };
        reg.schwartz20.status.telegram = 'falha';
      }
    }
  } else {
    resultadosCanais.telegram = { ok: false, habilitado: false, motivo: 'nao_configurado' };
  }

  // Canal PDF (quando habilitado via gerador)
  if (temCanalPdf) {
    if (canaisPrevios.pdf?.ok) {
      resultadosCanais.pdf = { ...canaisPrevios.pdf, reutilizado_recuperacao: true };
      reg.schwartz20.status.pdf = 'gerado';
    } else if (erroPdf || !pdfPayload || Number(pdfPayload.paginas || 0) <= 0) {
      const msgPdf = erroPdf || 'pdf_incompleto';
      erros.push(`pdf: ${msgPdf}`);
      resultadosCanais.pdf = { ok: false, habilitado: true, erro: msgPdf, em: ms };
      reg.schwartz20.status.pdf = 'falha';
    } else {
      resultadosCanais.pdf = { ok: true, habilitado: true, paginas: pdfPayload.paginas, bytes: pdfPayload.bytes ?? null, em: ms };
      reg.schwartz20.status.pdf = 'gerado';
    }
  }

  // Canal App / KV (persistência do registro canônico)
  if (kv) {
    if (canaisPrevios.app_kv?.ok && !erros.length) {
      resultadosCanais.app_kv = { ...canaisPrevios.app_kv, reutilizado_recuperacao: true };
    } else {
      try {
        const regs = Array.isArray(regsExistentes) && regsExistentes.length
          ? regsExistentes
          : lista(await kv.get(KV_LISTA, 'json').catch(() => null));
        // Calcula estado preliminar antes de gravar no KV
        const estadoPrelim = calcularEstadoPublicacaoCanais({
          gateStatus: gate.status,
          resultadosCanais: { ...resultadosCanais, app_kv: { ok: true, habilitado: true, em: ms } },
        });
        reg.estado_publicacao = estadoPrelim;
        reg.schwartz20.estado_publicacao = estadoPrelim;
        if (reg.schwartz20.auditoria) reg.schwartz20.auditoria.estado_publicacao = estadoPrelim;
        await kv.put(KV_LISTA, JSON.stringify([reg, ...regs.filter((r) => r.id !== reg.id)].slice(0, MAX_LISTA)));
        resultadosCanais.app_kv = { ok: true, habilitado: true, em: ms };
      } catch (err) {
        const msgKv = String(err?.message || err).slice(0, 100);
        erros.push(`app_kv: ${msgKv}`);
        resultadosCanais.app_kv = { ok: false, habilitado: true, erro: msgKv, em: ms };
      }
    }
  }

  const estadoPublicacao = calcularEstadoPublicacaoCanais({ gateStatus: gate.status, resultadosCanais });
  reg.estado_publicacao = estadoPublicacao;
  reg.schwartz20.estado_publicacao = estadoPublicacao;
  if (reg.schwartz20.auditoria) reg.schwartz20.auditoria.estado_publicacao = estadoPublicacao;

  // Atualiza trava/estado no KV para idempotência e recuperação parcial
  if (kv) {
    await kv.put(lockKey, JSON.stringify({
      em: ms,
      enviado: telegramEnviado,
      atual: reg.atual,
      modo: 'pos_divulgacao',
      estado_publicacao: estadoPublicacao,
      canais: resultadosCanais,
      trace_id: tid,
    }), { expirationTtl: 30 * 86400 }).catch(() => {});
  }

  const logExec = criarRegistroExecucaoEditorial({
    reg,
    fontesConsultadas: fontesConsultadas || [reg.fonte || 'TradingView'],
    indicadoresRecebidos: indicadoresRecebidos || [reg.orig || reg.t || reg.id],
    gate,
    resultadosCanais,
    erros,
    traceId: tid,
    agoraMs: ms,
  });
  await salvarLog(logExec);

  return {
    status: telegramEnviado ? 'enviado' : (estadoPublicacao === ESTADOS_PUBLICACAO.FALHA_PUBLICACAO ? 'falha' : 'registrado'),
    estado_publicacao: estadoPublicacao,
    gate,
    consistencia,
    canais: resultadosCanais,
    telegram_enviado: telegramEnviado,
    log: logExec,
    trace_id: tid,
  };
}

/** Rodada do cron (a cada 2 min). Retorna o que fez (para testes). */
export async function cronDadoSaiu(ms, env, f = fetch, buscarLocal = null) {
  if (!env?.NEWS_CACHE || typeof buscarLocal !== 'function') return [];
  const agenda = await env.NEWS_CACHE.get('diario:agenda:v1:0', 'json').catch(() => null);
  const { pre, pos } = candidatos(agenda, ms);
  const feitos = [];
  let mercado = null;
  const merc = async () => (mercado ||= await buscarLocal('/v1/mercado').then((r) => r.json()).catch(() => null));

  // v1551: captura janelas fixas 15m e 60m de eventos divulgados recentemente (mesmo sem novo evento na fila)
  const regsExistentes = lista(await env.NEWS_CACHE.get(KV_LISTA, 'json').catch(() => null));
  const temJanelaPendente = regsExistentes.some((r) => {
    const t = Date.parse(r?.em || '');
    const min = (ms - t) / 60e3;
    return Number.isFinite(t) && r?.pre_evento?.snap && min >= 12 && min <= 80 && (!r.reacao_janelas?.m15 || !r.reacao_janelas?.m60);
  });
  if (temJanelaPendente) {
    const itensJ = itensMercado(await merc());
    if (capturarJanelasReacaoV1551(regsExistentes, itensJ, ms)) {
      await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify(regsExistentes)).catch(() => {});
    }
  }

  if (!pre.length && !pos.length) return feitos;
  for (const e of pre) {
    const k = KV_PRE + e.id;
    if (await env.NEWS_CACHE.get(k).catch(() => null)) continue;
    const snap = snapshot(itensMercado(await merc()));
    if (Object.keys(snap).length) {
      await env.NEWS_CACHE.put(k, JSON.stringify({
        em: ms, snap,
        pre_evento: { consenso: e.proj ?? null, anterior: e.ant ?? null, titulo: e.t || e.orig || '', pais: e.p || '', horario_previsto: e.em || null },
      }), { expirationTtl: 86400 }).catch(() => {});
    }
    feitos.push({ id: e.id, status: 'snapshot' });
  }
  const gruposPos = agruparEventosRelacionados(pos);
  let ibge = null;
  for (const grupo of gruposPos) {
    const e = grupo.principal;
    const tPrinc = Date.parse(e.em);
    const concorrentes = pos.filter((o) => o && o.id !== e.id && !grupo.associados.some((a) => a.id === o.id) && Number.isFinite(Date.parse(o.em)) && Math.abs(Date.parse(o.em) - tPrinc) <= 30 * 60e3).map((o) => ({ id: o.id, p: o.p, t: o.t || o.orig, em: o.em }));
    const lock = KV_ENV + e.id;
    const lockObj = await env.NEWS_CACHE.get(lock, 'json').catch(() => null);
    if (lockObj?.fase === 'montando' && ms - Number(lockObj.em || 0) < 120e3) continue;
    const t = Date.parse(e.em);
    let ev = null;
    let calEventos = [];
    try {
      calEventos = (await calendario(f, t - 3600e3, t + 3600e3, e.p)).map(eventoTV).filter(Boolean);
      ev = calEventos.find((x) => x.id === String(e.id) || (x.orig === e.orig && x.em === e.em)) || null;
    } catch { /* tenta na próxima rodada */ }
    if ((!ev || ev.atual == null) && e.p === 'BR' && VAR_IPCA_IBGE[e.orig]) {
      ibge ||= ipcaIbge(f, periodoReferencia(e.em)).catch(() => null);
      ev = completarIpcaIbge(e, ev, await ibge);
    }
    if (!ev || ev.atual == null) { feitos.push({ id: e.id, status: 'sem_resultado' }); continue; }
    // Invalidação automática de cache: se o dado Veio foi preenchido agora ou mudou no feed, regenera em modo pós-divulgação.
    if (lockObj && lockObj.atual != null && Number(lockObj.atual) === Number(ev.atual)) continue;
    await env.NEWS_CACHE.put(lock, JSON.stringify({ em: ms, fase: 'montando', atual: ev.atual }), { expirationTtl: 30 * 86400 }).catch(() => {});
    const hist = await historicoEvento(env, f, ev).catch(() => []);
    const est = estatSurpresa(hist, ev.atual, ev.proj);
    let surpPaisAtual = null;
    try {
      const atual = est.z != null ? [{ p: ev.p, orig: ev.orig, em: ev.em, z: corta3(est.z) }] : [];
      const guard = await env.NEWS_CACHE.get(KV_SURP, 'json').catch(() => null);
      const novosPontos = juntarPontos(guard?.pontos, [...pontosSurpresa(ev.p, ev.orig, hist, ms), ...atual], ms);
      await env.NEWS_CACHE.put(KV_SURP, JSON.stringify({ em: ms, pontos: novosPontos })).catch(() => {});
      surpPaisAtual = indiceSurpresa(novosPontos, ms);
    } catch { /* índice é extra */ }
    const preReg = await env.NEWS_CACHE.get(KV_PRE + e.id, 'json').catch(() => null);
    const preSnap = preReg?.snap;
    const selecaoDetalhada = selecionarAtivosContextuaisDetalhado({ ...ev, t: e.t || ev.orig });
    const ativosContextuais = selecaoDetalhada.selecionados.map((x) => x.k);
    const reacaoDetalhada = preSnap
      ? avaliarReacaoAgoraDetalhada(preSnap, itensMercado(await merc()), t, { ativosPrioritarios: ativosContextuais, filtrarInativos: true, maxAtivos: 6 })
      : { validos: [], descartados: [], resumo_cobertura: { prioritarios_consultados: ativosContextuais.length, ativos_com_dados_validos: 0, sem_movimento_mercado_aberto: 0, mercado_fechado: 0, sem_dados: ativosContextuais.length, taxa_cobertura_valida: 0 } };
    const reacao = reacaoDetalhada.validos;
    const ativosEv = [...new Set([...ativosContextuais, 'dxy', 'us10y', 'spx'])].slice(0, 8);
    let histC = null;
    if (est.z != null && Math.abs(est.z) >= 0.15) {
      const series = {};
      const alvos = ATIVOS.filter((a) => ativosEv.includes(a.k) && a.y);
      await Promise.all(alvos.map(async (a) => { series[a.k] = await serieDiaria(env, f, a.y).catch(() => null); }));
      histC = historicoCondicional(hist, est, series, ativosEv);
    }
    const { dossie10, macroGlobal } = await carregarContextoCentralV1551(f).catch(() => ({ dossie10: null, macroGlobal: null }));
    const validacao = validarDadoMacro({ ...ev, t: e.t || ev.orig }, hist, reacao);
    const mudanca = analisarMudancaEconomica({ ...ev, t: e.t || ev.orig }, hist, est);
    const associadosEnriquecidos = grupo.associados.map((a) => {
      const evA = calEventos.find((x) => x.id === String(a.id) || (x.orig === a.orig && x.em === a.em)) || null;
      const atualA = evA?.atual ?? a.atual ?? null;
      const antA = evA?.ant ?? a.ant ?? null;
      const projA = evA?.proj ?? a.proj ?? null;
      const deltaA = atualA != null && antA != null ? Math.round((atualA - antA) * 1e6) / 1e6 : null;
      return {
        id: a.id, t: a.t || a.orig, orig: a.orig, em: a.em,
        ...(atualA != null ? { atual: atualA } : {}),
        ...(antA != null ? { ant: antA } : {}),
        ...(projA != null ? { proj: projA } : {}),
        ...(deltaA != null ? { delta: deltaA } : {}),
        un: evA?.un || a.un || '',
      };
    });
    const relacao = { consolidado: grupo.consolidado, evitou_dupla_contagem: grupo.evitou_dupla_contagem, associados: associadosEnriquecidos, resumo_relacao: grupo.resumo_relacao };
    const serie_historica_recente = resumirSerieHistorica(hist, 12);
    const simultaneosCruzados = detectarEventosSimultaneosCruzados({ ...ev, id: e.id, t: e.t || ev.orig }, pos, 30 * 60e3);
    const canaisTransmissao = avaliarCanaisTransmissao({ ...ev, t: e.t || ev.orig, mudanca }, reacao, mudanca);
    const comparacaoHistorica = compararReacaoComHistorico(reacao, histC, { eventosConcorrentes: concorrentes });
    const reg = {
      id: String(e.id), p: ev.p, t: e.t || ev.orig, orig: ev.orig, em: ev.em || e.em, per: ev.per, fonte: ev.fonte,
      atual: ev.atual, proj: ev.proj, ant: ev.ant, un: ev.un, escala: ev.escala,
      est, mudanca, relacao, eventos_concorrentes: concorrentes, eventos_simultaneos_cruzados: simultaneosCruzados,
      reacao, reacao_detalhada: reacaoDetalhada, selecao_contextual: selecaoDetalhada,
      canais_transmissao: canaisTransmissao, comparacao_historica: comparacaoHistorica, hist: histC,
      ...(serie_historica_recente ? { serie_historica_recente } : {}),
      validacao,
      ...(preReg ? { pre_evento: { ...(preReg.pre_evento || {}), snap: preSnap || null } } : {}),
      grande: GRANDE.test(ev.orig), modo: 'pos_divulgacao', votos: { up: 0, down: 0 },
    };
    reg.dossie_economico = construirDossieEconomicoV1551(reg, { dossie10, macroGlobal, surpPais: surpPaisAtual });
    const regs = regsExistentes.length ? regsExistentes : lista(await env.NEWS_CACHE.get(KV_LISTA, 'json').catch(() => null));
    reg.leitura = await leituraConselho(env, reg, memoria(regs, reg.orig));
    reg.schwartz20 = montarAnaliseSchwartz20(reg, 'pendente');
    // v1501: preço do ativo da direção no momento da leitura; o placar mede daqui até o horizonte (fechamento).
    if (reg.leitura?.direcao) { const rf = referenciaDirecao(reg.leitura.direcao, itensMercado(await merc()), ms, reacao); if (rf) reg.referenciaDirecao = rf; }
    const pubRes = await executarPublicacaoControlada({
      reg,
      env,
      f,
      ms,
      regsExistentes: regs,
      lockAnterior: lockObj,
      fontesConsultadas: [reg.fonte || 'TradingView', 'Yahoo Finance'],
      indicadoresRecebidos: [e.orig || e.t, ...associadosEnriquecidos.map((a) => a.orig || a.t)].filter(Boolean),
    });
    const enviado = Boolean(pubRes.telegram_enviado);
    for (const assoc of associadosEnriquecidos) {
      if (assoc.atual != null) {
        await env.NEWS_CACHE.put(KV_ENV + assoc.id, JSON.stringify({ em: ms, enviado, atual: assoc.atual, consolidado_em: String(e.id), modo: 'pos_divulgacao', estado_publicacao: pubRes.estado_publicacao }), { expirationTtl: 30 * 86400 }).catch(() => {});
      }
    }
    feitos.push({ id: e.id, status: pubRes.status === 'bloqueado' ? 'bloqueado' : (enviado ? 'enviado' : 'registrado') });
    // v1466: um dado completo por rodada. Dois na mesma rodada passavam do limite de requisições do Worker
    // ("Too many subrequests") e o Telegram falhava; o próximo sai na rodada seguinte, 2 minutos depois.
    break;
  }
  return feitos;
}

/** Depois do fechamento (cron, 19h–19h10 de Brasília, dias úteis): confere as direções em D0, D+1 e D+5 e soma o placar.
 * v1501: mede do preço no momento da leitura (referenciaDirecao) até o horizonte (fechamento do dia, ou do dia útil
 * seguinte para leitura feita depois das 19h). v1551: também mede continuidade/reversão em D+1 e D+5 pregões. */
export async function cronPlacar(ms, env, buscarLocal) {
  if (!env?.NEWS_CACHE || typeof buscarLocal !== 'function') return null;
  const regs = lista(await env.NEWS_CACHE.get(KV_LISTA, 'json').catch(() => null));
  const hoje = diaSp(ms);
  const devido = (r) => {
    if (r.resultado || !r.leitura?.direcao) return false;
    const em = Date.parse(r.em);
    if (r.referenciaDirecao) { const fim = Date.parse(r.referenciaDirecao.ate); return Number.isFinite(fim) && fim <= ms + 15 * 60e3 && ms - fim <= 4 * 864e5; }
    return diaSp(em) === hoje;
  };
  const devidoPosterior = (r, diasUteis, campo) => {
    if (!r?.referenciaDirecao || !r?.leitura?.direcao || r[campo]) return false;
    const baseFim = Date.parse(r.referenciaDirecao.ate);
    if (!Number.isFinite(baseFim)) return false;
    const alvo = somarDiasUteisUtc(baseFim, diasUteis);
    return alvo <= ms + 15 * 60e3 && ms - alvo <= 4 * 864e5;
  };
  // v1501: leituras antigas já conferidas pelo dia inteiro ganham a marca (a semana deixa de misturar as duas medidas)
  let marcou = false;
  for (const r of regs) if (r.resultado && !r.resultado.medida) { r.resultado.medida = 'dia_inteiro'; marcou = true; }
  const abertos = regs.filter(devido);
  const abertosD1 = regs.filter((r) => devidoPosterior(r, 1, 'horizonte_d1'));
  const abertosD5 = regs.filter((r) => devidoPosterior(r, 5, 'horizonte_d5'));
  const placarAntes = await env.NEWS_CACHE.get(KV_PLACAR, 'json').catch(() => null) || {};
  let placar = separarPlacarAntigo(placarAntes, hoje);
  const mudouPlacar = JSON.stringify(placar) !== JSON.stringify(placarAntes);
  if (!abertos.length && !abertosD1.length && !abertosD5.length) {
    if (marcou) await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify(regs)).catch(() => {});
    if (mudouPlacar) await env.NEWS_CACHE.put(KV_PLACAR, JSON.stringify(placar)).catch(() => {});
    return { conferidos: 0 };
  }
  const itens = itensMercado(await buscarLocal('/v1/mercado').then((r) => r.json()).catch(() => null));
  let n = 0, antigos = 0, nD1 = 0, nD5 = 0;
  for (const r of abertos) {
    if (r.referenciaDirecao) {
      const m = variacaoDesdePrevisao(r.referenciaDirecao, itens, ms);
      const res = m && conferirDirecao(r.leitura.direcao, m.v);
      if (!res) {
        // passou um dia do horizonte sem cotação perto dele: fecha sem contar (nem acerto nem erro)
        if (ms - Date.parse(r.referenciaDirecao.ate) > 864e5) r.resultado = { d1: null, acerto: null, nota: 'sem cotação perto do horizonte: não conta', medida: 'desde_previsao', em: new Date(ms).toISOString() };
        continue;
      }
      r.resultado = { ...res, medida: 'desde_previsao', de: { px: r.referenciaDirecao.px, em: r.referenciaDirecao.em }, ate: { px: m.px, em: m.em }, em: new Date(ms).toISOString() };
      placar = somarPlacar(placar, 'schwartz', r.orig, res.acerto, { pais: r.p, ativo: r.leitura.direcao.ativo, horizonte: 'd0' });
      n++;
      continue;
    }
    const a = ATIVOS.find((x) => x.k === r.leitura.direcao.ativo);
    const x = a && itens.find((i) => a.re.test(String(i?.s || '')));
    const res = conferirDirecao(r.leitura.direcao, num(x?.d1));
    if (!res) continue;
    r.resultado = { ...res, medida: 'dia_inteiro', em: new Date(ms).toISOString() };
    placar = somarPlacar(placar, 'schwartz_dia_inteiro', r.orig, res.acerto);
    antigos++;
  }
  // v1551: horizontes D+1 e D+5 pregões para medir continuidade vs reversão da tese do Schwartz
  for (const [listaH, diasUteis, campo, horKey] of [[abertosD1, 1, 'horizonte_d1', 'd1'], [abertosD5, 5, 'horizonte_d5', 'd5']]) {
    for (const r of listaH) {
      const alvo = somarDiasUteisUtc(Date.parse(r.referenciaDirecao.ate), diasUteis);
      const refAlvo = { ...r.referenciaDirecao, ate: new Date(alvo).toISOString() };
      const m = variacaoDesdePrevisao(refAlvo, itens, ms);
      const res = m && conferirDirecao(r.leitura.direcao, m.v);
      if (!res) continue;
      const d0Val = r.resultado?.d1;
      const continuidade = Number.isFinite(d0Val) && Math.abs(d0Val) >= 0.05 ? Math.sign(res.d1) === Math.sign(d0Val) : null;
      r[campo] = { ...res, continuidade, de: { px: r.referenciaDirecao.px, em: r.referenciaDirecao.em }, ate: { px: m.px, em: m.em }, em: new Date(ms).toISOString() };
      placar = somarPlacar(placar, 'schwartz', r.orig, res.acerto, { pais: r.p, ativo: r.leitura.direcao.ativo, horizonte: horKey });
      if (horKey === 'd1') nD1++; else nD5++;
    }
  }
  if (placar.schwartz) placar.schwartz.medida = 'desde_previsao';
  if (placar.schwartz_dia_inteiro) placar.schwartz_dia_inteiro.medida = 'dia_inteiro';
  await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify(regs)).catch(() => {});
  await env.NEWS_CACHE.put(KV_PLACAR, JSON.stringify(placar)).catch(() => {});
  return { conferidos: n, diaInteiro: antigos, ...(nD1 ? { d1: nD1 } : {}), ...(nD5 ? { d5: nD5 } : {}) };
}
export const placarDevido = (ms) => { const d = new Date(ms); const w = d.getUTCDay(); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); return w >= 1 && w <= 5 && m >= 1320 && m <= 1330; };

/** Rotas públicas: GET /v1/dados-saiu (lista + placar) e POST /v1/dados-saiu/voto {id, v: 1 | -1}. */
export async function rotaDadosSaiu(request, env, cors) {
  const u = new URL(request.url);
  const h = { 'Content-Type': 'application/json', ...cors };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' } });
  if (u.pathname === '/v1/dados-saiu/voto') {
    if (request.method !== 'POST') return new Response(JSON.stringify({ erro: 'metodo' }), { status: 405, headers: h });
    const ip = request.headers.get('CF-Connecting-IP') || 'x';
    if (env.REPLAY_LIMIT) { const { success } = await env.REPLAY_LIMIT.limit({ key: 'voto:' + ip }).catch(() => ({ success: true })); if (!success) return new Response(JSON.stringify({ erro: 'limite' }), { status: 429, headers: h }); }
    const b = await request.json().catch(() => ({}));
    const id = String(b?.id || '').slice(0, 40), v = b?.v === 1 ? 1 : b?.v === -1 ? -1 : 0;
    if (!id || !v) return new Response(JSON.stringify({ erro: 'dados' }), { status: 400, headers: h });
    const regs = lista(await env.NEWS_CACHE.get(KV_LISTA, 'json').catch(() => null));
    const r = regs.find((x) => x.id === id);
    if (!r) return new Response(JSON.stringify({ erro: 'nao_encontrado' }), { status: 404, headers: h });
    r.votos ||= { up: 0, down: 0 };
    if (v > 0) r.votos.up++; else r.votos.down++;
    await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify(regs)).catch(() => {});
    return new Response(JSON.stringify({ ok: true, votos: r.votos }), { headers: { ...h, 'Cache-Control': 'no-store' } });
  }
  const [regs, placar, sp] = await Promise.all([KV_LISTA, KV_PLACAR, KV_SURP].map((k) => env.NEWS_CACHE.get(k, 'json').catch(() => null)));
  return new Response(JSON.stringify({ versao: 1317, itens: lista(regs).slice(0, 40), placar: placar || {}, surpresa: indiceSurpresa(sp?.pontos, Date.now()) }), { headers: { ...h, 'Cache-Control': 'public, max-age=60' } });
}

/** v1317: bloco "Semana global" da Revista do Fim de Semana. Código monta; Dalio (IA do Conselho) lê o regime.
 * ciclo: placar do ciclo de juros global (macro-global.json do GitHub Actions), opcional. */
export async function semanaGlobal(env, ms, f = fetch) {
  if (!env?.NEWS_CACHE) return [];
  const [regs, placar, sp] = await Promise.all([KV_LISTA, KV_PLACAR, KV_SURP].map((k) => env.NEWS_CACHE.get(k, 'json').catch(() => null)));
  const rs = resumoSemana(regs, indiceSurpresa(sp?.pontos, ms), placar, ms);
  if (!rs.dados.length && !rs.paises.some((x) => x.v != null)) return [];
  let ciclo = null;
  try {
    const r = await f('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-global.json', { signal: AbortSignal.timeout(8000), cf: { cacheTtl: 3600 } });
    if (r.ok) {
      const j = await r.json(), c = { cortando: 0, subindo: 0, parado: 0 };
      let bce = false;
      for (const x of Object.values(j?.paises || {})) {
        const fa = x?.ciclo?.fase; if (!fa || x?.juros?.antigo) continue;
        if (x?.juros?.serie === 'XM') { if (bce) continue; bce = true; }
        if (fa in c) c[fa]++;
      }
      if (c.cortando + c.subindo + c.parado >= 5) ciclo = c;
    }
  } catch { /* sem ciclo */ }
  let dalio = null;
  const c = env.CONSELHO;
  if (c && typeof c.leituraSemana === 'function') {
    const payload = { dados_da_semana: rs.dados.slice(0, 25), indice_surpresa_90d: rs.paises, ciclo_juros_bancos_centrais: ciclo, placar_schwartz_semana: rs.semana };
    try { dalio = await Promise.race([c.leituraSemana(payload, numerosSemana(rs, ciclo)), new Promise((ok) => setTimeout(() => ok(null), 25e3))]); } catch { dalio = null; }
  }
  return linhasSemanaGlobal(rs, dalio && dalio.texto ? dalio : null, ciclo);
}

/** v1553 — Agregador leve somente-leitura para os 8 especialistas da Áurea e o Editorial.
 * Não recalcula nada: apenas compacta os KVs que já existem (Extremos/Máquina do Tempo,
 * Medo & Ganância, EWZ IV30/Skew, Índice de Surpresa 90d e últimos eventos de Saiu o Dado). */
export function montarPulsoConselhoV1553({ ext = null, sent = null, ewz = null, regs = null, placar = null, sp = null } = {}, agora = Date.now()) {
  const termometros = lista(ext?.indices).map((x) => ({
    id: x.id, titulo: x.titulo, categoria: x.categoria, valor: x.valor, percentil: x.percentil,
    status: x.status?.rot || '',
  }));
  const anomalias_extremas = lista(ext?.anomalias)
    .filter((a) => a && (a.extremo || Math.abs(a.z || 0) >= 1.8 || (a.percentil != null && (a.percentil >= 88 || a.percentil <= 12))))
    .slice(0, 6)
    .map((a) => ({ nome: a.nome, grupo: a.grupo, px: a.px, cur: a.cur, z: a.z, percentil: a.percentil, dd52: a.dd52 }));
  const hoje_vs_passado = lista(ext?.maquina?.hojeVsPassado).slice(0, 3).map((c) => ({
    semana: c.d, sim_pct: c.sim,
    depois_1m: Object.fromEntries(Object.entries(c.depois || {}).slice(0, 5).map(([k, v]) => [k, { n: v.n, s4: v.s4 }])),
  }));
  const ciclos = {};
  for (const k of ['selic', 'fed']) {
    const c = ext?.maquina?.ciclos?.[k];
    if (c) ciclos[k] = { nome: c.nome, taxa: c.taxaAtual, status: c.statusAtual };
  }
  const sentimento = sent && !sent.erro ? {
    b3: sent.b3 ? { valor: sent.b3.valor, rotulo: sent.b3.rotulo, data: sent.b3.data } : null,
    eua: sent.eua ? { valor: sent.eua.valor, rotulo: sent.eua.rotulo, data: sent.eua.data } : null,
    cripto: sent.cripto ? { valor: sent.cripto.valor, rotulo: sent.cripto.rotulo, data: sent.cripto.data } : null,
  } : null;
  const ewzArr = Array.isArray(ewz) ? ewz : (Array.isArray(ewz?.hist) ? ewz.hist : []);
  const ewzUlt = ewzArr.length ? ewzArr[ewzArr.length - 1] : (ewz && typeof ewz === 'object' && !Array.isArray(ewz) ? ewz : null);
  const surpresa_90d = indiceSurpresa(sp?.pontos, agora);
  const ultimos_dados = lista(regs).slice(0, 6).map((r) => ({
    pais: r.p, titulo: r.t || r.orig, em: r.em, veio: r.atual, esperado: r.proj, anterior: r.ant,
    z: r.est?.z ?? null, classificacao: r.schwartz20?.classificacao?.codigo || '',
  }));
  return {
    versao: 'v1553',
    gerado_em: new Date(agora).toISOString(),
    termometros,
    anomalias_extremas,
    hoje_vs_passado,
    ciclos,
    sentimento,
    ewz_opcoes: ewzUlt || null,
    surpresa_90d,
    ultimos_dados,
    placar_schwartz: placar?.schwartz ? { n: placar.schwartz.n, acertos: placar.schwartz.acertos, porHorizonte: placar.schwartz.porHorizonte || null } : null,
  };
}

/** GET /v1/pulso-conselho — lê exclusivamente KVs existentes em paralelo (< 30ms, zero recálculo). */
export async function rotaPulsoConselhoV1553(request, env, cors) {
  const h = { 'Content-Type': 'application/json', ...cors };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'Access-Control-Allow-Methods': 'GET, OPTIONS' } });
  const kv = env?.NEWS_CACHE;
  const ler = (k) => (kv ? kv.get(k, 'json').catch(() => null) : Promise.resolve(null));
  const [ext, sent, ewz, regs, placar, sp] = await Promise.all([
    ler('diario:extremos:v1350'),
    ler('diario:sentimento:v1'),
    ler('diario:ewz:iv30:v1311'),
    ler(KV_LISTA),
    ler(KV_PLACAR),
    ler(KV_SURP),
  ]);
  const out = montarPulsoConselhoV1553({ ext, sent, ewz, regs, placar, sp }, Date.now());
  return new Response(JSON.stringify(out), { headers: { ...h, 'Cache-Control': 'public, max-age=120' } });
}


/**
 * Frente 6 (Fase 4): Aprovação manual controlada em KV para relatórios PENDENTE DE REVISÃO (P1).
 * Exige autenticação de servidor (auth.autorizado ou Bearer token conferido contra ADMIN_EDITORIAL_TOKEN).
 * Bloqueia terminantemente qualquer relatório P0.
 */
export async function processarAprovacaoManualKV({ regId, justificativa, auth = {}, env = null, ms = Date.now() } = {}) {
  const kv = env?.NEWS_CACHE || null;
  let authEfetiva = { ...auth };
  if (!authEfetiva.autorizado && auth?.bearerToken && env?.ADMIN_EDITORIAL_TOKEN) {
    if (String(auth.bearerToken) === String(env.ADMIN_EDITORIAL_TOKEN) && String(auth.usuario_responsavel || '').trim()) {
      authEfetiva.autorizado = true;
    }
  }
  if (!authEfetiva.autorizado || !String(authEfetiva.usuario_responsavel || '').trim()) {
    return { aprovado: false, codigo_erro: 'NAO_AUTORIZADO', motivo: 'Autenticação editorial de servidor obrigatória.' };
  }
  if (!kv) return { aprovado: false, codigo_erro: 'KV_INDISPONIVEL', motivo: 'Armazenamento KV indisponível.' };
  const regs = lista(await kv.get(KV_LISTA, 'json').catch(() => null));
  const idx = regs.findIndex((r) => String(r?.id) === String(regId));
  if (idx < 0) return { aprovado: false, codigo_erro: 'NAO_ENCONTRADO', motivo: 'Registro não encontrado no KV.' };
  const reg = regs[idx];
  const res = processarAprovacaoManualEditorial({ reg, gate: reg.gate_editorial || reg.schwartz20?.gate_editorial, solicitacao: { justificativa }, auth: authEfetiva, agoraMs: ms });
  if (!res.aprovado) return res;
  reg.gate_editorial = res.gate_atualizado;
  if (reg.schwartz20) {
    reg.schwartz20.gate_editorial = res.gate_atualizado;
    reg.schwartz20.ressalvas_detalhadas = res.ressalvas_detalhadas;
    if (reg.schwartz20.auditoria) reg.schwartz20.auditoria.gate_editorial = res.gate_atualizado;
  }
  regs[idx] = reg;
  await kv.put(KV_LISTA, JSON.stringify(regs)).catch(() => {});
  return { ...res, registro_atualizado: reg };
}

/**
 * Frente 8 (Fase 4): Retorna resumo agregado de observabilidade operacional a partir do KV.
 */
export async function obterResumoObservabilidadeKV(env) {
  const kv = env?.NEWS_CACHE || null;
  if (!kv) return construirResumoObservabilidadeOperacional([], []);
  const [logs, regs] = await Promise.all([
    kv.get(KV_LOGS_EXEC, 'json').catch(() => null),
    kv.get(KV_LISTA, 'json').catch(() => null),
  ]);
  return construirResumoObservabilidadeOperacional(lista(logs), lista(regs));
}
