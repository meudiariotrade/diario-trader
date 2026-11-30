'use strict';
// v1143 — Grade ao vivo vai para Research › Opções, Fluxo EWZ para o Mercado, feed Cboe público (15 min) e alertas de atividade incomum.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('src/navigation/ewz-alertas-v1143.js','utf8');
const w={},doc={};
new Function('window','document',src)(w,doc);
const A=w.DiarioEwzAlertas;
const base={fonte:'Cboe · atrasado 15 min e Yahoo',spot:30,gerado:'2026-11-30T15:00:00Z',atraso_min:15,ny:{dia:'2026-11-30'},volC:20000,volP:10000,pcVol:0.5,pcOi:0.55};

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
 assert.match(b,/atraso_min:e\.TRADIER_TOKEN\?\(\/api\\\.tradier\/\.test\(e\.TRADIER_BASE\|\|""\)\?null:15\):e\.EWZ_OPTIONS_URL\?null:15/);
 assert.match(b,/s=await e\(o,cb\?\{headers:n,signal:AbortSignal\.timeout\(2e4\)\}:\{redirect:"manual",/,'a Cboe responde com 307: segue o redirecionamento só dentro da Cboe');
});
test('navegação: grade em Research › Opções e Fluxo EWZ no Mercado',()=>{
 const an=fs.readFileSync('src/analysis/analises.js','utf8'),core=fs.readFileSync('src/domains/core/18-carteira-e-exportacoes.js','utf8'),ap=fs.readFileSync('src/domains/layers/03-apresentacao.js','utf8');
 assert.match(an,/bt\('opcoes','Opções'/);assert.match(an,/irPara\('opgrade'\)/);
 assert.match(core,/MOD_SUB\.op=MOD_SUB\.op\.filter\(\(\[k\]\)=>k!=='grade'&&k!=='fl'\)/);
 assert.match(core,/\['mercado:fl','Fluxo EWZ'\]/);
 assert.match(ap,/opgrade: "analises"/);
});
test('v1144: Fluxo EWZ é subaba do Mercado ao lado de Long & Short, com rótulo curto no celular',()=>{
 const l=fs.readFileSync('src/domains/layers/02-carteira-e-terminal.js','utf8'),css=fs.readFileSync('src/app-theme.css','utf8');
 assert.match(l,/\["ls", "Long & Short"\],\n\s*\["fl", "Fluxo EWZ"\]/);
 assert.match(l,/fl: ' data-curto="EWZ" aria-label="Fluxo EWZ"'/);
 assert.match(css,/nav\.m403-primary-tabs\.m403-primary-tabs\{display:grid!important;grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
});
test('v1144: erro no /v1/ewz não vira laço de "Carregando" (espera 55 s ou o botão)',()=>{
 const c=fs.readFileSync('src/domains/core/10-fiscal-e-simulacoes.js','utf8');
 assert.match(c,/if \(FLW\.busy \|\| \(!e && Date\.now\(\) - FLW\.ts < 55e3 && \(FLW\.d \|\| FLW\.err\)\)\) return;/);
 assert.match(c,/Fluxo de opções indisponível agora[\s\S]{0,200}data-flw-rf="1"[^>]*>Tentar de novo/);
});
test('v1145: Tradier vira a fonte quando há TRADIER_TOKEN e converte para o formato do motor',async()=>{
 const b=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 const i=b.indexOf('async function tradierEwzV1145('),j=b.indexOf('async function Lo(e,t){');
 assert.ok(i>0&&j>i);assert.match(b.slice(j,j+80),/if\(t\.TRADIER_TOKEN\)return tradierEwzV1145\(e,t\)/);
 const fn=new Function(b.slice(i,j)+';return tradierEwzV1145;')();
 const venc=new Date(Date.now()+20*864e5).toISOString().slice(0,10),yy=venc.slice(2,4)+venc.slice(5,7)+venc.slice(8,10),chamadas=[];
 const fake=async(url,opt)=>{chamadas.push([url,opt.headers.Authorization]);const r=o=>({ok:true,status:200,json:async()=>o});
  if(url.includes('/expirations'))return r({expirations:{date:[venc,'2000-01-01']}});
  if(url.includes('/quotes'))return r({quotes:{quote:{symbol:'EWZ',last:30.5}}});
  return r({options:{option:[{symbol:'EWZ'+yy+'C00032000',last:0.5,volume:1200,bid:0.48,ask:0.52,open_interest:300,greeks:{delta:0.3,gamma:0.1,mid_iv:0.31}},{symbol:'EWZ'+yy+'P00029000',last:0.7,volume:10,bid:0.6,ask:0.8,open_interest:5000,greeks:{delta:-0.3,gamma:0.09,smv_vol:0.33}}]}});};
 const out=await fn(fake,{TRADIER_TOKEN:'tok'});
 assert.equal(out.spot,30.5);assert.equal(out.ops.length,2);
 assert.deepEqual(out.ops[0],{option:'EWZ'+yy+'C00032000',last_trade_price:0.5,volume:1200,bid:0.48,ask:0.52,open_interest:300,iv:0.31,delta:0.3,gamma:0.1});
 assert.equal(out.ops[1].iv,0.33);
 assert.ok(chamadas.every(([u,a])=>u.startsWith('https://sandbox.tradier.com/v1/')&&a==='Bearer tok'));
 assert.ok(!chamadas.some(([u])=>u.includes('2000-01-01')),'ignora vencimento passado');
 await assert.rejects(fn(fake,{TRADIER_TOKEN:'tok',TRADIER_BASE:'https://evil.example/v1'}),/inválido/);
 await assert.rejects(fn(async()=>({ok:false,status:401}),{TRADIER_TOKEN:'x'}),/401/);
 assert.doesNotMatch(b,/TRADIER_TOKEN\s*[:=]\s*["'][A-Za-z0-9]{8,}/,'nenhuma chave no repositório');
});
test('v1145: cartão mostra o provedor certo',()=>{
 assert.match(A.cartao({...base,fonte:'Tradier · atrasado 15 min e Yahoo'}),/atrasado 15 min · Tradier/);
});
test('v1146: Actions grava a cadeia da Cboe no KV e o Worker lê dali',async()=>{
 const {enxuga,KEY}=require('../scripts/ewz-cboe-kv-push.cjs');
 const snap=enxuga({timestamp:'2026-11-30 15:00:00',data:{current_price:30.1,options:[{option:'EWZ261219C00032000',last_trade_price:'0.5',volume:10,bid:.4,ask:.6,open_interest:100,iv:.3,delta:.3,gamma:.1,theta:-.01,extra:'x'},{option:'XYZ',iv:1}]}},Date.parse('2026-11-30T15:00:00Z'));
 assert.equal(KEY,'diario:ewz:cboe:v1');assert.equal(snap.data.options.length,1);assert.equal(snap.data.options[0].last_trade_price,0.5);
 assert.equal(snap.data.options[0].theta,undefined,'só os campos usados');assert.equal(snap.coletado_em,'2026-11-30T15:00:00.000Z');
 assert.throws(()=>enxuga({data:{options:[{option:'EWZ261219C00032000',iv:0}]}}),/sem gregas/);
 const src=fs.readFileSync('scripts/ewz-cboe-kv-push.cjs','utf8');
 assert.doesNotMatch(src,/Referer|Origin|supabase\.co/i,'sem disfarce de navegador e sem Supabase');
 const wf=fs.readFileSync('.github/workflows/ewz-cboe-kv.yml','utf8');
 assert.doesNotMatch(wf,/^\s*schedule:/m,'agendamento desligado: a Cboe responde 403 também ao Actions');assert.match(wf,/workflow_dispatch/);assert.match(wf,/secrets\.CLOUDFLARE_API_TOKEN/);
 const b=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(b,/t\.NEWS_CACHE\.get\("diario:ewz:cboe:v1","json"\)/);assert.match(b,/coletado_em:s\.coletado\|\|null/);
});
test('v1147: função ewz-cboe do Supabase protegida e chamada só pelo cron do Worker',()=>{
 const f=fs.readFileSync('supabase/functions/ewz-cboe/index.ts','utf8'),b=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(f,/segredoIgual\(auth\.replace\(\/\^Bearer\\s\+\/i, ''\), SVC\) \|\| segredoIgual\(req\.headers\.get\('x-cron-secret'\), CRON\)/);
 assert.doesNotMatch(f,/rest\/v1|\.from\(|\.rpc\(|console\./,'sem banco e sem logs');
 assert.match(f,/'Content-Encoding': 'gzip'/);
 assert.match(b,/t\.NEWS_CACHE&&o\.waitUntil\(ewzSupabaseColetaV1147\(t,new Date\(e\.scheduledTime\)\)/);
 assert.match(b,/if\(pregao\?passou<14\*6e4:passou<6\*36e5\)return null;/,'no máximo a cada 14 min no pregão e 6 h fora');
 const rota=b.slice(b.indexOf('if(o==="/v1/ewz"){'),b.indexOf('if(!["/v1/noticias"'));
 assert.doesNotMatch(rota,/ewzSupabaseColetaV1147|functions\/v1\/ewz-cboe/,'requisição de usuário nunca chama o Supabase');
 assert.match(rota,/catch\(u\)\{return semFeed\(/,'falha volta ao painel básico, não a erro');
});
