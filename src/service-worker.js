/* Cache de uma publicação completa. Arquivos essenciais nunca são atualizados isoladamente. */
const C='diario-v__APP_VERSION__-confiabilidade',CDN='diario-cdn-v__APP_VERSION__',CDN_LIMIT=40;
const APP_VERSION='__APP_VERSION__';
const CORE=["src/shared/tese-mudou-v1840.js","src/shared/analista-setores-v1839.js","src/shared/meus-trades-v1838.js","src/shared/leitura-tecnica-v1845.js","src/shared/acompanha-analise-v1846.js","src/shared/analises-salvas-v1846.js","src/shared/revisao-semana-v1843.js","src/operations/opcao-aberta-v1843.js","src/shared/analista-contas-v1833.js","src/shared/conselho-fontes-v1826.js","src/shared/placar-conselho-v1826.js","src/shared/macro-data-v1818.js","src/market/cenario-macro-v1818.js","src/analysis/ficha-empresa-v1817.js","src/shared/placar-jornal-v1816.js","src/intelligence/placar-jornal-ui-v1816.js","src/shared/pauta-v1815.js","src/studies/aulas-geo-v1806.js","src/shared/aurea-dados-app-v1796.js","src/shared/cor-ativo-v1790.js","src/analysis/ficha-sem-base-v1790.js","src/analysis/mesa-fichas-v1790.js","src/market/calendario-empresas-v1790.js","src/market/topo-grafico-v1776.js","src/market/topo-v1775.js","src/navigation/terminal-cuba-v1762.js","src/shared/setups-livros-v1755.js","src/shared/catalogo-fundamentos-v1754.js","src/analysis/ficha-completa-v1754.js","src/shared/mesas-regras-v1752.js","src/analysis/mesas-tecnicas-ui-v1752.js","src/studies/videoaula-v1742.css","src/operations/fiscal-stop-v1741.js","src/operations/raio-x-opcoes-v1741.js","src/shared/raio-x-v1737.js","src/navigation/terminal-teia-v1735.js","src/navigation/terminal-vivo-v1735.js","src/navigation/terminal-tv-v1734.js","src/navigation/terminal-tensao-v1733.js","src/navigation/terminal-avioes-v1732.js","src/navigation/terminal-montar-v1730.js","src/navigation/terminal-telas-v1730.js","src/navigation/terminal-bbg-pro-v1830.js","src/navigation/terminal-bbg-pro-v1831.js","src/navigation/terminal-novidades-v1730.js","src/operations/forex-lote-v1725.js","src/market/eua-por-dentro-v1724.js","src/studies/videoaula-v1718.js","src/shared/indicadores-grafico-v1715.js","src/shared/grafico-pro-v1715.js","src/shared/historico-leve-v1714.js","src/shared/tabelas-alinhadas-v1711.js","src/shared/radio-editorial-v1710.js","src/market/relogio-ciclo-v1707.js","src/shared/painel-eua-v1707.js","src/shared/preco-justo-eua-v1704.js","src/shared/selo-dados-v1703.js","src/shared/carteiras-modelo-v1703.js","src/analysis/carteiras-modelo-ui-v1703.js","src/shared/painel-fiscal-v1699.js","src/shared/certificado-pdf-v1699.js","src/shared/taxas-registro-v1699.js","src/shared/dados-certificados-v1699.js","src/analysis/ciclo-pring-v1693.js","src/market/marcos-vivo-v1693.js","src/market/bancos-centrais-v1693.js","src/market/proventos-v1695.js","src/shared/ipos-eventos-v1697.js","src/market/ciclo-pring-ui-v1693.js","src/analysis/guia-setor-motor-v1685.js","src/analysis/modelos-setor-v1697.js","src/analysis/guia-setor-v1685.js","src/analysis/rankings-bdr-reit-v1697.js","src/shared/nuvem-economia-v1681.js","src/shared/widget-v1681.js","mercado.css","relatorios-dados.js","fiscal-conferencia.js","dominios.js","runtime-dominios.js","analises-modelo.js","screeners-inteligencia.js","screeners-grafico.js","screeners-top10.js","screeners-relatorio.js","tecnico-engine.js","evidencias-engine.js","tecnico-worker.js","institutional-v781.js","xbrl-periodos.js","feed-contract-v787.js","feed-profit-v788.js","binance-stream-v790.js","feed-finnhub-v791.js","source-health-v793.js","historico-qualidade-v794.js","snapshot-contract-v800.js","backtest-gates-v801.js","economatica-fatos-v795.js","corporate-candles-v792.js","livermore-graficos.js","tecnico-pdf.js","pesquisa-pdf.js","estrategias-canonicas-v1585.js","estrategias-biblioteca.js","research-teses-quant.js","src/analysis/laboratorio-estrategias.js","src/analysis/meus-estudos.js","src/analysis/analista-ia-motor-v1502.js","src/analysis/analista-ia-ui-v1502.js","src/analysis/metricas-eua-v1510.js","src/analysis/biblioteca-fundamentos-v1637.js","src/shared/fichas-completas-v1633.js","src/portfolio/proventos-hoje-v1674.js","src/portfolio/importar-b3-v1697.js","src/shared/grafite-v1674.js","src/shared/hover-cotacao-v1675.js","grafite-v1674.css","src/shared/tecnico-tabela-v1307.js","tecnico-ui.js","analises-plus.js","analises.js","analises.css","organizacao.js","financial-academy-v1659.js","version.js","chunks.js","sync-recovery.js","aulas-recuperacao.js","projeto-2027.js","terminal-bbg.js","modo-simples.js","plano-operacional.js","estudos-mercado-v546.js","mercado-simples-v549.js","melhorias-v550.js","profit-cotacoes-v552.js","tape-live.js","extremos-ui-v1329.js","commodities-ficha-v1555.js","ajustes-v554.js","terminal-comandos.js","terminal-inicio.js","terminal-gp-paineis.js","terminal-mobile-v1109.js","terminal-desktop-v1135.js","terminal-gp-vivo-v1138.js","terminal-bloomberg-v1422.js","terminal-launcher-v1563.js","terminal-funcoes-v1644.js","terminal-pro-v1563.js","terminal-pro-v1563.css","terminal.html","ewz-alertas-v1143.js","mesa-tv-v1244.js","navegacao-simples.js","organizacao-v573.js","index.html","config.js","estudos-modelo.js","tema-claro-v427.css","tema-cedo-v427.js","manifest.webmanifest","icon-192.png","icon-512.png","nucleo-v560.js","camadas-v560.js","validacao-terminal.js","terminal-gestos-seguros.js","terminal-fonte-v533.js","estudos-rolagem-v528.js","acoes-fortes-v529.js","estilo-v560.css","capa-v560.js","relatorio-pdf-v560.js","apple-touch-icon.png","capas-v561.js","jornal-v561.js","mesa-v562.js","ajustes-v564.js","claro-v568.js","mercado-v565.js","cerebro-ia.js","cerebro-estudos.js","knowledge-engine.js","knowledge-worker.js","knowledge-central-ui.js","knowledge-router.js","knowledge-discovery.js","knowledge-evolution.js","historico-fundamentos.js","historico-pdf.js","pdf-logos.js","aula-animada.js","fibo-visual.js","src/shared/sessoes-mercado.js","src/operations/plano-execucao.js","src/shared/memoria-previsao.js","src/shared/barra-contexto.js","src/shared/color-link.js","src/shared/ficha-ativo.js","src/shared/ficha-extras-v1593.js","src/shared/confluencia-inicio.js","src/shared/agenda-ativos.js","src/shared/execucao-v1276.js","src/shared/orcamento-risco-v1276.js","src/shared/selo-dado-v1276.js","src/shared/cripto-mesa-v1277.js","src/shared/grafico-rapido-v1278.js","src/shared/mesas-v1300.js","src/shared/indices-b3-v1301.js","src/shared/macro-global-v1315.js","src/shared/terminal-snapshot-v1571.js","src/shared/dados-saiu-v1316.js","src/shared/preco-justo-v1302.js","src/shared/transicao-tela-v1303.js","src/shared/graficos-proporcionais-v1650.js","src/shared/pulso-cards-v1361.js","src/shared/conselho-catalogo-v1520.js","src/shared/macro-context-engine-v1520.js","src/shared/risk-evidence-hub-v1520.js","src/shared/conselho-debate-v1363.js","src/shared/aurea-investigacao-v1407.js","src/shared/data-recovery-engine-v1409.js","src/shared/schwartz-inteligencia-v1421.js","src/shared/quant-lab-v1363.js","src/shared/fluxo-categorias-v1304.js","src/shared/vol-opcoes-v1305.js","src/shared/dupla-confluencia-v1526.js","src/shared/pdf-kit-v1528.js","src/shared/conselho-multi-v1530.js","src/shared/aurea-ficha-v1767.js","src/shared/livermore-tecnico-v1531.js","src/shared/indicadores-centrais-v1531.js","src/operations/opcoes-mesa-v1518.js","src/analysis/backtest-preco-justo-v1518.js","src/shared/perpetuo-ewz-v1306.js","src/shared/cvm-carteira-v1308.js","src/portfolio/risco-carteira.js","src/portfolio/teses-monitor.js","src/portfolio/radar-eventos.js","src/shared/painel-carteira.js","src/intelligence/estudos-contrato.js","src/intelligence/relacoes.js","src/intelligence/central-ativos.js","src/intelligence/central-conhecimento.js","src/intelligence/central-eventos.js","src/intelligence/central-memoria.js","src/intelligence/radio-hipoteses.js","src/intelligence/contexto-editorial.js","src/intelligence/editorial-estudio-v1501.js","src/intelligence/central-modulos.js","src/intelligence/central-consolidador.js","src/intelligence/central-ui.js","src/intelligence/historico-conceitos.js","src/intelligence/historico-motor.js","src/intelligence/historico-dados.js","src/intelligence/historico-ui.js","src/intelligence/ciclo-economico.js","src/shared/caixa-real-v1496.js","src/intelligence/jornal-editorial.js","src/studies/estudos-visual.js","src/shared/niveis-plano.js","src/shared/ui-base.js","src/shared/ui-momentos.js","src/shared/cotacoes-vivas.js","src/shared/ui-navegacao.js","src/shared/ui-graficos.js","src/shared/ui-rotina.js","src/shared/ui-aurea.js","src/shared/aurea-placar.js","src/intelligence/previsoes-login-v1501.js","src/shared/ponte-versao-v1501.js","src/operations/exness-v1721.js","src/shared/interpretacao-sessao.js","src/shared/cache-publico.js","src/shared/estado-mercado.js","src/shared/preco-unico.js","src/shared/dados-unicos-v1652.js","src/shared/qualidade-dados.js","src/market/sazonalidade-motor.js","src/market/sazonalidade-dados.js","src/market/biblioteca-historica.js","src/shared/mercado-cloudflare-v894.js","src/shared/funcoes-cloudflare-v1042.js","src/shared/diario-d1-espelho.js","src/shared/diario-arquivos-privados-v901.js","src/shared/diario-migracao-v902.js","src/shared/diario-d1-principal-v903.js","src/shared/diario-registros-v913.js","src/shared/liquidez-sistemica-v1221.js","src/shared/inteligencia-integrada.js","src/shared/leitura-mercado.js","src/intelligence/etapa1.js","src/shared/atalhos-iphone.js","src/shared/inteligencia-etapa2-dados.js","src/intelligence/etapa2.js","src/journal/onde-ganho-v1054.js","carteira-cards-v1515.js","mapa-calor-v1599.js","motor-vivo-v1600.js","minervini-sp500-v1628.js","rotas-clima-v1602.js","gex-vanna-charm-v1618.js","itick-vivo-v1605.js","cripto-ficha-v1607.js","osciladores-pro-v1611.js"];
const EXTRA=["pdf-documentos.js","pdf-sans.ttf","pdf-sans-bold.ttf","pdf-serif-bold.ttf","pdf-lib.min.js","fontkit.umd.min.js","fontes-pdf.js","arte.js","cnpi.js","estudos.js","ingles.js","card-colecao-sazonal.jpg","card-halloween-touro.jpg","card-mercados-brasil-eua.jpg","card-natal-touro.jpg","editorial-mercado-v379.jpg"];
const CDN_OK=/^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.(googleapis|gstatic)\.com)\//;
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(C);
  try{await cache.addAll(CORE.map(url=>new Request(url,{cache:'no-cache'})));}
  catch(error){await caches.delete(C);throw error;}
  // Recursos pesados são baixados apenas na primeira utilização.
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const antigas=(await caches.keys()).filter(name=>name.startsWith('diario-v')&&name!==C);
  for(const name of antigas)await caches.delete(name);
  // Atualizações do aplicativo não preservam indefinidamente cópias do CDN de versões antigas.
  for(const name of await caches.keys()){if(name.startsWith('diario-cdn-')&&name!==CDN)await caches.delete(name);}
  await self.clients.claim();
  // Não solicitar atualização da página na primeira instalação.
  if(antigas.length)for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))client.postMessage({novaVersao:1,versao:C});
 })());
});
/*
 * v894 — Roteamento exclusivo de dados PÚBLICOS pela Cloudflare.
 * Somente Edge Functions de dados públicos são interceptadas. Auth, operações,
 * carteiras, notificações, demais funções e dados privados continuam intocados.
 * Não há fallback para a Edge Function de mercado no Supabase.
 * Nunca encaminhar apikey, JWT, cookies ou dados pessoais ao Worker público.
 */
