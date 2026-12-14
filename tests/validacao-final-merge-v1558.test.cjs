'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadTecnicoEngine() {
  const sandbox = { console, Math, Date, JSON, Number, String, Array, Object, Boolean, RegExp, Set, Map, isFinite, isNaN, parseFloat, parseInt };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-engine.js'), 'utf8'), sandbox, { filename: 'tecnico-engine.js' });
  return sandbox.DiarioTecnicoEngine;
}

function loadInstitutional() {
  const sandbox = { console, Math, Date, JSON, Number, String, Array, Object, Boolean, RegExp, Set, Map, isFinite, isNaN };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/analysis/institutional-v781.js'), 'utf8'), sandbox, { filename: 'institutional-v781.js' });
  return sandbox.DiarioInstitucional;
}

/* ==================== 1. VALIDAÇÃO FINAL — CAN SLIM (N, S e 7 pilares) ==================== */
test('Validação Final 1 — CAN SLIM: N ausente, S ausente, N+S ausentes e qualquer pilar ausente NUNCA retornam confirmado; somente 7/7 confirma', () => {
  const engine = loadTecnicoEngine();
  const makeItem = (allChecks) => ({
    valid: true,
    ticker: 'NVDA',
    dir: 'buy',
    price: 120,
    gatilho: 121,
    stop: 112,
    alvo1: 138,
    rr: 1.88,
    institutional: {
      flatBase: { armed: true, confirmed: true, trigger: 121, stop: 112 },
      canSlim: { allChecks },
    },
  });

  // 1) N ausente (outros 6 aprovados) -> não confirmado
  const semN = engine.evaluateStrategySignal('oneil', makeItem({ C: true, A: true, N: null, S: true, L: true, I: true, M: true }));
  assert.equal(semN.matched, false, 'N ausente não pode dar matched: true');
  assert.notEqual(semN.status, 'confirmado', 'N ausente nunca pode retornar confirmado');
  assert.match(semN.motivoIndisponibilidade || '', /\bN\b/, 'Deve informar explicitamente que N está indisponível');

  // 2) S ausente (outros 6 aprovados) -> não confirmado
  const semS = engine.evaluateStrategySignal('oneil', makeItem({ C: true, A: true, N: true, S: null, L: true, I: true, M: true }));
  assert.equal(semS.matched, false, 'S ausente não pode dar matched: true');
  assert.notEqual(semS.status, 'confirmado', 'S ausente nunca pode retornar confirmado');
  assert.match(semS.motivoIndisponibilidade || '', /\bS\b/, 'Deve informar explicitamente que S está indisponível');

  // 3) N e S ausentes simultaneamente (outros 5 aprovados) -> não confirmado
  const semNS = engine.evaluateStrategySignal('oneil', makeItem({ C: true, A: true, N: null, S: null, L: true, I: true, M: true }));
  assert.equal(semNS.matched, false, 'N e S ausentes não podem dar matched: true');
  assert.notEqual(semNS.status, 'confirmado', 'N e S ausentes nunca podem retornar confirmado');
  assert.match(semNS.motivoIndisponibilidade || '', /\bN\b/, 'Deve listar N indisponível');
  assert.match(semNS.motivoIndisponibilidade || '', /\bS\b/, 'Deve listar S indisponível');

  // 4) Varredura exaustiva: qualquer um dos 7 pilares ausente (null ou undefined) jamais confirma
  const pilares = ['C', 'A', 'N', 'S', 'L', 'I', 'M'];
  for (const p of pilares) {
    for (const ausente of [null, undefined]) {
      const checks = { C: true, A: true, N: true, S: true, L: true, I: true, M: true, [p]: ausente };
      const r = engine.evaluateStrategySignal('oneil', makeItem(checks));
      assert.equal(r.matched, false, `Pilar ${p}=${String(ausente)} não pode aprovar matched`);
      assert.notEqual(r.status, 'confirmado', `Pilar ${p}=${String(ausente)} nunca pode retornar confirmado`);
    }
  }

  // 5) Somente os 7 pilares aprovados simultaneamente confirmam integralmente
  const completo = engine.evaluateStrategySignal('oneil', makeItem({ C: true, A: true, N: true, S: true, L: true, I: true, M: true }));
  assert.equal(completo.matched, true, 'Com os 7 pilares aprovados + base válida deve aprovar');
  assert.equal(completo.status, 'confirmado', 'Com os 7 pilares aprovados deve retornar confirmado');

  // 6) Prova no avaliador institucional real (institutional-v781.js): <252 barras (N=null) e volume 0 (S=null)
  const instMod = loadInstitutional();
  const barsCurtaSemVol = [];
  for (let i = 0; i < 220; i++) {
    const px = 80 + i * 0.35;
    barsCurtaSemVol.push({ t: i, o: px - 0.2, h: px + 0.5, l: px - 0.5, c: px, v: 0 });
  }
  const bench = [];
  for (let i = 0; i < 220; i++) {
    const px = 100 + i * 0.15;
    bench.push({ t: i, o: px - 0.1, h: px + 0.3, l: px - 0.3, c: px, v: 1e6 });
  }
  const resInst = instMod.analyze(barsCurtaSemVol, 1, {
    rs: 92,
    benchmark: bench,
    fundamental: {
      eps_growth_yoy_q: 35,
      eps_growth_annual_3y: 28,
      roe: 24,
      institutional_sponsorship_verified: true,
    },
  });
  assert.equal(resInst.canSlim.allChecks.N, null, 'Com <252 barras, N deve ser null no avaliador real');
  assert.equal(resInst.canSlim.allChecks.S, null, 'Com volume zerado, S deve ser null no avaliador real');
  assert.equal(resInst.canSlim.fullConfirmed, false, 'fullConfirmed deve ser false quando N e S são null');
  assert.equal(resInst.canSlim.confirmed, false, 'canSlim.confirmed deve ser false quando N e S são null');
});

