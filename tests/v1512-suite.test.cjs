// v1512: a coleta do complemento de fundamentos lê as colunas do Screener BR por posição; as duas listas precisam ser iguais.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const comp = require('../scripts/fundamentos-complemento-v1423.cjs');

test('v1512: colunas BR do complemento de fundamentos iguais às do Screener BR (mesma ordem)', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'screeners-publicos-v897.cjs'), 'utf8');
  const m = fonte.match(/BR:\[([\s\S]*?)\],\s*US:/);
  assert.ok(m, 'lista BR do Screener encontrada');
  const br = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(comp.COLUNAS_BR, br);
});
