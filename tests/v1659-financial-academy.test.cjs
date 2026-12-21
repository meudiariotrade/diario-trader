// v1659 — Fase 3: tela própria da Financial Academy (entrada no Diário, volta, celular e PC, acessibilidade).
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
const semRolagemLateral = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#fa-root *')].every((n) => n.getBoundingClientRect().right <= innerWidth + 0.5));

test('Financial Academy: entra pela barra lateral, mostra o painel, abre Inglês e volta', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }), erros = [], rede = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  // Progresso de estudo conhecido para conferir os números do painel (só em memória, modo demonstração).
  await p.evaluate(() => {
    const h = enHoje(), ontem = new Date(Date.parse(h + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
    S.ax = S.ax || {};
    S.ax.en = Object.assign(S.ax.en || {}, { min: { [h]: 12, [ontem]: 8 }, r: { 'a:hello': { box: 1, next: h }, 'a:bye': { box: 2, next: '2999-01-01' } } });
    S.ax.foco = [{ d: h, min: 25, mat: 'cnpi', n: 'CNPI-T' }];
    S.ax.estRev = [{ id: 'x', d: h, mat: 'cnpi', top: 'Dow' }, { id: 'y', d: h, feita: 1 }];
  });
  let olhando = false;
  p.on('request', (r) => { if (olhando && /supabase|\/functions\/v1\//.test(r.url())) rede.push(r.url()); });
  const entrada = p.locator('#org-side [data-fa-abrir]');
  await expect(entrada).toBeVisible();
  await expect(entrada).toHaveAttribute('aria-label', 'Financial Academy');
  olhando = true;
  await entrada.click();
  const tela = p.locator('#fa-root');
  await expect(tela).toBeVisible();
  await expect(tela).toHaveAttribute('role', 'dialog');
  await expect(p.getByRole('heading', { name: /^Financial Academy/ })).toBeFocused();
  const r = await p.evaluate(() => DiarioAcademiaTela.resumo());
  assert.equal(r.sequencia, 2, 'dois dias seguidos com estudo');
  assert.equal(r.minSemana, 45, '12 + 8 de Inglês e 25 de outro estudo');
  assert.equal(r.revisoes, 2, 'uma palavra de Inglês e uma revisão de estudo vencem hoje');
  assert.equal(r.continuar.vista, 'ing');
  await expect(tela.locator('.fa-kpi').first()).toContainText('2');
  await expect(tela.getByRole('button', { name: 'Continuar', exact: true })).toBeVisible();
  fs.mkdirSync('test-results', { recursive: true });
  await p.screenshot({ path: 'test-results/financial-academy-1440-painel.png' });
  // Aba Disciplinas: 4 academias, planejadas sem botão, filtro por academia.
  await tela.getByRole('button', { name: 'Disciplinas', exact: true }).click();
  await expect(tela.getByRole('button', { name: 'Disciplinas', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(tela.locator('.fa-disc')).toHaveCount(await p.evaluate(() => DiarioAcademia.listarDisciplinas().length));
  await expect(tela.locator('.fa-disc', { hasText: 'Valuation' }).locator('button')).toHaveCount(0);
  await tela.getByRole('button', { name: 'Language Academy', exact: true }).click();
  await expect(tela.locator('.fa-disc')).toHaveCount(1);
  for (const [width, height] of [[1440, 900], [390, 844], [320, 800]]) {
    await p.setViewportSize({ width, height });
    await expect.poll(() => semRolagemLateral(p), { message: 'sem rolagem lateral em ' + width }).toBe(true);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  const v = await axe(p, '#fa-root');
  if (v) assert.deepEqual(v, [], 'axe sem violações na Academia');
  await p.screenshot({ path: 'test-results/financial-academy-1440-disciplinas.png' });
  olhando = false;
  // Abrir Inglês usa a tela atual de Estudos e mostra o caminho de volta.
  await tela.getByRole('button', { name: 'Abrir: Inglês', exact: true }).click();
  await expect(tela).toHaveCount(0);
  await expect.poll(() => p.evaluate(() => tab + ':' + ESV)).toBe('estudos:ing');
  const volta = p.locator('#app:not(.v503-fantasma) .fa-entrada-volta button');
  await expect(volta).toBeVisible();
  await volta.click();
  await expect(tela).toBeVisible();
  // Esc fecha; o foco volta para quem abriu.
  await p.keyboard.press('Escape');
  await expect(tela).toHaveCount(0);
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('fa-aberta')), false);
  // Sair de Estudos tira a barra de volta.
  await p.locator('#org-side [data-org-rota="home"]').click();
  await expect(p.locator('.fa-entrada-volta')).toHaveCount(0);
  assert.deepEqual(rede, [], 'a Academia não chama Supabase nem funções');
  assert.deepEqual(erros, []);
}));

test('Financial Academy no celular: entra pelo menu, sem rolagem lateral, e "Voltar ao Diário" fecha', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1');
  await p.locator('#splash').waitFor({ state: 'hidden' });
  await p.locator('[data-dt393-action="menu"]').first().click();
  const entrada = p.locator('#dt394-drawer [data-fa-abrir]');
  await expect(entrada).toBeVisible();
  const cls = await p.evaluate(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift' }); return 0; });
  await entrada.click();
  const tela = p.locator('#fa-root');
  await expect(tela).toBeVisible();
  await expect(p.locator('#dt394-drawer')).toBeHidden();
  await expect.poll(() => semRolagemLateral(p), { message: 'sem rolagem lateral em 390' }).toBe(true);
  const alturas = await tela.locator('button').evaluateAll((bs) => bs.filter((b) => b.getClientRects().length).map((b) => Math.round(b.getBoundingClientRect().height)));
  assert.ok(alturas.every((h) => h >= 40), 'botões com 40 px ou mais no celular: ' + alturas.join(','));
  const v = await axe(p, '#fa-root');
  if (v) assert.deepEqual(v, [], 'axe sem violações no celular');
  assert.equal(await p.evaluate(() => window.__cls), cls, 'abrir a Academia não desloca o layout');
  fs.mkdirSync('test-results', { recursive: true });
  await p.screenshot({ path: 'test-results/financial-academy-390.png' });
  await tela.getByRole('button', { name: 'Voltar ao Diário', exact: true }).click();
  await expect(tela).toHaveCount(0);
  assert.deepEqual(erros, []);
}));
