'use strict';
/* v1766 — CUBA: "Agora" é o preço único do app (DiarioTerminalMontar.cota) e o WIN guarda o fechamento de antes no dia do ataque. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const COD = fs.readFileSync(path.join(__dirname, '../src/navigation/terminal-cuba-v1762.js'), 'utf8');
function carrega(cota, hoje) {
  const guarda = {}, RealDTF = Intl.DateTimeFormat, w = { document: { querySelector: () => null, getElementById: () => null, head: { appendChild() {} }, createElement: () => ({}) }, matchMedia: () => ({ matches: false }), localStorage: { getItem: (k) => guarda[k] ?? null, setItem: (k, v) => { guarda[k] = String(v); } },
    DiarioTerminalNovidades: { casca: () => '' }, DiarioTerminalAvioes: { _s: {}, def: {} }, DiarioTerminalMontar: { cota } };
  const ctx = vm.createContext({ window: w, Intl: { ...Intl, DateTimeFormat: function (l, o) { return o?.timeZone === 'America/Sao_Paulo' && !o.hour ? { format: () => hoje } : new RealDTF(l, o); } }, Date, Math, JSON, Number, String, Object, Array, Promise, Set, Map, URLSearchParams, encodeURIComponent, AbortSignal, setTimeout, console });
  vm.runInContext(COD, ctx); return { C: w.DiarioTerminalCuba, guarda };
}
test('preço de agora vem do preço único; o de antes, do fechamento diário', () => {
  const { C } = carrega((api, tk) => (tk === 'BRENT' ? { px: 80, d1: 4 } : null), '2026-12-29'); C._s.api = {}; const i = C.PRECOS.findIndex((x) => x[1] === 'BRENT');
  C._s.px = C.PRECOS.map((x, j) => (j === i ? { px: 79, antes: 75, abriu: true } : null)); const r = C.linhaPreco(C.PRECOS[i], i); assert.equal(r.px, 80, 'usa o preço único, não o do histórico'); assert.equal(r.antes, 75); assert.equal(Math.round(r.pct * 100) / 100, 6.67);
});
test('WIN: no dia do ataque guarda o fechamento de antes; depois usa o guardado', () => {
  let px = { px: 103000, d1: 3 }; const a = carrega(() => px, '2026-12-28'); a.C._s.api = {}; a.C._s.px = []; const i = a.C.PRECOS.findIndex((x) => x[1] === 'WIN'); assert.ok(i > 0 && !a.C.PRECOS[i][0]);
  let r = a.C.linhaPreco(a.C.PRECOS[i], i); assert.equal(Math.round(r.antes), 100000); assert.ok(r.abriu); px = { px: 98000, d1: -1 }; r = a.C.linhaPreco(a.C.PRECOS[i], i); assert.equal(Math.round(r.antes), 100000, 'não recalcula no mesmo aparelho'); assert.equal(Math.round(r.pct), -2);
  const b = carrega(() => ({ px: 98000, d1: -1 }), '2026-12-30'); b.C._s.api = {}; b.C._s.px = []; r = b.C.linhaPreco(b.C.PRECOS[i], i); assert.equal(r.antes, null, 'sem o guardado não inventa o de antes'); assert.equal(r.pct, null);
});
test('a data e o nome do ataque batem com a notícia (instalações militares em Havana, 4h de Brasília)', () => { assert.match(COD, /ATAQUE = \{ dia: '2026-12-28', nome: 'ataque dos EUA a instalações militares em Havana, em 28\/12\/2026 às 4h de Brasília' \}/); });
