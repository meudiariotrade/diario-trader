/* Dossiê de 1 a 10 ações. Reutiliza a biblioteca e as fontes PDF já instaladas no app. */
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
const colors={ink:'#1f2023',gold:'#ac8439',paper:'#fbfaf7',panel:'#efeeeb',muted:'#626770',rule:'#dcdad5',white:'#ffffff',green:'#24734c',red:'#ad4440'};
const num=(v,d=1)=>v===null||v===undefined||!Number.isFinite(Number(v))?'N/D':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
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
 function rectangle(x,t,width,height,color){pg.drawRectangle({x,y:H-t-height,width,height,color})}
 function line(x,t,x2,t2,color=C.rule){pg.drawLine({start:{x,y:H-t},end:{x:x2,y:H-t2},thickness:.7,color})}
 function write(s,x,t,opt={}){
  const f=opt.font==='bold'?font.bold:opt.font==='serif'?font.serif:font.sans,sz=opt.size||9,raw=text(s);
  const width=f.widthOfTextAtSize(raw,sz),left=opt.right?x-width:x;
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
 function page(title,subtitle,cover=false){
  pg=doc.addPage([W,H]);rectangle(0,0,W,cover?220:65,C.ink);
  write('DIÁRIO DE TRADER',M,19,{font:'bold',size:9,color:C.gold});
  write('ANÁLISES  /  SCREENERS',W-M,19,{size:8,color:C.white,right:true});
  rectangle(M,cover?191:61,42,3,C.gold);
  if(cover){write('Dossiê de ações',M,78,{font:'serif',size:29,color:C.white});wrap(title,M,122,CW,{font:'bold',size:16,color:C.gold});wrap(subtitle,M,158,CW,{size:10,color:C.white});y=243}
  else{const endTitle=wrap(title,M,82,CW,{font:'serif',size:16,leading:19,maxLines:2});const endSub=wrap(subtitle,M,Math.max(114,endTitle+7),CW,{size:9,color:C.muted,maxLines:2});y=Math.max(154,endSub+19)}
 }
 function footer(){
  const n=doc.getPageCount();line(M,793,W-M,793);
  write('Diário de Trader  •  Estudo educacional, não recomendação de investimento',M,805,{size:7,color:C.muted});
  write(String(n).padStart(2,'0'),W-M,805,{size:8,color:C.muted,right:true});
 }
 function bar(title,value,max=100){
  write(title,M,y,{size:8.7,color:C.muted});write(value==null?'N/D':num(value,1)+' / '+num(max,0),W-M,y,{font:'bold',size:8.7,right:true});
  rectangle(M,y+17,CW,4,C.rule);if(value!=null)rectangle(M,y+17,CW*Math.max(0,Math.min(1,value/max)),4,C.gold);y+=29;
 }
 const logos={map:null};function logo(tk,x,t,size){return w.DiarioPDFLogos?.desenhar(pg,logos.map,tk,x,t,size,H)||0}
 return {W,H,M,C,CW,page,footer,rectangle,write,wrap,bar,line,logo,logos,get y(){return y},set y(t){y=t}};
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
 L.write(st.level.toUpperCase(),L.W-L.M,L.y+27,{font:'bold',size:9,right:true,color:st.validated?L.C.green:L.C.red});L.y+=67;
 L.rectangle(L.M,L.y,L.CW,58,L.C.panel);L.y=L.wrap(st.profile||st.interpretation,L.M+12,L.y+11,L.CW-24,{size:9,leading:13,maxLines:3})+26;
 L.write('POR QUE A EMPRESA RECEBEU ESTA PONTUAÇÃO',L.M,L.y,{font:'bold',size:9.5,color:L.C.gold});L.y+=24;
 st.parts.forEach(g=>{
  L.bar(g.name+'  ('+g.weight+'% de peso)',g.points==null?null:g.points/10,g.weight/10);
  const metrics=g.metrics.filter(x=>x.number!=null).map(x=>x.label+': '+num(x.number,1)+(x.unit==='%'?'%':x.unit==='x'?'x':''));
  if(!metrics.length){L.write('Não há dados suficientes para este critério.',L.M+3,L.y,{size:8,color:L.C.red});L.y+=17}
  else L.y=L.wrap(metrics.join('   •   '),L.M+3,L.y,L.CW-6,{size:8,color:L.C.muted,leading:11,maxLines:2})+12;
 });
 L.y+=5;L.write('PONTOS POSITIVOS OBSERVADOS',L.M,L.y,{font:'bold',size:9,color:L.C.green});L.y+=16;
 for(const v of (st.positives.length?st.positives:['Dados insuficientes para sustentar uma tese positiva.']).slice(0,2)){L.y=L.wrap('• '+v,L.M,L.y,L.CW,{size:8.5,leading:12,maxLines:2})+4}
 L.y+=6;L.write('ALERTAS / LACUNAS PARA CONFERIR',L.M,L.y,{font:'bold',size:9,color:L.C.red});L.y+=16;
 for(const v of (st.risks.length?st.risks:['Validar preço, demonstrações, riscos e premissas do setor.']).slice(0,3)){L.y=L.wrap('• '+v,L.M,L.y,L.CW,{size:8.3,leading:12,maxLines:2})+4}
 L.y+=10;L.line(L.M,L.y,L.W-L.M,L.y);L.y+=8;
 L.y=L.wrap('FONTES: '+st.sources.join(', ')+'. Competência do balanço: '+date(st.competence)+'. Coleta: '+date(st.fundamentals_at)+'. Técnico: '+date(st.technical_at)+'. Cobertura: '+num(st.coverage,0)+'%.',L.M,L.y,L.CW,{size:7.7,color:L.C.muted,leading:11,maxLines:3});L.footer();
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
  'Cada métrica disponível é normalizada numa escala interna de 0 a 100. Dentro de cada grupo, o modelo usa a média das métricas presentes. A contribuição do grupo é essa média multiplicada pelo peso da categoria; o score total é a soma das quatro contribuições.',
  'A validação de fórmula exige consistência da pontuação salva com o cálculo, cobertura adequada e datas recentes; não substitui uma auditoria independente das fontes. Valores ausentes nunca são substituídos por números inventados; se faltar uma categoria inteira, não se deve interpretar o resultado como score completo.',
  'A comparação entre setores requer cuidado: bancos, seguradoras, empresas cíclicas e negócios sem lucro podem não ser adequadamente representados por todos os múltiplos. As notas são um filtro, não um valuation ou preço-alvo.',
  'Para discutir se compensa comprar, verificar as demonstrações e notas, eventos extraordinários, concorrentes do mesmo setor, governança, dívida, valuation, preço atual, liquidez, cenário e tolerância pessoal ao risco.',
  'Este PDF usa somente o snapshot disponível na aba Análises. Nenhuma consulta de cotações é feita ao exportar. Acompanhe as datas em cada página e confira cada informação diretamente na fonte.'
 ]){L.y=L.wrap(p,L.M,L.y,L.CW,{size:9.2,leading:14})+19}
 L.footer();
}

 // Página informativa adicional com a mesma tipografia/paleta editorial existente.
 // Não desloca a capa nem as fichas fundamentais já publicadas.
 function valuationPage(L,rows,opts={}){
  L.page('Preço justo e preços-teto','Mesma fonte dos Rankings · dados faltantes são N/D');
  const calc=intelligence()?.valuationBR,unico=intelligence()?.precoJustoAcao;
  if(typeof calc!=='function'||typeof unico!=='function')throw Error('Motor de valuation BR indisponível');
  // v1429: Bazin, Graham e o preço justo vêm da mesma fonte dos Rankings (mesmo número no app e no PDF).
  const macro=w.DiarioMacroFiscal||{},yAc=Number(opts.yieldAceitavel)||.07;
  const pjDe=r=>{const base=unico(r,macro,{yieldAceitavel:yAc}),rk=w.DiarioAnalisesPlus?.precoJustoAtivo?.(r.ticker);
   return rk?{...base,graham:rk.graham??null,bazin:rk.bazin??null,justo:rk.justo??null}:base};
  const yb=unico(rows[0]||{},macro).yieldBazinPct;
  L.y=L.wrap('Fórmula própria: lucro projetado × payout / ações / yield aceito ('+(yAc*100).toFixed(0)+'%). '+
   'Bazin: DPA 12m / yield mínimo ('+(yb!=null?yb.toFixed(1).replace('.',','):'6')+'%, o maior entre 6% e juro real + 1,5 p.p.). '+
   'Bazin hist.: média de 3 a 5 anos válidos / o mesmo yield. Graham: raiz de 22,5 × LPA × VPA. '+
   'Justo: média dos métodos do perfil do setor, o mesmo preço justo dos Rankings.',
   L.M,L.y,L.CW,{size:8.5,leading:12})+17;
  L.write('PREÇO JUSTO/TETO (R$) E MARGEM DE SEGURANÇA (%)',L.M,L.y,{font:'bold',size:9,color:L.C.gold});L.y+=20;
  const cols=[['Próprio','proprio'],['Bazin','bazin'],['Bazin hist.','bazinHistorico'],['Graham','graham'],['Justo','justo']],CWID=74;
  L.rectangle(L.M,L.y,L.CW,27,L.C.ink);
  L.write('ATIVO',L.M+7,L.y+7,{font:'bold',size:7.4,color:L.C.white});
  cols.forEach(([label],i)=>L.write(label,L.M+124+i*CWID,L.y+7,{font:'bold',size:7.2,color:L.C.white}));L.y+=27;
  for(const [i,r]of rows.entries()){
   const v=calc(r,{yieldAceitavel:yAc}),pj=pjDe(r),price=Number(r.preco_referencia)>0?Number(r.preco_referencia):null;
   const valor=k=>k==='proprio'?v.methods.proprio:pj[k]??null;
   const margemDe=f=>f!=null&&price!=null&&f>0?(f-price)/f*100:null;
   L.rectangle(L.M,L.y,L.CW,43,i%2?L.C.paper:L.C.panel);
   L.write(String(r.ticker).slice(0,15),L.M+7,L.y+9,{font:'bold',size:8.2});
   L.write(/TTM|12 meses/.test(v.lucroBase||'')?'Lucro TTM':(v.lucroBase||'').includes('projetado')?'Lucro proj.':'Lucro N/D',L.M+7,L.y+25,{size:6.8,color:L.C.muted});
   for(let j=0;j<cols.length;j++){
    const key=cols[j][1],fair=valor(key),margin=margemDe(fair),x=L.M+124+j*CWID;
    L.write(fair==null?'N/D':'R$ '+num(fair,2),x,L.y+6,{size:7.4});
    L.write(margin===null?'Margem N/D':num(margin,1)+'%',x,L.y+23,{size:7.3,
     color:margin!==null&&margin>=0?L.C.green:L.C.red});
   }
   L.y+=43;
  }
  L.y+=18;
  L.y=L.wrap('A fórmula própria usa lucro projetado informado ou lucro TTM implícito (valor mercado / P/L), ' +
   'identificado em cada linha. A média de Bazin de 3–5 anos é uma adaptação certificada por proventos. ' +
   'Margem = (preço justo − cotação) ÷ preço justo. A nota usa as margens auditadas do motor de score. '+
   'N/D não significa preço justo igual a zero. É ausência de insumo '+
   'documentado e compatível (lucro projetado, payout, ações, DPA, histórico, LPA/VPA). '+
   'A versão ajustada de Bazin é uma adaptação, não a formulação clássica. '+
   'Valuation não equivale a recomendação ou preço-alvo.',
   L.M,L.y,L.CW,{size:8.4,leading:12,maxLines:7});
  L.footer();
 }

