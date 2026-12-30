// v1628: Trend Template de Minervini (8 condições) no S&P 500 inteiro.
// Roda no GitHub Actions depois do fechamento de Nova York e grava um JSON público em dados-publicos/.
// Nada vai para o Supabase. Usa o motor canônico (src/analysis/tecnico-engine.js → trendTemplate)
// e calcula a força relativa como percentil contra o próprio S&P 500 (fórmula 40/20/20/20 de 3, 6, 9 e 12 meses).
// MINERVINI_PREVIA=1 só imprime o resumo (usado no PR), sem gravar o arquivo.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const Engine=require('../src/analysis/tecnico-engine.js');
const Canon=require('../src/analysis/estrategias-canonicas-v1585.js');
import {completarSepa} from './minervini-sepa.mjs';
const OUT=path.resolve(process.env.MINERVINI_SAIDA||path.join(__dirname,'../dados-publicos/minervini-sp500.json'));
const LISTA='https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';
const WORKER='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/tecnico-candles?market=US&tf=1d&ticker=';
const HOSTS=['query1.finance.yahoo.com','query2.finance.yahoo.com'];
const PREVIA=process.env.MINERVINI_PREVIA==='1';
const LIMITE=Number(process.env.MINERVINI_LIMITE||0);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

export const SETORES={
 'Information Technology':'Tecnologia','Health Care':'Saúde','Financials':'Financeiro',
 'Consumer Discretionary':'Consumo discricionário','Consumer Staples':'Consumo básico',
 'Communication Services':'Comunicação','Industrials':'Indústria','Energy':'Energia',
 'Materials':'Materiais','Real Estate':'Imobiliário','Utilities':'Utilidades públicas'
};
// Sete Magníficas: guardam também os últimos ~8 meses de velas e médias para o jornal em imagem.
export const MAG7=['AAPL','MSFT','NVDA','GOOGL','AMZN','META','TSLA'];
const GRAF_BARRAS=170;
export function serieGrafico(c,n=GRAF_BARRAS){
 const mmEm=(k,i)=>i+1>=k?c.slice(i+1-k,i+1).reduce((s,x)=>s+x.c,0)/k:null;
 const ini=Math.max(0,c.length-n),out={d:[],o:[],h:[],l:[],c:[],m50:[],m150:[],m200:[]};
 for(let i=ini;i<c.length;i++){
  out.d.push(new Date(c[i].t).toISOString().slice(0,10));
  out.o.push(r2(c[i].o));out.h.push(r2(c[i].h));out.l.push(r2(c[i].l));out.c.push(r2(c[i].c));
  out.m50.push(r2(mmEm(50,i)));out.m150.push(r2(mmEm(150,i)));out.m200.push(r2(mmEm(200,i)));
 }
 return out;
}
export const CONDICOES=['Preço acima da MM50','MM50 acima da MM150','MM150 acima da MM200','Preço acima da MM200',
 'MM200 subindo há 1 mês (21 pregões)','Pelo menos 30% acima da mínima de 52 semanas',
 'No máximo 25% abaixo da máxima de 52 semanas','Força relativa no percentil 70+ do S&P 500'];

export function parseCsv(texto){
 const linhas=[];let campo='',linha=[],aspas=false;
 for(let i=0;i<texto.length;i++){
  const ch=texto[i];
  if(aspas){
   if(ch==='"'){if(texto[i+1]==='"'){campo+='"';i++}else aspas=false}
   else campo+=ch;
  }else if(ch==='"')aspas=true;
  else if(ch===','){linha.push(campo);campo=''}
  else if(ch==='\n'||ch==='\r'){
   if(ch==='\r'&&texto[i+1]==='\n')i++;
   linha.push(campo);campo='';if(linha.some(x=>x!==''))linhas.push(linha);linha=[];
  }else campo+=ch;
 }
 if(campo!==''||linha.length){linha.push(campo);if(linha.some(x=>x!==''))linhas.push(linha)}
 const [cab,...resto]=linhas;
 return resto.map(l=>Object.fromEntries(cab.map((k,i)=>[k.trim(),String(l[i]??'').trim()])));
}

