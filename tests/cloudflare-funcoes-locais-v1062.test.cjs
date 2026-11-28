'use strict';
// v1062/v1063 (Fase D): as Edge Functions que sobravam rodam no Worker diario-radar, sem reserva no Supabase.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const locais = () => import('../cloudflare/diario-radar/funcoes-locais-v1062.mjs');
const agenda = () => import('../cloudflare/diario-radar/agenda-v932.mjs');
const SB = 'https://vdzwydizostutukppcsj.supabase.co';
const CF = 'https://diario-trader.lucianosilva43567.workers.dev';
const SELF_OK = { fetch: async () => new Response('{}', { status: 200 }) };

test('v1063: todas as rotinas do agendador e as funções do app rodam aqui', async () => {
  const { rodaLocalV1062, FUNCOES_LOCAIS_V1062, FUNCOES_PUBLICAS_V1063 } = await locais();
  assert.deepEqual([...FUNCOES_LOCAIS_V1062].sort(), ['analise', 'aulas-visuais', 'aulas-voz', 'check-morning-status', 'email-semana',
    'insiders', 'movimentos', 'notificar', 'resumo', 'rotina-cron']);
  assert.deepEqual([...FUNCOES_PUBLICAS_V1063].sort(), ['aulas-visuais', 'aulas-voz', 'check-morning-status', 'notificar']);
  const { JOBS_V932 } = await agenda();
  for (const j of JOBS_V932) if (j.fn) assert.equal(rodaLocalV1062(j.fn, { SELF: SELF_OK }), true, j.name + ' → ' + j.fn);
  assert.equal(rodaLocalV1062('notificar', {}), false);
  assert.equal(rodaLocalV1062('notificar', { SELF: SELF_OK, FUNCOES_LOCAIS_V1062: '0' }), false);
});

test('v1062: mercados/agenda/ADRs das rotinas vêm do cache público da Cloudflare', async () => {
  const { rotaPublicaV1062 } = await locais();
  const post = (b) => ({ method: 'POST', body: JSON.stringify(b) });
  assert.equal(rotaPublicaV1062(SB + '/functions/v1/macro', post({})), CF + '/v1/macro?');
  assert.equal(rotaPublicaV1062(SB + '/functions/v1/macro', post({ modo: 'agenda', semana: 0 })), CF + '/v1/macro?modo=agenda&semana=0');
  assert.match(rotaPublicaV1062(SB + '/functions/v1/adrs', post({ symbols: ['ewz', 'PBR', 'x<y'] })), /\/v1\/adrs\?s=EWZ%2CPBR%2CXY$/);
  assert.equal(rotaPublicaV1062(SB + '/functions/v1/analise', post({})), null);
  assert.equal(rotaPublicaV1062('https://evil.example/functions/v1/macro', post({})), null);
  assert.equal(rotaPublicaV1062(SB + '/functions/v1/macro', { method: 'GET' }), null);
});

