// v1648 — Auditoria de dados do Terminal: coleta as respostas do app (worker) e das fontes originais
// (Yahoo, Banco Central, FRED, TradingView, B3, FINRA, Binance, Cboe) para conferência fora da linha.
// Só leitura. Saída: pasta indicada no 1º argumento (padrão auditoria-terminal/).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] || 'auditoria-terminal';
mkdirSync(OUT, { recursive: true });
const W = 'https://diario-trader.lucianosilva43567.workers.dev';
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', Accept: 'application/json,text/csv,text/html,*/*' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
const hoje = new Date();
const dmy = (d) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
const diasAtras = (n) => dmy(new Date(hoje.getTime() - n * 864e5));

const alvos = [];
const add = (nome, url, extra = {}) => alvos.push({ nome, url, ...extra });

// ---------- App (worker) ----------
for (const aba of ['idx', 'fx', 'cmd', 'jur', 'cri', 'fut']) add(`app-macro-${aba}`, `${W}/v1/macro?modo=cotacoes&aba=${aba}`);
add('app-cotacoes-ativos', `${W}/v1/cotacoes-ativos?br=PETR4,VALE3,ITUB4,BBAS3,WEGE3,SANB11&us=PBR,PBR.A,VALE,ITUB,EMBJ,ERJ,EWZ,BBD,ABEV`);
for (const a of ['LTC', 'LINK', 'NEAR', 'OP', 'CAF', 'SOJA', 'MILHO', 'BOI', 'N225', 'UKX', 'US10Y', 'WIN', 'WDO', 'BTC', 'OURO', 'BRENT']) add(`app-candles-${a}`, `${W}/v1/candles?ativo=${encodeURIComponent(a)}&intervalo=1d`, { corte: 4000 });
add('app-candles-PETR4-5a', `${W}/v1/candles?ativo=PETR4&intervalo=1d5a`);
add('app-candles-USDBRL-5a', `${W}/v1/candles?ativo=USDBRL&intervalo=1d5a`);
for (const r of ['juros', 'fluxo', 'sentimento', 'ewz', 'dados-saiu', 'focus-ipca', 'indices-b3', 'noticias', 'sessoes', 'extremos']) add(`app-${r}`, `${W}/v1/${r}`);
add('app-agenda', `${W}/v1/macro?modo=agenda`);
add('app-cripto', `${W}/v1/cripto?ativo=BTC`);
add('app-gex-spx', `${W}/v1/gex-flow?ativo=SPX&dte=0-1`);
add('app-terminal-mapa', `${W}/v1/fn/terminal`, { method: 'POST', body: JSON.stringify({ acao: 'mapa' }), headers: { 'Content-Type': 'application/json' } });

// ---------- Yahoo ----------
const YH = ['^BVSP', '^GSPC', '^NDX', '^DJI', '^VIX', '^GDAXI', '^FTSE', '^N225', '^TNX', 'BRL=X', 'EURUSD=X', 'GBPUSD=X', 'JPY=X', 'EURBRL=X', 'DX-Y.NYB', 'GC=F', 'SI=F', 'BZ=F', 'CL=F', 'ZS=F', 'ZC=F', 'KC=F', 'LE=F', 'BTC-USD', 'ETH-USD', 'LTC-USD', 'LINK-USD', 'PETR4.SA', 'VALE3.SA', 'ITUB4.SA', 'BBAS3.SA', 'WEGE3.SA', 'SANB11.SA', 'PBR', 'PBR-A', 'VALE', 'ITUB', 'EMBJ', 'ERJ', 'EWZ', 'BBD', 'ABEV', 'LTC', 'LINK', 'NEAR', 'OP', 'CAF', 'AAPL'];
for (const s of YH) add(`yahoo-${s}`, `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=10d&interval=1d`, { pick: 'yahoo' });
for (const s of ['PETR4.SA', 'SANB11.SA', 'VALE3.SA', 'ITUB4.SA', 'TAEE11.SA', 'HGLG11.SA']) add(`yahoo-div-${s}`, `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=5y&interval=1mo&events=div%2Csplit`, { pick: 'yahooEv' });
add('yahoo-BRL=X-1mo', 'https://query1.finance.yahoo.com/v8/finance/chart/BRL%3DX?range=1mo&interval=1d', { pick: 'yahoo' });

// ---------- Banco Central ----------
const SGS = { 432: 120, 11: 40, 12: 400, 4389: 60, 1178: 40, 13522: 500, 433: 500, 4391: 800, 189: 500, 24363: 800, 24364: 800, 1: 20 };
for (const [c, d] of Object.entries(SGS)) add(`bcb-sgs-${c}`, `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${c}/dados?formato=json&dataInicial=${diasAtras(d)}&dataFinal=${diasAtras(-400)}`);
add('bcb-focus-anual', "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=200&$filter=Indicador%20eq%20'IPCA'%20and%20baseCalculo%20eq%200&$orderby=Data%20desc&$format=json");
add('bcb-focus-selic', "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=60&$filter=Indicador%20eq%20'Selic'%20and%20baseCalculo%20eq%200&$orderby=Data%20desc&$format=json");
add('bcb-focus-12m', "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoInflacao12Meses?$top=5&$filter=Indicador%20eq%20'IPCA'%20and%20Suavizada%20eq%20'S'%20and%20baseCalculo%20eq%200&$orderby=Data%20desc&$format=json");

// ---------- FRED ----------
for (const s of ['DGS10', 'DGS2', 'CPIAUCSL', 'CPILFESL', 'UNRATE', 'DFEDTARU', 'DFEDTARL', 'PAYEMS', 'PCEPILFE']) add(`fred-${s}`, `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s}&cosd=2024-06-01`);

// ---------- TradingView ----------
const tvBR = ['PETR4', 'VALE3', 'ITUB4', 'WEGE3', 'SANB11', 'TAEE11', 'KLBN11', 'BBAS3', 'BBDC4', 'MGLU3', 'SYNE3', 'BHIA3'].map((t) => 'BMFBOVESPA:' + t);
add('tv-brazil', 'https://scanner.tradingview.com/brazil/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols: { tickers: tvBR }, columns: ['close', 'change', 'price_earnings_ttm', 'price_book_fq', 'dividends_yield_current', 'dividends_yield', 'total_revenue', 'total_revenue_ttm', 'market_cap_basic', 'free_cash_flow_ttm', 'return_on_equity', 'earnings_per_share_basic_ttm'] }) });
add('tv-global', 'https://scanner.tradingview.com/global/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbols: { tickers: ['BMFBOVESPA:IBOV', 'SP:SPX', 'NASDAQ:NDX', 'TVC:VIX', 'TVC:UKX', 'TVC:NI225', 'FX_IDC:USDBRL', 'TVC:DXY', 'TVC:US10Y', 'TVC:US02Y', 'TVC:GOLD', 'ICEEUR:BRN1!', 'BITSTAMP:BTCUSD', 'BMFBOVESPA:WIN1!', 'BMFBOVESPA:WDO1!'] }, columns: ['close', 'change', 'change_abs', 'update_mode'] }) });

// ---------- B3 ----------
for (const ix of ['IBOV', 'ISEE', 'ICO2', 'SMLL']) add(`b3-carteira-${ix}`, `https://sistemaswebb3-listados.b3.com.br/indexProxy/indexCall/GetPortfolioDay/${b64({ language: 'pt-br', pageNumber: 1, pageSize: 200, index: ix, segment: '1' })}`);
for (const nm of ['PETROBRAS', 'VALE', 'ITAUUNIBANCO', 'SANTANDER BR', 'WEG']) add(`b3-proventos-${nm.replace(/\s/g, '_')}`, `https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedCashDividends/${b64({ language: 'pt-br', pageNumber: 1, pageSize: 120, tradingName: nm })}`);

// ---------- Outras ----------
add('finra-short-aapl', 'https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ compareFilters: [{ compareType: 'equal', fieldName: 'symbolCode', fieldValue: 'AAPL' }], limit: 3, sortFields: ['-settlementDate'] }) });
add('binance-premium-btc', 'https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT');
add('binance-24h-btc', 'https://data-api.binance.vision/api/v3/ticker/24hr?symbol=BTCUSDT');
add('coinbase-btc', 'https://api.exchange.coinbase.com/products/BTC-USD/ticker');
add('cboe-spx', 'https://cdn.cboe.com/api/global/delayed_quotes/options/_SPX.json', { pick: 'cboe' });
add('cnn-fg', 'https://production.dataviz.cnn.io/index/fearandgreed/graphdata', { pick: 'cnn' });
add('altme-fng', 'https://api.alternative.me/fng/?limit=2');
add('ddm-fluxo', 'https://www.dadosdemercado.com.br/fluxo', { corte: 400000 });

// ---------- recortes para não salvar arquivos enormes ----------
const PICK = {
  yahoo: (j) => { const r = j?.chart?.result?.[0]; if (!r) return j; return { meta: r.meta, t: r.timestamp, c: r.indicators?.quote?.[0]?.close, adj: r.indicators?.adjclose?.[0]?.adjclose }; },
  yahooEv: (j) => { const r = j?.chart?.result?.[0]; return { meta: r?.meta && { symbol: r.meta.symbol, currency: r.meta.currency, price: r.meta.regularMarketPrice }, events: r?.events }; },
  cboe: (j) => ({ timestamp: j?.timestamp, data: { ...j?.data, options: undefined, n_options: j?.data?.options?.length } }),
  cnn: (j) => ({ fear_and_greed: j?.fear_and_greed })
};

async function pega(a) {
  const t0 = Date.now();
  try {
    const r = await fetch(a.url, { method: a.method || 'GET', headers: { ...UA, ...(a.headers || {}) }, body: a.body, signal: AbortSignal.timeout(45000) });
    const txt = await r.text();
    let corpo = txt, ext = 'txt';
    try { let j = JSON.parse(txt); if (a.pick && PICK[a.pick]) j = PICK[a.pick](j); corpo = JSON.stringify(j); ext = 'json'; } catch { if (/^\s*DATE,|^observation_date/i.test(txt)) ext = 'csv'; }
    if (corpo.length > (a.corte || 2_500_000)) corpo = corpo.slice(0, a.corte || 2_500_000);
    writeFileSync(join(OUT, `${a.nome.replace(/[^\w.=-]+/g, '_')}.${ext}`), corpo);
    return { nome: a.nome, status: r.status, ms: Date.now() - t0, bytes: txt.length, ext };
  } catch (e) {
    return { nome: a.nome, status: 0, erro: String(e?.message || e), ms: Date.now() - t0 };
  }
}

const res = [];
const fila = [...alvos];
await Promise.all(Array.from({ length: 6 }, async () => { while (fila.length) res.push(await pega(fila.shift())); }));
res.sort((a, b) => a.nome.localeCompare(b.nome));
writeFileSync(join(OUT, '_indice.json'), JSON.stringify({ coletadoEm: new Date().toISOString(), itens: res }, null, 1));
const falhas = res.filter((r) => r.status !== 200);
console.log(`Coletados ${res.length - falhas.length}/${res.length}.`);
for (const f of falhas) console.log('FALHOU', f.nome, f.status, f.erro || '');
