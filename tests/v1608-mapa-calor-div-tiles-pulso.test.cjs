const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('v1608: release.config.json is integer 1608', () => {
  const rc = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
  assert.ok(Number.isInteger(rc.version) && rc.version >= 1608);
});

test('v1608: Mapa de Calor usa div[role="button"] com estilo inline e grid 3 colunas', () => {
  const mc = fs.readFileSync(path.join(ROOT, 'src/market/mapa-calor-v1599.js'), 'utf8');
  assert.ok(mc.includes('<div role="button" tabindex="0" class="mc1599-tile'), 'Tile deve ser div[role="button"]');
  assert.ok(!mc.includes('<button type="button" class="mc1599-tile'), 'Não pode usar <button> nos tiles');
  assert.ok(mc.includes('grid-template-columns:repeat(3,minmax(0,1fr))'), 'Grid 3 colunas inline');
  assert.ok(mc.includes('border-radius:9px'), 'Border-radius inline 9px');
  assert.ok(mc.includes("doc.addEventListener('keydown'"), 'Suporte a Enter/Space no div[role="button"]');
});

test('v1608: etapa1.js escuta diario:pulso-vivo em window e chama DiarioInteligenciaEtapa1.atualizarPulso()', () => {
  const e1 = fs.readFileSync(path.join(ROOT, 'src/intelligence/etapa1.js'), 'utf8');
  assert.ok(e1.includes('window._dt1608PulsoBound') || e1.includes('win._dt1608PulsoBound'), 'Flag _dt1608PulsoBound presente');
  assert.ok(e1.includes("win.addEventListener('diario:pulso-vivo'"), 'Listener registrado em window real');
  assert.ok(e1.includes('DiarioInteligenciaEtapa1.atualizarPulso()'), 'Chama a função real atualizarPulso()');
  assert.ok(!e1.includes('w.aureaRenderV1027'), 'Referência quebrada aureaRenderV1027 removida');
  assert.ok(!e1.includes('w.dt987Render'), 'Referência quebrada dt987Render removida');
});

test('v1608: service-worker CORE contém scripts essenciais sem duplicatas', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'src/service-worker.js'), 'utf8');
  const m = sw.match(/const\s+CORE\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(m, 'const CORE encontrado');
  const itens = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => x[1]);
  assert.equal(itens.length, new Set(itens).size, 'Sem duplicatas em CORE');
  for (const req of ['mapa-calor-v1599.js', 'rotas-clima-v1602.js', 'itick-vivo-v1605.js', 'cripto-ficha-v1607.js']) {
    assert.ok(itens.some(i => i.includes(req)), `CORE contém ${req}`);
  }
});

test('v1608: Terminal Pro trata [data-mapa-switch], [data-mapa-modo] e não referencia ev indefinido em applyParams', () => {
  const tp = fs.readFileSync(path.join(ROOT, 'src/terminal-pro-v1563.js'), 'utf8');
  assert.ok(tp.includes("t.closest('[data-mapa-switch]')"), 'Handler click para [data-mapa-switch]');
  assert.ok(tp.includes('fnBtn.dataset.mapaModo'), 'Handler click lê data-mapa-modo');
  assert.ok(!tp.includes("if (ev?.target?.closest?.('[data-mapa-modo]'))"), 'Bug ev indefinido removido de applyParams');
});
