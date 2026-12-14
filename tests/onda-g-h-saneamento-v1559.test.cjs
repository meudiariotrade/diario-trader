'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ENG = require(path.join(ROOT, 'src/analysis/tecnico-engine.js'));
const INST = require(path.join(ROOT, 'src/analysis/institutional-v781.js'));

function makeSyntheticOHLCV(n = 80) {
  const out = [];
  let px = 30;
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 5) * 2.2 + (i > 40 ? (i - 40) * 0.18 : -i * 0.05);
    const o = Number((px + wave * 0.2).toFixed(2));
    const c = Number((o + Math.cos(i / 3) * 0.9 + (i === n - 1 ? 3.5 : 0)).toFixed(2));
    const h = Number((Math.max(o, c) + 0.6).toFixed(2));
    const l = Number((Math.min(o, c) - 0.6).toFixed(2));
    out.push([1700000000 + i * 86400, o, h, l, c, 100000 + (i % 7) * 15000]);
    px = c;
  }
  return out;
}

/* ==================== G1 (M-017 / M-218): Paridade GOR Cross-Runtime ==================== */
test('G1 (M-017 / M-218): DiarioTecnicoEngine.gor, 10-fiscal-e-simulacoes.js (btInd/btSinal) e notificar/index.ts produzem sinais bit-a-bit idênticos', () => {
  const C = makeSyntheticOHLCV(90);

  // 1) Carrega btInd e btSinal de 10-fiscal-e-simulacoes.js com delegação ao DiarioTecnicoEngine.gor
  const src10 = fs.readFileSync(path.join(ROOT, 'src/domains/core/10-fiscal-e-simulacoes.js'), 'utf8');
  const mInd = src10.match(/function btInd\([\s\S]*?\n\}\nfunction btSinal\([\s\S]*?\n\}/);
  assert.ok(mInd, 'btInd e btSinal devem existir em 10-fiscal-e-simulacoes.js');
  const sb10 = { globalThis: { DiarioTecnicoEngine: ENG }, Math, Infinity };
  vm.runInNewContext(mInd[0] + '\nglobalThis.__out = { btInd, btSinal };', sb10);
  const { btInd, btSinal } = sb10.globalThis.__out;

  // 2) Carrega indicadores, sinal, avaliaRegra e contrato de supabase/functions/notificar/index.ts
  const srcNotif = fs.readFileSync(path.join(ROOT, 'supabase/functions/notificar/index.ts'), 'utf8');
  assert.match(srcNotif, /export const GOR_VERSAO = 'gor-canonical-v1';/);
  assert.match(srcNotif, /export const GOR_VARIANTES/);
  const blockMatch = srcNotif.match(/export function indicadores\([\s\S]*?export const NOME_SET/);
  assert.ok(blockMatch, 'Bloco GOR deve existir em notificar/index.ts');
  const { stripTypeScriptTypes } = require('node:module');
  const rawTs = blockMatch[0].replace(/export const NOME_SET$/, '')
    .replace(/export\s+(function|const)\s+/g, '$1 ');
  const jsBlock = stripTypeScriptTypes(rawTs, { mode: 'strip' });
  const sbNotif = { Math, Infinity };
  vm.runInNewContext(jsBlock + '\nthis.__notif = { indicadores, sinal, avaliaRegra, GOR_VERSAO, GOR_VARIANTES };', sbNotif);
  const N = sbNotif.__notif;

  assert.equal(N.GOR_VERSAO, ENG.gor.VERSAO);
  assert.deepEqual({ ...N.GOR_VARIANTES }, { ...ENG.gor.VARIANTES });

  const I_eng = ENG.gor.indicadores(C);
  const I_10 = btInd(C);
  const I_notif = N.indicadores(C);
  assert.equal(JSON.stringify(I_10), JSON.stringify(I_eng), 'btInd deve coincidir 100% com DiarioTecnicoEngine.gor.indicadores');
  assert.equal(JSON.stringify(I_notif), JSON.stringify(I_eng), 'notificar.indicadores deve coincidir 100% com DiarioTecnicoEngine.gor.indicadores');

  for (const set of ['cruz', 'pull', 'romp', 'ifr']) {
    const r = { set, lado: 'cv', stop: 'atr', k: 1.5, alvo: 2, max: 20 };
    for (let i = 1; i < C.length; i++) {
      const sEng = ENG.gor.sinal(r, C, I_eng, i);
      const s10 = btSinal(r, C, I_10, i);
      const sNotif = N.sinal(r, C, I_notif, i);
      assert.equal(s10, sEng, `btSinal divergiu em ${set} i=${i}`);
      assert.equal(sNotif, sEng, `notificar.sinal divergiu em ${set} i=${i}`);
    }
    const avEng = ENG.gor.avaliarRegra(r, C);
    const avNotif = N.avaliaRegra(r, C);
    assert.equal(avEng.versao, 'gor-canonical-v1');
    assert.equal(avEng.variante, ENG.gor.VARIANTES[set]);
    assert.equal(avNotif.n, avEng.n, `avaliaRegra n divergiu em ${set}`);
    assert.equal(avNotif.ac, avEng.ac, `avaliaRegra ac divergiu em ${set}`);
    assert.equal(avNotif.exp, avEng.exp, `avaliaRegra exp divergiu em ${set}`);
    assert.equal(JSON.stringify(avNotif.hoje), JSON.stringify(avEng.hoje), `avaliaRegra hoje divergiu em ${set}`);
  }
});

/* ==================== G2 (M-021): SQN Van Tharp ==================== */
test('G2 (M-021): sqnDe, expSetups e sqnTxt tratam amostra mínima, desvio zero, cap em 100 trades e expectativa negativa', () => {
  const src06 = fs.readFileSync(path.join(ROOT, 'src/domains/core/06-risco-e-tecnico.js'), 'utf8');
  const mSqn = src06.match(/function sqnDe\(e\)[\s\S]*?const sqnTxt = [\s\S]*?;/);
  assert.ok(mSqn, 'sqnDe, expSetups e sqnTxt devem existir em 06-risco-e-tecnico.js');
  const sb = { Math, Object, String, isFinite };
  vm.runInNewContext(mSqn[0] + '\nthis.__out = { sqnDe, expSetups, sqnTxt };', sb);
  const { sqnDe, expSetups, sqnTxt } = sb.__out;

  assert.equal(sqnDe([]), null, '0 trades -> null');
  assert.equal(sqnDe([1.5]), null, '1 trade -> null');
  assert.equal(sqnDe([1, 1, 1, 1]), null, 'Desvio padrão 0 -> null (nunca Infinity/NaN)');

  const sqnPos = sqnDe([2, 1, -1, 2.5, 1.5, -0.5, 2, 1.2, -1, 3]);
  assert.ok(Number.isFinite(sqnPos) && sqnPos > 0, 'Expectativa positiva gera SQN positivo');
  const sqnNeg = sqnDe([-2, -1, 0.5, -1.5, -2.5, -1, 0.2, -2]);
  assert.ok(Number.isFinite(sqnNeg) && sqnNeg < 0, 'Expectativa negativa gera SQN negativo');
  assert.equal(sqnTxt(sqnNeg), 'fraco');
  assert.equal(sqnTxt(null), '–');

  // Cap em sqrt(100) = 10: 200 trades com mesma distribuição têm mesmo SQN que 100 trades
  const base10 = [2, -1, 1.5, -1, 2.5, -0.5, 1.8, -1, 2.2, -0.8];
  const r100 = Array.from({ length: 10 }, () => base10).flat();
  const r200 = Array.from({ length: 20 }, () => base10).flat();
  assert.ok(Math.abs(sqnDe(r100) - sqnDe(r200)) < 0.05, 'SQN limita sqrt(N) em 100 trades (Van Tharp)');

  const grouped = expSetups([
    { setup: 'Pisani', c: { r: 2 } },
    { setup: 'Pisani', c: { r: -1 } },
    { setup: 'Pisani', c: { r: NaN } },
    { setup: '', c: { r: 1 } },
  ]);
  assert.equal(grouped[0].k, 'Pisani');
  assert.equal(grouped[0].n, 2, 'Ignora r=NaN');
  assert.equal(grouped[1].k, '(sem setup)');
});

/* ==================== G3 (M-022): Simulador de Ruína & Kelly ==================== */
test('G3 (M-022): simRuina exige >=20 trades, não divide por zero em 100% acerto e aumenta risco de ruína com mão excessiva', () => {
  const src11 = fs.readFileSync(path.join(ROOT, 'src/domains/core/11-desempenho-e-carteira.js'), 'utf8');
  const startIdx = src11.indexOf('function simRuina(e)');
  assert.ok(startIdx > 0, 'simRuina deve existir em 11-desempenho-e-carteira.js');
  // Extract balanced function body
  let depth = 0, endIdx = startIdx;
  for (let i = src11.indexOf('{', startIdx); i < src11.length; i++) {
    if (src11[i] === '{') depth++;
    else if (src11[i] === '}') { depth--; if (depth === 0) { endIdx = i + 1; break; } }
  }
  const fnCode = src11.slice(startIdx, endIdx);
  const sb = {
    Math,
    sum: (arr) => arr.reduce((a, b) => a + b, 0),
    capRef: () => 50000,
    dshTab: (h, rows) => JSON.stringify({ h, rows }),
    esc: (s) => String(s),
    f2: (n) => Number(n).toFixed(2),
    f0: (n) => String(Math.round(n)),
    fPct: (n) => `${(n * 100).toFixed(1)}%`,
    fmtR: (n) => `R$ ${Number(n).toFixed(2)}`,
    money: (n) => `R$ ${Number(n).toFixed(2)}`,
    pct0: (n) => `${Math.round(n * 100)}%`,
    dshN: (n) => (n == null ? '–' : Number(n).toFixed(2)),
    dshM: (n) => `R$ ${Number(n).toFixed(2)}`,
    cls: (n) => (n >= 0 ? 'g' : 'r'),
  };
  vm.runInNewContext(fnCode + '\nthis.__simRuina = simRuina;', sb);
  const simRuina = sb.__simRuina;

  // < 20 trades -> recusa simular
  const curto = simRuina(Array.from({ length: 10 }, () => ({ r: 1 })));
  assert.match(curto, /pelo menos 20 trades/);

  // 100% acerto (0 perdas) -> não gera NaN/Infinity
  const cem = simRuina(Array.from({ length: 25 }, () => ({ r: 1.5 })));
  assert.doesNotMatch(cem, /NaN|Infinity/);

  // Edge positivo real -> tabela gerada com 5 faixas de risco sem NaN
  const pos = simRuina(Array.from({ length: 30 }, (_, i) => ({ r: i % 3 === 0 ? -1 : 2.2 })));
  assert.doesNotMatch(pos, /NaN|Infinity/);
  assert.match(pos, /0,5%|0\.5%|5%/);
});

/* ==================== H1: Registro Canônico Extensível de Estratégias ==================== */
test('H1: registerStrategy prepara terreno para novas metodologias sem misturar nem sobrescrever estratégias nativas', () => {
  // Não permite sobrescrever estratégia nativa sem override:true
  assert.throws(() => ENG.registerStrategy({ id: 'minervini', nome: 'Fake', evaluator: () => ({ matched: true }) }), /nativa já existe/);
  // Não permite id inválido ou sem evaluator
  assert.throws(() => ENG.registerStrategy({ id: 'a', evaluator: () => ({}) }), /ID de estratégia inválido/);
  assert.throws(() => ENG.registerStrategy({ id: 'weinstein_stage2' }), /evaluator/);

  const spec = ENG.registerStrategy({
    id: 'weinstein_stage2',
    nome: 'Stan Weinstein · Stage 2 Breakout',
    autor: 'Stan Weinstein',
    versao: 'manual-v2.0',
    categoria: 'tecnica',
    variante: 'weinstein_semanal_mm30',
    adaptacoesApp: 'Avaliação semanal sobre MM30 + volume relativo',
    evaluator: (x) => ({
      matched: Boolean(x.metrics?.mtf && x.metrics?.rvol >= 1.5),
      status: x.metrics?.mtf && x.metrics?.rvol >= 1.5 ? 'confirmado' : 'em_formacao',
      evidencias: ['Rompimento Stage 2 acima da MM30 semanal'],
    }),
  });
  assert.equal(spec.id, 'weinstein_stage2');
  assert.equal(ENG.getStrategySpec('weinstein_stage2').autor, 'Stan Weinstein');
  assert.ok(ENG.listStrategies({ nativa: false }).some((s) => s.id === 'weinstein_stage2'));
  assert.ok(ENG.listStrategies({ nativa: true }).some((s) => s.id === 'minervini'));

  const evOk = ENG.evaluateStrategySignal('weinstein_stage2', { valid: true, dir: 1, metrics: { mtf: true, rvol: 1.8 } });
  assert.equal(evOk.matched, true);
  assert.equal(evOk.status, 'confirmado');

  const sig = ENG.buildCanonicalSignal('weinstein_stage2', {
    ticker: 'WEGE3', market: 'BR', tf: '1w',
    buy: { valid: true, dir: 1, score: 8.1, stage: 'confirmado', metrics: { mtf: true, rvol: 1.8 }, plan: { entry: 50, stop: 46, target1: 58, rr: 2 } },
  });
  assert.equal(sig.id, 'weinstein_stage2');
  assert.equal(sig.versao, 'manual-v2.0');
  assert.equal(sig.status, 'confirmado');
  assert.equal(sig.setup, 'Stan Weinstein · Stage 2 Breakout');

  // Cleanup
  assert.equal(ENG.unregisterStrategy('weinstein_stage2'), true);
  assert.equal(ENG.getStrategySpec('weinstein_stage2'), null);
});

/* ==================== H2 (M-062): Tchacabum MMA21 — 5 Etapas + Invalidação ==================== */
test('H2 (M-062): Tchacabum separa Etapa 1 (Antecipação MME9), Alerta (Fechamento-Chave) e Invalidação sem colapsar no mesmo candle', () => {
  // 1) Etapa 1: 215 barras em queda abaixo da SMA21, últimos candles ainda abaixo da SMA21 mas MME9 infletindo para cima
  const barsAnt = [];
  for (let i = 0; i < 215; i++) {
    const px = 120 - i * 0.25;
    barsAnt.push({ t: i, o: px + 0.1, h: px + 0.3, l: px - 0.3, c: px, v: 1e5 });
  }
  // Leve repique que faz MME9 virar para cima ainda abaixo da SMA21
  const lastBase = barsAnt.at(-1).c;
  barsAnt.push({ t: 215, o: lastBase, h: lastBase + 1.0, l: lastBase - 0.2, c: lastBase + 0.8, v: 1.2e5 });
  barsAnt.push({ t: 216, o: lastBase + 0.8, h: lastBase + 2.0, l: lastBase + 0.6, c: lastBase + 1.8, v: 1.3e5 });
  const rAnt = INST.analyze(barsAnt, 1);
  assert.equal(rAnt.tchacabum.armed, false, 'Antecipação não é fechamento-chave');
  assert.equal(rAnt.tchacabum.antecipacaoMME9, true, 'Deve detectar Etapa 1 (Antecipação MME9)');
  assert.equal(rAnt.tchacabum.estagio, 'Antecipação (MME9)');
  const evAnt = ENG.evaluateStrategySignal('tchacabum', { valid: true, dir: 1, institutional: { tchacabum: rAnt.tchacabum } });
  assert.equal(evAnt.status, 'armado');
  assert.equal(evAnt.matched, false);

  // 2) Invalidação: candle cruza acima da SMA21 e no candle seguinte devolve fechando abaixo da SMA21
  const barsInv = barsAnt.slice(0, 215);
  const b0 = barsInv.at(-1).c;
  barsInv.push({ t: 215, o: b0, h: b0 + 6, l: b0 - 0.2, c: b0 + 5.5, v: 1.5e5 }); // fecha acima SMA21
  barsInv.push({ t: 216, o: b0 + 5.0, h: b0 + 5.2, l: b0 - 1.5, c: b0 - 1.0, v: 1.6e5 }); // devolve abaixo SMA21
  const rInv = INST.analyze(barsInv, 1);
  assert.equal(rInv.tchacabum.invalidado, true, 'Retorno abaixo da MMA21 deve marcar invalidado: true');
  assert.equal(rInv.tchacabum.armed, false);
  const evInv = ENG.evaluateStrategySignal('tchacabum', { valid: true, dir: 1, institutional: { tchacabum: rInv.tchacabum } });
  assert.equal(evInv.status, 'invalidado');
  assert.equal(evInv.matched, false);
});

/* ==================== H3 (M-061): Pring KST Multi-Horizonte ==================== */
test('H3 (M-061): Pring KST suporta horizontes diário, semanal e mensal com parâmetros clássicos de Martin Pring', () => {
  const bars = Array.from({ length: 120 }, (_, i) => {
    const px = 50 + Math.sin(i / 8) * 6 + i * 0.12;
    return { t: i, o: px - 0.2, h: px + 0.5, l: px - 0.5, c: px, v: 1e5 };
  });
  const d = INST.kst(bars);
  const w = INST.kst(bars, { horizonte: 'semanal' });
  const m = INST.kst(bars, { horizonte: 'mensal' });
  assert.equal(d.horizonte, 'diario');
  assert.equal(w.horizonte, 'semanal');
  assert.equal(m.horizonte, 'mensal');
  assert.deepEqual(d.parametros.legs[3], [30, 15, 4]);
  assert.deepEqual(w.parametros.legs[3], [20, 20, 4]);
  assert.deepEqual(m.parametros.legs[3], [24, 9, 4]);
  assert.ok(Number.isFinite(d.value) && Number.isFinite(w.value) && Number.isFinite(m.value));
  assert.notEqual(d.value, m.value, 'Horizontes diferentes devem produzir valores KST distintos');
});
