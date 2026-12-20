#!/usr/bin/env node
// v1657: fotos e inventário da tela Configurações (Mais › Configurações) no celular e no PC.
// Uso: node scripts/config-abas-v1657.cjs [base] — sem base, serve a pasta local.
// Saída: $SAIDA/<passo>-<tamanho>.png, inventario-<tamanho>.txt e config.json.
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('../tests/helpers/app.cjs');

const OUT = path.resolve(__dirname, '..', process.env.SAIDA || 'test-results/config-abas');
// O dono do app usa o tema claro no iPhone; o escuro também é conferido.
const TAMANHOS = [
  { id: 'cel', width: 390, height: 844, mobile: true, claro: true },
  { id: 'pc1440', width: 1440, height: 900, claro: true },
  { id: 'cel-escuro', width: 390, height: 844, mobile: true },
  { id: 'pc1920-escuro', width: 1920, height: 1080 },
];

function estado() {
  const apps = [...document.querySelectorAll('#app')];
  const vivo = document.querySelector('#app:not(.v503-fantasma)');
  const nat = vivo?.querySelector('.dt395-native-mais') || vivo?.querySelector('.dt393-native');
  const filhos = nat ? [...nat.children].map((f) => {
    const t = (f.querySelector('h1,h2,h3,summary,[role=tab]')?.textContent || f.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    const r = f.getBoundingClientRect();
    return `${f.tagName.toLowerCase()}${f.id ? '#' + f.id : ''}${f.className && typeof f.className === 'string' ? '.' + f.className.trim().split(/\s+/).slice(0, 3).join('.') : ''} [y=${Math.round(r.top + scrollY)} h=${Math.round(r.height)}${f.hidden || getComputedStyle(f).display === 'none' ? ' OCULTO' : ''}] «${t}»`;
  }) : [];
  const s = document.getElementById('dt414-settings');
  return {
    tab: typeof tab === 'string' ? tab : null,
    titulo: document.querySelector('.dt393-title')?.textContent || null,
    apps: apps.length,
    fantasmas: document.querySelectorAll('.v503-fantasma').length,
    dt414NoVivo: !!vivo?.querySelector('#dt414-settings'),
    dt414EmFantasma: !!s?.closest('.v503-fantasma'),
    cfgAbas: !!vivo?.querySelector('#cfg1657'),
    cfgAba: vivo?.querySelector('#cfg1657')?.dataset.aba || null,
    scrollY: Math.round(scrollY),
    overflowX: document.documentElement.scrollWidth - innerWidth,
    filhos,
  };
}

async function abrir(browser, base, tam) {
  const ctx = await browser.newContext({ viewport: { width: tam.width, height: tam.height }, deviceScaleFactor: tam.mobile ? 2 : 1, isMobile: !!tam.mobile, hasTouch: !!tam.mobile, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  await ctx.addInitScript((claro) => {
    try { localStorage.setItem('diario-theme', JSON.stringify(claro ? 'light' : 'dark')); } catch {}
  }, !!tam.claro);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e.message || e).slice(0, 200)));
  await page.goto(base + '/?capa=0', { waitUntil: 'load' });
  await page.locator('#splash').waitFor({ state: 'hidden' }).catch(() => {});
  const capa = page.locator('[data-capa-abrir]');
  if (await capa.count()) { await capa.first().click().catch(() => {}); await page.waitForTimeout(500); }
  // Como no iPhone: sem a marca de automação a troca de tela usa View Transition (é aí que o erro aparecia).
  // Só depois de abrir, para não ligar as telas de boas-vindas que o app esconde do robô.
  await page.evaluate(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true }); } catch {} });
  return { ctx, page, erros };
}

// Abre Configurações como o usuário: celular = barra de baixo "Mais" › "Configurações"; PC = menu lateral.
async function entrarComoUsuario(page, tam) {
  // Mesmo caminho do toque em Mais › Configurações (DIARIO_NAV/DiarioRotas); o clique do robô na folha Mais não troca de tela.
  if (process.env.CLIQUE !== '1') {
    await page.evaluate(() => window.DiarioRotas?.navigate?.('mais'));
    return 'DiarioRotas.navigate(mais)';
  }
  if (tam.mobile) {
    const mais = page.locator('nav button, nav a, [data-dt393-route="mais"], [data-m2]').filter({ hasText: /^\s*Mais\s*$/ }).last();
    const achou = await mais.count();
    if (achou) await mais.click().catch(() => {});
    await page.waitForTimeout(800);
    const item = page.locator('#mdr2 button, #mdr2 a, #mdr2 [role=button], #mdr button, #dt394-drawer button, [role=dialog] button').filter({ hasText: /^\s*(⚙\s*)?Configurações\s*$/ }).first();
    if (await item.count()) { await item.click().catch(() => {}); return 'barra Mais › Configurações'; }
    const qualquer = page.getByText('Configurações', { exact: true }).last();
    if (await qualquer.count()) { await qualquer.click().catch(() => {}); return 'texto Configurações'; }
  } else {
    const lado = page.locator('[data-dt393-route="mais"]:visible').first();
    if (await lado.count()) { await lado.click().catch(() => {}); return 'menu lateral'; }
  }
  await page.evaluate(() => window.DiarioRotas?.navigate?.('mais'));
  return 'DiarioRotas.navigate';
}

