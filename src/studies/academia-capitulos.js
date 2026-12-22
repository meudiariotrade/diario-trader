/* v1667: capítulos completos da Academia de Mercado (formato de faculdade). Conteúdo estático, offline, sem rede. */
;(function(w,factory){
 const api=factory(w);if(typeof module==='object'&&module.exports)module.exports=api;else w.DiarioAcademiaCapitulos=api;
})(typeof window==='undefined'?globalThis:window,function(w){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const REFS={
  tharp:'Van K. Tharp. Trade Your Way to Financial Freedom (Super Trader). McGraw-Hill.',
  vince:'Ralph Vince. The Mathematics of Money Management. Wiley.',
  elder:'Alexander Elder. Trading for a Living (Como se transformar em um operador e investidor de sucesso). Wiley.',
  kelly:'J. L. Kelly Jr. A New Interpretation of Information Rate. Bell System Technical Journal, 1956.',
  wilder:'J. Welles Wilder. New Concepts in Technical Trading Systems. Trend Research.',
  b3:'B3. Especificações dos contratos de Mini Índice (WIN) e Mini Dólar (WDO). b3.com.br.'
 };
 // Cada capítulo: objetivos, pré-requisitos, seções (texto, fórmula, tabela), exemplos resolvidos, exercícios com gabarito, resumo e bibliografia.
 const capitulos={
 'risco-stop':{
  horas:'2 h',
  objetivos:['Explicar o que é o stop e por que ele define o risco antes da entrada','Calcular o risco de uma operação em dinheiro, em ações e em contratos futuros','Comparar stop técnico, stop por volatilidade, stop por tempo e stop financeiro','Reconhecer os limites do stop: gap, leilão e escorregamento'],
  prereq:'Ordens e slippage (Mercado financeiro) e Topos, fundos e pivôs (Análise técnica).',
  secoes:[
   {t:'1. O que o stop realmente é',p:[
    'O stop é o ponto em que a ideia da operação deixa de valer. Ele não existe para limitar dinheiro de forma arbitrária: ele marca o preço a partir do qual o cenário que justificou a entrada foi desmentido pelo mercado. Por isso o stop é definido antes da entrada, junto com o motivo da operação.',
    'Na prática, o stop aparece de duas formas. A primeira é a referência mental ou anotada no plano. A segunda é a ordem stop enviada à corretora, que fica parada no livro até o preço de disparo ser atingido e então vira uma ordem a mercado ou limitada. A ordem enviada protege contra distração, queda de internet e hesitação; a referência mental depende de disciplina.',
    'O conceito central é simples: sem stop, o risco de uma operação é indefinido. Com stop, o risco passa a ser um número que você conhece antes de clicar, e é esse número que permite dimensionar a posição, comparar operações e medir resultados em vezes o risco.'
   ]},
   {t:'2. Como calcular o risco de uma operação',p:[
    'O risco bruto é a distância entre a entrada e o stop, multiplicada pela quantidade e, nos derivativos, pelo multiplicador do contrato. A esse valor se somam os custos de ida e volta (corretagem, emolumentos e taxas), que devem ser conferidos na tabela da sua corretora e da B3.'
   ],formula:'Risco = |Entrada − Stop| × Quantidade × Multiplicador + Custos',
    tabela:{cab:['Ativo','Unidade de preço','Valor por unidade'],linhas:[['Ação à vista (ex.: PETR4)','R$ 0,01 por ação','R$ 0,01 × quantidade'],['Mini Índice (WIN)','1 ponto','R$ 0,20 por contrato'],['Mini Dólar (WDO)','1 ponto','R$ 10,00 por contrato']]}},
   {t:'3. Os quatro tipos de stop',p:[
    'Stop técnico: fica além de um ponto que, se rompido, invalida a leitura do gráfico. Numa compra a favor da tendência, costuma ficar abaixo do último fundo relevante. É o mais coerente com a ideia da operação, porque nasce da estrutura do preço.',
    'Stop por volatilidade: usa a oscilação normal do ativo para não ser acionado por ruído. O indicador mais usado é o ATR (Average True Range, de Wilder), que mede a amplitude média dos candles. Um stop a 1,5 ou 2 ATR da entrada tende a ficar fora do vai e vem comum do preço.',
    'Stop por tempo: encerra a operação se o movimento esperado não acontecer dentro de um prazo. Uma compra de rompimento que fica dez candles parada na região de entrada já perdeu parte do motivo de existir.',
    'Stop financeiro: definido só pelo valor que se aceita perder, sem relação com o gráfico. É o tipo mais fraco, porque coloca o ponto de saída num lugar que o mercado não respeita. O valor máximo aceitável deve controlar a quantidade, não o lugar do stop. Essa inversão é a lição mais importante do capítulo.'
   ]},
   {t:'4. Os limites do stop',p:[
    'Uma ordem stop não garante o preço de saída. Quando o mercado abre em gap, a ordem é executada no primeiro preço disponível, que pode estar bem além do stop. Na B3, notícias fora do pregão e o leilão de abertura são as causas mais comuns. Em ativos com pouco volume, o escorregamento (slippage) também amplia a perda.',
    'Por isso o risco calculado é uma estimativa, não um teto absoluto. Quem opera com alavancagem, como em futuros, precisa considerar que uma perda acima do stop é possível e, em casos extremos, maior que a margem depositada.'
   ]}
  ],
  resolvidos:[
   {e:'Compra hipotética de 300 ações a R$ 38,50 com stop técnico em R$ 37,60, abaixo do último fundo. Custos estimados de R$ 6,00 ida e volta. Qual o risco?',passos:['Distância: 38,50 − 37,60 = 0,90 por ação.','Risco bruto: 0,90 × 300 = R$ 270,00.','Somando custos: 270,00 + 6,00 = R$ 276,00.'],r:'Risco total estimado de R$ 276,00.'},
   {e:'No WIN, o ATR de 14 períodos no gráfico de 5 minutos está em 180 pontos. Você usa stop de 1,5 ATR e opera 2 contratos. Qual o risco bruto?',passos:['Stop: 1,5 × 180 = 270 pontos.','Por contrato: 270 × R$ 0,20 = R$ 54,00.','Dois contratos: 54,00 × 2 = R$ 108,00.'],r:'Risco bruto de R$ 108,00, antes de custos.'},
   {e:'Venda de 1 WDO em 5.420,0 com stop em 5.432,5. Qual o risco bruto?',passos:['Distância: 5.432,5 − 5.420,0 = 12,5 pontos.','Valor: 12,5 × R$ 10,00 = R$ 125,00.'],r:'Risco bruto de R$ 125,00 por contrato.'}
  ],
  exercicios:[
   {q:'Por que o stop financeiro é considerado o tipo mais fraco?',r:'Porque define o ponto de saída pelo valor aceito, e não pela estrutura do preço. O valor aceito deve controlar a quantidade, enquanto o lugar do stop vem do gráfico.'},
   {q:'Compra de 500 ações a R$ 12,40 com stop em R$ 12,05. Qual o risco bruto?',r:'0,35 × 500 = R$ 175,00.'},
   {q:'Uma ordem stop em R$ 37,60 garante que a perda máxima será a calculada?',r:'Não. Gap, leilão e escorregamento podem executar a ordem abaixo do preço de disparo.'},
   {q:'No WIN, stop de 300 pontos com 3 contratos. Qual o risco bruto?',r:'300 × 0,20 × 3 = R$ 180,00.'}
  ],
  resumo:['O stop marca onde a ideia da operação deixa de valer e é definido antes da entrada.','Risco = distância até o stop × quantidade × multiplicador + custos.','O lugar do stop vem do gráfico; o valor aceito controla a quantidade.','Gap, leilão e escorregamento podem levar a perda além do stop.'],
  refs:['tharp','elder','wilder','b3']
 },
 'risco-retorno':{
  horas:'1 h 30',
  objetivos:['Calcular a relação entre ganho potencial e risco de uma operação','Encontrar a taxa de acerto mínima para empatar','Entender por que uma relação alta não basta sozinha','Escolher alvos ligados à estrutura do gráfico'],
  prereq:'Stop e risco por operação.',
  secoes:[
   {t:'1. A relação entre ganho e risco',p:[
    'A relação compara quanto a operação pode ganhar até o alvo com quanto ela pode perder até o stop. Se você arrisca R$ 100 para buscar R$ 300, a operação busca 3 vezes o risco. Medir tudo em vezes o risco permite comparar operações de tamanhos e ativos diferentes na mesma régua.'
   ],formula:'Relação = |Alvo − Entrada| ÷ |Entrada − Stop|'},
   {t:'2. A taxa de acerto que empata',p:[
    'Toda relação tem uma taxa de acerto mínima abaixo da qual a estratégia perde dinheiro. Com relação b, você empata quando acerta uma fração 1 ÷ (1 + b) das operações, antes dos custos. Buscar 1 vez o risco exige acertar mais de 50%; buscar 3 vezes o risco exige mais de 25%.'
   ],formula:'Acerto mínimo = 1 ÷ (1 + b)',
    tabela:{cab:['Relação buscada','Acerto mínimo para empatar'],linhas:[['1 vez o risco','50,0%'],['1,5 vez o risco','40,0%'],['2 vezes o risco','33,3%'],['3 vezes o risco','25,0%'],['5 vezes o risco','16,7%']]}},
   {t:'3. Por que a relação alta engana',p:[
    'Uma relação de 5 vezes o risco parece ótima no papel, mas alvos distantes são atingidos com menos frequência. Se o alvo fica além de uma resistência forte ou além do movimento típico do ativo no prazo da operação, a taxa de acerto real cai e pode ficar abaixo do mínimo.',
    'O inverso também vale: estratégias de alvo curto, como scalping, podem ser lucrativas com relação abaixo de 1, desde que acertem muito. O que importa é a combinação de relação e acerto, que o próximo capítulo transforma num único número: a expectativa.'
   ]},
   {t:'4. Onde colocar o alvo',p:[
    'O alvo deve nascer do gráfico, como o stop. Referências comuns são a próxima resistência (numa compra), a projeção de Fibonacci do impulso anterior e a amplitude média do ativo no prazo da operação. Saídas parciais, como vender metade no primeiro alvo e deixar o resto correr com stop móvel, mudam a relação média e precisam ser registradas no diário para a conta ficar honesta.'
   ]},
   {t:'5. Saídas parciais e stop móvel na conta',p:[
    'Quando a saída é dividida, a relação efetiva é a média ponderada das partes. Se metade da posição sai em 1,5 vez o risco e a outra metade em 4 vezes, a operação inteira rendeu 2,75 vezes o risco. Se a segunda metade volta e sai no preço de entrada, a operação rendeu 0,75 vez. O diário precisa registrar o resultado final da operação, não o da melhor parte.',
    'O stop móvel muda a distribuição dos resultados: corta parte das perdas cheias (as operações que andaram a favor e voltaram passam a empatar), mas também encerra mais cedo algumas que iriam até o alvo. Só o registro de dezenas de operações mostra se a troca compensa para a sua estratégia.',
    'Levar o stop para o preço de entrada cedo demais é um erro comum: o preço costuma voltar para testar a região de entrada, e a operação sai empatada antes do movimento acontecer.'
   ],formula:'Relação efetiva = Σ (fração da posição × resultado da parte)'},
   {t:'6. Como aplicar no seu diário',p:[
    'Para cada operação, anote entrada, stop inicial, alvo planejado e saída real. A relação planejada (alvo ÷ risco) mostra a qualidade do plano; a relação realizada (resultado ÷ risco) mostra a execução. Uma diferença grande e constante entre as duas indica saída antecipada por medo ou alvo mal posicionado, e é um dos sinais mais úteis que o diário oferece.'
   ]}
  ],
  resolvidos:[
   {e:'Compra hipotética em R$ 24,00, stop em R$ 23,40 e alvo na resistência de R$ 25,80. Qual a relação e o acerto mínimo?',passos:['Ganho potencial: 25,80 − 24,00 = 1,80.','Risco: 24,00 − 23,40 = 0,60.','Relação: 1,80 ÷ 0,60 = 3 vezes o risco.','Acerto mínimo: 1 ÷ (1 + 3) = 25%.'],r:'Busca 3 vezes o risco e empata acertando 25%, antes dos custos.'},
   {e:'No WIN, stop de 250 pontos e alvo de 375 pontos. Você acerta 38% das vezes. A estratégia empata?',passos:['Relação: 375 ÷ 250 = 1,5.','Acerto mínimo: 1 ÷ 2,5 = 40%.','38% fica abaixo de 40%.'],r:'Não empata: perde dinheiro mesmo antes dos custos.'}
  ],
  exercicios:[
   {q:'Qual o acerto mínimo para uma estratégia que busca 2 vezes o risco?',r:'1 ÷ 3 = 33,3%.'},
   {q:'Uma relação de 4 vezes o risco garante lucro?',r:'Não. Depende da taxa de acerto real, que costuma cair quando o alvo fica distante.'},
   {q:'Entrada 50,00, stop 49,00, alvo 52,50. Qual a relação?',r:'2,50 ÷ 1,00 = 2,5 vezes o risco.'}
  ],
  resumo:['Medir em vezes o risco coloca operações diferentes na mesma régua.','Acerto mínimo para empatar = 1 ÷ (1 + relação).','Alvos distantes reduzem a taxa de acerto.','O alvo nasce da estrutura do gráfico, como o stop.'],
  refs:['tharp','elder']
 },
 'risco-expectativa':{
  horas:'2 h',
  objetivos:['Calcular a expectativa matemática de uma estratégia','Ler a expectativa em vezes o risco e em dinheiro','Saber quantas operações uma amostra precisa ter','Incluir custos no cálculo'],
  prereq:'Relação risco-retorno.',
  secoes:[
   {t:'1. A expectativa em uma fórmula',p:[
    'Expectativa é o resultado médio esperado por operação, considerando quanto se ganha, quanto se perde e com que frequência. Se ela é positiva, a estratégia tende a ganhar dinheiro ao longo de muitas operações; se é negativa, nenhuma gestão de risco a torna lucrativa.'
   ],formula:'Expectativa = (Acerto × Ganho médio) − (Erro × Perda média) − Custo médio'},
   {t:'2. Medindo em vezes o risco',p:[
    'Van Tharp popularizou a ideia de expressar cada resultado como múltiplo do risco inicial. Uma operação que arriscou R$ 100 e ganhou R$ 250 rendeu 2,5 vezes o risco; uma que perdeu R$ 100 rendeu −1 vez. A média desses múltiplos é a expectativa por real arriscado. Uma expectativa de 0,4 significa que, em média, cada R$ 100 arriscados devolvem R$ 40 de lucro.',
    'Essa medida tem uma vantagem prática: ela não muda quando o capital cresce ou o tamanho da posição varia, o que permite comparar meses diferentes e estratégias diferentes.'
   ]},
   {t:'3. O tamanho da amostra',p:[
    'Expectativa calculada com 10 operações é quase só ruído. Com 30 operações a estimativa começa a ser útil, e com 100 ou mais ela fica confiável para decisões. Uma sequência de cinco ganhos seguidos não prova que a estratégia funciona, assim como cinco perdas seguidas não provam que ela parou de funcionar.',
    'Um teste simples é dividir a amostra ao meio e calcular a expectativa das duas metades. Se uma é muito positiva e a outra negativa, o resultado ainda não é estável.'
   ]},
   {t:'4. Custos mudam o jogo',p:[
    'Em day trade, corretagem, emolumentos e escorregamento são pagos em todas as operações, ganhadoras ou perdedoras. Uma estratégia com expectativa bruta de 0,1 vez o risco e custo médio de 0,12 vez o risco é perdedora. Quanto mais curto o prazo e mais operações por dia, maior o peso dos custos.'
   ]},
   {t:'5. Do diário para a expectativa, passo a passo',p:[
    'Passo 1: para cada operação fechada, divida o resultado em dinheiro pelo risco inicial planejado. Passo 2: separe os resultados positivos e negativos e calcule a média de cada grupo. Passo 3: conte a fração de acertos. Passo 4: aplique a fórmula. Passo 5: repita por setup, por horário e por dia da semana, porque a média geral costuma esconder um setup lucrativo misturado com outro perdedor.',
    'Se uma operação foi feita sem stop definido, ela não tem risco inicial e não entra na conta em vezes o risco. Esse é mais um motivo para nunca operar sem stop: a operação deixa de ser mensurável.'
   ]},
   {t:'6. Qualidade da estratégia: média e dispersão',p:[
    'Duas estratégias com a mesma expectativa podem ser muito diferentes de operar. Uma ganha 0,3 vez o risco por operação com resultados parecidos entre si; a outra ganha os mesmos 0,3 alternando perdas e ganhos enormes. A primeira é mais fácil de seguir e permite risco maior por operação. Van Tharp mede isso com o SQN (System Quality Number), que divide a expectativa pelo desvio padrão dos resultados e multiplica pela raiz do número de operações (limitado a 100).'
   ],formula:'SQN = (Expectativa ÷ Desvio padrão) × √N',
    tabela:{cab:['SQN','Leitura de Tharp'],linhas:[['1,6 a 1,9','Fraca, mas operável'],['2,0 a 2,4','Média'],['2,5 a 2,9','Boa'],['3,0 a 5,0','Excelente'],['acima de 5','Rara; desconfie da amostra']]}}
  ],
  resolvidos:[
   {e:'Em 50 operações registradas: 20 ganhos com média de 2,2 vezes o risco e 30 perdas com média de 1 vez o risco. Custo médio de 0,05 vez o risco. Qual a expectativa?',passos:['Acerto: 20 ÷ 50 = 40%. Erro: 60%.','Parte ganhadora: 0,40 × 2,2 = 0,88.','Parte perdedora: 0,60 × 1 = 0,60.','Bruto: 0,88 − 0,60 = 0,28. Líquido: 0,28 − 0,05 = 0,23.'],r:'Expectativa de 0,23 vez o risco por operação: R$ 23 por R$ 100 arriscados.'},
   {e:'Com a expectativa acima, risco de R$ 80 por operação e 60 operações por mês, qual o resultado esperado no mês?',passos:['Por operação: 0,23 × 80 = R$ 18,40.','No mês: 18,40 × 60 = R$ 1.104,00.'],r:'Cerca de R$ 1.104,00, com variação grande em torno desse valor.'}
  ],
  exercicios:[
   {q:'Acerto 55%, ganho médio 1 vez o risco, perda média 1 vez o risco, sem custos. Qual a expectativa?',r:'0,55 × 1 − 0,45 × 1 = 0,10 vez o risco.'},
   {q:'A mesma estratégia com custo de 0,12 vez o risco ainda é lucrativa?',r:'Não: 0,10 − 0,12 = −0,02.'},
   {q:'Por que 10 operações não bastam para medir a expectativa?',r:'Porque a amostra é pequena e o resultado é dominado pelo acaso.'}
  ],
  resumo:['Expectativa = acerto × ganho médio − erro × perda média − custos.','Medir em vezes o risco permite comparar períodos e estratégias.','Use pelo menos 30 operações; 100 dá mais segurança.','Custos pesam mais quanto mais curto o prazo.'],
  refs:['tharp','vince']
 },
 'risco-tamanho':{
  horas:'2 h 30',
  objetivos:['Calcular a quantidade a partir do risco aceito por operação','Aplicar o modelo de risco fixo por operação em ações e futuros','Entender o critério de Kelly e por que se usa só uma fração dele','Considerar margem, liquidez e arredondamento'],
  prereq:'Stop e risco por operação; Expectativa matemática.',
  secoes:[
   {t:'1. Tamanho de posição é a alavanca do resultado',p:[
    'Duas pessoas com a mesma estratégia podem ter resultados opostos só por causa do tamanho das posições. Van Tharp chama o dimensionamento de posição de a parte do sistema que define se você atinge seus objetivos. A pergunta não é quanto comprar, mas quanto do capital colocar em risco nesta operação.'
   ]},
   {t:'2. O modelo de risco fixo por operação',p:[
    'O modelo mais usado define um percentual do capital que pode ser perdido em cada operação, normalmente entre 0,5% e 2%. A quantidade sai da divisão entre esse orçamento e o risco por unidade, sempre arredondada para baixo.'
   ],formula:'Quantidade = (Capital × % de risco) ÷ (Distância até o stop × Multiplicador)',
    tabela:{cab:['Risco por operação','Perda após 10 perdas seguidas'],linhas:[['0,5%','−4,9%'],['1%','−9,6%'],['2%','−18,3%'],['5%','−40,1%']]}},
   {t:'3. Critério de Kelly',p:[
    'O critério de Kelly calcula a fração do capital que maximiza o crescimento no longo prazo, dados a taxa de acerto p e a relação b. Na prática ele é agressivo demais: supõe que p e b são conhecidos com exatidão e aceita quedas enormes no caminho. Por isso, quando usado, aplica-se uma fração pequena dele, como um quarto ou um décimo.'
   ],formula:'Kelly = p − (1 − p) ÷ b'},
   {t:'4. Limites práticos',p:[
    'O cálculo dá um teto, não uma obrigação. Antes de executar, confira se a margem exigida cabe com folga na conta, se o livro de ofertas tem liquidez para a quantidade sem mover o preço e se a soma do risco de todas as posições abertas ao mesmo tempo continua aceitável. Posições correlacionadas, como várias ações de bancos, somam risco como se fossem uma só.'
   ]},
   {t:'5. Comparando modelos de dimensionamento',p:[
    'Contratos fixos (sempre 2 contratos, por exemplo) são simples, mas fazem o risco variar com a distância do stop: um stop de 400 pontos arrisca o dobro de um de 200. Valor fixo por operação (sempre R$ 100) mantém o risco estável, mas não acompanha o crescimento da conta. Percentual fixo do capital cresce com a conta e encolhe nas quedas, o que protege nos drawdowns. Percentual de volatilidade ajusta a quantidade pelo ATR, deixando o risco parecido em dias calmos e agitados.',
    'Para quem está começando ou testando uma estratégia nova, o percentual fixo de 0,5% a 1% por operação é o ponto de partida mais seguro.'
   ],tabela:{cab:['Modelo','Vantagem','Ponto fraco'],linhas:[['Contratos fixos','Simples','Risco muda com o stop'],['Valor fixo','Risco estável','Não acompanha a conta'],['Percentual fixo','Cresce e protege','Exige recalcular sempre'],['Por volatilidade','Iguala dias diferentes','Depende do ATR']]}},
   {t:'6. Margem e alavancagem nos futuros',p:[
    'No WIN e no WDO, a corretora exige uma margem por contrato que é bem menor que a exposição. Isso permite operar muitos contratos com pouco dinheiro, e é aí que mora o perigo: o limite certo é o risco até o stop, nunca a margem disponível. Uma conta de R$ 5.000 que libera 20 contratos de WIN com margem de day trade continua tendo, com risco de 1%, um orçamento de R$ 50 por operação, o que com stop de 150 pontos dá 1 contrato.'
   ]}
  ],
  resolvidos:[
   {e:'Capital de R$ 20.000, risco de 1% por operação. Compra hipotética a R$ 18,20 com stop em R$ 17,70. Quantas ações?',passos:['Orçamento: 20.000 × 1% = R$ 200,00.','Risco por ação: 18,20 − 17,70 = 0,50.','Quantidade: 200 ÷ 0,50 = 400 ações.'],r:'Até 400 ações, antes de custos.'},
   {e:'Capital de R$ 10.000, risco de 1%. No WIN, stop de 150 pontos. Quantos contratos?',passos:['Orçamento: R$ 100,00.','Risco por contrato: 150 × 0,20 = R$ 30,00.','Quantidade: 100 ÷ 30 = 3,33, arredonda para 3.'],r:'3 contratos, com risco real de R$ 90,00.'},
   {e:'Estratégia com acerto de 45% e relação de 2 vezes o risco. Qual o Kelly cheio e um quarto de Kelly?',passos:['Kelly: 0,45 − 0,55 ÷ 2 = 0,45 − 0,275 = 0,175.','Um quarto: 0,175 ÷ 4 = 0,044.'],r:'Kelly cheio de 17,5% por operação (agressivo demais); um quarto de Kelly fica perto de 4,4%.'}
  ],
  exercicios:[
   {q:'Capital de R$ 15.000, risco de 0,5%, stop de R$ 0,30 por ação. Quantas ações?',r:'75 ÷ 0,30 = 250 ações.'},
   {q:'Se o stop dobrar, o que acontece com a quantidade?',r:'Cai pela metade, para manter o mesmo risco em dinheiro.'},
   {q:'Por que não usar o Kelly cheio?',r:'Porque p e b são estimativas e o Kelly cheio aceita quedas muito grandes no caminho.'}
  ],
  resumo:['O tamanho da posição decide boa parte do resultado.','Quantidade = orçamento de risco ÷ risco por unidade, arredondada para baixo.','Kelly é teórico; use uma fração pequena, se usar.','Confira margem, liquidez e risco somado das posições abertas.'],
  refs:['tharp','vince','kelly','b3']
 },
 'risco-drawdown':{
  horas:'1 h 30',
  objetivos:['Medir o drawdown de uma curva de capital','Calcular a alta necessária para recuperar uma queda','Estimar sequências de perdas prováveis','Definir regras de pausa e redução de risco'],
  prereq:'Dimensionamento de posição.',
  secoes:[
   {t:'1. O que é drawdown',p:[
    'Drawdown é a queda do capital desde o último pico até um ponto posterior. O drawdown máximo é a maior dessas quedas no período analisado. Ele mede a dor que a estratégia impõe, algo que o retorno final esconde: duas estratégias com o mesmo lucro anual podem ter quedas de 8% e de 40% no caminho.'
   ],formula:'Drawdown = (Pico − Valor atual) ÷ Pico'},
   {t:'2. A assimetria da recuperação',p:[
    'Perdas e ganhos percentuais não são simétricos. Depois de perder uma fração d do capital, é preciso ganhar d ÷ (1 − d) para voltar ao pico. Quanto maior a queda, mais desproporcional fica a recuperação.'
   ],formula:'Alta necessária = d ÷ (1 − d)',
    tabela:{cab:['Queda','Alta para recuperar'],linhas:[['10%','11,1%'],['20%','25,0%'],['30%','42,9%'],['50%','100,0%'],['75%','300,0%']]}},
   {t:'3. Sequências de perdas são normais',p:[
    'Com taxa de erro de 60%, a chance de errar cinco operações seguidas numa janela específica é 0,6 elevado a 5, cerca de 7,8%. Ao longo de centenas de operações, sequências assim acontecem várias vezes. Planejar o risco por operação pensando na pior sequência provável, e não na média, é o que mantém a conta viva.'
   ]},
   {t:'4. Regras de proteção',p:[
    'Regras comuns: reduzir o risco por operação pela metade quando o drawdown passa de um limite (por exemplo, 10%), parar de operar no dia após um número fixo de perdas ou um valor máximo de perda diária, e revisar o diário antes de voltar ao tamanho normal. Essas regras são escritas antes de serem necessárias, porque no meio da queda o julgamento piora.'
   ]},
   {t:'5. Simulação de Monte Carlo',p:[
    'O drawdown histórico mostra só uma ordem possível dos resultados. A simulação de Monte Carlo embaralha a sequência das operações do diário milhares de vezes e mede o drawdown de cada versão. O resultado é uma distribuição: por exemplo, em 95% das simulações a queda máxima ficou abaixo de 18%. Esse número é mais honesto que o drawdown observado, porque considera sequências ruins que ainda não aconteceram.',
    'A simulação parte da suposição de que as operações futuras se parecem com as passadas. Se o mercado mudou de comportamento, a distribuição também muda.'
   ]},
   {t:'6. Ligando tudo: do risco por operação ao drawdown aceitável',p:[
    'O caminho do capítulo inteiro se fecha aqui. Primeiro, defina qual queda máxima você aceita sem abandonar o plano, por exemplo 15%. Depois, estime a pior sequência de perdas provável para a sua taxa de erro. Por fim, escolha o risco por operação que mantém essa sequência dentro do limite. Com 10 perdas seguidas como pior caso e limite de 15%, o risco por operação fica perto de 1,6%; com limite de 10%, perto de 1%.'
   ],formula:'Risco por operação ≈ 1 − (1 − Queda aceita) ^ (1 ÷ Perdas seguidas)'}
  ],
  resolvidos:[
   {e:'A conta foi de R$ 25.000 para R$ 21.250. Qual o drawdown e quanto precisa subir para voltar?',passos:['Queda: (25.000 − 21.250) ÷ 25.000 = 15%.','Alta necessária: 0,15 ÷ 0,85 = 17,6%.'],r:'Drawdown de 15%; é preciso subir 17,6% para voltar ao pico.'},
   {e:'Risco de 2% por operação e 8 perdas seguidas. Qual a queda acumulada?',passos:['Capital restante: 0,98 elevado a 8 = 0,851.','Queda: 1 − 0,851 = 14,9%.'],r:'Queda de cerca de 14,9%.'}
  ],
  exercicios:[
   {q:'Após perder 40%, quanto é preciso ganhar para recuperar?',r:'0,40 ÷ 0,60 = 66,7%.'},
   {q:'Com taxa de erro de 50%, qual a chance de 6 perdas seguidas numa janela específica?',r:'0,5 elevado a 6 = 1,6%.'},
   {q:'Por que escrever as regras de pausa antes do drawdown?',r:'Porque durante a queda o julgamento piora e a tendência é aumentar o risco para recuperar.'}
  ],
  resumo:['Drawdown mede a queda desde o pico; o máximo mostra a pior fase.','Recuperar exige d ÷ (1 − d), cada vez mais desproporcional.','Sequências longas de perdas são normais em amostras grandes.','Regras de redução e pausa são escritas antes de serem usadas.'],
  refs:['tharp','vince','elder']
 }
 };
 const get=id=>Object.prototype.hasOwnProperty.call(capitulos,id)?capitulos[id]:null;
 const lista=()=>Object.keys(capitulos);
 function css(){
  if(!w.document||w.document.getElementById('dt-cap1667'))return;
  const s=w.document.createElement('style');s.id='dt-cap1667';
  s.textContent='.cap1667{display:grid;gap:14px;min-width:0}.cap1667 section,.cap1667 .cap-box{background:var(--de-panel,var(--card));border:1px solid var(--de-line,var(--bd));border-radius:12px;padding:16px;min-width:0}'
   +'.cap1667 h3{margin:0 0 10px;font-size:17px;color:var(--de-title,var(--tx))}.cap1667 h4{margin:14px 0 6px;font-size:15px;color:var(--de-title,var(--tx))}'
   +'.cap1667 p,.cap1667 li{margin:0 0 10px;line-height:1.7;color:var(--de-text,var(--tx));overflow-wrap:anywhere}.cap1667 ul,.cap1667 ol{margin:0;padding-left:20px}'
   +'.cap1667 .cap-meta{display:flex;flex-wrap:wrap;gap:8px}.cap1667 .cap-meta span{font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid var(--de-line,var(--bd));color:var(--de-text,var(--tx))}'
   +'.cap1667 .cap-formula{margin:8px 0 12px;padding:12px 14px;border-radius:10px;border:1px solid var(--de-line,var(--bd));font-family:ui-monospace,Menlo,monospace;font-size:14px;overflow-wrap:anywhere;color:var(--de-title,var(--tx))}'
   +'.cap1667 .cap-tab{display:grid;gap:0;margin:6px 0 4px;font-size:14px;min-width:0}.cap1667 .cap-tr{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:8px;padding:8px 0;border-bottom:1px solid var(--de-line,var(--bd));min-width:0}'
   +'.cap1667 .cap-tr>span{min-width:0;white-space:normal;overflow-wrap:anywhere;word-break:break-word;color:var(--de-text,var(--tx));line-height:1.45}.cap1667 .cap-tr.cap-th>span{font-size:12px;font-weight:600;color:var(--de-title,var(--tx))}'
   +'.cap1667 details{border-top:1px solid var(--de-line,var(--bd));padding:10px 0}.cap1667 details:first-of-type{border-top:0}.cap1667 summary{cursor:pointer;min-height:44px;display:flex;align-items:center;line-height:1.5;color:var(--de-title,var(--tx))}.cap1667 details p{margin-top:6px}'
   +'.cap1667 .cap-res{font-weight:600}';
  (w.document.head||w.document.documentElement).appendChild(s);
 }
 function html(id){
  const c=get(id);if(!c)return '';css();
  const sec=c.secoes.map(s=>'<section><h3>'+esc(s.t)+'</h3>'+s.p.map(x=>'<p>'+esc(x)+'</p>').join('')+(s.formula?'<div class="cap-formula">'+esc(s.formula)+'</div>':'')+(s.tabela?'<div class="cap-tab" role="table" style="--cols:'+s.tabela.cab.length+'"><div class="cap-tr cap-th" role="row">'+s.tabela.cab.map(h=>'<span role="columnheader">'+esc(h)+'</span>').join('')+'</div>'+s.tabela.linhas.map(l=>'<div class="cap-tr" role="row">'+l.map(v=>'<span role="cell">'+esc(v)+'</span>').join('')+'</div>').join('')+'</div>':'')+'</section>').join('');
  return '<div class="cap1667" data-capitulo="'+esc(id)+'">'
   +'<div class="cap-box"><div class="cap-meta"><span>Carga horária: '+esc(c.horas)+'</span><span>'+c.secoes.length+' seções</span><span>'+c.resolvidos.length+' exemplos resolvidos</span><span>'+c.exercicios.length+' exercícios</span></div>'
   +'<h4>Objetivos da aula</h4><ul>'+c.objetivos.map(o=>'<li>'+esc(o)+'</li>').join('')+'</ul><h4>Pré-requisitos</h4><p>'+esc(c.prereq)+'</p></div>'
   +sec
   +'<section><h3>Exemplos resolvidos</h3>'+c.resolvidos.map((r,i)=>'<h4>Exemplo '+(i+1)+'</h4><p>'+esc(r.e)+'</p><ol>'+r.passos.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ol><p class="cap-res">'+esc(r.r)+'</p>').join('')+'</section>'
   +'<section><h3>Exercícios</h3>'+c.exercicios.map((x,i)=>'<details><summary>'+(i+1)+'. '+esc(x.q)+'</summary><p>'+esc(x.r)+'</p></details>').join('')+'</section>'
   +'<section><h3>Resumo</h3><ul>'+c.resumo.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></section>'
   +'<section><h3>Bibliografia</h3><ul>'+c.refs.map(k=>'<li>'+esc(REFS[k]||k)+'</li>').join('')+'</ul></section>'
   +'</div>';
 }
 function registrar(novos,refsExtras){
  if(refsExtras&&typeof refsExtras==='object')Object.assign(REFS,refsExtras);
  if(novos&&typeof novos==='object'){
   for(const [k,v] of Object.entries(novos))if(v&&typeof v==='object'&&!Object.prototype.hasOwnProperty.call(capitulos,k))capitulos[k]=v;
  }
 }
 return Object.freeze({get,lista,html,css,REFS,registrar});
});
