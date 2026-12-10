'use strict';
// v1138 — último candle do Gráfico Pro acompanha Binance/Finnhub/Profit pelo cache local; sem rede extra.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('src/navigation/terminal-gp-vivo-v1138.js','utf8');
const w={addEventListener(){}},doc={addEventListener(){},getElementById(){return null},querySelector(){return null},hidden:false,body:null};
new Function('window','document','setTimeout','setInterval','clearInterval',src)(w,doc,()=>0,()=>0,()=>0);
const V=w.DiarioGraficoVivo;
test('fonte certa por ativo',()=>{
 assert.equal(V.fonte('BTCUSD'),'binance');assert.equal(V.fonte('PETR4'),'profit');assert.equal(V.fonte('B3SA3'),'profit');assert.equal(V.fonte('AAPL'),'finnhub');
});
test('intradiário: atualiza o candle corrente e abre o próximo quando o intervalo vira',()=>{
 const L=[[1000*300,10,11,9,10.5,100]];
 assert.ok(V.aplica(L,'5m',11.5,(1000*300+120)*1000));assert.deepEqual(L[0].slice(1,5),[10,11.5,9,11.5]);
 assert.ok(V.aplica(L,'5m',11.2,(1000*300+310)*1000));assert.equal(L.length,2);assert.deepEqual(L[1].slice(1,5),[11.2,11.2,11.2,11.2]);
 assert.equal(L[1][5],0,'volume não é inventado');
 assert.equal(V.aplica(L,'5m',9,(1000*300-10)*1000),false,'nunca volta no tempo');
});
test('diário: mesmo pregão atualiza máxima/mínima/fechamento',()=>{
 const t0=Date.UTC(2026,10,27,13,0)/1000,L=[[t0,20,21,19,20,1]];
 assert.ok(V.aplica(L,'1d',18.5,(t0+3600*5)*1000));assert.deepEqual(L[0].slice(1,5),[20,21,18.5,18.5]);
});
test('sem polling de rede e encerra ao sair da aba',()=>{
 assert.doesNotMatch(src,/fetch\(|supabase\.co|rest\/v1/);assert.match(src,/function para\(\)/);assert.match(src,/trBinance\(\[\], 'gp'\)/);
});
test('v1422 cripto diário (meia-noite UTC): não cria candle reto repetido a cada segundo',()=>{
 const d0=Date.UTC(2026,11,10)/1000,L=[[d0-86400,100,110,90,105,500],[d0,105,108,104,106,300]];
 for(let k=0;k<30;k++)assert.ok(V.aplica(L,'1d',106+k/10,(d0+19*3600+k)*1000));
 assert.equal(L.length,2,'mesmo dia UTC atualiza o último candle');assert.equal(L[1][4],106+2.9);assert.equal(L[1][5],300,'volume preservado');
 assert.ok(V.aplica(L,'1d',120,(d0+86400+60)*1000));assert.equal(L.length,3);assert.equal(L[2][0],d0+86400);
 assert.ok(V.aplica(L,'1d',121,(d0+86400+120)*1000));assert.equal(L.length,3);
});
test('v1422 limpa candles repetidos que ficaram no cache',()=>{
 const d0=Date.UTC(2026,11,10)/1000,L=[[d0,105,108,104,106,300],[d0,106,106,106,106,0],[d0,107,107,107,107,0],[d0,103,103,103,103,0]];
 assert.ok(V.aplica(L,'1d',104,(d0+20*3600)*1000));assert.equal(L.length,1);assert.deepEqual(L[0],[d0,105,108,103,104,300]);
});
test('v1422 ação no Brasil/EUA: dia em horário de Brasília, novo pregão abre um candle só',()=>{
 const t0=Date.UTC(2026,11,9,13,0)/1000,L=[[t0,20,21,19,20,1]];
 assert.ok(V.aplica(L,'1d',22,(t0+86400+3600)*1000));assert.equal(L.length,2);
 assert.equal(new Date(L[1][0]*1000).toISOString(),'2026-12-10T03:00:00.000Z');
 assert.ok(V.aplica(L,'1d',23,(t0+86400+7200)*1000));assert.equal(L.length,2);assert.equal(L[1][4],23);
});
