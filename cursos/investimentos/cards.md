# investimentos-juros
ideia: Juro composto cresce em curva; o ganho que vale é o que sobra depois do imposto e da inflação.
ramo: Simples e composto | Simples: rende só sobre o valor inicial | Composto: juro passa a render juro | Taxa e prazo sempre na mesma unidade
ramo: Converter taxas | Mensal = (1 + anual) elevado a 1/12, menos 1 | 14% ao ano são 1,0979% ao mês | Regra dos 72: anos para dobrar = 72 ÷ taxa
ramo: Ganho real | Divida (1 + taxa) por (1 + inflação) | Em 2021 o CDI perdeu 5,11% para a inflação | Em 2025 o ganho real do CDI foi de 9,66%
ramo: Imposto | Incide até sobre o que só repôs a inflação | Tire primeiro o imposto, depois a inflação | 2025: 14,33% brutos viram 7,25% reais
ramo: Aportes e dívida | Em 30 anos o juro passa de 60% do total | Nos primeiros anos o aporte pesa mais | Rotativo: juros limitados a 100% da dívida
ramo: Comparar propostas | Mesma data de resgate e líquido de imposto | Pergunte quando sai e quem paga | Média simples de retornos engana
numero: 12,68% | ao ano equivalem a 1% ao mês, e não 12%
numero: R$ 502.258 | 30 anos de R$ 500 por mês a 0,5% real ao mês
numero: 7,25% | ganho real líquido do CDI em 2025, com IR de 17,5%
passo: Converta as taxas para a mesma unidade do prazo antes de calcular
passo: Tire o imposto de renda do rendimento e só depois divida pela inflação
passo: Quite rotativo, cheque especial e parcelamento caro antes de investir
passo: Pergunte quando pode sair, quem paga e o que acontece se não pagar
exemplo: Loja: 12 de R$ 100 ou à vista com 8% de desconto | À vista: 1.200 × 0,92 = R$ 1.104 | Parcelas valem hoje R$ 1.132,65 com dinheiro a 0,9% ao mês | À vista sai R$ 28,65 mais barato, sem mexer na reserva
erro: Dividir a taxa anual por 12 | Use a raiz: (1 + anual) elevado a 1/12, menos 1
erro: Projetar 30 anos de aportes com taxa nominal | Use taxa real para o resultado sair em dinheiro de hoje
erro: Acreditar na média simples de retornos | Sobe 50% e cai 40%: a média diz +5%, mas R$ 1.000 viram R$ 900
regra: Compare sempre na mesma data, depois do imposto, dos custos e, para consumo futuro, depois da inflação.
graf: juros-simples-composto
pergunta: Um investimento cai 20% e depois sobe 25%. Quanto rendeu? | Zero: 0,80 × 1,25 = 1,00. A média simples diria +2,5%, mas o que vai para o bolso é o retorno composto.

