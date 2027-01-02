import {servePublicSnapshot} from './snapshot-cache-v896.mjs';
const txt=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x?x:null;
const FIELDS=['roe','roic','pl','pvp','p_l','p_vp','ev_ebitda','fcf_yield','margem_liquida','div_liq_ebitda','net_debt_ebitda','dividend_yield','payout_implicito','fcf_margin','revenue_growth_yoy','eps_growth_yoy','forward_pe','peg_ratio','ev_fcf','price_sales','total_shareholder_yield','buyback_yield','preco_referencia','lpa','vpa','dpa_12m','market_cap_usd','valor_mercado_brl','payout','margem_ebitda','net_margin','gross_margin','operating_margin','interest_coverage','current_ratio','debt_equity','ffo','affo','price_ffo','price_affo','cet1','net_interest_margin','combined_ratio','stock_based_compensation','diluted_shares','free_cash_flow','free_cash_flow_ttm'];
const PEERS=['roe','roic','pl','pvp','ev_ebitda','fcf_yield','fcf_margin','forward_pe','ev_fcf','div_liq_ebitda','net_debt_ebitda','peg_ratio','price_sales','price_ffo','price_affo','total_shareholder_yield'];
const metrics=row=>Object.fromEntries(FIELDS.flatMap(k=>num(row?.[k])===null?[]:[[k,row[k]]]));
const US_CONHECIDOS_V1542=new Set(['AAPL','MSFT','NVDA','AMZN','GOOGL','GOOG','TSLA','AVGO','NFLX','ORCL','CRM','ADBE','AMD','INTC','QCOM','TSM','ASML','TXN','MU','AMAT','LRCX','KLAC','NOW','PANW','CRWD','SNOW','PLTR','UBER','ABNB','SHOP','SQ','PYPL','JPM','BAC','WFC','GS','MS','C','BLK','SCHW','V','MA','AXP','UNH','JNJ','LLY','ABBV','MRK','PFE','TMO','DHR','XOM','CVX','COP','SLB','WMT','COST','HD','LOW','TGT','KO','PEP','PG','MCD','SBUX','NKE','DIS','CMCSA','T','VZ','CAT','DE','BA','GE','HON','UNP','RTX','LMT','NEE','DUK','SO','AMT','PLD','SPG','BRK.B','MELI','NU','STNE','PAGS','PBR','VALE','ITUB','BBD','ABEV']);
/* v1831: `max` (padrão 3) deixa a Investigação do Conselho ler as 5 finalistas; as outras rotas seguem com 3. */
export function tickersGrahamV1014(q,max=3){
 const s=String(q||''),br=[...new Set((s.match(/\b[A-Za-z]{4}(?:3|4|5|6|7|8|11B?)\b/g)||[]).map(x=>x.toUpperCase()))],us=[...new Set([...s.matchAll(/\b(?:ticker|NASDAQ|NYSE|AMEX)\s*:\s*([A-Za-z]{1,5}(?:\.[A-Za-z])?)\b/gi)].map(x=>x[1].toUpperCase()))];
 const standalone=s.trim().match(/^(?:@graham\s+)?\$?([A-Z]{1,5}(?:\.[A-Z])?)$/),tagged=[...s.matchAll(/(?:^|\s)\$([A-Z]{1,5}(?:\.[A-Z])?)\b/g)].map(x=>x[1]);
 const paren=[...s.matchAll(/\(([A-Z]{2,5}(?:\.[A-Z])?)\)/g)].map(x=>x[1]);
 const excluded=new Set(['BR','EUA','US','USD','BRL','ROE','ROIC','FCF','DCF','PEG','CET','DY','ETF','FII','PIB','FED','SELIC','IBOV','TTM','EPS','EBIT','EBITDA','CAPEX','LPA','VPA','DPA','IA','AI','SEC','CVM','ITR','DFP','DRE','B3','WIN','WDO','DI','DXY','CPI','PCE','PMI','RSI','IFR','ATR','OBV','MM','EM','NO','NA','OS','AS','DE','DA','DO','OU','SE','UM','RE','ST','TE','PT','EN']);
 for(const x of [...tagged,...paren,...(standalone?[standalone[1]]:[])])if(!excluded.has(x)&&!us.includes(x)&&!br.includes(x))us.push(x);
 for(const m of s.matchAll(/\b([A-Z]{2,5}(?:\.[A-Z])?)\b/g)){const x=m[1];if(US_CONHECIDOS_V1542.has(x)&&!us.includes(x)&&!br.includes(x))us.push(x);}
 if(/\bMETA\b/.test(s)&&!/\bmeta\s+(?:fiscal|de\s+infla|selic|prim[aá]ri|orcament)/i.test(s)&&!us.includes('META'))us.push('META');
 const all=[...br.map(ticker=>({ticker,market:'BR'})),...us.map(ticker=>({ticker,market:'US'}))];
 const lim=Math.max(1,Math.min(5,Number(max)||3));
 return all.length<=lim?all:all.slice(0,lim);
}
/* v1542: resumo textual compacto e 100% factual dos perfis carregados (KV + CVM/SEC + pares) para todos os especialistas do Conselho. */
export function resumoFactualParaEspecialistaV1542(perfis){
 if(!Array.isArray(perfis)||!perfis.length)return '';
 const f=(v,d=2)=>Number.isFinite(v)?String(Number(v.toFixed(d))).replace('.',','):'N/D';
 const bi=(v,moeda)=>Number.isFinite(v)?(moeda==='USD'?'US$ ':'R$ ')+f(v/1e9,2)+' bi':'N/D';
 return perfis.slice(0,2).map(p=>{
  const m=p.metricas||{},mo=p.modelo?.moeda||(p.market==='US'?'USD':'BRL'),sym=mo==='USD'?'US$ ':'R$ ';
  const linhas=['[FUNDAMENTOS OFICIAIS E MERCADO · '+p.ticker+' ('+(p.empresa||p.ticker)+') · '+p.market+' · moeda '+mo+' · setor '+(p.setor||'N/D')+' · atualizado '+(p.snapshot_atualizado_em||'N/D')+(p.defasado?' · ALERTA: SNAPSHOT DEFASADO':'')+']'];
  const dadosStr=(p.dados||[]).filter(d=>d.aplicavel!==false&&Number.isFinite(d.valor)).slice(0,22).map(d=>{
   const val=/market_cap|valor_mercado/.test(d.id)?bi(d.valor,mo):/preco_referencia|lpa|vpa|dpa/.test(d.id)?sym+f(d.valor,2):f(d.valor,2);
   const rot=d.id==='fcf_margin'?'fcf_margin (FCF÷Receita)':d.id==='fcf_yield'?'fcf_yield (FCF÷Valor de Mercado)':d.id==='ev_fcf'?'ev_fcf (EV÷FCF)':d.id;
   return rot+'='+val+' ['+(d.periodo||'N/D')+', '+(d.data||'s/data')+', '+(d.fonte||'N/D')+']';
  }).join(' ; ');
  if(dadosStr)linhas.push('Indicadores: '+dadosStr);
  if(p.preco_justo_app){const j=p.preco_justo_app;linhas.push('Preço justo do app (conta oficial, não recalcule): '+[j.justo!=null?'médio '+sym+f(j.justo,2):'',j.graham!=null?'Graham '+sym+f(j.graham,2):'',j.bazin!=null?'Bazin '+sym+f(j.bazin,2)+(j.yield_bazin_pct!=null?' (rendimento mínimo '+f(j.yield_bazin_pct,2)+'%)':''):'',j.gordon!=null?'Gordon '+sym+f(j.gordon,2):'',j.margem_pct!=null?'margem de segurança '+f(j.margem_pct,1)+'%':''].filter(Boolean).join(', '));}
  if(p.amostra_app)linhas.push('Mediana do mesmo segmento (ficha do app): '+Object.entries(p.amostra_app).map(([k,a])=>k+'='+f(a.mediana,2)+' (n='+a.n+')').join(' ; '));
  if(p.historico_sec){
   const hs=p.historico_sec;
   if(hs.serie_receita?.length)linhas.push('SEC 10-K Série Receita ('+hs.fonte+'): '+hs.serie_receita.slice(0,5).map(x=>x.fim+': '+bi(x.valor,mo)).join(' | ')+(hs.cagr_receita_3a!=null?' · CAGR 3a '+f(hs.cagr_receita_3a,2)+'%':''));
   if(hs.balanco){const b=hs.balanco;linhas.push('SEC Balanço ('+(b.formulario||'10-K')+' '+b.exercicio+', moeda '+b.moeda+'): Lucro '+bi(b.lucro_liquido,b.moeda)+', EBIT '+bi(b.ebit,b.moeda)+', D&A '+bi(b.depreciacao_amortizacao,b.moeda)+', PL '+bi(b.patrimonio_liquido,b.moeda)+', Caixa '+bi(b.caixa,b.moeda)+', Dívida Bruta '+bi(b.divida_bruta,b.moeda));}
  }
  if(p.historico_cvm){
   const hc=p.historico_cvm;
   linhas.push('CVM DFP ('+hc.ano+'): ROE CVM '+f(hc.roe_cvm,2)+'%, Dív.Líq '+bi(hc.divida_liquida,'BRL')+', Payout 5a '+f(hc.payout_medio_5a,1)+'%, CAGR Rec 3a '+f(hc.cagr_receita_3a,1)+'%, CAGR Lucro 3a '+f(hc.cagr_lucro_3a,1)+'%');
  }
  if(p.valuation_cenarios){
   const vc=p.valuation_cenarios,dc=vc.dcf_cenarios,mp=vc.multiplos_pares;
   const partesVal=['Preço atual '+sym+f(vc.preco_atual,2)];
   if(vc.fcf_por_acao_implicito!=null)partesVal.push('FCF/ação ('+vc.base_calculo+') '+sym+f(vc.fcf_por_acao_implicito,2));
   if(dc){
    const cStr=c=>c.cenario+' [g5a='+f(c.crescimento_5a_pct,1)+'%, WACC='+f(c.taxa_desconto_pct,1)+'%, gTerm='+f(c.crescimento_terminal_pct,1)+'% → Justo '+sym+f(c.preco_justo,2)+', Margem Seg.='+f(c.margem_seguranca_pct,1)+'%, Upside='+f(c.upside_pct,1)+'%]';
    partesVal.push('DCF 5a+perp: '+cStr(dc.pessimista)+' | '+cStr(dc.base)+' | '+cStr(dc.otimista));
    if(dc.sensibilidade)partesVal.push('Sensibilidade Base: WACC+1p.p.='+sym+f(dc.sensibilidade.wacc_mais_1pp?.preco_justo,2)+', WACC-1p.p.='+sym+f(dc.sensibilidade.wacc_menos_1pp?.preco_justo,2)+', gTerm+0,5p.p.='+sym+f(dc.sensibilidade.g_terminal_mais_05pp?.preco_justo,2));
   }
   if(mp?.preco_por_pl_pares)partesVal.push('Pares (n='+mp.amostra_pares+'): Mediana P/L='+f(mp.mediana_pl_pares,1)+'x → '+sym+f(mp.preco_por_pl_pares,2));
   if(vc.lacunas_dcf?.length)partesVal.push('Lacunas DCF: '+vc.lacunas_dcf.join('; '));
   linhas.push('Valuation Motor (referência auditável): '+partesVal.join(' · '));
  }
  if(p.pares?.length)linhas.push('Pares setoriais ('+p.pares.length+'): '+p.pares.slice(0,4).map(x=>x.ticker+'(PL='+f(x.metricas?.pl,1)+',FwdPE='+f(x.metricas?.forward_pe,1)+',ROE='+f(x.metricas?.roe,1)+'%)').join(' · '));
  if(p.lacunas?.length)linhas.push('Lacunas oficiais: '+p.lacunas.slice(0,4).join(' | '));
  return linhas.join('\n');
 }).join('\n\n');
}
/* v1550: entrega a cada especialista SOMENTE os dados corporativos relevantes à sua metodologia (sem bloco repetitivo e sem perda de dados úteis). */
export function resumoFactualPorEspecialistaV1550(perfis,especialistaId=''){
 const id=String(especialistaId||'').trim().toLowerCase();
 if(!Array.isArray(perfis)||!perfis.length||['livermore','dow'].includes(id))return '';
 if(!id||id==='graham'||id==='munger')return resumoFactualParaEspecialistaV1542(perfis);
 const CAMPOS_POR_PAPEL={
  helmer:new Set(['market_cap_usd','valor_mercado_brl','revenue_growth_yoy','gross_margin','operating_margin','margem_liquida','net_margin','roic','roe','fcf_margin']),
  schwartz:new Set(['preco_referencia','market_cap_usd','valor_mercado_brl','pl','forward_pe','revenue_growth_yoy','fcf_yield']),
  dalio:new Set(['market_cap_usd','valor_mercado_brl','div_liq_ebitda','net_debt_ebitda','debt_equity','interest_coverage','fcf_margin','revenue_growth_yoy']),
  markowitz:new Set(['preco_referencia','market_cap_usd','valor_mercado_brl','dividend_yield','total_shareholder_yield']),
 };
 const permitidos=CAMPOS_POR_PAPEL[id];
 if(!permitidos)return resumoFactualParaEspecialistaV1542(perfis);
 const f=(v,d=2)=>Number.isFinite(v)?String(Number(v.toFixed(d))).replace('.',','):'N/D';
 const bi=(v,moeda)=>Number.isFinite(v)?(moeda==='USD'?'US$ ':'R$ ')+f(v/1e9,2)+' bi':'N/D';
 return perfis.slice(0,2).map(p=>{
  const mo=p.modelo?.moeda||(p.market==='US'?'USD':'BRL'),sym=mo==='USD'?'US$ ':'R$ ';
  const linhas=['[FUNDAMENTOS OFICIAIS E MERCADO · '+p.ticker+' ('+(p.empresa||p.ticker)+') · filtrado para '+id.toUpperCase()+' · '+p.market+' · moeda '+mo+' · setor '+(p.setor||'N/D')+' · atualizado '+(p.snapshot_atualizado_em||'N/D')+']'];
  const dadosStr=(p.dados||[]).filter(d=>d.aplicavel!==false&&Number.isFinite(d.valor)&&permitidos.has(d.id)).map(d=>{
   const val=/market_cap|valor_mercado/.test(d.id)?bi(d.valor,mo):/preco_referencia/.test(d.id)?sym+f(d.valor,2):f(d.valor,2);
   const rot=d.id==='fcf_margin'?'fcf_margin (FCF÷Receita)':d.id==='fcf_yield'?'fcf_yield (FCF÷Valor de Mercado)':d.id;
   return rot+'='+val+' ['+(d.periodo||'N/D')+', '+(d.data||'s/data')+', '+(d.fonte||'N/D')+']';
  }).join(' ; ');
  if(dadosStr)linhas.push('Indicadores pertinentes: '+dadosStr);
  if(id==='dalio'&&p.historico_sec?.balanco){
   const b=p.historico_sec.balanco;
   linhas.push('Estrutura de balanço SEC ('+(b.formulario||'10-K')+' '+b.exercicio+', '+b.moeda+'): Caixa '+bi(b.caixa,b.moeda)+', Dívida Bruta '+bi(b.divida_bruta,b.moeda)+', PL '+bi(b.patrimonio_liquido,b.moeda));
  }
  if(id==='helmer'&&p.historico_sec?.serie_receita?.length){
   const hs=p.historico_sec;
   linhas.push('SEC 10-K Série Receita ('+hs.fonte+'): '+hs.serie_receita.slice(0,5).map(x=>x.fim+': '+bi(x.valor,mo)).join(' | ')+(hs.cagr_receita_3a!=null?' · CAGR 3a '+f(hs.cagr_receita_3a,2)+'%':''));
  }
  if(id==='helmer'&&p.pares?.length){
   linhas.push('Concorrentes/pares no setor ('+p.pares.length+'): '+p.pares.slice(0,4).map(x=>x.ticker+'(ROIC='+f(x.metricas?.roic,1)+'%,ROE='+f(x.metricas?.roe,1)+'%)').join(' · '));
  }
  return linhas.join('\n');
 }).join('\n\n');
}
// Modelos separados por mercado e atividade. Ausência de classificação não é prova de atividade.
export function modeloGrahamV1014(row,market){
 const s=String(row?.setor||row?.sector||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),d=String(row?.segmento||row?.industry||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),n=String(row?.empresa||row?.company_name||'').toLowerCase();
 const all=s+' '+d+' '+n;
 const tipo=/\b(?:reit|real estate investment trust|fundo imobiliario|fii)\b/.test(all)?'imobiliario':/\b(?:bank|banks|banking|banco|bancos|unibanco|bancorp|bradesco|jpmorgan|citigroup|wells fargo|goldman sachs|morgan stanley)\b/.test(all)?'banco':/\b(?:insurance|insurer|insurers|seguros|seguradora|seguradoras|chubb|allstate)\b/.test(all)?'seguradora':/semiconductor|semicondutor|chipmaker/.test(all)?'semicondutores':/software|saas|cloud computing/.test(s+' '+d)?'software':/technology|tecnologia|electronic technology/.test(s)?'tecnologia':/oil|gas|petroleo|mining|mineracao|commodity|commodities|steel|siderurgia/.test(s+' '+d)?'ciclico':/finance|financial|financeir/.test(s)?'financeiro_indefinido':'geral';
 const moeda=market==='US'?'USD':'BRL',juros=market==='US'?'Fed Funds e Treasury; sem taxa atual presumida':'Selic e curva DI; sem taxa atual presumida';
 const check={
 banco:['ROE e P/VP associados a retorno sustentável','Capital regulatório CET1, inadimplência e provisões','Margem financeira, depósitos e liquidez','P/L e distribuição de capital'],
 seguradora:['ROE e P/VP','Índice combinado, reservas técnicas e solvência','Resultado de subscrição versus resultado financeiro','Capital e distribuição'],
 imobiliario:['FFO/AFFO por ação e preço/FFO ou preço/AFFO','Ocupação, contratos, dívida e vencimentos','Distribuição coberta por AFFO','NAV e cap rates quando documentados'],
 semicondutores:['ROIC, margem bruta e FCF','Ciclo de estoques, capacidade, capex e clientes','Crescimento normalizado e concentração','Forward P/E, EV/FCF e diluição'],
 software:['Crescimento e margem de FCF','Receita recorrente, retenção e unit economics quando divulgados','SBC, diluição líquida e recompras','EV/FCF, Forward P/E e PEG com crescimento positivo'],
 tecnologia:['ROIC e margem de FCF','Crescimento, reinvestimento, capex e concorrência','SBC, diluição e retorno total','Forward P/E, PEG e EV/FCF quando aplicáveis'],
 ciclico:['Lucro e FCF normalizados ao longo do ciclo','Custo de produção, sensibilidade a preços e capex','Dívida e vencimentos no cenário adverso','Múltiplos normalizados, nunca julgar barato pelo pico do ciclo'],
 financeiro_indefinido:['Identificar primeiro a atividade financeira','ROE e estrutura de capital','Qualidade dos ativos e liquidez','Evitar múltiplos industriais até identificar atividade'],
 geral:['ROIC versus custo de capital quando comprovado','Margens, conversão de caixa e crescimento','Dívida, liquidez, vencimentos e governança','Valuation relativo e absoluto conforme dados']
 }[tipo];
 return {tipo,moeda,juros,check,metodo:market==='US'?'Qualidade + crescimento + caixa + retorno líquido ao acionista; múltiplos adequados ao setor; DCF somente com fluxo, reinvestimento, desconto e premissas explícitas.':'Qualidade + caixa + ciclo + endividamento; dividendos recorrentes e Graham/Bazin somente quando aplicáveis; DCF com premissas explícitas.'};
}
const restricted=new Set(['banco','seguradora','imobiliario','financeiro_indefinido']);
const multiples=new Set(['pl','pvp','ev_ebitda','forward_pe','ev_fcf','peg_ratio','price_sales','price_ffo','price_affo']);
const applicable=(tipo,k)=>!restricted.has(tipo)|| (tipo==='imobiliario'?['price_ffo','price_affo','ffo','affo','pvp','dividend_yield','interest_coverage','debt_equity','net_debt_ebitda','div_liq_ebitda','market_cap_usd','valor_mercado_brl','preco_referencia'].includes(k):['roe','pl','pvp','forward_pe','dividend_yield','total_shareholder_yield','cet1','net_interest_margin','combined_ratio','payout','payout_implicito','market_cap_usd','valor_mercado_brl','preco_referencia','lpa','vpa','dpa_12m'].includes(k));
// A existência de uma data SEC global não prova origem de cada valor. Exigir linhagem individual.
const secProof=(r,k)=>{
 const p=r?.linhagem_indicadores?.[k];
 if(!Array.isArray(p)||!p.length||!p.every(x=>/^\d{10}-\d{2}-\d{6}$/.test(String(x?.documento_id||''))&&date(x?.competencia)&&date(x?.publicado_em)&&x.competencia<=x.publicado_em&&typeof x.valor_reportado==='number'&&Number.isFinite(x.valor_reportado)))return null;
 const latest=[...p].sort((a,b)=>b.competencia.localeCompare(a.competencia))[0];
 return {competencia:latest.competencia,publicado_em:latest.publicado_em,documento_id:latest.documento_id};
};

