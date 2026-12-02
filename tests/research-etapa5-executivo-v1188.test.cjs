const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const teses = require('../src/analysis/research-teses-quant.js');

test('v1188: resumoExecutivoMesa consolida Top 3 Convicções, Alertas de Risco e Mudanças da Semana', () => {
  const nowMs = Date.parse('2026-12-01T12:00:00Z');
  const mensal = {
    mesRef: '2026-12',
    posicoes: [
      { ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petroleo', precoEntrada: 38, precoAtual: 40, retornoPct: 5.2, saude5: 4.1, fscore: 8, scoreMensal: 88, motivo: 'Saúde 4,1/5' },
      { ticker: 'VALE3', empresa: 'Vale', setor: 'Mineracao', precoEntrada: 60, precoAtual: 52, retornoPct: -13.3, saude5: 3.6, fscore: 7, scoreMensal: 79, motivo: 'Saúde 3,6/5' },
      { ticker: 'PRIO3', empresa: 'PRIO', setor: 'Petroleo', precoEntrada: 44, precoAtual: 46, retornoPct: 4.5, saude5: 3.8, fscore: 7, scoreMensal: 82, motivo: 'Saúde 3,8/5' },
      { ticker: 'WEGE3', empresa: 'WEG', setor: 'Industria', precoEntrada: 50, precoAtual: 53, retornoPct: 6.0, saude5: 4.3, fscore: 8, scoreMensal: 91, motivo: 'Saúde 4,3/5' },
    ],
    rebalanceamentos: [{ mes: '2026-12', entradas: ['WEGE3', 'PRIO3'] }],
    historico: [{ ticker: 'MGLU3', motivoSaida: 'Reprovada pela régua dura', retornoPct: -8.2 }],
  };
  const tecs = [{ ticker: 'WEGE3', status: 'ativa', originais: { entrada: 50, stop: 46.5 } }];
  const cal = [{ ticker: 'PETR4', data: '2026-12-03' }];

  const res = teses.resumoExecutivoMesa({ mensal, tecs, nowMs, calendarioBalancos: cal });
  assert.equal(res.conviccoes.length, 3);
  assert.equal(res.conviccoes[0].ticker, 'WEGE3', 'WEGE3 com Dupla Confluência deve liderar convicções');
  assert.equal(res.conviccoes[0].dupla, true);
  assert.equal(res.conviccoes[0].invalidacao, 46.5);
  assert.ok(res.alertas.length >= 2, 'Deve alertar concentração em Commodities/China e balanço próximo de PETR4');
  assert.ok(res.mudancas.entradas.includes('WEGE3'));
  assert.equal(res.mudancas.saidas[0].ticker, 'MGLU3');
});

test('v1188: analises.js integra resumoExecutivoCard sem <nav> e sem inline onclick', () => {
  const src = fs.readFileSync('src/analysis/analises.js', 'utf8');
  assert.match(src, /function resumoExecutivoCard\(\)/);
  assert.match(src, /\$\{resumoExecutivoCard\(\)\}/);
  assert.doesNotMatch(src, /resumoExecutivoCard[\s\S]*?<nav\b/);
  assert.doesNotMatch(src, /resumoExecutivoCard[\s\S]*?onclick=/i);
});
