const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync('src/studies/'+p+'.js','utf8');
test('todas as centrais e exportações permanecem no bundle, sem novos acessos ao Supabase',()=>{
 const files=['central-aprendizado','central-pratica','graficos-editoriais','exportacoes-editoriais','academia-mercado','mercado-pratica','central-editorial','identidade-editorial'];
 const rel=fs.readFileSync('release.config.json','utf8');
 for(const p of files){new vm.Script(read(p));assert.ok(rel.includes('src/studies/'+p+'.js'))}
 assert.doesNotMatch(read('identidade-editorial'),/\bfetch\s*\(|setInterval|supabase/i);
 assert.doesNotMatch(read('central-pratica'),/\/functions\/v1\/conhecimento-ia/);
});
test('conta e payload público minimizado, sem anexos ou metadados particulares',()=>{
 const w={addEventListener(){}},doc={createElement:()=>({}),head:{appendChild(){}},readyState:'complete',addEventListener(){},getElementById(){return null}};
 const session={uid:'A',at:'token'};
 const ctx={window:w,document:doc,SESS:session,setTimeout:()=>0,location:{hash:''},history:{}};
 vm.runInNewContext(read('central-pratica'),ctx);
 const P=w.CentralPratica,m=P._normaliza({titulo:'T',resumo:'R',publicacao:'Texto'},{tema:'Privado',obra:'Livro privado',fonte:'Particular',link:'https://example.com/privado',fontes:['Livro privado'],tipo:'estudio',nivel:'ini'});
 const pub=P._publico({...m,id:'x',imagem:'secreto',links:[1],dadosPessoais:'secreto'});
 assert.equal(pub.publicacao,'Texto');assert.equal(pub.origem.link,undefined);assert.equal(pub.origem.obra,undefined);assert.equal(pub.fontes,undefined);assert.equal(pub.imagem,undefined);assert.equal(pub.dadosPessoais,undefined);
 P._estado.material=m;P._estado.indice={itens:[{id:'privado'}]};session.uid='B';P.vistaEstudio();assert.equal(P._estado.material,null);assert.equal(P._estado.indice,null);
});
test('rolagem e prévia iOS ligadas a todos os exportadores de PNG',()=>{
 const id=read('identidade-editorial'),cp=read('central-pratica'),ca=read('central-aprendizado'),g=read('graficos-editoriais');
 assert.match(id,/DiarioScrollAbas\?\.capture/);assert.match(id,/DiarioScrollAbas\?\.restore/);assert.match(id,/touch-action:pan-x pan-y/);
 assert.match(id,/navigator\.share\(\{files:\[file\]\}\)/);assert.match(ca,/previewPNG\(cv\.toDataURL/);assert.match(g,/data-eg-preview/);
 assert.match(cp,/DiarioIdentidadeEditorial\.repor/);assert.match(cp,/Revise a publicação antes de criar um link público/);
});
