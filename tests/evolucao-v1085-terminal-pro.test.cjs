const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadTerminalPro() {
  const store = new Map();
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const listeners = [];
  const doc = {
    addEventListener: (ev, fn) => listeners.push({ ev, fn }),
    querySelector: () => null,
    getElementById: () => null,
    body: { classList: { toggle() {}, remove() {}, add() {} } }
  };
  const mod = { exports: {} };
  const ctx = vm.createContext({
    window: {},
    document: doc,
    localStorage,
    console,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: fn => fn(),
    module: mod,
    exports: mod.exports
  });
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.addEventListener = () => {};
  const src = read('src/navigation/terminal-pro.js');
  new vm.Script(src, { filename: 'src/navigation/terminal-pro.js' }).runInContext(ctx);
  return { api: mod.exports, store, src };
}

test('v1085: Terminal Pro compila, exporta API congelada e respeita CSP/zero emojis/sem execução de ordens', () => {
  const { api, src } = loadTerminalPro();
  assert.equal(api.VERSION, 'v1085');
  assert.equal(typeof api.classifyAsset, 'function');
  assert.equal(typeof api.bottomTabsForClass, 'function');
  assert.equal(typeof api.runCommand, 'function');
  assert.equal(typeof api.getDrawings, 'function');
  assert.equal(typeof api.setDrawings, 'function');
  // CSP estrita: zero inline handlers
  assert.doesNotMatch(src, /\bonclick\s*=/i);
  assert.doesNotMatch(src, /\bonchange\s*=/i);
  // Zero emojis na UI institucional (ícones SVG vetoriais)
  assert.doesNotMatch(src, /[\u{1F300}-\u{1FAFF}]/u);
  // Sem execução real de ordens
  assert.doesNotMatch(src, /enviarOrdem|executarOrdem|placeOrder|boletaReal/i);
});

test('v1085: classifica corretamente todas as classes de ativos (BR, US, FII, ETF, ADR, Cripto, Índice, Moeda, Commodity)', () => {
  const { api } = loadTerminalPro();
  assert.equal(api.classifyAsset('PETR4').classe, 'acao_br');
  assert.equal(api.classifyAsset('VALE3').classe, 'acao_br');
  assert.equal(api.classifyAsset('AAPL').classe, 'acao_us');
  assert.equal(api.classifyAsset('NVDA').classe, 'acao_us');
  assert.equal(api.classifyAsset('HGLG11').classe, 'fii');
  assert.equal(api.classifyAsset('KNRI11').classe, 'fii');
  assert.equal(api.classifyAsset('BOVA11').classe, 'etf');
  assert.equal(api.classifyAsset('IVVB11').classe, 'etf');
  assert.equal(api.classifyAsset('PBR').classe, 'adr');
  assert.equal(api.classifyAsset('BTCUSDT').classe, 'cripto');
  assert.equal(api.classifyAsset('SOLUSDT').classe, 'cripto');
  assert.equal(api.classifyAsset('IBOV').classe, 'indice');
  assert.equal(api.classifyAsset('SPX').classe, 'indice');
  assert.equal(api.classifyAsset('USDBRL').classe, 'moeda');
  assert.equal(api.classifyAsset('BRENT').classe, 'commodity');
});

test('v1085: painel inferior adapta abas por classe de ativo (sem fundamentos corporativos em cripto/moeda/índice)', () => {
  const { api } = loadTerminalPro();
  const acaoTabs = api.bottomTabsForClass('acao_br').map(t => t[0]);
  assert.ok(acaoTabs.includes('fundamentos'));
  assert.ok(acaoTabs.includes('evidencias'));
  assert.ok(acaoTabs.includes('dividendos'));

  const criptoTabs = api.bottomTabsForClass('cripto').map(t => t[0]);
  assert.ok(!criptoTabs.includes('fundamentos'));
  assert.ok(!criptoTabs.includes('dividendos'));
  assert.ok(criptoTabs.includes('estatisticas'));
  assert.ok(criptoTabs.includes('evidencias'));

  const fiiTabs = api.bottomTabsForClass('fii').map(t => t[0]);
  assert.ok(fiiTabs.includes('fii'));

  const etfTabs = api.bottomTabsForClass('etf').map(t => t[0]);
  assert.ok(etfTabs.includes('etf'));

  const macroTabs = api.bottomTabsForClass('moeda').map(t => t[0]);
  assert.ok(macroTabs.includes('macro'));
  assert.ok(!macroTabs.includes('fundamentos'));
});

test('v1085: desenhos persistem em coordenadas reais (t, p) isolados por (ticker, timeframe)', () => {
  const { api } = loadTerminalPro();
  const d1 = [{ type: 'trend', t1: 1700000000, p1: 35.2, t2: 1700500000, p2: 39.8 }];
  const d2 = [{ type: 'hline', t1: 1700100000, p1: 68500 }];
  api.setDrawings('PETR4', '1d', d1);
  api.setDrawings('BTCUSDT', '1h', d2);

  assert.deepEqual(JSON.parse(JSON.stringify(api.getDrawings('PETR4', '1d'))), d1);
  assert.deepEqual(JSON.parse(JSON.stringify(api.getDrawings('PETR4', '1h'))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(api.getDrawings('BTCUSDT', '1h'))), d2);
});

test('v1085: disponibiliza todos os 13 templates operacionais institucionais', () => {
  const { api } = loadTerminalPro();
  const expected = [
    'meu_operacional', 'limpo', 'pisani', 'minervini', 'fibonaccing',
    'lemos', 'oneil', 'bollinger', 'pring', 'completa', 'daytrade', 'swing', 'macro'
  ];
  for (const k of expected) {
    assert.ok(api.TEMPLATES[k], `template ausente: ${k}`);
    assert.ok(Array.isArray(api.TEMPLATES[k].indicators));
    assert.equal(typeof api.TEMPLATES[k].layers, 'object');
  }
});

test('v1085: preserva integralmente TRM, WMAP (Mapa Mundial), comandos Bloomberg e Workspaces legados', () => {
  const { src } = loadTerminalPro();
  assert.match(src, /WMAP/);
  assert.match(src, /TraderTerminalV413\?\.view\?\.\('advanced'\)/);
  assert.match(src, /DiarioTerminalTools\?\.run/);
  assert.match(src, /TRM\?\.roda/);
  assert.match(src, /DiarioColorLink\?\.registrar/);
  // Arquivos legados do Terminal permanecem intactos
  for (const legacy of ['terminal-inicio.js', 'terminal-comandos.js', 'terminal-bbg.js']) {
    assert.ok(fs.existsSync(path.join(ROOT, legacy)), `legado ausente: ${legacy}`);
  }
});

test('v1085: integrado em release.config.json, src/index.html, src/service-worker.js e src/app-theme.css', () => {
  const rel = JSON.parse(read('release.config.json'));
  assert.ok(rel.version >= 1085);
  assert.equal(rel.bundles['terminal-pro.js'], 'src/navigation/terminal-pro.js');

  const html = read('src/index.html');
  assert.match(html, /terminal-pro\.js\?v=__APP_VERSION__/);

  const sw = read('src/service-worker.js');
  assert.match(sw, /"terminal-pro\.js"/);

  const css = read('src/app-theme.css');
  assert.match(css, /\.tpro-root\{/);
  assert.match(css, /html\[data-v427-tema=claro\] \.tpro-root\{/);
  assert.match(css, /body\.tpro-immersive/);
  assert.match(css, /@media\(max-width:860px\)/);
});
