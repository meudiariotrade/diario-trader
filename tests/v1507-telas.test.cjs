'use strict';
/* v1507 — telas em 1440 (Chromium) e 390 (Chromium e iPhone com WebKit):
 * topo da ficha compacto no PC, Cartões no PC trocando a tabela pela grade e painel de estágios do Scanner sem texto quebrado letra a letra. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { expect } = require('playwright/test');

const RAIZ = path.resolve(__dirname, '..');
const SAIDA = path.resolve(__dirname, '../test-results');

async function servidor() {
  const tipos = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png' };
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.resolve(RAIZ, '.' + p);
    if (!f.startsWith(RAIZ + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', tipos[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { base: 'http://127.0.0.1:' + srv.address().port, fechar: () => { srv.closeAllConnections(); return new Promise((r) => srv.close(r)); } };
}
async function navegador(tipo) {
  if (tipo === 'webkit') return webkit.launch({ headless: true });
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  return chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
}
const CENARIOS = [
  { nome: '1440', tipo: 'chromium', ctx: { viewport: { width: 1440, height: 900 } }, pc: true },
  { nome: '390', tipo: 'chromium', ctx: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, pc: false },
  { nome: 'iphone-webkit', tipo: 'webkit', ctx: { ...devices['iPhone 13'] }, pc: false },
];
const estouro = (page, sel) => page.evaluate((s) => {
  const vw = innerWidth, out = [];
  for (const el of document.querySelectorAll(s + ' *')) {
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    let rolagem = false; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/auto|scroll/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2) { rolagem = true; break; } }
    if (r.right > vw + 2 && !rolagem && out.length < 5) out.push(el.tagName + '.' + String(el.className).slice(0, 30));
  }
  return { doc: document.documentElement.scrollWidth - vw, out };
}, sel);

/* Página do Técnico com as classes reais do app e o CSS real (analises.css). */
const cartao = (tk) => '<article class="tech-mcard" data-tk="' + tk + '"><div class="tech-mcard-head"><div class="tech-mcard-id"><div><b>' + tk + '</b><small>R$</small></div></div>'
  + '<div class="tech-mcard-badges"><span class="tech821-dir up">COMPRA</span><span class="tech-st-pill tech-st-pullback">Pullback</span></div></div>'
  + '<div class="tech-mcard-grid"><div><span>Nota</span><b>6,8/10</b></div><div><span>RS</span><b>72</b></div><div><span>Retorno/risco</span><b>1,8x</b></div>'
  + '<div><span>Gatilho</span><b>R$ 10,20</b></div><div><span>Stop</span><b>R$ 9,40</b></div><div><span>Alvo 1</span><b>R$ 11,60</b></div></div></article>';
const ESTAGIOS = [['Compras confirmadas', 'up'], ['Vendas confirmadas', 'dn'], ['Pré-rompimentos', 'gold'], ['Pullbacks', 'gold'], ['Em formação', 'mut'], ['Exaustão / Inv.', 'dn']];
const TECNICO = (modo) => '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/estilo-v560.css"><link rel="stylesheet" href="/mercado.css"><link rel="stylesheet" href="/analises.css">'
  + '<style>body{margin:0;background:#0B1120;color:#E2E8F0;font-family:system-ui}</style></head><body><main id="an-root" class="an-page an830 an830-tech-ws" data-tech-root="1" style="padding:8px">'
  + '<div class="ui-split an830-split"><div class="ui-main">'
  + '<section class="scr-panel tech-panel tech1307-' + modo + '"><div class="scr-head"><h3>Oportunidades · 6 no filtro</h3></div>'
  + '<div class="scr-table-wrap tech-desk-table"><table class="tech-table"><thead><tr><th>Ativo</th><th>Nota</th></tr></thead><tbody>'
  + ['PETR4', 'VALE3', 'ITUB4', 'WEGE3', 'BBAS3', 'ABEV3'].map((t) => '<tr data-tk="' + t + '"><th>' + t + '</th><td>6,8</td></tr>').join('') + '</tbody></table></div>'
  + '<div class="tech-cards-mobile">' + ['PETR4', 'VALE3', 'ITUB4', 'WEGE3', 'BBAS3', 'ABEV3'].map(cartao).join('') + '</div></section></div>'
  + '<aside class="ui-aside an830-aside an830-aside-tech"><section class="ui-card tech-side-card"><header class="tech-side-head"><div><p class="an-kicker">SCANNER TÉCNICO</p><h2>Técnico EUA &amp; Cripto</h2></div><span class="an-badge">380</span></header>'
  + '<div class="tech-opp-board" role="group" aria-label="Painel geral de oportunidades">' + ESTAGIOS.map(([l, t]) => '<button type="button" class="tech-opp-card ' + t + '"><span>' + l + '</span><b>0</b></button>').join('') + '</div>'
  + '</section></aside></div></main></body></html>';

