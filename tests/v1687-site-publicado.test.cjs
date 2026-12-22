'use strict';
/* v1687 — o app como ele é no site: endereço do GitHub Pages, sem a pasta dados-publicos. Curso, Backtest e outros dados precisam abrir;
 * o Número Mágico aparece no topo da ficha do FII; e a tela do Conselho não derruba quem está digitando. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const RAIZ = path.resolve(__dirname, '..'), SITE = 'https://meudiariotrade.github.io/diario-trader/', RAW = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/';
const TIPO = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const publicos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'publication.manifest.json'), 'utf8')).dynamic;

async function noSite(browser, viewport = { width: 1440, height: 1000 }) {
  const p = await (await browser.newContext({ viewport, serviceWorkers: 'block' })).newPage(); p.pedidos = [];
  await p.route('**/*', (r) => {
    const u = r.request().url().split(/[?#]/)[0]; p.pedidos.push(u);
    const rel = u.startsWith(SITE) ? u.slice(SITE.length) || 'index.html' : u.startsWith(RAW) ? u.slice(RAW.length) : null;
    if (rel === null) return r.abort();
    const f = path.join(RAIZ, rel), fora = u.startsWith(SITE) && /\.(json|pdf)$/.test(rel) && !publicos[rel];
    if (fora || !f.startsWith(RAIZ) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ body: fs.readFileSync(f), contentType: TIPO[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
  });
  await p.goto(SITE); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  await p.evaluate(() => { document.getElementById('onb')?.remove(); S.seed = 1; });
  return p;
}

test('no endereço do site: curso, Backtest, opções e juros abrem', { timeout: 120000 }, () => withApp(async (browser) => {
  const p = await noSite(browser);
  const r = await p.evaluate(async () => {
    const abre = (f) => fetch(f, { cache: 'no-cache', credentials: 'omit' }).then((x) => x.status, (e) => String(e));
    return { curso: (await DiarioCursos.carregar('tecnica')).capitulos.length, backtest: await abre('dados-publicos/backtest-preco-justo.json'), opcoes: await abre('./dados-publicos/opcoes-b3/indice.json'), juros: await abre('dados-publicos/fred-eua.json?x=1'), inexistente: await abre('dados-publicos/nao-existe.json') };
  });
  assert.deepEqual(r, { curso: 12, backtest: 200, opcoes: 200, juros: 200, inexistente: 404 });
  assert.deepEqual(p.pedidos.filter((u) => u.startsWith(SITE + 'dados-publicos/')), [], 'nenhum pedido vai para a pasta que não existe no site');
}));

for (const [nome, vp] of [['pc', { width: 1440, height: 1000 }], ['celular', { width: 390, height: 844 }]]) test('Número Mágico no topo da ficha do FII e explicado em Renda · ' + nome, { timeout: 120000 }, () => withApp(async (browser) => {
  const p = await noSite(browser, vp);
  await p.evaluate(() => DiarioAnalises.abrirBusca949 && DiarioRotas.navigate('analises'));
  await p.evaluate(async () => { await DiarioAnalisesPlus.garantirFiis(); await DiarioFichasCompletas?.carregar?.('fii'); });
  await p.evaluate(() => DiarioAnalises.abrirBusca949('fii', 'MXRF11'));
  const topo = p.locator('.ap-hk > div', { hasText: 'Número Mágico' }); await topo.waitFor();
  const n = +(await topo.locator('b').innerText()).split(' ')[0].replace(/\D/g, '');
  assert.ok(n > 50 && n < 200, 'MXRF11 rende perto de 1% ao mês: ' + n);
  await p.locator('[data-ap-sub="div"]').first().click();
  const cx = p.locator('[data-magico1687]'); await cx.waitFor();
  const t = await cx.innerText(); assert.match(t, new RegExp('Número Mágico: ' + n + ' cotas')); assert.match(t, /média de 12 meses/i); assert.match(t, /último rendimento/i);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.FOTO) { const foto = async (sel, f) => { await p.waitForTimeout(1500); await p.evaluate((x) => document.querySelector(x).scrollIntoView({ block: 'center' }), sel); await p.waitForTimeout(300); await p.screenshot({ path: f }); }; await foto('[data-magico1687]', '/tmp/mag-' + nome + '.png'); await p.locator('[data-ap-sub="visao"]').first().click(); await foto('.ap-hk', '/tmp/magt-' + nome + '.png'); }
}));

test('Conselho: a tela redesenha com a pessoa digitando e o campo continua com o foco e o texto', { timeout: 120000 }, () => withApp(async (browser) => {
  const p = await noSite(browser);
  await p.evaluate(() => DiarioRotas.navigate('analises'));
  await p.locator('[data-an-cmodo="mesa"]').click();
  await p.locator('#an-mesa-tk').fill('VA'); await p.locator('#an-mesa-tk').press('End');
  await p.evaluate(() => DiarioAnalises.refresh());
  await p.keyboard.type('LE3');
  assert.equal(await p.locator('#an-mesa-tk').inputValue(), 'VALE3');
  /* seleção também sobrevive: selecionar tudo, redesenhar e digitar troca o texto */
  await p.locator('#an-mesa-tk').selectText(); await p.evaluate(() => DiarioAnalises.refresh()); await p.keyboard.type('ITUB4');
  assert.equal(await p.locator('#an-mesa-tk').inputValue(), 'ITUB4');
}));
