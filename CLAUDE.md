# CLAUDE.md — Diário de Trader (v1778)

Guia de trabalho para qualquer IA neste repositório. Regra que virou código ou teste está citada pelo arquivo: na dúvida, vale o arquivo.
Os números das seções são citados em comentários do código. Não renumere.

## 0. Como trabalhar aqui
- **Dono do app:** Luciano, trader, fala português. Resposta curta, direta, sem jargão e sem explicar o processo.
- **Escopo:** mexa só no que foi pedido. Erro parecido achado no caminho pode ser corrigido na mesma versão.
- **Prova antes de "pronto":** meça antes e depois com a mesma ferramenta (§12). Não diga que corrigiu sem número ou tela que mostre.
- **Publicar:** merge na `main` publica o app e os Workers. Só com autorização dele para aquele merge.
- **Commits:** atômicos, em português, listando os arquivos. Uma versão por entrega (`release.config.json`).

### Mapa do código
| O quê | Onde se edita | O que é gerado (não editar) |
|---|---|---|
| Núcleo | `src/domains/core/*` | `src/app-core.js`, `nucleo-v560.js` |
| Camadas de tela | `src/domains/layers/*` | `src/app-layers.js`, `camadas-v560.js` |
| Estilo base | `src/app-theme.css` | `estilo-v560.css` |
| Páginas e offline | `src/index.html`, `src/terminal.html`, `src/service-worker.js` | `index.html`, `terminal.html`, `sw.js` |
| Terminal | `src/terminal-pro-v1563.js` e `.css` | os de mesmo nome na raiz |
| Servidos direto | `mercado.css`, `analises.css`, `tema-claro-v427.css`, `grafite-v1674.css`, `src/shared/*` | — |

- Script novo entra em `src/index.html` **e** na lista `CORE` de `src/service-worker.js`. Depois: `node scripts/generate-bundles.cjs`.
- **Dados públicos (v1687):** `dados-publicos/` não vai para o site. Peça pelo caminho relativo ou pelo GitHub; `DiarioNuvem.dadoPublico` troca o relativo. Arquivo novo em `src/` aberto só com `fetch` entra em `publication.manifest.json` (`tests/v1687-site-publicado.test.cjs` simula o site).
- Ordem do CSS: `estilo-v560` → `mercado` → `analises` → `grafite-v1674` (o último vence). Estilo de Research/Teses se edita em `analises.css`.
- Rotas: `DiarioRotas.navigate('home' | 'dia' | 'ops' | 'mercado' | 'analises' | 'carteiras' | 'estudos' | 'imposto' | 'mais' | 'term')`.

## 1. Identidade visual — Grafite neutro (escolha do dono, v1674; substitui o Liquid Glass)
Fundo grafite, cartões chapados um tom acima, borda de 1 px, texto branco e cinza. No claro: off-white, cartões quase brancos, ação em preto.
- **Tokens:** `--gf-*` em `grafite-v1674.css`: `--gf-bg` → `--gf-l1` (cartão) → `--gf-l2` (sub-cartão) → `--gf-l3`, `--gf-bd`, `--gf-tx`, `--gf-tx2`, `--gf-mut`, `--gf-ac` + `--gf-ac-ink`.
- **Ação principal e seleção:** pílula `--gf-ac` com texto `--gf-ac-ink`. Nunca texto fixo `#fff` sobre `--gf-ac`: some.
- **Cor nova literal é proibida** para âmbar e azul-marinho. As antigas estão como `var(--gf-amb-*, original)` e `rgb(var(--gf-nvN, R G B)/A)`, para o grafite trocar tudo num lugar só, sem custo na tela.
- **Detalhes vivos ficam:** verde/vermelho das variações, AO VIVO, piscar do tique, barras de risco (verde ≤ 50%, âmbar 51–80%, vermelho > 80%).
- **Geometria:** cartão 16 px, sub-cartão 12 px, controle 10 px, pílula só em chip e segmento.
- **Terminal:** identidade Bloomberg em TODA tela (v1735, pedido do dono): fundo preto, faixa laranja com texto preto no nome da tela, título e cabeçalho em laranja maiúsculo, dado branco, letra de máquina, canto reto, tabela densa. A regra é única, no fim de `src/terminal-pro-v1563.css` (`#bbg-workspace`), e vale até para módulo que vem do app. Tela nova usa `--amber`, `--panel`, `--line`; não crie cartão arredondado, letra comum nem azul-marinho.
- **Proibido:** botão flutuante sobre conteúdo, neon, sombra pesada, imagem genérica de candle, texto vazio tipo "Sem preço ainda" (use o último fechamento com `FECHADO`).

## 2. Números
- Todo número usa `tabular-nums`; cotações e KPIs em mono (`--gf-mono`). Valores à direita, títulos à esquerda.
- `CALL`/`PUT` em etiqueta compacta, sem reticências.

## 3. Celular (iPhone/PWA)
- Respeite `env(safe-area-inset-*)`. Alvo de toque ≥ 40 px (desenho menor ganha área invisível). Input com 16 px.
- PNG no iPhone: prévia em tela cheia com `navigator.share`, não só `<a download>`.

## 4. Rotina do trader
- Antes das 9h: pré-mercado e contagem para a abertura. 9h–17h: durante o pregão e risco aberto. Depois: importação do Profit e fechamento.
- Nunca destaque o total acumulado de regras ("0 de 54").

- **Trades para ler (v1723):** tela que mostra ou conta trades usa `tradesTodos()` (diário + Forex encerrado), não `S.trades`. Gravar continua em `S.trades` e `S.ops`. Percentual de regras sai de `regrasPct()`: regra não marcada não é regra quebrada.