const perto=(a,b)=>!!a&&!!b&&Math.abs(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))<=7*86400000;
const sector=r=>txt(r?.setor||r?.sector,100),issuer=r=>txt(r?.emissor_cnpj||r?.cik||r?.empresa||r?.company_name,180).toLowerCase();
const dateFor=(r,k)=>secProof(r,k)?.competencia||date(r.fundamentais_em);
export function perfilGrahamV1014(t,snapshot,{stale=false,now=Date.now()}={}){
 if(snapshot?.market!==t.market||snapshot.universe_complete!==true||!Array.isArray(snapshot.universe_rows))return null;
 const ts=Date.parse(snapshot.last_update||'');
 if(!Number.isFinite(ts)||ts>now+300000||now-ts>7*86400000)return null;
 const row=snapshot.universe_rows.find(x=>x.ticker===t.ticker);if(!row)return null;
 const metricas=metrics(row);if(!Object.keys(metricas).length)return null;
 const modelo=modeloGrahamV1014(row,t.market);
 const hoje=new Date(now).toISOString().slice(0,10),fonte=txt(row.fonte_principal,150)||'Research público · Cloudflare/GitHub';
 const dados=Object.entries(metricas).map(([id,valor])=>{
  const ref=dateFor(row,id),proof=secProof(row,id),sec=proof&&proof.publicado_em<=hoje;
  const data=ref&&ref<=hoje?ref:null;
  return {id,valor,data,fonte:sec?'SEC EDGAR XBRL · linhagem informada (sem recálculo)':'Snapshot Research · origem individual não certificada',periodo:id==='forward_pe'?'projetado':id==='pl'?'TTM conforme provedor':id==='pvp'?'patrimônio conforme provedor':'não confirmado',...(sec?{documento:proof}:{}),aplicavel:applicable(modelo.tipo,id),utilizavel:!!data&&(!multiples.has(id)||valor>0)};
 });
 const setor=sector(row),empresa=txt(row.empresa||row.company_name,180),ref=date(row.fundamentais_em),identity=issuer(row);
 const seen=new Set(identity?[identity]:[]),pares=[];
 // Somente universo de mesmo mercado, setor e data de referência; uma linha por emissor.
 if(setor&&identity&&ref&&ref<=hoje&&!stale){
  for(const p of snapshot.universe_rows){
   // v1053: a rotina atualiza só parte das empresas por dia; aceita pares com até 7 dias de diferença.
   if(p.ticker===t.ticker||sector(p)!==setor||!perto(date(p.fundamentais_em),ref)||!issuer(p)||seen.has(issuer(p))||modeloGrahamV1014(p,t.market).tipo!==modelo.tipo)continue;
   const ind=txt(row.segmento||row.industry,100),indP=txt(p.segmento||p.industry,100);if(ind&&ind!==indP)continue;
   const m=Object.fromEntries(PEERS.flatMap(k=>num(p[k])===null||!applicable(modelo.tipo,k)||(multiples.has(k)&&(p[k]<=0||!(row[k]>0)))||(secProof(p,k)||secProof(row,k)?dateFor(p,k)!==dateFor(row,k):!perto(dateFor(p,k),dateFor(row,k)))||Boolean(secProof(p,k))!==Boolean(secProof(row,k))?[]:[[k,p[k]]]));
   if(!Object.keys(m).length)continue;
   seen.add(issuer(p));pares.push({ticker:txt(p.ticker,12),metricas:m});if(pares.length===12)break;
  }
 }
 // v1053: setor com menos de 3 pares → amostra ampla do mesmo mercado e mesmo modelo (ex.: todas as não financeiras).
 let amostra='setor';
 if(pares.length<3&&identity&&ref&&ref<=hoje&&!stale){
  amostra='mercado';
  for(const p of snapshot.universe_rows){
   if(pares.length>=20)break;
   if(p.ticker===t.ticker||!perto(date(p.fundamentais_em),ref)||!issuer(p)||seen.has(issuer(p))||modeloGrahamV1014(p,t.market).tipo!==modelo.tipo)continue;
   const m=Object.fromEntries(PEERS.flatMap(k=>num(p[k])===null||!applicable(modelo.tipo,k)||(multiples.has(k)&&(p[k]<=0||!(row[k]>0)))?[]:[[k,p[k]]]));
   if(!Object.keys(m).length)continue;seen.add(issuer(p));pares.push({ticker:txt(p.ticker,12),metricas:m});
  }
 }
 const d=date(row.data_competencia_balanco),pub=date(row.documento_balanco_publicado_em),url=txt(row.documento_balanco_url,600);
 const documento=d&&pub&&d<=pub&&pub<=hoje&&/^https:\/\/(?:dados\.cvm\.gov\.br|www\.rad\.cvm\.gov\.br)\//.test(url)?{competencia:d,publicado_em:pub,url,tipo:txt(row.documento_balanco_tipo,12)}:null;
 const lacunas=[];
 for(const [name,keys] of [['Rentabilidade',['roe','roic']],['Caixa',['fcf_yield','fcf_margin']],['Endividamento',['div_liq_ebitda','net_debt_ebitda']],['Valuation',['pl','pvp','forward_pe','ev_fcf']],['Crescimento',['revenue_growth_yoy','eps_growth_yoy']]])if(!keys.some(k=>Object.hasOwn(metricas,k)))lacunas.push(name+' sem indicador no snapshot');
 if(!ref)lacunas.push('Data dos indicadores do provedor não informada');
 if(!documento&&!row.sec_facts_at)lacunas.push('Competência documental não identificada');
 if(pares.length<3)lacunas.push('Amostra comparável insuficiente');
 else if(amostra==='mercado')lacunas.push('Setor com poucas empresas na base: comparação feita com a mediana do mercado (mesmo modelo de avaliação)');
 if(!Array.isArray(row.serie_receita_sec))lacunas.push('Série histórica não incluída; não inferir tendência de longo prazo de um snapshot');
 if(t.market==='US')lacunas.push('DCF e margem de segurança intrínseca exigem fluxo normalizado, reinvestimento, custo de capital e premissas; não inferir de múltiplos.');
 if(modelo.tipo==='banco'&&!Object.hasOwn(metricas,'cet1'))lacunas.push('CET1 e qualidade de crédito não comprovados');
 if(modelo.tipo==='seguradora'&&!Object.hasOwn(metricas,'combined_ratio'))lacunas.push('Índice combinado e solvência não comprovados');
 if(modelo.tipo==='imobiliario'&&!Object.hasOwn(metricas,'affo'))lacunas.push('AFFO e cobertura de distribuição não comprovados');
 if(['software','tecnologia','semicondutores'].includes(modelo.tipo)&&!Object.hasOwn(metricas,'stock_based_compensation'))lacunas.push('Remuneração em ações e diluição líquida não comprovadas');
 const valuationInput={};for(const k of ['preco_referencia','lpa','vpa','dpa_12m','pl','pvp','dividend_yield'])if(Object.hasOwn(metricas,k))valuationInput[k]=metricas[k];
 const perfilOut={...t,empresa,setor,modelo,data:new Date(ts).toISOString(),fonte:'Research público · Cloudflare/GitHub',metricas,dados,pares,amostra,documento,...(Array.isArray(row.serie_receita_sec)?{serie_receita_sec:row.serie_receita_sec,cagr_receita_3a_sec:row.cagr_receita_3a_sec??null}:{}),defasado:stale||!ref||Date.parse(ref+'T00:00:00Z')>now||now-Date.parse(ref+'T00:00:00Z')>7*86400000,lacunas,valuationInput,referencia_indicadores:ref||null};
 const valCen=calcularValuationCenariosV1549(perfilOut);
 if(valCen)perfilOut.valuation_cenarios=valCen;
 return perfilOut;
}
/* v1550: motor determinístico de valuation por cenários (DCF 5a + perpetuidade, sensibilidade WACC/g, múltiplos comparáveis e auditoria de premissas ausentes). */
export function calcularValuationCenariosV1549(perfil){
 const m=perfil?.metricas||{},tipo=perfil?.modelo?.tipo||'geral';
 if(['banco','seguradora','imobiliario','fii'].includes(tipo))return null;
 const preco=Number(m.preco_referencia);
 if(!Number.isFinite(preco)||preco<=0)return null;
 const r2=v=>Math.round(v*100)/100;
 const med=arr=>{const s=arr.filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);if(!s.length)return null;const k=Math.floor(s.length/2);return s.length%2?s[k]:(s[k-1]+s[k])/2;};
 const lpa=Number.isFinite(m.lpa)&&m.lpa>0?m.lpa:(Number.isFinite(m.pl)&&m.pl>0?preco/m.pl:null);
 const lpaFwd=Number.isFinite(m.forward_pe)&&m.forward_pe>0?preco/m.forward_pe:null;
 const acoesDil=Number.isFinite(m.diluted_shares)&&m.diluted_shares>0?m.diluted_shares:null;
 const fcfAbs=Number.isFinite(m.free_cash_flow_ttm)&&m.free_cash_flow_ttm>0?m.free_cash_flow_ttm:(Number.isFinite(m.free_cash_flow)&&m.free_cash_flow>0?m.free_cash_flow:null);
 const fcfAcao=acoesDil&&fcfAbs?fcfAbs/acoesDil:(Number.isFinite(m.fcf_yield)&&m.fcf_yield>0&&m.fcf_yield<50?preco*(m.fcf_yield/100):null);
 const baseCalculo=acoesDil&&fcfAbs?'FCF TTM auditado ÷ Ações diluídas':'FCF/ação implícito (Preço × FCF Yield)';
 const balSec=perfil?.historico_sec?.balanco||null;
 const divLiqAbs=balSec&&Number.isFinite(balSec.divida_bruta)&&Number.isFinite(balSec.caixa)?balSec.divida_bruta-balSec.caixa:(Number.isFinite(perfil?.historico_cvm?.divida_liquida)?perfil.historico_cvm.divida_liquida:null);
 const lacunasDcf=[];
 if(!acoesDil)lacunasDcf.push('ações diluídas ausentes no snapshot (modelo opera em FCF/ação implícito, sem ponte EV → Equity)');
 if(!fcfAbs)lacunasDcf.push('FCF absoluto TTM ausente no snapshot (usado proxy FCF/ação = Preço × FCF Yield)');
 if(divLiqAbs==null)lacunasDcf.push('dívida líquida absoluta ausente (não ajustada na ponte de valor da firma)');
 const pares=Array.isArray(perfil?.pares)?perfil.pares:[];
 const medPl=med(pares.map(p=>Number(p?.metricas?.pl)));
 const medFwd=med(pares.map(p=>Number(p?.metricas?.forward_pe)));
 const multiplos_pares=(medPl&&lpa)||(medFwd&&lpaFwd)?{
  amostra_pares:pares.length,
  ...(medPl&&lpa?{mediana_pl_pares:r2(medPl),preco_por_pl_pares:r2(lpa*medPl)}:{}),
  ...(medFwd&&lpaFwd?{mediana_fwd_pe_pares:r2(medFwd),preco_por_fwd_pe_pares:r2(lpaFwd*medFwd)}:{}),
 }:null;
 let dcf_cenarios=null;
 if(fcfAcao&&fcfAcao>0){
  const isUS=perfil?.market==='US'||perfil?.modelo?.moeda==='USD';
  const waccBase=isUS?9.3:14.5;
  const gRev=Number.isFinite(m.revenue_growth_yoy)&&m.revenue_growth_yoy>0?m.revenue_growth_yoy:null;
  const gEps=Number.isFinite(m.eps_growth_yoy)&&m.eps_growth_yoy>0?m.eps_growth_yoy:null;
  const gAncora=Math.max(4,Math.min(18,gRev!=null&&gEps!=null?(gRev*0.6+gEps*0.4):(gRev??gEps??8)));
  const rodar=(nome,g5,wacc,gTerm,comSerie=false)=>{
   const r=wacc/100,g=g5/100,gt=gTerm/100;
   if(r<=gt+0.015)return null;
   let pv=0,cf=fcfAcao;
   const proj=[];
   for(let t=1;t<=5;t++){cf*=(1+g);pv+=cf/Math.pow(1+r,t);if(comSerie)proj.push(r2(cf));}
   const tv=(cf*(1+gt))/(r-gt);
   const justo=pv+tv/Math.pow(1+r,5);
   if(!Number.isFinite(justo)||justo<=0)return null;
   const ms=((justo-preco)/justo)*100;
   const up=((justo-preco)/preco)*100;
   return {cenario:nome,crescimento_5a_pct:r2(g5),taxa_desconto_pct:r2(wacc),crescimento_terminal_pct:r2(gTerm),...(comSerie?{fcf_projetado_5a:proj}:{}),preco_justo:r2(justo),margem_seguranca_pct:r2(ms),upside_pct:r2(up)};
  };
  const gBase5=gAncora*0.8;
  const pes=rodar('pessimista',Math.max(3,gAncora*0.55),waccBase+1.0,2.5);
  const base=rodar('base',gBase5,waccBase,3.0,true);
  const oti=rodar('otimista',Math.min(20,gAncora*1.05),Math.max(6.0,waccBase-0.5),3.5);
  const sensibilidade=base?{
   wacc_mais_1pp:rodar('base_wacc+1pp',gBase5,waccBase+1.0,3.0),
   wacc_menos_1pp:rodar('base_wacc-1pp',gBase5,Math.max(5.0,waccBase-1.0),3.0),
   g_terminal_mais_05pp:rodar('base_g+0.5pp',gBase5,waccBase,3.5),
   g_terminal_menos_05pp:rodar('base_g-0.5pp',gBase5,waccBase,2.5),
  }:null;
  if(pes&&base&&oti)dcf_cenarios={fcf_por_acao_base:r2(fcfAcao),moeda:isUS?'USD':'BRL',pessimista:pes,base,otimista:oti,...(sensibilidade?{sensibilidade}:{})};
 }
 if(!multiplos_pares&&!dcf_cenarios)return null;
 return {
  preco_atual:r2(preco),
  base_calculo:baseCalculo,
  ...(lpa?{lpa_implicito:r2(lpa)}:{}),
  ...(fcfAcao?{fcf_por_acao_implicito:r2(fcfAcao)}:{}),
  ...(acoesDil?{acoes_diluidas:acoesDil}:{}),
  ...(divLiqAbs!=null?{divida_liquida_absoluta:r2(divLiqAbs)}:{}),
  ...(multiplos_pares?{multiplos_pares}:{}),
  ...(dcf_cenarios?{dcf_cenarios}:{}),
  formula_dcf:'Σ [FCF_t / (1 + WACC)^t] + [FCF_5 × (1 + g) / (WACC − g)] / (1 + WACC)^5',
  formula_margem_seguranca:'(Preço Justo − Preço Atual) ÷ Preço Justo',
  formula_upside:'(Preço Justo − Preço Atual) ÷ Preço Atual',
  ...(lacunasDcf.length?{lacunas_dcf:lacunasDcf}:{}),
  nota_independencia:'Referência quantitativa calculada pelo motor sobre FCF/ação e múltiplos dos pares; avalie e critique as premissas de forma independente.',
 };
}
// FII é uma categoria de ativo distinta de ações/REITs. Nunca inferir pelo sufixo 11.
const FII_FIELDS={cotacao:'preco_referencia',p_vp:'pvp',dy:'dividend_yield',ffo_yield:'ffo_yield',valor_mercado:'valor_mercado_brl',liquidez:'liquidez',qtd_imoveis:'qtd_imoveis',preco_m2:'preco_m2',aluguel_m2:'aluguel_m2',cap_rate:'cap_rate',vacancia:'vacancia'};
function fiiMetrics(r){
 const tijolo=r.tipo==='Tijolo';
 return Object.fromEntries(Object.entries(FII_FIELDS).flatMap(([k,id])=>{
  const v=num(r[k]);if(v===null||v<0||(['cotacao','p_vp'].includes(k)&&v<=0))return [];
  if(!tijolo&&['qtd_imoveis','preco_m2','aluguel_m2','cap_rate','vacancia'].includes(k))return [];
  if(['preco_m2','aluguel_m2','cap_rate','qtd_imoveis'].includes(k)&&v===0)return [];
  if(k==='vacancia'&&(v>100||!(r.qtd_imoveis>0)))return [];
  return [[id,v]];
 }));
}
export function perfilFiiGrahamV1014(t,snapshot,{now=Date.now()}={}){
 if(t.market!=='BR'||snapshot?.versao!==1||!Array.isArray(snapshot.rows))return null;
 const ts=Date.parse(snapshot.gerado_em||'');if(!Number.isFinite(ts)||ts>now+300000||now-ts>7*86400000)return null;
 const row=snapshot.rows.find(x=>x.ticker===t.ticker);
 if(!row||!['Tijolo','Papel','Híbrido','FOF'].includes(row.tipo))return null;
 const metricas=fiiMetrics(row);if(!Object.keys(metricas).length)return null;
 const tipo=row.tipo,ref=new Date(ts).toISOString().slice(0,10),segmento=txt(row.segmento,100),defasado=now-ts>3*86400000;
 const check={
  Tijolo:['Ocupação física e financeira, localização e qualidade dos imóveis','WAULT, reajustes, revisões, concentração de inquilinos e vencimentos','Capex, dívida, NOI recorrente e cobertura dos rendimentos','P/VP, cap rate e risco de reavaliação patrimonial'],
  Papel:['Qualidade dos CRIs, devedores, garantias, LTV e inadimplência','Indexadores CDI/IPCA, duration, spread e concentração','Receita recorrente versus amortizações e eventos extraordinários','P/VP, marcação a mercado, risco de crédito e liquidez'],
  'Híbrido':['Composição tijolo/papel e exposição por segmento','Vacância e contratos da parcela imobiliária','Crédito, garantias e indexadores da parcela de recebíveis','Resultado recorrente, alavancagem e liquidez'],
  FOF:['Carteira de FIIs, concentração e sobreposição','Desconto patrimonial dos fundos investidos e do próprio FOF','Taxas em duplicidade, giro e liquidez','Rendimento recorrente versus ganho de capital e reservas']
 }[tipo];
 const fonte='Fundamentus · snapshot público de FIIs via GitHub/Cloudflare';
 const dados=Object.entries(metricas).map(([id,valor])=>({id,valor,data:ref,fonte,periodo:'coleta do snapshot; competência não informada',aplicavel:true,utilizavel:true}));
 const pares=[];
 if(!defasado&&segmento&&segmento!=='Outros'){
  for(const p of snapshot.rows){
   if(p.ticker===t.ticker||p.tipo!==tipo||p.segmento!==segmento||pares.some(x=>x.ticker===p.ticker))continue;
   const m=fiiMetrics(p),metricas=Object.fromEntries(['pvp','dividend_yield','ffo_yield','cap_rate','vacancia'].filter(k=>Object.hasOwn(m,k)).map(k=>[k,m[k]]));
   if(Object.keys(metricas).length)pares.push({ticker:txt(p.ticker,12),metricas});if(pares.length===12)break;
  }
 }
 const lacunas=['Classificação e valores do provedor; competência dos relatórios gerenciais não confirmada','Rendimento histórico não comprova recorrência, distribuição futura ou valor justo','Não calcular spread DY nominal menos NTN-B real: taxa de referência do arquivo não certificada e bases incompatíveis','Dívida, vencimentos, cobertura de distribuições e emissões exigem relatório gerencial'];
 if(tipo==='Tijolo')lacunas.push('WAULT, concentração de locatários, vacância financeira e capex não comprovados');
 if(tipo==='Papel')lacunas.push('LTV, garantias, devedores, inadimplência, indexadores e duration não comprovados');
 if(tipo==='Híbrido'||tipo==='FOF')lacunas.push('Composição da carteira, concentração, taxas e resultado por estratégia não comprovados');
 if(pares.length<3)lacunas.push('Amostra de fundos do mesmo tipo e segmento insuficiente');
 return {...t,classe:'FII',empresa:t.ticker,setor:segmento,subtipo_fii:tipo,modelo:{tipo:'fii',moeda:'BRL',juros:'Selic, CDI, IPCA e NTN-B; comparar rendimentos em bases equivalentes, sem taxa atual presumida',check,metodo:'Renda recorrente, patrimônio, qualidade dos ativos, riscos e liquidez. P/VP não equivale a valor intrínseco; sem Graham/Bazin de ações ou DCF sem insumos.'},data:new Date(ts).toISOString(),fonte,metricas,dados,pares,documento:null,defasado,lacunas,valuationInput:{},referencia_indicadores:ref};
}

