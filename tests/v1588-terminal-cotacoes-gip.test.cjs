const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TERM_SRC = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');

test('v1588: GIP e HS desembrulham Promise.allSettled corretamente (.status === fulfilled && .value)', () => {
  assert.doesNotMatch(TERM_SRC, /const \[cd\] = await Promise\.allSettled\(/);
  assert.doesNotMatch(TERM_SRC, /const \[cA, cB\] = await Promise\.allSettled\(/);
  assert.match(TERM_SRC, /const \[cdRes\] = await Promise\.allSettled\(/);
  assert.match(TERM_SRC, /cdRes && cdRes\.status === 'fulfilled' && cdRes\.value/);
  assert.match(TERM_SRC, /const \[cARes, cBRes\] = await Promise\.allSettled\(/);
  assert.match(TERM_SRC, /cARes && cARes\.status === 'fulfilled' && cARes\.value/);
  assert.match(TERM_SRC, /cBRes && cBRes\.status === 'fulfilled' && cBRes\.value/);
});

test('v1588: ensureCotacoes e loadCandles usam cache no-store e TTL para evitar cotações congeladas', () => {
  assert.match(TERM_SRC, /macro\?modo=cotacoes&aba=' \+ aba, \{ cache: 'no-store' \}/);
  assert.match(TERM_SRC, /candles\?' \+ p\.toString\(\), \{ cache: 'no-store' \}/);
  assert.match(TERM_SRC, /const ttlMs = .*5m.*30000 : 120000;/);
  assert.match(TERM_SRC, /state\.cache\.cotacoesUpdatedAt = Date\.now\(\);/);
});

test('v1588: badge de CMDS usa horário das cotações ao vivo em vez do timestamp estático de madrugada', () => {
  assert.match(TERM_SRC, /const cmdLive = state\.cache\.cotacoes\?\.cmd \|\| \[\];/);
  assert.match(TERM_SRC, /rotCmd \+ ' · ' \+ fmtDt\(Math\.floor\(maxTs \/ 1000\), true\)/); // v1648: B3/CME via TradingView = atrasado 15 min ou fechado
});
