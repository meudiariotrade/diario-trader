'use strict';
// v897 — processamento público exclusivamente no GitHub Actions.
// Cloudflare KV distribui snapshots; nenhuma chamada ao Supabase ou acesso a dados privados.
// Nunca inventar score, período, fonte ou resultado de documentação oficial.
const fs=require('node:fs');
const path=require('node:path');
const input=path.resolve(process.env.SCREENERS_INPUT_DIR||'.screeners-import');
const output=path.resolve(process.env.SCREENERS_OUTPUT_DIR||'.screeners-output');
const edge='https://diario-screeners-quant.lucianosilva43567.workers.dev';
const I=require('../src/analysis/screeners-inteligencia.js');
const sourceAgeHours=48;
const minRows={BR:150,US:600};
const columns={
 BR:['name','description','sector','market_cap_basic','return_on_equity','return_on_invested_capital','price_earnings_ttm',
 'dividends_yield_current','dividend_payout_ratio_ttm','price_book_fq','enterprise_value_ebitda_current',
 'free_cash_flow_ttm','net_margin_ttm','gross_margin_ttm','net_debt_to_ebitda_fq','RSI','EMA200','close','Perf.1Y','Perf.1M','average_volume_30d_calc'],
 US:['name','description','sector','market_cap_basic','return_on_equity','return_on_invested_capital',
 'price_earnings_forward_fy','price_earnings_growth_ttm','enterprise_value_to_free_cash_flow_ttm',
 'free_cash_flow_ttm','total_revenue_ttm','price_sales_current','dividends_yield_current',
 'net_debt_to_ebitda_fq','RSI','EMA200','close','Perf.1Y','Perf.1M','average_volume_30d_calc',
 'earnings_per_share_diluted_yoy_growth_ttm','price_earnings_ttm','price_book_fq','enterprise_value_ebitda_current','net_margin_ttm','gross_margin_ttm','dividend_payout_ratio_ttm']
};
function readJson(p){try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch{return null}}
function clean(x){return String(x??'').trim().toUpperCase()}
function finite(x){return typeof x==='number'&&Number.isFinite(x)?x:null}
function dec(x,n=4){return x==null||!Number.isFinite(x)?null:+x.toFixed(n)}
function parseTime(x){const t=Date.parse(String(x||''));return Number.isFinite(t)?t:0}
function valid(data,m,baseline=0){
 return data&&data.ok===true&&data.market===m&&data.universe_complete===true&&
 Array.isArray(data.universe_rows)&&Array.isArray(data.rows)&&data.universe_rows.length>=Math.max(minRows[m],baseline)&&
 data.universe_rows.every(r=>r&&/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(r.ticker)&&r.ativo_elegivel===true)&&
 typeof data.last_update==='string'&&parseTime(data.last_update)>0&&!('user_id' in data)&&!('owned' in data);
}
async function request(url,options={},ms=15000){
 const r=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(ms)});
 if(r.status===429||r.status===403)throw Error('Fonte bloqueada/limitada HTTP '+r.status);
 if(!r.ok)throw Error('Fonte HTTP '+r.status);
 return r;
}
async function bootstrap(m){
 const stored=readJson(path.join(input,m+'.json'));
 if(valid(stored,m))return stored;
 const url=edge+'/v1/screeners?market='+m+'&snapshot=1&universe=1';
 const r=await request(url,{},15000),data=await r.json();
 if(!valid(data,m))throw Error('Falha no snapshot inicial Cloudflare '+m);
 return data;
}
function score(m,row){
 const v=I.diagnostics(m,row,Date.now(),null);
 if(!v||v.modelScore==null)return null;
 return {total:v.modelScore,model:v.expectedVersion||v.modelVersion||null};
}
function update(row,patch,m,source,date){
 let changed=false;
 for(const [key,val] of Object.entries(patch)){
  if(val===undefined||val===null||val===''||!Number.isFinite(val)&&typeof val==='number')continue;
  const same=val&&typeof val==='object'?JSON.stringify(row[key])===JSON.stringify(val):row[key]===val;
  if(!same){row[key]=val;changed=true;}
 }
 if(!changed)return false;
 const sc=score(m,row);if(sc?.total!=null){
  row[m==='BR'?'score_quant_br':'score_quant_us']=sc.total;
  if(sc.model&&typeof sc.model==='string')row.score_model_version=sc.model;
 }
 if(date){row.fonte_principal=source;row.tecnicos_em=date;row.fundamentais_em=date}
 else if(!row.fonte_principal)row.fonte_principal=source;
 row.updated_at=new Date().toISOString();
 return true;
}
function scannerFields(m,ticker,item){
 const cols=columns[m],d=Array.isArray(item.d)?item.d:[];
 const idx=x=>cols.indexOf(x),n=x=>finite(d[idx(x)]),text=x=>typeof d[idx(x)]==='string'?d[idx(x)]:null;
 const price=n('close'),ema=n('EMA200'),year=n('Perf.1Y'),month=n('Perf.1M');
 const momentum=year!=null&&month!=null&&month>-99?dec(((1+year/100)/(1+month/100)-1)*100,3):null;
 const common={roe:n('return_on_equity'),roic:n('return_on_invested_capital'),dividend_yield:n('dividends_yield_current'),
  rsi_14:n('RSI'),momentum_12_1:momentum,dist_mm200_pct:price!=null&&ema>0?dec((price/ema-1)*100,3):null};
 if(m==='BR'){
  const cap=n('market_cap_basic'),fcf=n('free_cash_flow_ttm'),payout=n('dividend_payout_ratio_ttm');
  Object.assign(common,{empresa:text('description')?.slice(0,180),setor:text('sector'),valor_mercado_brl:cap,
   preco_referencia:price,pl:n('price_earnings_ttm'),pvp:n('price_book_fq'),
   ev_ebitda:n('enterprise_value_ebitda_current'),fcf_yield:cap>0&&fcf!=null?dec(fcf/cap*100):null,
   payout_implicito:payout!=null&&payout!==0?payout:null,
   div_liq_ebitda:n('net_debt_to_ebitda_fq'),margem_liquida:n('net_margin_ttm'),margem_bruta:n('gross_margin_ttm'),
   liquidez_diaria_brl:price>0&&n('average_volume_30d_calc')!=null?dec(price*n('average_volume_30d_calc'),2):null});
 }else{
  const rev=n('total_revenue_ttm'),fcf=n('free_cash_flow_ttm'),cap=n('market_cap_basic');
  Object.assign(common,{company_name:text('description')?.slice(0,180),sector:text('sector'),
   market_cap_usd:cap,forward_pe:n('price_earnings_forward_fy'),
   preco_referencia:price>0?price:null,pl:n('price_earnings_ttm'),pvp:n('price_book_fq'),
   ev_ebitda:n('enterprise_value_ebitda_current'),margem_liquida:n('net_margin_ttm'),margem_bruta:n('gross_margin_ttm'),
   fcf_yield:cap>0&&fcf!=null?dec(fcf/cap*100):null,payout_implicito:n('dividend_payout_ratio_ttm'),
   preco_referencia_em:price>0?new Date().toISOString():null,
   peg_ratio:n('price_earnings_growth_ttm'),ev_fcf:n('enterprise_value_to_free_cash_flow_ttm'),
   price_sales:n('price_sales_current'),fcf_margin:rev>0&&fcf!=null?dec(fcf/rev*100):null,
   eps_growth_yoy:n('earnings_per_share_diluted_yoy_growth_ttm'),
   net_debt_ebitda:n('net_debt_to_ebitda_fq'),
   avg_daily_volume_usd:price>0&&n('average_volume_30d_calc')!=null?dec(price*n('average_volume_30d_calc'),2):null});
 }
 return Object.fromEntries(Object.entries(common).filter(([k,v])=>v!==null&&v!==undefined&&v!==''));
}
const EXTRA_BR=['PRIO3','B3SA3','RECV3','RRRP3','CSAN3','UGPA3','VBBR3','PETR3','VALE3','ITUB4','ITSA4','BBDC3','BBDC4','BBAS3','SANB11','BPAC11',
 'ABEV3','WEGE3','RENT3','LREN3','MGLU3','RADL3','RDOR3','HAPV3','FLRY3','SUZB3','KLBN11','GGBR4','GOAU4','CSNA3','USIM5','CMIN3','BRAP4',
 'ELET3','ELET6','EQTL3','CPLE6','CMIG4','TAEE11','EGIE3','ENGI11','SBSP3','CPFE3','NEOE3','AURE3','TIMS3','VIVT3','EMBR3','RAIL3','CCRO3',
 'MULT3','CYRE3','EZTC3','MRVE3','JBSS3','BRFS3','MRFG3','BEEF3','SMTO3','SLCE3','ASAI3','CRFB3','PCAR3','NTCO3','AZZA3','ALOS3','COGN3',
 'YDUQ3','HYPE3','TOTS3','LWSA3','CXSE3','BBSE3','IRBR3','PSSA3','CIEL3','SULA11','BRKM5','UNIP6','DXCO3','POMO4','TUPY3','GMAT3','VAMO3',
 'PETZ3','SOMA3','AZUL4','GOLL4','STBP3','PORT3','ENEV3','ALUP11','TRPL4','SAPR11','CSMG3','ODPV3','QUAL3','FESA4','KEPL3','INTB3'];
