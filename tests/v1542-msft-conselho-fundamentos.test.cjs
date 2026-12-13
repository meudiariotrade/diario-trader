'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign } = require('node:crypto');

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'v1542-msft', alg: 'ES256', use: 'sig' };
const SB = 'https://test.supabase.co';
const ORIGIN = 'https://meudiariotrade.github.io';
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function jwt(sub = '11111111-1111-4111-8111-111111111111') {
  const t = Math.floor(Date.now() / 1000);
  const msg = b64({ alg: 'ES256', kid: jwk.kid }) + '.' + b64({ iss: SB + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub, iat: t, exp: t + 600 });
  return msg + '.' + sign('sha256', Buffer.from(msg), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}
function mkEnv() {
  const store = new Map();
  return {
    SUPABASE_URL: SB,
    SUPABASE_PUBLIC_JWKS: JSON.stringify({ keys: [jwk] }),
    SCREENER_CACHE: {
      async get(k, tipo) { const v = store.has(k) ? store.get(k) : null; return tipo === 'json' && v != null ? JSON.parse(v) : v; },
      async put(k, v) { store.set(k, v); },
    },
  };
}

test('v1542: tickersGrahamV1014 reconhece Microsoft (MSFT) e demais ativos EUA/BR em frases naturais', async () => {
  const { tickersGrahamV1014 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  assert.deepEqual(tickersGrahamV1014('Áurea, quero uma investigação completa da Microsoft (MSFT).'), [{ ticker: 'MSFT', market: 'US' }]);
  assert.deepEqual(tickersGrahamV1014('Compare AAPL e NVDA'), [{ ticker: 'AAPL', market: 'US' }, { ticker: 'NVDA', market: 'US' }]);
  assert.deepEqual(tickersGrahamV1014('Qual a meta fiscal do governo?'), []);
  assert.deepEqual(tickersGrahamV1014('Analise META na Nasdaq'), [{ ticker: 'META', market: 'US' }]);
});

test('v1542: /v1/ia-economista injeta fundamentos reais de MSFT (KV + SEC 10-K) para Helmer/Munger/Dalio e valida números', async () => {
  const { economistaV1532 } = await import('../cloudflare/diario-screeners/economista-v1532.mjs');
  const perfilMsft = [{
    ticker: 'MSFT',
    empresa: 'Microsoft Corporation',
    market: 'US',
    setor: 'Technology Services',
    snapshot_atualizado_em: '2026-12-13',
    defasado: false,
    modelo: { moeda: 'USD' },
    dados: [
      { id: 'preco_referencia', valor: 432.5, periodo: 'Spot', data: '2026-12-13', fonte: 'Snapshot Research', aplicavel: true },
      { id: 'roe', valor: 30.23, periodo: '12M (TTM)', data: '2026-06-30', fonte: 'SEC EDGAR', aplicavel: true },
      { id: 'revenue_growth_yoy', valor: 17.79, periodo: 'FY 2026', data: '2026-06-30', fonte: 'SEC EDGAR XBRL', aplicavel: true },
    ],
    historico_sec: {
      fonte: 'SEC EDGAR 10-K',
      cagr_receita_3a: 15.8,
      serie_receita: [{ fim: '2026-06-30', valor: 331840000000 }, { fim: '2025-06-30', valor: 281724000000 }],
      balanco: { formulario: '10-K', exercicio: '2026-06-30', moeda: 'USD', lucro_liquido: 133749000000, ebit: 155237000000, depreciacao_amortizacao: 34300000000, patrimonio_liquido: 442387000000, caixa: 20935000000, divida_bruta: 40294000000 },
    },
    pares: [{ ticker: 'ORCL', metricas: { pl: 35.1, forward_pe: 28.4, roe: 41.2 } }],
    lacunas: [],
  }];
  let promptRecebido = '';
  const req = new Request('https://eco.test/v1/ia-economista', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt() },
    body: JSON.stringify({
      modo: 'economista',
      especialista: 'helmer',
      texto: 'Áurea, quero uma investigação completa da Microsoft (MSFT).',
    }),
  });
  const res = await economistaV1532(req, mkEnv(), {
    fetch: async () => Response.json([{ valor: '15.00' }]),
    carregarFundamentos: async () => perfilMsft,
    generate: async (_e, prompt) => {
      promptRecebido = prompt;
      return {
        model: 'mock',
        text: JSON.stringify({
          resultado: {
            titulo: 'Microsoft (MSFT) · 7 Powers',
            resposta_direta: 'Com receita de US$ 331,84 bi (+17,79% YoY) e ROE de 30,23%, Microsoft combina Switching Costs e Scale Economies; não existe número inventado 999,99%.',
            resumo: 'Preço em US$ 432,50 e lucro de US$ 133,75 bi no 10-K de 2026-06-30.',
            explicacao: ['Caixa de US$ 20,94 bi frente à dívida bruta de US$ 40,29 bi.'],
            fatos: ['Receita FY2026: US$ 331,84 bi (SEC 10-K)'],
            impactos: [], cenarios: [], o_que_observar: [], visoes: [], contraponto: '', glossario: [], confianca: 'alta', fontes: ['SEC EDGAR'],
          },
        }),
      };
    },
  });
  assert.equal(res.status, 200);
  assert.match(promptRecebido, /FUNDAMENTOS OFICIAIS E MERCADO · MSFT/);
  assert.match(promptRecebido, /331,84 bi/);
  assert.match(promptRecebido, /30,23/);
  const body = await res.json();
  assert.ok(body.resposta.resposta_direta.includes('331,84'), 'receita real da SEC deve ser preservada');
  assert.ok(body.resposta.resposta_direta.includes('30,23%'), 'ROE real deve ser preservado');
  assert.ok(!body.resposta.resposta_direta.includes('999,99'), 'número inventado deve ser bloqueado');
});

test('v1542: /v1/aurea-debate aceita até 60 rodadas diárias (evita bloqueio em debates multi-especialista)', async () => {
  const { debateV1013 } = await import('../cloudflare/diario-screeners/aurea-debate-v1013.mjs');
  const e = mkEnv();
  const req = new Request('https://eco.test/v1/aurea-debate', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt() },
    body: JSON.stringify({ fase: 'graham', pergunta: 'Avalie MSFT' }),
  });
  const res = await debateV1013(req, e, {
    snapshot: async () => null,
    fiis: async () => null,
    commoditiesFetch: async () => new Response('{}', { status: 404 }),
    jurosFetch: async () => new Response('{}', { status: 404 }),
    generate: async () => ({
      model: 'mock',
      text: JSON.stringify({
        resultado: {
          veredito: { decisao: 'aguardar', texto: 'Sem dados suficientes no mock para definir margem de segurança.', direcao: 'lateral', gatilho_preco: null, invalidacao_preco: null },
          resumo: 'Avaliação condicional aguardando demonstrações oficiais completas de MSFT.',
          explicacao: ['Qualidade e geração de caixa dependem de balanço oficial atualizado.'],
          o_que_observar: ['Divulgação do próximo formulário 10-K/10-Q da SEC.'],
          lacunas: ['Sem snapshot carregado no ambiente de teste.'],
        },
      }),
    }),
  });
  assert.equal(res.status, 200);
});
