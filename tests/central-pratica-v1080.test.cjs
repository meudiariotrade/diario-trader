'use strict';
// v1080 — Central de Aprendizado, etapas 3 a 5: material validado, links revogáveis e IA só sob demanda.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const worker=()=>import('../cloudflare/diario-sync/index.mjs');
const uid='11111111-1111-4111-8111-111111111111',outro='22222222-2222-4222-8222-222222222222';
const origin='https://meudiariotrade.github.io',token='a'.repeat(32);

function ambiente(){
 const kv=new Map();
 const FILES_KV={async get(k){return kv.has(k)?kv.get(k).v:null},async put(k,v,o){kv.set(k,{v,m:o&&o.metadata})},async delete(k){kv.delete(k)},
  async list({prefix}){return {keys:[...kv.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name,metadata:kv.get(name).m})),list_complete:true}}};
 const DB={prepare(){return {bind(){return this},async run(){return {meta:{changes:1}}},async first(){return null},async all(){return {results:[]}}}}};
 return {kv,env:{ALLOWED_ORIGIN:origin,SUPABASE_URL:'https://sample.supabase.co',SUPABASE_ANON_KEY:'public',DB,FILES_KV}};
}
const auth=(quem=uid)=>async(url,init)=>{const u=String(url);
 if(u.endsWith('/auth/v1/user'))return Response.json({id:quem,email:'pessoa@exemplo.test'});
 if(u.includes('/auth/v1/token'))return Response.json({user:{id:quem}});
 return new Response('{}',{status:404})};
const req=(path,init={})=>new Request('https://diario-sync.test'+path,{...init,headers:{Origin:origin,...(init.auth===false?{}:{Authorization:'Bearer '+token}),'Content-Type':'application/json',...(init.headers||{})}});

test('v1080: link compartilhado é criado pelo dono, abre sem login e é revogável',async()=>{
 const {default:w}=await worker(),a=ambiente(),orig=global.fetch;global.fetch=auth();
 try{
  const material={titulo:'Payroll',resumo:'Resumo',slides:[]};
  const r=await w.fetch(req('/v1/aprender/compartilhar',{method:'POST',body:JSON.stringify({material})}),a.env);
  assert.equal(r.status,200);const {id}=await r.json();assert.match(id,/^[a-f0-9]{32}$/);
  const pub=await w.fetch(req('/v1/aprender/publico/'+id,{method:'GET',auth:false}),a.env);
  assert.equal(pub.status,200);assert.equal((await pub.json()).material.titulo,'Payroll');
  global.fetch=auth(outro);
  assert.equal((await w.fetch(req('/v1/aprender/compartilhar/'+id,{method:'DELETE'}),a.env)).status,404,'outra pessoa não revoga');
  global.fetch=auth();
  assert.equal((await w.fetch(req('/v1/aprender/compartilhar/'+id,{method:'DELETE'}),a.env)).status,200);
  assert.equal((await w.fetch(req('/v1/aprender/publico/'+id,{method:'GET',auth:false}),a.env)).status,404,'revogado');
  assert.equal((await w.fetch(req('/v1/aprender/compartilhar',{method:'POST',body:JSON.stringify({material:{resumo:'sem título'}})}),a.env)).status,400);
  assert.equal((await w.fetch(req('/v1/aprender/compartilhar',{method:'POST',auth:false,body:JSON.stringify({material})}),a.env)).status,401);
 }finally{global.fetch=orig}
});

test('v1080: excluir a conta remove também os links públicos do usuário',async()=>{
 const {default:w}=await worker(),a=ambiente(),orig=global.fetch;global.fetch=auth();
 try{
  const r=await w.fetch(req('/v1/aprender/compartilhar',{method:'POST',body:JSON.stringify({material:{titulo:'X'}})}),a.env);const {id}=await r.json();
  assert.ok(a.kv.has('pub-aprender:'+id));
  const ex=await w.fetch(req('/v1/conta/excluir',{method:'POST',body:JSON.stringify({senha:'certa',confirma:'EXCLUIR'})}),a.env);
  assert.equal(ex.status,200);assert.ok(!a.kv.has('pub-aprender:'+id));assert.equal(a.kv.size,0);
 }finally{global.fetch=orig}
});

