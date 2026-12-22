'use strict';
/* Gráficos do curso de Opções. Cotações reais: B3 (COTAHIST), fechamento de 21/12/2026, valores fixos.
 * Os demais são contas feitas aqui mesmo (modelo de Black-Scholes), com números de exemplo. */
const R = Math.log(1.1365);
const N = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), p = 0.3989422804014327 * Math.exp((-x * x) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - p : p; };
const bs = (S, K, T, s, tp) => { if (T <= 0) return Math.max(0, tp === 'C' ? S - K : K - S); const d1 = (Math.log(S / K) + (R + (s * s) / 2) * T) / (s * Math.sqrt(T)), d2 = d1 - s * Math.sqrt(T), df = Math.exp(-R * T); return tp === 'C' ? S * N(d1) - K * df * N(d2) : K * df * N(-d2) - S * N(-d1); };
const d1 = (S, K, T, s) => (Math.log(S / K) + (R + (s * s) / 2) * T) / (s * Math.sqrt(T));
const br = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const passo = (a, b, p) => { const o = []; for (let v = a; v <= b + 1e-9; v += p) o.push(Math.round(v * 100) / 100); return o; };
/* perna: [tipo C|P|A (ativo), strike ou preço de compra, prêmio, quantidade (negativa = vendida)] */
const res = (S, pernas) => pernas.reduce((t, [tp, K, p, q]) => t + q * (tp === 'A' ? S - K : (tp === 'C' ? Math.max(0, S - K) : Math.max(0, K - S)) - p), 0);
const curva = (t, x, series, extra = {}) => ({ tipo: 'linhas', t, x: x.map(br), s: series.map(([n, pernas]) => [n, x.map((S) => res(S, pernas))]), un: 'R$ por unid.', zero: 1, nota: 'Prêmios da B3 em 21/12/2026; resultado no vencimento calculado, sem custos', ...extra });
const BOVA = passo(153, 177, 1), B = passo(145, 185, 1);

