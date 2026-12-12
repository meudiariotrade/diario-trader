// v1501 (Frente A): estratégias de risco definido no Research Opções — trava com crédito, borboleta,
// condor de ferro e strangle comprado antes do balanço. Payoff calculado pelo código; IA só narra.
const test = require('node:test');
const assert = require('node:assert/strict');
const { vivo } = require('./helpers/preco-vivo.cjs');

const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
};

const T = require('../src/analysis/research-teses-quant.js');
const perto = (a, b, tol = 0.011) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const NOW = Date.parse('2026-12-01T15:00:00Z');

test('payoff: trava de alta com crédito (put vendida) — ganho = crédito, perda = largura − crédito', () => {
  const pernas = [{ tipo: 'P', lado: 1, qtd: 1, k: 34, premio: 0.30 }, { tipo: 'P', lado: -1, qtd: 1, k: 36, premio: 0.80 }];
  const r = T.analisarPayoff(pernas);
  perto(r.credito, 0.50); perto(r.ganhoMax, 0.50); perto(r.perdaMax, 1.50);
  assert.equal(r.equilibrios.length, 1); perto(r.equilibrios[0], 35.50);
  perto(T.payoffEstrutura(pernas, 40), 0.50); perto(T.payoffEstrutura(pernas, 30), -1.50);
});

test('payoff: trava de baixa com crédito (call vendida)', () => {
  const pernas = [{ tipo: 'C', lado: -1, qtd: 1, k: 40, premio: 0.90 }, { tipo: 'C', lado: 1, qtd: 1, k: 42, premio: 0.35 }];
  const r = T.analisarPayoff(pernas);
  perto(r.credito, 0.55); perto(r.ganhoMax, 0.55); perto(r.perdaMax, 1.45);
  perto(r.equilibrios[0], 40.55);
});

test('payoff: borboleta com calls — perda = débito, ganho no strike central, dois equilíbrios', () => {
  const pernas = [{ tipo: 'C', lado: 1, qtd: 1, k: 36, premio: 2.40 }, { tipo: 'C', lado: -1, qtd: 2, k: 38, premio: 1.20 }, { tipo: 'C', lado: 1, qtd: 1, k: 40, premio: 0.40 }];
  const r = T.analisarPayoff(pernas);
  perto(r.debito, 0.40); perto(r.perdaMax, 0.40); perto(r.ganhoMax, 1.60);
  assert.equal(r.equilibrios.length, 2); perto(r.equilibrios[0], 36.40); perto(r.equilibrios[1], 39.60);
  perto(T.payoffEstrutura(pernas, 38), 1.60);
});

test('payoff: condor de ferro — ganho = crédito entre os vendidos, perda = asa − crédito', () => {
  const pernas = [
    { tipo: 'P', lado: 1, qtd: 1, k: 33, premio: 0.15 }, { tipo: 'P', lado: -1, qtd: 1, k: 35, premio: 0.45 },
    { tipo: 'C', lado: -1, qtd: 1, k: 41, premio: 0.40 }, { tipo: 'C', lado: 1, qtd: 1, k: 43, premio: 0.12 },
  ];
  const r = T.analisarPayoff(pernas);
  perto(r.credito, 0.58); perto(r.ganhoMax, 0.58); perto(r.perdaMax, 1.42);
  perto(r.equilibrios[0], 34.42); perto(r.equilibrios[1], 41.58);
});

test('payoff: strangle comprado — perda = débito, ganho sem teto na alta', () => {
  const pernas = [{ tipo: 'P', lado: 1, qtd: 1, k: 35, premio: 0.80 }, { tipo: 'C', lado: 1, qtd: 1, k: 41, premio: 0.70 }];
  const r = T.analisarPayoff(pernas);
  perto(r.debito, 1.50); perto(r.perdaMax, 1.50);
  assert.equal(r.ganhoMax, null); assert.equal(r.ganhoIlimitado, true);
  perto(r.ganhoNaQuedaMax, 33.50);
  perto(r.equilibrios[0], 33.50); perto(r.equilibrios[1], 42.50);
});

