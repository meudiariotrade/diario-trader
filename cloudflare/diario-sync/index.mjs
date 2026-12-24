import {COLECOES,COLECOES_D1} from './colecoes-v902.mjs';
import {autenticarUsuario} from './auth-jwks-v931.mjs';
import {rotaEstudosAlertasV1501,chaveListaV1501,chaveEstadoV1501} from './estudos-alertas-v1501.mjs';
/* v900: snapshots privados. Sem dados de mercado, service-role ou cookies. */
const LIMIT=1950000;
function out(data,status,origin,env){
 const h={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 if(origin===env.ALLOWED_ORIGIN)h['Access-Control-Allow-Origin']=origin;
 return new Response(JSON.stringify(data),{status:status||200,headers:h});
}
// v1712: corpo já em texto JSON. Diário de 4,5 MB aberto e refeito aqui passava do tempo de CPU do plano grátis,
// a Cloudflare cortava a resposta e o app não lia nem gravava mais.
function outTexto(texto,origin,env){
 const h={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 if(origin===env.ALLOWED_ORIGIN)h['Access-Control-Allow-Origin']=origin;
 return new Response(texto,{status:200,headers:h});
}
const GZ_RE=/^gz1:H4sI[A-Za-z0-9+/]+={0,2}$/;
// v931: ES256 validado no Worker em leituras, sem getUser a cada GET.
// Gravações continuam conferindo a sessão no Supabase Auth para revogação imediata.
function tokenAlg(token){
 const p=token.split('.');
 if(p.length!==3||p[0].length>512)return null;
 try{return JSON.parse(atob(p[0].replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-p[0].length%4)%4))).alg||null}
 catch{return null}
}
async function owner(req,env){
 const token=/^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization')||'')?.[1];
 if(!token||token.length<30||token.length>4096)return null;
 if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY)return null;
 const url=new URL(env.SUPABASE_URL);
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co'))return null;
 const alg=tokenAlg(token);
 if(alg==='ES256'&&(req.method==='GET'||req.method==='HEAD')){
  // Em falha de JWKS, não liberar acesso nem buscar dados privados.
  return autenticarUsuario(env,req).catch(()=>null);
 }
 if(alg&&alg!=='ES256'&&alg!=='HS256')return null;
 const r=await fetch(url.origin+'/auth/v1/user',{headers:{Authorization:'Bearer '+token,apikey:env.SUPABASE_ANON_KEY},redirect:'manual',signal:AbortSignal.timeout(7000)}).catch(()=>null);
 if(!r?.ok)return null;
 const j=await r.json().catch(()=>null);
 return /^[0-9a-f-]{36}$/i.test(j?.id||'')?j.id:null;
}
/* v1338: a coluna diario_snapshots.payload tem CHECK de 1.400.000 caracteres, mas o Worker aceita até 1,95 MB.
 * Diário maior que isso é gravado comprimido (gzip + base64, prefixo "gz1:") sem mudar o schema e sem perder dado. */
export const MAX_TEXTO_D1=1390000;
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s)}
function deB64(t){const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
async function fluxo(bytes,stream){return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())}
export async function empacotarSnapshot(texto){
 if(texto.length<=MAX_TEXTO_D1)return texto;
 const z='gz1:'+b64(await fluxo(new TextEncoder().encode(texto),new CompressionStream('gzip')));
 return z.length<=MAX_TEXTO_D1?z:null;
}
export async function desempacotarSnapshot(guardado){
 if(typeof guardado!=='string'||!guardado.startsWith('gz1:'))return guardado;
 return new TextDecoder().decode(await fluxo(deB64(guardado.slice(4)),new DecompressionStream('gzip')));
}
async function row(db,uid,meta){
 return db.prepare(meta?'SELECT revision,source_mt FROM diario_snapshots WHERE user_id=?':'SELECT revision,source_mt,payload,updated_at FROM diario_snapshots WHERE user_id=?').bind(uid).first();
}

/* v1418: envio do snapshot em lotes menores com idempotência e retomada (evita 413 muito_grande).
 * Usa a tabela private_documents já existente (collection='diario_upload_lote'), sem alterar schema D1. */
const CHUNK_LIMIT=750000;
const CHUNK_MAX_PARTS=24;
const CHUNK_COL='diario_upload_lote';
const CHUNK_ID_RE=/^[a-zA-Z0-9_-]{8,64}$/;
async function diarioLotes(req,env,uid,url,origin){
 if(url.pathname==='/v1/diario/lote'&&req.method==='PUT'){
  if(Number(req.headers.get('content-length')||0)>CHUNK_LIMIT)return out({error:'lote_muito_grande'},413,origin,env);
  const raw=await req.text();
  if(new TextEncoder().encode(raw).length>CHUNK_LIMIT)return out({error:'lote_muito_grande'},413,origin,env);
  let body;try{body=JSON.parse(raw);}catch{return out({error:'json_invalido'},400,origin,env);}
  const uploadId=String(body?.upload_id||'');
  const part=Number(body?.part),total=Number(body?.total),chunk=body?.chunk;
  if(!CHUNK_ID_RE.test(uploadId)||!Number.isSafeInteger(total)||total<1||total>CHUNK_MAX_PARTS||
     !Number.isSafeInteger(part)||part<0||part>=total||typeof chunk!=='string'||!chunk.length||chunk.length>CHUNK_LIMIT)
   return out({error:'lote_invalido'},400,origin,env);
  const key=uploadId+':'+String(part).padStart(3,'0');
  // v1427 (auditoria 360): envio interrompido deixava lotes para sempre. Na primeira parte de um envio novo,
  // apaga só os lotes DESTE usuário com mais de 1 dia (nunca o diário nem cópias).
  if(part===0)await env.DB.prepare("DELETE FROM private_documents WHERE owner=? AND collection=? AND updated_at<strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')").bind(uid,CHUNK_COL).run().catch(()=>{});
  try{
   await env.DB.prepare(
    "INSERT INTO private_documents(owner,collection,doc_key,payload,updated_at) VALUES (?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) "+
    "ON CONFLICT(owner,collection,doc_key) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at"
   ).bind(uid,CHUNK_COL,key,chunk).run();
  }catch(err){
   return out({error:'d1_gravacao',detail:String(err?.message||err).slice(0,140)},500,origin,env);
  }
  return out({ok:true,upload_id:uploadId,part,total,received_chars:chunk.length},200,origin,env);
 }
 if(url.pathname==='/v1/diario/lote/finalizar'&&req.method==='POST'){
  let body;try{body=await req.json();}catch{return out({error:'json_invalido'},400,origin,env);}
  const uploadId=String(body?.upload_id||'');
  const total=Number(body?.total);
  const expected=body?.expected_revision;
  if(!CHUNK_ID_RE.test(uploadId)||!Number.isSafeInteger(total)||total<1||total>CHUNK_MAX_PARTS)
   return out({error:'lote_invalido'},400,origin,env);
  if(expected!==null&&(!Number.isSafeInteger(expected)||expected<1))
   return out({error:'revisao_invalida'},400,origin,env);
  const prefix=uploadId+':';
  const rows=await env.DB.prepare(
   'SELECT doc_key,payload FROM private_documents WHERE owner=? AND collection=? AND doc_key LIKE ? ORDER BY doc_key ASC'
  ).bind(uid,CHUNK_COL,prefix+'%').all();
  const list=rows.results||[];
  if(list.length!==total)return out({error:'lotes_incompletos',received:list.length,expected_total:total},409,origin,env);
  const partes=new Array(total);
  for(const r of list){
   const idx=Number(String(r.doc_key||'').slice(prefix.length));
   if(!Number.isSafeInteger(idx)||idx<0||idx>=total||typeof r.payload!=='string')
    return out({error:'lotes_incompletos',received:list.length,expected_total:total},409,origin,env);
   partes[idx]=r.payload;
  }
  if(partes.some(x=>typeof x!=='string'))return out({error:'lotes_incompletos',received:list.length,expected_total:total},409,origin,env);
  const json=partes.join('');
  let data;try{data=JSON.parse(json);}catch{return out({error:'json_invalido'},400,origin,env);}
  const mt=Number(data?.mt);
  if(!data||typeof data!=='object'||Array.isArray(data)||!Number.isSafeInteger(mt)||mt<0||mt>Date.now()+86400000)
   return out({error:'dados_invalidos'},400,origin,env);
  const payload=await empacotarSnapshot(json);
  if(payload===null)return out({error:'muito_grande',detail:'mesmo_comprimido'},413,origin,env);
  let result;
  try{
   if(expected===null){
    result=await env.DB.prepare('INSERT OR IGNORE INTO diario_snapshots(user_id,revision,source_mt,payload) VALUES (?,1,?,?)').bind(uid,mt,payload).run();
    if(result.meta?.changes===1){
     await env.DB.prepare('DELETE FROM private_documents WHERE owner=? AND collection=? AND doc_key LIKE ?').bind(uid,CHUNK_COL,prefix+'%').run().catch(()=>{});
     return out({saved:true,revision:1,source_mt:mt,chunked:true,parts:total},200,origin,env);
    }
   }else{
    result=await env.DB.prepare("UPDATE diario_snapshots SET payload=?,source_mt=?,revision=revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=? AND revision=? AND source_mt<=?").bind(payload,mt,uid,expected,mt).run();
    if(result.meta?.changes===1){
     await env.DB.prepare('DELETE FROM private_documents WHERE owner=? AND collection=? AND doc_key LIKE ?').bind(uid,CHUNK_COL,prefix+'%').run().catch(()=>{});
     return out({saved:true,revision:expected+1,source_mt:mt,chunked:true,parts:total},200,origin,env);
    }
   }
  }catch(err){
   return out({error:'d1_gravacao',detail:String(err?.message||err).slice(0,140)},500,origin,env);
  }
  const newer=await row(env.DB,uid,true);
  return out({saved:false,revision:newer?.revision??null,source_mt:newer?.source_mt??0,reason:'conflito'},409,origin,env);
 }
 return out({error:'metodo_invalido'},405,origin,env);
}

