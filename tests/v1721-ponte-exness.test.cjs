const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), { spawnSync } = require('node:child_process');
const ler = (f) => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
const X = require('../src/operations/exness-v1721.js');
const br = (s) => new Date(s).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T');
const R = { id: 'mt0123456789abcd', conta: 'c1', ativo: 'XAUUSD', lado: 'C', lotes: 0.1, entrada: 2600, saida: 2612, stop: 2594, risco: 60, resultado: 118.3, custos: 1.7, moeda: 'USD', abertura: '2026-12-22T14:00:00Z', fechamento: '2026-12-22T15:00:00Z' };

test('a ponte só lê: nenhuma função de ordem do MetaTrader', () => {
  const p = ler('bridge-mt5/ponte_mt5.py');
  assert.doesNotMatch(p, /order_send|order_check|TRADE_ACTION|mt5\.login|symbol_select/);
  const usadas = [...new Set([...p.matchAll(/\bmt5\.([a-z_]+)\(/g)].map((m) => m[1]))].sort();
  assert.deepEqual(usadas, ['account_info', 'copy_rates_range', 'history_deals_get', 'history_deals_total', 'history_orders_get', 'initialize', 'last_error', 'positions_get', 'shutdown', 'symbol_info', 'symbol_info_tick']);
});
test('contas da ponte (Python)', () => {
  const r = spawnSync('python3', [require('node:path').join(__dirname, 'v1721_ponte_mt5.py')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
test('operação vira linha do Forex em dólar, no horário de Brasília', () => {
  const o = X.converter(R, 5.4, br, 1);
  assert.equal(o.dt, '2026-12-22T11:00'); assert.equal(o.res, 118.3); assert.equal(o.rk, 60); assert.equal(o.st, 'closed');
});
test('conta em real volta ao mesmo valor em reais; outra moeda não é estimada', () => {
  assert.equal(X.converter({ ...R, moeda: 'BRL', resultado: 540 }, 5.4, br, 1).res, 100);
  assert.equal(X.converter({ ...R, moeda: 'EUR' }, 5.4, br, 1), null);
  assert.equal(X.converter({ ...R, resultado: null }, 5.4, br, 1), null);
  assert.equal(X.converter({ ...R, id: '"><img' }, 5.4, br, 1), null);
});
test('operação já lançada à mão não entra de novo', () => {
  const o = X.converter(R, 5.4, br, 1), mao = { s: 'XAUUSD', side: 'C', lots: '0.1', entry: '2600', dt: '2026-12-22T11:04' };
  assert.equal(X.jaLancada(o, [mao]), true);
  assert.equal(X.jaLancada(o, [{ ...mao, dt: '2026-12-22T13:00' }]), false);
});
test('consulta econômica: só segue de perto com o Forex na tela', () => {
  assert.equal(X.ritmo(true, true, true), 20); assert.equal(X.ritmo(true, true, false), 120);
  assert.equal(X.ritmo(false, true, true), 1800); assert.equal(X.ritmo(false, false, false), Infinity);
});
test('leitura velha não aparece como AO VIVO', () => {
  const t = Date.parse('2026-12-22T15:00:00Z'), c = { em: '2026-12-22T14:50:00Z', posicoes: [{}] };
  assert.equal(X.situacao(c, t).viva, false); assert.equal(X.situacao({ ...c, posicoes: [] }, t).viva, true);
});
test('coleções liberadas no Worker e no app; script na página e no offline', async () => {
  const { COLECOES, COLECOES_D1: D } = await import('../cloudflare/diario-sync/colecoes-v902.mjs');
  assert.deepEqual(D.conta_mt5.keys, ['user_id', 'conta']); assert.deepEqual(D.operacoes_mt5.keys, ['id']);
  assert.ok(!COLECOES.conta_mt5 && !COLECOES.operacoes_mt5, 'fora da migração do Supabase');
  for (const c of ['conta_mt5', 'operacoes_mt5']) { assert.match(ler('cloudflare/diario-sync/index.mjs'), new RegExp(`'${c}'`)); }
  const w = { fetch() {} }; new Function('window', ler('src/shared/diario-registros-v913.js'))(w);
  assert.equal(w.DiarioD1Registros.can('/rest/v1/conta_mt5?select=*', {}, 'u'), true);
  assert.equal(w.DiarioD1Registros.can('/rest/v1/operacoes_mt5?id=in.(a)', { method: 'PATCH' }, 'u'), true);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(ler(f), /src\/operations\/exness-v1721\.js/);
});


/** Worker de verdade sobre um SQLite na memória com o schema do D1; o app conversa com ele como no aparelho. */
async function bancada(fn) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  db.exec(ler('cloudflare/diario-sync/schema.sql'));
  const prep = (sql) => { let a = []; const st = db.prepare(sql); return { bind(...x) { a = x; return this; }, all: async () => ({ results: st.all(...a) }), first: async () => st.get(...a) ?? null, run: async () => ({ meta: st.run(...a) }) }; };
  const env = { ALLOWED_ORIGIN: 'https://meudiariotrade.github.io', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'p',
    DB: { prepare: prep, batch: async (l) => { const o = []; for (const x of l) o.push(await x.run()); return o; } } };
  const { default: worker } = await import('../cloudflare/diario-sync/index.mjs');
  const uid = { a: '11111111-1111-4111-8111-111111111111', b: '22222222-2222-4222-8222-222222222222' }, antes = global.fetch;
  global.fetch = async (_u, o) => Response.json({ id: String(new Headers(o?.headers).get('authorization')).includes('bbbb') ? uid.b : uid.a });
  const pede = async (quem, rota, o = {}) => { const h = new Headers(o.headers); h.set('Origin', env.ALLOWED_ORIGIN); h.set('Authorization', 'Bearer ' + quem.repeat(40)); h.set('Content-Type', 'application/json');
    return worker.fetch(new Request('https://x.test/v1/records/' + rota, { ...o, headers: h }), env); };
  try { await fn(pede, uid); } finally { global.fetch = antes; }
}
const grava = (pede, q, col, l) => pede(q, col, { method: 'POST', body: JSON.stringify(l), headers: { Prefer: 'resolution=merge-duplicates' } });
function app(pede, S) {
  const caixa = { SESS: { uid: 'u' }, S, salvou: 0, pedidos: 0 }, mem = {};
  const f = new Function('caixa', 'window', 'localStorage', 'setInterval', 'setTimeout', 'brLocal', 'emBRL', `const S=caixa.S,SESS=caixa.SESS,save=()=>{},persistNow=async()=>{caixa.salvou++;return !caixa.falha},render=()=>{},rq=caixa.rq;${ler('src/operations/exness-v1721.js')};return window.DiarioExness;`);
  caixa.rq = async (r, o) => { caixa.pedidos++; const x = await pede('a', r.replace('/rest/v1/', ''), o); if (!x.ok) throw Error('HTTP ' + x.status + ' ' + await x.text()); return x; };
  const ouvintes = {}, w = { document: { addEventListener: (n, fn) => { ouvintes[n] = fn; }, getElementById: () => null, activeElement: null, visibilityState: 'hidden' } };
  caixa.api = f(caixa, w, { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, () => {}, () => {}, br, (v) => v * 5.4);
  caixa.toque = (conta, m) => ouvintes.click({ target: { closest: () => ({ dataset: { conta, exn: m } }) } });
  return caixa;
}
const CONTA = { conta: 'c1', corretora: 'Exness', final: '789', real: true, moeda: 'USD', posicoes: [], saldo: 1, em: '2026-12-22T15:00:00Z', fila: 45 };
const OPS = Array.from({ length: 45 }, (_, i) => ({ ...R, id: 'mt' + String(i).padStart(14, '0'), entrada: 2600 + i, importado: false }));

test('caminho inteiro: ponte → Worker → diário, sem repetir e sem ver dado de outra pessoa', () => bancada(async (pede) => {
  assert.equal((await grava(pede, 'a', 'operacoes_mt5', OPS.slice(0, 40))).ok, true); await grava(pede, 'a', 'operacoes_mt5', OPS.slice(40));
  await grava(pede, 'b', 'operacoes_mt5', [{ ...R, id: 'mtbbbbbbbbbbbbbb', importado: false }]); await grava(pede, 'a', 'conta_mt5', [CONTA]);
  const a = app(pede, { ops: [], lanc: [], ax: {}, del: { [OPS[0].id]: 5 } });
  await a.api.ler();
  assert.equal(a.S.ops.length, 44, 'a excluída no diário não volta'); assert.equal(a.S.ops.some((o) => o.id.includes('bbb')), false);
  assert.equal((await (await pede('a', 'operacoes_mt5?importado=eq.false')).json()).length, 0);
  assert.equal((await (await pede('b', 'operacoes_mt5?importado=eq.false')).json()).length, 1);
  const n = a.pedidos; await a.api.ler(); assert.equal(a.pedidos - n, 1, 'sem novidade, 1 consulta só'); assert.equal(a.S.ops.length, 44);
}));
test('quem já tem lançamentos escolhe antes de trazer o histórico', () => bancada(async (pede) => {
  await grava(pede, 'a', 'operacoes_mt5', OPS.slice(0, 3)); await grava(pede, 'a', 'conta_mt5', [CONTA]);
  const a = app(pede, { ops: [], lanc: [{ id: 'l', v: 10, d: '2026-12-22' }], ax: {}, del: {} });
  await a.api.ler(); assert.equal(a.S.ops.length, 0); assert.match(a.api.cartao(), /Trazer as 3/);
  a.toque('c1', 'novas'); await new Promise((r) => setTimeout(r, 60));
  assert.equal(a.S.ops.length, 0); assert.equal(a.S.ax.exness.c1, 'novas');
  await grava(pede, 'a', 'operacoes_mt5', [OPS[9]]); await grava(pede, 'a', 'conta_mt5', [{ ...CONTA, fila: 46 }]);
  await a.api.ler(); assert.deepEqual(a.S.ops.map((o) => o.id), [OPS[9].id]);
}));
test('se não gravar no aparelho, a nuvem continua pendente', () => bancada(async (pede) => {
  await grava(pede, 'a', 'operacoes_mt5', OPS.slice(0, 2)); await grava(pede, 'a', 'conta_mt5', [CONTA]);
  const a = app(pede, { ops: [], ax: {}, del: {} }); a.falha = 1; await a.api.ler();
  assert.equal((await (await pede('a', 'operacoes_mt5?importado=eq.false')).json()).length, 2);
  a.falha = 0; await a.api.ler(); assert.equal(a.S.ops.length, 2);
  assert.equal((await (await pede('a', 'operacoes_mt5?importado=eq.false')).json()).length, 0);
}));

test('v1722: o instalador escolhe um Python que o pacote do MetaTrader aceita', () => {
  const b = ler('bridge-mt5/INSTALAR_E_INICIAR.bat');
  assert.doesNotMatch(b, /pythoncore-3\*/, 'pegar o mais novo levou ao 3.15, sem pacote');
  assert.match(b, /in \(3\.14 3\.13 3\.12\)/);
  assert.ok(!/[^\r]\n/.test(b), 'com :procura, o .bat precisa de fim de linha do Windows');
});
