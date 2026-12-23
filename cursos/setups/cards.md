# setups-limpo
ideia: Gráfico limpo tira contas repetidas sobre o preço e deixa candles, zonas e uma régua de tamanho.
ramo: Por que atrasa | A média usa fechamentos passados | Os novos entram um de cada vez | Período curto troca atraso por alarme
ramo: O que fica | Candles: o que aconteceu | Zonas: onde já parou antes | Amplitude média: tamanho normal
ramo: O que se perde | Medida igual para qualquer pessoa | Rastreio de muitos ativos | Teste automático em código
ramo: Como repor | Toda regra com um número | Zona marcada por receita | Imagem salva no momento da entrada
ramo: Armadilha | Desenhar o que se quer ver | Marcar antes do candle do dia | Não mudar a regra com posição aberta
ramo: Descrição em 3 frases | Direção dos topos e fundos | Distância até a faixa mais próxima | O preço que muda a leitura
numero: 40% | do movimento de 50 a 56 que a média de 5 mostrava
numero: 20 pregões | entram na amplitude média usada no curso
numero: 0,957 | amplitude média de ITUB4 na véspera de 14/09/2026
passo: Retire da tela o item que não muda nenhuma decisão sua
passo: Calcule a amplitude média dos 20 pregões anteriores do ativo
passo: Marque as zonas antes de o pregão abrir e salve a imagem
passo: Escreva três frases sobre o gráfico antes de pensar em operar
exemplo: Atraso de uma média de 5 | Fechamentos: 50, 50, 52, 54 e 56 | Média: 262 ÷ 5 = 52,40 | Preço em 56,00, distância de 3,60 | A média mostra só parte da alta
erro: Achar que a tela limpa acerta mais | Ela só facilita revisar; o acerto precisa ser contado
erro: Tratar três indicadores como três provas | Se usam o mesmo fechamento, é a mesma informação
erro: Comparar quedas em reais entre ações | Divida cada queda pela amplitude média do ativo
regra: Cada item da tela precisa dizer qual decisão muda por causa dele.
graf: limpo-atraso
pergunta: Gráfico sem indicador é gráfico que acerta mais? | Não há essa garantia. Ele reduz o que interpretar; o acerto de cada regra precisa ser medido.

# setups-zonas
ideia: Zona é faixa marcada por receita, para que outra pessoa chegue ao mesmo desenho com os mesmos dados.
ramo: Pontos de virada | Topo: maior que 3 antes e 3 depois | Fundo: o mesmo com as mínimas | Só vale depois de confirmado
ramo: Agrupar | Janela de 120 pregões | Vizinhos a até meia amplitude | Mínimo de 2 pontos e 10 pregões
ramo: Largura | Do menor ao maior ponto do grupo | Nunca menor que meia amplitude | Alargar mantendo o centro
ramo: O que foi medido | Toque em zona: 50% a favor | Faixa deslocada: 52% | Dia qualquer: 49%
ramo: Para que serve | Esperar o preço chegar | Dizer onde a ideia está errada | Escolher o alvo antes de entrar
ramo: Manutenção | Atualizar antes da abertura | Ajustar bonificação e desdobramento | Ponto velho sai da janela
numero: 476 | toques em zona medidos nos seis ativos
numero: 10 pontos | formavam a faixa de 24,04 a 24,77 de GGBR4
numero: 120 | pregões de janela para procurar topos e fundos
passo: Marque os topos e fundos já confirmados dos últimos 120 pregões
passo: Junte os que estão a até meia amplitude, começando pelo maior grupo
passo: Alargue a faixa estreita até meia amplitude, mantendo o centro
passo: Retire os pontos usados e repita até não sobrar grupo válido
exemplo: Faixa estreita precisa alargar | Grupo de 30,10 a 30,38, amplitude média 0,80 | Largura 0,28; mínimo 0,40 | Centro 30,24 | Faixa final de 30,04 a 30,44
erro: Desenhar a zona depois de ver o resultado | Use só pontos confirmados na véspera
erro: Achar que mais toques seguram mais | Este curso não mediu isso; não presuma
erro: Comprar só porque o preço tocou | O toque sozinho ficou igual a um dia comum
regra: A zona serve para esperar, pôr o stop e escolher o alvo, e não para adivinhar.
graf: zona-ggbr
pergunta: O toque em zona fez o preço voltar mais que o normal? | Não nestes dados: 50% contra 49% de um dia comum e 52% de uma faixa deslocada.

