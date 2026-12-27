/* v1751 — Terminal com os números certificados (iguais aos do Research) e a aula "como ler uma empresa", com toda conta falada refeita. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { withApp } = require('./helpers/app.cjs');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8'), V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), F = require('../src/shared/dados-certificados-v1699.js');
const D = JSON.parse(ler('cursos/videoaulas/dados/tela-empresa-base.json')), A = JSON.parse(ler('src/studies/videoaulas/tela-empresa.json')), a = D.anos, u = D.doze, bi = (x) => x / 1e9, perto = (x, y, f = 0.051) => assert.ok(Math.abs(x - y) <= f, `${x} ≠ ${y}`);
test('aula Empresa: gerada, 3 perguntas, 8 minutos ou mais, limite por bloco e na lista do site', () => {
  assert.equal(JSON.stringify(A), G.montar('tela-empresa')); const seg = A.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.2; assert.ok(seg > 480 && seg < 780, seg / 60 + ' min');
  assert.ok(A.blocos.every((b) => V.texto(b).length <= 1750)); assert.equal(A.blocos.filter((b) => b.q).length, 3); assert.ok(ler('publication.manifest.json').includes('src/studies/videoaulas/tela-empresa.json'));
});
test('lucro, preço, margem e caixa da WEG', () => {
  perto(bi(a[2020].luc), 2.4); perto(bi(a[2025].luc), 6.8); perto((a[2025].luc / a[2020].luc - 1) * 100, 183, 0.6); const p = (k) => (D.plFimDoAno[k] * a[k].luc) / a[2025].acoes; perto((p(2025) / p(2020) - 1) * 100, 28, 0.6);
  perto(bi(a[2016].rec), 9.4); perto(bi(a[2020].rec), 17.5); perto(bi(a[2025].rec), 40.8); perto(bi(u.rec), 40.7); perto((a[2016].luc / a[2016].rec) * 100, 12, 0.06); perto((a[2025].luc / a[2025].rec) * 100, 16.6); for (const [k, v] of [[2023, 5.9], [2024, 6.3]]) perto(bi(a[k].luc), v); perto(bi(u.luc), 6.7);
  perto(bi(a[2025].fco), 6.5); perto(bi(u.fco), 6.1); perto(bi(u.capex), 3.1); perto(bi(u.fco - u.capex), 3); perto(bi(u.cx), 6.3); perto(bi(u.div), 3.8); perto(((a[2025].luc / a[2016].luc) ** (1 / 9) - 1) * 100, 22, 0.1);
});
test('maior acionista da WEG tem mais da metade', () => { const x = JSON.parse(ler('dados-publicos/fichas-extras-br.json')), m = x.empresas[x.tickers.WEGE3].acionistas[0]; assert.ok(m.pct > 50 && m.ctrl); });
test('onde engana: ROE sobe com o patrimônio caindo; dividendo pago e anunciado', () => {
  perto((a[2024].luc / a[2024].pl) * 100, 27.3); perto((a[2025].luc / a[2025].pl) * 100, 36.5); perto((a[2025].luc / a[2024].luc - 1) * 100, 7, 0.3); perto(bi(D.plTri['2025-09-30']), 23.4); perto(bi(D.plTri['2025-12-31']), 18.6); assert.ok(D.plTri.luc4t25 > 0);
  perto((u.dvd / D.certificado.valor_mercado_brl) * 100, 2.0); perto(D.certificado.dividend_yield, 0.85, 0.006);
});
test('múltiplos certificados, pares, valor e alvos', () => {
  const c = D.certificado, g = [c, ...Object.values(D.pares)], med = (k, pos) => { const v = g.map((x) => x[k]).filter((x) => x != null && (!pos || x > 0)).sort((x, y) => x - y); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
  perto(c.pl, 31.5); perto(c.pvp, 9.9); perto(c.roe, 31.4); perto(c.ev_ebitda, 22, 0.1); perto(c.margem_liquida, 15.4); perto(med('pl', 1), 12.8); perto(med('roe'), 12.2); perto(med('margem_liquida'), 6.4); assert.ok(c.div_liq_ebitda < 0);
  const { base, g: cr, ke, p, cap } = D.wacc, val = (x) => { let f = base, v = 0; const k = ke / 100, pp = p / 100; for (let i = 1; i <= 10; i++) { f *= 1 + (i <= 5 ? x / 100 : x / 100 + ((pp - x / 100) * (i - 5)) / 5); v += f / (1 + k) ** i; } return v + (f * (1 + pp)) / (k - pp) / (1 + k) ** 10; };
  perto((val(cr) / cap) * D.preco, 5.47, 0.02); perto(val(D.wacc.embute) / cap, 1, 0.01); perto((D.anr.medio / D.preco - 1) * 100, 29, 0.5); assert.deepEqual([D.alvos.length, D.alvos.filter((x) => x[1] > x[2]).length], [72, 71]); assert.equal(Math.max(...D.btst.estrategias.map((x) => x[2])), 30); assert.equal(D.btst.passou, 0);
});
const H = { 'access-control-allow-origin': '*' };
for (const [w, h] of [[1440, 900], [390, 844]]) test(`Terminal em ${w} px: FICHA, RV e BQ iguais à ficha certificada; textos em português; botão da aula`, { timeout: 150000 }, async () => withApp(async (b, base) => {
  const LX = JSON.parse(ler('dados-publicos/fundamentos-complemento-br.json')).rows, FX = JSON.parse(ler('dados-publicos/fiscal-dados.json')).br, W = LX.find((r) => r.ticker === 'WEGE3'), C = F.aplicar(W, FX.WEGE3, { preco: W.preco_referencia }), n = (v, c = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  for (const ok of [false, true]) {
    const cx = await b.newContext({ viewport: { width: w, height: h } }), p = await cx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message)); await p.addInitScript((ok) => localStorage.setItem('va1718:vozes', JSON.stringify({ 'tela-empresa': { ok, v: {} } })), ok);
    await p.route((x) => !x.href.startsWith(base), (r) => { const x = r.request().url(); if (x.endsWith('aulas-voz/indice.json')) return r.fulfill({ json: { aulas: { 'tela-empresa': { ok, v: {} } } }, headers: H }); const f = /dados-publicos\/([\w./-]+)/.exec(x)?.[1]; return f && fs.existsSync(path.join(R, 'dados-publicos', f)) ? r.fulfill({ path: path.join(R, 'dados-publicos', f), contentType: 'application/json', headers: H }) : r.abort(); });
    const abre = async (fn) => { await p.goto(`${base}/terminal.html?fn=${fn}&tk=WEGE3`); await p.waitForFunction((fn) => { const x = document.body.innerText; return fn === 'FICHA' ? /ROE/i.test(x) && /P\/VP/.test(x) : fn === 'FA' ? /Receita/.test(x) : /WEGE3/.test(x) && /P\/VP|Alvo|Comunicados/i.test(x); }, fn, { timeout: 25000 }); await p.waitForTimeout(500); return (await p.locator('body').innerText()).replace(/\s+/g, ' '); };
    const fi = await abre('FICHA'); if (w > 800) { assert.ok(fi.includes(n(C.roe) + '%'), 'ROE certificado na FICHA'); assert.ok(fi.includes(n(C.dividend_yield) + '%'), 'dividendo certificado na FICHA'); assert.match(fi, /Bens de capital/); assert.doesNotMatch(fi, /Producer Manufacturing/); }
    const rv = await abre('RV'); assert.ok(rv.includes(n(C.roe, 1) + '%') && rv.includes(n(C.ev_ebitda, 1)), 'RV certificada');
    const bt = p.locator('[data-videoaula="tela-empresa"]:visible'); assert.equal(await bt.count(), ok ? 1 : 0); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (ok) { const q = await bt.boundingBox(); assert.ok(q.height >= (w > 800 ? 26 : 40) && q.x >= 0 && q.x + q.width <= w, JSON.stringify(q)); const an = await abre('ANR'); assert.match(an, /de 1 \(compra\) a 5 \(venda\)/); const fa = await abre('FA'); assert.match(fa, /Lucro dos sócios da empresa/); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-fa-${w}.png` }); await abre('RV'); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-rv-${w}.png` }); await bt.click(); await p.waitForFunction(() => DiarioVideoaula.estado?.id === 'tela-empresa'); if (w > 800) { await abre('FICHA'); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-ficha.png` }); } }
    assert.deepEqual(erros, []); await cx.close();
  }
}));
