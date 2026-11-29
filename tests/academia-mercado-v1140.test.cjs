const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const A=require('../src/studies/academia-mercado.js');
test('Academia tem nove trilhas e 45 aulas originais completas, IDs únicos e ordem estável',()=>{
 assert.equal(A.trilhas.length,9);assert.equal(A.aulas.length,45);
 assert.equal(new Set(A.aulas.map(x=>x.id)).size,45);
 for(const t of A.trilhas)for(const [i,a] of t.aulas.entries()){
  assert.equal(a.ordem,i+1);assert.equal(a.trilha,t.id);
  for(const key of ['titulo','conceito','exemplo','erro','pergunta','resposta'])assert.ok(a[key].length>5,key+' '+a.id);
  assert.ok(A.entrada(a).includes(a.conceito));
 }
});
test('progresso local isolado por conta e conclusão reversível',()=>{
 const mem=new Map();global.localStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
 try{
  const id=A.aulas[0].id;
  assert.equal(A.marcar('conta-A',id),true);assert.equal(A.progresso('conta-A')[id],true);
  assert.equal(A.progresso('conta-B')[id],undefined);
  assert.equal(A.marcar('conta-A',id),true);assert.equal(A.progresso('conta-A')[id],undefined);
  assert.equal(A.marcar('conta-A','inexistente'),false);
 }finally{delete global.localStorage}
});
test('aula estática, ações explícitas e integração com Estúdio sem nova dependência remota',()=>{
 const html=A.painel('local',{trilha:'tecnica',aula:'tecnica-medias'});
 assert.match(html,/Médias móveis simples e exponenciais/);
 assert.match(html,/Exemplo hipotético/);assert.match(html,/data-ac-gerar="publicacao"/);
 assert.match(html,/data-ac-concluir="tecnica-medias"/);
 const main=fs.readFileSync('src/studies/central-pratica.js','utf8');
 assert.match(main,/DiarioAcademiaMercado/);assert.match(main,/entrada:A\.entrada\(a\)/);
 assert.match(main,/modo:ds\.acGerar==='publicacao'\?'publicacao':'estudo'/);
 assert.doesNotMatch(fs.readFileSync('src/studies/academia-mercado.js','utf8'),/\bfetch\s*\(|supabase|setInterval/i);
 assert.ok(JSON.stringify(JSON.parse(fs.readFileSync('release.config.json','utf8'))).includes('src/studies/academia-mercado.js'));
});
