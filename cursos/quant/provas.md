## m1 | Prova do módulo 1 | Probabilidade, retornos e sorte (capítulos 1 a 3)
? Você acertou 30 de 50 operações. Qual é a margem de 95% aproximada?
- 3,5 pontos
- 7 pontos
* 13,6 pontos
- 30 pontos
! Raiz de (0,6 × 0,4 ÷ 50) = 0,069. Vezes 1,96 = 0,136.
? Para cortar uma margem de erro pela metade, a amostra precisa ser:
- Duas vezes maior que a atual
* Quatro vezes maior
- Dez vezes maior
- Metade do tamanho
! A margem cai com a raiz quadrada do número de casos.
? Um ativo faz +25% e depois −20%. Qual é o resultado composto?
* Zero
- +5%
- −5%
- +2,5%
! 1,25 × 0,80 = 1,00.
? Você mediu volatilidade de 20% ao ano com 50 pregões. O erro padrão dessa medida é de cerca de:
- 0,4 ponto
- 20 pontos
* 2 pontos
- Zero, porque é medida, não estimativa
! 20 ÷ raiz de (2 × 50) = 20 ÷ 10 = 2.
? Média de 1% por operação, desvio de 10% e 100 operações. Qual é o intervalo de 95%?
- De 0,8% a 1,2%
- De −9% a 11%
* De −0,96% a 2,96%
- De 0% a 2%
! Erro padrão de 1%. Margem de 1,96.
? Um valor-p de 30% contra entradas sorteadas significa que:
- A regra tem 70% de chance de continuar dando lucro no futuro
- A regra vai perder 30% das vezes
- O lucro esperado é de 30%
* O acaso iguala o resultado em 30 de cada 100 rodadas
! O valor-p descreve o acaso, não a qualidade futura da regra.

## m2 | Prova do módulo 2 | Backtest e custos (capítulos 4 e 5)
? O sinal aparece no fechamento de segunda. Em que preço o teste do curso compra?
- No fechamento de segunda
* Na abertura de terça
- Na mínima de terça
- Na média de terça
! É o primeiro preço disponível depois de o sinal ser conhecido.
? Qual regra está completa o bastante para ser testada?
- Comprar quando o mercado mostrar força
- Comprar no rompimento quando o volume estiver alto e o mercado ajudar
- Comprar perto do suporte e sair com lucro
* Comprar na abertura após fechar acima da máxima de 20 pregões
! As outras dependem de interpretação.
? Entrada a 20,00, saída a 21,00 e custo de 0,10%. Qual é o retorno líquido?
* 4,9%
- 5,0%
- 5,1%
- 1,0%
! 21 ÷ 20 − 1 = 5%, menos 0,10%.
? Um método tem média bruta de 0,08% e custo de 0,10% por operação. O que ocorre?
- Ganha se operar mais
- Empata no longo prazo
* Perde, e quanto mais opera mais perde
- Ganha, desde que o acerto seja bem alto
! A média líquida é negativa em cada operação.
? Alvo e stop de 100 pontos, 4 contratos de WIN, custo de R$ 10. O ganho líquido é:
- R$ 80
* R$ 70
- R$ 90
- R$ 10
! 100 × 0,20 × 4 = 80, menos 10.
? A mesma carteira rendeu 26,6% numa conta e 20,3% em outra, sem trocar de ativos. O que mudou?
- O imposto pago em cada venda feita no período
- O número de ações da carteira
- O preço de fechamento usado
* O reequilíbrio diário dos pesos
! Refazer os pesos todo dia vende o que subiu e compra o que caiu. O teste não cobrou por isso.

## m3 | Prova do módulo 3 | Vieses, correlação e sistemas (capítulos 6 a 8)
? Comprar na abertura de hoje usando o fechamento de hoje é:
- Viés de sobrevivência
* Viés de antecipação
- Mineração de dados
- Custo de execução
! A informação não existia na hora da compra.
? Entre 200 regras sorteadas, o que se viu?
- Nenhuma delas chegou a ganhar dinheiro
- Todas ficaram com Sharpe zero
* A melhor superou os três sistemas do curso
- A campeã repetiu a liderança depois
! A número 24 chegou a Sharpe 1,13 comprando por sorteio.
? O beta mede:
* Quanto o ativo costuma andar quando o mercado anda 1%
- A chance de o ativo subir
- O pior dia do ativo
- O custo de operar o ativo
! Correlação mede a fidelidade; beta, o tamanho do passo.
? Ganhos somam R$ 900 e perdas somam R$ 600. O fator de lucro é:
- 0,67
- 1,3
- 300
* 1,5
! 900 ÷ 600.
? Uma tabela de padrões mede o ganho até a maior máxima depois do rompimento. Qual é o problema?
- O ganho médio fica menor do que o real
* A saída usa um topo que só se conhece depois
- Ela só vale para padrões de queda e nunca para os de alta
- Falta somar o CDI
! É antecipação na saída. Nos três sistemas do curso, a saída perfeita deu mais de 94% de acerto.
? O capital foi de 100 a 130 e depois a 104. Qual é a queda?
- 4%
- 26%
* 20%
- 30%
! 104 ÷ 130 − 1 = −20%.

