import {criarMotorWebResearch} from './schwartz-web-research-v1421.mjs';
import {criarGlobalIntelligenceLayer} from './global-intelligence-layer-v1421.mjs';
import {materialEstudoV1140} from './material-estudo-v1140.mjs';
import {autenticarUsuario} from './auth-jwks-v924.mjs';
import {sintetizarGeminiV1504,pcmDeWavV1504} from './tts-gemini-v1504.mjs';
import {vozAulaV1742,guardarVozV1742} from './voz-aulas-v1742.mjs';
import {provaAureaV1832} from './prova-aurea-v1832.mjs';
import {servePublicSnapshot,refreshBoth,SCREENER_CRON} from './snapshot-cache-v896.mjs';
import {resumoAurea} from './aurea-resumao-v904.mjs';
import {radioAureaV1406} from './aurea-radio-v1406.mjs';
import {aureaImagem} from './aurea-imagem-v1004.mjs';
import {debateV1013} from './aurea-debate-v1013.mjs';
import {investigacaoAureaV1407} from './aurea-investigacao-v1407.mjs';
import {saudeAureaV1831} from './conselho-partes-v1831.mjs';
import {revisarTeseV1439} from './aurea-tese-v1439.mjs';
import {debaterCaixaV1496} from './caixa-debate-v1496.mjs';
import {analisarGraficoV1502} from './analista-grafico-v1502.mjs';
import {estatisticasV932} from './estatisticas-v932.mjs';
import {explicarV932} from './explica-v932.mjs';
import {estudosV932} from './estudos-v932.mjs';
import {diarioIaV933} from './diario-ia-v933.mjs';
import {extrasV936} from './extras-v936.mjs';
import {centralV939} from './central-v939.mjs';
import {economistaV1532} from './economista-v1532.mjs';
import {profitQuotes,ProfitQuotesV947} from './profit-quotes-v947.mjs';
export {ProfitQuotesV947};
// Snapshot público e imutável por janela de cache. Nenhum JWT, carteira ou segredo sai do Worker.
const CACHE_CONTROL='public, max-age=900, s-maxage=1800';
const CORS={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Methods':'GET, OPTIONS',
 'Access-Control-Allow-Headers':'if-none-match, authorization',
 'Access-Control-Expose-Headers':'ETag, X-Screeners-Cache, X-Snapshot-Source',
};
const json=(value,status=200)=>Response.json(value,{status,headers:{...CORS,'Cache-Control':'no-store'}});
function conditional(req,response,hit,policy=CACHE_CONTROL){
 const headers=new Headers(response.headers);
 for(const [key,value] of Object.entries(CORS))headers.set(key,value);
 headers.set('Cache-Control',policy);
 headers.set('X-Screeners-Cache',hit?'HIT':'MISS');
 headers.set('X-Snapshot-Source','cloudflare-edge-public');
 const tag=headers.get('ETag'),cond=req.headers.get('If-None-Match')?.trim();
 if(tag&&cond&&(cond===tag||cond==='W/'+tag))
  return new Response(null,{status:304,headers});
 return new Response(response.body,{status:response.status,headers});
}
// v861 — voz das aulas por IA (Gemini TTS, API oficial) na borda. Texto público da lição → WAV em cache de borda.
// Só gera para quem está logado no app (token Supabase conferido apenas quando não há cache).
const VOZES=new Set(['Charon','Kore','Puck','Fenrir','Aoede','Orus']);
async function sha256Hex(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}
// v1412 — Compactador suave de silêncios PCM16 (elimina pausas artificiais >420ms mantendo respirações naturais de ~300ms).
export function compactarSilenciosPcm16(pcm,rate=24000,opts={}){
 if(!(pcm instanceof Uint8Array)||pcm.length<400)return pcm;
 const sampleRate=Number(rate)>0?Number(rate):24000;
 const maxSilMs=Number(opts.maxSilMs)||420;
 const alvoSilMs=Number(opts.alvoSilMs)||300;
 const bordaMs=Number(opts.bordaMs)||100;
 const limiar=Number(opts.limiar)||260; // amplitude PCM16 (~0.8% full scale)
 const janelaAmostras=Math.max(1,Math.round(sampleRate*0.02)); // blocos de 20ms
 const totalAmostras=Math.floor(pcm.length/2);
 const dv=new DataView(pcm.buffer,pcm.byteOffset,totalAmostras*2);
 const blocos=[];
 for(let i=0;i<totalAmostras;i+=janelaAmostras){
  const fim=Math.min(totalAmostras,i+janelaAmostras);
  let soma=0;
  for(let j=i;j<fim;j++)soma+=Math.abs(dv.getInt16(j*2,true));
  const media=soma/Math.max(1,fim-i);
  blocos.push({ini:i,fim,sil:media<limiar});
 }
 const maxBlocos=Math.max(1,Math.round(maxSilMs/20));
 const alvoBlocos=Math.max(1,Math.round(alvoSilMs/20));
 const bordaBlocos=Math.max(1,Math.round(bordaMs/20));
 const partes=[];
 let i=0;
 while(i<blocos.length){
  if(!blocos[i].sil){partes.push(pcm.subarray(blocos[i].ini*2,blocos[i].fim*2));i++;continue;}
  let j=i;
  while(j<blocos.length&&blocos[j].sil)j++;
  const run=j-i;
  const ehBorda=(i===0||j===blocos.length);
  const manter=ehBorda?Math.min(run,bordaBlocos):(run>maxBlocos?alvoBlocos:run);
  if(manter>0)partes.push(pcm.subarray(blocos[i].ini*2,blocos[i+manter-1].fim*2));
  i=j;
 }
 const totalBytes=partes.reduce((a,x)=>a+x.length,0);
 if(totalBytes>=pcm.length||totalBytes<100)return pcm;
 const out=new Uint8Array(totalBytes);
 let off=0;for(const pt of partes){out.set(pt,off);off+=pt.length;}
 return out;
}
function wav(pcm,rate=24000){const b=new Uint8Array(44+pcm.length),v=new DataView(b.buffer),t=(o,s)=>{for(let i=0;i<s.length;i++)b[o+i]=s.charCodeAt(i)};
 t(0,'RIFF');v.setUint32(4,36+pcm.length,true);t(8,'WAVE');t(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);t(36,'data');v.setUint32(40,pcm.length,true);b.set(pcm,44);return b}
async function geminiTTS(env,texto,voz,estilo='aula'){
 // v1710: só o tom, curto e no campo próprio. Frase de orientação aqui voltaria a ser lida em voz alta.
 const instr={estilo:estilo==='radio'?'confident, conversational, steady news pace':'warm, clear, patient',texto};
 // v1504: modelo antigo desligado pelo Google; tenta os modelos de voz atuais (ver tts-gemini-v1504.mjs).
 const res=await sintetizarGeminiV1504(env,instr,voz);
 if(res.wav){
  const w=pcmDeWavV1504(res.bytes);
  if(w&&w.bits===16&&w.canais===1){const pcm=estilo==='radio'?compactarSilenciosPcm16(w.pcm,w.rate):w.pcm;return wav(pcm,w.rate);}
  return res.bytes;
 }
 const pcmFinal=estilo==='radio'?compactarSilenciosPcm16(res.bytes,res.rate):res.bytes;
 return wav(pcmFinal,res.rate);
}
async function logado(env,req){
 try{return Boolean(await autenticarUsuario(env,req))}catch{return false}
}
/* v1485: limite por conta (Rate Limiting da Cloudflare, sem gravar no KV) para rotas que gastam cota paga
 * de provedores (voz Gemini e pesquisa web). Sem o binding, segue como antes. Devolve o uid ou um Response. */
