const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { withApp } = require('./helpers/app.cjs');
const M = require('../src/analysis/rankings-bdr-reit-v1697.js');

const RAIZ = path.resolve(__dirname, '..');
const coletor = () => import(pathToFileURL(path.join(RAIZ, 'scripts/atualizar-bdr-reit.mjs')).href);
const bdr = (tk, x = {}) => ({ tk, empresa: 'Empresa ' + tk, preco: 50, var: 1, volume: 5e5, valorMercado: 1e9, pl: 10, pvp: 2, roe: 15, dy: 2, perf1a: 10, origem: null, ...x });

function resposta(url, opts, n, { quebrada } = {}) {
  const cols = JSON.parse(opts.body).columns;
  const br = url.includes('/brazil/');
  const data = Array.from({ length: quebrada && !br ? 3 : n }, (_, i) => {
    const tk = br ? 'A' + String(i).padStart(3, '0') + '34' : 'R' + i;
    const v = { name: tk, description: (br ? 'Recibo ' : 'Nome ') + i, close: 40, average_volume_30d_calc: 100000, change: 1, market_cap_basic: 2e9, price_book_fq: 1.5, dividends_yield_current: 4, 'Perf.Y': 8, price_earnings_ttm: 12, return_on_equity: 14, fundamental_currency_code: 'USD', cash_f_operating_activities_ttm: 2e8, debt_to_equity: 0.8, type: 'fund', typespecs: ['reit'] };
    return { s: 'X:' + tk, d: cols.map((c) => v[c]) };
  });
  return { ok: true, status: 200, json: async () => ({ totalCount: data.length, data }) };
}

test('nota: melhor nos critérios fica na frente e a conta vem explicada', () => {
  const r = M.pontuar([bdr('BOA', { roe: 30, pl: 5, pvp: 1 }), bdr('MEIA'), bdr('CARA', { roe: 5, pl: 40, pvp: 8 })], 'bdr');
  const [a, b, c] = r.map((x) => x.nota);
  assert.ok(a > b && b > c);
  assert.equal(r[0].partes.reduce((s, p) => s + p.peso, 0), 100);
});

test('negativo ou ausente não pontua como bom, e sem cobertura não há nota', () => {
  const r = M.pontuar([bdr('NEG', { pl: -3, roe: -10 }), bdr('OK'), bdr('VAZIO', { pl: null, roe: null, pvp: null })], 'bdr');
  assert.equal(r[0].partes.find((p) => p.k === 'pl').percentil, 0);
  assert.equal(r[0].partes.find((p) => p.k === 'roe').situacao, 'não pontua');
  assert.ok(r[0].nota < r[1].nota);
  assert.equal(r[2].nota, null);
  assert.equal(M.ordenar(r, 'pl')[0].tk, 'OK');
  assert.equal(M.ordenar(r, 'nota').at(-1).tk, 'VAZIO');
});

test('REIT: hipoteca compara com hipoteca; fora da lista fica "Conferir"', () => {
  const hip = 'NLY AGNC STWD BXMT RITM ABR ARI DX'.split(' ');
  const r = M.pontuar([...hip, 'PLD', 'ZZZZ'].map((tk) => ({ tk, empresa: tk, preco: 10, volume: 2e6, pfco: 10, pvp: 1, dy: 5, divPl: 1, perf1a: 5 })), 'reit');
  assert.equal(r[0].grupo, 'REITs de hipoteca');
  assert.equal(r.at(-1).grupo, 'REITs de imóveis');
  assert.equal(r.at(-1).sub, 'Conferir');
  assert.equal(M.filtrar(r, 'galp').length, 1);
});

test('coletor grava coleta completa e não apaga a anterior quando vem incompleta', async () => {
  const C = await coletor();
  const saida = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'br-')), 'bdr-reit.json');
  const ok = await C.coletar({ saida, buscar: async (u, o) => resposta(u, o, 120) });
  assert.equal(ok.bdr.length, 120);
  assert.equal(ok.reit[0].pfco, 10);
  assert.equal(ok.bdr[0].volume, 4e6);
  assert.equal(ok.bdr[0].origem, null);
  const antes = fs.readFileSync(saida, 'utf8');
  await assert.rejects(C.coletar({ saida, buscar: async (u, o) => resposta(u, o, 120, { quebrada: true }) }), /incompleta/);
  await assert.rejects(C.coletar({ saida, buscar: async () => ({ ok: false, status: 429, text: async () => 'x' }) }), /429/);
  assert.equal(fs.readFileSync(saida, 'utf8'), antes);
});

