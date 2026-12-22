# price_action-estrutura
ideia: Antes do candle, defina o estado do mercado, onde está o preço e qual preço mostra que você errou.
ramo: Quatro perguntas | Qual o estado do mercado? | Começo, meio ou borda do movimento? | Qual a pressa nos últimos candles? | Que preço desmente a leitura?
ramo: Três estados | Tendência: topos e fundos em escada | Lateral: candles sobrepostos entre bordas | Transição: sinais dos dois lados, mão menor
ramo: Topos e fundos | Fundo vale sem mínima menor nos vizinhos | Com 3 vizinhos, confirma 3 candles depois | Compare os dois últimos topos e fundos
ramo: Transição | Na alta, topo que não passa avisa primeiro | Perder o fundo encerra a leitura de alta | Para vender, espere topo mais baixo
ramo: Localização | Meça a distância até o stop | Meça a distância até o obstáculo | Número redondo pode puxar o preço
ramo: Frase de contexto | Diga o estado e onde está o preço | Diga o que vai procurar | Diga o preço que desmente a ideia
numero: 1,3% | eficiência da PETR4 de lado, 01/08/2025 a 15/01/2026
numero: 59,7% | eficiência da PETR4 em tendência, 22/01 a 30/03/2026
numero: 5 meses e ½ | PETR4 entre 29,31 e 33,44, de agosto/2025 a janeiro/2026
passo: Marque os dois últimos topos e fundos com uma regra fixa de vizinhos
passo: Classifique o estado em tendência, lateral ou transição
passo: Compare a distância até o stop com a distância até o obstáculo
passo: Escreva a frase de contexto com o preço que desmente a sua leitura
exemplo: Vale comprar o WIN logo abaixo de um topo? | Compra 130.600 e stop 130.300: 300 pontos de distância | Topo em 130.800: só 200 pontos de espaço | 3 contratos: risco de R$ 180 para espaço de R$ 120 | Espere o rompimento de 130.800 ou um preço mais baixo
erro: Procurar o candle antes de definir o estado | Comece pelo lugar: estado, posição do preço e só então o candle
erro: Chamar qualquer queda de reversão | Sem perda de fundo, trate como correção
erro: Mudar de tempo gráfico para justificar a posição | Escolha a escala de cada gráfico antes de abrir o pregão
regra: Se o obstáculo está mais perto que o stop, deixe a operação passar.
graf: tres-contextos
pergunta: Topos em 80, 84 e 83 e fundos em 76, 79 e 78. Qual é o estado? | Indefinido: topo e fundo caíram depois de subir. É transição ou começo de faixa, então espere.

# price_action-candles
ideia: O candle mostra quem teve pressa no período, mas só vale lido com o lugar e os candles vizinhos.
ramo: Quatro preços | Abertura, máxima, mínima e fechamento | Corpo: da abertura até o fechamento | Não conta a ordem dos preços no período
ramo: Onde fechou | (fechamento − mínima) ÷ amplitude | Perto de 100%: compradores até o fim | Pavio mostra recusa, não o que virá
ramo: Candle de força de alta | Corpo com pelo menos 60% da amplitude | Fechamento nos 20% de cima | Amplitude acima da média de 20 candles
ramo: O que foi medido | Superou a máxima seguinte em 78,2% | Fechou mais alto no dia seguinte em 50,0% | 298 casos em seis ativos da B3
ramo: Vizinhos | Dentro: pausa e aperto | Envolvente: disputa, olhe o fechamento | Sobreposto: falta de direção
ramo: Nome não basta | Engolfo: 44,3% mais alto em 5 dias, 79 casos | Martelo: 33,3% mais alto, só 39 casos | Qualquer candle: 49,6%
numero: 50,0% | fecharam mais alto após candle de força (dia comum: 50,4%)
numero: 76,7% | superaram a máxima só por fechar no alto (481 candles)
numero: 33,3% | dos 39 martelos após queda subiram em 5 dias, B3
passo: Compare a amplitude e o corpo do candle com os candles anteriores
passo: Veja onde fechou e como se relaciona com o candle vizinho
passo: Pergunte onde ele está: borda, meio ou depois de movimento esticado
passo: Espere o candle fechar e defina o stop antes de agir
exemplo: É candle de força? Abertura 40,00 e fechamento 40,90 | Máxima 41,00 e mínima 39,80: amplitude de 1,20 | Corpo: 0,90 ÷ 1,20 = 75% | Fechamento: (40,90 − 39,80) ÷ 1,20 = 92% | Passa em duas condições; falta a amplitude contra a média de 20
erro: Agir com o candle ainda aberto | Espere fechar: nos últimos minutos ele pode virar pavio
erro: Comprar só pelo nome do padrão | Olhe lugar, tendência e volume antes de qualquer ordem
erro: Chamar de força um corpo grande em candle minúsculo | Compare a amplitude com a média dos 20 candles anteriores
regra: O candle de força não garante o dia seguinte: leia o lugar, espere fechar e saiba onde fica o stop.
graf: ggbr-forca
pergunta: Por que superar a máxima em 78,2% dos casos não é ter 78,2% de operações vencedoras? | Porque mede só passar a máxima. Passar por um centavo não paga alvo nem protege o stop.

