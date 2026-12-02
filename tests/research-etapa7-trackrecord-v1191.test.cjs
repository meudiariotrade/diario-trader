const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { executarAtualizacao } = require('../scripts/atualizar-track-record-quant.cjs');

test('v1191: executarAtualizacao preserva pregões passados (imutabilidade) e calcula risco com Selic real', async () => {
  const prevState = {
    mesRef: '2026-12',
    criadaEm: '2026-11-01T12:00:00Z',
    posicoes: [],
    histBench: [
      { d: '2026-11-28', cart: 100.0, ibov: 100.0, cdi: 100.00 },
      { d: '2026-11-29', cart: 101.2, ibov: 100.5, cdi: 100.05 },
      { d: '2026-11-30', cart: 100.8, ibov: 100.1, cdi: 100.10 },
    ],
  };
  const rows = [
    { ticker: 'ITUB4', empresa: 'Itau', setor: 'Bancos', preco: 35, justo: 45, nota: 3.4, roe: 22, pl: 8.5, pvp: 1.7, dy: 6.5, div_liq_ebitda: 0, margem_liq: 20, liquidez: 400e6, mm200: 7, mom: 12, rsi: 54 },
    { ticker: 'EGIE3', empresa: 'Engie', setor: 'Energia', preco: 42, justo: 52, nota: 3.2, roe: 21, roic: 14, pl: 11, pvp: 2.8, dy: 6.5, div_liq_ebitda: 2.2, margem_liq: 24, liquidez: 90e6, mm200: 4, mom: 8, rsi: 50 },
    { ticker: 'WEGE3', empresa: 'WEG', setor: 'Industria', preco: 50, justo: 62, nota: 3.5, roe: 28, roic: 25, pl: 26, pvp: 8.5, dy: 1.6, div_liq_ebitda: -0.2, margem_liq: 17, liquidez: 250e6, mm200: 10, mom: 16, rsi: 58 },
  ];
  const res = await executarAtualizacao({
    dryRun: true,
    prevState,
    rows,
    macro: { brasil: { selic_meta: { valor: 14.75 } } },
    dataRef: '2026-12-01',
    ibovDiaPct: 0.75,
  });
  assert.equal(res.atualizado, true);
  assert.equal(res.out.histBench.length, 4, 'Deve preservar os 3 pregões passados e acrescentar o novo dia');
  assert.deepEqual(res.out.histBench[0], prevState.histBench[0], 'Pregão passado deve ser imutável');
  assert.deepEqual(res.out.histBench[1], prevState.histBench[1], 'Pregão passado deve ser imutável');
  assert.equal(res.out.selicRef, 14.75);
  assert.ok(res.out.bench.volAnualPct != null && res.out.bench.volAnualPct >= 0);
});

test('v1191: workflow quant-track-record.yml existe, roda seg-sex e tem zero Supabase', () => {
  const yml = fs.readFileSync('.github/workflows/quant-track-record.yml', 'utf8');
  assert.match(yml, /cron:\s*'50 21 \* \* 1-5'/);
  assert.match(yml, /atualizar-track-record-quant\.cjs/);
  assert.doesNotMatch(yml, /supabase/i);
});