# investimentos-renda-fixa
ideia: Na renda fixa o que é fixo é a regra de pagamento; o preço antes do vencimento sobe e cai todo dia.
ramo: Três formas de render | Prefixado: taxa conhecida na compra | Pós-fixado: acompanha o CDI ou a Selic | IPCA+: inflação mais uma taxa real fixa
ramo: Preço do título | Preço = valor futuro ÷ (1 + taxa) por ano | Taxa sobe, preço cai | Quanto maior o prazo, maior a queda
ramo: Marcação a mercado | Atualiza o preço pelo que se pagaria hoje | Quem vende antes realiza ganho ou perda | No vencimento vale o combinado, se pagarem
ramo: Duration | Prazo médio em que o dinheiro volta | Dividida por 1 + taxa: queda por ponto | Convexidade corrige saltos grandes
ramo: Prazo e objetivo | Emergência: pós-fixado com saída diária | Compra com data: vence até a data | Aposentadoria: IPCA+ de prazo longo
ramo: Reinvestir os cupons | Juro caiu: cupom é reaplicado pior | Sem cupom, o juro rende à taxa contratada | Resgate antecipado do emissor prejudica você
numero: R$ 674,97 | preço de R$ 1.000 em 3 anos a 14% ao ano
numero: 17% | queda do título de 20 anos a 7% se a taxa sobe 1 ponto
numero: 2,73 anos | duration de um título de 3 anos, cupom 10%, taxa 12%
passo: Descubra quem deve, quando vence, como rende e se dá para sair antes
passo: Case o vencimento do título com a data em que você vai gastar o dinheiro
passo: Calcule a duration e divida por 1 mais a taxa para estimar a queda por ponto
passo: Antes de comprar debênture, procure a cláusula de resgate antecipado
exemplo: Vender o prefixado um ano depois com a taxa menor | Paga R$ 1.000 em 2 anos a 13%: preço 1.000 ÷ 1,13² = 783,15 | Um ano depois a 11%: 1.000 ÷ 1,11 = 900,90 | Ganho de 15,04% no ano, mais que os 13% contratados
erro: Achar que renda fixa não pode cair | Só o valor no vencimento é combinado; antes dele o preço muda
erro: Guardar a reserva de emergência em título longo | Use pós-fixado de saída diária; o longo balança como ação
erro: Escolher pela taxa sem olhar o emissor | Taxa alta de devedor fraco é pagamento por risco
regra: Num título longo sem cupom, a queda por ponto de taxa fica perto do número de anos dividido por 1 mais a taxa.
graf: rf-preco-taxa
pergunta: Prefixado de 3 anos comprado a 14%: a taxa vai a 15% e você segura. Perde dinheiro? | Não no vencimento: recebe os R$ 1.000 e os 14% ao ano, se o emissor pagar. O preço hoje cai 2,59% e você deixa de ganhar os 15%.

# investimentos-tesouro
ideia: Tesouro Direto é emprestar ao governo federal: risco de calote mínimo, mas o preço oscila até o vencimento.
ramo: A família de títulos | Selic: reserva e prazo curto | Prefixado: taxa fixa, prazo definido | IPCA+: objetivo longo | Renda+ e Educa+: recebe em parcelas
ramo: Compra e resgate | Cada título tem dois preços | A diferença é um custo escondido | No IPCA+ 2050 chega a 2,70% de ida e volta
ramo: Quanto balança | IPCA+ 2029 cai perto de 2% por ponto | IPCA+ 2050 cai perto de 20% por ponto | Em 2050, alta de 0,33 ponto zera o ano real
ramo: Custos | Custódia da B3 de 0,20% ao ano | Tesouro Selic isento até R$ 10.000 | Confira taxa própria da corretora
ramo: Impostos | IR cai de 22,5% para 15% com o tempo | IOF só em resgate antes de 30 dias | Cupom semestral paga IR a cada vez
ramo: Escolher e sair | Comece pelo uso e pela data do dinheiro | Escada: vencimentos em anos diferentes | Venda em dia útil pelo preço do momento
numero: 13,75% | meta da taxa Selic ao ano em 22/12/2026
numero: 1,03% | custo de comprar e revender na hora o IPCA+ 2035
numero: 8,46% | taxa de empate em um ano do IPCA+ 2035, comprado a 7,42%
passo: Decida quando vai usar o dinheiro e o que não pode perder
passo: Escolha o título pela unidade do gasto: valor fixo ou poder de compra
passo: Confira o preço de compra e de resgate e a custódia antes de comprar
passo: Guarde o comprovante com a taxa contratada, que vale até o vencimento
exemplo: Imposto de um resgate depois de 400 dias | Aplicou R$ 10.000 e resgata R$ 11.400: rendimento de 1.400 | 400 dias caem na faixa de 17,5% de IR | Imposto: 1.400 × 0,175 = R$ 245 | Líquido de R$ 11.155, antes da custódia
erro: Escolher o título pelo maior número da tabela | Tipos diferentes medem coisas diferentes; escolha pelo uso
erro: Resgatar com menos de 30 dias sem precisar | O IOF começa em 96% do rendimento e só zera no 30º dia
erro: Vender no susto quando o saldo cai | A queda só vira perda se você vender; case o prazo antes
regra: Sem data para usar, fique no título que quase não oscila; com data marcada, escolha vencimento antes dela.
graf: td-queda
pergunta: Um IPCA+ 2050 serve para uma meta daqui a 3 anos? | Não como reserva: o preço cai perto de 20% se a taxa subir 1 ponto. Seria apostar na queda dos juros com data de saída marcada.

