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
 REL:'diario-relatorios-teses-v1122',
 REGIME:'diario-regime-mesa-v1148',
 FIIS:'diario-carteira-fiis-v1149',
 ETFS:'diario-carteira-etfs-v1149',
 US:'diario-carteira-us-v1149',
 APORTE:'diario-aporte-mesa-v1150',
 PUB:'diario-pub-config-v1153'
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
const ehBanco=r=>/financ|banc|segur|bank|insur/i.test(String(r?.setor||r?.sector||'')+' '+String(r?.segmento||''));
const raizCodigo=tk=>{
 const s=String(tk||'').toUpperCase().trim();
 const m=s.match(/^([A-Z]{4})\d{1,2}[A-Z]?$/);
 if(m)return m[1];
 if(s==='GOOG'||s==='GOOGL')return 'GOOG';
 if(s==='FOXA'||s==='FOX')return 'FOX';
 if(s==='NWSA'||s==='NWS')return 'NWS';
 return s.replace(/[.\-][AB]$/,'');
};
const dedupPorRaiz=list=>{
 const byRoot=new Map();
 for(const item of (list||[])){
  const tk=String(item?.ticker||'').toUpperCase();
  if(!tk)continue;
  const rz=raizCodigo(tk);
  const prev=byRoot.get(rz);
  if(!prev){byRoot.set(rz,item);continue;}
  const liqA=N(item?.liquidez??item?.liquidez_diaria_brl??item?.liquidez_diaria_usd)||0;
  const liqB=N(prev?.liquidez??prev?.liquidez_diaria_brl??prev?.liquidez_diaria_usd)||0;
  const scA=N(item?.scoreMensal??item?.score)??0,scB=N(prev?.scoreMensal??prev?.score)??0;
  // Prefere a classe mais líquida (ex: PETR4 sobre PETR3, ITUB4 sobre ITUB3); empate vai para maior score
  if(liqA>liqB*1.05||(Math.abs(liqA-liqB)<=liqB*0.05&&scA>scB))byRoot.set(rz,item);
 }
 return [...byRoot.values()];
};
const OPCOES_LIQUIDAS=new Set(['PETR4','VALE3','BBAS3','ITUB4','B3SA3','BBDC4','WEGE3','PRIO3','VBBR3','RENT3','ABEV3','GGBR4','EMBR3','SBSP3','ELET3','SUZB3','CSNA3','LREN3','RADL3','ITSA4','BBSE3','CMIG4','CPLE6','CSAN3','CYRE3','EQTL3','HAPV3','HYPE3','JBSS3','KLBN11','MGLU3','MRFG3','MULT3','NTCO3','PSSA3','RAIL3','RDOR3','SANB11','TIMS3','TOTS3','UGPA3','USIM5','VIVT3','ASAI3','ENGI11','FLRY3','SAPR11','GMAT3']);

function lsGet(k,def){try{const raw=localStorage.getItem(k);return raw?JSON.parse(raw):def}catch{return def}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}

let __ultCloudSave=0;
function hidratarNuvemMesa(){
 try{
  const S=root.S;if(!S||!S.ax||!S.ax.mesaQuant)return false;
  const mq=S.ax.mesaQuant;
  const locM=lsGet(K.MENSAL,null);
  const tsNuv=Date.parse(mq.atualizadoEm||0)||0;
  const tsLoc=Date.parse(locM?.atualizadaEm||0)||0;
  if(tsNuv>tsLoc&&mq.mensal&&Array.isArray(mq.mensal.posicoes)){
   lsSet(K.MENSAL,mq.mensal);
   if(Array.isArray(mq.opcoes))lsSet(K.OPCOES,mq.opcoes);
   if(mq.fiis&&Array.isArray(mq.fiis.posicoes))lsSet(K.FIIS,mq.fiis);
   if(mq.etfs&&Array.isArray(mq.etfs.posicoes))lsSet(K.ETFS,mq.etfs);
   if(mq.us&&Array.isArray(mq.us.posicoes))lsSet(K.US,mq.us);
   if(mq.regime)lsSet(K.REGIME,mq.regime);
   return true;
  }
 }catch{}
 return false;
}
function salvarNuvemMesa(forcar=false){
 try{
  const S=root.S;if(!S)return;
  const now=Date.now();
  if(!forcar&&now-__ultCloudSave<20000)return;
  __ultCloudSave=now;
  S.ax=S.ax||{};
  S.ax.mesaQuant={
   atualizadoEm:new Date().toISOString(),
   mensal:lsGet(K.MENSAL,null),
   opcoes:(lsGet(K.OPCOES,[])||[]).slice(0,40),
   fiis:lsGet(K.FIIS,null),
   etfs:lsGet(K.ETFS,null),
   us:lsGet(K.US,null),
   regime:lsGet(K.REGIME,null)
  };
  if(typeof root.save==='function')root.save();
 }catch{}
}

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

 // 6. Explicação clara em português ("Por que foi escolhida") baseada 100% em números
 const raz=[];
 if(margem!==null&&margem>=10)raz.push('negocia com desconto de '+fmt(margem,0)+'% frente ao valor justo estimado (R$ '+fmt(justo)+')');
 else if(pl!==null&&pl>0&&pl<=12)raz.push('múltiplo comprimido (P/L '+fmt(pl,1)+'x'+(ev>0?', EV/EBITDA '+fmt(ev,1)+'x':'')+')');
 if(roe!==null&&roe>=15)raz.push('alta rentabilidade sobre patrimônio (ROE '+fmt(roe,1)+'%'+(roic>=12?', ROIC '+fmt(roic,1)+'%':'')+')');
 if(fcf!==null&&fcf>=6)raz.push('geração de caixa forte (FCF Yield '+fmt(fcf,1)+'%)');
 else if(ml!==null&&ml>=15)raz.push('margem líquida robusta ('+fmt(ml,1)+'%)');
 if(banco)raz.push('perfil financeiro avaliado por ROE e P/VP ('+fmt(pvp,2)+'x)');
 else if(dl!==null&&dl<=1.5)raz.push('balanço conservador (Dív.Líq./EBITDA '+fmt(dl,2)+'x)');
 if(dy!==null&&dy>=6)raz.push('carrego atrativo de dividendos (DY '+fmt(dy,1)+'%)');
 if(mm200!==null&&mm200>0)raz.push('tendência primária positiva (+'+fmt(mm200,1)+'% acima da MM200)');
 const tkU=String(r?.ticker||'').toUpperCase();
 const explicacao='Selecionada com Saúde '+fmt(saude5,2)+'/5, Piotroski '+fscore+'/9 e Magic '+fmt(magicScore,0)+': '+(raz.slice(0,3).join('; ')||'equilíbrio entre qualidade operacional e preço')+'.';

 return {
  ticker:tkU,raiz:raizCodigo(tkU),
  empresa:String(r?.empresa||r?.company_name||r?.ticker||''),
  setor:String(r?.setor||r?.sector||'Outros'),
  preco:R(px,2),justo:R(justo,2),margem:R(margem,1),
  liquidez:N(r?.liquidez??r?.liquidez_diaria_brl)||0,
  pl:R(pl,1),ev:R(ev,1),roe:R(roe,1),roic:R(roic,1),fcf:R(fcf,1),dy:R(dy,1),dl:R(dl,2),
  mom:R(mom,1),mm200:R(mm200,1),rsi:R(rsi,1),
  fscore,saude5,magicScore,scoreMensal,banco,
  motivo:tags.slice(0,5).join(' · '),explicacao
 };
}

/* ---------- v1148: FILTRO DE REGIME DE MERCADO (BREADTH B3 + MOMENTUM) ---------- */
function detectarRegimeMercado(rows){
 const base=(Array.isArray(rows)?rows:[]).filter(r=>(N(r?.liquidez??r?.liquidez_diaria_brl)||0)>=3e6&&N(r?.preco??r?.price)>0);
 if(!base.length)return {codigo:'neutro',rotulo:'Neutro / Seletivo',pctAcimaMM200:50,momMediana:0,regra:'Critério padrão de qualidade e valuation.'};
 const comMM=base.filter(r=>N(r?.mm200??r?.dist_mm200_pct)!==null);
 const acima=comMM.filter(r=>N(r?.mm200??r?.dist_mm200_pct)>0).length;
 const pctAcima=comMM.length?R((acima/comMM.length)*100,1):50;
 const moms=base.map(r=>N(r?.momentum??r?.momentum_12_1??r?.mom)).filter(v=>v!==null).sort((a,b)=>a-b);
 const momMed=moms.length?R(moms[Math.floor(moms.length/2)],1):0;
 let codigo='neutro',rotulo='Neutro / Seletivo',regra='Equilíbrio entre valor, qualidade e momentum.';
 if(pctAcima>=58&&momMed>=4){
  codigo='risco_on';rotulo='Risco On (Alta)';regra='Tendência favorável: prioridade para crescimento com qualidade + Travas de Alta.';
 }else if(pctAcima<=38||momMed<=-6){
  codigo='defensivo';rotulo='Defensivo (Proteção)';regra='Mercado pressionado: filtro reforçado (Saúde ≥ 3,3/5, DY e baixa dívida) + foco em Travas de Baixa (Put).';
 }
 const out={codigo,rotulo,pctAcimaMM200:pctAcima,momMediana:momMed,regra,em:new Date().toISOString()};
 lsSet(K.REGIME,out);
 return out;
}

/* ---------- v1148: CARTEIRA MENSAL QUANT (TOP 12 · SEM RAIZ DUPLICADA · BENCHMARK IBOV/CDI) ---------- */
function atualizarCurvaBenchmark(cart,retMensal,rows){
 const hoje=new Date().toISOString().slice(0,10);
 const hist=Array.isArray(cart.histBench)?[...cart.histBench]:[];
 // Referência de variação média ponderada da bolsa / IBOV para o dia
 const liqs=(Array.isArray(rows)?rows:[]).filter(r=>N(r?.d1??r?.var_1d)!==null&&(N(r?.liquidez??r?.liquidez_diaria_brl)||0)>=10e6);
 const ibovD1=liqs.length?liqs.reduce((s,r)=>s+(N(r?.d1??r?.var_1d)||0),0)/liqs.length:0;
 const cdiDia=0.042; // ~10,75%–11% a.a. em dias úteis
 if(!hist.length){
  hist.push({d:hoje,cart:R(100*(1+(retMensal||0)/100),2),ibov:100,cdi:100});
 }else{
  const ult=hist[hist.length-1];
  const valCart=R(100*(1+(retMensal||0)/100),2);
  if(ult.d===hoje){
   ult.cart=valCart;
  }else{
   hist.push({
    d:hoje,
    cart:valCart,
    ibov:R(ult.ibov*(1+ibovD1/100),2),
    cdi:R(ult.cdi*(1+cdiDia/100),2)
   });
  }
 }
 cart.histBench=hist.slice(-90);
 const p0=cart.histBench[0],pN=cart.histBench[cart.histBench.length-1];
 const rIbov=p0&&pN&&p0.ibov?R(((pN.ibov/p0.ibov)-1)*100,2):0;
 const rCdi=p0&&pN&&p0.cdi?R(((pN.cdi/p0.cdi)-1)*100,2):0;
 let pico=100,maxDd=0;
 for(const pt of cart.histBench){if(pt.cart>pico)pico=pt.cart;const dd=((pico-pt.cart)/pico)*100;if(dd>maxDd)maxDd=dd;}
 cart.bench={ibovPct:rIbov,cdiPct:rCdi,alphaIbov:R((retMensal||0)-rIbov,2),alphaCdi:R((retMensal||0)-rCdi,2),maxDdPct:R(maxDd,2)};
}

function rebalancearCarteiraMensal(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return lsGet(K.MENSAL,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.MENSAL,null);
 const regime=opts.regime||detectarRegimeMercado(rows);
 // Se a carteira salva anteriormente tiver códigos da mesma raiz (ex: PETR4 + PETR3), força saneamento automático
 const temRaizDup=atual?.posicoes?.length?(new Set(atual.posicoes.map(p=>raizCodigo(p.ticker))).size<atual.posicoes.length):false;
 const forcar=!!opts.forcar||temRaizDup;
 const minSaude=regime.codigo==='defensivo'?3.2:2.7;

 // Deduplica por raiz (4 letras) ANTES de ranquear — nunca entra PETR4 e PETR3 juntas
 const avaliadosBruto=dedupPorRaiz(rows.map(avaliarQuantAcao)).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=1e6&&a.pl>0&&a.pl<=35&&a.saude5>=minSaude&&(a.banco||a.dl===null||a.dl<=3.8)
 );
 // No regime defensivo, dá bônus a DY e baixa dívida no ordenamento
 const avaliados=avaliadosBruto.sort((a,b)=>{
  const bonus=x=>regime.codigo==='defensivo'?((x.dy||0)*0.6+(x.saude5>=3.8?4:0)):0;
  return (b.scoreMensal+bonus(b))-(a.scoreMensal+bonus(a));
 });
 const mapaAtual=new Map(avaliados.map((a,idx)=>[a.ticker,{...a,rank:idx+1}]));
 const mapaBruto=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price)]));

 // Se já existe carteira neste mês, sem raízes duplicadas e sem forçar: apenas atualiza cotações, explicações e benchmark
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar){
  for(const p of atual.posicoes){
   const px=mapaBruto.get(p.ticker)??mapaAtual.get(p.ticker)?.preco;
   const av=mapaAtual.get(p.ticker);
   if(px>0){p.precoAtual=R(px,2);p.retornoPct=R(((px/p.precoEntrada)-1)*100,2);}
   if(av&&!p.explicacao)p.explicacao=av.explicacao;
  }
  const retM=R(atual.posicoes.reduce((s,p)=>s+(p.retornoPct||0),0)/atual.posicoes.length,2);
  atualizarCurvaBenchmark(atual,retM,rows);
  atual.regime=regime.codigo;
  atual.atualizadaEm=agoraIso;
  lsSet(K.MENSAL,atual);
  return atual;
 }

 // Montagem da 1ª carteira ou Rebalanceamento mensal com Histerese + 1 ação por raiz de código + máx. 3 por setor
 const alvoN=opts.topN||12,maxSetor=opts.maxSetor||3;
 const escolhidas=[],setorCnt={},raizesUsadas=new Set();
 const hist=Array.isArray(atual?.historico)?[...atual.historico]:[];
 const logRebal=Array.isArray(atual?.rebalanceamentos)?[...atual.rebalanceamentos]:[];

 // 1) Preservar posições existentes saudáveis, no Top 25 e sem duplicar raiz
 if(atual?.posicoes?.length){
  for(const p of atual.posicoes){
   const rz=raizCodigo(p.ticker);
   const av=mapaAtual.get(p.ticker);
   const px=mapaBruto.get(p.ticker)??av?.preco??p.precoAtual??p.precoEntrada;
   const ret=R(((px/p.precoEntrada)-1)*100,2);
   if(!raizesUsadas.has(rz)&&av&&av.rank<=25&&av.saude5>=2.5&&(setorCnt[av.setor]||0)<maxSetor&&escolhidas.length<alvoN){
    raizesUsadas.add(rz);
    setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
    escolhidas.push({...p,raiz:rz,precoAtual:R(px,2),retornoPct:ret,saude5:av.saude5,fscore:av.fscore,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:av.explicacao,mantida:true});
   }else{
    const mot=raizesUsadas.has(rz)?'Removida por duplicidade de código-raiz ('+rz+')':av?'Saiu do Top 25 (rank #'+av.rank+') ou saúde '+fmt(av.saude5,1)+'/5':'Fora dos critérios de liquidez/fundamentos';
    hist.unshift({ticker:p.ticker,empresa:p.empresa,entradaEm:p.entradaEm,saidaEm:agoraIso,precoEntrada:p.precoEntrada,precoSaida:R(px,2),retornoPct:R(ret-0.4,2),motivoSaida:mot});
   }
  }
 }

 // 2) Preencher vagas abertas com melhores do ranking (1 por raiz, máx. 3 por setor)
 const entradasNovas=[];
 for(const av of avaliados){
  if(escolhidas.length>=alvoN)break;
  if(raizesUsadas.has(av.raiz))continue;
  if((setorCnt[av.setor]||0)>=maxSetor)continue;
  raizesUsadas.add(av.raiz);
  setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
  escolhidas.push({
   ticker:av.ticker,raiz:av.raiz,empresa:av.empresa,setor:av.setor,
   entradaEm:agoraIso,mesEntrada:mesRef,
   precoEntrada:av.preco,precoAtual:av.preco,retornoPct:0,
   justo:av.justo,margem:av.margem,saude5:av.saude5,fscore:av.fscore,
   magicScore:av.magicScore,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:av.explicacao,mantida:false
  });
  entradasNovas.push(av.ticker);
 }

 logRebal.unshift({mes:mesRef,em:agoraIso,entradas:entradasNovas,total:escolhidas.length,regime:regime.codigo});
 const nova={
  mesRef,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,regime:regime.codigo,
  posicoes:escolhidas,historico:hist.slice(0,120),rebalanceamentos:logRebal.slice(0,36),
  histBench:Array.isArray(atual?.histBench)?atual.histBench:[]
 };
 const retTot=escolhidas.length?R(escolhidas.reduce((s,p)=>s+(p.retornoPct||0),0)/escolhidas.length,2):0;
 atualizarCurvaBenchmark(nova,retTot,rows);
 lsSet(K.MENSAL,nova);
 if(entradasNovas.length){
  pushAureaEvent({
   tipo:'carteira_mensal',ticker:entradasNovas[0],teseId:'mensal-'+mesRef,
   titulo:'Carteira Mensal Quant ('+mesRef+') montada com '+escolhidas.length+' ações únicas',
   detalhe:'Entradas: '+entradasNovas.slice(0,6).join(', ')+(entradasNovas.length>6?' (+'+(entradasNovas.length-6)+')':'')+'.'
  });
 }
 return nova;
}

