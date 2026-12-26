'use strict';
/* v1735 — Teia dos ativos e tela ao segundo. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { withApp } = require('./helpers/app.cjs');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8'), T = require('../scripts/teia-ativos.cjs'), H = { 'access-control-allow-origin': '*' };
const J = JSON.parse(ler('dados-publicos/teia-ativos.json'));
/** Sorteio fixo, para o teste dar sempre o mesmo número. */
const sorte = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; };
const preco = (r, dias) => { let p = 100; const m = new Map([[dias[0], p]]); r.forEach((x, i) => { p *= Math.exp(x); m.set(dias[i + 1], p); }); return m; }, DIAS = Array.from({ length: 253 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
test('teia: acha a ligação própria, ignora quem só segue a bolsa, a mesma empresa e a ligação de meio ano', () => {
  const g = sorte(7), n = 252, z = () => Array.from({ length: n }, () => g() * 0.03), idx = z(), fator = z(), mk = (f) => idx.map((m, i) => m * 1.1 + f(i)), ru = () => { const a = z(); return (i) => a[i]; };
  const r1 = ru(), r2 = ru(), r3 = ru(), r4 = ru(), r5 = ru(), r6 = ru(), A = { AAAA3: mk((i) => fator[i] + 0.3 * r1(i)), BBBB3: mk((i) => fator[i] + 0.3 * r2(i)), AAAA4: mk((i) => fator[i] + 0.3 * r3(i)), CCCC3: mk(r4), DDDD3: mk((i) => (i < 126 ? fator[i] : r5(i))), EEEE3: mk(r6) };
  const o = T.teia(Object.fromEntries(Object.entries(A).map(([k, r]) => [k, preco(r, DIAS)])), preco(idx, DIAS), { FAT: preco(fator, DIAS) }).o;
  assert.deepEqual(o.AAAA3.par.map((x) => x[0]), ['BBBB3']); assert.ok(o.AAAA3.par[0][1] > 0.8); assert.equal(o.BBBB3.par.length, 1, 'PN e ON da mesma empresa contam uma vez'); assert.deepEqual(o.DDDD3.par, []); assert.deepEqual(o.CCCC3.par, []); assert.ok(o.CCCC3.bolsa.length > 0, 'quem só segue a bolsa aparece separado'); assert.equal(o.AAAA3.forca[0][0], 'FAT');
  assert.equal(T.raiz('PETR4'), T.raiz('PETR3')); assert.equal(T.raiz('GOOG'), T.raiz('GOOGL')); assert.notEqual(T.raiz('KO'), T.raiz('K'));
});
test('teia gravada: Brasil e EUA, ligação dentro do corte e nos dois sentidos possíveis', () => {
  const l = Object.entries(J.ativos); assert.ok(l.filter((x) => x[1].b === 'BR').length > 100); assert.ok(l.filter((x) => x[1].b === 'US').length > 450); assert.ok(J.pregoes >= 230);
  for (const [t, a] of l) { assert.ok(a.par.length <= 8); for (const [p, f] of a.par) { assert.ok(f >= 0.25 && f <= 1, t); assert.ok(J.ativos[p], p); assert.equal(J.ativos[p].b, a.b); assert.notEqual(T.raiz(p), T.raiz(t)); } if (a.par.length < 3) assert.ok(Array.isArray(a.bolsa), t); }
  assert.ok(J.ativos.PETR4.par.some((x) => x[0] === 'PRIO3')); assert.ok(J.ativos.XOM.par.some((x) => x[0] === 'CVX')); assert.ok(J.ativos.PETR4.forca.some((x) => x[0] === 'BRENT' && x[1] > 0));
});
test('servidor: mudou aviões ou tensão, o Worker é publicado', () => { const y = ler('.github/workflows/cloudflare-noticias.yml'); for (const f of ['avioes-v1732.mjs', 'tensao-v1733.mjs']) assert.ok(y.includes(`- 'cloudflare/diario-noticias/${f}'`), f); });
test('ao segundo: soma a ordem partida, um só canal, religa e fecha quando ninguém olha', async () => {
  const soquetes = []; class WS { constructor(u) { this.u = u; this.readyState = 0; this.env = []; soquetes.push(this); } send(x) { this.env.push(JSON.parse(x)); } close() { this.readyState = 3; this.onclose?.(); } }
  const w = { document: { addEventListener() {} }, DiarioTerminalNovidades: {}, DiarioTerminalMontar: {}, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, location: { search: '' } }; w.parent = w; vm.runInNewContext(ler('src/navigation/terminal-vivo-v1735.js'), { window: w, Date, Math, JSON, Map, Set, Number, String, Array, Object, AbortSignal, URLSearchParams, Infinity });
  const h = w.DiarioTerminalVivo.criaHub({ WebSocket: WS, setInterval: () => 1, clearInterval() {}, fetch: async (u, o) => ({ ok: true, json: async () => (JSON.parse(o.body).type === 'candleSnapshot' ? [{ t: 1, o: '1', h: '3', l: '1', c: '2', v: '10', s: 'xyz:NVDA' }] : [{ universe: [{ name: 'xyz:NVDA' }] }, [{ markPx: '200', prevDayPx: '190', dayNtlVlm: '5' }]]) }) });
  h.olha('a', ['xyz:NVDA'], 'xyz:NVDA'); h.olha('b', ['xyz:NVDA', 'xyz:AMD'], 'xyz:NVDA'); assert.equal(soquetes.length, 1); const s = soquetes[0]; s.readyState = 1; s.onopen(); const su = s.env.map((x) => x.subscription.type + '|' + x.subscription.coin); assert.equal(new Set(su).size, su.length, 'nada pedido duas vezes'); assert.ok(su.includes('l2Book|xyz:NVDA') && su.includes('bbo|xyz:NVDA') && su.includes('candle|xyz:NVDA'));
  const em = Date.now(), f = (sz) => ({ coin: 'xyz:NVDA', side: 'B', px: '201', sz, time: em }); s.onmessage({ data: JSON.stringify({ channel: 'trades', data: [f('300'), f('400')] }) }); assert.equal(h.neg.length, 1); assert.equal(Math.round(h.neg[0].us), 140700); assert.equal(h.aviso.id, h.neg[0].id); assert.equal(h.p.get('xyz:NVDA').px, 201); s.onmessage({ data: JSON.stringify({ channel: 'trades', data: [f('300')] }) }); assert.equal(h.neg.length, 1, 'repetido não entra de novo');
  s.close(); assert.equal(h.est, 'caiu'); h._teste.bate(); assert.equal(soquetes.length, 1, 'espera antes de religar'); for (const c of h._teste.cli.values()) c.em -= 5000; h._teste.bate(); assert.equal(h.est, 'parado'); h.olha('a', ['xyz:NVDA'], 'xyz:NVDA'); assert.equal(soquetes.length, 2);
  const c = w.DiarioTerminalVivo.contas([{ h: 12, l: 10, c: 11, v: 100 }, { h: 20, l: 18, c: 19, v: 300 }]); assert.equal(c.med, 17); assert.ok(c.topo > 18); assert.ok(Math.abs(c.faixas.reduce((a, b) => a + b, 0) - 400) < 1e-6);
});
test('ao segundo: o preço do contrato não entra nas cotações do app', () => { const s = ler('src/navigation/terminal-vivo-v1735.js'); assert.doesNotMatch(s, /liveProfit|liveCripto|cache\.\w+\s*=/); for (const f of ['src/terminal-pro-v1563.js', 'src/navigation/terminal-montar-v1730.js', 'src/shared/preco-unico.js']) assert.doesNotMatch(ler(f), /hyperliquid/i, f); assert.match(ler('src/terminal.html'), /wss:\/\/api\.hyperliquid\.xyz/); });
test('aviões: fontes recusadas, usa a cópia do GitHub se for recente e mais nova; senão, lê por área', async () => {
  const m = await import('../cloudflare/diario-noticias/avioes-v1732.mjs'), ms = Date.now(), ac = [{ hex: 'ae0001', t: 'C130', lat: 20, lon: -75, alt_baro: 9000, seen_pos: 1 }], b = (min) => async (u) => (u.startsWith(m.COPIA) ? Response.json({ em: new Date(ms - min * 6e4).toISOString(), fonte: 'adsb.fi', ac }) : new Response('', { status: 429 }));
  const f = await m.lerCopia(ms, b(10)); assert.equal(f.copia, true); assert.equal(f.lista[0].z, 'cuba'); assert.equal(f.lista[0].m, 1); assert.equal(f.parcial, undefined); assert.equal(Date.parse(f.em), ms - 6e5, 'guarda a hora de verdade da leitura');
  await assert.rejects(m.lerCopia(ms, b(30)), /velho/); await assert.rejects(m.lerCopia(ms, b(10), { em: new Date(ms - 9 * 6e4).toISOString() }), /velho/); await assert.rejects(m.lerCopia(ms, async () => Response.json({ ac: [] })), /velho/);
});
test('identidade do Terminal: regra única, laranja, letra de máquina e canto reto, também nos módulos do app', () => {
  const c = ler('src/terminal-pro-v1563.css'); assert.match(c, /--amber:#ffa028/); assert.match(c, /--sans:var\(--mono\)/); assert.match(c, /#bbg-workspace \*\{font-family:var\(--mono\)\}/); assert.match(c, /border-radius:0!important/); assert.match(c, /:is\(\.pane-hd,\.nv30-top,\.eua-top\)\{background:var\(--amber\)/);
  for (const f of ['relogio-ciclo-v1707', 'ciclo-pring-ui-v1693', 'bancos-centrais-v1693']) assert.doesNotMatch(ler(`src/market/${f}.js`), /border-radius:\d+px/, f + ': canto fixo não obedece ao Terminal');
});