test('v1063: chamadas entre funções ficam na Cloudflare; tabelas e Auth seguem no Supabase', async () => {
  const { criarFetchV1062 } = await locais();
  const pub = [], self = [], nativas = [];
  const lig = { publico: { fetch: async (u) => { pub.push(String(u)); return String(u).includes('/v1/macro') ? new Response('{}', { status: 502 }) : Response.json({ ok: 1 }); } },
    self: { fetch: async (u, i) => { self.push([String(u), new Headers(i.headers).get('x-cron-secret')]); return new Response('{}'); } }, segredo: 'c'.repeat(32) };
  const f = criarFetchV1062(async (u) => { nativas.push(String(u)); return new Response('[]'); }, () => lig);
  await f(CF + '/v1/noticias', { method: 'GET' });
  await f(SB + '/functions/v1/adrs', { method: 'POST', body: JSON.stringify({ symbols: ['EWZ'] }) });
  const macro = await f(SB + '/functions/v1/macro', { method: 'POST', body: '{}' });
  await f(SB + '/functions/v1/analise', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
  await f(SB + '/functions/v1/logos', { method: 'POST', body: '{}' });
  const fora = await f(SB + '/functions/v1/daily-panorama', { method: 'POST', body: '{}' });
  await f(SB + '/rest/v1/push_subs', { method: 'GET' });
  assert.equal(macro.status, 502, 'falha da Cloudflare não cai no Supabase');
  assert.equal(fora.status, 503);
  assert.deepEqual(pub, [CF + '/v1/noticias', CF + '/v1/adrs?s=EWZ', CF + '/v1/macro?', CF + '/v1/fn/logos']);
  assert.deepEqual(self, [['https://diario-radar.interno/v1/fn-local/analise', 'c'.repeat(32)]]);
  assert.deepEqual(nativas, [SB + '/rest/v1/push_subs']);
});

test('v1062: rota interna exige o segredo do agendador e as chaves', async () => {
  const { funcaoLocalV1062 } = await locais();
  const req = (nome, seg) => new Request('https://diario-radar.interno/v1/fn-local/' + nome, { method: 'POST', headers: seg ? { 'x-cron-secret': seg } : {}, body: '{}' });
  const env = { CRON_SECRET: 'c'.repeat(32), SUPABASE_SERVICE_ROLE_KEY: 's'.repeat(48) };
  const op = { semVault: true, segredo: async () => null };
  assert.equal(await funcaoLocalV1062(new Request('https://x/v1/outra', { method: 'POST' }), env, null, op), null);
  assert.equal((await funcaoLocalV1062(req('notificar'), env, null, op)).status, 401);
  assert.equal((await funcaoLocalV1062(req('notificar', 'c'.repeat(31) + 'd'), env, null, op)).status, 401);
  assert.equal((await funcaoLocalV1062(req('daily-panorama', env.CRON_SECRET), env, null, op)).status, 404);
  const r = await funcaoLocalV1062(req('notificar', env.CRON_SECRET), env, null, op);
  assert.equal(r.status, 503, 'sem VAPID no Worker nem no D1');
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
});

test('v1063: rota pública só expõe as funções do app, com CORS da origem do app', async () => {
  const { funcaoPublicaV1063 } = await locais();
  const env = { ALLOWED_ORIGINS: 'https://meudiariotrade.github.io' };
  const op = { semVault: true, segredo: async () => null };
  const r1 = await funcaoPublicaV1063(new Request('https://r/v1/fn/rotina-cron', { method: 'POST', headers: { Origin: 'https://meudiariotrade.github.io' } }), env, null, op);
  assert.equal(r1.status, 404);
  assert.equal(r1.headers.get('Access-Control-Allow-Origin'), 'https://meudiariotrade.github.io');
  const r2 = await funcaoPublicaV1063(new Request('https://r/v1/fn/notificar', { method: 'POST', headers: { Origin: 'https://evil.example' } }), env, null, op);
  assert.equal(r2.status, 503, 'sem chave de serviço não roda');
  assert.equal(r2.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(await funcaoPublicaV1063(new Request('https://r/v1/outra'), env, null, op), null);
});

test('v1062: VAPID vem do D1 quando não está nas variáveis do Worker', async () => {
  const { leitorV1062 } = await locais();
  const pedidos = [];
  const ler = await leitorV1062({ CRON_SECRET: 'x' }, { semVault: true, segredo: async (n) => { pedidos.push(n); return 'valor-' + n; } });
  assert.equal(ler('VAPID_PUBLIC'), 'valor-diario_vapid_public');
  assert.equal(ler('VAPID_PRIVATE'), 'valor-diario_vapid_private');
  assert.equal(ler('SUPABASE_URL'), SB);
  assert.equal(ler('CRON_SECRET'), 'x');
  assert.deepEqual(pedidos.sort(), ['diario_vapid_private', 'diario_vapid_public', 'diario_vapid_subject']);
});

function envAgenda(self) {
  const locked = new Set();
  return { AGENDA_CUTOVER_ENABLED: '1', SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 's'.repeat(48), CRON_SECRET: 'c'.repeat(32), SELF: self,
    HISTORICO: { prepare(sql) { let a = []; return { bind(...v) { a = v; return this; }, async run() { if (sql.startsWith('INSERT')) { const k = a.join(':'); if (locked.has(k)) return { meta: { changes: 0 } }; locked.add(k); } return { meta: { changes: 1 } }; } }; } } };
}
const SABADO_0905 = Date.parse('2026-11-28T09:05:00Z'); // só notificar-leve-v724

test('v1062: agenda usa a Cloudflare e não chama o Supabase', async () => {
  const { runAgendaV932, jobsAtV932 } = await agenda();
  assert.deepEqual(jobsAtV932(SABADO_0905).map((j) => j.fn), ['notificar']);
  const internas = [];
  const env = envAgenda({ fetch: async (url, init) => { internas.push({ url, init }); return new Response('{"ok":true}', { status: 200 }); } });
  const old = global.fetch; let externas = 0; global.fetch = async () => { externas++; return new Response(null, { status: 204 }); };
  try {
    const r = await runAgendaV932({ cron: '* * * * *', scheduledTime: SABADO_0905 }, env);
    assert.deepEqual(r.results.map((x) => x.state), ['ok']);
    assert.equal(externas, 0, 'nenhuma chamada ao Supabase');
    assert.equal(internas[0].url, 'https://diario-radar.interno/v1/fn-local/notificar');
    assert.equal(internas[0].init.headers['x-cron-secret'], env.CRON_SECRET);
    assert.deepEqual(JSON.parse(internas[0].init.body), { acao: 'tick_leve' });
  } finally { global.fetch = old; }
});

test('v1063: se a Cloudflare falhar, a rodada falha (sem reserva no Supabase) e fica registrada', async () => {
  const { runAgendaV932 } = await agenda();
  for (const self of [{ fetch: async () => new Response('{}', { status: 503 }) }, { fetch: async () => { throw new Error('rede'); } }]) {
    const env = envAgenda(self);
    const old = global.fetch; let externas = 0; global.fetch = async () => { externas++; return new Response(null, { status: 200 }); };
    try {
      await assert.rejects(() => runAgendaV932({ cron: '* * * * *', scheduledTime: SABADO_0905 }, env), /falharam/);
      assert.equal(externas, 0, 'nada vai ao Supabase');
    } finally { global.fetch = old; }
  }
});

test('v1063: wrangler troca os pacotes npm: e liga os Workers', () => {
  const conf = JSON.parse(fs.readFileSync('cloudflare/diario-radar/wrangler.jsonc', 'utf8'));
  assert.equal(conf.alias['npm:web-push@3.6.7'], './webpush-v1062.mjs');
  assert.equal(conf.alias['npm:@supabase/supabase-js@2'], '@supabase/supabase-js');
  assert.equal(conf.alias['npm:@supabase/supabase-js@2.95.0'], '@supabase/supabase-js');
  assert.equal(conf.alias['npm:fflate@0.8.2'], 'fflate');
  assert.ok(conf.services.some((s) => s.binding === 'NOTICIAS' && s.service === 'diario-trader'));
  assert.ok(conf.services.some((s) => s.binding === 'SELF' && s.service === 'diario-radar'));
  const prod = fs.readFileSync('cloudflare/diario-radar/producao-v892.mjs', 'utf8');
  assert.match(prod, /funcaoLocalV1062\(request,env,ctx\)/);
  assert.match(prod, /funcaoPublicaV1063\(request,env,ctx\)/);
});
