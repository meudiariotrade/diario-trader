// v1531 — gera o mapa de entidades (ticker -> empresa/setor) a partir dos dados públicos já versionados.
// Fontes: dados-publicos/cvm-historico.json (CVM DFP/FCA), fundamentos-complemento-br.json (setor TradingView),
// sec-fundamentos.json (SIC da SEC). Saída: cloudflare/diario-screeners/entidades-ativos-dados-v1531.mjs
const fs = require('node:fs'), path = require('node:path');
const raiz = path.resolve(__dirname, '..');
const ler = (f) => JSON.parse(fs.readFileSync(path.join(raiz, 'dados-publicos', f), 'utf8'));

// Nomes de empresas dos EUA (a SEC XBRL não traz o nome; lista curta de grandes nomes citados em notícias).
const NOMES_US = {
  AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'Nvidia', AMZN: 'Amazon', GOOGL: 'Alphabet|Google', GOOG: 'Alphabet|Google',
  META: 'Meta Platforms|Facebook', TSLA: 'Tesla', AMD: 'Advanced Micro Devices|AMD', INTC: 'Intel', AVGO: 'Broadcom',
  TSM: 'Taiwan Semiconductor|TSMC', ORCL: 'Oracle', CRM: 'Salesforce', NFLX: 'Netflix', ADBE: 'Adobe',
  JPM: 'JPMorgan|JP Morgan', BAC: 'Bank of America', WFC: 'Wells Fargo', C: 'Citigroup', GS: 'Goldman Sachs', MS: 'Morgan Stanley',
  XOM: 'Exxon Mobil|Exxon', CVX: 'Chevron', COP: 'ConocoPhillips', OXY: 'Occidental Petroleum|Occidental', MPC: 'Marathon Petroleum',
  KO: 'Coca-Cola|Coca Cola', PEP: 'PepsiCo', WMT: 'Walmart', COST: 'Costco', HD: 'Home Depot', DIS: 'Disney',
  JNJ: 'Johnson & Johnson', PFE: 'Pfizer', LLY: 'Eli Lilly', MRK: 'Merck', UNH: 'UnitedHealth',
  BA: 'Boeing', CAT: 'Caterpillar', GE: 'General Electric', FCX: 'Freeport-McMoRan|Freeport', NEM: 'Newmont',
  V: 'Visa', MA: 'Mastercard', PYPL: 'PayPal', BRK_B: 'Berkshire Hathaway', 'BRK.B': 'Berkshire Hathaway', NKE: 'Nike',
};

const cvm = ler('cvm-historico.json');
const comp = ler('fundamentos-complemento-br.json');
const sec = ler('sec-fundamentos.json');
const tv = Object.fromEntries((comp.rows || []).map((r) => [r.ticker, r]));

const porCnpj = new Map();
for (const [tk, cnpj] of Object.entries(cvm.tickers || {})) {
  const e = cvm.empresas[cnpj];
  if (!e) continue;
  if (!porCnpj.has(cnpj)) porCnpj.set(cnpj, { t: [], n: e.n, s: e.s || '', v: '', nv: '' });
  const g = porCnpj.get(cnpj);
  g.t.push(tk);
  if (tv[tk]) { g.v = g.v || tv[tk].setor || ''; g.nv = g.nv || tv[tk].empresa || ''; }
}
const br = [...porCnpj.values()].map((g) => [g.t.sort(), g.n, g.s, g.v, g.nv]);
const us = Object.entries(sec.tickers || {}).map(([tk, v]) => [tk, NOMES_US[tk] || '', v.sic_descricao || '', v.sic || '']);
for (const tk of Object.keys(NOMES_US)) if (!sec.tickers[tk] && !tk.includes('_')) us.push([tk, NOMES_US[tk], '', '']);

const saida = `// GERADO por scripts/gerar-entidades-ativos.cjs (v1531) — não editar à mão.
// BR: [tickers, nome CVM, setor CVM, setor TradingView, nome TradingView] · US: [ticker, nomes (separados por |), descrição SIC, SIC]
export const EMPRESAS_BR = ${JSON.stringify(br)};
export const EMPRESAS_US = ${JSON.stringify(us)};
`;
fs.writeFileSync(path.join(raiz, 'cloudflare/diario-screeners/entidades-ativos-dados-v1531.mjs'), saida);
console.log('BR', br.length, 'US', us.length, 'bytes', saida.length);
