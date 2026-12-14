'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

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

/* ==================== J1-A (M-013): pCore — Regras de Parar do Dia ==================== */
test('J1-A (M-013): pCore dispara 2 stops seguidos, perda diária, devolução de 50% do lucro, meta diária e limite de trades', () => {
  const src02 = fs.readFileSync(path.join(ROOT, 'src/domains/core/02-estado-e-persistencia.js'), 'utf8');
  const pCoreCode = extractBalanced(src02, 'function pCore(e, t)');

  function runPCore(trades, totalPl, cfg = {}, opts = {}) {
    const sb = {
      Math,
      Number,
      S: {
        prop: opts.prop || {},
        days: opts.days || {},
      },
      loc: () => '2026-12-14T11:00:00',
      gv: (_sec, key, def) => (opts.gv && key in opts.gv ? opts.gv[key] : def),
      trCfg: () => ({
        on: 1,
        perdaDia: 0,
        meta: 0,
        maxTr: 0,
        maxStops: 2,
        lucro: 1,
        turno: 0,
        ...cfg,
      }),
      limPerda: () => 0,
      turnoNv: () => 'g',
      TH: {},
      tcod: () => '',
      abertosHoje: () => opts.abertosHoje || 0,
      emBRL: (v) => v,
      moedaT: () => 'BRL',
      money: (v) => `R$ ${Number(v).toFixed(2)}`,
    };
    vm.runInNewContext(`${pCoreCode}\nthis.__pCore = pCore;`, sb);
    return sb.__pCore(trades, totalPl);
  }

  // 1) Estado liberado (abaixo de todos os limites): lim = 10000 * 2% * 3 = 600
  const ok = runPCore(
    [{ dt: '2026-12-14T10:00', c: { pl: -150 } }],
    -150,
    { maxTr: 5, perdaDia: 600, meta: 1000 }
  );
  assert.equal(ok.lim, 600);
  assert.equal(ok.seq, 1);
  assert.deepEqual(Array.from(ok.mot), [], 'Abaixo de todos os limites deve ficar liberado');

  // 2) 2 stops seguidos
  const doisStops = runPCore(
    [
      { dt: '2026-12-14T09:30', c: { pl: 100 } },
      { dt: '2026-12-14T10:00', c: { pl: -120 } },
      { dt: '2026-12-14T10:30', c: { pl: -130 } },
    ],
    -150,
    { maxTr: 5, perdaDia: 600, maxStops: 2 }
  );
  assert.equal(doisStops.seq, 2);
  assert.ok(doisStops.mot.some((m) => /2 stops seguidos/.test(m)), 'Deve travar em 2 stops seguidos');

  // 2b) Ganho após 2 stops zera a sequência de stops seguidos
  const recuperou = runPCore(
    [
      { dt: '2026-12-14T09:30', c: { pl: -100 } },
      { dt: '2026-12-14T10:00', c: { pl: -100 } },
      { dt: '2026-12-14T10:30', c: { pl: 120 } },
    ],
    -80,
    { maxTr: 5, perdaDia: 600, maxStops: 2 }
  );
  assert.equal(recuperou.seq, 0);
  assert.ok(!recuperou.mot.some((m) => /stops seguidos/.test(m)));

  // 3) Perda diária no limite
  const perdaLim = runPCore(
    [{ dt: '2026-12-14T10:00', c: { pl: -600 } }],
    -600,
    { maxTr: 5, perdaDia: 600 }
  );
  assert.ok(perdaLim.mot.some((m) => /perda diária no limite/.test(m)), 'Deve travar ao atingir perda diária');

  // 4) Devolução de 50% do lucro do dia (pico >= 0.5*lim = 300; f <= 0.5*pico)
  const devLucro = runPCore(
    [
      { dt: '2026-12-14T09:30', c: { pl: 400 } }, // pico = 400 >= 300
      { dt: '2026-12-14T10:15', c: { pl: -220 } }, // f = 180 <= 200
    ],
    180,
    { maxTr: 5, perdaDia: 600, lucro: 1 }
  );
  assert.equal(devLucro.pico, 400);
  assert.ok(
    devLucro.mot.some((m) => /devolveu metade do lucro do dia/.test(m)),
    'Deve travar ao devolver metade do lucro do dia'
  );

  // 5) Meta diária atingida
  const bateuMeta = runPCore(
    [{ dt: '2026-12-14T10:00', c: { pl: 1000 } }],
    1000,
    { maxTr: 5, perdaDia: 600, meta: 1000 }
  );
  assert.ok(bateuMeta.mot.some((m) => /bateu a meta do dia/.test(m)), 'Deve travar ao atingir meta diária');

  // 6) Limite máximo de trades no dia contando abertosHoje
  const maxTrades = runPCore(
    [
      { dt: '2026-12-14T09:30', c: { pl: 50 } },
      { dt: '2026-12-14T10:00', c: { pl: 50 } },
    ],
    100,
    { maxTr: 3, perdaDia: 600 },
    { abertosHoje: 1 }
  );
  assert.equal(maxTrades.ntr, 3);
  assert.ok(maxTrades.mot.some((m) => /3 trades no dia/.test(m)), 'Deve contar trades abertos no limite diário');
});

