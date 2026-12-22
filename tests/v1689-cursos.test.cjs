'use strict';
/* v1689 — os 16 cursos completos, a tela com índice e o curso aberto dentro de Aulas. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), { execFileSync } = require('node:child_process');
const L = require('../src/studies/curso-leitor-v1686.js'), G = require('../scripts/gerar-cursos.cjs'), A = require('../src/studies/academia-mercado.js'), { withApp } = require('./helpers/app.cjs');
const PUB = JSON.parse(fs.readFileSync('publication.manifest.json', 'utf8')).dynamic;

for (const [id, c] of Object.entries(L.CURSOS)) test('curso ' + c.nome + ': completo, em dia, publicado e com as contas conferidas', () => {
  const j = JSON.parse(fs.readFileSync(c.arq, 'utf8')), txt = JSON.stringify(j);
  assert.equal(JSON.stringify(G.montar(id)), txt, 'rode node scripts/gerar-cursos.cjs ' + id);
  assert.deepEqual(j.capitulos.map((x) => x.id), c.caps); assert.equal(c.mods.length, 4);
  assert.ok(j.capitulos.reduce((s, x) => s + x.palavras, 0) >= 20000); assert.ok(c.caps.every((x) => A.get(x)));
  for (const x of j.capitulos) { const b = x.secoes.flatMap((s) => s.b), n = (k) => b.filter((q) => q[k]).length; assert.ok(n('g') >= 2 && n('h') >= 3 && n('q') >= 6, x.id); assert.equal(x.secoes.at(-1).t, 'Fontes', x.id); assert.ok(b.every((q) => !q.tb || q.tb.every((l) => l.length === q.tb[0].length)), x.id + ' tabela torta'); }
  assert.deepEqual(j.provas.map((p) => [p.id, p.apos, p.q.length]), [0, 1, 2, 3].map((m) => ['m' + (m + 1), L.fimMod(c.caps.length, m), 6]).concat([['final', c.caps.length, 12]]));
  const pos = [0, 0, 0, 0]; for (const p of j.provas) for (const q of p.q) { assert.equal(new Set(q.o).size, 4, q.q); assert.ok(q.c >= 0 && q.e, q.q); pos[q.c]++; } assert.ok(Math.max(...pos) <= 15, 'posição da certa variada: ' + pos);
  assert.doesNotMatch(txt, /[+−-]\d+([.,]\d+)?R\b(?!\$)/, 'sem notação em R');
  for (const [k, g] of Object.entries(j.graficos)) assert.doesNotMatch(L.svg(g), /NaN|undefined|Infinity/, k);
  for (const f of [c.arq, c.pdf]) { assert.ok(PUB[f.replace('./', '')], f); assert.ok(fs.statSync(f).size > 5e4); }
  const conf = 'cursos/' + id + '/confere.cjs'; if (fs.existsSync(conf)) execFileSync(process.execPath, [conf], { stdio: 'pipe' });
});

test('toda trilha com curso abre o mesmo curso, e nenhum capítulo fica fora', () => {
  for (const t of A.trilhas) { const c = L.daTrilha(t.id); if (t.id === 'setores') { assert.equal(c, null); continue; } assert.ok(c, t.id); for (const a of t.aulas) assert.ok(L.CURSOS[c].caps.includes(a.id), a.id); }
});

for (const [nome, vp] of [['celular', { width: 390, height: 844 }], ['pc', { width: 1440, height: 900 }]]) test('abre em Aulas, diz qual capítulo é e leva ao próximo · ' + nome, { timeout: 120000 }, () => withApp(async (browser, base) => {
  const p = await browser.newPage({ viewport: vp, serviceWorkers: 'block' }), erros = []; p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base + '/?demo=1'); await p.waitForFunction(() => window.DIARIO_PRONTO === true); await p.evaluate(() => DiarioRotas.navigate('estudos'));
  const aba = () => p.locator('.dt397-category .on').innerText().then((t) => t.trim());
  await p.locator('.dt397-category button', { hasText: 'Aulas' }).click(); assert.equal(await p.locator('[data-fa-abrir-trilha]').count(), 17);
  await p.locator('[data-fa-abrir-trilha="fundamentos"]').click(); await p.locator('.cu .cu-mod').first().waitFor(); assert.equal(await aba(), 'Aulas');
  assert.equal(await p.locator('.cu-linha:not(.cu-pv)').count(), 12); assert.equal(await p.locator('.cu-pv').count(), 5);
  await p.locator('.cu-linha[data-ac-aula="valuation-dcf"]').click(); await p.locator('.cg-cap').waitFor(); assert.equal(await aba(), 'Aulas');
  assert.match(await p.locator('.cu-num').innerText(), /Capítulo 8 de 12/); assert.match(await p.locator('.cu-onde').innerText(), /Módulo 3: Valor e métodos/);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await p.locator('[data-ac-concluir]').click(); await p.locator('.cu-nav .pro').click(); assert.match(await p.locator('.cu-num').innerText(), /Capítulo 9 de 12/);
  await p.locator('.cu-volta').click(); assert.match(await p.locator('.cu-topo').innerText(), /1 de 12 capítulos concluídos/); assert.match(await p.locator('.cu-ir').innerText(), /Continuar no capítulo 9/);
  await p.locator('.cu-volta').click(); await p.locator('[data-fa-abrir-trilha]').first().waitFor(); assert.equal(await aba(), 'Aulas'); assert.deepEqual(erros, []);
}));
