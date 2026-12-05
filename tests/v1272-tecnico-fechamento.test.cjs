'use strict';
/* v1272 — técnico: candle diário de B3/EUA entra no fechamento do pregão, não 24 h depois da abertura. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const s=fs.readFileSync('cloudflare/diario-screeners/index.mjs','utf8');
test('regra de fechamento: 21:30 UTC para 1d de B3/EUA; cripto e intradiário mantêm a duração do candle',()=>{
 assert.match(s,/const fechouDia=x=>Math\.floor\(x\[0\]\/86400\)\*86400\+21\.5\*3600<=nowSeconds;/);
 assert.match(s,/items=items\.filter\(x=>tf==='1d'&&market!=='CRYPTO'\?fechouDia\(x\):x\[0\]\+barSeconds<=nowSeconds\);/);
});
test('o pregão de hoje entra à noite e nunca durante o pregão',()=>{
 const fechou=(bar,agora)=>Math.floor(bar/86400)*86400+21.5*3600<=agora;
 const t=x=>Date.parse(x)/1000;
 assert.ok(fechou(t('2026-12-04T13:00Z'),t('2026-12-05T00:05Z')),'B3 04/12 às 21:05 BRT');
 assert.ok(!fechou(t('2026-12-04T13:00Z'),t('2026-12-04T18:00Z')),'durante o pregão');
 assert.ok(fechou(t('2026-12-04T14:30Z'),t('2026-12-04T21:30Z')),'NY no fechamento');
});
