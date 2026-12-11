#!/usr/bin/env node
/* v1452 — Macro histórica mensal (desde 2000) para comparar o cenário de um acontecimento com o de hoje.
 * Gera dados-publicos/macro-historica.json, lido no aparelho só quando a comparação é aberta (sem polling).
 * Fontes públicas e gratuitas, sem chave e sem Supabase:
 *  - Banco Central (SGS): IPCA 12 meses (13522), dívida bruta do governo geral % PIB (13762),
 *    crédito bancário às empresas % PIB (20623).
 *  - Tesouro Nacional (Tesouro Transparente): taxas dos títulos prefixados do Tesouro Direto, para a curva
 *    prefixada de 1 e 5 anos (a mesma família de juros da curva DI, mas não é o swap DI).
 *  - FRED (St. Louis Fed): NFCI (condições financeiras dos EUA, liquidez global), VIXCLS (medo), CPIAUCSL (inflação EUA).
 *  - Yahoo Finance: Ibovespa (^BVSP) e dólar (BRL=X) mensais, para o preço do Ibovespa em dólar contra a média
 *    de 5 anos. Isso é preço relativo, NÃO é P/L: o P/L histórico do índice não tem fonte pública gratuita.
 * Cada série guarda o fechamento do mês (último dado do mês). Uma série que falhar fica com o valor anterior do
 * arquivo e o erro registrado; nenhum número é inventado. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSAO = 1452;
const OUT = path.resolve('dados-publicos/macro-historica.json');
const INICIO = '2000-01';
const UA = { 'User-Agent': 'DiarioTrader/1452', Accept: '*/*' };
const TESOURO_CSV = 'https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv';

export const FONTES = Object.freeze({
  ipca12: 'Banco Central do Brasil, SGS 13522 (IPCA acumulado em 12 meses)',
  divBruta: 'Banco Central do Brasil, SGS 13762 (dívida bruta do governo geral, % do PIB)',
  credPJ: 'Banco Central do Brasil, SGS 20623 (crédito às empresas, % do PIB)',
  preCurto: 'Tesouro Nacional, taxas do Tesouro Prefixado (vencimento perto de 1 ano)',
  preLongo: 'Tesouro Nacional, taxas do Tesouro Prefixado (vencimento perto de 5 anos)',
  nfci: 'Federal Reserve Bank of Chicago via FRED (NFCI)',
  vix: 'Cboe via FRED (VIXCLS)',
  cpiEua: 'U.S. BLS via FRED (CPIAUCSL, variação em 12 meses)',
  ibovUsdMedia5a: 'Yahoo Finance (^BVSP e BRL=X): Ibovespa em dólar contra a média de 60 meses',
});

const num = (s) => { let t = String(s ?? '').trim(); if (!t) return null; if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); const v = Number(t); return Number.isFinite(v) ? v : null; };
const r2 = (v) => Math.round(v * 100) / 100;
const ymBr = (d) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(d || '').trim()); return m ? `${m[3]}-${m[2]}` : null; };

/* Último valor de cada mês, em ordem. pontos = [[ 'YYYY-MM-DD' | 'YYYY-MM', valor ]]. */
export function fechamentoMensal(pontos) {
  const m = new Map();
  for (const [d, v] of pontos || []) { if (!Number.isFinite(v)) continue; const ym = String(d).slice(0, 7); if (ym >= INICIO) m.set(ym, v); }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([ym, v]) => [ym, r2(v)]);
}

/* SGS: [{data:'dd/mm/aaaa', valor:'1,23'}] → [['YYYY-MM', v]]. */
export function sgsMensal(arr) {
  return fechamentoMensal((arr || []).map((x) => [ymBr(x.data), num(x.valor)]).filter((x) => x[0] && x[1] != null));
}

