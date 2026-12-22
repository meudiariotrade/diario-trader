# quant-prob
ideia: A taxa que você mediu não é a chance real: com poucos casos a sorte é grande, e todo número precisa de margem.
ramo: Frequência não é chance | Frequência: acertos divididos pelo total | Probabilidade: o que se quer estimar | 12 de 20 não garante 60% daqui para frente
ramo: Margem de erro | 1,96 × raiz de p × (1 − p) ÷ n | 12 em 20 vai de 38,5% a 81,5% | 4 vezes mais casos cortam a margem ao meio | Prefira 10 acertos e 10 erros na amostra
ramo: Os seis ativos | Dias de alta entre 47,8% e 51,8% | A moeda cobriria de 46,4% a 53,6% | Alta depois de queda também não foge disso
ramo: Casos repetidos | Ativos que sobem juntos valem menos | Três compras no mesmo movimento são quase uma | A margem real é maior que a calculada
ramo: Acerto não é lucro | Acerto × ganho médio − erro × perda média | Meça o resultado em vezes o risco | Sistema que acerta 6 em 10 pode perder
ramo: Sequências de perdas | Cinco erros seguidos são comuns com 40% | O passado não torna a próxima mais provável | Calcule antes o que é fila anormal
numero: ± 9,8 | pontos de margem em 100 operações, com taxa perto de 50%
numero: 143 em mil | séries de 20 moedas honestas com 65% de caras ou mais
numero: 385 | operações para margem de 5 pontos, com taxa perto de 50%
passo: Conte os acertos e o total de operações, sem cortar a amostra para o número ficar bonito
passo: Calcule a margem de 95% e escreva o intervalo ao lado da taxa de acerto
passo: Junte ganho médio e perda média e calcule o valor esperado por operação
passo: Calcule a chance de perdas em fila antes de começar, para não se assustar depois
exemplo: 12 acertos em 20 operações, intervalo de 95% | p = 12 ÷ 20 = 0,60 | Erro padrão: raiz de (0,60 × 0,40 ÷ 20) = 0,1095 | Margem: 1,96 × 0,1095 = 0,215 | De 38,5% a 81,5%: não dá para dizer que acerta mais da metade
erro: Informar a taxa sem dizer o número de casos | 70% em 10 operações e 70% em 1.000 são coisas muito diferentes: mostre os dois
erro: Achar que depois de cinco perdas a vitória está na hora | Se os casos são independentes, a sexta operação tem a mesma chance de antes
erro: Julgar um método só pela taxa de acerto | Calcule o valor esperado: 60% ganhando 100 e perdendo 200 dá R$ 20 negativos
regra: Nunca leia uma taxa de acerto sem o número de operações e a margem: com 20 casos não se separa método de sorte.
graf: margem-n
pergunta: Acerto de 40%, ganho médio R$ 300 e perda média R$ 150. Quanto vale cada operação, sem custos? | R$ 30: 0,40 × 300 menos 0,60 × 150. Com R$ 150 de risco, é 0,20 vez o risco.

