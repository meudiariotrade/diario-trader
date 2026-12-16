'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const EC = require('../src/analysis/estrategias-canonicas-v1585.js');

function mkCandles(n, fn) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = fn(i);
    out.push({
      t: 1700000000 + i * 86400,
      o: c.o ?? c.c,
      h: c.h ?? Math.max(c.o ?? c.c, c.c) * 1.01,
      l: c.l ?? Math.min(c.o ?? c.c, c.c) * 0.99,
      c: c.c,
      v: c.v ?? 100000
    });
  }
  return out;
}

test('Onda 1 - Pring KST calcula serie pura (ROC 10/15/20/30 + SMA 10/10/10/15 pesos 1,2,3,4) sem misturar MACD', () => {
  const candles = mkCandles(90, (i) => ({ c: 100 + Math.sin(i / 6) * 8 + i * 0.2, v: 100000 }));
  const res = EC.avaliarSinalCanonico('pring_kst', candles, { timeframe: '1d' });
  assert.equal(res.id, 'pring_kst');
  assert.equal(res.manualSecao, 'v1.5-1');
  assert.equal(res.confiabilidade, EC.CONFIABILIDADE.CLASSICA_DOCUMENTADA);
  assert.ok(res.setup.includes('ROC(10/15/20/30)'));
  assert.ok(res.adaptacoes.some((a) => a.includes('MACD(12,26,9)')));
});

test('Onda 1 - Pocket Pivot compara volume de alta contra maior queda dos 10 pregoes anteriores (excluindo atual)', () => {
  const candles = mkCandles(65, (i) => {
    if (i === 64) return { o: 118, h: 125, l: 117, c: 124, v: 500000 };
    if (i >= 54 && i <= 63 && i % 2 === 0) return { o: 117, h: 118, l: 115, c: 116, v: 250000 };
    return { o: 100 + i * 0.3, h: 101 + i * 0.3, l: 99 + i * 0.3, c: 100.5 + i * 0.3, v: 120000 };
  });
  const res = EC.avaliarSinalCanonico('pocket_pivot', candles);
  assert.equal(res.id, 'pocket_pivot');
  assert.equal(res.estado, EC.ESTADOS.ACIONADO);
  assert.equal(res.direcao, 'compra');
  assert.ok(res.evidencias.some((e) => e.includes('Volume > máx queda 10d anteriores: Sim')));
});

test('Onda 1 - Minervini SEPA e hibrido (v1.6): bloqueia aprovacao completa sem fundamentos e reprova se EPS/Receita negativos', () => {
  const candles = mkCandles(260, (i) => ({ c: 20 + i * 0.25, v: 200000 - i * 100 }));
  const semFund = EC.avaliarSinalCanonico('minervini_sepa', candles, { rs: 85 });
  assert.equal(semFund.tipo, 'hibrida');
  assert.notEqual(semFund.estado, EC.ESTADOS.ACIONADO);
  assert.ok(semFund.checklist.some((c) => c.includes('nao_disponivel_nao_verificado')));

  const reprovado = EC.avaliarSinalCanonico('minervini_sepa', candles, {
    rs: 85,
    fundamentos: { epsCresc: -12, receitaCresc: -5, margemOk: false, periodo: '3T26' }
  });
  assert.equal(reprovado.estado, EC.ESTADOS.INVALIDADO);
  assert.ok(reprovado.bloqueios.some((b) => b.includes('reprovado')));
});

test('Onda 1 - ONeil CAN SLIM distingue modulo tecnico adaptado de CAN SLIM completo (v1.6)', () => {
  const candles = mkCandles(140, (i) => ({ c: 50 + i * 0.1, v: 100000 }));
  const semFund = EC.avaliarSinalCanonico('oneil_canslim', candles);
  assert.ok(semFund.nome.includes('módulo técnico adaptado'));
  assert.ok(semFund.checklist.some((c) => c.includes('nao_disponivel_nao_verificado')));

  const comFund = EC.avaliarSinalCanonico('oneil_canslim', candles, {
    fundamentos: { epsTrimCresc: 32, epsAnualCresc: 25, catalisador: 'Expansão', institucional: 'Crescente' }
  });
  assert.ok(comFund.nome.includes('CAN SLIM completo'));
});

test('Onda 1 - Sinal canonico unico alimenta Tecnico, Swing e Opcoes (bloqueia opcoes sem bid/ask)', () => {
  const candles = mkCandles(65, (i) => {
    if (i === 64) return { o: 118, h: 125, l: 117, c: 124, v: 500000 };
    if (i >= 54 && i <= 63 && i % 2 === 0) return { o: 117, h: 118, l: 115, c: 116, v: 250000 };
    return { o: 100 + i * 0.3, h: 101 + i * 0.3, l: 99 + i * 0.3, c: 100.5 + i * 0.3, v: 120000 };
  });
  const sinal = EC.avaliarSinalCanonico('pocket_pivot', candles);
  const tec = EC.consumirParaTecnico(sinal);
  const swg = EC.consumirParaSwing(sinal, 10000, 0.01);
  const opcBloq = EC.consumirParaOpcoes(sinal, { cadeiaDisponivel: false });
  const opcOk = EC.consumirParaOpcoes(sinal, { cadeiaDisponivel: true, bidAskValido: true, multiplicador: 1 });

  assert.equal(tec.direcao, swg.direcao);
  assert.equal(swg.direcao, opcBloq.viesObjeto);
  assert.equal(opcBloq.montagemLiberada, false);
  assert.equal(opcOk.montagemLiberada, true);
});
