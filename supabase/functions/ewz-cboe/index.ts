// supabase/functions/ewz-cboe/index.ts — v1147
// Única tarefa: buscar a cadeia pública de opções do EWZ na Cboe (atraso de 15 min) e devolvê-la enxuta ao Worker.
// Por quê aqui: a Cboe recusa (403) a Cloudflare e o GitHub Actions; a função ewz antiga do Supabase sempre funcionou.
// Custo: só o Worker chama (cron a cada 15 min no pregão de NY, ~26 chamadas/dia útil), resposta gzip de dezenas de KB.
// Sem tabelas, sem banco, sem logs extras. Acesso só com a chave de serviço (Authorization) ou CRON_SECRET (x-cron-secret).
// Publicar: supabase functions deploy ewz-cboe --no-verify-jwt

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '', CRON = Deno.env.get('CRON_SECRET') || '';
const DIAS = 130, FAIXA = 0.4;

/** Compara segredos sem vazar pelo tempo de resposta. Segredo vazio nunca confere. */
export function segredoIgual(recebido: string | null, esperado: string): boolean {
  if (!esperado || typeof recebido !== 'string') return false;
  const a = new TextEncoder().encode(recebido), b = new TextEncoder().encode(esperado);
  let d = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) d |= (a[i % (a.length || 1)] ?? 0) ^ b[i];
  return d === 0 && a.length === b.length;
}
const num = (x: unknown) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));

/** Mantém só vencimentos até 130 dias e strikes a até 40% do preço, com os campos que o motor usa. */
export function enxuga(json: any, agora = Date.now()) {
  const d = json?.data;
  if (!d || !Array.isArray(d.options) || !d.options.length) throw new Error('Cadeia da Cboe vazia.');
  const spot = num(d.current_price) || num(d.close) || num(d.prev_day_close);
  const lim = new Date(agora + DIAS * 864e5).toISOString().slice(0, 10), hoje = new Date(agora).toISOString().slice(0, 10);
  const options = [];
  for (const o of d.options) {
    const m = /^EWZ(\d{2})(\d{2})(\d{2})[CP](\d{8})$/.exec(String(o?.option || ''));
    if (!m) continue;
    const venc = `20${m[1]}-${m[2]}-${m[3]}`, k = Number(m[4]) / 1000;
    if (venc < hoje || venc > lim || (spot && Math.abs(k / spot - 1) > FAIXA)) continue;
    options.push({ option: o.option, last_trade_price: num(o.last_trade_price) || 0, volume: num(o.volume) || 0, bid: num(o.bid) || 0, ask: num(o.ask) || 0, open_interest: num(o.open_interest), iv: num(o.iv) || 0, delta: num(o.delta), gamma: num(o.gamma) });
  }
  if (!options.some((o) => o.iv > 0 && o.open_interest != null && o.delta != null && o.gamma != null)) throw new Error('Cadeia da Cboe sem gregas/OI.');
  return { fonte: 'Cboe', coletado_em: new Date(agora).toISOString(), cboe_ts: json.timestamp || null, data: { current_price: num(d.current_price), close: num(d.close), prev_day_close: num(d.prev_day_close), options } };
}

let cache: { ts: number; corpo: Uint8Array } | null = null;
async function gzip(txt: string) {
  const s = new Blob([txt]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

if (import.meta.main) Deno.serve(async (req) => {
  const auth = req.headers.get('authorization') || '';
  const ok = segredoIgual(auth.replace(/^Bearer\s+/i, ''), SVC) || segredoIgual(req.headers.get('x-cron-secret'), CRON);
  if (!ok) return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  try {
    if (!cache || Date.now() - cache.ts > 5 * 60_000) {
      const r = await fetch('https://cdn.cboe.com/api/global/delayed_quotes/options/EWZ.json', { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error('Cboe HTTP ' + r.status);
      cache = { ts: Date.now(), corpo: await gzip(JSON.stringify(enxuga(await r.json()))) };
    }
    return new Response(cache.corpo, { headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error).message || e).slice(0, 200) }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
});