# quant-retornos
ideia: Meça retornos, não preços: eles se multiplicam, oscilam muito e têm dias extremos que a curva normal ignora.
ramo: Retorno | Preço de hoje ÷ preço de ontem − 1 | Vários dias se multiplicam, não se somam | +10% e depois −10% deixa 1% a menos | Queda de 50% exige alta de 100%
ramo: Saltos falsos | Bonificação e desdobramento baixam o preço | Divida os preços antigos pelo fator | Explique toda variação acima de 10%
ramo: Volatilidade | Desvio padrão dos retornos | Ao ano: desvio diário × raiz de 252 | Muda de um ano para outro | É estimativa e tem margem de erro
ramo: Curva normal | Promete 68% dos dias a até 1 desvio | No BOVA11 foram 79% | Dias violentos são mais que o previsto
ramo: Caudas gordas | Curtose mede o peso das pontas | BOVA11 caiu 14,5% num só pregão | O pior dia do passado pode ser superado
ramo: O que fazer | Stop não protege de abertura em buraco | Informe pior dia e maior queda junto | A proteção que funciona é a posição menor
numero: 12,1 | desvios da queda de 14,5% do BOVA11 em 26/10/2026
numero: 19% | volatilidade anual do BOVA11 de 2024 a 18/12/2026
numero: 16,6% | tombo aparente da GGBR4 em 18/04/2024; o real foi 0,1%
passo: Procure saltos no preço e confira os eventos publicados pela empresa antes de calcular
passo: Calcule o retorno de cada dia e componha multiplicando, nunca somando
passo: Calcule média, desvio e volatilidade anual, e anote o pior dia junto
passo: Veja quantos reais o pior dia custaria na posição atual e reduza se assustar
exemplo: Ação fecha a 60,00 e desdobra 1 para 3, fecha a 20,40 | Preço comparável do dia anterior: 60,00 ÷ 3 = 20,00 | Retorno real: 20,40 ÷ 20,00 − 1 = 0,02 | Alta de 2%; sem ajuste a conta mostraria queda de 66%
erro: Somar os retornos de vários dias | Multiplique: ganhar 50% e perder 50% deixa você com um quarto a menos
erro: Usar a curva normal para estimar o pior caso | Nos seis ativos houve de 5 a 10 dias além de 3 desvios, contra 2 esperados
erro: Confiar que o stop de 3% limita a perda | Em 26/10/2026 o BOVA11 abriu 16,2% abaixo: a perda seria cinco vezes a planejada
regra: Ajuste os saltos antes de qualquer conta e dimensione a posição para um dia pior que todos os que você já viu.
graf: ggbr-bonus
pergunta: Uma conta caiu 30%. Quanto precisa subir para voltar, e por que não são 30%? | 42,9%, que é 1 ÷ 0,70 − 1: a alta é calculada sobre uma base menor que a original.

# quant-inferencia
ideia: Antes de comemorar a média, pergunte quanto uma regra sem vantagem conseguiria por sorte com as mesmas operações.
ramo: Margem da média | Erro padrão: desvio ÷ raiz de n | Intervalo: média ± 1,96 × erro padrão | Passou pelo zero: não provou nada
ramo: Nota do sistema | (média ÷ desvio) × raiz de n | Abaixo de 1,96 o zero está no intervalo | Ganho gigante isolado pode baixar a nota
ramo: Reamostragem | Sorteia operações com devolução | Repete 10 mil vezes e ordena as médias | Não exige curva normal | Só contém o que já aconteceu
ramo: Entradas ao acaso | Mesmo ativo, mesma duração e mesmo custo | Desconta a alta do período | O acaso igualou o rompimento em 32%
ramo: Valor-p | Chance de o acaso igualar seu resultado | Não é a chance de o método ser bom | 20 regras inúteis: esperada uma que passa | Bonferroni: divida o corte pelas tentativas
ramo: Tire os melhores | Sem as 3 maiores a média fica negativa | Pergunte se você teria feito essas três | Escreva a pergunta antes do resultado
numero: 1,17 | nota do rompimento em 64 operações, abaixo de 1,96
numero: 32% | das rodadas ao acaso igualaram o rompimento (1,74%)
numero: −0,26% | média do rompimento sem as 3 melhores de 64 operações
passo: Escreva a regra e a pergunta antes de olhar qualquer número do resultado
passo: Conte as operações e, com menos de 30, não tire conclusão nenhuma
passo: Calcule média, erro padrão e intervalo de 95%, depois compare com entradas sorteadas
passo: Retire as melhores operações e anote quantas versões você testou até essa
exemplo: 100 operações, média de R$ 30 e desvio de R$ 250 | Erro padrão: 250 ÷ raiz de 100 = 25 | Margem: 1,96 × 25 = 49 | Intervalo de −R$ 19 a +R$ 79: ainda pode ser zero
erro: Comparar com zero num mercado que subiu | Entradas cegas ganharam 1,25% por operação: compare com o acaso, não com zero
erro: Testar várias regras e mostrar o valor-p da melhor | Conte as descartadas: com 20 regras, exija 0,25% em vez de 5%
erro: Achar que reamostrar cria dados novos | O sorteio usa as mesmas operações: mede a sorte da amostra, não outra época
regra: Média sem margem de erro, sem comparação com o acaso e sem a contagem de tentativas não é evidência.
graf: ic-tres
pergunta: Em 10 mil rodadas sorteadas, 180 igualaram a regra. Qual o valor-p e quando ele vale? | 1,8% (180 ÷ 10.000). Só vale se essa foi a única regra testada; com várias, o corte fica mais exigente.

