'use strict';
/* v1270 — Operação registrada com o contexto da ficha + revisão com × sem confirmação. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const vm=require('vm');
const R=f=>fs.readFileSync(f,'utf8');

function ondeGanho(){const w={};vm.runInNewContext(R('src/journal/onde-ganho-v1054.js'),{window:w});return w.DiarioOndeGanho}

test('revisão separa com confirmação a favor × sem, com aviso de amostra pequena',()=>{
 const OG=ondeGanho();
 const regs=[{v:100,r:1,cm:'a favor'},{v:-50,r:-0.5,cm:'a favor'},{v:-40,r:-0.4,cm:'sem'},{v:30,r:0.3},{v:20,r:0.2,cm:'sem'}].map(x=>({d:'2026-12-04',setup:'S',at:'WIN',...x}));
 const c=OG.confirmacao(regs);
 assert.strictEqual(c.com.n,2);assert.strictEqual(c.com.v,50);assert.strictEqual(c.sem.n,2);assert.strictEqual(c.sem.v,-20);
 const h=OG.html(regs);
 assert.match(h,/Confirmação entre mercados na entrada/);assert.match(h,/Amostra pequena \(2 × 2 trades\)/);
 assert.match(h,/Trades sem contexto ficam de fora/);
});

test('registro do desempenho marca "a favor" pelo lado da operação',()=>{
 const s=R('src/domains/core/11-desempenho-e-carteira.js');
 assert.match(s,/cm: t\.ctxMercado && t\.ctxMercado\.sinal \? \(\(t\.side === "V" \? t\.ctxMercado\.sinal === "resistencia_confirmada" : t\.ctxMercado\.sinal === "suporte_confirmado"\) \? "a favor" : "sem"\) : null/);
});

test('captura: só operação nova com data de hoje (sem olhar o futuro), contexto pequeno',()=>{
 const s=R('src/shared/ficha-ativo.js');
 assert.match(s,/if\(isNew&&T&&!T\.ctxMercado&&String\(T\.dtx\|\|T\.dt\|\|''\)\.slice\(0,10\)===hojeBR\(\)\)/);
 assert.match(s,/\{v:1270,em:new Date\(c\.em\)\.toISOString\(\),sinal:c\.sinal,par:c\.par,tf:'1d'\}/);
 assert.match(s,/WF\.captureTrade\.__v1270/);
 /* o gancho original continua sendo chamado primeiro */
 assert.match(s,/const r=orig\.apply\(this,arguments\);/);
});
