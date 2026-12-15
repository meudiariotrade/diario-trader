'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadEngines() {
  const sandbox = {
    window: {},
    globalThis: {},
    console,
    Math,
    Date,
    Number,
    Array,
    Object,
    Map,
    Set,
    JSON,
    isFinite,
    isNaN,
    parseFloat,
    parseInt
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-engine.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/analysis/institutional-v781.js'), 'utf8'), sandbox);
  return {
    ENG: sandbox.DiarioTecnicoEngine,
    INST: sandbox.DiarioInstitutionalStrategies
  };
}

function makeBars(n, fn) {
  const start = Date.UTC(2025, 0, 2);
  const out = [];
  for (let i = 0; i < n; i++) {
    const b = fn(i);
    out.push({
      t: start + i * 86400000,
      o: b.o,
      h: b.h,
      l: b.l,
      c: b.c,
      v: b.v
    });
  }
  return out;
}

const { ENG, INST } = loadEngines();

// 1) Teoria de Dow (Manual §9): volumeConfirmaTendencia + notaIntermercados
test('Dow (Manual §9): confirma tendência com volume maior nos candles a favor e sinaliza ausência quando inverso', () => {
  const upStrongVol = makeBars(260, (i) => {
    const base = 100 + i * 0.4 + Math.sin(i / 6) * 3;
    const isUp = i % 3 !== 0;
    const o = isUp ? base - 0.6 : base + 0.6;
    const c = isUp ? base + 0.8 : base - 0.5;
    return { o, h: Math.max(o, c) + 0.5, l: Math.min(o, c) - 0.5, c, v: isUp ? 300000 : 100000 };
  });
  const resStrong = ENG.examine(upStrongVol);
  assert.equal(resStrong.buy.structure.dow.volumeConfirmaTendencia, true);
  assert.match(resStrong.buy.structure.dow.notaIntermercados, /intermercados|índices/i);

  const upWeakVol = makeBars(260, (i) => {
    const base = 100 + i * 0.4 + Math.sin(i / 6) * 3;
    const isUp = i % 3 !== 0;
    const o = isUp ? base - 0.6 : base + 0.6;
    const c = isUp ? base + 0.8 : base - 0.5;
    return { o, h: Math.max(o, c) + 0.5, l: Math.min(o, c) - 0.5, c, v: isUp ? 90000 : 320000 };
  });
  const resWeak = ENG.examine(upWeakVol);
  assert.equal(resWeak.buy.structure.dow.volumeConfirmaTendencia, false);
});

// 2) Ondas de Elliott (Manual §10): grau da onda + diretrizes de Fibonacci
test('Elliott (Manual §10): expõe grau da onda e diretrizes de Fibonacci (retracaoOnda2Pct e extensaoOnda3)', () => {
  // Cria série com oscilações claras suficientes para 6 pivôs alternados
  const pts = [
    100, 102, 105, 108, 112, 116, 120, 124, 128, 130, // onda 1
    127, 124, 121, 118, 116, 115,                     // onda 2 (~50% de retração)
    118, 122, 127, 132, 138, 144, 150, 156, 162, 165, // onda 3 (~1.67x onda 1)
    161, 157, 153, 150, 148, 146,                     // onda 4 (acima da onda 1=130)
    150, 155, 160, 166, 172, 178, 182, 185,           // onda 5
    182, 179, 177
  ];
  const bars = makeBars(220, (i) => {
    const p = i < 177 ? 90 + i * 0.05 : pts[i - 177];
    return { o: p - 0.5, h: p + 1.0, l: p - 1.0, c: p, v: 200000 };
  });
  const ex = ENG.examine(bars);
  const el = ex.buy.elliott;
  assert.ok(el && typeof el === 'object');
  if (el.ondas && el.ondas.length === 6) {
    assert.ok(['primario', 'intermediario', 'curto'].includes(el.grau));
    assert.ok(el.diretrizes && typeof el.diretrizes.nota === 'string');
    assert.equal(typeof el.diretrizes.retracaoOnda2Pct, 'number');
    assert.equal(typeof el.diretrizes.extensaoOnda3, 'number');
  } else {
    assert.equal(el.grau, null);
    assert.equal(el.diretrizes, null);
  }
});

