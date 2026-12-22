// v1668 — novos cursos (Valuation, Wyckoff, Price Action) e aprofundamento de Opções e Fundamentos
// no formato de capítulo de faculdade (objetivos, teoria, fórmulas, tabelas, exemplos resolvidos, exercícios, resumo e bibliografia).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../src/studies/academia-capitulos-cursos.js');
const M = require('../src/studies/academia-mercado.js');

const TRILHAS_CAPITULO = ['risco', 'opcoes', 'fundamentos', 'valuation', 'wyckoff', 'price_action'];

test('Academia possui 14 trilhas e 122 aulas, preservando as trilhas anteriores', () => {
  assert.equal(M.trilhas.length,14);
  const totalAulas = M.trilhas.reduce((acc, t) => acc + t.aulas.length, 0);
  assert.equal(totalAulas, 122);
  for (const id of ['valuation', 'wyckoff', 'price_action']) {
    const t = M.trilhas.find((x) => x.id === id);
    assert.ok(t, 'trilha nova presente: ' + id);
    assert.ok(t.aulas.length >= 4, 'trilha nova com 4 aulas ou mais: ' + id);
  }
});

test('25 capítulos completos registrados (risco, opcoes, fundamentos, valuation, wyckoff, price_action)', () => {
  const todos = C.lista();
  let esperados = 0;
  for (const tid of TRILHAS_CAPITULO) {
    const trilha = M.trilhas.find((t) => t.id === tid);
    assert.ok(trilha, 'trilha encontrada: ' + tid);
    for (const a of trilha.aulas.filter((x) => todos.includes(x.id))) { /* v1689: os capítulos novos moram só no curso */
      esperados++;
      assert.ok(todos.includes(a.id), 'capítulo registrado para ' + a.id);
      const c = C.get(a.id);
      assert.ok(c.horas && c.prereq, 'metadados em ' + a.id);
      assert.ok(c.objetivos.length >= 3, 'objetivos >= 3 em ' + a.id);
      assert.ok(c.secoes.length >= 3, 'secoes >= 3 em ' + a.id);
      assert.ok(c.resolvidos.length >= 2, 'resolvidos >= 2 em ' + a.id);
      assert.ok(c.exercicios.length >= 3, 'exercicios >= 3 em ' + a.id);
      assert.ok(c.resumo.length >= 3, 'resumo >= 3 em ' + a.id);
      assert.ok(c.refs.length >= 1 && c.refs.every((k) => C.REFS[k]), 'referências válidas em ' + a.id);
      const txt = C.html(a.id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const palavras = txt.split(' ').length;
      assert.ok(palavras > 550, `capítulo ${a.id} curto demais (${palavras} palavras)`);
      assert.doesNotMatch(txt, /\b\d+(,\d+)?R\b/, 'sem notação abreviada R em ' + a.id);
    }
  }
  assert.equal(esperados, 25);
});

test('painel renderiza capítulos completos para cursos novos e aprofundados', () => {
  for (const [trilha, aula] of [
    ['opcoes', 'opcoes-gregas'],
    ['fundamentos', 'fundamentos-margem'],
    ['valuation', 'valuation-dcf'],
    ['wyckoff', 'wyckoff-acumulacao'],
    ['price_action', 'price_action-pullback']
  ]) {
    const html = M.painel('x', { trilha, aula });
    assert.match(html, /class="cap1667"/, `${aula} deve usar layout de capítulo`);
    assert.doesNotMatch(html, /pa-blocos/, `${aula} não deve duplicar bloco curto antigo`);
    assert.match(html, /Exemplos resolvidos/, `${aula} deve exibir exemplos resolvidos`);
  }
});

test('conteúdo estático, sem rede/Supabase, e ordem correta no release.config.json', () => {
  const src = fs.readFileSync('src/studies/academia-capitulos-cursos.js', 'utf8');
  assert.doesNotMatch(src, /\bfetch\s*\(|supabase|setInterval|XMLHttpRequest/i);
  const lista = JSON.parse(fs.readFileSync('release.config.json', 'utf8')).sources['src/app-layers.js'];
  const iBase = lista.indexOf('src/studies/academia-capitulos.js');
  const iCursos = lista.indexOf('src/studies/academia-capitulos-cursos.js');
  const iMercado = lista.indexOf('src/studies/academia-mercado.js');
  assert.ok(iBase > -1 && iCursos > iBase && iMercado > iCursos, 'ordem: base < cursos < mercado');
});