test('v1080: bucket privado "aprender" aceito nos arquivos do usuário',()=>{
 const src=fs.readFileSync('cloudflare/diario-sync/index.mjs','utf8');
 assert.match(src,/const BUCKETS=new Set\(\[[^\]]*'aprender'/);
});

test('v1080: Cérebro gera material estruturado sem inventar dados e sem expor provedores',()=>{
 const src=fs.readFileSync('supabase/functions/conhecimento-ia/index.ts','utf8');
 assert.match(src,/b\.acao==='material'/);
 assert.match(src,/Separe FATOS/);assert.match(src,/Não invente números, consenso, cotações nem reação de mercado/);
 assert.match(src,/sem mencionar provedores ou modelos de IA/);
 assert.match(src,/ANTES, DURANTE e DEPOIS/);
});

test('v1080: app normaliza o material, descarta questões inválidas e não publica a entrada original',()=>{
 const src=fs.readFileSync('src/studies/central-pratica.js','utf8');
 const w={addEventListener(){}};const doc={createElement:()=>({}),head:{appendChild(){}},readyState:'complete',addEventListener(){},getElementById(){return null}};
 new Function('window','document','setTimeout','location','history',src)(w,doc,()=>0,{hash:''},{});
 const P=w.CentralPratica;assert.ok(P,'módulo carregado');
 const m=P._normaliza({titulo:'T',resumo:'R',quiz:[{pergunta:'Q',alternativas:['a','b'],correta:1,explicacao:'e'},{pergunta:'Q2',alternativas:['a'],correta:3}],mapa:{centro:'C',ramos:[{titulo:'a'},{titulo:'b'},{titulo:'c'}]}},{tipo:'noticia',nivel:'ini',tema:'segredo do usuário',link:'javascript:alert(1)'});
 assert.equal(m.quiz.length,1,'questão inválida descartada');
 assert.equal(m.origem.link,'','link não https descartado');
 assert.ok(m.slides.length>=1);
 const pub=P._publico({...m,id:'x',links:[1]});
 assert.ok(!('id' in pub)&&!('links' in pub)&&!('tema' in pub.origem),'sem id, links nem entrada original');
 assert.doesNotMatch(src,/setInterval|rest\/v1\//,'sem polling e sem tabelas novas');
});

test('v1080: o Estúdio abre pela Biblioteca (Criar material) e o pacote inclui o módulo',()=>{
 const nav=fs.readFileSync('src/domains/layers/02-carteira-e-terminal.js','utf8');
 // v1664: o Estúdio sai da barra e vira o botão "Criar material" da Biblioteca (mesma vista "estd").
 assert.match(nav,/liv: \["liv", "cnpi", "fac", "pl", "resumos", "estd"\]/);
 assert.match(nav,/data-dt397-view="estd">Criar material/);
 assert.ok(JSON.stringify(JSON.parse(fs.readFileSync('release.config.json','utf8'))).includes('src/studies/central-pratica.js'));
});

test('v1081: PowerPoint editável sob demanda, com licença e publicado como arquivo estático',()=>{
 const rel=JSON.parse(fs.readFileSync('release.config.json','utf8'));
 assert.ok(rel.coreExtra.includes('pptxgen.bundle.js')&&rel.coreExtra.includes('LICENSE-pptxgenjs.txt'));
 assert.match(fs.readFileSync('LICENSE-pptxgenjs.txt','utf8'),/MIT/);
 assert.match(fs.readFileSync('pptxgen.bundle.js','utf8').slice(0,80),/PptxGenJS 3\.12\.0/);
 const src=fs.readFileSync('src/studies/central-pratica.js','utf8');
 assert.match(src,/carregarScript\('pptxgen\.bundle\.js','PptxGenJS'\)/,'carregado só ao exportar');
 assert.match(src,/\['pptx','PowerPoint editável'\]/);
});
test('v1081: imagem anexada é reduzida no aparelho e a IA lê só o que é legível',()=>{
 const app=fs.readFileSync('src/studies/central-pratica.js','utf8'),fn=fs.readFileSync('supabase/functions/conhecimento-ia/index.ts','utf8');
 assert.match(app,/Math\.min\(1,1280\/Math\.max/);assert.match(app,/url\.length>1100000/);
 assert.match(fn,/Extraia SOMENTE o que é legível/);assert.match(fn,/Não invente valores/);
});
test('v1081: sumário dos livros fica no Diário sincronizado e vira um botão por capítulo',()=>{
 const app=fs.readFileSync('src/studies/central-pratica.js','utf8');
 assert.match(app,/p\.sumarios=p\.sumarios\|\|\{\}/);assert.match(app,/data-cp-cap=/);
});
test('v1081: Estudos remonta sem empilhar uma segunda página (tela única)',()=>{
 const nav=fs.readFileSync('src/domains/layers/02-carteira-e-terminal.js','utf8');
 assert.match(nav,/querySelectorAll\(":scope > \[data-dt393-pagina\]"\)\.forEach\(\(x\) => x\.remove\(\)\)/);
});
