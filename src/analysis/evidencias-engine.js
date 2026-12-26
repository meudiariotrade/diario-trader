/* Motor Central de Evidências Quantitativas (v1084)
   Compartilhado por Áurea, Conselho, Scanner Técnico, Teses, FIIs, ETFs, Carteira, Macro e Anti-Tilt.
   Princípio universal: nenhum adjetivo sem evidência, nenhum número sem contexto, nenhuma estatística sem amostra.
   Reaproveita DiarioTecnicoEngine sem duplicar cálculos base. 100% determinístico por código. */
(function(root){
'use strict';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const N=v=>{const x=Number(v);return Number.isFinite(x)?x:null};
const R=(v,d=2)=>Number.isFinite(Number(v))?Number(Number(v).toFixed(d)):null;
const fmt=(v,d=1)=>v==null||!Number.isFinite(Number(v))?'N/D':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const K_MEM='diario-memoria-estatistica-v1084';

function getTechEngine(){
 if(typeof root.DiarioTecnicoEngine==='object'&&root.DiarioTecnicoEngine)return root.DiarioTecnicoEngine;
 if(typeof require==='function'){try{return require('./tecnico-engine.js')}catch{}}
 return null;
}

/* ---------- Estatística Base ---------- */
function mean(arr){const a=arr.filter(Number.isFinite);return a.length?a.reduce((s,x)=>s+x,0)/a.length:null}
function median(arr){
 const a=arr.filter(Number.isFinite).sort((x,y)=>x-y);
 if(!a.length)return null;
 const m=Math.floor(a.length/2);
 return a.length%2?a[m]:(a[m-1]+a[m])/2;
}
function stdDev(arr){
 const a=arr.filter(Number.isFinite);if(a.length<2)return null;
 const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(a.length-1));
}
function percentileRank(val,arr){
 const a=arr.filter(Number.isFinite);
 if(!Number.isFinite(val)||a.length<5)return null;
 let below=0,eq=0;
 for(const x of a){if(x<val)below++;else if(x===val)eq++;}
 return R(((below+eq*0.5)/a.length)*100,1);
}
function sampleQuality(n){
 if(!Number.isFinite(n)||n<5)return {nivel:'insuficiente',aviso:'Amostra insuficiente (< 5 ocorrências); não permite inferência estatística.'};
 if(n<15)return {nivel:'pequena',aviso:'Amostra pequena ('+n+' ocorrências); interpretar apenas como referência exploratória.'};
 if(n<30)return {nivel:'moderada',aviso:'Amostra moderada ('+n+' ocorrências); frequência histórica não é garantia futura.'};
 return {nivel:'robusta',aviso:'Amostra consistente ('+n+' ocorrências); ainda sujeita a mudança de regime.'};
}

function normCandles(raw){
 const eng=getTechEngine();
 if(eng?.normalize)return eng.normalize(raw);
 if(!Array.isArray(raw))return [];
 return raw.map(x=>Array.isArray(x)?{t:Number(x[0])<1e12?Number(x[0])*1000:Number(x[0]),o:Number(x[1]),h:Number(x[2]),l:Number(x[3]),c:Number(x[4]),v:Number(x[5]||0)}:x)
  .filter(x=>x&&Number.isFinite(x.c)&&x.c>0);
}

/* ---------- 11. MOTOR DE ESTUDOS HISTÓRICOS DE EVENTOS (SEM LOOK-AHEAD, COM COOLDOWN) ---------- */
function studyHistoricalEvents(candles,predicate,opts={}){
 const c=normCandles(candles);
 const horizons=Array.isArray(opts.horizons)&&opts.horizons.length?opts.horizons:[5,10,20];
 const maxH=Math.max(...horizons),minIdx=opts.minIdx??30,minGap=opts.minGapBars??Math.max(5,Math.min(15,horizons[0]||5));
 if(c.length<minIdx+maxH+5)return {ocorrencias:0,periodoBarras:c.length,qualidade:sampleQuality(0),horizontes:{}};

 const events=[];
 let lastEv=-minGap-1;
 for(let i=minIdx;i<c.length-maxH;i++){
  if(i-lastEv<minGap)continue;
  if(predicate(c,i)){events.push(i);lastEv=i;}
 }

 const qualidade=sampleQuality(events.length);
 const horizontes={};
 for(const h of horizons){
  const rets=[],mfes=[],maes=[];
  for(const i of events){
   const base=c[i].c;if(!(base>0))continue;
   const fut=c[i+h].c;
   rets.push(((fut/base)-1)*100);
   let hi=-Infinity,lo=Infinity;
   for(let j=i+1;j<=i+h;j++){if(c[j].h>hi)hi=c[j].h;if(c[j].l<lo)lo=c[j].l;}
   mfes.push(((hi/base)-1)*100);
   maes.push(((lo/base)-1)*100);
  }
  // Baseline normal do próprio ativo no mesmo histórico (sem seleção)
  const baseRets=[];
  const step=Math.max(1,Math.floor((c.length-minIdx-h)/80));
  for(let i=minIdx;i<c.length-h;i+=step){if(c[i].c>0)baseRets.push(((c[i+h].c/c[i].c)-1)*100);}
  const pos=rets.filter(x=>x>0).length;
  const med=median(rets),avg=mean(rets),baseAvg=mean(baseRets);
  horizontes[h]={
   amostra:rets.length,
   retornoMedioPct:R(avg,2),retornoMedianoPct:R(med,2),
   positivosPct:rets.length?R((pos/rets.length)*100,1):null,
   melhorPct:rets.length?R(Math.max(...rets),2):null,
   piorPct:rets.length?R(Math.min(...rets),2):null,
   mfeMedioPct:R(mean(mfes),2),maeMedioPct:R(mean(maes),2),
   dispersaoPct:R(stdDev(rets),2),
   baselineMedioPct:R(baseAvg,2),
   vantagemVsNormalPct:avg!==null&&baseAvg!==null?R(avg-baseAvg,2):null
  };
 }
 const recentes=events.slice(-3).map(i=>c[i]?.t?new Date(c[i].t).toISOString().slice(0,10):null).filter(Boolean);
 return {ocorrencias:events.length,periodoBarras:c.length,recentes,qualidade,horizontes};
}

/* ---------- 4. INTELIGÊNCIA TÉCNICA — VOLUME ---------- */
function analyzeVolumeEvidence(candles,tf='1d'){
 const c=normCandles(candles);if(c.length<30)return null;
 const vols=c.map(x=>x.v).filter(v=>Number.isFinite(v)&&v>=0);
 const last=c.at(-1),vAtual=last.v;
 const avgN=n=>c.length>=n?mean(vols.slice(-n)):null;
 const m20=avgN(20),m50=avgN(50),m100=avgN(100),m200=avgN(200);
 const rvol20=m20>0?R(vAtual/m20,2):null;
 const pctHist=percentileRank(vAtual,vols.slice(-Math.min(252,vols.length)));
 const volFin=R(vAtual*last.c,0);
 // Recorde dos últimos N candles
 let recordeBarras=0;
 for(let i=vols.length-2;i>=0;i--){if(vAtual>vols[i])recordeBarras++;else break;}
 const bodyPct=last.o>0?Math.abs((last.c-last.o)/last.o)*100:0;
 const semAvanco=Boolean(rvol20>=2.0&&bodyPct<0.6);
 // Estudo histórico: quando volume >= 2x média 20
 const estudoPico=rvol20!==null&&rvol20>=1.8?studyHistoricalEvents(c,(arr,i)=>{
  const m=mean(arr.slice(i-20,i).map(x=>x.v));
  return m>0&&arr[i].v/m>=2.0;
 },{horizons:tf==='1d'?[5,20]:[5,15],minIdx:25,minGapBars:8}):null;
 return {
  natureza:'calculo_e_evidencia_historica',
  atual:R(vAtual,0),volumeFinanceiro:volFin,
  medias:{m20:R(m20,0),m50:R(m50,0),m100:R(m100,0),m200:R(m200,0)},
  rvol20,percentilHistorico:pctHist,recordeUltimasBarras:recordeBarras,
  volumeSemAvanco:semAvanco,estudoPico,
  resumo:'Volume '+(rvol20!=null?fmt(rvol20,2)+'x a média de 20 períodos':'N/D')+
   (pctHist!=null?' (percentil '+fmt(pctHist,0)+' no histórico)':'')+
   (recordeBarras>=20?', maior das últimas '+recordeBarras+' barras':'')+
   (semAvanco?' · alerta: alto volume sem avanço proporcional de preço':'')+'.'
 };
}

/* ---------- 5. INTELIGÊNCIA TÉCNICA — OBV ---------- */
function analyzeObvEvidence(candles,dir=1){
 const eng=getTechEngine(),c=normCandles(candles);
 if(!eng?.obv||c.length<60)return null;
 const o=eng.obv(c),lastO=o.at(-1),lastP=c.at(-1).c;
 const win=n=>{
  const sl=o.slice(-n-1,-1),ps=c.slice(-n-1,-1);
  if(sl.length<10)return null;
  const oExt=dir===1?Math.max(...sl):Math.min(...sl);
  const pExt=dir===1?Math.max(...ps.map(x=>x.h)):Math.min(...ps.map(x=>x.l));
  const brokeO=dir===1?lastO>oExt:lastO<oExt;
  const distPricePct=pExt>0?R(((pExt-lastP)/pExt)*100*dir,2):null;
  return {janela:n,obvRompeu:brokeO,distanciaPivoPrecoPct:distPricePct};
 };
 const j20=win(20),j50=win(50),j90=c.length>=95?win(90):null;
 const antecipando=Boolean((j50?.obvRompeu||j90?.obvRompeu)&&(j50?.distanciaPivoPrecoPct>0.5));
 // Estudo histórico: quando OBV rompeu máxima/mínima de 20 barras antes do preço
 const estudoAntecipacao=studyHistoricalEvents(c,(arr,i)=>{
  const obSl=o.slice(i-20,i),prSl=arr.slice(i-20,i);
  const bO=dir===1?o[i]>Math.max(...obSl):o[i]<Math.min(...obSl);
  const bP=dir===1?arr[i].c>Math.max(...prSl.map(x=>x.h)):arr[i].c<Math.min(...prSl.map(x=>x.l));
  return bO&&!bP;
 },{horizons:[10,20],minIdx:25,minGapBars:10});
 return {
  natureza:'evidencia_historica',dir,janelas:{j20,j50,j90},antecipando,estudoAntecipacao,
  resumo:antecipando
   ?'OBV rompeu estrutura ('+(j90?.obvRompeu?'90':'50')+' barras) enquanto o preço segue '+fmt(j50?.distanciaPivoPrecoPct,1)+'% distante do pivô; evidência antecipadora (aguarda confirmação no preço).'
   :'OBV sem antecipação estrutural relevante em 50/90 barras.'
 };
}

/* ---------- 6. INTELIGÊNCIA TÉCNICA — RSI ---------- */
function analyzeRsiEvidence(candles,tf='1d'){
 const eng=getTechEngine(),c=normCandles(candles);
 if(!eng?.rsi||c.length<60)return null;
 const series=[];
 for(let i=20;i<c.length;i++)series.push({i,v:eng.rsi(c.slice(0,i+1),14)});
 const vals=series.map(x=>x.v).filter(Number.isFinite);
 const atual=vals.at(-1);
 if(atual==null)return null;
 const pctHist=percentileRank(atual,vals);
 const baixo30=vals.filter(v=>v<30).length,acima70=vals.filter(v=>v>70).length;
 const emSobrevenda=atual<=32,emSobrecompra=atual>=68;
 const mapRsi=new Map(series.map(x=>[x.i,x.v]));
 const estudo=emSobrevenda
  ?studyHistoricalEvents(c,(_,i)=>(mapRsi.get(i)??50)<30,{horizons:tf==='1d'?[1,5,10,20,60]:[5,10,20],minIdx:25,minGapBars:10})
  :emSobrecompra
  ?studyHistoricalEvents(c,(_,i)=>(mapRsi.get(i)??50)>70,{horizons:tf==='1d'?[1,5,10,20,60]:[5,10,20],minIdx:25,minGapBars:10})
  :null;
 const h20=estudo?.horizontes?.[20];
 return {
  natureza:'evidencia_estatistica',atual:R(atual,1),percentilHistorico:pctHist,
  frequencia:{abaixo30:baixo30,acima70:acima70,totalBarras:vals.length},
  condicao:emSobrevenda?'sobrevenda':emSobrecompra?'sobrecompra':'neutro',
  estudo,
  resumo:'RSI(14) em '+fmt(atual,1)+' (percentil '+fmt(pctHist,0)+' em '+vals.length+' barras)'+
   (estudo&&h20?'; '+estudo.ocorrencias+' episódios independentes semelhantes → após 20 barras: retorno médio '+fmt(h20.retornoMedioPct,2)+'%, mediano '+fmt(h20.retornoMedianoPct,2)+'%, positivos '+fmt(h20.positivosPct,0)+'% ('+estudo.qualidade.nivel+').':'.')
 };
}

/* ---------- 7. INTELIGÊNCIA TÉCNICA — TOPOS, FUNDOS E POLARIDADE ---------- */
function analyzeStructureEvidence(candles,sw,atr14,fib){
 const c=normCandles(candles);if(c.length<40||!Array.isArray(sw)||!sw.length)return [];
 const last=c.at(-1),px=last.c,tol=Math.max(Number(atr14)||px*0.015,px*0.008);
 const zones=[];
 for(const pt of sw.slice(-30)){
  const existing=zones.find(z=>Math.abs(z.preco-pt.p)<=tol);
  if(existing){existing.testes.push(pt);existing.preco=R((existing.preco+pt.p)/2,2);}
  else zones.push({preco:R(pt.p,2),tipo:pt.p<px?'suporte':'resistencia',testes:[pt],origemIdx:pt.i});
 }
 return zones.map(z=>{
  const firstBar=c[z.origemIdx]||c[0];
  const idadeBarras=c.length-1-z.origemIdx;
  const distPct=R(((z.preco-px)/px)*100,2);
  // Amplitude média das rejeições após cada teste
  const rejs=z.testes.map(t=>{
   const after=c.slice(t.i+1,Math.min(c.length,t.i+12));
   if(!after.length)return null;
   const ext=t.d===-1?Math.max(...after.map(x=>x.h)):Math.min(...after.map(x=>x.l));
   return Math.abs((ext-t.p)/t.p)*100;
  }).filter(Number.isFinite);
  const fibMatch=Boolean(fib?.retracement?.levels?.some(lv=>Math.abs(lv.price-z.preco)<=tol));
  const classe=z.testes.length>=3&&idadeBarras>=40?'principal':z.testes.length>=2?'secundaria':idadeBarras>=60?'historica':'recente';
  return {
   preco:z.preco,zona:[R(z.preco-tol*0.5,2),R(z.preco+tol*0.5,2)],tipo:z.tipo,
   classe,dataFormacao:firstBar?.t?new Date(firstBar.t).toISOString().slice(0,10):null,
   idadeBarras,testesIndependentes:z.testes.length,
   rejeicaoMediaPct:R(mean(rejs),1),distanciaPct:distPct,
   confluenciaFibo:fibMatch,alertaEnfraquecimento:z.testes.length>=5
  };
 }).sort((a,b)=>Math.abs(a.distanciaPct)-Math.abs(b.distanciaPct)).slice(0,6);
}

/* ---------- 9. INTELIGÊNCIA TÉCNICA — MÉDIAS MÓVEIS E ELÁSTICO ---------- */
function analyzeElasticEvidence(candles,tf='1d'){
 const eng=getTechEngine(),c=normCandles(candles);
 if(!eng?.sma||!eng?.atr||c.length<60)return null;
 const dists=[];
 for(let i=25;i<c.length;i++){
  const s20=eng.sma(c,20,i);
  if(s20>0)dists.push({i,pct:((c[i].c/s20)-1)*100});
 }
 const vals=dists.map(x=>x.pct),atualPct=vals.at(-1);
 const atr14=eng.atr(c,14),s20=eng.sma(c,20),s50=eng.sma(c,50),s200=c.length>=200?eng.sma(c,200):null;
 const distAtr=atr14>0&&s20>0?R((c.at(-1).c-s20)/atr14,2):null;
 const pctHist=percentileRank(atualPct,vals);
 const mapD=new Map(dists.map(x=>[x.i,x.pct]));
 const extremo=pctHist!==null&&(pctHist>=90||pctHist<=10);
 const estudo=extremo?studyHistoricalEvents(c,(_,i)=>{
  const v=mapD.get(i);if(v==null)return false;
  return pctHist>=90?v>=atualPct*0.9:v<=atualPct*0.9;
 },{horizons:tf==='1d'?[5,10,20]:[5,15],minIdx:30,minGapBars:10}):null;
 return {
  natureza:'evidencia_estatistica',
  distSma20Pct:R(atualPct,2),distSma20Atr:distAtr,
  distSma50Pct:s50>0?R(((c.at(-1).c/s50)-1)*100,2):null,
  distSma200Pct:s200>0?R(((c.at(-1).c/s200)-1)*100,2):null,
  percentilAfastamento:pctHist,extremo,estudo,
  resumo:'Distância à SMA20: '+(atualPct>=0?'+':'')+fmt(atualPct,1)+'% ('+fmt(distAtr,2)+' ATR · percentil '+fmt(pctHist,0)+' histórico)'+
   (extremo&&estudo?.horizontes?.[10]?' · após afastamentos semelhantes ('+estudo.ocorrencias+' episódios): retorno mediano em 10 barras '+fmt(estudo.horizontes[10].retornoMedianoPct,2)+'%.':'.')
 };
}

/* ---------- 8 & 10. FIBONACCI + BOLLINGER ---------- */
function analyzeFiboBollingerEvidence(candles,dir,fib){
 const eng=getTechEngine(),c=normCandles(candles);
 if(!eng?.boll||c.length<40)return null;
 const widths=[];
 for(let i=25;i<c.length;i++){const b=eng.boll(c.slice(0,i+1));if(Number.isFinite(b?.width))widths.push(b.width);}
 const bAtual=widths.at(-1),bPct=percentileRank(bAtual,widths);
 const ret=fib?.retracement||null,proj=fib?.projection||null;
 const ampPct=ret&&ret.from>0?R(Math.abs((ret.to-ret.from)/ret.from)*100,1):null;
 const durCandles=ret&&Number.isInteger(ret.toIndex)&&Number.isInteger(ret.fromIndex)?Math.abs(ret.toIndex-ret.fromIndex):null;
 return {
  bollinger:{larguraAtual:R(bAtual,2),percentilHistorico:bPct,compressaoExtrema:bPct!==null&&bPct<=15},
  fibonacci:{
   ondaValida:Boolean(ret),amplitudePct:ampPct,duracaoCandles:durCandles,
   statusProjecao:proj?.status||'indisponivel',pivoteEstado:proj?.pivotState||'indisponivel'
  }
 };
}

/* ---------- 12 & 13. FUNDAMENTALISTA + TESTES DE ESTRESSE MUNGER ---------- */
function analyzeFundamentalEvidence(row,peers=[],history=[]){
 if(!row||typeof row!=='object')return null;
 const metric=(k)=>{
  const v=N(row[k]);if(v===null)return null;
  const peerVals=peers.map(p=>N(p?.[k])).filter(x=>x!==null&&x>0);
  const histVals=history.map(h=>N(h?.[k])).filter(x=>x!==null&&x>0);
  const medSetor=median(peerVals),medHist=median(histVals);
  return {
   atual:R(v,2),medianaSetor:R(medSetor,2),medianaHistorica:R(medHist,2),
   vsSetorPct:medSetor>0?R(((v/medSetor)-1)*100,1):null,
   vsHistoricoPct:medHist>0?R(((v/medHist)-1)*100,1):null,
   percentilSetor:percentileRank(v,peerVals),amostraSetor:peerVals.length,amostraHist:histVals.length
  };
 };
 const pl=metric('pl'),pvp=metric('pvp'),dy=metric('dy'),roe=metric('roe'),dlEb=metric('dl_ebitda');
 const banco=/banc|segur|financ/i.test(String(row.setor||''));
 const valueTrapAlert=Boolean(pl?.atual>0&&pl.atual<6&&(roe?.atual<10||dlEb?.atual>3.5));
 return {
  natureza:'evidencia_comparativa',ticker:row.ticker,setor:row.setor||'—',isFinanceira:banco,
  valuation:{pl,pvp,dy},qualidade:{roe},endividamento:{dl_ebitda:banco?null:dlEb},
  valueTrapAlert,
  stressTest:stressTestFundamental(row)
 };
}

function stressTestFundamental(row){
 const px=N(row?.preco??row?.price),justo=N(row?.justo??row?.valorJusto),roe=N(row?.roe),dlEb=N(row?.dl_ebitda);
 const base=justo||px;if(!(base>0))return null;
 return {
  premissas:'Simulação determinística condicional — não constitui previsão garantida.',
  cenarios:[
   {nome:'Queda de receita (-15%) e compressão de margem (-300 bps)',impactoLucroEstPct:-25,valorJustoEstressado:R(base*0.75,2)},
   {nome:'Alta da taxa de desconto / custo de capital (+200 bps)',impactoValuationEstPct:-14,valorJustoEstressado:R(base*0.86,2)},
   {nome:'Estresse combinado (margem + juros + alavancagem)',impactoValuationEstPct:dlEb>2.5?-34:-28,valorJustoEstressado:R(base*(dlEb>2.5?0.66:0.72),2)}
  ],
  condicoesInvalidacao:[
   roe!==null?'Queda recorrente do ROE abaixo de '+fmt(Math.max(8,roe*0.65),1)+'%':'Queda estrutural de rentabilidade',
   dlEb!==null?'Dívida Líquida/EBITDA superar '+fmt(Math.max(3.5,dlEb+1.2),1)+'x':'Deterioração da alavancagem/cobertura de juros',
   'Conversão de lucro em caixa operacional (FCO/Lucro) persistentemente abaixo de 0,7x'
  ]
 };
}

/* ---------- 14–18. FIIs, ETFs, CARTEIRA (ESTRESSE), MACRO & ANTI-TILT ---------- */
function analyzeFiiEvidence(fii,peers=[]){
 if(!fii)return null;
 const pvp=N(fii.p_vp??fii.pvp),dy=N(fii.dy),vac=N(fii.vacancia);
 const peerPvp=peers.map(x=>N(x?.p_vp??x?.pvp)).filter(x=>x!==null&&x>0);
 const medPvp=median(peerPvp);
 return {
  ticker:fii.ticker,categoria:fii.tipo||fii.segmento||'FII',
  pvp:{atual:R(pvp,2),medianaPares:R(medPvp,2),descontoVsParesPct:medPvp>0&&pvp>0?R(((pvp/medPvp)-1)*100,1):null},
  dy:R(dy,2),vacancia:R(vac,1),
  alertaArmadilha:Boolean((pvp!==null&&pvp<0.80&&dy!==null&&dy>14)||(vac!==null&&vac>20))
 };
}

function analyzeEtfEvidence(etf){
 if(!etf)return null;
 return {
  ticker:etf.ticker,taxaAdmPct:N(etf.taxaAdm),trackingDiffPct:N(etf.trackingDiff),
  liquidezDiaria:N(etf.liquidez),moeda:etf.moeda||'BRL',exposicao:etf.exposicao||'—'
 };
}

function stressTestPortfolio(positions=[]){
 const pos=Array.isArray(positions)?positions.filter(p=>N(p.valor)>0):[];
 const total=pos.reduce((s,p)=>s+Number(p.valor),0);
 if(!(total>0))return {total:0,concentracaoTop1Pct:0,cenarios:[]};
 const top1=Math.max(...pos.map(p=>Number(p.valor)/total*100));
 const share=rx=>pos.filter(p=>rx.test(String(p.classe||p.setor||p.ticker||''))).reduce((s,p)=>s+Number(p.valor),0)/total;
 const brEq=share(/acao|b3|br|ibov/i),usEq=share(/us|eua|dolar|etf_us/i),fii=share(/fii|imob/i),comm=share(/petr|vale|comm|miner|oil/i);
 return {
  total:R(total,2),concentracaoTop1Pct:R(top1,1),
  premissas:'Sensibilidade linear aproximada por classe de exposição; não captura correlação extrema de cauda.',
  cenarios:[
   {cenario:'Queda de 20% no Ibovespa',impactoEstimadoPct:R(-(brEq*20+fii*8),1)},
   {cenario:'Alta de +200 bps nos juros reais BR',impactoEstimadoPct:R(-(brEq*10+fii*14),1)},
   {cenario:'Desvalorização cambial (+15% USD/BRL)',impactoEstimadoPct:R(usEq*15-brEq*3,1)},
   {cenario:'Queda de 20% em Petróleo e Minério',impactoEstimadoPct:R(-(comm*18+brEq*5),1)},
   {cenario:'Queda de 15% no S&P 500',impactoEstimadoPct:R(-(usEq*15+brEq*7),1)}
  ]
 };
}

function analyzeMacroSurprise(ev){
 if(!ev)return null;
 const real=N(ev.realizado),cons=N(ev.consenso),ant=N(ev.anterior);
 const surpresa=real!==null&&cons!==null?R(real-cons,3):null;
 return {
  evento:ev.titulo||ev.t||'Evento macro',pais:ev.pais||ev.p||'—',
  realizado:real,consenso:cons,anterior:ant,surpresa,
  direcaoSurpresa:surpresa===null?'indisponivel':surpresa>0?'acima_consenso':surpresa<0?'abaixo_consenso':'em_linha'
 };
}

function analyzeOperationalEvidence(trades=[]){
 const closed=(Array.isArray(trades)?trades:[]).filter(t=>t&&Number.isFinite(N(t.pl??t.r)));
 if(!closed.length)return {amostra:0,qualidade:sampleQuality(0)};
 const noPlano=closed.filter(t=>t.foraPlano!==true&&t.semStop!==true);
 const foraPlano=closed.filter(t=>t.foraPlano===true||t.semStop===true);
 const sumPl=a=>R(a.reduce((s,x)=>s+(N(x.pl??x.r)||0),0),2);
 const wr=a=>a.length?R(a.filter(x=>(N(x.pl??x.r)||0)>0).length/a.length*100,1):null;
 return {
  amostra:closed.length,qualidade:sampleQuality(closed.length),
  dentroDoPlano:{qtd:noPlano.length,acertoPct:wr(noPlano),saldo:sumPl(noPlano)},
  foraDoPlano:{qtd:foraPlano.length,acertoPct:wr(foraPlano),saldo:sumPl(foraPlano)},
  impactoErros:sumPl(foraPlano),
  aviso:'Análise estritamente estatística sobre registros operacionais; sem diagnósticos psicológicos.'
 };
}

/* ---------- 19. MEMÓRIA ESTATÍSTICA INDIVIDUAL DOS ATIVOS ---------- */
function saveAssetMemory(key,report){
 try{
  const all=JSON.parse(localStorage.getItem(K_MEM)||'{}')||{};
  all[key]={at:new Date().toISOString(),resumo:report.resumoCurto,volume:report.volume?.resumo,rsi:report.rsi?.resumo,elastico:report.elastico?.resumo,obv:report.obv?.resumo};
  const ks=Object.keys(all);
  if(ks.length>150)delete all[ks[0]];
  localStorage.setItem(K_MEM,JSON.stringify(all));
 }catch{}
}
function getAssetMemory(ticker,market='BR',tf='1d'){
 try{const all=JSON.parse(localStorage.getItem(K_MEM)||'{}')||{};return all[String(ticker||'').toUpperCase()+'|'+market+'|'+tf]||null;}catch{return null}
}

/* ---------- ORQUESTRADOR TÉCNICO + RESUMO PARA IAs & UI ---------- */
function analyzeTechnicalAsset(candles,opts={}){
 const eng=getTechEngine(),c=normCandles(candles);
 if(!c.length||c.length<40)return {valido:false,motivo:'Histórico insuficiente para evidências estatísticas (mín. 40 barras).'};
 const dir=opts.dir===-1?-1:1,tf=String(opts.tf||'1d'),market=String(opts.market||'BR').toUpperCase();
 const sw=eng?.swings?eng.swings(c):[];
 const atr14=eng?.atr?eng.atr(c,14):null;
 const fib=eng?.fibo?eng.fibo(c,dir,sw):null;
 const volume=analyzeVolumeEvidence(c,tf);
 const obv=analyzeObvEvidence(c,dir);
 const rsi=analyzeRsiEvidence(c,tf);
 const elastico=analyzeElasticEvidence(c,tf);
 const estruturas=analyzeStructureEvidence(c,sw,atr14,fib);
 const fiboBoll=analyzeFiboBollingerEvidence(c,dir,fib);
 const report={
  valido:true,ticker:String(opts.ticker||'').toUpperCase(),market,tf,barras:c.length,
  volume,obv,rsi,elastico,estruturas,fiboBoll,
  resumoCurto:[volume?.resumo,rsi?.resumo,elastico?.resumo,obv?.resumo].filter(Boolean).join(' ')
 };
 if(report.ticker)saveAssetMemory(report.ticker+'|'+market+'|'+tf,report);
 return report;
}

function buildEvidenceBrief(rep){
 if(!rep?.valido)return 'EVIDÊNCIAS QUANTITATIVAS: amostra histórica insuficiente para estatísticas confiáveis.';
 const lines=[
  'EVIDÊNCIAS QUANTITATIVAS ('+rep.ticker+' · '+rep.market+' · '+rep.tf+' · '+rep.barras+' barras):',
  rep.volume?'- [FATO/VOLUME] '+rep.volume.resumo:'',
  rep.rsi?'- [EVIDÊNCIA/RSI] '+rep.rsi.resumo:'',
  rep.elastico?'- [EVIDÊNCIA/ELÁSTICO] '+rep.elastico.resumo:'',
  rep.obv?'- [EVIDÊNCIA/OBV] '+rep.obv.resumo:'',
  rep.estruturas?.length?'- [ESTRUTURAS] '+rep.estruturas.slice(0,3).map(s=>s.tipo+' '+fmt(s.preco,2)+' ('+s.classe+', '+s.testesIndependentes+' testes, rej. média '+fmt(s.rejeicaoMediaPct,1)+'%, dist. '+fmt(s.distanciaPct,1)+'%)').join(' | '):'',
  rep.fiboBoll?.bollinger?'- [BOLLINGER] Largura no percentil '+fmt(rep.fiboBoll.bollinger.percentilHistorico,0)+' histórico'+(rep.fiboBoll.bollinger.compressaoExtrema?' (compressão extrema)':'')+'.':''
 ].filter(Boolean);
 return lines.join('\n');
}

function renderEvidenceHtml(rep){
 if(!rep?.valido)return '';
 return '<details class="ev-box"><summary>Evidências Quantitativas &amp; Estudos Históricos ('+rep.barras+' barras)</summary>'+
  '<div class="ev-body">'+
   (rep.volume?'<p><b>Volume:</b> '+E(rep.volume.resumo)+'</p>':'')+
   (rep.rsi?'<p><b>RSI:</b> '+E(rep.rsi.resumo)+'</p>':'')+
   (rep.elastico?'<p><b>Elástico SMA20:</b> '+E(rep.elastico.resumo)+'</p>':'')+
   (rep.obv?'<p><b>OBV:</b> '+E(rep.obv.resumo)+'</p>':'')+
   (rep.estruturas?.length?'<p><b>Estruturas relevantes:</b> '+rep.estruturas.slice(0,3).map(s=>E(s.tipo)+' <b>'+fmt(s.preco,2)+'</b> ('+E(s.classe)+', '+s.testesIndependentes+' testes, rej. '+fmt(s.rejeicaoMediaPct,1)+'%)').join(' · ')+'</p>':'')+
  '</div></details>';
}

/* ---------- v1264 — CONFIRMAÇÃO ENTRE MERCADOS (B3 × ADR × câmbio × fator independente) ----------
   Ação da B3 e sua ADR são a mesma empresa: a ADR em dólar separa o movimento da empresa do movimento do câmbio.
   Tudo por código, sem look-ahead: no candle i só entram pivôs confirmados até i-2 e o ATR até i. */
const PARES_ADR=Object.freeze({
 VALE3:{adr:'VALE',fatores:['BHP','RIO'],fatorNome:'Mineradoras globais (BHP e Rio Tinto)'},
 PETR4:{adr:'PBR',fatores:['BNO'],fatorNome:'Petróleo Brent (ETF BNO)'},
 PETR3:{adr:'PBR',fatores:['BNO'],fatorNome:'Petróleo Brent (ETF BNO)'},
 ITUB4:{adr:'ITUB',fatores:[]},BBDC4:{adr:'BBD',fatores:[]},GGBR4:{adr:'GGB',fatores:[]},
 CSNA3:{adr:'SID',fatores:[]},SUZB3:{adr:'SUZ',fatores:[]},ABEV3:{adr:'ABEV',fatores:[]}
});
function dia(t){return new Date(t).toISOString().slice(0,10)}
/* Alinha duas séries diárias pelas datas em comum (B3 e NY negociam no mesmo dia útil na maioria das vezes). */
function alinharDiario(a,b){
 const mb=new Map(b.map(x=>[dia(x.t),x])),A=[],B=[];
 for(const x of a){const y=mb.get(dia(x.t));if(y){A.push(x);B.push(y);}}
 return [A,B];
}
/* Estado de suporte de uma série em cada candle, sem olhar o futuro. */
function estadosSuporte(c,opts={}){
 const janela=opts.janela??250,minTestes=opts.minTestes??2,distMax=opts.distMaxAtr??1;
 const n=c.length,tr=new Array(n).fill(null),out=new Array(n).fill(null);
 for(let i=1;i<n;i++)tr[i]=Math.max(c[i].h-c[i].l,Math.abs(c[i].h-c[i-1].c),Math.abs(c[i].l-c[i-1].c));
 const lows=[];for(let i=2;i<n-2;i++){const v=c[i].l;if(v<=c[i-2].l&&v<=c[i-1].l&&v<c[i+1].l&&v<c[i+2].l)lows.push({i,p:v});}
 for(let i=16;i<n;i++){
  let soma=0;for(let k=i-13;k<=i;k++)soma+=tr[k];const atr=soma/14;if(!(atr>0))continue;
  const px=c[i].c,tol=atr*0.5;
  const vis=lows.filter(l=>l.i<=i-2&&l.i>=i-janela);
  let melhor=null;
  for(const l of vis){
   if(l.p>px+atr*0.25)continue;
   const testes=vis.filter(o=>Math.abs(o.p-l.p)<=tol).length;
   if(testes<minTestes)continue;
   if(!melhor||l.p>melhor.nivel)melhor={nivel:l.p,testes};
  }
  if(!melhor){out[i]={emSuporte:false,atr};continue}
  const distAtr=(px-melhor.nivel)/atr;
  out[i]={emSuporte:distAtr<=distMax&&distAtr>=-0.5,nivel:melhor.nivel,testes:melhor.testes,distAtr,atr};
 }
 return out;
}
const ret=(c,i,k)=>i-k>=0&&c[i-k].c>0?((c[i].c/c[i-k].c)-1)*100:null;
function resumoEstado(c,est,nome){
 const i=c.length-1,e=est[i];
 if(!e)return {ticker:nome,emSuporte:false,valido:false};
 return {ticker:nome,valido:true,preco:R(c[i].c,2),emSuporte:!!e.emSuporte,nivel:e.nivel!=null?R(e.nivel,2):null,
  testes:e.testes||0,distAtr:e.distAtr!=null?R(e.distAtr,2):null,ret20Pct:R(ret(c,i,20),2),data:dia(c[i].t)};
}
/** local/adr/fatores: candles diários (formato do app). Devolve fatos, efeito câmbio e estudo histórico. */
function analyzeCrossMarket({local,adr,fatores=[],ticker='',adrTicker='',fatorNome=''}={}){
 const L0=normCandles(local),A0=normCandles(adr);
 if(L0.length<120||A0.length<120)return {valido:false,motivo:'Histórico insuficiente na B3 ou na ADR (mín. 120 pregões em comum).'};
 const [L,A]=alinharDiario(L0,A0);
 if(L.length<120)return {valido:false,motivo:'Poucos pregões em comum entre B3 e NY ('+L.length+').'};
 const eL=estadosSuporte(L),eA=estadosSuporte(A);
 const b3=resumoEstado(L,eL,ticker),ny=resumoEstado(A,eA,adrTicker);
 const efeitoCambioPp=b3.ret20Pct!=null&&ny.ret20Pct!=null?R(b3.ret20Pct-ny.ret20Pct,2):null;
 const fat=(fatores||[]).map(f=>{const c=normCandles(f.candles);if(c.length<120)return {ticker:f.ticker,valido:false};return resumoEstado(c,estadosSuporte(c),f.ticker)});
 // Estudo: B3 em queda (10 pregões) chegando no suporte, com e sem a ADR também no suporte.
 const queda=(i)=>{const r=ret(L,i,10);return r!=null&&r<0};
 const comAdr=studyHistoricalEvents(L,(c,i)=>queda(i)&&eL[i]?.emSuporte&&eA[i]?.emSuporte,{horizons:[5,10],minIdx:30});
 const semAdr=studyHistoricalEvents(L,(c,i)=>queda(i)&&eL[i]?.emSuporte&&eA[i]&&!eA[i].emSuporte,{horizons:[5,10],minIdx:30});
 let leitura;
 if(b3.emSuporte&&ny.emSuporte)leitura='Suporte nos dois mercados: '+ticker+' a '+fmt(b3.distAtr,2)+' ATR do suporte em R$ ('+b3.testes+' toques) e '+adrTicker+' a '+fmt(ny.distAtr,2)+' ATR do suporte em US$ ('+ny.testes+' toques). O suporte é da empresa, não só do câmbio.';
 else if(b3.emSuporte&&!ny.emSuporte)leitura='Só a B3 está no suporte. Em dólar, '+adrTicker+(ny.distAtr!=null?' está a '+fmt(ny.distAtr,2)+' ATR do suporte mais próximo':' não tem suporte com 2+ toques por perto')+'. Parte do movimento em reais vem do câmbio'+(efeitoCambioPp!=null?' (diferença de '+fmt(efeitoCambioPp,2)+' p.p. em 20 pregões)':'')+'.';
 else if(!b3.emSuporte&&ny.emSuporte)leitura='Só a ADR está no suporte em dólar; '+ticker+' em reais ainda não chegou ao suporte'+(b3.distAtr!=null?' ('+fmt(b3.distAtr,2)+' ATR)':'')+'.';
 else leitura='Nenhum dos dois está em zona de suporte com 2+ toques (até 1 ATR de distância).';
 return {valido:true,ticker,adrTicker,fatorNome,pregoesComuns:L.length,periodo:[dia(L[0].t),dia(L.at(-1).t)],
  b3,ny,fatores:fat,efeitoCambioPp,leitura,estudo:{comAdr,semAdr},
  criterio:'Suporte = fundo de pivô (2 candles de cada lado) com 2+ toques em até 0,5 ATR nos últimos 250 pregões; "no suporte" = preço até 1 ATR acima. Queda = fechamento abaixo do de 10 pregões antes. Sem look-ahead; intervalo mínimo entre eventos de 5 pregões.'};
}
/* v1266 — Estado de suporte de um único ativo (para a ficha do ativo), mesmo critério da confirmação entre mercados. */
function resumoSuporte(candles,ticker=''){const c=normCandles(candles);if(c.length<60)return {ticker,valido:false};return resumoEstado(c,estadosSuporte(c),ticker)}
/* v1267 — Suporte e resistência do mesmo ativo (resistência = mesmo critério aplicado à série espelhada). */
/* Suporte e resistência sobrepostos (preço numa zona que já foi topo e fundo): vira um nível só,
 * suporte se o preço está acima do meio da zona, resistência se está abaixo. */
function resolverZona(o){
 const s=o.suporte,r=o.resistencia;if(!s||!r||r.nivel>s.nivel)return o;
 const meio=(s.nivel+r.nivel)/2,testes=s.testes+r.testes;
 if(o.preco>=meio)return {...o,suporte:{...s,testes,zona:true},resistencia:null};
 return {...o,suporte:null,resistencia:{...r,testes,zona:true}};
}
function espelhar(c){return c.map(x=>({t:x.t,o:-x.o,h:-x.l,l:-x.h,c:-x.c,v:x.v}))}
function resumoNiveis(candles,ticker=''){
 const c=normCandles(candles);if(c.length<60)return {ticker,valido:false,barras:c.length};
 const i=c.length-1,eS=estadosSuporte(c),m=espelhar(c),eR=estadosSuporte(m);
 const s=eS[i]||{},r=eR[i]||{},atr=s.atr??r.atr??null;
 return resolverZona({ticker,valido:true,barras:c.length,preco:R(c[i].c,4),data:dia(c[i].t),t:c[i].t,atr:atr!=null?R(atr,4):null,ret20Pct:R(ret(c,i,20),2),
  suporte:s.nivel!=null?{nivel:R(s.nivel,4),testes:s.testes,distAtr:R(s.distAtr,2),perto:!!s.emSuporte}:null,
  resistencia:r.nivel!=null?{nivel:R(-r.nivel,4),testes:r.testes,distAtr:R(r.distAtr,2),perto:!!r.emSuporte}:null});
}
/* Stop técnico e tamanho da posição pelo risco (código calcula; a tela só mostra).
 * Compra: stop = suporte − 0,5 ATR (sem suporte: preço − 1,5 ATR). Venda: espelhado na resistência. */
function planoPosicao({niveis,lado='compra',risco,valorPonto=1,lote=1}={}){
 const n=niveis;if(!n?.valido||!(n.atr>0))return {valido:false,motivo:'Sem ATR calculável (histórico curto).'};
 const px=n.preco,atr=n.atr,compra=lado!=='venda';
 const base=compra?n.suporte:n.resistencia,lado1=base&&(compra?base.nivel<px+0.25*atr:base.nivel>px-0.25*atr),longe=lado1&&Math.abs(px-base.nivel)/atr>3,ok=lado1&&!longe;
 const stop0=ok?(compra?base.nivel-0.5*atr:base.nivel+0.5*atr):(compra?px-1.5*atr:px+1.5*atr);
 /* Nunca a menos de 0,5 ATR do preço (preço já em cima/abaixo do nível). */
 const stop=compra?Math.min(stop0,px-0.5*atr):Math.max(stop0,px+0.5*atr);
 const alvoN=compra?n.resistencia:n.suporte,alvoOk=alvoN&&(compra?alvoN.nivel>px:alvoN.nivel<px);
 const dist=Math.abs(px-stop),porUnid=dist*valorPonto;
 const brut=risco>0&&porUnid>0?risco/porUnid:0,unid=lote>0?Math.floor(brut/lote+1e-9)*lote:0;
 return {valido:true,lado:compra?'compra':'venda',entrada:px,stop:R(stop,4),criterioStop:ok?(compra?'suporte':'resistência')+' '+(compra?'−':'+')+' 0,5 ATR':(compra?'preço − 1,5 ATR':'preço + 1,5 ATR')+(longe?' ('+(compra?'suporte':'resistência')+' a mais de 3 ATR)':' (sem '+(compra?'suporte':'resistência')+' com 2+ toques)'),
  distancia:R(dist,4),distAtr:R(dist/atr,2),riscoPorUnidade:R(porUnid,2),unidades:R(unid,4),riscoReal:R(unid*porUnid,2),
  alvo:alvoOk?alvoN.nivel:null,rr:alvoOk&&dist>0?R(Math.abs(alvoN.nivel-px)/dist,2):null};
}
/* v1268 — Confluência entre mercados genérica (futuros, CFDs e ações dos EUA × setor).
 * Mesmo critério de suporte da confirmação B3×ADR; resistência = série espelhada; par "inverso" (ex.: ouro × dólar)
 * confirma o suporte do alvo quando ele próprio está na resistência. Sem look-ahead; só séries diárias alinhadas por data. */
const SETOR_EUA=Object.freeze((()=>{const m={},put=(etf,nome,l)=>l.split(' ').forEach(t=>{m[t]={etf,nome}});
 put('SMH','Semicondutores (SMH)','NVDA AMD AVGO TSM INTC MU QCOM TXN AMAT LRCX KLAC ASML ARM MRVL ADI NXPI ON');
 put('XLK','Tecnologia (XLK)','AAPL MSFT ORCL CRM ADBE CSCO IBM NOW INTU ACN PLTR');
 put('XLC','Comunicação (XLC)','GOOGL GOOG META NFLX DIS TMUS VZ T');
 put('XLY','Consumo discricionário (XLY)','AMZN TSLA HD MCD NKE SBUX LOW BKNG');
 put('XLF','Financeiro (XLF)','JPM BAC WFC GS MS C V MA AXP BLK SCHW');
 put('XLE','Energia (XLE)','XOM CVX COP OXY SLB EOG');
 put('XLV','Saúde (XLV)','UNH JNJ LLY PFE MRK ABBV TMO ABT');
 put('XLP','Consumo básico (XLP)','PG KO PEP WMT COST PM');
 put('XLI','Indústria (XLI)','CAT BA GE HON UPS RTX DE LMT');
 put('XLB','Materiais (XLB)','LIN FCX NEM');
 put('XLU','Utilidades (XLU)','NEE DUK SO');
 return m})());
function estadosRes(c){return estadosSuporte(espelhar(c))}
function niveisAlinhados(c,nome){
 const i=c.length-1,s=estadosSuporte(c)[i]||{},r=estadosRes(c)[i]||{};
 return resolverZona({ticker:nome,valido:true,preco:R(c[i].c,4),ret20Pct:R(ret(c,i,20),2),data:dia(c[i].t),
  suporte:s.nivel!=null?{nivel:R(s.nivel,4),testes:s.testes,distAtr:R(s.distAtr,2),perto:!!s.emSuporte}:null,
  resistencia:r.nivel!=null?{nivel:R(-r.nivel,4),testes:r.testes,distAtr:R(r.distAtr,2),perto:!!r.emSuporte}:null});
}
function analyzeConfluencia({alvo,par,fatores=[],ticker='',parTicker='',parNome='',parInverso=false,fatoresNome='',escala=''}={}){
 const L0=normCandles(alvo),P0=normCandles(par);
 if(L0.length<120||P0.length<120)return {valido:false,motivo:'Histórico diário insuficiente em '+(L0.length<120?ticker:parTicker)+' (mín. 120 pregões).'};
 const [L,A]=alinharDiario(L0,P0);
 if(L.length<120)return {valido:false,motivo:'Poucos pregões em comum entre '+ticker+' e '+parTicker+' ('+L.length+').'};
 const alvoN=niveisAlinhados(L,ticker),parN={...niveisAlinhados(A,parTicker),inverso:!!parInverso,nome:parNome};
 /* "favorável" = o par está no nível que confirma o movimento do alvo. */
 const favSup=x=>x.inverso?!!x.resistencia?.perto:!!x.suporte?.perto,favRes=x=>x.inverso?!!x.suporte?.perto:!!x.resistencia?.perto;
 const fat=(fatores||[]).map(f=>{const c=normCandles(f.candles);if(c.length<120)return {ticker:f.ticker,valido:false,inverso:!!f.inverso};
  const [,Fc]=alinharDiario(L,c);return Fc.length>=120?{...niveisAlinhados(Fc,f.ticker),inverso:!!f.inverso}:{ticker:f.ticker,valido:false,inverso:!!f.inverso}});
 const eLs=estadosSuporte(L),eLr=estadosRes(L),ePs=parInverso?estadosRes(A):estadosSuporte(A),ePr=parInverso?estadosSuporte(A):estadosRes(A);
 const queda=i=>{const r=ret(L,i,10);return r!=null&&r<0},alta=i=>{const r=ret(L,i,10);return r!=null&&r>0};
 const op={horizons:[5,10],minIdx:30};
 const estudo={
  supCom:studyHistoricalEvents(L,(c,i)=>queda(i)&&eLs[i]?.emSuporte&&ePs[i]?.emSuporte,op),
  supSem:studyHistoricalEvents(L,(c,i)=>queda(i)&&eLs[i]?.emSuporte&&ePs[i]&&!ePs[i].emSuporte,op),
  resCom:studyHistoricalEvents(L,(c,i)=>alta(i)&&eLr[i]?.emSuporte&&ePr[i]?.emSuporte,op),
  resSem:studyHistoricalEvents(L,(c,i)=>alta(i)&&eLr[i]?.emSuporte&&ePr[i]&&!ePr[i].emSuporte,op)};
 const fs=fat.filter(f=>f.valido),conta=fn=>fs.filter(fn).length;
 let leitura,sinal='neutro';
 const nomePar=parNome||parTicker,inv=parInverso?' (relação inversa: '+parTicker+' na resistência confirma o suporte de '+ticker+')':'';
 if(alvoN.suporte?.perto&&favSup(parN)){sinal='suporte_confirmado';leitura=ticker+' está no suporte ('+fmt(alvoN.suporte.distAtr,2)+' ATR, '+alvoN.suporte.testes+' toques) e '+nomePar+' confirma'+inv+'.'+(fs.length?' Fatores a favor: '+conta(favSup)+' de '+fs.length+'.':'')}
 else if(alvoN.resistencia?.perto&&favRes(parN)){sinal='resistencia_confirmada';leitura=ticker+' está na resistência ('+fmt(alvoN.resistencia.distAtr,2)+' ATR, '+alvoN.resistencia.testes+' toques) e '+nomePar+' também'+(parInverso?' está no nível que confirma (relação inversa)':'')+'.'+(fs.length?' Fatores a favor: '+conta(favRes)+' de '+fs.length+'.':'')}
 else if(alvoN.suporte?.perto){sinal='suporte_sozinho';leitura='Só '+ticker+' está no suporte; '+nomePar+' não confirma agora'+inv+'.'}
 else if(alvoN.resistencia?.perto){sinal='resistencia_sozinha';leitura='Só '+ticker+' está na resistência; '+nomePar+' não confirma agora.'}
 else leitura=ticker+' não está a até 1 ATR de suporte ou resistência com 2+ toques no diário.';
 return {valido:true,tipo:'confluencia',ticker,parTicker,parNome,parInverso:!!parInverso,fatoresNome,escala,sinal,leitura,
  pregoesComuns:L.length,periodo:[dia(L[0].t),dia(L.at(-1).t)],alvo:alvoN,par:parN,fatores:fat,estudo,
  criterio:'Diário. Suporte/resistência = fundo/topo de pivô (2 candles de cada lado) com 2+ toques em até 0,5 ATR nos últimos 250 pregões; "no nível" = até 1 ATR. Evento de suporte = queda em 10 pregões chegando ao suporte; de resistência = alta em 10 pregões chegando à resistência. Sem look-ahead; intervalo mínimo de 5 pregões entre eventos.'};
}
function renderConfluenciaHtml(x){
 if(!x)return '';
 if(!x.valido)return '<details class="ev-box ev-cross"><summary>Confirmação entre mercados</summary><div class="ev-body"><p class="mut sm">'+E(x.motivo||'Indisponível.')+'</p></div></details>';
 const nv=(n)=>n?fmt(n.nivel,n.nivel>=1000?0:2)+' · '+n.testes+'x · '+fmt(n.distAtr,2)+' ATR':'—';
 const lin=s=>!s||!s.valido?'<tr><td>'+E(s?.ticker||'—')+'</td><td colspan="4" class="mut">sem histórico suficiente</td></tr>':
  '<tr><td><b>'+E(s.ticker)+'</b>'+(s.inverso?' <span class="mut">(inverso)</span>':'')+'</td><td class="num">'+fmt(s.preco,s.preco>=1000?0:2)+'</td><td class="num'+(s.suporte?.perto?' ev-ok':'')+'">'+nv(s.suporte)+'</td><td class="num'+(s.resistencia?.perto?' ev-bad':'')+'">'+nv(s.resistencia)+'</td><td class="num">'+fmt(s.ret20Pct,1)+'%</td></tr>';
 const est=(nome,st,res)=>{const h=st?.horizontes?.[10],h5=st?.horizontes?.[5];
  return '<li><b>'+E(nome)+':</b> '+(st&&st.ocorrencias?st.ocorrencias+' vezes; em 5 pregões média '+fmt(h5?.retornoMedioPct,2)+'% ('+fmt(h5?.positivosPct,0)+'% positivas); em 10 pregões média '+fmt(h?.retornoMedioPct,2)+'% ('+fmt(h?.positivosPct,0)+'% positivas) vs. '+fmt(h?.baselineMedioPct,2)+'% num dia qualquer'+(res?' (para quem vende, retorno negativo é a favor)':'')+'.':'nenhuma ocorrência no período.')+' <span class="mut">'+E(st?.qualidade?.aviso||'')+'</span></li>'};
 return '<details class="ev-box ev-cross" open><summary>Confirmação entre mercados · '+E(x.ticker)+' × '+E(x.parNome||x.parTicker)+'</summary><div class="ev-body">'+
  '<p>'+E(x.leitura)+'</p>'+
  '<div class="ev-cross-tab"><table><thead><tr><th>Ativo</th><th class="num">Preço</th><th class="num">Suporte · toques · dist.</th><th class="num">Resistência · toques · dist.</th><th class="num">20 pregões</th></tr></thead><tbody>'+
  lin(x.alvo)+lin(x.par)+(x.fatores||[]).map(lin).join('')+'</tbody></table></div>'+
  (x.escala?'<p class="mut sm">'+E(x.escala)+'</p>':'')+
  (x.fatores?.length?'<p class="mut sm">Fatores: '+E(x.fatoresNome||x.fatores.map(f=>f.ticker).join(', '))+'.</p>':'')+
  '<p><b>Histórico ('+x.pregoesComuns+' pregões em comum, '+E(dataBr(x.periodo[0]))+' a '+E(dataBr(x.periodo[1]))+')</b></p><ul>'+
  est(x.ticker+' em queda no suporte, com '+x.parTicker+' confirmando',x.estudo.supCom)+est('… sem '+x.parTicker+' confirmar',x.estudo.supSem)+
  est(x.ticker+' em alta na resistência, com '+x.parTicker+' confirmando',x.estudo.resCom,1)+est('… sem '+x.parTicker+' confirmar',x.estudo.resSem,1)+'</ul>'+
  '<p class="mut sm">'+E(x.criterio)+' Frequência histórica não é probabilidade garantida; não é recomendação.</p>'+
  '</div></details>';
}
const dataBr=iso=>/^\d{4}-\d{2}-\d{2}$/.test(String(iso))?iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4):String(iso||'');
function renderCrossMarketHtml(x){
 if(!x)return '';
 if(!x.valido)return '<details class="ev-box ev-cross"><summary>Confirmação entre mercados</summary><div class="ev-body"><p class="mut sm">'+E(x.motivo||'Indisponível.')+'</p></div></details>';
 const linha=s=>!s||!s.valido?'<tr><td>'+E(s?.ticker||'—')+'</td><td colspan="4" class="mut">sem histórico suficiente</td></tr>':
  '<tr><td><b>'+E(s.ticker)+'</b></td><td class="num">'+fmt(s.preco,2)+'</td><td>'+(s.emSuporte?'<span class="ev-ok">No suporte</span>':'Fora')+'</td><td class="num">'+(s.nivel!=null?fmt(s.nivel,2)+' · '+s.testes+'x':'—')+'</td><td class="num">'+(s.distAtr!=null?fmt(s.distAtr,2)+' ATR':'—')+' · 20d '+fmt(s.ret20Pct,1)+'%</td></tr>';
 const est=(nome,st)=>{const h=st?.horizontes?.[10],h5=st?.horizontes?.[5];
  return '<li><b>'+E(nome)+':</b> '+(st&&st.ocorrencias?st.ocorrencias+' vezes; em 5 pregões média '+fmt(h5?.retornoMedioPct,2)+'% ('+fmt(h5?.positivosPct,0)+'% positivas); em 10 pregões média '+fmt(h?.retornoMedioPct,2)+'% ('+fmt(h?.positivosPct,0)+'% positivas) vs. '+fmt(h?.baselineMedioPct,2)+'% num dia qualquer.':'nenhuma ocorrência no período.')+' <span class="mut">'+E(st?.qualidade?.aviso||'')+'</span></li>'};
 return '<details class="ev-box ev-cross" open><summary>Confirmação entre mercados · '+E(x.ticker)+' × '+E(x.adrTicker)+'</summary><div class="ev-body">'+
  '<p>'+E(x.leitura)+'</p>'+
  '<div class="ev-cross-tab"><table><thead><tr><th>Ativo</th><th class="num">Preço</th><th>Estado</th><th class="num">Suporte · toques</th><th class="num">Distância · var.</th></tr></thead><tbody>'+
  linha(x.b3)+linha(x.ny)+(x.fatores||[]).map(linha).join('')+'</tbody></table></div>'+
  '<p class="mut sm">Distância em ATR = (preço − suporte) ÷ volatilidade média de 14 pregões; 20d = variação nos últimos 20 pregões em comum entre B3 e NY (feriados de um só mercado ficam de fora).</p>'+
  (x.fatores?.length?'<p class="mut sm">Fator independente: '+E(x.fatorNome)+'.</p>':'')+
  '<p><b>Efeito do câmbio (20 pregões):</b> '+(x.efeitoCambioPp==null?'N/D':fmt(x.efeitoCambioPp,2)+' p.p. entre '+E(x.ticker)+' em reais e '+E(x.adrTicker)+' em dólar'+(x.efeitoCambioPp>0?' — o dólar subiu e amorteceu o movimento em reais':x.efeitoCambioPp<0?' — o dólar caiu e ampliou a queda em reais':''))+'.</p>'+
  '<p><b>Histórico ('+x.pregoesComuns+' pregões, '+E(dataBr(x.periodo[0]))+' a '+E(dataBr(x.periodo[1]))+'): '+E(x.ticker)+' em queda chegando ao suporte</b></p><ul>'+
  est('Com a ADR também no suporte',x.estudo.comAdr)+est('Sem a ADR no suporte',x.estudo.semAdr)+'</ul>'+
  '<p class="mut sm">'+E(x.criterio)+' Frequência histórica não é probabilidade garantida; não é recomendação.</p>'+
  '</div></details>';
}

