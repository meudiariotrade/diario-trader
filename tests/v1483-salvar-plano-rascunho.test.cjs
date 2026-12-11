// v1483: no computador, um redesenho da tela no meio da digitação apagava a meta do dia antes do "Salvar plano".
// Agora o editor guarda o que foi digitado (rascunho) até salvar, e o salvar lê o editor que recebeu o toque.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync('src/domains/layers/03-apresentacao.js', 'utf8');
const app = fs.readFileSync('src/app-layers.js', 'utf8');

test('v1483 salvar plano lê o editor tocado', () => {
  assert.match(src, /function salvaPlano789\(completar = false, raiz = null\)/);
  assert.match(src, /salvaPlano789\(save\.dataset\.v789Action === "complete", save\.closest\("#v789-plano"\)\);/);
});

test('v1483 o que foi digitado sobrevive ao redesenho até salvar', () => {
  for (const k of ['metaDia', 'maxP', 'max', 'vies', 'estado', 'txt']) assert.ok(src.includes(`dv("${k}"`), `campo ${k} sem rascunho`);
  assert.match(src, /v\.addEventListener\("input", guardaRascunho789, true\);/);
  assert.match(src, /v\.addEventListener\("change", guardaRascunho789, true\);/);
  assert.match(src, /delete rascunho789\[data\];\s*save\(\);/);
  assert.ok(app.includes('guardaRascunho789'), 'bundle das camadas não foi regenerado');
});
