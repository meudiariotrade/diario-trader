'use strict';
// v1477: Research › Carteiras quebrava com "Can't find variable: pu" quando havia setup manual no Swing.
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
test('v1477: todas as subabas das Carteiras abrem com setup manual do Swing',()=>{
 const store={};
 const antes={ls:global.localStorage,w:global.window,dp:global.DiarioPreco};
 global.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}};
 global.window=global;global.DiarioPreco={attrs:tk=>' data-pu-tk="'+tk+'"'};
 try{
  const file=path.resolve('src/analysis/research-teses-quant.js');
  delete require.cache[file];
  const api=require(file);
  store['diario-swing-manual-v1295']=JSON.stringify([{id:'m1',ticker:'PETR4',market:'BR',dir:'buy',gatilho:31,stop:28,alvo1:35,precoAtual:30,criadaEm:'2026-12-01',status:'aguardando',origem:'Livermore'}]);
  for(const sub of ['geral','mensal','us','fiis','etfs','rf','tec','opcoes','lab','rel','fund','dupla','fwd','manual']){
   store['diario-teses-subtab-v1083']=JSON.stringify(sub);
   const html=['tec','opcoes'].includes(sub)?api.renderMesaTecnica(sub,['BR']):api.renderCentralTeses(''); // v1752
   assert.ok(typeof html==='string'&&html.length>0,'subaba '+sub+' abre');
   if(sub==='tec')assert.match(html,/data-pu-tk="PETR4"/,'preço do setup manual segue a cotação ao vivo');
  }
 }finally{global.localStorage=antes.ls;global.window=antes.w;global.DiarioPreco=antes.dp;}
});