// v1527: o TradingView não devolve Perf.1Y/Perf.1M para parte das ações (ex.: PRIO3). Sem momentum o grupo
// Momentum fica vazio, a nota BR não é calculada e o valor antigo ficava parado. Essas linhas são medidas
// com os fechamentos diários do Yahoo Finance (mesma definição 12-1: 12 meses sem o último mês).
const semMomentumTV=new Set();
function momentumDeFechamentos(ts,closes){
 const pts=[];for(let i=0;i<ts.length;i++){const c=finite(closes[i]);if(c>0&&Number.isFinite(ts[i]))pts.push([ts[i]*1000,c])}
 if(pts.length<200)return null;
 const fim=pts[pts.length-1][0],dia=86400000;
 const ate=(alvo)=>{let r=null;for(const p of pts){if(p[0]<=alvo)r=p;else break}return r};
 const t1=ate(fim-30*dia),t12=ate(fim-365*dia);
 if(!t1||!t12||t12[0]<pts[0][0]||fim-t12[0]>380*dia)return null;
 return dec((t1[1]/t12[1]-1)*100,3);
}
async function momentumYahoo(m,rows,limite=700){
 const alvo=rows.filter(r=>semMomentumTV.has(m+':'+r.ticker)||finite(r.momentum_12_1)===null).slice(0,limite);
 const hoje=new Date().toISOString().slice(0,10);let updates=0,falhas=0,i=0;
 const um=async(row)=>{
  const sym=m==='BR'?row.ticker+'.SA':String(row.ticker).replace('.','-');
  for(const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
   try{
    const r=await request('https://'+host+'/v8/finance/chart/'+encodeURIComponent(sym)+'?range=14mo&interval=1d&includePrePost=false',
     {headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'}},12000);
    const j=await r.json(),res=j?.chart?.result?.[0];
    const mom=momentumDeFechamentos(res?.timestamp||[],res?.indicators?.quote?.[0]?.close||[]);
    if(mom===null){falhas++;return}
    if(update(row,{momentum_12_1:mom,momentum_fonte:'Yahoo Finance · fechamentos diários (12-1)',momentum_em:hoje},m,'Yahoo Finance · momentum (GitHub)',null))updates++;
    return;
   }catch{}
  }
  falhas++;
 };
 const workers=Array.from({length:6},async()=>{while(i<alvo.length){const row=alvo[i++];await um(row)}});
 await Promise.all(workers);
 return {alvo:alvo.length,updates,falhas};
}
/* v1704: oscilação de 12 meses (pilar Estabilidade da nota BR). Desvio dos retornos mensais com proventos, sem o mês em aberto. Uma leitura por ação por dia. */
function volatilidadeDeMeses(ts,adj,hoje){
 const mes=t=>new Date(t*1000).toISOString().slice(0,7),m=new Map();ts.forEach((t,i)=>{const v=finite(adj[i]);if(v>0&&mes(t)<hoje.slice(0,7))m.set(mes(t),v)});
 const v=[...m.values()].slice(-13),r=v.slice(1).map((x,i)=>x/v[i]-1);if(r.length<9)return null;
 const me=r.reduce((a,b)=>a+b,0)/r.length;return dec(Math.sqrt(r.reduce((a,x)=>a+(x-me)**2,0)/(r.length-1))*Math.sqrt(12)*100,2);
}
async function volatilidadeYahoo(rows){
 const hoje=new Date().toISOString().slice(0,10),alvo=rows.filter(r=>r.volatilidade_em!==hoje);let i=0,updates=0,falhas=0;
 await Promise.all(Array.from({length:6},async()=>{while(i<alvo.length){const row=alvo[i++];let ok=false;
  for(const host of ['query1','query2'])try{const j=await (await request('https://'+host+'.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(row.ticker+'.SA')+'?range=2y&interval=1mo',{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'}},12000)).json(),x=j?.chart?.result?.[0];
   const v=volatilidadeDeMeses(x?.timestamp||[],x?.indicators?.adjclose?.[0]?.adjclose||[],hoje);if(v!==null&&update(row,{volatilidade_12m:v,volatilidade_em:hoje},'BR','Yahoo Finance · oscilação (GitHub)',null))updates++;ok=true;break}catch{}
  if(!ok)falhas++}}));
 return {alvo:alvo.length,updates,falhas};
}
async function scanner(m,rows){
 const chunkSize=40,now=new Date().toISOString().slice(0,10);
 const errors=[];let updates=0,blocked=false;
 for(let k=0;k<rows.length;k+=chunkSize){
  const part=rows.slice(k,k+chunkSize);
  const tickers=m==='BR'?part.map(r=>'BMFBOVESPA:'+r.ticker):
   part.flatMap(r=>{const ex=String(r.exchange||'').toUpperCase();return ['NYSE','NASDAQ','AMEX'].includes(ex)?[ex+':'+r.ticker]:['NYSE:'+r.ticker,'NASDAQ:'+r.ticker,'AMEX:'+r.ticker]});
  try{
   const r=await request('https://scanner.tradingview.com/'+(m==='BR'?'brazil':'america')+'/scan',{
    method:'POST',headers:{'Content-Type':'application/json',Origin:'https://www.tradingview.com',
     Referer:'https://www.tradingview.com/'},
    body:JSON.stringify({symbols:{tickers,query:{types:[]}},columns:columns[m]})},18000);
   const d=await r.json();if(!Array.isArray(d.data))throw Error('Scanner sem dados');
   const mapped=new Map(part.map(x=>[x.ticker,x]));
   for(const item of d.data){
    const ticker=clean(String(item.s||'').split(':').pop()),row=mapped.get(ticker);
    if(!row)continue;
    const patch=scannerFields(m,ticker,item);
    if(patch.momentum_12_1==null)semMomentumTV.add(m+':'+ticker);
    if(Object.keys(patch).length<3)continue; // v1409: não descartar bancos/seguradoras/Units com menos campos industriais
    if(update(row,patch,m,'TradingView · screener (GitHub)',now))updates++;
   }
  }catch(e){errors.push(String(e.message||e).slice(0,110));
   if(/429|403|bloqueada|limitada/.test(String(e))) {blocked=true;break}}
 }
 return {updates,errors:errors.slice(0,5),blocked};
}
function secEvidence(row,doc){
 if(!doc||!/^0*\d{1,10}$/.test(String(doc.cik||'')))return false;
 const map={revenue_growth_yoy:'revenue_growth_yoy',eps_growth_yoy:'eps_growth_yoy',
  fcf_margin:'fcf_margin',buyback_yield:'buyback_yield',total_shareholder_yield:'total_shareholder_yield'};
 const extraCampos=['eps_growth_qoq','eps_growth_yoy_q','eps_acceleration','eps_growth_annual_3y','eps_anos_positivos_3a','revenue_growth_qoq','revenue_growth_yoy_q','shares_outstanding'];
 const patch={};for(const [key,field] of Object.entries(map)){
  if(finite(doc[field])===null)continue;
  const proof=doc.linhagem_indicadores?.[field];
  if(!Array.isArray(proof)||!proof.length)continue;
  patch[key]=doc[field];
 }
 // Onda F (C3): propaga campos trimestrais e CAGR 3a para CAN SLIM/SEPA (compacto, sem duplicar provas pesadas no snapshot de borda)
 for(const k of extraCampos){if(finite(doc[k])!==null)patch[k]=doc[k];}
 if(!Object.keys(patch).length)return false;
 // v1529: o snapshot leva só a prova dos indicadores que ele carrega. A linhagem de 'balanco' e de
 // 'stock_based_compensation' (≈1,5 MB) continua em dados-publicos/sec-fundamentos.json; com ela o US passava
 // de 3 MB e a coleta parava desde 11/12 ("Snapshot maior que a borda: US").
 if(doc.linhagem_indicadores){const l={};for(const k of Object.keys(map))if(Array.isArray(doc.linhagem_indicadores[k]))l[k]=doc.linhagem_indicadores[k];patch.linhagem_indicadores=l}
 if(/^\d{4}-\d{2}-\d{2}$/.test(String(doc.retorno_exercicio||'')))
  patch.sec_facts_at=doc.retorno_exercicio;
 if(!row.cik)patch.cik=doc.cik;
 return update(row,patch,'US','SEC EDGAR XBRL (GitHub)',null);
}

