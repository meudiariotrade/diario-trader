/* v1749 — Aula do Pulso: a sazonalidade do Ibovespa é a de 2000 em diante, com o teste das duas metades. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), V = require('../src/studies/videoaula-v1718.js');
const D = JSON.parse(ler('cursos/videoaulas/dados/tela-pulso-base.json')).ibovMes.anos, A = JSON.parse(ler('src/studies/videoaulas/tela-pulso.json'));
const mes = (m, a = 2000, z = 2026) => D.filter((r) => r[0] >= a && r[0] <= z && r[m] != null).map((r) => r[m]), med = (l) => l.reduce((s, x) => s + x, 0) / l.length, sobe = (l) => l.filter((x) => x > 0).length;
test('números falados do Ibovespa por mês batem com a tabela da tela', () => {
  assert.equal(D.length, 27); const m = [...Array(12)].map((_, i) => med(mes(i + 1)));
  assert.equal(m.indexOf(Math.max(...m)), 11); assert.equal(m.indexOf(Math.min(...m)), 4);
  for (const [i, v] of [[12, 2.84], [11, 2.29], [9, -0.47], [5, -0.96]]) assert.ok(Math.abs(m[i - 1] - v) < 0.011, `${i}: ${m[i - 1]}`);
  assert.deepEqual([sobe(mes(12, 2000, 2012)), mes(12, 2000, 2012).length, sobe(mes(12, 2013, 2025)), mes(12, 2013, 2025).length], [12, 13, 6, 13]);
});
test('a aula separa as duas medidas do Brasil e manda usar a de 2000', () => {
  const t = V.texto(A.blocos.find((b) => /mês costuma/.test(b.t))); assert.match(t, /nove anos, de 2017 a 2025/); assert.match(t, /Mês a mês, está a conta desde 2000/); assert.doesNotMatch(t, /curiosidade/); assert.ok(t.length <= 1750, String(t.length));
  assert.match(ler('src/domains/core/17-fontes-e-balancos.js'), /IBOVESPA NO ANO × SAZONALIDADE/); assert.match(ler('src/domains/core/08-terminal-e-sazonalidade.js'), /\["mes", "Mês a mês"\]/);
});
