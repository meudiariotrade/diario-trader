'use strict';
// v1524: o catálogo canônico do Conselho (v1520) substitui o objeto CONSELHO de analises.js inteiro.
// Cada especialista precisa trazer tudo que a tela usa, e o comando padrão precisa ser aceito pelo Conselho.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../src/shared/conselho-catalogo-v1520.js');
const M = require('../src/analysis/analises-modelo.js');

const src = fs.readFileSync('src/analysis/analises.js', 'utf8');
const ini = src.indexOf('const CONSELHO=w.DiarioConselhoCatalogo?.MAPA||{');
const fim = src.indexOf('\n };', ini);
const reserva = src.slice(ini, fim);

test('catálogo tem os mesmos 8 especialistas da reserva de analises.js', () => {
  const ids = [...reserva.matchAll(/\n\s+([a-z]+):\{id:'/g)].map((m) => m[1]).sort();
  assert.deepEqual(C.LISTA.map((m) => m.id).sort(), ids);
});

test('cada especialista traz todos os campos que a tela do Conselho lê (inclusive cta e tema)', () => {
  const campos = [...new Set([...reserva.matchAll(/[{,]([a-z]+):'/g)].map((m) => m[1]))];
  assert.ok(campos.includes('cta') && campos.includes('tema'));
  for (const m of C.LISTA) for (const k of campos) assert.ok(String(m[k] || '').trim(), `${m.id} sem "${k}"`);
});

test('comando padrão de cada especialista é aceito: motor do Conselho, ou @helmer/@dalio enviados à Áurea', () => {
  for (const m of C.LISTA) {
    if (/^\s*@(helmer|dalio)\b/i.test(m.cmd)) { assert.ok(['helmer', 'dalio'].includes(m.id), m.id); continue; }
    const cmd = /^CARTEIRA\s*$/i.test(m.cmd) ? 'CARTEIRA PETR4' : m.cmd; // comCarteira() completa com os ativos da carteira
    assert.doesNotThrow(() => M.command(cmd), `${m.id}: "${m.cmd}"`);
  }
});
