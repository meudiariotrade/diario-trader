/* PROJETO TERMINAL PRO (v1085) — Estação de Trabalho Financeira Institucional.
   Preserva integralmente TRM, comandos Bloomberg, WMAP (Mapa Mundial), workspaces, terminal-gp-v421 e
   integra Gráfico Pro (Linha/Candles, OBV/RSI, Desenhos t×p, Fibonacci v1077, Templates, Camadas Áurea,
   Múltiplos Gráficos), Notícias Contextuais, Painel Inferior por Classe de Ativo, Evidências v1084 e Teses v1083.
   Sem execução real de ordens. Sem polling no Supabase. Zero emojis (ícones SVG vetoriais). */
(function(root,doc){
'use strict';
if(root.DiarioTerminalPro)return;

const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=v=>{const x=Number(v);return Number.isFinite(x)?x:null};
const fmt=(v,d=2)=>v==null||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const K_PREF='diario-tpro-pref-v1085';
const K_DRAW='diario-tpro-draw-v1085';
const K_TPL='diario-tpro-tpl-v1085';
const K_REC='diario-tpro-recent-v1085';

const DEFAULT_PREF={
 mode:'pro',// pro | macro | workspaces
 ticker:'PETR4',market:'BR',tf:'1d',style:'line',scale:'linear',
 sideOpen:true,sideTab:'noticias',sideSplit:false,sideWidth:320,
 bottomState:'partial',bottomTab:'fundamentos',// collapsed | partial | expanded
 toolsOpen:true,immersive:false,chartOnly:false,multi:'1',
 indicators:['sma20','sma50','obv','rsi'],
 layers:{fiboRet:true,fiboProj:true,sr:true,teses:true,eventos:false},
 template:'meu_operacional',
 compare:'',compareMode:'base100',
 drawTool:'cursor',magnet:true,showDrawings:true
};

const TEMPLATES={
 meu_operacional:{nome:'Meu operacional',indicators:['sma20','sma50','sma200','obv','rsi'],layers:{fiboRet:true,fiboProj:true,sr:true,teses:true,eventos:false}},
 limpo:{nome:'Gráfico limpo',indicators:[],layers:{fiboRet:false,fiboProj:false,sr:false,teses:false,eventos:false}},
 pisani:{nome:'Pisani',indicators:['sma20','sma200','obv','vol'],layers:{fiboRet:false,fiboProj:false,sr:true,teses:true,eventos:false}},
 minervini:{nome:'Minervini',indicators:['sma50','sma150','sma200','vol'],layers:{fiboRet:false,fiboProj:false,sr:true,teses:true,eventos:false}},
 fibonaccing:{nome:'Fibonaccing',indicators:['sma20','obv','rsi'],layers:{fiboRet:true,fiboProj:true,sr:true,teses:true,eventos:false}},
 lemos:{nome:'Lemos',indicators:['ema9','ema21','vol'],layers:{fiboRet:false,fiboProj:false,sr:true,teses:false,eventos:false}},
 oneil:{nome:'O\'Neil',indicators:['sma50','sma200','vol'],layers:{fiboRet:false,fiboProj:false,sr:true,teses:true,eventos:false}},
 bollinger:{nome:'Bollinger',indicators:['bb','sma20','vol'],layers:{fiboRet:false,fiboProj:false,sr:false,teses:false,eventos:false}},
 pring:{nome:'Pring',indicators:['sma50','rsi','obv'],layers:{fiboRet:false,fiboProj:false,sr:true,teses:false,eventos:false}},
 completa:{nome:'Análise técnica completa',indicators:['sma20','sma50','sma200','bb','obv','rsi','vol'],layers:{fiboRet:true,fiboProj:true,sr:true,teses:true,eventos:true}},
 daytrade:{nome:'Day trade',indicators:['ema9','ema21','vol','obv'],layers:{fiboRet:true,fiboProj:false,sr:true,teses:false,eventos:false}},
 swing:{nome:'Swing trade',indicators:['sma20','sma50','obv','rsi'],layers:{fiboRet:true,fiboProj:true,sr:true,teses:true,eventos:false}},
 macro:{nome:'Análise macroeconômica',indicators:['sma50','sma200'],layers:{fiboRet:false,fiboProj:false,sr:true,teses:false,eventos:true}}
};

const CATALOGO_BASE=[
 {tk:'PETR4',nome:'Petrobras PN',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'petrobras petroleo brent wti diesel combustivel'},
 {tk:'VALE3',nome:'Vale ON',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'vale minerio ferro china siderurgia'},
 {tk:'ITUB4',nome:'Itaú Unibanco PN',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'itau banco juros credito selic'},
 {tk:'BBAS3',nome:'Banco do Brasil ON',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'banco do brasil banco juros agro'},
 {tk:'BBDC4',nome:'Bradesco PN',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'bradesco banco juros credito'},
 {tk:'WEGE3',nome:'WEG ON',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'weg industria energia exportacao dolar'},
 {tk:'PRIO3',nome:'PRIO ON',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'prio petroleo brent wti'},
 {tk:'ELET3',nome:'Eletrobras ON',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'eletrobras energia eletrica juros'},
 {tk:'B3SA3',nome:'B3 ON',classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'b3 bolsa volume fluxo'},
 {tk:'HGLG11',nome:'CSHG Logística FII',classe:'fii',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'fii logistica imobiliario juros'},
 {tk:'MXRF11',nome:'Maxi Renda FII',classe:'fii',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'fii papel cri cdi ipca'},
 {tk:'BOVA11',nome:'iShares Ibovespa ETF',classe:'etf',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'etf ibovespa brasil bolsa'},
 {tk:'IVVB11',nome:'iShares S&P 500 ETF',classe:'etf',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'etf sp500 eua dolar'},
 {tk:'AAPL',nome:'Apple Inc.',classe:'acao_us',market:'US',bolsa:'Nasdaq',moeda:'USD',keywords:'apple tech eua nasdaq'},
 {tk:'NVDA',nome:'NVIDIA Corp.',classe:'acao_us',market:'US',bolsa:'Nasdaq',moeda:'USD',keywords:'nvidia semicondutores ia chips nasdaq'},
 {tk:'MSFT',nome:'Microsoft Corp.',classe:'acao_us',market:'US',bolsa:'Nasdaq',moeda:'USD',keywords:'microsoft cloud ia nasdaq'},
 {tk:'AMZN',nome:'Amazon.com Inc.',classe:'acao_us',market:'US',bolsa:'Nasdaq',moeda:'USD',keywords:'amazon varejo cloud aws'},
 {tk:'META',nome:'Meta Platforms',classe:'acao_us',market:'US',bolsa:'Nasdaq',moeda:'USD',keywords:'meta ads tech ia'},
 {tk:'PBR',nome:'Petrobras ADR',classe:'adr',market:'US',bolsa:'NYSE',moeda:'USD',keywords:'petrobras adr nyse petroleo'},
 {tk:'BTCUSDT',nome:'Bitcoin / USDT',classe:'cripto',market:'CRYPTO',bolsa:'Spot 24/7',moeda:'USDT',keywords:'bitcoin btc cripto etf fed liquidez'},
 {tk:'ETHUSDT',nome:'Ethereum / USDT',classe:'cripto',market:'CRYPTO',bolsa:'Spot 24/7',moeda:'USDT',keywords:'ethereum eth cripto defi'},
 {tk:'SOLUSDT',nome:'Solana / USDT',classe:'cripto',market:'CRYPTO',bolsa:'Spot 24/7',moeda:'USDT',keywords:'solana sol cripto'},
 {tk:'IBOV',nome:'Ibovespa',classe:'indice',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'ibovespa bolsa brasil juros fiscal'},
 {tk:'SPX',nome:'S&P 500',classe:'indice',market:'US',bolsa:'NYSE/Nasdaq',moeda:'USD',keywords:'sp500 wall street fed eua'},
 {tk:'NDX',nome:'Nasdaq 100',classe:'indice',market:'US',bolsa:'Nasdaq',moeda:'USD',keywords:'nasdaq tech juros treasury'},
 {tk:'USDBRL',nome:'Dólar / Real',classe:'moeda',market:'BR',bolsa:'FX',moeda:'BRL',keywords:'dolar cambio ptax bc fiscal'},
 {tk:'DXY',nome:'Índice Dólar (DXY)',classe:'moeda',market:'US',bolsa:'ICE',moeda:'USD',keywords:'dxy dolar fed juros'},
 {tk:'BRENT',nome:'Petróleo Brent',classe:'commodity',market:'US',bolsa:'ICE',moeda:'USD',keywords:'petroleo brent opep energia'},
 {tk:'OURO',nome:'Ouro Futuro',classe:'commodity',market:'US',bolsa:'COMEX',moeda:'USD',keywords:'ouro gold protecao juros reais'}
];

const SVG={
 cursor:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3l14 9-7 1-3 7z"/></svg>',
 hline:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2.2"/></svg>',
 trend:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="4" y1="18" x2="20" y2="6"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="6" r="2"/></svg>',
 rect:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>',
 fibo:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="5" x2="21" y2="5"/><line x1="3" y1="10" x2="21" y2="10" stroke-dasharray="3 2"/><line x1="3" y1="15" x2="21" y2="15" stroke-dasharray="3 2"/><line x1="3" y1="20" x2="21" y2="20"/></svg>',
 measure:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 17l14-14 4 4-14 14H3z"/></svg>',
 magnet:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 5v7a6 6 0 0 0 12 0V5"/><line x1="6" y1="9" x2="9" y2="9"/><line x1="15" y1="9" x2="18" y2="9"/></svg>',
 undo:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
 trash:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>',
 eye:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/></svg>'
};

let pref=(()=>{try{return {...DEFAULT_PREF,...JSON.parse(localStorage.getItem(K_PREF)||'{}')}}catch{return {...DEFAULT_PREF}}})();
let state={
 active:false,loading:false,error:'',candles:[],compareCandles:[],
 analysis:null,evidencias:null,reqId:0,abort:null,
 viewOffset:0,viewBars:110,hoverIdx:-1,pendingPt:null,
 searchOpen:false,searchQuery:'',indOpen:false,menuOpen:'',
 chartMetrics:null
};

function savePref(){try{localStorage.setItem(K_PREF,JSON.stringify(pref))}catch{}}
function getDrawings(tk,tf){
 try{const all=JSON.parse(localStorage.getItem(K_DRAW)||'{}')||{};return Array.isArray(all[tk+'|'+tf])?all[tk+'|'+tf]:[]}catch{return []}
}
function setDrawings(tk,tf,list){
 try{const all=JSON.parse(localStorage.getItem(K_DRAW)||'{}')||{};all[tk+'|'+tf]=list;localStorage.setItem(K_DRAW,JSON.stringify(all))}catch{}
}
function addRecent(tk){
 try{const a=[tk,...(JSON.parse(localStorage.getItem(K_REC)||'[]')||[]).filter(x=>x!==tk)].slice(0,12);localStorage.setItem(K_REC,JSON.stringify(a))}catch{}
}

/* ---------- Classificação de Classe de Ativo (Seção 17) ---------- */
function classifyAsset(tk){
 const t=String(tk||'').toUpperCase();
 const hit=CATALOGO_BASE.find(x=>x.tk===t);
 if(hit)return hit;
 if(/USDT$|BTC|ETH|SOL|BNB|XRP/.test(t))return {tk:t,nome:t,classe:'cripto',market:'CRYPTO',bolsa:'24/7',moeda:'USDT',keywords:'cripto bitcoin'};
 if(/^[A-Z]{4}11$/.test(t)){
  if(/^(BOVA|IVVB|SMAL|HASH|DIVO|GOLD|IMAB|IRFM|FIXA)11$/.test(t))return {tk:t,nome:t,classe:'etf',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'etf indice'};
  return {tk:t,nome:t,classe:'fii',market:'BR',bolsa:'B3',moeda:'BRL',keywords:'fii imobiliario juros'};
 }
 if(/^[A-Z]{4}\d{1,2}$/.test(t))return {tk:t,nome:t,classe:'acao_br',market:'BR',bolsa:'B3',moeda:'BRL',keywords:t.toLowerCase()};
 if(/^(IBOV|SPX|NDX|DJI|DAX|EWZ)$/.test(t))return {tk:t,nome:t,classe:'indice',market:t==='IBOV'?'BR':'US',bolsa:'Índice',moeda:t==='IBOV'?'BRL':'USD',keywords:'indice bolsa'};
 if(/^(USDBRL|DXY|EURUSD)$/.test(t))return {tk:t,nome:t,classe:'moeda',market:'US',bolsa:'FX',moeda:'USD',keywords:'moeda cambio dolar'};
 if(/^(BRENT|WTI|OURO|COBRE|PRATA)$/.test(t))return {tk:t,nome:t,classe:'commodity',market:'US',bolsa:'Futuro',moeda:'USD',keywords:'commodity energia metal'};
 return {tk:t,nome:t,classe:'acao_us',market:'US',bolsa:'NYSE/Nasdaq',moeda:'USD',keywords:t.toLowerCase()};
}

function bottomTabsForClass(classe){
 if(classe==='cripto')return [['estatisticas','Estatísticas'],['evidencias','Evidências'],['teses','Teses'],['conselho','Conselho IA']];
 if(classe==='fii')return [['fii','FII · P/VP & DY'],['evidencias','Evidências'],['teses','Teses'],['conselho','Conselho IA']];
 if(classe==='etf')return [['etf','ETF · Taxas & Fluxo'],['evidencias','Evidências'],['teses','Teses'],['conselho','Conselho IA']];
 if(['moeda','indice','commodity'].includes(classe))return [['macro','Contexto Macro'],['evidencias','Evidências'],['teses','Teses'],['conselho','Conselho IA']];
 return [['fundamentos','Fundamentos'],['resultados','Resultados'],['dividendos','Dividendos'],['valuation','Valuation'],['evidencias','Evidências'],['teses','Teses'],['conselho','Conselho IA']];
}

/* ---------- Coleta de Candles Reais (Reaproveita TRM + Cloudflare, com AbortController) ---------- */
async function fetchCandles(tk,market,tf,signal){
 // 1. Reaproveita cache do Terminal (TRM.tec.velas) quando compatível
 try{
  const trmBars=root.TRM?.tec?.velas?.(tk,tf==='1w'||tf==='1M'?'1d':tf)?.L;
  if(Array.isArray(trmBars)&&trmBars.length>=60)return aggregateTf(trmBars,tf);
 }catch{}
 // 2. Reaproveita Worker público Cloudflare já existente (sem criar endpoint novo)
 const normTf=(tf==='1w'||tf==='1M')?'1d':tf;
 const mkt=market==='CRYPTO'?'CRYPTO':market==='US'?'US':'BR';
 const base=root.DIARIO_SCREENERS_EDGE_URL||'https://diario-screeners-quant.lucianosilva43567.workers.dev';
 const url=base+'/v1/tecnico-candles?market='+encodeURIComponent(mkt)+'&ticker='+encodeURIComponent(tk)+'&tf='+encodeURIComponent(normTf);
 const r=await fetch(url,{signal,cache:'force-cache'});
 const j=await r.json().catch(()=>({}));
 if(!r.ok||!Array.isArray(j.candles)||!j.candles.length)throw Error(j.error||'Histórico indisponível para '+tk+' ('+tf+')');
 return aggregateTf(j.candles,tf);
}

function aggregateTf(raw,tf){
 const eng=root.DiarioTecnicoEngine;
 const norm=eng?.normalize?eng.normalize(raw):raw.map(x=>Array.isArray(x)?{t:Number(x[0])<1e12?Number(x[0])*1000:Number(x[0]),o:Number(x[1]),h:Number(x[2]),l:Number(x[3]),c:Number(x[4]),v:Number(x[5]||0)}:x).filter(x=>x&&Number.isFinite(x.c)&&x.c>0);
 if(tf==='1w'&&eng?.aggregateWeekly)return eng.aggregateWeekly(norm);
 if(tf==='1M'&&eng?.aggregateMonthly)return eng.aggregateMonthly(norm);
 return norm;
}

async function loadAsset(tk,tf){
 const meta=classifyAsset(tk||pref.ticker);
 pref.ticker=meta.tk;pref.market=meta.market;if(tf)pref.tf=tf;
 const validTabs=bottomTabsForClass(meta.classe).map(x=>x[0]);
 if(!validTabs.includes(pref.bottomTab))pref.bottomTab=validTabs[0];
 savePref();addRecent(meta.tk);

 state.reqId++;const req=state.reqId;
 state.abort?.abort();const ac=new AbortController();state.abort=ac;
 state.loading=true;state.error='';state.hoverIdx=-1;state.viewOffset=0;
 render();
 // Sincroniza via ColorLink sem disparar loop
 try{root.DiarioColorLink?.publicar?.('tpro',meta.tk);}catch{}

 try{
  const bars=await fetchCandles(meta.tk,meta.market,pref.tf,ac.signal);
  if(req!==state.reqId||ac.signal.aborted)return;
  state.candles=bars;
  const eng=root.DiarioTecnicoEngine;
  state.analysis=eng?.examine&&bars.length>=210?eng.examine(bars,{tf:pref.tf,market:meta.market}):null;
  state.evidencias=root.DiarioEvidenciasEngine?.analyzeTechnicalAsset?root.DiarioEvidenciasEngine.analyzeTechnicalAsset(bars,{ticker:meta.tk,market:meta.market,tf:pref.tf,dir:1}):null;
  if(pref.compare){
   const cm=classifyAsset(pref.compare);
   try{state.compareCandles=await fetchCandles(cm.tk,cm.market,pref.tf,ac.signal);}catch{state.compareCandles=[];}
  }else state.compareCandles=[];
 }catch(e){
  if(req!==state.reqId||ac.signal.aborted)return;
  state.candles=[];state.analysis=null;state.evidencias=null;
  state.error=String(e?.message||'Histórico indisponível no momento.');
 }finally{
  if(req===state.reqId){state.loading=false;render();drawCanvas();}
 }
}

/* ---------- Desenho Canvas Profissional (Linha/Candles + OBV/RSI + Camadas Áurea + Desenhos t×p) ---------- */
function drawCanvas(){
 const cv=doc.getElementById('tpro-canvas');if(!cv)return;
 const rect=cv.parentElement?.getBoundingClientRect();
 const W=Math.max(300,Math.floor(rect?.width||760)),H=Math.max(260,Math.floor(rect?.height||420));
 const dpr=Math.min(2,root.devicePixelRatio||1);
 if(cv.width!==W*dpr||cv.height!==H*dpr){cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';}
 const ctx=cv.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const light=doc.documentElement.getAttribute('data-v427-tema')==='claro';
 ctx.fillStyle=light?'#FAF8F3':'#0A0C10';ctx.fillRect(0,0,W,H);

 const all=state.candles;
 if(!all.length){
  ctx.fillStyle=light?'#57534E':'#94A3B8';ctx.font='13px system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText(state.loading?'Carregando histórico real de '+pref.ticker+'…':(state.error||'Sem candles disponíveis para '+pref.ticker),W/2,H/2);
  return;
 }

 const showObv=pref.indicators.includes('obv'),showRsi=pref.indicators.includes('rsi');
 const subCount=(showObv?1:0)+(showRsi?1:0);
 const padL=10,padR=68,padT=18,padB=24;
 const subH=subCount?Math.min(76,Math.floor((H-padT-padB)*0.19)):0;
 const mainH=H-padT-padB-subH*subCount-(subCount*8);
 const plotW=W-padL-padR;

 const nVis=Math.max(25,Math.min(all.length,state.viewBars));
 const endIdx=Math.max(nVis,all.length-state.viewOffset);
 const startIdx=Math.max(0,endIdx-nVis);
 const vis=all.slice(startIdx,endIdx);
 if(!vis.length)return;

 const useLog=pref.scale==='log';
 const tr=v=>useLog?Math.log(Math.max(0.0001,v)):v;
 let minP=Infinity,maxP=-Infinity;
 for(const b of vis){if(b.l<minP)minP=b.l;if(b.h>maxP)maxP=b.h;}
 const padP=(maxP-minP)*0.08||maxP*0.02;
 minP=Math.max(0.0001,minP-padP);maxP=maxP+padP;
 const tMin=tr(minP),tMax=tr(maxP),span=Math.max(1e-6,tMax-tMin);
 const xAt=i=>padL+(i+0.5)*(plotW/vis.length);
 const yAt=v=>padT+mainH-((tr(v)-tMin)/span)*mainH;
 const pAtY=y=>{const frac=1-(y-padT)/mainH;const lv=tMin+frac*span;return useLog?Math.exp(lv):lv;};

 state.chartMetrics={padL,padR,padT,mainH,plotW,startIdx,endIdx,vis,xAt,yAt,pAtY};

 // Grade discreta + eixo de preço direito
 ctx.strokeStyle=light?'rgba(28,25,23,.08)':'rgba(255,255,255,.05)';ctx.lineWidth=1;
 ctx.fillStyle=light?'#57534E':'#64748B';ctx.font='10.5px ui-monospace,monospace';ctx.textAlign='left';
 for(let g=0;g<=5;g++){
  const y=padT+(mainH/5)*g,val=pAtY(y);
  ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR,y);ctx.stroke();
  ctx.fillText(fmt(val,val>=1000?0:2),W-padR+6,y+3.5);
 }

 // Camadas da Áurea: Fibonacci & Suportes/Resistências
 const buy=state.analysis?.buy;
 if(pref.layers.sr&&state.evidencias?.estruturas?.length){
  for(const s of state.evidencias.estruturas.slice(0,4)){
   const y=yAt(s.preco);if(y<padT||y>padT+mainH)continue;
   ctx.save();ctx.strokeStyle=s.tipo==='suporte'?'rgba(16,185,129,.45)':'rgba(239,68,68,.45)';
   ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR,y);ctx.stroke();ctx.restore();
  }
 }
 if(pref.layers.fiboRet&&buy?.fib?.retracement?.levels){
  for(const lv of buy.fib.retracement.levels){
   const y=yAt(lv.price);if(y<padT||y>padT+mainH)continue;
   ctx.save();ctx.strokeStyle='rgba(212,160,23,.48)';ctx.setLineDash([3,3]);
   ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR,y);ctx.stroke();
   ctx.fillStyle='#D4A017';ctx.font='9.5px ui-monospace,monospace';
   ctx.fillText('Fib '+(lv.ratio*100).toFixed(1)+'%',padL+4,y-3);ctx.restore();
  }
 }

 // Série Principal: Linha (padrão preservado) ou Candles
 if(pref.style==='candles'){
  const bw=Math.max(2,Math.min(12,(plotW/vis.length)*0.68));
  vis.forEach((b,i)=>{
   const x=xAt(i),up=b.c>=b.o,col=up?'#10B981':'#EF4444';
   ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(x,yAt(b.h));ctx.lineTo(x,yAt(b.l));ctx.stroke();
   const y1=yAt(Math.max(b.o,b.c)),y2=yAt(Math.min(b.o,b.c));
   ctx.fillRect(x-bw/2,y1,bw,Math.max(1.2,y2-y1));
  });
 }else{
  ctx.beginPath();
  vis.forEach((b,i)=>{const x=xAt(i),y=yAt(b.c);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
  ctx.strokeStyle='#D4A017';ctx.lineWidth=1.9;ctx.stroke();
  ctx.lineTo(xAt(vis.length-1),padT+mainH);ctx.lineTo(xAt(0),padT+mainH);ctx.closePath();
  const grad=ctx.createLinearGradient(0,padT,0,padT+mainH);
  grad.addColorStop(0,'rgba(212,160,23,.22)');grad.addColorStop(1,'rgba(212,160,23,0)');
  ctx.fillStyle=grad;ctx.fill();
 }

 // Médias Móveis sobrepostas (reaproveitando DiarioTecnicoEngine)
 const eng=root.DiarioTecnicoEngine;
 const drawMa=(period,color,isEma=false)=>{
  if(!eng)return;
  ctx.beginPath();let started=false;
  for(let i=0;i<vis.length;i++){
   const gi=startIdx+i;if(gi<period)continue;
   const val=isEma?eng.ema(all.slice(0,gi+1).map(x=>x.c),period).at(-1):eng.sma(all,period,gi);
   if(!Number.isFinite(val))continue;
   const x=xAt(i),y=yAt(val);
   if(!started){ctx.moveTo(x,y);started=true;}else ctx.lineTo(x,y);
  }
  ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
 };
 if(pref.indicators.includes('sma20'))drawMa(20,'#38BDF8');
 if(pref.indicators.includes('sma50'))drawMa(50,'#F59E0B');
 if(pref.indicators.includes('sma200'))drawMa(200,'#A855F7');
 if(pref.indicators.includes('ema9'))drawMa(9,'#22C55E',true);
 if(pref.indicators.includes('ema21'))drawMa(21,'#F97316',true);

 // Camada de Teses Automáticas no Gráfico (Seção 30)
 if(pref.layers.teses){
  try{
   const tecs=JSON.parse(localStorage.getItem('diario-teses-auto-tec-v1083')||'[]')||[];
   const atv=tecs.find(t=>t.ticker===pref.ticker&&t.status==='ativa');
   if(atv?.originais){
    const drawLv=(px,col,lbl)=>{const y=yAt(px);if(y<padT||y>padT+mainH)return;ctx.save();ctx.strokeStyle=col;ctx.setLineDash([5,3]);ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR,y);ctx.stroke();ctx.fillStyle=col;ctx.font='10px ui-monospace,monospace';ctx.fillText(lbl+' '+fmt(px),padL+6,y-3);ctx.restore();};
    drawLv(atv.originais.entrada,'#D4A017','Tese Entrada');
    drawLv(atv.originais.stop,'#EF4444','Tese Stop');
    if(atv.originais.alvos?.[0])drawLv(atv.originais.alvos[0],'#10B981','Tese Alvo');
   }
  }catch{}
 }

 // Desenhos Manuais em coordenadas (tempo, preço) — nunca pixels fixos!
 if(pref.showDrawings){
  const draws=getDrawings(pref.ticker,pref.tf);
  const xByTime=t=>{
   let best=0,bd=Infinity;
   for(let i=0;i<vis.length;i++){const d=Math.abs(vis[i].t-t);if(d<bd){bd=d;best=i;}}
   return xAt(best);
  };
  for(const dr of draws){
   ctx.save();ctx.strokeStyle='#FBBF24';ctx.fillStyle='rgba(251,191,36,.12)';ctx.lineWidth=1.5;
   if(dr.type==='hline'){
    const y=yAt(dr.p1);ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR,y);ctx.stroke();
    ctx.fillStyle='#FBBF24';ctx.font='10px ui-monospace,monospace';ctx.fillText(fmt(dr.p1),W-padR+6,y+3);
   }else if(dr.type==='trend'||dr.type==='measure'){
    const x1=xByTime(dr.t1),y1=yAt(dr.p1),x2=xByTime(dr.t2),y2=yAt(dr.p2);
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
    if(dr.type==='measure'){
     const pct=((dr.p2/dr.p1)-1)*100;
     ctx.fillStyle='#FBBF24';ctx.font='10.5px ui-monospace,monospace';
     ctx.fillText((pct>=0?'+':'')+fmt(pct,2)+'%',(x1+x2)/2,(y1+y2)/2-6);
    }
   }else if(dr.type==='rect'){
    const x1=xByTime(dr.t1),y1=yAt(dr.p1),x2=xByTime(dr.t2),y2=yAt(dr.p2);
    ctx.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));
    ctx.strokeRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));
   }else if(dr.type==='fibo'){
    const x1=xByTime(dr.t1),x2=xByTime(dr.t2);
    for(const r of [0,0.382,0.5,0.618,1]){
     const pr=dr.p2-(dr.p2-dr.p1)*r,y=yAt(pr);
     ctx.setLineDash(r===0||r===1?[]:[3,3]);ctx.beginPath();ctx.moveTo(Math.min(x1,x2),y);ctx.lineTo(W-padR,y);ctx.stroke();
     ctx.fillStyle='#FBBF24';ctx.font='9.5px ui-monospace,monospace';ctx.fillText((r*100).toFixed(1)+'% '+fmt(pr),Math.min(x1,x2)+4,y-2);
    }
   }
   ctx.restore();
  }
 }

 // Sub-painéis sincronizados (OBV e RSI)
 let curY=padT+mainH+8;
 if(showObv&&eng?.obv){
  const obvAll=eng.obv(all),obvVis=obvAll.slice(startIdx,endIdx);
  const oMin=Math.min(...obvVis),oMax=Math.max(...obvVis),oSpan=Math.max(1,oMax-oMin);
  ctx.strokeStyle=light?'rgba(28,25,23,.12)':'rgba(255,255,255,.08)';
  ctx.strokeRect(padL,curY,plotW,subH);
  ctx.beginPath();
  obvVis.forEach((v,i)=>{const x=xAt(i),y=curY+subH-4-((v-oMin)/oSpan)*(subH-14);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
  ctx.strokeStyle='#38BDF8';ctx.lineWidth=1.4;ctx.stroke();
  ctx.fillStyle='#38BDF8';ctx.font='10px ui-monospace,monospace';ctx.fillText('OBV',padL+6,curY+12);
  curY+=subH+8;
 }
 if(showRsi&&eng?.rsi){
  ctx.strokeStyle=light?'rgba(28,25,23,.12)':'rgba(255,255,255,.08)';
  ctx.strokeRect(padL,curY,plotW,subH);
  const y70=curY+subH*(1-0.7),y30=curY+subH*(1-0.3);
  ctx.save();ctx.setLineDash([3,3]);ctx.strokeStyle='rgba(239,68,68,.35)';ctx.beginPath();ctx.moveTo(padL,y70);ctx.lineTo(W-padR,y70);ctx.stroke();
  ctx.strokeStyle='rgba(16,185,129,.35)';ctx.beginPath();ctx.moveTo(padL,y30);ctx.lineTo(W-padR,y30);ctx.stroke();ctx.restore();
  ctx.beginPath();let stR=false;
  for(let i=0;i<vis.length;i++){
   const gi=startIdx+i;if(gi<16)continue;
   const rv=eng.rsi(all.slice(0,gi+1),14);if(!Number.isFinite(rv))continue;
   const x=xAt(i),y=curY+subH*(1-rv/100);
   if(!stR){ctx.moveTo(x,y);stR=true;}else ctx.lineTo(x,y);
  }
  ctx.strokeStyle='#A855F7';ctx.lineWidth=1.4;ctx.stroke();
  ctx.fillStyle='#A855F7';ctx.font='10px ui-monospace,monospace';ctx.fillText('RSI(14)',padL+6,curY+12);
 }

 // Mira + barra OHLCV do candle sob cursor
 const hi=state.hoverIdx>=0&&state.hoverIdx<vis.length?state.hoverIdx:vis.length-1;
 const hb=vis[hi];
 if(hb){
  if(state.hoverIdx>=0){
   const hx=xAt(hi),hy=yAt(hb.c);
   ctx.save();ctx.strokeStyle='rgba(212,160,23,.55)';ctx.setLineDash([3,3]);
   ctx.beginPath();ctx.moveTo(hx,padT);ctx.lineTo(hx,H-padB);ctx.moveTo(padL,hy);ctx.lineTo(W-padR,hy);ctx.stroke();ctx.restore();
  }
  const dt=new Date(hb.t).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
  ctx.fillStyle=light?'#1C1917':'#E2E8F0';ctx.font='11px ui-monospace,monospace';
  ctx.fillText(pref.ticker+' · '+dt+' · A '+fmt(hb.o)+'  M '+fmt(hb.h)+'  m '+fmt(hb.l)+'  F '+fmt(hb.c),padL+6,13);
 }
}

/* ---------- Painel Lateral Direito: Notícias Contextuais (Seção 14) + Multifuncional (Seção 15) ---------- */
function contextualNews(meta){
 const all=root.DiarioInteligenciaEtapa1?.todosEventos?.()||[];
 const tk=meta.tk.toUpperCase(),kws=String(meta.keywords||'').toLowerCase().split(/\s+/).filter(Boolean);
 const direct=[],sector=[],macro=[];
 for(const e of all){
  const txt=(String(e.titulo||'')+' '+(e.tickers||[]).join(' ')).toLowerCase();
  if((e.tickers||[]).includes(tk)||txt.includes(tk.toLowerCase())||(kws[0]&&txt.includes(kws[0])))direct.push(e);
  else if(kws.slice(1).some(k=>k.length>=3&&txt.includes(k)))sector.push(e);
  else if(e.prioridade==='alta')macro.push(e);
 }
 return {direct:direct.slice(0,8),sector:sector.slice(0,6),macro:macro.slice(0,5)};
}

function renderSidePanel(meta){
 const tabs=[['noticias','Notícias'],['monitor','Monitor'],['scanner','Scanner'],['teses','Teses'],['aurea','Áurea']];
 let content='';
 if(pref.sideTab==='noticias'){
  const n=contextualNews(meta);
  const block=(tit,arr)=>arr.length?'<div class="tpro-nsec"><h4>'+tit+' ('+arr.length+')</h4>'+arr.map(e=>{
   const hr=e.ultimaAtualizacao?new Date(e.ultimaAtualizacao).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
   const url=e.fontes?.[0]?.url||'';
   return '<article class="tpro-news-item"><p>'+E(e.titulo)+'</p><div class="tpro-news-foot"><span>'+E(hr)+'</span><div>'+(url?'<a href="'+E(url)+'" target="_blank" rel="noopener noreferrer">Abrir</a>':'')+'<button type="button" data-tpro-news-ai="'+E(String(e.titulo||'').slice(0,120))+'">Impacto IA</button></div></div></article>';
  }).join('')+'</div>':'';
  content=(block('Empresa / Ativo · '+meta.tk,n.direct)+block('Setor & Vetores',n.sector)+block('Macroeconomia',n.macro))||'<p class="tpro-empty">Sem manchetes recentes vinculadas a '+E(meta.tk)+' no momento.</p>';
 }else if(pref.sideTab==='monitor'){
  const wl=[...new Set([...(Array.isArray(root.S?.watch)?root.S.watch:[]),'PETR4','VALE3','ITUB4','IBOV','SPX','USDBRL','BTCUSDT'])].slice(0,18);
  content='<div class="tpro-mon-list">'+wl.map(tk=>'<button type="button" class="tpro-mon-row'+(tk===meta.tk?' on':'')+'" data-tpro-pick="'+E(tk)+'"><b>'+E(tk)+'</b><span>'+E(classifyAsset(tk).bolsa)+'</span></button>').join('')+'</div>';
 }else if(pref.sideTab==='scanner'){
  const tecs=(()=>{try{return JSON.parse(localStorage.getItem('diario-teses-auto-tec-v1083')||'[]')||[]}catch{return []}})().filter(t=>t.status==='ativa').slice(0,12);
  content=tecs.length?'<div class="tpro-mon-list">'+tecs.map(t=>'<button type="button" class="tpro-mon-row" data-tpro-pick="'+E(t.ticker)+'"><b>'+E(t.ticker)+'</b><span>'+E(t.estrategia)+' · Nota '+fmt(t.originais?.nota,1)+'</span></button>').join('')+'</div>':'<p class="tpro-empty">Rode a varredura em Research → Técnico para sincronizar oportunidades aqui.</p>';
 }else if(pref.sideTab==='teses'){
  const tecs=(()=>{try{return JSON.parse(localStorage.getItem('diario-teses-auto-tec-v1083')||'[]')||[]}catch{return []}})().filter(t=>t.ticker===meta.tk);
  const fnds=(()=>{try{return JSON.parse(localStorage.getItem('diario-teses-auto-fund-v1083')||'[]')||[]}catch{return []}})().filter(t=>t.ticker===meta.tk);
  content=(tecs.length||fnds.length)?[...tecs,...fnds].map(t=>'<div class="tpro-card-mini"><b>'+E(t.tipo.toUpperCase())+' · '+E(t.status)+'</b><p>'+(t.originais?'Entrada '+fmt(t.originais.entrada)+' · Stop '+fmt(t.originais.stop)+' · R/R '+fmt(t.originais.rr):'Margem '+fmt(t.margemSeguranca,1)+'% · Valor justo '+fmt(t.valorJusto))+'</p></div>').join(''):'<p class="tpro-empty">Nenhuma tese automática ativa para '+E(meta.tk)+'.</p>';
 }else if(pref.sideTab==='aurea'){
  content='<div class="tpro-aurea-quick"><p>Consulte a Áurea com os candles reais, indicadores e evidências quantitativas de <b>'+E(meta.tk)+'</b> ('+E(pref.tf)+'):</p>'+
   [['Analise este gráfico (bilateral + gatilhos)','ativo'],['Avaliação crítica Munger (riscos e invalidação)','munger'],['Explique Volume, OBV e RSI com histórico','livermore'],['Cenário macro e impacto em '+meta.tk,'dalio']].map(([lbl,ed])=>'<button type="button" class="btn s" data-tpro-ask="'+ed+'" data-tpro-q="'+E(lbl)+'">'+E(lbl)+'</button>').join('')+'</div>';
 }
 return '<aside class="tpro-side" style="width:'+pref.sideWidth+'px">'+
  '<div class="tpro-side-tabs">'+tabs.map(([k,l])=>'<button type="button" class="'+(pref.sideTab===k?'on':'')+'" data-tpro-sidetab="'+k+'">'+l+'</button>').join('')+'<button type="button" class="tpro-x" data-tpro-toggle="sideOpen" title="Recolher lateral">×</button></div>'+
  '<div class="tpro-side-body">'+content+'</div></aside>';
}

/* ---------- Painel Inferior Inteligente e Recolhível adaptado à Classe (Seções 16 & 17) ---------- */
function renderBottomPanel(meta){
 const tabs=bottomTabsForClass(meta.classe);
 const collapsed=pref.bottomState==='collapsed';
 let body='';
 if(!collapsed){
  if(pref.bottomTab==='evidencias'){
   body=state.evidencias&&root.DiarioEvidenciasEngine?.renderEvidenceHtml
    ?root.DiarioEvidenciasEngine.renderEvidenceHtml(state.evidencias).replace('<details class="ev-box">','<details class="ev-box" open>')
    :'<p class="tpro-empty">Carregue o histórico do ativo para visualizar percentis de Volume, OBV, RSI, Elástico e Relevância Estrutural.</p>';
  }else if(pref.bottomTab==='teses'){
   body=root.DiarioResearchTeses?.renderCentralTeses?root.DiarioResearchTeses.renderCentralTeses(''):'<p class="tpro-empty">Central de Teses indisponível.</p>';
  }else if(pref.bottomTab==='conselho'){
   body='<div class="tpro-bot-acts"><button type="button" class="btn s" data-tpro-ask="livermore" data-tpro-q="Parecer técnico bilateral completo">Livermore (Técnico)</button><button type="button" class="btn s" data-tpro-ask="graham" data-tpro-q="Parecer fundamentalista e valuation">Graham (Fundamentos)</button><button type="button" class="btn s" data-tpro-ask="munger" data-tpro-q="Inversão de risco e falhas">Munger (Crítico)</button><button type="button" class="btn s" data-tpro-ask="dalio" data-tpro-q="Regime macroeconômico e sensibilidade">Dalio (Macro)</button></div>';
  }else{
   const fund=root.DiarioAnalisesPlus?.avaliarAtivo?.(meta.tk)||null;
   body='<div class="tpro-bot-grid">'+
    '<div><span>Ativo / Classe</span><b>'+E(meta.tk)+' · '+E(meta.bolsa)+' ('+E(meta.moeda)+')</b></div>'+
    '<div><span>Último fechamento</span><b>'+fmt(state.candles.at(-1)?.c)+'</b></div>'+
    '<div><span>Nota Técnica</span><b>'+fmt(state.analysis?.buy?.score,1)+'/10</b></div>'+
    '<div><span>RSI(14) / RVOL</span><b>'+fmt(state.analysis?.buy?.metrics?.rsi14,1)+' / '+fmt(state.analysis?.buy?.metrics?.rvol,2)+'x</b></div>'+
    '<div><span>OBV</span><b>'+E(state.analysis?.buy?.metrics?.obvSignal||'—')+'</b></div>'+
    '<div><span>Tendência Dow</span><b>'+E(state.analysis?.buy?.structure?.dow?.trend||'—')+'</b></div>'+
   '</div><div class="tpro-bot-acts"><button type="button" class="btn s" data-fa-abrir="'+E(meta.tk)+'">Abrir Ficha Fundamentalista Completa</button><button type="button" class="btn s" data-tpro-cmd="'+E(meta.tk)+' FA">Comando '+E(meta.tk)+' FA</button><button type="button" class="btn s" data-tpro-cmd="'+E(meta.tk)+' DVD">Dividendos</button><button type="button" class="btn s" data-eb-open="fibo">Biblioteca de Estratégias</button></div>';
  }
 }
 return '<section class="tpro-bottom tpro-bot-'+pref.bottomState+'">'+
  '<div class="tpro-bot-bar"><div class="tpro-bot-tabs">'+tabs.map(([k,l])=>'<button type="button" class="'+(pref.bottomTab===k?'on':'')+'" data-tpro-bottab="'+k+'">'+l+'</button>').join('')+'</div>'+
  '<div class="tpro-bot-ctrls"><button type="button" data-tpro-botstate="collapsed" title="Recolher">_</button><button type="button" data-tpro-botstate="partial" title="Parcial">◫</button><button type="button" data-tpro-botstate="expanded" title="Expandir">□</button></div></div>'+
  (collapsed?'':'<div class="tpro-bot-body">'+body+'</div>')+'</section>';
}

/* ---------- Modo 2: Macro Global com preservação integral do Mapa Mundial (WMAP) ---------- */
function renderMacroGlobal(){
 const macroBtns=[
  ['WMAP','Mapa Mundial Interativo'],['WEI','Bolsas Mundiais'],['FX','Matriz de Moedas'],
  ['GC','Curvas de Juros'],['DIFUT','Curva DI'],['TD','Tesouro Direto'],
  ['CENB','Bancos Centrais (Copom/Fed)'],['WIRP','Probabilidades Monetárias'],
  ['ECFC','Boletim Focus'],['ECST','Indicadores Econômicos'],['ECO','Agenda Econômica'],
  ['CMDTY','Commodities'],['ADR','ADRs Brasileiras'],['TM','Máquina do Tempo']
 ];
 return '<section class="tpro-macro">'+
  '<div class="tpro-macro-head"><div><h3>Macro Global &amp; Mapa Mundial Interativo</h3><p>Todas as ferramentas macroeconômicas originais preservadas e acessíveis em um clique.</p></div>'+
  '<div class="tpro-macro-pills">'+macroBtns.map(([c,l])=>'<button type="button" class="btn s" data-tpro-cmd="'+c+'">'+E(l)+'</button>').join('')+'</div></div>'+
  '<div class="tpro-macro-hint"><p>Selecione <b>Mapa Mundial Interativo (WMAP)</b> ou qualquer indicador acima para abrir o módulo interativo original em tela ampliada dentro dos painéis do Terminal.</p></div></section>';
}

/* ---------- Render Principal ---------- */
function render(){
 const host=doc.getElementById('tpro-root');if(!host)return;
 const meta=classifyAsset(pref.ticker);
 const last=state.candles.at(-1),prev=state.candles.at(-2);
 const chg=last&&prev&&prev.c>0?((last.c/prev.c)-1)*100:null;
 const tfs=[['5m','5m'],['15m','15m'],['1h','1h'],['1d','1D'],['1w','1S'],['1M','1M']];
 const tools=[['cursor','Cursor / Mira',SVG.cursor],['hline','Linha Horizontal',SVG.hline],['trend','Linha de Tendência',SVG.trend],['rect','Retângulo / Zona S/R',SVG.rect],['fibo','Retração Fibonacci',SVG.fibo],['measure','Medição %',SVG.measure]];

 doc.body.classList.toggle('tpro-immersive',Boolean(pref.immersive&&state.active));
 const legacyTf=doc.querySelector('#app #tf413');
 if(legacyTf)legacyTf.style.display=(pref.mode==='pro')?'none':'';

 host.innerHTML=
  '<header class="tpro-top">'+
   '<div class="tpro-brand"><b>DIÁRIO TERMINAL PRO</b><nav class="tpro-modes">'+
    [['pro','Terminal Pro'],['macro','Macro Global'],['workspaces','Workspaces']].map(([k,l])=>'<button type="button" class="'+(pref.mode===k?'on':'')+'" data-tpro-mode="'+k+'">'+l+'</button>').join('')+
   '</nav></div>'+
   '<form class="tpro-cmd-form" data-tpro-cmdform="1"><input type="search" id="tpro-search-input" value="'+E(state.searchQuery)+'" placeholder="Ativo ou comando (ex.: PETR4, BTCUSDT, WMAP, GC, ECO)" autocomplete="off"><button type="submit">GO</button></form>'+
   '<div class="tpro-top-acts">'+
    '<button type="button" data-tpro-toggle="immersive" class="'+(pref.immersive?'on':'')+'">'+(pref.immersive?'Sair Imersivo':'Imersivo')+'</button>'+
    '<button type="button" data-tpro-toggle="chartOnly" class="'+(pref.chartOnly?'on':'')+'">Somente Gráfico</button>'+
    '<button type="button" data-tpro-fullscreen="1">Tela Cheia</button>'+
    '<button type="button" data-tpro-popout="1" class="tpro-desk-only">Nova Janela</button>'+
   '</div>'+
  '</header>'+
  (pref.mode==='macro'?renderMacroGlobal():pref.mode==='workspaces'?'':
   '<div class="tpro-subbar">'+
    '<div class="tpro-asset-chip"><button type="button" class="tpro-tk-btn" data-tpro-open-picker="1"><b>'+E(meta.tk)+'</b><span>'+E(meta.nome)+' · '+E(meta.bolsa)+'</span></button>'+
    '<div class="tpro-px"><b>'+fmt(last?.c)+'</b><small class="'+(chg==null?'':chg>=0?'up':'dn')+'">'+(chg==null?'—':(chg>=0?'+':'')+fmt(chg,2)+'%')+'</small></div></div>'+
    '<div class="tpro-tfs">'+tfs.map(([k,l])=>'<button type="button" class="'+(pref.tf===k?'on':'')+'" data-tpro-tf="'+k+'">'+l+'</button>').join('')+'</div>'+
    '<div class="tpro-chart-ctrls">'+
     '<button type="button" data-tpro-style="line" class="'+(pref.style==='line'?'on':'')+'">Linha</button>'+
     '<button type="button" data-tpro-style="candles" class="'+(pref.style==='candles'?'on':'')+'">Candles</button>'+
     '<button type="button" data-tpro-scale="1" class="'+(pref.scale==='log'?'on':'')+'">'+(pref.scale==='log'?'Log':'Lin')+'</button>'+
     '<select data-tpro-tpl="1" aria-label="Template operacional">'+Object.entries(TEMPLATES).map(([k,v])=>'<option value="'+k+'"'+(pref.template===k?' selected':'')+'>'+E(v.nome)+'</option>').join('')+'</select>'+
     '<button type="button" data-tpro-indtoggle="obv" class="'+(pref.indicators.includes('obv')?'on':'')+'">OBV</button>'+
     '<button type="button" data-tpro-indtoggle="rsi" class="'+(pref.indicators.includes('rsi')?'on':'')+'">RSI</button>'+
     '<button type="button" data-tpro-layertoggle="fiboRet" class="'+(pref.layers.fiboRet?'on':'')+'">Fibo</button>'+
     '<button type="button" data-tpro-ask="livermore" data-tpro-q="Analise este gráfico completo com evidências">Áurea</button>'+
     '<button type="button" data-tpro-export="png">PNG</button>'+
     '<button type="button" data-tpro-toggle="sideOpen" class="'+(pref.sideOpen&&!pref.chartOnly?'on':'')+'">Lateral</button>'+
    '</div>'+
   '</div>'+
   '<div class="tpro-work">'+
    (pref.toolsOpen&&!pref.chartOnly?'<aside class="tpro-tools" aria-label="Ferramentas gráficas">'+
     tools.map(([id,lbl,ic])=>'<button type="button" class="'+(pref.drawTool===id?'on':'')+'" data-tpro-tool="'+id+'" title="'+lbl+'">'+ic+'</button>').join('')+
     '<button type="button" class="'+(pref.magnet?'on':'')+'" data-tpro-toggle="magnet" title="Ímã nos candles">'+SVG.magnet+'</button>'+
     '<button type="button" class="'+(pref.showDrawings?'on':'')+'" data-tpro-toggle="showDrawings" title="Mostrar/ocultar desenhos">'+SVG.eye+'</button>'+
     '<button type="button" data-tpro-drawact="undo" title="Desfazer desenho">'+SVG.undo+'</button>'+
     '<button type="button" data-tpro-drawact="clear" title="Limpar desenhos">'+SVG.trash+'</button>'+
    '</aside>':'')+
    '<div class="tpro-center">'+
     '<div class="tpro-canvas-wrap"><canvas id="tpro-canvas"></canvas></div>'+
     (pref.chartOnly?'':renderBottomPanel(meta))+
    '</div>'+
    (pref.sideOpen&&!pref.chartOnly?renderSidePanel(meta):'')+
   '</div>')+
  (state.searchOpen?renderPicker():'');

 if(pref.mode==='pro')requestAnimationFrame(drawCanvas);
}

function renderPicker(){
 const q=state.searchQuery.trim().toLowerCase();
 const list=CATALOGO_BASE.filter(x=>!q||(x.tk+' '+x.nome+' '+x.bolsa+' '+x.classe+' '+x.keywords).toLowerCase().includes(q));
 return '<div class="tpro-picker-bg" data-tpro-closepicker="1"><div class="tpro-picker" role="dialog" aria-label="Seletor Universal de Ativos">'+
  '<header><b>Seletor Universal de Ativos e Mercados</b><button type="button" data-tpro-closepicker="1">Fechar</button></header>'+
  '<input type="search" data-tpro-picker-q="1" value="'+E(state.searchQuery)+'" placeholder="Buscar ticker, empresa, bolsa ou classe…" autocomplete="off">'+
  '<div class="tpro-picker-list">'+list.map(x=>'<button type="button" data-tpro-pick="'+E(x.tk)+'"><b>'+E(x.tk)+'</b><span>'+E(x.nome)+'</span><small>'+E(x.bolsa)+' · '+E(x.moeda)+'</small></button>').join('')+'</div></div></div>';
}

function runCommand(raw){
 const v=String(raw||'').trim();if(!v)return;
 const up=v.toUpperCase(),parts=up.split(/\s+/);
 // Se for um comando Bloomberg de painel (WMAP, GC, ECO, WEI, FX, etc.)
 if(parts.length===1&&/^(WMAP|WEI|FX|FXC|GC|DIFUT|TD|BTMM|CENB|WIRP|ECFC|ECST|ECO|CMDTY|ADR|TM|REL|CEN|OMON|OV|DQ|AUD|STAT|HELP|MON|NEWS|GLOBAL|CRYP)$/.test(up)){
  pref.mode='workspaces';savePref();render();
  root.TraderTerminalV413?.view?.('advanced');
  setTimeout(()=>root.DiarioTerminalTools?.run?.(up)||root.TRM?.roda?.(up),60);
  return;
 }
 // Se for "PETR4 FA" / "VALE3 DVD" / etc.
 if(parts.length>=2&&/^(FA|DES|DVD|EE|ERN|ANR|RV|HP|COMP|NEWS|TECH|OMON)$/.test(parts[1])){
  pref.mode='workspaces';savePref();render();
  root.TraderTerminalV413?.view?.('advanced');
  setTimeout(()=>root.DiarioTerminalTools?.run?.(up)||root.TRM?.roda?.(up),60);
  return;
 }
 // Caso contrário, abre o ativo diretamente no Gráfico Pro!
 const tk=parts[0].replace(/\.SA$/,'');
 pref.mode='pro';state.searchOpen=false;state.searchQuery='';
 void loadAsset(tk);
}

/* ---------- Ciclo de Vida (Monta apenas na aba Terminal, limpa ao sair) ---------- */
function mount(){
 const isTerm=typeof tab!=='undefined'&&tab==='term';
 const app=doc.querySelector('#app:not(.v503-fantasma)');
 if(!isTerm||!app){
  if(state.active){state.active=false;state.abort?.abort();doc.body.classList.remove('tpro-immersive');}
  return;
 }
 let host=app.querySelector('#tpro-root');
 if(!host){
  host=doc.createElement('section');host.id='tpro-root';host.className='tpro-root';
  app.prepend(host);
 }
 if(!state.active){
  state.active=true;
  render();
  if(!state.candles.length)void loadAsset(pref.ticker,pref.tf);
 }
}

/* ---------- Interações Canvas (Zoom, Pan, Mira, Desenhos t×p) ---------- */
doc.addEventListener('mousemove',e=>{
 const cv=e.target?.id==='tpro-canvas'?e.target:null;if(!cv||!state.chartMetrics)return;
 const r=cv.getBoundingClientRect(),x=e.clientX-r.left,m=state.chartMetrics;
 const idx=Math.floor(((x-m.padL)/m.plotW)*m.vis.length);
 state.hoverIdx=Math.max(0,Math.min(m.vis.length-1,idx));
 drawCanvas();
});
doc.addEventListener('wheel',e=>{
 if(e.target?.id!=='tpro-canvas')return;
 e.preventDefault();
 const delta=e.deltaY>0?12:-12;
 state.viewBars=Math.max(25,Math.min(state.candles.length||300,state.viewBars+delta));
 drawCanvas();
},{passive:false});
doc.addEventListener('click',e=>{
 if(e.target?.id==='tpro-canvas'&&pref.drawTool!=='cursor'&&state.chartMetrics){
  const r=e.target.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,m=state.chartMetrics;
  const idx=Math.max(0,Math.min(m.vis.length-1,Math.floor(((x-m.padL)/m.plotW)*m.vis.length)));
  const bar=m.vis[idx];
  const price=pref.magnet?bar.c:m.pAtY(y);
  const draws=getDrawings(pref.ticker,pref.tf);
  if(pref.drawTool==='hline'){
   draws.push({type:'hline',t1:bar.t,p1:price});
   setDrawings(pref.ticker,pref.tf,draws);drawCanvas();return;
  }
  if(!state.pendingPt){state.pendingPt={t1:bar.t,p1:price};return;}
  draws.push({type:pref.drawTool,t1:state.pendingPt.t1,p1:state.pendingPt.p1,t2:bar.t,p2:price});
  state.pendingPt=null;setDrawings(pref.ticker,pref.tf,draws);drawCanvas();return;
 }
 const el=e.target?.closest?.('[data-tpro-mode],[data-tpro-tf],[data-tpro-style],[data-tpro-scale],[data-tpro-toggle],[data-tpro-indtoggle],[data-tpro-layertoggle],[data-tpro-sidetab],[data-tpro-bottab],[data-tpro-botstate],[data-tpro-tool],[data-tpro-drawact],[data-tpro-pick],[data-tpro-open-picker],[data-tpro-closepicker],[data-tpro-cmd],[data-tpro-ask],[data-tpro-news-ai],[data-tpro-fullscreen],[data-tpro-popout],[data-tpro-export]');
 if(!el)return;
 e.preventDefault();
 if(el.dataset.tproMode){pref.mode=el.dataset.tproMode;savePref();if(pref.mode==='workspaces')root.TraderTerminalV413?.view?.('advanced');render();return}
 if(el.dataset.tproTf){void loadAsset(pref.ticker,el.dataset.tproTf);return}
 if(el.dataset.tproStyle){pref.style=el.dataset.tproStyle;savePref();render();return}
 if(el.dataset.tproScale){pref.scale=pref.scale==='log'?'linear':'log';savePref();render();return}
 if(el.dataset.tproToggle){const k=el.dataset.tproToggle;pref[k]=!pref[k];savePref();render();return}
 if(el.dataset.tproIndtoggle){const k=el.dataset.tproIndtoggle;pref.indicators=pref.indicators.includes(k)?pref.indicators.filter(x=>x!==k):[...pref.indicators,k];savePref();render();return}
 if(el.dataset.tproLayertoggle){const k=el.dataset.tproLayertoggle;pref.layers[k]=!pref.layers[k];savePref();render();return}
 if(el.dataset.tproSidetab){pref.sideTab=el.dataset.tproSidetab;savePref();render();return}
 if(el.dataset.tproBottab){pref.bottomTab=el.dataset.tproBottab;if(pref.bottomState==='collapsed')pref.bottomState='partial';savePref();render();return}
 if(el.dataset.tproBotstate){pref.bottomState=el.dataset.tproBotstate;savePref();render();return}
 if(el.dataset.tproTool){pref.drawTool=el.dataset.tproTool;state.pendingPt=null;savePref();render();return}
 if(el.dataset.tproDrawact){
  const draws=getDrawings(pref.ticker,pref.tf);
  if(el.dataset.tproDrawact==='undo')draws.pop();else draws.length=0;
  setDrawings(pref.ticker,pref.tf,draws);drawCanvas();return;
 }
 if(el.dataset.tproOpenPicker){state.searchOpen=true;state.searchQuery='';render();return}
 if(el.dataset.tproClosepicker){if(el===e.target||el.tagName==='BUTTON'){state.searchOpen=false;render();}return}
 if(el.dataset.tproPick){state.searchOpen=false;state.searchQuery='';pref.mode='pro';void loadAsset(el.dataset.tproPick);return}
 if(el.dataset.tproCmd){runCommand(el.dataset.tproCmd);return}
 if(el.dataset.tproFullscreen){
  const rEl=doc.getElementById('tpro-root');
  if(doc.fullscreenElement)doc.exitFullscreen?.();
  else if(rEl?.requestFullscreen)rEl.requestFullscreen().catch(()=>{pref.immersive=!pref.immersive;savePref();render();});
  else{pref.immersive=!pref.immersive;savePref();render();}
  return;
 }
 if(el.dataset.tproPopout){root.open(location.href,'diario-terminal-pro','width=1440,height=900');return}
 if(el.dataset.tproExport==='png'){
  const cv=doc.getElementById('tpro-canvas');if(!cv)return;
  const a=doc.createElement('a');a.download=pref.ticker+'-'+pref.tf+'.png';a.href=cv.toDataURL('image/png');a.click();return;
 }
 if(el.dataset.tproAsk&&typeof root.DiarioConselhoIA==='function'){
  const ed=el.dataset.tproAsk,q=el.dataset.tproQ||'Análise completa';
  const brief=state.evidencias&&root.DiarioEvidenciasEngine?.buildEvidenceBrief?root.DiarioEvidenciasEngine.buildEvidenceBrief(state.evidencias):'';
  root.DiarioConselhoIA(ed,'Terminal Pro · '+pref.ticker,q+' para '+pref.ticker+' ('+pref.market+' · '+pref.tf+').\n'+brief);return;
 }
 if(el.dataset.tproNewsAi&&typeof root.DiarioConselhoIA==='function'){
  root.DiarioConselhoIA('schwartz','Impacto de Notícia · '+pref.ticker,'Avalie o impacto condicional da manchete para '+pref.ticker+': "'+el.dataset.tproNewsAi+'". Diferencie fato observado de hipótese.');return;
 }
});
doc.addEventListener('change',e=>{
 const sel=e.target?.closest?.('[data-tpro-tpl]');if(!sel)return;
 const t=TEMPLATES[sel.value];if(!t)return;
 pref.template=sel.value;pref.indicators=[...t.indicators];pref.layers={...t.layers};savePref();render();
});
doc.addEventListener('input',e=>{
 if(e.target?.matches?.('[data-tpro-picker-q]')){state.searchQuery=e.target.value;render();doc.querySelector('[data-tpro-picker-q]')?.focus();}
});
doc.addEventListener('submit',e=>{
 if(!e.target?.matches?.('[data-tpro-cmdform]'))return;
 e.preventDefault();runCommand(doc.getElementById('tpro-search-input')?.value||'');
});
root.addEventListener('resize',()=>{if(state.active&&pref.mode==='pro')requestAnimationFrame(drawCanvas)});
root.TraderUI?.onRender?.('terminal-pro-v1085',mount);
root.DiarioColorLink?.registrar?.('tpro',{nome:'Terminal Pro',aplicar(tk){if(state.active&&tk&&tk!==pref.ticker)void loadAsset(tk);}});

const api=Object.freeze({VERSION:'v1085',mount,loadAsset,runCommand,classifyAsset,bottomTabsForClass,TEMPLATES,CATALOGO_BASE,getDrawings,setDrawings});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.DiarioTerminalPro=api;
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:{});
