'use strict';
// v1527: gráfico da ficha EUA contra o S&P 500 (não o CDI), 5 anos reais, carregamento que nunca fica preso,
// e os dados que faltavam no PDF comparativo (momentum, margem EBITDA, proventos por ano).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const ROOT = path.join(__dirname, '..');
const an = fs.readFileSync(path.join(ROOT, 'src/analysis/analises.js'), 'utf8');

function pipeline() {
  const src = fs.readFileSync(path.join(ROOT, 'scripts/screeners-publicos-v897.cjs'), 'utf8')
    .replace('module.exports={', 'module.exports={enrichBRFromCvm,momentumDeFechamentos,momentumYahoo,');
  const m = { exports: {} };
  const req = (x) => require(x.startsWith('../') ? path.join(ROOT, x.slice(3)) : x);
  const cwd = process.cwd();
  process.chdir(ROOT);
  try { new Function('require', 'module', 'exports', '__dirname', src)(req, m, m.exports, path.join(ROOT, 'scripts')); } finally { process.chdir(cwd); }
  return m.exports;
}

test('momentum 12-1 medido pelos fechamentos diários (sem o último mês)', () => {
  const { momentumDeFechamentos } = pipeline();
  const dia = 86400, fim = Date.parse('2026-12-11T20:00:00Z') / 1000, ts = [], cl = [];
  for (let i = 400; i >= 0; i--) { ts.push(fim - i * dia); cl.push(i >= 365 ? 100 : i >= 30 ? 120 : 200); }
  // 12 meses atrás = 100; 1 mês atrás = 120 → +20% (a alta do último mês fica de fora).
  assert.equal(momentumDeFechamentos(ts, cl), 20);
  assert.equal(momentumDeFechamentos(ts.slice(-100), cl.slice(-100)), null, 'menos de 200 pregões: sem número');
});

test('momento do Yahoo só para quem ficou sem momentum e grava a fonte', async () => {
  const { momentumYahoo } = pipeline();
  const rows = [{ ticker: 'PRIO3', momentum_12_1: null }, { ticker: 'PETR4', momentum_12_1: 5 }];
  const orig = global.fetch, pedidos = [];
  const fim = Math.floor(Date.now() / 1000), ts = [], close = [];
  for (let i = 400; i >= 0; i--) { ts.push(fim - i * 86400); close.push(i >= 365 ? 50 : 55); }
  global.fetch = async (u) => { pedidos.push(String(u)); return new Response(JSON.stringify({ chart: { result: [{ timestamp: ts, indicators: { quote: [{ close }] } }] } }), { status: 200 }); };
  try {
    const r = await momentumYahoo('BR', rows);
    assert.equal(r.alvo, 1);
    assert.equal(r.updates, 1);
  } finally { global.fetch = orig; }
  assert.match(pedidos[0], /PRIO3\.SA\?range=14mo&interval=1d/);
  assert.equal(rows[0].momentum_12_1, 10);
  assert.match(rows[0].momentum_fonte, /Yahoo Finance/);
  assert.equal(rows[1].momentum_12_1, 5);
});

test('CVM: margem EBITDA do mesmo exercício e proventos pagos por ano (Bazin hist.)', () => {
  const { enrichBRFromCvm } = pipeline();
  const cvm = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/cvm-historico.json'), 'utf8'));
  const cn = cvm.tickers.PETR4, a = cvm.empresas[cn].a, anos = Object.keys(a).sort(), ult = a[anos.at(-1)];
  const rows = [{ ticker: 'PETR4' }, { ticker: 'ITUB4' }];
  const cwd = process.cwd(); process.chdir(ROOT);
  try { enrichBRFromCvm(rows); } finally { process.chdir(cwd); }
  const esperado = +(((ult.ebit + Math.abs(ult.da)) / ult.rec) * 100).toFixed(2);
  assert.equal(rows[0].margem_ebitda, esperado);
  assert.match(rows[0].margem_ebitda_fonte, /^CVM DFP \d{4} · \(EBIT \+ D&A\)/);
  assert.ok(Array.isArray(rows[0].dividendos_anuais) && rows[0].dividendos_anuais.length >= 3);
  const anosLista = rows[0].dividendos_anuais.map((x) => x.ano);
  anosLista.forEach((x, i) => i && assert.equal(x - anosLista[i - 1], 1, 'anos seguidos'));
  const I = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));
  assert.ok(I.valuationBR({ ...rows[0], preco_referencia: 40, dividend_yield: 9 }).methods.bazinDinamico > 0, 'Bazin hist. deixa de ser N/D');
  assert.equal(rows[1].margem_ebitda, undefined, 'banco sem EBIT não ganha margem EBITDA');
});

test('sem score salvo não aparece "modelo antigo"; PDF diz "Sem proventos" em vez de N/D', () => {
  const I = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));
  const d = I.diagnostics('BR', { ticker: 'PRIO3', roe: 21, roic: 12, pl: 7, ev_ebitda: 4, fcf_yield: -11, dividend_yield: 0 });
  const txt = JSON.stringify(d);
  assert.match(txt, /Score indisponível/);
  assert.doesNotMatch(txt, /Modelo antigo/);
  const rel = fs.readFileSync(path.join(ROOT, 'src/analysis/screeners-relatorio.js'), 'utf8');
  assert.match(rel, /semProv\?'Sem proventos'/);
  assert.match(rel, /semProv\?'DY 12m = 0%'/);
});

