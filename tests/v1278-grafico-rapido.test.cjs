const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(raiz, 'src/shared/grafico-rapido-v1278.js'), 'utf8');

test('v1278: gráfico rápido sem polling e sem Supabase', () => {
  assert.doesNotMatch(src, /setInterval|setTimeout/);
  assert.doesNotMatch(src, /supabase\.co/);
  assert.match(src, /AbortController/);
  assert.match(src, /\/v1\/candles/);
});

test('v1278: sub-abas de período usam div role=tablist, nunca nav', () => {
  assert.match(src, /role="tablist"/);
  assert.doesNotMatch(src, /<nav/);
});

test('v1278: setinha de minimizar, ficha e terminal', () => {
  assert.match(src, /data-gr1278="min"/);
  assert.match(src, /DiarioFicha\?\.abrir/);
  assert.match(src, /data-gr1278="term"/);
  assert.match(src, /window\.DiarioGraficoRapido|w\.DiarioGraficoRapido/);
});

test('v1278: registrado no index e no service worker', () => {
  const idx = fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8');
  assert.match(idx, /grafico-rapido-v1278\.js/);
  assert.match(sw, /grafico-rapido-v1278\.js/);
  const css = fs.readFileSync(path.join(raiz, 'src/app-theme.css'), 'utf8');
  assert.match(css, /\.gr1278/);
});
