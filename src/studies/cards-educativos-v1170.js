/* v1170 — composição didática local; textos do material, sem inventar dados nem chamar IA. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DiarioCardsEducativos=api})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const FORMATOS=Object.freeze({quad:[1080,1080],retrato:[1080,1350],story:[1080,1920]});
const C={navy:'#102942',gold:'#F4CE69',paper:'#F5F7F9',ink:'#132638',muted:'#45596D',green:'#087847',greenBg:'#E5F5EB',red:'#B62435',redBg:'#FCE9EB',blue:'#175887',blueBg:'#E7F1F9',teal:'#08736D',tealBg:'#E5F4F2'};
const txt=x=>typeof x==='string'?x.replace(/\s+/g,' ').trim():'';
const norm=x=>txt(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const rows=x=>Array.isArray(x)?x:[];
function modelo(m){
 const titulo=txt(m?.titulo)||'Material de estudo',original=txt(m?.resumo);
 // Card é uma síntese: usa somente frases completas do material, nunca termina uma afirmação pela metade.
 const frases=original.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)||[];
 let resumo=original;
 if(original.length>300&&frases.length&&txt(frases[0]).length<=300){
  resumo=txt(frases[0]);if(frases[1]&&resumo.length+txt(frases[1]).length+1<=300)resumo+=' '+txt(frases[1]);
 }
 const slides=rows(m?.slides),matrix=slides.find(s=>txt(s?.matriz?.esq_titulo)&&txt(s?.matriz?.dir_titulo)&&rows(s?.matriz?.linhas).filter(l=>txt(l?.item)&&txt(l?.esq)&&txt(l?.dir)).length>=2)?.matriz;
 const nota=txt(rows(m?.observar)[0])||txt(m?.lacunas)||txt(slides.find(s=>txt(s?.destaque))?.destaque);
 const nivel=({ini:'INICIANTE',int:'INTERMEDIÁRIO',adv:'AVANÇADO'})[m?.nivel]||'ESTUDO';
 if(matrix){
  const linhas=matrix.linhas.filter(l=>txt(l?.item)&&txt(l?.esq)&&txt(l?.dir)).slice(0,3);
  const a=norm(matrix.esq_titulo),b=norm(matrix.dir_titulo);
  const alta=x=>/\b(alta|ascendente|bullish)\b/.test(x),baixa=x=>/\b(baixa|descendente|bearish)\b/.test(x);
  const direcional=(alta(a)&&baixa(b))||(baixa(a)&&alta(b));
  const palette=(x,i)=>direcional?(alta(x)?[C.green,C.greenBg,'up']:[C.red,C.redBg,'down']):i===0?[C.teal,C.tealBg,'compare']:[C.blue,C.blueBg,'compare'];
  return {titulo,resumo,nota,nivel,tipo:'comparativo',colunas:[{titulo:txt(matrix.esq_titulo),itens:linhas.map(l=>[txt(l.item),txt(l.esq)]),pal:palette(a,0)},{titulo:txt(matrix.dir_titulo),itens:linhas.map(l=>[txt(l.item),txt(l.dir)]),pal:palette(b,1)}]};
 }
 const conceitos=rows(m?.conceitos).filter(c=>Array.isArray(c)&&txt(c[0])&&txt(c[1])).slice(0,3).map(c=>[txt(c[0]),txt(c[1])]);
 const pilares=slides.flatMap(s=>rows(s?.pilares)).filter(p=>txt(p?.titulo)&&txt(p?.detalhe)).slice(0,3).map(p=>[txt(p.titulo),txt(p.detalhe)]);
 const itens=conceitos.length?conceitos:pilares.length?pilares:slides.filter(s=>txt(s?.texto)&&txt(s.texto)!==resumo).slice(0,2).map(s=>[txt(s.titulo)||'Conceito',txt(s.texto)]);
 return {titulo,resumo,nota,nivel,tipo:'conceito',itens};
}
function caixa(g,x,y,w,h,r,color){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.fillStyle=color;g.fill()}
function font(g,size,bold=false){g.font=(bold?'700 ':'400 ')+size+'px system-ui, -apple-system, sans-serif'}
function linhas(g,text,width,size,bold){
 font(g,size,bold);const out=[];let line='';
 for(const word of txt(text).split(' ').filter(Boolean)){
  if(g.measureText(word).width>width){
   if(line){out.push(line);line=''}
   let part='';for(const ch of word){if(part&&g.measureText(part+ch).width>width){out.push(part);part=''}part+=ch}line=part;continue;
  }
  if(line&&g.measureText(line+' '+word).width>width){out.push(line);line=word}else line+=(line?' ':'')+word;
 }
 if(line)out.push(line);return out;
}
function texto(g,text,x,y,w,size,color,bold=false,draw=true){const l=linhas(g,text,w,size,bold);if(draw){g.fillStyle=color;g.textBaseline='top';for(let i=0;i<l.length;i++)g.fillText(l[i],x,y+i*size*1.23)}return l.length*size*1.23}
function simbolo(g,x,y,kind,color){g.save();g.translate(x,y);g.strokeStyle=color;g.fillStyle=color;g.lineWidth=7;g.lineCap='round';g.lineJoin='round';
 if(kind==='up'||kind==='down'){const d=kind==='up'?1:-1;g.beginPath();g.moveTo(0,40+d*20);g.lineTo(24,40-d*3);g.lineTo(42,40+d*7);g.lineTo(72,40-d*24);g.stroke();g.beginPath();g.moveTo(53,40-d*24);g.lineTo(72,40-d*24);g.lineTo(72,40-d*5);g.stroke()}
 else{g.beginPath();g.moveTo(8,21);g.lineTo(66,21);g.moveTo(54,9);g.lineTo(66,21);g.lineTo(54,33);g.moveTo(66,52);g.lineTo(8,52);g.moveTo(20,40);g.lineTo(8,52);g.lineTo(20,64);g.stroke()}g.restore()}
function canvas(m,fmt='retrato',doc=globalThis.document){
 if(!FORMATOS[fmt])throw Error('Formato de card inválido.');
 const cv=doc.createElement('canvas');[cv.width,cv.height]=FORMATOS[fmt];const g=cv.getContext('2d'),W=cv.width,H=cv.height,model=modelo(m);
 if(!model.resumo&&!model.itens?.length&&!model.colunas?.length)throw Error('O material não tem conteúdo para o card.');
 const pad=36,gap=20,inner=W-2*pad,stack=fmt==='story',isComp=model.tipo==='comparativo';
 function medir(s,draw=false){
  const title=s*1.52,body=s,small=s*.88,label=s*.9;
  let y=pad;
  const headerH=28+texto(g,'ESTUDOS  /  '+model.nivel,pad+24,y+16,inner-48,small,C.gold,true,false)+10+texto(g,model.titulo,pad+24,0,inner-48,title,'#fff',true,false)+20+(model.resumo?texto(g,model.resumo,pad+24,0,inner-48,body,'#E7EEF5',false,false)+22:8);
  if(draw){caixa(g,pad,y,inner,headerH,24,C.navy);let yy=y+18;yy+=texto(g,'ESTUDOS  /  '+model.nivel,pad+24,yy,inner-48,small,C.gold,true)+10;yy+=texto(g,model.titulo,pad+24,yy,inner-48,title,'#fff',true)+14;if(model.resumo)texto(g,model.resumo,pad+24,yy,inner-48,body,'#E7EEF5')}
  y+=headerH+gap;
  if(isComp){
   const cw=stack?inner:(inner-gap)/2;
   const head=col=>Math.max(94,48+texto(g,col.titulo,0,0,cw-48-84,s*1.2,'#fff',true,false));
   const itemH=([k,v],col)=>16+texto(g,k,0,0,cw-48,label,col.pal[0],true,false)+7+texto(g,v,0,0,cw-48,body,C.ink,false,false)+16;
   const heads=model.colunas.map(head),commonHead=Math.max(...heads);
   const commonItems=model.colunas[0].itens.map((_,j)=>Math.max(...model.colunas.map(col=>itemH(col.itens[j],col))));
   const heights=model.colunas.map((col,i)=>(stack?heads[i]:commonHead)+col.itens.reduce((a,it,j)=>a+(stack?itemH(it,col):commonItems[j]),0)+12);
   for(let i=0;i<2;i++){const col=model.colunas[i],x=pad+(stack?0:i*(cw+gap)),yy=y+(stack&&i?heights[0]+gap:0),h=heights[i],hh=stack?heads[i]:commonHead;
    if(draw){caixa(g,x,yy,cw,h,22,col.pal[1]);caixa(g,x,yy,cw,hh,22,col.pal[0]);texto(g,col.titulo,x+24,yy+20,cw-48-84,s*1.2,'#fff',true);simbolo(g,x+cw-92,yy+12,col.pal[2],'#fff');let t=yy+hh;
     for(const [j,[k,v]] of col.itens.entries()){const base=t;t+=16;t+=texto(g,k,x+24,t,cw-48,label,col.pal[0],true)+7;t+=texto(g,v,x+24,t,cw-48,body,C.ink);t=base+(stack?itemH([k,v],col):commonItems[j]);if(j<col.itens.length-1){g.fillStyle=col.pal[0];g.globalAlpha=.18;g.fillRect(x+24,t,cw-48,2);g.globalAlpha=1}}
    }
   }y+=stack?heights[0]+gap+heights[1]:heights[0];
  }else{
   for(const [i,it] of model.itens.entries()){const [k,v]=it,h=30+texto(g,k,0,0,inner-100,s*1.13,C.teal,true,false)+8+texto(g,v,0,0,inner-100,body,C.ink,false,false)+18;
    if(draw){caixa(g,pad,y,inner,h,20,i%2?C.blueBg:C.tealBg);caixa(g,pad+17,y+18,44,44,12,C.navy);texto(g,String(i+1).padStart(2,'0'),pad+24,y+27,38,small,'#fff',true);let yy=y+18;yy+=texto(g,k,pad+78,yy,inner-100,s*1.13,C.teal,true)+8;texto(g,v,pad+78,yy,inner-100,body,C.ink)}
    y+=h+gap;
   }
   if(model.itens.length)y-=gap;
  }
  if(model.nota){y+=gap;const h=26+texto(g,'PONTO DE ATENÇÃO',0,0,inner-48,label,C.gold,true,false)+8+texto(g,model.nota,0,0,inner-48,body,'#fff',false,false)+20;if(draw){caixa(g,pad,y,inner,h,20,C.navy);let t=y+14;t+=texto(g,'PONTO DE ATENÇÃO',pad+24,t,inner-48,label,C.gold,true)+8;texto(g,model.nota,pad+24,t,inner-48,body,'#fff')}y+=h}
  return y+58;
 }
 let size=fmt==='quad'?34:fmt==='story'?50:42;while(size>=24&&medir(size)>H-pad)size--;
 if(size<24)throw Error('O conteúdo é longo demais para este formato. Experimente Retrato ou Stories.');
 g.fillStyle=C.paper;g.fillRect(0,0,W,H);medir(size,true);
 g.fillStyle=C.navy;g.fillRect(pad,H-pad-42,inner,2);texto(g,'DIÁRIO DE TRADER  /  CONTEÚDO EDUCATIVO',pad,H-pad-30,inner,20,C.navy,true);
 return cv;
}
return Object.freeze({FORMATOS,modelo,canvas});
});
