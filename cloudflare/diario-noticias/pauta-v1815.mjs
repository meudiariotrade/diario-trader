/**
 * v1815 — Redação única: a pauta de fatos conferidos do dia.
 *
 * Uma lista só de números (exterior, Brasil, ADRs, juros, fluxo, agenda) e manchetes, montada pelo código a partir da
 * coleta que o Worker já faz para o Telegram (coletarDadosTelegram). Bom Dia, Fechamento e Revista no Telegram, e no app
 * o Jornal, a Rádio, o Pulso, as Notícias e a Áurea leem daqui, para não mostrarem números diferentes.
 *
 * Regras (num lugar só):
 *  - fechamento nunca vira "agora" nem "pré-mercado"; o pré-mercado das ADRs precisa de negócio de hoje;
 *  - taxa (Treasury) anda em pontos-base, nunca em %;
 *  - nomes de ativos e ADRs de uma tabela só (NOMES_PAUTA_V1815 e ADR_NOMES_PT);
 *  - manchete repetida em vários jornais vira um item, com a contagem de jornais;
 *  - dado de outro dia ou parado há mais de 1 h leva a hora (ref);
 *  - nenhuma IA nos números: só os títulos da Mesa traduzidos do inglês vêm de IA.
 * Não grava nada (nem KV, nem D1, nem Supabase).
 */
import {
  ADR_NOMES_PT, analisarJurosEFluxoBomDia, explicarAgendaBomDia, extrairAdrsPreMercado, extrairCotacoesEstruturadas,
  priorizarNoticiasBomDia, titSimilar,
} from './bom-dia-editorial-v1413.mjs';

export const VERSAO_PAUTA = 1815;
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const lista = (v) => (Array.isArray(v) ? v : []);
const fin = (v) => v != null && v !== '' && Number.isFinite(Number(v));
const r4 = (v) => (fin(v) ? Math.round(Number(v) * 1e4) / 1e4 : null);
const diaSp = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaSp = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const diaSemSp = (ms) => DIAS[new Date(diaSp(ms) + 'T12:00:00Z').getUTCDay()];
const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/** Tabela única de nomes dos ativos da pauta. */
export const NOMES_PAUTA_V1815 = Object.freeze({
  es: 'S&P futuro', nq: 'Nasdaq futuro', spx: 'S&P 500', ixic: 'Nasdaq', ewz: 'EWZ (Brasil em NY)', win: 'WIN',
  usdbrl: 'Dólar', wdo: 'WDO', dxy: 'DXY', us10y: 'Treasury 10 anos', brent: 'Brent', minerio: 'Minério (SGX)', ouro: 'Ouro',
  selic: 'Selic', ipca12: 'IPCA 12 meses', juroReal: 'Juro real', copom: 'Copom na curva de DI',
  fluxo: 'Estrangeiro na B3', ibov: 'Ibovespa',
});
/** Ordem de leitura da mesa de manhã (a mesma do Fechamento e da Revista). */
export const ORDEM_COTAS_V1815 = Object.freeze(['es', 'nq', 'spx', 'ixic', 'ewz', 'win', 'usdbrl', 'wdo', 'dxy', 'us10y', 'brent', 'minerio', 'ouro']);
const AREA = Object.freeze({ es: 'exterior', nq: 'exterior', spx: 'exterior', ixic: 'exterior', dxy: 'exterior', brent: 'exterior', minerio: 'exterior', ouro: 'exterior', us10y: 'juros', ewz: 'brasil', win: 'brasil', usdbrl: 'brasil', wdo: 'brasil' });
export const nomeAdr = (s, n = '') => ADR_NOMES_PT[String(s || '').toUpperCase()] || (n && n !== s ? `${n} (${s})` : String(s || ''));

