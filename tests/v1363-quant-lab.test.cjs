const test = require('node:test');
const assert = require('node:assert/strict');
const ql = require('../src/shared/quant-lab-v1363.js');

test('v1363 QuantStats: calcula Sharpe, Sortino, Max DD, Profit Factor e Expectância', () => {
  const trades = [
    { d: '2026-01-10', res: 1200, est: 'Pullback' },
    { d: '2026-01-15', res: -400, est: 'Pullback' },
    { d: '2026-02-04', res: 900, est: 'Rompimento' },
    { d: '2026-02-18', res: -300, est: 'Rompimento' },
    { d: '2026-03-02', res: 1500, est: 'Pullback' },
  ];
  const ts = ql.calcularTearsheet(trades, 50000);
  assert.equal(ts.n, 5);
  assert.equal(ts.pnlTotal, 2900);
  assert.equal(ts.winRate, 60);
  assert.ok(ts.profitFactor > 4);
  assert.ok(ts.maxDdPct < 0);
  assert.equal(ts.mensal.length, 3);
});

test('v1363 Backtest Trade-a-Trade: executa cruzamento de médias descontando taxas e slippage', () => {
  const candles = [];
  for (let i = 0; i < 60; i++) {
    const px = i < 25 ? 40 - i * 0.2 : 35 + (i - 25) * 0.6;
    candles.push({ d: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, o: px, h: px * 1.01, l: px * 0.99, c: px });
  }
  const bt = ql.rodarBacktest(candles, { estrategia: 'cruzamento_mm', capital: 20000, taxaBps: 5, slippageBps: 5 });
  assert.ok(bt.nTrades >= 1);
  assert.ok(bt.totalCustos > 0);
  assert.ok(bt.retornoLiquidoPct > 0);
});

test('v1363 Stress Test & CVaR 95%: aplica cenários históricos sobre a carteira', () => {
  const pos = [
    { tk: 'PETR4', cl: 'acao', val: 30000 },
    { tk: 'HGLG11', cl: 'fii', val: 20000 },
    { tk: 'SELIC', cl: 'rf', val: 50000 },
  ];
  const rets = Array.from({ length: 40 }, (_, i) => (i < 2 ? -0.045 : 0.004));
  const st = ql.calcularStressECvar(pos, rets);
  assert.equal(st.total, 100000);
  assert.equal(st.cenarios.length, 4);
  assert.ok(st.cenarios[0].impacto < 0);
  assert.equal(st.cvar95, -4.5);
});

test('v1363 Black-Scholes: calcula preço teórico e Gregas coerentes', () => {
  const call = ql.blackScholes({ tipo: 'call', S: 100, K: 100, dias: 30, r: 0.10, sigma: 0.30, hv: 0.20 });
  assert.ok(call.preco > 2 && call.preco < 7);
  assert.ok(call.delta > 0.45 && call.delta < 0.65);
  assert.ok(call.thetaDia < 0);
  assert.match(call.leituraIv, /IV cara/);
});

test('v1363 Paper Trade & Placar de Alfa: avalia stop/alvo com custos e classifica estratégias', () => {
  const ev = ql.avaliarPaper({ ticker: 'VALE3', dir: 'buy', entrada: 60, stop: 57, alvo: 66, qtd: 100, status: 'aberto' }, 66.5, 5);
  assert.equal(ev.status, 'alvo');
  assert.ok(ev.liquido > 600);
  const pl = ql.placarEstrategias([
    { res: 500, est: 'Pullback' }, { res: 400, est: 'Pullback' }, { res: -150, est: 'Pullback' },
    { res: -300, est: 'Contra-tendência' }, { res: -200, est: 'Contra-tendência' }, { res: -100, est: 'Contra-tendência' },
  ]);
  assert.equal(pl[0].nome, 'Pullback');
  assert.equal(pl[0].veredito, 'Manter / Escalar');
  assert.equal(pl[1].veredito, 'Desligar neste regime');
});
