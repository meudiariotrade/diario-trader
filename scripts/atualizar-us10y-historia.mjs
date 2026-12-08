#!/usr/bin/env node
/* v1401 — Coleta oficial do FRED (GS10, CPIAUCSL, USREC, DGS10) desde 1965 para dados-publicos/us10y-historia.json.
 * Zero FRED_API_KEY e zero Supabase; executado em dias úteis pelo GitHub Actions. */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/us10y-historia.json');

async function baixarSerieCsv(id, cosd) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${cosd}&_=${Date.now()}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'DiarioTrader/1403', Accept: 'text/csv,text/plain,*/*', 'Cache-Control': 'no-cache' }, cache: 'no-store',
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

function fmtBr2(v) {
  return `${Number(v).toFixed(2).replace('.', ',')}%`;
}

function fmtMesAno(ym) {
  const [y, m] = String(ym || '').split('-');
  return m && y ? `${m}/${y}` : ym;
}

/** Detecta novos marcos macro 100% factuais (zero IA) a partir de 2026-01 usando só séries oficiais do FRED. */
function detectarMarcosAutomaticos({ pontos, recessoes, fedRaw }) {
  const candidatos = [];
  const corteYm = '2026-01';

  // 1) Nova recessão oficial NBER (USREC: 0 -> 1)
  for (const [rIni] of recessoes) {
    if (rIni >= corteYm) {
      candidatos.push({
        prio: 1, ym: rIni, serie: 'us10y',
        titulo: `Recessão NBER (${fmtMesAno(rIni)})`,
        detalhe: 'Início oficial · FRED USREC',
        fonte: 'FRED USREC',
      });
    }
  }

  // 2) Virada de ciclo de juros do Fed (DFEDTARU: alta após cortes ou corte após altas)
  if (Array.isArray(fedRaw) && fedRaw.length >= 2) {
    let dirAnt = 0; // 1 = subindo, -1 = cortando
    let valAnt = fedRaw[0][1];
    for (let i = 1; i < fedRaw.length; i++) {
      const [dt, val] = fedRaw[i];
      const diff = +(val - valAnt).toFixed(4);
      if (Math.abs(diff) >= 0.20) {
        const dir = diff > 0 ? 1 : -1;
        const ym = dt.slice(0, 7);
        if (dirAnt !== 0 && dir !== dirAnt && ym >= corteYm) {
          candidatos.push({
            prio: 2, ym, serie: 'us10y',
            titulo: dir > 0 ? `Fed volta a subir (${fmtBr2(val)})` : `Fed volta a cortar (${fmtBr2(val)})`,
            detalhe: `${fmtMesAno(ym)} · 1ª virada de ciclo`,
            fonte: 'FRED DFEDTARU',
          });
        }
        dirAnt = dir;
        valAnt = val;
      }
    }
  }

  // 3) Choque ou desaceleração relevante do CPI 12m (CPIAUCSL YoY)
  for (let i = 6; i < pontos.length; i++) {
    const [ym, , cpiCur] = pontos[i];
    const [, , cpi6m] = pontos[i - 6];
    const [, , cpiAnt] = pontos[i - 1];
    if (ym < corteYm || cpiCur == null) continue;
    if (cpiAnt != null && cpiAnt < 5.0 && cpiCur >= 5.0) {
      candidatos.push({
        prio: 3, ym, serie: 'cpi',
        titulo: `CPI rompe 5% (${fmtBr2(cpiCur)})`,
        detalhe: `${fmtMesAno(ym)} · FRED CPIAUCSL`,
        fonte: 'FRED CPIAUCSL',
      });
    } else if (cpi6m != null && cpiCur - cpi6m >= 1.5) {
      candidatos.push({
        prio: 3, ym, serie: 'cpi',
        titulo: `Aceleração CPI (${fmtBr2(cpiCur)})`,
        detalhe: `+${(cpiCur - cpi6m).toFixed(1).replace('.', ',')} p.p. em 6m (${fmtMesAno(ym)})`,
        fonte: 'FRED CPIAUCSL',
      });
    } else if (cpiAnt != null && cpiAnt >= 2.0 && cpiCur < 2.0) {
      candidatos.push({
        prio: 3, ym, serie: 'cpi',
        titulo: `CPI abaixo de 2% (${fmtBr2(cpiCur)})`,
        detalhe: `${fmtMesAno(ym)} · FRED CPIAUCSL`,
        fonte: 'FRED CPIAUCSL',
      });
    }
  }

  // 4) Rompimento de máxima de 15 anos (180 meses) do US 10Y
  for (let i = 180; i < pontos.length; i++) {
    const [ym, yVal] = pontos[i];
    if (ym < corteYm || yVal == null || yVal < 5.0) continue;
    let max15a = -Infinity;
    for (let j = i - 180; j < i; j++) {
      if (pontos[j][1] != null && pontos[j][1] > max15a) max15a = pontos[j][1];
    }
    if (yVal > max15a) {
      candidatos.push({
        prio: 4, ym, serie: 'us10y',
        titulo: `US 10Y máx. 15a (${fmtBr2(yVal)})`,
        detalhe: `${fmtMesAno(ym)} · acima de ${fmtBr2(max15a)}`,
        fonte: 'FRED GS10/DGS10',
      });
    }
  }

  // Deduplica mantendo os mais relevantes (prioridade + mais recente, mínimo 4 meses entre marcos, máx. 2)
  const ymMes = (ym) => { const [y, m] = ym.split('-').map(Number); return y * 12 + (m - 1); };
  const ord = candidatos.sort((a, b) => a.prio - b.prio || b.ym.localeCompare(a.ym));
  const escolhidos = [];
  for (const c of ord) {
    if (escolhidos.some((e) => Math.abs(ymMes(e.ym) - ymMes(c.ym)) < 4)) continue;
    escolhidos.push({ ym: c.ym, serie: c.serie, titulo: c.titulo, detalhe: c.detalhe, fonte: c.fonte });
    if (escolhidos.length >= 2) break;
  }
  return escolhidos.sort((a, b) => a.ym.localeCompare(b.ym));
}

