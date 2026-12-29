'use strict';
/* v1775 — "É topo?": nada olha para a frente, calendário de Benner igual ao cartão, regra única dos sinais, textos seguem o dado e telas. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { withApp } = require('./helpers/app.cjs');
const R = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(R, f), 'utf8'), B = require('../scripts/bolha.cjs'), J = JSON.parse(ler('dados-publicos/bolha.json'));
test('o calendário calculado é o do cartão, e deslocar 27 anos dá no mesmo', () => {
  const c = B.calendario(0), f = (l) => l.filter((y) => y >= 1924 && y <= 2059); assert.deepEqual(f(c.B), B.CARTAO.B); assert.deepEqual(f(c.C), B.CARTAO.C); const z = B.calendario(27); assert.deepEqual(f(z.B), B.CARTAO.B); assert.ok(B.CARTAO.B.includes(2026));
});
test('posição usa só o passado e o trimestre entra 5 meses depois', () => {
  const p = B.posicoes([...Array.from({ length: 50 }, (_, i) => ['d' + i, i]), ['x', 10], ['y', 999]]); assert.equal(p[38][2], null); assert.equal(p[49][2], 100, 'o recorde de depois não muda o de antes'); assert.equal(Math.round(p[50][2]), 24);
  const m = B.mensal([['2026-04', 1], ['2026-07', 2]], 5, ['2026-08', '2026-09', '2026-11', '2026-12']); assert.equal(m.get('2026-08'), undefined); assert.equal(m.get('2026-11')[1], 1); assert.equal(m.get('2026-12')[1], 2); assert.equal(B.soma('2026-11', 3), '2027-02');
});
test('ganho dentro e fora: conta com dividendo e separa pelos anos do cartão', () => {
  const S = [], cal = { C: [2000], B: [2002] }; let tr = 1; for (let y = 2000; y <= 2004; y++) { S.push({ d: y + '-12', tr }); tr *= y < 2002 ? 1.1 : 0.9; } const x = B.dentroFora(S, new Map(S.map((s, i) => [s.d, i])), cal, 2000, 2004); assert.equal(Math.round(x.dentro), 10); assert.equal(Math.round(x.fora), -10); assert.deepEqual([x.nd, x.nf], [2, 2]);
});
test('arquivo publicado: faixas, contagem que fecha e topos de 2000 e 2007', () => {
  const s = J.sinais; assert.equal(s.itens.length, s.total); assert.equal(s.itens.filter((x) => x.aceso).length, s.hoje); assert.equal(s.linha.at(-1)[1], s.hoje); assert.ok(s.topos[0].conta >= 5 && s.topos[1].conta >= 4); assert.ok(s.itens.every((x) => Number.isFinite(x.v) && x.pos >= 0 && x.pos <= 100 && x.s.length > 100)); const c = s.itens.find((x) => x.k === 'credito'); assert.equal(c.aceso, c.pos <= 10); assert.equal(J.benner.sorte.length, 2); assert.ok(J.benner.sorte.every((x) => x.total === 27 && x.pos >= 1 && x.pos <= 27)); assert.ok(J.benner.anos.B.every((x) => x.y <= J.benner.ano)); assert.ok(JSON.stringify(J).length < 90000);
});
test('ligações: rotina, páginas, offline, menu e modo do Tempo', () => {
  assert.match(ler('.github/workflows/radar-eua-dados.yml'), /node scripts\/bolha\.cjs[\s\S]*git add dados-publicos\/radar-eua\.json dados-publicos\/bolha\.json/); for (const f of ['src/index.html', 'src/terminal.html', 'src/service-worker.js']) assert.match(ler(f), /topo-v1775\.js/); assert.match(ler('src/navigation/terminal-montar-v1730.js'), /RELOGIO TOPO/); assert.match(ler('src/market/extremos-ui-v1329.js'), /data-mt-modo="topo"/);
});
for (const [w, h] of [[1440, 900], [390, 844]]) test('tela no Terminal em ' + w + ' px', { timeout: 90000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: w, height: h } }), erros = []; let fora = true; p.on('pageerror', (e) => erros.push(e.message)); await p.route((u) => /bolha\.json/.test(u.href), (r) => (fora ? r.fulfill({ status: 503, body: '' }) : r.fulfill({ json: J, headers: { 'Access-Control-Allow-Origin': '*' } }))); await p.route((u) => !u.href.startsWith(base) && !/bolha\.json/.test(u.href), (r) => r.abort());
  await p.goto(base + '/terminal.html?fn=TOPO'); await p.waitForSelector('[data-topo-tenta]', { timeout: 20000 }); fora = false; await p.click('[data-topo-tenta]'); await p.waitForSelector('.tp table'); const t = await p.textContent('.tp'); for (const x of [new RegExp(J.sinais.hoje + ' de ' + J.sinais.total), /não funcionou/, /Ninguém mostrou prova/, /não recomendação/, /23h|22h/]) assert.match(t, x); assert.ok(!/NaN|undefined|Infinity/.test(t));
  await p.click('[data-topo-sel=cape]'); assert.match(await p.textContent('.tp'), /Voltar para a contagem/); assert.equal(await p.getAttribute('[data-topo-sel=cape]', 'aria-pressed'), 'true'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.tp-r')].every((e) => e.scrollWidth <= e.clientWidth + 1)), 'tabela cabe na tela');
  assert.deepEqual(await p.evaluate(() => [DiarioTopo.horario(Date.parse('2026-12-28T15:00Z'))[0], DiarioTopo.horario(Date.parse('2026-07-01T15:00Z'))[0]]), [['Noite', '23h', '6h'], ['Noite', '22h', '5h']]); assert.deepEqual(erros, []);
}));
