/* v1750 — Aula de Mercado › Fluxo: toda conta falada é refeita; botão na aba; fluxo × Ibovespa volta a aparecer; série diária aceita 'br'. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { withApp } = require('./helpers/app.cjs');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs');
const D = JSON.parse(ler('cursos/videoaulas/dados/tela-fluxo-base.json')), A = JSON.parse(ler('src/studies/videoaulas/tela-fluxo.json'));
const perto = (a, b, f = 0.051) => assert.ok(Math.abs(a - b) <= f, `${a} ≠ ${b}`), soma = (l) => l.reduce((s, x) => s + x, 0), med = (l) => soma(l) / l.length;
const E = D.estrangeiro, dias = D.bova.map((x) => x[0]), ret = (d, a, b) => { const i = dias.indexOf(d); return i + b < dias.length ? (D.bova[i + b][1] / D.bova[i + a][1] - 1) * 100 : null; }, mes = (m) => soma(E.filter((x) => x[0].slice(5, 7) === m).map((x) => x[1])) / 1000, dia = (d) => E.find((x) => x[0] === d)[1] / 1000;
test('aula Fluxo: gerada, 3 perguntas, 8 minutos ou mais, limite por bloco e na lista do site', () => {
  assert.equal(JSON.stringify(A), G.montar('tela-fluxo')); const seg = soma(A.blocos.map((b) => V.texto(b).length)) / 14.2; assert.ok(seg > 480 && seg < 780, seg / 60 + ' min');
  assert.ok(A.blocos.every((b) => V.texto(b).length <= 1750)); assert.equal(A.blocos.filter((b) => b.q).length, 3); assert.ok(ler('publication.manifest.json').includes('src/studies/videoaulas/tela-fluxo.json'));
});
test('meses: outubro e novembro ao contrário do índice, dezembro junto', () => {
  assert.equal(E.length, 65); assert.ok(E.every((x) => dias.includes(x[0]))); perto(mes('10'), 8.2); perto(mes('11'), -8.9); perto(mes('12'), -16.6); perto(D.ibov2026[10], -9.88, 0.01); perto(D.ibov2026[11], 6.21, 0.01);
  perto((D.bova.at(-1)[1] / D.bova[dias.indexOf('2026-12-01') - 1][1] - 1) * 100, -6.2); perto(dia('2026-10-05'), 10, 0.1); perto(ret('2026-10-05', -1, 0), 7.6); perto(mes('10') - dia('2026-10-05'), -1.9);
});
test('20 pregões: saldo por grupo fecha em zero e o índice subiu', () => {
  perto(soma(Object.values(D.cat20)), 0, 0.02); const l = E.slice(-20); perto(soma(l.map((x) => x[1])) / 1000, -19.6); perto((D.bova[dias.indexOf('2026-12-21')][1] / D.bova[dias.indexOf(l[0][0]) - 1][1] - 1) * 100, 1.6); assert.equal(E.at(-1)[0], '2026-12-21');
});
test('fluxo não avisa: no dia, metade; depois da divulgação, ruído; vencimentos sempre com entrada', () => {
  const ent = E.filter((x) => x[1] > 0), r0 = ent.map((x) => ret(x[0], -1, 0)); assert.deepEqual([ent.length, r0.filter((x) => x > 0).length, r0.filter((x) => x < 0).length], [24, 12, 12]);
  const f = (s) => E.filter((x) => Math.sign(x[1]) === s).map((x) => ret(x[0], 2, 3)).filter((x) => x != null), a = f(1), b = f(-1); assert.equal(a.length + b.length, 62); perto(med(a), -0.27, 0.006); perto(med(b), -0.07, 0.006);
  for (const [d, v] of [['2026-09-18', 3.6], ['2026-10-16', 2.2], ['2026-11-19', 1.5], ['2026-12-18', 2.6]]) perto(dia(d), v);
  let n = 0; for (let i = E.findIndex((x) => x[0] === '2026-12-18') - 1; E[i][1] < 0; i--) n++; assert.equal(n, 14);
});
test('diretores, fundos, ETFs e EWZ', () => {
  const d = D.diretores; assert.deepEqual([d.vn, d.cn], [3026, 1138]); perto(d.vendasProgramadas / d.vendasListadas, 0.525, 0.01); assert.deepEqual([D.teste.diretor.ganhou, D.teste.fundos.ganhou], [48, 48]); assert.ok(!D.teste.diretor.passa && !D.teste.fundos.passa);
  const m = D.fundos.juntos.find((x) => x.t === 'META'); assert.deepEqual([m.comprou.length, m.vendeu.length], [5, 3]);
  const ig = (a, b) => { const B = new Map(D.etf[b].h.map((x) => [x[0], x[1]])); return soma(D.etf[a].h.filter((x) => B.has(x[0])).map((x) => Math.min(x[1], B.get(x[0])))); }; perto(ig('SPY', 'VOO'), 99.5, 0.1); perto(ig('SPY', 'QQQ'), 55.7, 0.1); perto(D.etf.VOO.fluxo / 1e9, 7.8); perto(D.etf.SPY.fluxo / 1e9, -1.6, 0.06); perto(D.etf.SPY.taxa, 0.09, 0.005); perto(D.etf.VOO.taxa, 0.03, 0.001);
  assert.ok(D.ewz.put25 > D.ewz.call25 && D.ewz.iv30 < D.ewz.hv20);
});
test('série diária do Técnico: mercado sempre em maiúsculas; fluxo compara com o Ibovespa sem depender do BOVA11', () => {
  const t = ler('src/analysis/tecnico-ui.js'), i = t.indexOf('function serie(ticker'); assert.match(t.slice(i, i + 400), /market=String\(market\|\|'BR'\)\.toUpperCase\(\);/);
  const c = ler('src/domains/core/08-terminal-e-sazonalidade.js'), f = c.slice(c.indexOf('async function feCarrega'), c.indexOf('const feMi')); assert.match(f, /v1\/diario\?t=%5EBVSP&range=2y/); assert.doesNotMatch(f, /BOVA11','br'/);
});
for (const [w, h] of [[390, 844], [1440, 900]]) test(`aba Fluxo em ${w} px: comparação com o Ibovespa aparece, botão só com a voz completa e abre a aula`, { timeout: 90000 }, async () => withApp(async (b, base) => {
  for (const ok of [false, true]) {
    const cx = await b.newContext({ viewport: { width: w, height: h } }), p = await cx.newPage(); await p.route((u) => !u.href.startsWith(base), (r) => (r.request().url().endsWith('aulas-voz/indice.json') ? r.fulfill({ json: { aulas: { 'tela-fluxo': { ok, v: {} } } }, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
    await p.goto(base + '/?demo=1'); await p.locator('#splash').waitFor({ state: 'hidden' }); await p.evaluate((ok) => localStorage.setItem('va1718:vozes', JSON.stringify({ 'tela-fluxo': { ok, v: {} } })), ok); await p.reload(); await p.locator('#splash').waitFor({ state: 'hidden' });
    await p.evaluate(({ E, B }) => { const L = E.map(([d, est]) => ({ d, est, inst: -est, pf: 0, ifin: 0, out: 0 })).reverse(); FE.v = { linhas: L, ultimo: L[0], mes: -16553.84, dias_no_mes: 15, dias_seguidos: 1, sentido: 'saída', fonte: 'B3', obs: '' }; FE.ibov = { closes: B.map(([d, c]) => ({ d, c })) }; DiarioRotas.navigate('mercado'); }, { E: D.estrangeiro, B: D.bova });
    await p.waitForTimeout(600); await p.locator('button:visible', { hasText: /^Fluxo$/ }).first().click(); await p.locator('#febox:visible').waitFor();
    assert.match(await p.locator('#febox').innerText(), /Fluxo × Ibovespa \(fechamento do índice, mesmas datas\)\. Em 20 pregões o índice subiu apesar das saídas/); assert.doesNotMatch(await p.locator('#febox').innerText(), /indisponível/);
    /* barras: entrada verde e saída vermelha nos dois temas (saída saía branca no escuro, entrada sumia no claro) */
    for (const tema of ['dark', 'light']) { await p.evaluate((t) => { S.theme = t; document.documentElement.dataset.theme = t; document.documentElement.dataset.v427Tema = t === 'light' ? 'claro' : 'escuro'; }, tema); await p.waitForTimeout(150);
      const cor = await p.evaluate(() => [...document.querySelectorAll('#febox div[style*="border-radius:2px"]')].map((x) => getComputedStyle(x).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number))); assert.equal(cor.length, 10); cor.forEach(([r, g], i) => assert.ok(i === 8 ? g > r + 60 : r > g + 60, tema + ' ' + i + ' ' + cor[i])); if (process.env.FOTO && ok) await p.screenshot({ path: `${process.env.FOTO}-${tema}-${w}.png` }); }
    const bt = p.locator('[data-videoaula="tela-fluxo"]:visible'); assert.equal(await bt.count(), ok ? 1 : 0);
    if (ok) { const q = await bt.boundingBox(); assert.ok(q.height >= 40 && q.x >= 0 && q.x + q.width <= w, JSON.stringify(q)); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}-${w}.png` }); await bt.click(); await p.waitForFunction(() => DiarioVideoaula.estado?.id === 'tela-fluxo'); }
    await cx.close();
  }
}));
