'use strict';
/* v1729 — /v1/macro?modo=fluxo no Worker de verdade: dia repetido na fonte conta uma vez só no total do mês. */
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
test('rota do fluxo estrangeiro não soma o mesmo dia duas vezes', async () => {
  const tr = (d, v) => `<tr><td>${d}</td>${[v, 1, 1, 1, 1].map((x) => `<td>${x},00 mi</td>`).join('')}</tr>`, html = '<table>' + tr('21/12/2026', -400) + tr('21/12/2026', -400) + tr('18/12/2026', 2500) + '</table>', antes = globalThis.fetch;
  globalThis.fetch = async () => new Response(html, { headers: { 'Content-Type': 'text/html' } });
  try {
    const { default: w } = await import(path.join(__dirname, '../cloudflare/diario-noticias/producao-snapshot-v894.mjs'));
    const r = await w.fetch(new Request('https://x.workers.dev/v1/macro?modo=fluxo'), { ALLOWED_ORIGIN: '*' }, { waitUntil() {} }), j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j)); assert.equal(j.linhas.length, 2); assert.equal(j.mes, 2100); assert.equal(j.dias_no_mes, 2); assert.equal(j.dias_seguidos, 1);
  } finally { globalThis.fetch = antes; }
});
