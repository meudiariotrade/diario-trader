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
 assert.match(fs.readFileSync('src/domains/layers/03-apresentacao.js','utf8'),/DiarioOrcamentoRisco\?\.cartao\?\./);
 assert.match(m,/R\.hoje = novo/);
 assert.match(m,/data-or1276="sem"/);
 assert.match(fs.readFileSync('src/index.html','utf8'),/src\/shared\/orcamento-risco-v1276\.js/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"src\/shared\/orcamento-risco-v1276\.js"/);
});
