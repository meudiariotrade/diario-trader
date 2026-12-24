const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), { withApp } = require('./helpers/app.cjs');
test('v1722: gráfico de resultado do Forex em US$, com verde e vermelho nos dois temas', { timeout: 120000 }, () => withApp(async (browser, base) => {
  for (const tema of ['dark', 'light']) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await p.addInitScript((t) => localStorage.setItem('diario-theme', JSON.stringify(t)), tema);
    await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
    const r = await p.evaluate(() => {
      S.trades = []; S.lanc = [];
      S.ops = [-3, 12, 44.35, -408.14].map((v, i) => ({ id: 'x' + i, s: 'XAUUSD', side: 'C', entry: '1', stop: '', target: '', lots: 1, rk: 0, st: 'closed', dt: `2026-09-2${i}T10:00`, dtx: `2026-09-2${i}T11:00`, x: '2', res: v, cost: 0 }));
      PER = 'all'; TIPO = 'F'; tab = 'stats'; ST.aba = 'geral'; render();
      return ['dia', 'tr'].map((k) => { const c = document.querySelector(`[data-pch=${k}]`).closest('.card'); return { txt: c.textContent, cor: [...c.querySelectorAll('rect')].map((x) => getComputedStyle(x).fill.match(/\d+/g).map(Number)) }; });
    });
    for (const g of r) {
      assert.match(g.txt, /média .?US\$/); assert.doesNotMatch(g.txt, /R\$/);
      const [perda, ganho] = g.cor;
      assert.ok(perda[0] > perda[1] + 60 && perda[0] > perda[2] + 60, tema + ': perda não está vermelha ' + perda);
      assert.ok(ganho[1] > ganho[0] + 60, tema + ': ganho não está verde ' + ganho);
    }
    await p.close();
  }
}));
test('v1722: placar troca de período com o Forex dentro, mesmo com o armazenamento cheio; bloco abre sem redesenhar a tela', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.evaluate(() => {
    const dia = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    S.lanc = []; S.ops = [[0, 10], [60, -20], [200, 30]].map(([n, v], i) => ({ id: 'x' + i, s: 'XAUUSD', side: 'C', entry: '1', lots: 1, rk: 0, st: 'closed', dt: dia(n) + 'T10:00', dtx: dia(n) + 'T10:30', x: '2', res: v, cost: 0 }));
    PER = 'all'; tab = 'stats'; STMOD = 'ex'; render();
  });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); }; });
  const n = () => p.evaluate(() => [document.querySelector('#v512-placar .on').textContent, +document.querySelectorAll('#v512-placar .v512-pl>div')[1].querySelector('dd').textContent]);
  const base0 = (await n())[1];
  await p.locator('[data-v512per="90"]').click(); assert.deepEqual(await n(), ['90 dias', base0 + 1]);
  await p.locator('[data-v512per="tudo"]').click(); assert.deepEqual(await n(), ['Tudo', base0 + 2]);
  await p.evaluate(() => { window.__marca = document.querySelector('#metamod'); });
  for (const k of ['hor', 'cmp', 'cus', 'news', 'slip']) {
    const d = p.locator(`details[data-nfer="${k}"]`); await d.locator('summary').click();
    await p.waitForFunction((x) => document.querySelector(`details[data-nfer="${x}"] > div`).textContent.trim().length > 10, k);
  }
  assert.equal(await p.evaluate(() => window.__marca.isConnected), true, 'a tela foi redesenhada');
  assert.match(await p.locator('details[data-nfer="hor"]').innerText(), /10h/);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('#app .hlp')].every((b) => b.offsetWidth >= 40)));
}));
