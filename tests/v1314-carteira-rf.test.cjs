'use strict';
// v1314 — Renda Fixa montada pelo código: quais títulos, por quê (com números) e quanto em cada um.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const mem=new Map();
global.localStorage={getItem:k=>(mem.has(k)?mem.get(k):null),setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),clear:()=>mem.clear()};
const T=require('../src/analysis/research-teses-quant.js');
const ep=(y,m,d=15)=>Date.UTC(y,m-1,d,15)/1000;
// histórico sintético: CDI 10% e IPCA 0,5%/mês (≈6,2% em 12 meses) → juro real ≈ 3,6% por 10 anos
const cdi=[[ep(2015,1,2),10],[ep(2026,12,4),10]];
const ipca=[];for(let y=2015;y<=2026;y++)for(let m=1;m<=12;m++)if(y<2026||m<=10)ipca.push([ep(y,m,1),0.5]);
const juros={selic:{v:13.75,fonte:'TradingView (meta da Selic)'},cdi:{v:13.65,estimado:true},ipca12:{v:4.63},
 curva:[{cod:'DI1F27',du:18,taxa:13.66},{cod:'DI1F28',du:270,taxa:13.8},{cod:'DI1F29',du:520,taxa:14.4,rotulo:'jan/29'}]};

test('percentil do juro real com amostra e período',()=>{
 const p=T.percentilJuroReal(cdi,ipca,8.72);
 assert.equal(p.pct,100);assert.ok(p.n>=100);assert.match(p.ini,/^2015-12/);
 assert.equal(T.percentilJuroReal(cdi,ipca.slice(0,10),8.72),null,'amostra curta → sem percentil');
});
test('reserva primeiro, IPCA+ 50% e prefixado 20% do excedente, resto no Selic; soma fecha',()=>{
 const c=T.montarCarteiraRf({alocado:100000,meta:30000,mesesMeta:6,juros,series:{cdi,ipca}});
 const by=Object.fromEntries(c.itens.map(x=>[x.id,x]));
 assert.equal(by.reserva.valor,30000);
 assert.match(by.reserva.motivo,/Cobre 6,0 de 6 meses/);
 assert.equal(by.ipca.valor,35000,'percentil ≥ 80 → 50% de 70 mil');
 assert.match(by.ipca.motivo,/percentil 100 de \d+ meses/);
 assert.equal(by.pre.valor,14000,'DI1F29 paga 75 pb acima do CDI → 20%');
 assert.match(by.pre.motivo,/75 pb acima do CDI/);
 assert.equal(by.pos.valor,21000);
 assert.equal(c.itens.reduce((s,x)=>s+x.valor,0),100000);
 assert.equal(c.cdiEstimado,true);
});
test('sem gasto mensal tudo fica na reserva; prêmio pequeno tira o prefixado',()=>{
 const a=T.montarCarteiraRf({alocado:50000,meta:null,juros,series:{cdi,ipca}});
 assert.equal(a.itens.length,1);assert.match(a.itens[0].motivo,/Sem gasto mensal/);
 const j2={...juros,curva:[{cod:'DI1F29',du:520,taxa:13.9}]};
 const b=T.montarCarteiraRf({alocado:100000,meta:30000,juros:j2,series:{cdi,ipca}});
 assert.ok(!b.itens.some(x=>x.id==='pre'));
 assert.ok(b.avisos.some(x=>/Prefixado fora: .*25 pb/.test(x)));
});
test('sem histórico usa o corte fixo de 6% e avisa',()=>{
 const c=T.montarCarteiraRf({alocado:100000,meta:30000,juros,series:{cdi:[],ipca:[]}});
 assert.equal(c.itens.find(x=>x.id==='ipca').valor,21000);
 assert.ok(c.avisos.some(x=>/corte fixo/.test(x)));
});
test('arquivo público do CDI vem antes do Worker e a rotina do GitHub gera o arquivo',()=>{
 const s=fs.readFileSync('src/analysis/research-teses-quant.js','utf8');
 assert.match(s,/rfSeriesArquivo\(\)\.then\(a=>a\|\|viaWorker\(\)\)/);
 const w=fs.readFileSync('.github/workflows/macro-fiscal-dados.yml','utf8');
 assert.match(w,/node scripts\/atualizar-rf-series\.mjs/);
 assert.match(w,/dados-publicos\/rf-series\.json/);
 assert.doesNotMatch(fs.readFileSync('scripts/atualizar-rf-series.mjs','utf8'),/supabase\.co|createClient/);
});
