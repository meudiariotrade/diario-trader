'use strict';
// v1518: tela — card das opções abertas (resultado pela grade B3, gregas, IV × realizada), marcação a mercado,
// calculadora de rolagem, grade de reserva da B3 e Trend Template no scanner, em 390×844 e 1440×900, sem rolagem lateral.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { withApp } = require('./helpers/app.cjs');

// Vencimentos relativos a hoje (6 e 34 dias), para o teste não envelhecer.
const dia = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const V1 = dia(6), V2 = dia(34);
const GRADE = { ativo: 'PETR4', spot: 36, data: '2026-12-11', origem: 'b3', series: [
  { c: 'PETRX340', t: 'P', k: 34, m: V1.slice(0, 7), v: V1, b: 0.55, a: 0.65, u: 0.6, n: 300 },
  { c: 'PETRA330', t: 'P', k: 33, m: V2.slice(0, 7), v: V2, b: 0.95, a: 1.05, n: 80 },
  { c: 'PETRL350', t: 'C', k: 35, m: V1.slice(0, 7), v: V1, b: 1.4, a: 1.5, n: 120 },
] };

async function abrir(browser, base, vp) {
  const page = await browser.newPage({ viewport: vp }), erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.route('https://**', (r) => r.abort());
  await page.addInitScript(() => {
    try {
      const h = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), c = []; let x = 30;
      for (let i = 0; i < 260; i++) { x *= Math.exp((i % 2 ? -1 : 1) * 0.008); c.push(+x.toFixed(4)); }
      localStorage.setItem('vo1305:PETR4', JSON.stringify({ d: h, c }));
    } catch {}
  });
  await page.goto(base + '/?demo=1');
  await page.locator('#splash').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => window.DIARIO_PRONTO === true); // antes disso, os dados que ainda carregam apagam a operação do teste
  return { page, erros };
}

for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`v1518 opções ${vp.width}: card, marcação e rolagem`, { timeout: 120000 }, async () => withApp(async (browser, base) => {
    const { page, erros } = await abrir(browser, base, vp);
    await page.evaluate(({ g, V1, V2 }) => {
      OP18.b3.PETR4 = { dia: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), g };
      OPG.rows = null;
      S.trades.push({ id: 't1518', tipo: 'O', dt: '2026-12-01T10:00', ativo: 'PETRX340', sub: 'PETR4', side: 'V', ot: 'P', strike: '34', venc: V1, spot: '35', entry: '1.20', exit: '', qty: '100', pv: '1',
        legs: [{ id: 'l0', tp: 'P', lado: 'V', k: 34, venc: V1, pr: 1.2, q: 100 }] });
      tab = 'opc'; render();
      void V2;
    }, { g: GRADE, V1, V2 });
    const card = await page.evaluate(() => [...document.querySelectorAll('#app .card')].find((e) => e.textContent.includes('PETRX340'))?.innerText || '');
    assert.match(card, /Res\. aberto/); assert.match(card, /\+R\$\s?60,00/); assert.match(card, /B3 · fechamento de 11\/12\/2026/);
    assert.match(card, /Gregas/); assert.match(card, /θ \+R\$/);
    assert.match(card, /IV cara: IV \d+% = [\d,]+× a volatilidade realizada de 20 pregões/);
    await page.evaluate(() => fxAbre('t1518'));
    const fx = await page.evaluate(() => document.querySelector('#fx').innerText.toLowerCase());
    assert.match(fx, /marcação a mercado/); assert.match(fx, /calculadora de rolagem/);
    await page.fill('[data-rol="venc"]', V2);
    await page.fill('[data-rol="k"]', '33');
    assert.equal(await page.inputValue('[data-rol="pn"]'), '1', 'prêmio da nova sugerido pelo meio do book');
    await page.fill('[data-rol="pz"]', '0.70');
    const res = await page.evaluate(() => document.querySelector('[data-rolres]').innerText);
    assert.match(res, /\+R\$\s?30,00/); assert.match(res, /31,50/); assert.match(res, /Sem corretagem/);
    const larg = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, w: innerWidth, fx: document.querySelector('#fx .fx-body').scrollWidth - document.querySelector('#fx .fx-body').clientWidth }));
    assert.equal(larg.doc, larg.w); assert.equal(larg.fx, 0);
    await page.click('[data-rolnova]');
    const novo = await page.evaluate(() => ({ rolDe: T.rolDe, ativo: T.ativo, side: T.side, entry: T.entry }));
    assert.deepEqual(novo, { rolDe: 't1518', ativo: 'PETRA330', side: 'V', entry: '1' });
    assert.deepEqual(erros, []);
    await page.close();
  }));

  test(`v1518 scanner e grade B3 ${vp.width}`, { timeout: 120000 }, async () => withApp(async (browser, base) => {
    const { page, erros } = await abrir(browser, base, vp);
    await page.evaluate(() => {
      window.CLOUD_OK = true; SC.d = {};
      for (let k = 0; k < 12; k++) { const g = 1 + (k - 4) * 0.0006, c = Array.from({ length: 300 }, (_, i) => 50 * Math.pow(g, i) * (1 + 0.01 * Math.sin(i / 5))); SC.d['TST' + k] = scCalcular('TST' + k, c, false); }
      SC.ts = Date.now(); SCF = 'tt'; tab = 'swing'; VW.S = 'sc'; render();
    });
    const t = await page.evaluate(() => document.querySelector('#app').innerText);
    assert.match(t, /Trend Template 8\/8 \(\d+\)/); assert.match(t, /TT 8\/8/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), vp.width);
    const g = await page.evaluate((gr) => {
      const h = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
      OPG.rows = []; OPG.err = ''; OP18.idx = { dia: h, j: { data: '2026-12-11', ativos: { PETR4: { spot: 36, series: 3 } } } }; OP18.b3.PETR4 = { dia: h, g: gr };
      return opgHtml();
    }, GRADE);
    assert.match(g, /FECHADO<\/b> · A ponte do Profit não está mandando PETR4 agora/); assert.match(g, /Opções de PETR4/);
    assert.equal(await page.evaluate(() => OPG.rows.length), 0, 'a grade B3 não entra em OPG.rows');
    assert.deepEqual(erros, []);
    await page.close();
  }));
}
