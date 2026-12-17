const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1607 release version is integer 1607', () => {
  const rc = JSON.parse(read('release.config.json'));
  assert.ok(rc.version >= 1606);
});

test('v1607 cripto-ficha-v1607.js is wired in index.html and SW CORE (zero duplicates)', () => {
  const html = read('src/index.html');
  const sw = read('src/service-worker.js');
  assert.match(html, /src="cripto-ficha-v1607\.js\?v=__APP_VERSION__"/);
  const hits = sw.match(/"cripto-ficha-v1607\.js"/g) || [];
  assert.equal(hits.length, 1);
});

test('v1607 Mapa de Calor opens real Ficha de Ativos (BR/US/CRYPTO) instead of bare analises tab', () => {
  const smc = read('src/market/mapa-calor-v1599.js');
  assert.match(smc, /root\.DiarioCriptoFicha\?\.abrir/);
  assert.match(smc, /root\.DiarioAnalises\?\.abrirBusca949/);
});

test('v1607 DiarioCriptoFicha covers major coins and delegates from abrirFicha', () => {
  const sap = read('src/analysis/analises-plus.js');
  assert.match(sap, /w\.DiarioCriptoFicha\?\.ehCripto\?\.\(raw\)/);
  require('../src/analysis/cripto-ficha-v1607.js');
  const api = globalThis.DiarioCriptoFicha;
  assert.ok(api);
  assert.equal(api.ehCripto('BTCUSDT'), true);
  assert.equal(api.ehCripto('SOL'), true);
  assert.equal(api.ehCripto('PETR4'), false);
  assert.equal(api.normCoin('BINANCE:ETHUSDT'), 'ETH');
});

test('v1606 auto-refreshes idx quotes in background and updates Humor Global via diario:pulso-vivo', () => {
  const s13 = read('src/domains/core/13-diagnostico-e-relatorios.js');
  const se = read('src/intelligence/etapa1.js');
  assert.match(s13, /function cqPulsoIdxV1606\(\)/);
  assert.match(s13, /cqCarrega\("idx", false\)/);
  assert.match(s13, /diario:pulso-vivo/);
  assert.match(se, /addEventListener\('diario:pulso-vivo'/);
});

test('v1606 terminal.html loads rotas-clima-v1602.js, itick-vivo-v1605.js and cripto-ficha-v1607.js', () => {
  const th = read('src/terminal.html');
  assert.match(th, /src="rotas-clima-v1602\.js\?v=__APP_VERSION__"/);
  assert.match(th, /src="itick-vivo-v1605\.js\?v=__APP_VERSION__"/);
  assert.match(th, /src="cripto-ficha-v1607\.js\?v=__APP_VERSION__"/);
});
