# risco-stop
ideia: Stop é o preço em que a ideia da operação deixa de valer. Ele é definido antes da entrada.
ramo: Para que serve | Marca o ponto em que o padrão falhou | Transforma perda sem tamanho em conhecida | A perda real ainda pode ser maior
ramo: Onde colocar | Compra: abaixo do último fundo confirmado | Venda: acima do último topo confirmado | Folga decidida antes, ex.: 30 pontos no WIN | Evite número redondo: 9,97 em vez de 10,00
ramo: Stop longe | Opere menos contratos | Espere corrigir e entre mais perto | Não coube um contrato: não opere
ramo: Mover o stop | Na compra só sobe; na venda só desce | Suba quando surgir um novo fundo mais alto | Pode sair antes, por regra escrita
ramo: O que a ordem não garante | Preço pode saltar e a ordem não executar | Deslizamento: sai pior que o esperado | Gap: abre o dia já além do stop
ramo: Cumprir | Envie a ordem à corretora junto da entrada | Não aguenta ver chegar: mão grande | Abriu além do stop: saia, não espere
numero: R$ 200 | custo do stop de 200 pontos com 5 contratos de WIN
numero: R$ 2.000 | perda no exemplo sem o stop: dez vezes a planejada
numero: 20,58 | queda por ação em VALE3 de 80,00 a 59,42 em 2026
passo: Ache no gráfico o preço que desmente a ideia, antes de pensar na entrada
passo: Meça a distância entre a entrada e esse preço, somando a folga
passo: Calcule a quantidade para essa distância custar o que você aceita perder
passo: Envie o stop junto com a entrada e só o mova a favor da operação
exemplo: Stop abaixo do fundo no mini-índice | Compra a 131.450, fundo em 131.230 e folga de 30 pontos | Stop: 131.230 − 30 = 131.200, distância de 250 pontos | 250 × R$ 0,20 × 4 contratos | Stop em 131.200, com R$ 200 de risco antes de custos
erro: Escolher o stop pelo dinheiro que quer arriscar | O gráfico define o lugar; o dinheiro define a quantidade
erro: Afastar o stop quando o preço chega perto | Saia no preço escrito; para voltar, espere novo sinal e refaça a conta
erro: Encostar o stop em cima do fundo | Deixe uma folga fixa para a oscilação comum não tirar você
regra: Primeiro o preço que desmente a ideia, depois a quantidade. Stop na compra só sobe.
graf: vale-perdeu
pergunta: Por que uma ordem stop limitada pode deixar a posição aberta? | Disparada, vira ordem limitada; se o preço salta além do limite, não há execução.

# risco-tamanho
ideia: A quantidade sai do risco em dinheiro dividido pelo risco de um contrato, arredondada para baixo.
ramo: A conta | Decida quanto aceita perder na operação | WIN: pontos × R$ 0,20 por contrato | WDO: pontos × R$ 10 por contrato | Divida e arredonde sempre para baixo
ramo: Orçamento de risco | Fração pequena: Lemos propõe no máximo 1% | Vários autores falam em até 2% | Use só dinheiro separado para operar
ramo: Custos | Some taxas e deslizamento antes de dividir | Exemplo do curso: R$ 1,50 por contrato | Tire seus valores das notas de corretagem
ramo: Stop largo, mão menor | Com R$ 200 e 150 pontos: 6 contratos | 300 pontos: 3 contratos | Mão fixa muda o risco sem você ver
ramo: Margem não é risco | Margem diz quantos dá para abrir | O plano diz quantos você deve abrir | Ponha quantidade máxima na plataforma
ramo: Ações | Risco por ação: entrada menos stop | Ponha um teto de valor por papel | Compare com a oscilação diária do papel
numero: R$ 30 | 1% de uma conta de R$ 3.000: um contrato com 150 pontos
numero: 19 | contratos que R$ 3.000 abririam com margem de R$ 155
numero: R$ 760 | perda com 19 contratos e 200 pontos contra: 1/4 da conta
passo: Defina quanto em reais aceita perder se o stop for executado
passo: Calcule o custo de um contrato até o stop, já com taxas e deslizamento
passo: Divida o orçamento por esse custo e arredonde para baixo
passo: Se der menos de um contrato, fique fora ou espere entrada com stop mais curto
exemplo: Quantos contratos de WIN cabem em R$ 10.000 | Risco de 1%: orçamento de R$ 100 | Stop de 150 pontos: 150 × 0,20 + 1,50 = R$ 31,50 | 100 ÷ 31,50 = 3,17 | 3 contratos, com risco de R$ 94,50
erro: Usar sempre a mesma quantidade | Recalcule a cada stop: 5 contratos arriscam de R$ 100 a R$ 600 conforme a distância
erro: Arredondar a quantidade para cima | Arredonde para baixo; se der 0,8 contrato, a resposta é zero
erro: Operar o tanto que a margem da corretora libera | Siga o seu limite escrito, não o que a plataforma permite
regra: Quantidade é orçamento dividido pelo risco de um contrato, sempre arredondada para baixo.
graf: contratos-stop
pergunta: Orçamento de R$ 60 e stop de 350 pontos no WIN: o que fazer? | Ficar fora: um contrato arriscaria R$ 70, acima do combinado, então a quantidade é zero.

