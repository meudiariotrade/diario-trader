const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const eng = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));
const inst = require(path.join(ROOT, 'src/analysis/institutional-v781.js'));
const sec = require(path.join(ROOT, 'scripts/sec-fundamentos.cjs'));
const scr = require(path.join(ROOT, 'scripts/screeners-publicos-v897.cjs'));
const ql = require(path.join(ROOT, 'src/shared/quant-lab-v1363.js'));
const SI = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));

function loadRTQ(extraGlobals = {}) {
  const store = new Map();
  const sandbox = {
    window: null, globalThis: null, console, Math, Date, Number, String, Array, Object, Set, Map, JSON, RegExp, Error, Promise,
    parseFloat, parseInt, isFinite, isNaN, setTimeout, clearTimeout,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    DiarioQuantLab: ql,
    DiarioScreenersInteligencia: SI,
    DiarioTecnicoEngine: eng,
    ...extraGlobals,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const code = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'research-teses-quant.js' });
  return { api: sandbox.DiarioResearchTeses, store };
}

/* ==================== F1 / C1: Double Bottom (Base W) ==================== */
test('F1 (C1): Double Bottom exige ordem cronológica, repique e recuperação; rejeita queda linear, mínimas descendentes e crash', () => {
  // 1) Base W válida + rompimento confirmado
  const validW = [];
  for (let i = 0; i < 260; i++) {
    let c = 50 + i * 0.25;
    if (i >= 199 && i <= 258) {
      const k = i - 199; // 0..59
      if (k < 12) c = 110 - k * 1.8;                    // topo 110 -> fundo 1 ~88.4 (k=12)
      else if (k < 26) c = 88.4 + (k - 12) * 1.1;       // repique real até ~103.8 (k=26)
      else if (k < 42) c = 103.8 - (k - 26) * 1.05;     // 2ª queda até fundo 2 ~87.0 (k=42, leve undercut)
      else c = 87.0 + (k - 42) * 0.95;                  // recuperação até ~102.2
    }
    if (i === 259) c = 106; // rompe pico central
    validW.push({ t: 1700000000 + i * 86400, o: c - 0.4, h: c + 0.6, l: c - 0.6, c, v: i === 259 ? 2500000 : 1000000 });
  }
  const rValid = inst.analyze(validW, 1, { market: 'US' }).doubleBottom;
  assert.equal(rValid.armed, true);
  assert.equal(rValid.triggered, true);
  assert.ok(rValid.idx1 < rValid.idxMid && rValid.idxMid < rValid.idx2);
  assert.ok(rValid.entry > rValid.stop);

  // Rompimento não confirmado (sem volume e abaixo do pivô)
  const unconfW = validW.slice(0, -1).concat([{ t: validW.at(-1).t, o: 100, h: 101, l: 99, c: 100.5, v: 900000 }]);
  const rUnconf = inst.analyze(unconfW, 1, { market: 'US' }).doubleBottom;
  assert.equal(rUnconf.armed, true);
  assert.equal(rUnconf.triggered, false);

  // 2) Queda linear 100 -> 76 (o falso positivo provado na auditoria!)
  const linearDown = Array.from({ length: 220 }, (_, i) => {
    const c = i < 160 ? 100 : 100 - (i - 160) * 0.4;
    return { t: 1700000000 + i * 86400, o: c, h: c + 0.5, l: c - 0.5, c, v: 1000000 };
  });
  assert.equal(inst.analyze(linearDown, 1, { market: 'US' }).doubleBottom.armed, false, 'Queda linear 100->76 NÃO pode armar Base W');

  // 3) Mínimas descendentes sem repique relevante
  const descLows = Array.from({ length: 220 }, (_, i) => {
    const c = i < 160 ? 100 : 100 - (i - 160) * 0.35 + (i % 2 ? 0.5 : -0.5);
    return { t: 1700000000 + i * 86400, o: c, h: c + 0.4, l: c - 0.4, c, v: 1000000 };
  });
  assert.equal(inst.analyze(descLows, 1, { market: 'US' }).doubleBottom.armed, false);

  // 4) Dois fundos SEM recuperação posterior após low2
  const noRec = validW.map((b, i) => (i >= 241 && i <= 258 ? { ...b, o: 87.5, h: 88.0, l: 87.0, c: 87.2 } : b));
  assert.equal(inst.analyze(noRec, 1, { market: 'US' }).doubleBottom.armed, false, 'Sem recuperação após low2 não arma Base W');

  // 5) Segundo fundo muito abaixo do primeiro (crash: low2 = 72 vs low1 = 88)
  const crash2 = validW.map((b, i) => (i >= 235 && i <= 245 ? { ...b, o: 73, h: 74, l: 72, c: 73 } : b));
  assert.equal(inst.analyze(crash2, 1, { market: 'US' }).doubleBottom.armed, false, 'Crash no 2º fundo não é Base W');
});

