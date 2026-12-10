'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const E=require('../src/analysis/tecnico-engine.js');
function serie(n,seed){let t=Date.UTC(2023,0,2,3),p=30,s=seed;const out=[];const r=()=>(s=(s*16807)%2147483647)/2147483647;
 while(out.length<n){const d=new Date(t).getUTCDay();if(d&&d<6){const o=p;p=Math.max(5,p*(1+(r()-.49)*.035));out.push({t,o,h:Math.max(o,p)*(1+r()*.012),l:Math.min(o,p)*(1-r()*.012),c:p,v:1e6*(.5+r())})}t+=864e5}return out}

test('v1431: taxa de acerto soma alvo, stop e prazo e traz faixa provável com amostra suficiente', ()=>{
 const a=E.acertoConfluencia(serie(800,7),1);
 assert.ok(a.operacoes>0);
 assert.equal(a.acertos+a.stops+a.prazo,a.operacoes);
 assert.equal(a.taxaAcerto,Math.round(a.acertos/a.operacoes*1000)/10);
 if(a.suficiente){assert.ok(a.intervalo95.min<=a.taxaAcerto&&a.taxaAcerto<=a.intervalo95.max)}
 else assert.equal(a.intervalo95,null);
});

test('v1431: histórico curto não inventa taxa', ()=>{
 const a=E.acertoConfluencia(serie(200,7),1);
 assert.equal(a.operacoes,0);
 assert.equal(a.taxaAcerto,null);
 assert.match(a.motivo,/Histórico curto/);
});

test('v1431: tela e PDF mostram a taxa em %, sem notação em R', ()=>{
 const ui=fs.readFileSync(path.join(__dirname,'../src/analysis/tecnico-ui.js'),'utf8');
 const pdf=fs.readFileSync(path.join(__dirname,'../src/analysis/tecnico-pdf.js'),'utf8');
 assert.match(ui,/function acertoConfHtml/);
 assert.match(ui,/vezes o risco/);
 assert.match(pdf,/a zona levou ao alvo antes do stop/);
});