# risco-retorno
ideia: Antes de entrar, meça quantas vezes o risco o alvo paga e quanto precisa acertar para empatar.
ramo: A medida | Distância ao alvo ÷ distância ao stop | Risco 200 e alvo 500: paga 2,5 vezes | A quantidade não muda essa relação
ramo: Acerto para empatar | 1 ÷ (1 + vezes o risco) | Paga 1 vez: precisa de 50% | Paga 2 vezes: 33,3% | Alvo longe é tocado menos vezes
ramo: Alvo no gráfico | Marque o primeiro topo ou barreira no caminho | Obstáculo antes de 1 vez: entrada atrasada | Sem alvo fixo, tenha regra para sair no ganho
ramo: Custos | Custo entra no ganho e na perda | Stop de 50 pontos: custo é 15% do risco | Stop de 500 pontos: custo é 1,5%
ramo: Planejada e realizada | Sair cedo ou furar o stop muda a conta | Meça: ganho médio ÷ perda média | Perto do alvo, o que resta paga pouco
ramo: Saídas parciais | Dão conforto e reduzem o ganho máximo | Não diminuem a perda do stop direto | Decida antes, nunca na hora
numero: 53,75% | acerto para empatar: stop e alvo de 100 pontos no WIN
numero: 3x para 2x | ganho em vezes o risco, com parcial de 2 em 200 pontos
numero: 0,23 vez | o que resta: compra em 131.000 já a 131.450, alvo 131.600
passo: Marque o stop pelo gráfico e o primeiro obstáculo no caminho do preço
passo: Divida a distância do obstáculo pela do stop para achar quantas vezes paga
passo: Compare o seu acerto medido com o mínimo, já com os custos
passo: Recuse a entrada abaixo do seu mínimo e defina o plano de saída antes
exemplo: Vale a pena uma compra no mini-índice? | Compra a 130.400, stop a 130.150: risco de 250 | Resistência em 130.900: retorno de 500 | Relação: 500 ÷ 250 = 2 | Paga 2 vezes o risco e empata com 33,3% de acerto, antes de custos
erro: Encurtar o stop para a relação ficar bonita | Deixe o stop onde o gráfico pede; stop curto demais é acionado mais vezes
erro: Esticar o alvo além de um obstáculo | Meça o alvo até o primeiro topo ou barreira do caminho
erro: Julgar o método pela relação que foi planejada | Calcule todo mês a realizada: média dos ganhos ÷ média das perdas
regra: Sem vantagem no acerto, mudar o alvo não cria lucro: compare seu acerto com o mínimo da relação.
graf: acerto-minimo
pergunta: Um método acerta 45% com alvo de 1 vez o risco. Ganha ou perde? | Perde, porque essa relação exige 50% só para empatar, ainda antes dos custos.

