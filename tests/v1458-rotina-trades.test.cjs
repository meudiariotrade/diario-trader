// v1458: Rotina (níveis do plano, fase das regras, Abrir Checklist) e navegação de Trades no celular.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
let pw = null; try { pw = require('playwright'); } catch {}
const temNavegador = !!pw && (() => { try { return fs.existsSync(pw.chromium.executablePath()) || !!process.env.CHROMIUM_PATH || fs.existsSync('/usr/bin/chromium'); } catch { return !!process.env.CHROMIUM_PATH; } })();
const pular = !temNavegador && 'sem navegador';

async function abre(browser, base, { largura = 390, altura = 844, transicao = false } = {}) {
  const page = await browser.newPage({ viewport: { width: largura, height: altura }, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  // No celular a troca de aba usa document.startViewTransition, que o Playwright desliga (navigator.webdriver).
  if (transicao) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  await page.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-11T05:31:00Z')); // 02:31 em Brasília: fora da janela da trava
  await page.goto(base + '/?demo=1', { waitUntil: 'load' });
  await page.locator('#splash').waitFor({ state: 'hidden' });
  page.setDefaultTimeout(8000);
  const capa = page.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
  await page.evaluate(() => { const s = document.createElement('style'); s.textContent = '#ruimov{display:none!important}'; document.head.appendChild(s); });
  return page;
}
const menuAceso = (page) => page.evaluate(() => [...document.querySelectorAll('#v4-bnav button.on')].map((b) => b.dataset.dt393Route));
// Registra tudo o que o menu de baixo mostrou durante a troca de tela.
const gravaMenu = (page) => page.evaluate(() => {
  window.__menu = new Set(); const anota = () => document.querySelectorAll('#v4-bnav button.on').forEach((b) => window.__menu.add(b.dataset.dt393Route));
  window.__menuMo?.disconnect(); window.__menuMo = new MutationObserver(anota); window.__menuMo.observe(document.body, { subtree: true, childList: true, attributes: true }); anota();
});
const menuVisto = (page) => page.evaluate(() => { window.__menuMo?.disconnect(); return [...window.__menu]; });

for (const largura of [390, 1440]) {
  test(`v1458 Rotina: níveis em reais com nome, fase da regra inteira e Abrir Checklist (${largura}px)`, { skip: pular, timeout: 120000 }, async () => {
    const { withApp } = require('./helpers/app.cjs');
    await withApp(async (browser, base) => {
      const page = await abre(browser, base, { largura, altura: largura > 900 ? 900 : 844 });
      await page.evaluate(() => {
        window.DiarioNiveis.set('ABEV3', { entrada: 11.77, stop: 10.32, alvos: [12, 12.31, 12.58], origem: 'tecnico' });
        window.DiarioNiveis.set('WINZ26', { entrada: 128500, stop: 128100, alvos: [129000], origem: 'fibo' });
      });
      await page.evaluate(() => { tab = 'dia'; render(); });
      await page.waitForTimeout(800);

      const niv = await page.evaluate(() => {
        const box = document.querySelector('#app:not(.v503-fantasma) .v825-niv');
        const linha = (tk) => { const r = box.querySelector(`[data-tk="${tk}"]`).closest('.v825-niv-row'); return [...r.querySelectorAll('.v825-niv-v')].map((v) => v.querySelector('dt').textContent + '=' + v.querySelector('dd').textContent); };
        return { tabela: !!box.querySelector('table'), abev: linha('ABEV3'), win: linha('WINZ26'), sobra: box.scrollWidth - box.clientWidth, pagina: document.documentElement.scrollWidth - innerWidth };
      });
      assert.equal(niv.tabela, false);
      assert.deepEqual(niv.abev, ['Entrada=R$ 11,77', 'Stop=R$ 10,32', 'Alvo 1=R$ 12,00', 'Alvo 2=R$ 12,31', 'Alvo 3=R$ 12,58']);
      assert.ok(niv.win[0].startsWith('Entrada=') && niv.win[0].endsWith(' pts') && !niv.win[0].includes('R$'), niv.win.join());
      assert.ok(niv.win.some((x) => x.startsWith('Alvo=') && x.endsWith(' pts')), niv.win.join());
      assert.ok(niv.sobra <= 0 && niv.pagina <= 0, `níveis transbordam: ${niv.sobra}/${niv.pagina}`);

      await page.evaluate(() => scrollTo(0, 0));
      await page.locator('#app [data-rotina-preparo]:visible').first().click();
      /* espera a tela parar de se redesenhar (no CI carregado pode passar de 2 s) */
      await page.waitForTimeout(600);
      await page.evaluate(() => new Promise((ok) => {
        let t = 0; const quieto = () => { clearTimeout(t); t = setTimeout(fim, 900); };
        const fim = () => { document.removeEventListener('diario:render', quieto); ok(); };
        document.addEventListener('diario:render', quieto); quieto(); setTimeout(fim, 5000);
      }));
      let chk = null;
      const prazoChk = Date.now() + 6500;
      while (Date.now() < prazoChk) {
        chk = await page.evaluate(() => { const r = document.querySelector('#app:not(.v503-fantasma) .dt393-checklist').getBoundingClientRect(); return { y: scrollY, topo: r.top, fim: r.bottom, alto: innerHeight, trava: !!document.getElementById('gateov') }; });
        if (chk.trava || (chk.topo < chk.alto - 80 && chk.fim > 80)) break;
        await page.waitForTimeout(250);
      }
      assert.ok(chk.trava || (chk.topo < chk.alto - 80 && chk.fim > 80), `Abrir Checklist não levou ao checklist: ${JSON.stringify(chk)}`);

      await page.evaluate(() => scrollTo(0, 0));
      await page.locator('#app [data-chk932-org]:visible').first().click();
      await page.waitForTimeout(400);
      const fases = await page.evaluate(() => [...document.querySelectorAll('#app:not(.v503-fantasma) select[data-dt393-rule-phase]')].filter((s) => s.offsetParent).map((s) => {
        const c = getComputedStyle(s); return { cls: s.className, h: s.getBoundingClientRect().height, fs: parseFloat(c.fontSize), lh: parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.2, pt: parseFloat(c.paddingTop), pb: parseFloat(c.paddingBottom), largo: s.scrollWidth - s.clientWidth };
      }));
      assert.ok(fases.length > 0, 'nenhuma regra visível no modo Organizar');
      for (const f of fases) {
        assert.ok(f.h >= 40, `altura ${f.h}`);
        assert.ok(f.pt + f.pb + f.lh <= f.h, `texto cortado: ${JSON.stringify(f)}`);
        assert.ok(f.largo <= 0, `texto cortado na largura: ${JSON.stringify(f)}`);
      }
      // "Durante" é o maior texto: troca a fase e confere de novo a largura.
      await page.locator('#app select[data-dt393-rule-phase]:visible').first().selectOption('during');
      await page.waitForTimeout(400);
      const durante = await page.evaluate(() => [...document.querySelectorAll('#app:not(.v503-fantasma) select[data-dt393-rule-phase]')].filter((s) => s.offsetParent && s.value === 'during').map((s) => s.scrollWidth - s.clientWidth));
      assert.ok(durante.every((x) => x <= 0), `"Durante" cortado: ${durante}`);
      await page.screenshot({ path: `test-results/v1458-rotina-${largura}.png`, fullPage: true }).catch(() => {});
      await page.close();
    });
  });
}

for (const transicao of [false, true]) {
  test(`v1458 Trades: menu e barra Hoje/Histórico/Desempenho ficam em Trades (transição ${transicao ? 'ligada' : 'desligada'})`, { skip: pular, timeout: 120000 }, async () => {
    const { withApp } = require('./helpers/app.cjs');
    await withApp(async (browser, base) => {
      const page = await abre(browser, base, { transicao });
      const vai = async (acao) => { await gravaMenu(page); await acao(); await page.waitForTimeout(900); return menuVisto(page); };
      const opsnav = () => page.evaluate(() => [...document.querySelectorAll('#app:not(.v503-fantasma) .org-opsnav button')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')));
      const titulo = () => page.evaluate(() => document.querySelector('.dt393-title')?.textContent);

      await vai(() => page.locator('#v4-bnav [data-dt393-route="ops"]').click());
      assert.deepEqual(await opsnav(), ['Hoje*', 'Histórico', 'Desempenho'], 'barra Hoje/Histórico/Desempenho ausente ao entrar em Trades');

      let visto = await vai(() => page.locator('#app .org-opsnav button', { hasText: 'Histórico' }).click());
      assert.deepEqual(visto, ['ops'], `Histórico passou por outra aba do menu: ${visto}`);
      assert.deepEqual(await menuAceso(page), ['ops']);
      assert.equal(await titulo(), 'Trades');

      visto = await vai(() => page.locator('#app .org-opsnav button', { hasText: 'Hoje' }).click());
      assert.deepEqual(visto, ['ops'], `Hoje passou por outra aba do menu: ${visto}`);
      assert.deepEqual(await opsnav(), ['Hoje*', 'Histórico', 'Desempenho']);

      visto = await vai(() => page.locator('#app .org-opsnav button', { hasText: 'Desempenho' }).click());
      assert.deepEqual(visto, ['ops'], `Desempenho acendeu outra aba do menu: ${visto}`);

      await page.evaluate(() => { tab = 'trades'; render(); });
      await page.waitForTimeout(900);
      visto = await vai(() => page.locator('#v4-subnav button', { hasText: 'Números' }).first().click());
      assert.deepEqual(visto, ['ops'], `Números acendeu outra aba do menu: ${visto}`);
      assert.equal(await titulo(), 'Trades');
      assert.deepEqual(await opsnav(), ['Hoje', 'Histórico', 'Desempenho*'], 'v1723: as três barras ficam em todas as telas de Trades');

      visto = await vai(() => page.locator('#v4-subnav button', { hasText: 'Todas' }).first().click());
      assert.deepEqual(visto, ['ops'], `Todas acendeu outra aba do menu: ${visto}`);
      assert.deepEqual(await opsnav(), ['Hoje', 'Histórico', 'Desempenho*']);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'rolagem lateral');
      await page.close();
    });
  });
}
