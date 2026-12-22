# opcoes-call-put
ideia: Quem compra a opção paga o prêmio e escolhe; quem vende recebe o prêmio e fica obrigado até o vencimento.
ramo: O contrato | Direito de negociar por preço combinado | Strike: o preço de exercício | Prêmio: o que se paga pelo direito | Vencimento: a data em que o direito acaba
ramo: Os quatro lados | Comprou call: direito de comprar | Vendeu call: obrigação de vender | Comprou put: direito de vender | Vendeu put: obrigação de comprar
ramo: Código na B3 | De A a L são calls, de M a X são puts | W4 indica série semanal da 4ª semana | O número não é o preço de exercício | Provento pode mudar o exercício da série
ramo: Dentro ou fora | Call dentro: ação acima do exercício | Put dentro: ação abaixo do exercício | No dinheiro: ação perto do exercício
ramo: Dinheiro e liquidez | Prêmio é por unidade: multiplique pelo lote | Compra-se na oferta de venda | Veja negócios, distância e quantidade | Para sair, faça o contrário na mesma série
ramo: Para que serve | Proteção: comprar put de quem se tem | Renda: vender call das ações que possui | Aposta com risco definido: opção ou trava | Venda descoberta: ganho curto, perda grande
numero: 41,98 | exercício real da PETRA45 em 21/12/2026, não 45
numero: 314 de 566 | séries de PETR4 com menos de 10 negócios em 21/12/2026
numero: 21% | perda ao comprar e vender a PETRM45 na hora, 21/12/2026
passo: Identifique o ativo, o tipo (call ou put) e o mês pelo código da série
passo: Leia o preço de exercício e o vencimento no campo da plataforma, nunca no número do código
passo: Confira negócios do dia, ofertas de compra e venda e a quantidade em cada uma
passo: Multiplique o prêmio pela quantidade para saber quanto dinheiro sai ou entra
exemplo: Vendeu 100 puts 41,98 a 1,25 e a ação caiu para 38,00 | Compra obrigatória: 100 × 41,98 = R$ 4.198 | No mercado as ações valem 100 × 38,00 = R$ 3.800 | Prêmio que tinha recebido: 100 × 1,25 = R$ 125 | Resultado: 125 − 398 = perda de R$ 273
erro: Ler o número do código como preço de exercício | Abra o campo de exercício: a PETRA45 tinha exercício 41,98
erro: Achar que vender put é apostar na queda | Quem vende put perde quando o preço cai, pois terá de comprar caro
erro: Olhar só o último negócio para decidir o preço | Olhe as ofertas: o último negócio pode ter horas e não garante que você consiga o preço
regra: Sem oferta dos dois lados e sem saber o exercício real da série, não envie a ordem: o preço da tela não serve.
graf: cadeia-petr
pergunta: Comprou 300 calls a R$ 0,62. Quanto sai da conta e qual é o máximo que pode perder, sem custos? | Saem R$ 186 (300 × 0,62). É a perda máxima, porque o titular não tem obrigação: no pior caso a opção vence sem valor.