/* v901: arquivos privados no KV gratuito. A chave sempre inclui o UID autenticado. */
const MAX_ARQUIVO=8*1024*1024;
const MAX_POR_CONTA=100*1024*1024;
const BUCKETS=new Set(['fotos','backups','aulas-figuras','notas','planilhas','aulas-visuais','aulas-audio','aulas-videos','livros','aprender']);
function fileParts(url){
 const p=url.pathname.slice('/v1/files/'.length),split=p.indexOf('/');
 if(split<1)return null;
 const bucket=p.slice(0,split),key=decodeURIComponent(p.slice(split+1));
 if(!BUCKETS.has(bucket)||!key||key.length>512||key.includes('\\')||key.includes('\0')||key.split('/').some(x=>!x||x==='.'||x==='..'))return null;
 return {bucket,key};
}
const kvKey=(uid,bucket,key)=>uid+':'+bucket+':'+key;
const legacyUrl=(env,bucket,key)=>new URL(env.SUPABASE_URL).origin+'/storage/v1/object/authenticated/'+encodeURIComponent(bucket)+'/'+key.split('/').map(encodeURIComponent).join('/');
const safeType=t=>/^(image\/(?:jpeg|png|webp|gif)|application\/(?:pdf|json|zip|octet-stream)|audio\/[\w.+-]+|video\/[\w.+-]+|text\/plain)$/i.test(t||'')?t:'application/octet-stream';
async function atualizaArquivo(db,uid,bucket,key,mime,size,source){
 await db.prepare("INSERT INTO private_files(owner,bucket,object_key,content_type,size_bytes,status,source,updated_at) VALUES (?,?,?,?,?,'ready',?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(owner,bucket,object_key) DO UPDATE SET content_type=excluded.content_type,size_bytes=excluded.size_bytes,status='ready',source=excluded.source,updated_at=excluded.updated_at")
  .bind(uid,bucket,key,mime,size,source).run();
}
async function arquivos(req,env,uid,url,origin){
 if(!env.FILES_KV)return out({error:'kv_indisponivel'},503,origin,env);
 if(url.pathname==='/v1/files/status'&&req.method==='GET'){
  const stats=await env.DB.prepare("SELECT status,count(*) AS n,coalesce(sum(size_bytes),0) AS bytes FROM private_files WHERE owner=? GROUP BY status").bind(uid).all();
  return out({status:stats.results||[]},200,origin,env);
 }
 if(url.pathname==='/v1/files/manifest'&&req.method==='GET'){
  const status=url.searchParams.get('status')==='ready'?'ready':'pending';
  const limit=Math.max(1,Math.min(Number(url.searchParams.get('limit'))||20,60));
  const result=await env.DB.prepare("SELECT bucket,object_key,content_type,size_bytes FROM private_files WHERE owner=? AND status=? ORDER BY bucket,object_key LIMIT ?").bind(uid,status,limit).all();
  return out({items:result.results||[]},200,origin,env);
 }
 if(url.pathname==='/v1/files/import-batch'&&req.method==='POST'){
  let body;try{body=await req.json()}catch{return out({error:'json_invalido'},400,origin,env)}
  const items=body?.items;
  if(!Array.isArray(items)||!items.length||items.length>4||
    items.some(x=>!x||!BUCKETS.has(x.bucket)||typeof x.key!=='string'||!x.key||x.key.length>512))
    return out({error:'lote_invalido'},400,origin,env);
  const results=[];
  for(const item of items){
    try{
      const r=new Request(url.origin+'/v1/files/import',{
        method:'POST',headers:{Authorization:req.headers.get('authorization')||'','Content-Type':'application/json'},
        body:JSON.stringify({bucket:item.bucket,key:item.key})
      });
      const answer=await arquivos(r,env,uid,new URL(r.url),origin);
      const payload=await answer.json().catch(()=>({}));
      results.push({bucket:item.bucket,ok:answer.ok,http:answer.status,
        code:answer.ok?'ok':String(payload.error||'falha').slice(0,60),
        upstream_http:Number(payload.status)||null,size_bytes:Number(payload.size_bytes)||0});
    }catch(_){
      results.push({bucket:item.bucket,ok:false,http:503,code:'importacao_indisponivel'});
    }
  }
  return out({results},200,origin,env);
 }
 if(url.pathname==='/v1/files/import'&&req.method==='POST'){
  let body;try{body=await req.json()}catch{return out({error:'json_invalido'},400,origin,env);}
  const bucket=body?.bucket,key=body?.key;
  if(!BUCKETS.has(bucket)||typeof key!=='string'||!key||key.length>512||key.includes('\\')||key.split('/').some(x=>!x||x==='.'||x==='..'))return out({error:'chave_invalida'},400,origin,env);
  const metadata=await env.DB.prepare('SELECT content_type,size_bytes,status FROM private_files WHERE owner=? AND bucket=? AND object_key=?').bind(uid,bucket,key).first();
  if(!metadata)return out({error:'arquivo_nao_catalogado'},404,origin,env);
  if(metadata.status==='ready'){
   const k=await env.FILES_KV.get(kvKey(uid,bucket,key),'arrayBuffer');
   if(k)return out({ok:true,already:true,size_bytes:k.byteLength},200,origin,env);
  }
  const token=/^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization')||'')?.[1];
  const remote=await fetch(legacyUrl(env,bucket,key),{
   headers:{Authorization:'Bearer '+token,apikey:env.SUPABASE_ANON_KEY},
   redirect:'manual',signal:AbortSignal.timeout(20000)
  }).catch(()=>null);
  if(!remote?.ok)return out({error:'legado_indisponivel',status:remote?.status||503},409,origin,env);
  if(Number(remote.headers.get('content-length')||0)>MAX_ARQUIVO)return out({error:'grande_demais_para_nuvem'},413,origin,env);
  const bytes=await remote.arrayBuffer();
  if(!bytes.byteLength||bytes.byteLength>MAX_ARQUIVO)return out({error:'arquivo_invalido_ou_grande'},413,origin,env);
  const mime=safeType(metadata.content_type||remote.headers.get('content-type')||'');
  const checksum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
    .map(x=>x.toString(16).padStart(2,'0')).join('');
  await env.FILES_KV.put(kvKey(uid,bucket,key),bytes,{metadata:{mime,bytes:bytes.byteLength,sha256:checksum}});
  const check=await env.FILES_KV.getWithMetadata(kvKey(uid,bucket,key),'arrayBuffer');
  if(!check?.value||check.value.byteLength!==bytes.byteLength||check.metadata?.sha256!==checksum)
    return out({error:'kv_verificacao_pendente'},503,origin,env);
  await atualizaArquivo(env.DB,uid,bucket,key,mime,bytes.byteLength,'legado');
  return out({ok:true,migrated:true,size_bytes:bytes.byteLength},200,origin,env);
 }
 const parts=url.pathname.startsWith('/v1/files/')?fileParts(url):null;
 if(!parts)return out({error:'arquivo_nao_encontrado'},404,origin,env);
 const {bucket,key}=parts,storage=kvKey(uid,bucket,key);
 if(req.method==='GET'||req.method==='HEAD'){
  const entry=await env.FILES_KV.getWithMetadata(storage,'arrayBuffer');
  if(!entry?.value)return out({error:'arquivo_nao_encontrado'},404,origin,env);
  const headers={'Content-Type':safeType(entry.metadata?.mime),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Length':String(entry.value.byteLength),'Vary':'Origin'};
  if(origin===env.ALLOWED_ORIGIN)headers['Access-Control-Allow-Origin']=origin;
  return new Response(req.method==='HEAD'?null:entry.value,{status:200,headers});
 }
 if(req.method==='PUT'){
  if(Number(req.headers.get('content-length')||0)>MAX_ARQUIVO)return out({error:'grande_demais_para_nuvem'},413,origin,env);
  const bytes=await req.arrayBuffer();
  if(!bytes.byteLength||bytes.byteLength>MAX_ARQUIVO)return out({error:'arquivo_invalido_ou_grande'},413,origin,env);
  const total=await env.DB.prepare("SELECT coalesce(sum(size_bytes),0) AS bytes FROM private_files WHERE owner=? AND status='ready'").bind(uid).first();
  const previous=await env.DB.prepare('SELECT size_bytes FROM private_files WHERE owner=? AND bucket=? AND object_key=?').bind(uid,bucket,key).first();
  if((Number(total?.bytes)||0)-(Number(previous?.size_bytes)||0)+bytes.byteLength>MAX_POR_CONTA)return out({error:'limite_gratuito_da_conta'},413,origin,env);
  const mime=safeType(req.headers.get('content-type'));
  await env.FILES_KV.put(storage,bytes,{metadata:{mime,bytes:bytes.byteLength}});
  await atualizaArquivo(env.DB,uid,bucket,key,mime,bytes.byteLength,'cloudflare');
  return out({ok:true,size_bytes:bytes.byteLength},200,origin,env);
 }
 return out({error:'metodo_invalido'},405,origin,env);
}


/* Backups diários privados no D1: o legado não é apagado, todas as rotas exigem JWT. */
async function backups(req,env,uid,url,origin){
 const prefix='/v1/backups';
 if(url.pathname===prefix && req.method==='GET'){
   // v1714: a lista só pede o dia e a hora ao banco. Abrir 30 cópias inteiras aqui estourava o tempo do plano grátis.
   const rows=await env.DB.prepare("SELECT json_extract(payload,'$.user_id') AS user_id,json_extract(payload,'$.dia') AS dia,json_extract(payload,'$.criado') AS criado FROM private_documents WHERE owner=? AND collection='diario_backup' ORDER BY doc_key DESC LIMIT 30").bind(uid).all();
   const items=(rows.results||[])
     .filter(x=>x?.user_id===uid&&/^\d{4}-\d{2}-\d{2}$/.test(x.dia||''))
     .map(x=>({dia:x.dia,criado:x.criado}));
   return out({items},200,origin,env);
 }
 const dia=url.pathname.startsWith(prefix+'/')?url.pathname.slice(prefix.length+1):'';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dia)||dia.length!==10)
   return out({error:'dia_invalido'},400,origin,env);
 const key=JSON.stringify([uid,dia]);
 if(req.method==='GET'){
   const row=await env.DB.prepare("SELECT payload FROM private_documents WHERE owner=? AND collection='diario_backup' AND doc_key=?").bind(uid,key).first();
   if(!row)return out({error:'copia_nao_encontrada'},404,origin,env);
   const item=JSON.parse(row.payload);
   // v1427: cópia feita no servidor guarda o diário comprimido em "pacote".
   // v1714: com gz=1 a cópia sai como está guardada e abre no aparelho; aberta aqui, a cópia grande estourava o tempo e não voltava.
   if(item.data===undefined&&typeof item.pacote==='string'){
    const ini='{"criado":'+JSON.stringify(item.criado??null);
    if(url.searchParams.get('gz')==='1'&&item.pacote.startsWith('gz1:'))return outTexto(ini+',"gz":"'+item.pacote+'"}',origin,env);
    return outTexto(ini+',"data":'+await desempacotarSnapshot(item.pacote)+'}',origin,env);
   }
   const data=item.data??null;
   return out({data,criado:item.criado},200,origin,env);
 }
 if(req.method==='POST'){
   // v1427 (auditoria 360): cópia do dia a partir do diário já guardado, sem o aparelho reenviar o JSON
   // (diário grande passava de 1,95 MB e a cópia falhava com "muito_grande").
   const atual=await row(env.DB,uid,false);
   if(!atual?.payload)return out({error:'sem_diario'},404,origin,env);
   const pacote=String(atual.payload).startsWith('gz1:')?String(atual.payload):'gz1:'+b64(await fluxo(new TextEncoder().encode(String(atual.payload)),new CompressionStream('gzip')));
   const item=JSON.stringify({user_id:uid,dia,criado:new Date().toISOString(),source_mt:Number(atual.source_mt)||0,pacote});
   if(new TextEncoder().encode(item).length>LIMIT)return out({error:'muito_grande'},413,origin,env);
   await env.DB.prepare("INSERT OR IGNORE INTO private_documents(owner,collection,doc_key,payload) VALUES (?,'diario_backup',?,?)").bind(uid,key,item).run();
   return out({saved:true,dia,origem:'servidor'},200,origin,env);
 }
 if(req.method==='PUT'){
   if(Number(req.headers.get('content-length')||0)>LIMIT)return out({error:'muito_grande'},413,origin,env);
   const raw=await req.text();
   if(new TextEncoder().encode(raw).length>LIMIT)return out({error:'muito_grande'},413,origin,env);
   let value;try{value=JSON.parse(raw)}catch{return out({error:'json_invalido'},400,origin,env)}
   if(!value?.data||typeof value.data!=='object'||Array.isArray(value.data)||
     !Number.isSafeInteger(Number(value.data.mt))||Number(value.data.mt)<0)
     return out({error:'copia_invalida'},400,origin,env);
   const row=JSON.stringify({user_id:uid,dia,criado:new Date().toISOString(),data:value.data});
   if(new TextEncoder().encode(row).length>LIMIT)return out({error:'muito_grande'},413,origin,env);
   await env.DB.prepare("INSERT OR IGNORE INTO private_documents(owner,collection,doc_key,payload) VALUES (?,'diario_backup',?,?)").bind(uid,key,row).run();
   return out({saved:true,dia},200,origin,env);
 }
 return out({error:'metodo_invalido'},405,origin,env);
}

