const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
/* v1501: a função supabase/functions/noticias (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */
test('v729: filtros contemplam petróleo, minério, ações e política econômica',()=>{
 const s=fs.readFileSync('src/domains/core/04-analises-e-estudos.js','utf8');
 for(const tema of ['petroleo','minerio','acoes','politica','prioritaria'])assert.ok(s.includes('["'+tema+'",'));
 assert.ok(s.includes('mkFinnhubNoticias("general")'));
 assert.match(s,/Date\.now\(\)-MKT\.ts<12e4/);
 assert.match(s,/tab === "mercado" && MKT\.tab === "nt" && !document\.hidden/);
});
test('v729: cron reutiliza nome existente, sem religar pipeline de Jornal',()=>{
 const s=fs.readFileSync('supabase/migrations/20261117131000_monitor_noticias_prioritarias_v729.sql','utf8');
 assert.match(s,/noticias-urgentes-leve-v727/);
 assert.match(s,/\*\/2 \* \* \* \*/);
 assert.match(s,/then 2\s*else 10/);
 assert.doesNotMatch(s,/"acao":"tick"/);
});