# opcoes-payoff
ideia: No vencimento a opção vale só o ganho do exercício: comprador arrisca o prêmio, vendedor descoberto arrisca muito mais.
ramo: Valor no vencimento | Call: preço menos exercício, mínimo zero | Put: exercício menos preço, mínimo zero | Resultado é o valor menos o prêmio pago | Gráfico não mostra chance nem custos
ramo: Ponto de empate | Call: exercício mais prêmio | Put: exercício menos prêmio | Acertar a direção ainda pode dar perda
ramo: Comprar call e put | Perda máxima é o prêmio inteiro | Call: ganho sem limite na alta | Put: ganha cada real abaixo do exercício
ramo: Vender call e put | Ganho máximo é o prêmio recebido | Call descoberta: perda sem limite | Put: perde até o exercício menos o prêmio | Acertar muito não mede o tamanho da perda
ramo: Opção ou ativo | Call limita a perda na queda | Call rende menos que a cota pelo prêmio | Preço parado: a call perde 100% | Dimensione pela perda que você aceita
ramo: Desenho e decisão | A linha do gráfico dobra no exercício | Duas pernas: calcule cada uma e some | Junte chances e resultados numa média | Cortar os ganhos pequenos derruba a média
numero: 168,78 | empate da call 165 de BOVA11 comprada a 3,78 (21/12/2026)
numero: R$ 16.277 | perda máxima de 100 puts 165 de BOVA11 vendidas a 2,23
numero: 14,5% | queda de BOVA11 em um só pregão, em 26/10/2026
passo: Marque o exercício e o prêmio e calcule o empate antes de qualquer ordem
passo: Calcule o resultado em reais para um preço abaixo, um no exercício e um acima
passo: Pergunte quanto sai da conta se o pior acontecer e veja se você aceita essa perda
passo: Dê uma chance a cada cenário, multiplique pelo resultado e some para ver a média
exemplo: Call VALE3 57,39 comprada a 0,89, ação fecha a 60,00 | Valor no vencimento: 60,00 − 57,39 = 2,61 | Por unidade: 2,61 − 0,89 = 1,72 (empate era 58,28) | Em 200 unidades: ganho de R$ 344, antes de custos
erro: Comprar quantidade pelo saldo disponível na conta | R$ 16.500 compram mais de 4.300 calls: um mês parado zera tudo. Parta da perda aceita
erro: Achar pequeno o risco de vender porque ganha quase sempre | Put PETR4 vendida a 0,43 perde 3,55 com a ação a 36,00: mais de oito vezes o prêmio
erro: Vender o ganho cedo e levar toda perda até o fim | No exemplo da call 165, cortar o ganho em R$ 1,00 leva a média de +0,07 para −1,63
regra: Antes de comprar ou vender, escreva o empate e o pior resultado em reais; prêmio baixo não significa risco baixo de perdê-lo.
graf: payoff-call
pergunta: Comprou a call 165 a 3,78 e o BOVA11 fecha a 167. Você acertou a direção. Ganhou? | Não. A opção vale 2,00 e custou 3,78: perde 1,78 por unidade, porque o empate é 168,78.

# opcoes-premio
ideia: O prêmio é o ganho que o exercício daria hoje mais o valor no tempo, que derrete até zerar no vencimento.
ramo: Duas fatias | Intrínseco: o que o exercício rende agora | No tempo: o resto, preço da incerteza | No dinheiro o valor no tempo é o maior | Fora do dinheiro o prêmio é só tempo
ramo: Tempo que derrete | Cada pregão tira uma chance de mudar | A perda acelera perto do fim | Vendedor recebe, mas pega o salto brusco
ramo: O que mexe no prêmio | Ativo sobe: call sobe e put cai | Volatilidade maior sobe call e put | Juros maiores sobem a call e baixam a put | Provento esperado baixa a call e sobe a put
ramo: Paridade | C − P = preço − exercício × fator | Fator traz o exercício para o dia de hoje | Call mais dinheiro equivale a ativo mais put
ramo: Tela fora da conta | Últimos negócios em horários diferentes | Ofertas de compra e venda separadas | Juros do mercado podem ser outros | Refeita nas ofertas, a sobra quase some
ramo: Piso e exercício | Put europeia pode valer menos que intrínseco | Call sem provento: vender rende mais | Série parada mostra preço velho
numero: 2,60 | valor no tempo da call 160 de BOVA11 a 7,60 (21/12/2026)
numero: um terço | do prêmio que a call do exemplo perde de 60 para 30 pregões
numero: 6,4% | alta que a call 175 de BOVA11 precisa em 15 pregões
passo: Separe o prêmio em intrínseco (preço menos exercício, na call) e valor no tempo
passo: Calcule o empate e quanto por cento o ativo precisa andar até o vencimento
passo: Se a tela parecer distorcida, refaça a paridade com as ofertas, não com o último negócio
passo: Para sair de uma call sem provento, venda a opção em vez de exercer antes
exemplo: PETR4 a 41,57 e put 42,98 negociada a 1,85 | Intrínseco: 42,98 − 41,57 = 1,41 | Valor no tempo: 1,85 − 1,41 = 0,44 | Resultado: 1,41 é valor real e 0,44 pode derreter até o vencimento
erro: Chamar de barata a opção de prêmio baixo | A call de 0,55 exige 6,4% de alta; a de 7,60 exige só 1,6% para empatar
erro: Achar que o tempo derrete igual todos os dias | No dinheiro a perda acelera no fim: 3,30 somem nos últimos 15 pregões do exemplo
erro: Comprar uma distorção olhando o último negócio | Refaça a conta: nas ofertas, a diferença de 0,21 da call 165 virou só 0,04 antes de custos
regra: Antes de comprar, escreva três números: intrínseco, valor no tempo e quanto o ativo precisa andar para empatar.
graf: intrinseco-bova
pergunta: BOVA11 a 165. Na call 175 negociada a 0,55, quanto é intrínseco e o que ocorre se o preço não andar? | Intrínseco é zero, pois 165 está abaixo de 175. Os 0,55 são só tempo e vão a zero no vencimento.

