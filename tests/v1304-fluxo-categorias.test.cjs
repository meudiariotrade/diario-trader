const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const F = require('../src/shared/fluxo-categorias-v1304.js');

const linhas = [
  { d: '2026-12-02', est: -1289.27, inst: -385.25, pf: 436.04, ifin: 999.25, out: 239.22 },
  { d: '2026-12-01', est: -708.42, inst: -602.85, pf: 664.74, ifin: 496.33, out: 150.21 },
  { d: '2026-11-30', est: -431.09, inst: 751.13, pf: 30.01, ifin: -416.82, out: 66.77 },
];

test('v1304: somas por janela, contraparte do estrangeiro e conferência de que as 5 categorias fecham em zero', () => {
  const r = F.resumo(linhas);
  assert.equal(r.d, '2026-12-02');
  assert.equal(r.janelas[1].valores.est, -1289.27);
  assert.ok(Math.abs(r.janelas[5].valores.est - (-1289.27 - 708.42 - 431.09)) < 1e-9);
  assert.equal(r.janelas[5].n, 3, 'janela maior que a amostra usa o que existe');
  assert.equal(r.fechaZero, true);
  assert.equal(r.contraparte.k, 'ifin');
  assert.equal(Math.round(r.contraparte.pct), 60); // 999,25 de 1.674,51 comprados
  assert.equal(F.resumo([]), null);
  const torto = F.resumo([{ d: '2026-12-02', est: -100, inst: 0, pf: 0, ifin: 50, out: 0 }]);
  assert.equal(torto.fechaZero, false);
});

test('v1304: valores com sinal escrito, cor e cabeçalho; aviso quando o dia não fecha em zero', () => {
  assert.equal(F.mi(-1289.27), '−R$ 1,29 bi');
  assert.equal(F.mi(436.04), '+R$ 436 mi');
  assert.equal(F.mi(0), 'R$ 0 mi');
  const h = F.html({ linhas });
  for (const [, nome] of F.CATS) assert.ok(h.includes(nome), nome);
  assert.match(h, /role="table"/);
  assert.match(h, /No dia/);
  assert.match(h, /Contraparte do estrangeiro em 02\/12: <b>Instituição financeira<\/b> comprou \+R\$ 999 mi, 60% do lado comprador/);
  assert.doesNotMatch(h, /não fecham em zero/);
  assert.match(F.html({ linhas: [{ d: '2026-12-02', est: -100, inst: 0, pf: 0, ifin: 50, out: 0 }] }), /não fecham em zero/);
  assert.equal(F.html({ linhas: [] }), '');
});

test('v1304: card do fluxo usa o bloco novo (com Outros no fallback) e o script é carregado', () => {
  const core = fs.readFileSync(path.join(raiz, 'src/domains/core/08-terminal-e-sazonalidade.js'), 'utf8');
  assert.match(core, /window\.DiarioFluxo5\?\.html\?\.\(e\)/);
  assert.match(core, /Outros \$\{feMi\(t\.out\)\}/);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(raiz, f), 'utf8'), /src\/shared\/fluxo-categorias-v1304\.js/);
});
