/* v1502 — Analista IA (Áurea e Livermore) no gráfico do Técnico: motor determinístico das marcações.
 * O código calcula, a IA interpreta (CLAUDE.md §9). Toda marcação nasce aqui, a partir dos candles reais,
 * com preço, candle de referência, justificativa e confiança calculável. A IA só escolhe e explica entre
 * as candidatas que este motor gerou (pelo id); nenhum preço sai da IA.
 * Também confere as ações pedidas pela IA, monitora as marcações com o preço ao vivo e compara análises.
 * Sem DOM, sem rede, sem Supabase. Funciona no navegador e no Node (testes). */
(function(root,factory){
 const eng=root&&root.DiarioTecnicoEngine||(typeof require==='function'?require('./tecnico-engine.js'):null);
 const api=factory(eng);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.DiarioAnalistaMotor=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(ENG){
 'use strict';
 const VERSAO=1502;
 const fin=v=>typeof v==='number'&&Number.isFinite(v);
 const r=(v,n=2)=>fin(v)?Math.round(v*10**n)/10**n:null;
 const TFS=Object.freeze(['15m','1h','1d']);
 const TF_MS={'15m':15*60e3,'1h':3600e3,'1d':864e5};
 const AGENTES=Object.freeze({
  aurea:{id:'aurea',nome:'Áurea',papel:'Análise inteligente: contexto, tendência e cenário'},
  livermore:{id:'livermore',nome:'Livermore',papel:'Análise técnica: price action, estrutura e gatilhos'}
 });
 /* Ações do painel → grupos de marcações candidatas. */
 const ACOES=Object.freeze({
  analisar:{rotulo:'Analisar gráfico',grupos:['estrutura','tendencia']},
  sr:{rotulo:'Suportes e resistências',grupos:['sr','liquidez']},
  tendencia:{rotulo:'Tendência',grupos:['tendencia','medias']},
  padroes:{rotulo:'Padrões gráficos',grupos:['padroes']},
  plano:{rotulo:'Entrada, stop e alvos',grupos:['plano']},
  completa:{rotulo:'Análise completa',grupos:['estrutura','sr','liquidez','tendencia','medias','padroes','fibo','plano']}
 });
 const ENQUADRAR=Object.freeze(['recente','estrutura','tudo']);
 const fmtData=(t,tf)=>{try{/* diário: o candle vem carimbado na data do pregão (00:00 ou 03:00 UTC), por isso a data é lida em UTC */const o={timeZone:tf==='1d'?'UTC':'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'2-digit'};if(tf!=='1d'){o.hour='2-digit';o.minute='2-digit'}return new Intl.DateTimeFormat('pt-BR',o).format(new Date(t))}catch{return new Date(t).toISOString().slice(0,10)}};
 const br=(v,n=2)=>fin(v)?v.toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n}):'N/D';

 /* ---------------- dados ---------------- */
 function normalizar(candles){
  if(ENG&&typeof ENG.normalize==='function')return ENG.normalize(candles);
  return (Array.isArray(candles)?candles:[]).map(c=>Array.isArray(c)?{t:c[0]<1e11?c[0]*1000:c[0],o:+c[1],h:+c[2],l:+c[3],c:+c[4],v:+c[5]||0}:c)
   .filter(b=>b&&[b.t,b.o,b.h,b.l,b.c].every(fin)&&b.l>0&&b.h>=b.l).sort((a,b)=>a.t-b.t);
 }
 function smaSerie(bars,n){
  const out=new Array(bars.length).fill(null);let s=0;
  for(let i=0;i<bars.length;i++){s+=bars[i].c;if(i>=n)s-=bars[i-n].c;if(i>=n-1)out[i]=s/n}
  return out;
 }
 function atr(bars,n=14){
  if(ENG&&ENG.atr){const v=ENG.atr(bars,n);if(fin(v))return v}
  if(bars.length<n+1)return null;let s=0;
  for(let i=bars.length-n;i<bars.length;i++){const b=bars[i],p=bars[i-1].c;s+=Math.max(b.h-b.l,Math.abs(b.h-p),Math.abs(b.l-p))}
  return s/n;
 }
 function rsi(bars,n=14){if(ENG&&ENG.rsi){const v=ENG.rsi(bars,n);return fin(v)?v:null}return null}
 function pivos(bars,escala){
  if(ENG&&ENG.zigzagAdaptativo){const z=ENG.zigzagAdaptativo(bars,{escala});return (z.pivots||[]).filter(p=>p.i>0)}
  return [];
 }
 /* Uma escala do ZigZag só serve se o último pivô ainda for o extremo da perna em curso: se o preço já
  * andou mais de 2 limiares no sentido contrário sem gerar pivô novo, a escala ficou para trás e a
  * leitura passa para a próxima (intermediária → maior). */
 function pivosEstruturais(bars){
  for(const escala of ['intermediaria','macro']){
   if(!(ENG&&ENG.zigzagAdaptativo))break;
   const z=ENG.zigzagAdaptativo(bars,{escala}),ps=(z.pivots||[]).filter(p=>p.i>0),u=ps.at(-1);
   if(!u||ps.length<4)continue;
   const depois=bars.slice(u.i+1),thr=fin(z.threshold)?z.threshold:0;
   const contra=u.type==='L'?Math.max(0,...depois.map(b=>b.h))-u.p:u.p-Math.min(Infinity,...depois.map(b=>b.l));
   if(depois.length&&thr>0&&contra>2*thr&&u.confirmado===false)continue;
   return {escala,pivos:ps};
  }
  return {escala:'intermediaria',pivos:pivos(bars,'intermediaria')};
 }
 function versaoDados(bars,fonte){
  if(!bars.length)return null;
  let h=0;for(const b of bars.slice(-60))h=(h*31+Math.round(b.c*100)+Math.round(b.v))%2147483647;
  return {n:bars.length,de:bars[0].t,ate:bars.at(-1).t,fonte:String(fonte||'').slice(0,60),assinatura:h.toString(36)};
 }
 /* Atraso: barra mais recente comparada ao tamanho do período. Mercado fechado é informado pela UI. */
 function frescor(bars,tf,agora=Date.now()){
  if(!bars.length)return {estado:'indisponivel',idadeMin:null};
  const idade=agora-bars.at(-1).t,passo=TF_MS[tf]||TF_MS['1d'];
  const lim=tf==='1d'?4*864e5:passo*6;
  return {estado:idade>lim?'atrasado':'atual',idadeMin:Math.round(idade/60000)};
 }

 /* ---------------- candidatas ---------------- */
 function rotuloSeq(lista){
  /* HH/HL/LH/LL por comparação com o pivô anterior do mesmo tipo. */
  let ultH=null,ultL=null;
  return lista.map(p=>{
   let seq='';
   if(p.type==='H'){seq=ultH==null?'':p.p>ultH?'HH':'LH';ultH=p.p}
   else{seq=ultL==null?'':p.p>ultL?'HL':'LL';ultL=p.p}
   return {...p,seq};
  });
 }
 function tendenciaDe(piv,sma50,sma200,px){
  const H=piv.filter(p=>p.type==='H'&&p.confirmado),L=piv.filter(p=>p.type==='L'&&p.confirmado);
  const h2=H.slice(-2),l2=L.slice(-2);
  let estrutura='indefinida';
  if(h2.length===2&&l2.length===2){
   if(h2[1].p>h2[0].p&&l2[1].p>l2[0].p)estrutura='alta';
   else if(h2[1].p<h2[0].p&&l2[1].p<l2[0].p)estrutura='baixa';
   else estrutura='lateral';
  }
  const medias=fin(sma50)&&fin(sma200)?(sma50>sma200?'alta':'baixa'):null;
  const preco=fin(sma200)&&fin(px)?(px>sma200?'acima':'abaixo'):null;
  return {estrutura,medias,preco,topos:h2.map(p=>p.p),fundos:l2.map(p=>p.p)};
 }
 function zonasSR(bars,pivList,a,px){
  const tol=Math.max(a*0.5,px*0.004);
  const vistos=new Set();
  const pts=pivList.filter(p=>p.confirmado!==false&&!vistos.has(p.type+p.t)&&vistos.add(p.type+p.t)).map(p=>({p:p.p,t:p.t,type:p.type}));
  pts.sort((x,y)=>x.p-y.p);
  const grupos=[];
  for(const q of pts){const g=grupos.at(-1);if(g&&q.p-g.max<=tol){g.itens.push(q);g.max=q.p}else grupos.push({min:q.p,max:q.p,itens:[q]})}
  const out=[];
  for(const g of grupos){
   if(g.itens.length<2&&!(g.itens.length===1&&contarToques(bars,g.min-tol*0.5,g.max+tol*0.5)>=4))continue;
   let lo=g.min,hi=g.max;const largMin=a*0.25;
   if(hi-lo<largMin){const m=(hi+lo)/2;lo=m-largMin/2;hi=m+largMin/2}
   /* Toques: candles cuja máxima ou mínima entrou na zona (amostra dos últimos 250). */
   let toques=0;const amostra=bars.slice(-250);
   for(const b of amostra)if(b.h>=lo&&b.l<=hi)toques++;
   const ultimo=Math.max(...g.itens.map(i=>i.t));
   const tipo=(lo+hi)/2<px?'suporte':'resistencia';
   const conf=Math.min(0.9,0.35+0.1*g.itens.length+(Date.now()-ultimo<180*864e5?0.05:0));
   out.push({lo:r(lo),hi:r(hi),pivos:g.itens.length,toques,t:Math.min(...g.itens.map(i=>i.t)),tUlt:ultimo,tipo,conf:r(conf,2)});
  }
  return out;
 }
 function contarToques(bars,lo,hi){let n=0;for(const b of bars.slice(-250))if(b.h>=lo&&b.l<=hi)n++;return n}
 function linhaTendencia(bars,piv,estrutura,a){
  if(estrutura!=='alta'&&estrutura!=='baixa')return null;
  const tipo=estrutura==='alta'?'L':'H';
  const ps=piv.filter(p=>p.type===tipo&&p.confirmado);
  for(let k=ps.length-1;k>=1;k--){
   const p1=ps[k-1],p2=ps[k];
   if(estrutura==='alta'?p2.p<=p1.p:p2.p>=p1.p)continue;
   const inc=(p2.p-p1.p)/(p2.i-p1.i);
   const val=i=>p1.p+inc*(i-p1.i);
   let viol=0;
   for(let i=p1.i;i<=p2.i;i++){const b=bars[i];if(estrutura==='alta'?b.c<val(i)-a*0.25:b.c>val(i)+a*0.25)viol++}
   if(viol>1)continue;
   const iFim=bars.length-1,vFim=val(iFim),pxF=bars[iFim].c;
   const rompida=estrutura==='alta'?pxF<vFim-a*0.1:pxF>vFim+a*0.1;
   /* Canal: paralela pelo extremo oposto entre o primeiro ponto e o fim. */
   let desloc=0;
   for(let i=p1.i;i<=iFim;i++){const b=bars[i];const d=estrutura==='alta'?b.h-val(i):b.l-val(i);if(estrutura==='alta'?d>desloc:d<desloc)desloc=d}
   return {p1:{t:p1.t,p:r(p1.p)},p2:{t:p2.t,p:r(p2.p)},fim:{t:bars[iFim].t,p:r(vFim)},inc,iniI:p1.i,rompida,desloc:r(desloc),violacoes:viol,toques:2};
  }
  return null;
 }
 function consolidacao(bars,a){
  /* Janela mais longa terminando nos últimos candles com amplitude até 3 ATR (mínimo 10 candles). */
  if(!fin(a)||bars.length<15)return null;
  let best=null;
  for(let fim=bars.length-1;fim>=Math.max(10,bars.length-40);fim--){
   let hi=-Infinity,lo=Infinity;
   for(let ini=fim;ini>=Math.max(0,fim-120);ini--){
    hi=Math.max(hi,bars[ini].h);lo=Math.min(lo,bars[ini].l);
    if(hi-lo>3*a)break;
    const n=fim-ini+1;
    if(n>=10&&(!best||n>best.n))best={ini,fim,n,hi,lo};
   }
   if(best&&best.fim===fim)break;
  }
  return best?{t1:bars[best.ini].t,t2:bars[best.fim].t,hi:r(best.hi),lo:r(best.lo),n:best.n,ativa:best.fim>=bars.length-2}:null;
 }
 function rompimentos(bars,zonas,a){
  const out=[];const n=bars.length;if(n<8)return out;
  const vol20=bars.slice(-25,-5).reduce((s,b)=>s+b.v,0)/20;
  for(const z of zonas){
   for(let i=n-5;i<n;i++){
    const b=bars[i],ant=bars[i-1];
    const cimaRomp=ant.c<=z.hi&&b.c>z.hi+a*0.1, baixoRomp=ant.c>=z.lo&&b.c<z.lo-a*0.1;
    if(!cimaRomp&&!baixoRomp)continue;
    const dir=cimaRomp?'alta':'baixa',nivel=cimaRomp?z.hi:z.lo;
    const depois=bars.slice(i+1);
    const pullback=depois.some(x=>dir==='alta'?x.l<=nivel+a*0.5&&x.c>nivel:x.h>=nivel-a*0.5&&x.c<nivel);
    const vr=vol20>0?b.v/vol20:null;
    out.push({t:b.t,i,dir,nivel:r(nivel),zona:z,volRel:r(vr,2),pullback,falhou:depois.some(x=>dir==='alta'?x.c<z.lo:x.c>z.hi)});
    break;
   }
  }
  return out;
 }
 function padroes(bars,piv,a){
  const out=[];const H=piv.filter(p=>p.type==='H'&&p.confirmado),L=piv.filter(p=>p.type==='L'&&p.confirmado);
  const tolP=a*0.5;
  const entre=(x,y,tipo)=>piv.filter(p=>p.type===tipo&&p.i>x.i&&p.i<y.i);
  if(H.length>=2){const [h1,h2]=H.slice(-2);const vale=entre(h1,h2,'L').sort((x,y)=>x.p-y.p)[0];
   if(vale&&Math.abs(h1.p-h2.p)<=tolP&&h2.i-h1.i>=5)out.push({tipo:'topo_duplo',p1:{t:h1.t,p:r(h1.p)},p2:{t:h2.t,p:r(h2.p)},linha:{t:vale.t,p:r(vale.p)},confirmado:bars.at(-1).c<vale.p});}
  if(L.length>=2){const [l1,l2]=L.slice(-2);const pico=entre(l1,l2,'H').sort((x,y)=>y.p-x.p)[0];
   if(pico&&Math.abs(l1.p-l2.p)<=tolP&&l2.i-l1.i>=5)out.push({tipo:'fundo_duplo',p1:{t:l1.t,p:r(l1.p)},p2:{t:l2.t,p:r(l2.p)},linha:{t:pico.t,p:r(pico.p)},confirmado:bars.at(-1).c>pico.p});}
  if(H.length>=2&&L.length>=2){
   const [h1,h2]=H.slice(-2),[l1,l2]=L.slice(-2);
   const tetoCai=h2.p<h1.p-tolP*0.3,tetoReto=Math.abs(h2.p-h1.p)<=tolP*0.3,pisoSobe=l2.p>l1.p+tolP*0.3,pisoReto=Math.abs(l2.p-l1.p)<=tolP*0.3;
   const tipo=tetoCai&&pisoSobe?'triangulo_simetrico':tetoReto&&pisoSobe?'triangulo_ascendente':tetoCai&&pisoReto?'triangulo_descendente':null;
   if(tipo)out.push({tipo,sup:{p1:{t:l1.t,p:r(l1.p)},p2:{t:l2.t,p:r(l2.p)}},res:{p1:{t:h1.t,p:r(h1.p)},p2:{t:h2.t,p:r(h2.p)}},confirmado:false});
  }
  return out;
 }
 const NOMES_PADRAO={topo_duplo:'Topo duplo',fundo_duplo:'Fundo duplo',triangulo_simetrico:'Triângulo simétrico',triangulo_ascendente:'Triângulo ascendente',triangulo_descendente:'Triângulo descendente'};
 function fiboDe(piv){
  const ps=piv.filter(p=>p.confirmado);if(ps.length<2)return null;
  const A=ps.at(-2),B=ps.at(-1),amp=B.p-A.p;if(!amp)return null;
  const ret=[0.236,0.382,0.5,0.618,0.786].map(k=>({rotulo:(k*100).toFixed(1).replace('.0','')+'%',k,preco:r(B.p-amp*k)}));
  const ext=[1.272,1.618].map(k=>({rotulo:(k*100).toFixed(1)+'%',k,preco:r(A.p+amp*k)}));
  return {A:{t:A.t,p:r(A.p)},B:{t:B.t,p:r(B.p)},sentido:amp>0?'alta':'baixa',retracoes:ret,extensoes:ext};
 }
 function liquidez(bars,piv,a,px){
  const out=[];const tol=a*0.15;
  for(const tipo of ['H','L']){
   const ps=piv.filter(p=>p.type===tipo&&p.confirmado).slice(-8);
   for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
    if(Math.abs(ps[i].p-ps[j].p)<=tol&&ps[j].i-ps[i].i>=3){
     const nivel=tipo==='H'?Math.max(ps[i].p,ps[j].p):Math.min(ps[i].p,ps[j].p);
     const varrido=bars.slice(ps[j].i+1).some(b=>tipo==='H'?b.h>nivel:b.l<nivel);
     if(!varrido)out.push({tipo:tipo==='H'?'maximas_iguais':'minimas_iguais',nivel:r(nivel),t1:ps[i].t,t2:ps[j].t});
    }
   }
  }
  const temVol=bars.slice(-90).filter(b=>b.v>0).length>=60;
  let poc=null;
  if(temVol&&ENG&&ENG.volumeProfile){const vp=ENG.volumeProfile(bars,90,24);if(vp&&fin(vp.poc))poc={preco:vp.poc,val:vp.val,vah:vp.vah,t:bars[Math.max(0,bars.length-90)].t}}
  return {iguais:out.slice(0,4),poc,temVol};
 }

 /* Plano: usa o plano do motor técnico do app quando existe (mesmos números da barra do Técnico);
  * sem ele, monta pelo último pivô e pela zona oposta mais próxima. */
 function planoDe(plano,dir,bars,piv,zonas,fib,a){
  const px=bars.at(-1).c;
  const comprado=dir!=='short';
  let p={entrada:null,stop:null,alvo1:null,alvo2:null,alvo3:null,fonte:''};
  if(plano&&fin(plano.entry)&&fin(plano.stop)){
   p={entrada:plano.entry,stop:plano.stop,alvo1:fin(plano.target1)?plano.target1:null,alvo2:fin(plano.target2)?plano.target2:fin(plano.target2a)?plano.target2a:null,alvo3:fin(plano.targetFinal)?plano.targetFinal:null,fonte:'plano do motor técnico'};
  }else{
   const L=piv.filter(q=>q.type===(comprado?'L':'H')).at(-1);
   const H=piv.filter(q=>q.type===(comprado?'H':'L')).at(-1);
   if(!L||!H)return null;
   p.entrada=comprado?Math.max(px,H.p):Math.min(px,H.p);
   p.stop=comprado?L.p-a*0.1:L.p+a*0.1;
   const res=zonas.filter(z=>comprado?z.lo>p.entrada:z.hi<p.entrada).sort((x,y)=>comprado?x.lo-y.lo:y.hi-x.hi);
   p.alvo1=res[0]?(comprado?res[0].lo:res[0].hi):null;
   p.alvo2=res[1]?(comprado?res[1].lo:res[1].hi):null;
   p.fonte='último topo e fundo de curto prazo e zonas do gráfico';
  }
  if(fib){for(const e of fib.extensoes){if(!(comprado?e.preco>p.entrada:e.preco<p.entrada))continue;if(!fin(p.alvo1))p.alvo1=e.preco;else if(!fin(p.alvo2))p.alvo2=e.preco;else if(!fin(p.alvo3))p.alvo3=e.preco}}
  /* Alvos só valem do lado certo da entrada e em ordem. */
  const lado=v=>fin(v)&&(comprado?v>p.entrada:v<p.entrada);
  const alvos=[p.alvo1,p.alvo2,p.alvo3].filter(lado).sort((x,y)=>comprado?x-y:y-x);
  const uniq=[];for(const v of alvos)if(!uniq.some(u=>Math.abs(u-v)<a*0.05))uniq.push(v);
  [p.alvo1,p.alvo2,p.alvo3]=[uniq[0]??null,uniq[1]??null,uniq[2]??null];
  if(!fin(p.entrada)||!fin(p.stop)||(comprado?p.stop>=p.entrada:p.stop<=p.entrada))return null;
  const risco=Math.abs(p.entrada-p.stop);
  const rel=fin(p.alvo1)?Math.abs(p.alvo1-p.entrada)/risco:null;
  return {...Object.fromEntries(Object.entries(p).map(([k,v])=>[k,fin(v)?r(v):v])),dir:comprado?'compra':'venda',relacao:r(rel,1),risco:r(risco)};
 }

 /* Gera todas as candidatas com id estável (tipo + preço + candle), para comparar análises. */
 function preparar(entrada){
  const tf=TFS.includes(entrada?.tf)?entrada.tf:'1d';
  const bars=normalizar(entrada?.candles||[]).slice(-600);
  const ticker=String(entrada?.ticker||'').toUpperCase().slice(0,16);
  if(bars.length<30)return {ok:false,erro:'Poucos candles para analisar ('+bars.length+'). São necessários pelo menos 30.',ticker,tf};
  const px=fin(entrada?.precoVivo)&&entrada.precoVivo>0?entrada.precoVivo:bars.at(-1).c;
  const a=atr(bars,14)||px*0.02;
  const s20=smaSerie(bars,20),s50=smaSerie(bars,50),s200=smaSerie(bars,200);
  const est=pivosEstruturais(bars);
  const pivI=rotuloSeq(est.pivos),pivM=rotuloSeq(pivos(bars,'macro')),pivO=pivos(bars,'operacional');
  const tend=tendenciaDe(pivI,s50.at(-1),s200.at(-1),px);
  const zonas=zonasSR(bars,[...pivI,...pivO],a,px);
  const vol20=bars.slice(-21,-1).reduce((s,b)=>s+b.v,0)/20;
  const ind={preco:r(px),atr14:r(a),rsi14:r(rsi(bars,14),1),sma20:r(s20.at(-1)),sma50:r(s50.at(-1)),sma200:r(s200.at(-1)),volRel:vol20>0?r(bars.at(-1).v/vol20,2):null,
   max52:r(Math.max(...bars.slice(tf==='1d'?-252:-200).map(b=>b.h))),min52:r(Math.min(...bars.slice(tf==='1d'?-252:-200).map(b=>b.l)))};
  const marcas=[];
  const add=m=>{if(validarMarca(m,bars))marcas.push(m)};
  const dt=t=>fmtData(t,tf);
  /* estrutura: topos e fundos (últimos 6 intermediários + último macro de cada tipo) */
  for(const p of pivI.slice(-6)){
   add({id:'pv-'+p.type+'-'+p.t,grupo:'estrutura',tipo:p.type==='H'?'topo':'fundo',forma:'ponto',preco:r(p.p),t:p.t,
    rotulo:(p.type==='H'?'Topo':'Fundo')+(p.seq?' '+p.seq:''),confianca:p.confirmado?0.7:0.35,
    justificativa:(p.type==='H'?'Máxima':'Mínima')+' de '+br(p.p)+' em '+dt(p.t)+(p.confirmado?', confirmada pela reversão seguinte':', ainda não confirmada (perna em curso)')+(p.seq?'; '+p.seq+' frente ao pivô anterior do mesmo tipo':'')+'.',
    evidencia:{seq:p.seq||'',confirmado:!!p.confirmado}});
  }
  for(const tipo of ['H','L']){const p=pivM.filter(q=>q.type===tipo&&q.confirmado).at(-1);if(p&&!marcas.some(m=>m.t===p.t&&m.forma==='ponto'))
   add({id:'pvm-'+tipo+'-'+p.t,grupo:'estrutura',tipo:tipo==='H'?'topo':'fundo',forma:'ponto',preco:r(p.p),t:p.t,rotulo:(tipo==='H'?'Topo maior':'Fundo maior'),confianca:0.75,
    justificativa:'Pivô da escala maior: '+(tipo==='H'?'máxima':'mínima')+' de '+br(p.p)+' em '+dt(p.t)+'.',evidencia:{escala:'macro'}});}
  /* suportes e resistências: até 3 de cada lado, mais perto do preço */
  const n52=tf==='1d'?252:200,j52=bars.slice(-n52);
  if(!zonas.some(z=>z.tipo==='resistencia')){const b=j52.reduce((m,x)=>x.h>m.h?x:m,j52[0]);if(b.h>px)zonas.push({lo:r(b.h-a*0.25),hi:r(b.h),pivos:1,toques:contarToques(bars,b.h-a*0.25,b.h),t:b.t,tUlt:b.t,tipo:'resistencia',conf:0.5,extremo:'máxima'})}
  if(!zonas.some(z=>z.tipo==='suporte')){const b=j52.reduce((m,x)=>x.l<m.l?x:m,j52[0]);if(b.l<px)zonas.push({lo:r(b.l),hi:r(b.l+a*0.25),pivos:1,toques:contarToques(bars,b.l,b.l+a*0.25),t:b.t,tUlt:b.t,tipo:'suporte',conf:0.5,extremo:'mínima'})}
  const sup=zonas.filter(z=>z.tipo==='suporte').sort((x,y)=>y.hi-x.hi).slice(0,3);
  const res=zonas.filter(z=>z.tipo==='resistencia').sort((x,y)=>x.lo-y.lo).slice(0,3);
  for(const z of [...sup,...res])add({id:'sr-'+z.tipo[0]+'-'+Math.round(((z.lo+z.hi)/2)*100),grupo:'sr',tipo:z.tipo,forma:'zona',precoMin:z.lo,precoMax:z.hi,preco:r((z.lo+z.hi)/2),t:z.t,
   rotulo:(z.tipo==='suporte'?'Suporte ':'Resistência ')+br(z.lo)+'–'+br(z.hi),confianca:z.conf,
   justificativa:z.extremo?'Sem zona com dois pivôs deste lado: vale a '+z.extremo+' do período ('+br(z.extremo==='máxima'?z.hi:z.lo)+' em '+dt(z.t)+'), tocada por '+z.toques+' candles.':(z.pivos===1?'1 pivô':z.pivos+' pivôs')+' entre '+br(z.lo)+' e '+br(z.hi)+' (tolerância de meio ATR, '+br(a)+'); '+(z.toques===1?'1 candle tocou':z.toques+' candles tocaram')+' a zona nos últimos 250; último pivô em '+dt(z.tUlt)+'.',
   evidencia:{pivos:z.pivos,toques:z.toques}});
  /* tendência */
  const nomeT={alta:'Tendência de alta',baixa:'Tendência de baixa',lateral:'Lateral',indefinida:'Estrutura indefinida'}[tend.estrutura];
  add({id:'td-'+tend.estrutura,grupo:'tendencia',tipo:'tendencia',forma:'info',t:bars.at(-1).t,rotulo:nomeT,
   justificativa:(tend.topos.length===2?'Topos '+br(tend.topos[0])+' → '+br(tend.topos[1])+' e fundos '+br(tend.fundos[0])+' → '+br(tend.fundos[1])+'. ':'Faltam dois topos e dois fundos confirmados. ')+
    (tend.medias?'Média de 50 '+(tend.medias==='alta'?'acima':'abaixo')+' da de 200 ('+br(ind.sma50)+' × '+br(ind.sma200)+').':'Sem histórico para a média de 200.'),
   confianca:tend.estrutura==='alta'||tend.estrutura==='baixa'?(tend.medias===tend.estrutura?0.75:0.55):0.4,evidencia:tend});
  const lt=linhaTendencia(bars,pivI,tend.estrutura,a);
  if(lt){
   add({id:'lt-'+lt.p1.t+'-'+lt.p2.t,grupo:'tendencia',tipo:'linha_tendencia',forma:'segmento',p1:lt.p1,p2:lt.fim,t:lt.p1.t,ancora:lt.p2,
    rotulo:'LT de '+tend.estrutura+(lt.rompida?' (rompida)':''),confianca:lt.violacoes===0?0.65:0.5,status:lt.rompida?'rompida':'ativa',
    justificativa:'Liga '+(tend.estrutura==='alta'?'os fundos':'os topos')+' de '+br(lt.p1.p)+' ('+dt(lt.p1.t)+') e '+br(lt.p2.p)+' ('+dt(lt.p2.t)+'); vale '+br(lt.fim.p)+' no último candle'+(lt.violacoes?'; um fechamento passou da linha':'')+'.',evidencia:{violacoes:lt.violacoes}});
   if(fin(lt.desloc)&&Math.abs(lt.desloc)>a*0.5&&Math.abs(lt.desloc)<=a*6)
    add({id:'cn-'+lt.p1.t+'-'+lt.p2.t,grupo:'tendencia',tipo:'canal',forma:'canal',p1:lt.p1,p2:lt.fim,desloc:lt.desloc,t:lt.p1.t,
     rotulo:'Canal de '+tend.estrutura,confianca:0.45,justificativa:'Paralela à LT pelo extremo oposto do movimento, a '+br(Math.abs(lt.desloc))+' da linha.',evidencia:{desloc:lt.desloc}});
  }
  /* médias */
  const serie=(arr,n)=>{const pts=[];const ini=Math.max(0,bars.length-300);for(let i=ini;i<bars.length;i++)if(fin(arr[i]))pts.push({t:bars[i].t,p:r(arr[i])});return pts};
  for(const [n,arr] of [[20,s20],[50,s50],[200,s200]]){const pts=serie(arr,n);if(pts.length>=10)add({id:'mm-'+n,grupo:'medias',tipo:'media_movel',forma:'serie',pontos:pts,preco:pts.at(-1).p,t:pts[0].t,rotulo:'Média de '+n,
   justificativa:'Média simples de '+n+' fechamentos: '+br(pts.at(-1).p)+' no último candle; preço '+(px>pts.at(-1).p?'acima':'abaixo')+'.',confianca:null,evidencia:{n}})}
  /* consolidação, rompimentos, pullbacks */
  const cons=consolidacao(bars,a);
  if(cons)add({id:'cs-'+cons.t1,grupo:'padroes',tipo:'consolidacao',forma:'retangulo',p1:{t:cons.t1,p:cons.hi},p2:{t:cons.t2,p:cons.lo},precoMin:cons.lo,precoMax:cons.hi,t:cons.t1,
   rotulo:'Consolidação '+br(cons.lo)+'–'+br(cons.hi),confianca:0.55,justificativa:cons.n+' candles entre '+br(cons.lo)+' e '+br(cons.hi)+' (amplitude de até 3 ATR)'+(cons.ativa?', ainda em curso':'')+'.',evidencia:{n:cons.n}});
  for(const rp of rompimentos(bars,[...sup,...res],a)){
   add({id:'rp-'+rp.t,grupo:'padroes',tipo:'rompimento',forma:'ponto',preco:rp.nivel,t:rp.t,rotulo:'Rompimento '+(rp.dir==='alta'?'para cima':'para baixo')+(rp.falhou?' (falhou)':''),status:rp.falhou?'invalidada':'ativa',
    confianca:fin(rp.volRel)&&rp.volRel>=1.5?0.65:0.45,justificativa:'Fechamento além de '+br(rp.nivel)+' em '+dt(rp.t)+(fin(rp.volRel)?', com volume de '+br(rp.volRel)+' vezes a média de 20':'')+(rp.falhou?'; depois o preço voltou para dentro da zona':'')+'.',evidencia:{volRel:rp.volRel}});
   if(rp.pullback&&!rp.falhou)add({id:'pb-'+rp.t,grupo:'padroes',tipo:'pullback',forma:'linha',preco:rp.nivel,t:rp.t,rotulo:'Pullback em '+br(rp.nivel),confianca:0.55,
    justificativa:'Depois do rompimento de '+dt(rp.t)+', o preço voltou até meio ATR de '+br(rp.nivel)+' e fechou do lado do rompimento.',evidencia:{}});
  }
  for(const pd of padroes(bars,pivI,a)){
   if(pd.linha)add({id:'pd-'+pd.tipo+'-'+pd.p2.t,grupo:'padroes',tipo:'padrao',forma:'padrao',p1:pd.p1,p2:pd.p2,linhaPreco:pd.linha.p,preco:pd.linha.p,t:pd.p1.t,rotulo:NOMES_PADRAO[pd.tipo]+(pd.confirmado?' (confirmado)':''),
    confianca:pd.confirmado?0.6:0.4,justificativa:NOMES_PADRAO[pd.tipo]+': '+br(pd.p1.p)+' ('+dt(pd.p1.t)+') e '+br(pd.p2.p)+' ('+dt(pd.p2.t)+'); linha de pescoço em '+br(pd.linha.p)+(pd.confirmado?', já perdida no fechamento':', ainda não rompida')+'.',evidencia:{padrao:pd.tipo}});
   else add({id:'pd-'+pd.tipo+'-'+pd.res.p2.t,grupo:'padroes',tipo:'padrao',forma:'triangulo',sup:pd.sup,res:pd.res,t:Math.min(pd.sup.p1.t,pd.res.p1.t),rotulo:NOMES_PADRAO[pd.tipo],confianca:0.4,
    justificativa:NOMES_PADRAO[pd.tipo]+': topos '+br(pd.res.p1.p)+' → '+br(pd.res.p2.p)+' e fundos '+br(pd.sup.p1.p)+' → '+br(pd.sup.p2.p)+'.',evidencia:{padrao:pd.tipo}});
  }
  /* Fibonacci */
  const fib=fiboDe(pivI);
  if(fib)add({id:'fb-'+fib.A.t+'-'+fib.B.t,grupo:'fibo',tipo:'fibonacci',forma:'fibo',p1:fib.A,p2:fib.B,niveis:[...fib.retracoes,...fib.extensoes],t:fib.A.t,rotulo:'Fibonacci da perna '+br(fib.A.p)+' → '+br(fib.B.p),confianca:null,
   justificativa:'Retrações e extensões da última perna confirmada, de '+br(fib.A.p)+' ('+dt(fib.A.t)+') a '+br(fib.B.p)+' ('+dt(fib.B.t)+'). 61,8% em '+br(fib.retracoes[3].preco)+'.',evidencia:{sentido:fib.sentido}});
  /* liquidez: só quando os dados sustentam */
  const liq=liquidez(bars,pivI,a,px);
  for(const q of liq.iguais)add({id:'lq-'+q.tipo+'-'+q.t2,grupo:'liquidez',tipo:'liquidez',forma:'linha',preco:q.nivel,t:q.t1,rotulo:(q.tipo==='maximas_iguais'?'Máximas iguais ':'Mínimas iguais ')+br(q.nivel),confianca:0.45,
   justificativa:'Dois pivôs no mesmo nível ('+dt(q.t1)+' e '+dt(q.t2)+'), ainda não superados: região onde costumam ficar ordens de stop.',evidencia:{}});
  if(liq.poc)add({id:'poc-'+Math.round(liq.poc.preco*100),grupo:'liquidez',tipo:'poc',forma:'linha',preco:liq.poc.preco,t:liq.poc.t,rotulo:'POC '+br(liq.poc.preco),confianca:null,
   justificativa:'Preço com maior volume negociado nos últimos 90 candles (perfil de volume); zona de valor de '+br(liq.poc.val)+' a '+br(liq.poc.vah)+'.',evidencia:{val:liq.poc.val,vah:liq.poc.vah}});
  /* plano */
  const pl=planoDe(entrada?.plano,entrada?.dir,bars,pivO.length>=2?pivO:pivI,zonas,fib,a);
  if(pl){
   const tU=bars.at(-1).t;
   const linhas=[['gatilho','Gatilho',pl.entrada],['stop','Stop técnico',pl.stop],['alvo1','Alvo 1',pl.alvo1],['alvo2','Alvo 2',pl.alvo2],['alvo3','Alvo 3',pl.alvo3]];
   for(const [k,rot,v] of linhas)if(fin(v))add({id:'pl-'+k,grupo:'plano',tipo:k,forma:'linha',preco:v,t:tU,rotulo:rot+' '+br(v),confianca:null,
    justificativa:(k==='gatilho'?'Entrada '+(pl.dir==='compra'?'compradora':'vendedora')+' em '+br(v):k==='stop'?'Stop em '+br(v)+', risco de '+br(pl.risco)+' por ação':rot+' em '+br(v)+(k==='alvo1'&&fin(pl.relacao)?', '+br(pl.relacao,1)+' vezes o risco':''))+' ('+pl.fonte+').',evidencia:{fonte:pl.fonte}});
   add({id:'pl-invalidacao',grupo:'plano',tipo:'invalidacao',forma:'zona',precoMin:r(Math.min(pl.stop,pl.stop+(pl.dir==='compra'?-a*0.5:a*0.5))),precoMax:r(Math.max(pl.stop,pl.stop+(pl.dir==='compra'?-a*0.5:a*0.5))),preco:pl.stop,t:tU,
    rotulo:'Invalidação da tese',confianca:null,justificativa:'Fechamento '+(pl.dir==='compra'?'abaixo':'acima')+' de '+br(pl.stop)+' invalida o plano '+(pl.dir==='compra'?'comprador':'vendedor')+'.',evidencia:{}});
  }
  const fresh=frescor(bars,tf,entrada?.agora);
  return {ok:true,versao:VERSAO,ticker,mercado:String(entrada?.mercado||'').slice(0,10),bolsa:String(entrada?.bolsa||'').slice(0,20),tf,
   dados:versaoDados(bars,entrada?.fonte),frescor:fresh,indicadores:ind,tendencia:tend,plano:pl,marcas,bars};
 }

 /* Uma marcação só existe com preço positivo, dentro da faixa de preços dos candles (com folga para
  * alvos e extensões) e com tempo dentro do histórico. */
 function validarMarca(m,bars){
  if(!m||!m.id||!m.tipo)return false;
  const lo=Math.min(...bars.map(b=>b.l)),hi=Math.max(...bars.map(b=>b.h)),t0=bars[0].t,t1=bars.at(-1).t;
  const folga=(hi-lo)*0.6;
  const okP=v=>fin(v)&&v>0&&v>=lo-folga&&v<=hi+folga;
  const okT=t=>fin(t)&&t>=t0&&t<=t1;
  if(m.t!=null&&!okT(m.t))return false;
  for(const k of ['preco','precoMin','precoMax','linhaPreco'])if(m[k]!=null&&!okP(m[k]))return false;
  for(const k of ['p1','p2','ancora'])if(m[k]&&(!okP(m[k].p)||!okT(m[k].t)))return false;
  if(m.precoMin!=null&&m.precoMax!=null&&m.precoMin>m.precoMax)return false;
  if(m.pontos&&!m.pontos.every(q=>okP(q.p)&&okT(q.t)))return false;
  if(m.niveis&&!m.niveis.every(q=>okP(q.preco)))m.niveis=m.niveis.filter(q=>okP(q.preco));
  return true;
 }
 function candidatasDaAcao(ctx,acao){
  const g=(ACOES[acao]||ACOES.completa).grupos;
  return (ctx?.marcas||[]).filter(m=>g.includes(m.grupo));
 }
 /* Resumo enviado à IA: números reais, compactos. Os candles vão resumidos (últimos 60 OHLCV). */
 function resumoParaIA(ctx,acao,agente,contexto){
  const cand=candidatasDaAcao(ctx,acao);
  const bars=ctx.bars.slice(-60).map(b=>[b.t,r(b.o),r(b.h),r(b.l),r(b.c),Math.round(b.v)]);
  return {versao:VERSAO,agente:AGENTES[agente]?agente:'livermore',acao:ACOES[acao]?acao:'completa',ativo:{ticker:ctx.ticker,mercado:ctx.mercado,bolsa:ctx.bolsa,periodo:ctx.tf},
   dados:{...ctx.dados,frescor:ctx.frescor},indicadores:ctx.indicadores,tendencia:{estrutura:ctx.tendencia.estrutura,medias:ctx.tendencia.medias,preco_vs_mm200:ctx.tendencia.preco,topos:ctx.tendencia.topos,fundos:ctx.tendencia.fundos},
   plano:ctx.plano,candles_ultimos:bars,
   candidatas:cand.map(m=>({id:m.id,tipo:m.tipo,rotulo:m.rotulo,preco:m.preco??null,faixa:m.precoMin!=null?[m.precoMin,m.precoMax]:null,data:m.t,confianca:m.confianca,justificativa:m.justificativa})),
   contexto:agente==='aurea'&&contexto&&typeof contexto==='object'?contexto:undefined};
 }
 /* Confere a resposta da IA: só ids existentes, enquadramento conhecido, período permitido. */
 function validarAcoes(resp,ctx,acao){
  const cand=candidatasDaAcao(ctx,acao),ids=new Set(cand.map(m=>m.id));
  const o=resp&&typeof resp==='object'?resp:{};
  const escolhidas=[...new Set((Array.isArray(o.ids)?o.ids:[]).map(String))].filter(id=>ids.has(id)).slice(0,24);
  const just={};
  if(o.justificativas&&typeof o.justificativas==='object')for(const [k,v] of Object.entries(o.justificativas))if(ids.has(k)&&typeof v==='string')just[k]=v.replace(/\s+/g,' ').trim().slice(0,320);
  const enquadrar=ENQUADRAR.includes(o.enquadrar)?o.enquadrar:'estrutura';
  const periodo=TFS.includes(o.sugerirPeriodo)&&o.sugerirPeriodo!==ctx.tf?o.sugerirPeriodo:null;
  const foco=ids.has(String(o.foco||''))?String(o.foco):null;
  return {ids:escolhidas.length?escolhidas:cand.map(m=>m.id),idsDaIA:escolhidas.length>0,justificativas:just,enquadrar,sugerirPeriodo:periodo,foco};
 }
 /* Faixa de tempo a mostrar (enquadramento) a partir das marcações escolhidas. */
 function faixaEnquadrar(ctx,marcas,modo){
  const bars=ctx.bars,n=bars.length,fim=bars.at(-1).t,passo=n>1?(bars.at(-1).t-bars.at(-2).t):TF_MS[ctx.tf];
  if(modo==='tudo')return {de:bars[0].t,ate:fim+passo*5};
  if(modo==='recente')return {de:bars[Math.max(0,n-60)].t,ate:fim+passo*5};
  const ts=marcas.flatMap(m=>[m.t,m.p1?.t,m.p2?.t].filter(fin)).filter(t=>t>=bars[0].t);
  let de=ts.length?Math.min(...ts):bars[Math.max(0,n-90)].t;
  const minIni=bars[Math.max(0,n-40)].t;if(de>minIni)de=minIni;
  const maxIni=bars[Math.max(0,n-400)].t;if(de<maxIni)de=maxIni;
  return {de,ate:fim+passo*5};
 }
 /* Valor de uma linha inclinada num instante (interpolação pelo tempo). */
 function valorNoTempo(p1,p2,t){if(!p1||!p2||p2.t===p1.t)return p1?.p??null;return p1.p+(p2.p-p1.p)*(t-p1.t)/(p2.t-p1.t)}

 /* ---------------- tempo real: regras determinísticas ---------------- */
 function monitorar(marcas,px,dir,agora=Date.now(),atrV=null){
  if(!fin(px)||px<=0)return [];
  const ev=[];const tol=fin(atrV)?atrV*0.1:px*0.001;
  const compra=dir!=='venda';
  for(const m of marcas||[]){
   if(m.status==='invalidada'||m.status==='atingido')continue;
   let novo=null,txt='';
   if(m.tipo==='suporte'&&px<m.precoMin-tol){novo='rompida';txt=m.rotulo+' foi perdido: preço '+br(px)+'.'}
   else if(m.tipo==='resistencia'&&px>m.precoMax+tol){novo='rompida';txt=m.rotulo+' foi superada: preço '+br(px)+'.'}
   else if(m.tipo==='linha_tendencia'&&m.status!=='rompida'){const v=valorNoTempo(m.ancora||m.p1,m.p2,agora);const alta=(m.p2?.p??0)>(m.p1?.p??0);if(fin(v)&&(alta?px<v-tol:px>v+tol)){novo='rompida';txt=m.rotulo+' rompida: preço '+br(px)+' contra '+br(v)+' na linha.'}}
   else if(m.tipo==='stop'&&(compra?px<=m.preco:px>=m.preco)){novo='invalidada';txt='O preço chegou ao stop técnico ('+br(m.preco)+'): o plano está invalidado.'}
   else if(m.tipo==='invalidacao'&&(compra?px<=m.preco:px>=m.preco)){novo='invalidada';txt='Tese invalidada: preço '+br(px)+'.'}
   else if(/^alvo[123]$/.test(m.tipo)&&(compra?px>=m.preco:px<=m.preco)){novo='atingido';txt=m.rotulo+' atingido.'}
   else if(m.tipo==='gatilho'&&m.status!=='acionado'&&(compra?px>=m.preco:px<=m.preco)){novo='acionado';txt='Gatilho de '+br(m.preco)+' acionado.'}
   if(novo&&novo!==m.status)ev.push({id:m.id,de:m.status||'ativa',para:novo,texto:txt,em:agora,preco:r(px)});
  }
  return ev;
 }
 /* Diferença entre duas análises do mesmo ativo e período: por tipo e proximidade de preço. */
 function diferenca(antes,depois,atrV){
  const A=(antes||[]).filter(m=>m.forma!=='info'&&m.forma!=='serie'),B=(depois||[]).filter(m=>m.forma!=='info'&&m.forma!=='serie');
  const tol=fin(atrV)?atrV*0.5:0;
  const prox=(x,y)=>x.tipo===y.tipo&&(x.id===y.id||fin(x.preco)&&fin(y.preco)&&Math.abs(x.preco-y.preco)<=tol);
  const usados=new Set(),mantidas=[],movidas=[],novas=[];
  for(const b of B){const a=A.find((x,i)=>!usados.has(i)&&prox(x,b));if(!a){novas.push(b);continue}usados.add(A.indexOf(a));
   if(fin(a.preco)&&fin(b.preco)&&Math.abs(a.preco-b.preco)>0.005*Math.max(1,a.preco))movidas.push({de:a,para:b});else mantidas.push(b)}
  const saiu=A.filter((_,i)=>!usados.has(i));
  const texto=[];
  for(const n of novas.slice(0,5))texto.push('Nova: '+n.rotulo+'.');
  for(const mv of movidas.slice(0,5))texto.push(mv.para.rotulo.split(' ')[0]+' mudou de '+br(mv.de.preco)+' para '+br(mv.para.preco)+'.');
  for(const s of saiu.slice(0,5))texto.push('Saiu: '+s.rotulo+'.');
  return {mantidas,movidas,novas,saiu,texto};
 }
 /* Comparação Áurea × Livermore: marcações em comum e só de cada um. */
 function comparar(aurea,livermore,atrV){
  const d=diferenca(aurea,livermore,atrV);
  return {comum:[...d.mantidas,...d.movidas.map(x=>x.para)],soLivermore:d.novas,soAurea:d.saiu};
 }
 function lastroNumeros(ctx,contexto){
  const out=[];
  const andar=v=>{if(fin(v)){out.push(v,-v);return}if(Array.isArray(v))return v.forEach(andar);if(v&&typeof v==='object')Object.values(v).forEach(andar)};
  andar({i:ctx.indicadores,t:ctx.tendencia,p:ctx.plano,m:(ctx.marcas||[]).map(m=>({...m,pontos:undefined,justificativa:undefined}))});
  if(contexto)andar(contexto);
  for(const b of ctx.bars.slice(-60))out.push(b.o,b.h,b.l,b.c);
  const px=ctx.indicadores.preco;
  for(const m of ctx.marcas||[])if(fin(m.preco)&&fin(px)&&px>0)out.push(r((m.preco/px-1)*100,1),r((px/m.preco-1)*100,1));
  return out.filter(fin);
 }
 return Object.freeze({VERSAO,TFS,AGENTES,ACOES,ENQUADRAR,preparar,validarMarca,candidatasDaAcao,resumoParaIA,validarAcoes,faixaEnquadrar,valorNoTempo,monitorar,diferenca,comparar,lastroNumeros,frescor,normalizar});
});