/* ==================== 2. VALIDAÇÃO FINAL — SEC POINT-IN-TIME ==================== */
test('Validação Final 2 — SEC Point-in-Time: fluxoNs, instanteNs, serieAlternativa, crescimentoNs, trimestrais, restatements e derivados respeitam asOf', () => {
  const sec = require(path.join(ROOT, 'scripts/sec-fundamentos.cjs'));

  const AS_OF_PRE = '2025-06-01';
  const AGORA_PRE = Date.parse('2025-06-01T12:00:00Z');
  const AS_OF_POS_RESTATE = '2025-09-15';
  const AGORA_POS_RESTATE = Date.parse('2025-09-15T12:00:00Z');

  const facts = {
    'us-gaap': {
      NetIncomeLoss: {
        units: {
          USD: [
            { form: '10-K', accn: '0000320193-24-000010', start: '2023-01-01', end: '2023-12-31', filed: '2024-02-15', val: 800e6 },
            { form: '10-K', accn: '0000320193-25-000010', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-15', val: 1000e6 },
            // Restatement posterior ao AS_OF_PRE
            { form: '10-K/A', accn: '0000320193-25-000099', start: '2024-01-01', end: '2024-12-31', filed: '2025-08-20', val: 1200e6 },
            // Exercício futuro (publicado em 2026)
            { form: '10-K', accn: '0000320193-26-000010', start: '2025-01-01', end: '2025-12-31', filed: '2026-02-15', val: 1500e6 },
          ],
        },
      },
      StockholdersEquity: {
        units: {
          USD: [
            { form: '10-K', accn: '0000320193-25-000010', end: '2024-12-31', filed: '2025-02-15', val: 5000e6 },
            // Retificação posterior ao AS_OF_PRE
            { form: '10-K/A', accn: '0000320193-25-000099', end: '2024-12-31', filed: '2025-08-20', val: 4400e6 },
          ],
        },
      },
      NetCashProvidedByUsedInOperatingActivities: {
        units: {
          USD: [
            { form: '10-K', accn: '0000320193-25-000010', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-15', val: 2000e6 },
            { form: '10-K/A', accn: '0000320193-25-000099', start: '2024-01-01', end: '2024-12-31', filed: '2025-08-20', val: 2400e6 },
          ],
        },
      },
      PaymentsToAcquirePropertyPlantAndEquipment: {
        units: {
          USD: [
            { form: '10-K', accn: '0000320193-25-000010', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-15', val: 500e6 },
            { form: '10-K/A', accn: '0000320193-25-000099', start: '2024-01-01', end: '2024-12-31', filed: '2025-08-20', val: 400e6 },
          ],
        },
      },
      Revenues: {
        units: {
          USD: [
            { form: '10-K', accn: '0000320193-25-000010', start: '2024-01-01', end: '2024-12-31', filed: '2025-02-15', val: 10000e6 },
            { form: '10-K/A', accn: '0000320193-25-000099', start: '2024-01-01', end: '2024-12-31', filed: '2025-08-20', val: 10000e6 },
          ],
        },
      },
      EarningsPerShareDiluted: {
        units: {
          'USD/shares': [
            // Trimestrais ~90 dias
            { form: '10-Q', accn: '0000320193-24-000021', start: '2024-01-01', end: '2024-03-31', filed: '2024-05-05', val: 1.00 },
            { form: '10-Q', accn: '0000320193-24-000031', start: '2024-04-01', end: '2024-06-30', filed: '2024-08-05', val: 1.05 },
            { form: '10-Q', accn: '0000320193-24-000041', start: '2024-10-01', end: '2024-12-31', filed: '2025-02-15', val: 1.10 },
            // Q1 2025 original (antes de AS_OF_PRE)
            { form: '10-Q', accn: '0000320193-25-000021', start: '2025-01-01', end: '2025-03-31', filed: '2025-05-05', val: 1.25 },
            // Retificação posterior de Q1 2025 (após AS_OF_PRE)
            { form: '10-Q/A', accn: '0000320193-25-000098', start: '2025-01-01', end: '2025-03-31', filed: '2025-08-25', val: 1.50 },
            // Q2 2025 publicado após AS_OF_PRE
            { form: '10-Q', accn: '0000320193-25-000031', start: '2025-04-01', end: '2025-06-30', filed: '2025-08-05', val: 1.60 },
          ],
        },
      },
    },
    'ifrs-full': {
      Revenue: {
        units: {
          EUR: [
            { form: '20-F', accn: '0000999999-24-000010', start: '2023-01-01', end: '2023-12-31', filed: '2024-03-20', val: 1000e6 },
            { form: '20-F', accn: '0000999999-25-000010', start: '2024-01-01', end: '2024-12-31', filed: '2025-03-20', val: 1100e6 },
            // Retificação 20-F/A posterior ao AS_OF_PRE
            { form: '20-F/A', accn: '0000999999-25-000099', start: '2024-01-01', end: '2024-12-31', filed: '2025-08-25', val: 1250e6 },
            // Exercício futuro
            { form: '20-F', accn: '0000999999-26-000010', start: '2025-01-01', end: '2025-12-31', filed: '2026-03-20', val: 1400e6 },
          ],
        },
      },
    },
  };

  // 1) fluxoNs respeita asOf e não contamina com 10-K/A ou 2025 futuros
  const flPre = sec.fluxoNs(facts, 'us-gaap', ['NetIncomeLoss'], 'USD', { asOf: AS_OF_PRE });
  assert.equal(flPre.rows[0].end, '2024-12-31');
  assert.equal(flPre.rows[0].val, 1000e6, 'fluxoNs pré-retificação deve ler 10-K original (1000M)');
  const flPos = sec.fluxoNs(facts, 'us-gaap', ['NetIncomeLoss'], 'USD', { asOf: AS_OF_POS_RESTATE });
  assert.equal(flPos.rows[0].end, '2024-12-31');
  assert.equal(flPos.rows[0].val, 1200e6, 'fluxoNs pós-retificação deve incorporar 10-K/A (1200M) sem ver 2025');

  // 2) instanteNs respeita asOf e ignora retificação futura do patrimônio
  const instPre = sec.instanteNs(facts, 'us-gaap', ['StockholdersEquity'], 'USD', '2024-12-31', { asOf: AS_OF_PRE });
  assert.equal(instPre.x.val, 5000e6, 'instanteNs pré-retificação deve ler 5000M');
  const instPos = sec.instanteNs(facts, 'us-gaap', ['StockholdersEquity'], 'USD', '2024-12-31', { asOf: AS_OF_POS_RESTATE });
  assert.equal(instPos.x.val, 4400e6, 'instanteNs pós-retificação deve ler 4400M');

  // 3) serieAlternativa (IFRS EUR) respeita asOf
  const altFacts = { 'ifrs-full': facts['ifrs-full'] };
  const altPre = sec.serieAlternativa(altFacts, 'receita', '', { asOf: AS_OF_PRE });
  assert.equal(altPre.unit, 'EUR');
  assert.equal(altPre.rows[0].end, '2024-12-31');
  assert.equal(altPre.rows[0].val, 1100e6, 'serieAlternativa pré-retificação deve ler 1100M EUR');
  const altPos = sec.serieAlternativa(altFacts, 'receita', '', { asOf: AS_OF_POS_RESTATE });
  assert.equal(altPos.rows[0].val, 1250e6, 'serieAlternativa pós-retificação deve ler 1250M EUR');

  // 4) crescimentoNs (derivado) respeita asOf mesmo se a série recebida contiver linhas futuras
  const altSemFiltro = sec.serieAlternativa(altFacts, 'receita', '');
  assert.equal(altSemFiltro.rows[0].end, '2025-12-31', 'Sem asOf, série contém 2025');
  const crNsPre = sec.crescimentoNs(altPre, AGORA_PRE, { asOf: AS_OF_PRE });
  assert.equal(crNsPre.valor, 10, 'crescimentoNs pré-retificação: (1100/1000 - 1)*100 = 10%');
  const crNsPos = sec.crescimentoNs(altPos, AGORA_POS_RESTATE, { asOf: AS_OF_POS_RESTATE });
  assert.equal(crNsPos.valor, 25, 'crescimentoNs pós-retificação: (1250/1000 - 1)*100 = 25%');

  // 5) trimestrais e derivado crescimentoTrimestral respeitam asOf (bloqueando Q2 2025 e 10-Q/A de Q1 2025)
  const qPre = sec.trimestrais(facts, 'EarningsPerShareDiluted', 'USD/shares', { asOf: AS_OF_PRE });
  assert.equal(qPre[0].end, '2025-03-31', 'trimestrais com asOf=2025-06-01 não pode enxergar Q2 2025');
  assert.equal(qPre[0].val, 1.25, 'trimestrais pré-retificação deve usar Q1 original (1.25)');
  const ctPre = sec.crescimentoTrimestral(facts, ['EarningsPerShareDiluted'], 'USD/shares', AGORA_PRE, { asOf: AS_OF_PRE });
  assert.equal(ctPre.periodo, '2025-03-31');
  assert.equal(ctPre.yoy, 25, 'YoY pré-retificação: (1.25/1.00 - 1)*100 = 25%');
  assert.equal(ctPre.qoq, 13.6364, 'QoQ pré-retificação: (1.25/1.10 - 1)*100 = 13.6364%');

  const qPos = sec.trimestrais(facts, 'EarningsPerShareDiluted', 'USD/shares', { asOf: AS_OF_POS_RESTATE });
  assert.equal(qPos[0].end, '2025-06-30', 'Após 2025-09-15, Q2 2025 passa a estar disponível');
  assert.equal(qPos.find((r) => r.end === '2025-03-31').val, 1.50, 'Após 2025-09-15, Q1 2025 reflete 10-Q/A (1.50)');
  const ctPos = sec.crescimentoTrimestral(facts, ['EarningsPerShareDiluted'], 'USD/shares', AGORA_POS_RESTATE, { asOf: AS_OF_POS_RESTATE });
  assert.equal(ctPos.periodo, '2025-06-30');
  assert.equal(ctPos.yoy, 52.381, 'YoY pós-Q2: (1.60/1.05 - 1)*100 = 52.381%');

  // 6) Derivados adicionais (margemFcf e balanco) também respeitam asOf
  const fcfPre = sec.margemFcf(facts, AGORA_PRE, { asOf: AS_OF_PRE });
  assert.equal(fcfPre.valor, 15, 'margemFcf pré-retificação: (2000-500)/10000 = 15%');
  const fcfPos = sec.margemFcf(facts, AGORA_POS_RESTATE, { asOf: AS_OF_POS_RESTATE });
  assert.equal(fcfPos.valor, 20, 'margemFcf pós-retificação: (2400-400)/10000 = 20%');

  const balPre = sec.balanco(facts, AGORA_PRE, { asOf: AS_OF_PRE });
  assert.equal(balPre.lucro_liquido, 1000e6);
  assert.equal(balPre.patrimonio_liquido, 5000e6);
  const balPos = sec.balanco(facts, AGORA_POS_RESTATE, { asOf: AS_OF_POS_RESTATE });
  assert.equal(balPos.lucro_liquido, 1200e6);
  assert.equal(balPos.patrimonio_liquido, 4400e6);
});
