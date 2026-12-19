#!/usr/bin/env node
// v1630: mede o espaço vazio de cada tela do Terminal e das abas do app no PC (1440×900).
// Uso: node scripts/auditoria-telas-vazias.cjs [base] — sem base, serve a pasta local.
// Saída: test-results/vazios/<tela>.png e test-results/vazios/vazios.json.
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('../tests/helpers/app.cjs');

const OUT = path.resolve(__dirname, '..', process.env.SAIDA || 'test-results/vazios');
const FNS = ['GIP', 'HS', 'LAUNCHPAD', 'WEI', 'CMDS', 'WCRS', 'WB', 'CRIPTO', 'MAPA', 'COPOM', 'NEWS', 'ECO', 'PULSO', 'FLUXO', 'GEX', 'FICHA', 'BIBLIOTECA', 'REL', 'HIST', 'CEN', 'PESQ', 'MOST', 'IMAP', 'ECST', 'ADR', 'OMON', 'EQS', 'FII', 'EVTS', 'HP', 'VAP', 'QR', 'HVT', 'BETA', 'SI', 'HDS', 'CACS', 'GF', 'TRA', 'MGMT', 'ESG', 'CRPR', 'MEMB', 'WPE', 'CDR', 'ECDR', 'MA'];
const ABAS_APP = (process.env.ABAS_APP || 'home,dia,trades,stats,mercado,estudos,carteiras,opc,live,swing,rev,ativos,regras,livro,conta,analise,imposto,carreira,mercado:mc').split(',');
const EXTRA_FNS = (process.env.FNS_EXTRAS || '').split(',').map((s) => s.trim()).filter(Boolean);

// Amostra a área em células de 24px; célula "vazia" quando o ponto cai só em contêiner sem
// texto, sem gráfico e sem fundo próprio. Devolve % vazia e o maior bloco vazio contíguo.
function medir(seletor) {
  const raiz = document.querySelector(seletor);
  if (!raiz) return { erro: 'sem raiz ' + seletor };
  const rr = raiz.getBoundingClientRect();
  const top = Math.max(0, rr.top), left = Math.max(0, rr.left);
  const r = { top, left, width: Math.min(innerWidth, rr.right) - left, height: Math.min(innerHeight, rr.bottom) - top };
  const passo = 24;
  const cont = new Set(['CANVAS', 'SVG', 'IMG', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'TD', 'TH', 'VIDEO', 'IFRAME', 'PATH', 'RECT', 'LINE', 'CIRCLE', 'POLYLINE', 'G', 'TEXT']);
  const grandes = new Set([raiz, document.body, document.documentElement]);
  const preenchido = (el) => {
    for (let e = el; e && e !== raiz; e = e.parentElement) {
      if (cont.has(e.tagName.toUpperCase())) return true;
      if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return true;
      const cs = getComputedStyle(e);
      const bg = cs.backgroundColor.match(/[\d.]+/g);
      const temBg = bg && (bg.length < 4 || +bg[3] > 0.02) && !(bg.length >= 3 && +bg[0] < 16 && +bg[1] < 18 && +bg[2] < 24);
      if (e === el && temBg && !/\b(pane|pane-body|split-pane|split-h|split-v|card)\b/.test(e.className || '') && e.getBoundingClientRect().width * e.getBoundingClientRect().height < r.width * r.height * 0.25) return true;
      if (e === el) break;
    }
    return false;
  };
  const cols = Math.max(1, Math.floor(r.width / passo));
  const lins = Math.max(1, Math.floor(r.height / passo));
  const vaz = [];
  let nv = 0;
  for (let y = 0; y < lins; y++) {
    vaz[y] = [];
    for (let x = 0; x < cols; x++) {
      const px = r.left + x * passo + passo / 2;
      const py = r.top + y * passo + passo / 2;
      const el = document.elementFromPoint(px, py);
      const v = !el || grandes.has(el) || !preenchido(el);
      vaz[y][x] = v;
      if (v) nv++;
    }
  }
  // Maior retângulo vazio (histograma por linha).
  let melhor = { a: 0 };
  const alt = new Array(cols).fill(0);
  for (let y = 0; y < lins; y++) {
    for (let x = 0; x < cols; x++) alt[x] = vaz[y][x] ? alt[x] + 1 : 0;
    const pilha = [];
    for (let x = 0; x <= cols; x++) {
      const h = x < cols ? alt[x] : 0;
      let ini = x;
      while (pilha.length && pilha[pilha.length - 1][1] >= h) {
        const [i, hh] = pilha.pop();
        const a = hh * (x - i);
        if (a > melhor.a) melhor = { a, x: i, y: y - hh + 1, w: x - i, h: hh };
        ini = i;
      }
      pilha.push([ini, h]);
    }
  }
  return {
    vazio_pct: Math.round((nv / (cols * lins)) * 100),
    maior_px: melhor.a ? { x: Math.round(r.left + melhor.x * passo), y: Math.round(r.top + melhor.y * passo), w: melhor.w * passo, h: melhor.h * passo } : null,
    maior_pct: Math.round((melhor.a / (cols * lins)) * 100),
  };
}

