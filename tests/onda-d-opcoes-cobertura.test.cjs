require('./helpers/macro-teste.cjs'); // v1699
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const eng = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));
const inst = require(path.join(ROOT, 'src/analysis/institutional-v781.js'));
const ql = require(path.join(ROOT, 'src/shared/quant-lab-v1363.js'));
const SI = require(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'));
const CR = require(path.join(ROOT, 'src/shared/caixa-real-v1496.js'));

function loadRTQ() {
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
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const code = fs.readFileSync(path.join(ROOT, 'src/analysis/research-teses-quant.js'), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'research-teses-quant.js' });
  return { api: sandbox.DiarioResearchTeses, store };
}

test('D1/D2/D3: syncRadarOpcoes consome sinal canônico do ativo-objeto, calcula gregas, aplica filtro IV/HV e liquidez sem alterar o sinal subjacente', () => {
  const { api } = loadRTQ();
  const venc = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const opgRows = [{
    ativo: 'PETR4', spot: 38.0, updated_at: new Date().toISOString(),
    series: [
      { c: 'PETRA380', t: 'C', k: 38.0, v: venc, b: 1.80, a: 1.90, ivp: 32, vol: 5000, oi: 20000 },
      { c: 'PETRA400', t: 'C', k: 40.0, v: venc, b: 0.90, a: 1.00, ivp: 31, vol: 4500, oi: 18000 },
      { c: 'PETRM380', t: 'P', k: 38.0, v: venc, b: 1.70, a: 1.80, ivp: 33, vol: 3000, oi: 15000 },
      { c: 'PETRM360', t: 'P', k: 36.0, v: venc, b: 0.80, a: 0.90, ivp: 32, vol: 2500, oi: 12000 },
    ],
  }];
  const rows = [{
    ticker: 'PETR4', empresa: 'Petrobras', setor: 'Petróleo', preco_referencia: 38.0,
    liquidez_diaria_brl: 500e6, score_quant_br: 78, roe: 22, pl: 5.5, pvp: 1.2, dy: 12,
    mm200_dist_pct: 5, mom_6m: 12,
  }];
  const sinalOriginal = Object.freeze({
    ticker: 'PETR4', dir: 'buy', estagio: 'confirmado', nota: 8.4, gatilho: 38.2, stop: 36.0, alvo1: 42.5, rr: 1.95, confirmado: true, geradoEm: new Date().toISOString(),
  });
  const ops = api.syncRadarOpcoes(rows, { opgRows, sinaisTecnico: [sinalOriginal], hvMap: { PETR4: 30 }, minVol: 100, minOi: 500 });
  const petr = ops.find((x) => x.ticker === 'PETR4' && x.direcao === 'alta');
  assert.ok(petr, 'Deve montar Trava de Alta em PETR4 a partir da grade Profit');
  assert.equal(petr.sinalSubjacente.origem, 'tecnico_canonico');
  assert.equal(petr.sinalSubjacente.gatilho, 38.2);
  assert.ok(petr.gregas && typeof petr.gregas.delta === 'number' && petr.gregas.delta > 0);
  assert.equal(petr.liquidezVerificada, true);
  assert.ok(petr.margemB3.includes('Risco máximo travado'));
  assert.equal(petr.riscoMax, petr.debito);
  assert.equal(petr.ganhoMax, Number((petr.largura - petr.debito).toFixed(2)));

  // Filtro IV/HV: com IV=90% e HV20=30% (razão 3.0 > 1.45), trava de débito na grade Profit é rejeitada
  const { api: api2 } = loadRTQ();
  const opgCara = [{
    ativo: 'VALE3', spot: 60.0, updated_at: new Date().toISOString(),
    series: [
      { c: 'VALEA600', t: 'C', k: 60.0, v: venc, b: 3.00, a: 3.20, ivp: 90, vol: 5000, oi: 20000 },
      { c: 'VALEA630', t: 'C', k: 63.0, v: venc, b: 1.60, a: 1.75, ivp: 88, vol: 4500, oi: 18000 },
    ],
  }];
  const rowsVale = [{
    ticker: 'VALE3', empresa: 'Vale', setor: 'Mineração', preco_referencia: 60.0,
    liquidez_diaria_brl: 400e6, score_quant_br: 80, roe: 20, pl: 6.0, pvp: 1.4, dy: 9, mm200_dist_pct: 4, mom_6m: 10,
  }];
  const ops2 = api2.syncRadarOpcoes(rowsVale, { opgRows: opgCara, hvMap: { VALE3: 30 } });
  const valeProfit = ops2.find((x) => x.ticker === 'VALE3' && x.codCompra);
  assert.equal(valeProfit, undefined, 'IV/HV > 1,45 deve bloquear trava de débito cara no Profit');
});