## 5. Segurança de dados (crítica, sem exceção)
- **NUNCA** `DROP`, `TRUNCATE` ou `DELETE` sem filtro no Supabase. Schema só por migration aditiva (`ADD COLUMN`, `CREATE TABLE IF NOT EXISTS`).
- Tabela nova com RLS ligado e política por `auth.uid()`.
- **Log Query — PROIBIDO:** não consultar, pesquisar, contar, exportar nem testar Logs/Analytics do Supabase por nenhum meio (painel, MCP, SQL, SDK, CLI). Também não mudar a configuração de logs. Para diagnosticar: código, testes, CI e rotas de saúde.
- Dado privado, token ou resposta personalizada **jamais** em cache público.
- Ao refatorar tela, preserve estados, integração com o Profit, comandos do Terminal e consultas.
- Diário na nuvem (D1): gravação com `expected_revision`; conflito volta 409 e não sobrescreve. Não contorne.
- **Diário grande (v1712):** viaja comprimido (`gz1:`) e é aberto no aparelho. O Worker nunca abre nem refaz o texto inteiro: passa do tempo de CPU do plano grátis e a sincronização para.

## 6. Uma tela por vez
- Uma aba montada no DOM; as outras desmontam. Fita, cabeçalho e barra inferior só no layout raiz.

## 7. PC
- Início e Meu dia usam a largura toda. Menu lateral recolhe para 64 px, com a escolha salva. Mudar o PC não muda o celular.
- `min-width:0` em filho de grid/flex e `minmax(0,1fr)` em coluna com gráfico. Rótulo curto não quebra letra por letra.

## 8. Infraestrutura e limites gratuitos

### 8.1 Quem faz o quê
- **Cloudflare:** leitura pública, proxy de APIs, cache. **Aparelho:** cálculo pesado (indicadores, Fibonaccing, Elliott, ordenação, PDF). **Supabase:** só login e dado privado mínimo.

### 8.2 Limite diário da Cloudflare: 100 mil pedidos (todos os Workers somados; zera às 21h de Brasília)
Estourou em 21/12/2026 e derrubou preços, notícias e diário na nuvem. Por isso:
- Toda leitura passa por `src/shared/nuvem-economia-v1681.js` (lote de listas, pedido repetido, disjuntor). Não crie `fetch` que fuja dele.
- Antes de criar ou acelerar uma consulta, some: pedidos/min × minutos × aparelhos, **mais** o Terminal e a ponte do PC. Meta: < 60 mil/dia.
- Pedido servido do cache da Cloudflare também conta. Economia vem de pedir menos, não de cachear mais.
- Ponte do Profit: 2,5 s no pregão, 30 s fora dele. Mudou a ponte, suba `PONTE_VERSAO` e `PONTE_ATUAL` juntos.
- **Mercado fechado (v1683):** com B3 e Nova York fechadas, `DiarioNuvem` aplica um intervalo mínimo por rota (`LISTA_PISO`, `ROTA_PISO`, `LONGAS`): 2 min em futuros, índices, moedas e commodities; 5 min em cripto e ADRs; 15 min em ações, candles e painéis; fim de semana, até 15 min. Rota nova de leitura pública entra numa dessas listas. Botão de atualizar fura o piso; 3× mais espaçado se ninguém mexe há 10 min. Pregão aberto não muda.
- **Trades do Profit (v1778):** só chegam pelo Histórico de Ordens (CSV) exportado no Profit. A ponte acha o arquivo em Downloads, Documentos, Área de Trabalho ou `relatorios_profit` e usa a mesma leitura e o mesmo número (`imp…`) de Importar relatório, para não duplicar. Mudou `impParse`, `impTrips` ou o `id`, mude `operacoes_do_historico` junto (`tests/v1778-trades-do-profit.test.cjs` compara os dois).
- **Ponte da Exness (v1721):** `bridge-mt5/ponte_mt5.py` lê o MetaTrader 5 e é só leitura: função de ordem é proibida (`tests/v1721-ponte-exness.test.cjs`). Login próprio, separado da ponte do Profit. Envia a cada 20 s com posição aberta e a cada 10 min sem posição; o app (`src/operations/exness-v1721.js`) só lê seguido com a tela do Forex aberta.
- **Avisos no celular (v1728):** saem no ciclo leve de 5 em 5 min (`notificar`, ação `tick_leve`, no diario-radar). Aviso novo entra em `supabase/functions/notificar/avisos-vivos.ts`, com janela `naHora` (10 min) e chave que não repete; botão sem envio não fica na tela. Nada no servidor lê o diário da tabela `diario` do Supabase: a cópia está parada; o app manda o resumo nas preferências do aviso.
- Diário inteiro sobe em pedaços: no máximo um envio automático por minuto (`syncSoon`).
- `DiarioNuvem.uso()` no console mostra pedidos feitos, economizados e segurados.
- **Memória do aparelho (v1745):** `localStorage` tem 5 MB para o app inteiro e, cheio, `ls.set` falha calado. Arquivo público grande vai para o cache de arquivos (`arquivoGrande` em `analises-plus.js`), nunca para lá. Trocou o nome de uma chave de cache, ponha o antigo em `SOBRAS_1745`; dado do usuário não entra nessa lista.

- **`SESS` e `CQ` não estão no `window` (v1705):** são `let`/`const` do núcleo. Leia com `typeof CQ !== 'undefined' ? CQ : window.CQ`; por `root.SESS` o Terminal ficou sem o Profit.

