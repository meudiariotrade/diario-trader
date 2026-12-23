# derivativos-mercado
ideia: Derivativo é um contrato que vale conforme outro preço e serve para passar um risco de uma pessoa a outra.
ramo: Quem participa | Quem protege já tinha o risco antes | Especulador passa a ter um risco novo | Arbitrador aproveita preços que não batem
ramo: Quatro famílias | Termo: preço e data combinados | Futuro: padronizado, com ajuste diário | Swap e opção: trocar índice ou ter direito
ramo: Bolsa e balcão | Bolsa tem padrão, câmara e preço público | Balcão tem medida exata e contraparte | Sair no balcão depende de negociar
ramo: Câmara de compensação | Vira a outra parte de todo negócio | Compensa posições e move só o saldo | Exige garantias com desconto
ramo: Garantia | É um colchão, não um limite de perda | BOVA11 caiu 14,5% em 26/10/2026 | O caixa pode sair antes do ganho
ramo: Armadilha da estrutura | Preço melhor que o termo tem um custo | Contrato maior que o risco é aposta | Teste preços 30% e 50% contra você
numero: 14,5% | queda de BOVA11 no pregão de 26/10/2026
numero: 280 e 20 | pagamentos sem e com compensação no exemplo
numero: US$ 400 mil | dobro vendido contra US$ 200 mil a receber
passo: Escreva o risco que já existe, com quantidade, data e o preço que machuca
passo: Some a posição antiga com o contrato e veja se o total balança menos
passo: Calcule o resultado em preços muito altos e muito baixos antes de assinar
passo: Separe o caixa para garantia e ajustes do pior mês que você aceita
exemplo: Exportadora com estrutura de dobro | Recebe US$ 200 mil e vende a 5,80, com dobro acima | Dólar a 7,00: paga 1,20 sobre US$ 400 mil | Sobra R$ 920 mil, contra R$ 1,12 milhão do termo
erro: Chamar de proteção tudo o que se faz com o banco | Some as posições e veja se o total passou a variar menos
erro: Achar que a garantia limita a perda | Ela é um colchão, e a conta pode passar dela
erro: Aceitar preço melhor sem perguntar o que vendeu | Procure a opção escondida e desenhe o pior cenário
regra: Só chame de proteção o contrato que reduz a variação do conjunto em todos os cenários que você testou.
graf: tarf-payoff
pergunta: Como saber se um contrato é proteção ou aposta? | Some com o que já existia. Se o total variar menos, protege. Se variar mais, é aposta.

# derivativos-termo
ideia: O termo fixa preço e data, e o preço justo sai de copiar o contrato com compra à vista e empréstimo.
ramo: Resultado | Comprado ganha se o preço passa o termo | Vendido ganha se o preço fica abaixo | A soma dos dois lados é sempre zero
ramo: Preço justo | À vista vezes o fator de juro | Desconte provento que você não recebe | Não é previsão do preço futuro
ramo: Arbitragem | Termo caro: compre à vista e venda a termo | Termo barato: faça o caminho contrário | Custos criam uma faixa sem lucro
ramo: Termo de moeda | Juro em reais composto em dias úteis | Cupom cambial linear em dias corridos | Dólar a termo sai da divisão dos fatores
ramo: Marcar a mercado | Compare com o termo feito hoje | Traga a diferença a valor presente | É o preço razoável para desfazer
ramo: NDF | Termo de dólar sem entrega da moeda | Liquida contra uma taxa de referência | Diferença de referência é risco de base
numero: R$ 41,86 | termo justo de PETR4 em 63 dias úteis a 12%
numero: 5,6787 | dólar a termo no exemplo de 126 dias úteis
numero: R$ 3,92 | valor por ação do termo com a ação a 45,00
passo: Pegue o preço à vista e a taxa de juros do mesmo prazo do contrato
passo: Descubra quem fica com os proventos pagos durante a vida do termo
passo: Multiplique pelo fator de juro e compare com a cotação oferecida
passo: Depois de contratado, refaça o termo de hoje e traga a diferença a valor presente
exemplo: Termo de ação em 126 dias úteis | Ação a R$ 20,00 e juro de 12% ao ano | Fator: 1,12 elevado a 0,5 = 1,05830 | Termo justo de R$ 21,17
erro: Tratar o preço a termo como previsão do mercado | Ele é o preço à vista mais o custo de esperar até a data
erro: Esquecer de perguntar quem recebe o provento | A regra do contrato decide se ele sai do preço
erro: Entrar sem saber como se sai do contrato | Peça o critério de encerramento e refaça a marcação
regra: Antes de aceitar um preço a termo, monte o justo com juro, proventos e cupom do mesmo prazo.
graf: petr-termo
pergunta: Por que o termo de uma ação sem provento fica acima do à vista? | Quem compra a termo deixa o dinheiro rendendo juro até a data, e o preço cobra isso.

