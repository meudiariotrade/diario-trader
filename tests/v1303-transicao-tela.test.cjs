const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const T = require('../src/shared/transicao-tela-v1303.js');

test('v1303: acha o número em formato brasileiro e preserva prefixo, sufixo e casas', () => {
  assert.deepEqual(T.numeroNoTexto('+R$ 1.234,56'), { antes: '+R$ ', valor: 1234.56, casas: 2, milhar: true, depois: '' });
  assert.deepEqual(T.numeroNoTexto('−12,3%'), { antes: '−', valor: 12.3, casas: 1, milhar: false, depois: '%' });
  assert.deepEqual(T.numeroNoTexto('607 pts'), { antes: '', valor: 607, casas: 0, milhar: false, depois: ' pts' });
  assert.equal(T.numeroNoTexto('170.284').valor, 170284);
  assert.equal(T.numeroNoTexto('—'), null);
  assert.equal(T.numeroNoTexto(''), null);
});

test('v1303: contagem cresce até o valor e o último quadro devolve o texto original', () => {
  const info = T.numeroNoTexto('R$ 163.642');
  assert.equal(T.quadro(info, 0), 'R$ 0');
  const meio = T.quadro(info, 0.5);
  assert.match(meio, /^R\$ \d{1,3}(\.\d{3})*$/);
  const v = (s) => Number(s.replace(/[^\d]/g, ''));
  assert.ok(v(meio) > 0 && v(meio) < 163642);
  assert.ok(v(T.quadro(info, 0.9)) > v(meio), 'sempre subindo');
  assert.equal(T.quadro(info, 1), null, 'no fim o chamador repõe o texto exato');
  assert.equal(T.formatar(1234.5, 2, true), '1.234,50');
  assert.equal(T.suave(0), 0); assert.equal(T.suave(1), 1); assert.equal(T.suave(2), 1);
});

test('v1303: só anima na troca de rota; re-render, Terminal, movimento reduzido e aba oculta não animam', () => {
  assert.equal(T.deveAnimar('home', 'dia'), true);
  assert.equal(T.deveAnimar('dia', 'dia'), false, 'atualização de cotação na mesma tela');
  assert.equal(T.deveAnimar('home', 'term'), false);
  assert.equal(T.deveAnimar('home', 'dia', { reduzir: true }), false);
  assert.equal(T.deveAnimar('home', 'dia', { oculto: true }), false);
  assert.equal(T.deveAnimar('home', ''), false);
});

test('v1303: só transform/opacity, nada infinito, sem reflow forçado; dissolve com reduced-motion; carregado e documentado', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/shared/transicao-tela-v1303.js'), 'utf8');
  assert.doesNotMatch(src, /offsetWidth|offsetHeight|getBoundingClientRect|getComputedStyle|setInterval/);
  assert.doesNotMatch(src, /iterations\s*:\s*Infinity|infinite/);
  for (const m of src.matchAll(/\{\s*(opacity|transform)[^}]*\}/g)) assert.doesNotMatch(m[0], /width|height|top|left:/);
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /startViewTransition/);
  const css = fs.readFileSync(path.join(raiz, 'src/app-theme.css'), 'utf8');
  assert.match(css, /::view-transition-old\(root\)/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{::view-transition-group/);
  for (const f of ['src/index.html', 'src/service-worker.js']) assert.match(fs.readFileSync(path.join(raiz, f), 'utf8'), /src\/shared\/transicao-tela-v1303\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'CLAUDE.md'), 'utf8'), /Exceção única — transição de tela \(v1303/);
});

test('v1353: direções de rota e abas + tokens de transição e reduced-motion no CSS', () => {
  assert.equal(T.direcaoRota('home', 'mercado'), 1);
  assert.equal(T.direcaoRota('analises', 'dia'), -1);
  assert.equal(T.direcaoRota('mercado', 'mercado'), 0);
  assert.equal(T.direcaoAba(0, 2), 1);
  assert.equal(T.direcaoAba(3, 1), -1);
  assert.equal(T.direcaoAba(1, 1), 0);
  const css = fs.readFileSync(path.join(raiz, 'src/app-theme.css'), 'utf8');
  assert.match(css, /--tr-ease:\s*cubic-bezier/);
  assert.match(css, /dt1353SheetIn/);
  assert.match(css, /dt1353DrawerIn/);
});

