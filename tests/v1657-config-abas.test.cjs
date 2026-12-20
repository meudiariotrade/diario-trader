// v1657: Configurações por tema (sub-abas) e abertura sempre na tela principal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

// Mesma ordem que a tela "mais" tem hoje (inventário de 20/12/2026, celular).
const MAIS = `<section id="dt414-settings"><h1>Configurações</h1><div class="dt414-essentials"><button data-dt414-go="conta">Conta e sincronização</button></div></section>
<section id="atl842" class="card atl842"><h2>Atalhos do iPhone · WhatsApp</h2></section>
<section id="ms-modo" class="card ms-modo"><h2>Modo do aplicativo</h2></section>
<div class="platform-area" hidden></div>
<h1>Preferências</h1><p class="mut">Personalize a aparência do seu espaço.</p>
<section class="mt1341-mais-link"><h2>Máquina do Tempo</h2><button data-navroute="mercado:ext">Abrir</button></section>
<section class="m355-alerts-link"><h2>Alertas e notificações</h2><button data-navroute="mercado:al">Gerenciar</button></section>
<h2>Aparência</h2><div class="seg" id="tema"></div><div class="seg" id="cores"></div>
<h2>No computador</h2><div class="seg" id="pc"></div><div class="sm mut" id="pcnota"></div>
<h2>Bloqueio do app</h2><div id="lkc" class="card"></div>
<h2>Atalhos da Siri</h2><div class="card" id="siri"></div>
<div id="inicard" class="card">Abrir o app direto em</div>
<h2>Parceiro de responsabilidade</h2><div class="card" id="parceiro"></div>
<h2>Modo família</h2><div class="card" id="familia"></div>
<h2>Densidade da interface</h2><p class="mut sm" id="densp"></p><div class="pro-subtabs" id="dens"></div>`;

function montaDom() {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(`<!doctype html><body><div id="app"><section id="dt393-workspace"><div class="dt393-native dt395-native-mais">${MAIS}</div></section></div></body>`, { runScripts: 'outside-only' });
  const w = dom.window;
  w.eval('var tab="home"; var MKT={tab:"cq"};');
  w.eval(ler('src/navigation/config-abas-v1657.js'));
  return w;
}
const desenha = (w, rota) => { w.eval(`tab=${JSON.stringify(rota)}`); w.dispatchEvent(new w.Event('diario:render')); };
function temNavegador() {
  if (process.env.CHROMIUM_PATH || fs.existsSync('/usr/bin/chromium')) return true;
  try { return fs.existsSync(require('playwright').chromium.executablePath()); } catch { return false; }
}
const abaDe = (w, sel) => w.document.querySelector(sel)?.closest('.cfg1657-painel')?.id.replace('cfg1657-p-', '');

test('v1657: cada bloco de Configurações vai para a sub-aba do seu tema e nada é apagado', { skip: !fs.existsSync(path.join(raiz, 'node_modules/jsdom')) }, () => {
  const w = montaDom();
  desenha(w, 'mais');
  const d = w.document;
  const tabs = [...d.querySelectorAll('#cfg1657 .cfg1657-tabs [role=tab]')].map((b) => b.textContent);
  assert.deepEqual(tabs, ['Conta e sincronização', 'Alertas e atalhos', 'Aparência', 'Segurança e privacidade', 'Status do sistema', 'Gestão e plano']);
  assert.equal(d.querySelector('.cfg1657-tabs').tagName, 'DIV', 'sub-abas em div role=tablist (§10.4)');
  assert.equal(d.querySelector('.cfg1657-tabs').getAttribute('role'), 'tablist');
  // Abre na tela principal: Conta e sincronização.
  assert.equal(d.getElementById('cfg1657').dataset.aba, 'conta');
  assert.equal(d.getElementById('cfg1657-p-conta').hidden, false);
  assert.equal(d.getElementById('cfg1657-p-alertas').hidden, true);
  // Tudo que é alerta numa sub-aba só.
  assert.equal(abaDe(w, '.m355-alerts-link'), 'alertas');
  assert.equal(abaDe(w, '#atl842'), 'alertas');
  assert.equal(abaDe(w, '#siri'), 'alertas');
  // Aparência, segurança e gestão.
  for (const sel of ['#ms-modo', '#tema', '#cores', '#pc', '#pcnota', '#inicard', '#dens', '#densp']) assert.equal(abaDe(w, sel), 'preferencias', sel);
  assert.equal(d.querySelector('#cfg1657-p-preferencias .cfg1657-blocos').firstElementChild.id, 'ms-modo', 'Modo do aplicativo abre a sub-aba Aparência');
  // Alertas: o cartão de alertas primeiro, depois WhatsApp e Siri.
  assert.deepEqual([...d.querySelectorAll('#cfg1657-p-alertas .cfg1657-blocos > *')].map((n) => n.id || n.className), ['m355-alerts-link', 'atl842', 'cfg1657-bloco']);
  assert.equal(abaDe(w, '#lkc'), 'seguranca');
  assert.equal(abaDe(w, '#parceiro'), 'gestao');
  assert.equal(abaDe(w, '#familia'), 'gestao');
  // Atalhos para as ferramentas internas.
  const ir = (aba) => [...d.querySelectorAll(`#cfg1657-p-${aba} .cfg1657-link`)].map((b) => b.dataset.dt414Go);
  assert.deepEqual(ir('conta'), ['conta']);
  assert.deepEqual(ir('sistema'), ['status']);
  assert.deepEqual(ir('seguranca'), ['termos']);
  assert.deepEqual(ir('gestao'), ['mesa', 'carreira']);
  // Escondidos, não apagados: cartão antigo, título "Preferências" e Máquina do Tempo (fica em Mercado › Tempo).
  for (const sel of ['#dt414-settings', '.mt1341-mais-link']) {
    const el = d.querySelector(sel);
    assert.ok(el && el.hidden && el.hasAttribute('data-cfg1657-fora'), sel);
  }
  // Nada solto fora das sub-abas.
  const soltos = [...d.querySelector('.dt395-native-mais').children].filter((n) => n.id !== 'cfg1657' && !n.hasAttribute('data-cfg1657-fora'));
  assert.deepEqual(soltos.map((n) => n.outerHTML.slice(0, 40)), []);
});

