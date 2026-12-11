/* v1473 — Sazonalidade do Terminal: histórico mensal longo (até o máximo da fonte) calculado no Cloudflare.
 * GET /v1/sazonalidade?tk=VALE3            → todos os meses fechados + mês parcial separado
 * GET /v1/sazonalidade?tk=VALE3&desde=2026-10 → só os meses a partir de desde (atualização incremental do aparelho)
 *
 * Fonte: Yahoo Finance (gráfico diário, período máximo, com eventos de proventos e desdobramentos).
 * Duas séries, nunca misturadas:
 *   rp = retorno de PREÇO ajustado por eventos societários (desdobramento, grupamento, bonificação) — campo "close" do Yahoo;
 *   rt = retorno TOTAL (preço + dividendos e JCP reinvestidos) — campo "adjclose" do Yahoo.
 * Retorno do mês = fechamento do último pregão do mês ÷ fechamento do último pregão do mês anterior − 1, sem arredondar.
 * Mês sem pregão fica de fora (lacuna) e o mês seguinte também fica sem retorno, porque não tem base. Nada é estimado.
 * O mês em andamento nunca entra na lista de meses fechados; vai separado em "parcial".
 * Guardado no KV do worker (NEWS_CACHE) por 6 h ou até virar o mês, e na borda por 1 h. Nada no Supabase.
 */
import { mapa } from './candles.mjs';

export const VERSAO_SAZONALIDADE = 1473;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const TTL_KV = 6 * 3600 * 1000;
const CAMPOS = ['mes', 'rp', 'rt', 'ultimoPregao', 'pregoes'];

/* Rótulos do Terminal que não são ações. Cada um diz o que é a série. */
const ESPECIAIS = {
  IBOV: { y: '^BVSP', nome: 'Ibovespa', tipo: 'indice', nota: 'O Ibovespa já é um índice de retorno total: preço e "com proventos" dão o mesmo número.' },
  USDBRL: { y: 'BRL=X', nome: 'Dólar', tipo: 'moeda' },
  BRENT: { y: 'BZ=F', nome: 'Petróleo Brent', tipo: 'futuro', nota: 'Futuro contínuo de 1º vencimento; a troca de vencimento pode criar saltos.' },
  US10Y: { y: '^TNX', nome: 'Treasury 10 anos', tipo: 'juros', unidade: 'pb', nota: 'Juros: a variação do mês é em pontos-base (pb), não em %.' },
  SPX: { y: '^GSPC', nome: 'S&P 500', tipo: 'indice', nota: 'S&P 500 de preço: não inclui dividendos.' },
  OURO: { y: 'GC=F', nome: 'Ouro', tipo: 'futuro', nota: 'Futuro contínuo de 1º vencimento.' },
  DXY: { y: 'DX-Y.NYB', nome: 'Índice do dólar', tipo: 'indice' },
  VIX: { y: '^VIX', nome: 'VIX', tipo: 'indice' },
  COBRE: { y: 'HG=F', nome: 'Cobre', tipo: 'futuro', nota: 'Futuro contínuo de 1º vencimento.' },
  BTC: { y: 'BTC-USD', nome: 'Bitcoin', tipo: 'cripto' },
};

export function limparTk(s) {
  const t = String(s || '').trim().toUpperCase().replace(/\.SA$/, '').replace(/[^A-Z0-9]/g, '');
  if (ESPECIAIS[t]) return t;
  return /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t) ? t : '';
}

export function simbolo(tk) {
  if (ESPECIAIS[tk]) return { ...ESPECIAIS[tk], tk };
  const m = mapa(tk);
  if (!m || !/\.SA$/.test(m.y)) return null;
  return { y: m.y, nome: tk, tipo: 'acao', tk };
}

