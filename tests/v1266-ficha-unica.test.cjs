'use strict';
/* v1266 — Ficha única do ativo: Foco do topo abre a ficha; ficha mostra técnico e entre mercados pelo motor central. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const R=f=>fs.readFileSync(f,'utf8');
const EV=require('../src/analysis/evidencias-engine.js');

function serie(n,f){const out=[];const t0=Date.UTC(2025,0,2);for(let i=0;i<n;i++){const c=f(i);out.push({t:t0+i*864e5,o:c,h:c*1.01,l:c*0.99,c,v:1000})}return out}

test('resumoSuporte calcula no motor central e exige histórico mínimo',()=>{
 assert.strictEqual(typeof EV.resumoSuporte,'function');
 assert.strictEqual(EV.resumoSuporte(serie(30,()=>10),'X').valido,false);
 const r=EV.resumoSuporte(serie(300,i=>50+5*Math.sin(i/6)),'VALE3');
 assert.strictEqual(r.valido,true);assert.strictEqual(r.ticker,'VALE3');
 assert.ok(Number.isFinite(r.preco));assert.ok('emSuporte' in r&&'ret20Pct' in r);
});

test('ficha usa candles do módulo Técnico e o motor de evidências, sem rede própria para o técnico',()=>{
 const s=R('src/shared/ficha-ativo.js');
 assert.match(s,/DiarioTecnico,EV=w\.DiarioEvidenciasEngine/);
 assert.match(s,/T\.candles\(\{ticker:tk,market:br\?'BR':'US'\},'1d',sig\)/);
 assert.match(s,/EV\.analyzeCrossMarket\(/);
 assert.match(s,/data-fa-sec="tec"|sec\('tec'/);
 /* Com ADR válida não repete a linha da B3 calculada em outra base de datas. */
 assert.match(s,/x\.cross\?\.valido\?'':est/);
 assert.match(R('src/analysis/tecnico-ui.js'),/candles:\(asset,tf,signal\)=>candles\(asset,tf,signal\)/);
});

test('sem preço ao vivo mostra o último fechamento com a badge FECHADO',()=>{
 const s=R('src/shared/ficha-ativo.js');
 assert.doesNotMatch(s,/Sem preço ao vivo agora/);
 assert.match(s,/fa-badge">FECHADO</);
});

test('botão Foco da barra de contexto abre a ficha e continua visível no celular',()=>{
 const b=R('src/shared/barra-contexto.js');
 assert.match(b,/root\.DiarioFicha\.abrir\(tk\)/);
 assert.match(b,/class="dt815-fl">Foco<\/span>/);
 const css=R('src/app-theme.css');
 const m=css.match(/@media\(max-width:640px\)\{html:root body #dt815-ctx\{[^\n]*/)[0];
 assert.doesNotMatch(m,/\.dt815-foco[,{]/);
 assert.match(m,/\.dt815-fl/);
});
