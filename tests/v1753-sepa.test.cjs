/* v1753 — o sinal do robô não toma o lugar do card do SEPA completo na Central do Motor. */
const test = require('node:test'), assert = require('node:assert/strict'), MV = require('../src/analysis/motor-vivo-v1600.js');
test('SEPA completo continua confirmado quando o robô acha a mesma ação', () => {
  const c = (x) => ({ key: 'ABNB|buy', ticker: 'ABNB', market: 'US', dir: 'buy', conflito: false, preco: 190, estIds: ['minervini_sepa'], ...x }), g = globalThis, a = [g.DiarioMinerviniSP500, g.DiarioMesasTecnico];
  g.DiarioMinerviniSP500 = { oportunidades: () => [c({ confirmado: true, sepa: true, pontos: 90, stop: 178, estNomes: ['SEPA completo'] })] }; g.DiarioMesasTecnico = { oportunidades: () => [c({ confirmado: false, livro: true, pontos: 54, stop: 177, estNomes: ['Minervini (só gráfico)'] })] };
  try { const L = MV.listarComExtras([], '1d', 'US'); assert.equal(L.length, 1); assert.equal(L[0].confirmado, true); assert.equal(L[0].sepa, true); assert.equal(L[0].stop, 178); assert.deepEqual(L[0].estNomes, ['SEPA completo', 'Minervini (só gráfico)']); g.DiarioMinerviniSP500 = undefined; assert.equal(MV.listarComExtras([], '1d', 'US')[0].livro, true); } finally { [g.DiarioMinerviniSP500, g.DiarioMesasTecnico] = a; }
});
