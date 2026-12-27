'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MV = require(path.join(ROOT, 'src/analysis/motor-vivo-v1600.js'));

test('v1601: release.config.json integer version 1601, index.html wiring, and SW CORE precache check', () => {
  const rc = JSON.parse(fs.readFileSync(path.join(ROOT, 'release.config.json'), 'utf8'));
  assert.ok(rc.version >= 1601);
  assert.equal(Number.isInteger(rc.version), true);
  assert.equal(rc.bundles['motor-vivo-v1600.js'], 'src/analysis/motor-vivo-v1600.js');

  const html = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
  const idxMv = html.indexOf('motor-vivo-v1600.js');
  const idxTui = html.indexOf('tecnico-ui.js');
  assert.ok(idxMv > 0, 'motor-vivo-v1600.js should be loaded in index.html');
  assert.ok(idxTui > idxMv, 'motor-vivo-v1600.js must load before tecnico-ui.js');

  const sw = fs.readFileSync(path.join(ROOT, 'src/service-worker.js'), 'utf8');
  const m = sw.match(/const CORE=(\[[^\]]+\]);/);
  assert.ok(m, 'const CORE= must exist in src/service-worker.js');
  const coreArr = JSON.parse(m[1]);
  assert.equal(new Set(coreArr).size, coreArr.length, 'No duplicates allowed in SW CORE');
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(x => x[1].split('?')[0]).filter(s => !/^https?:\/\//.test(s));
  const missing = srcs.filter(s => !coreArr.includes(s));
  assert.deepEqual(missing, [], 'Every local script in index.html must be in SW CORE');
});

test('v1600: 10 canonical strategies and 8 neural modules registered', () => {
  assert.equal(MV.ESTRATEGIAS_META.length, 10);
  assert.equal(MV.MODULOS_NEURAIS.length, 8);
  const ids = MV.ESTRATEGIAS_META.map(e => e.id);
  for (const id of [
    'tchacabum', 'pisani', 'minervini_sepa', 'oneil_canslim',
    'pring_kst', 'pocket_pivot', 'bollinger_squeeze', 'weinstein_stage',
    'darvas_box', 'larry_williams'
  ]) {
    assert.ok(ids.includes(id), `Missing canonical strategy ${id}`);
  }
});

test('v1600: detectarPriceAction detects Pin Bar Buy/Sell and Engulfing Buy/Sell', () => {
  const base = Array.from({ length: 12 }, (_, i) => [i, 100, 102, 98, 100, 1000]);

  // Pin bar de fundo (pavio inferior longo, fecha perto da máxima)
  const pinBuy = MV.detectarPriceAction([...base, [12, 99.5, 100.2, 94.0, 99.9, 1500]]);
  assert.equal(pinBuy.pinBarCompra, true);
  assert.ok(pinBuy.compra.includes('Pin Bar fundo'));

  // Pin bar de topo (pavio superior longo, fecha perto da mínima)
  const pinSell = MV.detectarPriceAction([...base, [12, 100.5, 106.0, 99.8, 100.1, 1500]]);
  assert.equal(pinSell.pinBarVenda, true);
  assert.ok(pinSell.venda.includes('Pin Bar topo'));

  // Engolfo de alta
  const engBuy = MV.detectarPriceAction([...base, [12, 101, 101.2, 98.5, 99, 1000], [13, 98.8, 102.5, 98.6, 102.0, 1800]]);
  assert.equal(engBuy.engolfoAlta, true);

  // Engolfo de baixa
  const engSell = MV.detectarPriceAction([...base, [12, 99, 101.5, 98.8, 101, 1000], [13, 101.2, 101.4, 97.5, 98.0, 1800]]);
  assert.equal(engSell.engolfoBaixa, true);
});

test('v1600: avaliarAntiFomo flags stretched +2sigma buy and -2sigma sell', () => {
  const flat = Array.from({ length: 20 }, (_, i) => [i, 100, 101, 99, 100 + (i % 2 === 0 ? 0.5 : -0.5), 1000]);
  const esticadoAlta = MV.avaliarAntiFomo([...flat, [20, 100, 115, 100, 114, 3000]], 'buy');
  assert.equal(esticadoAlta.esticado, true);
  assert.equal(esticadoAlta.direcaoEsticado, 'alta');

  const esticadoBaixa = MV.avaliarAntiFomo([...flat, [20, 100, 100, 85, 86, 3000]], 'sell');
  assert.equal(esticadoBaixa.esticado, true);
  assert.equal(esticadoBaixa.direcaoEsticado, 'baixa');

  const normal = MV.avaliarAntiFomo([...flat, [20, 100, 101, 99.5, 100.3, 1000]], 'buy');
  assert.equal(normal.esticado, false);
});

