const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const V = require('../src/shared/vol-opcoes-v1305.js');

test('v1305: volatilidade realizada anualizada pelo desvio-padrão amostral dos log-retornos × √252', () => {
  // Retornos alternados de +1% e −1% (em log): desvio amostral conhecido.
  const c = [100]; for (let i = 0; i < 20; i++) c.push(c[c.length - 1] * Math.exp(i % 2 ? -0.01 : 0.01));
  const r = Array.from({ length: 20 }, (_, i) => (i % 2 ? -0.01 : 0.01));
  const m = r.reduce((s, x) => s + x, 0) / 20, sd = Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / 19);
  assert.ok(Math.abs(V.hv(c) - sd * Math.sqrt(252)) < 1e-12);
  assert.equal(V.hv(c.slice(0, 20)), null, 'precisa de 21 fechamentos');
  assert.equal(V.hvSerie(c).length, 1);
});

test('v1305: rank e percentil da realizada só com 60+ janelas; implícita ÷ realizada', () => {
  let x = 100; const c = [x];
  for (let i = 0; i < 120; i++) { x *= Math.exp((i < 60 ? 0.005 : 0.02) * (i % 2 ? -1 : 1)); c.push(x); }
  const l = V.leitura(c);
  assert.equal(l.n, 101, "121 fechamentos → 101 janelas de 20");
  assert.ok(l.rank > 0.99, 'vol atual é a maior do período');
  assert.ok(l.pct > 0.5);
  const curto = V.leitura(c.slice(0, 50));
  assert.equal(curto.rank, null);
  assert.equal(V.compara(0.5, { hv: 0.25 }).razao, 2);
  assert.match(V.compara(0.5, { hv: 0.25 }).txt, /acima da realizada/);
  assert.match(V.compara(0.2, { hv: 0.25 }).txt, /abaixo da realizada/);
  assert.equal(V.compara(null, { hv: 0.25 }), null);
  assert.deepEqual(V.fechamentos({ chart: { result: [{ indicators: { quote: [{ close: [1, null, 2, 0, 3] }] } }] } }), [1, 2, 3]);
});

test('v1305: paredes de gama ordenadas por tamanho, com participação e sinal escrito', () => {
  const p = V.paredes({ 30: 5e6, 32: 2e7, 34: -1e7, 36: -3e6, 38: 0 });
  assert.deepEqual(p.pos.map((x) => x.k), [32, 30]);
  assert.deepEqual(p.neg.map((x) => x.k), [34, 36]);
  assert.equal(p.n, 4);
  assert.ok(Math.abs(p.pos[0].part - 2e7 / 3.8e7) < 1e-12);
  const h = V.paredesHtml({ 30: 5e6, 32: 2e7, 34: -1e7 }, 31);
  assert.match(h, /Paredes de gama/);
  assert.match(h, /\+R\$ 20,00 mi/);
  assert.match(h, /−R\$ 10,00 mi/);
  assert.match(h, /\+9,7% do preço/);
  assert.match(h, /role="table"/);
  assert.equal(V.paredesHtml({}, 31), '');
});

test('v1305: Grade e GEX usam o módulo; script carregado', () => {
  const core = fs.readFileSync(path.join(raiz, 'src/domains/core/09-operacoes-e-estudos.js'), 'utf8');
  assert.match(core, /window\.DiarioVolOpc\?\.slot\?\.\(t, p\)/);
  assert.match(core, /window\.DiarioVolOpc\?\.paredesHtml\?\.\(t\.gk, t\.S\)/);
  assert.match(core, /gk\[C\] = \(gk\[C\] \|\| 0\)/);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(raiz, f), 'utf8'), /src\/shared\/vol-opcoes-v1305\.js/);
});
