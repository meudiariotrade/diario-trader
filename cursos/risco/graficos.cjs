'use strict';
/* Gráficos do curso de Gestão de risco e psicologia. Números saem das contas e simulações de sim.cjs. */
const S = require('./sim.cjs');
const pct = (v, c = 1) => Math.round(v * 10 ** (c + 2)) / 10 ** c;
const barras = (t, x, s, o = {}) => ({ tipo: 'barras', t, x, s, ...o });
const linhas = (t, x, s, o = {}) => ({ tipo: 'linhas', t, x, s, ...o });
const ate = (n, passo = 1) => Array.from({ length: Math.floor(n / passo) + 1 }, (_, i) => String(i * passo));

const TICKERS = Object.keys(S.B3), G = Object.fromEntries(TICKERS.map((t) => [t, S.gaps(t)]));
const riscos = [0.01, 0.02, 0.05, 0.1];
const curvas = S.curvas({ riscos: [0.01, 0.05, 0.2], semente: 2 });
const stop = S.tiraStop(), mes = S.meses(), fila = S.fila({ semente: 45 });
/* 1.000 filas de 100 operações com 40% de acerto: a 50ª pior, a do meio e a 50ª melhor. */
const mil = (() => { const r = S.rng(3); return Array.from({ length: 1000 }, () => { let s = 0; return [0, ...Array.from({ length: 100 }, () => (s += r() < 0.4 ? 200 : -100))]; }).sort((a, b) => a[100] - b[100]); })();
const amostra = [mil[49], mil[499], mil[949]];
const FILA_REDUZ = 'GPPGPGPPGGPPPGPPPPPGPPPGPPPGGPGPGGPPGGPGPGGPGPGGPPGPGGPGPGPG';
const redutor = (() => { const fixa = [10000], reduz = [10000]; let a = 10000, b = 10000, topo = 10000, meia = false;
  for (const c of FILA_REDUZ) { const v = c === 'G' ? 300 : -200; a += v; fixa.push(a); if (topo - b >= 800) meia = true; else if (topo - b < 400) meia = false; b += meia ? v / 2 : v; topo = Math.max(topo, b); reduz.push(b); }
  return { fixa, reduz }; })();
const cent = (v) => Math.round(v * 100) / 100;
/* 4 contratos de WIN a 131.000 e mais n a 131.300: resultado em R$ em três preços de saída. */
const aumento = (n) => [131100, 131300, 131600].map((p) => Math.round(((p - 131000) * 4 + (p - 131300) * n) * 0.2));

