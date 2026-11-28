/* Etapas 3–10 (v1083) — Central Inteligente de Teses, Dupla Confluência, Forward Test,
   Ranking de Estratégias, Carteiras Virtuais, Memória de Oportunidades e Monitoramento Áurea.
   100% simulado, determinístico por código, sem ordens reais e sem alterar patrimônio real. */
(function(root){
'use strict';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const N=v=>{const x=Number(v);return Number.isFinite(x)?x:null};
const R=(v,d=2)=>Number.isFinite(Number(v))?Number(Number(v).toFixed(d)):null;
const fmt=(v,d=2)=>v==null||!Number.isFinite(Number(v))?'N/D':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const K={
 TEC:'diario-teses-auto-tec-v1083',
 FUND:'diario-teses-auto-fund-v1083',
 DUPLA:'diario-teses-dupla-v1083',
 FWD:'diario-forward-test-v1083',
 MEM:'diario-memoria-oportunidades-v1083',
 EV:'diario-aurea-eventos-teses-v1083',
 SUB:'diario-teses-subtab-v1083'
};
const COST_BPS={BR:28,US:18,CRYPTO:36};
const SLIP_BPS={BR:12,US:8,CRYPTO:18};
const BENCH={BR:'IBOV',US:'S&P 500',CRYPTO:'BTCUSDT'};
const CURR={BR:'R$',US:'US$',CRYPTO:'US$'};

function lsGet(k,def){try{const raw=localStorage.getItem(k);return raw?JSON.parse(raw):def}catch{return def}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}

function strategyIdOf(r,x,dir){
 if(x.minervini?.score===8&&x.vcp)return 'minervini';
 if(x.fib?.zone&&(x.fib?.cluster||x.turn?.armed))return 'fibo';
 if(x.pisani?.breakout&&x.metrics?.obvConfirmed)return 'pisani';
 if(dir==='buy'&&x.institutional?.pocket?.armed)return 'pocket';
 if(dir==='buy'&&(x.institutional?.cupHandle?.armed||x.institutional?.flatBase?.armed))return 'oneil';
 if(x.institutional?.stormer?.trap?.armed)return 'stormer-trap';
 if(x.institutional?.stormer?.setup91?.armed||x.institutional?.stormer?.setup92?.armed||x.institutional?.stormer?.setup93?.armed||x.institutional?.stormer?.pfr?.armed)return 'stormer';
 if(x.institutional?.lemos?.ema921?.armed||x.institutional?.lemos?.reversal123?.armed)return 'lemos';
 if(x.institutional?.pring?.armed)return 'pring';
 if(x.bollinger?.squeeze||x.bollinger?.breakout)return 'squeeze';
 return 'pisani';
}

function confluencesOf(x){
 const c=[];
 if(x.metrics?.obvConfirmed)c.push(x.metrics.obvSignal||'OBV confirmado');
 if(x.metrics?.mtf===true)c.push('MTF alinhado');
 if(x.fib?.cluster)c.push('Cluster Fibonacci');
 if(x.fib?.zone)c.push('Zona de retração');
 if(x.vcp)c.push('VCP');
 if(x.minervini?.score>=7)c.push('Minervini '+x.minervini.score+'/8');
 if(x.turn?.confirmed)c.push('RMC confirmado');
 if(x.metrics?.rvol>=1.3)c.push('RVOL '+fmt(x.metrics.rvol,2)+'x');
 return c;
}

function pushAureaEvent(ev){
 const list=lsGet(K.EV,[]);
 const key=ev.tipo+'|'+ev.ticker+'|'+String(ev.teseId||'');
 if(list.some(x=>x.key===key&&Date.now()-Date.parse(x.em||0)<12*3600000))return;
 list.unshift({...ev,key,id:'ev-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),em:new Date().toISOString()});
 lsSet(K.EV,list.slice(0,120));
}

/* ---------- ETAPA 3: TESES TÉCNICAS AUTOMÁTICAS + ETAPA 9: MEMÓRIA + ETAPA 6: FORWARD ---------- */
function syncFromTechnicalScan(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0,memoria:0};
 const tf=String(opts.tf||'1d'),agora=new Date().toISOString();
 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]);
 let criadas=0,memoria=0;

 for(const r of rows){
  const mkt=String(r.market||opts.market||'BR').toUpperCase();
  for(const [dir,x] of [['buy',r.buy],['sell',r.sell]]){
   if(!x?.valid||!x.plan)continue;
   const pl=x.plan,rr=N(pl.rr),entry=N(pl.entry),stop=N(pl.stop),t1=N(pl.target1),t2=N(pl.target2a)||N(pl.target2);
   const strat=strategyIdOf(r,x,dir);
   const okPrices=entry>0&&stop>0&&t1>0&&(dir==='buy'?stop<entry&&t1>entry:stop>entry&&t1<entry);
   const confirmado=Boolean(x.eligible&&x.closedValidated&&x.barCount>=250&&(x.flags||[]).length===0&&okPrices&&rr!==null&&rr>=1.5);

   if(!confirmado){
    // Etapa 9: Memória de Oportunidades (separada das operações simuladas)
    const interessante=Boolean(x.radars?.falsoRompimento||x.radars?.preRompimento||x.radars?.obvAntecipador||(N(x.score)>=6.0));
    if(interessante){
     const mKey=r.ticker+'|'+strat+'|'+dir+'|'+tf+'|'+agora.slice(0,10);
     if(!mems.some(m=>m.dedup===mKey)){
      const motivo=x.radars?.falsoRompimento?'Falso rompimento / armadilha'
       :(x.flags||[]).length?'Filtro: '+x.flags.join(', ')
       :rr===null||rr<1.5?'R/R abaixo do mínimo (1,5)'
       :'Sinal incompleto / aguardando confirmação';
      mems.unshift({
       id:'mem-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),
       dedup:mKey,ticker:r.ticker,market:mkt,tf,estrategia:strat,dir,
       motivoDescarte:motivo,nota:R(x.score,1),cotacaoDescarte:R(x.price,2),
       cotacaoAtual:R(x.price,2),variacaoPct:0,registradaEm:agora
      });
      memoria++;
     }
    }
    continue;
   }

   // Deduplicação estrita por ativo + estratégia + direção + setup enquanto ativa
   const dedupKey=r.ticker+'|'+strat+'|'+dir+'|'+tf;
   if(tecs.some(t=>t.dedup===dedupKey&&t.status==='ativa'))continue;

   const validadeDias=tf==='1d'?20:tf==='1h'?5:2;
   const expiraEm=new Date(Date.now()+validadeDias*86400000).toISOString();
   const costBps=COST_BPS[mkt]||28,slipBps=SLIP_BPS[mkt]||12;
   const slipFactor=1+(dir==='buy'?1:-1)*(slipBps/10000);
   const entradaSimulada=R(entry*slipFactor,2);
   const id='tec-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
   const tese={
    id,tipo:'tecnica',dedup:dedupKey,status:'ativa',simulada:true,
    ticker:r.ticker,market:mkt,tf,estrategia:strat,dir,
    criadaEm:agora,expiraEm,validadeDias,
    cotacaoConfirmacao:R(x.price,2),cotacaoAtual:R(x.price,2),
    // Parâmetros originais IMUTÁVEIS
    originais:Object.freeze({
     entrada:entradaSimulada,gatilho:entry,stop,
     alvos:[t1,t2,N(pl.targetFinal)].filter(v=>v!==null),
     rr:R(rr,2),nota:R(x.score,1),costBps,slipBps
    }),
    confluencias:confluencesOf(x),
    estrutura:x.structure?.dow?.trend||x.elliott?.label||'Estrutura confirmada',
    sparkline:Array.isArray(x.sparkline)?x.sparkline.slice(-30):[],
    ajustes:[],// Qualquer ajuste futuro registrado separadamente
    mfeR:0,maeR:0,resultadoR:null,motivoEncerramento:null,encerradaEm:null
   };
   tecs.unshift(tese);
   // Etapa 6: Registra imediatamente no Forward Test prospectivo (imutável)
   fwds.unshift({
    id:'fwd-'+id,teseId:id,ticker:r.ticker,market:mkt,tf,estrategia:strat,dir,
    regime:x.structure?.dow?.trend||'indefinido',
    abertaEm:agora,encerradaEm:null,status:'aberta',
    entrada:entradaSimulada,stop,alvo:t2||t1,costBps,slipBps,
    mfeR:0,maeR:0,resultadoR:null,saida:null,motivo:null,duracaoDias:0
   });
   pushAureaEvent({
    tipo:'confirmacao_entrada',ticker:r.ticker,teseId:id,
    titulo:'Entrada confirmada ('+(dir==='buy'?'Compra':'Venda')+') · '+r.ticker,
    detalhe:'Estratégia '+strat+' em '+tf+' com nota '+fmt(x.score,1)+'/10 e R/R '+fmt(rr,2)+'.'
   });
   criadas++;
  }
 }

 lsSet(K.TEC,tecs.slice(0,250));
 lsSet(K.FWD,fwds.slice(0,400));
 lsSet(K.MEM,mems.slice(0,300));
 return {criadas,memoria};
}

/* Monitora teses técnicas + Forward Test + Memória contra candles/cotações (stop-first em conflito) */
function monitorWithQuote(ticker,quote){
 const px=N(quote?.c??quote?.px??quote);
 if(!(px>0))return;
 const hi=N(quote?.h)??px,lo=N(quote?.l)??px,op=N(quote?.o)??px;
 const tk=String(ticker||'').toUpperCase(),agoraMs=Date.now(),agora=new Date(agoraMs).toISOString();

 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]);
 let chT=false,chF=false,chM=false;

 for(const t of tecs){
  if(t.ticker!==tk||t.status!=='ativa')continue;
  t.cotacaoAtual=R(px,2);chT=true;
  const o=t.originais,dir=t.dir==='buy'?1:-1;
  const risk=Math.abs(o.entrada-o.stop)+(o.entrada*(o.costBps||28)/10000);
  if(!(risk>0))continue;
  const fav=(dir===1?(hi-o.entrada):(o.entrada-lo))/risk;
  const adv=(dir===1?(o.entrada-lo):(hi-o.entrada))/risk;
  if(fav>(t.mfeR||0))t.mfeR=R(fav,2);
  if(adv>(t.maeR||0))t.maeR=R(adv,2);

  const alvoPrincipal=o.alvos[1]||o.alvos[0];
  let exitPx=null,motivo=null;
  // Gap de abertura contra stop
  if((op-o.stop)*dir<=0){exitPx=op;motivo='gap_stop';}
  else{
   // Regra conservadora stop-first quando stop e alvo ocorrem no mesmo candle
   const hitStop=dir===1?lo<=o.stop:hi>=o.stop;
   const hitAlvo=alvoPrincipal!=null&&(dir===1?hi>=alvoPrincipal:lo<=alvoPrincipal);
   if(hitStop){exitPx=o.stop;motivo='stop';}
   else if(hitAlvo){exitPx=alvoPrincipal;motivo='alvo';}
   else if(Date.parse(t.expiraEm)<=agoraMs){exitPx=px;motivo='prazo';}
  }
  if(exitPx!==null){
   const cost=o.entrada*(o.costBps||28)/10000;
   const pnl=(exitPx-o.entrada)*dir-cost;
   t.status=motivo==='alvo'?'alvo_atingido':motivo==='prazo'?'expirada':'stopada';
   t.resultadoR=R(pnl/risk,2);t.motivoEncerramento=motivo;t.encerradaEm=agora;
   const fw=fwds.find(f=>f.teseId===t.id&&f.status==='aberta');
   if(fw){
    fw.status='encerrada';fw.saida=R(exitPx,2);fw.motivo=motivo;fw.resultadoR=t.resultadoR;
    fw.mfeR=t.mfeR;fw.maeR=t.maeR;fw.encerradaEm=agora;
    fw.duracaoDias=R(Math.max(0.1,(agoraMs-Date.parse(fw.abertaEm))/86400000),1);
    chF=true;
   }
   pushAureaEvent({
    tipo:motivo==='alvo'?'alvo_atingido':motivo==='prazo'?'prazo_encerrado':'stop_atingido',
    ticker:tk,teseId:t.id,
    titulo:(motivo==='alvo'?'Alvo atingido':motivo==='prazo'?'Tese encerrada por prazo':'Stop acionado')+' · '+tk,
    detalhe:'Resultado simulado: '+(t.resultadoR>=0?'+':'')+fmt(t.resultadoR,2)+'R (MFE '+fmt(t.mfeR,2)+'R / MAE '+fmt(t.maeR,2)+'R).'
   });
  }else if(alvoPrincipal!=null){
   const distAlvo=Math.abs(alvoPrincipal-px)/Math.abs(alvoPrincipal-o.entrada);
   if(distAlvo<=0.18){
    pushAureaEvent({tipo:'aproximacao_alvo',ticker:tk,teseId:t.id,titulo:'Aproximação de alvo · '+tk,detalhe:'Cotação atual '+fmt(px,2)+' próxima ao alvo '+fmt(alvoPrincipal,2)+'.'});
   }
  }
 }
 for(const m of mems){
  if(m.ticker!==tk||!(m.cotacaoDescarte>0))continue;
  m.cotacaoAtual=R(px,2);
  m.variacaoPct=R(((px/m.cotacaoDescarte)-1)*100*(m.dir==='buy'?1:-1),2);
  chM=true;
 }
 if(chT)lsSet(K.TEC,tecs);
 if(chF)lsSet(K.FWD,fwds);
 if(chM)lsSet(K.MEM,mems);
}

