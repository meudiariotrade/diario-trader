#!/usr/bin/env node
/* v914 — Coleta oficial de indicadores fiscais, dívida pública e macro global para dados-publicos/macro-fiscal.json.
   Fontes 100% públicas e gratuitas:
   - Banco Central do Brasil (API SGS): Selic (432), IPCA 12m (13522), Dívida Bruta/PIB (13762), Dívida Líquida/PIB (4513), Reservas (3546).
   - Yahoo Finance: Treasury 10Y (^TNX) e DXY (DX-Y.NYB).
   Zero Supabase, zero chave paga. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const Taxas = createRequire(import.meta.url)('../src/shared/taxas-registro-v1699.js');
/** v1699: a API do Tesouro Direto recusa o GitHub; vale o arquivo diário do Tesouro Transparente, pelo registro de taxas. */
function ntnbDoArquivo() {
  try { const t = Taxas.ler({ ntnb: JSON.parse(fs.readFileSync(path.resolve('dados-publicos/ntnb-tesouro.json'), 'utf8')) }).ntnb; return t.v != null ? { valor: t.v, data: t.data, titulo: t.fonte } : null; } catch { return null; }
}

const OUT = path.resolve('dados-publicos/macro-fiscal.json');

export function parseBrDateIso(d) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(d || '').trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '').trim()) ? String(d).trim() : null);
}

export function calcularJuroRealFisher(nominalPct, inflacaoPct) {
  if (nominalPct === null || nominalPct === undefined || nominalPct === '' || inflacaoPct === null || inflacaoPct === undefined || inflacaoPct === '') return null;
  const i = Number(nominalPct), pi = Number(inflacaoPct);
  if (!Number.isFinite(i) || !Number.isFinite(pi) || (1 + pi / 100) <= 0) return null;
  return +((((1 + i / 100) / (1 + pi / 100)) - 1) * 100).toFixed(2);
}

export function normalizarSerieBcb(arr, opts = {}) {
  if (!Array.isArray(arr) || !arr.length) return null;
  const hojeIso = opts.hojeIso || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const parsed = arr
    .map((x) => {
      const iso = parseBrDateIso(x?.data);
      const valor = Number(String(x?.valor ?? '').replace(',', '.'));
      return (iso && Number.isFinite(valor)) ? { valor, data: String(x.data || iso), iso } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.iso.localeCompare(b.iso));
  if (!parsed.length) return null;

  let vigentes = parsed;
  let vigenteAte = null;
  if (opts.filtrarFuturo) {
    const futuras = parsed.filter((x) => x.iso > hojeIso);
    if (futuras.length) vigenteAte = futuras[futuras.length - 1].data;
    const correntes = parsed.filter((x) => x.iso <= hojeIso);
    if (correntes.length) vigentes = correntes;
  }

  if (opts.lista) {
    return vigentes.map(({ valor, data }) => ({ valor, data }));
  }
  const ult = vigentes[vigentes.length - 1];
  const ant = vigentes.length > 1 ? vigentes[vigentes.length - 2] : null;
  const out = { valor: ult.valor, anterior: ant ? ant.valor : null, data: ult.data };
  if (vigenteAte) out.vigente_ate = vigenteAte;
  return out;
}

// v1648: Selic meta (SGS 432) é diária e já vem preenchida até a véspera do próximo Copom. "ultimos/30" trazia só
// linhas futuras (data errada e "anterior" = linha do dia anterior, sempre igual). Agora: ~400 dias até hoje,
// só linhas ≤ hoje, e "anterior" = valor antes da última MUDANÇA da meta.
export function selicMetaDeSerie(arr, opts = {}) {
  const hojeIso = opts.hojeIso || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const lista = normalizarSerieBcb(arr, { lista: true, filtrarFuturo: false });
  if (!lista) return null;
  const pts = lista.map((x) => ({ ...x, iso: parseBrDateIso(x.data) })).filter((x) => x.iso && x.iso <= hojeIso);
  if (!pts.length) return null;
  const ult = pts[pts.length - 1];
  let i = pts.length - 1;
  while (i > 0 && pts[i - 1].valor === ult.valor) i--;
  const out = { valor: ult.valor, anterior: i > 0 ? pts[i - 1].valor : null, data: ult.data };
  if (i > 0) out.mudou_em = pts[i].data; // primeiro dia da meta atual
  const futuro = (Array.isArray(opts.futuro) ? opts.futuro : []).map((x) => parseBrDateIso(x?.data) && { data: String(x.data), iso: parseBrDateIso(x.data) }).filter((x) => x && x.iso > hojeIso).sort((a, b) => a.iso.localeCompare(b.iso));
  if (futuro.length) out.vigente_ate = futuro[futuro.length - 1].data;
  return out;
}

const isoParaBr = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const nfBR = (v, c) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }); // v1805: títulos dos alertas com vírgula decimal