/** Pré-mercado de verdade: houve negócio (preço diferente do fechamento ou variação diferente de zero). */
function preComNegocio(c) {
  const f = c?.fechamentoAnterior;
  if (!f || !(Number(f.px) > 0)) return true;
  return Number(c.px) !== Number(f.px) || Math.abs(Number(c.d1) || 0) > 0;
}
/** Estado único de uma cotação: 'agora' | 'pre' | 'fechado'. Fechamento nunca vira agora nem pré-mercado. */
export function estadoCota(c) {
  if (!c) return 'fechado';
  if (c.key === 'ewz' || c.tipo === 'adr' || c.tipo === 'etf') {
    if (c.ehPreMercado && preComNegocio(c)) return 'pre';
    if (!c.usandoUltimoFechamento && ['reg', 'post', 'overnight'].includes(c.sessao)) return 'agora';
    return 'fechado';
  }
  if (c.defasado || c.fechado || c.usandoUltimoFechamento) return 'fechado';
  if (c.sessaoCentral === 'LAST_CLOSE' || c.sessaoCentral === 'UNAVAILABLE') return 'fechado';
  if (c.sessaoCentral === 'PRE_MARKET') return 'pre';
  return 'agora';
}
/** Variação de taxa em pontos-base, a partir da variação relativa (%) que a fonte manda. */
export function pontosBase(px, d1) {
  if (!(Number(px) > 0) || !fin(d1)) return null;
  const ant = Number(px) / (1 + Number(d1) / 100);
  return Math.round((Number(px) - ant) * 100 * 10) / 10;
}
/** Hora de referência para dado velho: outro dia ("sex 21:34") ou parado há mais de 1 h ("09:10"). */
function refHora(ts, agora, estado) {
  if (!Number.isFinite(ts)) return '';
  if (diaSp(ts) !== diaSp(agora)) return `${diaSemSp(ts)} ${horaSp(ts)}`;
  if (estado !== 'fechado' && agora - ts > 36e5) return horaSp(ts);
  return '';
}

function fatoCota(c, agora) {
  const taxa = c.tipo === 'taxa' || c.key === 'us10y';
  const estado = estadoCota(c);
  const area = c.tipo === 'adr' ? 'adr' : (AREA[c.key] || 'exterior');
  const nome = c.tipo === 'adr' ? nomeAdr(c.s, c.nome) : (NOMES_PAUTA_V1815[c.key] || c.nome);
  const ts = Number.isFinite(c.ts) ? c.ts : NaN;
  const f = {
    id: c.tipo === 'adr' ? 'adr:' + c.s : c.key, area, nome, valor: r4(c.px),
    variacao: taxa ? pontosBase(c.px, c.d1) : r4(c.d1), unidade: taxa ? 'pb' : '%', estado,
    fonte: c.fonte || 'TradingView', hora: iso(ts),
    casas: c.casas ?? 2, pre: c.pre || '', suf: c.suf || '',
  };
  const ref = refHora(ts, agora, estado);
  if (ref) f.ref = ref;
  if (c.atrasado) f.atraso = true;
  if (c.sessao && (area === 'adr' || c.key === 'ewz')) f.sessao = c.sessao;
  if (c.s) f.s = c.s;
  return f;
}

/** Manchetes sem duplicata: o mesmo fato em vários jornais vira um item, com quantos jornais e quais. */
export function manchetesPauta(mesa, agora, contexto = {}, max = 8, horas = 18) {
  const escolhidas = priorizarNoticiasBomDia(mesa, agora, contexto, horas, max);
  const ini = agora - horas * 36e5;
  const itens = lista(mesa?.itens).filter((x) => { const t = Date.parse(x?.ultima || x?.primeira || ''); return !Number.isFinite(t) || t >= ini; });
  return escolhidas.map((n) => {
    const grupo = itens.filter((x) => titSimilar(String(x?.ia?.titulo_pt || x?.titulo || ''), n.titulo));
    const fontes = new Set();
    let hora = 0, nF = 0;
    for (const g of grupo) {
      for (const f of lista(g.fontes)) if (f && f.nome) fontes.add(String(f.nome).trim());
      if (!lista(g.fontes).length && g.fonte) fontes.add(String(g.fonte).trim());
      nF = Math.max(nF, Number(g.nFontes) || 0);
      const t = Date.parse(g.ultima || g.primeira || '');
      if (Number.isFinite(t) && t > hora) hora = t;
    }
    const jornais = Math.max(fontes.size, nF, fontes.size ? 0 : grupo.length ? 1 : 0);
    return { titulo: n.titulo, jornais, fontes: [...fontes].slice(0, 8), hora: hora ? iso(hora) : null, tema: n.tema };
  });
}

