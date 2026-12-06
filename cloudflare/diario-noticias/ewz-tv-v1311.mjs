/* v1311 — Opções do EWZ pelo scanner do TradingView (OPRA, atraso de 15 min).
 * A Cboe passou a recusar a Cloudflare e o GitHub Actions (HTTP 403), então o painel ficava "Pausado".
 * O TradingView entrega, por contrato: strike, vencimento, tipo, IV, delta, gamma, bid/ask e preço teórico.
 * Volume e open interest vêm só quando o scanner os preenche (fora do pregão chegam vazios): o código usa
 * se houver e diz quando não houver. Uma leitura pública, cache de 3 min na borda; sem Supabase. */

const SCAN = 'https://scanner.tradingview.com/options/scan';
const COLS = ['strike', 'expiration', 'option-type', 'iv', 'delta', 'gamma', 'bid', 'ask', 'theoPrice', 'volume', 'open_interest'];
const H = { 'Content-Type': 'application/json', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36' };
export const KV_IV_V1311 = 'diario:ewz:iv30:v1311';

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const ymd = (n) => { const s = String(n || ''); return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null; };
const dataNum = (ms) => Number(new Date(ms).toISOString().slice(0, 10).replace(/-/g, ''));
const dias = (iso, agora) => Math.round((Date.parse(iso + 'T21:00:00Z') - agora) / 864e5);

/** Linhas do scanner → contratos limpos (IV fora de 1%–300% é descartada: cotação sem negócio). */
export function lerCadeia(j) {
  const out = [];
  for (const it of Array.isArray(j?.data) ? j.data : []) {
    const d = Array.isArray(it?.d) ? it.d : [];
    const k = num(d[0]), venc = ymd(d[1]), tipo = d[2] === 'call' ? 'C' : d[2] === 'put' ? 'P' : null;
    if (k == null || !venc || !tipo) continue;
    const iv = num(d[3]);
    out.push({ k, venc, t: tipo, iv: iv != null && iv > 0.01 && iv < 3 ? iv : null, delta: num(d[4]), gamma: num(d[5]), bid: num(d[6]), ask: num(d[7]), teo: num(d[8]), vol: num(d[9]), oi: num(d[10]) });
  }
  return out;
}

/** IV no dinheiro de um vencimento: média de call e put no strike mais perto do spot. */
export function ivAtm(cs, spot) {
  const comIv = cs.filter((c) => c.iv != null);
  if (!comIv.length) return null;
  const k = comIv.reduce((a, c) => (Math.abs(c.k - spot) < Math.abs(a - spot) ? c.k : a), comIv[0].k);
  const v = comIv.filter((c) => c.k === k).map((c) => c.iv);
  return { k, iv: v.reduce((a, b) => a + b, 0) / v.length };
}

/** Resumo da cadeia: IV 30 dias (interpolada na variância), skew de 25Δ, estrutura a termo, volume e OI se houver. */
export function resumoCadeia(C, spot, agora = Date.now()) {
  if (!Array.isArray(C) || !C.length || !(spot > 0)) return null;
  const porVenc = new Map();
  for (const c of C) (porVenc.get(c.venc) || porVenc.set(c.venc, []).get(c.venc)).push(c);
  const termo = [...porVenc.entries()].map(([venc, cs]) => ({ venc, dias: dias(venc, agora), atm: ivAtm(cs, spot), cs }))
    .filter((x) => x.dias >= 2 && x.atm).sort((a, b) => a.dias - b.dias);
  if (!termo.length) return null;
  // IV 30 dias: variância total interpolada no tempo entre os vencimentos vizinhos
  let iv30 = null;
  const a = [...termo].reverse().find((x) => x.dias <= 30), b = termo.find((x) => x.dias >= 30);
  if (a && b && a !== b) { const va = a.atm.iv ** 2 * a.dias, vb = b.atm.iv ** 2 * b.dias; iv30 = Math.sqrt((va + (vb - va) * (30 - a.dias) / (b.dias - a.dias)) / 30); }
  else iv30 = (a || b).atm.iv;
  // skew de 25Δ no vencimento mais perto de 30 dias
  const ref = termo.reduce((m, x) => (Math.abs(x.dias - 30) < Math.abs(m.dias - 30) ? x : m), termo[0]);
  const perto = (t, alvo) => ref.cs.filter((c) => c.t === t && c.iv != null && c.delta != null).sort((x, y) => Math.abs(x.delta - alvo) - Math.abs(y.delta - alvo))[0];
  const p25 = perto('P', -0.25), c25 = perto('C', 0.25);
  const skew = p25 && c25 && Math.abs(p25.delta + 0.25) < 0.1 && Math.abs(c25.delta - 0.25) < 0.1
    ? { venc: ref.venc, dias: ref.dias, put: +(p25.iv * 100).toFixed(1), call: +(c25.iv * 100).toFixed(1), pts: +((p25.iv - c25.iv) * 100).toFixed(1), k_put: p25.k, k_call: c25.k } : null;
  // volume e open interest (só se o scanner preencheu)
  const soma = (t, f) => C.filter((c) => c.t === t && c[f] != null).reduce((s, c) => s + c[f], 0);
  const tem = (f) => C.some((c) => c[f] != null && c[f] > 0);
  const volume = tem('vol') ? { c: soma('C', 'vol'), p: soma('P', 'vol') } : null;
  if (volume) volume.pc = volume.c ? +(volume.p / volume.c).toFixed(2) : null;
  let oi = null;
  if (tem('oi')) {
    const kOi = (t, lado) => { const m = new Map(); for (const c of C) if (c.t === t && c.oi > 0 && (lado > 0 ? c.k >= spot : c.k <= spot)) m.set(c.k, (m.get(c.k) || 0) + c.oi); return [...m.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null; };
    oi = { c: soma('C', 'oi'), p: soma('P', 'oi'), teto: kOi('C', 1), piso: kOi('P', -1) };
    oi.pc = oi.c ? +(oi.p / oi.c).toFixed(2) : null;
  }
  return {
    fonte: 'TradingView · OPRA (atraso de 15 min)', contratos: C.length, vencimentos: termo.length,
    iv30: +iv30.toFixed(4), skew25: skew,
    termo: termo.slice(0, 6).map((x) => ({ venc: x.venc, dias: x.dias, iv: +(x.atm.iv * 100).toFixed(1), k: x.atm.k })),
    volume, oi,
  };
}

/** IV rank pela série diária guardada no KV (no máximo 1 escrita por dia). */
export function ivRank(hist, iv30) {
  const v = Object.values(hist || {}).filter((x) => Number.isFinite(x));
  if (v.length < 20 || !Number.isFinite(iv30)) return { rank: null, nHist: v.length };
  const lo = Math.min(...v), hi = Math.max(...v);
  return { rank: hi > lo ? Math.round(((iv30 - lo) / (hi - lo)) * 100) : null, nHist: v.length, min: +(lo * 100).toFixed(1), max: +(hi * 100).toFixed(1) };
}

export async function ewzOpcoesTV(spot, env, buscar = fetch, agora = Date.now()) {
  if (!(spot > 0)) return null;
  const body = JSON.stringify({
    filter: [{ left: 'type', operation: 'equal', right: 'option' }, { left: 'strike', operation: 'in_range', right: [+(spot * 0.75).toFixed(1), +(spot * 1.25).toFixed(1)] }, { left: 'expiration', operation: 'in_range', right: [dataNum(agora), dataNum(agora + 180 * 864e5)] }],
    index_filters: [{ name: 'underlying_symbol', values: ['AMEX:EWZ'] }], columns: COLS, range: [0, 3000],
  });
  const r = await buscar(SCAN, { method: 'POST', headers: H, body, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('TradingView opções HTTP ' + r.status);
  const res = resumoCadeia(lerCadeia(await r.json()), spot, agora);
  if (!res) return null;
  // histórico diário da IV 30 dias para o IV rank (amostra informada na tela)
  let hist = {};
  try { hist = (await env?.NEWS_CACHE?.get(KV_IV_V1311, 'json')) || {}; } catch (e) { hist = {}; }
  const dia = new Date(agora).toISOString().slice(0, 10);
  if (!(dia in hist) && env?.NEWS_CACHE) {
    hist[dia] = res.iv30;
    const dias = Object.keys(hist).sort().slice(-260);
    hist = Object.fromEntries(dias.map((d) => [d, hist[d]]));
    try { await env.NEWS_CACHE.put(KV_IV_V1311, JSON.stringify(hist)); } catch (e) { /* opcional */ }
  }
  return { ...res, ...ivRank(hist, res.iv30) };
}