# derivativos-futuros
ideia: O futuro é um termo padronizado com acerto diário: o resultado se parece, mas o caixa chega em outra ordem.
ramo: Ajuste diário | Ganho e perda pagos a cada pregão | No termo nada sai antes da data | Faltar caixa encerra o plano
ramo: Juro no ajuste | Dinheiro pago cedo custa juro | Proteção longa pede menos contratos | Em inglês esse ajuste é o tailing
ramo: Preço futuro | Juro e guarda empurram para cima | Ter o bem na mão puxa para baixo | Curva invertida não prevê queda certa
ramo: Convergência | A base vai a zero no vencimento | O à vista oscila no caminho | Mudança de juro mexe na base
ramo: Sair antes | Preço final soma entrada e base de saída | Sobra o risco de base | Lugar e qualidade também criam base
ramo: Escolhas práticas | Vencimento logo após a sua data | Liquidez pesa mais que data exata | Limite de oscilação pode travar saída
numero: R$ 29.270 | primeiro ajuste da compra hipotética de 26/10
numero: 94,5 | unidades para proteger 100 em 126 dias úteis
numero: 104,02 | preço final do produtor que saiu antes
passo: Calcule o caixa do pior ajuste de um dia antes de abrir a posição
passo: Divida a quantidade pelo fator de juro se o prazo for longo
passo: Levante a história da base entre o seu preço e o do contrato
passo: Escolha o vencimento com negócios e anote a data da rolagem
exemplo: Produtor que vende antes do vencimento | Vendeu futuro a 105,83 | Saiu com à vista 95,00 e futuro 96,81 | Preço final de 104,02, faltando a base de 1,81
erro: Comparar termo e futuro só pelo resultado final | O caixa no caminho pode obrigar a sair no pior dia
erro: Esperar preço travado no centavo com futuro | A base ainda oscila até o vencimento e precisa de folga
erro: Escolher o vencimento exato sem olhar o volume | Contrato vazio cobra caro para entrar e sair
regra: Só use futuro para proteger se houver caixa separado para o ajuste de um movimento forte contra.
graf: converge
pergunta: Por que um futuro não é exatamente igual a um termo? | O ajuste paga o resultado antes, e esse dinheiro custa ou rende juro até o vencimento.

# derivativos-curva
ideia: Toda taxa tem uma régua de dias; transforme em fator, faça a conta e só no fim volte para a taxa anual.
ramo: Convenções | DI composto em dias úteis, base 252 | Cupom linear em dias corridos, base 360 | Contínua aparece nas fórmulas
ramo: Preço unitário | Valor hoje de R$ 100.000 na data | Sobe a taxa, cai o PU | Prazo longo sente mais a mudança
ramo: Taxa a termo | Fator longo dividido pelo curto | É um preço que se pode contratar | Carrega prêmio pela incerteza
ramo: Interpolar | Supor termo constante entre vértices | Caminhar nos fatores, não nas taxas | As duas partes usam o mesmo método
ramo: Curva que se mexe | Nível: tudo anda junto | Inclinação: longo anda diferente | Curvatura: meio contra as pontas
ramo: Cupom implícito | Sai do juro e do dólar a termo | Sujo usa a PTAX do dia anterior | FRA de cupom limpa a diferença
numero: 13,20% | taxa a termo do segundo ano no exemplo
numero: 12,40% | taxa interpolada para 378 dias úteis
numero: 7,96% | cupom cambial implícito no exemplo
passo: Anote a convenção de dias de cada taxa antes de qualquer conta
passo: Converta cada taxa em fator e só então multiplique ou divida
passo: Para prazo sem cotação, interpole os fatores entre os dois vizinhos
passo: Guarde a data e a fonte de cada taxa usada na conta
exemplo: Taxa a termo do segundo ano | Um ano a 12,00% e dois anos a 12,60% | 1,267876 ÷ 1,12 = 1,132032 | O segundo ano sai a 13,20%
erro: Fazer média simples de duas taxas para interpolar | Caminhe nos fatores com a taxa a termo constante
erro: Ler a taxa a termo como a Selic do futuro | Ela é um preço de hoje e inclui prêmio de risco
erro: Proteger prazo longo com contrato curto | Divida por faixas e use contratos de prazo parecido
regra: Fatores se multiplicam e se dividem; taxas anuais de prazos diferentes não se somam.
graf: curva-spot
pergunta: De onde sai a taxa a termo entre um e dois anos? | Da divisão do fator de dois anos pelo de um ano, anualizada pelo prazo do trecho.

