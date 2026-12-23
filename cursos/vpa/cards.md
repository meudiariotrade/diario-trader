# vpa-porque
ideia: O volume mostra quanta participação levou o preço até ali, sem dizer quem negociou nem para onde vai.
ramo: O que é | Quantidade negociada no período | Cada negócio tem os dois lados | Ações ou contratos
ramo: O que não mede | A intenção de quem negociou | Quem comprou ou vendeu | O preço de amanhã
ramo: Validação | Candle largo com volume alto | Candle curto com volume baixo | Esforço explica o resultado
ramo: Anomalia | Muito volume e candle curto | Candle largo com pouco volume | Pede explicação, não é ordem
ramo: Cortes do curso | Alto: 1,5 vez a média ou mais | Baixo: 0,7 vez ou menos | Média dos 20 candles anteriores
ramo: Hábitos | Defina os cortes antes | Espere o candle fechar | Conte os casos bons e ruins
numero: 2,2 e 0,5 | volumes relativos de duas altas iguais de 3%
numero: 1,8 vez | volume de ITUB4 em 07/08/2024 sobre a média
numero: 6 ativos | da B3 usados nos testes, de 2024 a 18/12/2026
passo: Ligue o volume no gráfico e acrescente a média móvel de 20 períodos
passo: Compare o candle fechado com essa régua e diga se é alto, normal ou baixo
passo: Classifique como validação, anomalia ou nada de especial
passo: Escreva uma hipótese e o preço que mostra que ela está errada
exemplo: Alta de 3% com pouca gente | Preço vai de 20,00 para 20,60 | Volume de 9 milhões, média de 18 | 9 ÷ 18 = 0,5 vez | Anomalia a investigar, não prova de armadilha
erro: Ler a barra verde como volume de compra | A cor só repete se o candle fechou em alta ou em baixa
erro: Afirmar que os grandes compraram | Escreva o dado: o volume foi alto, e o resto é hipótese
erro: Tratar um exemplo bonito como prova | Conte todas as vezes em que o sinal apareceu
regra: Primeiro o dado, depois a hipótese, por último a ação, se houver.
graf: porque-par
pergunta: O volume diz quem comprou? | Não. Todo negócio tem comprador e vendedor, e o gráfico não identifica ninguém.

# vpa-medida
ideia: Volume só é alto ou baixo contra uma régua honesta, sem causa mecânica distorcendo a comparação.
ramo: Três medidas | Quantidade de ações ou contratos | Número de negócios | Volume financeiro em reais
ramo: A régua | Volume ÷ média dos 20 anteriores | O próprio candle fica de fora | Mediana resiste melhor a picos
ramo: Intradiário | Compare o mesmo horário | A manhã infla a média | Meio do dia costuma esfriar
ramo: Futuros | WIN vence nos meses pares | WDO vence todo mês | Na rolagem o volume se divide
ramo: Causas mecânicas | Vencimento de opções | Mudança de carteira de índice | Bonificação e leilão em bloco
ramo: Liquidez | Negócios o dia todo | Spread pequeno | Ativo fraco engana a régua
numero: 29,2% | das terceiras sextas tiveram volume alto, em 192 casos
numero: 11,4% | dos demais dias tiveram volume alto, em 4.140 casos
numero: 0,91 | mediana do volume relativo na amostra do curso
passo: Descubra se a tela mostra quantidade, negócios ou volume financeiro
passo: Divida o volume do candle pela média dos 20 candles anteriores
passo: Procure causa mecânica: vencimento, rolagem, índice, provento ou bloco
passo: Se houver pico recente na média, calcule também sem ele e anote os dois
exemplo: Média contra mediana | 19 dias de 10 milhões e um de 50 | Média = 12 milhões; mediana = 10 | Um dia de 14: 1,17 pela média e 1,4 pela mediana | O pico inflou a régua
erro: Comparar o candle do meio do dia com a abertura | Use o mesmo horário dos pregões anteriores
erro: Esquecer o vencimento de opções | Confira o calendário antes de chamar o pico de sinal
erro: Usar volume do Ibovespa para ler o WIN | O WIN é outro mercado e tem o seu próprio volume
regra: Antes de interpretar um pico, pergunte se havia um motivo mecânico para ele.
graf: medida-venc
pergunta: Por que o candle medido não entra na média? | Porque ele puxaria a própria régua e pareceria menor do que é.

