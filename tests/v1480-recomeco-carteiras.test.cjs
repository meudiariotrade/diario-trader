'use strict';
// v1480: Research › Carteiras recomeçam do zero, uma vez por aparelho, com cópia guardada antes de apagar.
// O capital de cada carteira vem só do Patrimônio da mesa (Visão Geral).
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');

function ambiente(){
 const store={};
 const antes={ls:global.localStorage,w:global.window,dp:global.DiarioPreco,loc:global.location,S:global.S,f:global.fetch};
 global.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]},clear:()=>{for(const k of Object.keys(store))delete store[k]}};
 global.window=global;
 const file=path.resolve('src/analysis/research-teses-quant.js');
 delete require.cache[file];
 const api=require(file);
 const restaurar=()=>{global.localStorage=antes.ls;global.window=antes.w;global.DiarioPreco=antes.dp;global.location=antes.loc;global.S=antes.S;global.fetch=antes.fetch;};
 return {api,store,restaurar};
}
const CARTEIRA=(tk,em)=>JSON.stringify({mesRef:'2026-11',atualizadaEm:em,posicoes:[{ticker:tk,entradaEm:em,precoEntrada:10,precoAtual:9}]});

test('v1480: recomeço guarda cópia, apaga só as carteiras e mantém as configurações',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  const em='2026-11-03T13:00:00.000Z';
  store['diario-carteira-mensal-v1122']=CARTEIRA('PETR4',em);
  store['diario-carteira-us-v1149']=CARTEIRA('AAPL',em);
  store['diario-carteira-fiis-v1149']=CARTEIRA('HGLG11',em);
  store['diario-carteira-etfs-v1149']=CARTEIRA('BOVA11',em);
  store['diario-carteira-opcoes-v1122']=JSON.stringify([{id:'o1',ticker:'VALE3',status:'ativa'}]);
  store['diario-teses-auto-tec-v1083']=JSON.stringify([{id:'t1',ticker:'GOAU4',status:'ativa'}]);
  store['diario-swing-manual-v1295']=JSON.stringify([{id:'m1',ticker:'ITUB4'}]);
  store['diario-paper-trades-v1']=JSON.stringify([{id:'p1'}]);
  store['diario-capital-operacional-v1295']=JSON.stringify({liqMinSwing:10e6});
  store['diario-pub-config-v1153']=JSON.stringify({fmt:'png'});
  store['diario-observacao-v1284']=JSON.stringify([{ticker:'WEGE3'}]);
  store['diario-tg-auto-v1263']='1';
  store['diario-patrimonio-mesa-v1297']=JSON.stringify({total:100000,inicio:'2026-10-01',alocacao:{rf:20,mensal:25,us:15,fiis:15,etfs:10,tec:10,opcoes:5}});

  // Em teste/localhost não apaga nada sozinho
  assert.equal(api.recomecoMesa().teste,true);
  assert.ok(store['diario-carteira-mensal-v1122']);

  const agora=Date.parse('2026-12-11T15:45:00Z');
  const r=api.recomecoMesa(agora,{ignorarTeste:true});
  assert.equal(r.feito,true);
  for(const k of ['diario-carteira-mensal-v1122','diario-carteira-us-v1149','diario-carteira-fiis-v1149','diario-carteira-etfs-v1149','diario-carteira-opcoes-v1122','diario-teses-auto-tec-v1083','diario-swing-manual-v1295','diario-paper-trades-v1'])
   assert.equal(store[k],undefined,k+' apagada');
  for(const k of ['diario-capital-operacional-v1295','diario-pub-config-v1153','diario-observacao-v1284','diario-tg-auto-v1263'])
   assert.ok(store[k],k+' mantida');
  const patr=JSON.parse(store['diario-patrimonio-mesa-v1297']);
  assert.equal(patr.total,100000,'patrimônio mantido');
  assert.equal(patr.inicio,'2026-12-11','início do patrimônio volta para o dia do recomeço');

  const copia=JSON.parse(store[api.RECOMECO_BKP_KEY]);
  assert.equal(copia.id,api.RECOMECO_ID);
  assert.equal(JSON.parse(copia.chaves['diario-carteira-mensal-v1122']).posicoes[0].ticker,'PETR4','cópia tem a carteira antiga');
  assert.equal(copia.patrimonioInicio,'2026-10-01');

  // Segunda vez não faz nada (nem apaga carteira nova)
  store['diario-carteira-mensal-v1122']=CARTEIRA('VALE3','2026-12-11T15:46:00.000Z');
  assert.equal(api.recomecoMesa(agora+60000,{ignorarTeste:true}).ja,true);
  assert.ok(store['diario-carteira-mensal-v1122']);

  // A Visão Geral avisa e oferece a cópia
  store['diario-teses-subtab-v1083']=JSON.stringify('geral');
  const html=api.renderCentralTeses('');
  assert.match(html,/Carteiras recomeçadas em 11\/12\/2026/);
  assert.match(html,/data-rtq-recomeco-baixar/);
 }finally{restaurar();}
});