module.exports = {
  'cadeia-petr': { tipo: 'linhas', t: 'Call barateia e put encarece quando o preço de exercício sobe', x: ['39,98', '40,98', '41,98', '42,98', '43,98'], s: [['Call', [2.27, 1.6, 1.07, 0.62, 0.37]], ['Put', [0.5, 0.84, 1.25, 1.85, 2.56]]], un: 'R$', fonte: 'B3, PETR4, último negócio em 21/12/2026, vencimento 15/01/2027' },
  'negocios-bova': { tipo: 'barras', t: 'A liquidez se concentra em poucos preços de exercício', x: ['158', '159', '160', '161', '162', '163', '164', '165'], s: [['Negócios na call', [20602, 192, 22213, 452, 1378, 1302, 1636, 2324]]], un: 'negócios', fonte: 'B3, calls de BOVA11 de 15/01/2027, pregão de 21/12/2026' },

  'payoff-call': curva('Call 165: o comprador perde pouco e o lançador ganha pouco', BOVA, [['Comprou call', [['C', 165, 3.78, 1]]], ['Vendeu call', [['C', 165, 3.77, -1]]]], { m: [[12, -3.78, 'Perde o prêmio']] }),
  'payoff-put': curva('Put 165: o ganho do comprador cresce quando o preço cai', BOVA, [['Comprou put', [['P', 165, 2.48, 1]]], ['Vendeu put', [['P', 165, 2.23, -1]]]], { m: [[12, -2.48, 'Perde o prêmio']] }),
  'call-ou-acao': { tipo: 'linhas', t: 'Com 100 unidades, a call limita a perda e começa atrás', x: passo(145, 185, 5).map(br), s: [['Comprou BOVA11', passo(145, 185, 5).map((S) => 100 * (S - 165))], ['Comprou a call', passo(145, 185, 5).map((S) => 100 * res(S, [['C', 165, 3.78, 1]]))]], un: 'R$', zero: 1, nota: 'Preços da B3 em 21/12/2026; resultado no vencimento calculado, sem custos' },

  'intrinseco-bova': { tipo: 'linhas', t: 'O valor no tempo é maior perto do preço atual', x: ['155', '160', '165', '170', '175'], s: [['Prêmio', [11.68, 7.6, 3.77, 1.57, 0.55]], ['Intrínseco', [10, 5, 0, 0, 0]]], un: 'R$', fonte: 'B3, calls de BOVA11 de 15/01/2027, último negócio em 21/12/2026' },
  'tempo-premio': { tipo: 'linhas', t: 'O prêmio de tempo derrete mais rápido no fim', x: passo(0, 60, 5).reverse().map(br), s: [['Call no dinheiro', passo(0, 60, 5).reverse().map((d) => bs(100, 100, d / 252, 0.3, 'C'))]], un: 'R$', zero: 1, nota: 'Conta do modelo; eixo em pregões até o fim' },
  'paridade-bova': { tipo: 'linhas', t: 'Call menos put segue de perto a conta da paridade', x: ['155', '160', '165', '170', '175'], s: [['Mercado', [11.32, 6.66, 1.46, -3.43, -8.52]], ['Paridade', [155, 160, 165, 170, 175].map((K) => 165 - K * Math.pow(1.1365, -15 / 252))]], un: 'C − P (R$)', zero: 1, fonte: 'B3, BOVA11 em 21/12/2026. Mercado: último negócio; paridade: conta com juros de 13,65% ao ano' },

  'hv-2026': { tipo: 'linhas', t: 'A volatilidade realizada muda muito de um mês para outro', x: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', '18/dez'], s: [['PETR4', [25.5, 22.7, 27.9, 39.1, 24.3, 23.8, 25.8, 33.7, 29.8, 49.9, 40.3, 34.1]], ['BOVA11', [19.4, 18.8, 28.4, 19.2, 18.1, 15.1, 21.4, 16.2, 16.6, 63.6, 28.5, 27]]], un: '% ao ano', zero: 1, fonte: 'B3, fechamentos diários; janela de 21 pregões até o fim de cada mês de 2026. Contas próprias' },
  'sorriso': { tipo: 'linhas', t: 'Cada preço de exercício tem a sua volatilidade implícita', x: ['155', '160', '165', '170', '175'], s: [['Puts', [21.6, 19.7, 18.1, 17, 17.4]], ['Calls', [23.7, 23.4, 19.4, 18.9, 19.2]], ['Corrigida', [21.8, 20.5, 18.6, 18.3, 18.9]]], un: '% ao ano', fonte: 'B3, BOVA11, vencimento 15/01/2027, pregão de 21/12/2026. Contas próprias' },
  'raiz-tempo': { tipo: 'linhas', t: 'O intervalo típico cresce com a raiz do tempo', x: passo(0, 252, 21).map(br), s: [['1 desvio (%)', passo(0, 252, 21).map((d) => 20 * Math.sqrt(d / 252))]], un: '%', zero: 1, m: [[12, 20, '1 ano', 1]], nota: 'Conta com volatilidade de 20% ao ano; eixo em pregões' },

  'bs-curva': { tipo: 'linhas', t: 'Antes do vencimento, o prêmio é uma curva acima do intrínseco', x: passo(80, 120, 5).map(br), s: [['60 pregões', passo(80, 120, 5).map((S) => bs(S, 100, 60 / 252, 0.3, 'C'))], ['10 pregões', passo(80, 120, 5).map((S) => bs(S, 100, 10 / 252, 0.3, 'C'))], ['Vencimento', passo(80, 120, 5).map((S) => Math.max(0, S - 100))]], un: 'R$', zero: 1 },
  'converge': { tipo: 'linhas', t: 'Com mais passos, a árvore chega perto de Black-Scholes', x: ['1', '2', '3', '4', '5', '10', '11', '50', '51'], s: [['Árvore', [1, 2, 3, 4, 5, 10, 11, 50, 51].map((n) => { const T = 0.25, dt = T / n, u = Math.exp(0.3 * Math.sqrt(dt)), d = 1 / u, p = (Math.exp(R * dt) - d) / (u - d); let v = []; for (let j = 0; j <= n; j++) v.push(Math.max(0, 100 * u ** j * d ** (n - j) - 100)); for (let i = n; i > 0; i--) v = v.slice(1).map((x, j) => Math.exp(-R * dt) * (p * x + (1 - p) * v[j])); return v[0]; })], ['Black-Scholes', Array(9).fill(bs(100, 100, 0.25, 0.3, 'C'))]], un: 'R$' },
  'caudas': { tipo: 'barras', t: 'Os dias mais violentos aparecem acima do que a curva normal prevê', x: ['acima de 2', 'acima de 3', 'acima de 4'], s: [['Aconteceu', [18, 4, 3]], ['Normal previa', [23.8, 1.4, 0.03]]], un: 'dias', fonte: 'B3, BOVA11, 522 retornos diários de 12/11/2024 a 18/12/2026, medidos em desvios-padrão da própria amostra' },

  'delta-preco': { tipo: 'linhas', t: 'O delta de 100 calls vai de perto de 0 a perto de 100 ações', x: passo(80, 120, 5).map(br), s: [['60 pregões', passo(80, 120, 5).map((S) => 100 * N(d1(S, 100, 60 / 252, 0.3)))], ['5 pregões', passo(80, 120, 5).map((S) => 100 * N(d1(S, 100, 5 / 252, 0.3)))]], un: 'delta em 100 opções', zero: 1 },
  'gamma-preco': { tipo: 'linhas', t: 'Perto do vencimento, o gamma se concentra no preço de exercício', x: passo(80, 120, 5).map(br), s: [['60 pregões', 60], ['5 pregões', 5]].map(([n, d]) => [n, passo(80, 120, 5).map((S) => { const T = d / 252, a = d1(S, 100, T, 0.3); return 100 * Math.exp((-a * a) / 2) / Math.sqrt(2 * Math.PI) / (S * 0.3 * Math.sqrt(T)); })]), un: 'gamma em 100 opções', zero: 1 },
  'theta-dias': { tipo: 'barras', t: 'A perda diária por tempo cresce perto do fim', x: ['60', '40', '20', '10', '5', '2'], s: [['Perda por pregão', [60, 40, 20, 10, 5, 2].map((d) => bs(100, 100, d / 252, 0.3, 'C') - bs(100, 100, (d - 1) / 252, 0.3, 'C'))]], un: 'R$ no dia', zero: 1 },

  'coberta-petr': curva('Venda coberta: o ganho para no strike e a queda continua', passo(36.98, 47.98, 1), [['Só a ação', [['A', 41.57, 0, 1]]], ['Coberta', [['A', 41.57, 0, 1], ['C', 43.98, 0.37, -1]]]], { m: [[7, 2.78, 'Teto', 1]] }),
  'put-caixa': curva('Venda de put: ganho fixo em cima, queda inteira embaixo', passo(46.39, 60.39, 1), [['Vendeu put', [['P', 53.39, 0.52, -1]]], ['Comprou ação', [['A', 55.75, 0, 1]]]]),

  'trava-alta': curva('Trava de alta 165/170: perda e ganho têm teto', BOVA, [['Trava de alta', [['C', 165, 3.78, 1], ['C', 170, 1.57, -1]]], ['Só a call', [['C', 165, 3.78, 1]]]]),
  'tres-travas': curva('Quanto mais longe a trava, maior o ganho e mais alta exigida', BOVA, [['160/165', [['C', 160, 7.65, 1], ['C', 165, 3.77, -1]]], ['165/170', [['C', 165, 3.78, 1], ['C', 170, 1.57, -1]]], ['170/175', [['C', 170, 1.59, 1], ['C', 175, 0.48, -1]]]]),
  'trava-baixa': curva('Trava de baixa com puts 165/160', BOVA, [['Trava de baixa', [['P', 165, 2.48, 1], ['P', 160, 0.94, -1]]]]),
  'trava-credito': curva('Trava de crédito: recebe pouco e arrisca mais', B, [['Puts 160/155', [['P', 160, 0.94, -1], ['P', 155, 0.38, 1]]], ['Calls 170/175', [['C', 170, 1.57, -1], ['C', 175, 0.6, 1]]]]),

  'straddle': curva('Straddle e strangle só ganham com movimento grande', B, [['Straddle 165', [['C', 165, 3.78, 1], ['P', 165, 2.48, 1]]], ['Strangle', [['C', 170, 1.59, 1], ['P', 160, 0.97, 1]]]]),
  'borboleta': curva('Borboleta e condor ganham quando o preço fica no miolo', passo(150, 180, 1), [['Borboleta', [['C', 160, 7.65, 1], ['C', 165, 3.77, -2], ['C', 170, 1.59, 1]]], ['Condor', [['P', 155, 0.38, 1], ['P', 160, 0.94, -1], ['C', 170, 1.57, -1], ['C', 175, 0.6, 1]]]]),
  'boi-vaca': curva('Boi e vaca: um é o espelho do outro, e a vaca não tem fundo', passo(155, 185, 1), [['Boi', [['C', 165, 3.77, -1], ['C', 170, 1.59, 2]]], ['Vaca', [['C', 165, 3.78, 1], ['C', 170, 1.57, -2]]]]),
  'calendario': { tipo: 'linhas', t: 'Calendário: o lucro depende do preço e da volatilidade', x: passo(155, 185, 5).map(br), s: [['Vol. 19,5%', 0.195], ['Vol. 15%', 0.15]].map(([n, s]) => [n, passo(155, 185, 5).map((S) => bs(S, 170, 23 / 252, s, 'C') - Math.max(0, S - 170) - 2.81)]), un: 'R$ por unid.', zero: 1, nota: 'Prêmios da B3 em 21/12/2026; valor em 15/01/2027 estimado pelo modelo' },

  'put-protetora': curva('A put coloca um piso na posição', passo(35.98, 47.98, 1), [['Só a ação', [['A', 41.57, 0, 1]]], ['Com put', [['A', 41.57, 0, 1], ['P', 39.98, 0.54, 1]]]]),
  'colar': curva('Colar: piso e teto ao mesmo tempo', passo(35.98, 47.98, 1), [['Colar', [['A', 41.57, 0, 1], ['P', 39.98, 0.54, 1], ['C', 43.98, 0.37, -1]]], ['Só a ação', [['A', 41.57, 0, 1]]]]),
  'hedge-bova': { tipo: 'barras', t: 'Carteira de R$ 49.500 com e sem 300 puts de BOVA11', x: ['−15%', '−10%', '−5%', '0%', '+5%'], s: [['Sem proteção', [-7425, -4950, -2475, 0, 2475]], ['Com puts 160', [-1791, -1791, -1791, -291, 2184]]], un: 'R$', nota: 'Prêmio da B3 em 21/12/2026; carteira de exemplo', zero: 1 },

  'gamma-fim': { tipo: 'linhas', t: 'A dois pregões do fim, R$ 1 no ativo muda tudo', x: passo(161, 169, 1).map(br), s: [['2 pregões', passo(161, 169, 1).map((S) => bs(S, 165, 2 / 252, 0.17, 'C'))], ['15 pregões', passo(161, 169, 1).map((S) => bs(S, 165, 15 / 252, 0.19, 'C'))], ['Vencimento', passo(161, 169, 1).map((S) => Math.max(0, S - 165))]], un: 'R$', zero: 1 },
  'rolagem': curva('Rolar para cima e para frente muda o teto', passo(155, 185, 5), [['Call 165', [['A', 165, 0, 1], ['C', 165, 3.77, -1]]], ['Depois de rolar', [['A', 165, 0, 1], ['C', 170, 3.77 - 6 + 3.6, -1]]]], { nota: 'Números do exemplo, não são dados reais' }),
  'rolar-ou-entregar': { tipo: 'linhas', t: 'Rolar só vence se o preço terminar perto do novo teto ou acima', x: passo(155, 180, 5).map(br), s: [['Rolou', passo(155, 180, 5).map((S) => Math.min(S, 170) - 165 + 1.37)], ['Entregou', passo(155, 180, 5).map(() => 3.77 + 165 * (Math.pow(1.1365, 23 / 252) - 1))]], un: 'R$ por unid.', zero: 1 },

  'perdas-seguidas': { tipo: 'linhas', t: 'Arriscar 1% por operação aguenta uma sequência ruim', x: ['0', '2', '4', '6', '8', '10'], s: [['1% por vez', 0.01], ['5% por vez', 0.05], ['20% por vez', 0.2]].map(([n, f]) => [n, [0, 2, 4, 6, 8, 10].map((k) => 10000 * (1 - f) ** k)]), un: 'R$', zero: 1 },
  'custo-premio': { tipo: 'barras', t: 'A distância entre compra e venda pesa mais no prêmio pequeno', x: ['165', '170', '175', '180'], s: [['Perda na ida e volta', [0.01 / 3.78, 0.02 / 1.59, 0.12 / 0.6, 0.04 / 0.2].map((v) => v * 100)]], un: '% do prêmio', fonte: 'B3, ofertas de fechamento das calls de BOVA11 de 15/01/2027 em 21/12/2026' },
};
