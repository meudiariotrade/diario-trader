'use strict';
// v1469: Radar da Mesa com WIN, WDO e DI ao vivo, na mesma leitura das outras telas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const a = ler('src/domains/layers/03-apresentacao.js');
const corpo = a.slice(a.indexOf('const radar1465 = () => {'), a.indexOf('window.__dt1465Radar = radar1465;'));
const rodar = ({ JRN = { v: null }, window = {}, CQ, ht } = {}) =>
  new Function('JRN', 'window', 'CQ', 'ht', corpo + 'return radar1465();')(JRN, window, CQ, ht);
const agora = () => new Date().toISOString();
const ano = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(2, 4));
const diK = (n) => 'DI1F' + String(ano + n).padStart(2, '0');

test('WIN e WDO vêm da leitura central (Profit primeiro) com variação, fonte e hora', () => {
  const md = { get: (k) => ({ WIN: { px: 128450, d1: 0.42, fonte: 'Profit', priceAt: agora() }, WDO: { px: 5432.5, d1: -0.31, fonte: 'TradingView', priceAt: agora() } })[k] || null };
  const html = rodar({ window: { DiarioMarketData: md } });
  assert.match(html, /Radar da Mesa · ao vivo/);
  assert.match(html, /<b>128\.450<\/b> pts · <b class="g">\+0,42%<\/b> <small>Profit às \d\d:\d\d<\/small>/);
  assert.match(html, /<b>5\.432,5<\/b> · <b class="r">-0,31%<\/b> <small>TradingView às/);
  assert.doesNotMatch(html, /DI · Juros/);
});

test('DI usa o Profit fresco no primeiro vencimento de janeiro à frente, com pontos-base', () => {
  const pf = {
    [diK(0)]: { px: 14.9, pc: 14.8, at: agora() },
    [diK(2)]: { px: 13.25, pc: 13.3, at: agora() },
    [diK(1)]: { px: 13.875, pc: 13.83, at: agora() },
  };
  const html = rodar({ CQ: { pf } });
  assert.match(html, new RegExp(diK(1) + ' <b>13,875%</b> · \\+4,5 pb <small>Profit às'));
});

test('DI sem Profit fresco cai na mesma leitura do Início; sem nada, não inventa', () => {
  const velho = new Date(Date.now() - 10 * 60000).toISOString();
  const html = rodar({ CQ: { pf: { [diK(1)]: { px: 13.9, at: velho } } }, ht: (k) => (k === diK(1) ? { px: 13.81, d1: 0.1, ts: Date.now() } : null) });
  assert.match(html, new RegExp(diK(1) + ' <b>13,810%</b> <small>às'));
  assert.doesNotMatch(html, /pb/);
  assert.match(rodar({ CQ: { pf: {} }, ht: () => null }), /ainda não tem o Radar da Mesa/i);
});

test('o Radar aberto acompanha a barra de cotações sem rede e sem redesenhar à toa', () => {
  assert.match(a, /window\.__dt1469RadarVivo = \(\) => \{[\s\S]{0,300}if \(box\.dataset\.h !== html\) \{ box\.dataset\.h = html; box\.innerHTML = html; \}/);
  assert.match(ler('src/market/tape-live.js'), /if\(tab==='home'\)root\.__dt1469RadarVivo\?\.\(\);/);
});

test('o Jornal da Central repinta depois de capturar o Profit', () => {
  const j = ler('src/domains/core/15-jornal-e-agenda.js');
  assert.match(j, /if \(tab === "mercado" && MKT\.tab === "nt"\) \{\n\s+const e = document\.getElementById\("jrbox"\);\n\s+if \(!e\) \{\n\s+if \(window\.DiarioMesaTV\?\.estado\?\.\(\)\.ntModo === "jornal"\) window\.DiarioMesaTV\.pinta\?\.\(\);/);
  assert.match(ler('src/navigation/mesa-tv-v1244.js'), /estado: \(\) => \(\{ itens: [^}]*ntModo: st\.ntModo/);
});
