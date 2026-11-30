/* v1170 — composição didática local; textos do material, sem inventar dados nem chamar IA. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DiarioCardsEducativos=api})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const FORMATOS=Object.freeze({quad:[1080,1080],retrato:[1080,1350],story:[1080,1920]});
const C={navy:'#102942',gold:'#F4CE69',paper:'#F5F7F9',ink:'#132638',muted:'#45596D',green:'#087847',greenBg:'#E5F5EB',red:'#B62435',redBg:'#FCE9EB',blue:'#175887',blueBg:'#E7F1F9',teal:'#08736D',tealBg:'#E5F4F2'};
// Estilos são decisões de apresentação, não interpretações novas do conteúdo.
const ESTILOS=Object.freeze({
 didatico:{nome:'Didático ilustrado',desc:'Colorido, comparativos e leitura simples',paper:'#F5F7F9',header:'#102942',headInk:'#FFFFFF',headSub:'#E7EEF5',accent:'#F4CE69',ink:'#132638',panel:'#E5F4F2',alternate:'#E7F1F9',key:'#08736D',note:'#102942',noteInk:'#FFFFFF',noteAccent:'#F4CE69',footer:'#102942',radius:24,kicker:'ESTUDOS',mode:'cards'},
 institucional:{nome:'Institucional',desc:'Research em azul-marinho e dourado',paper:'#0B192C',header:'#14263C',headInk:'#F7F9FC',headSub:'#CFDCEB',accent:'#DFBC76',ink:'#E7EDF5',panel:'#172B43',alternate:'#1C334C',key:'#E4C385',note:'#172B43',noteInk:'#E7EDF5',noteAccent:'#E4C385',footer:'#DFBC76',radius:8,kicker:'RESEARCH EDUCACIONAL',mode:'cards',dark:true},
 tecnico:{nome:'Gráfico técnico',desc:'Grade escura e detalhes de análise técnica',paper:'#101820',header:'#19242F',headInk:'#F0F6FC',headSub:'#CBD6E2',accent:'#5BD6C1',ink:'#E1EAF2',panel:'#1C2935',alternate:'#243440',key:'#78E2CC',note:'#1C2935',noteInk:'#E1EAF2',noteAccent:'#78E2CC',footer:'#B6CAD9',radius:6,kicker:'ANÁLISE TÉCNICA',mode:'grid',dark:true},
 minimalista:{nome:'Minimalista',desc:'Fundo claro, tipografia e espaço',paper:'#FFFFFF',header:'#FFFFFF',headInk:'#172638',headSub:'#36475A',accent:'#465A6D',ink:'#243447',panel:'#F2F5F7',alternate:'#F8F9FA',key:'#354F65',note:'#EEF2F5',noteInk:'#243447',noteAccent:'#354F65',footer:'#465A6D',radius:4,kicker:'CONCEITO ESSENCIAL',mode:'minimal'},
 conceitual:{nome:'Ilustrado conceitual',desc:'Relações e fluxos do material',paper:'#FFF8EE',header:'#134F58',headInk:'#FFFFFF',headSub:'#E1F5F2',accent:'#FFE2A0',ink:'#233C40',panel:'#DFF1E8',alternate:'#F9E6CB',key:'#1D655B',note:'#134F58',noteInk:'#FFFFFF',noteAccent:'#FFE2A0',footer:'#134F58',radius:26,kicker:'ENTENDA O MECANISMO',mode:'flow'},
 editorial:{nome:'Editorial',desc:'Hierarquia de jornal econômico',paper:'#F6F1E8',header:'#FCFAF5',headInk:'#172B3B',headSub:'#3E505E',accent:'#8E632F',ink:'#263946',panel:'#F0E9DB',alternate:'#E6EDF0',key:'#77532C',note:'#203549',noteInk:'#FFFFFF',noteAccent:'#EACF9A',footer:'#203549',radius:2,kicker:'MERCADO EXPLICADO',mode:'news'}
});
const txt=x=>typeof x==='string'?x.replace(/\s+/g,' ').trim():'';
const norm=x=>txt(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const rows=x=>Array.isArray(x)?x:[];
function selecionarEstilo(m,preferencia='auto'){
 if(Object.hasOwn(ESTILOS,preferencia))return preferencia;
 if(['noticia','evento'].includes(m?.tipo))return 'editorial';
 const title=norm(m?.titulo);
 const slides=rows(m?.slides);
 if(slides.some(s=>txt(s?.matriz?.esq_titulo)&&txt(s?.matriz?.dir_titulo)&&rows(s?.matriz?.linhas).filter(l=>txt(l?.item)&&txt(l?.esq)&&txt(l?.dir)).length>=2))return 'didatico';
 if(/\b(fibonacci|elliott|obv|candles?|candlesticks?|suportes?|resistencias?|medias moveis|rompimentos?|pivos?|rsi|macd|tendencia|topos e fundos)\b/.test(title))return 'tecnico';
 if(slides.some(s=>rows(s?.fluxo).filter(x=>txt(x)).length>=2)||/\b(selic|inflacao|juros|politica monetaria|pib|cambio|credito|liquidez)\b/.test(title))return 'conceitual';
 if(m?.nivel==='adv')return 'institucional';
 if(rows(m?.conceitos).length===1&&slides.length<=2)return 'minimalista';
 return 'didatico';
}
function modelo(m,opts={}){
 const titulo=txt(m?.titulo)||'Material de estudo',original=txt(m?.resumo);
 // Card é uma síntese: usa somente frases completas do material, nunca termina uma afirmação pela metade.
 const frases=original.match(/.+?(?:[.!?]+(?=\s|$)|$)/g)||[];
 let resumo=original;
 if(!opts.resumoCompleto&&original.length>300&&frases.length&&txt(frases[0]).length<=300){
  resumo=txt(frases[0]);if(frases[1]&&resumo.length+txt(frases[1]).length+1<=300)resumo+=' '+txt(frases[1]);
 }
 const slides=rows(m?.slides),matrix=slides.find(s=>txt(s?.matriz?.esq_titulo)&&txt(s?.matriz?.dir_titulo)&&rows(s?.matriz?.linhas).filter(l=>txt(l?.item)&&txt(l?.esq)&&txt(l?.dir)).length>=2)?.matriz;
 const nota=txt(rows(m?.observar)[0])||txt(m?.lacunas)||txt(slides.find(s=>txt(s?.destaque))?.destaque);
 const nivel=({ini:'INICIANTE',int:'INTERMEDIÁRIO',adv:'AVANÇADO'})[m?.nivel]||'ESTUDO';
 if(matrix){
  const linhas=matrix.linhas.filter(l=>txt(l?.item)&&txt(l?.esq)&&txt(l?.dir)).slice(0,opts.resumoCompleto?5:3);
  const a=norm(matrix.esq_titulo),b=norm(matrix.dir_titulo);
  const alta=x=>/\b(alta|ascendente|bullish)\b/.test(x),baixa=x=>/\b(baixa|descendente|bearish)\b/.test(x);
  const direcional=(alta(a)&&baixa(b))||(baixa(a)&&alta(b));
  const palette=(x,i)=>direcional?(alta(x)?[C.green,C.greenBg,'up']:[C.red,C.redBg,'down']):i===0?[C.teal,C.tealBg,'compare']:[C.blue,C.blueBg,'compare'];
  return {titulo,resumo,nota,nivel,tipo:'comparativo',colunas:[{titulo:txt(matrix.esq_titulo),itens:linhas.map(l=>[txt(l.item),txt(l.esq)]),pal:palette(a,0)},{titulo:txt(matrix.dir_titulo),itens:linhas.map(l=>[txt(l.item),txt(l.dir)]),pal:palette(b,1)}]};
 }
 const conceitos=rows(m?.conceitos).filter(c=>Array.isArray(c)&&txt(c[0])&&txt(c[1])).slice(0,opts.resumoCompleto?5:3).map(c=>[txt(c[0]),txt(c[1])]);
 const pilares=slides.flatMap(s=>rows(s?.pilares)).filter(p=>txt(p?.titulo)&&txt(p?.detalhe)).slice(0,3).map(p=>[txt(p.titulo),txt(p.detalhe)]);
 const itens=conceitos.length?conceitos:pilares.length?pilares:slides.filter(s=>txt(s?.texto)&&txt(s.texto)!==resumo).slice(0,2).map(s=>[txt(s.titulo)||'Conceito',txt(s.texto)]);
 return {titulo,resumo,nota,nivel,tipo:'conceito',itens};
}
// Rascunhos de exportação: não alteram a aula nem suas marcações matemáticas.
const PALETAS=Object.freeze({original:'Original do estilo',dourado:'Dourado',azul:'Azul',verde:'Verde-petróleo'});
const TAMANHOS=Object.freeze({normal:'Automático',grande:'Maior',compacto:'Compacto'});
function opcoes(o={}){return {cor:Object.hasOwn(PALETAS,o.cor)?o.cor:'original',tamanho:Object.hasOwn(TAMANHOS,o.tamanho)?o.tamanho:'normal',assinatura:o.assinatura!==false}}
function paleta(estilo,o={}){
 const P={...ESTILOS[estilo]},opt=opcoes(o);if(opt.cor==='original')return P;
 const pair={dourado:['#80551A','#F4CE69'],azul:['#15558A','#9BCFFF'],verde:['#09685F','#9BE8D5']}[opt.cor];
 const light=hex=>{const h=hex.slice(1);return .2126*parseInt(h.slice(0,2),16)+.7152*parseInt(h.slice(2,4),16)+.0722*parseInt(h.slice(4,6),16)>150};
 P.accent=pair[light(P.header)?0:1];P.key=pair[light(P.panel)?0:1];P.noteAccent=pair[light(P.note)?0:1];P.footer=pair[light(P.paper)?0:1];return P;
}
function modeloEstilo(m,preferencia='auto',config={}){
 const base=modelo(m,config),P=ESTILOS[selecionarEstilo(m,preferencia)];
 const fluxo=base.tipo!=='comparativo'&&P.mode==='flow'?rows(rows(m?.slides).find(s=>rows(s?.fluxo).filter(x=>txt(x)).length>=2)?.fluxo).filter(x=>txt(x)).slice(0,config.resumoCompleto?5:4):[];
 if(fluxo.length)base.itens=fluxo.map((x,i)=>['ETAPA '+(i+1),txt(x)]);
 return {...base,fluxo:fluxo.length>0};
}
function aplicarEdicao(base,ed){
 if(!ed)return base;
 const field=(v,original,max,required=false)=>typeof v==='string'&&txt(v)!==txt(original)?(txt(v).slice(0,Math.max(max,txt(original).length))||(required?original:'')):original;
 const a={...base,titulo:field(ed.titulo,base.titulo,180,true),resumo:field(ed.resumo,base.resumo,900),nota:field(ed.nota,base.nota,400)};
 if(base.tipo==='comparativo'){
  a.colunas=base.colunas.map((col,i)=>{const e=ed.colunas?.[i],titulo=field(e?.titulo,col.titulo,80,true);
   const original=norm(col.titulo)===norm(titulo);
   return {...col,titulo,pal:original?col.pal:i?[C.blue,C.blueBg,'compare']:[C.teal,C.tealBg,'compare'],itens:col.itens.map(([k,v],j)=>[field(e?.itens?.[j]?.[0],k,80,true),field(e?.itens?.[j]?.[1],v,300,true)])}});
 }else a.itens=base.itens.map(([k,v],i)=>[field(ed.itens?.[i]?.[0],k,80,true),field(ed.itens?.[i]?.[1],v,350,true)]);
 return a;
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
function canvas(m,fmt='retrato',doc=globalThis.document,preferencia='auto',edicao=null,config={}){
 if(!Object.hasOwn(FORMATOS,fmt))throw Error('Formato de card inválido.');
 const cv=doc.createElement('canvas');[cv.width,cv.height]=FORMATOS[fmt];const g=cv.getContext('2d'),W=cv.width,H=cv.height,model=aplicarEdicao(modeloEstilo(m,preferencia,config),edicao);
 if(!model.resumo&&!model.itens?.length&&!model.colunas?.length)throw Error('O material não tem conteúdo para o card.');
 const estilo=selecionarEstilo(m,preferencia),P=paleta(estilo,config),opt=opcoes(config),pad=36,gap=20,inner=W-2*pad,stack=fmt==='story',isComp=model.tipo==='comparativo';
 const fluxo=model.fluxo;
 const palCol=(col,i)=>P.dark?[col.pal[2]==='up'?'#176644':col.pal[2]==='down'?'#A32A3A':i?'#244C70':'#225B5B',P.panel,col.pal[2],col.pal[2]==='up'?'#8FE3B8':col.pal[2]==='down'?'#FFB1B9':P.key]:[col.pal[0],P.mode==='minimal'||P.mode==='news'?P.panel:col.pal[1],col.pal[2],col.pal[0]];
 const kicker=(estilo==='tecnico'&&!/\b(fibonacci|elliott|obv|candles?|candlesticks?|suportes?|resistencias?|medias moveis|rompimentos?|pivos?|rsi|macd|tendencia|topos e fundos)\b/.test(norm(model.titulo))?'ESTUDOS':P.kicker)+'  /  '+model.nivel+(/^\d{1,2}\/\d{1,2}$/.test(config.sequencia||'')?'  /  '+config.sequencia:'');
 function line(x,y,w,color){g.fillStyle=color;g.fillRect(x,y,w,2)}

 function medir(s,draw=false){
  const title=s*(P.mode==='news'?1.65:1.52),body=s,small=s*.88,label=s*.9;
  let y=pad;
  const headerH=28+texto(g,kicker,pad+24,y+16,inner-48,small,P.accent,true,false)+10+texto(g,model.titulo,pad+24,0,inner-48,title,'#fff',true,false)+20+(model.resumo?texto(g,model.resumo,pad+24,0,inner-48,body,'#E7EEF5',false,false)+22:8);
  if(draw){caixa(g,pad,y,inner,headerH,P.radius,P.header);let yy=y+18;yy+=texto(g,kicker,pad+24,yy,inner-48,small,P.accent,true)+10;yy+=texto(g,model.titulo,pad+24,yy,inner-48,title,P.headInk,true)+14;if(model.resumo)texto(g,model.resumo,pad+24,yy,inner-48,body,P.headSub);if(P.mode==='news'||P.mode==='minimal')line(pad,y+headerH,inner,P.accent)}
  y+=headerH+gap;
  if(isComp){
   const cw=stack?inner:(inner-gap)/2;
   const head=col=>Math.max(94,48+texto(g,col.titulo,0,0,cw-48-84,s*1.2,'#fff',true,false));
   const itemH=([k,v],col)=>16+texto(g,k,0,0,cw-48,label,P.key,true,false)+7+texto(g,v,0,0,cw-48,body,P.ink,false,false)+16;
   const heads=model.colunas.map(head),commonHead=Math.max(...heads);
   const commonItems=model.colunas[0].itens.map((_,j)=>Math.max(...model.colunas.map(col=>itemH(col.itens[j],col))));
   const heights=model.colunas.map((col,i)=>(stack?heads[i]:commonHead)+col.itens.reduce((a,it,j)=>a+(stack?itemH(it,col):commonItems[j]),0)+12);
   for(let i=0;i<2;i++){const col=model.colunas[i],x=pad+(stack?0:i*(cw+gap)),yy=y+(stack&&i?heights[0]+gap:0),h=heights[i],hh=stack?heads[i]:commonHead,pal=palCol(col,i);
    if(draw){caixa(g,x,yy,cw,h,P.radius,pal[1]);caixa(g,x,yy,cw,hh,P.radius,pal[0]);texto(g,col.titulo,x+24,yy+20,cw-48-84,s*1.2,'#fff',true);if(P.mode!=='minimal')simbolo(g,x+cw-92,yy+12,pal[2],'#fff');let t=yy+hh;
     for(const [j,[k,v]] of col.itens.entries()){const base=t;t+=16;t+=texto(g,k,x+24,t,cw-48,label,pal[3],true)+7;t+=texto(g,v,x+24,t,cw-48,body,P.ink);t=base+(stack?itemH([k,v],col):commonItems[j]);if(j<col.itens.length-1){g.fillStyle=pal[3];g.globalAlpha=.22;g.fillRect(x+24,t,cw-48,2);g.globalAlpha=1}}
    }
   }y+=stack?heights[0]+gap+heights[1]:heights[0];
  }else{
   for(const [i,it] of model.itens.entries()){const [k,v]=it,h=30+texto(g,k,0,0,inner-100,s*1.13,C.teal,true,false)+8+texto(g,v,0,0,inner-100,body,C.ink,false,false)+18;
    if(draw){caixa(g,pad,y,inner,h,P.radius,i%2?P.alternate:P.panel);
     if(P.mode==='minimal'||P.mode==='news'){g.fillStyle=P.accent;g.fillRect(pad,y+10,4,h-20);texto(g,String(i+1).padStart(2,'0'),pad+17,y+21,48,small,P.key,true)}
     else{caixa(g,pad+17,y+18,44,44,Math.min(P.radius,22),P.dark?P.paper:P.header);texto(g,String(i+1).padStart(2,'0'),pad+21,y+27,40,Math.min(small,26),P.dark?P.accent:P.headInk,true)}
     let yy=y+18;yy+=texto(g,k,pad+78,yy,inner-100,s*1.13,P.key,true)+8;texto(g,v,pad+78,yy,inner-100,body,P.ink);
     if(fluxo&&i<model.itens.length-1){g.strokeStyle=P.key;g.lineWidth=3;g.beginPath();g.moveTo(W/2,y+h+2);g.lineTo(W/2,y+h+15);g.lineTo(W/2-6,y+h+9);g.moveTo(W/2,y+h+15);g.lineTo(W/2+6,y+h+9);g.stroke()}
    }
    y+=h+gap;
   }
   if(model.itens.length)y-=gap;
  }
  if(model.nota){y+=gap;const h=26+texto(g,'PONTO DE ATENÇÃO',0,0,inner-48,label,C.gold,true,false)+8+texto(g,model.nota,0,0,inner-48,body,'#fff',false,false)+20;if(draw){caixa(g,pad,y,inner,h,P.radius,P.note);let t=y+14;t+=texto(g,'PONTO DE ATENÇÃO',pad+24,t,inner-48,label,P.noteAccent,true)+8;texto(g,model.nota,pad+24,t,inner-48,body,P.noteInk)}y+=h}
  return y+58;
 }
 let size=(fmt==='quad'?34:fmt==='story'?50:42)+(opt.tamanho==='grande'?6:opt.tamanho==='compacto'?-5:0);while(size>=24&&medir(size)>H-pad)size--;
 if(size<24)throw Error('O conteúdo é longo demais para este formato. Experimente Retrato ou Stories.');
 g.fillStyle=P.paper;g.fillRect(0,0,W,H);
 if(P.mode==='grid'){g.strokeStyle='#263542';g.lineWidth=1;g.beginPath();for(let x=0;x<W;x+=48){g.moveTo(x,0);g.lineTo(x,H)}for(let y=0;y<H;y+=48){g.moveTo(0,y);g.lineTo(W,y)}g.stroke()}
 medir(size,true);
 line(pad,H-pad-42,inner,P.footer);texto(g,opt.assinatura?'DIÁRIO DE TRADER  /  CONTEÚDO EDUCATIVO':'CONTEÚDO EDUCATIVO',pad,H-pad-30,inner,20,P.footer,true);
 return cv;
}
return Object.freeze({FORMATOS,ESTILOS,PALETAS,TAMANHOS,opcoes,paleta,selecionarEstilo,modelo,modeloEstilo,aplicarEdicao,canvas});
});
