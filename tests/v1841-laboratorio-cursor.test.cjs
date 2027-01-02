'use strict';
// v1841: a atualização da tela tirava o cursor do campo no Laboratório (a moldura era refeita em volta do conteúdo) e o texto digitado se perdia.
const { test } = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
test('Laboratório: atualizar a tela não tira o cursor nem perde o que se digita', { timeout: 90000 }, async () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.route('https://**', (r) => r.abort()); await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' }); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.evaluate(() => { tab = 'estudos'; ESV = 'treino'; render(); });
  await p.locator('[data-dt397-view="eco"]').click(); await p.locator('[data-eco-tool="ficha"]').click(); await p.locator('[data-uni-text]').focus(); await p.keyboard.type('abc');
  const foco = () => p.evaluate(() => [document.activeElement?.hasAttribute('data-uni-text'), document.querySelectorAll('#dt393-workspace').length, document.querySelectorAll('.v596-sub').length]), antes = await foco();
  await p.evaluate(() => { render(); render(); }); assert.deepEqual(await foco(), antes); assert.equal(antes[0], true); await p.keyboard.type('def');
  await p.evaluate(() => EconomiaLab.paint()); await p.keyboard.type('ghi'); assert.equal(await p.locator('[data-uni-text]').inputValue(), 'abcdefghi');
  await p.evaluate(() => { ESV = 'treino'; render(); }); assert.equal(await p.locator('.eco-root').count(), 0); assert.equal(await p.locator('.v596-sub').count(), 1);
}));