/* FRED fredgraph.csv → [['YYYY-MM-DD', v]]. */
export function fredCsv(txt) {
  const out = [];
  for (const line of String(txt || '').split(/\r?\n/).slice(1)) {
    const [d, raw] = line.split(',');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || '').trim()) || !raw || raw.trim() === '.') continue;
    const v = Number(raw); if (Number.isFinite(v)) out.push([d.trim(), v]);
  }
  return out;
}

/* Variação em 12 meses de uma série mensal de índice. */
export function variacao12m(mensal) {
  const m = new Map(mensal); const out = [];
  for (const [ym, v] of mensal) {
    const [a, mm] = ym.split('-').map(Number); const ant = m.get(`${a - 1}-${String(mm).padStart(2, '0')}`);
    if (ant > 0) out.push([ym, r2((v / ant - 1) * 100)]);
  }
  return out;
}

/* CSV do Tesouro Direto → taxas prefixadas de ~1 e ~5 anos no último dia com dado de cada mês.
 * Colunas achadas pelo nome (Tipo Titulo; Data Vencimento; Data Base; Taxa Compra Manha; Taxa Venda Manha). */
export function curvaPrefixada(csv) {
  const linhas = String(csv || '').split(/\r?\n/);
  const cab = (linhas.shift() || '').split(';').map((x) => x.trim().toLowerCase());
  const ix = (re) => cab.findIndex((c) => re.test(c));
  const iTipo = ix(/tipo/), iVenc = ix(/vencimento/), iBase = ix(/data base/), iCompra = ix(/taxa compra/), iVenda = ix(/taxa venda/);
  if ([iTipo, iVenc, iBase].some((i) => i < 0) || (iCompra < 0 && iVenda < 0)) return { preCurto: [], preLongo: [], erro: 'colunas do CSV do Tesouro não reconhecidas' };
  const toD = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
  const porDia = new Map();
  for (const l of linhas) {
    if (!l) continue; const c = l.split(';');
    const tipo = String(c[iTipo] || '');
    if (!/prefixado/i.test(tipo) || /ipca|selic|renda|educa/i.test(tipo)) continue;
    const base = toD(c[iBase]), venc = toD(c[iVenc]); if (!base || !venc || base.slice(0, 7) < INICIO) continue;
    const taxa = (num(c[iCompra]) || 0) > 0 ? num(c[iCompra]) : num(c[iVenda]);
    if (!(taxa > 0)) continue;
    const anos = (Date.parse(venc) - Date.parse(base)) / (365.25 * 864e5);
    if (!porDia.has(base)) porDia.set(base, []);
    porDia.get(base).push({ anos, taxa });
  }
  /* Para cada mês e prazo, o último dia do mês que tem um título naquele prazo. */
  const diasDoMes = new Map();
  for (const d of porDia.keys()) { const ym = d.slice(0, 7); if (!diasDoMes.has(ym)) diasDoMes.set(ym, []); diasDoMes.get(ym).push(d); }
  const perto = (lista, alvo, min, max) => lista.filter((x) => x.anos >= min && x.anos <= max).sort((a, b) => Math.abs(a.anos - alvo) - Math.abs(b.anos - alvo))[0] || null;
  const preCurto = [], preLongo = [];
  for (const ym of [...diasDoMes.keys()].sort()) {
    const dias = diasDoMes.get(ym).sort().reverse();
    const acha = (alvo, min, max) => { for (const d of dias) { const x = perto(porDia.get(d), alvo, min, max); if (x) return x; } return null; };
    const c = acha(1, 0.5, 1.75), lg = acha(5, 3, 8);
    if (c) preCurto.push([ym, r2(c.taxa)]);
    if (lg) preLongo.push([ym, r2(lg.taxa)]);
  }
  return { preCurto, preLongo };
}

