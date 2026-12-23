'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const I = require('../src/shared/indicadores-grafico-v1715.js'), G = require('../src/shared/grafico-pro-v1715.js'), { withApp } = require('./helpers/app.cjs');
const perto = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), V = (c, i) => ({ t: i * 86400, o: c, h: c + 1, l: c - 1, c, v: 100 });

test('contas batem com valores conhecidos e feitos à mão', () => {
  // Exemplo clássico de Wilder publicado para IFR 14: 70,5 · 66,2 · 66,5 · 69,3 · 66,3 · 57,9.
  const p = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00, 46.03, 46.41, 46.22, 45.64], r = I.rsi(p, 14);
  assert.equal(r[13], null); [70.5, 66.2, 66.5, 69.3, 66.3, 57.9].forEach((x, i) => perto(r[14 + i], x, 0.3));
  assert.deepEqual(I.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]); assert.deepEqual(I.ema([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]); perto(I.wma([1, 2, 3], 3)[2], 14 / 6, 1e-9);
  const L = [2, 4, 4, 4, 5, 5, 7, 9].map(V), bb = I.calcular('bollinger', L, { n: 8, k: 2 }); assert.deepEqual(bb.map((s) => s[7]), [5, 9, 1]); // desvio padrão 2
  const vw = I.calcular('vwap', [{ t: 0, o: 1, h: 3, l: 1, c: 2, v: 10 }, { t: 1, o: 1, h: 6, l: 4, c: 5, v: 20 }, { t: 90000, o: 1, h: 9, l: 7, c: 8, v: 5 }], {}, { dia: (t) => Math.floor(t / 86400) })[0]; assert.deepEqual(vw, [2, 4, 8]); // zera no dia seguinte
  assert.deepEqual(I.calcular('obv', [5, 6, 5, 5].map(V), {})[0], [0, 100, 0, 0]);
});
test('todo indicador devolve séries do tamanho das velas, sem número inválido e sem olhar o futuro', () => {
  let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, L = []; let x = 50; for (let i = 0; i < 260; i++) { const a = x; x *= 1 + (rnd() - 0.5) * 0.04; L.push({ t: i * 86400, o: a, h: Math.max(a, x) * 1.01, l: Math.min(a, x) * 0.99, c: x, v: 1000 * rnd() }); }
  for (const [id, C] of Object.entries(I.CATALOGO)) { const o = I.calcular(id, L, I.padrao(id), { dia: (t) => t }), q = I.calcular(id, L.slice(0, 200), I.padrao(id), { dia: (t) => t }); assert.equal(o.length, C.S.length, id);
    o.forEach((v, k) => { assert.equal(v.length, 260, id); assert.ok(v.some((z) => z != null), id + ' vazio'); assert.ok(v.every((z) => z == null || Number.isFinite(z)), id); if (C.S[k].nome !== 'Chikou') for (let i = 0; i < 200; i++) assert.ok(v[i] === q[k][i] || Math.abs(v[i] - q[k][i]) < 1e-9, `${id} mudou o passado`); }); }
});
test('Fibonacci, posição, níveis e velas', () => {
  const f = (k, p) => Object.fromEntries(G.niveisFib(k, p.map((v) => ({ v })), [0, 0.382, 0.618, 1, 1.618]).map((x) => [x.r, +x.v.toFixed(4)]));
  assert.deepEqual(f('fibo', [100, 200]), { 0: 200, 0.382: 161.8, 0.618: 138.2, 1: 100, 1.618: 38.2 });
  assert.deepEqual(f('expansao', [100, 200]), { 0: 100, 0.382: 138.2, 0.618: 161.8, 1: 200, 1.618: 261.8 });
  assert.equal(f('extensao', [100, 200, 150])[1.618], 311.8);
  assert.deepEqual(G.lerNiveis('38,2 61.8%; 100 x'), [0.382, 0.618, 1]);
  assert.deepEqual(G.conta([{ v: 100 }, { v: 95 }, { v: 115 }]).vezes, 3);
  const dia = Date.UTC(2026, 11, 23, 13) / 1000, d = G.preparar([[dia, 10, 11, 9, 10, 5], [dia + 3600, 10, 12, 9, 11, 9], [dia - 86400, 0, 1, 1, 1, 1]], 'D'); assert.equal(d.length, 1); assert.equal(d[0].c, 11); assert.equal(d[0].t % 86400, 0);
  assert.equal(G.preparar([[dia, 10, 11, 9, 10, 5]], '5m')[0].t, dia - 10800); // hora de Brasília
  assert.deepEqual(G.limpaDes([{ k: 'nada', p: [{ t: 1, v: 1 }] }, { k: 'texto', p: [{ t: 1, v: null }] }, { k: 'texto', p: [{ t: 1, v: 2 }] }]).length, 1);
});
test('entra no app, fica fora do Terminal e não consulta o Supabase', () => {
  const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), s = le('src/shared/grafico-pro-v1715.js'); assert.doesNotMatch(s, /supabase\.co|createClient/); assert.match(s, /attributionLogo: true/);
  for (const f of ['indicadores-grafico-v1715.js', 'grafico-pro-v1715.js']) { assert.ok(le('src/index.html').includes(f)); assert.ok(le('src/service-worker.js').includes(f)); } assert.doesNotMatch(le('src/terminal.html'), /grafico-pro-v1715/);
});
test('celular: abre, desenha no toque, guarda por ativo, minimiza e avisa referência', { timeout: 90000 }, () => withApp(async (b, base) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await c.newPage(), er = []; p.on('pageerror', (e) => er.push(e.message));
  await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  await p.evaluate(() => { const o = window.fetch; window.fetch = (u, x) => { if (!/\/v1\/candles/.test(String(u))) return o(u, x); const k = [], w = /WIN/.test(u); for (let i = 0; i < 400; i++) { const a = 30 + Math.sin(i / 9) * 4; k.push([1748000000 + i * 86400, a, a + 1, a - 1, a + 0.4, 1000]); } return Promise.resolve(new Response(JSON.stringify({ candles: k, proxy: w, simbolo: w ? '^BVSP' : 'x', nota: w ? 'Ibovespa à vista' : '' }))); }; });
  const abre = async (sym) => { await p.evaluate((s) => DiarioGraficoRapido.abrir({ sym: s, nome: s }), sym); await p.waitForFunction(() => DiarioGraficoPro.aberto?._G.ser); };
  await abre('PETR4'); assert.equal(await p.locator('.gpr-ref').isVisible(), false); const cx = await p.locator('.gpr-tela').boundingBox();
  for (const [k, pts] of [['tendencia', [[60, 250], [220, 200]]], ['fibo', [[90, 260], [250, 190]]], ['resistencia', [[150, 180]]]]) { await p.locator('[data-gpr="des"]').tap(); await p.locator(`.gpr-grade [data-gpr-tool="${k}"]`).tap(); for (const [x, y] of pts) { await p.touchscreen.tap(cx.x + x, cx.y + y); await p.waitForTimeout(60); } }
  assert.deepEqual(await p.evaluate(() => DiarioGraficoPro.aberto._G.des.map((x) => x.k + x.p.length)), ['tendencia2', 'fibo2', 'resistencia1']);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.locator('[data-gpr="fechar"]').tap(); assert.equal(await p.locator('#gp1715').count(), 0); await abre('VALE3'); assert.equal(await p.evaluate(() => DiarioGraficoPro.aberto._G.des.length), 0);
  await abre('PETR4'); assert.equal(await p.evaluate(() => DiarioGraficoPro.aberto._G.des.length), 3); assert.equal(await p.locator('#gp1715').count(), 1);
  await abre('WINFUT'); await p.locator('.gpr-ref').waitFor(); assert.match(await p.locator('.gpr-ref').innerText(), /REFERÊNCIA/); assert.deepEqual(er, []);
}));
test('PC: indicador, tempo gráfico, arrastar, desfazer, apagar e Esc', { timeout: 90000 }, () => withApp(async (b, base) => {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), er = []; p.on('pageerror', (e) => er.push(e.message)); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
  await p.evaluate(() => { const o = window.fetch; window.fetch = (u, x) => { if (!/\/v1\/candles/.test(String(u))) return o(u, x); const st = /5m/.test(u) ? 900 : 86400, k = []; for (let i = 0; i < 400; i++) { const a = 30 + Math.sin(i / 9) * 4; k.push([1748000000 + i * st, a, a + 1, a - 1, a + 0.4, 1000]); } return Promise.resolve(new Response(JSON.stringify({ candles: k }))); }; DiarioGraficoPro.abrir({ sym: 'PETR4' }); });
  await p.waitForFunction(() => DiarioGraficoPro.aberto?._G.ser); await p.locator('[data-gpr="ind"]').click(); await p.locator('.gpr-busca').fill('ifr'); await p.locator('[data-gpr-add="ifr"]').click(); assert.equal(await p.evaluate(() => DiarioGraficoPro.aberto._G.chart.panes().length), 2);
  const cx = await p.locator('.gpr-tela').boundingBox(), xy = (x, y) => [cx.x + x, cx.y + y]; await p.locator('.gpr-rail [data-gpr-tool="tendencia"]').click(); await p.mouse.click(...xy(500, 300)); await p.mouse.click(...xy(800, 200));
  const le = () => p.evaluate(() => { const x = DiarioGraficoPro.aberto._G.des[0]; return x && JSON.stringify(x.p); }), a = await le(), m = await p.evaluate(() => { const g = DiarioGraficoPro.aberto, q = g._G.des[0].p; return [(g._x(q[0].t) + g._x(q[1].t)) / 2, (g._y(q[0].v) + g._y(q[1].v)) / 2]; });
  await p.mouse.move(...xy(...m)); await p.mouse.down(); await p.mouse.move(...xy(m[0] + 60, m[1] + 40), { steps: 5 }); await p.mouse.up(); const d = await le(); assert.notEqual(d, a);
  const inc = (s) => { const q = JSON.parse(s); return q[1].v - q[0].v; }; perto(inc(a), inc(d), 1e-6); await p.keyboard.press('Control+z'); assert.equal(await le(), a);
  await p.mouse.click(...xy(...m)); await p.keyboard.press('Delete'); assert.equal(await le(), undefined);
  await p.locator('[data-gpr-tf="15m"]').click(); await p.waitForFunction(() => DiarioGraficoPro.aberto._G.times[1] - DiarioGraficoPro.aberto._G.times[0] === 900);
  await p.keyboard.press('Escape'); assert.equal(await p.locator('#gp1715').count(), 0); assert.deepEqual(er, []);
}));