# risco-expectativa
ideia: Expectativa é quanto o método paga em média por operação, já com o tamanho das perdas e os custos.
ramo: A conta | Acerto × ganho médio | Menos erro × perda média | Menos o custo por operação
ramo: Acerto não basta | 80% de acerto pode perder dinheiro | 30% de acerto pode ganhar | A perda grande é o que costuma estragar
ramo: Em vezes o risco | Resultado líquido ÷ risco planejado | Permite comparar mãos diferentes | Perda pior que 1 vez denuncia stop furado
ramo: Amostra | Menos de 30 operações: não conclua | 25 operações: erro de cerca de 20 pontos | 400 operações: cerca de 5 pontos
ramo: Poucos ganhos grandes | Apague os 3 maiores ganhos e some de novo | Realizar cedo corta o que paga as contas | Pular sinal pode perder a grande
ramo: O que muda o número | Entrada em contexto melhor | Perda média igual à planejada | Ganho sem encurtar e menos custo
numero: 62% | acerto de 25 mil clientes de câmbio que ainda perdiam
numero: −2,98 | pontos por operação: ganhavam 43 e perdiam 78
numero: R$ 20 | média por operação: 40% de acerto, ganha 200, perde 100
passo: Separe as operações de um só método, com o risco planejado anotado
passo: Calcule o acerto, o ganho médio, a perda média e o custo por operação
passo: Compare três médias: todas, as dentro do plano e as desviadas
passo: Junte cerca de 100 operações antes de levar o número a sério
exemplo: Uma perda furada em cada dez muda o sinal | 45% de acerto, ganha 150, perde 100, custo 8: +R$ 4,50 | Uma em cada dez passa a perder R$ 400, por stop tirado | 67,50 − 85 − 8 = −25,50 | O método passa a perder R$ 25,50 por operação
erro: Julgar o método pela taxa de acerto | Calcule o ganho médio, a perda média e o custo antes de concluir
erro: Concluir com dez operações | Junte amostra do mesmo tipo de entrada, com alta, baixa e lateral
erro: Tirar as piores perdas da conta por serem exceção | Mantenha todas: elas fazem parte do que você realmente faz
regra: Meça em vezes o risco e não deixe a perda média passar do planejado.
graf: expectativa-acerto
pergunta: Acerto de 50%, ganho de R$ 120, perda de R$ 100 e custo de R$ 12: é positivo? | Não: 60 menos 50 dá R$ 10, e tirando o custo de R$ 12 sobra uma perda de R$ 2.

# risco-sequencias
ideia: Muitas perdas seguidas são normais; o risco por operação decide se isso é incômodo ou o fim.
ramo: A moeda não lembra | Após 4 perdas a chance continua a mesma | Ganhos seguidos não mudam a próxima | Dias laterais alongam as sequências
ramo: Sequência esperada | Com 40% de acerto, 8 seguidas é comum | Com 60%, é raro | Compare antes de dizer que quebrou
ramo: Risco de ruína | Defina o ponto em que você não continua | 1% de risco quase nunca cai pela metade | 5% de risco caiu pela metade em 49,5%
ramo: Posições juntas | 3 de 1% que andam juntas valem 3% | Some o risco da ideia inteira | Simulado: cair 30% vai de 0,4% a 22,3%
ramo: Escolher o risco | Queda suportável ÷ sequência plausível | 10% de queda ÷ 10 perdas = 1% | Sem vantagem provada, use o mínimo
ramo: Degraus combinados | Sequência comum: siga o plano | Maior: meia mão e revisão | Muito além: volte ao simulador
numero: 49% | chance de 8 perdas seguidas em 100 operações, 40% de acerto
numero: 41% | o que 5 perdas com risco de 10% tiram da conta
numero: 62,9% | chance de cair 20% com 3 posições juntas (simulação)
passo: Anote a queda que você aguenta sem mudar o comportamento
passo: Veja qual sequência de perdas é plausível com o seu acerto
passo: Divida a queda pela sequência para achar o risco máximo por operação
passo: Escreva o que fazer em cada tamanho de sequência, antes que ela venha
exemplo: Que risco usar numa conta de R$ 10.000 | Aguenta cair 12% e espera até 8 perdas seguidas | 12% ÷ 8 = 1,5% | 1,5% de 10.000 = R$ 150 | Até R$ 150 por operação; R$ 100 deixa folga
erro: Aumentar a mão porque agora tem de vir um ganho | Mantenha o risco: a chance é a mesma da primeira operação
erro: Largar o método na sexta perda seguida | Compare com o esperado para o seu acerto antes de decidir
erro: Fazer aposta grande por confiar na vantagem | Use risco pequeno: com 10% por operação, 99,3% caíram pela metade
regra: Risco por operação é a queda que você aguenta dividida pela sequência de perdas plausível.
graf: sequencia-chance
pergunta: Três compras dependem do mesmo movimento e o risco por ideia é 1%. Quanto em cada uma? | Cerca de 0,33%, porque as três perdem juntas e contam como uma posição só.

