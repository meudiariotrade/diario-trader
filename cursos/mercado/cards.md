# mercado-ativos
ideia: Antes do gráfico, saiba o que o código representa, quanto vale cada movimento, se vence e quanto exige em conta.
ramo: Ação | Fatia da empresa: preço e proventos | Final 3 dá voto, 4 prefere nos proventos | Lote de 100; menos que isso, fracionário (F)
ramo: Índice e ETF | Ibovespa é uma conta, não se compra | BOVA11 é cota que segue o Ibovespa | ETF não tem a isenção de R$ 20 mil
ramo: BDR | Recibo de papel de fora, em reais | Preço = lá fora × câmbio ÷ BDRs por ação | Ação sobe 2% e dólar cai 2%: quase parado
ramo: Contrato futuro | Tem vencimento e acerto diário | WIN R$ 0,20 e WDO R$ 10,00 por ponto | Perda pode passar da garantia
ramo: Quem é quem | CVM fiscaliza, não paga prejuízo | Câmara da B3 garante a liquidação | MRP cobre falhas da corretora, com teto
ramo: Comparar ativos | Amplitude: da mínima à máxima do dia | BOVA11 1,36% ao dia; ações 2,04% a 2,80% | PETR4 e VALE3 passam de R$ 1,5 bi por dia
numero: R$ 0,20 | valor de 1 ponto do mini índice (WIN) na B3
numero: R$ 10,00 | valor de 1 ponto do mini dólar (WDO) na B3
numero: 1,36% | amplitude média diária do BOVA11, 491 pregões 2025-2026
passo: Pergunte o que o código representa: empresa, fundo, recibo ou contrato
passo: Calcule quanto vale 1 unidade de preço na quantidade que você vai operar
passo: Veja se o ativo vence e quanto precisa ter na conta para carregar
passo: Compare amplitude em % e volume financeiro antes de escolher o ativo
exemplo: 3 contratos de WIN de 160.000 a 160.400 | 400 pontos × R$ 0,20 = R$ 80 por contrato | A posição controlava R$ 96.000 | Ganho de R$ 240 antes de custos e imposto
erro: Olhar a garantia como se fosse a posição | Calcule ganho e perda sobre o valor controlado inteiro
erro: Tratar todo código com final 11 como a mesma coisa | Leia o nome: unit, ETF e fundo imobiliário têm regras diferentes
erro: Comprar BDR sem olhar o câmbio | Some os dois motores: o papel lá fora e o dólar
regra: Se não sabe dizer o que o ativo é, quanto vale o ponto e se vence, não opere antes de saber.
graf: amp-media
pergunta: Quanto controlam 5 contratos de WIN com o índice em 150.000? | R$ 150.000, porque cada ponto vale R$ 0,20: 150.000 × 0,20 × 5.

# mercado-livro
ideia: O livro é a fila de quem espera; quem tem pressa paga o spread e, em ordem grande, preços cada vez piores.
ramo: O livro e a fila | Vale o melhor preço e depois quem chegou antes | O preço tocar não garante sua execução | Mudar preço ou aumentar lote perde o lugar
ramo: Spread | Melhor venda menos melhor compra | 40,00 menos 39,98 = R$ 0,02 por ação | Em 500 ações, ida e volta custa R$ 10
ramo: Profundidade | Quantidade parada nos vários níveis | Lote maior que a 1ª oferta paga preço pior | 2.500 ações saem a 40,0124 de média
ramo: Liquidez | Spread curto e muitos negócios | Livro volta a encher após ordem grande | Volume do dia alto pode esconder meio vazio
ramo: Agressão | Negócio na venda: comprador agrediu | Negócio na compra: vendedor agrediu | Ordem limitada pode absorver toda agressão
ramo: Antes de enviar | Spread em reais na sua quantidade | Três níveis do lado da entrada e da saída | Há leilão ou notícia nos próximos minutos?
numero: R$ 1.600 | spread mensal: R$ 10, 8 vezes ao dia, 20 dias
numero: R$ 1,00 | valor de 1 passo de 5 pontos no WIN, por contrato
numero: R$ 5,00 | valor de 1 passo de 0,5 ponto no WDO, por contrato
passo: Meça o spread agora e multiplique pela sua quantidade
passo: Some os três primeiros níveis do lado em que vai entrar e do lado da saída
passo: Calcule o preço médio se o lote passar da melhor oferta
passo: Mude lote, ativo ou horário se o custo passar de 1/10 do ganho buscado
exemplo: Comprar 2.500 ações a mercado e sair em seguida | Entrada a 40,0124 de média, saída a 39,9724 | Diferença de 0,04 × 2.500 ações | Custo de R$ 100, o dobro do que o spread sugeria
erro: Achar que o toque no preço executa a ordem limitada | Lembre que a fila na sua frente precisa ser atendida primeiro
erro: Julgar liquidez só pelo volume do dia | Olhe o livro no horário em que você costuma operar
erro: Confiar em parede de ofertas | Espere o negócio: a oferta pode sumir antes de o preço chegar
regra: Se entrar e sair custa mais que um décimo do que busca ganhar, mude o lote, o ativo ou o horário.
graf: livro-foto
pergunta: Há 800 na fila, você põe 500 atrás e saem 600 no preço. Quanto executou? | Nada. As 600 atenderam quem chegou antes, porque no mesmo preço vale a ordem de chegada.

