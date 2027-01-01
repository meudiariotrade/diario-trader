'use strict';
/* v1806 — no navegador: a seção "Geopolítica e mercados" aparece em Aulas (sem aba nova), a aula abre com o mesmo
 * leitor dos capítulos dos cursos, fica marcada em Aulas, volta para a lista e não estoura a largura. */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { withApp } = require('./helpers/app.cjs');
const foto = async (p, nome) => { if (!process.env.CAPTURA_BASE64) return; const b = await p.screenshot({ type: 'jpeg', quality: 55 }); console.log('CAPTURA ' + nome + ' ' + b.toString('base64')); };

const { fixtureTela: fixture } = require('./helpers/aula-geo-v1808.cjs');

for (const [nome, vp, claro] of [['celular', { width: 390, height: 844 }, false], ['celular-claro', { width: 390, height: 844 }, true], ['pc', { width: 1440, height: 900 }, false]]) test('geopolítica em Aulas: lista, aula aberta e volta · ' + nome, { timeout: 180000 }, () => withApp(async (browser, base) => {
  const fx = await fixture(), ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
  if (claro) await ctx.addInitScript(() => localStorage.setItem('diario-theme', JSON.stringify('light')));
  const p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.evaluate(() => DiarioRotas.navigate('estudos'));
  if (claro) await p.evaluate(() => document.documentElement.setAttribute('data-v427-tema', 'claro'));
  await p.locator('.dt397-category button', { hasText: 'Aulas' }).click();
  await p.locator('.ag-wrap').waitFor();
  await p.evaluate((f) => DiarioAulasGeo.usar(f.lista, [f.aula]), fx);
  await p.locator('.ag-card').first().waitFor();
  assert.equal(await p.locator('.ag-card').count(), 6, 'seis na tela, o resto em "Ver as 8 aulas"');
  assert.equal(await p.locator('[data-fa-abrir-trilha]').count() > 0, true, 'os cursos continuam em Aulas');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem lateral na lista');
  /* A demonstração às vezes redesenha a tela sozinha: mede tudo de uma vez, no próprio navegador, e tenta de novo se o elemento sumiu no meio. */
  const medida = await (await p.waitForFunction(() => { const q = (s) => document.querySelector(s)?.getBoundingClientRect(); const a = q('.ag-card'), b = q('.ag-wrap .fa-cv-head small'); return a && b ? [a.x, a.right, b.x, b.right] : null; })).jsonValue();
  for (const [x, r, nome] of [[medida[0], medida[1], 'cartão'], [medida[2], medida[3], 'contagem de aulas']]) assert.ok(x >= 0 && r <= vp.width + 1, nome + ' cabe na tela (' + Math.round(r) + ' de ' + vp.width + ')');
  const raio = await (await p.waitForFunction(() => { const e = document.querySelector('.ag-card'); return e ? parseFloat(getComputedStyle(e).borderTopLeftRadius) || null : null; })).jsonValue(); assert.equal(raio, 16, 'cartão de 16 px, não pílula');
  const lado = await p.locator('.ag-card').evaluateAll((l) => l.slice(0, 2).map((e) => e.getBoundingClientRect().top)); if (vp.width < 700) assert.ok(lado[1] > lado[0], 'no celular, um cartão embaixo do outro');
  await foto(p, 'v1806-lista-' + nome);
  await p.locator('[data-ag-mais]').click(); assert.equal(await p.locator('.ag-card').count(), 8);
  await p.locator('.ag-card').first().click();
  await p.locator('.ag-aula .cg-cap').waitFor();
  assert.equal(await p.evaluate(() => ESV), 'geo'); assert.equal((await p.locator('.dt397-category .on').innerText()).trim(), 'Aulas', 'a aula fica marcada em Aulas');
  const secoes = await p.locator('.ag-aula .cg-cap section[data-sec] h3').allInnerTexts();
  assert.deepEqual(secoes.slice(0, 2), ['1. O que aconteceu', '2. Como chegamos aqui']); assert.equal(secoes.at(-1), 'Fontes');
  assert.ok(await p.locator('.ag-aula', { hasText: 'Aula escrita por IA' }).count(), 'texto de IA identificado');
  assert.equal(await p.locator('.ag-fontes a[target="_blank"][rel="noopener noreferrer"]').count(), 4);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem lateral na aula');
  await foto(p, 'v1806-aula-' + nome);
  /* a demonstração às vezes redesenha a tela sozinha: rola pelo seletor, não por um elemento guardado */ await p.waitForFunction(() => { const e = document.querySelector('.ag-aula .cg-cap section[data-sec="5"]'); if (e) e.scrollIntoView({ block: 'start' }); return !!e; }); await foto(p, 'v1806-mercados-' + nome);
  await p.locator('[data-ag-lida]').click(); assert.equal(await p.locator('[data-ag-lida]').getAttribute('aria-pressed'), 'true');
  await p.locator('.ag-aula .cu-volta[data-dt397-view="aul"]').click();
  await p.locator('.ag-card.lida').first().waitFor(); assert.equal(await p.evaluate(() => ESV), 'aul');
  /* App reaberto na vista da aula sem aula escolhida: volta para Aulas, sem tela vazia. */
  await p.evaluate(() => { localStorage.removeItem('diario-aula-geo-aberta-v1806'); ESV = 'geo'; render(); });
  await p.locator('.ag-wrap').waitFor(); assert.equal(await p.evaluate(() => ESV), 'aul');
  assert.deepEqual(erros, []);
  await ctx.close();
}));
