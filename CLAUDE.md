# CLAUDE.md — Regras de Arquitetura e Design System (Diário de Trader)

## 1. Identidade Visual — Liquid Glass 3D (escolha do dono do app, v1054)
Ferramenta profissional de mesa proprietária e gestão de risco, com acabamento **Liquid Glass 3D**: superfícies de vidro translucidas sobre uma luz ambiente suave, profundidade discreta e um único âmbar de ação. Tokens `--lg-*` no fim de `src/app-theme.css` (camada "Etapa 4"); nada de estilos soltos por tela.
- **Níveis (nunca vidro dentro de vidro):**
  - **Ambiente:** fundo `#08090D` com brilhos radiais fixos de baixa opacidade (âmbar, índigo, verde). Sem imagens.
  - **L1 — cartão principal:** `--lg-l1` (rgba(20,24,36,.56)) + `backdrop-filter: saturate(160%) blur(18px)`, borda `1px` `--lg-stroke` com **borda superior mais clara** (`--lg-stroke-hi`, reflexo de luz), brilho interno de topo e sombra suave `--lg-depth`. Raio `16px`.
  - **L2 — sub-cartão/KPI dentro de L1:** véu `--lg-l2` (rgba(255,255,255,.035)), borda `--lg-stroke-2`, **sem desfoque e sem sombra**. Raio `12px`.
  - **Barras do app** (ticker, cabeçalho, barra lateral, barra inferior, menu): `--lg-chrome` (rgba(9,11,17,.86)) + `blur(24px)`. O texto que passa por trás não pode competir com ícones e rótulos.
  - **Contêineres de página** (`.v4-panel`, `.dt393-workspace`) não têm superfície própria.
- **Âmbar único:** ação principal em âmbar líquido (`#FBBF24 → #F59E0B`, texto `#1B1204`, reflexo interno). Seleção (aba/segmento ativo) em **véu âmbar** translúcido. Âmbar não é decoração.
- **Texto:** números principais `#FFFFFF`, títulos `#E2E8F0`, rótulos `#64748B`. Gain `#10B981` / Loss `#EF4444` só para variações financeiras.
- **Geometria:** cartão `16px`, sub-cartão `12px`, controle `10px`, pílulas `999px` só em chips e segmentos. Paddings compactos (alta densidade).
- **Acessibilidade e desempenho:** fallback sólido (`--lg-l1-solid`) sem suporte a `backdrop-filter` e com `prefers-reduced-transparency`. Desfoque só em L1 e nas barras (nunca em listas longas ou L2).
- **Terminal:** mantém a paleta original (`#0A0C10`, `#11141B`, `#181C26`, `#1E232E`, `#D4A017`), sem vidro. O tema claro também não usa vidro.
- **Proibições:**
  - NUNCA use botões flutuantes (FAB) cobrindo conteúdo na tela.
  - NUNCA use neon, brilhos saturados, sombras duras/escuras grandes ou imagens genéricas de candles como placeholder.
  - NUNCA exiba textos vazios como "Sem preço ainda"; use o último fechamento salvo com a badge `FECHADO`.
  - NUNCA crie um novo tom de dourado/âmbar ou um novo raio fora dos tokens.

## 2. Tipografia Financeira e Alinhamento
- **Números Tabulares:** Todo e qualquer dado numérico (preços, R$, porcentagens, horários, strikes, contagem regressiva) DEVE usar `font-variant-numeric: tabular-nums` para evitar deslocamento horizontal durante atualizações.
- **Alinhamento:** Valores financeiros em tabelas e listas devem ser alinhados à direita. Títulos de cabeçalho devem ser sempre alinhados à esquerda.
- **Badges Padronizadas:** Opções devem exibir tags compactas (`CALL` em verde-escuro translúcido, `PUT` em vermelho-escuro translúcido) sem cortar textos com reticências (`...`).

## 3. Experiência Mobile (iOS / PWA)
- **Safe Areas:** Respeite sempre `env(safe-area-inset-top)` no ticker superior e `env(safe-area-inset-bottom)` na barra de navegação inferior para evitar sobreposição com os controles nativos do iPhone.
- **Área de Toque:** Botões interativos, checkboxes e seletores de estado emocional devem ter altura mínima de `40px` a `44px` para uso rápido com uma mão.
- **Prevenção de Zoom Automático:** Campos de input (como a busca do Terminal `PETR4 G`) devem ter `font-size: 16px` no mobile para impedir que o Safari/iOS dê zoom forçado na tela ao tocar.

