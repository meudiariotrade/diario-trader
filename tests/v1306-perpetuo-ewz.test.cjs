const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const P = require('../src/shared/perpetuo-ewz-v1306.js');
const HL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/v1306-hyperliquid-xyz.json'), 'utf8'));

const chart = (tz, pts, atual) => ({ chart: { result: [{ meta: { exchangeTimezoneName: tz, regularMarketPrice: atual }, timestamp: pts.map((p) => p[0]), indicators: { quote: [{ close: pts.map((p) => p[1]) }] } }] } });

test('v1306: Worker filtra o perpétuo do EWZ e calcula prêmio, financiamento ao ano e posições em US$', async () => {
  const { normalizarPerpetuos, perpetuosRota } = await import('../cloudflare/diario-noticias/perpetuos-v1306.mjs');
  const it = normalizarPerpetuos(HL);
  assert.equal(it.length, 1);
  const e = it[0];
  assert.equal(e.coin, 'xyz:EWZ');
  assert.equal(e.alavancagemMax, 20);
  assert.ok(Math.abs(e.financiamentoAno - e.financiamentoHora * 8760) < 1e-12);
  assert.ok(Math.abs(e.posicoesUsd - Number(HL[1].find((x, i) => HL[0].universe[i].name === 'xyz:EWZ').openInterest) * e.mark) < 1e-6);
  assert.deepEqual(normalizarPerpetuos(null), []);
  let pedido = null;
  const r = await perpetuosRota(new Request('https://x.dev/v1/perpetuos', { headers: { origin: 'https://app' } }), { ALLOWED_ORIGIN: 'https://app' }, async (url, init) => { pedido = { url, corpo: JSON.parse(init.body) }; return new Response(JSON.stringify(HL)); });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://app');
  assert.equal(pedido.url, 'https://api.hyperliquid.xyz/info');
  assert.deepEqual(pedido.corpo, { type: 'metaAndAssetCtxs', dex: 'xyz' });
  assert.equal((await r.json()).itens[0].id, 'EWZ');
  const falha = await perpetuosRota(new Request('https://x.dev/v1/perpetuos'), {}, async () => new Response('x', { status: 500 }));
  assert.equal(falha.status, 502);
});

test('v1306: série diária pelo fuso da bolsa e câmbio deslocado uma barra (fim do dia D está na barra seguinte)', () => {
  const t = (iso) => Date.parse(iso) / 1000;
  const ny = P.serieDiaria(chart('America/New_York', [[t('2026-12-03T14:30:00Z'), 30], [t('2026-12-04T14:30:00Z'), 31]]));
  assert.deepEqual(ny, [{ d: '2026-12-03', c: 30 }, { d: '2026-12-04', c: 31 }]);
  const fx = P.serieDiaria(chart('Europe/London', [[t('2026-12-03T00:00:00Z'), 5.5], [t('2026-12-04T00:00:00Z'), 5.6]], 5.7), true);
  assert.deepEqual(fx, [{ d: '2026-12-03', c: 5.6 }, { d: '2026-12-04', c: 5.7 }]);
});

test('v1306: regressão recupera β e R² conhecidos; tradução para Ibov e dólar', () => {
  const x = Array.from({ length: 100 }, (_, i) => Math.sin(i) / 100);
  const r = P.regressao(x, x.map((v) => 0.001 + 0.65 * v));
  assert.ok(Math.abs(r.beta - 0.65) < 1e-12 && Math.abs(r.r2 - 1) < 1e-12 && r.n === 100);
  assert.equal(P.regressao(x.slice(0, 20), x.slice(0, 20)), null, 'menos de 30 pregões não conta');
  const b = { ibov: { beta: 0.65 }, dolar: { beta: -0.38 } };
  const e = P.estimar({ mark: 31.5, refEwz: 31.15, ibov: 170000, dolar: 5.7, b });
  assert.ok(Math.abs(e.v - (31.5 / 31.15 - 1)) < 1e-12);
  assert.ok(Math.abs(e.ibovPts - 170000 * 0.65 * e.v) < 1e-6);
  assert.ok(e.dolarPct < 0 && Math.abs(e.dolarNivel - 5.7 * (1 - 0.38 * e.v)) < 1e-12);
  assert.equal(P.estimar({ mark: 0, refEwz: 31 }), null);
});

test('v1306: β nas datas comuns, só pregões presentes nas duas séries', () => {
  const a = [{ d: '1', c: 100 }, { d: '2', c: 110 }, { d: '3', c: 121 }];
  const b = [{ d: '1', c: 10 }, { d: '3', c: 12 }];
  const r = P.retornosAlinhados(a, b);
  assert.equal(r.x.length, 1);
  assert.ok(Math.abs(r.x[0] - 0.21) < 1e-12 && Math.abs(r.y[0] - 0.2) < 1e-12);
});

test('v1306: rota publicada no Worker, script carregado e mesa cripto depois do EWZ 24h', () => {
  const w = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  assert.match(w, /import \{perpetuosRota\} from '\.\/perpetuos-v1306\.mjs'/);
  assert.match(w, /pathname==='\/v1\/perpetuos'\)return perpetuosRota\(r,e\)/);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(raiz, f), 'utf8'), /src\/shared\/perpetuo-ewz-v1306\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/shared/cripto-mesa-v1277.js'), 'utf8'), /getElementById\('pp1306'\)/);
  assert.match(fs.readFileSync(path.join(raiz, '.github/workflows/cloudflare-noticias.yml'), 'utf8'), /perpetuos-v1306\.mjs/);
});
