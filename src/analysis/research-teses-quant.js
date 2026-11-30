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
 SUB:'diario-teses-subtab-v1083',
 MENSAL:'diario-carteira-mensal-v1122',
 OPCOES:'diario-carteira-opcoes-v1122',
 REL:'diario-relatorios-teses-v1122'
};
const COST_BPS={BR:28,US:18,CRYPTO:36};
const SLIP_BPS={BR:12,US:8,CRYPTO:18};
const BENCH={BR:'IBOV',US:'S&P 500',CRYPTO:'BTCUSDT'};
const CURR={BR:'R$',US:'US$',CRYPTO:'US$'};
const normNota100=r=>{
 const raw=N(r?.score_quant_br??r?.score_quant_us??r?.raw?.score_quant_br??r?.raw?.score_quant_us);
 if(raw!==null)return raw<=5?raw*25:raw;
 const n=N(r?.nota);
 if(n===null)return null;
 return n<=5?n*25:n;
};
const ehBanco=r=>/financ|banc|segur/i.test(String(r?.setor||r?.sector||'')+' '+String(r?.segmento||''));
const OPCOES_LIQUIDAS=new Set(['PETR4','VALE3','BBAS3','ITUB4','B3SA3','BBDC4','WEGE3','PRIO3','VBBR3','RENT3','ABEV3','GGBR4','EMBR3','SBSP3','ELET3','SUZB3','CSNA3','LREN3','RADL3','ITSA4','BBSE3','CMIG4','CPLE6','CSAN3','CYRE3','EQTL3','HAPV3','HYPE3','JBSS3','KLBN11','MGLU3','MRFG3','MULT3','NTCO3','PETR3','PSSA3','RAIL3','RDOR3','SANB11','TIMS3','TOTS3','UGPA3','USIM5','VIVT3','ASAI3','ENGI11','FLRY3','SAPR11','GMAT3']);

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
  const px=N(r.preco??r.price),justo=N(r.justo??r.valorJusto??r.graham??r.bazin);
  const nota=normNota100(r);
  const roe=N(r.roe),pl=N(r.pl),pvp=N(r.pvp),dy=N(r.dy),dlEb=N(r.div_liq_ebitda??r.dl_ebitda??r.divida_ebitda);
  if(!tk||!(px>0))continue;

  const existente=list.find(t=>t.ticker===tk&&t.status==='ativa');
  const margem=justo>0?((justo/px)-1)*100:null;
  if(existente){
   existente.cotacaoAtual=R(px,2);
   existente.margemAtual=margem!==null?R(margem,1):existente.margemAtual;
   // Monitorar deterioração de fundamentos ou perda de margem
   const deteriorou=(roe!==null&&roe<6)||(!ehBanco(r)&&dlEb!==null&&dlEb>4.5)||(pl!==null&&pl<0);
   if(deteriorou&&!existente.alertaDeterioracao){
    existente.alertaDeterioracao='Atenção: deterioração nos fundamentos monitorados (ROE/Alavancagem/Lucro).';
    deterioradas++;
    pushAureaEvent({tipo:'deterioracao_fundamentos',ticker:tk,teseId:existente.id,titulo:'Alerta fundamentalista · '+tk,detalhe:existente.alertaDeterioracao});
   }
   continue;
  }

  // Critérios rigorosos: NÃO basta nota alta ou múltiplo baixo isolado
  const qualidadeOk=nota!==null&&nota>=62&&roe!==null&&roe>=12&&(ehBanco(r)||dlEb===null||dlEb<=3.2)&&(pl===null||(pl>2&&pl<=28));
  const valuationOk=margem!==null&&margem>=15;
  if(!qualidadeOk||!valuationOk)continue;

  const id='fnd-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const riscos=[];
  if(!ehBanco(r)&&dlEb!==null&&dlEb>2.2)riscos.push('Alavancagem moderada (Dív.Líq/EBITDA '+fmt(dlEb,2)+'x)');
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
  const fNota=normNota100(f);
  const fJusto=N(f?.justo),fPx=N(f?.preco);
  const fQual=Boolean(f&&fNota>=62&&N(f.roe)>=10&&(fJusto&&fPx?fJusto>fPx*1.1:true));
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
 const base=[
  {id:'cart-tec',nome:'Carteira Virtual Swing Trade',regra:'Risco 1% por sinal confirmado · Stop-first · Custos/slippage',isolada:true,...calcTec(fwds)},
  {id:'cart-fund',nome:'Carteira Virtual Fundamentalista',regra:'Peso igualitário · Qualidade + Margem ≥ 15%',isolada:true,...calcFund(funds)},
  {id:'cart-dupla',nome:'Carteira Virtual Dupla Confluência',regra:'Somente ativos aprovados em Fundamentos + Técnico',isolada:true,...calcFund(duplas)}
 ];
 if(!arguments[0]?.incluirMesa)return base;
 const mens=lsGet(K.MENSAL,null);
 const mRet=mens&&mens.posicoes?.length?R(mens.posicoes.reduce((s,p)=>s+(p.retornoPct||0),0)/mens.posicoes.length,2):0;
 const ops=lsGet(K.OPCOES,[]);
 const oAtv=ops.filter(o=>o.status==='ativa');
 const oRet=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,2):0;
 return [
  {id:'cart-mensal',nome:'Carteira Mensal Quant (Top 12)',regra:'Pesos iguais · Saúde ≥ 2,8/5 + F-Score + Magic Formula · Histerese mensal',isolada:true,capitalInicial:capInicial,capitalAtual:R(capInicial*(1+mRet/100),2),retornoPct:mRet,drawdownPct:0,posicoesAbertas:mens?.posicoes?.length||0,encerradas:mens?.historico?.length||0,exposicaoPct:mens?.posicoes?.length?100:0,benchmark:'IBOV'},
  base[0],
  {id:'cart-opcoes',nome:'Carteira Virtual de Opções',regra:'Somente risco definido (Trav. Alta/Baixa/Collar) · Zero venda descoberta',isolada:true,capitalInicial:capInicial,capitalAtual:R(capInicial*(1+(oRet*0.15)/100),2),retornoPct:oRet,drawdownPct:0,posicoesAbertas:oAtv.length,encerradas:ops.length-oAtv.length,exposicaoPct:R(Math.min(25,oAtv.length*3),1),benchmark:'CDI / IBOV'},
  base[1],
  base[2]
 ];
}