// Fora do runtime Workers (testes em Node) as leituras de rede do GitHub ficam desligadas.
// v1053 — histórico oficial CVM (DFP 2016–2025, gerado no GitHub Actions): LPA, VPA, DPA, dividendos,
// payout, crescimento e dívida líquida por exercício. Cache em memória do isolate e na borda.
let cvmMem1053=null;
export async function historicoCvmV1053(ctx){
 if(cvmMem1053&&Date.now()-cvmMem1053.t<1800000)return cvmMem1053.d;
 const url='https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/cvm-historico.json';
 const cache=globalThis.caches?.default,key=new Request(url+'?v1053=1');
 let res=cache?await cache.match(key):null;
 if(!res){
  const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)return null;
  const body=await r.text();if(body.length>12000000)return null;
  res=new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=43200'}});
  if(cache)ctx?.waitUntil?.(cache.put(key,res.clone()));
 }
 const d=await res.json();if(!d?.tickers||!d?.empresas)return null;
 cvmMem1053={t:Date.now(),d};return d;
}
export function cvmPerfilV1053(ticker,h){
 const cnpj=h?.tickers?.[ticker],e=cnpj&&h.empresas?.[cnpj];if(!e?.a)return null;
 const anos=Object.keys(e.a).filter(y=>/^\d{4}$/.test(y)).sort();
 const ult=[...anos].reverse().find(y=>e.a[y].acoes>0&&Number.isFinite(e.a[y].luc)&&Number.isFinite(e.a[y].pl));if(!ult)return null;
 const a=e.a[ult],r2=x=>Number.isFinite(x)?Math.round(x*10000)/10000:null;
 const porAcao=(y,k)=>e.a[y]?.acoes>0&&Number.isFinite(e.a[y][k])?e.a[y][k]/e.a[y].acoes:null;
 const cagr=(k,n)=>{const y0=String(+ult-n),v0=e.a[y0]?.[k],v1=a[k];return v0>0&&v1>0?(Math.pow(v1/v0,1/n)-1)*100:null;};
 const ult5=anos.filter(y=>+y>+ult-5&&+y<=+ult);
 const somaD=ult5.reduce((x,y)=>x+(e.a[y].dvd||0),0),somaL=ult5.reduce((x,y)=>x+(e.a[y].luc>0?e.a[y].luc:0),0);
 const dl=Number.isFinite(a.div)?a.div-(a.cx||0):null;
 return {ano:ult,competencia:ult+'-12-31',fonte:'CVM · DFP '+ult+' (conta oficial, escala MIL convertida)',empresa:e.n,setor_cvm:e.s,
  lpa:r2(porAcao(ult,'luc')),vpa:r2(porAcao(ult,'pl')),dpa:r2(porAcao(ult,'dvd')),
  dividendos_anuais:ult5.map(y=>({ano:y,dpa:r2(porAcao(y,'dvd'))})).filter(x=>x.dpa!==null),
  payout_medio_5a:somaL>0?r2(somaD/somaL*100):null,
  cagr_receita_3a:r2(cagr('rec',3)),cagr_lucro_3a:r2(cagr('luc',3)),cagr_receita_5a:r2(cagr('rec',5)),
  divida_liquida:dl,divida_liquida_pl:dl!==null&&a.pl>0?r2(dl/a.pl):null,roe_cvm:a.pl>0&&Number.isFinite(a.luc)?r2(a.luc/a.pl*100):null,
  serie:anos.map(y=>({ano:y,receita:e.a[y].rec??null,lucro:e.a[y].luc??null,pl:e.a[y].pl??null,dividendos:e.a[y].dvd??null}))};
}
export function enriquecerCvmV1053(p,c){
 if(!p||!c||p.market!=='BR'||p.classe==='FII')return p;
 // v1539 (Ondas 3/4): TTM como padrão; CVM DFP entra apenas como fallback ou histórico anual, sempre rotulado.
 const faltandoTtm=k=>!Number.isFinite(p.metricas?.[k]);
 const novos=[
  ...(faltandoTtm('lpa')?[['lpa',c.lpa]]:[]),
  ...(faltandoTtm('vpa')?[['vpa',c.vpa]]:[]),
  ...(faltandoTtm('dpa_12m')?[['dpa_12m',c.dpa]]:[]),
  ['payout_medio_5a',c.payout_medio_5a],['cagr_receita_3a',c.cagr_receita_3a],['cagr_lucro_3a',c.cagr_lucro_3a],['divida_liquida_pl',c.divida_liquida_pl]
 ].filter(([,v])=>v!==null&&Number.isFinite(v));
 const rotAnual=id=>['lpa','vpa','dpa_12m'].includes(id)?'DFP anual '+c.ano+' (sem TTM disponível)':'exercício '+c.ano+' (anual)';
 const dados=p.dados.filter(d=>!novos.some(([k])=>k===d.id)).concat(novos.map(([id,valor])=>({id,valor,data:c.competencia,fonte:c.fonte,periodo:rotAnual(id),aplicavel:true,utilizavel:true,documento:{tipo:'DFP',competencia:c.competencia}})));
 const metricas={...p.metricas,...Object.fromEntries(novos)};
 const valuationInput={...p.valuationInput};
 for(const [k,v] of [['lpa',c.lpa],['vpa',c.vpa],['dpa_12m',c.dpa]])if(!Number.isFinite(valuationInput[k])&&v!==null&&Number.isFinite(v))valuationInput[k]=v;
 const preco=p.metricas?.preco_referencia,extra=[];
 if(!Number.isFinite(p.metricas?.roe)&&Number.isFinite(c.roe_cvm))extra.push(['roe',c.roe_cvm]);
 if(!Number.isFinite(p.metricas?.pl)&&preco>0&&c.lpa>0)extra.push(['pl',Math.round(preco/c.lpa*100)/100]);
 if(!Number.isFinite(p.metricas?.pvp)&&preco>0&&c.vpa>0)extra.push(['pvp',Math.round(preco/c.vpa*100)/100]);
 for(const [id,valor] of extra){metricas[id]=valor;dados.push({id,valor,data:c.competencia,fonte:c.fonte+(id==='roe'?' (lucro ÷ patrimônio)':' com preço de referência atual'),periodo:'DFP anual '+c.ano+' (sem TTM disponível)',aplicavel:true,utilizavel:true});}
 const tem=k=>Object.hasOwn(metricas,k);
 const lacunas=p.lacunas.filter(l=>!/^Crescimento sem indicador|^Série histórica não incluída/.test(l)&&!(/^Endividamento sem indicador/.test(l)&&tem('divida_liquida_pl'))&&!(/^Rentabilidade sem indicador/.test(l)&&tem('roe'))&&!(/^Valuation sem indicador/.test(l)&&(tem('pl')||tem('pvp'))));
 if(c.ano<String(new Date().getUTCFullYear()-1))lacunas.push('Último exercício CVM disponível é '+c.ano+'; LPA/VPA/DPA anuais podem estar defasados');
 return {...p,dados,metricas,valuationInput,lacunas,historico_cvm:{ano:c.ano,fonte:c.fonte,dividendos_anuais:c.dividendos_anuais,payout_medio_5a:c.payout_medio_5a,cagr_receita_3a:c.cagr_receita_3a,cagr_lucro_3a:c.cagr_lucro_3a,cagr_receita_5a:c.cagr_receita_5a,divida_liquida:c.divida_liquida,roe_cvm:c.roe_cvm,serie:c.serie}};
}
// v1053 — fundamentos anuais SEC (GitHub Actions) com linhagem por indicador mesclados ao snapshot dos EUA.
let secMem1053=null;
export async function secFundamentosV1053(ctx){
 if(secMem1053&&Date.now()-secMem1053.t<1800000)return secMem1053.d;
 const url='https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/sec-fundamentos.json';
 const cache=globalThis.caches?.default,key=new Request(url+'?v1053=1');
 let res=cache?await cache.match(key):null;
 if(!res){
  const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)return null;
  const body=await r.text();if(body.length>6000000)return null;
  res=new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=21600'}});
  if(cache)ctx?.waitUntil?.(cache.put(key,res.clone()));
 }
 const d=await res.json();if(!d?.tickers)return null;
 secMem1053={t:Date.now(),d};return d;
}
const SEC_CAMPOS=['revenue_growth_yoy','eps_growth_yoy','fcf_margin','buyback_yield','total_shareholder_yield','stock_based_compensation'];
export function mesclarSecV1053(snapshot,sec){
 if(!sec?.tickers||!Array.isArray(snapshot?.universe_rows))return snapshot;
 const rows=snapshot.universe_rows.map(r=>{
  const x=sec.tickers[r.ticker];if(!x||(x.cik&&r.cik&&String(x.cik).padStart(10,'0')!==String(r.cik).padStart(10,'0')))return r;
  const o={...r,linhagem_indicadores:{...(r.linhagem_indicadores||{}),...(x.linhagem_indicadores||{})}};
  for(const k of SEC_CAMPOS)if(typeof x[k]==='number'&&Number.isFinite(x[k])&&(x.linhagem_indicadores?.[k]||k==='buyback_yield'&&x.linhagem_indicadores?.total_shareholder_yield))o[k]=x[k];
  if(!o.sec_facts_at&&x.retorno_exercicio)o.sec_facts_at=x.retorno_exercicio;
  if(Array.isArray(x.serie_receita)&&x.serie_receita.length>=3)o.serie_receita_sec=x.serie_receita;
  if(typeof x.cagr_receita_3a==='number')o.cagr_receita_3a_sec=x.cagr_receita_3a;
  return o;
 });
 return {...snapshot,universe_rows:rows};
}
const deps1053={};
export function configurarGrahamV1053(d){Object.assign(deps1053,d||{});}
export async function snapshotGithubV1053(market,ctx){
 if(market!=='BR'&&market!=='US')return null;
 const url='https://raw.githubusercontent.com/meudiariotrade/diario-trader/screeners-dados/dados-publicos/screeners-'+market+'.json';
 const cache=globalThis.caches?.default,key=new Request(url+'?v1053=1');
 let res=cache?await cache.match(key):null;
 if(!res){
  const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)return null;
  const body=await r.text();if(body.length>2500000)return null;
  res=new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=1800'}});
  if(cache)ctx?.waitUntil?.(cache.put(key,res.clone()));
 }
 const d=await res.json();
 return d?.ok===true&&d.market===market&&d.universe_complete===true&&d.pipeline_origin==='github-actions-public'&&Array.isArray(d.universe_rows)?d:null;
}
export async function carregarGrahamV1014(env,ctx,q,load=servePublicSnapshot,loadFiis,max=3){
 const targets=tickersGrahamV1014(q,max),cache=new Map();
 const fiis=loadFiis&&targets.some(t=>t.market==='BR'&&/11B?$/.test(t.ticker))?Promise.resolve().then(()=>loadFiis()).then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null);
 return (await Promise.all(targets.map(async t=>{
  try{
   if(t.market==='BR'&&/11B?$/.test(t.ticker)){
    const f=await fiis;
    if(f?.rows?.some(x=>x.ticker===t.ticker))return perfilFiiGrahamV1014(t,f);
   }
   if(!cache.has(t.market))cache.set(t.market,(async()=>{
    const r=await load(new Request('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market='+t.market+'&snapshot=1&universe=1'),env,ctx);
    const kv=r.ok?{snapshot:await r.json(),stale:r.headers.get('X-Snapshot-Stale')==='1'}:null;
    // v1053: KV vencido ou ausente → lê o snapshot público direto do GitHub (cache de borda de 30 min).
    let out=kv;
    if(!kv||kv.stale){const gh=await (deps1053.github||(globalThis.caches?.default?snapshotGithubV1053:async()=>null))(t.market,ctx).catch(()=>null);if(gh&&Date.parse(gh.last_update||'')>Date.parse(kv?.snapshot?.last_update||''))out={snapshot:gh,stale:false};}
    if(out&&t.market==='US'){const sec=await (deps1053.sec||(globalThis.caches?.default?secFundamentosV1053:async()=>null))(ctx).catch(()=>null);if(sec)out={...out,snapshot:mesclarSecV1053(out.snapshot,sec)};}
    return out;
   })());
   const data=await cache.get(t.market);
   const perfil=data?perfilGrahamV1014(t,data.snapshot,{stale:data.stale}):null;
   if(perfil&&t.market==='BR'){const h=await (deps1053.cvm||(globalThis.caches?.default?historicoCvmV1053:async()=>null))(ctx).catch(()=>null);return enriquecerCvmV1053(perfil,cvmPerfilV1053(t.ticker,h));}
   return perfil;
  }catch{return null}
 }))).filter(Boolean);
}
export const PROTOCOLO_GRAHAM_V1014='Graham deve formar tese própria e condicional sobre qualidade, vantagem competitiva, margens, rentabilidade, caixa, dívida e valuation. Use SOMENTE indicadores dos perfis fornecidos, distinguindo data do snapshot, referência do indicador e competência documental; não associe documento CVM a métrica sem linhagem comprovada. Não invente histórico, preço atual, múltiplo, preço justo, WACC, margem de segurança ou projeção. Não trate múltiplo projetado como realizado. Indicadores de bancos/seguradoras exigem ROE, capital e qualidade de crédito; não aplicar EV/EBITDA como regra universal. Para EUA use USD, Fed/Treasuries, crescimento, FCF e retorno total ao acionista; Brasil BRL, Selic/DI. Compare apenas mesmo mercado/setor e base; pares são amostra não representativa. Descreva números apenas quando presentes e sem cálculos de valuation: o cliente calcula com fórmulas existentes. Se dados faltarem, declare quais; informe catalisador, risco e invalidação. Não dê ordem de compra ou venda. Use o modelo setorial de cada perfil: bancos (CET1, crédito, ROE/P/VP), seguradoras (índice combinado, solvência), REITs (FFO/AFFO, cobertura e ocupação), software (receita recorrente, retenção, SBC e diluição), semicondutores (estoques, capex e ciclo), cíclicas (lucro/caixa normalizado). Nos EUA priorize crescimento sustentável, ROIC, FCF, Forward P/E, PEG e EV/FCF quando aplicáveis; remuneração em ações, dividendos e recompras líquidas, nunca penalize automaticamente DY baixo. FCF/EV não é FCF yield sobre capital próprio. Diferencie desconto relativo de margem intrínseca, preço em USD de retorno convertido em BRL; não use Bazin ou número de Graham automaticamente nos EUA. Nunca suponha WACC, taxa Treasury, crescimento ou diluição. Em empresa sem lucro/FCF positivo não use múltiplos negativos como sinal de oportunidade. Para FIIs brasileiros identificados na base própria, diferencie tijolo, papel, híbridos e FOF. Não use P/L, ROIC ou número de Graham como critério padrão de FII. Não atribua vacância zero a fundo de papel, não invente WAULT, LTV, crédito ou cobertura. DY alto pode ser não recorrente; P/VP baixo não é margem intrínseca; não subtraia DY nominal de juro real NTN-B. Para cada ativo: tese, evidências, qualidade, riscos, valuation, cenário alternativo, catalisador e invalidação. Quando houver historico_cvm (DFP oficial: LPA, VPA, dividendos por ação de 5 anos, payout médio, crescimento de receita e lucro em 3 anos, dívida líquida/patrimônio e série anual) ou serie_receita_sec, use-os para julgar tendência, consistência de dividendos e ciclo, citando o exercício. Diga claramente se a ação parece cara, justa ou barata frente ao próprio histórico e à amostra comparável.';
/* v1767 — Ficha do app (base única: a mesma da ficha, dos Rankings, do PDF e do Terminal), enviada pelo aparelho.
 * Os números dela substituem os do arquivo público da coleta no perfil do ativo, para Graham e todo o Conselho lerem
 * o que o app mostra agora (preço único, 12 meses do balanço da CVM, preço justo do motor único). Só números,
 * conferidos aqui: campo conhecido, finito e dentro de limites largos; o resto é ignorado. */
