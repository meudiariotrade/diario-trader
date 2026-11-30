/* Exportações editoriais: mesma sequência de conteúdo, sem IA ou requisições. */
;(function(w,factory){
 const api=factory(w);
 if(typeof module==='object'&&module.exports)module.exports=api;else w.DiarioExportacoesEditoriais=api;
})(typeof window==='undefined'?globalThis:window,function(w){
 'use strict';
 const str=v=>String(v??'').trim();
 const list=v=>Array.isArray(v)?v:[];
 function partir(text,max=450){
  let s=str(text),out=[];
  while(s.length>max){let i=s.lastIndexOf(' ',max);if(i<max/2)i=max;out.push(s.slice(0,i).trim());s=s.slice(i).trim()}
  if(s)out.push(s);return out;
 }
 function paginas(m,graficos=[]){
  const out=[];
  function secao(kicker,titulo,blocos){
   const bs=blocos.flatMap(([rot,txt])=>partir(txt).map((p,i)=>[rot+(i?' (continuação)':''),p]));
   let grupo=[],len=0;
   for(const b of bs){
    const peso=b[0].length+b[1].length+70;
    if(grupo.length&&(len+peso>1000||grupo.length>=4)){out.push({kicker,titulo,blocos:grupo});grupo=[];len=0}
    grupo.push(b);len+=peso;
   }
   if(grupo.length)out.push({kicker,titulo,blocos:grupo});
  }
  secao('Mercado explicado',m.titulo,[['Resumo',m.resumo]]);
  if(m.publicacao)secao('Publicação editorial',m.titulo,[['',m.publicacao]]);
  for(const g of list(graficos).slice(0,4)){
   if(typeof g.png!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(g.png))continue;
   out.push({kicker:'Gráfico comentado',titulo:g.title||m.titulo,imagem:g.png,origem:str(g.origem),blocos:[]});
   secao('Leitura do gráfico',g.title||m.titulo,[['Contexto',g.origem],['Interpretação',g.reading]]);
  }
  list(m.slides).forEach((s,i)=>{
   const b=[['Conceito',s.texto]];
   for(const p of list(s.pilares))b.push([p.titulo,p.detalhe]);
   if(list(s.fluxo).length)b.push(['Sequência',s.fluxo.join(' → ')]);
   if(s.matriz)for(const l of list(s.matriz.linhas))b.push([l.item,[s.matriz.esq_titulo+': '+l.esq,s.matriz.dir_titulo+': '+l.dir].join('   |   ')]);
   b.push(['Destaque',s.destaque],['Aprofundamento',s.aprofundamento]);
   secao(s.kicker||'Aula '+(i+1),s.titulo||m.titulo,b);
  });
  for(const [name,key] of [['Fatos','fatos'],['Interpretações','interpretacoes'],['Hipóteses','hipoteses'],['O que observar','observar']])secao('Leitura',name,list(m[key]).map((s,i)=>[String(i+1),s]));
  secao('Glossário','Conceitos',list(m.conceitos));
  if(list(m.mapa?.ramos).length){
   out.push({kicker:'Mapa mental',titulo:m.mapa.centro||m.titulo,mapa:true,blocos:[]});
   for(const r of m.mapa.ramos)secao('Guia do mapa',r[0],[[r[0],[r[1],r[2]].filter(Boolean).join(' ')],...list(r[3])]);
  }
  for(const c of list(m.cenarios))secao('Cenário condicional',c.nome,[['Condição',c.condicao],['Possíveis efeitos',c.efeitos],['Invalidação',c.invalidacao]]);
  secao('Mercados','Possíveis impactos',list(m.impactos).map(x=>[x.mercado,x.efeito]));
  secao('Agenda','Antes, durante e depois',[['Antes',m.antes],['Durante',m.durante],['Depois',m.depois]]);
  secao('Cronologia','Linha do tempo',list(m.linha).map(x=>[x.quando,x.fato]));
  secao('Revisão','Flashcards',list(m.flash));
  list(m.quiz).forEach((q,i)=>secao('Exercício '+(i+1),q[0],[['Alternativas',list(q[1]).map((v,j)=>String.fromCharCode(65+j)+') '+v).join('\n')],['Resposta',q[1]?.[q[2]]],['Explicação',q[3]]]));
  secao('Limitações','O que o estudo não cobre',[['',m.lacunas]]);
  return out.length?out:[{kicker:'Estudo',titulo:m.titulo,blocos:[]}];
 }
 function linhas(g,text,max){
  const out=[];
  for(const paragraph of str(text).split(/\n/)){
   let line='';
   for(let word of paragraph.split(/\s+/)){
    while(g.measureText(word).width>max&&word.length>1){
     if(line){out.push(line);line=''}
     let n=word.length-1;while(n>1&&g.measureText(word.slice(0,n)).width>max)n--;
     out.push(word.slice(0,n));word=word.slice(n);
    }
    if(line&&g.measureText(line+' '+word).width>max){out.push(line);line=word}else line=(line+' '+word).trim();
   }
   if(line)out.push(line);
  }
  return out;
 }
 async function imagem(src){return new Promise((ok,no)=>{const im=new w.Image();im.onload=()=>ok(im);im.onerror=()=>no(Error('Não foi possível abrir o gráfico.'));im.src=src})}
 async function canvas(pg,m,k,doc=w.document){
  const cv=doc.createElement('canvas');cv.width=1600;cv.height=900;const g=cv.getContext('2d'),W=cv.width,H=cv.height;
  const text=(t,x,y,col,size,bold=false)=>{g.fillStyle=col;g.font=(bold?'700 ':'400 ')+size+'px Arial';g.fillText(t,x,y)};
  g.fillStyle='#10151f';g.fillRect(0,0,W,H);g.fillStyle='#d5ad61';g.fillRect(74,46,58,5);
  text(str(pg.kicker).toUpperCase(),74,91,'#d5ad61',23,true);
  let y=151;g.font='700 43px Arial';for(const l of linhas(g,pg.titulo,W-148)){text(l,74,y,'#f8fafc',43,true);y+=52}
  if(pg.imagem||pg.mapa){
   const im=pg.imagem?await imagem(pg.imagem):await k.pngMapa(m);
   const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;
   if(!iw||!ih)throw Error('Imagem sem dimensões.');
   const scale=Math.min((W-148)/iw,(H-y-108)/ih),dw=iw*scale,dh=ih*scale;
   g.drawImage(im,(W-dw)/2,y,dw,dh);
   if(pg.origem)text(pg.origem,74,H-73,'#d5ad61',22);
  }else{
   const top=y+20,limit=H-90;
   let fs=30,lh=41;
   const measure=()=>{let h=0;for(const [r,t] of pg.blocos){g.font='700 23px Arial';if(r)h+=linhas(g,r,W-148).length*29+8;g.font=fs+'px Arial';h+=linhas(g,t,W-148).length*lh+25}return h};
   while(top+measure()>limit&&fs>20){fs--;lh=Math.ceil(fs*1.32)}
   if(top+measure()>limit)throw Error('Conteúdo excede a página de exportação.');
   y=top;
   for(const [r,t] of pg.blocos){
    if(r){g.font='700 23px Arial';for(const l of linhas(g,r,W-148)){text(l,74,y,'#d5ad61',23,true);y+=29}y+=8}
    g.font=fs+'px Arial';for(const l of linhas(g,t,W-148)){text(l,74,y,'#e2e8f0',fs);y+=lh}y+=25;
   }
  }
  text('DIÁRIO DE TRADER  /  CONHECIMENTO, MÉTODO E DISCIPLINA',74,H-30,'#94a3b8',18);
  return cv;
 }
 function pptxPaginas(pres,m,pages){
  const tx='E2E8F0',am='D5AD61',mu='94A3B8';
  for(const pg of pages){
   if(pg.mapa)continue; // mapa nativo editável permanece no exportador original.
   const sl=pres.addSlide();sl.background={color:'10151F'};
   sl.addText(pg.kicker.toUpperCase(),{x:.5,y:.35,w:9,h:.3,fontSize:12,bold:true,color:am});
   sl.addText(pg.titulo,{x:.5,y:.77,w:9,h:.85,fontSize:25,bold:true,color:'FFFFFF',fit:'shrink',valign:'top'});
   if(pg.imagem){
    const dims=pres.imageSizingContain(pg.imagem,.5,1.65,9,3.15);
    sl.addImage({data:pg.imagem,...dims});
    sl.addText(pg.origem||'',{x:.5,y:4.85,w:9,h:.26,fontSize:11,color:am,fit:'shrink'});
   }else{
    const runs=pg.blocos.flatMap(([r,t])=>[...(r?[{text:r,options:{bold:true,color:am,fontSize:12,breakLine:true}}]:[]),{text:t,options:{color:tx,fontSize:16,breakLine:true,paraSpaceAfter:10}}]);
    sl.addText(runs,{x:.5,y:1.65,w:9,h:3.35,fontFace:'Arial',valign:'top',fit:'shrink'});
   }
   sl.addText('Diário de Trader · Mercado explicado',{x:.5,y:5.25,w:9,h:.2,fontSize:9,color:mu});
  }
 }
 // v1172: preserva a imagem original, sem recriar as âncoras ou cortar eixos.
 async function cardGrafico(m,g,doc=w.document,fmt='retrato',preferencia='auto',edicao={},config={}){
  if(!g?.png||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(g.png))throw Error('Gere um gráfico na aba Gráficos antes de exportar.');
  const formatos={quad:[1080,1080],retrato:[1080,1350],story:[1080,1920]};
  if(!Object.hasOwn(formatos,fmt))throw Error('Formato inválido.');
  const origem=str(g.origem);if(!origem)throw Error('Gráfico sem identificação de origem.');
  const im=await imagem(g.png),cv=doc.createElement('canvas');[cv.width,cv.height]=formatos[fmt];const c=cv.getContext('2d'),W=cv.width,H=cv.height;
  const cards=w.DiarioCardsEducativos,estilo=preferencia==='auto'?'tecnico':preferencia,P=(cards?.ESTILOS[estilo]?cards.paleta(estilo,config):null)||{paper:'#101820',header:'#19242F',headInk:'#F0F6FC',headSub:'#CBD6E2',accent:'#5BD6C1',ink:'#E1EAF2',panel:'#1C2935',key:'#78E2CC',footer:'#B6CAD9'};
  const pad=42,inner=W-pad*2,lim=H-pad-54,iw=im.naturalWidth,ih=im.naturalHeight;
  if(!iw||!ih)throw Error('Imagem sem dimensões.');
  const opt=cards?.opcoes(config)||{tamanho:'normal',assinatura:true},title=str(edicao.titulo).slice(0,180)||str(g.title||m.titulo),reading=typeof edicao.reading==='string'?str(edicao.reading).slice(0,1800)||str(g.reading):str(g.reading);
  function text(t,x,y,size,color,bold=false,draw=false){c.font=(bold?'700 ':'400 ')+size+'px system-ui, -apple-system, sans-serif';const L=linhas(c,t,inner-32);if(draw){c.fillStyle=color;c.textBaseline='top';for(let i=0;i<L.length;i++)c.fillText(L[i],x,y+i*size*1.24)}return L.length*size*1.24}
  function layout(size,draw=false){
   let y=pad;
   const label='GRÁFICO COMENTADO  /  ESTUDOS',titleSize=size*1.35,headH=16+text(label,0,0,22,P.accent,true)+8+text(title,0,0,titleSize,P.headInk,true)+8+text(origem,0,0,size*.84,P.headSub)+18;
   if(draw){c.fillStyle=P.header;c.fillRect(pad,y,inner,headH);let t=y+16;t+=text(label,pad+16,t,22,P.accent,true,true)+8;t+=text(title,pad+16,t,titleSize,P.headInk,true,true)+8;text(origem,pad+16,t,size*.84,P.headSub,false,true)}
   y+=headH+20;
   const readH=reading?16+text('LEITURA DO GRÁFICO',0,0,22,P.key,true)+8+text(reading,0,0,size,P.ink)+20:0;
   const scale=Math.min(inner/iw,(lim-y-readH-(reading?20:0))/ih);
   if(!(scale>0)||iw*scale<inner*.70)return false;
   const dw=iw*scale,dh=ih*scale;
   if(draw)c.drawImage(im,(W-dw)/2,y,dw,dh);
   y+=dh+20;
   if(reading&&draw){c.fillStyle=P.panel;c.fillRect(pad,y,inner,readH);let t=y+16;t+=text('LEITURA DO GRÁFICO',pad+16,t,22,P.key,true,true)+8;text(reading,pad+16,t,size,P.ink,false,true)}
   return true;
  }
  let size=(fmt==='quad'?30:fmt==='story'?40:34)+(opt.tamanho==='grande'?5:opt.tamanho==='compacto'?-4:0);while(size>=24&&!layout(size))size--;
  if(size<24)throw Error('Gráfico e leitura não cabem com legibilidade. Escolha Retrato, Stories ou PDF.');
  c.fillStyle=P.paper;c.fillRect(0,0,W,H);layout(size,true);
  c.fillStyle=P.footer;c.fillRect(pad,H-pad-40,inner,2);text(opt.assinatura?'DIÁRIO DE TRADER  /  CONTEÚDO EDUCATIVO':'CONTEÚDO EDUCATIVO',pad,H-pad-28,20,P.footer,true,true);
  return cv;
 }
 return Object.freeze({partir,paginas,canvas,pptxPaginas,cardGrafico});
});
