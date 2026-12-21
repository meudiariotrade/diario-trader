// v1666 — Financial Academy só no layout novo: volta para o Hoje em todas as telas, 6 seções numa linha no celular,
// sem blocos repetidos no Hoje e sem id interno aparecendo no "Continuar".
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

test('celular: voltar para Hoje de qualquer tela, seções numa linha e sem blocos antigos', { timeout: 180000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  const raiz = '#app:not(.v503-fantasma) .dt397-studies.dt-est-interno';
  await p.evaluate(() => { tab = 'estudos'; ESV = 'est'; render(); });
  await expect(p.locator(raiz + ' .fa-acad')).toBeVisible();
  // 6 seções na mesma linha.
  const tops = await p.locator(raiz + ' nav.dt397-category .dt397-chip').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
  assert.equal(tops.length, 6);
  assert.equal(new Set(tops).size, 1, 'seções numa linha só: ' + tops.join(','));
  // Mapa do Luciano: Hoje, Aulas, Biblioteca, Prática, Inglês e Cérebro IA; Hoje sem sub-abas.
  assert.deepEqual(await p.locator(raiz + ' nav.dt397-category .dt397-chip').allInnerTexts().then((t) => t.map((x) => x.replace(/\s+/g, ' ').trim())), ['Hoje', 'Aulas', 'Biblioteca', 'Prática', 'Inglês', 'Cérebro IA']);
  assert.equal(await p.locator(raiz + ' .v596-sub').count(), 0, 'Hoje sem sub-abas');
  await expect(p.locator(raiz + ' .fa-acoes [data-dt397-view="foco"]')).toBeVisible();
  await expect(p.locator(raiz + ' .fa-acoes [data-estv="reg"]')).toBeVisible();
  // Hoje sem os blocos antigos repetidos.
  for (const sel of ['.dt1323-trilhas', '.dt1119-est-quick', '.dt982-est-hero', '.v596-continuar', '.dt397-suggestions', '[data-brain-open]', '#dt393-workspace .kv'])
    assert.equal(await p.locator(raiz + ' ' + sel).evaluateAll((els) => els.filter((e) => e.getClientRects().length).length), 0, sel + ' fora da tela');
  // Cada tela tem "← Hoje" e ele leva de volta.
  for (const v of ['brain', 'aul', 'liv', 'cnpi', 'fac', 'desemp', 'treino', 'ing', 'econ', 'estd', 'eco', 'foco', 'rpy']) {
    await p.evaluate((vista) => { ESV = vista; render(); scrollTo(0, 0); }, v);
    const voltar = p.locator(raiz + ' .fa-voltar');
    await expect(voltar, 'voltar em ' + v).toBeVisible();
    // A tela pode ser refeita pelo demo logo depois de abrir: mede de novo até estabilizar.
    await expect.poll(() => p.evaluate((sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().height) : 0; }, raiz + ' .fa-voltar'), { message: 'toque de 44 px em ' + v }).toBeGreaterThanOrEqual(44);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral em ' + v);
    if (v === 'liv') await expect(p.locator(raiz + ' .fa-criar')).toBeVisible();
    if (v === 'aul') await expect(p.locator(raiz + ' .fa-curso [data-dt397-view="econ"]')).toBeVisible();
    if (v === 'treino') assert.deepEqual(await p.locator(raiz + ' .v596-sub [data-dt397-view]').allInnerTexts(), ['Simulado CNPI-T', 'Leitura de gráfico', 'Replay de pregão', 'Laboratório']);
    if (v === 'brain') assert.deepEqual(await p.locator(raiz + ' .v596-sub [data-dt397-view]').allInnerTexts(), ['Cérebro IA', 'Prompts']);
    if (v === 'brain') {
      await voltar.click();
      await expect.poll(() => p.evaluate(() => ESV)).toBe('est');
      await expect(p.locator(raiz + ' .fa-acad')).toBeVisible();
    }
  }
  assert.deepEqual(erros, []);
}));

test('Continuar não mostra id interno de registros antigos', { timeout: 90000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  const nome = await p.evaluate(() => {
    const h = enHoje();
    S.ax = S.ax || {};
    S.ax.en = Object.assign(S.ax.en || {}, { min: {} });
    S.ax.foco = [{ d: h, min: 20, n: 'Mentor PDF · fa7e96e8-bf54-4a50-9040-1234567890ab' }];
    return DiarioAcademiaTela.resumo().continuar.nome;
  });
  assert.equal(nome, 'Mentor PDF');
}));