/* v1409: recuperação determinística de indicadores BR ausentes a partir da CVM DFP (sem sobrescrever dados válidos). */
function enrichBRFromCvm(rows){
 const cvm=readJson('dados-publicos/cvm-historico.json');
 if(!cvm?.tickers||!cvm?.empresas)return {updates:0,reason:'CVM histórico ausente'};
 let updates=0;
 for(const row of rows){
  const cnpj=cvm.tickers[row.ticker];const emp=cnpj&&cvm.empresas[cnpj];
  if(!emp?.a)continue;
  const anos=Object.keys(emp.a).map(Number).filter(Number.isFinite).sort((a,b)=>a-b);
  if(!anos.length)continue;
  const ult=emp.a[String(anos[anos.length-1])]||{};
  const patch={};
  if(finite(row.roe)===null&&finite(ult.luc)!==null&&finite(ult.pl)>0)patch.roe=dec((ult.luc/ult.pl)*100,2);
  if(finite(row.margem_liquida)===null&&finite(ult.luc)!==null&&finite(ult.rec)>0)patch.margem_liquida=dec((ult.luc/ult.rec)*100,2);
  // v1527: margem EBITDA do último exercício (EBIT 3.05 + D&A do DFC) ÷ receita 3.01, tudo do mesmo ano.
  const anoUlt=anos[anos.length-1];
  if((finite(row.margem_ebitda)===null||/^CVM/.test(String(row.margem_ebitda_fonte||'')))&&finite(ult.ebit)!==null&&finite(ult.da)!==null&&finite(ult.rec)>0){
   const mg=(ult.ebit+Math.abs(ult.da))/ult.rec*100;
   if(mg>-100&&mg<100){patch.margem_ebitda=dec(mg,2);patch.margem_ebitda_fonte='CVM DFP '+anoUlt+' · (EBIT + D&A) ÷ receita'}
  }
  // v1527: proventos pagos por ano (DFC 6.03) ÷ ações atuais, para a média de Bazin de 3 a 5 anos.
  if(!Array.isArray(row.dividendos_anuais)||/^CVM/.test(String(row.dividendos_anuais_fonte||''))){
   const acoesAtual=[...anos].reverse().map(a=>finite(emp.a[String(a)]?.acoes)).find(x=>x>0);
   if(acoesAtual){
    const lista=[];
    for(const a of [...anos].reverse()){const v=emp.a[String(a)]?.dvd;if(v===undefined||v===null||!Number.isFinite(Number(v)))break;lista.push({ano:a,dpa:dec(Math.abs(Number(v))/acoesAtual,4)});if(lista.length===5)break}
    if(lista.length>=3){patch.dividendos_anuais=lista.reverse();patch.dividendos_anuais_fonte='CVM DFP · DFC 6.03 (pagos no ano) ÷ ações de '+anoUlt}
   }
  }
  if(!row.setor&&emp.s)patch.setor=emp.s;
  if(!row.empresa&&emp.n)patch.empresa=emp.n;
  if(Object.keys(patch).length&&update(row,patch,'BR','CVM DFP · recuperação automática (v1409)',null))updates++;
 }
 return {updates,companies:Object.keys(cvm.tickers).length,asOf:cvm.gerado_em||null};
}