# price_action-sinal
ideia: Deixe o preço dar o primeiro passo: ordem de disparo além do sinal, com stop e mão definidos antes.
ramo: Três candles | Preparação: chama a atenção, é hipótese | Sinal: aquele cujo extremo foi superado | Entrada: onde a ordem é executada
ramo: Ordem de disparo | Compra um passo acima da máxima do sinal | Venda um passo abaixo da mínima | Passo: 5 pontos no WIN, 1 centavo em ações
ramo: Bom sinal | Fecha do lado da operação | Está em fundo, média de 20 ou topo rompido | Tamanho que caiba no seu risco
ramo: Validade | Vale para o próximo candle | Cancele se perder o stop antes do disparo | Cancele perto de notícia marcada
ramo: Quantidade | Contratos = risco ÷ (pontos × R$ 0,20) | Arredonde sempre para baixo | Não encurte o stop para caber a mão
ramo: Depois do disparo | Peça continuação em 2 ou 3 candles | Preço pode pular o disparo e piorar a entrada | Anote também a ordem que não disparou
numero: 10,7% | quanto o risco cresceu na ITUB4 quando abriu acima da ordem
numero: 2,85 vezes | o risco foi o alvo alcançado na ITUB4 em agosto de 2025
numero: R$ 0,40 | perda por ação na PETR4 após disparo por 1 centavo
passo: Ache o candle de preparação num lugar lógico a favor do mercado
passo: Ponha a ordem um passo além do sinal e o stop do outro lado
passo: Divida o risco aceito pelo risco de um contrato e arredonde para baixo
passo: Cancele a ordem se não disparar no candle seguinte
exemplo: Compra no WIN com sinal de 130.150 a 130.400 | Disparo: 130.400 + 5 = 130.405 | Stop: 130.150 − 5 = 130.145 | Risco: 260 pontos × R$ 0,20 × 3 contratos | R$ 156 em risco, antes dos custos
erro: Entrar antes do disparo porque acha que vai romper | Espere o preço passar do sinal; antes disso é só hipótese
erro: Deixar ordem velha esperando na pedra | Cancele e reavalie, senão ela executa em outro contexto
erro: Perseguir depois de perder o disparo | Deixe passar: o stop ficou longe e a conta mudou
regra: Sem disparo não há sinal; stop e quantidade se calculam antes de enviar a ordem.
graf: itub-gatilho
pergunta: Risco aceito de R$ 150 e stop de 300 pontos no WIN. Quantos contratos? | 2. Cada um arrisca 300 × 0,20 = R$ 60, e 150 ÷ 60 = 2,5 se arredonda para baixo.

