'use strict';
// v1828 — Fase 2 (Performance Real & Mobile 4G):
// Agrupamento de scripts defer em lotes contíguos no index.html de produção,
// minificação de estilo-v560.css e ícone leve (icon-192.png) no splash.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('v1828: index.html de produção reduz scripts de 262 para <= 60 usando boot-lote-*.js preservando src/index.html', () => {
  const prod = ler('index.html');
  const src = ler('src/index.html');
  const sw = ler('sw.js');

  const prodScripts = [...prod.matchAll(/<script[^>]+src="([^"?]+)/g)].map((m) => m[1]);
  const srcScripts = [...src.matchAll(/<script[^>]+src="([^"?]+)/g)].map((m) => m[1]);
  const lotes = prodScripts.filter((s) => /^boot-lote-\d+\.js$/.test(s));

  assert.ok(srcScripts.length >= 250, 'src/index.html deve manter a lista legível de fontes');
  assert.ok(prodScripts.length <= 60, `index.html deve ter <= 60 scripts, encontrou ${prodScripts.length}`);
  assert.ok(lotes.length >= 5, `Esperava >= 5 boot-lote-*.js, encontrou ${lotes.length}`);

  for (const lote of lotes) {
    assert.ok(fs.existsSync(path.join(raiz, lote)), `Arquivo gerado ausente: ${lote}`);
    assert.ok(sw.includes(`"${lote}"`), `sw.js sem ${lote} no cache CORE`);
  }
});

test('v1828: splash usa icon-192.png (22 KB) e estilo-v560.css é minificado no bundle', () => {
  const html = ler('index.html');
  assert.match(html, /id="splash"><img class="lg" src="icon-192\.png\?v=\d+"/);
  const css = ler('estilo-v560.css');
  assert.ok(css.length < 1150 * 1024, `estilo-v560.css deveria estar minificado (< 1150 KB), tem ${Math.round(css.length / 1024)} KB`);
});
