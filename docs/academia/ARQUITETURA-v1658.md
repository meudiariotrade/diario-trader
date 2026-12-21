# Financial Academy — arquitetura preparada na Fase 2 (v1658)

Estado: fronteiras técnicas prontas e testadas. **Nenhuma tela nova foi publicada.** Os módulos de Estudos
continuam exatamente onde estão; a Academia só os descreve e os lê.

## O que existe no código

| Peça | Arquivo | Papel |
|---|---|---|
| Núcleo (Academy Core) | `src/academia/academia-core.js` → `window.DiarioAcademia` | registro de academias e disciplinas, ids com namespace, status, chaves de dados por dono, contrato de tela |
| Catálogo | `src/academia/academia-catalogo.js` | Language Academy, **Financial Academy** (20 disciplinas pedidas + CNPI-T + Commodities), General Academy, Research Lab; cada disciplina existente aponta para a vista atual de Estudos |
| Ponte somente leitura | `src/academia/academia-ponte.js` → `window.DiarioAcademiaPonte` | consulta Research, Técnico, estudos estatísticos, relações, composição da carteira e Cérebro (só ações de leitura); devolve cópias congeladas |
| Sincronização de estudo | `src/studies/sync-estudos-v1658.js` → `window.DiarioSyncEstudos` | junta progresso por item entre aparelhos (já ativo no app) |

v1659 (Fase 3): núcleo, catálogo e `src/academia/academia-tela.js` entram no app no pacote `financial-academy-v1659.js`
(agregado `src/academia/academia-app.js`). A ponte continua fora até alguma tela precisar dela.

## Regras de fronteira

1. **Ids estáveis**: `academia` (`fin`) e `academia.disciplina` (`fin.valuation`). Um id publicado nunca muda.
   O Inglês mantém `tema:en` dentro da academia `idiomas`.
2. **Provedores, não cópias**: disciplina ativa ou parcial aponta para a vista de Estudos que já existe
   (`ing`, `estd`, `liv`, `cnpi`, `econ`, `fac`, `eco`) e para onde o progresso já está salvo.
   Teste: `tests/v1658-academia-fronteiras.test.cjs`.
3. **Academia nova não mexe nas outras**: registros congelados; id repetido ou inválido é recusado.
4. **Dados do aluno por dono e por academia**: `academia:v1:<dono>:<academia>:<nome>`. Sem dono, não grava.
   Destino: IndexedDB no aparelho + coleções privadas no D1 do `diario-sync` (dono vindo do JWT). Nada novo no Supabase.
5. **Formação, não operação**: a ponte não tem nenhuma função que grave em carteira, operações, regras,
   estratégias ou parâmetros. O Cérebro só aceita `buscar`, `buscar_conceitos`, `obras_estudio`, `buscar_estudio`, `cobertura`.
6. **Extração futura**: o núcleo não usa globais do Diário. Tudo que vem do Diário passa pela ponte, que é
   injetada (`DiarioAcademiaPonte.criar(globais)`). Trocar a ponte por chamadas HTTP permite um produto separado.

## Tela própria (Fase 3, autorizada em 21/12/2026, v1659)

- **Entrada**: um item "Financial Academy" na navegação do Diário (barra lateral no PC, menu ☰ e atalho na
  Início no celular).
- **Experiência independente**: abre em tela cheia por cima do Diário, com cabeçalho e navegação próprios
  (sem ticker, sem barra inferior do Diário). Contrato: `{ titulo, montar(raiz, contexto) → desmontar() }`,
  validado por `DiarioAcademia.validarTela`. `desmontar` encerra timers, ouvintes e requisições (CLAUDE.md §8.3).
- **Volta explícita**: botão "Voltar ao Diário" sempre visível e o gesto/tecla Esc; ao voltar, o Diário reabre na
  aba de onde saiu.
- **Não copia o Terminal**: o Terminal tem página e código próprios (`terminal.html`, `terminal-pro`). A Academia
  usa só a ideia de tela independente; o código é dela, montado a partir do núcleo e da ponte.
- **Celular e PC**: 390 px e 1440 px desde o primeiro protótipo, com as regras do CLAUDE.md §3, §7, §10 e §11.

## Proposta visual (com base nas 16 referências enviadas em 21/12/2026)

Referências guardadas em `/mnt/project-files/academia/referencias-visual/`. Padrões que se repetem e que
cabem na identidade Liquid Glass do Diário (fundo `#08090D`, âmbar único de ação, sem roxo/neon):

- **Painel inicial**: saudação curta + 4 números (ofensiva, horas na semana, aulas concluídas, revisões de hoje).
- **"Continuar de onde parou"**: um cartão grande com a próxima aula e a barra de progresso.
- **Academias e trilhas**: grade de cartões com capa sóbria, nível, quantidade de aulas e progresso.
- **Atividade da semana**: barras por dia (minutos de estudo), sem cores de ganho/perda.
- **Professor de IA**: painel lateral no PC e folha no celular, sempre identificado como IA e com fontes.
- **Revisões do dia**: lista curta com o que vence hoje (Inglês, cartões, CNPI-T) vinda do Learning Engine.
- **Barra lateral** com ícones no PC (recolhível, 64 px) e abas no topo no celular.

O nome exibido é **Financial Academy** (definido por Luciano em 21/12/2026).

## Próximas fases (resumo)

| Fase | Entrega | Pronto quando |
|---|---|---|
| 3 | Tela própria com painel, entrada e volta; abre as vistas atuais por dentro | todas as vistas atuais alcançáveis; testes v1658 e de Estudos verdes |
| 4 | Learning Engine (revisão espaçada única por eventos) com adaptadores | contagens e datas iguais antes e depois |
| 5+ | Knowledge Engine, Notes Engine, AI Teaching Engine, Research Lab | ver auditoria da Fase 1 |
