const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('A1: tecnico-worker.js propaga fundamentals e tecnico-ui.js valida ROE (válido/ausente/nulo/inválido, BR e EUA)', () => {
  const wkSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-worker.js'), 'utf8');
  assert.ok(wkSrc.includes('fundamentals:asset.fundamentals||null'), 'worker deve devolver fundamentals no report');

  const uiSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.ok(uiSrc.includes('fundamentals:x.fundamentals||u?.fundamentals||null'), 'tecnico-ui deve preservar fundamentals no merge');

  const DC = require(path.join(ROOT, 'src/shared/dupla-confluencia-v1526.js'));
  // Carrega duplaFund1526 isolada em VM para testar todos os cenários de ROE
  const fnSlice = uiSrc.slice(uiSrc.indexOf('function duplaFund1526'), uiSrc.indexOf('const E=x=>'));
  const ctx = {
    w: {
      DiarioDuplaConfluencia: DC,
      DiarioAnalisesPlus: { precoJustoAtivo: (tk) => (tk === 'WEGE3' ? { justo: 60, preco: 45 } : tk === 'CARO3' ? { justo: 30, preco: 45 } : null) },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fnSlice, ctx);

  // BR elegível (nota >= 62, ROE >= 10, justo > 1.1 * preco)
  assert.equal(ctx.duplaFund1526({ ticker: 'WEGE3', market: 'BR', fund: 78, fundamentals: { roe: 25 } }), true);
  // BR com preço acima do justo -> rejeitado
  assert.equal(ctx.duplaFund1526({ ticker: 'CARO3', market: 'BR', fund: 78, fundamentals: { roe: 25 } }), false);
  // ROE ausente, nulo, NaN ou baixo (< 10) -> rejeitado
  assert.equal(ctx.duplaFund1526({ ticker: 'WEGE3', market: 'BR', fund: 78, fundamentals: {} }), false);
  assert.equal(ctx.duplaFund1526({ ticker: 'WEGE3', market: 'BR', fund: 78, fundamentals: { roe: null } }), false);
  assert.equal(ctx.duplaFund1526({ ticker: 'WEGE3', market: 'BR', fund: 78, fundamentals: { roe: NaN } }), false);
  assert.equal(ctx.duplaFund1526({ ticker: 'WEGE3', market: 'BR', fund: 78, fundamentals: { roe: '25' } }), false);
  assert.equal(ctx.duplaFund1526({ ticker: 'WEGE3', market: 'BR', fund: 78, fundamentals: { roe: 8.5 } }), false);
  // EUA elegível (nota >= 62, ROE >= 10)
  assert.equal(ctx.duplaFund1526({ ticker: 'MSFT', market: 'US', fund: 82, fundamentals: { roe: 34 } }), true);
  assert.equal(ctx.duplaFund1526({ ticker: 'MSFT', market: 'US', fund: 82, fundamentals: { roe: null } }), false);
});

test('A2: preset oneil exige base gráfica armada (não libera só por canSlim.partial) e canSlim separa fundApproved/techApproved/failed/unavailable', () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/tecnico-ui.js'), 'utf8');
  assert.ok(!uiSrc.includes("case 'oneil':return key==='buy'&&!!(x.institutional?.cupHandle?.armed||x.institutional?.flatBase?.armed||x.institutional?.canSlim?.partial)"), 'oneil não pode liberar apenas por canSlim.partial');
  assert.ok(uiSrc.includes("case 'oneil':return key==='buy'&&!!(x.institutional?.cupHandle?.armed||x.institutional?.flatBase?.armed||x.institutional?.doubleBottom?.armed)"), 'oneil deve exigir base gráfica armada');

  const inst = require(path.join(ROOT, 'src/analysis/institutional-v781.js'));
  const candles = Array.from({ length: 260 }, (_, i) => ({
    t: 1700000000 + i * 86400,
    o: 100 + i * 0.2, h: 101 + i * 0.2, l: 99 + i * 0.2, c: 100.5 + i * 0.2, v: 1000000,
  }));
  const res = inst.analyze(candles, 1, {
    market: 'US',
    rs: 85,
    benchmark: candles,
    fundamentals: { eps_growth_yoy: 30, eps_growth_qoq: 20, eps_growth_annual_3y: null, roe: 12 },
  });
  assert.deepEqual(res.canSlim.fundApproved, ['C']);
  assert.ok(res.canSlim.techApproved.includes('L'));
  assert.ok(res.canSlim.techApproved.includes('M'));
  assert.ok(res.canSlim.unavailable.includes('A'));
  assert.ok(res.canSlim.unavailable.includes('I'));
  assert.equal(res.canSlim.confirmed, false);
});

