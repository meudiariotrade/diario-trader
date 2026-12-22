// v1667 — amostra de aula no formato de faculdade: trilha Gestão de risco com capítulos completos
// (objetivos, teoria, fórmulas, tabelas, exemplos resolvidos, exercícios com gabarito, resumo e bibliografia).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../src/studies/academia-capitulos.js');
const M = require('../src/studies/academia-mercado.js');

test('capítulos da trilha Gestão de risco existem para todas as 5 aulas, com ids iguais', () => {
  const risco = M.trilhas.find((t) => t.id === 'risco');
  const idsRisco = risco.aulas.map((a) => a.id).filter((id) => !/sequencias|carteira|plano/.test(id)); /* v1689: capítulos novos só existem no curso completo */
  const todos = C.lista();
  for (const id of idsRisco) {
    assert.ok(todos.includes(id), 'capítulo ausente em ' + id);
    const c = C.get(id);
    assert.ok(c.objetivos.length >= 3 && c.secoes.length >= 3 && c.resolvidos.length >= 2 && c.exercicios.length >= 3, id);
    assert.ok(c.refs.every((k) => C.REFS[k]), 'referência conhecida em ' + id);
    const txt = C.html(id).replace(/<[^>]+>/g, ' ');
    assert.ok(txt.split(/\s+/).length > 550, 'capítulo longo em ' + id);
    assert.doesNotMatch(txt, /\b\d+(,\d+)?R\b/, 'sem notação em R');
  }
});

test('aula com capítulo mostra o capítulo; aula sem capítulo continua igual', () => {
  const com = M.painel('x', { aula: 'risco-expectativa', trilha: 'risco' });
  assert.match(com, /class="cap1667"/);
  assert.doesNotMatch(com, /pa-blocos/);
  assert.match(com, /Exemplos resolvidos/);
  const sem = M.painel('x', { aula: 'tecnica-dow', trilha: 'tecnica' });
  assert.doesNotMatch(sem, /cap1667/);
  assert.match(sem, /pa-blocos/);
});

