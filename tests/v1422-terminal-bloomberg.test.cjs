'use strict';
// v1422 — Terminal estilo Bloomberg: backtest BT, painel MUNDO e "TK CN" sem sair do Terminal.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('src/navigation/terminal-bloomberg-v1422.js','utf8');
const w={},doc={addEventListener(){},getElementById(){return null},hidden:false,head:null};
new Function('window','document','setTimeout','setInterval','clearInterval',src)(w,doc,()=>0,()=>0,()=>0);
const B=w.DiarioTerminalBloomberg;
const dia=86400,t0=Date.UTC(2015,0,1)/1000;
const serie=fecha=>fecha.map((c,i)=>[t0+i*dia,c,c,c,c,1000]);

test('médias simples e exponenciais',()=>{
 assert.deepEqual(B.media([1,2,3,4,5],3,'SMA'),[null,null,2,3,4]);
 const e=B.media([1,2,3,4,5],3,'EMA');assert.equal(e[2],2);assert.equal(e[3],3);assert.equal(e[4],4);
});
test('lê o comando BT do jeito do prompt',()=>{
 assert.deepEqual(B.leRegra('NVDA SMA 50 200'),{tk:'NVDA',tipo:'SMA',curta:50,longa:200,erro:''});
 assert.deepEqual(B.leRegra('EMA 200 20','PETR4'),{tk:'PETR4',tipo:'EMA',curta:20,longa:200,erro:''});
 assert.equal(B.leRegra('', '').erro.length>0,true);assert.match(B.leRegra('NVDA 50 50').erro,/duas médias/);
});
test('sinal no fechamento, execução na abertura seguinte e 0,1% por entrada e saída',()=>{
 // 30 pregões subindo de 100 a 129, regra 2×5: entra uma vez e fica comprada.
 const c=Array.from({length:80},(_,i)=>100+i);
 const L=serie(c);for(let i=0;i<L.length;i++)L[i][1]=c[i]-0.5; // abertura meio ponto abaixo do fechamento
 const R=B.backtest(L,{tipo:'SMA',curta:2,longa:5});
 assert.equal(R.negocios,1);assert.equal(R.posicionadoAgora,true);
 const s=5,esperado=(c[s]/L[s][1])*(1-0.001)*(c[c.length-1]/c[s]);
 assert.ok(Math.abs((1+R.todo.est.total)-esperado)<1e-9,'entra na abertura do pregão seguinte ao sinal, pagando 0,1%');
 assert.ok(Math.abs(R.todo.est.total-R.todo.bh.total)<1e-9,'sempre comprada = comprar e segurar');
 assert.equal(R.todo.est.queda,0);
});
test('separa os últimos 30% como fora da amostra',()=>{
 const c=Array.from({length:300},(_,i)=>100+10*Math.sin(i/9)+i*0.05);
 const R=B.backtest(serie(c),{tipo:'SMA',curta:5,longa:20});
 const n=R.ts.length;assert.equal(R.corte,Math.floor(n*0.7));
 assert.equal(R.dentro.est.inicio,R.ts[0]);assert.equal(R.foraAmostra.est.inicio,R.ts[R.corte]);
 const tot=(1+R.dentro.est.total)*(1+R.foraAmostra.est.total)-1;assert.ok(Math.abs(tot-R.todo.est.total)<1e-9);
 assert.ok(R.todo.est.queda<0&&R.todo.est.queda>-1);assert.ok(Number.isFinite(R.todo.est.sharpe));
 assert.ok(R.negocios>2,'troca de posição várias vezes');
});
test('queda máxima e CAGR',()=>{
 const m=B.metricas([0.1,-0.5,0.2],[t0,t0+365.25*dia/2,t0+365.25*dia]);
 assert.ok(Math.abs(m.queda-(-0.5))<1e-12);assert.ok(Math.abs(m.total-(1.1*0.5*1.2-1))<1e-12);assert.ok(Math.abs(m.cagr-m.total)<1e-9);
});
test('junta janelas sem repetir dias',()=>{
 const a=serie([1,2,3]),b=serie([1,2,3,4]).slice(2);const L=B.junta([b,a]);assert.equal(L.length,4);assert.deepEqual(L.map(x=>x[4]),[1,2,3,4]);
});
test('histórico curto avisa em vez de inventar',()=>{assert.match(B.backtest(serie([1,2,3]),{tipo:'SMA',curta:2,longa:5}).erro,/Histórico curto/)});
test('MUNDO cobre índices, futuros, moedas, juros de 10 anos, BTC e ETH numa consulta só',()=>{
 const s=B.MUNDO.s;for(const k of ['SP:SPX','NASDAQ:NDX','CME_MINI:ES1!','TVC:DXY','FX_IDC:USDBRL','TVC:US10Y','TVC:BR10Y','BINANCE:BTCUSDT','BINANCE:ETHUSDT'])assert.ok(s.includes(k),k);
 assert.ok(s.length<=120);
 assert.match(src,/60e3/);assert.match(src,/clearInterval/);assert.match(src,/doc\.hidden/);
 assert.doesNotMatch(src,/supabase\.co|rest\/v1/,'nada no Supabase');
});
test('MUNDO deixa de abrir outra tela e "NVDA CN" vira notícias do ativo',()=>{
 const pol=fs.readFileSync('terminal-comandos.js','utf8');
 assert.doesNotMatch(pol.match(/const blocked=new Set\(\[[^\]]*\]\)/)[0],/'MUNDO'/);
 const env={TRM:{FN:{N:'x'},EXT:{},ALIAS:{},parse:()=>null},addEventListener(){},requestAnimationFrame(){}};
 const d={body:{classList:{contains:()=>false}},head:{append(){}},createElement:()=>({}),addEventListener(){},querySelector(){return null},getElementById(){return null}};
 new Function('window','document','MutationObserver',pol)(env,d,class{observe(){}});
 assert.equal(env.TerminalCommandPolicy.normalize('NVDA CN'),'NVDA N');assert.equal(env.TerminalCommandPolicy.normalize('CN'),'CN');assert.equal(env.TerminalCommandPolicy.normalize('PETR4 G'),'PETR4 G');
});
test('carregado no app e no service worker',()=>{
 assert.match(fs.readFileSync('src/index.html','utf8'),/terminal-bloomberg-v1422\.js\?v=__APP_VERSION__/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"terminal-bloomberg-v1422\.js"/);
 assert.equal(JSON.parse(fs.readFileSync('release.config.json','utf8')).bundles?.['terminal-bloomberg-v1422.js']??JSON.parse(fs.readFileSync('release.config.json','utf8')).sources?.['terminal-bloomberg-v1422.js']??'src/navigation/terminal-bloomberg-v1422.js','src/navigation/terminal-bloomberg-v1422.js');
});
