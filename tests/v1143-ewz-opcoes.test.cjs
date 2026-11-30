'use strict';
// v1143 — Grade ao vivo vai para Research › Opções, Fluxo EWZ para o Mercado, feed Cboe público (15 min) e alertas de atividade incomum.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('src/navigation/ewz-alertas-v1143.js','utf8');
const w={},doc={};
new Function('window','document',src)(w,doc);
const A=w.DiarioEwzAlertas;
const base={spot:30,gerado:'2026-11-30T15:00:00Z',atraso_min:15,ny:{dia:'2026-11-30'},volC:20000,volP:10000,pcVol:0.5,pcOi:0.55};

test('volume acima do OI com prêmio mínimo vira sinal',()=>{
 const s=A.avalia({...base,top:[{s:'EWZ1',t:'C',k:32,venc:'2026-12-19',vol:5000,oi:800,premio:400000,lado:'C'}]});
 assert.equal(s.length,1);assert.equal(s[0].tipo,'Volume acima do OI');assert.match(s[0].txt,/CALL 32,00 \(19\/12\).*6,25×.*provável compra/);
});
test('limites: abaixo de 2× OI, de 500 contratos ou de US$ 250 mil não alerta',()=>{
 for(const x of [{vol:1500,oi:800,premio:900000},{vol:400,oi:10,premio:900000},{vol:5000,oi:800,premio:200000}])
  assert.equal(A.avalia({...base,top:[{s:'X',t:'P',k:28,venc:'2026-12-19',lado:'V',...x}]}).length,0);
});
test('bloco de prêmio ≥ US$ 1 mi e sem duplicar a mesma série',()=>{
 const x={s:'EWZ2',t:'P',k:28,venc:'2026-12-19',vol:3000,oi:20000,premio:1.6e6,lado:'V'};
 const s=A.avalia({...base,top:[x],boletas:[x]});
 assert.equal(s.length,1);assert.equal(s[0].tipo,'Bloco de prêmio');assert.match(s[0].txt,/US\$ 1,6 mi/);
});
test('virada put/call do dia contra o OI',()=>{
 const s=A.avalia({...base,pcVol:1.2,pcOi:0.6});
 assert.equal(s[0].tipo,'Virada put/call');assert.match(s[0].txt,/2,00×.*defensivo/);
 assert.equal(A.avalia({...base,pcVol:1.2,pcOi:0.6,volC:1000,volP:1000}).length,0,'amostra mínima de 5.000 contratos');
});
test('sem feed não inventa sinais e o cartão mostra o atraso da Cboe',()=>{
 assert.deepEqual(A.avalia({status:'sem_feed_opcoes',spot:30}),[]);
 assert.equal(A.cartao({status:'sem_feed_opcoes',spot:30}),'');
 assert.match(A.cartao({...base}),/atrasado 15 min · Cboe/);
});
test('módulo não consulta rede nem Supabase e não cria timers',()=>{
 assert.doesNotMatch(src,/fetch\(|supabase\.co|rest\/v1|setInterval/);assert.equal((src.match(/setTimeout\(/g)||[]).length,1,'só o reposicionamento único após o render');
});
test('Worker usa a Cboe pública quando não há feed configurado',()=>{
 const b=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(b,/new URL\(t\.EWZ_OPTIONS_URL\|\|"https:\/\/cdn\.cboe\.com\/api\/global\/delayed_quotes\/options\/EWZ\.json"\)/);
 assert.doesNotMatch(b,/if\(!t\.EWZ_OPTIONS_URL\)/);
 assert.doesNotMatch(b,/if\(!e\.EWZ_OPTIONS_URL\|\|/);
 assert.match(b,/atraso_min:e\.EWZ_OPTIONS_URL\?null:15/);
 assert.match(b,/s=await e\(o,cb\?\{headers:n,signal:AbortSignal\.timeout\(2e4\)\}:\{redirect:"manual",/,'a Cboe responde com 307: segue o redirecionamento só dentro da Cboe');
});
test('navegação: grade em Research › Opções e Fluxo EWZ no Mercado',()=>{
 const an=fs.readFileSync('src/analysis/analises.js','utf8'),core=fs.readFileSync('src/domains/core/18-carteira-e-exportacoes.js','utf8'),ap=fs.readFileSync('src/domains/layers/03-apresentacao.js','utf8');
 assert.match(an,/bt\('opcoes','Opções'/);assert.match(an,/irPara\('opgrade'\)/);
 assert.match(core,/MOD_SUB\.op=MOD_SUB\.op\.filter\(\(\[k\]\)=>k!=='grade'&&k!=='fl'\)/);
 assert.match(core,/\['mercado:fl','Fluxo EWZ'\]/);
 assert.match(ap,/opgrade: "analises"/);
});
