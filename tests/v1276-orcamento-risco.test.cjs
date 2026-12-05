'use strict';
/* v1276 — Orçamento de risco em camadas: dia, semana e mês com corte de mão após drawdown. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const EV=require('../src/analysis/evidencias-engine.js');

test('cores das barras seguem verde ≤ 50, âmbar 51–80, vermelho > 80',()=>{
 const r=EV.orcamentoRisco({plDia:-250,plSem:-600,plMes:-900,limDia:500,limSem:1000,limMes:1000});
 assert.deepStrictEqual(r.camadas.map(k=>k.cor),['verde','ambar','vermelho']);
 assert.strictEqual(r.fator,0.5,'mês acima de 50% corta a mão pela metade');
 assert.strictEqual(r.disponivel,100);
});

test('semana ou mês estourado manda parar; lucro não consome orçamento',()=>{
 assert.strictEqual(EV.orcamentoRisco({plSem:-1000,limSem:1000,limMes:5000}).fator,0);
 assert.match(EV.orcamentoRisco({plSem:-1000,limSem:1000}).motivo,/semana/);
 assert.match(EV.orcamentoRisco({plMes:-5000,plSem:-1000,limSem:1000,limMes:5000}).motivo,/mês/);
 const ok=EV.orcamentoRisco({plDia:300,plSem:800,plMes:2000,limDia:500,limSem:1000,limMes:3000});
 assert.strictEqual(ok.fator,1);assert.strictEqual(ok.camadas[2].consumoPct,0);
});

test('sem limites definidos não inventa números',()=>{
 const r=EV.orcamentoRisco({plDia:-100});
 assert.ok(r.camadas.every(k=>k.lim===null&&k.consumoPct===null));
 assert.strictEqual(r.disponivel,null);assert.strictEqual(r.fator,1);
});

test('tela: acopla ao Meu dia e ao risco disponível, sem timers nem Supabase',()=>{
 const m=fs.readFileSync('src/shared/orcamento-risco-v1276.js','utf8');
 assert.doesNotMatch(m,/setInterval|setTimeout|requestAnimationFrame|supabase\.co|\.from\(/i);
 assert.match(m,/data-or1276-corr/);assert.match(m,/AbortController/);
 assert.match(fs.readFileSync('src/domains/layers/03-apresentacao.js','utf8'),/DiarioOrcamentoRisco\?\.cartao\?\./);
 assert.match(m,/R\.hoje = novo/);
 assert.match(m,/data-or1276="sem"/);
 assert.match(fs.readFileSync('src/index.html','utf8'),/src\/shared\/orcamento-risco-v1276\.js/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"src\/shared\/orcamento-risco-v1276\.js"/);
});

test('correlação: série igual dá 1, invertida dá −1; amostra pequena não mede',()=>{
 const mk=f=>{let p=100;return Array.from({length:70},(_,i)=>{p*=Math.exp(f(i));return [1.7e9+i*86400,0,0,0,p]})};
 const r=i=>Math.sin(i*1.7)*0.01;
 assert.strictEqual(+EV.correlacaoRetornos(mk(r),mk(r)).rho.toFixed(6),1);
 assert.strictEqual(+EV.correlacaoRetornos(mk(r),mk(i=>-r(i))).rho.toFixed(6),-1);
 assert.strictEqual(EV.correlacaoRetornos(mk(r).slice(0,10),mk(r).slice(0,10)).rho,null);
});

test('exposição: compra WIN + venda WDO com correlação negativa soma risco; mesmo lado protege',()=>{
 const c=()=>({rho:-0.6,n:60});
 const mesmo=EV.exposicaoCorrelacionada([{ativo:'WIN',risco:500,lado:1},{ativo:'WDO',risco:500,lado:1}],c);
 const oposto=EV.exposicaoCorrelacionada([{ativo:'WIN',risco:500,lado:1},{ativo:'WDO',risco:500,lado:-1}],c);
 assert.ok(mesmo.efetiva<oposto.efetiva);
 assert.strictEqual(oposto.somam.length,1);assert.strictEqual(mesmo.somam.length,0);
 const sem=EV.exposicaoCorrelacionada([{ativo:'USTEC',risco:300,lado:1},{ativo:'XAUUSD',risco:400,lado:1}],()=>null);
 assert.strictEqual(sem.efetiva,700,'sem medida: pior caso, riscos somados');assert.strictEqual(sem.semMedida,1);
});
