// v1478: a Mesa Quantitativa só entra, marca stop/alvo e monta travas com o preço VIVO.
// Caso real (11/12): GOAU4 "entrou" em 11,39 porque o snapshot do screener trazia o fechamento de 09/12 (11,44)
// como preço atual; o preço real estava em 11,17 e a máxima do dia em 11,24.
const test = require('node:test');
const assert = require('node:assert/strict');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const teses = require('../src/analysis/research-teses-quant.js');
const { seriePullback } = require('./helpers/pullback-serie.cjs');

const TEC = 'diario-teses-auto-tec-v1083';
const OBS = 'diario-observacao-v1284';
const linha = (preco) => ({ ticker: 'GOAU4', empresa: 'Gerdau Met', setor: 'Siderurgia', preco, justo: 14, nota: 3.2, roe: 12, roic: 10, pl: 8, pvp: 0.7, dy: 6, div_liq_ebitda: 0.4, margem_liq: 8, liquidez: 80e6, mm200: 9.6, mom: 6, rsi: 50 });

test('v1478: preço do snapshot acima do gatilho NÃO abre operação quando o preço vivo está abaixo', () => {
  localStorage.clear();
  const cs = seriePullback(11.3);
  const s = teses.detectarPullbackCompra(cs);
  assert.equal(s.ok, true, s.motivo);
  const snapshot = s.gatilho + 0.05; // fechamento antigo, acima do gatilho e dentro da tolerância de 1%
  const vivo = s.gatilho - 0.22;      // preço real do pregão, abaixo do gatilho
  const r = teses.syncSwingOportunidades([linha(snapshot)], { market: 'BR', candles: { GOAU4: cs }, precoVivo: new Map([['GOAU4', vivo]]) });
  assert.equal(r.criadas, 0, 'Não pode entrar pelo preço do snapshot');
  assert.equal(r.armados, 1);
  assert.equal(JSON.parse(localStorage.getItem(TEC) || '[]').length, 0);
  const obs = JSON.parse(localStorage.getItem(OBS))[0];
  assert.equal(obs.precoAtual, Number(vivo.toFixed(2)), 'Atual do armado mostra o preço vivo');
});

test('v1478: sem preço vivo (nem Profit nem cotação recente) o armado só espera', () => {
  localStorage.clear();
  delete globalThis.DiarioPreco;
  const cs = seriePullback(11.3);
  const s = teses.detectarPullbackCompra(cs);
  const r = teses.syncSwingOportunidades([linha(s.gatilho + 0.05)], { market: 'BR', candles: { GOAU4: cs } });
  assert.equal(r.criadas, 0);
  assert.equal(r.armados, 1);
  assert.equal(JSON.parse(localStorage.getItem(OBS))[0].semPrecoVivo, true);
});

test('v1478: cotação com horário velho é recusada; cotação recente acima do gatilho executa no gatilho', () => {
  localStorage.clear();
  const cs = seriePullback(11.3);
  const s = teses.detectarPullbackCompra(cs);
  const nowMs = Date.now();
  let q = { px: s.gatilho + 0.02, at: new Date(nowMs - 3 * 3600e3).toISOString(), src: 'TV' };
  globalThis.DiarioPreco = { get: () => q };
  try {
    const r1 = teses.syncSwingOportunidades([linha(s.gatilho + 0.05)], { market: 'BR', nowMs, candles: { GOAU4: cs } });
    assert.equal(r1.criadas, 0, 'Cotação de 3 h atrás não serve para executar');
    q = { px: s.gatilho + 0.02, at: new Date(nowMs - 60e3).toISOString(), src: 'Profit' };
    const r2 = teses.syncSwingOportunidades([linha(s.gatilho - 1)], { market: 'BR', nowMs, candles: { GOAU4: cs } });
    assert.equal(r2.criadas, 1, 'Preço vivo rompeu o gatilho: entra');
    const t = JSON.parse(localStorage.getItem(TEC))[0];
    assert.equal(t.originais.entrada, s.gatilho);
  } finally { delete globalThis.DiarioPreco; }
});