## 4. Regras de UX Operacional (Rotina do Trader)
- **Checklist Contextual:** Nunca exiba o total acumulado de regras (ex: "0 de 54") como foco principal. Filtre automaticamente pelo horário local:
  - Antes das 09:00: Foco exclusivo no **Pré-mercado** + cronômetro regressivo para abertura.
  - Entre 09:00 e 17:00: Foco nas regras **Durante o pregão** e monitoramento de risco aberto.
  - Após 17:00: Foco no **Pós-mercado** (importação do Profit e fechamento do dia).
- **Gestão de Risco:** Indicadores de risco consumido/disponível devem sempre vir acompanhados de barras visuais dinâmicas (Verde <= 50%, Âmbar 51-80%, Vermelho > 80%).

## 5. Padrões de Código, GitHub e Supabase (Segurança Crítica)
- **Proteção de Dados:** NUNCA execute comandos destrutivos (`DROP`, `TRUNCATE`, `DELETE` sem filtro) no Supabase. Toda alteração de schema deve ser feita via migrations aditivas (`ADD COLUMN`, `CREATE TABLE IF NOT EXISTS`).
- **Segurança (RLS):** Garanta que qualquer nova tabela criada tenha Row Level Security (RLS) ativado e políticas vinculadas ao `auth.uid()`.
- **Preservação de Lógica:** Ao refatorar componentes de UI, preserve integralmente hooks, estados, integrações com o Profit, comandos do Terminal e consultas existentes.
- **Cota de Log Query — proibição absoluta:** É **PROIBIDO consultar, pesquisar, exportar ou executar qualquer query** nas tabelas, datasets, endpoints, APIs ou painéis de **Logs / Analytics do Supabase**, inclusive **Log Explorer / Log Query**, logs de Edge Functions, API, Auth, Postgres e Realtime, seja pelo Dashboard, MCP, SQL, SDK, CLI ou outras ferramentas. **Não execute nem mesmo uma consulta de teste, contagem, diagnóstico ou inspeção de logs.** A cota de Log Query deve ser preservada (referência informada pelo usuário: **85,3 GB de 100 GB**; esse número não autoriza qualquer consulta de atualização).
- **Alternativas para diagnóstico sem Log Query:** Inspecione código e arquivos do repositório, resultados e artefatos do GitHub Actions/CI, testes locais, respostas diretas de endpoints de saúde e, quando estritamente necessário, tabelas operacionais comuns do projeto **que não sejam logs ou Analytics**. Nunca use logs como atalho para investigar bugs, deploy, falhas de Edge Functions ou consumo do Supabase. Não altere configurações de logging sem autorização específica do usuário.
- **Commits:** Faça commits atômicos, claros e descritivos em português, listando os arquivos modificados.

## 6. Regra de Tela Única (Zero Sobreposição)
- Nunca mantenha múltiplas abas montadas no DOM simultaneamente usando CSS. Use sempre desmontagem completa (unmount) na troca de rota/aba e mantenha o Ticker, Header e BottomNav exclusivamente no layout raiz.
- Antes de alterar telas, me mostre quais arquivos duplicados/zumbis você encontrou e onde estava o erro de sobreposição de telas, e já aplique o commit da limpeza.

## 7. Responsividade Desktop (md: / lg:)
- **Proibido colunas estreitas que quebrem palavras verticalmente:** nenhum grid ou flex pode encolher um card a ponto de quebrar texto letra por letra. No desktop use `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5` (sub-cards `grid-cols-1 sm:grid-cols-2`), `min-w-0` nos filhos de grid/flex e `break-normal` / `whitespace-nowrap` em rótulos curtos, tickers e valores. Nunca aninhe grids de colunas fixas dentro de colunas já estreitas.
- **Largura do monitor:** Início e Meu dia usam `w-full max-w-none` no desktop, o mesmo padrão das outras abas (preenchem a área útil inteira); não trave os containers principais em `max-w-*`.
- **Sidebar retrátil obrigatória no Desktop:** o menu lateral precisa ter botão de recolher/expandir (« / ») ao lado de "Diário de Trader"; recolhido vira barra de 64px só com ícones centralizados e tooltip, com a preferência salva no localStorage. O layout mobile (iPhone) não pode mudar ao ajustar o desktop.

## 8. Regra de Ouro de Infraestrutura: Divisão de Carga e Proteção do Supabase (Free Plan)