# opcoes-vol
ideia: Volatilidade é o tamanho dos balanços, sem direção: a histórica mede o passado e a implícita é o preço das opções.
ramo: Histórica | Retorno de cada dia e desvio-padrão | Desvio diário × raiz de 252 pregões | Muda conforme a janela escolhida | Um único dia extremo muda muito o número
ramo: Implícita | Volatilidade que explica o prêmio da tela | Subiu a implícita: as opções encareceram | Não é previsão garantida
ramo: Sorriso e assimetria | Cada exercício tem uma implícita diferente | Put de proteção contra queda sai mais cara | Call e put discordando: confira o preço | Preço coerente: C − P + E × fator
ramo: Prazo em reais | Volatilidade anual × raiz (pregões ÷ 252) | Prazo quatro vezes maior dobra o desvio | Cerca de 2/3 caem dentro de um desvio | Há mais dias extremos que a curva prevê
ramo: Eventos | Antes do balanço a implícita já subiu | Depois do evento ela cai: o prêmio encolhe | Dá para acertar o lado e ainda perder
ramo: Rotina de leitura | Implícita no dinheiro e a da sua série | Histórica de 21 e de 252 pregões | Eventos dentro do prazo da operação | Anote a implícita no dia de cada compra
numero: 40,7% | BOVA11 em 63 pregões; tirando 26/10/2026 cai para 26,1%
numero: 19,4% | implícita da call 165 de BOVA11 a 3,77, em 21/12/2026
numero: 4,6% | um desvio em 15 pregões com BOVA11 e implícita de 19%
passo: Anote a implícita no dinheiro e a da série que vai usar, no vencimento escolhido
passo: Compare com a histórica de 21 e de 252 pregões, sempre dizendo a janela
passo: Transforme a volatilidade em reais para o prazo e compare com o empate da operação
passo: Procure balanço, eleição, juros ou provento antes do vencimento antes de comprar
exemplo: Ação de R$ 50 com 32% ao ano, prazo de 10 pregões | Raiz de 10 ÷ 252 = 0,1992 | Desvio no prazo: 32% × 0,1992 = 6,37% | Movimento comum: cerca de R$ 3,19 para cima ou para baixo
erro: Ler volatilidade alta como sinal de queda | Ela mede tamanho do balanço, não a direção; a ação pode andar muito para qualquer lado
erro: Multiplicar a volatilidade diária por 252 | Multiplique pela raiz de 252 (15,87): 1,8% ao dia dá 28,6% ao ano
erro: Comprar antes do evento sem olhar a implícita | Depois da notícia ela cai: na call 165, 5 pontos a menos tiram R$ 0,79 de R$ 3,77
regra: Se o empate pede mais de um desvio no prazo, você está comprando um movimento maior que o comum: tenha um motivo.
graf: sorriso
pergunta: Uma call precisa de 6% em 15 pregões e um desvio no prazo é 4,6%. O que isso diz? | Ela pede mais de um desvio só para sair no zero. É um movimento acima do comum, ainda que não impossível.

