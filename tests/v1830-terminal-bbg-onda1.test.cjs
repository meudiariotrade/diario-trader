'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = path.resolve(__dirname, '..');
const bbg = require(path.join(ROOT, 'src/navigation/terminal-bbg-pro-v1830.js'));

test('SKEW: Black-Scholes + bisection IV round-trip e leitura real de PETR4', () => {
  const S = 40, K = 42, T = 45 / 365, r = 0.1375, sigma = 0.36;
  const cPx = bbg.bsPrice('C', S, K, T, r, sigma);
  const pPx = bbg.bsPrice('P', S, K, T, r, sigma);
  const ivC = bbg.solveImpliedVol('C', cPx, S, K, T, r);
  const ivP = bbg.solveImpliedVol('P', pPx, S, K, T, r);
  assert.ok(Math.abs(ivC - sigma) < 1e-4, `Call IV esperada ${sigma}, obtida ${ivC}`);
  assert.ok(Math.abs(ivP - sigma) < 1e-4, `Put IV esperada ${sigma}, obtida ${ivP}`);

  const petr = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/opcoes-b3/PETR4.json'), 'utf8'));
  const res = bbg.analisarSkew(petr.series, petr.spot, 0.1375, petr.data);
  assert.ok(res.vencimentos.length >= 2, 'PETR4 deve ter >= 2 vencimentos com IV válida');
  const first = res.vencimentos[0];
  assert.ok(first.ivAtm > 10 && first.ivAtm < 120, `IV ATM fora do intervalo plausível: ${first.ivAtm}`);
  assert.ok(res.termStructure.length >= 2, 'Estrutura a termo deve ter >= 2 pontos');
  assert.ok(['Contango', 'Backwardation', 'Neutra'].includes(res.estrutura.regime));
});

test('CORR: Pearson exato e detector de quebra de correlação (30d vs 252d)', () => {
  const n = 260;
  const retA = new Map();
  const retB = new Map();
  const retC = new Map();
  for (let i = 0; i < n; i++) {
    const d = `2026-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`;
    const v = Math.sin(i * 0.37) * 0.02 + Math.cos(i * 0.13) * 0.01;
    retA.set(d, v);
    retB.set(d, v * 1.15); // correlação +1
    // C: positivamente correlacionado por 225 dias, inverte nos últimos 35 dias -> quebra forte
    retC.set(d, i < n - 35 ? v : -v);
  }
  const m = bbg.calcularMatrizCorrelacao({ A: retA, B: retB, C: retC }, 90);
  assert.ok(m.matriz.A.B.r > 0.999, `Esperado r ~ 1, obtido ${m.matriz.A.B.r}`);
  assert.ok(m.quebras.some((q) => (q.a === 'A' && q.b === 'C') || (q.a === 'C' && q.b === 'A')), 'Deve detectar quebra A x C');
  const qAC = m.quebras.find((q) => (q.a === 'A' && q.b === 'C') || (q.a === 'C' && q.b === 'A'));
  assert.ok(qAC.delta <= -1.2, `Delta esperado < -1.2, obtido ${qAC.delta}`);
});

test('YAS: Duration, Convexidade, DV01 e choques reais sobre ntnb-tesouro.json', () => {
  const nt = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/ntnb-tesouro.json'), 'utf8'));
  assert.ok(Array.isArray(nt.titulos) && nt.titulos.length > 0);
  const t0 = nt.titulos[0];
  const calc = bbg.calcTituloRendaFixa({ pu: t0.puCompra, taxaAnualPct: t0.taxaCompra, anosAteVenc: 5, cupomAnualPct: 0 });
  assert.ok(calc.durMacaulay > 4.9 && calc.durMacaulay < 5.1, `Zero-cupom 5a deve ter Macaulay ~ 5, obtido ${calc.durMacaulay}`);
  assert.ok(calc.durModificada < calc.durMacaulay && calc.durModificada > 4.0);
  assert.ok(calc.convexidade > 20, `Convexidade esperada > 20, obtida ${calc.convexidade}`);
  assert.ok(calc.dv01 > 0);
  const chUp = calc.choques.find((q) => q.bps === 100);
  const chDn = calc.choques.find((q) => q.bps === -100);
  assert.ok(chUp.pctExato < 0 && chDn.pctExato > 0, 'Alta de juros derruba PU; queda eleva PU');
  assert.ok(Math.abs(chDn.pctExato) > Math.abs(chUp.pctExato), 'Convexidade positiva torna ganho maior que perda para choque simétrico');
});

