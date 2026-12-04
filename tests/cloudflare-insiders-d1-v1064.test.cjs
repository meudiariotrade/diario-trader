'use strict';
// v1064 — Etapa 3 (saída do Supabase), módulo insiders: REST de `insiders` e das
// chaves `ins:`/`insupd:` de `push_log` atendido pelo D1 HISTORICO do diario-radar.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const mod = () => import('../cloudflare/diario-radar/insiders-d1-v1064.mjs');
const locais = () => import('../cloudflare/diario-radar/funcoes-locais-v1062.mjs');
const SB = 'https://vdzwydizostutukppcsj.supabase.co';
const HDR = { apikey: 'chave-teste', Authorization: 'Bearer chave-teste', 'Content-Type': 'application/json' };

/** D1 falso com SQL de verdade (node:sqlite): prepare/bind/run/all/first/batch. */
function d1Falso() {
  const { DatabaseSync } = require('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  const preparar = (sql) => {
    const stmt = (valores) => ({
      bind(...v) { return stmt(v); },
      async run() { const r = sqlite.prepare(sql).run(...valores); return { meta: { changes: Number(r.changes) } }; },
      async all() { return { results: sqlite.prepare(sql).all(...valores) }; },
      async first() { const r = sqlite.prepare(sql).get(...valores); return r === undefined ? null : r; },
    });
    return stmt([]);
  };
  return {
    prepare: preparar,
    async batch(stmts) { const out = []; for (const s of stmts) out.push(await s.run()); return out; },
    _sqlite: sqlite,
  };
}

/** Supabase falso (fetch nativo): guarda insiders/push_log e registra as chamadas. */
function supabaseFalso() {
  const chaveIns = (l) => [l.empresa, l.mes, l.cargo].join('|');
  const estado = { insiders: new Map(), pushLog: new Map(), chamadas: [] };
  const fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const u = new URL(url), metodo = String(init?.method || 'GET').toUpperCase();
    estado.chamadas.push({ metodo, url });
    const p = u.pathname;
    if (p === '/rest/v1/insiders' && metodo === 'GET') {
      const linhas = [...estado.insiders.values()];
      const offset = Number(u.searchParams.get('offset') || 0), limite = Number(u.searchParams.get('limit') || linhas.length);
      return Response.json(linhas.slice(offset, offset + limite));
    }
    if (p === '/rest/v1/insiders' && metodo === 'POST') {
      const j = JSON.parse(init.body);
      for (const l of (Array.isArray(j) ? j : [j])) estado.insiders.set(chaveIns(l), l);
      return new Response(null, { status: 201 });
    }
    if (p === '/rest/v1/push_log' && metodo === 'GET') {
      const f = u.searchParams.get('chave') || '';
      let linhas = [...estado.pushLog.values()];
      if (f.startsWith('like.')) { const pre = f.slice(5).replace(/\*$/, ''); linhas = linhas.filter((l) => l.chave.startsWith(pre)); }
      else if (f.startsWith('eq.')) linhas = linhas.filter((l) => l.chave === f.slice(3));
      return Response.json(linhas);
    }
    if (p === '/rest/v1/push_log' && metodo === 'POST') {
      const j = JSON.parse(init.body);
      for (const l of (Array.isArray(j) ? j : [j])) estado.pushLog.set(l.chave, l);
      return new Response(null, { status: 201 });
    }
    if (p === '/rest/v1/push_log' && metodo === 'DELETE') {
      const f = u.searchParams.get('chave') || '';
      if (f.startsWith('eq.')) estado.pushLog.delete(f.slice(3));
      return new Response(null, { status: 204 });
    }
    return Response.json([]);
  };
  return { estado, fetch, chaveIns };
}

const LINHA = (empresa, mes, compras) => ({ empresa, cnpj: '00.000.000/0001-00', mes, cargo: 'DIRETORIA', tickers: 'PETR4', compras, vendas: 0, liquido: compras });
const LISTA = SB + '/rest/v1/insiders?select=empresa,tickers,mes,cargo,compras,vendas,liquido&order=mes.desc&limit=400';

