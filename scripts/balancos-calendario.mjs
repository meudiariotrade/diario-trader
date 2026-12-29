#!/usr/bin/env node
/* v1790 — Calendário de balanços (Brasil e EUA) para Mercado › Agenda › Balanços.
 * Uma linha por empresa: data do próximo resultado e a do último, pelo scanner público do TradingView
 * (o mesmo pedido do consenso-btc). A data é a que a empresa ou o mercado divulga e pode mudar: a tela diz isso.
 * Brasil: todos os códigos das fichas completas (fichas-completas-br.json), um por empresa (o mais negociado).
 * EUA: as 400 maiores da NYSE e da Nasdaq. Saída: dados-publicos/balancos-calendario.json (sem Supabase). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.env.BALANCOS_SAIDA || path.join(ROOT, 'dados-publicos', 'balancos-calendario.json'));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const H = { 'Content-Type': 'application/json', 'User-Agent': UA, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' };
const COLS = ['name', 'description', 'earnings_release_next_date', 'earnings_release_date', 'market_cap_basic', 'volume', 'close'];

const num = (v) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
/** Segundos (ou ms) desde 1970 → AAAA-MM-DD no horário de Brasília (balanço de noite nos EUA cai no dia certo). */
export function dia(v) {
  const n = num(v);
  if (!(n > 1e9)) return null;
  const d = new Date((n > 1e12 ? n : n * 1000) - 3 * 36e5);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
}
/** Linha do scanner → registro. Data fora de 1 ano para trás e 6 meses para frente é descartada (cadastro velho). */
export function linha(item, hoje) {
  const d = item?.d || [], tk = String(item?.s || '').split(':').pop().toUpperCase();
  if (!tk) return null;
  const lim = (x, a, b) => (x && x >= a && x <= b ? x : null);
  const ini = new Date(Date.parse(hoje + 'T12:00:00Z') - 400 * 864e5).toISOString().slice(0, 10), fim = new Date(Date.parse(hoje + 'T12:00:00Z') + 190 * 864e5).toISOString().slice(0, 10);
  const prox = lim(dia(d[2]), hoje, fim), ult = lim(dia(d[3]), ini, hoje);
  if (!prox && !ult) return null;
  return { tk, nome: String(d[1] || '').replace(/\s+/g, ' ').trim().slice(0, 60) || null, prox, ult, cap: num(d[4]), vol: num(d[5]), px: num(d[6]) };
}
/** Um código por empresa da B3 (PETR3/PETR4 → o de maior volume financeiro). */
export function umPorEmpresa(L, empresaDe) {
  const m = new Map();
  for (const x of L) {
    const k = empresaDe(x.tk) || x.tk.slice(0, 4), a = m.get(k), f = (x.vol || 0) * (x.px || 0);
    if (!a || f > (a.vol || 0) * (a.px || 0)) m.set(k, x);
  }
  return [...m.values()];
}
async function scan(mercado, corpo) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://scanner.tradingview.com/' + mercado + '/scan', { method: 'POST', headers: H, body: JSON.stringify({ columns: COLS, ...corpo }), signal: AbortSignal.timeout(25000) });
      if (r.ok) return (await r.json())?.data || [];
      console.warn(`[balanços] ${mercado} HTTP ${r.status}: ${(await r.text().catch(() => '')).slice(0, 160)}`);
    } catch (e) {
      console.warn(`[balanços] ${mercado}:`, e?.message || e);
    }
    await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)));
  }
  return null;
}
export function enxuga(x) { const o = { tk: x.tk }; if (x.nome) o.nome = x.nome; if (x.prox) o.prox = x.prox; if (x.ult) o.ult = x.ult; if (x.cap) o.cap = Math.round(x.cap / 1e6); return o; }

async function main() {
  const hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  const fichas = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos', 'fichas-completas-br.json'), 'utf8'));
  const tks = Object.keys(fichas.tickers || {}).filter((t) => /^[A-Z]{4}\d{1,2}$/.test(t));
  const br = [];
  let falhas = 0;
  for (let i = 0; i < tks.length; i += 50) {
    const part = tks.slice(i, i + 50), d = await scan('brazil', { symbols: { tickers: part.map((t) => 'BMFBOVESPA:' + t), query: { types: [] } } });
    if (!d) { falhas++; continue; }
    for (const it of d) { const x = linha(it, hoje); if (x) br.push(x); }
  }
  const us = [];
  const du = await scan('america', {
    filter: [{ left: 'type', operation: 'equal', right: 'stock' }, { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ'] }, { left: 'market_cap_basic', operation: 'greater', right: 5e9 }],
    sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' }, range: [0, 400],
  });
  for (const it of du || []) { const x = linha(it, hoje); if (x && !/[./]/.test(x.tk)) us.push(x); }
  const brUm = umPorEmpresa(br, (t) => fichas.tickers[t]);
  if (brUm.length < 80) {
    console.warn(`[balanços] só ${brUm.length} empresas do Brasil (${falhas} lotes falharam); arquivo anterior mantido.`);
    process.exitCode = 1;
    return;
  }
  const ord = (a, b) => (a.prox || a.ult).localeCompare(b.prox || b.ult) || (b.cap || 0) - (a.cap || 0);
  const out = {
    versao: 1790, gerado_em: new Date().toISOString(), hoje,
    fonte: 'TradingView (scanner público): data do próximo e do último resultado',
    aviso: 'Data informada pela empresa ou estimada pelo mercado. Pode mudar até o dia.',
    campos: { prox: 'próximo resultado (AAAA-MM-DD)', ult: 'último resultado divulgado', cap: 'valor de mercado em milhões na moeda local' },
    br: brUm.sort(ord).map(enxuga), us: us.sort(ord).map(enxuga),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log(`[balanços] Brasil ${out.br.length} empresas (${out.br.filter((x) => x.prox).length} com data futura) · EUA ${out.us.length}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('Falha no calendário de balanços:', e); process.exitCode = 1; });