const MERCADO_CF_BASE='https://diario-trader.lucianosilva43567.workers.dev';
const MERCADO_SUPABASE_HOST='vdzwydizostutukppcsj.supabase.co';
const MERCADO_CF_FUNCOES=new Set(['macro','precos','candles','ewz','juros','sentimento','adrs','noticias']);
function mercadoCfValido(funcao,modo,dados){
 if(!dados||typeof dados!=='object'||dados.error||dados.erro)return false;
 if(funcao==='precos')return dados.br&&typeof dados.br==='object'&&dados.us&&typeof dados.us==='object'&&
   (Object.keys(dados.br).length>0||Object.keys(dados.us).length>0);
 if(funcao==='candles')return Array.isArray(dados.candles)&&typeof dados.simbolo==='string';
 if(funcao==='ewz')return Number(dados.spot)>0&&(dados.status==='sem_feed_opcoes'||Array.isArray(dados.vencs));
 if(funcao==='juros')return !!(dados.selic||dados.curva);
 if(funcao==='sentimento')return !!(dados.b3||dados.eua||dados.cripto);
 if(funcao==='adrs'||funcao==='noticias')return Array.isArray(dados.itens);
 if(modo==='agenda')return Array.isArray(dados.eventos);
 if(modo==='painel'||modo==='diag'||modo==='cotacoes')return Array.isArray(dados.itens);
 if(modo==='balancos')return Array.isArray(dados.proximos);
 if(modo==='ranking')return Array.isArray(dados.altas);
 if(modo==='sazonal')return !!dados.mes;
 if(modo==='setores')return 'us' in dados||'br' in dados;
 if(modo==='')return !!(dados.mercados||dados.brasil);
 return true; // outros modos públicos mantêm o contrato JSON do próprio Worker
}
function mercadoCfUrl(funcao,dados){
 const params=new URLSearchParams();
 if(funcao==='precos'){
   const br=Array.isArray(dados.br)?dados.br:[];
   const us=Array.isArray(dados.us)?dados.us:[];
   // O Worker público limita a 40 símbolos por mercado; jamais cortar uma posição.
   if(br.length>40||us.length>40||!br.length&&!us.length)return null;
   params.set('br',br.join(','));params.set('us',us.join(','));
 }else if(funcao==='macro'){
   for(const k of ['modo','aba','semana'])if(dados[k]!=null)params.set(k,String(dados[k]));
 }else if(funcao==='candles'){
   for(const k of ['ativo','sub','intervalo','de','ate','revista'])if(dados[k]!=null)params.set(k,String(dados[k]));
   if(!params.has('ativo'))return null;
 }else if(funcao==='ewz'){
   if(dados.acao&&dados.acao!=='agora')return null;
   if(dados.venc)params.set('venc',String(dados.venc).slice(0,10));
 }else if(funcao==='adrs'){
   const lista=Array.isArray(dados.symbols)?dados.symbols:null;
   if(!lista||!lista.length||lista.length>40||lista.some(t=>!/^[A-Z0-9.^=_:-]{1,24}$/.test(String(t).toUpperCase())))return null;
   params.set('s',[...new Set(lista.map(t=>String(t).toUpperCase()))].join(','));
 }else if(funcao==='juros'||funcao==='sentimento'||funcao==='noticias'){
   if(Object.keys(dados).length)return null;
 }else return null;
 return MERCADO_CF_BASE+'/v1/'+funcao+'?'+params.toString();
}
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='POST')return;
 let url;
 try{url=new URL(req.url)}catch{return}
 if(url.protocol!=='https:'||url.hostname!==MERCADO_SUPABASE_HOST)return;
 const prefix='/functions/v1/';
 if(!url.pathname.startsWith(prefix))return;
 const funcao=url.pathname.slice(prefix.length);
 if(!MERCADO_CF_FUNCOES.has(funcao))return;
 event.respondWith((async()=>{
   let dados;
   try{dados=await req.clone().json()}catch{return Response.json({error:'Payload de mercado inválido',erro:'Payload de mercado inválido',semFallbackSupabase:true},{status:400})}
   if(!dados||typeof dados!=='object'||Array.isArray(dados))return Response.json({error:'Payload de mercado inválido',erro:'Payload de mercado inválido',semFallbackSupabase:true},{status:400});
   const destino=mercadoCfUrl(funcao,dados);
   if(!destino)return Response.json({error:'Consulta pública inválida; nenhuma requisição enviada ao Supabase',erro:'Consulta pública inválida; nenhuma requisição enviada ao Supabase',semFallbackSupabase:true},{status:400});
   try{
     // Request NOVO sem qualquer cabeçalho privado do Supabase.
     const resposta=await fetch(destino,{
       method:'GET',credentials:'omit',mode:'cors',redirect:'error',cache:'default',
       signal:req.signal,headers:{Accept:'application/json'}
     });
     if(resposta.ok){
       const tipo=resposta.headers.get('content-type')||'';
       if(/application\/json/i.test(tipo)){
         const payload=await resposta.clone().json();
         if(mercadoCfValido(funcao,String(dados.modo||''),payload)){
           if(funcao==='noticias')return Response.json({...payload,itens:payload.itens.map(n=>({...n,f:n.f||n.fonte||n.a||'Fonte não indicada'}))});
           return resposta;
         }
       }
     }
   }catch(_){/* Sem fallback ao Supabase para dados de mercado. */}
   return Response.json({error:'Dados públicos indisponíveis na Cloudflare',erro:'Dados públicos indisponíveis na Cloudflare',semFallbackSupabase:true},{status:503,headers:{'Cache-Control':'no-store'}});
 })());
});

