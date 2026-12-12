'use strict';
/* v1277 — Mesa cripto: Worker normaliza as corretoras (sem derrubar tudo quando uma falha), contas no motor central. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const EV=require('../src/analysis/evidencias-engine.js');
const mod=()=>import('../cloudflare/diario-noticias/cripto-v1277.mjs');
const agora=Date.parse('2026-12-03T15:00:00Z'),h0=agora-48*3600e3;
const horas=n=>Array.from({length:n},(_,i)=>h0+i*3600e3);

function fixtures(url){
 if(/fapi\.binance\.com|api\.binance\.com/.test(url))return {status:451,body:{msg:'restricted location'}};
 if(/bybit\.com\/v5\/market\/kline/.test(url))return {body:{result:{list:horas(49).reverse().map((t,i)=>[String(t),'0','0','0',String(100000-i*10)])}}};
 if(/bybit\.com\/v5\/market\/open-interest/.test(url))return {body:{result:{list:horas(49).reverse().map((t,i)=>({timestamp:String(t),openInterest:String(50000-i*20)}))}}};
 if(/bybit\.com\/v5\/market\/funding/.test(url))return {body:{result:{list:Array.from({length:150},(_,i)=>({fundingRateTimestamp:String(agora-i*8*3600e3),fundingRate:String(0.0001*(i%4))}))}}};
 if(/bybit\.com\/v5\/market\/tickers/.test(url))return {body:{result:{list:[{fundingRate:'0.0004'}]}}};
 if(/bybit\.com\/v5\/market\/account-ratio/.test(url))return {body:{result:{list:[{timestamp:String(agora),buyRatio:'0.6',sellRatio:'0.4'}]}}};
 if(/okx\.com.*open-interest-volume/.test(url))return {body:{data:horas(49).reverse().map((t,i)=>[String(t),String(3e9-i*1e6),'1'])}};
 if(/okx\.com.*liquidation-orders/.test(url))return {body:{data:[{details:[{side:'sell',posSide:'long',sz:'100',bkPx:'99000',ts:String(agora-6e5)},{side:'buy',posSide:'short',sz:'10',bkPx:'101000',ts:String(agora-3e5)}]}]}};
 if(/exchange\.coinbase\.com.*ticker/.test(url))return {body:{price:'100100'}};
 if(/exchange\.coinbase\.com.*book/.test(url))return {body:{bids:[['99990','1'],['99000','2'],['97900','5']],asks:[['100010','1'],['100900','2'],['102100','5']]}};
 if(/llama\.fi/.test(url))return {body:Array.from({length:130},(_,i)=>({date:String(Math.floor(agora/1000)-(129-i)*86400),totalCirculatingUSD:{peggedUSD:2e11+i*1e8}}))};
 if(/yahoo\.com/.test(url))return {body:{chart:{result:[{meta:{regularMarketPrice:101000}}]}}};
 return {status:503,body:{}};
}
async function rodar(){
 const {criptoMesa}=await mod();const orig=globalThis.fetch;
 globalThis.fetch=async(url)=>{const f=fixtures(String(url));return new Response(JSON.stringify(f.body),{status:f.status||200})};
 try{return await criptoMesa('BTC',agora)}finally{globalThis.fetch=orig}
}

test('Worker: Binance bloqueada não derruba as outras; cada bloco diz a corretora',async()=>{
 const r=await rodar();assert.strictEqual(r.status,200);const j=r.body;
 assert.ok(j.fontes.some(f=>f.id.startsWith('binance')&&!f.ok&&/451/.test(f.erro)));
 assert.strictEqual(j.preco.ex,'Bybit','preço cai para a Bybit');
 assert.deepStrictEqual(j.oi.map(x=>x.ex),['Bybit','OKX']);
 assert.ok(j.oi[0].h1[0][1]>1e9,'OI da Bybit convertido de moedas para US$');
 assert.strictEqual(j.funding[0].ex,'Bybit');assert.strictEqual(j.funding[0].atual,0.0004);
 assert.strictEqual(j.liq.ex,'OKX');assert.strictEqual(Math.round(j.liq.longUsd),99000,'100 contratos × 0,01 BTC × 99 000');
 assert.strictEqual(j.premio,null,'sem Binance spot não inventa prêmio');
 assert.strictEqual(j.basis.spotFonte,'Coinbase');assert.ok(j.basis.dias>0);
 assert.strictEqual(j.prof[0].ex,'Coinbase');assert.ok(j.prof[0].completo);
 assert.strictEqual(j.stable.length,120);
});

test('vencimento CME é sexta-feira; livro soma ±1% e ±2%',async()=>{
 const {vencimentoCme,somaLivro}=await mod();
 const v=new Date(vencimentoCme(agora));assert.strictEqual(v.getUTCDay(),5);assert.ok(v>agora);
 const l=somaLivro([['99','1'],['98.5','1'],['97.5','1']],[['101','1'],['101.5','1'],['102.5','1']]);
 assert.strictEqual(l.mid,100);assert.strictEqual(l.bid1,99);assert.strictEqual(l.bid2,99+98.5);
});

test('motor: quadrante, funding ponderado com percentil e zonas marcadas como estimativa',()=>{
 const t0=1.76e9,P=Array.from({length:25},(_,i)=>[t0+i*3600,100000*(1-i*0.002)]);
 const O=[{ex:'OKX',h1:P.map(([t],i)=>[t,3e9*(1+i*0.004)])}];
 assert.strictEqual(EV.quadranteOI(P,O,4).rotulo,'queda com vendas novas');
 assert.strictEqual(EV.quadranteOI(P,[{ex:'OKX',h1:P.map(([t])=>[t,3e9])}],4).rotulo,'sem direção clara');
 const f=EV.fundingCripto([{ex:'A',atual:0.001,hist:Array.from({length:100},(_,i)=>[i,i*0.00001])},{ex:'B',atual:0,hist:[]}],{A:3,B:1});
 assert.strictEqual(f.corretoras[0].pct,100);assert.strictEqual(f.corretoras[1].pct,null,'sem histórico não tem percentil');
 assert.strictEqual(+f.ponderado.toFixed(6),0.00075);
 const z=EV.zonasLiquidacao(P,O);assert.strictEqual(z.estimativa,true);
 assert.ok(z.abaixo.every(x=>x.px<z.preco)&&z.acima.every(x=>x.px>z.preco));
 assert.strictEqual(EV.percentilDe([1,2,3,4],2),50);
});

test('tela e rota: cache de 5 min, sem timers nem Supabase, cancela ao sair da aba, sub-aba em div role=tablist',()=>{
 const m=fs.readFileSync('src/shared/cripto-mesa-v1277.js','utf8');
 assert.doesNotMatch(m,/setInterval|setTimeout|requestAnimationFrame|supabase\.co|\.from\(/i);
 assert.match(m,/ctrl\.abort\(\)/);assert.match(m,/role="tablist"/);assert.doesNotMatch(m,/<nav/);
 assert.match(m,/ESTIMATIVA/);
 const idx=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(idx,/pathname==='\/v1\/cripto'\)return criptoRotaV1277\(/);assert.match(idx,/import \{criptoRotaV1277\} from '\.\/cripto-v1277\.mjs';/);
 assert.match(fs.readFileSync('src/index.html','utf8'),/src\/shared\/cripto-mesa-v1277\.js/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"src\/shared\/cripto-mesa-v1277\.js"/);
});

/* v1278: Binance, Bybit e Deribit bloqueadas (como na borda dos EUA) — Bitget e Hyperliquid seguram a mesa; OKX em fila. */
test('v1278: reservas Bitget/Hyperliquid/Kraken e OKX um pedido por vez',async()=>{
 const {criptoMesa}=await mod();const orig=globalThis.fetch;let okxAbertos=0,okxMax=0,ok429=0;
 globalThis.fetch=async(url,o={})=>{const u=String(url);let f;
  if(/binance|bybit|deribit/.test(u))f={status:/binance/.test(u)?451:403,body:{}};
  else if(/okx\.com/.test(u)){okxAbertos++;okxMax=Math.max(okxMax,okxAbertos);await new Promise(r=>setImmediate(r));okxAbertos--;
   if(/funding-rate\?/.test(u)&&ok429++===0)f={status:429,body:{}};else f=/funding-rate\?/.test(u)?{body:{data:[{fundingRate:'0.0002'}]}}:{body:{data:[]}}}
  else if(/bitget.*candles/.test(u))f={body:{data:horas(49).map((t,i)=>[String(t),'0','0','0',String(90000+i),'1','1'])}};
  else if(/bitget.*open-interest/.test(u))f={body:{data:{openInterestList:[{symbol:'BTCUSDT',size:'1000'}]}}};
  else if(/bitget.*history-fund-rate/.test(u))f={body:{data:Array.from({length:100},(_,i)=>({fundingRate:String(0.0001*(i%3)),fundingTime:String(agora-i*8*3600e3)}))}};
  else if(/bitget.*current-fund-rate/.test(u))f={body:{data:[{fundingRate:'0.0003'}]}};
  else if(/bitget.*account-long-short/.test(u))f={body:{data:[{ts:String(agora),longShortAccountRatio:'1.8'}]}};
  else if(/bitget.*taker-buy-sell/.test(u))f={body:{data:[{ts:String(agora),buyVolume:'60',sellVolume:'40'}]}};
  else if(/bitget.*spot.*tickers/.test(u))f={body:{data:[{lastPr:'100000'}]}};
  else if(/hyperliquid/.test(u)){const b=JSON.parse(o.body);assert.strictEqual(o.method,'POST');
   if(b.type==='metaAndAssetCtxs')f={body:[{universe:[{name:'ETH'},{name:'BTC'}]},[{},{funding:'0.0000125',openInterest:'20000',markPx:'100000'}]]};
   else if(b.type==='fundingHistory')f={body:Array.from({length:480},(_,i)=>({coin:'BTC',fundingRate:'0.00001',time:agora-i*3600e3}))};
   else f={body:[]}}
  else if(/kraken\.com.*Depth/.test(u))f={body:{error:[],result:{XXBTZUSD:{bids:[['99990','1',1],['97900','3',1]],asks:[['100010','1',1],['102100','3',1]]}}}};
  else if(/coinbase.*ticker/.test(u))f={body:{price:'100100'}};
  else f={status:503,body:{}};
  return new Response(JSON.stringify(f.body),{status:f.status||200})};
 let r;try{r=await criptoMesa('BTC',agora)}finally{globalThis.fetch=orig}
 const j=r.body;assert.strictEqual(r.status,200);
 assert.strictEqual(okxMax,1,'OKX nunca recebe dois pedidos ao mesmo tempo');
 assert.ok(j.fontes.some(f=>f.id==='okx.funding_atual'&&f.ok),'429 da OKX tem uma nova tentativa');
 assert.strictEqual(j.preco.ex,'Bitget');
 const hl=j.funding.find(f=>f.ex==='Hyperliquid');assert.ok(hl);assert.ok(Math.abs(hl.atual-0.0001)<1e-12,'taxa por hora ×8');
 assert.strictEqual(j.funding.find(f=>f.ex==='Bitget').atual,0.0003);
 assert.strictEqual(j.oiAtual.Hyperliquid,2e9);assert.ok(j.oiAtual.Bitget>9e7);
 assert.strictEqual(j.ls.varejoBitget.at(-1)[1],1.8);assert.deepStrictEqual(j.ls.takerBitget.at(-1).slice(1),[60,40]);
 assert.strictEqual(j.premio.usdtFonte,'Bitget');assert.ok(Math.abs(j.premio.pct-0.1)<1e-9);
 assert.ok(j.prof.some(p=>p.ex==='Kraken'&&p.completo));
 const f=EV.fundingCripto(j.funding,j.oiAtual);assert.ok(f.ponderadoPorOi);assert.ok(f.corretoras.length>=2);
});
test('Worker de produção (producao-snapshot-v894) atende /v1/cripto com CORS só para a origem do app',async()=>{
 const s=fs.readFileSync('cloudflare/diario-noticias/producao-snapshot-v894.mjs','utf8');
 assert.match(s,/import \{criptoRotaV1277\} from '\.\/cripto-v1277\.mjs';/);
 assert.match(s,/pathname==='\/v1\/cripto'\)return criptoRotaV1277\(r,e\)/);
 const {criptoRotaV1277}=await mod();const orig=globalThis.fetch;
 globalThis.fetch=async()=>new Response('{}',{status:503});
 try{const r=await criptoRotaV1277(new Request('https://x.dev/v1/cripto?ativo=BTC',{headers:{origin:'https://app.example'}}),{ALLOWED_ORIGIN:'https://app.example'});
  assert.strictEqual(r.status,502,'nenhuma fonte respondeu');assert.strictEqual(r.headers.get('access-control-allow-origin'),'https://app.example');
  const r2=await criptoRotaV1277(new Request('https://x.dev/v1/cripto?ativo=BTC',{headers:{origin:'https://outro.example'}}),{ALLOWED_ORIGIN:'https://app.example'});
  assert.strictEqual(r2.headers.get('access-control-allow-origin'),null);
 }finally{globalThis.fetch=orig}
});
