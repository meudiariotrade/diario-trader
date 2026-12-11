/**
 * v1447 — Memória histórica: catálogo único de acontecimentos (dado público, igual para todo mundo).
 * Reaproveita o catálogo da Máquina do Tempo (EVENTOS_HISTORICOS, v1341) e as decisões oficiais do Copom
 * (JUROS_RESERVA, v1347) e acrescenta o que faltava para investigar um acontecimento:
 *  - tipo no mesmo vocabulário do motor central de eventos do app (crise, juros, eleicao, guerra, noticia, fato);
 *  - ativos mais expostos (curadoria; a reação medida no aparelho confirma ou desmente);
 *  - Selic vigente e direção da última decisão na data (para o comparador de cenário);
 *  - temas para achar o trecho certo nos livros da biblioteca do usuário;
 *  - fontes do fato e, quando documentado, o que se esperava antes.
 * Nada aqui vai para o Supabase. A rota GET /v1/historico é estática por versão: cache de 1 dia na borda.
 * Preços e reações NÃO ficam aqui: o aparelho mede com os candles públicos (/v1/candles) e guarda no IndexedDB.
 */

import { EVENTOS_HISTORICOS, JUROS_RESERVA } from './maquina-tempo-v1341.mjs';

export const VERSAO_HISTORICO = 1447;

