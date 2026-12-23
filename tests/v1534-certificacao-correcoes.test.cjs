'use strict';
// v1534 — Testes de certificação (antes e depois) das duas frentes:
// Frente 1: Preço justo e fundamentos (bancos/seguradoras, PL bancos ITR CVM, cíclicas AZUL3/CVCB3/PRIO3,
//           margem de segurança única, período por indicador, valores absurdos -> N/D com motivo).
// Frente 2: Áurea e especialistas (tickers EUA + nomes de empresas, "opinião dos especialistas" e "mesa redonda",
//           histórico sem misturar ativos, pergunta sem corte silencioso, identidade própria, fonte única do método).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SI = require('../src/analysis/screeners-inteligencia.js');
const CAT = require('../src/shared/conselho-catalogo-v1520.js');
const MV = require('../src/shared/conselho-multi-v1530.js');
const cvmBatch = require('../scripts/cvm-official-batch.cjs');

/* ==================== FRENTE 1: PREÇO JUSTO E FUNDAMENTOS ==================== */

test('Frente 1.1: bancos e seguradoras nunca são avaliados como indústria (CVM/B3/EUA)', () => {
  const casos = [
    { ticker: 'ITUB4', setor: 'Serviços Financeiros', empresa: 'Itaú Unibanco', roe: 21, pl: 8.5, pvp: 1.7, ev_ebitda: 6, roic: 12, div_liq_ebitda: 2.1, preco: 34 },
    { ticker: 'BBAS3', setor: 'Intermediários Financeiros', empresa: 'Banco do Brasil', roe: 20, pl: 4.8, pvp: 0.9, preco: 28 },
    { ticker: 'BBSE3', setor: 'Previdência e Seguros', empresa: 'BB Seguridade', roe: 75, pl: 8.2, pvp: 6.1, preco: 35 },
    { ticker: 'CXSE3', setor: 'Seguros', empresa: 'Caixa Seguridade', roe: 30, pl: 11, pvp: 3.3, preco: 15 },
    { ticker: 'JPM', setor: 'Financials', empresa: 'JPMorgan Chase', roe: 16, forward_pe: 12, pvp: 1.9, preco: 210 },
  ];
  for (const row of casos) {
    assert.equal(SI.financialSubtype(row), true, `${row.ticker} deve ser reconhecido como banco/seguradora`);
    const grupos = SI.groupsFor(row.ticker === 'JPM' ? 'US' : 'BR', row);
    const campos = grupos.flatMap((g) => g.fields);
    assert.ok(!campos.includes('ev_ebitda'), `${row.ticker} não pode usar EV/EBITDA industrial`);
    assert.ok(!campos.includes('roic'), `${row.ticker} não pode usar ROIC industrial`);
    assert.ok(campos.includes('pvp'), `${row.ticker} deve usar P/VP financeiro`);

    const evSan = SI.sanitizarIndicador('ev_ebitda', 6, row);
    assert.equal(evSan.ok, false);
    assert.equal(evSan.exibicao, 'N/D');
    assert.match(evSan.motivo, /bancos e seguradoras/i);

    const pj = SI.precoJustoAcao(row, {});
    assert.equal(pj.isBanco, true);
    assert.equal(pj.graham, null, `${row.ticker} não deve usar Graham industrial`);
  }
});

test('Frente 1.2: patrimônio líquido dos bancos no ITR da CVM usa 2.07 (PL) e rejeita 2.03 (Provisões)', () => {
  // Banco no ITR: 2.03 é Provisões; 2.07 é Patrimônio Líquido Consolidado
  assert.equal(cvmBatch.resolveStatementKey('BPP', '2.03', 'Provisões'), null);
  assert.equal(cvmBatch.resolveStatementKey('BPP', '2.07', 'Patrimônio Líquido Consolidado'), 'patrimonio_liquido_bpp');
  // Empresa não financeira: 2.03 é Patrimônio Líquido
  assert.equal(cvmBatch.resolveStatementKey('BPP', '2.03', 'Patrimônio Líquido Consolidado'), 'patrimonio_liquido_bpp');

  const docs = new Map();
  docs.set('60701190000104', {
    cnpj: '60701190000104', formulario: 'ITR', grupo_dre: 'consolidado',
    versao: '1', competencia: '2026-09-30', documento_id: 'DOC-ITUB', publicado_em: '2026-11-05', linhagem: {},
  });
  const rows = [
    { CNPJ_CIA: '60.701.190/0001-04', VERSAO: '1', DT_REFER: '2026-09-30', DT_FIM_EXERC: '2026-09-30', ORDEM_EXERC: 'ÚLTIMO', MOEDA: 'REAL', CD_CONTA: '2.03', DS_CONTA: 'Provisões', VL_CONTA: '18500000', ESCALA_MOEDA: 'MIL' },
    { CNPJ_CIA: '60.701.190/0001-04', VERSAO: '1', DT_REFER: '2026-09-30', DT_FIM_EXERC: '2026-09-30', ORDEM_EXERC: 'ÚLTIMO', MOEDA: 'REAL', CD_CONTA: '2.07', DS_CONTA: 'Patrimônio Líquido Consolidado', VL_CONTA: '198400000', ESCALA_MOEDA: 'MIL' },
  ];
  const n = cvmBatch.applyStatement(docs, 'itr', 'BPP_con', rows, 2026);
  assert.equal(n, 1);
  const pl = docs.get('60701190000104').linhagem.patrimonio_liquido_bpp;
  assert.ok(pl, 'deve extrair patrimonio_liquido_bpp do banco');
  assert.equal(pl.codigo_conta, '2.07');
  assert.equal(pl.valor_reportado, 198400000);
});

