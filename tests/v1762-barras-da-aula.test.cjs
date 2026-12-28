'use strict';
// v1762: em gráfico com cinco barras ou mais, o nome de cada barra ia por cima da barra de cima.
const test = require('node:test'), assert = require('node:assert/strict'), V = require('../src/studies/videoaula-v1718.js');
const desenha = (n, W, H) => {
  const txt = [], ret = [], g = new Proxy({ font: '10px x', __dpr: 1 }, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * parseFloat(/([\d.]+)px/.exec(o.font)[1]) * 0.56 }) : k === 'fillText' ? (s, x, y) => txt.push({ s, x, y, w: String(s).length * parseFloat(/([\d.]+)px/.exec(o.font)[1]) * 0.56, h: parseFloat(/([\d.]+)px/.exec(o.font)[1]) }) : k === 'fillRect' ? (x, y, w, h) => ret.push({ x, y, w, h }) : () => ({}), set: (o, k, v) => { o[k] = v; return true; } });
  const itens = Array.from({ length: n }, (_, i) => ({ q: ['Nome ' + i, 10 + i, (10 + i) + ' em 100', 0] }));
  V.quadro(g, W, H, { k: 'bar', t: 'Título', i: itens }, 99, 12, {}, { bg: '#000', tx: '#fff', mut: '#888', gr: '#333', up: '#0f0', dn: '#f00', az: '#00f', am: '#ff0', veu: '#111' });
  return { nomes: txt.filter((t) => /^Nome/.test(t.s)), barras: ret.filter((r) => r.w > 0 && r.w < W && r.h < H * 0.5), txt };
};
test('nenhum nome cai em cima de uma barra, de 2 a 6 barras, no celular e no PC', () => {
  for (const [W, H] of [[900, 506], [366, 206], [1280, 720]]) for (let n = 2; n <= 6; n++) {
    const { nomes, barras, txt } = desenha(n, W, H); assert.equal(nomes.length, n); assert.equal(barras.length, n);
    for (const t of nomes) for (const b of barras) { const cruzaX = t.x < b.x + b.w && t.x + t.w > b.x, cruzaY = Math.abs(t.y - (b.y + b.h / 2)) < b.h / 2 + t.h * 0.3; assert.ok(!(cruzaX && cruzaY), `${n} barras em ${W}x${H}: "${t.s}" em cima da barra`); }
    for (const t of txt) assert.ok(t.x + t.w <= W + 1, `${t.s} sai da tela em ${W}`);
  }
});
