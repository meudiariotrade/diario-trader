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
  await page.clock.setFixedTime(new Date('2026-12-11T05:31:00Z')); // 02:31 em Brasília: fora da janela da trava
  await page.goto(base + '/?demo=1', { waitUntil: 'load' });
  await page.locator('#splash').waitFor({ state: 'hidden' });
  page.setDefaultTimeout(8000);
  const capa = page.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
  await page.addStyleTag({ content: '#ruimov{display:none!important}' });
  return page;
}
// O app avisa 'diario:render' na window (03-render-e-operacoes.js); ouvir no document
// nunca recebia o aviso e o "quieto" virava só uma espera fixa de 900ms — um redesenho
// atrasado do CI caía no meio dos fills e apagava um campo (flaky de 15/12, runs #2691/#2700).
const quieto = (page, ms = 900, teto = 5000) => page.evaluate(([ms, teto]) => new Promise((ok) => {
  let t = 0; const q = () => { clearTimeout(t); t = setTimeout(fim, ms); };
  const fim = () => { window.removeEventListener('diario:render', q); ok(); };
  window.addEventListener('diario:render', q); q(); setTimeout(fim, teto);
}), [ms, teto]);
// Preenche e confere no editor real; se um redesenho trocar o campo no meio, preenche de novo.
const preenche = async (page, campo, valor) => {
  for (let i = 0; i < 3; i++) {
    await page.locator(`#app #v789-plano [data-v789-field="${campo}"]:visible`).first().fill(valor);
    const atual = await page.evaluate((c) => document.querySelector(`#app:not(.v503-fantasma) #v789-plano [data-v789-field="${c}"]`)?.value, campo);
    if (atual === valor) return;
    await quieto(page);
  }
  throw new Error(`campo ${campo} não segurou o valor ${valor}`);
};
const focoTela = (page) => page.evaluate(() => [...document.querySelectorAll('#app:not(.v503-fantasma) #v789-plano [data-v789-mode]')].filter((b) => b.classList.contains('on')).map((b) => b.dataset.v789Mode).sort());
const focoSalvo = (page) => page.evaluate(() => {
  const raiz = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); const d = S.days[raiz?.dataset.v789Day] || {};
  return [...((((typeof MDM != 'undefined' && MDM === 'us') ? d.us : d) || {}).pl2?.mods || [])].sort();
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
      for (const nome of ['Day trade', 'Opções']) {
        await page.locator('#app #v789-plano [data-v789-mode]:visible', { hasText: nome }).first().click();
        await page.waitForTimeout(250);
      }
      const logo = await focoTela(page);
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

      // v1471: "Salvar plano" no modo EUA grava meta, perda máxima e viés no dia certo.
      await preenche(page, 'metaDia', '300');
      await preenche(page, 'maxP', '150');
      await page.locator('#app #v789-plano select[data-v789-field="vies"]:visible').first().selectOption('compra');
      await page.locator('#app #v789-plano [data-v789-action="save"]:visible').first().click();
      await quieto(page);
      await page.evaluate(() => render());
      await quieto(page);
      const plano = await page.evaluate(() => {
        const raiz = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); const d = ((S.days[raiz.dataset.v789Day] || {}).us) || {};
        const campo = (k) => raiz.querySelector(`[data-v789-field="${k}"]`)?.value;
        return { meta: d.metaDia, maxP: d.maxP, vies: d.pl2?.vies, mods: d.pl2?.mods, tela: [campo('metaDia'), campo('maxP'), campo('vies')] };
      });
      assert.deepEqual(plano, { meta: 300, maxP: 150, vies: 'compra', mods: ['dt'], tela: ['300', '150', 'compra'] }, 'Salvar plano não guardou no modo EUA');

      // Mesmo toque no modo Brasil (o de cima era o modo EUA, que o app usa à noite).
      await page.evaluate(() => { mdmSet('br'); render(); });
      await quieto(page);
      await page.evaluate(() => { const r = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); r.closest('details.v810-more').open = true; r.open = true; r.scrollIntoView({ block: 'center' }); });
      await page.locator('#app #v789-plano [data-v789-mode]:visible', { hasText: 'Swing' }).first().click();
      await page.waitForTimeout(250);
      await page.evaluate(() => render());
      await quieto(page);
      assert.ok((await focoTela(page)).includes('sw'), 'Swing não ficou marcado no modo Brasil');
      assert.ok((await focoSalvo(page)).includes('sw'), 'Swing não foi salvo no modo Brasil');

      fs.mkdirSync('test-results', { recursive: true });
      await page.evaluate(() => { const r = document.querySelector('#app:not(.v503-fantasma) #v789-plano'); r.closest('details.v810-more').open = true; r.open = true; r.scrollIntoView({ block: 'center' }); });
      await page.screenshot({ path: `test-results/v1466-foco-${largura}.png` });
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(sobra <= 0, `tela anda para o lado: ${sobra}`);
      await page.close();
    });
  });
}
