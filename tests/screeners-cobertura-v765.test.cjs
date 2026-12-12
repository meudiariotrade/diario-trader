'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
/* v1501: a função supabase/functions/screeners-sync (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */
const cron=fs.readFileSync('supabase/migrations/20261118141000_analises_sec_cvm_lotes_v765.sql','utf8');
test('Agendamentos SEC nunca fazem polling e CVM permanece semanal',()=>{
 for(const name of ['manha','meiodia','tarde'])assert.match(cron,new RegExp('screeners-sec-documentos-v765-'+name));
 assert.match(cron,/screeners-cvm-documentos-v763','30 7 \* \* 6'/);
 assert.equal((cron.match(/"limite":12/g)||[]).length,3);
});

