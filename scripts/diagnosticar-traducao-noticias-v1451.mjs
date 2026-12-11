// Informativo: lê a rota de notícias publicada e mostra se as manchetes em inglês chegam traduzidas.
import { traduzirTitulosV1448 } from '../cloudflare/diario-noticias/noticias-fontes-v1448.mjs';
const base = 'https://diario-trader.lucianosilva43567.workers.dev';
try {
  const r = await fetch(base + '/v1/noticias', { headers: { Origin: 'https://meudiariotrade.github.io' }, signal: AbortSignal.timeout(15000) });
  const s = await r.json();
  const itens = Array.isArray(s.itens) ? s.itens : [];
  const en = itens.filter((x) => x.en), trad = itens.filter((x) => x.tOrig);
  console.log('Rota ao vivo:', JSON.stringify({ status: r.status, atualizadoEm: s.atualizadoEm, rodada: s.rodadaV1448, itens: itens.length, comFid: itens.filter((x) => x.fid).length, ingles: en.length, traduzidas: trad.length, traduzidasUltima: s.traduzidasV1448, traducao: s.traducaoV1448 }));
  for (const x of en.slice(0, 4)) console.log('  EN', x.fonte, '|', x.t, x.tOrig ? '| orig: ' + x.tOrig : '');
} catch (e) { console.log('Rota ao vivo: XX', String(e?.message || e).slice(0, 80)); }
try { console.log('Tradutor daqui:', (await traduzirTitulosV1448(fetch, ['Oil falls as OPEC raises output'])).join(' | ')); }
catch (e) { console.log('Tradutor daqui: XX', String(e?.message || e).slice(0, 120)); }
// Outras chaves gravadas pelo mesmo cron: mostram se o Worker está gravando no KV.
for (const rota of ['/v1/mercado', '/v1/sentimento', '/v1/mesa', '/health']) {
  try {
    const r = await fetch(base + rota, { headers: { Origin: 'https://meudiariotrade.github.io' }, signal: AbortSignal.timeout(15000) });
    const s = await r.json().catch(() => ({}));
    console.log('Rota', rota, r.status, JSON.stringify({ atualizadoEm: s.atualizadoEm || s.gerado || s.em || s.geradoEm, erro: s.erro || s.error, desatualizado: s.desatualizado, ok: s.ok }));
  } catch (e) { console.log('Rota', rota, 'XX', String(e?.message || e).slice(0, 80)); }
}
console.log('Agora (runner):', new Date().toISOString());
