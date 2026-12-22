'use strict';
/* Gráficos do curso Derivativos e proteção. b3: pregões reais. Os demais são contas com taxas e prêmios hipotéticos. */
const br = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }), f = (i, du) => (1 + i) ** (du / 252);
const hip = 'Contas com números hipotéticos, para ensino';
const linhas = (t, x, s, un, extra = {}) => ({ tipo: 'linhas', t, x: x.map((v) => (typeof v === 'number' ? br(v) : v)), s, un, nota: hip, ...extra });
const barras = (t, x, s, un, extra = {}) => ({ tipo: 'barras', t, x, s, un, nota: hip, ...extra });
const receita = (S) => [200000 * S, 200000 * 5.6, 200000 * S + (S <= 5.8 ? (5.8 - S) * 200000 : (5.8 - S) * 400000)];
const D = [5, 5.6, 5.8, 6.2, 7], PX = [36, 38, 40, 42, 44, 46, 48], T = [21, 63, 126, 252], CV = [[126, 100], [105, 104], [84, 98], [63, 101], [42, 95], [21, 99], [0, 102]];
const MK = [0.1, 0.11, 0.12, 0.13, 0.14, 0.15], FX = [5, 5.25, 5.5, 5.8113, 6.2], M = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', '18/dez'];
module.exports = {
  'bova-out': { b3: 'BOVA11', de: '20260901', ate: '20261130', t: 'BOVA11: queda de 14,5% em um pregão de outubro de 2026', m: [['20261023', 201.69, '201,69', 1], ['20261026', 172.42, '172,42']] },
  'tarf-payoff': linhas('Receita da exportadora em reais: a estrutura vira contra acima de 5,80', D, ['Sem contrato', 'Termo simples', 'Com dobro'].map((n, i) => [n, D.map((S) => receita(S)[i])]), 'R$'),

  'termo-payoff': linhas('Termo de mil ações a 41,86: comprador e vendedor são espelho', PX, [['Comprado', PX.map((S) => (S - 41.86) * 1000)], ['Vendido', PX.map((S) => (41.86 - S) * 1000)]], 'R$', { zero: 1 }),
  'termo-prazo': linhas('Quanto o preço a termo fica acima do à vista', T.map((d) => d + ' du'), [['Ação, juro 12%', T.map((d) => (f(0.12, d) - 1) * 100)], ['Dólar, cupom 5%', T.map((d) => (f(0.12, d) / (1 + 0.05 * (d / 252)) - 1) * 100)]], '%', { zero: 1, nota: 'Contas hipotéticas; no dólar, dias corridos aproximados pela fração do ano' }),
  'petr-termo': { b3: 'PETR4', de: '20260701', ate: '20260929', t: 'PETR4: termo de 63 dias úteis contratado em 01/07/2026', m: [['20260701', 37.83, '37,83'], ['20260929', 49.1, '49,10', 1]], n: [[38.92, 'Termo']] },

  'bova-semana': { b3: 'BOVA11', de: '20261015', ate: '20261030', t: 'BOVA11: os preços usados no exemplo de ajuste', m: [['20261023', 201.69, 'Compra', 1], ['20261030', 165.4, '165,40']] },
  'ajuste-barras': barras('Ajuste de cada dia na compra hipotética de 1.000 cotas', ['26/10', '27/10', '28/10', '29/10', '30/10'], [['Ajuste', [-29270, 580, -4530, -1960, -1110]]], 'R$', { nota: 'Contrato hipotético ajustado pelo fechamento de BOVA11 na B3' }),
  converge: linhas('O preço balança e a base encolhe até zero', CV.map(([d]) => d + ' du'), [['À vista', CV.map((c) => c[1])], ['Futuro justo', CV.map(([d, S]) => S * f(0.12, d))]], 'pontos'),

  'curva-spot': linhas('A taxa a termo sobe mais depressa que a curva', ['0 a 126', '126 a 252', '252 a 504', '504 a 756'], [['Curva no fim do trecho', [11.5, 12, 12.6, 12.9]], ['Termo do trecho', [11.5, 12.5, 13.2, 13.5]]], '% ao ano'),
  'pu-prazo': barras('Alta de 1 ponto na curva: perda no PU por prazo', ['1 ano', '3 anos'], [['Perda', [790, 1814]]], 'R$ por unidade'),

  'swap-fim': barras('Liquidação do swap que recebe DI e paga 12%', ['DI 10%', 'DI 12%', 'DI 14%'], [['Liquidação', [-200000, 0, 200000]]], 'R$'),
  'swap-mtm': linhas('Valor do swap no meio do prazo conforme a taxa de mercado', MK.map((m) => br(m * 100) + '%'), [['Recebe DI, paga 12%', MK.map((m) => 10600000 - 11200000 / f(m, 126))]], 'R$', { zero: 1 }),

  'swapcambial-res': linhas('Dívida e swap somados dão sempre o mesmo custo', FX, [['Dívida em dólar', FX.map((S) => 1060000 * S)], ['Com o swap', FX.map(() => 6160000)]], 'R$'),
  'ipca-res': linhas('Swap IPCA contra 12% fixos: zera na inflação implícita', ['3%', '4%', '5,66%', '7%', '8%'], [['Liquidação', [0.03, 0.04, 1.12 / 1.06 - 1, 0.07, 0.08].map((i) => 10e6 * (1 + i) * 1.06 - 11.2e6)]], 'R$', { zero: 1 }),
  'bc-pernas': barras('1.000 contratos: quanto o mercado recebe pela variação do dólar', ['-2%', '-1%', '0%', '+1%', '+2%'], [['Mercado', [-5500000, -2750000, 0, 2750000, 5500000]]], 'R$', { nota: 'Dólar inicial de 5,50; sem cupom nem Selic' }),

  'paridade-linhas': linhas('Call comprada mais put vendida desenham um termo', PX, [['Call comprada', PX.map((S) => Math.max(0, S - 40) - 3.2)], ['Put vendida', PX.map((S) => 1.35 - Math.max(0, 40 - S))], ['Soma', PX.map((S) => S - 40 - 1.85)]], 'R$ por ação', { zero: 1 }),
  'premio-vol': linhas('O prêmio no dinheiro cresce junto com a volatilidade', ['20%', '30%', '40%'], [['Call de 63 du', [1.62, 2.43, 3.24]]], 'R$', { zero: 1 }),
  'vale-vol': { b3: 'VALE3', de: '20240102', ate: '20261218', sem: 1, t: 'VALE3 semanal, 2024 a 2026: períodos calmos e agitados', m: [['20250409', 48.77, '48,77'], ['20260212', 91.62, '91,62', 1]] },
  'vol-trimestre': barras('Volatilidade de VALE3 em blocos de 63 pregões', ['1º/24', '2º/24', '3º/24', '4º/24', '1º/25', '2º/25', '3º/25', '4º/25', '1º/26', '2º/26', '3º/26'], [['Ao ano', [22, 19.5, 25.8, 26.9, 26.3, 27.6, 18, 20.8, 31.8, 29.3, 25]]], '%', { nota: 'B3, VALE3; blocos seguidos a partir de 03/01/2024, não são trimestres exatos' }),

  'collar-payoff': linhas('Collar 37 e 45: piso e teto', [30, 34, 37, 41, 45, 50, 55], [['Só a ação', [30, 34, 37, 41, 45, 50, 55]], ['Com collar', [37, 37, 37, 41, 45, 45, 45]]], 'R$ por ação'),
  participante: linhas('Termo com participação contra termo a 5,70', [4.8, 5.5, 5.9, 6.2, 6.6], [['Participação de 50%', [5.5, 5.5, 5.7, 5.85, 6.05]], ['Termo a 5,70', [5.7, 5.7, 5.7, 5.7, 5.7]]], 'R$ por US$'),
  'petr-barreira': { b3: 'PETR4', de: '20260831', ate: '20261202', t: 'PETR4: tocou a barreira de 15% e terminou abaixo da partida', m: [['20260831', 45.02, 'Partida'], ['20261005', 56.75, 'Tocou', 1], ['20261202', 41.81, '41,81']], n: [[51.77, 'Barreira']] },
  'barreira-estat': barras('Tocar é bem mais comum que terminar além, em %', ['Alta de 15%', 'Queda de 15%'], [['Tocou', [29.7, 16]], ['Terminou além', [16.8, 6]]], '%', { nota: 'B3, seis ativos, 4.074 janelas sobrepostas de 63 pregões, 2024 a 18/12/2026' }),

  'balanco-res': linhas('Exposição de US$ 600 mil: ganho ou perda em reais', [5.2, 5.35, 5.5, 5.65, 5.8], [['Sem proteção', [180000, 90000, 0, -90000, -180000]], ['Com US$ 600 mil comprados', [0, 0, 0, 0, 0]]], 'R$', { zero: 1 }),
  'petr-hedge': { b3: 'PETR4', de: '20260102', ate: '20261218', sem: 1, t: 'PETR4 semanal em 2026: o item que se tentou proteger', m: [['20261023', 59.79, '59,79', 1]] },
  'hedge-meses': linhas('PETR4 protegida por venda de BOVA11, retorno de cada mês de 2026', M, [['PETR4', [22.52, 4.16, 23.75, 0.84, -14.43, -10, 14.87, 3.68, 9.11, 7.31, -20.64, -2.73]], ['Protegida', [13.44, 1.38, 24.09, 0.92, -9.28, -9.29, 12.36, 3.78, 5.33, 14.51, -25.18, 2.79]]], '%', { zero: 1, nota: 'B3, fechamentos; razão de 0,71 estimada com 2025; dezembro até o dia 18' }),

  'var-estouros': barras('Perdas além do VaR de 99% em 489 pregões', ['BOVA11', 'VALE3', 'PETR4'], [['Aconteceu', [9, 14, 12]], ['Esperado', [4.9, 4.9, 4.9]]], 'dias', { nota: 'B3, 2025 a 18/12/2026; volatilidade dos 252 pregões anteriores' }),
  'bova-var': { b3: 'BOVA11', de: '20260105', ate: '20261218', sem: 1, t: 'BOVA11 semanal em 2026: o salto que o ano anterior não mostrava', m: [['20261005', 207, '207', 1], ['20261030', 164.21, '164,21']] },
  'opcoes-exec': barras('Despesa anual do plano com cinco lotes', ['Ano 1', 'Ano 2', 'Ano 3', 'Ano 4', 'Ano 5'], [['Despesa', [18266.67, 10266.67, 6266.67, 3600, 1600]]], 'R$'),
};