// 3) Bandas de Bollinger (Manual §11): %B, BandWidth, percentil, squeezeClassic, breakoutDir, walkingTheBands
test('Bollinger (Manual §11): calcula %B, BandWidth, bandWidthPct, squeezeClassic, breakoutDir e walkingTheBands', () => {
  // 140 barras com volatilidade alta no início e forte compressão nas últimas 25 barras (Squeeze clássico)
  const squeezeBars = makeBars(150, (i) => {
    const amp = i < 120 ? 10 : 0.4;
    const c = 100 + Math.sin(i * 0.7) * amp;
    return { o: c - 0.2, h: c + amp * 0.3 + 0.2, l: c - amp * 0.3 - 0.2, c, v: 200000 };
  });
  const resSq = ENG.examine(squeezeBars);
  const bbSq = resSq.buy.bollinger;
  assert.equal(typeof bbSq.middle, 'number');
  assert.equal(typeof bbSq.upper, 'number');
  assert.equal(typeof bbSq.lower, 'number');
  assert.equal(typeof bbSq.percentB, 'number');
  assert.equal(typeof bbSq.bandWidth, 'number');
  assert.equal(typeof bbSq.bandWidthPct, 'number');
  assert.equal(bbSq.squeezeClassic, true);
  assert.equal(bbSq.squeeze, true);

  // Walking the Bands na alta: aceleração forte nos últimos 6 pregões acima do quintil superior
  const walkBars = makeBars(150, (i) => {
    const c = i < 142 ? 100 + Math.sin(i * 0.4) * 1.5 : 102 + (i - 142) * 3.5;
    return { o: c - 0.5, h: c + 0.6, l: c - 0.6, c, v: 350000 };
  });
  const resWalk = ENG.examine(walkBars);
  const bbWalk = resWalk.buy.bollinger;
  assert.equal(bbWalk.walkingTheBands, 'alta');
  assert.ok(bbWalk.percentB > 0.8);
  assert.equal(bbWalk.breakoutDir, 'alta');
});

// 4) Minervini / VCP + SEPA (Manual §31 + v1.6 §1): estendidoAcimaPivo bloqueia SEPA + adaptacoesApp
test('Minervini / SEPA (Manual §31): trava ativo estendido (>5% acima do pivô) e documenta adaptacoesApp', () => {
  const bars = makeBars(260, (i) => {
    const c = 50 + i * 0.3;
    return { o: c - 0.3, h: c + 0.5, l: c - 0.5, c, v: 200000 };
  });
  const outOk = INST.evaluate(bars, 1, {
    minervini: { score: 8 },
    vcpDetail: { confirmed: true, squat: false, pivot: 125, stop: 120, riskPct: 4.0, distPivoPct: 2.0, estendidoAcimaPivo: false },
    fundamentals: { eps_growth_yoy_q: 35, eps_acceleration: 10, revenue_growth_yoy_q: 25, roe: 22 }
  });
  assert.equal(outOk.sepa.checks.naoEstendido, true);
  assert.equal(outOk.sepa.armed, true);
  assert.match(outOk.sepa.adaptacoesApp, /3 blocos de 20|RS proxy/i);

  const outExtended = INST.evaluate(bars, 1, {
    minervini: { score: 8 },
    vcpDetail: { confirmed: true, squat: false, pivot: 110, stop: 105, riskPct: 4.5, distPivoPct: 16.0, estendidoAcimaPivo: true },
    fundamentals: { eps_growth_yoy_q: 35, eps_acceleration: 10, revenue_growth_yoy_q: 25, roe: 22 }
  });
  assert.equal(outExtended.sepa.checks.naoEstendido, false);
  assert.equal(outExtended.sepa.armed, false);
  assert.equal(outExtended.sepa.confirmed, false);
});

// 5) Bases O'Neil (Manual §32.1): zona de compra até +5% vs estendidoAcimaPivo
test('O\'Neil Bases (Manual §32.1): flatBase diferencia zona de compra <=5% de ativo estendido >5%', () => {
  const buildFlat = (lastClose) => makeBars(110, (i) => {
    if (i < 84) {
      const c = 60 + i * 0.55; // rally prévio >= 20%
      return { o: c - 0.3, h: c + 0.5, l: c - 0.5, c, v: 250000 };
    }
    if (i < 109) {
      // Base plana de 25 barras entre 100 e 108 (profundidade ~7.4%) com secagem de volume nas últimas 5
      const c = 104 + Math.sin(i) * 2;
      const v = i >= 104 ? 110000 : 240000;
      return { o: c - 0.4, h: 108, l: 100, c, v };
    }
    return { o: 107.5, h: lastClose + 0.5, l: 107.0, c: lastClose, v: 450000 };
  });

  const inZone = INST.evaluate(buildFlat(110), 1); // ~1.8% acima do pivô 108.01
  assert.equal(inZone.flatBase.armed, true);
  assert.equal(inZone.flatBase.dentroZonaCompra5Pct, true);
  assert.equal(inZone.flatBase.estendidoAcimaPivo, false);

  const extended = INST.evaluate(buildFlat(118), 1); // ~9.2% acima do pivô
  assert.equal(extended.flatBase.dentroZonaCompra5Pct, false);
  assert.equal(extended.flatBase.estendidoAcimaPivo, true);
});

