'use strict';
// v858: fundamentos anuais dos EUA direto do SEC EDGAR XBRL (10-K/20-F/40-F) com prova por indicador.
// Roda no GitHub Actions; o app lê o JSON estático. Nenhum dado privado, nenhum acesso ao Supabase.
// Metodologia (Faber/Morningstar/CFA): Total Yield = (dividendos pagos + recompras − emissões) ÷ valor de mercado;
// margem de FCF = (caixa operacional − capex) ÷ receita; crescimento anual de receita e EPS diluído.
// v1424: também guarda, por empresa, lucro, EBIT, D&A, patrimônio, caixa e dívida do último exercício
// (10-K us-gaap ou 20-F ifrs-full), para o Research calcular ROE, ROIC e Dívida líquida/EBITDA com prova.
// v1428: escolhe sempre o conceito XBRL mais recente (empresas trocam de tag ao longo dos anos), guarda o lucro do
// exercício anterior, o código SIC oficial (bancos, seguradoras e REITs) e quem ainda não publicou relatório anual.
const fs=require('node:fs'),path=require('node:path');
const OUT=path.resolve(__dirname,'../dados-publicos/sec-fundamentos.json');
const SNAP='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=US&snapshot=1&universe=1';
const EDGE='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/sec-xbrl?cik=';
const UA={'User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)',Accept:'application/json'};
const ANUAL=new Set(['10-K','10-K/A','20-F','20-F/A','40-F','40-F/A']);
const DIA=864e5,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dias=(a,b)=>(Date.parse(b)-Date.parse(a))/DIA;
const r4=n=>Number.isFinite(n)?Math.round(n*10000)/10000:null;
const CAPEX=['PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets','PaymentsForCapitalImprovements','PaymentsToAcquireOilAndGasPropertyAndEquipment','PaymentsToAcquireOilAndGasProperty'];
const REV=['RevenueFromContractWithCustomerExcludingAssessedTax','RevenueFromContractWithCustomerIncludingAssessedTax','Revenues','SalesRevenueNet'];

// v1539 (Onda 2) + Onda F (C8): Fluxos anuais (≈1 ano) de um conceito, por fim de exercício;
// respeita point-in-time (opts.asOf) quando informado, impedindo look-ahead de protocolos/retificações futuras.
function filtrarPointInTime(rows,asOf){
 if(!Array.isArray(rows))return [];
 if(!asOf)return rows;
 const lim=String(asOf).slice(0,10);
 return rows.filter(x=>x&&x.filed&&String(x.filed).slice(0,10)<=lim);
}
function anuais(facts,tag,unit='USD',opts={}){
 const rows=filtrarPointInTime(facts?.['us-gaap']?.[tag]?.units?.[unit]||[],opts.asOf),por=new Map();
 for(const x of rows){
  if(!ANUAL.has(String(x.form))||!x.start||!x.end||!x.filed||typeof x.val!=='number'||!Number.isFinite(x.val))continue;
  if(!/^\d{10}-\d{2}-\d{6}$/.test(String(x.accn||'')))continue;
  const d=dias(x.start,x.end);if(d<330||d>390)continue;
  const old=por.get(x.end);if(!old||String(x.filed)>String(old.filed))por.set(x.end,x);
 }
 return [...por.values()].sort((a,b)=>b.end.localeCompare(a.end));
}
const prova=(x,tag,unit)=>({documento_id:x.accn,competencia:x.end,publicado_em:x.filed,periodo_inicio:x.start,
 namespace:'us-gaap',codigo_xbrl:tag,unidade:unit,valor_reportado:x.val});
