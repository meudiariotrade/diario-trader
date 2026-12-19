'use strict';
// v1640: camada de densidade no celular — só espaçamento/altura/letra, só até 640px, gerada no estilo publicado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function bloco(css, marca) {
  const i = css.indexOf(marca);
  assert.ok(i >= 0, 'camada v1640 ausente');
  const ini = css.indexOf('@media (max-width:640px){', i);
  assert.ok(ini > i, 'camada v1640 precisa estar dentro de @media (max-width:640px)');
  let n = 0, j = css.indexOf('{', ini);
  for (; j < css.length; j++) { if (css[j] === '{') n++; else if (css[j] === '}' && --n === 0) break; }
  return css.slice(ini, j + 1);
}

test('v1640: camada só no celular, sem mexer em lógica nem no PC', () => {
  const b = bloco(ler('src/app-theme.css'), '/* v1640 — Densidade no celular');
  // Só propriedades de layout.
  const props = [...b.matchAll(/([a-z-]+)\s*:(?!:)[^;{}]*(?:;|})/g)].map((m) => m[1]).filter((p) => !/^(hover|active|focus)/.test(p));
  const permitidas = /^(padding|padding-(top|bottom|left|right)|margin|margin-(top|bottom)|gap|row-gap|column-gap|min-height|height|font-size|line-height|grid-template-columns|grid-column|display|align-items|white-space|overflow|text-overflow|max-width|border-radius|color|clear|position|content|inset)$/;
  for (const p of props) assert.match(p, permitidas, 'propriedade fora de layout: ' + p);
  // Termômetros em 3 colunas e toques de 40px mantidos.
  assert.match(b, /\.ext1329-tabs\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(b, /mt1341-subtabs>button\{min-height:40px!important/);
  assert.match(b, /#dt815-ctx>button::after\{content:"";position:absolute;inset:-5px 0\}/);
  // O estilo publicado foi gerado com a camada.
  assert.ok(ler('estilo-v560.css').includes('/* v1640 — Densidade no celular'));
  assert.match(ler('analises.css'), /v1640 — Densidade no celular[\s\S]*@media \(max-width:640px\)\{/);
});

test('v1640: auditoria de densidade mede 390×844 e o PC', () => {
  const s = ler('scripts/auditoria-densidade-mobile.cjs');
  assert.match(s, /width: 390, height: 844/);
  assert.match(s, /width: 1440, height: 900/);
  assert.match(s, /estouro_x/);
});
