'use strict';
/* v1272 — Reação medida a eventos: candle de 1 h do evento × mesma hora em dias sem evento. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const EV=require('../src/analysis/evidencias-engine.js');

function serie(dias,eventos){
 /* 8 candles de 1 h por dia (13:00–20:00 UTC); amplitude normal 1; no dia/hora do evento, 3. */
 const L=[],ini=Date.parse('2026-06-01T00:00:00Z')/1000;
 for(let d=0;d<dias;d++){const dow=new Date((ini+d*86400)*1000).getUTCDay();if(dow===0||dow===6)continue;
  for(let h=13;h<=20;h++){const t=ini+d*86400+h*3600,ev=eventos.has(t);const o=100,c=ev?(d%2?101.5:98.5):100.2;L.push([t,o,Math.max(o,c)+(ev?1.5:0.5),Math.min(o,c)-(ev?1.5:0.5),c])}}
 return L;
}
test('amplitude do evento ~3× a normal; base só com dias anteriores sem evento',()=>{
 const ini=Date.parse('2026-06-01T00:00:00Z')/1000;
 const evDias=[33,61,91,121].map(d=>{let x=d;while([0,6].includes(new Date((ini+x*86400)*1000).getUTCDay()))x++;return x});
 const ts=new Set(evDias.map(d=>ini+d*86400+13*3600));
 const L=serie(150,ts);
 const oc=[...ts].map(t=>new Date((t+30*60)*1000).toISOString());   /* evento às 13:30 UTC, dentro do candle das 13:00 */
 const r=EV.reacaoEvento({candles:L,ocorrencias:oc});
 assert.strictEqual(r.valido,true);assert.strictEqual(r.n,4);
 assert.ok(r.razaoMed>2.5&&r.razaoMed<4,'razão '+r.razaoMed);
 assert.strictEqual(r.amostraPequena,true);
 assert.ok(r.eventos.every(e=>e.dentro&&e.baseN>=5));
});
test('sem divulgações ou sem candles: inválido com motivo, nunca inventa número',()=>{
 assert.strictEqual(EV.reacaoEvento({candles:[],ocorrencias:['2026-06-10T13:30:00Z']}).valido,false);
 const L=serie(60,new Set());
 const r=EV.reacaoEvento({candles:L,ocorrencias:[]});assert.strictEqual(r.valido,false);assert.match(r.motivo,/Nenhuma divulgação/);
});
test('Worker oferece 1 ano de candles de 1 h para o estudo',async()=>{
 /* v1501: o extras.mjs antigo (com o horário da divulgação) foi removido: o Worker publicado não o carregava.
    Ficou a parte das velas de 1 h, que o Worker publicado usa. */
 const c=await import('../cloudflare/diario-noticias/candles.mjs');
 assert.deepStrictEqual(c.GRAFICO['60m1a'],{intervalo:'60m',range:'1y',max:9000,ttl:3600});
});
test('ficha mostra a reação com n e aviso de amostra pequena; chave igual à do Worker',async()=>{
 const f=fs.readFileSync('src/shared/ficha-ativo.js','utf8');
 assert.match(f,/n='\+r\.n\+' divulgações'\+\(r\.amostraPequena\?', amostra pequena: não é probabilidade':''\)/);
 assert.match(f,/pintaReacoes\(tk,body,sig\)/);assert.match(f,/pintaReacoes\(key,body,sig\)/);
 const a=fs.readFileSync('src/shared/agenda-ativos.js','utf8');
 const fn=new Function('return '+/function chaveEvento\(t\) \{[^\n]+\}/.exec(a)[0])();
 /* v1501: compara com a chave do Worker publicado (producao-snapshot-v894), não mais com o extras.mjs removido. */
 const w=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 const corpo=/function (\w+)\(e\)\{return String\(e\|\|""\)\.toLowerCase\(\)\.replace\(\/\\\(\.\*\?\\\)\/g,""\)[^\n]*?\.slice\(0,80\)\}/.exec(w);
 assert.ok(corpo,'chave dos eventos no Worker publicado');
 const chaveWorker=new Function('return '+corpo[0])();
 for(const [t,k] of [['EUA: Payroll (empregos fora do agro) (Nov. 2026)','eua payroll'],['Brasil: IPCA mensal','brasil ipca mensal'],['EUA: Núcleo da inflação (CPI) anual','eua núcleo da inflação anual'],['EUA: CPI (Dez. 2026)','eua cpi']]){assert.strictEqual(fn(t),k);assert.strictEqual(chaveWorker(t),k);}
});