# derivativos-swaps
ideia: No swap, um valor de referência é corrigido por dois índices e só a diferença é paga no fim.
ramo: Peças | Nocional serve só para a conta | Ponta ativa você recebe | Ponta passiva você paga
ramo: Dívida em DI | Receber DI anula o que se deve | Pagar fixo define o custo | Somar dívida e swap antes de julgar
ramo: Taxa fixa justa | Vem da curva de juros do prazo | O swap nasce valendo zero | Banco soma o spread na cotação
ramo: Marcação a mercado | Ponta DI: nocional mais o acumulado | Ponta fixa: final trazido a hoje | Juro sobe: quem paga fixo ganha valor
ramo: Encerrar | Pagar o valor de mercado e o spread | Ou abrir swap contrário | Quitou a dívida, encerre o swap
ramo: O que sobra | Risco de a contraparte não pagar | Oscilação que aparece no balanço | Prêmio da dívida continua por fora
numero: 11,2 mi | custo total nos três cenários de DI do exemplo
numero: R$ 63.926 | valor a favor no meio do prazo, mercado a 13%
numero: 14,24% | custo aproximado de DI mais 2% com swap a 12%
passo: Iguale o nocional e as datas às da dívida que será protegida
passo: Compare a taxa fixa oferecida com a curva do mesmo dia
passo: Peça a conta do valor do swap em três taxas de mercado
passo: Defina quem marca o contrato todo mês e quando ele é encerrado
exemplo: Swap de R$ 10 milhões contra 12% | DI do ano fecha em 14% | Ponta DI 11,4 milhões e ponta fixa 11,2 | A empresa recebe R$ 200 mil e paga a dívida a DI
erro: Chamar de prejuízo a liquidação negativa | Junte com a dívida mais barata antes de concluir
erro: Manter o swap depois de quitar a dívida | Encerre junto, senão a proteção vira aposta
erro: Contratar valor diferente do saldo devedor | Siga as amortizações e revise todo mês
regra: Um swap só protege enquanto a ponta recebida anula um pagamento que existe, no mesmo valor e data.
graf: swap-mtm
pergunta: Quanto vale um swap justo no dia da assinatura? | Zero, porque as duas pontas trazidas a hoje têm o mesmo valor.

# derivativos-swap-cambial
ideia: Swaps trocam dívida em dólar ou em inflação por uma conta em reais, com um ponto de equilíbrio claro.
ramo: Dívida em dólar | Recebe dólar mais cupom | Paga o DI acumulado | O custo final vira DI em reais
ramo: Equilíbrio | Sai do fator do DI sobre o do cupom | Dólar parado ainda gera pagamento | É o diferencial de juros
ramo: Exportador | Paga dólar e recebe DI | Nocional é o valor presente em dólar | Não antecipa dinheiro
ramo: Inflação | Ponta IPCA leva fator e cupom | Zera na inflação implícita | Índice sai com um mês de atraso
ramo: Banco Central | Swap tradicional paga dólar e cupom | Recebe a Selic, com ajuste diário | Oferece proteção sem usar reservas
ramo: Riscos que sobram | PTAX diferente do câmbio do banco | Datas que não batem com a dívida | Caixa e contraparte
numero: 5,8113 | dólar de equilíbrio no exemplo de um ano
numero: 5,66% | inflação implícita de 12% contra cupom de 6%
numero: R$ 6,16 mi | custo final protegido em qualquer dólar
passo: Escreva a dívida ou receita na moeda original, com valor e data
passo: Some o que já existe na mesma moeda antes de contratar
passo: Calcule o dólar de equilíbrio e mostre a quem decide
passo: Confira no extrato o DI, a PTAX, o cupom e a taxa de desconto
exemplo: Dívida de US$ 1,06 milhão protegida | Dólar termina a 6,20: dívida de R$ 6,572 milhões | Swap paga à empresa R$ 412 mil | Custo final de R$ 6,16 milhões
erro: Achar que a proteção custa o cupom em dólar | Ela troca a dívida por DI, que é o custo em reais
erro: Contratar o valor cheio de uma receita futura | Traga a valor presente pelo cupom para não sobrar
erro: Ler leilão de swap como queda certa do dólar | O contrato oferece proteção e não garante preço
regra: Antes de trocar a moeda de uma dívida, confira se a receita já não paga essa mesma moeda.
graf: swapcambial-res
pergunta: Por que o swap cambial custa mesmo com o dólar parado? | Porque o juro em reais é maior que o cupom em dólar, e essa diferença é paga.

