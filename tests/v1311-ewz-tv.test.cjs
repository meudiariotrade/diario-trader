const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/v1311-ewz-tv.json'), 'utf8'));
const carregar = () => import('../cloudflare/diario-noticias/ewz-tv-v1311.mjs');
const AGORA = Date.parse('2026-12-06T12:00:00Z');

test('v1311: lê a cadeia do TradingView e descarta IV sem negócio', async () => {
  const { lerCadeia } = await carregar();
  const C = lerCadeia(FIX);
  assert.ok(C.length > 30);
  assert.ok(C.every((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.venc) && (c.t === 'C' || c.t === 'P')));
  const lixo = lerCadeia({ data: [{ s: 'x', d: [31, 20270115, 'call', 38.5, 0, 0, 0, 1, 0, null, null] }, { s: 'y', d: [null, 20270115, 'put'] }] });
  assert.equal(lixo.length, 1);
  assert.equal(lixo[0].iv, null, 'IV de 3850% é cotação sem negócio');
});

test('v1311: IV 30 dias interpolada, skew de 25Δ e estrutura a termo com dados reais', async () => {
  const { lerCadeia, resumoCadeia } = await carregar();
  const r = resumoCadeia(lerCadeia(FIX), 31.15, AGORA);
  assert.equal(r.vencimentos, 3);
  assert.ok(r.iv30 > 0.3 && r.iv30 < 0.5, 'IV 30d ' + r.iv30);
  assert.deepEqual(r.termo.map((x) => x.venc), ['2026-12-31', '2027-01-08', '2027-01-15']);
  assert.ok(r.skew25 && r.skew25.pts > 0, 'put 25Δ mais cara que call 25Δ');
  assert.equal(r.skew25.venc, '2027-01-08');
  assert.equal(r.volume, null, 'fora do pregão o scanner não preenche volume: nada inventado');
  assert.equal(r.oi, null);
});

test('v1311: volume e OI entram quando o scanner preenche (put/call e teto/piso)', async () => {
  const { resumoCadeia } = await carregar();
  const C = [
    { k: 30, venc: '2027-01-08', t: 'P', iv: 0.42, delta: -0.3, vol: 800, oi: 5000 },
    { k: 31, venc: '2027-01-08', t: 'P', iv: 0.4, delta: -0.45, vol: 200, oi: 1000 },
    { k: 31, venc: '2027-01-08', t: 'C', iv: 0.38, delta: 0.52, vol: 500, oi: 2000 },
    { k: 33, venc: '2027-01-08', t: 'C', iv: 0.33, delta: 0.25, vol: 500, oi: 9000 },
    { k: 29, venc: '2027-01-08', t: 'P', iv: 0.45, delta: -0.24, vol: 0, oi: 100 },
  ];
  const r = resumoCadeia(C, 31.15, AGORA);
  assert.deepEqual(r.volume, { c: 1000, p: 1000, pc: 1 });
  assert.equal(r.oi.teto, 33);
  assert.equal(r.oi.piso, 30);
  assert.equal(r.skew25.pts, 12);
});

test('v1311: IV rank só com 20 dias ou mais de histórico (amostra informada)', async () => {
  const { ivRank } = await carregar();
  assert.deepEqual(ivRank({ a: 0.3 }, 0.35), { rank: null, nHist: 1 });
  const h = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['d' + i, 0.3 + i * 0.01]));
  assert.equal(ivRank(h, 0.4).rank, 53);
  assert.equal(ivRank(h, 0.4).nHist, 20);
});

test('v1311: rota consulta o TradingView, grava a IV do dia uma vez e devolve o resumo', async () => {
  const { ewzOpcoesTV, KV_IV_V1311 } = await carregar();
  const kv = new Map(); let escritas = 0, pedidos = 0;
  const env = { NEWS_CACHE: { get: async (k) => (kv.has(k) ? JSON.parse(kv.get(k)) : null), put: async (k, v) => { escritas++; kv.set(k, v); } } };
  const buscar = async (url, o) => { pedidos++; assert.match(url, /scanner\.tradingview\.com\/options\/scan/); const b = JSON.parse(o.body); assert.deepEqual(b.index_filters[0].values, ['AMEX:EWZ']); return new Response(JSON.stringify(FIX)); };
  const r = await ewzOpcoesTV(31.15, env, buscar, AGORA);
  assert.ok(r.iv30 > 0);
  assert.equal(r.nHist, 1);
  await ewzOpcoesTV(31.15, env, buscar, AGORA + 3600e3);
  assert.equal(escritas, 1, 'uma escrita no KV por dia');
  assert.ok(JSON.parse(kv.get(KV_IV_V1311))['2026-12-06'] > 0);
  assert.equal(pedidos, 2);
  await assert.rejects(ewzOpcoesTV(31.15, env, async () => new Response('x', { status: 429 }), AGORA), /429/);
});

test('v1311: ligado no Worker, no workflow e na tela (sem "Pausado")', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const p = ler('cloudflare/diario-noticias/producao-snapshot-v894.mjs');
  assert.match(p, /import \{ewzOpcoesTV\} from '\.\/ewz-tv-v1311\.mjs'/);
  assert.match(p, /let tv=await ewzOpcoesTV\(p,t,fetch\);if\(tv\)\{dado\.opcoes_tv=tv/);
  assert.match(ler('.github/workflows/cloudflare-noticias.yml'), /tests\/v1311-ewz-tv\.test\.cjs/);
  const ui = ler('src/domains/core/10-fiscal-e-simulacoes.js');
  assert.doesNotMatch(ui, /<b class="mono">Pausado<\/b>/);
  assert.match(ui, /opcoes_tv/);
  assert.doesNotMatch(ler('cloudflare/diario-noticias/ewz-tv-v1311.mjs'), /supabase\.|createClient|setInterval/);
});
