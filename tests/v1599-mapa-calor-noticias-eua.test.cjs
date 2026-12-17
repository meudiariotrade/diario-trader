'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('v1599: Mapa de Calor é a 1ª aba de Mercado seguida de Cotações', () => {
  const layers = fs.readFileSync(path.join(ROOT, 'src/domains/layers/02-carteira-e-terminal.js'), 'utf8');
  const idxMc = layers.indexOf('["mc", "Mapa de Calor"]');
  const idxCq = layers.indexOf('["cq", "Cotações"]');
  assert.ok(idxMc > 0, 'Mapa de Calor deve estar em R');
  assert.ok(idxCq > idxMc, 'Cotações deve vir logo após Mapa de Calor');

  const core18 = fs.readFileSync(path.join(ROOT, 'src/domains/core/18-carteira-e-exportacoes.js'), 'utf8');
  assert.ok(core18.includes("HUB_M.unshift(['mercado:mc','Mapa de Calor'])"), 'HUB_M deve incluir mercado:mc na primeira posição');
  assert.ok(core18.includes("MKT.tab==='mc'"), 'vMercado deve renderizar DiarioMapaCalor quando MKT.tab === mc');

  const indexHtml = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  assert.ok(indexHtml.includes('mapa-calor-v1599.js'), 'src/index.html deve carregar mapa-calor-v1599.js');
});

test('v1599: módulo Mapa de Calor cobre B3, EUA, Cripto e fontes em tempo real (Profit, Binance, Finnhub, Worker, TV)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/market/mapa-calor-v1599.js'), 'utf8');
  assert.ok(src.includes('Profit'), 'deve integrar ponte Profit');
  assert.ok(src.includes('stream.binance.com:9443'), 'deve integrar WebSocket Binance');
  assert.ok(src.includes('Finnhub'), 'deve integrar Finnhub');
  assert.ok(src.includes('tradingview.com/external-embedding'), 'deve oferecer contingência TradingView');
  assert.ok(src.includes('@media(min-width:1024px)'), 'deve ter layout desktop amplo');
  assert.ok(src.includes('@media(max-width:639px)'), 'deve ter layout compacto mobile');
  assert.ok(!/supabase\.co|createClient|functions\/v1/i.test(src), 'zero chamadas Supabase no Mapa de Calor');
});

test('v1599: Notícias (Mesa, CVM e Wire) padronizadas com thumbnails, badges de impacto e fontes extras EUA', async () => {
  const mesa = fs.readFileSync(path.join(ROOT, 'src/navigation/mesa-tv-v1244.js'), 'utf8');
  assert.ok(mesa.includes("id: 'eua'"), 'Mesa deve ter filtro EUA · Wall St');
  assert.ok(mesa.includes('thumbEditorialV1599'), 'Mesa e CVM devem usar thumbnails editoriais');
  assert.ok(mesa.includes('badgeLeituraV1599'), 'Mesa e CVM devem exibir badges de impacto');

  const wire = fs.readFileSync(path.join(ROOT, 'src/domains/core/04-analises-e-estudos.js'), 'utf8');
  assert.ok(wire.includes('["eua", "EUA · Wall St"]'), 'Wire deve ter filtro EUA · Wall St');
  assert.ok(wire.includes('wire1599-card') && wire.includes('mtv-ethumb'), 'Wire deve seguir o mesmo padrão visual de Mesa e CVM');

  const mod = await import('file://' + path.join(ROOT, 'cloudflare/diario-noticias/noticias-fontes-v1448.mjs'));
  const ids = new Set(mod.FONTES_V1448.map(f => f.id));
  for (const id of ['cnbc-tech', 'barrons', 'nasdaq-us', 'benzinga', 'ibd-us', 'gn-us-earnings']) {
    assert.ok(ids.has(id), `fonte EUA ${id} deve estar cadastrada`);
  }
  const rss = `<rss><channel><item><title>NVIDIA beats earnings estimates on strong AI chip demand</title><link>https://www.cnbc.com/2026/12/17/nvda.html</link><pubDate>${new Date().toUTCString()}</pubDate><media:content url="https://image.cnbcfm.com/api/v1/image/nvda.jpg" medium="image"/></item></channel></rss>`;
  const fonte = mod.FONTES_V1448.find(f => f.id === 'cnbc-tech');
  const itens = mod.lerRSSV1448(rss, fonte, Date.now());
  assert.equal(itens.length, 1);
  assert.equal(itens[0].img, 'https://image.cnbcfm.com/api/v1/image/nvda.jpg');
});
