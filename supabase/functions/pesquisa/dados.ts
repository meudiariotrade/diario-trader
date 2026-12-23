// v621: coleta direta de dados reais (sem IA) para a aba Análises — B3 e exterior (EUA).
// B3: ticker com número no fim (PETR4, BBAS3, MXRF11, ROXO34, BOVA11) → Yahoo "<TK>.SA" + brapi (reserva).
// Exterior: só letras (AAPL, NVDA, IAU, IVV, SPY, EWZ) → Yahoo.
type Env = (key: string) => string | undefined;
// v1699: DiarioFiscal entra por relatorio.ts (src/shared/dados-certificados-v1699.js).
const FISCAL = (): any => (globalThis as any).DiarioFiscal || null;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

export const ehB3 = (t: string) => /^[A-Z]{4}\d{1,2}$/.test(t);
export const ehExterior = (t: string) => /^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(t);
export const mercadoDe = (t: string) => (ehB3(t) ? 'B3' : 'EUA');
export const simbolo = (t: string) => (ehB3(t) ? t + '.SA' : t.replace('.', '-'));
export const moedaDe = (t: string) => (ehB3(t) ? 'BRL' : 'USD');

const num = (v: any): number | null => {
  const x = v && typeof v === 'object' ? v.raw : v;
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
};