# opcoes-modelo
ideia: O preço da opção sai de copiar seus pagamentos com ativo e dinheiro, sem precisar adivinhar se o preço vai subir.
ramo: Carteira que copia | Delta: quantas ações imitam a opção | Se pagam igual no fim, custam igual hoje | Arbitragem: lucro sem risco e sem capital
ramo: Árvore | p = (1 + juros − d) ÷ (u − d) | Valor: média com peso p, trazida a hoje | p é peso de conta, não chance real de alta | Volte do fim para o começo, nó a nó
ramo: Exercício antecipado | Compare em cada nó exercer com esperar | Put americana vale mais que a europeia | Provento sem ajuste pode pedir exercício
ramo: Black-Scholes | Usa preço, exercício, prazo, juros e vol | Só a volatilidade é uma escolha sua | N(d1) é o delta da call | Vale para opção europeia
ramo: Onde falha | Supõe volatilidade fixa e sem saltos | Dias gigantes são mais comuns que na curva | Ignora custos e ofertas separadas
ramo: Como usar | Tirar a implícita e comparar séries | Simular preço, prazo e volatilidade | Precificar série parada pelas vizinhas | Conferir se a calculadora está em europeia
numero: R$ 1,63 | call 41 numa árvore de um passo com ação a 40, a 44 ou 36
numero: 3 | dias além de 4 desvios no BOVA11; a normal previa 0,03
numero: 0,77 a 1,78 | preço teórico da PETRA45 com volatilidade de 20% a 45%
passo: Confira se a série é europeia ou americana e se há provento antes do vencimento
passo: Coloque preço, exercício, prazo em anos, juros e volatilidade na mesma base anual
passo: Teste duas ou três volatilidades e veja quanto o prêmio teórico muda em cada uma
passo: Se o modelo e a tela divergirem, desconfie primeiro da volatilidade que você usou
exemplo: Ação a 50 vai a 55 ou 45, juros 1%, call de 50 | Finais da call: 5 na alta e 0 na baixa; ações que copiam: 5 ÷ 10 = 0,5 | Peso: p = (1,01 − 0,90) ÷ 0,20 = 0,55 | A call vale 0,55 × 5 ÷ 1,01 = R$ 2,72
erro: Usar o peso p como chance de ganhar | p só serve para precificar; não diz a probabilidade real de a ação subir
erro: Usar Black-Scholes em put americana | Ele ignora o exercício antecipado; no exemplo a europeia sai 4,44 e a americana 4,76
erro: Confiar no centavo do preço teórico | A volatilidade é incerta: entre 20% e 45% o preço da PETRA45 mais que dobra
regra: Use o modelo como régua e tradutor de prêmio em volatilidade, nunca como preço garantido.
graf: bs-curva
pergunta: O modelo diz 1,33 usando 34% de volatilidade e a tela mostra 1,07 a 1,10. O mercado errou? | Não necessariamente. A 27,9% o modelo dá 1,08: a diferença é uma discordância sobre a volatilidade.

# opcoes-gregas
ideia: Cada grega diz quanto o prêmio muda quando preço, tempo, volatilidade ou juros andam um pouco.
ramo: Delta | Variação do prêmio se o ativo sobe R$ 1 | Call de 0 a 1, put de −1 a 0 | 100 calls de delta 0,50 = 50 ações | Não é a chance real de exercício
ramo: Gamma | Mostra quanto o delta muda | A favor de quem compra, contra quem vende | Maior no dinheiro e perto do fim
ramo: Theta | Custo de cada pregão que passa | Comprador paga, vendedor recebe | Receber tempo traz o risco do movimento | Cresce conforme o vencimento chega
ramo: Vega e rho | Vega: efeito de 1 ponto na implícita | Vega maior no dinheiro e no prazo longo | Rho: juros, pesa pouco no prazo curto
ramo: Somar pernas | Perna vendida entra com sinal negativo | Multiplique pela quantidade de cada uma | Some só pernas do mesmo ativo | Delta zerado dura pouco e exige ajuste
ramo: Onde a conta erra | Salto grande envelhece a foto das gregas | Delta pequeno não é risco pequeno | Para queda forte, recalcule o preço
numero: R$ 4,80 | theta por pregão em 100 PETRA45, num prêmio total de R$ 108
numero: R$ 0,83 | movimento diário que paga o theta da PETRA45 (2,0% da ação)
numero: 0,58 a 19,47 | put 192 simulada quando BOVA11 caiu de 201,69 a 172,42
passo: Multiplique cada grega pela quantidade e some as pernas, com sinal nas vendidas
passo: Diga quantas ações a posição imita hoje e quanto ganha ou perde por pregão parado
passo: Calcule em reais o efeito de a implícita cair 5 pontos sobre o total da posição
passo: Recalcule o preço num dia de 10% contra, pois as gregas não dão essa resposta
exemplo: Call a 0,90 com delta 0,40 e gamma 0,10, ativo sobe R$ 2 | Parte do delta: 0,40 × 2 = 0,80 | Parte do gamma: 0,10 × 4 ÷ 2 = 0,20 | Novo prêmio estimado: 0,90 + 0,80 + 0,20 = R$ 1,90
erro: Tratar o delta como fixo | Ele muda com preço, prazo e volatilidade: na PETRA45 vai de 0,50 a 0,64 com R$ 1
erro: Proteger call vendida comprando ação no exercício | Cada vaivém custa caro: em 1.000 calls, dois custam R$ 400 contra R$ 370 recebidos
erro: Olhar theta em centavos e achar que é pouco | A call 175 perde 7 centavos por pregão, o que são 13% do prêmio dela por dia
regra: Comprador paga o tempo para ter o movimento a favor; vendedor recebe o tempo e fica com o movimento contra.
graf: delta-preco
pergunta: Você tem 500 puts de delta −0,35 e a ação cai R$ 0,40. Quanto muda a posição, sem o gamma? | Ganha cerca de R$ 70: o delta total é −175 ações, e −175 × (−0,40) = 70.