async function bcbSelicMeta() {
  const hojeIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const ini = new Date(Date.parse(hojeIso + 'T12:00:00Z') - 400 * 86400000).toISOString().slice(0, 10);
  const pega = (u) => fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1.0' }, signal: AbortSignal.timeout(15000) })
    .then((r) => { if (!r.ok) throw new Error(`BCB 432 HTTP ${r.status}`); return r.json(); });
  const base = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados';
  const [hist, fut] = await Promise.all([
    pega(`${base}?formato=json&dataInicial=${encodeURIComponent(isoParaBr(ini))}&dataFinal=${encodeURIComponent(isoParaBr(hojeIso))}`),
    pega(`${base}/ultimos/1?formato=json`).catch(() => []), // só para vigente_ate (véspera do próximo Copom)
  ]);
  return selicMetaDeSerie(hist, { hojeIso, futuro: fut });
}

async function bcbUlt(serie, n = 2, opts = {}) {
  if (serie === 432 && n <= 2) return bcbSelicMeta(); // v1648
  const fetchN = n;
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/${fetchN}?formato=json`;
  const r = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`BCB ${serie} HTTP ${r.status}`);
  const arr = await r.json();
  return normalizarSerieBcb(arr, {
    lista: n > 2,
    filtrarFuturo: serie === 432 || Boolean(opts.filtrarFuturo),
    hojeIso: opts.hojeIso
  });
}

async function bcbComp12m(serie) {
  const arr = await bcbUlt(serie, 13);
  if (!Array.isArray(arr) || arr.length < 12) return null;
  const calc = (slice) => +((slice.reduce((acc, x) => acc * (1 + x.valor / 100), 1) - 1) * 100).toFixed(2);
  const ult12 = arr.slice(-12);
  const ant12 = arr.length >= 13 ? arr.slice(-13, -1) : null;
  return { valor: calc(ult12), anterior: ant12 ? calc(ant12) : null, data: ult12[ult12.length - 1].data };
}

async function bcbYoY(serie) {
  const arr = await bcbUlt(serie, 14);
  if (!Array.isArray(arr) || arr.length < 13) return null;
  const n = arr.length;
  const cur = arr[n - 1], cur12 = arr[n - 13];
  const prev = n >= 14 ? arr[n - 2] : null, prev12 = n >= 14 ? arr[n - 14] : null;
  if (!(cur12.valor > 0)) return null;
  const val = +(((cur.valor / cur12.valor) - 1) * 100).toFixed(2);
  const ant = prev && prev12 && prev12.valor > 0 ? +(((prev.valor / prev12.valor) - 1) * 100).toFixed(2) : null;
  return { valor: val, anterior: ant, data: cur.data };
}

/** v1648: mês (AAAA-MM) do último ponto de cdi_mensal quando ele ainda não fechou; senão null. */
export function cdiMesParcial(cdiMensal, mesHojeIso) {
  const ult = Array.isArray(cdiMensal) && cdiMensal.length ? cdiMensal[cdiMensal.length - 1] : null;
  return ult && String(ult[0]) >= String(mesHojeIso) ? String(ult[0]) : null;
}

async function yahooUlt(sym) {
  for (const h of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`https://${h}/v8/finance/chart/${encodeURIComponent(sym)}?range=5d&interval=1d`, {
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const meta = j?.chart?.result?.[0]?.meta;
      const px = Number(meta?.regularMarketPrice);
      const prev = Number(meta?.chartPreviousClose);
      if (Number.isFinite(px) && px > 0) {
        return {
          valor: +px.toFixed(2),
          var_pct: Number.isFinite(prev) && prev > 0 ? +((px / prev - 1) * 100).toFixed(2) : null,
        };
      }
    } catch {}
  }
  return null;
}

