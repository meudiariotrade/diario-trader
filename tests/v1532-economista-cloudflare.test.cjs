'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { generateKeyPairSync, sign } = require('node:crypto');
const { withApp } = require('./helpers/app.cjs');
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'eco-v1532', alg: 'ES256', use: 'sig' };
const SB = 'https://test.supabase.co', ORIGIN = 'https://meudiariotrade.github.io';
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function jwt(sub = '11111111-1111-4111-8111-111111111111') {
  const t = Math.floor(Date.now() / 1000), h = b64({ alg: 'ES256', kid: jwk.kid }), p = b64({ iss: SB + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub, iat: t, exp: t + 600 });
  const msg = h + '.' + p; return msg + '.' + sign('sha256', Buffer.from(msg), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
const request = (body, { origin = ORIGIN, token = jwt(), method = 'POST', ct = 'application/json' } = {}) =>
  new Request('https://eco.test/v1/ia-economista', { method, headers: { Origin: origin, 'Content-Type': ct, Authorization: 'Bearer ' + token }, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
function env(store = new Map()) {
  return { SUPABASE_URL: SB, SUPABASE_PUBLIC_JWKS: JSON.stringify({ keys: [jwk] }),
    SCREENER_CACHE: { async get(k, tipo) { const v = store.has(k) ? store.get(k) : null; return tipo === 'json' && v != null ? JSON.parse(v) : v; }, async put(k, v) { store.set(k, v); } }, _store: store };
}
const mod = () => import('../cloudflare/diario-screeners/economista-v1532.mjs');
const fetchBcb = async (url) => String(url).includes('.432/') ? Response.json([{ data: '01/12/2026', valor: '14.50' }]) : Response.json([{ data: '01/11/2026', valor: '4.50' }]);
const gerarOk = (resultado, captura) => async (e, prompt, edition, validar, opts) => {
  if (captura) Object.assign(captura, { prompt, edition, opts, validou: validar ? validar(resultado) : null });
  return { text: JSON.stringify({ resultado }), model: 'mock' };
};
const AMOSTRA = {
  titulo: 'Selic', resposta_direta: 'A Selic meta está em 14,50% ao ano. Isso mantém o juro real alto.', resumo: 'Resumo.',
  explicacao: ['p1', { texto: 'p2 objeto' }], fatos: ['Selic 14,50% (BCB)'],
  impactos: [{ mercado: 'Dólar / WDO', direcao: 'Baixa forte', porque: 'carry' }, { mercado: '', direcao: 'alta', porque: 'x' }],
  cenarios: [{ nome: 'Base', probabilidade_pct: 60, descricao: 'a', gatilhos: 'g' }, { nome: 'Otimista', probabilidade_pct: 30, descricao: 'b', gatilhos: 'g' }, { nome: 'Sem desc', probabilidade_pct: 10, descricao: '' }],
  o_que_observar: ['Copom'], visoes: [{ escola: 'Ortodoxa', argumento: 'arg' }, { escola: 'x', argumento: '' }], contraponto: 'c',
  glossario: [{ termo: 'Selic', significado: 'juro básico' }, { termo: 'vazio', significado: '' }], confianca: 'Média', fontes: ['BCB']
};

test('v1532: normalizaEco segue a semântica do Supabase e preserva resposta_direta', async () => {
  const { normalizaEcoV1532, respostaValidaV1532 } = await mod();
  const n = normalizaEcoV1532(AMOSTRA);
  assert.equal(n.resposta_direta, AMOSTRA.resposta_direta);
  assert.deepEqual(n.explicacao, ['p1', 'p2 objeto']);
  assert.equal(n.impactos.length, 1); assert.equal(n.impactos[0].direcao, 'baixa');
  assert.equal(n.cenarios.length, 2);
  assert.equal(n.cenarios.reduce((s, c) => s + c.probabilidade_pct, 0), 100, 'probabilidades somam 100');
  assert.deepEqual(n.cenarios.map((c) => c.probabilidade_pct), [67, 33]);
  assert.equal(n.visoes.length, 1); assert.equal(n.glossario.length, 1);
  assert.equal(n.confianca, 'média');
  assert.equal(normalizaEcoV1532({ confianca: 'Alta' }).confianca, 'alta');
  assert.equal(normalizaEcoV1532({}).confianca, 'baixa');
  assert.equal(normalizaEcoV1532({}).titulo, 'Resposta');
  assert.deepEqual(normalizaEcoV1532({ texto_bruto: 'abc' }).explicacao, ['abc']);
  assert.deepEqual(normalizaEcoV1532('solto').explicacao, ['solto']);
  assert.equal(normalizaEcoV1532({ resumo: 'x' }).resposta_direta, '');
  const longo = normalizaEcoV1532({ resumo: ('palavra '.repeat(400)) }).resumo;
  assert.ok(longo.length <= 1401 && longo.endsWith('…') && !/palavr…$/.test(longo));
  assert.equal(respostaValidaV1532({}), false); assert.equal(respostaValidaV1532([]), false); assert.equal(respostaValidaV1532({ resposta_direta: 'ok' }), true);
});

test('v1532: rota exige origem, método, JSON, login e entrada válida', async () => {
  const { economistaV1532 } = await mod();
  const deps = { generate: gerarOk(AMOSTRA), fetch: fetchBcb };
  const body = { modo: 'economista', texto: 'O que é Selic?' };
  assert.equal((await economistaV1532(request(body, { origin: 'https://evil.example' }), env(), deps)).status, 403);
  assert.equal((await economistaV1532(request(null, { method: 'GET' }), env(), deps)).status, 405);
  assert.equal((await economistaV1532(request(body, { ct: 'text/plain' }), env(), deps)).status, 415);
  assert.equal((await economistaV1532(request(body, { token: 'ruim' }), env(), deps)).status, 401);
  assert.equal((await economistaV1532(request('{x'), env(), deps)).status, 400);
  assert.equal((await economistaV1532(request({ modo: 'central', texto: 'abc' }), env(), deps)).status, 400);
  assert.equal((await economistaV1532(request({ modo: 'economista', texto: ' a ' }), env(), deps)).status, 400);
  assert.equal((await economistaV1532(request('x'.repeat(40001)), env(), deps)).status, 413);
  const opt = await economistaV1532(new Request('https://eco.test/v1/ia-economista', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env(), deps);
  assert.equal(opt.status, 204);
});

test('v1532: resposta no contrato do Supabase, prompt completo e sem chamada ao Supabase', async () => {
  const { economistaV1532, SYS_ECO_V1532 } = await mod();
  const cap = {}, urls = [], e = env();
  const hist = Array.from({ length: 9 }, (_, i) => ({ p: 'pergunta ' + i, r: 'resp ' + i }));
  const r = await economistaV1532(request({ modo: 'economista', texto: 'Pergunta X'.repeat(900), link: 'https://exemplo.com/n', hist }), e,
    { generate: gerarOk(AMOSTRA, cap), fetch: async (u, o) => { urls.push(String(u)); return fetchBcb(u, o); } });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(Object.keys(j).sort(), ['gerado', 'ia', 'modelo', 'resposta']);
  assert.equal(j.ia, 'Cloudflare'); assert.equal(j.modelo, 'mock');
  assert.equal(j.resposta.resposta_direta, AMOSTRA.resposta_direta);
  assert.equal(cap.edition, 'economista'); assert.equal(cap.opts.json, true); assert.equal(cap.opts.sistemaMotor, SYS_ECO_V1532); assert.equal(cap.validou, true);
  assert.match(SYS_ECO_V1532, /"resultado"/); assert.match(SYS_ECO_V1532, /resposta_direta/); assert.match(SYS_ECO_V1532, /EM BRANCO/);
  assert.match(cap.prompt, /Selic meta 14.5% ao ano, IPCA 12 meses 4.5%, juro real 9.57%/);
  assert.match(cap.prompt, /Link da notícia: https:\/\/exemplo.com\/n/);
  assert.match(cap.prompt, /pergunta 8/); assert.doesNotMatch(cap.prompt, /pergunta 2\b/, 'só os 6 últimos');
  assert.ok(cap.prompt.split('Pergunta ou notícia do usuário:\n')[1].split('\nLink')[0].length <= 6000, 'texto ≤ 6000');
  assert.ok(urls.length === 2 && urls.every((u) => u.startsWith('https://api.bcb.gov.br/')));
  assert.ok([...e._store.keys()].some((k) => k === 'eco-macro:v1532'), 'macro em cache KV');
  assert.equal(urls.some((u) => u.includes('supabase')), false);
});

test('v1532: macro vem do cache KV e é dispensada quando o cliente já injetou dados do BCB', async () => {
  const { economistaV1532 } = await mod();
  const e = env(); e._store.set('eco-macro:v1532', JSON.stringify({ selic_pct: 15, ipca12_pct: 5, juro_real_pct: 9.5 }));
  let chamadas = 0; const cap = {};
  await economistaV1532(request({ modo: 'economista', texto: 'abc def' }), e, { generate: gerarOk(AMOSTRA, cap), fetch: async () => { chamadas++; return fetchBcb(''); } });
  assert.equal(chamadas, 0); assert.match(cap.prompt, /Selic meta 15%/);
  const cap2 = {};
  await economistaV1532(request({ modo: 'economista', texto: '[Dados oficiais atualizados BCB/Global: Selic Meta 14,5%] pergunta' }), env(), { generate: gerarOk(AMOSTRA, cap2), fetch: async () => { chamadas++; return fetchBcb(''); } });
  assert.equal(chamadas, 0); assert.doesNotMatch(cap2.prompt, /Últimos dados do Banco Central/);
  // BCB fora do ar não derruba a resposta
  const r = await economistaV1532(request({ modo: 'economista', texto: 'abc def' }), env(), { generate: gerarOk(AMOSTRA), fetch: async () => { throw new Error('rede'); } });
  assert.equal(r.status, 200);
});

test('v1532: limite diário por usuário (429) e erros da IA', async () => {
  const { economistaV1532, LIMITE_DIARIO_V1532 } = await mod();
  assert.equal(LIMITE_DIARIO_V1532, 120);
  const e = env(); const deps = { generate: gerarOk(AMOSTRA), fetch: fetchBcb };
  const ok = await economistaV1532(request({ modo: 'economista', texto: 'abc def' }), e, deps);
  assert.equal(ok.status, 200);
  const chave = [...e._store.keys()].find((k) => k.startsWith('ia-economista:v1532:'));
  assert.ok(chave); assert.equal(e._store.get(chave), '1');
  e._store.set(chave, '120');
  const r = await economistaV1532(request({ modo: 'economista', texto: 'abc def' }), e, deps);
  assert.equal(r.status, 429); assert.match((await r.json()).erro, /limite de 120 perguntas por dia/);
  // outro usuário não é afetado
  const o = await economistaV1532(request({ modo: 'economista', texto: 'abc def' }, { token: jwt('22222222-2222-4222-8222-222222222222') }), e, deps);
  assert.equal(o.status, 200);
  const falha = await economistaV1532(request({ modo: 'economista', texto: 'abc def' }), env(), { generate: async () => ({ error: 'Timeout do provedor', status: 503 }), fetch: fetchBcb });
  assert.equal(falha.status, 503);
  const ruim = await economistaV1532(request({ modo: 'economista', texto: 'abc def' }), env(), { generate: async () => ({ text: JSON.stringify({ resultado: { x: 1 } }), model: 'm' }), fetch: fetchBcb });
  assert.equal(ruim.status, 502);
});

test('v1532: worker roteia /v1/ia-economista e o workflow testa e verifica o módulo', () => {
  const idx = fs.readFileSync('cloudflare/diario-screeners/index.mjs', 'utf8');
  assert.match(idx, /import \{economistaV1532\} from '\.\/economista-v1532\.mjs'/);
  assert.match(idx, /\/v1\/ia-economista'\)return economistaV1532\(request,env\)/);
  const wf = fs.readFileSync('.github/workflows/cloudflare-ia-v932.yml', 'utf8');
  assert.match(wf, /node --check cloudflare\/diario-screeners\/economista-v1532\.mjs/);
  assert.match(wf, /tests\/v1532-economista-cloudflare\.test\.cjs/);
});

test('v1532: anxCall manda economista só ao Cloudflare e nunca ao Supabase, nem em 503/falha de rede', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  const chamadas = [];
  let modo = 'ok';
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type,apikey', 'access-control-allow-methods': 'POST, OPTIONS' };
  await p.route('**/*', async (r) => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (u.includes('/v1/ia-') || u.includes('/functions/v1/')) {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      chamadas.push({ u, body: r.request().postData() });
      if (u.includes('/functions/v1/')) return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ resposta: { titulo: 'SUPABASE' } }) });
      if (modo === 'ok') return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ resposta: { titulo: 'CF', resposta_direta: 'Direto.' } }) });
      if (modo === '503') return r.fulfill({ status: 503, headers: CORS, contentType: 'application/json', body: JSON.stringify({ erro: 'IA indisponível agora' }) });
      if (modo === '429') return r.fulfill({ status: 429, headers: CORS, contentType: 'application/json', body: JSON.stringify({ erro: 'limite de 120 perguntas por dia' }) });
      return r.abort();
    }
    return r.abort();
  });
  await p.goto(base + '/'); await p.waitForTimeout(2500);
  chamadas.length = 0;
  await p.evaluate(() => { window.cfg = () => ({ url: 'https://test.supabase.co', key: 'k' }); window.tok = async () => {}; SESS = { at: 'token' }; });
  const chama = (m) => p.evaluate(async (mo) => { try { return { ok: await anxCall(mo) }; } catch (e) { return { err: e.message }; } }, m);
  let r = await chama({ modo: 'economista', texto: 'Pergunta' });
  assert.equal(r.ok?.resposta?.titulo, 'CF', JSON.stringify(r));
  assert.equal(chamadas.length, 1); assert.match(chamadas[0].u, /workers\.dev\/v1\/ia-economista$/);
  modo = '503'; chamadas.length = 0;
  r = await chama({ modo: 'economista', texto: 'Pergunta' });
  assert.match(r.err, /IA indisponível agora/);
  assert.equal(chamadas.length, 1); assert.equal(chamadas.some((c) => c.u.includes('/functions/v1/')), false);
  modo = '429'; chamadas.length = 0;
  r = await chama({ modo: 'economista', texto: 'Pergunta' });
  assert.match(r.err, /limite de 120/);
  modo = 'abort'; chamadas.length = 0;
  r = await chama({ modo: 'economista', texto: 'Pergunta' });
  assert.ok(r.err); assert.equal(chamadas.some((c) => c.u.includes('/functions/v1/')), false);
  // outros modos seguem com a reserva do Supabase (código-fonte do anxCall)
  const src = fs.readFileSync('src/domains/core/04-analises-e-estudos.js', 'utf8');
  assert.match(src, /e\?\.modo === "economista" \? "\/v1\/ia-economista"/);
  assert.match(src, /else if \(!s \|\| \[408, 500, 502, 503, 504\]\.includes\(s\.status\)\)/);
  assert.match(src, /s = await pedir\(t\.url \+ "\/functions\/v1\/analise", false\)/);
  assert.deepEqual(erros, []);
}));

