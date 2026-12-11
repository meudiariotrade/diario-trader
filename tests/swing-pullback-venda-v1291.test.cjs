const test = require('node:test');
const { vivo } = require('./helpers/preco-vivo.cjs');
const assert = require('node:assert/strict');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const teses = require('../src/analysis/research-teses-quant.js');
const { seriePullback, seriePullbackVenda } = require('./helpers/pullback-serie.cjs');

test('v1291: pullback de venda — gatilho na mínima do candle anterior, stop acima do topo do repique', () => {
  const cs = seriePullbackVenda(20);
  const s = teses.detectarPullbackVenda(cs);
  assert.equal(s.ok, true, s.motivo);
  assert.equal(s.dir, 'sell');
  const ult = cs[cs.length - 1];
  assert.equal(s.gatilho, Number((ult.l - 0.01).toFixed(2)), 'Gatilho = mínima do candle de referência - 1 tick');
  assert.ok(s.stop > s.fundoCorrecao, 'Stop acima do topo do repique');
  assert.ok(s.alvo1 < s.gatilho && s.alvo2 < s.alvo1, 'Alvos abaixo do gatilho');
  assert.ok(s.rr >= 2);
  assert.equal(s.candleRef.l, Number(ult.l.toFixed(2)));
});

test('v1291: compra não arma em tendência de baixa e venda não arma em tendência de alta', () => {
  assert.equal(teses.detectarPullbackCompra(seriePullbackVenda(20)).ok, false);
  assert.equal(teses.detectarPullbackVenda(seriePullback(20)).ok, false);
});

test('v1291: execução da venda — aguarda acima do gatilho, executa na perda, invalida acima do stop', () => {
  const s = teses.detectarPullbackVenda(seriePullbackVenda(20));
  assert.equal(teses.executarGatilhoPullback(s, s.gatilho + 0.05).status, 'aguardando');
  const ex = teses.executarGatilhoPullback(s, s.gatilho - 0.02);
  assert.equal(ex.status, 'executar');
  assert.equal(ex.entrada, s.gatilho);
  assert.equal(teses.executarGatilhoPullback(s, s.alvo2 + 0.01).status, 'atrasado');
  assert.equal(teses.executarGatilhoPullback(s, s.stop + 0.01).status, 'invalidado');
});

test('v1291: syncSwingOportunidades abre operação vendida só quando perde a mínima do candle anterior', () => {
  localStorage.clear();
  const cs = seriePullbackVenda(20);
  const s = teses.detectarPullbackVenda(cs);
  const row = { ticker: 'CSNA3', empresa: 'CSN', setor: 'Siderurgia', preco: s.gatilho + 0.08, justo: 15, nota: 2.2, roe: 4, roic: 5, pl: 30, pvp: 0.8, dy: 1, div_liq_ebitda: 3.5, margem_liq: 2, liquidez: 120e6, mm200: -12, mom: -18, rsi: 41 };
  const r1 = teses.syncSwingOportunidades([row], { precoVivo: vivo([row]), market: 'BR', candles: { CSNA3: cs } });
  assert.equal(r1.criadas, 0);
  assert.equal(r1.armados, 1);
  const obs = JSON.parse(localStorage.getItem('diario-observacao-v1284'));
  assert.equal(obs[0].dir, 'sell');

  const r2 = teses.syncSwingOportunidades([{ ...row, preco: s.gatilho }], { precoVivo: vivo([{ ...row, preco: s.gatilho }]), market: 'BR', candles: { CSNA3: cs } });
  assert.equal(r2.criadas, 1);
  const tec = JSON.parse(localStorage.getItem('diario-teses-auto-tec-v1083'))[0];
  assert.equal(tec.dir, 'sell');
  assert.equal(tec.originais.entrada, s.gatilho);
  assert.ok(tec.originais.stop > tec.originais.entrada);
  assert.match(tec.explicacao, /perdeu a mínima do candle anterior/);
});