# price_action-tendencias
ideia: Força de tendência se vê no conjunto de candles, e o dia de tendência limpa é a minoria.
ramo: Sinais de força | Corpos a favor com pouca sobreposição | Fechamentos no extremo do lado da tendência | Correções de um a três candles pequenos
ramo: Três graus | Arrancada: quase sem pausa, stop largo | Canal: avança e devolve parte | Canal largo: compre no fundo do canal
ramo: Tipos de dia | Tendência desde a abertura | Arrancada e depois canal | Faixas em escada, uma acima da outra
ramo: Lado de referência | Comprado ou vendido: escolha um lado | Muda com fato, como perda de fundo | Um candle contrário não muda o lado
ramo: Cansaço | Correções mais longas e fundas | Topos novos passam pouco do anterior | Candle enorme no fim pode ser clímax
ramo: Ajuste da mão | Stop mais largo pede menos contratos | Só some posição que ganha | Some apenas subindo o stop junto
numero: 17,9% | pregões de tendência limpa em 4.152, seis ativos da B3
numero: 8,6% | foram dias limpos de alta, de março de 2024 a 2026
numero: R$ 80 | perda prevista ao ir de 2 a 4 contratos subindo o stop
passo: Marque o início do movimento e o último fundo, na alta
passo: Meça o maior recuo do dia e use como régua para os próximos
passo: Entre na primeira pausa na arrancada ou no pullback no canal
passo: Calcule a mão pelo stop de agora e não pelo de costume
exemplo: A régua do dia no WIN | O preço foi de 130.000 a 131.200 | Maior recuo até ali: 250 pontos | Surge um recuo de 600: 600 ÷ 250 = 2,4 | Passou do dobro: releia o contexto antes de comprar
erro: Vender porque subiu muito | Espere a quebra da estrutura; sem ela a tendência vale
erro: Esperar correção perfeita numa arrancada | Entre pequeno na primeira pausa, com stop largo
erro: Usar a mesma mão em todo tipo de dia | Recalcule os contratos pelo tamanho do stop do dia
regra: Comece o pregão supondo disputa e só trate como tendência quando o preço provar.
graf: vale-tendencia
pergunta: Stop de 600 pontos e risco aceito de R$ 360 no WIN. Quantos contratos? | 3. Cada contrato arrisca 600 × 0,20 = R$ 120, e 360 ÷ 120 = 3.

# price_action-pullback
ideia: Pullback é o gatilho que encerra a correção; organiza entrada e stop, mas sozinho não dá vantagem.
ramo: Correção e gatilho | Correção: preço contra a tendência | Pullback: supera a máxima do candle anterior | Sem gatilho, é adivinhar o fundo
ramo: Correção boa | Candles pequenos e sobrepostos | Dura menos que o impulso | Chega perdendo pressa, não acelerando
ramo: Onde costuma parar | Topo rompido vira apoio | Média de 20 em tendência ordenada | Metade do impulso
ramo: Entrada, stop e alvo | Compra um passo acima da máxima anterior | Stop um passo abaixo da correção | Primeiro alvo no topo anterior
ramo: O que foi medido | 162 compras mecânicas em seis ativos | Média entre zero e −0,25% por operação | Nenhum custo incluído
ramo: Quando não serve | Perto do topo de uma faixa | Correção com mais candles que o impulso | Se falhar, pergunte o que mudou
numero: 48,8% | chegaram ao alvo, com stop valendo do dia seguinte
numero: 42,0% | chegaram ao alvo se o stop vale já no dia da entrada
numero: −0,25% | média por operação nessa segunda regra, sem custos
passo: Confirme a tendência antes e julgue o tamanho e a pressa da correção
passo: Arme a compra um passo acima da máxima do candle anterior
passo: Ponha o stop um passo abaixo do fundo e meça o espaço até o topo
passo: Desista se o alvo não pagar o risco ou se o nível maior cortar o espaço
exemplo: Pullback numa ação com topo anterior em 34,60 | Entrada 33,21 e stop 32,69: risco de 0,52 | Espaço: 34,60 − 33,21 = 1,39 | 1,39 ÷ 0,52 = 2,67 | O alvo paga 2,67 vezes o risco
erro: Comprar a queda sem gatilho | Espere um candle superar a máxima do anterior
erro: Armar pullback em mercado lateral | Fique fora: não há tendência para retomar
erro: Multiplicar o acerto geral pelo alvo planejado | Use o ganho médio realizado, que costuma ser bem menor
regra: Correção é o contexto e pullback é o momento: compre só no gatilho, com espaço até o alvo.
graf: bova-pullback
pergunta: Acerto de 50%, alvo planejado de 2 vezes o risco e ganho realizado de 1,1 vez. Qual conta usar? | A do realizado: 0,50 × 1,1 − 0,50 = 0,05 vez o risco. Com o planejado você acharia 0,50.

