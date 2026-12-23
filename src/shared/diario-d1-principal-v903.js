/* v903/v1418 — troca segura do Diário principal para Cloudflare D1.
 * Só ativa em uma sessão após confirmar que o D1 contém versão >= Supabase legado.
 * Não apaga o Supabase e não usa service_role nem rotas públicas de dados.
 * v1418: divisão automática em lotes com idempotência, retentativas, progresso e retomada em caso de payload grande.
 */
(function(){
 'use strict';
 const API='https://diario-sync.lucianosilva43567.workers.dev/v1/diario';
 const API_LOTE=API+'/lote';
 const API_LOTE_FIM=API+'/lote/finalizar';
 const SINGLE_MAX_BYTES=1400000;
 const CHUNK_CHARS=480000;
 const MAX_RETRIES=3;
 const ativos=new Set(),verificando=new Map(),lotesConfirmados=new Map();
 const byteLen=s=>{
  if(typeof TextEncoder==='function')return new TextEncoder().encode(s).length;
  return s.length*2;
 };
 const esperar=ms=>typeof setTimeout==='function'?new Promise(r=>setTimeout(r,ms)):Promise.resolve();
 function hashUpload(json,mt){
  let h=2166136261;
  const step=Math.max(1,Math.floor(json.length/512));
  for(let i=0;i<json.length;i+=step){h^=json.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
  return 'u'+String(Number(mt)||0)+'_'+String(json.length)+'_'+h.toString(36);
 }
 async function call(token,method='GET',url=API,body){
  if(!token||token.length<30)throw Error('Login necessário para sincronização.');
  const opts={method,credentials:'omit',cache:'no-store',mode:'cors',redirect:'error',
    headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(22000)};
  if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body);}
  const response=await fetch(url,opts);
  const data=await response.json().catch(()=>({}));
  if(!response.ok&&response.status!==409){const msg=data.detail?`${data.error||'D1'}: ${data.detail}`:(data.error||'D1 indisponível, HTTP '+response.status);const e=new Error(msg);e.status=response.status;throw e;}
  return {status:response.status,data};
 }
 /* v1712: o diário grande viaja comprimido e é aberto aqui. No servidor grátis, abrir 4,5 MB estourava o tempo e nada sincronizava. */
 const temGz=()=>typeof CompressionStream==='function'&&typeof DecompressionStream==='function'&&typeof Response==='function';
 const passa=async(bytes,fluxo)=>new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(fluxo)).arrayBuffer());
 const deB64=t=>{const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};
 const b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);};
 const abrir=async gz=>new TextDecoder().decode(await passa(deB64(gz.slice(4)),new DecompressionStream('gzip')));
 const fechar=async json=>'gz1:'+b64(await passa(new TextEncoder().encode(json),new CompressionStream('gzip')));
 async function get(token,meta=false){
  const data=(await call(token,'GET',API+(meta?'?meta=1':temGz()?'?gz=1':''))).data;
  if(typeof data?.gz!=='string')return data;
  const {gz,...resto}=data;return {...resto,data:JSON.parse(await abrir(gz))};
 }
 /** Grava comprimido num pedido só. Confere abrindo o próprio pacote antes de enviar. null = usar o caminho em pedaços. */
 async function saveGz(token,expected_revision,data,json){
  if(!temGz())return null;
  let gz;try{gz=await fechar(json);if(gz.length>1390000||await abrir(gz)!==json)return null;}catch(_){return null;}
  let r;try{r=await call(token,'PUT',API,{expected_revision,source_mt:data?.mt,gz});}
  catch(err){if(err?.status===400||err?.status===413)return null;throw err;}
  if(r.status!==409)return r.data;
  const current=await get(token);return {saved:false,revision:current.revision??null,data:current.data||null};
 }
 async function getMetaAsRows(token){
  const data=await get(token,true);
  return data.exists?[{revision:data.revision}]:[];
 }
 async function getRows(token){
  const data=await get(token);
  return data.exists?[{data:data.data,revision:data.revision}]:[];
 }
 async function saveChunked(token,expected_revision,data,json,onProgress){
  const upload_id=hashUpload(json,data?.mt);
  const total=Math.max(1,Math.ceil(json.length/CHUNK_CHARS));
  let doneSet=lotesConfirmados.get(upload_id);
  if(!doneSet){doneSet=new Set();lotesConfirmados.set(upload_id,doneSet);}
  const report=(fase,atual)=>{
   const st={fase,atual,total,upload_id,bytes:byteLen(json)};
   try{window.DiarioSyncProgresso=st;}catch(_){}
   if(typeof onProgress==='function'){try{onProgress(st);}catch(_){}}
  };
  for(let part=0;part<total;part++){
   if(doneSet.has(part)){report('retomado',part+1);continue;}
   const chunk=json.slice(part*CHUNK_CHARS,(part+1)*CHUNK_CHARS);
   report('enviando',part+1);
   let ok=false,lastErr=null;
   for(let tentativa=1;tentativa<=MAX_RETRIES;tentativa++){
    try{
     const res=await call(token,'PUT',API_LOTE,{upload_id,part,total,chunk});
     if(res.data?.ok){ok=true;doneSet.add(part);break;}
     lastErr=new Error('Lote não confirmado pelo servidor.');
    }catch(err){
     lastErr=err;
     if(err?.status&&err.status>=400&&err.status<500&&err.status!==408&&err.status!==429)throw err;
     if(tentativa<MAX_RETRIES)await esperar(350*tentativa);
    }
   }
   if(!ok)throw lastErr||new Error('Falha ao enviar lote '+(part+1)+'/'+total);
  }
  report('finalizando',total);
  const fin=await call(token,'POST',API_LOTE_FIM,{upload_id,total,expected_revision});
  if(fin.status===409){
   if(fin.data?.error==='lotes_incompletos'){lotesConfirmados.delete(upload_id);throw Error('lotes_incompletos');}
   const current=await get(token);
   return {saved:false,revision:current.revision??null,data:current.data||null};
  }
  lotesConfirmados.delete(upload_id);
  report('concluido',total);
  return fin.data;
 }
 async function save(token,expected_revision,data,onProgress){
  const json=JSON.stringify(data);
  if(byteLen(json)>SINGLE_MAX_BYTES){
   const direto=await saveGz(token,expected_revision,data,json);if(direto)return direto;
   return saveChunked(token,expected_revision,data,json,onProgress);
  }
  try{
   const response=await call(token,'PUT',API,{expected_revision,data});
   if(response.status!==409)return response.data;
   const current=await get(token);
   return {saved:false,revision:current.revision??null,data:current.data||null};
  }catch(err){
   if(err?.status===413||/muito_grande/i.test(String(err?.message||''))){
    return saveChunked(token,expected_revision,data,json,onProgress);
   }
   throw err;
  }
 }
 async function prepare(uid,token,readLegacy){
  if(!uid||!token)return false;
  if(ativos.has(uid))return true;
  if(verificando.has(uid))return verificando.get(uid);
  const job=(async()=>{
   const cloud=await get(token);
   let oldRows=null,legacyBlocked=false;
   try{
    oldRows=await readLegacy();
   }catch(_err){
    legacyBlocked=true;
   }
   // v1198: se o Supabase legado estiver bloqueado/revogado (ex.: permission denied for table diario),
   // ativa D1 imediatamente assim que o Worker Cloudflare D1 responder OK.
   if(legacyBlocked){
    if(cloud&&typeof cloud==='object'){ativos.add(uid);return true;}
    return false;
   }
   if(!cloud?.exists||!cloud.data||!Number.isFinite(Number(cloud.source_mt)))return false;
   const legacy=Array.isArray(oldRows)?oldRows[0]?.data:null;
   const oldTime=Number(legacy?.mt||0);
   if(legacy&&(!Number.isFinite(oldTime)||Number(cloud.source_mt)<oldTime))return false;
   // A origem antiga precisa permanecer intacta para recuperação em dispositivos antigos.
   ativos.add(uid);
   return true;
  })().catch(()=>false).finally(()=>verificando.delete(uid));
  verificando.set(uid,job);
  return job;
 }
 const BACKUPS='https://diario-sync.lucianosilva43567.workers.dev/v1/backups';
 const backupDia=dia=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dia)))throw Error('Dia inválido.');return String(dia);};
 async function backupList(token){return (await call(token,'GET',BACKUPS)).data.items||[];}
 async function backupGet(token,dia){const d=(await call(token,'GET',BACKUPS+'/'+backupDia(dia)+(temGz()?'?gz=1':''))).data;return typeof d?.gz==='string'?JSON.parse(await abrir(d.gz)):d?.data||null;}
 async function backupSave(token,dia,data){return (await call(token,'PUT',BACKUPS+'/'+backupDia(dia),{data})).data;}
 // v1427: cópia do dia feita no servidor a partir do diário já sincronizado (sem reenviar o JSON inteiro).
 async function backupFromCloud(token,dia){return (await call(token,'POST',BACKUPS+'/'+backupDia(dia),{origem:'diario'})).data;}
 const active=uid=>ativos.has(uid);
 window.DiarioD1Principal=Object.freeze({active,prepare,get,getRows,getMetaAsRows,save,saveChunked,backupList,backupGet,backupSave,backupFromCloud,versao:1712});
})();