const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const sec = require(path.join(ROOT, 'scripts/sec-fundamentos.cjs'));
const eng = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));
const inst = require(path.join(ROOT, 'src/analysis/institutional-v781.js'));

function mkQ(start, end, filed, val, accn) {
  return { form: '10-Q', start, end, filed, val, accn };
}
function mkA(start, end, filed, val, accn) {
  return { form: '10-K', start, end, filed, val, accn };
}

test('C1/C4: sec-fundamentos.cjs extrai EPS trimestral (QoQ/YoY/aceleração), CAGR 3a e respeita point-in-time (sem look-ahead)', () => {
  const agora = Date.parse('2026-12-14T12:00:00Z');
  const facts = {
    'us-gaap': {
      EarningsPerShareDiluted: {
        units: {
          'USD/shares': [
            // Trimestres discretos (~90d)
            mkQ('2025-04-01', '2025-06-30', '2025-08-01', 1.00, '0000000001-25-000001'),
            mkQ('2025-07-01', '2025-09-30', '2025-11-01', 1.10, '0000000001-25-000002'),
            mkQ('2026-04-01', '2026-06-30', '2026-08-01', 1.20, '0000000001-26-000001'), // +20% YoY
            mkQ('2026-07-01', '2026-09-30', '2026-11-01', 1.54, '0000000001-26-000002'), // +40% YoY, +28.33% QoQ, aceleração +20 p.p.
            // Anuais (4 exercícios para CAGR 3a)
            mkA('2022-01-01', '2022-12-31', '2023-02-15', 2.00, '0000000001-23-000010'),
            mkA('2023-01-01', '2023-12-31', '2024-02-15', 2.50, '0000000001-24-000010'),
            mkA('2024-01-01', '2024-12-31', '2025-02-15', 3.20, '0000000001-25-000010'),
            mkA('2025-01-01', '2025-12-31', '2026-02-15', 4.00, '0000000001-26-000010'),
          ],
        },
      },
      WeightedAverageNumberOfDilutedSharesOutstanding: {
        units: {
          shares: [
            { form: '10-Q', end: '2026-09-30', filed: '2026-11-01', val: 7450000000, accn: '0000000001-26-000002' },
          ],
        },
      },
    },
  };

  const q = sec.crescimentoTrimestral(facts, ['EarningsPerShareDiluted'], 'USD/shares', agora);
  assert.ok(q);
  assert.equal(q.yoy, 40);
  assert.ok(q.qoq > 28 && q.qoq < 29);
  assert.equal(q.acceleration, 20);

  // Point-in-time: se asOf = 2026-09-01, o 10-Q protocolado em 2026-11-01 NÃO pode entrar (sem look-ahead!)
  const qPit = sec.crescimentoTrimestral(facts, ['EarningsPerShareDiluted'], 'USD/shares', agora, { asOf: '2026-09-01' });
  assert.ok(qPit);
  assert.equal(qPit.periodo, '2026-06-30');
  assert.equal(qPit.yoy, 20);

  const serieA = sec.primeiro(facts, ['EarningsPerShareDiluted'], 'USD/shares');
  const c3 = sec.crescimentoAnual3Anos(serieA, 'USD/shares', agora);
  assert.ok(c3);
  assert.equal(c3.anosPositivos, 3);
  assert.ok(c3.valor > 25 && c3.valor < 27);

  const sh = sec.acoesDiluidas(facts, agora);
  assert.equal(sh.valor, 7450000000);
});

