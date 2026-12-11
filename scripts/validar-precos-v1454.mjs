// v1454: confere ao vivo os preços que o app mostra contra uma segunda fonte (Yahoo), só leitura e sem chave.
// Uso: node scripts/validar-precos-v1454.mjs            → testa o módulo direto (TradingView) no CI
//      node scripts/validar-precos-v1454.mjs --publicado → testa as rotas publicadas no Cloudflare
// Imprime cada ativo com as duas cotações e a diferença. Com --estrito, falha se a rota não responder
// ou se mais de um terço dos ativos divergir além do limite (preço de fontes diferentes nunca é idêntico).
import { cotarAtivos } from '../cloudflare/diario-noticias/cotacoes-ativos-v1454.mjs';

const BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
const publicado = process.argv.includes('--publicado');
const estrito = process.argv.includes('--estrito');
const BR = ['ABEV3', 'PETR4', 'VALE3', 'ITUB4', 'BBAS3', 'WEGE3', 'B3SA3', 'BBDC4', 'LEVE3', 'TAEE11'];
const US = ['AAPL', 'MSFT', 'NVDA', 'KO', 'JPM', 'BRK.B'];
const LIMITE = 0.6; // % de diferença tolerada entre duas fontes no mesmo momento

async function yahoo(sim) {
  for (const h of ['query1', 'query2']) {
    try {
      const r = await fetch(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sim)}?range=1d&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) continue;
      const m = (await r.json())?.chart?.result?.[0]?.meta;
      if (m?.regularMarketPrice > 0) return { px: m.regularMarketPrice, at: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null };
    } catch (_) {}
  }
  return null;
}

let itens = {}, origem;
if (publicado) {
  const r = await fetch(`${BASE}/v1/cotacoes-ativos?br=${BR.join(',')}&us=${US.join(',')}`, { signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  console.log('Rota /v1/cotacoes-ativos HTTP', r.status, 'versao', j.versao, 'faltam', (j.faltam || []).join(' ') || '—');
  if (!r.ok || !(j.versao >= 1454)) { console.log('XX rota publicada não respondeu como esperado'); if (estrito) process.exit(1); }
  itens = j.itens || {};
  origem = 'rota publicada';
  // As listas de Mercado › Cotações também precisam bater com a rota nova (mesmo preço em todas as telas).
  for (const aba of ['br', 'us']) {
    try {
      const m = await (await fetch(`${BASE}/v1/macro?modo=cotacoes&aba=${aba}`, { signal: AbortSignal.timeout(15000) })).json();
      const lista = m?.itens || m?.dados?.itens || [];
      let iguais = 0, comp = 0;
      for (const row of lista) {
        const tk = String(row.c || row.s || '').split(':').pop();
        const q = itens[(aba === 'br' ? 'BR:' : 'US:') + tk];
        if (!q || !(row.px > 0)) continue;
        comp++;
        if (Math.abs(row.px / q.px - 1) * 100 <= LIMITE) iguais++;
        else console.log(`   lista ${aba} ${tk}: ${row.px} × rota ${q.px}`);
      }
      console.log(`Lista Mercado › Cotações (${aba}): ${iguais}/${comp} iguais à rota nova`);
    } catch (e) { console.log(`Lista ${aba}: sem resposta (${String(e?.message || e).slice(0, 60)})`); }
  }
} else {
  const j = await cotarAtivos({ br: BR, us: US });
  itens = j.itens;
  origem = 'TradingView direto';
  console.log('Módulo v1454:', Object.keys(itens).length, 'ativos, faltam', j.faltam.join(' ') || '—', j.fontes.erroTv.length ? '| erro TV: ' + j.fontes.erroTv.join('; ') : '');
}

let div = 0, comp = 0;
for (const [mk, lista] of [['BR', BR], ['US', US]]) {
  for (const tk of lista) {
    const q = itens[mk + ':' + tk];
    const y = await yahoo(mk === 'BR' ? tk + '.SA' : tk.replace('.', '-'));
    // v1455: na rota publicada, ativo que o Yahoo tem e a rota não devolveu conta como erro.
    if (!q && y && publicado) { comp++; div++; console.log(`XX ${mk}:${tk.padEnd(6)} ${origem}: —  Yahoo: ${y.px}`); continue; }
    if (!q || !y) { console.log(`?? ${mk}:${tk.padEnd(6)} ${origem}: ${q ? q.px : '—'}  Yahoo: ${y ? y.px : '—'}`); continue; }
    comp++;
    const d = (q.px / y.px - 1) * 100;
    const ok = Math.abs(d) <= LIMITE;
    if (!ok) div++;
    console.log(`${ok ? 'OK' : 'XX'} ${mk}:${tk.padEnd(6)} ${origem}: ${q.px} (${q.fonte}, ${q.at || 'sem hora'})  Yahoo: ${y.px} (${y.at || 'sem hora'})  dif ${d.toFixed(2)}%`);
  }
}
console.log(`Comparados: ${comp}, divergentes acima de ${LIMITE}%: ${div}`);
if (estrito && (comp === 0 || div > comp / 3)) process.exit(1);