# vpa-validacao
ideia: Validação é o candle em que volume, tamanho e fechamento contam a mesma história.
ramo: Três medidas | Volume relativo | Amplitude relativa | Posição do fechamento
ramo: Alta validada | Candle largo | Fechamento no alto | Volume de 1,5 vez ou mais
ramo: Baixa validada | Candle largo | Fechamento no baixo | Volume alto na queda
ramo: Pavio | Trecho visitado e largado | Corpo pequeno pede cautela | Veja onde fechou
ramo: Para que serve | Marcar máxima e mínima | Definir o que seria fraqueza | Ajustar o tamanho da posição
ramo: O que não faz | Não prevê o próximo candle | Na amostra, perto de 50% | Notícia pode virar o jogo
numero: 48% | seguiram em 1 pregão após candle largo com volume alto
numero: 59% | seguiram em 1 pregão após candle largo sem volume
numero: 252 | candles largos com volume alto na amostra
passo: Calcule volume relativo, amplitude relativa e posição do fechamento
passo: Dê o nome: validação, anomalia ou nada de especial
passo: Marque a máxima e a mínima do candle como níveis a observar
passo: Calcule a posição pelo stop, que fica maior quando o candle é largo
exemplo: Classificar um candle | Máxima 31,00, mínima 29,00, fecha 30,80 | Amplitude 2,0 vezes e volume 1,67 vez | Fechamento em 90% do candle | Alta validada, sem promessa sobre o dia seguinte
erro: Achar que candle validado garante continuação | Nos testes a continuação ficou perto de cara ou coroa
erro: Chamar de forte um candle de corpo mínimo | Olhe a posição do fechamento antes do tamanho
erro: Usar o mesmo lote em qualquer candle | Stop distante pede posição menor
regra: Valide para saber onde a ideia morre, e não para acreditar que o preço vai seguir.
graf: valida-estat
pergunta: Um candle validado prevê o próximo? | Não. Nos seis ativos, a continuação ficou perto de um dia comum.

# vpa-anomalia
ideia: Anomalia é o candle em que volume e movimento discordam: alerta para olhar, não ordem para agir.
ramo: Esforço sem resultado | Volume de 1,5 vez ou mais | Amplitude de 0,8 vez ou menos | Pode ser alguém absorvendo
ramo: Resultado sem esforço | Candle largo de 1,5 vez ou mais | Volume de 0,8 vez ou menos | Falta de ordens do outro lado
ramo: Antes da hipótese | Vencimento ou índice? | Bloco combinado? | Notícia ou feriado?
ramo: Confirmação | Candle seguinte na direção | Fecha além de um ponto | Sem ela não há entrada
ramo: Invalidação | A outra ponta do candle | Define o stop | Define o tamanho
ramo: Posição aberta | Apertar o stop | Realizar uma parte | Parar de aumentar
numero: 54% | acerto do esforço sem resultado em 5 pregões, 61 casos
numero: 73% | resultado sem esforço em 5 pregões, mas só 22 casos
numero: 50% | o que um dia comum acerta, em média
passo: Confirme que os cortes de volume e amplitude foram mesmo atingidos
passo: Procure causa conhecida antes de falar em absorção ou falta de oferta
passo: Escreva a hipótese, o preço que confirma e o preço que invalida
passo: Espere os candles seguintes e anote o resultado mesmo sem operar
exemplo: Ler um candle curto e pesado | Volume 27 milhões, média 12: 2,25 vezes | Amplitude 0,30, média 0,75: 0,4 vez | Esforço alto e resultado pequeno | Marcar o candle e esperar resposta
erro: Entrar no próprio candle anômalo | Espere a confirmação nos candles seguintes
erro: Lembrar só do caso que funcionou | BOVA11 e GGBR4 tinham o mesmo desenho e acabaram diferentes
erro: Levar o percentual do diário para o 5 minutos | O intradiário não foi medido neste curso
regra: Quando o volume e o candle discordam, reduza a pressa e procure a causa.
graf: anom-estat
pergunta: As anomalias previram reversão nos testes? | Não de forma confiável: as amostras são pequenas e o resultado muda com o corte.

