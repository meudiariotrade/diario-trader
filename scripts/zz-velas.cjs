const fs=require('fs'),R=require('./mesas-tecnicas.cjs'),L=require('../src/shared/leitura-tecnica-v1845.js'),B=require('../cloudflare/diario-screeners/prova/base.json');
(async()=>{const T=Object.keys(B.ativos),u=[...new Set([...T,...R.universo('BR',100)])];const d=await R.baixar(u,'BR','2y','1d',{});
const comp=(c)=>c.slice(-520).map(b=>[Math.round(b.t/1000),+b.o.toFixed(2),+b.h.toFixed(2),+b.l.toFixed(2),+b.c.toFixed(2),b.v]);
const out={fonte:'Yahoo Finance, candles diários da B3',ativos:{}};for(const t of T)if(d[t])out.ativos[t]=comp(d[t]);
fs.writeFileSync('cloudflare/diario-screeners/prova/velas.json',JSON.stringify(out));
const n={};for(const t of u){if(!d[t]){console.log('SEM',t);continue}const l=L.ler(t,comp(d[t]));const k=l?l.lado+'|'+(l.pivo?l.pivo.lado+' '+l.pivo.estado+' '+l.pivo.obv.estado+' '+l.pivo.obv.forma_pivo_junto:'sem pivo'):'null';n[k]=(n[k]||0)+1;if(T.includes(t))console.log('## '+t+' '+d[t].length+'\n'+L.texto(l))}console.log(JSON.stringify(n,null,1))})();
