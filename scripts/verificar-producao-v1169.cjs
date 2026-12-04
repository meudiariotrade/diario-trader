'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const mem=new Map();global.localStorage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
const contract=require('../src/analysis/snapshot-contract-v800.js');
const engine=require('../src/analysis/research-teses-quant.js');
/** Verdadeiro só quando TODOS os espelhos oficiais (enet.b3 / rad.cvm) falharam por indisponibilidade deles: HTTP 5xx ou tempo esgotado. */
function foraDoAr(erro){
 const partes=String(erro||'').replace(/^CVM\/B3\s*/,'').split('|').map(x=>x.trim()).filter(Boolean);
 return partes.length>0&&partes.every(x=>/^(enet\.b3\.com\.br|www\.rad\.cvm\.gov\.br):\s*(HTTP 5\d\d|.*(timeout|timed out|tempo|abort))/i.test(x));
}
if(require.main===module)(async()=>{
 const deployed=process.argv.includes('--publicado');
 const [cvm,us]=await Promise.allSettled([
  (async()=>{
   const url='https://diario-trader.lucianosilva43567.workers.dev/v1/macro?modo=balancos';
   // Antes do merge executa o entrypoint EXATO do Wrangler. Depois do deploy consulta a URL pública.
   const r=deployed?await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000)}):await (await import('../cloudflare/diario-noticias/producao-snapshot-v894.mjs')).default.fetch(new Request(url),{ALLOWED_ORIGIN:'https://meudiariotrade.github.io'},{waitUntil(p){p.catch(()=>{})}});
   assert.equal(r.status,200);const j=await r.json();const cvm=j.fontes?.find(x=>String(x.nome).startsWith('CVM'));
   // v1256 — Se só os sites oficiais da CVM/B3 estiverem fora (5xx/52x ou tempo esgotado em todos os espelhos), é aviso, não falha:
   // nossa rota respondeu 200 com a fonte declarada. Qualquer outro problema (rota, formato, fonte ausente) continua falhando.
   if(cvm&&!cvm.ok&&foraDoAr(cvm.erro)){console.log('::warning title=CVM/B3 fora do ar::'+String(cvm.erro).slice(0,300));return 0}
   assert.ok(cvm?.ok,'CVM/B3 na rota efetiva: '+JSON.stringify(cvm));console.log('CVM efetiva: '+JSON.stringify(cvm));return cvm.n;
  })(),
  (async()=>{
   const r=await fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=US&snapshot=1&universe=1&v=v1169-verificacao',{cache:'no-store',signal:AbortSignal.timeout(30000)});
   assert.ok(r.ok,'HTTP '+r.status);const j=await r.json();
   const v=contract.check(j,{market:'US'});assert.ok(v.valid,v.reason);
   const rows=j.universe_rows;assert.ok(rows.length>=600);
   const p=engine.rebalancearCarteiraUS(rows,{forcar:true,reference:j.last_update});assert.equal(p?.posicoes?.length,10);
   console.log('EUA: '+JSON.stringify({bytes:v.bytes,universo:rows.length,precoPL:rows.filter(x=>x.preco_referencia>0&&x.pl>0).length,selecionadas:p.posicoes.map(x=>x.ticker)}));
  })()
 ]);for(const [nome,r] of [['CVM',cvm],['EUA',us]])if(r.status==='rejected'){console.error(nome+': '+r.reason);process.exitCode=1}
})().catch(e=>{console.error(e);process.exitCode=1});
module.exports={foraDoAr};
