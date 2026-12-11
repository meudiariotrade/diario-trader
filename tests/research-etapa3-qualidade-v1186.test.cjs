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

test('v1186: avaliarQuantAcao detecta qualidade de caixa (accruals), balanço defasado (>120d) e Força Relativa (RS)', () => {
  const nowMs = Date.parse('2026-12-01T12:00:00Z');
  const boaCaixa = teses.avaliarQuantAcao({
    ticker: 'WEGE3', setor: 'Bens Industriais', preco: 50, pl: 20, fcf_yield: 5.5,
    roe: 25, roic: 22, margem_liq: 16, div_liq_ebitda: -0.2, mm200: 10, mom: 18,
    balanco: '2026-09-30',
  }, { nowMs, momIndice: 6 });
  assert.equal(boaCaixa.qualidadeCaixa, 'alta');
  assert.equal(boaCaixa.balancoDefasado, false);
  assert.equal(boaCaixa.rsIndicePct, 12);

  const accrualRuim = teses.avaliarQuantAcao({
    ticker: 'TEST3', setor: 'Varejo', preco: 10, pl: 10, fcf_yield: 1.0,
    roe: 12, roic: 8, margem_liq: 5, div_liq_ebitda: 2.0, mm200: 2, mom: 2,
    balanco: '2026-03-31',
  }, { nowMs, momIndice: 10 });
  assert.equal(accrualRuim.qualidadeCaixa, 'baixa');
  assert.equal(accrualRuim.balancoDefasado, true);
  assert.equal(accrualRuim.rsIndicePct, -8);
});

test('v1186: proximoBalancoDias bloqueia novas entradas de Swing Trade e Opções na semana do balanço', () => {
  localStorage.clear();
  const nowMs = Date.parse('2026-12-01T12:00:00Z');
  const cal = [{ ticker: 'PETR4', data: '2026-12-04' }, { ticker: 'WEGE3', data: '2026-12-20' }];
  assert.equal(teses.proximoBalancoDias('PETR4', { nowMs, calendarioBalancos: cal }).bloqueado, true);
  assert.equal(teses.proximoBalancoDias('WEGE3', { nowMs, calendarioBalancos: cal }).bloqueado, false);

  const rows = [
    { ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petroleo', preco: 38, justo: 50, nota: 3.5, roe: 24, roic: 18, pl: 5, pvp: 1.2, dy: 14, div_liq_ebitda: 0.9, margem_liq: 20, liquidez: 900e6, mm200: 8, mom: 14, rsi: 55 },
    { ticker: 'WEGE3', empresa: 'WEG', setor: 'Industria', preco: 50, justo: 62, nota: 3.5, roe: 28, roic: 25, pl: 24, pvp: 8, dy: 1.6, div_liq_ebitda: -0.2, margem_liq: 17, liquidez: 300e6, mm200: 9, mom: 16, rsi: 56 },
  ];
  // v1287: entrada só por pullback; injeta candles com o preço atual no gatilho
  const { seriePullback } = require('./helpers/pullback-serie.cjs');
  const candles = {};
  for (const r of rows) {
    candles[r.ticker] = seriePullback(r.preco);
    const s = teses.detectarPullbackCompra(candles[r.ticker]);
    if (s.ok) r.preco = s.gatilho;
  }
  const sw = teses.syncSwingOportunidades(rows, { precoVivo: vivo(rows), market: 'BR', nowMs, calendarioBalancos: cal, candles });
  assert.equal(sw.criadas, 1, 'Deve abrir apenas WEGE3 e bloquear PETR4 por balanço próximo');
  assert.equal(sw.bloqueadasBalanco, 1);

  const ops = teses.syncRadarOpcoes(rows, { precoVivo: vivo(rows), market: 'BR', nowMs, calendarioBalancos: cal });
  assert.ok(!ops.some((o) => o.ticker === 'PETR4'), 'PETR4 não pode abrir trava de opções a 3 dias do balanço');
});
