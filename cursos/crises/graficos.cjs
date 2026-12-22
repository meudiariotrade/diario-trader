'use strict';
/* Gráficos do curso Bolhas e crises. Didáticos: pontos [candle, preço] ou números de exemplo. b3: pregões reais. Histórico: só números do livro, com fonte. */
const LIVRO = 'Kindleberger e Aliber, Manias, Pânicos e Crises';
const B3F = 'B3, seis ativos, 2024 a 18/12/2026, contas próprias';
module.exports = {
  'fases-didatica': { t: 'As fases num preço de exemplo: notícia, alta, euforia, aflição e pânico', p: [[0, 100], [12, 103], [18, 115], [30, 130], [36, 126], [48, 152], [58, 196], [63, 182], [69, 192], [80, 166], [84, 172], [92, 118], [98, 128], [108, 112]], m: [[12, 103, 'Deslocamento'], [30, 130, 'Expansão', 1], [58, 196, 'Euforia', 1], [80, 166, 'Aflição'], [92, 118, 'Pânico']] },
  'panico-b3': { tipo: 'barras', t: 'Fechou mais alto 20 pregões depois, em %', x: ['Após queda de 5%', 'Qualquer dia'], s: [['Acima', [39, 53]]], un: '%', fonte: B3F },

  'voc-acoes': { tipo: 'linhas', t: 'Ações da Companhia das Índias Orientais Holandesas', x: ['mar/1636', 'ago/1639', '1640'], s: [['Preço', [229, 412, 500]]], un: 'florins', fonte: LIVRO },
  'eua-imoveis': { tipo: 'barras', t: 'Valor dos imóveis residenciais nos Estados Unidos', x: ['2002', '2006'], s: [['Valor', [16, 23]]], un: 'US$ trilhões', fonte: LIVRO },

  'minsky-tres': { tipo: 'barras', t: 'Três empresas: caixa gerado e contas do ano', x: ['Protegida', 'Especulativa', 'Ponzi'], s: [['Caixa gerado', [180, 90, 40]], ['Juros', [60, 60, 60]], ['Principal', [100, 100, 100]]], un: 'R$ mil' },
  'alav-queda': { tipo: 'barras', t: 'Quanto do seu dinheiro some numa queda de 10% do ativo', x: ['Sem dívida', '2 vezes', '5 vezes', '10 vezes'], s: [['Perda', [10, 20, 50, 100]]], un: '%' },
  'credito-1929': { tipo: 'barras', t: 'Dinheiro emprestado a corretoras em Nova York (call money)', x: ['dez/1928', 'out/1929'], s: [['Volume', [6.4, 8.5]]], un: 'US$ bilhões', fonte: LIVRO },

  'nikkei-marcos': { tipo: 'barras', t: 'Índice Nikkei, da bolsa de Tóquio', x: ['1949', 'início de 1980', 'fim de 1989'], s: [['Pontos', [100, 6000, 40000]]], un: 'pontos', fonte: LIVRO + ' (último valor arredondado: quase 40 mil)' },
  'preco-renda': { tipo: 'linhas', t: 'Preço do imóvel sobe mais que a renda, base 100', x: ['Ano 0', 'Ano 1', 'Ano 2', 'Ano 3', 'Ano 4', 'Ano 5'], s: [['Preço', [100, 115, 132, 152, 175, 201]], ['Renda', [100, 105, 110, 116, 122, 128]]], un: 'índice' },
  'wege-queda': { b3: 'WEGE3', de: '20241001', ate: '20251031', t: 'WEGE3: de 58,55 a 35,50 em dez meses', m: [['20241211', 58.55, '58,55', 1], ['20250430', 44.64, '30/04'], ['20251008', 35.5, '35,50']] },

  'piramide-aporte': { tipo: 'linhas', t: 'Promessa de 10% ao mês: dinheiro novo contra saques', x: ['Mês 1', 'Mês 3', 'Mês 6', 'Mês 9', 'Mês 12'], s: [['Entradas', [100, 130, 160, 140, 80]], ['Saques', [10, 40, 90, 150, 220]]], un: 'R$ mil' },
  'piramide-caixa': { tipo: 'barras', t: 'Quanto R$ 100 precisam virar em 12 meses para cumprir a promessa', x: ['1% ao mês', '5% ao mês', '10% ao mês'], s: [['Saldo', [112.7, 179.6, 313.8]]], un: 'R$' },

  'bova-abril25': { b3: 'BOVA11', de: '20250303', ate: '20250530', t: 'BOVA11 em abril de 2025: tarifas anunciadas nos Estados Unidos', m: [['20250403', 128.1, '128,10', 1], ['20250408', 121.04, '121,04']] },
  'bova-gap': { b3: 'BOVA11', de: '20260901', ate: '20261218', t: 'BOVA11 em 26/10/2026: abre 16% abaixo do fechamento anterior', m: [['20261009', 205.55, '205,55', 1], ['20261026', 165.06, '26/10']] },
  'gap-seis': { tipo: 'barras', t: 'Abertura de 26/10/2026 contra o fechamento anterior, em %', x: ['PETR4', 'ITUB4', 'BOVA11', 'WEGE3', 'VALE3', 'GGBR4'], s: [['Abertura', [-12.7, -13, -16.2, -2.9, 9.8, 13.9]]], un: '%', fonte: 'B3, contas próprias' },

  'corrida': { tipo: 'linhas', t: 'Corrida num banco de exemplo: saques contra caixa', x: ['Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5'], s: [['Caixa', [100, 90, 70, 30, 0]], ['Pedidos de saque', [10, 20, 40, 80, 160]]], un: 'R$ milhões' },
  'mexico-pacote': { tipo: 'barras', t: 'Pacote de socorro ao México em 1995', x: ['EUA', 'FMI', 'Europa', 'Canadá'], s: [['Valor', [20, 18, 10, 2]]], un: 'US$ bilhões', fonte: LIVRO },

  'subprime': { tipo: 'barras', t: 'Parcela do crédito de segunda linha nas hipotecas dos EUA', x: ['2003-04', '2005-06'], s: [['Parcela', [6.5, 20]]], un: '%', fonte: LIVRO + ' (primeiro valor: 6 a 7%)' },
  'lehman-capital': { tipo: 'barras', t: 'Banco com ativos de 30 vezes o capital, em R$', x: ['Início', 'Queda de 2%', 'Queda de 4%'], s: [['Ativos', [3000, 2940, 2880]], ['Dívida', [2900, 2900, 2900]], ['Capital', [100, 40, -20]]], un: 'R$' },

  'divida-emergentes': { tipo: 'barras', t: 'Dívida externa dos países em desenvolvimento', x: ['1972', '1982'], s: [['Dívida', [125, 800]]], un: 'US$ bilhões', fonte: LIVRO },
  'credito-brasil': { tipo: 'barras', t: 'Crédito no Brasil em relação ao PIB', x: ['Início dos 2000', '2012'], s: [['Crédito', [22, 50]]], un: '% do PIB', fonte: LIVRO + ' (2012: mais de 50%)' },
  'bova-3anos': { b3: 'BOVA11', de: '20240102', ate: '20261218', sem: 1, t: 'BOVA11 semanal de 2024 a 2026', m: [['20261005', 207, 'Máxima 207', 1], ['20261026', 165.06, '26/10/26']] },

  'esticado': { tipo: 'barras', t: 'Preço 15% acima da média de 200 dias: 60 pregões depois, em %', x: ['Fechou mais alto', 'Caiu 10% no caminho'], s: [['Esticado', [36, 54]], ['Qualquer dia', [56, 35]]], un: '%', fonte: B3F },
  'recuperacao': { tipo: 'barras', t: 'Alta necessária para voltar ao mesmo valor', x: ['Caiu 10%', 'Caiu 20%', 'Caiu 40%', 'Caiu 60%'], s: [['Precisa subir', [11.1, 25, 66.7, 150]]], un: '%' },
  'itub-gap': { b3: 'ITUB4', de: '20260901', ate: '20261218', t: 'ITUB4: o stop em 46,00 só saiu perto de 42,00', m: [['20261026', 39.59, '26/10']], n: [[46, 'Stop']] },
};
