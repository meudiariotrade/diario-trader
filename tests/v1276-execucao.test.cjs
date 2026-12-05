'use strict';
/* v1276 — Qualidade de execução: MAE/MFE em R, edge com faixa de 95% e custo dos erros (motor central). */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const EV=require('../src/analysis/evidencias-engine.js');

test('MAE/MFE de uma compra: recuo e avanço medidos em R; depois da saída também',()=>{
 const t0=1000*60,c=(i,h,l)=>[t0+i*60,0,h,l,0];
 const L=[c(0,100.5,99.6),c(1,101,99.8),c(2,102,100.5),c(3,101.5,101),c(10,104,101)];
 const r=EV.excursaoTrade({candles:L,side:'C',entry:100,stop:99,exit:101.5,t0,t1:t0+3*60,fimDia:t0+20*60});
 assert.ok(r.valido);
 assert.strictEqual(+r.maeR.toFixed(2),0.4,'mínima 99,6 com risco 1');
 assert.strictEqual(+r.mfeR.toFixed(2),2,'máxima 102');
 assert.strictEqual(+r.resR.toFixed(2),1.5);
 assert.strictEqual(+r.deixouR.toFixed(2),0.5);
 assert.strictEqual(+r.aposR.toFixed(2),4,'chegou a 104 depois da saída');
});

test('venda inverte o sentido; trade sem stop não tem R',()=>{
 const t0=6000,L=[[t0,0,100.4,98,0]];
 const r=EV.excursaoTrade({candles:L,side:'V',entry:100,stop:101,exit:99,t0,t1:t0});
 assert.strictEqual(+r.maeR.toFixed(2),0.4);assert.strictEqual(+r.mfeR.toFixed(2),2);
 assert.strictEqual(EV.excursaoTrade({candles:L,side:'C',entry:100,stop:100,exit:99,t0,t1:t0}).valido,false);
});

test('edge reamostrado: determinístico, faixa contém a média e veredito respeita a amostra',()=>{
 const bom=Array.from({length:40},(_,i)=>i%3?1.2:-1);
 const a=EV.edgeReamostrado(bom),b=EV.edgeReamostrado(bom);
 assert.deepStrictEqual([...a.ic],[...b.ic],'mesma entrada, mesma faixa');
 assert.ok(a.ic[0]<=a.media&&a.media<=a.ic[1]);
 assert.strictEqual(a.veredito,'edge comprovado');
 assert.strictEqual(EV.edgeReamostrado(bom.slice(0,10)).veredito,'amostra pequena');
 assert.strictEqual(EV.edgeReamostrado(Array.from({length:30},(_,i)=>i%2?0.5:-0.6)).veredito,'inconclusivo');
 assert.strictEqual(EV.edgeReamostrado([1,2]).valido,false);
});

test('custo dos erros separa fora/dentro do plano e agrupa por tipo',()=>{
 const r=EV.custoErros([{r:-1.5,pl:-300,rules:'n',err:'Moveu o stop'},{r:-1,pl:-200,rules:'s',err:'Entrou sem setup'},{r:2,pl:400,rules:'s',err:'Nenhum'},{r:1,pl:200,rules:'s',err:''}]);
 assert.strictEqual(r.erro.n,2);assert.strictEqual(r.erro.r,-2.5);assert.strictEqual(r.plano.r,3);
 assert.deepStrictEqual(r.tipos.map(x=>x.tipo),['Moveu o stop','Entrou sem setup']);
 assert.ok(r.amostraPequena);
});

test('resumo de MAE/MFE: estopados que voltaram e recuo dos ganhadores',()=>{
 const L=[{valido:true,maeR:.2,mfeR:2,resR:1.5,deixouR:.5,aposR:2},{valido:true,maeR:.6,mfeR:1.2,resR:1,deixouR:.2,aposR:1},
  {valido:true,maeR:1,mfeR:.3,resR:-1,deixouR:.3,aposR:1.5},{valido:true,maeR:1,mfeR:.1,resR:-1,deixouR:.1,aposR:.2}];
 const r=EV.resumoExcursao(L);
 assert.strictEqual(r.estopados,2);assert.strictEqual(r.voltaram,1);assert.strictEqual(r.ganhadores,2);
 assert.ok(r.amostraPequena);
});

test('tela: acopla às Estatísticas › Risco, mede sob demanda, sem timers nem Supabase, sem aproximação',()=>{
 const m=fs.readFileSync('src/shared/execucao-v1276.js','utf8');
 assert.doesNotMatch(m,/setInterval|setTimeout|supabase\.co|\.from\(/i);
 assert.match(m,/w\.stExtrasRisco = novo/);
 assert.match(m,/j\.proxy\) return null/,'Ibovespa/dólar à vista não servem para medir WIN/WDO');
 assert.match(m,/data-ex1276-medir/);
 assert.match(fs.readFileSync('src/index.html','utf8'),/src\/shared\/execucao-v1276\.js/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"src\/shared\/execucao-v1276\.js"/);
});