/* v1061 (LGPD): exclusão de conta também na Cloudflare. Desde a v901/v903 o diário (D1) e os
 * arquivos (KV) moram aqui; antes, excluir a conta removia o login mas deixava estes dados.
 * Exige o mesmo que a função "conta": login válido + senha conferida de novo + "EXCLUIR".
 * Apaga SOMENTE o que pertence ao UID autenticado (KV por prefixo "uid:" e D1 com WHERE owner=?).
 */
const EXCLUSAO_USO=new Map();
const TABELAS_CONTA=[['diario_snapshots','user_id'],['private_files','owner'],['private_documents','owner'],
 ['private_migration_progress','owner'],['profit_candles_private','owner'],['private_file_transfer_errors','owner']];
function exclusaoPermitida(uid,agora=Date.now()){
 const lista=(EXCLUSAO_USO.get(uid)||[]).filter(t=>agora-t<3600000);
 if(lista.length>=5){EXCLUSAO_USO.set(uid,lista);return false}
 lista.push(agora);EXCLUSAO_USO.set(uid,lista);if(EXCLUSAO_USO.size>2000)EXCLUSAO_USO.clear();return true;
}
async function excluirContaV1061(req,env,uid,origin){
 if(req.method!=='POST')return out({error:'metodo_invalido'},405,origin,env);
 if(!exclusaoPermitida(uid))return out({error:'muitas_tentativas'},429,origin,env);
 let body;try{body=await req.json()}catch{return out({error:'json_invalido'},400,origin,env)}
 if(String(body?.confirma||'').trim().toUpperCase()!=='EXCLUIR')return out({error:'confirmacao_ausente'},400,origin,env);
 const senha=body?.senha;
 if(typeof senha!=='string'||!senha||senha.length>200)return out({error:'senha_incorreta'},403,origin,env);
 const token=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'').trim();
 const base=new URL(env.SUPABASE_URL).origin;
 const quem=await fetch(base+'/auth/v1/user',{headers:{Authorization:'Bearer '+token,apikey:env.SUPABASE_ANON_KEY},redirect:'manual',signal:AbortSignal.timeout(7000)}).catch(()=>null);
 const usuario=quem?.ok?await quem.json().catch(()=>null):null;
 if(usuario?.id!==uid||typeof usuario?.email!=='string')return out({error:'login_invalido'},401,origin,env);
 const conf=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:env.SUPABASE_ANON_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({email:usuario.email,password:senha}),redirect:'manual',signal:AbortSignal.timeout(8000)}).catch(()=>null);
 const confJ=conf?.ok?await conf.json().catch(()=>null):null;
 if(confJ?.user?.id!==uid)return out({error:'senha_incorreta'},403,origin,env);
 const apagado={kv:0};
 if(env.FILES_KV){
  // v1501: lista e estado dos alertas de Meus Estudos ficam fora do prefixo "uid:" (o cron lista todas as contas).
  try{await env.FILES_KV.delete(chaveListaV1501(uid));await env.FILES_KV.delete(chaveEstadoV1501(uid))}catch{}
  // v1080: links públicos da Central de Aprendizado deste usuário (chave sem o prefixo do uid).
  try{const pubs=await env.FILES_KV.list({prefix:uid+':aprender-pub:',limit:1000});
   for(const k of pubs.keys||[]){const id=k.name.slice((uid+':aprender-pub:').length);if(/^[a-f0-9]{32}$/.test(id))await env.FILES_KV.delete('pub-aprender:'+id);}}catch{}
  const prefix=uid+':';let cursor,voltas=0;
  do{
   if(++voltas>50)return out({error:'limpeza_pendente',apagado},409,origin,env);
   const page=await env.FILES_KV.list({prefix,cursor,limit:1000});
   const keys=(page.keys||[]).map(k=>k.name).filter(n=>typeof n==='string'&&n.startsWith(prefix));
   for(let i=0;i<keys.length;i+=50)await Promise.all(keys.slice(i,i+50).map(k=>env.FILES_KV.delete(k)));
   apagado.kv+=keys.length;
   cursor=page.list_complete?undefined:page.cursor;
  }while(cursor);
 }
 for(const [tabela,coluna] of TABELAS_CONTA){
  try{const r=await env.DB.prepare('DELETE FROM '+tabela+' WHERE '+coluna+'=?').bind(uid).run();apagado[tabela]=Number(r?.meta?.changes)||0}
  catch(e){if(/no such table/i.test(String(e?.message||e)))apagado[tabela]='nao_existe';else throw e}
 }
 return out({ok:true,apagado},200,origin,env);
}