# quant-backtest
ideia: Backtest aplica uma regra escrita ao passado, sem olhar adiante, e serve mais para reprovar do que para aprovar.
ramo: Regra completa | Quais ativos, quando entrar e quando sair | A que preço, quanto comprar e que custo | Sinal repetido e caixa parado definidos
ramo: Sinal e execução | O sinal nasce no fechamento do dia D | A ordem sai na abertura do dia D+1 | Atrasar um dia mudou muito o resultado
ramo: Planilha | Máxima de 20 não inclui o dia atual | A posição lê o sinal da linha de cima | Confira três operações à mão no gráfico
ramo: Resultado | Por operação: acerto, ganho e perda médios | Por dia: retorno acumulado e queda máxima | Somar operações não dá o ganho do capital
ramo: Referência | Compare com só segurar os mesmos ativos | Reequilibrar todo dia somou 6 pontos | Anote como os pesos foram feitos
ramo: Dados | Datas iguais e da mais antiga à mais nova | Máxima não pode ficar abaixo do fechamento | Stop e alvo no mesmo dia: suponha o pior | Rode duas vezes e o número deve repetir
numero: 47,27% | ganho bruto da PETR4 no rompimento, 01 a 05/2026
numero: 17,7→11,7% | rompimento ao executar um dia depois, sem custo
numero: 16,5% | ganho do rompimento com custo; a soma das operações dá 111%
passo: Escreva a regra respondendo ativos, entrada, saída, preço, tamanho e custo
passo: Marque o sinal no fechamento e execute na abertura do pregão seguinte
passo: Monte a planilha e confira três operações contra o gráfico antes de confiar
passo: Calcule ao lado o resultado de só segurar os mesmos ativos, com o mesmo custo
exemplo: Sinal a 25,00, abertura seguinte 25,50, saída a 27,00 | Entrada é 25,50, e não 25,00 | Bruto: 27,00 ÷ 25,50 − 1 = 5,88% | Menos custo de 0,10%: 5,78% (no preço do sinal pareceria 7,90%)
erro: Comprar no mesmo preço que gerou o sinal | Use a abertura do dia seguinte: é o preço que você conseguiria depois de ver o sinal
erro: Somar os retornos das operações | Cada uma usou um sexto do capital e várias correram juntas: calcule dia a dia
erro: Mudar a regra no meio do teste | Cada mudança é uma versão nova: anote e conte como mais uma tentativa
regra: Se alguém que nunca viu um gráfico não consegue executar a regra, ela ainda não está pronta para teste.
graf: petr-romp
pergunta: No teste de brinquedo, sinal a 11,00, compra a 11,10 e venda a 10,65. Qual é o resultado? | −4,05% (10,65 ÷ 11,10 − 1). Anotar pelos preços do sinal daria só −2,73% e a planilha mentiria.

