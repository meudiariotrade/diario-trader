#!/usr/bin/env node
/* v1401 — Coleta oficial do FRED (GS10, CPIAUCSL, USREC, DGS10) desde 1965 para dados-publicos/us10y-historia.json.
 * Zero FRED_API_KEY e zero Supabase; executado em dias úteis pelo GitHub Actions. */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/us10y-historia.json');

async function baixarSerieCsv(id, cosd) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${cosd}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'DiarioTrader/1401', Accept: 'text/csv,text/plain,*/*' },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const txt = await r.text();
      const pts = [];
      for (const line of txt.split(/\r?\n/).slice(1)) {
        const [dt, raw] = line.split(',');
        if (!dt || !raw || raw.trim() === '.') continue;
        const v = Number(raw.trim());
        const dStr = dt.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(dStr) && Number.isFinite(v)) {
          pts.push([dStr, v]);
        }
      }
      if (pts.length) return pts;
    } catch (e) {
      if (attempt === 2) console.warn(`[us10y-historia] falha ${id}: ${e?.message || e}`);
      else await new Promise((res) => setTimeout(res, 1200 * (attempt + 1)));
    }
  }
  return null;
}

function addMonths(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return dt.toISOString().slice(0, 7);
}

async function main() {
  const gs10Raw = await baixarSerieCsv('GS10', '1964-01-01');
  const cpiRaw = await baixarSerieCsv('CPIAUCSL', '1964-01-01');
  const recRaw = await baixarSerieCsv('USREC', '1965-01-01');

  const d60 = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const dgs10Raw = await baixarSerieCsv('DGS10', d60);

  if (!gs10Raw || !cpiRaw || !recRaw) {
    if (fs.existsSync(OUT)) {
      console.warn('[us10y-historia] Falha parcial no FRED; preservando arquivo prévio.');
      return;
    }
    throw new Error('Falha ao baixar séries básicas GS10/CPIAUCSL/USREC do FRED.');
  }

  const cpiMap = new Map();
  for (const [d, v] of cpiRaw) {
    cpiMap.set(d.slice(0, 7), v);
  }

  const cpiYoyMap = new Map();
  let latestCpiYm = null;
  let latestCpiYoy = null;
  for (const [ym, cpiCur] of [...cpiMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (ym < '1965-01') continue;
    const prev12 = cpiMap.get(addMonths(ym, -12));
    if (prev12 && prev12 > 0) {
      const yoy = +(((cpiCur / prev12) - 1) * 100).toFixed(2);
      cpiYoyMap.set(ym, yoy);
      latestCpiYm = ym;
      latestCpiYoy = yoy;
    }
  }

  const gs10Map = new Map();
  for (const [d, v] of gs10Raw) {
    const ym = d.slice(0, 7);
    if (ym >= '1965-01') gs10Map.set(ym, +v.toFixed(2));
  }

  const pontos = [];
  for (const [ym, yieldVal] of [...gs10Map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const cpiVal = cpiYoyMap.has(ym) ? cpiYoyMap.get(ym) : null;
    pontos.push([ym, yieldVal, cpiVal]);
  }

  const ultGs10Ym = pontos.length ? pontos[pontos.length - 1][0] : '';
  let ultDgs10 = null;
  if (dgs10Raw && dgs10Raw.length) {
    const last = dgs10Raw[dgs10Raw.length - 1];
    ultDgs10 = { data: last[0], valor: +last[1].toFixed(2) };
    const ymDgs = last[0].slice(0, 7);
    if (ymDgs > ultGs10Ym) {
      pontos.push([ymDgs, ultDgs10.valor, cpiYoyMap.has(ymDgs) ? cpiYoyMap.get(ymDgs) : null]);
    }
  }

  // Agrupar intervalos contínuos de recessão USREC === 1
  const recessoes = [];
  let emRec = null;
  const recSorted = recRaw
    .map(([d, v]) => [d.slice(0, 7), v])
    .filter(([ym]) => ym >= '1965-01')
    .sort((a, b) => a[0].localeCompare(b[0]));

  for (const [ym, v] of recSorted) {
    if (v >= 0.5) {
      if (!emRec) emRec = [ym, ym];
      else emRec[1] = ym;
    } else if (emRec) {
      recessoes.push(emRec);
      emRec = null;
    }
  }
  if (emRec) recessoes.push(emRec);

  // Métricas em `atual`
  const us10yVals = pontos.map((p) => p[1]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const ultimoPonto = pontos[pontos.length - 1];
  const us10yAtual = ultDgs10 ? ultDgs10.valor : ultimoPonto[1];
  const us10yData = ultDgs10 ? ultDgs10.data : `${ultimoPonto[0]}-01`;
  const us10yFonte = ultDgs10 ? 'DGS10' : 'GS10';

  const mediaHistorica = +(us10yVals.reduce((acc, v) => acc + v, 0) / us10yVals.length).toFixed(2);
  const abaixoOuIgual = us10yVals.filter((v) => v <= us10yAtual).length;
  const percentilUs10y = Math.round((abaixoOuIgual / us10yVals.length) * 100);

  let pico = { data: pontos[0][0], valor: pontos[0][1] };
  let minimo = { data: pontos[0][0], valor: pontos[0][1] };
  for (const [ym, yVal] of pontos) {
    if (yVal > pico.valor) pico = { data: ym, valor: yVal };
    if (yVal < minimo.valor) minimo = { data: ym, valor: yVal };
  }

  const juroReal = latestCpiYoy != null ? +(us10yAtual - latestCpiYoy).toFixed(2) : null;

  const payload = {
    versao: 1,
    gerado_em: new Date().toISOString(),
    fonte: 'Federal Reserve Bank of St. Louis (FRED: GS10, DGS10, CPIAUCSL, USREC · NBER)',
    inicio: pontos[0]?.[0] || '1965-01',
    fim: ultimoPonto?.[0] || '',
    atual: {
      us10y: us10yAtual,
      us10y_data: us10yData,
      us10y_fonte: us10yFonte,
      cpi_yoy: latestCpiYoy,
      cpi_data: latestCpiYm,
      juro_real: juroReal,
      media_historica_us10y: mediaHistorica,
      percentil_us10y: percentilUs10y,
      pico_us10y: pico,
      minimo_us10y: minimo,
    },
    recessoes,
    pontos,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  console.log(`[us10y-historia] OK · ${pontos.length} meses (${payload.inicio}→${payload.fim}) · ${recessoes.length} recessões · US10Y=${us10yAtual}% (${us10yData}) · CPI=${latestCpiYoy}% (${latestCpiYm}) · Real=${juroReal}% · Percentil=${percentilUs10y}%`);
}

main().catch((err) => {
  console.error('[us10y-historia] ERRO:', err?.message || err);
  process.exit(1);
});
