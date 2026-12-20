// v1648 — 2ª rodada da coleta: fontes que limitam acesso (Yahoo, FRED, Tesouro EUA, BLS, B3) em fila, com pausa.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const OUT = process.argv[2] || 'auditoria-terminal';
mkdirSync(OUT, { recursive: true });
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', Accept: '*/*' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const alvos = [];
const add = (nome, url, extra = {}) => alvos.push({ nome, url, ...extra });
for (const s of ['DGS10', 'DGS2', 'CPIAUCSL', 'CPILFESL', 'UNRATE', 'DFEDTARU', 'DFEDTARL']) add(`fred2-${s}`, `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s}`, { t: 90000 });
add('treasury-2026', 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv');
add('bls-cpi', 'https://api.bls.gov/publicAPI/v2/timeseries/data/CUSR0000SA0');
for (const s of ['^BVSP', 'BRL=X', 'PETR4.SA', 'VALE3.SA', 'LTC-USD', 'LINK-USD', 'ZS=F', 'KC=F', '^N225', '^FTSE', 'GC=F', 'EMBJ', 'LTC', 'CAF']) add(`yahoo2-${s}`, `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1mo&interval=1d`, { pausa: 2500 });
for (const s of ['PETR4.SA', 'SANB11.SA', 'ITUB4.SA', 'WEGE3.SA']) add(`yahoo2-div-${s}`, `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=2y&interval=1mo&events=div%2Csplit`, { pausa: 2500 });
for (const nm of ['PETROBRAS', 'ITAUUNIBANCO', 'SANTANDER BR', 'WEG']) for (const pg of [2, 3, 4]) add(`b3-proventos-${nm.replace(/\s/g, '_')}-p${pg}`, `https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedCashDividends/${b64({ language: 'pt-br', pageNumber: pg, pageSize: 120, tradingName: nm })}`);
add('b3-cotahist-18122026', 'https://bvmf.bmfbovespa.com.br/InstDados/SerHist/COTAHIST_D18122026.ZIP', { bin: true, t: 90000 });
const res = [];
for (const a of alvos) {
  const t0 = Date.now();
  try {
    const r = await fetch(a.url, { headers: UA, signal: AbortSignal.timeout(a.t || 45000) });
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = a.bin ? 'zip' : (/^\s*[[{]/.test(buf.subarray(0, 20).toString()) ? 'json' : 'txt');
    writeFileSync(join(OUT, `${a.nome.replace(/[^\w.=-]+/g, '_')}.${ext}`), buf);
    res.push({ nome: a.nome, status: r.status, bytes: buf.length, ms: Date.now() - t0 });
  } catch (e) { res.push({ nome: a.nome, status: 0, erro: String(e?.message || e), ms: Date.now() - t0 }); }
  await espera(a.pausa || 600);
}
writeFileSync(join(OUT, '_indice2.json'), JSON.stringify({ coletadoEm: new Date().toISOString(), itens: res }, null, 1));
for (const f of res.filter((x) => x.status !== 200)) console.log('FALHOU', f.nome, f.status, f.erro || '');