// Mesma fórmula do app (scTrendTemplate): 40% 3 meses, 20% 6, 20% 9 e 20% 12 meses.
export function forcaBruta(closes){
 const n=closes.length,p=closes[n-1];
 const r=k=>n>k&&closes[n-1-k]>0?p/closes[n-1-k]-1:null;
 const r63=r(63),r126=r(126),r189=r(189),r252=r(252);
 if([r63,r126,r189,r252].some(x=>x===null))return null;
 return .4*r63+.2*r126+.2*r189+.2*r252;
}
// Mesmo percentil do tecnico-worker.js (0 a 99, empates contam meio).
export function percentil(valor,lista){
 if(valor==null||lista.length<10)return null;
 const menos=lista.filter(x=>x<valor).length,iguais=lista.filter(x=>x===valor).length;
 return Math.max(0,Math.min(99,Math.round(99*(menos+iguais*.5)/lista.length)));
}
// Barra do dia ainda aberta em Nova York não entra (antes de 16h15 no horário de NY).
export function semBarraAberta(candles,agora=new Date()){
 if(!candles.length)return candles;
 const fmt=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
 const hm=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hour12:false}).format(agora).split(':').map(Number);
 const aberto=hm[0]*60+hm[1]<16*60+15;
 return aberto&&fmt(new Date(candles.at(-1).t))===fmt(agora)?candles.slice(0,-1):candles;
}
// Plano de compra das 8/8 pelo motor canônico SEPA (o mesmo do app): gatilho no topo da última contração,
// stop no fundo dela, limitado a 8% abaixo da entrada (perda máxima de 7 a 8% do Minervini), e alvo em 2,5 vezes
// o risco a partir da entrada. Se o preço já passou do gatilho, a entrada é o fechamento.
export function planoSepa(c,rs){
 let s=null;
 try{s=Canon.avaliarSinalCanonico('minervini_sepa',c,{rs,timeframe:'1d'})}catch{}
 if(!s||s.direcao!=='compra'||!Number.isFinite(s.gatilho)||!Number.isFinite(s.stop))return null;
 const p=c.at(-1).c,rompeu=p>=s.gatilho,entrada=rompeu?p:s.gatilho;
 const stop=Math.max(s.stop,entrada*0.92);
 if(!(entrada>stop))return null;
 const alvo=entrada+(entrada-stop)*2.5;
 return {entrada:r2(entrada),stop:r2(stop),alvo:r2(alvo),rr:r2((alvo-entrada)/(entrada-stop)),gatilho:r2(s.gatilho),stopBase:r2(s.stop),
  rompeu,vcp:/^VCP/.test(String(s.setup||'')),estado:s.estado};
}
// v1724: força do S&P por dentro. Para cada pregão dos últimos 12 meses: quantas subiram e caíram, quantas estão acima
// das médias de 50 e 200 dias e quantas tocaram a máxima ou a mínima de 52 semanas. Usa os membros de hoje do índice.
export function largura(lista,n=252){
 const dias=new Map();
 for(const a of lista){
  const c=a.candles;if(!c||c.length<252)continue;
  let s50=0,s200=0;
  for(let i=0;i<c.length;i++){
   s50+=c[i].c-(i>=50?c[i-50].c:0);s200+=c[i].c-(i>=200?c[i-200].c:0);
   if(i<251)continue;
   const d=new Date(c[i].t).toISOString().slice(0,10),o=dias.get(d)||[0,0,0,0,0,0,0];dias.set(d,o);
   let mx=0,mn=Infinity;for(let k=i-251;k<i;k++){if(c[k].h>mx)mx=c[k].h;if(c[k].l<mn)mn=c[k].l}
   o[0]++;if(c[i].c>c[i-1].c)o[1]++;else if(c[i].c<c[i-1].c)o[2]++;
   if(c[i].c>s50/50)o[3]++;if(c[i].c>s200/200)o[4]++;if(c[i].h>=mx)o[5]++;if(c[i].l<=mn)o[6]++;
  }
 }
 const maior=Math.max(0,...[...dias.values()].map(x=>x[0]));
 return [...dias].filter(([,o])=>o[0]>=maior*.95).sort((a,b)=>a[0].localeCompare(b[0])).slice(-n).map(([d,o])=>[d,...o]);
}
// Arquivo pequeno para a tela (Mercado › Pulso): não precisa baixar as 500 ações.
// v1804: acima das médias vem do preço sem arredondar, como em largura(); com o preço e a MM50 arredondados (CNP 40,69 × 40,69)
// a soma dos setores dava 249 e o dia 250, e a conferência travava a publicação do app.
export function resumoLargura(out,dias,lista=[]){
 const cru=new Map();
 for(const a of lista){const c=a?.candles;if(!c||c.length<252)continue;const p=c.at(-1).c,mm=k=>c.slice(-k).reduce((s,x)=>s+x.c,0)/k;cru.set(a.t,[p>mm(50),p>mm(200)])}
 const v=out.ativos.filter(a=>a.score!==null),set=new Map();
 for(const a of v){const o=set.get(a.setor)||[a.setor,0,0,0,0];set.set(a.setor,o);o[1]++;if(a.var>0)o[2]++;const r=cru.get(a.t);if(r?r[0]:a.preco>a.mm50)o[3]++;if(r?r[1]:a.preco>a.mm200)o[4]++}
 const curto=a=>[a.t,a.nome,a.var],ord=[...v].filter(a=>Number.isFinite(a.var)).sort((a,b)=>b.var-a.var);
 return {versao:1724,geradoEm:out.geradoEm,fechamento:out.fechamento,fonte:out.fonte,
  campos:['dia','ações','subiram','caíram','acima da média de 50','acima da média de 200','máxima de 52 semanas','mínima de 52 semanas'],dias,
  setores:[...set.values()].sort((a,b)=>b[3]/b[1]-a[3]/a[1]),altas:ord.slice(0,8).map(curto),baixas:ord.slice(-8).reverse().map(curto),
  perto:v.filter(a=>a.abaixoMax<=1).sort((a,b)=>a.abaixoMax-b.abaixoMax).slice(0,20).map(curto)};
}
export function avaliar(lista,agora=new Date()){
 const brutos=lista.map(a=>({...a,rsBruto:a.candles?.length>=253?forcaBruta(a.candles.map(x=>x.c)):null}));
 const base=brutos.map(a=>a.rsBruto).filter(Number.isFinite);
 const ativos=[];
 for(const a of brutos){
  if(!a.candles||a.candles.length<252){ativos.push({t:a.t,nome:a.nome,setor:a.setor,score:null,motivo:'Histórico menor que 1 ano'});continue}
  const rs=percentil(a.rsBruto,base);
  const tt=Engine.trendTemplate(a.candles,1,rs,false,{rsScope:'sp500_40_20_20_20'});
  const c=a.candles,p=c.at(-1).c,ant=c.at(-2)?.c;
  const mm=k=>c.slice(-k).reduce((s,x)=>s+x.c,0)/k;
  ativos.push({t:a.t,nome:a.nome,setor:a.setor,score:tt.score,c:tt.checks.map(Boolean),rs,
   preco:r2(p),mm50:r2(mm(50)),mm150:r2(mm(150)),mm200:r2(mm(200)),max52:r2(tt.hi),min52:r2(tt.lo),
   abaixoMax:tt.hi>0?r1((1-p/tt.hi)*100):null,acimaMin:tt.lo>0?r1((p/tt.lo-1)*100):null,
   var:ant>0?r2((p/ant-1)*100):null,
   data:new Date(c.at(-1).t).toISOString().slice(0,10),...(tt.score===8?{plano:planoSepa(c,rs)}:{}),...(MAG7.includes(a.t)?{graf:serieGrafico(c)}:{})});
 }
 ativos.sort((a,b)=>(b.score??-1)-(a.score??-1)||(b.rs??-1)-(a.rs??-1)||a.t.localeCompare(b.t));
 const validos=ativos.filter(a=>a.score!==null),passam=validos.filter(a=>a.score===8);
 const porSetor=new Map();
 for(const a of passam){if(!porSetor.has(a.setor))porSetor.set(a.setor,[]);porSetor.get(a.setor).push(a.t)}
 const datas=validos.map(a=>a.data).sort();
 return {versao:1,geradoEm:agora.toISOString(),fechamento:datas.at(-1)||null,fonte:'Yahoo Finance (diário, sujeito a atraso)',
  motor:Engine.VERSION||'tecnico',regraForca:'Percentil 0 a 99 contra o S&P 500: 40% 3m + 20% 6m + 20% 9m + 20% 12m',
  condicoes:CONDICOES,universo:lista.length,comDados:validos.length,passam8:passam.length,
  setores:[...porSetor].map(([setor,tickers])=>({setor,n:tickers.length,tickers})).sort((a,b)=>b.n-a.n||a.setor.localeCompare(b.setor)),
  ativos};
}
const r2=n=>Number.isFinite(n)?Math.round(n*100)/100:null,r1=n=>Number.isFinite(n)?Math.round(n*10)/10:null;