/* ---------- v1148: SWING TRADE AUTOMÁTICO (1 POR RAIZ + EXPLICAÇÃO CLARA) ---------- */
function syncSwingOportunidades(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0};
 const mkt=String(opts.market||'BR').toUpperCase(),agora=new Date().toISOString();
 const tecs=lsGet(K.TEC,[]);
 const ativasHoje=tecs.filter(t=>t.status==='ativa');
 let criadas=0;

 const pxMap=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price)]));
 for(const t of ativasHoje){
  const px=pxMap.get(t.ticker);
  if(px>0)monitorWithQuote(t.ticker,{c:px,h:px,l:px,o:px});
 }

 const cands=dedupPorRaiz(rows.map(avaliarQuantAcao)).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=3e6&&a.saude5>=2.9&&
  a.mm200!==null&&a.mm200>0&&a.mm200<22&&
  a.mom!==null&&a.mom>=4&&
  (a.rsi===null||(a.rsi>=40&&a.rsi<=68))
 ).sort((a,b)=>b.scoreMensal-a.scoreMensal).slice(0,8);

 const tecs2=lsGet(K.TEC,[]),fwds2=lsGet(K.FWD,[]);
 const raizesAtivas=new Set(tecs2.filter(t=>t.status==='ativa').map(t=>raizCodigo(t.ticker)));
 for(const a of cands){
  const dedupKey=a.ticker+'|dupla|buy|1d';
  if(raizesAtivas.has(a.raiz)||tecs2.some(t=>t.dedup===dedupKey&&t.status==='ativa'))continue;
  raizesAtivas.add(a.raiz);
  const entry=a.preco;
  const stop=R(entry*0.93,2);
  const t1=R(entry*1.12,2);
  const t2=R(Math.max(entry*1.18,a.justo&&a.justo>entry*1.12?Math.min(a.justo,entry*1.30):entry*1.18),2);
  const rr=R((t2-entry)/(entry-stop),2);
  const explicacao='Entrada de Swing Trade em tendência primária de alta (+'+fmt(a.mm200,1)+'% acima da MM200) com momentum de +'+fmt(a.mom,1)+'%'+(a.rsi!==null?', RSI em '+fmt(a.rsi,0)+' (sem sobrecompra)':'')+', Saúde '+fmt(a.saude5,2)+'/5 e Risco/Retorno de '+fmt(rr,2)+'x até o alvo de R$ '+fmt(t2)+'.';
  const id='swg-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const tese={
   id,tipo:'tecnica',dedup:dedupKey,status:'ativa',simulada:true,
   ticker:a.ticker,raiz:a.raiz,market:mkt,tf:'1d',estrategia:'dupla',dir:'buy',
   criadaEm:agora,expiraEm:new Date(Date.now()+25*86400000).toISOString(),validadeDias:25,
   cotacaoConfirmacao:entry,cotacaoAtual:entry,
   originais:{entrada:entry,gatilho:entry,stop,alvos:[t1,t2],rr,nota:R(a.scoreMensal/10,1),costBps:28,slipBps:12},
   confluencias:['Acima MM200 (+'+fmt(a.mm200,1)+'%)','Momentum +'+fmt(a.mom,1)+'%',a.rsi!==null?'RSI '+fmt(a.rsi,0):'Fluxo alinhado','Saúde '+fmt(a.saude5,1)+'/5'],
   estrutura:'Tendência primária de alta · Retomada Swing',explicacao,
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

/* ---------- v1148: CARTEIRA & RADAR DE OPÇÕES (PUXA GRADE REAL DO PROFIT OPG.rows + FALLBACK) ---------- */
function proximoVencimentoOpcoes(){
 const d=new Date();
 let y=d.getFullYear(),m=d.getMonth()+1;
 if(m>11){m=0;y++}
 let fridays=0;
 for(let day=1;day<=28;day++){
  const dt=new Date(y,m,day);
  if(dt.getDay()===5){fridays++;if(fridays===3)return dt.toISOString().slice(0,10);}
 }
 return new Date(y,m,19).toISOString().slice(0,10);
}
function passoStrike(px){return px>=50?1:px>=15?0.5:0.25}
function roundStrike(px){const s=passoStrike(px);return R(Math.round(px/s)*s,2)}

function montarTravaProfit(opgRow,tipo){
 if(!opgRow||!Array.isArray(opgRow.series)||!(Number(opgRow.spot)>0))return null;
 const spot=Number(opgRow.spot);
 const today=new Date().toISOString().slice(0,10);
 const tp=tipo==='alta'?'C':'P';
 const validas=opgRow.series.filter(s=>
  s&&s.t===tp&&typeof s.v==='string'&&s.v>today&&
  Number(s.k)>0&&Number(s.b)>0&&Number(s.a)>=Number(s.b)&&
  (Number(s.a)-Number(s.b))/((Number(s.a)+Number(s.b))/2)<=0.35
 );
 if(validas.length<2)return null;
 // Agrupa por vencimento e escolhe vencimento ideal (15 a 65 dias) ou o mais próximo disponível
 const byVenc=new Map();
 for(const s of validas){if(!byVenc.has(s.v))byVenc.set(s.v,[]);byVenc.get(s.v).push(s);}
 const vencs=[...byVenc.keys()].sort((a,b)=>{
  const da=(Date.parse(a)-Date.now())/86400000,db=(Date.parse(b)-Date.now())/86400000;
  const sc=d=>(d>=15&&d<=65)?Math.abs(d-32):Math.abs(d-32)+100;
  return sc(da)-sc(db);
 });
 let melhor=null;
 for(const v of vencs.slice(0,3)){
  const arr=byVenc.get(v).sort((a,b)=>Math.abs(a.k-spot)-Math.abs(b.k-spot)).slice(0,20);
  for(const buy of arr){
   for(const sell of arr){
    if(buy.c===sell.c)continue;
    if(tipo==='alta'?(buy.k>=sell.k||buy.k<spot*0.95||buy.k>spot*1.05||sell.k>spot*1.16):(buy.k<=sell.k||buy.k>spot*1.05||buy.k<spot*0.95||sell.k<spot*0.84))continue;
    const largura=R(Math.abs(sell.k-buy.k),2);
    const debito=R(Number(buy.a)-Number(sell.b),2);
    if(!(debito>0.03)||!(largura>debito))continue;
    const ganhoMax=R(largura-debito,2);
    const payoff=R(ganhoMax/debito,2);
    if(payoff<1.0||payoff>8.0)continue;
    const be=tipo==='alta'?R(buy.k+debito,2):R(buy.k-debito,2);
    const spRel=(buy.a-buy.b)/((buy.a+buy.b)/2)+(sell.a-sell.b)/((sell.a+sell.b)/2);
    const score=payoff*10-spRel*8-Math.abs(buy.k-spot)/spot*20;
    if(!melhor||score>melhor.score){
     const ageMin=opgRow.updated_at?(Date.now()-Date.parse(opgRow.updated_at))/60000:999;
     melhor={
      score,spot:R(spot,2),vencimento:v,
      codCompra:String(buy.c),codVenda:String(sell.c),
      strikeCompra:R(buy.k,2),strikeVenda:R(sell.k,2),
      premioCompra:R(buy.a,2),premioVenda:R(sell.b,2),
      ivCompra:Number(buy.ivp)>0?R(Number(buy.ivp)>3?Number(buy.ivp):Number(buy.ivp)*100,1):null,
      largura,debito,riscoMax:debito,ganhoMax,breakeven:be,payoff,
      fonte:ageMin<=15?'Profit ao vivo':'Profit · fechamento',
      profitUpdatedAt:opgRow.updated_at||null
     };
    }
   }
  }
 }
 return melhor;
}

function syncRadarOpcoes(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return lsGet(K.OPCOES,[]);
 const agora=new Date().toISOString(),vencFallback=proximoVencimentoOpcoes();
 const ops=lsGet(K.OPCOES,[]);
 const regime=opts.regime||lsGet(K.REGIME,null)||{codigo:'neutro'};
 const opgRows=Array.isArray(opts.opgRows)?opts.opgRows:(typeof root.OPG!=='undefined'&&Array.isArray(root.OPG.rows)?root.OPG.rows:[]);
 const opgMap=new Map(opgRows.filter(r=>r&&r.ativo).map(r=>[String(r.ativo).toUpperCase(),r]));
 const pxMap=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price)]));

 // 1) Atualizar marcação das estruturas abertas (prefere Bid/Ask real do Profit quando disponível)
 for(const o of ops){
  const opgRow=opgMap.get(o.ticker);
  const px=opgRow&&Number(opgRow.spot)>0?Number(opgRow.spot):pxMap.get(o.ticker);
  if(!(px>0))continue;
  o.spotAtual=R(px,2);
  if(o.status!=='ativa')continue;
  let marcouProfit=false;
  if(opgRow&&Array.isArray(opgRow.series)&&o.codCompra&&o.codVenda&&o.debito>0){
   const sC=opgRow.series.find(s=>s.c===o.codCompra);
   const sV=opgRow.series.find(s=>s.c===o.codVenda);
   if(sC&&sV&&Number(sC.b)>0&&Number(sV.a)>0){
    const valLiq=Math.max(0,Number(sC.b)-Number(sV.a));
    o.retornoPct=R(((valLiq/o.debito)-1)*100,1);
    o.fonte='Profit ao vivo';
    marcouProfit=true;
   }
  }
  if(!marcouProfit&&o.debito>0){
   const intr=o.estrutura==='Trava de Alta (Call)'
    ?Math.max(0,Math.min(o.largura,px-o.strikeCompra))
    :Math.max(0,Math.min(o.largura,o.strikeCompra-px));
   const valEst=Math.max(0,intr*0.85+(o.debito*0.25));
   o.retornoPct=R(((valEst/o.debito)-1)*100,1);
  }
  if(Date.parse(o.vencimento)<=Date.now()){
   o.status='encerrada';
   const intr=o.estrutura==='Trava de Alta (Call)'
    ?Math.max(0,Math.min(o.largura,px-o.strikeCompra))
    :Math.max(0,Math.min(o.largura,o.strikeCompra-px));
   o.retornoPct=o.riscoMax>0?R(((intr-o.debito)/o.riscoMax)*100,1):0;
   o.encerradaEm=agora;
  }
 }

 // 2) Selecionar oportunidades únicas por raiz (prioriza papéis presentes na grade do Profit!)
 const elegiveis=dedupPorRaiz(rows.map(avaliarQuantAcao)).filter(a=>
  a.preco>=5&&(opgMap.has(a.ticker)||OPCOES_LIQUIDAS.has(a.ticker)||a.liquidez>=15e6)&&a.saude5>=2.4
 );
 const rankComProfit=(a,b)=>((opgMap.has(b.ticker)?15:0)+b.scoreMensal)-((opgMap.has(a.ticker)?15:0)+a.scoreMensal);
 const nAltas=regime.codigo==='defensivo'?2:4;
 const nBaixas=regime.codigo==='defensivo'?4:2;
 const altas=elegiveis.filter(a=>a.saude5>=3.1&&(a.mm200===null||a.mm200>-3)&&(a.mom===null||a.mom>=0)).sort(rankComProfit).slice(0,nAltas);
 const baixas=elegiveis.filter(a=>a.mm200!==null&&a.mm200<-6&&a.mom!==null&&a.mom<-8).sort((a,b)=>(opgMap.has(b.ticker)?-15:0)+a.scoreMensal-((opgMap.has(a.ticker)?-15:0)+b.scoreMensal)).slice(0,nBaixas);

 const raizesOpsAtivas=new Set(ops.filter(x=>x.status==='ativa').map(x=>raizCodigo(x.ticker)+'|'+x.direcao));
 const criarEstrutura=(a,tipo)=>{
  const opgRow=opgMap.get(a.ticker);
  const real=montarTravaProfit(opgRow,tipo);
  const venc=real?real.vencimento:vencFallback;
  const dedup=a.ticker+'|'+tipo+'|'+venc;
  if(ops.some(x=>x.dedup===dedup)||raizesOpsAtivas.has(a.raiz+'|'+tipo))return;
  raizesOpsAtivas.add(a.raiz+'|'+tipo);

  if(real){
   const est=tipo==='alta'?'Trava de Alta (Call)':'Trava de Baixa (Put)';
   const explicacao='Montada com prêmios reais da grade do seu Profit ('+real.codCompra+' a R$ '+fmt(real.premioCompra)+' / '+real.codVenda+' a R$ '+fmt(real.premioVenda)+'). Risco máximo travado em R$ '+fmt(real.riscoMax)+' para ganho potencial de R$ '+fmt(real.ganhoMax)+' (payoff '+fmt(real.payoff,2)+'x)'+(real.ivCompra?' · IV '+fmt(real.ivCompra,1)+'%':'')+'. '+a.motivo+'.';
   ops.unshift({
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,estrutura:est,direcao:tipo,status:'ativa',simulada:true,
    fonte:real.fonte,codCompra:real.codCompra,codVenda:real.codVenda,ivCompra:real.ivCompra,
    criadaEm:agora,vencimento:venc,spotEntrada:real.spot,spotAtual:real.spot,
    strikeCompra:real.strikeCompra,strikeVenda:real.strikeVenda,largura:real.largura,
    debito:real.debito,riscoMax:real.riscoMax,ganhoMax:real.ganhoMax,breakeven:real.breakeven,
    payoff:real.payoff,retornoPct:0,
    tese:'Compra '+real.codCompra+' (K '+fmt(real.strikeCompra)+') / Venda '+real.codVenda+' (K '+fmt(real.strikeVenda)+')',
    explicacao
   });
   return;
  }

  const step=passoStrike(a.preco);
  if(tipo==='alta'){
   const k1=roundStrike(a.preco),k2=roundStrike(a.preco+Math.max(step*2,a.preco*0.06));
   const largura=R(k2-k1,2);if(!(largura>0))return;
   const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2),be=R(k1+debito,2),payoff=R(ganhoMax/debito,2);
   ops.unshift({
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,estrutura:'Trava de Alta (Call)',direcao:'alta',status:'ativa',simulada:true,
    fonte:'Estimativa (conecte Profit)',codCompra:null,codVenda:null,ivCompra:null,
    criadaEm:agora,vencimento:venc,spotEntrada:a.preco,spotAtual:a.preco,
    strikeCompra:k1,strikeVenda:k2,largura,debito,riscoMax:debito,ganhoMax,breakeven:be,
    payoff,retornoPct:0,
    tese:'Compra Call K '+fmt(k1)+' / Venda Call K '+fmt(k2),
    explicacao:'Trava de Alta de risco definido escolhida pela confluência de Saúde '+fmt(a.saude5,2)+'/5 e tendência positiva. Risco máximo travado em R$ '+fmt(debito)+' para payoff estimado de '+fmt(payoff,2)+'x acima de R$ '+fmt(be)+' (abra a Grade do Profit para prêmios exatos de tela).'
   });
  }else{
   const k1=roundStrike(a.preco),k2=roundStrike(a.preco-Math.max(step*2,a.preco*0.06));
   const largura=R(k1-k2,2);if(!(largura>0))return;
   const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2),be=R(k1-debito,2),payoff=R(ganhoMax/debito,2);
   ops.unshift({
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,estrutura:'Trava de Baixa (Put)',direcao:'baixa',status:'ativa',simulada:true,
    fonte:'Estimativa (conecte Profit)',codCompra:null,codVenda:null,ivCompra:null,
    criadaEm:agora,vencimento:venc,spotEntrada:a.preco,spotAtual:a.preco,
    strikeCompra:k1,strikeVenda:k2,largura,debito,riscoMax:debito,ganhoMax,breakeven:be,
    payoff,retornoPct:0,
    tese:'Compra Put K '+fmt(k1)+' / Venda Put K '+fmt(k2),
    explicacao:'Trava de Baixa (proteção/tendência de queda) escolhida por negociar '+fmt(a.mm200,1)+'% abaixo da MM200 com momentum '+fmt(a.mom,1)+'%. Risco limitado ao débito de R$ '+fmt(debito)+' com breakeven em R$ '+fmt(be)+'.'
   });
  }
 };
 altas.forEach(a=>criarEstrutura(a,'alta'));
 baixas.forEach(a=>criarEstrutura(a,'baixa'));

 lsSet(K.OPCOES,ops.slice(0,80));
 return ops;
}

/* ---------- v1149: CARTEIRA FIIs (TOP 8 · RENDA MENSAL · TIJOLO + PAPEL) ---------- */
function rebalancearCarteiraFiis(fiiRows,opts={}){
 if(!Array.isArray(fiiRows)||!fiiRows.length)return lsGet(K.FIIS,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.FIIS,null);
 const ntnb=N(opts.ntnb)??6.8;
 const forcar=!!opts.forcar;

 const pxMap=new Map(fiiRows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.cotacao??r?.preco)]));
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar){
  for(const p of atual.posicoes){
   const px=pxMap.get(p.ticker);
   if(px>0){p.precoAtual=R(px,2);p.retornoPct=R(((px/p.precoEntrada)-1)*100,2);}
  }
  atual.atualizadaEm=agoraIso;
  lsSet(K.FIIS,atual);
  return atual;
 }

 const cands=dedupPorRaiz(fiiRows.map(r=>{
  const tk=String(r?.ticker||'').toUpperCase();
  const px=N(r?.cotacao??r?.preco),pvp=N(r?.p_vp??r?.pvp),dy=N(r?.dy);
  const spread=N(r?.spread_ntnb)??(dy!==null?R(dy-ntnb,2):null);
  const vac=N(r?.vacancia),liq=N(r?.liquidez)||0,sc=N(r?.score)??60;
  const tipo=String(r?.tipo||'Híbrido'),seg=String(r?.segmento||'Diversificado');
  const descPvp=pvp!==null&&pvp<1?R((1-pvp)*100,0):0;
  const raz=[];
  if(pvp!==null&&pvp<1)raz.push('negocia com desconto patrimonial de '+descPvp+'% (P/VP '+fmt(pvp,2)+'x)');
  else if(pvp!==null)raz.push('P/VP equilibrado ('+fmt(pvp,2)+'x)');
  if(dy!==null)raz.push('DY 12m de '+fmt(dy,1)+'% (~'+fmt(dy/12,2)+'%/mês isento de IR)');
  if(spread!==null&&spread>0)raz.push('spread real de +'+fmt(spread,2)+'pp sobre NTN-B');
  if(tipo==='Tijolo'&&vac!==null)raz.push('vacância física controlada em '+fmt(vac,1)+'%');
  const explicacao='FII de '+tipo+' ('+seg+') com nota '+fmt(sc,0)+': '+raz.slice(0,3).join('; ')+'.';
  return {ticker:tk,raiz:raizCodigo(tk),tipo,segmento:seg,preco:R(px,2),pvp:R(pvp,2),dy:R(dy,2),spread:R(spread,2),vacancia:vac!==null?R(vac,1):null,liquidez:liq,score:sc,explicacao};
 })).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=400000&&
  a.pvp!==null&&a.pvp>=0.62&&a.pvp<=1.12&&
  a.dy!==null&&a.dy>=7.0&&a.dy<=17.0&&
  (a.tipo!=='Tijolo'||a.vacancia===null||a.vacancia<=16)
 ).sort((a,b)=>(b.score+(b.spread||0)*2-(b.pvp||1)*8)-(a.score+(a.spread||0)*2-(a.pvp||1)*8));

 const alvoN=opts.topN||8,escolhidas=[],segCnt={},raizes=new Set();
 let nPapel=0,nTijolo=0;
 for(const a of cands){
  if(escolhidas.length>=alvoN)break;
  if(raizes.has(a.raiz))continue;
  if((segCnt[a.segmento]||0)>=2)continue;
  const ehPapel=/papel|receb|cri/i.test(a.tipo);
  if(ehPapel&&nPapel>=4)continue;
  if(!ehPapel&&nTijolo>=5)continue;
  raizes.add(a.raiz);
  segCnt[a.segmento]=(segCnt[a.segmento]||0)+1;
  if(ehPapel)nPapel++;else nTijolo++;
  escolhidas.push({
   ticker:a.ticker,raiz:a.raiz,tipo:a.tipo,segmento:a.segmento,
   entradaEm:agoraIso,precoEntrada:a.preco,precoAtual:a.preco,retornoPct:0,
   pvp:a.pvp,dy:a.dy,dyMensal:R((a.dy||0)/12,2),spread:a.spread,vacancia:a.vacancia,
   liquidez:a.liquidez,score:a.score,explicacao:a.explicacao
  });
 }
 const dyMedio=escolhidas.length?R(escolhidas.reduce((s,p)=>s+(p.dy||0),0)/escolhidas.length,2):0;
 const pvpMedio=escolhidas.length?R(escolhidas.reduce((s,p)=>s+(p.pvp||0),0)/escolhidas.length,2):0;
 const nova={mesRef,ntnb,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,dyMedio,pvpMedio,posicoes:escolhidas};
 lsSet(K.FIIS,nova);
 return nova;
}

/* ---------- v1149: CARTEIRA ETFs (ALL WEATHER · PESOS DINÂMICOS POR REGIME) ---------- */
const ETFS_FALLBACK=[
 {tk:'IVVB11',nome:'iShares S&P 500 BRL',cat:'EUA · Dólar',tx:'0,23%',quad:'Crescimento ↑ · Dólar',desc:'Replica o S&P 500 com exposição cambial ao dólar.'},
 {tk:'WRLD11',nome:'Investo FTSE Global (VT)',cat:'Global · Dólar',tx:'0,30%',quad:'Crescimento ↑ · Diversificação',desc:'Mais de 9.000 empresas globais (EUA, Europa, Ásia e emergentes).'},
 {tk:'NASD11',nome:'Trend Nasdaq 100',cat:'Tech EUA · Dólar',tx:'0,30%',quad:'Crescimento ↑ · Juros ↓',desc:'As 100 maiores não-financeiras da Nasdaq em dólar.'},
 {tk:'BOVA11',nome:'iShares Ibovespa',cat:'Brasil · Ações',tx:'0,10%',quad:'Crescimento ↑ · Brasil',desc:'Replica o índice Ibovespa com altíssima liquidez na B3.'},
 {tk:'DIVO11',nome:'It Now IDIV Dividendos',cat:'Brasil · Dividendos',tx:'0,50%',quad:'Estabilidade · Renda',desc:'Empresas pagadoras de dividendos da B3 (reinveste proventos).'},
 {tk:'GOLD11',nome:'Trend Ouro (IAU)',cat:'Ouro · Proteção',tx:'0,30%',quad:'Inflação ↑ · Crise Geopolítica',desc:'Ouro físico em dólar — proteção clássica do All Weather de Dalio.'},
 {tk:'B5P211',nome:'It Now IMA-B5 P2',cat:'Renda Fixa · IPCA+',tx:'0,20%',quad:'Inflação ↑ · Curto Prazo',desc:'Tesouro IPCA+ até 5 anos com alíquota fixa de 15% e sem come-cotas.'},
 {tk:'IMAB11',nome:'It Now IMA-B',cat:'Renda Fixa · IPCA+',tx:'0,25%',quad:'Inflação ↑ · Juros ↓',desc:'Cesta completa de NTN-Bs (Tesouro IPCA+ curto e longo).'},
 {tk:'HASH11',nome:'Hashdex Nasdaq Crypto',cat:'Cripto · Dólar',tx:'1,30%',quad:'Liquidez Global ↑',desc:'Cesta regulada na B3 liderada por Bitcoin e Ethereum.'}
];

function rebalancearCarteiraEtfs(etfList,opts={}){
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const regime=opts.regime||lsGet(K.REGIME,null)||{codigo:'neutro',rotulo:'Neutro / Seletivo'};
 const atual=lsGet(K.ETFS,null);
 const base=(Array.isArray(etfList)&&etfList.length?etfList:ETFS_FALLBACK);
 const mapa=new Map(base.map(e=>[String(e.tk||e.ticker||'').toUpperCase(),e]));

 const modelos={
  risco_on:[['IVVB11',20],['NASD11',15],['BOVA11',15],['DIVO11',10],['B5P211',15],['IMAB11',5],['GOLD11',15],['HASH11',5]],
  neutro:[['IVVB11',20],['WRLD11',15],['DIVO11',15],['BOVA11',5],['B5P211',15],['IMAB11',10],['GOLD11',20]],
  defensivo:[['B5P211',25],['IMAB11',10],['GOLD11',25],['IVVB11',15],['WRLD11',10],['DIVO11',15]]
 };
 const alvo=modelos[regime.codigo]||modelos.neutro;
 const prevMap=new Map((atual?.posicoes||[]).map(p=>[p.ticker,p]));

 const posicoes=alvo.map(([tk,peso])=>{
  const info=mapa.get(tk)||{tk,nome:tk,cat:'Global',tx:'—',quad:'All Weather',desc:''};
  const prev=prevMap.get(tk);
  const px=N(info.px??info.preco);
  const ent=prev?.precoEntrada||(px>0?R(px,2):null);
  const at=px>0?R(px,2):(prev?.precoAtual||null);
  const ret=ent&&at?R(((at/ent)-1)*100,2):0;
  const explicacao='Peso de '+peso+'% no regime '+regime.rotulo+' para cobrir o quadrante "'+info.quad+'" ('+info.cat+', taxa '+info.tx+'). '+info.desc;
  return {
   ticker:tk,nome:info.nome,cat:info.cat,tx:info.tx,quad:info.quad,pesoPct:peso,
   entradaEm:prev?.entradaEm||agoraIso,precoEntrada:ent,precoAtual:at,d1:N(info.d1),retornoPct:ret,explicacao
  };
 });
 const retPond=R(posicoes.reduce((s,p)=>s+(p.retornoPct||0)*(p.pesoPct/100),0),2);
 const nova={mesRef,regime:regime.codigo,regimeRotulo:regime.rotulo,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,retornoPct:retPond,posicoes};
 lsSet(K.ETFS,nova);
 return nova;
}

/* ---------- v1149: CARTEIRA AÇÕES AMERICANAS (TOP 10 · US$ · S&P / NASDAQ) ---------- */
function rebalancearCarteiraUS(usRows,opts={}){
 if(!Array.isArray(usRows)||!usRows.length)return lsGet(K.US,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.US,null);
 const forcar=!!opts.forcar;

 const normUS=usRows.filter(r=>r&&r.ticker).map(r=>{
  const px=N(r.preco_referencia??r.preco??r.price);
  const pl=N(r.pl),pvp=N(r.pvp),dy=N(r.dividend_yield??r.dy);
  const lpa=px&&pl>0?px/pl:null,vpa=px&&pvp>0?px/pvp:null;
  const graham=lpa>0&&vpa>0?Math.sqrt(22.5*lpa*vpa):null;
  return {
   ...r,
   ticker:String(r.ticker).toUpperCase(),
   empresa:r.company_name||r.empresa||r.ticker,
   setor:r.sector||r.setor||'US Equity',
   preco:px,
   justo:N(r.justo)??(graham?R(graham,2):null),
   dy,
   liquidez:N(r.liquidez_diaria_usd??r.liquidez_diaria_brl??r.liquidez)||50e6
  };
 });

 const pxMap=new Map(normUS.map(r=>[r.ticker,r.preco]));
 const temDup=atual?.posicoes?.length?(new Set(atual.posicoes.map(p=>raizCodigo(p.ticker))).size<atual.posicoes.length):false;
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar&&!temDup){
  for(const p of atual.posicoes){
   const px=pxMap.get(p.ticker);
   if(px>0){p.precoAtual=R(px,2);p.retornoPct=R(((px/p.precoEntrada)-1)*100,2);}
  }
  atual.atualizadaEm=agoraIso;
  lsSet(K.US,atual);
  return atual;
 }

 const avaliados=dedupPorRaiz(normUS.map(avaliarQuantAcao)).filter(a=>
  a.ticker&&a.preco>=5&&a.pl>0&&a.pl<=45&&a.saude5>=2.8&&(a.banco||a.dl===null||a.dl<=3.8)
 ).sort((a,b)=>b.scoreMensal-a.scoreMensal);

 const alvoN=opts.topN||10,maxSetor=3,escolhidas=[],setorCnt={},raizes=new Set();
 for(const av of avaliados){
  if(escolhidas.length>=alvoN)break;
  if(raizes.has(av.raiz))continue;
  if((setorCnt[av.setor]||0)>=maxSetor)continue;
  raizes.add(av.raiz);
  setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
  const expUS=av.explicacao.replace(/R\$/g,'US$');
  escolhidas.push({
   ticker:av.ticker,raiz:av.raiz,empresa:av.empresa,setor:av.setor,market:'US',
   entradaEm:agoraIso,precoEntrada:av.preco,precoAtual:av.preco,retornoPct:0,
   justo:av.justo,margem:av.margem,saude5:av.saude5,fscore:av.fscore,
   magicScore:av.magicScore,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:expUS
  });
 }
 if(!escolhidas.length&&atual?.posicoes?.length)return {...atual,ultimaFalha:'Nenhuma empresa elegível no novo snapshot; carteira anterior preservada.'};
 const nova={mesRef,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,reference:opts.reference||null,posicoes:escolhidas};
 lsSet(K.US,nova);
 return nova;
}