/* v1272 — Reação medida a eventos de agenda. Para cada divulgação passada, pega o candle que contém o
 * horário (ou o primeiro depois, se o mercado estava fechado) e compara a amplitude com a mediana da
 * MESMA hora nos dias sem evento (até 20 dias anteriores). Sem olhar o futuro: a base usa só dias antes. */
function reacaoEvento({candles,ocorrencias,base=20,minBase=5}={}){
 const L=(candles||[]).filter(x=>Array.isArray(x)&&x.length>=5&&[1,2,3,4].every(k=>Number.isFinite(+x[k])&&+x[k]>0))
  .map(x=>[+x[0]<1e12?+x[0]:Math.floor(+x[0]/1000),+x[1],+x[2],+x[3],+x[4]]).sort((a,b)=>a[0]-b[0]);
 const occ=[...new Set((ocorrencias||[]).map(e=>Math.floor(Date.parse(e&&e.em||e)/1000)).filter(Number.isFinite))].sort((a,b)=>a-b);
 if(L.length<50)return {valido:false,n:0,motivo:'Poucos candles de 1 h ('+L.length+').'};
 if(!occ.length)return {valido:false,n:0,motivo:'Nenhuma divulgação anterior registrada ainda.'};
 const difs=[];for(let i=1;i<L.length;i++){const d=L[i][0]-L[i-1][0];if(d>0)difs.push(d)}
 const dur=median(difs)||3600,dia=t=>Math.floor(t/86400),hm=t=>t%86400;
 const diasEvento=new Set(occ.map(dia));
 const evs=[];
 for(const ts of occ){
  let i=L.findIndex(x=>x[0]<=ts&&ts<x[0]+dur);
  const dentro=i>=0;
  if(i<0){i=L.findIndex(x=>x[0]>ts&&x[0]-ts<=3*dur);}
  if(i<0)continue;
  const b=L[i],R=b[2]-b[3],h=hm(b[0]);
  const ant=[];for(let j=i-1;j>=0&&ant.length<base;j--){const x=L[j];if(hm(x[0])===h&&!diasEvento.has(dia(x[0]))&&b[0]-x[0]<=45*86400)ant.push(x[2]-x[3])}
  if(ant.length<minBase||!(R>0))continue;
  const B=median(ant);if(!(B>0))continue;
  evs.push({em:new Date(ts*1000).toISOString(),candle:new Date(b[0]*1000).toISOString(),dentro,amplitude:R,base:B,baseN:ant.length,razao:R/B,movPct:(b[4]/b[1]-1)*100});
 }
 if(!evs.length)return {valido:false,n:0,motivo:'Sem candle de 1 h com base comparável nas datas registradas.'};
 const raz=evs.map(e=>e.razao);
 return {valido:true,n:evs.length,eventos:evs,razaoMed:median(raz),acimaDe15:evs.filter(e=>e.razao>=1.5).length,
  sobe:evs.filter(e=>e.movPct>0).length,movAbsMedPct:median(evs.map(e=>Math.abs(e.movPct))),
  amplitudeMed:median(evs.map(e=>e.amplitude)),desde:evs[0].em,amostraPequena:evs.length<8};
}
/* v1276 — Execução institucional (código calcula; a tela só mostra).
 * excursaoTrade: MAE/MFE em R dentro do trade (candles de 1 min) e quanto o preço andou a favor depois da saída.
 * edgeReamostrado: faixa de 95% da expectativa por reamostragem (bootstrap determinístico) e veredito.
 * custoErros: soma em R e R$ das operações fora do plano × dentro do plano, por tipo de erro. */
