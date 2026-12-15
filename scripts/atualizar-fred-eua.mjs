#!/usr/bin/env node
/* v1381 — Coleta oficial das 12 séries macro dos EUA no FRED (St. Louis Fed) para dados-publicos/fred-eua.json.
 * Contorna bloqueio HTTP 520 do FRED em IPs da Cloudflare sem precisar de FRED_API_KEY nem Supabase. */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/fred-eua.json');
const SERIES = [
  'DFEDTARU',        // Juros do Fed (teto)
  'DFEDTARL',        // Juros do Fed (piso)
  'EFFR',            // Effective Federal Funds Rate
  'CPIAUCSL',        // Inflação CPI
  'CPILFESL',        // Núcleo do CPI
  'PCEPI',           // Inflação PCE cheio (v1551)
  'PCEPILFE',        // Núcleo do PCE
  'A191RL1Q225SBEA', // PIB (tri, anualizado)
  'UNRATE',          // Desemprego
  'PAYEMS',          // Payroll
  'CES0500000003',   // Salário médio por hora (v1551)
  'INDPRO',          // Produção industrial — proxy ISM Indústria (v1551)
  'RSAFS',           // Vendas no varejo — proxy atividade serviços/consumo (v1551)
  'DGS10',           // Treasury 10 anos
  'DGS2',            // Treasury 2 anos (curva US10Y x US02Y)
  'ICSA',            // Pedidos de seguro-desemprego
  'UMCSENT',         // Confiança do consumidor (Michigan)
];

function anosAtras(n) {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d.toISOString().slice(0, 10);
}

async function baixarSerie(id, cosd) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${cosd}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'DiarioTrader/1551', Accept: 'text/csv,text/plain,*/*' },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const txt = await r.text();
      const pts = [];
      for (const line of txt.split(/\r?\n/).slice(1)) {
        const [dt, raw] = line.split(',');
        if (!dt || !raw || raw === '.') continue;
        const v = Number(raw);
        if (/^\d{4}-\d{2}-\d{2}$/.test(dt.trim()) && Number.isFinite(v)) {
          pts.push([dt.trim(), +v.toFixed(4)]);
        }
      }
      if (pts.length) return pts;
    } catch (e) {
      if (attempt === 1) console.warn(`[fred-eua] falha ${id}: ${e?.message || e}`);
      else await new Promise((res) => setTimeout(res, 1200));
    }
  }
  return null;
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { series: {} };
  const cosd = anosAtras(10);
  const series = { ...(prev?.series || {}) };
  let ok = 0;

  for (const id of SERIES) {
    const pts = await baixarSerie(id, cosd);
    if (pts && pts.length) {
      series[id] = pts;
      ok++;
    }
  }

  if (!ok) {
    console.error('[fred-eua] Nenhuma série FRED coletada.');
    process.exit(1);
  }

  const payload = {
    versao: 'v1381',
    gerado_em: new Date().toISOString(),
    fonte: 'Federal Reserve Bank of St. Louis (FRED · fredgraph.csv)',
    series,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  console.log(`[fred-eua] OK · ${ok}/${SERIES.length} séries atualizadas (${Object.keys(series).length} no arquivo)`);
}

main().catch((err) => {
  console.error('[fred-eua] ERRO:', err?.message || err);
  process.exit(1);
});