const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const ymDe = (d) => d.slice(0, 7);
const ymAnterior = (ym) => { let [a, m] = ym.split('-').map(Number); m -= 1; if (!m) { m = 12; a -= 1; } return `${a}-${String(m).padStart(2, '0')}`; };
const ultimoDiaDoMes = (ym) => { const [a, m] = ym.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };
/** Data e mês de hoje em Brasília. */
export const hojeBR = (agora = Date.now()) => new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * Yahoo → pregões limpos: [{d, c, a}] em ordem, sem datas repetidas (fica o último registro do dia),
 * sem valor inválido (zero, negativo, vazio). Também devolve os eventos e o que foi descartado.
 */
export function pregoes(j, opts = {}) {
  const r = j?.chart?.result?.[0];
  if (!r) return { dias: [], eventos: { desdobramentos: [], proventos: 0, ultimoProvento: null }, descartados: 0, escala: 0 };
  const ts = r.timestamp || [], q = r.indicators?.quote?.[0] || {}, adj = r.indicators?.adjclose?.[0]?.adjclose || [];
  const off = fin(r.meta?.gmtoffset) ? r.meta.gmtoffset : 0;
  const porDia = new Map();
  let descartados = 0, escala = 0;
  for (let i = 0; i < ts.length; i++) {
    let c = q.close?.[i], a = adj[i];
    if (!fin(ts[i]) || !fin(c) || c <= 0) { descartados++; continue; }
    if (!fin(a) || a <= 0) a = null;
    if (opts.juros && c > 25) { c /= 10; if (a) a /= 10; escala++; }
    const d = new Date((ts[i] + off) * 1000).toISOString().slice(0, 10);
    porDia.set(d, { d, c, a });
  }
  const dias = [...porDia.values()].sort((x, y) => (x.d < y.d ? -1 : 1));
  const ev = r.events || {};
  const desdobramentos = Object.values(ev.splits || {}).filter((s) => fin(s?.date)).map((s) => ({ data: new Date((s.date + off) * 1000).toISOString().slice(0, 10), fator: String(s.splitRatio || `${s.numerator}:${s.denominator}`) })).sort((x, y) => (x.data < y.data ? -1 : 1));
  const divs = Object.values(ev.dividends || {}).filter((s) => fin(s?.date)).map((s) => new Date((s.date + off) * 1000).toISOString().slice(0, 10)).sort();
  return { dias, eventos: { desdobramentos, proventos: divs.length, ultimoProvento: divs[divs.length - 1] || null }, descartados, escala };
}

/**
 * Pregões → meses. Cada mês guarda o fechamento do último pregão. O retorno do mês só existe quando o mês
 * anterior (no calendário) também tem pregão. O mês de hoje vai em "parcial". Se a série parou no meio
 * de um mês que já passou (ativo deslistado ou fonte atrasada), esse mês também fica fora da estatística.
 */
export function meses(dias, opts = {}) {
  const hoje = opts.hoje || hojeBR(), ymHoje = ymDe(hoje), pb = opts.unidade === 'pb';
  const ret = (x, y) => (x == null || y == null ? null : pb ? (x - y) * 100 : x / y - 1);
  const porMes = new Map();
  for (const p of dias) {
    const ym = ymDe(p.d);
    const m = porMes.get(ym) || { ym, n: 0, ult: null };
    m.n++; m.ult = p;
    porMes.set(ym, m);
  }
  const lista = [...porMes.values()].sort((x, y) => (x.ym < y.ym ? -1 : 1));
  const fechados = [], lacunas = [], avisos = [];
  let parcial = null, paradoEm = null;
  for (let i = 0; i < lista.length; i++) {
    const m = lista[i], ant = porMes.get(ymAnterior(m.ym));
    const rp = ant ? ret(m.ult.c, ant.ult.c) : null;
    const rt = ant ? ret(m.ult.a, ant.ult.a) : null;
    if (m.ym >= ymHoje) {
      if (m.ym === ymHoje) parcial = { mes: m.ym, ate: m.ult.d, rp, rt, base: ant ? { data: ant.ult.d, c: ant.ult.c, a: ant.ult.a } : null, c: m.ult.c, a: m.ult.a, pregoes: m.n };
      continue;
    }
    const ultimoDoMes = i === lista.length - 1;
    if (ultimoDoMes && +m.ult.d.slice(8) < ultimoDiaDoMes(m.ym) - 7) {
      paradoEm = m.ult.d;
      avisos.push({ tipo: 'serie_parou', mes: m.ym, texto: `A série termina em ${m.ult.d}, antes do fim do mês. Esse mês ficou fora da estatística.` });
      continue;
    }
    if (i > 0 && !ant) lacunas.push(ymAnterior(m.ym));
    fechados.push([m.ym, rp, rt, m.ult.d, m.n]);
  }
  // lacunas de mais de um mês: lista todos os meses que faltam entre o primeiro e o último fechado
  if (fechados.length > 1) {
    const tem = new Set(lista.map((m) => m.ym)), todos = [];
    let ym = fechados[fechados.length - 1][0];
    while (ym > fechados[0][0]) { if (!tem.has(ym)) todos.push(ym); ym = ymAnterior(ym); }
    lacunas.length = 0; lacunas.push(...todos.sort());
  }
  for (const f of fechados) {
    if (!pb && fin(f[1]) && Math.abs(f[1]) > 0.6) avisos.push({ tipo: 'salto_mensal', mes: f[0], texto: `Variação de ${(f[1] * 100).toFixed(1)}% em ${f[0]}. Mantida, mas vale conferir.` });
  }
  return { fechados, parcial, lacunas, avisos, paradoEm };
}

