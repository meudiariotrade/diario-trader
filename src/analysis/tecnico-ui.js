/* Análises Técnicas v762: duas sub-abas independentes, sem polling ou banco Supabase. */
(function(w,d){
'use strict';
/* v1526/Onda A: Dupla Confluência usa a mesma regra fundamentalista do Teses & Quant (src/shared/dupla-confluencia-v1526.js). */
function duplaFund1526(r){
 const DC=w.DiarioDuplaConfluencia;if(!DC||!r)return false;
 if(typeof r.fundamentals?.roe!=='number'||!Number.isFinite(r.fundamentals.roe))return false;
 let pj=null;try{pj=r.market==='BR'?w.DiarioAnalisesPlus?.precoJustoAtivo?.(r.ticker):null}catch{}
 return DC.fundamentoOk({nota:r.fund,roe:r.fundamentals?.roe,justo:pj?.justo,preco:pj?.preco});
}
const E=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[ch]));
const fmt=(v,n=1)=>v==null||!Number.isFinite(Number(v))?'N/D':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n});
// v1433: retorno sobre o risco no mesmo padrão em todo o Research ("vezes o risco", sem notação R/R).
const vezesRisco=(v,curto)=>v==null||!Number.isFinite(Number(v))?'N/D':fmt(v,1)+(curto?'x':' vezes o risco');
const pairs=['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','LINKUSDT','AVAXUSDT','DOTUSDT','LTCUSDT','BCHUSDT','UNIUSDT','TRXUSDT','XLMUSDT','ATOMUSDT','NEARUSDT','APTUSDT','SUIUSDT','TONUSDT'];
const basicBR=['PETR4','VALE3','ITUB4','BBDC4','BBAS3','WEGE3','ABEV3','B3SA3','PRIO3','RENT3','SUZB3','AXIA3','BPAC11','RADL3','GGBR4','VIVT3'];
const basicUS=['AAPL','MSFT','NVDA','AMZN','GOOGL','META','AVGO','TSLA','AMD','NFLX','JPM','V','XOM','CVX','PBR','LLY','COST','UNH'];
const presets=[['todos','Todos (Nota Geral)'],['fibo','Fibonaccing · Filé Mignon + 4-Barras'],['pisani','Pisani · Breakout + OBV Rompido'],['minervini','Minervini · 8/8 + VCP'],['dupla','Dupla Confluência · Fundam. + Técnico'],['afastamento','Pisani · Afastamento SMA20'],['squeeze','Bollinger · Squeeze'],['protecao','Proteção de Carteira · Exaustão'],['oneil','O\'Neil: CAN SLIM + Cup & Handle / Flat Base'],['pocket','O\'Neil: Pocket Pivot (Entrada Antecipada)'],['stormer','Stormer: Setup 9.1/9.2/9.3 & PFR'],['stormer-trap','Stormer: Trap / Armadilha'],['lemos','Lemos: Cruzamento EMA 9 x 21 + 1-2-3'],['pring','Pring: KST + Virada de Momentum'],['tchacabum','Tchacabum · Reversão MMA21 (Antecipação)']];
const radarPresets=[['radar-obv','Radar · OBV Antecipador'],['radar-fibo','Radar · Fibonacci Estrutural'],['radar-pre','Radar · Pré-rompimentos'],['radar-pullback','Radar · Pullbacks em Tendência'],['radar-acum','Radar · Acumulação'],['radar-dist','Radar · Distribuição'],['radar-div','Radar · Divergências (OBV/RSI)'],['radar-lider','Radar · Liderança Relativa (RS ≥ 80)'],['radar-exaustao','Radar · Exaustão / Esticados'],['radar-falso','Radar · Falsos Rompimentos / Traps']];
const stageOptions=[['all','Todos os estágios'],['confirmado','Confirmados'],['pre_rompimento','Pré-rompimentos'],['pullback','Pullbacks'],['em_formacao','Em formação'],['exaustao','Exaustão'],['invalidado','Invalidados']];
const stageLabels={confirmado:'Confirmado',pre_rompimento:'Pré-rompimento',pullback:'Pullback',em_formacao:'Em formação',exaustao:'Exaustão',invalidado:'Invalidado'};
const marketMeta=mkt=>mkt==='CRYPTO'?{label:'Cripto 24/7',currency:'USDT',symbol:'US$',benchmark:'BTCUSDT',session:'24/7'}:mkt==='US'?{label:'EUA (NYSE/Nasdaq)',currency:'USD',symbol:'US$',benchmark:'S&P 500',session:'NYSE/Nasdaq'}:{label:'Brasil (B3)',currency:'BRL',symbol:'R$',benchmark:'IBOV',session:'B3'};
const fmtMoney=(v,mkt)=>{if(v==null||!Number.isFinite(Number(v)))return 'N/D';const p=marketMeta(mkt).symbol;return p+' '+fmt(v,2);};
const create=()=>({tf:'1d',dir:'both',filter:'all',preset:'todos',stage:'all',search:'',chartTk:'',chartHidden:false,modoPro:true,aia:false,rows:[],universe:[],next:0,loading:false,autoScan:false,worker:null,workerReject:null,abort:null,error:'',info:'',detail:'',updatedAt:'',busyPDF:false,progress:0,token:0,source:'',owner:'',unavailable:[],coverage:{totalUniverso:0,elegiveis:0,filtrados:0,analisados:0,pendentes:0,indisponiveis:0}});
const states={br:create(),world:create()};
/* v866: color linking — abre o detalhe técnico do ativo vindo de outro painel do mesmo grupo. */
for(const m of ['br','world'])w.DiarioColorLink?.registrar('tec-'+m,{nome:m==='br'?'Técnico Brasil':'Técnico EUA & Cripto',aplicar(tk){const s=states[m],r=s.rows.find(x=>x.ticker===tk||String(x.ticker).replace(/USDT$/,'')===tk);if(!r)return;s.chartTk=r.ticker;s.detail=r.ticker;if(current===m){render();void historicoNoDetalhe(m,s.detail)}}});
let current='',observer=null;
const owner=()=>typeof SESS!=='undefined'&&SESS?.uid?SESS.uid:'local';
const holdings=()=>{try{return w.DiarioScreeners?.holdings?.()||[]}catch{return []}};
const watchList=()=>{try{return Array.isArray(w.S?.watch)?w.S.watch.map(x=>String(x).toUpperCase()):[]}catch{return []}};
function toggleWatch(tk){
 const t=String(tk||'').toUpperCase();if(!t)return false;
 try{
  if(typeof w.S==='object'&&w.S){
   w.S.watch=Array.isArray(w.S.watch)?w.S.watch:[];
   const has=w.S.watch.map(x=>String(x).toUpperCase()).includes(t);
   if(has)w.S.watch=w.S.watch.filter(x=>String(x).toUpperCase()!==t);
   else w.S.watch.push(t);
   if(typeof w.save==='function')w.save();
   if(typeof w.toast==='function')w.toast(has?t+' removido da watchlist.':t+' adicionado à watchlist.');
   return !has;
  }
 }catch{}
 return false;
}
function markHoldings(rows){const own=new Set(holdings().map(x=>String(x.ticker).toUpperCase())),wl=new Set(watchList());return rows.map(x=>({...x,holding:own.has(x.ticker)||own.has(x.bdr),watching:wl.has(x.ticker)}))}
function db(){
 return new Promise(resolve=>{
  if(!w.indexedDB)return resolve(null);
  try{const r=indexedDB.open('diario-tecnico-v762',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('data'))r.result.createObjectStore('data',{keyPath:'key'})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);r.onblocked=()=>resolve(null)}catch{resolve(null)}
 });
}
async function store(key,item){
 const base=await db();if(!base)return;
 return new Promise(resolve=>{try{const tx=base.transaction('data','readwrite');tx.objectStore('data').put({key,version:'tecnico-787.1',when:Date.now(),item});tx.oncomplete=()=>{base.close();resolve()};tx.onerror=()=>{base.close();resolve()}}catch{base.close();resolve()}});
}
async function read(key,ttl){
 const base=await db();if(!base)return null;
 return new Promise(resolve=>{try{const tx=base.transaction('data','readonly'),r=tx.objectStore('data').get(key);r.onsuccess=()=>resolve(r.result?.version==='tecnico-787.1'&&Date.now()-r.result.when<ttl?r.result.item:null);r.onerror=()=>resolve(null);tx.oncomplete=()=>base.close()}catch{base.close();resolve(null)}});
}
async function fundamental(m,signal){
 let snap=null;
 if(w.indexedDB)try{
  const base=await new Promise(resolve=>{const r=indexedDB.open('diario-screeners-publicos-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);r.onupgradeneeded=()=>resolve(null)});
  if(base&&base.objectStoreNames.contains('snapshots'))snap=await new Promise(resolve=>{const tx=base.transaction('snapshots'),r=tx.objectStore('snapshots').get(m);r.onsuccess=()=>resolve(r.result?.data||null);r.onerror=()=>resolve(null);tx.oncomplete=()=>base.close()});else base?.close();
 }catch{}
 const enr=async d=>(m==='US'&&d&&typeof w.DiarioScreeners?.enriquecerSEC==='function')?(await w.DiarioScreeners.enriquecerSEC(d).catch(()=>d)):d;
 if(snap?.universe_complete&&Array.isArray(snap.universe_rows))return await enr(snap);
 const base=edgeBase();
 try{const response=await fetch(base+'/v1/screeners?market='+m+'&snapshot=1&universe=1',{signal,cache:'force-cache'});if(response.ok){const data=await response.json();if(data?.universe_complete&&Array.isArray(data.universe_rows))return await enr(data)}}catch(e){if(signal.aborted)throw e}
 return await enr(snap);
}
function edgeBase(){
 // O host fica fechado ao Worker já autorizado na CSP; nunca aceita URL arbitrária.
 const fallback='https://diario-screeners-quant.lucianosilva43567.workers.dev';
 try{const supplied=new URL(w.DIARIO_SCREENERS_EDGE_URL||fallback);
  return supplied.protocol==='https:'&&supplied.hostname.endsWith('.workers.dev')?supplied.origin:fallback;
 }catch{return fallback}
}
const validTicker=(v,market)=>market==='BR'?/^[A-Z]{4}\d{1,2}$/.test(v):/^[A-Z]{1,5}(?:\.[A-Z])?$/.test(v);
function candidates(s,m,snapshot){
 const region=m==='br'?'BR':'US',data=(snapshot?.universe_rows||[]);
 const minLiq=region==='BR'?1e6:2e6;
 const mapped=data.map(row=>{
  const ticker=String(row.ticker||'').toUpperCase(),market=region;
  const liq=Number(region==='BR'?row.liquidez_diaria_brl:row.avg_daily_volume_usd);
  return {ticker,market,name:row.empresa||row.company_name||ticker,bdr:row.bdr_ticker||'',liquidity:Number.isFinite(liq)?liq:0,fund:Number(row[region==='BR'?'score_quant_br':'score_quant_us'])||null,
   fundamentals:Object.fromEntries(['eps_growth_yoy','eps_growth_qoq','eps_growth_yoy_q','eps_acceleration','eps_growth_annual_3y','eps_anos_positivos_3a','revenue_growth_yoy','revenue_growth_qoq','revenue_growth_yoy_q','roe','roic','margem_liquida','margin_expansion','buyback_yield','shares_outstanding','earnings_surprise_pct','analyst_revisions','sector_rs','catalysts','institutional_sponsorship_verified'].map(k=>[k,Array.isArray(row[k])?row[k]:typeof row[k]==='number'&&Number.isFinite(row[k])?row[k]:row[k]===true?true:row[k]===false?false:null]))};
 });
 const from=mapped.filter(x=>validTicker(x.ticker,x.market)&&x.liquidity>=minLiq);
 const pool=data.length?from:((region==='BR'?basicBR:basicUS).map(ticker=>({ticker,market:region,name:ticker,bdr:'',liquidity:0,fund:null})));
 const merged=new Map(pool.map(x=>[x.ticker,x]));
 for(const h of holdings()){
  const ticker=String(h.ticker||'').toUpperCase();
  if(validTicker(ticker,region)&&!merged.has(ticker))merged.set(ticker,{ticker,market:region,name:ticker,bdr:'',liquidity:0,fund:null});
 }
 const listed=[...merged.values()].sort((a,b)=>b.liquidity-a.liquidity);
 const crypto=pairs.map(ticker=>({ticker,market:'CRYPTO',name:ticker.replace('USDT',' / USDT'),bdr:'',liquidity:0,fund:null}));
 const result=m==='br'?listed:listed.slice(0,60).concat(crypto.slice(0,20),listed.slice(60));
 const totalRaw=data.length?(data.length+(m==='br'?0:crypto.length)):result.length;
 s.coverage={
  totalUniverso:Math.max(totalRaw,result.length),
  elegiveis:result.length,
  filtrados:Math.max(0,totalRaw-result.length),
  analisados:s.rows.length,
  pendentes:Math.max(0,result.length-s.next),
  indisponiveis:(s.unavailable||[]).length
 };
 return result;
}
function barrasRecentes(rows,asset,tf){
 if(!Array.isArray(rows)||rows.length<250)return false;
 const last=rows.at(-1),seconds=Array.isArray(last)?Number(last[0]):Number(last?.t);
 const age=Date.now()-seconds*1000,days=(tf==='1d'?(asset.market==='CRYPTO'?2:7):(asset.market==='CRYPTO'?1:5));
 return Number.isFinite(age)&&age>=-3600000&&age<=days*86400000;
}
async function candles(asset,tf,signal){
 const key='candles|'+asset.market+'|'+asset.ticker+'|'+tf,ttl=tf==='1d'?6*3600000:10*60000;
 const hit=await read(key,ttl);if(barrasRecentes(hit?.candles,asset,tf)&&(tf!=='1d'||hit.candles.length>=400))return hit;
 // Reaproveita exclusivamente OHLCV local completo do gráfico legado, nunca snapshots de preço isolado.
 try{const h=typeof LVGC==='object'?LVGC[asset.ticker+'|'+tf]:null;
  const c=h?.v?.candles;
  if(!h?.v?.proxy&&barrasRecentes(c,asset,tf)&&(tf!=='1d'||c.length>=400)&&Date.now()-Number(h.ts)<ttl&&c.every(x=>Array.isArray(x)&&x.length>=6&&Number.isFinite(Number(x[5])))){
   const result={candles:c,source:'Histórico em cache do Terminal',fetchedAt:new Date(h.ts).toISOString()};
   void store(key,result);return result;
  }
 }catch{}
 // Se uma ponte já oferecer OHLCV validado, reaproveitar sem outra requisição.
 try{const local=w.DiarioTecnicoFeeds?.getCandles?.(asset.ticker,tf,asset.market);
  if(barrasRecentes(local,asset,tf)&&(tf!=='1d'||local.length>=400)){
   const result={candles:local,source:'Cache local validado',fetchedAt:new Date().toISOString()};
   void store(key,result);return result;
  }
 }catch{}
 const normMarket=String(asset.market||'BR').trim().toUpperCase();
 const normTicker=String(asset.ticker||'').trim().toUpperCase().replace(/\.SA$/,'');
 const normTf=tf==='60m'?'1h':tf;
 const url=edgeBase()+'/v1/tecnico-candles?market='+encodeURIComponent(normMarket)+'&ticker='+encodeURIComponent(normTicker)+'&tf='+encodeURIComponent(normTf);
 const response=await fetch(url,{signal,cache:'force-cache'});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok||!payload.ok)throw Error(payload.error||'Candles HTTP '+response.status);
 const quality=w.DiarioHistoricoQualidade?.audit(payload,{ticker:asset.ticker,market:asset.market,tf,now:Date.now(),contract:w.DiarioFeedContrato});
 if(!quality?.valid)throw Error('Histórico não homologado: '+String(quality?.reason||'sem módulo de auditoria').slice(0,120));
  if(!barrasRecentes(payload.candles,asset,tf)||(tf==='1d'&&payload.candles.length<400))
  throw Error('Não confirmado / Não calculável — histórico diário incompleto, mínimo 400 candles');
 const adjusted=quality.adjustedVerified&&Array.isArray(quality.adjustedCandles)?quality.adjustedCandles:null;
 const result={candles:payload.candles,adjustedCandles:adjusted,source:payload.source,fetchedAt:payload.fetchedAt};
 void store(key,result);return result;
}
async function receive(asset,tf,signal){
 const primary=await candles(asset,tf,signal);
 let daily=primary,higher=null;
 if(tf!=='1d')daily=await candles(asset,'1d',signal);
 if(tf==='15m')higher=await candles(asset,'1h',signal);
 if(tf==='1h')higher=daily;
 return {...asset,candles:primary.candles,daily:daily.candles,adjustedDaily:daily.adjustedCandles||null,higher:higher?.candles||null,source:primary.source,updatedAt:primary.fetchedAt};
}
const active=()=>current&&d.querySelector('#an-root [data-tech-root="'+current+'"]');
const sincAia=()=>{try{w.DiarioAnalistaIA?.sincronizar?.()}catch{}};
const sincPro=()=>{try{const s=current&&states[current];if(!s||!s.modoPro||s.aia||s.chartHidden)return;const el=d.getElementById('op1611-tech-mount');if(el&&w.DiarioOsciladoresPro)w.DiarioOsciladoresPro.mount(el,{ticker:el.dataset.opTk,market:el.dataset.opMkt,tf:el.dataset.opTf});}catch{}};
function render(){
 if(!current||!active()||typeof tab!=='undefined'&&tab!=='analises')return;
 if(mesaDe(current)!=='varredura'){renderMesa(current);return}
 queueMicrotask(()=>{sincAia();sincPro();});
 const root=d.getElementById('an-root');if(!root)return;
 const m=current,s=states[m];
 const tvPanel=root.querySelector('.tech-tv-panel');
 const mount=root.querySelector('#tech-tv-mount');
 const bar=root.querySelector('#tech-tv-bar');
 const body=root.querySelector('#tech-main-body');
 const sideEl=root.querySelector('[data-tech-side="'+m+'"]');
 const mvTopEl=root.querySelector('#tech-mv-top');
 // v1369: atualização cirúrgica sem destruir o iframe do TradingView quando o ativo/tf/tema não mudou
 if(mount&&bar&&body){
  const parts=buildParts(m);
  const sameChart=mount.dataset.tvKey===parts.tvKey;
  if(sameChart){
   const abertos=[...root.querySelectorAll('details[open]')].map(dt=>dt.id||dt.querySelector('summary')?.textContent?.trim().slice(0,50)).filter(Boolean);
   const livEl=body.querySelector('[data-liv-panel]');
   const livTk=livEl?.innerHTML?livEl.dataset.livPanel:'',livHtml=livTk?livEl.innerHTML:'';
   if(mvTopEl&&mvTopEl._h!==parts.mvTopHtml){mvTopEl.innerHTML=parts.mvTopHtml;mvTopEl._h=parts.mvTopHtml;}
   if(tvPanel)tvPanel.hidden=!!parts.hideTvPanel;
   if(bar._h!==parts.barHtml){bar.innerHTML=parts.barHtml;bar._h=parts.barHtml;}
   mount.hidden=!!parts.chartHidden;
   if(body._h!==parts.bodyHtml){
    body.innerHTML=parts.bodyHtml;body._h=parts.bodyHtml;
    if(livTk&&livHtml){const nh=body.querySelector('[data-liv-panel="'+livTk+'"]');if(nh)nh.innerHTML=livHtml;}
   }
   if(sideEl&&sideEl._h!==parts.sideInner){
    const hadFocus=d.activeElement?.matches?.('[data-tech-search]');
    const selStart=hadFocus?d.activeElement.selectionStart:null;
    sideEl.innerHTML=parts.sideInner;sideEl._h=parts.sideInner;
    if(hadFocus){const f=sideEl.querySelector('[data-tech-search]');if(f){f.focus();if(selStart!=null)f.setSelectionRange(selStart,selStart);}}
   }
   if(abertos.length){const set=new Set(abertos);root.querySelectorAll('details').forEach(dt=>{const k=dt.id||dt.querySelector('summary')?.textContent?.trim().slice(0,50);if(k&&set.has(k))dt.open=true;});}
   return;
  }
  // Apenas o ativo/tf/tema/visibilidade do gráfico mudou: atualiza o iframe e o conteúdo sem recarregar a página inteira
  if(tvPanel)tvPanel.hidden=!!parts.hideTvPanel;
  mount.dataset.tvKey=parts.tvKey;
  mount.innerHTML=parts.frameHtml;
  mount.hidden=!!parts.chartHidden;
  if(mvTopEl&&mvTopEl._h!==parts.mvTopHtml){mvTopEl.innerHTML=parts.mvTopHtml;mvTopEl._h=parts.mvTopHtml;}
  bar.innerHTML=parts.barHtml;bar._h=parts.barHtml;
  body.innerHTML=parts.bodyHtml;body._h=parts.bodyHtml;
  if(sideEl&&sideEl._h!==parts.sideInner){sideEl.innerHTML=parts.sideInner;sideEl._h=parts.sideInner;}
  return;
 }
 const html=w.DiarioAnalises.view();
 if(root._techHtml===html&&root.childElementCount>0)return;
 const abertos=[...root.querySelectorAll('details[open]')].map(dt=>dt.id||dt.querySelector('summary')?.textContent?.trim().slice(0,50)).filter(Boolean);
 w.DiarioScrollAbas?.capture(root);root.outerHTML=html;
 const novo=d.getElementById('an-root');
 if(novo){
  novo._techHtml=html;
  if(abertos.length){const set=new Set(abertos);novo.querySelectorAll('details').forEach(dt=>{const k=dt.id||dt.querySelector('summary')?.textContent?.trim().slice(0,50);if(k&&set.has(k))dt.open=true;});}
  w.DiarioScrollAbas?.restore(novo);
 }
}
function side(r,s){
 if(s.dir==='buy')return ['buy',r.buy];
 if(s.dir==='sell')return ['sell',r.sell];
 const a=r.buy?.score??-1,b=r.sell?.score??-1;return a>=b?['buy',r.buy]:['sell',r.sell];
}
function stageOf(x){
 if(!x?.valid)return 'invalidado';
 if(x.stage)return x.stage;
 if(x.eligible)return 'confirmado';
 if(x.fib?.exhausted||(x.flags||[]).includes('Esticado'))return 'exaustao';
 if(x.pisani?.pullback)return 'pullback';
 return 'em_formacao';
}
function qualifies(r,s){
 const [key,x]=side(r,s),valid=x?.valid;
 if(!valid)return false;
 if(s.filter==='us'&&r.market!=='US'||s.filter==='crypto'&&r.market!=='CRYPTO')return false;
 if(s.stage&&s.stage!=='all'&&stageOf(x)!==s.stage)return false;
 if(s.search&&!r.ticker.includes(s.search.toUpperCase())&&!r.name.toUpperCase().includes(s.search.toUpperCase()))return false;
 const rad=x.radars||{};
 const evalCanon=w.DiarioTecnicoEngine?.evaluateStrategySignal;
 switch(s.preset){
  case 'fibo':return evalCanon?evalCanon('fibo',x,{dir:key}).matched:!!(x.fib.zone&&x.turn?.confirmed&&x.turn?.cisd);
  case 'pisani':return evalCanon?evalCanon('pisani',x,{dir:key}).matched:!!(x.pisani.breakout&&x.metrics.obvConfirmed&&x.pisani.pullback);
  case 'minervini':return evalCanon?evalCanon('minervini',x,{dir:key}).matched:(x.minervini.score===8&&x.vcp===true);
  case 'dupla':return duplaFund1526(r)&&(r.buy.eligible||r.sell.eligible);
  case 'afastamento':return evalCanon?evalCanon('afastamento',x,{dir:key}).matched:!!x.pisani.away;
  case 'squeeze':return evalCanon?evalCanon('squeeze',x,{dir:key}).matched:!!(x.bollinger.squeeze||x.bollinger.breakout);
  case 'protecao':return evalCanon?evalCanon('protecao',x,{dir:key,holding:!!r.holding}).matched:!!(r.holding&&(x.fib.exhausted||x.elliott.valid));
  case 'oneil':return evalCanon?evalCanon('oneil',x,{dir:key}).matched:(key==='buy'&&!!(x.institutional?.cupHandle?.armed||x.institutional?.flatBase?.armed||x.institutional?.doubleBottom?.armed));
  case 'pocket':return evalCanon?evalCanon('pocket',x,{dir:key}).matched:(key==='buy'&&!!x.institutional?.pocket?.armed);
  case 'stormer':return evalCanon?evalCanon('stormer',x,{dir:key}).matched:!!(x.institutional?.stormer?.setup91?.armed||x.institutional?.stormer?.setup92?.armed||x.institutional?.stormer?.setup93?.armed||x.institutional?.stormer?.pfr?.armed);
  case 'stormer-trap':return evalCanon?evalCanon('stormer-trap',x,{dir:key}).matched:!!x.institutional?.stormer?.trap?.armed;
  case 'lemos':return evalCanon?evalCanon('lemos',x,{dir:key}).matched:!!(x.institutional?.lemos?.ema921?.armed||x.institutional?.lemos?.reversal123?.armed);
  case 'pring':return evalCanon?evalCanon('pring',x,{dir:key}).matched:!!x.institutional?.pring?.armed;
  case 'tchacabum':return evalCanon?evalCanon('tchacabum',x,{dir:key}).matched:!!x.institutional?.tchacabum?.armed;
  case 'radar-obv':return !!rad.obvAntecipador;
  case 'radar-fibo':return !!rad.fiboEstrutural;
  case 'radar-pre':return !!rad.preRompimento;
  case 'radar-pullback':return !!rad.pullback;
  case 'radar-acum':return !!rad.acumulacao;
  case 'radar-dist':return !!rad.distribuicao;
  case 'radar-div':return !!rad.divergencia;
  case 'radar-lider':return !!rad.lideranca;
  case 'radar-exaustao':return !!rad.exaustao;
  case 'radar-falso':return !!rad.falsoRompimento;
  default:return true;
 }
}
function selectedRows(s){return markHoldings(s.rows).filter(r=>qualifies(r,s)).sort((a,b)=>(side(b,s)[1]?.score??-1)-(side(a,s)[1]?.score??-1)||a.ticker.localeCompare(b.ticker))}
function autoTop(s){
 return selectedRows(s).filter(r=>{
  const [direction,x]=side(r,s),plan=x?.plan||{};
  // Não usar ativo sem candles, sem OBV/RS ou alvos negativos só para preencher dez posições.
  const prices=['entry','stop','target1','target2a','target2','targetFinal'];
  return x?.valid&&x.eligible&&x.barCount>=250&&x.flags.length===0&&
   x.metrics?.obvConfirmed&&Number.isFinite(x.metrics.rs)&&
   Number.isFinite(plan.rr)&&plan.rr>=1.5&&
   prices.every(key=>Number.isFinite(plan[key])&&plan[key]>0)&&
   (direction==='buy'?plan.stop<plan.entry&&plan.target1>plan.entry:
      plan.stop>plan.entry&&plan.target1<plan.entry);
 }).slice(0,10).map(r=>({...r,pdfSide:side(r,s)[0]}));
}
function avisoPdfInsuficiente(s,quantidade){
 const message='Encontrados '+quantidade+' de 10 ativos validados no cenário atual. '+
  'O dossiê completo exige 10 ativos com histórico de candles válido, '+
  'OBV e força relativa confirmados, risco/retorno >= 1,5, preços positivos e sem sinais esticados. '+
  (s.loading?'Aguarde a carga de candles.':'Atualize os candles ou amplie o cenário e carregue mais ativos.');
 s.error=message;render();if(typeof w.alert==='function')w.alert(message);
}

function badges(r,x){
 const st=stageOf(x);
 const stTag='<span class="tech-tag tech-st-'+st+'">'+E(stageLabels[st]||st)+'</span>';
 return stTag+(x.eligible?'<span class="tech-tag good">SETUP CONFIRMADO</span>':'')+(x.metrics?.obvConfirmed?'<span class="tech-tag good">'+E(x.metrics.obvSignal||'OBV CONFIRMADO')+'</span>':'')+(x.metrics?.mtf===true?'<span class="tech-tag">MTF ALINHADO</span>':'')+(x.fib?.cluster?'<span class="tech-tag">FIBO CLUSTER</span>':'')+(x.radars?.obvAntecipador?'<span class="tech-tag">OBV ANTECIPADOR</span>':'')+(x.radars?.falsoRompimento?'<span class="tech-tag bad">FALSO ROMPIMENTO</span>':'')+(x.flags||[]).map(y=>'<span class="tech-tag bad">'+E(y)+'</span>').join('');
}
function opportunityBoard(s){
 const base=s.rows.filter(r=>(s.filter==='us'?r.market==='US':s.filter==='crypto'?r.market==='CRYPTO':true));
 const buys=base.filter(r=>r.buy?.eligible).length;
 const sells=base.filter(r=>r.sell?.eligible).length;
 const pre=base.filter(r=>stageOf(side(r,s)[1])==='pre_rompimento').length;
 const pb=base.filter(r=>stageOf(side(r,s)[1])==='pullback').length;
 const form=base.filter(r=>stageOf(side(r,s)[1])==='em_formacao').length;
 const ex=base.filter(r=>{const st=stageOf(side(r,s)[1]);return st==='exaustao'||st==='invalidado'}).length;
 const cards=[
  ['confirmado','buy','Compras confirmadas',buys,'up'],
  ['confirmado','sell','Vendas confirmadas',sells,'dn'],
  ['pre_rompimento','','Pré-rompimentos',pre,'gold'],
  ['pullback','','Pullbacks',pb,'gold'],
  ['em_formacao','','Em formação',form,'mut'],
  ['exaustao','','Exaustão / Inv.',ex,'dn']
 ];
 return '<div class="tech-opp-board" role="group" aria-label="Painel geral de oportunidades">'+cards.map(([st,dir,label,val,tone])=>{
  const on=(s.stage===st&&(!dir||s.dir===dir));
  return '<button type="button" class="tech-opp-card '+tone+(on?' on':'')+'" data-tech-board-stage="'+st+'" data-tech-board-dir="'+dir+'"><span>'+label+'</span><b>'+val+'</b></button>';
 }).join('')+'</div>';
}
function coverageBar(s,m){
 const cov=s.coverage||{};
 const eleg=cov.elegiveis||s.universe.length||0;
 const analis=s.rows.length;
 const indisp=(s.unavailable||[]).length;
 const pend=Math.max(0,eleg-s.next);
 const filt=cov.filtrados||0;
 const donePct=eleg?Math.min(100,Math.round((Math.min(s.next,eleg)/eleg)*100)):0;
 const meta=m==='br'?marketMeta('BR'):s.filter==='crypto'?marketMeta('CRYPTO'):s.filter==='us'?marketMeta('US'):{label:'EUA & Cripto',currency:'USD / USDT',benchmark:'S&P 500 · BTCUSDT',session:'NYSE/Nasdaq · 24/7'};
 return '<div class="tech-cov-box">'+
  '<div class="tech-cov-top"><span><b>'+E(meta.label)+'</b> · Moeda '+E(meta.currency)+' · Benchmark '+E(meta.benchmark)+' · Validação em candles fechados</span><span class="tech-num">'+donePct+'% varrido</span></div>'+
  '<div class="tech-cov-bar"><i style="width:'+donePct+'%"></i></div>'+
  '<div class="tech-cov-pills">'+
   '<span>Elegíveis <b>'+eleg+'</b></span>'+
   '<span>Filtrados (liquidez) <b>'+filt+'</b></span>'+
   '<span>Analisados <b>'+analis+'</b></span>'+
   '<span>Pendentes <b>'+pend+'</b></span>'+
   '<span>Indisponíveis <b>'+indisp+'</b></span>'+
  '</div></div>';
}
function miniChartSvg(x,direction){
 const pts=Array.isArray(x.sparkline)&&x.sparkline.length>=5?x.sparkline:null;
 if(!pts)return '';
 const plan=x.plan||{};
 const vals=[...pts,plan.entry,plan.stop,plan.target1].filter(v=>Number.isFinite(Number(v))&&Number(v)>0).map(Number);
 const min=Math.min(...vals),max=Math.max(...vals),span=Math.max(max-min,max*0.005,0.01);
 const W=260,H=64,pad=5;
 const toX=i=>pad+(i/(pts.length-1))*(W-pad*2);
 const toY=v=>H-pad-((v-min)/span)*(H-pad*2);
 const line=pts.map((v,i)=>toX(i).toFixed(1)+','+toY(v).toFixed(1)).join(' ');
 const area=line+' '+toX(pts.length-1).toFixed(1)+','+(H-pad)+' '+toX(0).toFixed(1)+','+(H-pad);
 const col=direction==='buy'?'#10B981':'#EF4444';
 const refLine=(val,stroke)=>Number.isFinite(Number(val))&&Number(val)>0?'<line x1="'+pad+'" x2="'+(W-pad)+'" y1="'+toY(Number(val)).toFixed(1)+'" y2="'+toY(Number(val)).toFixed(1)+'" stroke="'+stroke+'" stroke-width="1" stroke-dasharray="3 3" opacity="0.8"/>':'';
 return '<svg viewBox="0 0 '+W+' '+H+'" class="tech-spark" role="img" aria-label="Gráfico de candles fechados">'+
  refLine(plan.target1,'#10B981')+refLine(plan.entry,'#D4A017')+refLine(plan.stop,'#EF4444')+
  '<polygon points="'+area+'" fill="'+col+'" opacity="0.12"/>'+
  '<polyline points="'+line+'" fill="none" stroke="'+col+'" stroke-width="1.6" stroke-linejoin="round"/>'+
  '</svg>';
}
function fmtDataSinal(iso){
 if(!iso)return '';
 try{return new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}catch{return String(iso).slice(0,10)}
}
function dataSinalMap(){
 const map=new Map();
 try{
  const log=w.DiarioResearchTeses?.historicoSinaisTecnico?.()||[];
  for(const it of log){const k=it.ticker+'|'+it.dir;if(!map.has(k))map.set(k,it.geradoEm||it.atualizadoEm);}
  const at=w.DiarioResearchTeses?.sinaisTecnico?.()||[];
  for(const it of at){const k=it.ticker+'|'+it.dir;if(!map.has(k))map.set(k,it.geradoEm||it.em);}
 }catch{}
 return map;
}
/* v1643: o antigo "Histórico de Sinais Gerados" virou o resumo do Placar dos sinais (carteiras Swing e Opções),
 * para o app não ter duas telas com sinais diferentes. */
function renderHistoricoSinaisTec(m){
 const RT=w.DiarioResearchTeses,EV=w.DiarioEvidenciasEngine;
 if(!RT?.placarCarteiras||!EV?.placarOperacoes)return '';
 const base=RT.placarCarteiras({markets:m==='br'?['BR']:['US','CRYPTO']});
 if(!base.itens.length)return '';
 const p=EV.placarOperacoes(base.itens),g=p.geral;
 const vr=v=>v==null?'—':(v>0?'+':v<0?'−':'')+fmt(Math.abs(v),2)+'x';
 return '<section class="scr-panel" style="margin-top:12px"><p style="margin:0;font-weight:700">🎯 Placar dos sinais · '+p.total+' operações · '+g.encerradas+' encerradas · acerto '+(g.acertoPct!=null?fmt(g.acertoPct,1)+'%':'em formação')+' · soma '+E(vr(g.somaRisco))+' o risco</p>'+
  '<p class="sm mut" style="margin:6px 0 0">Mesmas operações das mesas Swing e Opções. O detalhe por carteira, por mercado e as últimas encerradas ficam em Motor Vivo › Placar dos sinais.</p></section>';
}
function mobileCards(rows,s,sigMap){
 if(!rows.length)return '';
 const sm=sigMap||dataSinalMap();
 /* v1507: os cartões também aparecem no PC (modo Cartões), com o mesmo limite da tabela (80); o celular segue mostrando 40. */
 return '<div class="tech-cards-mobile">'+rows.slice(0,80).map(r=>{
  const [key,x]=side(r,s),pl=x.plan||{},st=stageOf(x),mkt=r.market||'BR';
  const dtS=fmtDataSinal(sm.get(String(r.ticker).toUpperCase()+'|'+key));
  return '<article class="tech-mcard" data-tk="'+E(r.ticker)+'">'+
   '<div class="tech-mcard-head">'+
    '<div class="tech-mcard-id">'+(w.DiarioLogos?.html?.(String(r.ticker).replace(/USDT$/,''),22)||'')+'<div><b>'+E(r.ticker)+'</b><small>'+E(marketMeta(mkt).currency)+(dtS?' · 📅 '+E(dtS):'')+(r.holding?' · CARTEIRA':'')+(r.watching?' · WATCHLIST':'')+'</small></div></div>'+
    '<div class="tech-mcard-badges"><span class="tech821-dir '+(key==='buy'?'up':'dn')+'">'+(key==='buy'?'COMPRA':'VENDA')+'</span><span class="tech-st-pill tech-st-'+st+'">'+E(stageLabels[st]||st)+'</span></div>'+
   '</div>'+
   miniChartSvg(x,key)+
   '<div class="tech-mcard-grid">'+
    '<div><span>Nota</span><b>'+fmt(x.score,1)+'/10</b></div>'+
    '<div><span>RS</span><b>'+fmt(x.metrics?.rs,0)+'</b></div>'+
    '<div><span>Retorno/risco</span><b>'+vezesRisco(pl.rr,true)+'</b></div>'+
    '<div><span>Gatilho</span><b>'+fmtMoney(pl.entry,mkt)+'</b></div>'+
    '<div><span>Stop</span><b>'+fmtMoney(pl.stop,mkt)+'</b></div>'+
    '<div><span>Alvo 1</span><b>'+fmtMoney(pl.target1,mkt)+'</b></div>'+
   '</div>'+
   '<div class="tech-mcard-tags">'+badges(r,x)+'</div>'+
   '<div class="tech-mcard-acts">'+
    '<button type="button" data-tech-detail="'+E(r.ticker)+'">Plano</button>'+
    '<button type="button" data-dt815="foco" data-tk="'+E(r.ticker)+'">Terminal</button>'+
    '<button type="button" data-tech-conselho="ativo" data-tech-tk="'+E(r.ticker)+'">Áurea</button>'+
    '<button type="button" data-tech-watch="'+E(r.ticker)+'" class="'+(r.watching?'on':'')+'">'+(r.watching?'Na Watchlist':'Watchlist')+'</button>'+
    '<button type="button" data-tech-alerta="'+E(r.ticker)+'" data-tech-px="'+(pl.entry??'')+'">Alerta</button>'+
   '</div></article>';
 }).join('')+'</div>';
}
function kpis(s){
 const good=s.rows.filter(r=>r.buy?.eligible).length,short=s.rows.filter(r=>r.sell?.eligible).length,both=s.rows.filter(r=>r.buy?.metrics?.obvConfirmed&&r.buy?.metrics?.rvol>1||r.sell?.metrics?.obvConfirmed&&r.sell?.metrics?.rvol>1).length,
 confl=s.rows.filter(r=>(r.buy?.fib?.cluster||r.sell?.fib?.cluster)&&(r.buy?.pisani?.breakout||r.sell?.pisani?.breakout||r.buy?.minervini?.score===8)).length;
 const n=s.rows.filter(r=>r.buy?.valid).length||0,rate=x=>n?fmt(x/n*100,1)+'%':'—';
 return '<div class="scr-kpis tech-kpis">'+[['% Setups Compra',rate(good)],['% Setups Venda',rate(short)],['OBV Rompido + Vol > 1,0x',rate(both)],['Fibonaccing & Pisani/Minervini',rate(confl)]].map(x=>'<div class="scr-kpi"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>').join('')+'</div>';
}
function graph(rows,s){
 const data=rows.filter(r=>side(r,s)[1]?.score!=null).slice(0,120);
 const pts=data.map((r,i)=>{
  const x=side(r,s)[1],px=46+Math.max(0,Math.min(10,x.score))*58,vy=x.metrics.hvWeek||0,y=252-Math.min(30,vy)/30*210;
  return '<circle cx="'+fmt(px,0)+'" cy="'+fmt(y,0)+'" r="'+(r.holding?5.6:4)+'" fill="'+(r.holding?'#d4a017':side(r,s)[0]==='buy'?'#10b981':'#ef4444')+'" stroke="#11141b" stroke-width="1" role="button" tabindex="0" data-tech-point="'+E(r.ticker)+'" aria-label="'+E(r.ticker)+' nota '+fmt(x.score)+' volatilidade '+fmt(vy)+' porcento"><title>'+E(r.ticker)+' · '+fmt(x.score)+'/10 · '+fmt(vy)+'% vol. semanal</title></circle>';
 }).join('');
 return '<section class="scr-panel tech-panel"><div class="scr-head"><h3>Dispersão · Nota Técnica × Volatilidade</h3><span class="scr-hint">Toque no ponto para abrir o ativo</span></div>'+
 (data.length?'<svg viewBox="0 0 690 290" class="tech-svg" role="group" aria-label="Dispersão de até 120 ativos analisados"><path d="M46 25V252H654" stroke="#68707a" fill="none"/><path d="M336 25V252" stroke="#4c535b" stroke-dasharray="4 4"/>'+
 pts+'<text x="46" y="277" fill="#9ba4af" font-size="12">Nota 0/10</text><text x="654" y="277" text-anchor="end" fill="#9ba4af" font-size="12">Nota 10/10</text><text x="47" y="18" fill="#9ba4af" font-size="11">HV semanal 30%+</text></svg>':'<p>Sem séries suficientes para calcular os pontos.</p>')+'</section>';
}

async function backtestFor(s,r,raw,tf){
 if(!Array.isArray(raw)||raw.length<263)return {method:'walk-forward-next-open-v1',
  status:'não comprovado',reason:'Histórico insuficiente: 252 candles de aquecimento e 11 de saída',setups:null};
 if(s.backtestWorker){s.backtestReject?.(Error('Backtest anterior cancelado'));s.backtestWorker.terminate()}
 const wk=new Worker('tecnico-worker.js?v=787');s.backtestWorker=wk;
 const request=s.token;const market=r.market;
 try{
  const result=await new Promise((resolve,reject)=>{
   s.backtestReject=reject;
   wk.onmessage=event=>{if(event.data?.reqId!==request)return;
    if(event.data.action==='BACKTEST_DONE')resolve(event.data.result);
    else if(event.data.action==='ERROR')reject(Error(event.data.error||'Backtest indisponível'));
   };
   wk.onerror=e=>reject(Error(e.message||'Worker de backtest indisponível'));
   wk.postMessage({action:'BACKTEST',reqId:request,market,ticker:r.ticker,
    tf,candles:raw,rsHistory:r.rsHistory||null,adjustedVerified:false});
  });
  return result;
 }finally{
  wk.terminate();if(s.backtestWorker===wk){s.backtestWorker=null;s.backtestReject=null}
 }
}
async function historicoNoDetalhe(m,ticker){
 const s=states[m],token=s.token,r=s.rows.find(x=>x.ticker===ticker);
 if(!r||(r.backtest&&r.evidencias&&r.acertoConf?.dir===(side(r,s)[0]==='sell'?-1:1)&&(r.entreMercados||r.market!=='BR'||!w.DiarioEvidenciasEngine?.PARES_ADR?.[ticker]))||s.busyPDF)return;
 const data=await read('candles|'+r.market+'|'+ticker+'|1d',6*3600000);
 if(token!==s.token||current!==m)return;
 if(!r.evidencias&&data?.candles?.length&&w.DiarioEvidenciasEngine?.analyzeTechnicalAsset){
  try{r.evidencias=w.DiarioEvidenciasEngine.analyzeTechnicalAsset(data.candles,{ticker,market:r.market,tf:'1d',dir:side(r,s)[0]==='sell'?-1:1})}catch{}
 }
 /* v1264 — Confirmação entre mercados: ação da B3 com ADR. Busca ADR e fator independente (cache de 6 h) e calcula no motor central. */
 const parAdr=r.market==='BR'&&w.DiarioEvidenciasEngine?.PARES_ADR?.[ticker];
 if(parAdr&&!r.entreMercados&&data?.candles?.length){
  try{
   const us=t=>candles({ticker:t,market:'US'},'1d').then(x=>x.candles).catch(()=>null);
   const [adr,...fat]=await Promise.all([us(parAdr.adr),...parAdr.fatores.map(us)]);
   if(token!==s.token||current!==m)return;
   r.entreMercados=adr?w.DiarioEvidenciasEngine.analyzeCrossMarket({local:data.candles,adr,ticker,adrTicker:parAdr.adr,fatorNome:parAdr.fatorNome,
    fatores:parAdr.fatores.map((t,i)=>({ticker:t,candles:fat[i]})).filter(f=>f.candles)}):{valido:false,motivo:'Histórico da ADR '+parAdr.adr+' indisponível agora.'};
  }catch(e){r.entreMercados={valido:false,motivo:String(e.message||e).slice(0,120)}}
 }
 // v1431: taxa de acerto da zona de confluência no próprio ativo (calculada só ao abrir o detalhe).
 const dirConf=side(r,s)[0]==='sell'?-1:1;
 if(r.acertoConf?.dir!==dirConf&&data?.candles?.length&&w.DiarioTecnicoEngine?.acertoConfluencia){
  try{r.acertoConf={dir:dirConf,...w.DiarioTecnicoEngine.acertoConfluencia(data.adjustedCandles||data.candles,dirConf)}}catch{}
 }
 if(!r.backtest){
  try{r.backtest=await backtestFor(s,r,data?.adjustedCandles||data?.candles,'1d')}
  catch(e){r.backtest={status:'não comprovado',reason:String(e.message||e).slice(0,90),setups:null}}
 }
 if(token===s.token&&current===m&&s.detail===ticker)render();
}
function resultadoBacktest(r){
 const bt=r.backtest;
 if(!bt)return 'Walk-forward: clique no plano para calcular sobre os candles locais; nenhuma taxa de acerto presumida.';
 if(!bt.setups)return 'Walk-forward indisponível: '+E(bt.reason||'amostra insuficiente');
 const labels={pisani:'Pisani',minervini:'Minervini',fibonaccing:'Fibonaccing',elliott:'Elliott'};
 return 'Walk-forward (custos/slippage estimados; até 250 decisões, sem look-ahead): '+
  Object.entries(bt.setups).map(([k,v])=>labels[k]+': '+v.trades+' trades · '+
   (v.winRate===null?'acerto N/D':'acerto '+fmt(v.winRate,1)+'%')+
   ' · PF '+fmt(v.profitFactor,2)+' · DD '+fmt(v.maxDrawdownR,2)+'R · payoff '+fmt(v.payoff,2)+' · exp. '+fmt(v.expectancyR,3)+'R ('+E(v.status)+')').join(' | ');
}
/* v1236 — Camada institucional técnica: Gatilho ao Vivo (Profit → TV), Confluência Fundamento/BTC, Leitura Humana e Calculadora de Mão */
const K_TEC_RISCO='diario_tec_risco_v1';
function riscoSalvo(){try{const v=Number(localStorage.getItem(K_TEC_RISCO));return Number.isFinite(v)&&v>0?v:500}catch{return 500}}
function cotacaoVivaTec(tk,fallbackPx){
 const k=String(tk||'').toUpperCase();
 try{
  if(typeof CQ!=='undefined'&&CQ){
   const pf=CQ.pf?.[k];if(pf&&Number(pf.px)>0)return {px:Number(pf.px),src:'Profit'};
   const sv=CQ.saved?.[k];if(sv&&Number(sv.px)>0)return {px:Number(sv.px),src:'Profit'};
   const m=CQ.d?.[k];const p=Number(m?.preco??m?.px??m?.close);if(p>0)return {px:p,src:'Mercado'};
  }
 }catch{}
 return {px:Number(fallbackPx)>0?Number(fallbackPx):null,src:'Candle'};
}
function statusGatilhoVivo(plan,direction,px){
 const e=Number(plan?.entry),st=Number(plan?.stop);
 if(!(px>0)||!(e>0))return null;
 const buy=direction!=='sell';
 if(st>0&&((buy&&px<=st)||(!buy&&px>=st)))return {txt:'🔴 Stop perdido',cls:'dn',distPct:((px/e)-1)*100};
 if((buy&&px>=e)||(!buy&&px<=e))return {txt:'🟢 Acionado',cls:'up',distPct:((px/e)-1)*100};
 const dist=Math.abs((e-px)/px)*100;
 if(dist<=1.5)return {txt:'🎯 Próx. gatilho ('+fmt(dist,1)+'%)',cls:'warn',distPct:dist};
 return null;
}
function confluenciaInst(r,direction,pxVivo){
 const tk=String(r?.ticker||'').toUpperCase();
 const mkt=String(r?.market||'BR').toUpperCase();
 const buy=direction!=='sell';
 const pills=[],partes=[];
 let total=false,squeeze=false,shortAlto=false,balProx=false;
 if(mkt==='CRYPTO'){
  const cd=w.DiarioConsensoBtc?.cripto_deriv?.[tk]||null;
  if(cd){
   const fr=cd.fundingPct,oi=cd.oiUsd;
   if(fr!=null){
    partes.push('Funding 8h '+(fr>=0?'+':'')+fmt(fr,4)+'%');
    if(buy&&fr<=-0.01){squeeze=true;pills.push('<span class="tech-st-pill" style="background:rgba(245,158,11,.18);color:var(--gf-amb-tx,#f59e0b);border:1px solid rgba(245,158,11,.4)">⚡ Short Squeeze Cripto</span>');}
    else if(buy&&fr>=0.05){pills.push('<span class="tech-st-pill" style="background:rgba(239,68,68,.15);color:#ef4444;border:1px solid rgba(239,68,68,.35)">⚠ Funding Alto ('+fmt(fr,3)+'%)</span>');}
   }
   if(oi>0){
    const oiTxt=oi>=1e9?'US$ '+fmt(oi/1e9,2)+' bi':'US$ '+fmt(oi/1e6,0)+' mi';
    partes.push('Open Interest '+oiTxt+' ('+E(cd.fonte||'Perp')+')');
   }
  }
  const op=w.DiarioConsensoBtc?.opcoes_cripto?.[tk]||null;
  if(op){
   const opOi=op.oiUsd>=1e9?'US$ '+fmt(op.oiUsd/1e9,1)+' bi':'US$ '+fmt(op.oiUsd/1e6,0)+' mi';
   partes.push('Opções Deribit: IV '+(op.ivPct!=null?fmt(op.ivPct,1)+'%':'—')+' · P/C '+(op.pcRatio!=null?fmt(op.pcRatio,2):'—')+(op.oiUsd>0?' · OI '+opOi:''));
  }
  return {total,squeeze,shortAlto,balProx,pills,resumo:partes.join(' · ')};
 }
 if(mkt==='US'){
  const cons=w.DiarioConsensoBtc?.consenso_us?.[tk]||null;
  const px=pxVivo||Number(cons?.close)||null;
  const consUpside=cons?.alvoMedio&&px>0?((cons.alvoMedio/px)-1)*100:null;
  const diasBal=cons?.proxBalanco?Math.ceil((Date.parse(cons.proxBalanco+'T12:00:00Z')-Date.now())/86400000):null;
  balProx=diasBal!=null&&diasBal>=0&&diasBal<=7;
  if(buy&&consUpside!=null&&consUpside>=10&&(cons?.recChave==='strong_buy'||cons?.recChave==='buy')){
   total=true;
   pills.push('<span class="tech-st-pill" style="background:rgba(16,185,129,.18);color:#10b981;border:1px solid rgba(16,185,129,.4)">🔥 Confluência Wall St.</span>');
  }
  if(balProx)pills.push('<span class="tech-st-pill" style="background:rgba(239,68,68,.15);color:#ef4444;border:1px solid rgba(239,68,68,.35)">⚠ Balanço em '+diasBal+'d</span>');
  if(consUpside!=null)partes.push('Wall St. '+(consUpside>=0?'+':'')+fmt(consUpside,0)+'% (alvo US$ '+fmt(cons.alvoMedio,2)+')');
  if(cons?.epsSurpresaPct!=null)partes.push('Último EPS '+(cons.epsSurpresaPct>=0?'Beat +':'Miss ')+fmt(cons.epsSurpresaPct,1)+'%');
  if(balProx)partes.push('Balanço em '+diasBal+' dia(s) — risco de gap');
  return {total,squeeze,shortAlto,balProx,pills,resumo:partes.join(' · '),consUpside};
 }
 const fRow=w.DiarioAnalisesPlus?.rowsMap?.()?.get(tk)||null;
 const cons=w.DiarioConsensoBtc?.consenso?.[tk]||null;
 const btc=w.DiarioConsensoBtc?.btc?.[tk]||null;
 const px=pxVivo||Number(fRow?.preco)||null;
 const notaFund=fRow?.nota??null;
 const consUpside=cons?.alvoMedio&&px>0?((cons.alvoMedio/px)-1)*100:null;
 const cap=Number(fRow?.cap||0);
 const btcPctCap=btc?.volBrl>0&&cap>0?(btc.volBrl/cap)*100:null;
 const diasBal=cons?.proxBalanco?Math.ceil((Date.parse(cons.proxBalanco+'T12:00:00Z')-Date.now())/86400000):null;
 balProx=diasBal!=null&&diasBal>=0&&diasBal<=7;
 const fundForte=(notaFund!=null&&notaFund>=2.6)||(consUpside!=null&&consUpside>=15&&(cons?.recChave==='strong_buy'||cons?.recChave==='buy'));
 total=buy&&fundForte;
 shortAlto=btcPctCap!=null&&btcPctCap>=4;
 squeeze=buy&&shortAlto;
 if(total)pills.push('<span class="tech-st-pill" style="background:rgba(16,185,129,.18);color:#10b981;border:1px solid rgba(16,185,129,.4)">🔥 Confluência Total</span>');
 if(squeeze)pills.push('<span class="tech-st-pill" style="background:rgba(245,158,11,.18);color:var(--gf-amb-tx,#f59e0b);border:1px solid rgba(245,158,11,.4)">⚡ Short Squeeze ('+fmt(btcPctCap,1)+'% BTC)</span>');
 else if(shortAlto)pills.push('<span class="tech-st-pill" style="background:rgba(239,68,68,.15);color:#ef4444;border:1px solid rgba(239,68,68,.35)">⚠ Short BTC '+fmt(btcPctCap,1)+'%</span>');
 if(balProx)pills.push('<span class="tech-st-pill" style="background:rgba(239,68,68,.15);color:#ef4444;border:1px solid rgba(239,68,68,.35)">⚠ Balanço em '+diasBal+'d</span>');
 if(notaFund!=null)partes.push('Nota Fundamentalista '+fmt(notaFund,1)+'/4');
 if(consUpside!=null)partes.push('Consenso '+(consUpside>=0?'+':'')+fmt(consUpside,0)+'% (alvo R$ '+fmt(cons.alvoMedio,2)+')');
 if(btcPctCap!=null&&btcPctCap>=2)partes.push('Aluguel BTC '+fmt(btcPctCap,1)+'% do cap');
 if(balProx)partes.push('Balanço em '+diasBal+' dia(s) — atenção a gap');
 return {total,squeeze,shortAlto,balProx,pills,resumo:partes.join(' · '),notaFund,consUpside,btcPctCap};
}
function leituraHumanaTec(r,x,direction,conf,stVivo,money){
 const buy=direction!=='sell';
 const fr=x.structure?.fractality;
 const alin=fr?.alignedCount>=3?'alinhada nos 3 tempos gráficos (Mensal, Semanal e Diário)':fr?.alignedCount===2?'com 2 tempos gráficos alinhados':'ainda mista entre prazos';
 const p1=(buy?'Viés de alta ':'Viés vendedor ')+alin+'.';
 const sinais=[];
 if(x.fib?.zone)sinais.push('preço em zona de retração de Fibonacci'+(x.fib.cluster?' com cluster':''));
 if(x.vcp)sinais.push('contração de volatilidade (VCP)');
 if(x.bollinger?.squeeze)sinais.push('Bollinger comprimido (squeeze)');
 if(x.turn?.cisd)sinais.push('virada estrutural confirmada (CISD)');
 if(x.divergencia?.tipo)sinais.push(x.divergencia.resumo.toLowerCase());
 if(x.quant?.esticamento==='esticado_alta'&&buy)sinais.push('⚠ esticado (+'+x.quant.zscore20+'σ da MM20 — evite perseguir)');
 else if(x.quant?.volRegime==='compressao')sinais.push('volatilidade comprimida ('+x.quant.volRatio+'x — bom para rompimento)');
 if(x.vp?.poc)sinais.push('Volume Profile: '+x.vp.resumo);
 if(x.vwap?.vwap20)sinais.push('VWAP: '+x.vwap.resumo);
 const p2=sinais.length?'Destaques do gráfico: '+sinais.slice(0,3).join(', ')+'.':'Estrutura em acompanhamento por candles fechados.';
 const pl=x.plan||{};
 const p3=(pl.entry&&pl.stop?'Plano condicional com gatilho em '+money(pl.entry)+', stop em '+money(pl.stop)+' e retorno líquido de '+vezesRisco(pl.rrNet??pl.rr)+'.':'Sem plano completo definido.')+
  (stVivo?' Status ao vivo: '+stVivo.txt+'.':'')+
  (conf?.resumo?' Cruzamento institucional: '+conf.resumo+'.':'');
 return '<div style="margin:10px 0;padding:10px 12px;border-radius:10px;border:1px solid var(--ln);background:var(--b2);font-size:12.5px;line-height:1.45"><b>🧠 Leitura Humana do Gráfico</b><div style="margin-top:4px">'+E(p1+' '+p2)+'</div><div class="scr-hint" style="margin-top:4px;opacity:.9">'+E(p3)+'</div></div>';
}
function calcMaoDados(risco,plan,direction,mkt){
 const e=Number(plan?.entry),st=Number(plan?.stop),t1=Number(plan?.target1),tf=Number(plan?.targetFinal);
 const dist=Math.abs(e-st);
 if(!(risco>0)||!(e>0)||!(dist>0))return null;
 const frac=String(mkt||'').toUpperCase()==='CRYPTO';
 const rawQtd=risco/dist;
 const qtd=frac?Number(rawQtd.toFixed(rawQtd<1?4:3)):Math.max(1,Math.floor(rawQtd));
 const cap=qtd*e;
 const parcialQtd=frac?qtd/2:Math.floor(qtd/2);
 const buy=direction!=='sell';
 const ganhoA1=t1>0&&parcialQtd>0?parcialQtd*(buy?t1-e:e-t1):null;
 const ganhoFin=tf>0?qtd*(buy?tf-e:e-tf):null;
 const qtdTxt=frac?qtd.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4}):qtd.toLocaleString('pt-BR');
 return {qtd,qtdTxt,cap,parcialQtd,ganhoA1,ganhoFin,riscoReal:qtd*dist};
}
function calcMaoHtml(plan,direction,mkt){
 const risco=riscoSalvo(),d0=calcMaoDados(risco,plan,direction,mkt),money=v=>fmtMoney(v,mkt);
 const resumo=d0
  ?'Qtd: <b>'+d0.qtdTxt+'</b> · Capital: <b>'+money(d0.cap)+'</b> · Risco real: <b>'+money(d0.riscoReal)+'</b>'+(d0.ganhoA1!=null?' · Parcial 50% no Alvo 1: <b>+'+money(d0.ganhoA1)+'</b> (sobe stop p/ breakeven)':'')+(d0.ganhoFin!=null?' · Alvo final: <b>+'+money(d0.ganhoFin)+'</b>':'')
  :'Informe um risco válido para calcular o tamanho da mão.';
 return '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--ln);display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px">'+
  '<label style="display:inline-flex;align-items:center;gap:6px"><span>Risco/trade:</span><input type="number" min="10" step="50" value="'+risco+'" data-tech-risco="1" data-e="'+(plan?.entry??'')+'" data-s="'+(plan?.stop??'')+'" data-t1="'+(plan?.target1??'')+'" data-tf="'+(plan?.targetFinal??'')+'" data-dir="'+E(direction)+'" data-mkt="'+E(mkt)+'" style="width:92px;padding:3px 6px"></label>'+
  '<span data-tech-mao-out="1">'+resumo+'</span></div>';
}
function acertoConfHtml(a,direction){
 if(!a||a.dir!==(direction==='sell'?-1:1))return '';
 if(!a.operacoes)return '<div style="margin-top:4px">No histórico deste ativo: '+E(a.motivo||'sem amostra')+'.</div>';
 return '<div style="margin-top:4px">No histórico deste ativo: <b>'+a.acertos+' de '+a.operacoes+'</b> vezes a zona levou ao alvo antes do stop (<b>'+fmt(a.taxaAcerto,1)+'%</b>'+(a.intervalo95?', faixa provável '+fmt(a.intervalo95.min,0)+'–'+fmt(a.intervalo95.max,0)+'%':'')+') · ganho médio '+fmt(a.ganhoMedioPct,2)+'% · perda média '+fmt(a.perdaMediaPct,2)+'% · resultado médio por operação '+(a.resultadoMedioPct>=0?'+':'')+fmt(a.resultadoMedioPct,2)+'% ('+fmt(a.vezesORisco,2)+' vezes o risco)'+(a.suficiente?'':' · <i>'+E(a.motivo)+'</i>')+'</div>';
}
function manualV16Html(s, rows){
 const r=rows.find(x=>x.ticker===s.selected)||rows[0];
 const m=r?.analysis?.manualV16;
 if(!m||!Array.isArray(m.painel))return '';
 const acion=m.painel.filter(x=>x.estado==='acionado');
 const ag=m.painel.filter(x=>x.estado==='aguardando_gatilho');
 const form=m.painel.filter(x=>x.estado==='setup_em_formacao');
 const lista=[...acion,...ag,...form].slice(0,6);
 if(!lista.length)return '';
 const chip=(st)=>st==='acionado'?'up':st==='aguardando_gatilho'?'gold':'mut';
 return '<section class="ui-card" style="margin-top:10px;padding:12px" aria-label="Manual Oficial v1.6">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+
   '<b>📘 Manual Oficial v1.6 · '+E(r.ticker)+' <small style="opacity:.7">('+acion.length+' acionado(s) · '+ag.length+' aguardando · '+m.painel.length+' metodologias)</small></b>'+
   '<span class="an-badge">'+E(m.versaoMotor||'v1585')+'</span>'+
  '</div>'+
  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px">'+
   lista.map(it=>'<div style="border:1px solid rgba(255,255,255,.08);border-radius:8px;padding:8px;font-size:12px">'+
    '<div style="display:flex;justify-content:space-between;gap:6px"><b>'+E(it.nome)+'</b><span class="tech-opp-card '+chip(it.estado)+'" style="padding:1px 6px;font-size:11px">'+E(it.estado)+'</span></div>'+
    '<div style="opacity:.8;margin-top:4px">'+E(it.setup||it.contexto||'—')+'</div>'+
    (it.bloqueios&&it.bloqueios.length?'<div style="color:var(--gf-amb-tx,#f59e0b);margin-top:4px">⚠ '+E(it.bloqueios[0])+'</div>':'')+
   '</div>').join('')+
  '</div></section>';
}
function detail(s,rows){
 const r=rows.find(x=>x.ticker===s.detail)||markHoldings(s.rows).find(x=>x.ticker===s.detail);if(!r)return '';
 const [direction,x]=side(r,s);if(!x?.valid)return '';
 const mkt=r.market||'BR',money=v=>fmtMoney(v,mkt),number=v=>fmt(v,2),plan=x.plan||{};
 const vivo=cotacaoVivaTec(r.ticker,x.price);
 const stVivo=statusGatilhoVivo(plan,direction,vivo.px);
 const conf=confluenciaInst(r,direction,vivo.px);
 const penHtml=Array.isArray(x.scoreDetail?.penalties)&&x.scoreDetail.penalties.length
  ?'<p class="tech-penalties">Penalidades quantitativas: '+x.scoreDetail.penalties.map(p=>E(p.label)+' ('+fmt(p.delta,1)+')').join(' · ')+' · Nota ajustada: <b>'+fmt(x.scoreDetail.adjustedScore,1)+'/10</b></p>':'';
 const divHtml=x.divergencia?'<p>Divergência IFR/OBV: <b>'+E(x.divergencia.tipo==='alta'?'Altista':x.divergencia.tipo==='baixa'?'Baixista':'Neutra')+'</b> — '+E(x.divergencia.resumo)+'</p>':'';
 const vpHtml=x.vp?.poc?'<p>Volume Profile (90 barras): <b>POC '+money(x.vp.poc)+'</b> · Zona de Valor 70%: <b>'+money(x.vp.val)+' – '+money(x.vp.vah)+'</b> · '+E(x.vp.posicao==='acima_valor'?'Acima do valor (força compradora)':x.vp.posicao==='abaixo_valor'?'Abaixo do valor (pressão vendedora)':'Dentro da zona de equilíbrio')+(x.vp.distPocPct!=null?' ('+(x.vp.distPocPct>=0?'+':'')+fmt(x.vp.distPocPct,1)+'% do POC)':'')+'</p>':'';
 // v1298: VWAP (20 sessões e ancorada no último pivô) ao lado do Volume Profile, para ler onde o volume pagou o preço.
 const vwapHtml=x.vwap?.vwap20?'<p>VWAP: <b>20 sessões '+money(x.vwap.vwap20)+'</b> ('+(x.vwap.distPct20>=0?'+':'')+fmt(x.vwap.distPct20,2)+'%)'+(x.vwap.ancorada?' · <b>ancorada no '+E(x.vwap.ancora.tipo==='fundo'?'último fundo':'último topo')+' '+money(x.vwap.ancorada)+'</b> ('+(x.vwap.distPctAncorada>=0?'+':'')+fmt(x.vwap.distPctAncorada,2)+'%, há '+x.vwap.ancora.barras+' barras)':'')+' · '+E(x.vwap.posicao==='acima'?'comprador médio no lucro':'comprador médio no prejuízo')+'</p>':'';
 const quantHtml=x.quant?'<p>Filtro Quant (Prop Desk): '+E(x.quant.resumo)+'</p>':'';
 // v1430: pivôs clássicos (diário, semanal e mensal) e zona de confluência com entrada, stop e alvo.
 const pivHtml=x.pivos?'<div class="tech-pivos"><h4>Pivôs clássicos</h4><div class="tech-metrics">'+[['diario','Diário'],['semanal','Semanal'],['mensal','Mensal']].filter(([k])=>x.pivos[k]).map(([k,lab])=>{const v=x.pivos[k];return '<div><span>'+lab+' · base até '+E(v.base.ate.split('-').reverse().join('/'))+'</span><b>PP '+money(v.pp)+'</b><small>R1 '+money(v.r1)+' · R2 '+money(v.r2)+' · R3 '+money(v.r3)+'<br>S1 '+money(v.s1)+' · S2 '+money(v.s2)+' · S3 '+money(v.s3)+'</small></div>'}).join('')+'</div></div>':'';
 const cf=x.confluencia,cp=cf?.plano;
 const conflHtml=cf?'<div class="tech-trade-plan tech-confluencia"><h4>Zona de confluência'+(cf.entrada?' · '+E(cf.entrada.forca==='forte'?'forte':'moderada'):'')+'</h4><div>'+E(cf.resumo)+'</div>'+(cp?'<div style="margin-top:4px">Entrada <b>'+money(cp.entrada)+'</b> · Stop <b>'+money(cp.stop)+'</b>'+(cp.stopPct!=null?' ('+fmt(cp.stopPct,2)+'%)':'')+' · Alvo <b>'+(cp.alvo!=null?money(cp.alvo):'N/D')+'</b>'+(cp.alvoPct!=null?' (+'+fmt(cp.alvoPct,2)+'%)':'')+(cp.retornoPorRisco!=null?' · Retorno/risco <b>'+fmt(cp.retornoPorRisco,2)+'x</b>':'')+'</div>':'')+acertoConfHtml(r.acertoConf,direction)+'<small style="display:block;margin-top:6px">Zona = ao menos dois tipos de nível (pivô, Fibonacci, médias, VWAP/POC) a até '+money(cf.tolerancia*2)+' entre si. Stop meio ATR além da zona; alvo na próxima zona oposta.</small></div>':'';
 const hybridSheetsHtml=(inst,vcpD,moneyFn)=>{
  if(!inst||!inst.valid)return '';
  const cs=inst.canSlim,sp=inst.sepa;
  const tagSt=st=>st==='aprovado'?'✓':st==='reprovado'?'✗':'N/D';
  let h='';
  if(cs&&cs.pillars){
   const bases=[inst.cupHandle?.armed?'Cup & Handle':'',inst.flatBase?.armed?'Flat Base':'',inst.doubleBottom?.armed?'Double Bottom (W)':''].filter(Boolean);
   const mh=cs.marketHealth;
   h+='<div class="tech-trade-plan" data-sheet="canslim"><h4>CAN SLIM (O\'Neil · Ficha Operacional)</h4>'+
    '<div>'+['C','A','N','S','L','I','M'].map(k=>'<b>'+k+'</b>: '+tagSt(cs.pillars[k]?.status)).join(' · ')+'</div>'+
    '<small style="display:block;margin-top:4px">Fundamentos aprovados: '+(cs.fundApproved?.join(', ')||'nenhum')+' · Técnicos aprovados: '+(cs.techApproved?.join(', ')||'nenhum')+' · Indisponíveis: '+(cs.unavailable?.join(', ')||'nenhum')+(bases.length?' · Base armada: '+E(bases.join(', ')):' · Sem base gráfica armada')+(mh&&mh.distributionDays!=null?' · Dias de distribuição (25d): '+mh.distributionDays+(mh.followThroughDay?' · FTD ativo':''):'')+'</small></div>';
  }
  if(sp&&sp.checks){
   const vInfo=vcpD||sp.vcp;
   const contrTxt=Array.isArray(vInfo?.contractions)&&vInfo.contractions.length?vInfo.contractions.map(c=>c.stage+': '+(c.depthPct!=null?fmt(c.depthPct,1)+'%':'N/D')).join(' → '):'N/D';
   h+='<div class="tech-trade-plan" data-sheet="sepa"><h4>Minervini / SEPA (Ficha Operacional Híbrida)</h4>'+
    '<div>Trend Template: <b>'+(sp.trendTemplateScore!=null?sp.trendTemplateScore+'/8':'N/D')+'</b> · VCP: <b>'+(vInfo?.confirmed?'Confirmado':'Não confirmado')+'</b> ('+E(contrTxt)+')'+(vInfo?.pivot?' · Pivô VCP <b>'+moneyFn(vInfo.pivot)+'</b> · Stop VCP <b>'+moneyFn(vInfo.stop)+'</b>'+(vInfo.riskPct!=null?' ('+fmt(vInfo.riskPct,1)+'%)':''):'')+(vInfo?.squat?' · <b>Squat / falso rompimento</b>':'')+'</div>'+
    '<small style="display:block;margin-top:4px">Aprovados: '+(sp.approved?.length||0)+' · Reprovados: '+(sp.failed?.length||0)+' · Indisponíveis ('+(sp.unavailable?.length||0)+'): '+E((sp.unavailable||[]).join(', ')||'nenhum')+'</small></div>';
  }
  return h;
 };
 const hybHtml=hybridSheetsHtml(x.institutional,x.vcpDetail,money);
 return '<section class="scr-panel tech-detail" id="tech-detail"><div class="scr-head"><h3>'+(w.DiarioLogos?.html?.(String(r.ticker).replace(/USDT$/,''),22)||'')+E(r.ticker)+' · '+(direction==='buy'?'Compra':'Venda/Short')+' · '+E(marketMeta(mkt).label)+(vivo.px?' · <small style="font-weight:600;opacity:.85">'+money(vivo.px)+' ('+E(vivo.src)+')</small>':'')+'</h3><button type="button" data-fa-abrir="'+E(r.ticker)+'">Ficha completa</button><button type="button" data-tech-close="1" aria-label="Fechar detalhes">Fechar</button></div>'+
 '<div class="tech-tags">'+badges(r,x)+conf.pills.join('')+(stVivo?'<span class="tech-st-pill">'+E(stVivo.txt)+'</span>':'')+'</div>'+
 leituraHumanaTec(r,x,direction,conf,stVivo,money)+
 '<p>Candles analisados: '+x.barCount+' · atualização: '+E(r.updatedAt||'recente')+'</p>'+
 '<div class="tech-metrics">'+[['SMA 20',money(x.metrics.sma20)],['SMA 50',money(x.metrics.sma50)],['SMA 150',money(x.metrics.sma150)],['SMA 200',money(x.metrics.sma200)],['POC (Vol)',money(x.vp?.poc??x.metrics.poc)],['Z-Score 20d',x.quant?.zscore20!=null?(x.quant.zscore20>=0?'+':'')+fmt(x.quant.zscore20,2)+'σ':'N/D'],['ATR 14 (Wilder)',money(x.metrics.atr14Wilder??x.metrics.atr14)],['ATR 14 (média simples · regra do Técnico)',money(x.metrics.atr14Regra??x.metrics.atr14)],['RS Rating',x.metrics.rs],['IFR 14',x.metrics.rsi14],['Volume relativo',x.metrics.rvol],['HV Semanal %',x.metrics.hvWeek],['Minervini',x.minervini.score==null?'N/D':x.minervini.score+'/8']].map(a=>'<div><span>'+a[0]+'</span><b>'+E(String(a[1]??'N/D'))+'</b></div>').join('')+'</div>'+
 '<h4>Contribuição dos quatro pilares (0 a 10)</h4>'+x.pillars.map(p=>'<div class="tech-pillar"><span>'+E(p.name)+' ('+p.weight+'%)</span><b>'+fmt(p.score*p.weight/10,2)+'</b><i><em style="width:'+Math.round(p.score*100)+'%"></em></i></div>').join('')+penHtml+
 '<div class="tech-trade-plan"><h4>Plano técnico condicional'+(stVivo?' · '+E(stVivo.txt):'')+'</h4><div>Gatilho <b>'+money(plan.entry)+'</b> · Stop <b>'+money(plan.stop)+'</b> · Alvo 1 (111%) <b>'+money(plan.target1)+'</b> · Alvo 2 (127,2%) <b>'+money(plan.target2a)+'</b> · Alvo 3 (141,4%) <b>'+money(plan.target2)+'</b> · Final (161,8%) <b>'+money(plan.targetFinal)+'</b> · Retorno <b>'+vezesRisco(plan.rr)+'</b> · líquido estimado <b>'+vezesRisco(plan.rrNet)+'</b></div>'+calcMaoHtml(plan,direction,mkt)+'<small style="display:block;margin-top:6px">Custos estimados de ida+volta: '+number(plan.costEstimateBps)+' bps. '+resultadoBacktest(r)+'</small></div>'+
 hybHtml+
 '<p>Fibonaccing: '+(x.fib.zone?'zona de mitigação':'fora da zona')+' · '+(x.fib.cluster?'cluster presente':'sem cluster')+' · '+(x.fib.fibogap?'Fibogap na defesa '+(x.fib.gapZone||[]).map(v=>fmt(v,2)).join('–'):'sem Fibogap aberto')+' · RMC: '+(x.turn.confirmed?'confirmado':'aguardando')+' · CISD: '+(x.turn.cisd?'confirmado':'não confirmado')+'</p>'+
 '<p>Elliott: '+E(x.elliott.label)+' — '+E(x.elliott.reason)+'</p>'+divHtml+vpHtml+vwapHtml+quantHtml+conflHtml+pivHtml+
 (w.DiarioEvidenciasEngine?.renderEvidenceHtml?.(r.evidencias)||'')+
 (w.DiarioEvidenciasEngine?.renderCrossMarketHtml?.(r.entreMercados)||'')+
 '<div class="tech-detail-acts">'+
 '<button class="btn s" type="button" data-niv822="'+E(r.ticker)+'" data-e="'+(plan.entry??'')+'" data-s="'+(plan.stop??'')+'" data-a="'+[plan.target1,plan.target2a,plan.target2].filter(v=>v!=null).join('|')+'" data-o="tecnico">Levar para o plano</button> '+
 '<button class="btn s" type="button" data-tech-watch="'+E(r.ticker)+'">'+(r.watching?'Remover Watchlist':'Adicionar Watchlist')+'</button> '+
 '<button class="btn s" type="button" data-tech-alerta="'+E(r.ticker)+'" data-tech-px="'+(plan.entry??'')+'">Criar Alerta no Gatilho</button> '+
 '<button class="btn s" type="button" data-tech-livermore="'+E(r.ticker)+'">4 Gráficos Livermore</button> '+
 '<button class="btn s" type="button" data-tech-liv-pdf="'+E(r.ticker)+'">PDF Livermore</button> '+
 '<button class="btn s" type="button" data-tech-conselho="ativo" data-tech-tk="'+E(r.ticker)+'">Parecer Técnico</button> '+
 '<button class="btn s" type="button" data-tech-conselho="munger" data-tech-tk="'+E(r.ticker)+'">Testar com Munger</button></div>'+
 '<div data-liv-panel="'+E(r.ticker)+'"></div></section>';
}
/* v1369: Gráfico TradingView interativo no topo do Técnico + painel de controles/filtros na barra lateral direita */
function tvSymbolFor(tk,mkt){
 const t=String(tk||'').trim().toUpperCase();
 if(!t)return mkt==='BR'?'BMFBOVESPA:IBOV':'BINANCE:BTCUSDT';
 if(t.includes(':'))return t;
 if(t==='IBOV'||t==='^BVSP')return 'BMFBOVESPA:IBOV';
 if(mkt==='CRYPTO'||/USDT$/i.test(t))return 'BINANCE:'+t;
 if(mkt==='BR'||/^[A-Z]{4}\d{1,2}$/.test(t))return 'BMFBOVESPA:'+t;
 return t;
}
function tvIntervalFor(tf){return tf==='15m'?'15':tf==='1h'?'60':'D';}
function tvTheme(){
 try{
  if(d.documentElement?.dataset?.v427Tema==='claro'||d.documentElement?.dataset?.theme==='light'||d.body?.classList?.contains('light'))return 'light';
 }catch{}
 return 'dark';
}
function tvEmbedUrl(sym,tf,theme){
 return 'https://s.tradingview.com/widgetembed/?symbol='+encodeURIComponent(sym)+'&interval='+encodeURIComponent(tvIntervalFor(tf))+'&hidesidetoolbar=0&symboledit=1&saveimage=1&toolbarbg='+(theme==='light'?'f8fafc':'0f172a')+'&theme='+theme+'&style=1&timezone=America%2FSao_Paulo&locale=br&allow_symbol_change=1';
}
function buildParts(m){
 const s=states[m],title=m==='br'?'Técnico Brasil':'Técnico EUA & Cripto',rows=selectedRows(s),top=autoTop(s);
 /* v1307: modo Cartões | Tabela e ordenação por coluna (guardados no aparelho). */
 const TT=w.DiarioTecTabela,pcT=!!w.matchMedia?.('(min-width:860px)')?.matches,modoT=TT?TT.lerModo(pcT?'tabela':'cards'):(pcT?'tabela':'cards'),ordT=TT?TT.lerOrd():null,rowsT=TT?TT.ordenar(rows,ordT,r=>side(r,s),stageOf):rows;
 const option=(v,label,sel)=>'<option value="'+v+'"'+(sel===v?' selected':'')+'>'+E(label)+'</option>';
 const choice=(name,opts,val)=>'<select data-tech-change="'+name+'">'+opts.map(x=>option(x[0],x[1],val)).join('')+'</select>';
 const presetSelect='<select data-tech-change="preset">'+
  '<optgroup label="Estratégias Operacionais">'+presets.map(x=>option(x[0],x[1],s.preset)).join('')+'</optgroup>'+
  '<optgroup label="Radares Quantitativos">'+radarPresets.map(x=>option(x[0],x[1],s.preset)).join('')+'</optgroup></select>';
 const pend=Math.max(0,s.universe.length-s.next);
 const sigMap=dataSinalMap();
 /* v1502: com o Analista IA aberto, o ativo fica fixo até o usuário escolher outro (a varredura não troca o gráfico). */
 if(s.aiaFixo&&s.chartTk&&s.chartTk!==s.aiaFixo.ticker)s.aiaFixo=null;
 const fixo=s.aiaFixo||null;
 const activeTk=(s.chartTk&&s.rows.some(r=>r.ticker===s.chartTk)?s.chartTk:'')||fixo?.ticker||rowsT[0]?.ticker||s.rows[0]?.ticker||(m==='br'?'IBOV':'BTCUSDT');
 const activeRow=rowsT.find(r=>r.ticker===activeTk)||s.rows.find(r=>r.ticker===activeTk)||null;
 const activeMkt=activeRow?.market||(fixo&&fixo.ticker===activeTk?fixo.market:'')||(m==='br'?'BR':(/USDT$/i.test(activeTk)?'CRYPTO':'US'));
 const tvSym=tvSymbolFor(activeTk,activeMkt),theme=tvTheme();
 const tvKey=tvSym+'|'+s.tf+'|'+theme+'|'+(s.chartHidden?'0':'1')+(s.aia?'|aia':'')+(s.modoPro?'|pro':'|tv');
 const [actKey,actX]=activeRow?side(activeRow,s):['buy',null];
 const actPl=actX?.plan||{},actSt=actX?stageOf(actX):'';
 /* v1502: o Analista IA lê o mesmo ativo, período e plano que esta barra mostra. */
 s.aiaAtivo={m,ticker:activeTk,market:activeMkt,tf:s.tf,dir:actX?actKey:'',plan:actX?actPl:null,price:actX?.price??null,score:actX?.score??null,stage:actX?(stageLabels[actSt]||actSt):''};
 const barHtml=
  '<div class="tech-tv-id">'+
   (w.DiarioLogos?.html?.(String(activeTk).replace(/USDT$/,''),22)||'')+
   '<div><div class="tech-tv-title"><b>'+E(activeTk)+'</b>'+
    (actX?' <span class="tech821-dir '+(actKey==='buy'?'up':'dn')+'">'+(actKey==='buy'?'COMPRA':'SHORT')+'</span> <span class="tech-st-pill tech-st-'+actSt+'">'+E(stageLabels[actSt]||actSt)+'</span> <span class="tech-tv-nota">'+fmt(actX.score,1)+'/10</span>':' <span class="tech-tv-sub">'+E(title)+' · '+E(s.tf.toUpperCase())+'</span>')+
   '</div>'+
   (actX?'<div class="tech-tv-levels"><span>Gatilho <b>'+fmtMoney(actPl.entry,activeMkt)+'</b></span><span>Stop <b>'+fmtMoney(actPl.stop,activeMkt)+'</b></span><span>Alvo 1 <b>'+fmtMoney(actPl.target1,activeMkt)+'</b></span><span>Retorno/risco <b>'+vezesRisco(actPl.rr,true)+'</b></span></div>':'<div class="tech-tv-levels"><span>Clique em qualquer ação nas Oportunidades abaixo para trocar o gráfico</span></div>')+
   '</div></div>'+
  '<div class="tech-tv-acts">'+
   (activeRow?'<button type="button" class="btn s" data-tech-detail="'+E(activeTk)+'">Plano</button>':'')+
   '<button type="button" class="btn s'+(s.modoPro?' on':'')+'" data-tech-pro-toggle="1" title="Trocar entre o gráfico do app (canal, setas e osciladores) e o do TradingView">'+(s.modoPro?'TradingView':'Gráfico do app')+'</button>'+
   '<button type="button" class="btn s aia-btn'+(s.aia?' on':'')+'" data-aia-abrir="1" aria-haspopup="menu" aria-expanded="false" aria-controls="aia-menu" title="Analista IA: Áurea ou Livermore desenham e explicam no gráfico">Analista IA</button>'+
   '<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(activeTk)+'">Terminal</button>'+
   '<a class="btn s" href="https://www.tradingview.com/chart/?symbol='+encodeURIComponent(tvSym)+'" target="_blank" rel="noopener noreferrer">TV ↗</a>'+
   '<button type="button" class="btn s" data-tech-tv-toggle="1" title="'+(s.chartHidden?'Mostrar gráfico TradingView':'Recolher gráfico TradingView')+'">'+(s.chartHidden?'Mostrar':'Recolher')+'</button>'+
  '</div>';
 const frameHtml=s.aia?'<div class="aia-area" data-aia-mount="'+E(activeMkt+'|'+activeTk)+'"><div class="aia-chart" data-aia-chart role="img" aria-label="Gráfico do Analista IA de '+E(activeTk)+' com as marcações da IA"></div></div>':s.chartHidden?'':s.modoPro?'<div id="op1611-tech-mount" data-op-tk="'+E(activeTk)+'" data-op-mkt="'+E(activeMkt)+'" data-op-tf="'+E(s.tf)+'"></div>':'<iframe class="tech-tv-iframe" src="'+tvEmbedUrl(tvSym,s.tf,theme)+'" title="Gráfico TradingView '+E(activeTk)+'" loading="lazy" allowtransparency="true" allowfullscreen></iframe>';
 const renderRow=r=>{const [key,x]=side(r,s),st=stageOf(x),pl=x.plan||{},vivo=cotacaoVivaTec(r.ticker,x.price),stV=statusGatilhoVivo(pl,key,vivo.px),cf=confluenciaInst(r,key,vivo.px),dtS=fmtDataSinal(sigMap.get(String(r.ticker).toUpperCase()+'|'+key)),isSel=r.ticker===activeTk;return '<tr data-tk="'+E(r.ticker)+'" class="'+(isSel?'tech-row-sel':'')+'" title="Clique para ver '+E(r.ticker)+' no gráfico acima"><th>'+(w.DiarioLogos?.html?.(String(r.ticker).replace(/USDT$/,''),18)||'')+E(r.ticker)+(dtS?' <small style="display:block;font-weight:400;opacity:.75">📅 '+E(dtS)+'</small>':'')+(r.bdr?' <small>BDR '+E(r.bdr)+'</small>':'')+(r.holding?' <small>CARTEIRA</small>':'')+(r.watching?' <small>WL</small>':'')+'</th><td><span class="tech821-dir '+(key==='buy'?'up':'dn')+'">'+(key==='buy'?'COMPRA':'SHORT')+'</span></td><td><span class="tech-st-pill tech-st-'+st+'">'+E(stageLabels[st]||st)+'</span>'+(stV?' <small style="display:block;font-size:10.5px">'+E(stV.txt)+'</small>':'')+'</td><td class="tech-num">'+techScore(x.score)+'</td><td class="tech-num">'+fmt(x.metrics.rs,0)+'</td><td class="tech-num">'+vezesRisco(pl.rr,true)+'</td><td class="tech-num">'+fmt(x.metrics.rvol,2)+'x</td><td class="tech-num">'+fmtMoney(pl.entry,r.market||'BR')+'</td><td class="tech-num">'+fmtMoney(pl.stop,r.market||'BR')+'</td><td class="tech-num">'+fmtMoney(pl.target1,r.market||'BR')+'</td><td>'+(cf.total?'🔥 Conf. Total · ':'')+(cf.squeeze?'⚡ Squeeze · ':'')+(cf.balProx?'⚠ Bal. · ':'')+(x.divergencia?.tipo?'Div. '+(x.divergencia.tipo==='alta'?'Alta':'Baixa')+' · ':'')+(x.fib.cluster?'Fibo · ':'')+(x.radars?.obvAntecipador?'OBV Antec. · ':'')+(x.metrics.obvConfirmed?'OBV OK':'OBV pend.')+'</td><td><button type="button" data-tech-detail="'+E(r.ticker)+'">Plano</button> <button type="button" data-dt815="foco" data-tk="'+E(r.ticker)+'">Terminal</button> <button type="button" data-tech-watch="'+E(r.ticker)+'">'+(r.watching?'WL ✓':'+WL')+'</button></td></tr>'};
 const renderTabela=arr=>'<div class="scr-table-wrap tech-desk-table"><table class="tech-table"><thead>'+(TT?TT.cabecalho(ordT,'<th scope="col">Confluências</th><th scope="col">Ações</th>'):'<tr><th>Ativo</th><th>Direção</th><th>Estágio</th><th>Nota / 10</th><th>RS</th><th>Retorno/risco</th><th>Vol. rel.</th><th>Gatilho</th><th>Stop</th><th>Alvo 1</th><th>Confluências</th><th>Ações</th></tr>')+'</thead><tbody>'+arr.slice(0,80).map(renderRow).join('')+'</tbody></table></div>';
 const usRows=m==='world'?rowsT.filter(r=>r.market==='US'):[];
 const crRows=m==='world'?rowsT.filter(r=>r.market==='CRYPTO'):[];
 const worldPills=m==='world'
  ?('<div class="rtq-hacts" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 10px" role="tablist" aria-label="Separar Ações EUA e Cripto">'+
    [['all','Todos ('+rowsT.length+')'],['us','🇺🇸 Ações EUA ('+s.rows.filter(r=>r.market==='US').length+')'],['crypto','₿ Cripto 24/7 ('+s.rows.filter(r=>r.market==='CRYPTO').length+')']].map(([k,lb])=>'<button type="button" role="tab" aria-selected="'+(s.filter===k?'true':'false')+'" class="btn s'+(s.filter===k?' on':'')+'" data-tech-mkt-pill="'+k+'">'+lb+'</button>').join('')+
   '</div>')
  :'';
 const corpoOport=m==='world'&&s.filter==='all'&&usRows.length&&crRows.length
  ?('<h4 style="margin:10px 0 6px;font-size:13px;color:var(--tx)">🇺🇸 Ações EUA · NYSE / Nasdaq ('+usRows.length+')</h4>'+
    (modoT==='tabela'?'':mobileCards(usRows,s))+renderTabela(usRows)+
    '<h4 style="margin:16px 0 6px;font-size:13px;color:var(--tx)">₿ Criptomoedas · 24/7 USDT ('+crRows.length+')</h4>'+
    (modoT==='tabela'?'':mobileCards(crRows,s))+renderTabela(crRows))
  :((modoT==='tabela'?'':mobileCards(rowsT,s))+renderTabela(rowsT));
 const bodyHtml=
  '<section class="scr-panel tech-panel'+(modoT==='tabela'?' tech1307-tabela':' tech1307-cards')+'"><div class="scr-head"><h3>Oportunidades · '+rows.length+' no filtro</h3><span class="scr-hint">Clique numa ação para ver no gráfico acima · candles fechados</span>'+(TT?TT.alternador(modoT):'')+'</div>'+
  worldPills+
  corpoOport+
  (rows.length?'':'<p class="scr-empty">Nenhum setup com candles fechados e critérios confirmados para este filtro.</p>')+'</section>'+
  kpis(s)+graph(rows,s)+
  renderHistoricoSinaisTec(m)+
  detail(s,rows)+
  manualV16Html(s,rows);
 const sideInner=
  '<header class="tech-side-head"><div><p class="an-kicker">SCANNER TÉCNICO</p><h2 id="an-title" class="cl-head">'+(w.DiarioColorLink?.chip('tec-'+m)||'')+title+'</h2></div><span class="an-badge">'+s.rows.length+'</span></header>'+
  (w.DiarioFiboVisual?.view(m)||'')+
  opportunityBoard(s)+
  '<div class="tech-controls tech-controls-v1082 tech-controls-side">'+
  '<label>Estratégia / Radar '+presetSelect+'</label>'+
  '<label>Estágio '+choice('stage',stageOptions,s.stage)+'</label>'+
  '<label>Direção '+choice('dir',[['both','Ambos'],['buy','Compra · Alta'],['sell','Venda / Short']],s.dir)+'</label>'+
  '<label>Timeframe '+choice('tf',[['1d','Diário (1D)'],['1h','60 min (1H)'],['15m','15 min (15M)']],s.tf)+'</label>'+
  (m==='world'?'<label>Mercado '+choice('filter',[['all','Todos'],['us','Ações EUA (USD)'],['crypto','Cripto (USDT)']],s.filter)+'</label>':'')+
  '<label>Busca <input data-tech-search type="search" value="'+E(s.search)+'" placeholder="Ticker / nome" autocomplete="off"></label></div>'+
  '<div class="scr-top tech-side-actions"><span role="status" aria-live="polite">'+(s.loading?(s.autoScan?'Varredura em lotes: ':'Coletando candles: ')+s.progress+' ativo(s)…':s.error?E(s.error):E(s.info||'Snapshot local'))+'</span><div class="tech-action-grid"><button class="btn s" type="button" data-tech-reload="1" '+(s.loading&&!s.autoScan?'disabled':'')+'>Atualizar</button> <button class="btn s" type="button" data-tech-more="1" '+(s.loading||pend<=0?'disabled':'')+'>+ Lote</button> <button class="btn s" type="button" data-tech-scan-all="1" '+(pend<=0&&!s.autoScan?'disabled':'')+'>'+(s.autoScan?'Pausar':'Varrer ('+pend+')')+'</button> <button class="btn s" type="button" data-eb-open="'+E(s.preset==='todos'?'fibo':s.preset.replace(/^radar-.*/,'fibo'))+'">Biblioteca</button> <button class="btn s" type="button" data-tech-pdf="1" '+(s.busyPDF||top.length<10?'disabled':'')+' title="'+(top.length<10?'Rode a varredura: o dossiê precisa de 10 ativos validados ('+top.length+' agora).':'Gerar o Dossiê PDF com os 10 melhores')+'">'+(top.length<10?'PDF ('+top.length+'/10)':'PDF Top 10')+'</button></div></div>'+
  coverageBar(s,m);
 const _mv=w.DiarioMotorVivo;
 const _mvModo=_mv?.getModo?.()||'oportunidades';
 const mvTopHtml=_mv?_mv.renderSwitcher(_mvModo):'';
 let _finalBody=bodyHtml,_finalHideChart=!!s.chartHidden,_hideTvPanel=false;
 if(_mv&&['oportunidades','central','grade','placar'].includes(_mvModo)){
  _finalBody=_mv.renderPanel(s.rows,{tf:s.tf,market:m==='br'?'BR':'US',hideSwitcher:true});
  _hideTvPanel=_mvModo!=='oportunidades';
  _finalHideChart=_hideTvPanel||!!s.chartHidden;
 }
 return {tvKey,mvTopHtml,barHtml,frameHtml,bodyHtml:_finalBody,sideInner,chartHidden:_finalHideChart,hideTvPanel:_hideTvPanel};
}
/* v1752: Varredura | Swing | Opções | Day trade. A escolha vale enquanto o app está aberto e é uma por mercado. */
const mesaDe=m=>w.DiarioMesasTecnico&&states[m]?.mesa||'varredura';
const mesaHtml=m=>mesaDe(m)==='varredura'?'':w.DiarioMesasTecnico.html(m,mesaDe(m));
function viewMesa(m){return '<div data-tech-root="'+m+'" data-cl-src="tec-'+m+'"><div id="tech-mesas">'+w.DiarioMesasTecnico.barra(mesaDe(m))+'</div><div id="tech-mesa-corpo">'+mesaHtml(m)+'</div></div>'}
function renderMesa(m){
 const el=d.querySelector('#an-root [data-tech-root="'+m+'"] #tech-mesa-corpo');if(!el)return false;
 const h=mesaHtml(m);if(el._h===h)return true;
 const abertos=new Set([...el.querySelectorAll('details[open]')].map(x=>x.querySelector('summary')?.textContent));w.DiarioScrollAbas?.capture(el);el.innerHTML=h;el._h=h;
 el.querySelectorAll('details').forEach(x=>{if(abertos.has(x.querySelector('summary')?.textContent))x.open=true});w.DiarioScrollAbas?.restore(el);return true;
}
function trocaMesa(m,k){
 states[m].mesa=k;const root=d.getElementById('an-root');if(!root||!w.DiarioAnalises?.view)return;
 w.DiarioAnalises.refresh();if(k==='varredura')void enter(m);d.querySelector('[data-tech-mesa="'+k+'"]')?.focus?.({preventScroll:true});
}
function abrirMesa(m,k){states[m].mesa=k;d.querySelector('[data-an-sub^="tecnico-"]')?.click()}
function view(m){
 if(mesaDe(m)!=='varredura')return viewMesa(m);
 const p=buildParts(m);
 // v1716: a barra nasce sabendo o que mostra; sem isso a 1ª atualização a refazia igual e engolia o toque.
 queueMicrotask(()=>{const b=d.querySelector('[data-tech-root="'+m+'"] #tech-tv-bar');if(b&&b._h===undefined)b._h=p.barHtml;sincAia();sincPro();});
 return '<div data-tech-root="'+m+'" data-cl-src="tec-'+m+'">'+
  (w.DiarioMesasTecnico?'<div id="tech-mesas">'+w.DiarioMesasTecnico.barra('varredura')+'</div>':'')+
  '<div id="tech-mv-top">'+p.mvTopHtml+'</div>'+
  '<section class="scr-panel tech-tv-panel" aria-label="Gráfico TradingView do ativo selecionado"'+(p.hideTvPanel?' hidden':'')+'>'+
   '<div class="tech-tv-bar" id="tech-tv-bar">'+p.barHtml+'</div>'+
   '<div class="tech-tv-frame-wrap" id="tech-tv-mount" data-tv-key="'+E(p.tvKey)+'"'+(p.chartHidden?' hidden':'')+'>'+p.frameHtml+'</div>'+
  '</section>'+
  '<div id="tech-main-body">'+p.bodyHtml+'</div></div>';
}
function sidebarView(m){
 if(mesaDe(m)!=='varredura')return '';
 const p=buildParts(m);
 return '<section class="ui-card tech-side-card" data-tech-side="'+m+'" aria-label="Controles do Scanner Técnico">'+p.sideInner+'</section>';
}
/* v821: nota técnica com barra na célula. */
function techScore(v){const n=Number(v);if(!isFinite(n))return fmt(v);const c=n>=7?'ok':n>=5?'at':'';return '<span class="scr821-score '+c+'"><i style="width:'+Math.max(0,Math.min(100,n*10)).toFixed(0)+'%"></i></span>'+fmt(n)}
function leave(){
 w.DiarioFiboVisual?.leave?.();
 try{w.DiarioAnalistaIA?.sair?.()}catch{}
 w.DiarioMotorVivo?.stopRoleta?.();
 w.DiarioOsciladoresPro?.unmount?.();
 w.DiarioBinanceAnalises?.stop();
 if(current){const s=states[current];if(!s.aia)s.aiaFixo=null;s.token++;s.autoScan=false;s.abort?.abort();s.abort=null;s.workerReject?.(Error('Análise técnica interrompida ao sair da aba'));s.workerReject=null;s.worker?.terminate();s.worker=null;s.backtestReject?.(Error('Aba fechada'));s.backtestWorker?.terminate();s.backtestWorker=null;s.backtestReject=null;s.loading=false;s.busyPDF=false;}
 current='';observer?.disconnect();observer=null;
}
function watch(){
 if(observer)return;
 observer=new MutationObserver(()=>{queueMicrotask(()=>{if(current&&!active())leave()})});
 observer.observe(d.getElementById('app')||d.body,{childList:true,subtree:true});
}
async function enter(m){
 if(!states[m])return;
 if(current&&current!==m)leave();current=m;watch();
 void w.DiarioAnalisesPlus?.carregarConsensoBtc?.(false)?.then?.(()=>{if(current===m&&active())render()});
 if(m==='world'&&!d.hidden)w.DiarioBinanceAnalises?.start(['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']);
 w.DiarioMotorVivo?.startRoleta?.(()=>current&&states[current]?states[current].rows:[],()=>current&&states[current]?states[current].tf:'1d',()=>{if(current&&active())render();});
 const s=states[m],u=owner();
 if(s.owner!==u){s.owner=u;s.rows=[];s.universe=[];s.next=0;s.detail='';s.unavailable=[];s.autoScan=false;}
 if(mesaDe(m)!=='varredura'){Promise.resolve(w.DiarioAnalisesPlus?.garantirDados?.()).then(()=>{w.DiarioAnalisesPlus?.sincronizarMesas?.();if(current===m&&active())render()}).catch(()=>{});return} // v1752: a mesa não gasta varredura
 if(s.rows.length||s.loading)return;
 const cached=await read('snapshot|'+m+'|'+s.tf,15*60000);
 if(current!==m||owner()!==u)return;
 if(cached?.rows?.length&&cached.rsUniversoFixo==='v1376'){
  s.rows=markHoldings(cached.rows);s.universe=cached.universe||[];s.next=cached.next||s.rows.length;
  s.unavailable=Array.isArray(cached.unavailable)?cached.unavailable:[];
  s.coverage=cached.coverage||{totalUniverso:s.universe.length,elegiveis:s.universe.length,filtrados:0,analisados:s.rows.length,pendentes:Math.max(0,s.universe.length-s.next),indisponiveis:s.unavailable.length};
  s.updatedAt=cached.updatedAt||'';s.info='Snapshot local · '+s.updatedAt;render();return;
 }
 void load(m);
}
function isMarketOpenNow(m){
 try{
  const c=w.DiarioSessoes?.context?.();
  return m==='br'?c?.b3?.state==='regular':c?.us?.state==='regular';
 }catch{return false}
}
async function load(m,more=false){
 const s=states[m],u=owner();s.token++;const token=s.token;s.abort?.abort();s.workerReject?.(Error('Substituída por nova análise'));s.workerReject=null;s.worker?.terminate();s.worker=null;
 const ac=new AbortController();s.abort=ac;s.loading=true;s.error='';s.progress=0;
 if(!more){s.rows=[];s.next=0;s.universe=[];s.unavailable=[];}render();
 try{
  if(!s.universe.length){
   const fundamentals=await fundamental(m==='br'?'BR':'US',ac.signal);
   s.universe=candidates(s,m,fundamentals);
   // Fundamentalista: apenas leitura do snapshot já existente.
   s.fundData=Object.fromEntries((fundamentals?.universe_rows||[]).map(r=>[r.ticker,Number(r[m==='br'?'score_quant_br':'score_quant_us'])||null]));
  }
  const isMobile=(w.innerWidth||1200)<860;
  const lotSize=more?(isMobile?16:24):(m==='br'?60:80);
  const chunk=s.universe.slice(s.next,s.next+lotSize);
  if(!chunk.length){s.autoScan=false;s.info='Varredura concluída: todos os '+s.universe.length+' ativos elegíveis examinados.';return}
  const collected=[],failures=[];
  let index=0;
  const concurrency=isMobile?4:8;
  const worker=async()=>{
   while(index<chunk.length&&token===s.token&&!ac.signal.aborted){
    const asset=chunk[index++];
    try{
     const item=await receive(asset,s.tf,ac.signal),daily=item.daily||[];
     if(daily.length>=20){
      const liquid=daily.slice(-20).reduce((a,c)=>a+Number(c[4]??c.c)*Number(c[5]??c.v),0)/20;
      if(asset.market!=='CRYPTO'&&liquid<(asset.market==='BR'?1e6:2e6))throw Error('Liquidez insuficiente');
      const close=Number(daily.at(-1)[4]??daily.at(-1).c);
      if(asset.market!=='CRYPTO'&&close<1)throw Error('Penny stock');
     }
     collected.push(item);
    }catch(e){if(!ac.signal.aborted)failures.push(asset.ticker+': '+String(e.message||e).slice(0,55))}
    s.progress++;if(token===s.token)render();
   }
  };
  await Promise.all(Array.from({length:concurrency},()=>worker()));
  if(ac.signal.aborted||token!==s.token||current!==m||owner()!==u)return;
  s.next+=chunk.length;
  const unavSet=new Set(s.unavailable||[]);
  for(const f of failures)unavSet.add(String(f).split(':')[0]);
  for(const ok of collected)unavSet.delete(ok.ticker);
  s.unavailable=[...unavSet];
  if(collected.length){
   // Reavalia também ativos já analisados usando somente o IndexedDB local.
   const previous=[];
   for(const prior of s.rows.slice(-550)){
    if(ac.signal.aborted||token!==s.token)break;
    const asset=s.universe.find(x=>x.ticker===prior.ticker);
    if(!asset)continue;
    const head=await read('candles|'+asset.market+'|'+asset.ticker+'|'+s.tf,6*3600000);
    const daily=s.tf==='1d'?head:await read('candles|'+asset.market+'|'+asset.ticker+'|1d',6*3600000);
    const higher=s.tf==='15m'?await read('candles|'+asset.market+'|'+asset.ticker+'|1h',6*3600000):s.tf==='1h'?daily:null;
    if(head?.candles?.length>=210&&daily?.candles?.length>=210)
     previous.push({...asset,candles:head.candles,daily:daily.candles,higher:higher?.candles||null,source:head.source,updatedAt:head.fetchedAt});
   }
   const batch=[...previous,...collected].slice(-650);
   if(ac.signal.aborted||token!==s.token)return;
   const bench={};
   // Isolamento de mercados: só consulta o benchmark do mercado ativo.
   const benchKeys=m==='br'?['BR']:['US','CRYPTO'];
   for(const key of benchKeys)try{const symbol=key==='BR'?'IBOV':key==='US'?'SPX':'BTCUSDT';let b=await read('candles|'+key+'|'+symbol+'|1d',6*3600000);if(!b?.candles)b=await candles({market:key,ticker:symbol},'1d',ac.signal);if(b?.candles)bench[key]=b.candles}catch{}
   const result=await new Promise((resolve,reject)=>{
    try{
     const wk=new Worker('tecnico-worker.js?v=779');s.worker=wk;s.workerReject=reject;
     wk.onmessage=event=>{if(event.data.reqId!==token)return;if(event.data.action==='DONE')resolve(event.data.rows);else reject(Error(event.data.error||'Falha de cálculo'))};
     wk.onerror=e=>reject(Error(e.message||'Falha no worker'));
     const fixed=s.universe.slice(0,m==='br'?60:80);
      const rsUniverse={BR:fixed.filter(x=>x.market==='BR').map(x=>x.ticker),
       US:fixed.filter(x=>x.market==='US').map(x=>x.ticker),
       CRYPTO:fixed.filter(x=>x.market==='CRYPTO').map(x=>x.ticker)};
      wk.postMessage({action:'RUN',reqId:token,tf:s.tf,assets:batch,benchmarks:bench,rsUniverse,rsAsOf:new Date().toISOString(),dropLastForming:isMarketOpenNow(m)});
    }catch(e){reject(e)}
   }).finally(()=>{s.worker?.terminate();s.worker=null;s.workerReject=null});
   if(ac.signal.aborted||token!==s.token)return;
   const fund=s.fundData||{};
   const merged=result.map(x=>{
    const u=s.universe.find(y=>y.ticker===x.ticker);
    return {...x,fund:fund[x.ticker]??u?.fund??null,fundamentals:x.fundamentals||u?.fundamentals||null};
   });
   const replaced=new Set(merged.map(x=>x.ticker));s.rows=markHoldings(s.rows.filter(x=>!replaced.has(x.ticker)).concat(merged));
   try{
    w.DiarioResearchTeses?.syncFromTechnicalScan?.(merged,{market:m==='br'?'BR':'US',tf:s.tf});
    if(w.DiarioMotorVivo?.despacharConfirmados){
     const _mvOps=w.DiarioMotorVivo.listarOportunidades(s.rows,s.tf);
     w.DiarioMotorVivo.despacharConfirmados(_mvOps,{tf:s.tf});
    }
    for(const item of collected){const lastC=item.candles?.at?.(-1);if(lastC)w.DiarioResearchTeses?.monitorWithQuote?.(item.ticker,{o:lastC[1]??lastC.o,h:lastC[2]??lastC.h,l:lastC[3]??lastC.l,c:lastC[4]??lastC.c});}
   }catch{}
   s.coverage={...(s.coverage||{}),elegiveis:s.universe.length,analisados:s.rows.length,pendentes:Math.max(0,s.universe.length-s.next),indisponiveis:s.unavailable.length};
   s.updatedAt=new Date().toLocaleString('pt-BR');s.info='Cálculo local · '+s.updatedAt+' · '+s.unavailable.length+' indisponível(is)';
   void store('snapshot|'+m+'|'+s.tf,{rows:s.rows.map(x=>({...x,holding:false})),universe:s.universe,next:s.next,unavailable:s.unavailable,coverage:s.coverage,updatedAt:s.updatedAt,rsUniversoFixo:'v1376'});
  }else if(!s.rows.length)s.error='Nenhum candle histórico válido nesta amostra. '+failures.slice(0,2).join('; ')+'. Tente atualizar novamente em alguns instantes.';
 }catch(e){if(!ac.signal.aborted&&token===s.token){s.autoScan=false;s.error=String(e.message||e).slice(0,240)}}
 finally{
  if(token===s.token){
   s.loading=false;s.abort=null;render();
   if(s.autoScan&&current===m&&s.next<s.universe.length&&!d.hidden){
    queueMicrotask(()=>{if(s.autoScan&&current===m&&!s.loading)void load(m,true);});
   }else if(s.next>=s.universe.length){s.autoScan=false;render();}
  }
 }
}
d.addEventListener('change',e=>{
 const el=e.target?.closest?.('[data-tech-change]');if(!el||!active())return;
 const s=states[current],key=el.dataset.techChange;
 if(!['tf','dir','filter','preset','stage'].includes(key))return;
 s[key]=el.value;s.detail='';
 if(key==='tf'){s.autoScan=false;s.rows=[];s.universe=[];s.next=0;s.unavailable=[];void load(current)}else render();
});
d.addEventListener('input',e=>{if(!e.target?.matches?.('[data-tech-search]')||!active())return;const s=states[current];s.search=e.target.value;// Refiltrar sem requisição externa.
 // A pesquisa completa é aplicada no próximo redesenho, sem timer em segundo plano.
 if(e.target.value.length===0||e.target.value.length>=2){const sel=e.target.selectionStart;render();const field=d.querySelector('[data-tech-search]');if(field){field.focus();field.setSelectionRange(sel,sel)}}
});
d.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-tech-mesa],[data-mesa-varrer]');if(!b||!current||!active())return;e.preventDefault();e.stopPropagation();const m=current;
 if(b.dataset.techMesa){if(mesaDe(m)!==b.dataset.techMesa)trocaMesa(m,b.dataset.techMesa);return}
 const s=states[m];if(s.tf!=='15m'){s.tf='15m';s.rows=[];s.universe=[];s.next=0;s.unavailable=[]}trocaMesa(m,'varredura');
});
d.addEventListener('click',async e=>{
 // v1369: clicar em qualquer linha da tabela ou card de Oportunidades troca o gráfico TradingView acima imediatamente
 if(active()&&!e.target.closest('button,a,input,select,summary')){
  const rowHit=e.target.closest('.tech-table tbody tr[data-tk], .tech-mcard[data-tk]');
  if(rowHit&&rowHit.dataset.tk){
   const m0=current,s0=states[m0],tk=String(rowHit.dataset.tk).trim().toUpperCase();
   if(tk){
    s0.chartTk=tk;s0.chartHidden=false;
    try{w.DiarioBarraContexto?.definirFoco?.(tk);}catch{}
    render();
    const tvPanel=d.querySelector('.tech-tv-panel');
    if(tvPanel){const rc=tvPanel.getBoundingClientRect();if(rc.top<0||rc.top>w.innerHeight*0.55)tvPanel.scrollIntoView({block:'nearest',behavior:'smooth'});}
    return;
   }
  }
 }
 const el=e.target.closest('[data-tech-pro-toggle],[data-tech-tv-toggle],[data-tech-livermore],[data-tech-liv-pdf],[data-tech-modo],[data-tech-ord],[data-tech-preset],[data-tech-mkt-pill],[data-tech-reload],[data-tech-more],[data-tech-scan-all],[data-tech-board-stage],[data-tech-watch],[data-tech-alerta],[data-tech-detail],[data-tech-point],[data-tech-close],[data-tech-pdf],[data-tech-ai],[data-tech-conselho]');
 if(!el||!active())return;e.preventDefault();const m=current,s=states[m];
 if(el.hasAttribute('data-tech-pro-toggle')){s.modoPro=!s.modoPro;if(s.modoPro){s.chartHidden=false;s.aia=false;}else{w.DiarioOsciladoresPro?.unmount?.();}render();if(s.modoPro){queueMicrotask(sincPro);}return}
 if(el.hasAttribute('data-tech-tv-toggle')){s.chartHidden=!s.chartHidden;render();return}
 if(el.dataset.techMktPill){s.filter=el.dataset.techMktPill;s.detail='';render();return}
 if(el.dataset.techModo){w.DiarioTecTabela?.gravarModo(el.dataset.techModo);render();return}
 if(el.dataset.techOrd){const TT=w.DiarioTecTabela;if(TT)TT.gravarOrd(TT.proxima(TT.lerOrd(),el.dataset.techOrd));render();return}
 if(el.dataset.techPreset){s.preset=el.dataset.techPreset;s.detail='';render();return}
 if(el.dataset.techBoardStage){
  const st=el.dataset.techBoardStage,dir=el.dataset.techBoardDir||'';
  if(s.stage===st&&(!dir||s.dir===dir)){s.stage='all';if(dir)s.dir='both';}
  else{s.stage=st;if(dir)s.dir=dir;}
  s.detail='';render();return;
 }
 if(el.dataset.techWatch){toggleWatch(el.dataset.techWatch);render();return}
 if(el.dataset.techAlerta){
  const tk=el.dataset.techAlerta,px=el.dataset.techPx||'';
  if(typeof w.abrirAlertaRapido==='function'){w.abrirAlertaRapido(tk,px);return}
  try{localStorage.setItem('dt-alerta-draft',JSON.stringify({tk,px,at:Date.now()}))}catch{}
  if(typeof w.toast==='function')w.toast('Gatilho de '+tk+(px?' ('+px+')':'')+' copiado para alertas.');
  return;
 }
 if(el.hasAttribute('data-tech-scan-all')){
  if(s.autoScan){s.autoScan=false;s.abort?.abort();render();return}
  s.autoScan=true;if(!s.loading)void load(m,s.next>0);else render();return;
 }
 if(el.hasAttribute('data-tech-reload')){s.autoScan=false;void load(m);return}
 if(el.hasAttribute('data-tech-more')){void load(m,true);return}
 if(el.dataset.techDetail||el.dataset.techPoint){const tk=el.dataset.techDetail||el.dataset.techPoint;s.chartTk=tk;s.detail=tk;render();void historicoNoDetalhe(m,s.detail);d.getElementById('tech-detail')?.scrollIntoView({block:'start',behavior:'smooth'});return}
 if(el.hasAttribute('data-tech-close')){s.detail='';render();return}
 if(el.dataset.techConselho){
  const tk=el.dataset.techTk||s.detail,ed=el.dataset.techConselho;
  const r=markHoldings(s.rows).find(x=>x.ticker===tk);
  if(r&&typeof w.DiarioConselhoIA==='function'){
   const [dir,x]=side(r,s);if(!x?.valid)return;const pl=x.plan||{};
   const px=Number(r.price||r.close||pl.entry);
   const sma200=Number(x.metrics.sma200),sma50=Number(x.metrics.sma50),rsi=Number(x.metrics.rsi14);
   const tendTxt=(Number.isFinite(px)&&Number.isFinite(sma200)?(px>=sma200?'preço ACIMA da SMA200':'preço ABAIXO da SMA200'):'SMA200 indisponível')+
    (Number.isFinite(px)&&Number.isFinite(sma50)?(px>=sma50?' e ACIMA da SMA50':' e ABAIXO da SMA50'):'');
   const rsiTxt=Number.isFinite(rsi)?fmt(rsi,1)+(rsi>=70?' (sobrecomprado)':rsi<=30?' (sobrevendido)':' (zona neutra)'):'N/D';
   const regraMkt=m==='br'?'Mercado BR (B3, BRL, referência Selic/DI).':'Mercado EUA/Global (USD, referência Fed Funds/Treasury 10Y — NÃO citar Selic).';
   const ctx=['ATIVO TÉCNICO: '+r.ticker+' ('+(m==='br'?'Brasil':'EUA/Cripto')+' · '+s.tf+') · Dados '+String(r.updatedAt||'N/D')+' · Direção: '+(dir==='buy'?'Compra':'Venda/Short')+' · Nota: '+fmt(x.score,2)+'/10',
    regraMkt,
    'Regime técnico: '+tendTxt+' · SMA20='+fmt(x.metrics.sma20,2)+' · SMA50='+fmt(x.metrics.sma50,2)+' · SMA150='+fmt(x.metrics.sma150,2)+' · SMA200='+fmt(x.metrics.sma200,2)+' · ATR14 (Wilder)='+fmt(x.metrics.atr14Wilder??x.metrics.atr14,2)+' · ATR14 (média simples · regra do Técnico)='+fmt(x.metrics.atr14Regra??x.metrics.atr14,2),
    'RS='+fmt(x.metrics.rs,0)+' · IFR14='+rsiTxt+' · RVOL='+fmt(x.metrics.rvol,2)+'x · Minervini='+(x.minervini.score??'N/D')+'/8',
    'Plano condicional: Gatilho '+fmt(pl.entry,2)+' · Stop '+fmt(pl.stop,2)+' · Alvo 1 '+fmt(pl.target1,2)+' · Alvo 2 '+fmt(pl.target2,2)+' · Retorno '+vezesRisco(pl.rr)+' (líquido '+vezesRisco(pl.rrNet)+')',
    'Estrutura: Fib '+(x.fib.zone?'em zona':'fora da zona')+(x.fib.cluster?' + cluster':'')+' · RMC '+(x.turn.confirmed?'OK':'pendente')+' · CISD '+(x.turn.cisd?'OK':'não')+' · Elliott: '+(x.elliott.label||'—'),
    r.evidencias&&w.DiarioEvidenciasEngine?.buildEvidenceBrief?w.DiarioEvidenciasEngine.buildEvidenceBrief(r.evidencias):'',
    r.backtest?'Backtest: '+resultadoBacktest(r):''].filter(Boolean).join('\n');
   const titulo=ed==='munger'?'Munger (Crítico) · '+r.ticker:'Parecer Técnico · '+r.ticker;
   const pr=(ed==='munger'?'Ataque este setup técnico no modo crítico/inversão (o que invalida, risco de violinada/armadilha, qualidade do retorno sobre o risco e volume) sem citar livros e sem usar asteriscos de itálico:\n':'Faça um parecer técnico direto deste setup (força real da tendência, qualidade do ponto de entrada/stop/R-R, volume e riscos de execução) sem citar livros e sem usar asteriscos de itálico:\n')+ctx;
   w.DiarioConselhoIA(ed,titulo,pr);
  }
  return;
 }
 if(el.dataset.techLivermore){
  const tk=el.dataset.techLivermore,r=markHoldings(s.rows).find(x=>x.ticker===tk);
  const host=d.querySelector('[data-liv-panel="'+tk+'"]');
  if(!r||!host||!w.DiarioLivermoreGraficos?.renderHtmlPanel)return;
  const [dir,x]=side(r,s);
  host.innerHTML='<p style="margin-top:10px;color:#94A3B8;font-size:12px">Carregando os 4 gráficos Livermore de '+E(tk)+'…</p>';
  let saved=await read('candles|'+r.market+'|'+r.ticker+'|'+s.tf,s.tf==='1d'?6*3600000:10*60000);
  if(!saved?.candles?.length){
   try{saved=await candles({ticker:r.ticker,market:r.market||(m==='br'?'BR':'US')},s.tf,AbortSignal.timeout(15000));}catch{}
  }
  if(!saved?.candles?.length){host.innerHTML='<p style="margin-top:10px;color:#94A3B8;font-size:12px">Não foi possível carregar os candles de '+E(tk)+' agora. Tente atualizar a varredura.</p>';return}
  host.innerHTML=w.DiarioLivermoreGraficos.renderHtmlPanel({ticker:r.ticker,analysis:x,candles:saved.candles,tf:s.tf,theme:tvTheme(),dir:dir==='sell'?-1:1});
  host.scrollIntoView({block:'nearest',behavior:'smooth'});
  return;
 }
 if(el.dataset.techLivPdf&&!s.busyPDF){
  const tk=el.dataset.techLivPdf,r=markHoldings(s.rows).find(x=>x.ticker===tk);
  if(!r||!w.DiarioTecnicoPDF?.shareLivermore)return;
  const ticket=w.DiarioPDFiOS?.prepare();
  s.busyPDF=true;s.error='';render();
  try{
   const [dir,x]=side(r,s);
   let saved=await read('candles|'+r.market+'|'+r.ticker+'|'+s.tf,s.tf==='1d'?6*3600000:10*60000);
   if(!saved?.candles?.length){
    saved=await candles({ticker:r.ticker,market:r.market||(m==='br'?'BR':'US')},s.tf,AbortSignal.timeout(15000));
   }
   if(!saved?.candles?.length)throw Error('Histórico de candles de '+tk+' indisponível no aparelho.');
   const result=await w.DiarioTecnicoPDF.shareLivermore(r.ticker,x,saved.candles,{tf:s.tf,dir:dir==='sell'?-1:1},ticket);
   if(!result.cancelled)s.info='Relatório Livermore de '+tk+': '+result.pages+' páginas.';
  }catch(e){ticket?.close?.();s.error='PDF Livermore: '+String(e.message||e).slice(0,190)}
  finally{s.busyPDF=false;render()}
  return;
 }
 if(el.dataset.techAi){w.DiarioAnalises?.command?.('TECNICO '+el.dataset.techAi);return}
 if(el.hasAttribute('data-tech-pdf')&&!s.busyPDF){
  const rows=autoTop(s);
  if(rows.length!==10){avisoPdfInsuficiente(s,rows.length);return}
  // Safari/PWA: a janela precisa nascer no mesmo clique, antes do primeiro await.
  const ticket=w.DiarioPDFiOS?.prepare();
  s.busyPDF=true;s.error='';render();
  try{
   const reportRows=[];
   for(const r of rows){
    const key='candles|'+r.market+'|'+r.ticker+'|'+s.tf;
    const saved=await read(key,s.tf==='1d'?6*3600000:10*60000);
    if(!barrasRecentes(saved?.candles,r,s.tf))
     throw Error('Histórico de candles de '+r.ticker+' vencido ou ausente: atualize antes do PDF.');
    const history=s.tf==='1d'?saved:await read('candles|'+r.market+'|'+r.ticker+'|1d',6*3600000);
    const backtest=r.backtest||await backtestFor(s,r,history?.candles,'1d');
    const dirConf=side(r,s)[0]==='sell'?-1:1;
    let acertoConf=r.acertoConf?.dir===dirConf?r.acertoConf:null;
    if(!acertoConf&&history?.candles?.length&&w.DiarioTecnicoEngine?.acertoConfluencia){try{acertoConf={dir:dirConf,...w.DiarioTecnicoEngine.acertoConfluencia(history.adjustedCandles||history.candles,dirConf)}}catch{}}
    reportRows.push({...r,acertoConf,chartCandles:saved.candles,chartTimeframe:s.tf,chartSource:saved.source||r.source,backtest});
   }
   const result=await w.DiarioTecnicoPDF.share(m,reportRows,s.tf,ticket);
   if(!result.cancelled)s.info='Dossiê técnico de 10 ativos: '+result.pages+' páginas.';
  }catch(e){ticket?.close?.();s.error='PDF: '+String(e.message||e).slice(0,190)}
  finally{s.busyPDF=false;render()}
 }
});
d.addEventListener('input',e=>{
 const inp=e.target?.closest?.('[data-tech-risco]');
 if(!inp)return;
 const v=Number(inp.value);
 if(Number.isFinite(v)&&v>0){try{localStorage.setItem(K_TEC_RISCO,String(v))}catch{}}
 const box=inp.closest('.tech-trade-plan')?.querySelector('[data-tech-mao-out]');
 if(!box)return;
 const pl={entry:Number(inp.dataset.e),stop:Number(inp.dataset.s),target1:Number(inp.dataset.t1),targetFinal:Number(inp.dataset.tf)};
 const d0=calcMaoDados(v,pl,inp.dataset.dir||'buy',inp.dataset.mkt||'BR'),money=x=>fmtMoney(x,inp.dataset.mkt||'BR');
 box.innerHTML=d0
  ?'Qtd: <b>'+d0.qtdTxt+'</b> · Capital: <b>'+money(d0.cap)+'</b> · Risco real: <b>'+money(d0.riscoReal)+'</b>'+(d0.ganhoA1!=null?' · Parcial 50% no Alvo 1: <b>+'+money(d0.ganhoA1)+'</b> (sobe stop p/ breakeven)':'')+(d0.ganhoFin!=null?' · Alvo final: <b>+'+money(d0.ganhoFin)+'</b>':'')
  :'Informe um risco válido para calcular o tamanho da mão.';
});
let _techProfitUlt=0,_techProfitTm=null;
function renderProfitTech(){
 if(d.hidden||!active()||!d.querySelector('[data-tech-root]'))return;
 if(d.activeElement?.matches?.('[data-tech-root] input, [data-tech-root] select'))return;
 const agora=Date.now(),falta=8000-(agora-_techProfitUlt);
 if(falta>0){if(!_techProfitTm)_techProfitTm=setTimeout(()=>{_techProfitTm=null;renderProfitTech();},falta);return}
 _techProfitUlt=agora;render();
}
d.addEventListener('diario:profit-cotacoes',renderProfitTech);
d.addEventListener('keydown',e=>{if(!['Enter',' '].includes(e.key)||!e.target.matches?.('[data-tech-point]'))return;e.preventDefault();e.target.click()});
d.addEventListener('keydown',e=>{if(!['Enter',' '].includes(e.key)||!e.target.matches?.('.mv16-gr-card[data-mv-abrir]'))return;e.preventDefault();e.target.click()});
/* v1640: Motor Vivo lê os candles já guardados no IndexedDB do Técnico (zero rede, zero Supabase). */
const MV_TTL_VELAS=30*86400000;
async function mvCandles(tk,mkt,tf){const r=await read('candles|'+String(mkt||'BR').toUpperCase()+'|'+String(tk||'').toUpperCase()+'|'+tf,MV_TTL_VELAS);return Array.isArray(r?.candles)?r.candles:null}
/* v1643: o Placar é o das carteiras Swing e Opções; conferir = passar as teses de Swing abertas pelos candles diários guardados. */
async function mvConferirPlacar(){
 const RT=w.DiarioResearchTeses;if(!RT?.placarCarteiras||!RT.conferirSwingComCandles)throw Error('As mesas ainda não carregaram');
 const abertas=RT.placarCarteiras({}).itens.filter(x=>x.carteira==='Swing'&&x.status==='aberta'&&String(x.tf||'1d')==='1d');
 const mapa=new Map();
 for(const x of abertas){const k=String(x.ticker).toUpperCase()+'|1d';if(mapa.has(k))continue;const cs=await mvCandles(x.ticker,x.market,'1d');if(cs&&cs.length)mapa.set(k,cs)}
 return RT.conferirSwingComCandles(mapa);
}
w.DiarioMotorVivo?.configurar?.({getCandles:mvCandles,conferirPlacar:mvConferirPlacar,render:()=>{if(current&&active())render()}});
d.addEventListener('click',ev=>{
 if(!current||!active()||!w.DiarioMotorVivo)return;
 w.DiarioMotorVivo.handleAction(ev,{
  render,
  getRows:()=>current&&states[current]?states[current].rows:[],
  getTf:()=>current&&states[current]?states[current].tf:'1d',
  abrirGrafico:tk=>{
   const s=states[current];if(!s)return;
   const row=s.rows.find(x=>String(x.ticker).toUpperCase()===String(tk).toUpperCase());
   if(row){
    s.chartTk=row.ticker;
    s.chartHidden=false;
    s.aia=false;
    if(w.DiarioMotorVivo?.getModo?.()==='central')w.DiarioMotorVivo.setModo('oportunidades');
    render();
    try{d.querySelector('.tech-tv-panel')?.scrollIntoView?.({behavior:'smooth',block:'start'});}catch{}
   }else if(current==='world'&&/^[A-Z][A-Z0-9.]{0,6}$/.test(String(tk||'').toUpperCase())){
    /* v1628: ação do S&P 500 (card SEPA 8/8) que o scanner não carregou: abre o gráfico mesmo assim. */
    const t=String(tk).toUpperCase();
    s.aiaFixo={ticker:t,market:'US'};s.chartTk=t;s.chartHidden=false;s.aia=false;
    if(w.DiarioMotorVivo?.getModo?.()==='central')w.DiarioMotorVivo.setModo('oportunidades');
    render();
    try{d.querySelector('.tech-tv-panel')?.scrollIntoView?.({behavior:'smooth',block:'start'});}catch{}
   }
  }
 });
});
d.addEventListener('change',ev=>{
 if(!current||!active()||!w.DiarioMotorVivo)return;
 w.DiarioMotorVivo.handleChange(ev,{render});
});
d.addEventListener('input',ev=>{
 if(!current||!active()||!w.DiarioMotorVivo||!ev.target?.matches?.('[data-mv-busca]'))return;
 w.DiarioMotorVivo.handleChange(ev,{render});
});
// v1628: busca do Trend Template no S&P 500 sem perder o cursor; e redesenha quando a varredura pública chega.
d.addEventListener('input',ev=>{
 if(!current||!active()||!w.DiarioMinerviniSP500||!ev.target?.matches?.('[data-mm-busca]'))return;
 const sel=ev.target.selectionStart;
 w.DiarioMinerviniSP500.handleChange(ev,{render});
 const f=d.querySelector('[data-mm-busca]');if(f){f.focus();try{f.setSelectionRange(sel,sel)}catch{}}
});
d.addEventListener('diario:minervini-sp500',()=>{
 if(d.hidden||current!=='world'||!active()||!d.querySelector('[data-tech-root]'))return;
 if(d.activeElement?.matches?.('[data-tech-root] input, [data-tech-root] select'))return;
 render();
});
d.addEventListener('visibilitychange',()=>{
 if(d.hidden)w.DiarioBinanceAnalises?.stop();
 else if(current==='world'&&active())w.DiarioBinanceAnalises?.start(['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']);
});
const getQuote=ticker=>w.DiarioFeedSaude?.get(ticker)||null;
/* v811: série diária compartilhada (ex.: BOVA11 como referencial do Ibovespa para fluxo × índice).
   Reaproveita o cache e a auditoria de candles; no máximo uma requisição por ativo por hora. */
