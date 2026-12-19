'use strict';
/* v1643 — Placar dos sinais ligado às carteiras Swing e Opções do Teses & Quant; conferência por candles fecha as teses
 * de Swing; operações abertas fora do pregão (menos cripto) ficam de fora; Grade ao vivo com espaço para os rótulos. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const EV = require(path.join(ROOT, 'src/analysis/evidencias-engine.js'));
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.DiarioEvidenciasEngine = EV;
const RT = require(path.join(ROOT, 'src/analysis/research-teses-quant.js'));
const K_TEC = 'diario-teses-auto-tec-v1083', K_FWD = 'diario-forward-test-v1083', K_OPC = 'diario-carteira-opcoes-v1122';
const d = iso => Date.parse(iso) / 1000;
// 15/12/2026 é terça; 14h em Brasília = 17h UTC (pregão aberto); 23h em Brasília = 02h UTC do dia seguinte (fechado).
const NO_PREGAO = '2026-12-15T17:00:00Z', FORA = '2026-12-16T02:00:00Z';
const tese = (id, extra = {}) => ({ id, ticker: id, market: 'BR', dir: 'buy', tf: '1d', status: 'ativa', criadaEm: NO_PREGAO, expiraEm: '2027-01-30T00:00:00Z',
  originais: { entrada: 10, gatilho: 10, stop: 9, alvos: [11, 12], costBps: 0 }, ...extra });
const reset = () => { store.clear(); };

test('v1643: placar junta Swing e Opções e deixa de fora o que abriu fora do pregão', () => {
  reset();
  store.set(K_TEC, JSON.stringify([
    tese('AAAA3', { status: 'alvo_atingido', resultadoR: 2, saidaPx: 12, encerradaEm: '2026-12-17T18:00:00Z', motivoEncerramento: 'alvo' }),
    tese('BBBB3'),
    tese('NOITE3', { status: 'stopada', resultadoR: -1, saidaPx: 9, criadaEm: FORA }),
    tese('BTC', { market: 'CRYPTO', status: 'stopada', resultadoR: -1, saidaPx: 9, criadaEm: FORA })
  ]));
  store.set(K_OPC, JSON.stringify([{ id: 'op1', ticker: 'PETR4', status: 'encerrada', retornoPct: 35, direcao: 'alta', criadaEm: NO_PREGAO, encerradaEm: '2026-12-18T18:00:00Z' }]));
  const p = RT.placarCarteiras({});
  const t = p.itens.map(x => x.ticker).sort();
  assert.deepEqual(t, ['AAAA3', 'BBBB3', 'BTC', 'PETR4']);
  assert.equal(p.foraPregao, 1);
  assert.equal(p.itens.find(x => x.ticker === 'AAAA3').resultadoPct, 20);
  assert.equal(p.itens.find(x => x.ticker === 'PETR4').carteira, 'Opções');
  const o = EV.placarOperacoes(p.itens);
  assert.equal(o.geral.encerradas, 3);
  assert.equal(o.geral.abertas, 1);
  assert.deepEqual(o.porCarteira.map(x => x.carteira).sort(), ['Opções', 'Swing']);
});

test('v1643: conferir com candles fecha a tese de Swing (stop antes do alvo no mesmo candle, gap, prazo, alvo)', () => {
  reset();
  store.set(K_TEC, JSON.stringify([tese('STOP3'), tese('GAP3'), tese('ALVO3'), tese('PRAZO3', { expiraEm: '2026-12-18T00:00:00Z' }), tese('SEM3')]));
  store.set(K_FWD, JSON.stringify([{ id: 'f1', teseId: 'ALVO3', ticker: 'ALVO3', status: 'aberta', abertaEm: NO_PREGAO, entrada: 10, stop: 9 }]));
  const mapa = new Map([
    ['STOP3|1d', [[d('2026-12-14T03:00:00Z'), 10, 13, 8, 10, 1], [d('2026-12-16T03:00:00Z'), 10, 12.5, 8.8, 11, 1]]],
    ['GAP3|1d', [[d('2026-12-16T03:00:00Z'), 8.5, 9.2, 8.2, 9, 1]]],
    ['ALVO3|1d', [[d('2026-12-16T03:00:00Z'), 10.2, 11, 9.8, 10.8, 1], [d('2026-12-17T03:00:00Z'), 10.8, 12.3, 10.6, 12.1, 1]]],
    ['PRAZO3|1d', [[d('2026-12-16T03:00:00Z'), 10.1, 10.5, 9.6, 10.3, 1], [d('2026-12-18T03:00:00Z'), 10.4, 10.6, 10, 10.2, 1]]]
  ]);
  const r = RT.conferirSwingComCandles(mapa);
  assert.deepEqual(r, { conferidas: 4, alvo: 1, stop: 2, prazo: 1, semCandles: 1, abertas: 0 });
  const by = Object.fromEntries(JSON.parse(store.get(K_TEC)).map(x => [x.id, x]));
  assert.equal(by.STOP3.status, 'stopada'); assert.equal(by.STOP3.resultadoR, -1);
  assert.equal(by.GAP3.motivoEncerramento, 'gap_stop'); assert.equal(by.GAP3.saidaPx, 8.5);
  assert.equal(by.ALVO3.status, 'alvo_atingido'); assert.ok(Math.abs(by.ALVO3.resultadoR - 1.92) < 0.01, 'alvo T2 = 2 vezes o risco menos o custo'); assert.equal(by.ALVO3.porCandle, true);
  assert.equal(by.PRAZO3.status, 'expirada'); assert.equal(by.PRAZO3.saidaPx, 10.4);
  assert.equal(by.SEM3.status, 'ativa');
  const fw = JSON.parse(store.get(K_FWD))[0];
  assert.equal(fw.status, 'encerrada'); assert.equal(fw.resultadoR, by.ALVO3.resultadoR);
  // A tese fechada pelo candle aparece no placar como encerrada, marcada "por candle".
  const it = RT.placarCarteiras({}).itens.find(x => x.ticker === 'ALVO3');
  assert.equal(it.status, 'encerrada'); assert.equal(it.porCandle, true);
  // Conferir de novo não muda nada.
  assert.equal(RT.conferirSwingComCandles(mapa).conferidas, 0);
});

test('v1643: conferência por candle não manda nada ao Telegram e o log não guarda sinal fora do pregão', () => {
  const s = src('src/analysis/research-teses-quant.js');
  const corpo = s.slice(s.indexOf('function conferirSwingComCandles'), s.indexOf('function historicoSinaisTecnico'));
  assert.doesNotMatch(corpo, /tgEnviar|telegram|fetch\(/i);
  assert.match(s, /registrarLogSinaisTec\(novos\.filter\(x=>!foiCriadaForaDoPregao\(x\.geradoEm,x\.market\)\)/);
});

test('v1643: Placar do Motor Vivo lê as carteiras, mostra o resultado da conferência e Grade dá espaço aos rótulos', async () => {
  reset();
  store.set(K_TEC, JSON.stringify([tese('AAAA3', { status: 'alvo_atingido', resultadoR: 2, saidaPx: 12, encerradaEm: '2026-12-17T18:00:00Z', motivoEncerramento: 'alvo', porCandle: true }), tese('BBBB3')]));
  global.DiarioResearchTeses = RT;
  const MV = require(path.join(ROOT, 'src/analysis/motor-vivo-v1600.js'));
  let chamou = 0;
  MV.configurar({ getCandles: async () => [], render: () => {}, conferirPlacar: async () => { chamou++; return { conferidas: 1, alvo: 0, stop: 1, prazo: 0, semCandles: 0, abertas: 0 }; } });
  MV.setModo('placar');
  const h = MV.renderPanel([], { tf: '1d', market: 'BR' });
  assert.doesNotMatch(h, /undefined|NaN/);
  assert.match(h, /Swing/);
  assert.match(h, /data-mv-conferir/);
  await MV.conferirPlacar(() => {});
  assert.ok(chamou >= 1);
  assert.match(MV.textoConferencia({ conferidas: 1, alvo: 0, stop: 1, prazo: 0, semCandles: 0, abertas: 0 }), /stop/i);
  const s = src('src/analysis/motor-vivo-v1600.js');
  assert.match(s, /const W = 340, H = 200, PT = 14, PB = 14, PL = 6, COL = 92/);
  assert.doesNotMatch(s, /\d+[.,]?\d*R\b/);
  const ui = src('src/analysis/tecnico-ui.js');
  assert.match(ui, /conferirSwingComCandles\(/);
  assert.match(ui, /placarCarteiras\(/);
});
