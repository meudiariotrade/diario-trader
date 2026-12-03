const { test } = require('node:test');
const assert = require('node:assert/strict');
const { withApp } = require('./helpers/app.cjs');

test('v1227: Análises mobile (390px) sem estouro horizontal nem botões cortados nas 6 sub-abas', { timeout: 90000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/?demo=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof render === 'function', { timeout: 15000 });
  await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.evaluate(() => {
    if (typeof irPara === 'function') irPara('analises');
    else { tab = 'analises'; render(); }
  });
  await p.waitForTimeout(400);

  const subs = ['rankpro', 'radar', 'tecnico-br', 'teses', 'opcoes', 'pesquisa'];
  for (const subId of subs) {
    await p.evaluate((id) => {
      const btn = document.querySelector(`[data-an-sub="${id}"]`);
      if (btn) btn.click();
    }, subId);
    await p.waitForTimeout(350);

    const check = await p.evaluate(() => {
      const vw = window.innerWidth;
      const app = document.querySelector('#app:not(.v503-fantasma)');
      const docOverflow = document.documentElement.scrollWidth - vw;
      const appOverflow = app ? app.scrollWidth - app.clientWidth : 0;
      const hIssues = [];
      const clipIssues = [];

      const isInHScroll = (el) => {
        let cur = el.parentElement;
        while (cur && cur !== document.body) {
          const cs = getComputedStyle(cur);
          if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) return true;
          cur = cur.parentElement;
        }
        return false;
      };

      if (app) {
        for (const el of app.querySelectorAll('*')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;

          if (r.right > vw + 4 && !isInHScroll(el)) {
            const isHScroller = cs.overflowX === 'auto' || cs.overflowX === 'scroll';
            if (!isHScroller && hIssues.length < 5) {
              hIssues.push(`${el.tagName.toLowerCase()}.${String(el.className || '').slice(0, 30)} right=${Math.round(r.right)}`);
            }
          }
          if ((el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && r.height > 0) {
            if (el.scrollHeight > el.clientHeight + 8 && cs.overflowY !== 'visible' && clipIssues.length < 5) {
              clipIssues.push(`${el.tagName.toLowerCase()}.${String(el.className || '').slice(0, 30)} ${Math.round(el.clientHeight)}/${Math.round(el.scrollHeight)}`);
            }
          }
        }
      }
      return { docOverflow, appOverflow, hIssues, clipIssues };
    });

    assert.ok(check.docOverflow <= 2, `Sub-aba ${subId}: docOverflow=${check.docOverflow}px`);
    assert.ok(check.appOverflow <= 2, `Sub-aba ${subId}: appOverflow=${check.appOverflow}px`);
    assert.deepEqual(check.hIssues, [], `Sub-aba ${subId}: elementos vazando 390px: ${check.hIssues.join(', ')}`);
    assert.deepEqual(check.clipIssues, [], `Sub-aba ${subId}: botões cortados: ${check.clipIssues.join(', ')}`);

    if (subId === 'opcoes') {
      await p.evaluate(() => {
        if (typeof irPara === 'function') irPara('analises');
        else { tab = 'analises'; render(); }
      });
      await p.waitForTimeout(300);
    }
  }

  await p.close();
}));