/* Ibovespa em dólar contra a média dos 60 meses anteriores (inclui o mês), em %. */
export function ibovUsdContraMedia(ibov, brl) {
  const dol = new Map(brl); const usd = [];
  for (const [ym, v] of ibov) { const b = dol.get(ym); if (b > 0 && v > 0) usd.push([ym, v / b]); }
  const out = [];
  for (let i = 59; i < usd.length; i++) {
    const janela = usd.slice(i - 59, i + 1); const media = janela.reduce((a, x) => a + x[1], 0) / janela.length;
    out.push([usd[i][0], r2((usd[i][1] / media - 1) * 100)]);
  }
  return out;
}

async function pegar(url, tipo = 'json', ms = 30000) {
  let ult;
  for (let t = 0; t < 2; t++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return tipo === 'json' ? await r.json() : await r.text();
    } catch (e) { ult = e; await new Promise((res) => setTimeout(res, 1500)); }
  }
  throw ult;
}
/* A API do SGS limita consultas longas a 10 anos: baixa em janelas. */
async function sgs(serie) {
  const out = []; const hoje = new Date().getUTCFullYear();
  for (let a = 2000; a <= hoje; a += 10) {
    const fim = Math.min(a + 9, hoje);
    const arr = await pegar(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados?formato=json&dataInicial=01/01/${a}&dataFinal=31/12/${fim}`);
    if (Array.isArray(arr)) out.push(...arr);
  }
  return sgsMensal(out);
}
const fred = async (id) => fredCsv(await pegar(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=1999-01-01`, 'text'));
async function yahooMensal(sym) {
  for (const h of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const j = await pegar(`https://${h}/v8/finance/chart/${encodeURIComponent(sym)}?range=max&interval=1mo`);
      const r = j?.chart?.result?.[0]; const ts = r?.timestamp || [], c = r?.indicators?.quote?.[0]?.close || [];
      const pts = ts.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), c[i]]).filter((x) => Number.isFinite(x[1]) && x[1] > 0);
      if (pts.length) return fechamentoMensal(pts);
    } catch {}
  }
  throw new Error('Yahoo sem dados para ' + sym);
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const series = { ...(prev.series || {}) }; const erros = {};
  const tenta = async (nome, fn) => { try { const v = await fn(); if (Array.isArray(v) && v.length) series[nome] = v; else erros[nome] = 'sem dados'; } catch (e) { erros[nome] = String(e?.message || e).slice(0, 160); } };
  await tenta('ipca12', () => sgs(13522));
  await tenta('divBruta', () => sgs(13762));
  await tenta('credPJ', () => sgs(20623));
  try {
    const c = curvaPrefixada(await pegar(TESOURO_CSV, 'text', 120000));
    if (c.erro) erros.curva = c.erro;
    if (c.preCurto.length) series.preCurto = c.preCurto; else erros.preCurto = erros.preCurto || 'sem dados';
    if (c.preLongo.length) series.preLongo = c.preLongo; else erros.preLongo = erros.preLongo || 'sem dados';
  } catch (e) { erros.curva = String(e?.message || e).slice(0, 160); }
  await tenta('nfci', async () => fechamentoMensal(await fred('NFCI')));
  await tenta('vix', async () => fechamentoMensal(await fred('VIXCLS')));
  await tenta('cpiEua', async () => variacao12m(fechamentoMensal(await fred('CPIAUCSL'))));
  await tenta('ibovUsdMedia5a', async () => ibovUsdContraMedia(await yahooMensal('^BVSP'), await yahooMensal('BRL=X')));
  const body = { versao: VERSAO, gerado_em: new Date().toISOString(), inicio: INICIO, fontes: FONTES,
    regra: 'Fechamento de cada mês. No aparelho, mercado usa o mês anterior ao acontecimento e IPCA, dívida e crédito usam dois meses antes (saem com atraso), sem olhar o futuro.',
    erros, series };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(body) + '\n');
  console.log('[macro-historica]', Object.entries(series).map(([k, v]) => `${k}:${v.length}`).join(' '), Object.keys(erros).length ? 'erros: ' + JSON.stringify(erros) : '');
  if (!Object.keys(series).length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