test('v1657: trocar de sub-aba, teclado, blocos que chegam depois e volta de uma ferramenta', { skip: !fs.existsSync(path.join(raiz, 'node_modules/jsdom')) }, async () => {
  const w = montaDom();
  desenha(w, 'mais');
  const d = w.document;
  d.querySelector('[data-cfg-aba="alertas"]').click();
  assert.equal(d.getElementById('cfg1657-p-alertas').hidden, false);
  assert.equal(d.getElementById('cfg1657-p-conta').hidden, true);
  assert.equal(d.querySelector('[data-cfg-aba="alertas"]').getAttribute('aria-selected'), 'true');
  // Seta para a direita vai para Aparência.
  d.querySelector('[data-cfg-aba="alertas"]').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(w.DiarioConfigAbas.atual(), 'preferencias');
  // Re-desenho da mesma tela mantém a sub-aba escolhida.
  desenha(w, 'mais');
  assert.equal(w.DiarioConfigAbas.atual(), 'preferencias');
  // Bloco que chega depois (backup da conta) entra sozinho na sub-aba certa.
  const bk = d.createElement('section'); bk.id = 'v512-bk'; d.querySelector('.dt395-native-mais').appendChild(bk);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(abaDe(w, '#v512-bk'), 'conta');
  // O diagnóstico de fontes (posto no fim do #app, fora da lista) vai para Status do sistema.
  const dg = d.createElement('details'); dg.id = 'diagnostico-contexto'; d.getElementById('app').appendChild(dg);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(abaDe(w, '#diagnostico-contexto'), 'sistema');
  // Sai para Status do sistema e volta: abre a sub-aba Status do sistema.
  desenha(w, 'status');
  desenha(w, 'mais');
  assert.equal(w.DiarioConfigAbas.atual(), 'sistema');
  // Entrar vindo de outra tela qualquer abre sempre a tela principal.
  desenha(w, 'home');
  desenha(w, 'mais');
  assert.equal(w.DiarioConfigAbas.atual(), 'conta');
  // Fora de Configurações nada é mexido.
  desenha(w, 'home');
  assert.ok(d.getElementById('cfg1657'), 'a tela antiga só some no próximo desenho do app');
});

test('v1657: o cartão principal de Configurações não depende do render síncrono (View Transition)', () => {
  const src = ler('src/domains/layers/02-carteira-e-terminal.js');
  assert.match(src, /window\.addEventListener\("diario:render", b\)/, 'recuperacao-v414 refaz o cartão quando a tela nova fica pronta');
  assert.match(src, /#app:not\(\.v503-fantasma\) \.dt393-native/, 'procura no #app vivo, não no fantasma');
  const cfg = JSON.parse(ler('release.config.json'));
  assert.ok(cfg.sources['src/app-layers.js'].includes('src/navigation/config-abas-v1657.js'));
  assert.match(ler('src/app-theme.css'), /v1657 — Configurações por tema/);
});

test('v1657 (navegador): Mais › Configurações abre na tela principal mesmo com a animação de troca de tela', { timeout: 120000, skip: !temNavegador() }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
      const p = await ctx.newPage();
      const erros = [];
      p.on('pageerror', (e) => erros.push(e.message));
      await p.route('https://**', (r) => r.abort());
      await p.goto(base + '/?capa=0');
      await p.locator('#splash').waitFor({ state: 'hidden' });
      // Igual ao iPhone: sem a marca de automação a troca de tela usa View Transition (desenho adiado).
      await p.evaluate(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true }); } catch {} });
      assert.equal(await p.evaluate(() => navigator.webdriver), false);
      const app = p.locator('#app:not(.v503-fantasma)');
      await p.evaluate(() => DiarioRotas.navigate('home'));
      await p.waitForTimeout(600);
      await p.evaluate(() => DiarioRotas.navigate('mais'));
      await p.waitForTimeout(900);
      await app.locator('#cfg1657 [role=tablist]').waitFor({ state: 'visible' });
      assert.equal(await app.locator('#cfg1657').getAttribute('data-aba'), 'conta', 'abre em Conta e sincronização');
      assert.equal(await app.locator('#cfg1657 .cfg1657-tabs [role=tab]').count(), 6);
      assert.ok(await app.locator('#cfg1657-p-conta [data-dt414-go="conta"]').isVisible());
      // Status do sistema e volta: cabeçalho "← Configurações" existe e a volta cai na sub-aba Status.
      await app.locator('[data-cfg-aba="sistema"]').click();
      await app.locator('#cfg1657-p-sistema [data-dt414-go="status"]').click();
      await p.waitForTimeout(900);
      await app.locator('#dt414-back [data-dt414-go="mais"]').waitFor({ state: 'visible' });
      await app.locator('#dt414-back [data-dt414-go="mais"]').click();
      await p.waitForTimeout(900);
      assert.equal(await app.locator('#cfg1657').getAttribute('data-aba'), 'sistema');
      // Alertas: tudo numa sub-aba só.
      await app.locator('[data-cfg-aba="alertas"]').click();
      assert.ok(await app.locator('#cfg1657-p-alertas .m355-alerts-link').isVisible());
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem transbordar na largura ' + vp.width);
      assert.deepEqual(erros, []);
      await ctx.close();
    }
  });
});
