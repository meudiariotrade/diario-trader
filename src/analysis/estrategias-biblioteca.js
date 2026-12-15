/* Etapa 2 (v1083) — Biblioteca de Estratégias integrada ao Scanner, Cérebro IA e Central de Aprendizado. */
(function(root){
'use strict';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const CATALOGO=[
 {
  id:'fibo',nome:'Fibonaccing · Filé Mignon + 4-Barras',autor:'Metodologia Estrutural de Fibonacci (RMC / CISD)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade / Posicional',diagrama:'pullback',
  resumo:'Busca retomadas da tendência primária após correção saudável até zonas de retração de Fibonacci (38,2%–61,8%) com confluência estrutural e confirmação por candle fechado.',
  identificacao:['Onda de impulso válida (A→B) respeitando a Teoria de Dow sem perder a origem A.','Correção (C) estacionando em zona de retração com cluster ou polaridade.','Ausência de exaustão imediata (preço não esticado além de 2,5 ATR da SMA20).'],
  entrada:['Confirmação de virada estrutural (4-Barras / RMC / CISD) em candle fechado.','OBV acompanhando a retomada ou rompendo pivô local.','Timeframe superior alinhado com a direção da operação.'],
  gestao:['Stop técnico abaixo do fundo C / defesa de Fibonacci + folga de ATR.','Alvos projetados a partir de C sobre a amplitude A–B: 61,8%, 100%, 127,2% e 161,8%.','Invalidação imediata caso o preço perca a origem A da onda de impulso.'],
  erros:['Traçar Fibonacci sobre ruído lateral ou perna já invalidada pela perda de A.','Antecipar entrada antes do fechamento do candle de confirmação.','Ignorar distância até resistências/suportes maiores no semanal.'],
  favoravel:['Tendências direcionais claras com pullbacks ordenados e volume decrescente na correção.'],
  desfavoravel:['Mercados laterais estreitos, dias de notícia binária ou pós-exaustão de 161,8%.']
 },
 {
  id:'pisani',nome:'Pisani · Breakout + OBV Rompido',autor:'Igor Pisani (Fluxo de OBV e Rompimento)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade',diagrama:'breakout',
  resumo:'Combina rompimento de pivô de preço em tendência alinhada com confirmação prévia ou simultânea do OBV (On-Balance Volume) e volume acima da média.',
  identificacao:['Preço acima da SMA20 e SMA200 (compra) ou abaixo (venda).','Pullback prévio à média com secagem de volume antes da retomada.','OBV rompendo máxima/mínima de 25 períodos (macro) ou pivô local com EMA 9×21 alinhada.'],
  entrada:['Fechamento do candle rompendo a máxima (ou mínima) do pivô recente.','Volume relativo superior a 1,0x (idealmente ≥ 1,5x no Power Breakout).','Risco/retorno líquido mínimo ≥ 1,5 até o alvo estrutural.'],
  gestao:['Stop técnico abaixo da SMA20 ou fundo do pivô recente.','Parcial no Alvo 1 (111%–127,2%) e condução do restante pela média ou 161,8%.','Invalidação se o preço devolver o rompimento fechando dentro da congestão com volume.'],
  erros:['Entrar em rompimento com OBV divergente (sem confirmação de fluxo).','Perseguir rompimentos esticados (> 2,5 ATR da SMA20).','Ignorar liquidez mínima do ativo.'],
  favoravel:['Mercados em expansão de amplitude com liderança setorial e fluxo comprador/vendedor consistente.'],
  desfavoravel:['Consolidações sem direção e sessões com volume abaixo da média.']
 },
 {
  id:'minervini',nome:'Minervini · Template 8/8 + VCP',autor:'Mark Minervini (Metodologia SEPA)',
  mercado:'Ações BR e EUA',horizonte:'Swing / Position Trade',diagrama:'vcp',
  resumo:'Seleciona líderes de mercado em Estágio 2 de tendência (Trend Template 8/8) que formam contrações sucessivas de volatilidade e volume (VCP) antes do ponto de pivô.',
  identificacao:['Preço acima da SMA50, SMA150 e SMA200, com SMA150 > SMA200 e SMA200 ascendente.','Preço pelo menos 30% acima da mínima de 52 semanas e próximo da máxima de 52 semanas.','Força Relativa (RS Rating) elevada e contração progressiva de amplitude e volume (VCP).'],
  entrada:['Rompimento da linha de pivô da última contração com expansão clara de volume.','Confirmação em candle fechado sem afastamento excessivo do ponto de ruptura.'],
  gestao:['Stop apertado abaixo da mínima da última contração (risco controlado).','Realização parcial em extensões de lucro e proteção de capital assim que evoluir.','Invalidação se perder o fundo da última contração ou falhar em manter volume pós-rompimento.'],
  erros:['Aplicar VCP em ativos em Estágio 4 (abaixo da SMA200).','Usar RS sem universo comparável ou sem benchmark real.','Manter posição quando o rompimento falha imediatamente (squat sem recuperação).'],
  favoravel:['Mercados em tendência de alta ampla com líderes de lucro e força relativa destacada.'],
  desfavoravel:['Bear markets severos ou fases de alta volatilidade generalizada (mercado em correção).']
 },
 {
  id:'dupla',nome:'Dupla Confluência · Fundamentalista + Técnico',autor:'Integração Quantitativa (Qualidade/Valuation + Timing)',
  mercado:'Ações BR e EUA',horizonte:'Posicional / Médio Prazo',diagrama:'pullback',
  resumo:'Une empresas aprovadas em qualidade empresarial, geração de caixa e margem de segurança fundamentalista com sinal técnico confirmado por estrutura e fluxo.',
  identificacao:['Nota fundamentalista ≥ 62 (de 100), ROE ≥ 10% e preço justo pelo menos 10% acima do preço (mesma regra em Técnico e Teses & Quant).','Ausência de alertas críticos de deterioração de lucro ou alavancagem excessiva.','Setup técnico elegível em tendência favorável ou saída de acumulação.'],
  entrada:['Confirmação do gatilho técnico em candle fechado (rompimento ou retomada estrutural).','Revisão prévia dos riscos materiais e contrapontos (Munger Crítico).'],
  gestao:['Stop técnico respeitando a estrutura do gráfico (ou stop fundamentalista por tese).','Alvos combinando projeção técnica e convergência ao valor justo estimado.','Invalidação por perda estrutural no gráfico ou deterioração trimestral dos fundamentos.'],
  erros:['Comprar empresa barata em tendência forte de baixa sem gatilho técnico (value trap).','Ignorar qualidade do lucro (FCO/Lucro) confiando apenas em múltiplos baixos.'],
  favoravel:['Ciclos de retomada econômica e pós-correções onde boas empresas descontam temporariamente.'],
  desfavoravel:['Empresas com balanços desatualizados ou deterioração operacional em curso.']
 },
 {
  id:'afastamento',nome:'Pisani · Afastamento SMA20',autor:'Igor Pisani (Efeito Elástico / Distância da Média)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Curto Prazo / Gestão de Risco',diagrama:'exhaustion',
  resumo:'Monitora ativos esticados além de 2,5 ATR em relação à SMA20, sinalizando risco elevado para novas entradas na ponta esticada e atenção a realizações ou retorno à média.',
  identificacao:['Distância absoluta entre preço e SMA20 igual ou superior a 2,5× ATR(14).','Movimento acelerado com múltiplas barras consecutivas na mesma direção.'],
  entrada:['Não serve para perseguir o movimento esticado; atua como filtro de cautela ou gatilho condicional de realização/reversão apenas após candle de rejeição fechado.'],
  gestao:['Para posições abertas: ajustar stop móvel (trailing) ou realizar parcial.','Para contra-tendência: stop estrito além do extremo do candle de exaustão e alvo na SMA20.','Invalidação se o ativo consolidar lateralmente sem devolver preço (correção no tempo).'],
  erros:['Vender contra tendência forte sem sinal de exaustão confirmado em candle fechado.','Confundir afastamento por gap de resultado com topo definitivo.'],
  favoravel:['Clímax de alta/baixa com volume climático em regiões de resistência/suporte semanal.'],
  desfavoravel:['Tendências parabólicas em ativos de baixa liquidez ou pós-fato relevante estrutural.']
 },
 {
  id:'squeeze',nome:'Bollinger · Squeeze',autor:'John Bollinger (Bandas de Bollinger)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade',diagrama:'squeeze',
  resumo:'Identifica compressão extrema de volatilidade (estreitamento das Bandas de Bollinger / Keltner) que historicamente precede expansões direcionais relevantes.',
  identificacao:['Largura das Bandas de Bollinger em mínima relativa recente (Squeeze ativo).','Consolidação de preços com redução de amplitude diária.'],
  entrada:['Rompimento da banda superior ou inferior em candle fechado com volume relativo ≥ 1,5x.','Alinhamento com OBV e tendência do timeframe superior para evitar head-fake.'],
  gestao:['Stop do lado oposto da congestão ou abaixo da banda média (SMA20).','Alvos por projeção de amplitude ou condução até fechamento contrário à banda média.','Invalidação em caso de falso rompimento (head-fake) com fechamento de volta ao centro.'],
  erros:['Entrar antes da expansão direcional, adivinhando para qual lado o squeeze vai romper.','Ignorar o fenômeno clássico de head-fake (falso rompimento inicial antes do movimento real).'],
  favoravel:['Após consolidações limpas em ativos líquidos com catalisador técnico alinhado.'],
  desfavoravel:['Períodos de liquidez muito baixa (feriados) com falsos estreitamentos.']
 },
 {
  id:'protecao',nome:'Proteção de Carteira · Exaustão',autor:'Gestão de Risco & Preservação de Capital',
  mercado:'Ativos em Carteira (BR, EUA e Cripto)',horizonte:'Gestão de Posição',diagrama:'exhaustion',
  resumo:'Monitora exclusivamente ativos que o usuário já possui em carteira quando atingem regiões de exaustão de Fibonacci ou estruturas maduras de Elliott.',
  identificacao:['Ativo presente na carteira do usuário.','Preço alcançando zona de exaustão (extensões 161,8%+) ou onda terminal estrutural.'],
  entrada:['Não gera nova compra; dispara revisão de proteção (realização parcial, aperto de stop ou estrutura de hedge definido).'],
  gestao:['Redução escalonada de exposição em resistências maiores.','Elevação do stop de proteção para abaixo do último fundo ascendente relevante.','Invalidação do alerta caso o ativo consolide sem perder suporte e renove estrutura.'],
  erros:['Zerar toda a posição vencedora de longo prazo sem critério estrutural.','Ignorar sinais de exaustão e devolver todo o lucro acumulado em correções bruscas.'],
  favoravel:['Fases finais de ralis esticados onde proteger ganho melhora assimetria da carteira.'],
  desfavoravel:['Confundir volatilidade normal de início de tendência com exaustão terminal.']
 },
 {
  id:'oneil',nome:'O\'Neil · CAN SLIM + Cup & Handle / Flat Base',autor:'William J. O\'Neil (How to Make Money in Stocks)',
  mercado:'Ações EUA e BR',horizonte:'Position / Swing Trade',diagrama:'vcp',
  resumo:'Combina fundamentos de crescimento de lucros e liderança relativa (CAN SLIM) com bases clássicas de consolidação (Cup & Handle e Flat Base) antes do rompimento.',
  identificacao:['Tendência prévia de alta seguida por base construtiva (correção controlada sem quebrar estrutura).','Formação de alça (handle) com volume seco ou base plana (Flat Base) estreita.','Crescimento de lucro (quando disponível no snapshot) e RS forte.'],
  entrada:['Rompimento do ponto de pivô da base/handle em candle fechado com volume acima da média (+40% ou RVOL > 1,4x).'],
  gestao:['Stop disciplinado abaixo do pivô (regra clássica de preservação de capital, ~7%–8% ou técnico).','Condução em tendência enquanto respeita médias de 50 dias e volume institucional.','Invalidação se o rompimento perder o fundo do handle com volume vendedor.'],
  erros:['Comprar muito acima do ponto de pivô (chase além de 5%).','Operar bases profundas e irregulares em mercados em distribuição.'],
  favoravel:['Início e meio de bull markets com participação institucional visível.'],
  desfavoravel:['Mercados em correção geral (M do CAN SLIM desfavorável).']
 },
 {
  id:'pocket',nome:'Pocket Pivot (Entrada Antecipada)',autor:'Gil Morales & Chris Kacher (Trade Like an O\'Neil Disciple)',
  mercado:'Ações EUA e BR',horizonte:'Swing / Position Trade',diagrama:'breakout',
  resumo:'Sinal de entrada antecipada dentro de uma base construtiva, quando um candle de alta apresenta volume superior ao maior volume de queda dos últimos 10 pregões.',
  identificacao:['Ativo em tendência de alta ou base construtiva próxima à SMA10 / SMA50.','Candle de fechamento positivo com volume maior que o maior volume de candle negativo nos 10 dias anteriores.','Ausência de afastamento excessivo das médias principais.'],
  entrada:['Confirmação no fechamento do candle de Pocket Pivot em região de suporte/média.'],
  gestao:['Stop curto abaixo da mínima do candle ou da SMA10/SMA50 que sustenta a base.','Permite posição antecipada antes do rompimento clássico, com risco inicial menor.','Invalidação se fechar abaixo da média de suporte com volume superior.'],
  erros:['Operar Pocket Pivot em ativos em tendência de baixa (abaixo da SMA200).','Comprar Pocket Pivots esticados longe da SMA10/SMA50.'],
  favoravel:['Bases construtivas de líderes de mercado em ambiente construtivo.'],
  desfavoravel:['Mercados voláteis com gaps frequentes e sem suporte de médias.']
 },
 {
  id:'stormer',nome:'Stormer · Setup 9.1 / 9.2 / 9.3 & PFR',autor:'Alexandre Wolwacz (Stormer) / Larry Williams',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade',diagrama:'pullback',
  resumo:'Modelos objetivos de entrada em retomada de tendência usando a inclinação da EMA9 (9.1, 9.2, 9.3) e Preço de Fechamento de Reversão (PFR) em regiões de suporte/resistência.',
  identificacao:['9.1: EMA9 vira para cima/baixo após movimento contrário.','9.2/9.3: correção de 1 a 3 candles contra a EMA9 ascendente/descendente sem virar a média.','PFR: candle faz nova mínima (na compra) e fecha acima do fechamento anterior.'],
  entrada:['Superação da máxima do candle sinal (na compra) ou perda da mínima (na venda) após fechamento confirmado.'],
  gestao:['Stop técnico na mínima/máxima do candle sinal ou fundo imediato.','Alvos por projeção de amplitude do risco (1,5 a 2,5 vezes o risco) ou resistência anterior.','Invalidação se o gatilho não for acionado e a EMA9 perder inclinação.'],
  erros:['Operar 9.1 em mercado estritamente lateral (gera múltiplas violinadas).','Ignorar o contexto do gráfico diário/semanal ao operar sinais curtos.'],
  favoravel:['Tendências limpas e direcionais com correções curtas até a EMA9.'],
  desfavoravel:['Congestões estreitas onde a EMA9 cruza horizontalmente o preço.']
 },
 {
  id:'stormer-trap',nome:'Stormer · Trap / Armadilha de Rompimento',autor:'Alexandre Wolwacz (Stormer — Price Action)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade / Curto Prazo',diagrama:'trap',
  resumo:'Explora falsos rompimentos de máximas ou mínimas relevantes onde participantes ficam presos na ponta errada e alimentam o movimento contrário ao estopar.',
  identificacao:['Candle rompe suporte ou resistência relevante no intraday, mas fecha rejeitando o nível (voltando para dentro da faixa).','Aumento de volume na rejeição ou divergência de momentum.'],
  entrada:['Acionamento na direção oposta ao falso rompimento, após fechamento do candle de armadilha.'],
  gestao:['Stop imediatamente além da sombra/extremo do falso rompimento.','Alvo inicial no centro ou extremo oposto da congestão.','Invalidação se o preço voltar e fechar além do extremo da armadilha.'],
  erros:['Entrar antes do fechamento do candle (o rompimento pode continuar real).','Operar contra tendências muito fortes sem nível estrutural claro.'],
  favoravel:['Regiões de suporte/resistência bem definidas e congestões amplas.'],
  desfavoravel:['Rompimentos com volume institucional consistente e catalisador macro forte.']
 },
 {
  id:'lemos',nome:'Lemos · Cruzamento EMA 9 × 21 + Padrão 1-2-3',autor:'Flávio Lemos (Análise Técnica Clássica)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade',diagrama:'breakout',
  resumo:'Une o alinhamento de médias exponenciais curtas (EMA9 × EMA21) ao padrão clássico de reversão/continuidade 1-2-3 (fundo mais alto e rompimento do ponto 2).',
  identificacao:['EMA9 cruzando ou alinhada acima da EMA21 (compra) ou abaixo (venda).','Formação de pivô 1-2-3 claro após correção ou mudança de direção.'],
  entrada:['Rompimento do ponto 2 em candle fechado com volume compatível.'],
  gestao:['Stop técnico abaixo do ponto 3 (fundo mais alto) na compra ou acima na venda.','Alvos projetados pela amplitude 1–2 a partir do ponto 3 (100% e 161,8%).','Invalidação se perder o ponto 3 antes de confirmar o rompimento.'],
  erros:['Operar cruzamentos de médias em mercados sem tendência (serra-serra).','Desconsiderar médias longas (SMA200) atuando como barreira imediata.'],
  favoravel:['Início de novas pernas de tendência após consolidação ou reversão estrutural.'],
  desfavoravel:['Laterais apertados com cruzamentos repetidos das EMAs.']
 },
 {
  id:'pring',nome:'Pring · KST + Virada de Momentum',autor:'Martin J. Pring (Technical Analysis Explained)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing / Position Trade',diagrama:'pullback',
  resumo:'Utiliza o oscilador Know Sure Thing (KST), que pondera quatro taxas de variação suavizadas, para identificar viradas consistentes de momentum alinhadas à tendência.',
  identificacao:['KST cruzando sua linha de sinal na direção da tendência principal ou saindo de extremo.','Confirmação de estrutura de preços (rompimento de linha de tendência ou média móvel).'],
  entrada:['Fechamento do candle confirmando a virada do preço em conjunto com o cruzamento do KST.'],
  gestao:['Stop técnico abaixo do último fundo estrutural relevante.','Condução enquanto o KST mantém inclinação favorável e sem divergência negativa.','Invalidação caso o KST reverta o cruzamento junto com perda de suporte.'],
  erros:['Operar cruzamento isolado do oscilador sem confirmação na ação do preço.','Ignorar a direção da tendência primária (semanal).'],
  favoravel:['Ciclos intermediários bem definidos em ativos líquidos e índices.'],
  desfavoravel:['Movimentos muito curtos e erráticos onde osciladores suavizados atrasam.']
 },
 {
  id:'tchacabum',nome:'Tchacabum · Reversão MMA21 (Antecipação)',autor:'Análise Técnica · Médias Móveis (MMA21)',
  mercado:'Ações BR, EUA e Cripto',horizonte:'Swing Trade / Virada de Tendência',diagrama:'pullback',
  resumo:'Primeiro alerta visual de perda de força da tendência vigente: após longo período abaixo (ou acima) da MMA21, o candle fecha rompendo a MMA21 antes mesmo do cruzamento das médias.',
  identificacao:['Tendência definida prévia: pelo menos 8 dos últimos 10 candles fechados do lado oposto da MMA21 (média maior acima da menor na baixa, ou menor acima da maior na alta).','Fechamento Chave: candle de força compradora fecha acima da MMA21 (reversão para alta) ou candle vendedor fecha abaixo da MMA21 (reversão para baixa).','Funciona como sinal amarelo de antecipação — sequência completa: Tchacabum ➔ Cruzamento de Médias ➔ Ordem (médias alinhadas) ➔ Inclinação.'],
  entrada:['Entrada antecipada (mais agressiva) na superação da máxima do candle Tchacabum (compra) ou perda da mínima (venda), após fechamento confirmado.','Entrada conservadora aguardando o Cruzamento das médias, alinhamento em Ordem e virada da Inclinação da MMA21.'],
  gestao:['Stop técnico abaixo da mínima do candle Tchacabum / fundo recente (na compra) ou acima da máxima (na venda).','Condução acompanhando a passagem para Cruzamento → Ordem → Inclinação; parcial na resistência/suporte estrutural anterior.','Invalidação se o preço devolver o fechamento para o lado anterior da MMA21 sem conseguir alinhar as médias.'],
  erros:['Tratar o Tchacabum como reversão já confirmada em mercado lateral (onde o preço cruza a MMA21 toda hora).','Operar sem tendência prévia clara (poucos candles do lado oposto antes do rompimento).','Ignorar a necessidade de confirmação posterior por Cruzamento, Ordem e Inclinação.'],
  favoravel:['Fim de tendências esticadas onde o preço perde momento e rompe a MMA21 com candle de força e melhora de volume.'],
  desfavoravel:['Consolidações laterais estreitas (serra-serra na MMA21) e movimentos sem tendência prévia definida.']
 }
];

const BY_ID=new Map(CATALOGO.map(x=>[x.id,x]));
let modalState={open:false,id:'fibo',tab:'visao',slide:0,aiBusy:false,aiOut:''};

function list(){return CATALOGO.slice()}
function get(id){return BY_ID.get(String(id||''))||CATALOGO[0]}

function mindMapSvg(st){
 const nodes=[
  {x:220,y:90,w:150,h:38,t:st.nome.split('·')[0].trim().slice(0,22),root:true},
  {x:16,y:16,w:156,h:34,t:'Identificação'},
  {x:420,y:16,w:156,h:34,t:'Entrada & Confirmação'},
  {x:16,y:152,w:156,h:34,t:'Stop & Invalidação'},
  {x:420,y:152,w:156,h:34,t:'Alvos & Risco/Retorno'},
  {x:220,y:168,w:150,h:30,t:'Condições de Mercado'}
 ];
 const cx=295,cy=109;
 const links=nodes.slice(1).map(n=>'<line x1="'+cx+'" y1="'+cy+'" x2="'+(n.x+n.w/2)+'" y2="'+(n.y+n.h/2)+'" stroke="#D4A017" stroke-opacity="0.55" stroke-width="1.4"/>').join('');
 const boxes=nodes.map(n=>'<rect x="'+n.x+'" y="'+n.y+'" width="'+n.w+'" height="'+n.h+'" rx="8" fill="'+(n.root?'rgba(212,160,23,0.18)':'rgba(18,22,32,0.92)')+'" stroke="'+(n.root?'#D4A017':'rgba(148,163,184,0.35)')+'" stroke-width="'+(n.root?1.6:1)+'"/><text x="'+(n.x+n.w/2)+'" y="'+(n.y+n.h/2+4)+'" text-anchor="middle" fill="'+(n.root?'#FBBF24':'#E2E8F0')+'" font-size="11" font-weight="'+(n.root?700:600)+'">'+E(n.t)+'</text>').join('');
 return '<svg viewBox="0 0 592 212" class="eb-svg" role="img" aria-label="Mapa mental da estratégia '+E(st.nome)+'">'+links+boxes+'</svg>';
}

function exampleChartSvg(kind){
 const paths={
  pullback:'M20,120 L75,65 L125,95 L165,82 L210,42 L285,22',
  breakout:'M20,115 L70,88 L110,92 L150,86 L185,88 L220,52 L285,24',
  vcp:'M20,122 L75,58 L115,96 L152,64 L182,82 L208,68 L230,44 L285,22',
  squeeze:'M20,90 L80,82 L130,88 L175,84 L210,85 L240,46 L285,22',
  trap:'M20,90 L85,68 L135,96 L175,112 L205,78 L250,42 L285,24',
  exhaustion:'M20,125 L80,95 L145,58 L205,24 L245,48 L285,72'
 };
 const dPath=paths[kind]||paths.pullback;
 return '<svg viewBox="0 0 310 142" class="eb-svg" role="img" aria-label="Exemplo estrutural da estratégia">'+
  '<line x1="16" y1="30" x2="294" y2="30" stroke="#10B981" stroke-dasharray="4 3" stroke-width="1"/><text x="292" y="26" text-anchor="end" fill="#10B981" font-size="9.5">Alvo projetado</text>'+
  '<line x1="16" y1="74" x2="294" y2="74" stroke="#D4A017" stroke-dasharray="4 3" stroke-width="1"/><text x="292" y="70" text-anchor="end" fill="#D4A017" font-size="9.5">Gatilho / Pivô</text>'+
  '<line x1="16" y1="108" x2="294" y2="108" stroke="#EF4444" stroke-dasharray="4 3" stroke-width="1"/><text x="292" y="104" text-anchor="end" fill="#EF4444" font-size="9.5">Stop / Invalidação</text>'+
  '<path d="'+dPath+'" fill="none" stroke="#E2E8F0" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>'+
  '</svg>';
}

function slidesOf(st){
 return [
  {t:'1 · Fundamento e Metodologia',b:st.resumo+' Autor/Referência: '+st.autor+'. Horizonte típico: '+st.horizonte+'.'},
  {t:'2 · Identificação Objetiva',list:st.identificacao},
  {t:'3 · Gatilho de Entrada e Confirmação',list:st.entrada},
  {t:'4 · Stop, Alvos e Invalidação',list:st.gestao},
  {t:'5 · Erros Comuns e Regime de Mercado',list:[...st.erros.map(x=>'Evitar: '+x),...st.favoravel.map(x=>'Favorável: '+x),...st.desfavoravel.map(x=>'Desfavorável: '+x)]}
 ];
}

function exportMarkdown(st){
 const sec=(t,arr)=>'## '+t+'\n'+arr.map(x=>'- '+x).join('\n')+'\n\n';
 return '# '+st.nome+'\n\n'+
  '**Referência:** '+st.autor+'  \n'+
  '**Mercados:** '+st.mercado+' · **Horizonte:** '+st.horizonte+'\n\n'+
  st.resumo+'\n\n'+
  sec('Critérios de Identificação',st.identificacao)+
  sec('Entrada e Confirmação',st.entrada)+
  sec('Stops, Alvos e Invalidação',st.gestao)+
  sec('Erros Comuns',st.erros)+
  sec('Condições Favoráveis',st.favoravel)+
  sec('Condições Desfavoráveis',st.desfavoravel)+
  '_Material educacional do Diário de Trader. Não constitui recomendação de compra ou venda._\n';
}

function currentOpportunities(id){
 try{
  const fn=root.DiarioResearchTeses?.listarOportunidadesPorEstrategia;
  if(typeof fn==='function')return fn(id)||[];
 }catch{}
 return [];
}

function forwardStats(id){
 try{
  const fn=root.DiarioResearchForward?.resumoPorEstrategia;
  if(typeof fn==='function')return fn(id)||null;
 }catch{}
 return null;
}

function renderModal(){
 const host=document.getElementById('eb-modal-v1083');
 if(!modalState.open){host?.remove();return}
 const st=get(modalState.id),slides=slidesOf(st),sl=slides[modalState.slide]||slides[0];
 const ops=currentOpportunities(st.id),fw=forwardStats(st.id);
 const el=host||(()=>{const div=document.createElement('div');div.id='eb-modal-v1083';div.className='eb-backdrop';document.body.appendChild(div);return div})();
 const tabs=[['visao','Visão & Critérios'],['mapa','Mapa Mental'],['slides','Slides ('+(modalState.slide+1)+'/'+slides.length+')'],['metricas','Backtest & Forward'],['ops','Oportunidades ('+ops.length+')']];
 let body='';
 if(modalState.tab==='visao'){
  body='<p class="eb-lead">'+E(st.resumo)+'</p>'+
   '<div class="eb-meta-row"><span>Autor / Base: <b>'+E(st.autor)+'</b></span><span>Mercados: <b>'+E(st.mercado)+'</b></span><span>Horizonte: <b>'+E(st.horizonte)+'</b></span></div>'+
   '<div class="eb-chart-wrap"><h4>Exemplo Gráfico Estrutural</h4>'+exampleChartSvg(st.diagrama)+'</div>'+
   '<div class="eb-cols">'+
    '<section><h4>Identificação Objetiva</h4><ul>'+st.identificacao.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></section>'+
    '<section><h4>Entrada e Confirmação</h4><ul>'+st.entrada.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></section>'+
    '<section><h4>Stops, Alvos e Invalidação</h4><ul>'+st.gestao.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></section>'+
    '<section><h4>Erros Comuns</h4><ul>'+st.erros.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></section>'+
   '</div>'+
   '<div class="eb-regimes"><div><b>Favorável:</b> '+E(st.favoravel.join(' '))+'</div><div><b>Desfavorável:</b> '+E(st.desfavoravel.join(' '))+'</div></div>';
 }else if(modalState.tab==='mapa'){
  body='<div class="eb-chart-wrap"><h4>Mapa Mental Estrutural · '+E(st.nome)+'</h4>'+mindMapSvg(st)+'</div>'+
   '<p class="eb-note">Fluxo determinístico: todos os filtros e gatilhos são validados em candles fechados pelo motor quantitativo antes de qualquer sinal.</p>';
 }else if(modalState.tab==='slides'){
  body='<div class="eb-slide"><h4>'+E(sl.t)+'</h4>'+(sl.b?'<p>'+E(sl.b)+'</p>':'')+(sl.list?'<ul>'+sl.list.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>':'')+
   '<div class="eb-slide-nav"><button type="button" class="btn s" data-eb-slide="prev" '+(modalState.slide<=0?'disabled':'')+'>Anterior</button><span>Slide '+(modalState.slide+1)+' de '+slides.length+'</span><button type="button" class="btn s" data-eb-slide="next" '+(modalState.slide>=slides.length-1?'disabled':'')+'>Próximo</button></div></div>';
 }else if(modalState.tab==='metricas'){
  body='<div class="eb-metrics-grid">'+
   '<section class="eb-mbox"><h4>Backtest Histórico (Walk-Forward)</h4><p>Calculado localmente sem look-ahead, com custos e slippage estimados e validação fora da amostra (mínimo 30 trades totais e 10 fora da amostra para significância).</p><p class="eb-note">Abra o plano de qualquer ativo no Scanner para visualizar o walk-forward individual ou consulte o Ranking de Estratégias em Teses.</p></section>'+
   '<section class="eb-mbox"><h4>Forward Test Prospectivo</h4>'+(fw&&fw.total>0
    ?'<div class="eb-kv"><div><span>Operações</span><b>'+fw.total+'</b></div><div><span>Acerto</span><b>'+fw.winRate+'%</b></div><div><span>Expectativa</span><b>'+fw.expectancyR+'R</b></div><div><span>Profit Factor</span><b>'+fw.profitFactor+'</b></div></div>'
    :'<p class="eb-note">Ainda sem operações prospectivas encerradas para esta estratégia. Os sinais confirmados passam a ser registrados automaticamente sem alteração retroativa.</p>')+'</section></div>';
 }else if(modalState.tab==='ops'){
  body=ops.length
   ?'<div class="eb-ops-list">'+ops.map(o=>'<div class="eb-op-row"><b>'+E(o.ticker)+'</b><span>'+E(o.market)+' · '+E(o.tf)+'</span><span>Nota '+E(o.score)+'/10</span><span>Retorno '+E(o.rr)+'x o risco</span><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button></div>').join('')+'</div>'
   :'<p class="eb-note">Nenhuma oportunidade ativa registrada no momento para esta estratégia. Execute a varredura no Scanner Técnico para atualizar em tempo real.</p>';
 }
 el.innerHTML='<div class="eb-dialog" role="dialog" aria-modal="true" aria-label="Biblioteca de Estratégias">'+
  '<header class="eb-head"><div><p class="eb-kicker">BIBLIOTECA DE ESTRATÉGIAS</p><h3>'+E(st.nome)+'</h3></div><button type="button" class="btn s" data-eb-close="1" aria-label="Fechar">Fechar</button></header>'+
  '<div class="eb-picker"><label>Estratégia <select data-eb-select="1">'+CATALOGO.map(x=>'<option value="'+x.id+'"'+(x.id===st.id?' selected':'')+'>'+E(x.nome)+'</option>').join('')+'</select></label></div>'+
  '<div class="eb-tabs" role="tablist">'+tabs.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(modalState.tab===k)+'" class="'+(modalState.tab===k?'on':'')+'" data-eb-tab="'+k+'">'+E(lbl)+'</button>').join('')+'</div>'+
  '<div class="eb-body">'+body+(modalState.aiOut?'<div class="eb-ai-out"><h4>Estudo com Cérebro IA</h4><div>'+modalState.aiOut+'</div></div>':'')+'</div>'+
  '<footer class="eb-foot">'+
   '<button type="button" class="btn s" data-eb-ai="1" '+(modalState.aiBusy?'disabled':'')+'>'+(modalState.aiBusy?'Consultando Cérebro IA…':'Aprofundar com Cérebro IA')+'</button>'+
   '<button type="button" class="btn s" data-eb-export="md">Exportar Markdown</button>'+
   '<button type="button" class="btn s" data-eb-term="1">Terminal Bloomberg ↗</button>'+ '<button type="button" class="btn s" data-eb-export="print">Imprimir / PDF</button>'+
  '</footer></div>';
}

function open(id){
 modalState={open:true,id:BY_ID.has(id)?id:'fibo',tab:'visao',slide:0,aiBusy:false,aiOut:''};
 renderModal();
}
function close(){modalState.open=false;renderModal();}

if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{
  const sel=e.target?.closest?.('[data-eb-select]');if(!sel)return;
  modalState.id=sel.value;modalState.slide=0;modalState.aiOut='';renderModal();
 });
 document.addEventListener('click',async e=>{
  const trigger=e.target?.closest?.('[data-eb-open]');
  if(trigger){e.preventDefault();open(trigger.dataset.ebOpen);return}
  const el=e.target?.closest?.('[data-eb-close],[data-eb-tab],[data-eb-slide],[data-eb-ai],[data-eb-export],[data-eb-term]');
  if(!el){
   if(e.target?.id==='eb-modal-v1083')close();
   return;
  }
  e.preventDefault();
  if(el.dataset.ebClose){close();return}
  if(el.dataset.ebTerm){const st=get(modalState.id);if(root.DiarioTerminalPro?.abrir)root.DiarioTerminalPro.abrir({fn:'BIBLIOTECA',est:st.id});else window.open('terminal.html?fn=BIBLIOTECA&est='+encodeURIComponent(st.id),'diario_terminal_bloomberg');return}
  if(el.dataset.ebTab){modalState.tab=el.dataset.ebTab;renderModal();return}
  if(el.dataset.ebSlide){
   const st=get(modalState.id),max=slidesOf(st).length-1;
   modalState.slide=el.dataset.ebSlide==='next'?Math.min(max,modalState.slide+1):Math.max(0,modalState.slide-1);
   renderModal();return;
  }
  if(el.dataset.ebExport){
   const st=get(modalState.id);
   if(el.dataset.ebExport==='print'){if(typeof window.print==='function')window.print();return}
   const md=exportMarkdown(st);
   try{
    const blob=new Blob([md],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download='estrategia-'+st.id+'.md';document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
   }catch{}
   return;
  }
  if(el.dataset.ebAi&&!modalState.aiBusy){
   const st=get(modalState.id);
   if(typeof root.DiarioConselhoIA==='function'){
    close();
    root.DiarioConselhoIA('dow','Biblioteca · '+st.nome,'Explique de forma didática e rigorosa a estratégia "'+st.nome+'" ('+st.autor+'), destacando identificação objetiva, gatilho de entrada em candle fechado, gestão de stop/alvo, erros comuns e regime de mercado favorável. Não invente ensinamentos fora da metodologia real.');
    return;
   }
   modalState.aiOut='<p>Conecte-se à sua conta para consultar o Cérebro IA sobre esta estratégia.</p>';
   renderModal();
  }
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modalState.open)close();});
}

const api=Object.freeze({VERSION:'v1083',list,get,open,close,slidesOf,mindMapSvg,exampleChartSvg,exportMarkdown});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.DiarioEstrategiasBiblioteca=api;
})(typeof window!=='undefined'?window:globalThis);
