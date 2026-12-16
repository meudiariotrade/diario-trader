const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1592 Worker de candles: suporta intervalos 1d10a, 1d20a e 1w20a nas rotas', () => {
  const candles = fs.readFileSync('cloudflare/diario-noticias/candles.mjs', 'utf8');
  const bib = fs.readFileSync('cloudflare/diario-noticias/biblioteca-eventos-v1473.mjs', 'utf8');
  const snap = fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs', 'utf8');
  assert.match(candles, /'1d10a':\s*\{\s*intervalo:\s*'1d',\s*range:\s*'10y'/);
  assert.match(candles, /'1d20a':\s*\{\s*intervalo:\s*'1d',\s*range:\s*'20y'/);
  assert.match(candles, /'1w20a':\s*\{\s*intervalo:\s*'1wk',\s*range:\s*'20y'/);
  assert.match(bib, /\['1d20a', '1d10a', '1w20a', '1d5a'\]\.includes\(reqIv\)/);
  assert.match(snap, /\['60m1a','1d5a','1w20a','1d10a','1d20a'\]\.includes/);
});

test('v1592 Terminal GIP e HS: suportam janelas 10A e 20A em candles diários com fallback 1w20a e 1d5a', () => {
  const src = fs.readFileSync('src/terminal-pro-v1563.js', 'utf8');
  assert.match(src, /if \(per === '20A'\) return '1d20a';/);
  assert.match(src, /if \(per === '10A'\) return '1d10a';/);
  assert.match(src, /const pers = \['5M', '15M', '1H', '1D', '6M', '1A', '5A', '10A', '20A'\];/);
  assert.match(src, /\['6M', '1A', '5A', '10A', '20A'\]\.map/);
  assert.match(src, /'10A': 3660 \* day/);
  assert.match(src, /'20A': 7320 \* day/);
  assert.match(src, /iv === '1d20a' \? \['1d20a', '1w20a', '1d5a'\]/);
});
