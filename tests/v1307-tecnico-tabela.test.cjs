const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const T = require('../src/shared/tecnico-tabela-v1307.js');

const linha = (ticker, score, rr, entry, k = 'buy') => ({ ticker, [k]: { score, plan: { rr, entry }, metrics: { rs: 50, rvol: 1 } } });
const lado = (r) => (r.buy ? ['buy', r.buy] : ['sell', r.sell]);

test('v1307: ordena por coluna, ausentes sempre no fim e empate pelo ticker', () => {
  const L = [linha('VALE3', 7, 2, 60), linha('PETR4', 9, null, 30), linha('ITUB4', 7, 1.5, 35), linha('BBAS3', null, 3, 25)];
  assert.deepEqual(T.ordenar(L, { k: 'nota', dir: -1 }, lado).map((r) => r.ticker), ['PETR4', 'ITUB4', 'VALE3', 'BBAS3']);
  assert.deepEqual(T.ordenar(L, { k: 'nota', dir: 1 }, lado).map((r) => r.ticker), ['ITUB4', 'VALE3', 'PETR4', 'BBAS3']);
  assert.deepEqual(T.ordenar(L, { k: 'rr', dir: -1 }, lado).map((r) => r.ticker), ['BBAS3', 'VALE3', 'ITUB4', 'PETR4']);
  assert.deepEqual(T.ordenar(L, { k: 'ativo', dir: 1 }, lado).map((r) => r.ticker), ['BBAS3', 'ITUB4', 'PETR4', 'VALE3']);
  assert.deepEqual(T.ordenar(L, { k: 'gatilho', dir: -1 }, lado).map((r) => r.ticker), ['VALE3', 'ITUB4', 'PETR4', 'BBAS3']);
  assert.deepEqual(T.ordenar(L, { k: 'xxx' }, lado).map((r) => r.ticker)[0], 'PETR4', 'coluna desconhecida usa a nota');
  assert.notEqual(T.ordenar(L, T.PADRAO, lado), L, 'não altera a lista original');
});

test('v1307: tocar na mesma coluna inverte; outra começa do maior (texto A→Z)', () => {
  assert.deepEqual(T.proxima({ k: 'nota', dir: -1 }, 'nota'), { k: 'nota', dir: 1 });
  assert.deepEqual(T.proxima({ k: 'nota', dir: -1 }, 'rr'), { k: 'rr', dir: -1 });
  assert.deepEqual(T.proxima({ k: 'nota', dir: -1 }, 'ativo'), { k: 'ativo', dir: 1 });
});

test('v1307: cabeçalho com aria-sort e alternador com aria-pressed', () => {
  const h = T.cabecalho({ k: 'rr', dir: 1 }, '<th>Ações</th>');
  assert.match(h, /aria-sort="ascending"><button type="button" class="tech1307-ord on" data-tech-ord="rr">Retorno\/risco ▲/);
  assert.equal((h.match(/aria-sort="none"/g) || []).length, T.COLS.length - 1);
  assert.match(h, /<th>Ações<\/th><\/tr>$/);
  const a = T.alternador('tabela');
  assert.match(a, /role="group"/);
  assert.match(a, /class="on" data-tech-modo="tabela" aria-pressed="true"/);
  assert.match(a, /data-tech-modo="cards" aria-pressed="false"/);
  assert.equal(T.lerModo(), 'cards', 'sem localStorage volta ao padrão');
  assert.deepEqual(T.lerOrd(), { k: 'nota', dir: -1 });
});

test('v1307: Técnico usa o modo tabela, mostra Gatilho/Stop/Alvo e o script é carregado antes', () => {
  const ui = fs.readFileSync(path.join(raiz, 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.match(ui, /TT\.ordenar\(rows,ordT,r=>side\(r,s\),stageOf\)/);
  assert.match(ui, /modoT==='tabela'\?'':mobileCards\(rowsT,s\)/);
  assert.match(ui, /fmtMoney\(pl\.entry,r\.market\|\|'BR'\)/);
  assert.match(ui, /\[data-tech-modo\],\[data-tech-ord\]/);
  const html = fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8');
  assert.ok(html.indexOf('tecnico-tabela-v1307.js') > 0 && html.indexOf('tecnico-tabela-v1307.js') < html.indexOf('src="tecnico-ui.js'));
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /src\/shared\/tecnico-tabela-v1307\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'analises.css'), 'utf8'), /\.tech1307-tabela \.tech-desk-table\{display:block/);
});