const BCB_JUROS = { nome: 'Banco Central do Brasil — histórico das taxas de juros (Copom)', url: 'https://www.bcb.gov.br/controleinflacao/historicotaxasjuros' };
const FED_JUROS = { nome: 'Federal Reserve — decisões do FOMC', url: 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm' };
const W = (titulo, url) => ({ nome: 'Wikipedia — ' + titulo, url });

/* Selic antes de 2018 (não está na reserva da Máquina do Tempo): [data da decisão, taxa nova, direção].
 * Completa de 2014 em diante; antes disso, só as decisões que cercam os eventos do catálogo. Fonte: histórico do Copom no BCB. */
const SELIC_ANTIGA = Object.freeze([
  ['2002-10-14', 21.0, 'alta'], ['2008-09-10', 13.75, 'alta'], ['2009-01-21', 12.75, 'corte'],
  ['2011-07-20', 12.5, 'alta'], ['2011-08-31', 12.0, 'corte'], ['2013-04-17', 7.5, 'alta'], ['2013-05-29', 8.0, 'alta'],
  ['2014-01-15', 10.5, 'alta'], ['2014-02-26', 10.75, 'alta'], ['2014-04-02', 11.0, 'alta'], ['2014-10-29', 11.25, 'alta'],
  ['2014-12-03', 11.75, 'alta'], ['2015-01-21', 12.25, 'alta'], ['2015-03-04', 12.75, 'alta'], ['2015-04-29', 13.25, 'alta'],
  ['2015-06-03', 13.75, 'alta'], ['2015-07-29', 14.25, 'alta'], ['2016-10-19', 14.0, 'corte'], ['2016-11-30', 13.75, 'corte'],
  ['2017-01-11', 13.0, 'corte'], ['2017-02-22', 12.25, 'corte'], ['2017-04-12', 11.25, 'corte'], ['2017-05-31', 10.25, 'corte'],
  ['2017-07-26', 9.25, 'corte'], ['2017-09-06', 8.25, 'corte'], ['2017-10-25', 7.5, 'corte'], ['2017-12-06', 7.0, 'corte'],
  ['2018-02-07', 6.75, 'corte'],
]);

/* Enriquecimento dos eventos da Máquina do Tempo, por id. ativos = mais expostos (curadoria, não medição). */
const ENRIQ = Object.freeze({
  payroll_dez_2026: { ativos: ['IBOV', 'USDBRL'], temas: ['emprego', 'recessão', 'juros americanos'] },
  eleicao_br_2026: { ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais', 'bancos'], temas: ['eleição', 'risco fiscal', 'incerteza política'] },
  oriente_medio_2026: { ativos: ['PETR4', 'PRIO3', 'IBOV', 'USDBRL'], setores: ['petróleo'], temas: ['guerra', 'petróleo', 'geopolítica'] },
  selic_15_2025: { ativos: ['IBOV', 'ITUB4', 'CYRE3', 'MGLU3'], setores: ['bancos', 'construção', 'varejo'], temas: ['juros altos', 'política monetária', 'inflação'], fontes: [BCB_JUROS] },
  tarifaco_2025: { ativos: ['IBOV', 'USDBRL', 'EMBR3', 'VALE3'], setores: ['exportadoras'], temas: ['tarifas', 'comércio exterior', 'protecionismo'] },
  fiscal_br_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['risco fiscal', 'dívida pública', 'câmbio'] },
  trump_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'dólar', 'emergentes'] },
  copom_alta_2024: { ativos: ['IBOV', 'ITUB4', 'CYRE3', 'MGLU3'], setores: ['bancos', 'construção', 'varejo'], temas: ['juros', 'política monetária', 'ciclo de alta'], fontes: [BCB_JUROS] },
  fed_corte_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['juros americanos', 'política monetária', 'corte de juros'], fontes: [FED_JUROS] },
  carry_iene_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['carry trade', 'liquidez', 'pânico', 'alavancagem'] },
  ira_israel_2024: { ativos: ['PETR4', 'IBOV'], setores: ['petróleo'], temas: ['guerra', 'petróleo', 'geopolítica'] },
  etf_btc_2024: { ativos: ['BTC'], temas: ['bitcoin', 'fluxo institucional'] },
  israel_gaza_2023: { ativos: ['PETR4', 'IBOV'], setores: ['petróleo'], temas: ['guerra', 'petróleo', 'geopolítica'] },
  copom_corte_2023: { ativos: ['IBOV', 'ITUB4', 'CYRE3', 'MGLU3'], setores: ['bancos', 'construção', 'varejo'], temas: ['juros', 'corte de juros', 'ciclo de queda'], fontes: [BCB_JUROS] },
  svb_2023: { ativos: ['ITUB4', 'BBDC4', 'IBOV'], setores: ['bancos'], temas: ['corrida bancária', 'liquidez', 'crise bancária'], fontes: [W('Collapse of Silicon Valley Bank', 'https://en.wikipedia.org/wiki/Collapse_of_Silicon_Valley_Bank')] },
  ftx_2022: { ativos: ['BTC'], temas: ['bitcoin', 'fraude', 'contágio'], fontes: [W('Bankruptcy of FTX', 'https://en.wikipedia.org/wiki/Bankruptcy_of_FTX')] },
  eleicao_br_2022: { ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['eleição', 'risco fiscal', 'estatais'] },
  cpi_91_2022: { ativos: ['IBOV', 'USDBRL'], temas: ['inflação', 'juros americanos'] },
  luna_celsius_2022: { ativos: ['BTC'], temas: ['bitcoin', 'contágio', 'alavancagem'] },
  fed_alta_2022: { ativos: ['IBOV', 'USDBRL'], temas: ['juros americanos', 'ciclo de alta', 'política monetária'], fontes: [FED_JUROS] },
  ucrania_2022: { ativos: ['PETR4', 'VALE3', 'IBOV', 'USDBRL'], setores: ['petróleo', 'mineração'], temas: ['guerra', 'commodities', 'inflação'], fontes: [W('Russian invasion of Ukraine', 'https://en.wikipedia.org/wiki/Russian_invasion_of_Ukraine')] },
  copom_alta_2021: { ativos: ['IBOV', 'ITUB4', 'CYRE3'], setores: ['bancos', 'construção'], temas: ['juros', 'ciclo de alta', 'inflação'], fontes: [BCB_JUROS] },
  biden_2020: { ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'vacina', 'emergentes'] },
  selic_2_2020: { ativos: ['IBOV', 'ITUB4', 'CYRE3'], setores: ['bancos', 'construção'], temas: ['juros baixos', 'corte de juros'], fontes: [BCB_JUROS] },
  wti_negativo_2020: { ativos: ['PETR4', 'PRIO3'], setores: ['petróleo'], temas: ['petróleo', 'demanda', 'contango'] },
  covid_2020: { ativos: ['IBOV', 'USDBRL', 'AZUL4'], setores: ['aéreas', 'turismo'], temas: ['crash', 'pânico', 'liquidez', 'recessão'], fontes: [W('2020 stock market crash', 'https://en.wikipedia.org/wiki/2020_stock_market_crash')],
    antes: { texto: 'Em fevereiro de 2020 a leitura dominante tratava o vírus como problema restrito à China; o Ibovespa marcou recorde em 23/01/2020.', fonte: 'Imprensa da época (curadoria)' } },
  aramco_2019: { ativos: ['PETR4'], setores: ['petróleo'], temas: ['petróleo', 'geopolítica', 'oferta'] },
  inverno_cripto_2018: { ativos: ['BTC'], temas: ['bitcoin', 'bolha', 'capitulação'] },
  eleicao_br_2018: { ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['eleição', 'reformas', 'estatais'] },
  caminhoneiros_2018: { ativos: ['PETR4', 'IBOV'], setores: ['petróleo', 'logística'], temas: ['greve', 'interferência', 'combustíveis'] },
  joesley_2017: { ativos: ['IBOV', 'USDBRL', 'JBSS3'], temas: ['crise política', 'pânico', 'circuit breaker'],
    antes: { texto: 'O mercado vinha apostando na aprovação da reforma da Previdência; a gravação divulgada na noite de 17/05 não estava no preço.', fonte: 'Imprensa da época (curadoria)' } },
  trump_2016: { ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'surpresa', 'juros americanos'],
    antes: { texto: 'As principais pesquisas e os mercados de apostas apontavam Hillary Clinton como favorita.', fonte: 'Pesquisas eleitorais da época (curadoria)' } },
  brexit_2016: { ativos: ['IBOV', 'USDBRL'], temas: ['referendo', 'surpresa', 'aversão a risco'], fontes: [W('2016 UK EU membership referendum', 'https://en.wikipedia.org/wiki/2016_United_Kingdom_European_Union_membership_referendum')],
    antes: { texto: 'Pesquisas e casas de apostas indicavam a permanência do Reino Unido na União Europeia.', fonte: 'Pesquisas e casas de apostas da época (curadoria)' } },
  grau_inv_2015: { ativos: ['IBOV', 'USDBRL', 'PETR4'], temas: ['rebaixamento', 'risco fiscal', 'recessão'] },
  selic_1425_2015: { ativos: ['IBOV'], temas: ['juros altos', 'recessão', 'inflação'], fontes: [BCB_JUROS] },
  eleicao_br_2014: { ativos: ['IBOV', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['eleição', 'estatais', 'risco fiscal'] },
  crimeia_2014: { ativos: ['IBOV', 'VALE3'], temas: ['guerra', 'sanções', 'commodities'] },
  taper_2013: { ativos: ['IBOV', 'USDBRL'], temas: ['juros americanos', 'liquidez', 'emergentes'] },
  europa_2011: { ativos: ['IBOV', 'USDBRL'], temas: ['dívida soberana', 'rebaixamento', 'crise'] },
  fed_zero_2008: { ativos: ['IBOV', 'USDBRL'], temas: ['juros zero', 'afrouxamento quantitativo', 'crise'], fontes: [FED_JUROS] },
  subprime_2008: { ativos: ['IBOV', 'USDBRL', 'VALE3', 'PETR4'], temas: ['crise de crédito', 'pânico', 'liquidez', 'alavancagem'], fontes: [W('Bankruptcy of Lehman Brothers', 'https://en.wikipedia.org/wiki/Bankruptcy_of_Lehman_Brothers')] },
});