async function build(m,rows,opts={}){
 if(!['BR','US'].includes(m)||!Array.isArray(rows)||rows.length<1||rows.length>10)throw Error('Selecione de 1 a 10 ações de um mesmo mercado.');
 if(new Set(rows.map(x=>x?.ticker)).size!==rows.length)throw Error('A seleção contém tickers repetidos.');
 if(!intelligence())throw Error('Validador de indicadores indisponível.');
 if(opts.requireVerified===true){
  if(opts.automatic!==true||rows.length!==10)throw Error('Top 10 homologado exige dez empresas verificadas.');
  const invalid=rows.filter(row=>{const d=intelligence().diagnostics(m,row,Date.now(),opts.medians||null);
   return !d.validated||d.modelScore===null||d.difference===null||d.difference>0.1;});
  if(invalid.length)throw Error('Documento/score não homologado: '+invalid.map(r=>r.ticker).join(', ').slice(0,90));
 }
 const hash=await hashSnapshot({tipo:'fundamental',m,metodo:'quant_v2_score / app v798',rows,automatic:!!opts.automatic,medianas:opts.medians||null,yieldAceitavel:opts.yieldAceitavel||.07});
  const P=await libs(),doc=await P.PDFDocument.create();
 doc.setTitle((opts.automatic?'Top 10 automático':'Dossiê de ações')+' '+m+' - Diário de Trader');doc.setAuthor('Diário de Trader');
 doc.setSubject('Rastreabilidade do snapshot: SHA-256 '+hash+'; fonte quant_v2_score; metodologia v798');
 doc.setKeywords(['quant_v2_score','sha256:'+hash,'v798','cálculo determinístico']);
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
 
 const studies=rows.map(r=>{
    const study=intelligence().diagnostics(m,r,Date.now(),opts.medians||null);
    // O retorno ao acionista no modelo US usa Dividend Yield validado, não exige buyback.
    if(m==='US'&&r.dividend_yield!=null&&Number.isFinite(Number(r.dividend_yield)))
      study.risks=study.risks.filter(v=>!v.startsWith('Total Yield sem evidência suficiente'));
    return study;
  });
 cover(L,m,rows,studies,opts);rows.forEach((r,i)=>individual(L,m,r,studies[i],i,rows.length,opts));methodology(L,m,opts);if(m==='BR')valuationPage(L,rows,opts);
 if(fontesOficiais.length){
  L.page('Proveniência documental','URLs declaradas no snapshot; vínculo individual da métrica ainda pode ser parcial');
  for(const row of fontesOficiais){
   L.y=L.wrap(String(row.ticker)+' · Protocolo '+String(row.documento_balanco_id),L.M,L.y,L.CW,{font:'bold',size:8,leading:11})+4;
   L.y=L.wrap(String(row.documento_balanco_url),L.M,L.y,L.CW,{size:7.4,leading:10})+12;
  }
  L.footer();
 }
 for(const pg of doc.getPages()){
  pg.drawText('Diário de Trader · Dossiê Quantitativo',{
   x:43,y:20,font:loaded[0],size:6,color:P.rgb(.38,.42,.46)});
 }
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:(opts.automatic?'Top10-Quantitativo-':'Dossie-')+m+'-'+new Date().toISOString().slice(0,10)+'-'+rows.length+'-acoes.pdf',pages:doc.getPageCount()};
}
async function share(m,rows,opts={},ticket=null){
 try{return await w.DiarioPDFiOS.deliver(await build(m,rows,opts),'Dossiê de ações — Diário de Trader',ticket)}
 catch(e){ticket?.close?.();throw e}
}
w.DiarioScreenersRelatorio={build,share};
})(window);
