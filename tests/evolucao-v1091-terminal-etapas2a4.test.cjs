const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1091 Etapas 2-4: modo janela independente (?terminal=1) remove cromagem geral e expõe DiarioTerminalWindow', () => {
  const nav = read('src/domains/layers/01-navegacao-e-fluxos.js');
  assert.match(nav, /window\.DiarioTerminalWindow = Object\.freeze\(/);
  assert.match(nav, /\.terminal-window #dt393-global-head/);
  assert.match(nav, /\.terminal-window #ctx-barra/);
  assert.match(nav, /\.terminal-window nav:not\(\.tf415-nav\)/);
  assert.match(nav, /document\.title = "Diário Terminal Pro"/);
});

test('v1091 Etapas 2-4: terminal-bbg.js entrega os 9 menus definitivos, WMAP, densidade Profit Pro e controles de janela', () => {
  const src = read('terminal-bbg.js');
  assert.doesNotThrow(() => new vm.Script(src, { filename: 'terminal-bbg.js' }));
  assert.doesNotMatch(src, /\bonclick\s*=/i);
  assert.doesNotMatch(src, /[\u{1F300}-\u{1FAFF}]/u);
  for (const cat of ['MERCADOS', 'GRÁFICOS', 'ECONOMIA', 'RESEARCH', 'INTELIGÊNCIA', 'NOTÍCIAS', 'FERRAMENTAS', 'WORKSPACES', 'SISTEMA']) {
    assert.match(src, new RegExp(`\\['${cat}'`), `menu ausente: ${cat}`);
  }
  assert.match(src, /\['WMAP','Mapa mundial interativo'\]/);
  assert.match(src, /data-bbg-dens|dataset\.bbgDens/);
  assert.match(src, /data-bbg-win|dataset\.bbgWin/);
  assert.match(src, /data-bbg-copy|dataset\.bbgCopy/);
});

test('v1091 Etapas 2-4: CSS aplica identidade Profit Pro (sem azul intenso nem excesso de amarelo), densidade desktop e mobile seguro', () => {
  const css = read('src/app-theme.css');
  assert.match(css, /body\.trmon #bbg-keys \.bbg-k\{/);
  assert.match(css, /body\.trmon \.trm \.trph\{/);
  assert.match(css, /html\[data-term-density="compact"\]/);
  assert.match(css, /body\.trmon #app #v421-gp \.gp-svg\{/);
  assert.match(css, /body\.trmon #bbg-keys \.bbg-cmd,\s*\n\s*body\.trmon #v421-gp \[data-gp-free\]\{font-size:16px!important\}/);
  // Zero duplicação
  assert.doesNotMatch(css, /\.tpro-root/);
});
