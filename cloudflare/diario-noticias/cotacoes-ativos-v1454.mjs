/* v1454 — Cotação de qualquer ativo (B3 e EUA) numa rota só.
 * GET /v1/cotacoes-ativos?br=ABEV3,LEVE3&us=AAPL,KO
 * Fonte principal: TradingView (mesma das listas de Mercado › Cotações), reserva: Yahoo.
 * v1475: ações dos EUA também pelo Finnhub (chave só no servidor, no cabeçalho). Fica o negócio mais novo;
 * Finnhub ganha o empate. No máximo 25 ações por pedido e 20 s de cache por ação (limite de 60/min do plano).
 * Dado público, cache de borda curto (15 s com bolsa aberta, 120 s fechada). Sem Supabase, sem chave.
 * Cada item leva preço, variação do dia, fechamento anterior, horário do negócio e fonte.
 */
export const VERSAO_COTACOES_ATIVOS = 1675; // v1673: horário real do preço atrasado do TradingView
const FINNHUB_MAX = 25;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const COLS = ['close', 'change', 'change_abs', 'update_time', 'update_mode', 'description', 'currency', 'open', 'high', 'low', 'volume']; // v1675: o dia completo
const BOLSAS_US = ['NASDAQ', 'NYSE', 'AMEX'];
const MAX = 60;

export const limparBr = (s) => {
  const t = String(s || '').trim().toUpperCase().replace(/^BMFBOVESPA:/, '').replace(/\.SA$/, '');
  // v1455: a raiz do código B3 pode ter número (B3SA3), então só a 1ª letra é obrigatória.
  return /^[A-Z][A-Z0-9]{3}\d{1,2}[A-Z]?$/.test(t) ? t : '';
};
export const limparUs = (s) => {
  const t = String(s || '').trim().toUpperCase().replace(/^(?:NASDAQ|NYSE|AMEX):/, '');
  return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t) ? t : '';
};
export function listas(params) {
  const brIn = String(params.get('br') || '').split(',').filter((x) => x.trim());
  const usIn = String(params.get('us') || '').split(',').filter((x) => x.trim());
  const br = [...new Set(brIn.map(limparBr).filter(Boolean))].sort().slice(0, MAX);
  const us = [...new Set(usIn.map(limparUs).filter(Boolean))].sort().slice(0, MAX);
  // v1455: código recusado não some calado; volta em "faltam" para quem pediu saber.
  const recusados = [...brIn.filter((x) => !limparBr(x)).map((x) => 'BR:' + String(x).trim().toUpperCase().slice(0, 12)), ...usIn.filter((x) => !limparUs(x)).map((x) => 'US:' + String(x).trim().toUpperCase().slice(0, 12))].slice(0, 20);
  return { br, us, recusados };
}

const fin = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Normaliza uma linha do scanner. Preço e variação vêm sempre do mesmo instrumento. */
export function linhaTv(row, agora = Date.now()) {
  const d = Array.isArray(row?.d) ? row.d : [];
  const get = (k) => d[COLS.indexOf(k)];
  const px = fin(get('close'));
  if (!(px > 0)) return null;
  const abs = fin(get('change_abs'));
  const ant = abs !== null && px - abs > 0 ? px - abs : null;
  const calc = ant ? (px / ant - 1) * 100 : null;
  const chg = fin(get('change'));
  const ts = fin(get('update_time'));
  // v1673: em "delayed_streaming_900" o update_time é a hora da leitura e o preço é de 15 min antes.
  // O horário passa a ser o do preço, para o Profit ao vivo não perder a comparação de "mais novo".
  const modo = String(get('update_mode') || '');
  const md = /delayed[^0-9]*(\d+)/i.exec(modo), atrasoSeg = md ? +md[1] : /^delayed/i.test(modo) ? 900 : 0;
  const at = ts && ts * 1000 <= agora + 60000 ? new Date(ts * 1000 - atrasoSeg * 1000).toISOString() : null;
  return {
    px,
    atrasoSeg,
    d1: calc !== null ? +calc.toFixed(4) : chg,
    ant: ant !== null ? +ant.toFixed(6) : null,
    at,
    modo: get('update_mode') || null,
    moeda: get('currency') || null,
    nome: get('description') || null,
    fonte: 'TradingView',
    simbolo: row.s,
    divergente: calc !== null && chg !== null && Math.abs(calc - chg) > 0.08,
    abe: fin(get('open')), max: fin(get('high')), min: fin(get('low')), vol: fin(get('volume')),
  };
}