# investimentos-credito
ideia: No crédito privado o devedor é um banco ou empresa: identifique quem paga antes de olhar a taxa.
ramo: Quem deve | CDB, LCI e LCA: um banco | Debênture: uma empresa | CRI e CRA: carteira de recebíveis | Série subordinada perde primeiro
ramo: Isento ou tributado | LCI e CRI até 2026 seguem isentos | Emitidos de 2027 em diante pagam 5% | CDB segue a tabela de 22,5% a 15%
ramo: FGC | R$ 250 mil por CPF e conglomerado | Teto de R$ 1 milhão a cada quatro anos | Debênture, CRI e CRA ficam de fora | O limite conta o juro acumulado
ramo: Risco e spread | Rating é opinião e pode mudar tarde | Spread é o extra sobre o título público | Perda = chance de calote × o que não volta
ramo: Saída e preço | Pode haver resgate só no vencimento | Em crise o comprador some | Preço cai se a taxa ou o spread sobem
ramo: Antes de comprar | Anote devedor, prazo, taxa e saída | Limite por emissor e por setor | Saiba explicar de onde sai o pagamento
numero: R$ 250 mil | limite do FGC por CPF e conglomerado, com os juros
numero: 5% | imposto de LCI, LCA, CRI e CRA emitidos a partir de 2027
numero: 18,3% | chance de ao menos um calote no ano com 10 emissores de 2%
passo: Descubra quem paga, em que conglomerado e se há garantia do FGC
passo: Compare líquido com líquido no mesmo prazo, convertendo a LCI em CDB que empata
passo: Aplique menos que o limite, contando o juro até o vencimento
passo: Divida entre emissores e setores e escreva o motivo de cada compra
exemplo: Quanto de um CDB fica sem FGC em um ano | Aplicação de R$ 230.000 a 14% ao ano | Saldo: 230.000 × 1,14 = 262.200 | Excesso: 262.200 − 250.000 = 12.200 | R$ 12.200 descobertos; até R$ 219.298 o saldo fica coberto
erro: Comprar pela maior taxa porque tem FGC | Olhe a saúde do banco: o pagamento demora e a reserva trava
erro: Achar que CRI e CRA têm FGC | Não têm; veja a carteira, a série e as garantias da operação
erro: Deixar a LCI renovar sozinha em 2027 | A renovação é um título novo, que já paga 5% de imposto
regra: A taxa anunciada é o teto do ganho: desconte a chance de calote e exija um spread que cubra essa perda.
graf: cred-fgc
pergunta: Título promete 15% no ano, com 5% de chance de calote e 40% de recuperação. Qual o retorno esperado? | 11,55%: 0,95 × 1.150 + 0,05 × 460 = R$ 1.115,50 por R$ 1.000. A taxa anunciada é o máximo, não o esperado.