# setups-reteste
ideia: O rompimento só arma a espera; a entrada vem se o preço voltar à faixa e fechar do lado novo.
ramo: As regras | Rompe pelo fechamento | Volta em até 10 pregões | Candle da volta fecha fora
ramo: Stop e alvo | Stop curto: além do candle | Stop largo: além da faixa | Alvo na próxima faixa
ramo: Depois de romper | 19% não voltaram | 39% deram sinal | 42% voltaram para dentro
ramo: Placar | Volta: 55% em 159 casos | Rompimento: 54% em 408 | Dia comum: 49%
ramo: Preço sem volta | Sem volta, sem operação | Ou dividir o risco em duas partes | Decidir antes, por escrito
ramo: Custos | Aluguel na venda de ações | Escorregamento no intradiário | Podem apagar a vantagem pequena
numero: 403 | rompimentos acompanhados para ver se houve volta
numero: 55% | das voltas foram a favor primeiro, contra 49% comum
numero: 1 em 5 | rompimentos não voltaram em 10 pregões
passo: Anote cada rompimento, com a faixa e o dia limite
passo: Espere o candle que toca a faixa fechar do lado novo
passo: Confira se a próxima faixa deixa espaço para pagar o risco
passo: Calcule a quantidade pelo stop escolhido antes de enviar a ordem
exemplo: Volta em ITUB4 em 14/09/2026 | Entrada 42,35 e stop 41,55: risco 0,80 | Com R$ 200 de limite: 250 ações | Alvo de 1 vez o risco em 43,15 | Atingido em 21 de setembro
erro: Contar a máxima que passou como rompimento | Só o fechamento além da faixa conta
erro: Entrar antes de o candle da volta fechar | Antes do fechamento ele ainda pode voltar para dentro
erro: Correr atrás do preço que não voltou | Espere outra faixa ou siga o plano de duas partes
regra: Sem fechamento fora da faixa na volta, não existe sinal.
graf: reteste-itub
pergunta: Esperar a volta melhorou muito a taxa? | Pouco: 55% contra 54% ao entrar no rompimento, e perdem-se os movimentos que não voltam.

# setups-reversao
ideia: Reverter pede sinal do outro lado: uma segunda visita com confirmação ou um candle grande na faixa.
ramo: Duplo toque | 3 a 20 pregões entre os toques | Nenhum fechamento além da faixa | Fecha além do meio do caminho
ramo: Custo da confirmação | Entrada longe do extremo | Stop mais largo | Posição menor no mesmo risco
ramo: Candle grande | 1,3 vez a amplitude média ou mais | Fecha no terço a favor | Passa do extremo anterior
ramo: Placar | Duplo: 56% em 59 casos | Grande na zona: 49% | Grande fora: 47%
ramo: Saída por tempo | Definir o prazo antes | Sem reação, encerrar | Parado também ocupa risco
ramo: Enganos comuns | Notícia no meio do caminho | Faixa atravessada várias vezes | Somar percentuais de dois sinais
numero: 3,37 | risco por ação no duplo toque de WEGE3 em 25/03/2026
numero: 1,3 vez | amplitude mínima para o candle ser grande
numero: 59 | duplos toques confirmados, amostra pequena
passo: Espere o fechamento além do ponto de confirmação
passo: Ponha o stop um pouco além do extremo dos dois toques
passo: Reduza a quantidade na mesma proporção em que o stop cresce
passo: Escreva o prazo máximo para a reação acontecer
exemplo: Duplo toque em WEGE3 | Entrada 48,18 e stop 44,81 | Risco de 3,37 por ação | Alvo de 1 vez em 51,55 | Atingido em 1º de abril
erro: Comprar o segundo toque sem confirmar | Só há duplo toque com o fechamento além do meio
erro: Comprar o candle porque é enorme | Na medição ele empatou com um dia comum
erro: Ficar sem prazo numa posição parada | Saia pelo tempo combinado
regra: Confirmação custa preço; calcule o stop antes de gostar do desenho.
graf: duplo-wege
pergunta: O candle grande na zona superou um dia comum? | Não. Os dois ficaram em 49% a favor primeiro, nos seis ativos.

