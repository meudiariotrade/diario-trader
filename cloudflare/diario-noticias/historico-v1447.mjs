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

export const VERSAO_HISTORICO = 1452;

/* v1450: critérios para um acontecimento entrar no catálogo (os mesmos para todos). */
export const CRITERIOS_RELEVANCIA = Object.freeze([
  'Data e fato confirmados por fonte pública citada no próprio evento.',
  'Afetou o mercado brasileiro diretamente ou o risco global por um canal claro (juros, câmbio, commodities, bancos, crédito).',
  'Há ativo brasileiro (ou o Ibovespa e o dólar) com preço público para medir a reação no aparelho.',
  'Não repete o mesmo dia e tipo de outro acontecimento do catálogo.',
  'A data é o primeiro pregão afetado; números de reação nunca vêm do catálogo, são medidos pelo app.',
]);
/* Classificação da causa: o que provocou o acontecimento (usada na comparação de cenários). */
const CAUSA_POR_TIPO = Object.freeze({ juros: 'monetaria', guerra: 'geopolitica', eleicao: 'politica', fato: 'empresa', crise: 'financeira', noticia: 'macro' });

const BCB_JUROS = { nome: 'Banco Central do Brasil — histórico das taxas de juros (Copom)', url: 'https://www.bcb.gov.br/controleinflacao/historicotaxasjuros' };
const FED_JUROS = { nome: 'Federal Reserve — decisões do FOMC', url: 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm' };
const FED_TAPER = Object.freeze({ nome: 'Federal Reserve — depoimento de Bernanke ao Congresso (22/05/2013)', url: 'https://www.federalreserve.gov/newsevents/testimony/bernanke20130522a.htm' });
const SEC_ETF_BTC = Object.freeze({ nome: 'SEC — aprovação dos ETPs de bitcoin à vista (10/01/2024)', url: 'https://www.sec.gov/newsroom/speeches-statements/gensler-statement-spot-bitcoin-011023' });
const W = (titulo, url) => ({ nome: 'Wikipedia — ' + titulo, url });

/* Selic antes de 2018 (não está na reserva da Máquina do Tempo): [data da decisão, taxa nova, direção].
 * Completa de 2014 em diante; antes disso, só as decisões que cercam os eventos do catálogo. Fonte: histórico do Copom no BCB. */
export const SELIC_ANTIGA = Object.freeze([
  ['2002-10-14', 21.0, 'alta'], ['2008-09-10', 13.75, 'alta'], ['2009-01-21', 12.75, 'corte'],
  /* v1450: decisões de 2009 a 2011 para os acontecimentos novos desse período (fonte: histórico do Copom no BCB). */
  ['2009-03-11', 11.25, 'corte'], ['2009-04-29', 10.25, 'corte'], ['2009-06-10', 9.25, 'corte'], ['2009-07-22', 8.75, 'corte'],
  ['2010-04-28', 9.5, 'alta'], ['2010-06-09', 10.25, 'alta'], ['2010-07-21', 10.75, 'alta'],
  ['2011-01-19', 11.25, 'alta'], ['2011-03-02', 11.75, 'alta'], ['2011-04-20', 12.0, 'alta'], ['2011-06-08', 12.25, 'alta'],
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
  payroll_dez_2026: { ativos: ['IBOV', 'USDBRL'], temas: ['emprego', 'recessão', 'juros americanos'], fontes: [{ nome: 'BLS — Employment Situation de novembro de 2026 (04/12/2026)', url: 'https://www.bls.gov/news.release/archives/empsit_12042026.htm' }], resumo: 'O relatório de emprego de novembro, divulgado em 4 de dezembro de 2026, mostrou corte de 6 mil vagas fora do setor agrícola nos EUA.' },
  eleicao_br_2026: { ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais', 'bancos'], temas: ['eleição', 'risco fiscal', 'incerteza política'], fontes: [{ nome: 'Money Times — Ibovespa após a reeleição de Lula (26/10/2026)', url: 'https://www.moneytimes.com.br/ibovespa-26-10-26-lils/' }, W('2026 Brazilian general election', 'https://en.wikipedia.org/wiki/2026_Brazilian_general_election')], resumo: 'No primeiro pregão depois do segundo turno de 25 de outubro de 2026, o Ibovespa caiu forte e o dólar subiu com a reeleição de Lula, resultado que contrariou as pesquisas.' },
  oriente_medio_2026: { ativos: ['PETR4', 'PRIO3', 'IBOV', 'USDBRL'], setores: ['petróleo'], temas: ['guerra', 'petróleo', 'geopolítica'], fontes: [{ nome: 'IstoÉ Dinheiro — mercados em 02/03/2026', url: 'https://istoedinheiro.com.br/dolar-ibovespa-02032026' }], resumo: 'Depois do ataque dos EUA e de Israel ao Irã, o petróleo subiu cerca de 7% em 2 de março de 2026; o dólar subiu 0,6% e o Ibovespa fechou em leve alta, sustentado pela Petrobras.' },
  selic_15_2025: { ativos: ['IBOV', 'ITUB4', 'CYRE3', 'MGLU3'], setores: ['bancos', 'construção', 'varejo'], temas: ['juros altos', 'política monetária', 'inflação'], fontes: [BCB_JUROS] },
  tarifaco_2025: { ativos: ['IBOV', 'USDBRL', 'EMBR3', 'VALE3'], setores: ['exportadoras'], temas: ['tarifas', 'comércio exterior', 'protecionismo'], fontes: [W('Liberation Day tariffs', 'https://en.wikipedia.org/wiki/Liberation_Day_tariffs')] },
  fiscal_br_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['risco fiscal', 'dívida pública', 'câmbio'], fontes: [{ nome: 'Money Times — dólar fecha em recorde (16/12/2024)', url: 'https://www.moneytimes.com.br/dolar-hoje-fecha-alta-16-12-24-lils/' }, { nome: 'CNN Brasil — dólar bate R$ 6,20 (17/12/2024)', url: 'https://www.cnnbrasil.com.br/economia/mercado/dolar-bate-r-620-entenda-por-que-moeda-disparou-e-continua-subindo/' }], resumo: 'Com dúvida sobre o pacote de corte de gastos, o dólar fechou em R$ 6,09 em 16 de dezembro de 2024, recorde nominal, e tocou R$ 6,20 no dia seguinte.' },
  trump_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'dólar', 'emergentes'], fontes: [W('2024 United States presidential election', 'https://en.wikipedia.org/wiki/2024_United_States_presidential_election')] },
  copom_alta_2024: { ativos: ['IBOV', 'ITUB4', 'CYRE3', 'MGLU3'], setores: ['bancos', 'construção', 'varejo'], temas: ['juros', 'política monetária', 'ciclo de alta'], fontes: [BCB_JUROS] },
  fed_corte_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['juros americanos', 'política monetária', 'corte de juros'], fontes: [FED_JUROS] },
  carry_iene_2024: { ativos: ['IBOV', 'USDBRL'], temas: ['carry trade', 'liquidez', 'pânico', 'alavancagem'], fontes: [{ nome: 'ABC News/AP — Nikkei cai mais de 12% (05/08/2024)', url: 'https://abcnews.go.com/US/wireStory/japans-benchmark-nikkei-225-stock-index-tumbles-12-112569010' }, { nome: 'BIS Bulletin 90 — turbulência e desmonte do carry trade (27/08/2024)', url: 'https://www.bis.org/publ/bisbull90.pdf' }], resumo: 'Depois da alta de juros do BoJ e de dados fracos de emprego nos EUA, o Nikkei caiu mais de 12% em 5 de agosto de 2024, no desmonte das operações de carry trade com o iene.' },
  ira_israel_2024: { ativos: ['PETR4', 'IBOV'], setores: ['petróleo'], temas: ['guerra', 'petróleo', 'geopolítica'], fontes: [W('April 2024 Iranian strikes against Israel', 'https://en.wikipedia.org/wiki/April_2024_Iranian_strikes_against_Israel')] },
  etf_btc_2024: { ativos: ['BTC'], temas: ['bitcoin', 'fluxo institucional'], fontes: [SEC_ETF_BTC] },
  israel_gaza_2023: { ativos: ['PETR4', 'IBOV'], setores: ['petróleo'], temas: ['guerra', 'petróleo', 'geopolítica'], fontes: [W('Gaza war', 'https://en.wikipedia.org/wiki/Gaza_war')] },
  copom_corte_2023: { ativos: ['IBOV', 'ITUB4', 'CYRE3', 'MGLU3'], setores: ['bancos', 'construção', 'varejo'], temas: ['juros', 'corte de juros', 'ciclo de queda'], fontes: [BCB_JUROS] },
  svb_2023: { ativos: ['ITUB4', 'BBDC4', 'IBOV'], setores: ['bancos'], temas: ['corrida bancária', 'liquidez', 'crise bancária'], fontes: [W('Collapse of Silicon Valley Bank', 'https://en.wikipedia.org/wiki/Collapse_of_Silicon_Valley_Bank')] },
  ftx_2022: { ativos: ['BTC'], temas: ['bitcoin', 'fraude', 'contágio'], fontes: [W('Bankruptcy of FTX', 'https://en.wikipedia.org/wiki/Bankruptcy_of_FTX')] },
  eleicao_br_2022: { ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['eleição', 'risco fiscal', 'estatais'], fontes: [W('2022 Brazilian general election', 'https://en.wikipedia.org/wiki/2022_Brazilian_general_election')] },
  cpi_91_2022: { ativos: ['IBOV', 'USDBRL'], temas: ['inflação', 'juros americanos'], fontes: [W('2021–2023 inflation surge', 'https://en.wikipedia.org/wiki/2021%E2%80%932023_inflation_surge')] },
  luna_celsius_2022: { ativos: ['BTC'], temas: ['bitcoin', 'contágio', 'alavancagem'], fontes: [W('Terra (blockchain)', 'https://en.wikipedia.org/wiki/Terra_(blockchain)')] },
  fed_alta_2022: { ativos: ['IBOV', 'USDBRL'], temas: ['juros americanos', 'ciclo de alta', 'política monetária'], fontes: [FED_JUROS] },
  ucrania_2022: { ativos: ['PETR4', 'VALE3', 'IBOV', 'USDBRL'], setores: ['petróleo', 'mineração'], temas: ['guerra', 'commodities', 'inflação'], fontes: [W('Russian invasion of Ukraine', 'https://en.wikipedia.org/wiki/Russian_invasion_of_Ukraine')] },
  copom_alta_2021: { ativos: ['IBOV', 'ITUB4', 'CYRE3'], setores: ['bancos', 'construção'], temas: ['juros', 'ciclo de alta', 'inflação'], fontes: [BCB_JUROS] },
  biden_2020: { ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'vacina', 'emergentes'], fontes: [W('2020 United States presidential election', 'https://en.wikipedia.org/wiki/2020_United_States_presidential_election')] },
  selic_2_2020: { ativos: ['IBOV', 'ITUB4', 'CYRE3'], setores: ['bancos', 'construção'], temas: ['juros baixos', 'corte de juros'], fontes: [BCB_JUROS] },
  wti_negativo_2020: { ativos: ['PETR4', 'PRIO3'], setores: ['petróleo'], temas: ['petróleo', 'demanda', 'contango'], fontes: [W('2020 Russia–Saudi Arabia oil price war', 'https://en.wikipedia.org/wiki/2020_Russia%E2%80%93Saudi_Arabia_oil_price_war')] },
  covid_2020: { ativos: ['IBOV', 'USDBRL', 'AZUL4'], setores: ['aéreas', 'turismo'], temas: ['crash', 'pânico', 'liquidez', 'recessão'], fontes: [W('2020 stock market crash', 'https://en.wikipedia.org/wiki/2020_stock_market_crash')],
    antes: { texto: 'Em fevereiro de 2020 a leitura dominante tratava o vírus como problema restrito à China; o Ibovespa marcou recorde em 23/01/2020.', fonte: 'Imprensa da época (curadoria)' } },
  aramco_2019: { ativos: ['PETR4'], setores: ['petróleo'], temas: ['petróleo', 'geopolítica', 'oferta'], fontes: [W('Abqaiq–Khurais attack', 'https://en.wikipedia.org/wiki/Abqaiq%E2%80%93Khurais_attack')] },
  inverno_cripto_2018: { ativos: ['BTC'], temas: ['bitcoin', 'bolha', 'capitulação'], fontes: [{ nome: 'Fortune — bitcoin abaixo de US$ 5.000 (19/11/2018)', url: 'https://fortune.com/2018/11/19/bitcoin-falls-below-5000-for-first-time-in-13-months-as-crypto-selloff-continues/' }], resumo: 'Em 19 de novembro de 2018 o bitcoin caiu abaixo de US$ 5.000 pela primeira vez em 13 meses, numa sequência de vendas no mercado cripto.' },
  eleicao_br_2018: { ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['eleição', 'reformas', 'estatais'], fontes: [W('2018 Brazilian general election', 'https://en.wikipedia.org/wiki/2018_Brazilian_general_election')] },
  caminhoneiros_2018: { ativos: ['PETR4', 'IBOV'], setores: ['petróleo', 'logística'], temas: ['greve', 'interferência', 'combustíveis'], fontes: [W("2018 Brazil truck drivers' strike", 'https://en.wikipedia.org/wiki/2018_Brazil_truck_drivers%27_strike')] },
  joesley_2017: { ativos: ['IBOV', 'USDBRL', 'JBSS3'], temas: ['crise política', 'pânico', 'circuit breaker'], fontes: [W('JBS S.A.', 'https://en.wikipedia.org/wiki/JBS_S.A.')],
    antes: { texto: 'O mercado vinha apostando na aprovação da reforma da Previdência; a gravação divulgada na noite de 17/05 não estava no preço.', fonte: 'Imprensa da época (curadoria)' } },
  trump_2016: { ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'surpresa', 'juros americanos'], fontes: [W('2016 United States presidential election', 'https://en.wikipedia.org/wiki/2016_United_States_presidential_election')],
    antes: { texto: 'As principais pesquisas e os mercados de apostas apontavam Hillary Clinton como favorita.', fonte: 'Pesquisas eleitorais da época (curadoria)' } },
  brexit_2016: { ativos: ['IBOV', 'USDBRL'], temas: ['referendo', 'surpresa', 'aversão a risco'], fontes: [W('2016 UK EU membership referendum', 'https://en.wikipedia.org/wiki/2016_United_Kingdom_European_Union_membership_referendum')],
    antes: { texto: 'Pesquisas e casas de apostas indicavam a permanência do Reino Unido na União Europeia.', fonte: 'Pesquisas e casas de apostas da época (curadoria)' } },
  grau_inv_2015: { ativos: ['IBOV', 'USDBRL', 'PETR4'], temas: ['rebaixamento', 'risco fiscal', 'recessão'], fontes: [{ nome: 'Agência Brasil — S&P rebaixa o Brasil (09/09/2015)', url: 'https://agenciabrasil.ebc.com.br/economia/noticia/2015-09/standardpoors-rebaixa-brasil-e-pais-perde-grau-de-investimento' }], resumo: 'A S&P rebaixou a nota soberana do Brasil de BBB- para BB+, e o país perdeu o grau de investimento.' },
  selic_1425_2015: { ativos: ['IBOV'], temas: ['juros altos', 'recessão', 'inflação'], fontes: [BCB_JUROS] },
  eleicao_br_2014: { ativos: ['IBOV', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['eleição', 'estatais', 'risco fiscal'], fontes: [W('2014 Brazilian general election', 'https://en.wikipedia.org/wiki/2014_Brazilian_general_election')] },
  crimeia_2014: { ativos: ['IBOV', 'VALE3'], temas: ['guerra', 'sanções', 'commodities'], fontes: [W('2014 Russian annexation of Crimea', 'https://en.wikipedia.org/wiki/Annexation_of_Crimea_by_the_Russian_Federation')] },
  taper_2013: { ativos: ['IBOV', 'USDBRL'], temas: ['juros americanos', 'liquidez', 'emergentes'], fontes: [FED_TAPER] },
  europa_2011: { ativos: ['IBOV', 'USDBRL'], temas: ['dívida soberana', 'rebaixamento', 'crise'], fontes: [W('August 2011 stock markets fall', 'https://en.wikipedia.org/wiki/August_2011_stock_markets_fall')] },
  fed_zero_2008: { ativos: ['IBOV', 'USDBRL'], temas: ['juros zero', 'afrouxamento quantitativo', 'crise'], fontes: [FED_JUROS] },
  subprime_2008: { ativos: ['IBOV', 'USDBRL', 'VALE3', 'PETR4'], temas: ['crise de crédito', 'pânico', 'liquidez', 'alavancagem'], fontes: [W('Bankruptcy of Lehman Brothers', 'https://en.wikipedia.org/wiki/Bankruptcy_of_Lehman_Brothers')] },
});