async function tesouroNtnbReal() {
  try {
    const r = await fetch('https://www.tesourodireto.com.br/json/br/com/b3/tesourodireto/service/api/treasurybondsinfo.json', {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const list = j?.response?.TrsrBdTradgList || [];
    const ipcas = list
      .map((x) => x?.TrsrBd)
      .filter((b) => b && /IPCA\+/i.test(b.nm || '') && Number(b.anulInvstmtRate) > 0)
      .sort((a, b) => String(a.mtrtyDt || '').localeCompare(String(b.mtrtyDt || '')));
    if (!ipcas.length) return null;
    const alvo = ipcas[Math.floor(ipcas.length / 2)] || ipcas[0];
    return {
      valor: +Number(alvo.anulInvstmtRate).toFixed(2),
      titulo: String(alvo.nm || 'Tesouro IPCA+'),
      data: new Date().toLocaleDateString('pt-BR'),
    };
  } catch {
    return null;
  }
}

async function fredSerie(id, dias = 370) {
  try {
    const ini = new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);
    const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${ini}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'DiarioTrader/1221', Accept: 'text/csv,text/plain,*/*' },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return null;
    const txt = await r.text();
    const pts = [];
    for (const line of txt.split(/\r?\n/).slice(1)) {
      const [d, vRaw] = line.split(',');
      if (!d || !vRaw || vRaw === '.') continue;
      const v = Number(vRaw);
      if (Number.isFinite(v)) pts.push([d.trim(), +v.toFixed(4)]);
    }
    if (!pts.length) return null;
    const ult = pts[pts.length - 1];
    const ant = pts.length > 1 ? pts[pts.length - 2] : null;
    // Compacta para no máximo ~90 pontos mantendo o último valor exato
    const step = pts.length > 95 ? Math.ceil(pts.length / 90) : 1;
    const hist = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    return { valor: ult[1], anterior: ant ? ant[1] : null, data: ult[0], hist };
  } catch {
    return null;
  }
}