self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);
 if(url.origin!==location.origin){
  if(!CDN_OK.test(url.href))return;
  event.respondWith((async()=>{
   const cache=await caches.open(CDN),cached=await cache.match(event.request);
   if(cached)return cached;
   const response=await fetch(event.request);
   // Evita cache infinito de arquivos de terceiros e respeita no-store.
   if(response.ok&&response.type!=='opaque'&&!event.request.headers.has('authorization')&&!/no-store|private/i.test(response.headers.get('cache-control')||'')){
     try{
       await cache.put(event.request,response.clone());
       const keys=await cache.keys();
       for(const old of keys.slice(0,Math.max(0,keys.length-CDN_LIMIT)))await cache.delete(old);
     }catch(_){/* falha por quota nunca bloqueia o recurso online */}
   }
   return response;
  })());return;
 }
 const scope=new URL(self.registration.scope);
 if(!url.pathname.startsWith(scope.pathname))return;
 const path=url.pathname.slice(scope.pathname.length)||'index.html';
 const optional=EXTRA.includes(path)||path.startsWith('assets/');
 const bundled=CORE.includes(path)||optional;
 if(event.request.mode==='navigate'){
  event.respondWith((async()=>{
   const isTerminal=path==='terminal.html';
   const cache=await caches.open(C),offline=await cache.match(isTerminal?'terminal.html':'index.html');
   try{
    const response=await fetch(new Request(event.request,{cache:'no-cache'}));
    // v1690: abrir um arquivo (PDF de curso) não pode cair na página do app sem estilo.
    if(response.ok && !/text\/html/i.test(response.headers.get('content-type')||''))return response;
    if(response.ok && /text\/html/i.test(response.headers.get('content-type')||'')){
     // Só entrega HTML online compatível com os bundles da versão instalada.
     const html=await response.clone().text();
     const ok=isTerminal
      ? html.includes('terminal-pro-v1563.js?v='+APP_VERSION)
      : (html.includes('config.js?v='+APP_VERSION)&&html.includes('nucleo-v560.js?v='+APP_VERSION));
     if(ok)return response;
    }
   }catch{}
   if(/\.pdf$/i.test(path)){
    const arq=await cache.match(new URL(path,scope).href,{ignoreSearch:true});if(arq)return arq;
    return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PDF indisponível</title><body style="font:17px/1.5 system-ui,sans-serif;padding:32px 24px"><p>Sem internet para abrir o PDF agora.</p><p><a href="'+scope.pathname+'" style="display:inline-block;padding:12px 18px;border-radius:12px;border:1px solid #999;color:inherit;text-decoration:none">Voltar ao Diário de Trader</a></p></body></html>',{headers:{'content-type':'text/html; charset=utf-8'}});
   }
   return offline||fetch(event.request);
  })());return;
 }
 if(bundled){
  event.respondWith((async()=>{
   const cache=await caches.open(C),cached=await cache.match(new URL(path,scope).href,{ignoreSearch:true});
   if(cached)return cached;
   // Cache incremental apenas para arquivos opcionais pedidos pelo usuário.
   const response=await fetch(new Request(event.request,{cache:'no-cache'}));
   if(optional&&response.ok)await cache.put(event.request,response.clone());
   return response;
  })());
 }
});
/* Registro local mínimo para confirmar processamento de Push pelo Service Worker.
   Sem manchetes, tokens nem endpoints; apenas horário e tipo. O banco fica no aparelho. */
