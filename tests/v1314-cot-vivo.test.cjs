'use strict';
// v1314 — preço "Atual" do Research: Profit velho não vence a cotação de mercado.
const test=require('node:test'),assert=require('node:assert/strict');
const mem=new Map();
global.localStorage={getItem:k=>(mem.has(k)?mem.get(k):null),setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),clear:()=>mem.clear()};
const T=require('../src/analysis/research-teses-quant.js');
const AGORA=Date.parse('2026-12-06T13:00:00Z');

test('Profit gravado sem hora ou antigo perde para a cotação de mercado (caso BRAV3)',()=>{
 global.CQ={pf:{},saved:{BRAV3:{px:13.46}},d:{BRAV3:{px:11.76}}};
 assert.deepEqual(T.cotVivo('BRAV3',11.92,AGORA),{px:11.76,src:'TV'});
 global.CQ.saved.BRAV3={px:13.46,em:'2026-11-20T20:00:00Z'};
 assert.deepEqual(T.cotVivo('BRAV3',11.92,AGORA),{px:11.76,src:'TV'});
});
test('Profit recente (≤ 3 min) vale; Profit mais novo que o mercado também',()=>{
 global.CQ={pf:{BRAV3:{px:11.80,em:'2026-12-06T12:59:00Z'}},saved:{},d:{BRAV3:{px:11.76}}};
 assert.deepEqual(T.cotVivo('BRAV3',null,AGORA),{px:11.80,src:'Profit'});
 global.CQ={pf:{},saved:{BRAV3:{px:11.75,em:'2026-12-04T21:00:00Z'}},d:{BRAV3:{px:11.70,dado_em:'2026-12-04T18:00:00Z'}}};
 assert.deepEqual(T.cotVivo('BRAV3',null,AGORA),{px:11.75,src:'Profit'});
});
test('sem mercado usa o último Profit dos últimos 6 dias; sem nada, o preço do sinal',()=>{
 global.CQ={pf:{},saved:{X:{px:5,em:'2026-12-04T21:00:00Z'}},d:{}};
 assert.deepEqual(T.cotVivo('X',4,AGORA),{px:5,src:'Profit'});
 global.CQ={pf:{},saved:{},d:{}};
 assert.deepEqual(T.cotVivo('X',4,AGORA),{px:4,src:''});
 delete global.CQ;
});