async function main() {
  const gs10Raw = await baixarSerieCsv('GS10', '1964-01-01');
  const cpiRaw = await baixarSerieCsv('CPIAUCSL', '1964-01-01');
  const recRaw = await baixarSerieCsv('USREC', '1965-01-01');

  const d60 = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const dgs10Raw = await baixarSerieCsv('DGS10', d60);
  const fedRaw = await baixarSerieCsv('DFEDTARU', '2023-01-01');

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

  // v1403: Equação de Fisher (ex-post): ((1 + i) / (1 + π)) − 1
  const juroReal = latestCpiYoy != null ? +((((1 + us10yAtual / 100) / (1 + latestCpiYoy / 100)) - 1) * 100).toFixed(2) : null;
  const marcosAutomaticos = detectarMarcosAutomaticos({ pontos, recessoes, fedRaw });

  const payload = {
    versao: 2,
    gerado_em: new Date().toISOString(),
    fonte: 'Federal Reserve Bank of St. Louis (FRED: GS10, DGS10, CPIAUCSL, USREC, DFEDTARU · NBER)',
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
    marcos_automaticos: marcosAutomaticos,
    recessoes,
    pontos,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + '\n', 'utf8');
  console.log(`[us10y-historia] OK · ${pontos.length} meses (${payload.inicio}→${payload.fim}) · ${recessoes.length} recessões · ${marcosAutomaticos.length} marcos auto (${marcosAutomaticos.map((m) => m.titulo).join(' | ') || 'nenhum'}) · US10Y=${us10yAtual}% (${us10yData})`);
}

main().catch((err) => {
  console.error('[us10y-historia] ERRO:', err?.message || err);
  process.exit(1);
});