# vpa-sequencias
ideia: O sentido de um candle aparece na sequência: o que veio antes, o volume e a resposta depois.
ramo: Três perguntas | O preço avança mais ou menos? | O volume cresce ou míngua? | As duas coisas combinam?
ramo: Duas réguas | Contra a média dos 20 | Contra o candle vizinho | Caindo ainda pode ser alto
ramo: Tempos gráficos | Semanal para a história maior | Diário para as semanas | Intradiário para a entrada
ramo: Quando discordam | Alta no menor pode ser repique | Alvo curto contra o maior | Espere o tempo menor virar
ramo: Ondas | Some o volume de cada onda | Divida pelos candles | Use critério fixo de início
ramo: A resposta | O que preciso ver agora? | Defina antes do próximo | Escreva em uma linha
numero: 61% | mais altos em 10 pregões após 3 altas com volume subindo
numero: 45% | mais altos em 10 pregões com volume caindo
numero: 137 e 76 | casos de cada grupo, com períodos sobrepostos
passo: Olhe o tempo gráfico acima para saber em que trecho você está
passo: Compare cada candle da sequência com a média e com o vizinho
passo: Escreva a história em uma linha, com o preço que a desmente
passo: Se não conseguir resumir a sequência, fique de fora
exemplo: Custo de cada real andado | Onda 1 anda 3,00 com 45 milhões: 15 por real | Onda 2 anda 1,50 com 40 milhões: 26,7 por real | Cada real custou 1,8 vez mais | Alerta de resistência, a confirmar
erro: Vender porque a alta ficou sem volume | Em GGBR4 a pausa fraca deu lugar a mais alta
erro: Comparar candle semanal com média diária | Cada tempo gráfico tem a própria régua
erro: Tratar o teste favorável como lei | Vinte regras testadas produzem acertos por sorte
regra: Pergunte que resposta o preço precisa dar, antes de decidir o que o candle significa.
graf: seq-estat
pergunta: Volumes de 3,0, 2,4 e 1,8 vez são baixos? | Não. Estão caindo contra o vizinho, mas seguem altos contra a média.

# vpa-climax
ideia: Parada, clímax e teste marcam um movimento maduro, mas nenhum deles dá entrada sozinho.
ramo: Volume de parada | Queda com volume alto | Pavio inferior longo | Freio demora a agir
ramo: Clímax de compra | Topo depois de alta | Euforia e volume recorde | Há fontes que invertem o nome
ramo: Clímax de venda | Fundo depois de queda | Pânico e candle largo | Notícia pode explicar tudo
ramo: Teste de oferta | Volta à região de venda | Candle curto e pouco volume | Fecha na metade de cima
ramo: Teste de demanda | Sobe à região de compra | Volume baixo | Fecha na metade de baixo
ramo: Como usar | Marque o intervalo do candle | Espere confirmação | Stop na outra ponta
numero: 43% | acerto do volume de parada em 5 pregões, 23 casos
numero: 48% | acerto do teste de oferta em 5 pregões, 42 casos
numero: 6,3 vezes | volume de PETR4 em 08/03/2024, com notícia
passo: Veja se o movimento anterior já andou bastante antes de dar o nome
passo: Marque a máxima e a mínima do candle de volume enorme
passo: Espere alguns candles e peça fechamento além do intervalo ou teste
passo: Calcule a posição pelo stop e desista se o intervalo for grande demais
exemplo: Teste com stop curto | Entrada a 37,20 e stop a 36,80 | Risco de 0,40 por ação | Limite de R$ 200 dá 500 ações | Gap pode piorar a perda planejada
erro: Comprar no primeiro candle de parada | Espere a queda parar e o nível ser testado
erro: Chamar de clímax todo volume enorme | Olhe o contexto, o fechamento e a notícia
erro: Confiar no teste sem stop | Em PETR4 o teste de abril de 2025 falhou feio
regra: Descreva o candle antes de dar o nome, e nunca entre sem o preço de saída.
graf: climax-estat
pergunta: O que os testes acharam sobre clímax e parada? | Nenhuma vantagem clara, com amostras pequenas de 23 a 42 casos.

