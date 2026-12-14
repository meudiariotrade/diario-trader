#!/usr/bin/env node
/* v1551 — Central de Inteligência Econômica (Onda 1):
 * Gera dados-publicos/dossie-macro-10.json com estatísticas de 5–10 anos para os 10 indicadores prioritários
 * (CPI EUA, PCE EUA, Payroll EUA, ISM Industrial, ISM Serviços, PIB EUA, Fed Funds, Treasury 10Y,
 * Tankan Japão, Inflação/BCE Europa). 100% gratuito, zero Supabase, zero chave paga.
 * Reutiliza dados-publicos/fred-eua.json e dados-publicos/macro-global.json e complementa com
 * ECB Data Portal (HICP + Deposit Facility Rate) e calendário TradingView (ISM + Tankan). */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSAO = 'v1551';
const OUT = path.resolve('dados-publicos/dossie-macro-10.json');
const FRED_PATH = path.resolve('dados-publicos/fred-eua.json');
const GLOBAL_PATH = path.resolve('dados-publicos/macro-global.json');
const UA = { 'User-Agent': 'DiarioTrader/1551', Accept: '*/*' };
const TV_HDR = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' };

const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null);

/** Calcula variação anual (YoY %) de uma série mensal [[YYYY-MM-DD, valor]]. */
export function serieYoY(pts) {
  if (!Array.isArray(pts) || pts.length < 13) return [];
  const porYm = new Map();
  for (const [d, v] of pts) {
    if (Number.isFinite(v)) porYm.set(String(d).slice(0, 7), [String(d), v]);
  }
  const out = [];
  for (const [ym, [d, v]] of [...porYm.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const [ano, mes] = ym.split('-').map(Number);
    const ant = porYm.get(`${ano - 1}-${String(mes).padStart(2, '0')}`);
    if (ant && ant[1] > 0) out.push([d, r2(((v / ant[1]) - 1) * 100)]);
  }
  return out;
}

/** Calcula variação mensal absoluta (ex.: Payroll em milhares de vagas). */
export function serieDiffMensal(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return [];
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1][1], b = pts[i][1];
    if (Number.isFinite(a) && Number.isFinite(b)) out.push([pts[i][0], r2(b - a)]);
  }
  return out;
}

/** Compacta série diária para fechamento mensal [[YYYY-MM, valor]]. */
export function fechamentoMensal(pts) {
  const m = new Map();
  for (const [d, v] of pts || []) {
    if (Number.isFinite(v)) m.set(String(d).slice(0, 7), [String(d), v]);
  }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, x]) => x);
}

/** Estatísticas determinísticas de 5–10 anos para qualquer série [[data, valor]]. */
export function calcularEstatisticasSerie(pts) {
  const validos = (pts || []).filter((x) => Array.isArray(x) && Number.isFinite(Number(x[1]))).map(([d, v]) => [String(d), Number(v)]);
  if (!validos.length) return null;
  const vals = validos.map((x) => x[1]);
  const n = vals.length;
  const ord = [...vals].sort((a, b) => a - b);
  const media = vals.reduce((s, x) => s + x, 0) / n;
  const mediana = n % 2 ? ord[n >> 1] : (ord[(n >> 1) - 1] + ord[n >> 1]) / 2;
  const dp = Math.sqrt(vals.reduce((s, x) => s + (x - media) ** 2, 0) / n);
  const ultimo = validos[n - 1];
  const anterior = n >= 2 ? validos[n - 2] : null;
  const abaixoOuIgual = ord.filter((x) => x <= ultimo[1]).length;
  const percentil = Math.round((abaixoOuIgual / n) * 100);
  const ref3 = n >= 4 ? validos[n - 4][1] : null;
  const ref12 = n >= 13 ? validos[n - 13][1] : null;
  const tend = (a, b) => (a == null || b == null ? null : Math.abs(b - a) < 1e-6 ? 'estavel' : b > a ? 'alta' : 'queda');
  return {
    ultimo: r4(ultimo[1]),
    data_ultimo: ultimo[0],
    anterior: anterior ? r4(anterior[1]) : null,
    data_anterior: anterior ? anterior[0] : null,
    n_obs: n,
    desde: validos[0][0],
    ate: ultimo[0],
    media: r2(media),
    mediana: r2(mediana),
    min: r2(ord[0]),
    max: r2(ord[n - 1]),
    desvio_padrao: r2(dp),
    percentil_atual: percentil,
    delta_3_obs: ref3 != null ? r2(ultimo[1] - ref3) : null,
    tendencia_curta: tend(ref3, ultimo[1]),
    delta_12_obs: ref12 != null ? r2(ultimo[1] - ref12) : null,
    tendencia_12m: tend(ref12, ultimo[1]),
    serie_recente: validos.slice(-12).map(([d, v]) => [d, r2(v)]),
  };
}

