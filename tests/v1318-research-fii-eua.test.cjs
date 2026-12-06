'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');

test('v1318: Ranking EUA não quebra quando a ação tem consenso de Wall Street ("preco is not defined")', () => {
  global.window = globalThis;
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const T = require('../src/analysis/research-teses-quant.js');
  globalThis.DiarioConsensoBtc = { consenso: {}, btc: {}, consenso_us: { AAPL: { alvoMedio: 240, recChave: 'buy' } } };
  const a = T.avaliarQuantAcao({ ticker: 'AAPL', market: 'US', price: 200, pl: 28, roe: 150, roic: 45, dy: 0.5, liquidez: 5e9 });
  assert.ok(a, 'avaliou');
  assert.match(String(a.explicacao), /consenso dos analistas projeta \+20%/);
  // preço só no campo de referência do snapshot americano também serve para o consenso
  const b = T.avaliarQuantAcao({ ticker: 'AAPL', market: 'US', preco_referencia: 200, pl: 28 });
  assert.ok(b);
  const src = fs.readFileSync(path.join(raiz, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.doesNotMatch(src, /alvoMedio&&preco>0/);
  // ação americana: alvo do consenso em dólar, nunca "R$"
  const c = T.avaliarQuantAcao({ ticker: 'AAPL', exchange: 'NASDAQ', market_cap_usd: 3e12, price: 200, pl: 28, roe: 150, roic: 45, dy: 0.5, liquidez: 5e9 });
  assert.match(String(c.explicacao), /alvo US\$ 240/);
  assert.doesNotMatch(String(c.explicacao), /R\$/);
  assert.doesNotMatch(src, /valor justo \(R\$ '/);
});

test('v1318: ficha do FII com os mesmos blocos da ação, métricas de FII e pares', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/analysis/analises-plus.js'), 'utf8');
  assert.match(src, /body=leituraFii\(fii,c1318\)\+painelFii\(fii,c1318\)\+/);
  for (const g of ["'P / VP'", "'DY 12m'", "'FFO yield'", "'Spread NTN-B'", "'Liquidez/dia'", "'Vacância'", "'Nota FII'"]) assert.ok(src.includes('gaugeSvg(' + g), g);
  assert.match(src, /Bazin \(DY /);
  assert.match(src, /P\/VP dos pares/);
  assert.match(src, /Leitura do Analista \(resumo calculado\)/);
  assert.match(src, /distribui mais do que gera/);
  assert.match(src, /\['FFO yield',fii\.ffo_yield>0/);
});