### 8.3 Sem polling no Supabase
- Proibido `setInterval`, `setTimeout` recursivo ou laço consultando Supabase. Ao sair da aba: parar timers, `AbortController`, remover listeners.

## 9. Evidência antes de adjetivo
**Nenhum adjetivo relevante sem evidência. Nenhum número sem contexto. Nenhum cenário sem confirmação e invalidação. Nenhuma estatística sem amostra e período.**
- **Fiscal dos Dados (v1699):** todo número de empresa em PDF, ranking ou nota sai de `src/shared/dados-certificados-v1699.js` (ficha oficial, uma fórmula por indicador, provas). Reprovado fica vazio com motivo: não aparece e não vota. Fluxo é de 12 meses, saldo é do último balanço; anual nunca entra no lugar de 12 meses. Mudou fórmula, suba `FORMULAS_VERSAO`. EUA (v1702): `scripts/sec-12m.cjs` lê 10-K e 10-Q; o que a SEC não traz vem do TradingView e fica no nível C. O snapshot americano tem teto de 3 MB: campo novo por linha é medido antes.
- **Confiança (v1703):** `scripts/conferencia-geral.mjs` compara todas as ações com uma terceira fonte; conta que fica sozinha contra as outras duas sai da tela (provas `F5*`). `travar()` retém mudança brusca sem documento novo. Selo da origem: `DiarioSeloDados`.
- **Escolhas do app (v1703):** regras em `src/shared/carteiras-modelo-v1703.js`, medição diária em `scripts/carteiras-modelo.mjs`. A escolha entra no pregão seguinte e o histórico gravado nunca é refeito. Mudou regra, suba `REGRAS_VERSAO`. Só diga que funciona com 12 meses e t ≥ 2 contra a média das ações.
- **Nota do Brasil (v1704):** oito pilares de peso igual em `screeners-inteligencia.js` (`v4.0`, ver v1754). Mudou a nota, rode `scripts/backtest-nota-carteira.mjs` e compare as duas metades do período; não ajuste peso para o teste ficar bonito. **Preço justo dos EUA:** `src/shared/preco-justo-eua-v1704.js` (SEC + juro do dia); sem base, sai o motivo.
- **Taxa (Selic, CDI, IPCA, Tesouro, Fed, Treasury…):** só entra em `src/shared/taxas-registro-v1699.js`, com fonte, faixa, prazo e segunda conta. Nas telas, `DiarioDados.macro`. Valor fixo de reserva é proibido (`tests/v1699-taxas-registro.test.cjs`).
- **PDF novo com número de empresa:** `DiarioCertificadoPDF.fotografar()` e `anexar()`. Ronda em `scripts/fiscal-dados.mjs`, dias úteis; o resultado aparece em Conselho › Saúde Dados.
- **Código calcula, IA interpreta:** `src/analysis/evidencias-engine.js` e `cloudflare/diario-screeners/aurea-qualidade-v1048.mjs`.
- **Aba Setor (v1685):** texto e contas em `src/analysis/guia-setor-motor-v1685.js` (também alimenta a Academy e, pelo `DiarioGuiaSetor.casoAtivo`, as páginas de setor do PDF do duelo, v1688); dados semanais por `scripts/guia-setor.cjs` (CVM, Bacen, SUSEP, SEC). Dado ausente aparece como "Conferir", nunca estimado.
- **Cursos completos (v1686/v1696):** 17 cursos em `cursos/<id>/`: `*.md`, `graficos.cjs`, `provas.md`, `cards.md` (mapa mental e cards, desenhados por `cards-curso-v1692.js`) e `confere.cjs` (refaz as contas). Lista, módulos e ordem dos capítulos em `CURSOS` de `curso-leitor-v1686.js`. Depois: `node scripts/gerar-cursos.cjs <id>` e `gerar-curso-pdf.cjs <id>`. Curso abre dentro de Aulas. Texto próprio, com fontes no fim do capítulo; nada copiado de livro. Número de caso real é conferido por teste contra o pregão da B3. Dado que muda todo dia fica congelado em `cursos/dados-base.json` (v1692). O de Economia (v1759) guarda os seus em `cursos/economia/dados.json`; sobre escolas e governo, o texto mostra os dois lados e não toma partido.
- **Videoaulas (v1718):** roteiro em `cursos/videoaulas/<id>.cjs` (cada fala com o que aparece na tela) → `node scripts/gerar-videoaula.cjs` → `src/studies/videoaulas/<id>.json`; player em `src/studies/videoaula-v1718.js` (lista em `AULAS`; capítulo com mais de uma aula em `DO_CAPITULO`, na ordem de assistir). Fala de 30 minutos ou mais (14,3 letras por segundo na voz do Gemini), até 1.750 letras por bloco. O gerador recusa preço que não existiu no pregão da B3; toda conta falada é refeita em teste. Antes do roteiro, varra os livros do dono sobre o tema e meça na B3 o que eles afirmam: o que não se confirma é dito na aula. Mudou uma letra do bloco, a voz daquele bloco é gerada de novo e gasta cota. Pronúncia que só uma aula precisa vai em `fala` no roteiro dela (v1759), nunca na lista `FALA`, que mexeria nas aulas prontas.
- **Aulas de Opções (v1777):** cotação real de 5 pregões em `cursos/videoaulas/dados/opcoes-b3-dias.json` e contas comuns em `cursos/opcoes/medir.cjs` (os testes importam de lá). Sem cotação antiga, o prêmio do passado é calculado e a aula diz isso, sempre repetindo com volatilidade 15% maior.
- **Aulas das telas (v1742):** roteiro em `cursos/videoaulas/tela-*.cjs`, uns 10 minutos: o que é, como ler, quando engana, o que fazer. O botão "Entender esta tela" fica na própria tela (`AULA` em `painel-eua-v1707.js`) e a lista em Aulas. Tela `lin` = série do Painel EUA com as faixas de recessão; o gerador recusa número falado que não bate com a série. As séries são congeladas em `cursos/videoaulas/dados/<id>.json`, porque o governo revisa: para atualizar a aula, apague o arquivo e reescreva as falas. No Terminal, o botão das telas do mundo (`tela-mundo`, v1757) sai em `COM_AULA` de `terminal-novidades-v1730.js`, e o das telas de empresa em `terminal-telas-v1730.js`. Aula com número que não vem do Painel EUA guarda o retrato em `dados/<id>-base.json` e as séries próprias em `mensal` (exemplo: `tela-tempo`, v1746).
- **Voz das aulas (v1742):** voz do Gemini (Charon). Reserva escolhida pelo dono (v1743): Antônio (edge-tts, a mesma da ponte do PC), que faz a aula inteira quando a cota não termina e sai sozinha quando a do Gemini fica completa; nunca misture as duas numa aula. As outras vozes livres e a do aparelho foram recusadas. `vozes-aulas.yml` gera cada parte uma única vez, na cota grátis do dia (`/v1/voz-aula`, que só fala texto publicado), e guarda em mp3 no ramo `aulas-voz`. Guarda e envia aos poucos (v1760): a rotina cortada pelo limite do GitHub perdia tudo. Aula nova só aparece com todas as partes prontas (`liberada`). O palco da videoaula se estiliza em `src/studies/videoaula-v1742.css`.
- **Painel dos EUA (v1707):** comando `EUA` do Terminal, `src/shared/painel-eua-v1707.js`. O catálogo `ABAS` é a única lista de séries: gráfico novo entra ali e `scripts/atualizar-macro-eua.mjs` coleta sozinho (FRED, BEA, Fed; desde 1990). Série paga (ISM, ICE) não entra nem é imitada com outro nome.
- **EUA por dentro (v1724):** `src/market/eua-por-dentro-v1724.js`: força do S&P (Pulso), compras de diretores e ETFs (Fluxo) e resumo na ficha. Dados em `sp500-largura.json`, `insiders-eua.json` (Formulário 4, todo dia) e `etf-eua.json` (N-PORT, com a data da carteira à vista). Preço de formulário longe da cotação fica de fora.
- **Radar dos EUA e Forex (v1725):** no mesmo arquivo da v1724, prévia da inflação e bolsa cara ou barata (Pulso), grandes fundos e Reddit (Fluxo); dados em `radar-eua.json` e `fundos-13f.json`. A prévia sempre mostra o próprio acerto. `src/operations/forex-lote-v1725.js`: lote pelo risco (sempre arredondado para baixo) e força das moedas com as listas de Cotações, sem pedido próprio.
- **EUA hoje (v1727):** `scripts/eua-hoje.cjs` grava `eua-hoje.json` (linhas do dia, compras para estudar e o texto de sábado), usado na Rotina, em Mercado › Fluxo e no Telegram (`telegram-eua-v1727.mjs`: seg a sex 08:35, sábado 10:00). `scripts/testar-sinais-eua.cjs` mede cada compra em 10 anos: só vira "sinal" com t ≥ 2 e as duas metades positivas. Em dez/2026 nenhuma passou, e a tela diz isso. Não ajuste a regra para passar.
- **Novidades no Terminal (v1730):** `src/navigation/terminal-novidades-v1730.js` registra `HOJE`, `ESTUDAR`, `FORCA`, `DIR`, `13F`, `ETF`, `REDDIT`, `PREVIA`, `CARO`, `RELOGIO` e `FXC`. O desenho e as contas são os mesmos do app (`DiarioEuaPorDentro.janela`, `DiarioRelogio.html`, `DiarioForex`): mudou no app, muda no Terminal. Bloco novo da v1724 entra também na lista `TELAS` de lá.
- **Montar telas (v1730):** `src/navigation/terminal-montar-v1730.js` tem `MONTAR`, `W`, `MENU` e o Exportar. Cada painel é `terminal.html?pane=1`: rede, cotações e Profit vêm do Terminal de fora (`PANE` em `terminal-pro-v1563.js`); painel não abre conexão nem consulta própria. Telas, listas e favoritas ficam no aparelho. Preço de qualquer ativo: `DiarioTerminalMontar.busca` e `cota` (WIN, SPX e OURO nunca vão para a busca de ações dos EUA).
- **Telas novas (v1730):** `src/navigation/terminal-telas-v1730.js`: `SEAG`, `BTST`, `OVME`, `WIRP`, `PRING`, `ESCOLHAS`, `RRG`, `COT`, `GC`, `FA`, `WACC`, `ANR`, `RV`, `CN`, `DVD`, `BQ`, `GMM`, `ECFC`, `BTMM`, `PORT`, `ALRT`, `APP`. Conta que já existe é a do módulo do app. `cot-cftc.json` e `curva-eua.json` saem de `scripts/terminal-dados.cjs`. Carteira e alertas chegam do app aberto no aparelho (`terminal-launcher-v1563.js`) e não vão para a nuvem pelo Terminal. `BTST` só diz "passou" com 30 trades, t ≥ 2 e as duas metades positivas. Comando novo entra também em `GRUPOS` do MENU. A série da sazonalidade vem em fração (0,073 = 7,3%).
- **Aviões (v1732):** comando `AVIOES`, `src/navigation/terminal-avioes-v1732.js` (mapa, busca, som) e `cloudflare/diario-noticias/avioes-v1732.mjs` (leitura, papéis, regiões, alarmes). Fontes adsb.fi e adsb.lol: uso pessoal, crédito com link no mapa. O servidor lê a cada 4 min e guarda contagem por hora no D1; a tela lê uma vez por minuto. Cuba avisa qualquer avião militar novo (6 h sem repetir), Flórida só os que saem para o sul, as outras só acima do próprio normal (120 h ou mais). Celular: `on.avi` em `avisos-vivos.ts`; Telegram: variável `AVIOES_TELEGRAM`. Não diga que os picos antecipam preço antes de medir.
- **Tensão (v1733):** comando `TENSAO`, `src/navigation/terminal-tensao-v1733.js`; servidor em `cloudflare/diario-noticias/tensao-v1733.mjs` (a cada 10 min: Polymarket e FAA; navios do FMI pelo arquivo). O servidor decide os sinais; a tela só mostra. Aposta avisa com salto de 8 pontos em 24 h e US$ 20 mil no dia; dois sinais na mesma região viram um aviso só. `scripts/tensao-dados.cjs` (4 vezes por dia) traduz as perguntas por `TEMAS`: aposta sem tradução não entra. O estudo dos picos usa t ≥ 3 por serem 24 contas; não ajuste a regra. **v1734:** a Rússia tem quadro próprio com cinco regiões (`VIZINHOS`); `russia` guarda as apostas que não apontam um país só. O mapa da frente (DeepState) só abre por link: a licença não deixa copiar.
- **Gráfico das bolhas (v1776):** `src/market/topo-grafico-v1776.js`, no alto do "É topo?". Papel antigo nas duas telas é escolha do dono (igual ao vídeo). Vela cheia é dado real; vela clara é simulação e tem que continuar dita assim. A aula `tela-tempo` fala desta tela (blocos "É topo?" e "As bolhas e o cartão de Benner"): mudou a regra, reveja os dois.
- **É topo? (v1775):** `src/market/topo-v1775.js`, em Mercado › Tempo e no comando `TOPO`. `scripts/bolha.cjs` (na rotina do Radar dos EUA) grava `bolha.json`: oito sinais com a mesma regra (10% mais altos da própria história até a data, sem olhar para a frente) e o calendário de Benner contra os 27 começos possíveis. Mudou a regra, refaça o teste de 2000 e 2007; não escolha corte para o placar ficar assustador. Horário de Brasília da sessão de 23 h sai de `horario()`.
- **Cuba (v1762, publicada na v1766):** comando `CUBA`, `src/navigation/terminal-cuba-v1762.js`. `scripts/cuba-dados.cjs` (no `vigia.yml`, a cada 8 min) grava notícias, internet (IODA), calor (NASA FIRMS) e GPS no ramo `dados-cuba`; `cloudflare/diario-noticias/cuba-v1762.mjs` (minuto 8 de cada 10) traduz, decide os alarmes e acende `notícias` e `internet` na TENSAO. Posição de navio nunca passa pelo nosso servidor nem pelo repositório (licença da AISHub): a tela lê direto da Open Waters, e registro `aisstream` fica de fora. "Vários contam" é quantidade de jornais, não prova; ameaça e pergunta não viram fato (`TALVEZ`). Globo só no PC, com o motor do Cesium em `assets/globo` (sem `unsafe-eval`). Pizzarias (v1768): PizzINT (`/api/dashboard-data`, que eles anunciam como API) a cada 20 min, com crédito na tela; fora do ar, a tela diz desde quando e o índice volta sozinho, sem versão nova. BestTime fica de reserva, só com o segredo `BESTTIME_KEY` (fonte paga, o dono não assinou). Não raspe Google Maps nem World Monitor. A data do ataque fica em `ATAQUE`.
- **TV (v1734):** comando `TV`, `src/navigation/terminal-tv-v1734.js`; canais em `CANAIS` de `scripts/tv-canais.cjs` (rodado pelo `vigia.yml`; diz quem está no ar e se abre fora do YouTube). Só canal oficial, no player do YouTube; não copie nem regrave vídeo. O iframe precisa de `referrerPolicy`, senão dá erro 153.
- **Aviões, reserva (v1734):** quando a lista mundial falha, `lerReserva` lê por área (Cuba e Flórida sempre, as outras em rodízio) e só as áreas lidas entram na conta do normal. **v1735:** antes disso tenta a cópia que o GitHub grava no ramo `dados-avioes` (`vigia.yml`), se tiver menos de 25 min. **v1736:** o horário marcado do GitHub falha por horas; por isso o `scripts/vigia.cjs` começa quando qualquer rotina do dia termina (`workflow_run`) e lê por 110 min: aviões a cada 8, TV a cada 40. Rotina nova com horário entra na lista do `vigia.yml`. Ainda pode ficar buraco: não prometa alarme na hora.
- **Teia (v1735):** comando `TEIA`, `src/navigation/terminal-teia-v1735.js`; dados em `teia-ativos.json` (`scripts/teia-ativos.cjs`, todo sábado). Ligação é preço que anda junto depois de descontar o índice, firme nas duas metades do ano. Não é fornecedor nem cliente e não é sinal: a tela diz isso. Não baixe o corte para aparecer mais ligação.
- **Ao segundo (v1735):** comando `VIVO`, `src/navigation/terminal-vivo-v1735.js`: contratos da Hyperliquid que seguem o ativo, ligados direto do aparelho. Uma conexão por aparelho (`hub`; painel usa a do Terminal de fora) e ela fecha 3 s depois que a tela sai. Esse preço nunca entra em cotação, carteira, alerta ou diário: não é o da bolsa.
- **Célula que acende (v1735):** fundo cheio verde ou vermelho por 0,6 s (`bbgTickUp`/`bbgTickDn`), só quando o preço muda e nunca com `prefers-reduced-motion`.
- **Contas de risco (v1737):** `tests/v1737-raio-x.test.cjs` compara volatilidade, beta, correlação e maior queda do app com números do gs-quant (`tests/fixtures/gs-quant-v1737.json`, preços reais). Conta nova de risco entra nesse teste. Correlação e beta: primeiro as datas comuns, depois o retorno. Sharpe da conta só por `DiarioRaioX.sharpeConta` (dia sem operar vale zero, mínimo de 20 dias úteis).
- **Raio-X (v1737):** `src/shared/raio-x-v1737.js`: carteira contra o Ibovespa e trades (Desempenho). Em Carteira › Desempenho usa o histórico de verdade (`daCota`); no Início › Risco e no `PORT`, os pesos de hoje no passado, e a tela diz isso. "Método ou sorte" só com 20 dias e t ≥ 2.
- **Fiscal do stop (v1741):** `src/operations/fiscal-stop-v1741.js`. O primeiro stop é o combinado; apertar ou levar para o lucro não conta. Exness: `vigiar` em `bridge-mt5/ponte_mt5.py` acompanha o stop, avisa no PC na hora e grava `alertas` na conta (o celular recebe pelo `tick_leve`, `on.stp`); no fim, as velas de 1 minuto dizem se o stop original teria sido acionado. Profit: a sequência das ordens de stop do arquivo importado. Sem saber se o preço chegou lá, a operação fica fora da conta. O RTD do Profit não manda ordens: não prometa aviso ao vivo no Profit.
- **Raio-X das opções (v1741):** `src/operations/raio-x-opcoes-v1741.js`: direção, tempo e volatilidade somam exatamente o resultado (média de todas as ordens). Precisa do preço do ativo na entrada (`spot`) e na saída (`spotx`); sem eles usa o fechamento do dia e escreve "aprox.".
- **Grade de opções (v1741):** a ponte escolhe as séries em `dados-publicos/opcoes-b3` (COTAHIST), não em site externo, que bloqueava no 4º pedido. `opgFrescas` só deixa passar grade do último pregão em diante; a parada sai de `OPG.rows` e a tela usa o fechamento da B3 com `FECHADO`. Cada vencimento é um grupo (`opgPorVenc`): semanal e mensal não se misturam. Opção aberta no diário é acompanhada sozinha.
- **Veredito do Pulso (v1748):** `analisarPulso` em `mesa-tv-v1244.js` julga só a bolsa (B3 e EUA) e diz qual acendeu; cripto em extremo é aviso à parte e não acende faixa em Trades, Carteira ou Notícias. Texto de extremo não fala em fundo nem topo. Mudou a regra, reveja a aula `tela-pulso`.
- **Terminal com o número certificado (v1751):** `ensureFundBr` passa cada linha da B3 por `DiarioDados.certificarLinha` (`certificarFundBr` em `terminal-pro-v1563.js`). FICHA, BQ, RV, EQS, PESQ e WPE saem iguais ao Research. Tela nova usa `ensureFundBr` e `fundUnico`; nunca leia `fundamentos-complemento-br.json` direto. Mudou uma dessas telas, reveja a aula `tela-empresa`.
- **Dividendo anunciado e pago (v1751):** `dividend_yield` é o anunciado (data com, 12 meses) e `dividendo_pago` é o que saiu do caixa, por ação e no preço da classe. A nota do Brasil usa o pago, como no teste histórico; sem ele, o anunciado. Com mais de 15% do patrimônio de sócios de controladas, o pago fica vazio com o motivo. Telas mostram os dois e a frase de `DiarioFiscal.dividendos(row)`. O preço justo ainda usa o anunciado: trocar exige teste próprio. A ronda (`fichasExtras`) cobre as ações que só existem no Terminal.
- **Mesas do Técnico (v1752):** Swing, Opções e Day trade moram em Research › Técnico, por mercado (Brasil; EUA e cripto), e não em Teses & Quant, que ficou só com carteiras. Regra única em `src/shared/mesas-regras-v1752.js`, usada pelo robô (`scripts/mesas-tecnicas.cjs`, todo dia depois do fechamento), pelo teste no passado (`... teste`, dia 5) e pela tela (`mesas-tecnicas-ui-v1752.js`). O robô acompanha cada sinal até o fim em `mesas-tecnicas.json`; o encerrado não muda. Tipo de sinal reprovado em `mesas-teste.json` fica recolhido. Mudou a regra, suba `REGRAS_VERSAO` (o placar recomeça) e refaça o teste; não ajuste a regra para passar. Trava com preço estimado não é mais criada. Selo de carteira: `DiarioMesasTecnico.selo(id)`; "passou" pede render mais que o Ibovespa e t ≥ 2 contra a média das ações.
- **Um lugar só de dados (v1754):** todo indicador da ação nasce em `dados-certificados-v1699.js`, passa por `DiarioDados.certificarLinha` e é descrito em `catalogo-fundamentos-v1754.js` (nome, grupo, unidade, explicação). Ficha, colunas dos Rankings, PDF, IA e Terminal montam a lista do catálogo. Indicador novo entra nesses dois arquivos e em mais nenhum; não calcule múltiplo dentro de tela.
- **Provento, lucro e receita (v1758):** provento antigo entra na quantidade de ações de hoje, sempre por `DiarioFiscal.proventosCorrigidos` (campo `vj`); `v` é o valor declarado. Companhia que entrega em branco a divisão do lucro (Klabin) usa o lucro do balanço individual, só com as provas de `peloIndividual` em `cvm-12m.cjs`. Negócio separado depois do balanço anual (RD Saúde, Eneva): desconta os 9 meses originais (`separadaDepois`), também no 4º trimestre das fichas. Site de terceiros não é gabarito: na Klabin o Investidor10 divergia do documento da CVM.
- **Nota única (v1754):** de 0 a 100, oito pilares de peso igual, em `screeners-inteligencia.js` (`weights.BR`). Ela nasce junto com a linha certificada (`score_quant_br` e `pilares`). Não crie outra nota nem ajuste por fora: consenso, aluguel, insiders e tom são sinais ao lado. Nas Teses, a ordem da carteira do Brasil é a nota menos o risco. Mudou a conta? Suba a versão do modelo e `REGRAS_VERSAO`, rode `backtest-nota-carteira.mjs` e `backtest-carteiras-modelo.mjs` e compare. `r.nota` guarda 0 a 4 por dentro; na tela use `nt()`.
- **Áurea e Conselho com a ficha (v1767, publicada na v1769):** `src/shared/aurea-ficha-v1767.js` (`DiarioAureaFicha`). Toda pergunta com ativo leva a mesma linha da ficha (`DiarioAnalisesPlus`, preço único, catálogo, preço justo do motor, pares de `paresAtivo`) no texto da IA e em `ficha_app`; no servidor, `aplicarFichaAppV1767` troca os números do arquivo público (Graham, economista, debate e Investigação). Bazin aparece com o rendimento que a conta usou, nunca "6%". O último relatório de cada ativo fica no aparelho (`diario-aurea-relatorios-v1767`: só números e o veredito, nunca pergunta nem texto da IA) e "o que mudou" sai de `comparar`, não da IA. Conselheiro novo usa `aureaFichasV1767`. Graham recebe só `curto` no texto (v1770): com os números no texto e no perfil, a IA passava do tempo. Se mesmo assim vier "Rodada indisponível" (a IA gratuita às vezes passa do tempo), o Graham e a consolidação do Conselho tentam de novo uma vez, com a ficha curta (v1771). O prazo do navegador esgotado ("signal timed out") também conta (v1773). Sem relatório guardado no aparelho, "o que mudou" compara com o trimestre anterior, o mesmo trimestre do ano passado (`DiarioFichasCompletas.empresaBr().tri`) e o fechamento do mês do balanço e do mês passado (`DiarioHistoricoFundamentos.precos`), por `historico` e `compararBase`; a IA é instruída a não responder "inconclusivo" por falta de relatório (v1773).
- **Ficha completa (v1754):** `src/analysis/ficha-completa-v1754.js` (abas Indicadores e Resultados, quanto rendeu, proventos antigos, empresa). Ação fora dos Rankings tem a mesma ficha (`montarBase1754`), mas não entra em lista nem carteira. Coleta em `cadastro-br.yml` (terça e sexta). Tag along é só o piso do segmento de listagem; não há fonte aberta do estatuto.
- **Aluguel (v1754):** fonte única `aluguel-b3.json`. O arquivo da B3 traz a linha Total junto com as parciais: some tudo e o número dobra.
- **Estratégias dos livros (v1755):** Darvas, Weinstein, O'Neil, Minervini e Larry Williams em `src/shared/setups-livros-v1755.js`, uma regra só para o teste (`scripts/testar-livros.cjs`), o robô das mesas e a Central do Motor (`DiarioMesasTecnico.oportunidades`). São muitas contas juntas: o selo pede t ≥ 3, e no Larry também resultado positivo no pior caso (stop na hora da entrada). Larry Williams aparece na Central e não soma na nota. Sinal de livro nunca entra como "confirmado" enquanto não passar. Mudou a regra, suba `VERSAO` de lá (o placar recomeça); não ajuste a regra para passar.
- **Fluxo estrangeiro (v1750):** `feCarrega` em `08-terminal-e-sazonalidade.js` compara com o fechamento do Ibovespa (`/v1/diario`, o mesmo pedido do EWZ 24h). O dado chega com 2 dias úteis de atraso e, no vencimento de opções, o saldo sai distorcido: a tela não chama fluxo de sinal. Mudou o bloco, reveja a aula `tela-fluxo`.
- **Relógio do ciclo (v1707):** `src/market/relogio-ciclo-v1707.js` (contas e tela) e `scripts/atualizar-relogio-ciclo.mjs`. O lucro entra com 3 meses de atraso, como se sabia na época. O texto "serve como alarme" só sai se `porFase().separa` for verdadeiro; no Brasil não é. Não ajuste pesos para mudar isso.
- **Gráfico completo (v1715):** `src/shared/grafico-pro-v1715.js` (tela, eixos, estudos) e `indicadores-grafico-v1715.js` (contas; indicador novo entra só em `CATALOGO`). Abre com `data-abrir-grafico="TICKER"` ou `DiarioGraficoPro.abrir({sym,nome})`; o Terminal não usa. Dentro de uma tela é `DiarioGraficoPro.embutir(lugar,{sym,nome})` (v1716: fichas e Técnico, este com `setup:'tecnico'`): a tela que se redesenha recebe o mesmo gráfico de volta, sem piscar nem baixar de novo. Estudos ficam no aparelho, por ativo. Classe `gpr-` (`gp-` é de outro painel). O selo do TradingView fica: a licença exige.
- **Rádio (v1710):** redação em `src/shared/radio-editorial-v1710.js` (ligações entre ativos, surpresa dos dados, revisor do texto), usada pelo app e pelo Worker. A voz do Gemini 3.8 fala tudo o que está no texto: tom só em `estilo`, nunca frase de orientação. Mudou a voz, troque a revisão do cache no Worker e no app.
- Textos de IA das carteiras passam por `research-motores-v1292.mjs` (4 motores, JSON fechado; derivativos sem stop/alvo/parcial). Não misture campos entre motores.
- Separe fato, cálculo, estatística, método e cenário. Amostra pequena é avisada. Frequência passada não é probabilidade garantida.
- Texto de IA sempre identificado como IA.

