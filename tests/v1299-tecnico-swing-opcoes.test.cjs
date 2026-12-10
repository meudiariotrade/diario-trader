const test = require('node:test');
const assert = require('node:assert/strict');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};
global.location = { hostname: 'localhost', search: '' };
require('../src/shared/sessoes-mercado.js');
const T = require('../src/analysis/research-teses-quant.js');

const linha = (ticker, over = {}) => ({
  ticker, market: 'BR',
  buy: { valid: true, stage: 'pullback', score: 5.5, price: 24.9, flags: ['Sem Volume'], metrics: { mtf: true }, plan: { entry: 25.64, stop: 21.81, target1: 28.68, target2a: 30, rr: 1.08 }, ...over },
  sell: { valid: false },
});

test('v1299: scan do Técnico guarda os sinais com plano completo (nota ≥ 5, estágio útil, diário)', () => {
  localStorage.clear();
  T.syncFromTechnicalScan([
    linha('FLRY3'),
    linha('BAIX3', { score: 4.2 }),
    linha('INVL3', { stage: 'invalidado' }),
    linha('ERRO3', { plan: { entry: 10, stop: 11, target1: 12 } }),
  ], { market: 'BR', tf: '1d' });
  const l = T.sinaisTecnico();
  assert.deepEqual(l.map((x) => x.ticker), ['FLRY3']);
  const x = l[0];
  assert.equal(x.gatilho, 25.64);
  assert.equal(x.rr, 1.08, 'Mesmo R/R do card do Técnico');
  assert.equal(x.confirmado, false);
  assert.ok(x.alertas.includes('Sem Volume'));
  assert.ok(x.alertas.some((a) => /Retorno de 1,1 vezes o risco, abaixo de 1,5/.test(a)));
  // tempo gráfico intradiário não alimenta Swing/Opções
  T.syncFromTechnicalScan([linha('PETR4')], { market: 'BR', tf: '1h' });
  assert.equal(T.sinaisTecnico().length, 1);
  // ativo reanalisado sem sinal sai da lista
  T.syncFromTechnicalScan([{ ticker: 'FLRY3', market: 'BR', buy: { valid: false }, sell: { valid: false } }], { market: 'BR', tf: '1d' });
  assert.equal(T.sinaisTecnico().length, 0);
});

test('v1299: "Armar no Swing" cria setup com gatilho e muda a situação para armado', () => {
  localStorage.clear();
  T.syncFromTechnicalScan([linha('FLRY3')], { market: 'BR', tf: '1d' });
  const x = T.sinaisTecnico()[0];
  assert.equal(T.situacaoSinalSwing(x), 'livre');
  const r = T.armarSinalNoSwing('FLRY3', 'buy');
  assert.equal(r.ok, true);
  assert.equal(r.item.gatilho, 25.64);
  assert.equal(r.item.stop, 21.81);
  assert.match(r.item.origem, /^Técnico · Pullback/);
  assert.equal(T.situacaoSinalSwing(x), 'armado');
  const h = T.renderSinaisSwing();
  assert.match(h, /SINAIS DO TÉCNICO/);
  assert.match(h, /Armado: aguardando o gatilho/);
  assert.doesNotMatch(h, /data-rtq-sinal-armar/);
  assert.equal(T.armarSinalNoSwing('XPTO3', 'buy').ok, false);
});

test('v1299: trava do gatilho ao alvo 1 — estimativa sem grade e prêmios reais com grade do Profit', () => {
  localStorage.clear();
  T.syncFromTechnicalScan([linha('FLRY3')], { market: 'BR', tf: '1d' });
  const x = T.sinaisTecnico()[0];
  const est = T.travaDoSinal(x, null);
  assert.equal(est.estimativa, true);
  assert.equal(est.estrutura, 'Trava de Alta (Call)');
  assert.equal(est.strikeCompra, 25.5);
  assert.equal(est.strikeVenda, 28.5);
  assert.equal(est.debito, 1.14);
  const venc = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const opg = { ativo: 'FLRY3', spot: 24.9, series: [
    { c: 'FLRYA255', t: 'C', v: venc, k: 25.5, b: 1.2, a: 1.3 },
    { c: 'FLRYA285', t: 'C', v: venc, k: 28.5, b: 0.3, a: 0.36 },
    { c: 'FLRYM250', t: 'P', v: venc, k: 25, b: 1, a: 1.1 },
  ] };
  const real = T.travaDoSinal(x, opg);
  assert.equal(real.estimativa, false);
  assert.equal(real.codCompra, 'FLRYA255');
  assert.equal(real.codVenda, 'FLRYA285');
  assert.equal(real.debito, 1);
  assert.equal(real.ganhoMax, 2);
  assert.equal(real.breakeven, 26.5);
  // venda → trava de baixa com puts
  const v = T.travaDoSinal({ ...x, dir: 'sell', gatilho: 20, stop: 22, alvo1: 17 }, null);
  assert.equal(v.estrutura, 'Trava de Baixa (Put)');
  assert.ok(v.strikeVenda < v.strikeCompra);
  assert.equal(T.travaDoSinal({ ...x, market: 'US' }), null, 'Só B3');
});

test('v1299: "Adicionar à carteira de Opções" cria a trava e bloqueia duplicada da mesma raiz', () => {
  localStorage.clear();
  T.syncFromTechnicalScan([linha('FLRY3')], { market: 'BR', tf: '1d' });
  const r = T.adicionarTravaDoSinal('FLRY3', 'buy');
  assert.equal(r.ok, true);
  assert.equal(r.op.origem, 'tecnico');
  assert.match(r.op.explicacao, /Sinal do Técnico \(Pullback, nota 5,5\/10\)/);
  const ops = JSON.parse(localStorage.getItem('diario-carteira-opcoes-v1122'));
  assert.equal(ops.length, 1);
  assert.equal(T.adicionarTravaDoSinal('FLRY3', 'buy').ok, false);
  const h = T.renderSinaisOpcoes();
  assert.match(h, /TRAVAS A PARTIR DO TÉCNICO/);
  assert.match(h, /Já há trava ativa de FLRY/);
});