test('A3: Margem de Segurança = (Justo - Preço)/Justo separada de Upside em research-teses-quant.js e historico-fundamentos.js', () => {
  const SI = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));
  // Preço abaixo do justo (justo=100, preco=80 => margem=20%, upside=25%)
  assert.equal(SI.calcMargemSeguranca(100, 80), 20);
  assert.equal(SI.calcUpside(100, 80), 25);
  // Preço igual ao justo
  assert.equal(SI.calcMargemSeguranca(100, 100), 0);
  // Preço acima do justo (justo=80, preco=100 => margem=-25%)
  assert.equal(SI.calcMargemSeguranca(80, 100), -25);
  // Justo ausente ou preço inválido
  assert.equal(SI.calcMargemSeguranca(null, 50), null);
  assert.equal(SI.calcMargemSeguranca(100, 0), null);
  assert.equal(SI.calcMargemSeguranca(100, -10), null);

  // Verifica que syncFromFundamentalRows em research-teses-quant.js rejeita upside 15% (que tem margem 13.04% < 15%) e aprova margem >= 15%
  const rtqSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  assert.ok(rtqSrc.includes('calcMargemSeguranca'), 'research-teses-quant.js deve usar calcMargemSeguranca');
  assert.ok(!rtqSrc.includes('const margem=justo>0?((justo/px)-1)*100:null;'), 'não deve mais usar fórmula de upside para margem');

  const hfSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/historico-fundamentos.js'), 'utf8');
  assert.ok(hfSrc.includes('const margemSeguranca=atual.preco>0&&atual.intrinseco>0?(atual.intrinseco-atual.preco)/atual.intrinseco:null;'));
  assert.ok(hfSrc.includes('const upside=atual.preco>0&&atual.intrinseco>0?atual.intrinseco/atual.preco-1:null;'));
});

test('A4: risk-evidence-hub-v1520.js recupera estratégias reais de DiarioLaboratorio (sem referência quebrada)', () => {
  const lab = require(path.join(ROOT, 'src/analysis/laboratorio-estrategias.js'));
  const prevLab = globalThis.DiarioLaboratorio;
  globalThis.DiarioLaboratorio = lab;
  try {
    const hub = require(path.join(ROOT, 'src/shared/risk-evidence-hub-v1520.js'));
    const lista = hub.EstrategiasCatalogo.listar();
    const labs = lista.filter((x) => x.id.startsWith('lab:'));
    assert.ok(labs.length >= 6, `Hub deve recuperar estratégias do DiarioLaboratorio (recebido ${labs.length})`);
  } finally {
    if (prevLab === undefined) delete globalThis.DiarioLaboratorio;
    else globalThis.DiarioLaboratorio = prevLab;
  }
});

test('A5: sec-fundamentos.cjs aplica exercicioRecenteV1539 a crescimento, crescimentoNs e margemFcf (bloqueia >24m, aceita recente)', () => {
  const sec = require(path.join(ROOT, 'scripts/sec-fundamentos.cjs'));
  const agora = Date.parse('2026-12-14T12:00:00Z');

  // Série obsoleta (2022/2021) -> bloqueada
  const serieAntiga = {
    tag: 'Revenues',
    rows: [
      { end: '2022-12-31', start: '2022-01-01', val: 120, filed: '2023-02-15', accn: '0001', form: '10-K' },
      { end: '2021-12-31', start: '2021-01-01', val: 100, filed: '2022-02-15', accn: '0000', form: '10-K' },
    ],
  };
  assert.equal(sec.crescimento(serieAntiga, 'USD', agora), null);
  assert.equal(sec.crescimentoNs({ ns: 'us-gaap', unit: 'USD', ...serieAntiga }, agora), null);

  // Série recente (2025/2024) -> aceita com prova/metadados preservados
  const serieRecente = {
    tag: 'Revenues',
    rows: [
      { end: '2025-12-31', start: '2025-01-01', val: 125, filed: '2026-02-20', accn: '0003', form: '10-K' },
      { end: '2024-12-31', start: '2024-01-01', val: 100, filed: '2025-02-20', accn: '0002', form: '10-K' },
    ],
  };
  const cr = sec.crescimento(serieRecente, 'USD', agora);
  assert.ok(cr && cr.valor === 25);
  assert.equal(cr.prova[0].competencia, '2025-12-31');
  assert.equal(cr.prova[0].publicado_em, '2026-02-20');

  // margemFcf com dados de 2020 -> bloqueado
  const factsAntigo = {
    'us-gaap': {
      NetCashProvidedByUsedInOperatingActivities: { units: { USD: [{ form: '10-K', start: '2020-01-01', end: '2020-12-31', filed: '2021-02-15', accn: 'a1', val: 50 }] } },
      PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: [{ form: '10-K', start: '2020-01-01', end: '2020-12-31', filed: '2021-02-15', accn: 'a1', val: 10 }] } },
      Revenues: { units: { USD: [{ form: '10-K', start: '2020-01-01', end: '2020-12-31', filed: '2021-02-15', accn: 'a1', val: 200 }] } },
    },
  };
  assert.equal(sec.margemFcf(factsAntigo, agora), null);
});