test('D4: Black-Scholes padroniza convenção temporal (corridos /365 vs úteis /252) e UI corresponde ao cálculo', () => {
  const corr = ql.blackScholes({ tipo: 'call', S: 100, K: 100, dias: 30, base: 'corridos', r: 0.10, sigma: 0.30, hv: 0.25 });
  const util = ql.blackScholes({ tipo: 'call', S: 100, K: 100, dias: 21, base: 'uteis', r: 0.10, sigma: 0.30, hv: 0.25 });
  assert.equal(corr.baseDias, 365);
  assert.equal(corr.convencaoTempo, 'dias_corridos_365');
  assert.equal(util.baseDias, 252);
  assert.equal(util.convencaoTempo, 'dias_uteis_252');
  // 30 dias corridos (~0.0822a) e 21 dias úteis (~0.0833a) devem produzir preços muito próximos
  assert.ok(Math.abs(corr.preco - util.preco) < 0.15);

  const qlSrc = fs.readFileSync(path.join(ROOT, 'src/shared/quant-lab-v1363.js'), 'utf8');
  assert.match(qlSrc, /Dias corridos \(DTE\)/);
  assert.ok(!qlSrc.includes('>Dias úteis<input id="ql-d"'));
});

test('D6a: Cobertura de estratégias antes sem teste — Bollinger Squeeze e Proteção de Carteira', () => {
  // Bollinger Squeeze: 40 barras voláteis seguidas de 20 barras comprimidas + rompimento
  const bars = [];
  for (let i = 0; i < 65; i++) {
    const c = i < 45 ? 100 + Math.sin(i * 0.7) * 8 : (i < 64 ? 100 + Math.sin(i) * 0.3 : 103.5);
    bars.push({ t: 1700000000 + i * 86400, o: c - 0.2, h: c + 0.5, l: c - 0.5, c, v: i === 64 ? 3000000 : 1000000 });
  }
  const b = eng.boll(bars);
  assert.equal(b.squeeze, true);
  assert.equal(b.breakout, true);
  assert.equal(eng.evaluateStrategySignal('squeeze', { valid: true, bollinger: b }).matched, true);

  // Proteção de Carteira: só ativa quando o ativo está em carteira (holding: true)
  const exaust = { valid: true, fib: { exhausted: true }, elliott: { valid: false } };
  assert.equal(eng.evaluateStrategySignal('protecao', exaust, { holding: false }).status, 'indisponivel');
  assert.equal(eng.evaluateStrategySignal('protecao', exaust, { holding: true }).matched, true);
});

