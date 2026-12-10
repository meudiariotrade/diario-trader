const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const SI = require('../src/analysis/screeners-inteligencia.js');
const rec = require('../src/shared/data-recovery-engine-v1409.js');
const hist = require('../src/analysis/historico-fundamentos.js');

test('v1436: fórmula de Graham numa fonte única (SI.grahamValor / grahamPorMultiplos)', () => {
  assert.equal(SI.grahamValor(4, 25), Math.sqrt(22.5 * 4 * 25));
  assert.equal(SI.grahamValor(-1, 25), null);
  assert.equal(SI.grahamValor(4, 0), null);
  // Por múltiplos: preço 50, P/L 12,5 (LPA 4) e P/VP 2 (VPA 25) dá o mesmo valor.
  assert.ok(Math.abs(SI.grahamPorMultiplos(50, 12.5, 2) - SI.grahamValor(4, 25)) < 1e-9);
  assert.equal(SI.grahamPorMultiplos(50, -3, 2), null);
});

test('v1436: nenhum módulo do Research recalcula √(22,5 × LPA × VPA) por conta própria', () => {
  for (const f of [
    'src/analysis/analises-plus.js',
    'src/analysis/historico-fundamentos.js',
    'src/analysis/research-teses-quant.js',
    'src/shared/data-recovery-engine-v1409.js',
  ]) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /Math\.sqrt\(\s*22\.5/, f);
  }
});

test('v1436: avaliação histórica e recuperação de dados chegam ao mesmo Graham da fonte única', () => {
  const r = hist.calcular(
    { anos: { 2023: { luc: 900, pl: 9000, acoes: 100 }, 2024: { luc: 1000, pl: 10000, acoes: 100 } } },
    { meses: [[Date.UTC(2024, 11, 31) / 1000, 50, 50]], dividendos: [] }
  );
  const u = r.serie[r.serie.length - 1];
  assert.ok(Math.abs(u.intrinseco - SI.grahamValor(10, 100)) < 1e-9);
  assert.equal(typeof rec.auditarERecuperarAtivo, 'function');
});
