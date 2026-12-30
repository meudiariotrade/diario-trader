'use strict';
/* v1821 — Onda 2 de Estabilização:
 * 1. Todos os 20 testes .test.mjs agora fazem parte do npm test.
 * 2. Monitor determinístico de saúde de dados-publicos/*.json reconhece timestamps snake_case/camelCase e valida integridade JSON. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1821: package.json inclui tests/*.test.mjs no npm test e expõe audit:dados', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.match(pkg.scripts.test, /tests\/\*\.test\.mjs/);
  assert.equal(pkg.scripts['audit:dados'], 'node scripts/auditar-dados-publicos.mjs');
});

test('v1821: auditarDadosPublicos valida todos os JSONs em dados-publicos/ sem arquivos corrompidos ou sem timestamp inesperado', async () => {
  const { auditarDadosPublicos, extrairTimestamp } = await import('../scripts/auditar-dados-publicos.mjs');
  assert.equal(extrairTimestamp({ atualizadoEm: '2026-12-30T10:00:00Z' }), '2026-12-30T10:00:00Z');
  assert.equal(extrairTimestamp({ geradoEm: '2026-12-30T10:00:00Z' }), '2026-12-30T10:00:00Z');
  assert.equal(extrairTimestamp({ gerado: '2026-12-30T10:00:00Z' }), '2026-12-30T10:00:00Z');
  assert.equal(extrairTimestamp({ em: '2026-12-30T10:00:00Z' }), '2026-12-30T10:00:00Z');

  const res = auditarDadosPublicos('dados-publicos');
  assert.equal(res.ok, true, 'nenhum JSON inválido em dados-publicos/');
  assert.equal(res.invalidos.length, 0);
  assert.equal(res.sem_timestamp.length, 0, 'todos os JSONs dinâmicos têm timestamp reconhecido');
  assert.ok(res.total_jsons >= 200);
});
