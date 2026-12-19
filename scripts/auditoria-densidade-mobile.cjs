#!/usr/bin/env node
// v1640: mede quanto cabe na primeira tela do celular (390×844) nas abas principais e no Terminal.
// Uso: node scripts/auditoria-densidade-mobile.cjs [base] — sem base, serve a pasta local.
// Saída (SAIDA, padrão test-results/densidade): <tela>.png (primeira tela), densidade.json.
// Métricas por tela:
//   barras_topo / barra_baixo: altura das barras fixas; area_util: o que sobra para o conteúdo;
//   itens_1a_tela: textos visíveis entre as barras (cada nó de texto conta uma vez);
//   altura_total: rolagem da tela; caixas: caixas com fundo/borda que mais sobram em volta do texto.
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('../tests/helpers/app.cjs');

const OUT = path.resolve(__dirname, '..', process.env.SAIDA || 'test-results/densidade');
const TELAS = (process.env.TELAS || 'home,dia,ops,analises,carteiras,mercado,mercado:ext,mercado:cot,mercado:jr,estudos,menu,terminal').split(',');

function medir() {
  const vw = innerWidth, vh = innerHeight;
  const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05; };
  // Barras fixas: topo (ticker, cabeçalho, barra de contexto) e baixo (barra de abas).
  let topo = 0, baixo = vh;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    const r = el.getBoundingClientRect();
    if (!vis(el) || r.width < vw * 0.8 || r.height < 16 || r.height > vh * 0.4) continue;
    if (r.top <= topo + 2 && r.bottom > topo) topo = Math.max(topo, r.bottom);
    else if (r.bottom >= vh - 2 && r.top < baixo) baixo = Math.min(baixo, r.top);
  }
  const raiz = document.querySelector('#app:not(.v503-fantasma)') || document.querySelector('#bbg-workspace') || document.body;
  // Textos visíveis na área útil.
  const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  let itens = 0, chars = 0;
  const rg = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim(); if (!t || !n.parentElement || !vis(n.parentElement)) continue;
    rg.selectNodeContents(n);
    const r = rg.getBoundingClientRect();
    if (!r.width || r.bottom <= topo || r.top >= baixo) continue;
    const cx = Math.min(Math.max(r.left + 2, 0), vw - 1), cy = Math.min(Math.max(r.top + r.height / 2, topo + 1), baixo - 1);
    const hit = document.elementFromPoint(cx, cy);
    if (hit && !n.parentElement.contains(hit) && !hit.contains(n.parentElement)) continue; // coberto
    itens++; chars += t.length;
  }
  // Caixas com fundo ou borda: quanto da área é sobra em volta do conteúdo.
  const caixas = [];
  for (const el of raiz.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.height < 28 || r.width < 60 || r.top > vh * 3 || r.bottom < 0 || !vis(el)) continue;
    const cs = getComputedStyle(el);
    const bg = (cs.backgroundColor.match(/[\d.]+/g) || []).map(Number);
    const temFundo = (bg.length === 3 || (bg.length === 4 && bg[3] > 0.02)) || cs.backgroundImage !== 'none';
    const temBorda = parseFloat(cs.borderTopWidth) > 0 && !/rgba\(\d+, \d+, \d+, 0\)/.test(cs.borderTopColor);
    if (!temFundo && !temBorda) continue;
    let t = Infinity, b = -Infinity;
    for (const c of el.querySelectorAll('*')) {
      if (c.children.length && !/^(SVG|CANVAS|IMG)$/i.test(c.tagName)) {
        if (![...c.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue;
      }
      const q = c.getBoundingClientRect(); if (!q.height) continue;
      t = Math.min(t, q.top); b = Math.max(b, q.bottom);
    }
    if ([...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) {
      rg.selectNodeContents(el); const q = rg.getBoundingClientRect(); t = Math.min(t, q.top); b = Math.max(b, q.bottom);
    }
    if (!isFinite(t)) continue;
    const sobraV = Math.max(0, r.height - (b - t));
    if (sobraV < 14) continue;
    caixas.push({
      cls: (el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).trim().split(/\s+/).slice(0, 3).join('.')).slice(0, 80),
      alt: Math.round(r.height), sobra: Math.round(sobraV), pad: cs.padding, minH: cs.minHeight, fonte: cs.fontSize,
      texto: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), top: Math.round(r.top),
    });
  }
  // Só as de fora (uma caixa cuja sobra vem toda de uma filha também aparece; ordena por sobra).
  caixas.sort((a, b) => b.sobra - a.sobra);
  return {
    barras_topo: Math.round(topo), barra_baixo: Math.round(vh - baixo), area_util: Math.round(baixo - topo),
    itens_1a_tela: itens, letras_1a_tela: chars,
    altura_total: Math.round(raiz.scrollHeight || document.documentElement.scrollHeight),
    estouro_x: document.documentElement.scrollWidth - vw,
    caixas: caixas.slice(0, 30),
  };
}