/** Estatísticas de surpresas históricas (quando há consenso). */
export function calcularEstatisticasSurpresas(eventos) {
  const comCons = (eventos || []).filter((e) => Number.isFinite(e?.atual) && Number.isFinite(e?.proj));
  if (!comCons.length) return null;
  const surps = comCons.map((e) => ({ em: e.em, atual: e.atual, proj: e.proj, ant: e.ant ?? null, s: r4(e.atual - e.proj) }));
  const n = surps.length;
  const dp = Math.sqrt(surps.reduce((a, x) => a + x.s ** 2, 0) / n);
  return {
    n,
    desde: surps[0].em,
    ate: surps[n - 1].em,
    dp_surpresa: r4(dp),
    acima: surps.filter((x) => x.s > 1e-6).length,
    abaixo: surps.filter((x) => x.s < -1e-6).length,
    em_linha: surps.filter((x) => Math.abs(x.s) <= 1e-6).length,
    ultimas: surps.slice(-6),
  };
}

/** Parser de CSV do ECB Data Portal (TIME_PERIOD + OBS_VALUE). */
export function parseEcbCsv(csv) {
  const linhas = String(csv || '').trim().split(/\r?\n/);
  if (linhas.length < 2) return [];
  const cab = linhas[0].split(',').map((s) => s.trim());
  const iTime = cab.indexOf('TIME_PERIOD');
  const iVal = cab.indexOf('OBS_VALUE');
  if (iTime < 0 || iVal < 0) return [];
  const out = [];
  for (let i = 1; i < linhas.length; i++) {
    const c = linhas[i].split(',');
    const dt = (c[iTime] || '').trim();
    const v = Number((c[iVal] || '').trim());
    if (dt && Number.isFinite(v)) out.push([dt, v]);
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}

async function baixarEcb(pathSerie, startPeriod = '2016-01') {
  const url = `https://data-api.ecb.europa.eu/service/data/${pathSerie}?startPeriod=${startPeriod}&format=csvdata`;
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return [];
    return parseEcbCsv(await r.text());
  } catch {
    return [];
  }
}