/* ---------- ETAPA 4: TESES FUNDAMENTALISTAS AUTOMÁTICAS ---------- */
function syncFromFundamentalRows(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0,deterioradas:0};
 const mkt=String(opts.market||'BR').toUpperCase(),agora=new Date().toISOString();
 const list=lsGet(K.FUND,[]);
 let criadas=0,deterioradas=0;

 for(const r of rows){
  const tk=String(r.ticker||'').toUpperCase();
  const px=N(r.preco??r.price),justo=N(r.justo??r.valorJusto);
  const nota=N(r.nota??r.score_quant_br??r.score_quant_us);
  const roe=N(r.roe),pl=N(r.pl),pvp=N(r.pvp),dy=N(r.dy),dlEb=N(r.dl_ebitda??r.divida_ebitda);
  if(!tk||!(px>0))continue;

  const existente=list.find(t=>t.ticker===tk&&t.status==='ativa');
  const margem=justo>0?((justo/px)-1)*100:null;
  if(existente){
   existente.cotacaoAtual=R(px,2);
   existente.margemAtual=margem!==null?R(margem,1):existente.margemAtual;
   // Monitorar deterioração de fundamentos ou perda de margem
   const deteriorou=(roe!==null&&roe<6)||(dlEb!==null&&dlEb>4.5)||(pl!==null&&pl<0);
   if(deteriorou&&!existente.alertaDeterioracao){
    existente.alertaDeterioracao='Atenção: deterioração nos fundamentos monitorados (ROE/Alavancagem/Lucro).';
    deterioradas++;
    pushAureaEvent({tipo:'deterioracao_fundamentos',ticker:tk,teseId:existente.id,titulo:'Alerta fundamentalista · '+tk,detalhe:existente.alertaDeterioracao});
   }
   continue;
  }

  // Critérios rigorosos: NÃO basta nota alta ou múltiplo baixo isolado
  const qualidadeOk=nota!==null&&nota>=68&&roe!==null&&roe>=12&&(dlEb===null||dlEb<=3.2)&&(pl===null||(pl>2&&pl<=28));
  const valuationOk=margem!==null&&margem>=15;
  if(!qualidadeOk||!valuationOk)continue;

  const id='fnd-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const riscos=[];
  if(dlEb!==null&&dlEb>2.2)riscos.push('Alavancagem moderada (Dív.Líq/EBITDA '+fmt(dlEb,2)+'x)');
  if(pl!==null&&pl<5)riscos.push('Múltiplo baixo exige verificação de ciclicidade / value trap');
  if(!riscos.length)riscos.push('Risco setorial, execução operacional e revisão de margem');
  list.unshift({
   id,tipo:'fundamentalista',status:'ativa',simulada:true,
   ticker:tk,empresa:String(r.empresa||r.name||tk),setor:String(r.setor||'—'),market:mkt,
   criadaEm:agora,horizonte:'12 a 36 meses',
   precoInicial:R(px,2),cotacaoAtual:R(px,2),valorJusto:R(justo,2),
   margemSeguranca:R(margem,1),margemAtual:R(margem,1),nota:R(nota,1),
   fundamentos:{roe:R(roe,1),pl:R(pl,1),pvp:R(pvp,2),dy:R(dy,1),dl_ebitda:R(dlEb,2)},
   premissas:'Qualidade (ROE ≥ 12%, alavancagem controlada) + margem de segurança ≥ 15% sobre valor justo estimado.',
   motivos:['Nota quantitativa '+fmt(nota,1),'Margem de segurança '+fmt(margem,1)+'%','ROE '+fmt(roe,1)+'%'],
   riscos,alertaDeterioracao:null
  });
  criadas++;
 }
 lsSet(K.FUND,list.slice(0,120));
 return {criadas,deterioradas};
}

