#!/usr/bin/env node
/* v1366 — Coleta oficial do Boletim Focus IPCA (3 anos) via BCB Olinda para dados-publicos/focus-ipca.json.
   Roda no GitHub Actions (zero Supabase, sem bloqueio de IP Cloudflare/CORS Safari). */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('dados-publicos/focus-ipca.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';

async function coletarAno(ano, desde) {
  const filtro = `Indicador eq 'IPCA' and DataReferencia eq '${ano}' and baseCalculo eq 0 and Data ge '${desde}'`;
  const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=200&$filter=${encodeURIComponent(filtro)}&$orderby=${encodeURIComponent('Data asc')}&$select=Data,DataReferencia,Mediana&$format=json`;
  const r = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`BCB Olinda IPCA ${ano}: HTTP ${r.status}`);
  const j = await r.json();
  return (j?.value || [])
    .filter((x) => x.Data && Number.isFinite(Number(x.Mediana)))
    .map((x) => ({ d: String(x.Data).slice(0, 10), v: Number(x.Mediana) }));
}

async function main() {
  const a0 = new Date().getUTCFullYear();
  const desde = new Date(Date.now() - 190 * 86400e3).toISOString().slice(0, 10);
  const series = {};
  for (const ano of [a0, a0 + 1, a0 + 2]) {
    try {
      const arr = await coletarAno(ano, desde);
      if (arr.length) series[String(ano)] = arr;
    } catch (e) {
      console.warn(`[focus-ipca] falha ${ano}:`, e.message);
    }
  }
  const anosOk = Object.keys(series).filter((k) => series[k].length >= 2);
  if (!anosOk.length) {
    throw new Error('Nenhuma série do Focus IPCA retornada pelo BCB Olinda');
  }
  const payload = {
    ok: true,
    fonte: 'BCB Olinda — Expectativas de Mercado (Focus)',
    gerado: new Date().toISOString(),
    series,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload));
  console.log(`Focus IPCA salvo em ${OUT}: anos=${anosOk.join(', ')} (${anosOk.map((k) => `${k}:${series[k].length}`).join(' ')})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