/* Acontecimentos de empresas e da política brasileira que a Máquina do Tempo não cobre (datas do primeiro pregão afetado). */
const EXTRAS = Object.freeze([
  { id: 'americanas_2023', d: '2023-01-12', cat: 'crise', tipo: 'fato', titulo: 'Americanas revela rombo contábil', resumo: 'Na noite de 11/01 a empresa comunicou inconsistências contábeis de cerca de R$ 20 bilhões; a ação desabou no pregão seguinte e a empresa pediu recuperação judicial dias depois.',
    ativos: ['AMER3', 'IBOV'], setores: ['varejo'], temas: ['fraude contábil', 'governança', 'recuperação judicial', 'balanço'],
    antes: { texto: 'A empresa tinha classificação de risco no topo da escala local e não havia alerta público de agências antes do comunicado.', fonte: 'Agências de classificação de risco (curadoria)' } },
  { id: 'petrobras_ceo_2021', d: '2021-02-19', cat: 'noticia', tipo: 'fato', titulo: 'Troca do presidente da Petrobras pelo governo', resumo: 'Após críticas à política de preços, o governo indicou um novo presidente para a Petrobras; a ação caiu forte no pregão de 22/02.',
    ativos: ['PETR4', 'BBAS3', 'IBOV'], setores: ['estatais', 'petróleo'], temas: ['interferência', 'estatais', 'governança'] },
  { id: 'brumadinho_2019', d: '2019-01-25', cat: 'crise', tipo: 'fato', titulo: 'Rompimento da barragem de Brumadinho (Vale)', resumo: 'A barragem da mina Córrego do Feijão se rompeu numa sexta-feira; a ação da Vale caiu cerca de um quarto no pregão seguinte.',
    ativos: ['VALE3', 'IBOV'], setores: ['mineração'], temas: ['desastre ambiental', 'responsabilidade', 'mineração'], fontes: [W('Brumadinho dam disaster', 'https://en.wikipedia.org/wiki/Brumadinho_dam_disaster')] },
  { id: 'mariana_2015', d: '2015-11-05', cat: 'crise', tipo: 'fato', titulo: 'Rompimento da barragem de Mariana (Samarco)', resumo: 'A barragem de Fundão, da Samarco (Vale e BHP), se rompeu em Mariana (MG).',
    ativos: ['VALE3', 'IBOV'], setores: ['mineração'], temas: ['desastre ambiental', 'responsabilidade', 'mineração'], fontes: [W('Mariana dam disaster', 'https://en.wikipedia.org/wiki/Mariana_dam_disaster')] },
  { id: 'oi_rj_2016', d: '2016-06-20', cat: 'crise', tipo: 'fato', titulo: 'Oi pede recuperação judicial', resumo: 'O grupo Oi entrou com o maior pedido de recuperação judicial do país até então.',
    ativos: ['OIBR3', 'IBOV'], setores: ['telecomunicações'], temas: ['recuperação judicial', 'dívida', 'endividamento'] },
  { id: 'impeachment_2016', d: '2016-04-18', cat: 'eleicao', tipo: 'eleicao', titulo: 'Câmara aprova abertura do impeachment', resumo: 'A votação de domingo (17/04) autorizou o processo contra a presidente; primeiro pregão depois foi 18/04.',
    ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['crise política', 'impeachment', 'estatais'] },
  { id: 'eleicao_br_2002', d: '2002-10-28', cat: 'eleicao', tipo: 'eleicao', titulo: 'Eleição presidencial Brasil 2002', resumo: 'Fim de um ano de estresse com o risco-país e o dólar em alta; a Selic tinha subido para 21% em outubro.',
    ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'risco país', 'câmbio', 'incerteza política'], fontes: [BCB_JUROS] },
]);

