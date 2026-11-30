# Saída do Supabase — v1054 (Etapa 2)

Objetivo: o Supabase fica **só com Auth (login) e tabelas**. Toda computação
(Edge Functions) passa para os Workers da Cloudflare.

## Como funciona a troca (sem risco de quebrar)

1. O app chama `…supabase.co/functions/v1/<nome>` como sempre.
2. `src/shared/funcoes-cloudflare-v1042.js` desvia a chamada para
   `diario-trader…workers.dev/v1/fn/<nome>`.
3. O Worker (`cloudflare/diario-noticias/funcoes-v1042.mjs`) roda **o mesmo
   código** de `supabase/functions/<nome>/index.ts`.
4. Se o Worker falhar (rede, 404 ou 5xx) **ou ainda não tiver as chaves**
   (responde 503), o app volta sozinho para a função antiga do Supabase.

Ou seja: cada função passa a rodar na Cloudflare assim que as chaves dela
estiverem cadastradas no Worker `diario-trader`.

## Fase A (v1042) — já no Worker
`terminal`, `mesa-macro`, `sazonal-extras`, `finnhub-token`.
Cotações, notícias, ADRs, juros, candles, EWZ, macro e sentimento já tinham
implementação própria na Cloudflare.

## Fase B (v1054) — aproveita as chaves que já existem

Nada precisa ser cadastrado de novo. O Worker `diario-trader` resolve as chaves assim:

1. **Variáveis do próprio Worker** (as que já estão no painel da Cloudflare);
2. **URL e chave pública do Supabase**: se faltarem no Worker, usa os valores públicos que o app
   já publica em `config.js` (não são segredos);
