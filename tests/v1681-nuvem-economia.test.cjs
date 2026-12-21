// v1681 — economia de pedidos à Cloudflare: lote, pedido repetido e disjuntor.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const src = fs.readFileSync('src/shared/nuvem-economia-v1681.js', 'utf8');
const B = 'https://diario-trader.lucianosilva43567.workers.dev';
function novo(responde) {
  const m = { exports: {} }, chamadas = []; const eventos = [];
  const w = { dispatchEvent: (e) => eventos.push(e.detail.estado), navigator: { onLine: true } };
  new Function('module', 'window', src)(m, w);
  m.exports.instalar(async (u, i) => { chamadas.push([String(u), i?.method || 'GET']); return responde(String(u), i); });
  return { n: m.exports, chamadas, eventos };
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
const lote = (u) => { const abas = new URL(u).searchParams.get('abas'); return json({ lote: Object.fromEntries(abas.split(',').map((a) => [a, { status: 200, body: { itens: [{ c: a, px: 1 }] } }])) }); };

test('7 listas pedidas juntas viram 2 pedidos, cada uma com a sua resposta', async () => {
  const { n, chamadas } = novo(lote);
  const abas = ['cmd', 'idx', 'fx', 'fut', 'cri', 'br', 'adr'];
  const r = await Promise.all(abas.map((a) => n.pedir(B + '/v1/macro?modo=cotacoes&aba=' + a).then((x) => x.json())));
  assert.deepEqual(r.map((x) => x.itens[0].c), abas);
  assert.equal(chamadas.length, 2);
  assert.equal(n.uso().economizados, 5);
});
test('Worker antigo sem lote: cai para um pedido por lista e não tenta lote de novo', async () => {
  const { n, chamadas } = novo((u) => (/modo=lote/.test(u) ? json({ error: 'modo_nao_suportado' }, 400) : json({ itens: [1] })));
  const vai = () => Promise.all(['idx', 'fx'].map((a) => n.pedir(B + '/v1/macro?modo=cotacoes&aba=' + a).then((x) => x.json())));
  await vai(); await vai();
  assert.equal(chamadas.filter(([u]) => /lote/.test(u)).length, 1);
  assert.equal(chamadas.length, 5);
});
test('mesmo endereço público ao mesmo tempo é um pedido; com sessão nunca é compartilhado', async () => {
  const { n, chamadas } = novo(() => json({ ok: 1 }));
  const [a, b] = await Promise.all([n.pedir(B + '/v1/juros'), n.pedir(B + '/v1/juros')]);
  assert.deepEqual([await a.json(), await b.json()], [{ ok: 1 }, { ok: 1 }]);
  assert.equal(chamadas.length, 1);
  const h = { headers: { Authorization: 'Bearer x' } };
  await Promise.all([n.pedir(B + '/v1/diario', h), n.pedir(B + '/v1/diario', h)]);
  assert.equal(chamadas.length, 3);
});
test('cancelar uma tela não cancela a outra que pediu o mesmo dado', async () => {
  const { n } = novo(() => new Promise((r) => setTimeout(() => r(json({ ok: 1 })), 20)));
  const c = new AbortController();
  const a = n.pedir(B + '/v1/juros', { signal: c.signal }), b = n.pedir(B + '/v1/juros');
  c.abort();
  await assert.rejects(a, { name: 'AbortError' });
  assert.equal((await (await b).json()).ok, 1);
});
test('limite do dia: para de insistir, avisa uma vez, não segura gravação e volta sozinho', async () => {
  let fora = true;
  const { n, chamadas, eventos } = novo(() => { if (fora) throw new TypeError('Failed to fetch'); return json({ ok: 1 }); });
  const rotas = ['adrs', 'juros', 'mercado'];
  for (let i = 0; i < 30; i++) for (const r of rotas) await n.pedir(B + '/v1/' + r + '?s=' + i).catch(() => {});
  assert.equal(chamadas.length, 9); // 3 por rota, não 90
  assert.equal(n.fora(), true);
  await n.pedir(B + '/v1/diario', { method: 'POST' }).catch(() => {});
  assert.equal(chamadas.length, 10);
  fora = false;
  await n.pedir(B + '/v1/diario', { method: 'POST' });
  assert.equal((await (await n.pedir(B + '/v1/adrs?s=9')).json()).ok, 1);
  assert.equal(n.fora(), false);
  assert.deepEqual(eventos, ['fora', 'voltou']);
});
test('nuvem fora: devolve a última leitura guardada, marcada como desatualizada; dado com sessão nunca é guardado', async () => {
  const mapa = new Map(); let fora = false;
  const m = { exports: {} };
  const w = { navigator: { onLine: true }, dispatchEvent() {}, caches: { open: async () => ({ put: async (u, r) => { mapa.set(u, r); }, match: async (u) => mapa.get(u)?.clone() }) } };
  new Function('module', 'window', src)(m, w); const n = m.exports;
  n.instalar(async (u) => { if (fora) throw new TypeError('Failed to fetch'); return /modo=lote/.test(u) ? lote(u) : json({ itens: [{ px: 2 }] }); });
  const abas = () => Promise.all(['idx', 'fx'].map((a) => n.pedir(B + '/v1/macro?modo=cotacoes&aba=' + a).then((r) => r.json())));
  await abas(); await n.pedir(B + '/v1/juros'); await n.pedir(B + '/v1/noticias', { headers: { Authorization: 'x' } });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([...mapa.keys()].map((u) => u.replace(B, '')).sort(), ['/v1/juros', '/v1/macro?modo=cotacoes&aba=fx', '/v1/macro?modo=cotacoes&aba=idx']);
  fora = true;
  const r = await abas(); assert.equal(r[0].itens[0].c, 'idx'); assert.equal(r[0].desatualizado, true);
  assert.equal((await (await n.pedir(B + '/v1/juros')).json()).cacheOffline, true);
  await assert.rejects(n.pedir(B + '/v1/diario', { headers: { Authorization: 'x' } }));
});
test('uma rota com defeito não segura as outras nem dá aviso de nuvem fora', async () => {
  const { n, eventos } = novo((u) => { if (/ruim/.test(u)) throw new TypeError('Failed to fetch'); return json({ ok: 1 }); });
  for (let i = 0; i < 9; i++) await n.pedir(B + '/v1/ruim?i=' + i).catch(() => {});
  assert.equal((await (await n.pedir(B + '/v1/candles')).json()).ok, 1);
  assert.deepEqual(eventos, []);
});
test('tela que já saiu (sinal cancelado) não deixa erro solto quando a rede falha', async () => {
  const soltos = []; const h = (e) => soltos.push(e); process.on('unhandledRejection', h);
  const { n } = novo(() => { throw new TypeError('Failed to fetch'); });
  const c = new AbortController(); c.abort();
  for (const u of ['/v1/juros', '/v1/macro?modo=cotacoes&aba=idx']) await assert.rejects(n.pedir(B + u, { signal: c.signal }), { name: 'AbortError' });
  await new Promise((r) => setTimeout(r, 80)); process.off('unhandledRejection', h);
  assert.deepEqual(soltos, []);
});
test('o limite zera às 21h de Brasília', () => {
  const { n } = novo(() => json({}));
  assert.equal(n.volta(Date.parse('2026-12-21T17:00:00-03:00')).toISOString(), '2026-12-22T00:00:00.000Z');
});
test('outros endereços passam direto', async () => {
  const { n, chamadas } = novo(() => json({}));
  await n.pedir('https://api.binance.com/x'); assert.equal(chamadas.length, 1); assert.equal(n.uso().total, 0);
});
test('Worker: rota de lote com as mesmas listas; ponte envia menos fora do pregão', () => {
  const w = fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs', 'utf8');
  assert.match(w, /c\.modo==="lote"/); assert.match(w, /\.slice\(0,4\)/);
  const p = fs.readFileSync('bridge-profit/ponte_profit_cloudflare.py', 'utf8');
  assert.match(p, /INTERVALO_QUOTES_FECHADO_S = 30\.0/); assert.match(p, /def em_pregao/);
  for (const h of ['src/index.html', 'src/terminal.html']) { const s = fs.readFileSync(h, 'utf8'); assert.ok(s.indexOf('nuvem-economia-v1681') > 0 && s.indexOf('nuvem-economia-v1681') < s.indexOf('<body')); }
});
test('ficha: bloco "O dia" para ação, cripto e commodity, com gap, amplitude e volume; sem dado não aparece', () => {
  const api = {}; const agora = new Date().toISOString();
  const qs = { 'BTC-USD': { px: 100, d1: 1, fechamentoAnterior: 99, horarioPreco: agora, fonte: 'Binance' }, 'GC=F': { px: 50, d1: 0, fechamentoAnterior: 50, horarioPreco: agora, fonte: 'TradingView' } };
  const w = { addEventListener() {}, matchMedia: () => ({ matches: false }), DiarioMarketData: { has: (k) => !!qs[k], get: (k) => qs[k] || null }, DiarioPreco: { get: (t) => (t === 'PETR4' ? { px: 41, d1: 2.5, ant: 40, at: agora, fonte: 'TradingView' } : null), _memo: { 'BR:PETR4': { abe: 40.4, max: 42, min: 40, vol: 1e6 } } }, CQ: { d: { cri: { itens: [{ s: 'X', c: 'BTC-USD', px: 100, abe: 98, max: 102, min: 97 }] } } } };
  const d = { addEventListener() {}, querySelectorAll: () => [], body: {} };
  new Function('window', 'document', 'globalThis', fs.readFileSync('src/shared/hover-cotacao-v1675.js', 'utf8'))(w, d, w); Object.assign(api, w.DiarioHoverCotacao);
  const h = api.htmlDia('PETR4'); assert.match(h, /Gap de abertura<\/span><b>\+1,00%/); assert.match(h, /Amplitude do dia<\/span><b>5,00%/); assert.match(h, /Financeiro[^<]*<\/span><b>41,0 mi/); assert.match(h, /a 50% do caminho/);
  assert.match(api.htmlDia('BTC'), /Abertura<\/span><b>98/); assert.equal(api.htmlDia('NADA3'), '');
});