/** Saltos diários de mais de 40% que se desfazem no dia seguinte: sinal de erro da fonte. Só avisa, não corrige. */
export function saltosSuspeitos(dias, unidade) {
  if (unidade === 'pb') return [];
  const out = [];
  for (let i = 1; i < dias.length - 1; i++) {
    const a = dias[i].c / dias[i - 1].c - 1, b = dias[i + 1].c / dias[i].c - 1;
    if (Math.abs(a) > 0.4 && Math.abs(b) > 0.28 && Math.sign(a) !== Math.sign(b)) out.push({ tipo: 'salto_diario', data: dias[i].d, texto: `Pregão de ${dias[i].d} com salto de ${(a * 100).toFixed(0)}% desfeito no dia seguinte (possível erro da fonte).` });
  }
  return out.slice(0, 10);
}

/** Corpo completo da resposta a partir do JSON do Yahoo. */
export function montar(j, s, opts = {}) {
  const juros = s.unidade === 'pb';
  const p = pregoes(j, { juros });
  const hoje = opts.hoje || hojeBR(opts.agora);
  const m = meses(p.dias, { hoje, unidade: s.unidade });
  const avisos = [...m.avisos, ...saltosSuspeitos(p.dias, s.unidade)];
  if (p.descartados) avisos.push({ tipo: 'descartados', texto: `${p.descartados} registros vazios ou inválidos da fonte foram ignorados.` });
  if (p.escala) avisos.push({ tipo: 'escala', texto: `${p.escala} pregões vinham com a taxa multiplicada por 10 e foram trazidos para %.` });
  const semTotal = !p.dias.some((d) => d.a != null);
  const validos = m.fechados.filter((f) => f[1] != null).length;
  return {
    versao: VERSAO_SAZONALIDADE,
    tk: s.tk, nome: s.nome, tipo: s.tipo, simbolo: s.y, unidade: s.unidade || '%', nota: s.nota || null,
    fonte: 'Yahoo Finance (fechamentos diários, período máximo disponível, com desdobramentos e proventos)',
    metodo: 'Retorno do mês = fechamento do último pregão do mês ÷ fechamento do último pregão do mês anterior − 1. rp: preço ajustado por desdobramentos, grupamentos e bonificações. rt: retorno total com dividendos e JCP reinvestidos. Sem arredondamento.',
    campos: CAMPOS,
    primeiroPregao: p.dias[0]?.d || null, ultimoPregao: p.dias[p.dias.length - 1]?.d || null, pregoes: p.dias.length,
    ultimo: p.dias.length ? { data: p.dias[p.dias.length - 1].d, c: p.dias[p.dias.length - 1].c, a: p.dias[p.dias.length - 1].a } : null,
    mesesValidos: validos, anosComDados: Math.floor((validos / 12) * 10) / 10,
    meses: m.fechados, parcial: m.parcial, lacunas: m.lacunas, paradoEm: m.paradoEm,
    totalDisponivel: !semTotal,
    eventos: p.eventos, avisos: avisos.slice(0, 30),
    hoje, geradoEm: new Date(opts.agora || Date.now()).toISOString(),
  };
}