const series=new Map();
function serie(ticker,market='br'){
 /* v1750: a auditoria compara o mercado em maiúsculas; com 'br' toda série era recusada (rotação dos setores no Research). */
 market=String(market||'BR').toUpperCase();
 const k=market+':'+ticker,hit=series.get(k);
 if(hit&&Date.now()-hit.at<3600000)return hit.p;
 const p=candles({ticker,market},'1d').then(r=>{
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  return {source:r.source,closes:(r.candles||[]).map(x=>Array.isArray(x)?{t:Number(x[0])<1e12?Number(x[0])*1000:Number(x[0]),c:x[4]}:x).map(x=>({d:fmt.format(new Date(Number(x.t??x.time))),c:Number(x.c??x.close)})).filter(x=>x.d&&Number.isFinite(x.c))};
 });
 series.set(k,{at:Date.now(),p});p.catch(()=>series.delete(k));return p;
}
// API de leitura para o Estúdio: usa a mesma validação e cache do Técnico.
async function historicoEstudio(ticker,market='BR',tf='1d',signal){
 ticker=String(ticker||'').trim().toUpperCase();market=String(market||'').toUpperCase();
 if(!/^[A-Z0-9.^=\-]{1,20}$/.test(ticker)||!['BR','US','CRYPTO'].includes(market)||!['1d','1h','15m'].includes(tf))throw Error('Ativo ou período inválido.');
 const r=await candles({ticker,market},tf,signal||AbortSignal.timeout(20000));
 return {ticker,market,tf,candles:r.candles,fetchedAt:r.fetchedAt};
}
/* v1502: ponte do Analista IA. Só lê o ativo da barra e liga/desliga o modo; não mexe no scanner. */
function ativoAnalista(){
 const m=current;if(!m||!states[m]?.aiaAtivo)return null;
 const a=states[m].aiaAtivo,vivo=cotacaoVivaTec(a.ticker,a.price);
 return {...a,precoVivo:vivo.px,fontePreco:vivo.src};
}
function analistaModo(on){
 const m=current;if(!m||!states[m])return false;
 const s=states[m];s.aia=!!on;if(on){w.DiarioMotorVivo?.setModo?.('classico');s.chartHidden=false;if(s.aiaAtivo)s.aiaFixo={ticker:s.aiaAtivo.ticker,market:s.aiaAtivo.market}}render();return true;
}
w.DiarioTecnico={abrirMesa,refazer:()=>{if(current&&active())render()},mesaDe,view,sidebarView,enter,leave,load,getQuote,serie,historicoEstudio,candles:(asset,tf,signal)=>candles(asset,tf,signal),ativoAnalista,analistaModo,analistaAtivo:()=>!!(current&&states[current]?.aia)};
})(window,document);