async function yahoo(sym){
 for(const h of HOSTS){
  try{
   const u='https://'+h+'/v8/finance/chart/'+encodeURIComponent(sym)+'?range=2y&interval=1d&includePrePost=false';
   const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},signal:AbortSignal.timeout(12000)});
   if(r.status===429){await sleep(1500);continue}
   if(!r.ok)continue;
   const s=(await r.json())?.chart?.result?.[0],q=s?.indicators?.quote?.[0];
   if(!Array.isArray(s?.timestamp)||!q)continue;
   const rows=Engine.normalize(s.timestamp.map((t,i)=>[t,q.open?.[i],q.high?.[i],q.low?.[i],q.close?.[i],q.volume?.[i]]));
   if(rows.length>=252)return rows;
  }catch{}
 }
 return null;
}
async function worker(sym){
 try{
  const r=await fetch(WORKER+encodeURIComponent(sym),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  if(!r.ok)return null;
  const rows=Engine.normalize((await r.json())?.candles||[]);
  return rows.length>=252?rows:null;
 }catch{return null}
}

// v1629: balanço trimestral na SEC (direto, ou pela borda Cloudflare se a SEC recusar) só das ações 8/8.
const SEC_UA={'User-Agent':'DiarioTraderQuant/1.0 (contato@diariotrader.app)',Accept:'application/json'};
const SEC_BORDA='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/sec-xbrl?cik=';
async function mapaCik(){
 const m={};
 try{const loc=JSON.parse(fs.readFileSync(path.join(__dirname,'../dados-publicos/sec-fundamentos.json'),'utf8'));for(const [t,v] of Object.entries(loc.tickers||{}))if(v?.cik)m[t.toUpperCase()]=String(v.cik).padStart(10,'0')}catch{}
 try{const r=await fetch('https://www.sec.gov/files/company_tickers.json',{headers:SEC_UA,signal:AbortSignal.timeout(20000)});if(r.ok)for(const v of Object.values(await r.json()))if(v?.ticker&&v?.cik_str)m[String(v.ticker).toUpperCase()]??=String(v.cik_str).padStart(10,'0')}catch{}
 return m;
}
async function fatosSec(cik,estado){
 if(!estado.borda){
  try{
   const r=await fetch('https://data.sec.gov/api/xbrl/companyfacts/CIK'+cik+'.json',{headers:SEC_UA,signal:AbortSignal.timeout(30000)});
   if(r.ok)return (await r.json())?.facts||null;
   if(r.status===403||r.status===429){estado.borda=true;console.log('SEC direta recusou ('+r.status+'); usando a borda Cloudflare')}
   else if(r.status===404)return null;
  }catch{}
 }
 try{const r=await fetch(SEC_BORDA+cik,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});if(r.ok)return (await r.json())?.facts||null}catch{}
 return null;
}
async function etapasSepa(out,lista){
 const oito=out.ativos.filter(a=>a.score===8);
 const candles=new Map(lista.filter(a=>a.candles).map(a=>[a.t,a.candles]));
 let spy=await yahoo('SPY');if(spy)spy=semBarraAberta(spy);
 const ciks=await mapaCik(),fatos=new Map(),estado={};
 for(const a of oito){
  const cik=ciks[a.t]||ciks[a.t.replace(/\./g,'-')];
  if(!cik)continue;
  const f=await fatosSec(cik,estado);
  if(f)fatos.set(a.t,f);
  await sleep(130);
 }
 console.log(`SEC: balanço de ${fatos.size} das ${oito.length} ações 8/8.`);
 return completarSepa(out,{fatos,candles,spy});
}