# price_action-contagem
ideia: Numerar as tentativas organiza a espera, mas esperar a segunda entrada não é vantagem automática.
ramo: H1 e H2 na alta | H1: primeira máxima superada na correção | H2: a segunda, após nova correção | A contagem zera em nova máxima
ramo: L1 e L2 na baixa | L1: primeira mínima perdida no repique | L2: segunda perda, após nova subida | Venda abaixo, stop acima do repique
ramo: Duas pernas | Queda, repique e nova queda | A segunda pode parar acima da primeira | Se precisa forçar para ver, não conte
ramo: Quando H1 basta | Depois de arrancada, correção curta | Perigoso no topo de faixa e após clímax | Contra a tendência, espere a segunda
ramo: H2 e o lugar | Em tendência, vale como continuação | Em faixa, só embaixo e abaixo da média | No teto da faixa costuma disparar e morrer
ramo: Depois do H2 | H3 forma os três empurrões da cunha | Após H4, já não é correção | Falha de H2 pede reavaliar o estado
numero: 55,5–63,4% | acerto do H1 em 191 casos diários, pela regra do stop
numero: 38,5–43,6% | acerto do H2 em 78 casos diários, pela regra do stop
numero: 1,60 | risco do H2 no BOVA11 em dez/2025, contra 3,65 no H1
passo: Confirme o contexto e marque o topo de onde a correção saiu
passo: Numere cada tentativa no momento em que ela dispara, nunca depois
passo: Exija nova máxima menor entre uma tentativa e a seguinte
passo: Antes do H2, veja se o lado da média de 20 combina com o mercado
exemplo: Onde estão H1 e H2? Máximas 80, 78, 77, 79, 78 e 80 | Máximas caindo: 80, 78 e 77 | O candle de 79 passa de 77: é o H1 | O de 78 não passa de 79: a correção voltou | O de 80 passa de 78: H2 no sexto candle
erro: Contar cada candle verde como nova tentativa | Só conte depois de nova correção entre uma e outra
erro: Comprar H1 no topo de uma faixa | Espere: ali outros estão vendendo e a figura atrai atrasado
erro: Insistir na compra depois do H4 | Trate como queda ou faixa larga e reavalie
regra: H1 só em tendência clara e forte; em faixa, procure o H2 apenas perto do piso.
graf: bova-duas-pernas
pergunta: Máximas 50, 49, 48, 49, 50 e 51. Já existe H2? | Não. Depois do H1, em 49, o preço seguiu subindo: ainda é a mesma tentativa.

# price_action-rompimentos
ideia: Rompimento bom sai de um aperto a favor do lado forte, e a maioria volta a tocar o nível.
ramo: Defina antes | Nível marcado antes | Critério: máxima passa ou fechamento além | Prazo em candles para chamar de falha
ramo: Preparação | Aperto encostado no nível é o melhor | Fundos subindo até a resistência ajudam | Disparada direta até o nível é fraca
ramo: Candle que rompe | Fecha além do nível, na parte alta | Seguinte segura sem devolver tudo | Pavio longo e volta avisam problema
ramo: Teste do nível | Volta com candles menores | Compra no gatilho, stop abaixo do teste | Em um quarto dos casos o teste não veio
ramo: Armadilha | Comprador preso empurra o preço de volta | Espere voltar para dentro da faixa | Venda abaixo do candle contrário
ramo: Stop não basta | Abertura pode pular o preço do stop | Antes de evento, reduza a posição | Stop limite pode ficar sem execução
numero: 75,4% | tocaram o nível em 5 pregões (89 de 118), B3
numero: 55,9% | fecharam abaixo do nível em 5 pregões (66 de 118)
numero: 50,8% | mais altos 10 dias depois (dia comum: 53,1%)
passo: Escreva nível, critério e prazo antes de qualquer ordem
passo: Veja se há aperto, se o lado dominante ajuda e se há espaço adiante
passo: Entre no rompimento ou espere o teste e o gatilho
passo: Diminua a posição antes de notícia ou evento com data marcada
exemplo: Compra no aperto do WIN abaixo de 131.000 | Entrada 131.005 e stop 130.845: 160 pontos | Risco: 160 × R$ 0,20 × 5 contratos = R$ 160 | Próximo nível 131.600: ganho de 595 pontos, R$ 595 | Arrisca R$ 160 para buscar R$ 595, antes dos custos
erro: Comprar rompimento de topo no meio da faixa | Ignore: ali o preço só caminha até a borda, onde há vendedores
erro: Chamar de falso só depois de perder | Defina critério e prazo antes de entrar
erro: Confiar só no stop em véspera de evento | Reduza a mão ou saia: a abertura pode pular o stop
regra: Na amostra, romper sozinho não pagou: exija preparação, espaço e um prazo de falha escrito antes.
graf: bova-rompimento
pergunta: 200 cotas a 50,00 com stop em 48,00 e a abertura vem em 45,00. Qual a perda? | A planejada era R$ 400; a provável é perto de R$ 1.000, com execução na abertura.

