'use strict';
// v1827 — Fase 1 (Relatório Complementar Real):
// 1. Telemetria de requisições por Worker Cloudflare (workersInvocationsAdaptive) no monitor de cota.
// 2. Redirecionamento seguro da rota legada tab="jr" para mercado (MKT.tab="jr").
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('v1827: monitor Cloudflare resume requisições por Worker e dispara faixas 70%/85%/95%', async () => {
  const m = await import(path.join(raiz, 'scripts/monitor-kv-escritas-v1489.mjs'));
  assert.equal(typeof m.resumirWorkers, 'function');
  assert.equal(typeof m.textoWorkers, 'function');

  const r = m.resumirWorkers([
    { sum: { requests: 45000, subrequests: 12000, errors: 5 }, dimensions: { scriptName: 'diario-trader' } },
    { sum: { requests: 28000, subrequests: 6000, errors: 2 }, dimensions: { scriptName: 'diario-radar' } },
    { sum: { requests: 3000, subrequests: 400, errors: 0 }, dimensions: { scriptName: 'diario-screeners-quant' } },
  ], 100000);

  assert.equal(r.requests, 76000);
  assert.equal(r.subrequests, 18400);
  assert.equal(r.errors, 7);
  assert.equal(r.faixa, 0.7);
  assert.equal(r.porWorker[0].scriptName, 'diario-trader');
  assert.equal(r.porWorker[1].scriptName, 'diario-radar');

  const msg = m.textoWorkers(r, '2026-12-31');
  assert.match(msg, /76000 de 100000 req \(76%\)/);
  assert.match(msg, /diario-trader: 45000/);

  const baixo = m.resumirWorkers([
    { sum: { requests: 12000, subrequests: 500, errors: 0 }, dimensions: { scriptName: 'diario-trader' } },
  ], 100000);
  assert.equal(baixo.faixa, 0);

  const critico = m.resumirWorkers([
    { sum: { requests: 96000, subrequests: 1000, errors: 10 }, dimensions: { scriptName: 'diario-trader' } },
  ], 100000);
  assert.equal(critico.faixa, 0.95);

  const src = ler('scripts/monitor-kv-escritas-v1489.mjs');
  assert.match(src, /workersInvocationsAdaptive/);
  assert.ok(!/\.put\(|SCREENER_CACHE|storage\/kv/.test(src));
});

test('v1827: rota legada tab="jr" redireciona para mercado/jr sem quebrar render0()', () => {
  const src = ler('src/domains/core/03-render-e-operacoes.js');
  assert.match(src, /jr:\s*\(\)\s*=>\s*\{[\s\S]{0,140}tab\s*=\s*"mercado"[\s\S]{0,140}MKT\.tab\s*=\s*"jr"[\s\S]{0,140}vMercado\(\)/);
});