let YH: { cookie: string; crumb: string; ts: number } | null = null;
async function yhAuth(fetcher: typeof fetch) {
  if (YH && Date.now() - YH.ts < 30 * 60_000) return YH;
  const r = await fetcher('https://fc.yahoo.com', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  await r.text().catch(() => '');
  const c = await fetcher('https://query1.finance.yahoo.com/v1/test/getcrumb', { headers: { 'User-Agent': UA, Cookie: cookie }, signal: AbortSignal.timeout(8000) });
  const crumb = await c.text();
  if (!c.ok || !crumb || crumb.includes('<')) throw new Error('Yahoo Finance não liberou a consulta (crumb, HTTP ' + c.status + ').');
  return (YH = { cookie, crumb, ts: Date.now() });
}

async function yJson(url: string, fetcher: typeof fetch, auth = true) {
  const a = auth ? await yhAuth(fetcher) : null;
  const u = a ? url + (url.includes('?') ? '&' : '?') + 'crumb=' + encodeURIComponent(a.crumb) : url;
  const r = await fetcher(u, { headers: { 'User-Agent': UA, ...(a ? { Cookie: a.cookie } : {}) }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('Yahoo Finance HTTP ' + r.status + (t ? ': ' + t.replace(/\s+/g, ' ').slice(0, 160) : '')); }
  return r.json();
}

const MODS = 'price,summaryDetail,defaultKeyStatistics,financialData,assetProfile,calendarEvents,fundProfile,topHoldings,earnings';
const TIPOS_Q = ['quarterlyTotalRevenue', 'quarterlyOperatingRevenue', 'quarterlyNetIncome', 'quarterlyEBITDA', 'quarterlyOperatingCashFlow', 'quarterlyFreeCashFlow', 'quarterlyStockholdersEquity', 'quarterlyTotalDebt', 'quarterlyCashAndCashEquivalents'];
const TIPOS_A = ['annualTotalRevenue', 'annualNetIncome', 'annualFreeCashFlow', 'annualStockholdersEquity', 'annualDilutedEPS'];

function serie(ts: any, tipo: string) {
  const it = (ts?.timeseries?.result || []).find((x: any) => Array.isArray(x?.meta?.type) && x.meta.type[0] === tipo);
  return ((it && it[tipo]) || []).filter(Boolean).map((x: any) => ({ data: String(x.asOfDate || ''), valor: num(x.reportedValue), ...(x.currencyCode ? { moeda: String(x.currencyCode) } : {}) })).filter((x: any) => x.valor != null).slice(-12);
}

/** Dividendos dos últimos 5 anos pelo histórico do Yahoo (eventos div). */
async function dividendos(sym: string, fetcher: typeof fetch) {
  try {
    const j = await yJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1mo&events=div`, fetcher, false);
    const ev = j?.chart?.result?.[0]?.events?.dividends || {};
    return Object.values(ev).map((d: any) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: num(d.amount) })).filter((d: any) => d.valor != null).sort((a: any, b: any) => a.data.localeCompare(b.data));
  } catch { return []; }
}

async function brapi(tk: string, env: Env, fetcher: typeof fetch) {
  const token = env('BRAPI_TOKEN') || '';
  const r = await fetcher(`https://brapi.dev/api/quote/${encodeURIComponent(tk)}?modules=summaryProfile,defaultKeyStatistics,financialData&dividends=true${token ? '&token=' + encodeURIComponent(token) : ''}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error('brapi HTTP ' + r.status);
  const j = await r.json(), q = j?.results?.[0];
  if (!q) throw new Error('brapi sem resultado');
  return q;
}

let CVM_CACHE: { data: any; ts: number } | null = null;
const CVM_HIST_URL = 'https://meudiariotrade.github.io/diario-trader/dados-publicos/cvm-historico.json';
async function cvmHistoricoB3(tk: string, fetcher: typeof fetch) {
  try {
    if (!CVM_CACHE || Date.now() - CVM_CACHE.ts > 3600_000) {
      const r = await fetcher(CVM_HIST_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) return null;
      const j = await r.json();
      if (!j?.tickers || !j?.empresas) return null;
      CVM_CACHE = { data: j, ts: Date.now() };
    }
    const cnpj = CVM_CACHE.data.tickers[tk];
    const emp = cnpj ? CVM_CACHE.data.empresas[cnpj] : null;
    if (!emp?.a) return null;
    const anos = Object.keys(emp.a).map(Number).filter(Number.isFinite).sort((a, b) => a - b).slice(-5);
    if (!anos.length) return null;
    const ult = emp.a[String(anos.at(-1))];
    return {
      cnpj,
      anos,
      ultimo_ano: anos.at(-1),
      ultimo: ult,
      anual: {
        totalRevenue: anos.filter((y) => num(emp.a[String(y)]?.rec) != null).map((y) => ({ data: `${y}-12-31`, valor: Number(emp.a[String(y)].rec) })),
        netIncome: anos.filter((y) => num(emp.a[String(y)]?.luc) != null).map((y) => ({ data: `${y}-12-31`, valor: Number(emp.a[String(y)].luc) })),
        stockholdersEquity: anos.filter((y) => num(emp.a[String(y)]?.pl) != null).map((y) => ({ data: `${y}-12-31`, valor: Number(emp.a[String(y)].pl) })),
      },
    };
  } catch { return null; }
}

export type Ficha = Record<string, any>;

/** v1696: proventos de 12 meses só valem se outra conta confirmar. A lista da fonte às vezes vem incompleta (ITUB4 com
 *  R$ 0,02) ou com evento repetido (PETR4). Candidatos: soma dos eventos, yield × preço e payout × lucro por ação. */
export function proventos12m(soma: number, dy: number | null, payout: number | null, lpa: number | null, preco: number) {
  const perto = (a: any, b: any) => a > 0 && b > 0 && Math.abs(a - b) / Math.max(a, b) <= 0.2;
  const porDy = dy != null && dy > 0 && preco > 0 ? dy * preco : null, porPayout = payout != null && payout > 0 && payout <= 2 && lpa != null && lpa > 0 ? payout * lpa : null;
  if (!(soma > 0) && !porDy) return { dividendos_12m: null, dividendos_12m_base: null };
  if (perto(soma, porDy) || perto(soma, porPayout)) return { dividendos_12m: soma, dividendos_12m_base: 'soma dos proventos' };
  if (perto(porDy, porPayout)) return { dividendos_12m: porDy, dividendos_12m_base: 'pelo dividend yield' };
  return { dividendos_12m: soma > 0 && !porDy && !porPayout ? soma : null, dividendos_12m_base: null };
}

/** v1696: uma foto só dos dados por relatório. O app manda o preço, o yield e o setor que mostra; o relatório usa os mesmos. */
export function validarFoto(foto: any, tickers: string[], agora = Date.now()) {
  if (!foto || typeof foto !== 'object') return null;
  const o: any = {};
  for (const t of tickers) {
    const q = foto[t], em = Date.parse(q?.em || ''), px = Number(q?.px);
    if (!(px > 0) || !Number.isFinite(em) || em > agora + 60000 || agora - em > 5 * 864e5) continue;
    const n = (v: any, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null);
    o[t] = { px, em: new Date(em).toISOString(), d1: n(q.d1, -60, 60), dy: n(q.dy, 0, 35), prov12: n(q.prov12, 0.0001, px * 0.6), fonte: /^[\p{L}\d .·-]{1,20}$/u.test(String(q.fonte || '')) ? String(q.fonte) : 'app', ...(typeof q.fin === 'boolean' ? { fin: q.fin } : {}), ...(/^[\p{L}\d &/.,-]{2,40}$/u.test(String(q.setor || '')) ? { setor: String(q.setor) } : {}) };
    // v1697: fundamentos da base dos Rankings, em %, com limites; campo fora da faixa é ignorado.
    const F = q.fund && typeof q.fund === 'object' ? q.fund : null, M = F?.med && typeof F.med === 'object' ? F.med : null;
    if (F) o[t].fund = { pl: n(F.pl, 0.01, 1000), pvp: n(F.pvp, 0.01, 500), ev: n(F.ev, 0.01, 500), roe: n(F.roe, -500, 500), roic: n(F.roic, -500, 500), ml: n(F.ml, -1000, 1000), me: n(F.me, -1000, 1000), de: n(F.de, -200, 200), base: /^\d{4}-\d{2}-\d{2}$/.test(String(F.base || '')) ? F.base : null, med: M ? { n: n(M.n, 5, 5000), pl: n(M.pl, 0.01, 1000), ev: n(M.ev, 0.01, 500), roe: n(M.roe, -500, 500) } : null };
  }
  // v1699: ficha oficial (CVM/B3) e linha dos EUA. O aparelho manda a entrada; a conta e as provas são refeitas aqui.
  for (const t of Object.keys(o)) {
    const c = foto[t]?.cert, FS = FISCAL(); if (!FS) break;
    if (c?.ficha) { const ficha = FS.limparFicha(c.ficha); if (ficha && ficha.tk === t) { const tv: any = {}; for (const k of ['cap', 'pl', 'pvp', 'roe', 'margem_liquida', 'fcf_yield', 'ev_ebitda', 'dy']) tv[k] = typeof c.tv?.[k] === 'number' && Number.isFinite(c.tv[k]) ? c.tv[k] : null; o[t].cert = { ficha, tv }; } }
    const u = foto[t]?.us; if (u && typeof u === 'object') { const row: any = {}; for (const k of ['market_cap_usd', 'pl', 'pvp', 'roe', 'roic', 'margem_liquida', 'price_sales', 'fcf_yield', 'fcf_margin', 'ev_ebitda', 'ev_fcf', 'dividend_yield', 'peg_ratio', 'net_debt_ebitda', 'payout_implicito', 'preco_referencia']) row[k] = typeof u[k] === 'number' && Number.isFinite(u[k]) ? u[k] : null; for (const k of ['data_competencia_balanco', 'documento_balanco_tipo']) row[k] = typeof u[k] === 'string' && u[k].length <= 12 ? u[k] : null; o[t].us = row;
      const f = foto[t]?.usf ? FS.limparFicha(foto[t].usf) : null; if (f && f.tk === t && f.mk === 'US' && f.moeda === 'USD') o[t].usf = f; } // v1702: 12 meses da SEC
  }
  if (Object.keys(o).length && foto._taxas && typeof foto._taxas === 'object') { const T: any = {}; for (const [k, x] of Object.entries(foto._taxas).slice(0, 20) as any) if (/^[a-z0-9]{2,12}$/i.test(k) && x) T[k] = { v: typeof x.v === 'number' && Number.isFinite(x.v) ? x.v : null, data: /^\d{4}-\d{2}-\d{2}$/.test(String(x.data)) ? x.data : null, st: /^[a-z_]{4,14}$/.test(String(x.st)) ? x.st : 'ausente' }; o._taxas = T; }
  if (Object.keys(o).length && foto._macro && typeof foto._macro === 'object') { const m = (k: string) => { const v = foto._macro[k]; return typeof v === 'number' && Number.isFinite(v) && v > -20 && v < 100 ? v : null; }; o._macro = { selic: m('selic'), ipca12: m('ipca12'), fed: m('fed'), us10y: m('us10y') }; }
  return Object.keys(o).length ? o : null;
}
/** v1699: tudo o que o relatório imprime de fundamento sai da ficha oficial, em reais e em 12 meses. Reprovado fica nulo
 *  com o motivo em f.fiscal; a coleta de mercado não preenche o buraco. */
function certificada(q: any): any {
  const FS = FISCAL(); if (!FS) return null;
  const usOf = q.us && q.usf && FS.fichaServe(q.usf, q.us) ? q.usf : null;
  if (q.us && !usOf) { const R = FS.provarUS(q.us, null), v = (k: string, m = 1) => (R.I[k]?.v == null ? null : R.I[k].v * m), o: any = { fiscal: FS.selo(R, { ate: q.us.data_competencia_balanco }) }; for (const k of ['pl', 'roe', 'margem_liquida']) if (R.I[k]?.st && R.I[k].st !== 'ok' && R.I[k].st !== 'cob') o[k] = v(k); if (R.I.fcf_yield?.st === 'conf') o.fcf_conferencia = R.I.fcf_yield.motivo; return o; }
  const c = usOf ? { ficha: usOf, tv: {} } : q.cert; if (!c?.ficha) return null;
  const us = !!usOf, moeda = us ? 'USD' : 'BRL', F = c.ficha, R = us ? FS.provarUS(q.us, null, usOf, q.px) : FS.provar(F, q.px, c.tv || {}), I = R.I, B = R.base, v = (k: string, m = 1) => (I[k]?.v == null ? null : I[k].v * m), ok = (k: string) => I[k]?.st === 'ok';
  const serie = (k: string) => F.tri.filter((x: any) => x[k] != null).map((x: any) => ({ data: x.t, valor: x[k], moeda })).reverse(), anual = (k: string) => F.anos.filter((x: any) => x[k] != null).map((x: any) => ({ data: x.a + '-12-31', valor: x[k], moeda }));
  return {
    fiscal: FS.selo(R, F), ...(us ? {} : { cert: { ficha: F, tv: c.tv } }), base_fundamentos: `${us ? 'SEC' : 'CVM'}, 12 meses até ${F.ate.split('-').reverse().join('/')}`,
    lpa: v('lpa'), vpa: v('vpa'), acoes: ok('vpa') || ok('lpa') ? B.acoes / (F.unit || 1) : null, valor_mercado: B.cap,
    pl: v('pl'), pvp: v('pvp'), ev_ebitda: v('ev_ebitda'), roe: v('roe', .01), roic: v('roic', .01), margem_liquida: v('margem_liquida', .01), margem_ebitda: v('margem_ebitda', .01), div_liq_ebitda: v('div_liq_ebitda'),
    dy: v('dividend_yield', .01), payout: v('payout', .01), dividendos_12m: F.prov12 != null && ok('dividend_yield') ? F.prov12 : null, dividendos_12m_base: F.prov12 != null ? us ? 'SEC, declarados em 12 meses' : 'B3, pela data com' : null,
    divida_total: F.fin ? null : F.div, caixa: F.fin ? null : F.cx, fco: F.fin ? null : F.fco, fcl: F.fin || !ok('fcf_yield') ? null : B.fcl, lucro_12m: F.luc, dl_ficha: B.dl,
    moeda_balanco: moeda, moeda_serie: moeda, cvm_divergencia: null, lucro_mediana: FS.medianaAnos(F, 'luc'), fcl_mediana: FS.medianaAnos(F, 'fcl'),
    trimestral: { totalRevenue: serie('rec'), netIncome: serie('luc') }, anual: { totalRevenue: anual('rec'), netIncome: anual('luc'), freeCashFlow: anual('fcl') },
  };
}
export function aplicarFoto(f: Ficha, q: any): Ficha {
  if (!f || !q || !(f.preco > 0) || Math.abs(q.px / f.preco - 1) > 0.2) return f;
  const k = q.px / f.preco, x = (v: any, m: number) => (typeof v === 'number' && Number.isFinite(v) ? v * m : v);
  const dy = q.dy != null ? q.dy / 100 : x(f.dy, 1 / k), div = q.prov12 != null ? { dividendos_12m: q.prov12, dividendos_12m_base: 'B3, pela data com' } : proventos12m(f.dividendos_12m || 0, dy, f.payout, f.lpa, q.px);
  const F = q.fund, fu: any = {};
  if (F) { // v1697: mesma base nos dois PDFs; o que os Rankings não têm continua da fonte da coleta
    for (const [de, para, k2] of [['pl', 'pl', 1], ['pvp', 'pvp', 1], ['ev', 'ev_ebitda', 1], ['roe', 'roe', .01], ['roic', 'roic', .01], ['ml', 'margem_liquida', .01], ['me', 'margem_ebitda', .01], ['de', 'div_liq_ebitda', 1]] as const) if (F[de] != null) fu[para] = F[de] * k2;
    if (F.roe != null && F.roe < 0) fu.pl = null; // prejuízo não tem P/L
    fu.base_fundamentos = 'Rankings do app' + (F.base ? ' · ' + F.base.split('-').reverse().join('/') : ''); fu.setor_med = F.med;
  }
  const cert = certificada(q); if (cert) for (const k of Object.keys(fu)) if (k in cert) delete fu[k];
  return { ...f, preco: q.px, hora: q.em, preco_fonte: q.fonte, variacao_dia: q.d1 ?? f.variacao_dia, valor_mercado: x(f.valor_mercado, k), pl: x(f.pl, k), pvp: x(f.pvp, k), dy, ...(q.dy != null || q.prov12 != null ? div : {}), ...(q.fin != null ? { financeiro: q.fin } : {}), ...(q.setor ? { setor_app: q.setor } : {}), ...fu, ...(cert || {}) };
}

/** Ficha completa de um ativo: cotação, perfil, múltiplos, balanços trimestrais/anuais, proventos e ETF. */
export async function coletaAtivo(tk: string, env: Env, fetcher: typeof fetch = fetch): Promise<Ficha> {
  const sym = simbolo(tk), mercado = mercadoDe(tk), erros: string[] = [], fontes: { titulo: string; url: string }[] = [];
  let S: any = null, ts: any = null, bq: any = null, cvm: any = null;
  try { S = (await yJson(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(sym)}?modules=${MODS}`, fetcher))?.quoteSummary?.result?.[0] || null; }
  catch (e) { erros.push((e as Error).message); }
  try {
    const p2 = Math.floor(Date.now() / 1000), p1 = p2 - 6 * 365 * 86400;
    ts = await yJson(`https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(sym)}?symbol=${encodeURIComponent(sym)}&type=${[...TIPOS_Q, ...TIPOS_A].join(',')}&period1=${p1}&period2=${p2}`, fetcher);
  } catch (e) { erros.push('Balanços: ' + (e as Error).message); }
  if (mercado === 'B3') {
    try { bq = await brapi(tk, env, fetcher); } catch (e) { erros.push((e as Error).message); }
    cvm = await cvmHistoricoB3(tk, fetcher);
  }
  const div = await dividendos(sym, fetcher);
  const P = S?.price || {}, SD = S?.summaryDetail || {}, K = S?.defaultKeyStatistics || {}, F = S?.financialData || {}, A = S?.assetProfile || {}, FP = S?.fundProfile || {};
  const BK = bq?.defaultKeyStatistics || {}, BF = bq?.financialData || {}, BS = bq?.summaryProfile || {};
  const tipo = String(P.quoteType || bq?.quoteType || '').toUpperCase(), etf = tipo === 'ETF' || /^(BOVA|IVVB|SMAL|HASH|GOLD|DIVO|SPXI|XINA|NASD|BBSD|ECOO|FIND|GOVE|MATB|PIBB|BOVV|BRAX)11$/.test(tk);
  const preco = num(P.regularMarketPrice) ?? num(F.currentPrice) ?? num(bq?.regularMarketPrice);
  if (preco == null) throw new Error(`Sem cotação para ${tk} (${sym}). ${erros.join(' · ').slice(0, 300)}`);
  fontes.push({ titulo: `Yahoo Finance · ${sym}`, url: `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}` });
  if (bq) fontes.push({ titulo: `brapi · ${tk}`, url: `https://brapi.dev/quote/${encodeURIComponent(tk)}` });
  const doze = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), div12 = div.filter((d: any) => d.data >= doze).reduce((s: number, d: any) => s + d.valor, 0);
  const Q = Object.fromEntries(TIPOS_Q.map((t) => [t.replace('quarterly', '').replace(/^./, (c) => c.toLowerCase()), serie(ts, t)]));
  const AN = Object.fromEntries(TIPOS_A.map((t) => [t.replace('annual', '').replace(/^./, (c) => c.toLowerCase()), serie(ts, t)]));
  if (cvm && !etf) {
    if ((AN.totalRevenue || []).length < 3 && cvm.anual.totalRevenue.length) AN.totalRevenue = cvm.anual.totalRevenue;
    if ((AN.netIncome || []).length < 3 && cvm.anual.netIncome.length) AN.netIncome = cvm.anual.netIncome;
    if ((AN.stockholdersEquity || []).length < 3 && cvm.anual.stockholdersEquity.length) AN.stockholdersEquity = cvm.anual.stockholdersEquity;
  }
  // v1696: sem a receita total do trimestre, usa a operacional da mesma fonte.
  if (!(Q.totalRevenue || []).length && (Q.operatingRevenue || []).length) Q.totalRevenue = Q.operatingRevenue;
  // v1696: moeda em que a fonte entrega o balanço (Petrobras vem em dólar mesmo cotada em real).
  const moedaSerie = [...(Q.netIncome || []), ...(AN.netIncome || []), ...(AN.freeCashFlow || [])].map((x: any) => x.moeda).filter(Boolean).at(-1) || null;
  const cvmUlt = !etf ? cvm?.ultimo || null : null;
  const valor_mercado = num(P.marketCap) ?? num(SD.marketCap) ?? num(bq?.marketCap);
  const plRaw = num(SD.trailingPE) ?? num(bq?.priceEarnings);
  const pvp = num(K.priceToBook) ?? num(BK.priceToBook);
  // v1696: ações de TODAS as classes. sharesOutstanding traz só a classe negociada (PETR4 = só as preferenciais) e
  // distorcia lucro total, conversão de caixa e DCF. Valor de mercado ÷ preço dá o total equivalente.
  const acoesTotal = valor_mercado && preco > 0 ? Math.round(valor_mercado / preco) : null, acoesClasse = num(K.sharesOutstanding) ?? num(BK.sharesOutstanding);
  const acoes = (acoesTotal && acoesClasse && Math.abs(acoesTotal / acoesClasse - 1) > 0.05 ? acoesTotal : acoesClasse) ?? num(cvmUlt?.acoes) ?? (valor_mercado && preco > 0 ? Math.round(valor_mercado / preco) : null);
  const lpa = num(K.trailingEps) ?? num(BK.trailingEps) ?? num(bq?.earningsPerShare) ?? (plRaw && plRaw > 0 ? preco / plRaw : null) ?? (num(cvmUlt?.luc) != null && acoes && acoes > 0 ? Number(cvmUlt.luc) / acoes : null);
  const pl = plRaw ?? (lpa && lpa > 0 ? preco / lpa : null);
  const vpa = num(K.bookValue) ?? num(BK.bookValue) ?? (pvp && pvp > 0 ? preco / pvp : null) ?? (num(cvmUlt?.pl) != null && acoes && acoes > 0 ? Number(cvmUlt.pl) / acoes : null);
  const dy = num(SD.trailingAnnualDividendYield) ?? num(SD.dividendYield) ?? num(SD.yield) ?? (div12 > 0 && preco > 0 ? div12 / preco : null);
  const payout = num(SD.payoutRatio) ?? (div12 > 0 && lpa && lpa > 0 ? div12 / lpa : null);
  const divida_total = num(F.totalDebt) ?? num(BF.totalDebt) ?? num(cvmUlt?.div);
  const caixa = num(F.totalCash) ?? num(BF.totalCash) ?? num(cvmUlt?.cx);
  let cvm_divergencia: string | null = null;
  if (cvmUlt && num(cvmUlt.luc) != null && Number(cvmUlt.luc) > 0 && lpa && lpa > 0 && acoes && acoes > 0) {
    const lucroMkt = lpa * acoes, lucroCvm = Number(cvmUlt.luc);
    const diff = Math.abs(lucroMkt - lucroCvm) / lucroCvm;
    if (diff > 0.35) cvm_divergencia = `Lucro implícito de mercado diverge ${(diff * 100).toFixed(0)}% do último balanço anual oficial CVM (${cvm.ultimo_ano}) — conferir trimestre mais recente no RI.`;
  }
  return {
    ticker: tk, simbolo: sym, mercado, moeda: String(P.currency || bq?.currency || moedaDe(tk)), etf, tipo: etf ? 'ETF' : tipo || 'EQUITY',
    nome: String(P.longName || P.shortName || bq?.longName || tk), setor: A.sector || BS.sector || null, industria: A.industry || BS.industry || null,
    preco, variacao_dia: num(P.regularMarketChangePercent) == null ? null : num(P.regularMarketChangePercent)! * 100, /* v1696: a fonte manda fração */ hora: P.regularMarketTime ? new Date(num(P.regularMarketTime)! * 1000).toISOString() : null,
    valor_mercado, volume_medio: num(SD.averageVolume),
    min52: num(SD.fiftyTwoWeekLow), max52: num(SD.fiftyTwoWeekHigh),
    pl, pvp, ev_ebitda: num(K.enterpriseToEbitda) ?? num(BK.enterpriseToEbitda),
    lpa, vpa, acoes,
    roe: num(F.returnOnEquity) ?? num(BF.returnOnEquity), margem_liquida: num(F.profitMargins) ?? num(BF.profitMargins), margem_ebitda: num(F.ebitdaMargins) ?? num(BF.ebitdaMargins),
    divida_total, caixa, fcl: num(F.freeCashflow) ?? num(BF.freeCashflow), fco: num(F.operatingCashflow) ?? num(BF.operatingCashflow),
    moeda_balanco: F.financialCurrency || null, moeda_serie: moedaSerie,
    dy, payout, ...proventos12m(div12, dy, payout, lpa, preco), dividendos: div.filter((d: any) => d.data >= new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10)).slice(-20),
    cvm_divergencia,
    proximo_resultado: S?.calendarEvents?.earnings?.earningsDate?.[0] ? new Date(num(S.calendarEvents.earnings.earningsDate[0])! * 1000).toISOString().slice(0, 10) : null,
    data_com: S?.calendarEvents?.exDividendDate ? new Date(num(S.calendarEvents.exDividendDate)! * 1000).toISOString().slice(0, 10) : null,
    trimestral: Q, anual: AN,
    etf_info: etf ? { categoria: FP.categoryName || null, familia: FP.family || null, taxa: num(FP.feesExpensesInvestment?.annualReportExpenseRatio) ?? num(SD.expenseRatio) ?? num(FP.annualReportExpenseRatio), patrimonio: num(SD.totalAssets), ytd: num(K.ytdReturn), maiores: (S?.topHoldings?.holdings || []).slice(0, 5).map((h: any) => ({ nome: h.holdingName || h.symbol, peso: num(h.holdingPercent) })) } : null,
    fontes, avisos: erros.slice(0, 4), consultado_em: new Date().toISOString(),
  };
}

/** OHLCV Yahoo Chart e eventos corporativos. Valores são normalizados ao último fator
 *  adjclose/close confirmado; sem adjclose, série fica SEM AJUSTE COMPROVADO.
 *  Nenhuma barra é criada para preencher lacunas. */
export async function candles(tk: string, fetcher: typeof fetch = fetch, semProventos = false) {
 const sym=simbolo(tk),out:any={_meta:{}};
 for(const [name,range,interval] of [['diario','2y','1d'],['semanal','5y','1wk']]){
  try{
   const url='https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(sym)+
     '?range='+range+'&interval='+interval+'&events=div%2Csplits';
   const j=await yJson(url,fetcher,false),v=j?.chart?.result?.[0],q=v?.indicators?.quote?.[0];
   const adj=v?.indicators?.adjclose?.[0]?.adjclose||[],dates=v?.timestamp||[];
   if(!Array.isArray(dates)||!q||dates.length<60)throw Error('Histórico insuficiente');
   const end=dates.length-1,lastRatio=Number(adj[end])/Number(q.close?.[end]);
   const adjusted=!semProventos&&Array.isArray(adj)&&adj.length===dates.length&&
     Number.isFinite(lastRatio)&&lastRatio>0&&
     dates.every((_:number,i:number)=>Number.isFinite(Number(adj[i]))&&Number(adj[i])>0&&
      Number.isFinite(Number(q.close?.[i]))&&Number(q.close[i])>0);
   const corporate=Object.keys(v?.events?.splits||{}).length+
     Object.keys(v?.events?.dividends||{}).length;
   if(corporate&&!adjusted&&!semProventos)throw Error('Evento corporativo sem adjclose verificável');
   const records=dates.map((t:number,i:number)=>{
    const raw=[Number(q.open?.[i]),Number(q.high?.[i]),Number(q.low?.[i]),
     Number(q.close?.[i]),Number(q.volume?.[i])];
    if(raw.slice(0,4).some(x=>!Number.isFinite(x)||x<=0)||
     !Number.isFinite(raw[4])||raw[4]<0)return null;
    const factor=adjusted?(Number(adj[i])/raw[3])/lastRatio:1;
    if(!Number.isFinite(factor)||factor<=0)return null;
    const z=[t,...raw.slice(0,4).map(x=>x*factor),raw[4]];
    if(z[2]<Math.max(z[1],z[4])||z[3]>Math.min(z[1],z[4]))return null;
    return z;
   }).filter(Boolean) as number[][];
   if(records.length<60||records.some((z,i)=>i&&z[0]<=records[i-1][0]))
    throw Error('Série incompleta ou fora de ordem');
   const maxGap=interval==='1wk'?28:14;
   if(records.some((z,i)=>i&&(z[0]-records[i-1][0])>maxGap*86400))
    throw Error('Lacuna temporal de candles sem comprovação');
   out[name]=records;
   out._meta[name]={fonte:url,ajustado:adjusted,
     base_preco:semProventos?'sem_proventos':adjusted?'ajustada':null,
     metodologia:semProventos?'OHLC do Yahoo sem aplicação de adjclose; desdobramentos seguem a série do provedor':adjusted?'adjclose Yahoo normalizado à última sessão':'OHLCV bruto; ajuste NÃO comprovado',
     barras:records.length,ultimo:new Date(records.at(-1)![0]*1000).toISOString(),
     eventos_corporativos:corporate,intervalo:interval};
  }catch(e){
   out[name]=[];out._meta[name]={fonte:'Yahoo Finance Chart',ajustado:false,
    motivo:String((e as Error).message).slice(0,140),intervalo:interval};
  }
 }
 return out;
}

// v998: histórico do Livermore EUA pela rota pública já usada pelo Técnico.
// Nunca usa cotação pontual como candle e nunca certifica ajuste exploratório do Worker.
const EDGE_TECNICO = 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/tecnico-candles';
export function validarCandlesEdge(rows: any, agora = Date.now()) {
 if(!Array.isArray(rows)||rows.length<200||rows.some((q:any,i:number)=>!Array.isArray(q)||q.length!==6||
  !q.every((n:any)=>typeof n==='number'&&Number.isFinite(n))||q[0]<=0||q[1]<=0||q[3]<=0||q[4]<=0||
  q[2]<Math.max(q[1],q[4])||q[3]>Math.min(q[1],q[4])||q[5]<0||
  (i>0&&(q[0]<=rows[i-1][0]||q[0]-rows[i-1][0]>14*86400))))return false;
 const last=rows.at(-1)[0]*1000;
 return last<=agora&&agora-last<=7*86400000;
}
export function semanasDeDiario(rows: number[][]) {
 const groups=new Map<number,number[][]>();
 for(const row of rows){
  const day=new Date(row[0]*1000), monday=Math.floor(Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),day.getUTCDate())/1000)-((day.getUTCDay()+6)%7)*86400;
  const g=groups.get(monday)||[];g.push(row);groups.set(monday,g);
 }
 // Retira a primeira semana possivelmente truncada; a última pode estar em formação.
 return [...groups.values()].slice(1).map(g=>[g[0][0],g[0][1],Math.max(...g.map(x=>x[2])),Math.min(...g.map(x=>x[3])),g.at(-1)![4],g.reduce((n,x)=>n+x[5],0)]);
}
export async function candlesLivermoreEUA(tk: string, fetcher: typeof fetch = fetch) {
 const ticker=tk.replace('-','.');
 let edge:any=null;
 if(/^[A-Z]{1,5}(?:\.[A-Z])?$/.test(ticker)){
  try{
   const url=EDGE_TECNICO+'?market=US&ticker='+encodeURIComponent(ticker)+'&tf=1d';
   const r=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(18000)});
   if(!r.ok)throw Error('HTTP '+r.status);
   const p=await r.json();
   if(p.ok!==true||p.ticker!==ticker||p.market!=='US'||p.tf!=='1d'||!validarCandlesEdge(p.candles))throw Error('Histórico da borda não validado');
   const raw:number[][]=p.candles,a=p.adjustedCandles;
   const aligned=validarCandlesEdge(a)&&a.length===raw.length&&a.every((x:number[],i:number)=>x[0]===raw[i][0]&&x[5]===raw[i][5]&&
     [1,2,3].every(k=>Math.abs(x[k]/raw[i][k]-x[4]/raw[i][4])<=1e-6));
   const lastRatio=aligned?a.at(-1)[4]/raw.at(-1)![4]:1;
   const diario:number[][]=aligned?a.map((x:number[])=>[x[0],x[1]/lastRatio,x[2]/lastRatio,x[3]/lastRatio,x[4]/lastRatio,x[5]]):raw;
   const metodologia=aligned?'Yahoo adjclose via Cloudflare, normalizado à última sessão; ajuste '+(p.adjustedVerified===true?'verificado':'exploratório, não certificado'):'OHLCV nominal via Cloudflare; ajuste corporativo não confirmado';
   const meta={fonte:String(p.source||'Cloudflare histórico diário').slice(0,120),ajustado:aligned&&p.adjustedVerified===true,metodologia,barras:diario.length,ultimo:new Date(diario.at(-1)![0]*1000).toISOString(),intervalo:'1d'};
   edge={diario,semanal:semanasDeDiario(diario),_meta:{diario:meta,semanal:{...meta,intervalo:'1wk',metodologia:metodologia+'; semanas agregadas do diário de 2 anos'}}};
   if(meta.ajustado)return edge;
  }catch{/* Reserva direta existente; não fabrica barras. */}
 }
 const direto=await candles(tk,fetcher);
 if(direto.diario?.length>=200&&validarCandlesEdge(direto.diario)&&(!edge||direto._meta.diario.ajustado===true)){
  if(direto.semanal?.length<40){direto.semanal=semanasDeDiario(direto.diario);direto._meta.semanal={...direto._meta.diario,intervalo:'1wk',metodologia:'Semanas agregadas dos candles diários reais'};}
  return direto;
 }
 // Quando a fonte direta não comprova o ajuste, a série da borda fica explicitamente exploratória; o PDF continua bloqueado.
 return edge||{...direto,diario:[],semanal:[]};
}