test('C2: CAN SLIM avalia 7 pilares (incluindo dias de distribuição, FTD, Up/Down vol e I indisponível) + Double Bottom (Base W)', () => {
  const n = 260;
  const candles = [];
  for (let i = 0; i < n; i++) {
    let base = 50 + i * 0.25;
    // Nos últimos 61 candles (índices 199..258), construir uma Base W (Double Bottom) clara:
    // topo esquerdo ~110, fundo 1 ~88 (profundidade 20%), pico central ~103 (metade superior), fundo 2 ~86.5 (undercut), último candle rompe 104 com volume
    if (i >= 199 && i <= 258) {
      const k = i - 199; // 0..59
      if (k < 10) base = 110 - k * 2.2;          // desce de 110 a 90
      else if (k < 18) base = 88 + (k - 10) * 1.5; // fundo 1 = 88, sobe
      else if (k < 32) base = 100 + Math.sin(((k - 18) / 14) * Math.PI) * 3; // pico central ~103
      else if (k < 46) base = 100 - (k - 32) * 1.0; // cai para fundo 2 = 86.5
      else base = 86.5 + (k - 46) * 1.25;        // recupera até ~101.5
    }
    if (i === 259) base = 105; // rompimento do pico central
    const vol = i === 259 ? 2600000 : 1000000;
    candles.push({ t: 1700000000 + i * 86400, o: base - 0.5, h: base + 0.8, l: base - 0.8, c: base, v: vol });
  }
  const bench = Array.from({ length: 220 }, (_, i) => ({
    t: 1700000000 + i * 86400,
    o: 100 + i * 0.1, h: 101 + i * 0.1, l: 99.5 + i * 0.1, c: 100.5 + i * 0.1, v: 5000000,
  }));
  const res = inst.analyze(candles, 1, {
    market: 'US', rs: 88, benchmark: bench,
    fundamentals: { eps_growth_yoy_q: 35, eps_growth_qoq: 18, eps_acceleration: 12, revenue_growth_yoy: 22, eps_growth_annual_3y: 28, roe: 24 },
  });
  assert.equal(res.valid, true);
  assert.equal(res.canSlim.pillars.C.status, 'aprovado');
  assert.equal(res.canSlim.pillars.A.status, 'aprovado');
  assert.equal(res.canSlim.pillars.L.status, 'aprovado');
  assert.equal(res.canSlim.pillars.I.status, 'indisponivel');
  assert.equal(res.canSlim.pillars.M.status, 'aprovado');
  assert.equal(res.canSlim.marketHealth.distributionDays, 0);
  assert.equal(res.doubleBottom.armed, true, 'Base W deve armar Double Bottom');
  assert.ok(res.doubleBottom.entry > res.doubleBottom.stop);
});

test('C3: VCP estrutural T1->T2->T3 + Squat + Minervini/SEPA híbrido independente do CAN SLIM', () => {
  const n = 260;
  const candles = [];
  for (let i = 0; i < n; i++) {
    let c = 40 + i * 0.25, amp = 1.5, vol = 1200000;
    if (i >= 204 && i < 226) { // T1: amplitude ~18%
      const k = i - 204;
      c = 100 - Math.sin((k / 22) * Math.PI) * 18;
      amp = 1.2; vol = 1500000;
    } else if (i >= 226 && i < 244) { // T2: amplitude ~10%
      const k = i - 226;
      c = 100 - Math.sin((k / 18) * Math.PI) * 10;
      amp = 0.8; vol = 1000000;
    } else if (i >= 244 && i < 259) { // T3: contração final apertada ~4% com volume seco
      const k = i - 244;
      c = 100 - Math.sin((k / 15) * Math.PI) * 4;
      amp = 0.4; vol = 550000;
    } else if (i === 259) {
      c = 101.2; amp = 0.6; vol = 1800000;
    }
    candles.push({ t: 1700000000 + i * 86400, o: c - amp * 0.3, h: c + amp, l: c - amp, c, v: vol });
  }
  const v = eng.vcpDetail(candles);
  assert.equal(v.progressive, true);
  assert.equal(v.tightFinal, true);
  assert.equal(v.volumeDryUp, true);
  assert.equal(v.confirmed, true);
  assert.ok(v.pivot > v.stop && v.riskPct <= 8);

  // Testar squat (falso rompimento fechando na metade inferior)
  const squatCandles = candles.slice(0, -1).concat([{ t: candles.at(-1).t, o: 101, h: v.pivot + 3, l: 98, c: 98.5, v: 2000000 }]);
  assert.equal(eng.vcpDetail(squatCandles).squat, true);

  // SEPA híbrido independente do CAN SLIM
  const tt = eng.trendTemplate(candles, 1, 90, true);
  const res = inst.analyze(candles, 1, {
    market: 'US', rs: 90, minervini: tt, vcpDetail: v,
    fundamentals: { eps_growth_yoy_q: 32, eps_acceleration: 10, revenue_growth_yoy: 24, roe: 26, roic: 21, margem_liquida: 18 },
  });
  assert.equal(res.sepa.checks.trendTemplate, true);
  assert.equal(res.sepa.checks.vcp, true);
  assert.equal(res.sepa.checks.epsGrowth, true);
  assert.equal(res.sepa.checks.revenueGrowth, true);
  assert.equal(res.sepa.checks.earningsSurprises, null, 'Surpresas ausentes devem ficar indisponíveis, nunca aprovadas');
  assert.ok(res.sepa.unavailable.includes('earningsSurprises'));
  assert.ok(res.sepa.unavailable.includes('guidanceRevisions'));

  // Verificar fichas na UI ativa Research > Técnico
  const uiSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.match(uiSrc, /data-sheet="canslim"/);
  assert.match(uiSrc, /data-sheet="sepa"/);
});
