const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const read=p=>fs.readFileSync(p,'utf8');
const worker=read('cloudflare/diario-screeners/material-estudo-v1140.mjs');
function setup(){
 const calls=[],storage=new Map();
 const src=worker.replace(/^import .*;$/gm,'').replace('export async function','async function');
 const ctx={Request,Response,AbortSignal,TextEncoder,Uint8Array,crypto:webcrypto,Date,Set,JSON,
  autenticarUsuario:async(_env,req)=>req.headers.get('Authorization')==='Bearer test'?'test-user':null,
  generate:async(_env,prompt,edition,validate)=>{
   calls.push({prompt,edition});
   const resultado=prompt.includes('subtópicos novos')?{itens:[{nome:'Exemplo',definicao:'Exemplo didático'}]}:{titulo:'Tendências',resumo:'Explicação',slides:[{titulo:'1'},{titulo:'2'},{titulo:'3'}],mapa:{centro:'Tendências'},publicacao:'Texto didático. '.repeat(50)};
   assert.ok(validate(resultado));return {text:JSON.stringify({resultado})};
  }};
 const fn=vm.runInNewContext(src+'\nmaterialEstudoV1140',ctx);
 const env={SCREENER_CACHE:{get:async k=>storage.get(k),put:async(k,v)=>storage.set(k,v)}};
 const req=(body,auth=true)=>new Request('https://worker.test/v1/material-estudo',{method:'POST',headers:{Origin:'https://meudiariotrade.github.io','Content-Type':'application/json',...(auth?{Authorization:'Bearer test'}:{})},body:JSON.stringify(body)});
 return {fn,env,req,calls};
}
test('Estúdio usa Worker direto e busca local sem chamadas legadas',()=>{
 const app=read('src/studies/central-pratica.js'),brain=read('src/ai/cerebro-ia.js');
 assert.doesNotMatch(app,/\/functions\/v1\/conhecimento-ia/);
 assert.match(app,/\/v1\/material-estudo/);assert.match(app,/buscar_estudio/);assert.match(app,/obras_estudio/);
 assert.match(brain,/obra\.tipo!=='Livro_PDF'/);assert.match(brain,/obra\.id!==editorial\.obra_id/);
 assert.match(app,/data-cp-copiar-publicacao/);assert.match(app,/data-cp-salvar-publicacao/);
 assert.match(read('cloudflare/diario-screeners/index.mjs'),/materialEstudoV1140\(request,env\)/);
 assert.doesNotMatch(worker,/rest\/v1|functions\/v1|SUPABASE_SERVICE_ROLE_KEY/);
});
test('Worker exige autenticação, protege obra selecionada e não chama IA sem trechos',async()=>{
 const {fn,env,req,calls}=setup();
 assert.equal((await fn(req({acao:'material',tema:'Dow'},false),env)).status,401);
 assert.equal((await fn(req({acao:'material',tipo:'livro',tema:'Dow',obra:'Livro A',trechos:[{obra:'Livro B',trecho:'Outro conteúdo'}]}),env)).status,404);
 assert.equal(calls.length,0);
});
test('Publicação usa trechos fornecidos, devolve resultado sem armazenar texto',async()=>{
 const {fn,env,req,calls}=setup();
 const r=await fn(req({acao:'material',tipo:'livro',tema:'Tendências',obra:'Livro A',modo:'publicacao',trechos:[{obra:'Livro A',trecho:'Conceito A'},{obra:'Livro B',trecho:'Conceito B'}]}),env);
 assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
 const j=await r.json();assert.deepEqual(j.fontes,['Livro A']);assert.ok(j.resultado.publicacao.length>=600);
 assert.equal(calls[0].edition,'material-estudio');assert.match(calls[0].prompt,/Conceito A/);assert.doesNotMatch(calls[0].prompt,/Conceito B/);
});
test('Expansão do mapa usa o mesmo Worker',async()=>{
 const {fn,env,req}=setup();
 const r=await fn(req({acao:'expandir_mapa',tema:'Tendência',ramo:'Pivôs',existentes:['Topo']}),env);
 assert.equal(r.status,200);assert.equal((await r.json()).itens[0].nome,'Exemplo');
});