/* ---------- v1122: MODELOS QUANTITATIVOS (SAÚDE 0–5, PIOTROSKI 0–9, MAGIC FORMULA) ---------- */
function avaliarQuantAcao(r){
 const px=N(r?.preco??r?.price),pl=N(r?.pl),pvp=N(r?.pvp),ev=N(r?.ev_ebitda),dy=N(r?.dy);
 const roe=N(r?.roe),roic=N(r?.roic),ml=N(r?.margem_liquida??r?.margem_liq),fcf=N(r?.fcf_yield);
 const dl=N(r?.div_liq_ebitda??r?.dl_ebitda??r?.divida_ebitda),pay=N(r?.payout??r?.payout_implicito);
 const mom=N(r?.momentum??r?.momentum_12_1??r?.mom),mm200=N(r?.mm200??r?.dist_mm200_pct),rsi=N(r?.rsi??r?.rsi_14);
 const g1=N(r?.g1),cagr3=N(r?.cagr3),peg=N(r?.pegC??r?.peg);
 const justo=N(r?.justo??r?.graham??r?.bazin);
 const margem=justo>0&&px>0?((justo/px)-1)*100:null;
 const banco=ehBanco(r);

 // 1. Piotroski Proxy / Qualidade Operacional (0 a 9)
 let fscore=0;
 if(pl!==null&&pl>0)fscore++;
 if(roe!==null&&roe>=12)fscore++;
 if((banco&&roe!==null&&roe>=15)||(roic!==null&&roic>=10))fscore++;
 if(fcf!==null&&fcf>=4)fscore++;
 if(ml!==null&&ml>=8)fscore++;
 if(banco||(dl!==null&&dl<=2.5))fscore++;
 if((g1!==null&&g1>0)||(cagr3!==null&&cagr3>0))fscore++;
 if(pay===null||(pay>=15&&pay<=90))fscore++;
 if((mm200!==null&&mm200>0)||(mom!==null&&mom>0))fscore++;

 // 2. Saúde Financeira (0 a 5,0)
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const pRent=roe!==null?clamp((roe-4)/20,0,1)*5:2.2;
 const pCaixa=fcf!==null?clamp(fcf/12,0,1)*5:(ml!==null?clamp(ml/20,0,1)*5:2.3);
 const pDiv=banco?3.6:(dl!==null?clamp((4.5-dl)/4.5,0,1)*5:2.8);
 const pVal=pl!==null&&pl>0?clamp((22-pl)/16,0,1)*5:1.5;
 const pMom=mom!==null?clamp((mom+20)/60,0,1)*5:2.4;
 const saude5=R((pRent*0.28+pCaixa*0.24+pDiv*0.20+pVal*0.18+pMom*0.10),2);

 // 3. Magic Formula (Greenblatt: Earnings Yield + ROIC)
 const ey=ev!==null&&ev>1?(100/ev):(pl!==null&&pl>1?(100/pl):0);
 const magicScore=R(clamp(ey*2.2,0,50)+clamp((roic??roe??0)*2.0,0,50),1);

 // 4. Score Mensal Composto (0 a 100)
 const sBase=normNota100(r)??50;
 const sVal=margem!==null?clamp(50+margem*1.1,0,100):(pVal*20);
 const sMom=clamp(50+(mom??0)*0.7+(mm200!==null&&mm200>0?8:0),0,100);
 const scoreMensal=R(sBase*0.25+(saude5*20)*0.30+magicScore*0.20+sVal*0.15+sMom*0.10,1);

 // 5. Justificativa objetiva em 1 linha (zero adjetivo sem número)
 const tags=[];
 tags.push('Saúde '+fmt(saude5,2)+'/5');
 tags.push('F-Score '+fscore+'/9');
 if(fcf!==null&&fcf>0)tags.push('FCF '+fmt(fcf,1)+'%');
 else if(roe!==null)tags.push('ROE '+fmt(roe,1)+'%');
 if(ev!==null&&ev>0)tags.push('EV/EBITDA '+fmt(ev,1)+'x');
 else if(pl!==null&&pl>0)tags.push('P/L '+fmt(pl,1)+'x');
 if(peg!==null&&peg>0&&peg<2.5)tags.push('PEG '+fmt(peg,2));
 if(margem!==null&&margem>0)tags.push('Margem +'+fmt(margem,0)+'%');
 if(dy!==null&&dy>=5)tags.push('DY '+fmt(dy,1)+'%');

 return {
  ticker:String(r?.ticker||'').toUpperCase(),
  empresa:String(r?.empresa||r?.company_name||r?.ticker||''),
  setor:String(r?.setor||r?.sector||'Outros'),
  preco:R(px,2),justo:R(justo,2),margem:R(margem,1),
  liquidez:N(r?.liquidez??r?.liquidez_diaria_brl)||0,
  pl:R(pl,1),ev:R(ev,1),roe:R(roe,1),roic:R(roic,1),fcf:R(fcf,1),dy:R(dy,1),dl:R(dl,2),
  mom:R(mom,1),mm200:R(mm200,1),rsi:R(rsi,1),
  fscore,saude5,magicScore,scoreMensal,banco,
  motivo:tags.slice(0,5).join(' · ')
 };
}

