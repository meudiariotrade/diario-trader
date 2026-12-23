/* v858 — PDF da Avaliação histórica (10 anos), desenhado em vetor com pdf-lib.
   iPhone/PWA não imprime com window.print(); aqui o arquivo é gerado no aparelho e entregue
   pelo compartilhar do iOS (DiarioPDFiOS). Nenhuma consulta ao Supabase. */
(function(w){
'use strict';
const fmt=(v,c=1)=>v==null||!Number.isFinite(v)?'—':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:c,maximumFractionDigits:c});
const pct=(v,c=1)=>v==null||!Number.isFinite(v)?'—':fmt(v*100,c)+'%';
const bi=v=>v==null||!Number.isFinite(v)?'—':Math.abs(v)>=1e9?fmt(v/1e9,1)+' bi':fmt(v/1e6,0)+' mi';
const media=xs=>{const v=xs.filter(Number.isFinite);return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
async function libs(){
 const load=file=>w.DiarioChunks?.load?w.DiarioChunks.load(file):new Promise((ok,no)=>{const s=document.createElement('script');s.src=file;s.onload=ok;s.onerror=()=>no(Error('Biblioteca não disponível: '+file));document.head.appendChild(s)});
 if(!w.PDFLib)await load('pdf-lib.min.js');
 if(!w.fontkit)await load('fontkit.umd.min.js');
 if(!w.PDFLib||!w.fontkit)throw Error('Motor PDF indisponível.');
 return w.PDFLib;
}
async function gerar(tk,c,meta={},pos=null){
 if(!c?.serie?.length)throw Error('Abra a avaliação histórica antes de salvar o PDF.');
 const P=await libs(),doc=await P.PDFDocument.create();doc.registerFontkit(w.fontkit);
 const [sans,bold]=await Promise.all(['pdf-sans.ttf','pdf-sans-bold.ttf'].map(async n=>{const r=await fetch(n,{cache:'force-cache'});if(!r.ok)throw Error('Fonte PDF indisponível: '+n);return doc.embedFont(new Uint8Array(await r.arrayBuffer()),{subset:true})}));
 /* v1528: kit visual único (mesmo desenho do PDF comparativo). Sem ele, segue o desenho antigo. */
 const serif=w.DiarioPDFKit?await fetch('pdf-serif-bold.ttf',{cache:'force-cache'}).then(async r=>r.ok?doc.embedFont(new Uint8Array(await r.arrayBuffer()),{subset:true}):null).catch(()=>null):null;
 const K=w.DiarioPDFKit?.criar?.(doc,P,{sans,bold,serif:serif||bold},{kicker:'AVALIAÇÃO HISTÓRICA  /  10 ANOS',rodape:'Diário de Trader  •  Avaliação histórica  •  Gerado em '+new Date().toLocaleDateString('pt-BR')+'  •  Dados da CVM/SEC e histórico ajustado'})||null;
 const us=!!meta.cik,MO=us?'US$ ':'R$ ';
 doc.setTitle('Avaliação histórica '+tk+' - Diário de Trader');doc.setAuthor('Diário de Trader');
 const W=595.28,H=841.89,M=K?K.M:36,CW=W-2*M,rgb=P.rgb;
 const C={tx:rgb(.07,.09,.12),mut:rgb(.39,.45,.53),rule:rgb(.85,.87,.9),ok:rgb(.06,.6,.42),neg:rgb(.85,.2,.2),at:rgb(.96,.62,.04),ln:rgb(.15,.39,.92),intr:rgb(.96,.62,.04),bg:rgb(.96,.97,.98)};
 let pg,y;
 const logos=await (w.DiarioPDFLogos?.carregar(doc,[tk])||new Map());
 const txt=(s,x,t,o={})=>{const f=o.bold?bold:sans,size=o.size||9;let str=String(s??'');
  if(o.max){while(str.length>1&&f.widthOfTextAtSize(str,size)>o.max)str=str.slice(0,-2)+'…'}
  const wd=f.widthOfTextAtSize(str,size),xx=o.align==='right'?x-wd:o.align==='center'?x-wd/2:x;
  pg.drawText(str,{x:xx,y:H-t-size,size,font:f,color:o.color||C.tx});return wd};
 const wrap=(s,x,t,max,o={})=>{const f=o.bold?bold:sans,size=o.size||8.5,lead=o.lead||size*1.35;let line='',yy=t;
  for(const w0 of String(s||'').split(/\s+/)){const tst=line?line+' '+w0:w0;if(f.widthOfTextAtSize(tst,size)>max&&line){txt(line,x,yy,o);yy+=lead;line=w0}else line=tst}
  if(line){txt(line,x,yy,o);yy+=lead}return yy};
 const rect=(x,t,wd,ht,color)=>pg.drawRectangle({x,y:H-t-ht,width:wd,height:ht,color});
 const lin=(x1,t1,x2,t2,color=C.rule,th=.6)=>pg.drawLine({start:{x:x1,y:H-t1},end:{x:x2,y:H-t2},thickness:th,color});
 const nova=()=>{
  if(K){K.pagina(tk+' · '+(meta.nome||''),(meta.setor?meta.setor+' · ':'')+'preço '+MO+fmt(c.atual?.preco,2)+' · exercícios '+(meta.exercicios||[]).join('–'));pg=K.pg;y=K.y;
   const lg=logos.get(tk.replace(/USDT$/,'').toUpperCase());if(lg){const h=24;w.DiarioPDFLogos?.desenhar(pg,logos,tk,W-M-h*(lg.r||1),80,h,H)}return}
  pg=doc.addPage([W,H]);y=M;
  const lw=w.DiarioPDFLogos?.desenhar(pg,logos,tk,M,y,22,H)||0;
  txt(tk+' · '+(meta.nome||''),M+(lw?lw+6:0),y+3,{bold:true,size:14,max:CW-150});
  txt('Avaliação histórica · '+(meta.exercicios||[]).join('–'),W-M,y+6,{size:8,color:C.mut,align:'right'});
  y+=30;lin(M,y,W-M,y);y+=10};
 const rodape=()=>{if(K)return;txt('Demonstrativos anuais consolidados e histórico ajustado de preços e proventos.',M,H-26,{size:6.6,color:C.mut,max:CW});
  txt('Gerado em '+new Date().toLocaleString('pt-BR')+' · Diário de Trader',W-M,H-16,{size:6.6,color:C.mut,align:'right'})};
 /* Com o kit, a paginação é automática: ens(h) garante h pontos livres e sincroniza pg/y com o kit. */
 const ens=h=>{if(!K)return;K.y=y;K.garantir(h);pg=K.pg;y=K.y};
 const sec=t=>{if(K){K.y=y;K.secao(t,2);pg=K.pg;y=K.y;return}if(y>H-120){rodape();nova()}txt(t,M,y,{bold:true,size:10.5});y+=18};
 // Velocímetro vetorial (mesmas zonas da tela)
 const ZONAS={roe:[0,.25,[.08,.15],1],margem:[0,.25,[.05,.12],1],dy:[0,.12,[.04,.07],1],dlpl:[-.5,2,[.5,1],-1],cagr:[-.2,.35,[0,.1],1],tr:[-.2,.35,[.05,.12],1]};
 const gauge=(ch,v,ref,cx,top,R)=>{const [mn,mx,[a,b],dir]=ZONAS[ch],cy=top+R,ang=q=>Math.PI*(1-Math.min(1,Math.max(0,(q-mn)/(mx-mn))));
  const zs=dir>0?[[mn,a,C.neg],[a,b,C.at],[b,mx,C.ok]]:[[mn,a,C.ok],[a,b,C.at],[b,mx,C.neg]];
  for(const [z1,z2,col] of zs){const n=14;for(let i=0;i<n;i++){const t1=ang(z1+(z2-z1)*i/n),t2=ang(z1+(z2-z1)*(i+1)/n);
   lin(cx+R*Math.cos(t1),cy-R*Math.sin(t1),cx+R*Math.cos(t2),cy-R*Math.sin(t2),col,5)}}
  if(Number.isFinite(ref)){const t=ang(ref);lin(cx+(R-6)*Math.cos(t),cy-(R-6)*Math.sin(t),cx+(R+6)*Math.cos(t),cy-(R+6)*Math.sin(t),C.tx,1.2)}
  if(Number.isFinite(v)){const t=ang(v);lin(cx,cy,cx+(R-9)*Math.cos(t),cy-(R-9)*Math.sin(t),C.tx,1.6)}
  pg.drawCircle({x:cx,y:H-cy,size:2.6,color:C.tx})};
 const card=(x,t,wd,ht)=>rect(x,t,wd,ht,C.bg);
 const indicador=(x,t,wd,ch,titulo,atual,ref,f)=>{card(x,t,wd,118);txt(titulo,x+8,t+7,{bold:true,size:8.4,max:wd-16});
  gauge(ch,atual,ref,x+wd/2,t+24,32);
  const melhor=Number.isFinite(atual)&&Number.isFinite(ref)?(ZONAS[ch][3]>0?atual>=ref:atual<=ref):null;
  txt(melhor==null?'Sem comparação':melhor?'Melhorando':'Piorando',x+wd/2,t+64,{size:7.6,align:'center',color:melhor==null?C.mut:melhor?C.ok:C.neg});
  txt('Histórico',x+8,t+82,{size:6.8,color:C.mut});txt(f(ref),x+8,t+92,{bold:true,size:9});
  txt('Atual',x+wd-8,t+82,{size:6.8,color:C.mut,align:'right'});txt(f(atual),x+wd-8,t+92,{bold:true,size:9,align:'right'})};
 const grafico=(x,t,wd,ht,titulo,pts,o={})=>{card(x,t,wd,ht);txt(titulo,x+8,t+7,{bold:true,size:8.4,max:wd-16});
  const p=pts.filter(q=>Number.isFinite(q.y));const l=x+40,r=x+wd-8,tp=t+24,bt=t+ht-18;
  if(p.length<2){txt('Dados insuficientes.',x+8,t+30,{size:8,color:C.mut});return}
  const ys=p.map(q=>q.y),mn=Math.min(0,...ys),mx=Math.max(...ys),sp=mx-mn||1,X=i=>l+(r-l)*(i/(p.length-1)),Y=v=>tp+(bt-tp)*(1-(v-mn)/sp);
  for(const v of [mn,mn+sp/2,mx]){lin(l,Y(v),r,Y(v));txt((o.f||(q=>fmt(q,1)))(v),l-3,Y(v)-3,{size:6,color:C.mut,align:'right'})}
  if(o.barras){const bw=Math.max(3,(r-l)/p.length*.55);p.forEach((q,i)=>{const y0=Y(0),y1=Y(q.y);rect(X(i)-bw/2,Math.min(y0,y1),bw,Math.max(.8,Math.abs(y1-y0)),q.y<0?C.neg:C.ln)})}
  else{for(let i=1;i<p.length;i++)lin(X(i-1),Y(p[i-1].y),X(i),Y(p[i].y),C.ln,1.4);p.forEach((q,i)=>pg.drawCircle({x:X(i),y:H-Y(q.y),size:1.6,color:C.ln}))}
  p.forEach((q,i)=>txt(String(q.x).slice(-2),X(i),bt+4,{size:6,color:C.mut,align:'center'}))};
 const cr=c.crescimento,a=c.atual,h=c.historico;
 nova();
 if(!K){txt((meta.setor?meta.setor+' · ':'')+'preço '+MO+fmt(a.preco,2)+' · exercícios '+(meta.exercicios||[]).join('–'),M,y,{size:8.5,color:C.mut,max:CW});y+=18}
 sec('Qualidade histórica · últimos 10 anos');
 const cw=(CW-3*8)/4;
 ens(128);
 indicador(M,y,cw,'roe','Rentabilidade (ROE)',a.roe,h.roe,v=>pct(v));
 indicador(M+(cw+8),y,cw,'margem','Margem líquida',a.margem,h.margem,v=>pct(v));
 indicador(M+2*(cw+8),y,cw,'dy','Dividend yield',a.dy,h.dy,v=>pct(v));
 indicador(M+3*(cw+8),y,cw,'dlpl','Dívida líquida / PL',a.dlpl,h.dlpl,v=>v==null||!Number.isFinite(v)?'—':fmt(v,2)+'x');
 y+=128;
 if(K){
  const gm=c.grahamMedio?MO+fmt(c.grahamMedio,2)+(c.descontoMedio==null?'':' ('+(c.descontoMedio<0?'desconto ':'ágio ')+pct(Math.abs(c.descontoMedio))+')'):null;
  K.y=y;
  K.tabela(['Preço × valor intrínseco (Graham)','Valor'],[['Valor intrínseco (último balanço)',MO+fmt(a.intrinseco,2)],['Preço',MO+fmt(a.preco,2)],[c.desconto==null||c.desconto<0?'Desconto':'Ágio',c.desconto==null?'—':pct(Math.abs(c.desconto))],...(gm?[['Com lucro médio de '+c.anosLucroMedio+' anos',gm]]:[])]);
  K.destaque('',(c.grahamMedio?'Com lucro médio de '+c.anosLucroMedio+' anos: '+MO+fmt(c.grahamMedio,2)+(c.descontoMedio==null?'':' ('+(c.descontoMedio<0?'desconto ':'ágio ')+pct(Math.abs(c.descontoMedio))+')')+'. ':'')+'√(22,5 × lucro × patrimônio) por ação de hoje. Estimativa, não recomendação.');
  pg=K.pg;y=K.y;
 }else{
 card(M,y,CW,52);txt('Preço × valor intrínseco (Graham)',M+8,y+7,{bold:true,size:8.4});
 txt('Valor intrínseco '+MO+fmt(a.intrinseco,2)+'   ·   Preço '+MO+fmt(a.preco,2),M+8,y+24,{size:9});
 txt(c.desconto==null?'—':(c.desconto<0?'Desconto ':'Ágio ')+pct(Math.abs(c.desconto)),W-M-8,y+18,{bold:true,size:14,align:'right',color:c.desconto<0?C.ok:C.neg});
 // v1432: Graham com lucro médio de 5 exercícios ao lado do Graham do último balanço.
 txt((c.grahamMedio?'Com lucro médio de '+c.anosLucroMedio+' anos: '+MO+fmt(c.grahamMedio,2)+(c.descontoMedio==null?'':' ('+(c.descontoMedio<0?'desconto ':'ágio ')+pct(Math.abs(c.descontoMedio))+')')+'. ':'')+'√(22,5 × lucro × patrimônio) por ação de hoje. Estimativa, não recomendação.',M+8,y+38,{size:6.8,color:C.mut,max:CW-16});
 y+=62;
 }
 // Preço mensal × degraus do valor intrínseco
 {const m=c.meses.filter(q=>q.c>0),ht=170;ens(ht+10);card(M,y,CW,ht);txt('Criação de valor · preço mensal × valor intrínseco anual',M+8,y+7,{bold:true,size:8.4});
  if(m.length>=12){const ints=c.serie.filter(q=>q.intrinseco>0),l=M+44,r=W-M-8,tp=y+26,bt=y+ht-30,t0=m[0].t,t1=m[m.length-1].t;
   const mx=Math.max(...m.map(q=>q.c),...ints.map(q=>q.intrinseco))*1.08,X=t=>l+(r-l)*(t-t0)/(t1-t0||1),Y=v=>tp+(bt-tp)*(1-v/mx);
   for(const v of [0,mx/2,mx]){lin(l,Y(v),r,Y(v));txt(fmt(v,2),l-3,Y(v)-3,{size:6,color:C.mut,align:'right'})}
   ints.forEach((q,i)=>{const s0=Date.UTC(q.ano+1,2,31)/1000,s1=ints[i+1]?Date.UTC(ints[i+1].ano+1,2,31)/1000:t1;if(s1<t0||s0>t1)return;lin(X(Math.max(s0,t0)),Y(q.intrinseco),X(Math.min(s1,t1)),Y(q.intrinseco),C.intr,1.8)});
   for(let i=1;i<m.length;i++)lin(X(m[i-1].t),Y(m[i-1].c),X(m[i].t),Y(m[i].c),C.ln,1.1);
   const anos=[...new Set(m.map(q=>q.ano))];anos.filter((q,i)=>i%Math.ceil(anos.length/8)===0).forEach(q=>{const tt=Date.UTC(q,0,1)/1000;if(tt>=t0)txt(String(q),X(tt),bt+4,{size:6,color:C.mut,align:'center'})});
   rect(M+8,y+ht-14,10,2,C.ln);txt('Preço mensal',M+22,y+ht-18,{size:6.8,color:C.mut});rect(M+90,y+ht-14,10,2,C.intr);txt('Valor intrínseco Graham, vigente a partir da publicação de cada balanço anual',M+104,y+ht-18,{size:6.8,color:C.mut})}
  else txt('Sem histórico de preço suficiente.',M+8,y+30,{size:8,color:C.mut});
  y+=ht+10}
 const gw=(CW-8)/2,gh=128;
 ens(gh+8);
 grafico(M,y,gw,gh,'Histórico do ROE',c.serie.map(q=>({x:q.ano,y:q.roe!=null?q.roe*100:null})),{f:v=>fmt(v,0)+'%'});
 grafico(M+gw+8,y,gw,gh,'Histórico da margem líquida',c.serie.map(q=>({x:q.ano,y:q.margem!=null?q.margem*100:null})),{f:v=>fmt(v,0)+'%'});
 y+=gh+8;rodape();if(K)ens(gh+14);else nova();
 grafico(M,y,gw,gh,'Histórico do dividend yield',c.serie.map(q=>({x:q.ano,y:q.dy!=null?q.dy*100:null})),{f:v=>fmt(v,1)+'%'});
 grafico(M+gw+8,y,gw,gh,'Dívida líquida ('+MO.trim()+')',c.serie.map(q=>({x:q.ano,y:q.dl})),{f:bi,barras:true});
 y+=gh+14;
 // v1432: qualidade do lucro (caixa operacional ÷ lucro) e dívida líquida em 5 anos.
 {const q=c.qualidade,d=q?.divida,xx=v=>v==null||!Number.isFinite(v)?'—':fmt(v,1)+'x';
  if(q&&(q.conversaoCaixa!=null||d)){
   const tq='Caixa operacional ÷ lucro ('+q.anosCaixa+' anos): '+(q.conversaoCaixa==null?'—':fmt(q.conversaoCaixa*100,0)+'%'+(q.leituraCaixa?' · '+q.leituraCaixa:''))+
    (d?'   ·   Dívida líquida '+d.anoIni+'→'+d.anoFim+': '+MO+bi(d.dlIni)+' → '+MO+bi(d.dlFim)+' ('+d.tendencia+'), dív./EBITDA '+xx(d.alavIni)+' → '+xx(d.alavFim):'');
   if(K){K.y=y;K.destaque('Qualidade do lucro e da dívida',tq);pg=K.pg;y=K.y}
   else{card(M,y,CW,40);txt('Qualidade do lucro e da dívida',M+8,y+6,{bold:true,size:8.4});
   txt(tq,M+8,y+22,{size:7.6,max:CW-16});
   y+=50}}}
 sec('Crescimento histórico');
 ens(gh+8);
 grafico(M,y,CW,gh,'Lucro líquido ('+MO.trim()+')',c.serie.map(q=>({x:q.ano,y:q.luc})),{f:bi,barras:true});y+=gh+8;
 const kw=(CW-3*8)/4;
 ens(110);
 [['CAGR de lucros',cr.lucros,'cagr'],['CAGR do valor de mercado',cr.valorMercado,'cagr'],['CAGR do valor intrínseco',cr.intrinseco,'cagr'],['Retorno total (com dividendos)',cr.totalReturn,'tr']].forEach(([t,v,ch],i)=>{
  const x=M+i*(kw+8);card(x,y,kw,100);wrap(t,x+8,y+6,kw-16,{bold:true,size:7.6,lead:9.5});gauge(ch,v,null,x+kw/2,y+28,30);
  txt(pct(v)+' ao ano',x+kw/2,y+76,{bold:true,size:9,align:'center',color:v>0?C.ok:v<0?C.neg:C.mut})});
 y+=110;
 {const ult=c.serie[c.serie.length-1],med=media(c.serie.slice(-5).map(q=>q.dps||0)),qtd=Number(pos?.q)||0;
  ens(gh+30);
  grafico(M,y,CW,gh,'Dividendos por ação ('+MO.trim()+' por ano)',c.serie.map(q=>({x:q.ano,y:q.dps||0})),{f:v=>fmt(v,2),barras:true});y+=gh+6;
  const tdiv='Média 5 anos: '+MO+fmt(med,2)+'   ·   Payout '+(ult?.ano||'')+': '+pct(ult?.payout)+(qtd?'   ·   Você recebe (média, '+qtd+' ações): '+MO+fmt(med*qtd,2)+'/ano':'');
  if(K){K.y=y;K.paragrafo(tdiv,{size:8.4});pg=K.pg;y=K.y}else{txt(tdiv,M,y,{size:8.4,max:CW});y+=16}}
 // Tabela anual
 ens(110);
 sec('Dados anuais usados no cálculo');
 const cols=[['Ano',30],['Receita',62],['Lucro',62],['Patrimônio',66],['ROE',44],['Margem',44],['Dív. líq.',62],['Preço',52],['DY',40]];
 const linhasAno=c.serie.map(q=>[String(q.ano),bi(q.rec),bi(q.luc),bi(q.pl),pct(q.roe),pct(q.margem),bi(q.dl),q.preco==null?'—':fmt(q.preco,2),pct(q.dy)]);
 const notaAno='Valores em '+MO.trim()+' extraídos dos relatórios anuais ('+(us?'10-K/20-F da SEC':'DFP da CVM')+'). O valor intrínseco usa a fórmula de Graham e serve só como referência educativa; confira o documento original antes de qualquer decisão.';
 if(K){K.y=y;K.tabela(cols.map(q=>q[0]),linhasAno);K.destaque('',notaAno);pg=K.pg;y=K.y;
  {const CP=w.DiarioCertificadoPDF,f=CP?await CP.fotografar([tk]).catch(()=>null):null;CP?.anexar(doc,P,{sans,bold,serif:serif||bold},f,{rodape:false})} // v1699
  K.rodapes(0)}
 else{
 let x=M;cols.forEach(([n,wd],i)=>{txt(n,i?x+wd:x,y,{bold:true,size:7.2,color:C.mut,align:i?'right':'left'});x+=wd});y+=12;lin(M,y,W-M,y);y+=4;
 for(const q of c.serie){if(y>H-50){rodape();nova()}
  x=M;[String(q.ano),bi(q.rec),bi(q.luc),bi(q.pl),pct(q.roe),pct(q.margem),bi(q.dl),q.preco==null?'—':fmt(q.preco,2),pct(q.dy)].forEach((v,i)=>{const wd=cols[i][1];txt(v,i?x+wd:x,y,{size:7.4,align:i?'right':'left'});x+=wd});y+=12}
 y+=6;wrap('Valores em '+MO.trim()+' extraídos dos relatórios anuais ('+(us?'10-K/20-F da SEC':'DFP da CVM')+'). O valor intrínseco usa a fórmula de Graham e serve só como referência educativa; confira o documento original antes de qualquer decisão.',M,y,CW,{size:7.2,color:C.mut});
 rodape();
 }
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Historico-'+tk+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:doc.getPageCount()};
}
async function salvar(tk,c,meta,pos,ticket=null){
 try{const pdf=await gerar(tk,c,meta,pos);
  if(w.DiarioPDFiOS?.deliver)return await w.DiarioPDFiOS.deliver(pdf,'Avaliação histórica '+tk+' — Diário de Trader',ticket);
  const url=URL.createObjectURL(pdf.blob),a=document.createElement('a');a.href=url;a.download=pdf.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),300000);return {pages:pdf.pages};
 }catch(e){ticket?.close?.();throw e}
}
/* v1230 — Relatório de Cobertura Institucional (PDF padrão casa de research) */
async function gerarCobertura(d){
 const P=await libs(),doc=await P.PDFDocument.create();doc.registerFontkit(w.fontkit);
 const [sans,bold]=await Promise.all(['pdf-sans.ttf','pdf-sans-bold.ttf'].map(async n=>{const r=await fetch(n,{cache:'force-cache'});if(!r.ok)throw Error('Fonte PDF indisponível: '+n);return doc.embedFont(new Uint8Array(await r.arrayBuffer()),{subset:true})}));
 const tk=String(d.ticker||'ATIVO').toUpperCase();
 doc.setTitle('Relatório de Cobertura '+tk+' - Diário de Trader');doc.setAuthor('Diário de Trader · Equity Research');
 const W=595.28,H=841.89,M=34,CW=W-2*M,rgb=P.rgb;
 const C={
  dark:rgb(.08,.10,.14),gold:rgb(.79,.65,.42),white:rgb(1,1,1),
  tx:rgb(.08,.10,.14),mut:rgb(.40,.46,.54),rule:rgb(.84,.87,.91),bg:rgb(.96,.97,.98),
  ok:rgb(.05,.55,.38),okBg:rgb(.91,.98,.94),neg:rgb(.82,.18,.18),negBg:rgb(.99,.92,.92),
  at:rgb(.78,.48,.04),atBg:rgb(.99,.96,.89)
 };
 let pg=doc.addPage([W,H]),y=0;
 const logos=await (w.DiarioPDFLogos?.carregar(doc,[tk])||new Map());
 const txt=(s,x,t,o={})=>{const f=o.bold?bold:sans,size=o.size||8.8;let str=String(s??'');
  if(o.max){while(str.length>1&&f.widthOfTextAtSize(str,size)>o.max)str=str.slice(0,-2)+'…'}
  const wd=f.widthOfTextAtSize(str,size),xx=o.align==='right'?x-wd:o.align==='center'?x-wd/2:x;
  pg.drawText(str,{x:xx,y:H-t-size,size,font:f,color:o.color||C.tx});return wd};
 const wrap=(s,x,t,max,o={})=>{const f=o.bold?bold:sans,size=o.size||8.3,lead=o.lead||size*1.36;let line='',yy=t;
  for(const w0 of String(s||'').split(/\s+/)){const tst=line?line+' '+w0:w0;if(f.widthOfTextAtSize(tst,size)>max&&line){txt(line,x,yy,o);yy+=lead;line=w0}else line=tst}
  if(line){txt(line,x,yy,o);yy+=lead}return yy};
 const rect=(x,t,wd,ht,color)=>pg.drawRectangle({x,y:H-t-ht,width:wd,height:ht,color});
 const lin=(x1,t1,x2,t2,color=C.rule,th=.6)=>pg.drawLine({start:{x:x1,y:H-t1},end:{x:x2,y:H-t2},thickness:th,color});
 const brl=v=>v==null||!Number.isFinite(v)?'—':'R$ '+fmt(v,2);
 const sin=(v,c=1)=>v==null||!Number.isFinite(v)?'—':(v>0?'+':'')+fmt(v,c)+'%';
 const rodape=()=>{
  lin(M,H-34,W-M,H-34,C.rule,.6);
  txt('Material analítico gerado no aparelho com dados públicos (CVM/Screener/Profit). Não constitui oferta ou recomendação oficial de investimento.',M,H-27,{size:6.4,color:C.mut,max:CW-120});
  txt(new Date().toLocaleString('pt-BR')+' · Diário de Trader',W-M,H-27,{size:6.4,color:C.mut,align:'right'});
 };
 const ensure=need=>{if(y+need>H-42){rodape();pg=doc.addPage([W,H]);y=M}};
 const sec=t=>{ensure(54);txt(t,M,y,{bold:true,size:10,color:C.dark});y+=14;lin(M,y,W-M,y,C.gold,1.1);y+=9};

 // Faixa executiva superior
 rect(0,0,W,86,C.dark);
 const lw=w.DiarioPDFLogos?.desenhar(pg,logos,tk,M,18,28,H)||0;
 txt('EQUITY RESEARCH · RELATÓRIO DE COBERTURA',M+(lw?lw+10:0),16,{bold:true,size:7.2,color:C.gold});
 txt(tk+' · '+(d.empresa||''),M+(lw?lw+10:0),27,{bold:true,size:15,color:C.white,max:CW-175});
 txt((d.setor||'—')+(d.porte?' · '+d.porte+' Cap':'')+' · Base '+new Date().toLocaleDateString('pt-BR'),M+(lw?lw+10:0),48,{size:8,color:rgb(.72,.76,.82),max:CW-175});

 const rat=String(d.rating||'NEUTRO').toUpperCase();
 const ratCol=rat.includes('COMPRA')?C.ok:rat.includes('VENDA')||rat.includes('CAUTELA')?C.neg:C.at;
 const ratBg=rat.includes('COMPRA')?C.okBg:rat.includes('VENDA')||rat.includes('CAUTELA')?C.negBg:C.atBg;
 rect(W-M-136,16,136,54,ratBg);
 txt('RATING',W-M-68,21,{bold:true,size:6.8,color:C.mut,align:'center'});
 txt(rat,W-M-68,31,{bold:true,size:11.5,color:ratCol,align:'center'});
 txt((d.alvoFonte||'Alvo 12M')+': '+brl(d.alvo)+' ('+sin(d.upside,1)+')',W-M-68,50,{bold:true,size:7.6,color:C.tx,align:'center',max:128});
 y=98;

 // Barra de métricas-chave
 const kpis=[['Cotação',brl(d.preco)],['P/L',d.pl>0?fmt(d.pl,1)+'x':'—'],['P/VP',d.pvp!=null?fmt(d.pvp,2)+'x':'—'],['EV/EBITDA',d.ev_ebitda!=null?fmt(d.ev_ebitda,1)+'x':'—'],['ROE',d.roe!=null?fmt(d.roe,1)+'%':'—'],['DY 12m',d.dy!=null?fmt(d.dy,1)+'%':'—'],['DL/EBITDA',d.dl_eb!=null?fmt(d.dl_eb,1)+'x':'—']];
 const kw=CW/kpis.length;
 rect(M,y,CW,38,C.bg);
 kpis.forEach(([k,v],i)=>{const cx=M+i*kw+kw/2;txt(k,cx,y+7,{size:6.8,color:C.mut,align:'center'});txt(v,cx,y+19,{bold:true,size:9.5,align:'center'})});
 y+=48;

 // 1. Cenários DCF + Matriz de Sensibilidade
 if(d.dcf){
  sec('1. Valuation DCF (5 anos) — Cenários & Sensibilidade (WACC × g)');
  const scW=(CW-16)/3;
  const scs=[['BEAR (CONSERVADOR)',d.dcf.bear,C.negBg,C.neg,'g−2% · WACC+1,5%'],[d.alvoFonte&&d.alvoFonte!=='DCF base'?'BASE':'BASE (ALVO 12M)',d.dcf.base,C.okBg,C.ok,'Premissas base'],['BULL (OTIMISTA)',d.dcf.bull,C.bg,C.tx,'g+2% · WACC−1,5%']];
  scs.forEach(([lb,val,bg,col,nt],i)=>{
   const sx=M+i*(scW+8),up=val&&d.preco?(val/d.preco-1)*100:null;
   rect(sx,y,scW,48,bg);
   txt(lb,sx+8,y+6,{bold:true,size:6.8,color:C.mut});
   txt(brl(val),sx+8,y+17,{bold:true,size:11.5,color:col});
   txt(sin(up,1)+' · '+nt,sx+8,y+34,{size:7,color:C.mut,max:scW-14});
  });
  y+=56;
  if(d.dcf.ws?.length&&d.dcf.gs?.length){
   const c0=58,cw=(CW-c0)/d.dcf.gs.length;
   txt('WACC \\ g',M+4,y,{bold:true,size:7.2,color:C.mut});
   d.dcf.gs.forEach((gCol,j)=>txt(fmt(gCol,1)+'%',M+c0+(j+1)*cw-4,y,{bold:true,size:7.2,color:C.mut,align:'right'}));
   y+=12;lin(M,y,W-M,y);y+=3;
   for(const row of d.dcf.mat||[]){
    txt(fmt(row.w,1)+'%',M+4,y+2,{bold:true,size:7.5});
    row.cells.forEach((cell,j)=>{
     const cx=M+c0+j*cw,bg=cell.u==null?C.bg:cell.u>=15?C.okBg:cell.u<=-10?C.negBg:C.atBg;
     rect(cx+1,y,cw-2,14,bg);
     txt(cell.v?fmt(cell.v,2)+' ('+sin(cell.u,0)+')':'—',cx+cw-4,y+3,{bold:!!cell.mid,size:7,color:cell.u>=15?C.ok:cell.u<=-10?C.neg:C.tx,align:'right',max:cw-6});
    });
    y+=16;
   }
   y+=6;
  }
 }

 // 2. Tabela de Pares (Comps)
 if(d.comps?.length){
  sec('2. Tabela de Pares (Comps) · '+(d.setor||'Setor'));
  const cols=[['Ativo',74],['Preço',64],['P/L',54],['P/VP',54],['EV/EB',56],['ROE',58],['DY',54],['DL/EB',54]];
  let x=M;cols.forEach(([n,wd],i)=>{txt(n,i?x+wd:x,y,{bold:true,size:7.4,color:C.mut,align:i?'right':'left'});x+=wd});
  y+=12;lin(M,y,W-M,y);y+=4;
  for(const p of d.comps){
   ensure(18);
   if(p.self)rect(M,y-2,CW,14,C.atBg);
   x=M;[p.ticker+(p.self?' ★':''),brl(p.preco),p.pl>0?fmt(p.pl,1)+'x':'—',p.pvp!=null?fmt(p.pvp,2)+'x':'—',p.ev_ebitda!=null?fmt(p.ev_ebitda,1)+'x':'—',p.roe!=null?fmt(p.roe,1)+'%':'—',p.dy!=null?fmt(p.dy,1)+'%':'—',p.dl_eb!=null?fmt(p.dl_eb,1)+'x':'—'].forEach((v,i)=>{
    txt(v,i?x+cols[i][1]:x,y,{bold:!!p.self||!!p.med,size:7.6,align:i?'right':'left'});x+=cols[i][1];
   });
   y+=14;
  }
  y+=6;
 }

 // 3. Qualidade do Lucro & Insiders CVM 44
 sec('3. Qualidade do Lucro & Fluxo de Insiders (CVM 44)');
 const qTxt='Earnings Yield: '+(d.ey!=null?fmt(d.ey,1)+'%':'—')+'   ·   FCF Yield: '+(d.fcf_yield!=null?fmt(d.fcf_yield,1)+'%':'—')+'   ·   Conversão FCF/Lucro: '+(d.convCaixa!=null?fmt(d.convCaixa,0)+'%':'—')+'   ·   Spread ROIC−WACC: '+(d.spreadRoic!=null?sin(d.spreadRoic,1):'—');
 y=wrap(qTxt,M,y,CW,{bold:true,size:8.2});
 if(d.qualMsg)y=wrap(d.qualMsg,M,y+2,CW,{size:8,color:C.mut});
 y+=6;
 if(d.ins){
  y=wrap('Insiders CVM 44 ('+d.ins.mes+'): Compras '+bi(d.ins.compras)+' · Vendas '+bi(d.ins.vendas)+' · Saldo líquido '+(d.ins.liquido>0?'+':'')+bi(d.ins.liquido)+(d.ins.cargos?.length?' ('+d.ins.cargos.join(', ')+')':'')+'.',M,y,CW,{size:8.2,color:d.ins.liquido>0?C.ok:d.ins.liquido<0?C.neg:C.tx});
 }else if(Array.isArray(d.insBr)&&d.insBr.length){
  d.insBr.slice(0,6).forEach(i=>{
   ensure(14);
   y=wrap('CVM 44 ('+i.mes+'): '+(i.cargo||'Administrador')+(i.op?' · '+i.op:'')+(i.val!=null?' · '+bi(i.val):''),M,y,CW,{size:7.8,color:C.tx});
  });
 }else{
  y=wrap('Insiders CVM 44: sem movimentação relevante registrada na base carregada.',M,y,CW,{size:8,color:C.mut});
 }
 y+=6;

 // 4. Tese, Catalisadores & Kill-Switch (Riscos)
 if(d.tese){
  sec('4. Tese de Investimento, Catalisadores & Riscos (Kill-Switch)');
  if(d.tese.texto){txt('Tese:',M,y,{bold:true,size:8.2});y=wrap(d.tese.texto,M+34,y,CW-34,{size:8.2});y+=4}
  if(d.tese.catalisadores){txt('Catalisadores:',M,y,{bold:true,size:8.2,color:C.ok});y=wrap(d.tese.catalisadores,M+66,y,CW-66,{size:8.2});y+=4}
  if(d.tese.criterios){txt('Critérios:',M,y,{bold:true,size:8.2});y=wrap(String(d.tese.criterios).replace(/\n+/g,' · '),M+46,y,CW-46,{size:8.2});y+=4}
  if(d.tese.riscos){txt('Riscos / Stop:',M,y,{bold:true,size:8.2,color:C.neg});y=wrap(d.tese.riscos+(d.tese.stop?' (Invalida abaixo de '+brl(Number(d.tese.stop))+')':''),M+66,y,CW-66,{size:8.2});y+=4}
 }

 // 5. Indicadores Fundamentalistas Completos
 if(Array.isArray(d.indicadores)&&d.indicadores.length){
  sec('5. Indicadores Fundamentalistas Completos');
  const colW=(CW-14)/2;
  for(let i=0;i<d.indicadores.length;i+=2){
   ensure(15);
   const l=d.indicadores[i],rt=d.indicadores[i+1];
   rect(M,y-1,colW,13,i%4===0?C.bg:C.white);
   txt(l[0],M+5,y+2,{size:7.3,color:C.mut,max:colW-78});
   txt(String(l[1]),M+colW-5,y+2,{bold:true,size:7.5,align:'right',max:110});
   if(rt){
    const rx=M+colW+14;
    rect(rx,y-1,colW,13,i%4===0?C.bg:C.white);
    txt(rt[0],rx+5,y+2,{size:7.3,color:C.mut,max:colW-78});
    txt(String(rt[1]),rx+colW-5,y+2,{bold:true,size:7.5,align:'right',max:110});
   }
   y+=14;
  }
  y+=6;
 }

 // 6. Resultados Trimestrais Recentes (CVM ITR/DFP)
 if(Array.isArray(d.tri)&&d.tri.length){
  sec('6. Resultados Trimestrais Recentes (CVM ITR/DFP)');
  const cols=[['Trimestre',68],['Receita',76],['EBIT',76],['Mg. EBIT',64],['Lucro',76],['Mg. Líq.',64],['Dív. Líq.',84]];
  let x=M;cols.forEach(([n,wd],i)=>{txt(n,i?x+wd:x,y,{bold:true,size:7.3,color:C.mut,align:i?'right':'left'});x+=wd});
  y+=12;lin(M,y,W-M,y);y+=4;
  for(const q of d.tri.slice(0,8)){
   ensure(16);
   x=M;[q.lbl||'—',q.rec||'—',q.ebit||'—',q.mgEbit||'—',q.luc||'—',q.mgLuc||'—',q.dl||'—'].forEach((v,i)=>{
    txt(v,i?x+cols[i][1]:x,y,{bold:i===0,size:7.4,align:i?'right':'left'});x+=cols[i][1];
   });
   y+=13;
  }
  y+=6;
 }

 // 7. Proventos Recentes (Dividendos / JCP)
 if(Array.isArray(d.proventos)&&d.proventos.length){
  sec('7. Proventos Recentes (Dividendos & JCP)');
  const cols=[['Tipo',110],['Data Com',130],['Pagamento',130],['Valor por ação',CW-370]];
  let x=M;cols.forEach(([n,wd],i)=>{txt(n,i===3?x+wd:x,y,{bold:true,size:7.3,color:C.mut,align:i===3?'right':'left'});x+=wd});
  y+=12;lin(M,y,W-M,y);y+=4;
  for(const p of d.proventos.slice(0,10)){
   ensure(14);
   x=M;[p.tipo||'DIV',p.com||'—',p.pag||'—',p.val||'—'].forEach((v,i)=>{
    txt(v,i===3?x+cols[i][1]:x,y,{bold:i===0||i===3,size:7.4,align:i===3?'right':'left'});x+=cols[i][1];
   });
   y+=13;
  }
  y+=6;
 }

 // 8. Eventos Corporativos & Fatos Relevantes
 if(Array.isArray(d.eventos)&&d.eventos.length){
  sec('8. Eventos Corporativos & Fatos Relevantes');
  for(const e of d.eventos.slice(0,8)){
   ensure(16);
   txt(e.dt||'—',M,y,{bold:true,size:7.4,color:C.mut});
   y=wrap((e.tp?e.tp+': ':'')+(e.ass||''),M+62,y,CW-62,{size:7.6});
   y+=2;
  }
  y+=6;
 }

 // 9. Panorama Técnico & Risco
 const tecList=Array.isArray(d.tecItems)&&d.tecItems.length?d.tecItems:null;
 if(tecList){
  sec('9. Panorama Técnico & Risco');
  const colW=(CW-14)/2;
  for(let i=0;i<tecList.length;i+=2){
   ensure(15);
   const l=tecList[i],rt=tecList[i+1];
   rect(M,y-1,colW,13,i%4===0?C.bg:C.white);
   txt(String(l[0]),M+5,y+2,{size:7.3,color:C.mut,max:colW-86});
   txt(String(l[1]),M+colW-5,y+2,{bold:true,size:7.5,align:'right',max:120});
   if(rt){
    const rx=M+colW+14;
    rect(rx,y-1,colW,13,i%4===0?C.bg:C.white);
    txt(String(rt[0]),rx+5,y+2,{size:7.3,color:C.mut,max:colW-86});
    txt(String(rt[1]),rx+colW-5,y+2,{bold:true,size:7.5,align:'right',max:120});
   }
   y+=14;
  }
  y+=6;
 }

 // 10. Sua Posição & Operações no Ativo
 if(d.pos||(Array.isArray(d.ops)&&d.ops.length)){
  sec('10. Sua Posição & Operações Registradas');
  if(d.pos){
   y=wrap('Posição atual: '+d.pos.qtd+' un. · Preço médio '+brl(d.pos.pm)+' · Resultado aberto '+sin(d.pos.retPct,1)+'.',M,y,CW,{bold:true,size:8.2});
   y+=3;
  }
  if(Array.isArray(d.ops)&&d.ops.length){
   const cols=[['Data',68],['Lado',52],['Qtd',58],['Entrada',72],['Saída',72],['Resultado',84],['Estratégia',102]];
   let x=M;cols.forEach(([n,wd],i)=>{txt(n,i?x+wd:x,y,{bold:true,size:7.2,color:C.mut,align:i>=2&&i<=5?'right':'left'});x+=wd});
   y+=12;lin(M,y,W-M,y);y+=4;
   for(const op of d.ops.slice(0,10)){
    ensure(15);
    x=M;[op.dt||'—',op.lado||'—',op.qtd||'—',op.ent||'—',op.sai||'—',op.res||'—',String(op.est||'—').slice(0,18)].forEach((v,i)=>{
     txt(v,i>=2&&i<=5?x+cols[i][1]:x,y,{size:7.2,align:i>=2&&i<=5?'right':'left'});x+=cols[i][1];
    });
    y+=13;
   }
  }
  y+=6;
 }

 // Nota de transparência / cobertura
 ensure(22);
 y=wrap('Relatório consolidado localmente com todos os blocos disponíveis da ficha do ativo (Valuation, Pares, Qualidade do Lucro, Insiders, Tese, Indicadores Fundamentalistas, Resultados Trimestrais, Proventos, Eventos, Técnico e Operações). Informativo — não constitui recomendação.',M,y,CW,{size:7.1,color:C.mut});

 rodape();
 {const CP=w.DiarioCertificadoPDF,f=CP?await CP.fotografar([tk]).catch(()=>null):null;CP?.anexar(doc,P,{sans,bold},f)} // v1699
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name:'Cobertura-'+tk+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:doc.getPageCount()};
}
async function cobertura(data,ticket=null){
 try{const pdf=await gerarCobertura(data);
  if(w.DiarioPDFiOS?.deliver)return await w.DiarioPDFiOS.deliver(pdf,'Relatório de Cobertura '+data.ticker+' — Diário de Trader',ticket);
  const url=URL.createObjectURL(pdf.blob),a=document.createElement('a');a.href=url;a.download=pdf.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),300000);return {pages:pdf.pages};
 }catch(e){ticket?.close?.();throw e}
}
w.DiarioHistoricoPDF={gerar,salvar,cobertura};
})(window);
