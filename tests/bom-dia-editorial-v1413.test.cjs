'use strict';
// v1413 — Suíte de testes da evolução editorial do Bom Dia Mercado:
// Superquarta, Decisão do Fed, Decisão do Copom, Divulgação de Inflação, Dia Comum,
// simplificação visual (zero notas numéricas / zero poluição de horários) e integração com a Rádio.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const modEd = () => import('../cloudflare/diario-noticias/bom-dia-editorial-v1413.mjs');
const modTg = () => import('../cloudflare/diario-noticias/telegram-worker-v1314.mjs');
const ms = (iso) => Date.parse(iso);

function baseDados(diaIso, overrides = {}) {
  return {
    mercado: {
      mercados: {
        grupos: [{
          g: 'global',
          itens: [
            { s: 'CME_MINI:ES1!', px: 7305, d1: -0.82, horarioPreco: `${diaIso}T10:25:00Z` },
            { s: 'CME_MINI:NQ1!', px: 21420, d1: -1.15, horarioPreco: `${diaIso}T10:25:00Z` },
            { s: 'AMEX:EWZ', px: 31.15, d1: -0.65, horarioPreco: '2026-12-08T21:00:00Z' },
            { s: 'FX_IDC:USDBRL', px: 5.7120, d1: 0.54, horarioPreco: `${diaIso}T10:28:00Z` },
            { s: 'BMFBOVESPA:WDO1!', px: 5735.5, d1: 0.10, horarioPreco: `${diaIso}T10:28:00Z` },
            { s: 'TVC:DXY', px: 105.4, d1: 0.35, horarioPreco: `${diaIso}T10:25:00Z` },
            { s: 'TVC:US10Y', px: 4.425, d1: 0.45, horarioPreco: `${diaIso}T10:25:00Z` },
            { s: 'ICEEUR:BRN1!', px: 74.2, d1: 1.80, horarioPreco: `${diaIso}T10:20:00Z` },
          ],
        }],
      },
    },
    juros: {
      selic: { v: 13.75 },
      ipca12: { v: 4.63 },
      copom_prob: {
        reunioes: [{
          nome: 'R8/2026',
          decisao: '2026-12-09',
          cenarios: [{ mov_pb: 0, prob: 93 }, { mov_pb: 25, prob: 7 }],
        }],
      },
    },
    fluxo: { ultimo: { d: '2026-12-07', est: -1289.27 }, mes: -1997.69 },
    agenda: [],
    mesa: {
      itens: [
        { titulo: 'Empresa de varejo anuncia programa de recompra de ações', nota: 99, ultima: `${diaIso}T09:50:00Z` },
        { titulo: 'Mercado aguarda decisão de juros do Federal Reserve e sinalização de Powell', nota: 70, ultima: `${diaIso}T09:40:00Z` },
        { titulo: 'Mercado espera decisão de juros do Fed com foco no discurso de Powell', nota: 68, ultima: `${diaIso}T09:30:00Z` },
        { titulo: 'Inflação IPCA acima do esperado pressiona curva de juros brasileira', nota: 78, ultima: `${diaIso}T09:20:00Z` },
        { titulo: 'Petróleo Brent avança com tensão geopolítica no Oriente Médio', nota: 75, ultima: `${diaIso}T09:10:00Z` },
      ],
    },
    extremos: {
      indices: [
        { id: 'brasil', categoria: 'Brasil', valor: 64, status: { rot: 'ESTRESSE' } },
        { id: 'global', categoria: 'Global', valor: 48, status: { rot: 'MODERADO' } },
      ],
      maquina: {
        periodo: '2007–2026',
        totalSemanas: 980,
        hojeVsPassado: [
          { d: '2022-10-14', sim: 87, depois: { ibov: { s4: 5.4 }, spx: { s4: 3.1 }, brl: { s4: -2.2 } } },
          { d: '2018-06-15', sim: 82, depois: { ibov: { s4: -3.8 }, spx: { s4: 1.2 }, brl: { s4: 1.9 } } },
        ],
      },
    },
    ...overrides,
  };
}

