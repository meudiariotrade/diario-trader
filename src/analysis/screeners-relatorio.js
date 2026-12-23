/* Dossiê de 1 a 10 ações e PDF Comparativo Institucional. Reutiliza a biblioteca e as fontes PDF já instaladas no app. */
(function(w){
'use strict'
async function hashSnapshot(input){
 if(!globalThis.crypto?.subtle)throw Error('SHA-256 indisponível: PDF sem rastreabilidade não é emitido');
 const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':
  x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':
  JSON.stringify(x===undefined?null:x);
 const bytes=new TextEncoder().encode(stable(input));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
;
const intelligence=()=>w.DiarioScreenersInteligencia;
const colors={
 ink:'#1f2023',inkDeep:'#14181f',gold:'#ac8439',goldSoft:'#f5efe2',
 paper:'#fbfaf7',panel:'#efeeeb',muted:'#626770',rule:'#dcdad5',white:'#ffffff',
 green:'#24734c',greenBg:'#eaf5ef',greenBd:'#b7dec9',
 red:'#ad4440',redBg:'#fdf0ef',redBd:'#efc7c5',
 slateBg:'#f3f4f6'
};
const num=(v,d=1)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?'N/D':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const fin=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const date=t=>{if(!t)return 'não informada';const value=String(t);if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value.slice(8,10)+'/'+value.slice(5,7)+'/'+value.slice(0,4);const d=new Date(value);return Number.isFinite(d.valueOf())?d.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):value.slice(0,10)};
async function libs(){
 const load=file=>w.DiarioChunks?.load?w.DiarioChunks.load(file):new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=file;s.onload=resolve;s.onerror=()=>reject(Error('Biblioteca não disponível: '+file));document.head.appendChild(s)});
 if(!w.PDFLib)await load('pdf-lib.min.js');
 if(!w.fontkit)await load('fontkit.umd.min.js');
 if(!w.PDFLib||!w.fontkit)throw Error('Motor PDF indisponível.');
 return w.PDFLib;
}
function drawing(doc,P,font){
 const W=595.28,H=841.89,M=43,CW=W-2*M;
 const C=Object.fromEntries(Object.entries(colors).map(([k,h])=>{const n=parseInt(h.slice(1),16);return [k,P.rgb((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)]}));
 let pg=null,y=0;
 const text=s=>String(s??'').replace(/\s+/g,' ').trim();
 function rectangle(x,t,width,height,color,border=null){
  const opt={x,y:H-t-height,width,height,color};
  if(border){opt.borderColor=border;opt.borderWidth=.7}
  pg.drawRectangle(opt);
 }
 function line(x,t,x2,t2,color=C.rule,thickness=.7){pg.drawLine({start:{x,y:H-t},end:{x:x2,y:H-t2},thickness,color})}
 function write(s,x,t,opt={}){
  const f=opt.font==='bold'?font.bold:opt.font==='serif'?font.serif:font.sans,sz=opt.size||9,raw=text(s);
  const width=f.widthOfTextAtSize(raw,sz),left=opt.center?x-width/2:opt.right?x-width:x;
  pg.drawText(raw,{x:left,y:H-t-sz,size:sz,font:f,color:opt.color||C.ink});
 }
 function wrap(s,x,t,maxW,opt={}){
  const f=opt.font==='bold'?font.bold:opt.font==='serif'?font.serif:font.sans,sz=opt.size||9,lead=opt.leading||sz*1.4,words=text(s).split(' ');
  let acc='',lines=[];for(let word of words){
   if(f.widthOfTextAtSize((acc?acc+' ':'')+word,sz)>maxW){
    if(acc)lines.push(acc);acc='';
    while(f.widthOfTextAtSize(word,sz)>maxW&&word.length>1){let n=word.length-1;while(n>1&&f.widthOfTextAtSize(word.slice(0,n),sz)>maxW)n--;lines.push(word.slice(0,n));word=word.slice(n)}
   }
   acc=acc?acc+' '+word:word;
  }if(acc)lines.push(acc);
  for(const l of lines.slice(0,opt.maxLines||100)){write(l,x,t,opt);t+=lead}return t;
 }
 // v1687: quantas linhas um texto ocupa (para dimensionar caixas antes de escrever).
 function lines(s,maxW,opt={}){
  const f=opt.font==='bold'?font.bold:opt.font==='serif'?font.serif:font.sans,sz=opt.size||9,words=text(s).split(' ').filter(Boolean);
  let acc='',n=0;for(const word of words){if(acc&&f.widthOfTextAtSize(acc+' '+word,sz)>maxW){n++;acc=word}else acc=acc?acc+' '+word:word}
  return Math.min(opt.maxLines||100,n+(acc?1:0));
 }
 function page(title,subtitle,cover=false,kicker='ANÁLISES  /  RANKINGS'){
  pg=doc.addPage([W,H]);rectangle(0,0,W,cover?220:65,C.ink);
  write('DIÁRIO DE TRADER',M,19,{font:'bold',size:9,color:C.gold});
  write(kicker,W-M,19,{size:8,color:C.white,right:true});
  rectangle(M,cover?191:61,42,3,C.gold);
  if(cover){write('Dossiê de ações',M,78,{font:'serif',size:29,color:C.white});wrap(title,M,122,CW,{font:'bold',size:16,color:C.gold});wrap(subtitle,M,158,CW,{size:10,color:C.white});y=243}
  else{const endTitle=wrap(title,M,82,CW,{font:'serif',size:16,leading:19,maxLines:2});const endSub=wrap(subtitle,M,Math.max(114,endTitle+7),CW,{size:9,color:C.muted,maxLines:2});y=Math.max(154,endSub+19)}
 }
 function blankPage(headerH=65,kicker='COMPARATIVO DE ATIVOS  /  DIÁRIO DE TRADER'){
  pg=doc.addPage([W,H]);rectangle(0,0,W,headerH,C.inkDeep);
  write('DIÁRIO DE TRADER',M,19,{font:'bold',size:9,color:C.gold});
  write(kicker,W-M,19,{size:7.6,color:C.white,right:true});
  rectangle(M,headerH-4,46,2.5,C.gold);
  y=headerH+18;
 }
 function footer(){
  const n=doc.getPageCount();line(M,793,W-M,793);
  write('Diário de Trader  •  Estudo educacional, não recomendação de investimento',M,805,{size:7,color:C.muted});
  write(String(n).padStart(2,'0'),W-M,805,{size:8,color:C.muted,right:true});
 }
 function bar(title,value,max=100){
  write(title,M,y,{size:8.7,color:C.muted});write(value==null?'N/D':num(value,1)+' / '+num(max,Number.isInteger(max)?0:1),W-M,y,{font:'bold',size:8.7,right:true});
  rectangle(M,y+17,CW,4,C.rule);if(value!=null)rectangle(M,y+17,CW*Math.max(0,Math.min(1,value/max)),4,C.gold);y+=29;
 }
 const logos={map:null};
 function logo(tk,x,t,size){return w.DiarioPDFLogos?.desenhar(pg,logos.map,tk,x,t,size,H)||0}
 function logoBadge(tk,x,t,boxSize){
  rectangle(x,t,boxSize,boxSize,C.white,C.rule);
  const k=String(tk||'').replace(/USDT$/,'').toUpperCase();
  const l=logos.map?.get(k);
  if(l&&l.img){
   const pad=4,maxW=boxSize-pad*2,maxH=boxSize-pad*2,r=l.r||1;
   let dw=maxW,dh=dw/r;
   if(dh>maxH){dh=maxH;dw=dh*r}
   pg.drawImage(l.img,{x:x+(boxSize-dw)/2,y:H-(t+(boxSize-dh)/2)-dh,width:dw,height:dh});
   return;
  }
  rectangle(x+2,t+2,boxSize-4,boxSize-4,C.inkDeep);
  write(k.slice(0,4),x+boxSize/2,t+boxSize/2-5,{font:'bold',size:boxSize>=34?9:7.5,color:C.gold,center:true});
 }
 function drawImg(img,x,t,width,height){
  if(!img)return;
  pg.drawImage(img,{x,y:H-t-height,width,height});
 }
 return {W,H,M,C,CW,page,blankPage,footer,rectangle,write,wrap,lines,bar,line,logo,logoBadge,drawImg,logos,get pg(){return pg},get y(){return y},set y(t){y=t}};
}

/* ==================== v1515: MOTOR VISUAL COMPARATIVO DE ATIVOS ==================== */
function fotoSetorOperacional(row,idx=0){
 const tk=String(row?.ticker||'').toUpperCase().replace(/\.SA$/,'');
 const txt=(String(row?.setor||row?.sector||'')+' '+String(row?.subsetor||row?.segmento||'')+' '+String(row?.empresa||row?.company_name||'')).toLowerCase();
 if(/^(PRIO|RECV|BRAV|RRRP|ENAT)/.test(tk))return {path:'assets/setores/petroleo-offshore.jpg',legenda:'Plataformas de petróleo e operações offshore'};
 if(/^(PETR|PBR|XOM|CVX|SHEL|CSAN|UGPA|VBBR)/.test(tk))return {path:'assets/setores/petroleo-fpso.jpg',legenda:'Plataformas, FPSOs e operações integradas de refino'};
 if(/petr[oó]leo|g[aá]s|oil|offshore|refino|combust/.test(txt)){
  return idx%2===0
   ?{path:'assets/setores/petroleo-offshore.jpg',legenda:'Plataformas de petróleo e operações offshore'}
   :{path:'assets/setores/petroleo-fpso.jpg',legenda:'Plataformas, FPSOs e infraestrutura de refino'};
 }
 if(/^(ITUB|BBDC|BBAS|SANB|BPAC|ITSA|B3SA|BBSE|JPM|BAC|WFC|(?:C|GS|MS|NU)$)/.test(tk)||/\bbancos?\b|financ|\bsegur(?:o|os|adora|idade)\b|cr[eé]dito/.test(txt))
  return {path:'assets/setores/bancos.jpg',legenda:'Operações bancárias e serviços financeiros'};
 if(/^(KLBN|SUZB|RANI|DXCO)/.test(tk)||/papel|celulose|paper|pulp|embalag/.test(txt))
  return {path:'assets/editorial/empresas.jpg',legenda:'Operações de papel, celulose e embalagens'};
 if(/^(VALE|CSNA|GGBR|GOAU|USIM|CMIN|BHP|RIO|SCCO|FCX)/.test(tk)||/minera|sider|metal|\ba[cç]os?\b|materiais b[aá]sicos/.test(txt))
  return {path:'assets/setores/mineracao.jpg',legenda:'Operações de mineração, lavra e logística mineral'};
 if(/^(AAPL|MSFT|NVDA|GOOG|GOOGL|META|AMZN|AMD|TSM|AVGO|ORCL|CRM|TOTS|LWSA|INTB|WEGE)/.test(tk)||/tecnolog|software|semicond|nuvem|cloud|comunica|internet|equipamentos el[eé]tricos/.test(txt))
  return {path:'assets/setores/tecnologia.jpg',legenda:'Infraestrutura tecnológica, dados e automação'};
 if(/^(ELET|AXIA|EQTL|EGIE|CPFE|CPLE|CMIG|TAEE|TRPL|NEOE|AURE|SBSP|SAPR|CSMG|NEE|DUK)/.test(tk)||/energia|el[eé]tric|saneam|utilidade|transmiss/.test(txt))
  return {path:'assets/setores/energia.jpg',legenda:'Geração, transmissão de energia e infraestrutura'};
 if(/^(LREN|MGLU|RADL|ASAI|CRFB|NTCO|NATU|ABEV|VIVA|SOMA|ARZZ|WMT|COST|HD|TGT|MELI)/.test(tk)||/varej|consum|com[eé]rcio|aliment|bebid|farm[aá]c|retail/.test(txt))
  return {path:'assets/setores/varejo.jpg',legenda:'Operações de varejo, logística e distribuição'};
 return {path:'assets/editorial/empresas.jpg',legenda:'Operações corporativas e infraestrutura setorial'};
}

async function carregarFotosOperacionais(doc,rows,opts={}){
 const map=new Map();
 const custom=opts.fotos||{};
 await Promise.all((rows||[]).map(async(r,idx)=>{
  const tk=String(r?.ticker||'').toUpperCase();
  const meta=fotoSetorOperacional(r,idx);
  const path=custom[tk]?.path||meta.path;
  const legenda=custom[tk]?.legenda||meta.legenda;
  try{
   let bytes=custom[tk]?.bytes||null;
   if(!bytes&&typeof fetch==='function'){
    const resp=await fetch(path,{cache:'force-cache'});
    if(resp.ok)bytes=new Uint8Array(await resp.arrayBuffer());
   }
   if(bytes){
    const isPng=bytes[0]===0x89&&bytes[1]===0x50;
    const img=isPng?await doc.embedPng(bytes):await doc.embedJpg(bytes);
    map.set(tk,{img,legenda,path});
    return;
   }
  }catch{}
  map.set(tk,{img:null,legenda,path});
 }));
 return map;
}

/* v1652: preço impresso = preço único (DiarioDados.px) e múltiplos = DiarioDados.multiplos (com os LIMITES de todas as
 * telas: além do limite o PDF mostra "—"). Sem o módulo central, o retrato como antes. */
function multUnico1652(m,row){
 const D=w.DiarioDados;if(!D?.multiplos||!row)return null;
 const p0=fin(row?.preco_referencia??row?.preco??row?.cotacao??row?.price);
 let px=null;if(row.preco_fixo)px=p0;else try{px=fin(D.px(row.ticker,m==='US'?'US':'BR',p0))}catch{px=p0} // v1696: preco_fixo = preço do relatório da IA, um só no PDF inteiro
 try{return D.multiplos({...row,preco_referencia:p0,preco_base1652:p0},px)}catch{return null}
}
function pxUnico1652(m,row){const mm=multUnico1652(m,row);const p0=fin(row?.preco_referencia??row?.preco??row?.cotacao??row?.price);return mm&&mm.preco>0?mm.preco:p0}
/* v1697: no duelo Brasil × EUA cada lado usa a própria moeda, a própria base e o próprio nome de métrica. */
const mercadoDe1697=(m,row)=>row?.mercado1697||(m==='MISTO'?(/^[A-Z]{4}\d{1,2}$/.test(String(row?.ticker||''))?'BR':'US'):m);
/* v1700: PREÇO JUSTO CONSOLIDADO DO PDF. Uma leitura só para capa, tabela, veredito e memória. O valor é o do método do
 * perfil do setor; sem resultado, fica N/D com o motivo. Graham ou Bazin nunca ocupam o lugar dele (BRAV3 saía com o Bazin). */
function precoJustoConsolidado(row,opts={}){
 const calc=intelligence()?.precoJustoAcao;if(typeof calc!=='function')return null;
 let base=null;try{base=calc(row,w.DiarioMacroFiscal||{},{yieldAceitavel:Number(opts.yieldAceitavel)||.07})}catch{return null}
 const rk=w.DiarioAnalisesPlus?.precoJustoAtivo?.(row.ticker);
 return rk?{...base,graham:rk.graham??null,bazin:rk.bazin??null,justo:rk.justo??null,metodo:rk.metodo||base?.metodo||null,motivoIndisponivel:rk.justo==null?rk.motivoIndisponivel||base?.motivoIndisponivel||null:null}:base;
}
const margemDoPdf=(justo,preco)=>intelligence()?.calcMargemSeguranca?.(justo,preco)??(justo>0&&preco>0?(justo-preco)/justo*100:null);
/* v1700: caixa livre com a memória da ficha oficial; sem ficha, null (não se estima). */
const ehUS=row=>mercadoDe1697('MISTO',row)==='US',moedaDe=row=>ehUS(row)?'US$ ':'R$ ';
function caixaDe(row){const F=w.DiarioFiscal,tk=String(row?.ticker||'').toUpperCase(),f=ehUS(row)?w.DiarioDados?.fichaFiscalUS?.(tk):w.DiarioDados?.fichaFiscal?.(tk);return F?.memoriaCaixa&&f?F.memoriaCaixa(f,row?.fiscal?.cap??null):null}
const reais=(v,cur='R$ ')=>v==null?'N/D':(v<0?'−':'')+cur.trim()+' '+(Math.abs(v)>=1e9?num(Math.abs(v)/1e9,2)+' bi':num(Math.abs(v)/1e6,0)+' mi');
const ateDe=row=>row?.fiscal?.ate||null;
/* v1700: nota máxima não é cobertura completa. Conta as métricas válidas de cada grupo contra as previstas; não muda a nota. */
function coberturaNota(study){const G=study?.parts||[];return {validas:G.reduce((t,g)=>t+g.covered,0),previstas:G.reduce((t,g)=>t+g.total,0),grupos:Object.fromEntries(G.map(g=>[g.id,{validas:g.covered,previstas:g.total}]))}}
const deMetricas=g=>g.covered+' de '+g.total+(g.total===1?' métrica':' métricas');
/* Por que a métrica ficou de fora, com as palavras do Fiscal. */
/* v1704: no Brasil, prejuízo zera P/L e Caixa ÷ lucro na nota. */
const valeZero=(row,x)=>x.number==null&&!ehUS(row)&&row?.roe!=null&&Number(row.roe)<0&&(x.key==='pl'||x.key==='conversao_caixa');
const zerados=(row,g)=>g.metrics.filter(x=>valeZero(row,x)).map(x=>x.label);
function foraDaMedia(row,g){const st=row?.fiscal?.st||{},mot=row?.fiscal?.mot||{},K={payout_implicito:'payout',conversao_caixa:'conversao'};
 return g.metrics.filter(x=>x.number==null&&!valeZero(row,x)).map(x=>{const k=K[x.key]||x.key;return x.label+(st[k]==='na'?' não se aplica ('+String(mot[k]||'').replace(/^./,c=>c.toLowerCase())+')':' sem dado')})}
function ajustarEstudo(row,study){
 const por=new Map((study?.parts||[]).map(g=>[g.name,g]));
 return {...study,positives:(study.positives||[]).map(p=>{const g=por.get(String(p).split(':')[0]);return g&&/ pontos\.$/.test(p)?p.replace(/\.$/,', com '+deMetricas(g)+(g.total===1?' válida.':' válidas.')):p})};
}
function extrairIndicadoresComparativo(m,row,study,opts={}){
 m=mercadoDe1697(m,row);
 const cur=m==='US'?'US$':'R$';
 const mm1652=multUnico1652(m,row); // v1652
 const preco=mm1652&&mm1652.preco>0?mm1652.preco:fin(row?.preco_referencia??row?.preco??row?.cotacao??row?.price);
 // v1700: Brasil = só o consolidado do motor; EUA e telas sem o motor = o campo da linha.
 const pj=m==='BR'?precoJustoConsolidado(row,opts):null;
 const ju=m==='US'?w.DiarioPrecoJustoEUA?.deLinha?.(row,preco):null; // v1704
 const justo=pj?fin(pj.justo):ju?fin(ju.justo):fin(row?.preco_justo??row?.justo??row?.fair_value);
 const margemSeg=margemDoPdf(justo,preco); // v1700: refeita com os centavos impressos
 // v1652: P/L, P/VP, EV/EBITDA e DY centrais (refeitos pelo preço único, com os LIMITES); sem o campo, o de antes.
 const pl=mm1652&&fin(row?.pl)!=null?mm1652.pl:fin(row?.pl??row?.forward_pe??row?.pe);
 const pvp=mm1652&&fin(row?.pvp)!=null?mm1652.pvp:fin(row?.pvp??row?.pb);
 const evEbitda=mm1652?mm1652.ev_ebitda:fin(row?.ev_ebitda);
 const roe=fin(row?.roe);
 const roic=fin(row?.roic);
 const mgEbitda=fin(row?.margem_ebitda??row?.ebitda_margin);
 const mgLiq=fin(row?.margem_liquida??row?.net_margin);
 const dy=mm1652&&fin(row?.dividend_yield??row?.dy)!=null?mm1652.dy:fin(row?.dividend_yield??row?.dy);
 const divEbitda=fin(row?.div_liq_ebitda??row?.net_debt_ebitda??row?.divida_liquida_ebitda);
 const fcf=fin(row?.fcf_yield);
 // v1696: a métrica tem nome e é a mesma dos dois lados: lucro médio de 3 anos (B3) ou do último ano (EUA).
 // v1699: com prejuízo em 12 meses, a média de 3 anos até o último exercício não descreve a empresa de hoje.
 const cresc=m!=='US'&&roe!=null&&roe<0?null:fin(m==='US'?row?.fiscal?.of?row?.cresc_lucro_12m:row?.eps_growth_yoy:row?.crescimento_lucro_3a);
 // v1696: banco e seguradora não têm EBITDA, dívida líquida, fluxo de caixa livre nem ROIC comparáveis.
 const banco=intelligence()?.sectorProfile?.(row)?.id==='bancos_seguros',so=v=>banco?null:v;
 return {banco,ate:ateDe(row),semJusto:justo==null?pj?.motivoIndisponivel||ju?.motivo||null:null,caixa:banco?null:caixaDe(row),prejuizo:row?.fiscal?.st?.pl==='na',gPts:fin(row?.graham_pts),gVer:row?.graham_veredito||null,cur,preco,justo,margemSeg,pl:roe!=null&&roe<0?null:pl,pvp,evEbitda:so(evEbitda),roe,roic:so(roic),mgEbitda:so(mgEbitda),mgLiq:banco&&mgLiq>100?null:mgLiq,dy,divEbitda:so(divEbitda),fcf:so(fcf),cresc,crescNome:m==='US'?row?.fiscal?.of?'em 12 meses':'no último ano':'ao ano, em média de 3 anos',score:study?.score??null};
}

function compararMetricas(tkA,tkB,vA,vB,modo){
 // modo: 'maior' | 'maior_pos' (só vence quem é positivo) | 'menor_pos' | 'menor'
 if(vA==null||vB==null)return {vencedor:null,texto:'Sem vantagem conclusiva'};
 if(modo==='maior_pos'&&!(Math.max(vA,vB)>0))return {vencedor:null,texto:'Nenhum positivo',nenhum:true};
 if(modo==='menor_pos'){
  if(vA<=0||vB<=0)return {vencedor:null,texto:'Sem vantagem conclusiva'};
  const diff=Math.abs(vA-vB)/Math.max(Math.abs(vA),Math.abs(vB),1e-6);
  if(diff<0.03)return {vencedor:null,texto:'Sem vantagem conclusiva'};
  const win=vA<vB?tkA:tkB;return {vencedor:win,texto:win};
 }
 if(modo==='menor'){
  const diff=Math.abs(vA-vB)/Math.max(Math.abs(vA),Math.abs(vB),0.5);
  if(diff<0.03)return {vencedor:null,texto:'Sem vantagem conclusiva'};
  const win=vA<vB?tkA:tkB;return {vencedor:win,texto:win};
 }
 const diff=Math.abs(vA-vB)/Math.max(Math.abs(vA),Math.abs(vB),0.5);
 if(diff<0.03)return {vencedor:null,texto:'Sem vantagem conclusiva'};
 const win=vA>vB?tkA:tkB;return {vencedor:win,texto:win};
}

function construirTabelaComparativa(m,rows,studies,opts={}){
 const [rA,rB]=rows,[sA,sB]=studies;
 const tkA=String(rA.ticker).toUpperCase(),tkB=String(rB.ticker).toUpperCase();
 const a=extrairIndicadoresComparativo(m,rA,sA,opts);
 const b=extrairIndicadoresComparativo(m,rB,sB,opts);
 const misto=a.cur!==b.cur;
 /* v1699: célula sem número diz o motivo (não se aplica, em conferência, faltam dados). */
 const falta=(i,k)=>{const x=(i?rB:rA)?.fiscal?.st?.[k];return x&&x!=='desf'&&x!=='unica'?(w.DiarioFiscal?.ROTULO?.[x]||'N/D').replace(/^./,c=>c.toUpperCase()):(i?b:a).banco&&k?'Não se aplica':'N/D'};
 const fX=(v,i=0,k='')=>v==null?falta(i,k):num(v,2)+'x';
 const fP=(v,i=0,k='')=>v==null?falta(i,k):num(Math.abs(v)<.05?0:v,1)+'%';
 const fM=(v,cur)=>v==null?'N/D':cur+' '+num(v,2);
 const linhas=[
  {label:'P/L',a:fX(a.pl,0,'pl'),b:fX(b.pl,1,'pl'),...compararMetricas(tkA,tkB,a.pl,b.pl,'menor_pos')},
  {label:'P/VP',a:fX(a.pvp,0,'pvp'),b:fX(b.pvp,1,'pvp'),...compararMetricas(tkA,tkB,a.pvp,b.pvp,'menor_pos')},
  {label:'EV/EBITDA',a:fX(a.evEbitda,0,'ev_ebitda'),b:fX(b.evEbitda,1,'ev_ebitda'),...compararMetricas(tkA,tkB,a.evEbitda,b.evEbitda,'menor_pos')},
  {label:'ROE',a:fP(a.roe,0,'roe'),b:fP(b.roe,1,'roe'),...compararMetricas(tkA,tkB,a.roe,b.roe,'maior_pos')},
  {label:'ROIC',a:fP(a.roic,0,'roic'),b:fP(b.roic,1,'roic'),...compararMetricas(tkA,tkB,a.roic,b.roic,'maior_pos')},
  {label:'Margem EBITDA',a:fP(a.mgEbitda,0,'margem_ebitda'),b:fP(b.mgEbitda,1,'margem_ebitda'),...compararMetricas(tkA,tkB,a.mgEbitda,b.mgEbitda,'maior')},
  {label:'Margem líquida',a:fP(a.mgLiq,0,'margem_liquida'),b:fP(b.mgLiq,1,'margem_liquida'),...compararMetricas(tkA,tkB,a.mgLiq,b.mgLiq,'maior_pos')},
  {label:'Dividend yield',a:fP(a.dy),b:fP(b.dy),...compararMetricas(tkA,tkB,a.dy,b.dy,'maior')},
  {label:'Endividamento (Dív. Líq./EBITDA)',a:fX(a.divEbitda,0,'div_liq_ebitda'),b:fX(b.divEbitda,1,'div_liq_ebitda'),...compararMetricas(tkA,tkB,a.divEbitda,b.divEbitda,'menor')},
  {label:'Geração de caixa (FCF Yield)',a:fP(a.fcf,0,'fcf_yield'),b:fP(b.fcf,1,'fcf_yield'),...compararMetricas(tkA,tkB,a.fcf,b.fcf,'maior_pos')},
  misto?{label:'Lucro (B3: 3 anos a.a. · EUA: 12 meses)',a:fP(a.cresc),b:fP(b.cresc),vencedor:null,texto:'Períodos diferentes',info:true}
   :{label:m==='US'?rA?.fiscal?.of&&rB?.fiscal?.of?'Lucro, 12 meses contra os 12 anteriores':'Lucro, último período':'Lucro, média de 3 anos (a.a.)',a:fP(a.cresc),b:fP(b.cresc),...compararMetricas(tkA,tkB,a.cresc,b.cresc,'maior_pos')},
  {label:'Preço justo',a:fM(a.justo,a.cur),b:fM(b.justo,b.cur),vencedor:null,texto:'Comparado na margem',info:true},
  {label:'Margem de segurança',a:fP(a.margemSeg),b:fP(b.margemSeg),...compararMetricas(tkA,tkB,a.margemSeg,b.margemSeg,'maior_pos'),...(a.margemSeg<0&&b.margemSeg<0?{texto:'Os dois acima do justo'}:{})}
 ];
 return {tkA,tkB,a,b,linhas};
}

/* v1696: nem todo fato de Graham é ponto positivo; ROE negativo, dívida acima do teto e risco alto ficam de fora. */
function fatoPositivo(f,ind){
 if(/Risco Estrutural/.test(f))return /Baixo/.test(f);
 if(/^ROE/.test(f))return ind.roe>=12; if(/^DY/.test(f))return ind.dy>=5; if(/acima do justo/i.test(f))return false; if(/^P\/L/.test(f))return /\(-/.test(f)||ind.pl<=10; if(/^Margem de segurança/.test(f))return ind.margemSeg>=10;
 const n=/^Nota ([\d,]+)\/4/.exec(f);if(n)return +n[1].replace(',','.')>=2.6;
 const d=/^DL\/EBITDA (-?[\d,]+)x \(teto ([\d,]+)x/.exec(f);if(d)return +d[1].replace(',','.')<=+d[2].replace(',','.')*.7;
 if(/^P\/VP justo/.test(f))return ind.pvp>0&&ind.pvp<=+(/justo ([\d,]+)x/.exec(f)?.[1]||'0').replace(',','.');
 if(/venda líquida/.test(f))return false;
 return true;
}
function derivarProsContras(row,study,ind){
 const pros=[],cons=[];
 if(Array.isArray(row?.pontos_positivos)&&row.pontos_positivos.length){
  for(const p of row.pontos_positivos)if(p&&fatoPositivo(String(p),ind))pros.push(String(p));
 }
 if(Array.isArray(study?.positives)){
  for(const p of study.positives)if(p&&!pros.includes(p))pros.push(p);
 }
 if(ind.roic!=null&&ind.roic>=14)pros.push('Rentabilidade sobre capital: ROIC de '+num(ind.roic,1)+'% no capital que a empresa usa (sócios e dívida).');
 if(ind.roe!=null&&ind.roe>=15&&ind.roe<=100)pros.push('Retorno ao acionista: ROE de '+num(ind.roe,1)+'% sustenta geração de valor sobre o patrimônio.');
 if(ind.mgEbitda!=null&&ind.mgEbitda>=35)pros.push('Margem operacional alta: de cada '+(ind.cur||'R$')+' 100 de receita sobram '+num(ind.mgEbitda,0)+' antes de juros, impostos e depreciação.');
 if(ind.fcf!=null&&ind.fcf>=8)pros.push('Geração de caixa: '+(ind.caixa?'caixa livre de '+reais(ind.caixa.fcl,ind.cur)+' em 12 meses, ':'')+num(ind.fcf,1)+'% do valor de mercado, antes de juros e arrendamentos. Não mede capacidade de pagar dividendos.');
 if(ind.cresc!=null&&ind.cresc>=10)pros.push('Lucro: crescimento de '+num(ind.cresc,1)+'% '+ind.crescNome+'.');
 if(ind.dy!=null&&ind.dy>=6)pros.push('Retorno em proventos: Dividend Yield de '+num(ind.dy,1)+'% contribui para o retorno total.');
 if(ind.margemSeg!=null&&ind.margemSeg>=12)pros.push('Oportunidade de valuation: margem de segurança estimada em '+num(ind.margemSeg,1)+'% frente ao preço justo calculado.');
 if(!pros.length)pros.push('Sem pontos positivos adicionais confirmados além dos indicadores já apresentados no snapshot.');

 if(ind.caixa?.sobra!=null&&ind.caixa.sobra<=0&&ind.caixa.fcl>0)cons.push('Caixa livre não cobre as obrigações: depois de '+reais(ind.caixa.juros,ind.cur)+' de juros e '+reais(ind.caixa.arr||0,ind.cur)+' de arrendamentos, faltaram '+reais(-ind.caixa.sobra,ind.cur)+' em 12 meses.');
 if(Array.isArray(row?.pontos_negativos)&&row.pontos_negativos.length){
  for(const c of row.pontos_negativos)if(c)cons.push(String(c));
 }
 if(Array.isArray(study?.risks)){
  for(const c of study.risks)if(c&&!cons.includes(c)&&!/^(Score salvo|Modelo antigo|Data de coleta|Competência|Documento oficial)/.test(c))cons.push(c);
 }
 if(ind.divEbitda!=null&&ind.divEbitda>=2.0)cons.push('Endividamento: Dívida Líquida/EBITDA de '+num(ind.divEbitda,2)+'x exige atenção ao custo de rolagem e ciclos de caixa.');
 if(ind.mgLiq!=null&&ind.mgLiq<10)cons.push('Pressão sobre margens: margem líquida de '+num(ind.mgLiq,1)+'% deixa menor folga frente a choques operacionais.');
 if(ind.margemSeg!=null&&ind.margemSeg<0&&!cons.some(x=>/acima do justo/.test(x)))cons.push('Preço acima do justo estimado: margem de segurança de '+num(ind.margemSeg,1)+'%.');
 if(ind.pl!=null&&ind.pl>18)cons.push('Múltiplo exigente: P/L de '+num(ind.pl,1)+'x embute expectativas elevadas de crescimento futuro.');
 if(ind.cresc!=null&&ind.cresc<0&&!cons.some(x=>/3 anos atrás/.test(x)))cons.push(ind.cur==='US$'?'Lucro menor que o de um ano atrás ('+num(ind.cresc,1)+'%).':'Lucro menor que o de 3 anos atrás: média de '+num(ind.cresc,1)+'% ao ano.');
 if(!cons.length)cons.push('Validar riscos operacionais, regulatórios, ciclo do setor e demonstrações financeiras completas na fonte original.');

 return {pros:pros.slice(0,5),cons:cons.slice(0,5)};
}

function construirVereditoComparativo(comp,studies){
 const {tkA,tkB,a,b}=comp;
 const [sA,sB]=studies;
 const scorePair=(vA,vB,modo)=>compararMetricas(tkA,tkB,vA,vB,modo).vencedor;
 const votar=(checks)=>{
  let ptsA=0,ptsB=0,valid=0;
  for(const [va,vb,modo] of checks){
   const w=scorePair(va,vb,modo);
   if(w===tkA){ptsA++;valid++}else if(w===tkB){ptsB++;valid++}
  }
  if(!valid||ptsA===ptsB)return null;
  return ptsA>ptsB?tkA:tkB;
 };
 // v1696: fundamentos = o mesmo julgamento de Graham da tela do Duelo; sem ele (dossiê antigo, EUA), a contagem por métricas.
 const temG=a.gPts!=null&&b.gPts!=null,gMelhor=a.gPts>b.gPts?a:b;
 const fundWin=temG?(a.gPts===b.gPts||gMelhor.gVer==='Cautela'?null:gMelhor===a?tkA:tkB):votar([[a.score,b.score,'maior'],[a.roe,b.roe,'maior_pos'],[a.roic,b.roic,'maior_pos'],[a.mgEbitda,b.mgEbitda,'maior']]);
 const valWin=votar([[a.pl,b.pl,'menor_pos'],[a.evEbitda,b.evEbitda,'menor_pos'],[a.pvp,b.pvp,'menor_pos']]);
 const misto=a.cur!==b.cur,crescWin=misto?null:scorePair(a.cresc,b.cresc,'maior_pos');
 const caixaWin=scorePair(a.fcf,b.fcf,'maior_pos');
 const rentWin=votar([[a.roic,b.roic,'maior_pos'],[a.roe,b.roe,'maior_pos'],[a.mgLiq,b.mgLiq,'maior_pos']]);
 const algumBanco=a.banco||b.banco,nd=(v,c,s)=>v==null?null:num(v,c)+s,junta=(...l)=>l.filter(Boolean).join(' · ');
 const riscoWin=votar([[a.divEbitda,b.divEbitda,'menor'],[sA?.risks?.length??null,sB?.risks?.length??null,'menor'],[sA?.coverage??null,sB?.coverage??null,'maior']]);
 const msWin=scorePair(a.margemSeg,b.margemSeg,'maior_pos'); // v1701: quem está acima do preço justo não tem desconto e não vence

 const criterios=[
  {titulo:'Melhor empresa em fundamentos',vencedor:fundWin,
   detalhe:fundWin?fundWin+(temG?' leva vantagem no julgamento de Graham, o mesmo da tela':' leva vantagem na contagem de nota, ROE, ROIC e margem')+((fundWin===tkA?a.score:b.score)!=null?' (nota quantitativa '+num((fundWin===tkA?a.score:b.score)/10,1)+'/10)':'')+'.':temG&&gMelhor.gVer==='Cautela'?'Sem vantagem: os dois ativos estão em cautela no julgamento de Graham.':'Sem vantagem conclusiva: os fundamentos disponíveis estão equilibrados ou incompletos.'},
  {titulo:'Melhor valuation',vencedor:valWin,
   detalhe:valWin?valWin+' negocia a múltiplos mais comprimidos'+((valWin===tkA?a:b).prejuizo?', sem P/L por prejuízo em 12 meses':'')+' ('+junta((v=>v&&'P/L '+v)(nd(valWin===tkA?a.pl:b.pl,1,'x')),(v=>v&&'P/VP '+v)(nd(valWin===tkA?a.pvp:b.pvp,2,'x')),(v=>v&&'EV/EBITDA '+v)(nd(valWin===tkA?a.evEbitda:b.evEbitda,1,'x')))+').':'Sem vantagem conclusiva nos múltiplos de valuation disponíveis.'},
  {titulo:'Maior crescimento do lucro',vencedor:crescWin,
   detalhe:crescWin?crescWin+' teve o maior crescimento do lucro ('+num(crescWin===tkA?a.cresc:b.cresc,1)+'%, '+(a.cur==='US$'?a.crescNome:'média ao ano em 3 anos')+').':misto?'Não se compara: a base da B3 traz a média de 3 anos e a dos EUA, 12 meses.':a.cresc!=null&&b.cresc!=null&&a.cresc<=0&&b.cresc<=0?'Sem vantagem: o lucro dos dois está menor que o de antes ('+tkA+' '+num(a.cresc,1)+'%, '+tkB+' '+num(b.cresc,1)+'%).':'Sem vantagem conclusiva: dados de crescimento indisponíveis ou equivalentes.'},
  {titulo:'Melhor geração de caixa',vencedor:caixaWin,
   detalhe:caixaWin?caixaWin+' gera mais caixa livre sobre o valor de mercado ('+num(caixaWin===tkA?a.fcf:b.fcf,1)+'%), antes de juros e arrendamentos.'+(a.caixa?.sobra!=null&&b.caixa?.sobra!=null?' Depois deles: '+tkA+' '+reais(a.caixa.sobra,a.cur)+', '+tkB+' '+reais(b.caixa.sobra,b.cur)+'.':'')+' Geração não é capacidade de distribuir.':algumBanco?'Não se compara: fluxo de caixa livre não vale para banco ou seguradora.':'Sem vantagem conclusiva em geração de caixa com os dados disponíveis.'},
  {titulo:'Melhor rentabilidade',vencedor:rentWin,
   detalhe:rentWin?rentWin+' entrega retorno mais alto sobre capital e patrimônio ('+junta((v=>v&&'ROE '+v)(nd(rentWin===tkA?a.roe:b.roe,1,'%')),(v=>v&&'ROIC '+v)(nd(rentWin===tkA?a.roic:b.roic,1,'%')))+').':a.roe!=null&&b.roe!=null&&a.roe<=0&&b.roe<=0?'Sem vantagem: os dois têm retorno negativo.':'Sem vantagem conclusiva nos indicadores de rentabilidade.'},
  {titulo:'Menor risco',vencedor:riscoWin,
   detalhe:riscoWin?riscoWin+((riscoWin===tkA?a.divEbitda:b.divEbitda)!=null?' tem o melhor conjunto de dívida e alertas (dívida líquida/EBITDA de '+num(riscoWin===tkA?a.divEbitda:b.divEbitda,2)+'x).':' tem menos alertas nos dados disponíveis.'):'Sem vantagem conclusiva: perfis de risco distintos exigem leitura qualitativa individual.'},
  {titulo:'Melhor margem de segurança',vencedor:msWin,
   detalhe:msWin?msWin+' oferece maior desconto estimado frente ao preço justo ('+num(msWin===tkA?a.margemSeg:b.margemSeg,1)+'%).':a.margemSeg<0&&b.margemSeg<0?'Nenhum tem desconto: os dois estão acima do preço justo ('+tkA+' '+num(a.margemSeg,1)+'%, '+tkB+' '+num(b.margemSeg,1)+'%).':(()=>{const f=[[tkA,a],[tkB,b]].filter(([,x])=>x.margemSeg==null),o=[[tkA,a],[tkB,b]].find(([,x])=>x.margemSeg!=null);return f.length===1&&o?'Não se compara: '+f[0][0]+' está sem preço justo'+(f[0][1].prejuizo?' (prejuízo em 12 meses)':'')+'. '+o[0]+' tem margem de '+num(o[1].margemSeg,1)+'%.':'Sem vantagem conclusiva: preço justo indisponível ou descontos equivalentes.'})()}
 ];

 const destaquesA=criterios.filter(c=>c.vencedor===tkA).map(c=>c.titulo.toLowerCase());
 const destaquesB=criterios.filter(c=>c.vencedor===tkB).map(c=>c.titulo.toLowerCase());
 const sintese='O duelo '+tkA+' × '+tkB+' evidencia perfis complementares, sem necessidade de forçar uma vencedora absoluta. '+
  (destaquesA.length?tkA+' se destaca em '+destaquesA.slice(0,3).join(', ')+'. ':tkA+' apresenta indicadores específicos que exigem avaliação contextual. ')+
  (destaquesB.length?tkB+' ganha tração em '+destaquesB.slice(0,3).join(', ')+'. ':tkB+' traz atributos próprios que complementam a comparação. ')+
  'A escolha entre os dois ativos depende do objetivo da carteira — equilíbrio entre dividendos, geração de caixa, crescimento operacional, preço de entrada e tolerância ao risco setorial.';
 return {criterios,sintese};
}

const quando1696=t=>{const x=new Date(t);return Number.isNaN(x.getTime())?date(t):x.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}).replace(',','')};
function desenharPaginaAberturaComparativa(L,m,rows,studies,comp,fotos){
 const [rA,rB]=rows,[sA,sB]=studies;
 const tkA=comp.tkA,tkB=comp.tkB;
 const refDate=date(rA.updated_at||rB.updated_at||new Date().toISOString().slice(0,10));
 L.blankPage(144,'DUELO COMPARATIVO DE ATIVOS  •  '+(m==='MISTO'?'B3 × NYSE / NASDAQ':m==='US'?'NYSE / NASDAQ':'B3 · BRASIL'));
 L.write(tkA+'  ×  '+tkB,L.M,54,{font:'serif',size:30,color:L.C.white});
 {const curto=(r,t)=>String(r.empresa||r.company_name||t).replace(/ (Ctf|Cert)\w* de Dep.*$| Units?$/i,''),nomes=curto(rA,tkA)+'  vs.  '+curto(rB,tkB),sz=[11.5,10,8.8].find(z=>L.lines(nomes,L.CW,{font:'bold',size:z})<=1)||8; // v1701: uma linha só; a segunda caía em cima da data
  L.wrap(nomes,L.M,93,L.CW,{font:'bold',size:sz,color:L.C.gold,maxLines:1})}
 L.write('Relatório Comparativo Institucional  •  Data de referência: '+refDate,L.M,118,{size:8.5,color:L.C.white});

 const gap=15,cardW=(L.CW-gap)/2,topY=160,cardH=430;
 const pares=[
  {row:rA,st:sA,ind:comp.a,tk:tkA,foto:fotos.get(tkA),x:L.M},
  {row:rB,st:sB,ind:comp.b,tk:tkB,foto:fotos.get(tkB),x:L.M+cardW+gap}
 ];
 for(const p of pares){
  L.rectangle(p.x,topY,cardW,cardH,L.C.white,L.C.rule);
  L.rectangle(p.x,topY,cardW,4,L.C.gold);
  L.logoBadge(p.tk,p.x+12,topY+16,38);
  L.write(p.tk,p.x+58,topY+18,{font:'serif',size:18,color:L.C.ink});
  L.wrap(p.row.empresa||p.row.company_name||p.tk,p.x+58,topY+40,cardW-68,{size:8.4,color:L.C.muted,leading:11,maxLines:2});

  // Faixa de cotação + data de referência
  L.rectangle(p.x+12,topY+68,cardW-24,42,L.C.paper,L.C.rule);
  L.write('COTAÇÃO DE REFERÊNCIA',p.x+20,topY+75,{font:'bold',size:6.8,color:L.C.muted});
  L.write(p.ind.preco!=null?p.ind.cur+' '+num(p.ind.preco,2):'N/D',p.x+20,topY+88,{font:'bold',size:14,color:L.C.ink});
  L.write(p.row.preco_em?quando1696(p.row.preco_em):'Ref.: '+date(p.row.updated_at||refDate),p.x+cardW-20,topY+84,{size:7.6,color:L.C.muted,right:true});
  if(p.row.preco_fonte)L.write(String(p.row.preco_fonte).slice(0,24),p.x+cardW-20,topY+95,{size:7,color:L.C.muted,right:true});

  // Fotografia real da operação (16:9 sem distorção)
  const imgX=p.x+12,imgY=topY+120,imgW=cardW-24,imgH=Math.round(imgW*9/16);
  L.rectangle(imgX,imgY,imgW,imgH,L.C.inkDeep,L.C.rule);
  if(p.foto?.img){
   L.drawImg(p.foto.img,imgX,imgY,imgW,imgH);
  }else{
   L.write('OPERAÇÃO · '+String(p.row.setor||p.row.sector||p.tk).toUpperCase(),imgX+imgW/2,imgY+imgH/2-5,{font:'bold',size:8,color:L.C.gold,center:true});
  }
  L.rectangle(imgX,imgY+imgH,imgW,28,L.C.inkDeep);
  L.wrap(p.foto?.legenda||'Operações corporativas da companhia',imgX+8,imgY+imgH+6,imgW-16,{size:7.3,color:L.C.white,leading:9.5,maxLines:2});

  // Resumo rápido dentro do card
  const kTop=imgY+imgH+38;
  L.write('SETOR',p.x+14,kTop,{font:'bold',size:6.8,color:L.C.muted});
  L.wrap(p.row.setor||p.row.sector||'Não informado',p.x+14,kTop+11,cardW-28,{font:'bold',size:8.6,color:L.C.ink,maxLines:1});
  L.line(p.x+14,kTop+29,p.x+cardW-14,kTop+29,L.C.rule);

  const mini=[
   ['NOTA QUANT',p.ind.score!=null?num(p.ind.score/10,1)+' / 10':'N/D',L.C.ink],
   ['PREÇO JUSTO',p.ind.justo!=null?p.ind.cur+' '+num(p.ind.justo,2):'N/D',L.C.ink],
   ['MARGEM SEG.',p.ind.margemSeg!=null?num(p.ind.margemSeg,1)+'%':'N/D',p.ind.margemSeg!=null?(p.ind.margemSeg>=0?L.C.green:L.C.red):L.C.muted],
   ['DIVIDEND YIELD',p.ind.dy!=null?num(p.ind.dy,1)+'%':'N/D',L.C.green]
  ];
  const colW=(cardW-28)/2;
  mini.forEach(([lbl,val,col],mi)=>{
   const mx=p.x+14+(mi%2)*colW,my=kTop+38+Math.floor(mi/2)*44;
   L.rectangle(mx,my,colW-6,36,L.C.paper,L.C.rule);
   L.write(lbl,mx+8,my+6,{font:'bold',size:6.6,color:L.C.muted});
   L.write(val,mx+8,my+19,{font:'bold',size:10.2,color:col});
  });
 }

 // Guia de leitura do relatório no rodapé da capa
 const gTop=topY+cardH+18;
 L.rectangle(L.M,gTop,L.CW,162,L.C.paper,L.C.rule);
 L.rectangle(L.M,gTop,4,162,L.C.gold);
 L.write('ESTRUTURA DESTE RELATÓRIO COMPARATIVO',L.M+16,gTop+12,{font:'bold',size:8.8,color:L.C.gold});
 const passos=[
  '1. Abertura Visual e Identificação Operacional — logos oficiais, cotações de referência e operações reais de '+tkA+' e '+tkB+'.',
  '2. Tabela Comparativa Lado a Lado — 12 indicadores comparados e o preço justo, com coluna objetiva de vantagem por critério.',
  '3. Pontos Positivos e Negativos — vantagens competitivas, caixa e rentabilidade versus riscos e fragilidades de cada ativo.',
  '4. Veredito Comparativo ("Quem leva vantagem neste duelo?") — síntese equilibrada em 7 critérios, sem forçar vencedora absoluta.',
  '5. Setor e Análises Completas Individuais — como ler o setor, fundamentos, valuation, preço justo, metodologia e análises técnicas.'
 ];
 let py=gTop+30;
 for(const st of passos){py=L.wrap(st,L.M+16,py,L.CW-28,{size:8.0,color:L.C.ink,leading:10.8,maxLines:2})+4}
 L.footer();
}

function desenharPaginaTabelaComparativa(L,comp){
 const {tkA,tkB,linhas}=comp;
 L.blankPage(65,'TABELA COMPARATIVA  •  '+tkA+' × '+tkB);
 L.write('Tabela comparativa de indicadores',L.M,82,{font:'serif',size:17,color:L.C.ink});
 {const p=[[tkA,comp.a.ate],[tkB,comp.b.ate]].filter(x=>x[1]),um=p.length===2&&p[0][1]===p[1][1];
  L.wrap(p.length?'Resultado, margens e caixa: 12 meses até '+(um?date(p[0][1]):p.map(x=>date(x[1])+' ('+x[0]+')').join(' e '))+'. Dívida e patrimônio: balanço da mesma data. P/L, P/VP e dividendos: preço da capa. EV/EBITDA e FCF Yield: valor de mercado da coleta.':'Comparação lado a lado dos principais múltiplos, rentabilidade, caixa, dívida e valuation disponíveis na análise.',L.M,105,L.CW,{size:8.2,leading:10.5,color:L.C.muted,maxLines:2})}

 const tTop=130,rowH=38;
 const colInd=184,colA=96,colB=96,colV=L.CW-colInd-colA-colB;
 L.rectangle(L.M,tTop,L.CW,28,L.C.inkDeep);
 L.write('INDICADOR',L.M+10,tTop+9,{font:'bold',size:7.6,color:L.C.white});
 L.write(tkA,L.M+colInd+colA-10,tTop+9,{font:'bold',size:8,color:L.C.gold,right:true});
 L.write(tkB,L.M+colInd+colA+colB-10,tTop+9,{font:'bold',size:8,color:L.C.gold,right:true});
 L.write('VANTAGEM',L.M+colInd+colA+colB+12,tTop+9,{font:'bold',size:7.6,color:L.C.white});

 let ry=tTop+28;
 linhas.forEach((row,i)=>{
  L.rectangle(L.M,ry,L.CW,rowH,i%2?L.C.white:L.C.paper,L.C.rule);
  L.write(row.label,L.M+10,ry+13,{font:'bold',size:8.4,color:L.C.ink});
  L.write(row.a,L.M+colInd+colA-10,ry+13,{font:row.vencedor===tkA?'bold':'sans',size:8.8,color:row.vencedor===tkA?L.C.green:L.C.ink,right:true});
  L.write(row.b,L.M+colInd+colA+colB-10,ry+13,{font:row.vencedor===tkB?'bold':'sans',size:8.8,color:row.vencedor===tkB?L.C.green:L.C.ink,right:true});
  const vx=L.M+colInd+colA+colB+10;
  if(row.vencedor){
   L.rectangle(vx,ry+9,colV-20,20,L.C.greenBg,L.C.greenBd);
   L.write('Vantagem '+row.vencedor,vx+(colV-20)/2,ry+14,{font:'bold',size:7.8,color:L.C.green,center:true});
  }else{
   L.rectangle(vx,ry+9,colV-20,20,L.C.slateBg,L.C.rule);
   L.write(row.info||row.nenhum?row.texto:'Sem vantagem conclusiva',vx+(colV-20)/2,ry+14,{size:7.1,color:L.C.muted,center:true});
  }
  ry+=rowH;
 });

 // Placar resumido da tabela
 const pA=linhas.filter(x=>x.vencedor===tkA).length;
 const pB=linhas.filter(x=>x.vencedor===tkB).length;
 const pN=linhas.filter(x=>!x.info).length-pA-pB;
 L.rectangle(L.M,ry+14,L.CW,64,L.C.goldSoft,L.C.rule);
 L.write('LEITURA OBJETIVA DA TABELA',L.M+12,ry+24,{font:'bold',size:8,color:L.C.gold});
 L.wrap('Critérios com vantagem identificada: '+tkA+' lidera em '+pA+' indicador(es), '+tkB+' lidera em '+pB+' indicador(es) e '+pN+' critério(s) não apresentam vantagem conclusiva (por ausência de dado ou empate técnico abaixo de 3%). Indicadores isolados não substituem a leitura qualitativa e setorial.',L.M+12,ry+38,L.CW-24,{size:8,color:L.C.ink,leading:11,maxLines:3});
 L.footer();
}

function desenharPaginaProsContras(L,rows,studies,comp){
 const [rA,rB]=rows,[sA,sB]=studies;
 const pcA=derivarProsContras(rA,sA,comp.a);
 const pcB=derivarProsContras(rB,sB,comp.b);
 L.blankPage(65,'PONTOS POSITIVOS E NEGATIVOS  •  '+comp.tkA+' × '+comp.tkB);
 L.write('Pontos positivos e negativos',L.M,82,{font:'serif',size:17,color:L.C.ink});
 L.wrap('Síntese dos pontos fortes e das fragilidades de cada empresa, utilizando exclusivamente os dados da análise original.',L.M,105,L.CW,{size:8.6,color:L.C.muted,maxLines:2});

 const blocos=[
  {tk:comp.tkA,nome:rA.empresa||rA.company_name||comp.tkA,setor:rA.setor||rA.sector||'',pc:pcA,top:132},
  {tk:comp.tkB,nome:rB.empresa||rB.company_name||comp.tkB,setor:rB.setor||rB.sector||'',pc:pcB,top:464}
 ];
 const blocoH=314,colGap=12,colW=(L.CW-colGap)/2;
 for(const b of blocos){
  // Cabeçalho da empresa
  L.rectangle(L.M,b.top,L.CW,38,L.C.inkDeep);
  L.logoBadge(b.tk,L.M+8,b.top+5,28);
  L.write(b.tk+'  —  '+b.nome,L.M+44,b.top+9,{font:'bold',size:10.2,color:L.C.white});
  L.write(b.setor||'Setor não informado',L.M+44,b.top+23,{size:7.6,color:L.C.gold});

  const boxTop=b.top+44,boxH=blocoH-44;
  // Bloco Pontos Positivos (verde)
  L.rectangle(L.M,boxTop,colW,boxH,L.C.greenBg,L.C.greenBd);
  L.rectangle(L.M,boxTop,colW,3.5,L.C.green);
  L.write('PONTOS POSITIVOS',L.M+11,boxTop+12,{font:'bold',size:8.6,color:L.C.green});
  let py=boxTop+30;
  for(const item of b.pc.pros){
   if(py>boxTop+boxH-26)break;
   py=L.wrap('+  '+item,L.M+11,py,colW-22,{size:8,color:L.C.ink,leading:11.2,maxLines:4})+7;
  }

  // Bloco Pontos Negativos (vermelho)
  const rx=L.M+colW+colGap;
  L.rectangle(rx,boxTop,colW,boxH,L.C.redBg,L.C.redBd);
  L.rectangle(rx,boxTop,colW,3.5,L.C.red);
  L.write('PONTOS NEGATIVOS E RISCOS',rx+11,boxTop+12,{font:'bold',size:8.6,color:L.C.red});
  let ny=boxTop+30;
  for(const item of b.pc.cons){
   if(ny>boxTop+boxH-26)break;
   ny=L.wrap('−  '+item,rx+11,ny,colW-22,{size:8,color:L.C.ink,leading:11.2,maxLines:4})+7;
  }
 }
 L.footer();
}

function desenharPaginaVeredito(L,comp,studies){
 const ver=construirVereditoComparativo(comp,studies);
 L.blankPage(65,'VEREDITO COMPARATIVO  •  '+comp.tkA+' × '+comp.tkB);
 L.write('Quem leva vantagem neste duelo?',L.M,82,{font:'serif',size:18,color:L.C.ink});
 L.wrap('Comparação estruturada por critério decisório, destacando onde cada empresa se sobressai sem forçar vencedora absoluta.',L.M,106,L.CW,{size:8.6,color:L.C.muted,maxLines:2});

 let cy=134;
 const cardH=66;
 for(const c of ver.criterios){
  L.rectangle(L.M,cy,L.CW,cardH,L.C.white,L.C.rule);
  L.rectangle(L.M,cy,4,cardH,c.vencedor?L.C.green:L.C.muted);
  L.write(c.titulo.toUpperCase(),L.M+14,cy+11,{font:'bold',size:8.3,color:L.C.ink});
  const badgeW=148,bx=L.M+L.CW-badgeW-12;
  if(c.vencedor){
   L.rectangle(bx,cy+8,badgeW,20,L.C.greenBg,L.C.greenBd);
   L.write('Vantagem: '+c.vencedor,bx+badgeW/2,cy+13,{font:'bold',size:8.2,color:L.C.green,center:true});
  }else{
   L.rectangle(bx,cy+8,badgeW,20,L.C.slateBg,L.C.rule);
   L.write('Sem vantagem conclusiva',bx+badgeW/2,cy+13,{size:7.4,color:L.C.muted,center:true});
  }
  L.wrap(c.detalhe,L.M+14,cy+32,L.CW-28,{size:8.2,color:L.C.muted,leading:11.5,maxLines:2});
  cy+=cardH+8;
 }

 // Bloco de síntese equilibrada
 const sTop=cy+8;
 L.rectangle(L.M,sTop,L.CW,114,L.C.inkDeep);
 L.rectangle(L.M,sTop,L.CW,3,L.C.gold);
 L.write('SÍNTESE DO DUELO  •  DIFERENÇAS E DESTAQUES',L.M+16,sTop+14,{font:'bold',size:8.8,color:L.C.gold});
 L.wrap(ver.sintese,L.M+16,sTop+34,L.CW-32,{size:8.8,color:L.C.white,leading:13,maxLines:5});
 L.footer();
}

/* ==================== v1687: O SETOR DE CADA EMPRESA (mesma conta e mesmo texto da aba Setor da ficha) ==================== */
async function carregarSetorDuelo(m0,rows){
 const G=w.DiarioGuiaSetor,M=w.DiarioGuiaSetorMotor;
 if(!M?.GUIAS||typeof G?.casoAtivo!=='function')return null;
 /* v1702: em Brasil × EUA cada lado usa a própria base, moeda e juro */
 const juroDe=m=>fin(m==='US'?w.DiarioDados?.macro?.fed?.()?.v:w.DiarioDados?.macro?.selic?.()?.v);
 const itens=[];
 for(const row of rows){
  const m=mercadoDe1697(m0,row),juro=juroDe(m);
  const tk=String(row?.ticker||'').toUpperCase(),mm=multUnico1652(m,row);
  const o={ticker:tk,mercado:m==='US'?'US':'BR',setor:row?.setor||row?.sector||'',segmento:(m==='BR'?w.DiarioFichasCompletas?.segmento?.(tk):'')||row?.segmento||'',sic:row?.sic||(m==='US'?w.DiarioDados?.fichaFiscalUS?.(tk)?.sic:'')||'',
   preco:pxUnico1652(m,row),cap:mm?.cap??fin(row?.valor_mercado_brl??row?.market_cap_usd??row?.market_cap??row?.cap),
   pl:mm&&fin(row?.pl)!=null?mm.pl:fin(row?.pl),dy:mm&&fin(row?.dividend_yield??row?.dy)!=null?mm.dy:fin(row?.dividend_yield??row?.dy),pvp:mm&&fin(row?.pvp)!=null?mm.pvp:fin(row?.pvp),juro:juro>0?juro:null};
  let r=null;try{r=await G.casoAtivo(o)}catch(e){console.warn('PDF setor',tk,e)}
  const id=r?.id||M.setorDe(o);
  itens.push({tk,row,id,guia:M.GUIAS[id]||M.GUIAS.geral,c:r?.c||null,fonte:r?.fonte||'',falhou:!!r?.falhou});
 }
 return {M,itens};
}
function desenharPaginasSetor(L,comp,setor){
 if(!setor?.itens?.length)return;
 const kicker='O SETOR DE CADA EMPRESA  •  '+comp.tkA+' × '+comp.tkB,base=780;
 const grupos=[];for(const it of setor.itens){const g=grupos.find(x=>x.id===it.id);if(g)g.tks.push(it.tk);else grupos.push({id:it.id,guia:it.guia,tks:[it.tk]})}
 const abre=(titulo,sub)=>{L.blankPage(65,kicker);L.write(titulo,L.M,82,{font:'serif',size:17,color:L.C.ink});L.wrap(sub,L.M,105,L.CW,{size:8.6,color:L.C.muted,maxLines:2});L.y=132};
 // Parte 1 — como ler o setor (uma página por setor; dois ativos do mesmo setor dividem a página)
 grupos.forEach((g,gi)=>{
  const G=g.guia;
  abre(gi?'O setor de cada empresa (continuação)':'O setor de cada empresa','Como o ramo ganha dinheiro, o que olhar e onde a conta engana. Mesmo texto da aba Setor da ficha do ativo.');
  L.rectangle(L.M,L.y,L.CW,38,L.C.inkDeep);
  L.write('COMO LER: '+String(G.nome).toUpperCase(),L.M+12,L.y+9,{font:'bold',size:10.2,color:L.C.white});
  L.write(g.tks.length>1?'Vale para '+g.tks.join(' e '):'Vale para '+g.tks[0],L.M+12,L.y+23,{size:7.6,color:L.C.gold});
  L.y+=52;
  for(const p of G.como)L.y=L.wrap(p,L.M,L.y,L.CW,{size:8.8,leading:12.6})+6;
  L.y+=6;
  const gap=12,colW=(L.CW-gap)/2,inW=colW-22,o8={size:8,leading:11.2};
  const hV=30+L.lines(G.olhar,inW,{font:'bold',size:9})*12.6+8+L.lines('A conta: '+G.formula,inW,o8)*11.2+12;
  const hE=30+L.lines(G.engana,inW,{font:'bold',size:9})*12.6+8+L.lines('A armadilha: '+G.armadilha,inW,o8)*11.2+12;
  const bh=Math.max(hV,hE),rx=L.M+colW+gap;
  L.rectangle(L.M,L.y,colW,bh,L.C.greenBg,L.C.greenBd);L.rectangle(L.M,L.y,colW,3.5,L.C.green);
  L.write('O QUE OLHAR',L.M+11,L.y+12,{font:'bold',size:8.6,color:L.C.green});
  let ty=L.wrap(G.olhar,L.M+11,L.y+30,inW,{font:'bold',size:9,leading:12.6})+8;L.wrap('A conta: '+G.formula,L.M+11,ty,inW,o8);
  L.rectangle(rx,L.y,colW,bh,L.C.redBg,L.C.redBd);L.rectangle(rx,L.y,colW,3.5,L.C.red);
  L.write('ONDE A CONTA ENGANA',rx+11,L.y+12,{font:'bold',size:8.6,color:L.C.red});
  ty=L.wrap(G.engana,rx+11,L.y+30,inW,{font:'bold',size:9,leading:12.6})+8;L.wrap('A armadilha: '+G.armadilha,rx+11,ty,inW,o8);
  L.y+=bh+20;
  L.write('OS NÚMEROS QUE IMPORTAM',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=18;
  const cN=150,dW=L.CW-cN-10;
  for(const [t,x] of G.ratios){
   const h=Math.max(L.lines(t,cN-8,{font:'bold',size:8.2}),L.lines(x,dW,{size:8}))*11.2;
   L.wrap(t,L.M,L.y,cN-8,{font:'bold',size:8.2,leading:11.2});L.wrap(x,L.M+cN,L.y,dW,{size:8,leading:11.2,color:L.C.ink});
   L.y+=h+5;L.line(L.M,L.y,L.W-L.M,L.y);L.y+=7;
  }
  L.y+=4;L.y=L.wrap('Onde encontrar: '+G.onde,L.M,L.y,L.CW,{size:7.8,leading:11,color:L.C.muted})+12;
  const rh=L.lines(G.regra,L.CW-30,{font:'serif',size:11})*15+20;
  L.rectangle(L.M,L.y,L.CW,rh,L.C.goldSoft,L.C.rule);L.rectangle(L.M,L.y,4,rh,L.C.gold);
  L.wrap(G.regra,L.M+16,L.y+10,L.CW-30,{font:'serif',size:11,leading:15});
  L.footer();
 });
 // Parte 2 — na prática: as contas do setor com o balanço de cada empresa
 const R={sim:['SIM',L.C.green,L.C.greenBg,L.C.greenBd],nao:['ATENÇÃO',L.C.red,L.C.redBg,L.C.redBd],sem:['CONFERIR',L.C.muted,L.C.paper,L.C.rule]};
 const gap=12,colW=(L.CW-gap)/2,inW=colW-22,qW=L.CW-96;
 const alturaCaso=it=>{
  const c=it.c;if(!c)return 38+16+L.lines('x',L.CW)*12+24;
  const tx=Math.max(L.lines(c.leitura||'—',inW,{size:8.2}),L.lines(c.engana||'—',inW,{size:8.2}))*11.6+40;
  const kp=Math.ceil(c.kpis.length/3)*46;
  const qs=c.perguntas.reduce((a,q)=>a+L.lines(q.p,qW,{font:'bold',size:8.2})*11.2+L.lines(q.x,qW,{size:7.4})*10.2+12,0);
  return 38+12+kp+8+tx+14+18+qs+10+L.lines(notaCaso(it),L.CW,{size:7.2})*10+8;
 };
 const notaCaso=it=>{const c=it.c;return (c?.seguir?.length?'Acompanhar: '+c.seguir.map(s=>{const t=String(s).replace(/\.$/,'');return t.charAt(0).toLowerCase()+t.slice(1)}).join('; ')+'. ':'')+(c?.falta?.length?'Sem base pública única para: '+c.falta.join(', ')+'. ':'')+(c?.nota?c.nota+' ':'')+'Fonte: '+(it.fonte||'CVM (DFP)')+(ateDe(it.row)?' e '+(it.row.documento_balanco_tipo||'ITR')+' de '+date(ateDe(it.row)):'')+'. Conta feita no aparelho, sem IA. Não é recomendação.'};
 abre('O setor na prática','O histórico usa balanços anuais; P/L e dívida atual usam o último trimestre. Cada quadro diz a data.');
 for(const it of setor.itens){
  const h=alturaCaso(it);
  if(L.y+h>base){L.footer();abre('O setor na prática (continuação)','O histórico usa balanços anuais; P/L e dívida atual usam o último trimestre. Cada quadro diz a data.')}
  const c=it.c,top=L.y;
  L.rectangle(L.M,top,L.CW,38,L.C.inkDeep);L.logoBadge(it.tk,L.M+8,top+5,28);
  L.write(it.tk+'  —  '+String(it.guia.nome),L.M+44,top+9,{font:'bold',size:10.2,color:L.C.white});
  L.write(c?.ano?(/-/.test(c.ano)?'Último informe: '+String(c.ano).split('-').reverse().join('/'):'Último balanço anual: '+c.ano+(ateDe(it.row)?'  ·  Último trimestre: '+date(ateDe(it.row)):'')):'Sem balanço anual na base',L.M+44,top+23,{size:7.6,color:L.C.gold});
  L.y=top+50;
  if(!c){L.y=L.wrap(it.falhou?'Não consegui buscar os balanços agora. A explicação do setor está na página anterior.':'Ainda não há balanço anual de '+it.tk+' na base. A explicação do setor está na página anterior.',L.M,L.y,L.CW,{size:8.6,leading:12,color:L.C.muted})+22;continue}
  const kW=(L.CW-16)/3;
  c.kpis.forEach((k,i)=>{const x=L.M+(i%3)*(kW+8),y=L.y+Math.floor(i/3)*46;
   L.rectangle(x,y,kW,40,L.C.paper,L.C.rule);
   L.wrap(String(k.t).toUpperCase(),x+8,y+6,kW-16,{font:'bold',size:6.6,color:L.C.muted,maxLines:1});
   L.write(String(k.v),x+8,y+16,{font:'bold',size:10.2,color:L.C.ink});
   L.wrap(String(k.s||''),x+8,y+29,kW-16,{size:6.3,color:L.C.muted,maxLines:1});
  });
  L.y+=Math.ceil(c.kpis.length/3)*46+8;
  const th=Math.max(L.lines(c.leitura||'—',inW,{size:8.2}),L.lines(c.engana||'—',inW,{size:8.2}))*11.6+40,rx=L.M+colW+gap;
  L.rectangle(L.M,L.y,colW,th,L.C.panel,L.C.rule);
  L.write('O QUE OS NÚMEROS DIZEM',L.M+11,L.y+11,{font:'bold',size:8,color:L.C.ink});
  L.wrap(c.leitura||'—',L.M+11,L.y+27,inW,{size:8.2,leading:11.6});
  L.rectangle(rx,L.y,colW,th,L.C.redBg,L.C.redBd);L.rectangle(rx,L.y,colW,3.5,L.C.red);
  L.write('ONDE ENGANA',rx+11,L.y+11,{font:'bold',size:8,color:L.C.red});
  L.wrap(c.engana||'—',rx+11,L.y+27,inW,{size:8.2,leading:11.6});
  L.y+=th+14;
  L.write('TRÊS PERGUNTAS ANTES DE COMPRAR',L.M,L.y,{font:'bold',size:8.6,color:L.C.gold});L.y+=18;
  for(const q of c.perguntas){
   const [rot,cor,bg,bd]=R[q.r]||R.sem;
   L.rectangle(L.W-L.M-66,L.y-1,66,16,bg,bd);L.write(rot,L.W-L.M-33,L.y+3,{font:'bold',size:7,color:cor,center:true});
   L.y=L.wrap(q.p,L.M,L.y,qW,{font:'bold',size:8.2,leading:11.2});
   L.y=L.wrap(q.x,L.M,L.y,qW,{size:7.4,leading:10.2,color:L.C.muted})+5;
   L.line(L.M,L.y,L.W-L.M,L.y);L.y+=7;
  }
  L.y+=3;L.y=L.wrap(notaCaso(it),L.M,L.y,L.CW,{size:7.2,leading:10,color:L.C.muted})+22;
 }
 L.footer();
}

async function renderizarBlocoComparativo(L,doc,m,rows,studies,opts={}){
 const fotos=await carregarFotosOperacionais(doc,rows,opts);
 const comp=construirTabelaComparativa(m,rows,studies,opts);
 desenharPaginaAberturaComparativa(L,m,rows,studies,comp,fotos);
 desenharPaginaTabelaComparativa(L,comp);
 desenharPaginaProsContras(L,rows,studies,comp);
 desenharPaginaVeredito(L,comp,studies);
 return {comp,fotos};
}

function cover(L,market,rows,studies,opts={}){
 const scored=studies.filter(x=>x.score!==null).length,verified=studies.filter(x=>x.validated).length;
 L.page(market==='BR'?'Brasil  |  B3':'Estados Unidos  |  NYSE e NASDAQ', (opts.automatic?'Top '+rows.length+' automático  •  ':'')+rows.length+' empresas  •  '+scored+' com score  •  '+verified+' com cálculo conferido',true);
 L.write(opts.automatic?'RANKING AUTOMÁTICO — NOTAS DE 0 A 10':'RESUMO DA SELEÇÃO',L.M,L.y,{font:'bold',size:10,color:L.C.gold});L.y+=27;
 L.y=L.wrap('Este material mostra as empresas com melhor pontuação quantitativa calculável, os fatores que elevaram suas notas e os riscos a conferir. A nota de 0 a 10 vem do score de 0 a 100 dividido por dez. Score alto não garante preço atrativo nem retorno futuro.',L.M,L.y,L.CW,{size:9.8,leading:15})+22;
 L.rectangle(L.M,L.y,L.CW,25,L.C.ink);
 const heads=[['TICKER',L.M+8],['EMPRESA',L.M+90],['NOTA',L.M+325],['COB.',L.M+397],['STATUS',L.M+447]];
 heads.forEach(([s,x])=>L.write(s,x,L.y+7,{font:'bold',size:7,color:L.C.white}));L.y+=25;
 rows.forEach((r,i)=>{const s=studies[i];L.rectangle(L.M,L.y,L.CW,33,i%2?L.C.paper:L.C.panel);
  const pre=opts.automatic?String(i+1).padStart(2,'0')+'  ':'';L.write(pre,L.M+8,L.y+10,{font:'bold',size:8.5});
  const dx=L.logo(r.ticker,L.M+8+(pre?18:0),L.y+8,14);L.write(r.ticker,L.M+8+(pre?18:0)+dx,L.y+10,{font:'bold',size:8.5});
  L.wrap(r.empresa||r.company_name||r.ticker,L.M+90,L.y+10,226,{size:8,maxLines:1});
  L.write(s.score===null?'N/D':num((opts.automatic?s.modelScore:s.score)/10,1)+'/10',L.M+325,L.y+10,{size:8});
  L.write(num(s.coverage,0)+'%',L.M+397,L.y+10,{size:8});
  L.write(s.validated?'Fórmula OK':'Revisar',L.M+447,L.y+10,{size:7.5,color:s.validated?L.C.green:L.C.red});
  L.y+=33;
 });
 L.y+=23;L.y=L.wrap('Critério: pontuações verificadas contra os pesos do método. Ausência de indicadores e divergência na fórmula exigem revisão. Leia as análises individuais e as fontes antes de tomar qualquer decisão.',L.M,L.y,L.CW,{size:8,color:L.C.muted,leading:11});L.footer();
}
function individual(L,m,row,st,i,total,opts={}){
 const title=String(i+1).padStart(2,'0')+' / '+String(total).padStart(2,'0')+'  '+row.ticker+'  —  '+st.company;
 L.page(title,(row.setor||row.sector||'Setor não informado')+'  |  Snapshot: '+date(row.updated_at));L.logo(row.ticker,L.W-L.M-34,76,34);
 L.write(opts.automatic?'NOTA NO RANKING AUTOMÁTICO':'NOTA QUANTITATIVA',L.M,L.y,{font:'bold',size:9,color:L.C.gold});
 L.write(st.score===null?'INCOMPLETO':num((opts.automatic?st.modelScore:st.score)/10,1)+' / 10',L.M,L.y+21,{font:'serif',size:22});
 {const c=coberturaNota(st);L.write(c.validas+' de '+c.previstas+' métricas previstas são válidas',L.W-L.M,L.y+43,{size:8,right:true,color:c.validas<c.previstas?L.C.red:L.C.muted})}
 L.write(st.level.toUpperCase(),L.W-L.M,L.y+27,{font:'bold',size:9,right:true,color:st.validated?L.C.green:L.C.red});L.y+=67;
 {const y0=L.y;L.rectangle(L.M,y0,L.CW,58,L.C.panel);L.wrap(st.profile||st.interpretation,L.M+12,y0+11,L.CW-24,{size:9,leading:13,maxLines:3});L.y=y0+76}
 L.write('POR QUE A EMPRESA RECEBEU ESTA PONTUAÇÃO',L.M,L.y,{font:'bold',size:9.5,color:L.C.gold});L.y+=24;
 st.parts.forEach(g=>{
  L.bar(g.name+'  ('+num(g.weight,g.weight%1?1:0)+'% de peso)  ·  '+deMetricas(g)+(g.total===1?' válida':' válidas'),g.points==null?null:g.points/10,g.weight/10);
  const metrics=g.metrics.filter(x=>x.number!=null).map(x=>x.label+': '+num(x.number,1)+(x.unit==='%'?'%':x.unit==='x'?'x':''));
  if(g.id==='dividendos'&&row.fiscal&&Number(row.dividend_yield)===0){const c=caixaDe(row);if(c?.dvd>0)metrics.push('sem data com em 12 meses, mas pagou '+reais(c.dvd,moedaDe(row))+' declarados antes')}
  const zr=zerados(row,g);if(zr.length)metrics.push(zr.join(' e ')+': vale zero (prejuízo em 12 meses)');
  if(!metrics.length){L.write('Não há dados suficientes para este critério.',L.M+3,L.y,{size:8,color:L.C.red});L.y+=17}
  else{L.y=L.wrap(metrics.join('   •   '),L.M+3,L.y,L.CW-6,{size:8,color:L.C.muted,leading:11,maxLines:2})+12;
   const f=foraDaMedia(row,g);if(f.length)L.y=L.wrap('Fora da média, sem virar zero: '+f.join('; ')+'.'+(g.points>=g.weight-.05?' '+num(g.points/10,1)+' de '+num(g.weight/10,g.weight%10?1:0)+' é a nota das métricas válidas, não cobertura completa.':''),L.M+3,L.y-6,L.CW-6,{size:7.6,color:L.C.red,leading:10.5,maxLines:2})+10}
 });
 L.y+=5;L.write('PONTOS POSITIVOS OBSERVADOS',L.M,L.y,{font:'bold',size:9,color:L.C.green});L.y+=16;
 for(const v of (st.positives.length?st.positives:['Dados insuficientes para sustentar uma tese positiva.']).slice(0,2)){L.y=L.wrap('• '+v,L.M,L.y,L.CW,{size:8.5,leading:12,maxLines:2})+4}
 L.y+=6;L.write('ALERTAS / LACUNAS PARA CONFERIR',L.M,L.y,{font:'bold',size:9,color:L.C.red});L.y+=16;
 for(const v of (l=>l.length?l:['Validar preço, demonstrações, riscos e premissas do setor.'])(st.risks.filter(v=>!/^(Score salvo|Modelo antigo)/.test(v))).slice(0,3)){L.y=L.wrap('• '+v,L.M,L.y,L.CW,{size:8.3,leading:12,maxLines:2})+4}
 L.y+=10;L.line(L.M,L.y,L.W-L.M,L.y);L.y+=8;
 const confEv=(row.fiscal?.ate?null:row.evidencia_confianca)||(st.coverage>=75?'alta':st.coverage>=45?'media':'baixa');const avisoEv=(st.coverage<50||confEv==='baixa')?' — Cobertura parcial: leitura nao conclusiva.':'';L.y=L.wrap((ateDe(row)?'FONTES: '+(m==='US'?row.fiscal?.of?'SEC (10-K e 10-Q) e TradingView (cotação, P/L projetado e PEG)':'TradingView (indicadores e cotação) e SEC ('+(row.documento_balanco_tipo||'balanço')+')':'CVM (balanço), B3 (proventos) e TradingView (cotação e valor de mercado)')+'. Resultado: 12 meses até '+date(ateDe(row))+'; saldos dessa data.':(st.sources.length?'FONTES: '+st.sources.join(', ')+'. ':'')+'Competência do balanço: '+date(st.competence)+'.')+' Coleta: '+date(st.fundamentals_at)+'. Técnico: '+date(st.technical_at)+'. Cobertura: '+num(st.coverage,0)+'% (Confiança: '+String(confEv).toUpperCase()+')'+avisoEv,L.M,L.y,L.CW,{size:7.7,color:L.C.muted,leading:11,maxLines:3});L.footer();
}
/* v1697: os dois ativos na mesma página (eram duas folhas quase vazias). */
function individualTecnica(L,rows){
 const lista=rows.filter(r=>r?.tecnico||r?.livermore);if(!lista.length)return;
 L.page('Análise técnica',lista.map(r=>String(r.ticker).toUpperCase()).join('  ×  ')+'  |  Preço de agora sobre os indicadores da coleta');
 for(const row of lista){
  const tec=row.tecnico||row.livermore;
  L.write(String(row.ticker).toUpperCase()+'  —  '+String(row.empresa||row.company_name||''),L.M,L.y,{font:'bold',size:11,color:L.C.ink});
  if(tec.veredito)L.write(String(tec.veredito).toUpperCase(),L.W-L.M-90,L.y,{font:'bold',size:11,color:L.C.gold});
  L.y+=18;L.line(L.M,L.y,L.W-L.M,L.y);L.y+=10;
  const fatos=(Array.isArray(tec.fatos)?tec.fatos:[]).map(f=>String(f).replace(/^MM200 /,'Distância da média de 200 dias (exponencial, preço de agora): ').replace(/^Momentum (12-1 )?/,'Momentum de 12 meses, sem o último mês: ').replace(/^RSI /,'RSI de 14 dias'+(row.tecnicos_em?' (coleta de '+quando1696(row.tecnicos_em)+')':'')+': '));
  for(const f of fatos)L.y=L.wrap('•  '+f,L.M,L.y,L.CW,{size:9,leading:13.5})+5;
  if(tec.resumo){L.y+=4;L.y=L.wrap(tec.resumo,L.M,L.y,L.CW,{size:8.8,leading:13,maxLines:5})+4}
  L.y+=20;
 }
 L.footer();
}
function methodology(L,m,opts={}){
 L.page('Como o score é calculado','Metodologia, validação, premissas e limitações');
 L.write('PESOS DO MODELO',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=23;
 for(const g of intelligence().weights[m])L.bar(g.name,g.weight);
 L.y+=22;
 if(opts.automatic){
  L.write('CRITÉRIOS DO TOP 10 AUTOMÁTICO',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=18;
  L.y=L.wrap(opts.method||'Notas conferidas. Liquidez, datas e qualidade de indicadores verificadas.',L.M,L.y,L.CW,{size:8.6,leading:12})+15;
 }
 for(const p of [
  'Cada métrica disponível é normalizada numa escala interna de 0 a 100. Dentro de cada grupo, o modelo usa a média das métricas presentes: a que não se aplica sai da média, '+(m==='BR'?'prejuízo em 12 meses vale zero em P/L e em Caixa, ':'')+'e a página da empresa mostra quantas das previstas entraram. A contribuição do grupo é essa média multiplicada pelo peso da categoria; o score total é a soma das contribuições.',
  'A validação de fórmula exige consistência da pontuação salva com o cálculo, cobertura adequada e datas recentes; não substitui uma auditoria independente das fontes. Valores ausentes nunca são substituídos por números inventados; se faltar uma categoria inteira, não se deve interpretar o resultado como score completo.',
  'A comparação entre setores requer cuidado: bancos, seguradoras, empresas cíclicas e negócios sem lucro podem não ser adequadamente representados por todos os múltiplos. As notas são um filtro, não um valuation ou preço-alvo.',
  'Para discutir se compensa comprar, verificar as demonstrações e notas, eventos extraordinários, concorrentes do mesmo setor, governança, dívida, valuation, preço atual, liquidez, cenário e tolerância pessoal ao risco.',
  'Os fundamentos vêm da coleta diária dos Rankings. No comparativo, o preço é buscado na hora de gerar o PDF, e P/L, P/VP, dividendos e margem são refeitos por ele. Confira as datas de cada página.'
 ]){L.y=L.wrap(p,L.M,L.y,L.CW,{size:9.2,leading:14})+19}
 L.footer();
}

/* v1700: de onde sai o FCF Yield e o que ele não diz. Ocupa o espaço livre da página do preço justo. */
/* v1704: preço justo em dólar, com as premissas escritas e a faixa. */
function precoJustoEUA(L,rows){
 const J=w.DiarioPrecoJustoEUA,US=J?rows.filter(ehUS):[];if(!US.length||!US.some(r=>w.DiarioDados?.fichaFiscalUS?.(r.ticker)))return;
 L.page('Preço justo em dólar','Conta do app com o balanço da SEC e o juro americano do dia');
 for(const r of US){const px=pxUnico1652('US',r)>0?pxUnico1652('US',r):fin(r.preco_referencia),v=J.deLinha(r,px);
  L.write(String(r.ticker),L.M,L.y,{font:'bold',size:13});L.write('Cotação US$ '+num(px,2),L.W-L.M,L.y+3,{size:9,right:true,color:L.C.muted});L.y+=24;
  if(v.justo!=null){const c=[['PESSIMISTA',v.pess],['BASE',v.justo],['OTIMISTA',v.otim]],W=(L.CW-20)/3;c.forEach(([n,x],i)=>{const X=L.M+i*(W+10),mg=margemDoPdf(x,px);L.rectangle(X,L.y,W,52,L.C.panel);L.write(n,X+9,L.y+8,{font:'bold',size:7.2,color:L.C.muted});L.write('US$ '+num(x,2),X+9,L.y+20,{font:'bold',size:12});L.write(mg==null?'':'Margem '+num(mg,1)+'%',X+9,L.y+38,{size:7.6,color:mg>=0?L.C.green:L.C.red})});L.y+=64}
  else{L.write('Preço justo N/D',L.M,L.y,{font:'bold',size:10,color:L.C.red});L.y+=16}
  L.y=L.wrap(J.explica(v),L.M,L.y,L.CW,{size:8.6,leading:12.5,maxLines:5})+22;
 }
 L.y=L.wrap('Pessimista: caixa 10% menor, metade do crescimento e desconto 1 ponto maior. Otimista: caixa 10% maior, crescimento maior e desconto meio ponto menor. Em banco muda o retorno sobre o patrimônio. O resultado depende mais dessas premissas do que da conta: serve para comparar, não é preço-alvo nem recomendação.',L.M,L.y,L.CW,{size:7.8,leading:10.8,color:L.C.muted,maxLines:5});
 L.footer();
}
function memoriaCaixaPdf(L,rows){
 const M=rows.map(r=>[r,caixaDe(r)]);if(!M.some(([,c])=>c))return;
 let curM='R$ ';const din=v=>reais(v,curM);
 L.y+=12;L.write('MEMÓRIA DO FCF YIELD: GERAR CAIXA NÃO É PODER DISTRIBUIR',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=16;
 const soUS=rows.every(ehUS),mista=!soUS&&rows.some(ehUS),orgao=soUS?'SEC':mista?'CVM e SEC':'CVM',moedaBi=soUS?'US$':mista?'':'R$';
 const cx=[L.M+L.CW-150,L.M+L.CW-8],bi=v=>num(v/1e9,2),pc=(c,k)=>c.pc?.[k]?.length===3?bi(c.pc[k][0])+' + '+bi(c.pc[k][1])+' − '+bi(c.pc[k][2]):'';
 const contas=k=>{const l=[...new Set(M.map(([,c])=>c?.ct?.[k]).filter(Boolean))];return l.length===1&&l[0].length<16?' (conta '+l[0]+')':''};
 const linhas=[
  ['Caixa das operações · atividade operacional'+contas('fco'),c=>din(c.fco),1],['   ano fechado + acumulado atual − mesmo período anterior, '+moedaBi+' bi',c=>pc(c,'fco'),0,1],
  ['   juros de dívida somados de volta ao lucro (despesa, sem saída aqui)',c=>c.jurosDevolvidos==null?'sem linha própria':'+ '+din(c.jurosDevolvidos)+(c.ct.jurad?' · '+c.ct.jurad:''),0,1],['   juros pagos dentro do caixa das operações',c=>({'não':'nenhum','parte':din(c.jurosNasOperacoes)+', já descontados','dentro':'já descontados','sem prova':'não dá para afirmar'})[c.juroNoCaixa],0,1],
  ['− Imobilizado e intangível · atividade de investimento'+contas('capex'),c=>din(c.capex),1],['   ano fechado + acumulado atual − mesmo período anterior, '+moedaBi+' bi',c=>pc(c,'capex'),0,1],['   contas do investimento no último balanço',c=>c.ct.capex?.length<16?c.ct.capex:c.ct.capex?'linha própria do 10-K e 10-Q':'',0,1],
  ['= Caixa livre',c=>din(c.fcl),2],
  ['÷ Valor de mercado na coleta dos Rankings',c=>din(c.cap),1],['   fonte e cotação da coleta',(c,r)=>[r.fiscal?.cap_fonte,r.fiscal?.cap_preco>0?moedaDe(r)+num(r.fiscal.cap_preco,2):''].filter(Boolean).join(' · '),0,1],
  ['= FCF Yield',c=>c.yield==null?'N/D':num(c.yield,1)+'%',2],
  ['− Juros pagos · atividade de financiamento'+contas('jurf'),c=>c.jurosJuntos?'junto do principal':c.juros==null?'não separado':c.juros===0&&(c.jurosNasOperacoes||c.juroNoCaixa==='dentro')?'já nas operações':din(c.juros),1],
  ['− Arrendamentos pagos · atividade de financiamento'+contas('arr'),c=>c.arr==null?'sem linha própria':din(c.arr),1],
  ['   contas de juros e de arrendamentos',c=>[c.ct.jurf||c.ct.jurop,c.ct.arr].filter(x=>x&&x.length<16).join(' e '),0,1],
  ['= Sobra antes de amortizar a dívida',c=>din(c.sobra),2],
  ['Dividendos e recompras pagos no período',c=>c.pago==null?'sem linha própria':din(c.pago),1],
  ['Fora do caixa livre: compra / venda de empresas e ativos',c=>(c.aq==null?'—':din(c.aq))+' / '+(c.vd==null?'—':din(c.vd)),1]];
 L.rectangle(L.M,L.y,L.CW,16,L.C.ink);L.write(orgao+', 12 meses até '+[...new Set(M.map(([r,c])=>c&&date(c.ate)).filter(Boolean))].join(' e '),L.M+7,L.y+4,{size:7.2,color:L.C.white});
 M.forEach(([r],i)=>L.write(String(r.ticker),cx[i],L.y+4,{font:'bold',size:7.4,color:L.C.gold,right:true}));L.y+=16;
 for(const [t,f,peso,fina] of linhas){if(soUS&&/somados de volta|contas do investimento|contas de juros/.test(t))continue;const h=fina?10:13;if(peso===2)L.rectangle(L.M,L.y,L.CW,h,L.C.panel);
  L.write(t,L.M+7,L.y+(fina?1:3),{font:peso===2?'bold':'sans',size:fina?6.6:7.6,color:fina?L.C.muted:L.C.ink});
  M.forEach(([r,c],i)=>{curM=moedaDe(r);L.write(c?f(c,r):'N/D',cx[i],L.y+(fina?1:3),{font:peso===2?'bold':'sans',size:fina?6.6:7.6,color:fina?L.C.muted:L.C.ink,right:true})});L.y+=h}
 L.y+=7;
 for(const [r,c] of M){if(!c)continue;
  const g='caixa livre positivo em '+c.positivos+' de '+c.exercicios+' anos fechados'+(c.recorrente===false?', sem prova de que se repete':c.recorrente?', recorrente':'');
  const dv=c.divida==='sem folga'?'sem folga: a sobra é negativa':c.divida==='com folga'?'dívida líquida de '+reais(c.dl,moedaDe(r))+', '+num(c.anosParaPagar,1)+' anos de sobra':c.divida==='caixa líquido'?'caixa líquido':'sem dado para medir';
  const ds={'não demonstrada':'não demonstrada: dividendo sairia de dívida ou do caixa guardado','não comprovada':'não comprovada: sobra positiva sem histórico ou com prejuízo','acima do que sobrou':'pagou mais do que sobrou no período','coberta no período':'o que pagou coube na sobra do período','sem dado':'sem dado para medir'}[c.distrib];
  L.y=L.wrap(r.ticker+' · Geração: '+g+'. Desalavancagem: '+dv+'. Distribuição: '+ds+'.',L.M,L.y,L.CW,{size:7.8,leading:10.6,maxLines:2})+3}
 if(M.every(([,c])=>!c||c.contadoUmaVez))L.y=L.wrap('Sem dupla contagem: as linhas do caixa das operações somam o total e nenhuma é de juros ou arrendamento pagos. Os dois saem só no financiamento, em linhas separadas, e são descontados uma vez.',L.M,L.y,L.CW,{size:7.8,leading:10.6,font:'bold',maxLines:2})+3;
 L.y=L.wrap('O caixa das operações inclui capital de giro e itens não recorrentes, que o balanço não separa. A sobra é antes de pagar o principal da dívida.',L.M,L.y,L.CW,{size:7,leading:9.5,color:L.C.muted,maxLines:1});
}
 // Página informativa adicional com a mesma tipografia/paleta editorial existente.
 // Não desloca a capa nem as fichas fundamentais já publicadas.
 function valuationPage(L,rows,opts={}){
  L.page('Preço justo e preços-teto','Mesma fonte dos Rankings · dados faltantes são N/D');
  const calc=intelligence()?.valuationBR;
  if(typeof calc!=='function'||typeof intelligence()?.precoJustoAcao!=='function')throw Error('Motor de valuation BR indisponível');
  // v1429: Bazin, Graham e o preço justo vêm da mesma fonte dos Rankings (mesmo número no app e no PDF).
  const yAc=Number(opts.yieldAceitavel)||.07,pjDe=r=>precoJustoConsolidado(r,{yieldAceitavel:yAc})||{};
  const yb=pjDe(rows[0]||{}).yieldBazinPct;
  L.y=L.wrap('Fórmula própria: lucro projetado × payout / ações / yield aceito ('+(yAc*100).toFixed(0)+'%). '+
   'Bazin: DPA 12m / yield mínimo ('+(yb!=null?yb.toFixed(1).replace('.',','):'6')+'%, o maior entre 6% e juro real + 1,5 p.p.). '+
   'Bazin hist.: média de 3 a 5 anos válidos / o mesmo yield. Graham: raiz de 22,5 × LPA × VPA. '+
   'Justo: resultado do método do perfil do setor, o mesmo dos Rankings. Bazin e Graham sozinhos são só referência.',
   L.M,L.y,L.CW,{size:8.5,leading:12})+17;
  L.write('PREÇO JUSTO/TETO (R$) E MARGEM DE SEGURANÇA (%)',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=20;
  const cols=[['Próprio','proprio'],['Bazin','bazin'],['Bazin hist.','bazinHistorico'],['Graham','graham'],['Justo','justo']],CWID=74;
  L.rectangle(L.M,L.y,L.CW,27,L.C.ink);
  L.write('ATIVO',L.M+7,L.y+7,{font:'bold',size:7.4,color:L.C.white});
  cols.forEach(([label],i)=>L.write(label,L.M+124+i*CWID,L.y+7,{font:'bold',size:7.2,color:L.C.white}));L.y+=27;
  for(const [i,r]of rows.entries()){
   const v=calc(r,{yieldAceitavel:yAc}),pj=pjDe(r),price=pxUnico1652('BR',r)>0?pxUnico1652('BR',r):null; // v1652: margem pelo preço único (o mesmo dos métodos)
   const valor=k=>k==='proprio'?v.methods.proprio:pj[k]??null;
   const margemDe=f=>margemDoPdf(f,price);
   L.rectangle(L.M,L.y,L.CW,43,i%2?L.C.paper:L.C.panel);
   L.write(String(r.ticker).slice(0,15),L.M+7,L.y+9,{font:'bold',size:8.2});
   L.write(/TTM|12 meses/.test(v.lucroBase||'')?'Lucro TTM':(v.lucroBase||'').includes('projetado')?'Lucro proj.':'Lucro N/D',L.M+7,L.y+25,{size:6.8,color:L.C.muted});
   for(let j=0;j<cols.length;j++){
    const key=cols[j][1],fair=valor(key),margin=margemDe(fair),x=L.M+124+j*CWID;
    /* v1527: método de proventos sem valor porque a empresa não pagou proventos nos últimos 12 meses. */
    const semProv=fair==null&&Number(r.dividend_yield)===0&&['proprio','bazin','bazinHistorico'].includes(key);
    L.write(semProv?'Sem proventos':fair==null?'N/D':'R$ '+num(fair,2),x,L.y+6,{size:7.4});
    L.write(semProv?'DY 12m = 0%':margin===null?'Margem N/D':num(margin,1)+'%',x,L.y+23,{size:7.3,
     color:semProv?L.C.muted:margin!==null&&margin>=0?L.C.green:L.C.red});
   }
   L.y+=43;
  }
  L.y+=12;
  for(const r of rows.slice(0,opts.comparativo?2:10)){const pj=pjDe(r);if(!pj.metodo&&!pj.motivoIndisponivel)continue;
   L.y=L.wrap(String(r.ticker)+(pj.justo!=null?' · método do Justo: '+String(pj.metodo).replace('Justified P/B','P/VP justificado').replace(/(\d)\.(\d)/g,'$1,$2')+'.':' · Justo N/D: '+(pj.motivoIndisponivel||pj.metodo)+'.'),L.M,L.y,L.CW,{size:8,leading:11,maxLines:2})+3}
  L.y+=5;
  L.y=L.wrap('Margem = (preço justo − cotação) ÷ preço justo, feita com os centavos impressos. '+
   'A fórmula própria usa lucro projetado informado ou lucro TTM implícito (valor mercado / P/L). '+
   'Bazin hist. é uma adaptação certificada por proventos, não a formulação clássica. N/D é falta de insumo compatível, não preço justo zero. '+
   'Valuation não equivale a recomendação ou preço-alvo.',
   L.M,L.y,L.CW,{size:7.8,leading:10.6,color:L.C.muted,maxLines:5});
  if(opts.comparativo)memoriaCaixaPdf(L,rows);
  L.footer();
 }

/* v1696: no comparativo o preço é o de agora, então a nota também é refeita; antes saía o aviso interno "Score salvo diverge". */
function notaDeAgora1696(m,r){try{const d=intelligence().diagnostics(m,r,Date.now(),null),k=m==='US'?'score_quant_us':'score_quant_br';return d?.modelScore!=null?{...r,[k]:d.modelScore}:r}catch{return r}}
async function build(m,rows,opts={}){
 if(!['BR','US','MISTO'].includes(m)||(m==='MISTO'&&!(opts.comparativo&&rows?.length===2))||!Array.isArray(rows)||rows.length<1||rows.length>10)throw Error('Selecione de 1 a 10 ações de um mesmo mercado.');
 if(new Set(rows.map(x=>x?.ticker)).size!==rows.length)throw Error('A seleção contém tickers repetidos.');
 if(!intelligence())throw Error('Validador de indicadores indisponível.');
 if(opts.requireVerified===true){
  if(opts.automatic!==true||rows.length!==10)throw Error('Top 10 homologado exige dez empresas verificadas.');
  const invalid=rows.filter(row=>{const d=intelligence().diagnostics(m,row,Date.now(),opts.medians||null);
   return !d.validated||d.modelScore===null||d.difference===null||d.difference>0.1;});
  if(invalid.length)throw Error('Documento/score não homologado: '+invalid.map(r=>r.ticker).join(', ').slice(0,90));
 }
 const hash=await hashSnapshot({tipo:'fundamental',m,metodo:'quant_v2_score / app v798',rows,automatic:!!opts.automatic,medianas:opts.medians||null,yieldAceitavel:opts.yieldAceitavel||.07});
 /* v1699: a foto é tirada antes de desenhar; sem o mínimo conferido, o PDF não sai. */
 const CP=w.DiarioCertificadoPDF,cert=CP?await CP.fotografar(rows.map(r=>r.ticker),Object.fromEntries(rows.map(r=>[String(r.ticker).toUpperCase(),{px:pxUnico1652(mercadoDe1697(m,r),r),em:r.preco_em||null,fonte:r.preco_fonte||null}]))):null;
 if(cert)CP.exigir(cert);
 const P=await libs(),doc=await P.PDFDocument.create();
 const ehComparativo=opts.comparativo===true&&!opts.automatic&&rows.length===2;
 doc.setTitle((ehComparativo?'Comparativo '+rows[0].ticker+' x '+rows[1].ticker:opts.automatic?'Top 10 automático':'Dossiê de ações')+' '+m+' - Diário de Trader');doc.setAuthor('Diário de Trader');
 doc.setSubject('Rastreabilidade do snapshot: SHA-256 '+hash+'; fonte quant_v2_score; metodologia v798');
 const chaves=['quant_v2_score','sha256:'+hash,'v798','cálculo determinístico'];doc.setKeywords(chaves);
 doc.registerFontkit(w.fontkit);
 const loaded=await Promise.all(['pdf-sans.ttf','pdf-sans-bold.ttf','pdf-serif-bold.ttf'].map(async name=>{
  const r=await fetch(name,{cache:'force-cache'});if(!r.ok)throw Error('Fonte PDF indisponível: '+name);
  return doc.embedFont(new Uint8Array(await r.arrayBuffer()),{subset:true});
 }));
 const L=drawing(doc,P,{sans:loaded[0],bold:loaded[1],serif:loaded[2]});
 L.logos.map=await (w.DiarioPDFLogos?.carregar(doc,rows.map(r=>r.ticker))||new Map());
 // Adicionar rastreabilidade sem alterar a composição editorial de capas e fichas.
 const fontesOficiais=rows.filter(r=>r.documento_balanco_id&&r.documento_balanco_url&&
  /^https:\/\/(?:dados\.cvm\.gov\.br|www\.sec\.gov)\//.test(r.documento_balanco_url));

 const studies=rows.map(r=>{const m0=m,m1=mercadoDe1697(m0,r);
   const study=intelligence().diagnostics(m1,ehComparativo?notaDeAgora1696(m1,r):r,Date.now(),opts.medians||null);
   // O retorno ao acionista no modelo US usa Dividend Yield validado, não exige buyback.
   if(m1==='US'&&r.dividend_yield!=null&&Number.isFinite(Number(r.dividend_yield)))
     study.risks=study.risks.filter(v=>!v.startsWith('Total Yield sem evidência suficiente'));
   return m1==='BR'||r.fiscal?.of?ajustarEstudo(r,study):study;
 });
 if(ehComparativo){
  const {comp}=await renderizarBlocoComparativo(L,doc,m,rows,studies,opts);
  desenharPaginasSetor(L,comp,await carregarSetorDuelo(m,rows));
  rows.forEach((r,i)=>individual(L,mercadoDe1697(m,r),r,studies[i],i,rows.length,opts));
  individualTecnica(L,rows);
  if(m==='BR')valuationPage(L,rows,opts);else if(rows.some(r=>caixaDe(r))){L.page('Caixa livre, conta por conta','De onde sai o caixa e o que sobra depois das obrigações');memoriaCaixaPdf(L,rows);L.footer()}
  precoJustoEUA(L,rows);
  for(const k of m==='MISTO'?['BR','US']:[m])methodology(L,k,opts);
 }else{
  cover(L,m,rows,studies,opts);rows.forEach((r,i)=>individual(L,m,r,studies[i],i,rows.length,opts));methodology(L,m,opts);if(m==='BR')valuationPage(L,rows,opts);
 }
 if(fontesOficiais.length){
  const F=w.DiarioFiscal,ats=ehComparativo&&cert&&F?.rastro?cert.ativos:null;
  L.page('Proveniência documental',ats?'Documento de cada empresa e até onde cada indicador pode ser rastreado':'Documento declarado de cada empresa; o vínculo de cada indicador é parcial');
  for(const row of fontesOficiais){const f=ats?.find(a=>a.tk===String(row.ticker).toUpperCase())?.entrada?.ficha;
   L.y=L.wrap(String(row.ticker)+' · '+(row.documento_balanco_tipo||'Documento')+' de '+date(row.data_competencia_balanco)+', protocolo '+String(row.documento_balanco_id)+(f?.dfp?.doc?(f.mk==='US'?' · 10-K de ':' · DFP de ')+date(f.dfp.ate)+', documento '+f.dfp.doc:''),L.M,L.y,L.CW,{font:'bold',size:8,leading:11})+3;
   L.y=L.wrap(String(row.documento_balanco_url),L.M,L.y,L.CW,{size:7.2,leading:10,color:L.C.muted})+9;
  }
  if(ats){
   L.y+=6;L.write('RASTRO DE CADA INDICADOR',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=16;
   L.y=L.wrap('Cada indicador aprovado está em um nível só. A: documento e conta oficial em cada parcela. B: parte contábil '+(ats.every(a=>a.mk==='US')?'da SEC':ats.some(a=>a.mk==='US')?'da CVM, da B3 ou da SEC':'da CVM ou da B3')+', com alguma parcela sem protocolo ou com cotação. C: usa fonte secundária. Conferir a conta não é comprovar o documento.',L.M,L.y,L.CW,{size:8,leading:11.5})+9;
   const X=[L.M+150,L.M+215,L.M+285];L.rectangle(L.M,L.y,L.CW,18,L.C.ink);L.write('INDICADOR',L.M+7,L.y+5,{font:'bold',size:7.2,color:L.C.white});ats.forEach((a,i)=>L.write(a.tk,X[i],L.y+5,{font:'bold',size:7.2,color:L.C.gold}));L.write('O QUE FALTA PARA O NÍVEL A',X[2],L.y+5,{font:'bold',size:7.2,color:L.C.white});L.y+=18;
   [...F.INDICADORES,'fcf_margin','ev_fcf','peg_ratio'].filter(k=>ats.some(a=>a.indicadores[k])).forEach((k,n)=>{const q=ats.map(a=>F.rastro(a,k)),z=[...new Set(q.flatMap(x=>x?.falta||[]))];L.rectangle(L.M,L.y,L.CW,20,n%2?L.C.paper:L.C.panel);
    L.write(F.NOMES[k]||k,L.M+7,L.y+6,{font:'bold',size:7.6});
    q.forEach((x,i)=>{const st=ats[i].indicadores[k]?.st;L.write(x?{completo:'A · Completo',oficial:'B · Oficial',secundario:'C · Secundária'}[F.nivel(ats[i],k)]:st==='na'?'Não se aplica':'Fora',X[i],L.y+6,{size:7.4,color:x?.completa?L.C.green:L.C.muted})});
    L.wrap(z.join('; ')||(q.some(Boolean)?'nada':'—'),X[2],L.y+6,L.CW-(X[2]-L.M)-6,{size:7,leading:9,color:L.C.muted,maxLines:1});L.y+=20});
  }
  L.footer();
 }
 if(cert)CP.anexar(doc,P,{sans:loaded[0],bold:loaded[1],serif:loaded[2]},cert);
 for(const pg of doc.getPages()){
  pg.drawText(ehComparativo?'Diário de Trader · Comparativo de Ativos':'Diário de Trader · Dossiê Quantitativo',{
   x:43,y:20,font:loaded[0],size:6,color:P.rgb(.38,.42,.46)});
 }
 if(cert)doc.setKeywords([...chaves,cert.id,cert.formulas]);
 const fname=ehComparativo
  ?('Comparativo-'+String(rows[0].ticker)+'-x-'+String(rows[1].ticker)+'-'+new Date().toISOString().slice(0,10)+'.pdf')
  :((opts.automatic?'Top10-Quantitativo-':'Dossie-')+m+'-'+new Date().toISOString().slice(0,10)+'-'+rows.length+'-acoes.pdf');
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:fname,pages:doc.getPageCount()};
}

/* Reutilização direta por pesquisa-pdf.js (COMPARE A B) sem duplicar gerador. */
async function desenharAberturaComparativaNoDoc(doc,P,fonts,m,rows,opts={}){
 if(!Array.isArray(rows)||rows.length!==2||!intelligence())return false;
 const L=drawing(doc,P,{sans:fonts.sans,bold:fonts.bold,serif:fonts.serif||fonts.bold});
 L.logos.map=await (w.DiarioPDFLogos?.carregar(doc,rows.map(r=>r.ticker))||new Map());
 const studies=rows.map(r=>{const k=mercadoDe1697(m||'BR',r);const e=intelligence().diagnostics(k,notaDeAgora1696(k,r),Date.now(),opts.medians||null);return k==='BR'||r.fiscal?.of?ajustarEstudo(r,e):e});
 await renderizarBlocoComparativo(L,doc,m||'BR',rows,studies,opts);
 return true;
}

async function share(m,rows,opts={},ticket=null){
 try{return await w.DiarioPDFiOS.deliver(await build(m,rows,opts),opts.comparativo?'Comparativo de ativos — Diário de Trader':'Dossiê de ações — Diário de Trader',ticket)}
 catch(e){ticket?.close?.();throw e}
}
w.DiarioScreenersRelatorio={precoJustoConsolidado,caixaDe,coberturaNota,ajustarEstudo,derivarProsContras,build,share,desenharAberturaComparativaNoDoc,fotoSetorOperacional,construirTabelaComparativa,construirVereditoComparativo};
})(window);
