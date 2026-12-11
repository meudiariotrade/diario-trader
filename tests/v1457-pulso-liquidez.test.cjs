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

const AUREA = ler('src/shared/aurea-investigacao-v1407.js');

test('v1457: Sazonalidade EUA e L&S com tabelas na largura da tela', () => {
  assert.match(CSS, /\.v357-event-list\{grid-template-columns:minmax\(0,1fr\)!important\}/);
  assert.match(CSS, /\.v357-extra table\.us-v357-table\{min-width:0!important;width:100%!important;table-layout:fixed!important/);
  assert.match(CSS, /#v512-ls#v512-ls table\.v512-tab\{width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important\}/);
});

test('v1457: Áurea — Nova investigação mostra o que mudou e tabelas viram cartões no celular', () => {
  assert.equal((AUREA.match(/<table class="inv-tab"/g) || []).length, 4, 'as 4 tabelas marcadas');
  assert.match(AUREA, /data-inv-tabs/);
  assert.match(AUREA, /todosDossies\.length > 1/);
  assert.match(AUREA, /const vazia = /);
  assert.match(AUREA, /uiState\.aviso = vazia\s*\?/);
  assert.match(AUREA, /data-inv-aviso/);
  assert.match(AUREA, /garantirCssV1457\(d\)/);
});

test('v1457 E2E: Sazonalidade EUA, L&S e Áurea cabem no iPhone', { skip: !temNavegador && 'sem navegador neste ambiente', timeout: 120000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  const cssAurea = AUREA.match(/const CSS_V1457 = `([\s\S]*?)`;/)[1];
  await withApp(async (browser, base) => {
    fs.mkdirSync('test-results', { recursive: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await page.route('https://**', (r) => r.abort());
    await page.goto(base + '/?demo=1', { waitUntil: 'load' });
    await page.locator('#splash').waitFor({ state: 'hidden' });
    const fora = await page.evaluate((css) => {
      const linha = (c) => `<tr><th scope="row">${c}</th><td>12</td><td>+0,35%</td><td>1,12%</td><td>58%</td></tr>`;
      const box = document.createElement('div');
      box.id = 'v1457-teste';
      box.innerHTML = `<section class="v357-extra"><div class="v357-event-list"><details class="v357-event" open><summary>FOMC — decisão de juros <span>16 sessões D0</span></summary><div class="pro-table-scroll"><table class="us-table us-v357-table"><thead><tr><th>Janela / condição</th><th>Ocorrências</th><th>Média</th><th>|Mov.| médio</th><th>Positivas</th></tr></thead><tbody>${['D−1 (véspera)', 'D0 (dia da divulgação)', 'D+1 (dia seguinte)'].map(linha).join('')}</tbody></table></div></details></div></section>
      <div id="v512-ls" class="v512-pg"><table class="v512-tab"><thead><tr><th>Perna</th><th>Ativo</th><th>Quantidade</th></tr></thead><tbody><tr><td>Comprada</td><td>PETR4</td><td>1.000 ações (R$ 38.420,00)</td></tr><tr><td>Vendida</td><td>PRIO3</td><td>820 ações (R$ 38.401,60)</td></tr></tbody></table></div>
      <section id="aurea-inv-v1407"><div data-inv-tabs><button>Finalistas</button><button>Comparativo</button><button>Matriz de Evidências</button><button>Eliminadas</button></div><table class="inv-tab"><thead><tr><th>Ticker</th><th>Mercado</th><th>ROE</th><th>Mg. Líq.</th><th>Cresc. Rec.</th><th>Dív/PL</th><th>P/L</th><th></th></tr></thead><tbody><tr><td class="inv-l1">WEGE3 — WEG ON</td><td data-l="Mercado">B3</td><td data-l="ROE">31,2%</td><td data-l="Mg. Líq.">16,8%</td><td data-l="Cresc. Rec.">12,4%</td><td data-l="Dív/PL">0,12</td><td data-l="P/L">29,4</td><td class="inv-l1"><button>Ver evidências</button></td></tr></tbody></table></section>`;
      const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
      const app = document.getElementById('app'); app.prepend(box);
      return [...box.querySelectorAll('table, details, [data-inv-tabs]')].map((el) => ({ el: el.className || el.tagName, direita: Math.round(el.getBoundingClientRect().right - innerWidth) })).filter((x) => x.direita > 1);
    }, cssAurea);
    await page.locator('#v1457-teste').screenshot({ path: 'test-results/v1457-telas-iphone.png' });
    assert.deepEqual(fora, [], 'nada passa da borda direita');
    await page.close();
  });
});