/* ---------- ETAPA 5: RADAR DE DUPLA CONFLUÊNCIA ---------- */
function classificarDuplaConfluencia(fundRows,tecRows){
 const fMap=new Map((fundRows||[]).map(r=>[String(r.ticker||'').toUpperCase(),r]));
 const tMap=new Map((tecRows||[]).map(r=>[String(r.ticker||'').toUpperCase(),r]));
 const allTickers=new Set([...fMap.keys(),...tMap.keys()]);
 const out={dupla_confirmada:[],fund_aguardando:[],apenas_tecnica:[],insuficiente:[]};
 const duplasSalvas=lsGet(K.DUPLA,[]);
 const agora=new Date().toISOString();

 for(const tk of allTickers){
  const f=fMap.get(tk),t=tMap.get(tk);
  const fNota=N(f?.nota??f?.score_quant_br??f?.score_quant_us);
  const fJusto=N(f?.justo),fPx=N(f?.preco);
  const fQual=Boolean(f&&fNota>=65&&N(f.roe)>=10&&(fJusto&&fPx?fJusto>fPx*1.1:true));
  const tBuy=t?.buy?.valid&&t.buy.eligible;
  const tSell=t?.sell?.valid&&t.sell.eligible;
  const tConf=Boolean(tBuy||tSell);
  const dir=tBuy?'buy':tSell?'sell':'buy';
  const x=dir==='buy'?t?.buy:t?.sell;

  if(fQual&&tConf){
   const item={ticker:tk,categoria:'dupla_confirmada',notaFund:R(fNota,1),notaTec:R(x.score,1),dir,preco:R(x.price||fPx,2),justo:R(fJusto,2),rr:R(x.plan?.rr,2),market:t.market||'BR'};
   out.dupla_confirmada.push(item);
   if(!duplasSalvas.some(d=>d.ticker===tk&&d.status==='ativa')){
    duplasSalvas.unshift({
     id:'dup-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),
     tipo:'dupla',status:'ativa',simulada:true,ticker:tk,market:item.market,dir,
     criadaEm:agora,notaFund:item.notaFund,notaTec:item.notaTec,
     precoInicial:item.preco,valorJusto:item.justo,
     entrada:R(x.plan?.entry,2),stop:R(x.plan?.stop,2),alvo:R(x.plan?.target2a||x.plan?.target1,2),rr:item.rr
    });
   }
  }else if(fQual&&!tConf){
   out.fund_aguardando.push({ticker:tk,categoria:'fund_aguardando',notaFund:R(fNota,1),notaTec:R(t?.buy?.score,1),preco:R(fPx,2),justo:R(fJusto,2),market:'BR'});
  }else if(!fQual&&tConf){
   out.apenas_tecnica.push({ticker:tk,categoria:'apenas_tecnica',notaFund:R(fNota,1),notaTec:R(x.score,1),dir,preco:R(x.price,2),rr:R(x.plan?.rr,2),market:t.market||'BR'});
  }else{
   out.insuficiente.push({ticker:tk,categoria:'insuficiente'});
  }
 }
 lsSet(K.DUPLA,duplasSalvas.slice(0,80));
 return out;
}

