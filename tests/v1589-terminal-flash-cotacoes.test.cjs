'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.css'), 'utf8');
const js = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');

test('v1589 CSS define animações verde/vermelho de mudança de cotação', () => {
  assert.match(css, /@keyframes bbgTickUp/);
  assert.match(css, /@keyframes bbgTickDn/);
  assert.match(css, /\.bbg-tick-up\{/);
  assert.match(css, /\.bbg-tick-dn\{/);
  assert.match(css, /tr\.bbg-row-up > td/);
  assert.match(css, /tr\.bbg-row-dn > td/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('v1589 JS rastreia variação de preço e aplica flash em WEI, CMDS, WCRS, CRIPTO, GIP e Cockpits', () => {
  assert.match(js, /function trackTick\(key, px\)/);
  assert.match(js, /function getTickFlash\(key, px\)/);
  assert.match(js, /function tickCellCls\(key, px\)/);
  assert.match(js, /function tickRowCls\(key, px\)/);
  assert.match(js, /state\.cache\.renderSeq = \(state\.cache\.renderSeq \|\| 0\) \+ 1/);
  assert.ok((js.match(/tickCellCls\(/g) || []).length >= 10, 'esperado uso de tickCellCls em todas as tabelas e cockpits');
  assert.ok((js.match(/tickRowCls\(/g) || []).length >= 5, 'esperado uso de tickRowCls nas tabelas WEI, CMDS, WCRS, CRIPTO e IBOV');
  assert.match(js, /trackTick\(d\.s, d\.c\)/, 'Binance WS deve registrar ticks para flash');
  assert.match(js, /trackTick\(s, px\)/, 'Profit Edge deve registrar ticks para flash');
});