# setups-rejeicao
ideia: Pavio de rejeição se mede em três testes, e a zona não o tornou melhor nos dados do curso.
ramo: Três testes | Pavio de 60% ou mais | Fecha nos 30% do lado oposto | Amplitude de 0,8 da média
ramo: Placar | Na zona: 46% em 71 casos | Fora: 55% em 111 | Dia comum: 49%
ramo: Onde engana | Abertura com gap | Dia de notícia ou vencimento | Papel com pouco negócio
ramo: Uso no stop | Extremo foi visitado e deixado | Voltar lá encerra a leitura | Pavio longo pede posição menor
ramo: Entrada no meio | Preço melhor, risco menor | Perde os que saem andando | Registre os sinais perdidos
ramo: Sua contagem | Cobrir o futuro | Marcar todos, inclusive os feios | Comparar com dias sorteados
numero: 64% | pavio superior de BOVA11 em 05/08/2026
numero: 71% | pavio de GGBR4 em 20/12/2024, que falhou
numero: 46% | pavio dentro de zona a favor primeiro
passo: Espere o candle fechar antes de medir qualquer coisa
passo: Meça o pavio do fim do corpo até o extremo e divida pela amplitude
passo: Confira o fechamento e o tamanho contra a amplitude média
passo: Ponha o stop além do extremo e calcule a quantidade
exemplo: Pavio de GGBR4 em 20/12/2024 | Candle de 18,89 a 19,40: amplitude 0,51 | Fim do corpo embaixo: 19,25 | Pavio de 0,36, ou 71% | Passou nos testes e foi ao stop
erro: Julgar o martelo no olho | Meça a fatia; muitos têm menos da metade
erro: Comprar mais quando o preço fura o extremo | O stop era a saída planejada
erro: Concluir que pavio fora da zona é melhor | A amostra é pequena para isso
regra: Pavio é registro do que houve; o que ele dá ao plano é um lugar para o stop.
graf: pavio-ggbr
pergunta: Pavio em zona funciona melhor? | Os dados não apoiam: 46% em 71 casos, contra 55% fora da zona e 49% num dia comum.

# setups-abertura
ideia: Na abertura, meça o gap em amplitudes, marque a faixa inicial e aceite que às vezes não há operação.
ramo: Leilão | Ordens se acumulam sem executar | Preço teórico muda até o fim | Horários: conferir na B3
ramo: Gap no mesmo dia | Pequeno fechou em 83% | Médio em 51% | Grande em 20%
ramo: Faixa inicial | Primeiros 15 minutos | Sai e segue, sai e volta ou fica | Regra ainda sem teste aqui
ramo: Contratos | WIN: R$ 0,20 por ponto | WDO: R$ 10 por ponto | Stop grande pode exigir zero
ramo: Plano de antes | Ajuste, máxima e mínima da véspera | Zonas e amplitude média | Perda máxima e o que não fazer
ramo: Ficar de fora | Noite mal dormida ou turno | Dado marcado para a hora | Stop que não cabe no limite
numero: 16,2% | queda de abertura de BOVA11 em 26/10/2026
numero: 20% | dos gaps grandes fecharam no mesmo pregão
numero: R$ 0,20 | por ponto em cada contrato de WIN
passo: Olhe o calendário e anote os horários dos dados do dia
passo: Divida o tamanho do gap pela amplitude média de 20 pregões
passo: Marque máxima e mínima dos primeiros 15 minutos
passo: Calcule contratos pelo stop e desista se não couber nenhum
exemplo: Compra na saída da faixa inicial do WIN | Entrada 130.655 e stop 130.195 | 460 pontos, ou R$ 92 por contrato | Limite de R$ 200 para a operação | Cabem 2 contratos, risco de R$ 184
erro: Apostar que todo gap fecha no dia | Os grandes fecharam só 1 vez em 5
erro: Confiar no stop para dormir com posição grande | O salto de abertura passa por cima dele
erro: Tratar o preço teórico como definitivo | Ele muda enquanto o leilão está aberto
regra: O número de contratos sai do stop, e zero é uma resposta válida.
graf: gap-bova
pergunta: O stop protege contra um gap de abertura? | Não. A saída acontece no preço que houver; a proteção é o tamanho da posição que fica aberta.