# mercado-ordens
ideia: Toda ordem troca certeza de execução por certeza de preço, e o stop apenas acorda no nível, sem garantir a saída.
ramo: Tipos de ordem | A mercado: executa, preço não garantido | Limitada: preço certo, execução incerta | OCO: alvo e stop, um cancela o outro
ramo: Stop com limite | Disparo acorda; limite é o pior preço aceito | Folga curta pode deixar você preso | Para proteção, prefira folga larga
ramo: Gap | Salto de preço sem negócios no meio | Stop só age no 1º preço disponível | ITUB4 abriu 13,04% abaixo em 26/10/2026
ramo: Validade | Stop com validade do dia some à noite | Ordem até cancelar costuma ser esquecida | Confira pendentes antes da abertura
ramo: Derrapagem | Preço esperado menos preço executado | WIN: pontos × 0,20 × contratos | Meça por tipo de ordem e por horário
ramo: Conferência | Código do vencimento e lote da boleta | Stop fica no servidor ou no computador? | Zerou? Cancele o stop que sobrou
numero: 13,04% | queda na abertura de ITUB4 em 26/10/2026
numero: R$ 900 | derrapagem em um mês de 60 operações com 4 WIN
numero: 37,5% | parte do bruto de R$ 2.400 perdida na derrapagem
passo: Escolha a ordem: a mercado para sair já, limitada para exigir o preço
passo: Coloque o stop com limite folgado e confira onde a ordem fica guardada
passo: Para posição que dorme, calcule o lote também pelo salto e use o menor
passo: Anote preço planejado e executado e some a derrapagem ao próximo risco
exemplo: Lote que aguenta um salto de 13% numa ação de 48,00 | Pelo stop: R$ 300 ÷ R$ 1,00 = 300 ações | Pelo salto: R$ 1.200 ÷ R$ 6,24 = 192 ações | Fique com 192 ações, ou 100 no lote cheio
erro: Deixar o limite do stop colado no disparo | Dê folga larga para a ordem sair em movimento rápido
erro: Achar que o stop garante o preço | Calcule também a perda com um salto contra você
erro: Deixar ordem pendente depois de zerar | Cancele tudo, pois um stop solto abre posição ao contrário
regra: O risco da operação é a distância do stop, mais a derrapagem esperada, mais os custos.
graf: itub-gap
pergunta: Disparo 24,00, limite 23,90 e abertura a 23,50. Você sai? | Não. A ordem acorda, mas vender a 23,90 não acha comprador. Você segue comprado até o preço voltar.

