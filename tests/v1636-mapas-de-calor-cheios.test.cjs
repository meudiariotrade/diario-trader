// v1636: mapas de calor sem espaço vazio no PC (IMAP do Terminal e Mercado > Mapa de calor).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v1636: versão 1636 ou maior', () => {
  const rc = JSON.parse(ler('release.config.json'));
  assert.ok(Number.isInteger(rc.version) && rc.version >= 1636);
});

test('v1636: IMAP vira treemap que cobre a área inteira', () => {
  const src = ler('src/terminal-pro-v1563.js');
  const i = src.indexOf('function squarify');
  const j = src.indexOf('\n  }\n', i) + 4;
  const squarify = new Function(src.slice(i, j) + '\nreturn squarify;')();
  const r = squarify([23.1, 18.1, 14.4, 14.1, 13, 10.3, 5.2, 1.9].map((v) => ({ valor: v })), 0, 0, 190, 100);
  assert.equal(r.length, 8);
  const area = r.reduce((a, q) => a + q.w * q.h, 0);
  assert.ok(Math.abs(area - 19000) < 1e-6);
  for (const q of r) assert.ok(q.x >= -1e-9 && q.y >= -1e-9 && q.x + q.w <= 190 + 1e-9 && q.y + q.h <= 100 + 1e-9);
  assert.match(ler('src/terminal-pro-v1563.css'), /\.v1636-imap-body \.v1630-imap\{position:relative/);
});

test('v1636: Mercado > Mapa de calor sem buracos no PC e sem códigos antigos', () => {
  const mc = ler('src/market/mapa-calor-v1599.js');
  assert.ok(mc.includes('function arrumarGrade()'), 'grade conferida no PC');
  // v1647: a alvenaria (linhas de 2px) virou colunas equilibradas, sem buracos e sem pulo de rolagem.
  assert.ok(mc.includes('function gradeColunas('), 'colunas equilibradas no PC');
  for (const tk of ['EMBR3', 'ELET3', 'ELET6', 'CPLE6', 'BRFS3', 'JBSS3']) assert.ok(mc.includes(`'${tk}'`), `${tk} fica fora de Outros ativos`);
  assert.ok(mc.includes('const comCotacao'), 'Outros ativos só mostra quem tem cotação');
});
