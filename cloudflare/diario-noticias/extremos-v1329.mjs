/**
 * v1329 — Radar de Extremos Históricos & Estresse de Mercado (Multi-Ativos: Cripto, Ações BR/EUA, Moedas, Commodities & Juros).
 *
 * Calcula 100% no código (zero IA inventando números, zero Supabase):
 *  1) Índice de Pressão de Capitulação do Bitcoin (semanal, 2015–hoje) — compara com Inverno 2018, Covid Mar/2020 e FTX Nov/2022
 *  2) Estresse & Pânico Wall Street (VIX + Drawdown S&P 500 + Crédito HYG/IEF, 2007–hoje) — Subprime 2008, Europa 2011, Covid 2020, Fed 2022
 *  3) Estresse Brasil · Ações & Câmbio (EWZ + USD/BRL + Ibovespa, 2007–hoje) — 2008, Recessão 2016, Covid 2020, Fiscal 2022/2024
 *  4) Tensão Cambial Global · Moedas (DXY + USD/BRL + EUR/USD + Carry Trade USD/JPY, 2008–hoje)
 *  5) Rotação Medo × Apetite (Ouro / S&P 500, 2007–hoje)
 *  6) Scanner de Anomalias Z-Score (14 ativos globais: Cripto, Ações, Moedas, Commodities e Juros)
 */

import { montarMaquinaTempo, buscarJurosOficiais } from './maquina-tempo-v1341.mjs';
import { decisaoPendente } from './juros-decisoes-v1456.mjs';

export const KV_EXTREMOS = 'diario:extremos:v1350';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

/** Busca valor mais recente com data <= d (evita desalinhamento de segunda/sexta entre séries semanais do Yahoo). */
function criarBuscadorData(arr) {
  const sorted = (Array.isArray(arr) ? arr : []).slice().sort((a, b) => a.d.localeCompare(b.d));
  let idx = 0, last = null;
  return (d) => {
    while (idx < sorted.length && sorted[idx].d <= d) {
      last = sorted[idx].c;
      idx++;
    }
    return last;
  };
}

export const ATIVOS_EXTREMOS = Object.freeze([
  { k: 'btc', s: 'BTC-USD', n: 'Bitcoin', grp: 'Cripto', cur: 'US$', casas: 0, range: '10y' },
  { k: 'eth', s: 'ETH-USD', n: 'Ethereum', grp: 'Cripto', cur: 'US$', casas: 0, range: '10y' },
  { k: 'spx', s: '^GSPC', n: 'S&P 500', grp: 'Ações EUA', cur: '', casas: 0, range: '20y' },
  { k: 'ndx', s: '^IXIC', n: 'Nasdaq', grp: 'Ações EUA', cur: '', casas: 0, range: '20y' },
  { k: 'vix', s: '^VIX', n: 'VIX (Medo EUA)', grp: 'Volatilidade', cur: '', casas: 1, range: '20y' },
  { k: 'hyg', s: 'HYG', n: 'High Yield EUA', grp: 'Crédito', cur: 'US$', casas: 2, range: '20y' },
  { k: 'ief', s: 'IEF', n: 'Treasuries 7–10Y', grp: 'Crédito', cur: 'US$', casas: 2, range: '20y' },
  { k: 'ibov', s: '^BVSP', n: 'Ibovespa', grp: 'Ações BR', cur: '', casas: 0, range: '20y' },
  { k: 'ewz', s: 'EWZ', n: 'EWZ (Brasil NY)', grp: 'Ações BR', cur: 'US$', casas: 2, range: '20y' },
  { k: 'eem', s: 'EEM', n: 'Emergentes (EEM)', grp: 'Ações Globais', cur: 'US$', casas: 2, range: '20y' },
  { k: 'brl', s: 'BRL=X', n: 'Dólar (USD/BRL)', grp: 'Moedas', cur: 'R$', casas: 2, range: '20y' },
  { k: 'dxy', s: 'DX-Y.NYB', n: 'DXY (Índice Dólar)', grp: 'Moedas', cur: '', casas: 2, range: '20y' },
  { k: 'eur', s: 'EURUSD=X', n: 'Euro (EUR/USD)', grp: 'Moedas', cur: '', casas: 4, range: '20y' },
  { k: 'jpy', s: 'JPY=X', n: 'Iene (USD/JPY)', grp: 'Moedas', cur: '', casas: 2, range: '20y' },
  { k: 'ouro', s: 'GC=F', n: 'Ouro', grp: 'Commodities', cur: 'US$', casas: 0, range: '20y' },
  { k: 'wti', s: 'CL=F', n: 'Petróleo WTI', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y' },
  { k: 'brent', s: 'BZ=F', n: 'Petróleo Brent', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y' },
  { k: 'minerio', s: 'TIO=F', n: 'Minério de Ferro (FEF2!)', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y' },
  { k: 'cobre', s: 'HG=F', n: 'Cobre', grp: 'Commodities', cur: 'US$', casas: 2, range: '20y' },
  { k: 'us10y', s: '^TNX', n: 'Treasury 10Y', grp: 'Juros', cur: '', casas: 2, range: '20y' },
]);

const rd = (v, c = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** c) / 10 ** c : null);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const nBr = (v, c = 1) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });

/** Converte resposta do Yahoo Chart (semanal) em [{d:'YYYY-MM-DD', c:number}]. */
export function parseYahooWeekly(json) {
  const res = json?.chart?.result?.[0];
  const ts = res?.timestamp || [];
  const cl = res?.indicators?.quote?.[0]?.close || [];
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const c = Number(cl[i]);
    if (!Number.isFinite(c) || c <= 0) continue;
    const d = new Date(ts[i] * 1000).toISOString().slice(0, 10);
    if (out.length && out[out.length - 1].d === d) out[out.length - 1].c = c;
    else out.push({ d, c });
  }
  // v1347 + v1552: usa regularMarketPrice apenas se posterior à última barra e dentro de ±35% (evita metadado corrompido em futuros como TIO=F).
  const px = Number(res?.meta?.regularMarketPrice), tMeta = Number(res?.meta?.regularMarketTime);
  const ult = out[out.length - 1]?.c;
  if (out.length && Number.isFinite(px) && px > 0 && ult > 0 && Math.abs(px / ult - 1) <= 0.35 && Number.isFinite(tMeta) && tMeta * 1000 >= Date.parse(out[out.length - 1].d)) {
    out[out.length - 1].c = px;
  }
  return out;
}

function media(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}
function desvio(arr, m = media(arr)) {
  if (arr.length < 2) return 0;
  return Math.sqrt(arr.reduce((a, x) => a + (x - m) ** 2, 0) / arr.length);
}
function percentil(arr, v) {
  const valid = arr.filter((x) => Number.isFinite(x));
  if (!valid.length || !Number.isFinite(v)) return null;
  const abaixo = valid.filter((x) => x < v).length;
  const igual = valid.filter((x) => x === v).length;
  return rd(((abaixo + igual * 0.5) / valid.length) * 100, 1);
}

/** Encontra o pico máximo dentro de uma janela histórica de crise ['YYYY-MM-DD', 'YYYY-MM-DD']. */
function picoCrise(serie, label, de, ate) {
  let best = null;
  for (const pt of serie) {
    if (pt.d >= de && pt.d <= ate && Number.isFinite(pt.v)) {
      if (!best || pt.v > best.v) best = { label, d: pt.d, v: rd(pt.v, 1) };
    }
  }
  return best;
}

/** Reduz a série para ~185 pontos preservando picos locais E garantindo que todos os picos de crise fiquem exatos. */
function compactarSerie(serie, crises = [], maxPts = 185) {
  const base = [];
  if (serie.length <= maxPts) {
    for (const x of serie) base.push({ d: x.d, v: rd(x.v, 1) });
  } else {
    const step = Math.ceil(serie.length / maxPts);
    for (let i = 0; i < serie.length; i += step) {
      const chunk = serie.slice(i, i + step);
      let pick = chunk[chunk.length - 1];
      for (const pt of chunk) if (pt.v > pick.v) pick = pt;
      base.push({ d: pick.d, v: rd(pick.v, 1) });
    }
    const ult = serie[serie.length - 1];
    if (base[base.length - 1].d !== ult.d) base.push({ d: ult.d, v: rd(ult.v, 1) });
  }
  const byDate = new Map(base.map((p) => [p.d, p]));
  for (const cr of crises || []) {
    if (cr?.d && Number.isFinite(cr.v)) byDate.set(cr.d, { d: cr.d, v: rd(cr.v, 1) });
  }
  return [...byDate.values()].sort((a, b) => a.d.localeCompare(b.d));
}

function statusDe(pct) {
  if (pct == null) return { cod: 'sem_dado', rot: 'SEM DADO', cor: '#94A3B8' };
  if (pct >= 96) return { cod: 'extremo', rot: 'CAPITULAÇÃO MÁXIMA', cor: '#EC4899' };
  if (pct >= 88) return { cod: 'alto', rot: 'ESTRESSE ELEVADO', cor: '#F59E0B' };
  if (pct >= 72) return { cod: 'atencao', rot: 'ATENÇÃO', cor: '#38BDF8' };
  return { cod: 'normal', rot: 'NORMAL', cor: '#10B981' };
}