# risco-drawdown
ideia: Drawdown é quanto a conta caiu do maior saldo; limites escritos antes impedem o buraco de crescer.
ramo: Medir a queda | Maior saldo menos atual, dividido pelo maior | Anote o saldo no fim de cada dia | Depósito e saque não são resultado
ramo: A volta é maior | Caiu 10%: precisa de 11,1% | Caiu 20%: precisa de 25% | Caiu 50%: precisa de 100%
ramo: Quatro limites | Operação R$ 100, numa conta de R$ 10.000 | Dia R$ 250: fecha a plataforma | Semana R$ 500 e mês R$ 1.000 | Máximo de 3 entradas no dia
ramo: Antes de cada ordem | Espaço: limite do dia menos o já perdido | O risco novo tem de caber no espaço | Posição aberta já ocupa parte dele
ramo: Reduzir e aumentar | Queda de 5% a 10%: metade da mão | Acima de 10%: um contrato ou simulador | Aumente só em topo novo e plano cumprido
ramo: Respeitar o limite | Trave perda e quantidade na plataforma | Sem meta fixa de ganho diário | Volte em degraus, sem prazo
numero: 42,9% | ganho necessário para voltar de uma queda de 30%
numero: 39 | perdas seguidas suportadas com cortes em 5% e 8%, até 15%
numero: R$ 650 | custo da redução de mão na fila de exemplo de 60 operações
passo: Escreva em reais os limites de operação, dia, semana e mês
passo: Calcule o espaço que sobra no dia antes de enviar cada ordem
passo: Reduza a mão pela regra quando a queda passar do patamar combinado
passo: Ao bater o limite, cancele ordens, zere e feche a plataforma
exemplo: Cabe a terceira entrada do dia? | Limite de R$ 250, com perdas de R$ 100 e R$ 84 | Sobram R$ 66 | Stop de 200 pontos custa R$ 40 por contrato | Cabe 1 contrato, e não o número de sempre
erro: Contar a queda a partir do depósito | Meça do maior saldo que a conta já teve
erro: Mudar o limite no dia em que ele é atingido | Pare na hora e só revise os números fora do pregão
erro: Aumentar a mão para encurtar a recuperação | Volte em degraus e só aumente com amostra e plano cumprido
regra: Antes de cada ordem, confira se o risco novo cabe no que sobrou do limite do dia.
graf: recuperacao
pergunta: A conta foi a R$ 11.800 e está em R$ 10.620. Qual o drawdown? | 10%, porque se mede do maior saldo: caiu R$ 1.180 de R$ 11.800 e precisa de 11,1% para voltar.

# risco-carteira
ideia: O limite vale para a soma do que está aberto, e contra o gap a proteção é o tamanho da posição.
ramo: Risco total | Some (preço atual − stop) × quantidade | Defina teto, ex.: 3% em vários dias | Lucro em aberto também está em risco
ramo: Aumentar a posição | Só no ganho, nunca na perda | Segunda mão menor, no máximo metade | O stop de tudo sobe e cabe no orçamento
ramo: Correlação | ITUB4 e BOVA11: 0,80, quase a mesma aposta | PETR4 e VALE3: 0,08 no período | Em pânico geral, tudo pode andar junto
ramo: Gap de abertura | Stop não protege entre fechar e abrir | A execução vem no primeiro preço que houver | Salto pode ser bonificação ou dividendo
ramo: Sem stop que segure | Simule 5% e 15% contra antes de dormir | Reduza em eleição, juros e balanço | Não carregue day trade perdedor
ramo: Fechar o dia | Uma linha por posição e uma de total | Coluna do stop e coluna com 10% contra | Total assusta: reduza antes do fechamento
numero: 16,2% | queda na abertura do BOVA11 após o 2º turno de 2026
numero: 18 vezes | o risco planejado: perda nesse gap com stop em 199,89
numero: 54 | gaps acima de 2% em PETR4, 2024 a 2026, o maior da lista
passo: Some o risco de tudo que está aberto antes de abrir outra posição
passo: Junte como uma só as posições que dependem do mesmo movimento
passo: Calcule a exposição máxima: perda aceita ÷ gap que quer suportar
passo: Antes do fechamento, reduza o que mudaria o seu mês num gap contra
exemplo: Quanto aplicar pensando no gap | Conta de R$ 20.000 aceita perder 6% num evento extremo | Perda aceita: R$ 1.200 | Gap suposto de 15%: 1.200 ÷ 0,15 | Exposição máxima de R$ 8.000, mesmo que o stop permita mais
erro: Achar que três ativos parecidos são diversificação | Trate como uma posição grande e some os riscos
erro: Confiar no stop em véspera de evento | Reduza a quantidade ou saia antes de datas marcadas
erro: Fazer preço médio na perda e chamar de aumento | Aumente só a favor, com o stop do conjunto dentro do orçamento
regra: O stop controla o risco no pregão; contra o gap, quem controla é a quantidade.
graf: bova-gap
pergunta: Por que o stop não protege contra gap? | Porque entre o fechamento e a abertura não há negócio; a ordem sai no primeiro preço disponível.

