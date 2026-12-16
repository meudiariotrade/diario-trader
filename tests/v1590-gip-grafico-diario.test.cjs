'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const js = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');

test('v1590 GIP: botão 1D usa candles diários (1d) padrão TradingView e intraday fica em 5M/15M/1H', () => {
  assert.match(js, /function resolveIntervalForPer\(per\)/);
  assert.match(js, /const pers = \['5M', '15M', '1H', '1D', '6M', '1A', '5A'(, '10A')?(, '20A')?\]/);
  assert.match(js, /if \(per === '5M'\) return '5m'/);
  assert.match(js, /if \(per === '15M' \|\| per === '3D'\) return '15m'/);
  assert.match(js, /if \(per === '1H'\) return '60m'/);
  assert.match(js, /return '1d';/);
  assert.match(js, /per: '1D',/);
});
