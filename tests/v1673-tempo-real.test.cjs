// v1673 — horário real das cotações atrasadas do TradingView e índices dos EUA ao vivo pelo Yahoo.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const mod = () => import(pathToFileURL(path.join(__dirname, '../cloudflare/diario-noticias/tempo-real-v1673.mjs')).href);

test('atraso declarado pela fonte vira segundos', async () => {
  const { atrasoSegV1673 } = await mod();
  assert.equal(atrasoSegV1673('delayed_streaming_900'), 900);
  assert.equal(atrasoSegV1673('delayed_streaming_600'), 600);
  assert.equal(atrasoSegV1673('streaming'), 0);
  assert.equal(atrasoSegV1673(null), 0);
});

test('IBOV atrasado 15 min passa a ter o horário do preço, não o da leitura', async () => {
  const { corrigirAtrasoItemV1673 } = await mod();
  const it = { s: 'BMFBOVESPA:IBOV', px: 166000, horarioPreco: '2026-12-21T15:51:01.000Z', priceAt: '2026-12-21T15:51:01.000Z', modoAtualizacao: 'delayed_streaming_900' };
  corrigirAtrasoItemV1673(it);
  assert.equal(it.atrasoSeg, 900);
  assert.equal(it.horarioPreco, '2026-12-21T15:36:01.000Z');
  assert.equal(it.priceAt, '2026-12-21T15:36:01.000Z');
  corrigirAtrasoItemV1673(it); // não desconta duas vezes
  assert.equal(it.horarioPreco, '2026-12-21T15:36:01.000Z');
});

test('S&P 500 atrasado é trocado pelo Yahoo fresco; Yahoo velho ou de outra base não troca', async () => {
  const { tempoRealCotacoesV1673 } = await mod();
  const agora = Date.parse('2026-12-21T15:55:00Z');
  const yahoo = (px, ant, idadeSeg) => async () => ({ ok: true, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: px, chartPreviousClose: ant, regularMarketTime: agora / 1000 - idadeSeg } }] } }) });
  const linha = () => ({ s: 'SP:SPX', c: 'SPX', px: 7345.17, d1: 0.6, fechamentoAnterior: 7301.33, horarioPreco: '2026-12-21T15:54:50.000Z', modoAtualizacao: 'delayed_streaming_600' });

  const a = { itens: [linha(), { s: 'TVC:VIX', px: 17, horarioPreco: '2026-12-21T15:54:50.000Z', modoAtualizacao: 'streaming' }] };
  await tempoRealCotacoesV1673(a, yahoo(7357.74, 7301.33, 12), agora);
  assert.equal(a.itens[0].px, 7357.74);
  assert.equal(a.itens[0].atrasoSeg, 0);
  assert.equal(a.itens[0].fonte, 'Yahoo (tempo real)');
  assert.ok(Math.abs(a.itens[0].d1 - 0.7726) < 0.001);
  assert.equal(a.itens[1].atrasoSeg, 0);

  // Yahoo parado (5 min) → fica o TradingView, com o atraso corrigido.
  const { tempoRealCotacoesV1673: t2 } = await import(pathToFileURL(path.join(__dirname, '../cloudflare/diario-noticias/tempo-real-v1673.mjs')).href + '?b');
  const b = { itens: [linha()] };
  await t2(b, yahoo(7357.74, 7301.33, 300), agora);
  assert.equal(b.itens[0].px, 7345.17);
  assert.equal(b.itens[0].atrasoSeg, 600);
  assert.equal(b.itens[0].horarioPreco, '2026-12-21T15:44:50.000Z');

  // Fechamento anterior diferente (outra sessão) → não troca.
  const { tempoRealCotacoesV1673: t3 } = await import(pathToFileURL(path.join(__dirname, '../cloudflare/diario-noticias/tempo-real-v1673.mjs')).href + '?c');
  const c = { itens: [linha()] };
  await t3(c, yahoo(7357.74, 7100, 5), agora);
  assert.equal(c.itens[0].px, 7345.17);
});

test('ponte do Profit assina o IBOV e não usa contratos vencidos', () => {
  const fs = require('node:fs');
  const py = fs.readFileSync(path.join(__dirname, '../bridge-profit/ponte_profit_cloudflare.py'), 'utf8');
  const bloco = py.slice(py.indexOf('ATIVOS_PADRAO = ['), py.indexOf('# Blue chips B3'));
  for (const tk of ['"IBOV"', '"IBXX"', '"SMLL"', '"IFIX"', '"IDIV"', '"INDFUT"', '"DOLFUT"']) assert.ok(bloco.includes(tk), tk);
  assert.ok(!/INDG26|DOLG26|DI1F26/.test(bloco));
});