**Obrigatória para todas as implementações, refatorações, auditorias e rotinas futuras.** Priorize a economia de Egress, Log Query, CPU, armazenamento e requisições do Supabase Free Plan, sem comprometer segurança, integridade ou confiabilidade dos dados.

### 8.1. Divisão Máxima de Carga (Arquitetura Distribuída)
- **Cloudflare — Borda / Workers / KV / R2:** Deve absorver o tráfego de **leitura pública**, incluindo proxies autorizados de APIs externas (Yahoo Finance, SEC EDGAR, CVM, Finnhub, Binance), geração/distribuição de snapshots pré-computados, cache HTTP compartilhado e respostas públicas reutilizáveis. Configurar TTL, ETag, deduplicação e política de cache verificável (por exemplo, `CF-Cache-Status: HIT` quando aplicável). Respeitar autenticação dos provedores, licenças, rate limits e políticas de atualização. **Jamais armazenar em cache público dados privados, tokens ou respostas personalizadas do usuário.**
- **Dispositivo do usuário — Client-Side / Web Workers / IndexedDB:** Deve executar **100% dos cálculos pesados** de análise, tais como indicadores técnicos, Fibonaccing, Ondas de Elliott, filtros, ordenações, classificações locais e renderização de gráficos/PDFs via Canvas. Manter snapshots no dispositivo, com TTL, ETag, invalidação por versão e limpeza de caches obsoletos. Usar Web Workers quando necessário para manter a interface responsiva; não transferir cálculos pesados ou atualizações em segundos para o Supabase.
- **Supabase — Núcleo Enxuto:** Restringir a **Auth**, persistência transacional mínima e segura (**Bulk Upsert** em lotes otimizados) e armazenamento de dados privados do usuário (Carteira, Operações, Diário e registros pessoais autorizados). Preservar RLS, transações, controle de acesso e integridade. **Proibido** utilizá-lo como motor de buscas públicas em tempo real, proxy de cotações, computação pesada sob demanda por requisição, polling frequente ou origem de snapshots públicos consultados em segundos.

### 8.2. Proibição de Consultas Pesadas de Log (Log Query)
- **É expressamente proibido executar qualquer consulta, varredura, busca, contagem, exportação ou inspeção nos Logs / Analytics do Supabase**, inclusive `edge_logs`, `postgres_logs`, Log Explorer, Log Query, logs de Auth, API, Realtime e Edge Functions — **mesmo que a consulta seja pequena ou pareça inofensiva**. A proibição vale para Dashboard, SQL, MCP, SDK, CLI, API e ferramentas automatizadas e complementa a regra absoluta da seção 5.
- Durante auditorias e diagnósticos, utilizar inspeção de código, testes locais, resultados do GitHub Actions/CI e respostas diretas de endpoints de saúde sem consulta a logs/analytics. **Não consultar o consumo atualizado de Log Query por meio desses serviços.**

### 8.3. Zero Polling e Limpeza de Recursos
- **Proibido** criar `setInterval`, `setTimeout` recursivo, loops contínuos, assinaturas sem controle ou qualquer polling de tabelas, RPCs e Edge Functions do Supabase para dados de mercado ou atualizações de interface.
- Toda atualização pública recorrente deve preferir **Cloudflare + cache compartilhado**; no cliente, usar cache local e atualização por evento, ação explícita ou ciclo de vida com limitação de frequência, quando necessário, sem sobrecarregar o Supabase.
- **Ao sair/desmontar uma aba**, encerrar imediatamente timers e Web Workers exclusivos da aba, cancelar `fetch`/requisições pendentes com `AbortController`, remover listeners e desinscrever subscriptions. Não deixar tarefas ou conexões órfãs em segundo plano.
- Antes de qualquer alteração de infraestrutura, verificar se o novo fluxo reduz consultas e transferência de dados, preserva funcionalidades atuais e não reintroduz Egress ou Log Query elevados.