function excursaoTrade({candles,side,entry,stop,exit,t0,t1,fimDia,dur=60}={}){
 const e=+entry,st=+stop,x=+exit,risco=Math.abs(e-st);
 if(!(risco>0))return {valido:false,motivo:'Trade sem stop: não há R para medir.'};
 if(!(e>0)||!(x>0)||!(t1>=t0))return {valido:false,motivo:'Trade sem preço ou horário de saída.'};
 const L=(candles||[]).filter(c=>Array.isArray(c)&&[2,3].every(k=>isFinite(+c[k])));
 const dir=side==='V'?-1:1;
 const dentro=L.filter(c=>c[0]+dur>t0&&c[0]<=t1);
 if(!dentro.length)return {valido:false,motivo:'Sem candles de 1 min no horário do trade.'};
 let mae=0,mfe=0;
 for(const c of dentro){const fav=dir>0?c[2]-e:e-c[3],adv=dir>0?e-c[3]:c[2]-e;if(fav>mfe)mfe=fav;if(adv>mae)mae=adv}
 const resR=(x-e)*dir/risco;
 let aposR=null;
 const depois=L.filter(c=>c[0]>t1&&(!fimDia||c[0]<=fimDia));
 if(depois.length){let m=-Infinity;for(const c of depois){const fav=dir>0?c[2]-e:e-c[3];if(fav>m)m=fav}aposR=m/risco}
 return {valido:true,maeR:mae/risco,mfeR:mfe/risco,resR,deixouR:Math.max(0,mfe/risco-Math.max(resR,0)),aposR,candles:dentro.length};
}
function prng(seed){let a=seed>>>0||1;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
function edgeReamostrado(rs,{iter=2000,seed=7,minN=20}={}){
 const R=(rs||[]).map(Number).filter(Number.isFinite),n=R.length;
 if(n<5)return {valido:false,n,motivo:'Menos de 5 trades com R.'};
 const rnd=prng(seed+n),med=[];
 for(let k=0;k<iter;k++){let sm=0;for(let i=0;i<n;i++)sm+=R[Math.floor(rnd()*n)];med.push(sm/n)}
 med.sort((a,b)=>a-b);
 const q=p=>med[Math.min(med.length-1,Math.max(0,Math.round(p*(med.length-1))))];
 const ic=[q(.025),q(.975)],media=R.reduce((a,b)=>a+b,0)/n,probPos=med.filter(v=>v>0).length/med.length;
 const veredito=n<minN?'amostra pequena':ic[0]>0?'edge comprovado':ic[1]<0?'edge negativo':'inconclusivo';
 return {valido:true,n,media,ic,probPos,veredito,iter};
}
function custoErros(rows){
 const L=(rows||[]).filter(r=>r&&Number.isFinite(+r.r));
 if(!L.length)return {valido:false,motivo:'Sem trades com R.'};
 const ehErro=r=>r.rules==='n'||(r.err&&!/^nenhum$/i.test(String(r.err).trim()));
 const soma=(A,k)=>A.reduce((a,r)=>a+(Number.isFinite(+r[k])?+r[k]:0),0);
 const erro=L.filter(ehErro),plano=L.filter(r=>!ehErro(r)),tipos={};
 erro.forEach(r=>{const k=String(r.err&&!/^nenhum$/i.test(r.err)?r.err:'Regra não seguida').slice(0,60);(tipos[k]??(tipos[k]={tipo:k,n:0,r:0,pl:0}));tipos[k].n++;tipos[k].r+=+r.r;tipos[k].pl+=Number.isFinite(+r.pl)?+r.pl:0});
 return {valido:true,n:L.length,
  erro:{n:erro.length,r:soma(erro,'r'),pl:soma(erro,'pl'),media:erro.length?soma(erro,'r')/erro.length:null},
  plano:{n:plano.length,r:soma(plano,'r'),pl:soma(plano,'pl'),media:plano.length?soma(plano,'r')/plano.length:null},
  tipos:Object.values(tipos).sort((a,b)=>a.r-b.r),amostraPequena:erro.length<5||plano.length<5};
}
function resumoExcursao(lista){
 const L=(lista||[]).filter(x=>x&&x.valido);
 if(L.length<3)return {valido:false,n:L.length,motivo:'Menos de 3 trades medidos.'};
 const ganh=L.filter(x=>x.resR>0),perd=L.filter(x=>x.resR<=-0.8);
 const voltou=perd.filter(x=>x.aposR!=null&&x.aposR>=1);
 const maeG=ganh.map(x=>x.maeR).sort((a,b)=>a-b),p90=maeG.length?maeG[Math.min(maeG.length-1,Math.floor(.9*(maeG.length-1)+.5))]:null;
 return {valido:true,n:L.length,
  ganhadores:ganh.length,maeGanhP90:p90,mfeGanhMed:ganh.length?median(ganh.map(x=>x.mfeR)):null,
  resGanhMed:ganh.length?median(ganh.map(x=>x.resR)):null,deixouMed:ganh.length?median(ganh.map(x=>x.deixouR)):null,
  estopados:perd.length,voltaram:voltou.length,amostraPequena:L.length<20};
}
/* v1276 — Orçamento de risco em camadas (dia, semana, mês), no modelo de mesa proprietária.
 * Consumo = perda acumulada ÷ limite. Mão sugerida: 100%; 50% quando o mês consumiu metade (corte);
 * 0% quando a semana ou o mês estourou. Cor da barra: verde ≤ 50%, âmbar 51–80%, vermelho > 80%. */
function orcamentoRisco({plDia=0,plSem=0,plMes=0,limDia=0,limSem=0,limMes=0,corte=50}={}){
 const cam=(nome,pl,lim)=>{if(!(lim>0))return {nome,lim:null,pl,consumoPct:null,cor:null,resta:null};
  const perda=Math.max(0,-pl),c=perda/lim*100;return {nome,lim,pl,consumoPct:c,cor:c<=50?'verde':c<=80?'ambar':'vermelho',resta:Math.max(0,lim-perda)}};
 const dia=cam('dia',plDia,limDia),sem=cam('semana',plSem,limSem),mes=cam('mês',plMes,limMes);
 let fator=1,motivo='Dentro do orçamento.';
 if(mes.consumoPct!=null&&mes.consumoPct>=100){fator=0;motivo='Limite do mês atingido: pare até o próximo mês.'}
 else if(sem.consumoPct!=null&&sem.consumoPct>=100){fator=0;motivo='Limite da semana atingido: pare até segunda-feira.'}
 else if(dia.consumoPct!=null&&dia.consumoPct>=100){fator=0;motivo='Limite do dia atingido: pare por hoje.'}
 else if(mes.consumoPct!=null&&mes.consumoPct>=corte){fator=0.5;motivo='O mês já consumiu '+Math.round(mes.consumoPct)+'% do limite: mão pela metade até recuperar.'}
 const restos=[dia.resta,sem.resta,mes.resta].filter(v=>v!=null);
 return {camadas:[dia,sem,mes],fator,motivo,disponivel:restos.length?Math.min(...restos):null};
}
/* v1276 — Exposição combinada. Correlação de Pearson dos retornos diários (log) alinhados por data, últimos "janela" dias.
 * candles: [[t(seg),o,h,l,c],...]. Devolve {rho,n}; n < 20 → rho null (amostra pequena). */
function correlacaoRetornos(a,b,{janela=60,minN=20}={}){
 /* v1737: primeiro as datas em que os dois têm preço, depois o retorno entre elas. Antes cada um usava o próprio calendário, e num feriado
  * de um lado só o retorno de 2 dias de um casava com o de 1 dia do outro (ITUB4 × S&P 500 dava 0,15; o certo é 0,22). */
 const px=L=>{const m=new Map();for(const x of L||[])if(x&&x[4]>0)m.set(new Date(x[0]*1000).toISOString().slice(0,10),x[4]);return m};
 const A=px(a),B=px(b),k=[...A.keys()].filter(d=>B.has(d)).sort().slice(-(janela+1)),n=Math.max(0,k.length-1);
 if(n<minN)return {rho:null,n};
 const lr=M=>k.slice(1).map((d,i)=>Math.log(M.get(d)/M.get(k[i])));
 const x=lr(A),y=lr(B),mx=x.reduce((s,v)=>s+v,0)/n,my=y.reduce((s,v)=>s+v,0)/n;
 let sxy=0,sxx=0,syy=0;for(let i=0;i<n;i++){const dx=x[i]-mx,dy=y[i]-my;sxy+=dx*dy;sxx+=dx*dx;syy+=dy*dy}
 return {rho:sxx>0&&syy>0?sxy/Math.sqrt(sxx*syy):null,n};
}
/* Risco combinado de posições abertas: raiz de Σ sᵢsⱼρᵢⱼrᵢrⱼ (r = risco até o stop, s = +1 compra / −1 venda).
 * Sem correlação medida para um par, assume o pior caso (os riscos se somam). "somam" = pares que andam juntos contra você. */
function exposicaoCorrelacionada(pos,corr){
 const P=(pos||[]).filter(p=>p&&p.risco>0);const soma=P.reduce((s,p)=>s+p.risco,0);
 let v=0,semMedida=0;const pares=[];
 for(let i=0;i<P.length;i++)for(let j=0;j<P.length;j++){
  const si=P[i].lado<0?-1:1,sj=P[j].lado<0?-1:1;let rho=1;
  if(i!==j){const c=P[i].ativo===P[j].ativo?{rho:1,n:null}:corr?corr(P[i].ativo,P[j].ativo):null;
   if(c&&c.rho!=null)rho=c.rho;else{rho=si*sj;if(j>i)semMedida++}
   if(j>i)pares.push({a:P[i].ativo,b:P[j].ativo,rho:c&&c.rho!=null?c.rho:null,n:c?c.n:null,efeito:si*sj*rho})}
  v+=si*sj*rho*P[i].risco*P[j].risco}
 const efetiva=Math.sqrt(Math.max(0,v));
 return {soma,efetiva,razao:soma>0?efetiva/soma:null,pares,semMedida,somam:pares.filter(p=>p.efeito>=0.5)};
}
/* v1277 — Cripto (derivativos). Séries [[t(seg), valor], ...] em ordem crescente. */
/** Percentil (0–100) de v dentro do histórico: % das observações ≤ v. */
function percentilDe(hist,v){const L=(hist||[]).map(Number).filter(Number.isFinite);if(!L.length||!Number.isFinite(+v))return null;return L.filter(x=>x<=+v).length/L.length*100}
const valorEm=(serie,t)=>{let r=null;for(const [x,v] of serie||[]){if(x<=t&&v!=null)r=v;else if(x>t)break}return r};
/** Preço × contratos em aberto em N horas: os 4 quadrantes clássicos. OI somado das corretoras com dado nas duas pontas. */
function quadranteOI(precoH1,oiSeries,horas=4,{minPreco=0.3,minOi=0.5}={}){
 const P=(precoH1||[]).filter(x=>x[1]>0);if(P.length<2)return null;
 const fim=P.at(-1)[0],ini=fim-horas*3600,p0=valorEm(P,ini),p1=P.at(-1)[1];if(!(p0>0))return null;
 let o0=0,o1=0,usadas=[];for(const s of oiSeries||[]){const a=valorEm(s.h1,ini),b=valorEm(s.h1,fim);if(a>0&&b>0){o0+=a;o1+=b;usadas.push(s.ex)}}
 if(!usadas.length)return null;
 const dp=(p1/p0-1)*100,doi=(o1/o0-1)*100;
 const sp=Math.abs(dp)<minPreco?0:Math.sign(dp),so=Math.abs(doi)<minOi?0:Math.sign(doi);
 const Q={'1,1':['alta com dinheiro novo','Preço e contratos sobem: posições compradas novas entrando.'],
  '1,-1':['alta por cobertura de vendidos','Preço sobe com contratos caindo: vendidos fechando (pode ser short squeeze).'],
  '-1,1':['queda com vendas novas','Preço cai com contratos subindo: vendidos novos entrando.'],
  '-1,-1':['queda por saída de comprados','Preço e contratos caem: comprados saindo ou liquidados (desalavancagem).']};
 const q=Q[sp+','+so]||['sem direção clara','Variação de preço ou de contratos pequena demais para classificar (limites: preço ±'+String(minPreco).replace('.',',')+'%, contratos ±'+String(minOi).replace('.',',')+'%).'];
 return {horas,dPreco:dp,dOi:doi,oi0:o0,oi1:o1,corretoras:usadas,rotulo:q[0],texto:q[1]};
}
/** Funding médio ponderado pelos contratos em aberto de cada corretora, com percentil de 90 dias por corretora. */
function fundingCripto(lista,oiAtual){
 const L=(lista||[]).filter(f=>f&&Number.isFinite(f.atual)).map(f=>{const h=(f.hist||[]).map(x=>x[1]).filter(Number.isFinite);
  return {ex:f.ex,atual:f.atual,n:h.length,dias:f.hist&&f.hist.length>1?(f.hist.at(-1)[0]-f.hist[0][0])/86400:0,pct:h.length>=30?percentilDe(h,f.atual):null,peso:+(oiAtual||{})[f.ex]||0}});
 if(!L.length)return null;
 const tot=L.reduce((s,x)=>s+x.peso,0);
 const pond=tot>0?L.reduce((s,x)=>s+x.atual*x.peso,0)/tot:L.reduce((s,x)=>s+x.atual,0)/L.length;
 return {corretoras:L,ponderado:pond,ponderadoPorOi:tot>0,anualizado:pond*3*365*100};
}
/** Zonas de liquidação ESTIMADAS: cada aumento de contratos numa hora vira metade compra e metade venda no preço daquela hora;
 * a liquidação fica em preço×(1∓1/alavancagem). Remove zonas que o preço já atravessou depois. Hipótese, não dado observado. */
function zonasLiquidacao(precoH1,oiSeries,{alav=[25,50,100],faixa=0.005}={}){
 const P=(precoH1||[]).filter(x=>x[1]>0);if(P.length<6)return null;
 const agora=P.at(-1)[1],bins=new Map();
 const tot=t=>{let s=0,ok=0;for(const x of oiSeries||[]){const v=valorEm(x.h1,t);if(v>0){s+=v;ok++}}return ok?s:null};
 for(let i=1;i<P.length;i++){const [t,px]=P[i],a=tot(P[i-1][0]),b=tot(t);if(!(a>0&&b>0)||b<=a)continue;const d=(b-a)/2/alav.length;
  const depois=P.slice(i+1).map(x=>x[1]),hi=Math.max(px,...depois),lo=Math.min(px,...depois);
  for(const L of alav){const pl=px*(1-1/L),ps=px*(1+1/L);
   if(lo>pl){const k=Math.round(pl/(agora*faixa));bins.set('L'+k,{lado:'long',px:k*agora*faixa,usd:(bins.get('L'+k)?.usd||0)+d})}
   if(hi<ps){const k=Math.round(ps/(agora*faixa));bins.set('S'+k,{lado:'short',px:k*agora*faixa,usd:(bins.get('S'+k)?.usd||0)+d})}}}
 const Z=[...bins.values()].filter(z=>Math.abs(z.px/agora-1)>faixa);
 return {estimativa:true,preco:agora,abaixo:Z.filter(z=>z.lado==='long').sort((a,b)=>b.usd-a.usd).slice(0,3).sort((a,b)=>b.px-a.px),
  acima:Z.filter(z=>z.lado==='short').sort((a,b)=>b.usd-a.usd).slice(0,3).sort((a,b)=>a.px-b.px),horas:P.length-1,alavancagens:alav};
}
/* ---------- v1640 — Ferramentas inspiradas no ChiuAlgo (tudo no aparelho, sem Supabase) ---------- */
/** Monte Carlo do setup: reamostra os movimentos reais de cada candle do próprio ativo (máxima, mínima e fechamento
 * em relação ao fechamento anterior) e conta quantos caminhos batem cada alvo antes do stop dentro do prazo.
 * Conservador: se o stop e o alvo cabem no mesmo candle simulado, conta stop. Sem look-ahead: só candles fechados. */
function monteCarloSetup({candles,entry,stop,alvos=[],dir='buy',horizonte=48,sims=1000,modo='regime',seed=11}={}){
 const c=normCandles(candles);
 const e=N(entry),s=N(stop),venda=dir==='sell';
 if(!(e>0&&s>0)||(venda?!(s>e):!(s<e)))return {valido:false,motivo:'Plano sem entrada e stop coerentes.'};
 const A=(alvos||[]).map(N).filter(x=>x>0&&(venda?x<e:x>e)).sort((a,b)=>venda?b-a:a-b).slice(0,3);
 if(!A.length)return {valido:false,motivo:'Plano sem alvo a favor da entrada.'};
 if(c.length<120)return {valido:false,motivo:'Menos de 120 candles fechados para reamostrar.'};
 const H=Math.max(5,Math.min(240,Math.round(N(horizonte)||48))),S=Math.max(200,Math.min(5000,Math.round(N(sims)||1000)));
 const passos=[],lado=[];
 const mm=[];let soma=0;
 for(let i=0;i<c.length;i++){soma+=c[i].c;if(i>=50)soma-=c[i-50].c;mm.push(i>=49?soma/50:null);}
 for(let i=1;i<c.length;i++){const p=c[i-1].c;if(!(p>0))continue;passos.push([c[i].h/p-1,c[i].l/p-1,c[i].c/p-1]);lado.push(mm[i-1]==null?0:(p>=mm[i-1]?1:-1));}
 const agoraLado=mm.at(-1)==null?0:(c.at(-1).c>=mm.at(-1)?1:-1);
 let pool=passos,modoUsado='completo';
 if(modo==='regime'&&agoraLado!==0){const f=passos.filter((_,i)=>lado[i]===agoraLado);if(f.length>=60){pool=f;modoUsado='regime';}}
 const rnd=prng((seed>>>0)+c.length*7+H);
 const hitAlvo=A.map(()=>0);let stopAntes=0,nenhum=0;const finais=[],ateT1=[];
 for(let k=0;k<S;k++){
  let px=e,parou=false,t1=false;const bate=A.map(()=>false);
  for(let j=0;j<H&&!parou;j++){
   const [h,l,cl]=pool[Math.floor(rnd()*pool.length)];
   const hi=px*(1+h),lo=px*(1+l);
   if(venda?hi>=s:lo<=s){parou=true;if(!t1)stopAntes++;break;}
   for(let a=0;a<A.length;a++){if(!bate[a]&&(venda?lo<=A[a]:hi>=A[a])){bate[a]=true;if(a===0){t1=true;ateT1.push(j+1);}}}
   if(bate[A.length-1]){parou=true;break;}
   px=px*(1+cl);
  }
  for(let a=0;a<A.length;a++)if(bate[a])hitAlvo[a]++;
  if(!t1&&!parou)nenhum++;
  finais.push((venda?-1:1)*(px/e-1)*100);
 }
 finais.sort((a,b)=>a-b);
 const q=p=>finais[Math.min(finais.length-1,Math.max(0,Math.round(p*(finais.length-1))))];
 const pct=x=>R(x/S*100,1);
 return {valido:true,dir,horizonte:H,simulacoes:S,modoPedido:modo,modoUsado,amostraPassos:pool.length,candlesBase:c.length,
  alvos:A.map((v,i)=>({tag:'T'+(i+1),preco:R(v,4),distPct:R(Math.abs(v/e-1)*100,2),vezesRisco:R(Math.abs(v-e)/Math.abs(e-s),2),chancePct:pct(hitAlvo[i])})),
  stopDistPct:R(Math.abs(s/e-1)*100,2),stopAntesPct:pct(stopAntes),nenhumNoPrazoPct:pct(nenhum),
  medianaFinalPct:R(q(.5),2),p10FinalPct:R(q(.1),2),p90FinalPct:R(q(.9),2),medianaCandlesT1:ateT1.length?median(ateT1):null,
  aviso:'Simulação com movimentos reais reamostrados do próprio ativo'+(modoUsado==='regime'?' (só candles do mesmo lado da MM50 de hoje)':'')+'. Frequência simulada não é garantia; não considera notícias, gaps de leilão nem custos.'};
}
/** Estatística do sinal: quantas vezes um gatilho já apareceu no ativo e o que o preço fez depois, a favor da direção. */
function estatisticaSinal(candles,predicate,{dir='buy',horizons=[1,3,5,10,20],minGapBars}={}){
 const st=studyHistoricalEvents(candles,predicate,{horizons,minGapBars:minGapBars??Math.max(3,Math.min(10,horizons[2]||5))});
 if(dir!=='sell')return {...st,dir};
 const hz={};
 for(const [h,x] of Object.entries(st.horizontes||{})){
  hz[h]={...x,retornoMedioPct:x.retornoMedioPct==null?null:R(-x.retornoMedioPct,2),retornoMedianoPct:x.retornoMedianoPct==null?null:R(-x.retornoMedianoPct,2),
   positivosPct:x.positivosPct==null?null:R(100-x.positivosPct,1),melhorPct:x.piorPct==null?null:R(-x.piorPct,2),piorPct:x.melhorPct==null?null:R(-x.melhorPct,2),
   mfeMedioPct:x.maeMedioPct==null?null:R(-x.maeMedioPct,2),maeMedioPct:x.mfeMedioPct==null?null:R(-x.mfeMedioPct,2),
   baselineMedioPct:x.baselineMedioPct==null?null:R(-x.baselineMedioPct,2),vantagemVsNormalPct:x.vantagemVsNormalPct==null?null:R(-x.vantagemVsNormalPct,2)};
 }
 return {...st,dir,horizontes:hz};
}
/** Placar dos sinais encerrados (alvo 1 ou stop), separado por tempo gráfico e por mercado. Entrada = gatilho; sem custos. */
function resultadoSinalPct(x){
 if(Number.isFinite(Number(x?.desfechoPct)))return Number(x.desfechoPct);
 const g=N(x?.gatilho);if(!(g>0))return null;
 if(x.desfecho==='alvo'){const a=N(x.alvo1);return a>0?Math.abs(a-g)/g*100:null;}
 if(x.desfecho==='stop'){const s=N(x.stop);return s>0?-Math.abs(s-g)/g*100:null;}
 return null;
}
function placarSinais(lista=[]){
 const L=(Array.isArray(lista)?lista:[]).filter(x=>x&&x.ticker);
 const grupo=(arr)=>{
  const fech=arr.filter(x=>x.desfecho==='alvo'||x.desfecho==='stop').map(x=>({x,r:resultadoSinalPct(x)})).filter(y=>Number.isFinite(y.r));
  const g=fech.filter(y=>y.r>0).map(y=>y.r),p=fech.filter(y=>y.r<=0).map(y=>y.r);
  const sg=g.reduce((a,b)=>a+b,0),sp=p.reduce((a,b)=>a+b,0);
  return {encerrados:fech.length,ganhos:g.length,perdas:p.length,abertos:arr.length-fech.length,
   acertoPct:fech.length?R(g.length/fech.length*100,1):null,somaPct:fech.length?R(sg+sp,2):null,mediaPct:fech.length?R((sg+sp)/fech.length,2):null,
   mediaGanhoPct:g.length?R(sg/g.length,2):null,mediaPerdaPct:p.length?R(sp/p.length,2):null,fatorLucro:p.length&&sp<0?R(sg/Math.abs(sp),2):null,
   qualidade:sampleQuality(fech.length)};
 };
 const ordTf=['15m','30m','1h','2h','4h','1d','1w'];
 const tfs=[...new Set(L.map(x=>String(x.tf||'1d').toLowerCase()))].sort((a,b)=>{const ia=ordTf.indexOf(a),ib=ordTf.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib);});
 const mks=[...new Set(L.map(x=>String(x.market||'BR').toUpperCase()))];
 const datas=L.map(x=>Date.parse(x.geradoEm||'')).filter(Number.isFinite);
 return {total:L.length,desde:datas.length?new Date(Math.min(...datas)).toISOString():null,geral:grupo(L),
  porTf:tfs.map(tf=>({tf,...grupo(L.filter(x=>String(x.tf||'1d').toLowerCase()===tf))})),
  porMercado:mks.map(m=>({market:m,...grupo(L.filter(x=>String(x.market||'BR').toUpperCase()===m))})),
  encerrados:L.filter(x=>x.desfecho==='alvo'||x.desfecho==='stop').sort((a,b)=>String(b.desfechoEm||'').localeCompare(String(a.desfechoEm||''))).slice(0,30).map(x=>({...x,resultadoPct:R(resultadoSinalPct(x),2)})),
  nota:'Entrada considerada no gatilho do sinal e saída no alvo 1 ou no stop. Resultado em % do preço, sem custos de corretagem.'};
}
/** v1643 — Placar das operações das carteiras (Swing e Opções). Unidade comum: vezes o risco (resultadoRisco). */
function placarOperacoes(itens=[]){
 const L=(Array.isArray(itens)?itens:[]).filter(x=>x&&x.ticker);
 const grupo=arr=>{
  const f=arr.filter(x=>x.status==='encerrada'&&Number.isFinite(Number(x.resultadoRisco)));
  const g=f.filter(x=>x.resultadoRisco>0),p=f.filter(x=>x.resultadoRisco<=0);
  const sg=g.reduce((a,x)=>a+x.resultadoRisco,0),sp=p.reduce((a,x)=>a+x.resultadoRisco,0);
  const pcts=f.map(x=>Number(x.resultadoPct)).filter(Number.isFinite);
  const gp=pcts.filter(v=>v>0),pp=pcts.filter(v=>v<=0);
  return {encerradas:f.length,abertas:arr.filter(x=>x.status==='aberta').length,ganhos:g.length,perdas:p.length,
   acertoPct:f.length?R(g.length/f.length*100,1):null,somaRisco:f.length?R(sg+sp,2):null,mediaRisco:f.length?R((sg+sp)/f.length,2):null,
   fatorLucro:p.length&&sp<0?R(sg/Math.abs(sp),2):null,mediaGanhoPct:gp.length?R(mean(gp),2):null,mediaPerdaPct:pp.length?R(mean(pp),2):null,
   qualidade:sampleQuality(f.length)};
 };
 const cart=[...new Set(L.map(x=>x.carteira||'Swing'))];
 const mks=[...new Set(L.map(x=>String(x.market||'BR').toUpperCase()))];
 const datas=L.map(x=>Date.parse(x.abertaEm||'')).filter(Number.isFinite);
 return {total:L.length,desde:datas.length?new Date(Math.min(...datas)).toISOString():null,geral:grupo(L),
  porCarteira:cart.map(c=>({carteira:c,...grupo(L.filter(x=>(x.carteira||'Swing')===c))})),
  porMercado:mks.map(m=>({market:m,...grupo(L.filter(x=>String(x.market||'BR').toUpperCase()===m))})),
  encerradas:L.filter(x=>x.status==='encerrada').sort((a,b)=>String(b.encerradaEm||'').localeCompare(String(a.encerradaEm||''))).slice(0,40),
  nota:'Operações das carteiras Swing e Opções do Teses & Quant, ganhando ou perdendo. No Swing, o resultado é medido sobre a distância entre entrada e stop; nas Opções, sobre o débito da trava, que é o risco máximo.'};
}
/** Confere o sinal aberto com os candles fechados depois dele (máxima e mínima). Stop e alvo no mesmo candle = stop. */
function desfechoPorCandles(sinal,candles){
 const g=N(sinal?.gatilho),s=N(sinal?.stop),a=N(sinal?.alvo1),t0=Date.parse(sinal?.geradoEm||'');
 if(!(g>0&&s>0&&a>0)||!Number.isFinite(t0))return null;
 const venda=sinal.dir==='sell';
 for(const k of normCandles(candles)){
  const t=Number(k.t)<1e12?Number(k.t)*1000:Number(k.t);
  if(!(t>t0))continue;
  if(venda?k.h>=s:k.l<=s)return {desfecho:'stop',desfechoEm:new Date(t).toISOString(),desfechoPx:R(s,4),desfechoPct:R(-Math.abs(s-g)/g*100,2),fonte:'candle'};
  if(venda?k.l<=a:k.h>=a)return {desfecho:'alvo',desfechoEm:new Date(t).toISOString(),desfechoPx:R(a,4),desfechoPct:R(Math.abs(a-g)/g*100,2),fonte:'candle'};
 }
 return null;
}
const api=Object.freeze({
 VERSION:'v1084',mean,median,stdDev,percentileRank,sampleQuality,
 studyHistoricalEvents,analyzeVolumeEvidence,analyzeObvEvidence,analyzeRsiEvidence,
 analyzeStructureEvidence,analyzeElasticEvidence,analyzeFiboBollingerEvidence,
 analyzeFundamentalEvidence,stressTestFundamental,analyzeFiiEvidence,analyzeEtfEvidence,
 stressTestPortfolio,analyzeMacroSurprise,analyzeOperationalEvidence,
 analyzeTechnicalAsset,buildEvidenceBrief,renderEvidenceHtml,getAssetMemory,
 PARES_ADR,estadosSuporte,analyzeCrossMarket,renderCrossMarketHtml,resumoSuporte,resumoNiveis,planoPosicao,analyzeConfluencia,renderConfluenciaHtml,SETOR_EUA,reacaoEvento,excursaoTrade,edgeReamostrado,custoErros,resumoExcursao,orcamentoRisco,correlacaoRetornos,exposicaoCorrelacionada,percentilDe,quadranteOI,fundingCripto,zonasLiquidacao,monteCarloSetup,estatisticaSinal,placarSinais,placarOperacoes,resultadoSinalPct,desfechoPorCandles
});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.DiarioEvidenciasEngine=api;
})(typeof window!=='undefined'?window:globalThis);