function cenario() {
  const db = d1Falso(), sb = supabaseFalso();
  sb.estado.insiders.set('A|2026-10|DIRETORIA', LINHA('A', '2026-10', 10));
  sb.estado.insiders.set('A|2026-11|DIRETORIA', LINHA('A', '2026-11', 20));
  sb.estado.insiders.set('B|2026-12|CONSELHO', { ...LINHA('B', '2026-12', 30), cargo: 'CONSELHO' });
  sb.estado.pushLog.set('ins:1:A:2026-11', { chave: 'ins:1:A:2026-11', em: '2026-12-01T00:00:00Z' });
  sb.estado.pushLog.set('insupd:2026-12-04', { chave: 'insupd:2026-12-04', em: '2026-12-04T00:00:00Z' });
  sb.estado.pushLog.set('mov:99', { chave: 'mov:99', em: '2026-12-04T00:00:00Z' });
  return { db, sb };
}
const get = (url) => ({ method: 'GET', headers: HDR });

test('v1064: semeadura única copia insiders e só os prefixos próprios de push_log', async () => {
  const { atenderInsidersV1064 } = await mod();
  const { db, sb } = cenario();
  const r = await atenderInsidersV1064(LISTA, get(), { db, nativo: sb.fetch });
  assert.equal(r.status, 200);
  const linhas = await r.json();
  assert.deepEqual(linhas.map((l) => l.mes), ['2026-12', '2026-11', '2026-10'], 'lista vem do D1, ordenada');
  const logs = db._sqlite.prepare('SELECT chave FROM push_log_v1064 ORDER BY chave').all().map((x) => x.chave);
  assert.deepEqual(logs, ['ins:1:A:2026-11', 'insupd:2026-12-04'], 'chaves de outras funções não são copiadas');
  const buscasInsiders = () => sb.estado.chamadas.filter((c) => c.metodo === 'GET' && c.url.includes('/rest/v1/insiders')).length;
  assert.equal(buscasInsiders(), 1);
  const r2 = await atenderInsidersV1064(LISTA, get(), { db, nativo: sb.fetch });
  assert.equal(r2.status, 200);
  assert.equal(buscasInsiders(), 1, 'segunda chamada não semeia de novo');
  const rl = await atenderInsidersV1064(SB + '/rest/v1/push_log?select=chave&chave=eq.' + encodeURIComponent('insupd:2026-12-04'), get(), { db, nativo: sb.fetch });
  assert.deepEqual((await rl.json()).map((x) => x.chave), ['insupd:2026-12-04']);
});

test('v1064: upsert de insiders faz merge pela chave natural e espelha no Supabase', async () => {
  const { atenderInsidersV1064 } = await mod();
  const { db, sb } = cenario();
  await atenderInsidersV1064(LISTA, get(), { db, nativo: sb.fetch }); // dispara a semeadura
  const corpo = JSON.stringify([LINHA('A', '2026-11', 55), LINHA('C', '2026-12', 5)]);
  const r = await atenderInsidersV1064(SB + '/rest/v1/insiders?on_conflict=empresa,mes,cargo',
    { method: 'POST', headers: { ...HDR, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: corpo }, { db, nativo: sb.fetch });
  assert.equal(r.status, 201);
  assert.equal(await r.text(), '');
  const linhas = await (await atenderInsidersV1064(LISTA, get(), { db, nativo: sb.fetch })).json();
  assert.equal(linhas.length, 4, 'merge não duplica a linha existente');
  assert.equal(linhas.find((l) => l.empresa === 'A' && l.mes === '2026-11').compras, 55);
  assert.equal(sb.estado.insiders.get('A|2026-11|DIRETORIA').compras, 55, 'espelho manteve o Supabase igual');
  assert.equal(sb.estado.insiders.get('C|2026-12|DIRETORIA').compras, 5);
  assert.equal(sb.estado.chamadas.filter((c) => c.metodo === 'POST' && c.url.includes('/rest/v1/insiders')).length, 1, 'um único espelho');
});

test('v1064: push_log só atende os prefixos próprios; os demais seguem no caminho antigo', async () => {
  const { atenderInsidersV1064 } = await mod();
  const { db, sb } = cenario();
  await atenderInsidersV1064(LISTA, get(), { db, nativo: sb.fetch });
  const post = (chave) => atenderInsidersV1064(SB + '/rest/v1/push_log',
    { method: 'POST', headers: { ...HDR, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ chave, em: '2026-12-04T01:00:00Z' }) }, { db, nativo: sb.fetch });
  assert.equal((await post('ins:7:PETR4')).status, 201);
  assert.ok(sb.estado.pushLog.has('ins:7:PETR4'), 'escrita própria também espelhada');
  assert.equal(await post('mov:123'), null, 'chave de outra função não é atendida aqui');
  assert.ok(!sb.estado.pushLog.has('mov:123'), 'e o módulo não chama o Supabase por ela');
  assert.equal(db._sqlite.prepare("SELECT COUNT(*) AS n FROM push_log_v1064 WHERE chave = 'mov:123'").get().n, 0);
  const del = (chave) => atenderInsidersV1064(SB + '/rest/v1/push_log?chave=eq.' + encodeURIComponent(chave), { method: 'DELETE', headers: HDR }, { db, nativo: sb.fetch });
  assert.equal((await del('ins:7:PETR4')).status, 204);
  assert.ok(!sb.estado.pushLog.has('ins:7:PETR4'), 'delete espelhado');
  assert.equal(db._sqlite.prepare("SELECT COUNT(*) AS n FROM push_log_v1064 WHERE chave = 'ins:7:PETR4'").get().n, 0);
  assert.equal(await del('mov:99'), null, 'delete de outra função segue no caminho antigo');
  assert.ok(sb.estado.pushLog.has('mov:99'));
});