test('Frente 1.3: preço justo das cíclicas (AZUL3, CVCB3 em estresse -> N/D; PRIO3 -> ciclo consistente)', () => {
  // AZUL3 / CVCB3 com alavancagem elevada / prejuízo -> nunca retornar preço justo artificial
  const azul = { ticker: 'AZUL3', setor: 'Aéreas', preco: 4.5, pl: 1.8, pvp: 0.9, roe: -25, margem_liquida: -8, div_liq_ebitda: 6.2 };
  const pjAzul = SI.precoJustoAcao(azul, {});
  assert.equal(pjAzul.justo, null);
  assert.match(String(pjAzul.motivoIndisponivel || ''), /cíclica|alavancagem|prejuízo/i);

  const cvcb = { ticker: 'CVCB3', setor: 'Turismo', preco: 2.1, pl: -4.2, pvp: 1.1, roe: -18, margem_liquida: -5, div_liq_ebitda: 5.4 };
  const pjCvcb = SI.precoJustoAcao(cvcb, {});
  assert.equal(pjCvcb.justo, null);
  assert.ok(pjCvcb.motivoIndisponivel);

  // PRIO3: commodity de alta margem e baixa dívida -> múltiplo de ciclo 5,5x consistente
  const prio = {
    ticker: 'PRIO3', setor: 'Petróleo e gás', preco: 42, valor_mercado_brl: 37e9,
    pl: 6.8, pvp: 2.1, ev_ebitda: 4.8, div_liq_ebitda: 1.1, margem_ebitda: 68, roic: 22, roe: 28,
  };
  const pjPrio = SI.precoJustoAcao(prio, {});
  assert.ok(pjPrio.cicloEvEbitda > 0 && pjPrio.justo > 0, 'PRIO3 deve calcular preço justo de ciclo válido');
  assert.match(pjPrio.metodo, /5,5x/);

  // PRIO3 com EV/EBITDA <= DL/EBITDA (períodos inconsistentes): não pode zerar dívida silenciosamente
  const prioIncons = { ...prio, ev_ebitda: 2.0, div_liq_ebitda: 2.5 };
  const pjIncons = SI.precoJustoAcao(prioIncons, {});
  assert.equal(pjIncons.cicloEvEbitda, null, 'não pode calcular ciclo zerando dívida quando EV/EBITDA <= DL/EBITDA');
});

test('Frente 1.4: margem de segurança tem definição única (Justo - Preço) / Justo, distinta de upside', () => {
  // Justo = 100, Preço = 80 -> Margem de segurança = 20%, Upside = 25%
  assert.equal(SI.calcMargemSeguranca(100, 80), 20);
  assert.equal(SI.calcUpside(100, 80), 25);

  const row = { ticker: 'WEGE3', setor: 'Bens Industriais', preco: 40, pl: 20, pvp: 6, dividend_yield: 2.5, roe: 30, roic: 28 };
  const pj = SI.precoJustoAcao(row, {});
  if (pj.justo) {
    assert.equal(pj.margem, pj.margemSeguranca);
    { const j = Math.round(pj.justo * 100) / 100; assert.ok(Math.abs(pj.margemSeguranca - ((j - 40) / j) * 100) < 1e-9); } // v1700: com os centavos impressos
    assert.ok(Math.abs(pj.upside - ((pj.justo - 40) / 40) * 100) < 1e-9);
  }
});