async function foto(page, nome, cheia) {
  await page.screenshot({ path: path.join(OUT, nome + '.png'), fullPage: !!cheia }).catch(() => {});
}

async function auditar(browser, base, depois) {
  fs.mkdirSync(OUT, { recursive: true });
  const linhas = [];
  for (const tam of TAMANHOS) {
    const { ctx, page, erros } = await abrir(browser, base, tam);
    const inv = [];
    try {
      await page.evaluate(() => window.DiarioRotas?.navigate?.('home'));
      await page.waitForTimeout(2500);
      const como1 = await entrarComoUsuario(page, tam);
      await page.waitForTimeout(250);
      const e0 = await page.evaluate(estado);
      await page.waitForTimeout(2500);
      const e1 = await page.evaluate(estado);
      await foto(page, `1-entrada-${tam.id}`);
      linhas.push({ tam: tam.id, passo: '1a entrada (250 ms)', como: como1, ...e0 });
      linhas.push({ tam: tam.id, passo: '1a entrada (2,7 s)', como: como1, ...e1 });
      inv.push('# 1ª entrada (' + como1 + ')', JSON.stringify({ ...e1, filhos: undefined }), ...e1.filhos, '');
      const como2 = await entrarComoUsuario(page, tam);
      await page.waitForTimeout(2500);
      const e2 = await page.evaluate(estado);
      await foto(page, `2-segunda-${tam.id}`);
      linhas.push({ tam: tam.id, passo: '2a entrada', como: como2, ...e2 });
      inv.push('# 2ª entrada (' + como2 + ')', JSON.stringify({ ...e2, filhos: undefined }), ...e2.filhos, '');
      await page.evaluate(() => window.scrollTo(0, 0));
      await foto(page, `3-pagina-${tam.id}`, true);
      if (depois) {
        const abas = await page.locator('#cfg1657 [role=tab]').all();
        for (const aba of abas) {
          const id = await aba.getAttribute('data-cfg-aba');
          await aba.click().catch(() => {});
          await page.waitForTimeout(900);
          await page.evaluate(() => window.scrollTo(0, 0));
          const e = await page.evaluate(estado);
          linhas.push({ tam: tam.id, passo: 'aba ' + id, ...e });
          inv.push('# aba ' + id, ...e.filhos, '');
          await foto(page, `4-aba-${id}-${tam.id}`, true);
        }
      }
      // Volta de uma ferramenta interna: precisa cair na tela principal.
      await page.evaluate(() => window.DiarioRotas?.navigate?.('status'));
      await page.waitForTimeout(1500);
      const voltar = page.locator('#app:not(.v503-fantasma) [data-dt414-go="mais"]').first();
      if (await voltar.count()) await voltar.click().catch(() => {});
      await page.waitForTimeout(2000);
      const e3 = await page.evaluate(estado);
      linhas.push({ tam: tam.id, passo: 'volta de Status', ...e3 });
      await foto(page, `5-volta-status-${tam.id}`);
    } catch (e) {
      linhas.push({ tam: tam.id, erro: String(e.message || e).slice(0, 300) });
    }
    linhas.push({ tam: tam.id, errosDaPagina: erros.slice(0, 10) });
    fs.writeFileSync(path.join(OUT, `inventario-${tam.id}.txt`), inv.join('\n'));
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'config.json'), JSON.stringify(linhas, null, 1));
  for (const l of linhas) console.log('config', JSON.stringify({ ...l, filhos: l.filhos ? l.filhos.length : undefined }));
}

const base = process.argv[2];
const depois = !base || process.env.DEPOIS === '1';
(async () => {
  if (base) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    try { await auditar(browser, base.replace(/\/$/, ''), depois); } finally { await browser.close(); }
  } else {
    await withApp((browser, b) => auditar(browser, b, true));
  }
})().catch((e) => { console.error(e); process.exit(1); });