async function bcbFocus() {
  try {
    const anoAtual = new Date().getFullYear();
    const q = async (ind) => {
      const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=Indicador%20eq%20'${encodeURIComponent(ind)}'%20and%20DataReferencia%20eq%20'${anoAtual}'&$orderby=Data%20desc&$top=10&$format=json`;
      const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1221' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return null;
      const j = await r.json();
      const rows = (j?.value || []).filter((x) => Number(x?.Mediana) > 0);
      if (!rows.length) return null;
      const ult = rows[0], ant = rows[rows.length - 1];
      return {
        valor: +Number(ult.Mediana).toFixed(2),
        anterior: ant && ant !== ult ? +Number(ant.Mediana).toFixed(2) : null,
        data: String(ult.Data || '').slice(0, 10),
        ref: String(anoAtual),
      };
    };
    const [ipca, selic] = await Promise.all([q('IPCA'), q('Selic')]);
    if (!ipca && !selic) return null;
    return { ipca, selic };
  } catch {
    return null;
  }
}

export async function coletarFocusIpca12m() {
  try {
    const url = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoInflacao12Meses?$filter=Indicador%20eq%20'IPCA'%20and%20Suavizada%20eq%20'S'%20and%20baseCalculo%20eq%200&$orderby=Data%20desc&$top=3&$format=json";
    const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1.0' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const j = await r.json();
    const row = Array.isArray(j?.value) ? j.value[0] : null;
    if (!row || !Number.isFinite(Number(row.Mediana))) return null;
    return { valor: +Number(row.Mediana).toFixed(2), data: String(row.Data || '').slice(0, 10), horizonte: '12m_suavizada', fonte: 'BCB Olinda (ExpectativasMercadoInflacao12Meses)' };
  } catch {
    return null;
  }
}

async function bcbFluxoCambial() {
  // BCB SGS 22704 = Fluxo cambial total (US$ milhões, mensal/semanal)
  for (const s of [22704, 22707]) {
    const arr = await bcbUlt(s, 13).catch(() => null);
    if (Array.isArray(arr) && arr.length) {
      const ult = arr[arr.length - 1];
      const ant = arr.length > 1 ? arr[arr.length - 2] : null;
      const hist = arr.map((x) => [x.data, +(x.valor / 1000).toFixed(2)]);
      return {
        serie: s,
        valor: +(ult.valor / 1000).toFixed(2),
        anterior: ant ? +(ant.valor / 1000).toFixed(2) : null,
        data: ult.data,
        hist,
      };
    }
  }
  return null;
}

function montarLiquidez(raw, prevLiq = {}) {
  const { rpontsyd, rrpontsyd, sofr, iorb, hyOas, t10y2y, tga, fluxoBr, focusBr } = raw;
  const pick = (cur, key) => cur || prevLiq?.itens?.[key] || null;

  // Spread SOFR - IORB em bps (1% = 100 bps)
  let sofrSpread = null;
  if (sofr?.valor != null && iorb?.valor != null) {
    const mapIorb = new Map((iorb.hist || []).map(([d, v]) => [d, v]));
    let lastIorb = iorb.valor;
    const hist = (sofr.hist || []).map(([d, v]) => {
      if (mapIorb.has(d)) lastIorb = mapIorb.get(d);
      return [d, +((v - lastIorb) * 100).toFixed(1)];
    });
    const valBps = +((sofr.valor - iorb.valor) * 100).toFixed(1);
    const antBps = sofr.anterior != null && iorb.anterior != null ? +((sofr.anterior - iorb.anterior) * 100).toFixed(1) : null;
    sofrSpread = { valor: valBps, anterior: antBps, data: sofr.data, sofr: sofr.valor, iorb: iorb.valor, hist };
  }

  // TGA (WTREGEN vem em US$ milhões -> converter para US$ bilhões)
  const tgaBi = tga
    ? {
        valor: +(tga.valor / 1000).toFixed(1),
        anterior: tga.anterior != null ? +(tga.anterior / 1000).toFixed(1) : null,
        data: tga.data,
        hist: (tga.hist || []).map(([d, v]) => [d, +(v / 1000).toFixed(1)]),
      }
    : null;

  const itens = {
    fed_repo: pick(rpontsyd, 'fed_repo'),
    fed_rrp: pick(rrpontsyd, 'fed_rrp'),
    sofr_iorb: pick(sofrSpread, 'sofr_iorb'),
    hy_oas: pick(hyOas, 'hy_oas'),
    us_10y2y: pick(t10y2y, 'us_10y2y'),
    us_tga: pick(tgaBi, 'us_tga'),
    br_fluxo_cambial: pick(fluxoBr, 'br_fluxo_cambial'),
    br_focus: pick(focusBr, 'br_focus'),
  };

  // Classificação determinística de alertas sistêmicos
  const alertas = [];
  const repoV = itens.fed_repo?.valor;
  if (repoV != null && repoV >= 5) {
    alertas.push({
      id: 'fed_repo',
      nivel: repoV >= 15 ? 'estresse' : 'atencao',
      titulo: `Fed Overnight Repo disparou para US$ ${nfBR(repoV, 1)} bi`,
      data: itens.fed_repo.data,
      detalhe: 'Injeção emergencial de liquidez do Fed nos bancos (SRF). Sinal de aperto de caixa em Wall Street — costuma aumentar volatilidade em S&P 500, Dólar, Ouro e Cripto.',
    });
  }
  const rrpV = itens.fed_rrp?.valor;
  if (rrpV != null && rrpV < 50) {
    alertas.push({
      id: 'fed_rrp',
      nivel: rrpV < 15 ? 'estresse' : 'atencao',
      titulo: `Reverse Repo do Fed secou para US$ ${nfBR(rrpV, 1)} bi`,
      data: itens.fed_rrp.data,
      detalhe: 'Colchão de liquidez ociosa nos EUA está baixo; qualquer emissão grande do Tesouro (TGA) ou aperto bancário bate direto nos ativos de risco.',
    });
  }
  const sprV = itens.sofr_iorb?.valor;
  if (sprV != null && sprV > 5) {
    alertas.push({
      id: 'sofr_iorb',
      nivel: sprV > 15 ? 'estresse' : 'atencao',
      titulo: `Spread SOFR − IORB em +${nfBR(sprV, 1)} bps`,
      data: itens.sofr_iorb.data,
      detalhe: 'Taxa overnight interbancária acima do juro pago pelo Fed — confirma escassez pontual de dólar no funding bancário.',
    });
  }
  const hyV = itens.hy_oas?.valor;
  if (hyV != null && hyV >= 4.5) {
    alertas.push({
      id: 'hy_oas',
      nivel: hyV >= 6 ? 'estresse' : 'atencao',
      titulo: `Crédito High Yield EUA (HY OAS) em ${nfBR(hyV, 2)}%`,
      data: itens.hy_oas.data,
      detalhe: 'Abertura relevante de spreads de crédito corporativo — historicamente precede aversão a risco forte em ações globais.',
    });
  }
  const cV = itens.us_10y2y?.valor;
  if (cV != null && cV < 0) {
    alertas.push({
      id: 'us_10y2y',
      nivel: 'atencao',
      titulo: `Curva de Juros EUA (10Y − 2Y) invertida em ${nfBR(cV, 2)}%`,
      data: itens.us_10y2y.data,
      detalhe: 'Juro curto acima do longo nos EUA — sinal clássico de política monetária restritiva e alerta cíclico.',
    });
  }
  const fxV = itens.br_fluxo_cambial?.valor;
  if (fxV != null && fxV <= -4) {
    alertas.push({
      id: 'br_fluxo_cambial',
      nivel: fxV <= -8 ? 'estresse' : 'atencao',
      titulo: `Saída forte de dólares no Brasil (US$ ${nfBR(fxV, 2)} bi)`,
      data: itens.br_fluxo_cambial.data,
      detalhe: 'Fluxo cambial contratado (BCB) negativo forte — pressiona Dólar (WDO) para cima e pesa sobre ativos domésticos.',
    });
  }

  const nivelGeral = alertas.some((a) => a.nivel === 'estresse')
    ? 'estresse'
    : alertas.length
      ? 'atencao'
      : 'normal';

  return {
    atualizado_em: new Date().toISOString(),
    nivel_geral: nivelGeral,
    alertas,
    itens,
  };
}

async function main() {
  let prev = {};
  try { if (fs.existsSync(OUT)) prev = JSON.parse(fs.readFileSync(OUT, 'utf8')) || {}; } catch {}
  const pb = prev.brasil || {};

  const [
    selic, ipca12, ipcaMes, pnad, ibcBr, igpm12, ptax, divBruta, divLiq, reservas, ntnbReal, tnx, dxy,
    rpontsyd, rrpontsyd, sofr, iorb, hyOas, t10y2y, tga, fluxoBr, focusBr, focusIpca12m,
  ] = await Promise.all([
    bcbUlt(432).catch(() => null),
    bcbUlt(13522).catch(() => null),
    bcbUlt(433).catch(() => null),
    bcbUlt(24369).catch(() => null),
    bcbYoY(24363).catch(() => null),
    bcbComp12m(189).catch(() => null),
    bcbUlt(1).catch(() => null),
    bcbUlt(13762).catch(() => null),
    bcbUlt(4513).catch(() => null),
    bcbUlt(3546).catch(() => null),
    tesouroNtnbReal().catch(() => null),
    yahooUlt('^TNX').catch(() => null),
    yahooUlt('DX-Y.NYB').catch(() => null),
    fredSerie('RPONTSYD', 370),
    fredSerie('RRPONTSYD', 370),
    fredSerie('SOFR', 180),
    fredSerie('IORB', 180),
    fredSerie('BAMLH0A0HYM2', 370),
    fredSerie('T10Y2Y', 370),
    fredSerie('WTREGEN', 370),
    bcbFluxoCambial(),
    bcbFocus(),
    coletarFocusIpca12m(),
  ]);

  const hojeBr = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const cdiMensalRaw = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados?formato=json&dataInicial=01/01/2020&dataFinal=${encodeURIComponent(hojeBr)}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1.0' },
    signal: AbortSignal.timeout(15000),
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const cdiMensal = Array.isArray(cdiMensalRaw) && cdiMensalRaw.length
    ? cdiMensalRaw
        .map((x) => {
          const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(x.data || ''));
          const v = Number(String(x.valor || '').replace(',', '.'));
          return m && Number.isFinite(v) ? [`${m[3]}-${m[2]}`, +v.toFixed(4)] : null;
        })
        .filter(Boolean)
        .sort((a, b) => a[0].localeCompare(b[0]))
    : (pb.cdi_mensal || []);
  // v1648: o mês corrente da SGS 4391 é parcial (CDI acumulado até hoje). O ponto fica (é o acumulado até agora),
  // mas cdi_mensal_parcial diz qual mês é, para quem acumula 12 meses fechados pular esse ponto.
  const mesHojeBr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
  const cdiMensalParcial = cdiMesParcial(cdiMensal, mesHojeBr);

  const selicF = selic || pb.selic_meta || null;
  const ipca12F = ipca12 || pb.ipca_12m || null;
  const juroReal = calcularJuroRealFisher(selicF?.valor, ipca12F?.valor) ?? pb.juro_real_expost ?? null;
  const juroRealExAnteVal = calcularJuroRealFisher(selicF?.valor, focusIpca12m?.valor);
  const juroRealExAnte = juroRealExAnteVal != null
    ? { disponivel: true, valor: juroRealExAnteVal, expectativa_ipca_12m: focusIpca12m.valor, data_expectativa: focusIpca12m.data, horizonte: '12m_suavizada', metodologia: 'fisher_exante_v2', fonte: focusIpca12m.fonte }
    : { disponivel: false, valor: null, motivo: 'expectativa_12m_indisponivel', metodologia: 'fisher_exante_v2' };

  const liquidez_sistemica = montarLiquidez(
    { rpontsyd, rrpontsyd, sofr, iorb, hyOas, t10y2y, tga, fluxoBr, focusBr },
    prev.liquidez_sistemica || {},
  );

  const payload = {
    versao: 2,
    gerado_em: new Date().toISOString(),
    fonte: 'Banco Central do Brasil (SGS/Olinda oficial) · FRED / Federal Reserve · Tesouro Direto · Yahoo Finance',
    brasil: {
      selic_meta: selicF,
      ipca_12m: ipca12F,
      ipca_mes: ipcaMes || pb.ipca_mes || null,
      desemprego_pnad: pnad || pb.desemprego_pnad || null,
      ibc_br_12m: ibcBr || pb.ibc_br_12m || null,
      igpm_12m: igpm12 || pb.igpm_12m || null,
      dolar_ptax: ptax || pb.dolar_ptax || null,
      ntnb_real: ntnbDoArquivo() || ntnbReal || null,
      juro_real_expost: juroReal,
      juro_real_metodologia: 'fisher_expost_v2',
      juro_real_exante: juroRealExAnte,
      focus_ipca_12m: focusIpca12m || null,
      divida_bruta_pib: divBruta || pb.divida_bruta_pib || null,
      divida_liquida_pib: divLiq || pb.divida_liquida_pib || null,
      reservas_usd_bi: reservas ? { valor: +(reservas.valor / 1000).toFixed(1), data: reservas.data } : (pb.reservas_usd_bi || null),
      cdi_mensal: cdiMensal,
      cdi_mensal_parcial: cdiMensalParcial, // v1648: 'AAAA-MM' do mês ainda aberto (ou null)
    },
    mundo: {
      us_10y: tnx || prev.mundo?.us_10y || null,
      dxy: dxy || prev.mundo?.dxy || null,
      divida_pib_ref: [
        { pais: 'EUA', pct: 122, fonte: 'FMI / US Treasury' },
        { pais: 'Japão', pct: 250, fonte: 'FMI WEO' },
        { pais: 'Zona do Euro', pct: 88, fonte: 'Eurostat / FMI' },
        { pais: 'China (governo geral)', pct: 88, fonte: 'FMI WEO' },
      ],
    },
    liquidez_sistemica,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log('Macro-fiscal + Liquidez Sistêmica atualizado:', JSON.stringify({
    selic: payload.brasil.selic_meta?.valor,
    fed_repo: liquidez_sistemica.itens.fed_repo?.valor,
    fed_rrp: liquidez_sistemica.itens.fed_rrp?.valor,
    sofr_iorb_bps: liquidez_sistemica.itens.sofr_iorb?.valor,
    hy_oas: liquidez_sistemica.itens.hy_oas?.valor,
    us_10y2y: liquidez_sistemica.itens.us_10y2y?.valor,
    us_tga_bi: liquidez_sistemica.itens.us_tga?.valor,
    br_fluxo_bi: liquidez_sistemica.itens.br_fluxo_cambial?.valor,
    br_focus_ipca: liquidez_sistemica.itens.br_focus?.ipca?.valor,
    nivel_geral: liquidez_sistemica.nivel_geral,
    alertas: liquidez_sistemica.alertas.length,
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('Erro ao atualizar macro-fiscal:', err?.message || err);
    process.exit(1);
  });
}
