const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const eng = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));

test('B1: buildCanonicalSignal retorna contrato completo de sinal canônico', () => {
  const mockSide = {
    valid: true, dir: 1, score: 8.2, stage: 'confirmado', barCount: 300, timestamp: 1700000000000, closedValidated: true,
    candleMode: 'fechado_referencia',
    metrics: { obvConfirmed: true, obvSignal: 'OBV ROMPIDO (MACRO)', mtf: true, rs: 88, rvol: 1.55 },
    pisani: { breakout: true, pullback: true, away: false, pullbackVariante: 'pisani_toque_mm20_8barras' },
    fib: { zone: true, cluster: false, exhausted: false },
    turn: { armed: true, confirmed: true, cisd: true },
    minervini: { score: 8 },
    vcp: true,
    structure: { dow: { primaryTrend: 'alta' } },
    plan: { entry: 40, stop: 37, target1: 44, target2a: 46, target2: 49, targetFinal: 52, rr: 2.0 },
  };
  const sig = eng.buildCanonicalSignal('pisani', { ticker: 'WEGE3', market: 'BR', tf: '1d', buy: mockSide, sell: { valid: false } }, { dir: 'buy' });
  for (const k of ['id', 'nome', 'versao', 'ativo', 'mercado', 'timeframe', 'direcao', 'contexto', 'setup', 'gatilho', 'entrada', 'stop', 'alvos', 'rr', 'evidencias', 'dadosUsados', 'calculadoEm', 'status', 'motivoInvalidacao', 'motivoIndisponibilidade']) {
    assert.ok(k in sig, `campo obrigatório ausente: ${k}`);
  }
  assert.equal(sig.id, 'pisani');
  assert.equal(sig.ativo, 'WEGE3');
  assert.equal(sig.direcao, 'compra');
  assert.equal(sig.status, 'confirmado');
  assert.equal(sig.entrada, 40);
  assert.equal(sig.stop, 37);
  assert.deepEqual(sig.alvos, [44, 46, 49, 52]);
  assert.ok(sig.evidencias.length >= 3);

  const indisp = eng.buildCanonicalSignal('minervini', { ticker: 'TEST3', buy: { valid: false } }, { dir: 'buy' });
  assert.equal(indisp.status, 'indisponivel');
  assert.ok(indisp.motivoIndisponibilidade);
});

test('B2: Trend Template 8/8 unificado entre tecnico-engine.js e scTrendTemplate (02-estado-e-persistencia.js)', () => {
  const closes = Array.from({ length: 300 }, (_, i) => 10 + i * 0.15 + Math.sin(i / 8) * 0.4);
  const can = eng.trendTemplate(closes, 1, 82, true, { rsScope: 'watchlist_usuario_ibd_40_20_20_20' });
  assert.equal(can.score, 8);
  assert.equal(can.checks7.length, 7);
  assert.ok(can.checks7.every(Boolean));
  assert.equal(can.priceMode, 'closes_apenas');

  const coreSrc = fs.readFileSync(path.join(ROOT, 'src/domains/core/02-estado-e-persistencia.js'), 'utf8');
  const start = coreSrc.indexOf('function scCalcular(');
  const end = coreSrc.indexOf('async function scFetch(');
  const snippet = coreSrc.slice(start, end);
  const ctx = vm.runInNewContext(snippet + '\n({scCalcular,scTrendTemplate})', {
    Math, Number, Set, String, Array, window: { DiarioTecnicoEngine: eng },
  });
  const res = ctx.scCalcular('WEGE3', closes, false, { intradayLastBar: false });
  assert.equal(res.tt.source, 'DiarioTecnicoEngine.trendTemplate');
  assert.deepEqual(res.tt.c, can.checks7);
  assert.equal(res.tt.rsScope, 'watchlist_usuario_ibd_40_20_20_20');
});

test('B3: Pisani e Fibonaccing alinhados entre Técnico, Walk-Forward e strategyIdOf', () => {
  // Pisani sem pullback NÃO pode ser confirmado (alinha Scanner com Walk-Forward)
  const pisaniSemPb = {
    valid: true, dir: 1,
    pisani: { breakout: true, pullback: false },
    metrics: { obvConfirmed: true },
  };
  const evPisaniSemPb = eng.evaluateStrategySignal('pisani', pisaniSemPb, { dir: 'buy' });
  assert.equal(evPisaniSemPb.matched, false);
  assert.equal(evPisaniSemPb.status, 'armado');

  const pisaniComPb = {
    valid: true, dir: 1,
    pisani: { breakout: true, pullback: true },
    metrics: { obvConfirmed: true },
  };
  const evPisaniComPb = eng.evaluateStrategySignal('pisani', pisaniComPb, { dir: 'buy' });
  assert.equal(evPisaniComPb.matched, true);
  assert.equal(evPisaniComPb.status, 'confirmado');

  // Fibonaccing apenas armado (sem CISD confirmado) NÃO pode ser confirmado
  const fiboArmado = {
    valid: true, dir: 1,
    fib: { zone: true, cluster: false },
    turn: { armed: true, confirmed: false, cisd: false },
  };
  assert.equal(eng.evaluateStrategySignal('fibo', fiboArmado, { dir: 'buy' }).matched, false);
  assert.equal(eng.evaluateStrategySignal('fibo', fiboArmado, { dir: 'buy' }).status, 'armado');

  const fiboConfirmado = {
    valid: true, dir: 1,
    fib: { zone: true, cluster: false },
    turn: { armed: true, confirmed: true, cisd: true },
  };
  assert.equal(eng.evaluateStrategySignal('fibo', fiboConfirmado, { dir: 'buy' }).matched, true);
  assert.equal(eng.evaluateStrategySignal('fibonaccing', fiboConfirmado, { dir: 'buy' }).matched, true);

  // Confirmar delegação no código-fonte de tecnico-ui.js e research-teses-quant.js
  const uiSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  const rtqSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(uiSrc, /evalCanon\('pisani',x/);
  assert.match(uiSrc, /evalCanon\('fibo',x/);
  assert.match(rtqSrc, /DiarioTecnicoEngine\?\.evaluateStrategySignal/);
});

test('B4/B5: Variantes legítimas de Pullback MM20 e Cruzamento de Médias explicitamente rotuladas', () => {
  const lab = require(path.join(ROOT, 'src/analysis/laboratorio-estrategias.js'));
  const mm920 = lab.ESTRATEGIAS.find((e) => e.id === 'mm920');
  const mm50200 = lab.ESTRATEGIAS.find((e) => e.id === 'mm50200');
  assert.equal(mm920.variante, 'bt_sma9x20');
  assert.equal(mm50200.variante, 'bt_sma50x200');

  const instSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/institutional-v781.js'), 'utf8');
  assert.match(instSrc, /variante:'lemos_ema9x21_inclinacao'/);

  const rtqSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(rtqSrc, /variante:'swing_estruturado_mm20'/);
});

test('B6: score_quant_us unificado com enriquecerSEC e ehBanco delega a SI.financialSubtype', () => {
  const anSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/analises.js'), 'utf8');
  const apSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/analises-plus.js'), 'utf8');
  const rtqSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.match(anSrc, /w\.DiarioScreeners=\{[^}]*enriquecerSEC/);
  assert.match(apSrc, /w\.DiarioScreeners\?\.enriquecerSEC/);
  assert.match(apSrc, /bancos:\{[^}]*ehBancoPerfilV1425/);
  assert.match(rtqSrc, /const ehBanco=r=>\{if\(root\.DiarioScreenersInteligencia\?\.financialSubtype\)/);
});