/* ---------- ETAPA 6: MÉTRICAS DO FORWARD TEST ---------- */
function calcularMetricasForward(lista){
 const all=Array.isArray(lista)?lista:lsGet(K.FWD,[]);
 const closed=all.filter(x=>x.status==='encerrada'&&N(x.resultadoR)!==null);
 const open=all.filter(x=>x.status==='aberta');
 const wins=closed.filter(x=>x.resultadoR>0),losses=closed.filter(x=>x.resultadoR<=0);
 const n=closed.length;
 const grossW=wins.reduce((a,x)=>a+x.resultadoR,0),grossL=Math.abs(losses.reduce((a,x)=>a+x.resultadoR,0));
 const totalR=R(closed.reduce((a,x)=>a+x.resultadoR,0),2)||0;
 let eq=0,peak=0,maxDd=0;
 for(const tr of [...closed].reverse()){eq+=tr.resultadoR;if(eq>peak)peak=eq;const dd=peak-eq;if(dd>maxDd)maxDd=dd;}
 const avgDays=n?R(closed.reduce((a,x)=>a+(N(x.duracaoDias)||0),0)/n,1):null;
 const mfe=n?R(closed.reduce((a,x)=>a+(N(x.mfeR)||0),0)/n,2):null;
 const mae=n?R(closed.reduce((a,x)=>a+(N(x.maeR)||0),0)/n,2):null;
 return {
  total:all.length,abertas:open.length,encerradas:n,
  winRate:n?R((wins.length/n)*100,1):null,
  expectancyR:n?R(totalR/n,3):null,
  profitFactor:grossL>0?R(grossW/grossL,2):(grossW>0?9.99:null),
  maxDrawdownR:n?R(maxDd,2):0,
  totalR,tempoMedioDias:avgDays,mfeMedioR:mfe,maeMedioR:mae
 };
}