const TIPO_POR_CAT = Object.freeze({ crise: 'crise', juros: 'juros', eleicao: 'eleicao', guerra: 'guerra', noticia: 'noticia' });
const TEMAS_POR_TIPO = Object.freeze({
  crise: ['crise', 'pânico', 'liquidez'], juros: ['juros', 'banco central', 'inflação'], eleicao: ['eleição', 'incerteza'],
  guerra: ['guerra', 'geopolítica'], noticia: ['notícia'], fato: ['fato relevante', 'governança'],
});

/* Decisões do Copom que mudaram a Selic (2018 em diante, da reserva oficial da Máquina do Tempo) viram acontecimentos. */
export function eventosCopom(reserva = JUROS_RESERVA.selic) {
  const out = [];
  for (let i = 1; i < reserva.length; i++) {
    const [d, v] = reserva[i], ant = reserva[i - 1][1], dir = v > ant ? 'alta' : 'corte';
    const pp = Math.round(Math.abs(v - ant) * 100) / 100;
    const txt = (x) => x.toFixed(2).replace('.', ',') + '%';
    out.push({
      id: 'copom_' + d, d, cat: 'juros', tipo: 'juros', copom: true,
      titulo: `Copom ${dir === 'alta' ? 'sobe' : 'corta'} a Selic para ${txt(v)}`,
      resumo: `Decisão de ${d.split('-').reverse().join('/')}: Selic de ${txt(ant)} para ${txt(v)} (${dir === 'alta' ? '+' : '-'}${String(pp).replace('.', ',')} p.p.). A decisão sai à noite; o primeiro pregão afetado é o dia seguinte.`,
      ativos: ['IBOV', 'USDBRL', 'ITUB4', 'CYRE3'], setores: ['bancos', 'construção', 'varejo'],
      temas: ['juros', 'política monetária', dir === 'alta' ? 'ciclo de alta' : 'corte de juros'], fontes: [BCB_JUROS],
      selicDepois: v, selicAntes: ant, direcaoDecisao: dir,
    });
  }
  return out;
}

