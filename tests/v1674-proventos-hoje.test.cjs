// v1674 — proventos no dia do pagamento: rótulo "Pago hoje" na ficha e aviso para quem tinha o ativo na data com.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function carrega() {
  const w = { document: { hidden: true, addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} } };
  vm.runInNewContext(R('src/portfolio/proventos-hoje-v1674.js'), { window: w, setTimeout() {}, setInterval() {}, localStorage: w.localStorage, navigator: {} });
  return w.DiarioProventosHoje;
}

test('só avisa quem tinha o ativo na data com, com o valor pela quantidade daquele dia', () => {
  const P = carrega();
  const lanc = [
    { tp: 'C', mk: 'BR', tk: 'PETR4', d: '2026-08-01', q: '100' },
    { tp: 'C', mk: 'BR', tk: 'PETR4', d: '2026-09-01', q: '50' }, // depois da data com: não recebe
    { tp: 'C', mk: 'BR', tk: 'VALE3', d: '2026-12-01', q: '10' },
  ];
  const prov = { PETR4: [{ tipo: 'Dividendo', com: '2026-08-21', pag: '2026-12-21', v: 0.4716 }, { tipo: 'JCP', com: '2026-08-21', pag: '2026-12-21', v: 0.2025 }, { tipo: 'Dividendo', com: '2026-12-07', pag: '2026-12-23', v: 1.2104 }], VALE3: [{ tipo: 'JCP', com: '2026-08-01', pag: '2026-12-21', v: 1 }] };
  const r = P.devidos(lanc, (tk) => prov[tk], '2026-12-21');
  assert.equal(r.length, 2);
  assert.ok(r.every((x) => x.tk === 'PETR4' && x.q === 100));
  assert.ok(Math.abs(r[0].total - 47.16) < 1e-9);
});

test('ficha: no dia do pagamento aparece "Pago hoje", não "A pagar"; data de Brasília', () => {
  const src = R('src/shared/fichas-completas-v1633.js');
  assert.match(src, /\(p\.pag \|\| ''\) > h \? ' <span class="ap-tag st-ativa">A pagar<\/span>'/);
  assert.match(src, /Pago hoje/);
  assert.match(src, /const hoje = \(\) => new Date\(Date\.now\(\) - 3 \* 3600e3\)/);
});
