'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('v1561: Central de Notícias unificada no desktop usa grid 3 colunas sem espaços vazios e mantém celular inalterado', () => {
  const srcJs = fs.readFileSync(path.join(ROOT, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  const srcCss = fs.readFileSync(path.join(ROOT, 'src/app-theme.css'), 'utf8');

  // Estrutura desktop em 3 colunas presente no módulo
  assert.match(srcJs, /function blocoCentralNoticiasDesktop\(ctx\)/);
  assert.match(srcJs, /function blocoDrawerDesktop\(todos, cart, fds\)/);
  assert.match(srcJs, /Ao Vivo · Mesa &amp; Wire/);
  assert.match(srcJs, /Bom Dia Mercado/);
  assert.match(srcJs, /Jornal &amp; Revista/);
  assert.match(srcJs, /Fechamento do Pregão/);
  assert.match(srcJs, /Impacto por Acontecimento e Ativo/);
  assert.match(srcJs, /CVM · Fatos Relevantes/);
  assert.match(srcJs, /Sua Carteira/);

  // Painel lateral de leitura (drawer) sem trocar de aba + fechamento por botão e Escape
  assert.match(srcJs, /data-mtv-drawer="bomdia"/);
  assert.match(srcJs, /data-mtv-drawer="jornal"/);
  assert.match(srcJs, /data-mtv-drawer="revista"/);
  assert.match(srcJs, /data-mtv-drawer="fechamento"/);
  assert.match(srcJs, /data-mtv-drawer-item=/);
  assert.match(srcJs, /data-mtv-drawer-x="1"/);
  assert.match(srcJs, /e\.key === 'Escape' && st\.ntDrawer/);

  // Celular preservado: .mtv-modos e .mtv-mob-body continuam presentes e só ocultos em >=1024px
  assert.match(srcJs, /class="mtv-modos"/);
  assert.match(srcJs, /class="mtv-mob-body"/);
  assert.match(srcCss, /\.mtv-desk-grid,\.mtv-drawer-bg,\.mtv-drawer\{display:none\}/);
  assert.match(srcCss, /@media \(min-width:1024px\)\{[\s\S]*#mtv-hub \.mtv-modos[\s\S]*#mtv-hub \.mtv-mob-body\{display:none!important\}/);
  assert.match(srcCss, /\.mtv-desk-grid\{display:grid;grid-template-columns:minmax\(0,1\.35fr\) minmax\(0,1fr\) minmax\(0,1fr\);gap:12px;align-items:start\}/);
});
