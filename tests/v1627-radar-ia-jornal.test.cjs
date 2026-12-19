const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

test('v1627: diario-radar tem Workers AI para o Jornal programado', () => {
  const w = fs.readFileSync('cloudflare/diario-radar/wrangler.jsonc', 'utf8');
  assert.match(w, /"ai":\s*\{\s*"binding":\s*"AI"\s*\}/);
  const f = fs.readFileSync('cloudflare/diario-radar/funcoes-locais-v1062.mjs', 'utf8');
  assert.match(f, /globalThis\.__CF_AI_V1410 = env\?\.AI && typeof env\.AI\.run === 'function' \? env\.AI : null;/);
  const r = fs.readFileSync('supabase/functions/_shared/ai-router.ts', 'utf8');
  assert.match(r, /__CF_AI_V1410/);
});

test('v1627: Jornal do Pregão antigo (07h50/08h10) fora da agenda', async () => {
  const { JOBS_V932, JOBS_EXTRA_V1298, jobsAtV932 } = await import('../cloudflare/diario-radar/agenda-v932.mjs');
  const todos = [...JOBS_V932, ...JOBS_EXTRA_V1298];
  assert.ok(!todos.some((j) => /jornal-pregao/.test(j.name)));
  assert.ok(!todos.some((j) => j.body && j.body.acao === 'jornal_mesa'));
  const nomes = (iso) => jobsAtV932(Date.parse(iso)).map((j) => j.name);
  assert.ok(nomes('2026-12-18T10:30:00Z').includes('jornal-mesa'), 'Jornal programado 07h30 continua');
  assert.ok(nomes('2026-12-18T21:30:00Z').includes('jornal-mesa'), 'Jornal programado 18h30 continua');
});
