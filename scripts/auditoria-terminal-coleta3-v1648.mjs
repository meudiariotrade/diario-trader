// v1648 — 3ª rodada: fontes oficiais no lugar das que recusaram (FRED → BLS/Fed; Yahoo → B3; FINRA com filtro certo; BIS; ajustes B3).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const OUT = process.argv[2] || 'auditoria-terminal';
mkdirSync(OUT, { recursive: true });
const W = 'https://diario-trader.lucianosilva43567.workers.dev';
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', Accept: '*/*' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const alvos = [];
const add = (nome, url, extra = {}) => alvos.push({ nome, url, ...extra });
const J = { 'Content-Type': 'application/json' };
add('bls-lote', 'https://api.bls.gov/publicAPI/v2/timeseries/data/', { method: 'POST', headers: J, body: JSON.stringify({ seriesid: ['CUSR0000SA0', 'CUSR0000SA0L1E', 'LNS14000000', 'CES0000000001'], startyear: '2024', endyear: '2026' }) });
add('fed-openmarket', 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm');
add('fed-h15', 'https://www.federalreserve.gov/releases/h15/');
add('b3-ajustes-18122026', 'https://www2.bmf.com.br/pages/portal/bmfbovespa/lumis/lum-ajustes-do-pregao-ptBR.asp', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'dData1=18%2F12%2F2026' });
add('b3-ajustes-get', 'https://www2.bmf.com.br/pages/portal/bmfbovespa/lumis/lum-ajustes-do-pregao-ptBR.asp?dData1=18/12/2026');
for (const [tipo, f] of [['EQUAL', 'symbolCode'], ['EQUAL', 'issueSymbolIdentifier']]) add(`finra-${f}`, 'https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest', { method: 'POST', headers: { ...J, Accept: 'application/json' }, body: JSON.stringify({ limit: 3, compareFilters: [{ compareType: tipo, fieldName: f, fieldValue: 'AAPL' }], sortFields: ['-settlementDate'] }) });
add('fundamentus-fii', 'https://www.fundamentus.com.br/fii_resultado.php');
for (const pg of [5, 6, 7, 8]) add(`b3-proventos-ITAUUNIBANCO-p${pg}`, `https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedCashDividends/${b64({ language: 'pt-br', pageNumber: pg, pageSize: 120, tradingName: 'ITAUUNIBANCO' })}`);
add('bis-cbpol-v1', 'https://stats.bis.org/api/v1/data/WS_CBPOL/M.US+BR+AR+JP+MX+CL+GB+XM+CN+IN+TR+ZA+RU+CA+AU/all?startPeriod=2025-06&format=csv');
add('bis-cbpol-v2', 'https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/M.US+BR+AR+JP+MX+CL+GB+XM+CN+IN+TR+ZA+RU+CA+AU?startPeriod=2025-06&format=csv');
for (const a of ['VALE3', 'ITUB4', 'WEGE3', 'BBAS3', 'SANB11', 'ABEV3']) add(`app-candles-${a}`, `${W}/v1/candles?ativo=${a}&intervalo=1d`);
for (const s of ['^spx', 'usdbrl', 'gc.f', 'cb.f', 'btcusd', '^nkx', '^ukx']) add(`stooq-${s}`, `https://stooq.com/q/d/l/?s=${encodeURIComponent(s)}&i=d`);
for (const a of ['SPX', 'USDBRL', 'OURO', 'BRENT', 'BTC', 'N225', 'UKX']) add(`app-candles2-${a}`, `${W}/v1/candles?ativo=${a}&intervalo=1d`);
add('app-macro-adr', `${W}/v1/macro?modo=cotacoes&aba=adr`);
const res = [];
for (const a of alvos) {
  const t0 = Date.now();
  try {
    const r = await fetch(a.url, { method: a.method || 'GET', headers: { ...UA, ...(a.headers || {}) }, body: a.body, signal: AbortSignal.timeout(60000) });
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = /^\s*[[{]/.test(buf.subarray(0, 20).toString()) ? 'json' : 'txt';
    writeFileSync(join(OUT, `${a.nome.replace(/[^\w.=-]+/g, '_')}.${ext}`), buf);
    res.push({ nome: a.nome, status: r.status, bytes: buf.length, ms: Date.now() - t0 });
  } catch (e) { res.push({ nome: a.nome, status: 0, erro: String(e?.message || e), ms: Date.now() - t0 }); }
  await espera(700);
}
writeFileSync(join(OUT, '_indice3.json'), JSON.stringify({ coletadoEm: new Date().toISOString(), itens: res }, null, 1));
for (const f of res.filter((x) => x.status !== 200)) console.log('FALHOU', f.nome, f.status, f.erro || '');
