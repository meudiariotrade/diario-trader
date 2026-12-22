// v1660 — a aba Estudos é a Financial Academy: mesmo lugar, mesmo conteúdo, nome novo e painel no topo da tela inicial.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { expect } = require('playwright/test');
const { withApp } = require('./helpers/app.cjs');

const AXE = 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js';
async function axe(p, seletor) {
  const ok = await p.addScriptTag({ url: AXE }).then(() => true, () => false);
  if (!ok) return null; // sem rede no runner: o resto do teste continua valendo
  return p.evaluate((sel) => axe.run(sel, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    .then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.length)), seletor);
}
// No CI (CAPTURA_BASE64=1) as capturas saem no log em JPEG, para conferir o visual sem baixar artefatos.
async function captura(p, nome) {
  if (!process.env.CAPTURA_BASE64) return;
  const b = await p.screenshot({ type: 'jpeg', quality: 45 });
  console.log('CAPTURA ' + nome + ' ' + b.toString('base64'));
}
// Abre a lista de disciplinas de uma academia (clica de novo se a tela tiver sido refeita no meio).
async function abrirAcademia(painel, id) {
  const d = painel.locator('details[data-fa-acad="' + id + '"]');
  await expect.poll(async () => {
    if (!(await d.evaluate((e) => e.open))) await d.locator('> summary').click();
    return d.evaluate((e) => e.open);
  }, { message: 'academia ' + id + ' aberta' }).toBe(true);
}
const semRolagemLateral = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth
  && [...document.querySelectorAll('#app:not(.v503-fantasma) .fa-acad *')].every((n) => n.getBoundingClientRect().right <= innerWidth + 0.5));