# psicologia-fomo
ideia: Entrar atrasado, por medo de ficar de fora, aumenta o risco e encurta o retorno ao mesmo tempo.
ramo: O que é FOMO | Medo de ficar de fora de um movimento | Ordem a mercado sem stop pensado | Quem não entrou não perdeu dinheiro
ramo: Custo do atraso | Entrada fica longe do stop | E fica perto do alvo | Apertar o stop põe ele no meio do nada
ramo: Gatilhos | Candle grande ou abertura com gap | Sinal que você pulou e deu certo | Ganho alheio em rede social ou dica
ramo: Preço limite | Entrada planejada + 1/4 do risco, na compra | Ou o preço que ainda paga o mínimo | Escreva antes do sinal disparar
ramo: Movimento perdido | Anote se havia sinal no plano | Espere a correção com stop perto | Novo fundo pode dar outra operação
ramo: Já entrou atrasado | Ponha o stop que o gráfico pede | Reduza até caber no orçamento | Nem um contrato cabe: zere
numero: 0,12 vez | o risco: paga a entrada atrasada; no plano pagava 5,3
numero: R$ 510 | risco da compra atrasada com 3 contratos; no plano, R$ 90
numero: 90% | acerto quase necessário para empatar na entrada atrasada
passo: Escreva o stop e o preço limite antes de o sinal disparar
passo: Pergunte onde é o stop e quanto ele custa com a sua mão normal
passo: Compare o preço atual com o limite e recuse se tiver passado
passo: Anote o movimento perdido e espere a próxima oportunidade do plano
exemplo: Ainda vale entrar depois do disparo? | Plano: compra a 131.000, stop 130.800, alvo 131.600 | Preço em 131.300: risco de 500 e retorno de 300 | 300 ÷ 500 = 0,6, contra 3 no plano | Não vale: com mínimo de 1,5, o limite era 131.120
erro: Entrar a mercado no maior candle do dia | Compare com o preço limite e espere a correção
erro: Encurtar o stop para o atraso caber | Use o stop do gráfico e reduza a quantidade, ou não entre
erro: Compensar o movimento perdido com mão maior | Anote o motivo e siga o plano na próxima, com a mão normal
regra: Se o preço passou do limite escrito antes do sinal, a operação passou.
graf: entrada-tarde
pergunta: Entrada planejada em 130.000 e stop em 129.840. Qual a entrada máxima pela regra de um quarto? | 130.040: o risco é de 160 pontos, e um quarto dele, 40, é o máximo somado à entrada.

# psicologia-tilt
ideia: Tilt é trocar o plano pela vontade de desfazer a perda: entrar sem sinal, tirar o stop, dobrar a mão.
ramo: O que é o tilt | O objetivo vira desfazer a perda | Entrar de novo sem sinal | Afastar o stop ou aumentar a mão
ramo: Tirar o stop engana | Muitas vezes o preço volta e alivia | A média não melhora nada | O pior mês fica muito maior
ramo: Dobrar a mão | 3 contratos viram 24 na 4ª tentativa | Muito em jogo para ganhar pouco | Preço médio para baixo é a mesma coisa
ramo: Sinais de aviso | Entrada logo depois do stop | Mais contratos que o calculado | Pensar: falta só isso para zerar
ramo: Interrupção mecânica | 1 stop: espere dois candles | 2 stops: meia mão | Mexeu no stop contra: o dia acabou
ramo: Depois do dia ruim | Anote horário, mão e onde estava o stop | Ache a primeira ação fora do plano | Sem meta de recuperação no dia seguinte
numero: R$ 8.200 | pior mês simulado sem stop; com stop, R$ 3.600
numero: 14,9% | meses sem stop com perda de R$ 2.000 ou mais (simulação)
numero: R$ 1.800 | em jogo na 4ª perda dobrando, a partir de 3 contratos
passo: Escreva o stop antes e envie a ordem junto com a entrada
passo: Depois de um stop, saia da cadeira e espere dois candles fecharem
passo: Depois de dois stops, corte a mão pela metade
passo: Feche a plataforma no limite do dia, na terceira entrada ou se afastar o stop
exemplo: Quanto custa dobrar a mão três vezes | Começa com 4 contratos e stop de 150 pontos | Primeira perda: 4 × 150 × 0,20 = R$ 120 | Dobrando: mais R$ 240 e depois mais R$ 480 | R$ 840 em três perdas, contra R$ 360 com mão fixa
erro: Medir o hábito de segurar pelas vezes em que deu certo | Some também o mês inteiro: poucas perdas grandes anulam os alívios
erro: Ter um stop máximo que só existe na cabeça | Ponha a ordem na corretora e use as travas da plataforma
erro: Perdoar o desvio porque a operação deu lucro | Encerre o dia e registre como desvio, mesmo no ganho
regra: Se afastou ou cancelou o stop, o dia acabou, mesmo que a operação tenha dado lucro.
graf: vale-voltou
pergunta: Sem stop há mais meses positivos. Por que ainda é pior? | Porque troca várias perdas pequenas por poucas enormes: a média não melhora e o pior caso cresce.

