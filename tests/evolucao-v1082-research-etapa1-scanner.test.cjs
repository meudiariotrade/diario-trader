const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const engine = require('../src/analysis/tecnico-engine.js');

function makeCandles(n, fn) {
  const baseTs = Date.UTC(2025, 0, 2) / 1000;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = fn(i);
    const o = p.o ?? p.c * 0.995;
    const h = p.h ?? Math.max(o, p.c) * 1.01;
    const l = p.l ?? Math.min(o, p.c) * 0.99;
    out.push([baseTs + i * 86400, o, h, l, p.c, p.v ?? 1500000]);
  }
  return out;
}

test('v1082 Etapa 1: motor quantitativo retorna radars, stage, scoreDetail com penalidades e sparkline real', () => {
  const candles = makeCandles(280, (i) => {
    const base = 20 + i * 0.08 + Math.sin(i / 6) * 0.9;
    return { c: base, v: i > 270 ? 2800000 : 1200000 };
  });
  const res = engine.examine(candles, { tf: '1d', market: 'BR', rs: 86 });
  assert.equal(res.buy.valid, true);
  assert.ok(res.buy.radars && typeof res.buy.radars === 'object');
  for (const k of ['obvAntecipador', 'fiboEstrutural', 'preRompimento', 'pullback', 'acumulacao', 'distribuicao', 'divergencia', 'lideranca', 'exaustao', 'falsoRompimento']) {
    assert.equal(typeof res.buy.radars[k], 'boolean', 'radar ' + k + ' deve ser booleano');
  }
  assert.equal(res.buy.radars.lideranca, true, 'RS 86 em tendência de alta deve ativar radar de liderança');
  assert.ok(['confirmado', 'pre_rompimento', 'pullback', 'em_formacao', 'exaustao', 'invalidado'].includes(res.buy.stage));
  assert.ok(res.buy.scoreDetail && typeof res.buy.scoreDetail.adjustedScore === 'number');
  assert.ok(Array.isArray(res.buy.scoreDetail.penalties));
  assert.ok(Array.isArray(res.buy.sparkline) && res.buy.sparkline.length === 30);
});

test('v1082 Etapa 1: walkForward calcula Profit Factor e Max Drawdown (R) sem look-ahead', () => {
  const candles = makeCandles(460, (i) => {
    const wave = Math.sin(i / 11) * 2.4 + (i % 19 === 0 ? 1.5 : 0);
    return { c: 30 + i * 0.04 + wave, v: 2000000 + (i % 7) * 250000 };
  });
  const bt = engine.walkForward(candles, { tf: '1d', market: 'BR', adjustedVerified: false });
  assert.ok(bt.setups && bt.setups.pisani);
  for (const key of ['pisani', 'minervini', 'fibonaccing', 'elliott']) {
    assert.ok('profitFactor' in bt.setups[key], key + ' deve expor profitFactor');
    assert.ok('maxDrawdownR' in bt.setups[key], key + ' deve expor maxDrawdownR');
  }
});

test('v1082 Etapa 1: tecnico-ui diferencia elegíveis, filtrados, analisados, pendentes e indisponíveis + cards mobile + filtros agrupados', () => {
  const ui = fs.readFileSync('src/analysis/tecnico-ui.js', 'utf8');
  const wk = fs.readFileSync('src/analysis/tecnico-worker.js', 'utf8');
  const css = fs.readFileSync('analises.css', 'utf8');

  assert.match(ui, /Elegíveis/);
  assert.match(ui, /Filtrados \(liquidez\)/);
  assert.match(ui, /Analisados/);
  assert.match(ui, /Pendentes/);
  assert.match(ui, /Indisponíveis/);
  assert.match(ui, /data-tech-scan-all/);
  assert.match(ui, /<optgroup label="Radares Quantitativos">/);
  assert.match(ui, /tech-cards-mobile/);
  assert.match(ui, /miniChartSvg/);
  assert.match(ui, /data-tech-watch/);
  assert.match(ui, /data-tech-alerta/);
  assert.match(ui, /dropLastForming:isMarketOpenNow\(m\)/);
  assert.match(ui, /const benchKeys=m==='br'\?\['BR'\]:\['US','CRYPTO'\]/);
  assert.doesNotMatch(ui, /class="tech-presets"/, 'Fila horizontal de 14 botões deve ter sido substituída por select agrupado');

  assert.match(wk, /\.slice\(0,650\)/);
  assert.match(wk, /dropLastForming:data\.dropLastForming===true/);

  assert.match(css, /\.tech-cards-mobile/);
  assert.match(css, /\.tech-opp-board/);
  assert.match(css, /\.tech-cov-box/);
});

test('v1082 Etapa 1: candidates contabiliza corretamente universo total, elegíveis e filtrados por liquidez', () => {
  const src = fs.readFileSync('src/analysis/tecnico-ui.js', 'utf8');
  const a = src.indexOf('const validTicker=');
  const b = src.indexOf('function barrasRecentes(', a);
  assert.ok(a >= 0 && b > a);
  const ctx = {
    basicBR: ['PETR4'],
    basicUS: ['AAPL'],
    pairs: ['BTCUSDT', 'ETHUSDT'],
    holdings: () => [],
  };
  vm.runInNewContext(src.slice(a, b), ctx);
  const s = { rows: [], next: 0, unavailable: [] };
  const snap = {
    universe_rows: [
      { ticker: 'PETR4', liquidez_diaria_brl: 500e6, score_quant_br: 78 },
      { ticker: 'VALE3', liquidez_diaria_brl: 400e6, score_quant_br: 74 },
      { ticker: 'ILQD3', liquidez_diaria_brl: 50e3, score_quant_br: 40 },
    ],
  };
  const list = ctx.candidates(s, 'br', snap);
  assert.equal(list.length, 2);
  assert.equal(s.coverage.totalUniverso, 3);
  assert.equal(s.coverage.elegiveis, 2);
  assert.equal(s.coverage.filtrados, 1);
  assert.equal(s.coverage.pendentes, 2);
});