/** Reserva do Yahoo: preço regular e fechamento anterior do mesmo pedido. */
export function linhaYahoo(json, agora = Date.now()) {
  const m = json?.chart?.result?.[0]?.meta;
  const px = fin(m?.regularMarketPrice);
  if (!(px > 0)) return null;
  const ant = fin(m?.chartPreviousClose ?? m?.previousClose);
  const ts = fin(m?.regularMarketTime);
  const at = ts && ts * 1000 <= agora + 60000 ? new Date(ts * 1000).toISOString() : null;
  return { px, d1: ant > 0 ? +((px / ant - 1) * 100).toFixed(4) : null, ant: ant > 0 ? ant : null, at, modo: 'yahoo', moeda: m?.currency || null, nome: null, fonte: 'Yahoo', simbolo: m?.symbol || null, divergente: false };
}

/** v1475: /quote do Finnhub → mesmo formato da rota. c=0 é código que o Finnhub não conhece. */
export function linhaFinnhub(j, tk, agora = Date.now()) {
  const px = fin(j?.c);
  if (!(px > 0)) return null;
  const ant = fin(j?.pc) > 0 ? fin(j.pc) : null;
  const ts = fin(j?.t);
  const at = ts && ts * 1000 <= agora + 60000 ? new Date(ts * 1000).toISOString() : null;
  return { px, d1: ant ? +((px / ant - 1) * 100).toFixed(4) : fin(j?.dp), ant, at, modo: 'finnhub', moeda: 'USD', nome: null, fonte: 'Finnhub', simbolo: tk, divergente: false };
}

async function finnhub(fetcher, token, tk, agora) {
  const cache = globalThis.caches?.default;
  const chave = new Request('https://cache.local/finnhub-quote/' + encodeURIComponent(tk));
  if (cache) {
    const hit = await cache.match(chave).catch(() => null);
    if (hit) return linhaFinnhub(await hit.json().catch(() => null), tk, agora);
  }
  const r = await fetcher('https://finnhub.io/api/v1/quote?symbol=' + encodeURIComponent(tk), { headers: { 'X-Finnhub-Token': token, Accept: 'application/json' }, signal: AbortSignal.timeout(6000), redirect: 'manual' });
  if (!r.ok) throw new Error('Finnhub ' + r.status);
  const j = await r.json();
  if (cache && fin(j?.c) > 0) await cache.put(chave, new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=20' } })).catch(() => {});
  return linhaFinnhub(j, tk, agora);
}

async function scan(fetcher, regiao, tickers) {
  if (!tickers.length) return [];
  const r = await fetcher('https://scanner.tradingview.com/' + regiao + '/scan', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
    body: JSON.stringify({ symbols: { tickers, query: { types: [] } }, columns: COLS }),
  });
  if (!r.ok) throw new Error('TradingView ' + r.status);
  const j = await r.json();
  return Array.isArray(j?.data) ? j.data : [];
}

async function yahoo(fetcher, simbolo) {
  for (const h of ['query1', 'query2']) {
    try {
      const r = await fetcher('https://' + h + '.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(simbolo) + '?range=1d&interval=1d', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (r.ok) return linhaYahoo(await r.json());
    } catch (_) {}
  }
  return null;
}

/** Sessão aberta em alguma das bolsas pedidas (decide o TTL do cache). */
export function bolsaAberta(br, us, agora = Date.now()) {
  const local = (tz) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    return { dia: p.weekday, min: +p.hour * 60 + +p.minute };
  };
  const util = (d) => !['Sat', 'Sun'].includes(d);
  if (br) { const s = local('America/Sao_Paulo'); if (util(s.dia) && s.min >= 9 * 60 + 55 && s.min <= 18 * 60 + 5) return true; }
  if (us) { const s = local('America/New_York'); if (util(s.dia) && s.min >= 4 * 60 && s.min <= 20 * 60) return true; }
  return false;
}

