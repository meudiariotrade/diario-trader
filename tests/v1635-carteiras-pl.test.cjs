'use strict';
// v1635: Research › Carteiras EUA e FIIs. Atualizar/Rebalancear (e a virada do mês) recomeçava todas as posições
// pelo preço do momento: preço médio = preço atual e P&L em 0%. Quem continua na carteira mantém a entrada.
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');

function ambiente(){
 const store={};
 const antes={ls:global.localStorage,w:global.window};
 global.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}};
 global.window=global;
 const file=path.resolve('src/analysis/research-teses-quant.js');
 delete require.cache[file];
 const api=require(file);
 return {api,store,restaurar:()=>{global.localStorage=antes.ls;global.window=antes.w;delete require.cache[file];}};
}
const linhaUS=(tk,px,i)=>({ticker:tk,empresa:tk,preco:px,preco_referencia:px,liquidez:5e7,pl:10,pvp:1.2,dy:2,roe:25-i*0.1,roic:20,margem_liq:18,div_liq_ebitda:0.8,fcf_yield:12,fscore:8,saude5:4.2,mom:20,mm200:10,setor:'S'+(i%6)});
const TKS=['AAA','BBB','CCC','DDD','EEE','FFF','GGG','HHH','III','JJJ','KKK'];

test('v1635: Atualizar/Rebalancear na Carteira EUA mantém a entrada de quem continua',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  const px=Object.fromEntries(TKS.map((t,i)=>[t,50+i]));
  const rows=()=>TKS.map((t,i)=>linhaUS(t,px[t],i));
  api.rebalancearCarteiraUS(rows(),{});
  const antes=JSON.parse(store['diario-carteira-us-v1149']);
  // a entrada já tinha sido acertada pelo preço vivo
  antes.posicoes[0].entradaFonte='Finnhub';
  store['diario-carteira-us-v1149']=JSON.stringify(antes);
  TKS.forEach(t=>px[t]=Math.round(px[t]*1.1*100)/100);
  const r=api.rebalancearCarteiraUS(rows(),{forcar:true,zerarHisterese:true});
  assert.equal(r.posicoes.length,10);
  for(const p of r.posicoes){
   const a=antes.posicoes.find(x=>x.ticker===p.ticker);
   assert.ok(a,p.ticker+' estava na carteira');
   assert.equal(p.precoEntrada,a.precoEntrada,p.ticker+' mantém o preço médio');
   assert.equal(p.entradaEm,a.entradaEm,p.ticker+' mantém a data de entrada');
   assert.equal(p.precoAtual,px[p.ticker]);
   assert.ok(p.retornoPct>9.5&&p.retornoPct<10.5,p.ticker+' retorno de ~10%: '+p.retornoPct);
  }
  assert.equal(r.posicoes[0].entradaFonte,'Finnhub','a fonte da entrada fica');
  // quem entra na vaga começa pelo preço de agora
  const novo=api.rebalancearCarteiraUS([...rows().filter(x=>x.ticker!=='AAA'&&x.ticker!=='KKK'),linhaUS('ZZZ',80,0)],{forcar:true});
  const z=novo.posicoes.find(p=>p.ticker==='ZZZ');
  assert.ok(z);assert.equal(z.precoEntrada,80);assert.equal(z.retornoPct,0);assert.equal(z.entradaFonte,undefined);
  assert.ok(!novo.posicoes.some(p=>p.ticker==='AAA'));
 }finally{restaurar();}
});

test('v1635: virada do mês na Carteira EUA também mantém a entrada',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  const rows=TKS.map((t,i)=>linhaUS(t,50+i,i));
  api.rebalancearCarteiraUS(rows,{});
  const c=JSON.parse(store['diario-carteira-us-v1149']);
  c.mesRef='2026-11';c.posicoes.forEach(p=>{p.entradaEm='2026-11-20T15:00:00.000Z';p.precoEntrada=40;});
  store['diario-carteira-us-v1149']=JSON.stringify(c);
  const r=api.rebalancearCarteiraUS(rows,{});
  r.posicoes.forEach(p=>{assert.equal(p.precoEntrada,40);assert.equal(p.entradaEm,'2026-11-20T15:00:00.000Z');assert.ok(p.retornoPct>0);});
 }finally{restaurar();}
});

