/* Motor quant técnico — validação por candles fechados, sem rede, sem credenciais e sem timers. */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DiarioTecnicoEngine=api;
})(typeof self!=='undefined'?self:globalThis,function(root){
 'use strict';
 const VERSION='tecnico-787.1';
 const ENGINE_EDITION='v1057';
 const FIB_RET=[0,.236,.382,.5,.618,.764,.786,1],FIB_RET_LEVELS=[.236,.382,.5,.618,.764,.786];
 const FIB_EXT=[1.11,1.272,1.414,1.618],FIB_PROJ=[.618,1,1.272,1.414,1.618];
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 const mean=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
 const round=(v,n=4)=>Number.isFinite(v)?Number(v.toFixed(n)):null;
 const valid=n=>typeof n==='number'&&Number.isFinite(n);
 function normalize(input,opts={}){
  if(!Array.isArray(input))return [];
  const onlyClosed=opts?.closedOnly===true;
  const seen=new Map();
  for(const c of input.slice(-5000)){
   const row=Array.isArray(c)?{t:c[0],o:c[1],h:c[2],l:c[3],c:c[4],v:c[5]}:c;
   if(!row)continue;
   if(onlyClosed&&(row.closed===false||row.isClosed===false||row.forming===true))continue;
   let t=Number(row.t??row.time??row.timestamp),o=Number(row.o??row.open),h=Number(row.h??row.high),l=Number(row.l??row.low),p=Number(row.c??row.close),v=Number(row.v??row.volume);
   if(t<1e11)t*=1000;
   if(![t,o,h,l,p,v].every(valid)||t<=0||o<=0||p<=0||h<Math.max(o,p,l)||l<=0||l>Math.min(o,p,h)||v<0)continue;
   seen.set(t,{t,o,h,l,c:p,v});
  }
  const out=[...seen.values()].sort((a,b)=>a.t-b.t).slice(-1500);
  if(opts?.dropLastForming===true&&out.length>1)out.pop();
  return out;
 }
 function closedOnly(input,opts={}){return normalize(input,{...opts,closedOnly:true})}
 function sma(c,n,i=c.length-1,k='c'){if(i+1<n)return null;let sum=0;for(let j=i-n+1;j<=i;j++)sum+=c[j][k];return sum/n}
 function ema(values,n){let value=null,k=2/(n+1);return values.map((x,i)=>{if(!valid(x))return null;if(i===n-1)value=mean(values.slice(0,n));else if(i>=n&&value!==null)value=x*k+value*(1-k);return value})}
 function atr(c,n=14){if(c.length<n+1)return null;const a=c.slice(1).map((v,i)=>Math.max(v.h-v.l,Math.abs(v.h-c[i].c),Math.abs(v.l-c[i].c)));return mean(a.slice(-n))}
 /* v1533 — ATR14 de DISPLAY/AUDITORIA = ATR de Wilder (mesma definição de DiarioIndicadoresCentrais.atrWilder: semente = média dos n primeiros TR,
    depois (anterior*(n-1)+TR)/n). O atr() acima (média simples dos n últimos TR) é a REGRA do Técnico (stops, limiares de perna, confluência) e
    segue intocado; expõe-se em metrics.atr14Regra com este nome para nunca ser comparado como "ATR14". */
 function atrWilder(c,n=14){if(!c||c.length<n+1)return null;const tr=[];for(let i=1;i<c.length;i++)tr.push(Math.max(c[i].h-c[i].l,Math.abs(c[i].h-c[i-1].c),Math.abs(c[i].l-c[i-1].c)));let v=mean(tr.slice(0,n));for(let i=n;i<tr.length;i++)v=(v*(n-1)+tr[i])/n;return v}
 function rsi(c,n=14){if(c.length<n+1)return null;const d=c.slice(1).map((v,i)=>v.c-c[i].c),g=mean(d.slice(0,n).map(v=>Math.max(0,v))),l=mean(d.slice(0,n).map(v=>Math.max(0,-v)));let ag=g,al=l;for(let i=n;i<d.length;i++){ag=(ag*(n-1)+Math.max(0,d[i]))/n;al=(al*(n-1)+Math.max(0,-d[i]))/n}return ag===0&&al===0?50:al===0?100:100-100/(1+ag/al)}
 function macd(c){if(c.length<35)return null;const v=c.map(x=>x.c),a=ema(v,12),b=ema(v,26),diff=v.map((_,i)=>a[i]===null||b[i]===null?null:a[i]-b[i]);const signal=ema(diff.filter(valid),9);const sig=signal.at(-1);return sig===null?null:{value:diff.at(-1),signal:sig,hist:diff.at(-1)-sig}}
 function obv(c){let n=0;const out=[0];for(let i=1;i<c.length;i++){if(c[i].c>c[i-1].c)n+=c[i].v;else if(c[i].c<c[i-1].c)n-=c[i].v;out.push(n)}return out}
 function std(v){if(v.length<2)return null;const m=mean(v);return Math.sqrt(mean(v.map(x=>(x-m)**2)))}
 function hvWeek(c,tf){const perWeek=tf==='15m'?130:tf==='1h'?33:5;const sample=c.slice(-Math.max(20,perWeek*3));if(sample.length<Math.min(20,perWeek*2))return null;const rets=sample.slice(1).map((x,i)=>Math.log(x.c/sample[i].c));return std(rets)*Math.sqrt(perWeek)*100}
 function pivot(c,i,d){if(i<2||i>c.length-3)return false;const k=d>0?'h':'l',val=c[i][k];return d>0?val>=c[i-2][k]&&val>=c[i-1][k]&&val>c[i+1][k]&&val>c[i+2][k]:val<=c[i-2][k]&&val<=c[i-1][k]&&val<c[i+1][k]&&val<c[i+2][k]}
 function swings(c){const s=[];for(let i=2;i<c.length-2;i++){if(pivot(c,i,1))s.push({i,p:c[i].h,d:1,t:c[i].t,type:'H'});if(pivot(c,i,-1))s.push({i,p:c[i].l,d:-1,t:c[i].t,type:'L'})}s.sort((a,b)=>a.i-b.i);const out=[];for(const x of s){const last=out.at(-1);if(last?.d===x.d){if((x.d===1&&x.p>last.p)||(x.d===-1&&x.p<last.p))out[out.length-1]=x}else out.push(x)}return out}
 function zigzag(c,opts={}){
  const bars=Array.isArray(c)&&c.length&&valid(c[0]?.h)?c:normalize(c);
  if(bars.length<7)return [];
  const raw=swings(bars);
  const atrVal=atr(bars,14)||0,lastClose=bars.at(-1).c;
  const minMove=Math.max(atrVal*(opts.minAtrMult??1.2),lastClose*(opts.minPct??0.015));
  const out=[];
  for(const pt of raw){
   if(!out.length){out.push(pt);continue}
   const prev=out.at(-1);
   if(prev.d===pt.d){
    if((pt.d===1&&pt.p>prev.p)||(pt.d===-1&&pt.p<prev.p))out[out.length-1]=pt;
    continue;
   }
   if(Math.abs(pt.p-prev.p)>=minMove)out.push(pt);
  }
  return out;
 }
 function fibogaps(c,dir){
  // Gap não preenchido: considera somente barras observadas e um limiar superior a ruído de spread.
  const threshold=Math.max((atr(c)||0)*.5,c.at(-1).c*.004),result=[];
  for(let i=Math.max(1,c.length-100);i<c.length;i++){
   const prev=c[i-1],cur=c[i],up=cur.l-prev.h,down=prev.l-cur.h;
   if(dir===1&&up>threshold){
    const low=prev.h,high=cur.l,filled=c.slice(i+1).some(x=>x.l<=low);
    if(!filled)result.push({low:round(low),high:round(high),age:c.length-1-i});
   }else if(dir===-1&&down>threshold){
    const low=cur.h,high=prev.l,filled=c.slice(i+1).some(x=>x.h>=high);
    if(!filled)result.push({low:round(low),high:round(high),age:c.length-1-i});
   }
  }
  return result.slice(-12);
 }
 // v1111 — ciclo de vida de uma estrutura A→B→C (sem olhar candles além do último fechado).
 // C = extremo da correção ENTRE B e o primeiro fechamento além de B (rompimento); nunca de uma onda posterior.
 function lifecycle(c,dir,a,b,len){
  let cIdx=-1,cPrice=null,breakIdx=-1;
  for(let i=b.i+1;i<c.length;i++){
   const bar=c[i],wick=dir===1?bar.l:bar.h;
   if(dir===1?bar.c>b.p:bar.c<b.p){if(cIdx>=0){breakIdx=i;break}continue}
   if(dir===1?(wick<b.p&&(cPrice===null||wick<cPrice)):(wick>b.p&&(cPrice===null||wick>cPrice))){cPrice=wick;cIdx=i}
  }
  const lostA=cPrice!==null&&(dir===1?cPrice<a.p:cPrice>a.p);
  const out={cIdx,cPrice,breakIdx,invalidatedByOrigin:lostA,hits:[],pending:[],status:'em_formacao',lostC:false,lostAAfter:false,maxExcursion:null};
  if(lostA){out.status='invalidada';return out}
  if(cIdx<0)return out;
  const ratios=[.618,1,1.272,1.414,1.618,2,2.618],lvl=r=>cPrice+dir*len*r;
  let ext=null;
  for(let i=cIdx+1;i<c.length;i++){const w=dir===1?c[i].h:c[i].l;ext=ext===null?w:dir===1?Math.max(ext,w):Math.min(ext,w)}
  out.maxExcursion=ext===null?null:round(ext);
  for(const r of ratios){const hit=ext!==null&&breakIdx>=0&&dir*(ext-lvl(r))>=0;(hit?out.hits:out.pending).push(r)}
  const from=breakIdx>=0?breakIdx:cIdx+1;
  out.lostC=c.slice(from).some(x=>dir===1?x.c<cPrice:x.c>cPrice);
  out.lostAAfter=c.slice(from).some(x=>dir===1?x.c<a.p:x.c>a.p);
  const recentC=c.length-1-cIdx<2;
  out.status=out.lostAAfter?'invalidada':out.lostC?'projecao_invalidada':breakIdx<0?(recentC?'em_correcao':'potencial'):
   out.hits.includes(1.618)?'concluida':out.hits.includes(1)?'parcialmente_realizada':'confirmada';
  return out;
 }
 const ATIVA=new Set(['em_formacao','em_correcao','potencial','confirmada','parcialmente_realizada']);
 function fibo(c,dir,sw){
  // Ancoragem em ZigZag MACRO confirmado nos pavios reais (2 candles fechados posteriores observados).
  // Eixo da grade macro: 0%=início da perna (A), 100%=fim da perna (B); negativos são espelhamentos.
  // Retração (A→B→C) e Projeção simétrica (A–B projetado a partir de C) ficam separadas em objetos próprios.
  // v1077: correção que ultrapassa a origem A invalida a perna. v1111: três escalas (macro, intermediária e
  // operacional) com ciclo de vida; a retração/projeção exibida é a estrutura operacional (mais recente válida)
  // com seu estado — nunca a primeira perna antiga do histórico. A macro segue em structures.macro e na grade.
  const window=Math.min(c.length,250),minIndex=c.length-window;
  const macroTurns=sw.filter(x=>x.i>=minIndex&&x.i<=c.length-3);
  const atrV=atr(c)||0,threshold=Math.max(atrV*2,c.at(-1).c*.025);
  const candidates=[];
  for(let i=1;i<macroTurns.length;i++){
   const a=macroTurns[i-1],b=macroTurns[i];
   if(a.d!==-dir||b.d!==dir||dir*(b.p-a.p)<=threshold)continue;
   const span=Math.abs(b.p-a.p),age=c.length-1-b.i,life=lifecycle(c,dir,a,b,span);
   candidates.push({from:a,to:b,length:span,age,cIdx:life.cIdx,cPrice:life.cPrice,invalidatedByOrigin:life.invalidatedByOrigin,life,
    atrUnits:atrV>0?span/atrV:null,score:span*(1-age/(window*2))});
  }
  const validCandidates=candidates.filter(x=>!x.invalidatedByOrigin);
  const bySize=validCandidates.slice().sort((a,b)=>b.length-a.length||b.to.i-a.to.i);
  const macro=bySize[0];
  if(!macro){
   const hadInvalid=candidates.length>0;
   return {zone:false,cluster:false,segments:[null,null],levels:[],
    exhausted:false,defense:null,macroConfirmed:false,
    retracement:null,
    projection:hadInvalid?{ready:false,confirmed:false,status:'invalidada',pivotState:'invalidado',direction:dir===1?'alta':'baixa',anchors:null,legAmplitude:null,levels:[],reason:'A correção ultrapassou a origem A do impulso anterior; estrutura de continuidade invalidada.'}:null,
    structures:{macro:null,intermediaria:null,operacional:null},
    reason:hadInvalid?'Perna anterior invalidada por perda da origem A; aguardando nova estrutura válida':'Sem par ZigZag macro confirmado com amplitude mínima (250 candles)'};
  }
  const recent=validCandidates.slice().sort((a,b)=>b.to.i-a.to.i);
  const operacional=recent[0];
  const intermediaria=bySize.find(x=>x!==macro&&x!==operacional&&x.to.i>=c.length-120)||null;
  // Estrutura exibida: sempre a operacional (a mais recente válida), com seu estado. Se já foi concluída,
  // aparece como concluída — não se troca por uma perna antiga só porque ela ainda não atingiu os alvos.
  const best=operacional;
  const a=macro.from,b=macro.to,length=macro.length,floor=.01;
  const normalized=r=>({r,price:round(Math.max(floor,a.p+dir*length*r)),anchor:'macro',macroFrom:a.i,macroTo:b.i});
  const negatives=[-.618,-.414,-.272,-.118].map(normalized);
  const ret=FIB_RET.map(normalized),ext=FIB_EXT.map(normalized);
  const levels=[...negatives,...ret,...ext];
  const microTurns=sw.filter(x=>x.i>=c.length-40&&x.i<=c.length-3);
  const microLast=microTurns.slice(-2);
  const micro=microLast.length===2&&microLast[0].d===-dir&&microLast[1].d===dir?
   {from:microLast[0].p,to:microLast[1].p,age:c.length-1-microLast[1].i,
    role:'gatilho RMC/CISD — não redesenha grade macro'}:null;
  const segment={from:a.p,to:b.p,age:macro.age,length,ret,ext,neg:negatives,
   anchorFromIndex:a.i,anchorToIndex:b.i,macroConfirmed:true};
  // Grade macro legada (61,8–76,4%) e zona de defesa usada pelos setups: preservadas na perna macro.
  const retreat=[ret.find(z=>z.r===.382).price,ret.find(z=>z.r===.236).price];
  const defense=[Math.min(...retreat),Math.max(...retreat)];
  const min=Math.min(...defense),max=Math.max(...defense),price=c.at(-1).c;
  const gaps=fibogaps(c,dir),relevantGap=gaps.slice().reverse().find(x=>x.low<=max&&x.high>=min)||null;
  const gapZone=relevantGap?[round(Math.max(min,relevantGap.low)),round(Math.min(max,relevantGap.high))]:null;
  const expansion=(price-a.p)*dir/length;
  // Retração e projeção da estrutura selecionada (fórmulas: B−(B−A)·r e C+(B−A)·r, espelhadas na baixa).
  const anchorsFor=leg=>{
   const {from,to,life}=leg;
   return {
    A:{index:from.i,time:c[from.i]?.t??null,price:round(from.p),wick:dir===1?'low':'high'},
    B:{index:to.i,time:c[to.i]?.t??null,price:round(to.p),wick:dir===1?'high':'low'},
    C:life.cIdx>=0?{index:life.cIdx,time:c[life.cIdx]?.t??null,price:round(life.cPrice),wick:dir===1?'low':'high'}:null
   };
  };
  const retracementFor=(leg,scale)=>{
   const {A:anchorA,B:anchorB,C:anchorC}=anchorsFor(leg);
   const sb=leg.to,sl=leg.length;
   const retLevels=[0,...FIB_RET_LEVELS,1].map(ratio=>({
    ratio,label:(ratio*100).toFixed(1).replace('.',',')+'%',
    price:round(Math.max(floor,sb.p-dir*sl*ratio))
   }));
   const p618=retLevels.find(x=>x.ratio===.618)?.price;
   const p786=retLevels.find(x=>x.ratio===.786)?.price;
   const defZone786=valid(p618)&&valid(p786)?[Math.min(p618,p786),Math.max(p618,p786)]:[min,max];
   const depthPct=anchorC?round(((sb.p-anchorC.price)*dir/sl)*100,1):null;
   return {
    direction:dir===1?'alta':'baixa',
    anchors:{A:anchorA,B:anchorB,C:anchorC},
    levels:retLevels,
    defenseZone:defZone786,
    inDefenseZone:price>=defZone786[0]&&price<=defZone786[1],
    depthPct,
    originRespected:true,
    scale:scale
   };
  };
  const retracement=retracementFor(best,best===macro?'macro':'operacional');
  const structuralRetracement=best===macro?retracement:retracementFor(macro,'macro');
  const {A:anchorA,B:anchorB,C:anchorC}=retracement.anchors;
  const sa=best.from,sl=best.length,L=best.life,brokenB=L.breakIdx>=0;
  const projRatios=L.hits.includes(1.618)?[...FIB_PROJ,2,2.618]:FIB_PROJ;
  const projLevels=anchorC?projRatios.map(ratio=>({
   ratio,label:(ratio*100).toFixed(1).replace(',0','').replace('.',',')+'%',
   price:round(Math.max(floor,anchorC.price+dir*sl*ratio)),
   hit:L.hits.includes(ratio)
  })):[];
  const status=!anchorC?'aguardando_c':['potencial','em_correcao','em_formacao'].includes(L.status)?'potencial':L.status==='confirmada'?'confirmada':L.status;
  const projection={
   ready:!!anchorC,
   confirmed:brokenB,
   status,
   lifecycle:L.status,
   pivotState:!anchorC?'sem_c':brokenB?'confirmado':'em_formacao',
   direction:dir===1?'alta':'baixa',
   anchors:{A:anchorA,B:anchorB,C:anchorC},
   legAmplitude:round(sl),
   levels:projLevels,
   targetsHit:L.hits,targetsPending:L.pending,
   invalidation:{projection:anchorC?anchorC.price:null,structure:round(sa.p),lostC:L.lostC,lostA:L.lostAAfter},
   scale:retracement.scale,
   operationalActive:ATIVA.has(L.status),
   note:ATIVA.has(L.status)?null:L.status==='concluida'?'Projeção concluída: objetivos principais já alcançados; aguardando a próxima estrutura confirmada.':'Estrutura sem projeção vigente; aguardando a próxima estrutura confirmada.'
  };
  const resumo=x=>x?{A:round(x.from.p),B:round(x.to.p),C:x.cPrice===null?null:round(x.cPrice),indexA:x.from.i,indexB:x.to.i,
   amplitude:round(x.length),atrUnits:x.atrUnits===null?null:round(x.atrUnits,1),status:x.life.status,hits:x.life.hits,pending:x.life.pending}:null;
  return {zone:price>=min&&price<=max,cluster:false,clusters:[],
   fibogap:relevantGap!==null,gapZone,segments:[segment,micro],levels,
   macroConfirmed:true,macroSpan:window,anchor:{from:a.p,to:b.p,fromIndex:a.i,toIndex:b.i},
   expansion:round(expansion,3),exhausted:expansion>=1.414&&expansion<=1.618,
   defense:[min,max],defenseRetracement:[.618,.764],negativeBase:negatives,stopTolerance:negatives.find(z=>z.r===-.118)?.price,
   files:defense.map(z=>round(z)),retracement,structuralRetracement,projection,
   structures:{macro:resumo(macro),intermediaria:resumo(intermediaria),operacional:resumo(operacional)},
   metodos:{macro:'perna_macro',operacional:'perna_recente',segments0:'perna_macro',retracement:'perna_recente',structuralRetracement:'perna_macro',projection:'perna_recente',convencaoExtensao:'A + dir·|B−A|·r (equivale a B + dir·|B−A|·(r−1))'}};
 }

 function turn4(c,dir,zone){
  if(c.length<8)return {armed:false,confirmed:false,cisd:false};
  // Candidato central + duas barras posteriores fechadas: nenhum pivô futuro é presumido.
  const i=c.length-3,ref=c[i],left=c[i-1],right=c[i+1],last=c.at(-1);
  const local=dir===1?ref.l<left.l&&ref.l<=right.l:ref.h>left.h&&ref.h>=right.h;
  const reference=dir===1?Math.max(ref.h,right.h):Math.min(ref.l,right.l);
  const confirmed=local&&zone&&(dir===1?last.c>reference:last.c<reference);
  const previous=c.slice(-9,-3),internal=dir===1?Math.max(...previous.map(x=>x.h)):Math.min(...previous.map(x=>x.l));
  return {armed:!!(local&&zone),confirmed,cisd:confirmed&&(dir===1?last.c>internal:last.c<internal),reference:round(reference)};
 }
 function analyzeDow(c,sw){
  const turns=Array.isArray(sw)&&sw.length?sw:swings(c);
  const annotated=[];
  let prevH=null,prevL=null;
  for(const pt of turns){
   let tag=null;
   if(pt.d===1){
    tag=prevH===null?'H':pt.p>prevH.p?'HH':'LH';
    prevH=pt;
   }else{
    tag=prevL===null?'L':pt.p>prevL.p?'HL':'LL';
    prevL=pt;
   }
   annotated.push({i:pt.i,t:pt.t??c[pt.i]?.t??null,p:round(pt.p),d:pt.d,tag});
  }
  const highs=annotated.filter(x=>x.d===1),lows=annotated.filter(x=>x.d===-1);
  const lastH=highs.at(-1)||null,prevHigh=highs.at(-2)||null;
  const lastL=lows.at(-1)||null,prevLow=lows.at(-2)||null;
  let primaryTrend='indefinida';
  if(lastH&&prevHigh&&lastL&&prevLow){
   if(lastH.p>prevHigh.p&&lastL.p>prevLow.p)primaryTrend='alta';
   else if(lastH.p<prevHigh.p&&lastL.p<prevLow.p)primaryTrend='baixa';
   else primaryTrend='lateral';
  }
  const recent4=annotated.slice(-4);
  const rHighs=recent4.filter(x=>x.d===1),rLows=recent4.filter(x=>x.d===-1);
  let secondaryTrend=primaryTrend;
  if(rHighs.length>=2&&rLows.length>=2){
   if(rHighs[1].p>rHighs[0].p&&rLows[1].p>rLows[0].p)secondaryTrend='alta';
   else if(rHighs[1].p<rHighs[0].p&&rLows[1].p<rLows[0].p)secondaryTrend='baixa';
   else secondaryTrend='lateral';
  }
  const close=c.at(-1)?.c??null;
  const reversalPivot=primaryTrend==='alta'?lastL:primaryTrend==='baixa'?lastH:null;
  const brokenByClose=!!(reversalPivot&&valid(close)&&(primaryTrend==='alta'?close<reversalPivot.p:close>reversalPivot.p));
  // Manual v1.6 §9 (Dow Theory): volume deve expandir na direção dominante e contrair nas reações
  let volumeConfirmaTendencia=null;
  if((primaryTrend==='alta'||primaryTrend==='baixa')&&c.length>=20){
   const recentBars=c.slice(-40);
   const favor=[],contra=[];
   for(let k=1;k<recentBars.length;k++){
    const v=recentBars[k].v;
    if(!(valid(v)&&v>0))continue;
    const upBar=recentBars[k].c>recentBars[k-1].c,dnBar=recentBars[k].c<recentBars[k-1].c;
    if(primaryTrend==='alta'){if(upBar)favor.push(v);else if(dnBar)contra.push(v);}
    else{if(dnBar)favor.push(v);else if(upBar)contra.push(v);}
   }
   if(favor.length>=3&&contra.length>=3)volumeConfirmaTendencia=mean(favor)>mean(contra);
  }
  return {
   primaryTrend,secondaryTrend,
   lastHigh:lastH,lastLow:lastL,
   reversalPivot:reversalPivot?{price:reversalPivot.p,index:reversalPivot.i,time:reversalPivot.t,tag:reversalPivot.tag}:null,
   brokenByClose,
   volumeConfirmaTendencia,
   notaIntermercados:'Confirmação clássica de Dow exige índices representativos comparáveis (ação × ADR não substitui confirmação entre índices)',
   sequence:annotated.slice(-6)
  };
 }
 function classifyLeg(c,fromIdx,toIdx,atr14){
  if(!Array.isArray(c)||fromIdx<0||toIdx<=fromIdx||toIdx>=c.length)return {kind:'indefinido',bars:0,amplitude:null,amplitudeAtr:null,netDisplacement:null,efficiency:null,overlapRatio:null,direction:0};
  const slice=c.slice(fromIdx,toIdx+1);
  const start=slice[0],end=slice.at(-1);
  const direction=end.c>=start.c?1:-1;
  const hi=Math.max(...slice.map(x=>x.h)),lo=Math.min(...slice.map(x=>x.l));
  const amplitude=hi-lo;
  const amplitudeAtr=valid(atr14)&&atr14>0?amplitude/atr14:null;
  const netDisplacement=Math.abs(end.c-start.c);
  let path=0,overlaps=0;
  for(let i=1;i<slice.length;i++){
   path+=Math.abs(slice[i].c-slice[i-1].c);
   if(Math.min(slice[i].h,slice[i-1].h)>=Math.max(slice[i].l,slice[i-1].l))overlaps++;
  }
  const efficiency=path>0?netDisplacement/path:0;
  const overlapRatio=slice.length>1?overlaps/(slice.length-1):1;
  let kind='indefinido';
  if(valid(amplitudeAtr)&&amplitudeAtr>=2.0&&efficiency>=0.45&&overlapRatio<=0.65)kind='impulso';
  else if(efficiency<0.45||overlapRatio>0.65||(valid(amplitudeAtr)&&amplitudeAtr<1.5))kind='correcao';
  return {
   kind,direction,bars:slice.length,
   fromIndex:fromIdx,toIndex:toIdx,
   amplitude:round(amplitude),amplitudeAtr:round(amplitudeAtr,2),
   netDisplacement:round(netDisplacement),
   efficiency:round(efficiency,3),
   overlapRatio:round(overlapRatio,3)
  };
 }
 function analyzeImpulseCorrection(c,sw,dir,atr14,fibObj){
  const anchorA=fibObj?.retracement?.anchors?.A,anchorB=fibObj?.retracement?.anchors?.B,anchorC=fibObj?.retracement?.anchors?.C;
  const dominantLeg=anchorA&&anchorB?classifyLeg(c,anchorA.index,anchorB.index,atr14):{kind:'indefinido',bars:0};
  const currentStart=anchorB?anchorB.index:Math.max(0,c.length-15);
  const currentLeg=classifyLeg(c,currentStart,c.length-1,atr14);
  const last=c.at(-1);
  // Retomada por fechamento: fechamento além do pivô de correção na direção da perna dominante.
  let refPrice=null,confirmed=false;
  if(anchorB&&anchorC&&anchorC.index<c.length-1){
   const postC=c.slice(anchorC.index,c.length-1);
   if(postC.length){
    refPrice=dir===1?Math.max(...postC.map(x=>x.h)):Math.min(...postC.map(x=>x.l));
    confirmed=valid(last?.c)&&(dir===1?last.c>refPrice:last.c<refPrice);
   }
  }else if(c.length>=5){
   const prevBars=c.slice(-5,-1);
   refPrice=dir===1?Math.max(...prevBars.map(x=>x.h)):Math.min(...prevBars.map(x=>x.l));
   confirmed=valid(last?.c)&&(dir===1?last.c>refPrice:last.c<refPrice);
  }
  const phase=confirmed?'retomada':currentLeg.kind!=='indefinido'?currentLeg.kind:dominantLeg.kind;
  return {
   dominantLeg,currentLeg,phase,
   resumption:{
    confirmed,
    direction:dir===1?'alta':'baixa',
    referencePrice:round(refPrice),
    closePrice:round(last?.c),
    status:confirmed?'Retomada confirmada por fechamento':'Aguardando fechamento de confirmação'
   }
  };
 }
 function elliott(sw,dir){
  // Contagem conservadora: sempre hipótese com alternativa explícita ou indefinição.
  const s=sw.filter(x=>x.d===dir||x.d===-dir).slice(-9);
  if(s.length>=4){
   const q=s.slice(-4),p=q.map(x=>x.p),d=q.map(x=>x.d);
   const abc=dir===1?
    d[0]===1&&d[1]===-1&&d[2]===1&&d[3]===-1&&p[2]<p[0]&&p[3]<p[1]:
    d[0]===-1&&d[1]===1&&d[2]===-1&&d[3]===1&&p[2]>p[0]&&p[3]>p[1];
   if(abc)return {
    label:'Possível correção A-B-C',valid:false,correction:true,indefinido:false,
    reason:'Três movimentos corretivos alternados; rompimento ainda exige confirmação',
    gapNoTrecho:q.some(x=>x&&x.gap),
    hipotesePrincipal:'Estrutura corretiva A-B-C em desenvolvimento ou conclusão'+(q.some(x=>x&&x.gap)?' (⚠ gap real no trecho)':''),
    hipoteseAlternativa:'Início de nova perna contra a direção anterior se perder a zona de defesa',
    invalidacao:round(p[0]),
    ondas:q.map((x,idx)=>({onda:['0','A','B','C'][idx],i:x.i,p:round(x.p),d:x.d}))
   };
  }
  if(s.length<6)return {
   label:'Indeterminada',valid:false,indefinido:true,reason:'Pivôs insuficientes',
   hipotesePrincipal:'Indefinida — sequência insuficiente de pivôs confirmados',
   hipoteseAlternativa:'Aguardar formação de novos pivôs fechados',
   grau:null,diretrizes:null,
   invalidacao:null,ondas:[]
  };
  const a=s.slice(-6);
  if(a.some((p,i)=>i>0&&p.d===a[i-1].d))return {
   label:'Indeterminada',valid:false,indefinido:true,reason:'Alternância ausente',
   hipotesePrincipal:'Indefinida — sem alternância clara de topos e fundos',
   hipoteseAlternativa:'Estrutura lateral complexa',
   grau:null,diretrizes:null,
   invalidacao:null,ondas:[]
  };
  const p=a.map(x=>x.p),sign=dir,one=Math.abs(p[1]-p[0]),two=Math.abs(p[2]-p[1]),three=Math.abs(p[3]-p[2]),five=Math.abs(p[5]-p[4]);
  const rule2=(p[2]-p[0])*sign>0,rule3=three>=Math.min(one,five),rule4=(p[4]-p[1])*sign>0;
  const ondas=a.map((x,idx)=>({onda:['0','1','2','3','4','5'][idx],i:x.i,p:round(x.p),d:x.d}));
  const regras={onda2Valida:rule2,onda3NaoMenor:rule3,onda4SemSobreposicao:rule4};
  // Manual v1.6 §10: grau da onda (extensão temporal) e diretrizes de Fibonacci (retração Onda 2 e extensão Onda 3)
  const spanBarras=Math.max(0,(a[5].i||0)-(a[0].i||0));
  const grau=spanBarras>=120?'primario':spanBarras>=40?'intermediario':'curto';
  const retracaoOnda2Pct=one>0?round((two/one)*100,1):null;
  const extensaoOnda3=one>0?round(three/one,2):null;
  const diretrizes={
   retracaoOnda2Pct,
   extensaoOnda3,
   nota:'Diretrizes de Fibonacci (ex.: Onda 2 ~50%-61,8% da Onda 1; Onda 3 ~1,618x Onda 1) são referenciais, não regras rígidas.'
  };
  if(rule2&&rule3&&rule4){
   return {
    label:'Possível impulso 1-2-3-4-5',valid:true,indefinido:false,
    reason:'Regras clássicas mínimas verificadas; contagem alternativa possível',
    hipotesePrincipal:'Ciclo impulsivo 1-2-3-4-5 na direção dominante',
    hipoteseAlternativa:'Movimento corretivo estendido (A-B-C) caso a onda 5 falhe em sustentar rompimento',
    grau,diretrizes,
    regras,invalidacao:round(p[4]),ondas
   };
  }
  return {
   label:'Contagem invalidada',valid:false,indefinido:true,
   reason:'Onda 2, onda 3 ou sobreposição da onda 4',
   hipotesePrincipal:'Indefinida — regras de impulso invalidadas (sobreposição ou proporção)',
   hipoteseAlternativa:'Estrutura corretiva complexa ou diagonal; aguardar definição de pivô',
   grau,diretrizes,
   regras,invalidacao:round(p[0]),ondas
  };
 }
 function vcpDetail(c){
  if(!Array.isArray(c)||c.length<61)return {confirmed:false,classic:false,progressive:false,tightFinal:false,volumeDryUp:false,contractions:[],pivot:null,stop:null,riskPct:null,distPivoPct:null,estendidoAcimaPivo:false,squat:false,reason:'Histórico insuficiente (<61 barras)'};
  // 1) Bloco clássico (3 janelas fechadas de 20 barras anteriores ao candle atual)
  const blocks=[c.slice(-61,-41),c.slice(-41,-21),c.slice(-21,-1)];
  const widths=blocks.map(x=>(Math.max(...x.map(v=>v.h))-Math.min(...x.map(v=>v.l)))/Math.max(.01,mean(x.map(v=>v.c))));
  const vols=blocks.map(x=>mean(x.map(v=>v.v)));
  const classic=widths[0]>widths[1]&&widths[1]>widths[2]&&widths[2]<=0.15&&vols[0]>vols[1]&&vols[1]>vols[2];
  // 2) Contrações estruturais T1 -> T2 -> T3 (base 55 barras antes do candle atual)
  const base=c.slice(-56,-1);
  const segs=[base.slice(0,22),base.slice(22,40),base.slice(40)];
  const contractions=segs.map((seg,idx)=>{
   const hi=Math.max(...seg.map(v=>v.h)),lo=Math.min(...seg.map(v=>v.l));
   const depthPct=hi>0?round((1-lo/hi)*100,2):null;
   const volAvg=round(mean(seg.map(v=>v.v)),0);
   return {stage:'T'+(idx+1),high:round(hi),low:round(lo),depthPct,volAvg,bars:seg.length};
  });
  const progressive=contractions.every(x=>x.depthPct!==null)&&contractions[0].depthPct>contractions[1].depthPct&&contractions[1].depthPct>contractions[2].depthPct;
  const tightFinal=contractions[2].depthPct!==null&&contractions[2].depthPct<=12;
  const volumeDryUp=contractions[0].volAvg>0&&contractions[2].volAvg<contractions[0].volAvg*0.85&&contractions[2].volAvg<=contractions[1].volAvg;
  const pivot=contractions[2].high,stop=contractions[2].low;
  const riskPct=pivot>0&&stop>0&&pivot>stop?round((pivot-stop)/pivot*100,2):null;
  const last=c.at(-1),rangeLast=last.h-last.l;
  // Manual v1.6 §31.3: distância percentual ao pivô e trava de ativo estendido (>5% acima do pivô)
  const distPivoPct=pivot>0?round((last.c-pivot)/pivot*100,2):null;
  const estendidoAcimaPivo=Boolean(pivot>0&&last.c>pivot*1.05);
  const squat=Boolean(pivot&&last.h>pivot&&rangeLast>0&&((last.c-last.l)/rangeLast)<0.45);
  // C2: Squat (falso rompimento) SEMPRE bloqueia a confirmação, seja classic ou progressive.
  const confirmed=Boolean(!squat&&(classic||(progressive&&tightFinal&&volumeDryUp)));
  return {
   confirmed,classic,progressive,tightFinal,volumeDryUp,
   contractions,pivot,stop,riskPct,distPivoPct,estendidoAcimaPivo,squat,
   reason:squat?'Squat / falso rompimento no fechamento':confirmed?'VCP confirmado com contração progressiva e secagem de volume':'Sem contração progressiva de volatilidade e volume'
  };
 }
 function vcp(c){return vcpDetail(c).confirmed;}
 function boll(c){
  if(!Array.isArray(c)||c.length<60)return {squeeze:false,breakout:false,middle:null,upper:null,lower:null,percentB:null,bandWidth:null,bandWidthPct:null,squeezeClassic:false,breakoutDir:null,walkingTheBands:null};
  const closes20=c.slice(-20).map(x=>x.c);
  const mid=mean(closes20),sd=std(closes20);
  const upper=mid+2*sd,lower=mid-2*sd;
  const lastC=c.at(-1).c;
  const bandRange=upper-lower;
  const percentB=bandRange>0?round((lastC-lower)/bandRange,4):0.5;
  const bandWidth=mid>0?round(bandRange/mid,4):0;
  // BandWidth histórico (até 126 barras ≈ 6 meses) para percentil clássico de Bollinger (Manual v1.6 §11)
  const lookback=Math.min(126,c.length-20);
  const bwHist=[];
  for(let k=c.length-lookback;k<=c.length;k++){
   const win=c.slice(k-20,k).map(x=>x.c);
   const m=mean(win),s=std(win);
   if(m>0)bwHist.push((4*s)/m);
  }
  const belowCount=bwHist.filter(v=>v<=bandWidth).length;
  const bandWidthPct=bwHist.length?round((belowCount/bwHist.length)*100,1):null;
  const squeezeClassic=bandWidthPct!==null&&bandWidthPct<=15;
  // Compatibilidade preservada com squeeze/breakout originais
  const recent=mid>0?sd/mid:0;
  const prevWin=c.slice(-60,-40).map(x=>x.c);
  const prev=mean(prevWin)>0?std(prevWin)/mean(prevWin):0;
  const squeeze=recent<prev*.65;
  const breakout=squeeze&&Math.abs(lastC-mid)>sd*2;
  const breakoutDir=lastC>upper?'alta':lastC<lower?'baixa':null;
  // Walking the Bands: pelo menos 3 dos últimos 4 fechamentos no quintil extremo (>=0.80 alta ou <=0.20 baixa)
  let upWalk=0,dnWalk=0;
  for(let idx=Math.max(20,c.length-4);idx<c.length;idx++){
   const w=c.slice(idx-19,idx+1).map(x=>x.c);
   const m=mean(w),s=std(w),rg=4*s;
   if(rg>0){
    const pb=(c[idx].c-(m-2*s))/rg;
    if(pb>=0.8)upWalk++;
    if(pb<=0.2)dnWalk++;
   }
  }
  const walkingTheBands=upWalk>=3?'alta':dnWalk>=3?'baixa':null;
  return {
   squeeze,breakout,
   middle:round(mid),upper:round(upper),lower:round(lower),
   percentB,bandWidth,bandWidthPct,squeezeClassic,breakoutDir,walkingTheBands
  };
 }
 function aggregateWeekly(daily){
  const buckets=new Map();
  for(const x of normalize(daily)){const dt=new Date(x.t),day=dt.getUTCDay(),date=new Date(x.t-(day+6)%7*86400000).toISOString().slice(0,10);const prev=buckets.get(date);if(!prev)buckets.set(date,{...x});else{prev.h=Math.max(prev.h,x.h);prev.l=Math.min(prev.l,x.l);prev.c=x.c;prev.t=x.t;prev.v+=x.v}}
  return [...buckets.values()];
 }
 function aggregateMonthly(daily){
  const buckets=new Map();
  for(const x of normalize(daily)){const ym=new Date(x.t).toISOString().slice(0,7);const prev=buckets.get(ym);if(!prev)buckets.set(ym,{...x});else{prev.h=Math.max(prev.h,x.h);prev.l=Math.min(prev.l,x.l);prev.c=x.c;prev.t=x.t;prev.v+=x.v}}
  return [...buckets.values()];
 }
 function frameSummary(bars,fastN,slowN,extraN){
  if(!bars||bars.length<fastN)return {available:false,bars:bars?.length||0,close:null,trend:'indefinida',medias:{},dow:null};
  const close=bars.at(-1).c,fast=sma(bars,fastN),slow=bars.length>=slowN?sma(bars,slowN):null,extra=extraN&&bars.length>=extraN?sma(bars,extraN):null;
  const dow=analyzeDow(bars,swings(bars));
  let trend=dow.primaryTrend;
  if(trend==='indefinida'||trend==='lateral'){
   if(valid(fast)&&valid(slow)){
    if(close>fast&&fast>slow)trend='alta';
    else if(close<fast&&fast<slow)trend='baixa';
    else trend='lateral';
   }else if(valid(fast)){
    trend=close>fast?'alta':close<fast?'baixa':'lateral';
   }
  }
  const medias={};
  medias['mm'+fastN]=round(fast);
  if(valid(slow))medias['mm'+slowN]=round(slow);
  if(extraN&&valid(extra))medias['mm'+extraN]=round(extra);
  return {
   available:true,bars:bars.length,close:round(close),trend,
   aboveFast:valid(fast)?close>fast:null,
   aboveSlow:valid(slow)?close>slow:null,
   medias,dow:{primaryTrend:dow.primaryTrend,secondaryTrend:dow.secondaryTrend,reversalPivot:dow.reversalPivot},
   trendDow:dow.primaryTrend,trendMetodo:(dow.primaryTrend==='alta'||dow.primaryTrend==='baixa')?'dow':'dow+médias (fallback do Técnico: Dow lateral/indefinido decide por preço×médias)'
  };
 }
 function fractality(dailyInput,opts={}){
  const daily=normalize(dailyInput);
  const weekly=opts.weekly?normalize(opts.weekly):aggregateWeekly(daily);
  const monthly=opts.monthly?normalize(opts.monthly):aggregateMonthly(daily);
  const diario=frameSummary(daily,20,50,200);
  const semanal=frameSummary(weekly,10,40,null);
  const mensal=frameSummary(monthly,10,20,null);
  const frames=[mensal,semanal,diario].filter(f=>f.available);
  const up=frames.filter(f=>f.trend==='alta').length;
  const down=frames.filter(f=>f.trend==='baixa').length;
  let alignment='insuficiente';
  if(frames.length>=2){
   if(up===frames.length)alignment='alinhado_alta';
   else if(down===frames.length)alignment='alinhado_baixa';
   else alignment='misto';
  }
  const alignedCount=Math.max(up,down);
  const summary=alignment==='alinhado_alta'?'Mensal, semanal e diário alinhados em alta':
   alignment==='alinhado_baixa'?'Mensal, semanal e diário alinhados em baixa':
   alignment==='misto'?`Fractalidade mista (Mensal: ${mensal.trend}, Semanal: ${semanal.trend}, Diário (Dow + médias do Técnico): ${diario.trend})`:
   'Histórico insuficiente para fractalidade completa';
  return {mensal,semanal,diario,alignment,alignedCount,totalAvailable:frames.length,summary};
 }
 function trendTemplate(input,dir=1,rs=null,vcpPass=false,opts={}){
  const isNumArr=Array.isArray(input)&&input.length>0&&typeof input[0]==='number';
  const c=isNumArr?input.map((v,idx)=>({t:idx,o:v,h:v,l:v,c:v,v:0})):(Array.isArray(input)?input:[]);
  const priceMode=isNumArr?'closes_apenas':(opts.intradayLastBar?'ohlcv_intraday_ultimo':'ohlcv_fechado');
  const rsScope=opts.rsScope||'universo_fixo_proxy';
  if(c.length<252)return {score:null,checks:[],checks7:[],hi:null,lo:null,s200a:null,missing:['Histórico de 252 barras diárias'],
   vcpConfirmado:vcpPass===true,priceMode,rsScope,nota:'Histórico insuficiente (<252 barras) para Trend Template 8/8'};
  const p=c.at(-1).c,s50=sma(c,50),s150=sma(c,150),s200=sma(c,200),old=sma(c,200,c.length-21),hi=Math.max(...c.slice(-252).map(x=>x.h)),lo=Math.min(...c.slice(-252).map(x=>x.l));
  const rsValid=rs!==null&&Number.isFinite(Number(rs));
  const rsVal=rsValid?Number(rs):null;
  const checks=dir===1?[p>s50,s50>s150,s150>s200,p>s200,s200>old,p>=lo*1.3,p>=hi*.75,rsVal!==null&&rsVal>=70]:
    [p<s50,s50<s150,s150<s200,p<s200,s200<old,p<=hi/1.3,p<=lo*1.25,rsVal!==null&&rsVal<=30];
  // Ordem padrão Minervini 7 critérios de preço/médias (para consumidores como Swing/Scanner)
  const checks7=dir===1?[p>s150&&p>s200,s150>s200,s200>old,s50>s150&&s50>s200,p>s50,lo>0&&p>=lo*1.3,hi>0&&p>=hi*.75]:
    [p<s150&&p<s200,s150<s200,s200<old,s50<s150&&s50<s200,p<s50,hi>0&&p<=hi/1.3,lo>0&&p<=lo*1.25];
  return {score:checks.filter(Boolean).length,checks,checks7,hi,lo,s200a:old,missing:rsVal===null?['RS Rating cross-sectional não validado']:[],
   vcpConfirmado:vcpPass===true,priceMode,rsScope,nota:'Trend Template 8/8 independente do VCP; RS é percentil proxy ('+rsScope+')'};
 }
 function passTemplate(c,dir,rs,vcpPass){
  return trendTemplate(c,dir,rs,vcpPass,{rsScope:'universo_fixo_proxy'});
 }
 // Cenário de custos exclusivamente ilustrativo. Sem book, NÃO é spread executável.
 // Valores por ida+volta em bps; não simula impostos nem impacto real.
 function costScenario(market){
  const m=String(market||'').toUpperCase();
  const fees=m==='BR'?8:m==='US'?2:m==='CRYPTO'?20:null;
  if(fees===null)return null;
  const spread=m==='BR'?10:m==='US'?8:10,slippage=m==='BR'?12:m==='US'?12:20;
  return {market:m,feesBps:fees,spreadBps:spread,slippageBps:slippage,
   roundTripBps:fees+spread+slippage,verified:false,
   label:'Estimativa de cenário, não spread/book observado; sem tributos ou impacto de mercado'};
 }
 function riskNet(plan,dir,market){
  const fees=costScenario(market),p=plan||{},entry=p.entry,stop=p.stop,target=p.target2a;
  if(!fees||![entry,stop,target].every(x=>Number.isFinite(x)&&x>0)||![-1,1].includes(dir))return null;
  const grossRisk=(entry-stop)*dir,grossReward=(target-entry)*dir;
  if(grossRisk<=0||grossReward<=0)return null;
  const cost=entry*fees.roundTripBps/10000;
  const netRisk=grossRisk+cost,netReward=grossReward-cost;
  return {...fees,costPerUnit:round(cost,5),netRisk:round(netRisk,5),
   netReward:round(netReward,5),rrNet:netReward>0?round(netReward/netRisk,2):null};
 }
 function walkForward(raw,opts={}){
  // v1445: opts.janela (250 a 500 decisões) e opts.incluirTrades servem ao Laboratório de estratégias; sem eles, nada muda.
  const jan=Math.min(500,Math.max(250,Math.floor(Number(opts.janela)||250))),
   c=normalize(raw).slice(-Math.max(800,jan+262)),market=String(opts.market||'').toUpperCase(),
   tf=String(opts.tf||'1d'),costs=costScenario(market),hold=10;
  const setups=['pisani','minervini','fibonaccing','elliott'];
  const empty=(reason)=>Object.fromEntries(setups.map(k=>[k,{status:'não comprovado',trades:0,
    winRate:null,payoff:null,expectancyR:null,reason}]));
  if(!costs)return {method:'walk-forward-next-open-v1',bars:c.length,setups:empty('Mercado sem custo estimado'),costs:null};
  if(c.length<263)return {method:'walk-forward-next-open-v1',bars:c.length,
   setups:empty('Exige 252 barras de aquecimento e 11 barras posteriores; 250 isoladas não bastam'),costs};
  // A janela histórica de decisão ocupa no máximo os 250 candles finais; nunca usa candles futuros no indicador.
  const start=Math.max(251,c.length-jan),last=c.length-hold-1;
  const trades=Object.fromEntries(setups.map(x=>[x,[]])),lastExit=Object.fromEntries(setups.map(x=>[x,-1]));
  const rsHistory=opts.rsHistory&&typeof opts.rsHistory==='object'?opts.rsHistory:{};
  for(let i=start;i<=last;i++){
   const past=c.slice(0,i+1);
   const historicRs=Number.isInteger(rsHistory[c[i].t])?rsHistory[c[i].t]:null;
   const weekly=aggregateWeekly(past);
   const both=examine(past,{tf,daily:past,higher:weekly,rs:historicRs,market});
   for(const [dir,x] of [[1,both.buy],[-1,both.sell]]){
    if(!x.valid||!x.plan)continue;
    const signals={
     pisani:evaluateStrategySignal('pisani',x,{dir}).matched,
     minervini:historicRs!==null&&evaluateStrategySignal('minervini',x,{dir}).matched,
     fibonaccing:evaluateStrategySignal('fibonaccing',x,{dir}).matched,
     elliott:evaluateStrategySignal('elliott',x,{dir}).matched
    };
    for(const key of setups){
     if(!signals[key]||i<=lastExit[key])continue;
     const stop=x.plan.stop,target=x.plan.target2a,entry=c[i+1].o;
     if(![stop,target,entry].every(z=>Number.isFinite(z)&&z>0)||
       (entry-stop)*dir<=0||(target-entry)*dir<=0)continue;
     let exitPrice=null,exitIndex=null,trigger='prazo';
     for(let j=i+1;j<=i+hold;j++){
      const q=c[j];
      // Stop primeiro: em barra que alcança stop e alvo, considerar sempre o pior caso.
      if((q.o-stop)*dir<=0){exitPrice=q.o;exitIndex=j;trigger='gap stop';break}
      const stopHit=dir===1?q.l<=stop:q.h>=stop;
      const targetHit=dir===1?q.h>=target:q.l<=target;
      if(stopHit){exitPrice=stop;exitIndex=j;trigger='stop';break}
      if(targetHit){exitPrice=target;exitIndex=j;trigger='alvo';break}
     }
     if(exitPrice===null){exitIndex=i+hold;exitPrice=c[exitIndex].c}
     const cost=entry*costs.roundTripBps/10000,
      risk=(entry-stop)*dir+cost,pnl=(exitPrice-entry)*dir-cost;
     if(risk<=0)continue;
     trades[key].push({t:c[i].t,entryBar:c[i+1].t,exitBar:c[exitIndex].t,
      direction:dir,r:round(pnl/risk,5),trigger,
      entry:round(entry,6),exit:round(exitPrice,6),ret:round(pnl/entry,6)});
     lastExit[key]=exitIndex;
    }
   }
  }
  // Walk-forward fora da amostra: metade final das decisões, stop-first e custos ilustrativos.
  // 5 trades não constituem amostra robusta. Exigir 30 trades totais + 10 posteriores à divisão.
  const splitTimestamp=c[Math.floor((start+last)/2)]?.t||null;
  const wilson=(wins,n)=>{
   if(n<30)return null;
   const z=1.96,p=wins/n,den=1+z*z/n,center=(p+z*z/(2*n))/den,
    error=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
   return {lower:round(Math.max(0,(center-error)*100),2),upper:round(Math.min(100,(center+error)*100),2)};
  };
  const stats={};
  for(const key of setups){
   const a=trades[key],n=a.length,wins=a.filter(x=>x.r>0),losses=a.filter(x=>x.r<0);
   const holdout=splitTimestamp?a.filter(x=>x.t>=splitTimestamp):[];
   const holdoutWins=holdout.filter(x=>x.r>0).length;
   const meanWin=wins.length?mean(wins.map(x=>x.r)):null;
   const meanLoss=losses.length?Math.abs(mean(losses.map(x=>x.r))):null;
   const grossWin=wins.reduce((acc,x)=>acc+x.r,0),grossLoss=Math.abs(losses.reduce((acc,x)=>acc+x.r,0));
   const profitFactor=grossLoss>0?round(grossWin/grossLoss,2):grossWin>0?9.99:null;
   let eq=0,peak=0,maxDd=0;
   for(const tr of a){eq+=tr.r;if(eq>peak)peak=eq;const dd=peak-eq;if(dd>maxDd)maxDd=dd;}
   const enough=n>=30&&holdout.length>=10,verified=opts.adjustedVerified===true;
   stats[key]={status:!enough?'amostra insuficiente':verified?'exploratório (custos não verificados)':'ajuste corporativo não comprovado',
    trades:n,winRate:enough?round(wins.length/n*100,2):null,
    payoff:enough&&meanWin!==null&&meanLoss>0?round(meanWin/meanLoss,3):null,
    profitFactor:enough?profitFactor:null,
    maxDrawdownR:n>0?round(maxDd,2):null,
    expectancyR:enough?round(mean(a.map(x=>x.r)),4):null,
    confidence95:enough?wilson(wins.length,n):null,
    outOfSample:{trades:holdout.length,winRate:holdout.length>=10?round(holdoutWins/holdout.length*100,2):null,
     expectancyR:holdout.length>=10?round(mean(holdout.map(x=>x.r)),4):null},
    reason:key==='minervini'&&!Object.keys(rsHistory).length?'RS histórico ausente; não reutilizar RS atual (look-ahead)':
     !enough?'Exigir ao menos 30 trades e 10 fora da amostra':
      !verified?'Histórico sem ajuste corporativo certificado; não homologar':'Resultados exploratórios; custos ainda estimados'};
  }
  return {method:'walk-forward-next-open-v1',statsModel:'validation-v774',bars:c.length,
   historyDecisions:Math.max(0,last-start+1),sampleSplitAt:splitTimestamp,
   costs,holdBars:hold,setups:stats,
   ...(opts.incluirTrades===true?{janela:{de:c[start]?.t??null,ate:c.at(-1)?.t??null},trades}:{})};
 }
 /* v1430 — Pivôs clássicos (diário, semanal e mensal) e zona de confluência (pivô + Fibonacci + médias + fluxo).
    PP=(H+L+C)/3; R1=2PP−L; S1=2PP−H; R2=PP+(H−L); S2=PP−(H−L); R3=H+2(PP−L); S3=L−2(H−PP).
    O período em curso usa o período anterior já fechado; nada é estimado. */
 function pivotSet(b){
  if(!b||!(b.h>0)||!(b.l>0)||!(b.c>0)||b.h<b.l)return null;
  const pp=(b.h+b.l+b.c)/3,amp=b.h-b.l,pos=v=>v>0?round(v,2):null;
  return {pp:pos(pp),r1:pos(2*pp-b.l),s1:pos(2*pp-b.h),r2:pos(pp+amp),s2:pos(pp-amp),r3:pos(b.h+2*(pp-b.l)),s3:pos(b.l-2*(b.h-pp)),
   base:{h:round(b.h,2),l:round(b.l,2),c:round(b.c,2),ate:new Date(b.t).toISOString().slice(0,10)}};
 }
 function aggregateDaily(bars){
  const buckets=new Map();
  for(const x of normalize(bars)){const k=new Date(x.t).toISOString().slice(0,10);const prev=buckets.get(k);if(!prev)buckets.set(k,{...x});else{prev.h=Math.max(prev.h,x.h);prev.l=Math.min(prev.l,x.l);prev.c=x.c;prev.t=x.t;prev.v+=x.v}}
  return [...buckets.values()];
 }
 function pivosClassicos(dailyInput){
  const days=aggregateDaily(dailyInput);
  if(days.length<2)return null;
  const last=days.at(-1),dt=new Date(last.t),wd=dt.getUTCDay(),step=wd===5?3:wd===6?2:1,next=new Date(last.t+step*864e5);
  const weeks=aggregateWeekly(days),months=aggregateMonthly(days);
  const semanaFechada=next.getUTCDay()===1,mesFechado=next.toISOString().slice(0,7)!==dt.toISOString().slice(0,7);
  return {diario:pivotSet(last),semanal:pivotSet(semanaFechada?weeks.at(-1):weeks.at(-2)),mensal:pivotSet(mesFechado?months.at(-1):months.at(-2)),
   formula:'PP=(Máx+Mín+Fech)/3 do período anterior fechado'};
 }
 function confluencia(price,dir,atr14,ctx={}){
  if(!(price>0)||!(atr14>0))return null;
  const lv=[],add=(p,nome,fam)=>{if(valid(p)&&p>0&&Math.abs(p/price-1)<=.15)lv.push({p,nome,fam})};
  const tag={diario:'diário',semanal:'semanal',mensal:'mensal'};
  for(const k of Object.keys(tag)){const s=ctx.pivos?.[k];if(!s)continue;for(const n of ['pp','r1','r2','r3','s1','s2','s3'])add(s[n],(n==='pp'?'Pivô':n.toUpperCase())+' '+tag[k],'pivo')}
  for(const x of ctx.fib?.retracement?.levels||[])if(x.ratio>0&&x.ratio<1)add(x.price,'Fibo '+x.label,'fibo');
  for(const x of ctx.fib?.projection?.levels||[])add(x.price,'Projeção '+x.label,'fibo');
  add(ctx.s20,'MM20','media');add(ctx.s50,'MM50','media');add(ctx.s200,'MM200','media');
  add(ctx.vwap20,'VWAP 20','fluxo');add(ctx.poc,'POC','fluxo');
  if(lv.length<2)return null;
  lv.sort((a,b)=>a.p-b.p);
  const tol=Math.max(atr14*.35,price*.004),cands=[];
  for(let i=0;i<lv.length;i++){
   const grp=lv.filter(x=>x.p>=lv[i].p&&x.p<=lv[i].p+tol*2),fams=new Set(grp.map(x=>x.fam));
   if(grp.length<2||fams.size<2)continue;
   const min=grp[0].p,max=grp.at(-1).p;
   cands.push({min,max,centro:(min+max)/2,fontes:grp.map(x=>x.nome),familias:fams.size,score:fams.size*10+grp.length});
  }
  cands.sort((a,b)=>b.score-a.score||a.max-a.min-(b.max-b.min));
  const zonas=[];
  for(const z of cands)if(!zonas.some(o=>z.min<=o.max&&z.max>=o.min))zonas.push(z);
  const fmtZ=z=>z?{min:round(z.min,2),max:round(z.max,2),centro:round(z.centro,2),fontes:z.fontes,familias:z.familias,
   forca:z.familias>=3?'forte':'moderada',lado:z.centro<=price?'suporte':'resistencia',distPct:round((z.centro/price-1)*100,2)}:null;
  const abaixo=zonas.filter(z=>z.centro<=price).sort((a,b)=>b.centro-a.centro),acima=zonas.filter(z=>z.centro>price).sort((a,b)=>a.centro-b.centro);
  const zEntrada=dir===1?abaixo[0]:acima[0],zAlvo=dir===1?acima[0]:abaixo[0];
  let plano=null;
  if(zEntrada){
   const entrada=dir===1?zEntrada.max:zEntrada.min,stop=dir===1?zEntrada.min-atr14*.5:zEntrada.max+atr14*.5;
   const alvoBruto=zAlvo?(dir===1?zAlvo.min:zAlvo.max):null,alvo=alvoBruto!==null&&(alvoBruto-entrada)*dir>0?alvoBruto:null;
   const stopPct=stop>0?(entrada-stop)*dir/entrada*100:null,alvoPct=alvo!==null?(alvo-entrada)*dir/entrada*100:null;
   plano={entrada:round(entrada,2),stop:stop>0?round(stop,2):null,alvo:round(alvo,2),stopPct:round(stopPct,2),alvoPct:round(alvoPct,2),
    retornoPorRisco:stopPct>0&&alvoPct!==null?round(alvoPct/stopPct,2):null,
    noPreco:price>=zEntrada.min-tol&&price<=zEntrada.max+tol};
  }
  const e=fmtZ(zEntrada),a=fmtZ(zAlvo),br=v=>v.toFixed(2).replace('.',',');
  const resumo=e?('Zona '+(e.forca==='forte'?'forte':'moderada')+' de '+(dir===1?'compra':'venda')+' entre '+br(e.min)+' e '+br(e.max)+
   ' ('+e.fontes.join(' + ')+')'+(plano?.noPreco?', com o preço dentro da zona':', a '+br(Math.abs(e.distPct))+'% do preço')+
   (a?'; próxima zona oposta entre '+br(a.min)+' e '+br(a.max):'')+'.')
   :'Sem confluência de ao menos dois tipos de nível '+(dir===1?'abaixo':'acima')+' do preço.';
  return {tolerancia:round(tol,2),entrada:e,alvo:a,plano,zonas:zonas.slice(0,8).map(fmtZ).sort((x,y)=>y.centro-x.centro),resumo};
 }
 /* v1431 — Taxa de acerto da zona de confluência no próprio ativo. Em cada pregão passado monta a zona só com
    dados até aquele fechamento (pivôs do período anterior fechado, MM20/50/200 e VWAP 20), deixa a ordem na borda
    da zona por até 10 pregões e acompanha até 20 pregões: alvo, stop (o stop vale primeiro se os dois caem no
    mesmo candle) ou saída no prazo. Sem sobreposição de operações. Fibonacci e POC ficam de fora do teste. */
 function acertoConfluencia(raw,dir=1,opts={}){
  const c=normalize(raw).slice(-(opts.barras||750)),n=c.length,espera=10,prazo=20,minAmostra=15;
  const vazio=motivo=>({operacoes:0,acertos:0,stops:0,prazo:0,taxaAcerto:null,ganhoMedioPct:null,perdaMediaPct:null,
   resultadoMedioPct:null,vezesORisco:null,intervalo95:null,suficiente:false,motivo});
  if(n<260)return vazio('Histórico curto: são precisos 260 pregões fechados');
  const pre=k=>{const a=[0];for(const x of c)a.push(a.at(-1)+k(x));return a};
  const sc=pre(x=>x.c),spv=pre(x=>(x.h+x.l+x.c)/3*x.v),sv=pre(x=>x.v),at=atrSerie(c);
  const media=(i,m)=>i+1>=m?(sc[i+1]-sc[i+1-m])/m:null,vwap20=i=>{const v=sv[i+1]-sv[Math.max(0,i-19)];return v>0?(spv[i+1]-spv[Math.max(0,i-19)])/v:null};
  const wk=t=>{const d=new Date(t),day=d.getUTCDay();return new Date(t-(day+6)%7*864e5).toISOString().slice(0,10)},mk=t=>new Date(t).toISOString().slice(0,7);
  const agrega=fk=>{const out=[],idx=[];for(let i=0;i<n;i++){const k=fk(c[i].t),last=out.at(-1);if(!last||last.k!==k)out.push({k,h:c[i].h,l:c[i].l,c:c[i].c,t:c[i].t});else{last.h=Math.max(last.h,c[i].h);last.l=Math.min(last.l,c[i].l);last.c=c[i].c;last.t=c[i].t}idx.push(out.length-1)}return {out,idx}};
  const W=agrega(wk),M=agrega(mk),tr=[];
  for(let i=Math.max(210,n-520);i<n-1;){
   const fech=(F,ok)=>{const j=F.idx[i]-(ok?0:1);if(j<0)return null;const b=F.out[j];return ok?b:{...b}};
   const nx=c[i+1].t,semanaOk=wk(nx)!==wk(c[i].t),mesOk=mk(nx)!==mk(c[i].t);
   const pivos={diario:pivotSet(c[i]),semanal:pivotSet(fech(W,semanaOk)),mensal:pivotSet(fech(M,mesOk))};
   const a=at[i],p=c[i].c;
   const cf=a>0?confluencia(p,dir,a,{pivos,s20:media(i,20),s50:media(i,50),s200:media(i,200),vwap20:vwap20(i)}):null,pl=cf?.plano;
   if(!pl||pl.alvo==null||pl.stop==null||Math.abs(p-pl.entrada)>a*2){i++;continue}
   let ent=-1,preco=null;
   for(let j=i+1;j<=Math.min(n-1,i+espera);j++){const q=c[j];if(dir===1?q.l<=pl.entrada:q.h>=pl.entrada){ent=j;preco=dir===1?Math.min(q.o,pl.entrada):Math.max(q.o,pl.entrada);break}}
   if(ent<0){i++;continue}
   const risco=(preco-pl.stop)*dir;
   if(!(risco>0)||(pl.alvo-preco)*dir<=0){i=ent;continue}
   let saida=null,fim=null,tipo='prazo';
   for(let j=ent;j<=Math.min(n-1,ent+prazo);j++){
    const q=c[j],stopOk=dir===1?q.l<=pl.stop:q.h>=pl.stop,alvoOk=j>ent||(dir===1?q.c>=pl.alvo:q.c<=pl.alvo)?(dir===1?q.h>=pl.alvo:q.l<=pl.alvo):false;
    if(stopOk){saida=j>ent&&(q.o-pl.stop)*dir<=0?q.o:pl.stop;fim=j;tipo='stop';break}
    if(alvoOk){saida=pl.alvo;fim=j;tipo='alvo';break}
   }
   if(fim===null){if(ent+prazo>n-1)break;fim=ent+prazo;saida=c[fim].c}
   tr.push({tipo,pct:(saida-preco)*dir/preco*100,vezes:(saida-preco)*dir/risco});
   i=fim+1;
  }
  const ops=tr.length;
  if(!ops)return vazio('Nenhuma vez a zona foi tocada no período testado');
  const ac=tr.filter(x=>x.tipo==='alvo').length,st=tr.filter(x=>x.tipo==='stop').length,ganhos=tr.filter(x=>x.pct>0),perdas=tr.filter(x=>x.pct<0);
  const suficiente=ops>=minAmostra,z=1.96,ph=ac/ops,den=1+z*z/ops,cen=(ph+z*z/(2*ops))/den,err=z*Math.sqrt(ph*(1-ph)/ops+z*z/(4*ops*ops))/den;
  return {operacoes:ops,acertos:ac,stops:st,prazo:ops-ac-st,taxaAcerto:round(ph*100,1),
   ganhoMedioPct:ganhos.length?round(mean(ganhos.map(x=>x.pct)),2):null,perdaMediaPct:perdas.length?round(mean(perdas.map(x=>x.pct)),2):null,
   resultadoMedioPct:round(mean(tr.map(x=>x.pct)),2),vezesORisco:round(mean(tr.map(x=>x.vezes)),2),
   intervalo95:suficiente?{min:round(Math.max(0,cen-err)*100,1),max:round(Math.min(1,cen+err)*100,1)}:null,
   suficiente,motivo:suficiente?null:'Amostra pequena: menos de '+minAmostra+' operações'};
 }
 // v1531: só afirma "candle fechado" quando a última barra foi verificada como fechada: descartada a barra em formação
 // (dropLastForming), declarada fechada pelo chamador (ultimaBarraFechada:true) ou datada antes da sessão corrente.
 // Diário: a barra do dia corrente só vale como fechada depois do fechamento (B3 18:00 BRT, EUA 16:00 ET) quando o motor
 // central está carregado; sem ele, a barra do dia corrente (UTC) é tratada como não verificada.
 function ultimaBarraFechada(last,c,opts){
  if(opts.dropLastForming===true||opts.ultimaBarraFechada===true)return true;
  if(opts.ultimaBarraFechada===false||!last)return false;
  const IC=root.DiarioIndicadoresCentrais;
  try{
   if(IC&&IC.velas){const v=IC.velas(c.map(x=>[x.t,x.o,x.h,x.l,x.c,x.v]),{ativo:opts.ativo||opts.ticker,mercado:opts.market,timeframe:opts.tf||'1d',agora:opts.agora});return !v.parcial}
  }catch(_){}
  const tf=opts.tf||'1d';
  if(tf!=='1d'&&tf!=='1wk'&&tf!=='1mo')return false;
  const agora=opts.agora!==undefined?Number(opts.agora):Date.now();
  return new Date(last.t).toISOString().slice(0,10)<new Date(agora).toISOString().slice(0,10);
 }
 function one(c0,dir=1,opts={}){
  const c=normalize(c0,{closedOnly:opts.closedOnly!==false,dropLastForming:opts.dropLastForming===true}),last=c.at(-1);
  if(!last||c.length<210||c.filter(x=>x.v>0).length<100)return {valid:false,score:null,reason:'Histórico de candles fechados insuficiente (mín. 210 barras, 100 com volume)'};
  const fechadoVerificado=ultimaBarraFechada(last,c,opts);
  const p=last.c,s20=sma(c,20),s50=sma(c,50),s150=sma(c,150),s200=sma(c,200),v20=sma(c,20,c.length-2,'v'),rvol=v20?last.v/v20:null,atr14=atr(c),rsi14=rsi(c),m=macd(c),vol=hvWeek(c,opts.tf||'1d'),o=obv(c);
  const prior=o.slice(-26,-1),macroOBV=dir===1?o.at(-1)>Math.max(...prior):o.at(-1)<Math.min(...prior);
  const sw=swings(c);
  const reversal=sw.filter(x=>x.d===-dir&&x.i<=c.length-3).at(-1);
  // Comparar nível LOCAL somente depois do último fundo/topo confirmado, entre 10 e 15 pregões.
  const begin=Math.max(c.length-16,reversal?.i??0),priorLocal=o.slice(begin,-1);
  const fastOBV=ema(o,9),slowOBV=ema(o,21),oi=o.length-1;
  const obvAligned=dir*(fastOBV[oi]-slowOBV[oi])>0;
  const obvCross=Array.from({length:Math.min(15,oi)},(_,j)=>oi-j).some(i=>
   Number.isFinite(fastOBV[i])&&Number.isFinite(slowOBV[i])&&
   Number.isFinite(fastOBV[i-1])&&Number.isFinite(slowOBV[i-1])&&
   dir*(fastOBV[i]-slowOBV[i])>0&&dir*(fastOBV[i-1]-slowOBV[i-1])<=0);
  const localOBV=priorLocal.length>=10&&priorLocal.length<=15&&obvAligned&&obvCross&&
   (dir===1?o.at(-1)>Math.max(...priorLocal):o.at(-1)<Math.min(...priorLocal));
  const obvConfirmed=macroOBV||localOBV,obvSignal=macroOBV?'OBV ROMPIDO (MACRO)':
   localOBV?'OBV CONFIRMADO (PIVÔ LOCAL)':'OBV NÃO CONFIRMADO',
   fib=fibo(c,dir,sw),turn=turn4(c,dir,fib.zone),vcpInfo=vcpDetail(c),vcpPass=vcpInfo.confirmed;
  const dailyBase=opts.daily?normalize(opts.daily,{closedOnly:opts.closedOnly!==false}):c;
  const high=opts.higher?normalize(opts.higher,{closedOnly:opts.closedOnly!==false}):null;
  const weeklySeries=high&&(opts.tf||'1d')==='1d'?high:aggregateWeekly(dailyBase);
  const sma10w=weeklySeries.length>=10?sma(weeklySeries,10):null;
  const sma40w=weeklySeries.length>=40?sma(weeklySeries,40):null;
  const mtfn=opts.tf==='1d'?20:200,mtf=high?.length>=mtfn?dir*(high.at(-1).c-sma(high,mtfn))>0:null;
  const recent=c.slice(-9,-1),pullback=recent.length>0&&recent.some((x,j)=>{const avg=sma(c,20,c.length-9+j);return Math.abs(x.l-avg)<atr14*1.2||Math.abs(x.h-avg)<atr14*1.2})&&recent.every((x,j)=>{const avg=sma(c,20,c.length-9+j);return dir===1?x.c>=avg:x.c<=avg});
  const pivot=dir===1?Math.max(...recent.map(x=>x.h)):Math.min(...recent.map(x=>x.l));
  const breakout=dir===1?p>pivot:p<pivot,trend=dir===1?p>s20&&p>s200:p<s20&&p<s200;
  const dry=mean(recent.slice(-5).map(x=>x.v))<v20*.85;
  const away=Math.abs(p-s20)/atr14,stretched=away>2.5&&!vcpPass;
  const trap=fib.exhausted?'Esticado':stretched?'Esticado':rvol<=1?'Sem Volume':!obvConfirmed?'OBV Não Confirmou':null;
  const rs=Number.isInteger(opts.rs)?opts.rs:null,template=passTemplate(dailyBase,dir,rs,vcpPass);
  const momentum=(dir===1?rsi14>52:rsi14<48)&&dir*m.hist>0;
  const pillars=[
   {id:'tendencia',name:'Tendência & Estrutura',weight:30,score:mean([trend?1:0,dir*(s50-s150)>0&&dir*(s150-s200)>0?1:0,pullback?1:0,mtf===null?0:mtf?1:0])},
   {id:'momentum',name:'Momentum / OBV / Força Relativa',weight:30,score:mean([obvConfirmed?1:0,rs===null?0:dir===1?rs/99:(99-rs)/99,momentum?1:0,dir*m.value>dir*m.signal?1:0])},
   {id:'volume',name:'Volume & Fluxo',weight:20,score:mean([rvol>1?1:0,dry?1:0])},
   {id:'fibo',name:'Fibonaccing / Volatilidade / Risco',weight:20,score:mean([fib.zone?1:0,fib.cluster?1:0,turn.confirmed&&turn.cisd?1:0,vol>3?1:0])}
  ];
  const rawScore=round(pillars.reduce((a,x)=>a+x.score*x.weight/10,0),1);
  const penalties=[];
  if(fib.exhausted||stretched)penalties.push({label:'Preço esticado / exaustão',delta:-0.8});
  if(rvol!==null&&rvol<0.85)penalties.push({label:'Volume abaixo da média',delta:-0.5});
  if(!obvConfirmed)penalties.push({label:'OBV sem rompimento',delta:-0.4});
  if(mtf===false)penalties.push({label:'Timeframe superior desalinhado',delta:-0.5});
  const score=rawScore;
  const scoreDetail={rawScore,penalties,adjustedScore:round(Math.max(0,Math.min(10,rawScore+penalties.reduce((a,x)=>a+x.delta,0))),1)};
  const entry=turn.confirmed&&turn.reference?turn.reference:pivot,riskBase=Math.max(atr14*.9,p*.005);
  const maxStopDist=Math.min(atr14*3.5,entry*.15);
  const fibDef=dir===1?fib.defense?.[0]:fib.defense?.[1];
  const fibDefOk=Number.isFinite(fibDef)&&fibDef>0&&(entry-fibDef)*dir>0&&Math.abs(entry-fibDef)<=maxStopDist?fibDef:null;
  const stRaw=dir===1?Math.min(p-riskBase,s20-atr14*.4,fibDefOk??p-riskBase):Math.max(p+riskBase,s20+atr14*.4,fibDefOk??p+riskBase);
  const st=Math.abs(entry-stRaw)>maxStopDist?entry-dir*maxStopDist:stRaw;
  const stop=st>0?st:null,risk=stop===null?null:(entry-stop)*dir,
   segments=fib.segments[0]||fib.segments[1],ext=segments?.ext||[],target=r=>ext.find(x=>x.r===r)?.price??null;
  const future=r=>{const pr=target(r);return Number.isFinite(pr)&&pr>0&&(pr-entry)*dir>0?pr:null};
  const rProj=m=>risk>0?Math.max(0.0001,entry+dir*risk*m):null;
  const t1=future(1.11)??rProj(1.2),t2a=future(1.272)??rProj(1.8),t2=future(1.414)??rProj(2.4),t3=future(1.618)??rProj(3.0);
  const rrRef=t2a??t2??t3??t1,rr=risk>0&&rrRef!==null?(rrRef-entry)*dir/risk:null,rrAlvo3=risk>0&&t2!==null?(t2-entry)*dir/risk:null;
  const net=riskNet({entry,stop,target2a:rrRef},dir,opts.market);
  const active=trend&&breakout&&obvConfirmed&&rvol>1&&vol>3&&stop!==null;
  const bollinger=boll(c);
  const dow=analyzeDow(c,sw);
  const impulseCorrection=analyzeImpulseCorrection(c,sw,dir,atr14,fib);
  const fractal=fractality(dailyBase,{weekly:weeklySeries});
  const distPivotPct=pivot>0?((pivot-p)*dir)/pivot*100:null;
  const nearPivot=distPivotPct!==null&&distPivotPct>=0&&distPivotPct<=2.8;
  const box20=c.slice(-20);
  const boxRangePct=box20.length>=15&&p>0?(Math.max(...box20.map(x=>x.h))-Math.min(...box20.map(x=>x.l)))/p*100:null;
  const obvPrev10=o.length>=22?o[o.length-11]:null;
  const pxPrev10=c.length>=22?c[c.length-11].c:null;
  const rsiPrev=c.length>=22?rsi(c.slice(0,-10)):null;
  const divBull=dir===1&&pxPrev10!==null&&p<pxPrev10&&((obvPrev10!==null&&o.at(-1)>obvPrev10)||(rsiPrev!==null&&rsi14>rsiPrev+3));
  const divBear=dir===-1&&pxPrev10!==null&&p>pxPrev10&&((obvPrev10!==null&&o.at(-1)<obvPrev10)||(rsiPrev!==null&&rsi14<rsiPrev-3));
  const falsoRomp=(dir===1&&last.h>pivot&&last.c<pivot)||(dir===-1&&last.l<pivot&&last.c>pivot);
  const radars={
   obvAntecipador:Boolean(obvConfirmed&&!breakout&&nearPivot),
   fiboEstrutural:Boolean(fib.retracement&&(fib.projection?.status==='confirmada'||fib.projection?.status==='potencial')),
   preRompimento:Boolean(trend&&!breakout&&nearPivot&&(dry||vcpPass||bollinger.squeeze||obvConfirmed)),
   pullback:Boolean(trend&&(pullback||fib.zone)&&!breakout),
   acumulacao:Boolean(dir===1&&boxRangePct!==null&&boxRangePct<=13&&(obvAligned||vcpPass)),
   distribuicao:Boolean(dir===-1&&boxRangePct!==null&&boxRangePct<=13&&obvAligned&&p<s20),
   divergencia:Boolean(divBull||divBear),
   lideranca:Boolean(trend&&rs!==null&&(dir===1?rs>=80:rs<=20)),
   exaustao:Boolean(fib.exhausted||stretched||(dir===1?rsi14>=75:rsi14<=25)),
   falsoRompimento:Boolean(falsoRomp)
  };
  const stage=(active&&!trap&&mtf!==false)?'confirmado'
   :radars.exaustao?'exaustao'
   :radars.preRompimento?'pre_rompimento'
   :radars.pullback?'pullback'
   :(fib.projection?.status==='invalidada'||(!trend&&!radars.acumulacao&&!radars.distribuicao&&!radars.divergencia))?'invalidado'
   :'em_formacao';
  const sparkline=c.slice(-30).map(x=>round(x.c,2));
  const divergencia=divergenciaRsiObv(c,sw,o);
  const vp=volumeProfile(c,90,24);
  const vwap=vwapInfo(c,dir);
  const quant=regimeVolZscore(c);
  const pivos=pivosClassicos(dailyBase);
  const confl=confluencia(p,dir,atr14,{pivos,fib,s20,s50,s200,vwap20:vwap?.vwap20,poc:vp?.poc});
  return {valid:true,dir,price:round(p),score,scoreDetail,stage,radars,sparkline,pillars,divergencia,vp,vwap,quant,pivos,confluencia:confl,coverage:round((rs!==null?1:0)+(mtf!==null?1:0)+(template.score!==null?1:0),0),
   timestamp:last.t,barCount:c.length,closedValidated:fechadoVerificado,candleMode:opts.dropLastForming?'fechado_estrito':fechadoVerificado?'fechado_referencia':'ultimo_candle_nao_verificado',
   metrics:{sma20:round(s20),sma50:round(s50),sma150:round(s150),sma200:round(s200),sma10w:round(sma10w),sma40w:round(sma40w),obv:round(o.at(-1),0),obvConfirmed,obvSignal,obvPivotLocal:priorLocal.length>=10?round(dir===1?Math.max(...priorLocal):Math.min(...priorLocal),0):null,obvEma9:round(fastOBV.at(-1),0),obvEma21:round(slowOBV.at(-1),0),rvol:round(rvol,2),rvolCandle:fechadoVerificado?'fechado':'ultimo_candle_nao_verificado',hvWeek:round(vol,2),rsi14:round(rsi14,1),macd:round(m.value),atr14:round(atr14),atr14Regra:round(atr14),atr14Wilder:round(atrWilder(c,14)),atr14Metodos:{atr14:'média simples dos 14 últimos TR (regra do Técnico; mesmo valor de atr14Regra)',atr14Regra:'ATR14 (média simples · regra do Técnico)',atr14Wilder:'ATR14 de Wilder (definição central)'},rs,mtf,poc:vp?.poc??null,vah:vp?.vah??null,val:vp?.val??null,zscore20:quant?.zscore20??null,volRatio:quant?.volRatio??null},
   fib,turn,structure:{dow,impulseCorrection,resumption:impulseCorrection.resumption,fractality:fractal},
   pisani:{breakout:active,power:active&&rvol>=1.5&&turn.cisd,away:away>=2.5,estendido:away>=2.5,contextoMM20x200:valid(s20)&&valid(s200)?(dir===1?s20>s200:s20<s200):null,qualidadeRompimento:!(valid(s20)&&valid(s200)?(dir===1?s20>s200:s20<s200):true)?'sem_contexto':away>=2.5?'estendido':'saudavel',pullback,pullbackVariante:'pisani_toque_mm20_8barras'},minervini:template,vcp:vcpPass,vcpDetail:vcpInfo,elliott:elliott(sw,dir),bollinger:{...bollinger,breakout:bollinger.breakout&&rvol>1.5},
   flags:trap?[trap]:[],eligible:active&&!trap&&mtf!==false,
   plan:{entry:round(entry),stop:round(stop),target1:round(t1),target2a:round(t2a),target2:round(t2),targetFinal:round(t3),
    rr:round(rr,2),rrAlvo3:round(rrAlvo3,2),rrNet:net?.rrNet??null,
    costEstimateBps:net?.roundTripBps??null,costsVerified:false}};
 }
 /* v1240 — Z-Score de Esticamento (20d) + Regime de Volatilidade (ATR atual ÷ mediana 100d) — filtro de prop desk. */
 function regimeVolZscore(c){
  if(!Array.isArray(c)||c.length<25)return null;
  const cl20=c.slice(-20).map(x=>x.c),m20=mean(cl20),sd20=std(cl20),px=c.at(-1).c;
  const zscore20=sd20>0?round((px-m20)/sd20,2):0;
  const esticamento=zscore20>=2.2?'esticado_alta':zscore20<=-2.2?'esticado_baixa':'equilibrado';
  const atS=atrSerie(c,14).slice(-100).filter(valid);
  const atNow=atS.at(-1);
  const sorted=[...atS].sort((a,b)=>a-b);
  const atMed=sorted.length?sorted[Math.floor(sorted.length/2)]:atNow;
  const volRatio=atMed>0&&atNow>0?round(atNow/atMed,2):1;
  const volRegime=volRatio<=0.78?'compressao':volRatio>=1.38?'extrema':'normal';
  const resumo=(esticamento==='esticado_alta'?'Esticado (+'+zscore20+'σ — risco de pullback, evite perseguir)':esticamento==='esticado_baixa'?'Muito esticado na baixa ('+zscore20+'σ — risco de repique)':'Distância saudável da MM20 ('+(zscore20>=0?'+':'')+zscore20+'σ)')+
   ' · Volatilidade: '+(volRegime==='compressao'?'Compressão ('+volRatio+'x · ideal para rompimento)':volRegime==='extrema'?'Extrema ('+volRatio+'x · reduza a mão)':'Normal ('+volRatio+'x)');
  return {zscore20,esticamento,volRatio,volRegime,resumo};
 }
 /* v1298 — VWAP de 20 sessões e VWAP ancorada no último pivô da estrutura (ZigZag) contra a direção do setup:
    compra ancora no último fundo, venda no último topo. Preço típico (máx+mín+fech)/3 × volume, só candles fechados. */
 function vwapDe(sub){
  let pv=0,v=0;
  for(const b of sub){if(!(b.v>0))continue;pv+=((b.h+b.l+b.c)/3)*b.v;v+=b.v;}
  return v>0?pv/v:null;
 }
 function vwapInfo(c,dir=1){
  if(!Array.isArray(c)||c.length<20)return null;
  const px=c.at(-1).c,w20=vwapDe(c.slice(-20));
  if(!(w20>0))return null;
  const piv=zigzag(c).filter(x=>x.d===(dir===-1?1:-1)&&x.i<c.length-1);
  const a=piv.at(-1);
  const wa=a?vwapDe(c.slice(a.i)):null;
  const dist=v=>v>0?round((px/v-1)*100,2):null;
  const ref=wa>0?wa:w20;
  const posicao=px>=ref?'acima':'abaixo';
  const pct=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(2).replace('.',',')+'%';
  const resumo='Preço '+(posicao==='acima'?'acima':'abaixo')+' da VWAP '+(wa>0?'ancorada no '+(a.d===-1?'último fundo':'último topo'):'de 20 sessões')+' ('+pct(dist(ref))+')'+
   (wa>0?' · VWAP 20 sessões '+pct(dist(w20)):'');
  return {vwap20:round(w20,2),distPct20:dist(w20),ancorada:wa>0?round(wa,2):null,distPctAncorada:dist(wa),
   ancora:a?{t:a.t,preco:round(a.p,2),tipo:a.d===-1?'fundo':'topo',barras:c.length-a.i}:null,posicao,resumo};
 }
 /* v1236 — Volume Profile por faixa de preço (VPVR): POC (Point of Control) + Value Area 70% (VAL–VAH) sobre candles fechados. */
 function volumeProfile(c,lookback=90,bins=24){
  if(!Array.isArray(c)||c.length<20)return null;
  const sub=c.slice(-Math.min(c.length,lookback));
  let lo=Infinity,hi=-Infinity,totVol=0;
  for(const b of sub){if(b.l<lo)lo=b.l;if(b.h>hi)hi=b.h;if(b.v>0)totVol+=b.v;}
  if(!(hi>lo)||!(totVol>0))return null;
  const step=(hi-lo)/bins,vol=new Array(bins).fill(0);
  for(const b of sub){
   if(!(b.v>0))continue;
   const i0=Math.max(0,Math.min(bins-1,Math.floor((b.l-lo)/step)));
   const i1=Math.max(0,Math.min(bins-1,Math.floor((b.h-lo)/step)));
   const share=b.v/(i1-i0+1);
   for(let i=i0;i<=i1;i++)vol[i]+=share;
  }
  let pocI=0;for(let i=1;i<bins;i++)if(vol[i]>vol[pocI])pocI=i;
  let acc=vol[pocI],lI=pocI,rI=pocI,target=totVol*0.70;
  while(acc<target&&(lI>0||rI<bins-1)){
   const vL=lI>0?vol[lI-1]:-1,vR=rI<bins-1?vol[rI+1]:-1;
   if(vR>=vL){rI++;acc+=vol[rI];}else{lI--;acc+=vol[lI];}
  }
  const poc=round(lo+(pocI+0.5)*step,2),val=round(lo+lI*step,2),vah=round(lo+(rI+1)*step,2);
  const px=sub.at(-1).c;
  const distPocPct=poc>0?round(((px/poc)-1)*100,1):null;
  const posicao=px>vah?'acima_valor':px<val?'abaixo_valor':'dentro_valor';
  const resumo=posicao==='acima_valor'?'Acima da Zona de Valor (VAH '+vah+' · POC '+poc+')':posicao==='abaixo_valor'?'Abaixo da Zona de Valor (VAL '+val+' · POC '+poc+')':'Dentro da Zona de Valor (VAL '+val+' – VAH '+vah+' · POC '+poc+')';
  return {poc,val,vah,posicao,distPocPct,resumo};
 }
 /* v1236 — Divergência clássica de RSI-14 e OBV nos últimos dois pivôs fechados (sem repintura). */
 function rsiSerie(c,n=14){
  const out=new Array(c.length).fill(null);
  if(c.length<n+1)return out;
  const d=c.slice(1).map((v,i)=>v.c-c[i].c);
  let ag=mean(d.slice(0,n).map(v=>Math.max(0,v))),al=mean(d.slice(0,n).map(v=>Math.max(0,-v)));
  out[n]=ag===0&&al===0?50:al===0?100:100-100/(1+ag/al);
  for(let i=n;i<d.length;i++){
   ag=(ag*(n-1)+Math.max(0,d[i]))/n;al=(al*(n-1)+Math.max(0,-d[i]))/n;
   out[i+1]=ag===0&&al===0?50:al===0?100:100-100/(1+ag/al);
  }
  return out;
 }
 function divergenciaRsiObv(c,sw,obvArr){
  if(!Array.isArray(c)||c.length<40||!Array.isArray(sw)||sw.length<4)return {tipo:null,rsi:false,obv:false,resumo:'Sem divergência clara'};
  const rS=rsiSerie(c,14),oS=Array.isArray(obvArr)&&obvArr.length===c.length?obvArr:obv(c);
  const lows=sw.filter(p=>p.d===-1&&p.i>=14&&c.length-1-p.i<=45).slice(-2);
  const highs=sw.filter(p=>p.d===1&&p.i>=14&&c.length-1-p.i<=45).slice(-2);
  if(lows.length===2&&lows[1].p<lows[0].p*0.995){
   const r1=rS[lows[0].i],r2=rS[lows[1].i],o1=oS[lows[0].i],o2=oS[lows[1].i];
   const dRsi=valid(r1)&&valid(r2)&&r2>r1+2.5;
   const dObv=valid(o1)&&valid(o2)&&o2>o1;
   if(dRsi||dObv){
    const lbl=[dRsi?'IFR':'',dObv?'OBV':''].filter(Boolean).join(' + ');
    return {tipo:'alta',rsi:dRsi,obv:dObv,resumo:'Divergência altista ('+lbl+'): preço marcou fundo menor enquanto o fluxo/força segurou acima.'};
   }
  }
  if(highs.length===2&&highs[1].p>highs[0].p*1.005){
   const r1=rS[highs[0].i],r2=rS[highs[1].i],o1=oS[highs[0].i],o2=oS[highs[1].i];
   const dRsi=valid(r1)&&valid(r2)&&r2<r1-2.5;
   const dObv=valid(o1)&&valid(o2)&&o2<o1;
   if(dRsi||dObv){
    const lbl=[dRsi?'IFR':'',dObv?'OBV':''].filter(Boolean).join(' + ');
    return {tipo:'baixa',rsi:dRsi,obv:dObv,resumo:'Divergência baixista ('+lbl+'): preço marcou topo maior sem confirmação de força/volume.'};
   }
  }
  return {tipo:null,rsi:false,obv:false,resumo:'Sem divergência de exaustão nos pivôs recentes'};
 }
 /* v1111 — ZigZag adaptativo por ATR em três escalas. Limiar = ATR × multiplicador da escala × regime de
  * volatilidade (ATR atual ÷ mediana do ATR em 100 barras), com piso percentual e distância mínima entre pivôs.
  * O último pivô é PROVISÓRIO até o preço reverter o limiar a partir dele; os anteriores são confirmados e estáveis. */
 const ESCALAS={macro:{mult:3.2,minPct:.06,minBars:8},intermediaria:{mult:2.2,minPct:.035,minBars:5},operacional:{mult:1.3,minPct:.015,minBars:3}};
 function atrSerie(c,n=14){const tr=c.map((v,i)=>i?Math.max(v.h-v.l,Math.abs(v.h-c[i-1].c),Math.abs(v.l-c[i-1].c)):v.h-v.l),out=[];let s=0;for(let i=0;i<tr.length;i++){s+=tr[i];if(i>=n)s-=tr[i-n];out.push(i>=n-1?s/n:null)}return out}
 function zigzagAdaptativo(input,opts={}){
  const c=Array.isArray(input)&&input.length&&valid(input[0]?.h)?input:normalize(input);
  const cfg=ESCALAS[opts.escala||'intermediaria']||ESCALAS.intermediaria;
  if(c.length<20)return {escala:opts.escala||'intermediaria',pivots:[],threshold:null,regime:null};
  const at=atrSerie(c),hist=at.slice(-100).filter(valid).sort((a,b)=>a-b),med=hist[Math.floor(hist.length/2)]||at.at(-1);
  const regime=clamp((at.at(-1)||med)/(med||1),.7,1.5);
  const thr=i=>Math.max((at[i]??med)*cfg.mult*regime,c[i].c*cfg.minPct);
  const _integ=(()=>{try{return integridade(c,{tf:opts.tf||'1d'})?.alertas||[]}catch(_){return []}})();
  const _corpIdx=new Set(_integ.filter(a=>a.tipo==='possivel_evento_societario'&&Number.isInteger(a.indice)).map(a=>a.indice));
  const _gapIdx=new Set(_integ.filter(a=>a.tipo==='gap_anormal'&&Number.isInteger(a.indice)).map(a=>a.indice));
  const _minGapConf=idx=>_gapIdx.has(idx)?2:1;
  const piv=[];let dir=0,ext=0,extI=0;
  for(let i=1;i<c.length;i++){
   const b=c[i];
   if(dir===0){if(b.h-c[0].l>=thr(i)){dir=1;piv.push({i:0,p:c[0].l,d:-1});ext=b.h;extI=i}else if(c[0].h-b.l>=thr(i)){dir=-1;piv.push({i:0,p:c[0].h,d:1});ext=b.l;extI=i}continue}
   if(dir===1){if(b.h>=ext){ext=b.h;extI=i}else if(!_corpIdx.has(i)&&!_corpIdx.has(extI)&&ext-b.l>=thr(extI)&&i-extI>=_minGapConf(i)&&extI-(piv.at(-1)?.i??0)>=cfg.minBars){piv.push({i:extI,p:ext,d:1,gap:_gapIdx.has(extI)});dir=-1;ext=b.l;extI=i}}
   else{if(b.l<=ext){ext=b.l;extI=i}else if(!_corpIdx.has(i)&&!_corpIdx.has(extI)&&b.h-ext>=thr(extI)&&i-extI>=_minGapConf(i)&&extI-(piv.at(-1)?.i??0)>=cfg.minBars){piv.push({i:extI,p:ext,d:-1,gap:_gapIdx.has(extI)});dir=1;ext=b.h;extI=i}}
  }
  const pivots=piv.map(p=>({...p,t:c[p.i].t,p:round(p.p),type:p.d===1?'H':'L',confirmado:true}));
  if(dir!==0)pivots.push({i:extI,t:c[extI].t,p:round(ext),d:dir,type:dir===1?'H':'L',confirmado:false});
  return {escala:opts.escala||'intermediaria',pivots,threshold:round(thr(c.length-1)),regime:round(regime,2),atr:round(at.at(-1)),gapsDetectados:_gapIdx.size,eventosSocietarios:_corpIdx.size,gapResistente:true};
 }
 /* v1111 — integridade do histórico: só aponta, nunca cria candles. */
 function integridade(input,opts={}){
  const raw=Array.isArray(input)?input:[];
  const c=Array.isArray(input)&&input.length&&valid(input[0]?.h)?input:normalize(input);
  const alertas=[];
  if(c.length<60)alertas.push({tipo:'historico_insuficiente',detalhe:c.length+' candles válidos'});
  const ts=raw.map(r=>Number(Array.isArray(r)?r[0]:r?.t)).filter(valid);
  const dup=ts.length-new Set(ts).size;if(dup>0)alertas.push({tipo:'duplicados',detalhe:dup+' candle(s) com o mesmo horário descartado(s)'});
  const diario=(opts.tf||'1d')==='1d';
  const at=atrSerie(c);
  for(let i=1;i<c.length;i++){
   const dias=(c[i].t-c[i-1].t)/864e5;
   if(diario&&dias>6)alertas.push({tipo:'lacuna',indice:i,data:new Date(c[i].t).toISOString().slice(0,10),detalhe:Math.round(dias)+' dias sem candles'});
   const salto=c[i].o/c[i-1].c-1,atrPct=(at[i-1]||0)/c[i-1].c;
   if(Math.abs(salto)>Math.max(.18,atrPct*8)){
    const f=salto>0?c[i].o/c[i-1].c:c[i-1].c/c[i].o,fator=[2,3,4,5,10].find(k=>Math.abs(f-k)/k<.06);
    alertas.push({tipo:fator?'possivel_evento_societario':'gap_anormal',indice:i,data:new Date(c[i].t).toISOString().slice(0,10),
     detalhe:(salto*100).toFixed(1)+'% entre fechamento e abertura'+(fator?' (fator próximo de '+(salto>0?'1:':'')+fator+(salto<0?':1':'')+'; conferir desdobramento/grupamento)':'')});
   }
  }
  const semVol=c.filter(x=>!(x.v>0)).length;if(semVol>c.length*.1)alertas.push({tipo:'volume_inconsistente',detalhe:semVol+' candles sem volume'});
  const graves=alertas.filter(a=>a.tipo==='possivel_evento_societario'||a.tipo==='historico_insuficiente');
  return {ok:!graves.length,candles:c.length,alertas:alertas.slice(-20),resumo:graves.length?'Histórico exige conferência antes de validar estruturas: '+graves.map(a=>a.detalhe).join('; '):alertas.length?'Histórico utilizável, com observações.':'Histórico íntegro.'};
 }
 /* Onda B: Definição canônica única de sinais (Técnico, Walk-Forward, Swing e Opções consomem a mesma regra). */
 const STRATEGY_CATALOG=Object.freeze({
  pisani:{nome:'Pisani · Rompimento + OBV + Pullback',versao:'canonical-v1'},
  pisani_rompimento:{nome:'Pisani · Rompimento + OBV (sem pullback obrigatório)',versao:'canonical-v1'},
  fibo:{nome:'Fibonaccing · Zona 61,8–78,6% + Virada CISD',versao:'canonical-v1'},
  fibonaccing:{nome:'Fibonaccing · Zona 61,8–78,6% + Virada CISD',versao:'canonical-v1'},
  minervini:{nome:'Minervini / SEPA · Trend Template 8/8 + VCP',versao:'canonical-v1'},
  oneil:{nome:"O'Neil / CAN SLIM · Base armada",versao:'canonical-v1'},
  pocket:{nome:'Gil Morales · Pocket Pivot',versao:'canonical-v1'},
  stormer:{nome:'Stormer · 9.1 / 9.2 / 9.3 / PFR',versao:'canonical-v1'},
  'stormer-trap':{nome:'Stormer · Trap de Rompimento',versao:'canonical-v1'},
  lemos:{nome:'Alexandre Lemos · EMA 9×21 / 1-2-3',versao:'canonical-v1'},
  pring:{nome:'Martin Pring · KST',versao:'canonical-v1'},
  tchacabum:{nome:'Setup do Tchacabum · MMA21',versao:'canonical-v1'},
  squeeze:{nome:'Bollinger Squeeze · Compressão/Rompimento',versao:'canonical-v1'},
  elliott:{nome:'Ondas de Elliott + OBV',versao:'canonical-v1'},
  afastamento:{nome:'Pisani · Afastamento da MM20',versao:'canonical-v1'},
  protecao:{nome:'Proteção de Carteira · Exaustão/Elliott',versao:'canonical-v1'}
 });
 function evaluateStrategySignal(strategyId,x,opts={}){
  const id=String(strategyId||'').toLowerCase().trim();
  const dirNum=opts.dir===1||opts.dir==='buy'?1:opts.dir===-1||opts.dir==='sell'?-1:(x?.dir===1?1:x?.dir===-1?-1:1);
  const dirKey=dirNum===1?'buy':'sell';
  if(!x||!x.valid)return {id,matched:false,status:'indisponivel',motivoIndisponibilidade:'Análise técnica indisponível ou histórico insuficiente',motivoInvalidacao:null,evidencias:[]};
  const ev=[];
  let matched=false,status='em_formacao',motivoInvalidacao=null,motivoIndisponibilidade=null;
  if(id==='pisani'){
   const brk=!!x.pisani?.breakout,obvOk=!!x.metrics?.obvConfirmed,pb=!!x.pisani?.pullback;
   matched=brk&&obvOk&&pb;
   if(brk)ev.push('Rompimento confirmado');
   if(obvOk)ev.push(x.metrics?.obvSignal||'OBV confirmado');
   if(pb)ev.push('Pullback MM20 (8 barras)');
   status=matched?'confirmado':(brk&&obvOk?'armado':'em_formacao');
   if(!obvOk)motivoInvalidacao='OBV não confirmou o rompimento';
   else if(brk&&!pb)motivoInvalidacao='Sem pullback estrutural prévio na MM20';
  }else if(id==='pisani_rompimento'){
   const brk=!!x.pisani?.breakout,obvOk=!!x.metrics?.obvConfirmed;
   matched=brk&&obvOk;
   if(brk)ev.push('Rompimento confirmado');
   if(obvOk)ev.push(x.metrics?.obvSignal||'OBV confirmado');
   status=matched?'confirmado':'em_formacao';
   if(!obvOk)motivoInvalidacao='OBV não confirmou o rompimento';
  }else if(id==='fibo'||id==='fibonaccing'){
   const zone=!!x.fib?.zone,conf=!!(x.turn?.confirmed&&x.turn?.cisd),armed=!!(x.turn?.armed||x.fib?.cluster);
   matched=zone&&conf;
   if(zone)ev.push('Zona de defesa Fibonacci 61,8%–78,6%');
   if(conf)ev.push('Virada 4 barras + CISD confirmados');
   else if(armed)ev.push('Virada armada (aguardando fechamento CISD)');
   status=matched?'confirmado':(zone&&armed?'armado':'em_formacao');
   if(!zone)motivoInvalidacao='Preço fora da zona de retração 61,8%–78,6%';
   else if(!conf)motivoInvalidacao='Virada CISD ainda não confirmada no fechamento';
  }else if(id==='minervini'){
   const sc=x.minervini?.score;
   const squat=x.vcpDetail?.squat===true;
   const vcpOk=!squat&&(x.vcp===true||(typeof x.vcp==='object'&&x.vcp?.confirmed===true));
   if(sc===null||sc===undefined){
    status='indisponivel';motivoIndisponibilidade='Histórico ou RS insuficiente para Trend Template 8/8';
   }else if(squat){
    matched=false;status='invalidado';motivoInvalidacao='Squat / falso rompimento no fechamento';
   }else{
    matched=sc===8&&vcpOk;
    if(sc>=7)ev.push('Trend Template '+sc+'/8');
    if(vcpOk)ev.push('VCP confirmado');
    status=matched?'confirmado':(sc===8?'armado':'em_formacao');
    if(sc<8)motivoInvalidacao='Trend Template incompleto ('+sc+'/8)';
    else if(!vcpOk)motivoInvalidacao='Sem contração de volatilidade (VCP)';
   }
  }else if(id==='oneil'){
   const inst=x.institutional||{};
   const hasBase=!!(inst.cupHandle?.armed||inst.flatBase?.armed||inst.doubleBottom?.armed);
   const cs=inst.canSlim||null;
   const ch=cs?.allChecks||cs?.checks||null;
   if(inst.cupHandle?.armed)ev.push('Base Cup & Handle');
   if(inst.flatBase?.armed)ev.push('Base Flat Base');
   if(inst.doubleBottom?.armed)ev.push('Base Double Bottom (W)');
   if(dirKey!=='buy'){
    matched=false;status='invalidado';motivoInvalidacao='CAN SLIM / O\'Neil opera exclusivamente na ponta compradora';
   }else if(!hasBase){
    matched=false;status='em_formacao';motivoInvalidacao='Nenhuma base gráfica válida (Cup & Handle, Flat Base ou Double Bottom)';
   }else if(!ch){
    matched=false;status='indisponivel';motivoIndisponibilidade='Avaliação CAN SLIM indisponível (sem pilares avaliados)';
   }else{
    const core=['C','A','L','M'];
    const reprovCore=core.filter(k=>ch[k]===false);
    const indispCore=core.filter(k=>ch[k]===null||ch[k]===undefined);
    const reprovExtra=['N','S','I'].filter(k=>ch[k]===false);
    const iOk=ch.I===true;
    const allOk=['C','A','N','S','L','M'].every(k=>ch[k]===true)&&iOk;
    if(reprovCore.length){
     matched=false;status='invalidado';
     motivoInvalidacao='Pilar(es) obrigatório(s) CAN SLIM reprovado(s): '+reprovCore.join(', ');
    }else if(indispCore.length){
     matched=false;status='indisponivel';
     motivoIndisponibilidade='Pilar(es) obrigatório(s) CAN SLIM indisponível(is): '+indispCore.join(', ');
    }else if(reprovExtra.length){
     matched=false;status='invalidado';
     motivoInvalidacao='Pilar(es) CAN SLIM reprovado(s): '+reprovExtra.join(', ');
    }else if(allOk){
     matched=true;status='confirmado';
     ev.push('CAN SLIM integralmente confirmado (C, A, N, S, L, I, M)');
    }else{
     // Base armada + C, A, L, M aprovados, mas I (ou N/S) indisponível: parcialmente avaliado, nunca confirmado integralmente
     matched=false;status='armado';
     const faltam=['N','S','I'].filter(k=>ch[k]!==true);
     motivoIndisponibilidade='CAN SLIM parcialmente avaliado — pilar(es) indisponível(is): '+faltam.join(', ');
     ev.push('CAN SLIM parcialmente avaliado (C, A, L, M aprovados)');
    }
   }
  }else if(id==='pocket'){
   matched=dirKey==='buy'&&!!x.institutional?.pocket?.armed;
   if(matched)ev.push('Pocket Pivot confirmado');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='stormer'){
   const st=x.institutional?.stormer||{};
   matched=!!(st.setup91?.armed||st.setup92?.armed||st.setup93?.armed||st.pfr?.armed);
   if(st.setup91?.armed)ev.push('Stormer 9.1');
   if(st.setup92?.armed)ev.push('Stormer 9.2');
   if(st.setup93?.armed)ev.push('Stormer 9.3');
   if(st.pfr?.armed)ev.push('Stormer PFR');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='stormer-trap'){
   matched=!!x.institutional?.stormer?.trap?.armed;
   if(matched)ev.push('Stormer Trap confirmado');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='lemos'){
   const lm=x.institutional?.lemos||{};
   matched=!!(lm.ema921?.armed||lm.reversal123?.armed);
   if(lm.ema921?.armed)ev.push('Lemos EMA 9×21');
   if(lm.reversal123?.armed)ev.push('Lemos Reversão 1-2-3');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='pring'){
   matched=!!x.institutional?.pring?.armed;
   if(matched)ev.push('Pring KST armado');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='tchacabum'){
   const tch=x.institutional?.tchacabum||{};
   if(tch.invalidado){
    matched=false;status='invalidado';motivoInvalidacao='Tchacabum invalidado (retorno sustentado para o lado anterior da MMA21)';
   }else if(tch.armed){
    matched=true;status='confirmado';ev.push('Setup do Tchacabum (MMA21)');
    if(tch.estagio)ev.push(tch.estagio);
   }else if(tch.antecipacaoMME9){
    matched=false;status='armado';ev.push('Etapa 1 · Antecipação (inflexão MME9 antes da MMA21)');
   }else{
    matched=false;status='em_formacao';
   }
  }else if(id==='squeeze'){
   matched=!!(x.bollinger?.squeeze||x.bollinger?.breakout);
   if(x.bollinger?.squeeze)ev.push('Bollinger Squeeze');
   if(x.bollinger?.breakout)ev.push('Rompimento de Bollinger com volume');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='elliott'){
   matched=!!(x.elliott?.valid&&x.metrics?.obvConfirmed);
   if(x.elliott?.valid)ev.push('Contagem de Elliott válida');
   if(x.metrics?.obvConfirmed)ev.push('OBV confirmado');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='afastamento'){
   matched=!!x.pisani?.away;
   if(matched)ev.push('Afastamento >= 2,5 ATR da MM20');
   status=matched?'confirmado':'em_formacao';
  }else if(id==='protecao'){
   const hold=opts.holding===true;
   matched=hold&&!!(x.fib?.exhausted||x.elliott?.valid);
   if(x.fib?.exhausted)ev.push('Exaustão Fibonacci');
   if(x.elliott?.valid)ev.push('Alvo de Elliott');
   status=matched?'confirmado':(hold?'em_formacao':'indisponivel');
   if(!hold)motivoIndisponibilidade='Ativo não está em carteira (proteção requer posição aberta)';
  }else if(CUSTOM_STRATEGIES.has(id)){
   const spec=CUSTOM_STRATEGIES.get(id);
   const res=spec.evaluator(x,{...opts,dir:dirKey,dirNum})||{};
   matched=Boolean(res.matched);
   status=res.status||(matched?'confirmado':'em_formacao');
   motivoInvalidacao=res.motivoInvalidacao||null;
   motivoIndisponibilidade=res.motivoIndisponibilidade||null;
   if(Array.isArray(res.evidencias))ev.push(...res.evidencias);
  }else{
   status='indisponivel';motivoIndisponibilidade='Estratégia desconhecida: '+id;
  }
  return {id,matched,status,motivoInvalidacao,motivoIndisponibilidade,evidencias:ev};
 }
 // Onda H: Registro Canônico Extensível de Estratégias (prepara o terreno para novas metodologias do manual sem misturar regras).
 const CUSTOM_STRATEGIES=new Map();
 function registerStrategy(spec){
  if(!spec||typeof spec!=='object')throw new Error('Especificação de estratégia inválida');
  const id=String(spec.id||'').toLowerCase().trim();
  if(!id||!/^[a-z0-9_-]{2,48}$/.test(id))throw new Error('ID de estratégia inválido: '+id);
  if(STRATEGY_CATALOG[id]&&spec.override!==true)throw new Error('Estratégia nativa já existe (use outro id ou override:true): '+id);
  if(typeof spec.evaluator!=='function')throw new Error('Estratégia exige função evaluator(x, opts): '+id);
  const entry=Object.freeze({
   id,
   nome:String(spec.nome||id),
   autor:String(spec.autor||'Não informado'),
   versao:String(spec.versao||'custom-v1'),
   categoria:String(spec.categoria||'tecnica'),
   variante:String(spec.variante||id),
   adaptacoesApp:spec.adaptacoesApp||null,
   nativa:false,
   evaluator:spec.evaluator
  });
  CUSTOM_STRATEGIES.set(id,entry);
  return entry;
 }
 function unregisterStrategy(id){return CUSTOM_STRATEGIES.delete(String(id||'').toLowerCase().trim());}
 function getStrategySpec(id){
  const k=String(id||'').toLowerCase().trim();
  if(CUSTOM_STRATEGIES.has(k))return CUSTOM_STRATEGIES.get(k);
  if(STRATEGY_CATALOG[k])return {id:k,...STRATEGY_CATALOG[k],nativa:true};
  return null;
 }
 function listStrategies(filter={}){
  const all=[
   ...Object.entries(STRATEGY_CATALOG).map(([id,m])=>({id,...m,categoria:id==='oneil'||id==='minervini'?'hibrida':'tecnica',nativa:true})),
   ...[...CUSTOM_STRATEGIES.values()].map(({evaluator:_ev,...rest})=>rest)
  ];
  return all.filter(s=>(!filter.categoria||s.categoria===filter.categoria)&&(filter.nativa===undefined||s.nativa===filter.nativa));
 }
 // Onda G (M-017 / M-218): Motor GOR canônico compartilhado (mesma regra exata do scanner GOR e do push de fechamento).
 const GOR_VERSAO='gor-canonical-v1';
 const GOR_VARIANTES=Object.freeze({
  cruz:'gor_cruz_ema9_sma21',
  pull:'gor_pullback_mm20',
  romp:'gor_rompimento_20',
  ifr:'gor_ifr14_30_70'
 });
 function gorIndicadores(C){
  const n=C.length,cl=C.map(c=>c[4]);
  const eFn=(p)=>{const o=[];let e=null;for(let i=0;i<n;i++){e=e==null?cl[i]:e+(cl[i]-e)*2/(p+1);o.push(i>=p-1?e:null);}return o;};
  const sFn=(p)=>{const o=[];let s=0;for(let i=0;i<n;i++){s+=cl[i];if(i>=p)s-=cl[i-p];o.push(i>=p-1?s/p:null);}return o;};
  const at=[];let a=null;
  for(let i=0;i<n;i++){
   const tr=i?Math.max(C[i][2]-C[i][3],Math.abs(C[i][2]-cl[i-1]),Math.abs(C[i][3]-cl[i-1])):C[i][2]-C[i][3];
   a=a==null?tr:(a*13+tr)/14;at.push(i>=13?a:null);
  }
  const ir=[];let g=0,l=0;
  for(let i=0;i<n;i++){
   if(!i){ir.push(null);continue;}
   const d=cl[i]-cl[i-1];
   if(i<=14){g+=Math.max(d,0)/14;l+=Math.max(-d,0)/14;}else{g=(g*13+Math.max(d,0))/14;l=(l*13+Math.max(-d,0))/14;}
   ir.push(i>=14?(l===0?100:100-100/(1+g/l)):null);
  }
  return {e9:eFn(9),m21:sFn(21),m20:sFn(20),atr:at,ifr:ir};
 }
 function gorSinal(r,C,I,i){
  const c=C[i],p=C[i-1];if(!p)return 0;
  let L=false,S=false;
  if(r.set==='cruz'){const a=I.e9[i-1],b=I.m21[i-1],x=I.e9[i],y=I.m21[i];if(a!=null&&b!=null&&x!=null&&y!=null){L=a<=b&&x>y;S=a>=b&&x<y;}}
  else if(r.set==='pull'){const m=I.m20[i],m5=I.m20[i-5];if(m!=null&&m5!=null){L=m>m5&&c[3]<=m*1.003&&c[4]>m&&c[4]>c[1];S=m<m5&&c[2]>=m*0.997&&c[4]<m&&c[4]<c[1];}}
  else if(r.set==='romp'){if(i>=21){let hi=-Infinity,lo=Infinity;for(let k=i-20;k<i;k++){hi=Math.max(hi,C[k][2]);lo=Math.min(lo,C[k][3]);}L=c[4]>hi;S=c[4]<lo;}}
  else if(r.set==='ifr'){const a=I.ifr[i-1],b=I.ifr[i];if(a!=null&&b!=null){L=a<30&&b>=30;S=a>70&&b<=70;}}
  return L?1:(r.lado==='cv'&&S?-1:0);
 }
 function gorAvaliarRegra(r,C){
  const I=gorIndicadores(C),rs=[];let i=1;
  while(i<C.length-1){
   const sg=gorSinal(r,C,I,i),at=I.atr[i];if(!sg||at==null){i++;continue;}
   const e=C[i][4];let st;
   if(r.stop==='fundo'){let x=sg>0?Infinity:-Infinity;for(let k=Math.max(0,i-4);k<=i;k++)x=sg>0?Math.min(x,C[k][3]):Math.max(x,C[k][2]);st=x;}else st=e-sg*r.k*at;
   const risco=Math.abs(e-st);if(!(risco>0)){i++;continue;}
   const al=e+sg*r.alvo*risco;let sai=null,j=i+1;
   for(;j<C.length;j++){const c=C[j];if(sg>0?c[3]<=st:c[2]>=st){sai=st;break;}if(sg>0?c[2]>=al:c[3]<=al){sai=al;break;}if(j-i>=r.max){sai=c[4];break;}}
   if(sai==null){j=C.length-1;sai=C[j][4];}
   rs.push(sg*(sai-e)/risco);i=Math.max(j,i+1);
  }
  const u=C.length-1,sg=gorSinal(r,C,I,u),at=I.atr[u];
  let hoje=null;
  if(sg&&at!=null){const e=C[u][4];let st=e-sg*r.k*at;if(r.stop==='fundo'){let x=sg>0?Infinity:-Infinity;for(let k=Math.max(0,u-4);k<=u;k++)x=sg>0?Math.min(x,C[k][3]):Math.max(x,C[k][2]);st=x;}hoje={lado:sg,e,st,al:e+sg*r.alvo*Math.abs(e-st)};}
  const n=rs.length;
  return {versao:GOR_VERSAO,variante:GOR_VARIANTES[r.set]||r.set,n,ac:n?rs.filter(x=>x>0).length/n:null,exp:n?rs.reduce((a,b)=>a+b,0)/n:null,hoje};
 }
 const gor=Object.freeze({VERSAO:GOR_VERSAO,VARIANTES:GOR_VARIANTES,indicadores:gorIndicadores,sinal:gorSinal,avaliarRegra:gorAvaliarRegra});
 function buildCanonicalSignal(strategyId,report,opts={}){
  const id=String(strategyId||'pisani').toLowerCase().trim();
  const meta=getStrategySpec(id)||{nome:id,versao:'canonical-v1'};
  const dirKey=opts.dir==='sell'||opts.dir===-1?'sell':opts.dir==='buy'||opts.dir===1?'buy':((report?.buy?.score??-1)>=(report?.sell?.score??-1)?'buy':'sell');
  const sideObj=report?.[dirKey]||report?.side||report;
  const ev=evaluateStrategySignal(id,sideObj,{dir:dirKey,holding:opts.holding??report?.holding});
  const plan=sideObj?.plan||{};
  const alvos=[plan.target1,plan.target2a,plan.target2,plan.targetFinal].filter(v=>Number.isFinite(Number(v))&&Number(v)>0);
  return {
   id,
   nome:meta.nome,
   versao:meta.versao,
   ativo:String(opts.ticker||report?.ticker||'').toUpperCase()||null,
   mercado:String(opts.market||report?.market||'').toUpperCase()||null,
   timeframe:String(opts.tf||report?.tf||'1d'),
   direcao:dirKey==='buy'?'compra':'venda',
   contexto:{
    stage:sideObj?.stage||null,
    score:sideObj?.score??null,
    mtf:sideObj?.metrics?.mtf??null,
    candleMode:sideObj?.candleMode||null,
    tendenciaPrimaria:sideObj?.structure?.dow?.primaryTrend||null
   },
   setup:ev.matched?meta.nome:null,
   gatilho:plan.entry??null,
   entrada:plan.entry??null,
   stop:plan.stop??null,
   alvos,
   rr:plan.rr??null,
   evidencias:ev.evidencias,
   dadosUsados:{
    barCount:sideObj?.barCount??null,
    timestamp:sideObj?.timestamp??null,
    closedValidated:sideObj?.closedValidated??null,
    rs:sideObj?.metrics?.rs??null,
    rvol:sideObj?.metrics?.rvol??null
   },
   calculadoEm:opts.calculadoEm||new Date().toISOString(),
   status:ev.status,
   motivoInvalidacao:ev.motivoInvalidacao,
   motivoIndisponibilidade:ev.motivoIndisponibilidade
  };
 }
 function avaliarManualV16(c,opts={}){
  let mod=root.DiarioEstrategiasCanonicas||null;
  if(!mod&&typeof require==='function'){try{mod=require('./estrategias-canonicas-v1585.js');}catch(_){}}
  if(!mod||typeof mod.avaliarPainelCanonico!=='function')return null;
  const painel=mod.avaliarPainelCanonico(c,opts);
  return {
   versaoManual:mod.VERSAO_MANUAL,
   versaoMotor:mod.VERSAO_MOTOR,
   painel,
   tecnico:painel.map(s=>mod.consumirParaTecnico(s)),
   acionados:painel.filter(s=>s.estado===mod.ESTADOS.ACIONADO),
   aguardando:painel.filter(s=>s.estado===mod.ESTADOS.AGUARDANDO_GATILHO)
  };
 }
 function examine(c,opts={}){
  const out={buy:one(c,1,opts),sell:one(c,-1,opts)};
  try{const bars=normalize(c);out.integridade=integridade(c,opts);out.zigzag=Object.fromEntries(Object.keys(ESCALAS).map(k=>[k,zigzagAdaptativo(bars,{escala:k})]))}catch(_){}
  try{const m16=avaliarManualV16(c,opts);if(m16)out.manualV16=m16;}catch(_){}
  return out;
 }
 return Object.freeze({VERSION,ENGINE_EDITION,STRATEGY_CATALOG,registerStrategy,unregisterStrategy,getStrategySpec,listStrategies,gor,normalize,closedOnly,sma,ema,atr,atrWilder,rsi,macd,obv,vwapInfo,hvWeek,swings,zigzag,fibo,turn4,analyzeDow,classifyLeg,analyzeImpulseCorrection,elliott,vcp,vcpDetail,boll,aggregateWeekly,aggregateMonthly,fractality,trendTemplate,passTemplate,evaluateStrategySignal,buildCanonicalSignal,one,examine,avaliarManualV16,lifecycle,zigzagAdaptativo,integridade,costScenario,riskNet,walkForward,divergenciaRsiObv,volumeProfile,regimeVolZscore,pivosClassicos,confluencia,aggregateDaily,acertoConfluencia});
});