# mercado-formacao
ideia: No leilão tudo sai a um preço único, e em gap ou parada geral nenhum stop consegue tirar você da posição.
ramo: Leilão | Junta ordens e sai tudo a um preço só | Teórico: preço que negocia mais quantidade | Ocorre na abertura, fechamento e saltos
ramo: Abertura e fechamento | Teórico muda muito na pré-abertura | Preço do call é o fechamento oficial | Sem segunda chance para zerar no call
ramo: Túneis | Rejeição barra ordem com preço absurdo | Túnel de leilão congela e abre leilão | Lote muito grande também abre leilão
ramo: Circuit breaker | Queda de 10% para o mercado por 30 min | Queda de 15% para por 1 hora | Durante a parada você não consegue sair
ramo: Gap de abertura | PETR4 passou de 1% em 105 de 491 pregões | BOVA11 abriu 16,21% abaixo em 26/10/2026 | 05/10/2026 abriu 7,16% acima
ramo: Plano de parada | Liste os eventos com data da semana | Defina em R$ quanto perde se abrir 5% contra | Saiba zerar se a plataforma cair
numero: 10% | queda do Ibovespa que aciona o 1º circuit breaker
numero: 16,21% | gap de baixa do BOVA11 em 26/10/2026
numero: 18,1% | pregões de GGBR4 com gap acima de 1%: 89 de 491
passo: Olhe a agenda e reduza ou zere antes de evento com data marcada
passo: Na abertura, espere a negociação contínua ou use só ordem limitada
passo: Em leilão com posição, veja preço teórico e sobra e não repita ordens
passo: Depois de um circuit breaker, registre preços e evite voltar no mesmo dia
exemplo: 3 WIN comprados a 200.000 num salto de queda | Queda de 10%: 20.000 × 0,20 × 3 = R$ 12.000 | Queda de 15,5% custa R$ 18.600 | Se a conta não suporta R$ 18.600, a posição era grande
erro: Levar o preço teórico do começo do leilão a sério | Espere o fim, pois ordens entram e saem até o último instante
erro: Mandar ordem a mercado na abertura de dia com notícia | Use ordem limitada com o pior preço que aceita
erro: Contar com o circuit breaker como proteção | Reduza o tamanho antes, porque a parada prende sua saída
regra: Risco de evento se resolve antes, no tamanho da posição; depois do salto não há decisão disponível.
graf: bova-outubro
pergunta: No leilão que saiu a 20,10, quem limitou a compra em 20,20 paga quanto? | Paga 20,10, porque o leilão fecha todos os negócios a um preço único.

# mercado-futuros
ideia: O futuro fica acima do à vista por causa do juro, acerta o resultado todo dia e pode cobrar mais que a garantia.
ramo: Preço justo | À vista corrigido pelo juro do período | Desconta provento de ação isolada | Ibovespa reinveste: não desconta
ramo: Base | Futuro menos à vista | É quase toda juro, não é previsão de alta | Zera no vencimento (convergência)
ramo: Vencimento | Letra do mês mais o ano: WING27 é fev/2027 | Rolar: fechar um contrato e abrir outro | Degrau no contínuo não é rompimento
ramo: Garantia | É um colchão, não limita a perda | Day trade exige menos, a critério da corretora | Alavancagem = valor controlado ÷ saldo
ramo: Ajuste diário | 1º dia: ajuste menos preço da operação | Depois: ajuste de hoje menos o de ontem | Pago ou recebido no dia útil seguinte
ramo: Nível na sua tela | Nível no futuro = à vista + base do dia | Compare à vista e futuro no mesmo instante | Recalcule depois de cada rolagem
numero: 3.051 pts | base com índice 160.000, juro 12% e 42 dias úteis
numero: 73 pts | queda diária da base nesse exemplo de 42 dias
numero: 24 vezes | alavancagem de 6 WIN a 160.000 com conta de R$ 8.000
passo: Calcule o futuro justo com o juro do DI de mesmo vencimento
passo: Separe caixa para o ajuste contra antes de carregar de um dia para outro
passo: Confirme a garantia cheia e o que há na agenda até a abertura
passo: Role para o contrato com volume e refaça stop e níveis nos preços novos
exemplo: 3 WIN comprados a 160.000 e vendidos a 161.000 | Ajustes: +R$ 300, depois R$ 780 a pagar, depois +R$ 300 | Na venda entram mais R$ 780 | Lucro de R$ 600, mas exigiu R$ 780 de caixa na terça
erro: Ler a base como aposta do mercado na alta | Compare o futuro com o preço justo, não com o índice
erro: Tratar a garantia como risco máximo | Calcule a perda sobre o valor controlado e guarde caixa
erro: Marcar suporte no contínuo sem ver o degrau da rolagem | Refaça o nível no contrato atual, somando a base do dia
regra: Antes de carregar um futuro: caixa para o ajuste, garantia cheia e agenda até a abertura.
graf: convergencia
pergunta: O que acontece com a base no vencimento e por quê? | Vai a zero, porque o futuro é liquidado pelo valor do próprio índice ou taxa de referência.