test('montarEstruturaOpcoes: cada família sai com strikes, prêmio teórico (Black-Scholes), perda/ganho e equilíbrios', () => {
  const base = { S: 38, sigma: 0.35, venc: '2027-01-15', nowMs: NOW, r: Math.log(1.1425), selic: 14.25, volFonte: 'teste' };
  for (const fam of ['credito_put', 'credito_call', 'borboleta', 'condor', 'strangle']) {
    const r = T.montarEstruturaOpcoes(fam, { ...base, dataBalanco: fam === 'strangle' ? '2026-12-08' : undefined });
    assert.ok(r.ok, fam + ': ' + r.erro);
    const e = r.est;
    assert.ok(e.pernas.length >= 2 && e.pernas.length <= 4, fam);
    assert.ok(e.riscoMax > 0 && Number.isFinite(e.riscoMax), fam + ' perda máxima definida');
    assert.ok(e.equilibrios.length >= 1, fam);
    assert.equal(e.fonte, 'Prêmio teórico (Black-Scholes)');
    assert.ok(e.criterioEntrada && e.invalidacao, fam + ' com entrada e invalidação');
    // conferência independente: o payoff no vencimento nunca perde mais que a perda máxima
    for (let S = 20; S <= 60; S += 0.25) assert.ok(T.payoffEstrutura(e.pernas, S) >= -e.riscoMax - 0.011, fam + ' @' + S);
    for (const k of ['stop', 'alvo', 'alvo1', 'alvo2', 'parcial']) assert.equal(e[k], undefined, fam + ' sem ' + k);
    assert.doesNotMatch(JSON.stringify(e), /\d\s?R\b/, fam + ' sem notação R');
  }
  const cp = T.montarEstruturaOpcoes('credito_put', base).est;
  assert.equal(cp.familia, 'credito'); assert.equal(cp.direcao, 'alta');
  assert.ok(cp.credito >= cp.largura * T.REGRAS_OPC.creditoMinPctLargura / 100);
  assert.ok(cp.strikeVenda > cp.strikeCompra && cp.strikeVenda < 38, 'put vendida abaixo do spot');
  const st = T.montarEstruturaOpcoes('strangle', { ...base, dataBalanco: '2026-12-08' }).est;
  assert.equal(st.ganhoIlimitado, true); assert.equal(st.dataBalanco, '2026-12-08');
});

test('montarEstruturaOpcoes usa Bid/Ask da grade do Profit quando há séries', () => {
  const venc = '2027-01-15';
  const series = [];
  for (let k = 30; k <= 46; k += 1) {
    const intrC = Math.max(0, 38 - k), intrP = Math.max(0, k - 38);
    const tv = Math.max(0.05, 1.6 - Math.abs(k - 38) * 0.22);
    series.push({ c: 'PETRA' + k, t: 'C', k, v: venc, b: +(intrC + tv - 0.02).toFixed(2), a: +(intrC + tv + 0.02).toFixed(2), ivp: 32 });
    series.push({ c: 'PETRM' + k, t: 'P', k, v: venc, b: +(intrP + tv - 0.02).toFixed(2), a: +(intrP + tv + 0.02).toFixed(2), ivp: 32 });
  }
  const opgRow = { ativo: 'PETR4', spot: 38, updated_at: new Date(NOW).toISOString(), series };
  const r = T.montarEstruturaOpcoes('condor', { S: 38, sigma: 0.32, venc, nowMs: NOW, opgRow });
  assert.ok(r.ok, r.erro);
  assert.ok(r.est.pernas.every((p) => p.cod), 'todas as pernas com código da grade');
  assert.equal(r.est.precoReal, true);
  assert.match(r.est.fonte, /Profit/);
  assert.equal(T.volatilidadeOpcao('PETR4', opgRow, {}, NOW).iv, 0.32);
});

test('vencimentoAposOpc: vencimento depois do balanço (3ª sexta)', () => {
  const v = T.vencimentoAposOpc('2026-12-10', 3);
  assert.ok(v > '2026-12-13', v);
  assert.equal(new Date(v + 'T12:00:00Z').getUTCDay(), 5);
});

test('ideiasEstrategiasOpcoes: gera as quatro famílias, prioriza BOVA11/PETR4/VALE3 no condor e strangle só antes do balanço', () => {
  localStorage.clear();
  const a = (ticker, mm200, mom, extra = {}) => ({ ticker, raiz: ticker.slice(0, 4), preco: 38, liquidez: 500e6, saude5: 3.5, mm200, mom, scoreMensal: 60, ...extra });
  const avaliados = [
    a('ITUB4', 12, 10),         // alta → crédito com put
    a('MGLU3', -15, -20, { saude5: 2.6 }), // baixa → crédito com call
    a('WEGE3', 1, 2),           // lateral estreita (condor só depois dos líquidos prioritários)
    a('VALE3', 3, 4),           // lateral → condor prioritário
    a('BOVA11', 2, 1, { raiz: 'BOVA' }), // lateral → condor prioritário
    a('PRIO3', 20, 15),         // balanço em 5 dias → strangle
  ];
  const vols = {}; for (const x of avaliados) vols[x.ticker] = { iv: 0.34, hv: 0.30 };
  const opts = { volatilidades: vols, calendarioBalancos: [{ ticker: 'PRIO3', data: '2026-12-06' }], nowMs: NOW };
  const out = T.ideiasEstrategiasOpcoes(avaliados, { opts, nowMs: NOW, spot: () => 38, regime: { codigo: 'neutro' } });
  const fams = out.ideias.map((i) => i.familia);
  for (const f of ['credito_put', 'credito_call', 'condor', 'borboleta', 'strangle']) assert.ok(fams.includes(f), 'falta ' + f + ' ' + JSON.stringify(out.recusadas));
  const condores = out.ideias.filter((i) => i.familia === 'condor').map((i) => i.a.ticker);
  assert.deepEqual(condores.sort(), ['BOVA11', 'VALE3']);
  const st = out.ideias.find((i) => i.familia === 'strangle');
  assert.equal(st.a.ticker, 'PRIO3'); assert.equal(st.est.dataBalanco, '2026-12-06');
  assert.ok(st.est.vencimento > '2026-12-06', 'vencimento depois do balanço');
  // PRIO3 não recebe trava com crédito/borboleta na semana do balanço
  assert.ok(!out.ideias.some((i) => i.a.ticker === 'PRIO3' && i.familia !== 'strangle'));
  // sem volatilidade nada é inventado: o ativo vai para a lista "sem volatilidade"
  const sem = T.ideiasEstrategiasOpcoes([a('ITUB4', 12, 10)], { opts: { calendarioBalancos: [] }, nowMs: NOW, spot: () => 38 });
  assert.equal(sem.ideias.length, 0); assert.deepEqual(sem.semVol, ['ITUB4']);
});

