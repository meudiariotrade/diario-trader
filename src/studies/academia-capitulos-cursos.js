/* v1668: capítulos completos dos cursos Opções, Fundamentos, Valuation, Wyckoff e Price Action. Conteúdo estático, offline, sem rede. */
;(function(w){
 'use strict';
 const refsExtras={
  hull:'John C. Hull. Options, Futures, and Other Derivatives. Pearson.',
  natenberg:'Sheldon Natenberg. Option Volatility and Pricing. McGraw-Hill.',
  graham:'Benjamin Graham. O Investidor Inteligente. HarperCollins.',
  damodaran:'Aswath Damodaran. Investment Valuation: Tools and Techniques for Determining the Value of Any Asset. Wiley.',
  buffett:'Warren Buffett. Cartas aos Acionistas da Berkshire Hathaway (1977–2025).',
  bazin:'Décio Bazin. Faça Fortuna com Ações, Antes que Seja Tarde. Editora Cla.',
  wyckoff:'Richard D. Wyckoff. Studies in Tape Reading / The Wyckoff Method of Trading and Investing in Stocks.',
  murphy:'John J. Murphy. Análise Técnica dos Mercados Financeiros. New York Institute of Finance.',
  brooks:'Al Brooks. Trading Price Action Trends, Trading Ranges e Reversals. Wiley.'
 };
 const capitulos={
 'opcoes-call-put':{
  horas:'2 h',
  objetivos:['Diferenciar os direitos e obrigações de quem compra e de quem vende call e put','Calcular valor intrínseco, valor extrínseco e ponto de equilíbrio no vencimento','Classificar opções como dentro do dinheiro (ITM), no dinheiro (ATM) e fora do dinheiro (OTM)','Reconhecer assimetria de risco, custos de rolagem e risco de exercício na B3 e nos EUA'],
  prereq:'Ações, contratos futuros e tipos de ordem (Mercado financeiro).',
  secoes:[
   {t:'1. Direito versus obrigação no mercado de opções',p:[
    'Uma opção é um contrato derivativo que negocia o direito — e não a obrigação — de comprar ou vender um ativo-objeto por um preço predeterminado (strike) até ou em uma data de vencimento. Quem paga o prêmio é o titular e recebe o direito; quem recebe o prêmio é o lançador e assume a obrigação correspondente caso o titular decida exercer.',
    'Na call (opção de compra), o titular tem o direito de comprar o ativo pelo strike. O lançador tem a obrigação de vender. Na put (opção de venda), o titular tem o direito de vender o ativo pelo strike, e o lançador tem a obrigação de comprar. Essa separação entre quem paga prêmio e quem recebe prêmio define completamente a assimetria de risco de cada ponta.',
    'Na B3, as opções sobre ações são identificadas por séries alfabéticas que indicam se são calls (A a L) ou puts (M a X) e o mês de vencimento, ocorrendo tradicionalmente na terceira sexta-feira do mês. As calls sobre ações brasileiras costumam ser americanas (exercíveis a qualquer momento até o vencimento) e as puts costumam ser europeias (exercíveis apenas no vencimento), embora seja obrigatório conferir a especificação oficial de cada série.'
   ],tabela:{cab:['Posição','Direito ou obrigação','Perda máxima','Ganho máximo'],linhas:[['Compra de call','Direito de comprar no strike','Prêmio pago','Ilimitado (teórico)'],['Venda descoberta de call','Obrigação de vender no strike','Ilimitada (teórica)','Prêmio recebido'],['Compra de put','Direito de vender no strike','Prêmio pago','Strike − prêmio'],['Venda de put','Obrigação de comprar no strike','Strike − prêmio','Prêmio recebido']]}},
   {t:'2. Valor intrínseco, valor extrínseco e dinheiro',p:[
    'Todo prêmio de opção se divide em duas partes: valor intrínseco (o quanto a opção valeria se fosse exercida agora) e valor extrínseco (também chamado de valor do tempo ou expectativa). O valor intrínseco nunca é negativo. Numa call, é o máximo entre zero e (preço do ativo − strike); numa put, é o máximo entre zero e (strike − preço do ativo).',
    'O valor extrínseco é simplesmente o prêmio total menos o valor intrínseco. Ele representa a chance de o preço se mover a favor da opção antes do vencimento, influenciada por tempo restante, volatilidade implícita e taxa de juros. No instante do vencimento, o valor extrínseco converge para zero e sobra apenas o valor intrínseco.',
    'Quanto à relação entre preço do ativo e strike, classificamos a opção em ITM (in the money, dentro do dinheiro, quando já possui valor intrínseco), ATM (at the money, no dinheiro, com strike muito próximo da cotação atual) e OTM (out of the money, fora do dinheiro, composta 100% por valor extrínseco).'
   ],formula:'Prêmio = Valor Intrínseco + Valor Extrínseco  |  VI(call) = máx(0; S − K)  |  VI(put) = máx(0; K − S)'},
   {t:'3. Payoff no vencimento e ponto de equilíbrio',p:[
    'O comprador de uma call só lucra no vencimento se o ativo terminar acima do ponto de equilíbrio (strike + prêmio pago). Se terminar entre o strike e o ponto de equilíbrio, a opção ainda tem valor intrínseco e recupera parte do prêmio, mas a operação fechou no prejuízo. Se terminar abaixo do strike, vira pó e a perda é de 100% do prêmio pago.',
    'O comprador de uma put lucra quando o ativo termina abaixo de (strike − prêmio pago). É por isso que comprar opções secas exige acertar direção, amplitude e prazo ao mesmo tempo: mesmo acertando a direção do movimento, um avanço lento ou menor que o prêmio pago pode resultar em perda total.',
    'Já o lançador começa com vantagem estatística no tempo, pois recebe o valor extrínseco que tende a se dissolver. O preço dessa vantagem é a assimetria negativa: numa venda descoberta de call ou venda não coberta de put, um movimento brusco e inesperado do ativo pode consumir meses ou anos de prêmios coletados em poucos pregões.'
   ],formula:'Breakeven(call) = K + Prêmio  |  Breakeven(put) = K − Prêmio'},
   {t:'4. Exercício, liquidez e erro típico do iniciante',p:[
    'A maior parte das operações com opções é encerrada antes do vencimento, recomprando ou revendendo o próprio contrato no mercado secundário. Ainda assim, quem carrega posições ITM ou muito próximas do strike até o vencimento precisa saber se haverá caixa suficiente para exercer ou margem para honrar a obrigação.',
    'Um erro frequente na B3 é escolher opções muito baratas e muito fora do dinheiro (chamadas popularmente de pozinhos) olhando apenas o potencial multiplicador percentual. O spread entre compra e venda nessas séries costuma ser enorme, a liquidez é baixa e a probabilidade de virar pó é muito alta. Em opções, o tamanho da perda máxima sempre deve ser calculado em reais sobre o patrimônio total da conta.'
   ]}
  ],
  resolvidos:[
   {e:'Uma ação está cotada a R$ 36,00. Uma call de strike R$ 34,00 é negociada a R$ 3,20. Qual o valor intrínseco, o valor extrínseco e o ponto de equilíbrio?',passos:['Como S (36,00) > K (34,00), a call está ITM.','Valor intrínseco: 36,00 − 34,00 = R$ 2,00.','Valor extrínseco: 3,20 − 2,00 = R$ 1,20.','Ponto de equilíbrio no vencimento: 34,00 + 3,20 = R$ 37,20.'],r:'VI = R$ 2,00 · VE = R$ 1,20 · Ponto de equilíbrio = R$ 37,20 (precisa subir 3,3% só para empatar).'},
   {e:'Você compra 500 puts de strike R$ 28,00 por R$ 0,85 cada (prêmio total de R$ 425,00). No vencimento, a ação fecha em R$ 25,50. Qual o resultado bruto?',passos:['Valor intrínseco da put: 28,00 − 25,50 = R$ 2,50 por ação.','Resultado por ação: 2,50 − 0,85 = R$ 1,65.','Total em 500 opções: 1,65 × 500 = R$ 825,00.'],r:'Lucro bruto de R$ 825,00 (quase 1,94 vez o prêmio arriscado), antes de custos.'}
  ],
  exercicios:[
   {q:'A ação vale R$ 50,00 e a put de strike R$ 48,00 custa R$ 1,40. Como ela é classificada e qual o valor intrínseco?',r:'Está fora do dinheiro (OTM). Valor intrínseco igual a zero e valor extrínseco de R$ 1,40.'},
   {q:'Qual é o ponto de equilíbrio de quem vende uma put de strike R$ 30,00 por R$ 1,50?',r:'30,00 − 1,50 = R$ 28,50. Abaixo desse preço no vencimento, o lançador começa a ter prejuízo.'},
   {q:'Por que uma call pode cair de preço mesmo com a ação subindo um pouco?',r:'Porque a perda de valor extrínseco pelo passar do tempo ou por queda da volatilidade implícita pode superar o ganho trazido pela pequena alta da ação.'},
   {q:'Qual a diferença entre estar ITM no vencimento e lucrar na operação?',r:'Uma opção ITM devolve parte do prêmio via valor intrínseco, mas só gera lucro se o valor intrínseco final superar o prêmio pago inicialmente.'}
  ],
  resumo:['Titular paga prêmio e compra direito; lançador recebe prêmio e assume obrigação.','Prêmio = valor intrínseco + valor extrínseco; no vencimento, o extrínseco zera.','Na call o equilíbrio é K + prêmio; na put é K − prêmio.','Comprar opção seca exige acertar direção, amplitude e prazo ao mesmo tempo.'],
  refs:['hull','natenberg','b3']
 },
 'opcoes-vol':{
  horas:'2 h',
  objetivos:['Distinguir volatilidade histórica (realizada) de volatilidade implícita (precificada pelo mercado)','Calcular o movimento esperado pelo mercado em diferentes janelas usando a raiz do tempo','Interpretar percentil e rank de volatilidade implícita (IV Rank e IV Percentile)','Entender o skew (assimetria de volatilidade) e o efeito do esmagamento de volatilidade (IV crush)'],
  prereq:'Calls, puts, payoff e dinheiro (Opções).',
  secoes:[
   {t:'1. Volatilidade histórica versus implícita',p:[
    'A volatilidade histórica (VH ou realizada) mede o quanto o preço de um ativo realmente oscilou no passado, calculada como o desvio-padrão anualizado dos retornos logarítmicos diários. Ela olha pelo retrovisor: mostra como o mercado se comportou nos últimos 20, 60 ou 252 pregões.',
    'A volatilidade implícita (VI ou IV) olha pelo para-brisa. Ela não é medida diretamente na série de preços do ativo, mas extraída de trás para frente do modelo de precificação de opções (como Black-Scholes) usando o preço que os participantes estão pagando agora no livro. Quando o mercado teme uma notícia forte, balanço ou eleição, a VI sobe mesmo que a ação ainda esteja parada.'
   ],formula:'VH anualizada = Desvio-padrão diário × √252  |  Movimento esperado ≈ Preço × VI × √(dias úteis ÷ 252)'},
   {t:'2. A regra da raiz do tempo e o prêmio justo',p:[
    'Um erro intuitivo é dividir a volatilidade anual por 12 para achar a volatilidade mensal. Pela propriedade dos retornos independentes, a volatilidade cresce proporcionalmente à raiz quadrada do tempo. Um ativo com VI de 32% ao ano não oscila 32% em um mês: considerando 21 dias úteis em 252, o fator é √(21 ÷ 252) ≈ 0,289, resultando em cerca de 9,2% para um desvio-padrão mensal.',
    'Isso explica por que opções de prazo mais longo custam mais caro, mas não o dobro quando o prazo dobra. Se você dobra o número de dias até o vencimento, o valor extrínseco cresce aproximadamente por √2 (cerca de 1,41 vez), assumindo juros e VI constantes.'
   ],tabela:{cab:['Janela (dias úteis)','Fator √(du ÷ 252)','Movimento esperado (VI = 32%)'],linhas:[['1 pregão','0,063','±2,0%'],['5 pregões (1 semana)','0,141','±4,5%'],['21 pregões (1 mês)','0,289','±9,2%'],['63 pregões (1 trimestre)','0,500','±16,0%']]}},
   {t:'3. IV Rank, IV Percentile e contexto relativo',p:[
    'Saber que a VI de uma ação está em 35% não diz nada sozinho: 35% é muito baixo para uma ação de tecnologia ou cripto, mas altíssimo para um banco maduro ou elétrica. Por isso operadores profissionais avaliam a VI contra o próprio histórico recente de um ano (252 pregões).',
    'O IV Rank mede onde a VI atual está entre a mínima e a máxima do último ano: (VI atual − VI mínima) ÷ (VI máxima − VI mínima). Já o IV Percentile informa em quantos por cento dos pregões do último ano a VI esteve abaixo do nível atual. IV Percentile é menos distorcido por um único pico isolado de crise.'
   ],formula:'IV Rank = (VI atual − VI mín 12m) ÷ (VI máx 12m − VI mín 12m) × 100'},
   {t:'4. Volatility crush e skew de puts',p:[
    'Antes de um balanço trimestral, reunião do Copom/Fed ou decisão judicial, a VI infla porque a incerteza está concentrada numa data. Assim que o evento acontece e a dúvida desaparece, a VI despenca em questão de minutos — fenômeno conhecido como IV crush. Compradores de opções secas podem acertar o lado do movimento e ainda assim perder dinheiro porque o colapso da VI destrói o valor extrínseco.',
    'No mercado de ações e índices (como IBOV, EWZ e S&P 500), as puts fora do dinheiro costumam negociar com VI mais alta que calls igualmente distantes. Esse fenômeno é o skew de volatilidade: gestores compram proteção contra quedas violentas, e quedas costumam ser mais rápidas que altas. O skew elevado mostra quanto o mercado está pagando por seguro.'
   ]}
  ],
  resolvidos:[
   {e:'Uma ação custa R$ 40,00 e está com VI anual de 40%. Qual o movimento esperado (1 desvio-padrão) para os próximos 21 dias úteis?',passos:['Fator de tempo: √(21 ÷ 252) = √(1 ÷ 12) ≈ 0,2887.','Movimento percentual: 0,40 × 0,2887 = 11,55%.','Em reais: 40,00 × 0,1155 = R$ 4,62.'],r:'Faixa de 1 desvio-padrão entre R$ 35,38 e R$ 44,62 para o próximo mês.'},
   {e:'Nos últimos 12 meses, a VI de um ETF variou entre 18% e 58%. Hoje está em 28%. Qual o IV Rank?',passos:['Numerador: 28 − 18 = 10.','Denominador: 58 − 18 = 40.','IV Rank: 10 ÷ 40 = 0,25 = 25%.'],r:'IV Rank de 25%, indicando volatilidade implícita relativamente baixa dentro da faixa anual.'}
  ],
  exercicios:[
   {q:'Qual a diferença prática entre volatilidade histórica e volatilidade implícita?',r:'A histórica mede a oscilação já ocorrida nos preços; a implícita mede a expectativa futura embutida nos prêmios atuais das opções.'},
   {q:'Por que o IV crush prejudica quem compra calls ou puts antes de um balanço?',r:'Porque após a divulgação a incerteza cai abruptamente, derrubando a VI e comprimindo o valor extrínseco das opções compradas.'},
   {q:'Se o prazo até o vencimento cai de 63 para 21 dias úteis, o movimento esperado cai para um terço?',r:'Não. Cai proporcionalmente à raiz quadrada: de √(63/252)=0,50 para √(21/252)≈0,29, ou seja, cerca de 58% do anterior.'},
   {q:'O que um skew de puts muito inclinado costuma indicar em índices de ações?',r:'Maior demanda institucional por proteção contra quedas bruscas e maior aversão ao risco de cauda.'}
  ],
  resumo:['VH olha para o passado; VI reflete o preço da incerteza futura nas opções.','A volatilidade escala com a raiz quadrada do tempo, nunca linearmente.','IV Rank e IV Percentile evitam confundir volatilidade cara com barata em ativos diferentes.','IV crush após eventos pode gerar perda mesmo acertando a direção do ativo.'],
  refs:['natenberg','hull']
 },
 'opcoes-gregas':{
  horas:'2 h 30',
  objetivos:['Interpretar Delta, Gamma, Theta e Vega em termos financeiros práticos','Estimar a variação do prêmio diante de pequenos movimentos do ativo, do tempo e da VI','Explicar por que o Gamma acelera tanto ganhos quanto perdas perto do vencimento','Montar a lógica básica de equilíbrio entre risco direcional e decaimento temporal'],
  prereq:'Calls, puts e volatilidade implícita (Opções).',
  secoes:[
   {t:'1. Para que servem as gregas na mesa real',p:[
    'As gregas são derivadas parciais do modelo de precificação de opções. Elas respondem perguntas diretas de gestão de risco: quanto minha opção anda se a ação subir R$ 1,00? Quanto ela perde por dia parado? Quanto muda se a volatilidade implícita subir 1 ponto percentual? Em vez de decorar cálculo diferencial, o trader precisa ler cada grega como uma sensibilidade financeira imediata.',
    'É fundamental lembrar que as gregas são fotos instantâneas válidas para pequenas variações mantendo todo o resto constante (ceteris paribus). Quando o ativo dá um salto grande ou o vencimento se aproxima, as próprias gregas mudam rapidamente.'
   ],tabela:{cab:['Grega','O que mede','Sinal para titular (call / put)','Unidade usual'],linhas:[['Delta (Δ)','Sensibilidade ao preço do ativo','Call: +0 a +1 · Put: −1 a 0','R$ por R$ 1,00 no ativo'],['Gamma (Γ)','Aceleração do Delta','Positivo nas duas compras','Δ adicional por R$ 1,00'],['Theta (Θ)','Passagem do tempo (decaimento)','Negativo nas duas compras','R$ por dia'],['Vega (ν)','Sensibilidade à VI','Positivo nas duas compras','R$ por +1 p.p. na VI']]}},
   {t:'2. Delta: velocidade e leitura aproximada de chance',p:[
    'Uma call com Delta 0,50 tende a valorizar cerca de R$ 0,50 se a ação subir R$ 1,00 (e cair cerca de R$ 0,50 se a ação cair R$ 1,00). Em uma posição de 1.000 dessas calls, a exposição direcional equivalente é a mesma de estar comprado em 500 ações. Uma put ATM costuma ter Delta próximo de −0,50.',
    'Na prática, muitos operadores também usam o módulo do Delta como uma aproximação grosseira da probabilidade neutra ao risco de a opção terminar dentro do dinheiro no vencimento. Não é uma previsão estatística infalível, mas ajuda a escolher strikes coerentes com o perfil de risco: ITM (Delta alto, comportamento parecido com o ativo) versus OTM (Delta baixo, maior alavancagem e maior chance de virar pó).'
   ]},
   {t:'3. Gamma: a curva de aceleração perto do vencimento',p:[
    'O Gamma mede o quanto o Delta muda quando o ativo anda R$ 1,00. Comprar opções significa estar comprado em Gamma (Gamma positivo): quando o mercado anda a seu favor, o Delta cresce e você ganha mais rápido; quando anda contra, o Delta encolhe e você perde mais devagar. É uma convexidade favorável.',
    'Para quem vende opções, o Gamma é negativo e perigoso, sobretudo nas duas últimas semanas antes do vencimento e em strikes ATM. Nessa faixa, uma oscilação modesta no ativo faz o Delta disparar de 0,40 para 0,80 rapidamente, gerando o chamado risco de Gamma.'
   ],formula:'ΔPrêmio ≈ (Delta × ΔS) + (0,5 × Gamma × ΔS²) + (Theta × Δt) + (Vega × ΔVI)'},
   {t:'4. Theta e Vega: o custo da espera e da incerteza',p:[
    'Theta é o aluguel diário pago por quem detém valor extrínseco. Ele não cai em linha reta: é suave em vencimentos longos (90 a 180 dias) e acelera de forma íngreme nos últimos 30 dias até o vencimento, especialmente nas opções ATM. É o motor de quem vende opções cobertas ou travas de crédito.',
    'Vega mede o impacto de uma variação de 1 ponto percentual na VI sobre o prêmio. Opções mais longas têm Vega muito maior que opções curtas, pois uma mudança na volatilidade afeta mais meses de expectativa. Assim, comprar uma opção longa expõe fortemente ao risco de queda da VI, enquanto operar opções curtas concentra o risco em Gamma e Theta.'
   ]}
  ],
  resolvidos:[
   {e:'Uma call tem prêmio de R$ 2,00, Delta = 0,45, Gamma = 0,08, Theta = −0,04/dia e Vega = 0,06/p.p. A ação sobe R$ 2,00 em um dia, enquanto a VI cai 1 p.p. Qual o novo prêmio estimado?',passos:['Efeito Delta: 0,45 × 2,00 = +R$ 0,90.','Efeito Gamma: 0,5 × 0,08 × (2,00²) = +R$ 0,16.','Efeito Theta: −0,04 × 1 = −R$ 0,04.','Efeito Vega: 0,06 × (−1) = −R$ 0,06.','Soma: +0,90 + 0,16 − 0,04 − 0,06 = +R$ 0,96.'],r:'Novo prêmio estimado de R$ 2,96 (alta líquida de R$ 0,96).'},
   {e:'Um operador está comprado em 600 calls com Delta 0,35 e vendido em 600 calls mais OTM com Delta 0,15. Qual o Delta líquido equivalente em ações?',passos:['Delta das compradas: 600 × 0,35 = +210 ações.','Delta das vendidas: −600 × 0,15 = −90 ações.','Delta líquido: 210 − 90 = +120 ações equivalentes.'],r:'A trava se comporta inicialmente como estar comprado em 120 ações do ativo-objeto.'}
  ],
  exercicios:[
   {q:'Por que o Theta é maior em valor absoluto numa opção ATM perto do vencimento?',r:'Porque ela carrega a maior concentração de valor extrínseco puro que precisa convergir para zero em poucos pregões.'},
   {q:'Qual grega protege o comprador contra movimentos violentos contra a sua posição?',r:'O Gamma positivo, pois reduz o Delta quando o preço anda contra a opção e aumenta quando anda a favor.'},
   {q:'Se duas calls estão ATM, uma vence em 10 dias e outra em 120 dias, qual tem maior Vega?',r:'A de 120 dias, porque a volatilidade implícita impacta uma janela de tempo muito maior.'},
   {q:'O que significa dizer que uma carteira está com Delta neutro?',r:'Que para oscilações muito pequenas do ativo-objeto o efeito direcional das posições compradas e vendidas se compensa (Delta total próximo de zero).'}
  ],
  resumo:['Delta mede sensibilidade ao preço; Gamma mede a velocidade com que o Delta muda.','Theta é o custo diário da espera e acelera nos últimos 30 dias em opções ATM.','Vega domina vencimentos longos; Gamma e Theta dominam vencimentos curtos.','A variação do prêmio combina direção, convexidade, tempo e volatilidade.'],
  refs:['hull','natenberg']
 },
 'opcoes-travas':{
  horas:'2 h',
  objetivos:['Construir travas de alta e de baixa com risco e retorno máximos travados antes da entrada','Diferenciar trava de débito e trava de crédito segundo a VI e o Theta','Calcular ponto de equilíbrio, risco máximo e razão risco-retorno de uma trava vertical','Evitar o erro de montar travas sem liquidez ou sem controle de exercício'],
  prereq:'Calls, puts, volatilidade implícita e gregas (Opções).',
  secoes:[
   {t:'1. Por que travar o risco em vez de operar a seco',p:[
    'Uma trava vertical combina a compra de uma opção com a venda de outra opção do mesmo tipo (duas calls ou duas puts), no mesmo ativo e no mesmo vencimento, mas em strikes diferentes. Ao vender uma ponta para financiar a outra, você limita o ganho máximo, mas corta drasticamente o custo da operação, reduz o impacto do Theta e quase anula o efeito do Vega exagerado.',
    'O benefício maior é estrutural: tanto a perda máxima quanto o lucro máximo são conhecidos com exatidão antes do envio da ordem. Isso permite encaixar opções dentro do mesmo orçamento de risco percentual usado em ações e futuros.'
   ]},
   {t:'2. Trava de débito versus trava de crédito',p:[
    'Na trava de alta com calls (débito), compra-se uma call de strike menor e vende-se uma call de strike maior. Paga-se um valor líquido (débito). O risco máximo é o débito pago; o ganho máximo é a distância entre os strikes menos o débito. Ela se beneficia quando a VI está baixa ou moderada e você quer direção de alta.',
    'Na trava de alta com puts (crédito), vende-se uma put de strike maior e compra-se uma put de strike menor como seguro. Recebe-se um prêmio líquido (crédito). O ganho máximo é o crédito recebido; a perda máxima é a distância entre os strikes menos o crédito. Ela trabalha a favor do Theta: mesmo se o ativo ficar de lado ou cair um pouco até o strike vendido, o tempo trabalha a seu favor.'
   ],tabela:{cab:['Estrutura','Direção','Fluxo inicial','Ganho máx.','Perda máx.'],linhas:[['Trava de alta c/ call','Alta','Débito (paga)','ΔK − Débito','Débito'],['Trava de baixa c/ put','Baixa','Débito (paga)','ΔK − Débito','Débito'],['Trava de alta c/ put','Alta/lateral','Crédito (recebe)','Crédito','ΔK − Crédito'],['Trava de baixa c/ call','Baixa/lateral','Crédito (recebe)','Crédito','ΔK − Crédito']]}},
   {t:'3. Risco, retorno e escolha dos strikes',p:[
    'Em qualquer trava vertical, a soma do risco máximo com o ganho máximo é sempre igual à largura entre os strikes (ΔK). Numa trava de R$ 2,00 de largura, se você paga R$ 0,70, arrisca R$ 0,70 para buscar R$ 1,30 (1,86 vez o risco). Quanto mais longe dos strikes atuais (OTM) estiver uma trava de débito, mais barata ela fica, porém menor a chance de o preço atravessar ambos os strikes.',
    'Em travas de crédito, é comum receber entre 25% e 35% da largura dos strikes quando a ponta vendida está com Delta próximo de 0,25 a 0,30. Receber muito pouco para arriscar muito exige taxa de acerto altíssima; receber quase metade da largura coloca o strike vendido colado no preço atual, aumentando a chance de perda.'
   ],formula:'Largura (ΔK) = |K2 − K1|  |  Ganho máx + Perda máx = ΔK (antes de custos)'},
   {t:'4. Execução, liquidez e risco de pin',p:[
    'O erro operacional mais caro em travas é entrar executando perna por perna sem ordem combinada (spread), pagando o spread bid-ask duas vezes e ficando exposto a um movimento repentino no meio da montagem. Use sempre que possível o livro estruturado ou limites conservadores.',
    'Outro cuidado é encerrar a trava antes da tarde do vencimento quando o preço do ativo oscila exatamente em cima do strike vendido (risco de pin). Um pequeno movimento no after-market ou no leilão pode deixar você exercido numa ponta enquanto a ponta comprada vira pó, gerando risco direcional não planejado no pregão seguinte.'
   ]}
  ],
  resolvidos:[
   {e:'Trava de alta com calls: compra 1.000 calls de strike R$ 30,00 por R$ 2,10 e vende 1.000 calls de strike R$ 32,00 por R$ 1,30. Qual o débito, lucro máximo, perda máxima e ponto de equilíbrio?',passos:['Débito líquido por ação: 2,10 − 1,30 = R$ 0,80.','Largura dos strikes: 32,00 − 30,00 = R$ 2,00.','Lucro máximo: (2,00 − 0,80) × 1.000 = R$ 1.200,00 (1,5 vez o risco).','Perda máxima: 0,80 × 1.000 = R$ 800,00.','Ponto de equilíbrio: 30,00 + 0,80 = R$ 30,80.'],r:'Arrisca R$ 800,00 para buscar R$ 1.200,00, empatando acima de R$ 30,80.'},
   {e:'Trava de alta com puts (crédito): vende 500 puts de strike R$ 40,00 por R$ 1,45 e compra 500 puts de strike R$ 38,00 por R$ 0,80. Qual o risco e o ganho máximos?',passos:['Crédito líquido por ação: 1,45 − 0,80 = R$ 0,65.','Largura: 40,00 − 38,00 = R$ 2,00.','Ganho máximo: 0,65 × 500 = R$ 325,00.','Perda máxima: (2,00 − 0,65) × 500 = R$ 675,00.','Ponto de equilíbrio: 40,00 − 0,65 = R$ 39,35.'],r:'Recebe R$ 325,00 com perda máxima limitada a R$ 675,00.'}
  ],
  exercicios:[
   {q:'Em uma trava de R$ 5,00 de largura em que você paga R$ 1,80 de débito, qual o lucro máximo por ação?',r:'5,00 − 1,80 = R$ 3,20 por ação.'},
   {q:'Quando costuma ser mais favorável usar trava de crédito em vez de trava de débito?',r:'Quando a volatilidade implícita está elevada (IV Rank alto) e o cenário é moderadamente direcional ou lateral, permitindo vender extrínseco caro.'},
   {q:'O que é o risco de pin em uma trava vertical no dia do vencimento?',r:'É o ativo encerrar exatamente sobre o strike vendido, podendo resultar em exercício de apenas uma ponta e exposição descoberta no pregão seguinte.'},
   {q:'Por que nunca se deve avaliar o tamanho da trava apenas pelo crédito recebido?',r:'Porque o que limita a sobrevivência da conta é a perda máxima (largura menos crédito), que define o tamanho correto da posição.'}
  ],
  resumo:['Travas verticais travam perda máxima e lucro máximo antes da entrada.','Em toda trava vertical, ganho máximo + perda máxima = largura dos strikes.','Débito prefere VI baixa e direção; crédito aproveita VI alta e passagem do tempo.','Encerre travas perto do strike vendido antes do vencimento para evitar risco de pin.'],
  refs:['hull','natenberg','b3']
 },
 'fundamentos-balanco':{
  horas:'2 h',
  objetivos:['Ler a conexão lógica entre DRE, Balanço Patrimonial e Demonstração de Fluxo de Caixa','Identificar a equação fundamental da contabilidade e o capital de giro','Explicar por que uma empresa lucrativa na DRE pode ficar sem caixa','Reconhecer distorções comuns como itens não recorrentes e aumento excessivo de recebíveis'],
  prereq:'Noções básicas de ações e demonstrativos trimestrais (CVM/SEC).',
  secoes:[
   {t:'1. As três demonstrações como um único sistema',p:[
    'Analisar apenas a DRE (Demonstração do Resultado do Exercício) é como ler o placar sem assistir ao jogo. A DRE mostra receita, custos e lucro pelo regime de competência — ou seja, quando a venda ou despesa ocorre, independentemente de o dinheiro já ter entrado ou saído do banco.',
    'O Balanço Patrimonial é uma fotografia estática em uma data específica: de um lado os Ativos (tudo o que a empresa possui e gera benefícios futuros) e do outro os Passivos (dívidas e obrigações) mais o Patrimônio Líquido (capital pertencente aos acionistas). Já a DFC (Demonstração de Fluxo de Caixa) mostra o dinheiro real que entrou e saiu dividido em operacional, investimento e financiamento.'
   ],formula:'Ativo Total = Passivo Total + Patrimônio Líquido'},
   {t:'2. Como o lucro vira caixa (ou não vira)',p:[
    'A ponte entre o lucro líquido e o fluxo de caixa operacional (FCO) começa somando despesas não caixa, como depreciação e amortização, e ajustando pelas variações de capital de giro. Se a empresa vendeu muito a prazo e a conta de clientes (recebíveis) disparou, o lucro sobe na DRE, mas o caixa ainda não entrou.',
    'Da mesma forma, acumular estoques parados consome caixa. Uma empresa saudável converte boa parte do lucro em FCO ao longo do tempo e ainda sobra dinheiro após pagar o CAPEX (investimento em manutenção e expansão), gerando Fluxo de Caixa Livre (FCL).'
   ],formula:'FCL = Fluxo de Caixa Operacional (FCO) − CAPEX'},
   {t:'3. Liquidez e qualidade do balanço',p:[
    'A liquidez corrente compara Ativo Circulante (caixa, recebíveis e estoques de curto prazo) com Passivo Circulante (obrigações que vencem em até 12 meses). Um índice muito abaixo de 1,0 exige atenção em empresas industriais ou de varejo, pois indica dependência de rolagem de dívida ou giro rápido de estoque para pagar contas.',
    'Mas liquidez alta demais também não é sinônimo automático de eficiência: se o ativo circulante está inchado de estoques velhos ou recebíveis duvidosos, o número parece confortável no papel, mas o dinheiro real não aparece na hora do aperto.'
   ],tabela:{cab:['Demonstrativo','Regime','Pergunta que responde'],linhas:[['DRE','Competência','A operação deu lucro no período?'],['Balanço Patrimonial','Fotografia (data)','O que a empresa tem e o que deve?'],['DFC (Fluxo de Caixa)','Caixa','Quanto dinheiro real entrou e saiu?']]}},
   {t:'4. Sinais de alerta em uma leitura rápida',p:[
    'Na hora de investigar uma companhia da B3 ou dos EUA, três checagens rápidas evitam a maioria das armadilhas: primeiro, comparar se o lucro cresce junto com o FCO ao longo de 3 a 5 anos; segundo, verificar se há ganhos não recorrentes (venda de ativo, reversão tributária ou crédito fiscal) inflando artificialmente o lucro; terceiro, conferir se o número de ações emitidas está estável ou diluindo o acionista.'
   ]}
  ],
  resolvidos:[
   {e:'Uma empresa reporta Lucro Líquido de R$ 120 mi, Depreciação de R$ 30 mi, aumento de R$ 55 mi em recebíveis e aumento de R$ 15 mi em fornecedores. Qual o FCO aproximado?',passos:['Parte do lucro: R$ 120 mi.','Soma depreciação (não caixa): +R$ 30 mi.','Aumento de recebíveis consome caixa: −R$ 55 mi.','Aumento de fornecedores adia pagamento (gera caixa): +R$ 15 mi.','FCO = 120 + 30 − 55 + 15 = R$ 110 mi.'],r:'FCO de R$ 110 mi (conversão de 91,7% do lucro em caixa operacional).'},
   {e:'Com o FCO acima de R$ 110 mi e CAPEX de R$ 45 mi no mesmo ano, qual o Fluxo de Caixa Livre (FCL)?',passos:['FCL = FCO − CAPEX = 110 − 45 = R$ 65 mi.'],r:'FCL de R$ 65 mi disponível para reduzir dívida, pagar dividendos ou recomprar ações.'}
  ],
  exercicios:[
   {q:'Por que o aumento repentino da conta de clientes (recebíveis) pode derrubar o caixa mesmo com lucro recorde?',r:'Porque a venda foi reconhecida na DRE por competência, mas o dinheiro ainda não foi pago pelo cliente, gerando necessidade de capital de giro.'},
   {q:'Qual a diferença entre CAPEX e despesa operacional?',r:'Despesa operacional é consumida no próprio período para tocar o negócio; CAPEX é investimento em ativos de longo prazo (máquinas, fábricas, data centers) que entram no balanço e são depreciados aos poucos.'},
   {q:'O que significa uma empresa com FCO negativo por vários anos seguidos mesmo reportando lucro líquido positivo?',r:'Alerta grave de qualidade de lucro: pode haver capital de giro mal gerido, reconhecimento agressivo de receita ou itens não caixa sustentando o resultado contábil.'}
  ],
  resumo:['DRE mede competência; Balanço mostra estoque de ativos e passivos; DFC mede dinheiro real.','Ativo = Passivo + Patrimônio Líquido sempre fecha.','FCL = FCO − CAPEX revela o que sobra para o acionista e para pagar dívidas.','Compare lucro e FCO em janelas de vários anos para detectar distorções.'],
  refs:['graham','damodaran','buffett']
 },
 'fundamentos-margem':{
  horas:'2 h',
  objetivos:['Calcular e interpretar margem bruta, margem EBITDA, margem EBIT e margem líquida','Distinguir ROE de ROIC e entender como a dívida infla artificialmente o ROE','Avaliar vantagens competitivas e poder de precificação por meio da estabilidade das margens','Identificar compressão de margens causada por custos, alavancagem operacional ou concorrência'],
  prereq:'Balanço Patrimonial, DRE e Fluxo de Caixa (Fundamentos).',
  secoes:[
   {t:'1. A escada das margens na DRE',p:[
    'As margens mostram quanto sobra de cada R$ 100,00 de receita em cada etapa do negócio. A margem bruta (Lucro Bruto ÷ Receita Líquida) revela o poder de precificação e o custo direto de produção ou compra. Empresas com marcas fortes, software ou propriedade intelectual costumam sustentar margens brutas altas e estáveis.',
    'A margem EBITDA mostra o resultado operacional antes de juros, impostos, depreciação e amortização, sendo útil para comparar empresas de setores intensivos em capital. Já a margem EBIT (operacional) desconta a depreciação, aproximando melhor a realidade econômica de negócios que precisam repor máquinas ou servidores com frequência. Por fim, a margem líquida mostra o que resta após resultado financeiro e impostos.'
   ],tabela:{cab:['Margem','Fórmula','O que testa'],linhas:[['Bruta','Lucro Bruto ÷ Receita','Poder de preço e custo direto'],['EBITDA','EBITDA ÷ Receita','Eficiência operacional antes do CAPEX'],['EBIT','EBIT ÷ Receita','Rentabilidade operacional real'],['Líquida','Lucro Líquido ÷ Receita','Resultado final ao acionista']]}},
   {t:'2. ROE: retorno sobre o patrimônio e efeito da dívida',p:[
    'O ROE (Return on Equity) mede quantos reais de lucro líquido a empresa gera para cada R$ 100,00 de Patrimônio Líquido dos acionistas. Ele pode ser decomposto pela identidade de DuPont em três motores: margem líquida × giro do ativo × alavancagem financeira.',
    'Essa decomposição é crucial para evitar armadilhas: duas empresas podem exibir ROE de 25%, mas uma alcança isso com margens altas e caixa líquido, enquanto a outra depende de endividamento altíssimo (alavancagem financeira) que encolhe o patrimônio líquido e multiplica o risco numa recessão.'
   ],formula:'ROE = Margem Líquida × (Receita ÷ Ativos) × (Ativos ÷ Patrimônio Líquido)'},
   {t:'3. ROIC: o retorno sobre todo o capital investido',p:[
    'O ROIC (Return on Invested Capital) elimina a distorção da dívida. Ele mede quanto o negócio em si — independente de ser financiado por acionistas ou bancos — gera de lucro operacional após impostos (NOPAT) em relação ao capital total investido na operação (Patrimônio Líquido + Dívida Líquida).',
    'Uma regra prática de criação de valor: uma empresa só constrói valor econômico real quando seu ROIC é consistentemente maior que o custo médio ponderado de capital (WACC). Crescer rápido com ROIC abaixo do custo de capital na verdade destrói valor.'
   ],formula:'ROIC = NOPAT ÷ (Patrimônio Líquido + Dívida Líquida)'},
   {t:'4. Alavancagem operacional e ciclos',p:[
    'Negócios com custos fixos elevados (siderúrgicas, aéreas, data centers, fábricas) sofrem alavancagem operacional: quando a receita sobe um pouco acima do ponto de equilíbrio, a margem explode para cima; quando a receita cai 10% ou 15%, o lucro despenca muito mais rápido.',
    'Por isso, em empresas cíclicas, nunca projete para sempre a margem do pico do ciclo. A análise profissional observa médias de ciclo completo (5 a 10 anos) e compara se a empresa está ganhando ou perdendo margem frente aos concorrentes diretos.'
   ]}
  ],
  resolvidos:[
   {e:'Uma empresa fatura R$ 800 mi, tem EBIT de R$ 160 mi, alíquota efetiva de imposto de 25%, Patrimônio Líquido de R$ 400 mi e Dívida Líquida de R$ 200 mi. Qual o ROIC?',passos:['NOPAT = EBIT × (1 − alíquota) = 160 × 0,75 = R$ 120 mi.','Capital Investido = 400 + 200 = R$ 600 mi.','ROIC = 120 ÷ 600 = 0,20 = 20%.'],r:'ROIC de 20,0% sobre todo o capital operacional investido.'},
   {e:'Empresa A tem margem líquida de 15%, giro 1,0 e alavancagem 1,2. Empresa B tem margem de 5%, giro 1,2 e alavancagem 3,0. Qual o ROE de cada uma?',passos:['ROE A = 15% × 1,0 × 1,2 = 18,0%.','ROE B = 5% × 1,2 × 3,0 = 18,0%.'],r:'Mesmo ROE de 18%, mas qualidade muito superior na Empresa A por depender de margem e não de dívida.'}
  ],
  exercicios:[
   {q:'Por que comparar apenas o ROE entre uma empresa endividada e uma com caixa líquido pode enganar?',r:'Porque a dívida reduz a base de Patrimônio Líquido e alavanca artificialmente o ROE, sem melhorar a rentabilidade operacional do negócio.'},
   {q:'Quando o crescimento de receita de uma empresa destrói valor para o acionista?',r:'Quando o capital novo investido nesse crescimento gera retorno (ROIC) inferior ao custo desse capital (WACC).'},
   {q:'Qual a limitação de olhar apenas a margem EBITDA em setores com alto CAPEX?',r:'Ela ignora a depreciação econômica dos ativos necessários para manter a empresa operando, superestimando a geração real de caixa.'}
  ],
  resumo:['A escada de margens (bruta, EBITDA, EBIT, líquida) localiza onde o lucro é ganho ou perdido.','A fórmula DuPont separa se o ROE vem de margem, giro ou dívida.','ROIC acima do WACC é o principal sinal quantitativo de criação de valor.','Em empresas cíclicas, avalie margens ao longo de um ciclo completo, nunca só no pico.'],
  refs:['buffett','damodaran','graham']
 },
 'fundamentos-divida':{
  horas:'1 h 30',
  objetivos:['Calcular dívida bruta, dívida líquida, Dívida Líquida/EBITDA e cobertura de juros','Avaliar o cronograma de vencimento e o risco de refinanciamento em juros altos','Diferenciar dívida produtiva de dívida que sufoca o caixa operacional','Reconhecer especificidades de alavancagem em bancos, varejistas e utilities'],
  prereq:'Balanço, DRE e margens (Fundamentos).',
  secoes:[
   {t:'1. Dívida bruta versus dívida líquida',p:[
    'A dívida bruta soma todos os empréstimos, financiamentos, debêntures e bonds de curto e longo prazo registrados no balanço. Descontando o caixa e aplicações financeiras de liquidez imediata, chegamos à dívida líquida. Quando o caixa é maior que a dívida bruta, a empresa tem caixa líquido (dívida líquida negativa).',
    'Mesmo em empresas com dívida líquida controlada, olhar o caixa bruto importa: se a empresa tem R$ 10 bi de dívida vencendo nos próximos 12 meses e R$ 2 bi em caixa, ela precisará refinanciar R$ 8 bi no mercado. Se esse vencimento cair num ano de juros altos ou crise de crédito, o custo financeiro dispara.'
   ],formula:'Dívida Líquida = Dívida Bruta − (Caixa e Equivalentes)'},
   {t:'2. Dívida Líquida/EBITDA e cobertura de juros',p:[
    'O índice Dívida Líquida ÷ EBITDA mostra quantos anos de geração operacional de caixa seriam necessários para quitar toda a dívida líquida, ignorando impostos e CAPEX. Em empresas não financeiras, valores abaixo de 1,5x costumam ser confortáveis; entre 2,5x e 3,5x exigem monitoramento; acima de 4,0x costumam gerar alerta de risco financeiro.',
    'O segundo indicador essencial é a cobertura de juros: EBIT ÷ Despesas Financeiras Líquidas. Ele responde diretamente se o lucro operacional paga com folga os juros do período. Em ciclos de Selic ou Fed Funds elevados, empresas que tinham dívida líquida/EBITDA aceitável podem ver a cobertura de juros cair para perto de 1,0x, esmagando o lucro líquido.'
   ],tabela:{cab:['Faixa DL / EBITDA','Leitura geral (não financeiras)','Cuidado principal'],linhas:[['< 1,0x ou caixa líquido','Conservadora','Eficiência na alocação do caixa'],['1,0x a 2,5x','Moderada / saudável','Cronograma de vencimentos'],['2,5x a 3,5x','Atenção','Exposição a juros e ciclo'],['> 3,5x','Alavancada','Risco de covenants e diluição']]}},
   {t:'3. Covenants, moeda da dívida e risco de descasamento',p:[
    'Contratos de dívida costumam trazer cláusulas restritivas (covenants) que obrigam a empresa a manter a Dívida Líquida/EBITDA abaixo de um teto (por exemplo, 3,5x). Se o indicador fura esse limite por queda temporária no EBITDA, os credores podem exigir amortização antecipada ou renegociar taxas muito mais altas.',
    'Também verifique a moeda da dívida. Uma empresa brasileira que fatura apenas em reais e contrai dívida em dólar sem hedge sofre duplo golpe em crises: a moeda sobe, multiplicando o tamanho da dívida no balanço, ao mesmo tempo em que a economia local desacelera.'
   ]},
   {t:'4. Exceções setoriais importantes',p:[
    'Nunca aplique Dívida Líquida/EBITDA a bancos e seguradoras: para instituições financeiras, o dinheiro é a própria matéria-prima, e o que importa é o índice de Basileia, qualidade da carteira de crédito e inadimplência. Já empresas reguladas de transmissão de energia ou saneamento conseguem carregar dívida líquida/EBITDA mais alta (3,0x a 4,0x) com segurança por terem receitas muito previsíveis e contratos longos corrigidos pela inflação.'
   ]}
  ],
  resolvidos:[
   {e:'Empresa tem dívida de curto prazo de R$ 300 mi, longo prazo de R$ 1,2 bi, caixa de R$ 400 mi e EBITDA de R$ 500 mi. Qual a dívida líquida e a alavancagem?',passos:['Dívida bruta: 300 + 1.200 = R$ 1.500 mi.','Dívida líquida: 1.500 − 400 = R$ 1.100 mi.','DL / EBITDA: 1.100 ÷ 500 = 2,2x.'],r:'Alavancagem moderada de 2,2x EBITDA; o caixa de R$ 400 mi cobre o vencimento de curto prazo de R$ 300 mi.'},
   {e:'Com EBIT de R$ 240 mi e despesas financeiras de R$ 120 mi, qual a cobertura de juros?',passos:['Cobertura = 240 ÷ 120 = 2,0x.'],r:'Cobertura de 2,0x — folga apertada caso o juro suba ou o EBIT caia em um ciclo fraco.'}
  ],
  exercicios:[
   {q:'Por que uma dívida de 2,5x EBITDA é mais arriscada numa siderúrgica cíclica do que numa transmissora de energia?',r:'Porque o EBITDA da siderúrgica pode cair pela metade numa desaceleração global, fazendo o índice dobrar de 2,5x para 5,0x rapidamente, enquanto a transmissora tem receita contratada e previsível.'},
   {q:'O que é risco de refinanciamento?',r:'É o risco de a empresa não ter caixa próprio para pagar dívidas vencendo no curto prazo e precisar emitir novas dívidas em um momento de juros altos ou crédito fechado.'},
   {q:'Por que não usamos Dívida Líquida/EBITDA para analisar bancos?',r:'Porque depósitos e captações são o insumo operacional do banco; a solidez é avaliada por capital regulatório (Basileia), liquidez e qualidade do crédito.'}
  ],
  resumo:['Dívida líquida mostra o peso real após o caixa, mas o cronograma de curto prazo mede o risco imediato.','DL/EBITDA e cobertura de juros devem ser lidos em conjunto.','Covenants e dívida em moeda estrangeira sem hedge ampliam o risco em crises.','Setores regulados toleram mais dívida; cíclicas exigem caixa conservador; bancos usam Basileia.'],
  refs:['graham','damodaran']
 },
 'fundamentos-valuation':{
  horas:'2 h',
  objetivos:['Distinguir preço de valor intrínseco e calcular margem de segurança corretamente','Interpretar P/L, P/VP, EV/EBITDA e Dividend Yield com suas limitações','Entender a diferença entre margem de segurança e upside potencial','Evitar armadilhas de valor (value traps) em múltiplos aparentemente baratos'],
  prereq:'Balanço, margens e endividamento (Fundamentos).',
  secoes:[
   {t:'1. Preço é o que você paga; valor é o que você leva',p:[
    'A cotação em tela é apenas o preço negociado na última transação. O valuation busca estimar quanto o negócio vale economicamente com base na sua capacidade futura de gerar caixa, ajustada pelo risco. Quando o preço de mercado está significativamente abaixo desse valor estimado, surge a margem de segurança de Benjamin Graham.',
    'Um erro matemático recorrente é confundir margem de segurança com upside potencial. A margem de segurança mede o desconto em relação ao valor justo: (Preço Justo − Preço Atual) ÷ Preço Justo. Já o upside potencial mede quanto a ação precisaria subir para chegar ao valor justo: (Preço Justo − Preço Atual) ÷ Preço Atual. Se o preço justo é R$ 100 e a ação custa R$ 70, a margem de segurança é 30%, mas o upside potencial é +42,9%.'
   ],formula:'Margem de Segurança = (PJ − P) ÷ PJ  |  Upside Potencial = (PJ − P) ÷ P'},
   {t:'2. Os múltiplos mais usados e quando cada um falha',p:[
    'O P/L (Preço ÷ Lucro por ação) mostra em quantos anos o lucro atual pagaria o investimento, se constante. Ele falha quando o lucro está distorcido por itens não recorrentes, prejuízo ou pico de ciclo de commodities. O P/VP (Preço ÷ Valor Patrimonial) é útil para bancos e empresas ricas em ativos tangíveis, mas perde força em empresas de tecnologia e serviços cuja riqueza está em marca e código.',
    'O EV/EBITDA compara o valor total da empresa (Valor de Mercado + Dívida Líquida = Enterprise Value) com a geração operacional antes de juros e impostos. É superior ao P/L para comparar empresas com diferentes níveis de dívida, mas ainda precisa ser olhado junto com o CAPEX necessário.'
   ],tabela:{cab:['Múltiplo','Melhor uso','Principal limitação'],linhas:[['P/L','Empresas maduras e estáveis','Distorcido por dívida e não recorrentes'],['P/VP','Bancos e seguradoras','Ignora intangíveis e retorno do ativo'],['EV/EBITDA','Indústrias e comparação c/ dívida','Ignora CAPEX e imposto'],['Dividend Yield','Vacas leiteiras e FIIs','Dividendos extraordinários não se repetem']]}},
   {t:'3. O preço justo de Graham e o preço teto de Bazin',p:[
    'Benjamin Graham propôs uma heurística didática muito difundida: √(22,5 × LPA × VPA), baseada na ideia de que uma empresa defensiva não deveria ser comprada acima de P/L de 15 e P/VP de 1,5 (15 × 1,5 = 22,5). Ela serve como filtro inicial conservador para empresas lucrativas com ativos relevantes, mas falha em companhias de alto crescimento leve em capital ou bancos muito alavancados.',
    'Já Décio Bazin propôs o preço teto por dividendos: dividendo médio por ação dos últimos anos dividido por 0,06 (exigindo 6% ao ano de retorno em proventos). Ambos são atalhos pedagógicos que ajudam a criar disciplina, mas nunca substituem o estudo do fluxo de caixa e da qualidade do negócio.'
   ],formula:'Graham: √(22,5 × LPA × VPA)  |  Bazin: Dividendo médio ÷ 0,06'},
   {t:'4. Armadilha de valor (value trap)',p:[
    'A maior armadilha do iniciante é comprar uma ação só porque ela negocia a P/L 4x ou Dividend Yield de 15%. Muitas vezes o mercado está olhando para a frente e precificando uma queda futura no lucro, perda estrutural de clientes, dívida crescente ou corte inevitável de dividendos. Um múltiplo só é realmente barato se o lucro e o caixa futuros forem sustentáveis ou crescerem.'
   ]}
  ],
  resolvidos:[
   {e:'Uma ação custa R$ 60,00 e seu preço justo estimado é R$ 80,00. Qual a margem de segurança e qual o upside potencial?',passos:['Diferença: 80,00 − 60,00 = R$ 20,00.','Margem de segurança: 20,00 ÷ 80,00 = 25,0%.','Upside potencial: 20,00 ÷ 60,00 = 33,3%.'],r:'Margem de segurança de 25,0% e upside potencial de +33,3%.'},
   {e:'Uma empresa madura tem LPA de R$ 4,00 e VPA de R$ 25,00. Qual a referência da fórmula de Graham?',passos:['Produto: 22,5 × 4,00 × 25,00 = 2.250.','Raiz quadrada: √2.250 = R$ 47,43.'],r:'Referência de Graham de R$ 47,43 por ação (lembrando tratar-se de heurística e não verdade absoluta).'}
  ],
  exercicios:[
   {q:'Por que o EV/EBITDA costuma ser melhor que o P/L para comparar duas empresas do mesmo setor com dívidas muito diferentes?',r:'Porque o EV soma a dívida líquida ao valor de mercado e o EBITDA vem antes dos juros, colocando as duas empresas na mesma régua de estrutura de capital.'},
   {q:'Se o preço justo é R$ 50 e a ação negocia a R$ 40, a margem de segurança é 25%?',r:'Não. 25% é o upside potencial (10 ÷ 40). A margem de segurança é (50 − 40) ÷ 50 = 20%.'},
   {q:'Qual o risco de confiar em Dividend Yield alto dos últimos 12 meses?',r:'O rendimento passado pode incluir proventos extraordinários ou preceder uma queda forte de lucros que levará ao corte dos dividendos futuros.'}
  ],
  resumo:['Margem de segurança usa o preço justo no denominador; upside usa o preço atual.','Cada múltiplo resolve um problema e esconde outro — combine sempre com fluxo de caixa.','Fórmulas de Graham e Bazin são filtros didáticos, não oráculos universais.','Barato no passado pode ser armadilha de valor se o lucro futuro encolher.'],
  refs:['graham','bazin','damodaran']
 },
 'valuation-dcf':{
  horas:'2 h 30',
  objetivos:['Estruturar um Fluxo de Caixa Descontado (DCF) do fluxo operacional até o valor por ação','Calcular e interpretar WACC, custo do capital próprio (CAPM) e valor terminal','Separar Enterprise Value de Equity Value ajustando pela dívida líquida','Identificar os erros que mais distorcem um DCF: perpetuidade otimista e premissas irreais'],
  prereq:'Fundamentos de balanço, margens, dívida e múltiplos (Fundamentos).',
  secoes:[
   {t:'1. A lógica do valor intrínseco pelo caixa futuro',p:[
    'No método do Fluxo de Caixa Descontado (DCF), uma empresa vale exatamente a soma de todo o dinheiro livre que ela vai gerar para seus donos daqui para a frente, trazido a valor presente por uma taxa que reflita o risco e o custo de oportunidade do dinheiro no tempo. Um real recebido daqui a cinco anos vale menos do que um real recebido hoje.',
    'O fluxo mais usado para avaliar a empresa inteira é o FCFF (Free Cash Flow to the Firm), que mede o caixa operacional gerado antes do pagamento de juros, descontado pelo CAPEX e pela variação do capital de giro. Esse fluxo é descontado pelo WACC (Custo Médio Ponderado de Capital) para encontrar o valor total da operação (Enterprise Value).'
   ],formula:'EV = Σ [FCFF_t ÷ (1 + WACC)^t] + [Valor Terminal ÷ (1 + WACC)^n]'},
   {t:'2. WACC e custo do capital próprio (CAPM)',p:[
    'O WACC pondera quanto custa se financiar com acionistas (Ke) e com dívida líquida de benefício fiscal (Kd × (1 − T)). O custo do capital próprio (Ke) é tradicionalmente estimado pelo modelo CAPM: taxa livre de risco (Rf, como títulos soberanos longos) mais o Beta da ação multiplicado pelo prêmio de risco de mercado (ERP).',
    'Quanto mais altos os juros longos da economia, maior a taxa de desconto e menor o valor presente dos fluxos futuros — principalmente em empresas de crescimento cujos maiores lucros estão concentrados muitos anos à frente. Isso explica por que altas nas Treasuries ou nos juros reais costumam pressionar ações de tecnologia.'
   ],formula:'Ke = Rf + β × ERP  |  WACC = (E/V × Ke) + (D/V × Kd × (1 − T))'},
   {t:'3. Valor terminal e a armadilha da perpetuidade',p:[
    'Não é prático projetar cada ano até o infinito. Por isso projetam-se explicitamente entre 5 e 10 anos e resume-se o restante no Valor Terminal usando o modelo de crescimento perpétuo de Gordon: FCFF_(n+1) ÷ (WACC − g).',
    'O cuidado crítico aqui é que a taxa de crescimento perpétuo (g) nunca pode superar no longo prazo o crescimento nominal da economia em que a empresa atua. Como o Valor Terminal costuma responder por 55% a 75% do valor total do DCF, alterar g em apenas meio ponto percentual ou o WACC em 1 ponto percentual pode mudar o preço justo em 20% a 35%.'
   ],formula:'Valor Terminal = FCFF_n × (1 + g) ÷ (WACC − g)'},
   {t:'4. Do Enterprise Value ao preço justo por ação',p:[
    'O valor presente dos FCFFs entrega o Enterprise Value (EV), que pertence tanto a acionistas quanto a credores. Para chegar ao valor que pertence apenas ao acionista (Equity Value), subtraímos a dívida líquida (ou somamos o caixa líquido) e outros compromissos semelhantes a dívida. Dividindo pelo número de ações diluídas, obtemos o preço justo por ação.'
   ],tabela:{cab:['Etapa do DCF','Cuidado obrigatório'],linhas:[['Projeção de FCFF','Alinhar crescimento com reinvestimento (ROIC)'],['WACC','Usar a mesma moeda do fluxo (R$ com juros em R$)'],['Valor Terminal','Manter g <= crescimento nominal da economia'],['Ponte para Equity','Descontar dívida líquida e minoritários']]}}
  ],
  resolvidos:[
   {e:'Empresa gera FCFF de R$ 100 mi hoje e projeta crescer 8% ao ano nos próximos 3 anos. Com WACC de 12% e crescimento perpétuo g = 3%, qual o EV?',passos:['Ano 1: 108,0 ÷ 1,12 = R$ 96,4 mi.','Ano 2: 116,64 ÷ 1,12² = R$ 93,0 mi.','Ano 3: 125,97 ÷ 1,12³ = R$ 89,7 mi.','Valor Terminal no ano 3: (125,97 × 1,03) ÷ (0,12 − 0,03) = 1.441,66 mi.','VT trazido a hoje: 1.441,66 ÷ 1,12³ = R$ 1.026,1 mi.','EV total = 96,4 + 93,0 + 89,7 + 1.026,1 = R$ 1.305,2 mi.'],r:'Enterprise Value estimado de R$ 1.305,2 mi (78,6% vindo do Valor Terminal).'},
   {e:'Com EV de R$ 1.305,2 mi, dívida líquida de R$ 205,2 mi e 50 milhões de ações diluídas, qual o preço justo por ação?',passos:['Equity Value = 1.305,2 − 205,2 = R$ 1.100,0 mi.','Preço justo por ação = 1.100,0 ÷ 50 = R$ 22,00.'],r:'Preço justo estimado de R$ 22,00 por ação.'}
  ],
  exercicios:[
   {q:'Por que misturar fluxos de caixa em dólares com WACC calculado a partir da taxa Selic invalida o DCF?',r:'Porque viola a consistência de moeda: a inflação embutida na taxa de desconto precisa ser da mesma moeda em que o fluxo foi projetado.'},
   {q:'Por que ações de crescimento sofrem mais quando os juros longos sobem?',r:'Porque a maior parte do seu valor está em fluxos distantes e no valor terminal, que são exponencialmente mais sensíveis ao denominador (1 + WACC)^t.'},
   {q:'O que acontece com o Valor Terminal de Gordon se você coloca g igual ou maior que o WACC?',r:'A fórmula explode para infinito ou fica negativa, perdendo completamente qualquer significado econômico.'},
   {q:'Qual a ponte entre Enterprise Value e Equity Value?',r:'Subtrair a dívida líquida (ou somar o caixa líquido) e ajustar por participações minoritárias antes de dividir pelo número de ações diluídas.'}
  ],
  resumo:['DCF traz fluxos de caixa livres futuros a valor presente usando taxa coerente com o risco.','Nunca misture moeda do fluxo com moeda da taxa de desconto.','O Valor Terminal costuma dominar o resultado: seja conservador no g perpétuo.','EV pertence a acionistas e credores; subtraia a dívida líquida para achar o valor do acionista.'],
  refs:['damodaran','buffett']
 },
 'valuation-multiplos':{
  horas:'1 h 30',
  objetivos:['Selecionar pares comparáveis realmente equivalentes antes de usar valuation relativo','Relacionar múltiplos justos aos fundamentos de crescimento, retorno (ROIC) e risco','Identificar quando EV/EBITDA, EV/EBIT, P/L e EV/Receita são adequados ou enganosos','Combinar múltiplos com histórico próprio da empresa (bandas de valuation)'],
  prereq:'Valuation básico e DCF (Fundamentos e Valuation).',
  secoes:[
   {t:'1. Valuation relativo: como escolher bons pares',p:[
    'O valuation por múltiplos compara o preço de um ativo ao preço que o mercado está pagando por empresas parecidas. O segredo não está na divisão, mas na escolha dos pares. Duas varejistas não são comparáveis se uma vende alimentos com margem líquida de 3% e a outra vende software com margem de 25%, ou se uma tem caixa líquido e a outra carrega 3,5x de dívida.',
    'Na prática, toda comparação relativa deve ser controlada por três variáveis econômicas: taxa de crescimento esperado, rentabilidade sobre o capital (ROE ou ROIC) e perfil de risco (alavancagem e previsibilidade de receita).'
   ]},
   {t:'2. A ponte entre DCF e múltiplos',p:[
    'Múltiplos não existem desligados do DCF; eles são apenas versões resumidas dele. Numa empresa estável em perpetuidade, o múltiplo P/L justo depende diretamente do payout, da taxa de crescimento (g) e do custo do capital próprio (Ke). Por isso empresas que crescem mais e têm ROIC alto merecem negociar a múltiplos mais altos.',
    'Um erro clássico é achar que uma ação a P/L 25x está cara contra outra a P/L 10x sem conferir crescimento e retorno. O indicador PEG (P/L ÷ crescimento anual esperado do lucro) ajuda a suavizar essa distorção em empresas de crescimento, embora falhe quando o crescimento é temporário ou próximo de zero.'
   ],formula:'P/L justo (Gordon) = Payout ÷ (Ke − g)  |  PEG = (P/L) ÷ Crescimento % anual'},
   {t:'3. Bandas históricas de múltiplos',p:[
    'Comparar uma empresa com o próprio histórico de 5 a 10 anos ajuda a perceber se o mercado está otimista ou pessimista demais frente à média habitual. Uma companhia que historicamente negocia entre 12x e 18x P/L e cai para 9x por um ruído passageiro merece investigação — desde que os fundamentos estruturais (margens, vantagem competitiva e dívida) não tenham piorado.'
   ],tabela:{cab:['Múltiplo relativo','Setor típico','Ponto cego'],linhas:[['EV/EBITDA','Indústria, logística, varejo','Ignora diferença de CAPEX'],['EV/EBIT','Negócios intensivos em ativo','Impactado por depreciação contábil'],['EV/Receita','Software em crescimento / pré-lucro','Ignora se o negócio gera margem'],['P/FFO','FIIs / REITs','Exige conferir alavancagem e vacância']]}},
   {t:'4. Cuidado com comparativos de bolha',p:[
    'O ponto fraco do valuation relativo é que ele só diz se a ação está barata em relação às vizinhas — se o setor inteiro estiver em bolha, a ação mais barata do grupo ainda pode cair 50% quando a euforia passar. Por isso o profissional usa múltiplos para triagem e comparação, mas valida o preço com DCF ou cenários de geração de caixa.'
   ]}
  ],
  resolvidos:[
   {e:'Empresa madura distribui 60% do lucro (payout = 0,60), cresce 4% ao ano e tem custo de capital próprio de 12%. Qual o P/L justo teórico?',passos:['P/L justo = 0,60 ÷ (0,12 − 0,04) = 0,60 ÷ 0,08 = 7,5x.'],r:'P/L justo teórico de 7,5x sob essas premissas estáveis.'},
   {e:'Ação X negocia a P/L 22x e cresce lucro a 22% ao ano. Ação Y negocia a P/L 12x e cresce 6% ao ano. Qual o PEG de cada uma?',passos:['PEG X = 22 ÷ 22 = 1,0.','PEG Y = 12 ÷ 6 = 2,0.'],r:'Ajustando pelo crescimento, a Ação X (PEG 1,0) exige menos crescimento extra do que a Ação Y (PEG 2,0).'}
  ],
  exercicios:[
   {q:'Por que comparar duas empresas pelo múltiplo P/L sem ajustar por dívida pode distorcer a conclusão?',r:'Porque uma empresa mais alavancada pode ter lucro líquido inflado em períodos de juros baixos ou esmagado em juros altos, além de carregar maior risco financeiro.'},
   {q:'Quando o múltiplo EV/Receita costuma ser usado e qual seu risco?',r:'Em empresas jovens ou de software ainda sem lucro operacional maduro. O risco é ignorar se a empresa terá margem líquida e geração de caixa sustentáveis no futuro.'},
   {q:'O que acontece com o P/L justo de uma empresa quando os juros sobem e o crescimento esperado cai?',r:'Sofre dupla compressão: o denominador (Ke − g) aumenta, derrubando fortemente o múltiplo justo.'}
  ],
  resumo:['Múltiplos só funcionam com pares realmente parecidos em crescimento, retorno e risco.','O P/L justo nasce diretamente da relação entre payout, custo de capital e crescimento.','Bandas históricas mostram otimismo ou pessimismo extremo frente ao próprio passado.','Valuation relativo não protege contra bolhas setoriais inteiras — valide com caixa.'],
  refs:['damodaran','graham']
 },
 'valuation-bancos-reits':{
  horas:'2 h',
  objetivos:['Explicar por que DCF tradicional (FCFF) e EV/EBITDA não funcionam em bancos e seguradoras','Aplicar o modelo de Gordon / P/VP justo baseado em ROE, crescimento e custo de capital próprio','Avaliar FIIs e REITs usando FFO, AFFO, cap rate e prêmio sobre juros reais (NTN-B)','Reconhecer distorções de vacância, alavancagem e qualidade da carteira de crédito'],
  prereq:'DCF e Valuation por múltiplos (Valuation).',
  secoes:[
   {t:'1. Por que bancos quebram o DCF tradicional',p:[
    'Em uma indústria ou varejista, a dívida é uma escolha de financiamento separada da operação: você calcula o fluxo operacional sem juros (FCFF) e depois subtrai a dívida líquida. Em um banco, dinheiro, depósitos e dívida são a própria matéria-prima do produto. Tentar separar capital de giro operacional de dívida financeira ou calcular EV/EBITDA para um banco não faz sentido econômico.',
    'Por isso, instituições financeiras são avaliadas na ótica do acionista (Equity), com foco no Patrimônio Líquido, no ROE sustentável, na qualidade da carteira de crédito (inadimplência e provisões/PDD), na eficiência operacional e no índice de Basileia (capital regulatório mínimo).'
   ]},
   {t:'2. A fórmula do P/VP justo para bancos e seguradoras',p:[
    'O valor de um banco está diretamente ligado à relação entre seu ROE sustentável e seu custo de capital próprio (Ke). Se um banco entrega ROE igual ao Ke, ele merece negociar perto de 1,0 vez o seu Valor Patrimonial (P/VP = 1,0x). Se consegue sustentar ROE bem acima do Ke, gera valor acima do custo de oportunidade e merece negociar acima de 1,0x.',
    'A fórmula de Gordon adaptada para o patrimônio expressa essa relação com clareza: P/VP justo = (ROE − g) ÷ (Ke − g). Esse cálculo explica por que dois bancos podem negociar a múltiplos de P/VP completamente diferentes sem que o mais alto esteja necessariamente caro.'
   ],formula:'P/VP justo = (ROE − g) ÷ (Ke − g)'},
   {t:'3. Como avaliar FIIs e REITs: FFO, AFFO e cap rate',p:[
    'Fundos Imobiliários (FIIs) no Brasil e REITs nos EUA não devem ser avaliados pelo lucro líquido contábil, porque a depreciação dos imóveis ou reavaliações de laudo distorcem o resultado sem mexer no caixa real. A métrica correta de geração operacional recorrente é o FFO (Funds From Operations), e sua versão mais conservadora é o AFFO (Adjusted FFO), que desconta o CAPEX recorrente de manutenção dos imóveis.',
    'No valuation imobiliário físico e de tijolo, também usamos o cap rate (taxa de capitalização): NOI (receita operacional líquida de aluguéis menos custos do imóvel) dividido pelo valor de mercado do imóvel. Sempre compare o cap rate e o dividend yield do FII com o juro real dos títulos públicos indexados à inflação (NTN-B / Tesouro IPCA+): esse diferencial é o prêmio de risco imobiliário.'
   ],tabela:{cab:['Classe de ativo','Métrica principal','Comparação obrigatória'],linhas:[['Bancos e seguradoras','P/VP justo, ROE, Basileia, PDD','ROE sustentável vs. Ke'],['FIIs de tijolo / REITs','P/VP, FFO/AFFO, Cap Rate','Spread sobre NTN-B / IPCA+'],['FIIs de papel (CRI)','P/VP, taxa média, LTV, risco','Prêmio de crédito e indexador'],['Empresas industriais','FCFF, EV/EBITDA, ROIC','ROIC vs. WACC']]}},
   {t:'4. Cuidados práticos na leitura setorial',p:[
    'Em bancos, um ROE temporariamente alto acompanhado de provisões baixas demais pode esconder uma onda futura de inadimplência. Em FIIs, um dividend yield aparentemente gigante pode refletir ganho de capital não recorrente ou desconto severo por vacância e risco de crédito em algum devedor grande. Sempre confira a recorrência do rendimento e a diversificação dos contratos.'
   ]}
  ],
  resolvidos:[
   {e:'Banco A tem ROE sustentável de 18% e Banco B tem ROE de 11%. Ambos crescem g = 5% ao ano e têm Ke = 14%. Qual o P/VP justo teórico de cada um?',passos:['Banco A: (0,18 − 0,05) ÷ (0,14 − 0,05) = 0,13 ÷ 0,09 = 1,44x.','Banco B: (0,11 − 0,05) ÷ (0,14 − 0,05) = 0,06 ÷ 0,09 = 0,67x.'],r:'Banco A merece negociar a 1,44x VP; Banco B justifica desconto (0,67x VP) por render abaixo do custo de capital.'},
   {e:'Um galpão logístico gera NOI anual de R$ 8,5 mi e é negociado por R$ 100 mi. Se a NTN-B longa paga IPCA + 6,2%, qual o cap rate e o spread?',passos:['Cap rate = 8,5 ÷ 100 = 8,5% ao ano.','Spread sobre NTN-B = 8,5% − 6,2% = +2,3 p.p.'],r:'Cap rate de 8,5% ao ano, oferecendo prêmio real de 2,3 p.p. sobre o título público.'}
  ],
  exercicios:[
   {q:'Por que nunca devemos usar EV/EBITDA para avaliar um banco?',r:'Porque no banco a dívida é insumo operacional e os juros compõem a própria receita e custo do negócio, tornando o EBITDA sem sentido econômico.'},
   {q:'Quando um banco merece negociar abaixo de 1,0x P/VP segundo a fórmula de Gordon?',r:'Quando o seu ROE sustentável é inferior ao custo do capital próprio (Ke), destruindo valor econômico em relação ao que o acionista exige.'},
   {q:'Qual a diferença entre FFO e AFFO na análise de REITs e FIIs?',r:'O AFFO parte do FFO e desconta os gastos recorrentes de manutenção e adequação dos imóveis, aproximando melhor o caixa realmente distribuível.'}
  ],
  resumo:['Bancos exigem ótica Equity: P/VP justo, ROE vs. Ke, inadimplência e Basileia.','Se ROE > Ke, o P/VP justo supera 1,0x; se ROE < Ke, justifica desconto.','FIIs e REITs são medidos por FFO, AFFO, cap rate e prêmio sobre o juro real.','Desconfie de yields altos sem checar recorrência, vacância e risco de crédito.'],
  refs:['damodaran','graham']
 },
 'valuation-sensibilidade':{
  horas:'1 h 30',
  objetivos:['Construir cenários pessimista, base e otimista com premissas explícitas e rastreáveis','Montar e ler uma matriz de sensibilidade variando WACC e crescimento perpétuo (g)','Separar o que é fato histórico, o que é cálculo e o que é opinião ou premissa','Tomar decisões usando faixas de valor justo em vez de um número único ilusório'],
  prereq:'DCF, múltiplos e valuation setorial (Valuation).',
  secoes:[
   {t:'1. Por que um preço justo único é uma ilusão',p:[
    'Um modelo com duas casas decimais transmite falsa sensação de precisão científica. Na vida real, o preço justo de uma empresa nunca é um número exato como R$ 43,72 — ele é uma faixa de probabilidades. Pequenas alterações em juros futuros, margens operacionais ou ritmo de crescimento movem drasticamente o resultado.',
    'Por isso analistas institucionais nunca entregam um único valor: constroem uma matriz de sensibilidade e três cenários completos (pessimista, base e otimista), deixando claro quais suposições sustentam cada ponta.'
   ]},
   {t:'2. Como montar três cenários coerentes',p:[
    'Os cenários não devem mudar apenas um número aleatório para cima ou para baixo; eles devem contar histórias econômicas consistentes. No cenário pessimista, menor crescimento de receita costuma vir junto com compressão de margens e maior taxa de desconto (maior percepção de risco). No otimista, maior escala operacional costuma ajudar margens, mas ainda respeitando tetos econômicos realistas.',
    'Também é obrigatório separar três camadas no seu relatório de pesquisa: fatos verificados (balanço, cotação, dívida), cálculos objetivos (razões, DCF dado o input) e premissas (crescimento futuro, margem terminal, WACC). Isso impede que uma opinião disfarçada passe por verdade absoluta.'
   ],tabela:{cab:['Cenário','Premissas típicas','Papel na decisão'],linhas:[['Pessimista','Crescimento menor, margem pressionada, WACC alto','Testar risco de perda permanente'],['Base','Continuidade provável com moderação gradual','Referência central da tese'],['Otimista','Execução forte e alavancagem operacional','Avaliar potencial de ganho']]}},
   {t:'3. Matriz de sensibilidade (WACC × g)',p:[
    'A tabela de sensibilidade cruza duas variáveis críticas do valuation — em geral WACC nas linhas e crescimento perpétuo (g) nas colunas — mostrando em cada célula o preço justo correspondente. Se o preço atual do mercado está abaixo até mesmo das células mais conservadoras da matriz, a margem de segurança é robusta.',
    'Se, ao contrário, o preço atual só se justifica nas células mais agressivas (WACC baixo e crescimento alto), o ativo exige execução perfeita e não oferece proteção contra surpresas negativas.'
   ],formula:'Faixa de valor = [Preço Pessimista ; Preço Otimista]  |  Decisão exige folga sobre o cenário base'},
   {t:'4. Engenharia reversa do valuation',p:[
    'Em vez de tentar adivinhar o futuro, você pode fazer o caminho inverso (Reverse DCF): partir do preço que o mercado está cobrando hoje e perguntar quanto crescimento e margem a empresa precisa entregar nos próximos anos para justificar esse preço. Isso costuma ser muito mais esclarecedor do que brigar para acertar uma premissa exata.'
   ]}
  ],
  resolvidos:[
   {e:'Considere um fluxo perpétuo simplificado de FCFF próximo ano = R$ 100 mi e 10 milhões de ações (sem dívida). Calcule o preço justo para WACC de 10% e 12%, cruzando com g de 2% e 3%.',passos:['WACC 10%, g 2%: 100 ÷ (0,10 − 0,02) = R$ 1.250 mi → R$ 125,00/ação.','WACC 10%, g 3%: 100 ÷ (0,10 − 0,03) = R$ 1.428,6 mi → R$ 142,86/ação.','WACC 12%, g 2%: 100 ÷ (0,12 − 0,02) = R$ 1.000 mi → R$ 100,00/ação.','WACC 12%, g 3%: 100 ÷ (0,12 − 0,03) = R$ 1.111,1 mi → R$ 111,11/ação.'],r:'Apenas 2 p.p. no WACC e 1 p.p. em g abrem uma faixa de R$ 100,00 a R$ 142,86 (+42,9% de diferença).'},
   {e:'Se a ação acima está cotada a R$ 92,00, qual a leitura de margem de segurança sobre o cenário mais conservador (R$ 100,00)?',passos:['Margem = (100,00 − 92,00) ÷ 100,00 = 8,0%.'],r:'Mesmo no cenário mais conservador da matriz, há margem de segurança positiva de 8,0%.'}
  ],
  exercicios:[
   {q:'Por que devemos apresentar o valuation em faixa (pessimista, base e otimista) em vez de um único preço alvo?',r:'Porque pequenas variações plausíveis de juros e crescimento geram diferenças grandes no preço justo, e o número único cria falsa ilusão de exatidão.'},
   {q:'O que é engenharia reversa do valuation (Reverse DCF)?',r:'É partir da cotação atual do mercado e calcular quais taxas de crescimento e margens já estão embutidas nesse preço.'},
   {q:'Qual a diferença entre fato, cálculo e premissa em uma análise de investimento?',r:'Fato vem do balanço ou cotação oficial; cálculo é a fórmula matemática aplicada; premissa é a hipótese adotada sobre o futuro.'}
  ],
  resumo:['Valor justo é sempre uma faixa de sensibilidade, nunca um número exato.','Cenários pessimista, base e otimista devem contar histórias coerentes entre si.','Matriz WACC × g revela o quanto a tese aguenta erro de estimativa ou juros altos.','O Reverse DCF mostra exatamente o que o mercado já está exigindo no preço atual.'],
  refs:['damodaran','buffett','graham']
 },
 'wyckoff-leis':{
  horas:'2 h',
  objetivos:['Compreender as três leis fundamentais de Richard Wyckoff: Oferta e Demanda, Causa e Efeito, Esforço versus Resultado','Identificar no gráfico quando há absorção de fluxo (alto esforço com pouco resultado)','Associar o conceito de Composite Man à leitura disciplinada de campanhas institucionais','Integrar o ciclo de quatro fases (Acumulação, Alta, Distribuição, Baixa) à leitura de mercado'],
  prereq:'Topos, fundos, pivôs e volume (Análise técnica).',
  secoes:[
   {t:'1. Quem foi Wyckoff e o conceito de Composite Man',p:[
    'No início do século XX, Richard D. Wyckoff estudou a atuação de grandes operadores institucionais e desenvolveu uma metodologia baseada na leitura conjunta de preço e volume. Sua metáfora didática central é o Composite Man (Homem Composto): imagine todos os grandes players institucionais atuando como um único operador estratégico que acumula barato quando o público está assustado e distribui caro quando o público está eufórico.',
    'O objetivo não é adivinhar quem está por trás de cada corretora, mas observar as pegadas deixadas pelo volume real no gráfico — pois instituições não conseguem montar ou desmontar posições gigantescas em um único candle sem deixar rastro.'
   ]},
   {t:'2. Lei 1: Oferta e Demanda',p:[
    'Quando a demanda (compradores agressivos) supera a oferta (vendedores disponíveis), os preços sobem; quando a oferta supera a demanda, os preços caem. Wyckoff mede esse equilíbrio comparando a amplitude dos candles (spread) com o volume de negócios. Uma barra longa de alta com volume crescente e fechamento na máxima indica demanda dominante; uma barra curta que não rompe topo mesmo com volume altíssimo sugere presença de oferta absorvendo compras.'
   ]},
   {t:'3. Lei 2: Causa e Efeito',p:[
    'Para que exista um grande movimento direcional (Efeito), precisa haver antes uma preparação proporcional (Causa). No gráfico, a Causa é construída nas faixas laterais de acumulação ou distribuição. Quanto mais tempo e amplitude de consolidação institucional houver, maior tende a ser o movimento resultante após o rompimento estrutural.',
    'Essa lei protege o trader contra a impaciência: não espere uma alta gigantesca nascendo de uma pausa de apenas três pregões; movimentos longos exigem bases maduras construídas ao longo de semanas ou meses.'
   ],tabela:{cab:['Lei de Wyckoff','Pergunta prática no gráfico','Sinal observado'],linhas:[['Oferta e Demanda','Quem está ganhando a briga agora?','Amplitude dos candles e volume'],['Causa e Efeito','Há base suficiente para um grande movimento?','Duração e largura da lateralização'],['Esforço vs. Resultado','O volume está produzindo deslocamento real?','Divergência entre volume e avanço']]}},
   {t:'4. Lei 3: Esforço versus Resultado',p:[
    'O volume representa o esforço; a variação do preço representa o resultado. Em movimentos saudáveis, esforço e resultado caminham em harmonia (rompimento com volume alto e fechamento firme). Quando há desarmonia — por exemplo, volume recorde na queda, mas o preço para de cair e fecha longe da mínima — estamos diante de possível absorção: alguém grande está absorvendo toda a venda agressiva.',
    'O mesmo vale no topo: volume altíssimo tentando romper uma resistência, mas o preço fecha com pavio superior longo e quase sem avanço líquido indica que a oferta institucional está travando a subida.'
   ]}
  ],
  resolvidos:[
   {e:'Após semanas de queda, um ativo faz um candle de fundo com volume 2,8x acima da média, mas fecha no terço superior com pouca queda líquida frente ao pregão anterior. Qual a leitura de Wyckoff?',passos:['Esforço (volume): muito alto (2,8x a média).','Resultado (avanço vendedor abaixo da mínima anterior): pequeno e rejeitado.','Harmonia: divergência clara entre esforço vendedor e resultado de baixa.'],r:'Indício de absorção institucional (parada preliminar de venda), exigindo confirmação nos candles seguintes.'},
   {e:'Uma ação consolida há 4 meses em uma faixa estreita; outra pausou por apenas 4 pregões. Pela Lei de Causa e Efeito, qual tem potencial estrutural maior?',passos:['Causa da primeira: 4 meses de construção institucional.','Causa da segunda: apenas 4 pregões (ruído curto).'],r:'A consolidação de 4 meses acumulou causa muito maior e tende a gerar um efeito direcional mais relevante.'}
  ],
  exercicios:[
   {q:'Por que grandes instituições costumam operar em faixas laterais em vez de comprar tudo a mercado de uma vez?',r:'Porque comprar um volume gigantesco a mercado dispararia o próprio preço antes de completar a posição, encarecendo demais o preço médio.'},
   {q:'Dê um exemplo clássico de divergência entre Esforço e Resultado em um topo.',r:'Volume muito elevado em uma tentativa de rompimento de resistência, mas o candle tem corpo minúsculo ou pavio superior longo, mostrando oferta absorvendo as compras.'},
   {q:'Quais são as quatro fases clássicas do ciclo de preços segundo Wyckoff?',r:'Acumulação, Tendência de Alta (Markup), Distribuição e Tendência de Baixa (Markdown).'}
  ],
  resumo:['Wyckoff lê a briga real entre compradores e vendedores usando preço e volume juntos.','Oferta e Demanda movem o preço; Causa lateral prepara o Efeito direcional.','Alto esforço (volume) com pouco resultado (deslocamento) denuncia absorção institucional.','O ciclo completo alterna Acumulação, Alta, Distribuição e Baixa.'],
  refs:['wyckoff','murphy']
 },
 'wyckoff-acumulacao':{
  horas:'2 h',
  objetivos:['Reconhecer a anatomia das cinco fases (A, B, C, D e E) de uma acumulação de Wyckoff','Diferenciar Clímax de Venda (SC), Rally Automático (AR) e Teste Secundário (ST)','Avaliar a secagem de oferta durante a Fase B e o teste da Fase C','Aguardar o Sinal de Força (SOS) e o Último Ponto de Suporte (LPS) antes de operar a alta'],
  prereq:'As três leis de Wyckoff (Wyckoff).',
  secoes:[
   {t:'1. Fase A: parar a tendência de baixa anterior',p:[
    'Uma acumulação não começa quando o ativo simplesmente para em um suporte qualquer. A Fase A marca o esgotamento da queda anterior por meio de quatro eventos sequenciais: Suporte Preliminar (PS, primeiros sinais de demanda), Clímax de Venda (SC, queda aguda com volume enorme e pânico), Rally Automático (AR, repique rápido que define o topo da nova faixa lateral) e Teste Secundário (ST, retorno calmo para testar a região do SC com volume bem menor).',
    'A combinação do SC com o AR desenha as fronteiras iniciais da faixa de negociação (Trading Range). Sem essa parada clara, o ativo ainda está em tendência de baixa.'
   ]},
   {t:'2. Fase B: construir a causa',p:[
    'É geralmente a fase mais longa da acumulação. Dentro dos limites do suporte (SC) e da resistência (AR), os grandes participantes absorvem o restante do papel dos vendedores impacientes. A leitura principal da Fase B é o comportamento do volume: picos de venda tendem a perder intensidade e as recuperações começam a mostrar barras de alta mais amplas e com volume mais saudável.'
   ]},
   {t:'3. Fase C: o teste final da oferta',p:[
    'Na Fase C, o mercado realiza um teste decisivo para verificar se ainda existe vendedor disponível antes de iniciar a marcação de alta (Markup). Esse teste frequentemente ocorre como um Spring (falso rompimento rápido abaixo do suporte do Trading Range que volta imediatamente para dentro da faixa), mas em mercados muito fortes pode ocorrer apenas como um fundo mais alto dentro da faixa (sem furar o suporte).'
   ],tabela:{cab:['Fase','Objetivo principal','Eventos típicos'],linhas:[['Fase A','Frear a queda anterior','PS, SC, AR, ST'],['Fase B','Absorver oferta e construir causa','Testes internos e queda de volume vendedor'],['Fase C','Testar oferta residual','Spring (ou teste firme acima do suporte)'],['Fase D','Dominar e sair da faixa','SOS (força) e LPS (pullback)'],['Fase E','Tendência de alta (Markup)','Rompimento sustentado fora da faixa']]}},
   {t:'4. Fases D e E: confirmação e entrada estruturada',p:[
    'A transição para a alta fica evidente na Fase D, quando aparece o SOS (Sign of Strength / Sinal de Força): uma sequência de barras amplas de alta com volume crescente que cruza a parte alta da faixa. Em seguida, ocorre o LPS (Last Point of Support / Último Ponto de Suporte): um recuo curto, com candles pequenos e volume baixo, que se sustenta acima do antigo nível de resistência ou no meio da faixa.',
    'O erro do trader ansioso é tentar adivinhar o fundo exatamente no Clímax de Venda. A entrada estatisticamente mais alinhada com Wyckoff ocorre após o teste da Fase C ou no pullback de LPS da Fase D, quando a demanda já comprovou controle.'
   ]}
  ],
  resolvidos:[
   {e:'Uma ação cai 30% em dois meses, faz uma barra enorme de queda com volume 4x acima da média e fecha longe da mínima (R$ 18,00), repica rápido até R$ 22,00 e volta devagar para R$ 18,40 com volume 60% menor. Identifique os eventos.',passos:['Queda com volume extremo e rejeição em R$ 18,00 = Clímax de Venda (SC).','Repique rápido até R$ 22,00 = Rally Automático (AR).','Retorno calmo até R$ 18,40 com volume baixo = Teste Secundário (ST).'],r:'Fase A concluída com definição da faixa lateral inicial entre R$ 18,00 e R$ 22,00.'},
   {e:'Se após meses entre R$ 18,00 e R$ 22,00 o ativo rompe R$ 22,00 com barras amplas e volume alto, depois recua até R$ 21,90 com volume secando, qual o nome desse par de eventos?',passos:['Rompimento com barras amplas e volume = Sinal de Força (SOS).','Recuo calmo com volume baixo segurando no topo rompido = Último Ponto de Suporte (LPS).'],r:'Sequência clássica SOS + LPS na transição da Fase D para a Fase E.'}
  ],
  exercicios:[
   {q:'O que diferencia um Teste Secundário (ST) saudável de uma continuação da queda?',r:'No ST, o preço volta à região do Clímax de Venda com menor amplitude de queda e volume significativamente mais baixo, mostrando ausência de oferta.'},
   {q:'Por que toda acumulação precisa necessariamente de um Spring?',r:'Não precisa. Em ativos com demanda muito forte, o teste da Fase C pode ocorrer em um fundo mais alto dentro da própria faixa, sem furar o suporte.'},
   {q:'Qual a função prática do LPS na gestão de risco?',r:'Oferecer um ponto de entrada com stop técnico bem definido logo abaixo do recuo de baixo volume, já com o SOS tendo confirmado a força compradora.'}
  ],
  resumo:['Fase A para a queda (SC, AR, ST); Fase B absorve oferta; Fase C testa o vendedor.','O volume deve secar nos recuos e expandir nos impulsos de alta.','SOS confirma domínio comprador; LPS oferece pullback de baixo risco antes da Fase E.','Nunca tente adivinhar o fundo no meio do pânico: espere a estrutura provar absorção.'],
  refs:['wyckoff','murphy']
 },
 'wyckoff-distribuicao':{
  horas:'2 h',
  objetivos:['Identificar as cinco fases da distribuição de Wyckoff como espelho da acumulação','Reconhecer Clímax de Compra (BC), Reação Automática (AR) e Upthrust (UT/UTAD)','Detectar sinais de fraqueza (SOW) e último ponto de oferta (LPSY)','Diferenciar uma pausa saudável de reacumulação de uma distribuição de topo real'],
  prereq:'As três leis e o esquema de acumulação de Wyckoff (Wyckoff).',
  secoes:[
   {t:'1. Fase A da distribuição: travando a euforia',p:[
    'No topo de grandes altas, a distribuição ocorre quando o público está otimista e notícias positivas dominam. A Fase A marca a parada da tendência de alta com Oferta Preliminar (PSY), Clímax de Compra (BC — barra de alta acelerada com volume enorme onde grandes players entregam ações aos atrasados), Reação Automática (AR — queda rápida que marca o piso da faixa lateral) e Teste Secundário (ST — volta até perto do topo com volume menor).'
   ]},
   {t:'2. Fase B e o risco de confundir com reacumulação',p:[
    'Na Fase B, a faixa lateral costuma ter oscilações amplas e ruidosas. Aqui mora o maior desafio analítico: tanto uma distribuição quanto uma reacumulação (pausa para continuar subindo) parecem lateralizações após uma alta. A pista decisiva está na qualidade do esforço: na distribuição, quedas começam a ganhar amplitude e volume crescente, enquanto altas até o topo vão secando em volume e fechando longe das máximas.'
   ]},
   {t:'3. Fase C: o Upthrust pós-distribuição (UTAD)',p:[
    'Assim como a acumulação tem o Spring para pegar vendedores, a distribuição frequentemente exibe o UTAD (Upthrust After Distribution): um falso rompimento acima do topo da faixa que atrai compradores de rompimento, mas rapidamente perde força e volta para dentro da consolidação. É a armadilha clássica de topo.'
   ],tabela:{cab:['Evento de distribuição','Equivalente na acumulação','Significado prático'],linhas:[['BC (Clímax de Compra)','SC (Clímax de Venda)','Instituições entregando posição na euforia'],['UTAD (Falso rompimento topo)','Spring (Falso rompimento fundo)','Armadilha antes da queda'],['SOW (Sinal de Fraqueza)','SOS (Sinal de Força)','Vendedores quebram o piso da faixa'],['LPSY (Último Ponto de Oferta)','LPS (Último Ponto de Suporte)','Repique fraco para entrada/saída']]}},
   {t:'4. Fases D e E: Sinal de Fraqueza e perda do suporte',p:[
    'Na Fase D surge o SOW (Sign of Weakness): uma queda decidida com barras longas e volume alto que rompe o suporte da faixa (frequentemente chamado de quebra do gelo). Logo depois, o ativo tenta um repique fraco com pouco volume até a antiga região de suporte agora atuando como resistência — o LPSY (Last Point of Supply).',
    'Para quem está comprado, o LPSY é a última janela disciplinada para reduzir ou sair antes da tendência de baixa (Markdown / Fase E). Para quem opera vendido, é um ponto de risco bem definido com stop acima do topo do repique.'
   ]}
  ],
  resolvidos:[
   {e:'Após subir 120% no ano, uma ação rompe a máxima da lateralização por dois pregões com volume alto, mas devolve tudo e fecha abaixo do topo da faixa em barras amplas de queda. Qual o diagnóstico de Wyckoff?',passos:['Contexto: lateralização após alta forte de 120%.','Rompimento falho acima da resistência com rápido retorno para dentro da faixa = UTAD.'],r:'Indício clássico de armadilha de distribuição (UTAD); perda do piso da faixa (SOW) confirma a transição para baixa.'},
   {e:'Na quebra do suporte em R$ 50,00 (SOW), a ação cai até R$ 45,00 e repica devagar até R$ 49,50 com volume 50% abaixo da média. O que é esse repique?',passos:['Retorno ao suporte perdido com volume fraco e pouca amplitude = LPSY.'],r:'Último Ponto de Oferta (LPSY): ponto típico de saída de posições compradas ou entrada vendedora com stop acima de R$ 50,00.'}
  ],
  exercicios:[
   {q:'Qual a principal diferença de comportamento de volume entre uma reacumulação e uma distribuição?',r:'Na reacumulação, o volume seca nas quedas e expande nas retomadas de alta; na distribuição, o volume cresce nas pernas de queda e enfraquece nos testes do topo.'},
   {q:'O que significa o evento SOW e por que ele é chamado de quebra do gelo?',r:'É o Sinal de Fraqueza em que a oferta rompe com força a faixa de suporte (o "gelo") que vinha segurando o preço durante a distribuição.'},
   {q:'Por que o UTAD pega tantos traders iniciantes de surpresa?',r:'Porque ocorre acompanhado de notícias otimistas e rompimento aparente de topo, disparando ordens de compra antes de devolver o preço para dentro da faixa.'}
  ],
  resumo:['Distribuição é o espelho da acumulação após uma tendência de alta prolongada.','Compare volume nas altas versus nas quedas para não confundir com reacumulação.','UTAD é a armadilha de topo que prende compradores de rompimento.','SOW quebra o suporte; LPSY é o repique fraco que confirma o domínio vendedor.'],
  refs:['wyckoff','murphy']
 },
 'wyckoff-spring-upthrust':{
  horas:'1 h 30',
  objetivos:['Classificar os três tipos de Spring segundo o volume e a necessidade de teste','Operar Springs e Upthrusts com critérios objetivos de confirmação e stop curto','Evitar entrar no meio de rompimentos verdadeiros confundindo-os com armadilhas','Calcular a relação entre risco e retorno ao entrar na borda de uma faixa lateral'],
  prereq:'Acumulação e Distribuição de Wyckoff (Wyckoff).',
  secoes:[
   {t:'1. Anatomia de um Spring confiável',p:[
    'Um Spring ocorre quando o preço fura o suporte de uma faixa lateral já amadurecida, aciona stops de vendedores e compradores apressados, e rapidamente fecha de volta dentro da faixa. Essa varredura de liquidez é poderosa porque limpa a oferta residual e deixa um ponto de invalidação extremamente curto: logo abaixo da mínima do próprio Spring.'
   ]},
   {t:'2. Os três tipos clássicos de Spring',p:[
    'Spring Tipo 1 (volume altíssimo e penetração profunda): perigoso; geralmente indica que ainda há muita oferta real no mercado e exige esperar ou evitar a compra. Spring Tipo 2 (volume moderado e penetração média): o mais comum; costuma exigir um teste secundário mais raso e de volume baixo antes da alta consistente. Spring Tipo 3 (penetração mínima e volume muito seco): indica que praticamente não há vendedores restantes — costuma partir rapidamente sem precisar de novo teste.'
   ],tabela:{cab:['Tipo de Spring','Volume no rompimento','Ação recomendada'],linhas:[['Tipo 1','Muito alto / queda funda','Não comprar direto — risco de rompimento real'],['Tipo 2','Moderado','Aguardar retorno para dentro e teste com volume baixo'],['Tipo 3','Muito baixo (seco)','Maior chance de partida imediata após fechar dentro']]}},
   {t:'3. Upthrust (UT): o espelho vendedor no topo',p:[
    'O Upthrust é o movimento simétrico acima da resistência de uma faixa lateral: o ativo fura o topo, atrai compras por FOMO, falha em se manter e fecha novamente abaixo da linha rompida. Assim como no Spring, o volume define a qualidade do teste: se o rompimento volta para dentro com barra de baixa forte e volume vendedor elevado, a chance de retorno até o piso da faixa cresce bastante.'
   ]},
   {t:'4. Regra de ouro de execução e invalidação',p:[
    'Nunca tente antecipar um Spring comprando enquanto a barra ainda está caindo abaixo do suporte — isso é tentar aparar faca caindo e pode ser um rompimento real de baixa. Espere o preço recuperar e fechar de volta dentro da faixa. O stop fica abaixo da mínima da armadilha; se o preço voltar a perder essa mínima com volume, a leitura de armadilha falhou e a saída é imediata.'
   ],formula:'Relação típica na borda = Distância até o topo da faixa ÷ Distância até a mínima do Spring'}
  ],
  resolvidos:[
   {e:'Uma ação consolida entre R$ 20,00 e R$ 26,00. Ela fura rapidamente até R$ 19,40 com volume seco, fecha em R$ 20,25 no mesmo pregão. Se você entra em R$ 20,30 com stop em R$ 19,30 e alvo no topo da faixa (R$ 26,00), qual a relação?',passos:['Risco por ação: 20,30 − 19,30 = R$ 1,00.','Alvo até o topo da faixa: 26,00 − 20,30 = R$ 5,70.','Relação: 5,70 ÷ 1,00 = 5,7 vezes o risco.'],r:'Entrada na borda via Spring Tipo 3 oferece 5,7 vezes o risco até o próprio topo da consolidação.'},
   {e:'No mesmo papel, o preço fura R$ 20,00 até R$ 18,90 com volume 3,5x acima da média e fecha em R$ 19,05. Isso é Spring de compra?',passos:['Volume altíssimo + fechamento fora da faixa e próximo da mínima.','Não houve rejeição nem retorno para dentro da faixa.'],r:'Não é Spring de compra: comporta-se como rompimento vendedor real (SOW).'}
  ],
  exercicios:[
   {q:'Por que nunca devemos comprar um suposto Spring antes de o preço fechar novamente dentro da faixa?',r:'Porque antes do retorno você não tem nenhuma prova de rejeição — pode estar comprando o início de um rompimento de baixa verdadeiro.'},
   {q:'Qual a diferença entre um Spring Tipo 1 e um Spring Tipo 3?',r:'O Tipo 1 tem penetração profunda e volume alto (forte risco de oferta real); o Tipo 3 tem penetração rasa e volume muito baixo (escassez de vendedores).'},
   {q:'Por que entradas em Spring e Upthrust oferecem boa assimetria de risco-retorno?',r:'Porque a entrada acontece perto da borda da faixa com stop curto além do pavio, enquanto o primeiro alvo já fica no lado oposto da consolidação.'}
  ],
  resumo:['Spring e Upthrust são testes de oferta/demanda nas bordas de faixas laterais.','Classifique sempre o volume: quanto mais seco no Spring, menor a oferta restante.','Espere fechar de volta dentro da faixa — nunca apare faca caindo.','O stop curto além da armadilha permite excelente relação até o lado oposto da faixa.'],
  refs:['wyckoff','brooks']
 },
 'price_action-estrutura':{
  horas:'2 h',
  objetivos:['Ler o ciclo de mercado barra a barra identificando impulsos, canais e lateralizações (trading ranges)','Reconhecer quando uma tendência está saudável versus perdendo força (clímax ou sobreposição)','Diferenciar operação a favor da estrutura de operação contra a tendência','Usar a regra de maioria (always-in) para evitar viés contrário ao gráfico'],
  prereq:'Topos, fundos e pivôs (Análise técnica).',
  secoes:[
   {t:'1. O que é Price Action de verdade',p:[
    'Price Action não é operar sem critério nem decorar nomes exóticos de candles isolados. Trata-se de ler a psicologia e o comportamento institucional diretamente na estrutura de preço — tamanho dos corpos, pavios, sobreposição entre barras e posição de fechamento — para identificar quem tem urgência agora.',
    'O princípio central de Al Brooks é que o contexto sempre vale mais do que a barra isolada. Um candle perfeito de compra no meio de uma lateralização apertada ou colado abaixo de uma resistência forte tem probabilidade muito menor do que um candle mediano a favor de uma tendência forte.'
   ]},
   {t:'2. Os três estados de qualquer mercado',p:[
    'Todo gráfico em qualquer tempo gráfico alterna entre três estados: rompimento (impulso forte com barras grandes quase sem sobreposição), canal (tendência mais lenta, onde há pullbacks e sobreposição parcial entre barras) e lateralização ou trading range (compradores e vendedores aceitam negociar dentro de uma faixa, com muitos pavios e rompimentos falhos).',
    'A estratégia precisa combinar com o estado atual: em rompimento, opera-se a favor do fluxo mesmo em pullbacks curtos; em canal, busca-se entrar nas extremidades a favor da inclinação; em trading range, evita-se comprar topo ou vender fundo — o lema é comprar baixo, vender alto e realizar lucro rápido.'
   ],tabela:{cab:['Estado do mercado','Característica visual','Tática mais coerente'],linhas:[['Rompimento (impulso)','Corpos grandes, fechamento na ponta, sem sobreposição','Entrar a favor sem esperar recuo grande'],['Canal','Tendência com pullbacks e alguma sobreposição','Entrar nos recuos a favor da direção'],['Trading Range','Barras pequenas, pavios longos, muito cruzamento','Comprar baixo, vender alto, alvos curtos']]}},
   {t:'3. Leitura barra a barra e urgência',p:[
    'Quatro detalhes objetivos de cada candle contam a história da briga: primeiro, o tamanho do corpo (força direcional); segundo, onde fechou (perto da máxima favorece compradores, perto da mínima favorece vendedores); terceiro, a proporção dos pavios (rejeição ou equilíbrio); quarto, se o candle fechou além de máximas/mínimas de barras anteriores (continuidade).'
   ]},
   {t:'4. Inércia e a regra do 80%',p:[
    'Uma heurística famosa do Price Action afirma que o mercado possui inércia forte: cerca de 80% das tentativas de reversão em tendências fortes falham e viram apenas pullbacks ou bandeiras; inversamente, cerca de 80% das tentativas de rompimento em lateralizações falham e voltam para dentro da faixa. Por isso, iniciantes que tentam adivinhar topos em tendências fortes ou comprar todo rompimento de caixa sofrem tanto.'
   ]}
  ],
  resolvidos:[
   {e:'Um ativo apresenta 6 candles seguidos de alta fechando no terço superior, quase sem pavios inferiores e sem voltar abaixo da mínima da barra anterior. Qual o estado e a tática?',passos:['Sobreposição mínima + fechamentos consecutivos na máxima = estado de rompimento (impulso comprador).','Tática: não tentar adivinhar topo (80% das reversões falham); priorizar compras em pausas curtas ou pullbacks rasos.'],r:'Estado de impulso comprador; viés estritamente a favor da alta.'},
   {e:'No gráfico de 5 minutos, o WIN fica 3 horas cruzando a média de 20 para cima e para baixo, com barras cheias de pavios em ambas as pontas. Qual o estado?',passos:['Alta sobreposição + cruzamento constante da média + pavios bilaterais = Trading Range.'],r:'Trading Range: evitar operar rompimentos no meio da faixa e buscar apenas extremos com alvos curtos.'}
  ],
  exercicios:[
   {q:'Por que o contexto do gráfico vale mais do que o formato isolado de um candle?',r:'Porque o mesmo formato (como um martelo) funciona de forma completamente diferente em um pullback a favor de tendência versus no meio de uma lateralização sem direção.'},
   {q:'Qual é o erro clássico ao tratar uma lateralização como se fosse tendência?',r:'Comprar rompimentos no topo da faixa e vender no fundo, sendo estopado pela alta taxa de falhas característica dos trading ranges.'},
   {q:'O que diferencia um estado de rompimento de um estado de canal?',r:'No rompimento quase não há sobreposição nem recuos contra a tendência; no canal há tendência clara, mas com pullbacks frequentes e barras parcialmente sobrepostas.'}
  ],
  resumo:['Todo mercado alterna entre rompimento, canal e lateralização (trading range).','Contexto sempre manda mais do que candle isolado.','Em tendências fortes, a maioria das reversões falha; em lateralizações, a maioria dos rompimentos falha.','Observe corpo, fechamento, pavios e sobreposição para medir a urgência real.'],
  refs:['brooks','murphy']
 },
 'price_action-candles':{
  horas:'1 h 30',
  objetivos:['Classificar candles em barras de tendência (sinal) e barras de lateralização (doji/indecisão)','Avaliar qualidade de uma barra de sinal observando fechamento, corpo, pavio e posição na perna','Distinguir barra de sinal de barra de confirmação (gatilho/entrada)','Evitar operar padrões decorados em regiões sem liquidez ou no meio de faixas'],
  prereq:'Estrutura de mercado e estados (Price Action).',
  secoes:[
   {t:'1. Barra de tendência versus barra de lateralização',p:[
    'No Price Action institucional, reduzimos centenas de nomes japoneses a duas categorias práticas: barras de tendência (corpo expressivo representando mais da metade da amplitude total, fechamento próximo de uma extremidade) e barras de lateralização ou doji (corpo pequeno, pavios relevantes, fechamento perto do meio, indicando equilíbrio ou disputa sem vencedor).',
    'Um martelo ou estrela cadente nada mais é do que uma tentativa de reversão intrabarra: o preço foi longe em uma direção, encontrou rejeição forte e fechou de volta na ponta oposta.'
   ]},
   {t:'2. Anatomia de uma boa barra de sinal',p:[
    'Para uma barra ser considerada bom sinal de compra, ela idealmente precisa ter fechamento no terço superior (melhor se acima da abertura), tamanho proporcional às barras recentes (nem minúscula demais sem força, nem gigante demais deixando stop caro e longe) e pouca sobreposição com as barras imediatamente anteriores.',
    'O mesmo vale de forma invertida para venda. Um sinal de baixa que fecha com pavio inferior grande já mostra compradores defendendo a mínima antes mesmo da sua entrada.'
   ],tabela:{cab:['Critério da barra','Boa barra de sinal','Barra de sinal fraca'],linhas:[['Fechamento','No terço da direção esperada','No meio ou contra a direção'],['Tamanho','Proporcional ao ATR recente','Minúscula ou exaustivamente gigante'],['Pavios','Pequeno na direção da entrada','Longo indicando rejeição prévia'],['Localização','Borda de faixa ou pullback limpo','Meio de lateralização congestionada']]}},
   {t:'3. Sinal, gatilho e barra de confirmação (follow-through)',p:[
    'A barra de sinal avisa que há uma oportunidade; o gatilho acontece quando a barra seguinte supera a máxima (compra) ou perde a mínima (venda) do sinal. Tão importante quanto o gatilho é a barra de continuidade (follow-through): depois de acionar uma compra, ver uma barra forte de alta confirmando aumenta muito a probabilidade do movimento; ver imediatamente um doji ou barra contrária reduz a convicção e pede defesa ativa.'
   ]},
   {t:'4. Cuidado com barras climáticas (gigantes)',p:[
    'Um erro comum do iniciante é ficar empolgado com uma barra enorme de alta após dez pregões subindo e comprar na máxima. Barras gigantes no fim de movimentos longos costumam representar exaustão (clímax de compra): quem queria comprar finalmente jogou a toalha e entrou atrasado. Elas deixam o stop muito distante e frequentemente são seguidas por correções laterais ou profundas.'
   ]}
  ],
  resolvidos:[
   {e:'Em um pullback até a média de 20 numa tendência de alta, aparece um candle com amplitude de 200 pontos no WIN: mínima em 128.000, máxima em 128.200, abertura em 128.050 e fechamento em 128.180. É uma boa barra de sinal compradora?',passos:['Corpo comprador de 130 pontos (65% da barra).','Fechamento em 128.180 (90% da amplitude — terço superior).','Contexto favorável: pullback na média em tendência de alta.'],r:'Sim: boa barra de sinal compradora, com gatilho acima de 128.200 e stop estrutural abaixo de 128.000.'},
   {e:'Após 12 barras consecutivas de alta, surge uma barra de 600 pontos (3x maior que a média). Comprar no fechamento dela é seguro?',passos:['Tamanho extremo após movimento esticado = provável clímax de compra.','Stop abaixo da mínima custaria 600 pontos (muito caro).'],r:'Não: risco elevado de exaustão e relação risco-retorno ruim.'}
  ],
  exercicios:[
   {q:'Por que uma barra de sinal com pavio superior longo reduz a qualidade de uma compra?',r:'Porque mostra que os vendedores já apareceram na máxima da própria barra de sinal e empurraram o fechamento para baixo.'},
   {q:'Qual a diferença entre barra de sinal e barra de follow-through?',r:'A barra de sinal prepara o gatilho de entrada; a barra de follow-through é a barra seguinte que confirma ou desmente a força após o rompimento do sinal.'},
   {q:'Por que barras gigantes no fim de tendências longas merecem cautela?',r:'Porque costumam indicar exaustão (clímax) e obrigam um stop técnico excessivamente caro.'}
  ],
  resumo:['Reduza candles a duas ideias: tendência (decisão) e doji/lateralização (equilíbrio).','Avalie fechamento, tamanho relativo, pavios e — acima de tudo — contexto.','Follow-through após o gatilho valida se o mercado realmente concordou com a entrada.','Desconfie de barras gigantes no fim de movimentos já esticados.'],
  refs:['brooks','murphy']
 },
 'price_action-rompimentos':{
  horas:'2 h',
  objetivos:['Distinguir rompimento legítimo de falso rompimento (armadilha) com critérios objetivos','Usar o follow-through e a perda da mínima da barra de rompimento como filtros','Calcular alvos por movimento medido (measured move) a partir da altura da faixa','Entender por que a maioria dos rompimentos de trading range falha e como reagir'],
  prereq:'Estrutura e leitura de barras (Price Action).',
  secoes:[
   {t:'1. Por que tantos rompimentos falham',p:[
    'Uma resistência ou suporte visível por todo o mercado concentra ordens de compra acima e stops de venda abaixo. Grandes players precisam de liquidez para entrar ou sair de posições grandes: um rompimento rápido é o ambiente ideal para testar se existe fluxo comprador real disposto a pagar mais caro. Quando não existe continuidade, o preço volta imediatamente para dentro da faixa e os compradores atrasados viram combustível para a queda.'
   ]},
   {t:'2. Checklist de um rompimento legítimo',p:[
    'Nenhum filtro dá certeza absoluta, mas rompimentos de alta probabilidade costumam reunir pelo menos três sinais claros: primeiro, acúmulo prévio ou pressão crescente contra o nível (fundos mais altos abaixo da resistência); segundo, barra de rompimento grande, fechando na extremidade e acima das últimas barras; terceiro, follow-through — a barra seguinte não devolve o rompimento e idealmente fecha também na direção rompida.'
   ],tabela:{cab:['Sinal','Rompimento forte','Rompimento suspeito (risco de falha)'],linhas:[['Barra de rompimento','Corpo grande, fecha na máxima','Pavio longo para fora, fecha dentro'],['Aproximação','Fundos mais altos pressionando o topo','Chegada vertical esticada de longe'],['Follow-through','Segunda barra confirma continuidade','Segunda barra devolve para dentro'],['Contexto maior','A favor da tendência primária','Contra tendência forte ou em clímax']]}},
   {t:'3. Alvo por movimento medido (Measured Move)',p:[
    'Quando um rompimento é confirmado com continuidade, o alvo clássico do Price Action é o movimento medido: projeta-se a altura da faixa lateral (ou da perna de impulso anterior) para fora do nível rompido. Isso dá uma referência objetiva de realização parcial antes de possíveis resistências maiores.'
   ],formula:'Alvo de alta = Resistência rompida + (Resistência − Suporte)'},
   {t:'4. Operar a falha de rompimento',p:[
    'Quando um rompimento ocorre contra o contexto maior, deixa pavio longo e a barra seguinte fecha de volta dentro da faixa, nasce a operação de falha de rompimento (failed breakout). O lado preso na armadilha precisa estopar suas posições, empurrando o preço rapidamente em direção ao lado oposto da faixa.'
   ]}
  ],
  resolvidos:[
   {e:'Uma ação consolida entre R$ 30,00 e R$ 34,00 com fundos ascendentes (30,00 → 31,20 → 32,50). Ela rompe R$ 34,00 com barra fechando em R$ 34,80 e a barra seguinte fecha em R$ 35,30. Qual o alvo de movimento medido?',passos:['Altura da faixa: 34,00 − 30,00 = R$ 4,00.','Alvo projetado: 34,00 + 4,00 = R$ 38,00.'],r:'Rompimento confirmado por pressão prévia e follow-through; alvo de movimento medido em R$ 38,00.'},
   {e:'Num trading range entre R$ 100 e R$ 110, o preço sobe rápido até R$ 112, fecha em R$ 109,50 e a barra seguinte perde a mínima de R$ 109,00. Qual a leitura?',passos:['Falha em se sustentar acima de R$ 110 + retorno imediato para dentro da faixa.'],r:'Falha de rompimento (armadilha de compra); primeiro alvo natural no meio (R$ 105) e piso da faixa (R$ 100).'}
  ],
  exercicios:[
   {q:'Por que chegar a uma resistência após um movimento vertical gigante reduz a chance de rompimento imediato?',r:'Porque os compradores já gastaram muita força para chegar até lá e os realizados tendem a embolsar lucro exatamente na resistência.'},
   {q:'Qual é o papel da barra de follow-through em um rompimento?',r:'Confirmar que existem novos compradores ou vendedores dispostos a negociar fora da faixa antiga, em vez de apenas acionar stops.'},
   {q:'Como se calcula o alvo de movimento medido de uma consolidação rompida para baixo?',r:'Suporte rompido menos a altura total da consolidação (Resistência − Suporte).'}
  ],
  resumo:['Rompimentos exigem pressão prévia, fechamento firme fora da faixa e follow-through.','Sem continuidade na barra seguinte, o risco de retorno rápido para dentro dispara.','Use o movimento medido (altura da faixa) como alvo objetivo após confirmação.','Falhas de rompimento costumam levar o preço até o lado oposto da lateralização.'],
  refs:['brooks','murphy']
 },
 'price_action-pullback':{
  horas:'2 h',
  objetivos:['Identificar e contar pullbacks de primeira (H1/L1) e segunda entrada (H2/L2)','Distinguir correção saudável de reversão estrutural da tendência','Entrar com risco reduzido usando média móvel de 20 e linhas de canal como referência','Saber quando evitar segundas entradas em lateralizações profundas'],
  prereq:'Estrutura, barras e rompimentos (Price Action).',
  secoes:[
   {t:'1. Por que o pullback é a entrada favorita dos profissionais',p:[
    'Comprar o rompimento exige pagar caro e assumir risco maior caso ele falhe. O pullback (recuo contra a tendência dominante) oferece o oposto: você entra a favor da força maior, mas com um desconto momentâneo e um stop técnico muito mais curto abaixo do próprio recuo.'
   ]},
   {t:'2. Contagem H1/H2 na alta e L1/L2 na baixa',p:[
    'Na metodologia de Al Brooks, contamos as tentativas de retomada durante um recuo em tendência de alta. A primeira barra cuja máxima é superada após um recuo chama-se High 1 (H1). Se essa retomada falha e o preço faz mais uma perna corretiva antes de voltar a superar a máxima de uma barra, temos uma High 2 (H2).',
    'Na tendência de baixa ocorre o espelho: Low 1 (L1) é a primeira barra cuja mínima é perdida durante um repique; Low 2 (L2) é a segunda tentativa. A H2 (em alta) e a L2 (em baixa) costumam ser as entradas de maior probabilidade porque representam a falha de dois esforços consecutivos dos operadores contra-tendência (uma pequena bandeira em duas pernas ABC).'
   ],tabela:{cab:['Sigla','Contexto','Significado prático'],linhas:[['H1','Tendência de alta','1ª tentativa de retomada após recuo'],['H2','Tendência de alta','2ª tentativa (ABC completo) — alta qualidade'],['L1','Tendência de baixa','1ª tentativa de queda após repique'],['L2','Tendência de baixa','2ª tentativa (ABC completo) — alta qualidade']]}},
   {t:'3. Correção saudável versus reversão',p:[
    'Um pullback saudável tende a ser mais lento, com barras menores, mais sobreposição e menos volume do que a perna de impulso anterior, respeitando a média móvel de 20 períodos ou a faixa de 38,2% a 61,8% da perna. Já uma reversão real se anuncia com barras grandes na direção oposta, rompendo a linha de tendência e quebrando o último fundo relevante (numa alta) com follow-through firme.'
   ]},
   {t:'4. Erro comum: contar H2 em qualquer lugar',p:[
    'A contagem H2/L2 só tem vantagem estatística quando existe uma tendência clara com média de 20 inclinada e espaço livre até o topo ou fundo anterior. Se o preço já cruzou a média várias vezes e está dentro de um trading range amplo, um H2 perde a edge e vira apenas mais uma barra no meio do ruído. Filtre sempre o estado do mercado antes de contar.'
   ]}
  ],
  resolvidos:[
   {e:'Em forte tendência de alta acima da média de 20 inclinada, uma ação corrige em duas perninhas claras até tocar a média, forma barra de alta fechando na máxima (H2) com risco de R$ 0,60 até o fundo do recuo. O topo anterior está R$ 1,80 acima. Qual a leitura?',passos:['Contexto: tendência de alta clara e média inclinada.','Estrutura: correção em duas pernas (H2) na média.','Relação até o topo anterior: 1,80 ÷ 0,60 = 3,0 vezes o risco.'],r:'Setup H2 clássico com bom contexto e potencial de 3 vezes o risco só até retestar a máxima anterior.'},
   {e:'Após uma queda violenta que quebrou a média de 20 e perdeu o último fundo ascendente com três barras fortes de venda, aparece um repique e depois uma barra de compra. Vale tratar como H1 de alta?',passos:['A estrutura de alta foi quebrada (fundo perdido com barras fortes).','O contexto mudou para possível reversão ou trading range.'],r:'Não: comprar um H1 contra quebra estrutural forte ignora o novo domínio vendedor.'}
  ],
  exercicios:[
   {q:'Por que entradas H2 e L2 costumam superar H1 e L1 em taxa de acerto?',r:'Porque na H2/L2 os operadores contra-tendência já tentaram empurrar o preço duas vezes e falharam, tendendo a desistir e encerrar posições na retomada.'},
   {q:'O que diferencia visualmente um pullback saudável de uma reversão de tendência?',r:'Pullbacks saudáveis têm barras menores, sobreposição e menor inclinação; reversões mostram barras amplas, deslocamento forte e quebra do último pivô com continuidade.'},
   {q:'Qual é o risco de usar contagem H2 dentro de um trading range lateral?',r:'Sem tendência clara e sem inclinação da média, a edge estatística desaparece e o sinal vira apenas ruído dentro da faixa.'}
  ],
  resumo:['Pullbacks permitem entrar a favor da tendência com stop curto e melhor relação.','H2 (alta) e L2 (baixa) capturam a falha dupla dos operadores contra-tendência.','Compare o tamanho das barras da correção com o impulso para distinguir pullback de reversão.','Só use H2/L2 quando o contexto estiver em tendência clara — nunca em lateralização.'],
  refs:['brooks','murphy']
 }
 };
 const base=w.DiarioAcademiaCapitulos||(typeof require==='function'?require('./academia-capitulos.js'):null);
 if(base&&typeof base.registrar==='function')base.registrar(capitulos,refsExtras);
 if(typeof module==='object'&&module.exports)module.exports=base||{capitulos,refsExtras};
})(typeof window==='undefined'?globalThis:window);
