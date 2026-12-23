'use strict';
// v1706: a conta termina de entrar depois da primeira pintura. O primeiro toque num capítulo não pode se perder.
const test = require('node:test'), assert = require('node:assert/strict');
test('trocar a conta com o curso aberto não engole o toque no capítulo', { timeout: 120000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    await p.evaluate(() => { localStorage.removeItem('diario-curso-aberto-v1690'); DiarioRotas.navigate('estudos'); });
    await p.locator('.dt397-category button', { hasText: 'Aulas' }).first().click();
    await p.locator('[data-fa-abrir-trilha="tecnica"]').first().click(); await p.waitForSelector('.cu-mod');
    // Conta e toque no mesmo instante: nenhum desenho no meio.
    await p.evaluate(() => { (0, eval)('SESS=Object.assign({}, SESS, { uid: "conta-que-chegou-depois" })'); document.querySelector('[data-ac-aula="tecnica-dow"]').click(); });
    await p.waitForSelector('[data-curso-cap="tecnica-dow"]', { timeout: 15000 });
    assert.equal(await p.locator('[data-curso-cap]').count(), 1);
  });
});
