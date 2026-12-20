'use strict';
// v1111 — Duelo aceita ativos fora da base de fundamentos e o Worker de produção reconhece B3SA3.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('v1111: Duelo usa histórico real quando o ativo não está na base do Screener',()=>{
 const p=fs.readFileSync('src/analysis/analises-plus.js','utf8');
 assert.match(p,/function avaliarTecnico\(tk\)/);assert.match(p,/v1\/tecnico-candles\?market=/);
 assert.match(p,/veredito:'Sem dados'/,'Graham não é inventado');assert.doesNotMatch(p,/setInterval/);
 const a=fs.readFileSync('src/analysis/analises.js','utf8');
 assert.match(a,/data-an-duelo-form="1"/);assert.match(a,/data-an-duelo-troca="1"/);assert.match(a,/diario:duelo-pronto/);
 assert.match(fs.readFileSync('analises.css','utf8'),/\.an-duelo-form input\{[^}]*font-size:16px/);
});
test('v1111: pacote de produção do Worker aceita B3SA3',()=>{
 // v1648: o pacote de produção usa o mapa único de candles.mjs (antes havia uma cópia minificada antiga)
 const s=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(s,/import \{mapa as mapaV1648\} from '\.\/candles\.mjs'/);
 const c=fs.readFileSync('cloudflare/diario-noticias/candles.mjs','utf8');
 assert.ok(/\[A-Z\]\[A-Z0-9\]\{2\}\[A-Z\]\\d\{1,2\}F\?\$/.test(c),'regra de ticker B3 com dígito no meio (B3SA3) continua no mapa');
});
