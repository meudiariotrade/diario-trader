'use strict';
/* v1805 — Uma cotação só: a mais velha nunca substitui a mais nova (fita, Cotações, preço único, Terminal),
 * a fita lê as ações do preço único, EWZ do Fluxo com o fechamento certo e o selo da sessão real,
 * "EUA hoje" com o mesmo dia da largura da FORCA/Pulso e US10Y do Monitor Global com reserva. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const HOJE = Date.now();
const iso = (ms) => new Date(ms).toISOString();

function precoUnico(extra = {}) {
  const w = { document: { hidden: false, querySelectorAll: () => [] }, ...extra };
  vm.runInNewContext(ler('src/shared/preco-unico.js'), { window: w, Date, Promise, Object, Number, String, Intl, fetch: extra.fetch });
  return w;
}

test('mesclarItens: item com horário mais velho fica com o da lista anterior; sem horário entra o novo', () => {
  const P = precoUnico().DiarioPreco;
  const antes = [{ s: 'BMFBOVESPA:ITUB4', px: 40.1, d1: 0.5, horarioPreco: iso(HOJE - 60e3) }, { s: 'BMFBOVESPA:PETR4', px: 41.8, d1: -0.9, horarioPreco: iso(HOJE - 60e3) }];
  const depois = [{ s: 'BMFBOVESPA:ITUB4', px: 39.7, d1: -0.4, horarioPreco: iso(HOJE - 20 * 36e5) }, { s: 'BMFBOVESPA:PETR4', px: 41.88, d1: -0.7, horarioPreco: iso(HOJE - 30e3) }, { s: 'BMFBOVESPA:VALE3', px: 60, d1: 1 }];
  const m = P.mesclarItens(antes, depois);
  assert.equal(m[0].px, 40.1, 'ITUB4 de ontem não volta');
  assert.equal(m[0].d1, 0.5, 'preço e variação vêm juntos');
  assert.equal(m[1].px, 41.88, 'PETR4 mais novo entra');
  assert.equal(m[2].px, 60, 'item novo entra');
  assert.equal(P.maisNova({ px: 1, at: iso(HOJE) }, { px: 2 }), true, 'sem horário na nova: entra');
  assert.equal(P.maisNova({ px: 1, at: iso(HOJE) }, { px: 2, at: iso(HOJE - 5e3) }), false);
});

test('preço único: resposta da rota mais velha não volta a memória', async () => {
  const respostas = [
    { itens: { 'BR:BBAS3': { px: 15.14, d1: 1.2, ant: 14.96, at: iso(HOJE - 60e3), fonte: 'TradingView' } } },
    { itens: { 'BR:BBAS3': { px: 15.02, d1: 0.4, ant: 14.96, at: iso(HOJE - 20 * 36e5), fonte: 'Yahoo' } } },
  ];
  const w = precoUnico({ fetch: async () => ({ ok: true, json: async () => respostas.shift() }) });
  await w.DiarioPreco.garantir(['BBAS3'], 'BR');
  w.DiarioPreco._memo['BR:BBAS3'].lido = 0;
  await w.DiarioPreco.garantir(['BBAS3'], 'BR');
  assert.equal(w.DiarioPreco._memo['BR:BBAS3'].px, 15.14);
  assert.equal(w.DiarioPreco._memo['BR:BBAS3'].fonte, 'TradingView');
});

test('DiarioMarketData: a mesma chave nunca volta no tempo (linha recusada cai na reserva de ontem 20:50)', () => {
  const ontem = HOJE - 14 * 36e5;
  const CQ = { d: { br: { itens: [{ s: 'BMFBOVESPA:ITUB4', c: 'ITUB4', px: 40.1, d1: 0.5, horarioPreco: iso(HOJE - 60e3), quoteStatus: 'coerente' }] } } };
  const w = { document: { hidden: false }, DiarioPublico: { peek: () => null }, tapeDados: () => ({ ITUB4: { px: 39.6, chg: -0.3, dadoEm: iso(ontem) } }) };
  vm.runInNewContext(ler('src/shared/cache-publico.js'), { window: w, CQ, cqPf: () => null, Date, Promise });
  assert.equal(w.DiarioMarketData.get('ITUB4').px, 40.1);
  CQ.d.br.itens[0] = { ...CQ.d.br.itens[0], px: 40.2, quoteStatus: 'divergente' }; // linha recusada: só sobra a reserva de ontem
  const q = w.DiarioMarketData.get('ITUB4');
  assert.equal(q.px, 40.1, 'fica a de hoje, não a de ontem');
  CQ.d.br.itens[0] = { s: 'BMFBOVESPA:ITUB4', c: 'ITUB4', px: 40.3, d1: 0.7, horarioPreco: iso(HOJE - 10e3), quoteStatus: 'coerente' };
  assert.equal(w.DiarioMarketData.get('ITUB4').px, 40.3, 'a mais nova entra');
});

test('Cotações: lista da borda mais velha não substitui a da tela (cqCarrega)', async () => {
  const core = ler('src/domains/core/13-diagnostico-e-relatorios.js');
  const w = precoUnico();
  const CQ = { aba: 'br', d: { br: { itens: [{ s: 'BMFBOVESPA:SUZB3', px: 50.2, d1: 0.4, horarioPreco: iso(HOJE - 60e3) }] } }, ts: {}, errors: {}, loading: {}, busy: '' };
  const ctx = { CQ, CQ_ABAS: [['br']], CQ_EDGE_V1022: 'https://example.com/v1/macro', cqIntervaloV1022: () => 30000, document: { hidden: false }, window: w, tab: 'home', MKT: { tab: 'x' }, Date, Promise, Map, AbortController, AbortSignal, URLSearchParams, cqPinta: () => {},
    fetch: async () => ({ ok: true, json: async () => ({ itens: [{ s: 'BMFBOVESPA:SUZB3', px: 49.8, d1: -0.4, horarioPreco: iso(HOJE - 20 * 36e5) }] }) }) };
  vm.runInNewContext(core.slice(core.indexOf('const cqControllersV1022=new Map()'), core.indexOf('\nvar cqPonte, cqPinta;')) + '\nthis.api={cqCarrega};', ctx);
  await ctx.api.cqCarrega('br', true);
  assert.equal(CQ.d.br.itens[0].px, 50.2);
  assert.match(ler('src/shared/widget-v1681.js'), /mesclarItens/, 'a janelinha também mescla');
});

test('fita: ação da B3 sai do preço único (DiarioPreco), o mesmo do Mapa de Calor e do Terminal', () => {
  const janela = { TRM: { TR: { px: {}, profit: {} } }, tapeDados: () => ({}), DiarioMarketData: { has: () => true, get: () => ({ px: 15.02, chg: 0.67, fonte: 'TradingView' }) },
    DiarioPreco: { get: (tk, mk) => (tk === 'BBAS3' && mk === 'BR' ? { px: 15.16, d1: 1.61, ant: 14.92, at: iso(HOJE - 30e3), fonte: 'TradingView' } : null) } };
  vm.runInNewContext(ler('src/market/tape-live.js'), { window: janela, document: { hidden: false, addEventListener() {} }, navigator: { onLine: true }, setInterval() {}, setTimeout() {}, Date });
  const q = janela.tapeVivo('BBAS3');
  assert.equal(q.px, 15.16);
  assert.equal(q.chg, 1.61);
  assert.equal(janela.tapeVivo('^BVSP').px, 15.02, 'índices continuam no DiarioMarketData');
});

test('Fluxo: fechamento do EWZ com a NYSE aberta é o do dia anterior; selo segue a sessão real', () => {
  const M = require('../src/shared/perpetuo-ewz-v1306.js');
  const serie = [{ d: '2026-12-28', c: 30.13 }, { d: '2026-12-29', c: 30.25 }, { d: '2026-12-30', c: 30.6 }];
  assert.equal(M.fechamentoEwz(serie, { regularMarketPrice: 30.6, regularMarketTime: 1 }, 'regular', '2026-12-30').px, 30.25);
  assert.equal(M.fechamentoEwz(serie, { regularMarketPrice: 30.25, regularMarketTime: 1 }, 'pre', '2026-12-30').px, 30.25);
  assert.deepEqual(M.seloNyse('pre'), ['NY PRÉ-MERCADO', false]);
  assert.deepEqual(M.seloNyse('regular'), ['NYSE ABERTA', true]);
  assert.deepEqual(M.seloNyse('fechado'), ['NYSE FECHADA', false]);
  const core = ler('src/domains/core/10-fiscal-e-simulacoes.js');
  assert.match(core, /DiarioMarketData\?\.get\?\.\("EWZ"\)/, 'EWZ do Fluxo usa a cotação central (preço e variação juntos)');
});

test('EUA hoje: linha da largura usa o último dia de sp500-largura.json (o mesmo da FORCA e do Pulso)', () => {
  const src = ler('src/market/eua-por-dentro-v1724.js');
  assert.match(src, /function linhaForca\(forca\)/);
  assert.match(src, /x\.k === 'forca' \? \{ \.\.\.x, t \}/);
});

test('Terminal: aberto pelo app usa a cotação central; lista mais velha não volta; US10Y com reserva', () => {
  const src = ler('src/terminal-pro-v1563.js');
  assert.match(src, /function appCentral\(\)/);
  assert.match(src, /cotacaoCentral\(bySym\)/);
  assert.match(src, /mesclar\(state\.cache\.cotacoes\?\.\[abas\[i\]\] \|\| \[\], r\.value\.itens\)/);
  assert.match(src, /semPx\(hit\) && d\.tk === 'US10Y'/);
  assert.match(src, /state\.fn === 'GIP' \? ensureFred\(\) : null/);
});
