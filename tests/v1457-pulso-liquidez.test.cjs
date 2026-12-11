// v1457 — Pulso sem piscar, Cotações inteira no celular, botões do Pulso abrindo no celular e Liquidez explicada.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const CARDS = ler('src/shared/pulso-cards-v1361.js');
const LIQ = ler('src/shared/liquidez-sistemica-v1221.js');
const PULSO = ler('src/domains/core/17-fontes-e-balancos.js');
const CSS = ler('src/app-theme.css');

test('v1457: barra do Telegram e painel de Liquidez entram no mesmo quadro da tela', () => {
  assert.match(CARDS, /TraderUI\?\.onRender\?\.\('pulso-cards-v1361', montarBarra\)/);
  assert.match(CARDS, /addEventListener\('diario:render', montarBarra\)/);
  assert.doesNotMatch(CARDS.slice(-600), /requestAnimationFrame/);
  assert.match(LIQ, /agendado = 1;\s*try \{ run\(\); \} finally \{ agendado = 0; \}/);
  assert.match(LIQ, /existing \|\| painelGuardado \|\| document\.createElement\('section'\)/);
});

test('v1457: Pulso só repinta quando o conteúdo muda; botões usam o painel do terminal no celular', () => {
  assert.match(PULSO, /if \(K\.h && pe\(\) === K\.h\) return;/);
  assert.match(PULSO, /return \(K\.h = pe\(\)\)/);
  assert.match(PULSO, /tpro-mobile"\)\s*&&\s*window\.TerminalCommandPolicy\?\.open\?\.\(ie\)/);
  assert.doesNotMatch(PULSO, /setTimeout\(\(\) => v\(ie\), 80\)/);
});

test('v1457: abas do Mercado cabem sem cortar a palavra no celular', () => {
  const i = CSS.indexOf('v1457');
  assert.ok(i > 0, 'regra v1457 presente');
  const bloco = CSS.slice(i, i + 900);
  assert.match(bloco, /max-width:\s*900px/);
  assert.match(bloco, /m403-primary-tabs/);
  assert.match(bloco, /flex-wrap:\s*nowrap/);
  assert.match(bloco, /min-width:\s*max-content/);
});

function carregaLiquidez() {
  const doc = { addEventListener() {}, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), head: { appendChild() {} }, readyState: 'complete' };
  const w = { document: doc, localStorage: { getItem: () => null, setItem() {} }, location: { search: '' }, addEventListener() {} };
  const fn = new Function('window', 'document', 'localStorage', 'location', 'setTimeout', LIQ);
  fn(w, doc, w.localStorage, w.location, () => 0);
  return w.DiarioLiquidezSistemica;
}

test('v1457: Liquidez explica o estresse com texto fixo e só com sinais que existem', () => {
  const L = carregaLiquidez();
  assert.equal(L.versao, 1457);
  const vazio = L.explicar({ itens: {} });
  assert.match(vazio.titulo, /^Todos os 8 sinais normais$/);
  const liq = JSON.parse(ler('dados-publicos/macro-fiscal.json')).liquidez_sistemica;
  const r = L.explicar(liq);
  const ids = Object.keys(liq.itens);
  for (const id of [...r.estresse, ...r.atencao]) assert.ok(ids.includes(id), id + ' vem do arquivo');
  assert.ok(r.texto.length > 40 && r.fazer.length > 10);
  if (r.estresse.length) {
    assert.match(r.titulo, /sinais? em estresse/);
    assert.match(r.texto, /Não é ordem de vender/);
  }
  assert.doesNotMatch(r.titulo + r.texto + r.fazer, /\d+(,\d+)?\s*%/, 'sem número inventado');
});

let pw = null; try { pw = require('playwright'); } catch {}
const temNavegador = !!pw && (() => { try { return fs.existsSync(pw.chromium.executablePath()) || !!process.env.CHROMIUM_PATH || fs.existsSync('/usr/bin/chromium'); } catch { return !!process.env.CHROMIUM_PATH; } })();

test('v1457 E2E: Pulso parado na tela e abas inteiras no iPhone e no PC', { skip: !temNavegador && 'sem navegador neste ambiente', timeout: 150000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    fs.mkdirSync('test-results', { recursive: true });
    for (const [nome, width, height] of [['iphone', 390, 844], ['desktop', 1440, 900]]) {
      const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' });
      await page.route('https://**', (r) => r.abort());
      await page.goto(base + '/?demo=1', { waitUntil: 'load' });
      await page.locator('#splash').waitFor({ state: 'hidden' });
      await page.locator('[data-dt393-action="menu"]').first().click();
      await page.locator('#dt394-drawer [data-dt393-route="mercado"]').first().click();
      const tabs = page.locator('#app nav.m403-primary-tabs').first();
      await tabs.waitFor({ state: 'visible' });
      const cortadas = await tabs.evaluate((nav) => [...nav.querySelectorAll('button')].filter((b) => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
      assert.deepEqual(cortadas, [], nome + ': nenhuma aba cortada');
      await tabs.locator('[data-navroute="mercado:lab"]').click();
      await page.locator('#app .sw9').first().waitFor({ state: 'visible' });
      await page.waitForTimeout(2500);
      const trocas = await page.evaluate(() => new Promise((ok) => {
        let n = 0;
        const app = document.getElementById('app');
        const mo = new MutationObserver((ms) => { for (const m of ms) for (const r of m.removedNodes) if (r.nodeType === 1 && (r.matches?.('.sw9') || r.querySelector?.('.sw9'))) n++; });
        mo.observe(app, { childList: true, subtree: true });
        setTimeout(() => { mo.disconnect(); ok(n); }, 4000);
      }));
      await page.screenshot({ path: 'test-results/v1457-pulso-' + nome + '.png' });
      assert.equal(trocas, 0, nome + ': o Pulso não foi redesenhado sem mudança de conteúdo');
      const lateral = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(lateral <= 1, nome + ': sem rolagem lateral (' + lateral + 'px)');
      await page.close();
    }
  });
});
