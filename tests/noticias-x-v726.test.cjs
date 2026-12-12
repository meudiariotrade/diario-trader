const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
/* v1501: a função supabase/functions/noticias (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */

test('v726: frontend não tenta RSSHub e Nitter para o X, conserva os filtros', () => {
  const client = fs.readFileSync('src/domains/core/04-analises-e-estudos.js','utf8');
  assert.ok(client.includes('["x", "X / Breaking"]'));
  assert.ok(client.includes('mkEdgeNoticias("noticias")'));
  assert.ok(client.includes('MKT.fontesX = obj.fontesX || null;'));
  assert.ok(client.includes('if (accepted.length === 240) break;'));
  assert.doesNotMatch(client,/rsshub\.app\/twitter\/user\//);
  assert.doesNotMatch(client,/nitter\.mie\.foundation/);
});
