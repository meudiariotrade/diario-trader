const test = require('node:test');
const assert = require('node:assert/strict');
const SI = require('../src/analysis/screeners-inteligencia.js');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const teses = require('../src/analysis/research-teses-quant.js');

test('v1193: dynamicValuationBR ancora Ke real e Bazin na NTN-B real (Tesouro IPCA+) quando disponível', () => {
  const papel = { ticker: 'TAEE11', setor: 'Energia Eletrica', preco_referencia: 35, pl: 9.5, pvp: 1.7, dividend_yield: 8.5, roe: 18 };
  const ntnbBaixa = SI.dynamicValuationBR(papel, { brasil: { selic_meta: { valor: 13.75 }, ntnb_real: { valor: 5.5 } } });
  const ntnbAlta = SI.dynamicValuationBR(papel, { brasil: { selic_meta: { valor: 13.75 }, ntnb_real: { valor: 7.8 } } });
  assert.ok(ntnbAlta.keRealPct > ntnbBaixa.keRealPct);
  assert.ok(ntnbAlta.yieldBazinPct > ntnbBaixa.yieldBazinPct);
  assert.ok(ntnbAlta.bazinDin < ntnbBaixa.bazinDin);
});

test('v1193: avaliarQuantAcao pontua compra relevante e penaliza venda relevante de Insiders (CVM 44)', () => {
  const base = { ticker: 'WEGE3', setor: 'Industria', preco: 50, pl: 24, roe: 25, roic: 22, margem_liq: 16, div_liq_ebitda: -0.2, mm200: 8, mom: 12 };
  const compra = teses.avaliarQuantAcao(base, { insidersCache: { porTicker: { WEGE3: { mes: '2026-11', liquido: 5e6 } } } });
  const venda = teses.avaliarQuantAcao(base, { insidersCache: { porTicker: { WEGE3: { mes: '2026-11', liquido: -6e6 } } } });
  assert.ok(compra.scoreMensal > venda.scoreMensal, `Compra insider (${compra.scoreMensal}) deve superar venda insider (${venda.scoreMensal})`);
});

test('v1193: atribuicaoPerformance decompõe contribuição em pontos percentuais por setor', () => {
  const pos = [
    { ticker: 'ITUB4', setor: 'Bancos', retornoTotalPct: 12.0 },
    { ticker: 'BBAS3', setor: 'Bancos', retornoTotalPct: 8.0 },
    { ticker: 'PETR4', setor: 'Petroleo', retornoTotalPct: -4.0 },
    { ticker: 'EGIE3', setor: 'Energia', retornoTotalPct: 4.0 },
  ];
  const at = teses.atribuicaoPerformance(pos);
  assert.equal(at.retornoTotalPct, 5.0);
  assert.equal(at.porSetor[0].setor, 'Bancos');
  assert.equal(at.porSetor[0].contribuicaoPp, 5.0);
  const soma = at.porSetor.reduce((s, x) => s + x.contribuicaoPp, 0);
  assert.equal(Number(soma.toFixed(2)), 5.0);
});
