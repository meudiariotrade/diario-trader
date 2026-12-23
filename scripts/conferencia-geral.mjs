#!/usr/bin/env node
/* v1703 — Conferência geral: cada ação do Brasil e dos EUA, conta por conta, contra uma terceira fonte (Yahoo, balanços).
 * Votação de três: balanço oficial (CVM/SEC) × TradingView × Yahoo. A terceira fonte nunca troca o número oficial; ela aponta
 * onde o oficial ficou sozinho, que é onde pode haver erro de leitura nossa.
 *   igual    = oficial e Yahoo no mesmo valor (até 5%)
 *   confirma = Yahoo diverge, mas o TradingView fica com o oficial
 *   sozinho  = TradingView e Yahoo concordam entre si e o oficial não
 *   cada_um  = as três dizem coisas diferentes
 *   sem      = a terceira fonte não tem o mesmo período
 * Roda no GitHub Actions. Grava dados-publicos/conferencia-geral.json. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), F = req('../src/shared/dados-certificados-v1699.js');
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), ler = (f) => JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados-publicos', f), 'utf8'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', espera = (ms) => new Promise((r) => setTimeout(r, ms));
const CAMPOS = { rec: ['trailingTotalRevenue', 'trailingOperatingRevenue', 'annualTotalRevenue'], lucc: ['trailingNetIncomeCommonStockholders', 'annualNetIncomeCommonStockholders'], plc: ['quarterlyCommonStockEquity', 'quarterlyStockholdersEquity'], fco: ['trailingOperatingCashFlow', 'annualOperatingCashFlow'], div: ['quarterlyTotalDebt'] };
export const NOMES = { rec: 'Receita', lucc: 'Lucro', plc: 'Patrimônio', fco: 'Caixa das operações', div: 'Dívida bruta' };
const TIPOS = [...new Set([...Object.values(CAMPOS).flat(), 'quarterlyTotalRevenue'])], num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== '' ? Number(x) : null);
/** Resposta do Yahoo → { tipo: { data: valor } }, só na moeda pedida. */
export function lerSeries(j, moeda) {
  const o = {}; for (const r of j?.timeseries?.result || []) { const t = r?.meta?.type?.[0]; if (!t) continue; for (const x of r[t] || []) if (x?.asOfDate && num(x.reportedValue?.raw) != null && (!x.currencyCode || x.currencyCode === moeda)) (o[t] = o[t] || {})[x.asOfDate] = num(x.reportedValue.raw); }
  return o;
}
const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
export const noDia = (s, tipos, ate) => { for (const t of tipos) for (const [d, v] of Object.entries(s[t] || {})) if (dias(d, ate) <= 8) return v; return null; };
/** Receita de 12 meses somando quatro trimestres, quando a fonte não traz o total pronto. */
export function quatro(s, ate) { const l = Object.entries(s.quarterlyTotalRevenue || {}).sort((a, b) => b[0].localeCompare(a[0])); const i = l.findIndex(([d]) => dias(d, ate) <= 8), q = i < 0 ? [] : l.slice(i, i + 4); return q.length === 4 && dias(q[0][0], q[3][0]) < 290 ? q.reduce((t, x) => t + x[1], 0) : null; }
const perto = (a, b, t) => a != null && b != null && Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * t;
/** Voto de uma conta. */
export function votar(of, y, tv, tol = 0.05) { if (of == null) return null; if (y == null) return 'sem'; if (perto(of, y, tol)) return 'igual'; if (tv == null) return 'cada_um'; if (perto(of, tv, 0.08)) return 'confirma'; return perto(tv, y, 0.08) ? 'sozinho' : 'cada_um'; }
/** O que o TradingView diz de cada conta, desfeito dos múltiplos. */
export function peloTV(row, F0, us) {
  const g = (k) => num(row?.[k]), cap = g(us ? 'market_cap_usd' : 'valor_mercado_brl'), pl = g('pl'), pvp = g('pvp'), ml = g('margem_liquida'), fy = g('fcf_yield'), ps = g('price_sales'), luc = cap > 0 && pl > 0 ? cap / pl : null, rec = us && cap > 0 && ps > 0 ? cap / ps : luc && ml > 0 ? luc / ml * 100 : null;
  return { lucc: luc, rec, plc: cap > 0 && pvp ? cap / pvp : null, fco: cap > 0 && fy != null && F0.capex != null ? cap * fy / 100 + F0.capex : null, div: null };
}
/** A terceira fonte às vezes repete o patrimônio de um trimestre antigo com a data nova: não é voto. */
export const atrasada = (F0, y) => y != null && (F0.tri || []).slice(1, 4).some((q) => q.pl > 0 && perto(q.pl, y, 0.002)) && !perto(F0.tri?.[0]?.pl, y, 0.02);
export function conferirUma(F0, series, row, us) {
  const tv = peloTV(row, F0, us), o = {}; for (const [k, tipos] of Object.entries(CAMPOS)) { if (F0.fin && (k === 'fco' || k === 'div')) continue; const of = k === 'lucc' && us && F0.lucc != null ? F0.lucc + (F0.desc || 0) : k === 'div' && us && F0.div != null ? F0.div + (F0.arro || 0) : num(F0[k]), y = noDia(series, tipos, F0.ate) ?? (k === 'rec' ? quatro(series, F0.ate) : null), v = k === 'div' && of === 0 && y > (F0.at || 0) * 0.02 ? 'sozinho' : k === 'plc' && atrasada(F0, y) ? 'sem' : votar(of, y, tv[k], k === 'div' ? 0.15 : 0.05); const w = v === 'sozinho' && k === 'rec' && perto(of, y, 0.15) ? 'cada_um' : v; if (w) o[k] = w === 'igual' || w === 'sem' ? { v: w } : { v: w, of: Math.round(of / 1e5) / 10, y: Math.round(y / 1e5) / 10, tv: tv[k] == null ? null : Math.round(tv[k] / 1e5) / 10 }; }
  return o;
}
async function baixar(sym, moeda) {
  const p2 = Math.floor(Date.now() / 1000), p1 = p2 - 500 * 86400, q = `/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(sym)}?symbol=${encodeURIComponent(sym)}&type=${TIPOS.join(',')}&period1=${p1}&period2=${p2}`;
  for (let t = 0; t < 3; t++) { for (const h of ['query2', 'query1']) try { const r = await fetch(`https://${h}.finance.yahoo.com${q}`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (r.ok) return lerSeries(await r.json(), moeda); if (r.status === 404) return null; } catch { /* tenta o outro endereço */ } await espera(1200 * (t + 1)); }
  return null;
}
async function main() {
  const dir = process.env.SCREENERS_DIR || '/tmp/screeners', linhas = (m) => { const j = JSON.parse(fs.readFileSync(path.join(dir, m + '.json'), 'utf8')); return j.universe_rows || j.rows || []; };
  const br = ler('fiscal-dados.json').br, sec = ler('sec-12m.json').empresas, alvo = [];
  for (const r of linhas('BR')) if (br[r.ticker]) alvo.push({ tk: r.ticker, us: false, F0: br[r.ticker], row: F.desfazer(r), sym: r.ticker + '.SA' });
  for (const r of linhas('US')) if (sec[r.ticker]) alvo.push({ tk: r.ticker, us: true, F0: F.fichaUS(r.ticker, sec[r.ticker]), row: F.desfazer(r), sym: r.ticker.replace('.', '-') });
  const out = { br: {}, us: {} }, conta = {}; let i = 0, falhas = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < alvo.length) { const a = alvo[i++], s = await baixar(a.sym, a.us ? 'USD' : 'BRL'); if (!s || !Object.keys(s).length) { falhas++; continue; } const c = conferirUma(a.F0, s, a.row, a.us); out[a.us ? 'us' : 'br'][a.tk] = { ate: a.F0.ate, ...c }; for (const [k, x] of Object.entries(c)) { const q = conta[(a.us ? 'us.' : 'br.') + k] = conta[(a.us ? 'us.' : 'br.') + k] || {}; q[x.v] = (q[x.v] || 0) + 1; } } }));
  const n = Object.keys(out.br).length + Object.keys(out.us).length; console.log('conferidas', n, 'de', alvo.length, 'sem resposta', falhas);
  for (const [k, q] of Object.entries(conta)) console.log(k, JSON.stringify(q));
  for (const m of ['br', 'us']) for (const [t, c] of Object.entries(out[m])) for (const [k, x] of Object.entries(c)) if (x?.v === 'sozinho' || x?.v === 'cada_um') console.log(x.v, m, t, c.ate, k, 'oficial', x.of, 'yahoo', x.y, 'tv', x.tv);
  /* Classes da mesma empresa têm o mesmo balanço: basta uma confirmar (o valor de mercado por classe engana a segunda fonte). */
  const porCia = new Map(); for (const [t, c] of Object.entries(out.br)) { const z = br[t].cnpj; if (z) porCia.set(z, [...(porCia.get(z) || []), c]); }
  for (const l of porCia.values()) for (const k of Object.keys(CAMPOS)) if (l.some((c) => c[k]?.v === 'igual' || c[k]?.v === 'confirma')) for (const c of l) if (c[k]?.v === 'sozinho') c[k].v = 'confirma';
  /* O voto viaja com a ficha: o Fiscal tira de cena o que ficou sozinho. */
  const voto = (c) => Object.fromEntries(Object.entries(c).filter(([k, x]) => x?.v && x.v !== 'sem').map(([k, x]) => [k, x.v]));
  if (n < alvo.length * 0.5) { console.warn('AVISO: terceira fonte respondeu pouco; arquivo anterior mantido.'); return; }
  const fd = ler('fiscal-dados.json'), sj = ler('sec-12m.json'); for (const [t, c] of Object.entries(out.br)) if (fd.br[t]) fd.br[t].cf = voto(c); for (const [t, c] of Object.entries(out.us)) { const x = sj.empresas[t]; if (!x) continue; /* a empresa marca duas receitas (com e sem o que vende para si mesma): vale a que a terceira fonte confirma, e as duas são oficiais */ const q = c.rec?.y != null && (c.rec.v === 'sozinho' || c.rec.v === 'cada_um') && (x.alt || []).find(([v]) => perto(v / 1e6, c.rec.y, 0.03)); if (q) { x.rec = q[0]; x.ct = { ...x.ct, rec: q[1] }; x.tri = (x.tri || []).map((z) => ({ ...z, rec: null })); c.rec = { v: 'igual', troca: 1 }; } x.cf = voto(c); }
  fs.writeFileSync(path.join(RAIZ, 'dados-publicos', 'fiscal-dados.json'), JSON.stringify(fd) + '\n'); fs.writeFileSync(path.join(RAIZ, 'dados-publicos', 'sec-12m.json'), JSON.stringify(sj) + '\n');
  fs.writeFileSync(path.join(RAIZ, 'dados-publicos', 'conferencia-geral.json'), JSON.stringify({ versao: 1703, gerado_em: new Date().toISOString(), terceira: 'Yahoo Finance (balanços)', resumo: conta, ...out }) + '\n');
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch((e) => { console.error('Falha na conferência geral:', e); process.exitCode = 1; });
