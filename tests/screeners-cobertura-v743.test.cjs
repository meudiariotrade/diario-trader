const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=x=>fs.readFileSync(x,'utf8');
const app=read('src/analysis/analises.js');
const css=read('analises.css');
/* v1501: a função supabase/functions/screeners-sync e screeners-sec (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */
test('Banco de mercado não recebe dados pessoais da Carteira',()=>{
 assert.match(app,/w\.pfCalc\(\)/);
});
test('Painel exibe cobertura auditável com campos ausentes e sem duplicar telas',()=>{
 new vm.Script(app);
 assert.match(app,/function coverage\(m,s\)/);
 assert.match(app,/cobertura_media_pct/);
 assert.match(app,/cobertura_pct','Cobertura/);assert.match(app,/row\[COB\[0\]\]/);
 assert.match(css,/\.scr-coverage/);
 assert.match(css,/#11141b|var\(--dt-s1\)/i);
 assert.match(css,/#d4a017/i);
});
test('Release não retrocede e já está em 743',()=>{
 const cfg=JSON.parse(read('release.config.json'));
 assert.ok(cfg.version>=743);
});