/* ---------- v1122: CARTEIRA MENSAL QUANT (12 AÇÕES · PESOS IGUAIS · HISTERESE DIA 1º) ---------- */
function rebalancearCarteiraMensal(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return lsGet(K.MENSAL,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.MENSAL,null);
 const forcar=!!opts.forcar;

 const avaliados=rows.map(avaliarQuantAcao).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=1e6&&a.pl>0&&a.pl<=35&&a.saude5>=2.7&&(a.banco||a.dl===null||a.dl<=3.8)
 ).sort((a,b)=>b.scoreMensal-a.scoreMensal);
 const mapaAtual=new Map(avaliados.map((a,idx)=>[a.ticker,{...a,rank:idx+1}]));
 const mapaBruto=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price)]));

 // Se já existe carteira neste mês e não foi pedido rebalanceamento forçado: apenas atualiza cotações ao vivo
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar){
  let ch=false;
  for(const p of atual.posicoes){
   const px=mapaBruto.get(p.ticker)??mapaAtual.get(p.ticker)?.preco;
   if(px>0&&px!==p.precoAtual){
    p.precoAtual=R(px,2);
    p.retornoPct=R(((px/p.precoEntrada)-1)*100,2);
    ch=true;
   }
  }
  atual.atualizadaEm=agoraIso;
  if(ch)lsSet(K.MENSAL,atual);
  return atual;
 }

 // Montagem da 1ª carteira ou Rebalanceamento mensal com Histerese (entra Top 12, sai apenas se < Top 25 ou saúde < 2.5)
 const alvoN=12,maxSetor=3;
 const escolhidas=[],setorCnt={};
 const hist=Array.isArray(atual?.historico)?[...atual.historico]:[];
 const logRebal=Array.isArray(atual?.rebalanceamentos)?[...atual.rebalanceamentos]:[];

 // 1) Preservar posições já existentes que continuam saudáveis e no Top 25 (histerese anti-giro)
 if(atual?.posicoes?.length){
  for(const p of atual.posicoes){
   const av=mapaAtual.get(p.ticker);
   const px=mapaBruto.get(p.ticker)??av?.preco??p.precoAtual??p.precoEntrada;
   const ret=R(((px/p.precoEntrada)-1)*100,2);
   if(av&&av.rank<=25&&av.saude5>=2.5&&(setorCnt[av.setor]||0)<maxSetor&&escolhidas.length<alvoN){
    setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
    escolhidas.push({...p,precoAtual:R(px,2),retornoPct:ret,saude5:av.saude5,fscore:av.fscore,scoreMensal:av.scoreMensal,motivo:av.motivo,mantida:true});
   }else{
    hist.unshift({ticker:p.ticker,empresa:p.empresa,entradaEm:p.entradaEm,saidaEm:agoraIso,precoEntrada:p.precoEntrada,precoSaida:R(px,2),retornoPct:R(ret-0.4,2),motivoSaida:av?'Saiu do Top 25 (rank #'+av.rank+') ou saúde '+fmt(av.saude5,1)+'/5':'Fora dos critérios de liquidez/fundamentos'});
   }
  }
 }

 // 2) Preencher vagas abertas com as melhores do ranking (máx. 3 por setor)
 const jaTem=new Set(escolhidas.map(x=>x.ticker));
 const entradasNovas=[];
 for(const av of avaliados){
  if(escolhidas.length>=alvoN)break;
  if(jaTem.has(av.ticker))continue;
  if((setorCnt[av.setor]||0)>=maxSetor)continue;
  setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
  jaTem.add(av.ticker);
  const pos={
   ticker:av.ticker,empresa:av.empresa,setor:av.setor,
   entradaEm:agoraIso,mesEntrada:mesRef,
   precoEntrada:av.preco,precoAtual:av.preco,retornoPct:0,
   justo:av.justo,margem:av.margem,saude5:av.saude5,fscore:av.fscore,
   magicScore:av.magicScore,scoreMensal:av.scoreMensal,motivo:av.motivo,mantida:false
  };
  escolhidas.push(pos);
  entradasNovas.push(av.ticker);
 }

 logRebal.unshift({mes:mesRef,em:agoraIso,entradas:entradasNovas,total:escolhidas.length});
 const nova={
  mesRef,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,
  posicoes:escolhidas,historico:hist.slice(0,120),rebalanceamentos:logRebal.slice(0,36)
 };
 lsSet(K.MENSAL,nova);
 if(entradasNovas.length){
  pushAureaEvent({
   tipo:'carteira_mensal',ticker:entradasNovas[0],teseId:'mensal-'+mesRef,
   titulo:'Carteira Mensal Quant ('+mesRef+') montada com '+escolhidas.length+' ações',
   detalhe:'Entradas: '+entradasNovas.slice(0,6).join(', ')+(entradasNovas.length>6?' (+'+(entradasNovas.length-6)+')':'')+'.'
  });
 }
 return nova;
}

