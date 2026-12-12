// v1507: botões do Conselho respondem na própria aba (Mesa Redonda, Helmer, Dalio etc.), sem abrir o chat da Áurea.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { expect } = require('playwright/test');
const http = require('node:http');
const path = require('node:path');
const { webkit, devices } = require('playwright');
const { withApp } = require('./helpers/app.cjs');

/* Mesmo servidor do helpers/app.cjs, abrindo o WebKit (motor do Safari no iPhone). */
function webkitInstalado() { try { return fs.existsSync(webkit.executablePath()); } catch { return false; } }
async function withAppWebkit(run) {
  const root = path.resolve(__dirname, '..');
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await webkit.launch({ headless: true });
    await run(browser, 'http://127.0.0.1:' + server.address().port);
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function abrirConselho(p, base) {
  await p.route('https://**', r => r.abort());
  await p.goto(base);
  await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.evaluate(() => { document.getElementById('onb')?.remove(); S.seed = 1; S.trades = []; S.days = {}; tab = 'mercado'; render(); });
  await p.evaluate(() => DiarioRotas.navigate('analises'));
  await expect(p.locator('#an-root')).toBeVisible();
  // Simula a Áurea: guarda a resposta no histórico como a função real faz e marca se o chat foi aberto.
  await p.evaluate(() => {
    window.__chatAberto1507 = 0;
    window.__perguntas1507 = [];
    if (window.TraderChat) window.TraderChat.open = () => { window.__chatAberto1507++; };
    else window.TraderChat = { open: () => { window.__chatAberto1507++; } };
    const eco = typeof ECO !== 'undefined' ? ECO : window.ECO;
    window.ecoPergunta = async (e, opt) => {
      window.__perguntas1507.push(String(e));
      await new Promise(r => setTimeout(r, 150));
      eco.l.push({ id: 't' + Date.now(), q: (opt && opt.pergunta) || e, em: new Date().toISOString(), r: { titulo: 'Leitura de teste', resumo: 'RESPOSTA DE TESTE 1507', explicacao: ['Primeiro ponto.'] }, por: 'conselho' });
    };
  });
}

for (const [nome, opcoes, abrir] of [['pc', { viewport: { width: 1440, height: 1000 } }, withApp], ['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, withApp], ['iphone-webkit', { ...devices['iPhone 13'] }, withAppWebkit]]) {
  test('v1507 Conselho no ' + nome + ': Mesa Redonda e Helmer respondem na própria aba', { timeout: 150000 }, (t) => {
    /* A suíte completa (npm test) não instala o WebKit; o passo próprio da v1507 instala e roda este cenário. */
    if (abrir === withAppWebkit && !webkitInstalado()) { t.skip('WebKit não instalado neste passo'); return; }
    return abrir(async (browser, base) => {
    const p = await (await browser.newContext({ ...opcoes, serviceWorkers: 'block' })).newPage();
    const erros = [];
    p.on('pageerror', e => erros.push(e.message));
    await abrirConselho(p, base);

    // Mesa Redonda: "Reunir O Conselho" mostra uma confirmação visível.
    await p.locator('[data-an-cmodo="mesa"]').click();
    await p.locator('#an-mesa-tk').fill('VALE3');
    // v1511: a tela redesenha quando os dados chegam; o ativo digitado não pode voltar para PETR4.
    await p.locator('[data-an-cmodo="mesa"]').click();
    await expect(p.locator('#an-mesa-tk')).toHaveValue('VALE3');
    await p.locator('[data-an-mesa-run]').click();
    await expect(p.locator('.an-mesa-reuniao')).toBeVisible();
    await expect(p.locator('.an-mesa-reuniao')).toContainText('VALE3');
    await expect(p.locator('#an-mesa-tk')).toHaveValue('VALE3');

    // Debate Touro × Urso + Risco: resposta aparece na Mesa, sem abrir o chat.
    await expect(p.locator('[data-debate-mesa-1363]')).toBeVisible();
    await p.locator('[data-debate-mesa-1363]').click();
    const painel = p.locator('#an-aurea-aba-1507');
    await expect(painel).toBeVisible();
    await expect(painel).toContainText('RESPOSTA DE TESTE 1507');
    await expect(painel).toContainText('Debate Touro × Urso + Risco · VALE3');
    await expect(p.locator('[data-debate-mesa-1363]')).toBeVisible();
    assert.equal(await p.evaluate(() => window.__chatAberto1507), 0, 'o chat da Áurea não pode abrir');
    assert.match(await p.evaluate(() => window.__perguntas1507[0] || ''), /VALE3/);
    fs.mkdirSync('test-results', { recursive: true });
    await p.screenshot({ path: 'test-results/v1507-mesa-debate-' + nome + '.png', fullPage: true });

    // A resposta pertence à Mesa: some no Duelo e volta ao retornar.
    await p.locator('[data-an-cmodo="duelo"]').click();
    await expect(p.locator('#an-aurea-aba-1507')).toHaveCount(0);
    await p.locator('[data-an-cmodo="mesa"]').click();
    await expect(p.locator('#an-aurea-aba-1507')).toContainText('RESPOSTA DE TESTE 1507');
    await p.locator('[data-an-aurea-fechar]').click();
    await expect(p.locator('#an-aurea-aba-1507')).toHaveCount(0);

    // Helmer: a pergunta do campo responde na aba do Helmer.
    await p.locator('[data-an-membro="helmer"]').click();
    await p.locator('#an-command').fill('Quais poderes a WEGE3 tem?');
    await p.locator('#an-form button[type="submit"]').click();
    await expect(p.locator('#an-aurea-aba-1507')).toContainText('RESPOSTA DE TESTE 1507');
    assert.equal(await p.evaluate(() => window.__chatAberto1507), 0, 'o chat da Áurea não pode abrir');
    assert.match(await p.evaluate(() => window.__perguntas1507.at(-1)), /^@helmer /);
    await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: 'sem rolagem lateral' }).toBe(true);
    await p.screenshot({ path: 'test-results/v1507-helmer-' + nome + '.png', fullPage: true });
    /* O teste corta a internet; o WebKit registra cada pedido cortado como erro da página. Esses não contam. */
    assert.deepEqual(erros.filter((m) => !/access control checks|Load failed|Failed to fetch|NetworkError/i.test(m)), []);
  });
  });
}
