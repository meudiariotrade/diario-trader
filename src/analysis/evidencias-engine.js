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

const api=Object.freeze({
 VERSION:'v1084',mean,median,stdDev,percentileRank,sampleQuality,
 studyHistoricalEvents,analyzeVolumeEvidence,analyzeObvEvidence,analyzeRsiEvidence,
 analyzeStructureEvidence,analyzeElasticEvidence,analyzeFiboBollingerEvidence,
 analyzeFundamentalEvidence,stressTestFundamental,analyzeFiiEvidence,analyzeEtfEvidence,
 stressTestPortfolio,analyzeMacroSurprise,analyzeOperationalEvidence,
 analyzeTechnicalAsset,buildEvidenceBrief,renderEvidenceHtml,getAssetMemory
});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.DiarioEvidenciasEngine=api;
})(typeof window!=='undefined'?window:globalThis);
