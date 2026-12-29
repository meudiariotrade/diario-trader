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

  // v1791: o Telegram manda o Bom Dia curto; o formato longo continua em formatarBomDiaEditorialHtml.
  const curto = montarTelegramV1314('bomdia', d, dia, agora);
  assert.match(curto, /Superquarta/i);
  assert.match(curto, /<code>16:00<\/code> 🇺🇸 Decisão de juros do Fed <b>\[Destaque\]<\/b>/);
  assert.ok(curto.length <= 3900, 'Bom Dia curto cabe numa mensagem');
  const { gerarBriefingEditorialBomDia, formatarBomDiaEditorialHtml } = await modEd();
  const html = formatarBomDiaEditorialHtml(gerarBriefingEditorialBomDia(d, dia, agora), dia, agora);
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

test('v1415: Paridade exata entre tela de Mercado (TraderAdr.view) e Bom Dia Mercado no pré-mercado de EWZ e ADRs', async () => {
  const { gerarBriefingEditorialBomDia, formatarBomDiaEditorialHtml, ADR_LISTA_PADRAO } = await modEd();
  const { escolherCapaTelegram } = await modTg();

  // Carrega o TraderAdr real da tela de Mercado para validar paridade 1:1
  const runtimeSrc = fs.readFileSync('src/domains/core/01-runtime-estilos.js', 'utf8');
  const idx = runtimeSrc.indexOf('w.TraderAdr = Object.freeze');
  assert.ok(idx > 0, 'TraderAdr não encontrado em 01-runtime-estilos.js');
  const ini = runtimeSrc.lastIndexOf('(function (w) {', idx);
  const fim = runtimeSrc.indexOf('})(typeof window > "u" ? globalThis : window)', idx);
  const sb = {};
  vm.runInNewContext(runtimeSrc.slice(ini, fim) + '})(this);', sb);
  assert.ok(sb.TraderAdr && typeof sb.TraderAdr.view === 'function');

  // 2026-12-10 08:30 BRT = 2026-12-10 06:30 NY (janela ativa de pré-mercado NY: 04:00–09:30)
  const dia = '2026-12-10';
  const agora = ms('2026-12-10T11:30:00Z');
  const atPre = '2026-12-10T11:25:00.000Z';
  const atReg = '2026-12-09T21:00:00.000Z';

  const makeAdr = (s, n, regPx, regChp, prePx, preChp, delay = 'delayed_streaming_900') => ({
    s,
    n,
    px: prePx,
    chp: preChp,
    base: regPx,
    state: 'pre',
    phase: 'pre',
    regular: { px: regPx, chp: regChp, at: atReg, fonte: 'TradingView', delay },
    pre: { px: prePx, chp: preChp, at: atPre, fonte: 'TradingView', delay },
    pos: null,
    overnight: null,
    atraso: delay.startsWith('delayed'),
    fonte: 'tv',
  });

  // Cenário crítico: EWZ e ADRs fecharam POSITIVOS ontem, mas estão NEGATIVOS no pré-mercado de hoje
  const adrsPayload = {
    revision: 'v295',
    consultedAt: '2026-12-10T11:29:00.000Z',
    fonte: 'TradingView · Yahoo como reserva',
    atraso: true,
    estado: 'pre',
    phase: 'pre',
    itens: [
      makeAdr('EWZ', 'iShares MSCI Brazil ETF', 31.50, 1.20, 30.87, -2.00),
      makeAdr('ITUB', 'Itau Unibanco', 6.30, 0.90, 6.24, -0.95),
      makeAdr('PBR', 'Petroleo Brasileiro', 14.20, 1.40, 14.00, -1.41),
      makeAdr('VALE', 'Vale S.A.', 10.80, 1.10, 10.60, -1.85),
      makeAdr('GGB', 'Gerdau S.A.', 3.60, 0.80, 3.56, null), // testa cálculo automático sobre fechamento anterior
      makeAdr('BBD', 'Banco Bradesco', 2.85, 0.50, 2.82, -1.05),
      makeAdr('ABEV', 'Ambev S.A.', 2.40, 0.40, 2.38, -0.83),
    ],
  };

  // /v1/mercado ainda traz o fechamento positivo de ontem para o EWZ (+1,20%)
  const d = baseDados(dia, {
    mercado: {
      mercados: {
        grupos: [{
          g: 'global',
          itens: [
            { s: 'CME_MINI:ES1!', px: 7340, d1: 0.15, horarioPreco: `${dia}T11:20:00Z` },
            { s: 'CME_MINI:NQ1!', px: 21500, d1: 0.10, horarioPreco: `${dia}T11:20:00Z` },
            { s: 'AMEX:EWZ', px: 31.50, d1: 1.20, horarioPreco: atReg },
            { s: 'FX_IDC:USDBRL', px: 5.7500, d1: 0.45, horarioPreco: `${dia}T11:25:00Z` },
          ],
        }],
      },
    },
    adrs: adrsPayload,
    mesa: { itens: [] },
  });

  const b = gerarBriefingEditorialBomDia(d, dia, agora);
  assert.ok(b);
  const html = formatarBomDiaEditorialHtml(b, dia, agora);

  // 1. Paridade exata com TraderAdr.view() para EWZ e cada ADR
  const ewzBriefing = b.mercados.cotacoes.find((c) => c.key === 'ewz');
  const ewzTela = sb.TraderAdr.view(adrsPayload.itens[0], new Date(agora));
  assert.equal(ewzBriefing.px, ewzTela.active.px, 'Mesma cotação do EWZ que a tela de Mercado');
  assert.equal(ewzBriefing.d1, ewzTela.change, 'Mesma variação percentual do EWZ que a tela de Mercado');
  assert.equal(ewzBriefing.at, ewzTela.active.at, 'Mesma referência temporal do EWZ');
  assert.equal(ewzBriefing.fonte, ewzTela.active.fonte, 'Mesma fonte do EWZ');
  assert.equal(ewzBriefing.ehPreMercado, true);
  assert.equal(ewzBriefing.atrasado, true);

  for (const raw of adrsPayload.itens.slice(1)) {
    const adrBrief = b.mercados.adrs.find((a) => a.s === raw.s);
    const adrTela = sb.TraderAdr.view(raw, new Date(agora));
    assert.ok(adrBrief, `ADR ${raw.s} deve estar presente no briefing`);
    assert.equal(adrBrief.px, adrTela.active.px, `Mesma cotação para ${raw.s}`);
    assert.equal(adrBrief.at, adrTela.active.at, `Mesma referência temporal para ${raw.s}`);
    assert.equal(adrBrief.fonte, adrTela.active.fonte, `Mesma fonte para ${raw.s}`);
    if (raw.pre.chp != null) {
      assert.equal(adrBrief.d1, adrTela.change, `Mesma variação percentual para ${raw.s}`);
    } else {
      const esperado = ((raw.pre.px / raw.regular.px) - 1) * 100;
      assert.ok(Math.abs(adrBrief.d1 - esperado) < 1e-6, `Deve calcular variação de ${raw.s} sobre fechamento anterior`);
    }
  }

  // 2. Regras de apresentação no HTML
  assert.match(html, /EWZ \(Brasil em NY\): <code>US\$ 30,87<\/code> \(−2,00%\) <i>pré-mercado · atrasada · fech\. ant\. US\$ 31,50 \(\+1,20%\)<\/i>/);
  assert.match(html, /<b>🇧🇷 ADRs brasileiras em NY<\/b>/);
  assert.match(html, /Itaú \(ITUB\): <code>US\$ 6,24<\/code> \(−0,95%\) <i>pré-mercado · atrasada · fech\. ant\. US\$ 6,30 \(\+0,90%\)<\/i>/);
  assert.match(html, /Petrobras \(PBR\): <code>US\$ 14,00<\/code> \(−1,41%\)/);
  assert.match(html, /Vale \(VALE\): <code>US\$ 10,60<\/code> \(−1,85%\)/);
  assert.match(html, /Gerdau \(GGB\): <code>US\$ 3,56<\/code> \(−1,11%\)/);

  // 3. Inteligência editorial reflete o pré-mercado negativo (não o fechamento positivo de ontem)
  const aberturaTxt = b.abertura.join(' ');
  assert.match(aberturaTxt, /EWZ \(Brasil em NY\) no pré-mercado −2,00%/);
  assert.match(aberturaTxt, /ADRs brasileiras operam em queda no pré-mercado de NY/);
  assert.match(aberturaTxt, /vira para queda no pré-mercado/i);

  // 4. Capa do Telegram também usa EWZ pré-mercado e escolhe bolsa-baixa
  const capa = escolherCapaTelegram('bomdia', d, dia, agora);
  assert.equal(capa.cena, 'bolsa-baixa');
  assert.match(capa.caption, /EWZ US\$ 30,87 \(−2,00% pré\)/);
  assert.ok(ADR_LISTA_PADRAO.includes('ITUB') && ADR_LISTA_PADRAO.includes('PBR') && ADR_LISTA_PADRAO.includes('VALE') && ADR_LISTA_PADRAO.includes('GGB'));
});