/* v1699: Fiscal dos Dados na saída da coleta. Todos que leem o snapshot (app, Workers, PDFs, notas) recebem a linha conferida.
 * O valor bruto fica em _bruto1699; na próxima rodada a linha volta ao bruto antes de receber a coleta nova. */
const Fiscal=require('../src/shared/dados-certificados-v1699.js');
function voltarAoBruto(rows){rows.forEach((r,i)=>{if(r?._bruto1699)rows[i]=Fiscal.desfazer(r)});return rows}
function certificarSaida(m,rows){
 const f=m==='BR'?readJson('dados-publicos/fiscal-dados.json'):readJson('dados-publicos/sec-fundamentos.json'),s12=m==='US'?readJson('dados-publicos/sec-12m.json')?.empresas||{}:null;let n=0;
 const out=rows.map(row=>{try{
  const x=m==='BR'?f?.br?.[row.ticker]:f?.tickers?.[row.ticker];if(m==='BR'&&!x)return row;
  const r=m==='BR'?Fiscal.aplicar(row,x):Fiscal.aplicarUS(row,x,Fiscal.fichaUS(row.ticker,s12[row.ticker]));n++;
  /* v1702: a margem de caixa vem da ficha da SEC; a prova anual dela só ocupava espaço e o arquivo tem teto de 3 MB na borda. */
  if(r.fiscal?.of&&r.linhagem_indicadores?.fcf_margin){const {fcf_margin:_,...l}=r.linhagem_indicadores;r.linhagem_indicadores=l}
  const sc=score(m,r);if(sc?.total!=null){r[m==='BR'?'score_quant_br':'score_quant_us']=sc.total;if(typeof sc.model==='string')r.score_model_version=sc.model}
  return r}catch{return row}});
 return {rows:out,certificadas:n};
}
function enrichUS(rows){
 const sec=readJson('dados-publicos/sec-fundamentos.json');
 if(!sec?.tickers||!sec.gerado_em)return {updates:0,reason:'SEC público ausente'};
 let updates=0;for(const row of rows)if(secEvidence(row,sec.tickers[row.ticker]))updates++;
 return {updates,companies:Object.keys(sec.tickers).length,asOf:sec.gerado_em};
}
function cvmEvidence(row,registry){
 if(!registry||!Array.isArray(registry.emissores))return false;
 const exact=String(row.emissor_cnpj||'').replace(/\D/g,''),name=String(row.empresa||'').normalize('NFD')
 .replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim().toUpperCase();
 if(!name||!exact)return false;
 const found=registry.emissores.find(x=>x.cnpj===exact&&x.nomes?.some(z=>String(z).normalize('NFD')
 .replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim().toUpperCase()===name));
 if(!found)return false;
 // Apenas prova de identidade cadastral: jamais inferir índices a partir de documentos.
 return false;
}
function enrichBR(rows){
 // Paridade documental: ticker->CNPJ oficial do histórico CVM e DRE ITR/DFP do mesmo CNPJ.
 // Não transformar receita, lucro ou linhagem isolados em TTM/ROE homologados.
 const hist=readJson('dados-publicos/cvm-historico.json');
 const reg=readJson('dados-publicos/cvm-emissores-2026.json');
 const dre=readJson('dados-publicos/cvm-dre-2026.json');
 if(!hist?.tickers||!Array.isArray(reg?.emissores)||!Array.isArray(dre?.documentos))
  return {updates:0,source:'CVM sem pacote público consistente'};
 const ids=new Set(reg.emissores.filter(x=>/^\d{14}$/.test(String(x.cnpj||''))).map(x=>x.cnpj));
 const docMap=new Map();
 for(const d of dre.documentos){
  if(!ids.has(d.cnpj)||!['ITR','DFP'].includes(d.formulario)||
   !/^\d{4}-\d{2}-\d{2}$/.test(String(d.competencia))||
   !/^\d{4}-\d{2}-\d{2}$/.test(String(d.publicado_em))||
   d.competencia>d.publicado_em||d.publicado_em>new Date().toISOString().slice(0,10)||
   !/^\d{1,18}$/.test(String(d.documento_id||''))||
   !String(d.documento_url||'').startsWith('https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/'))continue;
  const prev=docMap.get(d.cnpj);
  if(!prev||d.competencia>prev.competencia)docMap.set(d.cnpj,d);
 }
 let updates=0,unverified=0;
 for(const row of rows){
  const cnpj=hist.tickers[row.ticker];if(!ids.has(cnpj))continue;
  const d=docMap.get(cnpj);if(!d){unverified++;continue}
  const patch={emissor_cnpj:cnpj,
   documento_balanco_tipo:d.formulario,documento_balanco_id:String(d.documento_id),
   documento_balanco_url:d.documento_url,documento_balanco_publicado_em:d.publicado_em,
   data_competencia_balanco:d.competencia};
  // Campos originais de DRE preservados apenas como linhagem documental, não como TTM confirmado.
  if(d.linhagem&&typeof d.linhagem==='object')
   patch.documento_linhagem_cvm=d.linhagem;
  if(update(row,patch,'BR','CVM ITR/DFP (GitHub)',null))updates++;
 }
 return {updates,unverified,source:'CVM DRE + cadastro CNPJ',registry:reg.emissores.length,docs:docMap.size};
}
async function mapCik(rows){
 try{
  const r=await request('https://www.sec.gov/files/company_tickers.json',{
   headers:{Accept:'application/json','User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)'}},16000);
  const obj=await r.json();const map=new Map();
  for(const x of Object.values(obj)){
   const t=clean(x?.ticker),cik=Number(x?.cik_str);
   if(/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(t)&&Number.isInteger(cik)&&cik>0)
    map.set(t,String(cik).padStart(10,'0'));
  }
  if(map.size<2000)throw Error('Mapa SEC incompleto');
  let updates=0;for(const row of rows){
   const id=map.get(row.ticker);if(!id)continue;
   if(update(row,{cik:id},'US','SEC · mapa oficial CIK',null))updates++;
  }
  return {updates,available:map.size,source:'SEC company_tickers'};
 }catch(e){return {updates:0,reason:String(e.message||e).slice(0,100)}}
}
async function catalogUS(){
 const sources=[
  ['https://www.nasdaqtrader.com/dynamic/symdir/nasdaqlisted.txt','NASDAQ','Symbol','Security Name'],
  ['https://www.nasdaqtrader.com/dynamic/symdir/otherlisted.txt','NYSE','ACT Symbol','Security Name']
 ];
 const rows=[];for(const [url,exchange,tickerKey,nameKey] of sources){
  const text=await (await request(url,{},16000)).text();
  const lines=text.replace(/\r/g,'').split('\n').filter(x=>x.includes('|'));
  const names=lines.shift()?.split('|')||[];
  const index=Object.fromEntries(names.map((n,i)=>[n,i]));
  for(const line of lines){
   const f=line.split('|'),ticker=clean(f[index[tickerKey]]),name=f[index[nameKey]];
   if(!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(ticker)||!name||f[index['ETF']]==='Y'||f[index['Test Issue']]==='Y')continue;
   if(exchange==='NYSE'&&f[index.Exchange]!=='N')continue;
   rows.push({ticker,company_name:name.slice(0,180),exchange,
    security_type:/\b(UNIT|WARRANT|RIGHT|PREFERRED|NOTE|ETF|ETN|FUND)\b/i.test(name)?'other':'stock'});
  }
 }
 if(rows.length<3000)throw Error('Catálogo Nasdaq incompleto');
 return rows;
}
async function catalogBR(){
 const all=[];
 for(let page=1;page<=6;page++){
  const token=process.env.BRAPI_TOKEN;
  const h={Accept:'application/json'};if(token)h.Authorization='Bearer '+token;
  const obj=await(await request('https://brapi.dev/api/quote/list?type=stock&limit=1500&page='+page,{headers:h},18000)).json();
  const list=obj.stocks||[];
  for(const item of list){
   const ticker=clean(item.stock||item.ticker||item.symbol);
   if(/^[A-Z]{4}\d{1,2}$/.test(ticker))
    all.push({ticker,empresa:String(item.name||item.longName||ticker).slice(0,180),setor:item.sector||null});
  }
  if(!obj.hasNextPage)break;
 }
 if(all.length<150)throw Error('Catálogo B3 incompleto');
 return [...new Map(all.map(r=>[r.ticker,r])).values()];
}
async function documents(rows,m){
 if(m!=='US')return {updates:0,reason:'CVM processada por fonte pública independente'};
 // Dados oficiais por CIK existente; uma prova documental não prova automaticamente métricas.
 const selected=rows.filter(x=>/^\d{10}$/.test(String(x.cik||''))).slice(0,12);
 let updates=0,blocked=false;
 for(const row of selected){
  try{
   const r=await request(edge+'/v1/sec-documento?cik='+encodeURIComponent(row.cik),{},14000);
   const d=await r.json();if(!d?.ok||d.cik!==row.cik||
    !['10-Q','10-K','20-F','40-F','10-Q/A','10-K/A','20-F/A','40-F/A'].includes(d.form)||
    !/^\d{10}-\d{2}-\d{6}$/.test(d.accessionNumber)||!d.documentUrl?.startsWith('https://www.sec.gov/Archives/edgar/data/'))continue;
   const patch={documento_balanco_tipo:d.form,documento_balanco_id:d.accessionNumber,
    documento_balanco_url:d.documentUrl,documento_balanco_publicado_em:d.filingDate,
    data_competencia_balanco:d.reportDate};
   if(update(row,patch,'US','SEC EDGAR Submissions (GitHub)',null))updates++;
  }catch(e){if(/403|429|bloquead|limitad/i.test(String(e))){blocked=true;break}}
 }
 return {updates,blocked,checked:selected.length};
}
async function finnhub(rows){
 const token=process.env.FINNHUB_TOKEN;
 if(!token)return {updates:0,enabled:false,reason:'Sem FINNHUB_TOKEN no GitHub Actions; preserve dados anteriores'};
 let updates=0,blocked=false,attempted=0;
 for(const row of rows.slice(0,12)){
  try{
   const r=await request('https://finnhub.io/api/v1/stock/metric?symbol='+encodeURIComponent(row.ticker)+'&metric=all&token='+encodeURIComponent(token),
    {headers:{Accept:'application/json'}},12500);
   const d=(await r.json()).metric||{},patch={
    forward_pe:finite(d.forwardPE),peg_ratio:finite(d.forwardPEG)??finite(d.pegTTM),
    ev_fcf:finite(d['currentEv/freeCashFlowTTM']),
    ...(row.revenue_growth_yoy==null?{revenue_growth_yoy:finite(d.revenueGrowthTTMYoy)}:{}),
    ...(row.eps_growth_yoy==null?{eps_growth_yoy:finite(d.epsGrowthTTMYoy)}:{})};
   attempted++;if(update(row,patch,'US','Finnhub · métricas oficiais da API',null))updates++;
  }catch(e){if(/403|429|bloquead|limitad/i.test(String(e))){blocked=true;break}}
 }
 return {updates,blocked,attempted,enabled:true};
}
function computeSnapshot(data,m,changes){
 const now=new Date(),base=data.universe_rows;
 const scoreKey=m==='BR'?'score_quant_br':'score_quant_us';
 const sorted=[...base].sort((a,b)=>(Number(b[scoreKey])||-1)-(Number(a[scoreKey])||-1)||a.ticker.localeCompare(b.ticker));
 // Não remover empresas elegíveis só pela indisponibilidade transitória de um feed.
 if(sorted.length<minRows[m])throw Error('Universo encolheu; operação bloqueada');
 const median=key=>{const arr=sorted.map(r=>finite(r[key])).filter(x=>x!==null).sort((a,b)=>a-b);return arr.length?arr[Math.floor((arr.length-1)/2)]:null};
 const sectors=[...new Set(sorted.map(r=>r[m==='BR'?'setor':'sector']).filter(Boolean))].sort();
 const medians={roe:median('roe'),roic:median('roic'),dy:median('dividend_yield'),payout:median('payout_implicito'),
  momentum:median('momentum_12_1'),forward_pe:median('forward_pe'),total_yield:median('total_shareholder_yield')};
 const covered={com_score:sorted.filter(r=>finite(r[scoreKey])!==null).length,com_roic:sorted.filter(r=>finite(r.roic)!==null).length,
  com_roe:sorted.filter(r=>finite(r.roe)!==null).length,
  com_dividendos:sorted.filter(r=>finite(r.dividend_yield)!==null).length,
  com_momentum:sorted.filter(r=>finite(r.momentum_12_1)!==null).length,
  cobertura_media_pct:sorted.reduce((n,r)=>n+(finite(r.cobertura_pct)||0),0)/sorted.length};
 const scatter=sorted.slice(0,180).map(r=>({ticker:r.ticker,roe:r.roe,roic:r.roic,dy:r.dividend_yield,
  payout:r.payout_implicito,pvp:r.pvp,ev_ebitda:r.ev_ebitda,fcf_yield:r.fcf_yield,momentum:r.momentum_12_1,
  forward_pe:r.forward_pe,score:r[scoreKey],cap:r[m==='BR'?'valor_mercado_brl':'market_cap_usd']}));
 const updated=changes>0?now.toISOString():data.last_update;
 return {...data,rows:sorted.slice(0,50),universe_rows:sorted,universe_complete:true,universe_scope:'eligible',
  total:sorted.length,market:m,page:0,page_size:50,coverage:covered,medians,sectors,scatter,
  highlights:sorted.slice(0,4),last_update:updated,snapshot_model:'v897-public-actions',
  pipeline_origin:'github-actions-public',ok:true};
}
async function main(){
 fs.mkdirSync(output,{recursive:true});
 const mode=process.env.SCREENERS_MODE||'rotina';
 const br=await bootstrap('BR'),us=await bootstrap('US');
 for(const d of [br,us])voltarAoBruto(d.universe_rows);
 const src={BR:br,US:us},metrics={};
 let changedBR=0,changedUS=0;
 if(['rotina','fundamentos','enriquecer','precos'].includes(mode)){
  const rotate=Math.floor(Date.now()/(12*3600000));
  const b=br.universe_rows;
  const u=us.universe_rows,chunk=330,start=(rotate%Math.ceil(u.length/chunk))*chunk;
  // v1135: inclui ações líquidas da B3 que faltavam no universo (PRIO3, B3SA3…). Só entram se o scanner trouxer
  // dados reais suficientes; as que vierem vazias são descartadas (nada é inventado).
  const novos=EXTRA_BR.filter(t=>!b.some(r=>r.ticker===t)).map(t=>({ticker:t,ativo_elegivel:true,dados_status:'scanner'}));
  if(novos.length){b.push(...novos)}
  const [rb,ru]=await Promise.all([scanner('BR',b),scanner('US',u.filter(r=>finite(r.preco_referencia)>0).length<u.length*0.8?u:u.slice(start,start+chunk))]);
  if(novos.length){const vazio=new Set(novos.filter(r=>!(finite(r.preco_referencia)>0&&r.empresa)).map(r=>r.ticker));
   br.universe_rows=b.filter(r=>!vazio.has(r.ticker));metrics.universo_novos_BR=novos.length-vazio.size;changedBR+=novos.length-vazio.size}
  metrics.scanner={BR:rb,US:ru};changedBR+=rb.updates;changedUS+=ru.updates;
  const [mb,mu]=await Promise.all([momentumYahoo('BR',br.universe_rows),momentumYahoo('US',us.universe_rows)]);
  const vb=await volatilidadeYahoo(br.universe_rows);console.log('oscilação BR',JSON.stringify(vb));
  metrics.momentum_yahoo={BR:mb,US:mu};changedBR+=mb.updates;changedUS+=mu.updates;
 }
 if(['rotina','cvm','documentos','fundamentos'].includes(mode)){
  const x=enrichBR(br.universe_rows);metrics.cvm=x;changedBR+=x.updates;const h=enrichBRFromCvm(br.universe_rows);metrics.cvm_recuperacao=h;changedBR+=h.updates;
 }
 if(['rotina','mapear_sec','sec','sec_xbrl','fundamentos'].includes(mode)){
  const x=await mapCik(us.universe_rows);metrics.cik=x;changedUS+=x.updates;
 }
 if(['rotina','sec','sec_xbrl','fundamentos','enriquecer'].includes(mode)){
  const q=enrichUS(us.universe_rows);metrics.sec=q;changedUS+=q.updates;
 }
 if(['rotina','documentos','sec','sec_xbrl'].includes(mode)){
  const x=await documents(us.universe_rows,'US');metrics.documentos=x;changedUS+=x.updates;
 }
 if(['rotina','finnhub','enriquecer'].includes(mode)){
  const x=await finnhub(us.universe_rows);metrics.finnhub=x;changedUS+=x.updates;
 }
 if(['catalogo','rotina-semanal'].includes(mode)){
  const cats={generated:new Date().toISOString(),source:{BR:'brapi.dev',US:'Nasdaq Trader'},markets:{}};
  for(const m of ['BR','US']){
   try{cats.markets[m]=m==='BR'?await catalogBR():await catalogUS()}
   catch(e){metrics['catalogo_'+m]={error:String(e.message||e)}}
  }
  if(Object.values(cats.markets).length===2)
   fs.writeFileSync(path.join(output,'catalogo.json'),JSON.stringify(cats));
  metrics.catalogo={BR:cats.markets.BR?.length||0,US:cats.markets.US?.length||0};
 }
 const cb=certificarSaida('BR',br.universe_rows),cu=certificarSaida('US',us.universe_rows);br.universe_rows=cb.rows;us.universe_rows=cu.rows;metrics.fiscal={BR:cb.certificadas,US:cu.certificadas};
 const bFinal=computeSnapshot(br,'BR',changedBR),uFinal=computeSnapshot(us,'US',changedUS);
 if(!valid(bFinal,'BR',br.universe_rows.length)||!valid(uFinal,'US',us.universe_rows.length))
  throw Error('Snapshot de saída incompleto; não alterar nenhum mercado');
 for(const [m,d] of [['BR',bFinal],['US',uFinal]]){
  fs.writeFileSync(path.join(output,m+'.json'),JSON.stringify(d));
  if(fs.statSync(path.join(output,m+'.json')).size>3000000)throw Error('Snapshot maior que a borda: '+m);
 }
 const coberturaTesesUS=uFinal.universe_rows.filter(r=>finite(r.preco_referencia)>0&&finite(r.pl)>0).length;
 const status={coberturaTesesUS,processedAt:new Date().toISOString(),mode,records:{BR:bFinal.universe_rows.length,US:uFinal.universe_rows.length},
  changed:{BR:changedBR,US:changedUS},metrics,
  supabase_requests:0,cache_source:'GitHub Actions -> Cloudflare KV'};
 fs.writeFileSync(path.join(output,'status.json'),JSON.stringify(status,null,2));
 console.log(JSON.stringify(status));
}
if(require.main===module)main().catch(e=>{console.error('COLETA BLOQUEADA: '+String(e.message||e));process.exitCode=1});
module.exports={certificarSaida,voltarAoBruto,valid,scanner,scannerFields,computeSnapshot,secEvidence,enrichBR,mapCik,score,update,volatilidadeDeMeses,volatilidadeYahoo,momentumYahoo};