# quant-custos
ideia: Cada operação paga um pedágio certo; se a média bruta é pequena ou você opera muito, o custo mata o método.
ramo: Quatro parcelas | Corretagem, por ordem | Taxas da B3, dos dois lados | Spread: distância entre compra e venda | Slippage: execução pior que o previsto
ramo: Custo de equilíbrio | Média bruta é o teto de custo aceitável | Desconfie se não for 3 vezes o custo | Stop curto encarece em vezes o risco
ramo: Frequência | Operações × custo × fração do capital | Alvo curto exige acerto muito maior | Aumentar operações não dilui custo
ramo: Imposto | 15% comum e 20% day trade | Ações: isento até R$ 20 mil de vendas | Prejuízo abate só o mesmo tipo | Regra muda: confira na Receita
ramo: Três sistemas | Tendência zera com 0,50% de custo | Volta à média perde até sem custo | Rompimento resiste por operar pouco
ramo: Seu orçamento | Anote preço planejado e executado | Teste com seu custo, o dobro e zero | Some mensalidades e plataforma por operação
numero: 0,10% | custo por operação completa usado nos testes do curso
numero: 62,5% | acerto para empatar: WIN, alvo e stop de 50 pontos, R$ 10
numero: 1,84% | média bruta por operação do rompimento, em 64 operações
passo: Levante corretagem e taxas na nota e anote o spread em vários horários
passo: Registre o preço planejado e o executado para medir o seu deslizamento
passo: Compare a média bruta por operação com o custo: procure três vezes de folga
passo: Rode o teste com o seu custo, com o dobro e com zero antes de operar
exemplo: 4 contratos de WIN, alvo e stop de 100 pontos, custo R$ 10 | Bruto de cada lado: 100 × 0,20 × 4 = R$ 80 | Ganho líquido R$ 70 e perda líquida R$ 90 | Acerto para empatar: 90 ÷ (70 + 90) = 56,25%
erro: Testar sem custo e deixar para lembrar depois | Com 0,50% por operação a tendência cai de +13,0% para +0,2%: coloque o custo já
erro: Contar só o que aparece na nota de corretagem | Spread e deslizamento não vêm em recibo e costumam ser os maiores
erro: Apertar o stop só para arriscar menos reais | Com custo R$ 10, stop de 50 pontos já gasta 0,25 vez o risco por operação
regra: Antes de qualquer conta, compare a média bruta por operação com o custo: ela é o teto que o método aguenta.
graf: custo-total
pergunta: Custo de R$ 12, stop que arrisca R$ 60 e vantagem bruta de 0,15 vez o risco. Vale a pena? | Não. O custo é 12 ÷ 60 = 0,20 vez o risco, maior que a vantagem: sobra −0,05 vez por operação.

# quant-vieses
ideia: Os erros de teste costumam melhorar o resultado: futuro escondido, só sobreviventes e procurar até achar.
ramo: Antecipação | Decidir com dado que ainda não existia | Pivô só vale após os candles que o confirmam | Balanço vale na data em que foi publicado | Saída no topo faz tudo parecer lucrativo
ramo: Sobrevivência | Testar só quem continua na bolsa | Regras que compram queda ficam favorecidas | Use a lista de ativos da época
ramo: Período e ativo | Fixe datas e lista antes do teste | Publique todos os ativos, não só o melhor | PETR4 +63,8% e ITUB4 −9,3% na mesma regra
ramo: Mineração de dados | 200 regras sorteadas: 168 ganharam | A melhor superou os sistemas do curso | A campeã de um período não repete
ramo: Exigir mais | Pergunte quantas versões foram testadas | Reserve dados que só olhará no fim | Vantagem publicada encolheu cerca de 35%
ramo: Vieses da cabeça | Quem perdeu não posta o resultado | Peça todos os sinais, até os que falharam | Critério de exclusão vale para os dois lados | Defina antes o número que reprova o método
numero: 127,7% | tendência comprando antes de saber o fecho; certo: 10,3%
numero: 1,13 | Sharpe da melhor de 200 regras sorteadas, que rendeu 40,4%
numero: 119ª | posição, na 2ª metade, da melhor regra da 1ª (de 200)
passo: Confira em cada sinal se a informação usada já existia no momento da ordem
passo: Escreva período, ativos e critério de exclusão antes de rodar o teste
passo: Anote todas as versões testadas, inclusive as que você abandonou
passo: Guarde um pedaço do histórico sem olhar e teste a regra nele só no fim
exemplo: Testou 50 versões e a melhor tem valor-p de 1% | Esperado só por sorte: 50 × 0,01 = 0,5 | Nenhuma sair: 0,99 multiplicado por si 50 vezes | Chance de 39,5% de achar um resultado assim sem vantagem alguma
erro: Usar o fechamento de hoje para comprar na abertura de hoje | Compre na abertura de amanhã: na de hoje o fechamento ainda não existe
erro: Ficar feliz com acerto altíssimo e curva quase sem queda | Procure o futuro escondido: na antecipação a tendência foi a 79,9% de acerto
erro: Mostrar só o ativo em que a regra funcionou | Publique todos: tirar o que destoou é escolher de novo sabendo a resposta
regra: Diante de um resultado bonito, pergunte quantas tentativas houve e se algum dado veio do futuro.
graf: sorteadas-hist
pergunta: Por que 168 das 200 regras que compravam por sorteio ganharam dinheiro? | Porque só compravam e o período foi de alta. Lucro em alta não separa habilidade de simplesmente estar comprado.