function resumoPorEstrategia(stratId){
 const fwds=lsGet(K.FWD,[]).filter(x=>x.estrategia===stratId);
 return calcularMetricasForward(fwds);
}

/* ---------- ETAPA 7: RANKING DE ESTRATÉGIAS ---------- */
function rankingEstrategias(){
 const fwds=lsGet(K.FWD,[]);
 const ids=root.DiarioEstrategiasBiblioteca?.list?.().map(x=>({id:x.id,nome:x.nome,regime:x.favoravel?.[0]||'—'}))||
  [{id:'fibo',nome:'Fibonaccing'},{id:'pisani',nome:'Pisani'},{id:'minervini',nome:'Minervini'},{id:'oneil',nome:'O\'Neil'},{id:'pocket',nome:'Pocket Pivot'},{id:'stormer',nome:'Stormer'},{id:'lemos',nome:'Lemos'},{id:'pring',nome:'Pring'}];
 return ids.map(st=>{
  const m=calcularMetricasForward(fwds.filter(x=>x.estrategia===st.id));
  const consistencia=m.encerradas>=10&&m.expectancyR>0&&m.maxDrawdownR<6?'Alta':m.encerradas>=5?'Em formação':'Amostra inicial';
  return {id:st.id,nome:st.nome,regimeFavoravel:st.regime,prospectivo:m,consistencia};
 }).sort((a,b)=>(b.prospectivo.expectancyR??-99)-(a.prospectivo.expectancyR??-99)||b.prospectivo.total-a.prospectivo.total);
}

