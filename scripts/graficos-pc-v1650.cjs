#!/usr/bin/env node
// v1650: fotos e medidas dos gráficos no PC (1920×1080 e 1440×900) e no celular (390×844).
// Telas: Research › Ficha do ativo (PRIO3: ROE, DRE, Resultados trimestrais) e
// Research › Ações BR › Ficha do ranking (PRIO3 × CDI e Fluxo dos Grandes Fundos).
// Uso: node scripts/graficos-pc-v1650.cjs [base] — sem base, serve a pasta local.
// Saída: $SAIDA/<tela>-<tamanho>.png e medidas.json (maior letra e gráfico mais alto de cada tela).
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('../tests/helpers/app.cjs');

const OUT = path.resolve(__dirname, '..', process.env.SAIDA || 'test-results/graficos-v1650');
const TK = process.env.ATIVO || 'PRIO3';
const TAMANHOS = [
  { id: 'pc1920', width: 1920, height: 1080 },
  { id: 'pc1440', width: 1440, height: 900 },
  { id: 'cel', width: 390, height: 844, mobile: true },
];

async function liberarCors(page) {
  await page.route(/workers\.dev|raw\.githubusercontent\.com|api\.binance\.com/, async (route) => {
    try {
      const resp = await route.fetch();
      await route.fulfill({ response: resp, headers: { ...resp.headers(), 'access-control-allow-origin': '*' } });
    } catch { await route.abort().catch(() => {}); }
  });
}
async function abrir(browser, base, tam) {
  const ctx = await browser.newContext({ viewport: { width: tam.width, height: tam.height }, deviceScaleFactor: tam.mobile ? 2 : 1, isMobile: !!tam.mobile, hasTouch: !!tam.mobile, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  if (/127\.0\.0\.1/.test(base)) await liberarCors(page);
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.locator('#splash').waitFor({ state: 'hidden' }).catch(() => {});
  const capa = page.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
  return { ctx, page };
}

// Medidas: para cada gráfico SVG visível no #app, altura na tela e maior letra (px).
function medir() {
  const app = document.querySelector('#app:not(.v503-fantasma)') || document.body;
  const out = [];
  for (const svg of app.querySelectorAll('svg[viewBox]')) {
    const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    if (!(vb[2] >= 120 && vb[3] >= 40)) continue;
    const r = svg.getBoundingClientRect();
    if (r.width < 100 || r.height < 20) continue;
    let letra = 0;
    for (const t of svg.querySelectorAll('text')) { const b = t.getBoundingClientRect(); if (b.height > letra) letra = b.height; }
    const titulo = (svg.closest('section, .ap-hist-card, [data-fc], .scr1390-cvm, .scr1388-cdi, div')?.querySelector('h3, h4, b, .fc-tit')?.textContent || svg.getAttribute('aria-label') || '').trim().slice(0, 60);
    out.push({ titulo, largura: Math.round(r.width), altura: Math.round(r.height), letra: Math.round(letra), proporcional: svg.classList.contains('gp1650') || svg.classList.contains('gp1650u') });
  }
  return { graficos: out, maiorLetra: Math.max(0, ...out.map((g) => g.letra)), maisAlto: Math.max(0, ...out.map((g) => g.altura)), scrollW: document.documentElement.scrollWidth - innerWidth };
}

async function irFicha(page) {
  await page.evaluate(() => { try { tab = 'analises'; } catch { window.tab = 'analises'; } render(); });
  await page.waitForTimeout(3000);
  await page.evaluate((tk) => window.DiarioAnalisesPlus?.abrirFicha?.(tk), TK);
  await page.waitForTimeout(+process.env.ESPERA_FICHA || 12000);
}
async function irDetalhe(page) {
  await page.evaluate(() => { try { tab = 'analises'; } catch { window.tab = 'analises'; } render(); });
  await page.waitForTimeout(2500);
  await page.locator('[data-an-sub="br"]').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const alvo = page.locator(`[data-scr-detail="${TK}"]`);
  if (await alvo.count()) await alvo.first().click().catch(() => {});
  else await page.locator('[data-scr-detail]').first().click().catch(() => {});
  await page.waitForTimeout(+process.env.ESPERA_FICHA || 12000);
}

// Movimento: conta pilhas de crossfade, gráfico antigo apagado e esqueletos que apareceram na tela.
async function vigiarMovimento(page) {
  await page.evaluate(() => {
    const c = (window.__mov1650 = { pilha: 0, veu: 0, esqueleto: 0, nav: document.documentElement.dataset.dtNav || '' });
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; if (n.classList.contains('mov1650-pilha')) { c.pilha++; if (n.querySelector('.mov1650-veu')) c.veu++; } } }).observe(document.body, { childList: true, subtree: true });
    new MutationObserver((ms) => { for (const m of ms) if (m.target.classList && m.target.classList.contains('sk1650')) c.esqueleto++; }).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
  });
}
async function trocarPeriodo(page) {
  const b = page.locator('[data-scr1388-jan="1A"]').first();
  if (!(await b.count())) return null;
  await b.scrollIntoViewIfNeeded().catch(() => {});
  await b.click().catch(() => {});
  await page.waitForTimeout(4000);
  return page.evaluate(() => window.__mov1650);
}