3. **Chaves de IA** (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`…): se faltarem no Worker,
   busca no **Vault do Supabase** (`rpc ia_chaves`) com a `SUPABASE_SERVICE_ROLE_KEY` que o Worker já
   tem — o mesmo caminho que a Pesquisa usa em produção. As chaves nunca saem do servidor.

| Função | Precisa |
|---|---|
| `analise`, `resumo`, `mesa` | `SUPABASE_SERVICE_ROLE_KEY` no Worker + chave Gemini no Worker **ou** no Vault |
| `revista-ia`, `conhecimento-ia`, `aulas`, `logos`, `series`, `screener` | nada além do que já existe |

Se mesmo assim faltar alguma chave, o Worker responde 503 e o app usa a função antiga do Supabase.
Observação: segredos de outros Workers (ex.: `diario-screeners-quant`) não são visíveis para o
`diario-trader` — a Cloudflare isola segredos por Worker.

## Fase C (v1061) — concluída

| Item | Situação |
|---|---|
| Rotinas agendadas (`rotina-cron`, `check-morning-status`, `email-semana`, `movimentos`, `insiders`, `screeners-*`, `daily-panorama`…) | Rodam nos `triggers.crons` dos Workers `diario-radar`, `diario-trader` e `diario-screeners-quant`. Os 36 jobs do agendador do Supabase estão inativos. |
| Push de notícias/alertas | Envio feito pelo Worker `diario-radar` (VAPID com Web Crypto). |
| `conta` (excluir conta) | No Worker. Antes de apagar o login, `diario-sync` (`POST /v1/conta/excluir`) apaga diário, arquivos e KV do usuário na Cloudflare; se falhar, o login é mantido. |
| `notificar` (inscrever/cancelar/testar push) | Continua no Supabase por escolha: poucas chamadas, só por ação manual. |
| `aulas-voz`, `aulas-visuais`, `inbound-btg-note`, `adrs` (legado) | Dependem de pacotes `npm:` (resvg-wasm, unpdf, fflate, ws); ficam no Supabase até haver necessidade. |

## Fase D (v1062) — o trabalho das rotinas sai do Supabase

Na Fase C só o **horário** das rotinas tinha ido para a Cloudflare: o Worker `diario-radar`
disparava `supabase.co/functions/v1/<nome>` ~600 vezes por dia e o código rodava no Supabase.
Agora o código roda dentro do próprio `diario-radar`:

| Rotina | Frequência | Onde roda |
|---|---|---|
| `notificar` (`tick_leve`, `noticias_urgentes`, `atualizar_calendario`) | a cada 5–15 min (~470/dia) | **Cloudflare** |
| `rotina-cron` (matinal, almoço, tarde, fechamento, jornal) | ~7/dia | **Cloudflare** |
| `movimentos` | a cada 5 min no pregão (~120/dia) | Supabase (em dia agitado passa de 50 chamadas externas por execução, limite do plano gratuito de Workers) |
| `resumo` (tick), `email-semana`, `insiders` | 3/dia e semanais | Supabase |

Como funciona (`cloudflare/diario-radar/funcoes-locais-v1062.mjs`):
- O agendador chama `SELF /v1/fn-local/<nome>` (uma invocação própria, protegida pelo `CRON_SECRET`).
  Se a Cloudflare responder erro ou faltar chave, a **mesma** rotina vai para o Supabase, como antes.
- Mesmo código-fonte de `supabase/functions/<nome>/index.ts`; `npm:web-push` é trocado por
  `webpush-v1062.mjs` (Web Crypto, confere byte a byte com o RFC 8291) e `npm:@supabase/supabase-js@2`
  pelo pacote instalado no Worker (alias no `wrangler.jsonc`).
- Chaves VAPID: as que já estão no D1 (`segredos-v1041`). Nenhuma consulta ao Vault.
- Mercados/agenda/ADRs que as rotinas buscavam em `functions/v1/macro|adrs` vêm do cache público
  do Worker `diario-trader` pela ligação interna `NOTICIAS`.
- Para voltar tudo ao Supabase: variável `FUNCOES_LOCAIS_V1062=0` no Worker `diario-radar`.

No app:
- Removida a leitura de `mercado_cache` (cotações) pelo Terminal a cada 15 min: a tabela está vazia.
- O link do parceiro chama direto a RPC `parceiro_ver` (a função `parceiro-leitura` não existe mais; cada abertura gerava um 404).
- `insiders` (18 kB) e `movimentos` (≈30 linhas, cache de 10 min no aparelho) continuam lidos do Supabase: volume desprezível.

## v1072 — sem reserva no Supabase (decisão do dono do app)

"Não quero nada no Supabase como reserva." A partir da v1072:
- **App** (`src/shared/funcoes-cloudflare-v1042.js`): as funções vão só para os Workers; se o Worker falhar,
  o erro aparece na tela (nada é repetido no Supabase). A **Pesquisa** vai direto ao Worker, sem teste de saúde.
- **Agendador** (`diario-radar`): se a rotina falhar na Cloudflare, a rodada fica como erro em `agenda_runs_v932`
  e a próxima rodada tenta de novo.
- Também saíram do Supabase: `movimentos`, `resumo` (tick), `analise` (pedida pela rotina), `email-semana`,
  `insiders`, `aulas-voz`, `aulas-visuais`, `check-morning-status` e as ações manuais de `notificar`
  (ativar/testar push) — todas no Worker `diario-radar` (`/v1/fn/<nome>` para o app).
- Chamadas de uma função a outra também ficam na Cloudflare (ligações internas `SELF`, `NOTICIAS` e `RADAR`).
- `movimentos`: no plano gratuito cada execução tem até 50 chamadas externas; em dia muito agitado, o que
  não couber fica para a rodada seguinte (5 min depois), porque cada alerta só é marcado como enviado depois de sair.

Ficam no Supabase só **Auth (login) e as tabelas/RPC/Storage (dados)**, mais duas funções que estouram o limite
de processamento do plano gratuito de Workers (10 ms de CPU): `daily-panorama` (desenha a imagem do panorama)
e `inbound-btg-note` (lê o PDF da nota de corretagem). Rodam só quando você usa os atalhos do iPhone
ou abre a imagem do panorama de fim de semana no app.

## Publicação dos Workers

Quem publica os Workers é o **GitHub Actions** (`.github/workflows/cloudflare-*.yml`).
A integração Git da Cloudflare (Workers Builds) do `diario-trader` fica **desligada**
(produção e branches de preview): ela rodava `npm run build`, que não é o build do Worker,
e gerava o aviso de falha "Workers Builds: diario-trader" em cada PR.

Depois que cada função tiver rodado no Worker por alguns dias sem cair para o
Supabase, a função antiga pode ser desligada no painel do Supabase.

## Também nesta etapa
- Fim do teste automático das funções ao abrir **Conta** (≈14 chamadas ao
  Supabase a cada 6 h por aparelho, 6 delas com 404) e da checagem de versão
  no **Início**. O teste segue disponível no botão *Status do sistema*, sem as
  6 funções que já saíram do Supabase.
- Verificado: abrir o Início sem login faz **0** requisições ao Supabase.

## v1151 — contenção do egress residual

Terminal e Estudos compartilham a amostra privada do Profit. O fluxo aproveita
Cloudflare e ponte local, com uma leitura compacta de reserva no Supabase a
cada 15 minutos. Uma ação explícita de atualização pode revalidar após 15 s.
O Início continua sem iniciar essa reserva. A amostra respeita a conta e o
projeto e usa o horário do negócio quando disponível. Séries do BCB e logos
usam o Worker público.

Um HTTP 402 coloca consultas opcionais em espera por 15 minutos por projeto.
O bloqueio anterior de dois minutos para as demais operações e a fila do
Diário conservam o comportamento existente. Se a RPC compacta de Movimentos
Fortes falhar, o Worker preserva os alertas gerais e deixa de ler os diários.

O checkout v1150 já encaminha o Terminal a `/v1/fn/terminal` no Worker.
O Worker carrega a fonte em `supabase/functions/terminal`. O mesmo vale para
outros módulos em `funcoes-v1042.mjs` e `funcoes-locais-v1062.mjs`.
A retirada de uma implantação antiga do Supabase deve preservar esses
arquivos usados no bundle.

A primeira fila de retirada contém `screener`, `screeners-quant`,
`screeners-sync`, `screeners-finnhub`, `screeners-sec`, `screeners-sec-docs`
e `screeners-cvm-docs`. É necessário confirmar as rotas publicadas
(`node scripts/verify-cutover-screeners-v1001.cjs`), uma rodada dos snapshots
e os metadados dos agendamentos antes de excluir cada implantação. Registrar a
revisão reaplicável e testar o substituto após cada retirada. A validação
local sozinha não confirma essas condições. Auth, dados, gatilhos e buckets
ficam fora da retirada de funções.

A escrita legada do Profit ainda alimenta o gatilho do Replay de 1 min.
`daily-panorama` e `inbound-btg-note` ainda têm consumidores diretos.
O corte desses fluxos depende de paridade dos candles e homologação do
processamento de imagens e PDFs, respectivamente.
