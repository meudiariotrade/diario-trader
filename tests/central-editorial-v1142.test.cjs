const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const E=require('../src/studies/central-editorial.js');
const mem=new Map();global.localStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
if(!global.crypto)global.crypto=require('node:crypto').webcrypto;
test('calendário de Brasília, semanas e pautas idempotentes',()=>{
 assert.equal(E.hoje(new Date('2026-11-30T01:30:00Z')),'2026-11-29');
 assert.equal(E.segunda('2026-11-29'),'2026-11-23');
 assert.equal(E.planejarSemana('A','2026-11-29'),7);
 assert.equal(E.planejarSemana('A','2026-11-29'),0);
 assert.equal(E.ler('A').pautas.length,7);
 assert.equal(E.ler('B').pautas.length,0);
 assert.throws(()=>E.cadastrar('B',{tema:'Teste',serie:'grafico',data:'2026-02-30'}));
});
test('revisão exige checklist completo e alteração volta ao rascunho; histórico permanece',()=>{
 const id='aabbcc',texto='Exemplo original e revisado.',checks=E.checks.map(x=>x[0]);
 assert.equal(E.estado('C',id,texto).status,'rascunho');
 assert.throws(()=>E.publicado('C',id,texto));
 assert.equal(E.revisar('C',id,texto,[checks[0]]).status,'revisao');
 assert.equal(E.revisar('C',id,texto,checks).status,'pronto');
 assert.equal(E.publicado('C',id,texto,new Date('2026-11-29T20:00:00Z'),'Exemplo').status,'publicado');
 assert.equal(E.estado('C',id,texto+' Corrigido').status,'rascunho');
 E.invalidate('C',id,texto+' Corrigido');
 assert.equal(E.ler('C').historico.length,1);
 assert.equal(E.estado('D',id,texto).status,'rascunho');
});
test('pauta vinculada ao material, remoção não apaga revisão, e interface escapa conteúdo',()=>{
 const p=E.cadastrar('E',{tema:'<script> tema',serie:'grafico',data:'2026-11-30'},'pauta1');
 E.vincular('E',p.id,'mat1','Texto de exemplo');
 const html=E.painel('E',{data:'2026-11-30'},[{id:'mat1',titulo:'<img>',publicacao:true}]);
 assert.match(html,/&lt;script&gt;/);assert.match(html,/data-cp-abrir="mat1"/);
 E.remover('E',p.id);assert.equal(E.ler('E').pautas.length,0);assert.ok(E.ler('E').materiais.mat1);
});
test('integração preserva publicação explícita e não adiciona chamadas remotas',()=>{
 const src=fs.readFileSync('src/studies/central-editorial.js','utf8'),app=fs.readFileSync('src/studies/central-pratica.js','utf8');new vm.Script(app);
 assert.match(app,/CE\.vincular|DiarioCentralEditorial\.vincular/);
 assert.match(app,/CE\.revisar/);assert.match(app,/CE\.publicado/);
 assert.match(app,/Conclua o checklist de revisão antes de copiar/);
 assert.doesNotMatch(src,/\bfetch\s*\(|supabase|setInterval/i);
 assert.match(fs.readFileSync('release.config.json','utf8'),/src\/studies\/central-editorial.js/);
});