test('coletor retira coluna opcional desconhecida', async () => {
  const C = await coletor();
  const r = await C.escanear('america', [], ['name', 'debt_to_equity'], async (u, o) => (o.body.includes('debt_to_equity')
    ? { ok: false, status: 400, text: async () => '{"error":"Unknown field \\"debt_to_equity\\""}' }
    : { ok: true, json: async () => ({ totalCount: 0, data: [] }) }));
  assert.deepEqual(r.cols, ['name']);
});

test('ganchos, e a tela em 390 px sem rolagem lateral, com busca e ordem', async () => {
  const ap = fs.readFileSync(path.join(RAIZ, 'src/analysis/analises-plus.js'), 'utf8');
  for (const t of ['data-ap-ranktipo="bdr"', 'data-ap-ranktipo="reit"', 'DiarioRankBdrReit?.view']) assert.ok(ap.includes(t), t);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.ok(fs.readFileSync(path.join(RAIZ, f), 'utf8').includes('src/analysis/rankings-bdr-reit-v1697.js'), f);
  const dados = { fonte: 'TradingView Scanner', atualizado_em: '2026-12-22T22:30:00Z', liquidez_minima: { bdr: 1e5, reit: 1e6 }, bdr: [bdr('AAPL34', { roe: 40 }), bdr('MSFT34')], reit: [] };
  await withApp(async (browser, url) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let pedidos = 0;
    await p.route(/bdr-reit\.json/, (r) => { pedidos++; r.fulfill({ json: dados }); });
    await p.route(/\/vazio$/, (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><meta name="viewport" content="width=device-width"><style>:root{--gf-l1:#1c1c1e;--gf-bd:#333;--gf-tx:#fff;--gf-tx2:#bbb;--gf-ac:#fff}body{margin:8px;background:#111}</style><div id="ap-root"></div>' }));
    await p.goto(url + '/vazio');
    await p.addScriptTag({ url: url + '/src/analysis/rankings-bdr-reit-v1697.js' });
    await p.evaluate(() => { document.getElementById('ap-root').innerHTML = window.DiarioRankBdrReit.view('bdr'); });
    await p.waitForSelector('[data-rbr-abre="AAPL34"]');
    assert.equal(await p.locator('[data-rbr-abre]').first().textContent(), 'AAPL34');
    await p.click('[data-rbr-abre="AAPL34"]');
    assert.match(await p.locator('.rbr-det').textContent(), /peso 25/);
    await p.fill('[data-rbr-q]', 'msft');
    assert.equal(await p.locator('[data-rbr-abre]').count(), 1);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await p.screenshot({ path: '/tmp/rbr-390.png' });
    assert.equal(pedidos, 1);
  });
});

test('BDR usa os múltiplos da ação de origem; o P/L 1.000 vezes maior da fonte não passa', async () => {
  const C = await import('../scripts/atualizar-bdr-reit.mjs'), cols = ['name', 'description', 'close', 'average_volume_30d_calc', 'price_earnings_ttm', 'return_on_equity', 'market_cap_basic'];
  const br = [{ d: ['NVDC34', 'NVIDIA Corporation Shs Unsponsored Brazilian Depository Receipt Repr 0.02083 Sh', 15.85, 1e7, 15850, 112, 1.9e13] }, { d: ['XYZW34', 'Sem Par Inc. Shs Unsponsored BDR', 10, 1e6, 17000, 20, 1e9] }, { d: ['BIAU39', 'iShares Gold Trust', 50, 1e6, null, null, null] }];
  const m = C.mapaOrigem([{ d: ['NVDA', 'NVIDIA Corporation', 1e8, 3.5e12, 30, .02, 41, 90] }]);
  const r = C.normalizarBdr(br, cols, m); assert.equal(r.length, 2);
  assert.deepEqual([r[0].origem, r[0].pl, r[0].roe, r[0].pvp, r[0].moedaValor], ['NVDA', 41, 90, 30, 'US$']); assert.equal(r[1].pl, null); assert.equal(r[1].origem, null);
  for (const [a, b] of [['Berkshire Hathaway Inc. B Unsponsored BDR', 'Berkshire Hathaway Inc. New'], ['JPMorgan Chase & Co. Shs Unsponsored', 'JP Morgan Chase & Co.'], ['Alphabet Inc Shs A Unsponsored', 'Alphabet Inc.']]) assert.equal(C.nomeBase(a), C.nomeBase(b));
});
