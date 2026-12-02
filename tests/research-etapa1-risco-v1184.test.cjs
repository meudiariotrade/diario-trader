const test = require('node:test');
const assert = require('node:assert/strict');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const teses = require('../src/analysis/research-teses-quant.js');

test('v1184: cdiDiarioPct usa Selic real do DiarioMacroFiscal (taxa exata 252 d.u.)', () => {
  global.DiarioMacroFiscal = { brasil: { selic_meta: { valor: 14.75 } } };
  const c1 = teses.cdiDiarioPct();
  assert.equal(c1.selicAnual, 14.75);
  const esperado = Number(((Math.pow(1 + 14.75 / 100, 1 / 252) - 1) * 100).toFixed(5));
  assert.equal(c1.cdiDiaPct, esperado);

  const c2 = teses.cdiDiarioPct({ selicAnual: 10.5 });
  assert.equal(c2.selicAnual, 10.5);
  assert.ok(c2.cdiDiaPct < c1.cdiDiaPct);
  delete global.DiarioMacroFiscal;
});

test('v1184: calcularMetricasRisco calcula Volatilidade, Sharpe, Sortino, Beta, Information Ratio e Max DD', () => {
  const hist = [
    { d: '2026-10-01', cart: 100.0, ibov: 100.0, cdi: 100.00 },
    { d: '2026-10-02', cart: 101.4, ibov: 100.8, cdi: 100.05 },
    { d: '2026-10-03', cart: 100.6, ibov: 100.1, cdi: 100.10 },
    { d: '2026-10-04', cart: 102.2, ibov: 101.0, cdi: 100.15 },
    { d: '2026-10-05', cart: 103.5, ibov: 101.6, cdi: 100.20 },
    { d: '2026-10-06', cart: 102.8, ibov: 101.1, cdi: 100.25 },
    { d: '2026-10-07', cart: 104.6, ibov: 102.0, cdi: 100.30 },
  ];
  const m = teses.calcularMetricasRisco(hist);
  assert.equal(m.dias, 7);
  assert.ok(m.volAnualPct > 0 && m.volAnualPct < 60, `Vol deve ser realista (veio ${m.volAnualPct})`);
  assert.ok(m.sharpe > 0, `Sharpe deve ser positivo em curva vencedora (veio ${m.sharpe})`);
  assert.ok(m.sortino > 0, `Sortino deve ser positivo (veio ${m.sortino})`);
  assert.ok(m.beta > 0.5 && m.beta < 2.5, `Beta deve ser coerente com IBOV (veio ${m.beta})`);
  assert.ok(m.infoRatio > 0, `Information Ratio deve ser positivo (veio ${m.infoRatio})`);
  assert.ok(m.maxDdPct > 0 && m.maxDdPct < 5, `Max DD deve refletir recuo intermediário (veio ${m.maxDdPct})`);
});

test('v1184: retornoTotalPosicao soma carrego estimado de dividendos (Total Return)', () => {
  const agora = Date.parse('2026-12-01T12:00:00Z');
  const seisMesesAtras = new Date(agora - 182.5 * 86400000).toISOString();
  const rt = teses.retornoTotalPosicao({
    precoEntrada: 100, precoAtual: 105, dy: 10, entradaEm: seisMesesAtras,
  }, agora);
  assert.equal(rt.retornoPct, 5);
  assert.equal(rt.dyCarryPct, 5);
  assert.equal(rt.retornoTotalPct, 10);
});
