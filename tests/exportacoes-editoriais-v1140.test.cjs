const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const E=require('../src/studies/exportacoes-editoriais.js');
const material={titulo:'Médias móveis',resumo:'Resumo original',publicacao:'Parágrafo completo '.repeat(160),slides:[{titulo:'Aula',texto:'Conceito original',pilares:[{titulo:'Inclinação',detalhe:'Detalhe do pilar'}],fluxo:['Preço','Média','Contexto'],matriz:{esq_titulo:'Alta',dir_titulo:'Baixa',linhas:[{item:'Estrutura',esq:'Ascendente',dir:'Descendente'}]},destaque:'Ponto chave',aprofundamento:'Explicação profunda'}],mapa:{centro:'Médias',ramos:[['Ramo','Sub','Explicação do ramo',[['Filho','Definição do filho']]]]},cenarios:[{nome:'Cenário',condicao:'Condição',efeitos:'Efeito',invalidacao:'Invalidação'}],quiz:[['Questão',['Opção A','Opção B'],1,'Explicação da resposta']],lacunas:'Limite do material'};
test('exportações preservam detalhes dos slides, publicação, mapas e explicação dos gráficos',()=>{
 const p=E.paginas(material,[{title:'Gráfico real',png:'data:image/png;base64,AAAA',origem:'Histórico real',reading:'Leitura do gráfico real'}]);
 const all=JSON.stringify(p);
 for(const term of ['Detalhe do pilar','Preço → Média → Contexto','Alta: Ascendente','Baixa: Descendente','Ponto chave','Explicação profunda','Definição do filho','Leitura do gráfico real','Invalidação','Explicação da resposta','Limite do material'])assert.ok(all.includes(term),term);
 assert.ok(p.some(x=>x.mapa));assert.ok(p.some(x=>x.imagem));
 const publication=p.filter(x=>x.kicker==='Publicação editorial').flatMap(x=>x.blocos.map(b=>b[1])).join(' ');
 assert.equal(publication,material.publicacao.trim());
 assert.ok(p.every(x=>x.blocos.length<=4));
});
test('exportação PowerPoint mantém texto nativo e gráfico em imagem',()=>{
 const slides=[];const pres={addSlide(){const sl={texts:[],images:[],addText(t){this.texts.push(t)},addImage(i){this.images.push(i)}};slides.push(sl);return sl},imageSizingContain:()=>({x:1,y:1,w:8,h:3})};
 E.pptxPaginas(pres,material,E.paginas(material,[{title:'Gráfico',png:'data:image/png;base64,AAAA',reading:'Comentário'}]));
 assert.ok(slides.some(s=>s.images.length));assert.ok(JSON.stringify(slides).includes('Explicação profunda'));
});
test('PDF, PPTX e card de gráfico usam o exportador novo, sem nova dependência remota',()=>{
 const app=fs.readFileSync('src/studies/central-pratica.js','utf8'),exp=fs.readFileSync('src/studies/exportacoes-editoriais.js','utf8');
 assert.match(app,/editorial\.canvas\(pg,m,k,d\)/);
 assert.match(app,/editorial\.pptxPaginas/);assert.match(app,/DiarioExportacoesEditoriais\.cardGrafico\(m,g,d,/,'card do gráfico pelo exportador novo (assinatura com formato e estilo desde a v1172)');
 assert.doesNotMatch(exp,/\bfetch\s*\(|supabase/i);
});
