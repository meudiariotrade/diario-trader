/* Diagnóstico dos Screeners: metodologias existentes, qualidade e limites, sem IA ou tráfego externo. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DiarioScreenersInteligencia=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 /* v1652: fonte única — preço por DiarioDados.px (Profit → o mais novo) e macro por DiarioDados.macro.
  * Sem o módulo central (testes antigos, Node) tudo segue como antes. */
 const dd1652=()=>{try{return globalThis.DiarioDados||null}catch{return null}};
 // v1652: devolve a linha com o preço único e P/L, P/VP, DY e valor de mercado refeitos pela mesma razão
 // (LPA, VPA e DPA ficam iguais). Sem limites aqui: o corte de exibição (LIMITES) é das telas.
 function linhaUnica1652(row){
  const D=dd1652();if(!row||!D?.px||!row.ticker)return row;
  const p0=Number(row.preco_referencia??row.preco);if(!(p0>0))return row;
  let px=null;try{px=Number(D.px(row.ticker,'BR',p0))}catch{px=null}
  if(!(px>0)||Math.abs(px-p0)<1e-9)return row;
  const f=px/p0,sc=(v,m)=>{if(v===null||v===undefined||v==='')return v;const n=Number(v);return Number.isFinite(n)?(m?n*f:n/f):v};
  const o={...row,preco_referencia:px,pl:sc(row.pl,1),pvp:sc(row.pvp,1),valor_mercado_brl:sc(row.valor_mercado_brl,1)};
  if('preco' in row)o.preco=px;
  if('dividend_yield' in row)o.dividend_yield=sc(row.dividend_yield,0);
  if('dy' in row)o.dy=sc(row.dy,0);
  return o;
 }
 // v1652: Selic, IPCA 12 m e juro real do módulo central (mesmo número em todas as telas).
 function macroUnico1652(macro){
  const D=dd1652(),M=D?.macro,fin=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
  const b=macro?.brasil||{};
  if(!M?.valor){
   const selic=fin(b.selic_meta?.valor),ipca=fin(b.ipca_12m?.valor); // v1699: sem taxa oficial não há número inventado
   const ntnb=fin(b.ntnb_real?.valor??b.ntnb_real);
   return {selic,ipca,juroReal:ntnb??fin(b.juro_real_expost)??(selic!=null&&ipca!=null?selic-ipca:null),central:false};
  }
  const selic=fin(M.valor('selic'))??fin(b.selic_meta?.valor),ipca=fin(M.valor('ipca12'))??fin(b.ipca_12m?.valor);
  let ntnb=null;try{ntnb=fin(M.ntnb?.()?.v)}catch{}ntnb=ntnb??fin(b.ntnb_real?.valor??b.ntnb_real);
  let jr=null;try{jr=fin(M.juroReal?.()?.v)}catch{}
  if(jr==null&&selic!=null&&ipca!=null)jr=Math.round((((1+selic/100)/(1+ipca/100))-1)*10000)/100;
  return {selic,ipca,juroReal:ntnb??jr,central:true};
 }
 const weights={
  /* v1754 — nota única, com a ficha inteira da empresa: oito pilares de peso igual (pedido do dono: a seleção usa todos os dados).
   * Peso igual de propósito: nenhum foi escolhido para agradar o teste. Comparação com a nota de seis pilares em scripts/comparar-notas.mjs. */
  BR:[{id:'qualidade',name:'Qualidade',weight:12.5,fields:['roe','roic','roce','roa','margem_bruta','margem_ebitda','margem_ebit','margem_liquida','giro_ativo']},
      {id:'valuation',name:'Valuation',weight:12.5,fields:['pl','ev_ebitda','ev_ebit','pvp','p_receita']},
      {id:'caixa',name:'Caixa',weight:12.5,opcional:true,fields:['conversao_caixa','fcf_yield']},
      {id:'solidez',name:'Solidez',weight:12.5,opcional:true,fields:['div_liq_ebitda','div_liq_pl','liq_corrente','pl_ativo']},
      {id:'crescimento',name:'Crescimento',weight:12.5,opcional:true,fields:['cresc_receita_12m','cresc_lucro_12m','cagr5_receita','cagr5_lucro']},
      {id:'estabilidade',name:'Estabilidade',weight:12.5,opcional:true,fields:['volatilidade_12m']},
      {id:'dividendos',name:'Dividendos',weight:12.5,fields:['dividendo_pago']}, /* v1751: o pago, o mesmo do teste histórico (scripts/backtest-nota-carteira.mjs) */
      {id:'momentum',name:'Momentum',weight:12.5,fields:['momentum_12_1']}],
  US:[{id:'qualidade',name:'Crescimento e qualidade',weight:30,fields:['roic','roe','fcf_margin','eps_growth_yoy','revenue_growth_yoy']},
      {id:'valuation',name:'Valuation',weight:30,fields:['forward_pe','peg_ratio','ev_fcf']},
      {id:'momentum',name:'Momentum e tendência',weight:25,fields:['momentum_12_1','dist_mm200_pct']},
      {id:'retorno',name:'Retorno ao acionista',weight:15,fields:['total_shareholder_yield','dividend_yield','payout_implicito']}]
 };
 // Subtipos bancários/seguradores confirmados por classificação explícita ou razão social.
 // 'Finance' isolado inclui REITs/corretoras; não aplicar regra setorial sem evidência.
 const BANK_INSURER_TICKER_RX=/^(?:ITUB|BBAS|BBDC|SANB|BPAC|ITSA|BBSE|CXSE|PSSA|IRBR|WIZC|ABCB|BRSR|BMGB|BPAN|PINE|BNBR|BEES|BGIP|BSLI|SULA)\d{1,2}$|^(?:JPM|BAC|WFC|C|GS|MS|USB|PNC|TFC|COF|BK|STT|CB|PGR|ALL|TRV|MET|PRU|AIG|AFL|HIG|CINF|ACGL|BRO|AJG|MMC|AON|NU)$/i;
 function financialSubtype(row){
  if(!row)return false;
  const tk=String(row.ticker||row.tk||row.symbol||'').trim().toUpperCase();
  if(tk&&BANK_INSURER_TICKER_RX.test(tk))return true;
  const setor=String(row.setor||row.sector||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  const detail=(String(row.segmento||row.industry||'')+' '+String(row.empresa||row.company_name||row.nome||'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(/^(?:bancos?|seguros?|seguradoras?|previdencia\s+e\s+seguros|intermediarios\s+financeiros|bancos\s*&\s*seguros)$/i.test(setor))return true;
  if(!/^(?:finance|financeiro|financials|financial\s+services|servicos\s+financeiros|intermediarios\s+financeiros|previdencia\s+e\s+seguros)$/i.test(setor))return false;
  return /(?:\bbanc(?:o|os|orp)?\b|\bunibanco\b|\bitau\b|\bbradesco\b|\bsantander\b|\bbtg\s+pactual\b|\bbanrisul\b|\bporto\s+seguro\b|\bcaixa\s+seguridade\b|\bbb\s+seguridade\b|\birb\b|\bsulamerica\b|\bbank(?:ing|s)?\b|\bsegur(?:o|os|adora|adoras|idade)?\b|\bresseguros?\b|\binsur(?:ance|er|ers)?\b|\bfinancial\s+holdings?\b|\bholdings?\s+financeiras?\b|\bbco\b|\bjpmorgan\b|\bmorgan\s+stanley\b|\bgoldman\s+sachs\b|\bwells\s+fargo\b|\bcitigroup\b|\bcapital\s+one\b|\bpnc\s+financial\b|\bchubb\b|\bprogressive\s+corporation\b|\ballstate\s+corporation\b|\btravelers\s+companies\b)/i.test(detail);
 }
 const financeWeights={
  BR:[{id:'qualidade',name:'Qualidade financeira',weight:15,fields:['roe','roa']},
      {id:'valuation',name:'Valuation financeiro',weight:15,fields:['pl','pvp']},
      {id:'solidez',name:'Solidez',weight:14,opcional:true,fields:['pl_ativo']},
      {id:'crescimento',name:'Crescimento',weight:14,opcional:true,fields:['cresc_lucro_12m','cagr5_lucro']},
      {id:'estabilidade',name:'Estabilidade',weight:14,opcional:true,fields:['volatilidade_12m']},
      {id:'dividendos',name:'Dividendos',weight:14,fields:['dividendo_pago']},
      {id:'momentum',name:'Momentum',weight:14,fields:['momentum_12_1']}],
  US:[{id:'qualidade',name:'Qualidade financeira',weight:30,fields:['roe']},
      {id:'valuation',name:'Valuation financeiro',weight:30,fields:['forward_pe','pvp']},
      {id:'momentum',name:'Momentum e tendência',weight:25,fields:['momentum_12_1','dist_mm200_pct']},
      {id:'retorno',name:'Retorno ao acionista',weight:15,fields:['dividend_yield','payout_implicito']}]
 };
 const groupsFor=(m,row)=>financialSubtype(row)?financeWeights[m]:weights[m];
 const defs={
  roe:['ROE','%', 'Retorno sobre patrimônio; valores negativos exigem contexto'],
  roic:['ROIC','%', 'Retorno sobre capital investido'],
  pl:['P/L','x','Múltiplo histórico; não representa preço-alvo'],
  pvp:['P/VP','x','Preço sobre valor patrimonial. Em bancos, exigir período e fonte do patrimônio'],
  ev_ebitda:['EV/EBITDA','x','Múltiplo de valor da firma'],
  fcf_yield:['FCF Yield','%', 'Fluxo de caixa livre / valor de mercado'],
  dividend_yield:['Dividend Yield','%', 'Dividendo histórico; não garante pagamento futuro'],
  dividendo_pago:['Dividendo pago','%', 'Pago em 12 meses pelo fluxo de caixa; sem ele, vale o anunciado. Não garante pagamento futuro'],
  payout_implicito:['Payout','%', 'Parcela estimada do lucro distribuída'],
  momentum_12_1:['Momentum 12-1','%', 'Retorno de 12 meses excluindo o mês mais recente'],
  margem_liquida:['Margem líquida','%','Lucro do controlador sobre a receita, 12 meses'],
  conversao_caixa:['Caixa ÷ lucro','x','Quanto do lucro virou caixa nas operações; empresa com prejuízo recebe zero'],
  volatilidade_12m:['Oscilação 12 meses','%','Quanto o preço balança por ano; quanto menor, mais estável'],
  dist_mm200_pct:['Distância MM200','%','Variação do preço em relação à média móvel de 200 sessões'],
  revenue_growth_yoy:['Crescimento de receita','%','Variação de receita anual'],
  eps_growth_yoy:['Crescimento EPS','%', 'Variação anual de lucro por ação'],
  fcf_margin:['Margem de FCF','%', 'Fluxo de caixa livre / receita'],
  forward_pe:['Forward P/E','x','P/L projetado; estimativa sujeita a revisão'],
  peg_ratio:['PEG','x','Preço/lucro ajustado à taxa de crescimento'],
  ev_fcf:['EV/FCF','x','Valor da firma / fluxo de caixa livre'],
  short_interest_pct:['Short interest','%', 'Parcela vendida a descoberto; fonte pode estar indisponível'],
  total_shareholder_yield:['Total Yield','%', 'Dividendos pagos + recompras − emissões de ações (10-K SEC) ÷ valor de mercado'],
  buyback_yield:['Buyback Yield','%', 'Recompras sobre valor de mercado; conferir se é bruto ou líquido'],
  net_debt_ebitda:['Dívida líq./EBITDA','x','A dívida exige comparação com o setor'],
  roa:['ROA','%','Lucro sobre tudo que a empresa tem'],roce:['ROCE','%','Lucro operacional sobre o capital de longo prazo'],
  margem_bruta:['Margem bruta','%','Sobra da venda depois do custo do produto'],margem_ebitda:['Margem EBITDA','%','Geração operacional sobre a receita, 12 meses'],margem_ebit:['Margem EBIT','%','Lucro da operação sobre a receita, 12 meses'],
  giro_ativo:['Giro do ativo','x','Receita de 12 meses sobre o ativo'],ev_ebit:['EV/EBIT','x','Valor da firma sobre o lucro operacional'],p_receita:['P/Receita','x','Preço sobre a receita por ação'],
  div_liq_ebitda:['Dívida líq./EBITDA','x','Anos de geração operacional para pagar a dívida'],div_liq_pl:['Dívida líq./patrimônio','x','Dívida sem o caixa sobre o patrimônio'],liq_corrente:['Liquidez corrente','x','Ativo sobre passivo de até um ano'],pl_ativo:['Patrimônio/ativos','x','Quanto da empresa é dos sócios'],
  cresc_receita_12m:['Receita 12 meses','%','Contra os 12 meses anteriores'],cresc_lucro_12m:['Lucro 12 meses','%','Contra os 12 meses anteriores'],cagr5_receita:['Receita em 5 anos','%','Média por ano, balanços anuais'],cagr5_lucro:['Lucro em 5 anos','%','Média por ano, balanços anuais']
 };
 const allRequired=(m,row)=>[...new Set(groupsFor(m,row).flatMap(g=>g.fields))];
 function isVal(v){return v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))}
 function value(row,k){if(!row)return null;if(k==='dividendo_pago'&&!isVal(row[k]))k='dividend_yield';const v=isVal(row[k])?Number(row[k]):null;
  if(k==='payout_implicito'&&(v===null||v===0)&&isVal(row.dividend_yield)&&Number(row.dividend_yield)>0&&isVal(row.pl)&&Number(row.pl)>0)
  return Number(row.dividend_yield)*Number(row.pl);
  return v}
 function clamp(n){return Math.max(0,Math.min(100,n))}
 // v1425 (auditoria 360): na escala invertida (múltiplos: P/L, P/VP, EV/EBITDA, forward P/E, PEG, EV/FCF) valor ≤ 0
 // significa prejuízo, PL negativo ou EBITDA negativo. Antes virava nota 100 ("o mais barato possível"); agora é 0.
 function scale(v,lo,hi,inv=false){return v==null?null:(inv?(v<=0?0:100-clamp((v-lo)/(hi-lo)*100)):clamp((v-lo)/(hi-lo)*100))}
 function avg(vs){const a=vs.filter(x=>x!==null);return a.length?a.reduce((a,b)=>a+b,0)/a.length:null}
 function blendValuationBR(base,row){
  if(base===null)return null;
  const val=valuationBR(row);
  return val.scoreActive?base*.8+val.scoreValuation*.2:base;
 }
 function item(m,row){
  const perde=value(row,'roe')!==null&&value(row,'roe')<0,plBR=()=>perde&&value(row,'pl')===null?0:scale(value(row,'pl'),4,30,true),estavel=()=>value(row,'volatilidade_12m')===null?null:100-scale(value(row,'volatilidade_12m'),18,70);
  const v=k=>value(row,k);
  if(financialSubtype(row)){
   if(m==='BR')return [
    avg([scale(v('roe'),0,30),scale(v('roa'),0,3)]),
    blendValuationBR(avg([plBR(),scale(v('pvp'),.6,3,true)]),row),
    scale(v('pl_ativo'),.04,.14),
    avg([scale(v('cresc_lucro_12m'),-30,50),scale(v('cagr5_lucro'),-10,30)]),
    estavel(),
    scale(v('dividendo_pago'),0,10),
    scale(v('momentum_12_1'),-30,50)
   ];
   return [
    scale(v('roe'),5,25),
    avg([scale(v('forward_pe'),8,40,true),scale(v('pvp'),.6,3,true)]),
    avg([scale(v('momentum_12_1'),-30,50),scale(v('dist_mm200_pct'),-35,35)]),
    avg([scale(v('dividend_yield'),0,12),
      v('payout_implicito')===null?null:(v('payout_implicito')>=20&&v('payout_implicito')<=80?90:25)])
   ];
  }
  if(m==='BR')return [
   avg([scale(v('roe'),0,30),scale(v('roic'),0,25),scale(v('roce'),0,30),scale(v('roa'),0,12),scale(v('margem_liquida'),0,25),scale(v('margem_ebit'),0,30),scale(v('margem_ebitda'),0,40),scale(v('margem_bruta'),10,60),scale(v('giro_ativo'),.1,1.2)]),
   blendValuationBR(avg([plBR(),scale(v('ev_ebitda'),3,18,true),scale(v('ev_ebit'),4,25,true),scale(v('pvp'),.5,4,true),scale(v('p_receita'),.2,4,true)]),row),
   perde?0:avg([scale(v('conversao_caixa'),.2,1.5),v('fcf_yield')===null||Math.abs(v('fcf_yield'))>50?null:scale(v('fcf_yield'),0,15)]),
   avg([v('div_liq_ebitda')===null?null:100-scale(v('div_liq_ebitda'),0,4),v('div_liq_pl')===null?null:100-scale(v('div_liq_pl'),0,1.5),scale(v('liq_corrente'),.7,2.2),scale(v('pl_ativo'),.15,.65)]),
   avg([scale(v('cresc_receita_12m'),-10,25),scale(v('cresc_lucro_12m'),-30,50),scale(v('cagr5_receita'),-5,20),scale(v('cagr5_lucro'),-10,30)]),
   estavel(),
   scale(v('dividendo_pago'),0,10),
   scale(v('momentum_12_1'),-30,50)
  ];
  return [
   avg([scale(v('roic'),5,22),scale(v('roe'),5,25),scale(v('fcf_margin'),0,30),scale(v('eps_growth_yoy'),-10,35),scale(v('revenue_growth_yoy'),-10,35)]),
   avg([scale(v('forward_pe'),8,40,true),scale(v('peg_ratio'),.7,3,true),scale(v('ev_fcf'),5,35,true)]),
   avg([scale(v('momentum_12_1'),-30,50),scale(v('dist_mm200_pct'),-35,35)]),
   // v858: com Total Yield do SEC (dividendos + recompras líquidas), ele substitui o DY isolado — nos EUA
   // a maior parte do caixa devolvido sai por recompras. Sem ele, mantém a fórmula anterior.
   avg([v('total_shareholder_yield')!==null?scale(v('total_shareholder_yield'),0,10):scale(v('dividend_yield'),0,12),v('payout_implicito')===null?null:(v('payout_implicito')>=0&&v('payout_implicito')<=80?90:25)])
  ];
 }
 function age(date,now=Date.now()){
  if(!date)return null;const d=Date.parse(date);return Number.isFinite(d)?Math.max(0,Math.floor((now-d)/86400000)):null;
 }
 // v778 — flags conservadoras. Não altera o score SQL/JS nem infere qualidade de uma fonte secundária.
 function qualityFlags(m,row){
  const flags=[],numeric=k=>value(row,k);
  for(const k of ['pl','pvp','ev_ebitda','forward_pe','peg_ratio','ev_fcf']){
   const n=numeric(k);if(n!==null&&n<=0)flags.push('Múltiplo '+k+' não positivo: nota exige revisão.');
  }
  const dy=numeric('dividend_yield'),payout=numeric('payout_implicito');
  if(dy!==null&&(dy<0||dy>20))flags.push('Dividend Yield fora de 0–20%: verificar evento não recorrente.');
  if(payout!==null&&(payout<0||payout>120))flags.push('Payout fora de 0–120%: lucro/provento não comparável.');
  // v858: nos EUA, ROE acima de 100% com ROIC normal costuma vir de patrimônio encolhido por recompras
  // (ex.: Apple, McDonald's); continua como alerta, mas não bloqueia a nota.
  const roicOk=m==='US'&&numeric('roic')!==null&&numeric('roic')>0&&numeric('roic')<=100;
  for(const k of ['roe','roic']){const n=numeric(k);if(n!==null&&(n< -100||n>100)&&!(k==='roe'&&n>100&&roicOk))flags.push(k.toUpperCase()+' extremo: conferir patrimônio/capital e escala.');}
  if(m==='US')for(const k of ['revenue_growth_yoy','eps_growth_yoy']){
   const n=numeric(k);if(n!==null&&(n< -100||n>1000))flags.push(k+' extremo: conferir base anual/extraordinários.');
  }
  return flags;
 }

 // v784: auditoria matemática de fatos XBRL. Nunca confundir existência de accession
 // com validação numérica de indicadores (ausência => N/D/sem selo).
 function auditLineage(row,asOf=new Date().toISOString().slice(0,10)){
  const allowed=/^\d{4}-\d{2}-\d{2}$/,accn=/^\d{10}-\d{2}-\d{6}$/,
   today=allowed.test(asOf)?asOf:new Date().toISOString().slice(0,10),
   data=row?.linhagem_indicadores&&typeof row.linhagem_indicadores==='object'?row.linhagem_indicadores:{};
  const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
  const valid=x=>x&&accn.test(String(x.documento_id||''))&&
   allowed.test(String(x.competencia||''))&&x.competencia<=today&&
   allowed.test(String(x.publicado_em||''))&&x.publicado_em>=x.competencia&&x.publicado_em<=today&&
   allowed.test(String(x.periodo_inicio||''))&&x.periodo_inicio<x.competencia&&
   ['us-gaap','ifrs-full'].includes(x.namespace)&&
   typeof x.codigo_xbrl==='string'&&x.codigo_xbrl.length>0&&
   /^(USD|EUR|CAD|GBP|BRL|CHF|JPY)(\/shares)?$/.test(String(x.unidade||''))&&
   typeof x.valor_reportado==='number'&&Number.isFinite(x.valor_reportado);
  const out={checked:0,verified:[],missing:[],conflicts:[],statuses:{}};
  for(const key of ['revenue_growth_yoy','eps_growth_yoy','fcf_margin']){
   const v=row?.[key],required=typeof v==='number'&&Number.isFinite(v);
   if(!required)continue;
   if(key==='fcf_margin'&&row.fiscal?.of){out.checked++;out.verified.push(key);out.statuses[key]='ficha SEC de 12 meses';continue} // v1702: conta refeita com o 10-K e o 10-Q pelo Fiscal
   const rows=Array.isArray(data[key])?data[key]:[];
   if(!rows.length){out.missing.push(key);out.statuses[key]='sem prova';continue}
   out.checked++;let computed=null,ok=false;
   if(rows.every(valid)){
    const ns=rows[0].namespace,unit=rows[0].unidade;
    if(key==='revenue_growth_yoy'||key==='eps_growth_yoy'){
     const sorted=[...rows].sort((a,b)=>b.competencia.localeCompare(a.competencia));
     const [cur,prior]=sorted;
     const span=x=>days(x.competencia,x.periodo_inicio);
     if(sorted.length>=2&&sorted.every(x=>x.namespace===ns&&x.unidade===unit&&
      x.codigo_xbrl===cur.codigo_xbrl)&&
      span(cur)>=330&&span(cur)<=390&&span(prior)>=330&&span(prior)<=390&&
      days(cur.competencia,prior.competencia)>=320&&days(cur.competencia,prior.competencia)<=410&&
      prior.valor_reportado>0){
      computed=(cur.valor_reportado/prior.valor_reportado-1)*100;
     }
    }else{
     const cfo=rows.find(x=>/NetCashProvidedByUsedInOperatingActivities|CashFlowsFromUsedInOperatingActivities/.test(x.codigo_xbrl));
     const capex=rows.find(x=>/PaymentsToAcquirePropertyPlantAndEquipment|PaymentsToAcquireProductiveAssets|PaymentsForCapitalImprovements|PaymentsToAcquireOilAndGasProperty|PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities/.test(x.codigo_xbrl));
     const rev=rows.find(x=>/Revenues|RevenueFrom|SalesRevenueNet/.test(x.codigo_xbrl));
     const same=(a,b)=>a&&b&&a.documento_id===b.documento_id&&
      a.competencia===b.competencia&&a.periodo_inicio===b.periodo_inicio&&
      a.namespace===b.namespace&&a.unidade===b.unidade;
     if(cfo&&capex&&rev&&same(cfo,capex)&&same(cfo,rev)&&
      capex.valor_reportado>=0&&rev.valor_reportado>0&&
      days(cfo.competencia,cfo.periodo_inicio)>=330&&days(cfo.competencia,cfo.periodo_inicio)<=390)
      computed=(cfo.valor_reportado-capex.valor_reportado)/rev.valor_reportado*100;
    }
    ok=computed!==null&&Number.isFinite(computed)&&Math.abs(computed-v)<=0.15;
   }
   if(ok){out.verified.push(key);out.statuses[key]='verificado'}
   else{out.conflicts.push(key);out.statuses[key]='inconsistente'}
  }
  out.complete=out.checked===out.verified.length&&out.missing.length===0&&out.conflicts.length===0;
  return out;
 }


 // v796: sem provas CVM independentes, preços-teto não entram em ranking homologado.
 function auditValuationEvidenceBR(row,asOf=new Date().toISOString().slice(0,10)){
  const model=String(row?.score_model_version||'');
  const required=/^v2\.2(?:-fin)?-val$/.test(model)||row?.valuation_insumos_conferidos===true;
  const out={required,complete:!required,missing:[],invalid:[]};
  if(!required)return out;
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
   Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const today=validDate(asOf)?asOf:new Date().toISOString().slice(0,10);
  const proofs=row?.valuation_evidencias&&typeof row.valuation_evidencias==='object'?row.valuation_evidencias:{};
  const official=doc=>doc&&doc.fonte==='CVM'&&['DFP','ITR'].includes(doc.formulario)&&
   /^\d{1,18}$/.test(String(doc.documento_id||''))&&
   /^https:\/\/(?:dados\.cvm\.gov\.br|www\.rad\.cvm\.gov\.br)\//.test(String(doc.url||''))&&
   validDate(doc.competencia)&&validDate(doc.publicado_em)&&
   doc.competencia<=doc.publicado_em&&doc.publicado_em<=today;
  for(const key of ['proprio','bazin','bazinDinamico','graham']){
   const found=Array.isArray(proofs[key])?proofs[key]:proofs[key]?[proofs[key]]:[];
   if(!found.length){out.missing.push(key);continue}
   if(found.some(x=>!official(x))){out.invalid.push(key);continue}
   if(key==='bazinDinamico'){
    const years=found.map(x=>Number(x.ano));
    if(years.length<3||years.length>5||years.some(x=>!Number.isInteger(x)||x<2000||x>Number(today.slice(0,4)))||
     new Set(years).size!==years.length||
     !years.sort((a,b)=>b-a).every((v,i,a)=>i===0||a[i-1]-v===1))
     out.invalid.push(key+' (histórico anual 3–5 anos inválido)');
   }
  }
  out.complete=out.missing.length===0&&out.invalid.length===0;
  return out;
 }


 // v797: dimensão por ação, DPA/DY e múltiplos; não transforma divergência em dado inventado.
 function reconcileValuationBR(row){
  row=linhaUnica1652(row); // v1652: preço único e múltiplos refeitos juntos (DY×DPA e P/L×LPA seguem coerentes)
  const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>0?x:null;
  const price=num(row?.preco_referencia),issues=[],values=[],checks=[];
  const cmp=(name,actual,expected,limit)=>{
   if(actual===null||expected===null||expected<=0)return;
   const diff=Math.abs(actual-expected)/expected;
   checks.push(name);
   if(diff>limit)issues.push(name+': diferença '+Math.round(diff*100)+'% (conferir classe, data e ajustes)');
   values.push({name,differencePct:Math.round(diff*10000)/100});
  };
  if(price!==null){
   const shares=num(row?.total_acoes),cap=num(row?.valor_mercado_brl);
   cmp('Valor mercado / preço × ações',cap,shares===null?null:price*shares,.15);
   const dpa=num(row?.dpa_12m),dy=num(row?.dividend_yield);
   cmp('DY / DPA 12m',dy,dpa===null?null:100*dpa/price,.08);
   cmp('P/L / LPA',num(row?.pl),num(row?.lpa)===null?null:price/num(row.lpa),.18);
   cmp('P/VP / VPA',num(row?.pvp),num(row?.vpa)===null?null:price/num(row.vpa),.18);
  }
  return {checked:checks.length,comparisons:values,conflicts:issues,
   complete:checks.length>=2&&issues.length===0,
   note:'A data da cotação e a classe da ação precisam corresponder aos denominadores; margem relativa não certifica origem.'};
 }

 function diagnostics(market,row,now=Date.now(),medians=null){
  const m=market==='US'?'US':'BR',groups=groupsFor(m,row),vs=item(m,row),all=allRequired(m,row);
  const perde=m==='BR'&&value(row,'roe')!==null&&value(row,'roe')<0,tem=k=>value(row,k)!==null||perde&&(k==='pl'||k==='conversao_caixa'); // prejuízo: P/L e Caixa valem zero, não são falta de dado
  /* v1704: sem Caixa ou Estabilidade, os outros pilares dividem o peso; o peso mostrado é o que valeu na conta. */
  const nota=vs.every((x,i)=>x!==null||groups[i].opcional),peso=groups.reduce((t,g,i)=>t+(vs[i]===null?0:g.weight),0),pesoDe=(g,i)=>!nota||vs[i]===null||peso===100?g.weight:Math.round(g.weight/peso*1000)/10;
  const parts=groups.map((g,i)=>({id:g.id,name:g.name,weight:pesoDe(g,i),score:vs[i]===null?null:Math.round(vs[i]*10)/10,
    points:vs[i]===null?null:Math.round(vs[i]*(nota?g.weight/peso:g.weight/100)*100)/100,
    covered:g.fields.filter(tem).length,total:g.fields.length,
    missing:g.fields.filter(k=>!tem(k)).map(k=>defs[k]?.[0]||k),
    metrics:g.fields.map(k=>({key:k,label:defs[k]?.[0]||k,unit:defs[k]?.[1]||'',number:value(row,k),note:defs[k]?.[2]||''}))}));
  const model=nota?Math.round(vs.reduce((total,x,i)=>x===null?total:total+x*groups[i].weight/peso,0)*100)/100:null;
  const key=m==='BR'?'score_quant_br':'score_quant_us',official=value(row,key);
  const eligible=all.filter(tem).length;
  const coverage=all.length?Math.round(eligible/all.length*100):0;
  const diff=official!==null&&model!==null?Math.abs(official-model):null;
  const oldFund=age(row?.sec_facts_at||row?.fundamentais_em,now);
  const version=m==='BR'&&vs[1]!==null&&valuationBR(row).scoreActive?(financialSubtype(row)?'v4.0-fin-val':'v4.0-val'):financialSubtype(row)?(m==='BR'?'v4.0-fin':'us_v2.1-fin'):(m==='BR'?'v4.0':'us_v2.0');const expected=String(row?.score_model_version||'legado');
  const competence=row?.data_competencia_balanco||null;
  const oldTech=age(row?.tecnicos_em,now);
  const concerns=[],supports=[];
  if(official===null)concerns.push('Score indisponível: falta pelo menos um grupo de indicadores.');
  /* v1527: sem score salvo não há modelo antigo; o motivo real (grupo sem dado) já está na linha acima. */
  if(official!==null&&expected!==version)concerns.push('Modelo antigo ('+expected+'); aguardando recálculo '+version+'.');
  if(diff!==null&&diff>0.1)concerns.push('Score salvo diverge da fórmula '+version+' em '+diff.toFixed(2)+' ponto(s); recálculo necessário.');
  if(coverage<70)concerns.push('Cobertura dos critérios do score: '+coverage+'%; leitura ainda incompleta.');
  if(oldFund===null)concerns.push('Data de coleta dos fundamentos não identificada.');
  if(!competence)concerns.push('Competência contábil do balanço não validada na fonte primária.');
   const documentoConfirmado=!!(competence&&row?.documento_balanco_tipo&&row?.documento_balanco_id&&row?.documento_balanco_url&&row?.documento_balanco_publicado_em);
   if(!documentoConfirmado)concerns.push('Documento oficial SEC 10-K/10-Q ou CVM DFP/ITR não identificado.');
  if(oldFund!==null&&oldFund>180)concerns.push('Fundamentos com referência antiga: '+oldFund+' dias.');
  if(oldTech===null)concerns.push('Data de coleta dos indicadores técnicos não identificada.');
  if(oldTech!==null&&oldTech>10)concerns.push('Indicadores técnicos com referência antiga: '+oldTech+' dias.');
  if(value(row,'roe')!==null&&(value(row,'roe')<0||value(row,'roe')>80))concerns.push('ROE extremo/negativo: verificar patrimônio e eventos não recorrentes.');
  if(m==='US'&&value(row,'total_shareholder_yield')===null)concerns.push('Total Yield sem evidência suficiente de dividendos e recompras.');
  if(m==='BR'&&value(row,'dividend_yield')>0&&Number(row?.payout_implicito||0)===0&&value(row,'pl')>0)
   concerns.push('Payout estimado por Dividend Yield × P/L: confirmar proventos e lucro distribuível na DFP/ITR.');
  if(row?.dados_status==='catalogado')concerns.push('Ativo apenas catalogado: não há auditoria completa dos fundamentos.');
  for(const p of parts){
    if(p.score!==null&&p.score>=67&&p.covered>=1)supports.push(p.name+': '+p.points.toFixed(1).replace('.',',')+' de '+p.weight+' pontos.');
    if(p.score!==null&&p.score<=35)concerns.push(p.name+' abaixo do centro da escala interna ('+Math.round(p.score)+'/100).');
  }
  const subtype=financialSubtype(row);
  // Financeiro: ausência de múltiplos inaplicáveis não penaliza; sem P/VP comprovado, score permanece exploratório.
  if(subtype&&value(row,'pvp')===null)concerns.push('P/VP financeiro ausente ou não verificado: classificação exploratória, sem homologação.');
  const scoreAnomalias=qualityFlags(m,row);
  const valuationProof=m==='BR'?auditValuationEvidenceBR(row,new Date(now).toISOString().slice(0,10)):null;
  const valuationReconciliation=m==='BR'?reconcileValuationBR(row):null;
  const secXbrlIdentificado=m==='US'&&!!row?.sec_facts_at&&
   /^https:\/\/data\.sec\.gov\/api\/xbrl\/companyfacts\/CIK\d{10}\.json$/.test(String(row?.sec_source_url||''));
  if(m==='US'&&!secXbrlIdentificado)concerns.push('Origem XBRL SEC não identificada: score pode conter múltiplos de fonte secundária.');
   const lineage=m==='US'&&secXbrlIdentificado?auditLineage(row,new Date(now).toISOString().slice(0,10)):null;
   if(lineage?.missing.length)concerns.push('Linhagem SEC ausente para '+lineage.missing.map(k=>({revenue_growth_yoy:'crescimento da receita',eps_growth_yoy:'crescimento do lucro por ação',fcf_margin:'margem de caixa livre'})[k]||k).join(', ')+': sem selo de cálculo completo.');
   if(lineage?.conflicts.length)concerns.push('Divergência matemática SEC: '+lineage.conflicts.join(', ')+'.');
  if(scoreAnomalias.length)concerns.push(...scoreAnomalias);
  if(valuationProof?.required&&!valuationProof.complete)
   concerns.push('Preço justo com provas CVM incompletas: '+valuationProof.missing.concat(valuationProof.invalid).join(', ')+'.');
  if(valuationProof?.required&&(!valuationReconciliation.complete||valuationReconciliation.conflicts.length))
   concerns.push('Preços-teto sem conciliação entre ação, DY e múltiplos: '+valuationReconciliation.conflicts.join('; ')+'.');
  const verified=official!==null&&model!==null&&diff<=0.1&&expected===version&&coverage>=70&&documentoConfirmado&&
   (!subtype||value(row,'pvp')!==null)&&oldFund!==null&&oldFund<=180&&oldTech!==null&&oldTech<=10&&
    (!lineage||lineage.complete)&&(!valuationProof?.required||(valuationProof.complete&&valuationReconciliation.complete));
  const level=verified?'Cálculo confere':official!==null?'Exige conferência':'Incompleto';
  const med=(key)=>medians&&isVal(medians[key])?Number(medians[key]):null;
  const sector=String(row?.setor||row?.sector||'').toLowerCase();
  const signal=[];
  const roe=value(row,'roe'),roic=value(row,'roic'),pl=value(row,'pl'),dy=value(row,'dividend_yield'),momentum=value(row,'momentum_12_1');
  if(roic!==null&&med('roic')!==null)signal.push('ROIC de '+roic.toFixed(1)+'% ante mediana de '+med('roic').toFixed(1)+'%.');
  if(roe!==null&&med('roe')!==null)signal.push('ROE de '+roe.toFixed(1)+'% ante mediana de '+med('roe').toFixed(1)+'%.');
  if(dy!==null&&med('dy')!==null)signal.push('DY histórico de '+dy.toFixed(1)+'% ante mediana de '+med('dy').toFixed(1)+'%.');
  if(momentum!==null&&momentum<0)concerns.push('Momentum de '+momentum.toFixed(1).replace('.',',')+'%: preço abaixo do patamar de 12 meses, excluindo o mês recente.');
  if(!subtype&&value(row,'div_liq_ebitda')>3)concerns.push('Dívida líquida/EBITDA acima de 3x: avaliar cronograma de amortização e ciclo do setor.');
  if(!subtype&&value(row,'net_debt_ebitda')>3)concerns.push('Dívida líquida/EBITDA acima de 3x: avaliar caixa e vencimentos.');
  if(value(row,'payout_implicito')>90)concerns.push('Payout estimado acima de 90%: sustentabilidade dos dividendos depende de geração de caixa.');
  const profile=roic!==null&&roic>=15&&((pl!==null&&pl<12)||(value(row,'forward_pe')!==null&&value(row,'forward_pe')<15))?'Perfil qualidade + múltiplos reduzidos':
    roic!==null&&roic>=15?'Perfil rentabilidade de capital':dy!==null&&dy>=5?'Perfil de distribuição de resultados':'Perfil quantitativo misto';
  const description=profile+(momentum!==null?(momentum>=0?'; tendência de preço positiva.':'; tendência de preço fraca.'):'; tendência ainda sem dados suficientes.');
  return {ticker:String(row?.ticker||''),company:String(row?.empresa||row?.company_name||row?.ticker||''),market:m,
    score:official,modelScore:model,difference:diff,validated:verified,level,modelVersion:expected,expectedVersion:version,
    qualityFlags:scoreAnomalias,valuationAudit:m==='BR'?valuationBR(row):null,valuationEvidence:valuationProof,valuationReconciliation,lineageAudit:lineage,secXbrlIdentificado,provenanceLevel:m==='US'?(secXbrlIdentificado?'protocolo_mais_xbrl_parcial':'documento_sem_prova_xbrl'):(documentoConfirmado?'protocolo_cvm':'sem_documento'),
    competence,profile:description,
    coverage,parts,positives:[...signal,...supports].slice(0,3),risks:concerns.slice(0,6),
    missing:parts.flatMap(p=>p.missing),updated_at:row?.updated_at||null,
    fundamentals_at:row?.fundamentais_em||row?.sec_facts_at||null,
    technical_at:row?.tecnicos_em||null,
    source:String(row?.fonte_principal||'Fonte não informada'),
    sources:[row?.fonte_principal,row?.sec_source_url?'SEC/EDGAR':'',row?.finnhub_status==='verificado'?'Finnhub':''].filter(Boolean),
    interpretation:official===null?'Não é possível classificar esta empresa com o método completo.':
     official>=70?'O modelo atribui pontuação alta, mas isso não demonstra preço atrativo nem retorno futuro.':
     official>=45?'O resultado é intermediário: há fatores favoráveis e restrições que precisam ser analisados.':
     'O método atribui pontuação baixa aos indicadores disponíveis; não significa necessariamente que a ação cairá.'};
 }

 // v781: quatro metodologias independentes. v839: quando o dado documentado falta, usa a estimativa do
 // próprio snapshot (P/L, P/VP, DY, valor de mercado e cotação da mesma data) e marca o método como "estimado".
 // A nota (score) continua exigindo os insumos auditados; a estimativa serve só para o preço justo exibido.
 const finitePositive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0?x:null;
 /* v1436: fórmula de Graham numa fonte única para todo o app (Rankings, Análises, teses, avaliação histórica e recuperação de dados). */
 const grahamValor=(lpa,vpa)=>{const l=Number(lpa),v=Number(vpa);return Number.isFinite(l)&&Number.isFinite(v)&&l>0&&v>0?Math.sqrt(22.5*l*v):null};
 const grahamPorMultiplos=(preco,pl,pvp)=>{const p=Number(preco),a=Number(pl),b=Number(pvp);return Number.isFinite(p)&&p>0&&Number.isFinite(a)&&a>0&&Number.isFinite(b)&&b>0?grahamValor(p/a,p/b):null};
 const pctRatio=x=>typeof x!=='number'||!Number.isFinite(x)||x<0?null:x<=1?x:x<=100?x/100:null;
 // v1425 (auditoria 360): DY e payout implícito do snapshot vêm SEMPRE em % (0,7 = 0,7%). pctRatio tratava
 // valor ≤ 1 como fração e inflava o Bazin em até 100× (DY 1,0% virava 100%). Payout projetado e manual seguem aceitando fração (contrato v781).
 const pctCampo=x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>100?null:x/100;
 function dividendYears(input){
  if(!Array.isArray(input)||input.length<3)return null;
  const unique=new Set(),years=[];
  for(const item of input){
   const year=Number(item?.ano),dpa=Number(item?.dpa);
   if(!Number.isInteger(year)||year<1990||year>new Date().getFullYear()||
    unique.has(year)||!Number.isFinite(dpa)||dpa<0)return null;
   unique.add(year);
   years.push({year,dpa,extra:item?.extraordinario===true});
  }
  const selected=years.sort((a,b)=>b.year-a.year).slice(0,5);
  if(selected.length<3||selected.some((x,i)=>i&&selected[i-1].year-x.year!==1))return null;
  return selected;
 }
 function valuationBR(row={},options={}){
  row=linhaUnica1652(row); // v1652: margens pelo preço único (DiarioDados.px); fundamentos por ação não mudam
  const price=finitePositive(row.preco_referencia),yieldOwn=[.06,.07,.08].includes(options.yieldAceitavel)?options.yieldAceitavel:.07;
  const yieldDynamic=[.06,.07,.08].includes(options.yieldDinamico)?options.yieldDinamico:.06;
  const result={config:{yieldAceitavel:yieldOwn,yieldBazin:.06,yieldDinamico:yieldDynamic},
   methods:{proprio:null,bazin:null,bazinDinamico:null,graham:null},
   margins:{proprio:null,bazin:null,bazinDinamico:null,graham:null},
   reasons:{},source:'Snapshot fundamentalista local; fórmulas não inferem métricas ausentes',price};
  const lucroExplicito=finitePositive(row.lucro_projetado_brl),cap=finitePositive(row.valor_mercado_brl),
   plRef=finitePositive(row.pl),shares=finitePositive(row.total_acoes);
  // Valor de mercado / P/L é lucro TTM implícito, NÃO lucro futuro de consenso.
  const man=options.manual&&typeof options.manual==='object'?options.manual:{};
  const est=result.estimados={};
  const lucroManual=finitePositive(man.lucro);
  const lucro=lucroManual!==null?lucroManual:lucroExplicito!==null?lucroExplicito:
   cap!==null&&plRef!==null?(est.proprio=true,cap/plRef):null;
  result.lucroBase=lucroManual!==null?'lucro projetado seu ('+(man.fonte||'manual')+')':lucroExplicito!==null?'lucro projetado informado':
   lucro!==null?'lucro dos últimos 12 meses (valor de mercado ÷ P/L)':'N/D';
  const sharesUse=finitePositive(man.acoes)??shares??(cap!==null&&price!==null?(est.proprio=true,cap/price):null);
  const payoutMan=pctRatio(man.payout);
  const payout=payoutMan!==null&&payoutMan>0?payoutMan:pctRatio(row.payout_projetado??(row.valuation_insumos_conferidos===true?row.payout_medio_historico:null))??
   (pctCampo(row.payout_implicito)!==null?(est.proprio=true,pctCampo(row.payout_implicito)):null);
  if(lucroManual!==null&&finitePositive(man.acoes)!==null&&payoutMan!==null)delete est.proprio;
  const yManual=[.05,.06,.07,.08,.09,.1].includes(Number(man.yield))?Number(man.yield):null;
  if(yManual!==null)result.config.yieldAceitavel=yManual;
  if(lucro!==null&&sharesUse!==null&&payout!==null&&payout>0){
   result.methods.proprio=(lucro*payout/sharesUse)/(yManual??yieldOwn);
   result.insumosProprio={lucro,payout,acoes:sharesUse,yield:yManual??yieldOwn};
  }else result.reasons.proprio='Exige lucro projetado BRL, payout projetado e total de ações de mesma base/competência';
  // v1652: Bazin e Graham do motor único de preço justo (precoJustoAcao/dynamicValuationBR), para a tabela do
  // Screener ("Preço teto"), o gráfico da ficha e os Rankings mostrarem o mesmo número. "Próprio" continua daqui.
  const dvU=dynamicValuationBR(row,options.macro||globalThis.DiarioMacroFiscal||{},{});
  const bancoU=typeof options.isBanco==='boolean'?options.isBanco:!!(financialSubtype(row)||/^bancos/.test(String(sectorProfile(row)?.id||'')));
  result.config.yieldBazin=dvU.yieldBazinPct>0?dvU.yieldBazinPct/100:.06;
  const dyR=pctCampo(row.dividend_yield);
  if(price!==null&&dyR!==null&&dyR>0)est.bazin=true;
  if(dvU.bazinDin!=null&&Number.isFinite(dvU.bazinDin)&&dvU.bazinDin>0)result.methods.bazin=dvU.bazinDin;
  else result.reasons.bazin='Exige DPA acumulado 12 meses ajustado a eventos corporativos';
  const certifiedAvg=finitePositive(row.dpa_media_consistente_5a);
  const history=dividendYears(row.dividendos_anuais);
  if(certifiedAvg!==null&&row.valuation_insumos_conferidos===true)
   result.methods.bazinDinamico=certifiedAvg/yieldDynamic;
  else if(history){
   const normal=history.filter(x=>!x.extra).map(x=>x.dpa).sort((a,b)=>a-b);
   const median=normal.length?normal[Math.floor(normal.length/2)]:null;
   const adjusted=history.map(x=>
    x.extra||median>0&&x.dpa>median*2?null:x.dpa);
   // Dividendo extraordinário explícito não significa ausência do ano: rejeitar histórico
   // se restarem menos de três observações independentes; preservar anos de zero dividendo.
   const remaining=adjusted.filter(x=>x!==null);
   if(remaining.length>=3&&remaining.some(x=>x>0))
    result.methods.bazinDinamico=remaining.reduce((a,b)=>a+b,0)/remaining.length/yieldDynamic;
   else result.reasons.bazinDinamico='Menos de três anos recorrentes após exclusão de extraordinários';
  }else result.reasons.bazinDinamico='Exige histórico documentado de 3 a 5 anos consecutivos de DPA';
  const pvpRef=finitePositive(row.pvp);
  if(price!==null&&(plRef!==null||pvpRef!==null))est.graham=true;
  if(bancoU)result.reasons.graham='Bancos e seguradoras não usam Graham (P/VP justificado e dividendos)';
  else if(dvU.graham!=null&&Number.isFinite(dvU.graham)&&dvU.graham>0)result.methods.graham=dvU.graham;
  else result.reasons.graham='Graham requer LPA e VPA positivos da mesma classe da ação';
  for(const [key,fair]of Object.entries(result.methods)){
   if(fair!==null&&(!Number.isFinite(fair)||fair<=0)){
    result.methods[key]=null;result.reasons[key]='Resultado numérico inválido';continue;
   }
   if(fair!==null&&price!==null)result.margins[key]=(fair-price)/fair*100;
  }
  if(price===null)result.reasons.cotacao='Cotação positiva com data não fornecida';
  const margins=Object.values(result.margins),verified=row.valuation_insumos_conferidos===true&&
   finitePositive(row.dpa_media_consistente_5a)!==null;
  result.compositeMargin=verified&&margins.length===4&&margins.every(Number.isFinite)?
   margins.reduce((a,b)=>a+b,0)/4:null;
  result.scoreValuation=result.compositeMargin===null?null:
   Math.max(0,Math.min(100,50+result.compositeMargin));
  result.scoreActive=result.scoreValuation!==null;
  if(!verified)result.reasons.score='Nota atual preservada: insumos e média anual de DPA ainda não auditados';
  else if(!result.scoreActive)result.reasons.score='Nota atual preservada: falta pelo menos uma fórmula comprovada';
  return result;
 }

 /* v1182: Motor de Inteligência Setorial (régua dura de analista sênior).
  * Classifica cada ativo em 8 perfis econômicos reais com teto de alavancagem, exigência de caixa,
  * margem de segurança mínima, sensibilidade macro (Selic/Juro Real/Dólar) e detector de Value Trap. */
 const SECTOR_PROFILES=Object.freeze({
  bancos_seguros:Object.freeze({
   id:'bancos_seguros',nome:'Bancos & Seguros',risco:'baixo',riscoNivel:1,riscoRotulo:'Risco Estrutural Baixo',
   maxNaCarteira:3,limiteDivida:null,margemSegurancaMin:15,minSaude:3.0,minFScore:5,
   sensibilidadeJuros:'positiva_controlada',sensibilidadeDolar:'neutra',
   valuationPreferido:['pvp_roe','bazin','graham'],exigeFcfPositivo:false,alertaCiclo:false,bloqueioJuroAlto:false,penalidadeScore:0,
   resumo:'Avaliar por ROE, P/VP, solvência e inadimplência; DL/EBITDA não se aplica.'
  }),
  utilities_perenes:Object.freeze({
   id:'utilities_perenes',nome:'Utilities & Perenes',risco:'baixo',riscoNivel:1,riscoRotulo:'Risco Estrutural Baixo',
   maxNaCarteira:3,limiteDivida:3.5,margemSegurancaMin:15,minSaude:3.0,minFScore:5,
   sensibilidadeJuros:'moderada_negativa',sensibilidadeDolar:'neutra',
   valuationPreferido:['bazin_dinamico','ev_ebitda','proprio'],exigeFcfPositivo:false,alertaCiclo:false,bloqueioJuroAlto:false,penalidadeScore:0,
   resumo:'Receita previsível e contratos indexados; tolera DL/EBITDA até 3,5x com foco em DY real e EV/EBITDA.'
  }),
  saude_nao_ciclico:Object.freeze({
   id:'saude_nao_ciclico',nome:'Saúde & Consumo Não-Cíclico',risco:'moderado',riscoNivel:2,riscoRotulo:'Risco Estrutural Moderado',
   maxNaCarteira:2,limiteDivida:2.5,margemSegurancaMin:20,minSaude:3.2,minFScore:5,
   sensibilidadeJuros:'moderada_negativa',sensibilidadeDolar:'neutra',
   valuationPreferido:['graham','ev_ebitda','fcf'],exigeFcfPositivo:true,alertaCiclo:false,bloqueioJuroAlto:false,penalidadeScore:0,
   resumo:'Demanda resiliente; exigir ROIC consistente, conversão de caixa e DL/EBITDA <= 2,5x.'
  }),
  industria_bens_capital:Object.freeze({
   id:'industria_bens_capital',nome:'Indústria & Bens de Capital',risco:'moderado',riscoNivel:2,riscoRotulo:'Risco Estrutural Moderado',
   maxNaCarteira:2,limiteDivida:2.2,margemSegurancaMin:22,minSaude:3.2,minFScore:6,
   sensibilidadeJuros:'moderada_negativa',sensibilidadeDolar:'positiva',
   valuationPreferido:['ev_ebitda','peg','graham'],exigeFcfPositivo:true,alertaCiclo:false,bloqueioJuroAlto:false,penalidadeScore:0,
   resumo:'Foco em ROIC, margens operacionais, geração de caixa e disciplina de capital (DL/EBITDA <= 2,2x).'
  }),
  commodities_ciclicas:Object.freeze({
   id:'commodities_ciclicas',nome:'Commodities Cíclicas',risco:'alto',riscoNivel:3,riscoRotulo:'Risco Estrutural Alto (Cíclico)',
   maxNaCarteira:2,limiteDivida:2.0,margemSegurancaMin:30,minSaude:3.3,minFScore:6,
   sensibilidadeJuros:'baixa',sensibilidadeDolar:'positiva',
   valuationPreferido:['ev_ebitda','fcf'],exigeFcfPositivo:true,alertaCiclo:true,bloqueioJuroAlto:false,penalidadeScore:-4,
   resumo:'Preço do produto dita o lucro: P/L muito baixo pode ser topo de ciclo. Exigir FCF forte e DL/EBITDA <= 2,0x.'
  }),
  tech_software:Object.freeze({
   id:'tech_software',nome:'Tech & Software',risco:'alto',riscoNivel:3,riscoRotulo:'Risco Estrutural Alto',
   maxNaCarteira:2,limiteDivida:1.5,margemSegurancaMin:25,minSaude:3.3,minFScore:6,
   sensibilidadeJuros:'alta_negativa',sensibilidadeDolar:'neutra',
   valuationPreferido:['peg','ev_fcf'],exigeFcfPositivo:true,alertaCiclo:false,bloqueioJuroAlto:false,penalidadeScore:-2,
   resumo:'Avaliar por crescimento rentável, margem de FCF e PEG; exige caixa líquido ou DL/EBITDA <= 1,5x.'
  }),
  varejo_consumo_ciclico:Object.freeze({
   id:'varejo_consumo_ciclico',nome:'Varejo & Consumo Cíclico',risco:'muito_alto',riscoNivel:4,riscoRotulo:'Risco Estrutural Muito Alto',
   maxNaCarteira:1,limiteDivida:1.5,margemSegurancaMin:35,minSaude:3.6,minFScore:7,
   sensibilidadeJuros:'extrema_negativa',sensibilidadeDolar:'negativa',
   valuationPreferido:['fcf','ev_ebitda'],exigeFcfPositivo:true,alertaCiclo:true,bloqueioJuroAlto:true,penalidadeScore:-10,
   resumo:'Margem comprimida, guerra de preço, risco de estoque e alta sensibilidade à Selic. Régua dura: DL/EBITDA <= 1,5x, FCF positivo e margem >= 35%.'
  }),
  construcao_aereas_educacao:Object.freeze({
   id:'construcao_aereas_educacao',nome:'Construção, Aéreas & Educação',risco:'muito_alto',riscoNivel:4,riscoRotulo:'Risco Estrutural Muito Alto',
   maxNaCarteira:1,limiteDivida:1.5,margemSegurancaMin:35,minSaude:3.6,minFScore:7,
   sensibilidadeJuros:'extrema_negativa',sensibilidadeDolar:'negativa',
   valuationPreferido:['fcf','pvp'],exigeFcfPositivo:true,alertaCiclo:true,bloqueioJuroAlto:true,penalidadeScore:-10,
   resumo:'Alta alavancagem operacional e dependência de crédito/juros. Régua dura: DL/EBITDA <= 1,5x, FCF positivo e margem >= 35%.'
  }),
  outros:Object.freeze({
   id:'outros',nome:'Diversos',risco:'moderado',riscoNivel:2,riscoRotulo:'Risco Estrutural Moderado',
   maxNaCarteira:2,limiteDivida:2.2,margemSegurancaMin:25,minSaude:3.2,minFScore:6,
   sensibilidadeJuros:'moderada_negativa',sensibilidadeDolar:'neutra',
   valuationPreferido:['graham','ev_ebitda'],exigeFcfPositivo:true,alertaCiclo:false,bloqueioJuroAlto:false,penalidadeScore:-2,
   resumo:'Exigir geração de caixa, balanço conservador (DL/EBITDA <= 2,2x) e margem de segurança >= 25%.'
  })
 });

 function sectorProfile(row={}){
  if(financialSubtype(row))return SECTOR_PROFILES.bancos_seguros;
  const rawSetor=String(row?.setor||row?.sector||'').trim();
  const rawSeg=String(row?.segmento||row?.industry||'').trim();
  const rawEmp=String(row?.empresa||row?.company_name||'').trim();
  const tk=String(row?.ticker||'').trim().toUpperCase();
  const txt=(rawSetor+' '+rawSeg+' '+rawEmp).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

  if(/^(itub|bbdc|bbas|sanb|bpac|bbse|cxse|irbr|pssa|brsr|abcb|bmgb|pine|jpm|bac|wfc|c\b|gs\b|ms\b|cb\b|pgr|trv|all\b)/i.test(tk)||
   /\b(banco|bancos|seguradora|seguros|resseguro|previdencia|financial services|banks?|insurance)\b/i.test(txt))
   return SECTOR_PROFILES.bancos_seguros;

  if(/^(taee|trpl|isae|egie|cpfe|cmig|eelt|elet|eqtl|enge|neoe|auren|aure|alup|sbsp|csmg|sapr|vivt|tims|nee|duk|so\b|d\b)/i.test(tk)||
   /\b(utilidade|utilities|energia eletrica|eletric|saneamento|agua|esgoto|transmissao|geracao|distribuicao de energia|telecomunicac|telecom)\b/i.test(txt))
   return SECTOR_PROFILES.utilities_perenes;

  if(/^(mglu|bhia|viia|lren|amer|ceab|guar|soma|arzz|azte|viva|petz|pcar|asai|crfb|gmats?|gmat|sbfg|vulc|grnd|alpa|ljqq|espa|ntco|mlas|wmt|tgt|cost|hd\b|low\b|amzn|meli|bby|m\b|kss|nke)/i.test(tk)||
   /\b(varejo|comercio|lojas|vestuario|calcados|supermercado|atacarejo|ecommerce|e-commerce|consumo ciclico|consumer cyclical|consumer discretionary|retail|apparel|department store|eletrodomest)\b/i.test(txt))
   return SECTOR_PROFILES.varejo_consumo_ciclico;

  if(/^(azul|goll|cvcb|cyre|mrve|ezte|tenda|tend|dirr|cury|plpl|lavv|even|trxf|jhsf|mrv|cogna|cogn|yduq|ser|seer|anim|vtru|aal|ual|dal|luv|len|dhi|phm)/i.test(tk)||
   /\b(construcao|incorporacao|imobiliario|homebuilding|aerea|aereas|aviacao|airline|turismo|viagens|hotelaria|educacao|ensino|real estate development)\b/i.test(txt))
   return SECTOR_PROFILES.construcao_aereas_educacao;

  if(/^(petr|prio|recv|brava|brav|rrrp|ugpa|csan|vbbr|vale|csna|ggbr|goau|usim|suzb|klbn|rni|jbss|mrfg|brfs|beef|slce|smto|agro|brkm|unip|xom|cvx|cop|fcx|bhp|rio|nem)/i.test(tk)||
   /\b(petroleo|gas|biocombust|mineracao|siderurgia|metalurgia|papel e celulose|celulose|quimico|petroquim|frigorifico|carnes|acucar|etanol|agronegocio|materiais basicos|basic materials|energy|oil|mining|steel)\b/i.test(txt))
   return SECTOR_PROFILES.commodities_ciclicas;

  // v1696: Taurus vem da fonte como "Electronic Technology", mas fabrica armas.
  if(/^tasa/i.test(tk))return SECTOR_PROFILES.industria_bens_capital;

  if(/^(tots|lwsa|pos|posi|intb|cash|mosa|meli|stne|pags|aapl|msft|nvda|goog|googl|meta|crm|orcl|adbe|now|snow|pltr|amd|avgo|intc|tsm)/i.test(tk)||
   /\b(tecnologia|software|saas|semicondutor|semiconductor|tecnologia da informacao|information technology|technology|cloud|internet|fintech|meios de pagamento)\b/i.test(txt))
   return SECTOR_PROFILES.tech_software;

  if(/^(rdor|hapv|flry|radl|hype|pnm|pnmv|odpv|qual|matd|abev|mdia|camil|caml|jnj|unh|lly|pfe|abbv|mrk|pg\b|ko\b|pep)/i.test(tk)||
   /\b(saude|healthcare|health care|farmac|hospital|diagnostico|laboratorio|consumo nao ciclico|consumer defensive|consumer staples|bebidas|alimentos processados)\b/i.test(txt))
   return SECTOR_PROFILES.saude_nao_ciclico;

  if(/^(wege|embr|rapt|tupy|pom|pomo|kepl|fras|romi|rail|ccro|ecor|stbp|rent|movi|vamos|vamo|cat|de\b|hon|ge\b|lmt|rtx|unp)/i.test(tk)||
   /\b(bens industriais|industria|industrials|bens de capital|maquinas|equipamentos|automotivo|autopecas|logistica|ferrovia|rodovia|transporte|locacao de veiculos|aeroespacial)\b/i.test(txt))
   return SECTOR_PROFILES.industria_bens_capital;

  return SECTOR_PROFILES.outros;
 }

 function lerMacro(m){try{const o=typeof m==='function'?m():m;return o&&typeof o==='object'?o:{}}catch{return {}}}
 function sectorRiskAssessment(row={},macro={}){
  const prof=sectorProfile(row);
  const n1=v=>{const t=v.toFixed(1);return (t==='-0.0'?'0.0':t).replace('.',',')},n0=v=>v.toFixed(0);
  const num=k=>{
   const raw=row?.[k];
   return raw!==null&&raw!==undefined&&raw!==''&&Number.isFinite(Number(raw))?Number(raw):null;
  };
  const pl=num('pl'),pvp=num('pvp'),ev=num('ev_ebitda'),roe=num('roe'),roic=num('roic');
  const ml=num('margem_liquida')??num('margem_liq'),fcf=num('fcf_yield');
  const dl=num('div_liq_ebitda')??num('net_debt_ebitda')??num('dl_ebitda')??num('divida_liquida_ebitda');
  const mm200=num('mm200')??num('dist_mm200_pct'),g1=num('g1'),cagr3=num('cagr3'),mom=num('momentum')??num('momentum_12_1');
  const macroObj=typeof macro==='function'?(macro()||{}):(macro||{});
  const selicRaw=macroObj.selic??macroObj.brasil?.selic_meta?.valor;
  const juroRealRaw=macroObj.juroReal??macroObj.brasil?.juro_real_expost;
  const selic=selicRaw!=null&&selicRaw!==''&&Number.isFinite(Number(selicRaw))?Number(selicRaw):null;
  const juroReal=juroRealRaw!=null&&juroRealRaw!==''&&Number.isFinite(Number(juroRealRaw))?Number(juroRealRaw):null;
  const juroAlto=(juroReal!==null&&juroReal>=6.5)||(selic!==null&&selic>=12);

  const flags=[];
  let trapScore=0;
  const trapMotivos=[];

  // 1) Trava de alavancagem por setor (régua dura)
  if(prof.limiteDivida!==null&&dl!==null&&dl>prof.limiteDivida){
   flags.push('Alavancagem acima do limite do setor '+prof.nome+' (DL/EBITDA '+n1(dl)+'x > '+n1(prof.limiteDivida)+'x).');
   trapScore+=prof.riscoNivel>=3?28:18;
   trapMotivos.push('dívida acima do teto setorial ('+n1(dl)+'x)');
  }

  // 2) Exigência de geração de caixa real
  if(prof.exigeFcfPositivo&&fcf!==null&&fcf<=0){
   flags.push('Fluxo de caixa livre não positivo ('+n1(fcf)+'%) em setor que exige geração de caixa real.');
   trapScore+=22;
   trapMotivos.push('FCF negativo/zerado ('+n1(fcf)+'%)');
  }

  // 3) Margem comprimida em setor de alto risco
  if(prof.riscoNivel>=4&&ml!==null&&ml<5){
   flags.push('Margem líquida apertada ('+n1(ml)+'%) em setor de '+prof.riscoRotulo.toLowerCase()+'.');
   trapScore+=18;
   trapMotivos.push('margem comprimida ('+n1(ml)+'%)');
  }

  // 4) Alerta de ciclo em commodities
  if(prof.alertaCiclo&&prof.id==='commodities_ciclicas'&&pl!==null&&pl>0&&pl<6){
   flags.push('Atenção ao ciclo: P/L muito comprimido ('+n1(pl)+'x) em commodity pode sinalizar topo de lucros.');
   trapScore+=14;
   trapMotivos.push('possível pico de ciclo em commodity (P/L '+n1(pl)+'x)');
  }

  // 5) Deterioração operacional + múltiplo baixo = clássico Value Trap
  const lucroCaindo=(g1!==null&&g1<-10)||(cagr3!==null&&cagr3<-5);
  if(lucroCaindo){
   // v1696: mostra o número que disparou o aviso (antes saía "1A 199%" quando quem caía era a média de 3 anos).
   const caiu1=g1!==null&&g1<-10;
   flags.push(caiu1?'Lucro caiu '+n0(-g1)+'% no último ano.':'Lucro abaixo do de 3 anos atrás (média de '+n0(cagr3)+'% ao ano)'+(g1!==null&&g1>0?', apesar da alta de '+n0(g1)+'% no último ano':'')+'.');
   trapScore+=22;
   trapMotivos.push(caiu1?'lucro em queda':'lucro menor que o de 3 anos atrás');
  }
  if(pl!==null&&pl>0&&pl<9&&(lucroCaindo||(mm200!==null&&mm200<-10))){
   trapScore+=16;
   trapMotivos.push('múltiplo barato (P/L '+n1(pl)+'x) com tendência/lucro fracos');
  }
  if(mm200!==null&&mm200<-12&&(mom===null||mom<-10)){
   trapScore+=14;
   trapMotivos.push('preço '+n0(mm200)+'% abaixo da MM200');
  }
  if(prof.riscoNivel>=4)trapScore+=12;

  // 6) Vento Macro × Setor
  let ventoMacro='neutro',ventoMotivo='Cenário macro sem pressão extrema mapeada para o setor.';
  if(juroAlto){
   if(prof.sensibilidadeJuros==='extrema_negativa'){
    ventoMacro='contra';
    ventoMotivo='Juro real/Selic elevados pressionam diretamente crédito, demanda e despesa financeira em '+prof.nome+'.';
    flags.push('Vento macro contra: '+ventoMotivo);
    trapScore+=14;
    trapMotivos.push('juros altos contra o setor');
   }else if(prof.sensibilidadeJuros==='alta_negativa'){
    ventoMacro='contra';
    ventoMotivo='Juros altos comprimem múltiplos de crescimento em '+prof.nome+'.';
   }else if(prof.sensibilidadeJuros==='positiva_controlada'){
    ventoMacro='favoravel';
    ventoMotivo='Juros elevados favorecem resultado financeiro/float em '+prof.nome+' (monitorar inadimplência).';
   }
  }

  trapScore=Math.max(0,Math.min(100,Math.round(trapScore)));
  const trapRisco=trapScore>=55?'alto':trapScore>=30?'moderado':'baixo';
  const reprovado=trapRisco==='alto'||(prof.limiteDivida!==null&&dl!==null&&dl>prof.limiteDivida*1.25)||(prof.bloqueioJuroAlto&&juroAlto&&dl!==null&&dl>1.2);
  const ressalvas=!reprovado&&(flags.length>0||prof.riscoNivel>=3||trapRisco==='moderado');
  const vereditoReguaDura=reprovado?'reprovado':ressalvas?'ressalvas':'aprovado';

  return {
   profile:prof,
   flags,
   ventoMacro,
   ventoMotivo,
   valueTrap:{risco:trapRisco,score:trapScore,motivos:trapMotivos},
   vereditoReguaDura,
   resumo:prof.nome+' ('+prof.riscoRotulo+') · Vento macro: '+ventoMacro+' · Risco Value Trap: '+trapRisco+(flags.length?' · '+flags[0]:'')
  };
 }

 /* ---------- v1185: VALUATION DINÂMICO (KE PELA SELIC/JURO REAL + JUSTIFIED P/B BANCOS) ---------- */
 function dynamicValuationBR(row={},macroIn={},sectorStats={}){
  // v1637: window.DiarioMacroFiscal é uma função (analises.js) e as telas a passavam direto; o motor lia
  // macro.brasil da função (undefined) e caía nas reservas Selic 14,25% e IPCA 4,8%. Agora aceita função ou objeto.
  const macro=lerMacro(macroIn);
  row=linhaUnica1652(row); // v1652: preço único; LPA, VPA e DPA não mudam
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fin=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
  const preco=finitePositive(row.preco_referencia??row.preco);
  const pl=finitePositive(row.pl),pvp=finitePositive(row.pvp);
  const dy=fin(row.dividend_yield??row.dy),roe=fin(row.roe),ev=finitePositive(row.ev_ebitda);
  const prof=sectorProfile(row);
  // v1652: Selic, IPCA e juro real de DiarioDados.macro (valor('selic'), valor('ipca12'), NTN-B ou juroReal() por Fisher);
  // v1699: sem a taxa oficial, os métodos que dependem de juros ficam sem valor (Graham não depende).
  const mu=macroUnico1652(macro);
  const semTaxa=mu.selic==null||mu.juroReal==null;
  const selic=semTaxa?NaN:clamp(mu.selic,1,40);
  const juroReal=semTaxa?NaN:clamp(mu.juroReal,2,12);
  const keRealPct=Number(clamp(juroReal+4.5,8.5,16).toFixed(2));
  const keNominalPct=Number(clamp(selic+3.5,11.5,22).toFixed(2));
  const yieldBazin=clamp((juroReal+1.5)/100,0.06,0.11);
  const gordonG=0.04;
  const gordonKe=Math.max(keNominalPct/100,gordonG+0.04);

  const lpa=preco&&pl?preco/pl:finitePositive(row.lpa);
  const vpa=preco&&pvp?preco/pvp:finitePositive(row.vpa);
  const dpa=preco&&dy&&dy>0?preco*dy/100:finitePositive(row.dpa_12m);

  const graham=lpa&&vpa?grahamValor(lpa,vpa):null;
  const medPL=finitePositive(sectorStats?.medPL),medEV=finitePositive(sectorStats?.medEV);
  const relativoPLPct=pl&&medPL?Number((((pl/medPL)-1)*100).toFixed(1)):null;
  const relativoEVPct=ev&&medEV?Number((((ev/medEV)-1)*100).toFixed(1)):null;
  if(semTaxa)return {keNominalPct:null,keRealPct:null,yieldBazinPct:null,graham,bazinDin:null,gordonDin:null,justifiedPB:null,precoJustoPB:null,justo:null,relativoPLPct,relativoEVPct,semTaxa:true,metodoLabel:'N/D · Sem a Selic e o juro real oficiais'};
  const bazinDin=dpa?dpa/yieldBazin:null;
  const gordonDin=dpa?dpa*(1+gordonG)/(gordonKe-gordonG):null;

  let justifiedPB=null,precoJustoPB=null;
  if(prof.id==='bancos_seguros'&&roe!==null&&vpa){
   const roeDec=roe/100,gBank=0.05,keBank=Math.max(keNominalPct/100,gBank+0.04);
   if(roeDec>gBank){
    justifiedPB=Number(clamp((roeDec-gBank)/(keBank-gBank),0.35,3.5).toFixed(2));
    precoJustoPB=vpa*justifiedPB;
   }
  }

  let met=[];
  let metodoLabel='Graham + Bazin/Gordon Dinâmico';
  if(prof.id==='bancos_seguros'){
   met=[precoJustoPB,bazinDin,gordonDin].filter(x=>x!=null&&Number.isFinite(x)&&x>0);
   metodoLabel='Justified P/B + Dividendos (Ke '+keNominalPct.toFixed(1)+'%)';
  }else if(prof.id==='varejo_consumo_ciclico'||prof.id==='construcao_aereas_educacao'||prof.id==='tech_software'){
   met=[graham].filter(x=>x!=null&&Number.isFinite(x)&&x>0);
   metodoLabel='Graham (sem dividendos)';
  }else if(prof.id==='commodities_ciclicas'){
   met=[graham,bazinDin].filter(x=>x!=null&&Number.isFinite(x)&&x>0);
   metodoLabel='Graham + Bazin Dinâmico ('+(yieldBazin*100).toFixed(1)+'%)';
  }else{
   met=[graham,bazinDin,gordonDin].filter(x=>x!=null&&Number.isFinite(x)&&x>0);
   metodoLabel='Graham + Bazin/Gordon (Ke '+keNominalPct.toFixed(1)+'%)';
  }
  const justo=met.length?met.reduce((a,b)=>a+b,0)/met.length:null;

  return {
   keNominalPct,keRealPct,yieldBazinPct:Number((yieldBazin*100).toFixed(2)),
   graham,bazinDin,gordonDin,justifiedPB,precoJustoPB,justo,
   relativoPLPct,relativoEVPct,metodoLabel
  };
 }

 /* v1429: FONTE ÚNICA do preço justo das ações BR. Rankings, PDFs e Análises leem daqui, para o mesmo ativo
  * mostrar o mesmo número em todo o app. Graham √(22,5 × LPA × VPA); Bazin = DPA 12m ÷ yield mínimo (maior entre 6% e
  * juro real + 1,5 p.p., teto 11%); Gordon com Ke = Selic + 3,5 p.p.; bancos por P/VP justificado; cíclicas com
  * EV/EBITDA de meio de ciclo (5,0x) pesando 65%. Preço justo = média dos métodos do perfil do setor. */
 // v1534: Definição única de Margem de Segurança (Graham: (Justo − Preço) ÷ Justo × 100) separada de Upside ((Justo − Preço) ÷ Preço × 100).
 function calcMargemSeguranca(justo,preco){
  // v1700: conta feita com os centavos que aparecem na tela e no PDF, para qualquer um refazer (BRAV3 dava -682,3% com preço justo de 1,3988 e a tela mostrava 1,40).
  const c=v=>{const x=finitePositive(v);return x===null?null:Math.round(x*100)/100||x},j=c(justo),p=c(preco);
  if(j===null||p===null)return null;
  return ((j-p)/j)*100;
 }
 function calcUpside(justo,preco){
  const j=finitePositive(justo),p=finitePositive(preco);
  if(j===null||p===null)return null;
  return ((j-p)/p)*100;
 }

 // v1534: Cada número informa seu período de referência explícito (TTM, DFP/ITR, Balanço, Spot, SEC 10-K).
 function periodoIndicador(row={},campo=''){
  const k=String(campo||'').toLowerCase();
  const isUs=String(row?.mercado||row?.market||'').toUpperCase()==='US'||(row?.ticker&&!/^[A-Z]{4}\d{1,2}$/.test(String(row.ticker)));
  const anoCvm=row?.cvmAno||row?.cvm_ano||(row?.cvm_competencia?String(row.cvm_competencia).slice(0,4):null);
  const comp=row?.cvm_competencia||row?.referencia_indicadores||row?.competencia||null;
  /* v1754: linha certificada tem data própria (12 meses até o último balanço). "CVM DFP 2025" aparecia em número de set/2026. */
  const ate=/^\d{4}-\d{2}/.test(String(row?.fiscal?.ate||''))?String(row.fiscal.ate).slice(5,7)+'/'+String(row.fiscal.ate).slice(0,4):null;
  const dtPx=String(row?.preco_referencia_em||row?.updated_at||'').slice(0,10);
  if(k==='preco'||k==='preco_referencia')return dtPx?'Spot ('+dtPx+')':'Spot';
  if(k==='momentum_12_1')return '12M−1M';
  if(k==='dist_mm200_pct')return '200 pregões';
  if(k==='forward_pe')return 'Próx. 12M (est.)';
  if(ate&&!isUs&&['pvp','vpa','div_liq_ebitda','divida_liquida_ebitda','liq_corrente','div_liq_pl','div_bruta_pl','pl_ativo','passivo_ativo','p_ativo','p_cap_giro'].includes(k))return 'Balanço '+ate;
  if(ate&&!isUs&&!['dividend_yield','dy','dpa_12m','total_shareholder_yield','justo','preco_justo'].includes(k))return '12M até '+ate;
  if(k==='pvp'||k==='vpa'||k==='div_liq_ebitda'||k==='divida_liquida_ebitda'||k==='net_debt_ebitda'){
   if(comp)return 'Balanço '+String(comp).slice(0,10);
   return isUs?'Últ. balanço (SEC)':'Últ. balanço (ITR/DFP)';
  }
  if(k==='margem_ebitda'&&row?.margem_ebitda_fonte&&/DFP\s+\d{4}/i.test(String(row.margem_ebitda_fonte))){
   const m=String(row.margem_ebitda_fonte).match(/DFP\s+\d{4}/i);
   return 'CVM '+m[0];
  }
  if(k==='dividend_yield'||k==='dy'||k==='dpa_12m'||k==='total_shareholder_yield')return isUs?'12M (SEC/TTM)':'12M (TTM)';
  if(['pl','lpa','roe','roic','ev_ebitda','ev_fcf','fcf_yield','fcf_margin','margem_liquida','margem_liq','margem_bruta','margem_ebitda','payout_implicito','justo','preco_justo'].includes(k)){
   if(anoCvm&&row?.recuperadoCvm)return 'CVM DFP '+anoCvm;
   return isUs?'12M (TTM · SEC)':'12M (TTM)';
  }
  return comp?String(comp).slice(0,10):'12M (TTM)';
 }

 // v1534: Valores absurdos ou inaplicáveis ao setor viram N/D com motivo explícito.
 const IND_LIMITS_V1534={
  pl:{min:0.1,max:200,negMotivo:'Prejuízo no período (P/L não positivo)',maxMotivo:'P/L acima de 200x — lucro residual distorcido'},
  forward_pe:{min:0.1,max:200,negMotivo:'Lucro projetado não positivo',maxMotivo:'Forward P/E acima de 200x — estimativa distorcida'},
  pvp:{min:0.05,max:50,negMotivo:'Patrimônio líquido negativo ou zerado',maxMotivo:'P/VP acima de 50x — patrimônio residual distorcido'},
  ev_ebitda:{min:0.1,max:100,negMotivo:'EBITDA negativo ou EV inválido',maxMotivo:'EV/EBITDA acima de 100x — EBITDA residual',naoBanco:true},
  ev_fcf:{min:0.1,max:150,negMotivo:'Fluxo de caixa livre negativo',maxMotivo:'EV/FCF acima de 150x — FCF residual',naoBanco:true},
  div_liq_ebitda:{min:-20,max:30,minMotivo:'Caixa líquido/EBITDA fora da faixa realista (< -20x)',maxMotivo:'Alavancagem extrema (> 30x EBITDA) ou EBITDA residual',naoBanco:true},
  divida_liquida_ebitda:{min:-20,max:30,minMotivo:'Caixa líquido/EBITDA fora da faixa realista (< -20x)',maxMotivo:'Alavancagem extrema (> 30x EBITDA) ou EBITDA residual',naoBanco:true},
  roe:{min:-150,max:150,minMotivo:'ROE abaixo de -150% — patrimônio comprometido',maxMotivo:'ROE acima de 150% — patrimônio residual ou efeito de recompras'},
  roic:{min:-100,max:150,minMotivo:'ROIC abaixo de -100% — capital investido distorcido',maxMotivo:'ROIC acima de 150% — base de capital distorcida',naoBanco:true},
  dividend_yield:{min:0,max:35,minMotivo:'Dividend Yield negativo inválido',maxMotivo:'DY acima de 35% — provável evento não recorrente ou erro de escala'},
  dy:{min:0,max:35,minMotivo:'Dividend Yield negativo inválido',maxMotivo:'DY acima de 35% — provável evento não recorrente ou erro de escala'},
  margem_liquida:{min:-200,max:100,minMotivo:'Margem líquida abaixo de -200% — efeito não operacional',maxMotivo:'Margem líquida acima de 100% — ganho não operacional'},
  margem_ebitda:{min:-200,max:100,minMotivo:'Margem EBITDA abaixo de -200% — distorção operacional',maxMotivo:'Margem EBITDA acima de 100% — fora da faixa contábil'},
  upside:{min:-95,max:300,minMotivo:'Upside abaixo de -95% — verificar premissas',maxMotivo:'Upside acima de 300% — múltiplo ou lucro provavelmente distorcido'},
  margemSeguranca:{min:-300,max:90,minMotivo:'Margem de segurança abaixo de -300% — preço muito acima do justo',maxMotivo:'Margem de segurança acima de 90% — verificar distorção no preço justo'}
 };
 function sanitizarIndicador(campo,valor,row={}){
  const k=String(campo||'');
  const periodo=periodoIndicador(row,k);
  const lim=IND_LIMITS_V1534[k];
  const isBanco=Boolean(row?.isBanco||financialSubtype(row)||sectorProfile(row)?.id==='bancos_seguros');
  if(lim?.naoBanco&&isBanco){
   return {ok:false,valor:null,exibicao:'N/D',motivo:'Não aplicável a bancos e seguradoras',absurdo:false,inaplicavel:true,bruto:valor??null,periodo};
  }
  if(valor===null||valor===undefined||valor===''||!Number.isFinite(Number(valor))){
   return {ok:false,valor:null,exibicao:'N/D',motivo:'Dado ausente na fonte',absurdo:false,inaplicavel:false,bruto:valor??null,periodo};
  }
  const n=Number(valor);
  if(lim){
   if(lim.negMotivo&&n<=0)return {ok:false,valor:null,exibicao:'N/D',motivo:lim.negMotivo,absurdo:true,inaplicavel:false,bruto:n,periodo};
   if(lim.min!=null&&n<lim.min)return {ok:false,valor:null,exibicao:'N/D',motivo:lim.minMotivo||('Valor abaixo do limite realista ('+lim.min+')'),absurdo:true,inaplicavel:false,bruto:n,periodo};
   if(lim.max!=null&&n>lim.max){
    // Nos EUA, ROE > 150% com ROIC normal (ex.: Apple/McDonald's por recompras) mantém alerta mas sem inventar
    const isUs=String(row?.mercado||row?.market||'').toUpperCase()==='US';
    const roicOk=isUs&&k==='roe'&&Number.isFinite(Number(row?.roic))&&Number(row.roic)>0&&Number(row.roic)<=100&&n<=300;
    if(!roicOk)return {ok:false,valor:null,exibicao:'N/D',motivo:lim.maxMotivo||('Valor acima do limite realista ('+lim.max+')'),absurdo:true,inaplicavel:false,bruto:n,periodo};
   }
  }
  return {ok:true,valor:n,exibicao:null,motivo:null,absurdo:false,inaplicavel:false,bruto:n,periodo};
 }

 function precoJustoAcao(row={},macro={},opts={}){
  row=linhaUnica1652(row); // v1652: margem e upside pelo preço único (DiarioDados.px)
  const fin=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
  const dv=dynamicValuationBR(row,macro,opts.sectorStats||{});
  const prof=sectorProfile(row);
  const preco=finitePositive(row.preco_referencia??row.preco),cap=finitePositive(row.valor_mercado_brl);
  const pl=fin(row.pl),pvp=fin(row.pvp),roe=fin(row.roe),roic=fin(row.roic);
  const ml=fin(row.margem_liquida??row.margem_liq),mEb=fin(row.margem_ebitda);
  const vpa=preco&&pvp>0?preco/pvp:finitePositive(row.vpa);
  const isBanco=typeof opts.isBanco==='boolean'?opts.isBanco:(financialSubtype(row)||/^bancos/.test(String(prof?.id||'')));
  const evEb=fin(row.ev_ebitda),dlEb=fin(row.div_liq_ebitda??row.divida_liquida_ebitda);
  let justo=dv.justo,precoJustoPB=dv.precoJustoPB,justifiedPB=dv.justifiedPB,metodo=dv.metodoLabel,cicloEvEbitda=null,cicloFora=null,motivoIndisponivel=null;
  if(isBanco){
   // Bancos/seguradoras nunca usam Graham industrial nem EV/EBITDA; só P/VP justificado + dividendos.
   if(justo==null&&dv.keNominalPct>4.5&&vpa>0&&roe!=null&&roe>4.5){
    const ke=dv.keNominalPct,gB=4.5,pbvJ=(roe-gB)/(ke-gB);
    if(pbvJ>0&&pbvJ<8){justifiedPB=+pbvJ.toFixed(2);precoJustoPB=+(pbvJ*vpa).toFixed(2);justo=precoJustoPB;metodo='P/VP justificado (Ke '+ke.toFixed(1)+'%)'}
   }
  }else if(prof?.id==='construcao_aereas_educacao'||prof?.id==='varejo_consumo_ciclico'){
   // v1534: Cíclicas estressadas/alavancadas (ex.: AZUL3, AZUL4, CVCB3) com prejuízo, PL negativo ou DL/EBITDA > 4,5x
   // não podem receber preço justo artificial por múltiplos históricos ou lucro contábil pontual.
   const estressada=(pl!=null&&pl<=0)||(pvp!=null&&pvp<=0)||(roe!=null&&roe<0)||(ml!=null&&ml<0)||(dlEb!=null&&dlEb>4.5);
   if(estressada){
    justo=null;
    motivoIndisponivel='Cíclica com prejuízo, patrimônio negativo ou alavancagem elevada (DL/EBITDA > 4,5x) — preço justo por múltiplos históricos não aplicável';
    metodo='N/D · Cíclica em estresse operacional/financeiro';
   }else if(justo!=null&&preco!=null&&justo>preco*2.5){
    // Cap conservador para cíclicas não-commodities cujo lucro de pico distorce Graham
    justo=null;
    motivoIndisponivel='Preço justo por múltiplos históricos excede 2,5x a cotação em setor cíclico — exige normalização de lucro';
    metodo='N/D · Múltiplo cíclico distorcido';
   }
  }else if(prof?.id==='commodities_ciclicas'){
   // v1534: Cíclicas de commodities (ex.: PRIO3): EV/EBITDA de meio de ciclo com checagem de consistência de dívida
   // (nunca zerar dívida silenciosamente quando EV/EBITDA <= DL/EBITDA por descasamento de período).
   const multCiclo=(mEb!=null&&mEb>=55&&roic!=null&&roic>=15&&(dlEb==null||dlEb<=2.5))?5.5:5.0;
   const ebitdaDir=finitePositive(row.ebitda_brl),dlDir=fin(row.divida_liquida_brl);
   if(cap>0&&preco>0&&ebitdaDir>0&&dlDir!=null){
    const ac=cap/preco,eqCyc=ebitdaDir*multCiclo-dlDir-(fin(row.minoritarios_brl)||0),cyc=eqCyc>0&&ac>0?eqCyc/ac:null;
    if(cyc>0&&cyc>=preco*0.2&&cyc<=preco*3.0){cicloEvEbitda=cyc;}else if(cyc>0)cicloFora=cyc;
   }else if(cap>0&&preco>0&&evEb>0&&evEb<=25){
    const ac=cap/preco;
    const dlConsistente=dlEb==null||(evEb>dlEb+0.5);
    if(dlConsistente){
     const dlEst=dlEb!=null?(cap*dlEb)/(evEb-dlEb):0;
     const dlOk=Number.isFinite(dlEst)&&Math.abs(dlEst)<cap*3?dlEst:null;
     if(dlOk!==null){
      const eqCyc=(cap+dlOk)/evEb*multCiclo-dlOk;
      const cyc=eqCyc>0&&ac>0?eqCyc/ac:null;
      if(cyc>0&&cyc>=preco*0.2&&cyc<=preco*3.0)cicloEvEbitda=cyc;else if(cyc>0)cicloFora=cyc;
     }
    }
   }
   const baseOk=justo>0&&preco>0&&justo<=preco*3.0?justo:null;
   if(cicloEvEbitda>0){
    justo=baseOk?(baseOk*0.35+cicloEvEbitda*0.65):cicloEvEbitda;
    metodo=(baseOk?metodo+' + ':'')+'EV/EBITDA de ciclo '+multCiclo.toFixed(1).replace('.',',')+'x'+(baseOk?' (65%)':'');
   }else if(!baseOk&&justo>0){
    justo=null;
    motivoIndisponivel='Múltiplos de commodity fora da faixa realista ou períodos inconsistentes (EV/EBITDA vs DL/EBITDA)';
    metodo='N/D · Dados de ciclo inconsistentes';
   }
  }
  let proprio=null,bazinHistorico=null,lucroBase=null;
  try{
   const vb=valuationBR(row,{yieldAceitavel:[.06,.07,.08].includes(opts.yieldAceitavel)?opts.yieldAceitavel:.07,manual:opts.manual||null,macro,isBanco}); // v1652: mesmo macro e mesmo perfil
   proprio=vb.methods.proprio;lucroBase=vb.lucroBase||null;
   const yb=dv.yieldBazinPct/100;
   if(vb.methods.bazinDinamico!=null&&yb>0)bazinHistorico=vb.methods.bazinDinamico*vb.config.yieldDinamico/yb;
  }catch{}
  const ok=x=>x!=null&&Number.isFinite(x)&&x>0?x:null;
  justo=ok(justo);
  /* v1699: com prejuízo em 12 meses, Graham não existe e sobra só o dividendo, que não mede a empresa (BRAV3 dava R$ 1,24). */
  if(justo!=null&&!isBanco&&row.fiscal?.st?.pl==='na'&&!(cicloEvEbitda>0)){justo=null;metodo='N/D · Prejuízo em 12 meses';motivoIndisponivel='Prejuízo em 12 meses: Graham não existe e o dividendo sozinho (Bazin) não mede a empresa'+(cicloFora>0?'. O EV/EBITDA de ciclo daria R$ '+cicloFora.toFixed(2).replace('.',',')+(cicloFora>preco?', mais de 3 vezes':', menos de 20% de')+' a cotação, fora da faixa aceita':'')}
  if(justo!=null&&preco!=null){
   const uCheck=sanitizarIndicador('upside',calcUpside(justo,preco),row);
   if(!uCheck.ok&&uCheck.absurdo){
    motivoIndisponivel=uCheck.motivo;
    justo=null;
   }
  }
  const margemSeguranca=calcMargemSeguranca(justo,preco);
  const upside=calcUpside(justo,preco);
  return {graham:isBanco?null:ok(dv.graham),bazin:ok(dv.bazinDin),gordon:ok(dv.gordonDin),bazinHistorico:ok(bazinHistorico),proprio:ok(proprio),
   precoJustoPB:ok(precoJustoPB),justifiedPB,cicloEvEbitda:ok(cicloEvEbitda),justo,
   margemSeguranca,upside,margem:margemSeguranca,motivoIndisponivel,
   periodo:periodoIndicador(row,'justo'),metodo,keNominalPct:dv.keNominalPct,yieldBazinPct:dv.yieldBazinPct,
   lucroBase,isBanco,perfil:prof?.id||null};
 }

 function methodology(m){return (weights[m==='US'?'US':'BR']).map(g=>g.name+' '+g.weight+'%').join(' • ')}
 return Object.freeze({diagnostics,qualityFlags,methodology,weights,financeWeights,financialSubtype,groupsFor,definitions:defs,calculate:item,valuationBR,dynamicValuationBR,precoJustoAcao,lerMacro,calcMargemSeguranca,calcUpside,periodoIndicador,sanitizarIndicador,grahamValor,grahamPorMultiplos,precoTeto:(lucro,payout,acoes,y)=>{const l=finitePositive(lucro),p=pctRatio(payout),a=finitePositive(acoes),r=finitePositive(y);return l!==null&&p!==null&&p>0&&a!==null&&r!==null?l*p/a/r:null},dividendYears,auditLineage,blendValuationBR,auditValuationEvidenceBR,reconcileValuationBR,SECTOR_PROFILES,sectorProfile,sectorRiskAssessment,version:'v2.5-cert1534'});
});