test('v1413: Superquarta (Fed + Copom no mesmo dia) gera abertura dinâmica, agenda destacada e zero notas numéricas', async () => {
  const { montarTelegramV1314 } = await modTg();
  const dia = '2026-12-09';
  const agora = ms('2026-12-09T10:35:00Z');
  const d = baseDados(dia, {
    agenda: [
      { em: '2026-12-09T19:00:00Z', p: 'US', imp: 3, t: 'Interest Rate', esp: '4,25%', ant: '4,00%' },
    ],
  });

  const html = montarTelegramV1314('bomdia', d, dia, agora);
  assert.match(html, /Superquarta/i, 'Deve identificar Superquarta na abertura editorial');
  assert.match(html, /<code>16:00<\/code> 🇺🇸 Decisão de juros do Fed <b>\[Destaque\]<\/b>/);
  assert.match(html, /<code>18:30<\/code> 🇧🇷 Decisão do Copom \(Selic\) <b>\[Destaque\]<\/b>/);
  assert.match(html, /esp\. 4,25% · ant\. 4,00%/);
  assert.match(html, /<b>🧭 Conclusão editorial<\/b>/);
  assert.match(html, /Ativos mais sensíveis:/);
  assert.match(html, /O que pode surpreender:/);
  // Simplificação visual (Seção 13): ZERO notas numéricas
  assert.doesNotMatch(html, /\(nota \d+\)/i, 'Não deve exibir notas numéricas das notícias');
  // Cotações do mesmo dia não devem repetir horário na linha; EWZ de dia anterior mostra ref.
  assert.doesNotMatch(html, /S&amp;P futuro:.*07:25/, 'Cotação do mesmo dia não deve poluir com horário');
  assert.match(html, /EWZ \(Brasil em NY\):.*<i>ref\. ter 18:00<\/i>/, 'Cotação de dia anterior deve indicar referência');
});

test('v1413: Motor de priorização coloca Política Monetária acima de notícia corporativa mesmo com nota de fonte menor', async () => {
  const { gerarBriefingEditorialBomDia } = await modEd();
  const dia = '2026-12-09';
  const agora = ms('2026-12-09T10:35:00Z');
  const d = baseDados(dia, {
    agenda: [{ em: '2026-12-09T19:00:00Z', p: 'US', imp: 3, t: 'Interest Rate' }],
    juros: { selic: { v: 13.75 }, ipca12: { v: 4.63 }, copom_prob: { reunioes: [{ nome: 'R1/2027', decisao: '2027-01-28', cenarios: [{ mov_pb: 0, prob: 85 }] }] } },
  });

  const b = gerarBriefingEditorialBomDia(d, dia, agora);
  assert.equal(b.agenda.temFedHoje, true);
  assert.equal(b.agenda.superquarta, false);
  assert.match(b.abertura[0], /Federal Reserve/i);
  assert.equal(b.destaquesAgrupados[0].id, 'politica_monetaria', 'Política monetária deve vir em 1º lugar');
  // Deduplicação: as duas manchetes sobre Fed/Powell devem virar 1 só
  const polItens = b.destaquesAgrupados.find((g) => g.id === 'politica_monetaria').itens;
  assert.equal(polItens.length, 1, 'Manchetes duplicadas sobre o Fed devem ser deduplicadas');
});

test('v1413: Decisão isolada do Copom e divulgação de inflação geram aberturas distintas', async () => {
  const { gerarBriefingEditorialBomDia } = await modEd();

  const dCopom = baseDados('2026-12-09', { agenda: [] });
  const bCopom = gerarBriefingEditorialBomDia(dCopom, '2026-12-09', ms('2026-12-09T10:35:00Z'));
  assert.equal(bCopom.agenda.temCopomHoje, true);
  assert.equal(bCopom.agenda.temFedHoje, false);
  assert.match(bCopom.abertura[0], /Copom/i);

  const dInfl = baseDados('2026-12-10', {
    agenda: [{ em: '2026-12-10T13:30:00Z', p: 'US', imp: 3, t: 'CPI anual', esp: '2,9%', ant: '3,0%' }],
  });
  const bInfl = gerarBriefingEditorialBomDia(dInfl, '2026-12-10', ms('2026-12-10T10:35:00Z'));
  assert.equal(bInfl.agenda.temInflacaoHoje, true);
  assert.match(bInfl.abertura[0], /Inflação ao consumidor \(CPI\)/i);
  assert.notEqual(bCopom.abertura[0], bInfl.abertura[0], 'Abertura editorial deve mudar conforme o dia');
});