test('v1064: D1 quebrado na preparação devolve null e o caminho antigo segue intacto', async () => {
  const { atenderInsidersV1064 } = await mod();
  const { sb } = cenario();
  const quebrado = { prepare() { throw new Error('D1 fora do ar'); } };
  assert.equal(await atenderInsidersV1064(LISTA, get(), { db: quebrado, nativo: sb.fetch }), null);
  assert.equal(await atenderInsidersV1064(SB + '/rest/v1/insiders?on_conflict=empresa,mes,cargo',
    { method: 'POST', headers: HDR, body: JSON.stringify([LINHA('A', '2026-11', 1)]) }, { db: quebrado, nativo: sb.fetch }), null);
  assert.equal(await atenderInsidersV1064(LISTA, get(), { db: null, nativo: sb.fetch }), null, 'sem binding também cai no caminho antigo');
});

test('v1064: no fetch interceptado, só insiders e push_log próprio mudam de caminho', async () => {
  const { criarFetchV1062 } = await locais();
  const { db, sb } = cenario();
  const lig = { publico: null, self: null, segredo: '', historico: db };
  const f = criarFetchV1062(sb.fetch, () => lig);
  const lista = await f(LISTA, get());
  assert.equal(lista.status, 200);
  assert.equal((await lista.json()).length, 3, 'lista atendida pelo D1');
  const subs = await f(SB + '/rest/v1/push_subs?select=id', get());
  assert.deepEqual(await subs.json(), [], 'push_subs continua no Supabase');
  const outra = await f(SB + '/rest/v1/push_log?select=chave&chave=eq.' + encodeURIComponent('mov:99'), get());
  assert.deepEqual((await outra.json()).map((x) => x.chave), ['mov:99'], 'push_log de outra função continua no Supabase');
  const logs = db._sqlite.prepare('SELECT chave FROM push_log_v1064').all().map((x) => x.chave);
  assert.ok(!logs.includes('mov:99'));
});

test('v1064: guardas estáticas — nada destrutivo, sem service_role, desvio ligado no fetch', () => {
  const fonte = fs.readFileSync('cloudflare/diario-radar/insiders-d1-v1064.mjs', 'utf8');
  assert.match(fonte, /CREATE TABLE IF NOT EXISTS/);
  assert.doesNotMatch(fonte, /DROP\s+TABLE|TRUNCATE/i);
  assert.doesNotMatch(fonte, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(fonte, /insupd:/);
  const locaisFonte = fs.readFileSync('cloudflare/diario-radar/funcoes-locais-v1062.mjs', 'utf8');
  assert.match(locaisFonte, /insiders-d1-v1064\.mjs/);
  assert.match(locaisFonte, /atenderInsidersV1064\(input, init, \{ db: historico, nativo \}\)/);
  assert.match(locaisFonte, /historicoBinding = env\?\.HISTORICO/);
});