/* ---------- v1122: SWING TRADE AUTOMÁTICO (PELA BASE DO SCREENER QUANDO HÁ CONFLUÊNCIA) ---------- */
function syncSwingOportunidades(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0};
 const mkt=String(opts.market||'BR').toUpperCase(),agora=new Date().toISOString();
 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]);
 const ativasHoje=tecs.filter(t=>t.status==='ativa');
 let criadas=0;

 // Atualiza cotações das teses ativas com os preços atuais do snapshot
 const pxMap=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price)]));
 for(const t of ativasHoje){
  const px=pxMap.get(t.ticker);
  if(px>0)monitorWithQuote(t.ticker,{c:px,h:px,l:px,o:px});
 }

 // Candidatas de Swing Trade (Momentum positivo + acima MM200 + RSI em zona de retomada 42–68 + Saúde ≥ 3.0 + Liquidez ≥ 3M)
 const cands=rows.map(avaliarQuantAcao).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=3e6&&a.saude5>=2.9&&
  a.mm200!==null&&a.mm200>0&&a.mm200<22&&
  a.mom!==null&&a.mom>=4&&
  (a.rsi===null||(a.rsi>=40&&a.rsi<=68))
 ).sort((a,b)=>b.scoreMensal-a.scoreMensal).slice(0,8);

 const tecs2=lsGet(K.TEC,[]),fwds2=lsGet(K.FWD,[]);
 for(const a of cands){
  const dedupKey=a.ticker+'|dupla|buy|1d';
  if(tecs2.some(t=>t.dedup===dedupKey&&t.status==='ativa'))continue;
  const entry=a.preco;
  const stop=R(entry*0.93,2);
  const t1=R(entry*1.12,2);
  const t2=R(Math.max(entry*1.18,a.justo&&a.justo>entry*1.12?Math.min(a.justo,entry*1.30):entry*1.18),2);
  const rr=R((t2-entry)/(entry-stop),2);
  const id='swg-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const tese={
   id,tipo:'tecnica',dedup:dedupKey,status:'ativa',simulada:true,
   ticker:a.ticker,market:mkt,tf:'1d',estrategia:'dupla',dir:'buy',
   criadaEm:agora,expiraEm:new Date(Date.now()+25*86400000).toISOString(),validadeDias:25,
   cotacaoConfirmacao:entry,cotacaoAtual:entry,
   originais:{entrada:entry,gatilho:entry,stop,alvos:[t1,t2],rr,nota:R(a.scoreMensal/10,1),costBps:28,slipBps:12},
   confluencias:['Acima MM200 (+'+fmt(a.mm200,1)+'%)','Momentum +'+fmt(a.mom,1)+'%',a.rsi!==null?'RSI '+fmt(a.rsi,0):'Fluxo alinhado','Saúde '+fmt(a.saude5,1)+'/5'],
   estrutura:'Tendência primária de alta · Retomada Swing',
   sparkline:[],ajustes:[],mfeR:0,maeR:0,resultadoR:null,motivoEncerramento:null,encerradaEm:null
  };
  tecs2.unshift(tese);
  fwds2.unshift({
   id:'fwd-'+id,teseId:id,ticker:a.ticker,market:mkt,tf:'1d',estrategia:'dupla',dir:'buy',
   regime:'tendencia_alta',abertaEm:agora,encerradaEm:null,status:'aberta',
   entrada:entry,stop,alvo:t2,costBps:28,slipBps:12,mfeR:0,maeR:0,resultadoR:null,saida:null,motivo:null,duracaoDias:0
  });
  criadas++;
 }
 if(criadas){
  lsSet(K.TEC,tecs2.slice(0,250));
  lsSet(K.FWD,fwds2.slice(0,400));
 }
 return {criadas};
}

/* ---------- v1122: CARTEIRA & RADAR DE OPÇÕES (RISCO DEFINIDO · ZERO VENDA DESCOBERTA) ---------- */
function proximoVencimentoOpcoes(){
 const d=new Date();
 let y=d.getFullYear(),m=d.getMonth()+1;
 if(m>11){m=0;y++}
 // 3ª sexta-feira do mês seguinte (padrão B3)
 let fridays=0;
 for(let day=1;day<=28;day++){
  const dt=new Date(y,m,day);
  if(dt.getDay()===5){fridays++;if(fridays===3)return dt.toISOString().slice(0,10);}
 }
 return new Date(y,m,19).toISOString().slice(0,10);
}
function passoStrike(px){return px>=50?1:px>=15?0.5:0.25}
function roundStrike(px){const s=passoStrike(px);return R(Math.round(px/s)*s,2)}

