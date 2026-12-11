'use strict';
// v1488 — aba Pulso (Relações entre mercados): sem a série diária do Ibovespa (Yahoo falhou),
// a análise de dias parecidos é pulada em vez de quebrar a tela com "undefined is not an object".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync('src/domains/core/17-fontes-e-balancos.js', 'utf8');

test('laço dos dias parecidos só roda com a série do Ibovespa', () => {
  const i = src.indexOf('for (let X = 0; X < 4 && oe.length && A().series.IBOV; X++)');
  assert.ok(i > 0, 'guarda da série do Ibovespa');
  // todo acesso direto a series.IBOV.d fica dentro desse laço
  const usos = [...src.matchAll(/A\(\)\.series\.IBOV(?:\.d|,)/g)].map((m) => m.index);
  assert.ok(usos.length >= 3);
  for (const u of usos) assert.ok(u > i && u < i + 2500, 'acesso fora da guarda');
});

test('lógica do laço: sem IBOV não entra, com IBOV entra', () => {
  const rodar = (series) => { const A = () => ({ series }); const oe = ['USDBRL']; let n = 0;
    for (let X = 0; X < 4 && oe.length && A().series.IBOV; X++) { n++; oe.pop(); } return n; };
  assert.equal(rodar({ USDBRL: { d: [], c: [] } }), 0);
  assert.equal(rodar({ IBOV: { d: [], c: [] }, USDBRL: { d: [], c: [] } }), 1);
});