# quant-correlacao
ideia: Posições que andam juntas são quase uma aposta só: meça a correlação antes de somar risco.
ramo: Correlação | Vai de −1 a +1 | Calcule com retornos, nunca com preços | Não é causa | Zero não quer dizer independência
ramo: Beta | Quanto o ativo anda se o índice anda 1% | Correlação × desvio do ativo ÷ do mercado | Beta alto não é o mesmo que seguir sempre
ramo: Mudam com o tempo | Média das cinco ações de quase 0 a 0,40 | Dois pregões extremos mudaram os betas | Mostre com e sem os dias extremos
ramo: Diversificação | Juntar cinco ações baixou a oscilação | Depois de 10 papéis o ganho é pequeno | Sobra o risco comum a todos | Não transforma ativo sem vantagem em lucro
ramo: Métodos também | Tendência e rompimento: 0,91 | Operar os dois é quase dobrar a posição | Independente e sem vantagem só custa
ramo: Na mesa | WIN e ações compradas apostam no índice | Sem saber a correlação, some os riscos | Proteção com índice só cobre parte
numero: 0,80 | correlação entre ITUB4 e BOVA11 em 741 pregões (2024 a 2026)
numero: 27,5 a 16,2 | volatilidade anual (%): uma ação contra a carteira de cinco
numero: 0,55 a 0,82 | beta da VALE3 com e sem os pregões de 05/10 e 26/10/2026
passo: Atualize uma vez por mês a correlação dos ativos que opera nos últimos 63 pregões
passo: Antes de cada ordem, marque as posições abertas com correlação acima de 0,5
passo: Trate o grupo correlacionado como uma posição só, com um teto de risco único
passo: Defina a perda máxima do dia somando todas as posições, não só a maior
exemplo: Ativo com desvio 3%, mercado 1,5% e correlação 0,6 | Razão dos desvios: 3 ÷ 1,5 = 2 | Beta: 0,6 × 2 = 1,2 | Um dia de +1% no mercado vem, em média, com +1,2% no ativo
erro: Calcular a correlação com os preços | Use os retornos: preços que sobem por anos parecem ligados sem ter nada em comum
erro: Contar cinco ações como cinco proteções | Num choque comum várias caem juntas: some o risco como se perdessem todas
erro: Usar o beta do ano passado como se fosse fixo | O da GGBR4 foi de 0,91 em 2025 a 0,44 em 2026: recalcule antes de proteger
regra: Na dúvida sobre a correlação, some os riscos inteiros das posições: é a hipótese prudente.
graf: corr-tempo
pergunta: 4 contratos de WIN com stop de 250 pontos e ITUB4 com R$ 150 de risco: quanto pode perder? | Conte R$ 350: R$ 200 do WIN mais R$ 150, porque o banco anda muito junto do índice.

