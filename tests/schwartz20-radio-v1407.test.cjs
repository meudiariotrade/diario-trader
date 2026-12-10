'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');
const modDado = () => import(path.join(raiz, 'cloudflare/diario-noticias/dado-saiu-v1316.mjs'));
const modCons = () => import(path.join(raiz, 'cloudflare/diario-screeners/conselho-macro-v1316.mjs'));

function kv() {
  const m = new Map();
  return {
    m,
    async get(k, t) { const v = m.get(k); if (v == null) return null; return t === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); }
  };
}

function extrairFuncao(src, nome) {
  const idx = src.indexOf('function ' + nome + '(');
  assert.ok(idx >= 0, 'Função ausente: ' + nome);
  let depth = 0, start = -1, end = -1;
  for (let i = idx; i < src.length; i++) {
    if (src[i] === '{') { if (start < 0) start = i; depth++; }
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  assert.ok(end > start, 'Bloco inválido: ' + nome);
  return src.slice(idx, end);
}

test('Cenário 1 (Schwartz 2.0): 3,49M vs 3,65M esperado vs 3,72M anterior — surpresa exata, amostra limitada, 4 classificações e relatório estruturado', async () => {
  const { estatSurpresa, validarDadoMacro, classificarReacaoMacro, montarAnaliseSchwartz20, montarAlerta, fmtValor, ATIVOS } = await modDado();
  const { SISTEMA_SCHWARTZ } = await modCons();

  // Confirma cobertura dos 7 mercados (incluindo Treasury 2 anos)
  const keys = ATIVOS.map((a) => a.k);
  for (const k of ['dxy', 'dolar', 'us2y', 'us10y', 'ouro', 'spx', 'ibov']) {
    assert.ok(keys.includes(k), 'Ativo ausente em ATIVOS: ' + k);
  }

  // Preserva precisão original 3,49M / 3,65M / 3,72M
  assert.equal(fmtValor(3.49, '', 'M'), '3,49M');
  assert.equal(fmtValor(3.65, '', 'M'), '3,65M');
  assert.equal(fmtValor(3.72, '', 'M'), '3,72M');

  // Amostra pequena (5 casos) + revisão do anterior (anterior publicado era 3,70M e foi revisado para 3,72M)
  const hist = [
    { em: '2026-07-10T15:00:00Z', atual: 3.80, proj: 3.75 },
    { em: '2026-08-10T15:00:00Z', atual: 3.74, proj: 3.76 },
    { em: '2026-09-10T15:00:00Z', atual: 3.68, proj: 3.72 },
    { em: '2026-10-10T15:00:00Z', atual: 3.71, proj: 3.69 },
    { em: '2026-11-10T15:00:00Z', atual: 3.70, proj: 3.71 },
  ];
  const est = estatSurpresa(hist, 3.49, 3.65);
  assert.equal(est.surpresa, -0.16);
  assert.equal(est.n, 5);
  assert.equal(est.pequena, true);
  assert.equal(est.z, null, 'menos de 6 casos: não inventa desvio-padrão');

  const val = validarDadoMacro({ t: 'Vendas de imóveis usados', orig: 'Existing Home Sales', atual: 3.49, proj: 3.65, ant: 3.72, un: '', escala: 'M' }, hist);
  assert.equal(val.ok, true);
  assert.equal(val.revisado, true);
  assert.ok(val.revisaoAnterior && val.revisaoAnterior.anteriorPublicado === 3.70 && val.revisaoAnterior.anteriorRevisado === 3.72);

  // Testa as 4 classificações automáticas
  const baseReg = {
    id: 'e1200', p: 'US', t: 'Vendas de imóveis usados', orig: 'Existing Home Sales',
    em: '2026-12-09T15:00:00Z', per: 'Nov', atual: 3.49, proj: 3.65, ant: 3.72, un: '', escala: 'M',
    est, validacao: val, grande: false,
    hist: { n: 5, ativos: [{ k: 'dxy', n: 'DXY', amostra: 5, sobe: 1, mediana: -0.25 }, { k: 'us10y', n: 'Treasury 10 anos', amostra: 5, sobe: 1, mediana: -4.2, pb: true }] },
    leitura: {
      texto: 'Vendas de imóveis usados vieram abaixo do esperado, em 3,49M frente a 3,65M.',
      interpretacao: 'Pode indicar arrefecimento pontual na atividade imobiliária, mas a amostra histórica é limitada.',
      conclusao: 'O cenário é compatível com alívio nos juros, porém ainda não confirma tendência.',
      direcao: { ativo: 'us10y', sentido: 'cai' }
    }
  };

  assert.equal(classificarReacaoMacro({ ...baseReg, reacao: [] }).codigo, 'REAÇÃO INCOMPLETA');
  assert.equal(classificarReacaoMacro({ ...baseReg, reacao: [{ k: 'dxy', n: 'DXY', v: -0.3 }, { k: 'us10y', n: 'Treasury 10 anos', v: -5.0, pb: true }] }).codigo, 'CONFIRMAÇÃO');
  assert.equal(classificarReacaoMacro({ ...baseReg, reacao: [{ k: 'dxy', n: 'DXY', v: 0.35 }, { k: 'us10y', n: 'Treasury 10 anos', v: 6.0, pb: true }] }).codigo, 'DIVERGÊNCIA');
  assert.equal(classificarReacaoMacro({ ...baseReg, reacao: [{ k: 'dxy', n: 'DXY', v: 0.35 }, { k: 'us10y', n: 'Treasury 10 anos', v: -5.0, pb: true }] }).codigo, 'CONFLITO MACRO');

  const regConf = { ...baseReg, reacao: [{ k: 'dxy', n: 'DXY', v: -0.3, hora: '12:05' }, { k: 'us10y', n: 'Treasury 10 anos', v: -5.0, pb: true, hora: '12:05' }] };
  const s20 = montarAnaliseSchwartz20(regConf, 'enviado');
  assert.equal(s20.versao, 2);
  assert.match(s20.fato, /3,49M/);
  assert.match(s20.expectativa, /3,65M/);
  assert.match(s20.surpresa, /−0,16M/);
  assert.equal(s20.classificacao.codigo, 'CONFIRMAÇÃO');
  assert.equal(s20.amostra_pequena, true);
  assert.equal(s20.status.radio, 'disponivel');

  const html = montarAlerta({ ...regConf, schwartz20: s20 }, Date.parse('2026-12-09T15:06:00Z'));
  assert.match(html, /3,49M/);
  assert.match(html, /3,65M/);
  assert.match(html, /3,72M/);
  assert.match(html, /Classificação da reação:<\/b> <code>CONFIRMAÇÃO<\/code>/);
  assert.match(html, /<b>INTERPRETAÇÃO<\/b>/);
  assert.match(html, /<b>CONCLUSÃO<\/b>/);

  // Prompt Schwartz 2.0 contém rigor estatístico e cautela multiativos
  assert.match(SISTEMA_SCHWARTZ, /DXY em alta não significa necessariamente busca por proteção/);
  assert.match(SISTEMA_SCHWARTZ, /CONFLITO MACRO/);
  assert.match(SISTEMA_SCHWARTZ, /REAÇÃO INCOMPLETA/);
  assert.match(SISTEMA_SCHWARTZ, /conclusão inconclusiva/);
});

test('Cenários 2, 3, 4 e 5: Fonte única de verdade (Telegram + Rádio), Boletim das 12h, Plantão por relevância e idempotência', () => {
  const etapa1 = read('src/intelligence/etapa1.js');
  const radioWorker = read('cloudflare/diario-screeners/aurea-radio-v1406.mjs');

  const fnTrad = extrairFuncao(etapa1, 'traduzirTituloAgenda');
  const fnNorm = extrairFuncao(etapa1, 'normalizarSchwartzItemRadio');
  const fnObt = extrairFuncao(etapa1, 'obterAnalisesSchwartzRadio');
  const fnNormTxt = extrairFuncao(etapa1, 'normalizarTextoRadio');
  const fnLocal = extrairFuncao(etapa1, 'montarRoteiroLocalRadio');

  const sw12h = {
    versao: 2, id: 'e1200', chave_idempotencia: 'e1200:3.49',
    indicador: 'Vendas de imóveis usados', pais: 'EUA', codigo_pais: 'US',
    em: '2026-12-09T15:00:00Z', hora_brasilia: '12:00',
    fato: 'Vendas de imóveis usados veio em 3,49M; anterior em 3,72M.',
    expectativa: 'Consenso esperado de 3,65M.',
    surpresa: '−0,16M',
    amostra_n: 5, amostra_pequena: true,
    historico: 'Amostra histórica limitada (5 divulgações).',
    reacao_atual: 'DXY −0,30%; Treasury 10 anos −5,0 pb',
    classificacao: { codigo: 'CONFIRMAÇÃO', justificativa: '2 de 2 ativos reagem de forma compatível.' },
    interpretacao: 'Pode indicar arrefecimento pontual no setor imobiliário.',
    conclusao: 'Compatível com alívio nos juros, mas amostra é limitada.',
    plantao_elegivel: false
  };
  const swPlantao = {
    ...sw12h, id: 'e1600', chave_idempotencia: 'e1600:4.25',
    indicador: 'Decisão de juros do Fed', em: '2026-12-09T19:00:00Z', hora_brasilia: '16:00',
    fato: 'Decisão de juros do Fed veio em 4,25%; anterior em 4,50%.',
    plantao_elegivel: true
  };

  const state = {
    dadosSaiu: {
      itens: [
        { id: 'e1200', em: '2026-12-09T15:00:00Z', schwartz20: sw12h },
        { id: 'e1200', em: '2026-12-09T15:00:00Z', schwartz20: sw12h }, // duplicado proposital
        { id: 'e1600', em: '2026-12-09T19:00:00Z', schwartz20: swPlantao }
      ]
    }
  };
  const RADIO_PROGRAMAS = {
    abertura: { nome: 'Abertura do Pregão' },
    boletim: { nome: 'Boletim do Pregão' },
    plantao: { nome: 'Plantão de Notícias' },
    fechamento: { nome: 'Fechamento do Mercado' }
  };
  const ctx = { state, RADIO_PROGRAMAS, Date, Number, String, Array, Set, Math };
  vm.runInNewContext(
    fnTrad + '\n' + fnNorm + '\n' + fnObt + '\n' + fnNormTxt + '\n' + fnLocal +
    '\nthis.obterAnalisesSchwartzRadio = obterAnalisesSchwartzRadio; this.montarRoteiroLocalRadio = montarRoteiroLocalRadio;',
    ctx
  );

  // Cenário 3 e 5: Boletim após 12h inclui e1200 sem duplicidade
  const bol = ctx.obterAnalisesSchwartzRadio('boletim', Date.parse('2026-12-09T16:15:00Z'));
  assert.equal(bol.lista.length, 2, 'duplicado filtrado por chave_idempotencia');
  assert.ok(bol.lista.some((x) => x.id === 'e1200'), 'divulgação das 12h entra no próximo Boletim');

  // Cenário 4: Plantão prioriza evento elegível (plantao_elegivel=true)
  assert.equal(bol.plantaoElegivel.id, 'e1600');
  const roteiroPlantao = ctx.montarRoteiroLocalRadio(
    'meiodia', { br: [], us: [], futuros: [], cripto: [], abertos: { b3Aberto: true, usAberto: true } },
    {}, {}, {}, { proximos: [], divulgados: [] }, '', '', '', null, '16:05', 'boletim', 'plantao', [swPlantao]
  );
  assert.match(roteiroPlantao, /Plantão econômico Schwartz/i);
  assert.match(roteiroPlantao, /Decisão de juros do Fed/i);
  assert.match(roteiroPlantao, /CONFIRMAÇÃO/i);

  // Cenário 2: Worker da Rádio exige fonte única de verdade (sem reinterpretar)
  assert.match(radioWorker, /FONTE ÚNICA DE VERDADE — SCHWARTZ 2\.0/);
  assert.match(radioWorker, /analisesSchwartz/);
  assert.match(radioWorker, /usaSchwartz/);
});

test('Cenários 5 e 6: Idempotência no cron e isolamento de falhas (Telegram falha, mas análise continua disponível para a Rádio)', async () => {
  const { cronDadoSaiu } = await modDado();
  const T0 = Date.parse('2026-12-09T15:00:00Z'); // 12:00 BRT
  const env = { NEWS_CACHE: kv(), TELEGRAM_BOT_TOKEN: 'tok', TELEGRAM_CHAT_ID: '123' };
  env.NEWS_CACHE.m.set('diario:agenda:v1:0', JSON.stringify({
    eventos: [{ id: 'ev349', p: 'US', imp: 1, t: 'Vendas de imóveis usados', orig: 'Existing Home Sales', em: new Date(T0).toISOString() }]
  }));
  const merc = { mercados: { grupos: [{ itens: [
    { s: 'TVC:DXY', px: 104.0, horarioPreco: new Date(T0 + 5 * 60e3).toISOString() },
    { s: 'TVC:US10Y', px: 4.15, horarioPreco: new Date(T0 + 5 * 60e3).toISOString() },
  ] }] } };
  const local = async () => new Response(JSON.stringify(merc));
  const fFailTg = async (u) => {
    u = String(u);
    if (u.includes('api.telegram.org')) return new Response(JSON.stringify({ ok: false, description: 'Telegram fora do ar' }), { status: 502 });
    if (u.includes('economic-calendar')) {
      const de = Date.parse(new URL(u).searchParams.get('from'));
      if (de > T0 - 2 * 3600e3) return new Response(JSON.stringify({ result: [{ id: 'ev349', country: 'US', title: 'Existing Home Sales', date: new Date(T0).toISOString(), actual: 3.49, forecast: 3.65, previous: 3.72, scale: 'M' }] }));
      return new Response(JSON.stringify({ result: [] }));
    }
    return new Response('{}', { status: 404 });
  };

  // 1ª execução: Telegram falha, mas análise Schwartz 2.0 é salva no KV e fica disponível para a Rádio!
  const r1 = await cronDadoSaiu(T0 + 6 * 60e3, env, fFailTg, local);
  assert.deepEqual(r1, [{ id: 'ev349', status: 'registrado' }]);
  const regs = JSON.parse(env.NEWS_CACHE.m.get('diario:dados-saiu:v1'));
  assert.equal(regs.length, 1);
  assert.equal(regs[0].schwartz20.status.telegram, 'falha');
  assert.equal(regs[0].schwartz20.status.radio, 'disponivel');
  assert.equal(regs[0].est.surpresa, -0.16);

  // 2ª execução (duplicidade): mesmo valor não gera relatório duplicado
  const r2 = await cronDadoSaiu(T0 + 8 * 60e3, env, fFailTg, local);
  assert.deepEqual(r2, [], 'idempotência impede reprocessamento duplicado');

  // Falha de áudio no frontend preserva roteiro e marca falha_audio para nova tentativa
  const etapa1 = read('src/intelligence/etapa1.js');
  assert.match(etapa1, /radioHistoricoAtualizarStatus\('falha_audio'\)/);
});
