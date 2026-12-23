#!/usr/bin/env node
/* v1697: coleta BDRs (B3) e REITs (EUA) no scanner do TradingView e grava dados-publicos/bdr-reit.json.
 * Roda no GitHub Actions (bdr-reit-dados.yml). Coleta incompleta = erro, e o JSON anterior fica como está. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dados-publicos', 'bdr-reit.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

export const LIQUIDEZ = { bdr: 100000, reit: 1000000 }; // volume financeiro médio por dia: R$ (BDR) e US$ (REIT)
export const MINIMOS = { bdr: 40, reit: 80 };

const OBRIGATORIAS = ['name', 'description', 'close', 'average_volume_30d_calc'];
const COMUNS = ['change', 'market_cap_basic', 'price_book_fq', 'dividends_yield_current', 'Perf.Y'];
const COLUNAS = {
  bdr: [...OBRIGATORIAS, ...COMUNS, 'price_earnings_ttm', 'return_on_equity', 'fundamental_currency_code'],
  origem: ['name', 'description', 'average_volume_30d_calc', 'market_cap_basic', 'price_book_fq', 'dividends_yield_current', 'price_earnings_ttm', 'return_on_equity'],
  reit: [...OBRIGATORIAS, ...COMUNS, 'cash_f_operating_activities_ttm', 'debt_to_equity', 'type', 'typespecs'],
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r2 = (v) => (num(v) === null ? null : Math.round(v * 100) / 100);
const ticker = (it, d) => String(d.name || String(it?.s || '').split(':').pop() || '').toUpperCase();
const linha = (it, cols) => Object.fromEntries(cols.map((c, i) => [c, it?.d?.[i] ?? null]));

function base(it, d) {
  const px = num(d.close), vol = num(d.average_volume_30d_calc);
  return {
    tk: ticker(it, d), empresa: String(d.description || '').trim(), preco: r2(px), var: r2(d.change),
    volume: px !== null && vol !== null ? Math.round(px * vol) : null,
    valorMercado: num(d.market_cap_basic) === null ? null : Math.round(d.market_cap_basic),
    pvp: r2(d.price_book_fq), dy: r2(d.dividends_yield_current), perf1a: r2(d['Perf.Y']),
  };
}

/* O lucro por recibo da fonte é arredondado e o P/L dos BDRs sai 1.000 vezes maior (NVDC34: 15.850). Os múltiplos vêm da
 * ação de origem, achada pelo nome da empresa. Sem par único, P/L absurdo fica vazio. */
