'use strict';
// v1526: Dupla Confluência com uma regra só (a do Teses & Quant) no Técnico e no Teses & Quant.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const DC = require('../src/shared/dupla-confluencia-v1526.js');

test('fundamento aprovado: nota ≥ 62, ROE ≥ 10% e justo > 1,1 × preço quando há os dois', () => {
  assert.equal(DC.fundamentoOk({ nota: 62, roe: 10, justo: 11.1, preco: 10 }), true);
  assert.equal(DC.fundamentoOk({ nota: 61.9, roe: 20, justo: 20, preco: 10 }), false);
  assert.equal(DC.fundamentoOk({ nota: 80, roe: 9.9, justo: 20, preco: 10 }), false);
  assert.equal(DC.fundamentoOk({ nota: 80, roe: null }), false, 'sem ROE não aprova');
  assert.equal(DC.fundamentoOk({ nota: 80, roe: 15, justo: 11, preco: 10 }), false, 'margem de 10% não basta: precisa passar de 1,1×');
  assert.equal(DC.fundamentoOk({ nota: 80, roe: 15 }), true, 'sem preço justo, vale nota + ROE (igual ao Teses & Quant)');
  assert.equal(DC.fundamentoOk({ nota: 2.6, roe: 15 }), true, 'Nota Raio-X 0–4 vira 0–100 (2,6 × 25 = 65)');
  assert.equal(DC.fundamentoOk({ nota: null, roe: 30 }), false);
});

test('as duas telas chamam a mesma regra e a Biblioteca descreve a regra nova', () => {
  const tec = fs.readFileSync('src/analysis/tecnico-ui.js', 'utf8');
  const tq = fs.readFileSync('src/analysis/research-teses-quant.js', 'utf8');
  const bib = fs.readFileSync('src/analysis/estrategias-biblioteca.js', 'utf8');
  assert.match(tec, /case 'dupla':return duplaFund1526\(r\)&&/);
  assert.doesNotMatch(tec, /r\.fund>=65/);
  assert.match(tec, /DC\.fundamentoOk\(\{nota:r\.fund,roe:r\.fundamentals\?\.roe/);
  assert.match(tq, /DC\.fundamentoOk\(\{nota:fNota,roe:f\.roe,justo:fJusto,preco:fPx\}\)/);
  assert.match(bib, /Nota fundamentalista ≥ 62 \(de 100\), ROE ≥ 10%/);
  assert.match(fs.readFileSync('src/index.html', 'utf8'), /dupla-confluencia-v1526\.js/);
});