function syncRadarOpcoes(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return lsGet(K.OPCOES,[]);
 const agora=new Date().toISOString(),venc=proximoVencimentoOpcoes();
 const ops=lsGet(K.OPCOES,[]);
 const pxMap=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price)]));

 // 1) Atualizar marcação simulada das estruturas abertas pelo preço do subjacente
 for(const o of ops){
  const px=pxMap.get(o.ticker);
  if(!(px>0))continue;
  o.spotAtual=R(px,2);
  if(o.status!=='ativa')continue;
  const intr=o.estrutura==='Trava de Alta (Call)'
   ?Math.max(0,Math.min(o.largura,px-o.strikeCompra))
   :o.estrutura==='Trava de Baixa (Put)'
   ?Math.max(0,Math.min(o.largura,o.strikeCompra-px))
   :Math.max(0,px-o.spotEntrada);
  if(o.debito>0){
   const valEst=o.estrutura==='Collar Protetor'?o.debito+(px-o.spotEntrada):Math.max(0,intr*0.85+(o.debito*0.25));
   o.retornoPct=R(((valEst/o.debito)-1)*100,1);
  }
  if(Date.parse(o.vencimento)<=Date.now()){
   o.status='encerrada';
   const payoffFinal=o.estrutura==='Collar Protetor'?Math.max(-o.riscoMax,Math.min(o.ganhoMax,px-o.spotEntrada)):(intr-o.debito);
   o.retornoPct=o.riscoMax>0?R((payoffFinal/o.riscoMax)*100,1):0;
   o.encerradaEm=agora;
  }
 }

 // 2) Selecionar novas oportunidades em ativos líquidos de opções (risco estritamente definido)
 const elegiveis=rows.map(avaliarQuantAcao).filter(a=>
  a.preco>=5&&(OPCOES_LIQUIDAS.has(a.ticker)||a.liquidez>=15e6)&&a.saude5>=2.5
 );
 const altas=elegiveis.filter(a=>a.saude5>=3.1&&(a.mm200===null||a.mm200>-3)&&(a.mom===null||a.mom>=0)).sort((a,b)=>b.scoreMensal-a.scoreMensal).slice(0,4);
 const baixas=elegiveis.filter(a=>a.mm200!==null&&a.mm200<-6&&a.mom!==null&&a.mom<-8).sort((a,b)=>a.scoreMensal-b.scoreMensal).slice(0,2);

 const criarEstrutura=(a,tipo)=>{
  const dedup=a.ticker+'|'+tipo+'|'+venc;
  if(ops.some(x=>x.dedup===dedup))return;
  const step=passoStrike(a.preco);
  if(tipo==='alta'){
   const k1=roundStrike(a.preco),k2=roundStrike(a.preco+Math.max(step*2,a.preco*0.06));
   const largura=R(k2-k1,2);if(!(largura>0))return;
   const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2),be=R(k1+debito,2);
   ops.unshift({
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,empresa:a.empresa,estrutura:'Trava de Alta (Call)',direcao:'alta',status:'ativa',simulada:true,
    criadaEm:agora,vencimento:venc,spotEntrada:a.preco,spotAtual:a.preco,
    strikeCompra:k1,strikeVenda:k2,largura,debito,riscoMax:debito,ganhoMax,breakeven:be,
    payoff:R(ganhoMax/debito,2),retornoPct:0,
    tese:'Compra Call '+fmt(k1)+' / Venda Call '+fmt(k2)+' · '+a.motivo
   });
  }else{
   const k1=roundStrike(a.preco),k2=roundStrike(a.preco-Math.max(step*2,a.preco*0.06));
   const largura=R(k1-k2,2);if(!(largura>0))return;
   const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2),be=R(k1-debito,2);
   ops.unshift({
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,empresa:a.empresa,estrutura:'Trava de Baixa (Put)',direcao:'baixa',status:'ativa',simulada:true,
    criadaEm:agora,vencimento:venc,spotEntrada:a.preco,spotAtual:a.preco,
    strikeCompra:k1,strikeVenda:k2,largura,debito,riscoMax:debito,ganhoMax,breakeven:be,
    payoff:R(ganhoMax/debito,2),retornoPct:0,
    tese:'Compra Put '+fmt(k1)+' / Venda Put '+fmt(k2)+' · Abaixo MM200 ('+fmt(a.mm200,1)+'%) · Mom '+fmt(a.mom,1)+'%'
   });
  }
 };
 altas.forEach(a=>criarEstrutura(a,'alta'));
 baixas.forEach(a=>criarEstrutura(a,'baixa'));

 lsSet(K.OPCOES,ops.slice(0,80));
 return ops;
}

