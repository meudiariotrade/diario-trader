const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const ler = (p) => fs.readFileSync(p, 'utf8');

test('v1444: o odômetro cobre fita, Cotações do Mercado e cabeçalho do Terminal', () => {
  const ui = ler('src/shared/ui-momentos.js');
  assert.match(ui, /#tape \.ti-px/);
  assert.match(ui, /#cotbox \.cqr \.cqp>b/);
  assert.match(ui, /#cotbox \.cqr \.cqv/);
  assert.match(ui, /#v421-gp \.gp-px/);
  assert.match(ui, /diario:numero/);
  assert.match(ui, /childElementCount === 0\) rolar/);
});

test('v1444: a fita põe o preço num span próprio, sem mudar o cálculo', () => {
  const src = ler('src/domains/core/02-estado-e-persistencia.js');
  assert.match(src, /<span class="ti-px">\$\{pxTape\(v\.px\)\}<\/span> <b>\$\{percentual\}<\/b>/);
  assert.ok(ler('src/app-core.js').includes('<span class="ti-px">'), 'agregado regenerado');
});

test('v1444: véu de alta/baixa genérico, finito e sem rede', () => {
  const src = ler('src/shared/cotacoes-vivas.js');
  assert.match(src, /addEventListener\('diario:numero', veuNumero\)/);
  assert.match(src, /bnc-up/);
  assert.doesNotMatch(src, /fetch\(|setInterval\(|supabase|infinite/i);
  assert.match(src, /dv-veu 1\.1s ease-out 1/);
});

test('v1444: preço que muda nas Cotações rola e destaca a linha (DOM)', async (t) => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch { t.skip('jsdom ausente'); return; }
  const dom = new JSDOM('<!doctype html><body><div id="app"><div id="cotbox"><div class="cqr" data-market-symbol="PETR4"><div class="cqp"><b>38,10</b></div><span class="cqv up">+1,00%</span></div></div></div></body>', { pretendToBeVisual: true, runScripts: 'outside-only' });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.eval(ler('src/shared/ui-momentos.js'));
  w.eval(ler('src/shared/cotacoes-vivas.js'));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  await espera(60);
  const b = w.document.querySelector('.cqp>b');
  // Primeira leitura registra o valor; a segunda (mudança) dispara a rolagem e o véu.
  b.firstChild.nodeValue = '38,10';
  await espera(60);
  const eventos = [];
  w.document.addEventListener('diario:numero', (e) => eventos.push(e.detail.agora));
  b.firstChild.nodeValue = '38,45';
  await espera(120);
  assert.deepEqual(eventos, ['38,45']);
  assert.ok(w.document.querySelector('.cqr').classList.contains('dv-up'), 'linha com véu de alta');
  dom.window.close();
});