## m4 | Prova do módulo 4 | Walk-forward e Monte Carlo (capítulos 9 e 10)
? Qual período vale como evidência numa validação walk-forward?
* Os trechos de teste, juntos
- Os trechos de treino, juntos
- O melhor bloco
- O período inteiro, rodado com o melhor parâmetro encontrado
! Só eles não participaram da escolha.
? Vizinhos do parâmetro escolhido dão resultados muito piores. Isso indica:
- Um método robusto
- Falta de custo
* Um pico, provável ajuste ao passado
- Excesso de amostra
! O que se quer é um platô.
? Por que sortear operações uma a uma pode subestimar a queda de uma carteira?
- Porque o sorteio usa operações demais
- Porque o custo é descontado duas vezes em cada rodada
- Porque a média muda com a ordem
* Porque ignora posições abertas ao mesmo tempo
! Em blocos de 21 pregões, a queda ruim do rompimento foi de 19,9%, contra 14,8% por operação.
? Embaralhar a ordem das mesmas operações, com fração fixa, muda:
- O resultado final
* A queda máxima
- O acerto
- O fator de lucro
! O produto não depende da ordem; o caminho depende.
? Risco de R$ 300 e stop de 250 pontos no WIN. Quantos contratos?
- 3
- 5
* 6
- 12
! 250 × 0,20 = R$ 50 por contrato.
? Um método ganha depois dos custos, mas o intervalo da média inclui o zero. Pela lista, ele fica:
- Aprovado
* Em observação
- Aprovado com o dobro do tamanho
- Sem classificação
! Falta evidência para aprovar.

## final | Prova final | Curso completo
? 8 acertos em 10 operações permitem concluir que:
- O método acerta 80% das próximas operações
- O método acerta mais de 70%
* Quase nada: a margem de erro é enorme
- O método é lucrativo
! Com 10 casos a incerteza cobre faixas muito largas.
? Uma bonificação de 1 para 4 faz o preço de R$ 50 ficar comparável a:
- R$ 37,50
* R$ 40,00
- R$ 62,50
- R$ 12,50
! 50 ÷ 1,25 = 40.
? Desvio diário de 2%. A volatilidade anual é cerca de:
- 2%
- 8%
- 504%
* 32%
! 2 × 15,87.
? Por que comparar uma regra de compra com entradas ao acaso?
* Para descontar a alta do próprio mercado
- Para eliminar o efeito do custo nas contas
- Para aumentar a amostra
- Para achar o melhor parâmetro
! Num mercado que sobe, comprar no escuro também ganha.
? Qual coluna de uma planilha denuncia o uso do futuro?
- A coluna que desconta o custo de cada operação
* A posição que lê o sinal da própria linha
- A que guarda a data
- A máxima que exclui o dia atual
! A posição precisa ler o sinal da linha anterior.
? Um Sharpe anual de 0,65 medido em 2,7 anos, com erro padrão de 0,60:
- Prova que o método supera o CDI
- Mostra que o método perde dinheiro
* Não se separa do zero
- Vale mais que um de 0,60 medido em dez anos de operação
! A margem de 95% é de 1,18 para cada lado: de −0,53 a 1,83.
? Um teste só com empresas que existem hoje tende a:
- Subestimar bastante o ganho de quem compra
- Não sofrer nenhum efeito
- Aumentar o custo
* Favorecer regras de compra
! As que sumiram ficaram de fora.
? Entre as cinco ações do curso, a volatilidade caiu com a carteira de:
- 27,5% para 27,0%
* 27,5% para 16,2%
- 19,0% para 27,5%
- 16,2% para 0%
! A baixa correlação reduziu a oscilação conjunta.
? Sobre o CDI e os três sistemas, o curso mostrou que:
- Os três ficaram acima dele
- O CDI não importa para quem opera
- Só a volta à média superou
* Sem caixa remunerado, os três ficaram abaixo
! O CDI acumulou cerca de 40,6% no período. Os preços do teste não incluem dividendos.
? Você testou 20 versões. Pela correção de Bonferroni, o corte de 5% vira:
* 0,25%
- 1%
- 5%
- 100%
! 5 ÷ 20.
? Para que serve o Monte Carlo?
- Criar vantagem onde o método não tem nenhuma
- Prever a próxima operação
* Mostrar a faixa de caminhos com os resultados que você já tem
- Substituir a validação fora da amostra
! Ele redistribui os resultados conhecidos.
? O que o curso decidiu sobre os três sistemas?
- Os três foram aprovados para operar
* Um reprovado e dois em observação
- Os três reprovados sem ressalva
- Só a volta à média aprovada
! A volta à média perde; os outros não se separam do acaso.