async function baixarEventosTV(pais, filtroRe, anos = 5) {
  const agora = Date.now();
  const itens = [];
  for (let a = 0; a < anos; a++) {
    const ate = new Date(agora - a * 365 * 86400e3).toISOString();
    const de = new Date(agora - (a + 1) * 365 * 86400e3).toISOString();
    const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(de)}&to=${encodeURIComponent(ate)}&countries=${pais}`;
    try {
      const r = await fetch(url, { headers: TV_HDR, signal: AbortSignal.timeout(12000) });
      if (!r.ok) continue;
      const j = await r.json();
      for (const e of Array.isArray(j?.result) ? j.result : []) {
        const tit = String(e?.title || e?.indicator || '');
        if (!filtroRe.test(tit)) continue;
        const atual = e?.actual != null && Number.isFinite(Number(e.actual)) ? Number(e.actual) : null;
        if (atual == null) continue;
        const proj = e?.forecast != null && Number.isFinite(Number(e.forecast)) ? Number(e.forecast) : null;
        const ant = e?.previous != null && Number.isFinite(Number(e.previous)) ? Number(e.previous) : null;
        const em = e?.date ? new Date(e.date).toISOString().slice(0, 10) : null;
        if (em) itens.push({ em, titulo: tit, atual, proj, ant });
      }
    } catch { /* segue para o próximo ano */ }
  }
  const uniq = [...new Map(itens.map((x) => [`${x.em}|${x.titulo}`, x])).values()];
  return uniq.sort((a, b) => a.em.localeCompare(b.em));
}

function montarEntrada(meta, pts, extra = {}) {
  const est = calcularEstatisticasSerie(pts);
  if (!est) return null;
  return { ...meta, ...est, ...extra };
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { indicadores: {} };
  const fred = fs.existsSync(FRED_PATH) ? JSON.parse(fs.readFileSync(FRED_PATH, 'utf8'))?.series || {} : {};
  const glob = fs.existsSync(GLOBAL_PATH) ? JSON.parse(fs.readFileSync(GLOBAL_PATH, 'utf8'))?.paises || {} : {};

  const [ecbHicp, ecbDfrRaw, ismManEv, ismSrvEv, tankanEv] = await Promise.all([
    baixarEcb('ICP/M.U2.N.000000.4.ANR', '2016-01'),
    baixarEcb('FM/D.U2.EUR.4F.KR.DFR.LEV', '2016-01'),
    baixarEventosTV('US', /^ISM Manufacturing PMI$/i, 5),
    baixarEventosTV('US', /^ISM Services PMI$|^ISM Non-Manufacturing PMI$/i, 5),
    baixarEventosTV('JP', /Tankan Large Manufacturers Index|Tankan Big Manufacturing|Reuters Tankan Index/i, 5),
  ]);

  const ecbDfr = fechamentoMensal(ecbDfrRaw);
  const indicadores = { ...(prev.indicadores || {}) };

  const cpiYoY = serieYoY(fred.CPIAUCSL);
  const coreCpiYoY = serieYoY(fred.CPILFESL);
  const pceYoY = serieYoY(fred.PCEPI);
  const corePceYoY = serieYoY(fred.PCEPILFE);
  const payrollDiff = serieDiffMensal(fred.PAYEMS);
  const aheYoY = serieYoY(fred.CES0500000003);
  const indproYoY = serieYoY(fred.INDPRO);
  const rsafsYoY = serieYoY(fred.RSAFS);
  const fedMensal = fechamentoMensal(fred.DFEDTARU);
  const us10yMensal = fechamentoMensal(fred.DGS10);

  const candidatos = {
    us_cpi_yoy: montarEntrada({
      chave: 'us_cpi_yoy', nome: 'Inflação EUA (CPI 12m)', pais: 'US', instituicao: 'U.S. Bureau of Labor Statistics (BLS)',
      unidade: '%', periodicidade: 'mensal', fonte: 'FRED (CPIAUCSL, variação 12m)', confiabilidade: 'alta',
    }, cpiYoY, { nucleo: calcularEstatisticasSerie(coreCpiYoY) }),

    us_pce_yoy: montarEntrada({
      chave: 'us_pce_yoy', nome: 'Inflação EUA (PCE 12m)', pais: 'US', instituicao: 'U.S. Bureau of Economic Analysis (BEA)',
      unidade: '%', periodicidade: 'mensal', fonte: 'FRED (PCEPI e PCEPILFE, variação 12m)', confiabilidade: 'alta',
    }, pceYoY.length ? pceYoY : corePceYoY, { nucleo: calcularEstatisticasSerie(corePceYoY) }),

    us_payroll: montarEntrada({
      chave: 'us_payroll', nome: 'Payroll EUA (Criação de Vagas)', pais: 'US', instituicao: 'U.S. Bureau of Labor Statistics (BLS)',
      unidade: 'mil vagas', periodicidade: 'mensal', fonte: 'FRED (PAYEMS variação mensal; UNRATE; CES0500000003)', confiabilidade: 'alta',
    }, payrollDiff, {
      desemprego: calcularEstatisticasSerie(fred.UNRATE),
      salarios_yoy: calcularEstatisticasSerie(aheYoY),
    }),

    us_ism_industria: montarEntrada({
      chave: 'us_ism_industria', nome: 'ISM Industrial EUA (PMI)', pais: 'US', instituicao: 'Institute for Supply Management (ISM)',
      unidade: 'pts', periodicidade: 'mensal', fonte: ismManEv.length ? 'TradingView Calendar (ISM) + proxy FRED (INDPRO YoY)' : 'Proxy oficial FRED (INDPRO YoY)', confiabilidade: ismManEv.length >= 12 ? 'alta' : 'media',
    }, ismManEv.length ? ismManEv.map((e) => [e.em, e.atual]) : indproYoY, {
      surpresas_hist: calcularEstatisticasSurpresas(ismManEv),
      proxy_indpro_yoy: calcularEstatisticasSerie(indproYoY),
    }),

    us_ism_servicos: montarEntrada({
      chave: 'us_ism_servicos', nome: 'ISM Serviços EUA (PMI)', pais: 'US', instituicao: 'Institute for Supply Management (ISM)',
      unidade: 'pts', periodicidade: 'mensal', fonte: ismSrvEv.length ? 'TradingView Calendar (ISM) + proxy FRED (RSAFS YoY)' : 'Proxy oficial FRED (RSAFS YoY)', confiabilidade: ismSrvEv.length >= 12 ? 'alta' : 'media',
    }, ismSrvEv.length ? ismSrvEv.map((e) => [e.em, e.atual]) : rsafsYoY, {
      surpresas_hist: calcularEstatisticasSurpresas(ismSrvEv),
      proxy_varejo_yoy: calcularEstatisticasSerie(rsafsYoY),
    }),

    us_pib: montarEntrada({
      chave: 'us_pib', nome: 'PIB EUA (Trimestral Anualizado)', pais: 'US', instituicao: 'U.S. Bureau of Economic Analysis (BEA)',
      unidade: '%', periodicidade: 'trimestral', fonte: 'FRED (A191RL1Q225SBEA)', confiabilidade: 'alta',
    }, fred.A191RL1Q225SBEA),

    us_fed_rate: montarEntrada({
      chave: 'us_fed_rate', nome: 'Taxa de Juros do Federal Reserve (Teto)', pais: 'US', instituicao: 'Federal Reserve (FOMC)',
      unidade: '%', periodicidade: 'mensal', fonte: 'FRED (DFEDTARU / DFEDTARL / EFFR)', confiabilidade: 'alta',
    }, fedMensal),

    us_treasury_10y: montarEntrada({
      chave: 'us_treasury_10y', nome: 'Treasury EUA 10 Anos (US10Y)', pais: 'US', instituicao: 'U.S. Department of the Treasury',
      unidade: '%', periodicidade: 'mensal', fonte: 'FRED (DGS10, fechamento mensal 10a)', confiabilidade: 'alta',
    }, us10yMensal),

    jp_tankan: montarEntrada({
      chave: 'jp_tankan', nome: 'Tankan Japão (Indústria / Manufatura)', pais: 'JP', instituicao: 'Bank of Japan (BOJ) / Reuters Tankan',
      unidade: 'pts', periodicidade: 'trimestral/mensal', fonte: 'TradingView Economic Calendar (Tankan) + BIS/FMI Japão', confiabilidade: tankanEv.length >= 8 ? 'alta' : 'media',
    }, tankanEv.map((e) => [e.em, e.atual]), {
      surpresas_hist: calcularEstatisticasSurpresas(tankanEv),
      contexto_japao: glob['392'] ? {
        juros: glob['392'].juros?.v ?? null,
        ciclo: glob['392'].ciclo?.fase ?? null,
        inflacao_12m: glob['392'].infl?.v ?? null,
        pib: glob['392'].pib?.v ?? null,
        divida_pib: glob['392'].divida?.v ?? null,
        juro_real: glob['392'].juroReal?.v ?? null,
      } : null,
    }),

    eu_inflacao_bce: montarEntrada({
      chave: 'eu_inflacao_bce', nome: 'Inflação Zona do Euro (HICP 12m) & Juros BCE', pais: 'EU', instituicao: 'Eurostat / Banco Central Europeu (BCE)',
      unidade: '%', periodicidade: 'mensal', fonte: 'ECB Data Portal (ICP HICP YoY + FM Deposit Facility Rate)', confiabilidade: 'alta',
    }, ecbHicp, {
      juros_bce_deposito: calcularEstatisticasSerie(ecbDfr),
      contexto_euro: glob.XM ? {
        juros: glob.XM.juros?.v ?? null,
        ciclo: glob.XM.ciclo?.fase ?? null,
        inflacao_12m: glob.XM.infl?.v ?? null,
        desemprego: glob.XM.des?.v ?? null,
        pib: glob.XM.pib?.v ?? null,
        divida_pib: glob.XM.divida?.v ?? null,
        juro_real: glob.XM.juroReal?.v ?? null,
      } : null,
    }),
  };

  let atualizados = 0;
  for (const [k, v] of Object.entries(candidatos)) {
    if (v) { indicadores[k] = v; atualizados++; }
  }

  const payload = {
    versao: VERSAO,
    gerado_em: new Date().toISOString(),
    fontes: [
      'Federal Reserve Bank of St. Louis (FRED · 10 anos)',
      'European Central Bank Data Portal (HICP + Deposit Facility Rate · 10 anos)',
      'BIS / Eurostat / OCDE / FMI (macro-global.json)',
      'TradingView Economic Calendar (ISM e Tankan · 5 anos)',
    ],
    total_indicadores: Object.keys(indicadores).length,
    indicadores,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  console.log(`[dossie-macro-10] OK · ${atualizados}/10 indicadores atualizados (${Object.keys(indicadores).length} no arquivo)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((err) => {
    console.error('[dossie-macro-10] ERRO:', err?.message || err);
    process.exit(1);
  });
}