/* ---------- ETAPA 8: CARTEIRAS VIRTUAIS SIMULADAS ---------- */
function carteirasVirtuais(){
 const capInicial=100000,riscoPct=0.01;
 const fwds=lsGet(K.FWD,[]),funds=lsGet(K.FUND,[]),duplas=lsGet(K.DUPLA,[]);
 const calcTec=list=>{
  const closed=list.filter(x=>x.status==='encerrada'&&N(x.resultadoR)!==null);
  let cap=capInicial,peak=capInicial,dd=0;
  for(const tr of [...closed].reverse()){
   cap+=cap*riscoPct*tr.resultadoR;
   if(cap>peak)peak=cap;
   const d=(peak-cap)/peak*100;if(d>dd)dd=d;
  }
  const abertas=list.filter(x=>x.status==='aberta').length;
  return {capitalInicial:capInicial,capitalAtual:R(cap,2),retornoPct:R((cap/capInicial-1)*100,2),drawdownPct:R(dd,2),posicoesAbertas:abertas,encerradas:closed.length,exposicaoPct:R(Math.min(100,abertas*10),1),benchmark:'IBOV / S&P 500'};
 };
 const calcFund=list=>{
  const ativas=list.filter(x=>x.status==='ativa'&&x.precoInicial>0);
  const ret=ativas.length?ativas.reduce((a,x)=>a+(((x.cotacaoAtual||x.precoInicial)/x.precoInicial)-1)*100,0)/ativas.length:0;
  return {capitalInicial:capInicial,capitalAtual:R(capInicial*(1+ret/100),2),retornoPct:R(ret,2),drawdownPct:0,posicoesAbertas:ativas.length,encerradas:list.length-ativas.length,exposicaoPct:R(Math.min(100,ativas.length*8),1),benchmark:'IBOV'};
 };
 return [
  {id:'cart-tec',nome:'Carteira Virtual Técnica',regra:'Risco 1% por sinal confirmado · Stop-first · Custos/slippage',isolada:true,...calcTec(fwds)},
  {id:'cart-fund',nome:'Carteira Virtual Fundamentalista',regra:'Peso igualitário · Qualidade + Margem ≥ 15%',isolada:true,...calcFund(funds)},
  {id:'cart-dupla',nome:'Carteira Virtual Dupla Confluência',regra:'Somente ativos aprovados em Fundamentos + Técnico',isolada:true,...calcFund(duplas)}
 ];
}

