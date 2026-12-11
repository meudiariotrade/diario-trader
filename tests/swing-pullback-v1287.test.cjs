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

const { seriePullback } = require('./helpers/pullback-serie.cjs');

test('v1287: detecta pullback e coloca o gatilho na máxima do último candle fechado da correção', () => {
  const cs = seriePullback(30);
  const s = teses.detectarPullbackCompra(cs);
  assert.equal(s.ok, true, s.motivo);
  const ult = cs[cs.length - 1];
  assert.equal(s.gatilho, Number((ult.h + 0.01).toFixed(2)), 'Gatilho = máxima do candle de referência + 1 tick');
  assert.ok(s.stop < s.fundoCorrecao, 'Stop abaixo do fundo da correção');
  assert.ok(s.alvo1 >= s.topo - 0.01 && s.alvo1 > s.gatilho, 'Alvo 1 no topo anterior');
  assert.ok(s.rr >= 2, 'Alvo final paga pelo menos 2 vezes o risco');
  assert.ok(s.retracaoPct >= 23.6 && s.retracaoPct <= 70);
  assert.equal(s.barrasCorrecao, 5);
});

test('v1287: rejeita sem correção, correção funda e tendência de baixa', () => {
  assert.equal(teses.detectarPullbackCompra(seriePullback(30, { barrasCorrecao: 1 })).ok, false);
  assert.equal(teses.detectarPullbackCompra(seriePullback(30, { barrasCorrecao: 10, quedaPorCandle: 0.02 })).ok, false);
  const baixa = seriePullback(30).map((x, i, a) => { const y = a[a.length - 1 - i]; return { ...y, t: x.t }; });
  assert.equal(teses.detectarPullbackCompra(baixa).ok, false);
});

test('v1287: candle do dia em formação não é usado como referência', () => {
  const cs = seriePullback(30);
  const agora = cs[cs.length - 1].t + 2 * 3600000; // mesmo dia, antes do fechamento
  assert.equal(teses.candlesFechados(cs, 'BR', agora).length, cs.length - 1);
  assert.equal(teses.candlesFechados(cs, 'BR', cs[cs.length - 1].t + 86400000).length, cs.length);
});

test('v1287: execução do gatilho — aguarda, executa, descarta atrasada e invalida abaixo do fundo', () => {
  const s = teses.detectarPullbackCompra(seriePullback(30));
  assert.equal(teses.executarGatilhoPullback(s, s.gatilho - 0.05).status, 'aguardando');
  const ex = teses.executarGatilhoPullback(s, s.gatilho + 0.02);
  assert.equal(ex.status, 'executar');
  assert.equal(ex.entrada, s.gatilho, 'Até 1% acima do gatilho conta como execução no gatilho');
  assert.equal(teses.executarGatilhoPullback(s, s.alvo2 - 0.01).status, 'atrasado');
  assert.equal(teses.executarGatilhoPullback(s, s.stop - 0.01).status, 'invalidado');
});

test('v1287: syncSwingOportunidades arma o pullback e só abre a operação quando rompe o gatilho', () => {
  localStorage.clear();
  const cs = seriePullback(48);
  const s = teses.detectarPullbackCompra(cs);
  const row = { ticker: 'WEGE3', empresa: 'WEG', setor: 'Industria', preco: s.gatilho - 0.10, justo: 62, nota: 3.5, roe: 28, roic: 25, pl: 24, pvp: 8, dy: 1.6, div_liq_ebitda: -0.2, margem_liq: 17, liquidez: 300e6, mm200: 9, mom: 16, rsi: 52 };
  const r1 = teses.syncSwingOportunidades([row], { precoVivo: vivo([row]), market: 'BR', candles: { WEGE3: cs } });
  assert.equal(r1.criadas, 0, 'Abaixo do gatilho não entra');
  assert.equal(r1.armados, 1);
  const obs = JSON.parse(localStorage.getItem('diario-observacao-v1284'));
  assert.equal(obs[0].tipoSetup, 'pullback');
  assert.equal(obs[0].gatilho, s.gatilho);

  const r2 = teses.syncSwingOportunidades([{ ...row, preco: s.gatilho }], { precoVivo: vivo([{ ...row, preco: s.gatilho }]), market: 'BR', candles: { WEGE3: cs } });
  assert.equal(r2.criadas, 1, 'Rompeu a máxima do candle: entra');
  const tec = JSON.parse(localStorage.getItem('diario-teses-auto-tec-v1083'))[0];
  assert.equal(tec.estrategia, 'pullback');
  assert.equal(tec.originais.entrada, s.gatilho);
  assert.equal(tec.originais.stop, s.stop);
  assert.match(tec.explicacao, /máxima do último candle da correção/);
});