## 9. Regra Universal de Inteligência Orientada por Evidências (Obrigatória para Todas as IAs)
**Princípio permanente:** Nenhum adjetivo relevante sem evidência. Nenhum número sem contexto. Nenhuma conclusão sem fundamentação. Nenhum cenário sem critérios de confirmação e invalidação. Nenhuma estatística sem amostra e período de referência.
- **Proibição de adjetivos vazios:** Nunca usar "volume alto", "suporte importante", "resistência forte", "ativo esticado", "empresa barata", "dívida elevada", "fundamento forte", "risco elevado" ou "tendência significativa" sem quantificação objetiva (quanto, comparado com o quê, em qual período, percentil/relevância histórica, amostra e evidências contrárias).
- **Código calcula, IA interpreta:** Todos os cálculos estatísticos, percentis, estudos históricos de eventos (com cooldown/independência e sem look-ahead), testes de estresse e validações determinísticas devem rodar no motor central (`src/analysis/evidencias-engine.js` e `cloudflare/diario-screeners/aurea-qualidade-v1048.mjs`), nunca inventados pela IA.
- **Motores de IA do Research (v1292):** textos da IA sobre as carteiras passam por `cloudflare/diario-screeners/research-motores-v1292.mjs` (Telegram e Áurea). São 4 motores com JSON fechado: fundamentalista (BR/EUA), renda_macro (FIIs/ETFs), tecnico (Swing) e derivativos (Travas, **sem** stop/alvo/parcial). Prêmio teórico, exceção ao regime defensivo e exposição cruzada são calculados pelo código e viram avisos obrigatórios no texto final. Nunca enviar à IA campos de outro motor.
- **Hierarquia explícita e rigor amostral:** Diferenciar fato observado, cálculo matemático, evidência histórica/estatística, ensinamento metodológico, interpretação e cenário condicional. Informar explicitamente quando a amostra for pequena ou insuficiente e nunca tratar frequência histórica como probabilidade garantida.

## 10. Estabilidade Visual (Zero Tela Trêmula) e Aproveitamento de Tela no PC (Zero Espaços Vazios)
**Obrigatória antes de concluir qualquer alteração de UI/CSS/layout no PC ou no celular.**

### 10.1. Blindagem Anti-Tremor (especialmente Mobile iOS/PWA, Início e Mercado)
- **Eixo X travado:** `html`, `body` e `#app` devem manter `overflow-x: clip` e `overscroll-behavior-x: none`. Nenhum elemento visível pode ultrapassar `window.innerWidth` (`document.documentElement.scrollWidth <= window.innerWidth`).
- **Zero scroll-anchoring jitter:** manter `overflow-anchor: none` em `#app` e nos containers de listas vivas (`Início`, `Mercado`, `Rotina`, `Trades`, `Carteira`, `Estudos`) para impedir micro-saltos verticais quando cotações, relógios ou alertas atualizam.
- **Zero compositor thrashing no mobile (`<= 900px`):** `backdrop-filter` só é permitido em barras fixas (topbar, bottom nav, modais). **Nunca** aplicar `backdrop-filter` em cards roláveis (`.card`, `.v4-card`, `.ui-card`, `.cqr`, pílulas de mercado) nem animações contínuas decorativas (`animation: ... infinite`) em telas móveis.
- **Números estáveis e contenção de reflow:** contadores, risco, pulso do pregão e cotações devem usar `font-variant-numeric: tabular-nums`; linhas de cotação (`.cqr`) devem usar `contain: layout style` e `transition: none`.
- **Abas primárias no mobile sem corte lateral:** barras de abas fixas (como `nav.m403-primary-tabs` em Mercado) devem caber 100% na largura da tela sem cortar rótulos e sem rolagem lateral acidental.

### 10.2. Aproveitamento de Tela no PC (`>= 1024px`) — Zero Espaços Vazios e Espaçamento Limpo
- **Proibido colunas laterais desequilibradas:** em grids de 2 colunas (`.v829-split`, `.dt395-native-carteiras`, `.v596-hoje`), nunca deixar uma coluna vazia ou apenas com um `<details>` recolhido criando um vazio preto maior que `200px` ao lado do conteúdo principal. Quando a coluna lateral estiver vazia ou recolhida, o grid deve colapsar para `minmax(0, 1fr)` em largura cheia.
- **Alinhamento de cards em linha:** cards lado a lado no topo de uma seção (ex.: Estudos › Hoje) devem usar `align-items: stretch` para não deixar buracos visuais abaixo do card menor.
- **Espaçamento consistente:** barras de ferramentas (`.market-tools`), pílulas de pulso (`.dt962-pill`) e barras de chips no desktop (`.an-conselho-bar`) devem ter `gap` explícito (`6px` a `12px`) e `flex-wrap: wrap` no PC para nunca colar botões nem cortar chips na borda direita.

