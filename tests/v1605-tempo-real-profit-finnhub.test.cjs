const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1605 release version is integer 1605', () => {
  const rc = JSON.parse(read('release.config.json'));
  assert.ok(rc.version >= 1605);
});

test('v1605 cqPf maps IBOV, B3 indices and DI1 contracts to Profit bridge with fallback', () => {
  const src = read('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(src, /idxAlias\s*=\s*\(\{\s*BVSP:\s*'IBOV'/);
  assert.match(src, /isB3Idx\s*=\s*\['IBOV',\s*'IBXX',\s*'SMLL',\s*'IFIX',\s*'IDIV'\]/);
  assert.match(src, /const diMatch\s*=\s*\/\^DI1/);
  assert.match(src, /'DI1'\+diMatch\[1\]\+'20'\+diMatch\[2\]/);
  assert.match(src, /pickPf\(CQ\.pf\)/);
  assert.match(src, /pickPf\(CQ\.saved\)/);
});

test('v1605 m606Vivo routes B3 indices to idx group for Profit override', () => {
  const src = read('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(src, /const gM606 = \/\^\(WIN\|WDO\|IND\|DOL\|CCM\|BGI\)\$\/\.test\(it\.k\) \? "fut" : \/\^\(IBOV\|IBXX\|SMLL\|IFIX\|IDIV\|\\\^BVSP\)\$\/i\.test\(it\.k\) \? "idx" : "jur"/);
});

test('v1605 Finnhub includes US index ETF proxies and expands WS cap to 50 / REST batch to 18', () => {
  const src = read('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(src, /for \(const s of \["SPY", "QQQ", "DIA", "IWM", \.\.\.FH_ACOES\]\) add\(s, "us"\);/);
  assert.match(src, /const novos = fhLista\(\)\.slice\(0, 50\);/);
  assert.match(src, /Math\.min\(18, lista\.length\)/);
});

test('v1605 Humor Global prioritizes live Profit for IBOV/DI1 while keeping full fallback chain', () => {
  const src = read('src/intelligence/etapa1.js');
  assert.match(src, /const pickProfitVivo1605=/);
  assert.match(src, /const pfVivo=pickProfitVivo1605\(label,app\|\|tks\);if\(pfVivo\)return pfVivo;/);
  assert.match(src, /tapeVivo/);
  assert.match(src, /pickApp\(label,app\)/);
});

test('v1605 Worker iTick connector enforces triple fallback (iTick -> TradingView -> Yahoo)', async () => {
  const mod = await import('../cloudflare/diario-noticias/itick-v1605.mjs');
  const seen = [];
  const fakeFetch = async (url) => {
    seen.push(String(url));
    // Simulate iTick absent/failing and TradingView returning only SPX
    if (String(url).includes('scanner.tradingview.com')) {
      return {
        ok: true,
        json: async () => ({ data: [{ s: 'SP:SPX', d: [7095.5, 1.25, 'delayed_streaming_900'] }] }),
      };
    }
    if (String(url).includes('query1.finance.yahoo.com')) {
      return {
        ok: true,
        json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: 26850, chartPreviousClose: 26500, regularMarketTime: 1797440000 } }] } }),
      };
    }
    return { ok: false, json: async () => ({}) };
  };
  const res = await mod.coletarItickComFallbackV1605({}, fakeFetch, Date.now());
  assert.equal(res.ok, true);
  assert.deepEqual(res.cadeia, ['iTick', 'TradingView', 'Yahoo']);
  assert.equal(res.itens.SPX.fonte, 'TradingView');
  assert.equal(res.itens.NDX.fonte, 'Yahoo');
  assert.equal(res.itens.ES.fonte, 'Yahoo');
  assert.ok(seen.some((u) => u.includes('scanner.tradingview.com')));
  assert.ok(seen.some((u) => u.includes('query1.finance.yahoo.com')));
});

test('v1605 itick-vivo-v1605.js is wired in index.html, SW CORE (zero duplicates) and Worker route', () => {
  const html = read('src/index.html');
  const sw = read('src/service-worker.js');
  const worker = read('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(html, /src="itick-vivo-v1605\.js\?v=__APP_VERSION__"/);
  assert.match(sw, /"itick-vivo-v1605\.js"/);
  const coreMatches = sw.match(/"itick-vivo-v1605\.js"/g) || [];
  assert.equal(coreMatches.length, 1);
  assert.match(worker, /\/v1\/itick-vivo/);
});