test('v1532: ecoResp, painel do Conselho e cartões múltiplos mostram "Resposta direta" (e respostas antigas seguem iguais)', { timeout: 120000 }, async () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.route('https://**', (r) => r.abort());
  await p.goto(base + '/'); await p.waitForTimeout(2500);
  const out = await p.evaluate(() => {
    const item = (r) => ({ id: 'x1', q: 'Pergunta?', em: new Date().toISOString(), r });
    const novo = ecoResp(item({ titulo: 'T', resposta_direta: 'A Selic é 14,50%.', resumo: 'Res', explicacao: ['e'], confianca: 'alta' }));
    const velho = ecoResp(item({ titulo: 'T', resumo: 'Res', explicacao: ['e'], confianca: 'alta' }));
    const multi = DiarioConselhoMultiV1530.html({ multi_v1530: { pareceres: [
      { id: 'munger', nome: 'Munger', papel: 'p', status: 'ok', resposta: { resposta_direta: 'Munger direto.', resumo: 'r' } },
      { id: 'dalio', nome: 'Dalio', papel: 'p', status: 'ok', resposta: { resumo: 'sem campo' } }], registro: {}, consolidacao: null } });
    return { novo, velho, multi };
  });
  assert.match(out.novo, /Resposta direta/); assert.match(out.novo, /A Selic é 14,50%\./);
  assert.ok(out.novo.indexOf('Resposta direta') < out.novo.indexOf('eco-res'), 'direta vem antes do resumo');
  assert.doesNotMatch(out.velho, /Resposta direta/);
  assert.match(out.multi, /Munger direto\./);
  assert.equal((out.multi.match(/Resposta direta/g) || []).length, 1);
  const an = fs.readFileSync('src/analysis/analises.js', 'utf8');
  assert.match(an, /r\.resposta_direta\?'<div class="an-aurea-direta"/);
}));
