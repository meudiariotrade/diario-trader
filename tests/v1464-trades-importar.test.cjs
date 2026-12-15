// v1464: Trades sem o card "Minhas modalidades" repetido e Importar como terceira aba de Trades (sem acender "Mais").
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
let pw = null; try { pw = require('playwright'); } catch {}
const temNavegador = !!pw && (() => { try { return fs.existsSync(pw.chromium.executablePath()) || !!process.env.CHROMIUM_PATH || fs.existsSync('/usr/bin/chromium'); } catch { return !!process.env.CHROMIUM_PATH; } })();

for (const [largura, altura] of [[390, 844], [1440, 900]]) {
  test(`v1464 Trades: modalidades uma vez só e Importar dentro de Trades (${largura}px)`, { skip: !temNavegador && 'sem navegador', timeout: 120000 }, async () => {
    const { withApp } = require('./helpers/app.cjs');
    await withApp(async (browser, base) => {
      const page = await browser.newPage({ viewport: { width: largura, height: altura }, serviceWorkers: 'block' });
      await page.route('https://**', (r) => r.abort());
      await page.goto(base + '/?demo=1', { waitUntil: 'load' });
      await page.locator('#splash').waitFor({ state: 'hidden' });
      page.setDefaultTimeout(8000);
      const capa = page.locator('[data-capa-abrir]');
      if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
      await page.evaluate(() => { const s = document.createElement('style'); s.textContent = '#ruimov{display:none!important}'; document.head.appendChild(s); });
      const estado = () => page.evaluate(() => ({
        tela: document.querySelector('#app:not(.v503-fantasma)')?.dataset.tela,
        menu: [...document.querySelectorAll('#v4-bnav button.on')].map((b) => b.dataset.dt393Route),
        titulo: document.querySelector('.dt393-title')?.textContent,
        abas: [...document.querySelectorAll('#app:not(.v503-fantasma) .v4-tools-head .v4-tabs button')].map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')),
        minhas: /Minhas modalidades/.test(document.querySelector('#app:not(.v503-fantasma)')?.textContent || ''),
        lateral: document.documentElement.scrollWidth - innerWidth,
      }));

      if (largura > 900) await page.evaluate(() => irPara('ops')); // no PC o menu de baixo dá lugar à barra lateral
      else await page.locator('#v4-bnav [data-dt393-route="ops"]').click();
      await page.waitForTimeout(900);
      await page.locator('#app .v4-tools-head [data-v4tool="mod"]').click();
      await page.waitForTimeout(900);
      let e = await estado();
      assert.equal(e.tela, 'ops');
      assert.equal(e.minhas, false, 'card "Minhas modalidades" repetido ainda aparece');
      assert.ok(e.abas.includes('Modalidades*'), JSON.stringify(e.abas));

      await page.locator('#app .v4-tools-head [data-v4tool="import"]').click();
      await page.waitForTimeout(1200);
      e = await estado();
      await page.screenshot({ path: `test-results/v1464-importar-${largura}.png` }).catch(() => {});
      assert.equal(e.tela, 'import');
      assert.deepEqual(e.menu, ['ops'], `Importar acendeu outra aba do menu: ${e.menu}`);
      assert.equal(e.titulo, 'Importar dados');
      assert.deepEqual(e.abas, ['Modalidades', 'Visão geral', 'Importar*']);
      assert.ok(e.lateral <= 0, 'rolagem lateral');

      await page.locator('#app .v4-tools-head [data-v4tool="geral"]').click();
      await page.waitForTimeout(1200);
      e = await estado();
      assert.equal(e.tela, 'ops');
      assert.deepEqual(e.menu, ['ops']);
      assert.ok(e.abas.includes('Visão geral*'), JSON.stringify(e.abas));
      await page.close();
    });
  });
}
