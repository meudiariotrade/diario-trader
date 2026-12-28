'use strict';
/* v1768 — Pizzarias pelo PizzINT: fora do ar anota desde quando, volta sozinho, duas leituras seguidas para alarmar e a tela avisa. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const M = () => import('../cloudflare/diario-noticias/cuba-v1762.mjs'), H = 36e5;
function d1() { const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:'); const st = (q) => { const s = db.prepare(q); let a = []; return { bind(...x) { a = x; return this; }, first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => s.run(...a), _r: () => s.run(...a) }; }; return { prepare: st, exec: async (q) => db.exec(q), batch: async (l) => l.map((x) => x._r()) }; }
const loja = (nome, agora, pct, x = {}) => ({ place_id: nome, name: nome, address: 'Arlington', current_popularity: agora, percentage_of_usual: pct, is_spike: pct > 150, data_freshness: 'fresh', is_closed_now: false, ...x });
test('lerPizzint: costume sai da porcentagem; lista parada não vale; formato estranho falha', async () => {
  const m = await M(), l = m.lerPizzint({ success: true, data: [loja('A', 90, 200), loja('B', 30, null), loja('C', null, 100, { no_live_signal: true })] });
  assert.deepEqual(l.map((x) => [x.nome, x.agora, x.previsto]), [['A', 90, 45], ['B', 30, null], ['C', null, null]]); assert.equal(m.cheia(l[0]), true);
  assert.throws(() => m.lerPizzint({ success: true, data: [loja('A', 90, 200, { data_freshness: 'stale' })] }), /parados/); assert.throws(() => m.lerPizzint({ paused: true }), /formato/);
  assert.equal(m.horaPizzint(Date.parse('2026-12-28T15:08:00Z')), true); assert.equal(m.horaPizzint(Date.parse('2026-12-28T15:18:00Z')), false);
});
test('cron: fora do ar guarda desde quando, sem alarme; quando volta, alarma só na segunda leitura cheia', async () => {
  const m = await M(), db = { HISTORICO: null }; const { DatabaseSync } = require('node:sqlite'); const raw = new DatabaseSync(':memory:');
  const env = { HISTORICO: { prepare(q) { const s = raw.prepare(q); let a = []; return { bind(...x) { a = x; return this; }, first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), _r: () => s.run(...a) }; }, exec: async (q) => raw.exec(q), batch: async (l) => l.forEach((x) => x._r()) } };
  let no = false, pedidos = 0; const buscar = async (u) => { if (u.includes('pizzint')) { pedidos++; return no ? Response.json({ success: true, data: [loja('Domino', 95, 210), loja('Extreme', 20, 100)] }) : new Response('paused', { status: 503 }); } return new Response('', { status: 500 }); };
  const t0 = Date.parse('2026-12-28T15:08:00Z'), ler = async () => JSON.parse((await env.HISTORICO.prepare("SELECT json FROM avioes_foto WHERE k = 'cuba'").first()).json);
  let r = await m.cronCuba(t0, env, { buscar }); assert.equal(r.alarmes.length, 0); let g = await ler(); assert.equal(g.pizzaFora.desde, t0); assert.match(g.pizzaFora.motivo, /503/);
  r = await m.cronCuba(t0 + 10 * 6e4, env, { buscar }); assert.equal(pedidos, 1, 'fora da hora não pergunta'); r = await m.cronCuba(t0 + 20 * 6e4, env, { buscar }); g = await ler(); assert.equal(g.pizzaFora.desde, t0, 'desde não anda'); assert.equal(g.pizzaFora.tentou, t0 + 20 * 6e4);
  no = true; r = await m.cronCuba(t0 + 40 * 6e4, env, { buscar }); g = await ler(); assert.equal(g.pizzaFora, null, 'volta sozinho'); assert.equal(g.pizza.fonte, 'PizzINT'); assert.equal(r.alarmes.filter((x) => x.id.startsWith('tensao-pizza')).length, 0, 'uma leitura cheia não vale');
  r = await m.cronCuba(t0 + 60 * 6e4, env, { buscar }); const a = r.alarmes.find((x) => x.id.startsWith('tensao-pizza')); assert.ok(a); assert.match(a.corpo, /Domino: 95 contra 45/); assert.match(a.rodape, /PizzINT/); assert.equal(a.zona, 'mundo');
  const Ef = (o) => new Response(JSON.stringify(o)), j = await (await m.rotaCuba(new Request('https://w/v1/cuba'), env, Ef, { agora: t0 + 61 * 6e4, cache: null })).json(); assert.equal(j.pizza.fonte, 'PizzINT'); assert.equal(j.pizza.fora, null); assert.equal(j.pizza.l.length, 2);
});
test('tela: avisa que o PizzINT está fora e que volta sozinho; com leitura, mostra a fonte', () => {
  const COD = fs.readFileSync(path.join(__dirname, '../src/navigation/terminal-cuba-v1762.js'), 'utf8'), w = { document: { querySelector: () => null, getElementById: () => null, head: { appendChild() {} }, createElement: () => ({}) }, matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null, setItem() {} }, DiarioTerminalNovidades: { casca: () => '' }, DiarioTerminalAvioes: { _s: {}, def: {} } };
  vm.runInContext(COD, vm.createContext({ window: w, Intl, Date, Math, JSON, Number, String, Object, Array, Promise, Set, Map, URLSearchParams, encodeURIComponent, AbortSignal, setTimeout, console })); const C = w.DiarioTerminalCuba, n = Date.now();
  C._s.j = { pizza: { ligada: true, fora: { desde: n - 3 * H, tentou: n - 5 * 6e4 } } }; let h = C.bPizza(); assert.match(h, /PizzINT está fora do ar/); assert.match(h, /voltam sozinhos/); assert.match(h, /há 3 h/);
  C._s.j = { pizza: { ligada: true, fora: null, em: n - 6e4, fonte: 'PizzINT', l: [{ nome: 'Domino', agora: 95, previsto: 45, aberta: true }] } }; h = C.bPizza(); assert.doesNotMatch(h, /fora do ar/); assert.match(h, /pizzint\.watch/); assert.match(h, /211%/);
});
