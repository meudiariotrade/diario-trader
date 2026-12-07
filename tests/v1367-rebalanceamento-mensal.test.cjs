'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function carregarEngine() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  const win = {
    localStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    document: { createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {} }), addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] },
    location: { href: 'https://diario.test/', hostname: 'diario.test' },
    navigator: { userAgent: 'node-test' },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    Intl, Date, Math, JSON, Map, Set, Array, Object, Number, String, Boolean, RegExp, Error, Promise,
    console,
  };
  win.window = win;
  win.self = win;
  win.globalThis = win;
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'analysis', 'research-teses-quant.js'), 'utf8');
  vm.runInNewContext(code, win, { filename: 'research-teses-quant.js' });
  return { api: win.DiarioResearchTeses, store };
}

function makeRow(ticker, setor, pl, roe, dy, preco = 20) {
  return {
    ticker,
    empresa: `Empresa ${ticker}`,
    setor,
    preco,
    liquidez: 50_000_000,
    pl,
    pvp: 1.2,
    dy,
    roe,
    roic: Math.max(12, roe - 2),
    margem_liq: 18,
    div_liq_ebitda: 0.8,
    fcf_yield: 12,
    fscore: 8,
    saude5: 4.2,
  };
}

test('v1367: rebalancearCarteiraMensal com zerarHisterese não gera saída fantasma nem reseta entrada de ativo mantido via teto setorial', () => {
  const { api } = carregarEngine();
  // 8 bancos no topo do ranking bruto (apenas 3 cabem pelo teto setorial) + 9 empresas de outros setores
  // Logo as últimas da carteira efetiva têm rank bruto > 12 (ex.: #13..#17), exatamente como INTB3/VLID3!
  const rows = [
    makeRow('BCO13', 'Financeiro', 4.0, 28, 12),
    makeRow('BCO23', 'Financeiro', 4.2, 27, 11.5),
    makeRow('BCO33', 'Financeiro', 4.4, 26, 11),
    makeRow('BCO43', 'Financeiro', 4.6, 25, 10.5),
    makeRow('BCO53', 'Financeiro', 4.8, 24, 10),
    makeRow('BCO63', 'Financeiro', 5.0, 23, 9.5),
    makeRow('BCO73', 'Financeiro', 5.2, 22, 9),
    makeRow('BCO83', 'Financeiro', 5.4, 21, 8.5),
    makeRow('IND13', 'Industrial', 5.5, 22, 8),
    makeRow('IND23', 'Industrial', 5.7, 21, 7.8),
    makeRow('IND33', 'Industrial', 5.9, 20, 7.5),
    makeRow('TEC13', 'Tecnologia', 6.1, 20, 7.2),
    makeRow('TEC23', 'Tecnologia', 6.3, 19.5, 7.0),
    makeRow('TEC33', 'Tecnologia', 6.5, 19.0, 6.8),
    makeRow('SAU13', 'Saude', 6.7, 18.5, 6.5),
    makeRow('INTB3', 'Telecom', 6.9, 18.0, 6.2, 17.17),
    makeRow('VLID3', 'Servicos', 7.1, 17.5, 6.0, 15.93),
  ];

  // 1ª montagem
  const c1 = api.rebalancearCarteiraMensal(rows, { forcar: true, zerarHisterese: true });
  assert.equal(c1.posicoes.length, 12);
  const posVlid1 = c1.posicoes.find((p) => p.ticker === 'VLID3');
  const posIntb1 = c1.posicoes.find((p) => p.ticker === 'INTB3');
  assert.ok(posVlid1, 'VLID3 deve entrar na carteira efetiva pelo teto setorial');
  assert.ok(posIntb1, 'INTB3 deve entrar na carteira efetiva pelo teto setorial');

  // Rebalanceamento manual repetido (mesmo universo, preços levemente diferentes)
  const rows2 = rows.map((r) => (r.ticker === 'VLID3' ? { ...r, preco: 16.5 } : r));
  const c2 = api.rebalancearCarteiraMensal(rows2, { forcar: true, zerarHisterese: true });
  assert.equal(c2.posicoes.length, 12);
  assert.equal(c2.historico.length, 0, 'Não pode haver saída fantasma no histórico quando nenhum ativo saiu de fato');
  assert.equal(c2.ultimoRebal.entradas.length, 0);
  assert.equal(c2.ultimoRebal.saidas.length, 0);

  const posVlid2 = c2.posicoes.find((p) => p.ticker === 'VLID3');
  assert.equal(posVlid2.mantida, true);
  assert.equal(posVlid2.entradaEm, posVlid1.entradaEm, 'Data de entrada original deve ser preservada');
  assert.equal(posVlid2.precoEntrada, 15.93, 'Preço de entrada original deve ser preservado');
  assert.equal(posVlid2.precoAtual, 16.5);

  // Agora força saída REAL de VLID3 (reprovando P/L) e entrada de NOVA3
  const rows3 = [
    ...rows2.map((r) => (r.ticker === 'VLID3' ? { ...r, pl: -5 } : r)),
    makeRow('NOVA3', 'Varejo', 6.8, 19, 6.5, 25),
  ];
  const c3 = api.rebalancearCarteiraMensal(rows3, { forcar: true, zerarHisterese: true });
  assert.equal(c3.posicoes.some((p) => p.ticker === 'VLID3'), false, 'VLID3 deve sair de posicoes');
  assert.equal(c3.posicoes.some((p) => p.ticker === 'NOVA3'), true, 'NOVA3 deve entrar em posicoes');
  assert.equal(c3.historico.length, 1, 'Apenas a saída real de VLID3 deve constar no histórico');
  assert.equal(c3.historico[0].ticker, 'VLID3');
  assert.deepEqual(Array.from(c3.ultimoRebal.saidas), ['VLID3']);
  assert.deepEqual(Array.from(c3.ultimoRebal.entradas), ['NOVA3']);
});
