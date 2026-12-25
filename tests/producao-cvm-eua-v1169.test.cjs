const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');const C=require('../src/analysis/snapshot-contract-v800.js');
test('US aceita snapshot público de 2,66 MB sem relaxar limite BR, privacidade ou unicidade',()=>{
 const rows=Array.from({length:624},(_,i)=>({ticker:'X'+i,preco_referencia:35,pl:10,linhagem_indicadores:{doc:'a'.repeat(4150)}}));
 const j={ok:true,market:'US',universe_complete:true,last_update:new Date().toISOString(),rows:[],universe_rows:rows};
 assert.ok(JSON.stringify(j).length>1800000);assert.ok(C.check(j,{market:'US'}).valid);assert.equal(C.check({...j,market:'BR'},{market:'BR'}).valid,false);
 assert.equal(C.check({...j,user_id:'private'},{market:'US'}).valid,false);
 assert.equal(C.check({...j,universe_rows:[...rows,rows[0]]},{market:'US'}).valid,false);
 assert.equal(C.check({...j,extra:'x'.repeat(1000000)},{market:'US'}).valid,false);
});
test('Wrangler de produção usa o motor RAD atualizado em balanços e (desde a v1503) na sazonalidade, com cache novo',()=>{
 const config=JSON.parse(fs.readFileSync('cloudflare/diario-noticias/wrangler.jsonc','utf8'));const src=fs.readFileSync('cloudflare/diario-noticias/'+config.main,'utf8');
 assert.match(src,/import \{macroResponder as macroBalancosV1169\} from '\.\/macro-gerado\.mjs'/);
 assert.match(src,/c\.modo==='balancos'\|\|c\.modo==='sazonal'\|\|c\.modo==='fluxo'\?macroBalancosV1169\(c\):Ro\(c\)/);assert.match(src,/balancos:900/);assert.match(src,/c\.modo==="balancos"\?"1169":c\.modo==="sazonal"\?"1503":c\.modo==="fluxo"\?"1729":"1032"/);
});
