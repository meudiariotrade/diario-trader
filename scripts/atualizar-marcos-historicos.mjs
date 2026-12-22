#!/usr/bin/env node
/* v1552 — Radar de Marcos Históricos ("Nível Não Visto Desde..."), Valuation Relativo em Contexto (20a)
 * e Top Geradoras de Caixa (CVM B3).
 * Gera dados-publicos/marcos-historicos.json via GitHub Actions (100% gratuito, zero Supabase).
 * Monitora 46 ativos: Commodities (Minério FEF2!/TIO=F, Brent, WTI, Ouro, Cobre), Cripto (BTC, ETH),
 * Índices/ETFs (S&P 500, Nasdaq, Ibovespa, EWZ, EEM, VIX), Moedas/Juros (DXY, BRL, EUR, JPY, US10Y)
 * e Ações líderes BR (16 blue chips B3) e EUA (12 big techs/líderes). */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { minerio } from '../cloudflare/diario-noticias/juros.mjs';
const Vivo = createRequire(import.meta.url)('../src/market/marcos-vivo-v1693.js');

export const VERSAO = 'v1552';
const OUT = path.resolve('dados-publicos/marcos-historicos.json');
const CVM_HIST_PATH = path.resolve('dados-publicos/cvm-historico.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';

export const ATIVOS_MARCOS = Object.freeze([
  // Commodities
  { k: 'minerio', s: 'TIO=F', tv: 'SGX:FEF2!', n: 'Minério de Ferro (SGX FEF2!)', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y', b3: ['VALE3', 'CMIN3', 'CSNA3', 'GGBR4'] },
  { k: 'brent', s: 'BZ=F', n: 'Petróleo Brent', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y', b3: ['PETR4', 'PRIO3', 'BRAV3', 'RECV3'] },
  { k: 'wti', s: 'CL=F', n: 'Petróleo WTI', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y', b3: ['PETR4', 'PRIO3', 'BRAV3'] },
  { k: 'ouro', s: 'GC=F', n: 'Ouro', grp: 'Commodities', cur: 'US$', casas: 0, range: '20y', b3: ['GOLD11', 'AURA33'] },
  { k: 'cobre', s: 'HG=F', n: 'Cobre', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y', b3: ['VALE3', 'CBAV3'] },
  // Cripto
  { k: 'btc', s: 'BTC-USD', n: 'Bitcoin', grp: 'Cripto', cur: 'US$', casas: 0, range: '10y', b3: ['HASH11', 'BITH11'] },
  { k: 'eth', s: 'ETH-USD', n: 'Ethereum', grp: 'Cripto', cur: 'US$', casas: 0, range: '10y', b3: ['ETHE11', 'HASH11'] },
  // Índices & ETFs
  { k: 'spx', s: '^GSPC', n: 'S&P 500', grp: 'Índices', cur: '', casas: 0, range: '20y', b3: ['IVVB11', 'SPXI11'] },
  { k: 'ndx', s: '^IXIC', n: 'Nasdaq', grp: 'Índices', cur: '', casas: 0, range: '20y', b3: ['NASD11', 'QQQM'] },
  { k: 'ibov', s: '^BVSP', n: 'Ibovespa', grp: 'Índices', cur: '', casas: 0, range: '20y', b3: ['BOVA11', 'WIN'] },
  { k: 'ewz', s: 'EWZ', n: 'EWZ (Brasil NY)', grp: 'Índices', cur: 'US$', casas: 2, range: '20y', b3: ['BOVA11', 'ITUB4', 'VALE3'] },
  { k: 'eem', s: 'EEM', n: 'Emergentes (MSCI EM · EEM)', grp: 'Índices', cur: 'US$', casas: 2, range: '20y', b3: ['BOVA11', 'EWZ'] },
  { k: 'vix', s: '^VIX', n: 'VIX (Volatilidade EUA)', grp: 'Índices', cur: '', casas: 1, range: '20y', b3: ['WDO', 'IVVB11'] },
  // Moedas & Juros
  { k: 'brl', s: 'BRL=X', n: 'Dólar (USD/BRL)', grp: 'Moedas & Juros', cur: 'R$', casas: 2, range: '20y', b3: ['WDO', 'SUZB3', 'WEGE3'] },
  { k: 'dxy', s: 'DX-Y.NYB', n: 'DXY (Índice Dólar)', grp: 'Moedas & Juros', cur: '', casas: 2, range: '20y', b3: ['WDO', 'EWZ'] },
  { k: 'eur', s: 'EURUSD=X', n: 'Euro (EUR/USD)', grp: 'Moedas & Juros', cur: '', casas: 4, range: '20y' },
  { k: 'jpy', s: 'JPY=X', n: 'Iene (USD/JPY)', grp: 'Moedas & Juros', cur: '', casas: 2, range: '20y' },
  { k: 'us10y', s: '^TNX', n: 'Treasury 10Y EUA', grp: 'Moedas & Juros', cur: '', casas: 2, range: '20y', b3: ['DI1', 'BOVA11', 'NASD11'] },
  // Ações BR (Blue Chips B3)
  { k: 'vale3', s: 'VALE3.SA', n: 'Vale (VALE3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'petr4', s: 'PETR4.SA', n: 'Petrobras (PETR4)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'itub4', s: 'ITUB4.SA', n: 'Itaú (ITUB4)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'bbas3', s: 'BBAS3.SA', n: 'Banco do Brasil (BBAS3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'wege3', s: 'WEGE3.SA', n: 'WEG (WEGE3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'abev3', s: 'ABEV3.SA', n: 'Ambev (ABEV3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'bbdc4', s: 'BBDC4.SA', n: 'Bradesco (BBDC4)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'suzb3', s: 'SUZB3.SA', n: 'Suzano (SUZB3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '10y' },
  { k: 'ggbr4', s: 'GGBR4.SA', n: 'Gerdau (GGBR4)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'csna3', s: 'CSNA3.SA', n: 'CSN (CSNA3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'prio3', s: 'PRIO3.SA', n: 'PRIO (PRIO3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '10y' },
  { k: 'rent3', s: 'RENT3.SA', n: 'Localiza (RENT3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'b3sa3', s: 'B3SA3.SA', n: 'B3 (B3SA3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '15y' },
  { k: 'elet3', s: 'ELET3.SA', n: 'Eletrobras (ELET3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'jbss3', s: 'JBSS3.SA', n: 'JBS (JBSS3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  { k: 'radl3', s: 'RADL3.SA', n: 'Raia Drogasil (RADL3)', grp: 'Ações BR', cur: 'R$', casas: 2, range: '20y' },
  // Ações EUA (Big Techs & Líderes)
  { k: 'aapl', s: 'AAPL', n: 'Apple (AAPL)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'msft', s: 'MSFT', n: 'Microsoft (MSFT)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'nvda', s: 'NVDA', n: 'NVIDIA (NVDA)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'amzn', s: 'AMZN', n: 'Amazon (AMZN)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'googl', s: 'GOOGL', n: 'Alphabet (GOOGL)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'meta', s: 'META', n: 'Meta (META)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '15y' },
  { k: 'tsla', s: 'TSLA', n: 'Tesla (TSLA)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '15y' },
  { k: 'brkb', s: 'BRK-B', n: 'Berkshire (BRK-B)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'jpm', s: 'JPM', n: 'JPMorgan (JPM)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'xom', s: 'XOM', n: 'ExxonMobil (XOM)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'lly', s: 'LLY', n: 'Eli Lilly (LLY)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '20y' },
  { k: 'avgo', s: 'AVGO', n: 'Broadcom (AVGO)', grp: 'Ações EUA', cur: 'US$', casas: 2, range: '15y' },
]);

const MESES_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const fmtMesAno = (iso) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(iso || ''));
  return m ? `${MESES_PT[Number(m[2]) - 1] || m[2]}/${m[1]}` : String(iso || '');
};
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

/** Calcula meses aproximados entre duas datas ISO YYYY-MM-DD. */
function mesesEntre(d1, d2) {
  const t1 = Date.parse(d1), t2 = Date.parse(d2);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.max(0, Math.round((t2 - t1) / (30.4375 * 86400e3)));
}

/**
 * Núcleo determinístico: calcula para qualquer série [{d, c}] o "menor nível desde..." e "maior nível desde...",
 * percentil histórico, distância do topo/fundo e se é destaque (>= 18 meses sem visitar o nível).
 */
export function calcularMarcoHistoricoV1552(serie, meta = {}) {
  const pts = (Array.isArray(serie) ? serie : []).filter((p) => p && Number.isFinite(p.c) && p.c > 0);
  if (pts.length < 20) return null;
  const atual = pts[pts.length - 1];
  const px = atual.c;
  const hoje = atual.d;
  const inicio = pts[0].d;

  // C9: detecta periodicidade real (mensal vs semanal) para não descartar 4 meses em séries mensais
  let periodicidade = meta.periodicidade || null;
  if (!periodicidade) {
    const gaps = [];
    for (let i = Math.max(1, pts.length - 12); i < pts.length; i++) {
      const g = (Date.parse(pts[i].d) - Date.parse(pts[i - 1].d)) / 86400e3;
      if (Number.isFinite(g) && g > 0) gaps.push(g);
    }
    gaps.sort((a, b) => a - b);
    const medGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 7;
    periodicidade = medGap >= 20 ? 'mensal' : 'semanal';
  }
  const skipRecent = periodicidade === 'mensal' ? 2 : 4;
  const hist = pts.slice(0, -skipRecent);
  if (hist.length < 12) return null;

  let ultAbaixo = null;
  let ultAcima = null;
  for (let i = hist.length - 1; i >= 0; i--) {
    const lo = Number.isFinite(hist[i].l) && hist[i].l > 0 ? Math.min(hist[i].l, hist[i].c) : hist[i].c;
    const hi = Number.isFinite(hist[i].h) && hist[i].h > 0 ? Math.max(hist[i].h, hist[i].c) : hist[i].c;
    if (!ultAbaixo && lo <= px) ultAbaixo = hist[i];
    if (!ultAcima && hi >= px) ultAcima = hist[i];
    if (ultAbaixo && ultAcima) break;
  }

  // Checa se houve toque significativamente acima/abaixo (>=2%) na janela recente excluída (evita "Máxima da série" quando ativo já recuou -8%)
  const recent = pts.slice(-skipRecent, -1);
  const recentAcima = recent.findLast((p) => (Number.isFinite(p.h) && p.h > 0 ? Math.max(p.h, p.c) : p.c) > px * 1.02) || null;
  const recentAbaixo = recent.findLast((p) => (Number.isFinite(p.l) && p.l > 0 ? Math.min(p.l, p.c) : p.c) < px * 0.98) || null;

  const todos = pts.map((p) => p.c);
  const lowsAll = pts.map((p) => (Number.isFinite(p.l) && p.l > 0 ? Math.min(p.l, p.c) : p.c));
  const highsAll = pts.map((p) => (Number.isFinite(p.h) && p.h > 0 ? Math.max(p.h, p.c) : p.c));
  const minAll = Math.min(...lowsAll);
  const maxAll = Math.max(...highsAll);
  const abaixoOuIgual = todos.filter((v) => v <= px).length;
  const percentil = Math.round((abaixoOuIgual / todos.length) * 100);
  const distTopoPct = maxAll > 0 ? r2(((px / maxAll) - 1) * 100) : null;
  const distFundoPct = minAll > 0 ? r2(((px / minAll) - 1) * 100) : null;

  const minimaSerie = !ultAbaixo && !recentAbaixo && px <= minAll * 1.001;
  const maximaSerie = !ultAcima && !recentAcima && px >= maxAll * 0.999;
  const refAbaixo = ultAbaixo || recentAbaixo;
  const refAcima = ultAcima || recentAcima;
  const mesesMenor = refAbaixo ? mesesEntre(refAbaixo.d, hoje) : mesesEntre(inicio, hoje);
  const mesesMaior = refAcima ? mesesEntre(refAcima.d, hoje) : mesesEntre(inicio, hoje);

  let tipoMarco = 'neutro';
  let mesesSemVer = 0;
  let desde = null;
  let rotulo = 'Dentro da faixa recente';

  if (minimaSerie || (!recentAbaixo && mesesMenor >= 18)) {
    tipoMarco = 'minima';
    mesesSemVer = mesesMenor;
    desde = ultAbaixo ? ultAbaixo.d : inicio;
    rotulo = minimaSerie
      ? `Mínima da série (desde ${fmtMesAno(inicio)})`
      : `Menor nível desde ${fmtMesAno(desde)} (${mesesMenor >= 24 ? (mesesMenor / 12).toFixed(1).replace('.', ',') + ' anos' : mesesMenor + ' meses'})`;
  } else if (maximaSerie || (!recentAcima && mesesMaior >= 18)) {
    tipoMarco = 'maxima';
    mesesSemVer = mesesMaior;
    desde = ultAcima ? ultAcima.d : inicio;
    rotulo = maximaSerie
      ? `Máxima da série (desde ${fmtMesAno(inicio)})`
      : `Maior nível desde ${fmtMesAno(desde)} (${mesesMaior >= 24 ? (mesesMaior / 12).toFixed(1).replace('.', ',') + ' anos' : mesesMaior + ' meses'})`;
  }

  return {
    k: meta.k || '',
    s: meta.s || '',
    n: meta.n || meta.k || '',
    grp: meta.grp || 'Outros',
    cur: meta.cur || '',
    casas: meta.casas ?? 2,
    periodicidade,
    ...(meta.b3 ? { b3: meta.b3 } : {}),
    preco: r2(px),
    data: hoje,
    desde_serie: inicio,
    percentil,
    min_serie: r2(minAll),
    max_serie: r2(maxAll),
    dist_topo_pct: distTopoPct,
    dist_fundo_pct: distFundoPct,
    tipo_marco: tipoMarco,
    destaque: tipoMarco !== 'neutro',
    meses_sem_ver: mesesSemVer,
    marco_desde: desde,
    rotulo,
    menor_desde: refAbaixo ? refAbaixo.d : inicio,
    meses_menor: mesesMenor,
    maior_desde: refAcima ? refAcima.d : inicio,
    meses_maior: mesesMaior,
    base: Vivo.base(pts, skipRecent), // v1693: escada para o aparelho refazer o marco com o preço de agora
  };
}

/** Constrói série mensal de razão (ex.: EEM / S&P 500) com média de 20 anos e percentil. */
export function calcularRazaoContextoV1552(serieA, serieB, meta = {}) {
  const mapM = (arr) => {
    const m = new Map();
    for (const p of arr || []) if (p?.d && p.c > 0) m.set(p.d.slice(0, 7), p.c);
    return m;
  };
  const mA = mapM(serieA), mB = mapM(serieB);
  const pts = [];
  for (const [ym, va] of [...mA.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const vb = mB.get(ym);
    if (vb > 0) pts.push([ym, Math.round((va / vb) * 10000) / 10000]);
  }
  if (pts.length < 24) return null;
  const vals = pts.map((x) => x[1]);
  const media = vals.reduce((s, x) => s + x, 0) / vals.length;
  const atual = vals[vals.length - 1];
  const min = Math.min(...vals), max = Math.max(...vals);
  const percentil = Math.round((vals.filter((v) => v <= atual).length / vals.length) * 100);
  const marco = calcularMarcoHistoricoV1552(pts.map(([ym, c]) => ({ d: ym + '-01', c })), { ...meta, periodicidade: 'mensal' });
  return {
    ...meta,
    atual: Math.round(atual * 10000) / 10000,
    media: Math.round(media * 10000) / 10000,
    min: Math.round(min * 10000) / 10000,
    max: Math.round(max * 10000) / 10000,
    percentil,
    vs_media_pct: r2(((atual / media) - 1) * 100),
    desde: pts[0][0],
    ate: pts[pts.length - 1][0],
    rotulo_marco: marco?.rotulo || '',
    serie: pts,
  };
}

async function baixarYahooSemanal(sym, range = '20y') {
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1wk`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const res = j?.chart?.result?.[0];
      const ts = res?.timestamp || [];
      const q0 = res?.indicators?.quote?.[0] || {};
      const cl = q0.close || [];
      const lo = q0.low || [];
      const hi = q0.high || [];
      const adj = res?.indicators?.adjclose?.[0]?.adjclose || [];
      const nominal = [];
      const descontado = [];
      for (let i = 0; i < ts.length; i++) {
        const c = Number(cl[i]);
        if (!Number.isFinite(c) || c <= 0) continue;
        const lRaw = Number(lo[i]), hRaw = Number(hi[i]);
        const l = Number.isFinite(lRaw) && lRaw > 0 ? Math.min(lRaw, c) : c;
        const h = Number.isFinite(hRaw) && hRaw > 0 ? Math.max(hRaw, c) : c;
        const aRaw = Number(adj[i]);
        const cAdj = Number.isFinite(aRaw) && aRaw > 0 ? aRaw : c;
        const fator = c > 0 ? cAdj / c : 1;
        const lAdj = l * fator;
        const hAdj = h * fator;
        const d = new Date(ts[i] * 1000).toISOString().slice(0, 10);
        if (nominal.length && nominal[nominal.length - 1].d === d) {
          nominal[nominal.length - 1] = { d, c, l, h };
          descontado[descontado.length - 1] = { d, c: cAdj, l: lAdj, h: hAdj };
        } else {
          nominal.push({ d, c, l, h });
          descontado.push({ d, c: cAdj, l: lAdj, h: hAdj });
        }
      }
      // Trava de sanidade: só aplica regularMarketPrice se estiver dentro de ±35% do último fechamento semanal
      const px = Number(res?.meta?.regularMarketPrice);
      const aplicarPx = (arr) => {
        const ult = arr[arr.length - 1];
        if (ult && Number.isFinite(px) && px > 0 && ult.c > 0 && Math.abs(px / ult.c - 1) <= 0.35) {
          ult.c = px;
          if (px < ult.l) ult.l = px;
          if (px > ult.h) ult.h = px;
        }
      };
      aplicarPx(nominal);
      aplicarPx(descontado);
      if (nominal.length >= 20) return { descontado, nominal };
    } catch { /* tenta o outro host */ }
  }
  return null;
}

/** v1693: o contínuo da SGX (FEF2!) às vezes vem vazio; aí vale o contrato do mês seguinte, que é o mais negociado.
 * Antes, sem resposta, ficava o TIO=F do Yahoo (contrato que está vencendo, com média do mês), que marcou US$ 89 com o minério a US$ 85. */
async function precoTV(tickers) {
  for (const mercado of ['futures', 'global', 'cfd']) {
    try {
      const r = await fetch(`https://scanner.tradingview.com/${mercado}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/', 'User-Agent': UA },
        body: JSON.stringify({ symbols: { tickers, query: { types: [] } }, columns: ['close'] }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) continue;
      const j = await r.json(), m = new Map((j?.data || []).map((x) => [x.s, Number(x.d?.[0])]));
      for (const t of tickers) if (m.get(t) > 0) return { px: m.get(t), ticker: t };
    } catch { /* tenta a próxima lista */ }
  }
  return null;
}

function extrairTopGeradorasCaixaCvm() {
  if (!fs.existsSync(CVM_HIST_PATH)) return [];
  try {
    const h = JSON.parse(fs.readFileSync(CVM_HIST_PATH, 'utf8'));
    const tkPorCnpj = {};
    for (const [tk, cnpj] of Object.entries(h.tickers || {})) {
      if (!tkPorCnpj[cnpj] || /3$|4$|11$/.test(tk)) tkPorCnpj[cnpj] = tk;
    }
    const lista = [];
    for (const [cnpj, emp] of Object.entries(h.empresas || {})) {
      const tk = tkPorCnpj[cnpj];
      if (!tk || !emp?.a) continue;
      const anos = Object.keys(emp.a).sort();
      const ultAno = anos[anos.length - 1];
      const d = emp.a[ultAno];
      if (!d || !(d.rec >= 5e8) || !(d.pl > 0) || !(d.fco > 0)) continue; // valores em R$ (receita de R$ 500 milhões para cima)
      const margemFco = r2((d.fco / d.rec) * 100);
      const fcoSobrePl = r2((d.fco / d.pl) * 100);
      const margemLiq = d.luc != null ? r2((d.luc / d.rec) * 100) : null;
      const alerta = fcoSobrePl > 80 || (margemLiq != null && margemLiq < 0) ? 'Checar recorrência / alavancagem' : 'Caixa operacional consistente';
      if (fcoSobrePl > 18 && fcoSobrePl < 250) {
        lista.push({
          ticker: tk, nome: emp.n, setor: emp.s || '', ano: ultAno,
          receita_mi: Math.round(d.rec / 1e6), fco_mi: Math.round(d.fco / 1e6),
          margem_fco_pct: margemFco, fco_sobre_pl_pct: fcoSobrePl, margem_liq_pct: margemLiq, alerta,
        });
      }
    }
    return lista.sort((a, b) => b.fco_sobre_pl_pct - a.fco_sobre_pl_pct).slice(0, 25);
  } catch { return []; }
}

async function main() {
  const seriesAdj = {};
  const seriesNom = {};
  const fila = [...ATIVOS_MARCOS];
  const workers = Array.from({ length: 6 }, async () => {
    while (fila.length) {
      const a = fila.shift();
      const s = await baixarYahooSemanal(a.s, a.range);
      if (s) {
        if (a.tv) {
          const tv = await precoTV(a.k === 'minerio' ? minerio(new Date()).fef2.slice(0, 2) : [a.tv]), pxTv = tv?.px; console.log(`[marcos] ${a.k}: ${tv ? tv.ticker + ' ' + tv.px : 'TradingView sem preço, ficou o Yahoo'}`);
          for (const arr of [s.descontado, s.nominal]) {
            const ult = arr[arr.length - 1];
            if (pxTv && ult && ult.c > 0 && Math.abs(pxTv / ult.c - 1) <= 0.35) {
              ult.c = pxTv;
              if (pxTv < ult.l) ult.l = pxTv;
              if (pxTv > ult.h) ult.h = pxTv;
            }
          }
        }
        seriesAdj[a.k] = s.descontado;
        seriesNom[a.k] = s.nominal;
      }
    }
  });
  await Promise.all(workers);

  const ordenar = (arr) => arr.sort((a, b) => (b.destaque - a.destaque) || (b.meses_sem_ver - a.meses_sem_ver) || a.n.localeCompare(b.n));
  const itens = [];
  const itens_nominal = [];
  for (const a of ATIVOS_MARCOS) {
    const mAdj = calcularMarcoHistoricoV1552(seriesAdj[a.k], a);
    if (mAdj) itens.push(mAdj);
    const mNom = calcularMarcoHistoricoV1552(seriesNom[a.k], a);
    if (mNom) itens_nominal.push(mNom);
  }
  ordenar(itens);
  ordenar(itens_nominal);

  const valuation_contexto = [
    calcularRazaoContextoV1552(seriesAdj.eem, seriesAdj.spx, { id: 'eem_spy', titulo: 'Emergentes (EEM) ÷ S&P 500', sub: 'Força relativa de mercados emergentes vs. EUA em 20 anos (Yahoo Finance · ajustado)' }),
    calcularRazaoContextoV1552(seriesAdj.ewz, seriesAdj.spx, { id: 'ewz_spy', titulo: 'Brasil (EWZ) ÷ S&P 500', sub: 'Força relativa da bolsa brasileira em dólar vs. EUA em 20 anos (Yahoo Finance · ajustado)' }),
    calcularRazaoContextoV1552(seriesAdj.ibov, seriesAdj.brl, { id: 'ibov_usd', titulo: 'Ibovespa em Dólar (IBOV ÷ USD/BRL)', sub: 'Ibovespa dolarizado em 20 anos vs. média histórica' }),
  ].filter(Boolean);

  const top_caixa_cvm = extrairTopGeradorasCaixaCvm();

  const payload = {
    versao: VERSAO,
    gerado_em: new Date().toISOString(),
    ajuste_padrao: 'descontado',
    total_ativos: itens.length,
    total_destaques: itens.filter((x) => x.destaque).length,
    total_destaques_nominal: itens_nominal.filter((x) => x.destaque).length,
    fontes: ['Yahoo Finance (séries semanais 10–20 anos · Adj Close descontado e Close nominal + mín/máx)', 'TradingView Scanner (SGX:FEF2!)', 'CVM DFP (cvm-historico.json)'],
    itens,
    itens_nominal,
    valuation_contexto,
    top_caixa_cvm,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  console.log(`[marcos-historicos] OK · ${itens.length}/${ATIVOS_MARCOS.length} ativos · ${payload.total_destaques} destaques descontado / ${payload.total_destaques_nominal} nominal (≥18m) · ${valuation_contexto.length} razões 20a · ${top_caixa_cvm.length} caixa CVM`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((err) => {
    console.error('[marcos-historicos] ERRO:', err?.message || err);
    process.exit(1);
  });
}