function montarTexto(titulo, valor, unidade, pct, crises, precoTxt, avisoExtra) {
  const covid = crises.find((c) => /covid/i.test(c.label));
  const subprime = crises.find((c) => /2008|subprime/i.test(c.label));
  const ftx = crises.find((c) => /2022|ftx|fed/i.test(c.label));
  const ref = covid || ftx || subprime;
  const st = statusDe(pct);
  let p1 = `O ${titulo} está em ${nBr(valor, 1)}${unidade} (${st.rot.toLowerCase()}, percentil ${nBr(pct, 1)}% de toda a série histórica)`;
  if (precoTxt) p1 += `, com ${precoTxt}.`;
  else p1 += '.';
  if (ref && ref.v > 0) {
    const diff = ((valor - ref.v) / ref.v) * 100;
    p1 += ` Em ${ref.label} (${ref.d.slice(0, 7)}), o pico foi ${nBr(ref.v, 1)}${unidade} — hoje está ${diff >= 0 ? `${nBr(diff, 0)}% acima` : `${nBr(Math.abs(diff), 0)}% abaixo`} daquele marco.`;
  }
  const comps = crises.map((c) => `${c.label}: ${nBr(c.v, 1)}${unidade}`).join(' · ');
  const p2 = comps ? `Marcos históricos na mesma régua: ${comps}.` : 'Série calibrada por janelas móveis semanais de volatilidade e drawdown.';
  const p3 = `Lembrete: o índice mede estresse estatístico, não prevê o futuro. ${avisoExtra || 'Extremos coincidem com forte reavaliação de risco, mas não garantem reversão imediata. Use junto com liquidez, fluxo e macro. Não é recomendação financeira.'}`;
  return [p1, p2, p3];
}

/** 1) Índice de Pressão de Capitulação do Bitcoin (semanal, 0–100, calibrado sem teto artificial em 60). */
export function calcularBtcCapitulation(btc) {
  if (!Array.isArray(btc) || btc.length < 60) return null;
  const serie = [];
  let emaPrev = null;
  for (let i = 52; i < btc.length; i++) {
    const c = btc[i].c;
    const max52 = Math.max(...btc.slice(i - 52, i + 1).map((x) => x.c));
    const dd52 = Math.max(0, (1 - c / max52) * 100);
    const mm20 = media(btc.slice(i - 20, i).map((x) => x.c));
    const distMm = Math.max(0, (1 - c / mm20) * 100);
    // Queda acumulada de 4 e 2 semanas: evita queda artificial na virada da vela semanal (domingo/segunda)
    const queda4s = btc[i - 4]?.c > 0 ? Math.max(0, (1 - c / btc[i - 4].c) * 100) : 0;
    const queda2s = btc[i - 2]?.c > 0 ? Math.max(0, (1 - c / btc[i - 2].c) * 100) : 0;
    const rets6 = [];
    for (let k = i - 5; k <= i; k++) rets6.push(Math.log(btc[k].c / btc[k - 1].c));
    const vol6 = desvio(rets6) * 100;
    // Escala calibrada: normal ~6–16, Covid Mar/2020 ~31–36, FTX/2022 ~30–36, capitulação extrema >42
    const bruto = clamp(dd52 * 0.17 + distMm * 0.30 + queda4s * 0.34 + queda2s * 0.22 + vol6 * 0.38, 0, 100);
    const idx = emaPrev == null ? bruto : bruto * 0.72 + emaPrev * 0.28;
    emaPrev = idx;
    serie.push({ d: btc[i].d, v: idx });
  }
  const atual = serie[serie.length - 1];
  const pct = percentil(serie.map((x) => x.v), atual.v);
  const crises = [
    picoCrise(serie, 'Inverno 2018', '2018-11-01', '2019-02-28'),
    picoCrise(serie, 'Covid Crash', '2020-02-15', '2020-04-30'),
    picoCrise(serie, 'Luna/Celsius 2022', '2022-05-01', '2022-07-31'),
    picoCrise(serie, 'Estresse 2025/26', '2025-01-01', '2026-09-30'),
  ].filter(Boolean);
  const pxAtual = btc[btc.length - 1].c;
  const st = statusDe(pct);
  const anoIni = serie[0]?.d?.slice(0, 4) || '2018';
  return {
    id: 'btc_cap',
    categoria: 'Cripto',
    titulo: 'Índice de Pressão de Capitulação · Bitcoin',
    subtitulo: `Termômetro semanal de estresse e venda forçada no BTC (${anoIni}–hoje)`,
    valor: rd(atual.v, 1),
    unidade: ' pts',
    percentil: pct,
    status: st,
    precoLabel: 'BTC',
    precoTxt: 'US$ ' + nBr(pxAtual, 0),
    cor: '#22D3EE',
    crises,
    serie: compactarSerie(serie, crises),
    _full: serie,
    texto: montarTexto('Índice de Pressão de Capitulação (Bitcoin)', atual.v, ' pts', pct, crises, `BTC a US$ ${nBr(pxAtual, 0)}`),
  };
}

