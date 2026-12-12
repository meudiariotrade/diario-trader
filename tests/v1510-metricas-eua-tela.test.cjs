'use strict';
/* v1510 — Tela das métricas de três fontes na ficha dos EUA: 390×844 (iPhone, também no WebKit quando instalado)
 * e 1440×900. Confere: altura igual antes e depois de os dados chegarem (sem tremor), nada estoura a largura com
 * todos os grupos abertos, toque de 40 px nos grupos, toda linha com fonte e data, e axe-core sem violações.
 * A rede externa é simulada com a resposta que o worker monta a partir de SEC, Finnhub e TradingView simulados. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SAIDA = path.join(ROOT, 'test-results');
const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };

async function servidor() {
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.resolve(ROOT, '.' + p);
    if (!f.startsWith(ROOT + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', TIPOS[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { base: 'http://127.0.0.1:' + srv.address().port, fechar: async () => { srv.closeAllConnections(); await new Promise((r) => srv.close(r)); } };
}

/* Resposta do worker montada pelo próprio módulo, com fontes simuladas. */
async function respostaWorker() {
  const M = await import('../cloudflare/diario-noticias/metricas-eua-v1510.mjs');
  const f0 = ['2024-09-29', '2025-09-27'], f1 = ['2023-10-01', '2024-09-28'];
  const fl = (a, b) => [{ start: f1[0], end: f1[1], val: b, form: '10-K', filed: '2024-11-01', accn: '0000320193-24-000123' }, { start: f0[0], end: f0[1], val: a, form: '10-K', filed: '2025-10-31', accn: '0000320193-25-000079' }];
  const sd = (a, b) => [{ end: f1[1], val: b, form: '10-K', filed: '2024-11-01', accn: '0000320193-24-000123' }, { end: f0[1], val: a, form: '10-K', filed: '2025-10-31', accn: '0000320193-25-000079' }];
  const u = (rows) => ({ units: { USD: rows } });
  const facts = { 'us-gaap': {
    Revenues: u(fl(416.2e9, 391.0e9)), CostOfRevenue: u(fl(220.9e9, 210.4e9)), OperatingIncomeLoss: u(fl(133.1e9, 123.2e9)), NetIncomeLoss: u(fl(112.0e9, 93.7e9)),
    ResearchAndDevelopmentExpense: u(fl(34.5e9, 31.4e9)), NetCashProvidedByUsedInOperatingActivities: u(fl(111.5e9, 118.3e9)), PaymentsToAcquirePropertyPlantAndEquipment: u(fl(12.7e9, 9.4e9)),
    WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: fl(15.0e9, 15.4e9) } }, Assets: u(sd(359.2e9, 365.0e9)), AssetsCurrent: u(sd(147.9e9, 152.9e9)),
    LiabilitiesCurrent: u(sd(165.6e9, 176.4e9)), Liabilities: u(sd(285.5e9, 308.0e9)), StockholdersEquity: u(sd(73.7e9, 57.0e9)), LongTermDebtNoncurrent: u(sd(78.3e9, 85.8e9)),
    LongTermDebtCurrent: u(sd(12.4e9, 10.9e9)), RetainedEarningsAccumulatedDeficit: u(sd(-14.3e9, -19.2e9)), CashAndCashEquivalentsAtCarryingValue: u(sd(35.9e9, 29.9e9)), InventoryNet: u(sd(5.7e9, 7.3e9)),
  } };
  const metric = {};
  for (const [, chave, unidade] of M.MAPA_FINNHUB) metric[chave] = unidade === '%' ? 12.34 : unidade === 'x' ? 1.234 : unidade === 'milhoes' ? 3_700_000 : unidade === 'milhoes_acoes' ? 52.1 : 123.45;
  Object.assign(metric, { grossMarginAnnual: 46.9, grossMarginTTM: 46.9, operatingMarginTTM: 31.9, '52WeekHighDate': '2025-12-03', '52WeekLowDate': '2025-04-08', revenueEmployeeTTM: 2_520_000 });
  const fetcher = async (url, init) => {
    if (url.includes('company_tickers')) return new Response(JSON.stringify({ 0: { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' } }));
    if (url.includes('companyfacts')) return new Response(JSON.stringify({ cik: 320193, facts }));
    if (url.includes('finnhub.io')) return new Response(JSON.stringify({ metric, series: { annual: { grossMargin: [{ period: '2025-09-27', v: 0.469 }] }, quarterly: {} } }));
    const cols = JSON.parse(init.body).columns;
    const tv = { gross_margin_ttm: 46.7, operating_margin_ttm: 31.8, net_margin_ttm: 26.9, return_on_assets: 31.2, return_on_equity: 151.9, quick_ratio: 0.77, current_ratio: 0.89, debt_to_equity: 1.23, enterprise_value_current: 3.75e12, total_revenue_ttm: 4.16e11, sector: 'Electronic Technology' };
    return new Response(JSON.stringify({ data: [{ s: 'NASDAQ:AAPL', d: cols.map((c) => tv[c] ?? null) }] }));
  };
  return M.coletar('AAPL', { token: 'chave-simulada-123', fetcher, agora: Date.now() });
}

const motores = [['chromium', chromium, { executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] }]];
if (fs.existsSync(webkit.executablePath())) motores.push(['webkit', webkit, {}]);

for (const [nomeMotor, motor, opcoes] of motores) {
  for (const vp of [{ nome: 'iphone', width: 390, height: 844 }, { nome: 'desktop', width: 1440, height: 900 }]) {
    test(`métricas EUA em ${vp.width}px no ${nomeMotor}: sem tremor, sem estouro, fonte em toda linha e acessível`, { timeout: 120000 }, async () => {
      const resposta = await respostaWorker();
      const srv = await servidor();
      const browser = await motor.launch({ headless: true, ...opcoes });
      try {
        const perfil = vp.nome === 'iphone' && nomeMotor === 'webkit' ? { ...devices['iPhone 13'] } : { viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 600 };
        const page = await browser.newPage({ ...perfil, serviceWorkers: 'block' });
        let liberar;
        const segura = new Promise((r) => { liberar = r; });
        await page.route('**/v1/metricas-eua**', async (r) => { await segura; await r.fulfill({ json: resposta }); });
        await page.route('**/tela-v1510', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Teste</title><link rel="stylesheet" href="/estilo-v560.css"><link rel="stylesheet" href="/analises.css"></head><body><main id="ap-root" class="ap-wrap" style="padding:12px"><h1 style="font-size:16px">AAPL</h1><div id="alvo"></div></main></body></html>' }));
        await page.goto(srv.base + '/tela-v1510');
        await page.addScriptTag({ url: srv.base + '/src/analysis/metricas-eua-v1510.js' });
        await page.evaluate(() => {
          window.__cls = 0;
          try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch (_) {}
          const desenhar = () => { const a = document.getElementById('alvo'); a.innerHTML = DiarioMetricasEua.htmlFicha('AAPL', { aoCarregar: () => { desenhar(); window.__pronto = true; } }); };
          localStorage.clear();
          desenhar();
        });
        const antes = await page.locator('.me-card').evaluate((el) => el.getBoundingClientRect().height);
        assert.equal(await page.locator('.me-card details.me-grupo').count(), 9);
        liberar();
        await page.waitForFunction(() => window.__pronto === true, null, { timeout: 15000 });
        const depois = await page.locator('.me-card').evaluate((el) => el.getBoundingClientRect().height);
        assert.ok(Math.abs(depois - antes) <= 1.5, `altura mudou ao carregar: ${antes} → ${depois}`);
        assert.equal(await page.locator('.me-card').getAttribute('aria-busy'), 'false');
        // Toque de 40 px em cada grupo.
        const alturas = await page.locator('.me-grupo > summary').evaluateAll((xs) => xs.map((x) => x.getBoundingClientRect().height));
        assert.ok(alturas.every((h) => h >= 40), 'grupo com toque menor que 40 px: ' + alturas.join(','));
        // Abre todos os grupos (como a pessoa faria) e confere o conteúdo.
        const n = await page.locator('.me-grupo > summary').count();
        for (let i = 0; i < n; i++) await page.locator('.me-grupo > summary').nth(i).click();
        await page.waitForFunction(() => document.querySelectorAll('.me-grupo[open] .me-lista').length === 9);
        const linhas = await page.locator('.me-li:not(.me-sem)').evaluateAll((xs) => xs.map((x) => ({ val: x.querySelector('.me-val')?.textContent || '', fonte: x.querySelector('.me-l2')?.textContent || '' })));
        assert.ok(linhas.length >= 60, 'poucas métricas na tela: ' + linhas.length);
        assert.ok(linhas.every((l) => l.val && /^(SEC|Finnhub|TradingView) · .*\d{2}\/\d{2}\/\d{4}/.test(l.fonte)), 'linha sem fonte e data: ' + JSON.stringify(linhas.find((l) => !/\d{2}\/\d{2}\/\d{4}/.test(l.fonte))));
        assert.ok(await page.locator('.me-div').count() >= 1, 'a diferença entre fontes aparece na linha');
        assert.match(await page.locator('.me-card').innerText(), /Piotroski F-score/);
        assert.match(await page.locator('.me-card').innerText(), /Altman Z/);
        const est = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth, fora = [];
          for (const el of document.querySelectorAll('.me-card *')) { const r = el.getBoundingClientRect(); if (r.width && r.right > vw + 1 && fora.length < 5) fora.push(el.className || el.tagName); }
          return { x: document.documentElement.scrollWidth - vw, fora };
        });
        assert.equal(est.x, 0, 'a página rola de lado');
        assert.deepEqual(est.fora, []);
        // Fechar e abrir de novo não desenha a lista duas vezes.
        await page.locator('.me-grupo > summary').first().click();
        await page.locator('.me-grupo > summary').first().click();
        assert.equal(await page.locator('.me-grupo').first().locator('.me-lista').count(), 1);
        if (nomeMotor === 'chromium') assert.equal(await page.evaluate(() => window.__cls), 0, 'houve deslocamento de layout');
        fs.mkdirSync(SAIDA, { recursive: true });
        await page.screenshot({ path: path.join(SAIDA, `v1510-metricas-eua-${nomeMotor}-${vp.width}.png`), fullPage: true });
        // axe-core (WCAG 2.1 AA) na seção, carregado do CDN público; sem rede, o teste avisa e segue.
        const axe = await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' }).then(() => true, () => false);
        if (axe) {
          const v = await page.evaluate(async () => (await axe.run('.me-card', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((x) => x.id + ': ' + x.nodes.length));
          assert.deepEqual(v, [], 'violações de acessibilidade');
        } else console.log('axe-core indisponível nesta rede; acessibilidade não conferida aqui');
      } finally {
        await browser.close();
        await srv.fechar();
      }
    });
  }
}