export async function yahooMax(sym, fetcher, agora) {
  const q = `/v8/finance/chart/${encodeURIComponent(sym)}?period1=0&period2=${Math.floor(agora / 1000) + 86400}&interval=1d&events=div%2Csplits&includeAdjustedClose=true`;
  let ultima = null;
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const r = await fetcher('https://' + host + q, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (r.ok) { const j = await r.json(); if (j?.chart?.result?.[0]?.timestamp?.length) return j; ultima = 'vazio'; }
      else ultima = 'HTTP ' + r.status;
    } catch (e) { ultima = String(e?.message || e).slice(0, 80); }
  }
  throw new Error('Yahoo indisponível: ' + ultima);
}

/** Recorta para a atualização incremental: só meses a partir de desde (AAAA-MM). */
export function recortar(body, desde) {
  if (!/^\d{4}-\d{2}$/.test(String(desde || ''))) return body;
  return { ...body, meses: body.meses.filter((f) => f[0] >= desde), incremental: desde };
}

/** Pega do KV se ainda vale (menos de 6 h e mesmo mês); senão busca na fonte. Se a fonte falhar, devolve o último bom marcado como desatualizado. */
export async function obter(s, env, fetcher = fetch, agora = Date.now()) {
  const kv = env?.NEWS_CACHE, chave = `diario:saz:v${VERSAO_SAZONALIDADE}:${s.y}`;
  let velho = null;
  try { velho = kv ? await kv.get(chave, 'json') : null; } catch { velho = null; }
  const hoje = hojeBR(agora);
  if (velho && agora - Date.parse(velho.geradoEm) < TTL_KV && ymDe(velho.hoje || '') === ymDe(hoje)) return velho;
  try {
    const body = montar(await yahooMax(s.y, fetcher, agora), s, { agora, hoje });
    if (!body.meses.length) throw new Error('fonte sem meses fechados');
    if (kv) await kv.put(chave, JSON.stringify(body), { expirationTtl: 40 * 86400 }).catch(() => {});
    return body;
  } catch (e) {
    if (velho) return { ...velho, desatualizado: true, erroFonte: String(e?.message || e).slice(0, 120) };
    throw e;
  }
}

export async function sazonalidadeRotaV1473(req, env, E, fetcher = fetch, agora = Date.now()) {
  const u = new URL(req.url);
  const tk = limparTk(u.searchParams.get('tk'));
  const s = tk && simbolo(tk);
  if (!s) return E({ versao: VERSAO_SAZONALIDADE, erro: 'ativo_invalido' }, req, env, 400, 'no-store');
  const desde = u.searchParams.get('desde') || '';
  const cache = globalThis.caches?.default;
  const ck = new Request(`${u.origin}/v1/sazonalidade?tk=${tk}&v=${VERSAO_SAZONALIDADE}&d=${hojeBR(agora)}&h=${Math.floor(agora / 3600e3)}`);
  if (cache) {
    const hit = await cache.match(ck).catch(() => null);
    if (hit) return E(recortar(await hit.json(), desde), req, env, 200, 'public, max-age=1800');
  }
  try {
    const body = await obter(s, env, fetcher, agora);
    if (cache && !body.desatualizado) await cache.put(ck, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } })).catch(() => {});
    return E(recortar(body, desde), req, env, 200, body.desatualizado ? 'no-store' : 'public, max-age=1800');
  } catch (e) {
    return E({ versao: VERSAO_SAZONALIDADE, tk, erro: String(e?.message || e).slice(0, 160) }, req, env, 502, 'no-store');
  }
}