/* ---------- v1149: RELATÓRIO SEMANAL E MENSAL CONSOLIDADO (6 CARTEIRAS) ---------- */
function gerarRelatorioPeriodo(periodo='semanal'){
 const dias=periodo==='mensal'?30:7;
 const corte=Date.now()-dias*86400000;
 const mens=lsGet(K.MENSAL,null),fwds=lsGet(K.FWD,[]),ops=lsGet(K.OPCOES,[]),funds=lsGet(K.FUND,[]);
 const fiis=lsGet(K.FIIS,null),etfs=lsGet(K.ETFS,null),us=lsGet(K.US,null);
 const regime=lsGet(K.REGIME,null);
 const posM=mens?.posicoes||[];
 const retMensal=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
 const ordM=[...posM].sort((a,b)=>(b.retornoPct||0)-(a.retornoPct||0));
 const melhores=ordM.slice(0,3),piores=ordM.slice(-3).reverse();
 const bench=mens?.bench||{ibovPct:0,cdiPct:0,alphaIbov:retMensal,alphaCdi:retMensal,maxDdPct:0};

 const posUS=us?.posicoes||[];
 const retUS=posUS.length?R(posUS.reduce((s,p)=>s+(p.retornoPct||0),0)/posUS.length,2):0;
 const posFii=fiis?.posicoes||[];
 const retFii=posFii.length?R(posFii.reduce((s,p)=>s+(p.retornoPct||0),0)/posFii.length,2):0;
 const posEtf=etfs?.posicoes||[];
 const retEtf=etfs?.retornoPct||0;

 const fwdPer=fwds.filter(f=>Date.parse(f.abertaEm||0)>=corte||Date.parse(f.encerradaEm||0)>=corte);
 const metSwing=calcularMetricasForward(fwdPer.length?fwdPer:fwds);
 const opsAtv=ops.filter(o=>o.status==='ativa'),opsEnc=ops.filter(o=>o.status==='encerrada');
 const opsProfit=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
 const retOps=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,2):0;
 const dataStr=new Date().toLocaleDateString('pt-BR');

 const texto=[
  'DIÁRIO TRADER · RELATÓRIO '+(periodo==='mensal'?'MENSAL':'SEMANAL')+' DA MESA QUANT ('+dataStr+')',
  '==================================================',
  'REGIME DE MERCADO: '+(regime?.rotulo||'Neutro / Seletivo')+(regime?' ('+fmt(regime.pctAcimaMM200,0)+'% acima MM200 · Mom mediano '+fmt(regime.momMediana,1)+'%)':''),
  '1) CARTEIRA MENSAL QUANT BR ('+(mens?.mesRef||'—')+' · '+posM.length+' ações únicas · pesos iguais)',
  '   Retorno acumulado: '+(retMensal>=0?'+':'')+fmt(retMensal,2)+'% | IBOV: '+(bench.ibovPct>=0?'+':'')+fmt(bench.ibovPct,2)+'% | CDI: +'+fmt(bench.cdiPct,2)+'%',
  '   Alpha vs IBOV: '+(bench.alphaIbov>=0?'+':'')+fmt(bench.alphaIbov,2)+'pp | Max DD: '+fmt(bench.maxDdPct,2)+'%',
  '   Destaques de alta: '+(melhores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—'),
  '   Maiores quedas (transparência): '+(piores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—'),
  '2) CARTEIRA AÇÕES EUA ('+posUS.length+' ações em US$ · pesos iguais)',
  '   Retorno acumulado: '+(retUS>=0?'+':'')+fmt(retUS,2)+'% · Top: '+(posUS.slice(0,4).map(x=>x.ticker).join(', ')||'—'),
  '3) CARTEIRA FIIs B3 ('+posFii.length+' fundos · DY médio '+fmt(fiis?.dyMedio||0,2)+'% a.a. · P/VP '+fmt(fiis?.pvpMedio||0,2)+'x)',
  '   Variação de cota: '+(retFii>=0?'+':'')+fmt(retFii,2)+'% · Renda est.: ~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês',
  '4) CARTEIRA ETFs ALL WEATHER ('+posEtf.length+' ETFs · regime '+(etfs?.regimeRotulo||'Neutro')+')',
  '   Retorno ponderado: '+(retEtf>=0?'+':'')+fmt(retEtf,2)+'% · Alocação: '+(posEtf.slice(0,5).map(x=>x.ticker+' '+x.pesoPct+'%').join(', ')||'—'),
  '5) SWING TRADE & FORWARD TEST',
  '   Sinais: '+metSwing.total+' ('+metSwing.abertas+' abertos · '+metSwing.encerradas+' encerrados)',
  '   Acerto: '+(metSwing.winRate!=null?fmt(metSwing.winRate,1)+'%':'N/D')+' · Expectativa: '+(metSwing.expectancyR!=null?fmt(metSwing.expectancyR,2)+'R':'N/D')+' · Profit Factor: '+(metSwing.profitFactor!=null?fmt(metSwing.profitFactor,2):'N/D'),
  '6) CARTEIRA DE OPÇÕES (RISCO DEFINIDO · '+opsProfit+' c/ grade Profit)',
  '   Estruturas: '+opsAtv.length+' ativas · '+opsEnc.length+' encerradas · Retorno médio: '+(retOps>=0?'+':'')+fmt(retOps,1)+'%',
  '7) TESES FUNDAMENTALISTAS MONITORADAS: '+funds.length+' ativa(s)',
  'Observação: ambiente 100% simulado e auditável; desempenho passado não garante retorno futuro.'
 ].join('\n');

 return {periodo,dataStr,mesRef:mens?.mesRef||'—',retMensal,retUS,retFii,retEtf,bench,regime,posM,posUS,posFii,posEtf,melhores,piores,metSwing,opsAtv,opsEnc,opsProfit,retOps,fundsCount:funds.length,texto};
}

let __ultRows=null,__ultOpts={};
function syncMesaQuant(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return null;
 __ultRows=rows;
 __ultOpts={...__ultOpts,...opts};
 hidratarNuvemMesa();
 const regime=detectarRegimeMercado(rows);
 const o2={...__ultOpts,regime};
 const f=syncFromFundamentalRows(rows,o2);
 const m=rebalancearCarteiraMensal(rows,o2);
 const s=syncSwingOportunidades(rows,o2);
 const o=syncRadarOpcoes(rows,o2);
 const fiiRows=Array.isArray(o2.fiis)?o2.fiis:(typeof root.DiarioFiis==='function'?root.DiarioFiis()?.rows:null);
 const fi=fiiRows&&fiiRows.length?rebalancearCarteiraFiis(fiiRows,{...o2,ntnb:o2.ntnb}):lsGet(K.FIIS,null);
 const et=rebalancearCarteiraEtfs(o2.etfs,o2);
 const us=Array.isArray(o2.us)&&o2.us.length?rebalancearCarteiraUS(o2.us,o2):lsGet(K.US,null);
 salvarNuvemMesa(!!opts.forcar);
 return {regime,fund:f,mensal:m,swing:s,opcoes:o,fiis:fi,etfs:et,us};
}

/* ---------- v1148: GRÁFICO SVG CARTEIRA MENSAL × IBOV × CDI ---------- */
function renderBenchmarkSvg(hist){
 if(!Array.isArray(hist)||hist.length<1)return '';
 const pts=hist.length===1?[hist[0],{...hist[0],d:'Atual'}]:hist;
 const W=560,H=132,P=16;
 const all=pts.flatMap(p=>[p.cart,p.ibov,p.cdi]).filter(Number.isFinite);
 const mn=Math.min(...all,98),mx=Math.max(...all,102),span=Math.max(1,mx-mn);
 const sx=i=>R(P+(i/(pts.length-1))*(W-P*2),1);
 const sy=v=>R(H-P-((v-mn)/span)*(H-P*2),1);
 const path=k=>pts.map((p,i)=>(i?'L':'M')+sx(i)+','+sy(p[k])).join(' ');
 return '<div class="rtq-bench-box"><div class="rtq-bench-hd"><b>Curva Comparativa (Base 100)</b><span><i class="rtq-dot rtq-dot-cart"></i>Carteira Mensal <i class="rtq-dot rtq-dot-ibov"></i>IBOV <i class="rtq-dot rtq-dot-cdi"></i>CDI</span></div>'+
  '<svg viewBox="0 0 '+W+' '+H+'" class="rtq-bench-svg" role="img" aria-label="Curva Carteira Mensal versus IBOV e CDI">'+
  '<line x1="'+P+'" y1="'+sy(100)+'" x2="'+(W-P)+'" y2="'+sy(100)+'" stroke="currentColor" stroke-opacity="0.18" stroke-dasharray="4 4"/>'+
  '<path d="'+path('cdi')+'" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="3 3"/>'+
  '<path d="'+path('ibov')+'" fill="none" stroke="#38bdf8" stroke-width="1.8"/>'+
  '<path d="'+path('cart')+'" fill="none" stroke="#f59e0b" stroke-width="2.4"/>'+
  '</svg></div>';
}

function exportarRelatorioPdf(periodo){
 const r=gerarRelatorioPeriodo(periodo);
 if(typeof window==='undefined')return r;
 const w=window.open('','_blank','width=860,height=720');
 if(!w){try{window.print()}catch{}return r;}
 w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório '+E(periodo==='mensal'?'Mensal':'Semanal')+' · Mesa Quant</title><style>body{font-family:Inter,system-ui,sans-serif;padding:28px;color:#0f172a;background:#fff;max-width:780px;margin:0 auto}h1{font-size:18px;margin:0 0 6px}p.sub{color:#475569;font-size:12px;margin:0 0 18px}pre{white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.55;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px}@media print{button{display:none}}</style></head><body><h1>Diário de Trader · Relatório '+E(periodo==='mensal'?'Mensal (30d)':'Semanal (7d)')+'</h1><p class="sub">Mesa Quantitativa &amp; Central de Teses · Gerado em '+E(r.dataStr)+'</p><pre>'+E(r.texto)+'</pre><p style="margin-top:14px"><button onclick="window.print()">Salvar em PDF / Imprimir</button></p></body></html>');
 w.document.close();
 try{setTimeout(()=>{w.focus();w.print()},250)}catch{}
 return r;
}

/* ---------- v1150: CRUZAMENTO CARTEIRA REAL, SIMULADOR DE APORTE E HISTÓRICO AUDITÁVEL ---------- */
function carteiraRealMap(){
 const m=new Map();
 try{
  const snap=typeof root.pfCalc==='function'?root.pfCalc():null;
  const pos=Array.isArray(snap?.pos)?snap.pos:[];
  for(const p of pos){
   const tk=String(p?.tk||p?.ativo||'').toUpperCase().trim();
   const q=N(p?.q)??0;
   if(!tk||!(q>0))continue;
   const custo=N(p?.custo)??0,v=N(p?.v)??0;
   const info={tk,q,v,pm:custo>0?R(custo/q,2):null};
   m.set(tk,info);
   const rz=raizCodigo(tk);
   if(!m.has('R:'+rz))m.set('R:'+rz,info);
  }
 }catch{}
 return m;
}
function seloCarteiraReal(tk,realMap,cur='R$'){
 if(!realMap||!realMap.size)return '';
 const u=String(tk||'').toUpperCase();
 const hit=realMap.get(u)||realMap.get('R:'+raizCodigo(u));
 if(hit){
  return '<span class="rtq-own-pill" title="Ativo presente na sua aba Carteira">Na sua carteira'+(hit.pm?' · PM '+cur+' '+fmt(hit.pm):'')+'</span>';
 }
 return '<span class="rtq-new-pill">Nova</span>';
}
function getAportes(){
 return Object.assign({br:10000,us:5000,fiis:10000,etfs:10000},lsGet(K.APORTE,{}));
}
function simularAporte(posicoes,valorTotal,modoPeso='igual'){
 const val=Math.max(0,N(valorTotal)||0);
 const porTicker=new Map();
 if(!Array.isArray(posicoes)||!posicoes.length||!(val>0)){
  return {valor:val,totalInvestido:0,sobra:val,rendaMensalTotal:0,porTicker};
 }
 const n=posicoes.length;
 let totalInvestido=0,rendaMensalTotal=0;
 for(const p of posicoes){
  const peso=modoPeso==='peso'?(N(p.pesoPct)||0)/100:(1/n);
  const alvo=val*peso;
  const px=N(p.precoAtual??p.precoEntrada);
  const qtd=px>0?Math.floor(alvo/px):0;
  const alocado=px>0?R(qtd*px,2):0;
  const dyM=N(p.dyMensal)??(N(p.dy)?p.dy/12:0);
  const rendaMensal=dyM>0?R(alocado*(dyM/100),2):0;
  totalInvestido+=alocado;
  rendaMensalTotal+=rendaMensal;
  porTicker.set(p.ticker,{qtd,alocado,alvo:R(alvo,2),rendaMensal});
 }
 totalInvestido=R(totalInvestido,2);
 return {valor:val,totalInvestido,sobra:R(Math.max(0,val-totalInvestido),2),rendaMensalTotal:R(rendaMensalTotal,2),porTicker};
}
function renderBarraAporte(deskKey,valor,cur,sim,mostrarRenda=false){
 const presets=cur==='US$'?[1000,2500,5000,10000,25000]:[5000,10000,25000,50000,100000];
 return '<div class="rtq-aporte-bar">'+
  '<div class="rtq-aporte-ctrl"><label>Simular aporte ('+E(cur)+'): <input type="number" min="0" step="500" value="'+E(valor)+'" data-rtq-aporte-inp="'+E(deskKey)+'" aria-label="Valor do aporte simulado"></label>'+
  '<div class="rtq-aporte-chips">'+presets.map(v=>'<button type="button" class="'+(Number(valor)===v?'on':'')+'" data-rtq-aporte-preset="'+E(deskKey)+'" data-rtq-val="'+v+'">'+(v>=1000?(v/1000)+'k':v)+'</button>').join('')+'</div></div>'+
  '<div class="rtq-aporte-res"><span>Alocado: <b>'+E(cur)+' '+fmt(sim.totalInvestido,2)+'</b></span><span>Sobra: <b>'+E(cur)+' '+fmt(sim.sobra,2)+'</b></span>'+(mostrarRenda?'<span>Renda mensal est.: <b class="rtq-pos">'+E(cur)+' '+fmt(sim.rendaMensalTotal,2)+'/mês</b></span>':'')+'</div></div>';
}
function renderHistoricoTrocas(lista,titulo,cur='R$'){
 const arr=Array.isArray(lista)?lista:[];
 if(!arr.length)return '<details class="rtq-hist-box"><summary>'+E(titulo)+' (0 encerradas ainda)</summary><p class="rtq-meta" style="margin:8px 0 0">As trocas de rebalanceamento e operações encerradas serão registradas aqui com data, preços e motivo objetivo.</p></details>';
 return '<details class="rtq-hist-box"><summary>'+E(titulo)+' ('+arr.length+' registro'+(arr.length>1?'s':'')+')</summary>'+
  '<div class="scr-table-wrap" style="margin-top:8px"><table class="tech-table"><thead><tr><th>Ativo</th><th>Entrada</th><th>Saída</th><th>Retorno</th><th>Motivo objetivo</th></tr></thead><tbody>'+
  arr.slice(0,40).map(h=>{
   const ret=N(h.retornoPct??h.resultadoR);
   const suf=h.retornoPct!=null?'%':'R';
   return '<tr><th>'+E(h.ticker)+'</th><td class="tech-num">'+cur+' '+fmt(h.precoEntrada??h.entrada)+'</td><td class="tech-num">'+cur+' '+fmt(h.precoSaida??h.saida)+'</td><td class="tech-num">'+(ret!=null?((ret>=0?'+':'')+fmt(ret,2)+suf):'—')+'</td><td>'+E(h.motivoSaida||h.motivo||'—')+'</td></tr>';
  }).join('')+'</tbody></table></div></details>';
}

/* ---------- ETAPA 11: UI DA CENTRAL INTELIGENTE DE TESES ---------- */
function renderCentralTeses(manualHtml){
 let sub=lsGet(K.SUB,'geral');
 let relP=lsGet(K.REL,'semanal');
 // v1159: se o usuário ficou salvo no antigo Bom Dia/Fechamento (movido para Mercado -> Jornal), volta para Visão Geral (6 carteiras)
 if(sub==='rel'&&['bomdia','fechamento'].includes(relP)){
  sub='geral';relP='semanal';
  lsSet(K.SUB,'geral');lsSet(K.REL,'semanal');
 }
 const mens=lsGet(K.MENSAL,null),ops=lsGet(K.OPCOES,[]);
 const fiis=lsGet(K.FIIS,null),etfs=lsGet(K.ETFS,null),us=lsGet(K.US,null);
 const tecs=lsGet(K.TEC,[]),funds=lsGet(K.FUND,[]),duplas=lsGet(K.DUPLA,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]),evs=lsGet(K.EV,[]);
 const regime=lsGet(K.REGIME,null);
 const realMap=carteiraRealMap();
 const aportes=getAportes();
 const agora=new Date(),mesHoje=agora.toISOString().slice(0,7);
 const avisoVirada=mens&&mens.mesRef&&mens.mesRef!==mesHoje
  ?'Novo mês detectado ('+mesHoje+'): clique em "Atualizar / Rebalancear" para rodar o rebalanceamento mensal com histerese.'
  :(agora.getDay()===1?'Segunda-feira: seu Relatório Semanal (7d) está pronto na aba Relatórios para revisão e exportação em PDF.':'');

 const nav=[
  ['geral','Visão Geral'],
  ['mensal','Carteira BR ('+(mens?.posicoes?.length||0)+')'],
  ['us','Ações EUA ('+(us?.posicoes?.length||0)+')'],
  ['fiis','FIIs ('+(fiis?.posicoes?.length||0)+')'],
  ['etfs','ETFs ('+(etfs?.posicoes?.length||0)+')'],
  ['tec','Swing Trade ('+tecs.length+')'],
  ['opcoes','Opções ('+ops.length+')'],
  ['fund','Fundamentalistas ('+funds.length+')'],
  ['dupla','Dupla ('+duplas.length+')'],
  ['fwd','Forward & Ranking'],
  ['rel','Relatórios & Publicar'],
  ['manual','Manuais']
 ];
 const regCls=regime?.codigo==='defensivo'?'stopada':regime?.codigo==='risco_on'?'ativa':'';
 const head='<div class="rtq-shell">'+
  '<header class="rtq-head"><div><p class="rtq-kicker">MESA QUANTITATIVA MULTIATIVO &amp; CENTRAL DE TESES · SIMULADO</p><h2>Ações BR, EUA, FIIs, ETFs, Swing Trade e Opções</h2><p class="rtq-sub">Seleção determinística por código (1 ação por empresa · Saúde 0–5 · Piotroski · Magic Formula · All Weather · Grade Profit) · PC + celular.</p>'+
  (regime?'<div class="rtq-regime-bar"><span class="rtq-pill '+regCls+'">Regime: '+E(regime.rotulo)+'</span><small>'+E(fmt(regime.pctAcimaMM200,0)+'% acima MM200 · '+regime.regra)+'</small></div>':'')+
  '</div>'+
  '<div class="rtq-hacts">'+(sub!=='geral'?'<button type="button" class="btn s" data-rtq-sub="geral">← Visão Geral</button>':'')+'<button type="button" class="btn s" data-rtq-rebal="1">Atualizar / Rebalancear</button><button type="button" class="btn s" data-eb-open="fibo">Estratégias</button></div></header>'+
  '<div class="rtq-tabs" role="tablist" aria-label="Sub-abas da Central de Teses">'+nav.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(sub===k)+'" class="'+(sub===k?'on':'')+'" data-rtq-sub="'+k+'">'+E(lbl)+'</button>').join('')+'</div>';

 let body='';
 if(sub==='geral'){
  const posM=mens?.posicoes||[],posUS=us?.posicoes||[],posF=fiis?.posicoes||[],posE=etfs?.posicoes||[];
  const retM=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
  const retUS=posUS.length?R(posUS.reduce((s,p)=>s+(p.retornoPct||0),0)/posUS.length,2):0;
  const retF=posF.length?R(posF.reduce((s,p)=>s+(p.retornoPct||0),0)/posF.length,2):0;
  const retE=etfs?.retornoPct||0;
  const metSw=calcularMetricasForward(fwds);
  const opsAtv=ops.filter(o=>o.status==='ativa');
  const opsProf=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
  const retOps=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,1):0;
  const todosAtivos=[...posM,...posUS,...posF,...posE];
  const nNaCarteira=realMap.size?todosAtivos.filter(p=>realMap.has(p.ticker)||realMap.has('R:'+raizCodigo(p.ticker))).length:0;

  const desks=[
   {k:'mensal',cls:'mensal',tag:'CARTEIRA BR',nome:'Ações Brasil (Top 12)',ret:(retM>=0?'+':'')+fmt(retM,2)+'%',ok:retM>=0,m1:posM.length+' ações únicas',m2:'Alpha IBOV '+(mens?.bench?.alphaIbov>=0?'+':'')+fmt(mens?.bench?.alphaIbov||0,2)+'pp',top:posM.slice(0,4).map(x=>x.ticker).join(', ')||'—'},
   {k:'us',cls:'us',tag:'AÇÕES EUA · US$',nome:'Ações Americanas (Top 10)',ret:(retUS>=0?'+':'')+fmt(retUS,2)+'%',ok:retUS>=0,m1:posUS.length+' ações em US$',m2:'S&P / Nasdaq Quant',top:posUS.slice(0,4).map(x=>x.ticker).join(', ')||'Carregando…'},
   {k:'fiis',cls:'fiis',tag:'CARTEIRA FIIs',nome:'Fundos Imobiliários (Top 8)',ret:'DY '+fmt(fiis?.dyMedio||0,1)+'%',ok:true,m1:posF.length+' fundos (Tijolo+Papel)',m2:'Renda ~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês · P/VP '+fmt(fiis?.pvpMedio||0,2)+'x',top:posF.slice(0,4).map(x=>x.ticker).join(', ')||'Carregando…'},
   {k:'etfs',cls:'etfs',tag:'ETFs ALL WEATHER',nome:'Alocação Macro ('+(etfs?.regimeRotulo||'Neutro')+')',ret:(retE>=0?'+':'')+fmt(retE,2)+'%',ok:retE>=0,m1:posE.length+' ETFs (100%)',m2:'Dólar + IPCA+ + Ouro + BR',top:posE.slice(0,4).map(x=>x.ticker+' '+x.pesoPct+'%').join(', ')||'—'},
   {k:'tec',cls:'swing',tag:'SWING TRADE',nome:'Entradas Táticas & Forward',ret:metSw.winRate!=null?fmt(metSw.winRate,0)+'% acerto':metSw.abertas+' abertas',ok:true,m1:metSw.total+' sinais ('+metSw.abertas+' ab.)',m2:'Exp. '+(metSw.expectancyR!=null?fmt(metSw.expectancyR,2)+'R':'em formação'),top:tecs.slice(0,4).map(x=>x.ticker).join(', ')||'—'},
   {k:'opcoes',cls:'opcoes',tag:'OPÇÕES · PROFIT',nome:'Travas de Risco Definido',ret:(retOps>=0?'+':'')+fmt(retOps,1)+'%',ok:retOps>=0,m1:opsAtv.length+' ativas · '+opsProf+' Profit',m2:'100% risco definido',top:opsAtv.slice(0,4).map(x=>x.ticker).join(', ')||'—'}
  ];

  body='<div class="rtq-kpis">'+
   [['Carteiras ativas','6 mesas'],['Ativos monitorados',todosAtivos.length+opsAtv.length],['Na sua Carteira real',realMap.size?(nNaCarteira+' em comum'):'Sem posições'],['Relatórios','Semanal + Mensal']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<div class="rtq-grid">'+desks.map(d=>'<article class="rtq-card rtq-card-'+d.cls+'"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-'+d.cls+'">'+E(d.tag)+'</span> <b>'+E(d.nome)+'</b></div><span class="rtq-pill '+(d.ok?'ativa':'stopada')+'">'+E(d.ret)+'</span></div>'+
    '<div class="rtq-kv"><div><span>Cobertura</span><b>'+E(d.m1)+'</b></div><div><span>Métrica chave</span><b>'+E(d.m2)+'</b></div></div>'+
    '<p class="rtq-meta">Destaques: '+E(d.top)+'</p>'+
    '<div class="rtq-acts"><button type="button" class="btn s" data-rtq-sub="'+d.k+'">Abrir mesa</button></div></article>').join('')+'</div>';
 }else if(sub==='manual'){
  body=manualHtml||'<p class="rtq-empty">Nenhuma tese manual cadastrada.</p>';
 }else if(sub==='mensal'){
  const pos=mens?.posicoes||[];
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const mediaSaude=pos.length?R(pos.reduce((s,p)=>s+(p.saude5||0),0)/pos.length,2):0;
  const bench=mens?.bench||{ibovPct:0,cdiPct:0,alphaIbov:retTot,alphaCdi:retTot,maxDdPct:0};
  const sim=simularAporte(pos,aportes.br,'igual');
  body='<section class="rtq-desk-banner rtq-desk-mensal"><div><span class="rtq-desk-tag rtq-tag-mensal">CARTEIRA MENSAL</span><strong>Posição Mensal Quant BR (Top 12 · Pesos Iguais)</strong></div><p>Horizonte mensal com rebalanceamento no 1º pregão, limite de 1 código por empresa (sem PETR4+PETR3) e máx. 3 ações por setor.</p></section>'+
   '<div class="rtq-kpis">'+
   [['Mês referência',mens?.mesRef||'—'],['Ações únicas',pos.length+' (pesos iguais)'],['Carteira vs IBOV',(retTot>=0?'+':'')+fmt(retTot,2)+'% vs '+(bench.ibovPct>=0?'+':'')+fmt(bench.ibovPct,2)+'%'],['Alpha vs IBOV',(bench.alphaIbov>=0?'+':'')+fmt(bench.alphaIbov,2)+'pp'],['Saúde média',fmt(mediaSaude,2)+' / 5']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderBarraAporte('br',aportes.br,'R$',sim,false)+
   renderBenchmarkSvg(mens?.histBench)+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-mensal"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-mensal">CARTEIRA MENSAL</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.empresa)+' · '+E(p.setor)+'</small></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada ('+E((p.entradaEm||'').slice(5,10).split('-').reverse().join('/'))+')</span><b>R$ '+fmt(p.precoEntrada)+'</b></div><div><span>Atual</span><b>R$ '+fmt(p.precoAtual)+'</b></div><div><span>Valor Justo</span><b>'+(p.justo?'R$ '+fmt(p.justo):'—')+'</b></div><div><span>Saúde · F-Score</span><b>'+fmt(p.saude5,2)+'/5 · '+p.fscore+'/9</b></div><div><span>Magic · Score</span><b>'+fmt(p.magicScore,0)+' · '+fmt(p.scoreMensal,1)+'</b></div><div><span>Aporte ('+E(fmt(aportes.br,0))+')</span><b>'+(ap?ap.qtd+' ações · R$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(p.explicacao||p.motivo)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-fa-abrir="'+E(p.ticker)+'">Ficha</button><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Clique em "Atualizar / Rebalancear" acima para montar automaticamente a 1ª Carteira Mensal Quant (Top 12 da B3).</p>')+
   renderHistoricoTrocas(mens?.historico,'Histórico de trocas da Carteira Mensal','R$');
 }else if(sub==='us'){
  const estado=root.DiarioAnalisesPlus?.estadoUS?.()||{},pos=us?.posicoes||[];
  const msgUS=estado.loading?'Consultando base americana…':estado.error?'Não foi possível atualizar a base americana. '+(pos.length?'Carteira anterior mantida. ':'')+'Tente Atualizar / Rebalancear.':estado.rows&&!pos.length?'Base recebida: '+estado.rows+' ativos; nenhum atende aos critérios atuais.':estado.reference?'Base de referência: '+String(estado.reference).slice(0,10)+' · '+estado.rows+' ativos consultados.':'Aguardando consulta à base americana.';
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const mediaSaude=pos.length?R(pos.reduce((s,p)=>s+(p.saude5||0),0)/pos.length,2):0;
  const sim=simularAporte(pos,aportes.us,'igual');
  body='<section class="rtq-desk-banner rtq-desk-us"><div><span class="rtq-desk-tag rtq-tag-us">AÇÕES EUA · US$</span><strong>Carteira Americana Quant (Top 10 · Dólar · S&amp;P / Nasdaq)</strong></div><p>Seleção em dólar por Saúde Financeira (0–5), Piotroski F-Score e Magic Formula, com 1 classe por empresa (sem GOOG+GOOGL) e máx. 3 por setor.</p></section>'+
   '<div class="rtq-kpis">'+
   [['Mês referência',us?.mesRef||'—'],['Ações EUA',pos.length+' (pesos iguais)'],['Retorno (US$)',pos.length?(retTot>=0?'+':'')+fmt(retTot,2)+'%':'—'],['Saúde média',pos.length?fmt(mediaSaude,2)+' / 5':'—']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<p class="rtq-empty" role="status">'+E(msgUS)+'</p>'+renderBarraAporte('us',aportes.us,'US
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-us"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-us">AÇÕES EUA</span> '+seloCarteiraReal(p.ticker,realMap,'US$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.empresa)+' · '+E(p.setor)+'</small></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada</span><b>US$ '+fmt(p.precoEntrada)+'</b></div><div><span>Atual</span><b>US$ '+fmt(p.precoAtual)+'</b></div><div><span>Valor Justo</span><b>'+(p.justo?'US$ '+fmt(p.justo):'—')+'</b></div><div><span>Saúde · F-Score</span><b>'+fmt(p.saude5,2)+'/5 · '+p.fscore+'/9</b></div><div><span>Magic · Score</span><b>'+fmt(p.magicScore,0)+' · '+fmt(p.scoreMensal,1)+'</b></div><div><span>Aporte</span><b>'+(ap?ap.qtd+' sh · US$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(p.explicacao||p.motivo)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>';
   }).join('')+'</div>'
    :'');
 }else if(sub==='fiis'){
  const pos=fiis?.posicoes||[];
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const sim=simularAporte(pos,aportes.fiis,'igual');
  body='<section class="rtq-desk-banner rtq-desk-fiis"><div><span class="rtq-desk-tag rtq-tag-fiis">CARTEIRA FIIs</span><strong>Fundos Imobiliários Quant (Top 8 · Renda Mensal Isenta)</strong></div><p>Equilíbrio automático entre Tijolo e Papel (máx. 2 por segmento), P/VP entre 0,62× e 1,12×, DY saudável (7%–17%) e spread positivo sobre NTN-B.</p></section>'+
   '<div class="rtq-kpis">'+
   [['FIIs selecionados',pos.length+' (Tijolo + Papel)'],['DY médio 12m',fmt(fiis?.dyMedio||0,2)+'% a.a.'],['Renda mensal est.','~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês'],['P/VP médio',fmt(fiis?.pvpMedio||0,2)+'x'],['Var. cota',(retTot>=0?'+':'')+fmt(retTot,2)+'%']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderBarraAporte('fiis',aportes.fiis,'R$',sim,true)+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-fiis"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-fiis">FII · '+E(p.tipo)+'</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.segmento)+'</small></div><span class="rtq-pill ativa">DY '+fmt(p.dy,1)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Cota ent. / atual</span><b>R$ '+fmt(p.precoEntrada)+' / '+fmt(p.precoAtual)+'</b></div><div><span>P/VP</span><b>'+fmt(p.pvp,2)+'x</b></div><div><span>Renda/mês est.</span><b>'+(ap&&ap.rendaMensal>0?'R$ '+fmt(ap.rendaMensal,2):'~'+fmt(p.dyMensal,2)+'%')+'</b></div><div><span>Spread NTN-B</span><b>'+(p.spread!=null?(p.spread>=0?'+':'')+fmt(p.spread,2)+'pp':'—')+'</b></div><div><span>Vacância</span><b>'+(p.vacancia!=null?fmt(p.vacancia,1)+'%':'—')+'</b></div><div><span>Aporte</span><b>'+(ap?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhido:</b> '+E(p.explicacao)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-ap-fiiabrir="'+E(p.ticker)+'">Ficha FII</button><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Carregando base de Fundos Imobiliários da B3… Clique em "Atualizar / Rebalancear" se precisar.</p>');
 }else if(sub==='etfs'){
  const pos=etfs?.posicoes||[];
  const sim=simularAporte(pos,aportes.etfs,'peso');
  body='<section class="rtq-desk-banner rtq-desk-etfs"><div><span class="rtq-desk-tag rtq-tag-etfs">CARTEIRA ETFs · ALL WEATHER</span><strong>Alocação Macro por Regime ('+E(etfs?.regimeRotulo||'Neutro / Seletivo')+')</strong></div><p>Combina EUA/Global (dólar), Brasil, Renda Fixa IPCA+ e Ouro com pesos ajustados automaticamente ao regime de mercado (Dalio / Markowitz).</p></section>'+
   '<div class="rtq-kpis">'+
   [['ETFs na carteira',pos.length+' (100% alocado)'],['Regime ativo',etfs?.regimeRotulo||'Neutro'],['Retorno ponderado',(etfs?.retornoPct>=0?'+':'')+fmt(etfs?.retornoPct||0,2)+'%'],['Rebalanceamento','Dinâmico por regime']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderBarraAporte('etfs',aportes.etfs,'R$',sim,false)+
   (pos.length?'<div class="rtq-grid">'+pos.map(p=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-etfs"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-etfs">ETF · '+p.pesoPct+'%</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>'+E(p.ticker)+'</b> <small>'+E(p.nome)+' · '+E(p.cat)+'</small></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Peso alvo</span><b>'+p.pesoPct+'%</b></div><div><span>Cotação</span><b>'+(p.precoAtual?'R$ '+fmt(p.precoAtual):'—')+'</b></div><div><span>Aporte sugerido</span><b>'+(ap?(ap.qtd?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'Alvo R$ '+fmt(ap.alvo,0)):'—')+'</b></div><div><span>Taxa · Quadrante</span><b>'+E(p.tx)+' · '+E(p.quad)+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhido:</b> '+E(p.explicacao)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-ap-etf-conselho="'+E(p.ticker)+'">Dalio &amp; Markowitz</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Clique em "Atualizar / Rebalancear" para montar a carteira All Weather de ETFs.</p>');
 }else if(sub==='opcoes'){
  const atv=ops.filter(o=>o.status==='ativa'),enc=ops.filter(o=>o.status==='encerrada');
  const retM=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,1):0;
  const nProf=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
  body='<section class="rtq-desk-banner rtq-desk-opcoes"><div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · RISCO DEFINIDO</span><strong>Radar &amp; Carteira de Travas Verticais (Grade do seu Profit)</strong></div><p>Puxa strikes, códigos e prêmios reais (Bid/Ask) da ponte do Profit quando conectada; 100% travas de risco definido e zero venda descoberta.</p><div class="rtq-hacts" style="margin-top:8px"><button type="button" class="btn s" data-rtq-profit-opc="1">Puxar Grade do Profit</button><button type="button" class="btn s" data-an-sub="opcoes">Abrir Grade ao Vivo</button></div></section>'+
   '<div class="rtq-kpis">'+
   [['Estruturas ativas',atv.length],['Com grade Profit',nProf+' / '+ops.length],['Retorno médio',(retM>=0?'+':'')+fmt(retM,1)+'%'],['Regra de risco','100% risco definido']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   (ops.length?'<div class="rtq-grid">'+ops.slice(0,24).map(o=>{
    const isProf=String(o.fonte||'').startsWith('Profit');
    return '<article class="rtq-card rtq-card-opcoes"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · '+(isProf?'PROFIT':'ESTIMATIVA')+'</span> '+seloCarteiraReal(o.ticker,realMap,'R$')+' <b>'+E(o.ticker)+'</b> <small>'+E(o.estrutura)+' · Venc. '+E(o.vencimento.split('-').reverse().join('/'))+'</small></div><span class="rtq-pill '+(o.retornoPct>=0?'ativa':'stopada')+'">'+(o.retornoPct>=0?'+':'')+fmt(o.retornoPct,1)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Spot ent. / atual</span><b>R$ '+fmt(o.spotEntrada)+' / '+fmt(o.spotAtual)+'</b></div><div><span>Strikes (C / V)</span><b>'+fmt(o.strikeCompra)+' / '+fmt(o.strikeVenda)+'</b></div><div><span>Risco máx. (Débito)</span><b>R$ '+fmt(o.riscoMax)+'</b></div><div><span>Ganho máx.</span><b>R$ '+fmt(o.ganhoMax)+'</b></div><div><span>Breakeven</span><b>R$ '+fmt(o.breakeven)+'</b></div><div><span>Payoff'+(o.ivCompra?' · IV':'')+'</span><b>'+fmt(o.payoff,2)+'×'+(o.ivCompra?' · '+fmt(o.ivCompra,0)+'%':'')+'</b></div></div>'+
     (o.codCompra&&o.codVenda?'<p class="rtq-meta">Contratos Profit: <b>'+E(o.codCompra)+'</b> (Compra) / <b>'+E(o.codVenda)+'</b> (Venda) · '+E(o.fonte)+'</p>':'<p class="rtq-meta">'+E(o.tese)+' · '+E(o.fonte||'Estimativa')+'</p>')+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(o.explicacao||o.tese)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(o.ticker)+'" data-rtq-tipo="opcoes">Avaliar c/ Áurea</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Nenhuma estrutura de opções simulada ainda. Clique em "Puxar Grade do Profit" ou "Atualizar / Rebalancear".</p>')+
   renderHistoricoTrocas(enc.map(o=>({ticker:o.ticker,precoEntrada:o.debito,precoSaida:o.spotAtual,retornoPct:o.retornoPct,motivoSaida:'Vencimento '+o.vencimento})),'Histórico de opções encerradas','R$');
 }else if(sub==='tec'){
  const encSw=fwds.filter(f=>f.status==='encerrada');
  body='<section class="rtq-desk-banner rtq-desk-swing"><div><span class="rtq-desk-tag rtq-tag-swing">SWING TRADE</span><strong>Entradas Táticas (5 a 25 dias · Stop-First no Forward Test)</strong></div><p>Separa ações em tendência acima da MM200 com momentum positivo, RSI saudável e Risco/Retorno ≥ 1,8× — 1 código por empresa.</p></section>'+
   (tecs.length?'<div class="rtq-grid">'+tecs.slice(0,40).map(t=>{
    const o=t.originais||{},cur=CURR[t.market]||'R$';
    const why=t.explicacao||('Setup '+t.estrategia+' confirmado com confluências: '+((t.confluencias||[]).join(', ')||'estrutura de tendência')+' e R/R '+fmt(o.rr)+'×.');
    return '<article class="rtq-card rtq-card-swing"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-swing">SWING TRADE</span> '+seloCarteiraReal(t.ticker,realMap,cur)+' <b>'+E(t.ticker)+'</b> <small>'+E(t.market)+' · '+E(t.tf)+' · '+E(t.estrategia)+'</small></div><span class="rtq-pill '+E(t.status)+'">'+E(t.status.replace('_',' '))+'</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada sim.</span><b>'+cur+' '+fmt(o.entrada)+'</b></div><div><span>Atual</span><b>'+cur+' '+fmt(t.cotacaoAtual)+'</b></div><div><span>Stop orig.</span><b>'+cur+' '+fmt(o.stop)+'</b></div><div><span>Alvo orig.</span><b>'+cur+' '+fmt(o.alvos?.[1]||o.alvos?.[0])+'</b></div><div><span>R/R · Nota</span><b>'+fmt(o.rr)+' · '+fmt(o.nota,1)+'</b></div><div><span>Resultado</span><b>'+(t.resultadoR!=null?(t.resultadoR>=0?'+':'')+fmt(t.resultadoR)+'R':'Em aberto')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(why)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(t.ticker)+'">Terminal</button><button type="button" class="btn s" data-eb-open="'+E(t.estrategia)+'">Estratégia</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="tecnica">Parecer Áurea</button></div></article>';
   }).join('')+'</div>':'<p class="rtq-empty">Nenhuma entrada de Swing Trade registrada ainda. Clique em "Atualizar / Rebalancear" ou rode o Scanner Técnico.</p>')+
   renderHistoricoTrocas(encSw,'Histórico de operações Swing Trade encerradas','R$');
 }else if(sub==='fund'){
  body=funds.length?'<div class="rtq-grid">'+funds.slice(0,40).map(t=>'<article class="rtq-card"><div class="rtq-card-top"><div>'+seloCarteiraReal(t.ticker,realMap,'R$')+' <b>'+E(t.ticker)+'</b> <small>'+E(t.empresa)+' · '+E(t.setor)+'</small></div><span class="rtq-pill ativa">Margem '+fmt(t.margemSeguranca,1)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Preço inicial</span><b>R$ '+fmt(t.precoInicial)+'</b></div><div><span>Atual</span><b>R$ '+fmt(t.cotacaoAtual)+'</b></div><div><span>Valor justo</span><b>R$ '+fmt(t.valorJusto)+'</b></div><div><span>ROE / P/L</span><b>'+fmt(t.fundamentos?.roe,1)+'% / '+fmt(t.fundamentos?.pl,1)+'</b></div></div>'+
   '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(t.premissas)+'</div><p class="rtq-meta">Riscos: '+E((t.riscos||[]).join(' · '))+'</p>'+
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
  const modoRel=relP==='mensal'?'mensal':'semanal';
  const pubCfg=getPubConfig(),dimLbl=pubCfg.formato==='stories'?'1080×1920':'1080×1350';
  const navRel='<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-sub="geral">← Ver as 6 Carteiras</button>'+
   '<button type="button" class="btn s'+(modoRel==='semanal'?' on':'')+'" data-rtq-relp="semanal">Boletim Semanal (7d)</button>'+
   '<button type="button" class="btn s'+(modoRel==='mensal'?' on':'')+'" data-rtq-relp="mensal">Boletim Mensal (30d)</button></div>'+
   renderBarraEstudio(pubCfg);
  const rel=gerarRelatorioPeriodo(modoRel);
  body='<section class="rtq-desk-banner rtq-desk-us"><div><span class="rtq-desk-tag rtq-tag-us">ESTÚDIO · MESA QUANT</span><strong>Boletim '+(modoRel==='mensal'?'Mensal (30d)':'Semanal (7d)')+' Consolidado (6 Carteiras)</strong></div><p>Texto estruturado com altas e quedas (transparência total), pronto para WhatsApp, Thread X, Card PNG, Carrossel (5 slides) ou PDF.</p></section>'+
   navRel+
   '<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="'+E(modoRel)+'">Copiar p/ WhatsApp</button>'+
   '<button type="button" class="btn s" data-rtq-thread-rel="'+E(modoRel)+'">Copiar Thread X</button>'+
   '<button type="button" class="btn s" data-rtq-png-rel="'+E(modoRel)+'">Card PNG ('+dimLbl+')</button>'+
   '<button type="button" class="btn s" data-rtq-carrossel-rel="'+E(modoRel)+'">Carrossel (5 PNGs)</button>'+
   '<button type="button" class="btn s" data-rtq-pdf-rel="'+E(modoRel)+'">Exportar PDF</button></div>'+
   '<div class="rtq-kpis">'+
   [['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs (cota)',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%'],['Swing Trade',rel.metSwing.total+' ('+rel.metSwing.abertas+' ab.)'],['Opções ('+rel.opsProfit+' Profit)',(rel.retOps>=0?'+':'')+fmt(rel.retOps,1)+'%']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<pre class="rtq-rel-pre">'+E(rel.texto)+'</pre>';
 }
 return head+'<div class="rtq-body">'+body+'</div></div>';
}

/* ---------- v1156: RENDERIZADOR DO ESTÚDIO DENTRO DE MERCADO -> JORNAL DO PREGÃO ---------- */
function renderEstudioJornal(modo='bomdia'){
 const pubCfg=getPubConfig(),dimLbl=pubCfg.formato==='stories'?'1080×1920':'1080×1350';
 if(modo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  return '<section class="rtq-desk-banner rtq-desk-swing"><div><span class="rtq-desk-tag rtq-tag-swing">FECHAMENTO DO PREGÃO · 18H30</span><strong>Resumo do dia na B3, maiores altas/baixas e gatilhos da Mesa</strong></div><p>Consolida fechamento de IBOV, Dólar, destaques do pregão e status de Swing Trade + Opções.</p></section>'+
   renderBarraEstudio(pubCfg)+
   '<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-bd-refresh="1">Atualizar agora</button>'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="fechamento">Copiar p/ WhatsApp</button>'+
   '<button type="button" class="btn s" data-rtq-thread-rel="fechamento">Copiar Thread X</button>'+
   '<button type="button" class="btn s" data-rtq-png-rel="fechamento">Card PNG ('+dimLbl+')</button></div>'+
   '<div class="rtq-kpis">'+fc.kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<pre class="rtq-rel-pre">'+E(fc.textoWhatsapp)+'</pre>';
 }
 const bd=gerarBomDiaMercado(__bdCache);
 return '<section class="rtq-desk-banner rtq-desk-mensal"><div><span class="rtq-desk-tag rtq-tag-mensal">BOM DIA MERCADO · ABERTURA</span><strong>Notas estilo Broadcast prontas p/ WhatsApp, X e Instagram</strong></div><p>Dados ao vivo da borda Cloudflare e cotações do app (Ásia completa, Exterior, Dólar, Agenda e Manchetes).</p></section>'+
  renderBarraEstudio(pubCfg)+
  '<div class="rtq-hacts" style="margin-bottom:10px">'+
  '<button type="button" class="btn s" data-rtq-bd-refresh="1">Atualizar agora</button>'+
  '<button type="button" class="btn s" data-rtq-copiar-rel="bomdia">Copiar p/ WhatsApp</button>'+
  '<button type="button" class="btn s" data-rtq-thread-rel="bomdia">Copiar Thread X</button>'+
  '<button type="button" class="btn s" data-rtq-png-rel="bomdia">Card PNG ('+dimLbl+')</button></div>'+
  '<div class="rtq-kpis">'+bd.kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  '<pre class="rtq-rel-pre">'+E(bd.textoWhatsapp)+'</pre>';
}

/* ---------- v1153: CONFIGURAÇÃO DA MARCA/@ E FORMATO (FEED 4:5 vs STORIES 9:16) ---------- */
function getPubConfig(){
 const raw=lsGet(K.PUB,{})||{};
 const marca=String(raw.marca||'Diário de Trader').trim().slice(0,48)||'Diário de Trader';
 const arroba=String(raw.arroba||'').trim().slice(0,32);
 const formato=raw.formato==='stories'?'stories':'feed';
 return {marca,arroba,formato};
}
function assinaturaPub(){
 const c=getPubConfig();
 return c.marca+(c.arroba?' · '+(c.arroba.startsWith('@')?c.arroba:'@'+c.arroba):'');
}
function renderBarraEstudio(cfg){
 const c=cfg||getPubConfig();
 return '<div class="rtq-aporte-bar"><div class="rtq-aporte-ctrl">'+
  '<label>Marca: <input type="text" maxlength="40" value="'+E(c.marca)+'" data-rtq-pub-inp="marca" placeholder="Diário de Trader" style="width:140px"></label>'+
  '<label>Seu @: <input type="text" maxlength="28" value="'+E(c.arroba)+'" data-rtq-pub-inp="arroba" placeholder="@seuperfil" style="width:120px"></label></div>'+
  '<div class="rtq-aporte-chips">'+
  '<button type="button" class="'+(c.formato==='feed'?'on':'')+'" data-rtq-pub-fmt="feed">Feed 4:5 (1080×1350)</button>'+
  '<button type="button" class="'+(c.formato==='stories'?'on':'')+'" data-rtq-pub-fmt="stories">Stories 9:16 (1080×1920)</button></div></div>';
}

/* ---------- v1151: BOM DIA MERCADO & ESTÚDIO DE PUBLICAÇÃO (100% CLOUDFLARE + CANVAS 2D · ZERO SUPABASE) ---------- */
let __bdCache=null,__bdAt=0,__bdBusy=false;
async function carregarDadosBomDia(forcar=false){
 if(__bdBusy)return __bdCache;
 if(!forcar&&__bdCache&&Date.now()-__bdAt<15*60000)return __bdCache;
 if(typeof fetch!=='function')return __bdCache;
 __bdBusy=true;
 const out={macro:null,noticias:null,em:new Date().toISOString()};
 try{
  const [rM,rN]=await Promise.allSettled([
   fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/macro',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(9000)}).then(r=>r.ok?r.json():null),
   fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/noticias',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null)
  ]);
  if(rM.status==='fulfilled'&&rM.value)out.macro=rM.value;
  if(rN.status==='fulfilled'&&rN.value)out.noticias=rN.value;
  __bdCache=out;
  __bdAt=Date.now();
 }catch{}
 __bdBusy=false;
 return __bdCache;
}

function extrairIndicesMacro(macro){
 const itens=[];
 const pushArr=arr=>{if(Array.isArray(arr))arr.forEach(x=>{if(x&&(x.n||x.nome||x.s))itens.push(x)});};
 if(Array.isArray(macro?.grupos))macro.grupos.forEach(g=>pushArr(g?.itens));
 if(Array.isArray(macro?.mercados?.grupos))macro.mercados.grupos.forEach(g=>pushArr(g?.itens));
 if(Array.isArray(macro?.itens))pushArr(macro.itens);
 if(Array.isArray(macro?.indices))pushArr(macro.indices);
 // Fallback em memória: lê MDO.v, IMG.cotacoesPublicas e CQ.d do próprio app (evita N/D na abertura)
 try{
  const mdo=(typeof MDO!=='undefined'?MDO:root.MDO);
  if(Array.isArray(mdo?.v?.mercados?.grupos))mdo.v.mercados.grupos.forEach(g=>pushArr(g?.itens));
 }catch{}
 try{
  const img=(typeof IMG!=='undefined'?IMG:root.IMG);
  if(Array.isArray(img?.cotacoesPublicas))pushArr(img.cotacoesPublicas);
 }catch{}
 try{
  if(root.CQ?.d){
   Object.entries(root.CQ.d).forEach(([k,v])=>{if(v&&Number.isFinite(Number(v.var??v.d1)))itens.push({s:k,n:k,p:v.ult??v.px,v:v.var??v.d1});});
  }
 }catch{}
 const find=rx=>itens.find(x=>{
  const ok=rx.test(String(x.n||x.nome||'')+' '+String(x.s||x.c||''));
  if(!ok)return false;
  return N(x.v??x.var??x.d1??x.pct)!=null||N(x.p??x.ult??x.px??x.preco)!=null;
 });
 const pick=(rx,rotulo)=>{
  const it=find(rx);if(!it)return null;
  const v=N(it.v??it.var??it.d1??it.pct),p=N(it.p??it.ult??it.px??it.preco);
  return {nome:rotulo||it.n||it.s,p,v};
 };
 return {
  nikkei:pick(/nikkei|n225|ni225/i,'Nikkei (Japão)'),
  kospi:pick(/kospi|ks11/i,'Kospi (Seul)'),
  taiex:pick(/taiex|twii/i,'Taiex (Taiwan)'),
  xangai:pick(/xangai|shanghai|000001\.ss|shcomp/i,'Xangai'),
  shenzhen:pick(/shenzhen|399001/i,'Shenzhen'),
  hangseng:pick(/hang ?seng|hsi/i,'Hang Seng (HK)'),
  sp500:pick(/s&p ?500|s&p fut|gspc|spx|es=f/i,'S&P 500'),
  nasdaq:pick(/nasdaq|ixic|ndx|nq=f/i,'Nasdaq'),
  dax:pick(/\bdax\b|gdaxi/i,'DAX'),
  dolar:pick(/d[oó]lar|brl=x|usdbrl|usd\/brl/i,'Dólar'),
  brent:pick(/brent|bz=f|brn1/i,'Petróleo Brent'),
  minerio:pick(/min[eé]rio|fef2|tio=f|dalian|dce:i/i,'Minério de Ferro'),
  ouro:pick(/ouro|gold|gc=f/i,'Ouro'),
  vix:pick(/\bvix\b/i,'VIX')
 };
}

function filtrarManchetesPtBr(newsRaw){
 const arr=Array.isArray(newsRaw)?newsRaw:[];
 const ruído=/\b(52 semanas|52-week|target price|price target|reitera compra|downgrades?|upgrades?|oil prices|stocks?|shares?|fed's|trump's|sec filing|form 4|insider|dividendo extraordin[aá]rio da)\b/i;
 const macroRe=/\b(brasil|ibovespa|b3|d[oó]lar|juros|selic|copom|bc\b|banco central|focus|ipca|infla[cç][aã]o|pib|fiscal|fazenda|lula|haddad|trabuco|governo|petrobras|vale|petr[oó]leo|opep|min[eé]rio|china|fed\b|payroll|eua|wall street|europa|alemanha|bolsas?|c[aâ]mbio|tesouro)\b/i;
 const inglesRe=/\b(the |and |for |with |from |after |says |amid |as |set for |rises |falls |drops )\b/i;
 const scored=arr.map(n=>{
  const t=String(n?.t||n?.titulo||'').trim();
  if(!t||t.length<18)return null;
  let score=0;
  if(macroRe.test(t))score+=5;
  if(/[ãõçáéíóúâêô]/i.test(t))score+=3;
  if(inglesRe.test(t)&&!/[ãõçáéíóúâêô]/i.test(t))score-=8;
  if(ruído.test(t))score-=6;
  return {t,score};
 }).filter(x=>x&&x.score>=0).sort((a,b)=>b.score-a.score);
 const out=[];
 for(const s of scored){
  if(out.length>=3)break;
  if(!out.some(p=>p.slice(0,24).toLowerCase()===s.t.slice(0,24).toLowerCase()))out.push(s.t);
 }
 return out;
}

function gerarBomDiaMercado(dados){
 const d=new Date();
 const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=String(d.getFullYear()).slice(-2);
 const dataCurta=dd+'/'+mm+'/'+yy,dataStr=d.toLocaleDateString('pt-BR');
 const idx=extrairIndicesMacro(dados?.macro);
 const fmtVar=x=>x&&x.v!=null?(x.v>=0?'+':'')+fmt(x.v,2)+'%':'N/D';
 const asiaList=[idx.kospi,idx.taiex,idx.nikkei,idx.xangai,idx.shenzhen,idx.hangseng].filter(x=>x&&x.v!=null);
 const asiaMedia=asiaList.length?asiaList.reduce((s,x)=>s+x.v,0)/asiaList.length:null;
 const tomAsia=asiaMedia===null?'Bolsas da Ásia e Exterior no radar da abertura'
  :asiaMedia>=1.2?'Bolsas da Ásia fecham com fortes ganhos e apetite por risco'
  :asiaMedia>=0.2?'Bolsas da Ásia fecham em alta na esteira do exterior'
  :asiaMedia<=-1.2?'Bolsas da Ásia fecham em queda firme com aversão a risco'
  :asiaMedia<=-0.2?'Bolsas da Ásia recuam em sessão de cautela'
  :'Bolsas da Ásia fecham mistas à espera de catalisadores';

 let corpoAsia='Dados asiáticos em sincronização pela borda Cloudflare (clique em "Atualizar agora"). ';
 if(asiaList.length){
  const ord=[...asiaList].sort((a,b)=>Math.abs(b.v)-Math.abs(a.v));
  const dest=ord[0];
  const outros=asiaList.filter(x=>x!==dest);
  corpoAsia='As bolsas asiáticas '+((asiaMedia||0)>=0.2?'encerraram o pregão no positivo':(asiaMedia||0)<=-0.2?'fecharam no negativo':'tiveram sessão mista')+
   ', com destaque para '+dest.nome+', que '+(dest.v>=0?'avançou ':'recuou ')+fmt(Math.abs(dest.v),2)+'%'+
   (outros.length?'. Na região, '+outros.map(x=>x.nome+' '+(x.v>=0?'subiu ':'recuou ')+fmt(Math.abs(x.v),2)+'%').join('; '):'')+'. ';
 }
 const extList=[idx.sp500,idx.nasdaq,idx.dax].filter(x=>x&&x.v!=null);
 const corpoExt=extList.length
  ?'No Ocidente, os índices apontam '+extList.map(x=>x.nome+' ('+fmtVar(x)+')').join(', ')+'. '
  :'';
 const ativosTerm=[];
 if(idx.dolar&&idx.dolar.p!=null)ativosTerm.push('Dólar a R$ '+fmt(idx.dolar.p,2)+(idx.dolar.v!=null?' ('+fmtVar(idx.dolar)+')':''));
 if(idx.brent&&idx.brent.p!=null)ativosTerm.push('Brent a US$ '+fmt(idx.brent.p,2)+(idx.brent.v!=null?' ('+fmtVar(idx.brent)+')':''));
 if(idx.minerio&&idx.minerio.v!=null)ativosTerm.push('Minério '+fmtVar(idx.minerio));
 if(idx.ouro&&idx.ouro.p!=null)ativosTerm.push('Ouro em US$ '+fmt(idx.ouro.p,0)+(idx.ouro.v!=null?' ('+fmtVar(idx.ouro)+')':''));
 if(idx.vix&&idx.vix.p!=null)ativosTerm.push('VIX em '+fmt(idx.vix.p,1));
 const corpoTerm=ativosTerm.length?'Termômetro: '+ativosTerm.join(' · ')+'.':'';

 // Agenda real (Cloudflare + AG.v do app em memória)
 const hojeIso=d.toISOString().slice(0,10);
 let agendaRaw=Array.isArray(dados?.macro?.agenda)?dados.macro.agenda:[];
 try{
  const ag=(typeof AG!=='undefined'?AG:root.AG);
  if(!agendaRaw.length&&Array.isArray(ag?.v?.eventos))agendaRaw=ag.v.eventos;
 }catch{}
 const agendaHoje=agendaRaw.filter(a=>!a.em||String(a.em).slice(0,10)===hojeIso).slice(0,4);
 const agendaTxt=agendaHoje.length
  ?'Na agenda de hoje: '+agendaHoje.map(a=>{
   const hr=a.em&&String(a.em).includes('T')?new Date(a.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
   return (hr?hr+' ':'')+(a.p?a.p+' · ':'')+a.t+(a.proj?' (proj. '+a.proj+')':'');
  }).join('; ')+'. '
  :'Na agenda de hoje, atenção à abertura da curva de juros futuros (DI), câmbio e fluxo estrangeiro na B3. ';

 // Fluxo estrangeiro B3 em memória (FE.v)
 let fluxoTxt='';
 try{
  const fe=(typeof FE!=='undefined'?FE:root.FE);
  if(fe?.v?.ultimo&&Number.isFinite(Number(fe.v.ultimo.est))){
   const vDia=Number(fe.v.ultimo.est),vMes=Number(fe.v.mes);
   const fmtBi=v=>(v>=0?'+R$ ':'-R$ ')+fmt(Math.abs(v)/1e3,2)+' bi';
   fluxoTxt='Fluxo estrangeiro na B3: '+(vDia>=0?'entrada de ':'saída de ')+fmtBi(vDia)+' no último pregão'+(Number.isFinite(vMes)?' ('+fmtBi(vMes)+' no mês)':'')+'. ';
  }
 }catch{}

 const newsRaw=Array.isArray(dados?.noticias?.itens)?dados.noticias.itens:[];
 const manchetes=filtrarManchetesPtBr(newsRaw);
 const newsTxt=manchetes.length
  ?'No radar da manhã: '+manchetes.join(' · ')+'.'
  :'';

 const regime=lsGet(K.REGIME,null);

 const textoWhatsapp=[
  '*'+tomAsia+'*',
  '',
  '['+dataCurta+'] '+corpoAsia+corpoExt+corpoTerm,
  '',
  '*Vai rolar hoje: Brasil, Agenda e Destaques*',
  '',
  '['+dataCurta+'] '+agendaTxt+fluxoTxt+newsTxt,
  '',
  '_'+assinaturaPub()+' · Bom Dia Mercado (informativo e educativo)_'
 ].join('\n');

 const kpis=[
  ['Nikkei',fmtVar(idx.nikkei)],
  ['Hang Seng',fmtVar(idx.hangseng)],
  ['S&P 500',fmtVar(idx.sp500)],
  ['Dólar',idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2):'N/D'],
  ['Regime B3',regime?.rotulo||'Neutro']
 ];
 return {dataCurta,dataStr,tomAsia,kpis,textoWhatsapp,manchetes,agendaHoje};
}

/* ---------- v1152: FECHAMENTO DO PREGÃO (18H30), THREAD X/LINKEDIN E CARROSSEL (5 PNGs) ---------- */
function gerarFechamentoPregao(rows,dados){
 const d=new Date();
 const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=String(d.getFullYear()).slice(-2);
 const dataCurta=dd+'/'+mm+'/'+yy,dataStr=d.toLocaleDateString('pt-BR');
 const idx=extrairIndicesMacro(dados?.macro);
 const findIbov=()=>{
  const arr=[];
  if(Array.isArray(dados?.macro?.grupos))dados.macro.grupos.forEach(g=>{if(Array.isArray(g?.itens))arr.push(...g.itens)});
  const it=arr.find(x=>/ibovespa|bvsp/i.test(String(x.n||'')+' '+String(x.s||'')));
  return it?{p:N(it.p??it.ult),v:N(it.v??it.var)}:null;
 };
 const ibov=findIbov();
 const fmtVar=x=>x&&x.v!=null?(x.v>=0?'+':'')+fmt(x.v,2)+'%':'N/D';
 const liqs=(Array.isArray(rows)?rows:[]).filter(r=>r&&r.ticker&&N(r.d1??r.var_1d)!==null&&(N(r.liquidez??r.liquidez_diaria_brl)||0)>=5e6);
 const ord=[...liqs].sort((a,b)=>(N(b.d1??b.var_1d)||0)-(N(a.d1??a.var_1d)||0));
 const altas=ord.slice(0,3).map(r=>({ticker:String(r.ticker).toUpperCase(),v:N(r.d1??r.var_1d)}));
 const quedas=ord.slice(-3).reverse().map(r=>({ticker:String(r.ticker).toUpperCase(),v:N(r.d1??r.var_1d)}));

 const mens=lsGet(K.MENSAL,null),tecs=lsGet(K.TEC,[]),ops=lsGet(K.OPCOES,[]);
 const posM=mens?.posicoes||[];
 const retM=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
 const swAtv=tecs.filter(t=>t.status==='ativa').length,opAtv=ops.filter(o=>o.status==='ativa').length;
 const fmtLista=a=>a.length?a.map(x=>x.ticker+' ('+(x.v>=0?'+':'')+fmt(x.v,2)+'%)').join(', '):'aguardando cotações do dia';

 const tom=ibov&&ibov.v!=null?(ibov.v>=1?'Ibovespa fecha em forte alta':'Ibovespa fecha no campo '+(ibov.v>=0?'positivo':'negativo')):'Fechamento do Pregão B3';
 const textoWhatsapp=[
  '*'+tom+' · Resumo do Pregão*',
  '',
  '['+dataCurta+'] Ibovespa: '+(ibov&&ibov.p!=null?fmt(ibov.p,0)+' pts ('+fmtVar(ibov)+')':fmtVar(ibov))+' · Dólar: '+(idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2)+' ('+fmtVar(idx.dolar)+')':'N/D')+' · S&P 500: '+fmtVar(idx.sp500)+'.',
  '',
  '*Destaques da B3 (alta liquidez)*',
  'Maiores altas: '+fmtLista(altas)+'.',
  'Maiores quedas: '+fmtLista(quedas)+'.',
  '',
  '*Mesa Quantitativa no fechamento*',
  'Carteira Mensal BR: '+(retM>=0?'+':'')+fmt(retM,2)+'% ('+posM.length+' ações) · Swing Trade: '+swAtv+' abertas · Opções (risco definido): '+opAtv+' travas ativas.',
  '',
  '_'+assinaturaPub()+' · Fechamento do Pregão (informativo e educativo)_'
 ].join('\n');

 const kpis=[
  ['Ibovespa',fmtVar(ibov)],
  ['Dólar',idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2):'N/D'],
  ['Carteira BR',(retM>=0?'+':'')+fmt(retM,2)+'%'],
  ['Swing / Opções',swAtv+' / '+opAtv]
 ];
 return {dataCurta,dataStr,tom,kpis,altas,quedas,textoWhatsapp};
}

function formatarThreadX(modo='semanal'){
 const cortes=[];
 if(modo==='bomdia'){
  const bd=gerarBomDiaMercado(__bdCache);
  cortes.push('1/3 '+bd.tomAsia+' ('+bd.dataCurta+'): '+bd.kpis.slice(0,4).map(([l,v])=>l+' '+v).join(' | '));
  cortes.push('2/3 Agenda e destaques da manhã: '+(bd.agendaHoje.map(a=>a.t).join('; ')||'juros futuros, câmbio e fluxo estrangeiro')+(bd.manchetes[0]?'. Radar: '+bd.manchetes[0]:'')+'.');
  cortes.push('3/3 Regime da Mesa Quant: '+(bd.kpis[4]?.[1]||'Neutro')+'. Acompanhamento 100% quantitativo e educativo. #MercadoFinanceiro #B3');
 }else if(modo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  cortes.push('1/3 Fechamento B3 ('+fc.dataCurta+'): '+fc.kpis.map(([l,v])=>l+' '+v).join(' | '));
  cortes.push('2/3 Destaques líquidos do dia — Altas: '+(fc.altas.map(x=>x.ticker+' +'+fmt(x.v,1)+'%').join(', ')||'—')+' | Quedas: '+(fc.quedas.map(x=>x.ticker+' '+fmt(x.v,1)+'%').join(', ')||'—')+'.');
  cortes.push('3/3 Resumo auditável gerado no Diário de Trader (ambiente simulado e educativo). #Ibovespa #B3');
 }else{
  const rel=gerarRelatorioPeriodo(modo);
  const tit=modo==='mensal'?'Boletim Mensal (30d)':'Boletim Semanal (7d)';
  cortes.push('1/5 '+tit+' da Mesa Quant ('+rel.dataStr+') — Regime: '+(rel.regime?.rotulo||'Neutro')+'. Carteira BR: '+(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'% (Alpha IBOV '+(rel.bench.alphaIbov>=0?'+':'')+fmt(rel.bench.alphaIbov,2)+'pp).');
  cortes.push('2/5 Destaques de alta na Carteira BR: '+(rel.melhores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—')+'. Seleção por Saúde 0–5, Piotroski e Magic Formula.');
  cortes.push('3/5 Transparência total — Maiores quedas no período: '+(rel.piores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—')+'.');
  cortes.push('4/5 Multi-Ativo: Ações EUA '+(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'% · FIIs cota '+(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'% · ETFs All Weather '+(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%.');
  cortes.push('5/5 Tático: Swing Trade ('+rel.metSwing.total+' sinais · '+rel.metSwing.abertas+' ab.) e Opções de risco definido ('+rel.opsAtv.length+' travas ativas). Ambiente simulado e educativo. #Quant #B3');
 }
 return cortes.map(t=>t.length>280?t.slice(0,277)+'…':t).join('\n\n');
}

function desenharSlideCanvas({kicker,dataStr,titulo,kpis,paragrafos,slideInfo,filename}){
 if(typeof document==='undefined')return false;
 const pub=getPubConfig(),isStories=pub.formato==='stories';
 const W=1080,H=isStories?1920:1350;
 const cv=document.createElement('canvas');
 cv.width=W;cv.height=H;
 const ctx=cv.getContext('2d');
 if(!ctx)return false;

 const grad=ctx.createLinearGradient(0,0,0,H);
 grad.addColorStop(0,'#070b14');grad.addColorStop(0.55,'#0e172a');grad.addColorStop(1,'#060911');
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#d4af6a';ctx.fillRect(0,0,W,10);
 ctx.strokeStyle='rgba(212,175,106,0.32)';ctx.lineWidth=2;
 ctx.strokeRect(36,36,W-72,H-72);

 const topPad=isStories?180:102;
 const kickerFinal=String(kicker||pub.marca).replace(/^DIÁRIO DE TRADER/i,pub.marca.toUpperCase());
 ctx.fillStyle='#d4af6a';
 ctx.font='700 22px Inter, system-ui, sans-serif';
 ctx.fillText(kickerFinal,72,topPad);

 ctx.fillStyle='#94a3b8';
 ctx.font='600 20px Inter, system-ui, sans-serif';
 const dtLbl=String(dataStr||'');
 ctx.fillText(dtLbl,W-72-ctx.measureText(dtLbl).width,topPad);

 const wrap=(txt,x,y,maxW,lh,maxLines)=>{
  const words=String(txt||'').split(/\s+/);
  let line='',cy=y,nLines=0;
  for(const w of words){
   const test=line?line+' '+w:w;
   if(ctx.measureText(test).width>maxW&&line){
    ctx.fillText(line,x,cy);cy+=lh;nLines++;line=w;
    if(maxLines&&nLines>=maxLines)return cy;
   }else{line=test;}
  }
  if(line&&(!maxLines||nLines<maxLines)){ctx.fillText(line,x,cy);cy+=lh;}
  return cy;
 };

 ctx.fillStyle='#f8fafc';
 ctx.font='800 '+(isStories?46:40)+'px Inter, system-ui, sans-serif';
 let y=wrap(titulo,72,topPad+64,W-144,isStories?58:50,2)+(isStories?28:16);

 if(Array.isArray(kpis)&&kpis.length){
  const list=kpis.slice(0,4);
  const kw=(W-144-(list.length-1)*12)/list.length;
  list.forEach(([lbl,val],i)=>{
   const x=72+i*(kw+12);
   ctx.fillStyle='rgba(255,255,255,0.05)';ctx.fillRect(x,y,kw,118);
   ctx.strokeStyle='rgba(255,255,255,0.12)';ctx.lineWidth=1.5;ctx.strokeRect(x,y,kw,118);
   ctx.fillStyle='#94a3b8';ctx.font='600 18px Inter, system-ui, sans-serif';ctx.fillText(String(lbl),x+16,y+40);
   ctx.fillStyle='#f8fafc';ctx.font='800 26px Inter, system-ui, sans-serif';ctx.fillText(String(val),x+16,y+88);
  });
  y+=isStories?178:158;
 }

 const bodyFont=isStories?26:23,headFont=isStories?28:25,lh=isStories?42:35;
 for(const p of (paragrafos||[])){
  if(y>H-(isStories?190:140))break;
  const s=String(p||'').trim();if(!s)continue;
  const isHead=/^\d\)|^REGIME|^Vai rolar|^Bolsas da Ásia|^Destaques|^Mesa Quant|^Slide /i.test(s);
  ctx.fillStyle=isHead?'#f5d07a':'#cbd5e1';
  ctx.font=(isHead?'700 '+headFont:'500 '+bodyFont)+'px Inter, system-ui, sans-serif';
  y=wrap(s,72,y,W-144,lh,isStories?6:4)+(isHead?10:14);
 }

 const footY=H-(isStories?130:98);
 ctx.strokeStyle='rgba(255,255,255,0.12)';ctx.beginPath();ctx.moveTo(72,footY);ctx.lineTo(W-72,footY);ctx.stroke();
 ctx.fillStyle='#94a3b8';ctx.font='600 18px Inter, system-ui, sans-serif';
 ctx.fillText(assinaturaPub()+' · Simulado e educativo (não é recomendação).',72,footY+38);
 if(slideInfo){
  ctx.fillStyle='#d4af6a';ctx.font='700 20px Inter, system-ui, sans-serif';
  ctx.fillText(slideInfo,W-72-ctx.measureText(slideInfo).width,footY+38);
 }

 const dataUrl=cv.toDataURL('image/png');
 const fn=filename||('diario-trader-'+new Date().toISOString().slice(0,10)+'.png');
 const outName=isStories?fn.replace(/\.png$/,'-stories.png'):fn;
 if(slideInfo){
  const a=document.createElement('a');a.href=dataUrl;a.download=outName;a.click();
  return true;
 }
 mostrarPreviewPngModal(dataUrl,outName);
 return true;
}

function mostrarPreviewPngModal(dataUrl,filename){
 if(typeof document==='undefined')return;
 document.getElementById('rtq-png-modal')?.remove();
 const ov=document.createElement('div');
 ov.id='rtq-png-modal';
 ov.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(4,7,14,.96);display:flex;flex-direction:column;align-items:center;padding:max(14px,env(safe-area-inset-top)) 14px max(20px,env(safe-area-inset-bottom));overflow:auto;-webkit-overflow-scrolling:touch;gap:12px';
 ov.innerHTML='<div style="width:100%;max-width:480px;display:flex;gap:10px;align-items:center">'+
  '<button type="button" data-rtq-png-close="1" style="min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:#161b26;color:#f8fafc;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">← Voltar</button>'+
  '<button type="button" data-rtq-png-share="1" style="flex:1;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(212,175,105,.55);background:linear-gradient(180deg,#262d3d,#151923);color:#fde68a;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">Compartilhar / salvar</button></div>'+
  '<img src="'+dataUrl+'" alt="Card PNG" style="width:100%;max-width:480px;height:auto;border-radius:14px;border:1px solid rgba(255,255,255,.14);box-shadow:0 18px 48px rgba(0,0,0,.6)">'+
  '<p style="margin:0;max-width:480px;text-align:center;font:500 12.5px/1.4 Inter,system-ui,sans-serif;color:#94a3b8">No iPhone: toque em Compartilhar / salvar → Salvar imagem, ou segure o dedo sobre o card.</p>';
 ov.addEventListener('click',async ev=>{
  if(ev.target.closest('[data-rtq-png-close]')||ev.target===ov){ov.remove();return;}
  if(ev.target.closest('[data-rtq-png-share]')){
   try{
    const res=await fetch(dataUrl);
    const blob=await res.blob();
    const file=new File([blob],filename,{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
     await navigator.share({files:[file],title:'Diário de Trader'});
     return;
    }
   }catch(err){if(err&&err.name==='AbortError')return;}
   const a=document.createElement('a');a.href=dataUrl;a.download=filename;a.click();
  }
 });
 document.body.appendChild(ov);
}

function gerarCardPublicacaoPng(tipo='bomdia'){
 const dtIso=new Date().toISOString().slice(0,10);
 if(tipo==='bomdia'){
  const bd=gerarBomDiaMercado(__bdCache);
  return desenharSlideCanvas({
   kicker:'DIÁRIO DE TRADER · BOM DIA MERCADO',dataStr:bd.dataStr,titulo:bd.tomAsia,
   kpis:bd.kpis.slice(0,4),
   paragrafos:bd.textoWhatsapp.replace(/[*_]/g,'').split('\n').filter(l=>l.trim()),
   filename:'bom-dia-mercado-'+dtIso+'.png'
  });
 }
 if(tipo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  return desenharSlideCanvas({
   kicker:'DIÁRIO DE TRADER · FECHAMENTO DO PREGÃO',dataStr:fc.dataStr,titulo:fc.tom,
   kpis:fc.kpis,
   paragrafos:fc.textoWhatsapp.replace(/[*_]/g,'').split('\n').filter(l=>l.trim()),
   filename:'fechamento-pregao-'+dtIso+'.png'
  });
 }
 const rel=gerarRelatorioPeriodo(tipo);
 return desenharSlideCanvas({
  kicker:'DIÁRIO DE TRADER · MESA QUANTITATIVA',dataStr:rel.dataStr,
  titulo:tipo==='mensal'?'Boletim Mensal · 6 Carteiras Quant':'Boletim Semanal · 6 Carteiras Quant',
  kpis:[['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs B3',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs Macro',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%']],
  paragrafos:rel.texto.split('\n').filter(l=>l.trim()&&!/^={5,}/.test(l.trim())),
  filename:'mesa-quant-'+tipo+'-'+dtIso+'.png'
 });
}

function gerarCarrosselPng(modo='semanal'){
 const rel=gerarRelatorioPeriodo(modo==='mensal'?'mensal':'semanal');
 const dtIso=new Date().toISOString().slice(0,10);
 const pref='carrossel-'+modo+'-'+dtIso;
 const slides=[
  {
   kicker:'MESA QUANTITATIVA · CAPA',titulo:(modo==='mensal'?'Boletim Mensal':'Boletim Semanal')+' · 6 Carteiras Auditáveis',
   kpis:[['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Alpha IBOV',(rel.bench.alphaIbov>=0?'+':'')+fmt(rel.bench.alphaIbov,2)+'pp'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['Regime',rel.regime?.rotulo||'Neutro']],
   paragrafos:['Seleção 100% determinística por código: Saúde Financeira 0–5, Piotroski F-Score, Magic Formula e All Weather.','Deslize para ver as maiores altas, as quedas (transparência total) e o radar tático de Swing Trade e Opções.']
  },
  {
   kicker:'CARTEIRA BR · DESTAQUES DE ALTA',titulo:'Top 3 Maiores Altas do Período',
   kpis:rel.melhores.map(x=>[x.ticker,(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%']),
   paragrafos:rel.melhores.length?rel.melhores.map((x,i)=>(i+1)+') '+x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,2)+'%) — '+(x.explicacao||x.motivo)):['Carteira recém-montada aguardando próximos pregões.']
  },
  {
   kicker:'TRANSPARÊNCIA · GESTÃO DE RISCO',titulo:'Maiores Quedas e Drawdown Controlado',
   kpis:[['Max Drawdown',fmt(rel.bench.maxDdPct,2)+'%'],['IBOV',(rel.bench.ibovPct>=0?'+':'')+fmt(rel.bench.ibovPct,2)+'%'],['CDI','+'+fmt(rel.bench.cdiPct,2)+'%']],
   paragrafos:rel.piores.length?rel.piores.map((x,i)=>(i+1)+') '+x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,2)+'%) — Monitorada pela regra de histerese mensal (sai apenas se perder Top 25 ou Saúde < 2,5).'):['Sem quedas registradas até o momento.']
  },
  {
   kicker:'RADAR TÁTICO · SWING TRADE & OPÇÕES',titulo:'Forward Test e Travas de Risco Definido',
   kpis:[['Sinais Swing',rel.metSwing.total],['Abertas',rel.metSwing.abertas],['Travas Opções',rel.opsAtv.length],['Profit',rel.opsProfit+' reais']],
   paragrafos:['Swing Trade: acerto '+(rel.metSwing.winRate!=null?fmt(rel.metSwing.winRate,1)+'%':'em formação')+' · Expectativa '+(rel.metSwing.expectancyR!=null?fmt(rel.metSwing.expectancyR,2)+'R':'N/D')+' (regra stop-first conservadora).','Opções: 100% travas verticais de risco definido (Call/Put) — zero venda descoberta.']
  },
  {
   kicker:'MULTI-ATIVO · RESUMO EXECUTIVO',titulo:'Todas as 6 Carteiras em Um Só Painel',
   kpis:[['BR (12)',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['EUA (10)',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs (8)',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%']],
   paragrafos:['1) Ações BR: Top 12 pesos iguais · 1 código por empresa.','2) Ações EUA: Top 10 em dólar (S&P / Nasdaq).','3) FIIs B3: Top 8 Tijolo + Papel com renda mensal isenta.','4) ETFs All Weather: alocação macro ajustada ao regime de mercado.']
  }
 ];
 slides.forEach((sl,idx)=>{
  setTimeout(()=>{
   desenharSlideCanvas({...sl,dataStr:rel.dataStr,slideInfo:(idx+1)+' / '+slides.length,filename:pref+'-slide-'+(idx+1)+'.png'});
  },idx*180);
 });
 return slides.length;
}

function listarOportunidadesPorEstrategia(stratId){
 return lsGet(K.TEC,[]).filter(t=>t.status==='ativa'&&t.estrategia===stratId).map(t=>({
  ticker:t.ticker,market:t.market,tf:t.tf,score:t.originais?.nota,rr:t.originais?.rr
 }));
}

function repintarEstudioUi(){
 const host=typeof document!=='undefined'?document.getElementById('jr-estudio-host'):null;
 if(host&&!host.hidden&&host.dataset.jrModo){
  host.innerHTML=renderEstudioJornal(host.dataset.jrModo);
  return;
 }
 if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
}

if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{
  const pubInp=e.target?.closest?.('[data-rtq-pub-inp]');
  if(pubInp){
   const cfg=getPubConfig();
   cfg[pubInp.dataset.rtqPubInp]=String(pubInp.value||'').trim();
   lsSet(K.PUB,cfg);
   repintarEstudioUi();
   return;
  }
  const inp=e.target?.closest?.('[data-rtq-aporte-inp]');
  if(!inp)return;
  const k=inp.dataset.rtqAporteInp,v=Math.max(0,Number(inp.value)||0);
  const ap=getAportes();ap[k]=v;lsSet(K.APORTE,ap);
  if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
 });
 document.addEventListener('click',e=>{
  const el=e.target?.closest?.('[data-rtq-sub],[data-rtq-aurea],[data-rtq-rebal],[data-rtq-relp],[data-rtq-copiar-rel],[data-rtq-thread-rel],[data-rtq-pdf-rel],[data-rtq-png-rel],[data-rtq-carrossel-rel],[data-rtq-bd-refresh],[data-rtq-profit-opc],[data-rtq-aporte-preset],[data-rtq-pub-fmt]');
  if(!el)return;
  e.preventDefault();
  if(el.dataset.rtqPubFmt){
   const cfg=getPubConfig();
   cfg.formato=el.dataset.rtqPubFmt==='stories'?'stories':'feed';
   lsSet(K.PUB,cfg);
   repintarEstudioUi();
   return;
  }
  if(el.dataset.rtqBdRefresh){
   el.textContent='Atualizando...';
   carregarDadosBomDia(true).finally(()=>{repintarEstudioUi()});
   return;
  }
  if(el.dataset.rtqPngRel){
   gerarCardPublicacaoPng(el.dataset.rtqPngRel);
   return;
  }
  if(el.dataset.rtqCarrosselRel){
   gerarCarrosselPng(el.dataset.rtqCarrosselRel);
   el.textContent='Baixando 5 PNGs...';
   setTimeout(()=>{el.textContent='Carrossel (5 PNGs)'},2200);
   return;
  }
  if(el.dataset.rtqThreadRel){
   const txt=formatarThreadX(el.dataset.rtqThreadRel);
   try{navigator.clipboard.writeText(txt);el.textContent='Thread copiada';setTimeout(()=>{el.textContent='Copiar Thread X'},1800)}catch{prompt('Copie a Thread:',txt)}
   return;
  }
  if(el.dataset.rtqAportePreset){
   const k=el.dataset.rtqAportePreset,v=Math.max(0,Number(el.dataset.rtqVal)||0);
   const ap=getAportes();ap[k]=v;lsSet(K.APORTE,ap);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqSub){
   lsSet(K.SUB,el.dataset.rtqSub);
   if(el.dataset.rtqSub==='opcoes'&&typeof root.opgCarrega==='function'&&(!root.OPG?.rows||!root.OPG.rows.length)){
    Promise.resolve(root.opgCarrega(false)).finally(()=>{
     if(__ultRows&&__ultRows.length)syncRadarOpcoes(__ultRows,{market:'BR'});
     if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
    });
   }
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqProfitOpc){
   const run=()=>{
    if(__ultRows&&__ultRows.length)syncRadarOpcoes(__ultRows,{market:'BR'});
    salvarNuvemMesa(true);
    if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   };
   if(typeof root.opgCarrega==='function'){
    el.textContent='Sincronizando Profit...';
    Promise.resolve(root.opgCarrega(true)).finally(run);
   }else{run();}
   return;
  }
  if(el.dataset.rtqRelp){
   lsSet(K.REL,el.dataset.rtqRelp);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqCopiarRel){
   const modo=el.dataset.rtqCopiarRel;
   const txt=modo==='bomdia'?gerarBomDiaMercado(__bdCache).textoWhatsapp
    :modo==='fechamento'?gerarFechamentoPregao(__ultRows,__bdCache).textoWhatsapp
    :gerarRelatorioPeriodo(modo).texto;
   try{navigator.clipboard.writeText(txt);el.textContent='Copiado p/ WhatsApp';setTimeout(()=>{el.textContent='Copiar p/ WhatsApp'},1800)}catch{prompt('Copie o texto:',txt)}
   return;
  }
  if(el.dataset.rtqPdfRel){
   exportarRelatorioPdf(el.dataset.rtqPdfRel);
   return;
  }
  if(el.dataset.rtqRebal){
   const somenteUS=lsGet(K.SUB,'geral')==='us';
   if(typeof root.DiarioAnalisesPlus?.carregarUS==='function'){
    el.disabled=true;Promise.resolve(root.DiarioAnalisesPlus.carregarUS(true)).finally(()=>{el.disabled=false});
    if(somenteUS)return;
   }
   const done=()=>{
    if(__ultRows&&__ultRows.length){
     syncMesaQuant(__ultRows,{market:'BR',forcar:true});
     if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
    }else if(typeof root.DiarioAnalisesPlus?.garantirDados==='function'){
     root.DiarioAnalisesPlus.garantirDados().then(()=>{if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses')});
    }
   };
   if(typeof root.opgCarrega==='function'&&(!root.OPG?.rows||!root.OPG.rows.length)){
    Promise.resolve(root.opgCarrega(false)).finally(done);
   }else{done();}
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
 VERSION:'v1156',syncFromTechnicalScan,monitorWithQuote,syncFromFundamentalRows,
 classificarDuplaConfluencia,calcularMetricasForward,resumoPorEstrategia,
 rankingEstrategias,carteirasVirtuais,renderCentralTeses,renderEstudioJornal,listarOportunidadesPorEstrategia,
 avaliarQuantAcao,rebalancearCarteiraMensal,syncSwingOportunidades,syncRadarOpcoes,gerarRelatorioPeriodo,syncMesaQuant,
 rebalancearCarteiraFiis,rebalancearCarteiraEtfs,rebalancearCarteiraUS,
 raizCodigo,dedupPorRaiz,detectarRegimeMercado,montarTravaProfit,renderBenchmarkSvg,exportarRelatorioPdf,
 simularAporte,carteiraRealMap,carregarDadosBomDia,extrairIndicesMacro,gerarBomDiaMercado,gerarFechamentoPregao,formatarThreadX,gerarCardPublicacaoPng,gerarCarrosselPng,
 getPubConfig,assinaturaPub
});
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.DiarioResearchTeses=api;root.DiarioResearchForward=api;}
})(typeof window!=='undefined'?window:globalThis);
,sim,false)+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-us"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-us">AÇÕES EUA</span> '+seloCarteiraReal(p.ticker,realMap,'US$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.empresa)+' · '+E(p.setor)+'</small></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada</span><b>US$ '+fmt(p.precoEntrada)+'</b></div><div><span>Atual</span><b>US$ '+fmt(p.precoAtual)+'</b></div><div><span>Valor Justo</span><b>'+(p.justo?'US$ '+fmt(p.justo):'—')+'</b></div><div><span>Saúde · F-Score</span><b>'+fmt(p.saude5,2)+'/5 · '+p.fscore+'/9</b></div><div><span>Magic · Score</span><b>'+fmt(p.magicScore,0)+' · '+fmt(p.scoreMensal,1)+'</b></div><div><span>Aporte</span><b>'+(ap?ap.qtd+' sh · US$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(p.explicacao||p.motivo)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Carregando universo de Ações Americanas (US)… Clique em "Atualizar / Rebalancear" caso demore.</p>');
 }else if(sub==='fiis'){
  const pos=fiis?.posicoes||[];
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const sim=simularAporte(pos,aportes.fiis,'igual');
  body='<section class="rtq-desk-banner rtq-desk-fiis"><div><span class="rtq-desk-tag rtq-tag-fiis">CARTEIRA FIIs</span><strong>Fundos Imobiliários Quant (Top 8 · Renda Mensal Isenta)</strong></div><p>Equilíbrio automático entre Tijolo e Papel (máx. 2 por segmento), P/VP entre 0,62× e 1,12×, DY saudável (7%–17%) e spread positivo sobre NTN-B.</p></section>'+
   '<div class="rtq-kpis">'+
   [['FIIs selecionados',pos.length+' (Tijolo + Papel)'],['DY médio 12m',fmt(fiis?.dyMedio||0,2)+'% a.a.'],['Renda mensal est.','~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês'],['P/VP médio',fmt(fiis?.pvpMedio||0,2)+'x'],['Var. cota',(retTot>=0?'+':'')+fmt(retTot,2)+'%']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderBarraAporte('fiis',aportes.fiis,'R$',sim,true)+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-fiis"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-fiis">FII · '+E(p.tipo)+'</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.segmento)+'</small></div><span class="rtq-pill ativa">DY '+fmt(p.dy,1)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Cota ent. / atual</span><b>R$ '+fmt(p.precoEntrada)+' / '+fmt(p.precoAtual)+'</b></div><div><span>P/VP</span><b>'+fmt(p.pvp,2)+'x</b></div><div><span>Renda/mês est.</span><b>'+(ap&&ap.rendaMensal>0?'R$ '+fmt(ap.rendaMensal,2):'~'+fmt(p.dyMensal,2)+'%')+'</b></div><div><span>Spread NTN-B</span><b>'+(p.spread!=null?(p.spread>=0?'+':'')+fmt(p.spread,2)+'pp':'—')+'</b></div><div><span>Vacância</span><b>'+(p.vacancia!=null?fmt(p.vacancia,1)+'%':'—')+'</b></div><div><span>Aporte</span><b>'+(ap?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhido:</b> '+E(p.explicacao)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-ap-fiiabrir="'+E(p.ticker)+'">Ficha FII</button><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Carregando base de Fundos Imobiliários da B3… Clique em "Atualizar / Rebalancear" se precisar.</p>');
 }else if(sub==='etfs'){
  const pos=etfs?.posicoes||[];
  const sim=simularAporte(pos,aportes.etfs,'peso');
  body='<section class="rtq-desk-banner rtq-desk-etfs"><div><span class="rtq-desk-tag rtq-tag-etfs">CARTEIRA ETFs · ALL WEATHER</span><strong>Alocação Macro por Regime ('+E(etfs?.regimeRotulo||'Neutro / Seletivo')+')</strong></div><p>Combina EUA/Global (dólar), Brasil, Renda Fixa IPCA+ e Ouro com pesos ajustados automaticamente ao regime de mercado (Dalio / Markowitz).</p></section>'+
   '<div class="rtq-kpis">'+
   [['ETFs na carteira',pos.length+' (100% alocado)'],['Regime ativo',etfs?.regimeRotulo||'Neutro'],['Retorno ponderado',(etfs?.retornoPct>=0?'+':'')+fmt(etfs?.retornoPct||0,2)+'%'],['Rebalanceamento','Dinâmico por regime']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderBarraAporte('etfs',aportes.etfs,'R$',sim,false)+
   (pos.length?'<div class="rtq-grid">'+pos.map(p=>{
    const ap=sim.porTicker.get(p.ticker);
    return '<article class="rtq-card rtq-card-etfs"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-etfs">ETF · '+p.pesoPct+'%</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>'+E(p.ticker)+'</b> <small>'+E(p.nome)+' · '+E(p.cat)+'</small></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Peso alvo</span><b>'+p.pesoPct+'%</b></div><div><span>Cotação</span><b>'+(p.precoAtual?'R$ '+fmt(p.precoAtual):'—')+'</b></div><div><span>Aporte sugerido</span><b>'+(ap?(ap.qtd?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'Alvo R$ '+fmt(ap.alvo,0)):'—')+'</b></div><div><span>Taxa · Quadrante</span><b>'+E(p.tx)+' · '+E(p.quad)+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhido:</b> '+E(p.explicacao)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-ap-etf-conselho="'+E(p.ticker)+'">Dalio &amp; Markowitz</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Clique em "Atualizar / Rebalancear" para montar a carteira All Weather de ETFs.</p>');
 }else if(sub==='opcoes'){
  const atv=ops.filter(o=>o.status==='ativa'),enc=ops.filter(o=>o.status==='encerrada');
  const retM=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,1):0;
  const nProf=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
  body='<section class="rtq-desk-banner rtq-desk-opcoes"><div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · RISCO DEFINIDO</span><strong>Radar &amp; Carteira de Travas Verticais (Grade do seu Profit)</strong></div><p>Puxa strikes, códigos e prêmios reais (Bid/Ask) da ponte do Profit quando conectada; 100% travas de risco definido e zero venda descoberta.</p><div class="rtq-hacts" style="margin-top:8px"><button type="button" class="btn s" data-rtq-profit-opc="1">Puxar Grade do Profit</button><button type="button" class="btn s" data-an-sub="opcoes">Abrir Grade ao Vivo</button></div></section>'+
   '<div class="rtq-kpis">'+
   [['Estruturas ativas',atv.length],['Com grade Profit',nProf+' / '+ops.length],['Retorno médio',(retM>=0?'+':'')+fmt(retM,1)+'%'],['Regra de risco','100% risco definido']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   (ops.length?'<div class="rtq-grid">'+ops.slice(0,24).map(o=>{
    const isProf=String(o.fonte||'').startsWith('Profit');
    return '<article class="rtq-card rtq-card-opcoes"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · '+(isProf?'PROFIT':'ESTIMATIVA')+'</span> '+seloCarteiraReal(o.ticker,realMap,'R$')+' <b>'+E(o.ticker)+'</b> <small>'+E(o.estrutura)+' · Venc. '+E(o.vencimento.split('-').reverse().join('/'))+'</small></div><span class="rtq-pill '+(o.retornoPct>=0?'ativa':'stopada')+'">'+(o.retornoPct>=0?'+':'')+fmt(o.retornoPct,1)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Spot ent. / atual</span><b>R$ '+fmt(o.spotEntrada)+' / '+fmt(o.spotAtual)+'</b></div><div><span>Strikes (C / V)</span><b>'+fmt(o.strikeCompra)+' / '+fmt(o.strikeVenda)+'</b></div><div><span>Risco máx. (Débito)</span><b>R$ '+fmt(o.riscoMax)+'</b></div><div><span>Ganho máx.</span><b>R$ '+fmt(o.ganhoMax)+'</b></div><div><span>Breakeven</span><b>R$ '+fmt(o.breakeven)+'</b></div><div><span>Payoff'+(o.ivCompra?' · IV':'')+'</span><b>'+fmt(o.payoff,2)+'×'+(o.ivCompra?' · '+fmt(o.ivCompra,0)+'%':'')+'</b></div></div>'+
     (o.codCompra&&o.codVenda?'<p class="rtq-meta">Contratos Profit: <b>'+E(o.codCompra)+'</b> (Compra) / <b>'+E(o.codVenda)+'</b> (Venda) · '+E(o.fonte)+'</p>':'<p class="rtq-meta">'+E(o.tese)+' · '+E(o.fonte||'Estimativa')+'</p>')+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(o.explicacao||o.tese)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(o.ticker)+'" data-rtq-tipo="opcoes">Avaliar c/ Áurea</button></div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Nenhuma estrutura de opções simulada ainda. Clique em "Puxar Grade do Profit" ou "Atualizar / Rebalancear".</p>')+
   renderHistoricoTrocas(enc.map(o=>({ticker:o.ticker,precoEntrada:o.debito,precoSaida:o.spotAtual,retornoPct:o.retornoPct,motivoSaida:'Vencimento '+o.vencimento})),'Histórico de opções encerradas','R$');
 }else if(sub==='tec'){
  const encSw=fwds.filter(f=>f.status==='encerrada');
  body='<section class="rtq-desk-banner rtq-desk-swing"><div><span class="rtq-desk-tag rtq-tag-swing">SWING TRADE</span><strong>Entradas Táticas (5 a 25 dias · Stop-First no Forward Test)</strong></div><p>Separa ações em tendência acima da MM200 com momentum positivo, RSI saudável e Risco/Retorno ≥ 1,8× — 1 código por empresa.</p></section>'+
   (tecs.length?'<div class="rtq-grid">'+tecs.slice(0,40).map(t=>{
    const o=t.originais||{},cur=CURR[t.market]||'R$';
    const why=t.explicacao||('Setup '+t.estrategia+' confirmado com confluências: '+((t.confluencias||[]).join(', ')||'estrutura de tendência')+' e R/R '+fmt(o.rr)+'×.');
    return '<article class="rtq-card rtq-card-swing"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-swing">SWING TRADE</span> '+seloCarteiraReal(t.ticker,realMap,cur)+' <b>'+E(t.ticker)+'</b> <small>'+E(t.market)+' · '+E(t.tf)+' · '+E(t.estrategia)+'</small></div><span class="rtq-pill '+E(t.status)+'">'+E(t.status.replace('_',' '))+'</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada sim.</span><b>'+cur+' '+fmt(o.entrada)+'</b></div><div><span>Atual</span><b>'+cur+' '+fmt(t.cotacaoAtual)+'</b></div><div><span>Stop orig.</span><b>'+cur+' '+fmt(o.stop)+'</b></div><div><span>Alvo orig.</span><b>'+cur+' '+fmt(o.alvos?.[1]||o.alvos?.[0])+'</b></div><div><span>R/R · Nota</span><b>'+fmt(o.rr)+' · '+fmt(o.nota,1)+'</b></div><div><span>Resultado</span><b>'+(t.resultadoR!=null?(t.resultadoR>=0?'+':'')+fmt(t.resultadoR)+'R':'Em aberto')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(why)+'</div>'+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(t.ticker)+'">Terminal</button><button type="button" class="btn s" data-eb-open="'+E(t.estrategia)+'">Estratégia</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="tecnica">Parecer Áurea</button></div></article>';
   }).join('')+'</div>':'<p class="rtq-empty">Nenhuma entrada de Swing Trade registrada ainda. Clique em "Atualizar / Rebalancear" ou rode o Scanner Técnico.</p>')+
   renderHistoricoTrocas(encSw,'Histórico de operações Swing Trade encerradas','R$');
 }else if(sub==='fund'){
  body=funds.length?'<div class="rtq-grid">'+funds.slice(0,40).map(t=>'<article class="rtq-card"><div class="rtq-card-top"><div>'+seloCarteiraReal(t.ticker,realMap,'R$')+' <b>'+E(t.ticker)+'</b> <small>'+E(t.empresa)+' · '+E(t.setor)+'</small></div><span class="rtq-pill ativa">Margem '+fmt(t.margemSeguranca,1)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Preço inicial</span><b>R$ '+fmt(t.precoInicial)+'</b></div><div><span>Atual</span><b>R$ '+fmt(t.cotacaoAtual)+'</b></div><div><span>Valor justo</span><b>R$ '+fmt(t.valorJusto)+'</b></div><div><span>ROE / P/L</span><b>'+fmt(t.fundamentos?.roe,1)+'% / '+fmt(t.fundamentos?.pl,1)+'</b></div></div>'+
   '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(t.premissas)+'</div><p class="rtq-meta">Riscos: '+E((t.riscos||[]).join(' · '))+'</p>'+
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
  const modoRel=relP==='mensal'?'mensal':'semanal';
  const pubCfg=getPubConfig(),dimLbl=pubCfg.formato==='stories'?'1080×1920':'1080×1350';
  const navRel='<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-sub="geral">← Ver as 6 Carteiras</button>'+
   '<button type="button" class="btn s'+(modoRel==='semanal'?' on':'')+'" data-rtq-relp="semanal">Boletim Semanal (7d)</button>'+
   '<button type="button" class="btn s'+(modoRel==='mensal'?' on':'')+'" data-rtq-relp="mensal">Boletim Mensal (30d)</button></div>'+
   renderBarraEstudio(pubCfg);
  const rel=gerarRelatorioPeriodo(modoRel);
  body='<section class="rtq-desk-banner rtq-desk-us"><div><span class="rtq-desk-tag rtq-tag-us">ESTÚDIO · MESA QUANT</span><strong>Boletim '+(modoRel==='mensal'?'Mensal (30d)':'Semanal (7d)')+' Consolidado (6 Carteiras)</strong></div><p>Texto estruturado com altas e quedas (transparência total), pronto para WhatsApp, Thread X, Card PNG, Carrossel (5 slides) ou PDF.</p></section>'+
   navRel+
   '<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="'+E(modoRel)+'">Copiar p/ WhatsApp</button>'+
   '<button type="button" class="btn s" data-rtq-thread-rel="'+E(modoRel)+'">Copiar Thread X</button>'+
   '<button type="button" class="btn s" data-rtq-png-rel="'+E(modoRel)+'">Card PNG ('+dimLbl+')</button>'+
   '<button type="button" class="btn s" data-rtq-carrossel-rel="'+E(modoRel)+'">Carrossel (5 PNGs)</button>'+
   '<button type="button" class="btn s" data-rtq-pdf-rel="'+E(modoRel)+'">Exportar PDF</button></div>'+
   '<div class="rtq-kpis">'+
   [['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs (cota)',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%'],['Swing Trade',rel.metSwing.total+' ('+rel.metSwing.abertas+' ab.)'],['Opções ('+rel.opsProfit+' Profit)',(rel.retOps>=0?'+':'')+fmt(rel.retOps,1)+'%']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<pre class="rtq-rel-pre">'+E(rel.texto)+'</pre>';
 }
 return head+'<div class="rtq-body">'+body+'</div></div>';
}

/* ---------- v1156: RENDERIZADOR DO ESTÚDIO DENTRO DE MERCADO -> JORNAL DO PREGÃO ---------- */
function renderEstudioJornal(modo='bomdia'){
 const pubCfg=getPubConfig(),dimLbl=pubCfg.formato==='stories'?'1080×1920':'1080×1350';
 if(modo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  return '<section class="rtq-desk-banner rtq-desk-swing"><div><span class="rtq-desk-tag rtq-tag-swing">FECHAMENTO DO PREGÃO · 18H30</span><strong>Resumo do dia na B3, maiores altas/baixas e gatilhos da Mesa</strong></div><p>Consolida fechamento de IBOV, Dólar, destaques do pregão e status de Swing Trade + Opções.</p></section>'+
   renderBarraEstudio(pubCfg)+
   '<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-bd-refresh="1">Atualizar agora</button>'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="fechamento">Copiar p/ WhatsApp</button>'+
   '<button type="button" class="btn s" data-rtq-thread-rel="fechamento">Copiar Thread X</button>'+
   '<button type="button" class="btn s" data-rtq-png-rel="fechamento">Card PNG ('+dimLbl+')</button></div>'+
   '<div class="rtq-kpis">'+fc.kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<pre class="rtq-rel-pre">'+E(fc.textoWhatsapp)+'</pre>';
 }
 const bd=gerarBomDiaMercado(__bdCache);
 return '<section class="rtq-desk-banner rtq-desk-mensal"><div><span class="rtq-desk-tag rtq-tag-mensal">BOM DIA MERCADO · ABERTURA</span><strong>Notas estilo Broadcast prontas p/ WhatsApp, X e Instagram</strong></div><p>Dados ao vivo da borda Cloudflare e cotações do app (Ásia completa, Exterior, Dólar, Agenda e Manchetes).</p></section>'+
  renderBarraEstudio(pubCfg)+
  '<div class="rtq-hacts" style="margin-bottom:10px">'+
  '<button type="button" class="btn s" data-rtq-bd-refresh="1">Atualizar agora</button>'+
  '<button type="button" class="btn s" data-rtq-copiar-rel="bomdia">Copiar p/ WhatsApp</button>'+
  '<button type="button" class="btn s" data-rtq-thread-rel="bomdia">Copiar Thread X</button>'+
  '<button type="button" class="btn s" data-rtq-png-rel="bomdia">Card PNG ('+dimLbl+')</button></div>'+
  '<div class="rtq-kpis">'+bd.kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  '<pre class="rtq-rel-pre">'+E(bd.textoWhatsapp)+'</pre>';
}

/* ---------- v1153: CONFIGURAÇÃO DA MARCA/@ E FORMATO (FEED 4:5 vs STORIES 9:16) ---------- */
function getPubConfig(){
 const raw=lsGet(K.PUB,{})||{};
 const marca=String(raw.marca||'Diário de Trader').trim().slice(0,48)||'Diário de Trader';
 const arroba=String(raw.arroba||'').trim().slice(0,32);
 const formato=raw.formato==='stories'?'stories':'feed';
 return {marca,arroba,formato};
}
function assinaturaPub(){
 const c=getPubConfig();
 return c.marca+(c.arroba?' · '+(c.arroba.startsWith('@')?c.arroba:'@'+c.arroba):'');
}
function renderBarraEstudio(cfg){
 const c=cfg||getPubConfig();
 return '<div class="rtq-aporte-bar"><div class="rtq-aporte-ctrl">'+
  '<label>Marca: <input type="text" maxlength="40" value="'+E(c.marca)+'" data-rtq-pub-inp="marca" placeholder="Diário de Trader" style="width:140px"></label>'+
  '<label>Seu @: <input type="text" maxlength="28" value="'+E(c.arroba)+'" data-rtq-pub-inp="arroba" placeholder="@seuperfil" style="width:120px"></label></div>'+
  '<div class="rtq-aporte-chips">'+
  '<button type="button" class="'+(c.formato==='feed'?'on':'')+'" data-rtq-pub-fmt="feed">Feed 4:5 (1080×1350)</button>'+
  '<button type="button" class="'+(c.formato==='stories'?'on':'')+'" data-rtq-pub-fmt="stories">Stories 9:16 (1080×1920)</button></div></div>';
}

/* ---------- v1151: BOM DIA MERCADO & ESTÚDIO DE PUBLICAÇÃO (100% CLOUDFLARE + CANVAS 2D · ZERO SUPABASE) ---------- */
let __bdCache=null,__bdAt=0,__bdBusy=false;
async function carregarDadosBomDia(forcar=false){
 if(__bdBusy)return __bdCache;
 if(!forcar&&__bdCache&&Date.now()-__bdAt<15*60000)return __bdCache;
 if(typeof fetch!=='function')return __bdCache;
 __bdBusy=true;
 const out={macro:null,noticias:null,em:new Date().toISOString()};
 try{
  const [rM,rN]=await Promise.allSettled([
   fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/macro',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(9000)}).then(r=>r.ok?r.json():null),
   fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/noticias',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null)
  ]);
  if(rM.status==='fulfilled'&&rM.value)out.macro=rM.value;
  if(rN.status==='fulfilled'&&rN.value)out.noticias=rN.value;
  __bdCache=out;
  __bdAt=Date.now();
 }catch{}
 __bdBusy=false;
 return __bdCache;
}

function extrairIndicesMacro(macro){
 const itens=[];
 const pushArr=arr=>{if(Array.isArray(arr))arr.forEach(x=>{if(x&&(x.n||x.nome||x.s))itens.push(x)});};
 if(Array.isArray(macro?.grupos))macro.grupos.forEach(g=>pushArr(g?.itens));
 if(Array.isArray(macro?.mercados?.grupos))macro.mercados.grupos.forEach(g=>pushArr(g?.itens));
 if(Array.isArray(macro?.itens))pushArr(macro.itens);
 if(Array.isArray(macro?.indices))pushArr(macro.indices);
 // Fallback em memória: lê MDO.v, IMG.cotacoesPublicas e CQ.d do próprio app (evita N/D na abertura)
 try{
  const mdo=(typeof MDO!=='undefined'?MDO:root.MDO);
  if(Array.isArray(mdo?.v?.mercados?.grupos))mdo.v.mercados.grupos.forEach(g=>pushArr(g?.itens));
 }catch{}
 try{
  const img=(typeof IMG!=='undefined'?IMG:root.IMG);
  if(Array.isArray(img?.cotacoesPublicas))pushArr(img.cotacoesPublicas);
 }catch{}
 try{
  if(root.CQ?.d){
   Object.entries(root.CQ.d).forEach(([k,v])=>{if(v&&Number.isFinite(Number(v.var??v.d1)))itens.push({s:k,n:k,p:v.ult??v.px,v:v.var??v.d1});});
  }
 }catch{}
 const find=rx=>itens.find(x=>{
  const ok=rx.test(String(x.n||x.nome||'')+' '+String(x.s||x.c||''));
  if(!ok)return false;
  return N(x.v??x.var??x.d1??x.pct)!=null||N(x.p??x.ult??x.px??x.preco)!=null;
 });
 const pick=(rx,rotulo)=>{
  const it=find(rx);if(!it)return null;
  const v=N(it.v??it.var??it.d1??it.pct),p=N(it.p??it.ult??it.px??it.preco);
  return {nome:rotulo||it.n||it.s,p,v};
 };
 return {
  nikkei:pick(/nikkei|n225|ni225/i,'Nikkei (Japão)'),
  kospi:pick(/kospi|ks11/i,'Kospi (Seul)'),
  taiex:pick(/taiex|twii/i,'Taiex (Taiwan)'),
  xangai:pick(/xangai|shanghai|000001\.ss|shcomp/i,'Xangai'),
  shenzhen:pick(/shenzhen|399001/i,'Shenzhen'),
  hangseng:pick(/hang ?seng|hsi/i,'Hang Seng (HK)'),
  sp500:pick(/s&p ?500|s&p fut|gspc|spx|es=f/i,'S&P 500'),
  nasdaq:pick(/nasdaq|ixic|ndx|nq=f/i,'Nasdaq'),
  dax:pick(/\bdax\b|gdaxi/i,'DAX'),
  dolar:pick(/d[oó]lar|brl=x|usdbrl|usd\/brl/i,'Dólar'),
  brent:pick(/brent|bz=f|brn1/i,'Petróleo Brent'),
  minerio:pick(/min[eé]rio|fef2|tio=f|dalian|dce:i/i,'Minério de Ferro'),
  ouro:pick(/ouro|gold|gc=f/i,'Ouro'),
  vix:pick(/\bvix\b/i,'VIX')
 };
}

function filtrarManchetesPtBr(newsRaw){
 const arr=Array.isArray(newsRaw)?newsRaw:[];
 const ruído=/\b(52 semanas|52-week|target price|price target|reitera compra|downgrades?|upgrades?|oil prices|stocks?|shares?|fed's|trump's|sec filing|form 4|insider|dividendo extraordin[aá]rio da)\b/i;
 const macroRe=/\b(brasil|ibovespa|b3|d[oó]lar|juros|selic|copom|bc\b|banco central|focus|ipca|infla[cç][aã]o|pib|fiscal|fazenda|lula|haddad|trabuco|governo|petrobras|vale|petr[oó]leo|opep|min[eé]rio|china|fed\b|payroll|eua|wall street|europa|alemanha|bolsas?|c[aâ]mbio|tesouro)\b/i;
 const inglesRe=/\b(the |and |for |with |from |after |says |amid |as |set for |rises |falls |drops )\b/i;
 const scored=arr.map(n=>{
  const t=String(n?.t||n?.titulo||'').trim();
  if(!t||t.length<18)return null;
  let score=0;
  if(macroRe.test(t))score+=5;
  if(/[ãõçáéíóúâêô]/i.test(t))score+=3;
  if(inglesRe.test(t)&&!/[ãõçáéíóúâêô]/i.test(t))score-=8;
  if(ruído.test(t))score-=6;
  return {t,score};
 }).filter(x=>x&&x.score>=0).sort((a,b)=>b.score-a.score);
 const out=[];
 for(const s of scored){
  if(out.length>=3)break;
  if(!out.some(p=>p.slice(0,24).toLowerCase()===s.t.slice(0,24).toLowerCase()))out.push(s.t);
 }
 return out;
}

function gerarBomDiaMercado(dados){
 const d=new Date();
 const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=String(d.getFullYear()).slice(-2);
 const dataCurta=dd+'/'+mm+'/'+yy,dataStr=d.toLocaleDateString('pt-BR');
 const idx=extrairIndicesMacro(dados?.macro);
 const fmtVar=x=>x&&x.v!=null?(x.v>=0?'+':'')+fmt(x.v,2)+'%':'N/D';
 const asiaList=[idx.kospi,idx.taiex,idx.nikkei,idx.xangai,idx.shenzhen,idx.hangseng].filter(x=>x&&x.v!=null);
 const asiaMedia=asiaList.length?asiaList.reduce((s,x)=>s+x.v,0)/asiaList.length:null;
 const tomAsia=asiaMedia===null?'Bolsas da Ásia e Exterior no radar da abertura'
  :asiaMedia>=1.2?'Bolsas da Ásia fecham com fortes ganhos e apetite por risco'
  :asiaMedia>=0.2?'Bolsas da Ásia fecham em alta na esteira do exterior'
  :asiaMedia<=-1.2?'Bolsas da Ásia fecham em queda firme com aversão a risco'
  :asiaMedia<=-0.2?'Bolsas da Ásia recuam em sessão de cautela'
  :'Bolsas da Ásia fecham mistas à espera de catalisadores';

 let corpoAsia='Dados asiáticos em sincronização pela borda Cloudflare (clique em "Atualizar agora"). ';
 if(asiaList.length){
  const ord=[...asiaList].sort((a,b)=>Math.abs(b.v)-Math.abs(a.v));
  const dest=ord[0];
  const outros=asiaList.filter(x=>x!==dest);
  corpoAsia='As bolsas asiáticas '+((asiaMedia||0)>=0.2?'encerraram o pregão no positivo':(asiaMedia||0)<=-0.2?'fecharam no negativo':'tiveram sessão mista')+
   ', com destaque para '+dest.nome+', que '+(dest.v>=0?'avançou ':'recuou ')+fmt(Math.abs(dest.v),2)+'%'+
   (outros.length?'. Na região, '+outros.map(x=>x.nome+' '+(x.v>=0?'subiu ':'recuou ')+fmt(Math.abs(x.v),2)+'%').join('; '):'')+'. ';
 }
 const extList=[idx.sp500,idx.nasdaq,idx.dax].filter(x=>x&&x.v!=null);
 const corpoExt=extList.length
  ?'No Ocidente, os índices apontam '+extList.map(x=>x.nome+' ('+fmtVar(x)+')').join(', ')+'. '
  :'';
 const ativosTerm=[];
 if(idx.dolar&&idx.dolar.p!=null)ativosTerm.push('Dólar a R$ '+fmt(idx.dolar.p,2)+(idx.dolar.v!=null?' ('+fmtVar(idx.dolar)+')':''));
 if(idx.brent&&idx.brent.p!=null)ativosTerm.push('Brent a US$ '+fmt(idx.brent.p,2)+(idx.brent.v!=null?' ('+fmtVar(idx.brent)+')':''));
 if(idx.minerio&&idx.minerio.v!=null)ativosTerm.push('Minério '+fmtVar(idx.minerio));
 if(idx.ouro&&idx.ouro.p!=null)ativosTerm.push('Ouro em US$ '+fmt(idx.ouro.p,0)+(idx.ouro.v!=null?' ('+fmtVar(idx.ouro)+')':''));
 if(idx.vix&&idx.vix.p!=null)ativosTerm.push('VIX em '+fmt(idx.vix.p,1));
 const corpoTerm=ativosTerm.length?'Termômetro: '+ativosTerm.join(' · ')+'.':'';

 // Agenda real (Cloudflare + AG.v do app em memória)
 const hojeIso=d.toISOString().slice(0,10);
 let agendaRaw=Array.isArray(dados?.macro?.agenda)?dados.macro.agenda:[];
 try{
  const ag=(typeof AG!=='undefined'?AG:root.AG);
  if(!agendaRaw.length&&Array.isArray(ag?.v?.eventos))agendaRaw=ag.v.eventos;
 }catch{}
 const agendaHoje=agendaRaw.filter(a=>!a.em||String(a.em).slice(0,10)===hojeIso).slice(0,4);
 const agendaTxt=agendaHoje.length
  ?'Na agenda de hoje: '+agendaHoje.map(a=>{
   const hr=a.em&&String(a.em).includes('T')?new Date(a.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
   return (hr?hr+' ':'')+(a.p?a.p+' · ':'')+a.t+(a.proj?' (proj. '+a.proj+')':'');
  }).join('; ')+'. '
  :'Na agenda de hoje, atenção à abertura da curva de juros futuros (DI), câmbio e fluxo estrangeiro na B3. ';

 // Fluxo estrangeiro B3 em memória (FE.v)
 let fluxoTxt='';
 try{
  const fe=(typeof FE!=='undefined'?FE:root.FE);
  if(fe?.v?.ultimo&&Number.isFinite(Number(fe.v.ultimo.est))){
   const vDia=Number(fe.v.ultimo.est),vMes=Number(fe.v.mes);
   const fmtBi=v=>(v>=0?'+R$ ':'-R$ ')+fmt(Math.abs(v)/1e3,2)+' bi';
   fluxoTxt='Fluxo estrangeiro na B3: '+(vDia>=0?'entrada de ':'saída de ')+fmtBi(vDia)+' no último pregão'+(Number.isFinite(vMes)?' ('+fmtBi(vMes)+' no mês)':'')+'. ';
  }
 }catch{}

 const newsRaw=Array.isArray(dados?.noticias?.itens)?dados.noticias.itens:[];
 const manchetes=filtrarManchetesPtBr(newsRaw);
 const newsTxt=manchetes.length
  ?'No radar da manhã: '+manchetes.join(' · ')+'.'
  :'';

 const regime=lsGet(K.REGIME,null);

 const textoWhatsapp=[
  '*'+tomAsia+'*',
  '',
  '['+dataCurta+'] '+corpoAsia+corpoExt+corpoTerm,
  '',
  '*Vai rolar hoje: Brasil, Agenda e Destaques*',
  '',
  '['+dataCurta+'] '+agendaTxt+fluxoTxt+newsTxt,
  '',
  '_'+assinaturaPub()+' · Bom Dia Mercado (informativo e educativo)_'
 ].join('\n');

 const kpis=[
  ['Nikkei',fmtVar(idx.nikkei)],
  ['Hang Seng',fmtVar(idx.hangseng)],
  ['S&P 500',fmtVar(idx.sp500)],
  ['Dólar',idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2):'N/D'],
  ['Regime B3',regime?.rotulo||'Neutro']
 ];
 return {dataCurta,dataStr,tomAsia,kpis,textoWhatsapp,manchetes,agendaHoje};
}

/* ---------- v1152: FECHAMENTO DO PREGÃO (18H30), THREAD X/LINKEDIN E CARROSSEL (5 PNGs) ---------- */
function gerarFechamentoPregao(rows,dados){
 const d=new Date();
 const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=String(d.getFullYear()).slice(-2);
 const dataCurta=dd+'/'+mm+'/'+yy,dataStr=d.toLocaleDateString('pt-BR');
 const idx=extrairIndicesMacro(dados?.macro);
 const findIbov=()=>{
  const arr=[];
  if(Array.isArray(dados?.macro?.grupos))dados.macro.grupos.forEach(g=>{if(Array.isArray(g?.itens))arr.push(...g.itens)});
  const it=arr.find(x=>/ibovespa|bvsp/i.test(String(x.n||'')+' '+String(x.s||'')));
  return it?{p:N(it.p??it.ult),v:N(it.v??it.var)}:null;
 };
 const ibov=findIbov();
 const fmtVar=x=>x&&x.v!=null?(x.v>=0?'+':'')+fmt(x.v,2)+'%':'N/D';
 const liqs=(Array.isArray(rows)?rows:[]).filter(r=>r&&r.ticker&&N(r.d1??r.var_1d)!==null&&(N(r.liquidez??r.liquidez_diaria_brl)||0)>=5e6);
 const ord=[...liqs].sort((a,b)=>(N(b.d1??b.var_1d)||0)-(N(a.d1??a.var_1d)||0));
 const altas=ord.slice(0,3).map(r=>({ticker:String(r.ticker).toUpperCase(),v:N(r.d1??r.var_1d)}));
 const quedas=ord.slice(-3).reverse().map(r=>({ticker:String(r.ticker).toUpperCase(),v:N(r.d1??r.var_1d)}));

 const mens=lsGet(K.MENSAL,null),tecs=lsGet(K.TEC,[]),ops=lsGet(K.OPCOES,[]);
 const posM=mens?.posicoes||[];
 const retM=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
 const swAtv=tecs.filter(t=>t.status==='ativa').length,opAtv=ops.filter(o=>o.status==='ativa').length;
 const fmtLista=a=>a.length?a.map(x=>x.ticker+' ('+(x.v>=0?'+':'')+fmt(x.v,2)+'%)').join(', '):'aguardando cotações do dia';

 const tom=ibov&&ibov.v!=null?(ibov.v>=1?'Ibovespa fecha em forte alta':'Ibovespa fecha no campo '+(ibov.v>=0?'positivo':'negativo')):'Fechamento do Pregão B3';
 const textoWhatsapp=[
  '*'+tom+' · Resumo do Pregão*',
  '',
  '['+dataCurta+'] Ibovespa: '+(ibov&&ibov.p!=null?fmt(ibov.p,0)+' pts ('+fmtVar(ibov)+')':fmtVar(ibov))+' · Dólar: '+(idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2)+' ('+fmtVar(idx.dolar)+')':'N/D')+' · S&P 500: '+fmtVar(idx.sp500)+'.',
  '',
  '*Destaques da B3 (alta liquidez)*',
  'Maiores altas: '+fmtLista(altas)+'.',
  'Maiores quedas: '+fmtLista(quedas)+'.',
  '',
  '*Mesa Quantitativa no fechamento*',
  'Carteira Mensal BR: '+(retM>=0?'+':'')+fmt(retM,2)+'% ('+posM.length+' ações) · Swing Trade: '+swAtv+' abertas · Opções (risco definido): '+opAtv+' travas ativas.',
  '',
  '_'+assinaturaPub()+' · Fechamento do Pregão (informativo e educativo)_'
 ].join('\n');

 const kpis=[
  ['Ibovespa',fmtVar(ibov)],
  ['Dólar',idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2):'N/D'],
  ['Carteira BR',(retM>=0?'+':'')+fmt(retM,2)+'%'],
  ['Swing / Opções',swAtv+' / '+opAtv]
 ];
 return {dataCurta,dataStr,tom,kpis,altas,quedas,textoWhatsapp};
}

function formatarThreadX(modo='semanal'){
 const cortes=[];
 if(modo==='bomdia'){
  const bd=gerarBomDiaMercado(__bdCache);
  cortes.push('1/3 '+bd.tomAsia+' ('+bd.dataCurta+'): '+bd.kpis.slice(0,4).map(([l,v])=>l+' '+v).join(' | '));
  cortes.push('2/3 Agenda e destaques da manhã: '+(bd.agendaHoje.map(a=>a.t).join('; ')||'juros futuros, câmbio e fluxo estrangeiro')+(bd.manchetes[0]?'. Radar: '+bd.manchetes[0]:'')+'.');
  cortes.push('3/3 Regime da Mesa Quant: '+(bd.kpis[4]?.[1]||'Neutro')+'. Acompanhamento 100% quantitativo e educativo. #MercadoFinanceiro #B3');
 }else if(modo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  cortes.push('1/3 Fechamento B3 ('+fc.dataCurta+'): '+fc.kpis.map(([l,v])=>l+' '+v).join(' | '));
  cortes.push('2/3 Destaques líquidos do dia — Altas: '+(fc.altas.map(x=>x.ticker+' +'+fmt(x.v,1)+'%').join(', ')||'—')+' | Quedas: '+(fc.quedas.map(x=>x.ticker+' '+fmt(x.v,1)+'%').join(', ')||'—')+'.');
  cortes.push('3/3 Resumo auditável gerado no Diário de Trader (ambiente simulado e educativo). #Ibovespa #B3');
 }else{
  const rel=gerarRelatorioPeriodo(modo);
  const tit=modo==='mensal'?'Boletim Mensal (30d)':'Boletim Semanal (7d)';
  cortes.push('1/5 '+tit+' da Mesa Quant ('+rel.dataStr+') — Regime: '+(rel.regime?.rotulo||'Neutro')+'. Carteira BR: '+(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'% (Alpha IBOV '+(rel.bench.alphaIbov>=0?'+':'')+fmt(rel.bench.alphaIbov,2)+'pp).');
  cortes.push('2/5 Destaques de alta na Carteira BR: '+(rel.melhores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—')+'. Seleção por Saúde 0–5, Piotroski e Magic Formula.');
  cortes.push('3/5 Transparência total — Maiores quedas no período: '+(rel.piores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—')+'.');
  cortes.push('4/5 Multi-Ativo: Ações EUA '+(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'% · FIIs cota '+(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'% · ETFs All Weather '+(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%.');
  cortes.push('5/5 Tático: Swing Trade ('+rel.metSwing.total+' sinais · '+rel.metSwing.abertas+' ab.) e Opções de risco definido ('+rel.opsAtv.length+' travas ativas). Ambiente simulado e educativo. #Quant #B3');
 }
 return cortes.map(t=>t.length>280?t.slice(0,277)+'…':t).join('\n\n');
}

function desenharSlideCanvas({kicker,dataStr,titulo,kpis,paragrafos,slideInfo,filename}){
 if(typeof document==='undefined')return false;
 const pub=getPubConfig(),isStories=pub.formato==='stories';
 const W=1080,H=isStories?1920:1350;
 const cv=document.createElement('canvas');
 cv.width=W;cv.height=H;
 const ctx=cv.getContext('2d');
 if(!ctx)return false;

 const grad=ctx.createLinearGradient(0,0,0,H);
 grad.addColorStop(0,'#070b14');grad.addColorStop(0.55,'#0e172a');grad.addColorStop(1,'#060911');
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#d4af6a';ctx.fillRect(0,0,W,10);
 ctx.strokeStyle='rgba(212,175,106,0.32)';ctx.lineWidth=2;
 ctx.strokeRect(36,36,W-72,H-72);

 const topPad=isStories?180:102;
 const kickerFinal=String(kicker||pub.marca).replace(/^DIÁRIO DE TRADER/i,pub.marca.toUpperCase());
 ctx.fillStyle='#d4af6a';
 ctx.font='700 22px Inter, system-ui, sans-serif';
 ctx.fillText(kickerFinal,72,topPad);

 ctx.fillStyle='#94a3b8';
 ctx.font='600 20px Inter, system-ui, sans-serif';
 const dtLbl=String(dataStr||'');
 ctx.fillText(dtLbl,W-72-ctx.measureText(dtLbl).width,topPad);

 const wrap=(txt,x,y,maxW,lh,maxLines)=>{
  const words=String(txt||'').split(/\s+/);
  let line='',cy=y,nLines=0;
  for(const w of words){
   const test=line?line+' '+w:w;
   if(ctx.measureText(test).width>maxW&&line){
    ctx.fillText(line,x,cy);cy+=lh;nLines++;line=w;
    if(maxLines&&nLines>=maxLines)return cy;
   }else{line=test;}
  }
  if(line&&(!maxLines||nLines<maxLines)){ctx.fillText(line,x,cy);cy+=lh;}
  return cy;
 };

 ctx.fillStyle='#f8fafc';
 ctx.font='800 '+(isStories?46:40)+'px Inter, system-ui, sans-serif';
 let y=wrap(titulo,72,topPad+64,W-144,isStories?58:50,2)+(isStories?28:16);

 if(Array.isArray(kpis)&&kpis.length){
  const list=kpis.slice(0,4);
  const kw=(W-144-(list.length-1)*12)/list.length;
  list.forEach(([lbl,val],i)=>{
   const x=72+i*(kw+12);
   ctx.fillStyle='rgba(255,255,255,0.05)';ctx.fillRect(x,y,kw,118);
   ctx.strokeStyle='rgba(255,255,255,0.12)';ctx.lineWidth=1.5;ctx.strokeRect(x,y,kw,118);
   ctx.fillStyle='#94a3b8';ctx.font='600 18px Inter, system-ui, sans-serif';ctx.fillText(String(lbl),x+16,y+40);
   ctx.fillStyle='#f8fafc';ctx.font='800 26px Inter, system-ui, sans-serif';ctx.fillText(String(val),x+16,y+88);
  });
  y+=isStories?178:158;
 }

 const bodyFont=isStories?26:23,headFont=isStories?28:25,lh=isStories?42:35;
 for(const p of (paragrafos||[])){
  if(y>H-(isStories?190:140))break;
  const s=String(p||'').trim();if(!s)continue;
  const isHead=/^\d\)|^REGIME|^Vai rolar|^Bolsas da Ásia|^Destaques|^Mesa Quant|^Slide /i.test(s);
  ctx.fillStyle=isHead?'#f5d07a':'#cbd5e1';
  ctx.font=(isHead?'700 '+headFont:'500 '+bodyFont)+'px Inter, system-ui, sans-serif';
  y=wrap(s,72,y,W-144,lh,isStories?6:4)+(isHead?10:14);
 }

 const footY=H-(isStories?130:98);
 ctx.strokeStyle='rgba(255,255,255,0.12)';ctx.beginPath();ctx.moveTo(72,footY);ctx.lineTo(W-72,footY);ctx.stroke();
 ctx.fillStyle='#94a3b8';ctx.font='600 18px Inter, system-ui, sans-serif';
 ctx.fillText(assinaturaPub()+' · Simulado e educativo (não é recomendação).',72,footY+38);
 if(slideInfo){
  ctx.fillStyle='#d4af6a';ctx.font='700 20px Inter, system-ui, sans-serif';
  ctx.fillText(slideInfo,W-72-ctx.measureText(slideInfo).width,footY+38);
 }

 const dataUrl=cv.toDataURL('image/png');
 const fn=filename||('diario-trader-'+new Date().toISOString().slice(0,10)+'.png');
 const outName=isStories?fn.replace(/\.png$/,'-stories.png'):fn;
 if(slideInfo){
  const a=document.createElement('a');a.href=dataUrl;a.download=outName;a.click();
  return true;
 }
 mostrarPreviewPngModal(dataUrl,outName);
 return true;
}

function mostrarPreviewPngModal(dataUrl,filename){
 if(typeof document==='undefined')return;
 document.getElementById('rtq-png-modal')?.remove();
 const ov=document.createElement('div');
 ov.id='rtq-png-modal';
 ov.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(4,7,14,.96);display:flex;flex-direction:column;align-items:center;padding:max(14px,env(safe-area-inset-top)) 14px max(20px,env(safe-area-inset-bottom));overflow:auto;-webkit-overflow-scrolling:touch;gap:12px';
 ov.innerHTML='<div style="width:100%;max-width:480px;display:flex;gap:10px;align-items:center">'+
  '<button type="button" data-rtq-png-close="1" style="min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:#161b26;color:#f8fafc;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">← Voltar</button>'+
  '<button type="button" data-rtq-png-share="1" style="flex:1;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(212,175,105,.55);background:linear-gradient(180deg,#262d3d,#151923);color:#fde68a;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">Compartilhar / salvar</button></div>'+
  '<img src="'+dataUrl+'" alt="Card PNG" style="width:100%;max-width:480px;height:auto;border-radius:14px;border:1px solid rgba(255,255,255,.14);box-shadow:0 18px 48px rgba(0,0,0,.6)">'+
  '<p style="margin:0;max-width:480px;text-align:center;font:500 12.5px/1.4 Inter,system-ui,sans-serif;color:#94a3b8">No iPhone: toque em Compartilhar / salvar → Salvar imagem, ou segure o dedo sobre o card.</p>';
 ov.addEventListener('click',async ev=>{
  if(ev.target.closest('[data-rtq-png-close]')||ev.target===ov){ov.remove();return;}
  if(ev.target.closest('[data-rtq-png-share]')){
   try{
    const res=await fetch(dataUrl);
    const blob=await res.blob();
    const file=new File([blob],filename,{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
     await navigator.share({files:[file],title:'Diário de Trader'});
     return;
    }
   }catch(err){if(err&&err.name==='AbortError')return;}
   const a=document.createElement('a');a.href=dataUrl;a.download=filename;a.click();
  }
 });
 document.body.appendChild(ov);
}

function gerarCardPublicacaoPng(tipo='bomdia'){
 const dtIso=new Date().toISOString().slice(0,10);
 if(tipo==='bomdia'){
  const bd=gerarBomDiaMercado(__bdCache);
  return desenharSlideCanvas({
   kicker:'DIÁRIO DE TRADER · BOM DIA MERCADO',dataStr:bd.dataStr,titulo:bd.tomAsia,
   kpis:bd.kpis.slice(0,4),
   paragrafos:bd.textoWhatsapp.replace(/[*_]/g,'').split('\n').filter(l=>l.trim()),
   filename:'bom-dia-mercado-'+dtIso+'.png'
  });
 }
 if(tipo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  return desenharSlideCanvas({
   kicker:'DIÁRIO DE TRADER · FECHAMENTO DO PREGÃO',dataStr:fc.dataStr,titulo:fc.tom,
   kpis:fc.kpis,
   paragrafos:fc.textoWhatsapp.replace(/[*_]/g,'').split('\n').filter(l=>l.trim()),
   filename:'fechamento-pregao-'+dtIso+'.png'
  });
 }
 const rel=gerarRelatorioPeriodo(tipo);
 return desenharSlideCanvas({
  kicker:'DIÁRIO DE TRADER · MESA QUANTITATIVA',dataStr:rel.dataStr,
  titulo:tipo==='mensal'?'Boletim Mensal · 6 Carteiras Quant':'Boletim Semanal · 6 Carteiras Quant',
  kpis:[['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs B3',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs Macro',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%']],
  paragrafos:rel.texto.split('\n').filter(l=>l.trim()&&!/^={5,}/.test(l.trim())),
  filename:'mesa-quant-'+tipo+'-'+dtIso+'.png'
 });
}

function gerarCarrosselPng(modo='semanal'){
 const rel=gerarRelatorioPeriodo(modo==='mensal'?'mensal':'semanal');
 const dtIso=new Date().toISOString().slice(0,10);
 const pref='carrossel-'+modo+'-'+dtIso;
 const slides=[
  {
   kicker:'MESA QUANTITATIVA · CAPA',titulo:(modo==='mensal'?'Boletim Mensal':'Boletim Semanal')+' · 6 Carteiras Auditáveis',
   kpis:[['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Alpha IBOV',(rel.bench.alphaIbov>=0?'+':'')+fmt(rel.bench.alphaIbov,2)+'pp'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['Regime',rel.regime?.rotulo||'Neutro']],
   paragrafos:['Seleção 100% determinística por código: Saúde Financeira 0–5, Piotroski F-Score, Magic Formula e All Weather.','Deslize para ver as maiores altas, as quedas (transparência total) e o radar tático de Swing Trade e Opções.']
  },
  {
   kicker:'CARTEIRA BR · DESTAQUES DE ALTA',titulo:'Top 3 Maiores Altas do Período',
   kpis:rel.melhores.map(x=>[x.ticker,(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%']),
   paragrafos:rel.melhores.length?rel.melhores.map((x,i)=>(i+1)+') '+x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,2)+'%) — '+(x.explicacao||x.motivo)):['Carteira recém-montada aguardando próximos pregões.']
  },
  {
   kicker:'TRANSPARÊNCIA · GESTÃO DE RISCO',titulo:'Maiores Quedas e Drawdown Controlado',
   kpis:[['Max Drawdown',fmt(rel.bench.maxDdPct,2)+'%'],['IBOV',(rel.bench.ibovPct>=0?'+':'')+fmt(rel.bench.ibovPct,2)+'%'],['CDI','+'+fmt(rel.bench.cdiPct,2)+'%']],
   paragrafos:rel.piores.length?rel.piores.map((x,i)=>(i+1)+') '+x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,2)+'%) — Monitorada pela regra de histerese mensal (sai apenas se perder Top 25 ou Saúde < 2,5).'):['Sem quedas registradas até o momento.']
  },
  {
   kicker:'RADAR TÁTICO · SWING TRADE & OPÇÕES',titulo:'Forward Test e Travas de Risco Definido',
   kpis:[['Sinais Swing',rel.metSwing.total],['Abertas',rel.metSwing.abertas],['Travas Opções',rel.opsAtv.length],['Profit',rel.opsProfit+' reais']],
   paragrafos:['Swing Trade: acerto '+(rel.metSwing.winRate!=null?fmt(rel.metSwing.winRate,1)+'%':'em formação')+' · Expectativa '+(rel.metSwing.expectancyR!=null?fmt(rel.metSwing.expectancyR,2)+'R':'N/D')+' (regra stop-first conservadora).','Opções: 100% travas verticais de risco definido (Call/Put) — zero venda descoberta.']
  },
  {
   kicker:'MULTI-ATIVO · RESUMO EXECUTIVO',titulo:'Todas as 6 Carteiras em Um Só Painel',
   kpis:[['BR (12)',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['EUA (10)',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs (8)',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%']],
   paragrafos:['1) Ações BR: Top 12 pesos iguais · 1 código por empresa.','2) Ações EUA: Top 10 em dólar (S&P / Nasdaq).','3) FIIs B3: Top 8 Tijolo + Papel com renda mensal isenta.','4) ETFs All Weather: alocação macro ajustada ao regime de mercado.']
  }
 ];
 slides.forEach((sl,idx)=>{
  setTimeout(()=>{
   desenharSlideCanvas({...sl,dataStr:rel.dataStr,slideInfo:(idx+1)+' / '+slides.length,filename:pref+'-slide-'+(idx+1)+'.png'});
  },idx*180);
 });
 return slides.length;
}

function listarOportunidadesPorEstrategia(stratId){
 return lsGet(K.TEC,[]).filter(t=>t.status==='ativa'&&t.estrategia===stratId).map(t=>({
  ticker:t.ticker,market:t.market,tf:t.tf,score:t.originais?.nota,rr:t.originais?.rr
 }));
}

function repintarEstudioUi(){
 const host=typeof document!=='undefined'?document.getElementById('jr-estudio-host'):null;
 if(host&&!host.hidden&&host.dataset.jrModo){
  host.innerHTML=renderEstudioJornal(host.dataset.jrModo);
  return;
 }
 if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
}

if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{
  const pubInp=e.target?.closest?.('[data-rtq-pub-inp]');
  if(pubInp){
   const cfg=getPubConfig();
   cfg[pubInp.dataset.rtqPubInp]=String(pubInp.value||'').trim();
   lsSet(K.PUB,cfg);
   repintarEstudioUi();
   return;
  }
  const inp=e.target?.closest?.('[data-rtq-aporte-inp]');
  if(!inp)return;
  const k=inp.dataset.rtqAporteInp,v=Math.max(0,Number(inp.value)||0);
  const ap=getAportes();ap[k]=v;lsSet(K.APORTE,ap);
  if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
 });
 document.addEventListener('click',e=>{
  const el=e.target?.closest?.('[data-rtq-sub],[data-rtq-aurea],[data-rtq-rebal],[data-rtq-relp],[data-rtq-copiar-rel],[data-rtq-thread-rel],[data-rtq-pdf-rel],[data-rtq-png-rel],[data-rtq-carrossel-rel],[data-rtq-bd-refresh],[data-rtq-profit-opc],[data-rtq-aporte-preset],[data-rtq-pub-fmt]');
  if(!el)return;
  e.preventDefault();
  if(el.dataset.rtqPubFmt){
   const cfg=getPubConfig();
   cfg.formato=el.dataset.rtqPubFmt==='stories'?'stories':'feed';
   lsSet(K.PUB,cfg);
   repintarEstudioUi();
   return;
  }
  if(el.dataset.rtqBdRefresh){
   el.textContent='Atualizando...';
   carregarDadosBomDia(true).finally(()=>{repintarEstudioUi()});
   return;
  }
  if(el.dataset.rtqPngRel){
   gerarCardPublicacaoPng(el.dataset.rtqPngRel);
   return;
  }
  if(el.dataset.rtqCarrosselRel){
   gerarCarrosselPng(el.dataset.rtqCarrosselRel);
   el.textContent='Baixando 5 PNGs...';
   setTimeout(()=>{el.textContent='Carrossel (5 PNGs)'},2200);
   return;
  }
  if(el.dataset.rtqThreadRel){
   const txt=formatarThreadX(el.dataset.rtqThreadRel);
   try{navigator.clipboard.writeText(txt);el.textContent='Thread copiada';setTimeout(()=>{el.textContent='Copiar Thread X'},1800)}catch{prompt('Copie a Thread:',txt)}
   return;
  }
  if(el.dataset.rtqAportePreset){
   const k=el.dataset.rtqAportePreset,v=Math.max(0,Number(el.dataset.rtqVal)||0);
   const ap=getAportes();ap[k]=v;lsSet(K.APORTE,ap);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqSub){
   lsSet(K.SUB,el.dataset.rtqSub);
   if(el.dataset.rtqSub==='opcoes'&&typeof root.opgCarrega==='function'&&(!root.OPG?.rows||!root.OPG.rows.length)){
    Promise.resolve(root.opgCarrega(false)).finally(()=>{
     if(__ultRows&&__ultRows.length)syncRadarOpcoes(__ultRows,{market:'BR'});
     if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
    });
   }
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqProfitOpc){
   const run=()=>{
    if(__ultRows&&__ultRows.length)syncRadarOpcoes(__ultRows,{market:'BR'});
    salvarNuvemMesa(true);
    if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   };
   if(typeof root.opgCarrega==='function'){
    el.textContent='Sincronizando Profit...';
    Promise.resolve(root.opgCarrega(true)).finally(run);
   }else{run();}
   return;
  }
  if(el.dataset.rtqRelp){
   lsSet(K.REL,el.dataset.rtqRelp);
   if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
   return;
  }
  if(el.dataset.rtqCopiarRel){
   const modo=el.dataset.rtqCopiarRel;
   const txt=modo==='bomdia'?gerarBomDiaMercado(__bdCache).textoWhatsapp
    :modo==='fechamento'?gerarFechamentoPregao(__ultRows,__bdCache).textoWhatsapp
    :gerarRelatorioPeriodo(modo).texto;
   try{navigator.clipboard.writeText(txt);el.textContent='Copiado p/ WhatsApp';setTimeout(()=>{el.textContent='Copiar p/ WhatsApp'},1800)}catch{prompt('Copie o texto:',txt)}
   return;
  }
  if(el.dataset.rtqPdfRel){
   exportarRelatorioPdf(el.dataset.rtqPdfRel);
   return;
  }
  if(el.dataset.rtqRebal){
   const done=()=>{
    if(__ultRows&&__ultRows.length){
     syncMesaQuant(__ultRows,{market:'BR',forcar:true});
     if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
    }else if(typeof root.DiarioAnalisesPlus?.garantirDados==='function'){
     root.DiarioAnalisesPlus.garantirDados().then(()=>{if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses')});
    }
   };
   if(typeof root.opgCarrega==='function'&&(!root.OPG?.rows||!root.OPG.rows.length)){
    Promise.resolve(root.opgCarrega(false)).finally(done);
   }else{done();}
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
 VERSION:'v1156',syncFromTechnicalScan,monitorWithQuote,syncFromFundamentalRows,
 classificarDuplaConfluencia,calcularMetricasForward,resumoPorEstrategia,
 rankingEstrategias,carteirasVirtuais,renderCentralTeses,renderEstudioJornal,listarOportunidadesPorEstrategia,
 avaliarQuantAcao,rebalancearCarteiraMensal,syncSwingOportunidades,syncRadarOpcoes,gerarRelatorioPeriodo,syncMesaQuant,
 rebalancearCarteiraFiis,rebalancearCarteiraEtfs,rebalancearCarteiraUS,
 raizCodigo,dedupPorRaiz,detectarRegimeMercado,montarTravaProfit,renderBenchmarkSvg,exportarRelatorioPdf,
 simularAporte,carteiraRealMap,carregarDadosBomDia,extrairIndicesMacro,gerarBomDiaMercado,gerarFechamentoPregao,formatarThreadX,gerarCardPublicacaoPng,gerarCarrosselPng,
 getPubConfig,assinaturaPub
});
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.DiarioResearchTeses=api;root.DiarioResearchForward=api;}
})(typeof window!=='undefined'?window:globalThis);