# mercado-indice
ideia: WIN vale R$ 0,20 por ponto, vence em meses pares e anda conforme poucas ações pesadas do Ibovespa.
ramo: Os dois contratos | Mini WIN: R$ 0,20 por ponto | Cheio IND: R$ 1,00, cinco vezes o mini | Variação mínima de 5 pontos
ramo: Calendário | Quarta mais próxima do dia 15, meses pares | Liquida pela média das 3 horas finais | Confira em qual código está o volume
ramo: Peso das ações | Efeito = peso da ação × variação dela | Poucas empresas podem levantar o índice | Ações equivalentes = 1 ÷ soma dos pesos²
ramo: Ações contra o índice | Beta: quanto a ação anda para 1% do mercado | ITUB4: beta 1,06; WEGE3: beta 0,41 | ITUB4 foi contra em 103 de 491 dias
ramo: Prêmio ou desconto | Mede-se contra o preço justo | Futuro acima do índice pode estar barato | Antes das ações abrirem, índice é o de ontem
ramo: Saídas com vários | Escreva as saídas em reais antes de entrar | 1º o stop, depois o lote, por último o alvo | Stop mais longe pede menos contratos
numero: R$ 20 | o que 100 pontos valem em 1 contrato de WIN
numero: 183 dias | dias em que WEGE3 fechou contra o BOVA11, de 491
numero: 1,7 vez | ganho sobre o risco na saída em partes do exemplo
passo: Confira o código com volume, o lote da boleta e o stop em reais
passo: Olhe o que as ações pesadas estão fazendo antes de operar o índice
passo: Escolha o nível do stop e divida o risco aceito por contrato
passo: Zere ou role antes da média do vencimento se não quiser levá-la
exemplo: 6 WIN a 160.000 com stop em 159.750 | Risco: 250 pontos × R$ 0,20 × 6 = R$ 300 | 3 saem com +250 pontos (R$ 150) e 3 com +600 (R$ 360) | R$ 510 antes de custos, 1,7 vez o risco
erro: Usar o multiplicador do contrato cheio no mini | Multiplique pontos por R$ 0,20 e pelos contratos do mini
erro: Comprar uma ação só porque o mini índice sobe | Confirme no gráfico da ação, pois a ligação pode ser fraca
erro: Aumentar contratos para o plano de saídas ficar bonito | Defina a quantidade pelo risco em reais, nunca pelos alvos
regra: Primeiro o nível do stop, depois a quantidade, por último o alvo.
graf: sinal-oposto
pergunta: Você aceita perder R$ 240 e o stop está a 300 pontos. Quantos WIN? | 4 contratos, pois cada um arrisca R$ 60. Com 3 sobra folga para derrapagem.

# mercado-dolar
ideia: O mini dólar controla US$ 10.000, vale R$ 10 por ponto e pede menos contratos que o índice para o mesmo risco.
ramo: O contrato WDO | US$ 10.000, cotado em reais por mil dólares | 1 ponto R$ 10; passo de 0,5 ponto R$ 5 | Vence no 1º dia útil de cada mês
ramo: PTAX | Média do Banco Central, 4 consultas | Liquida o contrato no vencimento | Fim de mês agita: reduza ou fique fora
ramo: Ajuste e casado | Ajuste: média das 15h50 às 16h | Casado = dólar futuro menos à vista | Dólar do jornal não é o preço do WDO
ramo: Preço justo | Sobe com juro em real, cai com cupom | Cupom cambial: juro em dólar no país | Futuro acima do à vista não prevê alta
ramo: O que move | Juro dos EUA e dólar lá fora | Contas públicas, política e juro daqui | Commodities, medo global e Banco Central
ramo: Operar o WDO | Stop curto em pontos e caro em reais | Marque máxima, mínima e ajuste anterior | Índice e dólar juntos não diversificam
numero: R$ 540 | 1% de movimento (54 pontos) em 1 WDO a 5.400
numero: 28,6 pts | justo acima do à vista: DI 12%, cupom 5%, 21 dias
numero: R$ 1.500 | custo de salto de 50 pontos contra 3 contratos
passo: Marque os horários de dados, da PTAX e das decisões de juro
passo: Espere o preço chegar a um nível marcado antes da entrada
passo: Calcule o stop em reais antes de escolher a quantidade de contratos
passo: Se o stop não cabe no limite, fique fora ou espere outra entrada
exemplo: Quantos WDO com stop de 6 pontos e limite de R$ 240 | Risco por contrato: 6 × R$ 10 = R$ 60 | Com 1 ponto de derrapagem, 4 contratos arriscam R$ 280 | 3 contratos cabem melhor que 4
erro: Levar a quantidade do WIN para o WDO | Refaça a conta em reais, porque 1% pesa mais no dólar
erro: Comparar o dólar do jornal direto com o futuro | Desconte o casado antes de comparar os dois preços
erro: Operar cheio na disputa de PTAX do fim do mês | Reduza a quantidade ou fique fora nas janelas agitadas
regra: No WDO, o stop em reais vem antes da quantidade: se um contrato já passa do limite, não entre.
graf: wdo-dia
pergunta: Stop de 20 pontos no WDO e limite de R$ 180. Quantos contratos? | Nenhum, porque 1 contrato já arrisca R$ 200. Fique fora ou ache outro ponto.