function pushDiagSalvar(tipo,tag){
 return new Promise(resolve=>{
  if(!('indexedDB' in self))return resolve(false);
  try{
   const r=indexedDB.open('diario-push-diagnostico-v1',1);
   r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('eventos'))r.result.createObjectStore('eventos')};
   r.onerror=()=>resolve(false);
   r.onsuccess=()=>{
    const db=r.result;
    try{
     const tx=db.transaction('eventos','readwrite');
     tx.objectStore('eventos').put({quando:new Date().toISOString(),tag:String(tag||'').slice(0,70)},tipo);
     tx.oncomplete=()=>{db.close();resolve(true)};
     tx.onerror=()=>{db.close();resolve(false)};
     tx.onabort=()=>{db.close();resolve(false)};
    }catch(_){db.close();resolve(false)}
   };
  }catch(_){resolve(false)}
 });
}
/* Notificações push */
self.addEventListener('push',e=>{
 let d={};
 try{d=e.data?e.data.json():{}}catch(_){d={title:'Diário de trader',body:e.data?e.data.text():''}}
 e.waitUntil((async()=>{
  await self.registration.showNotification(d.title||'Diário de trader',{
   body:d.body||'',tag:d.tag||undefined,icon:'icon-192.png',badge:'icon-192.png',data:d.data||{}
  });
  // showNotification resolvido não garante banner visível; registra só o evento processado.
  await pushDiagSalvar('ultimo',d.tag||'');
  // v1501: aviso de Meus Estudos dado pelo servidor; com o app aberto, ele registra sem avisar de novo.
  if(d.data&&d.data.me&&typeof d.data.me==='object'){try{for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))c.postMessage({meDisparo:d.data.me})}catch(_){}}
 })());
});
self.addEventListener('notificationclick',e=>{e.waitUntil(pushDiagSalvar('clique',e.notification.tag||''));e.notification.close();const g=e.notification.data||{},me=g.me&&/^[A-Za-z0-9_-]{1,60}$/.test(String(g.me.estudo||''))?String(g.me.estudo):'',u=new URL(me?'./?me='+encodeURIComponent(me):'./?go='+encodeURIComponent(g.go||'mercado')+(g.r?'&r='+encodeURIComponent(g.r):''),self.registration.scope).href;e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const c=l.find(x=>x.url.startsWith(self.registration.scope));if(c){c.postMessage(me?{meAbrir:me}:{go:g.go||'mercado',r:g.r||''});return c.focus()}return self.clients.openWindow(u)}))});