async function fotografar(page, nome, alvoSel) {
  const el = alvoSel ? page.locator(alvoSel).first() : null;
  if (el && await el.count()) {
    await el.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(600);
    await el.screenshot({ path: path.join(OUT, nome + '.png') }).catch(() => page.screenshot({ path: path.join(OUT, nome + '.png'), fullPage: true }));
  } else {
    await page.screenshot({ path: path.join(OUT, nome + '.png'), fullPage: true }).catch(() => {});
  }
}

async function auditar(browser, base) {
  fs.mkdirSync(OUT, { recursive: true });
  const medidas = [];
  for (const tam of TAMANHOS) {
    let sess;
    try { sess = await abrir(browser, base, tam); } catch (e) { medidas.push({ tam: tam.id, erro: 'abrir ' + String(e.message || e).slice(0, 160) }); continue; }
    const { ctx, page } = sess;
    for (const [id, ir, alvo] of [['ficha', irFicha, '#app'], ['ranking', irDetalhe, '#scr-detail']]) {
      const nome = `${id}-${tam.id}`;
      try {
        if (id === 'ficha') await vigiarMovimento(page);
        await ir(page);
        const m = await page.evaluate(medir);
        medidas.push({ tela: id, tam: tam.id, ...m });
        console.log('medida', nome, JSON.stringify({ maiorLetra: m.maiorLetra, maisAlto: m.maisAlto, n: m.graficos.length, scrollW: m.scrollW }));
        for (const g of m.graficos) console.log('  grafico', nome, JSON.stringify(g));
        await fotografar(page, nome, alvo);
        if (id === 'ranking' && !tam.mobile) { const mv = await trocarPeriodo(page); console.log('movimento', nome, JSON.stringify(mv)); medidas.push({ tela: 'movimento', tam: tam.id, ...(mv || {}) }); }
        // Recortes dos gráficos das fotos do Luciano.
        for (const [sel, suf] of [['[data-fc="tri"]', 'trimestres'], ['.ap-hist-grid', 'historico'], ['[data-scr1390-cvm-box]', 'fundos'], ['[data-scr1388-cdi-box]', 'cdi']]) {
          const loc = page.locator(sel).first();
          if (await loc.count()) { await loc.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400); await loc.screenshot({ path: path.join(OUT, `${nome}-${suf}.png`) }).catch(() => {}); }
        }
      } catch (e) { medidas.push({ tela: id, tam: tam.id, erro: String(e.message || e).slice(0, 200) }); console.log('erro', nome, e.message); }
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'medidas.json'), JSON.stringify(medidas, null, 1));
}

const base = process.argv[2];
(async () => {
  if (base) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    try { await auditar(browser, base.replace(/\/$/, '')); } finally { await browser.close(); }
  } else {
    await withApp((browser, b) => auditar(browser, b));
  }
})().catch((e) => { console.error(e); process.exit(1); });