test('v1600: avaliarHierarquiaAlvos enforces 3 targets with 1D vs 1 target counter-1D', () => {
  const sigBuy = {
    price: 30,
    plan: { entry: 30, stop: 28, target1: 33, target2a: 36, target3: 39 }
  };
  const favor = MV.avaliarHierarquiaAlvos(sigBuy, 'buy', 'alta');
  assert.equal(favor.aFavor1D, true);
  assert.equal(favor.modoAlvo, '3_ALVOS');
  assert.equal(favor.alvos.length, 3);

  const contra = MV.avaliarHierarquiaAlvos(sigBuy, 'buy', 'baixa');
  assert.equal(contra.aFavor1D, false);
  assert.equal(contra.modoAlvo, '1_ALVO_REPIQUE');
  assert.equal(contra.alvos.length, 1);
  assert.equal(contra.alvos[0].tag, 'T1');
});

test('v1600: classificarOportunidade handles Buy, Sell, Conflict, and 6-item checklist', () => {
  const rowBuy = {
    ticker: 'PETR4', market: 'BR', price: 38,
    buy: { valid: true, score: 8.5, obv: true, stage: 'confirmado', plan: { entry: 38, stop: 36, target1: 42, target2a: 45, rr: 2.0 }, flags: ['acima da mm200'] },
    sell: { valid: false, score: 1.0 },
    manualV16: { painel: [{ estrategiaId: 'pisani', direcao: 'COMPRA', estado: 'ACIONADO' }, { estrategiaId: 'tchacabum', direcao: 'COMPRA', estado: 'ACIONADO' }] }
  };
  const opBuy = MV.classificarOportunidade(rowBuy, null, '1d');
  assert.equal(opBuy.dir, 'buy');
  assert.equal(opBuy.conflito, false);
  assert.equal(opBuy.confirmado, true);
  assert.equal(opBuy.letra, 'A+');
  assert.equal(MV.montarChecklistPiloto(opBuy).length, 6);

  const rowSell = {
    ticker: 'MGLU3', market: 'BR', price: 10,
    buy: { valid: false, score: 1.2 },
    sell: { valid: true, score: 8.2, obv: true, stage: 'confirmado', plan: { entry: 10, stop: 11, target1: 8, target2a: 6.5, rr: 2.0 }, flags: ['abaixo da mm200'] },
    manualV16: { painel: [{ estrategiaId: 'weinstein_stage', direcao: 'VENDA', estado: 'ACIONADO' }] }
  };
  const opSell = MV.classificarOportunidade(rowSell, null, '1d');
  assert.equal(opSell.dir, 'sell');
  assert.equal(opSell.conflito, false);
  assert.equal(opSell.confirmado, true);

  const rowConf = {
    ticker: 'VALE3', market: 'BR', price: 60,
    buy: { valid: true, score: 6.5, plan: { entry: 60, stop: 58, target1: 64 } },
    sell: { valid: true, score: 6.3, plan: { entry: 60, stop: 62, target1: 56 } }
  };
  const opConf = MV.classificarOportunidade(rowConf, null, '1d');
  assert.equal(opConf.conflito, true);
  assert.equal(opConf.confirmado, false);
});

test('v1600: despacharConfirmados forwards both Buy and Sell confirmed signals, skips conflicts', () => {
  const saved = [];
  global.DiarioResearchTeses = {
    guardarSinaisTecnico(rows) { saved.push(...rows); return { salvos: rows.length }; }
  };
  MV.state._despachados.clear();

  const ops = [
    { key: 'ITUB4|buy', ticker: 'ITUB4', dir: 'buy', letra: 'A+', pontos: 92, confirmado: true, conflito: false, antiFomo: { esticado: false }, rowRef: { ticker: 'ITUB4' } },
    { key: 'BHIA3|sell', ticker: 'BHIA3', dir: 'sell', letra: 'A', pontos: 80, confirmado: true, conflito: false, antiFomo: { esticado: false }, rowRef: { ticker: 'BHIA3' } },
    { key: 'VALE3|buy', ticker: 'VALE3', dir: 'buy', letra: 'C', pontos: 45, confirmado: false, conflito: true, antiFomo: { esticado: false }, rowRef: { ticker: 'VALE3' } },
    { key: 'NVDA|buy', ticker: 'NVDA', dir: 'buy', letra: 'A', pontos: 72, confirmado: false, conflito: false, antiFomo: { esticado: true }, rowRef: { ticker: 'NVDA' } }
  ];

  // Run via window-like fallback (when global.DiarioResearchTeses isn't captured at require time, check module behavior)
  const r = MV.despacharConfirmados(ops, { tf: '1d' });
  assert.equal(r.enviados, 2);
  assert.equal(r.totalConfirmados, 2);
  assert.equal(MV.state._despachados.has('ITUB4|buy'), true);
  assert.equal(MV.state._despachados.has('BHIA3|sell'), true);
  assert.equal(MV.state._despachados.has('VALE3|buy'), false);
  assert.equal(MV.state._despachados.has('NVDA|buy'), false);
  delete global.DiarioResearchTeses;
});