# investimentos-fiis
ideia: Fundo imobiliário é renda variável: o rendimento muda, a cota oscila e é preciso ver de onde vem o dinheiro.
ramo: Tipos de fundo | Tijolo: imóveis e aluguéis | Papel: juros e correção de CRI | Fundo de fundos: taxa em dobro | Dívida cara do fundo tira renda
ramo: Rendimento e P/VP | Soma de 12 meses ÷ preço atual | P/VP: preço ÷ valor patrimonial da cota | Abaixo de 1 não é desconto garantido
ramo: Vacância e contratos | Área vazia custa condomínio e IPTU | Veja o peso do maior inquilino | Contrato atípico: longo e com multa alta
ramo: Número mágico | Preço ÷ rendimento mensal por cota | Muda quando preço ou pagamento mudam | Use como marco, não como critério
ramo: Emissões e imposto | Emissão abaixo do patrimônio dilui | Rendimento isento sob certas condições | Lucro na venda paga 20%, sem isenção
ramo: Acompanhar | Leia o relatório uma vez por mês | Separe queda geral de problema do fundo | Escreva antes o que faz você vender
numero: 9,22% | rendimento de 12 meses do HGLG11 a R$ 147 em 22/12/2026
numero: 0,88 | P/VP do HGLG11: preço 147,00 ÷ patrimônio 166,91
numero: 126 cotas | número mágico do HGLG11, R$ 1,17 por cota no mês
passo: Veja de onde veio o rendimento dos últimos 12 meses e o que não se repete
passo: Simule o maior inquilino ou devedor parando de pagar
passo: Confira se negocia o bastante e quanto você já tem no mesmo setor e gestor
passo: Na emissão, só participe se o preço for menor que o da bolsa e o plano fizer sentido
exemplo: O que acontece se o maior inquilino sair | Fundo paga R$ 1,00 e um inquilino é 30% da receita | O espaço vazio ainda custa R$ 0,05 por cota | 1,00 − 0,30 − 0,05 = R$ 0,65 | O pagamento cai 35%, mais que a área que ficou vazia
erro: Escolher pelo rendimento do último mês | Pode ser venda de imóvel; use 12 meses e olhe a origem
erro: Comprar só porque o P/VP está baixo | O mercado pode temer calote ou o laudo pode estar atrasado
erro: Ter cinco fundos do mesmo setor | Isso não diversifica; espalhe por setor, gestor e imóvel
regra: Calcule o número mágico com a média de 12 meses e nunca escolha um fundo por ele.
graf: fii-rendimentos
pergunta: Emissão a R$ 98 com a cota a R$ 91 na bolsa. Vale exercer a preferência? | Não: a mesma cota sai mais barata na bolsa. Só participe se o preço compensar e o gestor mostrar onde o dinheiro vai render.

# investimentos-etfs
ideia: ETF compra um índice inteiro em uma cota; diversificar tira o risco de cada empresa, não o do mercado.
ramo: Como funciona | Fundo da bolsa que copia um índice | BOVA11 acompanha o Ibovespa | Pouco negócio deixa a compra mais cara
ramo: Diversificação | Reduz o risco de uma empresa só | Não tira o risco de juros e crise | De 10 a 30 ativos quase não muda nada
ramo: Concentração escondida | Bancos e exportadoras pesam no índice | Some ações e ETF antes de medir o peso | Correlação sobe justamente nas crises
ramo: Custos | Taxa de administração sai dentro da cota | Compra e venda pesa em prazo curto | Erro de aderência: distância do índice
ramo: BDR e exterior | BDR é recibo em reais de ativo de fora | Retorno soma a empresa e o dólar | Envio ao exterior paga IOF e câmbio
ramo: Imposto e limites | ETF de ações e BDR pagam 15% no ganho | Day trade paga 20% | Sem a isenção de R$ 20 mil das ações
numero: 26,1% | volatilidade do BOVA11 em 2026 até 21/12
numero: R$ 257 mil | R$ 100 mil, 10 anos a 10% brutos com taxa de 0,1%
numero: R$ 216 mil | a mesma conta com taxa de 2% ao ano
passo: Escolha primeiro o índice e abra os dez maiores pesos da carteira
passo: Compare taxa, volume, diferença entre compra e venda e erro de aderência
passo: Some a taxa anual e o custo de compra e venda pelo prazo que pretende ficar
passo: Use ordem limitada, sobretudo em fundo com pouco volume
exemplo: Ação americana cai 8% e o dólar sobe 10% | Empresa lá fora: 1 − 0,08 = 0,92 | Câmbio: 1 + 0,10 = 1,10 | 0,92 × 1,10 = 1,012 | O BDR sobe 1,2% em reais, apesar da queda da empresa
erro: Contar quantidade de ativos em vez de causas | Cinco bancos são quase um ativo só; junte causas diferentes
erro: Escolher só pela menor taxa para ficar pouco tempo | Some a diferença de compra e venda: em prazo curto ela pesa mais
erro: Segurar ETF alavancado como investimento | Ele multiplica o dia, não o período, e perde no vai e volta
regra: Entre ETFs do mesmo índice, o custo total no seu prazo e a liquidez decidem, não o nome do fundo.
graf: etf-vol
pergunta: Fundo A: taxa 0,20% e 0,60% de compra e venda. B: 0,40% e 0,10%. Qual sai mais barato em 2 anos? | O B: custa 0,80 + 0,10 = 0,90% contra 0,40 + 0,60 = 1,00% do A. O prazo diz se pesa mais a taxa ou o custo de negociar.

