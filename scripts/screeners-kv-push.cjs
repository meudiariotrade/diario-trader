#!/usr/bin/env node
/* v1135 — Publica os snapshots públicos do Screener direto no KV da Cloudflare (mesmo formato do CRON do Worker).
 * Motivo: o CRON do Worker baixava do raw.githubusercontent e parou de atualizar (KV parado em 24/11, app mostrava
 * "Base 23/11"). Só dados públicos; validação igual à do Worker; nada de Supabase. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=process.env.SCREENERS_OUTPUT_DIR||'.screeners-output';
const token=process.env.CF_TOKEN,account=process.env.CF_ACCOUNT,ns=process.env.CF_KV_NAMESPACE||'c45b613114fa42d1bf886eca5c1894de';
const FRESH_MS=12*3600000,KV_TTL=604800;
function valida(data,m){
 if(data?.ok!==true||data?.market!==m||data?.universe_complete!==true||data?.pipeline_origin!=='github-actions-public'||
  !Array.isArray(data.universe_rows)||!data.universe_rows.length||!Array.isArray(data.rows)||!data.last_update||
  data.top10!==undefined||data.user_id!==undefined||data.owned!==undefined||data.custody!==undefined)
  throw Error('Snapshot '+m+' incompleto ou com dados particulares');
}
const etag=body=>'"'+crypto.createHash('sha256').update(body).digest().subarray(0,12).toString('hex')+'"';
async function push(m){
 const file=path.join(dir,m+'.json');if(!fs.existsSync(file))return {market:m,skip:'sem arquivo'};
 const body=fs.readFileSync(file,'utf8');if(body.length>1800000)return {market:m,skip:'acima de 1,8 MB'};
 const data=JSON.parse(body);valida(data,m);
 const now=Date.now(),meta={etag:etag(body),expiresAt:now+FRESH_MS,fetchedAt:now,generatedAt:data.last_update,source:'github-actions-public-v897'};
 const fd=new FormData();fd.append('value',body);fd.append('metadata',JSON.stringify(meta));
 const url=`https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${ns}/values/${encodeURIComponent('universe:v2:'+m)}?expiration_ttl=${KV_TTL}`;
 const r=await fetch(url,{method:'PUT',headers:{Authorization:'Bearer '+token},body:fd,signal:AbortSignal.timeout(30000)});
 const j=await r.json().catch(()=>({}));
 if(!r.ok||j.success===false)throw Error('KV '+m+' HTTP '+r.status+' '+JSON.stringify(j.errors||[]).slice(0,200));
 return {market:m,rows:data.universe_rows.length,bytes:body.length,generatedAt:data.last_update};
}
if(require.main===module){
 (async()=>{
  if(!token||!account){console.log('Sem credenciais Cloudflare; KV não atualizado.');return}
  for(const m of ['BR','US']){try{console.log(JSON.stringify(await push(m)))}catch(e){console.error(String(e.message||e));process.exitCode=1}}
 })();
}
module.exports={valida,etag};
