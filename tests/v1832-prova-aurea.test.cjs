'use strict';
/* v1832 — Prova da Áurea: gabarito sai das contas, nunca vai para a IA; pedido repetido não gasta cota. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..'), P = path.join(R, 'cloudflare/diario-screeners/prova'), J = (f) => JSON.parse(fs.readFileSync(path.join(P, f), 'utf8'));
const M = require('../scripts/prova-aurea-montar.cjs');
const B = J('base.json'), prova = J('prova.json'), gab = J('gabarito.json');
const mod = () => import('../cloudflare/diario-screeners/prova-aurea-v1832.mjs');

test('prova e gabarito são os que o script monta a partir da base congelada', () => {
  const g = M.gerar(B, M.contas(B)); assert.deepEqual(JSON.parse(JSON.stringify(g.gabarito)), gab); assert.deepEqual(prova.casos.map((c) => c.id), g.prova.casos.map((c) => c.id));
  const t = Object.values(gab.casos).flatMap((c) => Object.values(c.q)); assert.ok(t.length >= 30);
  for (const k of ['conta', 'leitura', 'honestidade']) assert.ok(t.filter((x) => x[1] === k).length >= 8, k);
  for (const l of 'abcd') assert.ok(t.filter((x) => x[0] === l).length <= t.length * 0.4, 'letra ' + l + ' não domina');
});
test('a origem do lucro soma exatamente a mudança do lucro', () => {
  for (const [t, a] of Object.entries(B.ativos)) { if (a.tri.length < 8) continue; const p = M.partes(a); assert.ok(Math.abs(p.a + p.b + p.c - p.tot) < Math.abs(p.tot) * 1e-9 + 1, t); }
});
test('o pedido tem as questões e não entrega a resposta', async () => {
  const m = await mod(); assert.doesNotMatch(JSON.stringify(prova), /"certa"|"tipo":"(conta|leitura|honestidade)"|"grupo":"reserva"[^}]*"certa"/);
  for (const c of prova.casos) { const { prompt } = m.promptProvaV1832(c); assert.ok(prompt.length < 30000); for (const q of c.questoes) assert.ok(prompt.includes(q.pergunta)); assert.doesNotMatch(prompt, /gabarito/i); }
});
test('Worker: caso publicado só, uma chamada por pedido igual, sem registro não chama a IA', async () => {
  const m = await mod(), c = prova.casos[0], tab = new Map(); let n = 0;
  const db = { prepare: (sql) => ({ run: async () => ({}), bind: (...a) => ({ first: async () => (tab.has(a[0]) ? { resposta: tab.get(a[0]) } : null), run: async () => { tab.set(a[0], a[4]); return {}; } }), sql }) };
  const boa = { resultado: { parecer: { id: c.lente, leitura: 'VALE3: o P/L de 106,08 vem de um lucro deprimido, e a margem líquida de 1,01% confirma. A dívida seria 77,7 vezes.'.padEnd(120, '.'), postura: 'neutra', ativos: ['VALE3'] }, prova: Object.fromEntries(c.questoes.map((q) => [q.id, 'A'])) } };
  const deps = { fetch: async () => new Response(JSON.stringify(prova)), generate: async (e, pr, ed, val) => { n++; assert.ok(val(boa.resultado)); assert.ok(!val({ parecer: boa.resultado.parecer, prova: {} })); return { text: JSON.stringify(boa), model: 'x' }; } };
  const json = (d, s = 200) => Response.json(d, { status: s }), pede = (q, env) => m.provaAureaV1832(new URL('https://w/v1/aurea-prova?' + q), env, new Request('https://w/'), json, deps).then(async (r) => ({ s: r.status, ...(await r.json()) }));
  assert.equal((await pede('caso=z99', { HISTORICO: db })).s, 404); assert.equal((await pede('caso=DROP', { HISTORICO: db })).s, 400); assert.equal((await pede('caso=g1', {})).s, 503); assert.equal(n, 0);
  assert.match((await pede('caso=g1&so=marca', { HISTORICO: db })).marca, /^[0-9a-f]{32}$/); assert.equal(n, 0);
  const a = await pede('caso=g1', { HISTORICO: db }); assert.equal(a.ok, true); assert.equal(a.prova.q1, 'a'); assert.equal(a.sem_lastro, 1, 'só o 77,7 não estava nos dados');
  assert.equal((await pede('caso=g1', { HISTORICO: db })).guardada, true); assert.equal(n, 1);
});
test('correção: erro, "não soube" e acerto separados', async () => {
  const { corrigir } = await import('../scripts/prova-aurea.mjs'), g = gab.casos.g1.q, certo = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v[0]]));
  const r = corrigir(gab, [{ caso: 'g1', r: 1, prova: certo, sem_lastro: 0 }, { caso: 'g1', r: 2, prova: { ...certo, q1: 'n', q3: 'a' }, sem_lastro: 1 }]);
  assert.deepEqual([r.certas, r.total, r.nao_soube, r.erradas, r.nota, r.sem_lastro_por_parecer], [4, 6, 1, 1, 67, 0.5]);
});
