'use strict';
/* v1276 — Selo de procedência/idade: todo preço diz fonte, idade e se o mercado está aberto. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const S=require('../src/shared/selo-dado-v1276.js');
const agora=Date.parse('2026-12-03T15:00:00Z');
const aberto=()=>({state:'regular',tradable:true}),fechado=()=>({state:'fechado',tradable:false});

test('ao vivo, atrasado e parado conforme a idade e o tipo de fonte',()=>{
 assert.strictEqual(S.classificar({px:10,fonte:'Profit',ts:agora-30e3,rt:true},{ativo:'PETR4',agora,sessao:aberto}).nivel,'vivo');
 assert.strictEqual(S.classificar({px:10,fonte:'Yahoo',ts:agora-30e3,rt:false,atraso:true},{ativo:'PETR4',agora,sessao:aberto}).nivel,'atraso');
 const p=S.classificar({px:10,fonte:'Profit',ts:agora-40*60e3,rt:false},{ativo:'WINZ26',agora,sessao:aberto});
 assert.strictEqual(p.nivel,'parado');assert.strictEqual(p.rotulo,'PARADO');assert.match(p.detalhe,/40 min/);
});

test('mercado fechado mostra FECHADO com a hora do último preço',()=>{
 const c=S.classificar({px:10,fonte:'Profit',ts:agora-16*3600e3},{ativo:'WDOF27',agora,sessao:fechado});
 assert.strictEqual(c.rotulo,'FECHADO');assert.match(c.detalhe,/^último \d{2}\/\d{2}/);
});

test('grade de sessão por ativo e sem preço não gera selo',()=>{
 assert.deepStrictEqual(['WINZ26','WDOF27','USTEC','XAUUSD','PETR4','NVDA','BTCUSDT'].map(S.grade),['WIN','WDO','NQ','NQ','B3','US','CRYPTO']);
 assert.strictEqual(S.html({px:null}),'');
 assert.match(S.html({px:1,fonte:'<x>',ts:agora},{agora,sessao:aberto}),/&lt;x&gt;/);
});

test('ficha usa o selo; script registrado; sem timers nem rede',()=>{
 const m=fs.readFileSync('src/shared/selo-dado-v1276.js','utf8');
 assert.doesNotMatch(m,/setInterval|setTimeout|fetch\(/);
 assert.strictEqual((fs.readFileSync('src/shared/ficha-ativo.js','utf8').match(/DiarioSelo\?\.html\?\.\(q,\{ativo:tk\}\)/g)||[]).length,2);
 assert.match(fs.readFileSync('src/index.html','utf8'),/src\/shared\/selo-dado-v1276\.js/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"src\/shared\/selo-dado-v1276\.js"/);
});