# price_action-lateral
ideia: Na faixa compre no terço de baixo, venda no de cima e não opere o meio.
ramo: O que é faixa | Piso e teto, ninguém vence | Exige 2 reações em cima e 2 embaixo | Bordas são regiões, não linhas
ramo: Três terços | Terço = (teto − piso) ÷ 3 | Embaixo compra, em cima venda | No meio o custo come o resultado
ramo: Operação de borda | Espere recusa, falha ou segunda entrada | Stop além da zona, com folga | Alvo antes da outra borda
ramo: Falha na borda | Preço fura, pega stops e volta | Quem ficou preso precisa recomprar | Stop além da ponta da falha, mão menor
ramo: Fim da faixa | Fundos subindo e encostando no teto | Saída forte que se sustenta do lado de fora | 2 perdas na mesma borda: pare
ramo: Gestão no dia lateral | Parcial no meio, resto perto da borda | Não leve o stop logo para a entrada | Cheque a agenda antes de operar bordas
numero: 27,7% | acerto para empatar comprando na borda, exemplo no WIN
numero: 63,9% | acerto para empatar comprando no meio da mesma faixa
numero: 2,24 | altura da faixa da GGBR4, de 15,69 a 17,93 em 2025
passo: Marque teto e piso só depois de duas reações de cada lado
passo: Divida a faixa em três e ligue alerta de preço nas bordas
passo: Arme a ordem apenas com sinal de volta, com alvo antes da outra borda
passo: Encerre as operações de borda após duas perdas ou quando o teto ceder
exemplo: Compra na borda da faixa de 130.000 a 130.900 | Terço: 900 ÷ 3 = 300; compra só abaixo de 130.300 | Entrada 130.150 e stop 129.920: risco de 230 pontos | Alvo 130.700, 3 contratos: R$ 138 em risco para R$ 330 | O alvo paga 2,4 vezes o risco
erro: Comprar o candle forte chegando no teto | Ali procure venda com sinal de volta, ou saia da compra
erro: Operar no meio por tédio | Saia da tela e deixe alerta nas bordas
erro: Repetir a venda depois que o teto cedeu | Pare: a faixa acabou quando o preço se sustenta fora
regra: Compre fraqueza embaixo e venda força em cima, sempre com gatilho de volta.
graf: ggbr-faixa
pergunta: Faixa de 50 a 56: onde comprar e onde vender? | O terço é 2,00: compra abaixo de 52, venda acima de 54 e nada no meio.

# price_action-canais
ideia: Linha e canal mostram o ritmo; cortar a linha muda a velocidade antes de mudar o lado.
ramo: Linha e canal | Na alta, liga dois fundos, o 2º mais alto | Canal: paralela pelo topo entre os fundos | Linha de cima serve para realizar
ramo: Tipos de canal | Estreito: opere só a favor | Largo: a favor, alvo no topo | Muito largo: trate como faixa
ramo: Cunha | Três empurrões cada vez menores | Alvo no primeiro fundo do padrão | Se passar forte do 3º topo, morreu
ramo: Operar a cunha | Espere candle contrário no terceiro | Contra a tendência, prefira 2ª entrada | Cunha que acelera é clímax
ramo: Exaustão | Candle muito maior após longo movimento | Sem continuação nos candles seguintes | Realize parte ou aperte o stop
ramo: Ritmo em números | Pontos da perna ÷ número de candles | Ritmo caindo mesmo com topo novo | Volte aos topos e fundos na dúvida
numero: 3,6% | avanço do BOVA11 do 2º ao 3º topo (195,73) em abril/2026
numero: 171,59 | fundo abaixo do anterior no BOVA11: não é cunha de livro
numero: 164,61 | preço do BOVA11 em 19/06/2026, após três topos curtos
passo: Trace a linha pelos fundos já visíveis e não a reajuste a cada candle
passo: Meça quanto rendeu cada empurrão e em quantos candles
passo: No terceiro empurrão, espere um candle contrário antes de agir
passo: Venda abaixo dele com stop acima do topo e alvo no primeiro fundo
exemplo: Venda de cunha no WIN | Sinal com mínima 132.000 e topo em 132.300 | Venda 131.995 e stop 132.305: risco de 310 pontos | Primeiro fundo 131.200: espaço de 795 pontos | 795 ÷ 310 = 2,6 vezes o risco
erro: Redesenhar a linha até ela funcionar | Fixe os pontos; linha que se move nunca é rompida
erro: Vender na linha de cima de um canal forte | Apenas realize parte da compra; o ganho contra é pequeno
erro: Ver cunha em quaisquer três topos | Confira se cada avanço rende menos que o anterior
regra: Cortar a linha avisa mudança de ritmo; para operar contra, exija candle de sinal.
graf: cunha-didatica
pergunta: Topos em 50, 52 e 57, igualmente espaçados. É cunha que perde força? | Não. O avanço passou de 2 para 5: o movimento acelera, o que lembra clímax.

