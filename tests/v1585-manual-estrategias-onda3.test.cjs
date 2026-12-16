'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const M = require('../src/analysis/estrategias-canonicas-v1585.js');
const Tec = require('../src/analysis/tecnico-engine.js');
const Rtq = require('../src/analysis/research-teses-quant.js');
const Lab = require('../src/analysis/laboratorio-estrategias.js');

function mkCandles(len, base = 50) {
  const out = [];
  const t0 = Date.UTC(2025, 0, 6);
  for (let i = 0; i < len; i++) {
    const c = base + i * 0.25 + Math.sin(i / 4) * 0.4;
    out.push({ t: t0 + i * 86400000, o: c - 0.15, h: c + 0.4, l: c - 0.4, c, v: 1500 + i * 10 });
  }
  return out;
}

test('Onda 3 Opções: Black-Scholes calcula todas as 5 gregas (delta, gamma, theta, vega, rho)', () => {
  const call = M.blackScholesGreeks({ tipo: 'C', S: 100, K: 100, dias: 30, r: 0.105, sigma: 0.30 });
  const put = M.blackScholesGreeks({ tipo: 'P', S: 100, K: 100, dias: 30, r: 0.105, sigma: 0.30 });
  assert.ok(call.delta > 0.45 && call.delta < 0.65);
  assert.ok(put.delta < -0.35 && put.delta > -0.55);
  assert.ok(call.gamma > 0 && call.vega > 0 && call.theta < 0 && call.rho > 0);
  assert.ok(put.rho < 0);
});

test('Onda 3 Opções: avalia estruturas do Manual (Seções 15-23) com payoff no vencimento e data intermediária', () => {
  for (const id of ['protective_put', 'collar', 'long_straddle', 'calendar_spread', 'diagonal_spread', 'iron_butterfly_short', 'iron_butterfly_long', 'iron_condor', 'long_sintetico', 'risk_reversal']) {
    const res = M.avaliarEstruturaOpcoesManual(id, {
      S: 100, sigma: 0.28, r: 0.105, dias: 30, diasLongo: 60,
      cadeiaDisponivel: true, bidAskValido: true, multiplicador: 100
    });
    assert.equal(res.ok, true, `Falhou ${id}`);
    assert.equal(res.montagemLiberada, true);
    assert.ok(res.gregasAgregadas && Number.isFinite(res.gregasAgregadas.delta));
    assert.ok(Array.isArray(res.cenariosPayoff) && res.cenariosPayoff.length > 10);
    assert.ok(Number.isFinite(res.cenariosPayoff[0].pnlIntermediario));
    assert.ok(Number.isFinite(res.cenariosPayoff[0].pnlVencimento));
  }
});

test('Onda 3 Opções (Seção 24/25): bloqueia montagem automática se faltar bid/ask, cadeia ou multiplicador', () => {
  const resSemChain = M.avaliarEstruturaOpcoesManual('iron_condor', {
    S: 100, sigma: 0.28, dias: 30,
    cadeiaDisponivel: false, bidAskValido: false, multiplicador: 0
  });
  assert.equal(resSemChain.ok, true);
  assert.equal(resSemChain.montagemLiberada, false);
  assert.ok(resSemChain.bloqueios.length >= 3);
});

test('Onda 3 Integração Oficial: Técnico (examine.manualV16), Teses/Opções (montarEstruturaOpcoes.manualCanonica) e Laboratório', () => {
  const candles = mkCandles(70, 40);
  const ex = Tec.examine(candles);
  assert.ok(ex.manualV16, 'examine() deve expor manualV16');
  assert.equal(ex.manualV16.painel.length, 18);

  const op = Rtq.montarEstruturaOpcoes('condor', { S: 50, sigma: 0.30, r: 0.105 });
  assert.equal(op.ok, true);
  assert.ok(op.est.manualCanonica, 'montarEstruturaOpcoes deve anexar manualCanonica');
  assert.equal(op.est.manualCanonica.id, 'iron_condor');
  assert.equal(op.est.manualCanonica.montagemLiberada, false, 'Sem opgRow/bid-ask real deve sinalizar bloqueio da Seção 24');

  const cat = Lab.catalogoManualV16();
  assert.ok(cat && cat.metodologias.length === 18);
  assert.ok(cat.estruturasOpcoes.length >= 20);
});
