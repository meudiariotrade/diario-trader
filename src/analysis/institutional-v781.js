/* v781 — setups institucionais: funções puras, executadas exclusivamente no Web Worker.
 * Referências e parâmetros: docs/v781-metodologias-e-gates.md
 * Condicional/armado != ordem executada; sem requisições, timers, Supabase ou IA.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DiarioInstitucional=api;
})(typeof self!=='undefined'?self:globalThis,function(){
 'use strict';
 const good=n=>typeof n==='number'&&Number.isFinite(n);
 const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 const avg=(a,n,i=a.length-1)=>i>=n-1&&a.slice(i-n+1,i+1).every(good)?mean(a.slice(i-n+1,i+1)):null;
 const ema=(a,n)=>{let v=null;return a.map((x,i)=>{if(!good(x))return null;
  if(i===n-1)v=mean(a.slice(0,n));else if(i>=n&&v!==null)v=v*(1-2/(n+1))+x*2/(n+1);
  return v;})};
 const high=a=>a.length?Math.max(...a.map(x=>x.h)):null;
 const low=a=>a.length?Math.min(...a.map(x=>x.l)):null;
 const close=a=>a.map(x=>x.c);
 const signed=(x,d)=>d===1?x:-x;
 const round=(n,d=4)=>good(n)?Number(n.toFixed(d)):null;
 const tick=(market)=>market==='US'?0.10:market==='CRYPTO'?null:0.01; // IBD EUA US$0,10; BR R$0,01
 const above=(bar,level,dir)=>dir===1?bar.h>=level:bar.l<=level;
 const signal=(armed,triggered,entry,stop,extra={})=>({armed:!!armed,triggered:!!(armed&&triggered),entry:round(entry),stop:round(stop),...extra});
 const KST_PRESETS=Object.freeze({
  diario:{legs:[[10,10,1],[15,10,2],[20,10,3],[30,15,4]],signal:9},
  semanal:{legs:[[10,10,1],[13,13,2],[15,15,3],[20,20,4]],signal:9},
  mensal:{legs:[[9,6,1],[12,6,2],[18,6,3],[24,9,4]],signal:9}
 });
 function kst(c,opts={}){
  const horizonte=KST_PRESETS[opts.horizonte]?opts.horizonte:'diario';
  const preset=KST_PRESETS[horizonte];
  const p=close(c),legs=preset.legs;
  const r=p.map((_,i)=>{
   const values=legs.map(([roc,smooth,weight])=>{
    if(i<roc+smooth-1)return null;
    const result=[];
    for(let j=i-smooth+1;j<=i;j++)result.push((p[j]/p[j-roc]-1)*100);
    return mean(result)*weight;
   });
   return values.every(good)?values.reduce((a,b)=>a+b,0):null;
  });
  const last=r.length-1,sig=avg(r,preset.signal,last),prevSig=avg(r,preset.signal,last-1);
  return {horizonte,parametros:preset,value:round(r[last]),signal:round(sig),previous:round(r[last-1]),previousSignal:round(prevSig),
   acimaZero:good(r[last])?r[last]>0:null,
   inclinacao:good(r[last])&&good(r[last-1])?round(r[last]-r[last-1]):null,
   bullish:good(sig)&&good(prevSig)&&r[last]>sig&&r[last-1]<=prevSig,
   bearish:good(sig)&&good(prevSig)&&r[last]<sig&&r[last-1]>=prevSig};
 }
 function obvEvidence(c,dir){
  const o=[0];for(let i=1;i<c.length;i++)o.push(o.at(-1)+
   (c[i].c>c[i-1].c?c[i].v:c[i].c<c[i-1].c?-c[i].v:0));
  const e9=ema(o,9),e21=ema(o,21),i=o.length-1;
  const prior25=o.slice(-26,-1),prior15=o.slice(-16,-1);
  const macro=prior25.length===25&&(dir===1?o[i]>Math.max(...prior25):o[i]<Math.min(...prior25));
  const aligned=good(e9[i])&&good(e21[i])&&signed(e9[i]-e21[i],dir)>0;
  const crossRecent=Array.from({length:Math.min(15,i)},(_,j)=>i-j).some(k=>
   signed(e9[k]-e21[k],dir)>0&&signed(e9[k-1]-e21[k-1],dir)<=0);
  const local=prior15.length===15&&(dir===1?o[i]>Math.max(...prior15):o[i]<Math.min(...prior15))&&aligned&&crossRecent;
  const kind=macro?'macro':local?'local':null;
  return {confirmed:!!kind,macro,local,ema9:round(e9[i],0),ema21:round(e21[i],0),
   pivotMacro:round(dir===1?Math.max(...prior25):Math.min(...prior25),0),
   pivotLocal:round(dir===1?Math.max(...prior15):Math.min(...prior15),0),
   label:macro?'OBV ROMPIDO (MACRO)':local?'OBV CONFIRMADO (PIVÔ LOCAL)':'OBV NÃO CONFIRMADO'};
 }
 function analyze(c,dir=1,opts={}){
  if(!Array.isArray(c)||c.length<210||![1,-1].includes(dir))
   return {valid:false,reason:'Histórico diário insuficiente'};
  const x=c, i=x.length-1,last=x[i],v=x.map(b=>b.v),p=close(x),e9=ema(p,9),e10=ema(p,10),e21=ema(p,21);
  const tickSize=good(opts.tick)&&opts.tick>0?opts.tick:tick(opts.market);
  const buffer=tickSize??Math.max(.00000001,last.c*.0001);
  const d=dir, up=dir===1, trend=signed(e9[i]-e9[i-1],d)>0;
  const prior=x.slice(-51,-1),vol50=mean(prior.map(y=>y.v)),rvol=vol50>0?last.v/vol50:null;
  const obv=obvEvidence(x,dir);
  const bench=Array.isArray(opts.benchmark)?opts.benchmark:[];
  const bp=close(bench),benchmarkTrend=bench.length>=200?
   (bp.at(-1)>avg(bp,50)&&bp.at(-1)>avg(bp,200)):null;
  // M (Market Direction): dias de distribuição (25 pregões: queda >= 0,2% com volume maior) e Follow-Through Day
  let distDays=null,followThroughDay=null;
  if(bench.length>=30){
   const b26=bench.slice(-26);
   const hasBenchVol=b26.some(b=>good(b.v)&&b.v>0);
   if(hasBenchVol){
    let dd=0;
    for(let j=1;j<b26.length;j++){
     if(b26[j].c<=b26[j-1].c*0.998&&b26[j].v>b26[j-1].v)dd++;
    }
    distDays=dd;
    // FTD: nos últimos 10 pregões, após mínima recente (dia 4–10 de tentativa de rally), alta >= 1,25% com volume > pregão anterior
    const b15=bench.slice(-15);
    const minIdx=b15.reduce((bi,b,idx)=>b.l<b15[bi].l?idx:bi,0);
    let ftd=false;
    for(let j=minIdx+4;j<b15.length;j++){
     if(b15[j].c>=b15[j-1].c*1.0125&&b15[j].v>b15[j-1].v){ftd=true;break;}
    }
    followThroughDay=ftd;
   }
  }
  const marketHealth={trendOk:benchmarkTrend,distributionDays:distDays,followThroughDay,
   underPressure:distDays!==null&&distDays>=5};
  const fundamental=opts.fundamentals||{};
  const numeric=k=>good(fundamental[k])?fundamental[k]:null;
  const week52=x.slice(-252),max52=week52.length===252?high(week52):null;
  // Up/Down Volume Ratio (50 pregões) para letra S (Oferta e Demanda)
  const last50=x.slice(-50);
  let upVol50=0,downVol50=0;
  for(let j=1;j<last50.length;j++){
   if(last50[j].c>last50[j-1].c)upVol50+=last50[j].v;
   else if(last50[j].c<last50[j-1].c)downVol50+=last50[j].v;
  }
  const upDownVolRatio=downVol50>0?round(upVol50/downVol50,2):null;
  const epsYoy=numeric('eps_growth_yoy_q')??numeric('eps_growth_yoy');
  const epsQoq=numeric('eps_growth_qoq');
  const epsAccel=numeric('eps_acceleration');
  const revYoy=numeric('revenue_growth_yoy_q')??numeric('revenue_growth_yoy');
  const eps3y=numeric('eps_growth_annual_3y');
  const roeVal=numeric('roe');
  const mOk=benchmarkTrend===null?null:(benchmarkTrend&&!(distDays!==null&&distDays>=5));
  const on={
   C:epsYoy===null||epsQoq===null?null:(epsYoy>0&&epsQoq>0&&(revYoy===null||revYoy>0)),
   A:eps3y===null||roeVal===null?null:(eps3y>0&&roeVal>=15),
   N:max52===null?null:last.c>=max52*.85,
   S:vol50>0?(rvol>=1.4||(upDownVolRatio!==null&&upDownVolRatio>=1.25&&rvol>=1.1)):null,
   L:Number.isInteger(opts.rs)?opts.rs>=80:null,
   M:mOk
  };
  // A letra I institucional não é inferida sem dados de fundos/posições verificadas.
  const iStatus=fundamental.institutional_sponsorship_verified===true?true:fundamental.institutional_sponsorship_verified===false?false:null;
  const allChecks={...on,I:iStatus};
  const pillars={
   C:{status:on.C===true?'aprovado':on.C===false?'reprovado':'indisponivel',epsYoy,epsQoq,epsAccel,revYoy,
    reason:on.C===null?'Falta EPS trimestral (YoY/QoQ) na base':on.C?'Crescimento trimestral positivo':'Crescimento trimestral insuficiente'},
   A:{status:on.A===true?'aprovado':on.A===false?'reprovado':'indisponivel',eps3y,roe:roeVal,
    reason:on.A===null?'Falta CAGR 3a de lucro ou ROE':on.A?'Crescimento anual 3a + ROE >= 15%':'Abaixo do padrão anual/ROE'},
   N:{status:on.N===true?'aprovado':on.N===false?'reprovado':'indisponivel',dist52wPct:max52?round((last.c/max52-1)*100,2):null,catalysts:Array.isArray(fundamental.catalysts)?fundamental.catalysts:null,
    reason:on.N===null?'Histórico < 252 barras':on.N?'Próximo da máxima de 52 semanas (<=15%)':'Distante da máxima de 52 semanas'},
   S:{status:on.S===true?'aprovado':on.S===false?'reprovado':'indisponivel',rvol:round(rvol,2),upDownVolRatio,buybackYield:numeric('buyback_yield'),sharesOutstanding:numeric('shares_outstanding'),
    reason:on.S===null?'Volume médio 50d indisponível':on.S?'Demanda com expansão de volume / Up-Down >= 1,25x':'Sem expansão de demanda em volume'},
   L:{status:on.L===true?'aprovado':on.L===false?'reprovado':'indisponivel',proxyRS:Number.isInteger(opts.rs)?opts.rs:null,sectorRS:numeric('sector_rs'),
    reason:on.L===null?'RS Rating cross-sectional não validado':on.L?'Liderança de força relativa (RS >= 80 proxy)':'Força relativa abaixo de 80'},
   I:{status:iStatus===true?'aprovado':iStatus===false?'reprovado':'indisponivel',verified:iStatus,
    reason:iStatus===null?'Patrocínio institucional (13F/CVM) indisponível na base pública':iStatus?'Patrocínio institucional verificado':'Patrocínio institucional reprovado'},
   M:{status:on.M===true?'aprovado':on.M===false?'reprovado':'indisponivel',marketHealth,
    reason:on.M===null?'Benchmark (<200 barras) indisponível':on.M?'Mercado em tendência de alta saudável':'Mercado abaixo das médias ou sob pressão de distribuição'}
  };
  const fundKeys=['C','A','I'],techKeys=['N','S','L','M'],coreKeys=['C','A','L','M'];
  const fundApproved=fundKeys.filter(k=>allChecks[k]===true);
  const techApproved=techKeys.filter(k=>allChecks[k]===true);
  const canSlimFailed=Object.keys(allChecks).filter(k=>allChecks[k]===false);
  const unavailable=Object.keys(allChecks).filter(k=>allChecks[k]===null);
  const rejectedCore=coreKeys.filter(k=>allChecks[k]===false);
  const unavailableCore=coreKeys.filter(k=>allChecks[k]===null);
  const fundPass=allChecks.C===true&&allChecks.A===true;
  const fullConfirmed=up&&Object.values(on).every(v=>v===true)&&iStatus===true;
  const partialEvaluated=up&&rejectedCore.length===0&&unavailableCore.length===0&&iStatus===null;
  const canSlim={checks:on,allChecks,pillars,marketHealth,missing:unavailable,
   fundApproved,techApproved,failed:canSlimFailed,unavailable,
   rejectedCore,unavailableCore,fundPass,fullConfirmed,partialEvaluated,
   confirmed:fullConfirmed,
   partial:up&&Object.values(on).some(x=>x===true),
   proxyRS:Number.isInteger(opts.rs)?opts.rs:null,
   notaMetodologica:'Adaptação operacional Diário de Trader: C/A exige crescimento positivo e ROE>=15% (IBD original usa >=25% e ROE>=17%); RS é percentil proxy do universo fixo; I exige fonte institucional verificada.',
   status:!up?'não aplicável à venda':rejectedCore.length?'reprovado em pilares obrigatórios ('+rejectedCore.join(', ')+')':fullConfirmed?'CAN SLIM integralmente confirmado':partialEvaluated?'CAN SLIM parcialmente avaliado (I indisponível)':'não calculável integralmente'};
  // Pocket Pivot (Morales & Kacher · Manual v1.6 Anexo §2):
  // Volume supera maior volume de queda nos 10 pregões anteriores + fechamento forte + próximo às médias + não estendido (separado de OBV).
  const downVolumes=x.slice(-11,-1).filter((bar,j,a)=>{
   const index=i-10+j;return index>0&&bar.c<x[index-1].c;
  }).map(z=>z.v);
  const maxDown=downVolumes.length?Math.max(...downVolumes):null;
  const sma50Cur=avg(p,50);
  const nearMA=[e10[i],e21[i],sma50Cur].some(m=>good(m)&&last.l<=m*1.03&&last.c>=m*.97);
  const rangeBar=last.h-last.l;
  const fechamentoForte=rangeBar>0?((last.c-last.l)/rangeBar)>=0.5:last.c>last.o;
  const naoEstendido=(good(e10[i])&&last.c<=e10[i]*1.05)||(good(e21[i])&&last.c<=e21[i]*1.05);
  const pocketChecks={
   contextoTendencia:Boolean(up&&good(sma50Cur)&&last.c>sma50Cur),
   localizacaoMedia:nearMA,
   precoDemanda:Boolean(last.c>last.o&&last.c>x[i-1].c),
   fechamentoForte,
   volumeSupera10d:Boolean(maxDown!==null&&last.v>maxDown),
   naoEstendido
  };
  const pocketArmed=pocketChecks.contextoTendencia&&pocketChecks.localizacaoMedia&&pocketChecks.precoDemanda&&pocketChecks.fechamentoForte&&pocketChecks.volumeSupera10d&&pocketChecks.naoEstendido;
  const pocket=signal(pocketArmed,true,last.h+buffer,last.l-buffer,
   {volumeThreshold:maxDown,janelaComparacao:10,relativeVolume:round(rvol,2),checks:pocketChecks,
    candidateLabel:'Pocket Pivot (Morales/Kacher)',
    notaMetodologica:'Regra Morales/Kacher (contexto + localização + demanda + volume > max queda 10d + não estendido); independente de OBV.'});
  // Bases O'Neil (Manual v1.6 §32.1): zona de compra até +5% acima do pivô; acima de +5% marca estendido.
  const buyZone=(piv)=>({
   distPivoPct:good(piv)&&piv>0?round((last.c/piv-1)*100,2):null,
   dentroZonaCompra5Pct:Boolean(good(piv)&&piv>0&&last.c>=piv&&last.c<=piv*1.05),
   estendidoAcimaPivo:Boolean(good(piv)&&piv>0&&last.c>piv*1.05)
  });
  const flat=x.slice(-26,-1),baseHigh=high(flat),baseLow=low(flat),
   previous=x.length>=100?x[i-85]?.c:null,preHigh=high(x.slice(-40,-25));
  const gain=good(previous)&&previous>0&&good(preHigh)?preHigh/previous-1:null;
  const baseDepth=good(baseHigh)&&baseHigh>0?1-baseLow/baseHigh:null;
  const dryFlat=flat.length===25&&mean(flat.slice(-5).map(y=>y.v))<
   mean(flat.slice(0,20).map(y=>y.v))*.85;
  const flatOK=up&&flat.length===25&&gain!==null&&gain>=.20&&baseDepth<=.15&&dryFlat;
  const flatPiv=good(baseHigh)?baseHigh+buffer:null;
  const flatBase=signal(flatOK,above(last,baseHigh+buffer,1)&&rvol>=1.4,
   flatPiv,baseLow-buffer,{depth:round(baseDepth),volumeDry:dryFlat,relativeVolume:round(rvol,2),...buyZone(flatPiv)});
  // Xícara: cerca de 8-15 semanas observadas, mínimo 35 pregões, alça de 5-15.
  const handle=x.slice(-11,-1),cup=x.slice(-76,-11),left=cup.slice(0,20),right=cup.slice(-20);
  const rim=high(left),bottom=low(cup),rightRim=high(right),handleHigh=high(handle),handleLow=low(handle);
  const depth=good(rim)&&rim>0?1-bottom/rim:null;
  const troughIndex=cup.findIndex(z=>z.l===bottom),bottomBand=good(bottom)?cup.filter(z=>z.l<=bottom*1.035).length:0;
  const rounded=troughIndex>=10&&troughIndex<=cup.length-11&&bottomBand>=4&&
   (troughIndex>14||cup.length-troughIndex>14);
  const handleDepth=good(handleHigh)&&handleHigh>0?1-handleLow/handleHigh:null;
  const handleOK=handle.length===10&&depth>=.12&&depth<=.33&&rounded&&
   rightRim>=rim*.9&&handleLow>=bottom+(rim-bottom)*.5&&handleDepth<=.12&&
   mean(handle.slice(-5).map(y=>y.v))<mean(cup.slice(-20).map(y=>y.v));
  const cupPiv=good(handleHigh)?handleHigh+buffer:null;
  const cupHandle=signal(up&&handleOK,above(last,handleHigh+buffer,1)&&rvol>=1.4,
   cupPiv,handleLow-buffer,{cupDepth:round(depth),handleDepth:round(handleDepth),
    rounded,relativeVolume:round(rvol,2),...buyZone(cupPiv)});
  const last9=e9[i],prior9=e9[i-1],priorPrior9=e9[i-2];
  const turned=signed(prior9-priorPrior9,d)>0&&signed(priorPrior9-e9[i-3],d)<=0;
  const ref91=x[i-1];
  const stormer91=signal(turned&&trend,above(last,up?ref91.h+buffer:ref91.l-buffer,d),
   up?ref91.h+buffer:ref91.l-buffer,up?ref91.l-buffer:ref91.h+buffer);
  // 9.2: referência é maior fechamento da perna; correção fecha além de sua extrema.
  const reference=x.slice(-11,-2).reduce((b,z)=>!b||signed(z.c,d)>signed(b.c,d)?z:b,null);
  const correction=x[i-1];
  const correction92=up?correction.c<reference.l:correction.c>reference.h;
  const stormer92=signal(trend&&correction92&&
   signed(e9[i-1]-e9[i-2],d)>0,
   above(last,up?correction.h+buffer:correction.l-buffer,d),
   up?correction.h+buffer:correction.l-buffer,up?correction.l-buffer:correction.h+buffer);
  // 9.3: dois candles após o de referência, primeiro não pode fechar além da extrema.
  const ref93=x[i-3],first=x[i-2],second=x[i-1];
  const correction93=up?first.c>=ref93.l&&second.l<first.l:
   first.c<=ref93.h&&second.h>first.h;
  const stormer93=signal(trend&&correction93,above(last,up?second.h+buffer:second.l-buffer,d),
   up?second.h+buffer:second.l-buffer,
   up?Math.min(first.l,second.l)-buffer:Math.max(first.h,second.h)+buffer);
  const support=[e21[i],avg(p,200)].some(v=>good(v)&&Math.abs(last.l-v)/last.c<=.02);
  const resistance=[e21[i],avg(p,200)].some(v=>good(v)&&Math.abs(last.h-v)/last.c<=.02);
  const pfr=up?last.l<Math.min(x[i-1].l,x[i-2].l)&&last.c>x[i-1].c&&support:
   last.h>Math.max(x[i-1].h,x[i-2].h)&&last.c<x[i-1].c&&resistance;
  const stormerPFR=signal(pfr,false,up?last.h+buffer:last.l-buffer,
   up?last.l-buffer:last.h+buffer,{reason:'Gatilho pendente na próxima barra, não antecipar execução'});
  const prior20=x.slice(-21,-1),breakSupport=low(prior20),breakResistance=high(prior20);
  const failed=up?last.l<breakSupport&&last.c>breakSupport:
   last.h>breakResistance&&last.c<breakResistance;
  const trap=signal(failed,false,up?last.h+buffer:last.l-buffer,
   up?last.l-buffer:last.h+buffer,{reason:'Armadilha detectada; confirmar gatilho na barra posterior'});
  const crossed=up?e9[i]>e21[i]&&e9[i-1]<=e21[i-1]:
   e9[i]<e21[i]&&e9[i-1]>=e21[i-1];
  const slope9=signed(e9[i]-e9[i-1],d)>0,slope21=signed(e21[i]-e21[i-1],d)>0;
  const lemosEMA=signal(crossed&&slope9&&slope21&&signed(last.c-e9[i],d)>0&&signed(last.c-e21[i],d)>0,
   true,up?last.h+buffer:last.l-buffer,up?last.l-buffer:last.h+buffer,{variante:'lemos_ema9x21_inclinacao'});
  // 1-2-3 estrutural: pivô 1, ponto 2 e correção 3 de amplitude menor; só barras passadas.
  const pivots=[];
  for(let j=3;j<i-2;j++){
   const local=x.slice(j-2,j+3);
   if(x[j].l===low(local))pivots.push({j,p:x[j].l,kind:'low'});
   if(x[j].h===high(local))pivots.push({j,p:x[j].h,kind:'high'});
  }
  const lastPivots=pivots.slice(-20),p3=lastPivots.findLast(z=>z.kind===(up?'low':'high'));
  const p2=p3?lastPivots.filter(z=>z.j<p3.j&&z.kind===(up?'high':'low')).at(-1):null;
  const p1=p2?lastPivots.filter(z=>z.j<p2.j&&z.kind===(up?'low':'high')).at(-1):null;
  const valid123=!!p1&&!!p2&&!!p3&&p1.j<p2.j&&p2.j<p3.j&&
   (up?p3.p>p1.p:p3.p<p1.p);
  const lemos123=signal(valid123,valid123&&above(last,up?p2.p+buffer:p2.p-buffer,d),
   p2?(up?p2.p+buffer:p2.p-buffer):null,
   p3?(up?p3.p-buffer:p3.p+buffer):null);
  const kstHorizonte=opts?.kstHorizonte||opts?.horizonte||(opts?.tf==='1w'||opts?.tf==='1wk'?'semanal':opts?.tf==='1mo'||opts?.tf==='1M'?'mensal':'diario');
  const k=kst(x,{horizonte:kstHorizonte});
  const mFast=ema(p,12),mSlow=ema(p,26);
  const diff=p.map((_,j)=>good(mFast[j])&&good(mSlow[j])?mFast[j]-mSlow[j]:null);
  const macSignal=ema(diff.filter(good),9),hist=diff.at(-1)-macSignal.at(-1);
  const prevHist=diff.at(-2)-macSignal.at(-2);
  const kstPuroArmed=Boolean(up?k.bullish:k.bearish);
  const macdConfirmado=Boolean(good(hist)&&good(prevHist)&&signed(hist-prevHist,d)>0);
  const pring=signal(kstPuroArmed&&macdConfirmado,true,up?last.h+buffer:last.l-buffer,
   up?last.l-buffer:last.h+buffer,{kst:k,kstPuroArmed,macdConfirmado,histogram:round(hist,5),
    notaMetodologica:'KST original de Martin Pring separado do filtro opcional MACD(12,26,9) do app (Manual Anexo §1).'});
  // Setup do Tchacabum (MMA21 · Manual v1.6 §29):
  // Etapa 1: Antecipação (MME9 perde inclinação anterior / inflete na direção da reversão antes do cruzamento);
  // Etapa 2: Fechamento-chave cruzando a MMA21 após permanência (≥ 8 das últimas 10 barras do lado oposto);
  // Etapas 3–5: Cruzamento → Ordem → Inclinação (sem exigir tudo no mesmo candle);
  // Invalidação: retorno e fechamento de volta ao lado anterior da MMA21 após fechamento-chave recente.
  const sma21Cur=avg(p,21),sma21Prev=avg(p.slice(0,-1),21);
  let ladoOposto=0;
  for(let j=Math.max(21,i-10);j<i;j++){
   const m21j=avg(p.slice(0,j+1),21);
   if(good(m21j)&&(up?x[j].c<m21j:x[j].c>m21j))ladoOposto++;
  }
  const fechamentoChave=good(sma21Cur)&&good(sma21Prev)&&ladoOposto>=8&&
   (up?x[i-1].c<=sma21Prev&&last.c>sma21Cur&&last.c>last.o:x[i-1].c>=sma21Prev&&last.c<sma21Cur&&last.c<last.o);
  const antecipacaoMME9=good(sma21Cur)&&good(e9[i])&&good(e9[i-1])&&good(e9[i-2])&&!fechamentoChave&&ladoOposto>=8&&
   (up?last.c<=sma21Cur&&e9[i]>e9[i-1]&&e9[i-1]<=e9[i-2]:last.c>=sma21Cur&&e9[i]<e9[i-1]&&e9[i-1]>=e9[i-2]);
  // Invalidação: nos últimos 1..3 candles houve fechamento do lado novo da MMA21, mas hoje fechou de volta ao lado anterior
  let fechouLadoNovoRecente=false;
  for(let j=Math.max(21,i-3);j<i;j++){
   const m21j=avg(p.slice(0,j+1),21);
   if(good(m21j)&&(up?x[j].c>m21j:x[j].c<m21j))fechouLadoNovoRecente=true;
  }
  const tchInvalidado=good(sma21Cur)&&!fechamentoChave&&fechouLadoNovoRecente&&(up?last.c<sma21Cur:last.c>sma21Cur);
  const tchCruz=good(e9[i])&&good(e9[i-1])&&good(sma21Cur)&&good(sma21Prev)&&
   (up?e9[i]>sma21Cur&&e9[i-1]<=sma21Prev:e9[i]<sma21Cur&&e9[i-1]>=sma21Prev);
  const tchOrdem=good(e9[i])&&good(sma21Cur)&&(up?e9[i]>sma21Cur:e9[i]<sma21Cur);
  const tchIncl=good(sma21Cur)&&good(sma21Prev)&&signed(sma21Cur-sma21Prev,d)>0;
  const tchEstagio=tchInvalidado?'Invalidado (retorno à MMA21)':tchOrdem&&tchIncl?'Reversão confirmada (Ordem + Inclinação)':tchCruz?'Cruzamento de Médias':fechamentoChave?'Tchacabum · Alerta de Mudança (MMA21)':antecipacaoMME9?'Antecipação (MME9)':'Tchacabum · Alerta de Mudança (MMA21)';
  const tchacabum=signal(fechamentoChave,false,up?last.h+buffer:last.l-buffer,
   up?Math.min(last.l,x[i-1].l)-buffer:Math.max(last.h,x[i-1].h)+buffer,
   {sma21:round(sma21Cur,4),barrasTendencia:ladoOposto,antecipacaoMME9,invalidado:tchInvalidado,estagio:tchEstagio,cruzamento:tchCruz,ordem:tchOrdem,inclinacao:tchIncl,
    reason:tchInvalidado?'Retorno para o lado anterior da MMA21 invalidou o alerta':antecipacaoMME9?'Etapa 1: MME9 inclinando antes do fechamento-chave na MMA21':'Alerta antecipado na MMA21; acompanhar Cruzamento → Ordem → Inclinação'});
  // Double Bottom (Base W — O'Neil · C1): ordem cronológica estrita idx(low1) < idx(midPeak) < idx(low2),
  // repique intermediário real (>= +5%), segundo fundo separado (>= 10 barras) sem queda livre (low2 em [0,88..1,02]*low1),
  // recuperação posterior após low2 e profundidade total entre 12% e 40%.
  const wWin=x.slice(-61,-1);
  let doubleBottom=signal(false,false,null,null,{reason:'Base W não formada'});
  if(up&&wWin.length>=40){
   const nW=wWin.length;
   // 1) Primeiro fundo na primeira metade da base (barras 4..Math.floor(nW*0.45))
   let idx1=4,low1=wWin[4].l;
   const lim1=Math.floor(nW*0.45);
   for(let j=5;j<=lim1;j++)if(wWin[j].l<low1){low1=wWin[j].l;idx1=j;}
   const topLeft=high(wWin.slice(0,idx1+1));
   // 2) Pico intermediário estritamente APÓS idx1+3 e ANTES de nW-10
   let idxMid=-1,midPeak=-Infinity;
   const limMid=nW-10;
   for(let j=idx1+3;j<=limMid;j++)if(wWin[j].h>midPeak){midPeak=wWin[j].h;idxMid=j;}
   // 3) Segundo fundo estritamente APÓS idxMid+3 e ANTES de nW-2
   let idx2=-1,low2=Infinity;
   for(let j=idxMid+3;j<nW-2;j++)if(wWin[j].l<low2){low2=wWin[j].l;idx2=j;}
   const topW=high(wWin);
   const minLow=Math.min(low1,low2);
   const orderOk=idx1>=4&&idxMid>=idx1+3&&idx2>=idxMid+3&&(idx2-idx1)>=10;
   const drop1Ok=good(topLeft)&&topLeft>0&&(1-low1/topLeft)>=0.08;
   const bounceOk=good(midPeak)&&low1>0&&(midPeak/low1-1)>=0.05;
   const drop2Ok=good(low2)&&midPeak>0&&(1-low2/midPeak)>=0.05;
   const wDepth=good(topW)&&topW>0&&good(minLow)?1-minLow/topW:null;
   const depthOk=wDepth!==null&&wDepth>=0.12&&wDepth<=0.40;
   // Segundo fundo próximo ou leve undercut do primeiro (rejeita queda livre muito abaixo de low1)
   const pairOk=good(low1)&&good(low2)&&low2<=low1*1.02&&low2>=low1*0.88;
   const midInUpper=good(midPeak)&&good(topW)&&good(minLow)&&midPeak>=minLow+(topW-minLow)*0.45&&midPeak<topW*0.99;
   // Recuperação efetiva após low2 antes do rompimento
   const endClose=wWin[nW-1].c;
   const recoveryOk=good(endClose)&&good(low2)&&good(midPeak)&&endClose>=low2*1.03&&endClose>=low2+(midPeak-low2)*0.35;
   const wOk=orderOk&&drop1Ok&&bounceOk&&drop2Ok&&depthOk&&pairOk&&midInUpper&&recoveryOk;
   const stopW=good(minLow)?minLow-buffer:null;
   const pivW=wOk&&good(midPeak)?midPeak+buffer:null;
   doubleBottom=signal(wOk,wOk&&above(last,midPeak+buffer,1)&&rvol>=1.4,pivW,wOk?stopW:null,
    {depth:round(wDepth),low1:round(low1),midPeak:good(midPeak)?round(midPeak):null,low2:good(low2)?round(low2):null,
     idx1,idxMid,idx2,undercut:good(low1)&&good(low2)&&low2<low1,recoveryOk,relativeVolume:round(rvol,2),...buyZone(pivW),
     reason:wOk?'Base Double Bottom (W) armada com pivô no topo central':'Base W não formada (exige ordem low1 < midPeak < low2, repique e recuperação)'});
  }
  // Minervini / SEPA (metodologia híbrida independente do CAN SLIM):
  // Trend Template + Fundamentos (crescimento/aceleração EPS, receita, margens, surpresas, revisões, qualidade, liderança setorial, catalisadores) + VCP.
  const ttScore=good(opts.minervini?.score)?opts.minervini.score:null;
  const vcpD=opts.vcpDetail||null;
  const vcpOk=vcpD?vcpD.confirmed===true:null;
  const revG=numeric('revenue_growth_yoy_q')??numeric('revenue_growth_yoy');
  const mLiq=numeric('margem_liquida');
  const mExp=fundamental.margin_expansion===true?true:fundamental.margin_expansion===false?false:null;
  const surp=numeric('earnings_surprise_pct');
  const revEst=numeric('analyst_revisions');
  const roicVal=numeric('roic');
  const secRs=numeric('sector_rs');
  const catList=Array.isArray(fundamental.catalysts)?fundamental.catalysts:null;
  const sepaChecks={
   trendTemplate:ttScore===null?null:ttScore===8,
   epsGrowth:epsYoy===null?null:epsYoy>=20,
   epsAcceleration:epsAccel===null?null:epsAccel>0,
   revenueGrowth:revG===null?null:revG>=15,
   margins:mExp!==null?mExp:(mLiq===null?null:mLiq>=10),
   earningsSurprises:surp===null?null:surp>0,
   guidanceRevisions:revEst===null?null:revEst>0,
   businessQuality:(roeVal===null&&roicVal===null)?null:((roeVal!==null&&roeVal>=15)||(roicVal!==null&&roicVal>=12)),
   sectorLeadership:secRs===null?null:secRs>=70,
   catalysts:catList===null?null:catList.length>0,
   vcp:vcpOk,
   naoEstendido:vcpD?.pivot?vcpD.estendidoAcimaPivo!==true:null,
   riskControl:vcpD?.riskPct!=null?vcpD.riskPct<=8:null
  };
  const sepaApproved=Object.keys(sepaChecks).filter(k=>sepaChecks[k]===true);
  const sepaFailed=Object.keys(sepaChecks).filter(k=>sepaChecks[k]===false);
  const sepaUnavailable=Object.keys(sepaChecks).filter(k=>sepaChecks[k]===null);
  const sepaReady=up&&sepaChecks.trendTemplate===true&&sepaChecks.vcp===true&&!vcpD?.squat&&sepaChecks.naoEstendido!==false&&(sepaChecks.epsGrowth!==false);
  const sepa={
   metodologia:'Minervini / SEPA (independente do CAN SLIM)',
   adaptacoesApp:'Parâmetros do app: VCP em 3 blocos de 20 barras, RS proxy do universo fixo (≥70) e risco de referência ≤8% (não confundir com regras universais de Minervini).',
   checks:sepaChecks,
   approved:sepaApproved,
   failed:sepaFailed,
   unavailable:sepaUnavailable,
   trendTemplateScore:ttScore,
   vcp:vcpD,
   pivot:vcpD?.pivot??null,
   stop:vcpD?.stop??null,
   riskPct:vcpD?.riskPct??null,
   estendidoAcimaPivo:Boolean(vcpD?.estendidoAcimaPivo),
   squatInvalidation:!!vcpD?.squat,
   confirmed:up&&sepaChecks.trendTemplate===true&&sepaChecks.vcp===true&&sepaChecks.epsGrowth===true&&sepaChecks.revenueGrowth===true&&!vcpD?.squat&&sepaChecks.naoEstendido!==false,
   armed:sepaReady,
   status:!up?'não aplicável à venda':sepaUnavailable.length?'parcial — dados fundamentalistas/revisões indisponíveis listados explicitamente':'SEPA avaliado integralmente'
  };
  return {valid:true,direction:d,barCount:x.length,obv,canSlim,sepa,pocket,cupHandle,flatBase,doubleBottom,
   stormer:{setup91:stormer91,setup92:stormer92,setup93:stormer93,pfr:stormerPFR,trap},
   lemos:{ema921:lemosEMA,reversal123:lemos123},pring,tchacabum,
   disclaimer:'Sinais condicionais; EMA, bases e padrões não certificam retorno. Sem look-ahead.'};
 }
 return Object.freeze({version:'v781.2',analyze,kst,obvEvidence,ema,avg});
});
