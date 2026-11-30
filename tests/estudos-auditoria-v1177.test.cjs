const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/studies/cards-educativos-v1170.js'),G=require('../src/studies/graficos-editoriais.js'),M=require('../src/studies/mercado-pratica.js'),A=require('../src/studies/academia-mercado.js');
test('Dow: os rótulos de pivôs correspondem à inflexão efetiva em ambas as direções',()=>{
 for(const dir of ['alta','baixa']){const e=G.exemplo('dow',dir);for(const m of e.markers){const [l,v,r]=e.prices.slice(m.i-1,m.i+2);assert.ok(m.label==='Topo'?v>l&&v>r:v<l&&v<r,dir+' '+m.label+' '+m.i)}}
 assert.throws(()=>G.exemplo('inexistente','alta'));assert.throws(()=>G.exemplo('dow','lateral'));
});
test('Fibonacci: cada nível respeita as âncoras A/B/C em alta e baixa',()=>{
 for(const dir of ['alta','baixa'])for(const k of ['retracao','projecao']){
  const e=G.exemplo(k,dir),[a,b,c]=e.markers.map(x=>e.prices[x.i]);assert.equal(Math.sign(b-a),dir==='alta'?1:-1);
  for(const l of e.levels)assert.ok(Math.abs(l.value-(k==='retracao'?b-(b-a)*l.ratio:c+(b-a)*l.ratio))<1e-9);
  if(k==='retracao'){assert.equal(e.levels.find(x=>x.ratio===0).value,b);assert.equal(e.levels.find(x=>x.ratio===1).value,a)}else assert.equal(e.levels.find(x=>x.ratio===1).value,c+b-a);
 }
 assert.equal(A.get('tecnica-retracao').resposta,'124,72.');assert.equal(A.get('tecnica-projecao').resposta,'144,72.');
});
test('Coleções não perdem as cinco linhas de um comparativo e rascunho sem mudanças não corta texto',()=>{
 const m={titulo:'Comparativo',resumo:'a'.repeat(1000),slides:[{matriz:{esq_titulo:'A',dir_titulo:'B',linhas:Array.from({length:5},(_,i)=>({item:'Linha '+i,esq:'A '+i,dir:'B '+i}))}}]};
 const model=C.modelo(m,{resumoCompleto:true});assert.equal(model.colunas[0].itens.length,5);assert.equal(C.modelo(m).colunas[0].itens.length,3);assert.equal(C.aplicarEdicao(model,{resumo:model.resumo}).resumo.length,1000);
 assert.throws(()=>C.canvas(m,'toString'),/inválido/);
});
test('Agenda e panorama resistem a campos vazios, inválidos e preservam zero',()=>{
 const now=Date.parse('2026-11-30T12:00:00Z'),e={t:'IPCA',em:'2026-11-30T11:00:00Z',atual:' ',at:0};
 assert.equal(M.valorEvento(e),0);assert.equal(M.fase(e,now),'durante');assert.match(M.entradaEvento(e,now),/Resultado informado: 0/);
 assert.doesNotMatch(M.entradaEvento({...e,em:'invalid'},now),/Resultado informado/);assert.equal(M.fase({...e,at:NaN},now),'pendente');
 const raw={geradoEm:'2026-11-30T11:59:00Z',mercados:{grupos:[null,{g:'Brasil',itens:[null,{s:'IBOV',px:135000,d1:0,priceAt:'2026-11-30T11:58:00Z'}]}]},adrs:{}};
 assert.equal(M.panorama(raw,now).ativos.length,1);assert.equal(M.panorama(raw,now).ativos[0].variacao,0);
});