# quant-sistemas
ideia: Três regras testadas em seis ativos: a de maior acerto perdeu e nenhuma mostrou razão forte para deixar o CDI.
ramo: As três regras | Tendência: acima da média de 50 | Volta: 3 quedas, sai acima da média de 5 | Rompimento: máxima de 20 e mínima de 10
ramo: Como medir | Acerto e fator de lucro | Queda máxima: do topo até o fundo | Sharpe: ganho diário sobre a oscilação
ramo: O que deu | Rompimento +16,5% e tendência +10,3% | Volta à média −11,2% com 60,6% de acerto | Tendência errou 18 operações seguidas
ramo: Contra quem comparar | Só segurar rendeu 26,6% | CDI acumulou cerca de 40,6% | Descontado o CDI, o melhor Sharpe foi 0,10 | Dividendos ficaram fora da conta
ramo: Quando veio | Rompimento perdeu em 2024 | 16 meses sem nada para mostrar | Volta à média afundou em 2026
ramo: Ficha do sistema | Ideia, regras e teste numa página | Em que mercado ele sangra | Qual número tira o sistema de operação
numero: 60,6% | acerto da volta à média, que perdeu 11,2% em 218 operações
numero: 1,69 | fator de lucro do rompimento, em 64 operações
numero: 1,18 | margem de 95% do Sharpe com 2,74 anos de teste
passo: Calcule acerto, ganho médio, perda média, fator de lucro e queda máxima
passo: Compare com só segurar e com o CDI, somando CDI ao caixa parado
passo: Olhe cada ano e cada ativo separado, sem escolher o melhor depois
passo: Escreva a ficha com o número de desligamento antes da primeira ordem
exemplo: Acerto de 61%, ganho médio 1,78% e perda média 3,51% | Parte dos ganhos: 0,61 × 1,78 = 1,086 | Parte das perdas: 0,39 × 3,51 = 1,369 | Valor esperado de −0,28% por operação: acertar muito não bastou
erro: Escolher o sistema pela taxa de acerto | Veja fator de lucro: o de 60,6% de acerto teve 0,78 e foi o único a perder
erro: Escolher agora o melhor par de sistema e ativo | São 18 combinações: pegar a melhor depois de ver é mineração de dados
erro: Ler o Sharpe sem descontar o CDI | Descontado o CDI, o 0,65 do rompimento vira 0,10: compare do mesmo jeito
regra: Julgue um sistema por fator de lucro, queda e Sharpe contra o CDI, nunca pelo acerto sozinho.
graf: curvas-sist
pergunta: Ganhos somam 312 e perdas somam 236. Qual é o fator de lucro e o que ele diz? | 1,32 (312 ÷ 236). Acima de 1 os ganhos superaram as perdas; é o número do sistema de tendência.

# quant-walkforward
ideia: Escolha o parâmetro num trecho do passado e dê a nota só no trecho seguinte, que a escolha nunca viu.
ramo: O problema | Parâmetro: número que a regra deixa escolher | Ajustar e julgar junto infla o resultado | Só o período não visto é evidência
ramo: Janelas que andam | Treino de 1 ano, teste de 130 pregões | Avance as janelas e junte os testes | Escreva janelas, grade e nota antes
ramo: O que deu | Melhor treino (2,55) fez 0,15 no teste | 20 e 10 fixo empata na margem de erro | Na tendência, reotimizar ajudou muito
ramo: Vizinhança | Platô: vizinhos com resultado parecido | Pico isolado é quase sempre coincidência | Melhor valor na beirada pede desconfiança
ramo: Sem trapacear | Não testar várias janelas e mostrar a melhor | Não mudar a grade depois do teste | Defina antes o que reprova
ramo: Depois | Acompanhe no papel ou tamanho mínimo | Tempo real é o único período não visto | Parâmetro que salta a cada bloco é ruído
numero: 2,55 a 0,15 | Sharpe do treino e do teste no 3º bloco do rompimento
numero: 390 | pregões de teste, somando os três blocos fora da amostra
numero: 24 | combinações testadas na grade do rompimento
passo: Escreva a grade, o tamanho das janelas e a nota de escolha antes de rodar
passo: Escolha a melhor combinação no treino e aplique no trecho seguinte
passo: Junte só os trechos de teste e calcule resultado, queda máxima e Sharpe
passo: Teste valores vizinhos do parâmetro e desconfie se só um deles funcionar
exemplo: 1.000 pregões, treino de 500, teste de 100 em 100 | Sobram para testar: 1.000 − 500 = 500 pregões | Blocos: 500 ÷ 100 = 5 | Cinco testes, 500 pregões que nenhuma escolha tinha visto
erro: Olhar o teste ruim e voltar para ajustar a regra | Isso transforma o teste em treino: conte nova tentativa e espere dados novos
erro: Achar que reotimizar sempre melhora | No rompimento deu +16,1% contra +21,7% do fixo; na tendência foi o contrário
erro: Escolher a melhor combinação do período inteiro e validar | Escolha só com o passado de cada bloco e julgue no trecho que vem depois
regra: Só o resultado dos trechos de teste vale, e três blocos são pouco para prometer qualquer coisa.
graf: wf-sharpe
pergunta: Treino com Sharpe 2,0 e teste com 0,5. Que fração sobreviveu e o que isso mostra? | Um quarto (0,5 ÷ 2,0). A nota do treino superestimou o método em quatro vezes.