async function main(){
 const csv=await (await fetch(LISTA,{signal:AbortSignal.timeout(20000)})).text();
 let lista=parseCsv(csv).filter(x=>x.Symbol).map(x=>({t:x.Symbol.toUpperCase(),nome:x.Security,setor:SETORES[x['GICS Sector']]||x['GICS Sector']||'Outros'}));
 if(lista.length<400)throw new Error('Lista do S&P 500 incompleta: '+lista.length);
 if(LIMITE>0)lista=lista.slice(0,LIMITE);
 const fila=[...lista];let ok=0,falhas=[];
 await Promise.all(Array.from({length:6},async()=>{
  while(fila.length){
   const a=fila.shift(),sym=a.t.replace(/\./g,'-');
   let c=await yahoo(sym);
   if(!c)c=await worker(a.t);
   if(c){a.candles=semBarraAberta(c);ok++}else falhas.push(a.t);
   await sleep(120);
  }
 }));
 const out=avaliar(lista);
 await etapasSepa(out,lista);
 console.log(`S&P 500: ${out.universo} ações, ${out.comDados} com 1 ano de histórico, ${out.passam8} passam nas 8/8. Fechamento ${out.fechamento}.`);
 for(const s of out.setores)console.log(`  ${s.setor}: ${s.n} — ${s.tickers.join(', ')}`);
 const ver=['AAPL','NVDA','GOOGL','TSLA','MSFT','AMZN','META','PLTR','V','DIS','ABNB'];
 for(const t of ver){const a=out.ativos.find(x=>x.t===t);if(a)console.log(`  ${t}: ${a.score}/8 (força ${a.rs}) preço ${a.preco} MM50 ${a.mm50}`)}
 const comPlano=out.ativos.filter(x=>x.score===8&&x.plano);
 console.log(`Plano SEPA em ${comPlano.length} de ${out.passam8}:`);
 for(const x of comPlano.slice(0,8))console.log(`  ${x.t}: entrada ${x.plano.entrada} stop ${x.plano.stop} alvo ${x.plano.alvo} (${x.plano.rr}x risco)${x.plano.vcp?' VCP':''}${x.plano.rompeu?' rompeu':''}`);
 const sp=out.sepa;
 console.log(`SPY: ${sp.mercado.preco} · MM50 ${sp.mercado.mm50} · MM200 ${sp.mercado.mm200} (${sp.mercado.mm200Sobe?'subindo':'caindo'}).`);
 console.log(`SEPA completo: ${sp.funil.trendTemplate} no Trend Template → ${sp.funil.fundamentos} com lucro e receita → ${sp.funil.pontoCompra} no ponto de compra → ${sp.funil.completo} com o mercado em alta (${sp.mercado.ok?'S&P 500 em alta':sp.mercado.motivo}). Sem balanço: ${sp.funil.semFundamentos}. Setores líderes: ${sp.lideres.join(', ')}.`);
 for(const x of out.ativos.filter(a=>a.sepa?.etapas?.[1]).slice(0,12))console.log(`  ${x.t}: lucro ${x.sepa.fund.lucro??x.sepa.fund.lucroStatus}% receita ${x.sepa.fund.receita}% (${x.sepa.fund.trimestre}) · contrações ${(x.sepa.entrada.contracoes||[]).join('>')||'-'} · pivô ${x.sepa.entrada.distPivo}% · ${x.sepa.completo?'COMPLETO':x.sepa.motivo}`);
 if(falhas.length)console.log('Sem dados: '+falhas.join(', '));
 if(out.comDados<Math.floor(out.universo*.9)&&!LIMITE)throw new Error('Menos de 90% das ações com dados; arquivo anterior mantido.');
 if(PREVIA&&!process.env.MINERVINI_SAIDA){console.log('Prévia: arquivo não gravado.');return}
 fs.mkdirSync(path.dirname(OUT),{recursive:true});
 fs.writeFileSync(OUT,JSON.stringify(out)+'\n');
 fs.writeFileSync(path.join(path.dirname(OUT),'sp500-largura.json'),JSON.stringify(resumoLargura(out,largura(lista),lista))+'\n');
 console.log('Gravado '+path.relative(process.cwd(),OUT));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message||e);process.exit(1)});