module.exports = {
  'stop-pivo': { t: 'O stop fica onde a ideia da compra deixa de valer', p: [[0, 100], [10, 116], [18, 108], [27, 119], [33, 113], [40, 124], [47, 130]], m: [[18, 108, 'Fundo'], [33, 113, 'Novo fundo'], [36, 119.5, 'Compra', 1]], n: [[112.2, 'Stop'], [119, 'Topo']] },
  'vale-perdeu': { b3: 'VALE3', de: '20260817', ate: '20261030', t: 'VALE3: o fundo de 77,35 é perdido e a queda segue', m: [['20260901', 77.35, '77,35'], ['20260914', 75.4, 'Gap']], n: [[77.35, 'Fundo']] },
  'custo-tirar': barras('Com 5 contratos, sair longe do stop multiplica a perda', ['200', '400', '600', '1.000', '2.000'], [['Perda', [200, 400, 600, 1000, 2000]]], { un: 'R$, por pontos de perda' }),
  'contratos-stop': barras('Com R$ 200 de risco, stop mais largo pede menos contratos', ['100 pts', '150 pts', '200 pts', '300 pts', '400 pts', '600 pts'], [['Contratos', [10, 6, 5, 3, 2, 1]]], { un: 'contratos' }),
  'mao-fixa': barras('Mão fixa faz o risco variar. Mão calculada segura o risco', ['100 pts', '150 pts', '200 pts', '300 pts', '400 pts', '600 pts'], [['5 fixos', [100, 150, 200, 300, 400, 600]], ['Calculados', [200, 180, 200, 180, 160, 120]]], { un: 'R$' }),
  'acerto-minimo': linhas('Quanto maior o alvo em relação ao stop, menor o acerto exigido', ['0,5', '1', '1,5', '2', '2,5', '3'], [['Sem custo', [0.5, 1, 1.5, 2, 2.5, 3].map((r) => pct(1 / (1 + r)))], ['Custo de 10%', [0.5, 1, 1.5, 2, 2.5, 3].map((r) => pct(1.1 / (1 + r)))]], { un: '% de acerto' }),
  'custo-stop': barras('Stop curto deixa o custo pesado', ['50 pts', '100 pts', '150 pts', '200 pts', '300 pts', '500 pts'], [['Custo', [50, 100, 150, 200, 300, 500].map((p) => pct((0.5 + 5 * 0.2 * 1) / (p * 0.2)))]], { un: '% do risco' }),
  'expectativa-acerto': linhas('O mesmo acerto dá lucro ou prejuízo conforme o alvo', ['30%', '40%', '50%', '60%', '70%'], [['Alvo 1x', [0.3, 0.4, 0.5, 0.6, 0.7].map((a) => Math.round(100 * (a - (1 - a))))], ['Alvo 2x', [0.3, 0.4, 0.5, 0.6, 0.7].map((a) => Math.round(100 * (2 * a - (1 - a))))], ['Alvo 0,5x', [0.3, 0.4, 0.5, 0.6, 0.7].map((a) => Math.round(100 * (0.5 * a - (1 - a))))]], { un: 'R$ por operação', zero: 1 }),
  'tres-caminhos': linhas('Mesma vantagem, três caminhos bem diferentes', ate(100), [['Azarada', amostra[0]], ['Do meio', amostra[1]], ['Sortuda', amostra[2]]], { un: 'R$', zero: 1 }),
  'um-ganho': barras('Sem os 3 maiores ganhos, o mês vira prejuízo', ['Mês inteiro', 'Sem o maior', 'Sem os 2', 'Sem os 3'], [['Resultado', [500, 100, -200, -450]]], { un: 'R$', zero: 1 }),
  'sequencia-chance': barras('Em 100 operações, 4 a 10 perdas seguidas aparecem mais do que se imagina', ['4', '5', '6', '8', '10'], [['Acerto 40%', [4, 5, 6, 8, 10].map((k) => pct(S.chanceSequencia(100, k, 0.4)))], ['Acerto 50%', [4, 5, 6, 8, 10].map((k) => pct(S.chanceSequencia(100, k, 0.5)))], ['Acerto 60%', [4, 5, 6, 8, 10].map((k) => pct(S.chanceSequencia(100, k, 0.6)))]], { un: '% de chance' }),
  'queda-risco': barras('Risco alto por operação transforma vantagem em queda grande', ['1% cada', '2% cada', '5% cada', '10% cada'], [['Cair 30%', riscos.map((r) => pct(S.chanceQueda({ risco: r, queda: 0.3 })))], ['Cair 50%', riscos.map((r) => pct(S.chanceQueda({ risco: r, queda: 0.5 })))]], { un: '% de chance' }),
  'tres-riscos': linhas('Mesma fila de acertos, riscos de 1%, 5% e 20%', ate(100), [['1%', curvas.series[0].map(Math.round)], ['5%', curvas.series[1].map(Math.round)], ['20%', curvas.series[2].map(Math.round)]], { un: 'R$' }),
  'recuperacao': barras('Quanto maior a queda, mais desproporcional a volta', ['-5%', '-10%', '-20%', '-30%', '-40%', '-50%'], [['Para voltar', [5, 10, 20, 30, 40, 50].map((q) => pct(1 / (1 - q / 100) - 1))]], { un: '% de ganho' }),
  'reduz-mao': linhas('Reduzir a mão na queda encurta o buraco', ate(60), [['Mão fixa', redutor.fixa], ['Reduz', redutor.reduz]], { un: 'R$' }),
  'limites': barras('Os limites do plano em uma conta de R$ 10.000', ['Operação', 'Dia', 'Semana', 'Mês'], [['Perda máxima', [100, 250, 500, 1000]]], { un: 'R$' }),
  'correlacao': barras('ITUB4 anda junto do BOVA11. Pares de ações, bem menos', ['ITUB e BOVA', 'VALE e GGBR', 'VALE e BOVA', 'PETR e VALE'], [['Correlação', [['ITUB4', 'BOVA11'], ['VALE3', 'GGBR4'], ['VALE3', 'BOVA11'], ['PETR4', 'VALE3']].map(([a, b]) => Math.round(S.correlacao(a, b) * 100) / 100)]], { un: 'de -1 a 1', zero: 1, fonte: 'B3, fechamentos diários de 2024 a 18/12/2026, sem dias de bonificação, contas próprias' }),
  'gap-ativos': barras('O gap comum é pequeno. O pior é várias vezes maior', TICKERS, [['Em 90% até', TICKERS.map((t) => pct(G[t].p90, 2))], ['Em 99% até', TICKERS.map((t) => pct(G[t].p99, 2))], ['Pior queda', TICKERS.map((t) => pct(-G[t].pior.g, 2))]], { un: '% de gap', fonte: 'B3, abertura contra fechamento anterior, 2024 a 18/12/2026, sem dias de bonificação e sem ajuste de dividendo' }),
  'bova-gap': { b3: 'BOVA11', de: '20260914', ate: '20261030', t: 'BOVA11: gap de +7% e, três semanas depois, de -16%', m: [['20261005', 203.61, 'Abre 203,61', 1], ['20261026', 169, 'Abre 169,00']], n: [[199.89, 'Stop em 199,89']] },
  'entrada-tarde': { t: 'Entrar atrasado deixa o stop longe e o alvo perto', p: [[0, 104], [8, 100], [20, 108], [26, 105], [36, 122], [46, 112], [52, 116]], m: [[27, 107, 'Plano', 1], [35, 121, 'FOMO', 1]], n: [[104, 'Stop'], [123, 'Alvo']] },
  'fomo-conta': barras('No atraso, o risco cresce e o prêmio some', ['No plano', 'Atrasada'], [['Risco', [90, 510]], ['Retorno', [480, 60]]], { un: 'R$' }),
  'dobrar-mao': barras('Dobrar a mão multiplica a perda em quatro tentativas', ['1ª', '2ª', '3ª', '4ª'], [['Perda', [120, 240, 480, 960]], ['Acumulado', [120, 360, 840, 1800]]], { un: 'R$' }),
  'gap-eleicao': barras('26/10/2026: o mesmo evento derrubou uns e subiu outros', TICKERS, [['Gap', TICKERS.map((t) => { const v = S.pregoes(t), i = v.findIndex((x) => x[0] === '20261026'); return pct(v[i][1] / v[i - 1][4] - 1); })]], { un: '% de gap na abertura', zero: 1, fonte: 'B3, abertura de 26/10/2026 contra fechamento de 23/10/2026' }),
  'aumento-ganho': barras('Aumentar no ganho paga mais se andar e cobra se voltar', ['Sai 131.100', 'Sai 131.300', 'Sai 131.600'], [['Só 4', aumento(0)], ['4 mais 2', aumento(2)], ['4 mais 4', aumento(4)]], { un: 'R$', zero: 1 }),
  'relacao-viva': linhas('Perto do alvo, com o stop parado, sobra pouco a ganhar', ['131.000', '131.150', '131.300', '131.450', '131.550'], [['Stop parado', [131000, 131150, 131300, 131450, 131550].map((p) => cent((131600 - p) / (p - 130800)))], ['Stop 200 atrás', [131000, 131150, 131300, 131450, 131550].map((p) => cent((131600 - p) / 200))]], { un: 'vezes o risco restante' }),
  'bloco': barras('Três posições que perdem juntas aprofundam a queda', ['Cair 20%', 'Cair 30%'], [['Uma por vez', [0.2, 0.3].map((queda) => pct(S.quedaEmBloco({ juntas: 1, queda })))], ['Três juntas', [0.2, 0.3].map((queda) => pct(S.quedaEmBloco({ iguais: true, queda })))]], { un: '% de chance' }),
  'com-sem-stop': barras('Sem stop, quase some a perda pequena e surge a enorme', ['Ganha 2x', 'Zero a zero', 'Perde 1x', 'Perde 6x'], [['Com stop', ['2', '0', '-1', '-6'].map((k) => pct(stop.com.q[k]))], ['Sem stop', ['2', '0', '-1', '-6'].map((k) => pct(stop.sem.q[k]))]], { un: '% das vezes' }),
  'fila-stop': linhas('Sem stop pode parecer melhor por muito tempo', ate(120), [['Com stop', fila.com], ['Sem stop', fila.sem]], { un: 'R$', zero: 1 }),
  'mes-ruim': barras('Tirar o stop multiplica os meses desastrosos', ['Positivo', 'Perde 1 mil', 'Perde 2 mil', 'Queda 2 mil'], [['Com stop', ['positivo', 'perde1000', 'perde2000', 'queda2000'].map((k) => pct(mes.com[k]))], ['Sem stop', ['positivo', 'perde1000', 'perde2000', 'queda2000'].map((k) => pct(mes.sem[k]))]], { un: '% dos meses' }),
  'vale-voltou': { b3: 'VALE3', de: '20241226', ate: '20250509', t: 'VALE3: às vezes o preço volta, e isso ensina errado', m: [['20250113', 50.87, '50,87'], ['20250409', 48.77, '48,77'], ['20250411', 54.15, 'Voltou', 1]], n: [[50.87, 'Fundo']] },
  'reflexo': barras('A mesma aposta, escolhas opostas no ganho e na perda', ['No ganho', 'Na perda'], [['Valor certo', [80, 8]], ['Arriscar', [20, 92]]], { un: '% das pessoas', fonte: 'Kahneman e Tversky (1979), problemas com 95 respondentes' }),
  'disposicao': barras('Investidores vendem mais os ganhos do que as perdas', ['Ganhos', 'Perdas'], [['Realizados', [14.8, 9.8]]], { un: '% das chances', fonte: 'Odean (1998), 10 mil contas nos EUA, 1987 a 1993' }),
  'ancora': { t: 'O preço que você pagou não muda o que o mercado faz', p: [[0, 100], [10, 120], [16, 112], [24, 116], [36, 98], [42, 104], [52, 90]], m: [[11, 119, 'Comprou', 1], [42, 104, 'Espera voltar', 1]], n: [[119, 'Âncora'], [111, 'Stop era aqui']] },
  'por-entrada': barras('No diário de exemplo, a perda se concentra na 4ª entrada', ['1ª', '2ª', '3ª', '4ª ou mais'], [['Resultado', [620, 260, 40, -780]]], { un: 'R$ no mês', zero: 1 }),
  'com-desvio': linhas('No exemplo, três desvios apagam o mês', ate(20), [['Só no plano', [0, 180, 90, 270, 180, 360, 270, 180, 360, 270, 450, 360, 540, 450, 360, 540, 450, 630, 540, 720, 630]], ['Real', [0, 180, 90, 270, 180, 360, -240, -330, -150, -240, -60, -150, 30, -570, -660, -480, -570, -390, -900, -720, -810]]], { un: 'R$', zero: 1 }),
  'dia-pior': barras('Uma terceira perda igual estouraria o limite do dia', ['1ª perda', '2ª perda', '3ª perda'], [['Acumulado', [90, 180, 270]]], { un: 'R$', n: [[250, 'Limite']] }),
  'plano-queda': linhas('O plano define antes onde parar e revisar', ate(12), [['Conta', [9800, 9900, 10000, 9800, 9500, 9250, 9000, 9100, 9250, 9400, 9650, 9850, 10050]]], { un: 'R$', n: [[9500, 'Metade'], [9000, 'Para']] }),
};