export async function cotarAtivos({ br, us }, fetcher = fetch, agora = Date.now(), finnhubToken = '') {
  const itens = {}, faltam = [];
  const comFinnhub = String(finnhubToken || '').length >= 10 ? us.slice(0, FINNHUB_MAX) : [];
  const [rb, ru, rf] = await Promise.allSettled([
    scan(fetcher, 'brazil', br.map((t) => 'BMFBOVESPA:' + t)),
    scan(fetcher, 'america', us.flatMap((t) => BOLSAS_US.map((b) => b + ':' + t))),
    Promise.all(comFinnhub.map((t) => finnhub(fetcher, finnhubToken, t, agora).catch(() => null))),
  ]);
  for (const row of rb.status === 'fulfilled' ? rb.value : []) {
    const tk = String(row?.s || '').split(':')[1];
    const q = linhaTv(row, agora);
    if (tk && q && br.includes(tk)) itens['BR:' + tk] = q;
  }
  for (const row of ru.status === 'fulfilled' ? ru.value : []) {
    const [bolsa, tk] = String(row?.s || '').split(':');
    const q = linhaTv(row, agora);
    if (!tk || !q || !us.includes(tk)) continue;
    const atual = itens['US:' + tk];
    // Mesmo código em mais de uma bolsa: fica a listagem principal (ordem NASDAQ, NYSE, AMEX).
    if (!atual || BOLSAS_US.indexOf(bolsa) < BOLSAS_US.indexOf(String(atual.simbolo).split(':')[0])) itens['US:' + tk] = q;
  }
  // v1475: Finnhub nas ações dos EUA. Fica o negócio mais novo; empate ou sem horário no TradingView → Finnhub.
  const hora = (q) => Date.parse(q?.at || '') || 0;
  (rf.status === 'fulfilled' ? rf.value : []).forEach((q, i) => {
    if (!q) return;
    const k = 'US:' + comFinnhub[i], tv = itens[k];
    if (!tv || hora(tv) <= hora(q) + 1000) itens[k] = q;
  });
  const reserva = [...br.filter((t) => !itens['BR:' + t]).map((t) => ['BR', t, t + '.SA']), ...us.filter((t) => !itens['US:' + t]).map((t) => ['US', t, t.replace('.', '-')])].slice(0, 20);
  const rs = await Promise.all(reserva.map(([, , s]) => yahoo(fetcher, s).catch(() => null)));
  reserva.forEach(([mk, tk], i) => { if (rs[i]) itens[mk + ':' + tk] = rs[i]; });
  for (const t of br) if (!itens['BR:' + t]) faltam.push('BR:' + t);
  for (const t of us) if (!itens['US:' + t]) faltam.push('US:' + t);
  return {
    versao: VERSAO_COTACOES_ATIVOS,
    consultadoEm: new Date(agora).toISOString(),
    itens,
    faltam,
    fontes: { tradingview: rb.status === 'fulfilled' || ru.status === 'fulfilled', finnhub: Object.values(itens).some((q) => q.fonte === 'Finnhub'), erroTv: [rb, ru].filter((x) => x.status === 'rejected').map((x) => String(x.reason?.message || x.reason)).slice(0, 2) },
  };
}

export async function cotacoesAtivosRotaV1454(req, env, E, fetcher = fetch) {
  const u = new URL(req.url);
  const pedido = listas(u.searchParams);
  if (!pedido.br.length && !pedido.us.length) return E({ versao: VERSAO_COTACOES_ATIVOS, itens: {}, faltam: [], erro: 'sem_ativos' }, req, env, 400, 'no-store');
  const aberta = bolsaAberta(pedido.br.length > 0, pedido.us.length > 0);
  const ttl = aberta ? 15 : 120;
  const cache = globalThis.caches?.default;
  const chave = new Request(u.origin + '/v1/cotacoes-ativos?br=' + pedido.br.join(',') + '&us=' + pedido.us.join(',') + '&v=' + VERSAO_COTACOES_ATIVOS);
  if (cache) {
    const hit = await cache.match(chave).catch(() => null);
    if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=' + ttl);
  }
  try {
    const body = await cotarAtivos(pedido, fetcher, Date.now(), env?.FINNHUB_API_KEY);
    if (pedido.recusados?.length) body.faltam = [...body.faltam, ...pedido.recusados];
    if (cache && Object.keys(body.itens).length) await cache.put(chave, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + ttl } })).catch(() => {});
    return E(body, req, env, 200, Object.keys(body.itens).length ? 'public, max-age=' + ttl : 'no-store');
  } catch (e) {
    return E({ versao: VERSAO_COTACOES_ATIVOS, itens: {}, faltam: [], erro: String(e?.message || e) }, req, env, 502, 'no-store');
  }
}
