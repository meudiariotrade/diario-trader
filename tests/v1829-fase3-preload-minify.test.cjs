'use strict';
// v1829 — Fase 3 (Performance Real & Mobile 4G):
// 1. Minificação terser dos 13 boot-lote-*.js (-779 KB raw / -204 KB gzip).
// 2. Preload paralelo dos 2 bundles críticos (nucleo-v560.js e camadas-v560.js) e fetchpriority="high" no splash.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('v1829: preload paralelo dos 2 bundles críticos em index.html e fetchpriority="high" no splash', () => {
  const prod = ler('index.html');
  assert.match(prod, /<link rel="preload" href="nucleo-v560\.js\?v=\d+" as="script">/);
  assert.match(prod, /<link rel="preload" href="camadas-v560\.js\?v=\d+" as="script">/);
  for (const p of ['src/index.html', 'index.html']) {
    assert.match(ler(p), /id="splash"><img class="lg" src="icon-192\.png\?v=[^"]+"[^>]*fetchpriority="high"/, p);
  }
});

test('v1829: boot-lote-*.js estão minificados com terser (< 5300 KB total raw)', () => {
  const lotes = fs.readdirSync(raiz).filter((f) => /^boot-lote-\d+\.js$/.test(f));
  assert.ok(lotes.length >= 5, 'Deve haver boot-lote-*.js gerados');
  let totalBytes = 0;
  for (const f of lotes) {
    const txt = ler(f);
    totalBytes += Buffer.byteLength(txt, 'utf8');
    // Apenas o cabeçalho de 1 linha deve ter comentário /* Lote de boot ... */
    const body = txt.slice(txt.indexOf('\n') + 1);
    assert.ok(!body.includes('/* === '), `${f} ainda contém marcadores não minificados`);
  }
  const totalKB = Math.round(totalBytes / 1024);
  assert.ok(totalKB < 5300, `boot-lote-*.js deveria ficar < 5300 KB raw, encontrou ${totalKB} KB`);
});
