'use strict';
/* v1267 — Ficha dos futuros (WIN, IND, WDO, DOL, USTEC, XAU) e posição pelo risco no motor central. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const EV=require('../src/analysis/evidencias-engine.js');
const R=f=>fs.readFileSync(f,'utf8');
function serie(n,f){const t0=Date.UTC(2025,0,2),o=[];for(let i=0;i<n;i++){const c=f(i);o.push({t:t0+i*864e5,o:c,h:c+1,l:c-1,c,v:100})}return o}

test('resumoNiveis devolve suporte abaixo e resistência acima, com ATR',()=>{
 const n=EV.resumoNiveis(serie(300,i=>100+8*Math.sin(i/5)),'X');
 assert.strictEqual(n.valido,true);assert.ok(n.atr>0);
 if(n.suporte)assert.ok(n.suporte.nivel<=n.preco+0.25*n.atr);
 if(n.resistencia)assert.ok(n.resistencia.nivel>=n.preco-0.25*n.atr);
 assert.strictEqual(EV.resumoNiveis(serie(40,()=>10)).valido,false);
});

test('planoPosicao: stop no suporte − 0,5 ATR, contratos inteiros pelo risco',()=>{
 const niveis={valido:true,preco:100,atr:2,suporte:{nivel:98,testes:3},resistencia:{nivel:106,testes:2}};
 const p=EV.planoPosicao({niveis,lado:'compra',risco:100,valorPonto:10,lote:1});
 assert.strictEqual(p.stop,97);assert.strictEqual(p.distancia,3);assert.strictEqual(p.riscoPorUnidade,30);
 assert.strictEqual(p.unidades,3);assert.strictEqual(p.riscoReal,90);assert.strictEqual(p.alvo,106);assert.strictEqual(p.rr,2);
 const v=EV.planoPosicao({niveis,lado:'venda',risco:100,valorPonto:10,lote:1});
 assert.strictEqual(v.stop,107);assert.strictEqual(v.alvo,98);
});

test('planoPosicao: sem nível ou nível a mais de 3 ATR usa 1,5 ATR; stop nunca a menos de 0,5 ATR; lote fracionário',()=>{
 const longe={valido:true,preco:100,atr:2,suporte:{nivel:90,testes:2},resistencia:null};
 const a=EV.planoPosicao({niveis:longe,risco:50,valorPonto:1,lote:0.01});
 assert.strictEqual(a.stop,97);assert.match(a.criterioStop,/mais de 3 ATR/);assert.strictEqual(a.unidades,16.66);
 const emCima={valido:true,preco:100,atr:2,suporte:{nivel:100.3,testes:2},resistencia:null};
 const b=EV.planoPosicao({niveis:emCima,risco:50,valorPonto:1,lote:1});
 assert.ok(100-b.stop>=1-1e-9,'stop a pelo menos 0,5 ATR');
 assert.strictEqual(EV.planoPosicao({niveis:{valido:false}}).valido,false);
});

test('ficha reconhece os futuros, usa referência rotulada e Profit só no 15 min',()=>{
 const s=R('src/shared/ficha-ativo.js');
 for(const k of ['WIN','IND','WDO','DOL','USTEC','XAUUSD'])assert.match(s,new RegExp(k+':\\{nome:'));
 assert.match(s,/WIN:\{nome:'Mini Índice \(B3\)',ativo:'WINFUT',ponto:0\.2/);
 assert.match(s,/WDO:\{nome:'Mini Dólar \(B3\)',ativo:'WDOFUT',ponto:10/);
 assert.match(s,/if\(F\.profit&&x\.tf==='15m'\)src=await profitCandles/);
 assert.match(s,/Referência, não é o contrato/);
 assert.match(s,/REFERÊNCIA'/);
 assert.match(s,/const fk=futDe\(tk\);if\(fk\)return montarFut/);
 /* sem polling: a ficha só busca candles ao abrir ou trocar o tempo gráfico */
 assert.doesNotMatch(s.slice(s.indexOf('/* ---------- v1267'),s.indexOf('function noticias(')),/setInterval/);
 /* sub-abas internas com div role=tablist (CLAUDE.md §10.4) */
 assert.match(s,/<div class="fa-seg" role="tablist"/);
});

test('ficha das ações ganha posição pelo risco com os mesmos níveis do técnico',()=>{
 const s=R('src/shared/ficha-ativo.js');
 assert.match(s,/sec\('pos','Posição pelo risco'/);
 assert.match(s,/posNiveis=x\?\.niveis\|\|null;posRender\(\)/);
 assert.match(s,/niveis:EV\.resumoNiveis\?\.\(loc,tk\)/);
});
