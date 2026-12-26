'use strict';
/* v1735 — Cópia da lista mundial de aviões militares, lida pelo GitHub quando as fontes recusam a Cloudflare. Uso pessoal, com crédito na tela. */
const fs = require('node:fs'), C = ['hex', 'flight', 'r', 't', 'desc', 'dbFlags', 'alt_baro', 'alt_geom', 'gs', 'track', 'squawk', 'category', 'lat', 'lon', 'lastPosition', 'seen_pos', 'seen'];
async function main(saida) {
  let erro = ''; for (const [fonte, u] of [['adsb.fi', 'https://opendata.adsb.fi/api/v2/mil'], ['adsb.lol', 'https://api.adsb.lol/v2/mil']]) try {
    const r = await fetch(u, { headers: { 'User-Agent': 'DiarioTrader/1.0 (uso pessoal)', Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(), l = j.ac || j.aircraft; if (!Array.isArray(l) || !l.length) throw new Error('lista vazia');
    fs.writeFileSync(saida, JSON.stringify({ em: new Date().toISOString(), fonte, ac: l.map((x) => Object.fromEntries(C.filter((k) => x[k] != null).map((k) => [k, x[k]]))) })); console.log('ok', fonte, l.length); return;
  } catch (e) { erro += ` ${fonte} ${e.message}`; }
  throw new Error('sem fonte:' + erro);
}
if (require.main === module) main(process.argv[2] || 'avioes-mil.json').catch((e) => { console.error(e.message); process.exit(1); });
