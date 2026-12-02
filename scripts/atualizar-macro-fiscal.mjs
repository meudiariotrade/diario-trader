#!/usr/bin/env node
/* v914 — Coleta oficial de indicadores fiscais, dívida pública e macro global para dados-publicos/macro-fiscal.json.
   Fontes 100% públicas e gratuitas:
   - Banco Central do Brasil (API SGS): Selic (432), IPCA 12m (13522), Dívida Bruta/PIB (13762), Dívida Líquida/PIB (4513), Reservas (3546).
   - Yahoo Finance: Treasury 10Y (^TNX) e DXY (DX-Y.NYB).
   Zero Supabase, zero chave paga. */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/macro-fiscal.json');

async function bcbUlt(serie, n = 2) {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/${n}?formato=json`;
  const r = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'DiarioTrader/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`BCB ${serie} HTTP ${r.status}`);
  const arr = await r.json();
  if (!Array.isArray(arr) || !arr.length) return null;
  if (n === 2) {
    const ult = arr[arr.length - 1];
    const ant = arr.length > 1 ? arr[arr.length - 2] : null;
    const v = Number(String(ult.valor || '').replace(',', '.'));
    const vAnt = ant ? Number(String(ant.valor || '').replace(',', '.')) : null;
    if (!Number.isFinite(v)) return null;
    return { valor: v, anterior: Number.isFinite(vAnt) ? vAnt : null, data: String(ult.data || '') };
  }
  return arr.map((x) => ({ valor: Number(String(x.valor || '').replace(',', '.')), data: String(x.data || '') })).filter((x) => Number.isFinite(x.valor));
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

async function main() {
  let prev = {};
  try { if (fs.existsSync(OUT)) prev = JSON.parse(fs.readFileSync(OUT, 'utf8')) || {}; } catch {}
  const pb = prev.brasil || {};

  const [selic, ipca12, ipcaMes, pnad, ibcBr, igpm12, ptax, divBruta, divLiq, reservas, ntnbReal, tnx, dxy] = await Promise.all([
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
  ]);

  const selicF = selic || pb.selic_meta || null;
  const ipca12F = ipca12 || pb.ipca_12m || null;
  const juroReal =
    selicF?.valor != null && ipca12F?.valor != null
      ? +(((1 + selicF.valor / 100) / (1 + ipca12F.valor / 100) - 1) * 100).toFixed(2)
      : pb.juro_real_expost ?? null;

  const payload = {
    versao: 2,
    gerado_em: new Date().toISOString(),
    fonte: 'Banco Central do Brasil (SGS oficial) · Tesouro Direto (NTN-B) · Yahoo Finance (^TNX / DXY) · Referência FMI (WEO)',
    brasil: {
      selic_meta: selicF,
      ipca_12m: ipca12F,
      ipca_mes: ipcaMes || pb.ipca_mes || null,
      desemprego_pnad: pnad || pb.desemprego_pnad || null,
      ibc_br_12m: ibcBr || pb.ibc_br_12m || null,
      igpm_12m: igpm12 || pb.igpm_12m || null,
      dolar_ptax: ptax || pb.dolar_ptax || null,
      ntnb_real: ntnbReal || pb.ntnb_real || null,
      juro_real_expost: juroReal,
      divida_bruta_pib: divBruta || pb.divida_bruta_pib || null,
      divida_liquida_pib: divLiq || pb.divida_liquida_pib || null,
      reservas_usd_bi: reservas ? { valor: +(reservas.valor / 1000).toFixed(1), data: reservas.data } : (pb.reservas_usd_bi || null),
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
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log('Macro-fiscal atualizado:', JSON.stringify({
    selic: payload.brasil.selic_meta?.valor,
    ipca12: payload.brasil.ipca_12m?.valor,
    ipcaMes: payload.brasil.ipca_mes?.valor,
    pnad: payload.brasil.desemprego_pnad?.valor,
    ibcBr: payload.brasil.ibc_br_12m?.valor,
    igpm12: payload.brasil.igpm_12m?.valor,
    ptax: payload.brasil.dolar_ptax?.valor,
    divLiq: payload.brasil.divida_liquida_pib?.valor,
  }));
}

main().catch((err) => {
  console.error('Erro ao atualizar macro-fiscal:', err?.message || err);
  process.exit(1);
});
