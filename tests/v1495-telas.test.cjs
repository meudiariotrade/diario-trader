'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

test('v1495: Memória histórica abre acima da ficha do ativo', () => {
  const ficha = Number(/#fa-sheet\{position:fixed;inset:0;z-index:(\d+)/.exec(ler('src/shared/ficha-ativo.js'))[1]);
  const mem = Number(/\.hs1447-ov\{position:fixed;inset:0;z-index:(\d+)/.exec(ler('src/intelligence/historico-ui.js'))[1]);
  assert.ok(mem > ficha, `memória ${mem} deve ficar acima da ficha ${ficha}`);
  assert.ok(mem < 2147483000, 'avisos (toast) continuam por cima');
});

test('v1495: plural de previsão sem "previsãoões"', () => {
  for (const f of ['src/intelligence/historico-ui.js', 'src/intelligence/historico-motor.js']) {
    const s = ler(f);
    assert.doesNotMatch(s, /previsão\$\{[^}]*'ões'/, f);
    assert.match(s, /'previsões'/, f);
  }
});

test('v1495: nomes do gráfico de Ligações seguem a cor do texto da tela', () => {
  const s = ler('src/intelligence/relacoes.js');
  assert.doesNotMatch(s, /var\(--txt, #222\)/);
  global.window = global;
  delete require.cache[require.resolve(path.join(raiz, 'src/intelligence/relacoes.js'))];
  require(path.join(raiz, 'src/intelligence/relacoes.js'));
  const RL = global.DiarioRelacoes;
  if (RL?.registrar && RL?.svg) {
    RL.registrar({ a: 'PETR4', b: 'PETR3', natureza: 'identidade', fonte: 'teste' });
    RL.registrar({ a: 'PETR4', b: 'PBR', natureza: 'identidade', fonte: 'teste' });
    const g = RL.svg('PETR4');
    if (g) { assert.match(g, /fill="currentColor"/); assert.doesNotMatch(g, /#222/); }
  }
});
