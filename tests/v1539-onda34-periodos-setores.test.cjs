'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('Ondas 3/4.1: TTM é padrão na Investigação Áurea e Graham, com rótulo explícito em fallback DFP anual', async () => {
  const invSrc = fs.readFileSync(path.join(ROOT, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');
  assert.match(invSrc, /roe:\s*num\(scr\?\.roe\)\s*\?\?\s*roe/);
  assert.match(invSrc, /DFP anual \$\{ultAno\} \(sem TTM disponível\)/);

  const { enriquecerCvmV1053 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const perfilComTtm = {
    market: 'BR',
    classe: 'ACAO',
    dados: [{ id: 'lpa', valor: 5.5, periodo: '12M (TTM)' }],
    metricas: { preco_referencia: 40, lpa: 5.5, vpa: 20, dpa_12m: 3.2, roe: 27.5, pl: 7.27, pvp: 2.0 },
    valuationInput: { preco_referencia: 40, lpa: 5.5, vpa: 20, dpa_12m: 3.2 },
    lacunas: [],
  };
  const cvmAnual = {
    ano: '2025', competencia: '2025-12-31', fonte: 'CVM DFP',
    lpa: 4.1, vpa: 18.0, dpa: 2.0, roe_cvm: 22.8,
    payout_medio_5a: 45, cagr_receita_3a: 10, cagr_lucro_3a: 12, cagr_receita_5a: 9,
    divida_liquida: 100, divida_liquida_pl: 0.2, dividendos_anuais: [], serie: [],
  };
  const outTtm = enriquecerCvmV1053(perfilComTtm, cvmAnual);
  assert.equal(outTtm.metricas.lpa, 5.5, 'TTM existente não deve ser sobrescrito por DFP anual');
  assert.equal(outTtm.metricas.roe, 27.5, 'ROE TTM não deve ser sobrescrito por DFP anual');

  const perfilSemTtm = {
    market: 'BR', classe: 'ACAO', dados: [],
    metricas: { preco_referencia: 40 },
    valuationInput: { preco_referencia: 40 },
    lacunas: [],
  };
  const outFb = enriquecerCvmV1053(perfilSemTtm, cvmAnual);
  assert.equal(outFb.metricas.lpa, 4.1, 'fallback DFP anual deve preencher LPA ausente');
  const dadoLpa = outFb.dados.find((d) => d.id === 'lpa');
  assert.match(dadoLpa.periodo, /DFP anual 2025 \(sem TTM disponível\)/);
});

test('Ondas 3/4.2: Margem de Segurança padronizada ((Justo - Preço)/Justo) em Investigação, Research Motores e Calculadora', () => {
  const invSrc = fs.readFileSync(path.join(ROOT, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');
  assert.match(invSrc, /res\.margem\s*=\s*round\(\(\(res\.justo\s*-\s*res\.preco\)\s*\/\s*res\.justo\)\s*\*\s*100/);

  const motSrc = fs.readFileSync(path.join(ROOT, 'cloudflare/diario-screeners/research-motores-v1292.mjs'), 'utf8');
  assert.match(motSrc, /const desconto\s*=\s*justo\s*>\s*0\s*&&\s*preco\s*>\s*0\s*\?\s*r2\(\(\(justo\s*-\s*preco\)\s*\/\s*justo\)\s*\*\s*100/);
  assert.match(motSrc, /if\s*\(!banco\s*&&\s*fcf\s*!==\s*null\s*&&\s*fcf\s*<\s*0\)/);

  const plusSrc = fs.readFileSync(path.join(ROOT, 'src/analysis/analises-plus.js'), 'utf8');
  // v1754: a nota nasce no motor único; o corte do FCF yield fora da faixa continua lá.
  assert.match(fs.readFileSync(path.join(ROOT, 'src/analysis/screeners-inteligencia.js'), 'utf8'), /Math\.abs\(v\('fcf_yield'\)\)>50\?null/);
});

test('Ondas 3/4.3: atualizar-fiis.mjs lê NTN-B dinamicamente de dados-publicos/ntnb-tesouro.json', () => {
  const fiiSrc = fs.readFileSync(path.join(ROOT, 'scripts/atualizar-fiis.mjs'), 'utf8');
  assert.match(fiiSrc, /function lerNtnbRef\(\)/);
  assert.match(fiiSrc, /ntnb-tesouro\.json/);
});
