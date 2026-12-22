'use strict';
/* Gráficos do curso "Indicadores e evidência". Os números saem de estudo.cjs (B3 até 18/12/2026 ou sorteio com semente). */
const E = require('./estudo.cjs');
const r = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n + 0;
const F = E.faixas().total, N = [3, 5, 9, 14, 21, 28], P = E.periodos(N);
/* PETR4, 05/01 a 27/02/2026: o mesmo preço em três períodos */
const janela = E.AJ.PETR4.map((x, i) => [x[0], i]).filter(([d]) => d >= '20260105' && d <= '20260227');
const tres = [5, 14, 28].map((n) => ['RSI ' + n, janela.map(([, i]) => r(E.rsiDe('PETR4', n)[i], 1))]);
/* passeios aleatórios e o par real ou sorteado */
const ac = [7919 * 3, 7919 * 11].map((s) => E.passeio(s));
const g = E.fech('GGBR4').slice(-250), real = g.map((v) => r((100 * v) / g[0])), falso = E.passeio(7919 * 23, 250, 100, 0.018).map((v, _, a) => r((100 * v) / a[0]));
const aleat = E.aleatorios();
const cam = E.campeas(), U = E.universo(), R = E.realidade(U);
const rotulos = (n) => Array.from({ length: n }, (_, i) => String(i + 1));