# vpa-zonas
ideia: No nível marcado antes, o volume ajudou a ler o piso nos testes, mas não o teto nem o rompimento.
ramo: Zona | Região, não linha exata | Critério definido antes | Folga de um quarto da amplitude
ramo: Toque no piso | Pouco volume perdeu menos | Muito volume perdeu mais | Grupo alto tem só 24 casos
ramo: Toque no teto | Volume não separou | Grupos perto de 53% | Não use como filtro
ramo: Rompimento | Primeiro fechamento além | Volume não deu mais acertos | Há falha com e sem volume
ramo: Recuo | Volta ao nível rompido | Candles curtos | Stop mais curto
ramo: Risco | Gap pode pular o stop | Posição pelo risco | Nível perdido encerra a ideia
numero: 42% | perderam o piso após toque com pouco volume, em 62
numero: 71% | perderam o piso após toque com muito volume, em 24
numero: 49% | dos rompimentos com volume mais altos em 5 pregões
passo: Marque piso e teto com um critério escrito antes de o preço chegar
passo: No toque, anote o volume relativo e onde o candle fechou
passo: Defina o que fará se segurar, se furar e voltar ou se perder de vez
passo: Calcule o número de ações pela distância até o stop abaixo da zona
exemplo: Plano de recuo | Teto em 50,00 e entrada a 50,20 | Stop a 49,60, risco de 0,60 | Limite de R$ 300 dá 500 ações | Saída a 52,00 ganha R$ 900
erro: Redesenhar a linha depois que o preço passou | Marque antes e não mexa
erro: Comprar todo rompimento com volume alto | Na amostra, eles não acertaram mais que os outros
erro: Estender o achado do piso para o teto | No teto o volume não fez diferença
regra: O nível se marca antes; o volume só ajuda a ler o que aconteceu nele.
graf: zona-estat
pergunta: Volume alto garante o rompimento? | Não. Em 69 casos, 49% estavam mais altos em 5 pregões.

# vpa-tendencia
ideia: A tendência se define por topos e fundos; o volume descreve a participação, mas quem encerra é o preço.
ramo: Definição | Topos e fundos subindo | Ou topos e fundos descendo | Critério de topo fixo
ramo: Leitura clássica | Mais volume a favor | Menos volume na correção | Inversão pede atenção
ramo: Como medir | Volume por onda | Dias de alta contra de baixa | Razão acima ou abaixo de 1
ramo: Sinais de mudança | Onda a favor encurta | Correção fica maior | Perde o último fundo
ramo: Posição aberta | Stop abaixo do fundo | Sobe a cada fundo novo | Parcial em volume extremo
ramo: Armadilhas | Volume seco não é fundo | Meio do dia parece fraco | Stop nunca desce
numero: 56% | mais altos em 5 pregões: volume pró-alta e pró-queda
numero: 46% | mais altos em 5 pregões: o grupo do meio
numero: 1,58 | razão de ITUB4 em 29/01/2026, antes da queda
passo: Marque topos e fundos com o mesmo critério e diga qual é a tendência
passo: Compare o volume da onda a favor com o volume da correção
passo: Anote o último fundo confirmado, que é o seu ponto de saída
passo: Atualize o quadro no fim do dia sem mudar a regra para continuar dentro
exemplo: Razão de volume em 20 pregões | 11 altas somam 187 milhões: média 17 | 9 baixas somam 126 milhões: média 14 | 17 ÷ 14 = 1,21 | Dias de alta 21% mais negociados
erro: Sair da posição porque um dia veio fraco | Espere o preço perder o fundo
erro: Comprar queda porque o volume secou | Espere um fundo mais alto
erro: Achar que razão acima de 1 garante a alta | ITUB4 caiu depois de uma razão de 1,58
regra: O volume pode fazer você apertar o stop, nunca afrouxar.
graf: tend-estat
pergunta: O que de fato encerra uma tendência de alta? | O fechamento abaixo do último fundo, com ou sem volume.

