'use strict';
// v1110 — B3SA3 no gráfico, Research com Yahoo autenticado por User-Agent e mapa mental em dois níveis.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');

test('v1110: tickers da B3 com dígito na raiz (B3SA3) têm gráfico',async()=>{
 const {mapa}=await import('../cloudflare/diario-noticias/candles.mjs');
 assert.equal(mapa('B3SA3').y,'B3SA3.SA');assert.equal(mapa('PETR4').y,'PETR4.SA');assert.equal(mapa('WEGE3F').y,'WEGE3.SA');
 assert.equal(mapa('PETRA250').y,'PETR3.SA','opção continua no ativo-objeto');assert.equal(mapa('AAPL').y,'AAPL');
 assert.match(fs.readFileSync('.github/workflows/cloudflare-noticias.yml','utf8'),/cloudflare\/diario-noticias\/candles\.mjs/,'mudança no mapa publica o Worker');
});
test('v1110: Research pede candles ao Yahoo com User-Agent e aceita B3SA3',()=>{
 const src=fs.readFileSync('cloudflare/diario-screeners/index.mjs','utf8');
 assert.match(src,/headers:\{Accept:'application\/json','User-Agent':'Mozilla\/5\.0'\},signal:AbortSignal\.timeout\(7000\)/);
 assert.match(src,/market==='BR'&&ticker!=='IBOV'&&!\/\^\[A-Z\]\[A-Z0-9\]\{2\}\[A-Z\]\\d\{1,2\}\$\/\.test\(ticker\)/);
});
test('v1110: mapa mental guarda explicação e subtópicos e mostra o guia por ramo',()=>{
 const src=fs.readFileSync('src/studies/central-pratica.js','utf8');
 const w={addEventListener(){}};const doc={createElement:()=>({}),head:{appendChild(){}},readyState:'complete',addEventListener(){},getElementById(){return null}};
 new Function('window','document','setTimeout','location','history',src)(w,doc,()=>0,{hash:''},{});
 const m=w.CentralPratica._normaliza({titulo:'Teoria de Dow',conceitos:[{termo:'Confirmação',definicao:'Índices devem confirmar.'}],
  mapa:{centro:'Teoria de Dow',ramos:[{titulo:'Tendências',sub:'Primária, secundária e terciária',explicacao:'O mercado tem três movimentos.',itens:[{nome:'Primária',definicao:'Dura meses ou anos.'},{nome:'Secundária',definicao:'Correção.'}]},{titulo:'Confirmação',sub:'Índices'},{titulo:'Volume',sub:'Acompanha'}]}},{tipo:'estudio',nivel:'ini'});
 assert.equal(m.mapa.ramos[0][2],'O mercado tem três movimentos.');assert.equal(m.mapa.ramos[0][3].length,2);
 assert.equal(m.mapa.ramos[1][2],'Índices devem confirmar.','explicação vem do glossário do próprio material');
 assert.equal(m.mapa.ramos[2][2],'','sem inventar texto');
 assert.match(src,/function guiaMapa\(m\)/);
 const ca=fs.readFileSync('src/studies/central-aprendizado.js','utf8');assert.match(ca,/class="ca-no2"/);
 const fn=fs.readFileSync('supabase/functions/conhecimento-ia/index.ts','utf8');
 assert.match(fn,/"explicacao":"","itens":\[\{"nome":"","definicao":""\}\]/);assert.match(fn,/Nada aleatório ou genérico/);
});
