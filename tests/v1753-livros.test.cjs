'use strict';
const test = require('node:test'), assert = require('node:assert'), L = require('../src/shared/setups-livros-v1753.js');
const dia = (i) => Date.UTC(2024, 0, 1) + i * 864e5, b = (i, o, h, l, c, v = 100) => ({ t: dia(i), dia: new Date(dia(i)).toISOString().slice(0, 10), o, h, l, c, v });
test('caixa de Darvas: topo e fundo só valem depois de 3 dias', () => {
  const a = [b(0, 8, 9, 8, 9), b(1, 9, 10, 9, 10), b(2, 9.5, 9.8, 9.2, 9.4), b(3, 9.4, 9.6, 9, 9.1), b(4, 9.1, 9.3, 8.6, 8.8), b(5, 8.8, 9.2, 8.8, 9), b(6, 9, 9.4, 8.9, 9.3), b(7, 9.3, 9.6, 9, 9.5)];
  const x = L.caixa(a); assert.equal(x.T, 10); assert.equal(x.B, 8.6); assert.equal(L.caixa(a.slice(0, 7)), null); assert.equal(L.caixa([...a, b(8, 9.5, 10.2, 9.4, 10.1)]), null);
});
test('Larry: exemplo do mini-índice da folha', () => {
  const a = Array.from({ length: 45 }, (_, i) => b(i, 169000, 170500, 168500, 169000)), o = L.larry(a).find((x) => x.set === 'lw_volatilidade').abre(170000); assert.equal(o.g, 171000); assert.equal(o.s, 170000);
});
test('Oops! só com abertura abaixo da mínima de ontem', () => { const a = Array.from({ length: 45 }, (_, i) => b(i, 10, 11, 9, 10)), o = L.larry(a).find((x) => x.set === 'lw_oops'); assert.equal(o.abre(9.5), null); assert.equal(o.abre(8.5).g, 9); });
test('saída: stop primeiro; bailout na primeira abertura com lucro; zera no fim do dia', () => {
  const o = { tipo: 'stop', g: 101, s: 100 }, h = (d, i, op, hi, lo, c) => ({ t: dia(d) + i * 36e5, dia: 'd' + d, o: op, h: hi, l: lo, c }), dd = [h(1, 0, 100.5, 101.5, 100.4, 101.2), h(1, 1, 101.2, 102, 101, 101.8), h(2, 0, 102.5, 103, 102, 102.8)];
  assert.equal(L.seguirCurto(o, dd, {}).st, 'lucro'); assert.equal(L.seguirCurto(o, dd, {}).sai, 102.5); assert.equal(L.seguirCurto(o, dd, { zera: true }).sai, 101.8);
  assert.equal(L.seguirCurto(o, [dd[0], h(1, 1, 101.2, 103, 99, 102)], { zera: true }).st, 'stop'); const am = L.seguirCurto(o, [h(1, 0, 100, 102, 99.5, 101.5)], { zera: true }); assert.equal(am.amb, true); assert.ok(am.pior.rr < 0);
});
test('venda é a compra espelhada, com o mesmo resultado', () => { const h = [{ t: 1, dia: 'a', o: 100, h: 100.1, l: 98.5, c: 98.6 }, { t: 2, dia: 'a', o: 98.6, h: 98.8, l: 97, c: 97.2 }], z = L.seguirCurto({ tipo: 'stop', g: -99, s: -100.5 }, L.espelho(h), { zera: true }); assert.ok(Math.abs(z.ret - (99 - 97.2) / 99 * 100) < 1e-9); });
test('nenhuma regra muda quando chega candle novo', () => {
  let s = 7, p = 20; const r = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5, a = []; for (let i = 0; i < 900; i++) { const o = p; p *= 1 + r() * 0.05 + 0.001; a.push(b(i, o, Math.max(o, p) * 1.004, Math.min(o, p) * 0.996, p, 100 * (1 + r()))); }
  let n = 0; for (let i = 300; i < 890; i++) for (const f of ['darvas', 'oneil', 'minervini']) { const x = L[f](a.slice(0, i + 1), { alta: true, fr: true }); if (x) { n++; assert.ok(x.s < x.g); assert.deepEqual(x, L[f](a.slice(Math.max(0, i - 419), i + 1), { alta: true, fr: true })); } } assert.ok(n > 3, String(n));
});