module.exports = {
  'faixas-barras': { tipo: 'barras', t: 'RSI de 14 por ambiente: percentis 10, 50 e 90', x: ['Alta', 'Baixa', 'Sem tend.'], s: [['Perc. 10', [r(F.alta.p10, 1), r(F.baixa.p10, 1), r(F.resto.p10, 1)]], ['Mediana', [r(F.alta.med, 1), r(F.baixa.med, 1), r(F.resto.med, 1)]], ['Perc. 90', [r(F.alta.p90, 1), r(F.baixa.p90, 1), r(F.resto.p90, 1)]]], un: 'RSI', fonte: 'B3, seis ativos, até 18/12/2026' },
  'petr-alta': { b3: 'PETR4', de: '20260105', ate: '20260601', rsi: 1, t: 'PETR4 em alta: o RSI vive na parte de cima', m: [['20260130', 37.9, 'RSI 86', 1]] },
  'vale-baixa': { b3: 'VALE3', de: '20260810', ate: '20261218', rsi: 1, t: 'VALE3 em baixa: o RSI não passa de 55', m: [['20260910', 78.23, 'RSI 55', 1], ['20261022', 61.49, 'RSI 19']] },

  'entradas-ano': { tipo: 'barras', t: 'Entradas acima de 70 ou abaixo de 30 por ano, por ativo', x: N.map(String), s: [['Entradas', P.map((p) => r(p.porAno, 1))]], un: 'vezes', fonte: 'B3, seis ativos, contas próprias' },
  'petr-tres': { tipo: 'linhas', t: 'PETR4, 05/01 a 27/02/2026: três períodos, um preço', x: janela.map(([d]) => d.slice(6) + '/' + d.slice(4, 6)), s: tres, n: [[70, '70'], [30, '30']], un: 'RSI', fonte: 'B3, PETR4' },
  'vale-fundos': { b3: 'VALE3', de: '20240102', ate: '20261218', sem: 1, t: 'VALE3 semanal: fundos em intervalos desiguais', m: [['20240405', 59.71, 'fundo'], ['20240814', 56, 'fundo'], ['20250109', 51.23, 'fundo'], ['20250408', 49.2, 'fundo'], ['20260814', 71.3, 'fundo'], ['20261029', 60.05, 'fundo']] },

  'quatro-desenhos': { t: 'Divergência de baixa: o preço faz topo mais alto e o RSI, mais baixo', p: [[0, 104], [6, 99], [12, 103], [18, 100], [28, 118], [34, 108], [44, 120], [50, 112], [56, 115], [64, 102]], m: [[28, 118, 'Topo 1', 1], [44, 120, 'Topo 2', 1]], rsi: 1 },
  'petr-divalta': { b3: 'PETR4', de: '20250210', ate: '20250630', rsi: 1, t: 'PETR4: divergência de alta, visível só em maio', m: [['20250311', 33.91, '33,91'], ['20250505', 29.66, '29,66']] },
  'itub-divbaixa': { b3: 'ITUB4', de: '20251103', ate: '20260331', rsi: 1, t: 'ITUB4: topo mais alto com RSI mais baixo', m: [['20260129', 47.05, '47,05', 1], ['20260211', 49.67, '49,67', 1]] },
  'divs-barras': { tipo: 'barras', t: 'Variação média 10 pregões depois do sinal', x: ['Div alta', 'Div baixa', 'Rev alta', 'Rev baixa', 'Comum'], s: [['Média', (() => { const q = E.medeSinais(10); return [q.divAlta, q.divBaixa, q.revAlta, q.revBaixa, q.base].map((v) => r(v.media)); })()]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'rsi-precos': { tipo: 'barras', t: 'PETR4: fechamento que levaria o RSI a cada valor', x: ['RSI 30', 'RSI 50', 'RSI 70'], s: [['Preço', [30, 50, 70].map((v) => r(E.precoParaRsi(E.fech('PETR4'), v)))]], n: [[40.69, 'Hoje']], un: 'R$', fonte: 'B3, fechamento de 18/12/2026' },
  'bova-alvo': { b3: 'BOVA11', de: '20250801', ate: '20251128', rsi: 1, t: 'BOVA11: alvo da reversão em 148,97', m: [['20250821', 131.0, 'W'], ['20250919', 143.33, 'Y', 1], ['20251010', 137.3, 'X']], n: [[148.97, 'Alvo']] },
  'vale-alvo': { b3: 'VALE3', de: '20251201', ate: '20260331', rsi: 1, t: 'VALE3: o alvo de 100,50 não foi alcançado', m: [['20251212', 67.72, 'W'], ['20260219', 82.33, 'X']], n: [[100.5, 'Alvo']] },
  'alvo-controle': { tipo: 'barras', t: 'Alvo da reversão e a mesma distância num dia comum', x: ['20 pregões', '40 pregões'], s: [['Reversão', [32, 41]], ['Dia comum', [37, 52]]], un: '%', fonte: 'B3, 22 sinais nos seis ativos' },
  'confluencia-desenho': { t: 'Retrações de duas altas que caem perto uma da outra', p: [[0, 40], [14, 60], [20, 46], [32, 58], [44, 50.3], [56, 62]], m: [[44, 50.3, 'Zona']], n: [[50, '50% da 1ª'], [50.6, '61,8% da 2ª']] },
  'conf-barras': { tipo: 'barras', t: 'Toques em que o preço segurou', x: ['Zona', 'Nível solto', 'Sorteado'], s: [['Segurou', [40, 45, 48]]], un: '%', fonte: 'B3, seis ativos, 2024 a 18/12/2026' },

  'bruto-limpo': { tipo: 'barras', t: 'Antes e depois de retirar a tendência', x: ['RSI>50', 'RSI<30', 'Média 100', 'Comprado'], s: [['Bruto', Object.values(E.tabelaRegras()).map((v) => r(v.bruto, 1))], ['Sem tend.', Object.values(E.tabelaRegras()).map((v) => r(v.limpo, 1))]], un: '% ao ano', fonte: 'B3, seis ativos, contas próprias' },
  'bova-media': { b3: 'BOVA11', de: '20241001', ate: '20250630', mm: [100], t: 'BOVA11 e a média de 100 pregões' },

  'acaso-dois': { tipo: 'linhas', t: 'Dois preços inteiramente sorteados', x: rotulos(250), s: [['Semente 1', ac[0].map((v) => r(v))], ['Semente 2', ac[1].map((v) => r(v))]], un: 'R$', nota: 'Sorteio com semente fixa, não é um ativo real' },
  'acaso-contagem': { tipo: 'barras', t: 'O que aparece em 1.000 séries sorteadas', x: ['Andou 20%', 'RSI > 70', 'Divergiu'], s: [['Séries', [aleat.comTend, aleat.rsi70, aleat.comDiv]]], un: 'séries', nota: 'Sorteio com semente fixa' },
  'qual-real': { tipo: 'linhas', t: 'Qual destas é um ativo de verdade?', x: rotulos(250), s: [['A', real], ['B', falso]], un: 'início = 100', nota: 'Uma linha é real e outra é sorteio' },
  'ggbr-real': { b3: 'GGBR4', de: '20251222', ate: '20261218', t: 'GGBR4 nos últimos 250 pregões' },

  'itub-recuo': { b3: 'ITUB4', de: '20251201', ate: '20260227', rsi: 1, t: 'ITUB4: o melhor caso do recuo', m: [['20260113', 39.17, 'Sinal']] },
  'p-curva': { tipo: 'linhas', t: 'Quanto maior o t, menor o valor-p', x: ['0', '0,5', '1', '1,5', '2', '2,5', '3'], s: [['Valor-p', [0, 0.5, 1, 1.5, 2, 2.5, 3].map((t) => r(200 * (1 - E.phi(t)), 1))]], m: [[2, 31.7, 'p 0,32', 1], [4, 4.6, 'p 0,05', 1]], un: 'valor-p, em %' },
  'intervalo-recuo': { tipo: 'barras', t: 'Intervalo de 95% do recuo e o dia comum, em 10 pregões', x: ['Piso', 'Média', 'Teto', 'Comum'], s: [['Retorno', [-1.89, -0.4, 1.09, 0.43]]], un: '%', fonte: 'B3, 54 casos' },

  'campeas': { tipo: 'barras', t: 'Média mensal da campeã entre regras sem valor', x: cam.map((c) => String(c.n)), s: [['Campeã', cam.map((c) => r(c.media))]], un: '% ao mês', nota: 'Simulação com semente fixa, 24 meses' },
  'metades': { tipo: 'barras', t: 'A campeã de uma metade na outra', x: ['14, 45, 60', '30, 40, 70'], s: [['1ª metade', [12.53, -1.09]], ['2ª metade', [-7.74, 12.13]]], un: '% ao ano', fonte: 'B3, sem tendência' },
  'universo-n': { tipo: 'linhas', t: 'O melhor cresce com o número de regras testadas', x: ['1', '6', '36', '432'], s: [['Melhor', [4.8, 8.8, 10.7, 12.3]]], un: '% ao ano', zero: 1, fonte: 'B3, primeira metade, sorteio de lotes' },

  'perm-barras': { tipo: 'barras', t: 'Valor-p por permutação de três regras', x: ['Campeã', 'RSI<30', 'RSI>50'], s: [['Valor-p', [0.067, 0.102, 0.179]]], n: [[0.05, 'Corte']], un: 'valor-p', fonte: 'B3, 2.000 deslizamentos' },
  'boot-recuo': { tipo: 'barras', t: 'Recuo do RSI: intervalo por reamostragem', x: ['Piso', 'Média', 'Teto'], s: [['Retorno', [-1.9, -0.4, 1.08]]], un: '%', fonte: 'B3, 5.000 reamostragens' },
  'realidade': { tipo: 'barras', t: 'A campeã contra o que a sorte produz', x: ['Campeã', 'Sorte típica', 'Sorte 95%'], s: [['Ao ano', [r(R.obs), r(R.maxMed), r(R.q95max)]]], un: '% ao ano', fonte: 'B3, 432 regras, 1.000 sorteios' },

  'vizinhos-recuo': { tipo: 'barras', t: 'Todos os vizinhos do recuo ficaram negativos', x: ['14/45', '14/50', '14/55', '9/50', '21/50'], s: [['Média', [-0.1, -0.4, -1.04, -0.34, -0.73]]], un: '%', fonte: 'B3, 10 pregões' },
  'petr-recuo': { b3: 'PETR4', de: '20260901', ate: '20261211', rsi: 1, t: 'PETR4: o recuo que virou queda', m: [['20261026', 53.88, 'Sinal', 1], ['20261110', 44.95, '44,95']] },
  'ficha-dois': { tipo: 'barras', t: 'Compra abaixo de 30: vizinhos, em % ao ano sem tendência', x: ['Base', 'E25', 'E35', 'P9', 'P21', 'S60', 'S45'], s: [['Ao ano', [3.37, 3.93, 4.49, 2.27, 0.58, 2.12, 2.07]]], un: '% ao ano', fonte: 'B3, seis ativos' },
  'ggbr-recuo': { b3: 'GGBR4', de: '20260501', ate: '20260731', rsi: 1, t: 'GGBR4: sinal em 16/06 seguido de queda', m: [['20260616', 23.29, 'Sinal', 1]] },
};