/** 2) Estresse & Pânico Wall Street (VIX + Drawdown S&P 500 + Crédito HYG/IEF, 2007–hoje, 0–100). */
export function calcularEuaPanico(spx, vix, hyg, ief) {
  if (!Array.isArray(spx) || spx.length < 80) return null;
  const getVix = criarBuscadorData(vix);
  const getHyg = criarBuscadorData(hyg);
  const getIef = criarBuscadorData(ief);
  const serie = [];
  let lastVix = 18, lastRatio = null;
  const ratios = [];
  for (let i = 52; i < spx.length; i++) {
    const d = spx[i].d, c = spx[i].c;
    const vx = getVix(d) ?? lastVix;
    if (vx) lastVix = vx;
    const h = getHyg(d), f = getIef(d);
    if (h && f) lastRatio = h / f;
    ratios.push(lastRatio);
    const max52 = Math.max(...spx.slice(i - 52, i + 1).map((x) => x.c));
    const dd = Math.max(0, (1 - c / max52) * 100);
    let credStress = 0;
    if (lastRatio && i >= 64) {
      const baseR = ratios.slice(-26).filter(Boolean);
      const maxR = baseR.length ? Math.max(...baseR) : lastRatio;
      credStress = Math.max(0, (1 - lastRatio / maxR) * 100);
    }
    const idx = clamp((vx - 10) * 0.72 + dd * 1.15 + credStress * 1.4, 0, 100);
    serie.push({ d, v: idx });
  }
  const atual = serie[serie.length - 1];
  const pct = percentil(serie.map((x) => x.v), atual.v);
  const crises = [
    picoCrise(serie, 'Subprime 2008', '2008-09-01', '2009-04-30'),
    picoCrise(serie, 'Crise Europa 2011', '2011-07-15', '2011-11-30'),
    picoCrise(serie, 'Covid Crash 2020', '2020-02-15', '2020-04-30'),
    picoCrise(serie, 'Bear Fed 2022', '2022-05-01', '2022-11-30'),
    picoCrise(serie, 'Tarifaço Abr/2025', '2025-03-15', '2025-05-15'),
  ].filter(Boolean);
  const pxSpx = spx[spx.length - 1].c;
  const pxVixAtual = vix?.length ? vix[vix.length - 1].c : lastVix;
  const st = statusDe(pct);
  const anoIni = serie[0]?.d?.slice(0, 4) || '2008';
  return {
    id: 'eua_panico',
    categoria: 'Ações EUA',
    titulo: 'Índice de Pânico & Crédito · Wall Street',
    subtitulo: `VIX + Drawdown do S&P 500 + Spread High Yield/Treasuries (${anoIni}–hoje)`,
    valor: rd(atual.v, 1),
    unidade: ' pts',
    percentil: pct,
    status: st,
    precoLabel: 'S&P 500',
    precoTxt: nBr(pxSpx, 0) + ` · VIX ${nBr(pxVixAtual, 1)}`,
    cor: '#F59E0B',
    crises,
    serie: compactarSerie(serie, crises),
    _full: serie,
    texto: montarTexto('Índice de Pânico Wall Street', atual.v, ' pts', pct, crises, `S&P 500 em ${nBr(pxSpx, 0)} e VIX em ${nBr(pxVixAtual, 1)}`),
  };
}

