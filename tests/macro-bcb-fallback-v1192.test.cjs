const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1192: atualizar-macro-fiscal.mjs coleta todas as 8 séries SGS oficiais do BCB (zero Supabase)', () => {
  const src = fs.readFileSync('scripts/atualizar-macro-fiscal.mjs', 'utf8');
  for (const serie of ['bcbUlt(432)', 'bcbUlt(13522)', 'bcbUlt(433)', 'bcbUlt(24369)', 'bcbYoY(24363)', 'bcbComp12m(189)', 'bcbUlt(1)', 'bcbUlt(4513)']) {
    assert.ok(src.includes(serie), `Deve coletar série BCB ${serie}`);
  }
});

test('v1192: Terminal Brasil (17-fontes-e-balancos.js) hidrata fallback de macro-fiscal.json quando BCB retorna 403', () => {
  const src = fs.readFileSync('src/domains/core/17-fontes-e-balancos.js', 'utf8');
  assert.match(src, /hidratarBrasilMacroFallback\s*=/);
  assert.match(src, /dados-publicos\/macro-fiscal\.json/);
  assert.match(src, /desemprego_pnad/);
  assert.match(src, /dolar_ptax/);
  assert.match(src, /ibc_br_12m/);
  assert.match(src, /igpm_12m/);
});

test('v1192: Rankings mobile compacta barra superior com ferramentas dentro de Filtros e linha única de metadados', () => {
  const src = fs.readFileSync('src/analysis/analises-plus.js', 'utf8');
  assert.match(src, /ap-mob-tools/);
  assert.match(src, /ap-meta-line/);
  assert.match(src, /#ap-root \.ap-desk-only\{display:none!important\}/);
});
