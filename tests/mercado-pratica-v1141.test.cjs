const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const M=require('../src/studies/mercado-pratica.js'),now=Date.parse('2026-11-25T15:00:00Z');
test('agenda distingue agendado, ausência de resultado, zero divulgado e fase histórica',()=>{
 assert.equal(M.fase({em:'2026-11-25T16:00:00Z',atual:0},now),'antes');
 assert.equal(M.fase({em:'2026-11-25T14:00:00Z'},now),'pendente');
 assert.equal(M.fase({em:'2026-11-25T14:00:00Z',atual:0},now),'durante');
 assert.equal(M.fase({em:'2026-11-25T09:00:00Z',atual:0},now),'depois');
 assert.equal(M.fase({em:'invalid'},now),'indefinido');
 assert.match(M.entradaEvento({em:'2026-11-25T14:00:00Z',t:'PIB',atual:0},now),/Resultado informado: 0/);
 assert.match(M.entradaEvento({em:'2026-11-25T14:00:00Z',t:'PIB'},now),/ainda não confirmado/);
});
test('notícias deduplicam título e URL canônica, inclusive tradução do mesmo link',()=>{
 const rows=[{t:'Mercado sobe',d:'2026-11-25T14:00:00Z',l:'https://example.com/a?utm=x'},{t:'Markets rise',d:'2026-11-25T13:00:00Z',l:'https://www.example.com/a?utm=y'},{t:'Mercado sobe!',d:'2026-11-25T12:00:00Z',l:'https://other.example/b'}];
 assert.equal(M.noticias(rows,now).length,1);
 assert.match(M.entradaNoticia(rows[0]),/não conteúdo integral/);
});
test('snapshot rejeita cache antigo e números sem horário e conserva zero legítimo',()=>{
 const row={s:'SP:SPX',n:'S&P',px:6000,d1:0,priceAt:'2026-11-25T14:59:00Z'};
 const raw={geradoEm:'2026-11-25T14:59:00Z',mdo:{mercados:{grupos:[{g:'Bolsas',itens:[row,{...row,s:'INV',priceAt:null}]}]}}};
 const p=M.panorama(raw,now);assert.equal(p.ativos.length,1);assert.equal(p.ativos[0].variacao,0);
 assert.match(M.entradaPanorama(p),/não é cotação ao vivo/);
 assert.equal(M.panorama({...raw,geradoEm:'2026-11-24T15:00:00Z'},now),null);
});
test('integração sintaticamente válida, publicação explícita e sem nova dependência do Supabase',()=>{
 const app=fs.readFileSync('src/studies/central-pratica.js','utf8');new vm.Script(app);
 assert.match(app,/modo:ST\.praticaModo/);assert.match(app,/\/v1\/panorama/);
 assert.match(app,/data-cp-panorama-colar/);assert.doesNotMatch(app,/\/functions\/v1\/conhecimento-ia/);
 assert.match(fs.readFileSync('release.config.json','utf8'),/src\/studies\/mercado-pratica.js/);
});

test('v1175 cards de agenda não confundem dado futuro, indefinido, pendente e resultado zero',()=>{
 const futuro=M.materialRapido('evento',{t:'IPCA',em:'2026-11-25T16:00:00Z',atual:0,proj:0,ant:0},now);
 assert.match(futuro.resumo,/Aguardando divulgação/);assert.match(futuro.conceitos[0][1],/Projeção: 0/);assert.doesNotMatch(JSON.stringify(futuro),/Resultado: 0/);
 const zero=M.materialRapido('evento',{t:'IPCA',em:'2026-11-25T14:00:00Z',atual:0},now);assert.match(zero.conceitos[0][1],/Resultado: 0/);
 const pend=M.materialRapido('evento',{t:'IPCA',em:'2026-11-25T14:00:00Z'},now);assert.match(pend.resumo,/não confirmado/);assert.doesNotMatch(JSON.stringify(pend),/Resultado: /);
 const invalido=M.materialRapido('evento',{t:'IPCA',em:'invalid',atual:123},now);assert.match(invalido.resumo,/Data indefinida/);assert.doesNotMatch(JSON.stringify(invalido),/Resultado: 123/);
});
test('v1175 panorama e notícias conservam limites dos dados e rejeitam datas inválidas',()=>{
 const snap={coleta:'2026-11-25T14:59:00Z',ativos:[{nome:'Ibovespa',preco:135000,variacao:0,priceAt:'2026-11-25T14:58:00Z'},{nome:'Inválido',preco:1,variacao:0,priceAt:null}]};
 const p=M.materialRapido('panorama',snap,now);assert.equal(p.conceitos.length,1);assert.match(p.conceitos[0][1],/0%/);assert.match(p.observar[0],/não retornos semanais/);
 assert.throws(()=>M.materialRapido('panorama',{...snap,coleta:'2026-11-24T15:00:00Z'},now),/anterior/);
 const n=M.materialRapido('noticia',{t:'Fed mantém juros',d:'2026-11-25T14:00:00Z'},now);assert.equal(n.resumo,'Fed mantém juros');assert.match(n.observar[0],/não do artigo completo/);assert.match(n.conceitos[1][1],/tendem/);
 assert.throws(()=>M.materialRapido('noticia',{t:'Notícia',d:'invalid'},now));
 assert.match(M.entradaImportada('Texto de teste','semanal'),/Panorama semanal importado/);assert.match(M.entradaImportada('Texto de teste','diario'),/Panorama diário importado/);
});
