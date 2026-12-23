/* Renderizador compartilhado dos 4 Gráficos Oficiais do Livermore (tela, chat e PDFs). */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DiarioLivermoreGraficos=api;
})(typeof self!=='undefined'?self:globalThis,function(root){
 'use strict';

 const CHARTS=Object.freeze([
  {id:'01',kind:'trend',title:'01 · Tendência, Médias e OBV',subtitle:'MM20, MM50, MM200 diário, referências semanais e fluxo OBV'},
  {id:'02',kind:'retracement',title:'02 · Retração de Fibonacci',subtitle:'Âncoras A/B/C nos pavios reais e zona de defesa 61,8%–78,6%'},
  {id:'03',kind:'projection',title:'03 · Projeção de Fibonacci',subtitle:'Perna A–B projetada simetricamente a partir de C (61,8%, 100%, 127,2% e 161,8%)'},
  {id:'04',kind:'structure',title:'04 · Topos, Fundos, Dow, Elliott e Polaridade',subtitle:'Sequência HH/HL/LH/LL, pivô de reversão, hipóteses e zona de polaridade'}
 ]);

 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ok=v=>typeof v==='number'&&Number.isFinite(v);
 const pos=v=>ok(v)&&v>0;
 const hasVolume=bars=>bars.some(b=>b.v>0);
 const fmt=(v,d=2)=>ok(v)?Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:Math.abs(v)<2&&d<4?4:d}):'N/D';

 function normalizeBars(raw){
  if(!Array.isArray(raw))return [];
  const out=[];
  for(const row of raw){
   const a=Array.isArray(row);
   let t=Number(a?row[0]:row?.t??row?.time??row?.timestamp);
   if(t<1e11)t*=1000;
   const o=Number(a?row[1]:row?.o??row?.open),h=Number(a?row[2]:row?.h??row?.high),
    l=Number(a?row[3]:row?.l??row?.low),c=Number(a?row[4]:row?.c??row?.close),
    v=Number((a?row[5]:row?.v??row?.volume)??0);
   if(![t,o,h,l,c,v].every(ok)||t<=0||o<=0||c<=0||l<=0||h<Math.max(o,c,l)||l>Math.min(o,c,h)||v<0)continue;
   out.push({t,o,h,l,c,v});
  }
  return out.sort((a,b)=>a.t-b.t);
 }

 function smaAt(bars,n,idx){
  if(idx+1<n)return null;
  let s=0;for(let j=idx-n+1;j<=idx;j++)s+=bars[j].c;
  return s/n;
 }

 function obvSeries(bars){
  let acc=0;const out=[0];
  for(let i=1;i<bars.length;i++){
   if(bars[i].c>bars[i-1].c)acc+=bars[i].v;
   else if(bars[i].c<bars[i-1].c)acc-=bars[i].v;
   out.push(acc);
  }
  return out;
 }

 function getEngine(){
  return root.DiarioTecnicoEngine||(typeof require==='function'?require('./tecnico-engine.js'):null);
 }

 function patchFractality(eng,candles,frac){
  if(!eng||!candles.length)return frac||{};
  const out={...(frac||{})};
  const patchFrame=(bars,minBars,fastCap)=>{
   if(!Array.isArray(bars)||bars.length<minBars)return null;
   const n=Math.min(fastCap,bars.length);
   const avg=eng.sma(bars,n);
   const close=bars.at(-1).c;
   const first=bars[0].c;
   let trend='lateral';
   if(ok(avg)){
    const diff=(close-avg)/Math.max(avg,0.01);
    if(diff>0.015)trend='alta';
    else if(diff<-0.015)trend='baixa';
   }else if(ok(first)&&first>0){
    const diff=(close-first)/first;
    trend=diff>0.02?'alta':diff<-0.02?'baixa':'lateral';
   }
   return {available:true,bars:bars.length,close,trend,medias:{}};
  };
  if(!out.semanal?.available){
   const w=eng.aggregateWeekly(candles);
   const p=patchFrame(w,4,10);
   if(p)out.semanal=p;
  }
  if(!out.mensal?.available){
   const m=eng.aggregateMonthly(candles);
   const p=patchFrame(m,3,6);
   if(p)out.mensal=p;
  }
  const frames=[out.mensal,out.semanal,out.diario].filter(f=>f?.available);
  if(frames.length>=2){
   const up=frames.filter(f=>f.trend==='alta').length;
   const down=frames.filter(f=>f.trend==='baixa').length;
   out.alignment=up===frames.length?'alinhado_alta':down===frames.length?'alinhado_baixa':'misto';
   out.alignedCount=Math.max(up,down);
   out.totalAvailable=frames.length;
   out.summary=out.alignment==='alinhado_alta'?'Mensal, semanal e diário alinhados em alta'
    :out.alignment==='alinhado_baixa'?'Mensal, semanal e diário alinhados em baixa'
    :`Fractalidade mista (Mensal: ${out.mensal?.trend||'indefinida'}, Semanal: ${out.semanal?.trend||'indefinida'}, Diário: ${out.diario?.trend||'indefinida'})`;
  }
  return out;
 }

 function buildFallbackSide(eng,candles,dir,tf){
  if(!eng||candles.length<20)return null;
  const last=candles.at(-1),p=last.c;
  const s20=eng.sma(candles,20),s50=eng.sma(candles,50),s200=eng.sma(candles,200);
  const atr14=eng.atr(candles,14),rsi14=eng.rsi(candles,14);
  const o=eng.obv(candles);
  const prior=o.slice(-Math.min(26,o.length),-1);
  const macroOBV=prior.length?(dir===1?o.at(-1)>Math.max(...prior):o.at(-1)<Math.min(...prior)):false;
  const obvSignal=macroOBV?'OBV ROMPIDO (MACRO)':'OBV NÃO CONFIRMADO';
  const sw=eng.swings(candles);
  const fib=eng.fibo(candles,dir,sw);
  const dow=eng.analyzeDow(candles,sw);
  const weekly=tf==='1d'?eng.aggregateWeekly(candles):[];
  const sma10w=weekly.length>=10?eng.sma(weekly,10):null;
  const sma40w=weekly.length>=40?eng.sma(weekly,40):null;
  const impulseCorrection=eng.analyzeImpulseCorrection(candles,sw,dir,atr14,fib);
  const fractal=tf==='1d'?patchFractality(eng,candles,eng.fractality(candles,{weekly})):{};
  const el=eng.elliott(sw,dir);
  const trendOk=dir===1?(ok(s20)&&p>s20&&(ok(s50)?p>s50:true)):(ok(s20)&&p<s20&&(ok(s50)?p<s50:true));
  const score=(trendOk?4:0)+(fib?.macroConfirmed?3:0)+(macroOBV?2:0)+(dow.primaryTrend===(dir===1?'alta':'baixa')?2:0);
  return {
   valid:true,dir,price:p,score,barCount:candles.length,closedValidated:true,
   metrics:{sma20:s20,sma50:s50,sma200:s200,sma10w,sma40w,obv:o.at(-1),obvConfirmed:macroOBV,obvSignal,rsi14,atr14},
   fib,structure:{dow,impulseCorrection,resumption:impulseCorrection.resumption,fractality:fractal},
   elliott:el
  };
 }

 // v1113: objeto de análise único — mesmo snapshot (ativo/período/último candle) = mesmo resultado para
 // gráficos, leituras, síntese, PDF, Research, Áurea e Terminal. Cache pequeno em memória, sem timers.
 const CACHE=new Map();
 const assinatura=c=>c.map(b=>[b.t,b.o,b.h,b.l,b.c,b.v].join(',')).join('|');
 function examineBoth(candles,tf='1d'){
  const k=tf+'|'+assinatura(candles);
  if(k&&CACHE.has(k))return CACHE.get(k);
  const r=examineBothRaw(candles,tf);
  if(k){CACHE.set(k,r);if(CACHE.size>24)CACHE.delete(CACHE.keys().next().value)}
  return r;
 }
 function examineBothRaw(candles,tf){
  const eng=getEngine();
  if(!eng||candles.length<20)return null;
  const res=tf==='1d'&&candles.length>=210?eng.examine(candles,{tf,daily:candles}):null;
  const buy=res?.buy?.valid?{...res.buy,structure:{...res.buy.structure,fractality:patchFractality(eng,candles,res.buy.structure?.fractality)}}:buildFallbackSide(eng,candles,1,tf);
  const sell=res?.sell?.valid?{...res.sell,structure:{...res.sell.structure,fractality:patchFractality(eng,candles,res.sell.structure?.fractality)}}:buildFallbackSide(eng,candles,-1,tf);
  if(!buy&&!sell)return null;
  return {buy,sell};
 }

 function ensureAnalysis(candles,analysis,dirHint,tf='1d'){
  if(analysis?.valid&&analysis?.structure&&analysis?.fib)return analysis;
  const both=examineBoth(candles,tf);
  if(both){
   if(dirHint===-1&&both.sell?.valid)return both.sell;
   if(dirHint===1&&both.buy?.valid)return both.buy;
   const b=both.buy,s=both.sell;
   if(b?.valid&&!s?.valid)return b;
   if(s?.valid&&!b?.valid)return s;
   if(b?.valid&&s?.valid){
    const bFib=b.fib?.retracement?1:0,sFib=s.fib?.retracement?1:0;
    const dowTrend=b.structure?.dow?.primaryTrend||s.structure?.dow?.primaryTrend;
    if(dowTrend==='baixa'&&sFib)return s;
    if(dowTrend==='alta'&&bFib)return b;
    if(bFib!==sFib)return bFib>sFib?b:s;
    return (b.score??-1)>=(s.score??-1)?b:s;
   }
  }
  return analysis||{};
 }

 function detectPolarity(candles,dow){
  if(!candles.length||!dow)return null;
  const close=candles.at(-1).c;
  const candidates=[];
  if(pos(dow.lastHigh?.p)&&close>dow.lastHigh.p)candidates.push({price:dow.lastHigh.p,kind:'Antiga resistência atuando como potencial suporte',side:'suporte'});
  if(pos(dow.lastLow?.p)&&close<dow.lastLow.p)candidates.push({price:dow.lastLow.p,kind:'Antigo suporte atuando como potencial resistência',side:'resistencia'});
  const seq=Array.isArray(dow.sequence)?dow.sequence:[];
  for(let i=seq.length-2;i>=0;i--){
   const pt=seq[i];
   if(!pos(pt?.p))continue;
   const dist=Math.abs(close-pt.p)/Math.max(close,0.01);
   if(dist<=0.12){
    if(pt.d===1&&close>pt.p)candidates.push({price:pt.p,kind:'Resistência rompida em teste de polaridade (potencial suporte)',side:'suporte'});
    if(pt.d===-1&&close<pt.p)candidates.push({price:pt.p,kind:'Suporte rompido em teste de polaridade (potencial resistência)',side:'resistencia'});
   }
  }
  candidates.sort((a,b)=>Math.abs(a.price-close)-Math.abs(b.price-close));
  return candidates[0]||null;
 }

 function buildConfluenceMap(analysis,candles){
  const price=pos(analysis?.price)?analysis.price:candles.at(-1)?.c;
  if(!pos(price))return [];
  const met=analysis?.metrics||{},fib=analysis?.fib||{},dow=analysis?.structure?.dow||{};
  const items=[];
  const push=(label,val,group)=>{if(pos(val))items.push({label,price:val,group})};
  push('MM20',met.sma20,'media');
  push('MM50',met.sma50,'media');
  push('MM200',met.sma200,'media');
  push('MM10 semanal',met.sma10w,'media');
  push('MM40 semanal',met.sma40w,'media');
  for(const l of fib.retracement?.levels||[])push('Retração '+l.label,l.price,'retracao');
  for(const l of fib.projection?.levels||[])push('Projeção '+l.label,l.price,'projecao');
  if(pos(dow.lastHigh?.p))push('Topo '+dow.lastHigh.tag,dow.lastHigh.p,'dow');
  if(pos(dow.lastLow?.p))push('Fundo '+dow.lastLow.tag,dow.lastLow.p,'dow');
  if(pos(dow.reversalPivot?.price))push('Pivô de reversão',dow.reversalPivot.price,'dow');
  const pol=detectPolarity(candles,dow);
  if(pol)push('Polaridade ('+pol.side+')',pol.price,'polaridade');
  if(!items.length)return [];
  items.sort((a,b)=>a.price-b.price);
  const tol=Math.max((met.atr14||0)*0.45,price*0.012);
  const clusters=[];
  for(const item of items){
   const last=clusters.at(-1);
   if(last&&Math.abs(item.price-last.center)<=tol){
    last.factors.push(item);
    last.min=Math.min(last.min,item.price);
    last.max=Math.max(last.max,item.price);
    last.center=(last.min+last.max)/2;
   }else{
    clusters.push({min:item.price,max:item.price,center:item.price,factors:[item]});
   }
  }
  return clusters
   .filter(c=>new Set(c.factors.map(f=>f.group)).size>=2||c.factors.length>=2)
   .map(c=>({
    faixa:[Number(c.min.toFixed(2)),Number(c.max.toFixed(2))],
    centro:Number(c.center.toFixed(2)),
    distanciaPct:Number(((c.center-price)/price*100).toFixed(2)),
    posicao:c.center>price?'acima':'abaixo',
    peso:c.factors.length,
    fatores:[...new Set(c.factors.map(f=>f.label))].slice(0,5)
   }))
   .sort((a,b)=>Math.abs(a.distanciaPct)-Math.abs(b.distanciaPct))
   .slice(0,5);
 }

 function pickBoundary(close,candidates,side,candles){
  const eps=Math.max(close*0.002,0.01);
  const filtered=candidates.filter(v=>pos(v)&&(side==='above'?v>close+eps:v<close-eps));
  if(filtered.length){
   filtered.sort((a,b)=>Math.abs(a-close)-Math.abs(b-close));
   return filtered[0];
  }
  const recent=candles.slice(-20);
  if(recent.length){
   const ext=side==='above'?Math.max(...recent.map(b=>b.h)):Math.min(...recent.map(b=>b.l));
   if(pos(ext)&&Math.abs(ext-close)>eps)return ext;
  }
  return close;
 }

 function detectUnadjustedJump(candles){
  if(!Array.isArray(candles)||candles.length<25)return null;
  const recent=candles.slice(-120);
  for(let i=1;i<recent.length;i++){
   const prev=recent[i-1],cur=recent[i];
   if(!pos(prev?.c)||!pos(cur?.c))continue;
   const chg=Math.abs(cur.c/prev.c-1);
   if(chg>0.25){
    const avgV=recent.slice(Math.max(0,i-10),i).reduce((a,b)=>a+(b.v||0),0)/Math.max(1,Math.min(10,i));
    if(!avgV||cur.v<avgV*2.5){
     return {date:new Date(cur.t).toLocaleDateString('pt-BR'),pct:Number(((cur.c/prev.c-1)*100).toFixed(1))};
    }
   }
  }
  return null;
 }

 function calcRvol(candles){
  if(!Array.isArray(candles)||candles.length<21)return null;
  // v1531: em barras diárias, o RVOL usa a última barra FECHADA (a do dia em curso é parcial e não é comparável).
  // Sem o motor central, ou em barras intradiárias, mantém a conta anterior.
  const IC=root.DiarioIndicadoresCentrais;
  if(IC&&candles.length>=22){
   try{
    const u=candles.at(-1),p=candles.at(-2),dt=(u.t<1e11?u.t*1000:u.t)-(p.t<1e11?p.t*1000:p.t);
    if(dt>=20*3600e3){
     const v=IC.velas(candles.map(b=>[b.t,b.o,b.h,b.l,b.c,b.v]),{timeframe:'1d'});
     if(v.parcial){const r=IC.rvol(v,{});if(r&&ok(r.valor))return Number(r.valor.toFixed(2));}
    }
   }catch(_){}
  }
  const lastV=candles.at(-1)?.v;
  const prev20=candles.slice(-21,-1).map(b=>b.v).filter(v=>ok(v)&&v>0);
  if(!ok(lastV)||!prev20.length)return null;
  const avg=prev20.reduce((a,b)=>a+b,0)/prev20.length;
  return avg>0?Number((lastV/avg).toFixed(2)):null;
 }

 function weeklySlopeLabel(candles){
  const eng=getEngine();
  if(!eng||candles.length<65)return '';
  const w=eng.aggregateWeekly(candles);
  if(w.length<13)return '';
  const cur=eng.sma(w,10,w.length-1),prev=eng.sma(w,10,w.length-4);
  if(!pos(cur)||!pos(prev))return '';
  const diff=(cur-prev)/prev;
  return diff>0.006?' (subindo)':diff<-0.006?' (caindo)':' (lateral)';
 }

 function buildOperationalSynthesis(ticker,analysisInput,rawCandles,tf='1d'){
  const candles=normalizeBars(rawCandles);
  const both=examineBoth(candles,tf);
  const x=ensureAnalysis(candles,analysisInput,undefined,tf);
  const buySide=both?.buy?.valid?both.buy:x;
  const sellSide=both?.sell?.valid?both.sell:x;
  const met=x.metrics||{},fib=x.fib||{},dow=x.structure?.dow||{},ic=x.structure?.impulseCorrection||{},frac=x.structure?.fractality||{};
  const close=pos(x.price)?x.price:candles.at(-1)?.c;
  const pol=detectPolarity(candles,dow);
  const confluencias=buildConfluenceMap(x,candles);
  const seqPrices=(dow.sequence||[]).map(pt=>pt.p);
  const abovePool=[dow.lastHigh?.p,dow.reversalPivot?.price,...seqPrices,met.sma20,met.sma50,met.sma200];
  const belowPool=[dow.lastLow?.p,dow.reversalPivot?.price,...seqPrices,met.sma20,met.sma50,met.sma200];
  const resTrigger=pickBoundary(close,abovePool,'above',candles);
  const supTrigger=pickBoundary(close,belowPool,'below',candles);
  const projAlta=buySide?.fib?.projection?.ready?buySide.fib.projection:null;
  const projBaixa=sellSide?.fib?.projection?.ready?sellSide.fib.projection:null;
  // v1111: alvo = próximo objetivo ainda NÃO alcançado, na direção do cenário; projeção concluída não vira alvo.
  const pend=(proj,dir)=>proj&&proj.operationalActive!==false?proj.levels.filter(l=>!l.hit&&pos(l.price)&&dir*(l.price-close)>0).sort((p,q)=>dir*(p.price-q.price)).map(l=>l.price):[];
  const pa=pend(projAlta,1),pb=pend(projBaixa,-1);
  const lvOf=(proj,r)=>(proj===projAlta?pa:pb).includes(proj?.levels?.find(l=>l.ratio===r)?.price)?proj.levels.find(l=>l.ratio===r).price:null;
  const buyTarget=pa[0]??(projAlta&&projAlta.operationalActive===false?null:(pos(buySide?.plan?.target2a)&&buySide.plan.target2a>close?buySide.plan.target2a:null));
  const buyTarget2=pa[1]??null;
  const sellTarget=pb[0]??(projBaixa&&projBaixa.operationalActive===false?null:(pos(sellSide?.plan?.target2a)&&sellSide.plan.target2a<close?sellSide.plan.target2a:null));
  const sellTarget2=pb[1]??null;
  const buyProjTag=projAlta&&projAlta.operationalActive===false?'Estrutura anterior concluída':projAlta?(projAlta.confirmed?'Projeção confirmada (pivô rompido)':'Projeção potencial (pivô em formação)'):'Projeção condicional';
  const sellProjTag=projBaixa&&projBaixa.operationalActive===false?'Estrutura anterior concluída':projBaixa?(projBaixa.confirmed?'Projeção confirmada (pivô rompido)':'Projeção potencial (pivô em formação)'):'Projeção condicional';
  const buyInvalid=pos(buySide?.fib?.retracement?.defenseZone?.[0])&&buySide.fib.retracement.defenseZone[0]<close
   ?buySide.fib.retracement.defenseZone[0]
   :supTrigger;
  const sellInvalid=pos(sellSide?.fib?.retracement?.defenseZone?.[1])&&sellSide.fib.retracement.defenseZone[1]>close
   ?sellSide.fib.retracement.defenseZone[1]
   :resTrigger;
  const obvBuy=!!buySide?.metrics?.obvConfirmed,obvSell=!!sellSide?.metrics?.obvConfirmed;
  const obvResumo=!hasVolume(candles)?'OBV indisponível neste histórico'
   :obvBuy&&!obvSell?'OBV apoia a pressão compradora (sem equivaler isoladamente a prova de fluxo institucional)'
   :obvSell&&!obvBuy?'OBV antecipa/confirma pressão vendedora (sem equivaler isoladamente a prova de fluxo institucional)'
   :'OBV neutro ou divergente nos dois sentidos, exigindo confirmação do preço por fechamento';
  const rvol=pos(met.rvol)?met.rvol:calcRvol(candles);
  const rvolTxt=pos(rvol)?(rvol>=1.3?`volume relativo forte (${fmt(rvol,2)}x a média, valida rompimentos)`:rvol<0.85?`volume relativo fraco (${fmt(rvol,2)}x a média, eleva risco de falso rompimento)`:`volume relativo na média (${fmt(rvol,2)}x)`):'';
  const splitAlert=detectUnadjustedJump(candles);
  const revPiv=pos(dow.reversalPivot?.price)?dow.reversalPivot.price:null;
  const compraSoRepique=dow.primaryTrend==='baixa'&&revPiv&&revPiv>resTrigger*1.005;
  const vendaSoCorrecao=dow.primaryTrend==='alta'&&revPiv&&revPiv<supTrigger*0.995;

  const cenarios={
   comprador:{
    titulo:'Cenário Comprador',
    gatilho:compraSoRepique
     ?'Repique técnico de curto prazo com fechamento acima de '+fmt(resTrigger)+' (polaridade) e RVOL ≥ 1,3x; reversão estrutural da tendência de baixa só com fechamento acima do pivô em '+fmt(revPiv)
     :'Fechamento acima de '+fmt(resTrigger)+' com volume acima da média (RVOL ≥ 1,3x), ou defesa em pullback sobre suporte/polaridade com retomada',
    alvo:buyTarget?buyProjTag+' em '+fmt(buyTarget)+(buyTarget2?' e '+fmt(buyTarget2):''):(compraSoRepique?'Teste da resistência estrutural / pivô em '+fmt(revPiv)+' (sem projeção altista ativa)':'Próxima resistência estrutural relevante'),
    invalidacao:buyInvalid?'Perda por fechamento abaixo de '+fmt(buyInvalid):'Perda do último fundo confirmado'
   },
   neutro:{
    titulo:'Cenário Neutro (Faixa / Lateralização)',
    gatilho:'Oscilação contida entre suporte em '+fmt(supTrigger)+' e resistência em '+fmt(resTrigger),
    alvo:'Operações táticas nos extremos da faixa apenas com rejeição confirmada, ou espera pelo rompimento fechado',
    invalidacao:'Fechamento consistente fora dos extremos da faixa com expansão de volume'
   },
   vendedor:{
    titulo:'Cenário Vendedor',
    gatilho:vendaSoCorrecao
     ?'Correção de curto prazo com fechamento abaixo de '+fmt(supTrigger)+' e RVOL ≥ 1,3x; reversão estrutural da tendência de alta só com fechamento abaixo do pivô em '+fmt(revPiv)
     :'Fechamento abaixo de '+fmt(supTrigger)+' com expansão de volume (RVOL ≥ 1,3x), ou rejeição em pullback na resistência/polaridade rompida',
    alvo:sellTarget?sellProjTag+' em '+fmt(sellTarget)+(sellTarget2?' e '+fmt(sellTarget2):''):(vendaSoCorrecao?'Teste do suporte estrutural / pivô em '+fmt(revPiv)+' (sem projeção baixista ativa)':'Próximo suporte estrutural relevante'),
    invalidacao:sellInvalid?'Recuperação por fechamento acima de '+fmt(sellInvalid):'Superação do último topo confirmado'
   }
  };

  const trendLabel=dow.primaryTrend||'indefinida';
  const fracText=frac.summary||'fractalidade em avaliação';
  const phaseText=ic.phase==='retomada'?'retomada confirmada por fechamento':ic.phase==='impulso'?'movimento de impulso':ic.phase==='correcao'?'movimento corretivo':'estrutura em definição';
  const topConf=confluencias[0];
  const fechamento=(splitAlert?`Atenção: variação abrupta de ${fmt(splitAlert.pct,1)}% em ${splitAlert.date} sem volume proporcional (possível evento corporativo/desdobramento não ajustado — conferir gráfico antes de usar Fibonacci). `:'')+
   `Em ${ticker||'Ativo'} (${String(tf||'1d').toUpperCase()}), o último fechamento em ${fmt(close)} mantém tendência primária ${trendLabel}, ${phaseText} e ${fracText.toLowerCase()}. `+
   `Nas médias (MM20 em ${fmt(met.sma20)}, MM50 em ${fmt(met.sma50)}, MM200 em ${fmt(met.sma200)}), ${obvResumo.toLowerCase()}, com IFR14 em ${fmt(met.rsi14,1)}${rvolTxt?' e '+rvolTxt:''}. `+
   (topConf?`A confluência mais próxima concentra ${topConf.fatores.join(', ')} na faixa de ${fmt(topConf.faixa[0])} a ${fmt(topConf.faixa[1])}. `:'')+
   (pol?`${pol.kind} em ${fmt(pol.price)}. `:'')+
   (compraSoRepique
    ?`Pelo lado comprador, fechamento acima de ${fmt(resTrigger)} caracteriza apenas repique técnico rumo à resistência/pivô em ${fmt(revPiv)} (reversão estrutural exige fechamento acima de ${fmt(revPiv)}; invalidação abaixo de ${fmt(buyInvalid||supTrigger)}). `
    :`Pelo lado comprador, fechamento acima de ${fmt(resTrigger)} libera projeção para ${buyTarget?fmt(buyTarget):'o topo seguinte'} (invalidação abaixo de ${fmt(buyInvalid||supTrigger)}). `)+
   (vendaSoCorrecao
    ?`Pelo lado vendedor, perda fechada de ${fmt(supTrigger)} caracteriza correção tática rumo ao pivô em ${fmt(revPiv)} (reversão estrutural exige perda de ${fmt(revPiv)}; invalidação acima de ${fmt(sellInvalid||resTrigger)}).`
    :`Pelo lado vendedor, perda fechada de ${fmt(supTrigger)} abre cenário baixista rumo a ${sellTarget?fmt(sellTarget):'o suporte seguinte'} (invalidação acima de ${fmt(sellInvalid||resTrigger)}).`);

  return {ticker:ticker||'',tf,price:close,confluencias,cenarios,fechamento,polaridade:pol,fractality:frac,projAlta,projBaixa,obvResumo,rvol,splitAlert};
 }

 function chartReading(kind,ticker,x,candles,tf='1d'){
  const met=x.metrics||{},fib=x.fib||{},dow=x.structure?.dow||{},ic=x.structure?.impulseCorrection||{},frac=x.structure?.fractality||{};
  const both=examineBoth(candles,tf);
  const close=pos(x.price)?x.price:candles.at(-1)?.c;
  if(kind==='trend'){
   const pos20=pos(met.sma20)?(close>=met.sma20?'acima':'abaixo')+' da MM20 ('+fmt(met.sma20)+')':'sem MM20';
   const pos200=pos(met.sma200)?(close>=met.sma200?'acima':'abaixo')+' da MM200 ('+fmt(met.sma200)+')':'sem MM200';
   const wSlope=tf==='1d'?weeklySlopeLabel(candles):'';
   const sem=pos(met.sma10w)?` No semanal, MM10 em ${fmt(met.sma10w)}${wSlope}`+(pos(met.sma40w)?` e MM40 em ${fmt(met.sma40w)}.`:'.'):'';
   const rvol=pos(met.rvol)?met.rvol:calcRvol(candles);
   const rvolPart=pos(rvol)?` O volume relativo está em ${fmt(rvol,2)}x a média de 20 barras.`:'';
   const obvBuy=!!both?.buy?.metrics?.obvConfirmed,obvSell=!!both?.sell?.metrics?.obvConfirmed;
   const volumeAvailable=hasVolume(candles);
   const obvTxt=!volumeAvailable?'não há dados de volume para avaliar o OBV'
    :obvSell&&!obvBuy?'o OBV pressiona para baixo e pode antecipar perda de suporte, sem provar isoladamente fluxo institucional'
    :obvBuy&&!obvSell?'o OBV acompanha a pressão compradora, sem provar isoladamente fluxo institucional'
    :'o OBV segue sem rompimento decisivo e pede confirmação do preço';
   const leituraMM20=pos(met.sma20)&&pos(close)
    ?close<met.sma20
     ?' A MM20 está acima do preço e funciona como referência de recuperação. Rejeição nessa região mantém a pressão vendedora. Fechamento acima da média abre espaço para reavaliar essa leitura.'
     :' A MM20 está abaixo ou junto ao preço. Sustentação acima dela favorece a recuperação. Perda por fechamento enfraquece essa leitura.'
    :'';
   return `${ticker} registra ${fmt(close)} na última barra da série, ${pos20} e ${pos200}, com MM50 em ${fmt(met.sma50)} e IFR14 em ${fmt(met.rsi14,1)}.${sem}${rvolPart} `+
    `Na leitura combinada de tendência e volume, ${frac.summary?.toLowerCase()||'o alinhamento segue em avaliação'} e ${obvTxt}.${leituraMM20}`;
  }
  if(kind==='retracement'){
   const r=fib.retracement;
   const jump=detectUnadjustedJump(candles);
   const jumpWarn=jump?` Alerta de série: salto de ${fmt(jump.pct,1)}% em ${jump.date} sem volume proporcional — confirmar se houve desdobramento/evento corporativo não ajustado antes de operar os níveis.`:'';
   const vencida=pernaVencida(candles,r);
   if(vencida)return `Retração de ${ticker} sem níveis válidos agora: ${vencida}. Os níveis voltam quando o novo extremo for confirmado.${jumpWarn}`;
   if(!r)return `Ainda não há perna macro confirmada nos pavios fechados de ${ticker} para ancorar retração de Fibonacci sem distorção. Sem amplitude dominante validada, evita-se forçar níveis artificiais; o próximo passo é aguardar pivôs A e B confirmados para mapear defesa e polaridade nos dois sentidos.${jumpWarn}`;
   const def=r.defenseZone||[];
   const lv=r.levels.map(l=>l.label+' ('+fmt(l.price)+')').join(', ');
   const baixa=r.direction==='baixa';
   const faixaDef=baixa
    ?` A zona de retração entre 61,8% e 78,6% concentra-se de ${fmt(def[0])} a ${fmt(def[1])}`+(r.inDefenseZone?', região de resistência onde o preço testa rejeição agora.':', atuando como região de resistência e potencial rejeição vendedora (último filtro antes da reversão estrutural).')+
     ` Rejeição vendedora nessa faixa favorece a continuidade da tendência de baixa; superação dessa zona por fechamento acima de ${fmt(def[1])} invalida a defesa vendedora e abre migração compradora até a origem A (${fmt(r.anchors.A.price)}).`
    :` A zona de defesa entre 61,8% e 78,6% concentra-se de ${fmt(def[0])} a ${fmt(def[1])}`+(r.inDefenseZone?', região de suporte onde o preço testa equilíbrio agora.':', funcionando como último filtro de suporte antes da reversão estrutural.')+
     ` Se houver defesa compradora nessa faixa, abre-se oportunidade condicional a favor da perna de alta; perda dessa zona por fechamento abaixo de ${fmt(def[0])} abre migração vendedora até a origem A (${fmt(r.anchors.A.price)}).`;
   return `A perna dominante de ${r.direction} foi ancorada nos pavios reais de A (${fmt(r.anchors.A.price)}) a B (${fmt(r.anchors.B.price)}), demarcando retrações em ${lv}`+(r.anchors.C?` e ponto C em ${fmt(r.anchors.C.price)} (${fmt(r.depthPct,1)}% de correção).`:'.')+faixaDef+jumpWarn;
  }
  if(kind==='projection'){
   const p=fib.projection;
   const opp=x.dir===1?both?.sell?.fib?.projection:both?.buy?.fib?.projection;
   if(p?.status==='invalidada')return `A estrutura anterior de ${ticker} foi invalidada porque a correção ultrapassou a origem A do impulso. Sem pivô válido de continuidade, não se projetam alvos artificiais; aguardar a formação de uma nova onda impulsiva e de um ponto C que respeite a origem.`;
   if(!p||!p.ready)return `Ainda não há ponto C válido nos pavios fechados de ${ticker} para projetar a perna A–B. Sem pivô de correção concluído respeitando a origem A, não se antecipam alvos artificiais; aguardar validação de C em candles fechados para liberar projeções compradoras e vendedoras.`;
   const lv=p.levels.map(l=>l.label+' em '+fmt(l.price)+(l.hit?' (alcançado)':'')).join(' · ');
   // v1111: ciclo de vida — objetivos alcançados não são reapresentados como oportunidade atual.
   const pct=r=>(r*100).toFixed(1).replace('.0','').replace('.',',')+'%';
   const ating=(p.targetsHit||[]).filter(r=>r<=1.618).map(pct),pend=(p.targetsPending||[]).filter(r=>r<=1.618).map(pct);
   if(p.status==='concluida'||p.status==='projecao_invalidada'){
    const base=`A estrutura ${p.scale||'operacional'} de ${p.direction} de ${ticker} (A ${fmt(p.anchors.A.price)} → B ${fmt(p.anchors.B.price)} → C ${fmt(p.anchors.C.price)}) `;
    return p.status==='concluida'
     ?base+`já alcançou os objetivos ${ating.join(', ')}; a projeção está CONCLUÍDA e não é tratada como oportunidade vigente. Os níveis passam a servir apenas como referência de polaridade (${lv}). O próximo passo é acompanhar a formação de uma nova estrutura — um novo impulso com correção confirmada em candles fechados — sem antecipar pivôs.`
     :base+`teve a projeção INVALIDADA: o preço fechou ${p.direction==='baixa'?'acima':'abaixo'} de C (${fmt(p.anchors.C.price)}). A estrutura original só é invalidada se perder A (${fmt(p.anchors.A.price)})`+(p.invalidation?.lostA?', o que já ocorreu.':'; até lá, a leitura passa a ser de correção mais profunda.');
   }
   const statusTxt=p.status==='parcialmente_realizada'
    ?`Projeção PARCIALMENTE REALIZADA: rompimento de B (${fmt(p.anchors.B.price)}) confirmado e objetivos ${ating.join(', ')} já alcançados; pendentes ${pend.join(', ')||'nenhum'}`
    :p.confirmed
    ?`Projeção CONFIRMADA pelo rompimento fechado do pivô B (${fmt(p.anchors.B.price)})`
    :`Projeção POTENCIAL (pivô em formação — aguarda rompimento fechado de B em ${fmt(p.anchors.B.price)})`;
   const opp100=opp?.levels?.find(l=>l.ratio===1)?.price,opp127=opp?.levels?.find(l=>l.ratio===1.272)?.price;
   const oppTxt=opp?.ready&&pos(opp100)?` Pelo lado oposto (${opp.direction}, ${opp.confirmed?'confirmada':'potencial'}), a partir de ${fmt(opp.anchors.C.price)} projeta 100% em ${fmt(opp100)}`+(pos(opp127)?` e 127,2% em ${fmt(opp127)}.`:'.'):'';
   return `${statusTxt}: a perna A–B (${fmt(p.legAmplitude)}) projetada a partir de C (${fmt(p.anchors.C.price)}) aponta alvos em ${lv}.${oppTxt} `+
    `Separada da retração, essa escala delimita o primeiro objetivo parcial (61,8%), a expansão simétrica (100%–127,2%) e a zona de exaustão (161,8%). `+
    `A projeção operacional perde validade com fechamento além de C (${fmt(p.anchors.C.price)}); a estrutura original só é invalidada se perder a origem A (${fmt(p.anchors.A.price)}), o que reabre o cenário na direção contrária.`;
  }
  const seq=(dow.sequence||[]).map(s=>`${s.tag} (${fmt(s.p)})`).join(' → ');
  const el=x.elliott||{};
  const pol=detectPolarity(candles,dow);
  const hipotese=String(el.hipotesePrincipal||el.label||'indefinida').toLowerCase();
  const leituraElliott=hipotese.startsWith('indefinida')
   ?'Elliott: contagem ainda indefinida. '
   :`Elliott: ${hipotese}. Alternativa: ${String(el.hipoteseAlternativa||'aguardar definição').toLowerCase()}. `;
  return `A estrutura de Dow em ${ticker} registra sequência ${seq||'em formação'}, com tendência primária ${dow.primaryTrend||'indefinida'} e secundária ${dow.secondaryTrend||'indefinida'}. `+
   leituraElliott+
   (pol?`Há referência de polaridade em ${fmt(pol.price)} (${pol.kind.toLowerCase()}), ponto-chave para avaliar pullback antes de qualquer entrada. `:'')+
   (!Number.isFinite(dow.reversalPivot?.price)?'Ainda não há pivô de reversão definido.':`O pivô de reversão está em ${fmt(dow.reversalPivot.price)}: ${dow.brokenByClose?'o fechamento já violou essa marca e abre espaço para a ponta oposta após pullback':'mantê-lo preserva a tendência vigente, enquanto fechamento além dele ativa o cenário contrário'}.`);
 }

 /* v1135 — validação matemática e visual antes de desenhar Fibonacci: A/B/C precisam cair em candles reais,
  * nos pavios corretos, em ordem cronológica e na direção da estrutura; os níveis precisam bater com as fórmulas
  * B−(B−A)·r (retração) e C+(B−A)·r (projeção). Se algo não confere, o gráfico não desenha e avisa. */
 function validarAncoras(candles,obj,tipo){
  const m=[];if(!obj?.anchors)return {ok:false,motivos:['sem âncoras']};
  const {A,B,C}=obj.anchors,alta=obj.direction==='alta',tol=v=>Math.max(1e-6,Math.abs(v)*1e-4);
  const pav=(anc,lado)=>{const c=candles[anc?.index];if(!c)return 'fora do histórico';const w=lado==='low'?c.l:c.h;return Math.abs(w-anc.price)<=tol(w)?null:'preço '+fmt(anc.price)+' ≠ pavio '+fmt(w)};
  for(const [nome,anc,lado] of [['A',A,alta?'low':'high'],['B',B,alta?'high':'low'],['C',C,alta?'low':'high']]){if(!anc){if(nome!=='C')m.push(nome+' ausente');continue}const e=pav(anc,lado);if(e)m.push(nome+': '+e)}
  if(A&&B&&!(A.index<B.index))m.push('A depois de B');if(B&&C&&!(B.index<C.index))m.push('C antes de B');
  if(A&&B&&(alta?B.price<=A.price:B.price>=A.price))m.push('direção A→B incoerente');
  if(A&&B){const len=Math.abs(B.price-A.price),d=alta?1:-1;
   for(const l of obj.levels||[]){const esp=tipo==='retracement'?B.price-d*len*l.ratio:(C?C.price+d*len*l.ratio:null);if(esp!=null&&Math.abs(Math.max(.01,esp)-l.price)>tol(esp)*10)m.push('nível '+l.label+' fora da fórmula')}}
  return {ok:!m.length,motivos:m};
 }
 /* v1699: se o preço já passou de B, a retração mede um pedaço que não é mais a perna inteira. Devolve a frase ou null. */
 function pernaVencida(candles,r){
  const B=r?.anchors?.B;if(!B)return null;const alta=r.direction==='alta',tol=Math.max(1e-6,Math.abs(B.price)*1e-4);
  for(let i=B.index+1;i<candles.length;i++){const v=alta?candles[i].h:candles[i].l;if(alta?v>B.price+tol:v<B.price-tol)return 'o preço já passou de B ('+fmt(B.price)+') e a perna continuou até '+fmt(v)}
  return null;
 }
 function renderChart(opts){
  const kind=opts.kind||'trend';
  const metaDef=CHARTS.find(c=>c.kind===kind||c.id===kind)||CHARTS[0];
  const ticker=String(opts.ticker||'ATIVO').toUpperCase();
  const tf=String(opts.tf||'1d').toUpperCase();
  const theme=opts.theme==='dark'?'dark':'light';
  const candles=normalizeBars(opts.candles);
  const x=ensureAnalysis(candles,opts.analysis,opts.dir,opts.tf);
  const reading=chartReading(metaDef.kind,ticker,x,candles,opts.tf);
  const doc=opts.document||(typeof document!=='undefined'?document:null);
  if(!doc||candles.length<20)return {id:metaDef.id,kind:metaDef.kind,title:metaDef.title,subtitle:metaDef.subtitle,png:null,width:1600,height:1000,reading};
  const canvas=doc.createElement('canvas');
  canvas.width=1600;canvas.height=1000;
  const ctx=canvas.getContext('2d');
  if(!ctx)return {id:metaDef.id,kind:metaDef.kind,title:metaDef.title,subtitle:metaDef.subtitle,png:null,width:1600,height:1000,reading};

  let viewLen=90;
  if(metaDef.kind==='retracement'||metaDef.kind==='projection'){
   const ancA=metaDef.kind==='retracement'?x.fib?.retracement?.anchors?.A:x.fib?.projection?.anchors?.A;
   if(ancA&&Number.isInteger(ancA.index)){
    const needed=candles.length-ancA.index+5;
    if(needed>90&&needed<=150)viewLen=needed;
   }
  }
  const view=candles.slice(-viewLen),offset=candles.length-view.length;
  const W=canvas.width,H=canvas.height,L=82,R=236,T=86,B=74;
  const right=W-R,isTrend=metaDef.kind==='trend';
  const volTop=isTrend?685:0,chartBottom=isTrend?650:H-B,plotW=right-L;
  const pal=theme==='dark'
   ?{bg:'#0D1117',fg:'#F1F5F9',muted:'#94A3B8',grid:'#1E293B',axis:'#475569',rise:'#10B981',fall:'#EF4444',gold:'#F59E0B',badgeBg:'#1E293B',badgeTx:'#FFFFFF'}
   :{bg:'#FFFFFF',fg:'#111827',muted:'#64748B',grid:'#E5E7EB',axis:'#94A3B8',rise:'#089981',fall:'#F23645',gold:'#B45309',badgeBg:'#1E293B',badgeTx:'#FFFFFF'};

  const candlesX=i=>L+(i+0.5)*plotW/view.length;
  const mapY=(v,a,b,min,max)=>b-(v-min)/(max-min)*(b-a);
  const text=(v,x0,y0,sz=17,col=pal.fg,align='left',bold=false)=>{
   ctx.fillStyle=col;ctx.textAlign=align;ctx.font=(bold?'bold ':'')+sz+'px Arial, sans-serif';ctx.fillText(String(v),x0,y0);
  };
  const trace=(pts,col,w=2,dash=[])=>{
   if(pts.length<2)return;
   ctx.beginPath();ctx.lineWidth=w;ctx.strokeStyle=col;ctx.setLineDash(dash);
   for(let i=0;i<pts.length;i++)i?ctx.lineTo(pts[i][0],pts[i][1]):ctx.moveTo(pts[i][0],pts[i][1]);
   ctx.stroke();ctx.setLineDash([]);
  };

  ctx.fillStyle=pal.bg;ctx.fillRect(0,0,W,H);
  text(`${ticker} · ${tf} · ${metaDef.title.toUpperCase()}`,L,36,22,pal.fg,'left',true);
  const lastDate=new Date(view.at(-1).t).toLocaleDateString('pt-BR');
  text(`Fechamento ${fmt(view.at(-1).c)} · ${lastDate}`,right,36,15,pal.muted,'right');

  const extraPrices=[];
  const fib=x.fib||{},dow=x.structure?.dow||{};
  if(metaDef.kind==='retracement'&&fib.retracement){
   extraPrices.push(...fib.retracement.levels.map(l=>l.price),fib.retracement.anchors.A.price,fib.retracement.anchors.B.price);
   if(fib.retracement.anchors.C)extraPrices.push(fib.retracement.anchors.C.price);
  }
  if(metaDef.kind==='projection'&&fib.projection?.ready){
   extraPrices.push(...fib.projection.levels.map(l=>l.price),fib.projection.anchors.C.price);
  }
  if(metaDef.kind==='structure'){
   for(const s of dow.sequence||[])if(pos(s.p))extraPrices.push(s.p);
   if(pos(dow.reversalPivot?.price))extraPrices.push(dow.reversalPivot.price);
  }
  const allP=view.flatMap(c=>[c.h,c.l]).concat(extraPrices.filter(pos));
  const minP=Math.max(0.0001,Math.min(...allP)),maxP=Math.max(...allP);
  const pad=Math.max((maxP-minP)*0.08,maxP*0.005,0.0001);
  const lo=Math.max(0.0001,minP-pad),hi=maxP+pad;
  const py=v=>mapY(v,T,chartBottom,lo,hi);

  for(let z=0;z<=5;z++){
   const val=lo+(hi-lo)*(5-z)/5,y=py(val);
   trace([[L,y],[right,y]],pal.grid,1);
   if(metaDef.kind==='trend')text(fmt(val),right+12,y+5,15,pal.muted);
  }
  trace([[right,T],[right,chartBottom]],pal.axis,1.2);

  if(opts.style==='line')trace(view.map((c,i)=>[candlesX(i),py(c.c)]),pal.rise,2);
  else for(let i=0;i<view.length;i++){
   const c=view[i],xv=candlesX(i),col=c.c>=c.o?pal.rise:pal.fall,bw=Math.max(3,plotW/view.length*0.56);
   ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1.8;ctx.beginPath();
   ctx.moveTo(xv,py(c.h));ctx.lineTo(xv,py(c.l));ctx.stroke();
   ctx.fillRect(xv-bw/2,Math.min(py(c.o),py(c.c)),bw,Math.max(2,Math.abs(py(c.c)-py(c.o))));
  }

  const labelQueue=[];
  const hLine=(price,label,col,dashed=false)=>{
   if(!pos(price))return;
   const y=py(price);
   trace([[L,y],[right,y]],col,2,dashed?[8,6]:[]);
   labelQueue.push({price,label:String(label),color:col,ideal:y});
  };
  const drawPriceLabels=()=>{
   if(!labelQueue.length)return;
   const minY=T+14,maxY=chartBottom-14,gap=22;
   const ordered=labelQueue.slice().sort((a,b)=>a.ideal-b.ideal||a.price-b.price);
   ordered.forEach((p,i)=>{p.y=Math.max(minY,Math.min(maxY,p.ideal));if(i)p.y=Math.max(p.y,ordered[i-1].y+gap)});
   const overflow=ordered.at(-1).y-maxY;if(overflow>0)for(const p of ordered)p.y-=overflow;
   for(let i=ordered.length-2;i>=0;i--)ordered[i].y=Math.min(ordered[i].y,ordered[i+1].y-gap);
   const underflow=minY-ordered[0].y;if(underflow>0)for(const p of ordered)p.y+=underflow;
   const labelX=right+10,width=R-20;
   for(const p of ordered){
    trace([[right,p.ideal],[right+6,p.y]],p.color,1.3);
    ctx.fillStyle=/^(Zona|Invalidação|Pivô|Polaridade|C ·)/.test(p.label)?p.color:pal.badgeBg;
    ctx.fillRect(labelX,p.y-10,width,20);
    text(p.label.slice(0,16),labelX+6,p.y+4,12,pal.badgeTx);
    text(fmt(p.price),labelX+width-5,p.y+4,12,pal.badgeTx,'right');
   }
  };

  if(metaDef.kind==='trend'){
   const mas=[['MM20',20,'#2563EB'],['MM50',50,'#EA580C'],['MM200',200,pal.gold]];
   mas.forEach(([name,n,col],k)=>{
    const pts=[];
    for(let i=offset;i<candles.length;i++){const v=smaAt(candles,n,i);if(ok(v))pts.push([candlesX(i-offset),py(v)])}
    trace(pts,col,2.8);
    trace([[L+k*220,T-22],[L+k*220+24,T-22]],col,4);
    text(name,L+k*220+32,T-17,15,col,'left',true);
   });
   if(pos(x.metrics?.sma10w))hLine(x.metrics.sma10w,'MM10 Sem','#0EA5E9',true);
   if(pos(x.metrics?.sma40w))hLine(x.metrics.sma40w,'MM40 Sem','#8B5CF6',true);
   if(!hasVolume(candles))text('OBV indisponível neste histórico',L,volTop+18,16,pal.muted);
   else{
    const obv=obvSeries(candles),obv90=obv.slice(-view.length);
    const oMin=Math.min(...obv90),oMax=Math.max(...obv90),oSpan=Math.max(1,oMax-oMin);
    const oy=v=>mapY(v,volTop+28,H-B,oMin-oSpan*0.1,oMax+oSpan*0.1);
    text('OBV · Fluxo acumulado de volume',L,volTop+18,16,pal.muted);
    for(let z=0;z<=2;z++){const y=volTop+32+z*(H-B-volTop-36)/2;trace([[L,y],[right,y]],pal.grid,1)}
    trace(obv90.map((v,i)=>[candlesX(i),oy(v)]),pal.gold,2.6);
    const prior=obv.slice(-26,-1);
    if(prior.length){
     const ref=x.dir===-1?Math.min(...prior):Math.max(...prior);
     trace([[L,oy(ref)],[right,oy(ref)]],x.metrics?.obvConfirmed?pal.rise:pal.fall,1.5,[7,5]);
     text(x.metrics?.obvSignal||'OBV',right-6,volTop+18,14,x.metrics?.obvConfirmed?pal.rise:pal.muted,'right',true);
    }
   }
  }else if(metaDef.kind==='retracement'){
   const vr=fib.retracement?validarAncoras(candles,fib.retracement,'retracement'):null;
   {const q=vr?.ok?pernaVencida(candles,fib.retracement):null;if(q){vr.ok=false;vr.motivos=[q]}}
   const r=vr&&vr.ok?fib.retracement:null;
   if(vr&&!vr.ok)text('Retração não desenhada: '+vr.motivos.slice(0,2).join('; '),L+16,T+58,15,pal.fall);
   if(r){
    const d=r.defenseZone;
    if(Array.isArray(d)&&d.length===2&&d.every(pos)){
     const yTop=Math.min(py(d[0]),py(d[1])),yBot=Math.max(py(d[0]),py(d[1]));
     ctx.fillStyle=theme==='dark'?'rgba(245,158,11,0.14)':'rgba(212,160,23,0.14)';
     ctx.fillRect(L,yTop,plotW,Math.max(2,yBot-yTop));
     text('Zona de defesa 61,8%–78,6%',L+12,yTop+20,14,pal.gold,'left',true);
    }
    hLine(r.anchors.A.price,'A · Início','#64748B',true);
    hLine(r.anchors.B.price,'B · Topo/Fundo','#2563EB',true);
    for(const lv of r.levels){
     const isDef=lv.ratio>=0.618;
     hLine(lv.price,'Ret '+lv.label,isDef?pal.gold:'#64748B',!isDef);
    }
    const pts=[];
    for(const [lbl,anc,col] of [['A',r.anchors.A,'#64748B'],['B',r.anchors.B,'#2563EB'],['C',r.anchors.C,pal.rise]]){
     if(!anc||anc.index<offset)continue;
     const cx=candlesX(anc.index-offset),cy=py(anc.price);
     pts.push([cx,cy]);
     ctx.fillStyle=col;ctx.beginPath();ctx.arc(cx,cy,6,0,Math.PI*2);ctx.fill();
     text(lbl,cx+10,cy-8,18,col,'left',true);
    }
    if(pts.length>=2)trace(pts,pal.gold,2.5,[6,4]);
   }else{
    text('Perna macro A–B ainda não confirmada para retração',L+16,T+34,18,pal.muted);
   }
  }else if(metaDef.kind==='projection'){
   const vp=fib.projection?.ready?validarAncoras(candles,fib.projection,'projection'):null;
   const p=vp&&!vp.ok?null:fib.projection;
   if(vp&&!vp.ok)text('Projeção não desenhada: '+vp.motivos.slice(0,2).join('; '),L+16,T+58,15,pal.fall);
   if(p?.ready){
    /* v1699: o título do gráfico segue a mesma situação do texto; antes dizia confirmada numa projeção já invalidada. */
    const sit=p.status==='projecao_invalidada'?['PROJEÇÃO INVALIDADA (fechou além de C)',pal.fall]:p.status==='concluida'?['PROJEÇÃO CONCLUÍDA (objetivos alcançados)',pal.muted]:p.confirmed?['PROJEÇÃO CONFIRMADA (pivô B rompido)',pal.rise]:['PROJEÇÃO POTENCIAL (pivô em formação)',pal.gold];
    text(sit[0],L+12,T+22,14,sit[1],'left',true);
    hLine(p.anchors.C.price,'C · Base proj.',pal.rise,true);
    for(const lv of p.levels){
     const col=lv.ratio>=1.414?pal.gold:lv.ratio===0.618?'#0EA5E9':'#2563EB';
     hLine(lv.price,'Proj '+lv.label,col,lv.ratio!==1);
    }
    const pts=[];
    for(const [lbl,anc,col] of [['A',p.anchors.A,'#64748B'],['B',p.anchors.B,'#2563EB'],['C',p.anchors.C,pal.rise]]){
     if(!anc||anc.index<offset)continue;
     const cx=candlesX(anc.index-offset),cy=py(anc.price);
     pts.push([cx,cy]);
     ctx.fillStyle=col;ctx.beginPath();ctx.arc(cx,cy,6,0,Math.PI*2);ctx.fill();
     text(lbl,cx+10,cy-8,18,col,'left',true);
    }
    if(pts.length>=2)trace(pts,'#2563EB',2.5,[6,4]);
   }else{
    text(p?.status==='invalidada'?'Estrutura anterior invalidada (perdeu origem A) — aguardando novo impulso':'Aguardando ponto C confirmado nos pavios fechados para projeção',L+16,T+34,18,pal.muted);
   }
  }else if(metaDef.kind==='structure'){
   const seq=(dow.sequence||[]).filter(s=>s.i>=offset);
   if(seq.length>=2)trace(seq.map(s=>[candlesX(s.i-offset),py(s.p)]),'#2563EB',2.8);
   for(const s of seq){
    const cx=candlesX(s.i-offset),cy=py(s.p),col=s.d===1?pal.rise:pal.fall;
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(cx,cy,5.5,0,Math.PI*2);ctx.fill();
    text(s.tag,cx,cy+(s.d===1?-12:22),15,col,'center',true);
   }
   if(pos(dow.reversalPivot?.price))hLine(dow.reversalPivot.price,'Pivô Reversão',pal.fall,true);
   const pol=detectPolarity(candles,dow);
   if(pol)hLine(pol.price,'Polaridade',pal.gold,true);
   text('Elliott: '+String(x.elliott?.label||'Indefinida'),L+10,T+22,15,pal.muted);
  }

  drawPriceLabels();
  for(const i of [0,Math.floor(view.length/3),Math.floor(view.length*2/3),view.length-1]){
   if(!view[i])continue;
   const lbl=new Date(view[i].t).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
   text(lbl,candlesX(i),H-24,15,pal.muted,'center');
  }
  return {id:metaDef.id,kind:metaDef.kind,title:metaDef.title,subtitle:metaDef.subtitle,png:canvas.toDataURL('image/png'),width:W,height:H,reading};
 }

 /* v1113 — Orquestrador de confluências: cada motor vira uma evidência com lado e peso; o viés só é declarado
  * quando a diferença é clara e o histórico é íntegro. Conflitos entre motores e entre escalas ficam explícitos. */
 function orquestrar(candles,both){
  const eng=getEngine(),ev=[],add=(motor,lado,peso,texto)=>ev.push({motor,lado,peso,texto});
  const b=both?.buy||{},sl=both?.sell||{},x=b.valid?b:sl,met=x.metrics||{},dow=x.structure?.dow||{},close=candles.at(-1)?.c;
  const integ=eng?.integridade?eng.integridade(candles):{ok:true,alertas:[],resumo:''};
  if(dow.primaryTrend==='alta')add('Dow','comprador',2,'tendência primária de alta');else if(dow.primaryTrend==='baixa')add('Dow','vendedor',2,'tendência primária de baixa');
  if(dow.secondaryTrend&&dow.primaryTrend&&dow.secondaryTrend!==dow.primaryTrend)add('Dow','neutro',0,'secundária ('+dow.secondaryTrend+') contra a primária ('+dow.primaryTrend+')');
  const mm=[met.sma20,met.sma50,met.sma200].filter(pos);
  if(mm.length===3&&pos(close)){const ac=mm.filter(v=>close>v).length;if(ac===3)add('Médias','comprador',2,'preço acima de MM20, MM50 e MM200');else if(ac===0)add('Médias','vendedor',2,'preço abaixo de MM20, MM50 e MM200');else add('Médias','neutro',0,'preço entre as médias ('+ac+' de 3 abaixo do preço)')}
  if(b.metrics?.obvConfirmed&&!sl.metrics?.obvConfirmed)add('OBV','comprador',1.5,'OBV rompeu a máxima recente');
  else if(sl.metrics?.obvConfirmed&&!b.metrics?.obvConfirmed)add('OBV','vendedor',1.5,'OBV rompeu a mínima recente');
  if(pos(met.rsi14)){if(met.rsi14>=70)add('RSI','vendedor',.5,'IFR14 em '+fmt(met.rsi14,1)+' (sobrecompra)');else if(met.rsi14<=30)add('RSI','comprador',.5,'IFR14 em '+fmt(met.rsi14,1)+' (sobrevenda)');else if(met.rsi14>=50)add('RSI','comprador',.5,'IFR14 acima de 50');else add('RSI','vendedor',.5,'IFR14 abaixo de 50')}
  const atr=met.atr14;if(pos(atr)&&pos(met.sma20)&&pos(close)){const el=(close-met.sma20)/atr;if(Math.abs(el)>=3)add('Elástico',el>0?'vendedor':'comprador',.5,'preço a '+fmt(Math.abs(el),1)+' ATR da MM20 (esticado, risco de retorno à média)')}
  const pr=(f,lado)=>{const p=f?.projection;if(!p?.ready)return;if(p.operationalActive===false)add('Fibonacci','neutro',0,'projeção de '+p.direction+' '+(p.status==='concluida'?'concluída':'sem vigência')+'; aguardando nova estrutura');
   else if(p.confirmed)add('Fibonacci',lado,1.5,'projeção de '+p.direction+' confirmada pelo rompimento de B');else add('Fibonacci',lado,.5,'projeção de '+p.direction+' potencial (B ainda não rompido)')};
  pr(b.fib,'comprador');pr(sl.fib,'vendedor');
  const elv=(e,lado)=>{if(e&&e.valid===true)add('Elliott',lado,.5,'contagem impulsiva válida na direção '+(lado==='comprador'?'de alta':'de baixa'))};
  elv(b.elliott,'comprador');elv(sl.elliott,'vendedor');
  const frac=x.structure?.fractality;if(frac?.alignment==='alinhado_alta')add('Tempos gráficos','comprador',1.5,'mensal, semanal e diário em alta');else if(frac?.alignment==='alinhado_baixa')add('Tempos gráficos','vendedor',1.5,'mensal, semanal e diário em baixa');else if(frac?.summary)add('Tempos gráficos','neutro',0,frac.summary.toLowerCase());
  const rv=calcRvol(candles);if(pos(rv)&&rv>=1.3){const up=candles.at(-1).c>=candles.at(-1).o;add('Volume',up?'comprador':'vendedor',1,'volume relativo de '+fmt(rv,2)+'x no último candle '+(up?'de alta':'de baixa'))}
  const soma=l=>ev.filter(e=>e.lado===l).reduce((a,e)=>a+e.peso,0),cp=soma('comprador'),vd=soma('vendedor');
  const conflitos=[];const ld=m=>new Set(ev.filter(e=>e.motor===m&&e.lado!=='neutro').map(e=>e.lado));
  const lados=['Dow','Médias','OBV','Tempos gráficos','Fibonacci'].map(m=>[m,[...ld(m)]]).filter(([,l])=>l.length===1);
  for(let i=0;i<lados.length;i++)for(let j=i+1;j<lados.length;j++)if(lados[i][1][0]!==lados[j][1][0])conflitos.push(lados[i][0]+' ('+lados[i][1][0]+') × '+lados[j][0]+' ('+lados[j][1][0]+')');
  const total=cp+vd,dif=total?Math.abs(cp-vd)/total:0;
  const vies=!integ.ok?'indefinido':total<2||dif<.25?'indefinido':cp>vd?'comprador':'vendedor';
  const texto='Confluência dos motores: '+fmt(cp,1)+' pontos compradores × '+fmt(vd,1)+' vendedores. '+
   (vies==='indefinido'?'Sem evidência suficiente para um viés direcional'+(integ.ok?'':' (histórico exige conferência: '+integ.resumo+')')+'; os dois cenários seguem condicionais.':'Viés '+vies+' pelo conjunto das evidências, condicionado aos gatilhos e invalidações.')+
   (conflitos.length?' Conflitos: '+conflitos.slice(0,3).join('; ')+'.':'');
  return {evidencias:ev,pontos:{comprador:round2(cp),vendedor:round2(vd)},vies,conflitos,integridade:integ,texto};
 }
 const round2=v=>Math.round(v*100)/100;
 /* Objeto central de análise técnica (mesmo ativo + período + snapshot = mesmo resultado em todas as telas). */
 function analise(opts){
  const candles=normalizeBars(opts.candles),ticker=String(opts.ticker||'').toUpperCase(),tf=opts.tf||'1d';
  if(candles.length<20)return {ticker,tf,ok:false,motivo:'Histórico insuficiente ('+candles.length+' candles fechados).'};
  const both=examineBoth(candles,tf),analysis=ensureAnalysis(candles,opts.analysis,opts.dir,opts.tf);
  const synthesis=buildOperationalSynthesis(ticker,analysis,candles,tf),orq=orquestrar(candles,both);
  const eng=getEngine(),zig=eng?.zigzagAdaptativo?Object.fromEntries(['macro','intermediaria','operacional'].map(k=>[k,eng.zigzagAdaptativo(candles,{escala:k})])):null;
  const obj={ticker,tf,ok:true,snapshot:[candles.length,candles[0].t,candles.at(-1).t,candles.at(-1).c,candles.at(-1).v].join('|'),ultimoCandle:new Date(candles.at(-1).t).toISOString().slice(0,10),preco:candles.at(-1).c,
   compra:both?.buy||null,venda:both?.sell||null,principal:analysis,estruturas:{compra:both?.buy?.fib?.structures||null,venda:both?.sell?.fib?.structures||null},
   zigzag:zig,orquestrador:orq,sintese:synthesis};
  try{if(typeof root.dispatchEvent==='function'&&root.CustomEvent){root.DiarioAnaliseTecnica=root.DiarioAnaliseTecnica||{};root.DiarioAnaliseTecnica[ticker+'|'+tf]=obj}}catch(_){}
  return obj;
 }
 function leituraPesquisa(opts){
  const candles=normalizeBars(opts.candles);
  const central=analise(opts);
  const principal=central.principal;
  if(!principal?.valid)return null;
  const estrutural=principal.fib?.structuralRetracement;
  const analysis=estrutural?{...principal,fib:{...principal.fib,retracement:estrutural}}:principal;
  const leituras=Object.fromEntries(CHARTS.map(chart=>[
   chart.kind,chartReading(chart.kind,central.ticker,analysis,candles,central.tf)
  ]));
  const rotulo=ancora=>fmt(ancora.price)+' em '+(Number.isFinite(ancora.time)
   ? new Date(ancora.time < 1e11 ? ancora.time*1000 : ancora.time).toISOString().slice(0,10).split('-').reverse().join('/')
   : 'data indisponível');
  if(estrutural){
   leituras.retracement='Retração estrutural. A em '+rotulo(estrutural.anchors.A)+' e B em '+rotulo(estrutural.anchors.B)+'. '+leituras.retracement;
  }
  const projecao=analysis.fib?.projection;
  if(projecao?.ready&&projecao.anchors?.C){
   const {A,B,C}=projecao.anchors;
   leituras.projection='Projeção operacional. A em '+rotulo(A)+', B em '+rotulo(B)+' e C em '+rotulo(C)+'. '+leituras.projection;
  }
  return {analysis,leituras,ultimoCandle:central.ultimoCandle};
 }

 function renderAll(opts){
  const candles=normalizeBars(opts.candles);
  const central=opts.central||analise(opts);
  const analysis=central.principal||ensureAnalysis(candles,opts.analysis,opts.dir,opts.tf);
  const charts=CHARTS.map(c=>renderChart({...opts,kind:c.kind,candles,analysis}));
  const synthesis=central.ok?central.sintese:buildOperationalSynthesis(opts.ticker,analysis,candles,opts.tf||'1d');
  return {ticker:String(opts.ticker||'').toUpperCase(),tf:opts.tf||'1d',analysis,charts,synthesis,central};
 }

 function renderHtmlPanel(opts){
  const bundle=renderAll({...opts,style:opts.style||'candles',theme:opts.theme||'dark'});
  const s=bundle.synthesis;
  const chartsHtml=bundle.charts.map(c=>
   '<article class="liv-chart-card" data-liv-chart="'+esc(c.id)+'" style="background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:12px;margin-bottom:12px">'+
   '<header style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px"><b style="color:var(--gf-amb-tx,#F59E0B);font-size:13px">'+esc(c.title)+'</b><small style="color:#94A3B8;font-size:11px">'+esc(c.subtitle)+'</small></header>'+
   (c.png?'<div style="position:relative"><img src="'+c.png+'" alt="'+esc(c.title)+'" data-liv-zoom="1" data-liv-title="'+esc(c.title)+'" title="Toque ou clique para ampliar" style="width:100%;height:auto;border-radius:8px;display:block;border:1px solid rgba(255,255,255,.08);cursor:zoom-in"><button type="button" data-liv-zoom-btn="1" aria-label="Ampliar '+esc(c.title)+'" style="position:absolute;right:8px;bottom:8px;height:26px;padding:0 10px;border-radius:999px;border:1px solid rgba(245,158,11,.55);background:rgb(var(--gf-nv1,13 17 23)/0.82);color:var(--gf-amb-tx,#FDE68A);font-size:11px;font-weight:700;cursor:pointer;backdrop-filter:blur(6px)">Ampliar</button></div>':'<p style="color:#94A3B8;font-size:12px">Gráfico disponível com histórico mínimo de 20 candles fechados.</p>')+
   '<p style="margin:10px 0 0;font-size:12.5px;line-height:1.5;color:#E2E8F0">'+esc(c.reading)+'</p>'+
   '</article>'
  ).join('');
  // v1111: análise na ordem pedida — identificação, síntese, gráficos 01–04 com a leitura logo abaixo e
  // conclusão bilateral (comprador e vendedor). Sem tabelas, provedores, SHA ou mensagens internas.
  const side=k=>{const sc=s.cenarios[k],accent=k==='comprador'?'#10B981':'#EF4444';
   return '<div style="background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.08);border-left:3px solid '+accent+';border-radius:10px;padding:10px;min-width:0">'+
    '<b style="color:'+accent+';font-size:13px">'+esc(sc.titulo)+'</b>'+
    '<p style="margin:6px 0 0;font-size:12.5px;line-height:1.5;color:#E2E8F0"><b>Confirmação e gatilho:</b> '+esc(sc.gatilho)+'</p>'+
    '<p style="margin:4px 0 0;font-size:12.5px;line-height:1.5;color:#E2E8F0"><b>Objetivos:</b> '+esc(sc.alvo)+'</p>'+
    '<p style="margin:4px 0 0;font-size:12.5px;line-height:1.5;color:#E2E8F0"><b>Evidência de fluxo:</b> '+esc(s.obvResumo)+'</p>'+
    '<p style="margin:4px 0 0;font-size:12.5px;line-height:1.5;color:#94A3B8"><b>Invalidação:</b> '+esc(sc.invalidacao)+'</p></div>';};
  const ultima=bundle.charts?.[0]?.lastDate||'';
  return '<section class="liv-suite" data-liv-suite="'+esc(bundle.ticker)+'" style="margin-top:14px;font-variant-numeric:tabular-nums">'+
   '<header style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px"><h4 style="margin:0;color:#E2E8F0;font-size:15px">'+esc(bundle.ticker)+' · análise técnica Livermore</h4>'+
   '<span style="color:#FFFFFF;font-weight:700;font-size:15px">'+fmt(s.price)+' <small style="color:var(--gf-mut,#64748B);font-weight:500;font-size:11px">'+esc(String(s.tf||'1d').toUpperCase())+(ultima?' · '+esc(ultima):'')+'</small></span></header>'+
   '<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#E2E8F0">'+esc(s.fechamento)+'</p>'+
   (bundle.central?.orquestrador?'<p style="margin:0 0 12px;font-size:12.5px;line-height:1.55;color:#CBD5E1;border-left:2px solid #F59E0B;padding-left:10px">'+esc(bundle.central.orquestrador.texto)+'</p>':'')+
   chartsHtml+
   '<div style="background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:12px;margin-top:12px">'+
   '<h5 style="margin:0 0 8px;color:var(--gf-amb-tx,#F59E0B);font-size:12.5px;text-transform:uppercase">Conclusão técnica · os dois lados</h5>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px">'+side('comprador')+side('vendedor')+'</div>'+
   '</div></section>';
 }

 function bindLightbox(){
  if(typeof document==='undefined'||document.__livLightboxBound)return;
  document.__livLightboxBound=true;
  let overlay=null,items=[],idx=0,scale=1,closedAt=0;
  const close=()=>{if(overlay){overlay.remove();overlay=null;closedAt=Date.now();}};
  const apply=()=>{
   if(!overlay)return;
   const item=items[idx]||items[0];
   if(!item)return;
   const img=overlay.querySelector('[data-liv-lb-img]');
   const ttl=overlay.querySelector('[data-liv-lb-title]');
   const pct=overlay.querySelector('[data-liv-lb-pct]');
   const nav=overlay.querySelector('[data-liv-lb-nav]');
   if(img){img.src=item.src;img.alt=item.title;img.style.width=(scale*100)+'%';}
   if(ttl)ttl.textContent=item.title+(items.length>1?` (${idx+1}/${items.length})`:'');
   if(pct)pct.textContent=Math.round(scale*100)+'%';
   if(nav)nav.style.display=items.length>1?'inline-flex':'none';
  };
  const open=(list,startIdx,dialog)=>{
   close();
   items=list;idx=Math.max(0,Math.min(startIdx,list.length-1));scale=1;
   overlay=document.createElement('div');
   overlay.id='liv-lightbox';
   overlay.setAttribute('role','dialog');
   overlay.setAttribute('aria-modal','true');
   overlay.setAttribute('aria-label','Visualização ampliada do gráfico');
   overlay.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(7,10,16,.96);display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top,0px)) 12px calc(12px + env(safe-area-inset-bottom,0px));box-sizing:border-box';
   overlay.innerHTML=
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex:0 0 auto;flex-wrap:wrap">'+
     '<b data-liv-lb-title style="color:var(--gf-amb-tx,#F59E0B);font-size:13.5px;min-width:0;flex:1 1 auto"></b>'+
     '<div style="display:inline-flex;align-items:center;gap:6px;flex:0 0 auto">'+
      '<span data-liv-lb-nav style="display:inline-flex;gap:4px">'+
       '<button type="button" data-liv-lb-act="prev" aria-label="Gráfico anterior" style="height:34px;min-width:34px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#F8FAFC;font-size:16px;font-weight:700;cursor:pointer">‹</button>'+
       '<button type="button" data-liv-lb-act="next" aria-label="Próximo gráfico" style="height:34px;min-width:34px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#F8FAFC;font-size:16px;font-weight:700;cursor:pointer">›</button>'+
      '</span>'+
      '<button type="button" data-liv-lb-act="out" aria-label="Diminuir zoom" style="height:34px;min-width:34px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#F8FAFC;font-size:16px;font-weight:700;cursor:pointer">−</button>'+
      '<button type="button" data-liv-lb-act="reset" data-liv-lb-pct style="height:34px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#F8FAFC;font-size:12px;font-weight:700;cursor:pointer;font-variant-numeric:tabular-nums">100%</button>'+
      '<button type="button" data-liv-lb-act="in" aria-label="Aumentar zoom" style="height:34px;min-width:34px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#F8FAFC;font-size:16px;font-weight:700;cursor:pointer">+</button>'+
      '<button type="button" data-liv-lb-act="close" aria-label="Fechar" style="height:34px;min-width:34px;border-radius:8px;border:1px solid rgba(245,158,11,.55);background:rgba(245,158,11,.18);color:var(--gf-amb-tx,#FDE68A);font-size:18px;font-weight:700;cursor:pointer">✕</button>'+
     '</div>'+
    '</div>'+
    '<div data-liv-lb-stage style="flex:1 1 auto;min-height:0;overflow:auto;display:flex;align-items:center;justify-content:center;-webkit-overflow-scrolling:touch;touch-action:pinch-zoom pan-x pan-y">'+
     '<img data-liv-lb-img alt="" style="max-width:none;height:auto;border-radius:10px;border:1px solid rgba(255,255,255,.12);display:block;margin:auto">'+
    '</div>';
   (dialog||document.body).appendChild(overlay);
   if(dialog)dialog.addEventListener('close',()=>{if(dialog.contains(overlay))close();},{once:true});
   apply();
  };
  document.addEventListener('pointerdown',ev=>{
   if(overlay&&overlay.contains(ev.target)){
    ev.stopPropagation();
   }
  },true);
  document.addEventListener('click',ev=>{
   if(!overlay&&closedAt&&Date.now()-closedAt<350&&ev.target?.closest?.('[data-chat-close],[data-chat-clear]')){
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    return;
   }
   const actBtn=ev.target?.closest?.('#liv-lightbox [data-liv-lb-act]');
   if(actBtn){
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    const act=actBtn.getAttribute('data-liv-lb-act');
    if(act==='close')close();
    else if(act==='in'){scale=Math.min(2.5,Number((scale+0.35).toFixed(2)));apply();}
    else if(act==='out'){scale=Math.max(1,Number((scale-0.35).toFixed(2)));apply();}
    else if(act==='reset'){scale=1;apply();}
    else if(act==='prev'&&items.length>1){idx=(idx-1+items.length)%items.length;scale=1;apply();}
    else if(act==='next'&&items.length>1){idx=(idx+1)%items.length;scale=1;apply();}
    return;
   }
   if(overlay&&overlay.contains(ev.target)){
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    if(ev.target===overlay.querySelector('[data-liv-lb-stage]'))close();
    return;
   }
   const trigger=ev.target?.closest?.('img[data-liv-zoom="1"], [data-liv-zoom-btn="1"]');
   if(!trigger)return;
   const card=trigger.closest('.liv-chart-card');
   const img=trigger.matches('img[data-liv-zoom="1"]')?trigger:card?.querySelector('img[data-liv-zoom="1"]');
   if(!img||!img.src)return;
   ev.preventDefault();
   ev.stopPropagation();
   const suite=img.closest('.liv-suite');
   const imgs=suite?Array.from(suite.querySelectorAll('img[data-liv-zoom="1"]')):[img];
   const list=imgs.map(el=>({src:el.src,title:el.getAttribute('data-liv-title')||el.alt||'Gráfico'}));
   const start=Math.max(0,imgs.indexOf(img));
   open(list,start,img.closest('dialog[open]'));
  },true);
  document.addEventListener('keydown',ev=>{
   if(!overlay)return;
   if(['Escape','ArrowLeft','ArrowRight','+','=','-'].includes(ev.key)){
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
   }
   if(ev.key==='Escape')close();
   else if(ev.key==='ArrowLeft'&&items.length>1){idx=(idx-1+items.length)%items.length;scale=1;apply();}
   else if(ev.key==='ArrowRight'&&items.length>1){idx=(idx+1)%items.length;scale=1;apply();}
   else if(ev.key==='+'||ev.key==='='){scale=Math.min(2.5,Number((scale+0.35).toFixed(2)));apply();}
   else if(ev.key==='-'){scale=Math.max(1,Number((scale-0.35).toFixed(2)));apply();}
  },true);
 }
 bindLightbox();

 return Object.freeze({CHARTS,leituraPesquisa,renderChart,renderAll,renderHtmlPanel,buildOperationalSynthesis,buildConfluenceMap,chartReading,analise,orquestrar,validarAncoras});
});