# derivativos-opcoes
ideia: O preço de uma opção vem do custo de copiá-la, e a volatilidade é o ingrediente que fica em disputa.
ramo: Paridade | Call menos put é um termo sintético | Vale para opções europeias | Não depende de volatilidade
ramo: Ler os prêmios | Revelam o preço a termo usado | Revelam uma taxa de juros | Desvio costuma ser provento ou cotação
ramo: Modelo sobre o termo | Proventos e cupom entram no termo | A mesma fórmula serve a vários ativos | No dinheiro há um atalho simples
ramo: Volatilidade | Prêmio cresce quase junto com ela | Muda por exercício e prazo | A histórica muda de um trimestre a outro
ramo: Outros métodos | Árvore testa exercício antecipado | Monte Carlo serve para caminhos | Sino subestima dias extremos
ramo: Conferir cotação | Feche call e put com o termo | Extraia a volatilidade implícita | Peça o preço para desfazer
numero: R$ 41,90 | termo implícito nos prêmios do exemplo
numero: 20 de 60 | trimestres com mudança forte de volatilidade
numero: R$ 2,43 | prêmio no dinheiro com volatilidade de 30%
passo: Monte o preço a termo do ativo com juro, provento e cupom do dia
passo: Verifique se call e put cotadas fecham com esse termo
passo: Ache a volatilidade implícita e compare com duas janelas históricas
passo: Peça o preço de desfazer no mesmo dia e meça a distância
exemplo: Termo implícito em PETR4 | Call 40 a 3,20 e put 40 a 1,35, prêmios inventados | 1,85 vezes o fator 1,02874 = 1,90 | Termo implícito de R$ 41,90
erro: Ver call mais cara que put como aposta de alta | Juro e falta de provento já explicam a diferença
erro: Usar uma só volatilidade para tudo | Pegue o ponto do exercício e do prazo do contrato
erro: Tratar o número do modelo como certeza | A entrada é estimativa; informe uma faixa
regra: Compare toda cotação de opção pela volatilidade implícita e pelo preço que o mesmo banco paga para desfazer.
graf: vale-vol
pergunta: O que significa comprar uma call e vender uma put de mesmo exercício? | É comprar a termo de forma sintética, pelo preço de exercício mais a diferença dos prêmios.

# derivativos-estruturados
ideia: Estrutura é soma de termo, call e put; desenhe o resultado e procure o que foi vendido para pagar o resto.
ramo: Método | Teste cinco preços, inclusive extremos | Some com a posição que já existe | Quebra na linha indica opção
ramo: Collar | Put dá o piso | Call vendida paga a put e põe teto | Custo zero não é sem custo
ramo: Participação | Put sobre tudo e call sobre parte | Piso mais fatia da alta | Há um preço que empata com o termo
ramo: Barreiras | In ativa e out cancela | Mais baratas pela condição | Podem sumir no pior cenário
ramo: Outras exóticas | Asiática usa a média das datas | Digital paga valor fixo ou nada | COE junta renda fixa e opções
ramo: Antes de assinar | Posso dever mais que o meu risco? | Quanto custa sair amanhã? | Quem decide o preço de referência?
numero: 29,7% | janelas que tocaram alta de 15% em 63 pregões
numero: 16,8% | janelas que terminaram essa alta no fim
numero: 5,90 | dólar que empata participação com termo
passo: Separe a proposta em termo, calls, puts e barreiras, uma por linha
passo: Calcule o resultado em cinco preços e some com o seu risco
passo: Imagine um caminho de ida e volta para testar cada barreira
passo: Peça o valor de saída em três datas e três preços
exemplo: Collar de custo zero 37 e 45 | Ação termina a 55,00 | A put vale zero e a call vendida custa 10,00 | Cada ação fica valendo 45,00
erro: Achar que custo zero quer dizer de graça | O pagamento é o ganho entregue acima do teto
erro: Comprar proteção que se cancela no extremo | Prefira a versão simples ou meça o caminho
erro: Avaliar barreira só pelo preço final | Tocar é bem mais frequente que terminar além
regra: Se você não consegue desenhar a estrutura em cinco preços, não assine e peça a versão simples.
graf: petr-barreira
pergunta: Por que a opção com barreira é mais barata? | O direito depende de uma condição sobre o caminho, que pode apagá-lo ou nunca ativá-lo.

