'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const edge=fs.readFileSync('cloudflare/diario-screeners/index.mjs','utf8');
/* v1501: a função supabase/functions/screeners-sync (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */
test('v777: Cloudflare conserva IFRS e unidades monetárias sem converter taxa',()=>{
 assert.match(edge,/revision=v(782|858)-concepts/);
 assert.match(edge,/DilutedEarningsLossPerShare/);
 assert.match(edge,/CashFlowsFromUsedInOperatingActivities/);
 assert.match(edge,/\(USD\|EUR\|CAD\|GBP\|BRL\|CHF\|JPY\)/);
});
