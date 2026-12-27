/* v1751 — Dividendo anunciado e pago lado a lado; a nota do Brasil usa o pago (o mesmo do teste histórico); toda ação do Terminal com ficha oficial. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { withApp } = require('./helpers/app.cjs');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8'), F = require('../src/shared/dados-certificados-v1699.js'), I = require('../src/analysis/screeners-inteligencia.js'), CM = require('../src/shared/carteiras-modelo-v1703.js');
const LX = JSON.parse(ler('dados-publicos/fundamentos-complemento-br.json')).rows, FX = JSON.parse(ler('dados-publicos/fiscal-dados.json')).br, dia = '2026-12-26';
const cert = (t) => { const r = LX.find((x) => x.ticker === t); return F.aplicar(r, FX[t], { preco: r.preco_referencia, hoje: dia }); };
test('o pago sai do fluxo de caixa sobre o valor de mercado', () => {
  let n = 0; for (const r of LX) { const f = FX[r.ticker]; if (!f) continue; const c = cert(r.ticker); if (c.dividendo_pago == null) continue; const por = f.unit && f.acoes > 0 ? f.dvd * f.unit / f.acoes / r.preco_referencia * 100 : null, cap = (f.dvd / c.fiscal.cap) * 100, perto = (x) => x != null && Math.abs(c.dividendo_pago - x) < 0.02 * Math.max(1, c.dividendo_pago); assert.ok(perto(por) || perto(cap) || f.acoes_fre > 0, r.ticker); assert.ok(c.dividendo_pago <= 45); n++; }
  assert.ok(n > 150, String(n));
});
test('cada classe usa o próprio preço: ON e PN da mesma empresa ficam na proporção dos preços', () => {
  const p = (t) => LX.find((x) => x.ticker === t).preco_referencia; for (const [a, b] of [['CMIG3', 'CMIG4'], ['PETR3', 'PETR4'], ['BALM3', 'BALM4'], ['ITUB3', 'ITUB4']]) assert.ok(Math.abs((cert(a).dividendo_pago * p(a)) / (cert(b).dividendo_pago * p(b)) - 1) < 0.01, a);
});
test('com muitos sócios de controladas, o pago não aparece e diz o motivo', () => {
  const r = LX.find((x) => x.ticker === 'WEGE3'), f = { ...FX.WEGE3, plm: FX.WEGE3.pl * 0.3 }, c = F.aplicar(r, f, { preco: r.preco_referencia, hoje: dia });
  assert.equal(c.dividendo_pago ?? null, null); assert.match(JSON.stringify(c.fiscal), /sócios de empresas controladas/); assert.match(F.dividendos(c).texto, /^Dividendo pago sem número/);
});
test('explicação só quando os dois são bem diferentes, para os dois lados', () => {
  assert.equal(F.dividendos({ dividend_yield: 4, dividendo_pago: 5 }).difere, false); assert.equal(F.dividendos({ dividend_yield: 4 }).difere, false);
  assert.match(F.dividendos({ dividend_yield: 2.4, dividendo_pago: 7.2 }).texto, /^Pagou 7,2%.*anunciou só 2,4%/); assert.match(F.dividendos({ dividend_yield: 12.5, dividendo_pago: 6.3 }).texto, /^Anunciou 12,5%.*pagou só 6,3%/); assert.match(F.dividendos({ dividend_yield: 0, dividendo_pago: 5 }).texto, /anunciou só 0,0%/);
});
test('a nota do Brasil usa o pago; sem ele, o anunciado; os EUA não mudam', () => {
  const div = (r) => I.diagnostics('BR', r).parts.find((p) => p.id === 'dividendos').score, b = cert('VALE3');
  assert.equal(div({ ...b, dividendo_pago: 6, dividend_yield: 1 }), 60); assert.equal(div({ ...b, dividendo_pago: null, dividend_yield: 3 }), 30);
  assert.ok(!I.weights.US.some((g) => g.fields.includes('dividendo_pago'))); assert.match(ler('scripts/backtest-nota-carteira.mjs'), /dividend_yield: Number\.isFinite\(e\.dvd\) \? div\(e\.dvd, cap\)/);
});
test('regras das escolhas e fórmulas com versão nova', () => { assert.equal(CM.REGRAS_VERSAO, 'C1751.1'); assert.equal(F.FORMULAS_VERSAO, 'F1754.1'); });
test('toda ação líquida da B3 tem ficha oficial', () => { const sem = LX.filter((r) => +r.liquidez_diaria_brl >= 1e6 && !FX[r.ticker]).map((r) => r.ticker); assert.deepEqual(sem, []); for (const t of ['SAPR4', 'LOGG3', 'SMFT3', 'KLBN3', 'KLBN4']) assert.ok(FX[t], t); });
test('a ronda diária cobre as ações que só existem no Terminal', async () => {
  const M = await import('../scripts/fiscal-dados.mjs'); assert.equal(typeof M.fichasExtras, 'function'); const f = M.lerFontes(), e = M.fichasExtras({ WEGE3: {} }, [{ ticker: 'WEGE3' }, { ticker: 'SAPR4' }], f, dia); assert.deepEqual(Object.keys(e), ['SAPR4']); assert.ok(e.SAPR4.dvd > 0);
});
const H = { 'access-control-allow-origin': '*' };
for (const [w, h] of [[1440, 900], [390, 844]]) test(`telas em ${w} px: FICHA, BQ e RV mostram os dois e a FICHA explica`, { timeout: 150000 }, async () => withApp(async (b, base) => {
  const cx = await b.newContext({ viewport: { width: w, height: h } }), p = await cx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  const velas = Array.from({ length: 300 }, (_, i) => { const c = 50 + (i % 17) / 3; return { t: Math.floor(Date.now() / 1000) - (300 - i) * 86400, o: c, h: c + 1, l: c - 1, c, v: 1e6 }; });
  await p.route((x) => !x.href.startsWith(base), (r) => { if (/candles/.test(r.request().url())) return r.fulfill({ json: { candles: velas }, headers: H }); const f = /dados-publicos\/([\w./-]+)/.exec(r.request().url()), c = f && path.join(R, 'dados-publicos', f[1]); return c && fs.existsSync(c) ? r.fulfill({ path: c, headers: H }) : r.abort(); });
  const C = cert('VALE3'), n = (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), foto = process.env.FOTOS;
  const abre = async (fn, re) => { await p.goto(`${base}/terminal.html?fn=${fn}&tk=VALE3`); await p.waitForFunction((q) => new RegExp(q, 'i').test(document.body.innerText), re, { timeout: 40000 }); await p.waitForTimeout(1200); if (foto) await p.screenshot({ path: `${foto}/dv-${fn}-${w}.png`, fullPage: true }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); return p.evaluate(() => document.body.innerText); };
  const fi = await abre('FICHA', 'Pagou 1\\d,\\d% do preço'); assert.ok(fi.includes(n(C.dividendo_pago, 2) + '%') && fi.includes(n(C.dividend_yield, 2) + '%')); assert.match(fi, /Dividendo anunciado 12m/i); assert.match(fi, /Dividendo pago 12m/i);
  const bq = await abre('BQ', 'Dividendo pago, 12 meses'); assert.ok(bq.includes(n(C.dividendo_pago, 1) + '%') && bq.includes(n(C.dividend_yield, 1) + '%'));
  const rv = await abre('RV', 'Div\\. pago'); assert.ok(rv.includes(n(C.dividendo_pago, 1) + '%')); assert.deepEqual(erros, []); await cx.close();
}));