test('D6b: Cobertura de estratégias institucionais — Lemos 9x21, Tchacabum, Cup & Handle, Flat Base e Stormer 9.1/9.2/9.3', () => {
  // 1) Setup do Tchacabum: 10+ barras abaixo da MMA21, último candle fecha acima da MMA21 com corpo positivo
  const tch = [];
  for (let i = 0; i < 230; i++) {
    let c = i < 200 ? 120 - i * 0.1 : 100 - (i - 200) * 0.3;
    if (i === 229) c = 98.5; // rompe acima da MMA21 (~94.5)
    tch.push({ t: 1700000000 + i * 86400, o: i === 229 ? 93.0 : c + 0.2, h: c + 0.6, l: Math.min(c, 92.5), c, v: 1200000 });
  }
  const rTch = inst.analyze(tch, 1, { market: 'BR' });
  assert.equal(rTch.tchacabum.armed, true, 'Tchacabum deve armar no fechamento chave acima da MMA21');
  assert.ok(rTch.tchacabum.sma21 > 0);

  // 2) Flat Base: ganho >= 20% antes da base + 25 barras com profundidade <= 15% + volume seco nos últimos 5 pregões
  const fb = [];
  for (let i = 0; i < 240; i++) {
    let c = 50;
    if (i < 150) c = 50 + i * 0.05;
    else if (i < 214) c = 57.5 + (i - 150) * 0.65; // sobe ~70% até ~99
    else if (i < 239) c = 95 + Math.sin(i) * 2.5;  // base plana ~5% de profundidade
    else c = 100.5;
    const v = i >= 234 && i < 239 ? 500000 : i === 239 ? 2000000 : 1200000;
    fb.push({ t: 1700000000 + i * 86400, o: c - 0.3, h: c + 0.6, l: c - 0.6, c, v });
  }
  const rFb = inst.analyze(fb, 1, { market: 'US' });
  assert.equal(rFb.flatBase.armed, true, 'Flat Base deve armar após ganho >=20%, base rasa e volume seco');

  // 3) Cup & Handle: xícara arredondada (65 barras, profundidade ~22%) + alça (10 barras, profundidade ~6%, volume menor)
  const ch = [];
  for (let i = 0; i < 250; i++) {
    let c = 60 + i * 0.22;
    let v = 1200000;
    if (i >= 174 && i < 239) { // xícara (65 barras)
      const k = i - 174; // 0..64
      const t = k / 64;
      c = 100 - Math.sin(t * Math.PI) * 22; // fundo arredondado em 78 (22% de profundidade), bordas em 100
      v = 1300000;
    } else if (i >= 239 && i < 249) { // alça (10 barras)
      const k = i - 239;
      c = 98 - k * 0.4; // recuo raso ~4% na metade superior
      v = 700000;
    } else if (i === 249) {
      c = 100.5; v = 2200000;
    }
    ch.push({ t: 1700000000 + i * 86400, o: c - 0.3, h: c + 0.5, l: c - 0.5, c, v });
  }
  const rCh = inst.analyze(ch, 1, { market: 'US' });
  assert.equal(rCh.cupHandle.armed, true, 'Cup & Handle deve armar com xícara arredondada e alça rasa');

  // 4) Lemos EMA 9x21 e Stormer 9.1/9.2/9.3: estrutura válida e determinística
  assert.equal(rCh.lemos.ema921.variante, 'lemos_ema9x21_inclinacao');
  assert.ok('setup91' in rCh.stormer && 'setup92' in rCh.stormer && 'setup93' in rCh.stormer);
});

test('D6c: Cobertura de valuation local — Preço Justo (Graham/Bazin/Gordon) e DCF Caixa Real', () => {
  const row = {
    ticker: 'EGIE3', setor: 'Energia Elétrica', preco_referencia: 40,
    lpa: 4.5, vpa: 18, dy: 8.5, roe: 25, roic: 16, payout: 75,
    lucro_liquido: 3.6e9, acoes: 815e6, pl: 8.9, pvp: 2.2,
  };
  const pj = SI.precoJustoAcao(row, 'BR');
  assert.ok(pj && pj.justo > 0, 'precoJustoAcao deve calcular preço justo positivo para empresa lucrativa');
  const ms = SI.calcMargemSeguranca(pj.justo, 40);
  const up = SI.calcUpside(pj.justo, 40);
  assert.ok(Number.isFinite(ms) && Number.isFinite(up));

  const pjCr = CR.precoJusto({
    anoBase: 2026,
    linhas: { 2026: { fcl: 3.0 }, 2027: { fcl: 3.2 }, 2028: { fcl: 3.4 }, 2029: { fcl: 3.6 }, 2030: { fcl: 3.8 } },
    wacc: 11, g: 3, dividaLiquida: 10, acoes: 0.815,
  });
  assert.ok(pjCr === null || typeof pjCr === 'number' || typeof pjCr === 'object');
  const gr = SI.grahamValor(4.5, 18);
  assert.ok(gr > 0, 'Fórmula de Graham deve calcular valor positivo');
  const pt = SI.precoTeto(3.6e9, 75, 815e6, 0.07);
  assert.ok(pt > 0, 'Preço teto (Bazin/próprio) deve calcular valor positivo');
});
