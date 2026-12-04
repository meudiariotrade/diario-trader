'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const mod=()=>import('../cloudflare/diario-radar/segredos-v1041.mjs');
const ENV_OK={VAPID_PUBLIC:'pub-teste',VAPID_PRIVATE:'priv-teste',VAPID_SUBJECT:'mailto:a@b.c',RESEND_API_KEY:'re_teste'};

test('lê as 4 chaves somente dos bindings do Worker',async()=>{
 const {segredoV1041}=await mod();
 assert.equal(await segredoV1041(ENV_OK,'diario_vapid_public'),'pub-teste');
 assert.equal(await segredoV1041(ENV_OK,'diario_vapid_private'),'priv-teste');
 assert.equal(await segredoV1041(ENV_OK,'diario_vapid_subject'),'mailto:a@b.c');
 assert.equal(await segredoV1041(ENV_OK,'diario_resend_api_key'),'re_teste');
});

test('aliases VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY aceitos; nome principal tem prioridade',async()=>{
 const {segredoV1041}=await mod();
 assert.equal(await segredoV1041({VAPID_PUBLIC_KEY:'pub-alias'},'diario_vapid_public'),'pub-alias');
 assert.equal(await segredoV1041({VAPID_PRIVATE_KEY:'priv-alias'},'diario_vapid_private'),'priv-alias');
 assert.equal(await segredoV1041({VAPID_PRIVATE:'priv-principal',VAPID_PRIVATE_KEY:'priv-alias'},'diario_vapid_private'),'priv-principal');
});

test('binding ausente: erro claro nomeando o binding e log seguro só com nomes',async()=>{
 const {segredoV1041}=await mod();
 const logs=[];const original=console.error;console.error=(...a)=>logs.push(a.join(' '));
 try{
  await assert.rejects(()=>segredoV1041({VAPID_PUBLIC:'pub-teste'},'diario_vapid_private'),/VAPID_PRIVATE/);
  await assert.rejects(()=>segredoV1041({},'diario_resend_api_key'),/RESEND_API_KEY/);
 }finally{console.error=original;}
 assert.equal(logs.length,2);
 assert.match(logs[0],/VAPID_PRIVATE/);assert.match(logs[1],/RESEND_API_KEY/);
 assert.doesNotMatch(logs.join(' '),/pub-teste/);
});

test('sem fallback: o D1 não é consultado nem como reserva',async()=>{
 const {segredoV1041}=await mod();
 const historicoProibido={prepare(){throw new Error('D1 não deve ser consultado');}};
 await assert.rejects(()=>segredoV1041({HISTORICO:historicoProibido},'diario_vapid_private'),/VAPID_PRIVATE/);
 assert.equal(await segredoV1041({HISTORICO:historicoProibido,VAPID_PRIVATE:'priv-teste'},'diario_vapid_private'),'priv-teste');
});

test('chave fora da lista continua proibida',async()=>{
 const {segredoV1041}=await mod();
 await assert.rejects(()=>segredoV1041(ENV_OK,'GEMINI_API_KEY'),/Chave não autorizada/);
});

test('status mostra só nomes e presença de bindings, nunca valores',async()=>{
 const {statusSegredosV1041}=await mod();
 const t=await (await statusSegredosV1041({VAPID_PRIVATE:'valor-que-nao-pode-vazar'})).text();
 assert.doesNotMatch(t,/valor-que-nao-pode-vazar/);
 assert.match(t,/diario_vapid_private/);assert.match(t,/VAPID_PRIVATE/);
 const j=JSON.parse(t);
 assert.equal(j.ok,true);assert.equal(j.fonte,'bindings do Worker');
 assert.deepEqual(j.faltando,['diario_vapid_public','diario_vapid_subject','diario_resend_api_key']);
 const completo=JSON.parse(await (await statusSegredosV1041(ENV_OK)).text());
 assert.deepEqual(completo.faltando,[]);
});

test('caminho de segredos do radar sem a tabela nem a RPC antigas',()=>{
 const arquivos=['cloudflare/diario-radar/segredos-v1041.mjs','cloudflare/diario-radar/producao-v892.mjs','cloudflare/diario-radar/funcoes-locais-v1062.mjs'];
 for(const caminho of arquivos){
  const fonte=fs.readFileSync(caminho,'utf8');
  assert.doesNotMatch(fonte,/cf_segredos_v1041/,caminho);
  assert.doesNotMatch(fonte,/segredos_cloudflare_v1041/,caminho);
  assert.doesNotMatch(fonte,/copiarSegredosV1041/,caminho);
 }
 const seg=fs.readFileSync(arquivos[0],'utf8');
 assert.doesNotMatch(seg,/HISTORICO/);
 assert.doesNotMatch(seg,/SUPABASE/);
});
