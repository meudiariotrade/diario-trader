'use strict';
/** v1681: devolve o CSS com as cores originais no lugar de var(--gf-*, cor), para os testes de estilo antigos. */
module.exports = (css) => css
  .replace(/var\(--gf-[\w-]+,\s*(#[0-9a-fA-F]{3,8}|rgba?\([^()]*\))\)/g, '$1')
  .replace(/rgb\(var\(--gf-nv\w,(\d+) (\d+) (\d+)\)\/([\d.]+)\)/g, (_, r, g, b, a) => (+a === 1 ? '#' + [r, g, b].map((x) => (+x).toString(16).padStart(2, '0')).join('') : `rgba(${r},${g},${b},${a.replace(/^0/, '')})`));