### 10.3. Verificação Obrigatória (PC + Celular)
- Sempre que alterar layout, CSS ou componentes de tela, rodar verificação automatizada em **Desktop (`1440×900`)** e **Mobile (`390×844`)** conferindo: `overflowX === 0`, `CLS === 0`, ausência de corte lateral em abas/botões e ausência de grandes vazios desbalanceados no PC.

### 10.4. Menus Móveis, Sub-Abas, Zero Pisca na Troca de Tela e Ordem de CSS (Obrigatória)
- **Proibido usar `<nav>` para sub-abas internas dentro de `#app`:** o app possui regras globais para `<nav>` (barra inferior fixa). Toda barra de sub-abas interna (`.rtq-tabs`, `.jr-subtabs`, `.eb-tabs`, etc.) **deve usar `<div role="tablist">`**, nunca `<nav>`, e manter `display: flex|grid !important; position: static !important; visibility: visible !important;`.
- **Preservação universal de rolagem horizontal (`DiarioScrollAbas`):** toda função que substituir `innerHTML` ou `outerHTML` de uma tela/seção (`render0`, `analises.js`, `analises-plus.js`, `tecnico-ui.js`, etc.) **deve** chamar `window.DiarioScrollAbas?.capture(root)` antes e `window.DiarioScrollAbas?.restore(root)` depois, para que atualizações de cotações ou cliques em sub-abas **nunca** devolvam a barrinha rolável para o começo (`scrollLeft = 0`).
- **Toque fluido em barras roláveis no iOS/Android:** toda barra horizontal rolável no mobile (`<= 900px`) deve usar `overflow-x: auto; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y !important; overscroll-behavior-x: contain !important;`. **Nunca** usar `touch-action: pan-x` isolado (trava a rolagem vertical da página) nem `flex-wrap: nowrap` em containers com duas pílulas irmãs na mesma linha no celular (quebrar a 2ª pílula para a linha seguinte, como `Brasil | EUA e cripto` em Research).
- **Zero pisca de "tela antiga no fundo" ao trocar abas/sub-abas:**
  - **Nunca** fazer reflow forçado (`el.offsetWidth`) ou reiniciar animações de entrada (`proIn`, `proCard`, `fadeIn`) em `#app` ou `.card` durante `render0()`.
  - Camadas que envolvem ou decoram o DOM (como `design-v402`, `organizacao-v573`, `modo-simples`, `navegacao-simples`, `mercado-simples-v549`, `mercado-v565`, `v512-ls`) devem rodar **sincronamente** via `TraderUI.onRender` / `diario:render` na ordem correta (decorador estrutural primeiro, módulos dependentes em seguida) — **nunca** adiar reorganização de layout pós-render para `requestAnimationFrame` ou `setTimeout`.
  - **Exceção única — transição de tela (v1303, escolha do dono do app):** `src/shared/transicao-tela-v1303.js` anima **só na troca de rota** (nunca em re-render da mesma tela): cards em cascata (opacidade + 8px), contagem dos números grandes (`.ui-kpi b`, `[data-contar]`…) devolvendo o texto original exato no fim, e barras crescendo (`scaleX`). Troca de tema dissolve via View Transitions. Só `transform`/`opacity`, uma vez por troca, CLS 0 e tudo desligado com `prefers-reduced-motion`. Para um número novo contar, marque com `data-contar`; nunca crie outra animação de entrada fora desse módulo.
  - **v1650 (pedido do dono do app):** o mesmo módulo faz o Fade + Slide com direção na troca de módulo (`data-dt-nav` + `--dt-nav-x`), o **crossfade** quando um gráfico é trocado (antigo e novo empilhados em `.mov1650-pilha`, só opacity), o **gráfico antigo apagado** enquanto o novo carrega, o **esqueleto** (`.sk1650`) nos avisos "Carregando…", o **morph** de expansão de gráfico/cartão/painel (View Transition `dt-morph1650`) e guarda período/indicador/zoom (`aria-pressed`) ao voltar para a tela. Gráficos SVG no PC: `src/shared/graficos-proporcionais-v1650.js` impede que cresçam com a largura (letra ≈ 12 px, altura limitada, linhas suaves); marque `data-gp-off` para deixar um gráfico de fora e `data-gp-reto` para não suavizar uma linha.
  - **Não sobrescrever conteúdo vivo enquanto recarrega em segundo plano** (ex.: `#jrbox` no Jornal do Pregão): durante `busy`, atualizar apenas o rótulo do botão de atualizar e só repintar o corpo quando o novo payload chegar e o hash mudar.
  - Módulos exclusivos de uma aba (ex.: `v966`/`v968`/`v969`/`v970` de Mercado) devem sempre validar `tab === "mercado"` para limpar imediatamente classes do `body` ao sair da tela.