test('BQL: parser recursivo seguro (zero eval) em Ações B3 e FIIs B3', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/navigation/terminal-bbg-pro-v1830.js'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  assert.equal(/\beval\s*\(/.test(src), false, 'Proibido usar eval()');
  assert.equal(/\bnew\s+Function\b/.test(src), false, 'Proibido usar new Function()');

  const rawAcoes = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/fundamentos-complemento-br.json'), 'utf8')).rows;
  const acoes = rawAcoes.map(bbg.mapAcaoRow);
  const hits = bbg.filtrarBql(acoes, 'ROIC > 15 AND EV_EBITDA > 0 AND EV_EBITDA < 8 AND DIV_EBITDA < 2.5', 'acoes');
  assert.ok(hits.length > 0, 'Preset Qualidade + Barato deve retornar ações reais');
  assert.ok(hits.every((r) => r.ROIC > 15 && r.EV_EBITDA > 0 && r.EV_EBITDA < 8 && r.DIV_EBITDA < 2.5));

  const hitsArith = bbg.filtrarBql(acoes, '(PL + PVP) > 0 AND (PL + PVP) < 10 AND DY >= 5', 'acoes');
  assert.ok(hitsArith.every((r) => r.PL + r.PVP > 0 && r.PL + r.PVP < 10 && r.DY >= 5));

  const rawFiis = JSON.parse(fs.readFileSync(path.join(ROOT, 'dados-publicos/fiis.json'), 'utf8')).rows;
  const fiis = rawFiis.map(bbg.mapFiiRow);
  const hitsFii = bbg.filtrarBql(fiis, 'PVP < 1 AND DY >= 8', 'fiis');
  assert.ok(hitsFii.length > 0 && hitsFii.every((r) => r.PVP < 1 && r.DY >= 8));

  // Segurança: rejeita código arbitrário / campos desconhecidos
  assert.throws(() => bbg.parseBql('process.exit(1)', bbg.BQL_CAMPOS_ACOES));
  assert.throws(() => bbg.parseBql('alert(1)', bbg.BQL_CAMPOS_ACOES));
  assert.throws(() => bbg.parseBql('CAMPO_INEXISTENTE > 10', bbg.BQL_CAMPOS_ACOES));
  assert.throws(() => bbg.parseBql('PL > 5 AND (PVP < 2', bbg.BQL_CAMPOS_ACOES));
});

/* Teste E2E real no Chrome quando CHROMIUM_PATH estiver disponível */
const CHROME = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '');
let playwright = null;
try { playwright = require('playwright'); } catch { /* opcional */ }

test('E2E Chrome: SKEW, YAS e BQL renderizam dados reais em Desktop e Mobile sem erros', { skip: !(CHROME && playwright) }, async () => {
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

      // 1. SKEW (PETR4)
      await page.goto(`http://127.0.0.1:${port}/terminal.html?fn=SKEW&tk=PETR4`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => (document.getElementById('bbg-workspace')?.textContent || '').includes('Smile / Skew por Strike'), { timeout: 15000 });
      const skewTxt = await page.locator('#bbg-workspace').textContent();
      assert.ok(skewTxt.includes('IV ATM'), `${label} SKEW deve exibir IV ATM`);
      assert.equal(skewTxt.includes('NaN'), false, `${label} SKEW não pode conter NaN`);
      const svgCount = await page.locator('#bbg-workspace svg').count();
      assert.ok(svgCount >= 2, `${label} SKEW deve renderizar 2 SVGs (Smile + Term Structure)`);
      const ovSkew = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(ovSkew <= 2, `${label} SKEW overflow horizontal: ${ovSkew}px`);

      // 2. YAS
      await page.evaluate(() => window.DiarioTerminalProApp.execCommand('YAS'));
      await page.waitForFunction(() => (document.getElementById('bbg-workspace')?.textContent || '').includes('Duration Modificada'), { timeout: 15000 });
      const yasTxt = await page.locator('#bbg-workspace').textContent();
      assert.ok(yasTxt.includes('DV01') && yasTxt.includes('Convexidade'), `${label} YAS deve exibir DV01 e Convexidade`);
      assert.equal(yasTxt.includes('NaN'), false, `${label} YAS não pode conter NaN`);

      // 3. BQL (Ações + FIIs)
      await page.evaluate(() => window.DiarioTerminalProApp.execCommand('BQL'));
      await page.waitForFunction(() => (document.getElementById('bbg-workspace')?.textContent || '').includes('Parser seguro'), { timeout: 15000 });
      const bqlRows = await page.locator('#bbg-workspace tbody tr').count();
      assert.ok(bqlRows > 0, `${label} BQL deve listar ações reais`);
      await page.click('[data-bql-uni="fiis"]');
      await page.waitForFunction(() => (document.getElementById('bbg-workspace')?.textContent || '').includes('FIIs B3'), { timeout: 5000 });
      const fiiRows = await page.locator('#bbg-workspace tbody tr').count();
      assert.ok(fiiRows > 0, `${label} BQL FIIs deve listar FIIs reais`);

      assert.deepEqual(errs, [], `${label} não deve ter pageerror`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
});
