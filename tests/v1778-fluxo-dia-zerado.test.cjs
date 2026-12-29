'use strict';
/* v1778 — a fonte publicou 23/12 todo zerado e depois datou o mesmo pregão de 24/12 (sem bolsa). */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const F = require('../src/shared/fluxo-categorias-v1304.js');
const W = () => import(path.join(__dirname, '../cloudflare/diario-noticias/producao-snapshot-v894.mjs')).then((m) => m.default);
const Z = { d: '2026-12-23', est: 0, inst: 0, pf: 0, ifin: 0, out: 0 }, A = { d: '2026-12-22', est: -1457.73, inst: 755.99, pf: 465.15, ifin: 167.05, out: 69.54 }, B = { d: '2026-12-21', est: -407.96, inst: 172.5, pf: -17.91, ifin: 183.26, out: 70.12 };
const br = (v) => String(v).replace('.', ','), tr = (x) => `<tr><td>${x.d.split('-').reverse().join('/')}</td>${['est', 'inst', 'pf', 'ifin', 'out'].map((k) => `<td>${br(x[k])}</td>`).join('')}</tr>`;
const confere = (j) => { assert.equal(j.ultimo.d, '2026-12-22'); assert.equal(j.dias_no_mes, 2); assert.equal(j.dias_seguidos, 2); assert.equal(j.sentido, 'saída'); assert.ok(Math.abs(j.mes + 1865.69) < 1e-6); };
test('aparelho: dia zerado sai do dia, do mês e da sequência; dado bom passa igual', () => {
  confere(F.limpar({ linhas: [Z, A, B], ultimo: Z, dias_no_mes: 3, dias_seguidos: 0, sentido: 'zero' }));
  const ok = { linhas: [A, B] }; assert.equal(F.limpar(ok), ok);
});
test('servidor: /v1/fluxo já guardado com o zero sai corrigido', async () => {
  const w = await W(), g = JSON.stringify({ linhas: [Z, A, B], ultimo: Z, dias_seguidos: 0, sentido: 'zero', atualizadoEm: new Date().toISOString() });
  const r = await w.fetch(new Request('https://x.workers.dev/v1/fluxo'), { ALLOWED_ORIGIN: '*', NEWS_CACHE: { get: async () => g } }, { waitUntil() {} });
  assert.equal(r.status, 200); confere(await r.json());
});
test('servidor: pregão datado em dia sem bolsa volta para o pregão certo', async () => {
  const antes = globalThis.fetch, N = { d: '2026-12-24', est: -45.24, inst: -545.95, pf: 146.82, ifin: 319.85, out: 124.52 };
  globalThis.fetch = async () => new Response('<table>' + [N, Z, A, B].map(tr).join('') + '</table>', { headers: { 'Content-Type': 'text/html' } });
  try {
    const w = await W(), r = await w.fetch(new Request('https://x.workers.dev/v1/macro?modo=fluxo'), { ALLOWED_ORIGIN: '*' }, { waitUntil() {} }), j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j)); assert.equal(j.ultimo.d, '2026-12-23'); assert.equal(j.ultimo.est, -45.24); assert.equal(j.linhas.length, 3); assert.equal(j.dias_seguidos, 3);
    const m = await import(path.join(__dirname, '../cloudflare/diario-noticias/macro-gerado.mjs'));
    assert.deepEqual(m.parseFluxo('<table>' + [N, Z, A, B].map(tr).join('') + '</table>').map((x) => x.d), ['2026-12-23', '2026-12-22', '2026-12-21']);
  } finally { globalThis.fetch = antes; }
});
