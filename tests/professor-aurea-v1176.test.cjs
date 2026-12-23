const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../src/studies/academia-mercado.js'),P=require('../src/studies/professor-aurea-v1176.js');
const scope={};vm.runInNewContext(fs.readFileSync('src/studies/central-conteudo-economia.js','utf8'),scope);const E=scope.CentralEcoConteudo;
test('v1176: as 182 aulas da Academia mantêm o conteúdo, ID, exercício e ações',()=>{
 assert.equal(A.aulas.length,182);assert.equal(A.trilhas.length,20);
 for(const a of A.aulas){const m=P.materialAcademia(a);assert.equal(m.titulo,a.titulo);assert.equal(m.resumo,a.conceito);assert.equal(m.conceitos[0][1],a.exemplo);assert.equal(m.observar[0],a.erro);assert.deepEqual(m.flash,[[a.pergunta,a.resposta]]);
  const html=A.painel('teste',{aula:a.id,trilha:a.trilha});assert.match(html,/pa-capa/);assert.match(html,/data-ac-professor="avaliar"/);assert.ok(html.includes('data-ac-concluir="'+a.id+'"'));assert.match(html,/data-ac-colecao/);
  for(const modo of Object.keys(P.MODOS)){const q=P.pergunta(m,modo);assert.ok(q.includes(a.conceito));assert.ok(q.includes(a.exemplo));assert.ok(q.includes('Não atribua afirmações a livros sem trechos disponíveis'))}
 }
});
test('v1176: Economia do Zero preserva todos os níveis, exercícios e exemplos',()=>{
 assert.equal(E.temas.length,13);
 for(const t of E.temas)for(const [nivel] of E.niveis){const m=P.materialEconomia(t,nivel),N=t.niveis[nivel];assert.equal(m.nivel,nivel);assert.equal(m.resumo,t.um);assert.equal(m.slides[0].texto,N.conceito);assert.equal(m.slides[1].texto,N.importa);assert.equal(m.slides[2].texto,N.exemplo);assert.equal(m.slides[3].texto,N.mercado);assert.equal(m.quiz,t.quiz);assert.equal(m.flash,t.flash)}
 assert.throws(()=>P.pergunta({titulo:'x'},'invalido'),/inválido/);assert.equal(P.grafico('tecnica-retracao'),'retracao');assert.equal(P.grafico('opcoes-call-put'),'');
});
