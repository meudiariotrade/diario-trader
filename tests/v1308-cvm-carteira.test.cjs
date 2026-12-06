const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../src/shared/cvm-carteira-v1308.js');

test('v1308 app: raízes só de tickers brasileiros, sem repetir', () => {
  assert.deepEqual(C.raizes(['PETR4', 'PETR3', 'vale3.sa', 'BPAC11', 'AAPL', 'BTC']), ['BPAC', 'PETR', 'VALE']);
});

test('v1308 app: ficha abre no ticker de maior valor da raiz', () => {
  assert.equal(C.tickerDaRaiz('PETR', [{ tk: 'PETR3', v: 100 }, { tk: 'PETR4', v: 900 }]), 'PETR4');
  assert.equal(C.tickerDaRaiz('VALE', []), 'VALE3');
});

test('v1308 app: "novo" é o que chegou depois do último "marcar como lidos"', () => {
  const it = [{ entrega: '2026-12-04T19:54:00-03:00' }, { entrega: '2026-12-02T18:02:00-03:00' }];
  assert.deepEqual(C.marcarNovos(it, '2026-12-03T00:00:00-03:00').map((x) => x.novo), [true, false]);
  assert.deepEqual(C.marcarNovos(it, null).map((x) => x.novo), [true, true]);
});

test('v1308 app: carregado antes do painel, no cache offline e ligado ao painel da carteira', () => {
  const raiz = path.join(__dirname, '..');
  const idx = fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8');
  assert.ok(idx.indexOf('cvm-carteira-v1308.js') > 0 && idx.indexOf('cvm-carteira-v1308.js') < idx.indexOf('painel-carteira.js'));
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /src\/shared\/cvm-carteira-v1308\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/shared/painel-carteira.js'), 'utf8'), /DiarioCvmCarteira\?\.html\?\.\(L\)/);
  const src = fs.readFileSync(path.join(raiz, 'src/shared/cvm-carteira-v1308.js'), 'utf8');
  assert.doesNotMatch(src, /setInterval\(|supabase\.|\.from\(/);
});
