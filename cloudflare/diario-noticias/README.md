# Cloudflare Workers — piloto de notícias públicas (v731)

**Estado:** código preparado no GitHub, mas não implantado nem ligado ao aplicativo. Não altera Supabase, Jornal clássico, Push, carteira nem operações.

O Worker coleta somente manchetes públicas de InfoMoney, Money Times e CNBC e categoriza petróleo, minério, ações e política econômica. Responde em GET /health e GET /v1/noticias. Usa um cron a cada 2 minutos (UTC), controlado em horário de Brasília: coleta a cada 2 minutos entre 09:00–17:59 de segunda a sexta e a cada 10 minutos fora desse período.

Armazena apenas um snapshot compacto por ciclo no KV. Se todas as fontes falharem, preserva a última coleta boa. Informa desatualização acima de 15 minutos. Não transmite cotações, não gera IA/PDF nem consulta dados privados.

## Passos para ativar

1. Criar ou conectar a conta Cloudflare Workers no plano Free.
2. A configuração wrangler.jsonc usa a binding NEWS_CACHE sem ID. O Wrangler atual cria automaticamente o namespace KV no primeiro deploy autenticado. Verifique o recurso criado no painel Cloudflare.
3. Conferir ALLOWED_ORIGIN e definir a origem exata do PWA (sem caminho). Não incluir chaves ou segredos no repositório.
4. No Cloudflare Workers & Pages, conectar o repositório GitHub na pasta cloudflare/diario-noticias ou executar `npx wrangler deploy --config cloudflare/diario-noticias/wrangler.jsonc` na raiz autenticada. A criação do KV é automática; verificar GET /health, aguardar uma coleta e consultar GET /v1/noticias.
5. Medir 72h de CPU, KV, latência, erros de fontes e cota de requisições. O limite de CPU da oferta Free é 10 ms por execução.
6. Só depois integrar a consulta opcional ao app com fallback atual. Não duplicar notificações: o envio de Push continua no Supabase.

## Cotas previstas para este piloto isolado

Até 720 eventos agendados por dia, com aproximadamente 360 coletas e gravações KV/dia. Workers Free inclui até 100 mil requisições/dia e Workers KV Free até 1.000 gravações/dia (os limites são por conta e podem incluir outros projetos).

## Testes e cuidados

Na raiz do repositório: node --test tests/cloudflare-noticias.test.cjs, ou npm test. Este piloto não reativa nenhum dos 20 crons legados. Fontes RSS podem atrasar, ficar indisponíveis ou limitar acesso; a coleta não equivale a dados profissionais de mercado em tempo real.

## Integração Cloudflare com root directory "/"

No Cloudflare, se o GitHub está conectado com **Root directory /**, **Build command npm run build** e **Deploy command npx wrangler deploy**, a configuração espelho na raiz (wrangler.jsonc) aponta diretamente para cloudflare/diario-noticias/producao-snapshot-v894.mjs (o Worker publicado; os módulos antigos index.mjs e vizinhos foram removidos na v1501). Não implanta o aplicativo todo como Worker: a versão do site permanece no GitHub Pages.

O painel Cloudflare conectado mostra o projeto **diario-trader** e a URL **diario-trader.lucianosilva43567.workers.dev**. As configurações Wrangler da raiz e da subpasta usam esse mesmo nome. O nome precisa coincidir com o Workers Builds conectado; manter o site GitHub Pages separado. Após a primeira implantação, confirme o endereço workers.dev e os caminhos /health e /v1/noticias. O cache KV será criado por auto-provisionamento do Wrangler atual, sujeito à configuração e às permissões da conta.

Se preferir evitar recompilar o site em cada deploy Cloudflare, ajuste no painel: Root directory cloudflare/diario-noticias, Build command em branco, Deploy command npx wrangler deploy. A configuração específica da subpasta permanecerá disponível.

## Correção v734 — nome do Worker existente

O print do painel Cloudflare mostrou que o projeto conectado se chama `diario-trader`, não `diario-trader-noticias`. A raiz e a configuração da subpasta foram alinhadas para `diario-trader`. Isto corrige a correspondência exigida por Workers Builds, sem redirecionar o frontend do Diário. A confirmação final da implantação depende de `https://diario-trader.lucianosilva43567.workers.dev/health` responder JSON com `ok: true` e `/v1/noticias` fornecer cache não vazio após o cron. Não interpretar o status `Ready` isoladamente como prova dessas respostas.
