import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script = fs.readFileSync('scripts/atualizar-bc-scorecard.mjs', 'utf8');
const ui = fs.readFileSync('src/market/extremos-ui-v1329.js', 'utf8');

test('v1679: script coleta SLOOS (DRTSCILM) e JGB 10Y (IRLTLT01JPM156N) via FRED', () => {
  assert.match(script, /fetchFredUltimo\('DRTSCILM'\)/);
  assert.match(script, /fetchFredUltimo\('IRLTLT01JPM156N'\)/);
  assert.match(script, /doc\.macro_extras\s*=\s*extras/);
});

test('v1679: Cadeia Macro lê macro_extras (sloos e jgb10y) e integra no semáforo de Crédito', () => {
  assert.match(ui, /macro_extras/);
  assert.match(ui, /stSloos/);
  assert.match(ui, /stJgb/);
  assert.match(ui, /piorStatus\(\[stHy,\s*stSloos\]\)/);
  assert.match(ui, /piorStatus\(\[stSofr,\s*st102,\s*stJgb\]\)/);
});