/* ==================== F2 / C2: VCP / Squat ==================== */
test('F2 (C2): VCP com Squat NUNCA retorna confirmed: true (nem classic nem progressive) e Minervini rejeita', () => {
  // 1) VCP clássico + Squat (o bug provado na auditoria)
  const vcpClassicSquat = [];
  for (let i = 0; i < 65; i++) {
    let amp = 1.5, vol = 1000;
    if (i < 24) { amp = 10; vol = 3000; }
    else if (i < 44) { amp = 5; vol = 2000; }
    else if (i < 64) { amp = 2; vol = 1000; }
    vcpClassicSquat.push(i === 64
      ? { t: i, o: 102, h: 106, l: 100, c: 100.3, v: 500 } // rompe pivô (102) mas fecha na parte inferior (squat!)
      : { t: i, o: 100, h: 100 + amp, l: 100 - amp, c: 100, v: vol });
  }
  const vdSquat = eng.vcpDetail(vcpClassicSquat);
  assert.equal(vdSquat.classic, true);
  assert.equal(vdSquat.squat, true);
  assert.equal(vdSquat.confirmed, false, 'Squat DEVE bloquear confirmed mesmo com classic=true');
  assert.match(vdSquat.reason, /Squat/i);

  // evaluateStrategySignal('minervini') também rejeita
  const evMin = eng.evaluateStrategySignal('minervini', { valid: true, minervini: { score: 8 }, vcp: false, vcpDetail: vdSquat });
  assert.equal(evMin.matched, false);
  assert.equal(evMin.status, 'invalidado');

  // 2) VCP clássico válido (sem squat)
  const vcpClassicOk = vcpClassicSquat.slice(0, -1).concat([{ t: 64, o: 101.5, h: 105, l: 101, c: 104.8, v: 2200 }]);
  const vdOk = eng.vcpDetail(vcpClassicOk);
  assert.equal(vdOk.squat, false);
  assert.equal(vdOk.confirmed, true);

  // 3) VCP sem secagem de volume
  const noDry = vcpClassicOk.map((b, i) => ({ ...b, v: i < 24 ? 1000 : i < 44 ? 2000 : 3000 }));
  assert.equal(eng.vcpDetail(noDry).confirmed, false);

  // 4) VCP sem contração final apertada (amplitudes 40% -> 30% -> 22%)
  const wideFinal = Array.from({ length: 65 }, (_, i) => {
    const amp = i < 24 ? 20 : i < 44 ? 15 : 11;
    const vol = i < 24 ? 3000 : i < 44 ? 2000 : 1000;
    return { t: i, o: 100, h: 100 + amp, l: 100 - amp, c: 100, v: vol };
  });
  assert.equal(eng.vcpDetail(wideFinal).confirmed, false);
});

