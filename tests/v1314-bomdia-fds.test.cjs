'use strict';
// v1314 — Bom Dia no sábado/domingo: fechamento de sexta e agenda da semana, nunca "agenda de hoje".
const test=require('node:test'),assert=require('node:assert/strict');
const mem=new Map();
global.localStorage={getItem:k=>(mem.has(k)?mem.get(k):null),setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),clear:()=>mem.clear()};
const T=require('../src/analysis/research-teses-quant.js');
const dados={macro:{agenda:[{em:'2026-12-08T13:00:00',p:'BR',t:'IPCA de novembro'},{em:'2026-12-10T16:00:00',p:'EUA',t:'CPI'},{em:'2026-12-20T13:00:00',p:'BR',t:'Fora da semana'}]}};

test('domingo: título de fim de semana, sexta e agenda de seg a sex',()=>{
 const b=T.gerarBomDiaMercado(dados,new Date(2026,11,6,10,0));
 assert.equal(b.fds,true);
 assert.match(b.tomAsia,/Fim de semana: mercados fechados.*04\/12/);
 assert.match(b.textoWhatsapp,/Semana que vem/);
 assert.match(b.textoWhatsapp,/Na agenda da semana: ter .*IPCA de novembro; qui .*CPI\./);
 assert.doesNotMatch(b.textoWhatsapp,/agenda de hoje|Fora da semana|Vai rolar hoje/);
 assert.match(b.textoWhatsapp,/Bom Dia de Fim de Semana/);
});
test('sábado sem agenda: diz que a fonte ainda não publicou',()=>{
 const b=T.gerarBomDiaMercado({macro:{agenda:[]}},new Date(2026,11,5,9,0));
 assert.match(b.tomAsia,/04\/12/);
 assert.match(b.textoWhatsapp,/ainda não foi publicada/);
});
test('dia útil continua como antes',()=>{
 const b=T.gerarBomDiaMercado({macro:{agenda:[]}},new Date(2026,11,7,8,0));
 assert.equal(b.fds,false);
 assert.match(b.textoWhatsapp,/Vai rolar hoje/);
});
