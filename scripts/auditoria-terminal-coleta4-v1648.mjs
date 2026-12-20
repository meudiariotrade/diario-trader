// v1648 — 4ª rodada: FINRA exige a data de liquidação (settlementDate) no filtro.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const OUT = process.argv[2] || 'auditoria-terminal';
mkdirSync(OUT, { recursive: true });
const res = [];
for (const tk of ['AAPL', 'MSFT', 'TSLA', 'NVDA']) {
  try {
    const r = await fetch('https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ limit: 5, compareFilters: [{ compareType: 'EQUAL', fieldName: 'settlementDate', fieldValue: '2026-11-30' }, { compareType: 'EQUAL', fieldName: 'symbolCode', fieldValue: tk }] }), signal: AbortSignal.timeout(45000) });
    const t = await r.text(); writeFileSync(join(OUT, `finra-${tk}.json`), t); res.push({ tk, status: r.status });
  } catch (e) { res.push({ tk, status: 0, erro: String(e?.message || e) }); }
}
writeFileSync(join(OUT, '_indice4.json'), JSON.stringify({ coletadoEm: new Date().toISOString(), itens: res }, null, 1));
console.log(JSON.stringify(res));