# opcoes-coberta
ideia: Vender call das suas ações ou put com o dinheiro reservado paga um prêmio, mas o risco de queda continua seu.
ramo: Venda coberta | Tem a ação e vende uma call sobre ela | Teto: exercício − preço + prêmio | Empate na queda: preço − prêmio | Na alta forte você fica para trás
ramo: Put com caixa | Vende put e reserva o valor da compra | Preço efetivo: exercício − prêmio | Na queda forte, compra acima do mercado
ramo: Escolher o exercício | A que preço aceito vender ou comprar? | Perto paga mais e corta a alta antes | Tocar o exercício é mais comum que terminar
ramo: Contra o dinheiro parado | Compare o prêmio com o juro do caixa | Veja se a garantia continua rendendo | Não multiplique um mês bom por 17
ramo: Depois de vender | Deixar vencer se está longe do exercício | Recomprar quando vale poucos centavos | Aceitar o exercício é o plano funcionando | Vender cada vez mais baixo trava a perda
ramo: Sem cobertura | Call descoberta tem perda sem limite | Garantia pode subir no meio da crise | Salto de um dia não dá chance de sair
numero: 6,7% | teto da coberta: PETR4 a 41,57, call 43,98 a 0,37
numero: R$ 11 | sobra dos R$ 52 da put VALE3 sobre os R$ 41 de juro
numero: 32 vezes | perda da put simulada em 26/10/2026: R$ 18.890 sobre R$ 580
passo: Confirme que aceita vender na call, ou comprar na put, pelo exercício escolhido
passo: Calcule teto, empate e a perda em reais numa queda de 15% de um dia para o outro
passo: Compare o prêmio líquido com o que o mesmo dinheiro renderia sem risco no prazo
passo: Escreva antes o que fará se o preço chegar ao exercício e registre no diário
exemplo: Ação comprada a 30, call 32 vendida a 0,70, 300 unidades | Teto por unidade: 32 − 30 + 0,70 = 2,70 | Empate na queda: 30 − 0,70 = 29,30 | Ganho máximo de R$ 810 e, abaixo de 29,30, prejuízo
erro: Chamar o prêmio de renda garantida | É pagamento por risco: VALE3 a 46,39 daria perda de R$ 648 para ganhar R$ 52
erro: Vender outra call mais baixa depois da queda | No exemplo com PETR4 deu −R$ 114, contra +R$ 80 de quem deixou só a primeira venda
erro: Vender as ações e esquecer a call vendida | Recompre a call antes de vender as ações, senão a posição fica descoberta
regra: Só venda call ou put se você aceita, de verdade, entregar ou comprar a ação pelo exercício escolhido.
graf: coberta-petr
pergunta: PETR4 comprada a 41,57 e call 43,98 vendida a 0,37. A ação fecha a 36,98. Quanto perde em 100? | Perde R$ 422: a ação caiu R$ 459 e o prêmio de R$ 37 só amortece uma parte pequena.