# price_action-reversoes
ideia: Virar a tendência exige quebra, teste e confirmação; a maioria das tentativas falha.
ramo: Reversão é exceção | Brooks: maioria tem menos de 50% de chance | Precisa de alvo com espaço | Preço baixo não é sinal de compra
ramo: Três passos | Quebra de ritmo com força | Teste do extremo antigo | Gatilho e superação do topo da quebra
ramo: Fundo duplo | Dois fundos próximos e um topo no meio | Só vale ao passar do topo do meio | Alvo = topo + (topo − fundo)
ramo: Duas entradas | Antecipada: stop curto, erra mais | Confirmada: stop longo, alvo curto | Saia se perder o fundo
ramo: Mais confiança | Tendência longa chegando a nível grande | Segundo fundo com candles menores | Falha abaixo do 1º fundo com volta rápida
ramo: No intradiário | Alvo precisa caber antes de zerar | Sem preço médio na virada que falhou | Anote também as que falharam
numero: 60,3% | fundos duplos confirmados (38 de 63), diário na B3
numero: 73,7% | dos confirmados foram ao alvo antes do stop (28 de 38)
numero: 0,70 vez | o risco era quanto o alvo valia, em média
passo: Exija quebra de ritmo antes de pensar em virada
passo: Espere o teste do extremo e marque o topo do meio
passo: Escolha entrar antes ou na confirmação e defina o stop no fundo
passo: Calcule o alvo medido e veja níveis no caminho e tempo restante
exemplo: Fundo duplo confirmado vale a compra? | Fundos 20,00 e 20,10, topo do meio em 21,50 | Alvo: 21,50 + (21,50 − 20,00) = 23,00 | Compra 21,60 e stop 19,99: risco 1,61, espaço 1,40 | O alvo paga só 0,87 vez o risco: a confirmação saiu cara
erro: Vender o primeiro topo de uma alta forte | Espere a quebra de ritmo; sem ela é só pausa
erro: Chamar de fundo duplo antes da confirmação | São só dois fundos até o preço passar o topo do meio
erro: Fazer preço médio na virada que falhou | Aceite o stop; a tendência antiga costuma acelerar
regra: Sem quebra você compra queda; sem teste persegue repique: peça os três passos.
graf: petr-duplo
pergunta: Fundos em 45 e 45,20 com topo do meio em 48. Qual o alvo medido? | 51: o topo do meio mais a altura do padrão, 48 + (48 − 45).