test('v1635: Carteira FIIs rebalanceada à força mantém a entrada de quem continua',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  const fii=(tk,px,i)=>({ticker:tk,cotacao:px,p_vp:0.9,dy:11,liquidez:2e6,score:80-i,tipo:i%2?'Papel':'Tijolo',segmento:'Seg'+i,vacancia:5});
  const TF=['AAAA11','BBBB11','CCCC11','DDDD11','EEEE11','FFFF11','GGGG11','HHHH11'];
  api.rebalancearCarteiraFiis(TF.map((t,i)=>fii(t,100,i)),{});
  const antes=JSON.parse(store['diario-carteira-fiis-v1149']);
  assert.ok(antes.posicoes.length>0);
  const r=api.rebalancearCarteiraFiis(TF.map((t,i)=>fii(t,105,i)),{forcar:true});
  r.posicoes.forEach(p=>{
   const a=antes.posicoes.find(x=>x.ticker===p.ticker);
   assert.ok(a);assert.equal(p.precoEntrada,100);assert.equal(p.entradaEm,a.entradaEm);assert.equal(p.precoAtual,105);assert.equal(p.retornoPct,5);
  });
 }finally{restaurar();}
});

test('v1635: selo da Carteira BR segue o preço vivo (mesmo atributo da EUA)',()=>{
 const src=fs.readFileSync(path.resolve('src/analysis/research-teses-quant.js'),'utf8');
 assert.match(src,/categoryHtml:'<span class="rtq-desk-tag rtq-tag-mensal">CARTEIRA BR<\/span>'[\s\S]{0,400}pctAttr:\(p\.precoEntrada>0\?pu\(p\.ticker,'BR','var'/);
});

test('v1635: preço único busca primeiro o que está na tela',()=>{
 const els=[];
 const doc={hidden:false,querySelectorAll:()=>els,getElementById:()=>({}),createElement:()=>({}),head:{appendChild(){}}};
 const urls=[];
 const ctx={document:doc,fetch:async u=>{urls.push(u);return {ok:true,json:async()=>({itens:{}})};},navigator:{onLine:true},Intl,Date,Math,JSON,Object,Number,String,Array,Promise,setTimeout,console,CustomEvent:class{},dispatchEvent(){}};
 ctx.window=ctx;
 vm.runInNewContext(fs.readFileSync(path.resolve('src/shared/preco-unico.js'),'utf8'),ctx);
 const DP=ctx.DiarioPreco,agora=Date.now();
 // 80 ações americanas registradas pelos motores, todas antes de "IT" na ordem alfabética
 for(let i=0;i<80;i++)DP.get('A'+String(i).padStart(2,'0')+'X','US',agora-1000);
 const el=tk=>({getAttribute:a=>({'data-pu-tk':tk,'data-pu-mk':'US'})[a]??null});
 els.push(el('IT'),el('DECK'));
 DP.ciclo();
 assert.equal(urls.length,1);
 const us=new URL(urls[0]).searchParams.get('us').split(',');
 assert.equal(us.length,60);
 assert.ok(us.includes('IT')&&us.includes('DECK'),'IT e DECK, que estão na tela, entram na busca');
});

test('v1635: Carteira EUA compra fração de ação (Gartner não fica com 0 ações)',()=>{
 const {api,restaurar}=ambiente();
 try{
  const pos=[{ticker:'IT',precoAtual:169.22},{ticker:'DECK',precoAtual:74.42}];
  const inteira=api.simularAporte(pos,240,'igual');
  assert.equal(inteira.porTicker.get('IT').qtd,0,'Brasil segue com ação inteira');
  const fr=api.simularAporte(pos,240,'igual',{fracao:true});
  const it=fr.porTicker.get('IT'),dk=fr.porTicker.get('DECK');
  assert.equal(it.qtd,0.7091);assert.equal(dk.qtd,1.6124);
  assert.ok(it.alocado<=120&&it.alocado>119.9);
  assert.ok(fr.sobra<0.1,'quase todo o capital vai para as ações');
  const src=fs.readFileSync(path.resolve('src/analysis/research-teses-quant.js'),'utf8');
  assert.match(src,/simularAporte\(pos,R\(capUs\.atual\/fx,2\),'igual',\{fracao:true\}\)/);
  assert.match(src,/\{label:'Qtd ações',value:ap\?fmtQtd\(ap\.qtd\):'—'\}/);
 }finally{restaurar();}
});