/* Acontecimentos de empresas e da política brasileira que a Máquina do Tempo não cobre (datas do primeiro pregão afetado). */
const EXTRAS = Object.freeze([
  { id: 'americanas_2023', d: '2023-01-12', cat: 'crise', tipo: 'fato', titulo: 'Americanas revela rombo contábil', resumo: 'Na noite de 11/01 a empresa comunicou inconsistências contábeis de cerca de R$ 20 bilhões; e o presidente da empresa renunciou; o primeiro pregão depois foi 12/01.',
    ativos: ['AMER3', 'IBOV'], setores: ['varejo'], temas: ['fraude contábil', 'governança', 'recuperação judicial', 'balanço'],
    fontes: [{ nome: 'CNN Brasil — fato relevante da Americanas (11/01/2023)', url: 'https://www.cnnbrasil.com.br/economia/macroeconomia/fato-relevante-americanas-11-jan-23/' }],
    antes: { texto: 'A empresa tinha classificação de risco no topo da escala local e não havia alerta público de agências antes do comunicado.', fonte: 'Agências de classificação de risco (curadoria)' } },
  { id: 'petrobras_ceo_2021', d: '2021-02-22', cat: 'noticia', tipo: 'fato', titulo: 'Troca do presidente da Petrobras pelo governo', resumo: 'Após críticas à política de preços, o governo indicou um novo presidente para a Petrobras; a indicação saiu na sexta, 19/02, e a ação caiu mais de 16% na abertura de segunda, 22/02.',
    ativos: ['PETR4', 'BBAS3', 'IBOV'], setores: ['estatais', 'petróleo'], temas: ['interferência', 'estatais', 'governança'], fontes: [{ nome: 'O Povo — troca no comando da Petrobras (19/02/2021)', url: 'https://www.opovo.com.br/noticias/economia/2021/02/19/bolsonaro-pede-demissao-de-presidente-da-petrobras-e-indica-general-para-vaga.html' }, { nome: 'Diário do Nordeste — Petrobras cai mais de 16% na abertura (22/02/2021)', url: 'https://diariodonordeste.verdesmares.com.br/negocios/acoes-da-petrobras-caem-mais-de-16-na-abertura-da-bolsa-brasileira-1.3050489' }] },
  { id: 'brumadinho_2019', d: '2019-01-25', cat: 'crise', tipo: 'fato', titulo: 'Rompimento da barragem de Brumadinho (Vale)', resumo: 'A barragem da mina Córrego do Feijão se rompeu numa sexta-feira; a ação da Vale caiu cerca de um quarto no pregão seguinte.',
    ativos: ['VALE3', 'IBOV'], setores: ['mineração'], temas: ['desastre ambiental', 'responsabilidade', 'mineração'], fontes: [W('Brumadinho dam disaster', 'https://en.wikipedia.org/wiki/Brumadinho_dam_disaster')] },
  { id: 'mariana_2015', d: '2015-11-05', cat: 'crise', tipo: 'fato', titulo: 'Rompimento da barragem de Mariana (Samarco)', resumo: 'A barragem de Fundão, da Samarco (Vale e BHP), se rompeu em Mariana (MG).',
    ativos: ['VALE3', 'IBOV'], setores: ['mineração'], temas: ['desastre ambiental', 'responsabilidade', 'mineração'], fontes: [W('Mariana dam disaster', 'https://en.wikipedia.org/wiki/Mariana_dam_disaster')] },
  { id: 'oi_rj_2016', d: '2016-06-20', cat: 'crise', tipo: 'fato', titulo: 'Oi pede recuperação judicial', resumo: 'O grupo Oi entrou com o maior pedido de recuperação judicial do país até então.',
    ativos: ['OIBR3', 'IBOV'], setores: ['telecomunicações'], temas: ['recuperação judicial', 'dívida', 'endividamento'], fontes: [W('Oi (telecommunications)', 'https://en.wikipedia.org/wiki/Oi_(telecommunications)')] },
  { id: 'impeachment_2016', d: '2016-04-18', cat: 'eleicao', tipo: 'eleicao', titulo: 'Câmara aprova abertura do impeachment', resumo: 'A votação de domingo (17/04) autorizou o processo contra a presidente; primeiro pregão depois foi 18/04.',
    ativos: ['IBOV', 'USDBRL', 'PETR4', 'BBAS3'], setores: ['estatais'], temas: ['crise política', 'impeachment', 'estatais'], fontes: [W('Impeachment of Dilma Rousseff', 'https://en.wikipedia.org/wiki/Impeachment_of_Dilma_Rousseff')] },
  { id: 'eleicao_br_2002', d: '2002-10-28', cat: 'eleicao', tipo: 'eleicao', titulo: 'Eleição presidencial Brasil 2002', resumo: 'Fim de um ano de estresse com o risco-país e o dólar em alta; a Selic tinha subido para 21% em outubro.',
    ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'risco país', 'câmbio', 'incerteza política'], fontes: [BCB_JUROS] },
  /* v1450: acontecimentos novos, cada um com fonte pública, data do primeiro pregão afetado, classificação e ativos expostos. */
  { id: 'flash_crash_2010', d: '2010-05-06', cat: 'crise', tipo: 'crise', titulo: 'Flash crash nas bolsas americanas', resumo: 'Em 6 de maio de 2010 os índices americanos despencaram e voltaram em poucos minutos, num colapso momentâneo de liquidez nas negociações eletrônicas.',
    ativos: ['IBOV', 'USDBRL'], temas: ['liquidez', 'volatilidade', 'pânico', 'negociação automatizada'], fontes: [W('2010 flash crash', 'https://en.wikipedia.org/wiki/2010_flash_crash')],
    classificacao: { causa: 'mercado', canal: 'liquidez', alcance: 'global' } },
  { id: 'fukushima_2011', d: '2011-03-11', cat: 'crise', tipo: 'crise', titulo: 'Terremoto, tsunami e acidente nuclear no Japão', resumo: 'O terremoto e o tsunami de 11 de março de 2011 atingiram o Japão e provocaram o acidente na usina nuclear de Fukushima Daiichi.',
    ativos: ['IBOV', 'USDBRL', 'VALE3'], temas: ['desastre', 'choque', 'aversão a risco'], fontes: [W('Fukushima nuclear accident', 'https://en.wikipedia.org/wiki/Fukushima_nuclear_accident')],
    classificacao: { causa: 'desastre', canal: 'aversão a risco', alcance: 'global' } },
  { id: 'lava_jato_2014', d: '2014-03-17', cat: 'noticia', tipo: 'fato', titulo: 'Polícia Federal deflagra a Operação Lava Jato', resumo: 'A operação começou em 17 de março de 2014 e, nos meses seguintes, chegou a contratos da Petrobras e a grandes empreiteiras.',
    ativos: ['PETR4', 'IBOV'], setores: ['petróleo', 'estatais', 'construção'], temas: ['corrupção', 'governança', 'estatais'], fontes: [W('Operation Car Wash', 'https://en.wikipedia.org/wiki/Operation_Car_Wash')],
    classificacao: { causa: 'empresa', canal: 'governança', alcance: 'Brasil' } },
  { id: 'opep_2014', d: '2014-11-27', cat: 'noticia', tipo: 'noticia', titulo: 'OPEP decide não cortar a produção de petróleo', resumo: 'Na reunião de 27 de novembro de 2014 a OPEP decidiu manter a produção em 30 milhões de barris por dia; o Brent caiu US$ 5,17 no dia, para US$ 72,58.',
    ativos: ['PETR4', 'USDBRL', 'IBOV'], setores: ['petróleo'], temas: ['petróleo', 'commodities', 'excesso de oferta'], fontes: [{ nome: 'OPEP — comunicado da 166ª reunião (27/11/2014)', url: 'https://www.opec.org/pr-detail/84-27-nov-2014.html' }, { nome: 'NPR — OPEC Holds Production Steady (27/11/2014)', url: 'https://www.npr.org/sections/thetwo-way/2014/11/27/367013836/opec-holds-production-steady-signaling-lower-fuel-prices' }],
    classificacao: { causa: 'commodities', canal: 'preço do petróleo', alcance: 'global' } },
  { id: 'grecia_2015', d: '2015-07-06', cat: 'crise', tipo: 'crise', titulo: 'Gregos rejeitam o acordo de resgate em referendo', resumo: 'No referendo de domingo, 5 de julho de 2015, a Grécia rejeitou as condições do resgate; o primeiro pregão depois foi 6 de julho.',
    ativos: ['IBOV', 'USDBRL'], temas: ['dívida soberana', 'risco país', 'zona do euro', 'contágio'], fontes: [W('2015 Greek bailout referendum', 'https://en.wikipedia.org/wiki/2015_Greek_bailout_referendum')],
    classificacao: { causa: 'fiscal', canal: 'risco soberano', alcance: 'global' } },
  { id: 'china_2015', d: '2015-08-24', cat: 'crise', tipo: 'crise', titulo: 'Bolsa chinesa desaba e arrasta os mercados', resumo: 'Em 24 de agosto de 2015 a bolsa de Xangai teve uma das maiores quedas do período de turbulência chinesa, com efeito nas bolsas e nas commodities.',
    ativos: ['IBOV', 'VALE3', 'USDBRL'], setores: ['mineração'], temas: ['China', 'commodities', 'pânico', 'desaceleração'], fontes: [W('2015–2016 Chinese stock market turbulence', 'https://en.wikipedia.org/wiki/2015%E2%80%932016_Chinese_stock_market_turbulence')],
    classificacao: { causa: 'financeira', canal: 'commodities e aversão a risco', alcance: 'global' } },
  { id: 'fed_alta_2015', d: '2015-12-17', cat: 'juros', tipo: 'juros', titulo: 'Fed sobe os juros pela primeira vez desde 2006', resumo: 'O Fed elevou a faixa dos Fed Funds para 0,25%–0,50%, encerrando sete anos de juros perto de zero; a tabela oficial do Fed registra a mudança em 17 de dezembro de 2015.',
    ativos: ['IBOV', 'USDBRL'], temas: ['juros', 'Fed', 'política monetária', 'ciclo de alta'], fontes: [FED_JUROS],
    classificacao: { causa: 'monetaria', canal: 'juros americanos e câmbio', alcance: 'global' } },
  { id: 'carne_fraca_2017', d: '2017-03-17', cat: 'noticia', tipo: 'fato', titulo: 'Operação Carne Fraca atinge frigoríficos', resumo: 'Em 17 de março de 2017 a Polícia Federal deflagrou a operação sobre a fiscalização sanitária de frigoríficos, e países suspenderam compras de carne brasileira.',
    ativos: ['BRFS3', 'JBSS3', 'IBOV'], setores: ['frigoríficos', 'alimentos'], temas: ['governança', 'fiscalização', 'exportação'], fontes: [W('Operation Weak Flesh', 'https://en.wikipedia.org/wiki/Operation_Weak_Flesh')],
    classificacao: { causa: 'empresa', canal: 'exportações do setor', alcance: 'setor' } },
  { id: 'argentina_paso_2019', d: '2019-08-12', cat: 'eleicao', tipo: 'eleicao', titulo: 'Prévias na Argentina: oposição vence com folga', resumo: 'Nas primárias de domingo, 11 de agosto de 2019, a chapa de Alberto Fernández teve 47,8% dos votos contra 31,8% do presidente Mauricio Macri; o primeiro pregão depois foi 12 de agosto.',
    ativos: ['IBOV', 'USDBRL'], temas: ['eleição', 'câmbio', 'risco país', 'contágio'], fontes: [W('2019 Argentine general election', 'https://en.wikipedia.org/wiki/2019_Argentine_general_election')],
    classificacao: { causa: 'politica', canal: 'câmbio e risco regional', alcance: 'região' } },
  { id: 'mini_budget_uk_2022', d: '2022-09-23', cat: 'crise', tipo: 'crise', titulo: 'Mini-orçamento britânico derruba libra e títulos', resumo: 'O pacote fiscal anunciado em 23 de setembro de 2022 pelo governo britânico levou a uma venda forte de títulos públicos e da libra.',
    ativos: ['IBOV', 'USDBRL'], temas: ['risco fiscal', 'dívida pública', 'juros longos', 'câmbio'], fontes: [W('2022 United Kingdom mini-budget', 'https://en.wikipedia.org/wiki/September_2022_United_Kingdom_mini-budget')],
    classificacao: { causa: 'fiscal', canal: 'juros longos e câmbio', alcance: 'global' } },
  { id: 'credit_suisse_2023', d: '2023-03-20', cat: 'crise', tipo: 'crise', titulo: 'UBS compra o Credit Suisse em resgate', resumo: 'No domingo, 19 de março de 2023, o UBS acertou a compra do Credit Suisse com apoio do governo suíço; o primeiro pregão depois foi 20 de março.',
    ativos: ['ITUB4', 'BBDC4', 'IBOV'], setores: ['bancos'], temas: ['crise bancária', 'contágio', 'liquidez', 'confiança'], fontes: [W('Acquisition of Credit Suisse by UBS', 'https://en.wikipedia.org/wiki/Acquisition_of_Credit_Suisse_by_UBS')],
    classificacao: { causa: 'financeira', canal: 'bancos e crédito', alcance: 'global' } },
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
    return { ...e, tipo: TIPO_POR_CAT[e.cat] || 'noticia', ativos: x.ativos || ['IBOV', 'USDBRL'], setores: x.setores || [], temas: x.temas || [], fontes: x.fontes || [], resumo: x.resumo || e.resumo, antes: x.antes || null, origem: 'Máquina do Tempo (v1341)' };
  });
  const extras = EXTRAS.map((e) => ({ ...e, setores: e.setores || [], fontes: e.fontes || [], antes: e.antes || null, origem: e.classificacao ? 'Memória histórica (v1450)' : 'Memória histórica (v1447)' }));
  const datasJuros = new Set(base.filter((e) => e.cat === 'juros' && /selic|copom/i.test(e.titulo)).map((e) => e.d));
  const copom = eventosCopom().filter((e) => !datasJuros.has(e.d)).map((e) => ({ ...e, antes: null, origem: 'Decisões do Copom (Banco Central)' }));
  const todos = [...base, ...extras, ...copom].map((e) => {
    const temas = [...new Set([...(e.temas || []), ...(TEMAS_POR_TIPO[e.tipo] || [])])];
    const classificacao = { causa: CAUSA_POR_TIPO[e.tipo] || 'macro', canal: null, alcance: null, ...(e.classificacao || {}) };
    const fontes = (e.fontes || []).filter((f) => f && /^https:\/\//.test(f.url || ''));
    /* Sem fonte externa conferida: fica marcado em vez de receber uma fonte inventada. */
    const verificacao = fontes.length ? 'fonte_externa' : 'sem_fonte_externa';
    return { ...e, fontes, verificacao, temas, classificacao, selic: selicNaData(e.d) };
  });
  return todos.sort((a, b) => b.d.localeCompare(a.d));
}

export function payloadHistorico(agora = Date.now()) {
  const eventos = montarCatalogo();
  return {
    versao: VERSAO_HISTORICO, geradoEm: new Date(agora).toISOString(), total: eventos.length, criterios: CRITERIOS_RELEVANCIA,
    regras: [
      'Ativos listados são os mais expostos por curadoria; a reação real é medida no aparelho com candles diários públicos.',
      'Data = primeiro pregão afetado. Preço "antes" = fechamento do pregão anterior.',
      'Selic e direção na data usam só decisões anteriores (sem olhar o futuro).',
      'Frequência histórica não é probabilidade garantida; amostras pequenas são sinalizadas.',
      'Acontecimento sem fonte externa conferida vem marcado (verificacao = sem_fonte_externa): é curadoria do app, não fato documentado aqui.',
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
