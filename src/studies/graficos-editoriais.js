/* Estúdio: exemplos originais e históricos somente leitura. Cálculos reais pelo motor técnico. */
;(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.DiarioGraficosEditorais=api;
})(typeof window==='undefined'?globalThis:window,function(w){
 'use strict';
 const temas=Object.freeze([['dow','Tendências e pivôs'],['medias','Médias móveis'],['retracao','Retração de Fibonacci'],['projecao','Projeção de Fibonacci'],['obv','OBV e divergências'],['elliott','Ondas de Elliott'],['polaridade','Polaridade'],['falso','Falso rompimento']]);
 const engine=()=>w.DiarioTecnicoEngine||(typeof require==='function'?require('../analysis/tecnico-engine.js'):null);
 const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const title=k=>temas.find(t=>t[0]===k)?.[1]||temas[0][1];
 function assunto(tema){
  const s=String(tema||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/projec|extens/.test(s)&&/fibo/.test(s))return 'projecao';
  if(/fibo|retracao/.test(s))return 'retracao';
  if(/medias?\s+mov|\b(?:ema|sma)\b|elastico/.test(s))return 'medias';
  if(/obv|volume|divergencia/.test(s))return 'obv';
  if(/elliott/.test(s))return 'elliott';
  if(/polaridade|suporte|resistencia/.test(s))return 'polaridade';
  if(/falso rompimento|armadilha/.test(s))return 'falso';
  return 'dow';
 }
 function exemplo(k,dir='alta'){
  if(!temas.some(t=>t[0]===k)||!['alta','baixa'].includes(dir))throw Error('Conceito ou direção inválida.');
  const E=engine();if(!E)throw Error('Motor técnico indisponível.');
  const sign=dir==='baixa'?-1:1;
  let p=[100,105,110,107,104,112,120,115,111,118,124,121,117,125,130];
  let anchors=[],levels=[],note='',series=[],markers=[];
  if(k==='retracao'||k==='projecao'){
   p=[102,100,108,120,132,140,133,125,120,126,133,143,149];
   anchors=[{i:1,label:'A'},{i:5,label:'B'},{i:8,label:'C'}];
   note=k==='retracao'?'A retração mede a devolução do impulso A–B a partir de B. O fundo C não é previsto pela grade.':'A projeção mede a amplitude A–B a partir de C. Os níveis são referências condicionais, não previsões.';
  }else if(k==='elliott'){
   p=[100,110,104,125,116,132,122,128,114];
   markers=[{i:1,label:'1'},{i:2,label:'2'},{i:3,label:'3'},{i:4,label:'4'},{i:5,label:'5'},{i:6,label:'A'},{i:7,label:'B'},{i:8,label:'C'}];
   note='Contagem esquemática de um impulso de cinco ondas e uma correção ABC. Em gráficos reais, a contagem é uma hipótese sujeita a invalidação.';
  }else if(k==='polaridade'){
   p=[100,110,103,110,105,117,122,110,116,125];
   levels=[{value:110,label:'Resistência / possível suporte'}];markers=[{i:7,label:'Reteste'}];
   note='Depois de romper a resistência, o preço pode retornar à região e encontrar suporte. Isso não é uma garantia.';
  }else if(k==='falso'){
   p=[100,110,103,110,105,115,108,102,98];
   levels=[{value:110,label:'Resistência'}];markers=[{i:5,label:'Rompimento'},{i:6,label:'Retorno'}];
   note='O preço supera a resistência, mas retorna à faixa anterior. A falta de continuidade torna o rompimento suspeito.';
  }else if(k==='obv'){
   p=[100,106,110,106,103,109,112,108,105,110,115];
   note='O OBV soma volume nos fechamentos de alta e subtrai nos de baixa. Preço pode fazer nova máxima enquanto OBV não confirma.';
  }else if(k==='medias'){
   p=Array.from({length:240},(_,i)=>100+i*.09+Math.sin(i/6)*2.5);
   note='As médias suavizam os fechamentos e respondem com atraso. A inclinação e o alinhamento ajudam a contextualizar, mas não garantem tendência.';
  }else{
   markers=[{i:2,label:'Topo'},{i:4,label:'Fundo'},{i:6,label:'Topo'},{i:8,label:'Fundo'},{i:10,label:'Topo'},{i:12,label:'Fundo'}];
   note='Topos e fundos sucessivamente mais altos definem a estrutura de alta; na baixa, são sucessivamente mais baixos. Uma correção isolada não comprova reversão.';
  }
  if(sign<0){p=p.map(v=>250-v);markers=markers.map(a=>({...a,label:a.label==='Topo'?'Fundo':a.label==='Fundo'?'Topo':a.label}));levels=levels.map(l=>({...l,value:250-l.value,label:k==='polaridade'?'Suporte / possível resistência':'Suporte'}));if(k==='obv')note='O OBV soma volume nos fechamentos de alta e subtrai nos de baixa. O preço pode fazer nova mínima enquanto o OBV não confirma.';if(k==='polaridade')note='Depois de perder o suporte, o preço pode retornar à região e encontrar resistência. Isso não é uma garantia.';if(k==='falso')note='O preço perde o suporte, mas retorna à faixa anterior. A falta de continuidade torna o rompimento suspeito.';}
  if(anchors.length){
   const [A,B,C]=anchors.map(a=>p[a.i]);
   levels=(k==='retracao'?[0,.236,.382,.5,.618,.786,1]:[.618,1,1.272,1.618]).map(r=>({ratio:r,value:k==='retracao'?B-(B-A)*r:C+(B-A)*r,label:(r*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%'}));
   markers=anchors;
  }
  if(k==='medias'){
   const bars=p.map(c=>({c}));
   series=[9,21,50,200].map(n=>({label:'MMS '+n,values:bars.map((_,i)=>E.sma(bars,n,i))}));
  }
  let obv=null;
  if(k==='obv'){
   const volume=[100,100,100,240,240,100,100,250,250,100,100];
   obv=E.obv(p.map((c,i)=>({c,v:volume[i]})));
  }
  return {k,dir,prices:p,markers,levels,series,obv,note};
 }
 function desenhar(k,dir='alta',doc=w.document){
  const m=exemplo(k,dir),canvas=doc.createElement('canvas');canvas.width=1400;canvas.height=m.obv?1130:950;const c=canvas.getContext('2d');
  const W=canvas.width,H=canvas.height,L=94,R=240,T=135,B=m.obv?610:H-210;
  c.fillStyle='#10151f';c.fillRect(0,0,W,H);
  const text=(t,x,y,col='#e2e8f0',size=23,align='left')=>{c.fillStyle=col;c.font=size+'px Arial';c.textAlign=align;c.fillText(t,x,y)};
  const line=(pts,color,width=2,dash=[])=>{c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke();c.setLineDash([])};
  const start=Math.max(0,m.prices.length-65),p=m.prices.slice(start);
  const vals=p.concat(m.levels.map(l=>l.value),...m.series.map(s=>s.values.slice(start).filter(Number.isFinite)));
  const min=Math.min(...vals),max=Math.max(...vals),pad=Math.max(1,(max-min)*.08);
  const x=i=>L+(W-L-R)*i/(p.length-1),y=v=>B-(v-min+pad)/(max-min+2*pad)*(B-T);
  const f=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:2,minimumFractionDigits:2});
  text('DIÁRIO DE TRADER  /  MERCADO EXPLICADO',L,44,'#d5ad61',24);
  text(title(k),L,96,'#f8fafc',40);text('EXEMPLO DIDÁTICO SIMULADO',W-35,44,'#a6b2c5',20,'right');
  for(let i=0;i<=4;i++){const v=min-pad+(max-min+2*pad)*i/4;line([[L,y(v)],[W-R,y(v)]],'#2c3644');text(f(v),W-R+12,y(v)+7,'#9caabd',19)}
  const colors=['#d5ad61','#77a6f7','#bd9cea','#b3bcca'];
  m.series.forEach((s,i)=>{const a=s.values.slice(start).map((v,j)=>Number.isFinite(v)?[x(j),y(v)]:null).filter(Boolean);line(a,colors[i],3);text(s.label,L+i*165,B+42,colors[i],21)});
  // Distribui rótulos sem sobrepor níveis próximos; a linha permanece no preço exato.
  const labels=m.levels.map(l=>({l,yy:y(l.value),labelY:y(l.value)})).sort((a,b)=>a.yy-b.yy);
  for(let i=0;i<labels.length;i++)labels[i].labelY=Math.max(labels[i].yy,i?labels[i-1].labelY+25:T+8);
  if(labels.length&&labels.at(-1).labelY>B-8){labels.at(-1).labelY=B-8;for(let i=labels.length-2;i>=0;i--)labels[i].labelY=Math.min(labels[i].labelY,labels[i+1].labelY-25)}
  labels.forEach(({l,yy,labelY})=>{line([[L,yy],[W-R,yy]],'#d5ad61',2,[8,6]);line([[W-R,yy],[W-R+10,labelY]],'#d5ad61',1);const name=l.label+' '+f(l.value);let size=19;c.font=size+'px Arial';while(size>12&&c.measureText(name).width>R-24){size--;c.font=size+'px Arial'}text(name,W-R+12,labelY+5,'#d5ad61',size)});
  line(p.map((v,i)=>[x(i),y(v)]),dir==='baixa'?'#f28b96':'#37c9a0',4);
  m.markers.forEach(a=>{const i=a.i-start;if(i<0)return;const xx=x(i),yy=y(p[i]);c.beginPath();c.arc(xx,yy,6,0,Math.PI*2);c.fillStyle='#d5ad61';c.fill();text(a.label,xx,yy-16,'#f1cb82',22,'center')});
  if(m.obv){const a=m.obv,lo=Math.min(...a),hi=Math.max(...a),oy=v=>H-220-(v-lo)/Math.max(1,hi-lo)*200;line([[L,H-220],[W-R,H-220]],'#2c3644');line(a.map((v,i)=>[x(i),oy(v)]),'#d5ad61',4);text('OBV · volume simulado',L,690,'#d5ad61',24)}
  const words=m.note.split(' ');let row='',yy=H-100;c.font='25px Arial';for(const word of words){const next=(row+' '+word).trim();if(row&&c.measureText(next).width>W-L-70){text(row,L,yy,'#e2e8f0',25);yy+=30;row=word}else row=next}if(row)text(row,L,yy,'#e2e8f0',25);
  text('Valores fictícios, sem ativo ou data de mercado. Não representam previsão.',L,H-24,'#a6b2c5',20);
  return {title:title(k),png:canvas.toDataURL('image/png'),reading:m.note};
 }
 let pending=null;
 async function carregarMotor(){
  if(w.DiarioTecnicoEngine)return;
  if(!pending)pending=(w.DiarioChunks?.load?w.DiarioChunks.load('tecnico-engine.js'):new Promise((resolve,reject)=>{const el=w.document.createElement('script');el.src='tecnico-engine.js';el.onload=resolve;el.onerror=reject;w.document.head.appendChild(el)})).finally(()=>{pending=null});
  await pending;if(!w.DiarioTecnicoEngine)throw Error('Motor técnico indisponível.');
 }
 async function real(ticker,market,tf,signal){
  await carregarMotor();
  if(!w.DiarioTecnico?.historicoEstudio||!w.DiarioLivermoreGraficos?.renderAll)throw Error('Histórico ou renderizador técnico indisponível.');
  const r=await w.DiarioTecnico.historicoEstudio(ticker,market,tf,signal);
  // Conservador: omite o último candle que pode estar em formação.
  const candles=engine().closedOnly(r.candles,{dropLastForming:true});
  if(candles.length<20)throw Error('Histórico fechado insuficiente.');
  const bundle=w.DiarioLivermoreGraficos.renderAll({ticker:r.ticker,tf:r.tf,candles,theme:'dark',style:'candles'});
  if(!bundle.charts?.some(c=>c.png))throw Error('Nenhum gráfico válido foi gerado.');
  return {ticker:r.ticker,tf:r.tf,data:new Date(candles.at(-1).t).toISOString(),charts:bundle.charts.filter(c=>c.png).map(c=>({kind:c.kind,title:c.title,png:c.png,reading:c.reading}))};
 }
 const anexos=new WeakMap();let ativo=null;
 const graficosDe=m=>anexos.get(m)||[];
 function resultados(material){
  const charts=graficosDe(material);
  if(!charts.length)return '';
  return '<p class="ca-nota">Gráficos desta sessão. Escolha o gráfico e o formato do card. O texto acompanha a imagem, sem alterar as marcações.</p>'+charts.map((g,i)=>'<article style="margin-top:12px"><b>'+esc(g.title)+'</b><p class="ca-nota">'+esc(g.origem)+'</p><img alt="'+esc(g.title)+'" src="'+g.png+'" style="width:100%;height:auto;display:block;margin:8px 0"><p>'+esc(g.reading)+'</p><details class="ca-card"><summary>Personalizar título e leitura do card</summary><p class="ca-nota">A imagem, origem, período e níveis calculados permanecem intactos.</p><label>Título <input class="cp-in" maxlength="180" data-eg-ed-title value="'+esc(g.title)+'"></label><label>Leitura <textarea class="cp-in" rows="4" maxlength="1800" data-eg-ed-reading>'+esc(g.reading)+'</textarea></label></details><div class="ca-chips"><button type="button" data-eg-preview="1">Ver gráfico</button>'+[['retrato','Card 4:5'],['quad','Card 1:1'],['story','Card 9:16']].map(([fmt,n])=>'<button type="button" data-cp-png="grafico-'+i+'-'+fmt+'">'+n+'</button>').join('')+'</div></article>').join('');
 }
 function painel(tema,material){
  ativo=material||null;
  return '<div class="ca-card"><small>GRÁFICOS EDUCACIONAIS</small><p>Exemplo original simulado ou histórico validado do Terminal. Os cálculos são locais; a IA não posiciona os níveis.</p><label>Conceito <select data-eg-kind>'+temas.map(([k,t])=>'<option value="'+k+'"'+(k===assunto(tema)?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label><label>Direção <select data-eg-dir><option value="alta">Alta</option><option value="baixa">Baixa</option></select></label><button type="button" data-eg-create="simulado">Gerar exemplo didático</button><hr><label>Ativo <input data-eg-ticker maxlength="20" placeholder="Ex.: VALE3"></label><label>Mercado <select data-eg-market><option value="BR">Brasil</option><option value="US">EUA</option><option value="CRYPTO">Cripto</option></select></label><label>Período <select data-eg-tf><option value="1d">Diário</option><option value="1h">60 min</option><option value="15m">15 min</option></select></label><button type="button" data-eg-create="real">Buscar histórico do Terminal</button><div data-eg-result aria-live="polite">'+resultados(material)+'</div></div>';
 }
 if(w.document)w.document.addEventListener('click',async e=>{
  const preview=e.target.closest?.('[data-eg-preview]');if(preview){e.preventDefault();w.DiarioIdentidadeEditorial?.previewPNG(preview.closest('article').querySelector('img').src,'diario-trader-grafico.png');return;}
  const btn=e.target.closest?.('[data-eg-create]');if(!btn)return;const host=btn.closest('.ca-card'),out=host?.querySelector('[data-eg-result]');if(!out)return;
  const material=ativo;const val=k=>host.querySelector('[data-eg-'+k+']')?.value;btn.disabled=true;out.textContent='Preparando gráfico…';
  try{
   await carregarMotor();
   const isReal=btn.dataset.egCreate==='real';
   const result=isReal?await real(val('ticker'),val('market'),val('tf'),AbortSignal.timeout(25000)):{charts:[desenhar(val('kind'),val('dir'))]};
   if(!out.isConnected||material!==ativo)return;
   if(material&&typeof material==='object')anexos.set(material,result.charts.map(g=>({...g,origem:isReal?'Histórico real · '+result.ticker+' · '+result.tf+' · último candle '+result.data.slice(0,10):'Exemplo didático simulado'})));
   out.innerHTML=resultados(material);
  }catch(err){out.textContent=err.message||'Não foi possível gerar.'}finally{btn.disabled=false}
 });
 return Object.freeze({temas,assunto,exemplo,desenhar,carregarMotor,real,painel,graficosDe});
});
