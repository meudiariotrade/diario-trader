/* v1790 — Caixinha de cotação do PC: o nome é o da tela (fita e listas), nunca o código da fonte (CL=F, GC=F, TVC:USOIL). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
function carregar() {
  const doc = { addEventListener() {}, querySelectorAll: () => [], createElement: () => ({ setAttribute() {} }), body: { appendChild() {} } };
  const w = { addEventListener() {}, matchMedia: () => ({ matches: false }), document: doc };
  vm.runInNewContext(fs.readFileSync(path.join(raiz, 'src/shared/hover-cotacao-v1675.js'), 'utf8'), { window: w, document: doc, setTimeout, clearTimeout, setInterval, clearInterval });
  return w.DiarioHoverCotacao;
}
const H = carregar();
const estranho = /[=^:!]|-USD$|USDT$|\.NYB$/;

test('fita do topo: cada código da fonte vira o nome que a fita mostra', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/domains/core/02-estado-e-persistencia.js'), 'utf8');
  const bloco = src.slice(src.indexOf('["^BVSP", "IBOV"]') - 40, src.indexOf('let n = {},'));
  const pares = [...bloco.matchAll(/\["([^"]+)", "([^"]+)"\]/g)].map((m) => [m[1], m[2]]);
  assert.ok(pares.length >= 12, 'achei a lista da fita');
  for (const [s, rot] of pares) {
    const curto = s.replace(/^[A-Z_]+:/, '');
    const r = H.rotulo(curto, {});
    assert.ok(!estranho.test(r.rot), s + ' sem rótulo amigável: ' + r.rot);
    const comRot = H.rotulo(curto, { rot });
    assert.strictEqual(comRot.rot, rot);
  }
  assert.strictEqual(H.rotulo('CL=F', {}).rot, 'WTI');
  assert.strictEqual(H.rotulo('GC=F', {}).rot, 'Ouro');
  assert.match(src, /data-hc-rot="\$\{item\[1\]\}"/, 'a fita passa o rótulo para a caixinha');
});

test('listas de Cotações: cada símbolo da fonte mostra o código e o nome da lista', () => {
  const src = fs.readFileSync(path.join(raiz, 'cloudflare/diario-noticias/macro-gerado.mjs'), 'utf8');
  const itens = [...src.matchAll(/\{ s: '([^']*)', n: '([^']*)'[^}]*c: '([^']*)' \}/g)];
  assert.ok(itens.length > 50);
  for (const [, s, n, c] of itens) {
    const curto = s.replace(/^[A-Z_]+:/, '');
    if (curto === c) continue;
    const r = H.rotulo(curto, {});
    assert.ok(r.rot === c || !estranho.test(r.rot), s + ' → ' + r.rot + ' (lista: ' + c + ')');
  }
  assert.strictEqual(H.rotulo('USOIL', {}).rot, 'WTI');
  assert.strictEqual(H.rotulo('GOLD', {}).rot, 'Ouro');
  assert.strictEqual(H.rotulo('CL1!', {}).rot, 'WTI');
});

test('a linha da lista na tela vence o dicionário; nome igual ao código não repete', () => {
  assert.deepStrictEqual({ ...H.rotulo('XAUUSD', {}, { c: 'XAU/USD', n: 'Ouro à vista' }) }, { rot: 'XAU/USD', nome: 'Ouro à vista' });
  assert.deepStrictEqual({ ...H.rotulo('PETR4', {}) }, { rot: 'PETR4', nome: '' });
  const html = H.html({ sym: 'CL=F', px: 70.5, d1: 1.2, ant: 69.7, abe: 70, max: 71, min: 69.5, vol: null, neg: null, fonte: 'Yahoo', em: null, atrasoSeg: 0, fechado: false }, { rot: 'WTI', nome: '' });
  assert.match(html, /<b>WTI<\/b>/);
  assert.doesNotMatch(html, /CL=F/);
});