test('v1480: cópia antiga da nuvem não volta a encher as carteiras zeradas',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  api.recomecoMesa(Date.parse('2026-12-11T15:45:00Z'),{ignorarTeste:true});
  const velha={atualizadoEm:'2026-12-11T15:00:00.000Z',mensal:JSON.parse(CARTEIRA('PETR4','2026-11-03T13:00:00.000Z'))};
  global.S={ax:{mesaQuant:velha}};
  assert.equal(api.hidratarNuvemMesa(),false);
  assert.equal(store['diario-carteira-mensal-v1122'],undefined);
  global.S={ax:{mesaQuant:{...velha,atualizadoEm:'2026-12-11T16:00:00.000Z',recomeco:api.RECOMECO_ID}}};
  assert.equal(api.hidratarNuvemMesa(),true,'cópia feita depois do recomeço (outro aparelho) vale');
  assert.ok(store['diario-carteira-mensal-v1122']);
 }finally{restaurar();}
});

test('v1480: avisos de entrada da remontagem ficam retidos no Telegram até o 1º pregão BR e EUA',async()=>{
 const {api,store,restaurar}=ambiente();
 try{
  global.location={hostname:'app.exemplo.com',search:''};
  let chamadas=0;
  global.fetch=async()=>{chamadas++;return {json:async()=>({ok:true})};};
  api.recomecoMesa(Date.now(),{ignorarTeste:true});
  assert.equal(api.recomecoSegurandoTelegram(),true);
  const r=await api.tgEnviarEvento({id:'rebal-br-2026-12-A-',tipo:'rebalanceamento',payload:{carteira:'Carteira Mensal'}});
  assert.equal(r.retido,true);
  assert.equal(chamadas,0,'nada foi ao grupo');
  const est=api.recomecoEstado();
  assert.equal(est.retidos.length,1);
  assert.equal(est.retidos[0].tipo,'rebalanceamento');
  api.recomecoMarcarRodada('br');
  assert.equal(api.recomecoSegurandoTelegram(),true,'ainda falta a rodada dos EUA');
  api.recomecoMarcarRodada('us');
  assert.equal(api.recomecoSegurandoTelegram(),false);
  const r2=await api.tgEnviarEvento({id:'rebal-br-2027-01-B-',tipo:'rebalanceamento',payload:{carteira:'Carteira Mensal'}});
  assert.ok(!r2.retido);
  assert.equal(chamadas,1,'depois das duas rodadas volta ao normal');
 }finally{restaurar();}
});

test('v1480: posição nova fica com o preço vivo do momento',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  const agora=Date.now(),iso=new Date(agora-60000).toISOString();
  global.DiarioPreco={get:tk=>tk==='PETR4'?{px:31.27,src:'Profit',at:new Date(agora-30000).toISOString()}:tk==='VALE3'?{px:57.5,src:'TV',at:new Date(agora-9*864e5).toISOString()}:null,attrs:()=>''};
  store['diario-carteira-mensal-v1122']=JSON.stringify({posicoes:[
   {ticker:'PETR4',entradaEm:iso,precoEntrada:30.10,precoAtual:30.10},
   {ticker:'VALE3',entradaEm:iso,precoEntrada:58,precoAtual:58},
   {ticker:'ITUB4',entradaEm:'2026-10-01T13:00:00.000Z',precoEntrada:30,precoAtual:39}
  ]});
  api.ancorarEntradasVivas('diario-carteira-mensal-v1122','BR',agora);
  const p=JSON.parse(store['diario-carteira-mensal-v1122']).posicoes;
  assert.equal(p[0].precoEntrada,31.27);
  assert.equal(p[0].entradaFonte,'Profit');
  assert.equal(p[1].precoEntrada,58,'preço velho não vale: espera a próxima leitura');
  assert.equal(p[1].entradaFonte,undefined);
  assert.equal(p[2].precoEntrada,30,'posição antiga não muda');
 }finally{restaurar();}
});

test('v1480: capital só na Visão Geral; cada subaba mostra capital inicial e atual',()=>{
 const {api,store,restaurar}=ambiente();
 try{
  global.DiarioPreco={attrs:()=>''};
  store['diario-patrimonio-mesa-v1297']=JSON.stringify({total:100000,alocacao:{rf:20,mensal:25,us:15,fiis:15,etfs:10,tec:10,opcoes:5}});
  for(const sub of ['tec','opcoes','mensal','us','fiis','etfs','rf']){
   store['diario-teses-subtab-v1083']=JSON.stringify(sub);
   const html=['tec','opcoes'].includes(sub)?api.renderMesaTecnica(sub,['BR']):api.renderCentralTeses(''); // v1752
   assert.doesNotMatch(html,/data-rtq-capop="[a-z]+\.capital"/,sub+': sem campo de capital');
   assert.doesNotMatch(html,/data-rtq-aporte-inp|data-rtq-rfsim-val/,sub+': sem campo de aporte');
   assert.match(html,/Capital inicial/,sub+': capital inicial');
   assert.match(html,/Capital atual/,sub+': capital atual');
  }
  store['diario-teses-subtab-v1083']=JSON.stringify('mensal');
  assert.match(api.renderCentralTeses(''),/R\$ 25\.000/,'Carteira BR usa 25% do patrimônio');
  assert.match(api.renderMesaTecnica('tec',['BR']),/R\$ 10\.000/,'Swing usa 10% do patrimônio');
 }finally{restaurar();}
});
