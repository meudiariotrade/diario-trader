'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1544: debateV1013 aceita payload > 28KB e pula fetches redundantes na consolidação (fase=debate)', async () => {
  const { debateV1013 } = await import('../cloudflare/diario-screeners/aurea-debate-v1013.mjs');
  const kv = new Map();
  const env = {
    SCREENER_CACHE: {
      get: async (k) => kv.get(k) ?? null,
      put: async (k, v) => kv.set(k, v),
    },
  };
  let commCalled = 0;
  let rfCalled = 0;
  const rodada = {
    resumo: 'Rodada completa com 8 especialistas sobre MSFT.',
    pareceres: ['graham', 'helmer', 'munger', 'schwartz', 'dalio', 'markowitz', 'dow', 'livermore'].map((id) => ({
      id,
      status: 'parecer',
      argumento: 'Análise independente de ' + id + ' sobre MSFT com dados reais de ROE 34,22% e preço US$ 439,91. ' + 'x'.repeat(2500),
      base: 'SEC EDGAR XBRL 2026-06-30 e Yahoo Finance 2026-12-13',
    })),
  };
  const body = JSON.stringify({
    fase: 'debate',
    modo: 'completo',
    pergunta: 'Áurea, quero uma investigação completa da Microsoft (MSFT).',
    contexto_publico: 'MSFT US$ 439,91 ROE 34,22% ROIC 27,01% FCF 20,19%',
    biblioteca: [],
    rodada,
  });
  assert.ok(body.length > 20000, 'payload grande de 8 especialistas');
  const req = new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-debate', {
    method: 'POST',
    headers: { Origin: 'https://meudiariotrade.github.io', 'Content-Type': 'application/json' },
    body,
  });
  const res = await debateV1013(req, env, {
    auth: async () => 'u1544',
    commoditiesFetch: async () => { commCalled++; throw new Error('não deveria chamar'); },
    jurosFetch: async () => { rfCalled++; throw new Error('não deveria chamar'); },
    generate: async () => ({
      model: 'mock-1544',
      text: JSON.stringify({
        resultado: {
          sintese: 'MSFT mantém rentabilidade estrutural forte (ROE 34,22%, ROIC 27,01%), mas sofre pressão técnica de curto prazo abaixo da MM200.',
          convergencias: [{ ids: ['graham', 'dow'], texto: 'Rentabilidade e margens seguem elevadas segundo SEC EDGAR XBRL.' }],
          divergencias: [{ a: 'graham', b: 'livermore', tese_a: 'Fundamento sólido', tese_b: 'Tendência técnica de baixa', replica: 'Horizontes distintos: longo prazo vs curto prazo.' }],
          alternativo: 'Recuperação rápida se fechar acima de US$ 446,13 com volume.',
          confirmacao: 'Fechamento acima de US$ 446,13 com RVOL >= 1,3x.',
          invalidacao: 'Perda fechada de US$ 435,70 abrindo alvo em US$ 428,17.',
          lacunas: ['Guidance de CAPEX em IA do próximo trimestre'],
        },
      }),
    }),
  });
  assert.equal(res.status, 200);
  assert.equal(commCalled, 0, 'fase=debate não refaz fetch de commodities');
  assert.equal(rfCalled, 0, 'fase=debate não refaz fetch de renda fixa');
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.resultado.sintese, /ROE 34,22%/);
  assert.equal(data.resultado.divergencias.length, 1);
});

test('v1544: aureaConselhoMultiV1530 tem retry, exibe parecer completo e badge sem "análise da imagem" falso', () => {
  const core = fs.readFileSync('src/domains/core/07-conta-e-integracoes.js', 'utf8');
  const layers = fs.readFileSync('src/domains/layers/01-navegacao-e-fluxos.js', 'utf8');
  assert.match(core, /chamarConsolidacao\(1500,80000\)/, 'retry em Load failed / timeout');
  assert.match(core, /fmtParecer1544/, 'formatação completa dos pareceres (resumo + explicação + observar + lacunas)');
  assert.match(core, /expCons1544/, 'convergências, divergências e contraponto da consolidação na resposta');
  assert.match(layers, /M\.imagem \? "análise da imagem" : s\(M\.motivo \|\| "debate do Conselho"\)/, 'badge do Conselho só diz análise da imagem quando há imagem');
});
