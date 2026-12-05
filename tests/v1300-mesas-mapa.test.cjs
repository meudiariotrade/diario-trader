const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../src/shared/mesas-v1300.js');

test('v1300: catálogo só aponta para rotas que existem e cobre as 5 mesas', () => {
  const ids = new Set();
  for (const t of M.CATALOGO) {
    assert.ok(!ids.has(t.id), 'id repetido: ' + t.id); ids.add(t.id);
    assert.ok(M.MESAS.some(([m]) => m === t.mesa), 'mesa desconhecida: ' + t.mesa);
    assert.ok(M.MOMENTOS[t.momento], 'momento desconhecido: ' + t.momento);
    assert.ok(M.ROTAS_VALIDAS.has(String(t.destino.rota).split(':')[0]), 'rota: ' + t.destino.rota);
  }
  for (const [m] of M.MESAS) assert.ok(M.CATALOGO.some((t) => t.mesa === m), 'mesa vazia: ' + m);
  // nada se perde: jornais/revistas, panorama em imagem e ficha pelas cotações continuam no mapa
  assert.ok(M.buscar('revista').some((t) => t.destino.rota === 'mercado:nt'));
  assert.ok(M.buscar('jornal').length && M.buscar('bom dia').length);
  assert.equal(M.buscar('imagem panorama')[0].destino.clique, '[data-imgger="1"]');
  assert.ok(M.buscar('ficha').some((t) => t.id === 'acoes-cotacoes'));
});

test('v1300: momento do dia segue o relógio de Brasília (§4) e o fim de semana é preparação', () => {
  assert.equal(M.momentoAgora(Date.parse('2026-12-07T10:30:00Z')), 'antes');   // seg 07:30 BRT
  assert.equal(M.momentoAgora(Date.parse('2026-12-07T15:00:00Z')), 'durante'); // seg 12:00 BRT
  assert.equal(M.momentoAgora(Date.parse('2026-12-07T21:00:00Z')), 'depois');  // seg 18:00 BRT
  assert.equal(M.momentoAgora(Date.parse('2026-12-05T15:00:00Z')), 'antes');   // sábado
  const agora = M.agora('durante');
  assert.ok(agora.length > 0 && agora.every((t) => t.momento === 'durante'));
  assert.equal(new Set(agora.slice(0, 3).map((t) => t.mesa)).size, 3, 'uma mesa por vez no topo');
});

test('v1300: busca acha por nome, palavra-chave e sem acento; vazio mostra Agora + Mesas', () => {
  assert.equal(M.buscar('travas')[0].id, 'opcoes-travas');
  assert.ok(M.buscar('termometro abertura').some((t) => t.id === 'fut-termometro'));
  assert.ok(M.buscar('NOTÍCIAS').some((t) => t.id === 'macro-noticias'));
  assert.deepEqual(M.buscar(''), []);
  assert.deepEqual(M.buscar('xyzqw'), []);
  const h = M.htmlBusca('', { momento: 'depois' });
  assert.match(h, /Agora · Depois do fechamento/);
  for (const [, nome] of M.MESAS) assert.ok(h.includes('Mesa · ' + nome));
  assert.match(h, /data-b949-tipo="mesa" data-b949-go="fut-importar"/);
  assert.match(M.htmlBusca('travas'), /Ferramentas das mesas/);
  assert.equal(M.htmlBusca('xyzqw'), '');
});

test('v1300: abrir usa o roteador do app, grava a sub-aba das Carteiras e clica a sub-aba', () => {
  const store = {}, cliques = [], rotas = [];
  const alvo = { classList: { contains: () => false }, click: () => cliques.push('teses') };
  const env = {
    localStorage: { setItem: (k, v) => { store[k] = v; } },
    DiarioRotas: { navigate: (r) => rotas.push(r) },
    document: { querySelector: (s) => (s.includes('data-an-sub="teses"') ? alvo : null) },
  };
  assert.equal(M.abrir('opcoes-travas', env), true);
  assert.deepEqual(rotas, ['analises']);
  assert.equal(store['diario-teses-subtab-v1083'], '"opcoes"');
  assert.deepEqual(cliques, ['teses']);
  assert.equal(M.abrir('nao-existe', env), false);
  M.abrir('macro-noticias', env);
  assert.equal(rotas.at(-1), 'mercado:nt');
});

test('v1300: mapa entra na busca global sem mudar o layout e o script é carregado e cacheado', () => {
  const raiz = path.join(__dirname, '..');
  const busca = fs.readFileSync(path.join(raiz, 'src/domains/layers/03-apresentacao.js'), 'utf8');
  assert.match(busca, /tipo === "mesa"\) \{ w\.DiarioMesas\?\.abrir\?\.\(val\)/);
  assert.match(busca, /w\.DiarioMesas\?\.htmlBusca\?\.\(raw\)/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/index.html'), 'utf8'), /src\/shared\/mesas-v1300\.js/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/service-worker.js'), 'utf8'), /src\/shared\/mesas-v1300\.js/);
});