/** 3) Estresse Brasil · Ações & Câmbio (EWZ ou Ibovespa + USD/BRL, 2007–hoje, 0–100). */
export function calcularBrasilEstresse(ewz, brl, ibov) {
  const base = Array.isArray(ewz) && ewz.length >= 80 ? ewz : (Array.isArray(ibov) && ibov.length >= 80 ? ibov : null);
  if (!base) return null;
  const usouEwz = base === ewz;
  const getBrl = criarBuscadorData(brl);
  const serie = [];
  let lastBrl = 5;
  const brlHist = [];
  for (let i = 52; i < base.length; i++) {
    const d = base[i].d, c = base[i].c;
    const fx = getBrl(d) ?? lastBrl;
    if (fx) lastBrl = fx;
    brlHist.push(lastBrl);
    const max52 = Math.max(...base.slice(i - 52, i + 1).map((x) => x.c));
    const ddEq = Math.max(0, (1 - c / max52) * 100);
    const mm20Brl = media(brlHist.slice(-20));
    const estFx = mm20Brl > 0 ? Math.max(0, (lastBrl / mm20Brl - 1) * 100) : 0;
    const ret4 = base[i - 4]?.c > 0 ? Math.max(0, (1 - c / base[i - 4].c) * 100) : 0;
    const idx = clamp(ddEq * 1.15 + estFx * 1.85 + ret4 * 0.9, 0, 100);
    serie.push({ d, v: idx });
  }
  const atual = serie[serie.length - 1];
  const pct = percentil(serie.map((x) => x.v), atual.v);
  const crises = [
    picoCrise(serie, 'Subprime 2008', '2008-09-01', '2009-03-31'),
    picoCrise(serie, 'Recessão 2015/16', '2015-08-01', '2016-03-31'),
    picoCrise(serie, 'Covid Crash 2020', '2020-02-15', '2020-05-15'),
    picoCrise(serie, 'Estresse Fiscal 2024', '2024-10-01', '2025-01-31'),
    picoCrise(serie, 'Choque eleitoral 2026', '2026-10-01', '2026-12-01'),
  ].filter(Boolean);
  const pxEwz = usouEwz ? ewz[ewz.length - 1].c : null;
  const pxIbov = ibov?.length ? ibov[ibov.length - 1].c : null;
  const pxBrlAtual = brl?.length ? brl[brl.length - 1].c : lastBrl;
  const st = statusDe(pct);
  const anoIni = serie[0]?.d?.slice(0, 4) || '2008';
  return {
    id: 'br_estresse',
    categoria: 'Ações Brasil',
    titulo: 'Índice de Estresse Brasil · Bolsa & Dólar',
    subtitulo: usouEwz
      ? `Drawdown do EWZ (Ibovespa em USD) + pressão cambial no Real (${anoIni}–hoje)`
      : `Drawdown do Ibovespa + pressão cambial no Real (${anoIni}–hoje)`,
    valor: rd(atual.v, 1),
    unidade: ' pts',
    percentil: pct,
    status: st,
    precoLabel: usouEwz ? 'EWZ / Dólar' : 'IBOV / Dólar',
    precoTxt: usouEwz
      ? `US$ ${nBr(pxEwz, 2)} · R$ ${nBr(pxBrlAtual, 2)}`
      : `${nBr(pxIbov, 0)} · R$ ${nBr(pxBrlAtual, 2)}`,
    cor: '#10B981',
    crises,
    serie: compactarSerie(serie, crises),
    _full: serie,
    texto: montarTexto(
      'Índice de Estresse Brasil',
      atual.v,
      ' pts',
      pct,
      crises,
      `${pxEwz ? `EWZ a US$ ${nBr(pxEwz, 2)}, ` : ''}Dólar a R$ ${nBr(pxBrlAtual, 2)}${pxIbov ? ` e Ibovespa em ${nBr(pxIbov, 0)} pts` : ''}`
    ),
  };
}

