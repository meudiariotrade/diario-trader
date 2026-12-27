/* v1757 — Aula "Terminal: o mundo na sua ação": toda conta falada refeita com o retrato congelado, e o botão nas telas do mundo. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { withApp } = require('./helpers/app.cjs');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8'), V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs');
const D = JSON.parse(ler('cursos/videoaulas/dados/tela-mundo-base.json')), A = JSON.parse(ler('src/studies/videoaulas/tela-mundo.json')), perto = (x, y, f = 0.051) => assert.ok(Math.abs(x - y) <= f, `${x} ≠ ${y}`);
const px = (k, d) => D.precos[k].filter((x) => x[0] <= d).at(-1)[1], vr = (k, a, b) => (px(k, b) / px(k, a) - 1) * 100, nav = (k, d) => D.navios[k].s.find((x) => x[0] === d)[1], ano = (k, y) => { const s = D.navios[k].s.filter((x) => x[0].startsWith(y)); return s.reduce((q, x) => q + x[1], 0) / s.length; };
test('aula Mundo: gerada, 3 perguntas, 8 minutos ou mais, limite por bloco e na lista do site', () => {
  assert.equal(JSON.stringify(A), G.montar('tela-mundo')); const seg = A.blocos.reduce((s, b) => s + V.texto(b).length, 0) / 14.2; assert.ok(seg > 480 && seg < 780, seg / 60 + ' min');
  assert.ok(A.blocos.every((b) => V.texto(b).length <= 1750)); assert.equal(A.blocos.filter((b) => b.q).length, 3); assert.ok(ler('publication.manifest.json').includes('src/studies/videoaulas/tela-mundo.json'));
});
test('desenhos: nenhuma barra negativa e o gráfico de Ormuz no mês certo', () => {
  for (const b of A.blocos) for (const { t } of b.f) if (t.k === 'bar') assert.ok(t.i.every((x) => x[1] >= 0), t.t); const P = require('../src/shared/painel-eua-v1707.js'), n = D.mensal.NAVIOS, em = (ym) => n.s[P.idxDe(ym) - n.i], md = (ym) => { const x = D.navios.ormuz.s.filter((q) => q[0].startsWith(ym)).map((q) => q[1]); return x.reduce((a, b) => a + b, 0) / x.length; };
  for (const ym of ['2023-01', '2024-06', '2026-02', '2026-03', '2026-12']) perto(em(ym), md(ym)); assert.equal(n.s.length, 48);
});
test('Ormuz, Mar Vermelho e o preço do petróleo', () => {
  assert.deepEqual([nav('ormuz', '2026-03-01'), nav('ormuz', '2026-03-08')], [77.6, 2.6]); for (const y of ['2023', '2024', '2025']) perto(ano('ormuz', y), 90, 5); perto(Math.max(...D.navios.ormuz.s.filter((x) => /^2026-0[67]/.test(x[0])).map((x) => x[1])), 30.4); assert.ok(nav('ormuz', '2026-07-19') < 7); perto(D.navios.panama.m7, 28, 0.5); assert.ok(D.navios.panama.m7 < ano('panama', '2025'));
  perto(ano('babel', '2023'), 74, 0.1); perto(ano('babel', '2024'), 32.5); perto(ano('boaesp', '2023'), 48.9); perto(ano('boaesp', '2024'), 87.1);
  perto(px('BRENT', '2026-02-27'), 72.48, 0); perto(px('BRENT', '2026-03-30'), 118.35, 0); perto(px('BRENT', '2026-06-30'), 71.57, 0); perto(px('BRENT', '2026-10-30'), 117.64, 0); perto(vr('BRENT', '2026-02-27', '2026-03-30'), 63.3);
  for (const [k, v] of [['PETR4', 26.3], ['IBOV', -3.3], ['LMT', -9], ['OURO', -11.4]]) perto(vr(k, '2026-02-27', '2026-03-30'), v); for (const [k, v] of [['BRENT', 25.1], ['PETR4', 4.3], ['OURO', -31], ['IBOV', -11.5], ['USDBRL', 10.2]]) perto(vr(k, '2026-02-27', '2026-12-23'), v);
});
test('termômetro: 54 sustos, 24 contas, nenhuma passou', () => {
  const e = Object.fromEntries(D.termometro.estudo.map((x) => [x.k, x])); assert.equal(D.termometro.estudo.length * 3, 24); assert.ok(D.termometro.estudo.every((x) => !x.passou)); assert.deepEqual([e.brent.de, e.brent.h[5].n, e.brent.h[5].m, e.brent.h[5].base], ['1987', 54, -1.9, 0.3]); assert.deepEqual([e.ibov.h[20].m, e.ibov.h[20].base, e.lmt.h[60].m, e.lmt.h[60].base], [1.4, 1.3, 2, 3.6]);
  assert.equal(D.apostas.find((a) => a.nome === 'Ormuz volta ao normal até 31 de janeiro de 2027').p, 2.3);
});
test('gasolina, inflação, curva e Fed', () => {
  const u = D.eua, m = (k, n) => u[k].at(n); perto(m('GASREGW', -11), 2.91, 0.006); perto(m('GASREGW', -8), 4.48, 0.006); const c = u.CPIAUCSL, i = (n) => (c.at(n) / c.at(n - 12) - 1) * 100; perto(i(-10), 2.4); perto(i(-7), 4.2); const [a, b] = D.curva.dias, z = (n) => D.curva.prazos.indexOf(n) + 1;
  assert.deepEqual([a[z('2 anos')], b[z('2 anos')], a[z('10 anos')], b[z('10 anos')]], [3.38, 4.85, 3.97, 5.02]); assert.deepEqual([m('DGS2', -5), m('FEDTETO', -5), m('FEDTETO', -4)], [4.34, 3.75, 4]);
});
test('decisões de juros, fundos e teia', () => {
  const h = D.bancos.historico; assert.deepEqual([h.length, h.filter((x) => x.acertou).length, h.filter((x) => x.previsto === 'manter').length], [40, 38, 31]); assert.deepEqual(h.filter((x) => !x.acertou).map((x) => [x.banco, x.data.slice(0, 7), Math.sign(x.veio - x.antes)]), [['BOE', '2026-12', 0], ['COPOM', '2025-06', 1]]);
  assert.deepEqual(D.bancos.proximas.map((x) => [x.banco, x.data, x.decisao, x.chance]), [['COPOM', '2027-01-27', 'manter', 89], ['FOMC', '2027-01-27', 'alta de 25 pb', 84.8]]);
  const r = D.cot.BRL, q = (d) => r.find((x) => x[0] === d)[2] / 1000; perto(q('2026-03-24'), 5.4); perto(q('2026-09-08'), 24.9); perto(q('2026-11-03'), 38.6); assert.equal(Math.max(...r.map((x) => x[2])), r.find((x) => x[0] === '2026-11-03')[2]); assert.ok(r[0][0] < '2024-01-10'); perto(px('USDBRL', '2026-11-03'), 5.44, 0.006); perto(px('USDBRL', '2026-11-23'), 5.95, 0.006);
  const f = (k) => D.teia[k].forca.find((x) => x[0] === 'BRENT')?.[1]; assert.deepEqual([f('PETR4'), f('PRIO3'), D.teia.ITUB4.forca.length], [0.28, 0.35, 0]);
});
const H = { 'access-control-allow-origin': '*' };
for (const [w, h] of [[1440, 900], [390, 844]]) test(`botão da aula nas telas do mundo em ${w} px, só com a voz completa`, { timeout: 200000 }, async () => withApp(async (b, base) => {
  for (const ok of [false, true]) {
    const cx = await b.newContext({ viewport: { width: w, height: h } }), p = await cx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message)); await p.addInitScript((ok) => localStorage.setItem('va1718:vozes', JSON.stringify({ 'tela-mundo': { ok, v: {} } })), ok);
    await p.route((x) => !x.href.startsWith(base), (r) => { const x = r.request().url(); if (x.endsWith('aulas-voz/indice.json')) return r.fulfill({ json: { aulas: { 'tela-mundo': { ok, v: {} } } }, headers: H }); const f = /dados-publicos\/([\w./-]+)/.exec(x)?.[1]; return f && fs.existsSync(path.join(R, 'dados-publicos', f)) ? r.fulfill({ path: path.join(R, 'dados-publicos', f), contentType: 'application/json', headers: H }) : r.abort(); });
    for (const fn of ok ? ['TENSAO', 'AVIOES', 'WIRP', 'GC', 'COT', 'TEIA', 'SEAG'] : ['TENSAO', 'COT']) {
      await p.goto(`${base}/terminal.html?fn=${fn}&tk=PETR4`); await p.waitForSelector('.nv30-top', { timeout: 25000 }); await p.waitForTimeout(500); const bt = p.locator('[data-videoaula="tela-mundo"]:visible'); assert.equal(await bt.count(), ok && fn !== 'SEAG' ? 1 : 0, fn); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), fn);
      if (ok && fn !== 'SEAG') { const q = await bt.boundingBox(); assert.ok(q.height >= (w > 800 ? 26 : 40) && q.x >= 0 && q.x + q.width <= w, fn + JSON.stringify(q)); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-${fn}-${w}.png` }); }
    }
    if (ok) { await p.goto(`${base}/terminal.html?fn=GC`); await p.locator('[data-videoaula="tela-mundo"]:visible').click(); await p.waitForFunction(() => DiarioVideoaula.estado?.id === 'tela-mundo'); await p.waitForTimeout(900); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-aula-${w}.png` }); }
    assert.deepEqual(erros, []); await cx.close();
  }
}));
