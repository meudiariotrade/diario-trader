const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v1313: toda linha de ação do Índices B3 leva a logo da empresa', () => {
  const s = ler('src/shared/indices-b3-v1301.js');
  assert.match(s, /const logo = \(t\) => \{ try \{ return w\.DiarioLogos\?\.html\?\.\(t, 22\)/);
  assert.match(s, /<span class="ib1301-t">\$\{logo\(x\.t\)\}<span>\$\{E\(x\.t\)\}<\/span><\/span>/);
  const css = ler('src/app-theme.css');
  assert.match(css, /\.ib1301-tk>\.ib1301-t\{display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap\}/);
});