/* ---------- v1122: RELATÓRIO SEMANAL E MENSAL CONSOLIDADO ---------- */
function gerarRelatorioPeriodo(periodo='semanal'){
 const dias=periodo==='mensal'?30:7;
 const corte=Date.now()-dias*86400000;
 const mens=lsGet(K.MENSAL,null),fwds=lsGet(K.FWD,[]),ops=lsGet(K.OPCOES,[]),funds=lsGet(K.FUND,[]);
 const posM=mens?.posicoes||[];
 const retMensal=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
 const ordM=[...posM].sort((a,b)=>(b.retornoPct||0)-(a.retornoPct||0));
 const melhores=ordM.slice(0,3),piores=ordM.slice(-3).reverse();

 const fwdPer=fwds.filter(f=>Date.parse(f.abertaEm||0)>=corte||Date.parse(f.encerradaEm||0)>=corte);
 const metSwing=calcularMetricasForward(fwdPer.length?fwdPer:fwds);
 const opsAtv=ops.filter(o=>o.status==='ativa'),opsEnc=ops.filter(o=>o.status==='encerrada');
 const retOps=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,2):0;
 const dataStr=new Date().toLocaleDateString('pt-BR');

 const texto=[
  'DIÁRIO TRADER · RELATÓRIO '+(periodo==='mensal'?'MENSAL':'SEMANAL')+' DA MESA QUANT ('+dataStr+')',
  '==================================================',
  '1) CARTEIRA MENSAL QUANT ('+(mens?.mesRef||'—')+' · '+posM.length+' ações · pesos iguais)',
  '   Retorno acumulado: '+(retMensal>=0?'+':'')+fmt(retMensal,2)+'%',
  '   Destaques de alta: '+(melhores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—'),
  '   Maiores quedas (transparência): '+(piores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—'),
  '2) SWING TRADE & FORWARD TEST',
  '   Sinais: '+metSwing.total+' ('+metSwing.abertas+' abertos · '+metSwing.encerradas+' encerrados)',
  '   Acerto: '+(metSwing.winRate!=null?fmt(metSwing.winRate,1)+'%':'N/D')+' · Expectativa: '+(metSwing.expectancyR!=null?fmt(metSwing.expectancyR,2)+'R':'N/D')+' · Profit Factor: '+(metSwing.profitFactor!=null?fmt(metSwing.profitFactor,2):'N/D'),
  '3) CARTEIRA DE OPÇÕES (RISCO DEFINIDO)',
  '   Estruturas: '+opsAtv.length+' ativas · '+opsEnc.length+' encerradas · Retorno médio est.: '+(retOps>=0?'+':'')+fmt(retOps,1)+'%',
  '4) TESES FUNDAMENTALISTAS MONITORADAS: '+funds.length+' ativa(s)',
  'Observação: ambiente 100% simulado e auditável; desempenho passado não garante retorno futuro.'
 ].join('\n');

 return {periodo,dataStr,mesRef:mens?.mesRef||'—',retMensal,posM,melhores,piores,metSwing,opsAtv,opsEnc,retOps,fundsCount:funds.length,texto};
}

let __ultRows=null;
function syncMesaQuant(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return null;
 __ultRows=rows;
 const f=syncFromFundamentalRows(rows,opts);
 const m=rebalancearCarteiraMensal(rows,opts);
 const s=syncSwingOportunidades(rows,opts);
 const o=syncRadarOpcoes(rows,opts);
 return {fund:f,mensal:m,swing:s,opcoes:o};
}

/* ---------- ETAPA 11: UI DA CENTRAL INTELIGENTE DE TESES ---------- */
function renderCentralTeses(manualHtml){
 const sub=lsGet(K.SUB,'mensal');
 const relP=lsGet(K.REL,'semanal');
 const mens=lsGet(K.MENSAL,null),ops=lsGet(K.OPCOES,[]);
 const tecs=lsGet(K.TEC,[]),funds=lsGet(K.FUND,[]),duplas=lsGet(K.DUPLA,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]),evs=lsGet(K.EV,[]);
 const nav=[
  ['mensal','Carteira Mensal ('+(mens?.posicoes?.length||0)+')'],
  ['tec','Swing Trade ('+tecs.length+')'],
  ['opcoes','Opções ('+ops.length+')'],
  ['fund','Fundamentalistas ('+funds.length+')'],
  ['dupla','Dupla ('+duplas.length+')'],
  ['fwd','Forward & Ranking'],
  ['rel','Relatórios'],
  ['manual','Manuais']
 ];
 const head='<div class="rtq-shell">'+
  '<header class="rtq-head"><div><p class="rtq-kicker">MESA QUANTITATIVA &amp; CENTRAL DE TESES · AMBIENTE SIMULADO</p><h2>Carteira Mensal, Swing Trade, Opções e Relatórios</h2><p class="rtq-sub">Seleção determinística por código (Saúde 0–5, F-Score, Magic Formula, Momentum e Risco Definido) · sem ordens reais.</p></div>'+
  '<div class="rtq-hacts"><button type="button" class="btn s" data-rtq-rebal="1">Atualizar / Rebalancear</button><button type="button" class="btn s" data-eb-open="fibo">Estratégias</button></div></header>'+
  '<nav class="rtq-tabs" role="tablist" aria-label="Sub-abas da Central de Teses">'+nav.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(sub===k)+'" class="'+(sub===k?'on':'')+'" data-rtq-sub="'+k+'">'+E(lbl)+'</button>').join('')+'</nav>';

 let body='';
 if(sub==='manual'){
  body=manualHtml||'<p class="rtq-empty">Nenhuma tese manual cadastrada.</p>';
 }else if(sub==='mensal'){
  const pos=mens?.posicoes||[];
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const mediaSaude=pos.length?R(pos.reduce((s,p)=>s+(p.saude5||0),0)/pos.length,2):0;
  body='<div class="rtq-kpis">'+
   [['Mês referência',mens?.mesRef||'—'],['Ações selecionadas',pos.length+' (pesos iguais)'],['Retorno acumulado',(retTot>=0?'+':'')+fmt(retTot,2)+'%'],['Saúde média',fmt(mediaSaude,2)+' / 5'],['Saídas históricas',mens?.historico?.length||0]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.empresa)+' · '+E(p.setor)+'</small></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
    '<div class="rtq-kv"><div><span>Entrada ('+E((p.entradaEm||'').slice(5,10).split('-').reverse().join('/'))+')</span><b>R$ '+fmt(p.precoEntrada)+'</b></div><div><span>Atual</span><b>R$ '+fmt(p.precoAtual)+'</b></div><div><span>Valor Justo</span><b>'+(p.justo?'R$ '+fmt(p.justo):'—')+'</b></div><div><span>Saúde · F-Score</span><b>'+fmt(p.saude5,2)+'/5 · '+p.fscore+'/9</b></div><div><span>Magic · Score</span><b>'+fmt(p.magicScore,0)+' · '+fmt(p.scoreMensal,1)+'</b></div><div><span>Status</span><b>'+(p.mantida?'Mantida':'Nova entrada')+'</b></div></div>'+
    '<p class="rtq-meta">'+E(p.motivo)+'</p>'+
    '<div class="rtq-acts"><button type="button" class="btn s" data-fa-abrir="'+E(p.ticker)+'">Ficha</button><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>').join('')+'</div>'
    :'<p class="rtq-empty">Clique em "Atualizar / Rebalancear" acima para montar automaticamente a 1ª Carteira Mensal Quant (Top 12 da B3).</p>');
 }else if(sub==='opcoes'){
  const atv=ops.filter(o=>o.status==='ativa');
  const retM=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,1):0;
  body='<div class="rtq-kpis">'+
   [['Estruturas ativas',atv.length],['Total backtest',ops.length],['Retorno médio est.',(retM>=0?'+':'')+fmt(retM,1)+'%'],['Regra de risco','100% risco definido']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   (ops.length?'<div class="rtq-grid">'+ops.slice(0,24).map(o=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(o.ticker)+'</b> <small>'+E(o.estrutura)+' · Venc. '+E(o.vencimento.split('-').reverse().join('/'))+'</small></div><span class="rtq-pill '+(o.retornoPct>=0?'ativa':'stopada')+'">'+(o.retornoPct>=0?'+':'')+fmt(o.retornoPct,1)+'%</span></div>'+
    '<div class="rtq-kv"><div><span>Spot ent. / atual</span><b>R$ '+fmt(o.spotEntrada)+' / '+fmt(o.spotAtual)+'</b></div><div><span>Strikes (C / V)</span><b>'+fmt(o.strikeCompra)+' / '+fmt(o.strikeVenda)+'</b></div><div><span>Risco máx. (Débito)</span><b>R$ '+fmt(o.riscoMax)+'</b></div><div><span>Ganho máx.</span><b>R$ '+fmt(o.ganhoMax)+'</b></div><div><span>Breakeven</span><b>R$ '+fmt(o.breakeven)+'</b></div><div><span>Payoff</span><b>'+fmt(o.payoff,2)+'×</b></div></div>'+
    '<p class="rtq-meta">'+E(o.tese)+'</p>'+
    '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(o.ticker)+'" data-rtq-tipo="opcoes">Avaliar c/ Áurea</button></div></article>').join('')+'</div>'
    :'<p class="rtq-empty">Nenhuma estrutura de opções simulada ainda. Clique em "Atualizar / Rebalancear" para gerar o radar de travas de risco definido.</p>');
 }else if(sub==='tec'){
  body=tecs.length?'<div class="rtq-grid">'+tecs.slice(0,40).map(t=>{
   const o=t.originais||{},cur=CURR[t.market]||'R$';
   return '<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(t.ticker)+'</b> <small>'+E(t.market)+' · '+E(t.tf)+' · '+E(t.estrategia)+'</small></div><span class="rtq-pill '+E(t.status)+'">'+E(t.status.replace('_',' '))+'</span></div>'+
    '<div class="rtq-kv"><div><span>Entrada sim.</span><b>'+cur+' '+fmt(o.entrada)+'</b></div><div><span>Atual</span><b>'+cur+' '+fmt(t.cotacaoAtual)+'</b></div><div><span>Stop orig.</span><b>'+cur+' '+fmt(o.stop)+'</b></div><div><span>Alvo orig.</span><b>'+cur+' '+fmt(o.alvos?.[1]||o.alvos?.[0])+'</b></div><div><span>R/R · Nota</span><b>'+fmt(o.rr)+' · '+fmt(o.nota,1)+'</b></div><div><span>Resultado</span><b>'+(t.resultadoR!=null?(t.resultadoR>=0?'+':'')+fmt(t.resultadoR)+'R':'Em aberto')+'</b></div></div>'+
    '<p class="rtq-meta">Confluências: '+E((t.confluencias||[]).join(' · ')||'—')+' · Validade: '+E(t.validadeDias)+'d</p>'+
    '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(t.ticker)+'">Terminal</button><button type="button" class="btn s" data-eb-open="'+E(t.estrategia)+'">Estratégia</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="tecnica">Parecer Áurea</button></div></article>';
  }).join('')+'</div>':'<p class="rtq-empty">Nenhuma entrada de Swing Trade registrada ainda. Clique em "Atualizar / Rebalancear" ou rode o Scanner Técnico.</p>';
 }else if(sub==='fund'){
  body=funds.length?'<div class="rtq-grid">'+funds.slice(0,40).map(t=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(t.ticker)+'</b> <small>'+E(t.empresa)+' · '+E(t.setor)+'</small></div><span class="rtq-pill ativa">Margem '+fmt(t.margemSeguranca,1)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Preço inicial</span><b>R$ '+fmt(t.precoInicial)+'</b></div><div><span>Atual</span><b>R$ '+fmt(t.cotacaoAtual)+'</b></div><div><span>Valor justo</span><b>R$ '+fmt(t.valorJusto)+'</b></div><div><span>ROE / P/L</span><b>'+fmt(t.fundamentos?.roe,1)+'% / '+fmt(t.fundamentos?.pl,1)+'</b></div></div>'+
   '<p class="rtq-meta">Premissas: '+E(t.premissas)+'</p><p class="rtq-meta">Riscos: '+E((t.riscos||[]).join(' · '))+'</p>'+
   (t.alertaDeterioracao?'<p class="rtq-warn">'+E(t.alertaDeterioracao)+'</p>':'')+
   '<div class="rtq-acts"><button type="button" class="btn s" data-fa-abrir="'+E(t.ticker)+'">Ficha</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>').join('')+'</div>'
   :'<p class="rtq-empty">Nenhuma tese fundamentalista automática gerada ainda. Clique em "Atualizar / Rebalancear" para sincronizar.</p>';
 }else if(sub==='dupla'){
  body=duplas.length?'<div class="rtq-grid">'+duplas.map(d=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(d.ticker)+'</b> <small>Dupla Confluência · '+E(d.market)+'</small></div><span class="rtq-pill ativa">Fund. '+fmt(d.notaFund,1)+' · Téc. '+fmt(d.notaTec,1)+'</span></div>'+
   '<div class="rtq-kv"><div><span>Entrada</span><b>'+fmt(d.entrada)+'</b></div><div><span>Stop</span><b>'+fmt(d.stop)+'</b></div><div><span>Alvo Téc.</span><b>'+fmt(d.alvo)+'</b></div><div><span>Valor Justo</span><b>'+fmt(d.valorJusto)+'</b></div></div>'+
   '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(d.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(d.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>').join('')+'</div>'
   :'<p class="rtq-empty">Nenhum ativo com Dupla Confluência confirmada no momento (exige aprovação simultânea em Qualidade/Valuation Fundamentalista + Setup Técnico confirmado).</p>';
 }else if(sub==='fwd'||sub==='cart'||sub==='rank'||sub==='mem'){
  const m=calcularMetricasForward(fwds),cs=carteirasVirtuais({incluirMesa:true}),rk=rankingEstrategias();
  body='<div class="rtq-kpis">'+
   [['Sinais prospectivos',m.total],['Em aberto',m.abertas],['Encerradas',m.encerradas],['Acerto',m.winRate!=null?fmt(m.winRate,1)+'%':'N/D'],['Expectativa',m.expectancyR!=null?fmt(m.expectancyR,3)+'R':'N/D'],['Profit Factor',m.profitFactor!=null?fmt(m.profitFactor,2):'N/D'],['Max Drawdown',fmt(m.maxDrawdownR,2)+'R'],['Memória descartes',mems.length]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<div class="rtq-grid" style="margin:12px 0">'+cs.map(c=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(c.nome)+'</b><small>'+E(c.regra)+'</small></div><span class="rtq-pill ativa">'+(c.retornoPct>=0?'+':'')+fmt(c.retornoPct,2)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Capital virtual</span><b>R$ '+fmt(c.capitalAtual,0)+'</b></div><div><span>Posições</span><b>'+c.posicoesAbertas+' ab. / '+c.encerradas+' enc.</b></div><div><span>Benchmark</span><b>'+E(c.benchmark)+'</b></div></div></article>').join('')+'</div>'+
   '<div class="scr-table-wrap"><table class="tech-table"><thead><tr><th>Estratégia</th><th>Amostra Fwd</th><th>Acerto</th><th>Exp. (R)</th><th>PF</th><th>DD Máx</th><th>Consistência</th></tr></thead><tbody>'+
   rk.map(r=>'<tr><th>'+E(r.nome)+'</th><td class="tech-num">'+r.prospectivo.total+' ('+r.prospectivo.encerradas+' enc.)</td><td class="tech-num">'+(r.prospectivo.winRate!=null?fmt(r.prospectivo.winRate,1)+'%':'N/D')+'</td><td class="tech-num">'+(r.prospectivo.expectancyR!=null?fmt(r.prospectivo.expectancyR,3)+'R':'N/D')+'</td><td class="tech-num">'+(r.prospectivo.profitFactor!=null?fmt(r.prospectivo.profitFactor,2):'N/D')+'</td><td class="tech-num">'+fmt(r.prospectivo.maxDrawdownR,2)+'R</td><td>'+E(r.consistencia)+'</td></tr>').join('')+'</tbody></table></div>'+
   (evs.length?'<section class="rtq-events"><h4>Acompanhamento Inteligente da Áurea ('+evs.length+' eventos)</h4>'+evs.slice(0,6).map(ev=>'<div class="rtq-ev"><b>'+E(ev.titulo)+'</b><span>'+E(ev.detalhe)+'</span></div>').join('')+'</section>':'');
 }else if(sub==='rel'){
  const rel=gerarRelatorioPeriodo(relP);
  body='<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s'+(relP==='semanal'?' on':'')+'" data-rtq-relp="semanal">Relatório Semanal (7d)</button>'+
   '<button type="button" class="btn s'+(relP==='mensal'?' on':'')+'" data-rtq-relp="mensal">Relatório Mensal (30d)</button>'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="'+E(relP)+'">Copiar relatório</button></div>'+
   '<div class="rtq-kpis">'+
   [['Carteira Mensal',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Swing Trade (sinais)',rel.metSwing.total+' ('+rel.metSwing.abertas+' ab.)'],['Opções (est.)',(rel.retOps>=0?'+':'')+fmt(rel.retOps,1)+'%'],['Teses Fund.',rel.fundsCount]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<pre class="rtq-rel-pre">'+E(rel.texto)+'</pre>';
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
  const el=e.target?.closest?.('[data-rtq-sub],[data-rtq-aurea],[data-rtq-rebal],[data-rtq-relp],[data-rtq-copiar-rel]');
  if(!el)return;
  e.preventDefault();
  if(el.dataset.rtqSub){
   lsSet(K.SUB,el.dataset.rtqSub);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqRelp){
   lsSet(K.REL,el.dataset.rtqRelp);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqCopiarRel){
   const r=gerarRelatorioPeriodo(el.dataset.rtqCopiarRel);
   try{navigator.clipboard.writeText(r.texto);el.textContent='Copiado';setTimeout(()=>{el.textContent='Copiar relatório'},1800)}catch{prompt('Copie o relatório:',r.texto)}
   return;
  }
  if(el.dataset.rtqRebal){
   if(__ultRows&&__ultRows.length){
    syncMesaQuant(__ultRows,{market:'BR',forcar:true});
    if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   }else if(typeof root.DiarioAnalisesPlus?.garantirDados==='function'){
    root.DiarioAnalisesPlus.garantirDados().then(()=>{if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses')});
   }
   return;
  }
  if(el.dataset.rtqAurea&&typeof root.DiarioConselhoIA==='function'){
   const tk=el.dataset.rtqAurea,tipo=el.dataset.rtqTipo||'ativo';
   const ed=tipo==='munger'?'munger':tipo==='opcoes'?'livermore':'ativo';
   const pr=tipo==='munger'
    ?'Faça avaliação crítica rigorosa (inversão de risco, falhas estruturais, qualidade do lucro e gatilho de invalidação) para a tese monitorada de '+tk+'.'
    :tipo==='opcoes'
    ?'Avalie uma trava vertical de risco definido (Call ou Put conforme tendência) em '+tk+' detalhando strikes, risco máximo, breakeven e critério de invalidação. Sem venda descoberta.'
    :'Faça parecer objetivo de acompanhamento da tese técnica monitorada de '+tk+' (estrutura, força relativa, risco/retorno e condição de invalidação).';
   root.DiarioConselhoIA(ed,(tipo==='munger'?'Munger Crítico · ':tipo==='opcoes'?'Opções · ':'Acompanhamento Áurea · ')+tk,pr);
  }
 });
}

const api=Object.freeze({
 VERSION:'v1147',syncFromTechnicalScan,monitorWithQuote,syncFromFundamentalRows,
 classificarDuplaConfluencia,calcularMetricasForward,resumoPorEstrategia,
 rankingEstrategias,carteirasVirtuais,renderCentralTeses,listarOportunidadesPorEstrategia,
 avaliarQuantAcao,rebalancearCarteiraMensal,syncSwingOportunidades,syncRadarOpcoes,gerarRelatorioPeriodo,syncMesaQuant
});
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.DiarioResearchTeses=api;root.DiarioResearchForward=api;}
})(typeof window!=='undefined'?window:globalThis);