/* v1485: um motor por isolate (não por pedido), para o cache de 10 min das pesquisas valer entre chamadas. */
let gilAtualV1485=null,motorAtualV1485=null;
function gilV1485(env){if(!gilAtualV1485||gilAtualV1485.env!==env)gilAtualV1485={env,v:criarGlobalIntelligenceLayer({env})};return gilAtualV1485.v}
function motorWebV1485(env){if(!motorAtualV1485||motorAtualV1485.env!==env)motorAtualV1485={env,v:criarMotorWebResearch({env})};return motorAtualV1485.v}
export async function sessaoComLimiteV1485(env,req,binding){
 let uid=null;try{uid=await autenticarUsuario(env,req)}catch{uid=null}
 if(!uid)return null;
 const lim=env?.[binding];
 if(lim&&typeof lim.limit==='function'){
  let ok=true;try{ok=(await lim.limit({key:uid})).success}catch{ok=true}
  if(!ok)return json({ok:false,error:'Muitos pedidos em sequência. Aguarde um minuto e tente de novo.'},429);
 }
 return uid;
}
const screenersWorker={
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(url.pathname==='/v1/profit-quotes')return profitQuotes(request,env);
  if(url.pathname==='/v1/aurea-resumao')return resumoAurea(request,env);
  if(url.pathname==='/v1/aurea-radio')return radioAureaV1406(request,env);
  if(url.pathname==='/v1/aurea-imagem')return aureaImagem(request,env,ctx,{fiis:()=>screenersWorker.fetch(new Request(url.origin+'/v1/fiis'),env,ctx)});
  if(url.pathname==='/v1/aurea-debate')return debateV1013(request,env,{ctx,fiis:()=>screenersWorker.fetch(new Request(url.origin+'/v1/fiis'),env,ctx)});
  if(url.pathname==='/v1/aurea-saude')return saudeAureaV1831(request,env);/* v1831: Saúde da Áurea (rodadas do Conselho, D1) */
  if(url.pathname==='/v1/aurea-investigacao')return investigacaoAureaV1407(request,env,{ctx,fiis:()=>screenersWorker.fetch(new Request(url.origin+'/v1/fiis'),env,ctx)});
  if(url.pathname==='/v1/aurea-tese')return revisarTeseV1439(request,env);/* v1439: Conselho revisa uma tese registrada */
  if(url.pathname==='/v1/caixa-debate')return debaterCaixaV1496(request,env);/* v1496: debate da tese sobre o caixa real (ficha) */
  if(url.pathname==='/v1/analista-grafico')return analisarGraficoV1502(request,env);/* v1502: Áurea e Livermore no gráfico do Técnico */
  if(url.pathname==='/v1/ia-estatisticas')return estatisticasV932(request,env);
  if(url.pathname==='/v1/ia-explica')return explicarV932(request,env);
  if(url.pathname==='/v1/material-estudo')return materialEstudoV1140(request,env);
  if(url.pathname==='/v1/ia-estudos')return estudosV932(request,env);
  if(url.pathname==='/v1/ia-diario')return diarioIaV933(request,env);
  if(url.pathname==='/v1/ia-extras')return extrasV936(request,env);
  if(url.pathname==='/v1/ia-central')return centralV939(request,env);
  if(url.pathname==='/v1/ia-economista')return economistaV1532(request,env);/* v1532: Economista e especialistas do Conselho sem Supabase */
  // v1426 (auditoria 360): as pesquisas web (Schwartz 2.0 e Inteligência Global) são POST com JSON. O OPTIONS
  // geral só libera GET e não libera content-type, então o navegador barrava a chamada e o app caía sempre na
  // reserva. Agora o pré-voo libera POST e as rotas exigem sessão (usam cota de provedores de busca).
  if(url.pathname==='/v1/inteligencia-global'||url.pathname==='/v1/schwartz-pesquisa'){
   if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...CORS,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type, authorization','Access-Control-Max-Age':'86400'}});
   const sess=await sessaoComLimiteV1485(env,request,'PESQUISA_LIMIT');
   if(!sess)return json({ok:false,error:'Entre na sua conta para usar a pesquisa.'},401);
   if(sess instanceof Response)return sess;
  }
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(request.method!=='GET')return json({error:'Somente leitura'},405);
  if(url.pathname==='/health')return json({ok:true,servico:'screeners-edge',sem_dados_privados:true});
  if(url.pathname==='/v1/aurea-prova')return provaAureaV1832(url,env,request,json);
  if(url.pathname==='/v1/voz-aula')return vozAulaV1742(url,env,request,geminiTTS,json);
  if(url.pathname==='/v1/voz'){
   const texto=String(url.searchParams.get('t')||'').replace(/\s+/g,' ').trim(),voz=url.searchParams.get('v')||'Charon',estilo=url.searchParams.get('s')==='radio'?'radio':'aula';
   if([...url.searchParams.keys()].some(k=>!['t','v','s','g'].includes(k))||texto.length<2||texto.length>2500||!VOZES.has(voz))
    return json({error:'Texto ou voz inválidos'},400);
   const cache=caches.default,key=new Request(url.origin+'/v1/voz?k='+(await sha256Hex(estilo+'|'+voz+'|'+texto)).slice(0,40)+'&rev='+(estilo==='radio'?'v1710-radio':'v1710-aula'));
   const hit=await cache.match(key);
   // v1742: a voz que ainda está na borda vai para a fila de guarda; scripts/vozes-aulas.mjs a grava de vez no ramo aulas-voz.
   if(hit){if(estilo==='aula'&&url.searchParams.get('g')==='1')ctx.waitUntil(guardarVozV1742(env,texto,voz,await hit.clone().arrayBuffer()).catch(()=>{}));return hit;}
   if(url.searchParams.get('g')==='1')return json({error:'voz_fora_da_borda'},404);
   if(!env.GEMINI_API_KEY)return json({error:'Voz por IA ainda não configurada na Cloudflare (GEMINI_API_KEY)'},503);
   const sess=await sessaoComLimiteV1485(env,request,'VOZ_LIMIT');
   if(!sess)return json({error:'Entre na conta do app para gerar a voz'},401);
   if(sess instanceof Response)return sess;
   try{
    // v1504: a gravação no cache segue mesmo se o app desistir de esperar; o próximo pedido já toca na hora.
    const hdr={...CORS,'Content-Type':'audio/wav','Cache-Control':'public, max-age=2592000, s-maxage=2592000','X-Snapshot-Source':'gemini-tts-borda'};
    const job=geminiTTS(env,texto,voz,estilo);
    ctx.waitUntil(job.then(a=>cache.put(key,new Response(a,{headers:hdr}))).catch(()=>{}));
    return new Response(await job,{headers:hdr});
   }catch(e){return json({error:'Voz indisponível agora',detalhe:String(e?.message||e).slice(0,120)},503)}
  }
   // v805 — Texto público via Cloudflare com allowlist e sem redirecionamentos.
   if(url.pathname==='/v1/biblioteca-texto'){
     const source=url.searchParams.get('url')||'';
     if([...url.searchParams.keys()].some(k=>k!=='url')||source.length>1000)return json({erro:'URL inválida'},400);
     let target;try{target=new URL(source)}catch{return json({erro:'URL inválida'},400)}
     const host=target.hostname.toLowerCase();
     const allow=['www.cvm.gov.br','cvm.gov.br','www.gov.br','gov.br','www.bcb.gov.br','bcb.gov.br','www.sec.gov','sec.gov','www.federalreserve.gov','federalreserve.gov','www.infomoney.com.br','infomoney.com.br','www.moneytimes.com.br','moneytimes.com.br','www.reuters.com','reuters.com','www.cnbc.com','cnbc.com','www.bloomberglinea.com','bloomberglinea.com'];
     if(target.protocol!=='https:'||target.username||target.password||target.port||!allow.includes(host)||/\\/.test(source))return json({erro:'Fonte não autorizada; cole o texto com permissão'},403);
     const cache=caches.default,cacheKey=new Request(url.toString(),{method:'GET'}),hit=await cache.match(cacheKey);
     if(hit)return hit;
     try{const r=await fetch(target.toString(),{redirect:'manual',headers:{Accept:'text/html,text/plain'},signal:AbortSignal.timeout(10000)});
       const mime=r.headers.get('content-type')||'',bytes=Number(r.headers.get('content-length')||0);
       if(!r.ok||bytes>600000||!/(text\/html|text\/plain)/i.test(mime))return json({erro:'Artigo público não acessível'},422);
       const html=await r.text();if(html.length>600000)return json({erro:'Artigo acima de 600 KB'},413);
       const plain=html.replace(/<(script|style|noscript|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
         .replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|amp|quot|lt|gt);/g,' ').replace(/\s{2,}/g,' ').trim().slice(0,75000);
       if(plain.length<150)return json({erro:'Sem texto público aproveitável'},422);
       const out=Response.json({texto:plain,origem:target.toString(),publico:true},{headers:{...CORS,'Cache-Control':'public,max-age=900,s-maxage=1800'}});
       ctx.waitUntil(cache.put(cacheKey,out.clone()));return out;
     }catch{return json({erro:'Extração indisponível; cole texto autorizado'},503)}
   }


  // v773 — reduzir companyfacts SEC na borda: 1 download oficial, resposta XBRL compacta.
  // Nem Supabase nem cliente baixam JSON volumoso; nenhuma credencial via cache público.
  if(url.pathname==='/v1/sec-xbrl'){
   const cik=url.searchParams.get('cik')||'';
   if([...url.searchParams.keys()].some(k=>k!=='cik')||!/^[0-9]{10}$/.test(cik))
    return json({error:'CIK obrigatório'},400);
   const key=new Request(url.origin+'/v1/sec-xbrl?cik='+cik+'&revision=v858-concepts');
   const cache=caches.default,hit=await cache.match(key);
   if(hit)return conditional(request,hit,true);
   try{
    const urlSec='https://data.sec.gov/api/xbrl/companyfacts/CIK'+cik+'.json';
    const remote=await fetch(urlSec,{headers:{
     'User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)',Accept:'application/json'},
     signal:AbortSignal.timeout(16000)});
    if(remote.status===403||remote.status===429)return json({error:'SEC bloqueada',code:remote.status},503);
    if(!remote.ok)return json({error:'SEC Companyfacts indisponível',code:remote.status},502);
    const length=Number(remote.headers.get('content-length')||0);
    if(length>20000000)return json({error:'Arquivo XBRL acima do limite de borda'},413);
    const raw=await remote.text();
    if(raw.length>20000000)return json({error:'Arquivo XBRL acima do limite de borda'},413);
    const source=JSON.parse(raw);
    if(Number(source?.cik)!==Number(cik)||!source?.facts)return json({error:'CIK/XBRL inválido'},502);
    const concepts={
     'us-gaap':['Assets','AssetsCurrent','LiabilitiesCurrent','StockholdersEquity','Liabilities','CashAndCashEquivalentsAtCarryingValue','LongTermDebtNoncurrent','LongTermDebtCurrent','OperatingIncomeLoss','NetIncomeLoss','Revenues',
      'RevenueFromContractWithCustomerExcludingAssessedTax','RevenueFromContractWithCustomerIncludingAssessedTax',
      'SalesRevenueNet','EarningsPerShareBasic','EarningsPerShareDiluted','WeightedAverageNumberOfDilutedSharesOutstanding','WeightedAverageNumberOfSharesOutstandingBasic','CommonStockSharesOutstanding','PaymentsOfDividends','NetCashProvidedByUsedInOperatingActivities',
      'PaymentsToAcquirePropertyPlantAndEquipment','PaymentsForRepurchaseOfCommonStock','ProceedsFromIssuanceOfCommonStock','PaymentsOfDividendsCommonStock','PaymentsToAcquireProductiveAssets','PaymentsForCapitalImprovements','PaymentsToAcquireOilAndGasPropertyAndEquipment','PaymentsToAcquireOilAndGasProperty'],
     'ifrs-full':['Assets','CurrentAssets','CurrentLiabilities','Equity','EquityAttributableToOwnersOfParent','Liabilities','CashAndCashEquivalents','ProfitLoss','Revenue',
      'RevenueFromContractsWithCustomers','ProfitLossAttributableToOwnersOfParent',
      'BasicEarningsLossPerShare','DilutedEarningsLossPerShare','WeightedAverageShares','CashFlowsFromUsedInOperatingActivities',
      'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities','DividendsPaidClassifiedAsFinancingActivities'],
     'dei':['EntityCommonStockSharesOutstanding']
    };
    const eligible=new Set(['10-K','10-Q','10-K/A','10-Q/A','20-F','40-F','20-F/A','40-F/A']);
    const minimum=new Date(Date.now()-4*366*86400000).toISOString().slice(0,10);
    const today=new Date().toISOString().slice(0,10),facts={};
    for(const [group,tags] of Object.entries(concepts)){
     const result={};
     for(const tag of tags){
      const units=source.facts[group]?.[tag]?.units||{},selected={};
      for(const [unit,rows] of Object.entries(units)){
       const shareTags=new Set(['CommonStockSharesOutstanding','WeightedAverageNumberOfDilutedSharesOutstanding','WeightedAverageNumberOfSharesOutstandingBasic','WeightedAverageShares','EntityCommonStockSharesOutstanding']);
       const epsTags=new Set(['EarningsPerShareBasic','EarningsPerShareDiluted','BasicEarningsLossPerShare','DilutedEarningsLossPerShare']);
       const allowed=shareTags.has(tag)?unit==='shares':epsTags.has(tag)?/^(USD|EUR|CAD|GBP|BRL|CHF|JPY)\/shares$/.test(unit):/^(USD|EUR|CAD|GBP|BRL|CHF|JPY)$/.test(unit);
       if(!allowed||!Array.isArray(rows))continue;
       const valid=rows.filter(r=>eligible.has(String(r.form))&&
        /^\d{4}-\d{2}-\d{2}$/.test(String(r.end||''))&&r.end>=minimum&&r.end<=today&&
        /^\d{4}-\d{2}-\d{2}$/.test(String(r.filed||''))&&r.filed>=r.end&&r.filed<=today&&
        (r.start==null||(/^\d{4}-\d{2}-\d{2}$/.test(String(r.start))&&r.start<=r.end))&&
        /^\d{10}-\d{2}-\d{6}$/.test(String(r.accn||''))&&
        typeof r.val==='number'&&Number.isFinite(r.val));
       valid.sort((a,b)=>b.filed.localeCompare(a.filed)||b.end.localeCompare(a.end));
       const annual=valid.filter(r=>/^(10-K|20-F|40-F)/.test(r.form)).slice(0,16);
       const quarterly=valid.filter(r=>/^(10-Q)/.test(r.form)).slice(0,20);
       const dedup=new Map();
       for(const r of [...annual,...quarterly])dedup.set(r.accn+'|'+r.end+'|'+(r.start||'')+'|'+r.form,{
        accn:r.accn,form:r.form,start:r.start||null,end:r.end,filed:r.filed,val:r.val,
        fy:Number.isInteger(r.fy)?r.fy:null,fp:typeof r.fp==='string'?r.fp.slice(0,4):null,frame:typeof r.frame==='string'?r.frame.slice(0,32):null});
       if(dedup.size)selected[unit]=[...dedup.values()];
      }
      if(Object.keys(selected).length)result[tag]={units:selected};
     }
     if(Object.keys(result).length)facts[group]=result;
    }
    if(!Object.keys(facts).length)return json({error:'Sem conceitos XBRL aceitos (não inferir métricas)'},404);
    const body={cik:Number(cik),entityName:String(source.entityName||'').slice(0,140),facts,
     fonte_oficial:urlSec,transformacao:'sec-xbrl-compact-v782'};
    const out=Response.json(body,{headers:{...CORS,
     'Cache-Control':'public, max-age=43200, s-maxage=43200',
     'X-Screeners-Cache':'MISS','X-Snapshot-Source':'sec-edgar-xbrl-compact',
     ETag:'"xbrl-'+cik+'-'+Date.now()+'"'}});
    ctx.waitUntil(cache.put(key,out.clone()));return conditional(request,out,false);
   }catch{return json({error:'SEC XBRL não confirmado; manter indicadores nulos'},503)}
  }

  // v847 — histórico anual (10 exercícios DFP) de uma companhia, recortado do espelho público CVM no GitHub.
  if(url.pathname==='/v1/cvm-historico'){
   const ticker=(url.searchParams.get('ticker')||'').toUpperCase();
   if([...url.searchParams.keys()].some(k=>k!=='ticker')||!/^[A-Z]{4}\d{1,2}$/.test(ticker))return json({error:'Ticker B3 obrigatório'},400);
   const cache=caches.default,key=new Request(url.origin+'/v1/cvm-historico?ticker='+ticker+'&rev=v847');
   const hit=await cache.match(key);if(hit)return conditional(request,hit,true);
   try{
    const fileKey=new Request(url.origin+'/v1/cvm-historico-arquivo?rev=v847');
    let file=await cache.match(fileKey);
    if(!file){
     const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/cvm-historico.json',{signal:AbortSignal.timeout(15000)});
     if(!r.ok)return json({error:'Histórico CVM ainda não gerado'},503);
     const txt=await r.text();if(txt.length>12_000_000)return json({error:'Histórico CVM acima do limite'},502);
     file=new Response(txt,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=43200'}});
     ctx.waitUntil(cache.put(fileKey,file.clone()));
    }
    const all=await file.json(),cnpj=all?.tickers?.[ticker],emp=cnpj&&all.empresas?.[cnpj];
    if(!emp)return json({error:'Sem histórico CVM para '+ticker},404);
    const body={ok:true,ticker,cnpj,nome:emp.n,setor:emp.s,anos:emp.a,exercicios:all.exercicios,gerado_em:all.gerado_em,fonte:all.fonte,campos:all.campos};
    const out=Response.json(body,{headers:{...CORS,'Cache-Control':'public, max-age=43200, s-maxage=43200','X-Snapshot-Source':'cvm-historico-github',ETag:'"cvmh-'+ticker+'-'+String(all.gerado_em||'').slice(0,10)+'"'}});
    ctx.waitUntil(cache.put(key,out.clone()));return conditional(request,out,false);
   }catch{return json({error:'Histórico CVM não confirmado'},503)}
  }
  // v859 — fundamentos anuais SEC dos EUA (gerados no GitHub Actions), servidos com cache de borda.
  if(url.pathname==='/v1/sec-fundamentos'){
   if([...url.searchParams.keys()].length)return json({error:'Sem parâmetros'},400);
   const cache=caches.default,key=new Request(url.origin+'/v1/sec-fundamentos?rev=v859');
   const hit=await cache.match(key);if(hit)return conditional(request,hit,true);
   try{
    const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/sec-fundamentos.json',{signal:AbortSignal.timeout(15000)});
    if(!r.ok)return json({error:'Fundamentos SEC ainda não gerados'},503);
    const txt=await r.text();if(txt.length>8_000_000)return json({error:'Arquivo SEC acima do limite'},502);
    const all=JSON.parse(txt);if(!all?.tickers||typeof all.tickers!=='object')return json({error:'Formato SEC inválido'},502);
    const out=new Response(txt,{headers:{...CORS,'Content-Type':'application/json','Cache-Control':'public, max-age=21600, s-maxage=21600',
     'X-Snapshot-Source':'sec-fundamentos-github',ETag:'"secf-'+String(all.gerado_em||'').slice(0,16)+'"'}});
    ctx.waitUntil(cache.put(key,out.clone()));return conditional(request,out,false);
   }catch{return json({error:'Fundamentos SEC não confirmados'},503)}
  }
  // v849 — histórico anual (até 10 exercícios) de empresa dos EUA a partir do SEC XBRL Companyfacts (10-K/20-F/40-F).
  if(url.pathname==='/v1/sec-historico'){
   const ticker=(url.searchParams.get('ticker')||'').toUpperCase();
   if([...url.searchParams.keys()].some(k=>k!=='ticker')||!/^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(ticker))return json({error:'Ticker EUA obrigatório'},400);
   const cache=caches.default,key=new Request(url.origin+'/v1/sec-historico?ticker='+ticker+'&rev=v1432');
   const hit=await cache.match(key);if(hit)return conditional(request,hit,true);
   const UA={'User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)',Accept:'application/json'};
   try{
    const mapKey=new Request(url.origin+'/v1/sec-tickers?rev=v849');let mapa=await cache.match(mapKey);
    if(!mapa){const r=await fetch('https://www.sec.gov/files/company_tickers.json',{headers:UA,signal:AbortSignal.timeout(12000)});
     if(!r.ok)return json({error:'Lista de tickers da SEC indisponível'},503);
     const raw=await r.json(),m={};for(const x of Object.values(raw||{}))if(x?.ticker&&x?.cik_str)m[String(x.ticker).toUpperCase()]=String(x.cik_str).padStart(10,'0');
     mapa=new Response(JSON.stringify(m),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=604800'}});ctx.waitUntil(cache.put(mapKey,mapa.clone()));}
    const tab=await mapa.json(),cik=tab[ticker]||tab[ticker.replace('.','-')];
    if(!cik)return json({error:'Ticker não encontrado na SEC'},404);
    const r=await fetch('https://data.sec.gov/api/xbrl/companyfacts/CIK'+cik+'.json',{headers:UA,signal:AbortSignal.timeout(16000)});
    if(!r.ok)return json({error:'SEC Companyfacts indisponível',code:r.status},r.status===404?404:502);
    const txt=await r.text();if(txt.length>40_000_000)return json({error:'Arquivo XBRL acima do limite'},413);
    const src=JSON.parse(txt),F=src?.facts||{},anuais=new Set(['10-K','10-K/A','20-F','20-F/A','40-F','40-F/A']);
    const DIAS=864e5;
    // Valor anual por exercício: duração ~1 ano (fluxos) ou posição no fim do exercício (saldos); vale o arquivo mais recente.
    const serie=(tags,tipo)=>{const out={};
     for(const [grupo,tag] of tags){const units=F[grupo]?.[tag]?.units||{},tagOut={};
      for(const [u,rows] of Object.entries(units)){if(tipo==='acoes'?u!=='shares':!/^(USD|EUR|CAD|GBP|BRL|CHF|JPY|CNY|TWD|KRW|INR|MXN|AUD|SEK|DKK|NOK|ILS|HKD)$/.test(u))continue;
       for(const x of rows||[]){if(!anuais.has(String(x.form))||typeof x.val!=='number'||!/^\d{4}-\d{2}-\d{2}$/.test(String(x.end||'')))continue;
        if(tipo==='fluxo'){if(!x.start)continue;const d=(Date.parse(x.end)-Date.parse(x.start))/DIAS;if(d<330||d>400)continue}
        const ano=Number(String(x.end).slice(0,4)),old=tagOut[ano];
        if(!old||String(x.filed)>old.filed||(String(x.filed)===old.filed&&String(x.end)>old.end))tagOut[ano]={v:x.val,filed:String(x.filed),end:String(x.end),moeda:u}}
      }
      // Empresas trocam de conceito ao longo dos anos (ex.: Revenues → RevenueFromContract...): cada ano usa o primeiro conceito da lista que o tenha.
      for(const [a,val] of Object.entries(tagOut))if(!out[a])out[a]=val;}
     return out};
    const G='us-gaap',I='ifrs-full';
    const campos={
     rec:serie([[G,'Revenues'],[G,'RevenueFromContractWithCustomerExcludingAssessedTax'],[G,'SalesRevenueNet'],[G,'RevenuesNetOfInterestExpense'],[I,'Revenue']],'fluxo'),
     luc:serie([[G,'NetIncomeLoss'],[G,'ProfitLoss'],[I,'ProfitLossAttributableToOwnersOfParent'],[I,'ProfitLoss']],'fluxo'),
     pl:serie([[G,'StockholdersEquity'],[G,'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],[I,'EquityAttributableToOwnersOfParent'],[I,'Equity']],'saldo'),
     at:serie([[G,'Assets'],[I,'Assets']],'saldo'),
     cx:serie([[G,'CashAndCashEquivalentsAtCarryingValue'],[G,'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],[I,'CashAndCashEquivalents']],'saldo'),
     div:serie([[G,'LongTermDebt'],[G,'LongTermDebtNoncurrent'],[I,'Borrowings'],[I,'NoncurrentBorrowings']],'saldo'),
     fco:serie([[G,'NetCashProvidedByUsedInOperatingActivities'],[G,'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],[I,'CashFlowsFromUsedInOperatingActivities']],'fluxo'),
     dvd:serie([[G,'PaymentsOfDividends'],[G,'PaymentsOfDividendsCommonStock'],[I,'DividendsPaidClassifiedAsFinancingActivities']],'fluxo'),
     acoes:serie([[G,'WeightedAverageNumberOfDilutedSharesOutstanding'],[G,'WeightedAverageNumberOfSharesOutstandingBasic'],[I,'WeightedAverageShares']],'acoes')};
    const anosTodos=[...new Set(Object.values(campos).flatMap(o=>Object.keys(o).map(Number)))].sort((a,b)=>a-b).slice(-10),anos={};
    let moeda=null;
    for(const a of anosTodos){const o={};for(const [k,ser] of Object.entries(campos))if(ser[a]){o[k]=Math.round(k==='dvd'?Math.abs(ser[a].v):ser[a].v);if(k==='rec'||k==='luc')moeda=moeda||ser[a].moeda}
     if(o.rec!=null||o.luc!=null||o.pl!=null)anos[a]=o}
    if(Object.keys(anos).length<2)return json({error:'Sem balanços anuais suficientes na SEC'},404);
    const ks=Object.keys(anos);
    const body={ok:true,ticker,cik:Number(cik),nome:String(src.entityName||'').slice(0,140),setor:'',anos,exercicios:[Number(ks[0]),Number(ks[ks.length-1])],moeda:moeda||'USD',
     gerado_em:new Date().toISOString(),fonte:'SEC EDGAR XBRL Companyfacts (10-K/20-F/40-F)',fonte_oficial:'https://data.sec.gov/api/xbrl/companyfacts/CIK'+cik+'.json'};
    const out=Response.json(body,{headers:{...CORS,'Cache-Control':'public, max-age=86400, s-maxage=86400','X-Snapshot-Source':'sec-historico'}});
    ctx.waitUntil(cache.put(key,out.clone()));return conditional(request,out,false);
   }catch{return json({error:'Histórico SEC não confirmado'},503)}
  }
  // v847 — preço mensal de 10 anos com dividendos (Yahoo), para valor de mercado, DY e retorno total.
  if(url.pathname==='/v1/historico-preco'){
   const ticker=(url.searchParams.get('ticker')||'').toUpperCase(),market=url.searchParams.get('market')||'BR';
   if([...url.searchParams.keys()].some(k=>!['ticker','market'].includes(k))||!['BR','US'].includes(market)||
    (market==='BR'&&!/^[A-Z]{4}\d{1,2}$/.test(ticker))||(market==='US'&&!/^[A-Z]{1,5}(?:\.[A-Z])?$/.test(ticker)))return json({error:'Ticker inválido'},400);
   const cache=caches.default,key=new Request(url.origin+'/v1/historico-preco?market='+market+'&ticker='+ticker+'&rev=v850');
   const hit=await cache.match(key);if(hit)return conditional(request,hit,true);
   const symbol=market==='BR'?ticker+'.SA':ticker;
   for(const h of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
    try{
     const r=await fetch('https://'+h+'/v8/finance/chart/'+encodeURIComponent(symbol)+'?range=10y&interval=1mo&events=div&includePrePost=false',{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},signal:AbortSignal.timeout(8000)});
     if(!r.ok)continue;
     const o=await r.json(),sr=o?.chart?.result?.[0],q=sr?.indicators?.quote?.[0],adj=sr?.indicators?.adjclose?.[0]?.adjclose;
     if(!Array.isArray(sr?.timestamp)||!q)continue;
     const meses=sr.timestamp.map((t,i)=>[Number(t),Number(q.close?.[i]),Number(adj?.[i])]).filter(x=>x[0]>0&&x[1]>0).map(x=>[x[0],Math.round(x[1]*10000)/10000,x[2]>0?Math.round(x[2]*10000)/10000:null]);
     const divs=Object.values(sr.events?.dividends||{}).map(d=>[Number(d.date),Number(d.amount)]).filter(d=>d[0]>0&&d[1]>0).sort((a,b)=>a[0]-b[0]);
     if(meses.length<12)continue;
     const out=Response.json({ok:true,ticker,market,moeda:sr.meta?.currency||null,meses,dividendos:divs,fonte:'Yahoo Finance (mensal, 10 anos; dividendos por ação, sujeito a atraso)'},
      {headers:{...CORS,'Cache-Control':'public, max-age=43200, s-maxage=43200','X-Snapshot-Source':'yahoo-historico-mensal'}});
     ctx.waitUntil(cache.put(key,out.clone()));return conditional(request,out,false);
    }catch{}
   }
   return json({error:'Histórico de preço indisponível'},503);
  }
  // v772 — espelhos públicos CVM produzidos semanalmente no GitHub, com cache de borda 24h.
  // Sem CPF, carteira, operações ou dados personalizados, com limites de tamanho e esquema.
  // v876: espelho público do Análises+ (lucro CVM e retornos diários por ticker), cache de 1 h na borda.
  if(url.pathname==='/v1/analises-plus'){
   const key=new Request(url.origin+'/v1/analises-plus'),cache=caches.default,hit=await cache.match(key);
   if(hit)return conditional(request,hit,true);
   try{const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/analises-plus.json',{signal:AbortSignal.timeout(15000)});
    if(!r.ok)return json({error:'Arquivo Análises+ indisponível'},503);
    const txt=await r.text();if(txt.length>3000000)return json({error:'Arquivo acima do limite'},502);
    const d=JSON.parse(txt);if(d?.versao!==1||!d.crescimento||!d.retornos)return json({error:'Esquema inválido'},502);
    const res=new Response(txt,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=3600','access-control-allow-origin':'*'}});
    await cache.put(key,res.clone());return conditional(request,res,false);
   }catch{return json({error:'Falha ao ler Análises+'},502)}
  }
  // v896: espelho público de Fundos Imobiliários (FIIs da B3), cache de 4h na borda.
  if(url.pathname==='/v1/fiis'){
   const key=new Request(url.origin+'/v1/fiis'),cache=caches.default,hit=await cache.match(key);
   if(hit)return conditional(request,hit,true);
   try{
    const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/fiis.json',{signal:AbortSignal.timeout(15000)});
    if(!r.ok)return json({error:'Arquivo de FIIs indisponível'},503);
    const txt=await r.text();if(txt.length>3000000)return json({error:'Arquivo de FIIs acima do limite'},502);
    const d=JSON.parse(txt);if(d?.versao!==1||!Array.isArray(d.rows))return json({error:'Esquema de FIIs inválido'},502);
    const res=new Response(txt,{headers:{...CORS,'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=14400, s-maxage=14400','X-Snapshot-Source':'fiis-github-b3'}});
    ctx.waitUntil(cache.put(key,res.clone()));return conditional(request,res,false);
   }catch{return json({error:'Falha ao ler FIIs'},502)}
  }
  // v914: espelho público do Termômetro Fiscal e Dívida Pública (BCB SGS + Global), cache de 6h na borda.
  if(url.pathname==='/v1/macro-fiscal'){
   const key=new Request(url.origin+'/v1/macro-fiscal'),cache=caches.default,hit=await cache.match(key);
   if(hit)return conditional(request,hit,true);
   try{
    const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-fiscal.json',{signal:AbortSignal.timeout(15000)});
    if(!r.ok)return json({error:'Arquivo Macro-Fiscal indisponível'},503);
    const txt=await r.text();if(txt.length>500000)return json({error:'Arquivo Macro-Fiscal acima do limite'},502);
    const d=JSON.parse(txt);if(!(Number(d?.versao)>=1)||!d.brasil)return json({error:'Esquema Macro-Fiscal inválido'},502);/* v1791: o coletor grava versao 2 desde 02/12; aceitar só 1 deixava a rota em 502 */
    const res=new Response(txt,{headers:{...CORS,'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=21600, s-maxage=21600','X-Snapshot-Source':'macro-fiscal-bcb-github'}});
    ctx.waitUntil(cache.put(key,res.clone()));return conditional(request,res,false);
   }catch{return json({error:'Falha ao ler Macro-Fiscal'},502)}
  }
  if(url.pathname==='/v1/cvm-provas'){
   if([...url.searchParams.keys()].length)return json({error:'Rota sem parâmetros'},400);
   const year=new Date().getUTCFullYear(),key=new Request(url.origin+'/v1/cvm-provas?year='+year);
   const cache=caches.default,hit=await cache.match(key);
   if(hit)return conditional(request,hit,true);
   try{
    const prefix='https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/';
    const [a,b]=await Promise.all([
     fetch(prefix+'cvm-emissores-'+year+'.json',{signal:AbortSignal.timeout(12000)}),
     fetch(prefix+'cvm-dre-'+year+'.json',{signal:AbortSignal.timeout(12000)})
    ]);
    if(!a.ok||!b.ok)return json({error:'Espelhos oficiais CVM indisponíveis'},503);
    const [idx,docs]=await Promise.all([a.text(),b.text()]);
    if(idx.length>950000||docs.length>1900000)return json({error:'Espelho CVM acima do limite'},502);
    const issuers=JSON.parse(idx),filings=JSON.parse(docs);
    const fresh=x=>x?.versao===1&&x?.ano===year&&
      Number.isFinite(Date.parse(x.gerado_em))&&Date.now()-Date.parse(x.gerado_em)<14*86400000;
    if(!fresh(issuers)||!fresh(filings)||!Array.isArray(issuers.emissores)||!Array.isArray(filings.documentos)||
     issuers.emissores.length<100||filings.documentos.length<100)return json({error:'Espelhos CVM desatualizados'},503);
    const result=Response.json({ok:true,ano:year,emissores:issuers.emissores,documentos:filings.documentos,
     gerado_em:issuers.gerado_em,fonte:'CVM Cadastro / ITR / DFP / DRE; somente dados públicos'},{
     headers:{...CORS,'Cache-Control':'public, max-age=86400, s-maxage=86400','X-Snapshot-Source':'cvm-github-oficial'}});
    ctx.waitUntil(cache.put(key,result.clone()));return conditional(request,result,false);
   }catch{return json({error:'Índice CVM não confirmado'},503)}
  }

  // Metadados documentais oficiais: a borda SEC é pública e não usa Supabase nem credenciais.
  if(url.pathname==='/v1/sec-documento'){
   const cik=url.searchParams.get('cik')||'';
   if([...url.searchParams.keys()].some(k=>k!=='cik')||!/^[0-9]{10}$/.test(cik))
    return json({error:'CIK de 10 dígitos obrigatório'},400);
   const key=new Request(url.origin+'/v1/sec-documento?cik='+cik+'&revision=v771');
   const cache=caches.default,hit=await cache.match(key);
   if(hit)return conditional(request,hit,true);
   try{
    const source='https://data.sec.gov/submissions/CIK'+cik+'.json';
    const response=await fetch(source,{headers:{
     'User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)',
     Accept:'application/json'},signal:AbortSignal.timeout(11000)});
    if(response.status===403||response.status===429)
     return json({error:'SEC temporariamente bloqueada',code:response.status},503);
    if(!response.ok)return json({error:'Documento SEC indisponível',code:response.status},response.status===404?404:502);
    const data=await response.json();
    if(String(Number(data?.cik))!==String(Number(cik)))return json({error:'CIK divergente da fonte'},502);
    const r=data?.filings?.recent||{},forms=new Set(['10-K','10-Q','10-K/A','10-Q/A','20-F','40-F','20-F/A','40-F/A']);
    const today=new Date().toISOString().slice(0,10),docs=[];
    for(let i=0;i<(Array.isArray(r.form)?r.form.length:0);i++){
     const form=String(r.form[i]||''),reportDate=String(r.reportDate?.[i]||''),
      filingDate=String(r.filingDate?.[i]||''),accessionNumber=String(r.accessionNumber?.[i]||'');
     if(!forms.has(form)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(reportDate)||
       !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(filingDate)||
       !/^[0-9]{10}-[0-9]{2}-[0-9]{6}$/.test(accessionNumber)||
       reportDate>today||filingDate>today||filingDate<reportDate)continue;
     const primary=String(r.primaryDocument?.[i]||'');
     const base='https://www.sec.gov/Archives/edgar/data/'+Number(cik)+'/'+accessionNumber.replaceAll('-','')+'/';
     docs.push({form,reportDate,filingDate,accessionNumber,
      documentUrl:base+(/^[A-Za-z0-9._-]{1,150}$/.test(primary)?primary:''),
      sourceUrl:source});
    }
    docs.sort((a,b)=>b.reportDate.localeCompare(a.reportDate)||b.filingDate.localeCompare(a.filingDate));
    if(!docs.length)return json({ok:false,cik,reason:'Sem documento/competência verificáveis em filings.recent'},404);
    const value={ok:true,cik,...docs[0],model:'sec-submissions-v771'};
    const out=Response.json(value,{headers:{...CORS,
     'Cache-Control':'public, max-age=86400, s-maxage=86400',
     'X-Screeners-Cache':'MISS','X-Snapshot-Source':'sec-edgar-official',
     ETag:'"sec-'+docs[0].accessionNumber+'-'+docs[0].reportDate+'"'}});
    ctx.waitUntil(cache.put(key,out.clone()));
    return conditional(request,out,false);
   }catch{return json({error:'SEC indisponível; sem documentos presumidos'},503)}
  }

  // v762 — candles técnicos: cache compartilhado na borda, ZERO consultas ao PostgreSQL.
  // Símbolos e intervalos fechados impedem proxy aberto, SSRF e varredura arbitrária.
  if(url.pathname==='/v1/tecnico-candles'){
   const ticker=(url.searchParams.get('ticker')||'').toUpperCase();
   const market=url.searchParams.get('market'),tf=url.searchParams.get('tf');
   if(!['BR','US','CRYPTO'].includes(market)||!['1d','1h','15m'].includes(tf)||
      [...url.searchParams.keys()].some(x=>!['ticker','market','tf'].includes(x))||
      !/^[A-Z0-9.-]{2,12}$/.test(ticker)||
      (market==='BR'&&ticker!=='IBOV'&&!/^[A-Z][A-Z0-9]{2}[A-Z]\d{1,2}$/.test(ticker))||
      (market==='US'&&!/^[A-Z]{1,5}(?:\.[A-Z])?$/.test(ticker))||
      (market==='CRYPTO'&&!/^(BTC|ETH|SOL|XRP|BNB|ADA|DOGE|LINK|AVAX|DOT|LTC|BCH|UNI|TRX|XLM|ATOM|NEAR|APT|SUI|TON)USDT$/.test(ticker)))
     return json({error:'Símbolo/intervalo não autorizado'},400);
   const key=new Request(url.origin+'/v1/tecnico-candles?market='+market+'&tf='+tf+'&ticker='+ticker+(tf==='1d'?'&revision=v779-adjusted':''));
   const cache=caches.default;
   const found=await cache.match(key);
   // Para os candles, 15m/1h precisam de TTL menor que o snapshot fundamentalista.
   if(found){
    const response=conditional(request,found,true);
    const headers=new Headers(response.headers);
    headers.set('Cache-Control',tf==='1d'?'public, max-age=900, s-maxage=900':'public, max-age=300, s-maxage=300');
    headers.set('X-Snapshot-Source','cloudflare-edge-candles');
    return new Response(response.body,{status:response.status,headers});
   }
   const interval=tf==='1d'?'1d':tf==='1h'?'60m':'15m';
   const range=tf==='1d'?'2y':tf==='1h'?'3mo':'1mo';
   const symbol=market==='BR'?(ticker==='IBOV'?'^BVSP':ticker+'.SA'):market==='US'&&ticker==='SPX'?'^GSPC':ticker;
   let items=[],source='',adjustedSeries=null;
   try{
    if(market==='CRYPTO'){
     // Binance pode devolver HTTP 451 em algumas regiões Cloudflare.
     // Usar apenas candles OHLCV públicos de mercado à vista, sem preços inventados.
     const rangeBin=tf==='1d'?'1d':tf==='1h'?'1h':'15m';
     const bybitInterval=tf==='1d'?'D':tf==='1h'?'60':'15';
     const okxInterval=tf==='1d'?'1D':tf==='1h'?'1H':'15m';
     const sources=[
      {name:'Binance Klines',url:'https://data-api.binance.vision/api/v3/klines?symbol='+ticker+'&interval='+rangeBin+'&limit=750',
       parse:b=>Array.isArray(b)?b.map(x=>[Math.floor(Number(x[0])/1000),Number(x[1]),Number(x[2]),Number(x[3]),Number(x[4]),Number(x[5])]):[]},
      {name:'Binance Klines',url:'https://api.binance.com/api/v3/klines?symbol='+ticker+'&interval='+rangeBin+'&limit=750',
       parse:b=>Array.isArray(b)?b.map(x=>[Math.floor(Number(x[0])/1000),Number(x[1]),Number(x[2]),Number(x[3]),Number(x[4]),Number(x[5])]):[]},
      {name:'Bybit Spot Klines',url:'https://api.bybit.com/v5/market/kline?category=spot&symbol='+ticker+'&interval='+bybitInterval+'&limit=750',
       parse:b=>b?.retCode===0&&Array.isArray(b.result?.list)?b.result.list.map(x=>[Math.floor(Number(x[0])/1000),Number(x[1]),Number(x[2]),Number(x[3]),Number(x[4]),Number(x[5])]):[]},
      {name:'OKX Spot Klines',url:'https://www.okx.com/api/v5/market/history-candles?instId='+ticker.replace(/USDT$/,'-USDT')+'&bar='+okxInterval+'&limit=300',
       parse:b=>b?.code==='0'&&Array.isArray(b.data)?b.data.map(x=>[Math.floor(Number(x[0])/1000),Number(x[1]),Number(x[2]),Number(x[3]),Number(x[4]),Number(x[5])]):[]},
      {name:'Kraken Spot OHLC (USDT)',url:'https://api.kraken.com/0/public/OHLC?pair='+ticker.replace(/^BTC/,'XBT')+'&interval='+(tf==='1d'?'1440':tf==='1h'?'60':'15'),
       parse:b=>Array.isArray(b?.error)&&!b.error.length&&b?.result?
        Object.entries(b.result).filter(([k,v])=>k!=='last'&&Array.isArray(v)).flatMap(([,rows])=>rows.map(x=>[Number(x[0]),Number(x[1]),Number(x[2]),Number(x[3]),Number(x[4]),Number(x[6])])):[]},
      {name:'MEXC Spot Klines (USDT)',url:'https://api.mexc.com/api/v3/klines?symbol='+ticker+'&interval='+rangeBin+'&limit=750',
       parse:b=>Array.isArray(b)?b.map(x=>[Math.floor(Number(x[0])/1000),Number(x[1]),Number(x[2]),Number(x[3]),Number(x[4]),Number(x[5])]):[]}
     ];
     const errors=[];
     // Séries diárias <400 barras não suportam o aquecimento/RS deste motor. 
     // Não encerrar na primeira API OKX com apenas 300 barras: tentar Kraken/MEXC.
     const minimumSourceBars=tf==='1d'?401:210;
     for(const provider of sources){
      try{
       const resp=await fetch(provider.url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});
       if(!resp.ok){errors.push(provider.name+' HTTP '+resp.status);continue}
       const data=provider.parse(await resp.json()).filter(x=>x.every(Number.isFinite)&&x[0]>0&&x[1]>0&&x[4]>0&&x[2]>=Math.max(x[1],x[4])&&x[3]>0&&x[3]<=Math.min(x[1],x[4])&&x[5]>=0);
       if(data.length<minimumSourceBars){errors.push(provider.name+' histórico incompleto ('+data.length+'/'+minimumSourceBars+')');continue}
       items=data.sort((a,b)=>a[0]-b[0]).slice(-600);
       source=provider.name;
       break;
      }catch{errors.push(provider.name+' indisponível')}
     }
     if(!source)throw Error('Cripto sem OHLCV confiável: '+errors.join('; '));
    }else{
     // Yahoo Chart pode bloquear a borda: recorrer somente a OHLCV verdadeiro.
     const attempts=[];
     const validRows=a=>Array.isArray(a)?a.filter(x=>x.every(Number.isFinite)&&x[0]>0&&x[1]>0&&x[4]>0&&x[2]>=Math.max(x[1],x[4])&&x[3]>0&&x[3]<=Math.min(x[1],x[4])&&x[5]>=0):[];
     for(const h of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
      try{
       const u='https://'+h+'/v8/finance/chart/'+encodeURIComponent(symbol)+'?range='+range+'&interval='+interval+'&includePrePost=false';
       // v1110: sem User-Agent o Yahoo devolve 429 para a borda (era a causa dos 155 indisponíveis no Research).
       const response=await fetch(u,{headers:{Accept:'application/json','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(7000)});
       if(!response.ok){attempts.push('Yahoo '+response.status);continue}
       const obj=await response.json(),series=obj?.chart?.result?.[0],q=series?.indicators?.quote?.[0];
       if(!Array.isArray(series?.timestamp)||!q)continue;
       const candidate=validRows(series.timestamp.map((t,i)=>[Number(t),Number(q.open?.[i]),Number(q.high?.[i]),Number(q.low?.[i]),Number(q.close?.[i]),Number(q.volume?.[i])]));
       if(candidate.length>=210){
        items=candidate;source='Yahoo Finance Chart (histórico, sujeito a atraso)';
        // Série paralela ajustada para ESTUDO: preços executáveis e gráfico continuam nominais.
        // Ajuste adjclose/close vem do Yahoo; volume não é ajustado e NÃO é certificado por corretora.
        const adj=series.indicators?.adjclose?.[0]?.adjclose;
        if(tf==='1d'&&Array.isArray(adj)&&adj.length===series.timestamp.length){
         const adjusted=validRows(series.timestamp.map((t,i)=>{
          const close=Number(q.close?.[i]),adjustedClose=Number(adj[i]),
           factor=close>0&&adjustedClose>0?adjustedClose/close:NaN;
          return [Number(t),Number(q.open?.[i])*factor,Number(q.high?.[i])*factor,
           Number(q.low?.[i])*factor,adjustedClose,Number(q.volume?.[i])];
         }));
         if(adjusted.length===candidate.length)adjustedSeries=new Map(adjusted.map(x=>[x[0],x]));
        }
        break;
       }
       attempts.push('Yahoo histórico insuficiente');
      }catch{attempts.push('Yahoo indisponível')}
     }
     if(!source&&market==='BR'){
      try{
       // Apenas tickers liberados sem chave pela brapi.
       if(['PETR4','VALE3','ITUB4','MGLU3'].includes(ticker)){
        const r=await fetch('https://brapi.dev/api/quote/'+ticker+'?range='+range+'&interval='+interval,
         {headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});
        if(!r.ok){attempts.push('brapi HTTP '+r.status)}
        else{
         const obj=await r.json(),data=obj?.results?.[0],history=data?.historicalDataPrice||data?.data?.historicalDataPrice||[];
         const candidate=validRows(history.map(v=>[Number(v.date),Number(v.open),Number(v.high),Number(v.low),Number(v.close),Number(v.volume)]));
         if(candidate.length>=210){items=candidate;source='brapi.dev OHLCV (histórico, sujeito a atraso)'}
         else attempts.push('brapi histórico insuficiente');
        }
       }
      }catch{attempts.push('brapi indisponível')}
     }
     if(!source&&market==='US'&&tf==='1d'&&ticker!=='SPX'){
      try{
       // Nasdaq publica EOD de ações; não converter EOD em intraday fictício.
       const startDay=new Date(Date.now()-730*86400000).toISOString().slice(0,10),endDay=new Date().toISOString().slice(0,10);
       const u='https://api.nasdaq.com/api/quote/'+encodeURIComponent(ticker)+'/historical?assetclass=stocks&fromdate='+startDay+'&todate='+endDay+'&limit=750';
       const r=await fetch(u,{headers:{Accept:'application/json','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(9000)});
       if(!r.ok)attempts.push('Nasdaq HTTP '+r.status);
       else{
        const obj=await r.json(),history=obj?.data?.tradesTable?.rows||obj?.data?.rows||[];
        const n=x=>Number(String(x??'').replace(/[$,]/g,''));
        const candidate=validRows(history.map(v=>[Math.floor(new Date(v.date).getTime()/1000),n(v.open),n(v.high),n(v.low),n(v.close),n(v.volume)]));
        if(candidate.length>=210){items=candidate;source='Nasdaq EOD (histórico diário, sujeito a atraso)'}
        else attempts.push('Nasdaq histórico insuficiente: '+candidate.length+' barras');
       }
      }catch{attempts.push('Nasdaq indisponível')}
     }
     if(!source)throw Error('Ações sem OHLCV suficiente: '+attempts.slice(0,5).join('; '));
    }
    items=items.filter(x=>x.every(Number.isFinite)&&x[0]>0&&x[1]>0&&x[4]>0&&x[2]>=Math.max(x[1],x[4])&&x[3]>0&&x[3]<=Math.min(x[1],x[4])&&x[5]>=0)
      .sort((a,b)=>a[0]-b[0])
      .filter((x,i,a)=>i===0||x[0]!==a[i-1][0]).slice(-600);
    // Apenas barras fechadas e verificadas: nunca promover médias com candles parciais.
     const barSeconds=tf==='1d'?86400:tf==='1h'?3600:900;
     const nowSeconds=Math.floor(Date.now()/1000);
     // v1272: o candle diário de B3/EUA tem carimbo na abertura (13:00/14:30 UTC); exigir 24 h depois da
     // abertura atrasava o técnico em um pregão inteiro. O dia fecha às 21:30 UTC (B3 encerra 18:00 BRT,
     // NY 16:00 ET = 21:00 UTC no inverno). Cripto continua com 24 h a partir da abertura 00:00 UTC.
     const fechouDia=x=>Math.floor(x[0]/86400)*86400+21.5*3600<=nowSeconds;
     items=items.filter(x=>tf==='1d'&&market!=='CRYPTO'?fechouDia(x):x[0]+barSeconds<=nowSeconds);
     if(items.length<250)return json({error:'Não confirmado / Não calculável — menos de 250 barras completas',candles:items.length},422);
     // RS e backtest precisam mais que 252 barras de aquecimento. Histórico incompleto permanece N/D.
     if(tf==='1d'&&items.length<400)return json({error:'Histórico diário menor que 400 barras; RS/backtest não certificado',candles:items.length},422);
     const adjustedCandles=tf==='1d'&&adjustedSeries?
      items.map(x=>adjustedSeries.get(x[0])).filter(Boolean):null;
     const adjustedReady=Array.isArray(adjustedCandles)&&adjustedCandles.length===items.length;
     const lastAsOf=items.at(-1)[0],maxLagDays=tf==='1d'?(market==='CRYPTO'?2:7):(market==='CRYPTO'?1:5);
     if(lastAsOf>nowSeconds||nowSeconds-lastAsOf>maxLagDays*86400)
      return json({error:'Não confirmado / Não calculável — barras desatualizadas',as_of:new Date(lastAsOf*1000).toISOString()},503);
    const ttl=tf==='1d'?900:300;
    const response=Response.json({ok:true,ticker,market,tf,source,fetchedAt:new Date().toISOString(),as_of:new Date(items.at(-1)[0]*1000).toISOString(),candles:items,
      adjustedCandles:adjustedReady?adjustedCandles:null,
      adjustmentBasis:adjustedReady?'Yahoo adjclose/close; volume não ajustado; exploratório':null,
      adjustedVerified:false},
      {headers:{'Cache-Control':'public, max-age='+ttl+', s-maxage='+ttl}});
    ctx.waitUntil(cache.put(key,response.clone()));
    const out=conditional(request,response,false);
    const headers=new Headers(out.headers);
    headers.set('Cache-Control','public, max-age='+ttl+', s-maxage='+ttl);
    headers.set('X-Snapshot-Source','cloudflare-edge-candles');
    return new Response(out.body,{status:out.status,headers});
   }catch(e){return json({error:String(e.message||e).slice(0,120)},502)}
  }

  if(url.pathname==='/v1/inteligencia-global'){
   if(request.method!=='GET'&&request.method!=='POST')return json({error:'Método não permitido'},405);
   try{
    const body=request.method==='POST'?await request.json().catch(()=>({})):{};
    const q=String(body.pergunta||body.q||url.searchParams.get('q')||'').trim().slice(0,500);
    const ativo=String(body.ativo||url.searchParams.get('ativo')||'').trim().toUpperCase().slice(0,12)||undefined;
    const agente=String(body.agente||url.searchParams.get('agente')||'aurea').trim().toLowerCase().slice(0,24);
    const modo=String(body.modo||url.searchParams.get('modo')||'agente').trim().toLowerCase();
    if(!q&&!ativo)return json({error:'Informe pergunta (q) ou ativo'},400);
    const gil=gilV1485(env);
    const rel=modo==='conselho'
      ? await gil.coordenarInvestigacaoAurea(q||`${ativo} análise completa`,{ativo,especialistas:Array.isArray(body.especialistas)?body.especialistas:undefined,signal:AbortSignal.timeout(18000)})
      : await gil.pesquisarComoAgente(agente,q||`${ativo} notícias fatos relevantes`,{ativo,forcarNovaPesquisa:Boolean(body.forcarNovaPesquisa),signal:AbortSignal.timeout(15000)});
    return json({ok:true,...rel},200);
   }catch(e){return json({ok:false,error:String(e?.message||e).slice(0,140)},502)}
  }
  if(url.pathname==='/v1/schwartz-pesquisa'){
   if(request.method!=='GET'&&request.method!=='POST')return json({error:'Método não permitido'},405);
   try{
    const body=request.method==='POST'?await request.json().catch(()=>({})):{};
    const q=String(body.pergunta||body.q||url.searchParams.get('q')||'').trim().slice(0,500);
    const ativo=String(body.ativo||url.searchParams.get('ativo')||'').trim().toUpperCase().slice(0,12)||undefined;
    if(!q&&!ativo)return json({error:'Informe pergunta (q) ou ativo'},400);
    const motor=motorWebV1485(env);
    const rel=await motor.investigar(q||`${ativo} notícias fatos relevantes`,{ativo,signal:AbortSignal.timeout(15000)});
    return json({ok:true,...rel},200);
   }catch(e){return json({ok:false,error:String(e?.message||e).slice(0,140)},502)}
  }
  if(url.pathname==='/v1/screeners')return servePublicSnapshot(request,env,ctx);
  return json({error:'Rota nao encontrada'},404);
 },
 async scheduled(controller,env){
  if(controller.cron!==SCREENER_CRON)return;
  await refreshBoth(env);
 }
};

export default screenersWorker;