// No servidor local os Workers recusam a origem 127.0.0.1; repassa a resposta com CORS aberto
// só para a medição (o app publicado não passa por aqui).
async function liberarCors(page) {
  await page.route(/workers\.dev|raw\.githubusercontent\.com/, async (route) => {
    try {
      const resp = await route.fetch();
      const headers = { ...resp.headers(), 'access-control-allow-origin': '*' };
      await route.fulfill({ response: resp, headers });
    } catch { await route.abort().catch(() => {}); }
  });
}

async function auditar(browser, base) {
  fs.mkdirSync(OUT, { recursive: true });
  const linhas = [];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  if (/127\.0\.0\.1/.test(base)) await liberarCors(page);
  for (const fn of [...FNS, ...EXTRA_FNS]) {
    const [nome, extra] = fn.split('@');
    try {
      await page.goto(`${base}/terminal.html?fn=${nome}&tk=PETR4${extra ? '&' + extra : ''}`, { waitUntil: 'load' });
      await page.waitForTimeout(+process.env.ESPERA || 9000);
      const m = await page.evaluate(medir, '#bbg-workspace');
      const arq = `term-${fn.replace(/[^A-Z0-9a-z]/g, '_')}.png`;
      await page.screenshot({ path: path.join(OUT, arq) });
      linhas.push({ tela: 'Terminal ' + fn, arq, ...m });
      console.log('vazio', fn, JSON.stringify(m));
    } catch (e) { linhas.push({ tela: 'Terminal ' + fn, erro: String(e.message || e).slice(0, 200) }); }
  }
  if (!process.env.SO_TERMINAL) {
    const app = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
    app.setDefaultTimeout(15000);
    if (/127\.0\.0\.1/.test(base)) await liberarCors(app);
    try {
      await app.goto(base + '/?demo=1', { waitUntil: 'load' });
      await app.locator('#splash').waitFor({ state: 'hidden' }).catch(() => {});
      const capa = app.locator('[data-capa-abrir]');
      if (await capa.count()) { await capa.first().click().catch(() => {}); await app.waitForTimeout(500); }
      const abas = ABAS_APP;
      for (const aba of abas) {
        try {
          await app.evaluate((a) => { const [t, sub] = a.split(':'); window.tab = t; try { tab = t; } catch {} if (sub) { try { MKT.tab = sub; } catch {} } render(); window.scrollTo(0, 0); }, aba);
          await app.waitForTimeout(+process.env.ESPERA_APP || 3500);
          const m = await app.evaluate(medir, '#app:not(.v503-fantasma)');
          const altura = await app.evaluate(() => document.querySelector('#app:not(.v503-fantasma)')?.scrollHeight || 0);
          const arq = `app-${aba.replace(':', '-')}.png`;
          await app.screenshot({ path: path.join(OUT, arq), fullPage: aba.includes(':') });
          linhas.push({ tela: 'App ' + aba, arq, altura, ...m });
          console.log('vazio app', aba, JSON.stringify(m));
        } catch (e) { linhas.push({ tela: 'App ' + aba, erro: String(e.message || e).slice(0, 200) }); }
      }
    } catch (e) { linhas.push({ tela: 'App', erro: String(e.message || e).slice(0, 200) }); }
  }
  linhas.sort((a, b) => (b.maior_pct || 0) - (a.maior_pct || 0));
  fs.writeFileSync(path.join(OUT, 'vazios.json'), JSON.stringify(linhas, null, 1));
  console.log('\nRANKING (maior bloco vazio % da área):');
  for (const l of linhas) console.log(`${String(l.maior_pct ?? '-').padStart(3)}%  vazio ${String(l.vazio_pct ?? '-').padStart(3)}%  ${l.tela}${l.erro ? '  ERRO ' + l.erro : ''}`);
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