# opcoes-travas
ideia: Trava é comprar uma opção e vender outra do mesmo tipo: ganho e perda ficam conhecidos desde a entrada.
ramo: As quatro travas | Alta com call: compra baixa e vende alta | Baixa com put: compra alta e vende baixa | Alta com put: vende alta e compra baixa | Baixa com call: vende baixa e compra alta
ramo: Débito: você paga | Risco é o valor pago mais custos | Ganho máximo: largura menos o débito | Empate: exercício comprado ajustado no débito
ramo: Crédito: você recebe | Ganho máximo é o valor recebido | Perda máxima: largura menos o crédito | Acerta muito, mas perde caro quando erra
ramo: Escolher exercícios | Mais retorno sobre risco, menos chance | Decida: não cai, sobe pouco ou sobe muito | Fração paga da largura mostra o preço
ramo: Executar e sair | Monte primeiro a comprada | Desmonte primeiro a vendida | Antes do fim raramente vale o máximo | Preço no exercício: feche antes do fim
ramo: Tamanho | Quantidade sai da perda máxima aceita | Travas no mesmo lado somam como uma só | Quatro ordens de corretagem pesam no lote
numero: R$ 221 | risco da trava 165/170 de BOVA11 em 100; ganho até R$ 279
numero: 88,8% | acerto para empatar a trava de puts 160/155 (conta simples)
numero: R$ 3,40 | trava 165/170 com BOVA11 já a 170 e 15 pregões: não vale 5
passo: Calcule débito ou crédito, ganho máximo, perda máxima e empate antes da ordem
passo: Divida a perda que você aceita pela perda por unidade para achar a quantidade
passo: Envie as duas pernas juntas; se for uma por vez, compre primeiro e venda depois
passo: Defina em que valor realiza o ganho e em que valor desiste antes de entrar
exemplo: PETR4 41,57: compra call 41,98 a 1,10 e vende 43,98 a 0,37 | Débito: 1,10 − 0,37 = 0,73, ou R$ 73 em 100 | Ganho máximo: 2,00 − 0,73 = 1,27, ou R$ 127 | Empate em 42,71, alta de 2,7% (a call sozinha pedia 3,6%)
erro: Vender a primeira perna para aproveitar o preço | Compre antes: no intervalo você estaria descoberto, com risco muito maior
erro: Olhar só o ganho máximo dividido pelo risco | A trava 170/175 paga 3,5 vezes, mas pede 3,7% de alta e tem 26% de chance no modelo
erro: Desmontar a comprada e ficar com a vendida | Isso vira venda a descoberto: a perda limitada só existe com as duas pernas
regra: Dimensione pela perda máxima da trava, nunca pelo crédito recebido nem pelo saldo disponível na conta.
graf: trava-alta
pergunta: Vende put 40 a 0,90 e compra put 38 a 0,35, em 300 unidades. Quanto recebe e quanto arrisca? | Recebe R$ 165 e arrisca R$ 435: a largura 2 menos o crédito 0,55 dá 1,45 por unidade. Empate em 39,45.

# opcoes-volatilidade
ideia: Essas estruturas apostam no tamanho do movimento: andar muito, ficar parado ou parar perto de um alvo.
ramo: Straddle e strangle | Straddle: call e put no mesmo exercício | Strangle: fora do dinheiro, custa menos | Precisam andar mais que o custo pago | Vender sem proteção: perda sem limite
ramo: Borboleta | Compra ponta, vende 2 no meio, compra ponta | Risco é só o que foi pago | Ganho cheio apenas no exercício do meio
ramo: Condor de ferro | Junta duas travas de crédito | Ganha se o preço ficar dentro da faixa | Perda máxima maior que o ganho | Quatro pernas para entrar e sair
ramo: Boi e vaca | Boi: vende 1 call e compra 2 acima | Vaca: compra 1 call e vende 2 acima | Boi perde mais se subir só um pouco | Vaca sem proteção: perda sem limite
ramo: Calendário | Vende a curta e compra a longa | Quer o preço perto do exercício na data | Queda da implícita prejudica | Série longa parada estraga a montagem
ramo: Saída e tamanho | Escreva alvo, limite de perda e prazo | Quantidade calculada pela perda máxima | Sem opinião própria, não há operação
numero: 6,26 | custo do straddle 165 de BOVA11; empates 158,74 e 171,26
numero: 60% e 33% | chance no modelo (vol 19%): condor e borboleta entre empates
numero: R$ 153 | crédito do condor em 100 unidades; R$ 40 de custo levam 1/4
passo: Decida sua opinião: vai andar muito, ficar parado, ficar na faixa ou agitar depois
passo: Calcule os dois empates e compare com o movimento que o preço das opções já embute
passo: Some as distâncias entre compra e venda de todas as pernas antes de montar
passo: Escreva o alvo, o limite de perda e a data de saída antes de enviar a ordem
exemplo: Borboleta 50, 55, 60 com calls a 6,00, 2,80 e 1,00 | Custo: 6,00 − 2 × 2,80 + 1,00 = 1,40 | Ganho máximo: 5 − 1,40 = 3,60, só com o ativo em 55 | Arrisca 1,40 para ganhar até 3,60; empates 51,40 e 58,60
erro: Comprar straddle só porque vai sair notícia | O preço já embute a notícia: a implícita cai depois e as duas opções podem encolher
erro: Achar o condor seguro porque acerta muito | No exemplo perde até 3,47 para ganhar 1,53: a perda passa do dobro
erro: Calcular o calendário como se a longa vencesse junto | A longa ainda tem valor no tempo: o resultado depende da implícita daquele dia
regra: Só compre volatilidade se você espera mais movimento que o embutido no preço, e venda apenas com as asas compradas.
graf: straddle
pergunta: No condor com crédito 1,53 (calls 170/175), o que acontece se o BOVA11 terminar em 173? | A trava de calls paga 3 e a de puts vence sem valor: perda de 1,47 por unidade, R$ 147 em 100.

