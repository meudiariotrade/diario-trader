#!/usr/bin/env node
// v1647: fotos e mapa das telas Rotina, Trades, Mercado › Mapa de calor e Mercado › Notícias
// no PC (1920×1080 e 1440×900) e no celular (390×844), para conferir vazios e caixas repetidas.
// Uso: node scripts/layout-pc-v1647.cjs [base] — sem base, serve a pasta local.
// Saída: $SAIDA/<tela>-<tamanho>.png, <tela>-<tamanho>.txt (árvore) e layout.json.
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('../tests/helpers/app.cjs');

const OUT = path.resolve(__dirname, '..', process.env.SAIDA || 'test-results/layout-pc');
const TAMANHOS = [
  { id: 'pc1920', width: 1920, height: 1080 },
  { id: 'pc1440', width: 1440, height: 900 },
  { id: 'cel', width: 390, height: 844, mobile: true },
];
// Rotina e Trades no modo demonstração (tem trades fictícios); Mercado com dados reais (sem demo).
const TELAS_DEMO = [
  { id: 'rotina-plano', tab: 'dia', v4: 'plano' },
  { id: 'rotina-antes', tab: 'dia', v4: 'pre' },
  { id: 'rotina-durante', tab: 'dia', v4: 'dur' },
  { id: 'rotina-depois', tab: 'dia', v4: 'pos' },
  { id: 'rotina-ferramentas', tab: 'dia', v4: 'ferr' },
  { id: 'trades-modalidades', tab: 'ops', v4: 'modal' },
  { id: 'trades-geral', tab: 'ops', v4: 'geral' },
];
const TELAS_REAIS = [
  { id: 'mapa-todos', tab: 'mercado', sub: 'mc', flt: 'ALL' },
  { id: 'mapa-eua', tab: 'mercado', sub: 'mc', flt: 'US' },
  { id: 'mapa-b3', tab: 'mercado', sub: 'mc', flt: 'BR' },
  { id: 'mapa-cripto', tab: 'mercado', sub: 'mc', flt: 'CRYPTO' },
  { id: 'noticias', tab: 'mercado', sub: 'nt' },
  { id: 'noticias-cvm', tab: 'mercado', sub: 'nt', chip: /^CVM/ },
  { id: 'agenda-dados', tab: 'mercado', sub: 'ag', clique: '[data-mtv-ag="dados"]' },
];
const SO = (process.env.TELAS || '').split(',').filter(Boolean);
const filtra = (l) => (SO.length ? l.filter((t) => SO.some((s) => t.id.startsWith(s))) : l);

