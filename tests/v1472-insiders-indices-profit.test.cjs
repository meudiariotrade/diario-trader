'use strict';
// v1472: Insiders não some mais depois de redesenhar o Início; quem move os pontos dos índices usa o Profit primeiro.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { layer } = require('./helpers/source.cjs');
const raiz = path.join(__dirname, '..');

test('Movimentos, Insiders e Fluxo voltam juntos depois de cada redesenho do Início', async () => {
  const dom = new JSDOM('<main id="app"><div class="v829-home"><div class="v829-split"><div class="ui-main"></div></div></div></main>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window, d = w.document, fila = [];
  w.setInterval = () => 0; w.setTimeout = (f) => { fila.push(f); return 0; };
  w.tab = 'home'; w.MKT = { tab: 'ag' }; w.SESS = { uid: 'u', at: 'a' }; w.tok = async () => {}; w.cfg = () => ({ url: 'https://example.test', key: 'k' }); w.S = { trades: [], ativos: [] };
  let pedidos = 0;
  const caminhos = []; w.rq = (c) => { caminhos.push(c); return w.fetch(c); };
  w.fetch = async (url) => { pedidos++; const u = String(url); return { ok: true, json: async () => (u.includes('/movimentos?') ? [{ ativo: 'X', variacao: 5, criado: new Date().toISOString(), motivo: 'm', manchetes: [] }] : u.includes('insiders') ? [{ empresa: 'E', tickers: 'PETR4', mes: '2026-11', cargo: 'Diretor', compras: 1e6, vendas: 0, liquido: 1e6 }] : [{ ativo: 'WINFUT', dia: '2026-12-02', ag_compra: 1, ag_venda: 2, est_compra: 0, est_venda: 0, atualizado: new Date().toISOString() }]) }; };
  for (const f of ['extras-v518.js', 'extras-v519.js', 'extras-v520.js']) w.eval(layer(f));
  const espera = () => new Promise((r) => setTimeout(r, 20));
  const ids = () => ['v518-mov', 'v519-ins', 'v520-fa'].filter((i) => d.getElementById(i));
  fila.splice(0).forEach((f) => f()); await espera();
  assert.deepEqual(ids(), ['v518-mov', 'v519-ins', 'v520-fa']);
  const antes = pedidos;
  for (let k = 0; k < 3; k++) {
    d.querySelector('.ui-main').innerHTML = '';
    w.dispatchEvent(new w.Event('diario:render')); // render() avisa só na janela
    await espera();
    assert.deepEqual(ids(), ['v518-mov', 'v519-ins', 'v520-fa'], 'redesenho ' + k);
  }
  assert.equal(pedidos, antes, 'volta do cache, sem pedido novo');
  assert.match(d.getElementById('v520-fa').textContent, /não mandou o fluxo de hoje\. O último é de 02\/12\/2026/);
  assert.ok(caminhos.some((c) => /^\/rest\/v1\/fluxo_acoes\?/.test(c)), 'fluxo lido por rq(), que vai ao D1 da ponte nova');
  dom.window.close();
});

test('Profit aberto e fresco passa por cima de TradingView e Yahoo na conta dos pontos', () => {
  const C = require('../src/shared/indices-b3-v1301.js');
  const agora = Date.now(), at = new Date(agora - 5000).toISOString();
  const rede = C.cotasDeAtivos({ itens: { 'BR:PETR4': { px: 29, ant: 30, at, fonte: 'TradingView' }, 'BR:VALE3': { px: 58, ant: 59, at, fonte: 'Yahoo' }, 'US:AAPL': { px: 1, ant: 1 } } });
  assert.deepEqual(Object.keys(rede).sort(), ['PETR4', 'VALE3']);
  assert.equal(rede.VALE3.fonte, 'Yahoo');
  const pf = { PETR4: { px: 31, fechamentoAnterior: 30, at }, VALE3: { px: 60, at }, ITUB4: { px: 35, at: new Date(agora - 10 * 60e3).toISOString(), pc: 34 }, WINZ26: { px: 1, pc: 1, at } };
  const { mapa, n } = C.mesclarProfit(rede, pf, agora);
  assert.equal(n, 2);
  assert.deepEqual([mapa.PETR4.fonte, mapa.PETR4.px, mapa.PETR4.base], ['Profit', 31, 30]);
  assert.deepEqual([mapa.VALE3.fonte, mapa.VALE3.base], ['Profit', 59], 'sem fechamento no Profit, usa o da outra fonte');
  assert.equal(mapa.ITUB4, undefined, 'Profit parado há 10 min não entra');
  const x = C.calcIndice({ redutor: 1, itens: [['PETR4', 10, 50], ['VALE3', 10, 50]] }, mapa);
  assert.equal(Math.round(x.pts), 20);
});

test('a conta segue o ciclo da barra só no Mercado e sem timer próprio', () => {
  const src = fs.readFileSync(path.join(raiz, 'src/shared/indices-b3-v1301.js'), 'utf8');
  assert.match(src, /\/v1\/cotacoes-ativos\?br=/);
  assert.match(src, /if \(el\.dataset\.h === h\) return;/);
  assert.match(fs.readFileSync(path.join(raiz, 'src/market/tape-live.js'), 'utf8'), /if\(tab==='mercado'\)root\.DiarioIndicesB3\?\.vivo\?\.\(\);/);
});

test('Fluxo por ação lê o formato da ponte nova (compra, venda, updated_at) e esconde Estrangeiras', async () => {
  const dom = new JSDOM('<main id="app"><div class="v829-home"><div class="v829-split"><div class="ui-main"><div id="v518-mov"></div></div></div></div></main>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  w.setInterval = () => 0; w.setTimeout = () => 0;
  w.tab = 'home'; w.SESS = { uid: 'u', at: 'a' }; w.tok = async () => {}; w.cfg = () => ({ url: 'https://example.test', key: 'k' });
  const hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), at = new Date().toISOString();
  const linhas = [{ dia: hoje, ativo: 'PETR4', compra: 3e6, venda: 1e6, saldo: 2e6, updated_at: at }, { dia: hoje, ativo: 'WINFUT', compra: 5e8, venda: 9e8, saldo: -4e8, updated_at: at }];
  for (let k = 0; k < 30; k++) linhas.push({ dia: hoje, ativo: 'X' + k, compra: k, venda: 0, updated_at: at });
  w.rq = async () => ({ ok: true, json: async () => linhas });
  w.eval(layer('extras-v520.js'));
  await w.DIARIO_V520.cartao();
  const t = d.getElementById('v520-fa').textContent;
  assert.doesNotMatch(t, /não mandou o fluxo de hoje|Sem dados|Não consegui/);
  assert.match(t, /PETR4\+R\$ 2 mi · 75% compra/);
  assert.match(t, /WIN−R\$ 400 mi/, 'futuro da ponte nova em R$, não em contratos');
  assert.doesNotMatch(t, /Estrangeiras/);
  assert.equal(d.querySelectorAll('#v520-fa .v520-r:not(.v520-c)').length, 20);
  dom.window.close();
});
