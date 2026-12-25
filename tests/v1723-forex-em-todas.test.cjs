const test = require('node:test'), assert = require('node:assert/strict'), { withApp } = require('./helpers/app.cjs');
test('v1723: conta só com Forex aparece em Início, Meu dia, Operações, Desempenho e Revisão', { timeout: 180000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.evaluate(() => {
    const D = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE');
    S.trades = []; S.lanc = []; S.days = {};
    S.ops = [0, 0, 1].map((n, i) => ({ id: 'mt' + i, s: 'XAUUSD', side: 'C', entry: '100', stop: '99', target: '', lots: 0.1, rk: 10, st: 'closed', dt: D(n) + 'T10:10', dtx: D(n) + 'T11:10', x: '101', res: i ? 20 : -10, cost: 0 }));
  });
  const texto = async () => { await p.waitForTimeout(1300); return p.evaluate(() => document.querySelector('#app').innerText); };
  await p.evaluate(() => DiarioRotas.navigate('home')); assert.doesNotMatch(await texto(), /Registre o primeiro trade/);
  await p.evaluate(() => DiarioRotas.navigate('dia'));
  const dia = await texto(); assert.doesNotMatch(dia, /Nenhum trade registrado|sem foto|sem dizer se seguiu/);
  await p.evaluate(() => DiarioRotas.navigate('ops'));
  const ops = await texto(); assert.match(ops, /XAUUSD/); assert.doesNotMatch(ops, /Nenhum trade encerrado hoje/);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.dt975-trdesk')].some((e) => e.offsetWidth)), false, 'lista duplicada no celular');
  await p.evaluate(() => { tab = 'stats'; render(); }); assert.doesNotMatch(await texto(), /Registre ao menos dois trades|Ainda não há trades encerrados/);
  await p.evaluate(() => { tab = 'rev'; render(); }); assert.match(await texto(), /Seguiu as regras\s+–/);
  await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(900);
  await p.locator('.dt975-tr-row').first().click(); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => [tab, AV, /^mt\d$/.test(OX), S.trades.length]), ['ativos', 'op', true, 0]);
  assert.deepEqual(await p.evaluate(() => [regrasPct([{ rules: 's' }, { rules: 'n' }, { rules: '' }]), regrasPct([{ rules: '' }])]), [0.5, null]);
  assert.deepEqual(erros, []);
}));
test('v1723: abas de Trades trocam sem transição de página; bloco aberto não refaz a entrada; atualizar não tira o bloco do lugar', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); // com as transições que o aparelho tem
    window.__vt = 0; const o = document.startViewTransition; if (o) document.startViewTransition = function (f) { window.__vt++; return o.call(document, f); };
    window.__esmaece = 0; const a = Element.prototype.animate; Element.prototype.animate = function (k, x) { if (Array.isArray(k) && k[0]?.opacity < 0.9) window.__esmaece++; return a.call(this, k, x); };
  });
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(1500);
  await p.evaluate(() => { window.__vt = 0; });
  for (const t of ['trades', 'swing', 'opc', 'ativos', 'stats', 'rev', 'ops']) { await p.evaluate((x) => { tab = x; render(); }, t); await p.waitForTimeout(350); }
  assert.equal(await p.evaluate(() => window.__vt), 0);
  await p.evaluate(() => { tab = 'stats'; STMOD = 'ex'; render(); }); await p.waitForTimeout(900);
  await p.evaluate(() => { const s = [...document.querySelectorAll('#app details.nfer:not([open]) > summary')].find((x) => x.getClientRects().length); s.click(); }); await p.waitForTimeout(500);
  assert.ok(await p.evaluate(() => document.querySelectorAll('#app details.nfer[open]').length) > 0);
  await p.evaluate(() => { window.__esmaece = 0; render(); }); await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => window.__esmaece), 0, 'redesenho não pode apagar o bloco que já estava aberto');
  await p.evaluate(() => DiarioRotas.navigate('home'));
  await p.waitForFunction(() => document.querySelector('.simple-home-signals #v518-mov[data-v518-ready]'), null, { timeout: 15000 });
  await p.evaluate(async () => { const e = document.querySelector('#v518-mov'); window.__mov = e; await DIARIO_V518.cartao(true); });
  assert.equal(await p.evaluate(() => window.__mov.isConnected && !!window.__mov.closest('.simple-home-signals')), true);
}));
test('v1723: Carteira e Imposto redesenham prontos: nada nasce preto no tema claro nem some depois', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => localStorage.setItem('diario-theme', '"light"'));
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  const acompanha = (sel, prop) => p.evaluate(async ([sel, prop]) => {
    const vistos = new Set(); render(); const t0 = performance.now();
    await new Promise((ok) => { const f = () => { setTimeout(() => { const e = document.querySelector('#app ' + sel); if (e) vistos.add(prop === 'cor' ? getComputedStyle(e).backgroundColor : String(Math.round(e.getBoundingClientRect().top + scrollY))); performance.now() - t0 < 900 ? requestAnimationFrame(f) : ok(); }, 0); }; requestAnimationFrame(f); });
    return [...vistos];
  }, [sel, prop]);
  await p.evaluate(() => DiarioRotas.navigate('carteiras')); await p.waitForTimeout(1500);
  const cor = await acompanha('[data-open-ql1363]', 'cor'); assert.equal(cor.length, 1, cor.join(' → '));
  await p.evaluate(() => DiarioRotas.navigate('imposto')); await p.waitForTimeout(1500);
  const topo = await acompanha('[data-a="vw"]', 'topo'); assert.equal(topo.length, 1, topo.join(' → '));
}));
test('v1723: Trades tem as mesmas barras em todas as telas e o cabeçalho não é refeito', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => localStorage.setItem('diario-theme', '"light"'));
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  const barras = () => p.evaluate(() => [document.querySelector('.dt393-title').textContent, ...['.org-opsnav', '#v4-subnav .v4-primary'].map((q) => { const e = document.querySelector('#app ' + q); return e.innerText.replace(/\n+/g, '/') + '@' + Math.round(e.getBoundingClientRect().left) + ',' + Math.round(e.getBoundingClientRect().top + scrollY); })].join('|'));
  await p.evaluate(() => DiarioRotas.navigate('ops')); await p.waitForTimeout(900);
  const modelo = await barras();
  for (const t of ['trades', 'swing', 'opc', 'ativos', 'stats', 'rev']) { await p.evaluate((x) => { tab = x; render(); }, t); await p.waitForTimeout(300); assert.equal(await barras(), modelo, t); }
  // Em Desempenho, tocar numa modalidade continua em Desempenho.
  await p.evaluate(() => { tab = 'stats'; STMOD = ''; render(); }); await p.waitForTimeout(300);
  await p.locator('#v4-subnav .v4-primary button', { hasText: 'Swing' }).click(); await p.waitForTimeout(500);
  assert.deepEqual(await p.evaluate(() => [tab, STMOD, scrollY, document.querySelector('.org-opsnav .on').textContent]), ['stats', 'sw', 0, 'Desempenho']);
  // O cabeçalho e a busca ficam parados na troca de tela; nada da tela nova entra na antiga.
  await p.evaluate(() => { window.__topo = document.querySelector('#dt393-global-head .dt393-topactions'); });
  const xs = new Set();
  for (const r of ['home', 'mercado', 'analises', 'mais', 'imposto', 'dia']) { await p.evaluate((x) => DiarioRotas.navigate(x), r); await p.waitForTimeout(500); xs.add(await p.evaluate(() => Math.round(document.querySelector('.dt954-search-pill').getBoundingClientRect().left))); assert.equal(await p.evaluate(() => window.__topo.isConnected), true, r); }
  assert.equal(xs.size, 1, [...xs].join(' '));
}));
test('v1723: no claro, botão que chega depois nasce claro', { timeout: 60000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage(); await p.addInitScript(() => localStorage.setItem('diario-theme', '"light"'));
  await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' });
  const lum = await p.evaluate(async () => { const b = document.createElement('button'); b.className = 'btn s'; b.textContent = 'novo'; document.querySelector('#app').append(b); await Promise.resolve(); await null; return +getComputedStyle(b).backgroundColor.match(/\d+/)[0]; });
  assert.ok(lum > 200, String(lum));
}));
