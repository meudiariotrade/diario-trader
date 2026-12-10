'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const E=require('../src/analysis/tecnico-engine.js');

function serie(n=320,seed=7){
 let t=Date.UTC(2025,0,2,3),p=30,s=seed;const out=[];const r=()=>(s=(s*16807)%2147483647)/2147483647;
 while(out.length<n){const d=new Date(t).getUTCDay();if(d&&d<6){const o=p;p=Math.max(5,p*(1+(r()-.48)*.04));out.push({t,o,h:Math.max(o,p)*(1+r()*.01),l:Math.min(o,p)*(1-r()*.01),c:p,v:1e6*(.5+r())})}t+=864e5}
 return out;
}

test('v1430: pivô clássico segue a fórmula PP=(H+L+C)/3', ()=>{
 const t=Date.UTC(2026,2,23,3);
 const c=[{t,o:10,h:12,l:9,c:11,v:1},{t:t+864e5,o:11,h:13,l:10,c:12,v:1}];
 const pv=E.pivosClassicos(c);
 assert.equal(pv.diario.pp,11.67);
 assert.equal(pv.diario.r1,13.33);
 assert.equal(pv.diario.s1,10.33);
 assert.equal(pv.diario.r2,14.67);
 assert.equal(pv.diario.s2,8.67);
});

test('v1430: semana e mês em curso usam o período anterior fechado', ()=>{
 const c=serie();
 const last=new Date(c.at(-1).t);
 const pv=E.pivosClassicos(c);
 assert.ok(pv.semanal&&pv.mensal);
 assert.ok(pv.semanal.base.ate<last.toISOString().slice(0,10));
 assert.ok(pv.mensal.base.ate.slice(0,7)<last.toISOString().slice(0,7));
});

test('v1430: análise traz pivôs e zona de confluência com dois tipos de nível', ()=>{
 const x=E.one(serie(),1,{tf:'1d'});
 assert.ok(x.valid);
 assert.ok(x.pivos?.diario?.pp>0);
 const cf=x.confluencia;
 assert.ok(cf&&cf.entrada,'zona de entrada');
 assert.ok(cf.entrada.familias>=2);
 assert.ok(cf.entrada.centro<=x.price);
 assert.ok(cf.plano.stop<cf.plano.entrada);
 if(cf.plano.alvo!=null)assert.ok(cf.plano.alvo>cf.plano.entrada);
 assert.match(cf.resumo,/Zona (forte|moderada) de compra/);
});

test('v1430: tela e PDF técnico mostram pivôs e confluência', ()=>{
 const ui=fs.readFileSync(path.join(__dirname,'../src/analysis/tecnico-ui.js'),'utf8');
 const pdf=fs.readFileSync(path.join(__dirname,'../src/analysis/tecnico-pdf.js'),'utf8');
 assert.match(ui,/Zona de confluência/);
 assert.match(ui,/Pivôs clássicos/);
 assert.match(pdf,/Confluência: /);
 assert.match(pdf,/Pivôs clássicos do período anterior fechado/);
});