- **Ordem de cascata do CSS em `index.html`:** `estilo-v560.css` (gerado de `src/app-theme.css`) carrega **antes** de `mercado.css` e `analises.css`. Sempre que alterar estilos de Research ou Teses (`.an830-bar`, `.an830-seg`, `.rtq-tabs`, etc.), editar diretamente em `analises.css` (não apenas em `src/app-theme.css`) para não ser sobrescrito pela cascata.
- **Compartilhamento de imagens PNG no iPhone/PWA:** nunca depender apenas de `<a download>` (que falha em PWA iOS); sempre abrir modal de preview em tela cheia com `<img>`, botão `← Voltar` e `Compartilhar / salvar` usando `navigator.share({ files: [file] })` com fallback para download no desktop.


## 11. Acessibilidade e UX de Interação (WCAG 2.1 AA — obrigatória em toda tela nova ou alterada)
Base: auditoria v1288 com axe-core + regras selecionadas do catálogo aberto *UI UX Pro Max* (MIT), adaptadas a este app. Camada CSS no fim de `src/app-theme.css` (bloco "v1288 — Acessibilidade").
- **Contraste:** texto pequeno ≥ **4,5:1** e texto grande/ícones ≥ **3:1** contra o fundo real (contando `opacity` do elemento). Rótulo sobre `#08090D`/`#0d0e10` usa no mínimo `#7A8494`; `opacity` em texto não pode derrubar o contraste abaixo disso.
- **Cor nunca sozinha:** gain/loss sempre com sinal (`+`/`−`), seta ou texto além do verde/vermelho; status (AO VIVO, FECHADO, ESTIMATIVA) sempre com rótulo escrito.
- **Zoom liberado:** proibido `user-scalable=no`, `maximum-scale=1` ou `minimum-scale` no viewport. O zoom automático do iOS se evita com inputs de 16px (§3), e o duplo toque com `touch-action: manipulation`.
- **Área de toque:** no celular (`<= 900px`) todo `button`, `summary`, `.btn`, `[role=button]` e input tocável tem altura mínima de **40px**. Ícone pequeno mantém o desenho e ganha área invisível (`::after` com `inset` negativo). Linhas de cotação inteiras (`.cqr`) são o alvo, não os filhos.
- **Nome acessível:** botão só com ícone (ou que esconde o texto no celular) leva `aria-label`; imagem com significado leva `alt`; decorativa leva `alt=""`/`aria-hidden="true"`; barra de progresso/risco (`role=progressbar`) leva `aria-label`.
- **ARIA coerente:** `role="tab"` só dentro de `role="tablist"`, e o `tablist` só contém `tab`. `aria-selected` só em `tab`/`option`; botão alternável usa `aria-pressed`. `role="table"` só quando há linhas, e estados vazios/carregando ficam fora dele. Sub-abas continuam em `<div role="tablist">` (§10.4).
- **Foco visível:** nunca remover `outline` sem substituto; o padrão é anel âmbar `2px` em `:focus-visible`. A ordem do Tab segue a ordem visual, e barra fixa não cobre o elemento focado (`scroll-padding`).
- **Modais e folhas (ficha, gráfico rápido, Áurea):** ao abrir, foco vai para dentro; `Esc` e botão visível fecham; ao fechar, o foco volta para quem abriu.
- **Movimento:** respeitar `prefers-reduced-motion` (animações e transições ≈ 0); nada de carrossel automático sem pausa.
- **Formulários:** rótulo visível ligado ao campo; erro específico embaixo do campo com `aria-describedby` e anunciado (`role="alert"`/`aria-live`); erro some quando corrigido; nunca apagar o que o usuário digitou após falha; botão de enviar desabilitado com estado "salvando…" até a resposta.
- **Ações destrutivas** (apagar trade, limpar diário, sair da conta) pedem confirmação explícita.
- **Status ao vivo:** atualização importante (alerta de risco, ordem salva, erro de fonte) anunciada com uma única mensagem `aria-live="polite"`, nunca a cada tique de cotação.
- **Conteúdo de IA** (Áurea, Mentor, leituras) sempre identificado como gerado por IA (complementa §9).
- **Verificação:** ao alterar UI, rodar axe-core (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) nas telas tocadas em `390×844` e `1440×900` com **zero violações**, junto com as checagens da §10.3.
