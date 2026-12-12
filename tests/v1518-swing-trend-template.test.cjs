'use strict';
// v1518: Trend Template (Minervini) no scanner do Swing — 7 critérios de preço/médias calculados com os fechamentos.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync('src/domains/core/02-estado-e-persistencia.js', 'utf8');
const snippet = src.slice(src.indexOf('function scCalcular('), src.indexOf('function scUi()'));
const x = vm.runInNewContext(snippet + '\n({scCalcular,scTrendTemplate})', { Math, Number, Set, String });

test('tendência de alta constante atende os 7 critérios e calcula o RS ponderado', () => {
  const c = Array.from({ length: 300 }, (_, i) => 100 * Math.pow(1.002, i));
  const r = x.scCalcular('ABCD3', c, false);
  assert.deepEqual([...r.tt.c], [true, true, true, true, true, true, true]);
  const ret = (n) => c[299] / c[299 - n] - 1;
  assert.ok(Math.abs(r.tt.rs - (0.4 * ret(63) + 0.2 * ret(126) + 0.2 * ret(189) + 0.2 * ret(252))) < 1e-12);
  assert.equal(r.tt.hi, c[299]); assert.equal(r.tt.lo, c[48]);
});

test('queda constante reprova os critérios de médias e de distância da máxima', () => {
  const c = Array.from({ length: 300 }, (_, i) => 100 * Math.pow(0.998, i));
  const r = x.scCalcular('ABCD3', c, false);
  assert.equal(r.tt.c[0], false); assert.equal(r.tt.c[1], false); assert.equal(r.tt.c[2], false); assert.equal(r.tt.c[6], false);
});

test('sem 252 pregões, 52 semanas e RS ficam indisponíveis (null), não reprovados', () => {
  const c = Array.from({ length: 230 }, (_, i) => 100 + i);
  const r = x.scCalcular('ABCD3', c, false);
  assert.equal(r.tt.c[5], null); assert.equal(r.tt.c[6], null); assert.equal(r.tt.rs, null);
  assert.equal(r.tt.c[0], true);
});

test('a tela mostra TT n/8, a lista "Trend Template 8/8" e o percentil exige 10+ ativos', () => {
  assert.match(src, /data-id="tt" aria-pressed="\$\{SCF === "tt"\}"[^>]*>Trend Template 8\/8 \(\$\{tt8\.length\}\)/);
  assert.match(src, /lista\.length >= 10/);
  assert.match(src, /TT \$\{tt\.score\}\/8/);
});
