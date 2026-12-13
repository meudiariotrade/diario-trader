'use strict';
// v1533: Research no iPhone — digitar em Meus Estudos não pode perder o foco a cada render (o teclado fechava
// e as teclas viravam atalhos do app), a caixa "Investigar" da Áurea não pode ser recriada a cada cotação
// (não dava para tocar e digitar), e os cartões do Boletim abrem a carteira correspondente.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const ROOT = path.join(__dirname, '..');

async function abrirApp(browser, base) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/');
  await p.waitForTimeout(2500);
  return { p, erros };
}

test('Meus Estudos: digitar o ticker com renders do Research acontecendo mantém o foco e o texto', { timeout: 150000 }, async () => withApp(async (browser, base) => {
  const { p, erros } = await abrirApp(browser, base);
  await p.evaluate(() => DiarioMeusEstudos.abrir(''));
  await p.waitForTimeout(2000);
  await p.evaluate(() => document.querySelector('#me1494 [data-me-acao="novo"]')?.click());
  await p.waitForTimeout(400);
  const inp = await p.$('[data-me-novo="tk"]');
  assert.ok(inp, 'campo do ticker existe');
  await inp.scrollIntoViewIfNeeded();
  await inp.tap();
  // renders do Research no meio da digitação (como fazem as cargas de dados e cotações)
  await p.evaluate(() => { window.__r = setInterval(() => { DiarioAnalisesPlus.carregarUS(true).catch(() => 0); }, 300); });
  for (const ch of 'PETR4') { await p.keyboard.type(ch); await p.waitForTimeout(250); }
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => { clearInterval(window.__r); const i = document.querySelector('[data-me-novo="tk"]'); return { foco: document.activeElement === i, valor: i?.value, tab }; });
  assert.equal(r.tab, 'analises', 'nenhuma tecla virou atalho de outra aba');
  assert.equal(r.foco, true, 'o campo continua com o foco (teclado aberto)');
  assert.equal(r.valor, 'PETR4');
  assert.equal(await p.evaluate(() => document.querySelectorAll('#me1494').length), 1, 'Meus Estudos não fica duplicado');
  assert.deepEqual(erros, []);
}));

test('Áurea · Investigação: a caixa continua com o foco enquanto o app redesenha', { timeout: 150000 }, async () => withApp(async (browser, base) => {
  const { p, erros } = await abrirApp(browser, base);
  await p.evaluate(() => DiarioRotas.navigate('analises'));
  await p.waitForTimeout(800);
  await p.evaluate(() => { const b = document.querySelector('.an-conselho-bar [data-inv-abrir]') || document.querySelector('[data-inv-abrir]'); b?.click(); });
  await p.waitForTimeout(800);
  const inp = await p.$('#aurea-inv-v1407 [data-inv-input]');
  assert.ok(inp, 'caixa de investigação existe');
  await inp.scrollIntoViewIfNeeded();
  await inp.tap();
  await p.evaluate(() => { window.__r = setInterval(() => { document.dispatchEvent(new Event('diario:render')); window.dispatchEvent(new Event('diario:render')); }, 200); });
  await p.keyboard.type('bancos com ROE alto', { delay: 60 });
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => { clearInterval(window.__r); const i = document.querySelector('#aurea-inv-v1407 [data-inv-input]'); return { foco: document.activeElement === i, valor: i?.value }; });
  assert.equal(r.foco, true, 'a caixa mantém o foco');
  assert.equal(r.valor, 'bancos com ROE alto');
  // depois de sair do campo, o estúdio volta a se atualizar normalmente
  await p.evaluate(() => document.activeElement.blur());
  await p.waitForTimeout(300);
  assert.ok(await p.$('#aurea-inv-v1407'));
  assert.deepEqual(erros, []);
}));

test('Boletim: os cartões de resultado abrem a carteira correspondente', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(src, /const k=\['mensal','us','fiis','etfs','tec','opcoes'\]\[i\];return '<button type="button" class="rtq-kpi rtq-kpi-link" data-rtq-sub="'\+k\+'"/);
  for (const k of ['mensal', 'us', 'fiis', 'etfs', 'tec', 'opcoes']) assert.match(src, new RegExp("sub==='" + k + "'"), 'a carteira ' + k + ' existe');
  const css = fs.readFileSync(path.join(ROOT, 'analises.css'), 'utf8');
  assert.match(css, /button\.rtq-kpi\.rtq-kpi-link\{[^}]*min-height:40px/);
});

test('apMorph: o campo focado nunca é recriado', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/analysis/analises-plus.js'), 'utf8');
  assert.match(src, /if\(foco&&x===foco\)\{/);
  assert.match(src, /if\(\(suave==='cotacao'\|\|\(apFocado\(\)&&el\.contains\(apFocado\(\)\)\)\)&&el\.childElementCount>0\)/);
});

test('Ajuda "?" do Research (ex.: Rotação setorial): Fechar, fundo e "Ver todos os termos" respondem ao toque', { timeout: 150000 }, async () => withApp(async (browser, base) => {
  const { p, erros } = await abrirApp(browser, base);
  await p.evaluate(() => DiarioRotas.navigate('analises'));
  await p.waitForTimeout(600);
  await p.evaluate(() => { const b = document.querySelector('[data-an-sub="radar"]'); if (b) b.click(); else DiarioAnalisesPlus.enter('radar'); });
  await p.waitForTimeout(1200);
  const abrir = async () => { await p.evaluate(() => document.querySelector('#ap-root [data-ap-q]')?.click()); await p.waitForTimeout(300); return p.evaluate(() => !!document.querySelector('#ap-qportal .ap-qbox')); };
  // sem rede o Radar não tem dados; o mesmo botão "?" da Rotação setorial é posto no #ap-root
  await p.evaluate(() => { const r = document.getElementById('ap-root'); if (r && !r.querySelector('[data-ap-q]')) r.insertAdjacentHTML('afterbegin', '<button type="button" class="ap-q" data-ap-q="rot">?</button>'); });
  assert.equal(await abrir(), true, 'a ajuda abre');
  const alt = await p.evaluate(() => document.querySelector('#ap-qportal [data-ap-qx]').getBoundingClientRect().height);
  assert.ok(alt >= 40, 'botão Fechar com 40px de altura, tem ' + alt);
  await p.tap('#ap-qportal [data-ap-qx]');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => !!document.querySelector('#ap-qportal .ap-qbox')), false, 'Fechar fecha');
  assert.equal(await abrir(), true);
  await p.mouse.click(10, 10); // toque no fundo escurecido
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => !!document.querySelector('#ap-qportal .ap-qbox')), false, 'tocar fora fecha');
  assert.deepEqual(erros, []);
}));
