'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../src/shared/aurea-dados-app-v1796.js');
const raiz = path.join(__dirname, '..');

test('v1800: empate de frequência cita todos os pregões empatados', () => {
  const lab = (x) => (x.dia === 5 ? 'último pregão' : `${5 - x.dia + 1}º antes do fim`);
  const st = (pos, media) => ({ pos, media });
  const dias = [{ dia: 1, st: st(62, 0.24) }, { dia: 2, st: st(65, 0.41) }, { dia: 3, st: st(65, 0.23) }, { dia: 4, st: st(62, 0.37) }, { dia: 5, st: st(65, 0.29) }];
  const t = A.destaqueDias(dias, lab);
  assert.match(t, /Subiu com mais frequência: 4º antes do fim, 3º antes do fim e último pregão \(65% dos anos, empatados\)\./);
  assert.match(t, /Maior média: 4º antes do fim \(\+0,41%\)\./);
});

test('v1800: limpeza do texto da IA (probabilidade, S&P 500, pontos duplos)', () => {
  assert.equal(A.limparTexto('O 4º pregão tem 65% de probabilidade de alta.'), 'O 4º pregão tem alta em 65% dos anos.');
  assert.equal(A.limparTexto('probabilidade de alta de 62%'), 'alta em 62% dos anos');
  assert.equal(A.limparTexto('O S&P (nº não conferido) caiu.'), 'O S&P 500 caiu.');
  assert.equal(A.limparTexto('cenário global.. depois'), 'cenário global. depois');
  assert.equal(A.limparTexto('E assim por diante...'), 'E assim por diante...');
  const r = A.aplicar({ resumo: 'Tem 65% de probabilidade.', fatos: ['a..'], cenarios: [{ nome: 'x', descricao: 'S&P (nº não conferido) sobe.' }] }, { direta: 'd', fontes: ['Pulso'], temas: ['pulso'] });
  assert.equal(r.resumo, 'Tem alta em 65% dos anos.');
  assert.equal(r.fatos[0], 'a.');
  assert.equal(r.cenarios[0].descricao, 'S&P 500 sobe.');
});

test('v1800: chat mostra a resposta direta primeiro e deixa as partes principais abertas', () => {
  const ui = fs.readFileSync(path.join(raiz, 'src/domains/layers/01-navegacao-e-fluxos.js'), 'utf8');
  assert.match(ui, /<h3>\$\{s\(tituloLimpo\)\}<\/h3>\$\{diretaAureaV1800\(E\)\}/);
  for (const t of ['Fatos relevantes', 'O que observar']) assert.match(ui, new RegExp('N\\("' + t + '", E\\.\\w+, true\\)'));
  assert.match(ui, /"Cenários condicionais",[\s\S]{0,400}true,\s*\)/);
  assert.match(ui, /function N\(M, E, aberto\)/);
  assert.match(ui, /Dados do app usados: \$\{s\(E\.dados_app_v1796\.fontes/);
  assert.match(ui, /por === "schwartz" && !\(M\.r\?\.dados_app_v1796/);
});

test('v1800: número do nome do índice não vira "(nº não conferido)"', async () => {
  const { conferirNumerosV1048 } = await import('../cloudflare/diario-screeners/aurea-qualidade-v1048.mjs');
  const out = conferirNumerosV1048('O S&P 500 e o Nasdaq 100 subiram 1,2%.', 'S&P subiu 1,2%');
  assert.equal(out, 'O S&P 500 e o Nasdaq 100 subiram 1,2%.');
  assert.match(conferirNumerosV1048('Alvo em 500 pontos.', 'nada'), /nº não conferido/);
});