# setups-media200
ideia: A média de 200 resume o contexto, mas não mostrou filtro forte nem atração do preço nos seis ativos.
ramo: A conta | Soma de 200 fechamentos ÷ 200 | Entra um, sai um por dia | Muda de direção com atraso
ramo: Como filtro | A favor: 51% num dia comum | Contra: 48% | Diferença pequena
ramo: Como alvo | Chegou à média: 40% | Chegou ao espelho: 40% | Longe: 22% contra 28%
ramo: Como zona | 66 toques medidos | 38% a favor primeiro | Sem motivo para comprar só por isso
ramo: Para que manter | Vocabulário de contexto | Medida de afastamento | Limitar os lados que você opera
ramo: Cuidados | Intradiário é outra média | Dividendos sem ajuste deslocam | Cruzar muito indica faixa lateral
numero: 10,5 | amplitudes de VALE3 acima da média no fim de 2025
numero: 800 | casos a 1 a 3 amplitudes da média
numero: 38% | dos toques na média foram a favor primeiro
passo: Anote o lado da média e a distância em amplitudes
passo: Se for usar como alvo, calcule antes a relação com o risco
passo: Registre em cada operação de que lado da média ela estava
passo: Revise depois de cem operações se o filtro mudou algo
exemplo: Um candle forte quase não move a média | Média em 100,00 | Entra 110,00 e sai 90,00 | Diferença de 20,00 dividida por 200 | Nova média: 100,10
erro: Vender só porque está longe da média | A distância pode crescer por meses
erro: Contar as voltas sem olhar o outro lado | Compare com o ponto espelhado
erro: Escolher a linha da tabela que agrada | Amostras de 30 casos variam muito
regra: Use a média como contexto anotado, não como motivo de entrada.
graf: mm200-bova
pergunta: O preço é atraído pela média de 200? | Não nos dados do curso: ela foi alcançada tantas vezes quanto um ponto espelhado, ou menos.

# setups-saidas
ideia: A saída muda o resultado da mesma entrada, mas não transforma uma entrada fraca em forte.
ramo: Famílias | Alvo fixo de 1, 2 ou 3 vezes | Alvo na próxima faixa | Parcial ou stop móvel
ramo: Nas voltas à zona | Alvo na zona acertou 56% | Stop móvel: média de 0,19 | Alvo de 1 vez: média de 0,02
ramo: Nos toques | 476 entradas | Quase toda saída negativa | A entrada pesa mais
ramo: Parcial | Metade a 1 vez o risco | Stop do resto na entrada | Só ajuda se muitos voltam
ramo: Antes de entrar | Se der errado: preço do stop | Se der certo: alvo ou stop móvel | Se não andar: prazo
ramo: Limites | Sete saídas testadas, sorte possível | Custos fora da conta | Salto pode passar do stop
numero: 5,20 | vezes o risco segurando ITUB4 por 20 pregões
numero: 0,19 | média do stop móvel nas voltas, antes de custos
numero: 37% | das voltas com stop móvel terminaram positivas
passo: Escreva a saída completa antes de enviar a ordem
passo: Compare só duas saídas, com as mesmas entradas e o mesmo stop
passo: Olhe a média e também a maior sequência de perdas
passo: Fique com a que você consegue cumprir sem mexer
exemplo: Parcial em ITUB4 | Entrada 42,35 e stop 40,94: risco 1,41 | 100 ações saem a 43,76: R$ 141 | 100 ações saem a 45,17: R$ 282 | R$ 423, ou 1,5 vez o risco
erro: Escolher a saída por uma operação só | Conte o conjunto de entradas
erro: Recuar o stop móvel num dia ruim | Ele só anda a favor da posição
erro: Aumentar a mão para poder fazer parcial | Com 1 contrato, saia inteiro
regra: Saída escrita antes e cumprida vale mais que a melhor saída no papel.
graf: saidas-placar
pergunta: A parcial sempre melhora o resultado? | Não. Ela troca ganho grande por frequência; o efeito depende de quantos movimentos continuam.