// v1428: entre as tags candidatas, a série com o exercício mais recente (empate: ordem da lista).
function primeiro(facts,tags,unit='USD',opts={}){let best=null;for(const t of tags){const a=anuais(facts,t,unit,opts);if(a.length&&(!best||a[0].end>best.rows[0].end))best={tag:t,rows:a}}return best}
// Helper de variação percentual segura (trata turnaround e base próxima de zero sem fabricar % absurdo).
function variacaoSegura(curVal,prevVal,limiarBase=0.05){
 if(typeof curVal!=='number'||!Number.isFinite(curVal)||typeof prevVal!=='number'||!Number.isFinite(prevVal))
  return {valor:null,status:'indisponivel'};
 if(prevVal<=0&&curVal>0)return {valor:null,status:'turnaround'};
 if(prevVal<=0)return {valor:null,status:'base_negativa'};
 if(Math.abs(prevVal)<limiarBase)return {valor:null,status:'base_proxima_zero'};
 return {valor:r4((curVal/prevVal-1)*100),status:'valido'};
}
// Mesmo conceito, exercícios consecutivos (320–410 dias entre os fins).
function crescimento(serie,unit,agora=Date.now(),opts={}){
 if(!serie||!Array.isArray(serie.rows))return null;
 const rows=opts.asOf?filtrarPointInTime(serie.rows,opts.asOf):serie.rows;
 if(rows.length<2)return null;
 const [cur,prev]=rows,gap=dias(prev.end,cur.end);
 if(gap<320||gap>410||!(prev.val>0)||!exercicioRecenteV1539(cur.end,agora))return null;
 return {valor:r4((cur.val/prev.val-1)*100),prova:[prova(cur,serie.tag,unit),prova(prev,serie.tag,unit)]};
}
// Caixa operacional, capex e receita do MESMO documento e período.
function margemFcf(facts,agora=Date.now(),opts={}){
 const cfo=anuais(facts,'NetCashProvidedByUsedInOperatingActivities','USD',opts)[0];if(!cfo||!exercicioRecenteV1539(cfo.end,agora))return null;
 let capex=null,capexTag='';
 for(const t of CAPEX){const x=anuais(facts,t,'USD',opts).find(r=>r.end===cfo.end&&r.accn===cfo.accn);if(x){capex=x;capexTag=t;break}}
 if(!capex)return null;
 for(const t of REV){
  const rev=anuais(facts,t,'USD',opts).find(x=>x.end===cfo.end);
  if(!rev||!(rev.val>0))continue;
  // As três linhas precisam citar o mesmo 10-K: usa o arquivo do fluxo de caixa quando coincide.
  const mesmo=[cfo,capex,rev].every(x=>x.accn===cfo.accn&&x.start===cfo.start);
  if(!mesmo)return null;
  return {valor:r4((cfo.val-capex.val)/rev.val*100),prova:[prova(cfo,'NetCashProvidedByUsedInOperatingActivities','USD'),
   prova(capex,capexTag,'USD'),prova(rev,t,'USD')]};
 }
 return null;
}
function retorno(facts,cap,agora=Date.now(),opts={}){
 const base=anuais(facts,'NetCashProvidedByUsedInOperatingActivities','USD',opts)[0]||primeiro(facts,REV,'USD',opts)?.rows[0];
 if(!base||!(cap>0)||!exercicioRecenteV1539(base.end,agora))return null;
 const no=(tags)=>{for(const t of tags){const x=anuais(facts,t,'USD',opts).find(r=>r.end===base.end);if(x)return {tag:t,x}}return null};
 const rec=no(['PaymentsForRepurchaseOfCommonStock']),emi=no(['ProceedsFromIssuanceOfCommonStock']),
  div=no(['PaymentsOfDividendsCommonStock','PaymentsOfDividends']);
 if(!rec&&!div)return null;
 const recompra=Math.abs(rec?.x.val||0),emissao=Math.abs(emi?.x.val||0),dividendos=Math.abs(div?.x.val||0);
 const liquida=recompra-emissao;
 return {exercicio:base.end,recompra_usd:recompra,emissao_usd:emissao,dividendos_pagos_usd:dividendos,
  buyback_yield:r4(liquida/cap*100),dividendos_pagos_yield:r4(dividendos/cap*100),
  total_shareholder_yield:r4((dividendos+liquida)/cap*100),
  prova:[rec&&prova(rec.x,rec.tag,'USD'),emi&&prova(emi.x,emi.tag,'USD'),div&&prova(div.x,div.tag,'USD')].filter(Boolean)};
}
// v1424: base para ROE, ROIC e Dívida líquida/EBITDA (10-K us-gaap ou 20-F ifrs-full), tudo do MESMO exercício
// e na MESMA moeda do documento. Fatos de balanço (instantâneos) são lidos no fim desse exercício.
const NS=['us-gaap','ifrs-full'];
const T={
 lucro:{'us-gaap':['NetIncomeLoss','NetIncomeLossAvailableToCommonStockholdersBasic','ProfitLoss'],'ifrs-full':['ProfitLossAttributableToOwnersOfParent','ProfitLoss']},
 receita:{'us-gaap':REV,'ifrs-full':['Revenue','RevenueFromContractsWithCustomers']},
 lpa:{'us-gaap':['EarningsPerShareDiluted'],'ifrs-full':['DilutedEarningsLossPerShare','BasicAndDilutedEarningsLossPerShare']},
 ebit:{'us-gaap':['OperatingIncomeLoss'],'ifrs-full':['ProfitLossFromOperatingActivities']},
 da:{'us-gaap':['DepreciationDepletionAndAmortization','DepreciationAmortizationAndAccretionNet','DepreciationAndAmortization','Depreciation'],'ifrs-full':['DepreciationAndAmortisationExpense','DepreciationAmortisationAndImpairmentLossReversalOfImpairmentLossRecognisedInProfitOrLoss','DepreciationExpense']},
 ir:{'us-gaap':['IncomeTaxExpenseBenefit'],'ifrs-full':['IncomeTaxExpenseContinuingOperations']},
 lair:{'us-gaap':['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest','IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],'ifrs-full':['ProfitLossBeforeTax']},
 patrimonio:{'us-gaap':['StockholdersEquity','StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest','PartnersCapital','MembersEquity'],'ifrs-full':['EquityAttributableToOwnersOfParent','Equity']},
 caixa:{'us-gaap':['CashAndCashEquivalentsAtCarryingValue','CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents','Cash'],'ifrs-full':['CashAndCashEquivalents']},
};
// Dívida bruta: uma tag que já soma curto+longo prazo, ou a soma das partes do mesmo balanço.
const DIVIDA={'us-gaap':{total:['LongTermDebt','DebtLongtermAndShorttermCombinedAmount','LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities','SeniorLongTermNotes','SeniorNotes'],
  partes:[['LongTermDebtNoncurrent','LongTermDebtAndCapitalLeaseObligations'],['LongTermDebtCurrent','DebtCurrent','LongTermDebtAndCapitalLeaseObligationsCurrent'],['ShortTermBorrowings','CommercialPaper']]},
 'ifrs-full':{total:['Borrowings'],partes:[['NoncurrentPortionOfNoncurrentBorrowings','LongtermBorrowings','NoncurrentBorrowings'],['CurrentPortionOfNoncurrentBorrowings','CurrentBorrowings','ShorttermBorrowings']]}};
function fluxoNs(facts,ns,tags,unit,opts={}){
 let best=null;
 for(const t of tags){const us=facts?.[ns]?.[t]?.units;if(!us)continue;
  for(const u of unit?[unit]:Object.keys(us)){const por=new Map();
   for(const x of filtrarPointInTime(us[u]||[],opts.asOf)){
    if(!ANUAL.has(String(x.form))||!x.start||!x.end||!x.filed||typeof x.val!=='number'||!Number.isFinite(x.val))continue;
    if(!/^\d{10}-\d{2}-\d{6}$/.test(String(x.accn||'')))continue;
    const d=dias(x.start,x.end);if(d<330||d>390)continue;
    const old=por.get(x.end);if(!old||String(x.filed)>String(old.filed))por.set(x.end,x);
   }
   if(por.size){const rows=[...por.values()].sort((a,b)=>b.end.localeCompare(a.end));
    if(!best||rows[0].end>best.rows[0].end)best={ns,tag:t,unit:u,rows};}
  }}
 return best;
}
// v1428: nenhum conceito de dívida financeira informado no balanço do exercício (empresa sem dívida).
const RE_DIVIDA=/(Debt|Borrowings|NotesPayable|SeniorNotes|ConvertibleNotes|CommercialPaper|LineOfCredit)/,
 RE_NAO_DIVIDA=/(Securit|Investment|Receivable|Repayment|Proceeds|Payment|Maturit|FairValue|Discount|Premium|Issuance|Extinguish|Interest|Covenant|Capacity|Held|AvailableForSale|Increase|Decrease|Weighted|Percent|Rate|Number|Conversion|Accrued|Fee|Cost)/;
function semDividaInformada(facts,ns,unit,fim,opts={}){
 for(const [k,v] of Object.entries(facts?.[ns]||{})){
  if(!RE_DIVIDA.test(k)||RE_NAO_DIVIDA.test(k))continue;
  if(filtrarPointInTime(v?.units?.[unit]||[],opts.asOf).some(x=>!x.start&&x.end===fim&&ANUAL.has(String(x.form))))return false;
 }
 return true;
}
function instanteNs(facts,ns,tags,unit,fim,opts={}){
 for(const t of tags){const xs=filtrarPointInTime(facts?.[ns]?.[t]?.units?.[unit]||[],opts.asOf);let best=null;
  for(const x of xs){if(x.start||x.end!==fim||!ANUAL.has(String(x.form))||typeof x.val!=='number'||!Number.isFinite(x.val))continue;
   if(!best||String(x.filed)>String(best.filed))best=x}
  if(best)return {ns,tag:t,unit,x:best};
 }
 return null;
}
const provaNs=(o)=>o&&({documento_id:o.x.accn,competencia:o.x.end,publicado_em:o.x.filed,periodo_inicio:o.x.start||null,
 namespace:o.ns,codigo_xbrl:o.tag,unidade:o.unit,valor_reportado:o.x.val});
// v1539 (Onda 2): rejeita/marca balanço anual com mais de 24 meses de defasagem (ex.: ALC 2010, AEM 2013).
function exercicioRecenteV1539(fim,agora=Date.now()){
 if(!fim)return false;
 const t=Date.parse(fim);
 return Number.isFinite(t)&&(agora-t)<=760*86400000;
}
function balanco(facts,agora=Date.now(),opts={}){
 let melhor=null;
 for(const ns of NS){
  const luc=fluxoNs(facts,ns,T.lucro[ns],null,opts);if(!luc)continue;
  const base=luc.rows[0],fim=base.end,moeda=luc.unit;
  const no=(k)=>{const s=fluxoNs(facts,ns,T[k][ns],moeda,opts);const x=s&&s.rows.find(r=>r.end===fim);return x?{ns,tag:s.tag,unit:moeda,x}:null};
  const inst=(k)=>instanteNs(facts,ns,T[k][ns],moeda,fim,opts);
  let divida=instanteNs(facts,ns,DIVIDA[ns].total,moeda,fim,opts),partes=[];
  if(!divida){for(const grupo of DIVIDA[ns].partes){const p=instanteNs(facts,ns,grupo,moeda,fim,opts);if(p)partes.push(p)}}
  const L={lucro:{ns,tag:luc.tag,unit:moeda,x:base},ebit:no('ebit'),da:no('da'),ir:no('ir'),lair:no('lair'),patrimonio:inst('patrimonio'),caixa:inst('caixa')};
  const v=(o)=>o?o.x.val:null;
  const ant=luc.rows[1],gapAnt=ant?dias(ant.end,fim):0,anterior=ant&&gapAnt>=320&&gapAnt<=410?ant:null;
  const semDivida=!divida&&!partes.length&&semDividaInformada(facts,ns,moeda,fim,opts);
  const out={exercicio:fim,moeda,namespace:ns,formulario:String(base.form),documento_id:base.accn,publicado_em:base.filed,
   lucro_liquido:v(L.lucro),ebit:v(L.ebit),depreciacao_amortizacao:v(L.da),imposto_renda:v(L.ir),lucro_antes_ir:v(L.lair),
   patrimonio_liquido:v(L.patrimonio),caixa:v(L.caixa),
   divida_bruta:divida?divida.x.val:partes.length?partes.reduce((a,p)=>a+p.x.val,0):null,
   lucro_liquido_anterior:anterior?anterior.val:null,exercicio_anterior:anterior?anterior.end:null,
   ...(semDivida?{sem_divida_informada:true}:{}),
   prova:[L.lucro,L.ebit,L.da,L.ir,L.lair,L.patrimonio,L.caixa,divida,...partes].filter(Boolean).map(provaNs)};
  if(anterior)out.prova.push(provaNs({ns,tag:luc.tag,unit:moeda,x:anterior}));
  if(!melhor||String(out.exercicio)>String(melhor.exercicio))melhor=out;
 }
 if(!melhor)return null;
 if(!exercicioRecenteV1539(melhor.exercicio,agora))return null;
 return melhor;
}
// Receita e LPA anuais quando o emissor não usa us-gaap em USD (20-F em IFRS ou outra moeda).
function serieAlternativa(facts,chave,unitSufixo='',opts={}){
 for(const ns of NS){const t=T[chave][ns];
  for(const tag of t){const us=facts?.[ns]?.[tag]?.units;if(!us)continue;
   for(const u of Object.keys(us)){if(unitSufixo&&!u.endsWith(unitSufixo))continue;if(!unitSufixo&&u.includes('/'))continue;
    const s=fluxoNs(facts,ns,[tag],u,opts);if(s)return s}}}
 return null;
}
function crescimentoNs(s,agora=Date.now(),opts={}){
 if(!s||!Array.isArray(s.rows))return null;
 const rows=opts.asOf?filtrarPointInTime(s.rows,opts.asOf):s.rows;
 if(rows.length<2)return null;
 const [cur,prev]=rows,gap=dias(prev.end,cur.end);
 if(gap<320||gap>410||!(prev.val>0)||!exercicioRecenteV1539(cur.end,agora))return null;
 const pv=(x)=>provaNs({ns:s.ns,tag:s.tag,unit:s.unit,x});
 return {valor:r4((cur.val/prev.val-1)*100),prova:[pv(cur),pv(prev)]};
}
async function json(url,headers){const r=await fetch(url,{headers,signal:AbortSignal.timeout(25000)});return {status:r.status,body:r.ok?await r.json():null}}
// v1702: empresa que mudou de registro na SEC (ExxonMobil, Sysco): os anos antigos estão no CIK antigo.
async function fatos(cik,estado,tk){
 const S=require('./sec-12m.cjs'),velho=S.CIK_ANTIGO[tk],f=await fatosDe(cik,estado);
 return f&&velho&&Number(velho)!==Number(cik)?S.juntar(f,await fatosDe(velho,estado)):f;
}
async function fatosDe(cik,estado){
 if(!estado.borda){
  const r=await json('https://data.sec.gov/api/xbrl/companyfacts/CIK'+cik+'.json',UA).catch(()=>({status:0}));
  if(r.body)return r.body.facts;
  if(r.status===403||r.status===429){estado.borda=true;console.log('SEC direta recusou ('+r.status+'); usando a borda Cloudflare')}
  else if(r.status===404)return null;
 }
 const e=await json(EDGE+cik,{Accept:'application/json'}).catch(()=>({status:0}));
 return e.body?.facts||null;
}
// v1428: código SIC e últimos formulários do próprio cadastro da SEC (submissions), só na SEC direta.
async function cadastro(cik,estado){
 if(estado.borda||estado.semCadastro)return null;
 const r=await json('https://data.sec.gov/submissions/CIK'+cik+'.json',UA).catch(()=>({status:0}));
 if(r.status===403||r.status===429){estado.semCadastro=true;return null}
 const b=r.body;if(!b)return null;
 const rec=b.filings?.recent||{},forms=rec.form||[],datas=rec.filingDate||[];
 const iAnual=forms.findIndex(f=>ANUAL.has(String(f)));
 return {sic:/^\d{3,4}$/.test(String(b.sic||''))?String(b.sic):null,sic_descricao:String(b.sicDescription||'').slice(0,80)||null,
  tem_anual:iAnual>=0,ultimo_formulario:forms[0]?String(forms[0]):null,ultimo_registro:datas[0]?String(datas[0]):null};
}
// Onda C + Onda F (C8): extração trimestral (10-Q/10-K discretos ~90d), CAGR 3 anos, ações diluídas e variação segura.
const TRIMESTRAL=new Set(['10-Q','10-Q/A','10-K','10-K/A']);
function trimestrais(facts,tag,unit='USD',opts={}){
 const raw=filtrarPointInTime(facts?.['us-gaap']?.[tag]?.units?.[unit]||[],opts.asOf);
 const por=new Map();
 for(const x of raw){
  if(!TRIMESTRAL.has(String(x.form))||!x.start||!x.end||!x.filed||typeof x.val!=='number'||!Number.isFinite(x.val))continue;
  if(!/^\d{10}-\d{2}-\d{6}$/.test(String(x.accn||'')))continue;
  const d=dias(x.start,x.end);if(d<70||d>110)continue;
  const old=por.get(x.end);if(!old||String(x.filed)>String(old.filed))por.set(x.end,x);
 }
 return [...por.values()].sort((a,b)=>b.end.localeCompare(a.end));
}
function crescimentoTrimestral(facts,tags,unit='USD/shares',agora=Date.now(),opts={}){
 let best=null;
 for(const t of tags){const q=trimestrais(facts,t,unit,opts);if(q.length&&(!best||q[0].end>best.rows[0].end))best={tag:t,rows:q}}
 if(!best||best.rows.length<2)return null;
 const rows=best.rows,cur=rows[0];
 if(!exercicioRecenteV1539(cur.end,agora))return null;
 const prevQ=rows.find((r,idx)=>idx>0&&dias(r.end,cur.end)>=70&&dias(r.end,cur.end)<=115)||null;
 const prevY=rows.find((r,idx)=>idx>0&&dias(r.end,cur.end)>=340&&dias(r.end,cur.end)<=390)||null;
 const limBase=unit==='USD/shares'?0.05:1e5;
 const qoqRes=prevQ?variacaoSegura(cur.val,prevQ.val,limBase):{valor:null,status:'indisponivel'};
 const yoyRes=prevY?variacaoSegura(cur.val,prevY.val,limBase):{valor:null,status:'indisponivel'};
 let prevYoy=null;
 if(prevQ){
  const prevQPrevY=rows.find(r=>dias(r.end,prevQ.end)>=340&&dias(r.end,prevQ.end)<=390)||null;
  if(prevQPrevY){const rPrev=variacaoSegura(prevQ.val,prevQPrevY.val,limBase);prevYoy=rPrev.valor;}
 }
 const acceleration=yoyRes.valor!==null&&prevYoy!==null?r4(yoyRes.valor-prevYoy):null;
 const pv=[prova(cur,best.tag,unit),prevQ&&prova(prevQ,best.tag,unit),prevY&&prova(prevY,best.tag,unit)].filter(Boolean);
 return {qoq:qoqRes.valor,qoqStatus:qoqRes.status,yoy:yoyRes.valor,yoyStatus:yoyRes.status,prevYoy,acceleration,periodo:cur.end,publicado_em:cur.filed,prova:pv};
}
function crescimentoAnual3Anos(serie,unit,agora=Date.now(),opts={}){
 if(!serie||!Array.isArray(serie.rows))return null;
 const rows=opts.asOf?filtrarPointInTime(serie.rows,opts.asOf):serie.rows;
 if(rows.length<4)return null;
 const cur=rows[0],base=rows[3];
 const gap=dias(base.end,cur.end);
 if(gap<1000||gap>1200||!(base.val>0)||!(cur.val>0)||!exercicioRecenteV1539(cur.end,agora))return null;
 const cagr=r4((Math.pow(cur.val/base.val,1/3)-1)*100);
 let anosPositivos=0;
 for(let i=0;i<3;i++)if(rows[i].val>rows[i+1].val)anosPositivos++;
 return {valor:cagr,anosPositivos,prova:[prova(cur,serie.tag,unit),prova(base,serie.tag,unit)]};
}
function acoesDiluidas(facts,agora=Date.now(),opts={}){
 for(const tag of ['WeightedAverageNumberOfDilutedSharesOutstanding','CommonStockSharesOutstanding']){
  const raw=filtrarPointInTime(facts?.['us-gaap']?.[tag]?.units?.['shares']||[],opts.asOf);
  let best=null;
  for(const x of raw){
   if(!TRIMESTRAL.has(String(x.form))||!x.end||!x.filed||typeof x.val!=='number'||!(x.val>0))continue;
   if(!best||x.end>best.end||(x.end===best.end&&String(x.filed)>String(best.filed)))best=x;
  }
  if(best&&exercicioRecenteV1539(best.end,agora))return {valor:best.val,competencia:best.end,publicado_em:best.filed,tag};
 }
 return null;
}
if(require.main!==module){module.exports={anuais,trimestrais,filtrarPointInTime,variacaoSegura,crescimentoTrimestral,crescimentoAnual3Anos,acoesDiluidas,balanco,exercicioRecenteV1539,serieAlternativa,crescimento,crescimentoNs,margemFcf,retorno,fluxoNs,instanteNs,primeiro,semDividaInformada};return;}
(async()=>{
 const snap=await fetch(SNAP,{signal:AbortSignal.timeout(30000)}).then(r=>r.json());
 // v1053: usa o CIK da própria linha (100% preenchido) quando a URL da SEC não veio no snapshot.
 const cikDe=x=>(String(x?.sec_source_url||'').match(/CIK(\d{10})/)||[])[1]||(/^\d{1,10}$/.test(String(x?.cik||''))?String(x.cik).padStart(10,'0'):null);
 // v1428: CIK oficial da SEC (company_tickers) quando a linha do Screener não traz (ex.: BF.B → BF-B).
 const mapaSec=await json('https://www.sec.gov/files/company_tickers.json',UA).then(r=>{const m={};for(const v of Object.values(r.body||{}))if(v?.ticker&&v?.cik_str)m[String(v.ticker).toUpperCase()]=String(v.cik_str).padStart(10,'0');return m}).catch(()=>({}));
 const cikLinha=x=>cikDe(x)||mapaSec[String(x?.ticker||'').toUpperCase().replace(/\./g,'-')]||null;
 const rows=(snap.universe_rows||snap.rows||[]).filter(x=>x?.ticker&&cikLinha(x));
 const estado={borda:false,semCadastro:false},tickers={},semAnual={};let ok=0,falhas=0;
 for(const row of rows){
  const cik=cikLinha(row);
  try{
   const cad=await cadastro(cik,estado);if(cad)await sleep(110);
   const f=await fatos(cik,estado,row.ticker);
   if(!f){
    if(cad&&!cad.tem_anual)semAnual[row.ticker]={cik,sic:cad.sic,ultimo_formulario:cad.ultimo_formulario,ultimo_registro:cad.ultimo_registro};
    falhas++;continue}
   const cap=Number(row.market_cap_usd);
   const epsSerie=primeiro(f,['EarningsPerShareDiluted','EarningsPerShareBasicAndDiluted','EarningsPerShareBasic'],'USD/shares');
   const rec=crescimento(primeiro(f,REV),'USD'),eps=crescimento(epsSerie,'USD/shares'),
    eps3a=crescimentoAnual3Anos(epsSerie,'USD/shares'),
    epsQ=crescimentoTrimestral(f,['EarningsPerShareDiluted','EarningsPerShareBasicAndDiluted','EarningsPerShareBasic'],'USD/shares'),
    revQ=crescimentoTrimestral(f,REV,'USD'),
    sharesDil=acoesDiluidas(f),
    fcf=margemFcf(f),ret=retorno(f,cap);
   // v1053: remuneração em ações (% da receita, mesmo exercício) e série anual de receita (até 6 anos).
   let revS=primeiro(f,REV);const sbcX=anuais(f,'ShareBasedCompensation')[0],revSbc=sbcX&&revS?.rows.find(x=>x.end===sbcX.end&&x.val>0);
   const sbc=sbcX&&revSbc?{valor:r4(sbcX.val/revSbc.val*100),prova:[prova(sbcX,'ShareBasedCompensation','USD'),prova(revSbc,revS.tag,'USD')]}:null;
   // v1424: 20-F em IFRS (ou us-gaap em outra moeda): receita e LPA no padrão do próprio documento.
   const revAlt=revS?null:serieAlternativa(f,'receita'),lpaAlt=eps?null:serieAlternativa(f,'lpa','/shares');
   const recAlt=rec?null:crescimentoNs(revAlt),epsAlt=eps?null:crescimentoNs(lpaAlt);
   if(!revS&&revAlt)revS={tag:revAlt.tag,rows:revAlt.rows};
   const bal=balanco(f);
   const serieRec=revS?revS.rows.slice(0,6).map(x=>({fim:x.end,valor:x.val,documento_id:x.accn})):[];
   const c3=serieRec.length>=4&&serieRec[3].valor>0&&serieRec[0].valor>0?r4((Math.pow(serieRec[0].valor/serieRec[3].valor,1/3)-1)*100):null;
   if(!rec&&!eps&&!fcf&&!ret&&!sbc&&!recAlt&&!epsAlt&&!bal&&serieRec.length<3){
    if(cad&&!cad.tem_anual)semAnual[row.ticker]={cik,sic:cad.sic,ultimo_formulario:cad.ultimo_formulario,ultimo_registro:cad.ultimo_registro};
    falhas++;continue}
   const o={cik};
   if(cad?.sic){o.sic=cad.sic;if(cad.sic_descricao)o.sic_descricao=cad.sic_descricao}
   if(sbc)o.stock_based_compensation=sbc.valor;if(serieRec.length>=3)o.serie_receita=serieRec;if(c3!==null)o.cagr_receita_3a=c3;
   if(rec)o.revenue_growth_yoy=rec.valor;if(eps)o.eps_growth_yoy=eps.valor;
   if(eps3a){o.eps_growth_annual_3y=eps3a.valor;o.eps_anos_positivos_3a=eps3a.anosPositivos}
   if(epsQ){if(epsQ.qoq!==null)o.eps_growth_qoq=epsQ.qoq;if(epsQ.yoy!==null)o.eps_growth_yoy_q=epsQ.yoy;if(epsQ.acceleration!==null)o.eps_acceleration=epsQ.acceleration}
   if(revQ){if(revQ.qoq!==null)o.revenue_growth_qoq=revQ.qoq;if(revQ.yoy!==null)o.revenue_growth_yoy_q=revQ.yoy}
   if(sharesDil)o.shares_outstanding=sharesDil.valor;
   if(recAlt)o.revenue_growth_yoy=recAlt.valor;if(epsAlt)o.eps_growth_yoy=epsAlt.valor;
   if(revAlt)o.moeda_documento=revAlt.unit;
   if(bal){const {prova:pb,...resto}=bal;o.balanco=resto;}if(fcf)o.fcf_margin=fcf.valor;
   if(ret)Object.assign(o,{buyback_yield:ret.buyback_yield,total_shareholder_yield:ret.total_shareholder_yield,
    dividendos_pagos_yield:ret.dividendos_pagos_yield,retorno_exercicio:ret.exercicio,
    recompra_usd:ret.recompra_usd,emissao_usd:ret.emissao_usd,dividendos_pagos_usd:ret.dividendos_pagos_usd,market_cap_usd:cap});
   o.linhagem_indicadores={};
   if(rec)o.linhagem_indicadores.revenue_growth_yoy=rec.prova;
   if(eps)o.linhagem_indicadores.eps_growth_yoy=eps.prova;
   if(eps3a)o.linhagem_indicadores.eps_growth_annual_3y=eps3a.prova;
   if(epsQ)o.linhagem_indicadores.eps_growth_qoq=epsQ.prova;
   if(revQ)o.linhagem_indicadores.revenue_growth_qoq=revQ.prova;
   if(recAlt)o.linhagem_indicadores.revenue_growth_yoy=recAlt.prova;
   if(epsAlt)o.linhagem_indicadores.eps_growth_yoy=epsAlt.prova;
   if(bal)o.linhagem_indicadores.balanco=bal.prova;
   if(fcf)o.linhagem_indicadores.fcf_margin=fcf.prova;
   if(ret)o.linhagem_indicadores.total_shareholder_yield=ret.prova;
   if(sbc)o.linhagem_indicadores.stock_based_compensation=sbc.prova;
   tickers[row.ticker]=o;ok++;
  }catch(e){falhas++}
  await sleep(estado.borda?150:130); // abaixo de 10 req/s exigidos pela SEC
 }
 if(ok<50)throw Error('Poucas empresas com fatos SEC ('+ok+'); arquivo anterior mantido');
 const body={gerado_em:new Date().toISOString(),fonte:'SEC EDGAR XBRL Companyfacts (10-K/20-F/40-F)',
  metodo:'Total Yield = (dividendos pagos + recompras − emissões de ações) ÷ valor de mercado; margem FCF = (caixa operacional − capex) ÷ receita; crescimento anual de receita e EPS diluído no mesmo conceito XBRL',
  empresas:ok,falhas,tickers,
  sem_relatorio_anual:semAnual};
 fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(body));
 console.log('SEC fundamentos:',ok,'empresas,',falhas,'sem fatos');
})().catch(e=>{console.error(String(e));process.exit(1)});
