'use strict';
/* v1725 — Forex: lote pelo risco e força das moedas. EUA: prévia da inflação, bolsa cara ou barata, grandes fundos e Reddit. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { withApp } = require('./helpers/app.cjs');
const J = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '../dados-publicos', f), 'utf8')), perto = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b);
const FX = require('../src/operations/forex-lote-v1725.js'), F = require('../scripts/fundos-13f.cjs'), R = require('../scripts/radar-eua.cjs');

test('lote: o risco nunca passa do pedido, em par direto, com iene e em ouro', () => {
  const e = FX.lote({ entrada: 1.17423, stop: 1.1692, risco: 100, contrato: 1e5, cambio: 1, alav: 100, base: 1.17423 }); assert.equal(e.lotes, 0.19); perto(e.risco, 95.57, 0.01); perto(e.margem, 223.1, 0.01); assert.equal(e.lado, 'C'); perto(e.alvo2, 1.18429, 1e-6);
  const y = FX.lote({ entrada: 157, stop: 157.5, risco: 100, contrato: 1e5, cambio: 1 / 157, alav: 2, base: 1 }); assert.equal(y.lado, 'V'); assert.equal(y.lotes, 0.31); perto(y.margem, 15500, 0.01);
  const o = FX.lote({ entrada: 4500, stop: 4490, risco: 50, contrato: 100, cambio: 1, alav: 100 }); assert.equal(o.lotes, 0.05); perto(o.risco, 50); perto(o.margem, 225);
  for (let r = 5; r < 900; r += 7) { const x = FX.lote({ entrada: 1.1, stop: 1.0963, risco: r, contrato: 1e5, cambio: 1, alav: 30 }); if (x.lotes) assert.ok(x.risco <= r + 1e-6); }
  perto(FX.lote({ entrada: 4500, stop: 4400, risco: 50, contrato: 100, cambio: 1, alav: 1 }).minimo, 100); assert.ok(FX.lote({ entrada: 1, stop: 1, risco: 1, contrato: 1, cambio: 1 }).igual); assert.ok(FX.lote({ entrada: NaN, stop: 1, risco: 1, contrato: 1, cambio: 1 }).falta);
});
test('número digitado: vírgula, ponto e milhar', () => { assert.equal(FX.num('1,1692'), 1.1692); assert.equal(FX.num('1.1692'), 1.1692); assert.equal(FX.num('4.500,50'), 4500.5); assert.ok(Number.isNaN(FX.num(''))); });
test('força das moedas: só o dólar sobe, ele lidera e as outras empatam; falta um par, não inventa', () => {
  const v = { EURUSD: -1, GBPUSD: -1, AUDUSD: -1, NZDUSD: -1, USDJPY: 100 / 99, USDCHF: 100 / 99, USDCAD: 100 / 99 }, l = FX.forca((p) => v[p] * 1);
  assert.equal(l[0].m, 'USD'); assert.equal(l.length, 8); for (const x of l.slice(1)) perto(x.v, -1 / 7, 0.002); assert.equal(FX.forca((p) => (p === 'EURUSD' ? NaN : 0)), null);
});
const lin = (n, c, v, q, x = '') => `<ns1:infoTable><ns1:nameOfIssuer>${n}</ns1:nameOfIssuer><ns1:cusip>${c}</ns1:cusip><ns1:value>${v}</ns1:value><ns1:sshPrnamt>${q}</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType>${x}</ns1:infoTable>`;
test('13F: soma linhas do mesmo papel, separa opções e não confunde desdobramento com compra', () => {
  const g = F.ler13f(lin('ALLY', '02005N100', 100, 10) + lin('ALLY', '02005N100', 50, 5) + lin('ALLY', '02005N100', 999, 9, '<ns1:putCall>Put</ns1:putCall>')); assert.deepEqual([g.papeis.length, g.papeis[0].q, g.papeis[0].v, g.opcoes], [1, 15, 150, 999]);
  const c = F.comparar([{ c: 'A', q: 100, v: 1000 }, { c: 'B', q: 5, v: 50 }], [{ c: 'A', q: 10, v: 1000 }, { c: 'C', q: 1, v: 7 }]); perto(c.l[0].d, 0); assert.equal(c.l[1].novo, 1); assert.equal(c.saiu[0].c, 'C');
  assert.equal(F.chave('SEAGATE TECHNOLOGY HLDNGS PL'), F.chave('Seagate Technology Holdings PLC'));
});
test('fundos publicados: mesmo trimestre, pesos em ordem e soma coerente', () => {
  const d = J('fundos-13f.json'); assert.ok(Object.keys(d.fundos).length >= 12);
  for (const [k, f] of Object.entries(d.fundos)) { assert.equal(f.tri, d.tri, k); assert.ok(f.entregue > f.tri, k); assert.ok(f.h.every((x, i) => !i || x.v <= f.h[i - 1].v), k); assert.ok(f.h.reduce((s, x) => s + x.p, 0) <= 100.5, k); for (const x of f.compras || []) assert.ok(x.m > 0); for (const x of f.vendas || []) assert.ok(x.m < 0); }
  for (const o of d.juntos) assert.ok(!o.comprou.some((k) => o.vendeu.includes(k)), o.t);
});
test('prévia da inflação: usa o último valor antes do oficial e bate com o CPI do FRED', () => {
  const g = { chart: { subcaption: '2026-6' }, categories: [{ category: [{ label: '06/01' }, { label: 'CPI', vline: 'true' }, { label: '06/02' }, { label: '07/14' }] }], dataset: [{ seriesname: 'CPI Inflation', data: [{ value: '0.1' }, { value: '0.2' }, { value: '' }] }, { seriesname: 'Actual CPI Inflation', data: [{ value: '' }, { value: '' }, { value: '0.4' }] }] }, m = R.lerMes(g); assert.deepEqual([m.cpi.p, m.cpi.a, m.cpi.d], [0.2, 0.4, '06/02']);
  const d = J('radar-eua.json').prev, x = J('macro-eua-90.json').series.CPIAUCSL, i = (s) => (Number(s.slice(0, 4)) - 1988) * 12 + Number(s.slice(5)) - 1; let n = 0;
  const base = J('macro-eua-90.json').base.slice(0, 4); for (const [mes, , of] of d.cpi.saiu.slice(-12)) { const k = i(mes) - (Number(base) - 1988) * 12 - x.i, a = x.s[k], b = x.s[k - 1]; if (a > 0 && b > 0) { n++; perto((a / b - 1) * 100, of, 0.12); } } assert.ok(n >= 8, 'meses comparados: ' + n);
  assert.ok(d.cpi.acerto.perto <= d.cpi.acerto.n && d.cpi.aberto.length >= 1);
});
test('bolsa cara ou barata: posição na história e retornos com amostra à vista', () => {
  const d = J('radar-eua.json').caro; assert.ok(d.cape.pct >= 0 && d.cape.pct <= 100 && d.cape.v > 5 && d.buffett.v > 30); assert.ok(d.depois.caro1.n >= 12 && d.depois.resto10.n > 1000 && d.depois.caro10.de);
  assert.deepEqual(R.posicao([['a', 1], ['b', 2], ['c', 3], ['d', 3]]), { d: 'd', v: 3, de: 'a', media: 2.25, mediana: 2.5, pct: 100 });
});
test('Reddit: gíria e palavra comum não viram ação', () => {
  const { l, fora } = R.filtrar([{ ticker: 'DTE', name: 'DTE', mentions: 50 }, { ticker: 'NVDA', name: 'NVIDIA', mentions: 9, mentions_24h_ago: 3 }, { ticker: 'XXXX', name: 'x', mentions: 1 }], { DTE: {}, NVDA: { nome: 'NVIDIA', w: 1 } }); assert.deepEqual([l.map((x) => x.t), fora], [['NVDA'], ['DTE']]); assert.ok(J('radar-eua.json').red.l.length >= 25);
});
test('telas: Forex calcula, Pulso e Fluxo mostram os blocos, sem rolagem lateral', { timeout: 150000 }, () => withApp(async (browser, base) => {
  const r = J('radar-eua.json'), dados = { prev: r.prev, caro: r.caro, red: r.red, fun: J('fundos-13f.json') };
  for (const [w, tema] of [[390, 'light'], [1440, 'dark']]) {
    const p = await browser.newPage({ viewport: { width: w, height: 860 } }), erros = []; p.on('pageerror', (e) => { if (!/localStorage/.test(e.message)) erros.push(e.message); });
    await p.addInitScript((t) => { try { localStorage.setItem('diario-theme', JSON.stringify(t)); localStorage.setItem('diario-ed24', JSON.stringify({ ab: { forca: false, prev: true, caro: true, red: true, fun: true } })); } catch { /* quadro sem armazenamento */ } }, tema);
    await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.evaluate((x) => Object.assign(DiarioEuaPorDentro._dados, x), dados);
    const cabe = async (n) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-ed24] .ed-tb')].every((e) => e.scrollWidth <= e.clientWidth + 1)), true, n + ' ' + w), vai = async (t) => { await p.evaluate((x) => { DiarioRotas.navigate('mercado'); MKT.tab = x; render(); }, t); await p.waitForTimeout(500); };
    await vai('lab'); assert.match(await p.textContent('[data-ed24="prev"]'), /deve sair em/); assert.match(await p.textContent('[data-ed24="caro"]'), /Não serve para marcar topo/); await p.click('[data-ed-caro="pib"]'); await cabe('pulso');
    await vai('fl'); await p.selectOption('#ed-fundo', 'TCI'); assert.match(await p.textContent('[data-ed24="fun"]'), /Chris Hohn/); await p.click('[data-ed-fun="venda"]'); await cabe('fluxo'); assert.doesNotMatch(await p.textContent('#app'), /undefined|NaN/);
    await p.evaluate(() => { CQ.d.fx = { items: [], itens: [['EURUSD', 1.17423, 0.31], ['GBPUSD', 1.3441, -0.12], ['USDJPY', 157.34, 0.42], ['USDCHF', 0.7901, -0.2], ['USDCAD', 1.4012, 0.05], ['AUDUSD', 0.6612, -0.33], ['NZDUSD', 0.5811, -0.4]].map(([s, px, d1]) => ({ s: 'FX:' + s, px, d1, m1: d1 })) }; DiarioRotas.navigate('ops'); }); await p.waitForTimeout(500);
    for (const t of ['EUA/FX', 'Forex']) { await p.evaluate((x) => [...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.trim() === x)?.click(), t); await p.waitForTimeout(600); }
    await p.fill('#fxl-st', '1,1692'); assert.match(await p.textContent('#fxl-out'), /Compra de0,19 lote/); assert.match(await p.textContent('#fxl-forca'), /EURJPY, em alta/); assert.equal(await p.locator('.fxl-todos[open]').count(), 0); assert.ok(await p.evaluate(() => document.documentElement.scrollHeight) < 3000); await cabe('forex');
    assert.deepEqual(erros.filter((x) => !/demonstrativ/.test(x)), []); await p.close();
  }
}));