# intermercados-juros
ideia: O juro traz o futuro para hoje: quando ele sobe, o mesmo dinheiro esperado passa a valer menos.
ramo: Por que mexe em tudo | Valor = fluxo ÷ (taxa − crescimento) | Lucro distante sente mais o juro alto | Banco e seguradora podem até ganhar
ramo: Curva de juros | Curta segue o banco central | Longa reflete inflação e contas públicas | Invertida: mercado espera cortes
ramo: Nominal e real | Prefixado contra IPCA+ dá a inflação implícita | 14,01% contra 7,47% dá 6,09% ao ano | Implícita inclui prêmio, não é previsão
ramo: Juro dos Estados Unidos | Título de 10 anos é referência do mundo | Quando sobe, tende a fortalecer o dólar | Fed entre 4,00% e 4,25% em dez/2026
ramo: Surpresa e calendário | Preço reage ao que não era esperado | Copom a cada 45 dias, Fed 8 vezes ao ano | Na hora do dado o livro esvazia
ramo: Quem sente mais | Título longo cai forte | FII, varejo e construção tendem a cair | Pós-fixado rende mais
numero: 14,01% | prefixado de cerca de 5 anos em dezembro de 2026
numero: 4,98% | título americano de 10 anos em 18/12/2026
numero: 28,6% | alta do valor quando a taxa vai de 14% a 12% (g de 5%)
passo: Veja se os juros DI curto e longo subiram ou caíram desde ontem
passo: Olhe o juro americano de 10 anos e a direção dele
passo: Anote o dado do dia, o horário em Brasília e o que o mercado espera
passo: Se o índice não acompanha o juro, reduza a mão e espere o gatilho do seu método
exemplo: Cota de fundo quando o investidor exige mais | Aluguel de R$ 1,00 por mês com exigência de 0,9%: 111,11 | Exigência sobe para 1,1%: 1,00 ÷ 0,011 = 90,91 | A cota cai 18,2% com o mesmo aluguel
erro: Comprar bolsa porque o juro caiu hoje | Parte já estava no preço; o que move é a surpresa
erro: Tratar a curva como previsão certa | Ela mistura expectativa com prêmio de prazo e erra muito
erro: Usar relação de anos num trade de minutos | Juro é contexto; o gatilho e o stop são do seu método
regra: Antes do pregão, saiba o que o mercado já espera: o preço se move pela surpresa, não pela notícia.
graf: juro-curva-br
pergunta: O Copom cortou como se esperava e o índice caiu. Há contradição? | Não. O corte esperado já estava no preço. O preço reage à surpresa e a outras forças, como lucro, câmbio e fluxo.

