// v1647: Rotina e Trades com a caixa de abas no topo, Mapa de calor em colunas equilibradas,
// Notícias como painel único (Mesa + Wire), Saiu o dado no padrão de cartão e Conselho com uma aba só marcada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v1647: versão 1647 ou maior', () => {
  assert.ok(JSON.parse(ler('release.config.json')).version >= 1647);
});

test('v1647: Rotina e Trades levam a caixa de abas para o topo do painel', () => {
  const src = ler('src/domains/layers/03-apresentacao.js');
  assert.ok(src.includes('hero1647.after(ws1647)'), 'Rotina: Diário completo logo depois do Preparo');
  assert.ok(src.includes('ref1647.after(ws1647)'), 'Trades: Por modalidade logo depois do resumo');
  assert.ok(src.includes('wsDentro1647 && l.after(wsDentro1647)'), 'a caixa sai antes de o painel ser trocado');
  assert.ok(!/const base = [^;]*rotStep/.test(src), 'barra 1-2-3 repetida saiu do topo');
});

test('v1647: Mapa de calor em colunas equilibradas e sem pulo de rolagem ao repintar', () => {
  const mc = ler('src/market/mapa-calor-v1599.js');
  assert.ok(mc.includes('function gradeColunas('));
  assert.ok(mc.includes('mc1647-col'));
  assert.ok(/scrollY/.test(mc), 'guarda a posição da rolagem ao trocar o mapa');
});

test('v1647: Notícias juntam Mesa e Wire, CVM vira chip ao lado de Commodities', () => {
  const tv = ler('src/navigation/mesa-tv-v1244.js');
  assert.ok(tv.includes('function wireItens('), 'Wire entra na mesma lista');
  assert.ok(tv.includes('function seloFonte('), 'logo e nome da fonte em cada cartão');
  assert.ok(!/\[\s*'cvm'\s*,/.test(tv.slice(tv.indexOf('function blocoCentralNoticias'))), 'CVM saiu do submenu');
  const css = ler('mercado.css');
  assert.ok(css.includes('#mtv-hub .mtv-modos{display:none!important}'), 'submenu escondido no PC');
});

test('v1647: Saiu o dado no mesmo cartão das outras telas', () => {
  const ds = ler('src/shared/dados-saiu-v1316.js');
  assert.ok(ds.includes('class="ds1316 card"'));
  assert.ok(ds.includes('ds-lista'));
});

test('v1647: Conselho deixa só uma aba marcada quando Saúde Dados ou Investigação está aberta', () => {
  for (const f of ['src/shared/data-recovery-engine-v1409.js', 'src/shared/aurea-investigacao-v1407.js']) {
    const s = ler(f);
    assert.ok(s.includes('function marcaUnicaConselho1647('), f);
    assert.ok(/marcaUnicaConselho1647\(bar,/.test(s), f);
  }
});
