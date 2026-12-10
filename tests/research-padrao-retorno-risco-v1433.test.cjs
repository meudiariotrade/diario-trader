const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const arquivos = [
  'src/analysis/tecnico-ui.js',
  'src/analysis/tecnico-pdf.js',
  'src/analysis/research-teses-quant.js',
  'src/analysis/estrategias-biblioteca.js',
  'src/shared/tecnico-tabela-v1307.js',
  'src/shared/mesas-v1300.js',
];

test('v1433: Research sem a notação R/R em textos exibidos (tela, tabela e PDF)', () => {
  for (const f of arquivos) {
    const sem = ler(f).replace(/\/\/[^\n]*/g, '');
    assert.doesNotMatch(sem, /'[^'\n]*R\/R[^'\n]*'/, f + ' ainda exibe R/R');
  }
});

test('v1433: técnico usa o mesmo formato "vezes o risco" no detalhe, na tabela e no PDF', () => {
  const ui = ler('src/analysis/tecnico-ui.js');
  assert.match(ui, /const vezesRisco=\(v,curto\)=>/);
  assert.match(ui, /<th>Retorno\/risco<\/th>/);
  assert.match(ui, /vezesRisco\(plan\.rr\)/);
  const pdf = ler('src/analysis/tecnico-pdf.js');
  assert.match(pdf, /vezes o risco/);
  assert.match(ler('src/shared/tecnico-tabela-v1307.js'), /\['rr', 'Retorno\/risco'/);
});
