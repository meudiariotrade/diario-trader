'use strict';
// v1489 — Fase 1 do Projeto Master: encerramento da consolidação.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');
const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

/* ---------- Feriados da Europa e da Ásia ---------- */
require(path.join(raiz, 'src/shared/sessoes-mercado.js'));
require(path.join(raiz, 'src/shared/estado-mercado.js'));
const E = globalThis.DiarioEstadoMercado;
const ms = (iso) => Date.parse(iso);
const est = (tk, iso) => E.estado(E.instrumento(tk), ms(iso));

test('Frankfurt fecha na véspera de Natal e abre no dia útil seguinte, com feriado verificado', () => {
  const a = est('^GDAXI', '2026-12-24T10:00:00Z');
  assert.equal(a.aberto, false);
  assert.equal(a.motivo, 'Feriado em Frankfurt');
  assert.equal(a.feriadoVerificado, true);
  const b = est('^GDAXI', '2026-12-29T10:00:00Z');
  assert.equal(b.aberto, true);
  assert.equal(b.feriadoVerificado, true);
});

test('Londres tem sessão reduzida na véspera de Natal (fecha 12h30) e fecha no Boxing Day observado', () => {
  assert.equal(est('^FTSE', '2026-12-24T11:00:00Z').aberto, true);
  const tarde = est('^FTSE', '2026-12-24T13:00:00Z');
  assert.equal(tarde.aberto, false);
  assert.equal(tarde.meiaSessao, true);
  assert.match(tarde.motivo, /Sessão reduzida/);
  assert.equal(est('^FTSE', '2026-12-28T10:00:00Z').motivo, 'Feriado em Londres');
});

test('Hong Kong, Xangai e Tóquio seguem o calendário oficial de 2027', () => {
  assert.equal(est('^HSI', '2027-02-08T03:00:00Z').motivo, 'Feriado em Hong Kong');
  assert.equal(est('000001.SS', '2027-02-10T03:00:00Z').motivo, 'Feriado em Xangai');
  assert.equal(est('000001.SS', '2027-10-07T03:00:00Z').aberto, false);
  // Tóquio reabre na segunda 04/01/2027 (não é feriado).
  const t = est('^N225', '2027-01-04T01:00:00Z');
  assert.equal(t.aberto, true);
  assert.equal(t.feriadoVerificado, true);
  assert.equal(est('^N225', '2027-01-11T01:00:00Z').motivo, 'Feriado em Tóquio');
});

test('Coreia e Taiwan continuam sem calendário verificado (não inventa feriado)', () => {
  for (const tk of ['^KS11', '^TWII']) {
    const s = est(tk, '2026-12-14T02:00:00Z');
    assert.equal(s.feriadoVerificado, false, tk);
    assert.equal(s.verificado, false, tk);
  }
});

test('fora da cobertura (2028) o feriado volta a "não verificado"', () => {
  assert.equal(est('^GDAXI', '2028-03-08T10:00:00Z').feriadoVerificado, false);
});

/* ---------- IA gratuita como reserva, com anonimização ---------- */
async function router(id) {
  const js = stripTypeScriptTypes(ler('supabase/functions/_shared/ai-router.ts'), { mode: 'transform' });
  return import('data:text/javascript;base64,' + Buffer.from(js + '\n// ' + id, 'utf8').toString('base64'));
}

test('anonimizarPrivado tira notas, nomes, e-mail, telefone e documentos e mantém números de mercado', async () => {
  const api = await router('anon');
  const entrada = JSON.stringify({ ativo: 'PETR4', preco: 38.42, resultado: -120.5, nota: 'Entrei com raiva depois da briga', nome: 'Luciano', email: 'x@y.com' }) +
    ' contato fulano@exemplo.com (11) 98765-4321 cpf 123.456.789-09 conta 1234567890 https://site.com/a';
  const out = api.anonimizarPrivado(entrada);
  assert.ok(out.includes('"ativo":"PETR4"'));
  assert.ok(out.includes('38.42') && out.includes('-120.5'));
  for (const sujo of ['raiva', 'Luciano', 'x@y.com', 'fulano@exemplo.com', '98765-4321', '123.456.789-09', '1234567890', 'https://site.com']) assert.ok(!out.includes(sujo), 'vazou: ' + sujo);
  assert.ok(out.includes('[omitido]') && out.includes('[e-mail]') && out.includes('[documento]'));
});

