const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1606 release version is integer 1606', () => {
  const rc = JSON.parse(read('release.config.json'));
  assert.ok(rc.version >= 1606);
});

test('v1606 dt968 skips flattening wire1599-card HTML into textContent', () => {
  const s02 = read('src/domains/layers/02-carteira-e-terminal.js');
  const s04 = read('src/domains/core/04-analises-e-estudos.js');
  const smtv = read('src/navigation/mesa-tv-v1244.js');
  assert.match(s02, /const isWire1599 = a\.classList\.contains\("wire1599-card"\)/);
  assert.match(s02, /if \(titleDiv && !isWire1599\)/);
  assert.match(s04, /class="wire1599-title"/);
  assert.match(smtv, /#mtv-hub \.mtv-lista, #mknews\{display:grid!important;grid-template-columns:1fr;/);
});

test('v1606 Mapa de Calor uses rectangular CSS grid tiles and keeps Mercado tabs on one row', () => {
  const smc = read('src/market/mapa-calor-v1599.js');
  assert.match(smc, /\.mc1599-tiles\{display:grid!important;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important;/);
  assert.match(smc, /border-radius:9px!important/);
  assert.match(smc, /min-height:64px!important/);
  assert.match(smc, /flex-wrap:nowrap!important;overflow-x:auto!important/);
});

test('v1606 Motor Vivo keeps sticky Central do Motor switcher and untruncated KPI labels', () => {
  const smv = read('src/analysis/motor-vivo-v1600.js');
  assert.match(smv, /\.mv16-sw\{position:(sticky|relative);/);
  assert.match(smv, /<span>Ativos<\/span>/);
  assert.match(smv, /<span>Conf\.<\/span>/);
  assert.match(smv, /<span>Conflito<\/span>/);
  assert.match(smv, /Central do Motor/);
});

test('v1606 Motor Vivo shows asset logos and Mapa de Calor calls modo=cotacoes for BR/US backfill', () => {
  const smv = read('src/analysis/motor-vivo-v1600.js');
  const smc = read('src/market/mapa-calor-v1599.js');
  assert.match(smv, /function mvLogo\(/);
  assert.match(smv, /mvLogo\(o\.ticker,\s*24\)/);
  assert.match(smc, /\/v1\/macro\?modo=cotacoes&aba=br/);
  assert.match(smc, /\/v1\/macro\?modo=cotacoes&aba=us/);
});
