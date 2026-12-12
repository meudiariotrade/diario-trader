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
} from './schwartz-motor-v1411.mjs';

export {
  analisarMudancaEconomica,
  agruparEventosRelacionados,
  classificarPapelEvento,
  validarTemporalEQualidade,
  selecionarAtivosContextuais,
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
};

const KV_LISTA = 'diario:dados-saiu:v1';
const KV_PLACAR = 'diario:placar-conselho:v1';
const KV_PRE = 'diario:dado-pre:v1:';
const KV_ENV = 'diario:dado-env:v1:';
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
  { k: 'us2y', n: 'Treasury 2 anos', re: /^TVC:US0?2Y$/, y: '^IRX', tr: true, pb: true },
  { k: 'us10y', n: 'Treasury 10 anos', re: /^TVC:US10Y$/, y: '^TNX', tr: true, pb: true },
  { k: 'ouro', n: 'Ouro', re: /^TVC:GOLD$/, y: 'GC=F', tr: true },
  { k: 'spx', n: 'S&P 500', re: /^SP:SPX$/, y: '^GSPC' },
  { k: 'nasdaq', n: 'Nasdaq 100', re: /^(?:NASDAQ:NDX|NASDAQ:IXIC)$/, y: '^IXIC' },
  { k: 'ibov', n: 'Ibovespa', re: /^BMFBOVESPA:WIN1!$/, y: '^BVSP' },
  { k: 'btc', n: 'Bitcoin', re: /^(?:BINANCE:BTCUSDT|BITSTAMP:BTCUSD)$/, y: 'BTC-USD', tr: true },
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

/** Reação entre o snapshot antes e as cotações agora. Só conta cotação com horário depois da divulgação. */
export function reacaoAgora(pre, agoraItens, emMs) {
  const out = [];
  for (const a of ATIVOS) {
    const p = pre?.[a.k], x = lista(agoraItens).find((i) => a.re.test(String(i?.s || '')));
    const px = num(x?.px), t = Date.parse(x?.horarioPreco || x?.priceAt || '');
    if (!p || !(p.px > 0) || !(px > 0) || !Number.isFinite(t) || t < emMs + 60e3) continue;
    const v = a.pb ? (px - p.px) * 100 : (px / p.px - 1) * 100;
    const vAbs = Math.round((px - p.px) * 1e4) / 1e4;
    out.push({
      k: a.k, n: a.n, v: Math.round(v * 100) / 100, pb: !!a.pb, hora: horaSp(t), min: Math.round((t - emMs) / 60e3),
      cotacao_anterior: p.px, cotacao_posterior: px, variacao_abs: vAbs,
      horario_pre: p.t || null, horario_pos: new Date(t).toISOString(),
      fonte: String(x?.fonte || 'TradingView'), qualidade: a.tr ? 'tempo_real' : 'padrao',
    });
  }
  return out;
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
  if (!Array.isArray(serie) || serie.length < 2) return null;
  const d = new Date(emMs);
  const alvo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (d.getUTCHours() >= 21 ? 1 : 0))) / 1000;
  const i = serie.findIndex((x) => x[0] >= alvo);
  if (i < 1 || serie[i][0] - alvo > 4 * 86400) return null;
  const a = serie[i - 1][1], b = serie[i][1];
  if (!(a > 0) || !(b > 0)) return null;
  return pb ? (b - a) * 100 : (b / a - 1) * 100;
}

/** Nas divulgações anteriores com surpresa no mesmo sentido (|z| ≥ 0,5), como fechou cada ativo no dia. */
export function historicoCondicional(hist, est, series) {
  if (est?.z == null || Math.abs(est.z) < 0.5) return null;
  const dp = Math.abs(est.surpresa / est.z);
  const mesmos = lista(hist).filter((h) => h.atual != null && h.proj != null && Math.sign(h.atual - h.proj) === Math.sign(est.surpresa) && Math.abs(h.atual - h.proj) >= 0.5 * dp);
  const out = { n: mesmos.length, ativos: [] };
  for (const a of ATIVOS) {
    const vs = mesmos.map((h) => variacaoDia(series?.[a.k], Date.parse(h.em), a.pb)).filter((v) => v != null && Number.isFinite(v));
    if (vs.length < 3) continue;
    const ord = [...vs].sort((x, y) => x - y), m = ord.length >> 1;
    const mediana = ord.length % 2 ? ord[m] : (ord[m - 1] + ord[m]) / 2;
    out.ativos.push({ k: a.k, n: a.n, amostra: vs.length, sobe: vs.filter((v) => v > 0).length, mediana: Math.round(mediana * 100) / 100, pb: !!a.pb });
  }
  return out.ativos.length ? out : null;
}

