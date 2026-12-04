'use strict';
// v1065 — Etapa 3 (saída do Supabase), módulo check-morning-status: REST de
// `atalhos_tokens` (leitura pelo hash do token e PATCH de `usado_em`) atendido
// pelo D1 HISTORICO do diario-radar. Leituras de `estado_diario`/`diario`
// seguem no Supabase (fora de escopo, sem equivalência comprovada no D1).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const mod = () => import('../cloudflare/diario-radar/atalhos-d1-v1065.mjs');
const locais = () => import('../cloudflare/diario-radar/funcoes-locais-v1062.mjs');
const SB = 'https://vdzwydizostutukppcsj.supabase.co';
const HDR = { apikey: 'chave-teste', Authorization: 'Bearer chave-teste', 'Content-Type': 'application/json' };
const HASH_A = 'a'.repeat(64), HASH_B = 'b'.repeat(64), HASH_C = 'c'.repeat(64), HASH_X = 'f'.repeat(64);
const UID_A = '11111111-1111-4111-8111-111111111111', UID_B = '22222222-2222-4222-8222-222222222222';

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

/** Supabase falso (fetch nativo): guarda atalhos_tokens e registra as chamadas. */
function supabaseFalso() {
  const estado = { tokens: new Map(), chamadas: [] };
  const fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const u = new URL(url), metodo = String(init?.method || 'GET').toUpperCase();
    estado.chamadas.push({ metodo, url });
    const p = u.pathname;
    if (p === '/rest/v1/atalhos_tokens' && metodo === 'GET') {
      let linhas = [...estado.tokens.values()];
      for (const col of ['user_id', 'token_hash', 'criado_em', 'usado_em']) {
        const f = u.searchParams.get(col);
        if (f && f.startsWith('eq.')) linhas = linhas.filter((l) => String(l[col]) === f.slice(3));
      }
      const ordem = u.searchParams.get('order');
      if (ordem) { const [col, dir] = ordem.split('.'); linhas.sort((x, y) => String(x[col]).localeCompare(String(y[col])) * (dir === 'desc' ? -1 : 1)); }
      const offset = Number(u.searchParams.get('offset') || 0);
      const limite = u.searchParams.has('limit') ? Number(u.searchParams.get('limit')) : linhas.length;
      linhas = linhas.slice(offset, offset + limite);
      const sel = u.searchParams.get('select');
      if (sel && sel !== '*') { const cols = sel.split(','); linhas = linhas.map((l) => Object.fromEntries(cols.map((c) => [c, l[c]]))); }
      return Response.json(linhas);
    }
    if (p === '/rest/v1/atalhos_tokens' && metodo === 'PATCH') {
      const f = u.searchParams.get('user_id') || '';
      const linha = f.startsWith('eq.') ? estado.tokens.get(f.slice(3)) : null;
      if (linha) Object.assign(linha, JSON.parse(init.body));
      return new Response(null, { status: 204 });
    }
    if (p === '/rest/v1/estado_diario') return Response.json([{ emotional_state: 'focado', pre_concluido_em: '2026-12-04T11:00:00Z' }]);
    return Response.json([]);
  };
  return { estado, fetch };
}

const TOKEN = (uid, hash, usado = null) => ({ user_id: uid, token_hash: hash, criado_em: '2026-11-13T00:00:00Z', usado_em: usado });
function cenario() {
  const db = d1Falso(), sb = supabaseFalso();
  sb.estado.tokens.set(UID_A, TOKEN(UID_A, HASH_A));
  sb.estado.tokens.set(UID_B, TOKEN(UID_B, HASH_B, '2026-12-03T11:40:00Z'));
  return { db, sb };
}
const get = (url) => ({ method: 'GET', headers: HDR });
const BUSCA = (hash) => SB + '/rest/v1/atalhos_tokens?select=user_id&token_hash=eq.' + hash;
const buscasSemeadura = (sb) => sb.estado.chamadas.filter((c) => c.metodo === 'GET' && c.url.includes('order=user_id.asc')).length;

