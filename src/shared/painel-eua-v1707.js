/* v1707 — Painel econômico dos EUA no Terminal (comando EUA), com dados desde 1990.
 * Lê um arquivo só, dados-publicos/macro-eua-90.json (scripts/atualizar-macro-eua.mjs): FRED, BEA, Fed, Shiller e Yahoo.
 * As contas (12 meses, 3 e 6 meses anualizados, variação) rodam aqui, em cima do número oficial. Nada é estimado.
 * O catálogo abaixo é a única lista de séries: o robô coleta o que ele pede. */
(function (root, fab) {
  const api = fab(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioPainelEUA = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const BASE = 1988; // primeiro mês guardado: jan/1988, para a variação de 12 meses existir em 1990
  /* Gráfico: t título · s [rótulo, série, conta, divisor] · u unidade · c casas · ref linha tracejada · f fonte · n nota
   * Contas: n nível · yoy 12 meses · mom mês · dif diferença · a3/a6 anualizado · mm3 média de 3 · s12 soma de 12 meses · tri trimestre anualizado */
  const g = (t, s, u, f, o) => Object.assign({ t, s, u, f, c: u === '%' ? 2 : 1 }, o || {});
  const P = '%', META = { ref: 2, refT: 'Meta de 2%' }, ZERO = { ref: 0 };
  const ABAS = [
    { id: 'visao', n: 'Visão geral' },
    { id: 'recessao', n: 'Recessão', g: [
      g('Curva: 10 anos menos 3 meses', [['10a − 3m', 'T10Y3M', 'n']], 'p.p.', 'Tesouro dos EUA · FRED', { ref: 0, c: 2, n: 'Abaixo de zero, o juro curto está acima do longo. As recessões desde 1990 vieram depois de uma inversão, com atraso variável.' }),
      g('Curva: 10 anos menos 2 anos', [['10a − 2a', 'T10Y2Y', 'n']], 'p.p.', 'Tesouro dos EUA · FRED', { ref: 0, c: 2 }),
      g('Regra de Sahm', [['Sahm', 'SAHMREALTIME', 'n']], 'p.p.', 'Claudia Sahm · FRED', { ref: 0.5, refT: 'Gatilho 0,5', c: 2, corte: [-1, 5], n: 'Alta do desemprego (média de 3 meses) sobre a mínima dos 12 meses anteriores. A escala para em 5; 2020 passou disso.' }),
      g('Probabilidade de recessão (modelo)', [['Probabilidade', 'RECPROUSM156N', 'n']], P, 'Chauvet e Piger · FRED', { n: 'Modelo estatístico com emprego, indústria, renda e vendas. Sai com cerca de 2 meses de atraso.' }),
      g('Índice de atividade do Fed de Chicago', [['Média de 3 meses', 'CFNAIMA3', 'n']], 'pts', 'Fed de Chicago · FRED', { ref: -0.7, refT: 'Alerta −0,7', c: 2 }),
      g('Pedidos de seguro-desemprego', [['Média do mês', 'ICSA', 'n', 1e3]], 'mil', 'Dep. do Trabalho · FRED', { c: 0, corte: [0, 1000], n: 'A escala para em 1 milhão; na pandemia passou de 4 milhões.' }),
      g('Crédito das empresas Baa menos 10 anos', [['Baa − 10a', 'BAA10Y', 'n']], 'p.p.', "Moody's · FRED", { c: 2, n: 'Quanto a empresa paga acima do Tesouro. O índice de alto risco (ICE) só é liberado para os últimos 3 anos, por isso não entra.' }),
      g('Vendas de caminhões pesados', [['Média de 3 meses', 'HTRUCKSSAAR', 'mm3', 1e-3]], 'mil por ano', 'BEA · FRED', { c: 0, n: 'Desde 1970 a média ficou 20% abaixo do topo de 3 anos em 9 ocasiões: 6 com recessão por perto; 1971, 2016 e 2025, sem. Não marca o topo da bolsa: nas 5 quedas grandes do S&P desde 1985, o topo dos caminhões veio de 3 a 33 meses antes.' }),
      g('Desemprego', [['Desemprego', 'UNRATE', 'n']], P, 'BLS · FRED', { c: 1 })] },
    { id: 'atividade', n: 'Atividade', g: [
      g('PIB, trimestre anualizado', [['PIB real', 'A191RL1Q225SBEA', 'n']], P, 'BEA · FRED', { ref: 0, c: 1, corte: [-12, 12], n: 'A escala vai de −12% a +12%; 2020 passou disso nos dois sentidos.' }),
      g('PIB real em 12 meses', [['PIB real', 'GDPC1', 'yoy']], P, 'BEA · FRED', ZERO),
      g('Produção industrial em 12 meses', [['Total', 'INDPRO', 'yoy'], ['Manufatura', 'IPMAN', 'yoy']], P, 'Fed · FRED', ZERO),
      g('Uso da capacidade instalada', [['Uso', 'TCU', 'n']], P, 'Fed · FRED', { c: 1 }),
      g('Indústria: pesquisas regionais do Fed', [['Filadélfia', 'GACDFSA066MSFRBPHI', 'mm3'], ['Nova York', 'GACDISA066MSFRBNY', 'mm3']], 'pts', 'Fed da Filadélfia e de Nova York · FRED', { ref: 0, n: 'Média de 3 meses; acima de zero, mais empresas dizem que melhorou. Não é o ISM, que é pago.' }),
      g('Indústria do Texas', [['Dallas', 'BACTSAMFRBDAL', 'mm3']], 'pts', 'Fed de Dallas · FRED', ZERO),
      g('Vendas no varejo em 12 meses', [['Nominal', 'RSAFS', 'yoy'], ['Descontada a inflação', 'RRSFS', 'yoy']], P, 'Census · FRED', ZERO),
      g('Encomendas de bens duráveis em 12 meses', [['Total', 'DGORDER', 'yoy'], ['Capital, sem defesa e aviões', 'NEWORDER', 'yoy']], P, 'Census · FRED', ZERO),
      g('Venda de veículos', [['Milhões por ano', 'TOTALSA', 'n']], 'mi', 'BEA · FRED'),
      g('Estoques sobre vendas', [['Meses de venda', 'ISRATIO', 'n']], 'x', 'Census · FRED', { c: 2 }),
      g('Empréstimos às empresas em 12 meses', [['Crédito bancário', 'BUSLOANS', 'yoy']], P, 'Fed · FRED', ZERO),
      g('PIB do trimestre atual, estimativa', [['GDPNow', 'GDPNOW', 'n']], P, 'Fed de Atlanta · FRED', { ref: 0, corte: [-12, 12], n: 'Conta automática do Fed de Atlanta com os dados que já saíram; não é previsão oficial.' })] },
    { id: 'trabalho', n: 'Trabalho', g: [
      g('Vagas criadas no mês', [['No mês', 'PAYEMS', 'dif'], ['Média de 3 meses', 'PAYEMS', 'dif3']], 'mil', 'BLS · FRED', { ref: 0, c: 0, corte: [-900, 900], n: 'A escala vai de −900 a +900 mil; a pandemia passou disso.' }),
      g('Desemprego e desemprego amplo', [['Oficial (U-3)', 'UNRATE', 'n'], ['Amplo (U-6)', 'U6RATE', 'n']], P, 'BLS · FRED', { c: 1 }),
      g('Salário por hora em 12 meses', [['Todos', 'CES0500000003', 'yoy'], ['Produção, sem chefia', 'AHETPI', 'yoy']], P, 'BLS · FRED'),
      g('Vagas abertas por desempregado', [['Vagas ÷ desempregados', 'VAGASDES', 'n']], 'x', 'BLS (JOLTS) · FRED', { ref: 1, c: 2, n: 'Acima de 1, sobra vaga; abaixo, sobra gente procurando.' }),
      g('Demissões pedidas e contratações', [['Pedem para sair', 'JTSQUR', 'n'], ['Contratações', 'JTSHIR', 'n'], ['Dispensas', 'JTSLDR', 'n']], P, 'BLS (JOLTS) · FRED', { c: 1 }),
      g('Participação na força de trabalho', [['Total', 'CIVPART', 'n'], ['25 a 54 anos', 'LNS11300060', 'n']], P, 'BLS · FRED', { c: 1 }),
      g('Pedidos continuados de seguro', [['Recebendo', 'CCSA', 'n', 1e6]], 'mi', 'Dep. do Trabalho · FRED', { c: 2 }),
      g('Trabalho temporário em 12 meses', [['Temporários', 'TEMPHELPS', 'yoy']], P, 'BLS · FRED', { ref: 0, n: 'Costuma cair antes do emprego total.' }),
      g('Horas por semana na manufatura', [['Horas', 'AWHMAN', 'n']], 'h', 'BLS · FRED'),
      g('Tempo médio procurando emprego', [['Mediana', 'UEMPMED', 'n']], 'sem', 'BLS · FRED'),
      g('Custo do trabalho em 12 meses', [['Salários (ECI)', 'ECIWAG', 'yoy']], P, 'BLS · FRED')] },
    { id: 'inflacao', n: 'Inflação', g: [
      g('PCE em 12 meses', [['PCE', 'PCEPI', 'yoy'], ['Núcleo', 'PCEPILFE', 'yoy']], P, 'BEA · FRED', Object.assign({ n: 'É a medida que o Fed usa para a meta.' }, META)),
      g('Núcleo do PCE, ritmo recente', [['3 meses anualizado', 'PCEPILFE', 'a3'], ['6 meses anualizado', 'PCEPILFE', 'a6']], P, 'BEA · FRED', META),
      g('Itens do núcleo subindo mais de 3%', [['Todos', 'PCEDIF', 'n'], ['Serviços sem moradia', 'PCEDIFSERV', 'n'], ['Bens', 'PCEDIFBENS', 'n']], P, 'BEA, tabela 2.4.4U · cálculo do app', { c: 0, ref: 50, refT: 'Metade', n: 'De cada 100 itens do núcleo do PCE, quantos subiram mais de 3% em 12 meses. Cada item conta igual.' }),
      g('PCE de bens em 12 meses', [['Bens', 'DGDSRG3M086SBEA', 'yoy']], P, 'BEA · FRED', ZERO),
      g('PCE de serviços em 12 meses', [['Serviços', 'DSERRG3M086SBEA', 'yoy'], ['Sem energia e moradia', 'IA001260M', 'yoy']], P, 'BEA · FRED', META),
      g('PCE média aparada em 12 meses', [['Média aparada', 'PCETRIM12M159SFRBDAL', 'n']], P, 'Fed de Dallas · FRED', META),
      g('CPI em 12 meses', [['CPI', 'CPIAUCSL', 'yoy'], ['Núcleo', 'CPILFESL', 'yoy']], P, 'BLS · FRED', META),
      g('Núcleo do CPI, ritmo recente', [['3 meses anualizado', 'CPILFESL', 'a3'], ['6 meses anualizado', 'CPILFESL', 'a6']], P, 'BLS · FRED', META),
      g('CPI: bens, serviços e moradia', [['Bens do núcleo', 'CUSR0000SACL1E', 'yoy'], ['Serviços do núcleo', 'CUSR0000SASLE', 'yoy'], ['Moradia', 'CUSR0000SAH1', 'yoy']], P, 'BLS · FRED', ZERO),
      g('CPI: energia e alimentos', [['Energia', 'CPIENGSL', 'yoy'], ['Alimentos', 'CPIUFDSL', 'yoy']], P, 'BLS · FRED', ZERO),
      g('CPI mediano e preços rígidos', [['Mediano', 'MEDCPIM159SFRBCLE', 'n'], ['Rígidos, núcleo', 'CORESTICKM159SFRBATL', 'n']], P, 'Fed de Cleveland e de Atlanta · FRED', META),
      g('Preços ao produtor em 12 meses', [['Demanda final', 'PPIFIS', 'yoy'], ['Todas as mercadorias', 'PPIACO', 'yoy']], P, 'BLS · FRED', ZERO),
      g('Inflação esperada', [['Famílias, 1 ano', 'MICH', 'n'], ['Mercado, 5 anos', 'T5YIE', 'n'], ['Mercado, 5 anos daqui a 5', 'T5YIFR', 'n']], P, 'U. Michigan e Fed · FRED', META)] },
    { id: 'juros', n: 'Juros e Fed', g: [
      g('Juro do Fed (faixa)', [['Teto', 'FEDTETO', 'n'], ['Piso', 'FEDPISO', 'n']], P, 'Fed · FRED', { deg: true, n: 'Até dez/2008 o Fed usava um alvo único.' }),
      g('Treasuries', [['2 anos', 'DGS2', 'n'], ['10 anos', 'DGS10', 'n'], ['30 anos', 'DGS30', 'n']], P, 'Tesouro dos EUA · FRED'),
      g('Juro do Fed descontada a inflação', [['Fed funds − núcleo do PCE', 'JUROREAL', 'n']], P, 'Fed e BEA · cálculo do app', ZERO),
      g('Juro real de 10 anos (TIPS)', [['10 anos real', 'DFII10', 'n']], P, 'Fed · FRED', ZERO),
      g('Prêmio de prazo de 10 anos', [['Kim e Wright', 'THREEFYTP10', 'n']], 'p.p.', 'Fed · FRED', { ref: 0, c: 2 }),
      g('Condições financeiras', [['NFCI', 'NFCI', 'n'], ['Ajustado pela economia', 'ANFCI', 'n']], 'pts', 'Fed de Chicago · FRED', { ref: 0, c: 2, n: 'Acima de zero, dinheiro mais apertado que a média histórica.' }),
      g('Estresse financeiro', [['Índice', 'STLFSI4', 'n']], 'pts', 'Fed de St. Louis · FRED', { ref: 0, c: 2 }),
      g('Balanço do Fed', [['Ativos', 'WALCL', 'n', 1e6]], 'US$ tri', 'Fed · FRED', { c: 2 }),
      g('Reservas, caixa do Tesouro e RRP', [['Reservas dos bancos', 'WRESBAL', 'n', 1e6], ['Caixa do Tesouro', 'WTREGEN', 'n', 1e6], ['RRP', 'RRPONTSYD', 'n', 1e3]], 'US$ tri', 'Fed · FRED', { c: 2 }),
      g('Dinheiro em circulação (M2) em 12 meses', [['M2', 'M2SL', 'yoy']], P, 'Fed · FRED', ZERO)] },
    { id: 'moradia', n: 'Moradia', g: [
      g('Construções iniciadas e licenças', [['Iniciadas', 'HOUST', 'n', 1e3], ['Licenças', 'PERMIT', 'n', 1e3]], 'mi/ano', 'Census · FRED', { c: 2 }),
      g('Venda de casas novas', [['Casas novas', 'HSN1F', 'n']], 'mil/ano', 'Census · FRED', { c: 0 }),
      g('Preço das casas em 12 meses', [['Case-Shiller', 'CSUSHPISA', 'yoy']], P, 'S&P Case-Shiller · FRED', ZERO),
      g('Financiamento de 30 anos', [['Taxa', 'MORTGAGE30US', 'n']], P, 'Freddie Mac · FRED'),
      g('Estoque de casas novas', [['Meses de venda', 'MSACSR', 'n']], 'meses', 'Census · FRED'),
      g('Preço mediano da casa vendida', [['Mediana', 'MSPUS', 'n', 1e3]], 'US$ mil', 'Census · FRED', { c: 0 }),
      g('Atraso no financiamento da casa', [['Atrasados', 'DRSFRMACBS', 'n']], P, 'Fed · FRED'),
      g('Aluguel no CPI em 12 meses', [['Aluguel equivalente', 'CUSR0000SEHC', 'yoy'], ['Aluguel', 'CUUR0000SEHA', 'yoy']], P, 'BLS · FRED'),
      g('Famílias com casa própria', [['Proporção', 'RHORUSQ156N', 'n']], P, 'Census · FRED', { c: 1 })] },
    { id: 'familias', n: 'Famílias', g: [
      g('Confiança do consumidor', [['Michigan', 'UMCSENT', 'n']], 'pts', 'U. Michigan · FRED'),
      g('Taxa de poupança', [['Poupança', 'PSAVERT', 'n']], P, 'BEA · FRED', { c: 1 }),
      g('Renda disponível real em 12 meses', [['Renda real', 'DSPIC96', 'yoy']], P, 'BEA · FRED', ZERO),
      g('Consumo em 12 meses', [['Consumo nominal', 'PCE', 'yoy']], P, 'BEA · FRED', ZERO),
      g('Atraso no cartão e no crédito pessoal', [['Cartão', 'DRCCLACBS', 'n'], ['Consumo total', 'DRCLACBS', 'n']], P, 'Fed · FRED'),
      g('Juro do cartão de crédito', [['Média', 'TERMCBCCALLNS', 'n']], P, 'Fed · FRED'),
      g('Crédito ao consumo em 12 meses', [['Total', 'TOTALSL', 'yoy'], ['Rotativo', 'REVOLSL', 'yoy']], P, 'Fed · FRED', ZERO),
      g('Dívida sobre a renda', [['Parcela da renda', 'TDSP', 'n']], P, 'Fed · FRED'),
      g('Patrimônio das famílias', [['Patrimônio líquido', 'TNWBSHNO', 'n', 1e6]], 'US$ tri', 'Fed · FRED', { c: 0 }),
      g('Gasolina na bomba', [['Galão', 'GASREGW', 'n']], 'US$', 'EIA · FRED', { c: 2 })] },
    { id: 'mercados', n: 'Mercados', g: [
      g('S&P 500', [['Fechamento do mês', 'GSPC', 'n']], 'pts', 'Yahoo Finance', { c: 0, log: true, n: 'Escala proporcional: a mesma altura é a mesma variação em %.' }),
      g('Lucro do S&P 500 em 12 meses', [['Lucro por ação', 'LPA500', 'yoy']], P, 'Robert Shiller (Yale), via DataHub', { ref: 0, corte: [-60, 60], n: 'Lucro contábil de 12 meses contra um ano antes. A escala vai de −60% a +60%; 2009 e 2010 passaram disso.' }),
      g('Preço sobre lucro do S&P 500', [['P/L de 12 meses', 'PL500', 'n']], 'x', 'Yahoo e Shiller · cálculo do app', { corte: [0, 45] }),
      g('Volatilidade (VIX)', [['Fim do mês', 'VIXCLS', 'n']], 'pts', 'Cboe · FRED', { ref: 20 }),
      g('Nasdaq', [['Fim do mês', 'NASDAQCOM', 'n']], 'pts', 'Nasdaq · FRED', { c: 0, log: true }),
      g('Dólar contra os parceiros', [['Índice amplo', 'DOLAR', 'n']], 'pts', 'Fed · FRED', { n: 'Até 2005, índice antigo do Fed ajustado à escala do atual.' }),
      g('Petróleo', [['WTI', 'DCOILWTICO', 'n'], ['Brent', 'DCOILBRENTEU', 'n']], 'US$', 'EIA · FRED'),
      g('Lucro das empresas em 12 meses', [['Lucro depois do imposto', 'CP', 'yoy']], P, 'BEA · FRED', { ref: 0, corte: [-60, 60] })] },
    { id: 'fiscal', n: 'Fiscal', g: [
      g('Dívida federal sobre o PIB', [['Total', 'GFDEGDQ188S', 'n'], ['Em poder do público', 'FYGFGDQ188S', 'n']], P, 'Tesouro dos EUA · FRED', { c: 1 }),
      g('Resultado do governo em 12 meses', [['Resultado', 'MTSDS133FMS', 's12', 1e6]], 'US$ tri', 'Tesouro dos EUA · FRED', { ref: 0, c: 2 }),
      g('Resultado do governo sobre o PIB', [['No ano fiscal', 'FYFSGDA188S', 'n']], P, 'OMB · FRED', { ref: 0, c: 1 }),
      g('Juros da dívida', [['Por ano', 'A091RC1Q027SBEA', 'n', 1e3]], 'US$ tri', 'BEA · FRED', { c: 2 }),
      g('Juros sobre a arrecadação', [['Juros ÷ receita', 'JUROSREC', 'n']], P, 'BEA · cálculo do app', { c: 1, n: 'De cada US$ 100 que o governo arrecada, quanto vai para juros.' }),
      g('Arrecadação e gasto em 12 meses', [['Arrecadação', 'MTSR133FMS', 's12', 1e6], ['Gasto', 'MTSO133FMS', 's12', 1e6]], 'US$ tri', 'Tesouro dos EUA · FRED', { c: 2 }),
      g('Dívida federal total', [['Dívida', 'GFDEBTN', 'n', 1e6]], 'US$ tri', 'Tesouro dos EUA · FRED')] },
    { id: 'comercio', n: 'Comércio', g: [
      g('Balança comercial', [['Total', 'BOPGSTB', 'n', 1e3], ['Bens', 'BOPGTB', 'n', 1e3], ['Serviços', 'BOPSTB', 'n', 1e3]], 'US$ bi', 'Census e BEA · FRED', { ref: 0, c: 0 }),
      g('Exportação e importação em 12 meses', [['Exportação', 'BOPTEXP', 'yoy'], ['Importação', 'BOPTIMP', 'yoy']], P, 'Census e BEA · FRED', ZERO),
      g('Arrecadação com tarifas', [['Por ano', 'B235RC1Q027SBEA', 'n']], 'US$ bi', 'BEA · FRED', { c: 0 }),
      g('Comércio com a China', [['Importação', 'IMPCH', 'n', 1e3], ['Exportação', 'EXPCH', 'n', 1e3]], 'US$ bi', 'Census · FRED', { c: 0 }),
      g('Preços de importação e exportação', [['Importação', 'IR', 'yoy'], ['Exportação', 'IQ', 'yoy']], P, 'BLS · FRED', ZERO),
      g('Saldo com o resto do mundo', [['Por ano', 'NETFI', 'n', 1e3]], 'US$ tri', 'BEA · FRED', { ref: 0, c: 2 })] },
    { id: 'fed', n: 'Comunicados do Fed' }
  ];
  /* Visão geral: tema, nome, série, conta, divisor, unidade, casas, aba, "subir é ruim". */
  const VISAO = [
    ['Inflação', 'PCE em 12 meses', 'PCEPI', 'yoy', 1, '%', 2, 'inflacao', 1], ['Inflação', 'Núcleo do PCE em 12 meses', 'PCEPILFE', 'yoy', 1, '%', 2, 'inflacao', 1], ['Inflação', 'Núcleo do PCE, 3 meses anualizado', 'PCEPILFE', 'a3', 1, '%', 2, 'inflacao', 1], ['Inflação', 'CPI em 12 meses', 'CPIAUCSL', 'yoy', 1, '%', 2, 'inflacao', 1], ['Inflação', 'Itens do núcleo acima de 3%', 'PCEDIF', 'n', 1, '%', 0, 'inflacao', 1],
    ['Trabalho', 'Desemprego', 'UNRATE', 'n', 1, '%', 1, 'trabalho', 1], ['Trabalho', 'Vagas criadas (média de 3 meses)', 'PAYEMS', 'dif3', 1, 'mil', 0, 'trabalho', 0], ['Trabalho', 'Salário por hora em 12 meses', 'CES0500000003', 'yoy', 1, '%', 2, 'trabalho', 0], ['Trabalho', 'Pedidos de seguro (média do mês)', 'ICSA', 'n', 1e3, 'mil', 0, 'recessao', 1],
    ['Atividade', 'PIB, trimestre anualizado', 'A191RL1Q225SBEA', 'n', 1, '%', 1, 'atividade', 0], ['Atividade', 'Produção industrial em 12 meses', 'INDPRO', 'yoy', 1, '%', 2, 'atividade', 0], ['Atividade', 'Varejo real em 12 meses', 'RRSFS', 'yoy', 1, '%', 2, 'atividade', 0],
    ['Juros e Fed', 'Teto do juro do Fed', 'FEDTETO', 'n', 1, '%', 2, 'juros', 1], ['Juros e Fed', 'Treasury de 10 anos', 'DGS10', 'n', 1, '%', 2, 'juros', 1], ['Juros e Fed', 'Condições financeiras (NFCI)', 'NFCI', 'n', 1, 'pts', 2, 'juros', 1],
    ['Recessão', 'Curva 10 anos − 3 meses', 'T10Y3M', 'n', 1, 'p.p.', 2, 'recessao', 0], ['Recessão', 'Regra de Sahm (gatilho 0,5)', 'SAHMREALTIME', 'n', 1, 'p.p.', 2, 'recessao', 1], ['Recessão', 'Crédito Baa − 10 anos', 'BAA10Y', 'n', 1, 'p.p.', 2, 'recessao', 1],
    ['Moradia', 'Financiamento de 30 anos', 'MORTGAGE30US', 'n', 1, '%', 2, 'moradia', 1], ['Moradia', 'Preço das casas em 12 meses', 'CSUSHPISA', 'yoy', 1, '%', 2, 'moradia', 0], ['Famílias', 'Confiança do consumidor', 'UMCSENT', 'n', 1, 'pts', 1, 'familias', 0], ['Famílias', 'Atraso no cartão', 'DRCCLACBS', 'n', 1, '%', 2, 'familias', 1],
    ['Fiscal', 'Dívida federal sobre o PIB', 'GFDEGDQ188S', 'n', 1, '%', 1, 'fiscal', 1], ['Comércio', 'Balança comercial', 'BOPGSTB', 'n', 1e3, 'US$ bi', 0, 'comercio', 0], ['Mercados', 'Lucro do S&P 500 em 12 meses', 'LPA500', 'yoy', 1, '%', 1, 'mercados', 0]
  ];
  /** Séries montadas pelo robô com outras séries (não existem com esse nome no FRED). */
  const MONTADAS = { VAGASDES: ['JTSJOL', 'UNEMPLOY'], FEDTETO: ['DFEDTAR', 'DFEDTARU'], FEDPISO: ['DFEDTAR', 'DFEDTARL'], JUROREAL: ['FEDFUNDS', 'PCEPILFE'], DOLAR: ['DTWEXBGS', 'TWEXBMTH'], JUROSREC: ['A091RC1Q027SBEA', 'FGRECPT'], PCEDIF: [], PCEDIFSERV: [], PCEDIFBENS: [], GSPC: [], LPA500: [], PL500: [] };
  function idsFred() {
    const s = new Set(['USREC']);
    for (const id of [...ABAS.flatMap((a) => (a.g || []).flatMap((x) => x.s.map((y) => y[1]))), ...VISAO.map((v) => v[2])]) { if (MONTADAS[id]) MONTADAS[id].forEach((x) => s.add(x)); else s.add(id); }
    return [...s];
  }

  /* ---------- contas ---------- */
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const mesDe = (i) => { const y = BASE + Math.floor(i / 12), m = (i % 12) + 1; return y + '-' + String(m).padStart(2, '0'); };
  const idxDe = (ym) => (Number(String(ym).slice(0, 4)) - BASE) * 12 + Number(String(ym).slice(5, 7)) - 1;
  /** Vetor mensal (posição 0 = jan/1988) → mesma régua, já com a conta pedida. Mês sem base fica vazio. */
  function conta(serie, tipo, div) {
    const s = serie?.s || [], o0 = serie?.i || 0, n = o0 + s.length, at = (i) => (i >= o0 && i < n && fin(s[i - o0]) ? s[i - o0] : null), out = new Array(n).fill(null), k = div || 1;
    const anual = (i, q) => { const a = at(i), b = at(i - q); return a != null && b > 0 ? ((a / b) ** (12 / q) - 1) * 100 : null; };
    const media = (i, q, f) => { let t = 0; for (let j = 0; j < q; j++) { const v = f(i - j); if (v == null) return null; t += v; } return t / q; };
    const dif = (i) => { const a = at(i), b = at(i - 1); return a != null && b != null ? a - b : null; };
    for (let i = o0; i < n; i++) {
      let v = null;
      if (tipo === 'n') v = at(i); else if (tipo === 'yoy') { const a = at(i), b = at(i - 12); v = a != null && b > 0 ? (a / b - 1) * 100 : null; }
      else if (tipo === 'mom') v = anual(i, 1) == null ? null : (at(i) / at(i - 1) - 1) * 100; else if (tipo === 'a3') v = anual(i, 3); else if (tipo === 'a6') v = anual(i, 6);
      else if (tipo === 'dif') v = dif(i); else if (tipo === 'dif3') v = media(i, 3, dif); else if (tipo === 'mm3') v = media(i, 3, at); else if (tipo === 's12') { const m = media(i, 12, at); v = m == null ? null : m * 12; }
      out[i] = v == null ? null : v / (tipo === 'yoy' || tipo[0] === 'a' || tipo === 'mom' ? 1 : k);
    }
    return out;
  }
  const ultimo = (v) => { for (let i = v.length - 1; i >= 0; i--) if (fin(v[i])) return i; return -1; };
  const antes = (v, i) => { for (let j = i - 1; j >= 0; j--) if (fin(v[j])) return j; return -1; };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mesTxt = (i) => MES[i % 12] + '/' + String(BASE + Math.floor(i / 12)).slice(2);
  /** Data do ponto: trimestre com nome de trimestre; no último ponto de série diária ou semanal, o dia. */
  const espaco = (x) => { let a = -1, q = 0, g0 = 0; for (let i = (x?.s || []).length - 1; i >= 0 && q < 4; i--) if (x.s[i] != null) { if (a >= 0) { if (g0 && a - i !== g0) return 0; g0 = a - i; } a = i; q++; } return g0; };
  const dataDe = (x, i) => (espaco(x) === 12 ? String(BASE + Math.floor(i / 12)) : espaco(x) === 3 ? Math.floor((i % 12) / 3) + 1 + 'º tri/' + String(BASE + Math.floor(i / 12)).slice(2) : x?.dia && i === x.i + x.s.length - 1 ? x.u.slice(8) + '/' + x.u.slice(5, 7) + '/' + x.u.slice(2, 4) : mesTxt(i));
  /** v1818: selo VELHO quando o último ponto passou do prazo da série (mensal, trimestral, diária), pela regra única de DiarioMacroData. */
  const velho1818 = (x, i) => {
    const M = root.DiarioMacroData; if (!M || i < 0) return '';
    const e = espaco(x), diaria = !!(x?.dia && i === x.i + x.s.length - 1), freq = e === 12 ? 'anual' : e === 3 ? 'trimestral' : diaria ? 'diaria' : 'mensal';
    const r = M.rotulo({ freq, ref: diaria ? x.u : BASE + Math.floor(i / 12) + '-' + String((i % 12) + 1).padStart(2, '0'), atualizado: ST.dados?.gerado_em });
    if (!r.velho) return ''; M.css();
    return ' <b class="md1818-velho" title="' + esc(r.motivo) + '">VELHO</b>';
  };
  const nb = (v, c) => (fin(v) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—');
  const comU = (v, u, c) => (!fin(v) ? '—' : u === '%' ? nb(v, c) + '%' : u === 'x' ? nb(v, c) + 'x' : u === 'US$' ? 'US$ ' + nb(v, c) : /^US\$ /.test(u) ? 'US$ ' + nb(v, c) + ' ' + u.slice(4) : nb(v, c) + ' ' + u);
  /** Divisões redondas do eixo. */
  function eixo(a, b, q = 4) {
    if (!(b > a)) { a -= 1; b += 1; }
    const p0 = (b - a) / q, m = 10 ** Math.floor(Math.log10(p0)), p = [1, 2, 2.5, 5, 10].map((x) => x * m).find((x) => x >= p0) || 10 * m, i = Math.floor(a / p + 1e-9) * p, o = [];
    for (let v = i; v < b + p * 0.999; v += p) o.push(+v.toFixed(8));
    return o;
  }

  /* ---------- desenho ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
  const CORES = ['#5aa2ff', '#ffb000', '#00d08a'];
  const PER = { tudo: ['Desde 1990', 1990], d2000: ['2000', 2000], d10: ['10 anos', -10], d5: ['5 anos', -5] };
  const ini = (per, fim) => { const p = PER[per]?.[1] ?? 1990; return p > 0 ? (p - BASE) * 12 : Math.max(24, fim + p * 12); };
  function dadosDo(def, D, per) {
    const L = def.s.map(([n, id, tp, dv], k) => ({ n, id, bruta: D.series[id], cor: CORES[k], v: conta(D.series[id], tp, dv) }));
    const fim = Math.max(...L.map((l) => ultimo(l.v)));
    return { L, fim, i0: ini(per, fim) };
  }
  /** Gráfico em SVG puro. A mesma função serve a tela, a tela cheia e o PNG. */
  function svg(def, D, o = {}) {
    const W = o.w || 440, H = o.h || 210, { L, fim, i0 } = dadosDo(def, D, o.per || 'tudo'); if (fim < 0) return '';
    const fs = o.fs || 11, mE = fs * 4.1, mD = fs * 5.1, mT = 8, mB = fs * 1.9, iw = W - mE - mD, ih = H - mT - mB;
    const vis = L.flatMap((l) => l.v.slice(i0, fim + 1).filter(fin)); if (!vis.length) return '';
    let a = Math.min(...vis), b = Math.max(...vis); if (def.ref != null) { a = Math.min(a, def.ref); b = Math.max(b, def.ref); }
    if (def.corte) { a = Math.max(a, def.corte[0]); b = Math.min(b, def.corte[1]); }
    const lg = !!def.log && a > 0, T = lg ? Math.log : (v) => v;
    let tk = eixo(a, b); if (lg) { tk = [1, 2, 5].flatMap((x) => [10, 100, 1e3, 1e4, 1e5].map((m) => x * m)).filter((v) => v > a * 0.95 && v < b * 1.05).sort((x, y) => x - y); a *= 0.95; b *= 1.05; } else if (def.corte) { const [p, q] = def.corte; const t2 = tk.filter((v) => v >= p && v <= q); a = Math.max(p, tk[0]); b = Math.min(q, tk[tk.length - 1]); tk = t2; } else { a = tk[0]; b = tk[tk.length - 1]; }
    const X = (i) => mE + ((i - i0) / Math.max(1, fim - i0)) * iw, Y = (v) => mT + ih - ((T(Math.min(b, Math.max(a, v))) - T(a)) / (T(b) - T(a))) * ih;
    const cT = lg ? 0 : Math.min(2, Math.max(0, (String(+(tk[1] - tk[0]).toFixed(6)).split('.')[1] || '').length));
    let h = `<rect x="${mE}" y="${mT}" width="${iw}" height="${ih}" fill="#070a0f"/>`;
    const rec = conta(D.series.USREC, 'n'); let r0 = -1;
    for (let i = i0; i <= fim + 1; i++) { const on = rec[i] === 1; if (on && r0 < 0) r0 = i; if (!on && r0 >= 0) { h += `<rect x="${X(r0).toFixed(1)}" y="${mT}" width="${Math.max(1.5, X(Math.min(i, fim)) - X(r0)).toFixed(1)}" height="${ih}" fill="#94a3b8" opacity=".2"/>`; r0 = -1; } }
    for (const v of tk) h += `<line x1="${mE}" x2="${mE + iw}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#1f2633"/><text x="${mE - 5}" y="${(Y(v) + fs * 0.35).toFixed(1)}" text-anchor="end" font-size="${fs}" fill="#94a3b8">${nb(v, cT)}</text>`;
    const anos = (fim - i0) / 12, ps = anos > 25 ? 5 : anos > 12 ? 3 : anos > 6 ? 2 : 1;
    for (let i = Math.ceil(i0 / 12) * 12; i <= fim; i += 12) { const y = BASE + i / 12; if (y % ps) continue; const x = X(i); if (x > mE + iw - fs) continue; h += `<text x="${x.toFixed(1)}" y="${H - fs * 0.45}" text-anchor="middle" font-size="${fs}" fill="#94a3b8">${y}</text>`; }
    if (def.ref != null) h += `<line x1="${mE}" x2="${mE + iw}" y1="${Y(def.ref).toFixed(1)}" y2="${Y(def.ref).toFixed(1)}" stroke="#e8edf5" stroke-dasharray="3 3" opacity=".7"/>`;
    const fins = [];
    for (const l of [...L].reverse()) {
      let p = '', ant = -99, yA = 0;
      for (let i = i0; i <= fim; i++) { const v = l.v[i]; if (!fin(v)) continue; const x = X(i).toFixed(1), y = Y(v).toFixed(1); p += ant < -90 || i - ant > 13 ? `M${x} ${y}` : def.deg ? `L${x} ${yA}L${x} ${y}` : `L${x} ${y}`; ant = i; yA = y; }
      h += `<path d="${p}" fill="none" stroke="${l.cor}" stroke-width="${o.traco || 1.6}" stroke-linejoin="round"/>`;
      const u = ultimo(l.v); if (u >= i0) fins.push({ y: Y(l.v[u]), v: l.v[u], cor: l.cor, x: X(u) });
    }
    fins.sort((p, q) => p.y - q.y); for (const f of fins) h += `<circle cx="${f.x.toFixed(1)}" cy="${f.y.toFixed(1)}" r="2.6" fill="${f.cor}"/>`;
    for (let k = 1; k < fins.length; k++) if (fins[k].y - fins[k - 1].y < fs * 1.1) fins[k].y = fins[k - 1].y + fs * 1.1;
    const sobra = fins.length ? fins[fins.length - 1].y - (mT + ih) : 0; if (sobra > 0) fins.forEach((f) => { f.y -= sobra; });
    for (const f of fins) h += `<text x="${mE + iw + 5}" y="${(f.y + fs * 0.35).toFixed(1)}" font-size="${fs}" font-weight="700" fill="${f.cor}">${nb(f.v, Math.abs(f.v) >= 1000 ? 0 : def.c)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" data-eua-area="${[mE, iw, mT, ih, i0, fim, W].join(',')}" role="img" aria-label="${esc(rotulo(def, L))}" style="width:100%;display:block;touch-action:pan-y" font-family="Inter,system-ui,sans-serif">${h}</svg>`;
  }
  const rotulo = (def, L) => def.t + '. ' + L.map((l) => { const u = ultimo(l.v); return u < 0 ? '' : l.n + ': ' + comU(l.v[u], def.u, def.c) + ' em ' + dataDe(l.bruta, u); }).filter(Boolean).join('; ') + '.';

  /* ---------- tela no Terminal ---------- */
  const ST = { aba: 'visao', per: 'tudo', cheio: '', dados: null, erro: false };
  const achar = (k) => { const [a, i] = String(k).split(':'); return ABAS.find((x) => x.id === a)?.g?.[+i] || null; };
  const CSS = `.eua-top button.eua-aula{appearance:none;min-height:40px;padding:0 12px;border:1px solid #000!important;border-radius:0;background:#000!important;color:var(--amber,#ffa028)!important;font-weight:700;font-size:12px;font-family:inherit;cursor:pointer}.eua-top button.eua-aula span{color:#fff!important;font-weight:400}.eua{width:100%;min-width:0;height:100%;display:flex;flex-direction:column;min-height:0;background:var(--bg)}.eua-top{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;justify-content:space-between;padding:8px 10px;border-bottom:1px solid var(--line)}.eua-top b{color:var(--amber);font-size:13px}.eua-top small{color:var(--txt-dim);font-size:11px}.eua-abas{display:flex;gap:4px;overflow-x:auto;touch-action:pan-x pan-y;padding:6px 10px;border-bottom:1px solid var(--line);flex:none;scrollbar-width:none}.eua-abas button,.eua-per button,.eua-bt{background:var(--panel2);color:var(--txt);border:1px solid var(--line-hi);border-radius:3px;font:600 12px var(--sans);padding:6px 10px;min-height:32px;white-space:nowrap;cursor:pointer;flex:none}.eua-abas button[aria-selected=true],.eua-per button[aria-pressed=true]{background:var(--amber);border-color:var(--amber);color:#000}.eua-per{display:flex;gap:4px;flex-wrap:wrap}.eua-corpo{flex:1;min-height:0;overflow:auto;padding:10px}.eua-grade{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.eua-g{min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:8px 10px;position:relative;display:flex;flex-direction:column}.eua-g header{display:flex;gap:6px;align-items:flex-start;justify-content:space-between}.eua-g h3{font:700 13px/1.35 var(--sans);color:var(--txt);min-width:0}.eua-g header span{display:flex;gap:4px;flex:none}.eua-bt{padding:2px 8px;min-height:26px;font-size:11px;position:relative}.eua-bt::after{content:"";position:absolute;inset:-7px -3px}.eua-leg{display:flex;flex-wrap:wrap;gap:2px 12px;margin:4px 0;font:11px/1.5 var(--sans);color:var(--txt-dim)}.eua-leg i{display:inline-block;width:12px;height:2px;vertical-align:middle;margin-right:5px}.eua-g footer{margin-top:auto;padding-top:5px;font:11px/1.45 var(--sans);color:var(--txt-dim)}.eua-dica{position:absolute;pointer-events:none;background:#141923;border:1px solid var(--line-hi);border-radius:3px;padding:5px 8px;font:11px/1.5 var(--mono);color:var(--txt);white-space:nowrap;z-index:3}.eua-risco{position:absolute;width:1px;background:#e8edf5;opacity:.6;pointer-events:none;z-index:2}.eua table{width:100%;border-collapse:collapse;font:12px/1.4 var(--sans)}.eua th{font-weight:600;color:var(--txt-dim);text-align:right;padding:6px 8px;border-bottom:1px solid var(--line-hi);position:sticky;top:-10px;background:var(--bg)}.eua td{text-align:right;padding:6px 8px;border-bottom:1px solid var(--line);font-family:var(--mono);font-variant-numeric:tabular-nums;color:var(--txt)}.eua th:first-child,.eua td:first-child{text-align:left;font-family:var(--sans)}.eua tr.tema td{color:var(--amber);font-weight:700;background:var(--panel2)}.eua td button{background:none;border:0;color:var(--txt);font:600 12px var(--sans);text-align:left;cursor:pointer;padding:4px 0;text-decoration:underline;text-decoration-color:var(--line-hi);text-underline-offset:3px}.eua a{color:var(--blue-hi)}.eua-cheio{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.94);display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 12px calc(10px + env(safe-area-inset-bottom));overflow:auto}.eua-cheio .eua-g{flex:1;max-width:1500px;width:100%;margin:0 auto}.eua button:focus-visible,.eua a:focus-visible{outline:2px solid var(--cyan);outline-offset:1px}@media(max-width:1180px){.eua-grade{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:760px){.eua-grade{grid-template-columns:minmax(0,1fr)}.eua-abas button,.eua-per button{min-height:40px}.eua-visao .pc{display:none}}`;
  const cartao = (def, k, D, cheio) => {
    const { L } = dadosDo(def, D, ST.per); const s = svg(def, D, cheio ? { per: ST.per, w: cheio.w, h: cheio.h, fs: cheio.fs, traco: 2 } : { per: ST.per });
    const u = Math.max(...L.map((l) => ultimo(l.v))), lu = L.find((l) => ultimo(l.v) === u);
    return `<section class="eua-g" data-eua-g="${k}"><header><h3>${esc(def.t)}</h3><span>${cheio ? '<button type="button" class="eua-bt" data-eua-fecha aria-label="Fechar tela cheia">Fechar</button>' : `<button type="button" class="eua-bt" data-eua-cheio="${k}" aria-label="Abrir ${esc(def.t)} em tela cheia">⤢</button>`}<button type="button" class="eua-bt" data-eua-png="${k}" aria-label="Salvar ${esc(def.t)} em imagem">PNG</button></span></header>
      <div class="eua-leg">${L.map((l) => `<span><i style="background:${l.cor}"></i>${esc(l.n)}</span>`).join('')}${def.refT ? `<span><i style="border-top:2px dashed #e8edf5;height:0;background:none"></i>${esc(def.refT)}</span>` : ''}<span><i style="background:#94a3b8;opacity:.45;height:8px"></i>Recessão</span></div>
      ${s || '<p class="empty-msg">Esta série não veio na última coleta.</p>'}<footer>${def.n ? esc(def.n) + ' ' : ''}${s ? `Último dado: ${dataDe(lu.bruta, u)}${velho1818(lu.bruta, u)}. ` : ''}Unidade: ${esc({ '%': 'por cento', 'p.p.': 'pontos percentuais', pts: 'pontos', x: 'vezes', mi: 'milhões', h: 'horas', sem: 'semanas', mil: 'milhares', 'mi/ano': 'milhões por ano', 'mil/ano': 'milhares por ano', 'US$ tri': 'trilhões de dólares', 'US$ bi': 'bilhões de dólares', 'US$ mil': 'milhares de dólares', 'US$': 'dólares' }[def.u] || def.u)}. Fonte: ${esc(def.f)}.</footer></section>`;
  };
  function visao(D) {
    let tema = '';
    const tr = VISAO.map(([tm, n, id, tp, dv, u, c, aba, ruim]) => {
      const v = conta(D.series[id], tp, dv), i = ultimo(v); if (i < 0) return '';
      const a = antes(v, i), y = fin(v[i - 12]) ? v[i - 12] : null, d = a >= 0 ? v[i] - v[a] : 0, z = Math.abs(d) < 0.5 * 10 ** -c, cls = z ? 'flat' : (d > 0) === !!ruim ? 'neg' : 'pos', hist = v.slice(24, i + 1).filter(fin), pc = Math.round((hist.filter((x) => x <= v[i]).length / hist.length) * 100);
      const cab = tm !== tema ? `<tr class="tema"><td colspan="6">${tm}</td></tr>` : ''; tema = tm;
      return `${cab}<tr><td><button type="button" data-eua-aba="${aba}">${esc(n)}</button></td><td><b>${comU(v[i], u, c)}</b></td><td class="${cls}" style="color:var(--${cls === 'neg' ? 'red' : cls === 'pos' ? 'green' : 'txt-dim'})">${z ? 'igual' : (d > 0 ? '▲ ' : '▼ ') + nb(Math.abs(d), c)}</td><td class="pc">${comU(y, u, c)}</td><td class="pc">${hist.length > 60 ? pc + '%' : '—'}</td><td>${dataDe(D.series[id], i)}${velho1818(D.series[id], i)}</td></tr>`;
    }).join('');
    return `<div class="eua-visao"><table><thead><tr><th scope="col">Indicador</th><th scope="col">Último</th><th scope="col">Contra o anterior</th><th scope="col" class="pc">Um ano antes</th><th scope="col" class="pc">Posição no histórico</th><th scope="col">Data</th></tr></thead><tbody>${tr}</tbody></table><p style="font:11px/1.5 var(--sans);color:var(--txt-dim);padding:8px">Posição no histórico: em quantos % dos meses desde 1990 (ou desde o começo da série) o número foi igual ou menor que o de hoje. Vermelho é piora e verde é melhora naquele indicador; não é sinal de compra ou venda.</p></div>`;
  }
  function fed(D) {
    const l = D.fed || []; if (!l.length) return '<p class="empty-msg">Os comunicados ainda não foram coletados.</p>';
    const dt = (x) => x.split('-').reverse().join('/');
    return `<div class="eua-grade" style="margin-bottom:10px">${cartao(ABAS.find((a) => a.id === 'juros').g[0], 'juros:0', D)}${cartao(ABAS.find((a) => a.id === 'juros').g[5], 'juros:5', D)}${cartao(ABAS.find((a) => a.id === 'inflacao').g[0], 'inflacao:0', D)}</div><table><thead><tr><th scope="col">Data</th><th scope="col" style="text-align:left">Documento oficial (em inglês)</th></tr></thead><tbody>${l.map((x) => `<tr><td style="font-family:var(--mono);white-space:nowrap">${dt(x.d)}</td><td style="text-align:left;font-family:var(--sans)"><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a></td></tr>`).join('')}</tbody></table>`;
  }
  /** v1742: aula de cada aba. O botão só aparece quando a voz da aula está completa. */
  const AULA = { visao: 'tela-eua-1', recessao: 'tela-eua-1', atividade: 'tela-eua-1', trabalho: 'tela-eua-1', inflacao: 'tela-eua-2', juros: 'tela-eua-2', familias: 'tela-eua-3', moradia: 'tela-eua-3', fiscal: 'tela-eua-3', comercio: 'tela-eua-3' };
  function render() {
    const D = ST.dados, aba = ABAS.find((a) => a.id === ST.aba) || ABAS[0];
    const corpo = ST.erro && !D ? '<p class="empty-msg">Não consegui abrir os dados dos EUA. Confira a internet e toque em Atualizar.</p>' : !D ? '<p class="empty-msg">Carregando os dados dos EUA desde 1990…</p>' : aba.id === 'visao' ? visao(D) : aba.id === 'fed' ? fed(D) : `<div class="eua-grade">${aba.g.map((d, i) => cartao(d, aba.id + ':' + i, D)).join('')}</div>`;
    const quando = D ? new Date(D.gerado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    return `<style>${CSS}</style><div class="eua"><div class="eua-top"><div><b>EUA · Painel econômico</b> <small>${D ? `${D.total} séries · conferido em ${quando}` : ''}</small></div>${AULA[aba.id] && root.DiarioVideoaula?.liberada(AULA[aba.id]) ? `<button type="button" class="eua-aula" data-videoaula="${AULA[aba.id]}">▶ Entender esta tela <span>· aula de 10 min</span></button>` : ''}<div class="eua-per" role="group" aria-label="Período dos gráficos">${Object.entries(PER).map(([k, [n]]) => `<button type="button" data-eua-per="${k}" aria-pressed="${ST.per === k}">${n}</button>`).join('')}</div></div>
      <div class="eua-abas" role="tablist" aria-label="Temas">${ABAS.map((a) => `<button type="button" role="tab" id="eua-t-${a.id}" aria-controls="eua-corpo" aria-selected="${a.id === aba.id}" tabindex="${a.id === aba.id ? 0 : -1}" data-eua-aba="${a.id}">${a.n}</button>`).join('')}</div><div class="eua-corpo" id="eua-corpo" role="tabpanel" tabindex="0" aria-labelledby="eua-t-${aba.id}">${corpo}</div></div>`;
  }

  const d = root.document;
  function abreCheio(k) {
    const def = achar(k); if (!def || !ST.dados) return; fecha(); ST.cheio = k; const vert = root.innerHeight > root.innerWidth;
    const o = d.createElement('div'); o.className = 'eua eua-cheio'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', def.t);
    o.innerHTML = cartao(def, k, ST.dados, vert ? { w: 440, h: 520, fs: 13 } : { w: 1200, h: Math.round(Math.max(420, Math.min(760, (1200 * (root.innerHeight - 170)) / root.innerWidth))), fs: 15 }); d.body.appendChild(o); o.querySelector('[data-eua-fecha]').focus();
  }
  function fecha() { const o = d.querySelector('.eua-cheio'); if (!o) return; o.remove(); const k = ST.cheio; ST.cheio = ''; d.querySelector(`[data-eua-cheio="${k}"]`)?.focus(); }
  /** Imagem 1600×900 com título, legenda e fonte; no celular abre o compartilhar. */
  async function png(k) {
    const def = achar(k), D = ST.dados; if (!def || !D) return; const { L } = dadosDo(def, D, ST.per);
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(def, D, { per: ST.per, w: 1520, h: 660, fs: 24, traco: 3 }).replace('<svg ', '<svg width="1520" height="660" ')); await img.decode();
    const c = d.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1600, 900);
    x.fillStyle = '#e8edf5'; x.font = '700 40px Inter,system-ui,sans-serif'; x.fillText(def.t, 40, 66); x.font = '24px Inter,system-ui,sans-serif'; let px = 40;
    for (const l of L) { x.fillStyle = l.cor; x.fillRect(px, 104, 28, 5); x.fillStyle = '#cbd5e1'; x.fillText(l.n, px + 38, 114); px += 70 + x.measureText(l.n).width; }
    x.drawImage(img, 40, 145); x.fillStyle = '#94a3b8'; x.font = '22px Inter,system-ui,sans-serif'; x.fillText('Faixas cinzas: recessões (NBER). Fonte: ' + def.f + '. Diário de Trader.', 40, 862);
    const b = await new Promise((r) => c.toBlob(r, 'image/png')), nome = 'eua-' + def.t.normalize('NFD').replace(/[^\w ]/g, '').trim().replace(/ +/g, '-').toLowerCase() + '.png', f = new File([b], nome, { type: 'image/png' });
    if (root.navigator?.canShare?.({ files: [f] }) && root.matchMedia?.('(pointer:coarse)').matches) { try { await root.navigator.share({ files: [f] }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = d.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function dica(ev) {
    const s = ev.target.closest?.('svg[data-eua-area]'); d.querySelectorAll('.eua-dica,.eua-risco').forEach((x) => x.remove()); if (!s || ev.type === 'pointerleave' || !ST.dados) return;
    const g0 = s.closest('.eua-g'), def = achar(g0.dataset.euaG), [mE, iw, mT, ih, i0, fim, W] = s.dataset.euaArea.split(',').map(Number), r = s.getBoundingClientRect(), rg = g0.getBoundingClientRect(), esq = r.left - rg.left, topo = r.top - rg.top, k = r.width / W;
    const i = Math.round(i0 + ((ev.clientX - r.left) / k - mE) / iw * (fim - i0)); if (i < i0 || i > fim) return;
    const L = dadosDo(def, ST.dados, ST.per).L.map((l) => { let j = i; while (j > i - 12 && !fin(l.v[j])) j--; return fin(l.v[j]) ? { ...l, j, x: l.v[j] } : null; }).filter(Boolean); if (!L.length) return;
    const x = esq + (mE + ((i - i0) / Math.max(1, fim - i0)) * iw) * k, rs = d.createElement('div'), t = d.createElement('div');
    rs.className = 'eua-risco'; rs.style.cssText = `left:${x}px;top:${topo + mT * k}px;height:${ih * k}px`; t.className = 'eua-dica'; t.innerHTML = `<b>${dataDe(L[0].bruta, L[0].j)}</b>` + L.map((l) => `<br><span style="color:${l.cor}">${esc(l.n)}: ${comU(l.x, def.u, def.c)}</span>`).join('');
    t.style.top = topo + mT * k + 4 + 'px'; if (x > rg.width / 2) t.style.right = rg.width - x + 8 + 'px'; else t.style.left = x + 8 + 'px'; g0.append(rs, t);
  }
  if (d?.addEventListener) {
    d.addEventListener('pointermove', (e) => { if (e.target.closest?.('.eua')) dica(e); else if (d.querySelector('.eua-dica')) dica(e); }, { passive: true });
    d.addEventListener('pointerdown', (e) => { if (e.target.closest?.('svg[data-eua-area]')) dica(e); }, { passive: true });
    d.addEventListener('click', (e) => { const o = e.target.closest?.('.eua-cheio'); if (!o) return; if (e.target.closest('[data-eua-fecha]')) fecha(); else { const b = e.target.closest('[data-eua-png]'); if (b) png(b.dataset.euaPng); } });
    d.addEventListener('keydown', (e) => {
      if (d.querySelector('.eua-cheio')) { if (e.key === 'Escape') { e.preventDefault(); fecha(); } else if (e.key === 'Tab') { const f = [...d.querySelectorAll('.eua-cheio button')], i = f.indexOf(d.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); } return; }
      const t = e.target.closest?.('.eua-abas [role=tab]'); if (!t || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const f = [...t.parentNode.children], n = f[(f.indexOf(t) + (e.key === 'ArrowRight' ? 1 : f.length - 1)) % f.length]; n.click(); d.getElementById(n.id)?.focus();
    });
  }
  const def = {
    fn: 'EUA', aliases: ['USA', 'MACROEUA', 'FED', 'PCE', 'PAYROLL'], titulo: 'Painel econômico dos EUA desde 1990: inflação, trabalho, atividade, juros, recessão, fiscal e comércio',
    async load(api, force) { void root.DiarioVideoaula?.indice(); if (ST.dados && !force) return; const j = await api.fetchPublicJson('macro-eua-90.json'); if (j?.series) { ST.dados = j; ST.erro = false; } else ST.erro = true; },
    render,
    click(api, t) {
      const b = t.closest('[data-eua-aba],[data-eua-per],[data-eua-cheio],[data-eua-png]'); if (!b) return false; const s = b.dataset;
      if (s.euaCheio) abreCheio(s.euaCheio); else if (s.euaPng) png(s.euaPng);
      else { if (s.euaAba) ST.aba = s.euaAba; else ST.per = s.euaPer; const rol = d.querySelector('.eua-abas')?.scrollLeft || 0; api.renderWorkspace(); const n = d.querySelector('.eua-abas'); if (n) { n.scrollLeft = rol; const at = n.querySelector('[aria-selected=true]'); if (at && (at.offsetLeft < rol || at.offsetLeft + at.offsetWidth > rol + n.clientWidth)) n.scrollLeft = at.offsetLeft - 20; } }
      return true;
    }
  };
  if (d) { if (root.DiarioTerminalProExt?.register) root.DiarioTerminalProExt.register(def); else (root.__dtProExtFila = root.__dtProExtFila || []).push(def); }
  return { VERSAO: 1707, BASE, ABAS, VISAO, MONTADAS, idsFred, conta, ultimo, idxDe, mesDe, mesTxt, eixo, svg, render, def, _st: ST };
});
