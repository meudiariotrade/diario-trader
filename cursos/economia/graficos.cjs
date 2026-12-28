'use strict';
/* Gráficos do curso de Economia. Número de exemplo ou, com fonte, número real congelado em dados.json. */
module.exports = {
  'eco1-margem': { tipo: 'barras', t: 'A quarta hora custa mais do que entrega', x: ['1ª hora', '2ª hora', '3ª hora', '4ª hora'], s: [['Benefício', [90, 70, 45, 20]], ['Custo', [40, 40, 40, 40]]], un: 'R$' },
  'eco1-fronteira': { tipo: 'linhas', t: 'Cada 10 painéis a mais custam mais horas de manutenção', x: ['0', '10', '20', '30', '40'], s: [['Horas de manutenção', [100, 90, 70, 40, 0]]], un: 'horas' },
  'eco2-equilibrio': { tipo: 'linhas', t: 'Marmitas: compra e venda se igualam a R$ 15', x: ['R$ 11', 'R$ 13', 'R$ 15', 'R$ 17', 'R$ 19'], s: [['Demanda', [190, 170, 150, 130, 110]], ['Oferta', [90, 120, 150, 180, 210]]], un: 'marmitas' },
  'eco2-deslocamento': { tipo: 'linhas', t: 'A demanda se desloca e o equilíbrio vai para R$ 17', x: ['R$ 11', 'R$ 13', 'R$ 15', 'R$ 17', 'R$ 19'], s: [['Demanda antes', [190, 170, 150, 130, 110]], ['Demanda nova', [240, 220, 200, 180, 160]], ['Oferta', [90, 120, 150, 180, 210]]], un: 'marmitas' },
  'eco2-receita': { tipo: 'barras', t: 'O mesmo aumento de preço com duas reações diferentes', x: ['Antes', 'Elástica', 'Inelástica'], s: [['Receita', [1000, 880, 1067]]], un: 'R$' },
  'eco3-teto-piso': { tipo: 'barras', t: 'Teto gera falta, piso gera sobra', x: ['Teto R$ 12', 'Livre R$ 15', 'Piso R$ 18'], s: [['Querem comprar', [180, 150, 120]], ['Querem vender', [105, 150, 195]]], un: 'marmitas' },
  'eco3-imposto': { tipo: 'barras', t: 'Imposto maior: a arrecadação para de crescer e o peso morto dispara', x: ['R$ 5', 'R$ 10', 'R$ 15', 'R$ 20'], s: [['Arrecadação', [600, 900, 900, 600]], ['Peso morto', [75, 300, 675, 1200]]], un: 'R$' },
  'eco4-medio': { tipo: 'linhas', t: 'Cozinha de exemplo: custos por marmita em cada volume', x: ['100', '200', '300', '400', '500', '600'], s: [['Médio total', [42, 25, 19, 16.5, 16, 17]], ['Marginal', [12, 8, 7, 9, 14, 22]], ['Variável médio', [12, 10, 9, 9, 10, 12]]], un: 'R$' },
  'eco4-receita': { tipo: 'barras', t: 'Receita e custo total com preço de R$ 18', x: ['300', '400', '500', '600'], s: [['Receita', [5400, 7200, 9000, 10800]], ['Custo total', [5700, 6600, 8000, 10200]]], un: 'R$' },
  'eco4-oportunidade': { tipo: 'barras', t: 'Loja de exemplo: lucro do contador contra o que o dono deixou de ganhar', x: ['Contábil', 'Oportunidade'], s: [['Valor no ano', [60, 68]]], un: 'R$ mil' },

  'eco5-contratar': { tipo: 'barras', t: 'Valor que cada contratação traz contra a diária de R$ 250', x: ['1º', '2º', '3º', '4º', '5º'], s: [['Valor a mais', [500, 400, 300, 200, 100]], ['Diária', [250, 250, 250, 250, 250]]], un: 'R$' },
  'eco5-desalento': { tipo: 'barras', t: 'A taxa de desemprego cai quando 20 desistem de procurar', x: ['Antes', 'Depois'], s: [['Taxa', [8, 4.8]]], un: '%' },
  'eco5-eua': { tipo: 'barras', t: 'Taxa de desemprego nos Estados Unidos', x: ['dez/19', 'abr/20', 'dez/21', 'dez/23', 'dez/25', 'nov/26'], s: [['Desemprego', [3.6, 14.8, 3.9, 3.8, 4.4, 4]]], un: '%', fonte: 'FRED, série UNRATE' },

  'eco6-nominal': { tipo: 'barras', t: 'País que só faz pão: PIB nominal contra PIB real', x: ['Ano 1', 'Ano 2'], s: [['Nominal', [500, 660]], ['Real', [500, 550]]], un: 'R$' },
  'eco6-ipca': { tipo: 'barras', t: 'IPCA acumulado em 12 meses no Brasil', x: ['dez/15', 'dez/17', 'dez/19', 'dez/21', 'dez/23', 'dez/25', 'nov/26'], s: [['IPCA', [10.67, 2.95, 4.31, 10.06, 4.62, 4.26, 4.82]]], un: '%', fonte: 'Banco Central do Brasil, SGS 13522' },
  'eco6-crescer': { tipo: 'linhas', t: 'Economia que parte de 100 em três ritmos de crescimento', x: ['Ano 0', 'Ano 10', 'Ano 20', 'Ano 30', 'Ano 40'], s: [['1% ao ano', [100, 110, 122, 135, 149]], ['2% ao ano', [100, 122, 149, 181, 221]], ['4% ao ano', [100, 148, 219, 324, 480]]], un: 'índice' },
  'eco7-multiplicador': { tipo: 'barras', t: 'Depósito de R$ 1.000 com reserva de 10%: cada rodada', x: ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'], s: [['Depósito', [1000, 900, 810, 729, 656.1, 590.49]]], un: 'R$' },
  'eco7-m2': { tipo: 'linhas', t: 'Estados Unidos: moeda (M2) e preços, dezembro de 2019 = 100', x: ['2019', '2020', '2021', '2022', '2023', '2024', '2025', 'nov/26'], s: [['Moeda M2', [100, 124.5, 140, 138.6, 135.2, 139.8, 145.5, 153.9]], ['Preços (CPI)', [100, 101.3, 108.6, 115.5, 119.4, 122.8, 126.1, 130.4]]], un: 'índice', fonte: 'FRED, M2SL e CPIAUCSL' },
  'eco7-urv': { tipo: 'barras', t: 'Peça de 2 URV: o preço em cruzeiros reais dispara', x: ['Mês 1', 'Mês 2', 'Mês 3', 'Mês 4'], s: [['Preço', [1500, 2100, 2940, 4116]]], un: 'CR$' },

  'eco8-vp': { tipo: 'barras', t: 'Quanto valem hoje R$ 1.000 que chegam em 10 anos', x: ['Juro 5%', 'Juro 10%', 'Juro 15%'], s: [['Valor hoje', [613.91, 385.54, 247.18]]], un: 'R$' },
  'eco8-real': { tipo: 'linhas', t: 'Brasil: CDI no fim do ano e IPCA em 12 meses', x: ['2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'], s: [['CDI', [6.89, 6.4, 4.4, 1.9, 9.15, 13.65, 11.65, 12.15, 14.9]], ['IPCA', [2.95, 3.75, 4.31, 4.52, 10.06, 5.79, 4.62, 4.83, 4.26]]], un: '% ao ano', fonte: 'Banco Central do Brasil, SGS 4389 e 13522' },
  'eco8-curva': { tipo: 'linhas', t: 'Curva de juros do Tesouro dos EUA em 22/12/2026', x: ['3 m', '1 a', '2 a', '5 a', '10 a', '30 a'], s: [['Juro', [4.45, 4.74, 4.85, 4.86, 5.02, 5.41]]], un: '% ao ano', fonte: 'Tesouro dos EUA, pelo FRED' },

  'eco9-eua': { tipo: 'barras', t: 'Comércio dos Estados Unidos em 2025', x: ['Falta em bens', 'Sobra em serv.', 'Falta total'], s: [['Saldo', [1259.6, 327.7, 932]]], un: 'US$ bilhões', fonte: 'FRED, BOPGTB, BOPSTB e BOPGSTB' },
  'eco9-china': { tipo: 'barras', t: 'Importações dos Estados Unidos vindas da China', x: ['2017', '2018', '2019', '2024', '2025'], s: [['Importação', [505.2, 538.5, 449.1, 440.3, 308.7]]], un: 'US$ bilhões', fonte: 'FRED, IMPCH' },
  'eco9-carry': { tipo: 'linhas', t: 'Juro de 12% no Brasil: ganho em dólar conforme o câmbio na saída', x: ['5,00', '5,38', '5,60', '6,00'], s: [['Ganho', [12, 4, 0, -6.7]]], un: '%' },
  'eco10-rodadas': { tipo: 'barras', t: 'Cada rodada de gasto é menor que a anterior (PMgC de 0,8)', x: ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '7ª', '8ª'], s: [['Gasto', [100, 80, 64, 51.2, 40.96, 32.77, 26.21, 20.97]]], un: 'R$ milhões' },
  'eco10-multi': { tipo: 'barras', t: 'Quanto mais se repassa, maior o multiplicador', x: ['0,5', '0,6', '0,75', '0,8', '0,9'], s: [['Multiplicador', [2, 2.5, 4, 5, 10]]], un: 'vezes' },

  'eco11-poder': { tipo: 'linhas', t: 'Poder de compra de R$ 1.000 parados, por ano', x: ['Hoje', 'Ano 1', 'Ano 2', 'Ano 3', 'Ano 4', 'Ano 5'], s: [['Inflação de 5%', [1000, 952.38, 907.03, 863.84, 822.7, 783.53]], ['Inflação de 10%', [1000, 909.09, 826.45, 751.31, 683.01, 620.92]]], un: 'R$' },
  'eco11-projeto': { tipo: 'barras', t: 'Valor presente de R$ 1.500 em 5 anos contra o custo de R$ 1.000', x: ['Juro 6%', 'Juro 8%', 'Juro 10%', 'Juro 12%'], s: [['Valor presente', [1120.89, 1020.87, 931.38, 851.14]], ['Custo', [1000, 1000, 1000, 1000]]], un: 'R$' },

  'eco12-phillips': { tipo: 'linhas', t: 'Curva de Phillips de exemplo: desemprego contra inflação', x: ['4%', '5%', '6%', '7%', '8%', '9%'], s: [['Espera-se 3%', [6, 5, 4, 3, 2.5, 2]], ['Espera-se 7%', [10, 9, 8, 7, 6.5, 6]]], un: '% de inflação' },
  'eco12-divida': { tipo: 'linhas', t: 'Dívida bruta do governo geral no Brasil, em % do PIB', x: ['dez/13', 'dez/15', 'dez/17', 'dez/19', 'dez/20', 'dez/21', 'dez/22', 'dez/24', 'out/26'], s: [['Dívida bruta', [51.54, 65.5, 73.72, 74.44, 86.94, 77.31, 71.68, 76.27, 83.28]]], un: '% do PIB', fonte: 'Banco Central do Brasil, SGS 13762' },
  'eco12-curva': { tipo: 'linhas', t: 'Juro prefixado de 1 ano e de 5 anos no Brasil', x: ['dez/19', 'dez/20', 'dez/21', 'dez/22', 'dez/23', 'dez/24', 'dez/25', 'nov/26'], s: [['Perto de 1 ano', [4.54, 2.81, 11.83, 12.93, 9.91, 15.36, 13.71, 13.63]], ['Perto de 5 anos', [6.49, 6.3, 10.61, 12.6, 10.16, 15.67, 13.6, 14.09]]], un: '% ao ano', fonte: 'Tesouro Nacional, Tesouro Prefixado' }
};