/** 4) Tensão Cambial Global · Moedas (DXY + USD/BRL + EUR/USD + USD/JPY Carry Trade, 2008–hoje). */
export function calcularMoedasTensao(dxy, brl, eur, jpy) {
  if (!Array.isArray(dxy) || dxy.length < 80) return null;
  const getB = criarBuscadorData(brl);
  const getE = criarBuscadorData(eur);
  const getJ = criarBuscadorData(jpy);
  const serie = [];
  let lb = 5, le = 1.1, lj = 140;
  const bArr = [], jArr = [];
  for (let i = 26; i < dxy.length; i++) {
    const d = dxy[i].d, c = dxy[i].c;
    lb = getB(d) ?? lb;
    le = getE(d) ?? le;
    lj = getJ(d) ?? lj;
    bArr.push(lb); jArr.push(lj);
    const mm26Dxy = media(dxy.slice(i - 26, i).map((x) => x.c));
    const shockDxy = Math.abs(c / mm26Dxy - 1) * 100;
    const mm26Brl = media(bArr.slice(-26));
    const shockBrl = mm26Brl > 0 ? Math.max(0, (lb / mm26Brl - 1) * 100) : 0;
    const mm12Jpy = media(jArr.slice(-12));
    // Desmonte de carry trade = iene valorizando forte (USD/JPY caindo rápido)
    const carryUnwind = mm12Jpy > 0 ? Math.max(0, (1 - lj / mm12Jpy) * 100) : 0;
    const idx = clamp(shockDxy * 3.8 + shockBrl * 2.2 + carryUnwind * 4.5, 0, 100);
    serie.push({ d, v: idx });
  }
  const atual = serie[serie.length - 1];
  const pct = percentil(serie.map((x) => x.v), atual.v);
  const crises = [
    picoCrise(serie, 'Subprime 2008', '2008-09-01', '2009-03-31'),
    picoCrise(serie, 'Covid 2020', '2020-02-15', '2020-05-15'),
    picoCrise(serie, 'Super-Dólar 2022', '2022-07-01', '2022-11-30'),
    picoCrise(serie, 'Carry Iene 2024', '2024-07-01', '2024-09-30'),
  ].filter(Boolean);
  const pxDxy = dxy[dxy.length - 1].c;
  const pxBrlAtual = brl?.length ? brl[brl.length - 1].c : lb;
  const pxJpyAtual = jpy?.length ? jpy[jpy.length - 1].c : lj;
  const st = statusDe(pct);
  const anoIni = serie[0]?.d?.slice(0, 4) || '2008';
  return {
    id: 'moedas_fx',
    categoria: 'Moedas',
    titulo: 'Índice de Tensão Cambial Global',
    subtitulo: `DXY + Pressão no Real (USD/BRL) + Desmonte de Carry Trade no Iene (${anoIni}–hoje)`,
    valor: rd(atual.v, 1),
    unidade: ' pts',
    percentil: pct,
    status: st,
    precoLabel: 'DXY / BRL / JPY',
    precoTxt: `DXY ${nBr(pxDxy, 1)} · R$ ${nBr(pxBrlAtual, 2)} · ¥${nBr(pxJpyAtual, 1)}`,
    cor: '#A855F7',
    crises,
    serie: compactarSerie(serie, crises),
    _full: serie,
    texto: montarTexto('Índice de Tensão Cambial Global', atual.v, ' pts', pct, crises, `DXY em ${nBr(pxDxy, 2)}, USD/BRL em R$ ${nBr(pxBrlAtual, 2)} e USD/JPY em ${nBr(pxJpyAtual, 1)}`),
  };
}

/** 5) Scanner de Anomalias Z-Score (todos os ativos: Cripto, Ações, Moedas, Commodities e Juros). */
export function calcularAnomalias(seriesMap) {
  const out = [];
  for (const cfg of ATIVOS_EXTREMOS) {
    const arr = seriesMap[cfg.k];
    if (!Array.isArray(arr) || arr.length < 60) continue;
    const rets = [];
    for (let i = 1; i < arr.length; i++) rets.push((arr[i].c / arr[i - 1].c - 1) * 100);
    const ultRet = rets[rets.length - 1];
    const ret4s = arr[arr.length - 5]?.c > 0 ? (arr[arr.length - 1].c / arr[arr.length - 5].c - 1) * 100 : null;
    const m = media(rets), dp = desvio(rets, m);
    const z = dp > 0 ? (ultRet - m) / dp : 0;
    const max52 = Math.max(...arr.slice(-52).map((x) => x.c));
    const dd52 = max52 > 0 ? (arr[arr.length - 1].c / max52 - 1) * 100 : 0;
    const pctRet = percentil(rets, ultRet);
    out.push({
      k: cfg.k, nome: cfg.n, grupo: cfg.grp, cur: cfg.cur, casas: cfg.casas,
      px: rd(arr[arr.length - 1].c, cfg.casas),
      ret1s: rd(ultRet, 2),
      ret4s: rd(ret4s, 2),
      dd52: rd(dd52, 1),
      z: rd(z, 2),
      percentil: pctRet,
      extremo: Math.abs(z) >= 2.0 || (pctRet != null && (pctRet >= 95 || pctRet <= 5)),
    });
  }
  return out.sort((a, b) => Math.abs(b.z || 0) - Math.abs(a.z || 0));
}