/* ==================== F3 / C3: Integração ponta a ponta SEC -> secEvidence -> avaliador ==================== */
test('F3 (C3): Fluxo real SEC -> secEvidence -> avaliador institucional entrega campos trimestrais/3a para EUA e marca BR indisponível', () => {
  const agora = Date.parse('2026-12-14T12:00:00Z');
  const facts = {
    'us-gaap': {
      EarningsPerShareDiluted: {
        units: {
          'USD/shares': [
            { form: '10-Q', start: '2025-04-01', end: '2025-06-30', filed: '2025-08-01', val: 1.00, accn: '0000000001-25-000001' },
            { form: '10-Q', start: '2025-07-01', end: '2025-09-30', filed: '2025-11-01', val: 1.10, accn: '0000000001-25-000002' },
            { form: '10-Q', start: '2026-04-01', end: '2026-06-30', filed: '2026-08-01', val: 1.25, accn: '0000000001-26-000001' },
            { form: '10-Q', start: '2026-07-01', end: '2026-09-30', filed: '2026-11-01', val: 1.54, accn: '0000000001-26-000002' },
            { form: '10-K', start: '2022-01-01', end: '2022-12-31', filed: '2023-02-15', val: 2.00, accn: '0000000001-23-000010' },
            { form: '10-K', start: '2023-01-01', end: '2023-12-31', filed: '2024-02-15', val: 2.60, accn: '0000000001-24-000010' },
            { form: '10-K', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-15', val: 3.30, accn: '0000000001-25-000010' },
            { form: '10-K', start: '2025-01-01', end: '2025-12-31', filed: '2026-02-15', val: 4.20, accn: '0000000001-26-000010' },
          ],
        },
      },
      Revenues: {
        units: {
          USD: [
            { form: '10-Q', start: '2025-07-01', end: '2025-09-30', filed: '2025-11-01', val: 50e9, accn: '0000000001-25-000002' },
            { form: '10-Q', start: '2026-04-01', end: '2026-06-30', filed: '2026-08-01', val: 58e9, accn: '0000000001-26-000001' },
            { form: '10-Q', start: '2026-07-01', end: '2026-09-30', filed: '2026-11-01', val: 62e9, accn: '0000000001-26-000002' },
          ],
        },
      },
    },
  };
  const epsQ = sec.crescimentoTrimestral(facts, ['EarningsPerShareDiluted'], 'USD/shares', agora);
  const revQ = sec.crescimentoTrimestral(facts, ['Revenues'], 'USD', agora);
  const eps3a = sec.crescimentoAnual3Anos(sec.primeiro(facts, ['EarningsPerShareDiluted'], 'USD/shares'), 'USD/shares', agora);
  const doc = {
    cik: '0000789019',
    eps_growth_qoq: epsQ.qoq,
    eps_growth_yoy_q: epsQ.yoy,
    eps_acceleration: epsQ.acceleration,
    eps_growth_annual_3y: eps3a.valor,
    eps_anos_positivos_3a: eps3a.anosPositivos,
    revenue_growth_qoq: revQ.qoq,
    revenue_growth_yoy_q: revQ.yoy,
    linhagem_indicadores: { eps_growth_qoq: epsQ.prova, eps_growth_annual_3y: eps3a.prova },
  };
  const usRow = { ticker: 'MSFT', roe: 34, roic: 27, margem_liquida: 36, avg_daily_volume_usd: 8e9 };
  const okMerge = scr.secEvidence(usRow, doc);
  assert.equal(okMerge, true);
  assert.equal(usRow.eps_growth_yoy_q, 40);
  assert.ok(usRow.eps_growth_annual_3y > 27);

  // Passar direto ao avaliador institucional (provando consumo real!)
  const candles = Array.from({ length: 260 }, (_, i) => ({
    t: 1700000000 + i * 86400, o: 100 + i * 0.2, h: 101 + i * 0.2, l: 99 + i * 0.2, c: 100.5 + i * 0.2, v: 1000000,
  }));
  const resUS = inst.analyze(candles, 1, { market: 'US', rs: 88, benchmark: candles, fundamentals: usRow });
  assert.equal(resUS.canSlim.pillars.C.status, 'aprovado');
  assert.equal(resUS.canSlim.pillars.A.status, 'aprovado');
  assert.equal(resUS.sepa.checks.epsGrowth, true);
  assert.equal(resUS.sepa.checks.epsAcceleration, true);
  assert.equal(resUS.sepa.checks.revenueGrowth, true);

  // BR sem EPS trimestral CVM -> indisponivel explícito (nunca inventado)
  const brRow = { ticker: 'WEGE3', roe: 32, roic: 28, margem_liquida: 18 };
  const resBR = inst.analyze(candles, 1, { market: 'BR', rs: 85, benchmark: candles, fundamentals: brRow });
  assert.equal(resBR.canSlim.pillars.C.status, 'indisponivel');
  assert.equal(resBR.canSlim.pillars.A.status, 'indisponivel');
  assert.equal(resBR.canSlim.pillars.I.status, 'indisponivel');
});

/* ==================== F4 / C4: CAN SLIM / Preset O'Neil ==================== */
test('F4 (C4): evaluateStrategySignal(oneil) exige base + pilares CAN SLIM e separa confirmado, armado (I N/D), invalidado e indisponível', () => {
  const mk = (allChecks, hasBase = true) => ({
    valid: true,
    institutional: {
      cupHandle: { armed: hasBase },
      flatBase: { armed: false },
      doubleBottom: { armed: false },
      canSlim: { allChecks, checks: allChecks },
    },
  });
  // 1) Todos aprovados + base válida -> confirmado
  assert.equal(eng.evaluateStrategySignal('oneil', mk({ C: true, A: true, N: true, S: true, L: true, I: true, M: true }), { dir: 'buy' }).status, 'confirmado');
  assert.equal(eng.evaluateStrategySignal('oneil', mk({ C: true, A: true, N: true, S: true, L: true, I: true, M: true }), { dir: 'buy' }).matched, true);
  // 2..5) C, A, L ou M reprovado -> invalidado
  for (const bad of ['C', 'A', 'L', 'M']) {
    const ch = { C: true, A: true, N: true, S: true, L: true, I: true, M: true, [bad]: false };
    const ev = eng.evaluateStrategySignal('oneil', mk(ch), { dir: 'buy' });
    assert.equal(ev.matched, false, `Pilar ${bad} reprovado deve impedir aprovação`);
    assert.equal(ev.status, 'invalidado');
  }
  // 6) I indisponível -> armado (parcialmente avaliado), NUNCA confirmado integralmente
  const evI = eng.evaluateStrategySignal('oneil', mk({ C: true, A: true, N: true, S: true, L: true, I: null, M: true }), { dir: 'buy' });
  assert.equal(evI.matched, false);
  assert.equal(evI.status, 'armado');
  // 7) Fundamentos aprovados sem base técnica -> em_formacao
  const evNoBase = eng.evaluateStrategySignal('oneil', mk({ C: true, A: true, N: true, S: true, L: true, I: true, M: true }, false), { dir: 'buy' });
  assert.equal(evNoBase.matched, false);
  assert.equal(evNoBase.status, 'em_formacao');
  // 8) Todos fundamentais indisponíveis -> indisponivel
  const evIndisp = eng.evaluateStrategySignal('oneil', mk({ C: null, A: null, N: true, S: true, L: true, I: null, M: true }), { dir: 'buy' });
  assert.equal(evIndisp.matched, false);
  assert.equal(evIndisp.status, 'indisponivel');
});

/* ==================== F5 / C5: strategyIdOf ==================== */
test('F5 (C5): strategyIdOf não remapeia pisani_rompimento para pisani e retorna null para estratégia desconhecida', () => {
  const { api } = loadRTQ();
  assert.equal(api.strategyIdOf({}, { valid: true, pisani: { breakout: true, pullback: true }, metrics: { obvConfirmed: true } }, 'buy'), 'pisani');
  assert.equal(api.strategyIdOf({}, { valid: true, pisani: { breakout: true, pullback: false }, metrics: { obvConfirmed: true } }, 'buy'), 'pisani_rompimento');
  assert.equal(api.strategyIdOf({}, { valid: true, fib: { zone: true }, turn: { confirmed: true, cisd: true } }, 'buy'), 'fibo');
  assert.equal(api.strategyIdOf({}, { valid: true, elliott: { valid: true }, metrics: { obvConfirmed: true } }, 'buy'), 'elliott');
  assert.equal(api.strategyIdOf({}, { valid: true, institutional: { lemos: { ema921: { armed: true } } } }, 'buy'), 'lemos');
  assert.equal(api.strategyIdOf({}, { valid: true, pisani: { breakout: false }, metrics: { obvConfirmed: false } }, 'buy'), null);
  assert.equal(api.strategyIdOf({}, null, 'buy'), null);
});

/* ==================== F6 & F7 (C6 & C7): Opções (baixa parity + filtros reais) ==================== */
test('F6/F7 (C6/C7): ramo baixa estimado recebe metadados completos e montarTravaProfit aplica filtros reais de IV/HV, volume, OI e inspeção manual', () => {
  const venc = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const { api } = loadRTQ({
    DiarioVolOpc: { hvAtual: (tk) => (tk === 'PETR4' ? 30 : null) },
  });
  // F6: Trava de Baixa estimada (sem grade Profit) preserva sinalSubjacente + ivVerificada + gregas + liquidezVerificada + margemB3
  const rowsBaixa = [{
    ticker: 'MGLU3', empresa: 'Magalu', setor: 'Varejo', preco_referencia: 10.0,
    liquidez_diaria_brl: 120e6, score_quant_br: 72, roe: 16, pl: 11, pvp: 1.2, dy: 4,
    mm200_dist_pct: -14, mom_6m: -18,
  }];
  const sigSell = { ticker: 'MGLU3', dir: 'sell', estagio: 'confirmado', nota: 7.8, gatilho: 9.8, stop: 10.6, alvo1: 8.2, rr: 2.0, confirmado: true, geradoEm: new Date().toISOString() };
  const opsB = api.syncRadarOpcoes(rowsBaixa, { precoVivo: { MGLU3: 10.0 }, sinaisTecnico: [sigSell] });
  const baixa = opsB.find((x) => x.ticker === 'MGLU3' && x.direcao === 'baixa');
  assert.ok(baixa, 'Deve montar Trava de Baixa estimada para MGLU3');
  assert.equal(baixa.sinalSubjacente.origem, 'tecnico_canonico');
  assert.equal(baixa.ivVerificada, false);
  assert.equal(baixa.liquidezVerificada, false);
  assert.equal(baixa.gregas, null);
  assert.ok(baixa.margemB3.includes('Risco máximo travado'));

  // F7: Testes de filtro IV/HV, volume, OI e inspeção manual
  const opgBase = {
    ativo: 'PETR4', spot: 38.0, updated_at: new Date().toISOString(),
    series: [
      { c: 'PETRA380', t: 'C', k: 38.0, v: venc, b: 1.80, a: 1.90, ivp: 35, vol: 500, oi: 2000 },
      { c: 'PETRA400', t: 'C', k: 40.0, v: venc, b: 0.90, a: 1.00, ivp: 34, vol: 400, oi: 1800 },
    ],
  };
  // 1) IV/HV abaixo de 1.45 (35/30 = 1.17) -> aprovada
  const ok1 = api.montarTravaProfit(opgBase, 'alta', { hv20: 30, minVol: 100, minOi: 500, exigirFiltroIv: true });
  assert.ok(ok1 && ok1.statusIv === 'validada' && ok1.liquidezVerificada === true);
  // 2) IV/HV acima de 1.45 (35/20 = 1.75) -> rejeitada
  assert.equal(api.montarTravaProfit(opgBase, 'alta', { hv20: 20, exigirFiltroIv: true }), null);
  // 3) IV ausente com exigirFiltroIv -> rejeitada
  const opgSemIv = { ...opgBase, series: opgBase.series.map((s) => ({ ...s, ivp: null })) };
  assert.equal(api.montarTravaProfit(opgSemIv, 'alta', { hv20: 30, exigirFiltroIv: true }), null);
  // 4) HV20 ausente com exigirFiltroIv -> rejeitada
  assert.equal(api.montarTravaProfit(opgBase, 'alta', { hv20: null, exigirFiltroIv: true }), null);
  // 5) Volume ausente quando minVol > 0 -> rejeitada (NÃO aprova null!)
  const opgSemVol = { ...opgBase, series: opgBase.series.map((s) => ({ ...s, vol: null })) };
  assert.equal(api.montarTravaProfit(opgSemVol, 'alta', { hv20: 30, minVol: 10 }), null);
  // 6) OI ausente quando minOi > 0 -> rejeitada (NÃO aprova null!)
  const opgSemOi = { ...opgBase, series: opgBase.series.map((s) => ({ ...s, oi: null })) };
  assert.equal(api.montarTravaProfit(opgSemOi, 'alta', { hv20: 30, minOi: 50 }), null);
  // 7) ignorarFiltroIv permite inspeção manual marcada explicitamente
  const manual = api.montarTravaProfit(opgBase, 'alta', { hv20: 20, ignorarFiltroIv: true });
  assert.ok(manual && manual.statusIv === 'inspecao_manual');
});

/* ==================== F8 / C8: Anti-look-ahead em TODAS as consultas SEC + Turnaround/Near-zero ==================== */
test('F8 (C8): filtrarPointInTime protege anuais, balanco e crescimentoAnual3Anos; turnaround e base próxima de zero não fabricam %', () => {
  const agora = Date.parse('2026-12-14T12:00:00Z');
  const facts = {
    'us-gaap': {
      NetIncomeLoss: {
        units: {
          USD: [
            { form: '10-K', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-15', val: 100e6, accn: '0000000001-25-000010' },
            // Retificação 10-K/A publicada apenas em 2026-06-01
            { form: '10-K/A', start: '2024-01-01', end: '2024-12-31', filed: '2026-06-01', val: 85e6, accn: '0000000001-26-000099' },
            // Exercício 2025 publicado em 2026-02-20
            { form: '10-K', start: '2025-01-01', end: '2025-12-31', filed: '2026-02-20', val: 130e6, accn: '0000000001-26-000010' },
          ],
        },
      },
      EarningsPerShareDiluted: {
        units: {
          'USD/shares': [
            { form: '10-Q', start: '2025-07-01', end: '2025-09-30', filed: '2025-11-01', val: -0.50, accn: '0000000001-25-000002' },
            { form: '10-Q', start: '2026-04-01', end: '2026-06-30', filed: '2026-08-01', val: 0.01, accn: '0000000001-26-000001' },
            { form: '10-Q', start: '2026-07-01', end: '2026-09-30', filed: '2026-11-01', val: 1.00, accn: '0000000001-26-000002' },
          ],
        },
      },
    },
  };
  // Antes de 2026-02-20: só 2024 original (100M) existe; nem 2025 nem 10-K/A de Jun/2026 podem entrar
  const balAnt = sec.balanco(facts, agora, { asOf: '2025-12-31' });
  assert.equal(balAnt.exercicio, '2024-12-31');
  assert.equal(balAnt.lucro_liquido, 100e6);

  // Em 2026-04-01: 2025 já foi publicado, mas 10-K/A de 2024 (Jun/2026) ainda não
  const anAbr = sec.anuais(facts, 'NetIncomeLoss', 'USD', { asOf: '2026-04-01' });
  assert.equal(anAbr[0].end, '2025-12-31');
  assert.equal(anAbr[1].val, 100e6);

  // Após 2026-06-01: retificação 10-K/A (85M) passa a valer para 2024
  const anJul = sec.anuais(facts, 'NetIncomeLoss', 'USD', { asOf: '2026-07-01' });
  assert.equal(anJul[1].val, 85e6);

  // Turnaround (-0.50 -> +1.00) e base próxima de zero (0.01 -> 1.00)
  const qRes = sec.crescimentoTrimestral(facts, ['EarningsPerShareDiluted'], 'USD/shares', agora);
  assert.equal(qRes.yoy, null);
  assert.equal(qRes.yoyStatus, 'turnaround');
  assert.equal(qRes.qoq, null);
  assert.equal(qRes.qoqStatus, 'base_proxima_zero');
});

/* ==================== F9 / C9: Marcos Históricos (periodicidade + coerência Máxima/dist_topo) ==================== */
test('F9 (C9): Marcos Históricos respeita periodicidade mensal vs semanal e impede "Máxima da série" com recuo de -8%', async () => {
  const m = await import(path.join(ROOT, 'scripts/atualizar-marcos-historicos.mjs'));
  // 1) Série semanal: máxima histórica há 2 semanas (100), hoje caiu para 92 (-8%) -> NÃO pode dizer "Máxima da série"!
  const sem = [];
  const t0 = Date.parse('2024-01-01T00:00:00Z');
  for (let i = 0; i < 120; i++) {
    const d = new Date(t0 + i * 7 * 86400e3).toISOString().slice(0, 10);
    let c = 60 + i * 0.25;
    if (i === 117) c = 100; // máxima histórica há 2 semanas
    if (i === 118) c = 96;
    if (i === 119) c = 92;  // hoje -8% abaixo da máxima
    sem.push({ d, c, l: c - 0.5, h: c + 0.5 });
  }
  const rRecuo = m.calcularMarcoHistoricoV1552(sem, { k: 'test', n: 'Teste' });
  assert.equal(rRecuo.periodicidade, 'semanal');
  assert.ok(rRecuo.dist_topo_pct < -7);
  assert.ok(!/Máxima da série/.test(rRecuo.rotulo), 'Ativo -8% abaixo da máxima de 2 semanas atrás NÃO pode exibir Máxima da série');

  // 2) Ativo efetivamente na máxima -> "Máxima da série" e dist_topo_pct >= -0.5
  const semAth = sem.slice(0, -1).concat([{ d: sem.at(-1).d, c: 102, l: 101, h: 102 }]);
  const rAth = m.calcularMarcoHistoricoV1552(semAth, { k: 'test', n: 'Teste' });
  assert.equal(rAth.tipo_marco, 'maxima');
  assert.match(rAth.rotulo, /Máxima da série/);
  assert.equal(rAth.dist_topo_pct, 0);

  // 3) Série mensal (razão EEM/SPY): detecta periodicidade 'mensal' (exclui 1 mês, não 4 meses)
  const mensal = [];
  for (let y = 2020; y <= 2025; y++) {
    for (let mo = 1; mo <= 12; mo++) {
      const d = `${y}-${String(mo).padStart(2, '0')}-01`;
      let c = 50;
      if (y === 2025 && mo === 10) c = 95; // máxima há 2 meses (DEVE estar dentro de hist, pois skipRecent=1!)
      if (y === 2025 && mo === 12) c = 90;
      mensal.push({ d, c });
    }
  }
  const rMensal = m.calcularMarcoHistoricoV1552(mensal, { k: 'eem_spy', n: 'EEM/SPY' });
  assert.equal(rMensal.periodicidade, 'mensal');
  assert.ok(!/Máxima da série/.test(rMensal.rotulo), 'Série mensal não pode ignorar máxima de 2 meses atrás');
});
