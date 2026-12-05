const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const C = require('../src/shared/indices-b3-v1301.js');

const respostaB3 = (over = {}) => ({
  header: { date: '07/12/26', reductor: '13.961.580,48956946', theoricalQty: '1' },
  results: [
    { cod: 'PETR4', part: '40,000', theoricalQty: '4.000.000.000' },
    { cod: 'VALE3', part: '30,000', theoricalQty: '3.000.000.000' },
    { cod: 'B3SA3', part: '10,000', theoricalQty: '1.000.000.000' },
    { cod: 'ITUB4', part: '10,000', theoricalQty: '1.000.000.000' },
    { cod: 'TAEE11', part: '10,000', theoricalQty: '1.000.000.000' },
    { cod: 'TOTAL', part: '0', theoricalQty: '0' },
  ],
  ...over,
});

async function worker() { return import(path.join(raiz, 'cloudflare/diario-noticias/indices-b3-v1301.mjs')); }

test('v1301: números e datas da B3 e a carteira normalizada (B3SA3 e units entram)', async () => {
  const W = await worker();
  assert.equal(W.numeroB3('13.961.580,48956946'), 13961580.48956946);
  assert.equal(W.numeroB3('0,554'), 0.554);
  assert.equal(W.numeroB3(''), null);
  assert.equal(W.dataB3('07/12/26'), '2026-12-07');
  assert.equal(W.dataB3('x'), null);
  const c = W.normalizarCarteira(respostaB3());
  assert.equal(c.data, '2026-12-07');
  assert.equal(c.redutor, 13961580.48956946);
  assert.deepEqual(c.itens.map((x) => x[0]), ['PETR4', 'VALE3', 'B3SA3', 'ITUB4', 'TAEE11']);
  assert.deepEqual(c.itens[0], ['PETR4', 4e9, 40]);
  // participação que não fecha ~100% ou sem redutor é recusada
  assert.equal(W.normalizarCarteira(respostaB3({ results: respostaB3().results.slice(0, 5).map((r) => ({ ...r, part: '5,000' })) })), null);
  assert.equal(W.normalizarCarteira(respostaB3({ header: { reductor: '' } })), null);
  assert.equal(W.INDICES_V1301.length, 10);
});

test('v1301: rota guarda a última carteira boa e devolve a anterior quando a B3 falha', async () => {
  const W = await worker();
  const kv = { m: new Map(), async get(k) { return this.m.has(k) ? JSON.parse(this.m.get(k)) : null; }, async put(k, v) { this.m.set(k, v); } };
  const env = { NEWS_CACHE: kv, ALLOWED_ORIGIN: 'https://app.exemplo' };
  const chamadas = [];
  const ok = async (url) => { chamadas.push(url); return { ok: true, status: 200, json: async () => respostaB3() }; };
  const r1 = await W.indicesB3Rota(new Request('https://w/v1/indices-b3', { headers: { origin: 'https://app.exemplo' } }), env, ok);
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get('access-control-allow-origin'), 'https://app.exemplo');
  const j1 = await r1.json();
  assert.equal(chamadas.length, 10);
  assert.ok(chamadas.every((u) => u.startsWith('https://sistemaswebb3-listados.b3.com.br/indexProxy/indexCall/GetPortfolioDay/')));
  const corpo = JSON.parse(atob(chamadas[0].split('/').pop()));
  assert.equal(corpo.index, 'IBOV');
  assert.equal(j1.indices.IBOV.nome, 'Ibovespa');
  assert.equal(j1.indices.IBOV.itens.length, 5);
  // B3 fora do ar → devolve a anterior marcada como antiga
  const falha = async () => { throw new Error('fora'); };
  const r2 = await W.indicesB3Rota(new Request('https://w/v1/indices-b3'), env, falha);
  const j2 = await r2.json();
  assert.equal(r2.status, 200);
  assert.equal(j2.antiga, true);
  assert.equal(j2.indices.IBOV.itens.length, 5);
  assert.ok(j2.fontes.every((f) => !f.ok));
  // só um índice falhou → mantém a carteira anterior dele
  const parcial = async (url) => (JSON.parse(atob(url.split('/').pop())).index === 'SMLL' ? { ok: false, status: 500 } : ok(url));
  const j3 = await (await W.indicesB3Rota(new Request('https://w/v1/indices-b3'), env, parcial)).json();
  assert.equal(j3.indices.SMLL.antiga, true);
  assert.equal(j3.indices.IBOV.antiga, undefined);
  // sem nada guardado e sem B3 → 502 com o motivo, nunca corpo vazio
  const r4 = await W.indicesB3Rota(new Request('https://w/v1/indices-b3'), {}, falha);
  assert.equal(r4.status, 502);
  assert.match((await r4.json()).error, /B3 indisponível/);
});