/* v1080: links compartilháveis da Central de Aprendizado. O app remove dados pessoais antes de enviar;
 * o link é aleatório (128 bits), sem índice público, e o dono pode revogar a qualquer momento. */
const MAX_COMPARTILHADO=200000,MAX_LINKS=200;
async function compartilharAprenderV1080(req,env,uid,url,origin){
 if(!env.FILES_KV)return out({error:'indisponivel'},503,origin,env);
 const idx=uid+':aprender-pub:';
 if(req.method==='GET'&&url.pathname==='/v1/aprender/compartilhar'){
  const page=await env.FILES_KV.list({prefix:idx,limit:MAX_LINKS});
  return out({links:(page.keys||[]).map(k=>({id:k.name.slice(idx.length),...(k.metadata||{})}))},200,origin,env);
 }
 if(req.method==='POST'&&url.pathname==='/v1/aprender/compartilhar'){
  const texto=await req.text();
  if(!texto||new TextEncoder().encode(texto).length>MAX_COMPARTILHADO)return out({error:'material_grande_demais'},413,origin,env);
  let body;try{body=JSON.parse(texto)}catch{return out({error:'json_invalido'},400,origin,env)}
  const m=body?.material;
  if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.titulo!=='string'||!m.titulo.trim())return out({error:'material_invalido'},400,origin,env);
  const atuais=await env.FILES_KV.list({prefix:idx,limit:MAX_LINKS});
  if((atuais.keys||[]).length>=MAX_LINKS)return out({error:'limite_de_links'},429,origin,env);
  const b=new Uint8Array(16);crypto.getRandomValues(b);const id=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
  const criado=new Date().toISOString(),titulo=m.titulo.slice(0,120);
  await env.FILES_KV.put('pub-aprender:'+id,JSON.stringify({material:m,criado}));
  await env.FILES_KV.put(idx+id,'1',{metadata:{titulo,criado}});
  return out({id,criado},200,origin,env);
 }
 const m=/^\/v1\/aprender\/compartilhar\/([a-f0-9]{32})$/.exec(url.pathname);
 if(req.method==='DELETE'&&m){
  const dono=await env.FILES_KV.get(idx+m[1]);
  if(!dono)return out({error:'link_nao_encontrado'},404,origin,env);
  await env.FILES_KV.delete('pub-aprender:'+m[1]);await env.FILES_KV.delete(idx+m[1]);
  return out({revogado:true},200,origin,env);
 }
 return out({error:'metodo_invalido'},405,origin,env);
}

