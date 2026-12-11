// v1466: Início sem "Atalhos rápidos" que não abriam nada; Foco operacional da Rotina aceita a escolha e salva.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
let pw = null; try { pw = require('playwright'); } catch {}
const temNavegador = !!pw && (() => { try { return fs.existsSync(pw.chromium.executablePath()) || !!process.env.CHROMIUM_PATH || fs.existsSync('/usr/bin/chromium'); } catch { return !!process.env.CHROMIUM_PATH; } })();
const pular = !temNavegador && 'sem navegador';

async function abre(browser, base, { largura = 390, altura = 844 } = {}) {
  const page = await browser.newPage({ viewport: { width: largura, height: altura }, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  await page.route('https://**', (r) => r.abort());
  page.on('pageerror', (e) => console.log('v1466 pageerror', String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.text().startsWith('v1466')) console.log('PAGE', m.text().slice(0, 400)); });
  await page.clock.setFixedTime(new Date('2026-12-11T05:31:00Z')); // 02:31 em Brasília: fora da janela da trava
  await page.goto(base + '/?demo=1', { waitUntil: 'load' });
  await page.locator('#splash').waitFor({ state: 'hidden' });
  page.setDefaultTimeout(8000);
  const capa = page.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
  await page.addStyleTag({ content: '#ruimov{display:none!important}' });
  return page;
}
const quieto = (page, ms = 900, teto = 5000) => page.evaluate(([ms, teto]) => new Promise((ok) => {
  let t = 0; const q = () => { clearTimeout(t); t = setTimeout(fim, ms); };
  const fim = () => { document.removeEventListener('diario:render', q); ok(); };
  document.addEventListener('diario:render', q); q(); setTimeout(fim, teto);
}), [ms, teto]);
const focoTela = (page) => page.evaluate(() => [...document.querySelectorAll('#app:not(.v503-fantasma) #v789-plano [data-v789-mode]')].filter((b) => b.classList.contains('on')).map((b) => b.dataset.v789Mode).sort());
const focoSalvo = (page) => page.evaluate(() => {
  const raiz = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); const d = S.days[raiz?.dataset.v789Day] || {};
  return [...(((Tt() ? d.us : d) || {}).pl2?.mods || [])].sort();
});

for (const largura of [390, 1440]) {
  test(`v1466 Início sem Atalhos rápidos e Foco operacional que marca e salva (${largura}px)`, { skip: pular, timeout: 120000 }, async () => {
    const { withApp } = require('./helpers/app.cjs');
    await withApp(async (browser, base) => {
      const page = await abre(browser, base, { largura, altura: largura > 900 ? 900 : 844 });
      await page.evaluate(() => { tab = 'home'; render(); });
      await quieto(page);
      const inicio = await page.evaluate(() => ({ tela: document.querySelector('#app:not(.v503-fantasma)')?.textContent || '', ia: !!document.querySelector('#app:not(.v503-fantasma) .dt975-iacard') }));
      assert.ok(!inicio.tela.includes('Atalhos rápidos (Terminal'), 'Atalhos rápidos ainda aparece no Início');

      await page.evaluate(() => { tab = 'dia'; render(); });
      await quieto(page);
      // Abre "Editar preparação do dia" como no celular: gaveta de fora e depois o editor.
      await page.locator('#app details.v810-more:has(#v789-plano) > summary:visible').first().click();
      await page.waitForTimeout(250);
      await page.locator('#app #v789-plano > summary:visible').first().click();
      await page.waitForTimeout(300);
      if (process.env.SONDA) await page.evaluate(() => {
        window.__log1466 = [];
        const tg = DOMTokenList.prototype.toggle; DOMTokenList.prototype.toggle = function (...a) { const r = tg.apply(this, a); try { if (a[0] === 'on' && this.contains !== undefined && (this.value || '').includes('btn s')) window.__log1466.push(['toggle', r, (new Error().stack || '').split('\n').slice(1, 5).join(' | ')]); } catch {} return r; };
        if (typeof window.render === 'function') { const rr = window.render; window.render = function (...a) { window.__log1466.push(['render', (new Error().stack || '').split('\n').slice(1, 6).join(' | ')]); return rr.apply(this, a); }; }
        const sv = window.save; if (typeof sv === 'function') window.save = function (...a) { window.__log1466.push(['save', JSON.stringify(S.days['2026-12-11']?.us?.pl2?.mods || null)]); return sv.apply(this, a); };
        addEventListener('click', (e) => window.__log1466.push(['click-window', e.target?.dataset?.v789Mode || e.target?.tagName]), true);
      });
      for (const nome of ['Day trade', 'Opções']) {
        await page.locator('#app #v789-plano [data-v789-mode]:visible', { hasText: nome }).first().click();
        await page.waitForTimeout(250);
      }
      const logo = await focoTela(page);
      if (process.env.SONDA) console.log('v1466 log', largura, JSON.stringify(await page.evaluate(() => window.__log1466)));
      if (process.env.SONDA) console.log('v1466 sonda', JSON.stringify(await page.evaluate(async () => {
        const src = [...document.scripts].map((x) => x.src).filter((x) => /camadas|app-layers/.test(x));
        const txt = await Promise.all(src.map((u) => fetch(u).then((r) => r.text()).then((t) => t.includes('salvaFoco1466')).catch((e) => String(e))));
        return { D: typeof D == 'string' ? D : null, loc: typeof loc == 'function' ? loc() : null, dia: document.querySelector('#app:not(.v503-fantasma) #v789-plano')?.dataset.v789Day, MDM: typeof MDM != 'undefined' ? MDM : null, save: typeof save, src, txt,
          mods: Object.entries(S.days).filter(([, d]) => d.pl2?.mods || d.us?.pl2?.mods).map(([k, d]) => [k, d.pl2?.mods, d.us?.pl2?.mods]), erros: window.__erros1466 };
      })));
      const diag = await page.evaluate(() => { const b = document.querySelector('#app:not(.v503-fantasma) #v789-plano [data-v789-mode="dt"]'); const r = b.getBoundingClientRect(); const em = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { topo: em?.outerHTML.slice(0, 160), on: b.className, aberto: b.closest('#v789-plano').open }; });
      console.log('v1466 diag', largura, JSON.stringify({ logo, diag }));
      assert.deepEqual(logo, ['dt', 'op'], `escolha não ficou marcada: ${JSON.stringify(diag)}`);

      await quieto(page);
      await page.evaluate(() => render());
      await quieto(page);
      assert.deepEqual(await focoTela(page), ['dt', 'op'], 'escolha sumiu quando a tela se redesenhou');
      assert.deepEqual(await focoSalvo(page), ['dt', 'op'], 'escolha não foi salva');

      // Desmarca uma e confere que salva também.
      await page.evaluate(() => { const r = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); r.closest('details.v810-more').open = true; r.open = true; r.scrollIntoView({ block: 'center' }); });
      await page.locator('#app #v789-plano [data-v789-mode]:visible', { hasText: 'Opções' }).first().click();
      await page.waitForTimeout(250);
      await page.evaluate(() => render());
      await quieto(page);
      assert.deepEqual(await focoSalvo(page), ['dt']);
      assert.deepEqual(await focoTela(page), ['dt']);

      fs.mkdirSync('test-results', { recursive: true });
      await page.evaluate(() => { const r = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); r.closest('details.v810-more').open = true; r.open = true; r.scrollIntoView({ block: 'center' }); });
      await page.screenshot({ path: `test-results/v1466-foco-${largura}.png` });
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(sobra <= 0, `tela anda para o lado: ${sobra}`);
      await page.close();
    });
  });
}
