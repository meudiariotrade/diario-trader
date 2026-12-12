const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
/* v1501: a função supabase/functions/screeners-sync (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */
const migration=fs.readFileSync('supabase/migrations/20261118130000_analises_linhagem_cvm_sec_v764.sql','utf8');
test('CVM: linhagem usa documentos, periodo e versao, e nao valida automaticamente o TTM',()=>{
 assert.match(migration,/a\.documento_balanco_id=x\.documento_id/);
 assert.match(migration,/linhagem_indicadores,'\{\}'::jsonb\)\|\|coalesce\(x\.linhagem/);
});
test('SEC: ativo sem periodo recebe pausa finita, sem engolir limites 429',()=>{
 assert.match(migration,/sec_sem_periodo_consultado_em/);
 assert.match(migration,/interval '7 days'/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.quant_screeners_sec_tentativa_patch\(jsonb\) TO service_role/);
});

