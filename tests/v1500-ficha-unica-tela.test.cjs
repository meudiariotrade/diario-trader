'use strict';
/* v1500 — Ficha do ativo única no detalhe do Rankings: as áreas da ficha viram sub-abas, sem estouro em 390 e 1440 px. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

const SAIDA = path.resolve(__dirname, '../test-results');

async function abrirRankings(browser, base, vp) {
  const page = await browser.newPage({ viewport: vp, hasTouch: vp.width < 600, serviceWorkers: 'block' });
  const vazio = r => r.fulfill({ json: {} });
  await page.route('**/dados-publicos/**', vazio);
  await page.route('**/v1/**', vazio);
  await page.route('**/v1/cvm-historico**', r => r.fulfill({ json: { ok: true, nome: 'PETROBRAS', anos: { 2024: { fco: 1.9e11, imob: 8.6e11, acoes: 12888732761 }, 2025: { fco: 2.00333e11, da: 8.4388e10, imob: 9.1e11, acoes: 12888732761 } } } }));
  await page.route('**/ficha-test', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/analises.css"></head><body></body></html>' }));
  await page.goto(base + '/ficha-test');
  await page.addScriptTag({ url: base + '/analises-plus.js' });
  await page.addScriptTag({ url: base + '/src/shared/ficha-ativo.js' });
  await page.addScriptTag({ url: base + '/src/shared/caixa-real-v1496.js' });
  await page.evaluate(() => {
    window.DiarioScreeners = { universo: async () => ({ rows: [{ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petróleo e Gás', preco_referencia: 45, valor_mercado: 580e9, pl: 4.1, pvp: 1.1, dividend_yield: 12, roe: 25 }] }) };
    /* Igual ao DiarioAnalises do app: prepara a busca e entra no Rankings. */
    window.DiarioAnalises = { abrirBusca949(tipo, id) { if (!DiarioAnalisesPlus.prepararBusca949(tipo, id)) return false; DiarioAnalisesPlus.enter('rankpro'); return true; } };
    window.irPara = () => {};
    document.body.insertAdjacentHTML('beforeend', DiarioAnalisesPlus.view('rankpro'));
    DiarioAnalisesPlus.enter('rankpro');
  });
  await expect(page.locator('[data-ap-ativo="PETR4"]:visible').first()).toBeVisible({ timeout: 15000 });
  return page;
}
const estouro = page => page.evaluate(() => {
  const vw = innerWidth, out = [];
  for (const el of document.querySelectorAll('#ap-root *')) {
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    let rolagem = false; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/auto|scroll/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2) { rolagem = true; break; } }
    if (r.right > vw + 2 && !rolagem && out.length < 5) out.push(el.tagName + '.' + String(el.className).slice(0, 30));
  }
  return { doc: document.documentElement.scrollWidth - vw, out };
});

for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test('ficha única PETR4 em ' + vp.width + 'px: abrir a ficha leva ao Rankings e cada área tem sua sub-aba', { timeout: 120000 }, async () => withApp(async (browser, base) => {
    const page = await abrirRankings(browser, base, vp);
    /* Abrir a ficha (o mesmo caminho do toque longo em Mercado) cai no detalhe do Rankings, sem a folha. */
    await page.evaluate(() => DiarioFicha.abrir('PETR4'));
    await expect(page.locator('.ap-hero h2')).toContainText('PETR4', { timeout: 15000 });
    assert.equal(await page.locator('#fa-sheet').count(), 0, 'a folha antiga não deve abrir para PETR4');
    const abas = page.locator('#ap-root [role="tablist"] [role="tab"]');
    const nomes = await abas.evaluateAll(xs => xs.map(x => x.getAttribute('data-ap-sub')));
    for (const s of ['visao', 'tec', 'ev', 'ops']) assert.ok(nomes.includes(s), 'falta a sub-aba ' + s + ' (tem: ' + nomes.join(', ') + ')');
    assert.equal(await page.locator('#ap-root nav[role="tablist"]').count(), 0, 'sub-abas não podem ser <nav>');
    fs.mkdirSync(SAIDA, { recursive: true });
    for (const s of ['visao', 'tec', 'ev', 'ops']) {
      await page.locator('#ap-root [data-ap-sub="' + s + '"]').first().click();
      await expect(page.locator('#ap-root [data-ap-sub="' + s + '"]').first()).toHaveAttribute('aria-selected', 'true');
      const host = page.locator('#ap-root [data-fa-host]');
      await expect(host).toHaveCount(1, { timeout: 15000 });
      if (s !== 'visao') {
        await expect(host).toHaveAttribute('data-fa-aba', new RegExp('(^| )' + s + '( |$)'));
        await expect(host.locator('.fa-sec[data-fa-aba="' + s + '"]').first()).toBeVisible({ timeout: 15000 });
        const fora = await host.locator('.fa-sec').evaluateAll((xs, a) => xs.filter(x => x.getAttribute('data-fa-aba') !== a && x.offsetParent !== null).map(x => x.getAttribute('data-fa-sec')), s);
        assert.deepEqual(fora, [], 'na sub-aba ' + s + ' aparecem áreas de outra sub-aba');
      }
      const e = await estouro(page);
      assert.ok(e.doc <= 2, s + ': documento estoura ' + e.doc + 'px');
      assert.deepEqual(e.out, [], s + ': elementos fora da tela');
      await page.screenshot({ path: path.join(SAIDA, 'v810-ficha-unica-' + s + '-' + vp.width + '.png'), fullPage: false });
    }
    /* Caixa real: ponte, cenários e debate abertos direto na sub-aba, sem botão e sem tela por cima. */
    await page.locator('#ap-root [data-ap-sub="caixa"]').first().click();
    const cx = page.locator('#ap-root [data-cxr-aberto] .cxr.cxr-in');
    await expect(cx).toBeVisible({ timeout: 15000 });
    assert.equal(await page.locator('#ap-root [data-cxr-abrir]').count(), 0, 'o botão Abrir ponte não deve aparecer na sub-aba');
    assert.equal(await page.locator('.cxr-ov').count(), 0, 'sem tela por cima');
    await expect(cx.locator('.cxr-tag-dado').first()).toBeVisible();
    const campo = cx.locator('input[data-cxr-l="capexFora"]');
    await campo.fill('1000'); await campo.press('Tab');
    await expect(campo.locator('xpath=ancestor::div[contains(@class,"cxr-l")]').locator('.cxr-tag')).toHaveText('você');
    const ec = await estouro(page);
    assert.ok(ec.doc <= 2, 'caixa: documento estoura ' + ec.doc + 'px');
    assert.deepEqual(ec.out, [], 'caixa: elementos fora da tela');
    await page.screenshot({ path: path.join(SAIDA, 'v810-ficha-unica-caixa-' + vp.width + '.png'), fullPage: false });
    /* O mesmo nó da ficha volta depois de trocar de sub-aba (os dados não são recalculados). */
    await page.locator('#ap-root [data-ap-sub="ev"]').first().click();
    await expect(page.locator('#ap-root [data-fa-host]')).toHaveCount(1, { timeout: 15000 });
    const antes = await page.evaluate(() => { const h = document.querySelector('#ap-root [data-fa-host]'); h.__marca = 1; return !!h; });
    assert.ok(antes);
    await page.locator('#ap-root [data-ap-sub="tec"]').first().click();
    assert.equal(await page.evaluate(() => document.querySelector('#ap-root [data-fa-host]')?.__marca), 1, 'a ficha foi montada de novo ao trocar de sub-aba');
    /* v1501: índice também abre no detalhe do Rankings (sem folha), com as sub-abas sem fundamentos. */
    await page.evaluate(() => DiarioFicha.abrir('IBOV'));
    await expect(page.locator('.ap-hero h2')).toContainText('IBOV', { timeout: 15000 });
    assert.equal(await page.locator('#fa-sheet').count(), 0, 'a folha antiga não deve abrir para IBOV');
    await expect(page.locator('#ap-root [data-fa-host]')).toHaveCount(1, { timeout: 15000 });
    const abasIbov = await page.locator('#ap-root [role="tablist"] [role="tab"]').evaluateAll(xs => xs.map(x => x.getAttribute('data-ap-sub')));
    assert.deepEqual(abasIbov, ['visao', 'tec', 'ev', 'ops']);
    await page.close();
  }));
}