/** 5) Rotação Medo × Apetite (Ouro Futuro / S&P 500, 2007–hoje): mede fuga de ações para proteção em ouro. */
export function calcularOuroSpxRotacao(ouro, spx) {
  if (!Array.isArray(ouro) || !Array.isArray(spx) || ouro.length < 80 || spx.length < 80) return null;
  const getSpx = criarBuscadorData(spx);
  const pares = [];
  let lastSpx = null;
  for (const pt of ouro) {
    const sp = getSpx(pt.d) ?? lastSpx;
    if (sp && sp > 0) {
      lastSpx = sp;
      pares.push({ d: pt.d, ratio: pt.c / sp, ouro: pt.c, spx: sp });
    }
  }
  if (pares.length < 70) return null;
  const serie = [];
  for (let i = 52; i < pares.length; i++) {
    const r = pares[i].ratio;
    const mm26 = media(pares.slice(i - 26, i).map((x) => x.ratio));
    const mm52 = media(pares.slice(i - 52, i).map((x) => x.ratio));
    const f26 = mm26 > 0 ? (r / mm26 - 1) * 100 : 0;
    const f52 = mm52 > 0 ? (r / mm52 - 1) * 100 : 0;
    // Compressão suave tanh: sem teto achatado em 98 — preserva hierarquia real entre 2008, 2011, 2020 e 2025/26
    const raw = f26 * 1.15 + f52 * 0.65;
    const idx = clamp(50 + 48 * Math.tanh(raw / 42), 2, 99);
    serie.push({ d: pares[i].d, v: idx });
  }
  const atual = serie[serie.length - 1];
  const pct = percentil(serie.map((x) => x.v), atual.v);
  const crises = [
    picoCrise(serie, 'Subprime 2008', '2008-09-01', '2009-04-30'),
    picoCrise(serie, 'Pico Ouro 2011', '2011-07-01', '2011-11-30'),
    picoCrise(serie, 'Covid Crash 2020', '2020-02-15', '2020-06-30'),
    picoCrise(serie, 'Proteção 2025/26', '2025-01-01', '2026-12-31'),
  ].filter(Boolean);
  const ult = pares[pares.length - 1];
  const st = statusDe(pct);
  const anoIni = serie[0]?.d?.slice(0, 4) || '2008';
  return {
    id: 'ouro_spx',
    categoria: 'Ouro / S&P',
    titulo: 'Rotação Medo × Apetite · Ouro / S&P 500',
    subtitulo: `Velocidade da fuga de capital de ações (S&P 500) para proteção em Ouro futuro (${anoIni}–hoje)`,
    valor: rd(atual.v, 1),
    unidade: ' pts',
    percentil: pct,
    status: st,
    precoLabel: 'OURO (FUT) / SPX',
    precoTxt: `US$ ${nBr(ult.ouro, 0)} · ${nBr(ult.ratio, 2)}x`,
    cor: '#EAB308',
    crises,
    serie: compactarSerie(serie, crises),
    _full: serie,
    texto: montarTexto('Índice de Rotação Ouro / S&P 500', atual.v, ' pts', pct, crises, `Ouro futuro (GC=F) a US$ ${nBr(ult.ouro, 0)} e razão Ouro/S&P em ${nBr(ult.ratio, 2)}x`),
  };
}

export function montarExtremosDeSeries(seriesMap, agora = Date.now(), juros = null) {
  const indices = [
    calcularBtcCapitulation(seriesMap.btc),
    calcularEuaPanico(seriesMap.spx, seriesMap.vix, seriesMap.hyg, seriesMap.ief),
    calcularBrasilEstresse(seriesMap.ewz, seriesMap.brl, seriesMap.ibov),
    calcularMoedasTensao(seriesMap.dxy, seriesMap.brl, seriesMap.eur, seriesMap.jpy),
    calcularOuroSpxRotacao(seriesMap.ouro, seriesMap.spx),
  ].filter(Boolean);
  const anomalias = calcularAnomalias(seriesMap);
  const alertasAtivos = indices.filter((x) => (x.percentil || 0) >= 88);
  const out = {
    versao: 'v1347',
    geradoEm: new Date(agora).toISOString(),
    fonte: 'Yahoo Finance (séries semanais históricas, 2007–hoje)',
    indices,
    anomalias,
    maquina: montarMaquinaTempo(indices, seriesMap, { agora, juros }),
    alertasAtivos: alertasAtivos.map((x) => ({ id: x.id, titulo: x.titulo, valor: x.valor, percentil: x.percentil, status: x.status.rot })),
  };
  // A série completa só serve ao comparador Hoje × Passado; não vai para o cliente.
  for (const x of indices) delete x._full;
  return out;
}

