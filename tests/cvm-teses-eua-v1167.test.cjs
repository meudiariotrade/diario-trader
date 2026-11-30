const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('src/analysis/analises-plus.js','utf8'),engine=fs.readFileSync('src/analysis/research-teses-quant.js','utf8'),macro=fs.readFileSync('cloudflare/diario-noticias/macro-gerado.mjs','utf8');
test('CVM: consulta e links usam o novo endereço; resultado vazio válido não equivale a falha',async()=>{
 assert.match(macro,/const RAD = 'https:\/\/www\.rad\.cvm\.gov\.br\/ENETWeb\/'/);
 assert.match(fs.readFileSync('scripts/gerar-worker-macro.cjs','utf8'),/ENETWeb/);
 const chamadas=[],context={RAD:'https://www.rad.cvm.gov.br/ENETWeb/',BAL_UA:'test',AbortSignal,URL,radLinhas:s=>s?[{empresa:'Teste'}]:[],fetch:async(u,opts)=>{chamadas.push(u);return opts.method==='POST'?Response.json({d:{dados:''}}):new Response('consulta')}};
 const code=macro.slice(macro.indexOf('async function radBusca('),macro.indexOf('/** Link do documento.'));
 const f=vm.runInNewContext(code+'\nradBusca',context);
 assert.equal((await f('1')).length,0);assert.equal(chamadas.length,2);assert.ok(chamadas.every(u=>/\/ENETweb\//i.test(u)));
 context.fetch=async(u,opts)=>opts.method==='POST'?Response.json({d:{captcha:true}}):new Response('consulta');
 await assert.rejects(f('1'),/incompatível/);
});
test('EUA: falha inicial usa snapshot público independente; nova tentativa após falha',async()=>{
 const code=src.split('\n').find(line=>line.startsWith('const N='))+'\n'+src.slice(src.indexOf('const URL_SCREENER_US='),src.indexOf('const URL_SCREENER_BR='));
 const st={tab:'teses'},calls=[];let fail=true,reb=0;
 const j={ok:true,market:'US',universe_complete:true,pipeline_origin:'github-actions-public',last_update:new Date().toISOString(),universe_rows:[{ticker:'AAPL',preco_referencia:40,pl:8}]};
 const context={st,AbortSignal,Date,render(){},w:{DiarioResearchTeses:{rebalancearCarteiraUS(rows,opts){reb++;assert.equal(rows[0].ticker,'AAPL');return {posicoes:rows}}}},fetch:async u=>{calls.push(u);return fail||u.includes('workers.dev')?new Response('',{status:503}):Response.json(j)}};
 const f=vm.runInNewContext(code+'\n({carregarUS,estadoUS,validarUniversoUS})',context);
 await f.carregarUS();assert.ok(f.estadoUS().error);assert.equal(f.estadoUS().loading,false);
 fail=false;await f.carregarUS(true);assert.equal(f.estadoUS().rows,1);assert.equal(f.estadoUS().comPrecoPL,1);assert.equal(reb,1);assert.equal(f.estadoUS().error,'');assert.ok(calls.some(u=>u.includes('screeners-dados')));
 assert.throws(()=>f.validarUniversoUS({...j,market:'BR'}));assert.throws(()=>f.validarUniversoUS({...j,last_update:'2000-01-01'}));
});
test('EUA: carteira anterior não é apagada quando os novos dados não passam pelos filtros',()=>{
 const mem=new Map();global.localStorage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
 const E=require('../src/analysis/research-teses-quant.js');
 const row={ticker:'AAA',preco:40,pl:8,pvp:1,roe:30,roic:25,fcf_yield:12,margem_liq:25,div_liq_ebitda:0,mom:30,mm200:10,setor:'Industria'};
 const a=E.rebalancearCarteiraUS([row],{forcar:true});assert.equal(a.posicoes.length,1);
 const b=E.rebalancearCarteiraUS([{...row,pl:100}],{forcar:true});assert.equal(b.posicoes[0].ticker,'AAA');assert.ok(b.ultimaFalha);
 assert.match(engine,/carregarUS\(true\)/);assert.match(src,/if\(st.tab==='teses'&&!st.tk\)return viewTeses\(\)/);
});