# quant-monte-carlo
ideia: Sorteie milhares de histórias com seus resultados, escolha o tamanho pela queda que aguenta e dê um veredito.
ramo: Monte Carlo | Embaralhar muda só o caminho | Reamostrar muda caminho e resultado final | Não cria perda maior que a já vista
ramo: Vários juntos | Sorteie blocos de 21 pregões da carteira | A queda ruim subiu de 14,8% para 19,9% | Leia a queda simulada como piso do pior caso
ramo: Sequências | Sete perdas seguidas são o caso do meio | Em 5% das rodadas foram 12 ou mais | Calcule o limite antes de começar
ramo: Tamanho | Comece pela queda que aguenta | Corte esse limite pela metade | Contratos: arredonde sempre para baixo | Kelly inteiro é convite ao desastre
ramo: Lista de veredito | 100 operações e média acima de zero | Vence o sorteio e o dobro do custo | Passa fora da amostra e supera o caixa | Aprovado, observar ou reprovado
ramo: Acompanhar | Registre sinal, execução e regra cumprida | Compare com o teste todo mês | Decida hoje o que desliga o sistema
numero: 13 em 100 | rodadas do rompimento com 1/6 que terminaram no prejuízo
numero: −54,5% | queda ruim (5%) usando todo o capital em cada operação
numero: 19,9% | queda ruim em blocos, rompimento com 1/6 por ativo
passo: Escolha a maior queda que aguenta sem largar a regra e corte pela metade
passo: Simule a carteira e ache o tamanho cuja queda ruim caiba nesse limite
passo: Divida o risco em reais pelo stop em reais por contrato, arredondando para baixo
passo: Responda a lista de verificação por escrito, com o número ao lado de cada pergunta
exemplo: Risco de R$ 400 e stop de 300 pontos no WIN | Risco por contrato: 300 × 0,20 = R$ 60 | Conta: 400 ÷ 60 = 6,7 | Opere 6 contratos, nunca 7
erro: Usar a queda máxima do backtest como limite | É só uma ordem entre muitas: use a queda ruim da simulação, com folga
erro: Aumentar o tamanho para chegar mais rápido | De metade para tudo, a chance de +50% sobe 12 pontos e a de cair 30% sobe 62
erro: Mudar o critério de reprovação depois de ver o número | Escreva antes: no curso, um sistema foi reprovado e dois ficaram em observação
regra: Dimensione a posição pela queda que você aguenta, não pelo ganho que quer, e aceite a reprovação no papel.
graf: mc-queda
pergunta: Teto de R$ 300 de risco e três posições que andam juntas. Quanto arriscar em cada e por quê? | R$ 100 em cada, para o total caber no teto se as três perderem no mesmo dia.