// Estrutura da tela (para achar quem dá o espaçamento): caixas com altura >= 20px até 7 níveis.
function arvore() {
  const out = [];
  const passo = (el, d) => {
    if (d > 7 || out.length > 400) return;
    for (const c of el.children) {
      const r = c.getBoundingClientRect();
      if (r.height < 20 || r.top > innerHeight * 1.5 || r.bottom < 0) continue;
      const cs = getComputedStyle(c);
      if (cs.display === 'none') continue;
      const cls = String(c.className && c.className.baseVal !== undefined ? c.className.baseVal : c.className).trim().split(/\s+/).slice(0, 4).join('.');
      out.push('  '.repeat(d) + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + (cls ? '.' + cls : '') + ` [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}] pad(${cs.padding}) mar(${cs.margin}) gap(${cs.gap}) pos(${cs.position}) f${cs.fontSize}` + (c.children.length ? '' : ' "' + (c.textContent || '').trim().slice(0, 24) + '"'));
      if (!/^(svg|canvas|table|select)$/i.test(c.tagName)) passo(c, d + 1);
    }
  };
  passo(document.body, 0);
  return out.join('\n');
}

async function liberarCors(page) {
  await page.route(/workers\.dev|raw\.githubusercontent\.com/, async (route) => {
    try {
      const resp = await route.fetch();
      await route.fulfill({ response: resp, headers: { ...resp.headers(), 'access-control-allow-origin': '*' } });
    } catch { await route.abort().catch(() => {}); }
  });
}

