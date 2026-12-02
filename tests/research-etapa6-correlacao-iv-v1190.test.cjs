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

test('v1190: calcularVolECorrelacaoReal calcula vol realizada, Beta vs IBOV e detecta pares correlacionados >= 0.70', () => {
  const ibov = [100, 101.0, 100.2, 101.8, 102.5, 101.9, 103.2, 104.0, 103.1, 104.8];
  const petr = [30, 30.6, 30.1, 31.0, 31.4, 31.0, 31.8, 32.3, 31.7, 32.8];
  const prio = [40, 40.9, 40.2, 41.5, 42.1, 41.5, 42.6, 43.3, 42.4, 44.0];
  const egie = [40, 40.05, 40.15, 40.10, 40.25, 40.30, 40.28, 40.35, 40.42, 40.40];

  const res = teses.calcularVolECorrelacaoReal({ IBOV: ibov, PETR4: petr, PRIO3: prio, EGIE3: egie }, 60);
  assert.ok(res.volPorTicker.PETR4 > res.volPorTicker.EGIE3, 'PETR4 deve ter vol realizada maior que EGIE3');
  assert.ok(res.matriz.PETR4.PRIO3 >= 0.9, `PETR4 e PRIO3 devem ter correlação alta (veio ${res.matriz.PETR4.PRIO3})`);
  assert.ok(res.paresAltos.some((p) => (p.a === 'PETR4' && p.b === 'PRIO3') || (p.a === 'PRIO3' && p.b === 'PETR4')));
  assert.ok(res.betaPorTicker.PETR4 > 0.8, `Beta de PETR4 vs IBOV deve ser > 0.8 (veio ${res.betaPorTicker.PETR4})`);

  const pesos = teses.calcularPesosInvVol([{ ticker: 'PETR4' }, { ticker: 'EGIE3' }], res.volPorTicker);
  assert.ok(pesos.get('EGIE3') > pesos.get('PETR4'), 'Volatilidade realizada real deve dar maior peso a EGIE3');
});

test('v1190: ivRankHistorico classifica IV baixa vs esticada e sinaliza bloqueio de trava de débito cara', () => {
  const hist = [22, 24, 25, 28, 30, 32, 35, 38, 40, 45];
  const barata = teses.ivRankHistorico(24, hist);
  assert.equal(barata.regime, 'baixa');
  assert.equal(barata.bloqueiaDebito, false);

  const cara = teses.ivRankHistorico(43, hist);
  assert.equal(cara.regime, 'esticada');
  assert.equal(cara.bloqueiaDebito, true);
  assert.ok(cara.ivRank >= 75 && cara.ivPercentile >= 80);
});
