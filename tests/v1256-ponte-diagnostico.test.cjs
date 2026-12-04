'use strict';
// v1256 — Diagnóstico da ponte: motivo da recusa de gravação no D1 e saúde com fluxo, candles e tamanho do banco.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('motivo da falha do D1 sai curto e limpo',async()=>{
 const {motivoFalhaD1}=await import('../cloudflare/diario-sync/interno-v1245.mjs');
 assert.equal(motivoFalhaD1(new Error('D1_ERROR: Exceeded maximum DB size <x>')),'D1_ERROR: Exceeded maximum DB size x');
 assert.equal(motivoFalhaD1({cause:{message:'UNIQUE constraint failed: t.k'}}),'UNIQUE constraint failed: t.k');
 assert.equal(motivoFalhaD1(new Error('a'.repeat(400))).length,160);
 assert.equal(motivoFalhaD1(null),'desconhecido');
});
test('saúde da ponte traz fluxo, candles e tamanho do banco',async()=>{
 const {saudePonteV1245}=await import('../cloudflare/diario-sync/interno-v1245.mjs');
 const db={prepare:q=>({first:async()=>/candles/.test(q)?{ultimo:1733300000}:{ultima:'2026-12-03T00:12:22.415Z'},all:async()=>({results:[{ultima:'2026-12-04T17:00:00.000Z'}],meta:{size_after:500*1048576}})})};
 assert.deepEqual(await saudePonteV1245(db),{ok:true,grade_ultima_gravacao:'2026-12-03T00:12:22.415Z',fluxo_ultima_gravacao:'2026-12-04T17:00:00.000Z',candles_ultimo_ts:1733300000,banco_mb:500});
});
test('409 da gravação devolve o motivo',()=>{
 assert.match(fs.readFileSync('cloudflare/diario-sync/index.mjs','utf8'),/error:'conflito_ou_gravacao_indisponivel',motivo:motivoFalhaD1\(e\)/);
});
