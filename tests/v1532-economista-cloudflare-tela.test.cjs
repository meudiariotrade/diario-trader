'use strict';
// v1532 (tela): partes com navegador, rodadas na suíte completa (o workflow do worker não tem Playwright).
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