// Árvore resumida do #app: caixas visíveis com título e posição (para achar repetidos e vazios).
function arvore() {
  const raiz = document.querySelector('#app:not(.v503-fantasma)') || document.body;
  const linhas = [];
  const titulo = (el) => {
    const h = el.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > header, :scope > summary, :scope > .v4-head, :scope > div > h2, :scope > div > b');
    const t = (h ? h.textContent : '').replace(/\s+/g, ' ').trim();
    return t.slice(0, 80);
  };
  const visita = (el, nivel) => {
    if (nivel > 7) return;
    for (const f of el.children) {
      const r = f.getBoundingClientRect();
      if (r.height < 20 || r.width < 60) continue;
      const cs = getComputedStyle(f);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const cls = [...f.classList].slice(0, 3).join('.');
      const t = titulo(f);
      const propria = [...f.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').slice(0, 50);
      linhas.push(`${'  '.repeat(nivel)}${f.tagName.toLowerCase()}${f.id ? '#' + f.id : ''}${cls ? '.' + cls : ''} [${Math.round(r.left)},${Math.round(r.top + scrollY)} ${Math.round(r.width)}x${Math.round(r.height)}]${t ? ' «' + t + '»' : ''}${propria ? ' "' + propria + '"' : ''}${f.children.length > 30 ? ' (' + f.children.length + ' filhos)' : ''}`);
      if (f.children.length <= 30) visita(f, nivel + 1);
    }
  };
  visita(raiz, 0);
  return linhas.join('\n');
}

// Vazios largos: faixas de 24px dentro do #app onde nada visível ocupa a coluna.
function vazios() {
  const raiz = document.querySelector('#app:not(.v503-fantasma)');
  if (!raiz) return null;
  const rr = raiz.getBoundingClientRect();
  const alt = Math.min(raiz.scrollHeight, 20000);
  return { largura: Math.round(rr.width), altura: alt, scrollW: document.documentElement.scrollWidth - innerWidth };
}

async function liberarCors(page) {
  await page.route(/workers\.dev|raw\.githubusercontent\.com|api\.binance\.com/, async (route) => {
    try {
      const resp = await route.fetch();
      await route.fulfill({ response: resp, headers: { ...resp.headers(), 'access-control-allow-origin': '*' } });
    } catch { await route.abort().catch(() => {}); }
  });
}

async function abrir(browser, base, tam, demo) {
  const ctx = await browser.newContext({ viewport: { width: tam.width, height: tam.height }, deviceScaleFactor: tam.mobile ? 2 : 1, isMobile: !!tam.mobile, hasTouch: !!tam.mobile, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  if (/127\.0\.0\.1/.test(base)) await liberarCors(page);
  await page.goto(base + (demo ? '/?demo=1' : '/'), { waitUntil: 'load' });
  await page.locator('#splash').waitFor({ state: 'hidden' }).catch(() => {});
  const capa = page.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
  return { ctx, page };
}

async function irPara(page, t) {
  await page.evaluate((t) => { window.tab = t.tab; try { tab = t.tab; } catch {} if (t.sub) { try { MKT.tab = t.sub; } catch {} } render(); window.scrollTo(0, 0); }, t);
  await page.waitForTimeout(+process.env.ESPERA_APP || 3500);
  if (t.v4) {
    await page.locator(`.v4-tools-head [data-v4tool="${t.v4}"][data-v4route="${t.tab}"]`).first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  if (t.clique) {
    await page.locator(t.clique).first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(2500);
  }
  if (t.flt) {
    await page.locator(`[data-mc-flt="${t.flt}"]`).first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  if (t.chip) {
    const bts = page.locator('#app button, #app [role="tab"]');
    const n = await bts.count();
    for (let i = 0; i < n; i++) {
      const tx = ((await bts.nth(i).textContent().catch(() => '')) || '').trim();
      if (t.chip.test(tx)) { await bts.nth(i).click().catch(() => {}); break; }
    }
    await page.waitForTimeout(2500);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
}

// Rola até o fim do mapa e acompanha se a tela volta sozinha para cima (60 s).
async function testePulo(page) {
  await page.evaluate(() => {
    const log = (window.__pulo1647 = []);
    const pilha = () => (new Error().stack || '').split('\n').slice(2, 7).map((l) => l.trim()).join(' | ');
    const embrulha = (obj, nome) => { const orig = obj[nome]; if (typeof orig !== 'function') return; obj[nome] = function (...a) { log.push({ t: Math.round(performance.now()), o: nome, y: Math.round(scrollY), a: JSON.stringify(a).slice(0, 80), p: pilha() }); return orig.apply(this, a); }; };
    embrulha(window, 'scrollTo'); embrulha(window, 'scroll'); embrulha(Element.prototype, 'scrollIntoView'); embrulha(Element.prototype, 'scrollTo');
    if (typeof window.render === 'function') { const r = window.render; window.render = function (...a) { log.push({ t: Math.round(performance.now()), o: 'render', y: Math.round(scrollY), h: document.documentElement.scrollHeight, p: pilha() }); return r.apply(this, a); }; }
    const ob = new MutationObserver((ms) => { for (const m of ms) if (m.target && m.target.id === 'app' || (m.target.closest && m.target.closest('#app') === m.target)) log.push({ t: Math.round(performance.now()), o: 'mut#app', y: Math.round(scrollY), h: document.documentElement.scrollHeight }); });
    const app = document.getElementById('app'); app && ob.observe(app, { childList: true });
    let ult = scrollY; setInterval(() => { if (Math.abs(scrollY - ult) > 100) log.push({ t: Math.round(performance.now()), o: 'mudou', de: Math.round(ult), para: Math.round(scrollY), h: document.documentElement.scrollHeight }); ult = scrollY; }, 250);
  });
  const fim = await page.evaluate(() => { const h = document.documentElement.scrollHeight; window.scrollTo(0, h); return Math.round(scrollY); });
  const amostras = [];
  for (let i = 0; i < 60; i++) { await page.waitForTimeout(1000); amostras.push(await page.evaluate(() => Math.round(scrollY))); }
  const menor = Math.min(...amostras);
  const log = await page.evaluate(() => (window.__pulo1647 || []).slice(0, 60));
  return { inicio: fim, menor, pulou: fim - menor > 120, amostras, log };
}

async function auditar(browser, base) {
  fs.mkdirSync(OUT, { recursive: true });
  const linhas = [];
  for (const tam of TAMANHOS) {
    for (const [demo, telas] of [[true, filtra(TELAS_DEMO)], [false, filtra(TELAS_REAIS)]]) {
      if (!telas.length) continue;
      let sess;
      try { sess = await abrir(browser, base, tam, demo); } catch (e) { linhas.push({ tam: tam.id, erro: 'abrir ' + String(e.message || e).slice(0, 160) }); continue; }
      const { ctx, page } = sess;
      for (const t of telas) {
        const nome = `${t.id}-${tam.id}`;
        try {
          await irPara(page, t);
          const m = await page.evaluate(vazios);
          if (t.tab === 'dia') console.log('prep', nome, await page.evaluate(() => { const f = document.querySelector('.dt1647-prep-largo'); return f ? JSON.stringify({ pai: f.parentElement?.className, med: f.dataset.v1647med, ro: f.dataset.v1647, cls: f.className, w: innerWidth }) : 'sem'; }));
          fs.writeFileSync(path.join(OUT, nome + '.txt'), await page.evaluate(arvore));
          const alturaFoto = Math.min(m?.altura || tam.height, tam.mobile ? 7000 : 6000);
          await page.screenshot({ path: path.join(OUT, nome + '.png'), fullPage: true, clip: { x: 0, y: 0, width: tam.width, height: Math.max(tam.height, alturaFoto) } }).catch(async () => page.screenshot({ path: path.join(OUT, nome + '.png'), fullPage: true }));
          const l = { tela: t.id, tam: tam.id, arq: nome + '.png', ...m };
          if (t.id === 'mapa-todos' && !tam.mobile && tam.id === 'pc1920') l.pulo = await testePulo(page);
          linhas.push(l);
          console.log('layout', nome, JSON.stringify({ ...l, pulo: l.pulo ? { inicio: l.pulo.inicio, menor: l.pulo.menor, pulou: l.pulo.pulou } : undefined }));
          if (l.pulo) for (const e of l.pulo.log) console.log('pulo', JSON.stringify(e));
        } catch (e) { linhas.push({ tela: t.id, tam: tam.id, erro: String(e.message || e).slice(0, 200) }); console.log('erro', nome, e.message); }
      }
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify(linhas, null, 1));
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
