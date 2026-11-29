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
 async function cardGrafico(m,g,doc=w.document){
  if(!g?.png)throw Error('Gere um gráfico na aba Gráficos antes de exportar.');
  const im=await imagem(g.png),cv=doc.createElement('canvas');cv.width=1080;cv.height=1350;const c=cv.getContext('2d');
  c.fillStyle='#10151f';c.fillRect(0,0,1080,1350);
  const text=(t,x,y,fs,color,bold=false)=>{c.font=(bold?'700 ':'400 ')+fs+'px Arial';c.fillStyle=color;c.fillText(t,x,y)};
  text('DIÁRIO DE TRADER / MERCADO EXPLICADO',54,72,24,'#d5ad61',true);
  c.font='700 44px Arial';let y=140;
  for(const l of linhas(c,g.title||m.titulo,972)){text(l,54,y,44,'#f8fafc',true);y+=52}
  c.font='400 23px Arial';for(const l of linhas(c,g.origem||'',972)){text(l,54,y,23,'#d5ad61');y+=29}
  const iw=im.naturalWidth,ih=im.naturalHeight,scale=Math.min(972/iw,650/ih);
  c.drawImage(im,(1080-iw*scale)/2,y+20,iw*scale,ih*scale);y+=ih*scale+70;
  let fs=28,lh=38;const reading=str(g.reading);
  c.font=fs+'px Arial';while(y+linhas(c,reading,972).length*lh>1260&&fs>18){fs--;lh=Math.ceil(fs*1.32);c.font=fs+'px Arial'}
  if(y+linhas(c,reading,972).length*lh>1260)throw Error('Leitura longa: use PDF completo para não cortar conteúdo.');
  text('LEITURA DO GRÁFICO',54,y-10,23,'#d5ad61',true);y+=30;
  c.font=fs+'px Arial';for(const l of linhas(c,reading,972)){text(l,54,y,fs,'#e2e8f0');y+=lh}
  text('Conhecimento, método e disciplina',54,1310,20,'#94a3b8');
  return cv;
 }
 return Object.freeze({partir,paginas,canvas,pptxPaginas,cardGrafico});
});