test('v1413: Máquina do Tempo explica método, dispersão e limitação (nunca previsão garantida) + consistência Dólar x WDO', async () => {
  const { gerarBriefingEditorialBomDia, formatarBomDiaEditorialHtml } = await modEd();
  const dia = '2026-12-10';
  const agora = ms('2026-12-10T10:35:00Z');
  const d = baseDados(dia, { agenda: [] });

  const b = gerarBriefingEditorialBomDia(d, dia, agora);
  const html = formatarBomDiaEditorialHtml(b, dia, agora);

  assert.match(html, /O termômetro Brasil mede estresse local/i);
  assert.match(html, /980 semanas observadas/i);
  assert.match(html, /variou de −3,8% a \+5,4%/i);
  assert.match(html, /não representa probabilidade de repetição nem garantia/i);
  assert.ok(b.consistencia.alertas.some((a) => /dólar à vista.*WDO/i.test(a)), 'Deve sinalizar divergência entre USDBRL e WDO');
  assert.match(html, /não prova causalidade isolada/i);
});

test('v1413: Integração editorial com a Rádio do Pregão (etapa1.js + aurea-radio-v1406.mjs)', async () => {
  const { gerarBriefingEditorialBomDia } = await modEd();
  const dia = '2026-12-09';
  const d = baseDados(dia, {
    agenda: [{ em: '2026-12-09T19:00:00Z', p: 'US', imp: 3, t: 'Interest Rate' }],
  });
  const b = gerarBriefingEditorialBomDia(d, dia, ms('2026-12-09T10:35:00Z'));

  // Verifica integração no Worker da Rádio
  const radioWorker = fs.readFileSync('cloudflare/diario-screeners/aurea-radio-v1406.mjs', 'utf8');
  assert.match(radioWorker, /bomDiaEditorial/);
  assert.match(radioWorker, /INTEGRAÇÃO EDITORIAL BOM DIA MERCADO/);

  // Verifica integração no roteiro local da Rádio (etapa1.js)
  const etapa1 = fs.readFileSync('src/intelligence/etapa1.js', 'utf8');
  function extrairFuncao(src, nome) {
    const ini = src.indexOf('function ' + nome + '(');
    assert.ok(ini >= 0, 'Função não encontrada: ' + nome);
    let i = src.indexOf('{', ini), depth = 0;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(ini, i + 1); }
    }
    throw new Error('Fechamento não encontrado: ' + nome);
  }
  const sb = {
    RADIO_PROGRAMAS: { abertura: { nome: 'Abertura de Mercado' } },
    traduzirTituloAgenda: (t) => t,
    mercadosAbertosAgora: () => ({ b3Aberto: false, usAberto: false, futurosAberto: true }),
  };
  vm.runInNewContext(
    extrairFuncao(etapa1, 'normalizarTextoRadio') + '\n' + extrairFuncao(etapa1, 'montarRoteiroLocalRadio'),
    sb
  );
  const roteiro = sb.montarRoteiroLocalRadio(
    'manha',
    { br: [], us: [], futuros: [], cripto: [], riskLabel: 'Cautela', riskScore: -10, abertos: { b3Aberto: false, usAberto: false, futurosAberto: true } },
    { nome: 'Cautela global' },
    {},
    [],
    { proximos: [], divulgados: [] },
    '',
    '',
    '',
    null,
    '08:30',
    'boletim',
    'abertura',
    [],
    b.resumoParaNarracao
  );
  assert.match(roteiro, /Superquarta/i, 'Roteiro da Rádio deve incorporar a tese editorial compartilhada');
  assert.match(roteiro, /principal risco do dia/i, 'Roteiro da Rádio deve incorporar o risco principal do Bom Dia');
});