/* A suíte completa (npm test) não instala o WebKit; o passo próprio da v1507 instala e roda estes cenários. */
function webkitInstalado() { try { return fs.existsSync(webkit.executablePath()); } catch { return false; } }
function pularSemWebkit(c, t) { if (c.tipo === 'webkit' && !webkitInstalado()) { t.skip('WebKit não instalado neste passo'); return true; } return false; }

for (const c of CENARIOS) {
  test('v1507 Técnico em ' + c.nome + ': Cartões troca a tabela pela grade e o painel de estágios não quebra letra a letra', { timeout: 120000 }, async (t) => {
    if (pularSemWebkit(c, t)) return;
    /* O navegador abre antes do servidor: se ele não abrir, nenhum servidor fica aberto prendendo a suíte. */
    const br = await navegador(c.tipo);
    const { base, fechar } = await servidor();
    try {
      const page = await br.newPage({ ...c.ctx, serviceWorkers: 'block' });
      fs.mkdirSync(SAIDA, { recursive: true });
      for (const modo of ['cards', 'tabela']) {
        await page.route('**/tecnico-test', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: TECNICO(modo) }));
        await page.goto(base + '/tecnico-test');
        const tabela = page.locator('.tech-desk-table'), grade = page.locator('.tech-cards-mobile');
        if (modo === 'cards') {
          await expect(grade).toBeVisible();
          await expect(tabela).toBeHidden();
          if (c.pc) {
            const tops = await page.locator('.tech-mcard').evaluateAll((xs) => xs.map((x) => Math.round(x.getBoundingClientRect().top)));
            assert.ok(tops.filter((t) => t === tops[0]).length >= 2, 'no PC os cartões devem ficar lado a lado: ' + tops.join(','));
          }
        } else if (c.pc) {
          await expect(tabela).toBeVisible();
          await expect(grade).toBeHidden();
        }
        /* Painel de estágios: cada rótulo em no máximo duas linhas e sem palavra partida. */
        const rot = await page.locator('.tech-opp-card span').evaluateAll((xs) => xs.map((x) => {
          const lh = parseFloat(getComputedStyle(x).lineHeight) || 13;
          const palavras = x.textContent.split(/\s+/).filter(Boolean);
          const r = document.createRange(); let partida = false;
          for (const n of x.childNodes) if (n.nodeType === 3) {
            let off = 0;
            for (const p of n.textContent.split(/(\s+)/)) { if (p.trim()) { r.setStart(n, off); r.setEnd(n, off + p.length); if (r.getClientRects().length > 1) partida = true; } off += p.length; }
          }
          return { t: x.textContent, linhas: Math.round(x.getBoundingClientRect().height / lh), partida, palavras: palavras.length };
        }));
        for (const x of rot) {
          assert.equal(x.partida, false, '"' + x.t + '" quebrou no meio da palavra');
          assert.ok(x.linhas <= 2, '"' + x.t + '" ocupa ' + x.linhas + ' linhas');
        }
        const e = await estouro(page, '#an-root');
        assert.ok(e.doc <= 2, modo + ': documento estoura ' + e.doc + 'px');
        assert.deepEqual(e.out, [], modo + ': elementos fora da tela');
        await page.screenshot({ path: path.join(SAIDA, 'v1507-tecnico-' + modo + '-' + c.nome + '.png'), fullPage: true }).catch(() => {});
        await page.unroute('**/tecnico-test');
      }
      await page.close();
    } finally { await br.close(); await fechar(); }
  });

  test('v1507 ficha em ' + c.nome + ': topo compacto no PC, sem estouro no celular', { timeout: 120000 }, async (t) => {
    if (pularSemWebkit(c, t)) return;
    /* O navegador abre antes do servidor: se ele não abrir, nenhum servidor fica aberto prendendo a suíte. */
    const br = await navegador(c.tipo);
    const { base, fechar } = await servidor();
    try {
      const page = await br.newPage({ ...c.ctx, serviceWorkers: 'block' });
      const vazio = (r) => r.fulfill({ json: {} });
      await page.route('**/dados-publicos/**', vazio);
      await page.route('**/v1/**', vazio);
      await page.route('**/ficha-test', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/analises.css"></head><body></body></html>' }));
      await page.goto(base + '/ficha-test');
      await page.addScriptTag({ url: base + '/analises-plus.js' });
      await page.addScriptTag({ url: base + '/src/shared/ficha-ativo.js' });
      await page.evaluate(() => {
        window.DiarioScreeners = { universo: async () => ({ rows: [{ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petróleo e Gás', preco_referencia: 45, valor_mercado: 580e9, pl: 4.1, pvp: 1.1, dividend_yield: 12, roe: 25 }] }) };
        window.DiarioAnalises = { abrirBusca949(tipo, id) { if (!DiarioAnalisesPlus.prepararBusca949(tipo, id)) return false; DiarioAnalisesPlus.enter('rankpro'); return true; } };
        window.irPara = () => {};
        document.body.insertAdjacentHTML('beforeend', DiarioAnalisesPlus.view('rankpro'));
        DiarioAnalisesPlus.enter('rankpro');
      });
      await expect(page.locator('[data-ap-ativo="PETR4"]:visible').first()).toBeVisible({ timeout: 15000 });
      await page.evaluate(() => DiarioFicha.abrir('PETR4'));
      await expect(page.locator('.ap-hero h2')).toContainText('PETR4', { timeout: 15000 });
      const botoes = page.locator('.ap-hero .ap-acoes button:visible, .ap-hero .ap-acoes a:visible');
      assert.ok(await botoes.count() >= 3, 'botões do topo não encontrados');
      const caixas = await botoes.evaluateAll((xs) => xs.map((x) => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), h: r.height, w: r.width }; }));
      const hero = await page.locator('.ap-hero').boundingBox();
      if (c.pc) {
        assert.ok(caixas.filter((b) => b.top === caixas[0].top).length >= 2, 'no PC os botões devem ficar em linha: ' + JSON.stringify(caixas));
        const linhas = new Set(caixas.map((b) => b.top)).size;
        assert.ok(linhas <= Math.ceil(caixas.length / 2), 'botões em ' + linhas + ' linhas');
        assert.ok(hero.height <= 260, 'topo da ficha com ' + Math.round(hero.height) + 'px de altura');
      }
      const e = await estouro(page, '#ap-root');
      assert.ok(e.doc <= 2, 'documento estoura ' + e.doc + 'px');
      assert.deepEqual(e.out, [], 'elementos fora da tela');
      fs.mkdirSync(SAIDA, { recursive: true });
      await page.screenshot({ path: path.join(SAIDA, 'v1507-ficha-topo-' + c.nome + '.png'), fullPage: false });
      await page.close();
    } finally { await br.close(); await fechar(); }
  });
}