# price_action-intradia
ideia: Cada horário pede um comportamento: prepare antes, vá devagar na abertura e tenha hora de zerar.
ramo: Antes das 9h | Máxima, mínima e fechamento de ontem | Níveis e médias do diário por perto | Notícias com hora e regra decidida
ramo: Gap de abertura | Meça em % antes de pensar em fechar | De 1% ou mais, em ações: só 29,8% fechou | Bonificação não é gap
ramo: Primeira hora | Não opere o primeiro candle | Faixa inicial de 15 ou 30 minutos | Candles grandes: metade da mão
ramo: Meio do dia | Volume cai e candles se embolam | Preço gira na média de 20 | Trate como faixa estreita
ramo: Tarde e fechamento | Saída da faixa do almoço é referência | Horário da última entrada definido | Horário para zerar escrito
ramo: WIN em 5 minutos | Passo de 5 pontos, ponto a R$ 0,20 | 9h às 18h25 na grade de dez/2026 | Três boas situações já enchem o dia
numero: 81,5% | gaps menores que 0,5% fechados no dia, seis ativos B3
numero: 29,8% | gaps de 1% ou mais fechados no dia (660 casos)
numero: 26,1% | pregões abriram a menos de 10% da faixa de um extremo
passo: Marque níveis, agenda e a frase de contexto antes da abertura
passo: Meça o gap em percentual e espere o primeiro sinal
passo: Deixe formar a faixa inicial e use metade da mão com candles grandes
passo: Pare de abrir posição no horário definido e zere tudo depois
exemplo: Compra na saída da faixa inicial do WIN | Faixa de 129.900 a 130.450; compra em 130.455 | Stop em 130.200: 255 pontos de risco | 255 × R$ 0,20 × 4 contratos = R$ 204 | R$ 204 em risco, antes dos custos
erro: Operar o primeiro candle no susto | Espere a faixa inicial; perder o começo faz parte
erro: Contar que todo gap fecha | Acima de 1%, a hipótese inicial é que não fecha hoje
erro: Devolver no almoço o ganho da manhã | Sem tendência clara, saia para almoçar
regra: Regra de horário se escreve antes: quando começar, quando parar e quando zerar.
graf: win-abertura
pergunta: Ação fecha a 33,00 e abre a 30,10 ex-bonificação de 1 para 10. Houve gap de baixa? | Não. O fechamento comparável é 33,00 ÷ 1,1 = 30,00, e a abertura ficou 0,3% acima.

# price_action-plano
ideia: Poucas situações, stop onde a ideia falha, mão ajustada a ele e revisão do próprio registro.
ramo: Plano de uma página | 2 ou 3 situações descritas em 3 linhas | O que opero, onde, quando e quanto | Como saio: stop, alvo e parcial
ramo: Stop e saída | Ordem de proteção junto com a entrada | Stop nunca se afasta | Alvo sai do gráfico, antes de entrar
ramo: Expectativa | Acerto × ganho menos erro × perda | Acerto mínimo: perda ÷ (ganho + perda) | Desconte taxas, escorregamento e imposto
ramo: Travas do dia | Risco em reais por operação | Perda máxima, como 3 vezes o risco | Número máximo de operações
ramo: Revisão | Separe: seguiu o plano e deu ou não | Ganhar fora do plano é perigo | Mude uma coisa só por vez
ramo: Ir para o real | Gráfico passado, simulador e mão mínima | Ao menos 50 operações por etapa | 5 perdas seguidas são normais
numero: 7,8% | chance de 5 perdas seguidas com 40% de acerto
numero: R$ 23,20 | por operação em 50 casos: 22 de R$ 180 e 28 de −R$ 100
numero: −R$ 7,40 | por operação mesmo acertando 62% (ganha 80, perde 150)
passo: Passe o checklist: estado, lado, lugar, sinal, stop, espaço e horário
passo: Coloque stop junto da entrada e calcule os contratos por ele
passo: Pare no limite de perda do dia, sem tentar recuperar
passo: Revise toda semana as médias de ganho e de perda e se seguiu o plano
exemplo: Uma operação com parcial no WIN | 6 contratos: entrada 130.000 e stop 129.850, R$ 180 | Parcial de 3 em 130.200: R$ 120 | Os outros 3 em 130.400: R$ 240 | Total de R$ 360, o dobro do risco, antes dos custos
erro: Afastar o stop quando o preço chega perto | Deixe como está; ele só pode andar a favor
erro: Aumentar a mão para recuperar perda | Respeite a trava do dia: é quando a leitura está pior
erro: Olhar só a taxa de acerto | Compare o ganho médio com a perda média toda semana
regra: Antes da ordem, confira espaço de 1,5 vez o risco (exemplo do curso) e respeite o limite do dia.
graf: expectativa
pergunta: Acerto de 70%, ganho médio de R$ 60 e perda média de R$ 160. O método ganha? | Não: 0,70 × 60 − 0,30 × 160 = −R$ 6 por operação. Acerta muito e perde.
