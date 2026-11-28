const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadGpPaineis() {
  const store = new Map();
  const doc = { addEventListener() {}, body: null, getElementById: () => null };
  const mod = { exports: {} };
  const ctx = vm.createContext({
    window: {},
    document: doc,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    requestAnimationFrame: fn => fn(),
    module: mod,
    exports: mod.exports
  });
  ctx.window = ctx;
  ctx.globalThis = ctx;
  const src = read('src/navigation/terminal-gp-paineis.js');
  new vm.Script(src, { filename: 'src/navigation/terminal-gp-paineis.js' }).runInContext(ctx);
  return { api: mod.exports, src };
}

test('v1092/v1094 Etapas 5-7: terminal-gp-paineis compila, enriquece apenas #v421-gp, sem inline handlers nem emojis', () => {
  const { api, src } = loadGpPaineis();
  assert.equal(api.VERSION, 'v1094');
  assert.doesNotMatch(src, /\bonclick\s*=/i);
  assert.doesNotMatch(src, /[\u{1F300}-\u{1FAFF}]/u);
  assert.doesNotMatch(src, /tpro-root/);
  assert.match(src, /getElementById\('v421-gp'\)/);
  assert.match(src, /TOOLS_SVG/);
  assert.match(src, /renderVolSubchart/);
  assert.match(src, /gp-mon-tbl/);
  assert.match(src, /gp-bot-strip/);
});

test('v1092 Etapas 5-7: calcula OBV e RSI(14) deterministicamente sobre candles OHLCV reais', () => {
  const { api } = loadGpPaineis();
  const bars = [];
  for (let i = 0; i < 30; i++) bars.push([1700000000 + i * 86400, 10 + i * 0.2, 10.5 + i * 0.2, 9.8 + i * 0.2, 10 + i * 0.25, 1000 + i * 50]);
  const obv = api.computeObv(bars);
  assert.equal(obv.length, 30);
  assert.ok(obv[29] > obv[0], 'OBV deve subir em sequência de fechamentos crescentes');
  const rsi = api.computeRsi(bars, 14);
  assert.equal(rsi.length, 30);
  assert.ok(rsi[29] > 70, 'RSI deve refletir força compradora em alta contínua');
});

test('v1092 Etapas 5-7: classifica ativos e adapta painel inferior sem métricas corporativas em cripto/moeda/índice', () => {
  const { api } = loadGpPaineis();
  assert.equal(api.classifyAsset('PETR4'), 'acao_br');
  assert.equal(api.classifyAsset('AAPL'), 'acao_us');
  assert.equal(api.classifyAsset('HGLG11'), 'fii');
  assert.equal(api.classifyAsset('BOVA11'), 'etf');
  assert.equal(api.classifyAsset('BTCUSD'), 'cripto');
  assert.equal(api.classifyAsset('IBOV'), 'indice');
  assert.equal(api.classifyAsset('USDBRL'), 'moeda');
  assert.equal(api.classifyAsset('BRENT'), 'commodity');

  const cripto = api.bottomTabsForClass('cripto').map(t => t[0]);
  assert.ok(cripto.includes('estatisticas') && !cripto.includes('fundamentos'));
  const acao = api.bottomTabsForClass('acao_br').map(t => t[0]);
  assert.ok(acao.includes('fundamentos') && acao.includes('evidencias') && acao.includes('teses'));
  const macro = api.bottomTabsForClass('moeda').map(t => t[0]);
  assert.ok(macro.includes('macro') && !macro.includes('fundamentos'));
});

test('v1092 Etapas 5-7: entrega todos os 13 templates operacionais e integração completa no build', () => {
  const { api } = loadGpPaineis();
  for (const k of ['meu_operacional', 'limpo', 'pisani', 'fibonaccing', 'minervini', 'lemos', 'oneil', 'pring', 'bollinger', 'completa', 'daytrade', 'swing', 'macro']) {
    assert.ok(api.TEMPLATES[k], `template ausente: ${k}`);
  }
  const rel = JSON.parse(read('release.config.json'));
  assert.ok(rel.version >= 1092);
  assert.equal(rel.bundles['terminal-gp-paineis.js'], 'src/navigation/terminal-gp-paineis.js');
  assert.match(read('src/index.html'), /terminal-gp-paineis\.js\?v=__APP_VERSION__/);
  assert.match(read('src/service-worker.js'), /"terminal-gp-paineis\.js"/);
  assert.match(read('src/app-theme.css'), /#v421-gp \.gp-pro-stage\.has-side \.gp-pro-sidehost/);
});
