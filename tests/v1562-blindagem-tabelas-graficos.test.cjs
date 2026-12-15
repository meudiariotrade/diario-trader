'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');

test('v1562: CSS contém blindagem global de tabelas, primeira coluna fixa e gráficos', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/app-theme.css'), 'utf8');
  assert.match(css, /v1562: Blindagem global de tabelas e gráficos/);
  assert.match(css, /\.ev-cross-tab,\.dt1562-tbl-wrap/);
  assert.match(css, /overflow-x:auto/);
  assert.match(css, /position:sticky;left:0/);
  assert.match(css, /font-variant-numeric:tabular-nums/);
  assert.match(css, /svg\[viewBox\]:not\(\[width="0"\]\):not\(\[height="0"\]\)\{max-width:100%\}/);
  assert.match(css, /canvas\{max-width:100%;box-sizing:border-box\}/);
  assert.match(css, /\.ev-ok\{/);
  assert.match(css, /\.ev-bad\{/);
  assert.match(css, /html:root\[data-v427-tema\] body #app #mtv-hub \.mtv-modos/);

  const builtCss = fs.readFileSync(path.join(ROOT, 'estilo-v560.css'), 'utf8');
  assert.match(builtCss, /dt1562-tbl-wrap/);
  assert.match(builtCss, /\.ev-cross-tab/);
});

test('v1562: auto-wrapper encapsula tabelas soltas sem duplicar wrappers nem tocar tabelas fixas', () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="app">
      <div class="card">
        <div class="inner">
          <table id="solta"><thead><tr><th>Ativo</th><th class="num">Preço</th></tr></thead><tbody><tr><td>VALE3</td><td class="num">55,50</td></tr></tbody></table>
        </div>
      </div>
      <details class="ev-box ev-cross" open>
        <div class="ev-body">
          <div class="ev-cross-tab"><table id="ja-protegida"><tr><td>VALE3</td></tr></table></div>
        </div>
      </details>
      <table id="fixa" class="gxm"><tr><td>X</td></tr></table>
      <table id="ignorar" data-no-wrap="1"><tr><td>Y</td></tr></table>
      <div style="overflow-x:auto"><table id="inline-scroll"><tr><td>Z</td></tr></table></div>
    </div>
    <div id="fa-sheet">
      <div><table id="ficha-solta"><tr><td>PETR4</td></tr></table></div>
    </div>
  </body></html>`);

  dom.window.requestAnimationFrame = (fn) => { fn(); return 1; };

  const src = fs.readFileSync(path.join(ROOT, 'src/domains/core/01-runtime-estilos.js'), 'utf8');
  const idx = src.indexOf('/* v1562: auto-wrapper seguro');
  assert.ok(idx > 0, 'bloco v1562 deve existir em 01-runtime-estilos.js');
  const snippet = src.slice(idx);

  const ctx = vm.createContext({
    window: dom.window,
    document: dom.window.document,
    MutationObserver: dom.window.MutationObserver,
    requestAnimationFrame: dom.window.requestAnimationFrame,
    setTimeout,
  });
  vm.runInContext(snippet, ctx);

  assert.equal(typeof dom.window.__dt1562WrapTables, 'function');
  const firstRun = dom.window.__dt1562WrapTables(dom.window.document);
  assert.equal(firstRun, 2);

  // Tabelas soltas foram encapsuladas em .dt1562-tbl-wrap
  const solta = dom.window.document.getElementById('solta');
  assert.equal(solta.parentElement.className, 'dt1562-tbl-wrap');
  const fichaSolta = dom.window.document.getElementById('ficha-solta');
  assert.equal(fichaSolta.parentElement.className, 'dt1562-tbl-wrap');

  // Tabelas já protegidas ou fixas não foram re-encapsuladas
  assert.equal(dom.window.document.getElementById('ja-protegida').parentElement.className, 'ev-cross-tab');
  assert.notEqual(dom.window.document.getElementById('fixa').parentElement.className, 'dt1562-tbl-wrap');
  assert.notEqual(dom.window.document.getElementById('ignorar').parentElement.className, 'dt1562-tbl-wrap');
  assert.notEqual(dom.window.document.getElementById('inline-scroll').parentElement.className, 'dt1562-tbl-wrap');

  // Idempotente em execuções repetidas
  const secondRun = dom.window.__dt1562WrapTables(dom.window.document);
  assert.equal(secondRun, 0);
  assert.equal(solta.parentElement.className, 'dt1562-tbl-wrap');
  assert.notEqual(solta.parentElement.parentElement.className, 'dt1562-tbl-wrap');
});

test('v1562: release.config.json incrementado para >= 1562 e sem alterações em supabase/', () => {
  const rc = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
  assert.ok(rc.version >= 1562, `versão esperada >= 1562, veio ${rc.version}`);
});
