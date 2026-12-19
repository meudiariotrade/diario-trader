'use strict';
/* v1633 — Ficha do ativo com os blocos novos (trimestres, proventos, pares do segmento, insiders, eventos, fundos):
 * aparecem nas sub-abas certas e não estouram a tela em 390 e 1440 px. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

const C = '33000167000101';
const tri = ['2026-09-30', '2026-06-30', '2026-03-31', '2025-12-31', '2025-09-30', '2025-06-30', '2025-03-31', '2024-12-31', '2024-09-30']
  .map((t, i) => ({ t, rec: 169e9 - i * 4e9, ebit: 59e9 - i * 2e9, luc: 39e9 - i * 3e9, div: 362e9, cx: 62e9, pl: 505e9, ...(t.endsWith('12-31') ? { q4: 1 } : {}) }));
const COMPLETAS = { versao: 1, gerado_em: '2026-12-19T07:00:00Z', tickers: { PETR4: C, PRIO3: 'c2' }, empresas: {
  [C]: { tri, seg: 'Petróleo. Gás e Biocombustíveis / Petróleo. Gás e Biocombustíveis / Exploração. Refino e Distribuição',
    prov: [{ tipo: 'Dividendo', cl: '4', com: '2026-12-07', pag: '2099-12-23', v: 1.21035949, ref: 'Anual/2026' }, { tipo: 'JCP', cl: '4', com: '2026-08-21', pag: '2026-11-20', v: 0.47, ref: '2T26' }],
    spl: [{ tipo: 'DESDOBRAMENTO', com: '2025-03-10', f: 100 }],
    ev: [{ d: '2026-07-30', tipo: 'Recompra', txt: 'Aquisição de Ações de Emissão da Própria Companhia com um texto bem comprido para testar a quebra de linha na tela do celular', cat: 'Fato Relevante', link: 'https://www.rad.cvm.gov.br/ENET/x' }],
    ins: [{ m: '2026-11', c: 23407, v: 0, g: { dir: { c: 23407 } } }, { m: '2026-07', c: 1e8, v: 2009981289, g: { ctrl: { v: 2009981289 }, cia: { c: 1e8 } } }],
    deb: [{ venc: '2029-09-15', valor: 3e9, idx: 'IPCA + 6,1% a.a.', serie: '1ª', em: '2024-09-15' }] },
  c2: { seg: 'Petróleo. Gás e Biocombustíveis / Petróleo. Gás e Biocombustíveis / Exploração. Refino e Distribuição' } } };
const FUNDOS = { meses: ['Mai/26', 'Jun/26', 'Jul/26', 'Ago/26'], gerado_em: '2026-12-15', fonte: 'CVM CDA', ativos: { PETR4: { nf: 467, dnf: -163, vm: 25449.4, dvm: -24.4, f: [{ n: 'OPPORTUNITY EXM', p: [27.33, 28.65, 32.41, 34.73], d: 7.4 }] } } };

async function abrirFicha(browser, base, vp) {
  const page = await browser.newPage({ viewport: vp, hasTouch: vp.width < 600, serviceWorkers: 'block' });
  await page.route('**/dados-publicos/fichas-completas-br.json', (r) => r.fulfill({ json: COMPLETAS }));
  await page.route('**/dados-publicos/fundos-cvm.json', (r) => r.fulfill({ json: FUNDOS }));
  await page.route('**/dados-publicos/fichas-extras-br.json', (r) => r.fulfill({ json: { tickers: {}, empresas: {} } }));
  await page.route('**/dados-publicos/consenso-btc.json', (r) => r.fulfill({ json: { consenso: {}, btc: {} } }));
  await page.route('**/dados-publicos/cvm-releases.json', (r) => r.fulfill({ json: { itens: [] } }));
  await page.route('**/v1/analises-plus', (r) => r.fulfill({ json: {} }));
  await page.route('**/ficha-test', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>' }));
  await page.goto(base + '/ficha-test');
  await page.addStyleTag({ url: base + '/analises.css' });
  await page.addScriptTag({ url: base + '/src/shared/fichas-completas-v1633.js' });
  await page.addScriptTag({ url: base + '/analises-plus.js' });
  await page.evaluate(() => {
    window.DiarioScreeners = { universo: async () => ({ rows: [
      { ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petróleo e Gás', preco_referencia: 45, valor_mercado: 580e9, pl: 4.1, pvp: 1.1, dividend_yield: 12, roe: 25 },
      { ticker: 'PRIO3', empresa: 'Prio', setor: 'Petróleo e Gás', preco_referencia: 40, valor_mercado: 35e9, pl: 6, pvp: 1.8, dividend_yield: 2, roe: 30 }] }) };
    document.body.innerHTML = DiarioAnalisesPlus.view('rankpro');
    DiarioAnalisesPlus.enter('rankpro');
  });
  const linha = page.locator('[data-ap-ativo="PETR4"]:visible').first();
  await expect(linha).toBeVisible({ timeout: 15000 });
  await linha.click();
  await expect(page.locator('.ap-hero h2')).toContainText('PETR4');
  return page;
}
const estouro = (page) => page.evaluate(() => {
  const vw = innerWidth, out = [];
  for (const el of document.querySelectorAll('#ap-root *')) {
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    let rolagem = false; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/auto|scroll/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2) { rolagem = true; break; } }
    if (r.right > vw + 2 && !rolagem && out.length < 5) out.push(el.tagName + '.' + String(el.className).slice(0, 30));
  }
  return { doc: document.documentElement.scrollWidth - vw, out };
});
async function semEstouro(page, aba) {
  const e = await estouro(page);
  assert.ok(e.doc <= 2, aba + ': documento estoura ' + e.doc + 'px');
  assert.deepEqual(e.out, [], aba + ': elementos fora da tela');
}

for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test('ficha PETR4 em ' + vp.width + 'px: trimestres, proventos, segmento, insiders, eventos e fundos sem estouro', { timeout: 120000 }, async () => withApp(async (browser, base) => {
    const page = await abrirFicha(browser, base, vp);
    const raiz = page.locator('#ap-root');
    await expect(raiz.locator('[data-fc="tri"]')).toContainText('3T26', { timeout: 15000 });
    await expect(raiz.locator('[data-fc="tri"]')).toContainText('Fonte: CVM ITR e DFP');
    await semEstouro(page, 'Visão geral');
    await page.locator('[data-ap-sub="div"]').click();
    await expect(raiz.locator('[data-fc="prov"]')).toContainText('A pagar', { timeout: 15000 });
    await expect(raiz.locator('[data-fc="spl"]')).toContainText('DESDOBRAMENTO');
    await semEstouro(page, 'Dividendos');
    await page.locator('[data-ap-sub="raiox"]').click();
    await expect(raiz.locator('[data-fc="seg"]')).toContainText('PRIO3', { timeout: 15000 });
    await semEstouro(page, 'Raio-X');
    await page.locator('[data-ap-sub="empresa"]').click();
    await expect(raiz.locator('[data-fc="ins"]')).toContainText('Recompra executada pela empresa', { timeout: 15000 });
    await expect(raiz.locator('[data-fc="ev"] a')).toHaveAttribute('href', /^https:\/\/www\.rad\.cvm\.gov\.br\//);
    await expect(raiz.locator('[data-fc="fundos"]')).toContainText('OPPORTUNITY EXM');
    await expect(raiz.locator('[data-fc="deb"]')).toContainText('IPCA');
    await semEstouro(page, 'Empresa');
    await page.close();
  }));
}
