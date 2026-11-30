const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const scanner=require('../scripts/screeners-publicos-v897.cjs');
test('scanner US preserva preço, P/L TTM, P/VP e campos necessários ao motor',()=>{
 const values=['AAA','Example','Technology',1e10,24,18,16,1.1,10,1e9,4e9,2.5,2,0.7,60,20,25,25,2,200000,12,15,2,8,22,35];
 const row=scanner.scannerFields('US','AAA',{d:values});assert.equal(row.preco_referencia,values[16]);assert.equal(row.pl,15);assert.equal(row.pvp,2);assert.equal(row.ev_ebitda,8);assert.equal(row.margem_liquida,22);assert.equal(row.fcf_yield,10);
});
test('RAD reconhece categoria e protocolo observados no endpoint real B3',async()=>{
 const m=await import('../cloudflare/diario-noticias/macro-gerado.mjs');
 const row=['02460-0','EMPRESA EXEMPLO','ITR - Informações Trimestrais',' - ','','<spanOrder>20260930</spanOrder> 30/09/2026','<spanOrder>20261126</spanOrder> 26/11/2026 18:04','Ativo','2','RE',"OpenDownloadDocumentos('162861','2','024600ITR300920260200162861-74','ITR')",''].join('$&');
 const docs=m.radLinhas(row);assert.equal(docs.length,1);assert.equal(docs[0].protocolo,'024600ITR300920260200162861-74');assert.equal(m.radSaiu(docs).length,1);
 assert.match(m.RAD_LINK({...docs[0],radBase:'https://enet.b3.com.br/ENETweb/'}),/^https:\/\/enet\.b3\.com\.br\/ENETweb\/frmGerenciaPaginaFRE/);
});
test('motor EUA continua exigindo P/L real, sem usar Forward PE como substituto',()=>{
 const mem=new Map();global.localStorage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
 const E=require('../src/analysis/research-teses-quant.js');
 const row={ticker:'AAA',preco_referencia:40,forward_pe:8,pvp:1,roe:30,roic:25,fcf_yield:12,margem_liquida:25,net_debt_ebitda:0,momentum_12_1:30,dist_mm200_pct:10,sector:'Industria',avg_daily_volume_usd:1e7};
 assert.equal(E.rebalancearCarteiraUS([row],{forcar:true}).posicoes.length,0);
 assert.equal(E.rebalancearCarteiraUS([{...row,pl:8}],{forcar:true}).posicoes.length,1);
});
