const assert=require('node:assert/strict');
const scanner=require('./screeners-publicos-v897.cjs');
const mem=new Map();global.localStorage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
const engine=require('../src/analysis/research-teses-quant.js');
(async()=>{
 const [cvm,us]=await Promise.allSettled([
  (async()=>{const m=await import('../cloudflare/diario-noticias/macro-gerado.mjs');const r=await m.macroResponder({modo:'balancos'});const source=r.body?.fontes?.find(x=>String(x.nome).startsWith('CVM'));assert.equal(r.status,200);assert.ok(source?.ok,'Consulta CVM/B3 falhou: '+JSON.stringify(source));console.log('CVM/B3: consulta real validada, documentos='+source.n);return source.n})(),
  (async()=>{const r=await fetch('https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/screeners-US.json',{signal:AbortSignal.timeout(30000)});assert.ok(r.ok,'Base pública EUA HTTP '+r.status);const j=await r.json();assert.ok(scanner.valid(j,'US'));const rows=j.universe_rows;const result=await scanner.scanner('US',rows);const eligible=rows.filter(x=>x.preco_referencia>0&&x.pl>0).length;const portfolio=engine.rebalancearCarteiraUS(rows,{forcar:true,reference:j.last_update});console.log('EUA: '+JSON.stringify({universo:rows.length,precoPL:eligible,coleta:result,selecionadas:portfolio?.posicoes?.map(x=>x.ticker)}));assert.equal(portfolio?.posicoes?.length,10,'Motor deve selecionar 10 empresas com dados reais');return eligible})()
 ]);for(const [k,r] of [['CVM',cvm],['EUA',us]])if(r.status==='rejected'){console.error(k+': '+r.reason);process.exitCode=1}
})().catch(e=>{console.error(e);process.exitCode=1});