test('ideias: venda de prêmio exige implícita ≥ realizada; strangle recusa implícita já esticada', () => {
  localStorage.clear();
  const av = [{ ticker: 'ITUB4', raiz: 'ITUB', preco: 38, liquidez: 500e6, saude5: 3.5, mm200: 12, mom: 10, scoreMensal: 60 }];
  const barata = T.ideiasEstrategiasOpcoes(av, { opts: { volatilidades: { ITUB4: { iv: 0.2, hv: 0.3 } }, calendarioBalancos: [] }, nowMs: NOW, spot: () => 38 });
  assert.equal(barata.ideias.filter((i) => i.familia === 'credito_put').length, 0);
  const pb = [{ ticker: 'PRIO3', raiz: 'PRIO', preco: 38, liquidez: 500e6, saude5: 3.5, mm200: 20, mom: 15 }];
  const cara = T.ideiasEstrategiasOpcoes(pb, { opts: { volatilidades: { PRIO3: { iv: 0.6, hv: 0.3 } }, calendarioBalancos: [{ ticker: 'PRIO3', data: '2026-12-06' }] }, nowMs: NOW, spot: () => 38 });
  assert.equal(cara.ideias.filter((i) => i.familia === 'strangle').length, 0);
});

test('valorAtualEstrutura / retornoEstruturaPct: retorno em % da perda máxima', () => {
  const o = { pernas: [{ tipo: 'P', lado: 1, qtd: 1, k: 34, premio: 0.30 }, { tipo: 'P', lado: -1, qtd: 1, k: 36, premio: 0.80 }], perdaMax: 1.5, credito: 0.5, custoLiquido: -0.5, vencimento: '2026-11-20' };
  const v = T.valorAtualEstrutura(o, 40, null, NOW);
  perto(v.valor, 0);
  perto(T.retornoEstruturaPct(o, v.valor), 33.3, 0.2); // ganhou o crédito inteiro = 1/3 da perda máxima
  perto(T.retornoEstruturaPct(o, -2), -100, 0.2);
});

