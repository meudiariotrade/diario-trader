'use strict';
// v1709: texto e barra sumiam no tema claro (Relógio do Ciclo e Cadeia Macro) e os degraus eram cortados no celular.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = (f) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x = +x / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('claro e escuro no celular: botões, barra e degraus legíveis e inteiros', { timeout: 180000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    for (const tema of ['light', 'dark']) {
      const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
      await p.addInitScript((t) => { try { localStorage.setItem('diario-theme', JSON.stringify(t)); } catch {} }, tema);
      await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
      await p.evaluate(([mf, rel]) => {
        const o = window.fetch, js = (x) => Promise.resolve(new Response(x, { headers: { 'content-type': 'application/json' } }));
        window.fetch = (u, i) => (/macro-fiscal\.json/.test(String(u?.url || u)) ? js(mf) : /v1\/extremos/.test(String(u?.url || u)) ? js(JSON.stringify({ ok: true, indices: [{ id: 'x', titulo: 'x', categoria: 'x', valor: 1, serie: [] }], anomalias: [], maquina: { eventos: [] } })) : o(u, i));
        DiarioRelogio._st.dados = JSON.parse(rel); document.getElementById('onb')?.remove(); DiarioRotas.navigate('mercado');
      }, [ler('dados-publicos/macro-fiscal.json'), ler('dados-publicos/relogio-ciclo.json')]);
      await p.locator('#app button', { hasText: /^Tempo$/ }).first().click();
      const cores = (s) => p.evaluate((q) => [...document.querySelectorAll(q)].map((e) => { const c = getComputedStyle(e); let f = e, b = c.backgroundColor; while (/, 0(\.\d+)?\)$/.test(b) && f.parentElement) { f = f.parentElement; b = getComputedStyle(f).backgroundColor; } let pai = e.parentElement, bp = getComputedStyle(pai).backgroundColor; while (/, 0(\.\d+)?\)$/.test(bp) && pai.parentElement) { pai = pai.parentElement; bp = getComputedStyle(pai).backgroundColor; } return { t: e.textContent.trim().slice(0, 20), tx: c.webkitTextFillColor, b, bp, alt: e.scrollHeight - e.clientHeight }; }), s);
      await p.locator('[data-mt-modo=relogio]').click(); await p.waitForSelector('[data-rc-raiz]'); await p.waitForTimeout(600);
      for (const x of await cores('.rc-play,[data-rc-pais]')) assert.ok(contraste(x.tx, x.b) >= 4.5, `${tema} ${x.t}: ${x.tx} em ${x.b}`);
      const [eua, br] = await cores('[data-rc-pais]'); assert.notEqual(eua.b, br.b, 'o país escolhido tem de se destacar');
      for (const x of await cores('.rc-b i')) assert.ok(contraste(x.b, x.bp) >= 1.9, `${tema} barra ${x.b} em ${x.bp}`);
      await p.locator('[data-mt-modo=cadeia_macro]').click(); await p.waitForSelector('.cm-degrau'); await p.waitForTimeout(600);
      for (const x of await cores('[data-cm-refresh],[data-cm-png],[data-cm-tg],.cm-degrau')) { assert.ok(contraste(x.tx, x.b) >= 4.5, `${tema} ${x.t}: ${x.tx} em ${x.b}`); assert.ok(x.alt <= 1, `${tema} ${x.t} cortado em ${x.alt}px`); }
      assert.equal(await p.locator('.cm-degrau').count(), 6); assert.doesNotMatch(await p.locator('.cm-raiz').innerText(), /\d{4}-\d{2}-\d{2}/);
      await p.close();
    }
  });
});