test('v1301: a rota está ligada no Worker principal', () => {
  const main = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/producao-snapshot-v894.mjs'), 'utf8');
  assert.match(main, /import \{ ?indicesB3Rota ?\} from '\.\/indices-b3-v1301\.mjs'/);
  assert.match(main, /pathname==='\/v1\/indices-b3'\)return indicesB3Rota\(r,e\)/);
});

test('v1301: contribuição em pontos é exata (Σ pontos = nível − anterior) e a amplitude conta altas/baixas', () => {
  const R = 1000;
  const carteira = { redutor: R, itens: [['AAAA3', 100, 50], ['BBBB4', 200, 30], ['CCCC3', 50, 15], ['DDDD11', 10, 5]] };
  const cotas = { AAAA3: { px: 11, base: 10 }, BBBB4: { px: 4.5, base: 5 }, CCCC3: { px: 20, base: 20 } }; // DDDD11 sem cotação
  const c = C.calcIndice(carteira, cotas);
  assert.equal(c.n, 3);
  assert.deepEqual(c.sem, ['DDDD11']);
  assert.equal(c.cobertura, 95);
  assert.equal(c.altas, 1); assert.equal(c.baixas, 1); assert.equal(c.estaveis, 1);
  const a = c.itens.find((x) => x.t === 'AAAA3'), b = c.itens.find((x) => x.t === 'BBBB4');
  assert.equal(a.pts, 0.1);   // 100 × (11 − 10) ÷ 1000
  assert.equal(b.pts, -0.1);  // 200 × (4,5 − 5) ÷ 1000
  assert.ok(Math.abs(c.itens.reduce((s, x) => s + x.pts, 0) - c.pts) < 1e-12, 'soma das contribuições = pontos do índice');
  assert.equal(c.nivel, (100 * 11 + 200 * 4.5 + 50 * 20) / R);
  assert.equal(c.anterior, (100 * 10 + 200 * 5 + 50 * 20) / R);
  assert.deepEqual(c.pos.map((x) => x.t), ['AAAA3']);
  assert.deepEqual(c.neg.map((x) => x.t), ['BBBB4']);
  assert.equal(c.concentracao3, 100);
  assert.equal(C.calcIndice(carteira, {}), null);
  assert.equal(C.calcIndice(null, cotas), null);
});

test('v1301: cotações do /v1/adrs viram mapa sem ".SA" e os lotes respeitam 40 ativos', () => {
  const m = C.cotasDeAdrs([{ itens: [
    { s: 'PETR4.SA', px: 41.78, base: 41.39, state: 'closed', regular: { at: '2026-12-04T21:05:55.000Z' }, atraso: true },
    { s: 'XXXX3.SA', px: null, base: 10 },
  ] }, null]);
  assert.deepEqual(Object.keys(m), ['PETR4']);
  assert.equal(m.PETR4.base, 41.39);
  const indices = { A: { itens: Array.from({ length: 70 }, (_, i) => ['T' + String(i).padStart(3, '0') + '3', 1, 1]) }, B: { itens: [['T0003', 1, 1], ['ZZZZ4', 1, 1]] } };
  const l = C.lotes(indices);
  assert.deepEqual(l.map((x) => x.length), [40, 31]);
  assert.equal(new Set(l.flat()).size, 71);
});

test('v1301: script carregado, cacheado, catálogo das mesas e sem polling', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/shared/indices-b3-v1301.js'), 'utf8');
  assert.doesNotMatch(src, /setInterval|setTimeout|requestAnimationFrame/);
  assert.match(src, /AbortController/);
  assert.match(src, /DiarioScrollAbas\?\.capture/);
  assert.match(src, /DiarioFicha\?\.abrir/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8'), /src\/shared\/indices-b3-v1301\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /src\/shared\/indices-b3-v1301\.js/);
  const M = require('../src/shared/mesas-v1300.js');
  assert.equal(M.buscar('contribuicao ibov')[0].id, 'acoes-indices');
  assert.equal(M.buscar('amplitude')[0].destino.rota, 'mercado:cq');
});
