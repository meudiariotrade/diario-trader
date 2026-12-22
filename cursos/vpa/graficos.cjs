'use strict';
/* Gráficos do curso de volume e preço. Didáticos: pontos [candle, preço]. b3: pregões reais. */
module.exports = {
  'porque-par': { tipo: 'barras', t: 'Mesmo avanço de preço, volumes muito diferentes', x: ['Dia A', 'Dia B'], s: [['Avanço em %', [3, 3]], ['Volume em vezes a média', [2.2, 0.5]]], un: 'valor' },
  'porque-itub': { b3: 'ITUB4', de: '20240729', ate: '20240830', t: 'ITUB4 em agosto de 2024: queda, virada e alta', m: [['20240807', 34.05, '07/08'], ['20240814', 36.78, '14/08', 1]] },
  'porque-itub-vol': { tipo: 'barras', t: 'ITUB4: o volume cresceu na alta até o dia 14', x: ['02/08', '05/08', '06/08', '07/08', '08/08', '09/08', '12/08', '13/08', '14/08'], s: [['Volume', [24.1, 26.5, 25.8, 40.7, 19.6, 24.1, 21, 39.5, 54.2]]], un: 'milhões', fonte: 'B3, ITUB4' },

  'medida-media': { tipo: 'barras', t: 'Um dia fora do normal puxa a média, não a mediana', x: ['Média', 'Mediana'], s: [['Sem o pico', [10, 10]], ['Com o pico', [12, 10]]], un: 'milhões' },
  'medida-venc': { tipo: 'barras', t: 'Dias com volume de 1,5 vez ou mais, em %', x: ['3ª sexta', 'Outros dias'], s: [['Volume alto', [29.2, 11.4]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },
  'medida-bova': { b3: 'BOVA11', de: '20261005', ate: '20261120', t: 'BOVA11: a régua muda depois de um pregão fora do comum', m: [['20261026', 176.6, '26/10', 1]] },

  'valida-wege': { b3: 'WEGE3', de: '20240715', ate: '20240816', t: 'WEGE3: dois dias largos a favor e um contra', m: [['20240731', 50.88, '31/07', 1], ['20240802', 49.67, '02/08']] },
  'valida-wege-vol': { tipo: 'barras', t: 'WEGE3: volume em vezes a média', x: ['30/07', '31/07', '01/08', '02/08', '05/08', '06/08'], s: [['Volume', [1.3, 3.8, 2.1, 2.2, 1.4, 0.7]]], un: 'vezes', fonte: 'B3, contas próprias' },
  'valida-estat': { tipo: 'barras', t: 'Candle largo: seguiu na mesma direção, em %', x: ['1 pregão', '3 pregões', '5 pregões', '10 pregões'], s: [['Com volume alto', [48, 55, 53, 50]], ['Sem volume', [59, 48, 44, 43]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'anom-bova': { b3: 'BOVA11', de: '20240325', ate: '20240430', t: 'BOVA11 em 09/04/2024: muito volume e candle curto', m: [['20240409', 126.21, '09/04', 1], ['20240418', 119.81, '119,81']] },
  'anom-ggbr': { b3: 'GGBR4', de: '20240513', ate: '20240628', t: 'GGBR4 em 31/05/2024: o mesmo desenho, resultado oposto', m: [['20240531', 17.96, '31/05'], ['20240617', 16.68, '16,68']] },
  'anom-itub': { b3: 'ITUB4', de: '20250618', ate: '20250725', t: 'ITUB4 em 03/07/2025: candle largo com pouco volume', m: [['20250703', 37.8, '03/07', 1], ['20250710', 35.24, '35,24']] },

  'anom-estat': { tipo: 'barras', t: 'Aposta contra o movimento: acerto em %', x: ['1 pregão', '3 pregões', '5 pregões', '10 pregões'], s: [['Esforço sem resultado', [45, 52, 54, 53]], ['Resultado sem esforço', [45, 59, 73, 64]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'seq-ggbr': { b3: 'GGBR4', de: '20260309', ate: '20260417', t: 'GGBR4: alta seguiu mesmo com volume fraco', m: [['20260320', 17.19, '20/03'], ['20260401', 19.92, '01/04', 1], ['20260410', 21.57, '21,57', 1]] },
  'seq-ggbr-vol': { tipo: 'barras', t: 'GGBR4: volume em vezes a média', x: ['20/03', '23/03', '24/03', '25/03', '26/03', '27/03', '30/03', '31/03', '01/04'], s: [['Volume', [1.6, 1.1, 0.5, 0.7, 0.7, 0.4, 0.7, 1.2, 1.6]]], un: 'vezes', fonte: 'B3, contas próprias' },
  'seq-semana': { b3: 'ITUB4', de: '20260102', ate: '20261218', sem: 1, t: 'ITUB4 em 2026 no semanal: o contexto do diário', m: [['20260128', 46.42, 'Janeiro', 1], ['20261006', 50.85, 'Outubro', 1]] },
  'seq-estat': { tipo: 'barras', t: 'Três altas seguidas: fechou mais alto depois, em %', x: ['Volume subindo', 'Volume caindo', 'Dia comum'], s: [['5 pregões', [60, 50, 52]], ['10 pregões', [61, 45, 53]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'climax-petr': { b3: 'PETR4', de: '20240226', ate: '20240328', t: 'PETR4 em 08/03/2024: volume de 6 vezes com notícia', m: [['20240308', 35.1, '08/03']] },
  'climax-wege': { b3: 'WEGE3', de: '20260706', ate: '20260828', t: 'WEGE3 em 22/07/2026: volume de 5,6 vezes e pausa', m: [['20260722', 47.06, '22/07', 1]] },
  'teste-didatico': { t: 'Teste de oferta: volta ao local da venda com candles curtos', p: [[0, 112], [8, 98], [12, 106], [16, 101], [22, 109], [27, 103], [29, 105], [40, 122]], m: [[8, 98, 'Venda forte'], [27, 103, 'Teste'], [40, 122, 'Resposta', 1]] },
  'teste-petr': { b3: 'PETR4', de: '20250317', ate: '20250417', t: 'PETR4: o teste de 02/04/2025 que falhou', m: [['20250402', 36.83, '02/04'], ['20250409', 31.04, '31,04']] },
  'climax-estat': { tipo: 'barras', t: 'Fechou no sentido esperado 5 pregões depois, em %', x: ['Clímax baixo', 'Clímax alto', 'Parada', 'Teste'], s: [['Sinal', [48, 52, 43, 48]], ['Dia comum', [51, 47, 52, 50]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'zona-didatica': { t: 'Uma zona é uma faixa de preço, não uma linha', p: [[0, 108], [6, 100], [12, 110], [18, 101], [24, 111], [30, 99], [36, 110], [42, 104], [48, 118], [53, 111], [62, 124]], m: [[30, 99, 'Toque'], [48, 118, 'Rompe', 1], [53, 111, 'Volta']], n: [[111, 'Teto'], [100, 'Piso']] },
  'zona-ggbr': { b3: 'GGBR4', de: '20240502', ate: '20240705', t: 'GGBR4: um piso perdido com volume e outro que segurou', m: [['20240531', 17.96, '31/05'], ['20240617', 16.68, '17/06']], n: [[16.78, 'Piso antigo']] },
  'zona-estat': { tipo: 'barras', t: 'Fechou além do nível em até 5 pregões, em %', x: ['Baixo', 'Normal', 'Alto'], s: [['Piso', [42, 54, 71]], ['Teto', [53, 52, 53]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },
  'zona-rompe': { b3: 'GGBR4', de: '20260504', ate: '20260630', t: 'GGBR4 em 02/06/2026: rompeu com volume e voltou', m: [['20260602', 24.65, '02/06', 1]], n: [[24.61, 'Teto']] },

  'tend-didatica': { t: 'Ondas a favor e correções', p: [[0, 100], [8, 112], [13, 107], [23, 121], [28, 115], [38, 128], [43, 119], [50, 124], [58, 110]], m: [[8, 112, 'Onda 1', 1], [23, 121, 'Onda 2', 1], [38, 128, 'Onda 3', 1], [43, 119, 'Mudou'], [58, 110, 'Queda']] },
  'tend-itub': { b3: 'ITUB4', de: '20260102', ate: '20260331', t: 'ITUB4 em 2026: volume forte na alta não impediu a queda', m: [['20260129', 47.05, '29/01', 1], ['20260320', 41.2, '41,20']] },
  'tend-estat': { tipo: 'barras', t: 'Em alta de 20 pregões: fechou mais alto depois, em %', x: ['5 pregões', '10 pregões'], s: [['Volume pró-alta', [56, 58]], ['Volume pró-queda', [56, 55]], ['Dia comum em alta', [50, 50]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'perfil-didatico': { tipo: 'barras', t: 'Perfil de volume: contratos por faixa de preço', x: ['10', '11', '12', '13', '14', '15', '16'], s: [['Volume', [40, 90, 180, 300, 210, 120, 60]]], un: 'mil' },
  'perfil-itub': { b3: 'ITUB4', de: '20260501', ate: '20260630', t: 'ITUB4 em maio e junho de 2026', n: [[41.35, 'Topo da área'], [40.13, 'Maior volume'], [38.92, 'Base da área']] },
  'perfil-itub-hist': { tipo: 'barras', t: 'ITUB4: volume estimado por faixa de preço', x: ['38,67', '39,16', '39,65', '40,13', '40,62', '41,10', '41,59', '42,08', '42,56', '43,05'], s: [['Volume', [85.7, 154.7, 266.1, 298.9, 162.5, 122.8, 78.2, 72.3, 67, 22.1]]], un: 'milhões', fonte: 'B3, estimativa por candle diário' },
  'poc-estat': { tipo: 'barras', t: 'Em até 10 pregões, o preço tocou o nível, em %', x: ['Maior volume', 'Nível espelho'], s: [['Tocou', [21, 23]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'plano-estat': { tipo: 'barras', t: 'Esforço sem resultado: acerto em %', x: ['1 pregão', '3 pregões', '5 pregões', '10 pregões'], s: [['Sinal', [45, 52, 54, 52]], ['Dia comum', [49, 49, 50, 51]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },
  'plano-bova': { b3: 'BOVA11', de: '20240311', ate: '20240430', t: 'Caso completo: o sinal de 09/04/2024 e o que veio depois', m: [['20240409', 126.21, 'Sinal', 1], ['20240410', 124.15, 'Confirma'], ['20240417', 120.02, 'Saída']], n: [[126.21, 'Stop']] },
  'plano-itub': { b3: 'ITUB4', de: '20241202', ate: '20250131', t: 'ITUB4 em 20/12/2024: o sinal que falhou', m: [['20241220', 31.52, 'Sinal', 1], ['20250103', 29.82, '29,82']], n: [[31.06, 'Mínima do sinal']] },
};
