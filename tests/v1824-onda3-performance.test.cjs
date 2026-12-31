'use strict';
/* v1824 — Onda 3 de Estabilização (Performance e Infraestrutura):
 * 1. Garante que pacotes pesados de PDF/PPTX continuam lazy-loaded (fora do boot do src/index.html).
 * 2. Garante orçamento de scripts bloqueantes (sem defer) no src/index.html (<= 12 scripts, <= 65 KB).
 * 3. Garante orçamento de crons nos 4 Workers Cloudflare dentro do limite Free (<= 5 crons). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1824: src/index.html mantém pacotes pesados de PDF/PPTX fora do boot e liquidez-sistemica com defer', async () => {
  const { auditarBootHtml } = await import('../scripts/auditar-performance-v1824.mjs');
  const b = auditarBootHtml('src/index.html');
  assert.deepEqual(b.lazy_violados, [], 'fontes-pdf/pdf-lib/fontkit/pptxgen não devem bloquear o boot');
  assert.ok(b.bloqueantes_qtd <= 12, `scripts bloqueantes acima do orçamento: ${b.bloqueantes_qtd}`);
  assert.ok(b.bloqueantes_kb <= 65, `KB bloqueantes acima do orçamento: ${b.bloqueantes_kb} KB`);
  assert.equal(b.bloqueantes.some((x) => /liquidez-sistemica/.test(x.file)), false, 'liquidez-sistemica deve usar defer');
  assert.equal(b.ok, true);
});

test('v1824: crons dos 4 Workers Cloudflare respeitam o teto do plano gratuito (<= 5 crons)', async () => {
  const { auditarWorkersCrons } = await import('../scripts/auditar-performance-v1824.mjs');
  const w = auditarWorkersCrons();
  assert.equal(w.workers.length, 4);
  assert.ok(w.total_crons <= 5, `crons excedem o limite Free: ${w.total_crons}`);
  assert.equal(w.ok, true);
});

test('v1824: package.json expõe audit:perf e inventário Supabase classifica funções migradas vs residuais', async () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.equal(pkg.scripts['audit:perf'], 'node scripts/auditar-performance-v1824.mjs');
  const { auditarSupabaseInventario } = await import('../scripts/auditar-performance-v1824.mjs');
  const s = auditarSupabaseInventario();
  assert.ok(s.total >= 30);
  assert.ok(s.migradas_cf.length >= 20, 'maioria das funções já migrada/interceptada no Cloudflare');
});
