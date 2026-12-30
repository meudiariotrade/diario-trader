'use strict';
// v1079 — Central de Aprendizado (Estudos › Biblioteca › Economia): conteúdo curado e renderizador vetorial.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function conteudo(){const w={};vm.runInNewContext(fs.readFileSync('src/studies/central-conteudo-economia.js','utf8'),{window:w,globalThis:w});return w.CentralEcoConteudo}
test('trilha cobre os 13 temas pedidos, em 6 módulos e 3 níveis completos',()=>{
 const C=conteudo();
 assert.equal(C.modulos.length,6);
 const ids=C.temas.map(t=>t.id);
 for(const id of ['micro-macro','oferta-demanda','inflacao','selic','pib-emprego','pol-monetaria-fiscal','copom-fed','indicadores','cambio','divida-fiscal','treasuries-emergentes','ciclos-recessao','economia-mercado'])assert.ok(ids.includes(id),id);
 assert.equal(JSON.stringify(C.niveis.map(n=>n[0])),'["ini","int","adv"]');
 for(const t of C.temas){
  assert.ok(C.modulos.some(m=>m[0]===t.mod),t.id+' módulo');
  for(const n of ['ini','int','adv'])for(const k of ['conceito','importa','exemplo','mercado'])assert.ok(String(t.niveis[n][k]||'').length>40,t.id+' '+n+' '+k);
  assert.ok(t.mapa.ramos.length>=4&&t.mapa.ramos.length<=8,t.id+' mapa sem parede de texto');
  assert.ok(t.flash.length>=3,t.id+' flashcards');
  for(const q of t.quiz){assert.ok(q[2]>=0&&q[2]<q[1].length,t.id+' gabarito');assert.ok(q[3].length>10,t.id+' explicação')}
  assert.ok(t.glossario.length>=2,t.id+' glossário');
 }
});
test('sem emojis e sem cotações/decisões inventadas no conteúdo',()=>{
 const src=fs.readFileSync('src/studies/central-conteudo-economia.js','utf8')+fs.readFileSync('src/studies/central-aprendizado.js','utf8');
 assert.doesNotMatch(src,/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,'sem emojis');
 assert.doesNotMatch(fs.readFileSync('src/studies/central-conteudo-economia.js','utf8'),/Selic (está|em) \d|dólar a R\$ ?\d/i,'nenhum valor de mercado do dia');
});
test('integra em Estudos › Biblioteca sem nova aba principal e entra no pacote do app',()=>{
 const nav=fs.readFileSync('src/domains/layers/02-carteira-e-terminal.js','utf8');
 // v1664: Economia do Zero virou curso dentro de Aulas (mesma vista "econ").
 assert.match(nav,/aul: \["aul", "playlists", "econ", "curso"(, "geo")?\]/); // v1806: aula de geopolítica aberta fica em Aulas
 assert.match(nav,/data-dt397-view="econ">Abrir curso/);
 const rel=JSON.parse(fs.readFileSync('release.config.json','utf8'));
 const lista=JSON.stringify(rel);
 assert.ok(lista.includes('src/studies/central-conteudo-economia.js')&&lista.includes('src/studies/central-aprendizado.js'));
 const ca=fs.readFileSync('src/studies/central-aprendizado.js','utf8');
 assert.match(ca,/S\.centralEstudos/,'progresso no Diário sincronizado');
 assert.doesNotMatch(ca,/setInterval|functions\/v1|rest\/v1|supabase/i,'sem polling e sem Supabase');
 assert.match(ca,/column-span:all/,'ocupa a largura toda em Estudos');
});