test('modo privado: com chave falhando, usa a IA gratuita como reserva só com o texto anonimizado', async () => {
  const api = await router('privado-reserva');
  const env = (k) => ({ GEMINI_API_KEY: 'falsa-teste', IA_DESLIGAR: 'groq,cerebras,mistral,huggingface,deepseek,openrouter,cloudflare,maitoken' })[k];
  const corpos = [];
  const fetcher = async (url, init) => {
    const u = String(url);
    if (u.includes('pollinations')) { corpos.push(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: 'Leitura feita.' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response('{"error":"falhou"}', { status: 500 });
  };
  const r = await api.gerarTextoPrivado('sistema', '{"nota":"perdi por medo","ativo":"VALE3"}', { env, fetcher, ate: Date.now() + 30000, porTentativaMs: 3000 });
  assert.match(r.rotulo, /reserva gratuita \(dados anonimizados\)/);
  assert.equal(corpos.length, 1);
  assert.ok(!corpos[0].includes('perdi por medo'));
  assert.ok(corpos[0].includes('VALE3') && corpos[0].includes('[omitido]'));
});

test('modo privado: com a chave funcionando, a IA gratuita nem é chamada', async () => {
  const api = await router('privado-chave');
  const env = (k) => ({ GEMINI_API_KEY: 'falsa-teste', IA_DESLIGAR: 'groq,cerebras,mistral,huggingface,deepseek,openrouter,cloudflare,maitoken' })[k];
  const urls = [];
  const fetcher = async (url) => { urls.push(String(url)); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }], choices: [{ message: { content: 'ok' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  const r = await api.gerarTextoPrivado('sistema', '{"nota":"segredo"}', { env, fetcher, ate: Date.now() + 30000, porTentativaMs: 3000 });
  assert.ok(!/reserva gratuita/.test(r.rotulo));
  assert.ok(urls.every((u) => !u.includes('pollinations')));
});

test('analise usa gerarTextoPrivado nos modos privados e a Áurea tem reserva gratuita anonimizada', async () => {
  const a = ler('supabase/functions/analise/index.ts');
  assert.match(a, /opt\.privado[\s\S]{0,200}gerarTextoPrivado\(/);
  const w = ler('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  assert.ok(w.includes("' · reserva gratuita'+(privada?' (dados anonimizados)':'')"));
  assert.ok(w.includes("desligadas.has('reserva-gratuita')"));
  const m = await import(path.join(raiz, 'cloudflare/diario-screeners/aurea-resumao-v904.mjs'));
  const out = m.anonimizarTextoV1489('{"anotacao":"medo de perder","ticker":"ITUB4"} me liga 11 91234-5678');
  assert.ok(!out.includes('medo de perder') && !out.includes('91234-5678') && out.includes('ITUB4'));
});

/* ---------- Cache próprio do contexto de sazonalidade ---------- */
test('contexto de sazonalidade é calculado uma vez e reaproveitado enquanto nada muda', async () => {
  const S = require(path.join(raiz, 'src/market/sazonalidade-dados.js'));
  const MOT = require(path.join(raiz, 'src/market/sazonalidade-motor.js'));
  const orig = MOT.contexto; let n = 0;
  globalThis.DiarioSazonalidadeMotor = { ...MOT, contexto: (...a) => { n++; return { ok: true, janela: { de: '2016-01', ate: '2026-11' } }; } };
  try {
    S._limpar();
    const fetchOrig = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ meses: [['2026-10', 1.2], ['2026-11', -0.4]], parcial: null }), { status: 200, headers: { 'content-type': 'application/json' } });
    try {
      const a = await S.contexto('IBOV', { vivo: null, hoje: '2026-12-11' });
      const b = await S.contexto('IBOV', { vivo: null, hoje: '2026-12-11' });
      const c = S.contextoJa('IBOV', { vivo: null, hoje: '2026-12-11' });
      assert.ok(a && b && c);
      assert.equal(n, 1, 'recalculou sem necessidade');
      assert.equal(S._memoTamanho(), 1);
      await S.contexto('IBOV', { vivo: { px: 130000 }, hoje: '2026-12-11' });
      assert.equal(n, 2, 'preço vivo novo deve recalcular');
    } finally { globalThis.fetch = fetchOrig; }
  } finally { delete globalThis.DiarioSazonalidadeMotor; S._limpar(); void orig; }
});

/* ---------- Laboratório Quant: histórico salvo no aparelho ---------- */
test('Laboratório guarda o resultado e o histórico de cada ativo no IndexedDB do aparelho', async () => {
  require('fake-indexeddb/auto');
  const fonte = ler('src/analysis/laboratorio-estrategias.js');
  assert.ok(!/supabase/i.test(fonte.slice(fonte.indexOf('const LDB'), fonte.indexOf('async function restaurar'))));
  const L = require(path.join(raiz, 'src/analysis/laboratorio-estrategias.js'));
  const res = { tk: 'BOVA11', janela: { de: 1, ate: 2, corte: 1 }, estrategias: [] };
  assert.equal(await L._gravarSalvo('BOVA11', res, 1000), true);
  assert.equal(await L._gravarSalvo('BOVA11', { ...res, janela: { de: 1, ate: 3, corte: 1 } }, 2000), true);
  const x = await L._lerSalvo('BOVA11');
  assert.equal(x.em, 2000);
  assert.equal(x.res.janela.ate, 3);
  const h = await L.historico('bova11');
  assert.deepEqual(h.map((i) => i.em), [2000, 1000]);
});

/* ---------- Estabilidade visual (CLS) ---------- */
test('aviso de trade sem foto entra junto com a pintura do Meu dia (sem esperar 40 ms)', () => {
  const s = ler('src/domains/layers/04-design-e-navegacao.js');
  const i = s.indexOf('const e = t.apply(this, arguments);');
  assert.ok(i > 0);
  const trecho = s.slice(i, i + 400);
  assert.match(trecho, /d\(\(\) => tab, ""\) === "dia" && J\(\)/);
  assert.ok(trecho.indexOf('J()') < trecho.indexOf('O()'));
});

/* ---------- Monitor de escritas do KV ---------- */
test('monitor do KV soma escritas, aponta a faixa de alerta e não grava no KV', async () => {
  const m = await import(path.join(raiz, 'scripts/monitor-kv-escritas-v1489.mjs'));
  const r = m.resumir([
    { sum: { requests: 600 }, dimensions: { actionType: 'write', namespaceId: 'aaaa1111' } },
    { sum: { requests: 250 }, dimensions: { actionType: 'write', namespaceId: 'bbbb2222' } },
    { sum: { requests: 40 }, dimensions: { actionType: 'delete', namespaceId: 'aaaa1111' } },
    { sum: { requests: 9000 }, dimensions: { actionType: 'read', namespaceId: 'aaaa1111' } },
  ], 1000);
  assert.equal(r.write, 850);
  assert.equal(r.faixa, 0.8);
  assert.match(m.texto(r, '2026-12-11'), /850 escritas de 1000/);
  assert.equal(m.resumir([{ sum: { requests: 100 }, dimensions: { actionType: 'write' } }]).faixa, 0);
  const src = ler('scripts/monitor-kv-escritas-v1489.mjs');
  assert.ok(!/\.put\(|SCREENER_CACHE|storage\/kv/.test(src));
  const wf = ler('.github/workflows/monitor-kv-v1489.yml');
  assert.match(wf, /cron: '17 \*\/3 \* \* \*'/);
});

/* ---------- Datas corrigidas ---------- */
test('lembretes: B3 2027 inclui 07/09 e 12/10 e Tóquio não fecha em 04/01/2027', () => {
  const s = ler('supabase/functions/notificar/index.ts');
  const b3 = s.slice(s.indexOf('b3: ['), s.indexOf('ny: ['));
  assert.ok(b3.includes("'2027-09-07'") && b3.includes("'2027-10-12'"));
  const tk = s.slice(s.indexOf('tk: ['), s.indexOf('],', s.indexOf('tk: [')));
  assert.ok(!tk.includes("'2027-01-04'"));
  assert.ok(tk.includes("'2027-01-11'"));
});