test('ligações: S&P 500 nos EUA, CDI no Brasil, 5 anos com recuo para 2 anos e "Tentar de novo"', () => {
  assert.match(an, /m==='us'\?' vs\. S&amp;P 500 \(USD\)':' vs\. CDI Acumulado \(BCB SGS 4391\)'/);
  assert.match(an, /for\(const iv of \['1d5a','1d'\]\)/);
  assert.match(an, /us\?velas1527\('SPX'\)/);
  assert.match(an, /data-scr1388-retry="1"/);
  assert.match(an, /catch\(e\)\{falha\(/);
  const cand = fs.readFileSync(path.join(ROOT, 'cloudflare/diario-noticias/candles.mjs'), 'utf8');
  assert.match(cand, /'1d5a': \{ intervalo: '1d', range: '5y'/);
});

const now = Math.floor(Date.now() / 1000);
const velas = (k) => Array.from({ length: 900 }, (_, i) => [now - (900 - i) * 86400 * 2, 0, 0, 0, 100 * (1 + k * i / 900), 1]);
const usRow = { ticker: 'MPC', name: 'Marathon Petroleum', preco_referencia: 180, forward_pe: 8.1, roe: 72.5, roic: 27.5, total_shareholder_yield: 6, score_quant_us: 90, sector: 'Energy' };
const snapUS = { ok: true, market: 'US', pipeline_origin: 'github-actions-public', universe_complete: true, universe_rows: [usRow], rows: [usRow], last_update: new Date().toISOString(), total: 1 };
const brRows = [{ ticker: 'PETR4', empresa: 'Petrobras', setor: 'Energia', preco_referencia: 40, pl: 4, pvp: 1, dividend_yield: 9, roe: 30, score_quant_br: 8, market_cap: 5e11, liquidez_diaria_brl: 1e9 }];
const snapBR = { ok: true, market: 'BR', universe_complete: true, universe_rows: brRows, rows: brRows, pipeline_origin: 'github-actions-public', last_update: new Date().toISOString(), total: 1, coverage: { com_score: 1 } };

async function abrirMPC(browser, base, candlesOk) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), erros = [], pedidos = [];
  p.on('pageerror', (e) => erros.push(e.message));
  const h = (r) => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*' };
    if (u.includes('/v1/screeners')) return r.fulfill({ json: /market=US/i.test(u) ? snapUS : snapBR, headers: cors });
    if (u.includes('/v1/candles')) {
      pedidos.push(u);
      if (!candlesOk) return r.fulfill({ status: 502, json: { error: 'x' }, headers: cors });
      return r.fulfill({ json: { simbolo: 'x', candles: velas(/ativo=SPX/.test(u) ? 0.5 : 1) }, headers: cors });
    }
    return r.abort();
  };
  await p.route('**/v1/screeners**', h);
  await p.route('**/v1/candles**', h);
  await p.route('https://**', h);
  await p.goto(base + '/');
  await p.waitForTimeout(2500);
  await p.evaluate(() => DiarioRotas.navigate('analises'));
  await p.waitForTimeout(600);
  await p.evaluate(async () => { await DiarioAnalisesPlus.carregarUS(true); });
  await p.evaluate(() => DiarioAnalisesPlus.abrirFicha('MPC'));
  await p.waitForFunction(() => { const b = document.querySelector('[data-scr1388-cdi-box] [data-scr1388-svg]'); return b && !/Carregando/.test(b.textContent); }, null, { timeout: 30000 });
  return { p, erros, pedidos };
}

test('tela 390: ficha MPC compara com o S&P 500 e nunca fica em "Carregando…"', { timeout: 150000 }, async () => withApp(async (browser, base) => {
  const ok = await abrirMPC(browser, base, true);
  const txt = await ok.p.evaluate(() => document.querySelector('[data-scr1388-cdi-box]').textContent);
  assert.match(txt, /MPC vs\. S&P 500 \(USD\)/);
  assert.match(txt, /S&P 500: \+/);
  assert.doesNotMatch(txt, /CDI/);
  assert.ok(ok.pedidos.some((u) => /ativo=SPX&intervalo=1d5a/.test(u)));
  assert.equal(await ok.p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(ok.erros, []);
  await ok.p.close();
  const ruim = await abrirMPC(browser, base, false);
  const t2 = await ruim.p.evaluate(() => document.querySelector('[data-scr1388-cdi-box]').textContent);
  assert.match(t2, /indisponível para MPC agora/);
  assert.match(t2, /Tentar de novo/);
  assert.ok(ruim.pedidos.some((u) => /intervalo=1d$/.test(u)), 'tenta 2 anos quando 5 anos falha');
  assert.deepEqual(ruim.erros, []);
}));