/* Selic vigente na data e direção da última mudança (antes ou no próprio dia, sem olhar o futuro). */
export function selicNaData(d, reserva = JUROS_RESERVA.selic) {
  const ult = SELIC_ANTIGA[SELIC_ANTIGA.length - 1][1];
  const tab = [...SELIC_ANTIGA.map(([x, v, dir]) => ({ d: x, v, dir })), ...reserva.map(([x, v], i) => ({ d: x, v, dir: v > (i ? reserva[i - 1][1] : ult) ? 'alta' : 'corte' }))]
    .sort((a, b) => a.d.localeCompare(b.d));
  let at = null;
  for (const x of tab) { if (x.d < d) at = x; else break; }
  if (!at) return null;
  /* Antes de 2014 a tabela é pontual (cerca os eventos do catálogo); uma data nova nesse trecho pode cair entre decisões. */
  return { valor: at.v, desde: at.d, direcao: at.dir, fonte: BCB_JUROS.nome, completo: d >= '2014-01-01' };
}

/* Catálogo final: Máquina do Tempo + extras + Copom, sem duplicar o mesmo dia e tipo. */
export function montarCatalogo() {
  const base = EVENTOS_HISTORICOS.map((e) => {
    const x = ENRIQ[e.id] || {};
    return { ...e, tipo: TIPO_POR_CAT[e.cat] || 'noticia', ativos: x.ativos || ['IBOV', 'USDBRL'], setores: x.setores || [], temas: x.temas || [], fontes: x.fontes || [], antes: x.antes || null, origem: 'Máquina do Tempo (v1341)' };
  });
  const extras = EXTRAS.map((e) => ({ ...e, setores: e.setores || [], fontes: e.fontes || [], antes: e.antes || null, origem: 'Memória histórica (v1447)' }));
  const datasJuros = new Set(base.filter((e) => e.cat === 'juros' && /selic|copom/i.test(e.titulo)).map((e) => e.d));
  const copom = eventosCopom().filter((e) => !datasJuros.has(e.d)).map((e) => ({ ...e, antes: null, origem: 'Decisões do Copom (Banco Central)' }));
  const todos = [...base, ...extras, ...copom].map((e) => {
    const temas = [...new Set([...(e.temas || []), ...(TEMAS_POR_TIPO[e.tipo] || [])])];
    return { ...e, temas, selic: selicNaData(e.d) };
  });
  return todos.sort((a, b) => b.d.localeCompare(a.d));
}

export function payloadHistorico(agora = Date.now()) {
  const eventos = montarCatalogo();
  return {
    versao: VERSAO_HISTORICO, geradoEm: new Date(agora).toISOString(), total: eventos.length,
    regras: [
      'Ativos listados são os mais expostos por curadoria; a reação real é medida no aparelho com candles diários públicos.',
      'Data = primeiro pregão afetado. Preço "antes" = fechamento do pregão anterior.',
      'Selic e direção na data usam só decisões anteriores (sem olhar o futuro).',
      'Frequência histórica não é probabilidade garantida; amostras pequenas são sinalizadas.',
    ],
    fontesPreco: 'Yahoo Finance via /v1/candles do Diário (cache de borda)',
    eventos,
  };
}

/** Rota pública GET /v1/historico (estática por versão; cache de 1 dia na borda). */
export async function historicoRotaV1447(req, env, E) {
  const cache = globalThis.caches?.default;
  const ck = new Request(new URL(req.url).origin + '/v1/historico?v=' + VERSAO_HISTORICO);
  if (cache) {
    const hit = await cache.match(ck).catch(() => null);
    if (hit) return E(await hit.json(), req, env, 200, 'public, max-age=86400');
  }
  const body = payloadHistorico();
  if (cache) await cache.put(ck, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' } })).catch(() => {});
  return E(body, req, env, 200, 'public, max-age=86400');
}