test('conteúdo estático, sem rede, e no pacote antes da Academia de Mercado', () => {
  const src = fs.readFileSync('src/studies/academia-capitulos.js', 'utf8');
  assert.doesNotMatch(src, /\bfetch\s*\(|supabase|setInterval|XMLHttpRequest/i);
  const lista = JSON.parse(fs.readFileSync('release.config.json', 'utf8')).sources['src/app-layers.js'];
  assert.ok(lista.indexOf('src/studies/academia-capitulos.js') > -1 && lista.indexOf('src/studies/academia-capitulos.js') < lista.indexOf('src/studies/academia-mercado.js'));
});

test('contas dos exemplos conferem', () => {
  const near = (a, b) => Math.abs(a - b) < 0.0011;
  assert.ok(near(1 - 0.99 ** 10, 0.096) && near(1 - 0.98 ** 10, 0.183) && near(1 - 0.95 ** 10, 0.401) && near(1 - 0.995 ** 10, 0.049));
  assert.ok(near(1 - 0.98 ** 8, 0.149) && near(0.15 / 0.85, 0.176) && near(0.3 / 0.7, 0.429) && near(0.45 - 0.55 / 2, 0.175));
  assert.ok(near(0.4 * 2.2 - 0.6 - 0.05, 0.23));
});

test('celular e PC: a aula abre como capítulo legível, sem rolagem lateral, nos modos escuro e claro', { timeout: 180000 }, async () => {
  const { expect } = require('playwright/test');
  const { withApp } = require('./helpers/app.cjs');
  const foto = async (p, nome) => { if (!process.env.CAPTURA_BASE64) return; const b = await p.screenshot({ type: 'jpeg', quality: 60, fullPage: true }); console.log('CAPTURA ' + nome + ' ' + b.toString('base64')); };
  await withApp(async (browser, base) => {
    for (const [nome, vp, claro] of [['cap-cel-escuro', { width: 390, height: 844 }, false], ['cap-cel-claro', { width: 390, height: 844 }, true], ['cap-pc-escuro', { width: 1440, height: 900 }, false]]) {
      const ctx = await browser.newContext({ viewport: vp });
      if (claro) await ctx.addInitScript(() => localStorage.setItem('diario-theme', JSON.stringify('light')));
      const p = await ctx.newPage(), erros = [];
      p.on('pageerror', (e) => erros.push(e.message));
      await p.goto(base + '/?demo=1');
      await p.locator('#splash').waitFor({ state: 'hidden' });
      if (claro) await p.evaluate(() => document.documentElement.setAttribute('data-v427-tema', 'claro'));
      await p.evaluate(() => { tab = 'estudos'; ESV = 'estd'; render(); });
      const raiz = '#app:not(.v503-fantasma)';
      await p.locator(raiz + ' [data-cp-secao="academia"]').first().click();
      await p.locator(raiz + ' [data-ac-trilha="setores"]').first().click();
      await p.locator(raiz + ' [data-ac-aula="setores-bancos"]').first().click();
      await expect(p.locator(raiz + ' .cap1667')).toBeVisible();
      await expect(p.locator(raiz + ' .cap1667 .cap-formula').first()).toBeVisible();
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral ' + nome);
      const fora = await p.locator(raiz + ' .cap1667 p, ' + raiz + ' .cap1667 li, ' + raiz + ' .cap1667 .cap-tr>span').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      assert.equal(fora, 0, 'texto dentro das caixas ' + nome);
      const tabelas = await p.locator(raiz + ' .cap1667 .cap-tab').evaluateAll((els) => els.filter((t) => t.getBoundingClientRect().right > t.parentElement.getBoundingClientRect().right + 1 || [...t.querySelectorAll('.cap-tr>span')].some((c) => c.scrollWidth > c.clientWidth + 1 || getComputedStyle(c).whiteSpace === 'nowrap')).length);
      assert.equal(tabelas, 0, 'tabelas inteiras, sem texto cortado ' + nome);
      assert.equal(await p.locator(raiz + ' .pa-exercicio').count(), 0, 'sem o exercício antigo repetido ' + nome);
      // Capa legível: título com contraste contra o fundo (claro e escuro).
      await expect(p.locator(raiz + ' .pa-capa h2').first()).toBeVisible();
      // Acha e mede no mesmo passo: a tela pode se redesenhar entre um e outro.
      const contraste = await p.evaluate((sel) => {
        const h = document.querySelector(sel);
        const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
        let el = h.closest('.pa-capa'), bg = getComputedStyle(el).backgroundImage, cor;
        const grad = bg && bg !== 'none' ? (bg.match(/rgba?\([^)]+\)/) || [])[0] : null;
        cor = grad || getComputedStyle(el).backgroundColor;
        const a = lum(getComputedStyle(h).color), b = lum(cor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      }, raiz + ' .pa-capa h2');
      assert.ok(contraste >= 4.5, 'capa legível ' + nome + ': ' + contraste.toFixed(2));
      await p.locator(raiz + ' .cap1667 details').first().locator('summary').click();
      await foto(p, nome);
      assert.deepEqual(erros, []);
      await ctx.close();
    }
  });
});

test('Prática sem repetir: Replay fora da lista do Treino e "← Hoje" no topo do Laboratório', { timeout: 120000 }, async () => {
  const { expect } = require('playwright/test');
  const { withApp } = require('./helpers/app.cjs');
  await withApp(async (browser, base) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await p.goto(base + '/?demo=1');
    await p.locator('#splash').waitFor({ state: 'hidden' });
    const raiz = '#app:not(.v503-fantasma) .dt397-studies.dt-est-interno';
    await p.evaluate(() => { tab = 'estudos'; ESV = 'treino'; render(); });
    await expect(p.locator(raiz + ' .tritem[data-treino="gt"]')).toBeVisible();
    assert.equal(await p.locator(raiz + ' .tritem[data-treino="rpy"]').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length), 0, 'Replay só na sub-aba');
    await p.evaluate(() => { ESV = 'eco'; render(); scrollTo(0, 0); });
    await expect(p.locator(raiz + ' .fa-voltar')).toBeVisible();
    await expect.poll(() => p.evaluate((r) => {
      const cab = document.querySelector(r + ' .dt397-native-mount>header.fa-cab'), intel = document.querySelector(r + ' [data-intel-etapa2]');
      if (!cab) return 'sem cabeçalho';
      if (!intel) return 'ok';
      return cab.getBoundingClientRect().top < intel.getBoundingClientRect().top ? 'ok' : 'voltar abaixo do bloco';
    }, raiz)).toBe('ok');
  });
});