test('v1065: semeadura única copia atalhos_tokens e a leitura por hash vem do D1', async () => {
  const { atenderAtalhosV1065 } = await mod();
  const { db, sb } = cenario();
  const r = await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db, nativo: sb.fetch });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), [{ user_id: UID_A }], 'só a coluna do select, como o PostgREST');
  assert.equal(buscasSemeadura(sb), 1);
  const gravados = db._sqlite.prepare('SELECT user_id, token_hash FROM atalhos_tokens_v1065 ORDER BY user_id').all();
  assert.deepEqual(gravados.map((x) => x.user_id), [UID_A, UID_B], 'semeadura copiou a tabela inteira');
  const r2 = await atenderAtalhosV1065(BUSCA(HASH_B), get(), { db, nativo: sb.fetch });
  assert.deepEqual(await r2.json(), [{ user_id: UID_B }]);
  assert.equal(buscasSemeadura(sb), 1, 'segunda chamada não semeia de novo');
  assert.equal(sb.estado.chamadas.filter((c) => c.metodo === 'GET').length, 1, 'leituras seguintes não tocam o Supabase');
});

test('v1065: hash desconhecido devolve vazio; sem filtro de hash/usuário não é atendido', async () => {
  const { atenderAtalhosV1065 } = await mod();
  const { db, sb } = cenario();
  await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db, nativo: sb.fetch }); // semeadura
  const r = await atenderAtalhosV1065(BUSCA(HASH_X), get(), { db, nativo: sb.fetch });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), [], 'hash que não existe em nenhum dos dois → vazio (a função responde 401)');
  assert.equal(await atenderAtalhosV1065(SB + '/rest/v1/atalhos_tokens?select=user_id', get(), { db, nativo: sb.fetch }), null, 'varredura sem filtro não é atendida');
  assert.equal(await atenderAtalhosV1065(SB + '/rest/v1/atalhos_tokens?select=user_id&usado_em=eq.2026-12-03', get(), { db, nativo: sb.fetch }), null, 'filtro fora de hash/usuário não é atendido');
  assert.equal(await atenderAtalhosV1065(SB + '/rest/v1/estado_diario?select=emotional_state&user_id=eq.' + UID_A, get(), { db, nativo: sb.fetch }), null, 'estado_diario não é deste módulo');
});

test('v1065: token trocado pelo app depois da semeadura é aprendido do Supabase uma única vez', async () => {
  const { atenderAtalhosV1065 } = await mod();
  const { db, sb } = cenario();
  await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db, nativo: sb.fetch }); // semeadura
  sb.estado.tokens.set(UID_A, TOKEN(UID_A, HASH_C)); // RPC atalhos_gerar_token trocou o hash no Supabase
  const antes = sb.estado.chamadas.filter((c) => c.metodo === 'GET').length;
  const r = await atenderAtalhosV1065(BUSCA(HASH_C), get(), { db, nativo: sb.fetch });
  assert.deepEqual(await r.json(), [{ user_id: UID_A }], 'hash novo responde mesmo sem estar no D1');
  const linha = db._sqlite.prepare('SELECT token_hash FROM atalhos_tokens_v1065 WHERE user_id = ?').get(UID_A);
  assert.equal(linha.token_hash, HASH_C, 'linha aprendida ficou gravada no D1');
  const r2 = await atenderAtalhosV1065(BUSCA(HASH_C), get(), { db, nativo: sb.fetch });
  assert.deepEqual(await r2.json(), [{ user_id: UID_A }]);
  const conferencias = sb.estado.chamadas.filter((c) => c.metodo === 'GET').length - antes;
  assert.equal(conferencias, 1, 'só a primeira leitura do hash novo conferiu no Supabase');
  const velho = await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db, nativo: sb.fetch });
  assert.deepEqual(await velho.json(), [], 'hash antigo não autentica mais');
});

test('v1065: PATCH de usado_em grava no D1 e espelha no Supabase; fora do mapa devolve null', async () => {
  const { atenderAtalhosV1065 } = await mod();
  const { db, sb } = cenario();
  await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db, nativo: sb.fetch }); // semeadura
  const patch = (url, corpo, prefer) => atenderAtalhosV1065(url,
    { method: 'PATCH', headers: { ...HDR, Prefer: prefer || 'return=minimal' }, body: JSON.stringify(corpo) }, { db, nativo: sb.fetch });
  const url = SB + '/rest/v1/atalhos_tokens?user_id=eq.' + UID_A;
  const r = await patch(url, { usado_em: '2026-12-04T11:40:00Z' });
  assert.equal(r.status, 204);
  assert.equal(await r.text(), '');
  assert.equal(db._sqlite.prepare('SELECT usado_em FROM atalhos_tokens_v1065 WHERE user_id = ?').get(UID_A).usado_em, '2026-12-04T11:40:00Z');
  assert.equal(sb.estado.tokens.get(UID_A).usado_em, '2026-12-04T11:40:00Z', 'espelho manteve o Supabase igual');
  assert.equal(sb.estado.chamadas.filter((c) => c.metodo === 'PATCH').length, 1, 'um único espelho');
  assert.equal(await patch(url, { usado_em: '2026-12-04T11:41:00Z', token_hash: HASH_X }), null, 'PATCH com outra coluna não é atendido');
  assert.equal(await patch(SB + '/rest/v1/atalhos_tokens', { usado_em: '2026-12-04T11:41:00Z' }), null, 'PATCH sem filtro de usuário não é atendido');
  assert.equal(await atenderAtalhosV1065(url, { method: 'POST', headers: HDR, body: JSON.stringify(TOKEN(UID_A, HASH_X)) }, { db, nativo: sb.fetch }), null, 'criação de token segue na RPC do Supabase');
  assert.equal(db._sqlite.prepare('SELECT usado_em FROM atalhos_tokens_v1065 WHERE user_id = ?').get(UID_A).usado_em, '2026-12-04T11:40:00Z', 'nada mudou após as recusas');
});

