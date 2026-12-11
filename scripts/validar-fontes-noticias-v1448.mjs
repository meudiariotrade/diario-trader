// v1448: confere ao vivo cada fonte de notícias (só leitura, sem chave). Não falha o CI:
// imprime quantas manchetes válidas cada fonte devolveu, para tirar da lista as que não respondem.
import { FONTES_V1448, lerFonteV1448, traduzirTitulosV1448, contagemFontesV1448 } from '../cloudflare/diario-noticias/noticias-fontes-v1448.mjs';
const agora = Date.now();
const linhas = await Promise.all(FONTES_V1448.map(async (f) => {
  try {
    const r = await fetch(f.url, { headers: f.formato === 'x' ? { Accept: 'application/rss+xml, application/xml, text/xml' }
      : f.formato === 'ibge' ? { Accept: 'application/json' }
      : { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', 'User-Agent': 'DiarioTraderPublicFeed/1.0 (GitHub meudiariotrade)' },
      signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [f, 'HTTP ' + r.status, 0];
    const itens = lerFonteV1448(await r.text(), f, agora);
    return [f, itens.length ? 'ok' : 'vazio', itens.length];
  } catch (e) { return [f, 'erro ' + String(e?.message || e).slice(0, 60), 0]; }
}));
console.log('Fontes:', JSON.stringify(contagemFontesV1448()));
for (const [f, st, n] of linhas) console.log(`${st === 'ok' ? 'OK ' : 'XX '} ${f.grupo.padEnd(8)} ${String(n).padStart(3)}  ${f.nome}  (${st})`);
console.log(`Respondendo com manchetes: ${linhas.filter((l) => l[1] === 'ok').length} de ${linhas.length}`);
try {
  const pt = await traduzirTitulosV1448(fetch, ['Stocks rally as the Fed holds rates steady', 'Bitcoin climbs to a record high']);
  console.log('Tradução: OK →', pt.join(' | '));
} catch (e) { console.log('Tradução: XX', String(e?.message || e).slice(0, 80)); }
