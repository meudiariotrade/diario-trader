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

test('v1187: analisarExposicaoFatores classifica 4 fatores macro, detecta concentração >=45% e roda Stress Test', () => {
  const carteiraConcentrada = [
    { ticker: 'PETR4', setor: 'Petroleo e Gas', precoAtual: 38 },
    { ticker: 'VALE3', setor: 'Mineracao', precoAtual: 60 },
    { ticker: 'PRIO3', setor: 'Petroleo e Gas', precoAtual: 44 },
    { ticker: 'EGIE3', setor: 'Energia Eletrica', precoAtual: 41 },
  ];
  const ex = teses.analisarExposicaoFatores(carteiraConcentrada);
  assert.equal(ex.fatores.commodities_china, 75);
  assert.equal(ex.fatores.defensivo_utilities, 25);
  assert.ok(ex.alertas.length >= 1, 'Deve alertar concentração >= 45% em Commodities/China');
  assert.ok(ex.stress.dolar_mais_10pct > 3, 'Carteira pesada em commodities deve se beneficiar de Dólar +10%');
  assert.ok(ex.stress.ibov_menos_10pct < -7, 'Stress de IBOV -10% deve ser negativo');
});

test('v1187: calcularPesosInvVol e simularAporte(inv_vol) dão maior peso a ativos menos voláteis', () => {
  const pos = [
    { ticker: 'EGIE3', setor: 'Energia Eletrica', precoAtual: 40, volAnualPct: 18 },
    { ticker: 'MGLU3', setor: 'Varejo', precoAtual: 10, volAnualPct: 54 },
  ];
  const pesos = teses.calcularPesosInvVol(pos);
  assert.ok(pesos.get('EGIE3') > pesos.get('MGLU3') * 2, 'Ativo 3x menos volátil deve ter peso muito maior em inv_vol');
  const sim = teses.simularAporte(pos, 10000, 'inv_vol');
  assert.ok(sim.porTicker.get('EGIE3').alocado > sim.porTicker.get('MGLU3').alocado);
});