export function nomeBase(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\s+(?:(?:un)?sponsored\b|brazilian dep|bdr\b|gdr\b|shs\b|ads\b|adr\b|american depositary).*$/, '')
    .replace(/[.,'()]/g, ' ').replace(/\b(?:incorporated|inc|corporation|corp|company|co|ltd|limited|plc|holdings?|group|the|sa|nv|ag|se|n v|s a|class [a-c]|cl [a-c]|common stock|new)\b/g, ' ').replace(/\s-[abc]-?(?=\s|$)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/ [abc]$/, '').replace(/ /g, '');
}
export function mapaOrigem(data, cols = COLUNAS.origem) {
  const m = new Map();
  for (const it of data || []) {
    const d = linha(it, cols), k = nomeBase(d.description); if (!k || !d.name) continue;
    const a = m.get(k); if (!a || (num(d.average_volume_30d_calc) || 0) > (num(a.average_volume_30d_calc) || 0)) m.set(k, d); // duas classes: a mais negociada
  }
  return m;
}
export function normalizarBdr(data, cols = COLUNAS.bdr, origens = new Map()) {
  const out = [];
  for (const it of data || []) {
    const d = linha(it, cols), b = base(it, d);
    if (!/^[A-Z0-9]{4}3[1-5]$/.test(b.tk) /* final 39 é BDR de ETF: sem balanço, não entra na nota */ || !(b.preco > 0) || !(b.volume >= LIQUIDEZ.bdr)) continue;
    const o = origens.get(nomeBase(b.empresa)), pl = num(d.price_earnings_ttm), roe = num(d.return_on_equity);
    if (o) out.push({ ...b, valorMercado: num(o.market_cap_basic) === null ? null : Math.round(o.market_cap_basic), moedaValor: 'US$', pvp: r2(o.price_book_fq), dy: r2(o.dividends_yield_current), origem: o.name, pl: r2(o.price_earnings_ttm), roe: r2(o.return_on_equity), moeda: 'USD' });
    else out.push({ ...b, moedaValor: 'R$', origem: null, pl: pl !== null && pl >= 1 && pl <= 300 ? r2(pl) : null, roe: r2(roe), moeda: d.fundamental_currency_code || null });
  }
  return out;
}

export function normalizarReit(data, cols = COLUNAS.reit) {
  const out = [];
  for (const it of data || []) {
    const d = linha(it, cols), b = base(it, d);
    const specs = Array.isArray(d.typespecs) ? d.typespecs : [];
    if (!b.tk || /[/.]P/.test(b.tk) || specs.includes('preferred') || d.type === 'dr' || !(b.preco >= 1) || !(b.volume >= LIQUIDEZ.reit)) continue;
    const fco = num(d.cash_f_operating_activities_ttm), mc = num(d.market_cap_basic);
    // Preço ÷ fluxo de caixa operacional (NÃO é P/FFO). Caixa negativo fica negativo: não conta como barato.
    out.push({ ...b, pfco: fco && mc > 0 ? r2(mc / fco) : null, divPl: r2(d.debt_to_equity) });
  }
  return out;
}

export function validar(novo, anterior) {
  for (const k of ['bdr', 'reit']) {
    const l = novo[k] || [], antes = anterior?.[k]?.length || 0;
    if (l.length < MINIMOS[k]) throw new Error(`Coleta incompleta de ${k}: ${l.length} (mínimo ${MINIMOS[k]})`);
    if (l.length < antes * 0.6) throw new Error(`Coleta incompleta de ${k}: ${l.length} contra ${antes} antes`);
    for (const campo of ['valorMercado', 'pvp', 'dy', 'perf1a']) {
      const n = l.filter((x) => x[campo] !== null).length;
      if (n < l.length * 0.2) throw new Error(`Coleta incompleta de ${k}: campo ${campo} veio em ${n} de ${l.length}`);
    }
  }
}

/* Coluna opcional que o scanner não conhece é retirada (vira "—" na tela); as obrigatórias derrubam a coleta. */
export async function escanear(mercado, filtro, colunas, buscar = fetch, limite = 2000) {
  let cols = [...colunas];
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const r = await buscar(`https://scanner.tradingview.com/${mercado}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
      body: JSON.stringify({ filter: filtro, columns: cols, sort: { sortBy: 'average_volume_30d_calc', sortOrder: 'desc' }, range: [0, limite] }),
      signal: AbortSignal.timeout(30000),
    });
    if (r.ok) {
      const j = await r.json();
      if (!Array.isArray(j?.data)) throw new Error(`TradingView ${mercado}: resposta sem dados`);
      if (num(j.totalCount) > j.data.length && j.data.length < limite) throw new Error(`TradingView ${mercado}: veio ${j.data.length} de ${j.totalCount}`);
      return { data: j.data, cols };
    }
    const txt = await r.text().catch(() => '');
    const ruim = /Unknown field[^A-Za-z]+([A-Za-z0-9_.]+)/.exec(txt)?.[1];
    if (r.status === 400 && ruim && cols.includes(ruim) && !OBRIGATORIAS.includes(ruim)) {
      console.warn(`TradingView ${mercado}: coluna ${ruim} não existe; seguindo sem ela`);
      cols = cols.filter((c) => c !== ruim);
      continue;
    }
    throw new Error(`TradingView ${mercado} HTTP ${r.status}: ${txt.slice(0, 160)}`);
  }
  throw new Error(`TradingView ${mercado}: colunas recusadas demais`);
}

export async function coletar({ buscar = fetch, saida = OUT } = {}) {
  let anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(saida, 'utf8')); } catch {}
  const [b, r, us] = await Promise.all([
    escanear('brazil', [{ left: 'type', operation: 'equal', right: 'dr' }], COLUNAS.bdr, buscar),
    escanear('america', [
      { left: 'industry', operation: 'equal', right: 'Real Estate Investment Trusts' },
      { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ', 'AMEX'] },
    ], COLUNAS.reit, buscar),
    escanear('america', [{ left: 'market_cap_basic', operation: 'greater', right: 1e9 }, { left: 'type', operation: 'in_range', right: ['stock', 'dr'] }, { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ', 'AMEX'] }], COLUNAS.origem, buscar, 4000)
      .catch((e) => { console.warn('Origem dos BDRs indisponível:', e.message); return null; }),
  ]);
  const origens = us ? mapaOrigem(us.data, us.cols) : new Map();
  const novo = {
    versao: 1, atualizado_em: new Date().toISOString(), fonte: 'TradingView Scanner', liquidez_minima: LIQUIDEZ,
    bdr: normalizarBdr(b.data, b.cols, origens), reit: normalizarReit(r.data, r.cols),
  };
  validar(novo, anterior);
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  fs.writeFileSync(saida + '.tmp', JSON.stringify(novo));
  fs.renameSync(saida + '.tmp', saida);
  console.log(`bdr-reit.json: ${novo.bdr.length} BDRs (${novo.bdr.filter((x) => x.origem).length} com a ação de origem), ${novo.reit.length} REITs`);
  return novo;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  coletar().catch((e) => { console.error(e.message || e); process.exit(1); });
}