// 6) Pocket Pivot Morales & Kacher (Manual Anexo §2): fechamento forte + não estendido + checks + independente de OBV
test('Pocket Pivot (Manual Anexo §2): aprova candle forte próximo à média e rejeita candle fraco ou estendido', () => {
  const makePP = (lastBar) => makeBars(80, (i) => {
    if (i < 69) {
      const c = 80 + i * 0.3;
      return { o: c - 0.2, h: c + 0.4, l: c - 0.4, c, v: 150000 };
    }
    if (i < 79) {
      // Alterna dias de queda com volume até 200k ao redor de 100.5
      const down = i % 2 === 0;
      const c = down ? 100.2 : 100.8;
      return { o: down ? 100.9 : 100.1, h: 101.2, l: 99.8, c, v: down ? 200000 : 140000 };
    }
    return lastBar;
  });

  // Válido: fecha no terço superior, perto da EMA10/21 (~100.5), volume 320k > 200k
  const validPP = INST.evaluate(makePP({ o: 100.4, h: 102.6, l: 100.2, c: 102.4, v: 320000 }), 1);
  assert.equal(validPP.pocketPivot.armed, true);
  assert.equal(validPP.pocketPivot.janelaComparacao, 10);
  assert.equal(validPP.pocketPivot.checks.fechamentoForte, true);
  assert.equal(validPP.pocketPivot.checks.naoEstendido, true);
  assert.match(validPP.pocketPivot.notaMetodologica, /OBV/i);

  // Rejeitado por fechamento fraco (pavio superior enorme, fecha na metade inferior)
  const weakClose = INST.evaluate(makePP({ o: 100.4, h: 105.0, l: 100.2, c: 101.5, v: 320000 }), 1);
  assert.equal(weakClose.pocketPivot.checks.fechamentoForte, false);
  assert.equal(weakClose.pocketPivot.armed, false);

  // Rejeitado por estendido (>5% acima da EMA10 e EMA21)
  const extendedPP = INST.evaluate(makePP({ o: 101.0, h: 112.0, l: 100.8, c: 111.5, v: 320000 }), 1);
  assert.equal(extendedPP.pocketPivot.checks.naoEstendido, false);
  assert.equal(extendedPP.pocketPivot.armed, false);
});

// 7) Pring KST (Manual Anexo §1): acimaZero, inclinacao, kstPuroArmed separado de macdConfirmado
test('Pring KST (Manual Anexo §1): expõe acimaZero, inclinacao e separa kstPuroArmed de macdConfirmado', () => {
  const bars = makeBars(140, (i) => {
    // Queda até barra 95, depois reversão forte para cima
    const c = i < 95 ? 120 - i * 0.35 : 86.75 + (i - 95) * 1.1;
    return { o: c - 0.3, h: c + 0.5, l: c - 0.5, c, v: 200000 };
  });
  const res = INST.evaluate(bars, 1, { kstHorizonte: 'diario' });
  assert.equal(res.pring.horizonte, 'diario');
  assert.equal(typeof res.pring.acimaZero, 'boolean');
  assert.ok(['alta', 'baixa', 'neutra'].includes(res.pring.inclinacao));
  assert.equal(typeof res.pring.kstPuroArmed, 'boolean');
  assert.equal(typeof res.pring.macdConfirmado, 'boolean');
  assert.match(res.pring.notaMetodologica, /KST puro|MACD/i);
});

// 8) Mário Pisani (Manual §30): contextoMM20x200, estendido e qualidadeRompimento
test('Pisani (Manual §30): expõe contextoMM20x200, estendido e qualidadeRompimento preservando campos legados', () => {
  const upBars = makeBars(240, (i) => {
    const c = 80 + i * 0.25;
    return { o: c - 0.2, h: c + 0.5, l: c - 0.5, c, v: 200000 };
  });
  const res = ENG.examine(upBars);
  const pi = res.buy.pisani;
  assert.equal(pi.contextoMM20x200, true);
  assert.equal(typeof pi.estendido, 'boolean');
  assert.equal(pi.estendido, pi.away);
  assert.ok(['saudavel', 'estendido', 'sem_contexto'].includes(pi.qualidadeRompimento));
  assert.equal(pi.pullbackVariante, 'pisani_toque_mm20_8barras');
});
