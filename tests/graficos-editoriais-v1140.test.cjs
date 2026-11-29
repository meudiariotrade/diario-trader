const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const M=require('../src/studies/graficos-editoriais.js');
const E=require('../src/analysis/tecnico-engine.js');
test('identifica assuntos e produz exemplos sem dados reais',()=>{
 assert.equal(M.assunto('Projeção de Fibonacci'),'projecao');
 assert.equal(M.assunto('Médias móveis'),'medias');
 assert.equal(M.assunto('Falso rompimento'),'falso');
 for(const [k] of M.temas)for(const dir of ['alta','baixa']){
  const x=M.exemplo(k,dir);assert.ok(x.prices.length>5);assert.ok(x.prices.every(Number.isFinite));assert.ok(x.note);
 }
});
test('Fibonacci didático: retrai de B, projeta de C e espelha na baixa',()=>{
 for(const dir of ['alta','baixa'])for(const kind of ['retracao','projecao']){
  const v=M.exemplo(kind,dir),[A,B,C]=v.markers.map(m=>v.prices[m.i]);
  assert.equal(Math.sign(B-A),dir==='alta'?1:-1);
  for(const l of v.levels)assert.ok(Math.abs(l.value-(kind==='retracao'?B-(B-A)*l.ratio:C+(B-A)*l.ratio))<1e-9);
 }
});
test('médias e OBV são calculados pelo motor técnico, sem preencher histórico faltante',()=>{
 const x=M.exemplo('medias');const bars=x.prices.map(c=>({c}));
 for(const s of x.series){const n=Number(s.label.split(' ')[1]);assert.equal(s.values[n-2],null);assert.equal(s.values.at(-1),E.sma(bars,n))}
 const o=M.exemplo('obv');assert.equal(o.obv.length,o.prices.length);
 assert.ok(o.prices.at(-1)>o.prices[6]);assert.ok(o.obv.at(-1)<o.obv[6]);
});
test('integração real usa histórico auditado e Livermore sem chamadas diretas ao Supabase',()=>{
 const src=fs.readFileSync('src/studies/graficos-editoriais.js','utf8');
 assert.match(src,/DiarioTecnico\.historicoEstudio/);assert.match(src,/dropLastForming:true/);assert.match(src,/DiarioLivermoreGraficos\.renderAll/);
 assert.doesNotMatch(src,/supabase|\/functions\/v1/i);
 const ui=fs.readFileSync('src/studies/central-pratica.js','utf8');
 assert.match(ui,/DiarioGraficosEditorais\.painel/);
});
