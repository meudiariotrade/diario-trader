'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { generateKeyPairSync, sign } = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'onda1-v1539', alg: 'ES256', use: 'sig' };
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

test('Onda 1.1 e 1.2: /v1/ia-economista preserva contexto factual (sem corte em 6000) e marca números inventados', async () => {
  const { economistaV1532 } = await import('../cloudflare/diario-screeners/economista-v1532.mjs');
  const cap = {};
  const contextoGrande = 'DOSSIÊ PETR4: preço 39,79 · MM200 35,10 · ' + 'X'.repeat(7500) + ' · FIM_CONTEXTO_REAL';
  const req = new Request('https://eco.test/v1/ia-economista', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt() },
    body: JSON.stringify({
      modo: 'economista',
      especialista: 'munger',
      texto: 'Qual o maior risco de PETR4 agora?',
      contexto: contextoGrande,
    }),
  });
  const res = await economistaV1532(req, mkEnv(), {
    fetch: async (u) => String(u).includes('.432/') ? Response.json([{ valor: '15.00' }]) : Response.json([{ valor: '4.50' }]),
    generate: async (_e, prompt) => {
      cap.prompt = prompt;
      return {
        model: 'mock',
        text: JSON.stringify({
          resultado: {
            titulo: 'Risco PETR4',
            resposta_direta: 'Com preço em 39,79 e Selic em 15,00%, a dívida inventada de 987,65 bi seria crítica.',
            resumo: 'MM200 em 35,10 e número sem lastro 432,10%.',
            explicacao: ['Preço 39,79 conferido; 777,77 não existe nos dados.'],
            fatos: ['Selic 15,00%'],
            impactos: [{ mercado: 'Ibovespa', direcao: 'neutro', porque: 'Base 39,79 vs falso 654,32.' }],
            cenarios: [{ nome: 'Base', probabilidade_pct: 100, descricao: 'Se perder 35,10 ou 888,88.', gatilhos: '35,10' }],
            o_que_observar: ['Observar 35,10 e não 555,55.'],
            visoes: [],
            contraponto: 'Sem inventar 321,09.',
            glossario: [],
            confianca: 'média',
            fontes: ['BCB'],
          },
        }),
      };
    },
  });
  assert.equal(res.status, 200);
  assert.ok(cap.prompt.includes('FIM_CONTEXTO_REAL'), 'contexto factual de ~7.5k chars deve chegar intacto à IA');
  const body = await res.json();
  const r = body.resposta;
  assert.ok(r.resposta_direta.includes('39,79'), 'número presente no contexto é preservado');
  assert.ok(r.resposta_direta.includes('15,00%'), 'número do BCB é preservado');
  assert.ok(r.resposta_direta.includes('(nº não conferido)'), 'número inventado 987,65 deve ser marcado');
  assert.ok(!r.resposta_direta.includes('987,65'));
  assert.ok(!r.resumo.includes('432,10'));
  assert.ok(!r.explicacao[0].includes('777,77'));
  assert.ok(!r.impactos[0].porque.includes('654,32'));
  assert.ok(!r.cenarios[0].descricao.includes('888,88'));
  assert.ok(!r.o_que_observar[0].includes('555,55'));
  assert.ok(!r.contraponto.includes('321,09'));
});

test('Onda 1.3: getUid() na Investigação Áurea isola contas via SESS léxico / syncOwner / JWT sub', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/shared/aurea-investigacao-v1407.js'), 'utf8');
  assert.match(src, /function getUid\(\)/);
  assert.match(src, /typeof SESS !== 'undefined' && SESS/);
  assert.match(src, /typeof syncOwner === 'function'/);
  assert.match(src, /p\?\.sub/);
});

test('Onda 1.4: Graham recebe referencia_preco_justo com origem, data, premissas e nota de independência', async () => {
  const coreSrc = fs.readFileSync(path.join(ROOT, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  assert.match(coreSrc, /function aureaRefPrecoJustoV1539\(/);
  assert.match(coreSrc, /referencia_preco_justo:\s*refPJ/);
  assert.match(coreSrc, /não é obrigatório reproduzir nem concordar com este valor/);

  const { debateV1013 } = await import('../cloudflare/diario-screeners/aurea-debate-v1013.mjs');
  let promptRecebido = '';
  const req = new Request('https://eco.test/v1/aurea-debate', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt() },
    body: JSON.stringify({
      fase: 'graham',
      pergunta: 'Avalie PETR4',
      referencia_preco_justo: [{
        ticker: 'PETR4',
        preco_referencia: 39.79,
        preco_justo_motor: 77.09,
        margem_seguranca_pct: 48.38,
        upside_pct: 93.74,
        origem: 'Motor DiarioScreenersInteligencia.precoJustoAcao',
        data_referencia: '2026-12-12',
        premissas_macro: { selic_pct: 15, ipca_pct: 4.5 },
      }],
    }),
  });
  const res = await debateV1013(req, mkEnv(), {
    snapshot: async () => null,
    fiis: async () => null,
    commoditiesFetch: async () => new Response('{}', { status: 404 }),
    jurosFetch: async () => new Response('{}', { status: 404 }),
    generate: async (_e, prompt) => {
      promptRecebido = prompt;
      return {
        model: 'mock',
        text: JSON.stringify({
          resultado: {
            veredito: { decisao: 'aguardar', texto: 'Referência do motor em 77,09 frente ao preço 39,79; avalio com cautela por ciclo.', direcao: 'lateral', gatilho_preco: null, invalidacao_preco: null },
            resumo: 'Motor aponta 77,09 (margem 48,38%), mas mantenho leitura independente.',
            explicacao: ['Premissa Selic 15%.'],
            o_que_observar: ['Preço 39,79'],
            lacunas: ['Sem balanço completo'],
          },
        }),
      };
    },
  });
  assert.equal(res.status, 200);
  assert.match(promptRecebido, /referencia_preco_justo/);
  assert.match(promptRecebido, /77\.09/);
  assert.match(promptRecebido, /total independência para concordar, ajustar ou divergir/);
});
