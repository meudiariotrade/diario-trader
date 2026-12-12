const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=(path)=>fs.readFileSync(path,'utf8');
const app=read('src/analysis/analises.js');
const css=read('analises.css');
/* v1501: a função supabase/functions/screeners-quant e screeners-sync (sem chamador; só ligada a pg_cron inativo ou a nada) saiu do repositório; os testes dela saíram junto. */
test('Análises mantém a Pesquisa e acrescenta dois Screeners sem outra aba',()=>{
  new vm.Script(app);
  assert.match(app,/ANALISE PETR4/);
  assert.match(app,/COMPARE PETR4 PBR/);
  assert.match(app,/screenTab='pesquisa'/);
  assert.match(app,/Rankings completos(?:: Ações BR| B3)/);assert.match(app,/Telas de Research/);
  assert.match(app,/Screener EUA|Ações BR, EUA/);
  assert.match(app,/DiarioAnalises\.command/);
});
test('Screeners consultam a Carteira sem lançar trades ou alterar S.cart',()=>{
  assert.match(app,/w\.pfCalc\(\)/);
  assert.match(app,/\.peso/);
  assert.match(app,/data-scr-add/);
  assert.match(app,/irPara\('carteiras'\)/);
  assert.doesNotMatch(app,/S\.cart\.lanc\.(?:push|splice)/);
});
test('App não expõe chave service role',()=>{
  assert.doesNotMatch(app,/SERVICE_ROLE_KEY|BRAPI_TOKEN/);
});
test('Estética profissional compacta somente nas sub-abas',()=>{
  assert.match(css,/\.an-subs/);
  assert.match(css,/#d4a017/i);
  assert.match(css,/#11141b|var\(--dt-s1\)/i);
  assert.match(css,/\.scr-table/);
  assert.match(css,/@media\(max-width:480px\)/);
});
test('Versão principal deve ser incrementada',()=>{
 const release=JSON.parse(read('release.config.json'));
 assert.ok(release.version>=742);
});