async function auditar(browser, base) {
  fs.mkdirSync(OUT, { recursive: true });
  const linhas = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  // A demonstração não consulta a rede: os Termômetros recebem a leitura real do Worker pelo cache do aparelho.
  try {
    const r = await fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/extremos', { signal: AbortSignal.timeout(30000) });
    const j = r.ok ? await r.json() : null;
    if (j && Array.isArray(j.indices) && j.indices.length) {
      const txt = JSON.stringify({ ...j, _cachedAt: Date.now() });
      // O modo demonstração troca o fetch por um que recusa a rede; aqui só /v1/extremos responde com a leitura real.
      await ctx.addInitScript((v) => {
        const fixa = (u) => /\/v1\/extremos/.test(String(typeof u === 'string' ? u : u?.url || ''));
        const resp = () => Promise.resolve(new Response(v, { status: 200, headers: { 'content-type': 'application/json' } }));
        let atual = window.fetch.bind(window);
        Object.defineProperty(window, 'fetch', { configurable: true, get: () => (u, o) => (fixa(u) ? resp() : atual(u, o)), set: (f) => { atual = f; } });
      }, txt);
      console.log('termômetros: cache semeado com', j.indices.length, 'índices');
    }
  } catch (e) { console.log('termômetros sem cache:', e.message); }
  const app = await ctx.newPage();
  app.setDefaultTimeout(15000);
  if (/127\.0\.0\.1/.test(base)) await liberarCors(app);
  await app.goto(base + '/?demo=1', { waitUntil: 'load' });
  await app.locator('#splash').waitFor({ state: 'hidden' }).catch(() => {});
  const capa = app.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await app.waitForTimeout(500); }
  for (const tela of TELAS) {
    try {
      let page = app;
      if (tela === 'terminal') {
        page = await ctx.newPage();
        if (/127\.0\.0\.1/.test(base)) await liberarCors(page);
        await page.goto(base + '/terminal.html', { waitUntil: 'load' });
        await page.waitForTimeout(+process.env.ESPERA || 6000);
      } else if (tela === 'menu') {
        await app.evaluate(() => { window.tab = 'home'; try { tab = 'home'; } catch {} render(); window.scrollTo(0, 0); });
        await app.waitForTimeout(800);
        await app.locator('[data-dt393-action="menu"]').first().click().catch(() => {});
        await app.waitForTimeout(1200);
      } else {
        await app.evaluate((a) => { const [t, sub] = a.split(':'); window.tab = t; try { tab = t; } catch {} if (sub) { try { MKT.tab = sub; } catch {} } render(); window.scrollTo(0, 0); }, tela);
        await app.waitForTimeout(+process.env.ESPERA_APP || 3500);
        await app.evaluate(() => window.scrollTo(0, 0));
        await app.waitForTimeout(300);
      }
      const m = await page.evaluate(medir);
      const arq = tela.replace(':', '-') + '.png';
      fs.writeFileSync(path.join(OUT, tela.replace(':', '-') + '.arvore.txt'), await page.evaluate(arvore));
      await page.screenshot({ path: path.join(OUT, arq) });
      linhas.push({ tela, arq, ...m });
      console.log('densidade', tela, JSON.stringify({ ...m, caixas: m.caixas.slice(0, 6) }));
      if (tela === 'menu') { await app.keyboard.press('Escape').catch(() => {}); await app.locator('[data-m="x"]').first().click().catch(() => {}); }
      if (page !== app) await page.close();
    } catch (e) { linhas.push({ tela, erro: String(e.message || e).slice(0, 200) }); }
  }
  // PC: só confere que nada estoura e guarda a foto da mesma tela.
  const pc = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  if (/127\.0\.0\.1/.test(base)) await liberarCors(pc);
  try {
    await pc.goto(base + '/?demo=1', { waitUntil: 'load' });
    await pc.locator('#splash').waitFor({ state: 'hidden' }).catch(() => {});
    const capaPc = pc.locator('[data-capa-abrir]');
    if (await capaPc.count()) { await capaPc.first().click().catch(() => {}); await pc.waitForTimeout(500); }
    for (const tela of (process.env.TELAS_PC || 'home,dia,mercado:ext,carteiras').split(',')) {
      await pc.evaluate((a) => { const [t, sub] = a.split(':'); window.tab = t; try { tab = t; } catch {} if (sub) { try { MKT.tab = sub; } catch {} } render(); window.scrollTo(0, 0); }, tela);
      await pc.waitForTimeout(+process.env.ESPERA_APP || 3500);
      const ex = await pc.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await pc.screenshot({ path: path.join(OUT, 'pc-' + tela.replace(':', '-') + '.png') });
      linhas.push({ tela: 'pc ' + tela, estouro_x: ex });
    }
  } catch (e) { linhas.push({ tela: 'pc', erro: String(e.message || e).slice(0, 200) }); }
  fs.writeFileSync(path.join(OUT, 'densidade.json'), JSON.stringify(linhas, null, 1));
  console.log('\nRESUMO (celular 390×844):');
  for (const l of linhas) console.log(`${(l.tela || '').padEnd(14)} topo ${String(l.barras_topo ?? '-').padStart(4)}  baixo ${String(l.barra_baixo ?? '-').padStart(3)}  útil ${String(l.area_util ?? '-').padStart(4)}  itens ${String(l.itens_1a_tela ?? '-').padStart(4)}  altura ${String(l.altura_total ?? '-').padStart(6)}  estouro ${l.estouro_x ?? '-'}${l.erro ? '  ERRO ' + l.erro : ''}`);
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