/* ==================== J1-B (M-021): Multiplicador de Mão por Setup (SQN) ==================== */
test('J1-B (M-021): msMult aplica todas as 6 faixas (0.25/0.5/0.75/1/1.25/1.5), trava >=20 trades e integra em qtdSugerida', () => {
  const src09 = fs.readFileSync(path.join(ROOT, 'src/domains/core/09-operacoes-e-estudos.js'), 'utf8');
  const msSetupsCode = extractBalanced(src09, 'function msSetups()');
  const msMultCode = extractBalanced(src09, 'function msMult(e)');
  const msDeCode = extractBalanced(src09, 'function msDe(e)');

  // Extrai também o wrapper real de qtdSugerida imediatamente após msDe
  const idxAfterMsDe = src09.indexOf('function msDe(e)');
  const idxWrap = src09.indexOf('const e = qtdSugerida;', idxAfterMsDe);
  assert.ok(idxWrap > 0, 'Wrapper qtdSugerida deve existir em 09-operacoes-e-estudos.js');
  const wrapStart = src09.lastIndexOf('{', idxWrap);
  let depth = 0;
  let wrapEnd = wrapStart;
  for (let i = wrapStart; i < src09.length; i++) {
    if (src09[i] === '{') depth++;
    else if (src09[i] === '}') {
      depth--;
      if (depth === 0) {
        wrapEnd = i + 1;
        break;
      }
    }
  }
  const wrapCode = src09.slice(wrapStart, wrapEnd);

  const mockSetups = [
    { k: 'Novo', n: 19, exp: 0.8, sqn: 4.0 },
    { k: 'Ruim', n: 25, exp: -0.15, sqn: -1.2 },
    { k: 'Fraco', n: 25, exp: 0.2, sqn: 1.2 },
    { k: 'Medio', n: 25, exp: 0.3, sqn: 1.8 },
    { k: 'Bom', n: 25, exp: 0.4, sqn: 2.5 },
    { k: 'Excelente', n: 30, exp: 0.6, sqn: 3.8 },
    { k: 'Soberbo', n: 40, exp: 0.9, sqn: 5.4 },
  ];

  const sb = {
    Math,
    String,
    S: { trades: [] },
    calc: (t) => t.c,
    expSetups: () => mockSetups,
    f2: (n) => Number(n).toFixed(2),
    sqnTxt: (v) => (v >= 5 ? 'soberbo' : v >= 3 ? 'excelente' : v >= 2 ? 'bom' : 'fraco'),
    qtdSugerida: () => ({ risco: 1000, porUn: 100, q: 10, pct: 1.0, semCap: false }),
  };

  vm.runInNewContext(
    `${msSetupsCode}\n${msMultCode}\n${msDeCode}\n${wrapCode}\nthis.__msMult = msMult; this.__msDe = msDe; this.__qtd = qtdSugerida;`,
    sb
  );

  // 1) Trava < 20 trades mantém mão neutra (1x)
  const r19 = sb.__msMult(mockSetups[0]);
  assert.equal(r19.m, 1);
  assert.match(r19.nota, /19 de 20/);

  // 2) Expectativa negativa/zero -> 0.25x (pausar)
  const rNeg = sb.__msMult(mockSetups[1]);
  assert.equal(rNeg.m, 0.25);
  assert.equal(rNeg.r, 1);
  assert.match(rNeg.tag, /pausar/);

  // 3) As 5 faixas SQN positivas
  assert.equal(sb.__msMult(mockSetups[2]).m, 0.5);
  assert.equal(sb.__msMult(mockSetups[3]).m, 0.75);
  assert.equal(sb.__msMult(mockSetups[4]).m, 1);
  assert.equal(sb.__msMult(mockSetups[5]).m, 1.25);
  assert.equal(sb.__msMult(mockSetups[6]).m, 1.5);

  // 4) Integração real com qtdSugerida (ajusta risco, quantidade q e pct)
  const qSoberbo = sb.__qtd({ setup: 'Soberbo' });
  assert.equal(qSoberbo.risco, 1500);
  assert.equal(qSoberbo.q, 15);
  assert.equal(qSoberbo.pct, 1.5);

  const qRuim = sb.__qtd({ setup: 'Ruim' });
  assert.equal(qRuim.risco, 250);
  assert.equal(qRuim.q, 2); // Math.floor(250/100)
  assert.equal(qRuim.pct, 0.25);

  const qNovo = sb.__qtd({ setup: 'Novo' });
  assert.equal(qNovo.risco, 1000);
  assert.equal(qNovo.q, 10);
});