# intermercados-dolar
ideia: Compare o dólar no mundo com o dólar contra o real para saber se o movimento é global ou do Brasil.
ramo: Global ou local | DXY mede o dólar contra moedas ricas | Euro pesa 57,6% e o real não entra | DXY cai e dólar sobe aqui: risco local
ramo: O que puxa o real | Diferença de juros atrai capital | Preço de soja, petróleo e minério | Medo global leva dinheiro ao dólar | Contas públicas e inflação pesam
ramo: Dólar futuro | Futuro embute a diferença de juros | Não é previsão de alta do dólar | Comprado perde a diferença se ele parar
ramo: Câmbio no investimento | Multiplique o ativo pelo câmbio | Exportadora tende a ganhar com dólar alto | Endividada em dólar sofre
ramo: Minicontrato WDO | 1 ponto vale R$ 10 por contrato | Um contrato representa US$ 10.000 | Risco = pontos do stop × 10 × contratos
ramo: Proteção | Gasto em dólar: junte aos poucos | Contrato pede margem e ajuste diário | Proteger não é apostar
numero: R$ 5,6759 | PTAX, a média do Banco Central, em 21/12/2026
numero: R$ 56.759 | exposição aproximada de um minicontrato de dólar
numero: 9,13% | alta do dólar para empatar com o CDI em um ano
passo: Antes do pregão, compare DXY, juro americano, emergentes e matérias-primas
passo: Veja se índice e dólar andam em sentidos opostos, como costumam
passo: Calcule o risco do WDO pelo stop e pelo valor cheio do contrato, não pela margem
passo: Entre apenas no seu gatilho e use o contexto para decidir o tamanho
exemplo: Compra de 3 minicontratos de dólar | Risco: stop de 7 pontos × R$ 10 × 3 = R$ 210 | Alvo: 14 pontos × R$ 10 × 3 = R$ 420 | Arrisca R$ 210 para buscar 2 vezes o risco, antes dos custos
erro: Ler o DXY como se fosse o real | O real não está na cesta; compare o DXY com o USDBRL
erro: Achar que o dólar futuro prevê a alta | Ele carrega a diferença de juros entre reais e dólares
erro: Operar WDO olhando só a margem | O risco é sobre US$ 10.000 por contrato; 1% move R$ 568
regra: Retorno em reais = (1 + retorno em dólar) × (1 + variação do câmbio) − 1; os dois se multiplicam.
graf: dolar-composicao
pergunta: O ativo sobe 12% em dólar e o câmbio cai 10%. Quanto rende em reais? | 0,8%: 1,12 × 0,90 − 1. O câmbio pode levar quase todo o ganho, por isso precisa entrar na conta de quem investe fora.

# intermercados-commodities
ideia: A matéria-prima é só a receita: custo, dólar e dívida decidem quanto disso vira lucro e preço da ação.
ramo: Ligação com a B3 | PETR4 segue o petróleo Brent | VALE3 depende do minério e da China | GGBR4 depende do aço e dos insumos
ramo: Ciclo de preços | Preço alto atrai investimento demorado | A produção chega junta e o preço cai | Guerra, clima e cartel causam choques
ramo: Ação não é a matéria | Custo alto amplia o efeito no lucro | Câmbio protege mais a receita que o lucro | PETR4 subiu 34,9% e VALE3 caiu 22,5%
ramo: Curva de futuros | Contango: contrato distante custa mais | Backwardation: o próximo custa mais | Em contango, o comprado perde com o tempo
ramo: Sazonalidade | Dez anos são só dez casos por mês | Média se contamina com anos extremos | Não monte trade só com isso
ramo: Balanço e ciclo | Lucro divulgado reflete preços antigos | No pico do lucro a ação parece barata | Use o lucro médio de vários anos
numero: US$ 88,40 | barril Brent em 22/12/2026, alta de 45,28% no ano
numero: 25% | alta da margem quando o preço sobe 10% (custo 60)
numero: 7 de 10 | dezembros de alta do Brent, de 2016 a 2025
passo: Anote o que a empresa vende, em que moeda e qual o maior custo dela
passo: Veja o preço da matéria-prima na bolsa de referência contra a média de um ano
passo: Calcule a margem depois do câmbio, e não só a receita
passo: Use isso como contexto e marque entrada e stop no gráfico da própria ação
exemplo: Minério cai e dólar sobe, com custo em reais | US$ 100 a 5,00 com custo de R$ 300: margem de R$ 200 | Produto cai 12% e dólar sobe 8%: receita de R$ 475,20 | Margem vira R$ 175,20 | A receita cai 5% e a margem cai 12,4%
erro: Comprar a ação porque a matéria-prima subiu no dia | O gap costuma já pagar a notícia; espere o seu gatilho
erro: Achar barata a cíclica no pico do lucro | Use o lucro médio do ciclo: 5 vezes pode ser 12,5 vezes
erro: Ter salário e carteira no mesmo setor | Uma crise corta os dois; limite o setor do seu emprego
regra: Sazonalidade com dez casos é pista, não regra: entre doze meses, algum parece especial por puro acaso.
graf: com-brent-petr
pergunta: Preço de venda 500 e custo 400: o preço cai 8%. Quanto cai a margem? | 40%: a margem vai de 100 para 60. Com custo alto, uma queda pequena no preço vira uma queda grande no lucro.