## 10. Estabilidade Visual (Zero Tela Trêmula)

### 10.1 Sem pisca e sem travar
- **Camada de tela instala uma vez.** Quem embrulha `render0` marca `__vNNN` **na função nova** e copia as marcas da anterior (`Object.assign(nova, antiga)`). Sem isso ela se reinstala a cada desenho e a tela trava.
- **Não meça dentro do desenho.** `innerWidth` → `DiarioTela.largura()`. Leituras (`getBoundingClientRect`, `offsetWidth`, `getComputedStyle`) juntas, antes das escritas. Nunca meça todos os elementos.
- **Só escreva no DOM se mudou:** compare com o último HTML antes de trocar `innerHTML`.
- **Várias cargas, uma repintura:** dados que chegam separados usam um repintor único (exemplo: `pfRepinta`), nunca um `render()` por resposta. Não repinte com a pessoa digitando.
- Decoradores rodam síncronos em `TraderUI.onRender` / `diario:render`, nunca em `requestAnimationFrame` depois.
- Trocou `innerHTML` de tela: `DiarioScrollAbas.capture` antes, `restore` depois. Durante recarga, mantenha o conteúdo antigo.
- Celular: `backdrop-filter` só em barra fixa; sem animação infinita decorativa. Lista viva com `contain` e `overflow-anchor:none`.

