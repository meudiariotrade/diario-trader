'use strict';
// v1485 — Consolidação de segurança: Telegram só com a sessão do dono, chave da Finnhub só para o dono,
// limites por conta na voz e na pesquisa web, dados privados fora das IAs gratuitas, voto do "Dado saiu".
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const raiz = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const imp = (f) => import(path.join(raiz, f));

const ORIGEM = 'https://vdzwydizostutukppcsj.supabase.co';
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Sessão ES256 assinada por uma chave de teste, publicada via SUPABASE_PUBLIC_JWKS (sem rede). */
async function sessaoDeTeste(claimsExtra = {}) {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);
  const kid = 'teste-v1485';
  const env = {
    SUPABASE_URL: ORIGEM,
    SUPABASE_PUBLIC_JWKS: JSON.stringify({ keys: [{ ...jwk, kid, alg: 'ES256', use: 'sig', key_ops: ['verify'] }] }),
  };
  const agora = Math.floor(Date.now() / 1000);
  const claims = { iss: ORIGEM + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub: '11111111-2222-4333-8444-555555555555', exp: agora + 600, iat: agora, ...claimsExtra };
  const cab = b64u(JSON.stringify({ alg: 'ES256', kid, typ: 'JWT' }));
  const corpo = b64u(JSON.stringify(claims));
  const ass = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, par.privateKey, new TextEncoder().encode(cab + '.' + corpo));
  return { env, jwt: cab + '.' + corpo + '.' + b64u(ass), claims };
}
const E = (o, req, env, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

test('auth: verificarSessao devolve as claims e autenticarUsuario continua devolvendo só o sub', async () => {
  const { verificarSessao, autenticarUsuario } = await imp('cloudflare/diario-screeners/auth-jwks-v924.mjs');
  const s = await sessaoDeTeste({ email: 'alguem@exemplo.com' });
  const req = new Request('https://x.dev/', { headers: { Authorization: 'Bearer ' + s.jwt } });
  const c = await verificarSessao(s.env, req);
  assert.equal(c.sub, s.claims.sub);
  assert.equal(c.email, 'alguem@exemplo.com');
  assert.equal(await autenticarUsuario(s.env, req), s.claims.sub);
  // assinatura adulterada não passa
  const ruim = new Request('https://x.dev/', { headers: { Authorization: 'Bearer ' + s.jwt.slice(0, -4) + 'AAAA' } });
  assert.equal(await verificarSessao(s.env, ruim), null);
});

test('auth: papelDaSessao separa dono, outra conta e sem sessão', async () => {
  const { papelDaSessao, ehDonoClaims, DONO_EMAIL_SHA256 } = await imp('cloudflare/diario-screeners/auth-jwks-v924.mjs');
  assert.match(DONO_EMAIL_SHA256, /^[0-9a-f]{64}$/);
  const dono = await sessaoDeTeste({ email: 'Dono@Exemplo.com ' });
  const outro = await sessaoDeTeste({ email: 'outro@exemplo.com' });
  const envDono = { ...dono.env, DONO_EMAIL: 'dono@exemplo.com' };
  const r = (jwt) => new Request('https://x.dev/', { headers: jwt ? { Authorization: 'Bearer ' + jwt } : {} });
  assert.equal(await papelDaSessao(envDono, r(dono.jwt)), 'dono');
  assert.equal(await papelDaSessao({ ...outro.env, DONO_EMAIL: 'dono@exemplo.com' }, r(outro.jwt)), 'usuario');
  assert.equal(await papelDaSessao(envDono, r(null)), null);
  assert.equal(await ehDonoClaims({ DONO_UID: dono.claims.sub }, { sub: dono.claims.sub }), true, 'DONO_UID também identifica o dono');
  assert.equal(await ehDonoClaims({}, { sub: dono.claims.sub, email: 'qualquer@exemplo.com' }), false);
  assert.equal(await ehDonoClaims({}, { email: 'sem-sub@exemplo.com' }), false);
});

test('Telegram: POST sem sessão recebe 401 e nada é enviado; outra conta recebe 403', async () => {
  const { telegramRotaV1263, exigirDonoTelegram } = await imp('cloudflare/diario-noticias/telegram-v1263.mjs');
  const enviados = [];
  const orig = global.fetch;
  global.fetch = async (u) => { enviados.push(String(u)); return new Response('{"ok":true,"result":{"message_id":1}}'); };
  try {
    const env = { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '-100', SUPABASE_URL: ORIGEM };
    for (const rota of ['evento', 'foto', 'pdf', 'audio', 'watchlist', 'jornal/enviar']) {
      const req = new Request('https://x.dev/v1/telegram/' + rota, { method: 'POST', body: '{"tipo":"entrada","payload":{}}', headers: { 'Content-Type': 'application/json' } });
      const res = await telegramRotaV1263(req, env, E);
      assert.equal(res.status, 401, rota);
      assert.equal((await res.json()).erro, 'sessao_obrigatoria', rota);
    }
    assert.equal(enviados.length, 0, 'nenhuma chamada ao Telegram sem sessão');
    const req = new Request('https://x.dev/v1/telegram/evento', { method: 'POST', body: '{}' });
    assert.equal((await exigirDonoTelegram(req, env, E, async () => 'usuario')).status, 403);
    assert.equal(await exigirDonoTelegram(req, env, E, async () => 'dono'), null);
    assert.equal((await exigirDonoTelegram(req, env, E, async () => { throw new Error('jwks'); })).status, 401, 'falha na verificação nunca libera');
  } finally { global.fetch = orig; }
});

test('Telegram: dono passa pela trava; leituras e o Pulso (chave própria) seguem como antes', async () => {
  const { telegramRotaV1263 } = await imp('cloudflare/diario-noticias/telegram-v1263.mjs');
  const s = await sessaoDeTeste({ email: 'dono@exemplo.com' });
  const env = { ...s.env, DONO_EMAIL: 'dono@exemplo.com' }; // sem token do bot: a rota responde sem enviar
  const post = (rota) => new Request('https://x.dev/v1/telegram/' + rota, { method: 'POST', body: '{"tipo":"entrada","payload":{}}', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.jwt } });
  const r1 = await (await telegramRotaV1263(post('evento'), env, E)).json();
  assert.equal(r1.motivo, 'telegram_nao_configurado', 'o dono chega ao envio');
  const kv = { get: async () => null, put: async () => {} };
  const h = await telegramRotaV1263(new Request('https://x.dev/v1/telegram/jornal/historico'), { NEWS_CACHE: kv }, E);
  assert.equal(h.status, 200, 'histórico continua público para leitura');
  const p = await telegramRotaV1263(new Request('https://x.dev/v1/telegram/pulso/card', { method: 'POST', body: '{}' }), {}, E);
  assert.notEqual((await p.json()).erro, 'sessao_obrigatoria', 'o Pulso usa x-pulso-chave, não a sessão');
  const o = await telegramRotaV1263(new Request('https://x.dev/v1/telegram/evento', { method: 'OPTIONS', headers: { Origin: 'https://meudiariotrade.github.io' } }), { ALLOWED_ORIGIN: 'https://meudiariotrade.github.io' }, E);
  assert.match(o.headers.get('access-control-allow-headers'), /Authorization/);
});