/* ---------- ETAPA 11: UI DA CENTRAL INTELIGENTE DE TESES ---------- */
function renderCentralTeses(manualHtml){
 const sub=lsGet(K.SUB,'tec');
 const tecs=lsGet(K.TEC,[]),funds=lsGet(K.FUND,[]),duplas=lsGet(K.DUPLA,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]),evs=lsGet(K.EV,[]);
 const nav=[
  ['tec','Teses técnicas ('+tecs.length+')'],
  ['fund','Fundamentalistas ('+funds.length+')'],
  ['dupla','Dupla confluência ('+duplas.length+')'],
  ['fwd','Forward Test ('+fwds.length+')'],
  ['cart','Carteiras virtuais'],
  ['rank','Ranking estratégias'],
  ['mem','Memória ('+mems.length+')'],
  ['manual','Teses manuais']
 ];
 const head='<div class="rtq-shell">'+
  '<header class="rtq-head"><div><p class="rtq-kicker">CENTRAL INTELIGENTE DE TESES · AMBIENTE SIMULADO</p><h2>Teses, Forward Test e Carteiras Virtuais</h2><p class="rtq-sub">Monitoramento determinístico por código · sem ordens reais · isolado do patrimônio real e do Profit.</p></div>'+
  '<div class="rtq-hacts"><button type="button" class="btn s" data-eb-open="fibo">Biblioteca de Estratégias</button></div></header>'+
  '<nav class="rtq-tabs" role="tablist" aria-label="Sub-abas da Central de Teses">'+nav.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(sub===k)+'" class="'+(sub===k?'on':'')+'" data-rtq-sub="'+k+'">'+E(lbl)+'</button>').join('')+'</nav>';

 let body='';
 if(sub==='manual'){
  body=manualHtml||'<p class="rtq-empty">Nenhuma tese manual cadastrada.</p>';
 }else if(sub==='tec'){
  body=tecs.length?'<div class="rtq-grid">'+tecs.slice(0,40).map(t=>{
   const o=t.originais||{},cur=CURR[t.market]||'R$';
   return '<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(t.ticker)+'</b> <small>'+E(t.market)+' · '+E(t.tf)+' · '+E(t.estrategia)+'</small></div><span class="rtq-pill '+E(t.status)+'">'+E(t.status.replace('_',' '))+'</span></div>'+
    '<div class="rtq-kv"><div><span>Entrada sim.</span><b>'+cur+' '+fmt(o.entrada)+'</b></div><div><span>Stop orig.</span><b>'+cur+' '+fmt(o.stop)+'</b></div><div><span>Alvo orig.</span><b>'+cur+' '+fmt(o.alvos?.[1]||o.alvos?.[0])+'</b></div><div><span>R/R · Nota</span><b>'+fmt(o.rr)+' · '+fmt(o.nota,1)+'</b></div><div><span>MFE / MAE</span><b>'+fmt(t.mfeR)+'R / '+fmt(t.maeR)+'R</b></div><div><span>Resultado</span><b>'+(t.resultadoR!=null?(t.resultadoR>=0?'+':'')+fmt(t.resultadoR)+'R':'Em aberto')+'</b></div></div>'+
    '<p class="rtq-meta">Confluências: '+E((t.confluencias||[]).join(' · ')||'—')+' · Validade: '+E(t.validadeDias)+'d</p>'+
    '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(t.ticker)+'">Terminal</button><button type="button" class="btn s" data-eb-open="'+E(t.estrategia)+'">Estratégia</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="tecnica">Parecer Áurea</button></div></article>';
  }).join('')+'</div>':'<p class="rtq-empty">Nenhuma tese técnica automática registrada ainda. Execute a varredura no Scanner Técnico — sinais confirmados em candles fechados com R/R ≥ 1,5 são registrados automaticamente aqui.</p>';
 }else if(sub==='fund'){
  body=funds.length?'<div class="rtq-grid">'+funds.slice(0,40).map(t=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(t.ticker)+'</b> <small>'+E(t.empresa)+' · '+E(t.setor)+'</small></div><span class="rtq-pill ativa">Margem '+fmt(t.margemSeguranca,1)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Preço inicial</span><b>R$ '+fmt(t.precoInicial)+'</b></div><div><span>Valor justo</span><b>R$ '+fmt(t.valorJusto)+'</b></div><div><span>Nota</span><b>'+fmt(t.nota,1)+'</b></div><div><span>ROE / P/L</span><b>'+fmt(t.fundamentos?.roe,1)+'% / '+fmt(t.fundamentos?.pl,1)+'</b></div></div>'+
   '<p class="rtq-meta">Premissas: '+E(t.premissas)+'</p><p class="rtq-meta">Riscos: '+E((t.riscos||[]).join(' · '))+'</p>'+
   (t.alertaDeterioracao?'<p class="rtq-warn">'+E(t.alertaDeterioracao)+'</p>':'')+
   '<div class="rtq-acts"><button type="button" class="btn s" data-fa-abrir="'+E(t.ticker)+'">Ficha</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>').join('')+'</div>'
   :'<p class="rtq-empty">Nenhuma tese fundamentalista automática gerada ainda. Abra o Ranking Fundamentalista para sincronizar automaticamente ativos que atendem a qualidade + margem de segurança ≥ 15%.</p>';
 }else if(sub==='dupla'){
  body=duplas.length?'<div class="rtq-grid">'+duplas.map(d=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(d.ticker)+'</b> <small>Dupla Confluência · '+E(d.market)+'</small></div><span class="rtq-pill ativa">Fund. '+fmt(d.notaFund,1)+' · Téc. '+fmt(d.notaTec,1)+'</span></div>'+
   '<div class="rtq-kv"><div><span>Entrada</span><b>'+fmt(d.entrada)+'</b></div><div><span>Stop</span><b>'+fmt(d.stop)+'</b></div><div><span>Alvo Téc.</span><b>'+fmt(d.alvo)+'</b></div><div><span>Valor Justo</span><b>'+fmt(d.valorJusto)+'</b></div></div>'+
   '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(d.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(d.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>').join('')+'</div>'
   :'<p class="rtq-empty">Nenhum ativo com Dupla Confluência confirmada no momento (exige aprovação simultânea em Qualidade/Valuation Fundamentalista + Setup Técnico confirmado).</p>';
 }else if(sub==='fwd'){
  const m=calcularMetricasForward(fwds);
  body='<div class="rtq-kpis">'+
   [['Sinais prospectivos',m.total],['Em aberto',m.abertas],['Encerradas',m.encerradas],['Acerto',m.winRate!=null?fmt(m.winRate,1)+'%':'N/D'],['Expectativa',m.expectancyR!=null?fmt(m.expectancyR,3)+'R':'N/D'],['Profit Factor',m.profitFactor!=null?fmt(m.profitFactor,2):'N/D'],['Max Drawdown',fmt(m.maxDrawdownR,2)+'R'],['MFE / MAE médio',(m.mfeMedioR!=null?fmt(m.mfeMedioR,2)+'R':'N/D')+' / '+(m.maeMedioR!=null?fmt(m.maeMedioR,2)+'R':'N/D')]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<p class="rtq-sub">Regras: registro no momento do sinal, custos e slippage estimados, tratamento de gaps e critério conservador stop-first. Operações perdedoras nunca são excluídas.</p>'+
   (evs.length?'<section class="rtq-events"><h4>Acompanhamento Inteligente da Áurea ('+evs.length+' eventos)</h4>'+evs.slice(0,8).map(ev=>'<div class="rtq-ev"><b>'+E(ev.titulo)+'</b><span>'+E(ev.detalhe)+'</span></div>').join('')+'</section>':'');
 }else if(sub==='cart'){
  const cs=carteirasVirtuais();
  body='<div class="rtq-grid">'+cs.map(c=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(c.nome)+'</b><small>'+E(c.regra)+'</small></div><span class="rtq-pill ativa">SIMULADA</span></div>'+
   '<div class="rtq-kv"><div><span>Capital inicial</span><b>R$ '+fmt(c.capitalInicial,0)+'</b></div><div><span>Capital virtual</span><b>R$ '+fmt(c.capitalAtual,0)+'</b></div><div><span>Retorno</span><b>'+(c.retornoPct>=0?'+':'')+fmt(c.retornoPct,2)+'%</b></div><div><span>Drawdown máx.</span><b>'+fmt(c.drawdownPct,2)+'%</b></div><div><span>Posições / Exp.</span><b>'+c.posicoesAbertas+' ('+fmt(c.exposicaoPct,0)+'%)</b></div><div><span>Benchmark</span><b>'+E(c.benchmark)+'</b></div></div></article>').join('')+'</div>';
 }else if(sub==='rank'){
  const rk=rankingEstrategias();
  body='<div class="scr-table-wrap"><table class="tech-table"><thead><tr><th>Estratégia</th><th>Amostra Fwd</th><th>Acerto Fwd</th><th>Exp. (R)</th><th>PF</th><th>DD Máx (R)</th><th>Consistência</th><th>Ficha</th></tr></thead><tbody>'+
   rk.map(r=>'<tr><th>'+E(r.nome)+'</th><td class="tech-num">'+r.prospectivo.total+' ('+r.prospectivo.encerradas+' enc.)</td><td class="tech-num">'+(r.prospectivo.winRate!=null?fmt(r.prospectivo.winRate,1)+'%':'N/D')+'</td><td class="tech-num">'+(r.prospectivo.expectancyR!=null?fmt(r.prospectivo.expectancyR,3)+'R':'N/D')+'</td><td class="tech-num">'+(r.prospectivo.profitFactor!=null?fmt(r.prospectivo.profitFactor,2):'N/D')+'</td><td class="tech-num">'+fmt(r.prospectivo.maxDrawdownR,2)+'R</td><td>'+E(r.consistencia)+'</td><td><button type="button" data-eb-open="'+E(r.id)+'">Estudar</button></td></tr>').join('')+'</tbody></table></div>';
 }else if(sub==='mem'){
  body=mems.length?'<div class="scr-table-wrap"><table class="tech-table"><thead><tr><th>Ativo</th><th>Estratégia</th><th>Motivo do descarte</th><th>Nota</th><th>Cot. descarte</th><th>Atual</th><th>Evolução</th></tr></thead><tbody>'+
   mems.slice(0,50).map(m=>'<tr><th>'+E(m.ticker)+'</th><td>'+E(m.estrategia)+'</td><td>'+E(m.motivoDescarte)+'</td><td class="tech-num">'+fmt(m.nota,1)+'</td><td class="tech-num">'+fmt(m.cotacaoDescarte)+'</td><td class="tech-num">'+fmt(m.cotacaoAtual)+'</td><td class="tech-num">'+(m.variacaoPct>=0?'+':'')+fmt(m.variacaoPct,2)+'%</td></tr>').join('')+'</tbody></table></div>'
   :'<p class="rtq-empty">Nenhuma oportunidade descartada registrada na memória ainda. Sinais incompletos e falsos rompimentos passam a ser auditados aqui sem misturar com as teses simuladas.</p>';
 }
 return head+'<div class="rtq-body">'+body+'</div></div>';
}