### 10.2 Movimento
- **Exceção única — transição de tela (v1303/v1650):** toda animação de entrada mora em `src/shared/transicao-tela-v1303.js`, só na troca de rota, com `transform`/`opacity`, CLS 0 e desligada em `prefers-reduced-motion`. Não crie outra. **v1723:** entre telas da mesma barra de abas (`mesmaSecao`) não há transição, e nenhuma pode deixar a tela vazia no meio. O Playwright desliga as transições (`navigator.webdriver`): para testar piscar, force `webdriver` falso e filme a tela.
- Gráfico SVG no PC: `graficos-proporcionais-v1650.js` (`data-gp-off` tira um gráfico da regra).

### 10.3 Espaço
- Nada passa da largura da tela. No PC, coluna lateral vazia colapsa: nenhum vão maior que 200 px ao lado do conteúdo.
- **Tabela (v1711):** título e coluna na mesma reta, por `src/shared/tabelas-alinhadas-v1711.js` (texto à esquerda, número como a célula). Não alinhe só o `th` no CSS da tela; `data-tab-off` tira uma tabela da regra. A auditoria lista em `## tabela`.
- Cartões na mesma linha esticam por igual. Barras de botão têm `gap` e quebram linha.

### 10.4 Abas
- Sub-aba é `<div role="tablist">`, **nunca** `<nav>` (as regras globais de `nav` são da barra inferior).
- **Um modelo só (v1723):** toda barra de abas usa o desenho único do fim de `grafite-v1674.css`; classe nova entra naquela lista. Trades tem sempre as mesmas barras no mesmo lugar: Hoje/Histórico/Desempenho, modalidade (`modBarra`) e sub-aba. O cabeçalho não é refeito na troca de tela: só o título muda.
- Barra rolável no celular: `overflow-x:auto; touch-action:pan-x pan-y`. As abas do Mercado cabem todas, em 2 linhas de 4.
- Módulo de uma aba limpa suas classes do `body` ao sair.

