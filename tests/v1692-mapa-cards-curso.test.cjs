'use strict';
/* v1692 — mapa mental e cards em todo capítulo; o curso abre certo no primeiro toque. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const L = require('../src/studies/curso-leitor-v1686.js'), G = require('../scripts/gerar-cursos.cjs');
const SET = () => JSON.parse(fs.readFileSync('src/studies/cursos/setores.json', 'utf8'));
test('os 182 capítulos têm mapa e cards, dentro dos limites do desenho', () => {
  let n = 0; for (const id of Object.keys(L.CURSOS)) for (const c of JSON.parse(fs.readFileSync('src/studies/cursos/' + id + '.json', 'utf8')).capitulos) { assert.equal(c.card?.ramos.length, 6, c.id); assert.ok(c.secoes.some((s) => s.b.some((b) => b.g === c.card.graf)), c.id + ': o gráfico do card é do capítulo'); n++; }
  assert.deepEqual(G.setores(), SET()); assert.equal(n + Object.keys(SET()).length, 182);
});
test('no navegador: abre no primeiro toque só com os capítulos, mapa sem vazar e cards cheios', { timeout: 600000 }, async () => {
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    await p.evaluate(() => { localStorage.removeItem('diario-curso-aberto-v1690'); DiarioRotas.navigate('estudos'); });
    await p.locator('.dt397-category button', { hasText: 'Aulas' }).first().click();
    // A conta entra depois da primeira pintura: era isso que zerava o curso escolhido no primeiro toque.
    await p.evaluate('SESS=Object.assign({}, typeof SESS !== "undefined" && SESS, { uid: "conta-nova" })');
    await p.locator('[data-fa-abrir-trilha="tecnica"]').first().click();
    await p.waitForSelector('.cu-mod', { timeout: 5000 });
    assert.equal(await p.locator('text=Estúdio de conhecimento').count(), 0);
    assert.equal(await p.locator('.cu-linha:not(.cu-pv)').count(), 12);
    await p.locator('[data-ac-aula="tecnica-dow"]').first().click(); await p.waitForSelector('.cm-mapa svg');
    // v1710: no redesenho o mapa vem junto, no mesmo instante (barrou a publicação da v1709).
    assert.deepEqual(await p.evaluate(() => { const s = [...document.querySelectorAll('.cm-sec')][0], id = s.dataset.mapaCap, d = document.createElement('div'); d.innerHTML = DiarioCardsCurso.secao(id); return [!!d.querySelector('.cm-mapa svg'), d.querySelector('.cm-mapa').innerHTML === s.querySelector('.cm-mapa').innerHTML]; }), [true, true]);
    const m = await p.evaluate(() => { const s = document.querySelector('.cm-mapa svg').getBoundingClientRect(); return { larg: s.width, lado: document.documentElement.scrollWidth - innerWidth, fora: [...document.querySelectorAll('.cm-mapa text')].filter((t) => t.getBoundingClientRect().right > s.right + 1).length, menor: Math.min(...[...document.querySelectorAll('.cm-mapa text')].map((t) => +t.getAttribute('font-size'))) }; });
    assert.equal(m.lado, 0); assert.equal(m.fora, 0); assert.ok(m.menor >= 15, 'letra ' + m.menor);
    await p.locator('[data-cm-img="carrossel"]').click(); await p.waitForSelector('#cm-previa img:nth-child(6)', { timeout: 20000 });
    assert.deepEqual(await p.evaluate(async () => Promise.all([...document.querySelectorAll('#cm-previa img')].map(async (i) => { await i.decode(); return i.naturalWidth + 'x' + i.naturalHeight; }))), Array(6).fill('1080x1350'));
    await p.keyboard.press('Escape'); assert.equal(await p.locator('#cm-previa').count(), 0);
    // O mapa de todos os capítulos, na tela do celular e do PC, sem texto cortado.
    // Repete com uma letra bem mais larga: o aparelho pode não ter a fonte que o canvas mediu.
    const corta = (larguras) => p.evaluate(async (larguras) => {
      const cs = []; for (const id of Object.keys(DiarioCursos.CURSOS)) cs.push(...(await DiarioCursos.carregar(id)).capitulos);
      // Daqui para baixo nada de await: a tela não pode se redesenhar no meio da medida.
      const o = [], sec = document.querySelector('.cm-sec'), q = sec.querySelector('.cm-mapa');
      for (const larg of larguras) { q.style.width = larg + 'px'; for (const c of cs) { sec.dataset.mapaCap = c.id; delete q.dataset.feito; DiarioCardsCurso.monta(); const r = q.firstElementChild.getBoundingClientRect(); if ([...q.querySelectorAll('text')].some((t) => { const b = t.getBoundingClientRect(); return b.right > r.right + 0.5 || b.left < r.left - 0.5; })) o.push(c.id + ' ' + larg + ' ' + [...q.querySelectorAll('text')].map((t) => [t.getBoundingClientRect(), t.textContent]).filter(([b]) => b.right > r.right + 0.5 || b.left < r.left - 0.5).map(([b, t]) => t + ' ' + (b.right - r.right).toFixed(1) + ' ' + (r.left - b.left).toFixed(1)).join(' / ')); } }
      q.style.width = ''; sec.dataset.mapaCap = 'tecnica-dow'; delete q.dataset.feito; DiarioCardsCurso.monta(); return o;
    }, larguras);
    assert.deepEqual(await corta([300, 336, 390, 900]), []);
    const larga = await p.addStyleTag({ content: 'html:root:root:root:root:root body #app#app#app#app svg text{font-family:monospace!important}' }); assert.deepEqual(await corta([336, 900]), []); await larga.evaluate((e) => e.remove());
    // Todos os cards de todos os cursos: cabem, com letra legível, sem texto fora da folha e sem faixa vazia.
    const ruins = await p.evaluate(async () => {
      const o = [], M = DiarioCardsCurso, F = [], ver = (id, a, g) => { ['carrossel', 'retrato', 'quad', 'story'].flatMap((k) => M.paginas({ cap: a, graf: g }, k, M.ESCURO)).forEach((q, i) => { if (!q.cabe) o.push(id + ' ' + i + ' não cabe'); if (q.letra < (i === 2 ? 20 : 22)) o.push(id + ' ' + i + ' letra ' + q.letra.toFixed(1)); F.push([id + ' ' + i, q]); }); };
      for (const id of Object.keys(DiarioCursos.CURSOS)) { const d = await DiarioCursos.carregar(id); for (const c of d.capitulos) { const x = DiarioCursos.paraCard(c.id); ver(c.id, x.cap, x.graf); } }
      const s = await (await fetch('./src/studies/cursos/setores.json')).json(); for (const [id, a] of Object.entries(s)) ver(id, { ...a, curso: 'Análise por setor' }, null);
      const cx = document.createElement('div'); cx.style.cssText = 'position:absolute;left:0;top:0;width:1080px'; document.body.appendChild(cx); const som = cx.attachShadow({ mode: 'open' }); // como na imagem: sem o CSS do app
      for (const [n, q] of F) { som.innerHTML = q.svg; const r = som.firstElementChild.getBoundingClientRect(); for (const t of som.querySelectorAll('text')) { const b = t.getBoundingClientRect(); if (b.width && (b.right > r.right - 20 || b.left < r.left + 20 || b.bottom > r.bottom - 10)) { o.push(n + ' vaza: ' + t.textContent.slice(0, 40)); break; } } }
      cx.remove(); return o;
    });
    assert.deepEqual(ruins, []);
  });
});