/* v902: migração paginada, somente leitura do Supabase PostgREST do próprio usuário.
 * Nunca migra logs ou Analytics; rows são isoladas por owner no D1.
 */
const PAGE_SIZE=10;
async function importarColecao(req,env,uid,url,origin){
 if(url.pathname==='/v1/migrate/status'&&req.method==='GET'){
  const records=await env.DB.prepare('SELECT collection,count_rows,next_offset,finished FROM private_migration_progress WHERE owner=?').bind(uid).all();
  const byName=new Map((records.results||[]).map(x=>[x.collection,x]));
  return out({collections:Object.keys(COLECOES).map(name=>{
   const p=byName.get(name);
   return {name,finished:p?.finished===1,rows:p?.count_rows||0,offset:p?.next_offset||0};
  })},200,origin,env);
 }
 if(url.pathname!=='/v1/migrate/step'||req.method!=='POST')return out({error:'nao_encontrado'},404,origin,env);
 let payload;try{payload=await req.json()}catch{return out({error:'json_invalido'},400,origin,env);}
 const collection=payload?.collection,config=COLECOES[collection];
 if(!Object.prototype.hasOwnProperty.call(COLECOES,collection)||!config)return out({error:'colecao_nao_permitida'},400,origin,env);
 const previous=await env.DB.prepare('SELECT next_offset,finished FROM private_migration_progress WHERE owner=? AND collection=?').bind(uid,collection).first();
 if(previous?.finished===1)return out({ok:true,finished:true,offset:previous.next_offset},200,origin,env);
 const offset=previous?.next_offset||0;
 const qs=new URLSearchParams({select:'*',order:config.keys.map(key=>key+'.asc').join(','),limit:String(PAGE_SIZE),offset:String(offset)});
 qs.set(config.owner,'eq.'+uid);
 const base=new URL(env.SUPABASE_URL);
 const from=base.origin+'/rest/v1/'+encodeURIComponent(collection)+'?'+qs.toString();
 const token=/^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization')||'')?.[1]||'';
 const response=await fetch(from,{method:'GET',headers:{Authorization:'Bearer '+token,apikey:env.SUPABASE_ANON_KEY,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(18000)}).catch(()=>null);
 if(!response?.ok)return out({error:'origem_indisponivel',code:response?.status||503},424,origin,env);
 if(Number(response.headers.get('content-length')||0)>1200000)return out({error:'lote_grande'},413,origin,env);
 const raw=await response.text();
 if(raw.length>1200000)return out({error:'lote_grande'},413,origin,env);
 let rows;try{rows=JSON.parse(raw)}catch{return out({error:'origem_invalida'},502,origin,env);}
 if(!Array.isArray(rows)||rows.length>PAGE_SIZE)return out({error:'formato_invalido'},502,origin,env);
 if(rows.some(item=>!item||typeof item!=='object'||String(item[config.owner])!==uid||config.keys.some(k=>item[k]===undefined||item[k]===null)))return out({error:'isolamento_ou_chave_invalida'},403,origin,env);
 if(rows.length){
  const statements=rows.map(item=>env.DB.prepare("INSERT OR IGNORE INTO private_documents(owner,collection,doc_key,payload,updated_at) VALUES (?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))")
    .bind(uid,collection,JSON.stringify(config.keys.map(k=>item[k])),JSON.stringify(item)));
  await env.DB.batch(statements);
 }
 const actual=await env.DB.prepare('SELECT count(*) AS n FROM private_documents WHERE owner=? AND collection=?').bind(uid,collection).first();
 const next=offset+rows.length,finished=rows.length<PAGE_SIZE;
 await env.DB.prepare("INSERT INTO private_migration_progress(owner,collection,count_rows,next_offset,finished,updated_at) VALUES (?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(owner,collection) DO UPDATE SET count_rows=excluded.count_rows,next_offset=excluded.next_offset,finished=excluded.finished,updated_at=excluded.updated_at WHERE private_migration_progress.next_offset=?")
  .bind(uid,collection,Number(actual?.n)||0,next,finished?1:0,offset).run();
 return out({ok:true,collection,finished,rows:rows.length,count:Number(actual?.n)||0,offset:next},200,origin,env);
}


/* v907: histórico Profit privado no D1; sem polling ou gravações no Supabase.
 * Paginação e limites protegem a cota gratuita, proprietário derivado do JWT.
 */
const PROFIT_MIN_TS=946684800,PROFIT_MAX_BATCH=100;
const profitTicker=t=>/^[A-Z0-9._-]{1,24}$/.test(String(t||'').toUpperCase())?String(t).toUpperCase():null;
async function profitCandles(req,env,uid,url,origin){
 if(req.method==='GET'){
   const ticker=profitTicker(url.searchParams.get('ticker'));
   const from=Number(url.searchParams.get('from')||PROFIT_MIN_TS);
   const limit=Math.max(1,Math.min(1000,Number(url.searchParams.get('limit'))||1000));
   const offset=Number(url.searchParams.get('offset')||0);
   if(!ticker||!Number.isSafeInteger(from)||from<PROFIT_MIN_TS||
      !Number.isSafeInteger(offset)||offset<0||offset>120000)
     return out({error:'parametros_invalidos'},400,origin,env);
   const result=await env.DB.prepare(
     'SELECT ts AS t,o,h,l,c,v FROM profit_candles_private WHERE owner=? AND ticker=? AND ts>=? ORDER BY ts ASC LIMIT ? OFFSET ?'
   ).bind(uid,ticker,from,limit,offset).all();
   return out({candles:result.results||[]},200,origin,env);
 }
 if(req.method==='POST'){
   if(Number(req.headers.get('content-length')||0)>125000)
     return out({error:'lote_grande'},413,origin,env);
   const raw=await req.text();
   if(new TextEncoder().encode(raw).length>125000)
     return out({error:'lote_grande'},413,origin,env);
   let parsed;try{parsed=JSON.parse(raw)}catch{return out({error:'json_invalido'},400,origin,env)}
   const items=parsed?.candles;
   if(!Array.isArray(items)||!items.length||items.length>PROFIT_MAX_BATCH)
     return out({error:'limite_lote_100'},400,origin,env);
   const until=Math.floor(Date.now()/1000)+86400,unique=new Map();
   for(const x of items){
     const ticker=profitTicker(x?.ativo),ts=Number(x?.t);
     const [o,h,l,c,v]=[x?.o,x?.h,x?.l,x?.c,x?.v??0].map(Number);
     if(!ticker||!Number.isSafeInteger(ts)||ts<PROFIT_MIN_TS||ts>until||
       ![o,h,l,c,v].every(Number.isFinite)||Math.min(o,h,l,c)<=0||v<0||
       l>Math.min(o,c)||h<Math.max(o,c)||h<l)
       return out({error:'candle_invalido',count:items.length},422,origin,env);
     unique.set(ticker+'|'+ts,[uid,ticker,ts,o,h,l,c,v]);
   }
   const statements=[...unique.values()].map(x=>env.DB.prepare(
     'INSERT INTO profit_candles_private(owner,ticker,ts,o,h,l,c,v) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(owner,ticker,ts) DO UPDATE SET o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v'
   ).bind(...x));
   await env.DB.batch(statements);
   return out({saved:statements.length},200,origin,env);
 }
 return out({error:'metodo_invalido'},405,origin,env);
}



/* v913: coleções privadas pós-migração em Cloudflare D1.
 * Sem consulta à origem legada; owner vem exclusivamente do JWT validado.
 */
const RECORD_MAX_RETURN=500,RECORD_MAX_WRITE=50,RECORD_MAX_BYTES=650000;
const RECORD_FIELD=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const RECORD_SELECT_FIELD=/^([A-Za-z_][A-Za-z0-9_]{0,63}):([A-Za-z_][A-Za-z0-9_]{0,63})(?:->>?([A-Za-z_][A-Za-z0-9_]{0,63}))?$/;
const RECORD_ACTIVE=new Set([
 'atalhos_tokens','aulas','aulas_audio_jobs','aulas_fila','aulas_glossario_tts','aulas_imagens_jobs',
 'carteira_cfg','carteira_relatorios','estado_diario','fluxo_acoes','fluxo_negocios','limpeza_backup',
 'notas_inbox','noticias_urgentes_notificadas','opcoes_grade','operacoes_profit','conta_mt5','operacoes_mt5','parceiro',
 'profit_prints','push_subs','radar_cfg','radar_sinais','resumos','weekly_reports','analises_trabalhos',
 'diario_backup','cotacoes'
]);
const RECORD_READ_ONLY=new Set(['diario_backup','cotacoes']);
const recordJson=(row)=>{try{return JSON.parse(row.payload)}catch{return null}};
const recordKey=(data,config)=>JSON.stringify(config.keys.map(k=>data[k]));
const recordPath=(field)=>'$.'+field;
function recordQuery(url,config,owner){
 const params=url.searchParams,conditions=[],values=[];
 let nFilters=0;
 for(const [field,expr] of params){
  if(['select','order','limit','offset','on_conflict'].includes(field))continue;
  if(!RECORD_FIELD.test(field)||typeof expr!=='string'||expr.length>500)
    return {error:'filtro_invalido'};
  const match=/^(eq|neq|lt|lte|gt|gte|in|is)\.(.*)$/.exec(expr);
  if(!match)return {error:'filtro_nao_suportado'};
  const op=match[1],v=match[2];
  if(field===config.owner&&op==='eq'&&v!==owner)return {error:'usuario_divergente'};
  const col="json_extract(payload,'"+recordPath(field)+"')";
  if(op==='in'){
   if(!v.startsWith('(')||!v.endsWith(')'))return {error:'lista_invalida'};
   const items=v.slice(1,-1).split(',').map(x=>x.trim().replace(/^"|"$/g,''));
   if(!items.length||items.length>40||items.some(x=>x.length>100))return {error:'lista_invalida'};
   conditions.push(col+' IN ('+items.map(()=>'?').join(',')+')');values.push(...items);
  }else if(op==='is'&&(v==='null'||v==='true'||v==='false')){
   if(v==='null')conditions.push(col+' IS NULL');
   else conditions.push(col+" = "+(v==='true'?'1':'0'));
  }else if(op==='is')return {error:'tipo_invalido'};
  else{
   const sqlOp={eq:'=',neq:'!=',lt:'<',lte:'<=',gt:'>',gte:'>='}[op];
   if(!sqlOp||v.length>400)return {error:'valor_invalido'};
   const typed=v==='true'?1:v==='false'?0:/^-?\d+(?:\.\d+)?$/.test(v)?Number(v):v;
   conditions.push(col+' '+sqlOp+' ?');values.push(typed);
  }
  if(field!==config.owner)nFilters++;
 }
 const order=params.get('order')||'',sort=[];
 if(order){
  const fields=order.split(',');
  if(fields.length>4)return {error:'ordenacao_excessiva'};
  for(const spec of fields){
   const [field,dir]=spec.split('.');
   if(!RECORD_FIELD.test(field)||!['asc','desc',undefined].includes(dir))
    return {error:'ordenacao_invalida'};
   sort.push("json_extract(payload,'"+recordPath(field)+"') "+(dir==='desc'?'DESC':'ASC'));
  }
 }
 const requested=Number(params.get('limit')||100),offset=Number(params.get('offset')||0);
 if(!Number.isInteger(requested)||requested<1||requested>RECORD_MAX_RETURN||
    !Number.isInteger(offset)||offset<0||offset>50000)return {error:'paginacao_invalida'};
 const where='owner=? AND collection=?'+(conditions.length?' AND '+conditions.join(' AND '):'');
 return {where,values:[...values],nFilters,order:sort.length?' ORDER BY '+sort.join(','):' ORDER BY doc_key ASC',limit:requested,offset};
}
function recordProject(data,sel){
 if(!sel||sel==='*')return data;
 const out={};
 for(const field of sel.split(',')){
  if(RECORD_FIELD.test(field)){out[field]=data[field];continue}
  const alias=RECORD_SELECT_FIELD.exec(field);
  if(!alias)return null;
  out[alias[1]]=alias[3]?data[alias[2]]?.[alias[3]]??null:data[alias[2]];
 }
 return out;
}
async function privateRecords(req,env,uid,url,origin){
 const name=decodeURIComponent(url.pathname.slice('/v1/records/'.length));
 const config=COLECOES[name]||COLECOES_D1[name];
 if(!RECORD_ACTIVE.has(name)||!config)return out({error:'colecao_nao_permitida'},404,origin,env);
 if(RECORD_READ_ONLY.has(name)&&req.method!=='GET')return out({error:'colecao_somente_leitura'},405,origin,env);
 const query=recordQuery(url,config,uid);
 if(query.error)return out({error:query.error},400,origin,env);
 if(req.method==='GET'){
  const stmt='SELECT payload FROM private_documents WHERE '+query.where+query.order+' LIMIT ? OFFSET ?';
  const rows=await env.DB.prepare(stmt).bind(uid,name,...query.values,query.limit,query.offset).all();
  const select=url.searchParams.get('select')||'*';
  const items=[];
  for(const record of rows.results||[]){
   const value=recordJson(record);
   if(!value)continue;
   const row=recordProject(value,select);
   if(row===null)return out({error:'projecao_invalida'},400,origin,env);
   items.push(row);
  }
  return out(items,200,origin,env);
 }
 if(!['POST','PATCH','DELETE'].includes(req.method))
  return out({error:'metodo_invalido'},405,origin,env);
 if(req.method!=='POST'&&query.nFilters===0)return out({error:'filtro_obrigatorio'},400,origin,env);
 if(req.method==='DELETE'||req.method==='PATCH'){
  const rows=await env.DB.prepare('SELECT doc_key,payload FROM private_documents WHERE '+query.where+' LIMIT 101')
   .bind(uid,name,...query.values).all();
  if((rows.results||[]).length>100)return out({error:'operacao_ampla_bloqueada'},413,origin,env);
  let patch={};
  if(req.method==='PATCH'){
   const raw=await req.text();
   if(new TextEncoder().encode(raw).length>RECORD_MAX_BYTES)return out({error:'lote_grande'},413,origin,env);
   try{patch=JSON.parse(raw)}catch{return out({error:'json_invalido'},400,origin,env)}
   if(!patch||typeof patch!=='object'||Array.isArray(patch))return out({error:'patch_invalido'},400,origin,env);
   if(Object.keys(patch).some(k=>!RECORD_FIELD.test(k)||k===config.owner||config.keys.includes(k)))
    return out({error:'chave_imutavel'},400,origin,env);
  }
  const stmts=(rows.results||[]).map(entry=>{
   if(req.method==='DELETE')return env.DB.prepare(
    'DELETE FROM private_documents WHERE owner=? AND collection=? AND doc_key=?'
   ).bind(uid,name,entry.doc_key);
   const data=recordJson(entry),updated={...data,...patch};
   return env.DB.prepare("UPDATE private_documents SET payload=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE owner=? AND collection=? AND doc_key=?")
     .bind(JSON.stringify(updated),uid,name,entry.doc_key);
  });
  if(stmts.length)await env.DB.batch(stmts);
  return out(req.headers.get('prefer')?.includes('return=representation')?
   (rows.results||[]).map(e=>recordProject(recordJson(e),url.searchParams.get('select')||'*')):[],200,origin,env);
 }
 if(Number(req.headers.get('content-length')||0)>RECORD_MAX_BYTES)
  return out({error:'lote_grande'},413,origin,env);
 const raw=await req.text();
 if(new TextEncoder().encode(raw).length>RECORD_MAX_BYTES)return out({error:'lote_grande'},413,origin,env);
 let payload;try{payload=JSON.parse(raw)}catch{return out({error:'json_invalido'},400,origin,env)}
 const items=Array.isArray(payload)?payload:[payload];
 if(!items.length||items.length>RECORD_MAX_WRITE||items.some(x=>!x||typeof x!=='object'||Array.isArray(x)))
  return out({error:'registros_invalidos'},400,origin,env);
 const stmts=[],saved=[],merge=String(req.headers.get('prefer')||'').includes('resolution=merge-duplicates');
 for(const original of items){
  if(original[config.owner]!=null&&String(original[config.owner])!==uid)
   return out({error:'proprietario_invalido'},403,origin,env);
  const item={...original,[config.owner]:uid};
  if(config.keys.includes('id')&&!item.id)item.id=crypto.randomUUID();
  if(config.keys.some(k=>item[k]===undefined||item[k]===null||String(item[k]).length>300)||
     Object.keys(item).some(k=>!RECORD_FIELD.test(k))||
     JSON.stringify(item).length>250000)
   return out({error:'dados_invalidos'},422,origin,env);
  const key=recordKey(item,config);
  const sql=merge?
   "INSERT INTO private_documents(owner,collection,doc_key,payload,updated_at) VALUES (?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(owner,collection,doc_key) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at":
   "INSERT INTO private_documents(owner,collection,doc_key,payload) VALUES (?,?,?,?)";
  stmts.push(env.DB.prepare(sql).bind(uid,name,key,JSON.stringify(item)));saved.push(item);
 }
 try{await env.DB.batch(stmts)}
 catch(e){return out({error:'conflito_ou_gravacao_indisponivel',motivo:motivoFalhaD1(e)},409,origin,env)}
 return out(req.headers.get('prefer')?.includes('return=representation')?
   saved.map(x=>recordProject(x,url.searchParams.get('select')||'*')):[],201,origin,env);
}


/* v942: reconciliação pontual de dois espelhos com escritores legados.
 * Nunca altera o Supabase, não permite outras coleções e não habilita envio de push no D1.
 * POST requer sessão validada; a origem filtra por dono e o D1 confirma cada owner.
 */
const RECONCILE_MIRRORS_V942=new Set(['push_subs','noticias_urgentes_notificadas']);
const RECONCILE_PAGE_V942=20;
async function reconciliarEspelhoV942(req,env,uid,origin){
 if(req.method!=='POST')return out({error:'metodo_invalido'},405,origin,env);
 if(Number(req.headers.get('content-length')||0)>500)return out({error:'json_grande'},413,origin,env);
 const raw=await req.text();
 if(raw.length>500)return out({error:'json_grande'},413,origin,env);
 let payload;try{payload=JSON.parse(raw)}catch{return out({error:'json_invalido'},400,origin,env)}
 const collection=payload?.collection,offset=payload?.offset??0;
 if(!RECONCILE_MIRRORS_V942.has(collection)||!Number.isSafeInteger(offset)||offset<0||offset>5000)
  return out({error:'reconciliacao_nao_permitida'},400,origin,env);
 const config=COLECOES[collection];
 const qs=new URLSearchParams({
  select:'*',order:config.keys.map(k=>k+'.asc').join(','),
  limit:String(RECONCILE_PAGE_V942),offset:String(offset)
 });
 qs.set(config.owner,'eq.'+uid);
 const token=/^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization')||'')?.[1]||'';
 const base=new URL(env.SUPABASE_URL);
 const response=await fetch(base.origin+'/rest/v1/'+encodeURIComponent(collection)+'?'+qs.toString(),{
  method:'GET',headers:{Authorization:'Bearer '+token,apikey:env.SUPABASE_ANON_KEY,Accept:'application/json'},
  redirect:'manual',signal:AbortSignal.timeout(15000)
 }).catch(()=>null);
 if(!response?.ok)return out({error:'origem_indisponivel',code:response?.status||503},424,origin,env);
 if(Number(response.headers.get('content-length')||0)>1200000)return out({error:'lote_grande'},413,origin,env);
 const body=await response.text();
 if(new TextEncoder().encode(body).length>1200000)return out({error:'lote_grande'},413,origin,env);
 let rows;try{rows=JSON.parse(body)}catch{return out({error:'origem_invalida'},502,origin,env)}
 if(!Array.isArray(rows)||rows.length>RECONCILE_PAGE_V942)return out({error:'formato_invalido'},502,origin,env);
 if(rows.some(x=>!x||typeof x!=='object'||String(x[config.owner])!==uid||
    config.keys.some(k=>x[k]===undefined||x[k]===null)))
  return out({error:'isolamento_ou_chave_invalida'},403,origin,env);
 if(rows.length){
  await env.DB.batch(rows.map(x=>env.DB.prepare(
   "INSERT INTO private_documents(owner,collection,doc_key,payload,updated_at) "+
   "VALUES (?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) "+
   "ON CONFLICT(owner,collection,doc_key) DO UPDATE SET "+
   "payload=excluded.payload,updated_at=excluded.updated_at"
  ).bind(uid,collection,JSON.stringify(config.keys.map(k=>x[k])),JSON.stringify(x))));
 }
 const count=await env.DB.prepare(
  'SELECT count(*) AS n FROM private_documents WHERE owner=? AND collection=?'
 ).bind(uid,collection).first();
 const next=offset+rows.length;
 await env.DB.prepare(
  "UPDATE private_migration_progress SET count_rows=?, "+
  "next_offset=CASE WHEN next_offset<? THEN ? ELSE next_offset END, "+
  "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE owner=? AND collection=?"
 ).bind(Number(count?.n)||0,next,next,uid,collection).run();
 return out({ok:true,collection,rows:rows.length,stored:Number(count?.n)||0,
  next_offset:next,finished:rows.length<RECONCILE_PAGE_V942,
  destino:'espelho_sem_cutover'},200,origin,env);
}

import {saudePonteV1245,motivoFalhaD1} from './interno-v1245.mjs';

let saudePonteMemV1485=null;
export async function saudePonteCacheV1485(db,agora=Date.now(),ler=saudePonteV1245){
 if(saudePonteMemV1485&&agora-saudePonteMemV1485.em<60000)return saudePonteMemV1485.v;
 const v=await ler(db).catch(()=>({ok:false}));
 if(v&&v.ok)saudePonteMemV1485={em:agora,v};
 return v;
}export default {
 async fetch(req,env){
  const origin=req.headers.get('origin');
  const allowed=env.ALLOWED_ORIGIN||'https://meudiariotrade.github.io';
  if(origin&&origin!==allowed)return out({error:'origem_negada'},403,origin,env);
  if(req.method==='OPTIONS'){
   if(origin!==allowed)return out({error:'origem_negada'},403,origin,env);
   return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,HEAD,PUT,POST,PATCH,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,Prefer,Accept','Access-Control-Max-Age':'600','Vary':'Origin'}});
  }
  const url=new URL(req.url);
  // v1080: material compartilhado da Central de Aprendizado (leitura pública por link, revogável).
  const pub=/^\/v1\/aprender\/publico\/([a-f0-9]{32})$/.exec(url.pathname);
  if(pub&&req.method==='GET'){
   if(!env.FILES_KV)return out({error:'indisponivel'},503,origin,env);
   const v=await env.FILES_KV.get('pub-aprender:'+pub[1],'text');
   if(!v)return out({error:'link_inexistente_ou_revogado'},404,origin,env);
   let m;try{m=JSON.parse(v)}catch{return out({error:'link_invalido'},404,origin,env)}
   return out({material:m.material,criado:m.criado},200,origin,env);
  }
  // v1485: a saúde da ponte varre o D1; guarda o resultado por 60 s para pedidos repetidos não gastarem leituras.
  if(url.pathname==='/v1/saude/ponte'&&req.method==='GET')return out(await saudePonteCacheV1485(env.DB),200,origin,env);
  if(url.pathname==='/health'&&req.method==='GET')return out({ok:!!env.DB,servico:'diario-sync',fase:'espelho'},env.DB?200:503,origin,env);
  const isDiary=url.pathname==='/v1/diario'&&['GET','PUT'].includes(req.method);
  const isDiaryChunk=(url.pathname==='/v1/diario/lote'&&req.method==='PUT')||(url.pathname==='/v1/diario/lote/finalizar'&&req.method==='POST');
  const isFiles=url.pathname.startsWith('/v1/files/');
  const isMigration=url.pathname.startsWith('/v1/migrate/');
  const isBackup=url.pathname==='/v1/backups'||url.pathname.startsWith('/v1/backups/');
  const isProfit=url.pathname==='/v1/profit-candles';
  const isRecords=url.pathname.startsWith('/v1/records/');
  const isConta=url.pathname==='/v1/conta/excluir';
  const isAprender=url.pathname==='/v1/aprender/compartilhar'||url.pathname.startsWith('/v1/aprender/compartilhar/');
  // v1501: alertas de Meus Estudos conferidos com o app fechado (lista no KV privado, por conta).
  const isEstudosAlertas=url.pathname==='/v1/estudos/alertas'||url.pathname==='/v1/estudos/alertas/disparo';
  if(!isDiary&&!isDiaryChunk&&!isFiles&&!isMigration&&!isBackup&&!isProfit&&!isRecords&&!isConta&&!isAprender&&!isEstudosAlertas)return out({error:'nao_encontrado'},404,origin,env);
  if(!env.DB)return out({error:'db_indisponivel'},503,origin,env);
  const uid=await owner(req,env);
  if(!uid)return out({error:'login_invalido'},401,origin,env);
  if(isDiaryChunk)return diarioLotes(req,env,uid,url,origin);
  if(isConta)return excluirContaV1061(req,env,uid,origin);
  if(isEstudosAlertas)return rotaEstudosAlertasV1501(req,env,uid,url,origin,out);
  if(isAprender)return compartilharAprenderV1080(req,env,uid,url,origin);
  if(isFiles)return arquivos(req,env,uid,url,origin);
  if(isBackup)return backups(req,env,uid,url,origin);
  if(isProfit)return profitCandles(req,env,uid,url,origin);
  if(isRecords)return privateRecords(req,env,uid,url,origin);
  if(isMigration)return url.pathname==='/v1/migrate/reconcile'?
   reconciliarEspelhoV942(req,env,uid,origin):importarColecao(req,env,uid,url,origin);
  if(req.method==='GET'){
   const meta=url.searchParams.get('meta')==='1';
   const found=await row(env.DB,uid,meta);
   if(!found)return out({exists:false,revision:null,source_mt:0},200,origin,env);
   const base={exists:true,revision:found.revision,source_mt:found.source_mt};
   if(meta)return out(base,200,origin,env);
   const inicio=JSON.stringify({...base,updated_at:found.updated_at}).slice(0,-1);
   // Com gz=1 o aparelho recebe o pacote como está guardado e abre lá; sem ele, o texto segue sem ser refeito.
   if(url.searchParams.get('gz')==='1'&&String(found.payload).startsWith('gz1:'))return outTexto(inicio+',"gz":"'+found.payload+'"}',origin,env);
   return outTexto(inicio+',"data":'+await desempacotarSnapshot(found.payload)+'}',origin,env);
  }
  if(Number(req.headers.get('content-length')||0)>LIMIT)return out({error:'muito_grande'},413,origin,env);
  const text=await req.text();
  if(new TextEncoder().encode(text).length>LIMIT)return out({error:'muito_grande'},413,origin,env);
  let body;
  try{body=JSON.parse(text);}catch{return out({error:'json_invalido'},400,origin,env);}
  // v1712: o aparelho pode mandar o diário já comprimido (um pedido em vez de um por pedaço).
  const emGz=typeof body?.gz==='string',data=body?.data;
  const mt=Number(emGz?body.source_mt:data?.mt);
  if((!emGz&&(!data||typeof data!=='object'||Array.isArray(data)))||!Number.isSafeInteger(mt)||mt<0||mt>Date.now()+86400000)return out({error:'dados_invalidos'},400,origin,env);
  let payload;
  if(emGz){
   if(body.gz.length>MAX_TEXTO_D1)return out({error:'muito_grande',detail:'mesmo_comprimido'},413,origin,env);
   if(!GZ_RE.test(body.gz))return out({error:'dados_invalidos'},400,origin,env);
   payload=body.gz;
  }else{
   const json=JSON.stringify(data);
   if(new TextEncoder().encode(json).length>LIMIT)return out({error:'muito_grande'},413,origin,env);
   payload=await empacotarSnapshot(json);
   if(payload===null)return out({error:'muito_grande'},413,origin,env);
  }
  const expected=body.expected_revision;
  if(expected!==null&&(!Number.isSafeInteger(expected)||expected<1))return out({error:'revisao_invalida'},400,origin,env);
  let result;
  try{
   if(expected===null){
    result=await env.DB.prepare('INSERT OR IGNORE INTO diario_snapshots(user_id,revision,source_mt,payload) VALUES (?,1,?,?)').bind(uid,mt,payload).run();
    if(result.meta?.changes===1)return out({saved:true,revision:1,source_mt:mt},200,origin,env);
   }else{
    result=await env.DB.prepare("UPDATE diario_snapshots SET payload=?,source_mt=?,revision=revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=? AND revision=? AND source_mt<=?").bind(payload,mt,uid,expected,mt).run();
    if(result.meta?.changes===1)return out({saved:true,revision:expected+1,source_mt:mt},200,origin,env);
   }
  }catch(err){
   return out({error:'d1_gravacao',detail:String(err?.message||err).slice(0,140)},500,origin,env);
  }
  const newer=await row(env.DB,uid,true);
  return out({saved:false,revision:newer?.revision??null,source_mt:newer?.source_mt??0,reason:'conflito'},409,origin,env);
 }
};