test('v1478: teses ativas não batem stop/alvo pelo preço do snapshot', () => {
  localStorage.clear();
  const cs = seriePullback(11.3);
  const s = teses.detectarPullbackCompra(cs);
  teses.syncSwingOportunidades([linha(s.gatilho)], { market: 'BR', candles: { GOAU4: cs }, precoVivo: new Map([['GOAU4', s.gatilho]]) });
  assert.equal(JSON.parse(localStorage.getItem(TEC))[0].status, 'ativa');
  // snapshot abaixo do stop, preço vivo normal: continua ativa
  teses.syncSwingOportunidades([linha(s.stop - 0.5)], { market: 'BR', candles: { GOAU4: cs }, precoVivo: new Map([['GOAU4', s.gatilho + 0.03]]) });
  const t = JSON.parse(localStorage.getItem(TEC))[0];
  assert.equal(t.status, 'ativa', 'Stop não pode ser acionado pelo snapshot');
  assert.equal(t.cotacaoAtual, Number((s.gatilho + 0.03).toFixed(2)));
});

test('v1478: travas estimadas de opções usam o spot vivo e não montam sem ele', () => {
  localStorage.clear();
  const rows = [
    { ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petroleo', preco: 38, justo: 50, nota: 3.5, roe: 24, roic: 18, pl: 5, pvp: 1.2, dy: 14, div_liq_ebitda: 0.9, margem_liq: 20, liquidez: 900e6, mm200: 8, mom: 14, rsi: 55 },
  ];
  const semVivo = teses.syncRadarOpcoes(rows, { market: 'BR', precoVivo: new Map() });
  assert.equal(semVivo.filter((o) => o.ticker === 'PETR4').length, 0, 'Sem spot vivo não monta trava estimada');
  localStorage.clear();
  const ops = teses.syncRadarOpcoes(rows, { market: 'BR', precoVivo: new Map([['PETR4', 31.2]]) });
  const p = ops.find((o) => o.ticker === 'PETR4');
  assert.ok(p, 'Com spot vivo monta');
  assert.equal(p.spotEntrada, 31.2);
});

test('v1478: análise do alerta usa candles fechados e projeta o volume do dia em andamento', async () => {
  const cs = seriePullback(11.3);
  const ult = cs[cs.length - 1];
  // pregão de hoje às 12h de Brasília (2 h de 7 h): volume parcial de 25% da média
  const nowMs = Date.parse('2026-12-11T15:00:00Z');
  const hoje = { t: Date.parse('2026-12-11T13:00:00Z'), o: ult.c, h: ult.c * 1.01, l: ult.c * 0.99, c: ult.c, v: 0.25 * 1e6 };
  const serie = [...cs.map((x, i) => ({ ...x, t: Date.parse('2026-12-10T13:00:00Z') - (cs.length - 1 - i) * 86400000 })), hoje];
  const { tecnico } = await teses.tgBuscarCandlesEAnalise('GOAU4', 'BR', ult.h + 0.01, ult.l - 0.3, null, null, nowMs, serie);
  assert.ok(tecnico, 'Calcula a análise');
  assert.equal(tecnico.volParcial, true);
  const vMed = serie.slice(-21, -1).reduce((s, x) => s + x.v, 0) / 20;
  const esperado = Number(((0.25e6 / (2 / 7)) / vMed).toFixed(2));
  assert.equal(tecnico.volRel, esperado, 'Volume do dia projetado, não o parcial cru');
  const so = await teses.tgBuscarCandlesEAnalise('GOAU4', 'BR', ult.h + 0.01, ult.l - 0.3, null, null, nowMs, serie.slice(0, -1));
  assert.deepEqual(tecnico.obv, so.tecnico.obv, 'OBV ignora o candle em formação');
  assert.equal(tecnico.atr14, so.tecnico.atr14, 'ATR ignora o candle em formação');
});
