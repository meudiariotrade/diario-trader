const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

function read(p){return fs.readFileSync(p,'utf8');}

test('v1066: botao IA fica no canto direito dos cards de noticias no PC',()=>{
 const css=read('src/app-theme.css');
 assert.match(css,/dt1060-pc-news[\s\S]*#mknews a\.card \.sm\.mut\{display:flex!important;align-items:center!important;justify-content:space-between!important/);
 assert.match(css,/dt1060-pc-news[\s\S]*#mknews a\.card \.dt969-acts\{display:inline-flex!important;align-items:center!important;gap:6px!important;margin-left:auto!important/);
});

test('v1311: Fluxo estrangeiro (#febox) mora só em Mercado › Fluxo, acima das opções do EWZ (sem duplicar em Cotações)',()=>{
 const diag=read('src/domains/core/13-diagnostico-e-relatorios.js');
 const etapa1=read('src/intelligence/etapa1.js');
 const sazon=read('src/domains/core/08-terminal-e-sazonalidade.js');
 const fiscal=read('src/domains/core/10-fiscal-e-simulacoes.js');
 assert.doesNotMatch(diag,/feHtml\(\)/);
 assert.doesNotMatch(sazon,/feHtml\(\) \+ e\.apply/);
 assert.match(etapa1,/MKT\.tab==='fl'[\s\S]{0,200}#flwbox[\s\S]{0,120}beforebegin/);
 assert.match(fiscal,/<h1>Fluxo<\/h1>[\s\S]{0,260}feHtml\(\)[\s\S]{0,60}<h2>Opções do EWZ<\/h2>[\s\S]{0,200}flwHtml\(\)/);
});