# mercado-di
ideia: No DI se negocia taxa: ela sobe e o preço unitário cai, e o prazo longo mexe muito mais por contrato.
ramo: Para que olhar | Juro entra no índice, no dólar e nas ações | DI longo subindo pesa em construção | Sirva-se dele como contexto, sem operar
ramo: Taxa e PU | PU: valor hoje de 100.000 no vencimento | Taxa maior, preço unitário menor | 12% em 1 ano: PU de 89.286
ramo: Lado da posição | Comprar taxa é ficar vendido em PU | Comprado em taxa ganha se o juro subir | Vender taxa ganha se o juro cair
ramo: Posição que dorme | PU anterior é corrigido pelo DI do dia | Taxa parada não gera ganho | Quem comprou precisa de DI acima da taxa
ramo: Curva de juros | Para cima: longo maior que o curto | Invertida: longo menor que o curto | Não é promessa: há prêmio de risco
ramo: Ler na tela | Vela de alta no DI é juro subindo | Meça em pontos de taxa, não em % | Curto ouve o Copom; longo, o fiscal
numero: R$ 7,97 | valor de 0,01 ponto de taxa num DI de 1 ano a 12%
numero: R$ 25,33 | valor de 0,01 ponto num DI de 5 anos, a 12%
numero: 100.000 | pontos que o contrato DI1 vale no vencimento
passo: Coloque na tela um DI curto e um longo de janeiro
passo: Veja se o longo sobe ou cai contra o ajuste e se o curto acompanha
passo: Confira se o índice reage, sem vender só porque o DI subiu
passo: Ao operar, compare posições pelo valor de 0,01 ponto de taxa
exemplo: Comprar 10 contratos a 12,00% e sair a 12,10% no dia | PU cai de 89.285,71 para 89.206,07 | Diferença de 79,65 pontos por contrato | Ganho de R$ 796,48
erro: Achar que comprar no DI é apostar na bolsa subindo | Lembre que comprar taxa ganha quando o juro sobe
erro: Comparar contratos de prazos diferentes pela quantidade | Compare pelo valor de 0,01 ponto de taxa de cada um
erro: Esquecer a correção diária ao passar a noite | Corrija o ajuste anterior pelo DI do dia antes da conta
regra: No DI pense primeiro na taxa, que está na tela, e depois no preço unitário, que está na conta.
graf: pu-taxa
pergunta: Você vendeu taxa. Em que cenário ganha e por quê? | Quando o juro cai, porque vender taxa é comprar PU, e o PU sobe quando a taxa cai.

