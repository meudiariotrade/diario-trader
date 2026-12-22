'use strict';
/* v1690 — todo curso abre dentro de Aulas, sem o Estúdio antigo; o PDF não prende o app instalado numa tela sem saída. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { withApp } = require('./helpers/app.cjs');

test('service worker: abrir um arquivo (PDF) entrega o arquivo, não a página do app', () => {
  const sw = fs.readFileSync('src/service-worker.js', 'utf8');
  assert.match(sw, /response\.ok && !\/text\\\/html\/i\.test\(response\.headers\.get\('content-type'\)\|\|''\)\)return response;/);
  assert.match(sw, /\\\.pdf\$\/i\.test\(path\)/, 'sem internet, o PDF mostra como voltar ao app');
});

const foto = async (p, nome) => { if (!process.env.CAPTURA_BASE64) return; const b = await p.screenshot({ type: 'jpeg', quality: 50 }); console.log('CAPTURA ' + nome + ' ' + b.toString('base64')); };

for (const [nome, vp, claro] of [['celular', { width: 390, height: 844 }, false], ['celular-claro', { width: 390, height: 844 }, true], ['pc', { width: 1440, height: 900 }, false]]) test('os 11 cursos abrem em Aulas, sem o Estúdio, e voltam para a lista · ' + nome, { timeout: 240000 }, () => withApp(async (browser, base) => {
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
  if (claro) await ctx.addInitScript(() => localStorage.setItem('diario-theme', JSON.stringify('light')));
  const p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.evaluate(() => DiarioRotas.navigate('estudos'));
  if (claro) await p.evaluate(() => document.documentElement.setAttribute('data-v427-tema', 'claro'));
  const aba = () => p.locator('.dt397-category .on').innerText().then((t) => t.trim());
  const semEstudio = async (onde) => {
    assert.equal(await p.locator('.de-secoes:visible').count(), 0, 'sem os botões do Estúdio em ' + onde);
    assert.equal(await p.locator('.ca-head:visible', { hasText: 'Estúdio de conhecimento' }).count(), 0, 'sem o cabeçalho do Estúdio em ' + onde);
    assert.equal(await p.locator('.ca-head:visible', { hasText: 'ACADEMIA DE MERCADO' }).count(), 0, 'sem a lista antiga da Academia em ' + onde);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem lateral em ' + onde);
  };
  await p.locator('.dt397-category button', { hasText: 'Aulas' }).click();
  const ids = await p.locator('[data-fa-abrir-trilha]').evaluateAll((bs) => bs.map((b) => b.dataset.faAbrirTrilha));
  assert.equal(ids.length, 11);
  for (const id of ids) {
    await p.locator('[data-fa-abrir-trilha="' + id + '"]').click();
    await p.locator('.cu .cu-mod').first().waitFor();
    assert.equal(await aba(), 'Aulas', 'curso ' + id + ' fica em Aulas');
    assert.equal(await p.evaluate(() => ESV), 'curso');
    await semEstudio('índice de ' + id);
    if (id === 'tecnica') await foto(p, 'v1690-indice-' + nome);
    // Abre o primeiro capítulo e volta ao índice, sempre em Aulas.
    await p.locator('.cu-linha[data-ac-aula]').first().click();
    await p.locator('[data-ac-voltar]').first().waitFor();
    assert.equal(await aba(), 'Aulas', 'capítulo de ' + id + ' fica em Aulas');
    await semEstudio('capítulo de ' + id);
    if (id === 'setores') await foto(p, 'v1690-setores-capitulo-' + nome);
    await p.locator('[data-ac-voltar]').first().click();
    await p.locator('.cu .cu-mod').first().waitFor();
    await p.locator('.cu-volta[data-dt397-view="aul"]').click();
    await p.locator('[data-fa-abrir-trilha]').first().waitFor();
    assert.equal(await aba(), 'Aulas');
  }
  // Pelo Estúdio da Biblioteca, a trilha também abre em Aulas.
  await p.evaluate(() => { const st = CentralPratica._estado; st.material = null; st.secao = 'academia'; st.academia = { trilha: 'todos', aula: null }; ESV = 'estd'; render(); });
  await p.locator('[data-ac-trilha="tecnica"]').first().click();
  await p.locator('.cu .cu-mod').first().waitFor();
  assert.equal(await aba(), 'Aulas'); assert.equal(await p.evaluate(() => ESV), 'curso');
  await semEstudio('curso aberto pelo Estúdio');
  // App reaberto com a vista de curso e sem estado: volta o último curso aberto.
  await p.evaluate(() => { const st = CentralPratica._estado; st.secao = 'criar'; st.academia = { trilha: 'todos', aula: null }; ESV = 'curso'; render(); });
  await p.locator('.cu .cu-mod').first().waitFor();
  assert.equal(await aba(), 'Aulas');
  assert.deepEqual(erros, []);
  await ctx.close();
}));

test('app instalado: Abrir em PDF manda o arquivo para compartilhar e não sai do app', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { get: () => true });
    window.__pdfs = [];
    navigator.canShare = (d) => !!(d && d.files && d.files.length);
    navigator.share = async (d) => { window.__pdfs.push(d.files.map((f) => [f.name, f.type, f.size])); };
  });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.evaluate(() => DiarioRotas.navigate('estudos'));
  await p.locator('.dt397-category button', { hasText: 'Aulas' }).click();
  await p.locator('[data-fa-abrir-trilha="tecnica"]').click();
  await p.locator('.cu .cu-mod').first().waitFor();
  const antes = p.url();
  await p.locator('[data-curso-pdf="tecnica"]').click();
  await p.waitForFunction(() => window.__pdfs.length === 1);
  const [[nomeArq, tipo, tam]] = (await p.evaluate(() => window.__pdfs))[0];
  assert.equal(nomeArq, 'analise-tecnica.pdf'); assert.equal(tipo, 'application/pdf'); assert.ok(tam > 5e4);
  assert.equal(p.url(), antes, 'continua no app');
  assert.equal(ctx.pages().length, 1, 'não abriu janela nova');
  assert.deepEqual(erros, []);
  await ctx.close();
}));