# vpa-por-preco
ideia: O perfil mostra em que preços houve negócio e o VWAP pesa cada preço pelo volume negociado.
ramo: Perfil | Barras deitadas por preço | Depende do período | Estimado se vier de candles
ramo: POC | Faixa de maior volume | Muda com o período | Não atraiu o preço no teste
ramo: Área de valor | Cerca de 70% do volume | Começa no POC | Entra o vizinho maior
ramo: VWAP | Preço vezes volume | Dividido pelo volume | Do dia zera no dia seguinte
ramo: Usos | Stop fora do miolo | Observar as bordas | Conferir a sua execução
ramo: Armadilhas | Escolher o período depois | Bloco cria pico falso | Bonificação mistura escalas
numero: 21% | tocaram o ponto de maior volume em até 10 pregões
numero: 23% | tocaram o nível espelho, à mesma distância
numero: 76% | do volume na área de valor do caso ITUB4
passo: Escolha o período do perfil antes de olhar o resultado
passo: Some o volume total e calcule a meta de setenta por cento
passo: Parta do POC e some sempre o vizinho de maior volume
passo: Use as bordas como níveis a observar e calcule o risco por elas
exemplo: VWAP de três negócios | 100 a 20,00, 300 a 21,00 e 600 a 22,00 | Produtos somam 21.500 | Divididos por 1.000 ações | VWAP de 21,50, contra média simples de 21,00
erro: Esperar que o preço volte ao POC | No teste ele não voltou mais que a um nível qualquer
erro: Tratar o perfil feito de candles como exato | É uma estimativa e outra plataforma dará outro
erro: Comprar só por estar abaixo do VWAP | Em dia de queda o preço pode ficar abaixo até o fim
regra: Fixe o período do perfil antes e não troque até achar o que agrada.
graf: perfil-didatico
pergunta: O ponto de maior volume funciona como ímã? | No teste não: 21% contra 23% de um nível à mesma distância.

# vpa-plano
ideia: Um roteiro fixo e um registro honesto valem mais que um sinal de volume bonito.
ramo: Antes | Tendência no tempo maior | Níveis marcados | Vencimentos e divulgações
ramo: No candle | Três medidas | Validação ou anomalia | Hipótese e invalidação
ramo: Risco | Perda máxima em reais | Posição pelo stop | Custos e escorregamento
ramo: Teste | Regra escrita antes | Sem olhar o futuro | Comparar com dia comum
ramo: Registro | Anote mesmo sem entrar | Revise a cada 30 | Não troque cortes no meio
ramo: Expectativa | Ganho médio vezes chance | Menos perda média vezes chance | Depois dos custos
numero: 33 de 61 | acertos do esforço sem resultado em 5 pregões
numero: -0,28% | retorno médio a favor da aposta em 5 pregões
numero: 14 de 27 | acertos quando se exigiu confirmação
passo: Antes do pregão, marque tendência, níveis e eventos da agenda
passo: Meça o candle, classifique e escreva hipótese, confirmação e saída
passo: Calcule a posição pelo risco em reais e desista se não couber
passo: Registre o resultado e revise as regras somente a cada trinta casos
exemplo: Caso BOVA11 de abril de 2024 | Venda a 124,15 com stop a 126,22 | Limite de R$ 500 dá 241 cotas | Saída a 120,54 ganha cerca de R$ 870 | 1,7 vez o risco, antes dos custos
erro: Julgar a regra por um caso que deu certo | O conjunto de 61 casos não mostrou vantagem
erro: Ajustar os cortes até o número ficar bonito | Congele a regra e teste em período novo
erro: Esquecer os custos na conta | Vantagem pequena some com eles
regra: Use o volume como alerta e organização, e o risco como regra que não se negocia.
graf: plano-estat
pergunta: A regra testada no capítulo deu vantagem? | Não: 54% de acerto em 5 pregões e retorno médio negativo.