test('v1415: Quando não há negociação de pré-mercado disponível, informa explicitamente último fechamento', async () => {
  const { gerarBriefingEditorialBomDia, formatarBomDiaEditorialHtml } = await modEd();
  const dia = '2026-12-10';
  const agora = ms('2026-12-10T11:30:00Z');
  const atReg = '2026-12-09T21:00:00.000Z';

  const d = baseDados(dia, {
    adrs: {
      fonte: 'TradingView',
      atraso: false,
      estado: 'closed',
      phase: 'closed',
      itens: [
        { s: 'EWZ', n: 'EWZ', px: 31.15, chp: -0.65, base: 31.35, state: 'closed', phase: 'closed', regular: { px: 31.15, chp: -0.65, at: atReg, fonte: 'TradingView', delay: 'streaming' }, pre: null, pos: null, overnight: null, atraso: false, fonte: 'tv' },
        { s: 'VALE', n: 'Vale S.A.', px: 10.80, chp: 0.50, base: 10.75, state: 'closed', phase: 'closed', regular: { px: 10.80, chp: 0.50, at: atReg, fonte: 'TradingView', delay: 'streaming' }, pre: null, pos: null, overnight: null, atraso: false, fonte: 'tv' },
      ],
    },
  });

  const b = gerarBriefingEditorialBomDia(d, dia, agora);
  const html = formatarBomDiaEditorialHtml(b, dia, agora);
  assert.match(html, /EWZ \(Brasil em NY\): <code>US\$ 31,15<\/code> \(−0,65%\).*<i>último fechamento<\/i>/);
  assert.match(html, /Vale \(VALE\): <code>US\$ 10,80<\/code> \(\+0,50%\).*<i>último fechamento<\/i>/);
  assert.doesNotMatch(html, /EWZ \(Brasil em NY\):.*pré-mercado/);
});