# intermercados-adrs
ideia: ADR e EWZ negociam o Brasil em dólar e ajudam a esperar o gap, mas não protegem a posição dormida.
ramo: ADR | Recibo em dólar nos Estados Unidos | PBR.A representa 2 ações PETR4 | ADR de balcão pode ter preço velho
ramo: Paridade | ADR × câmbio ÷ ações = preço na B3 | Vale quando os horários batem | Provento e câmbio causam diferença
ramo: EWZ | ETF de ações brasileiras em dólar | Soma a bolsa e o câmbio | Carteira não é igual ao Ibovespa
ramo: Relógio em dezembro | Ações na B3: 10h às 17h55 | Nova York: 11h30 às 18h de Brasília | Dado americano sai por volta das 10h30
ramo: Gap | Abertura longe do fechamento de ontem | O stop não sai no preço marcado | Proteja-se com posição menor ou zerado
ramo: Pré-mercado | Fechamento de Nova York e da Ásia | ADRs convertidos, dólar e calendário | Escreva o que confirma e o que invalida
numero: 16,2% | gap de queda do BOVA11 na abertura de 26/10/2026
numero: 30 de 74 | gaps acima de 1% em que o dia continuou (2024 a 2026)
numero: 11h30 | abertura de Nova York no horário de Brasília em dezembro
passo: Converta o ADR pela paridade com o dólar do mesmo momento
passo: Escreva onde o preço deve abrir e o que invalida o cenário
passo: Calcule quantas ações levar para a noite: perda aceita ÷ (preço × gap ruim)
passo: Com gap grande, opere menos contratos porque o stop fica mais longe
exemplo: Quantas cotas dormir posicionado | Perda aceita na noite de R$ 500 | Gap ruim de 16,2% sobre R$ 201,69 = R$ 32,67 por cota | 500 ÷ 32,67 = 15 cotas | 15 cotas no máximo, e não 100
erro: Confiar no stop durante a noite | Em 26/10, o stop em R$ 200 só teria saída perto de R$ 169
erro: Operar como se todo gap fechasse | Em 74 gaps o dia seguiu em 30: amostra pequena, nada garantido
erro: Ler o EWZ como o índice em reais | Ele tem o câmbio dentro; olhe o dólar para separar os dois
regra: Contra gap só funciona o tamanho da posição que você leva para o dia seguinte, ou não levar nenhuma.
graf: adr-gap-bova
pergunta: PBR.A a US$ 15 e dólar a 5,60. A PETR4 fechou a R$ 41. Que gap a paridade sugere? | Alta de 2,44%: 15 × 5,60 ÷ 2 = R$ 42. É só uma pista para a abertura, porque câmbio, horário e notícia podem mudar.