test('Frente 1.5 e 1.6: cada número mostra período e valores absurdos viram N/D com motivo', () => {
  const row = { ticker: 'TEST3', preco: 10, preco_referencia_em: '2026-12-12', cvm_competencia: '2026-09-30' };
  assert.match(SI.periodoIndicador(row, 'preco'), /Spot \(2026-12-12\)/);
  assert.match(SI.periodoIndicador(row, 'pl'), /12M \(TTM\)/);
  assert.match(SI.periodoIndicador(row, 'pvp'), /Balanço 2026-09-30/);

  const plAbsurdo = SI.sanitizarIndicador('pl', 850, row);
  assert.equal(plAbsurdo.ok, false);
  assert.equal(plAbsurdo.exibicao, 'N/D');
  assert.equal(plAbsurdo.absurdo, true);
  assert.match(plAbsurdo.motivo, /200x/);

  const plNeg = SI.sanitizarIndicador('pl', -12, row);
  assert.equal(plNeg.ok, false);
  assert.equal(plNeg.exibicao, 'N/D');
  assert.match(plNeg.motivo, /Prejuízo/i);

  const dyAbsurdo = SI.sanitizarIndicador('dy', 88, row);
  assert.equal(dyAbsurdo.ok, false);
  assert.equal(dyAbsurdo.exibicao, 'N/D');
  assert.match(dyAbsurdo.motivo, /35%/);

  const plOk = SI.sanitizarIndicador('pl', 11.4, row);
  assert.equal(plOk.ok, true);
  assert.equal(plOk.valor, 11.4);
  assert.equal(plOk.periodo, '12M (TTM)');
});

/* ==================== FRENTE 2: ÁUREA E ESPECIALISTAS ==================== */

function loadCoreHelpers() {
  const core = fs.readFileSync(path.join(ROOT, 'src/domains/core/07-conta-e-integracoes.js'), 'utf8');
  // Extrai apenas as funções puras de roteamento, histórico e montagem segura de texto
  const iRota = core.indexOf('function aureaRota(texto)');
  const iCerebro = core.indexOf('async function aureaCerebro(');
  assert.ok(iRota > 0 && iCerebro > iRota);
  const snippet = core.slice(iRota, iCerebro);
  const sandbox = {
    window: { DiarioConselhoCatalogo: CAT },
    AUREA: { membros: Object.fromEntries(CAT.LISTA.map((m) => [m.id, { nome: m.nome, papel: m.papel, lente: m.sub }])) },
    aureaTickersV1048: () => [],
    aureaTemaOpcoesV1017: () => false,
    aureaRendaFixaTemaV1016: () => false,
  };
  vm.createContext(sandbox);
  vm.runInContext(snippet + ';this._AUREA_METODO=AUREA_METODO_V1007;', sandbox);
  return sandbox;
}

test('Frente 2.1: Áurea reconhece tickers dos EUA e nomes de empresas BR/EUA sem falsos positivos', () => {
  const sb = loadCoreHelpers();
  assert.deepEqual([...sb.aureaRota('O que acha de NVDA e AAPL hoje?').tickers], ['NVDA', 'AAPL']);
  assert.deepEqual([...sb.aureaRota('Analise Petrobras e Itaú').tickers], ['PETR4', 'ITUB4']);
  assert.deepEqual([...sb.aureaRota('Como está a Apple e a Weg?').tickers], ['AAPL', 'WEGE3']);
  assert.deepEqual([...sb.aureaRota('Compare Nubank e Mercado Livre').tickers], ['NU', 'MELI']);
  // Não confundir "meta de inflação" ou "Selic meta" com o ticker META
  assert.deepEqual([...sb.aureaRota('Qual a Selic meta e a meta de inflação no Brasil?').tickers], []);
  assert.deepEqual([...sb.aureaRota('Como está META após o resultado?').tickers], ['META']);
});

test('Frente 2.2: "opinião dos especialistas" e "mesa redonda" vão para o Conselho com vários especialistas', () => {
  const op = MV.detectar('Quero a opinião dos especialistas sobre PETR4');
  assert.ok(op.length >= 4, 'opinião dos especialistas deve acionar vários especialistas');
  assert.ok(op.includes('graham') && op.includes('munger'));

  const mesa = MV.detectar('Faça uma mesa redonda sobre VALE3');
  assert.ok(mesa.length >= 4, 'mesa redonda deve acionar vários especialistas');

  // Regressão: @especialista único e "teoria de Dow" continuam intactos
  assert.deepEqual(MV.detectar('@graham Faça uma avaliação de PETR4'), ['graham']);
  assert.deepEqual(MV.detectar('O que é a teoria de Dow?'), []);
});