# opcoes-protecao
ideia: Put protetora é um seguro: paga um prêmio certo para limitar a perda até uma data, e quase sempre não é usada.
ramo: Put protetora | Piso por ação: exercício − prêmio | Perda máxima: preço − exercício + prêmio | Na alta você ganha, menos o prêmio
ramo: Três escolhas | Exercício: o tamanho da franquia | Vencimento: até quando o seguro vale | Quantidade: quanto da posição cobre | Put mais distante custa menos e protege menos
ramo: Colar | Paga a put vendendo uma call | Perda e ganho ficam dentro de uma faixa | Custo zero entrega a alta acima do teto
ramo: Carteira inteira | Puts de BOVA11 ou de Ibovespa | Puts = valor × beta ÷ preço do BOVA11 | Beta alto pede exercício mais perto | Carteira pode não seguir o índice
ramo: Alternativas | Vender parte da posição sem pagar prêmio | Stop não protege contra abertura em gap | Vender a ação e comprar call
ramo: Antes, durante e depois | Defina o risco e a data em que acaba | Put que ganhou: realizar, trocar ou esperar | Venda o resto da put para recuperar custo
numero: 5,1% | perda máxima de PETR4 41,57 com put 39,98 a 0,54 (R$ 213)
numero: R$ 291 | seguro de carteira de R$ 49.500 com 300 puts 160 de BOVA11
numero: R$ 1.791 | perda travada nessa carteira, se ela seguir o índice
passo: Defina qual queda você não suporta, até que data e quanto aceita pagar pelo seguro
passo: Calcule a quantidade: valor da carteira vezes o beta, dividido pelo preço do BOVA11
passo: Compare as ofertas de BOVA11 e de Ibovespa e compare com só reduzir a posição
passo: Passado o evento, venda a put que sobrou em vez de deixar virar pó por esquecimento
exemplo: Ação a 30, put 28 a 0,60, 500 unidades | Custo: 500 × 0,60 = R$ 300 | Piso: 28 − 0,60 = 27,40 por ação | Perda máxima até o vencimento: (30 − 27,40) × 500 = R$ 1.300
erro: Manter proteção curta o tempo todo | A 1,3% a cada três semanas passa de 20% ao ano: proteja períodos com motivo
erro: Comprar put só depois do susto | A implícita já subiu e o seguro sai caro: compre antes, se houver risco com data
erro: Comprar muito mais puts que a posição coberta | Vira aposta na queda; calcule a quantidade pelo valor da carteira e pelo beta
regra: Proteção boa tem motivo e data; se você precisa de seguro o tempo todo, a posição está grande demais.
graf: put-protetora
pergunta: Carteira de R$ 33.000 com beta 1 e BOVA11 a 165: quantas puts e o que se perde se o índice parar? | São 200 puts (33.000 ÷ 165). Se o índice não andar, as puts vencem sem valor e perde-se o prêmio.