## 11. Acessibilidade e UX de Interação (WCAG 2.1 AA — obrigatória em tela nova ou alterada)
- Contraste ≥ 4,5:1 (texto) e ≥ 3:1 (texto grande e ícone), contando `opacity`. Cor nunca sozinha: use sinal, seta ou palavra.
- Zoom liberado. Botão só com ícone tem `aria-label`. `role=tab` só em `tablist`; alternável usa `aria-pressed`.
- Foco visível. Modal recebe o foco, fecha no `Esc` e devolve o foco.
- Formulário: rótulo ligado, erro embaixo do campo, nunca apagar o digitado. Ação destrutiva pede confirmação.
- `aria-live` só para aviso importante, nunca a cada tique.
- Verificação: axe-core em `390×844` e `1440×900` com **zero violações** nas telas tocadas.

## 12. Conferência antes de entregar
1. `node scripts/generate-bundles.cjs` e `node --check` nos arquivos mudados.
2. `node --test tests/<arquivo>.test.cjs` do que mudou, mais um teste novo que trave a correção.
3. `node scripts/auditoria-telas-v1681.cjs cel dark` e `pc dark` (repita com `claro` se mexeu em cor): percorre todas as telas e sub-abas em `?demo=1` e lista rolagem lateral, caixa estourada, texto cortado ou sobreposto, contraste, salto de layout (CLS) e travada (> 50 ms).
4. Olhe as fotos que ele salva. Número verde com tela feia não está pronto.
5. CI verde. Depois do merge autorizado, confira a versão no app publicado.
