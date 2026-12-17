const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('v1614: Modo Pro usa endpoint real /v1/candles e parseia tuplas OHLCV', () => {
  const src = read('src/analysis/osciladores-pro-v1611.js');
  assert.doesNotMatch(src, /\/v1\/historico/);
  assert.match(src, /\/v1\/candles\?ativo=/);
  assert.match(src, /Array\.isArray\(k\)/);
  assert.match(src, /DiarioTecnico\?\.candles/);
});

test('v1614: tecnico-ui descomentou proBtn, monta via sincPro e põe Central do Motor acima do TradingView', () => {
  const src = read('src/analysis/tecnico-ui.js');
  assert.match(src, /^\/\* Análises Técnicas v762:/);
  assert.match(src, /modoPro:false/);
  assert.match(src, /\[data-tech-pro-toggle\]/);
  assert.match(src, /if\(el\.hasAttribute\('data-tech-pro-toggle'\)\)/);
  assert.match(src, /const sincPro=/);
  assert.match(src, /s\.modoPro\?'\|pro':'\|tv'/);

  const posMvTop = src.indexOf('<div id="tech-mv-top">');
  const posTvPanel = src.indexOf('<section class="scr-panel tech-tv-panel"');
  assert.ok(posMvTop > 0 && posTvPanel > 0, 'ambos containers devem existir');
  assert.ok(posMvTop < posTvPanel, 'Central do Motor (#tech-mv-top) deve vir acima do TradingView no PC');
});

test('v1614: terminal-launcher nunca vaza para Research/Técnico quando app.dataset.tela !== term', () => {
  const src = read('src/navigation/terminal-launcher-v1563.js');
  assert.match(src, /const tela = app\?\.dataset\?\.tela \|\| '';/);
  assert.match(src, /const isTerm = tela \? tela === 'term'/);
});

test('v1614: busca global (lupa) e Mapa de Calor exibem logos dos ativos via DiarioLogos', () => {
  const busca = read('src/domains/layers/03-apresentacao.js');
  assert.match(busca, /const logoBusca=/);
  assert.match(busca, /w\.DiarioLogos\?\.html\?\.\(qUp,20\)/);
  assert.match(busca, /const tLogo = w\.DiarioLogos\?\.html\?/);

  const mc = read('src/market/mapa-calor-v1599.js');
  assert.match(mc, /root\.DiarioLogos\?\.html\?\.\(String\(a\.tk/);
});

test('v1614: release.config.json está em 1614', () => {
  const cfg = JSON.parse(read('release.config.json'));
  assert.equal(cfg.version, 1614);
});