# psicologia-vies
ideia: Viés é um desvio que se repete; contra ele funciona regra escrita antes, não esforço na hora.
ramo: Ganho e perda | No ganho, a pessoa garante cedo | Na perda, prefere arriscar | A perda pesa cerca de 2 vezes o ganho
ramo: Disposição e âncora | Vende cedo o ganho e carrega a perda | O preço de entrada vira âncora | Pergunte: eu compraria aqui agora?
ramo: Confirmação e recência | Depois de comprar, só se vê o que apoia | 5 perdas não deixam o ganho devendo | Três erros seguidos não pedem método novo
ramo: Confiança demais | Boa fase sobe a mão e as entradas | Girar muito custa caro | Aumente só com amostra e saldo
ramo: Quem sumiu da história | Livros mostram quem deu certo | Sorte sozinha cria campeões | Pergunte quantos fizeram igual e quebraram
ramo: Contornar | Stop escrito e na corretora | Meça um viés por mês no histórico | Imagine que deu errado e diga o motivo
numero: 92% | preferiram arriscar a aceitar a perda certa (95 pessoas)
numero: 97% | perderam: day traders de índice com 300 pregões, 2013-2015
numero: 14,8% x 9,8% | ganhos e perdas realizados em 10 mil contas (EUA)
passo: Escreva antes da entrada o que invalida a ideia, com stop e alvo
passo: Diante da perda aberta, pergunte se compraria esse preço agora
passo: Escolha um viés por mês e meça no seu histórico antes de olhar o dinheiro
passo: Transforme a diferença encontrada em uma regra que dê para conferir
exemplo: Perda certa ou aposta para escapar? | Sair agora: perder R$ 200 com certeza | Segurar: 80% de chance de perder R$ 280, 20% de zerar | Média da aposta: 0,8 × 280 = R$ 224 | A perda certa é R$ 24 melhor, mesmo que o impulso escolha a aposta
erro: Esperar o preço voltar ao que você pagou para sair | Pergunte se compraria aqui; o mercado não sabe seu preço de entrada
erro: Procurar notícia que apoie a posição aberta | Siga o stop e o alvo escritos antes
erro: Achar que conhecer o nome do viés já protege | Use ordem na corretora, saída definida e revisão em blocos
regra: Onde o viés age, decida antes e por escrito: stop, saída e tamanho.
graf: reflexo
pergunta: Se eu estivesse fora, compraria aqui? Contra qual viés essa pergunta serve? | A âncora no preço de entrada: se a resposta é não, a posição só continua por causa do que você pagou.