test('v1065: D1 quebrado na preparação devolve null e o caminho antigo segue intacto', async () => {
  const { atenderAtalhosV1065 } = await mod();
  const { sb } = cenario();
  const quebrado = { prepare() { throw new Error('D1 fora do ar'); } };
  assert.equal(await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db: quebrado, nativo: sb.fetch }), null);
  assert.equal(await atenderAtalhosV1065(SB + '/rest/v1/atalhos_tokens?user_id=eq.' + UID_A,
    { method: 'PATCH', headers: HDR, body: JSON.stringify({ usado_em: '2026-12-04T11:40:00Z' }) }, { db: quebrado, nativo: sb.fetch }), null);
  assert.equal(await atenderAtalhosV1065(BUSCA(HASH_A), get(), { db: null, nativo: sb.fetch }), null, 'sem binding também cai no caminho antigo');
});

test('v1065: no fetch interceptado, só atalhos_tokens muda de caminho', async () => {
  const { criarFetchV1062 } = await locais();
  const { db, sb } = cenario();
  const lig = { publico: null, self: null, segredo: '', historico: db };
  const f = criarFetchV1062(sb.fetch, () => lig);
  const r = await f(BUSCA(HASH_B), get());
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), [{ user_id: UID_B }], 'leitura do token atendida pelo D1');
  const ed = await f(SB + '/rest/v1/estado_diario?select=emotional_state,pre_concluido_em&user_id=eq.' + UID_B + '&dia=eq.2026-12-04', get());
  assert.deepEqual(await ed.json(), [{ emotional_state: 'focado', pre_concluido_em: '2026-12-04T11:00:00Z' }], 'estado_diario continua no Supabase');
  const di = await f(SB + '/rest/v1/diario?select=dia:data->days->2026-12-04&user_id=eq.' + UID_B, get());
  assert.deepEqual(await di.json(), [], 'diario continua no Supabase');
  const patch = await f(SB + '/rest/v1/atalhos_tokens?user_id=eq.' + UID_B,
    { method: 'PATCH', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify({ usado_em: '2026-12-04T11:40:00Z' }) });
  assert.equal(patch.status, 204);
  assert.equal(db._sqlite.prepare('SELECT usado_em FROM atalhos_tokens_v1065 WHERE user_id = ?').get(UID_B).usado_em, '2026-12-04T11:40:00Z');
});

test('v1065: guardas estáticas — nada destrutivo, sem service_role, sem log, desvio ligado no fetch', () => {
  const fonte = fs.readFileSync('cloudflare/diario-radar/atalhos-d1-v1065.mjs', 'utf8');
  assert.match(fonte, /CREATE TABLE IF NOT EXISTS/);
  assert.doesNotMatch(fonte, /DROP\s+TABLE|TRUNCATE/i);
  assert.doesNotMatch(fonte, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(fonte, /console\./, 'nenhum log (o hash do token não pode vazar)');
  const locaisFonte = fs.readFileSync('cloudflare/diario-radar/funcoes-locais-v1062.mjs', 'utf8');
  assert.match(locaisFonte, /atalhos-d1-v1065\.mjs/);
  assert.match(locaisFonte, /atenderAtalhosV1065\(input, init, \{ db: historico, nativo \}\)/);
  assert.match(locaisFonte, /atenderInsidersV1064\(input, init, \{ db: historico, nativo \}\)/, 'desvio do insiders intacto');
});
