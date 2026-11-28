const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v1088 Etapa 2: amplia o gráfico existente (#v421-gp) e modo imersivo (body.bbg-full) sem criar segundo gráfico ou Terminal', () => {
  const css = read('src/app-theme.css');
  assert.match(css, /body\.trmon #app #v421-gp \.gp-svg/);
  assert.match(css, /body\.trmon\.bbg-full #app #v421-gp \.gp-svg/);
  assert.match(css, /body\.trmon\.bbg-full #ctx-barra/);
  assert.match(css, /body\.trmon #bbg-keys\{[\s\S]*overflow-x:auto/);
  // Prevenção de zoom automático iOS/Safari em inputs do Terminal
  assert.match(css, /body\.trmon #bbg-keys \.bbg-cmd\{font-size:16px!important\}/);
  // Zero duplicação
  assert.doesNotMatch(css, /\.tpro-root/);
  const bbg = read('terminal-bbg.js');
  assert.match(bbg, /e\.key==='Escape'&&cheia\(\)/);
});
