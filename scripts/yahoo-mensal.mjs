/* v1695 — Barras mensais e proventos do Yahoo, com os desdobramentos separados (para comparar com as ações da CVM de cada ano). */
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'], UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** → { b: [{ t:'AAAA-MM', y: fechamento ajustado por desdobramento, a: ajustado também por proventos, v: volume, f: fator dos desdobramentos depois do mês }], div: [['AAAA-MM-DD', valor]] } */
export function lerYahoo(j) {
  const r = j?.chart?.result?.[0], ts = r?.timestamp, q = r?.indicators?.quote?.[0], adj = r?.indicators?.adjclose?.[0]?.adjclose; if (!Array.isArray(ts) || !Array.isArray(q?.close)) return null;
  const sp = Object.values(r.events?.splits || {}).map((s) => ({ d: +s.date, f: +s.numerator / +s.denominator })).filter((s) => s.d > 0 && s.f > 0 && s.f !== 1), m = new Map();
  ts.forEach((t, i) => { const y = q.close[i], a = adj?.[i] ?? y; if (!(y > 0 && a > 0)) return; const k = new Date(t * 1000).toISOString().slice(0, 7), fim = new Date(k + '-01T00:00:00Z'); fim.setUTCMonth(fim.getUTCMonth() + 1); m.set(k, { t: k, y, a, v: q.volume?.[i] > 0 ? q.volume[i] : m.get(k)?.v || 0, f: sp.filter((s) => s.d >= fim / 1000).reduce((p, s) => p * s.f, 1) }); });
  return { b: [...m.values()], div: Object.values(r.events?.dividends || {}).filter((d) => d.amount > 0).map((d) => [new Date(d.date * 1000).toISOString().slice(0, 10), +(+d.amount).toFixed(6)]).sort((a, b) => a[0].localeCompare(b[0])) };
}
export async function baixarMensal(ticker, anos = 12) {
  for (let t = 0; t < 2; t++) { for (const h of HOSTS) try { const r = await fetch(`https://${h}/v8/finance/chart/${encodeURIComponent(ticker + '.SA')}?range=${anos}y&interval=1mo&events=div,split`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return null; if (!r.ok) continue; const x = lerYahoo(await r.json()); if (x?.b.length) return x; } catch { /* próximo endereço */ } await espera(1000); }
  return null;
}
export async function baixarVarios(tickers, { paralelo = 5, anos = 12 } = {}) { const o = {}, sem = []; let i = 0; await Promise.all(Array.from({ length: paralelo }, async () => { while (i < tickers.length) { const t = tickers[i++], x = await baixarMensal(t, anos); if (x) o[t] = x; else sem.push(t); } })); return { dados: o, sem: sem.sort() }; }