test('fontes: sem aba, tela ou entrada nova; só o nome exibido muda e a rota continua "estudos"', () => {
  const ler = (f) => fs.readFileSync(f, 'utf8');
  const tela = ler('src/academia/academia-tela.js');
  assert.doesNotMatch(tela, /fa-root|data-fa-abrir|role', 'dialog'|addEventListener\(/, 'nenhuma tela por cima nem ouvinte');
  assert.match(ler('src/navigation/organizacao-v573.js'), /\['estudos','Financial Academy'\]/);
  assert.match(ler('src/contracts/dominios.js'), /estudos:\{nome:'Financial Academy'/);
  assert.match(ler('src/domains/layers/02-carteira-e-terminal.js'), /\$\{painel1660\}\$\{trilhas1323\}/);
});

test('Financial Academy no PC: a aba Estudos com o novo nome abre com o painel e o Inglês continua igual', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => window.DIARIO_PRONTO === true); // antes disso o boot troca o S e apaga o que o teste escreveu
  await p.evaluate(() => {
    const h = enHoje(), ontem = new Date(Date.parse(h + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
    S.ax = S.ax || {};
    S.ax.en = Object.assign(S.ax.en || {}, { min: { [h]: 12, [ontem]: 8 }, r: { 'a:hello': { box: 1, next: h }, 'a:bye': { box: 2, next: '2999-01-01' } } });
    S.ax.foco = [{ d: h, min: 25, mat: 'cnpi', n: 'CNPI-T' }];
    S.ax.estRev = [{ id: 'x', d: h, mat: 'cnpi', top: 'Dow' }, { id: 'y', d: h, feita: 1 }];
  });
  const entrada = p.locator('#org-side [data-org-rota="estudos"]');
  await expect(entrada).toHaveAttribute('aria-label', 'Financial Academy');
  await expect(p.locator('[data-fa-abrir]')).toHaveCount(0);
  await entrada.click();
  await expect.poll(() => p.evaluate(() => tab)).toBe('estudos');
  const painel = p.locator('#app:not(.v503-fantasma) .fa-acad');
  await expect(painel).toBeVisible();
  await expect(p.locator('#fa-root')).toHaveCount(0);
  const r = await p.evaluate(() => DiarioAcademiaTela.resumo());
  assert.equal(r.sequencia, 2, 'dois dias seguidos com estudo');
  assert.equal(r.minSemana, 45, '12 + 8 de Inglês e 25 de outro estudo');
  assert.equal(r.revisoes, 2, 'uma palavra de Inglês e uma revisão de estudo vencem hoje');
  await expect(painel.getByRole('button', { name: 'Continuar', exact: true })).toBeVisible();
  // v1666: Hoje só com o painel novo; trilhas, atalhos, busca e cartões antigos saem da tela.
  for (const sel of ['.dt1323-uni-search', '.dt1323-trilhas', '.dt1119-est-quick', '.dt982-est-hero', '.dt397-suggestions', '[data-brain-open]'])
    await expect(p.locator('#app:not(.v503-fantasma) ' + sel).first()).toBeHidden();
  // Disciplinas abrem dentro de cada academia; planejadas não têm botão.
  await abrirAcademia(painel, 'fin');
  await expect(painel.locator('details[data-fa-acad="fin"] .fa-disc', { hasText: 'Valuation' }).locator('button')).toHaveCount(1);
  await expect(painel.locator('details[data-fa-acad="fin"] .fa-disc', { hasText: 'Livermore' }).locator('button')).toHaveCount(0);
  // O demo às vezes refaz a tela sozinho: reabre a academia se for preciso antes de procurar o botão.
  await expect.poll(async () => { await abrirAcademia(painel, 'fin'); return painel.getByRole('button', { name: 'Abrir: Certificação CNPI-T', exact: true }).isVisible(); }, { message: 'botão Abrir do CNPI-T visível' }).toBe(true);
  for (const [width, height] of [[1440, 900], [390, 844], [320, 800]]) {
    await p.setViewportSize({ width, height });
    await expect.poll(() => semRolagemLateral(p), { message: 'sem rolagem lateral em ' + width }).toBe(true);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  fs.mkdirSync('test-results', { recursive: true });
  await p.screenshot({ path: 'test-results/financial-academy-aba-1440.png', fullPage: false });
  await p.evaluate(() => scrollTo(0, 0));
  await captura(p, 'pc-hoje');
  await p.evaluate(() => scrollTo(0, 640));
  await captura(p, 'pc-hoje-baixo');
  await p.evaluate(() => scrollTo(0, 0));
  const v = await axe(p, '#app:not(.v503-fantasma) .fa-acad');
  if (v) assert.deepEqual(v, [], 'axe sem violações no painel');
  // Abrir Inglês leva à tela de Inglês de sempre, dentro da mesma aba.
  await expect.poll(async () => { await abrirAcademia(painel, 'idiomas'); return painel.getByRole('button', { name: 'Abrir: Inglês', exact: true }).isVisible(); }, { message: 'botão Abrir do Inglês visível' }).toBe(true);
  await painel.getByRole('button', { name: 'Abrir: Inglês', exact: true }).click();
  await expect.poll(() => p.evaluate(() => tab + ':' + ESV)).toBe('estudos:ing');
  await expect(p.locator('#app:not(.v503-fantasma) .fa-acad')).toHaveCount(0);
  await p.waitForTimeout(600);
  await captura(p, 'pc-ingles');
  await p.locator('#app:not(.v503-fantasma) nav.dt397-category [data-dt397-view="aul"]').first().click();
  await expect.poll(() => p.evaluate(() => ESV)).toBe('aul');
  await p.waitForTimeout(400);
  await captura(p, 'pc-aulas');
  assert.deepEqual(erros, []);
}));

test('Financial Academy no celular: menu ☰ mostra o novo nome e o painel cabe na tela', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => window.DIARIO_PRONTO === true); // antes disso o boot troca o S e apaga o que o teste escreveu
  await p.locator('[data-dt393-action="menu"]').first().click();
  const item = p.locator('#dt394-drawer [data-dt393-route="estudos"]').first();
  await expect(item).toContainText('Financial Academy');
  await item.click();
  const painel = p.locator('#app:not(.v503-fantasma) .fa-acad');
  await expect(painel).toBeVisible();
  await expect.poll(() => semRolagemLateral(p), { message: 'sem rolagem lateral em 390' }).toBe(true);
  const alturas = await painel.locator('button,summary').evaluateAll((bs) => bs.filter((b) => b.getClientRects().length).map((b) => Math.round(b.getBoundingClientRect().height)));
  assert.ok(alturas.every((h) => h >= 40), 'toque com 40 px ou mais no celular: ' + alturas.join(','));
  const v = await axe(p, '#app:not(.v503-fantasma) .fa-acad');
  if (v) assert.deepEqual(v, [], 'axe sem violações no celular');
  fs.mkdirSync('test-results', { recursive: true });
  await p.screenshot({ path: 'test-results/financial-academy-aba-390.png' });
  await captura(p, 'cel-hoje');
  assert.deepEqual(erros, []);
}));

