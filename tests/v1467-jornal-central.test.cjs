'use strict';
// v1467: a tela antiga do Jornal do Pregão (Mercado › "jr") saiu.
// Todo caminho que pedia "jr" abre a Central de Notícias na aba Jornal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');

function trechoAcessor() {
  const s = ler('src/domains/core/04-analises-e-estudos.js');
  const i = s.indexOf('/* v1467:');
  const f = s.indexOf('function vMercado() {', i);
  assert.ok(i > 0 && f > i, 'acessor v1467 presente antes de vMercado');
  return s.slice(i, f);
}

function rodar(tabInicial) {
  const ctx = { MKT: { tab: tabInicial } };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(trechoAcessor(), ctx);
  return ctx;
}

test('pedir "jr" leva para Notícias e marca a aba Jornal da Central', () => {
  const c = rodar('cq');
  assert.equal(c.MKT.tab, 'cq');
  assert.equal(c.__dtNtModo, undefined);
  c.MKT.tab = 'jr';
  assert.equal(c.MKT.tab, 'nt');
  assert.equal(c.__dtNtModo, 'jornal');
  c.MKT.tab = 'ag';
  assert.equal(c.MKT.tab, 'ag');
});

test('aba "jr" salva de antes abre direto a Central na aba Jornal', () => {
  const c = rodar('jr');
  assert.equal(c.MKT.tab, 'nt');
  assert.equal(c.__dtNtModo, 'jornal');
  assert.equal(JSON.parse(JSON.stringify(c.MKT)).tab, 'nt');
});

test('a tela antiga do Jornal não é mais desenhada no Mercado', () => {
  const s = ler('src/domains/core/15-jornal-e-agenda.js');
  assert.doesNotMatch(s, /MKT\.tab === "jr" \? vJornal\(\)/);
});

test('a Central de Notícias abre na aba Jornal quando o Jornal foi pedido', () => {
  const s = ler('src/navigation/mesa-tv-v1244.js');
  assert.match(s, /const pedido = root\.__dtNtModo;[\s\S]{0,160}st\.ntModo = 'jornal'/);
});

test('o botão do Radar da Mesa continua pedindo o Jornal e não promete carregar dado', () => {
  const s = ler('src/domains/layers/03-apresentacao.js');
  assert.match(s, /data-v4mkt="jr">Abrir o Jornal do Pregão/);
  assert.doesNotMatch(s, /Abra o Jornal do Pregão para carregar/);
});