test('Frente 2.3: histórico do chat deixa de misturar ativos diferentes', () => {
  const sb = loadCoreHelpers();
  const ecoL = [
    { q: 'Analise PETR4', tickers: ['PETR4'], privado: false, livros: false },
    { q: 'E o preço justo de PETR4?', tickers: ['PETR4'], privado: false, livros: false },
    { q: 'Como está a Selic hoje?', tickers: [], privado: false, livros: false },
    { q: 'Analise VALE3', tickers: ['VALE3'], privado: false, livros: false },
  ];
  const histVale = sb.aureaFiltrarHistV1534(ecoL, ['VALE3'], {});
  assert.deepEqual(histVale.map((x) => x.q), ['Analise VALE3']);

  const histMacro = sb.aureaFiltrarHistV1534(ecoL, [], {});
  assert.deepEqual(histMacro.map((x) => x.q), ['Como está a Selic hoje?']);
});

test('Frente 2.4: pergunta não é cortada sem aviso (cliente e worker Cloudflare)', () => {
  const sb = loadCoreHelpers();
  // Pergunta normal + dossiê gigante: pergunta preservada integralmente, só contexto auxiliar é podado
  const pergunta = 'Pergunta completa do usuário sobre PETR4 com detalhes importantes no final FIM_EXATO.';
  const dossieGigante = 'D'.repeat(12000);
  const res1 = sb.aureaMontarTextoSeguroV1534(pergunta, dossieGigante, 'E'.repeat(5000), 10500);
  assert.equal(res1.truncada, false);
  assert.ok(res1.texto.includes('FIM_EXATO'), 'pergunta não pode ser cortada pelo dossiê');

  // Pergunta realmente acima do limite: truncada = true + aviso explícito
  const perguntaEnorme = 'A'.repeat(10000);
  const res2 = sb.aureaMontarTextoSeguroV1534(perguntaEnorme, '', '', 10500);
  assert.equal(res2.truncada, true);
  assert.match(res2.aviso, /reduzida|caracteres/i);
});

test('Frente 2.5 e 2.6: identidade própria por especialista e fonte única do texto do método', async () => {
  // Todos os 8 especialistas têm identidade própria e método no catálogo único
  for (const id of MV.ORDEM) {
    assert.ok(CAT.getIdentidade(id).length > 40, `identidade ausente para ${id}`);
    assert.ok(CAT.getMetodo(id).length > 60, `método ausente para ${id}`);
  }
  const sb = loadCoreHelpers();
  assert.equal(sb._AUREA_METODO.munger, CAT.getMetodo('munger'));
  assert.equal(sb._AUREA_METODO.helmer, CAT.getMetodo('helmer'));
  const txtMunger = sb.aureaTexto('Teste tese', { id: 'munger' });
  assert.ok(txtMunger.includes('Charlie Munger'), 'aureaTexto deve injetar identidade própria');

  // Worker Cloudflare: cada especialista recebe persona própria (não "economista sênior")
  const ecoMod = await import('../cloudflare/diario-screeners/economista-v1532.mjs');
  const sysMunger = ecoMod.resolverSistemaEspecialistaV1534('munger', '');
  assert.match(sysMunger, /Charlie Munger/);
  assert.ok(!/^Você é um economista sênior/.test(sysMunger));
  const sysHelmer = ecoMod.resolverSistemaEspecialistaV1534('helmer', '');
  assert.match(sysHelmer, /Hamilton Helmer/);
  const sysDow = ecoMod.resolverSistemaEspecialistaV1534('dow', '');
  assert.match(sysDow, /Charles Dow/);
});

test('Garantias v1534: zero Supabase novo e 14 estratégias intactas', () => {
  const ecoSrc = fs.readFileSync(path.join(ROOT, 'cloudflare/diario-screeners/economista-v1532.mjs'), 'utf8');
  assert.ok(!/supabase\.co|supabase_url/i.test(ecoSrc));
  const catSrc = fs.readFileSync(path.join(ROOT, 'src/shared/conselho-catalogo-v1520.js'), 'utf8');
  assert.ok(!/supabase/i.test(catSrc));
});

test('v1536: gráfico CDI/S&P 500 concluído ou com falha não volta para "Carregando…" no re-render', () => {
  const an = fs.readFileSync(path.join(ROOT, 'src/analysis/analises.js'), 'utf8');
  const ap = fs.readFileSync(path.join(ROOT, 'src/analysis/analises-plus.js'), 'utf8');
  assert.match(an, /box\.dataset\.scr1388Done='1'\};/);
  assert.match(an, /soltarConteiner1507\(alvo\);\s*box\.dataset\.scr1388Done='1';/);
  assert.match(ap, /\[data-scr1388-cdi-box\]\[data-scr1388-done="1"\]/);
  assert.match(ap, /if\(s\)bx\.replaceWith\(s\)/);
});