# psicologia-diario
ideia: O diário registra o que você decidiu antes do resultado e mostra quanto os desvios custam.
ramo: O que anotar | Sinal, entrada, stop, alvo e contratos | Saída e resultado líquido | Cumpriu o plano? Sim ou não
ramo: Decisão x resultado | No plano e perdeu: custo do negócio | Fora do plano e ganhou: lucro perigoso | Nota de 0 a 3: sinal, mão e stop
ramo: Revisão | Fim do dia: 10 minutos | Fim de semana: 30 minutos, um só ponto | Fim do mês: 1 hora com as médias
ramo: Custo dos desvios | Compare o plano com o real | Separe por tipo de desvio | Comece pelo mais caro
ramo: Regras se-então | Se (o que vejo), então (o que faço) | Se for stopado, espero dois candles | Poucas regras, uma nova por vez
ramo: Rotina | Antes: agenda, níveis e limite do dia | Durante: conta o espaço antes da ordem | Dia difícil: versão mínima do diário
numero: R$ 1.440 | custo de três stops tirados em 20 operações (exemplo)
numero: 90% | execução certa em 60 operações que ainda custou R$ 600
numero: 3 campos | stop original, plano cumprido e tipo de sinal valem mais
passo: Anote antes da ordem o sinal, a entrada, o stop, o alvo e os contratos
passo: Complete no fim do dia a saída, o resultado e se cumpriu o plano
passo: Some no fim do mês o resultado do plano e o real, lado a lado
passo: Escolha o desvio mais caro e escreva uma regra se-então para ele
exemplo: O que mostra um dia com três entradas | 1ª: no plano, perdeu R$ 90, nota 3 | 2ª: sem sinal e 5 contratos, perdeu R$ 150, nota 1 | Sobravam R$ 10 do limite de R$ 250: a 3ª não foi enviada | O desvio é entrar logo após o stop: regra da pausa de dois candles
erro: Escrever o stop depois que a operação acabou | Anote o stop original antes; sem ele não se mede em vezes o risco
erro: Revisar só o dinheiro que ganhou ou perdeu | Julgue a execução: sinal no plano, quantidade certa e stop respeitado
erro: Criar dez regras de uma vez | Fique com poucas, à vista, e teste uma nova por vez
regra: Julgue a decisão separada do dinheiro: lucro fora do plano conta como erro.
graf: com-desvio
pergunta: Uma operação fora do plano deu lucro. Como marcar no diário? | Como desvio, com o mesmo peso de um erro, porque o lucro ensina a repetir o que um dia sai caro.

# risco-plano
ideia: O plano é uma página de números decididos com calma, para cumprir com o pregão aberto.
ramo: Capital e queda | Separe dinheiro só para operar | Decida a queda que para tudo | No exemplo: 10% de R$ 10.000
ramo: Risco e limites | Risco: queda ÷ sequência de perdas | R$ 100 por operação e R$ 250 no dia | R$ 500 na semana e 3 entradas no dia
ramo: Tabela de contratos | Calcule antes, já com o custo | 200 pontos: 2 contratos com R$ 100 | Acima de 490 pontos: não opere
ramo: Entrada e saída | Um ou dois sinais que dê para conferir | Stop com folga de 30 pontos, na ordem | Alvo mínimo de 1,5 vez o risco
ramo: Parar e voltar | Queda de R$ 500: metade dos contratos | Queda de R$ 1.000: para e revisa | Internet caiu: celular e telefone da mesa
ramo: Testar antes | 50 casos no histórico | 50 a 100 operações no simulador | Depois, só com um contrato
numero: R$ 100 | risco por operação: 1% de R$ 10.000, queda aceita de 10%
numero: R$ 94,50 | risco de 3 contratos com stop de 150 pontos e custo
numero: R$ 249 | 6 contratos com 200 pontos: o limite do dia numa entrada
passo: Defina o capital separado e a queda em reais que faz você parar
passo: Divida a queda pela sequência plausível e encaixe os limites do dia e da semana
passo: Monte a tabela de contratos por stop, com custo, e deixe à vista
passo: Teste no histórico, no simulador e com um contrato antes de aumentar
exemplo: Plano de risco para uma conta de R$ 6.000 | Queda aceita de 12%: R$ 720 | Sequência de 10 perdas: 720 ÷ 10 = R$ 72 | Limite do dia a 2,5 vezes: 2,5 × 72 | R$ 72 por operação e R$ 180 por dia
erro: Copiar o plano de outra pessoa com os números dela | Calcule com o seu capital, a sua queda aceita e o seu método
erro: Escrever regra que ainda pede avaliar na hora | Troque por um número ou uma condição que dê para ver
erro: Reescrever o plano depois de cada dia ruim | Revise em data marcada, nunca no pregão ou no dia de perda grande
regra: Contratos são consequência do plano: se ele pede 2 e você quer 5, a tabela não muda por vontade.
graf: plano-queda
pergunta: Qual número do plano vem primeiro e gera os outros? | A queda que para tudo, junto com o capital: dela saem o risco por operação e os limites.