function listarOportunidadesPorEstrategia(stratId){
 return lsGet(K.TEC,[]).filter(t=>t.status==='ativa'&&t.estrategia===stratId).map(t=>({
  ticker:t.ticker,market:t.market,tf:t.tf,score:t.originais?.nota,rr:t.originais?.rr
 }));
}

if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{
  const el=e.target?.closest?.('[data-rtq-sub],[data-rtq-aurea]');
  if(!el)return;
  e.preventDefault();
  if(el.dataset.rtqSub){
   lsSet(K.SUB,el.dataset.rtqSub);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqAurea&&typeof root.DiarioConselhoIA==='function'){
   const tk=el.dataset.rtqAurea,tipo=el.dataset.rtqTipo||'ativo';
   const ed=tipo==='munger'?'munger':'ativo';
   const pr=ed==='munger'
    ?'Faça avaliação crítica rigorosa (inversão de risco, falhas estruturais, qualidade do lucro e gatilho de invalidação) para a tese monitorada de '+tk+'.'
    :'Faça parecer objetivo de acompanhamento da tese técnica monitorada de '+tk+' (estrutura, força relativa, risco/retorno e condição de invalidação).';
   root.DiarioConselhoIA(ed,(ed==='munger'?'Munger Crítico · ':'Acompanhamento Áurea · ')+tk,pr);
  }
 });
}

const api=Object.freeze({
 VERSION:'v1083',syncFromTechnicalScan,monitorWithQuote,syncFromFundamentalRows,
 classificarDuplaConfluencia,calcularMetricasForward,resumoPorEstrategia,
 rankingEstrategias,carteirasVirtuais,renderCentralTeses,listarOportunidadesPorEstrategia
});
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.DiarioResearchTeses=api;root.DiarioResearchForward=api;}
})(typeof window!=='undefined'?window:globalThis);
