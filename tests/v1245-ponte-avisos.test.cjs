'use strict';
// v1245 — Avisos (notificar no diario-radar) leem cotações e grade de opções da ponte nova na Cloudflare.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const U1='11111111-1111-4111-8111-111111111111',U2='22222222-2222-4222-8222-222222222222';
test('interceptador: cotacoes e opcoes_grade com user_id=in.(…) vêm das ligações internas; resto segue o caminho antigo',async()=>{
 const {atenderProfitV1245}=await import('../cloudflare/diario-radar/profit-cloudflare-v1245.mjs');
 const agora=Date.now(),rec=new Date(agora-60000).toISOString(),velho=new Date(agora-3*3600000).toISOString();
 const screeners={cotacoesProfit:async uids=>{assert.deepEqual(uids,[U1,U2]);return [{user_id:U1,ticker:'PETR4',ult:41.2,updated_at:rec},{user_id:U2,ticker:'VALE3',ult:57,updated_at:velho}]}};
 const sync={gradeOpcoes:async(uids,desde)=>{assert.ok(Date.parse(desde)>0);return [{user_id:U1,ativo:'PETR4',spot:41.2,series:[{s:'PETRL410'}],updated_at:rec}]}};
 const base='https://vdzwydizostutukppcsj.supabase.co/rest/v1/';
 const desde5=encodeURIComponent(new Date(agora-5*60000).toISOString());
 let r=await atenderProfitV1245(base+'cotacoes?select=ticker,ult,updated_at&user_id=in.(%22'+U1+'%22,%22'+U2+'%22)&updated_at=gte.'+desde5,{method:'GET'},{screeners,sync});
 assert.equal(r.headers.get('X-Diario-Origem'),'cloudflare-v1245');assert.deepEqual(await r.json(),[{ticker:'PETR4',ult:41.2,updated_at:rec}],'só cotação recente e só os campos pedidos');
 r=await atenderProfitV1245(base+'opcoes_grade?select=user_id,ativo,spot,series&user_id=in.('+U1+')&updated_at=gte.'+desde5,{method:'GET'},{screeners,sync});
 assert.equal((await r.json())[0].ativo,'PETR4');
 assert.equal(await atenderProfitV1245(base+'cotacoes?select=ticker',{method:'GET'},{screeners,sync}),null,'sem filtro por usuário: caminho antigo');
 assert.equal(await atenderProfitV1245(base+'cotacoes?user_id=in.('+U1+')',{method:'POST'},{screeners,sync}),null,'escrita: caminho antigo');
 assert.equal(await atenderProfitV1245(base+'push_subs?user_id=in.('+U1+')',{method:'GET'},{screeners,sync}),null,'outras tabelas: caminho antigo');
 assert.equal(await atenderProfitV1245(base+'cotacoes?user_id=in.('+U1+')',{method:'GET'},{}),null,'sem ligação: caminho antigo');
});
test('leituras internas: só donos válidos, só a coleção da grade, só registros recentes',async()=>{
 const {gradeOpcoesV1245,saudePonteV1245}=await import('../cloudflare/diario-sync/interno-v1245.mjs');
 const {cotacoesProfitV1245}=await import('../cloudflare/diario-screeners/interno-v1245.mjs');
 let sql='',binds=[];const db={prepare:q=>({bind:(...b)=>{sql=q;binds=b;return {all:async()=>({results:[{owner:U1,payload:JSON.stringify({ativo:'PETR4',spot:41,series:[1]}),updated_at:'2026-12-04T15:00:00.000Z'},{owner:U1,payload:'x',updated_at:'z'}]})}},first:async()=>({ultima:'2026-12-04T15:00:00.000Z'})})};
 const g=await gradeOpcoesV1245(db,[U1,'nao-e-uuid'],'2026-12-04T14:30:00Z');
 assert.match(sql,/collection=\? AND owner IN \(\?\) AND updated_at>=\?/);assert.deepEqual(binds,['opcoes_grade',U1,'2026-12-04T14:30:00.000Z']);
 assert.deepEqual(g,[{user_id:U1,ativo:'PETR4',spot:41,series:[1],updated_at:'2026-12-04T15:00:00.000Z'}]);
 assert.deepEqual(await gradeOpcoesV1245(db,['x'],''),[]);
 assert.deepEqual(await saudePonteV1245(db),{ok:true,grade_ultima_gravacao:'2026-12-04T15:00:00.000Z'},'saúde sem dono e sem conteúdo');
 const ns={idFromName:n=>n,get:id=>({fetch:async(url,o)=>{assert.equal(o.method,'GET');return Response.json(id===U1?{ok:true,received_at:'r',cotacoes:[{ticker:'PETR4',ult:41,updated_at:'u'}]}:{ok:false},{status:id===U1?200:404})}})};
 assert.deepEqual(await cotacoesProfitV1245(ns,[U1,U2,'lixo']),[{user_id:U1,ticker:'PETR4',ult:41,updated_at:'u',var:null,abe:null,fec:null,neg:null,dat:null,hor:null}]);
});
test('ligações: radar usa entrypoints internos; workers expõem InternoV1245 fora do index.mjs; avisos filtram por usuário',()=>{
 const w=fs.readFileSync('cloudflare/diario-radar/wrangler.jsonc','utf8');
 assert.match(w,/"binding": "SCREENERS_INTERNO",\s*"service": "diario-screeners-quant",\s*"entrypoint": "InternoV1245"/);
 assert.match(w,/"binding": "SYNC_INTERNO",\s*"service": "diario-sync",\s*"entrypoint": "InternoV1245"/);
 for(const x of ['diario-sync','diario-screeners']){
  assert.match(fs.readFileSync('cloudflare/'+x+'/wrangler.jsonc','utf8'),/"main": "worker-v1245\.mjs"/);
  const e=fs.readFileSync('cloudflare/'+x+'/worker-v1245.mjs','utf8');assert.match(e,/export class InternoV1245 extends WorkerEntrypoint/);assert.match(e,/export \{default\} from '\.\/index\.mjs'/);
  assert.doesNotMatch(fs.readFileSync('cloudflare/'+x+'/index.mjs','utf8'),/cloudflare:workers/,'index.mjs continua importável no Node');
 }
 const n=fs.readFileSync('supabase/functions/notificar/index.ts','utf8');
 assert.equal((n.match(/\.from\('cotacoes'\)\.select\('[^']*'\)\.in\('user_id', uidsCotV1245\)\.gte\('updated_at'/g)||[]).length,6);
 const f=fs.readFileSync('cloudflare/diario-radar/funcoes-locais-v1062.mjs','utf8');assert.match(f,/atenderProfitV1245\(input, init, \{ screeners, sync \}\)/);
});