test('app: envios ao Telegram levam o login do dono; leituras, Pulso e outros sites não', async () => {
  const chamadas = [];
  const w = { fetch: async (input, init) => { chamadas.push({ url: typeof input === 'string' ? input : input.url, h: new Headers(init?.headers || input?.headers) }); return new Response('{}'); }, location: { href: 'https://meudiariotrade.github.io/diario-trader/' } };
  const ctx = { window: w, URL, Request, Response, Headers, Set, location: w.location, SESS: { at: 'jwt-do-dono' } };
  vm.runInNewContext(`var SESS=this.SESS;` + ler('src/shared/funcoes-cloudflare-v1042.js'), ctx);
  const T = 'https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/';
  await w.fetch(T + 'foto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  await w.fetch(T + 'jornal/enviar', { method: 'POST', body: '{}' });
  await w.fetch(T + 'jornal/historico');
  await w.fetch(T + 'pulso/card', { method: 'POST', body: '{}' });
  await w.fetch('https://exemplo.com/v1/telegram/foto', { method: 'POST', body: '{}' });
  assert.equal(chamadas[0].h.get('authorization'), 'Bearer jwt-do-dono');
  assert.equal(chamadas[0].h.get('content-type'), 'application/json', 'mantém os cabeçalhos originais');
  assert.equal(chamadas[1].h.get('authorization'), 'Bearer jwt-do-dono');
  assert.equal(chamadas[2].h.get('authorization'), null);
  assert.equal(chamadas[3].h.get('authorization'), null);
  assert.equal(chamadas[4].h.get('authorization'), null, 'o login nunca vai para outro site');
});

test('finnhub-token: outra conta logada recebe token null (sem a chave); 401 sem login', async () => {
  const { funcaoV1042 } = await imp('cloudflare/diario-noticias/funcoes-v1042.mjs');
  const env = { ALLOWED_ORIGIN: 'https://meudiariotrade.github.io', SUPABASE_URL: 'https://abc123.supabase.co', SUPABASE_ANON_KEY: 'anon', FINNHUB_API_KEY: 'segredo-finnhub', DONO_EMAIL: 'dono@exemplo.com' };
  const req = () => new Request('https://worker.test/v1/fn/finnhub-token', { method: 'POST', body: '{}', headers: { Origin: 'https://meudiariotrade.github.io', 'Content-Type': 'application/json', Authorization: 'Bearer a.b.c' } });
  const orig = global.fetch;
  try {
    global.fetch = async () => new Response(JSON.stringify({ id: '11111111-2222-4333-8444-555555555555', email: 'outro@exemplo.com', email_confirmed_at: '2026-01-01' }));
    let r = await funcaoV1042(req(), env);
    let t = await r.text();
    assert.doesNotMatch(t, /segredo-finnhub/);
    assert.equal(JSON.parse(t).motivo, 'somente_dono');
    global.fetch = async () => new Response(JSON.stringify({ id: '11111111-2222-4333-8444-555555555555', email: 'dono@exemplo.com', email_confirmed_at: null }));
    t = await (await funcaoV1042(req(), env)).text();
    assert.doesNotMatch(t, /segredo-finnhub/, 'e-mail não confirmado não vale como dono');
    global.fetch = async () => new Response(JSON.stringify({ id: '11111111-2222-4333-8444-555555555555', email: 'dono@exemplo.com', email_confirmed_at: '2026-01-01' }));
    r = await funcaoV1042(req(), env);
    assert.equal((await r.json()).token, 'segredo-finnhub', 'o dono continua recebendo a chave');
  } finally { global.fetch = orig; }
  const app = ler('src/domains/core/13-diagnostico-e-relatorios.js');
  assert.match(app, /j\.motivo === "somente_dono"/, 'o app não pergunta de novo a cada 30 s');
});

test('voz e pesquisa web: limite por conta sem gravar no KV', async () => {
  const { sessaoComLimiteV1485 } = await imp('cloudflare/diario-screeners/index.mjs');
  const s = await sessaoDeTeste({ email: 'x@exemplo.com' });
  const req = () => new Request('https://x.dev/v1/voz', { headers: { Authorization: 'Bearer ' + s.jwt } });
  assert.equal(await sessaoComLimiteV1485(s.env, new Request('https://x.dev/v1/voz'), 'VOZ_LIMIT'), null, 'sem sessão');
  assert.equal(await sessaoComLimiteV1485(s.env, req(), 'VOZ_LIMIT'), s.claims.sub, 'sem binding segue como antes');
  const chaves = [];
  const cheio = await sessaoComLimiteV1485({ ...s.env, VOZ_LIMIT: { limit: async ({ key }) => { chaves.push(key); return { success: false }; } } }, req(), 'VOZ_LIMIT');
  assert.equal(cheio.status, 429);
  assert.deepEqual(chaves, [s.claims.sub], 'o limite é por conta');
  const w = ler('cloudflare/diario-screeners/wrangler.jsonc');
  assert.match(w, /"VOZ_LIMIT"/);
  assert.match(w, /"PESQUISA_LIMIT"/);
  const idx = ler('cloudflare/diario-screeners/index.mjs');
  assert.match(idx, /sessaoComLimiteV1485\(env,request,'PESQUISA_LIMIT'\)/);
  assert.match(idx, /sessaoComLimiteV1485\(env,request,'VOZ_LIMIT'\)/);
  assert.match(idx, /gilV1485\(env\)/, 'o cache da pesquisa vale entre pedidos');
  assert.doesNotMatch(idx, /const gil=criarGlobalIntelligenceLayer\(\{env\}\)/);
});

test('saúde da ponte: pedidos repetidos em 60 s não varrem o D1 de novo', async () => {
  const { saudePonteCacheV1485 } = await imp('cloudflare/diario-sync/index.mjs');
  let n = 0;
  const ler1 = async () => { n++; return { ok: true, grade_ultima_gravacao: 'x' }; };
  const t0 = 1_900_000_000_000;
  await saudePonteCacheV1485({}, t0, ler1);
  await saudePonteCacheV1485({}, t0 + 30_000, ler1);
  assert.equal(n, 1);
  await saudePonteCacheV1485({}, t0 + 61_000, ler1);
  assert.equal(n, 2);
});

test('IA: dados privados não vão para Pollinations nem para OpenRouter gratuito', async () => {
  const { gerarTexto } = await imp('supabase/functions/_shared/ai-router.ts');
  const urls = [];
  const fetcher = async (u) => { urls.push(String(u)); return new Response('{"error":{"message":"x"}}', { status: 500 }); };
  const env = (k) => ({ OPENROUTER_API_KEY: 'or', GROQ_API_KEY: 'gq' })[k];
  await assert.rejects(() => gerarTexto('s', 'p', { env, fetcher, excluir: ['pollinations', 'openrouter', 'openrouter-reserva'], ate: Date.now() + 4000, porTentativaMs: 500 }));
  assert.ok(urls.some((u) => u.includes('groq.com')), 'provedor com chave continua tentando');
  assert.ok(!urls.some((u) => /openrouter\.ai|pollinations/.test(u)), urls.join(' '));
  const a = ler('supabase/functions/analise/index.ts');
  assert.match(a, /EXCLUIR_PRIVADO = \['pollinations', 'openrouter', 'openrouter-reserva'\]/);
  for (const sys of ['SYS_COACH', 'SYS_POS', 'SYS_DB', 'SYS_P', 'SYS_C', 'SYS_EST', 'SYS_ATIVO', 'SYS_CONS']) {
    assert.match(a, new RegExp('await gemini\\(' + sys + ',[^\\n]*privado: true'), sys);
  }
  const { EDICOES_PRIVADAS_V1485 } = await imp('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  assert.ok(EDICOES_PRIVADAS_V1485.has('diario') && EDICOES_PRIVADAS_V1485.has('carteira'));
});

test('Dado saiu: o voto (POST) chega à rota em vez de cair no 405 geral', () => {
  const s = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  const voto = s.indexOf('if(o==="/v1/dados-saiu/voto"&&t.NEWS_CACHE)return rotaDadosSaiu');
  const soGet = s.indexOf('if(e.method!=="GET")return E({erro:"metodo_nao_permitido"},e,t,405);if(o==="/health")');
  assert.ok(voto > 0 && soGet > voto);
});

test('verificação publicada do Jornal: envio sem login precisa dar 401', () => {
  const s = ler('scripts/verificar-telegram-jornal-v1451.mjs');
  assert.match(s, /status !== 401/);
  assert.doesNotMatch(s, /envio real 1/, 'a conferência automática não envia nada ao grupo');
});
