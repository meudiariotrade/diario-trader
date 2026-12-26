'use strict';
/* v1724 — EUA por dentro: largura do S&P, compras de diretores (Formulário 4), ETFs (N-PORT) e a nova tentativa dos IPOs. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const R = path.resolve(__dirname, '..'), J = (f) => JSON.parse(fs.readFileSync(path.join(R, 'dados-publicos', f), 'utf8'));
const M = require('../src/market/eua-por-dentro-v1724.js'), I = require('../scripts/insiders-mercado.cjs'), T = require('../scripts/etf-eua.cjs');

test('largura: conta subidas, médias e máximas de cada pregão', async () => {
  const { largura } = await import('../scripts/atualizar-minervini-sp500.mjs');
  const serie = (f) => Array.from({ length: 300 }, (_, i) => { const c = f(i); return { t: Date.UTC(2025, 0, 1) + i * 864e5, o: c, h: c, l: c, c, v: 1 }; });
  const l = largura([{ candles: serie((i) => 100 + i) }, { candles: serie((i) => 500 - i) }], 10);
  assert.equal(l.length, 10); assert.deepEqual(l.at(-1).slice(1), [2, 1, 1, 1, 1, 1, 1]);
});
test('largura publicada bate com a lista das 500 ações do mesmo pregão', () => {
  const d = J('sp500-largura.json'), m = J('minervini-sp500.json'); assert.ok(d.dias.length >= 200); const u = d.dias.at(-1); assert.ok(u[2] + u[3] <= u[1] && u[1] > 450);
  assert.equal(d.setores.reduce((s, x) => s + x[1], 0), u[1]); assert.equal(d.setores.reduce((s, x) => s + x[3], 0), u[4]);
  if (m.fechamento === d.fechamento) assert.ok(Math.abs(m.ativos.filter((a) => a.score !== null && a.preco > a.mm200).length - u[5]) <= 2);
});
const F4 = (tk, cod, q, p, fim, extra = '') => `<SEC-DOCUMENT><ownershipDocument><issuer><issuerCik>1</issuerCik><issuerTradingSymbol>${tk}</issuerTradingSymbol></issuer><reportingOwner><rptOwnerName>SILVA ANA</rptOwnerName><isDirector>0</isDirector><isOfficer>1</isOfficer><officerTitle>Chief Executive Officer</officerTitle></reportingOwner>${extra}<nonDerivativeTable><nonDerivativeTransaction><transactionDate><value>2026-12-22</value></transactionDate><transactionCode>${cod}</transactionCode><transactionShares><value>${q}</value></transactionShares><transactionPricePerShare><value>${p}</value></transactionPricePerShare><sharesOwnedFollowingTransaction><value>${fim}</value></sharesOwnedFollowingTransaction></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>`;
test('Formulário 4: compra a mercado, cargo, aumento da posição; bônus e exercício ficam de fora', () => {
  assert.deepEqual(I.lerFormulario(F4('ABC', 'P', 1000, 50, 3000)), [{ c: 'P', tk: 'ABC', d: '2026-12-22', nome: 'SILVA ANA', r: 'ceo', q: 1000, p: 50, usd: 50000, mais: 50 }]);
  assert.equal(I.lerFormulario(F4('ABC', 'S', 10, 5, 0, '<aff10b5One>1</aff10b5One>'))[0].plano, 1);
  for (const c of ['A', 'M', 'F', 'G']) assert.deepEqual(I.lerFormulario(F4('ABC', c, 10, 5, 10)), []); assert.deepEqual(I.lerFormulario(F4('NONE', 'P', 10, 5, 10)), []);
  const idx = '4                A   1  20261223    edgar/data/1/0000921895-26-003389.txt\n4      B  2 20261223    edgar/data/2/0000921895-26-003389.txt\n4/A   C 3 20261223 edgar/data/3/0000921895-26-003390.txt'; assert.equal(I.formularios(idx).length, 1);
  assert.equal(I.urlIndice('2026-12-23').endsWith('/2026/QTR4/form.20261223.idx'), true);
});
test('Formulário 4: compra repetida conta uma vez e preço impossível fica de fora', () => {
  const x = { c: 'P', tk: 'ABC', d: '2026-12-22', q: 10, p: 50, usd: 500 }; assert.equal(I.semRepetir([x, { ...x, nome: 'outro' }]).length, 1);
  assert.deepEqual(I.semTransferencia([x, { ...x, c: 'S', nome: 'fundo dela' }, { ...x, tk: 'XYZ' }]).map((y) => y.tk), ['XYZ']);
  assert.equal(I.lerFormulario(F4('ABC', 'P', 10, 5, 10).replace('SILVA ANA', 'BAKER BROS. ADVISORS LP'))[0].r, 'fun');
  const { ok, fora } = I.conferir([x, { ...x, p: 5000 }, { ...x, tk: 'SEMCOT' }], { ABC: { px: 52, mc: 1e9 } }); assert.deepEqual([ok.length, fora.length], [1, 1]);
});
test('dados de diretores: datas, valores e cotação coerentes', () => {
  const d = J('insiders-eua.json'); const lidos = Object.values(d.dias).filter((x) => x.f > 0); assert.ok(lidos.length >= 10 && !d.linhas.some((x) => x.c === 'P' && d.linhas.some((y) => y.c === 'S' && y.tk === x.tk && y.d === x.d && y.p === x.p))); assert.ok(d.linhas.length > 50);
  for (const x of d.linhas) { assert.ok(d.dias[x.e] && d.nomes[x.tk] && x.usd >= (x.c === 'P' ? 25e3 : 1e6) && x.d <= x.e, JSON.stringify(x)); assert.ok(Math.abs(x.usd / x.q - x.p) <= 0.011 + x.p / x.q, JSON.stringify(x)); }
});
test('ETFs: todas as carteiras fecham e os pesos estão em ordem', () => {
  const d = J('etf-eua.json'); assert.ok(Object.keys(d.etfs).length >= T.TODOS.length * 0.8);
  for (const [t, e] of Object.entries(d.etfs)) { const s = e.h.reduce((a, x) => a + x[1], 0); assert.ok(e.soma <= 103 && s <= 104 && s > 20, t + ' ' + s); assert.ok(e.h.every((x, i) => !i || x[1] <= e.h[i - 1][1]), t); assert.ok(e.data > '2026-01-01', t); }
  assert.ok(d.etfs.SPY.h.length > 490); const g = M.iguais(d.etfs.SPY, d.etfs.VOO); assert.ok(g.pct > 95, 'SPY e VOO seguem o mesmo índice: ' + g.pct); assert.equal(M.iguais(d.etfs.EWZ, d.etfs.SMH).pct < 1, true); assert.equal(M.etfsDe(d, 'NVDA')[0].peso >= M.etfsDe(d, 'NVDA')[1].peso, true);
});
test('vários comprando: só a partir de 3 pessoas da diretoria', () => {
  const b = (nome, r) => ({ c: 'P', tk: 'ABC', nome, r, q: 10, p: 5, usd: 50, d: '2026-12-22' }), d = { linhas: [b('a', 'ceo'), b('b', 'con'), b('c', 'dez')] };
  assert.equal(M.listaInsiders(d, { tipo: 'grupo' }).length, 0); assert.equal(M.listaInsiders(d, { tipo: 'grupo', fundos: true })[0].n, 3); assert.equal(M.listaInsiders(d).length, 2);
});
test('IPOs: a rodada seguinte só pede o que falhou', () => {
  const s = fs.readFileSync(path.join(R, 'scripts/atualizar-ipos-eventos.mjs'), 'utf8'), y = fs.readFileSync(path.join(R, '.github/workflows/ipos-eventos-dados.yml'), 'utf8');
  assert.match(s, /usa\('us_ipos'/); assert.equal((y.match(/- cron:/g) || []).length, 3); const u = J('ipos-eventos.json').us_ipos;
  assert.ok(u.itens.length > 0 && Date.now() - Date.parse(u.coletado_em) < 7 * 864e5, 'fonte fora do ar guarda o último dado bom, até 7 dias'); // v1731: a Nasdaq caiu uma noite e travava a publicação
});
test('tela: blocos no Pulso e no Fluxo, sem rolagem lateral, no claro e no escuro', { timeout: 120000 }, () => withApp(async (browser, base) => {
  const d = { forca: J('sp500-largura.json'), ins: J('insiders-eua.json'), etf: J('etf-eua.json') };
  for (const [w, tema] of [[390, 'light'], [1440, 'dark']]) {
    const p = await browser.newPage({ viewport: { width: w, height: 860 } }); await p.addInitScript((t) => { try { localStorage.setItem('diario-theme', JSON.stringify(t)); localStorage.setItem('diario-ed24', JSON.stringify({ ab: { forca: true, ins: true, etf: true } })); } catch { /* quadro de fora */ } }, tema);
    await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.evaluate((x) => Object.assign(DiarioEuaPorDentro._dados, x), d);
    const vai = async (t) => { await p.evaluate((x) => { DiarioRotas.navigate('mercado'); MKT.tab = x; render(); }, t); await p.waitForTimeout(500); };
    await vai('lab'); assert.equal(await p.locator('[data-ed24]').count(), 3); assert.match(await p.textContent('[data-ed24="forca"]'), /subiram/);
    await vai('fl'); assert.equal(await p.locator('[data-ed24]').count(), 5); const no = await p.evaluateHandle(() => document.querySelector('[data-ed24="etf"] table')); await p.evaluate(() => DiarioEuaPorDentro.montar()); assert.equal(await no.evaluate((e) => e.isConnected), true, 'redesenho não refaz o bloco');
    await p.fill('#ed-tk', 'aapl'); await p.press('#ed-tk', 'Enter'); assert.match(await p.textContent('[data-ed24="etf"]'), /AAPL está em \d+ dos/);
    for (const k of ['comp', 'lista']) { await p.click(`[data-ed-etf="${k}"]`); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-ed24] .ed-tb')].every((e) => e.scrollWidth <= e.clientWidth + 1)), true, k); }
    await vai('cq'); assert.equal(await p.locator('[data-ed24]').count(), 0); await p.close();
  }
}));
test('PC: lugar da barra de rolagem reservado, a busca do cabeçalho não anda', () => {
  assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'grafite-v1674.css'), 'utf8'), /@media \(min-width:1100px\)\{html\.gf1674\{overflow-y:scroll\}\}/);
});
