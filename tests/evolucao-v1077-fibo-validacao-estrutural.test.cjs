const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/analysis/tecnico-engine.js');
const G=require('../src/analysis/livermore-graficos.js');

function makeSeries(prices){
 const start=Date.UTC(2025,0,2);
 return prices.map((p,i)=>({
  t:start+i*86400000,
  o:Number((i?prices[i-1]:p).toFixed(2)),
  h:Number((p+0.4).toFixed(2)),
  l:Number((p-0.4).toFixed(2)),
  c:Number(p.toFixed(2)),
  v:1500000
 }));
}

test('v1077 Caso ITUB4: invalida perna de alta cuja correcao perdeu a origem A (41,51 -> 50,85 -> 38,11)',()=>{
 const prices=[];
 for(let i=0;i<60;i++)prices.push(43);
 // Impulso A=41.51 -> B=50.85
 for(let i=0;i<15;i++)prices.push(41.51+(50.85-41.51)*i/14);
 // Queda violando origem A até 38.11
 for(let i=0;i<20;i++)prices.push(50.85-(50.85-38.11)*i/19);
 // Pequeno repique sem novo impulso confirmado acima
 for(let i=0;i<8;i++)prices.push(38.5+i*0.05);
 const c=makeSeries(prices);
 c[60].l=41.51;c[74].h=50.85;c[94].l=38.11;
 const sw=[{i:60,p:41.51,d:-1},{i:74,p:50.85,d:1}];
 const f=E.fibo(c,1,sw);
 assert.equal(f.retracement,null,'Nao deve ancorar retracao em perna que perdeu a origem A');
 assert.equal(f.projection?.ready,false,'Nao deve projetar continuidade de alta apos perder A');
 assert.equal(f.projection?.status,'invalidada');
});

test('v1077: descarta estrutura invalidada e seleciona automaticamente a nova perna valida mais recente',()=>{
 const prices=[];
 for(let i=0;i<40;i++)prices.push(44);
 // Perna 1 (invalidada): A=41.51 -> B=50.85 -> cai até 38.11
 for(let i=0;i<15;i++)prices.push(41.51+(50.85-41.51)*i/14);
 for(let i=0;i<20;i++)prices.push(50.85-(50.85-38.11)*i/19);
 // Perna 2 (válida): A2=38.11 -> B2=44.50 -> C2=41.20 (respeita A2=38.11!)
 for(let i=0;i<15;i++)prices.push(38.11+(44.50-38.11)*i/14);
 for(let i=0;i<10;i++)prices.push(44.50-(44.50-41.20)*i/9);
 const c=makeSeries(prices);
 c[40].l=41.51;c[54].h=50.85;c[74].l=38.11;c[89].h=44.50;c[99].l=41.20;
 const sw=[
  {i:40,p:41.51,d:-1},{i:54,p:50.85,d:1},
  {i:74,p:38.11,d:-1},{i:89,p:44.50,d:1}
 ];
 const f=E.fibo(c,1,sw);
 assert.ok(f.retracement,'Deve encontrar a estrutura valida mais recente');
 assert.equal(f.retracement.anchors.A.price,38.11);
 assert.equal(f.retracement.anchors.B.price,44.5);
 assert.ok(f.retracement.anchors.C.price>=38.11,'Ponto C deve respeitar a origem A');
 assert.equal(f.projection.ready,true);
 assert.equal(f.projection.status,'potencial','Sem fechamento acima de B2=44,50, projecao eh potencial');
 assert.equal(f.projection.confirmed,false);
 // Confere alvos 61,8%, 100%, 127,2% e 161,8%
 const map=Object.fromEntries(f.projection.levels.map(l=>[String(l.ratio),l.price]));
 const amp=44.5-38.11,cP=f.projection.anchors.C.price;
 assert.ok(Math.abs(map['0.618']-(cP+amp*0.618))<0.02,'Alvo 61,8% exato');
 assert.ok(Math.abs(map['1']-(cP+amp*1))<0.02,'Alvo 100% exato');
 assert.ok(Math.abs(map['1.272']-(cP+amp*1.272))<0.02,'Alvo 127,2% exato');
 assert.ok(Math.abs(map['1.618']-(cP+amp*1.618))<0.02,'Alvo 161,8% exato');
});

test('v1077: diferencia projecao POTENCIAL (em formacao) de CONFIRMADA (apos rompimento fechado de B)',()=>{
 const prices=[];
 for(let i=0;i<40;i++)prices.push(20);
 for(let i=0;i<15;i++)prices.push(20+10*i/14); // A=20 -> B=30
 for(let i=0;i<10;i++)prices.push(30-4*i/9);   // C=26 (respeita A=20)
 const cPot=makeSeries(prices);
 cPot[40].l=20;cPot[54].h=30;cPot[64].l=26;
 const sw=[{i:40,p:20,d:-1},{i:54,p:30,d:1}];
 const fPot=E.fibo(cPot,1,sw);
 assert.equal(fPot.projection.status,'potencial');
 assert.equal(fPot.projection.confirmed,false);
 const rdPot=G.chartReading('projection','TEST4',{dir:1,price:26,fib:fPot,metrics:{},structure:{}},cPot);
 assert.match(rdPot,/Projeção POTENCIAL/);
 // Agora adiciona rompimento fechado acima de B=30
 const pricesConf=[...prices,28,29.5,31.2];
 const cConf=makeSeries(pricesConf);
 cConf[40].l=20;cConf[54].h=30;cConf[64].l=26;
 const fConf=E.fibo(cConf,1,sw);
 assert.equal(fConf.projection.status,'confirmada');
 assert.equal(fConf.projection.confirmed,true);
 const rdConf=G.chartReading('projection','TEST4',{dir:1,price:31.2,fib:fConf,metrics:{},structure:{}},cConf);
 assert.match(rdConf,/Projeção CONFIRMADA/);
});

test('retração estrutural usa a perna maior e preserva as âncoras da projeção recente',()=>{
 for(const dir of [-1,1]){
  const prices=[60,50,40,44,48,49,45,40,39,43,44,43,42];
  const candles=makeSeries(dir===-1?prices:prices.map(price=>100-price));
  const swings=[0,2,5,8].map((i,j)=>{
   const d=j%2?dir:-dir;
   return {i,d,p:d===1?candles[i].h:candles[i].l};
  });
  const fib=E.fibo(candles,dir,swings);
  assert.equal(fib.structuralRetracement.anchors.A.index,0);
  assert.equal(fib.structuralRetracement.anchors.B.index,2);
  assert.equal(fib.projection.anchors.A.index,5);
  assert.equal(fib.projection.anchors.B.index,8);
 }
});