/* ==================== J1-C (M-022): simRuina, Kelly=0/negativo, Monotonia e simGestao ==================== */
test('J1-C (M-022): simRuina valida Kelly negativo, monotonia do risco de ruína e simGestao corta stops excedentes no dia', () => {
  const src11 = fs.readFileSync(path.join(ROOT, 'src/domains/core/11-desempenho-e-carteira.js'), 'utf8');
  const simResCode = extractBalanced(src11, 'function simRes(e)');
  const simGestaoCode = extractBalanced(src11, 'function simGestao(e)');
  const simRuinaCode = extractBalanced(src11, 'function simRuina(e)');

  let lastTableRows = null;
  const sb = {
    Math,
    Number,
    String,
    Object,
    sum: (arr) => arr.reduce((a, b) => a + b, 0),
    capRef: () => 100000,
    dshTab: (h, rows) => {
      lastTableRows = { h, rows };
      return JSON.stringify({ h, rows });
    },
    esc: (s) => String(s),
    f2: (n) => Number(n).toFixed(2),
    f0: (n) => String(Math.round(n)),
    fPct: (n) => `${(n * 100).toFixed(1)}%`,
    fmtR: (n) => `R$ ${Number(n).toFixed(2)}`,
    money: (n) => `R$ ${Number(n).toFixed(2)}`,
    pct0: (n) => `${Math.round(n * 100)}%`,
    dshN: (n, d = 2) => (n == null ? '–' : Number(n).toFixed(d)),
    dshM: (n) => `R$ ${Number(n).toFixed(2)}`,
    cls: (n) => (n >= 0 ? 'g' : 'r'),
  };

  vm.runInNewContext(
    `${simResCode}\n${simGestaoCode}\n${simRuinaCode}\nthis.__simRuina = simRuina; this.__simGestao = simGestao; this.__simRes = simRes;`,
    sb
  );

  // 1) Payoff / edge negativo -> Kelly exibido como "negativo" e alerta de falta de vantagem
  const tradesNeg = Array.from({ length: 30 }, (_, i) => ({ r: i % 3 === 0 ? 0.8 : -1.0 }));
  const htmlNeg = sb.__simRuina(tradesNeg);
  assert.match(htmlNeg, /Kelly \(o máximo teórico\): <b>negativo<\/b>/);
  assert.match(htmlNeg, /não tem vantagem/);
  assert.doesNotMatch(htmlNeg, /NaN|Infinity/);

  // 2) Edge levemente positivo (50% acerto, payoff 1.15) -> Kelly > 0 e risco de ruína monotônico não-decrescente de 0,5% a 5%
  const tradesMod = Array.from({ length: 40 }, (_, i) => ({ r: i % 2 === 0 ? 1.15 : -1.0 }));
  const htmlMod = sb.__simRuina(tradesMod);
  assert.doesNotMatch(htmlMod, /NaN|Infinity/);
  // Kelly teórico = 0.5 - 0.5/1.15 = 0.0652 -> 6.5%; meia Kelly cap em 2.0%
  assert.match(htmlMod, /Kelly \(o máximo teórico\): <b>6\.5%<\/b>/);
  assert.match(htmlMod, /metade disso: <b>2\.0%<\/b>/);

  // Extrai percentuais de "Perder metade da conta" (3ª coluna) nas 5 faixas [0.5%, 1%, 2%, 3%, 5%]
  const ruinPcts = lastTableRows.rows.map((rowHtml) => {
    const matches = [...rowHtml.matchAll(/<td[^>]*>(\d+)%<\/td>/g)];
    assert.ok(matches.length >= 2, `Linha deveria conter q20 e rz: ${rowHtml}`);
    return { q20: Number(matches[0][1]), rz: Number(matches[1][1]) };
  });
  assert.equal(ruinPcts.length, 5);
  for (let i = 1; i < ruinPcts.length; i++) {
    assert.ok(
      ruinPcts[i].q20 >= ruinPcts[i - 1].q20,
      `Queda 20% deve crescer monotonicamente: ${JSON.stringify(ruinPcts)}`
    );
    assert.ok(
      ruinPcts[i].rz >= ruinPcts[i - 1].rz,
      `Risco de ruína deve crescer monotonicamente: ${JSON.stringify(ruinPcts)}`
    );
  }
  assert.ok(ruinPcts[4].q20 > ruinPcts[0].q20, 'Risco 5% deve ter queda 20% estritamente maior que risco 0,5%');

  // 3) simGestao: parar depois de 1 ou 2 stops no dia elimina stops em cascata no mesmo dia
  const seqDias = [
    // Dia 1: 4 stops seguidos (-100 cada = -400 real)
    { d: '2026-12-01', v: -100 },
    { d: '2026-12-01', v: -100 },
    { d: '2026-12-01', v: -100 },
    { d: '2026-12-01', v: -100 },
    // Dia 2: ganho limpo (+500)
    { d: '2026-12-02', v: 500 },
  ];
  const htmlGest = sb.__simGestao(seqDias);
  assert.doesNotMatch(htmlGest, /NaN|Infinity/);
  const rowReal = lastTableRows.rows.find((r) => r.includes('Sem regra (real)'));
  const rowStop1 = lastTableRows.rows.find((r) => r.includes('Parar depois de 1 stop(s) no dia'));
  const rowStop2 = lastTableRows.rows.find((r) => r.includes('Parar depois de 2 stop(s) no dia'));
  const rowMeia = lastTableRows.rows.find((r) => r.includes('Metade da mão depois de uma perda no dia'));
  assert.ok(rowReal && rowReal.includes('R$ 100.00'), `Real deveria somar +100: ${rowReal}`);
  assert.ok(rowStop1 && rowStop1.includes('R$ 400.00'), `Parar após 1 stop deveria somar +400 (-100 + 500): ${rowStop1}`);
  assert.ok(rowStop2 && rowStop2.includes('R$ 300.00'), `Parar após 2 stops deveria somar +300 (-200 + 500): ${rowStop2}`);
  assert.ok(rowMeia && rowMeia.includes('R$ 250.00'), `Meia mão pós-perda deveria somar +250 (-100 -50 -50 -50 + 500): ${rowMeia}`);
});
