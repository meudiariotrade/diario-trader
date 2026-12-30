'use strict';
/* v1820 — Onda 1 de Estabilização:
 * 1. relogio-ciclo: sgsUrl limita dataFinal ao ano atual e pede Accept JSON (corrige erro XML no BCB SGS 1).
 * 2. atualizar-fiis: fallback transparente via CVM/B3 + NTN-B + snapshot anterior quando Fundamentus dá 403.
 * 3. vigia.cjs: tvMudou() evita commitar tv-canais.json no main quando apenas gerado_em mudou. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tvMudou } = require('../scripts/vigia.cjs');

test('v1820: sgsUrl limita dataFinal ao ano atual e evita datas futuras no BCB', async () => {
  const { sgsUrl } = await import('../scripts/atualizar-relogio-ciclo.mjs');
  assert.equal(
    sgsUrl(1, 2021, 2026),
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=01/01/2021&dataFinal=31/12/2026'
  );
  assert.equal(
    sgsUrl(1, 1994, 2026),
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=01/01/1994&dataFinal=31/12/2002'
  );
  const src = fs.readFileSync('scripts/atualizar-relogio-ciclo.mjs', 'utf8');
  assert.match(src, /Accept:\s*tipo === 'json' \? 'application\/json'/);
  assert.match(src, /setTimeout\(s,\s*800\)/);
});

test('v1820: tvMudou ignora apenas gerado_em/atualizado_em e detecta mudança real de canais', () => {
  const a = JSON.stringify({ gerado_em: '2026-12-30T20:00:00Z', canais: [{ id: 'cnn', live: true }] });
  const b = JSON.stringify({ gerado_em: '2026-12-30T20:40:00Z', canais: [{ id: 'cnn', live: true }] });
  const c = JSON.stringify({ gerado_em: '2026-12-30T20:40:00Z', canais: [{ id: 'cnn', live: false }] });
  assert.equal(tvMudou(a, b), false, 'só timestamp mudou -> não commita no main');
  assert.equal(tvMudou(a, c), true, 'mudança real de canal -> commita normalmente');
});

test('v1820: atualizar-fiis possui fallback transparente com CVM/B3 + NTN-B + fonte_aviso', () => {
  const src = fs.readFileSync('scripts/atualizar-fiis.mjs', 'utf8');
  assert.match(src, /modoFallback = true/);
  assert.match(src, /fonte_aviso:/);
  assert.match(src, /Fallback CVM\/B3 \+ snapshot anterior/);
});