# opcoes-rolagem
ideia: No vencimento o que está dentro do dinheiro é exercido sozinho, e rolar fecha um resultado e abre outro risco.
ramo: Dia do vencimento | Mensal: terceira sexta-feira do mês | Sem pregão, vale o pregão anterior | Dentro do dinheiro: exercício automático | Titular pode pedir contrário exercício
ramo: Dinheiro do exercício | Centavos dentro já viram ações na conta | Quem só quer o ganho vende antes do fim | Corretora pode encerrar sem garantia
ramo: Riscos da reta final | Preço colado: uma perna exercida, outra não | Gamma alto: prêmio salta com pouco | Americana pode ser exercida antes
ramo: Rolagem | São duas operações: fechar e abrir | O prejuízo da primeira está realizado | A nova faria sentido sozinha? | Compare sempre com aceitar o exercício
ramo: Regras de saída | O que precisa acontecer e até quando | Valor de realizar e de desistir | Data para sair de qualquer jeito | Nunca dobre a quantidade para recuperar
ramo: Semana do vencimento | Liste séries e distância até o preço | Confira dinheiro e ações necessários | No dia, faça cedo: a liquidez some
numero: R$ 41.980 | para pagar o exercício de 1.000 calls de exercício 41,98
numero: R$ 223 | prejuízo realizado ao recomprar a 6,00 a call vendida a 3,77
numero: 169,34 | BOVA11 acima disso para rolar bater entregar (hipotético)
passo: Anote no calendário a data de vencimento no momento da entrada da operação
passo: Na segunda da semana, liste cada série, a distância do preço e o caixa de um exercício
passo: Antes de rolar, coloque a conta de entregar ao lado e some o prejuízo já realizado
passo: Feche a trava antes do fim quando o preço estiver perto de um dos exercícios
exemplo: Put vendida a 0,50, recompra a 1,40, nova a 1,80 (300) | Realizado: (0,50 − 1,40) × 300 = perda de R$ 270 | Nova venda: 1,80 × 300 = R$ 540 | Há R$ 270 em caixa, R$ 270 já perdidos e uma nova obrigação aberta
erro: Dizer "rolei e ainda recebi" e achar que deu lucro | A recompra foi prejuízo realizado e o prêmio novo é obrigação, ainda não é lucro
erro: Levar trava colada no exercício até o fim | A 169,90 só a call 165 é exercida: sobram 100 cotas (R$ 16.500) no fim de semana
erro: Rolar de novo dobrando a quantidade | Cada rolagem aumenta a aposta no mesmo erro: fixe o máximo, de preferência zero ou uma
regra: Role só se a nova posição valer a pena sozinha; senão, encerre ou aceite o exercício que você já previa.
graf: gamma-fim
pergunta: Você tem 200 calls 41,98 e PETR4 termina a 42,50. O que acontece se não fizer nada? | Há exercício automático: paga R$ 8.396 e recebe ações que valem R$ 8.500. Para evitar, venda as calls antes.

# opcoes-b3
ideia: Comece pequeno: confira a regra na fonte, conte custos e imposto e defina a perda máxima antes de cada ordem.
ramo: Regras da série | Put de ação ou ETF é europeia | Call: veja o estilo na plataforma | Vencimento na terceira sexta-feira | Proventos podem ajustar o exercício
ramo: Garantia e custos | Comprador paga o prêmio, sem margem | Vendedor descoberto deposita margem | Margem sobe quando o mercado vira contra | Distância das ofertas é o maior custo
ramo: Imposto | 20% no day trade e 15% nas demais | Sem isenção de R$ 20.000 para opções | Prejuízo de day trade só compensa day trade | DARF 6015 até o fim do mês seguinte
ramo: Quatro etapas | 20 operações no papel com plano escrito | Um lote, risco definido e 1% por vez | Revisar após 30 operações reais | Dobrar só com plano seguido e lucro líquido
ramo: Regras fixas | Nenhuma venda descoberta no começo | Nenhuma série sem oferta dos dois lados | Toda operação com data de saída | Parar no mês ao perder 4% do capital
ramo: Ficha antes da ordem | Estrutura, pernas e vencimento | Débito, perda máxima e ganho máximo | Empate e saída por data e preço
numero: 15% e 20% | imposto sobre ganho em opções: comum e day trade
numero: R$ 9.044 | sobra de R$ 10.000 após 10 perdas seguidas arriscando 1%
numero: 20% | custo de ida e volta: calls 175 e 180 de BOVA11
passo: Confira estilo, vencimento, lote e ofertas da série na plataforma e na fonte da B3
passo: Calcule 1% do capital separado e só entre se a perda máxima couber nesse valor
passo: Preencha a ficha com pernas, perda máxima, empate e saída antes de enviar a ordem
passo: Guarde as notas, separe day trade de operação comum e apure o imposto no mês
exemplo: Capital de R$ 25.000, limite 1%, trava de perda 1,54 | Limite por operação: R$ 250 | Unidades: 250 ÷ 1,54 = 162, arredonde para o lote de 100 | 100 unidades, com perda máxima de R$ 154
erro: Achar que a isenção de R$ 20.000 cobre opções | Ela vale para ações à vista (e ouro): ganho com opções paga 15% ou 20%
erro: Calcular resultado sem custos nem imposto | Em operação pequena eles mudam o sinal; some tudo antes de dizer que ganhou
erro: Abater prejuízo comum do ganho de day trade | Day trade só compensa day trade: R$ 200 de ganho pagam R$ 40 mesmo com perda comum
regra: Começar pequeno não é comprar opção barata: é arriscar até 1% por operação, com perda máxima conhecida.
graf: perdas-seguidas
pergunta: Ganhou R$ 620 numa trava e perdeu R$ 220 numa call no mês, fora de day trade. Qual o imposto? | Ganho líquido de R$ 400 a 15% dá R$ 60, antes de abater a retenção na fonte e os custos ainda não descontados.
