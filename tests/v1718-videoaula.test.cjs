'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const V = require('../src/studies/videoaula-v1718.js'), G = require('../scripts/gerar-videoaula.cjs'), { withApp } = require('./helpers/app.cjs');
const le = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), B3 = JSON.parse(le('dados-publicos/curso-casos-b3.json')).ativos, P = (a, d) => { const x = B3[a].find((q) => q[0] === d); return { o: x[1], h: x[2], l: x[3], c: x[4] }; };
const perto = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('a aula publicada é a do roteiro, com preço conferido na B3 e com 30 minutos ou mais', () => {
  for (const id of Object.keys(V.AULAS)) { const s = G.montar(id); assert.equal(le('src/studies/videoaulas/' + id + '.json'), s, 'rode node scripts/gerar-videoaula.cjs'); const a = JSON.parse(s), seg = a.blocos.reduce((n, b) => n + V.texto(b).length, 0) / 14.3; const [mi, ma] = id.startsWith('tela-') ? [8, 14] : [30, 40]; assert.ok(seg >= mi * 60 && seg < ma * 60, 'duração ' + seg / 60); assert.equal(a.blocos.filter((b) => b.q).length, id.startsWith('tela-') && id !== 'tela-tempo' ? 3 : 4); assert.ok(le('publication.manifest.json').includes(id + '.json')); }
});
test('contas faladas na aula de Dow', () => {
  perto((138.45 - 128.7) / (138.45 - 120.06) * 100, 53, 0.5); perto((144.64 - 137.3) / (144.64 - 128.7) * 100, 46, 0.5); perto((195.73 / 120.06 - 1) * 100, 63, 0.5);
  perto((P('BOVA11', '20260519').c / P('BOVA11', '20250424').c - 1) * 100, 30.1); assert.equal(P('BOVA11', '20261023').c, 201.69); perto(190 - 178.68, 11.32, 1e-9); assert.equal(Math.floor(500 / 11.32), 44); perto(44 * (190 - 172.42), 773.5, 0.6); perto(300 * (190 - 172.42), 5274, 0.5); perto(38.75 / 1.03, 37.62, 0.005); perto(P('GGBR4', '20240418').c * 1.2, P('GGBR4', '20240417').c, 0.02);
  const faixa = (a, x, y) => { const c = B3[a].filter((q) => q[0] >= x && q[0] <= y).map((q) => q[4]); return [c.length, Math.min(...c), Math.max(...c)]; }; assert.deepEqual(faixa('BOVA11', '20250923', '20251028'), [26, 137.81, 144.32]); assert.deepEqual(faixa('PETR4', '20250808', '20250916'), [28, 30.04, 31.53]);
  const vol = (x, y) => { const L = B3.PETR4, i = L.findIndex((q) => q[0] === x), j = L.findIndex((q) => q[0] === y), s = [[], []]; for (let k = i + 1; k <= j; k++) if (L[k][4] !== L[k - 1][4]) s[L[k][4] > L[k - 1][4] ? 0 : 1].push(L[k][5]); return s.map((v) => v.reduce((a, b) => a + b, 0) / v.length / 1000); }; const a = vol('20260107', '20260330'), b = vol('20261023', '20261221'); perto(a[0], 53.4); perto(a[1], 48.5); perto(b[0], 47.3); perto(b[1], 60.7);
});
test('estatística da aula: 34 operações, 14 ganhos, sem olhar o futuro', () => {
  const aj = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, N = 5, r = [];
  for (const [k, v] of Object.entries(B3)) { const L = v.map((x) => { let f = 1; for (const [d, m] of aj[k] || []) if (x[0] < d) f *= m; return [x[2] / f, x[3] / f, x[4] / f]; }), top = [], fun = []; let pos = null;
    for (let i = 2 * N; i < L.length; i++) { const c = i - N, j = L.slice(c - N, i + 1); if (L[c][0] === Math.max(...j.map((x) => x[0]))) top.push(L[c][0]); if (L[c][1] === Math.min(...j.map((x) => x[1]))) fun.push(L[c][1]); const f = L[i][2]; if (pos) { if (f < fun.at(-1)) { r.push((f / pos - 1) * 100); pos = null; } } else if (top.length && fun.length > 1 && fun.at(-1) > fun.at(-2) && f > top.at(-1) && L[i - 1][2] <= top.at(-1)) pos = f; } }
  const g = r.filter((x) => x > 0), p = r.filter((x) => x <= 0), m = (x) => x.reduce((a, b) => a + b, 0) / x.length, max = Math.max(...r); assert.equal(r.length, 34); assert.equal(g.length, 14); perto(m(g), 10.8); perto(m(p), -4.9); perto(m(r), 1.6); perto(max, 44.6); perto((m(r) * 34 - max) / 33, 0.3);
});
test('blocos novos: reta, venda, Vale e Itaú batem com o pregão da B3', () => {
  const L = B3.BOVA11, ix = (d) => L.findIndex((q) => q[0] === d), perde = (a, pa, b, pb) => { const i = ix(a), k = (pb - pa) / (ix(b) - i); return [k, L.find((q, t) => t > ix(b) && q[4] < pa + k * (t - i))[0]]; };
  const r1 = perde('20250409', 120.06, '20250728', 128.7), r2 = perde('20250728', 128.7, '20251010', 137.3); perto(r1[0], 0.117, 0.002); assert.equal(r1[1], '20261030'); assert.equal(P('BOVA11', '20261030').c, 165.4); assert.equal(r2[1].slice(0, 6), '202608');
  assert.equal(P('PETR4', '20250407').c, 33.18); perto((1 - 28.86 / 33.18) * 100, 13, 0.1); perto((1 - P('PETR4', '20250613').c / 33.18) * 100, 2); perto((P('VALE3', '20260305').c / P('VALE3', '20250905').c - 1) * 100, 44.6); perto((P('VALE3', '20250731').c / P('VALE3', '20250722').c - 1) * 100, -7); perto((P('ITUB4', '20261208').c / P('ITUB4', '20261127').c - 1) * 100, -8.4);
  assert.equal(Object.values(B3).filter((v) => v.at(-1)[4] > v[0][4]).length, 5);
  const aj = { GGBR4: [['20240418', 1.2]], ITUB4: [['20250318', 1.1], ['20251226', 1.03]] }, N = 5, v = []; for (const [k, dias] of Object.entries(B3)) { const Q = dias.map((x) => { let f = 1; for (const [d, m] of aj[k] || []) if (x[0] < d) f *= m; return [x[2] / f, x[3] / f, x[4] / f]; }), T = [], F = []; let pos = null; for (let i = 2 * N; i < Q.length; i++) { const c = i - N, j = Q.slice(c - N, i + 1); if (Q[c][0] === Math.max(...j.map((x) => x[0]))) T.push(Q[c][0]); if (Q[c][1] === Math.min(...j.map((x) => x[1]))) F.push(Q[c][1]); const f = Q[i][2]; if (pos) { if (f > T.at(-1)) { v.push((1 - f / pos) * 100); pos = null; } } else if (F.length && T.length > 1 && T.at(-1) < T.at(-2) && f < F.at(-1) && Q[i - 1][2] >= F.at(-1)) pos = f; } }
  const m = (x) => x.reduce((a, b) => a + b, 0) / x.length; assert.equal(v.length, 25); assert.equal(v.filter((x) => x > 0).length, 12); perto(m(v.filter((x) => x > 0)), 4.8); perto(m(v.filter((x) => x <= 0)), -5.6); perto(m(v), -0.65, 0.01);
});
test('sincronia: cada fala começa na pausa da voz mais próxima', () => {
  const taxa = 24000, falas = [3, 5, 2.5, 4], pcm = []; for (const s of falas) { for (let i = 0; i < s * taxa; i++) pcm.push(Math.round(8000 * Math.sin(i / 9))); for (let i = 0; i < 0.5 * taxa; i++) pcm.push(0); }
  const a = Int16Array.from(pcm), m = V.alinhar([30, 42, 30, 41], a.length / taxa, V.pausas(a, taxa)); [0, 3.25, 8.75, 11.75].forEach((x, i) => perto(m[i], x, 0.1)); assert.deepEqual(V.alinhar([1, 1], 10, []), [0, 5]);
});
test('toca do capítulo, segue só com legenda, pergunta, guarda onde parou e fecha', { timeout: 90000 }, () => withApp(async (b, base) => {
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const c = await b.newContext({ viewport: vp }), p = await c.newPage(), er = []; p.on('pageerror', (e) => { if (!/localStorage/.test(e.message)) er.push(e.message); }); await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true);
    await p.evaluate(() => { window.__pediu = {}; AulaVozIA.obter = (t) => { __pediu[t] = (__pediu[t] || 0) + 1; return Promise.reject(Error('cota')); }; const x = document.createElement('div'); x.className = 'cu'; x.id = 'tst'; x.innerHTML = DiarioVideoaula.convite('tecnica-dow'); document.body.prepend(x); x.querySelector('button').click(); });
    await p.locator('#va1718 [data-va="mudo"]').click(); assert.deepEqual(await p.evaluate(() => Object.values(__pediu)), [2], 'tenta a voz de novo uma vez, sem insistir'); await p.waitForFunction(() => DiarioVideoaula.estado.toca); await p.waitForTimeout(400); assert.match(await p.locator('.va-leg').innerText(), /Dois de outubro/);
    await p.evaluate(() => { const r = document.querySelector('[data-va-pos]'), e = DiarioVideoaula.estado, s = e.dur.slice(0, 3).reduce((a, b) => a + b, 0) - 0.6; r.value = (s / e.dur.reduce((a, b) => a + b, 0)) * 10000; r.dispatchEvent(new Event('input')); });
    await p.locator('[data-va-op="1"]').click(); assert.match(await p.locator('.va-r').innerText(), /Isso mesmo/); await p.locator('[data-va="seguir"]').click(); await p.waitForFunction(() => DiarioVideoaula.estado.i === 3);
    assert.ok(await p.evaluate(() => { const c = document.querySelector('.va-palco canvas').getBoundingClientRect(); return c.height > 300 && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#va1718 button')].filter((x) => x.offsetParent).every((x) => x.getBoundingClientRect().height >= 40); }));
    await p.keyboard.press('Escape'); assert.equal(await p.locator('#va1718').count(), 0); assert.equal(await p.evaluate(() => JSON.parse(localStorage['va1718:pos'])['tecnica-dow'].i), 3); assert.match(await p.evaluate(() => DiarioVideoaula.convite('tecnica-dow')), /Continuar/); assert.deepEqual(er, []); await c.close();
  }
}));