# derivativos-hedge
ideia: Proteção boa começa pela exposição líquida por data e é julgada somando o item com o contrato.
ramo: Onde está o risco | Balanço: saldos que já existem | Fluxo: entradas e saídas futuras | Juro também tem os dois tipos
ramo: Quanto proteger | Ativo menos passivo por moeda | Previsão se protege em camadas | Sobra sem lastro é aposta
ramo: Razão | Mesmo ativo: perto de um para um | Parecido: correlação e oscilações | Quadrado da correlação mostra o alcance
ramo: Efetividade | Ganho da proteção sobre perda do item | Referência de 80% a 125% | Teste mês a mês antes de contratar
ramo: Contabilidade | CPC 48 alinha item e contrato | Fluxo de caixa espera no patrimônio | Não muda o caixa
ramo: Acompanhar | Relatório mensal de uma página | Reduza quando a previsão cair | Guarde o histórico de acerto
numero: 0 de 12 | meses efetivos de PETR4 protegida com BOVA11
numero: 0,48 | correlação diária das duas em 2025
numero: R$ 5,39 | taxa obtida quando a venda prevista caiu
passo: Faça a planilha de entradas e saídas por moeda e por data
passo: Desconte a proteção natural antes de calcular o contrato
passo: Defina mínimo e máximo de proteção para cada prazo
passo: Meça todo mês a mudança do item e a do contrato lado a lado
exemplo: Importadora com dívida e recebível | Deve US$ 900 mil e tem US$ 300 mil a receber | Exposição líquida negativa de US$ 600 mil | Compra 60 minis ou 12 contratos cheios
erro: Proteger o passivo sem descontar o ativo | Calcule a exposição líquida e acompanhe as datas
erro: Proteger toda uma venda ainda incerta | Proteja em camadas conforme o prazo
erro: Confiar em proteção cruzada sem testar | Meça a correlação e a efetividade no passado
regra: Só contrate depois de ver o que acontece com item e contrato juntos se o preço subir muito ou cair muito.
graf: hedge-meses
pergunta: O que mostra o índice de efetividade do hedge? | Quanto o ganho da proteção compensou a perda do item protegido no período.

# derivativos-risco
ideia: VaR mede o dia comum, o estresse imagina o dia ruim e a política diz o que fazer com os dois.
ramo: VaR | Precisa de prazo e confiança | Cresce com a raiz do tempo | Não diz o tamanho do que passa dele
ramo: Conferir o modelo | Conte as perdas além do VaR | A 99% os três ativos estouraram mais | A cauda real é mais gorda
ramo: Estresse | Episódios, choques e histórias | Inclua o caixa da proteção | Olhe preços no meio da escada
ramo: Contraparte | Valor a favor é um crédito | CVA entra no preço do banco | Use limite por instituição
ramo: Política | Para que, o quê e quanto | Quem decide, executa e confere | Instrumentos proibidos escritos
ramo: Opções de executivos | Viram despesa pelo CPC 10 | Diluídas pela carência | Em caixa, reavaliadas a cada balanço
numero: 14,51% | queda de BOVA11 com VaR de um dia perto de 2,1%
numero: 14 de 489 | estouros do VaR de 99% em VALE3
numero: R$ 784 mil | VaR de 21 dias no passivo do exemplo
passo: Calcule o VaR dizendo sempre o prazo e a confiança usados
passo: Conte no passado quantas vezes a perda passou do número
passo: Monte três cenários de estresse e o caixa que cada um exige
passo: Escreva limites, responsáveis e o que fazer quando estourar
exemplo: VaR de um passivo em dólar | R$ 11 milhões, 15% ao ano, 21 dias úteis, 95% | 11.000.000 × 1,645 × 0,0433 | Perto de R$ 784 mil
erro: Ler o VaR como perda máxima | Há perdas além dele; use também o estresse
erro: Usar modelo que nunca foi conferido | Conte os estouros e compare com o esperado
erro: Deixar uma pessoa decidir, executar e conferir | Separe as três funções, mesmo em equipe pequena
regra: Todo número de risco precisa de uma ação definida para quando passar do limite.
graf: var-estouros
pergunta: Por que fazer teste de estresse se já existe o VaR? | O VaR só conhece a hipótese e o passado usado; o estresse testa o que ficou fora.