const FICHA_CAMPOS_V1767=['preco_referencia','pl','pvp','ev_ebitda','roe','roic','margem_ebitda','margem_liquida','div_liq_ebitda','fcf_yield','dividend_yield','dividendo_pago','payout_implicito','revenue_growth_yoy','eps_growth_yoy','lpa','vpa','valor_mercado_brl'];
const FICHA_PJ_V1767=['justo','graham','bazin','gordon','yield_bazin_pct','margem_pct'];
const okNum1767=(v,lim=1e14)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<lim?v:null;
/* v1833: contas de analista que o app faz dos trimestres da CVM (src/shared/analista-contas-v1833.js). Só frases prontas. */
export const CAMPOS_ANALISTA_V1833=Object.freeze(['fonte','origem_do_lucro','repete','preco_embute','se_errar','e_se','cambio']);
export const PROTOCOLO_ANALISTA_V1833='CONTAS DE ANALISTA: "contas_de_analista" traz contas do app, já feitas com os trimestres da CVM; use-as antes dos múltiplos e não recalcule. "e_se" já traz as contas que juntam dois números (P/L com outro lucro, dividendo sobre o lucro, dívida no valor da firma, juro maior, margem antes e agora): cite o número dali; para outro tamanho, parta dele e mostre a conta. Raciocine nesta ordem: 1) de onde veio a mudança do lucro; 2) o que dela deve se repetir; 3) o que o preço de hoje já conta; 4) o que precisa ser verdade para o preço estar certo; 5) quanto o lucro muda se essa premissa falhar. Quando o lucro de 12 meses está longe do normal ou veio de fora da operação, diga que P/L e ROE ficam distorcidos e para que lado. Conclua só o que as contas sustentam e diga o que as derrubaria. "cambio" é o efeito medido do dólar e das commodities no preço da ação: use só o que está medido e, quando disser que não há ligação firme, não suponha uma.';
export function normalizarFichaAppV1767(arr,max=3){
 const out=new Map();
 for(const x of (Array.isArray(arr)?arr:[]).slice(0,Math.max(1,Math.min(5,Number(max)||3)))){
  const us=txt(x?.ticker,12).toUpperCase();
  if(x?.mercado==='US'&&/^[A-Z][A-Z.]{0,5}$/.test(us)&&obj1767(x?.analista)){const an={};for(const k of CAMPOS_ANALISTA_V1833){const v=txt(x.analista[k],900);if(v)an[k]=v;}if(an.origem_do_lucro||an.cambio)out.set(us,{ticker:us,soContas:true,analista:an});continue;} // v1839: nos EUA entram só as contas de analista; os indicadores seguem os do servidor
  const tk=txt(x?.ticker,12).toUpperCase();if(!/^[A-Z]{4}\d{1,2}$/.test(tk)||x?.mercado!=='BR')continue;
  const ind={};for(const k of FICHA_CAMPOS_V1767){const v=okNum1767(x?.indicadores?.[k]);if(v!==null)ind[k]=v;}
  if(!(ind.preco_referencia>0))continue;
  const pj={};for(const k of FICHA_PJ_V1767){const v=okNum1767(x?.preco_justo?.[k],1e7);if(v!==null)pj[k]=v;}
  const amostra={};for(const [k,a] of Object.entries(obj1767(x?.amostra)?x.amostra:{}))if(FICHA_CAMPOS_V1767.includes(k)&&okNum1767(a?.mediana)!==null&&Number.isInteger(a?.n)&&a.n>=3&&a.n<=400)amostra[k]={mediana:a.mediana,n:a.n};
  const an={};if(obj1767(x?.analista))for(const k of CAMPOS_ANALISTA_V1833){const v=txt(x.analista[k],900);if(v)an[k]=v;}
  out.set(tk,{ticker:tk,...(an.origem_do_lucro||an.cambio?{analista:an}:{}),setor:txt(x?.setor,80),balanco:date(x?.balanco),nota:okNum1767(x?.nota,101),colhido_em:txt(x?.colhido_em,40),indicadores:ind,preco_justo:Object.keys(pj).length?pj:null,amostra});
 }
 return out;
}
function obj1767(x){return x&&typeof x==='object'&&!Array.isArray(x);}
export function aplicarFichaAppV1767(perfis,fichaApp,max=3){
 const F=fichaApp instanceof Map?fichaApp:normalizarFichaAppV1767(fichaApp,max);
 if(!F.size||!Array.isArray(perfis))return perfis;
 return perfis.map(p=>{
  const fu=p&&p.market==='US'?F.get(p.ticker):null;if(fu?.soContas)return {...p,contas_de_analista:fu.analista};
  const f=p&&p.market==='BR'&&p.classe!=='FII'?F.get(p.ticker):null;if(!f)return p;
  const fonte='Ficha do app · base única (CVM, 12 meses'+(f.balanco?' até '+f.balanco:'')+'; preço único)';
  const metricas={...p.metricas,...f.indicadores};
  const ids=new Set(Object.keys(f.indicadores));
  const dados=(p.dados||[]).filter(d=>!ids.has(d.id)).concat(Object.entries(f.indicadores).map(([id,valor])=>({id,valor,data:f.balanco||null,fonte,periodo:id==='preco_referencia'?'agora':id==='valor_mercado_brl'?'preço único':'12 meses',aplicavel:true,utilizavel:!multiples.has(id)||valor>0})));
  const valuationInput={...p.valuationInput};for(const k of ['preco_referencia','lpa','vpa','pl','pvp','dividend_yield'])if(Object.hasOwn(f.indicadores,k))valuationInput[k]=f.indicadores[k];
  const lacunas=(p.lacunas||[]).filter(l=>!(Object.keys(f.amostra).length&&/^Amostra comparável insuficiente|^Setor com poucas empresas/.test(l))&&!/^Data dos indicadores do provedor/.test(l));
  const novo={...p,setor:f.setor||p.setor,metricas,dados,valuationInput,lacunas,defasado:false,fonte_app_v1767:true,snapshot_atualizado_em:f.colhido_em||p.snapshot_atualizado_em||p.data,referencia_indicadores:f.balanco||p.referencia_indicadores,...(f.preco_justo?{preco_justo_app:f.preco_justo}:{}),...(Object.keys(f.amostra).length?{amostra_app:f.amostra}:{}),...(f.nota!==null?{nota_app:f.nota}:{}),...(f.analista?{contas_de_analista:f.analista}:{})};
  const vc=calcularValuationCenariosV1549(novo);if(vc)novo.valuation_cenarios=vc;else delete novo.valuation_cenarios;
  return novo;
 });
}
export const PROTOCOLO_FICHA_APP_V1767='Perfil com fonte_app_v1767=true traz os números da ficha do app (a mesma que o usuário vê): valem acima de qualquer outro número do mesmo indicador. Preço justo do app (preco_justo_app) é a conta oficial: cite-o como está, com o rendimento do Bazin informado (yield_bazin_pct), sem recalcular nem trocar por 6%. Compare com amostra_app (mediana do mesmo segmento, com n). Se o contexto trouxer [O QUE MUDOU DESDE O ÚLTIMO RELATÓRIO], responda primeiro o que mudou, item por item, e diga se o veredito muda; sem esse bloco e com pergunta de comparação, diga que não há relatório anterior guardado.';