function fatosJuros(d, jf) {
  const out = [];
  const sj = d?.juros || {};
  const dt = (x) => (x && (x.d || x.data)) ? String(x.d || x.data) : null;
  if (fin(jf.selic)) out.push({ id: 'selic', area: 'juros', nome: NOMES_PAUTA_V1815.selic, valor: r4(jf.selic), variacao: null, unidade: null, estado: 'agora', fonte: 'Banco Central (SGS 432)', hora: null, data: dt(sj.selic), suf: '%', casas: 2 });
  if (fin(jf.ipca12)) out.push({ id: 'ipca12', area: 'juros', nome: NOMES_PAUTA_V1815.ipca12, valor: r4(jf.ipca12), variacao: null, unidade: null, estado: 'fechado', fonte: 'IBGE via Banco Central (SGS 13522)', hora: null, data: dt(sj.ipca12), suf: '%', casas: 2 });
  if (fin(jf.juroReal)) out.push({ id: 'juroReal', area: 'juros', nome: NOMES_PAUTA_V1815.juroReal, valor: r4(jf.juroReal), variacao: null, unidade: null, estado: 'agora', fonte: 'Conta do app: (1 + Selic) / (1 + IPCA 12 meses) − 1', hora: null, suf: '%', casas: 2 });
  const r = lista(sj.copom_prob?.reunioes)[0];
  if (r && lista(r.cenarios).length && jf.diResumo) {
    const top = r.cenarios.slice().sort((a, b) => b.prob - a.prob)[0];
    out.push({ id: 'copom', area: 'juros', nome: NOMES_PAUTA_V1815.copom, valor: r4(top.prob), variacao: null, unidade: null, estado: 'agora', fonte: 'Curva de DI da B3 (taxa de mercado, não previsão)', hora: null, suf: '%', casas: 0, reuniao: r.nome || '', decisao: r.decisao || '', cenarios: r.cenarios.map((x) => ({ mov_pb: x.mov_pb, prob: x.prob })), texto: String(jf.diResumo).replace(/\s*\(taxa de mercado, não previsão\)\.?/, '') });
  }
  return out;
}
function fatoFluxo(d) {
  const u = d?.fluxo?.ultimo, est = Number(u?.est);
  if (!u || !Number.isFinite(est) || !u.d) return null;
  const mes = Number(d.fluxo.mes);
  return { id: 'fluxo-estrangeiro', area: 'fluxo', nome: NOMES_PAUTA_V1815.fluxo, valor: Math.round(est / 1e3 * 100) / 100, variacao: null, unidade: null, estado: 'fechado', fonte: d.fluxo.fonte || 'B3 via Dados de Mercado', hora: null, data: u.d, ref: u.d.slice(8, 10) + '/' + u.d.slice(5, 7), pre: 'R$ ', suf: ' bi', casas: 2, mes: Number.isFinite(mes) ? Math.round(mes / 1e3 * 100) / 100 : null };
}
function fatoIbovOntem(ctx, dia) {
  const c = ctx?.ibov, k = c?.calc;
  if (!c || !k || !(String(c.dia || '') < dia) || !fin(k.pts)) return null;
  const um = (x) => (x ? { tk: String(x.tk || x.s || ''), pts: r4(x.pts) } : null);
  return { id: 'ibov-ontem', area: 'brasil', nome: NOMES_PAUTA_V1815.ibov, valor: r4(k.pts), variacao: r4(k.var), unidade: '%', estado: 'fechado', fonte: c.fonte || 'TradingView', hora: c.ultimo || null, data: c.dia, ref: c.dia.slice(8, 10) + '/' + c.dia.slice(5, 7), pre: '', suf: ' pts', casas: 0, mais: um(lista(k.pos)[0]), menos: um(lista(k.neg)[0]) };
}
function fatosAgenda(ag) {
  return lista(ag?.eventos).map((e) => ({
    id: 'agenda:' + e.pais + ':' + e.hora + ':' + String(e.nome || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 40),
    area: 'agenda', nome: e.nome, valor: e.atual ?? null, variacao: null, unidade: null,
    estado: e.atual != null ? 'fechado' : 'agora', fonte: 'Agenda econômica (TradingView)', hora: e.em || null,
    pais: e.pais, bandeira: e.bandeira || '', esperado: e.expectativa || null, anterior: e.anterior || null, destaque: !!e.bancoCentral,
  }));
}
function sentimentoPauta(s) {
  if (!s || s.erro) return null;
  const out = {};
  for (const k of ['b3', 'eua', 'cripto']) if (s[k] && fin(s[k].valor)) out[k] = { valor: Math.round(Number(s[k].valor)), rotulo: String(s[k].rotulo || ''), data: s[k].data || null, fonte: s[k].fonte || '' };
  return Object.keys(out).length ? out : null;
}

/**
 * Monta a pauta do dia. d = coletarDadosTelegram(...) (mercado, adrs, juros, fluxo, agenda, mesa) mais, se houver,
 * d.contexto (sentimento e Ibovespa do último pregão, de coletarContextoEditorial). dia = AAAA-MM-DD de Brasília.
 */