# setups-teste
ideia: Testar é contar com o futuro escondido, saber a margem de sorte e desconfiar da melhor de muitas regras.
ramo: Teste manual | Regra escrita antes | Um candle por vez | Todo sinal é registrado
ramo: Margem de sorte | 30 casos: 18 pontos | 100 casos: 10 pontos | 400 casos: 5 pontos
ramo: Achado falso | 56 regras sem sentido | Melhor: 68% no começo | Depois caiu nos dados novos
ramo: Defesas | Separar uma parte dos dados | Abrir essa parte uma vez só | Comparar com entradas ao acaso
ramo: Planilha | Entrada, stop e saída | Resultado em vezes o risco | Regra cumprida: sim ou não
ramo: Armadilhas | Ativos escolhidos depois | Preço sem ajuste | Stop e alvo no mesmo candle
numero: 68% | o dia 6 em 2024 e 2025, por pura busca
numero: 57% | o mesmo dia 6 em 2026
numero: 400 | casos para uma margem de 5 pontos
passo: Escreva sinal, entrada, stop, saída e prazo antes de olhar
passo: Avance o gráfico um candle por vez e registre tudo
passo: Calcule a margem de sorte pelo número de casos
passo: Teste a regra congelada em dados que não usou
exemplo: Margem de 40 operações | 24 ganhos: taxa de 0,60 | 0,60 × 0,40 ÷ 40 = 0,006 | Raiz 0,0775, vezes 2 | Cerca de 15 pontos para cada lado
erro: Testar vendo o gráfico inteiro | Use o modo de repetição ou cubra o futuro
erro: Ajustar até ficar bonito | Anote cada versão tentada
erro: Comemorar 70% em 20 casos | A margem passa de 20 pontos
regra: Quem testa muitas regras precisa provar a escolhida em dados que ainda não viu.
graf: teste-dias
pergunta: Por que uma regra sem sentido chegou a 68%? | Porque foi a melhor entre 56 tentativas. Escolher depois de ver premia a sorte.

# setups-rotina
ideia: A rotina põe o plano antes da pressa: preparo, checklist, registro e revisão com um sistema de uma página.
ramo: Três momentos | Antes: zonas e limites | Durante: esperar e checar | Depois: registrar e dar nota
ramo: Checklist | Zona marcada antes | Alvo paga 1 vez o risco | Perda cabe no limite
ramo: Ciclo a evitar | Procura um método | Usa sem testar | Sequência ruim e troca
ramo: Sistema em 1 página | Um sinal só para começar | Stop, saída e risco escritos | O que não faço
ramo: Caso GGBR4 | Sinal completo em 12/11 | Alvo pagava 0,4 vez | Resposta: não operar
ramo: Revisão | Semana: um erro para corrigir | Mês: números do sistema | Emoção em três campos
numero: 0,4 | vez o risco era o que o alvo pagava em GGBR4
numero: 7 perguntas | no checklist de entrada
numero: 50 | operações antes de julgar, no exemplo de combinação
passo: Atualize zonas, amplitude e calendário antes da abertura
passo: Passe o checklist inteiro; um não cancela a ordem
passo: Registre o que fez e o que recusou, com a imagem do gráfico
passo: Corrija um único ponto por semana
exemplo: Caso GGBR4 em 12/11/2026 | Entrada 24,97 e stop 23,76 | Risco 1,21, próxima faixa em 25,45 | Ganho 0,48, ou 0,4 vez o risco | Checklist diz não
erro: Apertar o stop para o checklist passar | É mudar o sistema no meio do jogo
erro: Trocar de método após uma semana ruim | Cumpra o número combinado de operações
erro: Dar nota pelo dinheiro | A nota é pelo cumprimento do plano
regra: O que não está escrito antes do pregão não se faz durante ele.
graf: caso-ggbr
pergunta: Se o preço chegou ao alvo, recusar foi erro? | Não. A decisão é julgada pela regra escrita e pelo que se sabia no momento.
