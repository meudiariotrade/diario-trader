'use strict';
// v1840: no CI, o texto da ficha do Laboratório sumia antes de salvar. Redesenhar a tela nunca apaga o que está no campo.
const { test } = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
test('Laboratório: redesenhar não apaga o texto do campo, mesmo sem aviso de digitação', { timeout: 90000 }, async () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.route('https://**', (r) => r.abort()); await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' }); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  const r = await p.evaluate(() => {
    tab = 'estudos'; ESV = 'eco'; EconomiaLab.state.tool = 'ficha'; render(); EconomiaLab.paint(); const q = (s) => document.querySelector(s), t = 'O consumo aumenta com a renda, mas em proporção menor. '.repeat(4), o = {};
    q('[data-uni-title]').value = 'Keynes'; q('[data-uni-text]').value = t; EconomiaLab.paint(); o.paint = [q('[data-uni-title]').value, q('[data-uni-text]').value === t];
    q('[data-uni-text]').value = t + 'x'; document.querySelector('.eco-root').classList.remove('eco-root'); render(); o.render = q('[data-uni-text]').value === t + 'x';
    q('[data-uni-text]').value = ''; q('[data-uni-text]').dispatchEvent(new Event('input', { bubbles: true })); EconomiaLab.paint(); o.limpo = q('[data-uni-text]').value; return o;
  });
  assert.deepEqual(r, { paint: ['Keynes', true], render: true, limpo: '' });
}));
