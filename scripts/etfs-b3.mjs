#!/usr/bin/env node
/* v1791 — Ficha dos ETFs da B3 (BOVA11, IVVB11…): nome, cotação de referência, retornos (ano, 1, 3 e 5 anos) e volume do dia.
 * Fonte: scanner público do TradingView (o mesmo dos balanços). O índice que cada ETF segue fica na tela (SEGUE em ficha-sem-base-v1790.js).
 * Saída: dados-publicos/etfs-b3.json. Sem Supabase. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.env.ETFS_SAIDA || path.join(ROOT, 'dados-publicos', 'etfs-b3.json'));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const H = { 'Content-Type': 'application/json', 'User-Agent': UA, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' };
const CHEIO = ['name', 'description', 'close', 'change', 'volume', 'Perf.YTD', 'Perf.Y', 'Perf.3Y', 'Perf.5Y'], MINIMO = ['name', 'description', 'close', 'change', 'volume'];
/* Os ETFs que a busca do app conhece (17-fontes-e-balancos.js) e os mais negociados; a varredura por "etf" completa. */
export const LISTA = ['BOVA11', 'IVVB11', 'SMAL11', 'HASH11', 'BOVV11', 'DIVO11', 'NASD11', 'GOLD11', 'XINA11', 'BBSD11', 'ECOO11', 'FIND11', 'MATB11', 'PIBB11', 'SPXI11', 'ACWI11', 'EURP11', 'WRLD11', 'QBTC11', 'ETHE11', 'BITH11', 'B5P211', 'IMAB11', 'IRFM11', 'FIXA11', 'LFTS11', 'BDIV11', 'TECK11', 'SPXB11', 'BOVB11', 'XFIX11', 'DEBB11', 'NTNS11', 'HTEK11', 'UTEC11', 'SOLH11', 'QETH11', 'BITI11', 'GOVE11', 'META11', 'ESGB11', 'BOVX11', 'AUPO11', 'CASH11', 'LFTB11', 'B5MB11', 'IB5M11', 'USDB11'];
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const r1 = (v) => (num(v) == null ? null : Math.round(v * 10) / 10);
/** Linha do scanner → registro (colunas na ordem de `cols`). Puro. */
export function linha(item, cols) {
  const d = item?.d || [], g = (k) => d[cols.indexOf(k)], tk = String(item?.s || '').split(':').pop().toUpperCase();
  if (!/^[A-Z0-9]{4}11$/.test(tk) || !(num(g('close')) > 0)) return null;
  const o = { nome: String(g('description') || '').replace(/\s+/g, ' ').trim().slice(0, 60) || null, px: num(g('close')), d1: r1(g('change')), ano: r1(g('Perf.YTD')), a1: r1(g('Perf.Y')), a3: r1(g('Perf.3Y')), a5: r1(g('Perf.5Y')), vf: num(g('volume')) != null ? Math.round(num(g('volume')) * num(g('close'))) : null };
  for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
  return [tk, o];
}
async function scan(corpo, cols) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('https://scanner.tradingview.com/brazil/scan', { method: 'POST', headers: H, body: JSON.stringify({ columns: cols, ...corpo }), signal: AbortSignal.timeout(25000) });
      if (r.ok) return (await r.json())?.data || [];
      console.warn('[etfs-b3] HTTP', r.status, (await r.text().catch(() => '')).slice(0, 160)); if (r.status === 400) return null;
    } catch (e) { console.warn('[etfs-b3]', e?.message || e); }
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  return null;
}
async function main() {
  const etfs = {}; let cols = CHEIO;
  const pedidos = [{ symbols: { tickers: LISTA.map((t) => 'BMFBOVESPA:' + t), query: { types: [] } } }, { filter: [{ left: 'typespecs', operation: 'has', right: ['etf'] }], sort: { sortBy: 'volume', sortOrder: 'desc' }, range: [0, 200] }];
  for (const p of pedidos) {
    let d = await scan(p, cols);
    if (d === null && cols === CHEIO) { cols = MINIMO; d = await scan(p, cols); }
    for (const it of d || []) { const x = linha(it, cols); if (x && !etfs[x[0]]) etfs[x[0]] = x[1]; }
  }
  if (Object.keys(etfs).length < 15) { console.warn('[etfs-b3] só ' + Object.keys(etfs).length + ' ETFs; arquivo anterior mantido.'); process.exitCode = 1; return; }
  const out = { versao: 1791, gerado_em: new Date().toISOString(), fonte: 'TradingView (scanner público)', campos: { px: 'cotação de referência', d1: 'variação do dia %', ano: 'no ano %', a1: '1 ano %', a3: '3 anos %', a5: '5 anos %', vf: 'volume financeiro do dia, R$' }, colunas: cols === CHEIO ? 'completas' : 'sem retornos', etfs };
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log('[etfs-b3] ' + Object.keys(etfs).length + ' ETFs, colunas ' + out.colunas);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('Falha nos ETFs da B3:', e); process.exitCode = 1; });
