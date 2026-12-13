'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('v1545: conferirNumerosV1048 reconhece 55,64x intacto e bloqueia cálculo de valuation/margem com premissas ausentes', async () => {
  const { conferirNumerosV1048, bloquearCalculoIncompletoV1545 } = await import('../cloudflare/diario-screeners/aurea-qualidade-v1048.mjs');
  const fonte = 'MSFT ev_fcf=55,64 fcf_yield=1,84 fcf_margin=20,19 preco=439,91';

  // Antes: "55,64x" quebrava em "(nº não conferido),64x"
  const ok = conferirNumerosV1048('O EV/FCF de 55,64x e FCF Yield de 1,84% refletem o preço de US$ 439,91.', fonte);
  assert.equal(ok, 'O EV/FCF de 55,64x e FCF Yield de 1,84% refletem o preço de US$ 439,91.');

  // Cálculo quebrado de DCF/margem (ex.: Dalio inventando FCF e margem de 27%) deve ser bloqueado
  const quebrado = conferirNumerosV1048(
    'Usando FCF de US$ 60 bn e 7,4 bn ações, o preço justo é US$ 602 com margem de segurança de 27%.',
    fonte
  );
  assert.match(quebrado, /Cálculo de valuation \/ margem de segurança bloqueado/);
  assert.doesNotMatch(quebrado, /27%/);
  assert.doesNotMatch(quebrado, /\(nº não conferido\)/);

  assert.equal(bloquearCalculoIncompletoV1545('Texto normal sem cálculo de valuation.'), 'Texto normal sem cálculo de valuation.');
});

test('v1545: resumoFactualParaEspecialistaV1542 diferencia explicitamente FCF Margin (FCF÷Receita) e FCF Yield (FCF÷Valor de Mercado/EV)', async () => {
  const { resumoFactualParaEspecialistaV1542 } = await import('../cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  const txt = resumoFactualParaEspecialistaV1542([
    {
      ticker: 'MSFT',
      empresa: 'Microsoft',
      market: 'US',
      setor: 'Technology',
      snapshot_atualizado_em: '2026-12-13',
      dados: [
        { id: 'fcf_margin', valor: 20.19, periodo: 'TTM', data: '2026-06-30', fonte: 'SEC EDGAR XBRL' },
        { id: 'fcf_yield', valor: 1.84, periodo: 'TTM', data: '2026-12-13', fonte: 'Snapshot Research' },
      ],
    },
  ]);
  assert.match(txt, /fcf_margin \(FCF÷Receita\)=20,19/);
  assert.match(txt, /fcf_yield \(FCF÷Valor de Mercado\/EV\)=1,84/);
});

test('v1545: independência metodológica — Dalio proibido de DCF, Livermore/Dow não recebem múltiplos fundamentalistas', async () => {
  const { PERSONAS_ESPECIALISTAS_V1534, economistaV1532 } = await import('../cloudflare/diario-screeners/economista-v1532.mjs');
  assert.match(PERSONAS_ESPECIALISTAS_V1534.dalio, /ESTRITAMENTE PROIBIDO fazer DCF/);
  assert.match(PERSONAS_ESPECIALISTAS_V1534.livermore, /PROIBIDO comentar P\/L, PEG, ROE/);
  assert.match(PERSONAS_ESPECIALISTAS_V1534.dow, /PROIBIDO misturar múltiplos fundamentalistas/);
  assert.match(PERSONAS_ESPECIALISTAS_V1534.markowitz, /matriz de correlação/);

  let fundChamado = 0;
  const kv = new Map();
  const env = { SCREENER_CACHE: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v) } };
  const req = new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/ia-economista', {
    method: 'POST',
    headers: { Origin: 'https://meudiariotrade.github.io', 'Content-Type': 'application/json' },
    body: JSON.stringify({ modo: 'economista', especialista: 'livermore', texto: 'Análise técnica de MSFT', contexto: 'Fechamento 439,91', hist: [] }),
  });
  const res = await economistaV1532(req, env, {
    autenticar: async () => 'u1545',
    fetch: async () => ({ ok: false }),
    carregarFundamentos: async () => { fundChamado++; return []; },
    generate: async () => ({
      model: 'mock-1545',
      text: JSON.stringify({ resultado: { titulo: 'MSFT', resposta_direta: 'Tendência de baixa em 439,91.', resumo: 'Tendência de baixa.', explicacao: ['Fechamento 439,91 abaixo das médias.'], confianca: 'média' } }),
    }),
  });
  assert.equal(res.status, 200);
  assert.equal(fundChamado, 0, 'Livermore não recebe injeção de múltiplos fundamentalistas');
});

test('v1545: Livermore separa repique técnico de reversão estrutural e Conselho não trunca entrada/saída', () => {
  const liv = fs.readFileSync('src/analysis/livermore-graficos.js', 'utf8');
  assert.match(liv, /const compraSoRepique=dow\.primaryTrend==='baixa'&&revPiv&&revPiv>resTrigger\*1\.005/);
  assert.match(liv, /Repique técnico de curto prazo com fechamento acima de /);
  assert.match(liv, /reversão estrutural da tendência de baixa só com fechamento acima do pivô em /);

  const core = fs.readFileSync('src/domains/core/07-conta-e-integracoes.js', 'utf8');
  assert.match(core, /textoEsp1545="A Áurea encaminhou esta pergunta ao especialista "/);
  assert.match(core, /corteLimpo1545\(partes\.join\("\\n\\n"\),4500\)/);
});
