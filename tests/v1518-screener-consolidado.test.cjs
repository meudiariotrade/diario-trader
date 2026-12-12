'use strict';
// v1518: Screener — ranking P/L × ROE e ranking consolidado (média dos percentis de 3+ listas).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync('src/analysis/analises.js', 'utf8');
const ini = src.indexOf('const rankMemo=new WeakMap();'), fim = src.indexOf('/* v853: medianas do mercado inteiro');
const universo = [
  { ticker: 'AAA3', score_quant_br: 9, roic: 30, roe: 25, ev_ebitda: 4, pl: 6, dividend_yield: 8, setor: 'Energia' },
  { ticker: 'BBB3', score_quant_br: 7, roic: 20, roe: 18, ev_ebitda: 6, pl: 9, dividend_yield: 5, setor: 'Varejo' },
  { ticker: 'CCC3', score_quant_br: 5, roic: 10, roe: 10, ev_ebitda: 9, pl: 15, dividend_yield: 2, setor: 'Indústria' },
  { ticker: 'BANC4', score_quant_br: 8, roe: 22, pl: 7, dividend_yield: 9, setor: 'Bancos' },
  { ticker: 'PREJ3', score_quant_br: 2, roic: -5, roe: -10, ev_ebitda: -3, pl: -4, setor: 'Varejo' },
];
const ctx = { snapshotMemory: new Map([['BR', { data: { universe_rows: universo } }]]), Map, WeakMap, Number, String };
const rankings = vm.runInNewContext(src.slice(ini, fim) + '\nrankings', ctx);
const r = rankings('br');

test('P/L × ROE soma as posições (P/L menor e ROE maior, só positivos) e inclui bancos', () => {
  assert.equal(r.get('AAA3').plroe, 1);
  assert.equal(r.get('BANC4').plroe, 2);
  assert.equal(r.get('BBB3').plroe, 3);
  assert.equal(r.get('CCC3').plroe, 4);
  assert.equal(r.get('PREJ3').plroe, null, 'P/L e ROE negativos ficam de fora');
});

test('consolidado: média dos percentis (N − posição + 1)/N, só com 3+ listas', () => {
  // AAA3: rk 1/5, mag 1/3, rdy 2/4, plroe 1/4 → (1 + 1 + 0,75 + 1)/4
  assert.equal(r.get('AAA3').cons, 1);
  assert.ok(Math.abs(r.get('AAA3').consPct - (1 + 1 + 0.75 + 1) / 4) < 1e-12);
  assert.equal(r.get('AAA3').consListas, 4);
  // Banco fica fora da Fórmula Mágica, mas está em 3 listas (rk, rdy, plroe).
  assert.equal(r.get('BANC4').consListas, 3);
  assert.ok(r.get('BANC4').cons > 0);
  // PREJ3 só está no ranking geral → sem consolidado.
  assert.equal(r.get('PREJ3').cons, null);
});

test('tela: ordenação e colunas novas no Brasil e nos EUA', () => {
  assert.equal((src.match(/\['plroe','P\/L × ROE'\],\['cons','Ranking consolidado'\]/g) || []).length, 2);
  assert.equal((src.match(/th\('Consolidado','cons'/g) || []).length, 2);
  assert.match(src, /rkOrd=\{mag:'mag',rkdy:'rdy',rk:'rk',plroe:'plroe',cons:'cons'\}/);
  assert.match(src, /bt1518Html\(\)/);
});