test('Financial Academy no modo claro: mesmo painel, cores claras, sem rolagem lateral e sem violações', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  for (const [width, height, nome] of [[1440, 900, 'pc-claro'], [390, 844, 'cel-claro']]) {
    const p = await browser.newPage({ viewport: { width, height } }), erros = [];
    p.on('pageerror', (e) => erros.push(e.message));
    await p.addInitScript(() => { try { localStorage.setItem('diario-theme', JSON.stringify('light')); } catch {} });
    await p.goto(base + '/?demo=1');
    await p.locator('#splash').waitFor({ state: 'hidden' });
    await p.waitForFunction(() => window.DIARIO_PRONTO === true); // antes disso o boot troca o S e apaga o que o teste escreveu
    await p.evaluate(() => {
      if (document.documentElement.getAttribute('data-v427-tema') !== 'claro') document.documentElement.setAttribute('data-v427-tema', 'claro');
      const h = enHoje();
      S.ax = S.ax || {};
      S.ax.en = Object.assign(S.ax.en || {}, { min: { [h]: 15 }, r: { 'a:hello': { box: 1, next: h } } });
      tab = 'estudos'; ESV = 'est'; render();
    });
    const painel = p.locator('#app:not(.v503-fantasma) .fa-acad');
    await expect(painel).toBeVisible();
    await expect.poll(() => p.evaluate(() => { const el = document.querySelector('#app:not(.v503-fantasma) .fa-acad .fa-kpi'); return el ? getComputedStyle(el).backgroundColor : ''; }), { message: 'cartões brancos no modo claro' }).toBe('rgb(248, 247, 244)');
    await expect.poll(() => p.evaluate(() => { const el = document.querySelector('#app:not(.v503-fantasma) .fa-acad .fa-primario'); return el ? getComputedStyle(el).backgroundImage : ''; }), { message: 'botão principal âmbar no modo claro' }).toContain('gradient');
    await expect.poll(() => p.evaluate(() => { const el = document.querySelector('#app:not(.v503-fantasma) nav.dt397-category .dt397-chip:not(.on)'); return el ? getComputedStyle(el).color : ''; }), { message: 'seções com texto escuro no modo claro' }).not.toBe('rgb(241, 245, 249)');
    await expect.poll(() => semRolagemLateral(p), { message: 'sem rolagem lateral em ' + width }).toBe(true);
    const v = await axe(p, '#app:not(.v503-fantasma) .fa-acad');
    if (v) assert.deepEqual(v, [], 'axe sem violações no modo claro');
    await p.evaluate(() => scrollTo(0, 0));
    await captura(p, nome);
    // Inglês no mesmo visual (só cores e cartões; a trilha e as lições são as de sempre).
    await p.evaluate(() => { ESV = 'ing'; render(); scrollTo(0, 0); });
    await expect(p.locator('#app:not(.v503-fantasma) .duometa')).toBeVisible();
    await expect.poll(() => p.evaluate(() => { const el = document.querySelector('#app:not(.v503-fantasma) .duometa'); return el ? getComputedStyle(el).backgroundColor : ''; }), { message: 'meta do Inglês em cartão branco no modo claro' }).toBe('rgb(248, 247, 244)');
    await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: 'Inglês sem rolagem lateral em ' + width }).toBe(true);
    await p.waitForTimeout(300);
    await captura(p, nome + '-ingles');
    // Aulas no mesmo visual.
    await p.evaluate(() => { ESV = 'aul'; render(); scrollTo(0, 0); });
    await expect(p.locator('#app:not(.v503-fantasma) .tp-aulas-nav')).toBeVisible();
    await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: 'Aulas sem rolagem lateral em ' + width }).toBe(true);
    await p.waitForTimeout(300);
    await captura(p, nome + '-aulas');
    assert.deepEqual(erros, []);
    await p.close();
  }
}));

test('Financial Academy: todas as telas da aba abrem nos dois modos, sem erro e sem rolagem lateral', { timeout: 240000 }, async () => withApp(async (browser, base) => {
  const VISTAS = ['liv', 'cnpi', 'fac', 'desemp', 'treino', 'econ', 'estd', 'eco', 'foco', 'rpy'];
  for (const tema of ['escuro', 'claro']) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }), erros = [];
    p.on('pageerror', (e) => erros.push(e.message));
    if (tema === 'claro') await p.addInitScript(() => { try { localStorage.setItem('diario-theme', JSON.stringify('light')); } catch {} });
    await p.goto(base + '/?demo=1');
    await p.locator('#splash').waitFor({ state: 'hidden' });
    await p.waitForFunction(() => window.DIARIO_PRONTO === true); // antes disso o boot troca o S e apaga o que o teste escreveu
    for (const v of VISTAS) {
      await p.evaluate(([vista, t]) => {
        if (t === 'claro' && document.documentElement.getAttribute('data-v427-tema') !== 'claro') document.documentElement.setAttribute('data-v427-tema', 'claro');
        tab = 'estudos'; ESV = vista; render(); scrollTo(0, 0);
      }, [v, tema]);
      await expect(p.locator('#app:not(.v503-fantasma) .dt397-studies.dt-est-interno')).toBeVisible();
      await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: v + ' sem rolagem lateral (' + tema + ')' }).toBe(true);
      await p.waitForTimeout(350);
      await captura(p, 'tela-' + tema + '-' + v);
    }
    // Mentor 3D, dentro de Aulas.
    await p.evaluate(() => { ESV = 'aul'; render(); scrollTo(0, 0); });
    const mentor = p.locator('#app:not(.v503-fantasma) [data-tp-aula-sub="mentor"]');
    if (await mentor.count()) { await mentor.first().click(); await p.waitForTimeout(500); await captura(p, 'tela-' + tema + '-mentor'); }
    assert.deepEqual(erros, [], 'sem erros de página (' + tema + ')');
    await p.close();
  }
}));
