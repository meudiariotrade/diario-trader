#!/usr/bin/env node
/* v1146 — Cadeia de opções do EWZ (Cboe pública, atraso de 15 min) gravada no KV da Cloudflare pelo GitHub Actions.
 * Por quê: antes a função ewz do Supabase buscava a Cboe; o Worker da Cloudflare recebe 403 da Cboe.
 * Mesma requisição simples da função antiga (sem disfarce de navegador), só dados públicos, nada de Supabase.
 * O Worker (/v1/ewz e o cron) lê a chave diario:ewz:cboe:v1 e calcula fluxo, OI, IV, DEX/GEX como antes. */
'use strict';
const URL_CBOE = 'https://cdn.cboe.com/api/global/delayed_quotes/options/EWZ.json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const KEY = 'diario:ewz:cboe:v1', KV_TTL = 4 * 86400;
const token = process.env.CF_TOKEN, account = process.env.CF_ACCOUNT, ns = process.env.CF_KV_NAMESPACE || '6fbbde51848b47919b38de922f6c0362';
const num = x => (x == null || x === '' || !Number.isFinite(+x) ? null : +x);

/* Mantém só os campos que o motor usa (o arquivo da Cboe passa de 5 MB). */
function enxuga(json, agora = Date.now()) {
  const d = json && json.data;
  if (!d || !Array.isArray(d.options) || !d.options.length) throw Error('Cadeia da Cboe vazia.');
  const options = [];
  for (const o of d.options) {
    if (!/^EWZ\d{6}[CP]\d{8}$/.test(String(o.option || ''))) continue;
    options.push({ option: o.option, last_trade_price: num(o.last_trade_price) || 0, volume: num(o.volume) || 0, bid: num(o.bid) || 0, ask: num(o.ask) || 0, open_interest: num(o.open_interest), iv: num(o.iv) || 0, delta: num(o.delta), gamma: num(o.gamma) });
  }
  if (!options.some(o => o.iv > 0 && o.open_interest != null && o.delta != null && o.gamma != null)) throw Error('Cadeia da Cboe sem gregas/OI.');
  return { fonte: 'Cboe', coletado_em: new Date(agora).toISOString(), cboe_ts: json.timestamp || null, data: { current_price: num(d.current_price), close: num(d.close), prev_day_close: num(d.prev_day_close), options } };
}

async function main() {
  const r = await fetch(URL_CBOE, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Error('Cboe HTTP ' + r.status);
  const snap = enxuga(await r.json());
  const body = JSON.stringify(snap);
  console.log(JSON.stringify({ opcoes: snap.data.options.length, spot: snap.data.current_price, bytes: body.length }));
  if (!token || !account) { console.log('Sem credenciais Cloudflare; KV não atualizado.'); return; }
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${ns}/values/${encodeURIComponent(KEY)}?expiration_ttl=${KV_TTL}`;
  const p = await fetch(url, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(30000) });
  const j = await p.json().catch(() => ({}));
  if (!p.ok || j.success === false) throw Error('KV HTTP ' + p.status + ' ' + JSON.stringify(j.errors || []).slice(0, 200));
  console.log('KV atualizado: ' + KEY);
}
if (require.main === module) main().catch(e => { console.error(String(e.message || e)); process.exitCode = 1; });
module.exports = { enxuga, KEY };
