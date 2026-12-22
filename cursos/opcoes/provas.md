## m1 | Prova do módulo 1 | Fundamentos e prêmio (capítulos 1 a 3)
? O valor no tempo de uma call dentro do dinheiro, sem proventos, é formado por:
- Juros do prêmio pago e nada mais
* Juros sobre o exercício mais o preço da put
- Corretagem mais a distância entre as ofertas
- O dobro do preço da put de mesmo exercício
! Sai da paridade. É o que se joga fora ao exercer antes da hora.
? O que o código PETRM45 indica?
- Call de janeiro com exercício 45
- Put de dezembro com exercício 45
* Put de PETR4 com vencimento em janeiro
- Call semanal de PETR4, da quarta semana do mês
! M é put de janeiro. O número não é necessariamente o exercício.
? Uma put de exercício 50 custa 2 e o ativo termina a 45. Qual é o resultado do comprador?
* Ganho de 3 por unidade
- Ganho de 5 por unidade
- Perda de 2 por unidade
- Ganho de 7 por unidade
! Valor 5, menos o prêmio de 2.
? Ativo a 165, call 160 a 7,60. Quanto é valor no tempo?
- 5,00
- 7,60
- 0,00
* 2,60
! O intrínseco é 5,00 e o resto, 2,60.
? Qual posição tem perda sem limite?
- Compra de put
* Venda de call sem o ativo
- Venda de put
- Compra de call
! O preço do ativo não tem teto. Na venda de put a perda é grande, mas para no ativo a zero.
? Pela paridade, C − P de opções europeias sem proventos é igual a:
- O prêmio médio das duas
- O exercício menos o preço do ativo
* O preço do ativo menos o valor presente do exercício
- Zero, sempre que os juros forem positivos e o prazo curto
! C − P = S − E × fator de desconto.
## m2 | Prova do módulo 2 | Volatilidade, modelo e gregas (capítulos 4 a 6)
? Desvio diário de 2% corresponde a que volatilidade anual, com 252 pregões?
* Cerca de 32%
- Cerca de 504%
- Cerca de 8%
- Cerca de 2%
! 2% × 15,87 = 31,7%.
? Call e put europeias, mesmo exercício e vencimento, mostram implícitas bem diferentes. O que checar primeiro?
- Se a ação vai subir ou cair até o vencimento
- Qual das duas teve mais negócios no mês passado
- Se a histórica de 252 pregões ficou acima das duas
* Se o preço do ativo e os juros da conta estão certos
! A paridade obriga as duas a ter a mesma implícita. Diferença grande costuma ser entrada errada.
? Numa árvore com ação a 40, finais 44 e 36 e call de exercício 41, qual é o delta?
- 0,55
* 0,375
- 1,00
- 3,00
! (3 − 0) ÷ (44 − 36) = 0,375.
? Qual hipótese é do modelo de Black-Scholes?
- Volatilidade que muda a cada dia
- Preços com saltos frequentes
* Volatilidade constante
- Distância grande entre compra e venda
! O modelo supõe volatilidade conhecida e constante.
? Você tem 400 calls de delta 0,25. Se o ativo subir R$ 1, a posição ganha cerca de:
- R$ 25
* R$ 100
- R$ 400
- R$ 1.600
! 400 × 0,25 × 1 = 100.
? Quem compra opção, em geral, tem:
- Theta a favor e gamma contra
- Theta e gamma nulos
- Vega negativo
* Gamma a favor e theta contra
! Paga pelo tempo para ganhar aceleração no movimento.
## m3 | Prova do módulo 3 | Vendas, travas e volatilidade (capítulos 7 a 9)
? Ação a 41,57, call 43,98 vendida a 0,37. Qual é o teto de ganho por ação?
- 0,37
* 2,78
- 2,41
- 4,15
! 43,98 − 41,57 + 0,37.
? Numa venda de put com caixa, o preço efetivo de compra é:
* Exercício menos o prêmio
- Exercício mais o prêmio
- Preço atual menos o exercício
- O prêmio
! O prêmio recebido abate o custo.
? Trava de alta 165 e 170 a débito de 2,21. Qual é o ganho máximo?
- 2,21
- 5,00
- 7,21
* 2,79
! Largura 5 menos o débito.
? Trava de crédito de largura 5 recebendo 0,56. Qual é a perda máxima?
- 0,56
- 5,00
* 4,44
- 5,56
! 5 − 0,56.
? Straddle no exercício 165 com custo de 6,26. Onde estão os empates?
- 165 e 171,26
* 158,74 e 171,26
- 160 e 170
- 161,70 e 168,30
! Exercício menos e mais o custo total.
? Boi: vende 1 call 165 e compra 2 calls 170. Qual é o pior preço final?
- 160
- 165
* 170
- 185
! Em 170 a vendida custa 5 e as compradas ainda não valem nada.
## m4 | Prova do módulo 4 | Proteção, gestão e regras (capítulos 10 a 12)
? Ação a 41,57, put 39,98 comprada a 0,54. Qual é a perda máxima por ação?
- 0,54
- 1,59
- 39,44
* 2,13
! 41,57 − 39,98 + 0,54.
? Carteira com beta 1,25 e perda aceita de 5%. A proteção deve começar em que queda do índice?
* 4%
- 5%
- 6,25%
- 1,25%
! 5% ÷ 1,25. A carteira cai mais que o índice, então o seguro começa antes.
? Ao rolar uma call vendida que subiu de preço:
- O prejuízo desaparece
- Só a posição nova entra no imposto
* A perda da primeira é realizada e nasce uma obrigação nova
- O exercício da antiga continua valendo até o vencimento original
! São duas operações separadas.
? O que a B3 faz no vencimento com uma opção dentro do dinheiro, sem pedido do titular?
- Cancela e devolve o prêmio
* Exerce automaticamente
- Rola para o mês seguinte
- Exerce só metade
! O titular pode pedir o contrário exercício.
? Qual é a alíquota de imposto de opções fora do day trade, com a regra conferida em dezembro de 2026?
- 20%
- 17,5%
- Isento até R$ 20.000
* 15%
! A isenção das ações à vista não vale para opções.
? Qual é o estilo da put de ação na B3, segundo o ofício de fevereiro de 2026?
* Europeu
- Americano
- Depende do preço
- Asiático
! O contrato de venda é europeu.
## final | Prova final | Curso inteiro
? Comprar 300 opções a 0,62 custa, antes de taxas:
- R$ 62
- R$ 1.860
* R$ 186
- R$ 18,60
! 300 × 0,62.
? Uma call de exercício 57,39 comprada a 0,89 empata com o ativo a:
- 57,39
* 58,28
- 56,50
- 59,17
! Exercício mais prêmio.
? Juros sobem e o resto fica igual. O que tende a acontecer?
- As duas sobem
- As duas caem
- A put sobe e a call cai
* A call sobe e a put cai
! Juros favorecem quem adia o pagamento do ativo.
? Se o prazo passa de 21 para 84 pregões, o desvio esperado:
* Dobra
- Quadruplica
- Fica igual
- Sobe 63%
! Segue a raiz do tempo.
? Na árvore com juros de 1%, alta de 10% e queda de 10%, p vale:
- 0,50
* 0,55
- 0,45
- 0,90
! (1,01 − 0,90) ÷ 0,20.
? Onde o gamma de uma opção é maior?
- Muito dentro do dinheiro e com prazo longo
- Muito fora do dinheiro
* No dinheiro e perto do vencimento
- Onde o delta é zero
! É onde o delta muda mais depressa.
? Qual estrutura tem o mesmo desenho da venda coberta?
- Compra de call
- Compra de put
- Trava de baixa
* Venda de put com caixa
! É a paridade entre call e put.
? Numa trava montada uma perna por vez, qual vem primeiro?
* A comprada
- A vendida
- A de prêmio maior
- Tanto faz
! Assim não há momento descoberto.
? Carteira de R$ 33.000 com beta 1 e BOVA11 a 165. Quantas puts?
- 33
* 200
- 330
- 1.650
! 33.000 ÷ 165.
? Uma trava com perna vendida dentro do dinheiro e a comprada fora, no vencimento, pode:
- Virar lucro sem limite
- Ser cancelada
* Deixar você com ações compradas ou vendidas
- Devolver o prêmio
! Uma perna é exercida e a outra não.
? Você vendeu a put 53,39 a 0,52 e foi exercido. Qual é o custo de cada ação comprada?
- 53,91
- 53,39
- 0,52
* 52,87
! O prêmio recebido abate o preço de exercício.
? No plano para começar, o que vem antes de usar dinheiro?
* Vinte operações anotadas no papel
- Vender puts para juntar capital
- Comprar semanais fora do dinheiro
- Dobrar o tamanho depois de um acerto
! Primeiro se prova que o plano é seguido.