# investimentos-rebalancear
ideia: A divisão entre renda fixa e risco define a queda que você vive; rebalancear a traz de volta ao alvo.
ramo: Antes da porcentagem | Quando vou precisar do dinheiro? | Minha renda é estável? | Quanto em reais aguento ver cair?
ramo: Quanto em risco | Queda aceita ÷ queda possível da parte | 12% aceitos e 40% possíveis: até 30% | Capital de day trade fica separado
ramo: Como rebalancear | Alvo = patrimônio × peso | Ordem = valor alvo − valor atual | Vende o que subiu e compra o que caiu
ramo: Quando mexer | Calendário: uma vez por ano | Faixa: desvio acima de 5 pontos | Aporte: dinheiro novo na classe atrasada
ramo: Custo e imposto | Use aportes antes de vender | Venda primeiro prejuízo ou isento | ETF não tem a isenção de R$ 20 mil
ramo: Sua regra escrita | Alvo, desvio e data de revisão | Plano pronto para queda de 25% | Alvo muda com a vida, não com manchete
numero: 66,7% | alta necessária para empatar depois de cair 40%
numero: R$ 137.071 | 50/50 com ajuste anual, R$ 100 mil de 2024 a 12/2026
numero: R$ 136.063 | a mesma carteira sem nenhum ajuste no período
passo: Escolha a queda máxima que aceita em reais e tire dela o peso em risco
passo: Escreva o alvo de cada classe, o limite de desvio e a data da revisão
passo: Na revisão, calcule a diferença entre o valor alvo e o atual de cada classe
passo: Cubra a diferença com aportes e só venda se ainda faltar
exemplo: Voltar ao alvo só com o aporte do mês | Alvo 60% fixa, 25% ações, 15% FII; há 66, 30 e 24 mil | Com aporte de R$ 6.000 o total vai a 126 mil | O FII está acima e não recebe; a renda fixa vai a 72 mil | Nada é vendido e a renda fixa fica em 57,1%
erro: Escolher a alocação no auge do otimismo | Ela é testada na queda; pense em quanto perderia em reais
erro: Ajustar a carteira toda semana | Gera custo e imposto; uma vez por ano costuma bastar
erro: Esperar que rebalancear sempre renda mais | Serve para controlar o risco; em alta longa pode render menos
regra: Direcione aportes para a classe atrasada antes de vender, e não mude o alvo no meio do susto.
graf: reb-simulacao
pergunta: Prazo longo faz o risco da bolsa sumir? | Não. A média anual fica mais previsível, mas o valor final fica mais incerto. Prazo dá tempo de ajustar aporte e trabalho.

# investimentos-plano
ideia: Primeiro a sobra, a dívida cara e a reserva; depois cada objetivo ganha valor, data e aporte.
ramo: Retrato de partida | Entra, sai, deve e já tem | Use três meses de extrato | Planeje com a renda fixa, não a variável
ramo: Reserva | Emprego estável: 3 a 6 meses | Família depende da renda: 6 a 9 | Autônomo: 12 meses ou mais | Saída rápida e preço quase parado
ramo: Objetivos | Cada um com valor, data e aporte | Até 2 anos: pós ou prefixado curto | Acima de 5 anos: IPCA+ e renda variável
ramo: Carteira em andares | Folga de um mês e fim da dívida cara | Reserva, depois metas com data | Longo prazo começa simples
ramo: Trader e investidor | Capital de operar tem limite de perda | Nunca repor com a reserva | Decida antes o destino do lucro
ramo: Revisão anual | Refaça sobra, reserva e datas | Rebalanceie e confira taxas e impostos | Separe rendimento de aporte
numero: R$ 650,91 | por mês para R$ 100 mil em 10 anos a 0,4% real
numero: R$ 248,96 | por mês para a mesma meta em 20 anos
numero: R$ 74 mil | diferença em 5 anos só pela ordem dos retornos
passo: Some três meses de extrato e descubra quanto sobra por mês
passo: Quite a dívida cara e complete a reserva antes de correr risco
passo: Dê valor e data a cada objetivo e calcule o aporte com taxa real
passo: Programe o aporte para o dia do pagamento e revise uma vez por ano
exemplo: Reserva de quem tem família para sustentar | Gastos essenciais de R$ 2.800 e meta de 8 meses | Meta: 2.800 × 8 = 22.400 | Já tem 10.000: faltam 12.400 | R$ 800 por mês completam em 16 meses, sem juros
erro: Contar o aporte como se fosse rendimento | Desconte os aportes antes de calcular quanto a carteira rendeu
erro: Contar com retorno maior para fechar a conta | Adie a data, reduza a meta ou aumente a renda
erro: Misturar capital de trade e reserva | Uma semana ruim vira problema em casa; separe e ponha limite
regra: Se a soma dos aportes passa da sobra, mude data, meta ou renda, e nunca a taxa esperada.
graf: plano-aportes
pergunta: Começou com R$ 20 mil, aportou R$ 12 mil e terminou com R$ 35.500. Quanto rendeu? | Cerca de 13,46%: ganho de 3.500 sobre 20.000 + 6.000 (metade dos aportes). O resto da alta foi depósito seu.
