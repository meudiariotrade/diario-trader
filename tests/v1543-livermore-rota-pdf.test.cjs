'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function carregarInvestigacao() {
  const src = fs.readFileSync('src/shared/aurea-investigacao-v1407.js', 'utf8');
  const store = new Map();
  const ctx = {
    window: {},
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    console,
    Date,
    Math,
    JSON,
    Intl,
    URL,
    setTimeout,
    clearTimeout,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.DiarioAureaInvestigacao;
}

function carregarAureaRota() {
  const s = fs.readFileSync('src/domains/core/07-conta-e-integracoes.js', 'utf8');
  const part = s.slice(s.indexOf('// v1016 — simulação'), s.indexOf('const AUREA_METODO_V1007'));
  const ctx = { console, Date, Math, Set, Map, Array, Object, RegExp, Number, String };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(part, ctx);
  return ctx.aureaRota;
}

function carregarPesquisaPDF() {
  const src = fs.readFileSync('src/analysis/pesquisa-pdf.js', 'utf8');
  const ctx = {
    window: {},
    document: {},
    console,
    Date,
    Math,
    JSON,
    Intl,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Set,
    Map,
    Blob: function () {},
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.DiarioPesquisaPDF;
}

test('v1543: ehPerguntaInvestigacaoChat não sequestra Livermore nem ticker B3 minúsculo', () => {
  const inv = carregarInvestigacao();
  assert.equal(inv.ehPerguntaInvestigacaoChat('Livermore análise bbas3'), false);
  assert.equal(inv.ehPerguntaInvestigacaoChat('analise bbas3'), false);
  assert.equal(inv.ehPerguntaInvestigacaoChat('análise técnica petr4'), false);
  assert.equal(inv.ehPerguntaInvestigacaoChat('Schwartz cenário do dólar hoje'), false);
  assert.equal(inv.ehPerguntaInvestigacaoChat('Quais ações estão em crescimento recorrente?'), true);
});

test('v1543: aureaRota direciona "Livermore análise bbas3" para Livermore com BBAS3', () => {
  const aureaRota = carregarAureaRota();
  const r1 = aureaRota('Livermore análise bbas3');
  assert.equal(r1.id, 'livermore');
  assert.deepEqual([...r1.tickers], ['BBAS3']);

  const r2 = aureaRota('Livermore, analise bbas3 lucro e dividendo');
  assert.equal(r2.id, 'livermore');
  assert.deepEqual([...r2.tickers], ['BBAS3']);

  const r3 = aureaRota('Dow Jones caiu hoje com juros americanos');
  assert.notEqual(r3.id, 'dow');
});

test('v1543: PDF técnico do Livermore remove tabelas de debug/auditoria e gera painel técnico limpo', () => {
  const pdf = carregarPesquisaPDF();
  const rawMd = [
    '# Dados e cálculos',
    '',
    '### Indicadores (motor central)',
    'Último candle fechado: 11/12/2026.',
    '| Indicador | Valor | Fonte |',
    '|---|---|---|',
    '| IFR | 48,18 | https://query1.finance.yahoo.com/v8/finance/chart/BBAS3.SA?range=2y&interval=1d |',
    '_Assinatura da série: ic1531-abc123 · atualizado em 2026-12-13._',
    '',
    '### Fibonacci rotulado',
    '| Tipo | Nível | Preço | Fórmula |',
    '|---|---|---|---|',
    '| retração | 38,2% | R$ 19,48 | B + ΔAB × 0,382 |',
    '',
    '### Fibonacci do motor central (âncoras A/B/C)',
    '| Tipo | Nível | Preço | Fórmula |',
    '|---|---|---|---|',
    '| retração | 38,2% | R$ 16,23 | B + ΔAB × 0,382 |',
    '',
    '### Conferência entre módulos',
    '| Indicador | Status | Explicação |',
    '|---|---|---|',
    '| Fibonacci A/B | diverge | motor central={"A":18.600000381469727,"B":14.770000457763672} |',
    '',
    '### Contexto para estruturação com opções',
    '| Referência | Nível |',
    '|---|---|',
    '| Gatilho | R$ 16,08 |',
    '',
    'Data dos dados: 11/12/2026.',
  ].join('\n');

  const limpo = pdf.sanitizarDetalhesTecnicosV1543(rawMd);
  assert.doesNotMatch(limpo, /Indicadores \(motor central\)/i);
  assert.doesNotMatch(limpo, /Fibonacci rotulado/i);
  assert.doesNotMatch(limpo, /Fibonacci do motor central/i);
  assert.doesNotMatch(limpo, /Conferência entre módulos/i);
  assert.doesNotMatch(limpo, /query1\.finance\.yahoo\.com/i);
  assert.doesNotMatch(limpo, /"A":18\.6/);
  assert.doesNotMatch(limpo, /Assinatura da série/i);
  assert.match(limpo, /Contexto para estruturação com opções/);
  assert.match(limpo, /Data dos dados: 11\/12\/2026/);

  const resumo = pdf.resumoTecnicoLivermoreV1543([
    {
      chart: { ticker: 'BBAS3' },
      bundle: {
        ticker: 'BBAS3',
        central: { ultimoCandle: '2026-12-11', preco: 15.3 },
        analysis: {
          price: 15.3,
          metrics: { sma20: 15.86, sma50: 17.56, sma200: 19.65, sma10w: 16.5, sma40w: 19.2, rsi14: 48.2, atr14: 0.42, rvol: 0.88 },
          structure: { dow: { primaryTrend: 'baixa' }, impulseCorrection: { phase: 'correcao' } },
          fib: {
            structuralRetracement: {
              anchors: { A: { price: 24.97, time: 1747008000 }, B: { price: 16.08, time: 1762041600 } },
              levels: [
                { ratio: 0.382, label: '38,2%', price: 19.48 },
                { ratio: 0.5, label: '50,0%', price: 20.53 },
                { ratio: 0.618, label: '61,8%', price: 21.57 },
              ],
            },
            projection: {
              ready: true,
              anchors: { C: { price: 16.36, time: 1765065600 } },
              levels: [{ ratio: 1, label: '100%', price: 13.71 }],
            },
          },
        },
        synthesis: {
          rvol: 0.88,
          obvResumo: 'OBV neutro ou divergente nos dois sentidos',
          polaridade: { kind: 'Resistência rompida', price: 16.08 },
          cenarios: {
            comprador: { gatilho: 'Acima de 16,08', alvo: '17,56', invalidacao: 'Abaixo de 14,77' },
            vendedor: { gatilho: 'Abaixo de 14,77', alvo: '13,71', invalidacao: 'Acima de 16,36' },
          },
        },
      },
    },
  ]);

  assert.match(resumo, /### Painel Técnico Objetivo — BBAS3/);
  assert.match(resumo, /MM20 R\$ 15,86 · MM50 R\$ 17,56 · MM200 R\$ 19,65/);
  assert.match(resumo, /IFR 14 \(Wilder\) \| 48,2/);
  assert.match(resumo, /### Níveis de Fibonacci \(Leitura dos Gráficos — BBAS3\)/);
  assert.match(resumo, /\| Retração \| 61,8% \| R\$ 21,57 \|/);
  assert.match(resumo, /\| Projeção \| 100% \| R\$ 13,71 \|/);
  assert.doesNotMatch(resumo, /query1\.finance\.yahoo\.com/);
});