test('syncRadarOpcoes: abre estruturas com pernas no padrão das travas (sem stop/alvo), dimensiona pela perda máxima e marca vencimento', () => {
  localStorage.clear();
  const rows = [
    { ticker: 'VALE3', empresa: 'Vale', setor: 'Mineracao', preco: 60, justo: 72, nota: 3.5, roe: 22, roic: 18, pl: 6, pvp: 1.3, dy: 9, div_liq_ebitda: 0.6, margem_liq: 18, liquidez: 1500e6, mm200: 2, mom: 3, rsi: 50 },
    { ticker: 'BOVA11', empresa: 'iShares Ibovespa', setor: 'ETF', preco: 120, justo: 130, nota: 3.5, roe: 20, roic: 18, pl: 9, pvp: 1.5, dy: 5, div_liq_ebitda: 1, margem_liq: 15, liquidez: 1500e6, mm200: 1, mom: 2, rsi: 50 },
  ];
  const opts = { precoVivo: vivo(rows), market: 'BR', nowMs: NOW, calendarioBalancos: [], volatilidades: { VALE3: { iv: 0.33, hv: 0.30 }, BOVA11: { iv: 0.22, hv: 0.20 } } };
  const ops = T.syncRadarOpcoes(rows, opts);
  const est = ops.filter((o) => Array.isArray(o.pernas) && o.pernas.length);
  assert.ok(est.length >= 1, 'abre ao menos uma estrutura nova');
  for (const o of est) {
    assert.ok(o.id && o.estrutura && o.vencimento && o.riscoMax > 0 && o.equilibrios.length, o.estrutura);
    for (const k of ['stop', 'alvo', 'alvo1', 'alvo2', 'parcial']) assert.equal(o[k], undefined);
    assert.ok(Object.values(T.EST_OPC).includes(o.estrutura));
  }
  // dimensionamento pela perda máxima (não pelo débito, que no crédito não existe)
  const credito = { id: 'x1', status: 'ativa', criadaEm: '2026-12-01T15:00:00Z', pernas: [{ tipo: 'P', lado: 1, k: 34, premio: 0.3 }, { tipo: 'P', lado: -1, k: 36, premio: 0.8 }], credito: 0.5, perdaMax: 1.5, ganhoMax: 0.5 };
  const dim = T.dimensionarOpcoes([credito], { capital: 100000, riscoPct: 1 }).porId.get('x1');
  assert.equal(dim.porLote, 150); assert.equal(dim.lotes, 6); assert.equal(dim.ganhoMax, 300);
  // reexecutar não duplica a mesma estrutura no mesmo ativo/vencimento
  const ops2 = T.syncRadarOpcoes(rows, opts);
  const chave = (o) => o.ticker + '|' + o.familia + '|' + o.direcao + '|' + o.vencimento;
  const ativas = ops2.filter((o) => Array.isArray(o.pernas) && o.status !== 'encerrada').map(chave);
  assert.equal(new Set(ativas).size, ativas.length);
  // depois do vencimento a estrutura encerra pelo payoff
  const depois = Date.parse(est[0].vencimento + 'T22:00:00Z') + 2 * 86400000;
  const ops3 = T.syncRadarOpcoes(rows, { ...opts, nowMs: depois, volatilidades: {} });
  const fim = ops3.find((o) => o.id === est[0].id);
  assert.equal(fim.status, 'encerrada');
  assert.ok(Number.isFinite(fim.retornoPct) && fim.retornoPct >= -100.1);
});

test('motor derivativos (JSON fechado): conhece as novas estruturas e não manda campo de outro motor', async () => {
  const M = await import('../cloudflare/diario-screeners/research-motores-v1292.mjs');
  const r = T.montarEstruturaOpcoes('condor', { S: 38, sigma: 0.32, venc: '2027-01-15', nowMs: NOW, r: Math.log(1.1425) });
  const bruto = { ticker: 'PETR4', ...r.est, spotEntrada: 38, perdaMax: r.est.riscoMax };
  const p = M.montarPayloadMotor('derivativos', bruto, { evento: 'entrada', hoje: '2026-12-01' });
  assert.deepEqual(M.validarSchema(M.SCHEMAS.derivativos, p), { ok: true, erros: [] });
  assert.equal(p.familia, 'condor'); assert.equal(p.direcao, 'neutra');
  assert.equal(p.pernas.length, 4); assert.equal(p.equilibrios.length, 2);
  assert.ok(p.credito_recebido > 0 && p.perda_maxima > 0);
  assert.equal(p.debito_risco_maximo, undefined, 'estrutura com crédito não tem débito como risco');
  assert.equal(p.origem_premio, 'teorico_modelo');
  for (const k of ['stop', 'alvo1', 'alvo2', 'parcial', 'rr', 'saude5', 'preco_teto']) assert.equal(p[k], undefined);
  const sp = M.montarSystemPrompt('derivativos', p);
  assert.match(sp, /condor/i); assert.match(sp, /perda_maxima/);
  // trava antiga segue igual (sem campos novos)
  const tv = M.montarPayloadMotor('derivativos', { ticker: 'PETR4', estrutura: 'Trava de Alta (Call)', direcao: 'alta', spot: 38, strikeCompra: 38, strikeVenda: 40, debito: 0.8, riscoMax: 0.8, ganhoMax: 1.2, breakeven: 38.8, vencimento: '2027-01-15' }, { evento: 'entrada', hoje: '2026-12-01' });
  assert.equal(tv.pernas, undefined); assert.equal(tv.familia, undefined); assert.equal(tv.debito_risco_maximo, 0.8);
  // o strangle leva a data do balanço
  const s = T.montarEstruturaOpcoes('strangle', { S: 38, sigma: 0.32, venc: '2027-01-15', nowMs: NOW, dataBalanco: '2026-12-08' }).est;
  const ps = M.montarPayloadMotor('derivativos', { ticker: 'PRIO3', ...s, spotEntrada: 38, perdaMax: s.riscoMax }, { evento: 'entrada', hoje: '2026-12-01' });
  assert.equal(ps.data_balanco, '2026-12-08'); assert.ok(ps.dias_ate_balanco > 0); assert.equal(ps.ganho_ilimitado, true);
  assert.ok(ps.debito_risco_maximo > 0);
});
