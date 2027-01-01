'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = path.resolve(__dirname, '..');
const bbg2 = require(path.join(ROOT, 'src/navigation/terminal-bbg-pro-v1831.js'));

test('ERN: evolução trimestral real (YoY, QoQ, margens) em PETR4 (CVM) e AAPL (SEC)', () => {
  const fc = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/fichas-completas-br.json'), 'utf8'));
  const petr = fc.empresas[fc.tickers.PETR4];
  const res = bbg2.analisarTrimestres(petr.tri);
  assert.ok(res.lista.length >= 4, 'PETR4 deve ter >= 4 trimestres na CVM');
  const ult = res.resumo.ultimo;
  assert.ok(ult.rec > 0 && Number.isFinite(ult.mLiq));
  assert.match(ult.rotulo, /^[1-4]T\d{2}$/);

  const sec = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/sec-12m.json'), 'utf8'));
  const aapl = sec.empresas.AAPL;
  const resUs = bbg2.analisarTrimestres(aapl.tri);
  assert.ok(resUs.lista.length >= 2, 'AAPL deve ter trimestres na SEC');
});

test('SPLC: quebra de receita por linha de negócio em PETR4 soma 100%', () => {
  const seg = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/receita-segmentos-br.json'), 'utf8'));
  const pId = seg.tickers.PETR4;
  const res = bbg2.analisarSegmentos(seg.empresas[pId]);
  assert.ok(res.negocios && res.negocios.itens.length >= 2, 'PETR4 deve ter >= 2 linhas de negócio');
  const somaPct = res.negocios.itens.reduce((s, x) => s + x.pct, 0);
  assert.ok(Math.abs(somaPct - 100) < 0.01, `Soma dos segmentos deve ser ~100%, obtido ${somaPct}`);
});

test('Marcadores GIP: coleta eventos reais D (Dividendos), B (Balanços) e C (Fed) para PETR4', () => {
  const provHist = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/proventos-historico-br.json'), 'utf8'));
  const provB3 = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/proventos-b3.json'), 'utf8'));
  const fichasBr = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/fichas-completas-br.json'), 'utf8'));
  const balancos = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/balancos-calendario.json'), 'utf8'));
  const macroEua = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/macro-eua-90.json'), 'utf8'));

  const evs = bbg2.coletarEventosAtivo('PETR4', { provHist, provB3, fichasBr, balancos, macroEua });
  const tipos = new Set(evs.map((e) => e.tipo));
  assert.ok(tipos.has('D'), 'Deve conter eventos D (Dividendos/JCP)');
  assert.ok(tipos.has('B'), 'Deve conter eventos B (Balanços)');
  assert.ok(tipos.has('C'), 'Deve conter eventos C (Fed FOMC)');
  assert.ok(evs.every((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.d)), 'Todas as datas devem ser ISO AAAA-MM-DD');
});

const CHROME = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '');
let playwright = null;
try { playwright = require('playwright'); } catch { /* opcional */ }

test('E2E Chrome: ERN, SPLC e botão Eventos no GIP funcionam em Desktop e Mobile sem erros', { skip: !(CHROME && playwright) }, async () => {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const clean = (req.url || '/').split('?')[0].replace(/^\/+/, '');
    const file = path.join(ROOT, clean || 'terminal.html');
    if (file.startsWith(ROOT) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const browser = await playwright.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });

  try {
    for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
      const ctx = await browser.newContext({ viewport });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));

      // 1. ERN (PETR4)
      await page.goto(`http://127.0.0.1:${port}/terminal.html?fn=ERN&tk=PETR4`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => (document.getElementById('bbg-workspace')?.textContent || '').includes('Histórico Trimestral Completo'), { timeout: 15000 });
      const ernTxt = await page.locator('#bbg-workspace').textContent();
      assert.ok(ernTxt.includes('Margem Líquida'), `${label} ERN deve exibir Margem Líquida`);
      assert.equal(ernTxt.includes('NaN'), false, `${label} ERN não pode conter NaN`);
      const ovErn = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(ovErn <= 2, `${label} ERN overflow horizontal: ${ovErn}px`);

      // 2. SPLC (PETR4)
      await page.evaluate(() => window.DiarioTerminalProApp.execCommand('PETR4 SPLC'));
      await page.waitForFunction(() => (document.getElementById('bbg-workspace')?.textContent || '').includes('Receita por Linha de Negócio'), { timeout: 15000 });
      const splcTxt = await page.locator('#bbg-workspace').textContent();
      assert.ok(splcTxt.includes('PRIO3') && splcTxt.includes('Sensibilidades Macro'), `${label} SPLC deve exibir pares diretos e sensibilidades macro`);
      assert.equal(splcTxt.includes('NaN'), false, `${label} SPLC não pode conter NaN`);
      const ovSplc = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(ovSplc <= 2, `${label} SPLC overflow horizontal: ${ovSplc}px`);

      // 3. GIP Eventos toggle
      await page.evaluate(() => window.DiarioTerminalProApp.execCommand('PETR4 GIP'));
      await page.waitForSelector('[data-toggle-ev="1"]', { timeout: 10000 });
      const evOn = await page.locator('[data-toggle-ev="1"]').evaluate((el) => el.classList.contains('on'));
      assert.equal(evOn, true, `${label} botão Eventos deve iniciar ligado`);
      await page.click('[data-toggle-ev="1"]');
      const evOff = await page.locator('[data-toggle-ev="1"]').evaluate((el) => el.classList.contains('on'));
      assert.equal(evOff, false, `${label} botão Eventos deve alternar para desligado`);

      assert.deepEqual(errs, [], `${label} não deve ter pageerror`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
});
