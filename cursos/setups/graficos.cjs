'use strict';
/* Gráficos do curso Zonas, setups e rotina. Didáticos: pontos [candle, preço]. b3: pregões reais.
 * z: faixas de preço (zonas da receita do capítulo 2, conferidas no confere.cjs). */
const F = 'B3, seis ativos, 2024 a 18/12/2026';
module.exports = {
  'limpo-atraso': { t: 'A média só sobe depois que os fechamentos novos entram na conta', p: [[0, 50], [6, 50.4], [12, 49.6], [18, 50.3], [24, 50], [30, 56], [36, 55.4], [44, 59]], mm: [9], m: [[24, 50, 'Salto começa'], [30, 56, 'Preço já subiu', 1]] },
  'limpo-itub': { b3: 'ITUB4', de: '20260504', ate: '20261016', t: 'ITUB4 só com candles e duas zonas', z: [[38.33, 38.8], [41.18, 41.87]], m: [['20260914', 41.65, '41,65'], ['20260923', 43.72, '43,72', 1]] },

  'zona-receita': { t: 'Topos e fundos próximos formam uma faixa', p: [[0, 24], [7, 30.2], [13, 27], [20, 30], [27, 25.5], [34, 28], [40, 26], [48, 33], [55, 30.1], [62, 34]], z: [[29.9, 30.3]], m: [[7, 30.2, 'Topo', 1], [20, 30, 'Topo', 1], [55, 30.1, 'Fundo']] },
  'zona-ggbr': { b3: 'GGBR4', de: '20260504', ate: '20261106', t: 'GGBR4: três faixas pela receita, na véspera de 06/10/2026', z: [[22.23, 22.72], [24.04, 24.77], [25.89, 26.44]], m: [['20261005', 27.13, '05/10', 1]] },
  'zona-placar': { tipo: 'barras', t: 'Tocar a zona não mudou o placar', x: ['Zona', 'Deslocada', 'Dia comum'], s: [['A favor primeiro', [50, 52, 49]]], un: '%', fonte: F },

  'reteste-didatico': { t: 'Rompe, volta, fecha fora', p: [[0, 44], [8, 50], [14, 46], [22, 50.2], [28, 47], [36, 53], [42, 50.1], [43, 51.4], [54, 57]], z: [[49.7, 50.3]], m: [[36, 53, 'Rompimento', 1], [42, 50.1, 'Volta'], [54, 57, 'Segue', 1]] },
  'reteste-itub': { b3: 'ITUB4', de: '20260803', ate: '20261016', t: 'ITUB4: rompe em 10/09 e volta em 14/09', z: [[41.18, 41.87]], m: [['20260910', 42.81, 'Rompe', 1], ['20260914', 41.65, 'Volta']] },
  'reteste-wege': { b3: 'WEGE3', de: '20260302', ate: '20260430', t: 'WEGE3: a volta perfeita que foi ao stop', z: [[50.72, 51.65]], m: [['20260408', 52.9, 'Rompe', 1], ['20260414', 50.59, 'Volta'], ['20260415', 49.31, 'Stop']] },
  'reteste-placar': { tipo: 'barras', t: 'A favor primeiro, em %', x: ['Rompimento', 'Volta', 'Dia comum'], s: [['A favor primeiro', [54, 55, 49]]], un: '%', fonte: F },

  'duplo-wege': { b3: 'WEGE3', de: '20260223', ate: '20260410', t: 'WEGE3: duas visitas à faixa e confirmação em 25/03', z: [[45.5, 46.64]], m: [['20260311', 46.6, '1º toque'], ['20260319', 44.95, '2º toque'], ['20260325', 48.97, 'Confirma', 1]] },
  'duplo-bova': { b3: 'BOVA11', de: '20260622', ate: '20260814', t: 'BOVA11: confirmou em 22/07 e não andou', z: [[170.3, 171.72]], m: [['20260721', 169.25, '169,25'], ['20260722', 174.7, 'Entrada', 1], ['20260805', 177.21, '05/08', 1]] },
  'grande-ggbr': { b3: 'GGBR4', de: '20260615', ate: '20260731', t: 'GGBR4: candle grande na faixa em 08/07', z: [[21.64, 21.92]], m: [['20260708', 21.42, '08/07'], ['20260715', 24.42, '24,42', 1]] },
  'reversao-placar': { tipo: 'barras', t: 'Sinais de reversão contra o dia comum', x: ['Duplo', 'Grande zona', 'Grande fora', 'Dia comum'], s: [['A favor primeiro', [56, 49, 47, 49]]], un: '%', fonte: F },

  'pavio-didatico': { t: 'Pavios compridos em uma faixa e no meio do caminho', p: [[0, 60], [8, 52], [9, 55], [16, 58], [22, 52.2], [23, 55], [32, 62]], z: [[51.6, 52.4]], m: [[8, 52, 'Na zona'], [22, 52.2, 'Na zona']] },
  'pavio-bova': { b3: 'BOVA11', de: '20260701', ate: '20260820', t: 'BOVA11: pavio de venda na faixa em 05/08', z: [[173.84, 175.47]], m: [['20260805', 177.21, '05/08', 1], ['20260807', 169.15, '169,15']] },
  'pavio-ggbr': { b3: 'GGBR4', de: '20241125', ate: '20250115', t: 'GGBR4: pavio de compra em 20/12 que falhou', z: [[18.56, 18.95]], m: [['20241220', 19.4, '20/12', 1], ['20250109', 17.1, '17,10']] },
  'pavio-placar': { tipo: 'barras', t: 'O pavio na zona não se destacou', x: ['Na zona', 'Fora', 'Dia comum'], s: [['A favor primeiro', [46, 55, 49]]], un: '%', fonte: F },

  'gap-bova': { b3: 'BOVA11', de: '20260915', ate: '20261113', t: 'BOVA11: dois gaps que nenhum stop seguraria', m: [['20261005', 207, '05/10', 1], ['20261026', 165.06, '26/10']] },
  'gap-placar': { tipo: 'barras', t: 'Gap que fechou no mesmo pregão, em %', x: ['Pequeno', 'Médio', 'Grande'], s: [['Fechou', [83, 51, 20]]], un: '%', fonte: F },
  'abertura-didatica': { t: 'Faixa inicial: saída para cima depois de oscilar', p: [[0, 100], [2, 103], [4, 99.5], [6, 102.5], [9, 100.5], [12, 102.8], [16, 107], [20, 105], [26, 110]], n: [[103, 'Máx inicial'], [99.5, 'Mín inicial']], m: [[16, 107, 'Saída', 1]] },

  'mm200-bova': { b3: 'BOVA11', de: '20260102', ate: '20261218', mm: [200], t: 'BOVA11 em 2026 com a média de 200', m: [['20261218', 162.3, '162,30']] },
  'mm200-petr': { b3: 'PETR4', de: '20260102', ate: '20261218', mm: [200], t: 'PETR4 em 2026: afastamentos longos da média', m: [['20261218', 40.69, '40,69']] },
  'mm200-placar': { tipo: 'barras', t: 'Chegar à média e chegar ao ponto espelhado', x: ['10 dias, perto', '20 dias, perto', '20 dias, longe'], s: [['Média', [40, 55, 22]], ['Espelho', [40, 56, 28]]], un: '%', fonte: F },

  'saidas-didatica': { t: 'Stop, alvo de 1 vez e alvo de 2 vezes o risco', p: [[0, 100], [6, 96], [8, 98], [16, 104], [20, 101], [30, 108]], n: [[106, '2 vezes'], [102, '1 vez'], [98, 'Entrada'], [94, 'Stop']], m: [[8, 98, 'Compra']] },
  'saida-itub': { b3: 'ITUB4', de: '20260901', ate: '20261013', t: 'ITUB4: a mesma entrada de 14/09 e os níveis de saída', n: [[45.17, '2 vezes'], [43.76, '1 vez'], [42.35, 'Entrada'], [40.94, 'Stop']], m: [['20260914', 41.65, '14/09']] },
  'saidas-placar': { tipo: 'barras', t: 'Média em vezes o risco nas voltas à zona', x: ['1x', '2x', '3x', 'Zona', 'Parcial', 'Móvel', 'Prazo'], s: [['Média', [0.02, 0.07, 0.11, 0.05, 0.05, 0.19, 0.12]]], fonte: F },

  'margem-casos': { tipo: 'barras', t: 'Margem de sorte conforme o número de casos', x: ['30', '100', '400', '1.600'], s: [['Margem em pontos', [18, 10, 5, 2.5]]], fonte: 'conta do curso, taxa perto de 50%' },
  'teste-dias': { tipo: 'barras', t: 'A melhor regra sem sentido, antes e depois', x: ['Dia 6', 'Dia 10'], s: [['2024 e 2025', [68, 64]], ['2026', [57, 44]]], un: '%', fonte: F },

  'ciclo-metodo': { t: 'Entusiasmo, sequência ruim e nova procura', p: [[0, 100], [10, 103], [18, 112], [30, 98], [36, 99], [46, 108], [60, 90]], m: [[10, 103, 'Começa'], [18, 112, 'Aumenta a mão', 1], [30, 98, 'Abandona'], [46, 108, 'Novo método', 1], [60, 90, 'Abandona']] },
  'caso-ggbr': { b3: 'GGBR4', de: '20261019', ate: '20261218', t: 'GGBR4: o plano disse não em 12/11', z: [[24.04, 24.77], [25.45, 26.28]], m: [['20261109', 25.3, 'Rompe', 1], ['20261112', 24.69, 'Volta'], ['20261214', 23.55, '23,55']], n: [[23.76, 'Stop largo']] },
};
