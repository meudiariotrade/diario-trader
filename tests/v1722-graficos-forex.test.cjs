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