# mercado-hedge
ideia: Proteção é vender índice ou comprar dólar para reduzir a oscilação, sabendo que ela também pode aumentar a perda.
ramo: Objetivo | Reduzir a variação, não aumentar o lucro | Se o mercado sobe, a proteção perde | Defina o medo, o prazo e o custo aceito
ramo: Quantos contratos | Carteira × beta ÷ (índice × 0,20) | Sem fração: saiba o que fica descoberto | Refaça se a carteira ou o índice mudar
ramo: Beta | Quanto a carteira anda para 1% do mercado | Teste com e sem os dias extremos | Não cobre o risco próprio das empresas
ramo: Câmbio | Vai pagar em dólar: compre WDO | Vai receber em dólar: venda WDO | Contratos = valor em dólar ÷ 10.000
ramo: Onde falha | Beta instável, base e datas diferentes | Ajustes diários exigem caixa | Imposto sobre o ganho do futuro
ramo: Proteger ou vender | Vender a ação é a proteção mais exata | Futuro serve para medo do mercado e prazo | Proteção parcial é escolha válida
numero: 0,62 | beta de 5 ações contra BOVA11, 491 pregões 2025-2026
numero: 29% | redução da oscilação em 2026 usando o beta de 2025
numero: R$ 109.000 | custo travado de US$ 20.000 comprando 2 WDO a 5.450
passo: Some o valor da carteira e calcule o beta com uma janela longa
passo: Divida carteira vezes beta pelo valor de um contrato e arredonde
passo: Escreva as condições e datas de entrada e de saída da proteção
passo: No fim, some carteira, contratos, ajustes, custos e imposto
exemplo: Carteira de R$ 200.000 com beta 0,9 e índice a 160.000 | 200.000 × 0,9 = R$ 180.000 a proteger | Um contrato controla R$ 32.000: dá 5,6 contratos | Venda 5 (cobre 160.000) ou 6 (cobre 192.000)
erro: Proteger o valor inteiro sem olhar o beta | Multiplique pelo beta, ou vira posição vendida
erro: Desmontar a proteção no primeiro dia de alta | Siga a condição de saída escrita antes, como num seguro
erro: Esquecer o caixa dos ajustes diários | Separe dinheiro para não ser zerado justamente na alta
regra: Contratos = carteira × beta ÷ valor de um contrato; menos de 1 significa que o futuro não serve.
graf: hedge-resultado
pergunta: Qual risco a venda de índice não elimina? | O risco próprio de cada empresa, porque o índice só alcança o que vem do mercado.

# mercado-pregao
ideia: O dia se decide antes das 9h, e o que sobra depois de custos, derrapagem e imposto é o resultado que conta.
ramo: Antes das 9h | Bolsas, minério, petróleo, dólar e agenda | Máxima, mínima e ajuste de ontem | Limite de perda e lote máximo por escrito
ramo: Durante o dia | Abertura salta: espere definição | Manhã é a janela principal | Bateu o limite de perda, o dia acabou
ramo: Fluxo e semana | Fluxo por investidor chega com atraso | Venda de estrangeiro pode ser proteção | Dia da semana pesa pouco: 1,15% a 1,30%
ramo: Custos | Taxas, corretagem, impostos e plataforma | Derrapagem entra no custo da operação | Pontos de empate = custo ÷ (0,20 × contratos)
ramo: Imposto | Day trade 20%, com 1% retido na fonte | Sem isenção de R$ 20 mil no day trade | DARF 6015 até o fim do mês seguinte
ramo: Depois do fechamento | Importe e marque se seguiu o plano | Confira se sobrou ordem ou posição | Em turno que pega o pregão, não opere
numero: 20% | alíquota do day trade (dezembro de 2026)
numero: 43,3% | acerto de empate: stop 150, alvo 225, custo 12,5 pts
numero: R$ 3.000 | custo em 20 pregões: 15 operações por dia a R$ 10
passo: Escreva o limite de perda em reais e o lote máximo antes das 9h
passo: Entre só em nível marcado, com stop atrás do fundo ou topo do pivô
passo: Importe as operações e anote custos e derrapagem de cada uma
passo: No fim do mês, apure o ganho líquido e pague o DARF
exemplo: 100 operações de 4 WIN, 42% de acerto, custo 12,5 pontos | Sem custo: 42 × 225 − 58 × 150 = +750 pontos | Com custo: 42 × 212,5 − 58 × 162,5 = −500 pontos | Lucro de R$ 600 vira prejuízo de R$ 400
erro: Começar o dia sem limite de perda | Escreva o valor em reais antes do primeiro preço aparecer
erro: Julgar o mês pelo resultado bruto | Desconte custos e imposto e olhe o que sobra
erro: Aplicar a isenção de R$ 20 mil ao day trade | Calcule 20% sobre o ganho líquido do mês, sem isenção
regra: Se um item da conferência falhar, não há operação: ficar fora é posição e não custa taxa.
graf: custo-empate
pergunta: Ganho de R$ 3.000 em day trade e R$ 30 retidos. Quanto é o DARF? | R$ 570, porque 20% de 3.000 são 600 e a retenção de 30 é abatida.
