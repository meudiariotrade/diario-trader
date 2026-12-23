'use strict';
/* Gráficos do curso Candles na prática. b3: pregões reais; tipo: números medidos em regras.cjs. */
const F = 'B3, seis ativos, 2024 a 18/12/2026';
module.exports = {
  'anat-itub': { b3: 'ITUB4', de: '20260105', ate: '20260206', t: 'ITUB4 no início de 2026: corpos e pavios de tamanhos diferentes', m: [['20260119', 39.87, 'Corpo curto', 1], ['20260120', 39.07, 'Pavio'], ['20260121', 41.77, 'Corpo longo', 1]] },
  'anat-barras': { tipo: 'barras', t: 'Corpo e pavios em % da amplitude, ITUB4 de 19 a 21/01/2026', x: ['19/01', '20/01', '21/01'], s: [['Pavio de cima', [42, 17, 7]], ['Corpo', [52, 56, 92]], ['Pavio de baixo', [6, 27, 2]]], un: '%', fonte: 'B3, ITUB4' },

  'itub-bonus': { b3: 'ITUB4', de: '20250217', ate: '20250430', t: 'ITUB4 em 18/03/2025: o degrau de bonificação parece um gap de baixa', m: [['20250317', 35.45, '35,34', 1], ['20250318', 32.15, 'Data ex']] },
  'ctx-barras': { tipo: 'barras', t: 'O mesmo desenho com e sem queda antes: fechou mais alto 5 pregões depois', x: ['Martelo', 'Engolfo'], s: [['Depois de queda', [31.3, 51.4]], ['Em qualquer lugar', [45.2, 48.4]]], un: '%', fonte: F },

  'itub-engolfo': { b3: 'ITUB4', de: '20251215', ate: '20260206', t: 'ITUB4: engolfo de alta em 20/01/2026', m: [['20260120', 39.07, 'Engolfo'], ['20260129', 47.05, '47,05', 1]] },
  'petr-martelo': { b3: 'PETR4', de: '20261001', ate: '20261130', t: 'PETR4: o martelo de 03/11/2026 que falhou', m: [['20261103', 49.15, 'Martelo'], ['20261111', 43.3, '43,30']] },
  'wege-pinca': { b3: 'WEGE3', de: '20241101', ate: '20241220', t: 'WEGE3: pinça e harami de fundo em 26/11/2024', m: [['20241126', 52.03, 'Sinal'], ['20241210', 57.31, 'Depois', 1]] },

  'ggbr-engolfo': { b3: 'GGBR4', de: '20260102', ate: '20260227', t: 'GGBR4: engolfo de baixa em 29/01/2026', m: [['20260129', 24.03, 'Engolfo', 1], ['20260205', 21.68, '21,68']] },
  'itub-enforcado': { b3: 'ITUB4', de: '20260908', ate: '20261030', t: 'ITUB4: o enforcado de 02/10/2026 antes de um salto', m: [['20261002', 43.1, 'Enforcado'], ['20261005', 50.68, '50,68', 1]] },
  'wege-cadente': { b3: 'WEGE3', de: '20251006', ate: '20251128', t: 'WEGE3: estrela cadente minúscula em 04/11/2025', m: [['20251104', 43.19, 'Cadente?', 1], ['20251111', 46.64, '46,64', 1]] },

  'vale-estrela': { b3: 'VALE3', de: '20260105', ate: '20260227', t: 'VALE3: estrela da noite de 28 a 30/01/2026', m: [['20260129', 89.5, 'Estrela', 1], ['20260130', 84, '30/01'], ['20260204', 89.59, '89,59', 1]] },
  'soldados-vale': { b3: 'VALE3', de: '20260427', ate: '20260612', t: 'VALE3: três soldados mornos de 21 a 25/05/2026', m: [['20260521', 81.22, 'Início'], ['20260525', 83.59, 'Terceiro', 1]] },
  'bova-corvos': { b3: 'BOVA11', de: '20250901', ate: '20251031', t: 'BOVA11: três corvos de 30/09 a 02/10/2025', m: [['20250930', 144.55, 'Início', 1], ['20251002', 140.7, 'Três corvos'], ['20251010', 137.3, '137,30']] },
  'itub-estrela': { b3: 'ITUB4', de: '20260713', ate: '20260904', t: 'ITUB4: estrela da manhã de 12 a 14/08/2026', m: [['20260814', 37.87, 'Estrela'], ['20260820', 37.35, '37,35']] },

  'wege-metodo': { b3: 'WEGE3', de: '20260525', ate: '20260717', t: 'WEGE3: três candles de pausa entre 18 e 24/06/2026', m: [['20260618', 46.23, 'Longo', 1], ['20260624', 46.62, 'Retoma', 1]] },
  'itub-separa': { b3: 'ITUB4', de: '20250210', ate: '20250317', t: 'ITUB4: linha de separação em 13/03/2025', m: [['20250312', 32.41, 'Baixa'], ['20250313', 33.33, 'Separa', 1], ['20250317', 35.45, '35,45', 1]] },
  'gap-barras': { tipo: 'barras', t: 'Gaps fechados em até 10 pregões', x: ['Gap de alta', 'Gap de baixa'], s: [['Ocorrências', [205, 176]], ['Fechados', [132, 113]]], un: 'casos', fonte: F },

  'bova-doji': { b3: 'BOVA11', de: '20260901', ate: '20261030', t: 'BOVA11: o doji de 30/09/2026 não avisou o lado', m: [['20260930', 181.89, 'Doji'], ['20261005', 207, '207,00', 1]] },
  'indec-barras': { tipo: 'barras', t: 'No pregão seguinte, qual ponta foi rompida (em %)', x: ['Doji', 'Pião', 'Dentro', 'Comum'], s: [['Máxima', [50.5, 54.8, 53.7, 48.5]], ['Mínima', [53.4, 46.8, 56.9, 46.6]]], un: '%', fonte: F },
  'forca-barras': { tipo: 'barras', t: 'Candle de força: máxima ou mínima superada no dia seguinte', x: ['Força de alta', 'Força de baixa'], s: [['A favor', [77.8, 65.8]], ['Contra', [6.2, 5.5]]], un: '%', fonte: F },

  'vale-suporte': { b3: 'VALE3', de: '20260706', ate: '20260930', t: 'VALE3: engolfo sobre um fundo anterior em 20/08/2026', m: [['20260721', 71.57, 'Fundo'], ['20260820', 71.25, 'Engolfo']], n: [[71.57, 'Fundo']] },
  'bova-falha': { b3: 'BOVA11', de: '20260316', ate: '20260619', t: 'BOVA11: martelo em 22/05/2026 sobre fundo, e o fundo cedeu', m: [['20260522', 171.68, 'Martelo']], n: [[171.59, 'Fundo']] },
  'conf-barras': { tipo: 'barras', t: 'Sinais de fundo somados: fechou mais alto 10 pregões depois', x: ['Nenhum', 'Um', 'Dois'], s: [['Acima', [48, 57.6, 70.6]]], un: '%', fonte: F + '; 98, 118 e 17 casos' },

  'est5-barras': { tipo: 'barras', t: 'Fundo: fechou mais alto 5 pregões depois', x: ['Martelo', 'Invert.', 'Engolfo', 'Harami', 'Pinça', 'Comum'], s: [['Acima', [31.3, 60, 51.4, 58.1, 56.1, 50.5]]], un: '%', fonte: F },
  'eng-anos': { tipo: 'barras', t: 'Engolfo de alta por ano: fechou mais alto em 10 pregões', x: ['2024', '2025', '2026'], s: [['Casos', [21, 23, 26]], ['Acima', [13, 15, 17]]], un: 'casos', fonte: F },

  'ggbr-plano': { b3: 'GGBR4', de: '20260727', ate: '20260915', t: 'GGBR4: entrada em 22,45, stop em 21,80, alvo em 23,75', m: [['20260825', 21.81, 'Entrada'], ['20260827', 24.14, 'Alvo', 1]], n: [[23.75, 'Alvo'], [22.45, 'Entrada'], [21.8, 'Stop']] },
  'petr-plano': { b3: 'PETR4', de: '20261019', ate: '20261113', t: 'PETR4: a operação do martelo estopada no dia seguinte', m: [['20261103', 51.21, 'Entrada', 1], ['20261104', 46.64, 'Stop']], n: [[50.71, 'Entrada'], [49.14, 'Stop']] },
};
