'use strict';
/* v1498 — Ficha do ativo com os dados extras (CVM/Bacen): sem estouro em 390 e 1440 px, mesmo layout. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

const C = '33000167000101';
const FICHAS = { versao: 1, tickers: { PETR4: C }, codigos: { CCRO3: { atual: 'PETR4', tipo: 'renome' } }, empresas: { [C]: {
  ltm: { ate: '2026-09-30', rec: 589940000000, luc: 140692000000, ebit: 201600000000 }, acoes: { n: 12888732761, data: '2026-09-30' },
  divida: { data: '2026-09-30', curto: 58860000000, longo: 303645000000, deb: 12000000000, cx: 62636000000 },
  ff: { pct: 61.21, acoes: 7889437525, on: 3478479815, pn: 4410957710 },
  acionistas: [{ nome: 'Banco Nacional de Desenvolvimento Econômico e Social - BNDES Participações', pct: 29.02, ctrl: 1 }, { nome: 'GQG Partners LLC', pct: 5.58 }],
  remuneracao: [{ orgao: 'Diretoria Estatutária', total: 29519772, membros: 8.92, fim: '2025-12-31' }],
  assembleia: { data: '2027-04-28', tipo: 'AGO/AGE' }, doc: { form: 'ITR', ref: '2026-09-30', em: '2026-11-10', link: 'https://www.rad.cvm.gov.br/ENET/x' } } } };
const BTC = { consenso: {}, btc: { PETR4: { qtd: 652618384, volBrl: 27489550359 } } };

async function abrirFicha(browser, base, vp) {
  const page = await browser.newPage({ viewport: vp, hasTouch: vp.width < 600, serviceWorkers: 'block' });
  await page.route('**/dados-publicos/fichas-extras-br.json', r => r.fulfill({ json: FICHAS }));
  await page.route('**/dados-publicos/consenso-btc.json', r => r.fulfill({ json: BTC }));
  await page.route('**/dados-publicos/cvm-releases.json', r => r.fulfill({ json: { itens: [] } }));
  await page.route('**/v1/analises-plus', r => r.fulfill({ json: {} }));
  await page.route('**/ficha-test', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>' }));
  await page.goto(base + '/ficha-test');
  await page.addScriptTag({ url: base + '/analises-plus.js' });
  await page.evaluate(() => {
    window.DiarioScreeners = { universo: async () => ({ rows: [{ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petróleo e Gás', preco_referencia: 45, valor_mercado: 580e9, pl: 4.1, pvp: 1.1, dividend_yield: 12, roe: 25 }] }) };
    document.body.innerHTML = DiarioAnalisesPlus.view('rankpro');
    DiarioAnalisesPlus.enter('rankpro');
  });
  const linha = page.locator('[data-ap-ativo="PETR4"]:visible').first();
  await expect(linha).toBeVisible({ timeout: 15000 });
  await linha.click();
  await expect(page.locator('.ap-hero h2')).toContainText('PETR4');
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
  test('ficha PETR4 em ' + vp.width + 'px: Perfil CVM e aluguel com dados da CVM, sem estouro', { timeout: 90000 }, async () => withApp(async (browser, base) => {
    const page = await abrirFicha(browser, base, vp);
    await page.locator('[data-ap-sub="empresa"]').click();
    const card = page.locator('section.ap-card', { hasText: 'Auditoria & Perfil CVM' });
    await expect(card).toContainText('Lucro 12m (ITR set/26)', { timeout: 15000 });
    await expect(card).toContainText('Dívida longo prazo (set/26)');
    await expect(card).toContainText('Principais acionistas (FRE)');
    await expect(card).toContainText('Próxima assembleia');
    await expect(card.locator('a', { hasText: 'Último ITR (set/26)' })).toHaveAttribute('href', /^https:\/\/www\.rad\.cvm\.gov\.br\//);
    let e = await estouro(page);
    assert.ok(e.doc <= 2, 'Empresa: documento estoura ' + e.doc + 'px');
    assert.deepEqual(e.out, [], 'Empresa: elementos fora da tela');
    await page.locator('[data-ap-sub="raiox"]').click();
    await expect(page.locator('#ap-root')).toContainText('Aluguel / Free float', { timeout: 15000 });
    e = await estouro(page);
    assert.ok(e.doc <= 2, 'Raio-X: documento estoura ' + e.doc + 'px');
    assert.deepEqual(e.out, [], 'Raio-X: elementos fora da tela');
    await page.close();
  }));
}
