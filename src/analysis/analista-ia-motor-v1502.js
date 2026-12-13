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
  aurea:{id:'aurea',nome:'Áurea',papel:'Analista estratégica: cenário, macro, fundamentos e tendência principal'},
  livermore:{id:'livermore',nome:'Livermore',papel:'Especialista técnico: price action, estrutura, gatilho, stop e alvos'}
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
 /* v1533 — ATR14 exibido/auditado = Wilder (definição central). O atr() acima é a REGRA do motor (stops, zonas, tolerâncias) e continua igual;
  * vai para ind.atr14Regra com nome próprio. */
 function atrWilder(bars,n=14){
  if(ENG&&ENG.atrWilder){const v=ENG.atrWilder(bars,n);if(fin(v))return v}
  if(bars.length<n+1)return null;const tr=[];for(let i=1;i<bars.length;i++)tr.push(Math.max(bars[i].h-bars[i].l,Math.abs(bars[i].h-bars[i-1].c),Math.abs(bars[i].l-bars[i-1].c)));
  let v=tr.slice(0,n).reduce((x,y)=>x+y,0)/n;for(let i=n;i<tr.length;i++)v=(v*(n-1)+tr[i])/n;return v;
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

 /* ---------------- base comum: os mesmos dados de mercado para os dois agentes ---------------- */
 function base(entrada){
  const tf=TFS.includes(entrada?.tf)?entrada.tf:'1d';
  const bars=normalizar(entrada?.candles||[]).slice(-600);
  const ticker=String(entrada?.ticker||'').toUpperCase().slice(0,16);
  if(bars.length<30)return {ok:false,erro:'Poucos candles para analisar ('+bars.length+'). São necessários pelo menos 30.',ticker,tf};
  const px=fin(entrada?.precoVivo)&&entrada.precoVivo>0?entrada.precoVivo:bars.at(-1).c;
  const a=atr(bars,14)||px*0.02;
  const s20=smaSerie(bars,20),s50=smaSerie(bars,50),s200=smaSerie(bars,200);
  const est=pivosEstruturais(bars);
  const pivI=rotuloSeq(est.pivos),pivM=rotuloSeq(pivos(bars,'macro')),pivO=pivos(bars,'operacional');
  const vol20=bars.slice(-21,-1).reduce((s,b)=>s+b.v,0)/20;
  const aW=atrWilder(bars,14);
  const ind={preco:r(px),atr14:r(fin(aW)?aW:a),atr14Metodo:fin(aW)?'Wilder':'média simples (regra do motor)',atr14Regra:r(a),rsi14:r(rsi(bars,14),1),sma20:r(s20.at(-1)),sma50:r(s50.at(-1)),sma200:r(s200.at(-1)),volRel:vol20>0?r(bars.at(-1).v/vol20,2):null,
   max52:r(Math.max(...bars.slice(tf==='1d'?-252:-200).map(b=>b.h))),min52:r(Math.min(...bars.slice(tf==='1d'?-252:-200).map(b=>b.l)))};
  const central=entrada&&entrada.tendenciaCentral&&typeof entrada.tendenciaCentral==='object'?entrada.tendenciaCentral:null;
  return {ok:true,tf,bars,ticker,px,a,s20,s50,s200,est,pivI,pivM,pivO,ind,central,dt:t=>fmtData(t,tf),entrada};
 }
 /* Cada agente tem o seu coletor: ids com o prefixo do agente (lv- ou au-) e o nome do agente na marcação. */
 function coletor(B,prefixo,agente){
  const marcas=[];
  const add=m=>{const x={...m,id:prefixo+'-'+m.id,agente};if(validarMarca(x,B.bars))marcas.push(x);return x};
  return {marcas,add};
 }
 const serieDe=(bars,arr)=>{const pts=[];const ini=Math.max(0,bars.length-300);for(let i=ini;i<bars.length;i++)if(fin(arr[i]))pts.push({t:bars[i].t,p:r(arr[i])});return pts};

 /* ---------------- Livermore: price action, estrutura e operação ----------------
  * Escala operacional e intermediária, níveis mais próximos do preço, médias de 20 e 50, rompimentos,
  * pullbacks, Fibonacci da última perna e plano com gatilho, stop e alvos. Sem confirmação técnica,
  * o plano fica como condição a aguardar, nunca como oportunidade. */
 function livermore(B){
  const {bars,px,a,s20,s50,s200,pivI,pivM,pivO,tf,dt,entrada}=B;
  const {marcas,add}=coletor(B,'lv','livermore');
  const tend=tendenciaDe(pivI,s50.at(-1),s200.at(-1),px);
  /* v1533: a leitura do Livermore é a "estrutura de Livermore" (pivôs do ZigZag adaptativo); a tendência diária do app é a central (fractal de 2 barras). Nomes separados, nunca comparados como o mesmo dado. */
  tend.escala=B.est.escala;tend.metodo='estrutura de Livermore (ZigZag adaptativo, escala '+B.est.escala+')';tend.diaria_central=B.central?B.central.diaria||null:null;
  const zonas=zonasSR(bars,[...pivI,...pivO],a,px);
  for(const p of pivI.slice(-6)){
   add({id:'pv-'+p.type+'-'+p.t,grupo:'estrutura',tipo:p.type==='H'?'topo':'fundo',forma:'ponto',preco:r(p.p),t:p.t,
    rotulo:(p.type==='H'?'Topo':'Fundo')+(p.seq?' '+p.seq:''),confianca:p.confirmado?0.7:0.35,
    justificativa:(p.type==='H'?'Máxima':'Mínima')+' de '+br(p.p)+' em '+dt(p.t)+(p.confirmado?', confirmada pela reversão seguinte':', ainda não confirmada (perna em curso)')+(p.seq?'; '+p.seq+' frente ao pivô anterior do mesmo tipo':'')+'.',
    evidencia:{seq:p.seq||'',confirmado:!!p.confirmado}});
  }
  /* Mudança de estrutura: o preço perdeu o último fundo da alta (ou passou o último topo da baixa). */
  const ultL=pivI.filter(p=>p.type==='L'&&p.confirmado).at(-1),ultH=pivI.filter(p=>p.type==='H'&&p.confirmado).at(-1);
  let quebra=null;
  if(tend.estrutura==='alta'&&ultL&&px<ultL.p-a*0.1)quebra={dir:'baixa',nivel:ultL.p,t:ultL.t};
  else if(tend.estrutura==='baixa'&&ultH&&px>ultH.p+a*0.1)quebra={dir:'alta',nivel:ultH.p,t:ultH.t};
  if(quebra)add({id:'qe-'+quebra.t,grupo:'estrutura',tipo:'quebra_estrutura',forma:'linha',preco:r(quebra.nivel),t:quebra.t,rotulo:'Quebra de estrutura',confianca:0.6,
   justificativa:'A '+tend.estrutura+' perdeu a sequência: preço '+br(px)+(quebra.dir==='baixa'?' abaixo do último fundo ':' acima do último topo ')+br(quebra.nivel)+' ('+dt(quebra.t)+').',evidencia:{dir:quebra.dir}});
  const n52=tf==='1d'?252:200,j52=bars.slice(-n52);
  if(!zonas.some(z=>z.tipo==='resistencia')){const b=j52.reduce((m,x)=>x.h>m.h?x:m,j52[0]);if(b.h>px)zonas.push({lo:r(b.h-a*0.25),hi:r(b.h),pivos:1,toques:contarToques(bars,b.h-a*0.25,b.h),t:b.t,tUlt:b.t,tipo:'resistencia',conf:0.5,extremo:'máxima'})}
  if(!zonas.some(z=>z.tipo==='suporte')){const b=j52.reduce((m,x)=>x.l<m.l?x:m,j52[0]);if(b.l<px)zonas.push({lo:r(b.l),hi:r(b.l+a*0.25),pivos:1,toques:contarToques(bars,b.l,b.l+a*0.25),t:b.t,tUlt:b.t,tipo:'suporte',conf:0.5,extremo:'mínima'})}
  const sup=zonas.filter(z=>z.tipo==='suporte').sort((x,y)=>y.hi-x.hi).slice(0,3);
  const res=zonas.filter(z=>z.tipo==='resistencia').sort((x,y)=>x.lo-y.lo).slice(0,3);
  for(const z of [...sup,...res])add({id:'sr-'+z.tipo[0]+'-'+Math.round(((z.lo+z.hi)/2)*100),grupo:'sr',tipo:z.tipo,forma:'zona',precoMin:z.lo,precoMax:z.hi,preco:r((z.lo+z.hi)/2),t:z.t,
   rotulo:(z.tipo==='suporte'?'Suporte ':'Resistência ')+br(z.lo)+'–'+br(z.hi),confianca:z.conf,
   justificativa:z.extremo?'Sem zona com dois pivôs deste lado: vale a '+z.extremo+' do período ('+br(z.extremo==='máxima'?z.hi:z.lo)+' em '+dt(z.t)+'), tocada por '+z.toques+' candles.':(z.pivos===1?'1 pivô':z.pivos+' pivôs')+' de curto e médio prazo entre '+br(z.lo)+' e '+br(z.hi)+' (tolerância de meio ATR, '+br(a)+'); '+(z.toques===1?'1 candle tocou':z.toques+' candles tocaram')+' a zona nos últimos 250; último pivô em '+dt(z.tUlt)+'.',
   evidencia:{pivos:z.pivos,toques:z.toques}});
  const nomeT={alta:'Tendência de alta',baixa:'Tendência de baixa',lateral:'Lateral',indefinida:'Estrutura indefinida'}[tend.estrutura];
  add({id:'td-'+tend.estrutura,grupo:'tendencia',tipo:'tendencia',forma:'info',t:bars.at(-1).t,rotulo:nomeT,
   justificativa:(tend.topos.length===2?'Topos '+br(tend.topos[0])+' → '+br(tend.topos[1])+' e fundos '+br(tend.fundos[0])+' → '+br(tend.fundos[1])+'. ':'Faltam dois topos e dois fundos confirmados. ')+
    (fin(B.ind.sma20)&&fin(B.ind.sma50)?'Média de 20 '+(B.ind.sma20>B.ind.sma50?'acima':'abaixo')+' da de 50 ('+br(B.ind.sma20)+' × '+br(B.ind.sma50)+'). ':'')+
    'Leitura = '+tend.metodo+(tend.diaria_central?'; a tendência diária central do app (topos e fundos fractais de 2 barras, candles fechados) é '+tend.diaria_central+' — outra metodologia, não comparável como o mesmo dado.':'.'),
   confianca:tend.estrutura==='alta'||tend.estrutura==='baixa'?0.65:0.4,evidencia:tend});
  const lt=linhaTendencia(bars,pivI,tend.estrutura,a);
  if(lt){
   add({id:'lt-'+lt.p1.t+'-'+lt.p2.t,grupo:'tendencia',tipo:'linha_tendencia',forma:'segmento',p1:lt.p1,p2:lt.fim,t:lt.p1.t,ancora:lt.p2,
    rotulo:'LT de '+tend.estrutura+(lt.rompida?' (rompida)':''),confianca:lt.violacoes===0?0.65:0.5,status:lt.rompida?'rompida':'ativa',
    justificativa:'Liga '+(tend.estrutura==='alta'?'os fundos':'os topos')+' de '+br(lt.p1.p)+' ('+dt(lt.p1.t)+') e '+br(lt.p2.p)+' ('+dt(lt.p2.t)+'); vale '+br(lt.fim.p)+' no último candle'+(lt.violacoes?'; um fechamento passou da linha':'')+'.',evidencia:{violacoes:lt.violacoes}});
   if(fin(lt.desloc)&&Math.abs(lt.desloc)>a*0.5&&Math.abs(lt.desloc)<=a*6)
    add({id:'cn-'+lt.p1.t+'-'+lt.p2.t,grupo:'tendencia',tipo:'canal',forma:'canal',p1:lt.p1,p2:lt.fim,desloc:lt.desloc,t:lt.p1.t,
     rotulo:'Canal de '+tend.estrutura,confianca:0.45,justificativa:'Paralela à LT pelo extremo oposto do movimento, a '+br(Math.abs(lt.desloc))+' da linha.',evidencia:{desloc:lt.desloc}});
  }
  for(const [n,arr] of [[20,s20],[50,s50]]){const pts=serieDe(bars,arr);if(pts.length>=10)add({id:'mm-'+n,grupo:'medias',tipo:'media_movel',forma:'serie',pontos:pts,preco:pts.at(-1).p,t:pts[0].t,rotulo:'Média de '+n,
   justificativa:'Média simples de '+n+' fechamentos: '+br(pts.at(-1).p)+' no último candle; preço '+(px>pts.at(-1).p?'acima':'abaixo')+'.',confianca:null,evidencia:{n}})}
  const cons=consolidacao(bars,a);
  if(cons)add({id:'cs-'+cons.t1,grupo:'padroes',tipo:'consolidacao',forma:'retangulo',p1:{t:cons.t1,p:cons.hi},p2:{t:cons.t2,p:cons.lo},precoMin:cons.lo,precoMax:cons.hi,t:cons.t1,
   rotulo:'Consolidação '+br(cons.lo)+'–'+br(cons.hi),confianca:0.55,justificativa:cons.n+' candles entre '+br(cons.lo)+' e '+br(cons.hi)+' (amplitude de até 3 ATR)'+(cons.ativa?', ainda em curso':'')+'.',evidencia:{n:cons.n}});
  const rps=rompimentos(bars,[...sup,...res],a);
  for(const rp of rps){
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
  const fib=fiboDe(pivI);
  if(fib)add({id:'fb-'+fib.A.t+'-'+fib.B.t,grupo:'fibo',tipo:'fibonacci',forma:'fibo',p1:fib.A,p2:fib.B,niveis:[...fib.retracoes,...fib.extensoes],t:fib.A.t,rotulo:'Fibonacci da última perna',confianca:null,
   justificativa:'Retrações e extensões da última perna confirmada, de '+br(fib.A.p)+' ('+dt(fib.A.t)+') a '+br(fib.B.p)+' ('+dt(fib.B.t)+'). 61,8% em '+br(fib.retracoes[3].preco)+'.',evidencia:{sentido:fib.sentido}});
  const liq=liquidez(bars,pivI,a,px);
  for(const q of liq.iguais)add({id:'lq-'+q.tipo+'-'+q.t2,grupo:'liquidez',tipo:'liquidez',forma:'linha',preco:q.nivel,t:q.t1,rotulo:(q.tipo==='maximas_iguais'?'Máximas iguais ':'Mínimas iguais ')+br(q.nivel),confianca:0.45,
   justificativa:'Dois pivôs no mesmo nível ('+dt(q.t1)+' e '+dt(q.t2)+'), ainda não superados: região onde costumam ficar ordens de stop.',evidencia:{}});
  if(liq.poc)add({id:'poc-'+Math.round(liq.poc.preco*100),grupo:'liquidez',tipo:'poc',forma:'linha',preco:liq.poc.preco,t:liq.poc.t,rotulo:'POC '+br(liq.poc.preco),confianca:null,
   justificativa:'Preço com maior volume negociado nos últimos 90 candles (perfil de volume); zona de valor de '+br(liq.poc.val)+' a '+br(liq.poc.vah)+'.',evidencia:{val:liq.poc.val,vah:liq.poc.vah}});
  const pl=planoDe(entrada?.plano,entrada?.dir,bars,pivO.length>=2?pivO:pivI,zonas,fib,a);
  /* Confirmação: estrutura a favor ou rompimento recente sem falha e com volume; sem isso, o plano espera. */
  let conf={ok:false,alinhada:false,rompimento:false,acionado:false,falta:['plano: faltam topo e fundo de curto prazo']};
  if(pl){
   const compra=pl.dir==='compra';
   const alinhada=compra?tend.estrutura==='alta':tend.estrutura==='baixa';
   const romp=rps.find(x=>x.dir===(compra?'alta':'baixa')&&!x.falhou&&(!fin(x.volRel)||x.volRel>=1.2));
   const contra=quebra&&quebra.dir!==(compra?'alta':'baixa');
   const rompContra=rps.find(x=>x.dir!==(compra?'alta':'baixa')&&!x.falhou);
   const relRuim=fin(pl.relacao)&&pl.relacao<1;
   const ok=(alinhada||!!romp)&&!contra&&!rompContra&&!relRuim;
   const falta=[];
   if(!alinhada&&!romp)falta.push(compra?'topos e fundos ascendentes ou rompimento para cima com volume':'topos e fundos descendentes ou rompimento para baixo com volume');
   if(contra)falta.push('a estrutura acabou de virar contra o plano');
   if(relRuim)falta.push('um alvo que pague pelo menos 1 vez o risco (o primeiro paga '+br(pl.relacao,1)+')');
   if(rompContra)falta.push('o preço recuperar '+br(rompContra.nivel)+', nível rompido '+(compra?'para baixo':'para cima')+' em '+dt(rompContra.t));
   conf={ok,alinhada,rompimento:!!romp,acionado:compra?px>=pl.entrada:px<=pl.entrada,falta};
  }
  if(pl){
   const tU=bars.at(-1).t;
   const linhas=[['gatilho',conf.ok?'Gatilho':'Confirmação',pl.entrada],['stop','Stop técnico',pl.stop],['alvo1','Alvo 1',pl.alvo1],['alvo2','Alvo 2',pl.alvo2],['alvo3','Alvo 3',pl.alvo3]];
   for(const [k,rot,v] of linhas)if(fin(v))add({id:'pl-'+k,grupo:'plano',tipo:k,forma:'linha',preco:v,t:tU,rotulo:rot+' '+br(v),confianca:null,status:k==='gatilho'&&!conf.ok?'aguardando':'ativa',
    justificativa:(k==='gatilho'?(conf.ok?'Entrada '+(pl.dir==='compra'?'compradora':'vendedora')+' em '+br(v):'Sem gatilho confirmado: só vale '+(pl.dir==='compra'?'acima':'abaixo')+' de '+br(v)+' depois de '+conf.falta.join(' e ')):k==='stop'?'Stop em '+br(v)+', risco de '+br(pl.risco)+' por ação':rot+' em '+br(v)+(k==='alvo1'&&fin(pl.relacao)?', '+br(pl.relacao,1)+' vezes o risco':''))+' ('+pl.fonte+').',evidencia:{fonte:pl.fonte}});
   add({id:'pl-invalidacao',grupo:'plano',tipo:'invalidacao',forma:'zona',precoMin:r(Math.min(pl.stop,pl.stop+(pl.dir==='compra'?-a*0.5:a*0.5))),precoMax:r(Math.max(pl.stop,pl.stop+(pl.dir==='compra'?-a*0.5:a*0.5))),preco:pl.stop,t:tU,
    rotulo:'Invalidação do plano',confianca:null,justificativa:'Fechamento '+(pl.dir==='compra'?'abaixo':'acima')+' de '+br(pl.stop)+' invalida o plano '+(pl.dir==='compra'?'comprador':'vendedor')+'.',evidencia:{}});
  }
  return {agente:'livermore',marcas,tendencia:tend,plano:pl,confirmacao:conf,quebra,suportes:sup,resistencias:res,fib,rompimentos:rps.map(x=>({dir:x.dir,nivel:x.nivel,t:x.t,volRel:x.volRel,falhou:x.falhou}))};
 }

 /* ---------------- Áurea: cenário estratégico ----------------
  * Escala maior (pivôs macro), regiões mais relevantes de todo o histórico (não as mais próximas),
  * médias de 50 e 200, regime de longo prazo, acumulação ou distribuição pelo volume e teses otimista,
  * neutra e pessimista com as condições que mudam o cenário. Não faz gatilho de curto prazo. */
 function zonasEstrategicas(bars,pivM,pivI,a,px){
  const tol=Math.max(a,px*0.008);
  const vistos=new Set(),pts=[];
  for(const [lista,peso] of [[pivM,2],[pivI,1]])for(const p of lista){if(p.confirmado===false)continue;const k=p.type+p.t;if(vistos.has(k))continue;vistos.add(k);pts.push({p:p.p,t:p.t,peso})}
  pts.sort((x,y)=>x.p-y.p);
  const grupos=[];
  for(const q of pts){const g=grupos.at(-1);if(g&&q.p-g.max<=tol){g.itens.push(q);g.max=q.p}else grupos.push({min:q.p,max:q.p,itens:[q]})}
  const out=[];
  for(const g of grupos){
   const peso=g.itens.reduce((s,x)=>s+x.peso,0),macro=g.itens.filter(x=>x.peso===2).length;
   let lo=g.min,hi=g.max;const lm=a*0.4;if(hi-lo<lm){const m=(hi+lo)/2;lo=m-lm/2;hi=m+lm/2}
   let toques=0;for(const b of bars)if(b.h>=lo&&b.l<=hi)toques++;
   if(peso<3&&!(macro>=1&&toques>=8))continue;
   const meio=(lo+hi)/2;
   out.push({lo:r(lo),hi:r(hi),meio:r(meio),peso,macro,pivos:g.itens.length,toques,t:Math.min(...g.itens.map(x=>x.t)),tUlt:Math.max(...g.itens.map(x=>x.t)),
    tipo:meio<px?'suporte':'resistencia',relev:r(peso*2+Math.min(8,toques/6)+(macro?2:0),1),conf:r(Math.min(0.9,0.4+0.06*peso+(macro?0.1:0)),2)});
  }
  return out;
 }
 function aurea(B){
  const {bars,px,a,s50,s200,pivM,pivI,tf,dt,ind}=B;
  const {marcas,add}=coletor(B,'au','aurea');
  const n=bars.length;
  const tendM=tendenciaDe(pivM,s50.at(-1),s200.at(-1),px);
  const m200=s200.at(-1),m200a=fin(s200[n-21])?s200[n-21]:null,m50=s50.at(-1);
  const incl=fin(m200)&&fin(m200a)&&m200a>0?(m200/m200a-1)*100:null;
  const regime=!fin(m200)?'sem_historico':px>m200&&incl>0?'alta':px<m200&&incl<0?'baixa':'transicao';
  const hiH=Math.max(...bars.map(b=>b.h)),loH=Math.min(...bars.map(b=>b.l));
  const pos52=fin(ind.max52)&&fin(ind.min52)&&ind.max52>ind.min52?(px-ind.min52)/(ind.max52-ind.min52):null;
  const longo=tf==='1d'?'longo prazo':'janela maior deste período ('+n+' candles)';
  /* estrutura da escala maior */
  for(const p of pivM.filter(q=>q.confirmado).slice(-4))
   add({id:'pv-'+p.type+'-'+p.t,grupo:'estrutura',tipo:p.type==='H'?'topo':'fundo',forma:'ponto',preco:r(p.p),t:p.t,rotulo:(p.type==='H'?'Topo maior':'Fundo maior')+(p.seq?' '+p.seq:''),confianca:0.75,
    justificativa:'Pivô da escala maior: '+(p.type==='H'?'máxima':'mínima')+' de '+br(p.p)+' em '+dt(p.t)+(p.seq?'; '+p.seq+' frente ao anterior':'')+'.',evidencia:{escala:'macro',seq:p.seq||''}});
  /* regiões estratégicas: as mais relevantes de cada lado, não as mais próximas */
  const zonas=zonasEstrategicas(bars,pivM,pivI,a,px);
  let sup=zonas.filter(z=>z.tipo==='suporte').sort((x,y)=>y.relev-x.relev).slice(0,2).sort((x,y)=>y.hi-x.hi);
  let res=zonas.filter(z=>z.tipo==='resistencia').sort((x,y)=>y.relev-x.relev).slice(0,2).sort((x,y)=>x.lo-y.lo);
  if(!sup.length&&loH<px){const b=bars.reduce((m,x)=>x.l<m.l?x:m,bars[0]);sup=[{lo:r(b.l),hi:r(b.l+a*0.4),meio:r(b.l+a*0.2),pivos:1,toques:contarToques(bars,b.l,b.l+a*0.4),t:b.t,tUlt:b.t,tipo:'suporte',conf:0.5,extremo:'mínima'}]}
  if(!res.length&&hiH>px){const b=bars.reduce((m,x)=>x.h>m.h?x:m,bars[0]);res=[{lo:r(b.h-a*0.4),hi:r(b.h),meio:r(b.h-a*0.2),pivos:1,toques:contarToques(bars,b.h-a*0.4,b.h),t:b.t,tUlt:b.t,tipo:'resistencia',conf:0.5,extremo:'máxima'}]}
  for(const z of [...sup,...res])add({id:'se-'+z.tipo[0]+'-'+Math.round(z.meio*100),grupo:'sr',tipo:z.tipo,forma:'zona',precoMin:z.lo,precoMax:z.hi,preco:z.meio,t:z.t,
   rotulo:(z.tipo==='suporte'?'Suporte estratégico ':'Resistência estratégica ')+br(z.lo)+'–'+br(z.hi),confianca:z.conf,
   justificativa:z.extremo?'Sem região defendida várias vezes deste lado: vale a '+z.extremo+' de todo o histórico carregado ('+br(z.extremo==='máxima'?z.hi:z.lo)+' em '+dt(z.t)+').':
    'Região defendida em '+z.pivos+(z.pivos===1?' pivô (':' pivôs (')+z.macro+' da escala maior) desde '+dt(z.t)+'; '+z.toques+' dos '+n+' candles carregados passaram por ela. Último teste em '+dt(z.tUlt)+'.',
   evidencia:{pivos:z.pivos,macro:z.macro||0,toques:z.toques,relevancia:z.relev??null}});
  /* tendência principal */
  const nomeR={alta:'Tendência principal de alta',baixa:'Tendência principal de baixa',transicao:'Tendência principal em transição',sem_historico:'Tendência principal sem média de 200'}[regime];
  add({id:'td-'+regime,grupo:'tendencia',tipo:'tendencia',forma:'info',t:bars.at(-1).t,rotulo:nomeR,
   justificativa:(fin(m200)?'Preço '+br(px)+' '+(px>m200?'acima':'abaixo')+' da média de 200 ('+br(m200)+')'+(fin(incl)?', que '+(incl>=0?'sobe ':'cai ')+br(Math.abs(incl))+'% em 20 candles':'')+'. ':'Sem 200 candles para a média longa. ')+
    (tendM.topos.length===2?'Escala maior: topos '+br(tendM.topos[0])+' → '+br(tendM.topos[1])+' e fundos '+br(tendM.fundos[0])+' → '+br(tendM.fundos[1])+'.':'Escala maior ainda sem dois topos e dois fundos confirmados.'),
   confianca:regime==='alta'||regime==='baixa'?(tendM.estrutura===regime?0.8:0.6):0.4,evidencia:{regime,inclinacao200:r(incl,2),estrutura:tendM.estrutura}});
  const lt=linhaTendencia(bars,pivM,tendM.estrutura,a);
  if(lt)add({id:'lt-'+lt.p1.t+'-'+lt.p2.t,grupo:'tendencia',tipo:'linha_tendencia',forma:'segmento',p1:lt.p1,p2:lt.fim,t:lt.p1.t,ancora:lt.p2,
   rotulo:'Tendência principal'+(lt.rompida?' (rompida)':''),confianca:lt.violacoes===0?0.7:0.55,status:lt.rompida?'rompida':'ativa',
   justificativa:'Liga '+(tendM.estrutura==='alta'?'os fundos':'os topos')+' da escala maior em '+br(lt.p1.p)+' ('+dt(lt.p1.t)+') e '+br(lt.p2.p)+' ('+dt(lt.p2.t)+'); vale '+br(lt.fim.p)+' hoje.',evidencia:{violacoes:lt.violacoes}});
  for(const [k,arr] of [[50,s50],[200,s200]]){const pts=serieDe(bars,arr);if(pts.length>=10)add({id:'mm-'+k,grupo:'medias',tipo:'media_movel',forma:'serie',pontos:pts,preco:pts.at(-1).p,t:pts[0].t,rotulo:'Média de '+k,
   justificativa:'Média de '+k+' fechamentos em '+br(pts.at(-1).p)+(k===200?': referência do '+longo:': referência do médio prazo')+'; preço '+(px>pts.at(-1).p?'acima':'abaixo')+'.',confianca:null,evidencia:{n:k}})}
  /* acumulação ou distribuição, só com volume real */
  let valor=null;
  const temVol=bars.slice(-120).filter(b=>b.v>0).length>=90;
  if(temVol&&ENG&&ENG.volumeProfile){
   const N=Math.min(250,n),vp=ENG.volumeProfile(bars,N,30);
   if(vp&&fin(vp.val)&&fin(vp.vah)&&vp.vah>vp.val){
    const sub=bars.slice(-N);let up=0,dn=0;for(const b of sub){if(b.c>b.o)up+=b.v;else if(b.c<b.o)dn+=b.v}
    const razao=dn>0?up/dn:null,tipo=!fin(razao)?'equilibrio':razao>=1.15?'acumulacao':razao<=0.87?'distribuicao':'equilibrio';
    valor={tipo,val:r(vp.val),vah:r(vp.vah),poc:r(vp.poc),razao:r(razao,2),n:N};
    add({id:'zv-'+sub[0].t,grupo:'padroes',tipo:'zona_valor',forma:'zona',precoMin:valor.val,precoMax:valor.vah,preco:valor.poc,t:sub[0].t,
     rotulo:{acumulacao:'Acumulação ',distribuicao:'Distribuição ',equilibrio:'Zona de valor '}[tipo]+br(valor.val)+'–'+br(valor.vah),confianca:tipo==='equilibrio'?0.45:0.55,
     justificativa:'70% do volume dos últimos '+N+' candles foi negociado entre '+br(valor.val)+' e '+br(valor.vah)+' (maior volume em '+br(valor.poc)+'). Nesse período o volume dos candles de alta foi '+br(valor.razao)+' vezes o dos candles de baixa'+(tipo==='acumulacao'?', o que sustenta leitura de acumulação.':tipo==='distribuicao'?', o que sustenta leitura de distribuição.':', sem predominância clara.'),
     evidencia:{razao:valor.razao,poc:valor.poc}});
   }
  }
  /* Fibonacci da perna maior: só as retrações que importam para o médio prazo */
  const fib=fiboDe(pivM);
  if(fib){const niv=fib.retracoes.filter(x=>[0.382,0.5,0.618].includes(x.k));
   add({id:'fb-'+fib.A.t+'-'+fib.B.t,grupo:'fibo',tipo:'fibonacci',forma:'fibo',p1:fib.A,p2:fib.B,niveis:niv,t:fib.A.t,rotulo:'Fibonacci da perna maior',confianca:null,
    justificativa:'Retrações da última perna da escala maior, de '+br(fib.A.p)+' ('+dt(fib.A.t)+') a '+br(fib.B.p)+' ('+dt(fib.B.t)+'): 38,2% em '+br(niv[0]?.preco)+', 50% em '+br(niv[1]?.preco)+' e 61,8% em '+br(niv[2]?.preco)+'.',evidencia:{sentido:fib.sentido}})}
  /* região de interesse: suporte estratégico que coincide com a média de 200 ou com o 50–61,8% da perna maior */
  let interesse=null;
  for(const z of sup){
   const f=fib?fib.retracoes.filter(x=>x.k===0.5||x.k===0.618).find(x=>x.preco>=z.lo-a&&x.preco<=z.hi+a):null;
   const mm=fin(m200)&&m200>=z.lo-a&&m200<=z.hi+a;
   if(f||mm){interesse={lo:z.lo,hi:z.hi,mm,fib:f||null,t:z.t};break}
  }
  if(interesse)add({id:'ri-'+Math.round(interesse.lo*100),grupo:'plano',tipo:'regiao_interesse',forma:'zona',precoMin:interesse.lo,precoMax:interesse.hi,preco:r((interesse.lo+interesse.hi)/2),t:interesse.t,
   rotulo:'Região de interesse',confianca:0.6,justificativa:'O suporte estratégico de '+br(interesse.lo)+' a '+br(interesse.hi)+' coincide com '+[interesse.mm?'a média de 200 ('+br(m200)+')':'',interesse.fib?interesse.fib.rotulo+' da perna maior ('+br(interesse.fib.preco)+')':''].filter(Boolean).join(' e ')+': região de interesse de médio prazo, não um gatilho.',evidencia:{}});
  /* teses: condições que mudam o cenário */
  const r1=res[0],r2=res[1],s1=sup[0],s2=sup[1];
  let alvoOt=r2?r2.lo:(hiH>(r1?.hi||px)?r(hiH):null),alvoPe=s2?s2.hi:(loH<(s1?.lo||px)?r(loH):null);
  /* O alvo de cada tese tem de ficar além do próprio gatilho; se não ficar, a tese não promete espaço. */
  if(r1&&fin(alvoOt)&&alvoOt<=r1.hi*1.002)alvoOt=hiH>r1.hi*1.002?r(hiH):null;
  if(s1&&fin(alvoPe)&&alvoPe>=s1.lo*0.998)alvoPe=loH<s1.lo*0.998?r(loH):null;
  const tU=bars.at(-1).t;
  if(r1)add({id:'tc-'+Math.round(r1.hi*100),grupo:'plano',tipo:'tese_confirmacao',forma:'linha',preco:r1.hi,t:tU,rotulo:'Tese otimista acima',confianca:null,
   justificativa:'Fechamento acima de '+br(r1.hi)+' (topo da resistência estratégica) confirma a tese otimista'+(fin(alvoOt)?' e abre espaço até '+br(alvoOt):'')+'.',evidencia:{}});
  if(s1)add({id:'ti-'+Math.round(s1.lo*100),grupo:'plano',tipo:'tese_invalidacao',forma:'linha',preco:s1.lo,t:tU,rotulo:'Tese pessimista abaixo',confianca:null,
   justificativa:'Fechamento abaixo de '+br(s1.lo)+' (piso do suporte estratégico) ativa a tese pessimista'+(fin(alvoPe)?' e expõe '+br(alvoPe):'')+'.',evidencia:{}});
  let score=0;if(regime==='alta')score++;if(regime==='baixa')score--;if(tendM.estrutura==='alta')score++;if(tendM.estrutura==='baixa')score--;if(fin(m50)&&fin(m200))score+=m50>m200?0.5:-0.5;
  const vies=score>=1.5?'construtivo':score<=-1.5?'cauteloso':'neutro';
  const teses={
   otimista:r1?'Fechamento acima de '+br(r1.hi)+' confirma a retomada'+(fin(alvoOt)?', com espaço até '+br(alvoOt):'')+'.':'Sem resistência estratégica acima: o preço está na máxima do histórico carregado.',
   neutra:s1&&r1?'Entre '+br(s1.lo)+' e '+br(r1.hi)+' o cenário de médio prazo segue sem decisão'+(fin(m200)?'; a média de 200 em '+br(m200)+' separa os lados':'')+'.':'Sem faixa estratégica definida dos dois lados.',
   pessimista:s1?'Fechamento abaixo de '+br(s1.lo)+' muda o cenário'+(fin(alvoPe)?' e expõe '+br(alvoPe):'')+'.':'Sem suporte estratégico abaixo: o preço está na mínima do histórico carregado.'
  };
  const perspectiva={
   medio:'Médio prazo: escala maior '+({alta:'com topos e fundos ascendentes',baixa:'com topos e fundos descendentes',lateral:'lateral',indefinida:'ainda indefinida'}[tendM.estrutura])+(fin(m50)?', preço '+(px>m50?'acima':'abaixo')+' da média de 50 ('+br(m50)+')':'')+'.',
   longo:(tf==='1d'?'Longo prazo: ':'Na janela maior deste período: ')+(fin(m200)?'preço '+br(Math.abs((px/m200-1)*100),1)+'% '+(px>m200?'acima':'abaixo')+' da média de 200'+(fin(incl)?', que '+(incl>=0?'sobe':'cai'):''):'sem média de 200')+(fin(pos52)?'; o preço está a '+br(pos52*100,0)+'% do caminho entre a mínima e a máxima de 52 semanas':'')+'.'
  };
  const riscos=[];
  if(regime==='baixa')riscos.push('Preço abaixo de uma média de 200 em queda.');
  if(fin(ind.rsi14)&&ind.rsi14>=70)riscos.push('IFR de 14 em '+br(ind.rsi14,1)+': preço esticado no curto prazo.');
  if(fin(ind.rsi14)&&ind.rsi14<=30)riscos.push('IFR de 14 em '+br(ind.rsi14,1)+': pressão vendedora forte.');
  if(r1&&r1.lo-px<a&&r1.lo>px)riscos.push('Preço a menos de 1 ATR da resistência estratégica de '+br(r1.lo)+'.');
  if(a/px>0.04)riscos.push('Volatilidade alta: o ATR é '+br(a/px*100,1)+'% do preço.');
  if(valor?.tipo==='distribuicao')riscos.push('Volume de baixa predomina na zona de valor (distribuição).');
  return {agente:'aurea',marcas,tendencia:tendM,regime,inclinacao200:r(incl,2),vies,teses,perspectiva,riscos,suportes:sup,resistencias:res,valor,interesse,fib};
 }

 /* Prepara os candles e as leituras dos dois agentes, cada um com o seu método. */
 function preparar(entrada){
  const B=base(entrada);
  if(!B.ok)return B;
  const lv=livermore(B),au=aurea(B);
  const fresh=frescor(B.bars,B.tf,entrada?.agora);
  return {ok:true,versao:VERSAO,ticker:B.ticker,mercado:String(entrada?.mercado||'').slice(0,10),bolsa:String(entrada?.bolsa||'').slice(0,20),tf:B.tf,
   dados:versaoDados(B.bars,entrada?.fonte),frescor:fresh,indicadores:B.ind,
   tendencia:lv.tendencia,plano:lv.plano,marcas:lv.marcas,porAgente:{livermore:lv,aurea:au},bars:B.bars};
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
 /* Ações por agente: as mesmas chaves (o painel e o histórico usam as chaves), com rótulo e grupos do método de cada um. */
 const ACOES_AGENTE=Object.freeze({
  livermore:ACOES,
  aurea:Object.freeze({
   analisar:{rotulo:'Ler o cenário',grupos:['estrutura','tendencia']},
   sr:{rotulo:'Suportes e resistências estratégicos',grupos:['sr']},
   tendencia:{rotulo:'Tendência principal',grupos:['tendencia','medias','fibo']},
   padroes:{rotulo:'Acumulação e distribuição',grupos:['padroes']},
   plano:{rotulo:'Teses e invalidação',grupos:['plano']},
   completa:{rotulo:'Análise estratégica completa',grupos:['estrutura','sr','tendencia','medias','padroes','fibo','plano']}
  })
 });
 const agenteOk=a=>AGENTES[a]?a:'livermore';
 const PREFIXO={livermore:'lv-',aurea:'au-'};
 function marcasDoAgente(ctx,agente){agente=agenteOk(agente);return ctx?.porAgente?.[agente]?.marcas||(agente==='livermore'?ctx?.marcas||[]:[])}
 function candidatasDaAcao(ctx,acao,agente='livermore'){
  const tab=ACOES_AGENTE[agenteOk(agente)],g=(tab[acao]||tab.completa).grupos;
  return marcasDoAgente(ctx,agente).filter(m=>g.includes(m.grupo));
 }
 /* Bloco de mercado: idêntico para os dois agentes (mesmo ativo, mesmo período, mesmos candles). */
 function blocoMercado(ctx){
  const bars=ctx.bars,n=bars.length,k=Math.max(1,Math.ceil(n/40)),hist=[];
  for(let i=0;i<n;i+=k){const g=bars.slice(i,i+k);hist.push([g[0].t,r(g[0].o),r(Math.max(...g.map(b=>b.h))),r(Math.min(...g.map(b=>b.l))),r(g.at(-1).c),Math.round(g.reduce((s,b)=>s+b.v,0))])}
  return {ativo:{ticker:ctx.ticker,mercado:ctx.mercado,bolsa:ctx.bolsa,periodo:ctx.tf},dados:{...ctx.dados,frescor:ctx.frescor},indicadores:ctx.indicadores,
   candles_ultimos:bars.slice(-60).map(b=>[b.t,r(b.o),r(b.h),r(b.l),r(b.c),Math.round(b.v)]),historico_resumido:{candles_por_ponto:k,pontos:hist}};
 }
 /* Quadro do método: o que só aquele agente calculou. Um agente nunca recebe o quadro do outro. */
 function quadroDe(ctx,agente){
  const q=ctx?.porAgente?.[agente];
  if(agente==='aurea'){if(!q)return {};
   return {metodo:'estrategico',regime:q.regime,inclinacao_mm200_pct:q.inclinacao200,tendencia_principal:{estrutura:q.tendencia.estrutura,topos:q.tendencia.topos,fundos:q.tendencia.fundos},vies:q.vies,teses:q.teses,perspectiva:q.perspectiva,riscos:q.riscos,
    zona_valor:q.valor,regiao_interesse:q.interesse?{de:q.interesse.lo,ate:q.interesse.hi}:null}}
  const t=q?.tendencia||ctx.tendencia;
  return {metodo:'operacional',tendencia:{estrutura:t.estrutura,medias:t.medias,preco_vs_mm200:t.preco,topos:t.topos,fundos:t.fundos},quebra_estrutura:q?.quebra||null,confirmacao:q?.confirmacao||null,plano:q?.plano??ctx.plano,rompimentos:q?.rompimentos||[]};
 }
 function resumoParaIA(ctx,acao,agente,contexto){
  agente=agenteOk(agente);
  const cand=candidatasDaAcao(ctx,acao,agente);
  return {versao:VERSAO,agente,acao:ACOES_AGENTE[agente][acao]?acao:'completa',mercado:blocoMercado(ctx),quadro:quadroDe(ctx,agente),
   candidatas:cand.map(m=>({id:m.id,tipo:m.tipo,rotulo:m.rotulo,preco:m.preco??null,faixa:m.precoMin!=null?[m.precoMin,m.precoMax]:null,data:m.t,confianca:m.confianca,justificativa:m.justificativa})),
   contexto:agente==='aurea'&&contexto&&typeof contexto==='object'?contexto:undefined};
 }
 /* Confere a resposta da IA: só ids existentes deste agente, enquadramento conhecido, período permitido. */
 function validarAcoes(resp,ctx,acao,agente='livermore'){
  agente=agenteOk(agente);
  const cand=candidatasDaAcao(ctx,acao,agente),ids=new Set(cand.map(m=>m.id));
  const o=resp&&typeof resp==='object'?resp:{};
  const escolhidas=[...new Set((Array.isArray(o.ids)?o.ids:[]).map(String))].filter(id=>ids.has(id)).slice(0,24);
  const just={};
  if(o.justificativas&&typeof o.justificativas==='object')for(const [k,v] of Object.entries(o.justificativas))if(ids.has(k)&&typeof v==='string')just[k]=v.replace(/\s+/g,' ').trim().slice(0,320);
  const foco=ids.has(String(o.foco||''))?String(o.foco):null;
  const padrao=agente==='aurea'?'estrutura':'recente';
  const enquadrar=o.enquadrar==='foco'&&foco?'foco':ENQUADRAR.includes(o.enquadrar)?o.enquadrar:padrao;
  const zoom=Number.isInteger(o.zoom)&&o.zoom>=20&&o.zoom<=600?o.zoom:null;
  const periodo=TFS.includes(o.sugerirPeriodo)&&o.sugerirPeriodo!==ctx.tf?o.sugerirPeriodo:null;
  return {ids:escolhidas.length?escolhidas:cand.map(m=>m.id),idsDaIA:escolhidas.length>0,justificativas:just,enquadrar,zoom,sugerirPeriodo:periodo,foco};
 }
 /* Faixa de tempo a mostrar a partir das marcações escolhidas. 'foco' centraliza uma marcação. */
 function faixaEnquadrar(ctx,marcas,modo,opc={}){
  const bars=ctx.bars,n=bars.length,fim=bars.at(-1).t,passo=n>1?(bars.at(-1).t-bars.at(-2).t):TF_MS[ctx.tf];
  const jan=Number.isInteger(opc.zoom)?Math.max(20,Math.min(600,opc.zoom)):null;
  if(modo==='foco'&&opc.marca){
   const m=opc.marca,ts=[m.t,m.p1?.t,m.p2?.t,m.ancora?.t].filter(fin);
   const t0=ts.length?Math.min(...ts):fim,t1=ts.length?Math.max(...ts):fim;
   let i0=bars.findIndex(b=>b.t>=t0);if(i0<0)i0=n-1;let i1=bars.findIndex(b=>b.t>=t1);if(i1<0)i1=n-1;
   /* Marcação longa (zona ou linha que vem até hoje): vai até onde ela nasceu, sem abrir o gráfico inteiro. */
   if(i1-i0+20>120)i1=Math.min(n-1,i0+40);
   const larg=Math.max(jan||60,i1-i0+20),meio=Math.round((i0+i1)/2);
   const de=bars[Math.max(0,meio-Math.ceil(larg/2))].t,ate=meio+Math.ceil(larg/2)>=n?fim+passo*5:bars[meio+Math.ceil(larg/2)].t;
   return {de,ate};
  }
  if(jan)return {de:bars[Math.max(0,n-jan)].t,ate:fim+passo*5};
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

 /* ---------------- leitura de cada método, sem IA ---------------- */
 const FMT_FUND={pl:['P/L','x'],pvp:['P/VP','x'],ev_ebitda:['EV/EBITDA','x'],divida_liquida_ebitda:['Dívida líquida/EBITDA','x'],roe:['ROE','%'],roic:['ROIC','%'],dividend_yield:['Dividend yield','%'],fcf_margin:['Margem de caixa livre','%'],revenue_growth_yoy:['Crescimento da receita em 12 meses','%'],margem_liquida:['Margem líquida','%']};
 const fmtFund=(k,v)=>{const f=FMT_FUND[k];if(!f||!fin(v))return null;return f[0]+' '+(f[1]==='%'?br(v,1)+'%':br(v,2)+'x')};
 function leituraLivermore(ctx){
  const q=ctx.porAgente.livermore,t=q.tendencia,pl=q.plano,c=q.confirmacao,ind=ctx.indicadores;
  const nomeT={alta:'alta',baixa:'baixa',lateral:'lateral',indefinida:'indefinida'}[t.estrutura];
  const piv=(q.marcas||[]).filter(m=>m.grupo==='estrutura'&&m.forma==='ponto').slice(-4).map(m=>m.rotulo+' '+br(m.preco)).join(', ');
  const oport=!pl?'sem_setup':c.ok?'confirmada':'aguardando';
  const s1=q.suportes[0],r1=q.resistencias[0],pxL=ctx.bars.at(-1).c;
  const secoes=[
   {titulo:'O que o preço está fazendo',linhas:['Estrutura '+nomeT+(t.topos.length===2?': topos '+br(t.topos[0])+' → '+br(t.topos[1])+', fundos '+br(t.fundos[0])+' → '+br(t.fundos[1]):'')+'.',
    q.quebra?'A estrutura virou: o preço passou '+(q.quebra.dir==='baixa'?'abaixo do último fundo':'acima do último topo')+' de '+br(q.quebra.nivel)+'.':
     t.estrutura==='baixa'&&fin(t.fundos[1])&&pxL<t.fundos[1]*0.97?'O preço ('+br(pxL)+') está abaixo do último fundo ('+br(t.fundos[1])+'): a queda segue sem pivô novo.':
     t.estrutura==='alta'&&fin(t.topos[1])&&pxL>t.topos[1]*1.03?'O preço ('+br(pxL)+') está acima do último topo ('+br(t.topos[1])+'): a alta segue sem pivô novo.':'Sem quebra de estrutura recente.',
    piv?'Últimos pivôs: '+piv+'.':'',fin(ind.sma20)&&fin(ind.sma50)?'Média de 20 em '+br(ind.sma20)+', de 50 em '+br(ind.sma50)+'.':''].filter(Boolean)},
   {titulo:'Níveis',linhas:[s1?'Suporte mais próximo '+br(s1.lo)+'–'+br(s1.hi)+'.':'Sem suporte próximo.',r1?'Resistência mais próxima '+br(r1.lo)+'–'+br(r1.hi)+'.':'Sem resistência próxima.']},
   {titulo:'Plano operacional',linhas:pl?[(c.ok?'Gatilho ':'Só depois de confirmar: ')+(pl.dir==='compra'?'acima de ':'abaixo de ')+br(pl.entrada)+'.','Stop técnico '+br(pl.stop)+' (risco de '+br(pl.risco)+' por ação).',
     [pl.alvo1,pl.alvo2,pl.alvo3].filter(fin).length?'Alvos '+[pl.alvo1,pl.alvo2,pl.alvo3].filter(fin).map(v=>br(v)).join(', ')+(fin(pl.relacao)?'; o primeiro paga '+br(pl.relacao,1)+' vezes o risco':'')+'.':'Sem alvo técnico do lado do plano.',
     c.ok?'Confirmação: '+(c.alinhada?'estrutura a favor':'rompimento com volume')+'.':'Falta: '+c.falta.join('; ')+'.']:['Sem topo e fundo de curto prazo para montar entrada e stop.']},
   {titulo:'Cenários',linhas:[r1?'Rompimento: fechamento acima de '+br(r1.hi)+' abre caminho para a próxima resistência.':'Rompimento: sem resistência acima no histórico.',pl?'Invalidação: fechamento '+(pl.dir==='compra'?'abaixo':'acima')+' de '+br(pl.stop)+(c.ok?'.':' depois que o gatilho for acionado.'):s1?'Invalidação: perda de '+br(s1.lo)+'.':''].filter(Boolean)}
  ];
  const conclusao=oport==='confirmada'?(c.acionado?'Setup '+(pl.dir==='compra'?'comprador':'vendedor')+' confirmado e gatilho de '+br(pl.entrada)+' já passado; stop técnico em '+br(pl.stop)+'.':'Estrutura a favor de '+(pl.dir==='compra'?'compra':'venda')+', mas a entrada só vale '+(pl.dir==='compra'?'acima':'abaixo')+' de '+br(pl.entrada)+'; stop técnico em '+br(pl.stop)+'.'):oport==='aguardando'?'Sem oportunidade confirmada agora. Vale esperar '+c.falta[0]+' antes de qualquer entrada.':'Sem setup técnico neste período.';
  return {agente:'livermore',pergunta:'O que o preço está fazendo agora, qual é a estrutura do movimento e onde existe uma oportunidade técnica?',oportunidade:oport,secoes,conclusao};
 }
 function leituraAurea(ctx,contexto){
  const q=ctx.porAgente.aurea,ind=ctx.indicadores,cx=contexto&&typeof contexto==='object'?contexto:{};
  const faltam=[];
  const macro=(Array.isArray(cx.macro)?cx.macro:[]).filter(m=>m&&fin(Number(m.valor))).map(m=>String(m.nome).slice(0,40)+' '+br(Number(m.valor),2)+'%'+(m.data?' ('+String(m.data).slice(0,20)+')':''));
  if(!macro.length)faltam.push('dados macro (Selic, IPCA, juro real)');
  const fund=Object.entries(cx.fundamentos||{}).map(([k,v])=>fmtFund(k,Number(v))).filter(Boolean);
  if(!fund.length)faltam.push('fundamentos do ativo');
  const ev=(Array.isArray(cx.eventos)?cx.eventos:[]).slice(0,3).map(e=>String(e.quando||'').slice(0,10)+': '+String(e.titulo||e.tema||'').slice(0,100));
  const regs=[...q.resistencias.map(z=>'Resistência estratégica '+br(z.lo)+'–'+br(z.hi)),...q.suportes.map(z=>'Suporte estratégico '+br(z.lo)+'–'+br(z.hi))];
  if(q.interesse)regs.push('Região de interesse '+br(q.interesse.lo)+'–'+br(q.interesse.hi));
  if(q.valor)regs.push({acumulacao:'Acumulação',distribuicao:'Distribuição',equilibrio:'Zona de valor'}[q.valor.tipo]+' entre '+br(q.valor.val)+' e '+br(q.valor.vah));
  const nomeR={alta:'de alta',baixa:'de baixa',transicao:'em transição',sem_historico:'sem média de 200 para medir'}[q.regime];
  const secoes=[
   {titulo:'Cenário',linhas:['Tendência principal '+nomeR+'; viés '+q.vies+'.',q.perspectiva.medio,q.perspectiva.longo]},
   {titulo:'Teses',linhas:['Otimista: '+q.teses.otimista,'Neutra: '+q.teses.neutra,'Pessimista: '+q.teses.pessimista]},
   {titulo:'Regiões relevantes',linhas:regs.length?regs.map(x=>x+'.'):['Sem região estratégica com pivôs suficientes.']},
   {titulo:'Contexto',linhas:[macro.length?'Macro: '+macro.join('; ')+'.':'',fund.length?'Fundamentos: '+fund.join('; ')+'.':'',ev.length?'Agenda: '+ev.join('; ')+'.':'Sem evento corporativo nos próximos 30 dias na agenda do app.',cx.sessao?'Sessão: '+String(cx.sessao).slice(0,60)+'.':''].filter(Boolean)},
   {titulo:'O que muda a perspectiva',linhas:q.riscos.length?q.riscos:['Nenhum risco técnico extra além das teses acima.']}
  ];
  if(faltam.length)secoes.push({titulo:'Sem dados',linhas:['Não recebi '+faltam.join(' nem ')+'; a leitura usa só o que há.']});
  const s1=q.suportes[0],r1=q.resistencias[0];
  const conclusao='Cenário '+q.vies+(r1&&s1?': a tese melhora acima de '+br(r1.hi)+' e muda abaixo de '+br(s1.lo)+'.':'.');
  return {agente:'aurea',pergunta:'Qual é o cenário do ativo, quais são as oportunidades e quais fatores podem mudar essa perspectiva?',vies:q.vies,secoes,conclusao,faltam};
 }
 function leitura(ctx,agente,contexto){
  if(!ctx?.porAgente)return null;
  return agenteOk(agente)==='aurea'?leituraAurea(ctx,contexto):leituraLivermore(ctx);
 }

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
   else if(m.tipo==='invalidacao'&&(compra?px<=m.preco:px>=m.preco)){novo='invalidada';txt='Plano invalidado: preço '+br(px)+'.'}
   else if(m.tipo==='tese_confirmacao'&&m.status!=='acionado'&&px>m.preco+tol){novo='acionado';txt='Tese otimista confirmada: preço '+br(px)+' acima de '+br(m.preco)+'.'}
   else if(m.tipo==='tese_invalidacao'&&m.status!=='acionado'&&px<m.preco-tol){novo='acionado';txt='Tese pessimista ativada: preço '+br(px)+' abaixo de '+br(m.preco)+'.'}
   else if(/^alvo[123]$/.test(m.tipo)&&(compra?px>=m.preco:px<=m.preco)){novo='atingido';txt=m.rotulo+' atingido.'}
   else if(m.tipo==='gatilho'&&m.status!=='acionado'&&(compra?px>=m.preco:px<=m.preco)){novo='acionado';txt=(m.status==='aguardando'?'Preço passou da linha de confirmação de ':'Gatilho de ')+br(m.preco)+(m.status==='aguardando'?'; a estrutura ainda precisa confirmar.':' acionado.')}
   if(novo&&novo!==m.status)ev.push({id:m.id,de:m.status||'ativa',para:novo,texto:txt,em:agora,preco:r(px)});
  }
  return ev;
 }
 /* Diferença entre duas análises do mesmo agente: por tipo e proximidade de preço. */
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
 /* Comparação Áurea × Livermore: cada um com as suas marcações; concordância quando os dois, cada um
  * pelo seu método, marcaram o mesmo tipo de nível a menos de meio ATR. Cada lado mantém a própria justificativa. */
 const FAMILIA={suporte:'suporte',resistencia:'resistencia',linha_tendencia:'linha_tendencia',tendencia:'tendencia',fibonacci:'fibonacci',media_movel:'media_movel',topo:'topo',fundo:'fundo',
  stop:'invalida',invalidacao:'invalida',tese_invalidacao:'invalida',gatilho:'aciona',tese_confirmacao:'aciona',zona_valor:'valor',poc:'valor',consolidacao:'valor'};
 function comparar(aurea,livermore,atrV){
  /* Pivôs são o mesmo dado para os dois; a comparação olha o que cada método decidiu marcar. */
  const A=(aurea||[]).filter(m=>m.forma!=='serie'&&m.forma!=='ponto'),L=(livermore||[]).filter(m=>m.forma!=='serie'&&m.forma!=='ponto');
  const tol=fin(atrV)?atrV*0.5:0;
  const fam=m=>FAMILIA[m.tipo]||m.tipo;
  const usados=new Set(),comum=[];
  for(const a of A){
   const i=L.findIndex((l,k)=>!usados.has(k)&&fam(l)===fam(a)&&(a.forma==='info'?a.tipo===l.tipo:fin(a.preco)&&fin(l.preco)&&Math.abs(a.preco-l.preco)<=Math.max(tol,a.preco*0.003)));
   if(i<0)continue;usados.add(i);
   comum.push({aurea:a,livermore:L[i],tipo:fam(a),concordam:a.forma==='info'?a.rotulo.split(' ').at(-1)===L[i].rotulo.split(' ').at(-1)||a.evidencia?.regime===L[i].evidencia?.estrutura:true});
  }
  const soAurea=A.filter(a=>!comum.some(c=>c.aurea===a)),soLivermore=L.filter((_,k)=>!usados.has(k));
  return {comum,soAurea,soLivermore};
 }
 /* Comparação das duas leituras completas no mesmo ativo e período. */
 function compararAgentes(ctx,contexto){
  if(!ctx?.porAgente)return null;
  const au=ctx.porAgente.aurea,lv=ctx.porAgente.livermore,a=ctx.indicadores.atr14Regra??ctx.indicadores.atr14;
  const c=comparar(au.marcas,lv.marcas,a);
  const concordancias=[],discordancias=[];
  for(const x of c.comum){
   if(x.tipo==='tendencia'){(x.concordam?concordancias:discordancias).push({tema:'Tendência',aurea:x.aurea.rotulo+'. '+x.aurea.justificativa,livermore:x.livermore.rotulo+'. '+x.livermore.justificativa});continue}
   concordancias.push({tema:x.aurea.rotulo.replace(/ [\d.,–]+.*$/,'')+' perto de '+br(x.aurea.preco),aurea:x.aurea.justificativa,livermore:x.livermore.justificativa});
  }
  const tAu=au.regime,tLv=lv.tendencia.estrutura;
  if(!c.comum.some(x=>x.tipo==='tendencia'))discordancias.push({tema:'Tendência',aurea:'Principal '+({alta:'de alta',baixa:'de baixa',transicao:'em transição',sem_historico:'sem média de 200'}[tAu])+'.',livermore:'Estrutura de curto prazo '+tLv+'.'});
  const la=leitura(ctx,'aurea',contexto),ll=leitura(ctx,'livermore');
  const dir=lv.plano?.dir,op=ll.oportunidade;
  const geralOk=au.vies==='construtivo'&&op==='confirmada'&&dir==='compra'||au.vies==='cauteloso'&&op==='confirmada'&&dir==='venda'||au.vies==='neutro'&&op!=='confirmada';
  (geralOk?concordancias:discordancias).push({tema:'Leitura geral',aurea:la.conclusao,livermore:ll.conclusao});
  return {mesmosDados:ctx.dados,concordancias,discordancias,soAurea:c.soAurea.map(m=>({id:m.id,rotulo:m.rotulo,justificativa:m.justificativa})),soLivermore:c.soLivermore.map(m=>({id:m.id,rotulo:m.rotulo,justificativa:m.justificativa})),
   conclusoes:{aurea:la.conclusao,livermore:ll.conclusao},leituras:{aurea:la,livermore:ll}};
 }
 function lastroNumeros(ctx,contexto){
  const out=[];
  const andar=v=>{if(fin(v)){out.push(v,-v);return}if(Array.isArray(v))return v.forEach(andar);if(v&&typeof v==='object')Object.values(v).forEach(andar)};
  const todas=[...(ctx.porAgente?.livermore?.marcas||ctx.marcas||[]),...(ctx.porAgente?.aurea?.marcas||[])];
  andar({i:ctx.indicadores,t:ctx.tendencia,p:ctx.plano,m:todas.map(m=>({...m,pontos:undefined,justificativa:undefined})),q:ctx.porAgente?{l:quadroDe(ctx,'livermore'),a:quadroDe(ctx,'aurea')}:null});
  if(contexto)andar(contexto);
  for(const b of ctx.bars.slice(-60))out.push(b.o,b.h,b.l,b.c);
  const px=ctx.indicadores.preco;
  for(const m of todas)if(fin(m.preco)&&fin(px)&&px>0)out.push(r((m.preco/px-1)*100,1),r((px/m.preco-1)*100,1));
  return out.filter(fin);
 }
 return Object.freeze({VERSAO,TFS,AGENTES,ACOES,ACOES_AGENTE,PREFIXO,ENQUADRAR,preparar,validarMarca,marcasDoAgente,candidatasDaAcao,resumoParaIA,validarAcoes,faixaEnquadrar,valorNoTempo,leitura,monitorar,diferenca,comparar,compararAgentes,lastroNumeros,frescor,normalizar});
});