export function montarPauta(d, dia, agora = Date.now()) {
  const avisos = [];
  const cots = extrairCotacoesEstruturadas(d?.mercado, agora, d?.adrs);
  const adrPack = extrairAdrsPreMercado(d?.adrs, agora);
  const porKey = new Map(cots.map((c) => [c.key, c]));
  const fatos = ORDEM_COTAS_V1815.filter((k) => porKey.has(k)).map((k) => fatoCota(porKey.get(k), agora));
  const ibov = fatoIbovOntem(d?.contexto, dia);
  if (ibov) fatos.push(ibov);
  for (const a of adrPack.adrs) fatos.push(fatoCota({ ...a, tipo: 'adr' }, agora));
  const jf = analisarJurosEFluxoBomDia(d?.juros, d?.fluxo);
  fatos.push(...fatosJuros(d, jf));
  const fl = fatoFluxo(d);
  if (fl) fatos.push(fl);
  const agenda = explicarAgendaBomDia(d?.agenda, dia, d?.juros);
  fatos.push(...fatosAgenda(agenda));

  const fechados = fatos.filter((f) => ['exterior', 'brasil'].includes(f.area) && f.estado === 'fechado' && f.ref && f.id !== 'ibov-ontem');
  if (fechados.length) avisos.push(`Fechamento anterior, não é preço de agora: ${fechados.slice(0, 4).map((f) => `${f.nome} (${f.ref})`).join(', ')}${fechados.length > 4 ? ' e outros' : ''}.`);
  const parados = fatos.filter((f) => f.estado !== 'fechado' && f.ref && f.area !== 'agenda');
  if (parados.length) avisos.push(`Sem negócio novo há mais de 1 hora: ${parados.slice(0, 4).map((f) => `${f.nome} (${f.ref})`).join(', ')}.`);
  if (!fatos.some((f) => f.id === 'selic')) avisos.push('Selic e curva de DI indisponíveis nesta leitura.');
  if (!fl) avisos.push('Fluxo estrangeiro da B3 ausente nesta leitura.');
  if (!cots.length) avisos.push('Cotações indisponíveis nesta leitura.');

  return {
    versao: VERSAO_PAUTA, dia, gerado: new Date(agora).toISOString(),
    fatos, manchetes: manchetesPauta(d?.mesa, agora, agenda, 8),
    avisos, superquarta: !!agenda.superquarta, sentimento: sentimentoPauta(d?.contexto?.sentimento),
    regras: 'Montada pelo código. Fechamento não vira agora nem pré-mercado; taxa em pontos-base; manchete repetida conta jornais; sem IA nos números.',
  };
}

/** Fatos com preço (exterior, Brasil e Treasury), na ordem da mesa. */
export const fatosDeCotacao = (p) => lista(p?.fatos).filter((f) => ORDEM_COTAS_V1815.includes(f.id));
export const fatoDaPauta = (p, id) => lista(p?.fatos).find((f) => f.id === id) || null;

/* ---------- rota pública GET /v1/pauta (sem gravar; cache de borda curto) ---------- */
const ROTA_SENTIMENTO = '/v1/sentimento';
/** 60 s em dia útil das 7h às 18h30 de Brasília; 5 min no resto. */
export function cachePauta(agora = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
  const m = +p.hour * 60 + +p.minute, util = !['Sat', 'Sun'].includes(p.weekday);
  return util && m >= 420 && m < 1110 ? 60 : 300;
}
export async function rotaPauta(req, env, E, buscarLocal, deps = {}) {
  if (req.method === 'OPTIONS') return E({ ok: true }, req, env);
  const agora = deps.agora || Date.now(), u = new URL(req.url), cache = deps.cache === undefined ? globalThis.caches?.default : deps.cache;
  const seg = cachePauta(agora), cc = `public, max-age=${seg}`;
  const k = new Request(u.origin + '/v1/pauta?v=' + VERSAO_PAUTA);
  if (cache) { const r = await cache.match(k).catch(() => null); if (r) return E(await r.json(), req, env, 200, cc); }
  try {
    const coletar = deps.coletar; // coletarDadosTelegram, passado pelo Worker (o mesmo coletor do Telegram)
    if (typeof coletar !== 'function') return E({ erro: 'sem_coletor' }, req, env, 503, 'no-store');
    const [dados, sent] = await Promise.all([
      coletar(buscarLocal),
      Promise.resolve(buscarLocal(ROTA_SENTIMENTO)).then((r) => (r && r.ok ? r.json() : null)).catch(() => null),
    ]);
    const p = montarPauta({ ...dados, contexto: { sentimento: sent } }, diaSp(agora), agora);
    if (!fatosDeCotacao(p).length && !p.manchetes.length) return E({ ...p, erro: 'sem_dados' }, req, env, 503, 'no-store');
    if (cache) await cache.put(k, new Response(JSON.stringify(p), { headers: { 'Content-Type': 'application/json', 'Cache-Control': cc } })).catch(() => {});
    return E(p, req, env, 200, cc);
  } catch (e) { return E({ erro: 'fora', detalhe: String(e?.message || e).slice(0, 80) }, req, env, 502, 'no-store'); }
}
