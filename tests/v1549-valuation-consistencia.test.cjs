'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('v1549: corrigirRelacaoPrecoMediaV1549 impede afirmar preço 439,91 acima da MM200 (448,63)', async () => {
  const { conferirNumerosV1048, corrigirRelacaoPrecoMediaV1549 } = await import('../cloudflare/diario-screeners/aurea-qualidade-v1048.mjs');
  const fonte = '[DOSSIÊ TÉCNICO · MSFT] Fechamento US$ 439,91. Médias simples: MM20 482,09; MM50 511,04; MM200 448,63.';

  const corrigido = conferirNumerosV1048(
    'O preço (439,91 dólares) está abaixo da MM20 (482,09), embora permaneça acima da MM200 (448,63).',
    fonte
  );
  assert.match(corrigido, /abaixo da MM200 \(448,63\)/);
  assert.doesNotMatch(corrigido, /acima da MM200/);

  const fonteAlta = '[DOSSIÊ TÉCNICO · WEGE3] Fechamento R$ 52,00. Médias simples: MM200 45,00.';
  assert.equal(
    corrigirRelacaoPrecoMediaV1549('O ativo segue acima da MM200 (45,00).', fonteAlta),
    'O ativo segue acima da MM200 (45,00).'
  );
});

test('v1549: calcularValuationCenariosV1549 gera 3 cenários DCF + múltiplos de pares para MSFT e respeita bancos', async () => {
  const { calcularValuationCenariosV1549 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const val = calcularValuationCenariosV1549({
    ticker: 'MSFT',
    market: 'US',
    modelo: { tipo: 'software', moeda: 'USD' },
    metricas: {
      preco_referencia: 439.91,
      pl: 22.97,
      forward_pe: 24.59,
      fcf_yield: 1.84,
      revenue_growth_yoy: 17.79,
      eps_growth_yoy: 31.6,
    },
    pares: [
      { ticker: 'AAPL', metricas: { pl: 30.0, forward_pe: 27.0 } },
      { ticker: 'GOOGL', metricas: { pl: 21.0, forward_pe: 19.5 } },
      { ticker: 'ORCL', metricas: { pl: 35.0, forward_pe: 25.0 } },
    ],
  });

  assert.ok(val, 'deve retornar valuation por cenários para MSFT');
  assert.equal(val.preco_atual, 439.91);
  assert.ok(val.fcf_por_acao_implicito > 8 && val.fcf_por_acao_implicito < 8.2);
  assert.equal(val.multiplos_pares.mediana_pl_pares, 30);
  assert.ok(val.dcf_cenarios.pessimista.preco_justo < val.dcf_cenarios.base.preco_justo);
  assert.ok(val.dcf_cenarios.base.preco_justo < val.dcf_cenarios.otimista.preco_justo);

  // Confere fórmula exata de margem de segurança = (Justo - Preço) / Justo
  const base = val.dcf_cenarios.base;
  const msEsperada = Math.round(((base.preco_justo - 439.91) / base.preco_justo) * 10000) / 100;
  assert.ok(Math.abs(base.margem_seguranca_pct - msEsperada) <= 0.05);

  // Bancos nunca recebem DCF industrial
  const banco = calcularValuationCenariosV1549({
    ticker: 'ITUB4',
    market: 'BR',
    modelo: { tipo: 'banco', moeda: 'BRL' },
    metricas: { preco_referencia: 34.0, pl: 8.5, fcf_yield: 5.0 },
    pares: [],
  });
  assert.equal(banco, null);
});

test('v1549: personas reforçadas (Schwartz séries com data, Dalio Máquina Econômica, Livermore pivô B vs alvo)', async () => {
  const { PERSONAS_ESPECIALISTAS_V1534 } = await import('../cloudflare/diario-screeners/economista-v1532.mjs');
  assert.match(PERSONAS_ESPECIALISTAS_V1534.schwartz, /DATA, VALOR e DIREÇÃO/);
  assert.match(PERSONAS_ESPECIALISTAS_V1534.dalio, /Máquina Econômica/);
  assert.match(PERSONAS_ESPECIALISTAS_V1534.dalio, /cadeias de suprimento/);
  assert.match(PERSONAS_ESPECIALISTAS_V1534.livermore, /nunca chame esse preço de alvo de projeção/);
});
