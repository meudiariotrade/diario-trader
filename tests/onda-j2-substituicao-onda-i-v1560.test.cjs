'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ENG = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));

function extractBalanced(src, signature) {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, `Assinatura não encontrada: ${signature}`);
  const openBrace = src.indexOf('{', start);
  let depth = 0;
  for (let i = openBrace; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Bloco desbalanceado para: ${signature}`);
}

/* ==================== J2-A (M-003): Confluência nos seus ativos ==================== */
test('J2-A (M-003): DiarioConfluenciaInicio filtra carteira/futuros com par, executa sinalDe e renderiza só confluências confirmadas', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/shared/confluencia-inicio.js'), 'utf8');
  const store = new Map();
  let calls = 0;
  let prontoCount = 0;

  const respostas = {
    VALE3: { valido: true, tipo: 'adr', b3: { emSuporte: true }, ny: { emSuporte: true }, leitura: 'VALE3 e VALE em suporte (2+ toques <=0,5 ATR)', adrTicker: 'VALE' },
    PETR4: { valido: true, tipo: 'adr', b3: { emSuporte: true }, ny: { emSuporte: false }, leitura: 'Só B3 em suporte', adrTicker: 'PBR' },
    WINFUT: { valido: true, tipo: 'confluencia', sinal: 'resistencia_confirmada', leitura: 'WIN e EWZ em resistência', parNome: 'EWZ' },
  };

  const listeners = new Map();
  const doc = {
    body: { dataset: { v4route: 'home' } },
    head: { appendChild: () => {} },
    createElement: () => ({ textContent: '' }),
  };
  const win = {
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    pfCalc: () => ({ pos: [{ tk: 'VALE3.SA', v: 20000 }, { tk: 'PETR4', v: 15000 }, { tk: 'SEM_PAR', v: 10000 }] }),
    DiarioFicha: {
      temPar: (tk) => ['VALE3', 'PETR4', 'WINFUT'].includes(tk),
      futuro: (tk) => (/^WIN/i.test(tk) ? 'WINFUT' : null),
      confluenciaDe: async (tk) => {
        calls++;
        return respostas[tk] || { valido: false };
      },
    },
    S: {
      trades: [
        { ativo: 'WINJ26', dtx: new Date(Date.now() - 5 * 864e5).toISOString() },
        { ativo: 'WDOJ26', dtx: new Date(Date.now() - 120 * 864e5).toISOString() }, // > 90 dias, deve ignorar
      ],
    },
    Date, Math, JSON, Array, Object, String, Number, Set, Map, AbortController,
    document: doc,
  };
  win.window = win;

  vm.runInNewContext(src, win, { filename: 'confluencia-inicio.js' });
  const api = win.DiarioConfluenciaInicio;
  assert.ok(api, 'DiarioConfluenciaInicio deve ser exposto');
  assert.deepEqual(Array.from(api.lista()), ['VALE3', 'PETR4', 'WINFUT']);

  await new Promise((resolve) => {
    api.atualizar(() => {
      prontoCount++;
      resolve();
    });
  });

  assert.equal(calls, 3, 'Deve consultar confluenciaDe para os 3 ativos com par');
  assert.equal(prontoCount, 1);

  const rendered = api.html();
  assert.match(rendered, /VALE3/);
  assert.match(rendered, /Suporte confirmado/);
  assert.match(rendered, /WINFUT/);
  assert.match(rendered, /Resistência confirmada/);
  assert.doesNotMatch(rendered, /PETR4/, 'suporte_sozinho não deve aparecer no card de confluência confirmada');

  // Cache TTL: segunda chamada imediata não refaz fetch
  api.atualizar();
  assert.equal(calls, 3, 'Cache TTL de 6h deve evitar reconsulta imediata');
});

/* ==================== J2-B (M-023): Auditoria & Monte Carlo da Disciplina ==================== */
test('J2-B (M-023): summary, disciplineSummary, contextoAntiTilt e monteCarlo executam com precisão comportamental', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/operations/auditoria-monte-carlo-v691.js'), 'utf8');
  const summaryCode = extractBalanced(src, 'function summary(rows)');
  const disciplineCode = extractBalanced(src, 'function discipline(row)');
  const discSumCode = extractBalanced(src, 'function disciplineSummary(rows)');
  const ctxCode = extractBalanced(src, 'function contextoAntiTilt(rows)');
  const mcCode = extractBalanced(src, 'function monteCarlo(options,count=500,horizon=100,rng=Math.random)');

  const sb = {
    Math, Number, String, Array, Object, RegExp, Infinity,
    sum: (a) => a.reduce((x, y) => x + y, 0),
    avg: (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null),
  };
  vm.runInNewContext(
    `${summaryCode}\n${disciplineCode}\n${discSumCode}\n${ctxCode}\n${mcCode}\nthis.api={summary,discipline,disciplineSummary,contextoAntiTilt,monteCarlo};`,
    sb
  );

  const rows = [
    { pl: 300, setup: 'Pullback MM20', rules: 's', error: '', exitDate: '2026-12-10' },
    { pl: -100, setup: 'Pullback MM20', rules: 's', error: '', exitDate: '2026-12-10' },
    { pl: -250, setup: 'Pullback MM20', rules: 'n', error: 'fora do plano', exitDate: '2026-12-10' }, // após perda no mesmo dia e fora do plano
    { pl: -80, setup: 'Sem setup', rules: 's', error: '', exitDate: '2026-12-11' },
    { pl: 400, setup: 'Rompimento', rules: 's', error: '', exitDate: '2026-12-12' },
  ];

  const s = sb.api.summary(rows);
  assert.equal(s.n, 5);
  assert.equal(s.wins, 2);
  assert.equal(s.losses, 3);
  assert.equal(s.net, 270);
  assert.equal(s.maxDD, 430); // pico 300 -> -130 = queda 430
  assert.equal(s.maxLoss, 3);

  const d = sb.api.disciplineSummary(rows);
  assert.equal(d.plan.n, 3);
  assert.equal(d.noSetup.n, 1);
  assert.equal(d.outside.n, 1);
  assert.ok(d.difference > 0, 'EV no plano deve superar EV fora do plano/sem setup');

  const ctx = sb.api.contextoAntiTilt(rows);
  assert.equal(ctx.aposPerdaMesmoDia, 1);
  assert.equal(ctx.aposPerdaForaPlano, 1);
  assert.equal(ctx.porDisciplina.plano.n, 3);
  assert.equal(ctx.porDisciplina.foraPlano.n, 1);

  // Monte Carlo determinístico (500 execuções x 100 trades)
  let seed = 42;
  const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
  const mc = sb.api.monteCarlo({ winRate: 55, avgWin: 200, avgLoss: 150, limit: 1500 }, 500, 100, rng);
  assert.equal(mc.count, 500);
  assert.equal(mc.horizon, 100);
  assert.ok(mc.risk >= 0 && mc.risk <= 1);
  assert.ok(mc.worstFinal <= mc.medianFinal && mc.medianFinal <= mc.bestFinal);
  assert.equal(sb.api.monteCarlo({ winRate: -5, avgWin: 100, avgLoss: 100, limit: 500 }), null);
});

/* ==================== J2-C (M-065, M-066, M-067, M-074): Radares e Estágios ==================== */
test('J2-C (M-065..M-067 / M-074): ENG.examine dispara pullback, acumulacao, preRompimento e estagio invalidado em cenários reais', () => {
  // 1) Pullback na MM20 (M-066) + tendência de alta (toca a MM20 mantendo fechamentos >= MM20 e abaixo do pivô)
  const barsPullback = [];
  for (let i = 0; i < 245; i++) {
    const px = 20 + i * 0.15;
    barsPullback.push([1700000000 + i * 86400, px - 0.1, px + 0.5, px - 0.5, px, 200000]);
  }
  // Pivot alto no candle 245, seguido de 5 candles recuando até encostar na MM20 com fechamento >= MM20
  const topo = barsPullback.at(-1)[4] + 2.5;
  barsPullback.push([1700000000 + 245 * 86400, topo - 0.8, topo + 0.4, topo - 1.0, topo, 220000]);
  for (let j = 1; j <= 5; j++) {
    const s20Approx = barsPullback.slice(-20).reduce((a, b) => a + b[4], 0) / 20;
    const close = s20Approx + 0.4;
    const low = s20Approx - 0.05; // toca exatamente a MM20
    barsPullback.push([1700000000 + (245 + j) * 86400, close + 0.1, close + 0.35, low, close, 160000]);
  }
  const exPb = ENG.examine(barsPullback, { tf: '1d' });
  assert.equal(exPb.buy.valid, true);
  assert.equal(exPb.buy.radars.pullback, true, 'Deve acionar radar pullback (M-066)');

  // 2) Acumulação lateral estreita <= 13% com OBV alinhado (M-067)
  const barsAcum = [];
  for (let i = 0; i < 220; i++) {
    const px = 40 + i * 0.05;
    barsAcum.push([1700000000 + i * 86400, px - 0.1, px + 0.3, px - 0.3, px, 180000]);
  }
  const base = barsAcum.at(-1)[4];
  for (let j = 0; j < 40; j++) {
    const up = j % 2 === 0;
    const px = base + (up ? 0.6 : -0.4);
    const vol = up ? 320000 : 90000; // volume maior nos candles de alta -> OBV alinhado
    barsAcum.push([1700000000 + (220 + j) * 86400, px - 0.1, px + 0.4, px - 0.4, px, vol]);
  }
  const exAc = ENG.examine(barsAcum, { tf: '1d' });
  assert.equal(exAc.buy.valid, true);
  assert.equal(exAc.buy.radars.acumulacao, true, 'Deve acionar radar acumulacao (M-067)');

  // 3) Pré-rompimento (tendência de alta, perto do pivô, volume seco, sem romper ainda — M-065)
  const barsPre = [];
  for (let i = 0; i < 230; i++) {
    const px = 30 + i * 0.08 + Math.sin(i / 3) * 1.4;
    barsPre.push([1700000000 + i * 86400, px - 0.2, px + 0.6, px - 0.6, px, 300000]);
  }
  const piv = barsPre.at(-1)[4] + 0.5;
  barsPre.push([1700000000 + 230 * 86400, piv - 0.4, piv, piv - 0.6, piv - 0.2, 320000]);
  for (let j = 1; j <= 10; j++) {
    const px = piv - 0.35 + (j % 2) * 0.08;
    barsPre.push([1700000000 + (230 + j) * 86400, px - 0.05, px + 0.12, px - 0.12, px, 110000]); // dry volume
  }
  const exPre = ENG.examine(barsPre, { tf: '1d' });
  assert.equal(exPre.buy.valid, true);
  assert.equal(exPre.buy.radars.preRompimento, true, 'Deve acionar radar preRompimento (M-065)');
  assert.equal(exPre.buy.stage, 'pre_rompimento', 'Estágio deve refletir pre_rompimento (M-074)');

  // 4) Queda forte sem tendência de alta -> estágio de compra invalidado (M-074)
  const barsDown = [];
  for (let i = 0; i < 250; i++) {
    const px = 120 - i * 0.12 + Math.sin(i / 2.5) * 2.2;
    barsDown.push([1700000000 + i * 86400, px + 0.3, px + 1.0, px - 1.0, px, 250000]);
  }
  const exDown = ENG.examine(barsDown, { tf: '1d' });
  assert.equal(exDown.buy.stage, 'invalidado', 'Em tendência de baixa forte, buy.stage deve ser invalidado (M-074)');
});

/* ==================== J2-D (M-202): Mesa Proprietária (MESA_PRESETS + mesaCalc) ==================== */
test('J2-D (M-202): mesaCalc calcula drawdown fixo/trailing, trava, limite diário e regra de consistência', () => {
  const src06 = fs.readFileSync(path.join(ROOT, 'src/domains/core/06-risco-e-tecnico.js'), 'utf8');
  const mPresets = src06.match(/const MESA_PRESETS = \{[\s\S]*?\n\};/);
  assert.ok(mPresets, 'MESA_PRESETS deve existir');
  const mesaCalcCode = extractBalanced(src06, 'function mesaCalc(e, t)');

  let mockItens = [];
  const sb = {
    Math, Number, String, Object, Array, Date,
    S: { days: {} },
    loc: () => '2026-12-14T15:00',
    mesaItens: () => mockItens,
    mesaDia: (d) => String(d).slice(0, 10),
    limPerda: () => 0,
    dayPL: () => 0,
    dayTr: () => [],
    diasMais: (ini) => ini,
  };
  vm.runInNewContext(`${mPresets[0]}\n${mesaCalcCode}\nthis.MESA_PRESETS=MESA_PRESETS; this.mesaCalc=mesaCalc;`, sb);

  const presets = Object.values(sb.MESA_PRESETS);
  assert.ok(presets.length >= 2);

  // Cenário 1: trailing DD com trava + consistência violada (1 dia fez 80% do lucro total)
  mockItens = [
    { d: '2026-12-10', v: 800 },
    { d: '2026-12-11', v: 200 },
  ];
  const r1 = sb.mesaCalc({
    perdaTotal: 1000,
    perdaDia: 500,
    meta: 2000,
    dd: 'trail',
    trava: 1,
    consist: 30,
    diasMin: 5,
    diasTipo: 'op',
    fonte: 'cme',
  });
  assert.equal(r1.saldo, 1000);
  assert.equal(r1.consOk, false, '80% do lucro em 1 dia viola consistência de 30%');
  assert.equal(r1.diasOk, false, '2 dias < 5 dias mínimos');
  assert.equal(r1.quebra, null);

  // Cenário 2: estoura perda diária e drawdown fixo
  mockItens = [
    { d: '2026-12-10', v: -600 },
    { d: '2026-12-11', v: -500 },
  ];
  const r2 = sb.mesaCalc({
    perdaTotal: 1000,
    perdaDia: 500,
    meta: 2000,
    dd: 'fixo',
    trava: 0,
    consist: 0,
    diasMin: 0,
    fonte: 'cme',
  });
  assert.equal(r2.quebra, '2026-12-11', 'Deve marcar o dia em que estourou o limite de perda total');
  assert.equal(r2.diaQ, '2026-12-10', 'Deve marcar o dia em que estourou o limite diário');
});

/* ==================== J2-E (M-203): Contratos por Volatilidade (vContratos) ==================== */
test('J2-E (M-203): vContratos calcula contratos pela volatilidade, aceita stop manual e protege contra divisão por zero', () => {
  const src02 = fs.readFileSync(path.join(ROOT, 'src/domains/core/02-estado-e-persistencia.js'), 'utf8');
  const vContratosCode = extractBalanced(src02, 'function vContratos()');

  function runVContratos(overrides = {}) {
    const sb = {
      Math, Number, String,
      gv: (_sec, key, def) => (key in overrides ? overrides[key] : def),
      f2: (n) => Number(n).toFixed(2),
    };
    vm.runInNewContext(`${vContratosCode}\nthis.__vContratos = vContratos;`, sb);
    return sb.__vContratos();
  }

  // Padrão: cap=10000, pct=2% -> risco=200; WINFUT px=197000, vol=1%, vf=20%, mult=0.2 -> stop=394 pts -> R$ 78,80/contrato -> 2 contratos
  const htmlPad = runVContratos();
  assert.doesNotMatch(htmlPad, /NaN|Infinity/);
  assert.match(htmlPad, /WINFUT<\/b><span class="rt g">2 contratos<\/span>/);

  // Stop manual substitui stop pela volatilidade: WINFUT stop=100 pts * 0.2 = R$ 20/contrato -> 10 contratos
  const htmlMan = runVContratos({ 'win.stop': 100 });
  assert.match(htmlMan, /WINFUT<\/b><span class="rt g">10 contratos<\/span>/);
  assert.match(htmlMan, /100\.00 \(manual\)/);

  // Volatilidade 0 -> C = 0 -> 0 contratos sem NaN ou Infinity
  const htmlZero = runVContratos({ 'win.vol': 0, 'win.stop': 0 });
  assert.doesNotMatch(htmlZero, /NaN|Infinity/);
  assert.match(htmlZero, /WINFUT<\/b><span class="rt r">0 contratos<\/span>/);
});
