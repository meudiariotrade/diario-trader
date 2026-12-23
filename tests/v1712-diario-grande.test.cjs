// v1712: diário de 4,5 MB. O servidor grátis estourava o tempo ao abrir o texto; o app não lia nem gravava e mostrava "permission denied".
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const uid = '11111111-1111-4111-8111-111111111111', origin = 'https://meudiariotrade.github.io', token = 'a'.repeat(32);
function banco() { const st = { row: null }; return { st, prepare: (sql) => { let a = []; return { bind(...p) { a = p; return this; }, first: async () => (st.row ? { ...st.row } : null), all: async () => ({ results: [] }), async run() {
  const n = (c) => ({ meta: { changes: c } }), [payload, mt] = sql.startsWith('INSERT') ? [a[2], a[1]] : [a[0], a[1]]; if (payload.length > 1400000) throw Error('CHECK');
  if (sql.startsWith('INSERT')) { if (st.row) return n(0); st.row = { revision: 1, source_mt: mt, payload, updated_at: 'x' }; return n(1); }
  if (!st.row || st.row.revision !== a[3] || st.row.source_mt > a[4]) return n(0); st.row = { ...st.row, payload, source_mt: mt, revision: st.row.revision + 1 }; return n(1); } }; } }; }
const grande = (mt) => ({ mt, trades: [{ id: 't1', nota: 'ação "çã" \\ ✓' }], days: Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['2026-11-' + (i + 1), { _history: Array.from({ length: 2000 }, (_, k) => ({ em: 1790000000000 + k * 977, campo: 'regra' + (k % 45), de: k % 2, para: (k * 7919) % 97, txt: 'anotação ' + ((k * 31337) % 9973) })) }])) });
async function monta() {
  const mod = (await import('../cloudflare/diario-sync/index.mjs')).default, DB = banco(), env = { ALLOWED_ORIGIN: origin, SUPABASE_URL: 'https://sample.supabase.co', SUPABASE_ANON_KEY: 'p', DB }, pedidos = [], orig = globalThis.fetch;
  globalThis.fetch = async (u) => (String(u).includes('/auth/v1/user') ? Response.json({ id: uid }) : orig(u));
  const ctx = { window: {}, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, Response, Blob, AbortSignal, atob, btoa, Uint8Array, JSON, Error, setTimeout, String, Number, Object, Math, Array, Set, Map, Promise,
    fetch: async (u, o) => { const P = JSON.parse, S = JSON.stringify; let maior = 0; pedidos.push([o.method, u.replace(/^.*v1\/diario/, ''), (o.body || '').length]); JSON.parse = (t, r) => { maior = Math.max(maior, t.length); return P(t, r); }; JSON.stringify = (v, r, s) => { const x = S(v, r, s); maior = Math.max(maior, (x || '').length); return x; };
      try { const r = await mod.fetch(new Request(u, { method: o.method, headers: { ...o.headers, Origin: origin }, body: o.body }), env, {}); pedidos[pedidos.length - 1].push(maior); return r; } finally { JSON.parse = P; JSON.stringify = S; } } };
  vm.runInNewContext(ler('src/shared/diario-d1-principal-v903.js'), ctx); return { D: ctx.window.DiarioD1Principal, DB, pedidos, mod, env, fim: () => { globalThis.fetch = orig; } };
}
test('4,5 MB: grava num pedido, lê igual e o servidor nunca abre o diário', async () => {
  const x = await monta(); try {
    const d = grande(1700000000000), txt = JSON.stringify(d); assert.ok(txt.length > 3.5e6, String(txt.length));
    assert.equal((await x.D.save(token, null, d)).revision, 1); assert.equal(x.pedidos.length, 1); assert.ok(x.DB.st.row.payload.startsWith('gz1:'));
    assert.equal(JSON.stringify((await x.D.getRows(token))[0].data), txt);
    for (const p of x.pedidos) assert.ok(p[3] < 1.4e6, 'servidor abriu ' + p[3]);
    // Conflito não sobrescreve: volta a versão guardada.
    const c = await x.D.save(token, 9, grande(1700000000500)); assert.equal(c.saved, false); assert.equal(c.data.mt, d.mt); assert.equal(x.DB.st.row.revision, 1);
    assert.equal((await x.D.save(token, 1, grande(1700000000900))).revision, 2);
    // App antigo, sem gz=1, continua lendo.
    const velho = await (await x.mod.fetch(new Request('https://w/v1/diario', { headers: { Authorization: 'Bearer ' + token, Origin: origin } }), x.env, {})).json(); assert.equal(velho.data.mt, 1700000000900); assert.equal(velho.revision, 2);
  } finally { x.fim(); }
});
test('pacote inválido é recusado e o app volta a mandar em pedaços', async () => {
  const x = await monta(); try {
    for (const gz of ['gz1:abc', 'x', 'gz1:H4sI"}']) assert.equal((await x.mod.fetch(new Request('https://w/v1/diario', { method: 'PUT', headers: { Authorization: 'Bearer ' + token, Origin: origin }, body: JSON.stringify({ expected_revision: null, source_mt: 5, gz }) }), x.env, {})).status, 400, gz);
    assert.equal(x.DB.st.row, null);
  } finally { x.fim(); }
  assert.match(ler('src/shared/diario-d1-principal-v903.js'), /await abrir\(gz\)!==json/);
});
test('erro do banco antigo vira nova tentativa, com aviso que faz sentido', () => { assert.match(ler('src/domains/core/02-estado-e-persistencia.js'), /permission denied for table\/i\.test\(em\(erroOriginal\)\)[^\n]+status: 503/); });