async function buscarSerieYahoo(cfg, buscar = fetch) {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(cfg.s)}?range=${cfg.range}&interval=1wk`;
      const r = await buscar(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) continue;
      const parsed = parseYahooWeekly(await r.json());
      if (parsed && parsed.length >= 40) return parsed;
    } catch {}
  }
  return null;
}

export async function coletarExtremosV1329(buscar = fetch, agora = Date.now(), selicApp = null) {
  const map = {};
  // Busca em lotes de 4 para não disparar HTTP 429 do Yahoo Finance em rajada
  for (let i = 0; i < ATIVOS_EXTREMOS.length; i += 4) {
    const lote = ATIVOS_EXTREMOS.slice(i, i + 4);
    await Promise.allSettled(lote.map(async (cfg) => {
      try {
        const s = await buscarSerieYahoo(cfg, buscar);
        if (s && s.length >= 40) map[cfg.k] = s;
      } catch {}
    }));
    if (i + 4 < ATIVOS_EXTREMOS.length) {
      await new Promise((r) => setTimeout(r, 140));
    }
  }
  const juros = await buscarJurosOficiais(buscar, selicApp).catch(() => null);
  return montarExtremosDeSeries(map, agora, juros);
}

/* v1456 — Atualização automática e botão Atualizar de verdade.
 * Antes: cache de 30 min na borda + 30 min no navegador + KV só refeito com mais de 6 h e só quando alguém abria a tela.
 * Agora: o cron do Worker refaz o KV sozinho (a cada 6 h e logo depois de cada reunião do Copom/FOMC), a rota lê o KV
 * (sem cache de borda) e ?fresh=1 refaz na hora se o dado tiver mais de 10 min. Zero Supabase. */
const IDADE = (dados, agora) => agora - Date.parse(dados?.geradoEm || 0);
function invalido(dados) { return !dados || !Array.isArray(dados.indices) || dados.indices.length < 4; }

/** Decide se precisa recalcular. `fresh` = pedido do botão Atualizar. */
export function extremosPrecisaRefazer(dados, agora = Date.now(), { fresh = false } = {}) {
  if (invalido(dados)) return true;
  const idade = IDADE(dados, agora);
  if (!(idade >= 0)) return true;
  if (idade > 6 * 3600e3) return true;
  if (decisaoPendente(dados, agora) && idade > 30 * 60e3) return true;
  if (fresh && idade > 10 * 60e3) return true;
  return false;
}

async function refazerExtremos(env, dados) {
  let selicApp = null;
  try { selicApp = (await env?.NEWS_CACHE?.get('diario:juros:v1', 'json'))?.selic || null; } catch {}
  const novo = await coletarExtremosV1329(fetch, Date.now(), selicApp);
  let out = dados;
  if (!out || novo.indices.length >= (out?.indices?.length || 0)) out = novo;
  else if (novo?.maquina?.ciclos) out = { ...out, maquina: { ...out.maquina, ciclos: novo.maquina.ciclos } };
  if (out && out.indices?.length >= 4 && env?.NEWS_CACHE) {
    await env.NEWS_CACHE.put(KV_EXTREMOS, JSON.stringify(out), { expirationTtl: 86400 * 2 }).catch(() => {});
  }
  return out;
}

/** Cron (a cada 2 min no wrangler): só age nos minutos múltiplos de 10 e só quando o dado está velho. */
export async function extremosCronV1456(evento, env) {
  const t = Number(evento?.scheduledTime) || Date.now();
  if (new Date(t).getUTCMinutes() % 10 !== 0) return false;
  if (!env?.NEWS_CACHE) return false;
  let dados = null;
  try { dados = await env.NEWS_CACHE.get(KV_EXTREMOS, 'json'); } catch {}
  if (!extremosPrecisaRefazer(dados, Date.now())) return false;
  await refazerExtremos(env, dados);
  return true;
}

/** Rota pública GET /v1/extremos (KV; ?fresh=1 refaz se o dado tiver mais de 10 min). */
export async function extremosRotaV1329(req, env, E) {
  const fresh = new URL(req.url).searchParams.get('fresh') === '1';
  let dados = null;
  if (env?.NEWS_CACHE) {
    try { dados = await env.NEWS_CACHE.get(KV_EXTREMOS, 'json'); } catch {}
  }
  if (extremosPrecisaRefazer(dados, Date.now(), { fresh })) {
    try { dados = await refazerExtremos(env, dados); } catch {}
  }
  if (invalido(dados)) return E(dados || { indices: [], anomalias: [] }, req, env, 200, 'no-store');
  return E(dados, req, env, 200, fresh ? 'no-store' : 'public, max-age=300');
}
