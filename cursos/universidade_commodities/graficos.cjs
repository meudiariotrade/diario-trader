'use strict';
/* Gráficos do curso de Commodities. Dado real traz "fonte"; o resto é exemplo desenhado.
 * Valores do app fixados em 22/12/2026 (commodities-intel.json e commodities-terminal.json). */
const APP = 'App, 22/12/2026';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
module.exports = {
  'valor-contratos': { tipo: 'barras', t: 'Um contrato de boi vale mais de quatro de milho', x: ['Milho CCM', 'Boi BGI', 'Café ICF'], s: [['Valor', [30.4, 130.5, 201.4]]], un: 'R$ mil', zero: 1, fonte: APP },
  'protecao': { tipo: 'linhas', t: 'Exemplo: com 20 contratos vendidos, a receita não muda', x: ['50', '60', '70', '80', '90'], s: [['Só milho', [450, 540, 630, 720, 810]], ['Milho e futuro', [630, 630, 630, 630, 630]]], un: 'R$ mil' },
  'ciclo-oferta': { t: 'Exemplo: falta puxa o preço, a expansão derruba', p: [[0, 100], [12, 108], [22, 134], [30, 126], [36, 131], [52, 96], [62, 101]], m: [[4, 102, 'Falta'], [22, 134, 'Alta atrai', 1], [44, 119, 'Sobra', 1], [52, 96, 'Queda']] },
  'vale-ciclo': { b3: 'VALE3', de: '20250102', ate: '20261218', sem: 1, t: 'VALE3 semanal: subiu até fevereiro de 2026 e devolveu boa parte', m: [['20250409', 48.77, '48,77'], ['20260212', 91.62, '91,62', 1], ['20261218', 55.02, '55,02']] },

  'safras-conab': { tipo: 'barras', t: 'A segunda safra é a maior do milho', x: ['Primeira', 'Segunda', 'Terceira'], s: [['Projeção', [31.7, 113.25, 2.66]]], un: 'milhões t', zero: 1, fonte: 'Conab, 15/12/2026' },
  'paridade-dolar': { tipo: 'linhas', t: 'Com Chicago parada, o dólar muda a referência', x: ['5,00', '5,30', '5,64', '6,00'], s: [['R$/saca', [52.79, 55.96, 59.57, 63.35]]], un: 'R$/saca' },
  'saz-milho': { tipo: 'barras', t: 'Milho em Chicago: julho é o pior mês médio', x: MESES, s: [['Média %', [2.66, -1.47, 1.47, 3.94, 0.43, -3.51, -7.2, -2.53, 5.54, 1.92, -0.89, 4.79]]], un: '%', zero: 1, fonte: 'Yahoo, 2016–2025' },

  'ciclo-pecuario': { t: 'Exemplo: o preço do boi anda em ciclos longos', p: [[0, 100], [14, 82], [30, 122], [44, 96], [60, 138]], m: [[14, 82, 'Matam vacas'], [30, 122, 'Falta boi', 1], [44, 96, 'Sobra'], [60, 138, 'Nova falta', 1]] },
  'curva-boi': { tipo: 'linhas', t: 'Boi na B3: curva quase plana de janeiro a abril', x: ['jan/27', 'fev/27', 'mar/27', 'abr/27'], s: [['R$/@', [405.85, 407.95, 408, 405.1]]], un: 'R$/@', zero: 1, fonte: APP },

  'premio-porto': { tipo: 'linhas', t: 'Cada 50 centavos de prêmio movem a saca em R$ 6', x: ['-50', '0', '50', '100', '150'], s: [['No porto', [154.7, 160.92, 167.14, 173.36, 179.57]], ['No interior', [126.7, 132.92, 139.14, 145.36, 151.57]]], un: 'R$/saca' },
  'crush': { tipo: 'barras', t: 'Farelo e óleo pagam o grão e deixam margem', x: ['Farelo', 'Óleo', 'Grão', 'Margem'], s: [['US$/bu', [7.715, 6.514, 12.9375, 1.29]]], un: 'US$/bu', zero: 1, fonte: APP },
  'saz-soja': { tipo: 'barras', t: 'Soja em Chicago: julho e agosto foram fracos', x: MESES, s: [['Média %', [2.14, 0.02, 0.54, 1.14, -0.43, 1.16, -3.24, -3.43, 0.29, 1.44, 2.86, 1.22]]], un: '%', zero: 1, fonte: 'Yahoo, 2016–2025' },

  'bienalidade': { tipo: 'barras', t: 'Exemplo: um ano alto, um baixo, e a seca estraga', x: ['Ano 1', 'Ano 2', 'Ano 3', 'Ano 4', 'Ano 5'], s: [['Sacas', [50, 38, 52, 40, 43]]], un: 'milhões', zero: 1 },
  'saz-cafe': { tipo: 'barras', t: 'Café em Nova York: novembro subiu mais na média', x: MESES, s: [['Média %', [1.03, 0.43, -0.94, 2.45, 0.53, -0.62, 2.77, 3.72, -0.62, 0.63, 7.58, -1.57]]], un: '%', zero: 1, fonte: 'Yahoo, 2016–2025' },
  'salto-geada': { t: 'Exemplo: o preço passa direto pelo stop de uma venda', p: [[0, 344], [10, 336], [18, 342], [26, 334], [27, 362], [34, 372]], m: [[26, 334, 'Véspera'], [27, 362, 'Salto', 1]], n: [[346, 'Stop da venda']] },

  'estoques-cru': { tipo: 'linhas', t: 'Estoque de cru dos EUA: pico em abril de 2026', x: ['19/12', '20/02', '17/04', '26/06', '24/07', '25/09', '30/10', '11/12'], s: [['Cru', [424.8, 435.8, 465.7, 408.4, 404.5, 427.3, 409.8, 422.5]]], un: 'milhões bbl', fonte: 'EIA, 2025–2026' },
  'destilados': { tipo: 'barras', t: 'Destilados 4,9% abaixo da média de cinco anos', x: ['Cru', 'Destilados', 'Gasolina'], s: [['vs 5 anos %', [-0.9, -4.9, 0.6]]], un: '%', zero: 1, fonte: 'EIA, 11/12/2026' },
  'petr4-semanal': { b3: 'PETR4', de: '20250102', ate: '20261218', sem: 1, t: 'PETR4 semanal: de 28,86 a 59,79 e de volta a 40,69', m: [['20250609', 28.86, '28,86'], ['20261023', 59.79, '59,79', 1], ['20261218', 40.69, '40,69']] },

  'petr4-salto': { b3: 'PETR4', de: '20261001', ate: '20261119', t: 'PETR4 em 26/10/2026: abriu 12,7% abaixo e pulou o stop', m: [['20261023', 59.79, 'Sexta, 23/10', 1], ['20261026', 51.17, 'Abre 51,20']], n: [[57, 'Stop 57,00']] },

  'curva-milho': { tipo: 'linhas', t: 'Milho na B3: março acima de maio e julho', x: ['jan/27', 'mar/27', 'mai/27', 'jul/27'], s: [['R$/saca', [67.55, 72.65, 70.93, 70.89]]], un: 'R$/saca', fonte: APP },
  'curva-petroleo': { tipo: 'linhas', t: 'Petróleo em backwardation: o distante vale menos', x: ['1º venc.', '2º', '3º', '4º'], s: [['Brent', [90.43, 88.41, 86.57, 85.05]], ['WTI', [81.94, 81.45, 80.76, 79.89]]], un: 'US$/bbl', fonte: APP },
  'rolagem': { tipo: 'barras', t: 'Exemplo: contango de R$ 2 custa R$ 900 por rolagem', x: ['1ª', '2ª', '3ª', '4ª'], s: [['Acumulado', [-900, -1800, -2700, -3600]]], un: 'R$', zero: 1 },

  'basis-regua': { tipo: 'linhas', t: 'Exemplo: basis mais fraco na colheita da segunda safra', x: ['jan', 'mar', 'mai', 'jul', 'set', 'nov'], s: [['Normal', [-5, -4, -8, -13, -9, -6]], ['Ano atual', [-4, -5, -9, -17, -10, -5]]], un: 'R$/saca' },
  'brent-saz': { tipo: 'barras', t: 'Brent em março: média negativa, mediana positiva', x: ['jan', 'fev', 'mar', 'abr'], s: [['Média %', [3.16, 1.82, -3.47, 3.58]], ['Mediana %', [3.26, 1.07, 2.85, 3.58]]], un: '%', zero: 1, fonte: 'Yahoo, 2016–2025' },

  'oni': { tipo: 'linhas', t: 'ONI e RONI: do lado frio ao El Niño muito forte', x: ['OND25', 'NDJ', 'DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON26'], s: [['ONI', [-0.61, -0.6, -0.39, -0.21, 0.11, 0.46, 0.95, 1.39, 1.8, 2.16, 2.51, 2.73]], ['RONI', [-1, -1, -0.9, -0.8, -0.4, 0, 0.5, 1, 1.4, 1.7, 2, 2.2]]], un: '°C', zero: 1, n: [[0.5, 'El Niño'], [-0.5, 'La Niña']], fonte: 'NOAA CPC' },
  'premio-clima': { t: 'Exemplo: o preço sobe com a previsão e cai com a chuva', p: [[0, 100], [8, 101], [22, 122], [26, 119], [30, 125], [44, 104]], m: [[8, 101, 'Previsão seca'], [30, 125, 'Medo máximo', 1], [38, 111, 'Chuva']] },
  'balanco-milho': { tipo: 'barras', t: 'Milho no Brasil: o consumo interno pesa mais', x: ['Consumo', 'Exportação', 'Estoque'], s: [['2026/27', [104.8, 43, 20.5]]], un: 'milhões t', zero: 1, fonte: 'Conab, 15/12/2026' },

  'fundos-liquido': { tipo: 'barras', t: 'Fundos: vendidos no milho, comprados na soja', x: ['Milho', 'Soja', 'WTI', 'Café', 'Boi'], s: [['Líquida', [-186.19, 124.382, -0.645, 2.052, 31.711]]], un: 'mil contr.', zero: 1, fonte: 'CFTC, via app' },
  'fundos-lados': { tipo: 'barras', t: 'Líquida pequena pode esconder posições grandes', x: ['Milho', 'Soja', 'WTI'], s: [['Comprados', [199.841, 166.299, 142.987]], ['Vendidos', [386.031, 41.917, 143.632]]], un: 'mil contr.', zero: 1, fonte: 'CFTC, via app' },
  'aberto-preco': { tipo: 'linhas', t: 'Exemplo: a segunda alta vem sem contratos novos', x: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'], s: [['Preço', [100, 107, 114, 108, 115, 122]], ['Em aberto', [100, 110, 121, 118, 108, 96]]], un: 'base 100' },

  'perda-por-queda': { tipo: 'barras', t: 'Queda de 3%: o custo por contrato varia muito', x: ['Milho', 'Boi', 'Café'], s: [['Perda', [912, 3915, 6042]]], un: 'R$', zero: 1, fonte: APP },
  'ajuste-diario': { tipo: 'barras', t: 'Exemplo: ganha no fim, mas pede caixa antes', x: ['Dia 1', 'Dia 2', 'Dia 3', 'Dia 4'], s: [['No dia', [-720, -990, 720, 1890]], ['Acumulado', [-720, -1710, -990, 900]]], un: 'R$', zero: 1 },

  'chicago-em-reais': { tipo: 'barras', t: 'B3 acima de Chicago no milho e abaixo de NY no café', x: ['Milho', 'Café'], s: [['B3 ÷ exterior %', [13.4, -5.7]]], un: '%', zero: 1, fonte: APP },
  'valor-tick': { tipo: 'barras', t: 'Um tick do boi vale mais que três do milho', x: ['CCM', 'BGI', 'ICF'], s: [['Por tick', [4.5, 16.5, 28.21]]], un: 'R$', zero: 1, fonte: 'B3, dez/2026' },
  'tres-acoes': { tipo: 'barras', t: 'Em 2026, três ações ligadas a commodities divergiram', x: ['VALE3', 'GGBR4', 'PETR4'], s: [['Variação %', [-23.5, 19.2, 32]]], un: '%', zero: 1, fonte: 'B3, até 18/12/26' },
};