/** Placar: confere a direção da leitura com a variação do dia. */
export function conferirDirecao(direcao, d1) {
  if (!direcao || !['sobe', 'cai'].includes(direcao.sentido) || !Number.isFinite(d1)) return null;
  if (Math.abs(d1) < 0.05) return { d1, acerto: null, nota: 'variação menor que 0,05%: não conta' };
  return { d1: Math.round(d1 * 100) / 100, acerto: direcao.sentido === 'sobe' ? d1 > 0 : d1 < 0 };
}
export function somarPlacar(placar, conselheiro, orig, acerto) {
  const P = placar && typeof placar === 'object' ? placar : {};
  const c = (P[conselheiro] ||= { n: 0, acertos: 0, desde: new Date().toISOString().slice(0, 10), porEvento: {} });
  if (acerto == null) return P;
  c.n++; if (acerto) c.acertos++;
  const e = (c.porEvento[orig] ||= { n: 0, acertos: 0 });
  e.n++; if (acerto) e.acertos++;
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

/** Números que o texto da IA pode citar (para conferência). */
export function numerosPermitidos(reg) {
  const S = new Set();
  const add = (v) => { if (Number.isFinite(v)) { S.add(Math.round(Math.abs(v) * 100) / 100); S.add(Math.round(Math.abs(v) * 10) / 10); S.add(Math.round(Math.abs(v))); } };
  [reg.atual, reg.proj, reg.ant, reg.est?.surpresa, reg.est?.z, reg.est?.n].forEach(add);
  lista(reg.reacao).forEach((x) => add(x.v));
  lista(reg.hist?.ativos).forEach((x) => { add(x.mediana); add(x.amostra); add(x.sobe); });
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
  const auditoria = montarAuditoriaSchwartz20(reg, { mudanca, validacao, classificacao, confianca, munger, relacao, guardrails: reg?.leitura?.guardrails || [] });
  const casasSurp = reg.un === '%' ? 2 : (Math.abs(Math.round((e.surpresa || 0) * 100) % 10) > 0 ? 2 : (RE_MOEDA.test(String(reg.un || '')) || /^(?:B|M|T)$/i.test(String(reg.escala || '')) ? 1 : (Number.isInteger(e.surpresa) || Math.abs(e.surpresa || 0) >= 100 ? 0 : 2)));
  const surpStr = e.surpresa != null
    ? `${sinal(e.surpresa, casasSurp)}${reg.un === '%' ? ' p.p.' : (reg.escala || '')}${rotuloDesvio(e.surpresa, e.z, true) ? ' (' + rotuloDesvio(e.surpresa, e.z, true) + ')' : ''}`
    : 'Sem consenso publicado (não foi possível calcular surpresa).';
  const histResumo = reg.hist?.ativos?.length
    ? `Amostra de ${reg.hist.n} divulgações anteriores no mesmo sentido${reg.hist.n < 10 ? ' (amostra histórica limitada)' : ''}: ` +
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
  return {
    versao: 2,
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
    status: { telegram: statusTelegram, radio: 'disponivel' },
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
    L.push(`Surpresa: <code>${sinal(e.surpresa, casasSurp)}${reg.un === '%' ? ' p.p.' : reg.escala ? reg.escala : ''}</code>${tam}${desde}`);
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
    L.push('', '🧠 <b>Leitura do Schwartz</b> <i>(gerada por IA a partir dos números acima)</i>');
    if (e4?.fato) L.push(`<b>FATO</b>\n${esc(e4.fato)}`);
    L.push(`<b>INTERPRETAÇÃO</b>\n${esc(e4?.interpretacao || le.interpretacao || le.texto)}`);
    if (exibirReacao && e4?.reacao_mercado) {
      L.push(`<b>REAÇÃO DO MERCADO</b>\n${esc(e4.reacao_mercado)}`);
    }
    L.push(`<b>CONCLUSÃO</b>\n${esc(e4?.conclusao || le.conclusao || le.texto)}`);
    const riscos = lista(s20.munger?.riscos_concretos);
    if (le.risco || riscos.length) {
      L.push(`<b>Munger — O que pode dar errado</b>\n${esc(le.risco || riscos[0])}`);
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
async function enviarTelegram(token, chatId, html, f) {
  const r = await f(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: html.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true }),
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

/** Leitura do Schwartz (e, em evento grande, a linha do Munger) pelo Worker do Conselho. Falha → null. */
async function leituraConselho(env, reg, memo) {
  const c = env.CONSELHO;
  if (!c || typeof c.leituraMacro !== 'function') return null;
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
    ativos_referencia_pais: ATIVOS_REF_PAIS[reg.p] || ATIVOS_REF_PAIS.US,
    ativos_validos_para_direcao: ATIVOS.map((a) => a.k), evento_grande: reg.grande,
  };
  try {
    const r = await Promise.race([c.leituraMacro(payload, numerosPermitidos(reg)), new Promise((ok) => setTimeout(() => ok(null), 25e3))]);
    return r && r.texto ? r : null;
  } catch { return null; }
}
const GRANDE = /nonfarm|payroll|\bCPI\b|consumer price|interest rate|fed |fomc|copom|selic|gdp|ipca|pce/i;

/** Rodada do cron (a cada 2 min). Retorna o que fez (para testes). */
export async function cronDadoSaiu(ms, env, f = fetch, buscarLocal = null) {
  if (!env?.NEWS_CACHE || typeof buscarLocal !== 'function') return [];
  const agenda = await env.NEWS_CACHE.get('diario:agenda:v1:0', 'json').catch(() => null);
  const { pre, pos } = candidatos(agenda, ms);
  const feitos = [];
  if (!pre.length && !pos.length) return feitos;
  let mercado = null;
  const merc = async () => (mercado ||= await buscarLocal('/v1/mercado').then((r) => r.json()).catch(() => null));
  for (const e of pre) {
    const k = KV_PRE + e.id;
    if (await env.NEWS_CACHE.get(k).catch(() => null)) continue;
    const snap = snapshot(itensMercado(await merc()));
    if (Object.keys(snap).length) await env.NEWS_CACHE.put(k, JSON.stringify({ em: ms, snap }), { expirationTtl: 86400 }).catch(() => {});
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
    try { ev = (await calendario(f, t - 3600e3, t + 3600e3, e.p)).map(eventoTV).find((x) => x && (x.id === String(e.id) || (x.orig === e.orig && x.em === e.em))); } catch { /* tenta na próxima rodada */ }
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
    try {
      const atual = est.z != null ? [{ p: ev.p, orig: ev.orig, em: ev.em, z: corta3(est.z) }] : [];
      const guard = await env.NEWS_CACHE.get(KV_SURP, 'json').catch(() => null);
      await env.NEWS_CACHE.put(KV_SURP, JSON.stringify({ em: ms, pontos: juntarPontos(guard?.pontos, [...pontosSurpresa(ev.p, ev.orig, hist, ms), ...atual], ms) })).catch(() => {});
    } catch { /* índice é extra */ }
    const preSnap = (await env.NEWS_CACHE.get(KV_PRE + e.id, 'json').catch(() => null))?.snap;
    const reacao = preSnap ? reacaoAgora(preSnap, itensMercado(await merc()), t) : [];
    let histC = null;
    if (est.z != null && Math.abs(est.z) >= 0.5) {
      const series = {};
      await Promise.all(ATIVOS.map(async (a) => { series[a.k] = await serieDiaria(env, f, a.y).catch(() => null); }));
      histC = historicoCondicional(hist, est, series);
    }
    const validacao = validarDadoMacro({ ...ev, t: e.t || ev.orig }, hist, reacao);
    const mudanca = analisarMudancaEconomica({ ...ev, t: e.t || ev.orig }, hist, est);
    const relacao = { consolidado: grupo.consolidado, evitou_dupla_contagem: grupo.evitou_dupla_contagem, associados: grupo.associados.map((a) => ({ id: a.id, t: a.t || a.orig, orig: a.orig, em: a.em })), resumo_relacao: grupo.resumo_relacao };
    const reg = { id: String(e.id), p: ev.p, t: e.t || ev.orig, orig: ev.orig, em: ev.em || e.em, per: ev.per, fonte: ev.fonte, atual: ev.atual, proj: ev.proj, ant: ev.ant, un: ev.un, escala: ev.escala, est, mudanca, relacao, eventos_concorrentes: concorrentes, reacao, hist: histC, validacao, grande: GRANDE.test(ev.orig), modo: 'pos_divulgacao', votos: { up: 0, down: 0 } };
    const regs = lista(await env.NEWS_CACHE.get(KV_LISTA, 'json').catch(() => null));
    reg.leitura = await leituraConselho(env, reg, memoria(regs, reg.orig));
    reg.schwartz20 = montarAnaliseSchwartz20(reg, 'pendente');
    // v1501: preço do ativo da direção no momento da leitura; o placar mede daqui até o horizonte (fechamento).
    if (reg.leitura?.direcao) { const rf = referenciaDirecao(reg.leitura.direcao, itensMercado(await merc()), ms, reacao); if (rf) reg.referenciaDirecao = rf; }
    const token = String(env.TELEGRAM_BOT_TOKEN || '').trim(), chatId = String(env.TELEGRAM_CHAT_ID || '').trim();
    let enviado = false;
    if (token && chatId) {
      try { await enviarTelegram(token, chatId, montarAlerta(reg, ms), f); enviado = true; reg.schwartz20.status.telegram = 'enviado'; }
      catch (err) { reg.erroEnvio = String(err?.message || err).slice(0, 100); reg.schwartz20.status.telegram = 'falha'; }
    }
    await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify([reg, ...regs.filter((r) => r.id !== reg.id)].slice(0, MAX_LISTA))).catch(() => {});
    await env.NEWS_CACHE.put(lock, JSON.stringify({ em: ms, enviado, atual: ev.atual, modo: 'pos_divulgacao' }), { expirationTtl: 30 * 86400 }).catch(() => {});
    feitos.push({ id: e.id, status: enviado ? 'enviado' : 'registrado' });
    // v1466: um dado completo por rodada. Dois na mesma rodada passavam do limite de requisições do Worker
    // ("Too many subrequests") e o Telegram falhava; o próximo sai na rodada seguinte, 2 minutos depois.
    break;
  }
  return feitos;
}

/** Depois do fechamento (cron, 19h–19h10 de Brasília, dias úteis): confere as direções e soma o placar.
 * v1501: mede do preço no momento da leitura (referenciaDirecao) até o horizonte (fechamento do dia, ou do dia útil
 * seguinte para leitura feita depois das 19h). Leitura antiga, sem preço de referência, ainda é conferida pela variação
 * do dia inteiro, marcada como "medida pelo dia inteiro" e somada só no placar à parte (schwartz_dia_inteiro). */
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
  // v1501: leituras antigas já conferidas pelo dia inteiro ganham a marca (a semana deixa de misturar as duas medidas)
  let marcou = false;
  for (const r of regs) if (r.resultado && !r.resultado.medida) { r.resultado.medida = 'dia_inteiro'; marcou = true; }
  const abertos = regs.filter(devido);
  const placarAntes = await env.NEWS_CACHE.get(KV_PLACAR, 'json').catch(() => null) || {};
  let placar = separarPlacarAntigo(placarAntes, hoje);
  const mudouPlacar = JSON.stringify(placar) !== JSON.stringify(placarAntes);
  if (!abertos.length) {
    if (marcou) await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify(regs)).catch(() => {});
    if (mudouPlacar) await env.NEWS_CACHE.put(KV_PLACAR, JSON.stringify(placar)).catch(() => {});
    return { conferidos: 0 };
  }
  const itens = itensMercado(await buscarLocal('/v1/mercado').then((r) => r.json()).catch(() => null));
  let n = 0, antigos = 0;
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
      placar = somarPlacar(placar, 'schwartz', r.orig, res.acerto);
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
  if (placar.schwartz) placar.schwartz.medida = 'desde_previsao';
  if (placar.schwartz_dia_inteiro) placar.schwartz_dia_inteiro.medida = 'dia_inteiro';
  await env.NEWS_CACHE.put(KV_LISTA, JSON.stringify(regs)).catch(() => {});
  await env.NEWS_CACHE.put(KV_PLACAR, JSON.stringify(placar)).catch(() => {});
  return { conferidos: n, diaInteiro: antigos };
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
