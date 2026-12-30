/* Etapas 3–10 (v1083) — Central Inteligente de Teses, Dupla Confluência, Forward Test,
   Ranking de Estratégias, Carteiras Virtuais, Memória de Oportunidades e Monitoramento Áurea.
   100% simulado, determinístico por código, sem ordens reais e sem alterar patrimônio real. */
(function(root){
'use strict';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const N=v=>{const x=Number(v);return Number.isFinite(x)?x:null};
const R=(v,d=2)=>Number.isFinite(Number(v))?Number(Number(v).toFixed(d)):null;
/* v1652: fonte única. Preço = DiarioDados.preco/px (Profit → o mais novo); múltiplos = DiarioDados.multiplos;
 * Selic, CDI, IPCA 12 m = DiarioDados.macro (reserva = última leitura guardada). Sem o módulo, como antes. */
const DD1652=()=>{try{return root.DiarioDados||null}catch{return null}};
const nn1652=v=>v===null||v===undefined||v===''?null:N(v);
function macroV1652(nome){try{const M=DD1652()?.macro;if(!M)return null;const f=M[nome];const x=typeof f==='function'?f():null;return x&&nn1652(x.v)!=null?nn1652(x.v):null}catch{return null}}
function macroValor1652(nome){try{const v=DD1652()?.macro?.valor?.(nome);return nn1652(v)}catch{return null}}
const fmt=(v,d=2)=>v==null||!Number.isFinite(Number(v))?'N/D':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const K={DT:'rtq_daytrade_v1',
 TEC:'diario-teses-auto-tec-v1083',
 FUND:'diario-teses-auto-fund-v1083',
 DUPLA:'diario-teses-dupla-v1083',
 FWD:'diario-forward-test-v1083',
 MEM:'diario-memoria-oportunidades-v1083',
 EV:'diario-aurea-eventos-teses-v1083',
 SUB:'diario-teses-subtab-v1083',
 MENSAL:'diario-carteira-mensal-v1122',
 OPCOES:'diario-carteira-opcoes-v1122',
 REL:'diario-relatorios-teses-v1122',
 REGIME:'diario-regime-mesa-v1148',
 FIIS:'diario-carteira-fiis-v1149',
 ETFS:'diario-carteira-etfs-v1149',
 US:'diario-carteira-us-v1149',
 APORTE:'diario-aporte-mesa-v1150',
 PUB:'diario-pub-config-v1153',
 OBS:'diario-observacao-v1284',
 CAPOP:'diario-capital-operacional-v1295',
 MANUAL:'diario-swing-manual-v1295',
 SINAIS_TEC:'diario-sinais-tecnico-v1299',
 SINAIS_LOG:'diario-sinais-tec-log-v1319',
 SINAIS_DT:'diario-sinais-daytrade-v1752',
 PATR:'diario-patrimonio-mesa-v1297'
};
const COST_BPS={BR:28,US:18,CRYPTO:36};
const SLIP_BPS={BR:12,US:8,CRYPTO:18};
const BENCH={BR:'IBOV',US:'S&P 500',CRYPTO:'BTCUSDT'};
const CURR={BR:'R$',US:'US$',CRYPTO:'US$'};
const TG_API='https://diario-trader.lucianosilva43567.workers.dev';
const TG_AUTO_KEY='diario-tg-auto-v1263';
const TG_SENT_KEY='diario-tg-sent-v1263';
const tgAutoOn=()=>{try{return localStorage.getItem(TG_AUTO_KEY)!=='0';}catch{return true;}};
const tgEhTeste=()=>{try{const h=location.hostname||'';return h==='127.0.0.1'||h==='localhost'||/[?&]demo=1\b/.test(location.search||'');}catch{return true;}};
/** Janela real de execução: B3 até 30 min antes do fechamento (17:30 no inverno EUA / 16:30 no verão EUA), EUA até 30 min antes do fechamento, Cripto 24/7. */
function janelaExecucaoAberta(mkt='BR',ts=Date.now(),ignorarTeste=false){
 const m=String(mkt||'BR').toUpperCase();
 if(m==='CRYPTO'||(!ignorarTeste&&tgEhTeste()))return true;
 const t=Number.isFinite(ts)?ts:Date.now();
 try{
  const ds=root.DiarioSessoes;
  if(ds&&typeof ds.session==='function'&&typeof ds.local==='function'){
   const s=ds.session(m==='US'?'NYSE':'B3',t);
   if(!s||s.state!=='regular'||!Number.isFinite(s.close))return false;
   const loc=ds.local(t,m==='US'?'America/New_York':'America/Sao_Paulo');
   return loc.minute<=(s.close-30);
  }
 }catch{}
 try{
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  if(parts.weekday==='Sat'||parts.weekday==='Sun')return false;
  const min=Number(parts.hour)*60+Number(parts.minute);
  return min>=600&&min<=1050;
 }catch{return false;}
}
function foiCriadaForaDoPregao(iso,mkt='BR'){
 const m=String(mkt||'BR').toUpperCase();
 if(m==='CRYPTO'||!iso)return false;
 const ts=Date.parse(iso);
 if(!Number.isFinite(ts))return false;
 return !janelaExecucaoAberta(m,ts,true);
}
/** v1507: sinal e entrada só nascem com o pregão do mercado aberto (B3 ou EUA); cripto roda 24h. */
function pregaoFechadoParaSinal(mkt,ts=Date.now()){
 const m=String(mkt||'BR').toUpperCase();
 return m!=='CRYPTO'&&!janelaExecucaoAberta(m,ts);
}
function diasEmAberto(iso){
 const ts=Date.parse(iso||'');
 if(!Number.isFinite(ts))return 0;
 return Math.max(0,Math.floor((Date.now()-ts)/86400000));
}
function janelaCorteBr(){
 try{
  const s=root.DiarioSessoes?.session?.('B3',Date.now());
  if(s&&Number.isFinite(s.close)){
   const c=s.close-30;
   return String(Math.floor(c/60)).padStart(2,'0')+':'+String(c%60).padStart(2,'0');
  }
 }catch{}
 return '17:30';
}
const fmtDataCurta=iso=>{
 if(!iso)return '—';
 const d=new Date(iso);
 if(isNaN(d.getTime()))return String(iso).slice(0,16);
 try{return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}).format(d);}
 catch{return d.toISOString().slice(0,16).replace('T',' ');}
};
function tgJaEnviado(id){
 if(!id)return false;
 try{const arr=JSON.parse(localStorage.getItem(TG_SENT_KEY)||'[]');return Array.isArray(arr)&&arr.includes(id);}catch{return false;}
}
function tgMarcarEnviado(id){
 if(!id)return;
 try{const arr=JSON.parse(localStorage.getItem(TG_SENT_KEY)||'[]');const next=[...(Array.isArray(arr)?arr:[]).filter(x=>x!==id),id].slice(-400);localStorage.setItem(TG_SENT_KEY,JSON.stringify(next));}catch{}
}
/**
 * v1295 — Premissa do dono do app: ativo muito afastado da média está ESTICADO (acima ou abaixo).
 * Distância % do fechamento até a MM20 e a MM200, comparada ao histórico do próprio ativo (percentil, até 250 pregões,
 * sem look-ahead). Esticado: percentil ≥ 90 acima / ≤ 10 abaixo, ou 5% ou mais da MM20. Mesmo critério do motor do Conselho.
 */
function esticamentoMedias(closes,janela=250){
 const c=(Array.isArray(closes)?closes:[]).map(Number).filter(v=>Number.isFinite(v)&&v>0);
 if(c.length<30)return null;
 const serie=P=>{const out=[];let soma=0;for(let i=0;i<c.length;i++){soma+=c[i];if(i>=P)soma-=c[i-P];if(i>=P-1)out.push((c[i]/(soma/P)-1)*100);}return out.slice(-janela);};
 const medir=P=>{const h=serie(P);if(h.length<20)return null;const at=h[h.length-1];const pc=h.filter(v=>v<=at).length/h.length*100;
  return {dist_pct:R(at,2),percentil:Math.round(pc),amostra:h.length,extremo:pc>=90&&at>0?'superior':pc<=10&&at<0?'inferior':null};};
 const mm20=medir(20),mm200=medir(200);
 const acima=!!((mm20&&mm20.dist_pct>0&&(mm20.extremo==='superior'||mm20.dist_pct>=5))||mm200?.extremo==='superior');
 const abaixo=!!((mm20&&mm20.dist_pct<0&&(mm20.extremo==='inferior'||mm20.dist_pct<=-5))||mm200?.extremo==='inferior');
 const esticado=acima&&!abaixo?'acima':abaixo&&!acima?'abaixo':null;
 const f=v=>(v>0?'+':'')+fmt(v,1);
 const partes=[mm20&&('MM20 '+f(mm20.dist_pct)+'% (percentil '+mm20.percentil+' em '+mm20.amostra+' pregões)'),mm200&&('MM200 '+f(mm200.dist_pct)+'% (percentil '+mm200.percentil+' em '+mm200.amostra+' pregões)')].filter(Boolean);
 return {mm20,mm200,esticado,texto:esticado?'Esticado '+esticado+' da média: '+partes.join('; ')+'. Afastamento extremo para o histórico do próprio ativo; risco de retorno à média.':'Sem esticamento extremo: '+partes.join('; ')+'.'};
}
/** v1295 — Confirmação do OBV (On-Balance Volume): OBV acima da própria MM20 e subindo nos últimos 5 pregões (compra);
 * abaixo da MM20 e caindo (venda). */
function obvConfirmacao(cs){
 const a=(Array.isArray(cs)?cs:[]).filter(x=>x&&Number.isFinite(+x.c));
 if(a.length<25)return null;
 const obv=[0];
 for(let i=1;i<a.length;i++){const v=+a[i].v||0;obv.push(obv[i-1]+(a[i].c>a[i-1].c?v:a[i].c<a[i-1].c?-v:0));}
 const ult=obv[obv.length-1],mm=obv.slice(-20).reduce((s,v)=>s+v,0)/20,ant=obv[obv.length-6];
 const volMed=a.slice(-20).reduce((s,x)=>s+(+x.v||0),0)/20;
 const varPreco5=R((a[a.length-1].c/a[a.length-6].c-1)*100,2);
 // Fluxo líquido dos últimos 5 pregões em "dias de volume médio" (escala comparável entre ativos)
 const fluxo5=volMed>0?R((ult-ant)/volMed,2):null;
 const divergencia=varPreco5>0&&ult<ant?'baixista':varPreco5<0&&ult>ant?'altista':null;
 const compra=ult>mm&&ult>ant,venda=ult<mm&&ult<ant;
 const texto='OBV '+(ult>mm?'acima':'abaixo')+' da própria MM20 e '+(ult>ant?'subindo':'caindo')+' em 5 pregões'+(fluxo5!==null?' (fluxo líquido de '+(fluxo5>0?'+':'')+fmt(fluxo5,2)+' dias de volume médio; preço '+(varPreco5>0?'+':'')+fmt(varPreco5,2)+'%)':'')+(divergencia?'; divergência '+divergencia+' entre preço e OBV':'')+'.';
 return {acima_mm20:ult>mm,subindo_5d:ult>ant,compra,venda,fluxo5d_volumes:fluxo5,var_preco5d_pct:varPreco5,divergencia,texto};
}
/** v1295: só os candles diários (mini-gráficos do PDF). Leitura pública com cache na Cloudflare; tempo limite curto. */
async function tgBuscarCandles(tk,mkt){
 const ctl=typeof AbortController==='function'?new AbortController():null;
 const tm=ctl?setTimeout(()=>ctl.abort(),3600):null;
 try{
  const r=await fetch(TG_API+'/v1/telegram/candles?tk='+encodeURIComponent(tk)+'&mkt='+encodeURIComponent(mkt||'BR'),ctl?{signal:ctl.signal}:undefined);
  if(!r.ok)return [];
  const j=await r.json().catch(()=>null);
  return (Array.isArray(j?.candles)?j.candles:[]).filter(c=>c&&[c.o,c.h,c.l,c.c].every(v=>Number.isFinite(Number(v))&&Number(v)>0)).map(c=>({t:c.t,o:+c.o,h:+c.h,l:+c.l,c:+c.c,v:+c.v||0}));
 }catch{return [];}
 finally{if(tm)clearTimeout(tm);}
}
async function tgBuscarCandlesEAnalise(tk,mkt,entrada,stop,alvo1,alvo2,nowMs=Date.now(),candlesProntos=null){
 try{
  let cs=Array.isArray(candlesProntos)?candlesProntos:null;
  if(!cs){
   const r=await fetch(TG_API+'/v1/telegram/candles?tk='+encodeURIComponent(tk)+'&mkt='+encodeURIComponent(mkt||'BR'));
   const j=await r.json().catch(()=>null);
   cs=Array.isArray(j?.candles)?j.candles:[];
  }
  // v1478: indicadores só com candles FECHADOS. Antes o candle do dia, ainda em formação, entrava no volume
  // relativo (GOAU4 saiu com 0,15× às 12h), no OBV, nos pivôs e no ATR, e o alerta se contradizia.
  const cf=candlesFechados(cs,mkt||'BR',nowMs);
  if(cf.length<15)return {candles:cs,tecnico:null};
  const parcial=cs.length>cf.length?cs[cs.length-1]:null;
  const closes=cf.map(x=>x.c);
  const sma=(arr,n)=>arr.length>=n?R(arr.slice(-n).reduce((s,v)=>s+v,0)/n,2):null;
  const mm20=sma(closes,20),mm200=sma(closes,Math.min(200,closes.length));
  const ult20=cf.slice(-20);
  const sup20=R(Math.min(...ult20.map(x=>x.l)),2);
  const res20=R(Math.max(...ult20.map(x=>x.h)),2);
  let trSum=0,trN=0;
  for(let i=Math.max(1,cf.length-14);i<cf.length;i++){
   const tr=Math.max(cf[i].h-cf[i].l,Math.abs(cf[i].h-cf[i-1].c),Math.abs(cf[i].l-cf[i-1].c));
   trSum+=tr;trN++;
  }
  const atr14=trN?R(trSum/trN,2):null;
  const last=cf[cf.length-1];
  const vMed=ult20.reduce((s,x)=>s+(x.v||0),0)/ult20.length;
  // Volume do dia em andamento: projetado pela fração do pregão já decorrida (mínimo 15%), marcado como parcial
  let volRel=null,volParcial=false;
  if(parcial&&N(parcial.v)>0&&vMed>0){
   const us=String(mkt||'BR').toUpperCase()==='US',ini=us?9*60+30:10*60,fim=us?16*60:17*60;
   const frac=Math.min(1,Math.max(0.15,(pbMinLocal(nowMs,pbTz(mkt))-ini)/(fim-ini)));
   volRel=R((parcial.v/frac)/vMed,2);volParcial=true;
  }else if(vMed>0&&last.v>0)volRel=R(last.v/vMed,2);
  const ent=N(entrada)||(parcial?parcial.c:last.c);
  const st=N(stop),a1=N(alvo1),a2=N(alvo2);
  const distStopPct=st&&ent?R(Math.abs((ent-st)/ent)*100,1):null;
  const distAlvo1Pct=a1&&ent?R(Math.abs((a1-ent)/ent)*100,1):null;
  const distAlvo2Pct=a2&&ent?R(Math.abs((a2-ent)/ent)*100,1):null;
  const stopEmAtrs=st&&ent&&atr14>0?R(Math.abs(ent-st)/atr14,1):null;
  // v1293: pivôs confirmados (3 candles de cada lado) nos últimos 120 pregões = resistências/suportes para a barreira intermediária
  const piv=[],ini=Math.max(3,cf.length-120);
  for(let i=ini;i<cf.length-3;i++){
   const jan=cf.slice(i-3,i+4);
   if(cf[i].h>=Math.max(...jan.map(x=>x.h)))piv.push({t:'R',v:R(cf[i].h,2)});
   if(cf[i].l<=Math.min(...jan.map(x=>x.l)))piv.push({t:'S',v:R(cf[i].l,2)});
  }
  const resistencias=piv.filter(p=>p.t==='R'&&p.v>ent).map(p=>p.v).sort((a,b)=>a-b).slice(0,6);
  const suportes=piv.filter(p=>p.t==='S'&&p.v<ent).map(p=>p.v).sort((a,b)=>b-a).slice(0,6);
  const esticamento=esticamentoMedias(closes),obv=obvConfirmacao(cf);
  return {candles:cs,tecnico:{mm20,mm200,sup20,res20,atr14,volRel,volParcial,distStopPct,distAlvo1Pct,distAlvo2Pct,stopEmAtrs,resistencias,suportes,esticamento,obv}};
 }catch{return {candles:[],tecnico:null};}
}

function tgDesenharGraficoPng(payload,candles){
 if(typeof document==='undefined'||!Array.isArray(candles)||candles.length<12)return null;
 try{
  const W=1200,H=675;
  const cv=document.createElement('canvas');
  cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');
  if(!ctx)return null;

  const vis=candles.slice(-78);
  const cur=CURR[payload.market]||'R$';
  const isOp=payload.categoria==='opcoes';
  const isObs=payload.categoria==='observacao';
  const ent=N(isOp?payload.spotEntrada:isObs?payload.rompimento:payload.entrada)||vis[vis.length-1].c;
  const st=N(isOp?payload.breakeven:payload.stop);
  const a1=N(isOp?payload.strikeCompra:payload.alvo1);
  const a2=N(isOp?payload.strikeVenda:payload.alvo2);

  // Níveis horizontais no estilo limpo da imagem de referência
  const niveis=[];
  if(!isOp){
   if(a2>0)niveis.push({px:a2,cor:'#22c55e',glow:'rgba(34,197,94,0.35)',lbl:'ALVO 2',det:cur+' '+fmt(a2,2)+'  /  +'+fmt(((a2/ent)-1)*100,1)+'%'});
   if(a1>0&&a1!==a2)niveis.push({px:a1,cor:'#34d399',glow:'rgba(52,211,153,0.30)',lbl:'ALVO 1',det:cur+' '+fmt(a1,2)+'  /  +'+fmt(((a1/ent)-1)*100,1)+'%'});
   if(ent>0)niveis.push({px:ent,cor:isObs?'#38bdf8':'#fbbf24',glow:isObs?'rgba(56,189,248,0.45)':'rgba(251,191,36,0.45)',lbl:isObs?'GATILHO':'ENTRADA',det:cur+' '+fmt(ent,2),halo:true});
   if(st>0)niveis.push({px:st,cor:'#f97316',glow:'rgba(249,115,22,0.40)',lbl:'STOP',det:cur+' '+fmt(st,2)+'  /  '+fmt(((st/ent)-1)*100,1)+'%'});
  }else{
   if(a2>0)niveis.push({px:a2,cor:'#22c55e',glow:'rgba(34,197,94,0.35)',lbl:'STRIKE V',det:cur+' '+fmt(a2,2)});
   if(st>0)niveis.push({px:st,cor:'#38bdf8',glow:'rgba(56,189,248,0.35)',lbl:'BREAKEVEN',det:cur+' '+fmt(st,2)});
   if(ent>0)niveis.push({px:ent,cor:'#fbbf24',glow:'rgba(251,191,36,0.45)',lbl:'SPOT ENT.',det:cur+' '+fmt(ent,2),halo:true});
   if(a1>0&&a1!==ent)niveis.push({px:a1,cor:'#a78bfa',glow:'rgba(167,139,250,0.30)',lbl:'STRIKE C',det:cur+' '+fmt(a1,2)});
  }

  let lo=Math.min(...vis.map(c=>c.l),...niveis.map(n=>n.px));
  let hi=Math.max(...vis.map(c=>c.h),...niveis.map(n=>n.px));
  const span=Math.max(hi-lo,ent*0.04);
  lo-=span*0.10;hi+=span*0.12;

  const padL=44,padT=64,padB=44,padR=265,gapR=54;
  const plotW=W-padL-padR-gapR,plotH=H-padT-padB;
  const xOf=i=>padL+(i+0.5)*(plotW/vis.length);
  const yOf=p=>padT+(hi-p)/(hi-lo)*plotH;

  // Fundo grafite institucional
  ctx.fillStyle='#131722';
  ctx.fillRect(0,0,W,H);

  // Grade bem sutil
  ctx.strokeStyle='rgba(148,163,184,0.07)';
  ctx.lineWidth=1;
  for(let i=0;i<=5;i++){
   const y=padT+(plotH/5)*i;
   ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR+12,y);ctx.stroke();
  }
  for(let i=0;i<=6;i++){
   const x=padL+(plotW/6)*i;
   ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,H-padB);ctx.stroke();
  }

  // MM200 (discreta) e MM20 (suave)
  const drawMa=(period,color)=>{
   ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.beginPath();
   let started=false;
   const offset=candles.length-vis.length;
   for(let i=0;i<vis.length;i++){
    const idx=offset+i;
    if(idx+1<Math.min(period,20))continue;
    const win=candles.slice(Math.max(0,idx-period+1),idx+1);
    const avg=win.reduce((s,c)=>s+c.c,0)/win.length;
    const x=xOf(i),y=yOf(avg);
    if(!started){ctx.moveTo(x,y);started=true;}else ctx.lineTo(x,y);
   }
   ctx.stroke();
  };
  drawMa(200,'rgba(148,163,184,0.32)');
  drawMa(20,'rgba(56,189,248,0.42)');

  // Candles diários reais
  const cw=Math.max(3,Math.min(10,(plotW/vis.length)*0.62));
  for(let i=0;i<vis.length;i++){
   const c=vis[i],x=xOf(i),up=c.c>=c.o;
   const col=up?'#26a69a':'#ef5350';
   ctx.strokeStyle=col;ctx.lineWidth=1.4;
   ctx.beginPath();ctx.moveTo(x,yOf(c.h));ctx.lineTo(x,yOf(c.l));ctx.stroke();
   const yt=yOf(Math.max(c.o,c.c)),yb=yOf(Math.min(c.o,c.c));
   ctx.fillStyle=col;
   ctx.fillRect(x-cw/2,yt,cw,Math.max(1.5,yb-yt));
  }

  // Halo luminoso concêntrico posicionado ao lado direito do último candle (sem encobrir corpo/pavio)
  const lastX=xOf(vis.length-1);
  const haloX=lastX+26;
  const drawHalo=(cx,cy,cor,glow)=>{
   ctx.save();
   ctx.beginPath();ctx.arc(cx,cy,14,0,Math.PI*2);ctx.fillStyle=glow;ctx.fill();
   ctx.beginPath();ctx.arc(cx,cy,8,0,Math.PI*2);ctx.fillStyle=cor;ctx.globalAlpha=0.55;ctx.fill();
   ctx.beginPath();ctx.arc(cx,cy,4,0,Math.PI*2);ctx.fillStyle='#ffffff';ctx.globalAlpha=0.95;ctx.fill();
   ctx.restore();
  };

  // Anti-colisão vertical nos rótulos da direita
  const lineEndX=W-padR+10;
  const sorted=[...niveis].map(n=>({...n,y:yOf(n.px),lblY:yOf(n.px)})).sort((a,b)=>a.y-b.y);
  const minGap=34;
  for(let i=1;i<sorted.length;i++){
   if(sorted[i].lblY-sorted[i-1].lblY<minGap)sorted[i].lblY=sorted[i-1].lblY+minGap;
  }
  for(let i=sorted.length-2;i>=0;i--){
   if(sorted[i+1].lblY>H-padB-8){
    sorted[i+1].lblY=H-padB-8;
    if(sorted[i+1].lblY-sorted[i].lblY<minGap)sorted[i].lblY=sorted[i+1].lblY-minGap;
   }
  }

  for(const n of sorted){
   const startX=n.halo?(lastX+8):padL+plotW*0.35;
   ctx.save();
   ctx.strokeStyle=n.cor;ctx.lineWidth=2;
   if(isObs&&n.halo)ctx.setLineDash([7,5]);
   ctx.beginPath();ctx.moveTo(startX,n.y);ctx.lineTo(lineEndX,n.y);ctx.stroke();
   ctx.setLineDash([]);
   ctx.beginPath();ctx.arc(lineEndX,n.y,3.5,0,Math.PI*2);ctx.fillStyle=n.cor;ctx.fill();
   if(n.halo)drawHalo(haloX,n.y,n.cor,n.glow);
   ctx.font='700 12px system-ui, -apple-system, sans-serif';
   ctx.fillStyle=n.cor;
   ctx.fillText(n.lbl,lineEndX+12,n.lblY-2);
   ctx.font='600 13px system-ui, -apple-system, sans-serif';
   ctx.fillStyle='#e2e8f0';
   ctx.fillText(n.det,lineEndX+12,n.lblY+14);
   ctx.restore();
  }

  // Cabeçalho limpo no topo
  ctx.fillStyle='#f8fafc';
  ctx.font='700 20px system-ui, -apple-system, sans-serif';
  const mktLbl=payload.market==='US'?'EUA':payload.market==='CRYPTO'?'CRIPTO':'B3';
  const subTit=isOp?(payload.estrutura||'Opções'):isObs?('PULLBACK ARMADO · '+mktLbl+' · 1D'):('SWING TRADE · '+mktLbl+' · 1D');
  ctx.fillText(String(payload.ticker||'')+'  ·  '+subTit,padL,36);
  ctx.fillStyle='#94a3b8';
  ctx.font='500 13px system-ui, -apple-system, sans-serif';
  const metaR=isOp?((Array.isArray(payload.pernas)&&payload.pernas.length?'Perda máx. R$ '+fmt(payload.perdaMax,2):'Payoff '+fmt(payload.payoff,2)+'x')+' · Venc. '+String(payload.vencimento||'')):('Retorno '+fmt(payload.rr,1)+' vezes o risco · MM20 (azul) · MM200 (cinza)');
  ctx.fillText(metaR,W-padR-ctx.measureText(metaR).width+16,35);

  ctx.fillStyle='#64748b';
  ctx.font='500 11.5px system-ui, -apple-system, sans-serif';
  ctx.fillText('Diário de Trader · Mesa Quantitativa (ambiente simulado)',padL,H-16);

  return cv.toDataURL('image/png').replace(/^data:image\/png;base64,/,'');
 }catch{return null;}
}

/* v1292: contexto global para os motores de IA (regime + carteiras ativas). Só tickers, nada pessoal. */
function carteirasAtivasMotor(){
 const lista=(arr,f)=>(Array.isArray(arr)?arr:[]).filter(x=>x&&x.ticker&&(f?f(x):true)).map(x=>String(x.ticker).toUpperCase()).slice(0,40);
 return {
  mensal:lista(lsGet(K.MENSAL,null)?.posicoes),us:lista(lsGet(K.US,null)?.posicoes),
  fiis:lista(lsGet(K.FIIS,null)?.posicoes),etfs:lista(lsGet(K.ETFS,null)?.posicoes),
  swing:lista(lsGet(K.TEC,[]),x=>x.status==='ativa'),opcoes:lista(lsGet(K.OPCOES,[]),x=>x.status==='ativa')
 };
}
function contextoMotor(carteiraOrigem){
 const rg=lsGet(K.REGIME,null);
 return {
  regime:rg?{codigo:rg.codigo,rotulo:rg.rotulo,pctAcimaMM200:rg.pctAcimaMM200}:null,
  carteiras_ativas:carteirasAtivasMotor(),carteira_origem:carteiraOrigem,hoje:new Date().toISOString().slice(0,10)
 };
}
/** Dados do card para o motor da sub-aba (Áurea). Retorna {motor,dados} ou null. */
function dadosMotorCard(tk,tipo,sub){
 const r=dadosMotorCard0(tk,tipo,sub);
 if(!r)return null;
 // Só números e rótulos curtos vão ao Worker (limite de 10 KB por pedido); textos longos ficam no app.
 for(const k of ['explicacao','tese','confluencias','sparkline','ajustes','motivo','historico','pulso','explicacaoOriginal'])delete r.dados[k];
 return r;
}
function dadosMotorCard0(tk,tipo,sub){
 const T=String(tk||'').toUpperCase(),acha=arr=>(Array.isArray(arr)?arr:[]).find(x=>x&&String(x.ticker||'').toUpperCase()===T);
 if(tipo==='opcoes'){const o=acha(lsGet(K.OPCOES,[]).filter(x=>x.status==='ativa'))||acha(lsGet(K.OPCOES,[]));return o?{motor:'derivativos',dados:{...o,ctx:{...contextoMotor('opcoes'),evento:'entrada'}}}:null;}
 if(tipo==='tecnica'){
  const t=acha(lsGet(K.TEC,[]).filter(x=>x.status==='ativa'));
  if(t){const og=t.originais||{};return {motor:'tecnico',dados:{ticker:t.ticker,market:t.market,dir:t.dir,entrada:og.entrada,gatilho:og.gatilho,stop:og.stop,alvo1:og.alvos?.[0],alvo2:og.alvos?.[1],rr:og.rr,precoAtual:t.cotacaoAtual,setup:t.setup,saude5:t.saude5,mm200:t.mm200,ctx:{...contextoMotor('swing'),evento:'entrada'}}};}
  const o=acha(lsGet(K.OBS,[]));
  return o?{motor:'tecnico',dados:{...o,ctx:{...contextoMotor('swing'),evento:'observacao'}}}:null;
 }
 const ordem=sub==='us'?['us','mensal']:sub==='fiis'?['fiis']:sub==='etfs'?['etfs']:['mensal','us','fiis','etfs'];
 const chave={mensal:K.MENSAL,us:K.US,fiis:K.FIIS,etfs:K.ETFS};
 for(const c of ordem){
  const cart=lsGet(chave[c],null),p=acha(cart?.posicoes);
  if(!p)continue;
  const renda=c==='fiis'||c==='etfs';
  return {motor:renda?'renda_macro':'fundamentalista',dados:{...p,market:c==='us'?'US':'BR',classe:c==='fiis'?'FII':renda?'ETF':undefined,ntnb:c==='fiis'?cart?.ntnb:undefined,explicacao:undefined,motivo:undefined,ctx:contextoMotor(c)}};
 }
 return null;
}

/* v1293: os mesmos avisos que a IA é obrigada a dar aparecem no card (código calcula; regras iguais ao motor v1292). */
const SAUDE_MIN_EXCECAO=4.2;
function raizPapelMotor(t){const m=String(t||'').toUpperCase().match(/^([A-Z]{4})\d{1,2}$/);return m?m[1]:String(t||'').toUpperCase();}
const NOME_CART_MOTOR={mensal:'Carteira Mensal BR',us:'Ações EUA',fiis:'Carteira de FIIs',etfs:'Carteira All Weather (ETFs)',swing:'Swing Trade',opcoes:'Opções (Travas)'};
function avisosMesaCard(item,origem,ctx){
 const out=[],T=String(item?.ticker||'').toUpperCase(),rz=raizPapelMotor(T);
 if(origem==='opcoes'){
  const fonte=String(item.fonte||'');
  // v1501: estruturas com pernas têm código por perna (condor e borboleta não têm "strike comprado/vendido" único)
  const codigos=Array.isArray(item.pernas)&&item.pernas.length?item.pernas.every(p=>p&&p.cod):!!(item.codCompra&&item.codVenda);
  if(!codigos||/estimativa|te[oó]rico/i.test(fonte))out.push('Prêmio estimado por modelo; validar spread Bid/Ask na Grade do Profit antes da execução.');
  else if(!/ao vivo/i.test(fonte))out.push('Prêmios da Grade do Profit no último fechamento; conferir Bid/Ask no pregão antes da execução.');
 }
 const compra=origem==='opcoes'?item.direcao==='alta':item.dir!=='sell';
 if(ctx?.regime?.codigo==='defensivo'&&compra){
  const sd=N(item.saude5),mm=N(item.mm200),okS=sd!==null&&sd>=SAUDE_MIN_EXCECAO,okT=mm!==null&&mm>0;
  const pS='Saúde Fundamentalista '+(sd===null?'não calculada para este ativo':fmt(sd,1)+'/5')+(okS?' (≥ 4,2)':' (abaixo de 4,2)');
  const pT=mm===null?'posição frente à MM200 sem dado':'tendência primária '+(okT?'acima':'abaixo')+' da MM200 ('+(mm>=0?'+':'−')+fmt(Math.abs(mm),1)+'%)';
  out.push(okS&&okT?'Entrada autorizada contra o regime defensivo devido à '+pS+' e '+pT+'. Mão reduzida: 50% do risco padrão.'
   :'Exceção ao regime defensivo sem os dois critérios de proteção ('+pS+'; '+pT+'). Mão mínima: 25% do risco padrão, ou aguardar confirmação.');
 }
 const oc=[];
 for(const [k,lista] of Object.entries(ctx?.carteiras_ativas||{})){
  if(k===origem)continue;
  const hit=(lista||[]).find(x=>x===T||(rz.length===4&&raizPapelMotor(x)===rz));
  if(hit)oc.push(NOME_CART_MOTOR[k]+(hit===T?'':' ('+hit+', mesma empresa)'));
 }
 if(oc.length)out.push('Concentração de risco: '+T+' já está ativo em '+oc.join(' e ')+'; somar as exposições antes de dimensionar a mão.');
 return out;
}
function avisosMesaHtml(lista){
 return lista.length?'<div class="rtq-avisos" role="note" aria-label="Avisos da mesa" style="margin:6px 0 8px;display:grid;gap:4px">'+lista.map(a=>'<p class="rtq-meta"><span aria-hidden="true">⚠ </span>'+E(a)+'</p>').join('')+'</div>':'';
}

const _tgEmVoo=new Set();
async function tgEnviarEvento({id,tipo,payload,forcar=false}){
 if(!forcar&&(!tgAutoOn()||tgEhTeste()||tgJaEnviado(id)))return {ok:false,skip:true};
 // v1480: durante a remontagem do recomeço, entradas e rebalanceamentos ficam retidos (não vão ao grupo)
 if(!forcar&&(tipo==='entrada'||tipo==='rebalanceamento')&&recomecoSegurandoTelegram()){recomecoReter(id,tipo,payload);if(id)tgMarcarEnviado(id);return {ok:false,skip:true,retido:true};}
 if(id&&_tgEmVoo.has(id))return {ok:false,skip:true};
 if(typeof fetch!=='function')return {ok:false,skip:true};
 if(id){_tgEmVoo.add(id);if(!forcar)tgMarcarEnviado(id);}
 try{
  let pEnriq={...payload};
  if(tipo!=='rebalanceamento'&&!pEnriq.motorCtx)pEnriq.motorCtx=contextoMotor(payload?.categoria==='opcoes'?'opcoes':'swing');
  let pngBase64=null;
  if((tipo==='entrada'||tipo==='observacao')&&payload?.ticker){
   const isOp=payload.categoria==='opcoes';
   const isObs=tipo==='observacao';
   if(isObs)pEnriq.categoria='observacao';
   const {candles,tecnico}=await tgBuscarCandlesEAnalise(
    payload.ticker,payload.market||'BR',
    isOp?payload.spotEntrada:isObs?payload.rompimento:payload.entrada,
    isOp?payload.breakeven:payload.stop,
    isOp?payload.strikeCompra:payload.alvo1,
    isOp?payload.strikeVenda:payload.alvo2
   );
   if(tecnico)pEnriq.tecnico=tecnico;
   if(candles.length>=12)pngBase64=tgDesenharGraficoPng(pEnriq,candles);
  }
  const url=pngBase64?(TG_API+'/v1/telegram/foto'):(TG_API+'/v1/telegram/evento');
  const cur=CURR[pEnriq.market]||'R$';
  const caption=pngBase64
   ?(tipo==='observacao'
     ?('<b>🎯 Pullback '+(pEnriq.dir==='sell'?'de venda':'de compra')+' armado · '+E(pEnriq.ticker||'')+' ('+E(pEnriq.market||'BR')+')</b>\nAtual '+cur+' '+fmt(pEnriq.precoAtual)+' · Gatilho ('+(pEnriq.dir==='sell'?'mín.':'máx.')+' do candle) '+cur+' '+fmt(pEnriq.gatilho??pEnriq.rompimento)+' · Stop '+cur+' '+fmt(pEnriq.stop))
     :('<b>📊 '+E(pEnriq.ticker||'')+' · '+(pEnriq.categoria==='opcoes'?E(pEnriq.estrutura||'Opções'):'Swing Trade ('+E(pEnriq.market||'BR')+')')+'</b>\n'
      +(pEnriq.categoria==='opcoes'
        ?(Array.isArray(pEnriq.pernas)&&pEnriq.pernas.length
          ?('Spot '+cur+' '+fmt(pEnriq.spotEntrada)+' · '+(N(pEnriq.credito)>0?'Crédito '+cur+' '+fmt(pEnriq.credito):'Débito '+cur+' '+fmt(pEnriq.debito))+' · Perda máx. '+cur+' '+fmt(pEnriq.perdaMax)+' · Ganho máx. '+(pEnriq.ganhoIlimitado?'sem teto na alta':cur+' '+fmt(pEnriq.ganhoMax)))
          :('Spot '+cur+' '+fmt(pEnriq.spotEntrada)+' · Débito '+cur+' '+fmt(pEnriq.riscoMax)+' · Payoff '+fmt(pEnriq.payoff,2)+'x'))
        :('Entrada '+cur+' '+fmt(pEnriq.entrada)+' · Stop '+cur+' '+fmt(pEnriq.stop)+' · Alvo '+cur+' '+fmt(pEnriq.alvo2||pEnriq.alvo1)+' (retorno '+fmt(pEnriq.rr,1)+' vezes o risco)'))))
   :'';
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,tipo,payload:pEnriq,pngBase64,filename:'grafico-'+String(pEnriq.ticker||'ativo').toLowerCase()+'.png',caption,forcar})});
  const j=await r.json().catch(()=>({}));
  if(j?.ok&&id)tgMarcarEnviado(id);
  return j;
 }catch(e){return {ok:false,erro:String(e?.message||e)};}
 finally{if(id)_tgEmVoo.delete(id);}
}
async function tgEnviarPdf({id,filename,caption,pdfBase64,forcar=false}){
 if(!forcar&&(!tgAutoOn()||tgEhTeste()||tgJaEnviado(id)))return {ok:false,skip:true};
 if(id&&_tgEmVoo.has(id))return {ok:false,skip:true};
 if(typeof fetch!=='function'||!pdfBase64)return {ok:false,skip:true};
 if(id){_tgEmVoo.add(id);if(!forcar)tgMarcarEnviado(id);}
 try{
  const r=await fetch(TG_API+'/v1/telegram/pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,filename,caption,pdfBase64,forcar})});
  const j=await r.json().catch(()=>({}));
  if(j?.ok&&id)tgMarcarEnviado(id);
  return j;
 }catch(e){return {ok:false,erro:String(e?.message||e)};}
 finally{if(id)_tgEmVoo.delete(id);}
}
/* v1324: Sincroniza raízes B3 das carteiras com o Cloudflare Worker (1x/dia) para alertas CVM automáticos. */
function tgSyncWatchlistCvm(){
 if(tgEhTeste()||typeof fetch!=='function')return;
 const dia=new Date().toISOString().slice(0,10);
 try{if(localStorage.getItem('diario-tg-cvm-sync-v1324')===dia)return;}catch(_){}
 const set=new Set();
 const addTk=tk=>{const r=String(tk||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);if(/^[A-Z][A-Z0-9]{3}$/.test(r))set.add(r);};
 (lsGet(K.MENS,null)?.posicoes||[]).forEach(p=>addTk(p?.ticker));
 (lsGet(K.TEC,[])||[]).filter(t=>t?.status==='ativa'&&(t.market||'BR')==='BR').forEach(t=>addTk(t.ticker));
 try{(window.S?.carteira?.ativos||[]).forEach(a=>addTk(a?.tk||a?.ticker||a?.s));}catch(_){}
 const raizes=[...set].slice(0,35);
 if(!raizes.length)return;
 try{localStorage.setItem('diario-tg-cvm-sync-v1324',dia);}catch(_){}
 fetch(TG_API+'/v1/telegram/watchlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raizes})}).catch(()=>{});
}
/* v1324: Boletim de Fechamento da Mesa Quant (BR Top 12, EUA Top 10, Swing Trades abertos e Opções). */
async function tgEnviarBoletimCarteira(forcar=false){
 const mens=lsGet(K.MENS,null),us=lsGet(K.US,null),tecs=lsGet(K.TEC,[]),ops=lsGet(K.OPC,[]);
 const posM=mens?.posicoes||[],posUS=us?.posicoes||[];
 const retM=posM.length?R(posM.reduce((s,p)=>s+(N(p.retornoPct)||0),0)/posM.length,2):null;
 const retUS=posUS.length?R(posUS.reduce((s,p)=>s+(N(p.retornoPct)||0),0)/posUS.length,2):null;
 const topM=posM.length?[...posM].sort((a,b)=>(N(b.retornoPct)||0)-(N(a.retornoPct)||0))[0]:null;
 const topUS=posUS.length?[...posUS].sort((a,b)=>(N(b.retornoPct)||0)-(N(a.retornoPct)||0))[0]:null;
 const abertas=(tecs||[]).filter(t=>t?.status==='ativa').map(t=>{
  const o=t.originais||{},px=N(t.cotacaoAtual??o.entrada),dir=t.dir==='sell'?-1:1;
  const alvo=o.alvos?.[1]||o.alvos?.[0];
  const ret=px>0&&o.entrada>0?R(((px/o.entrada)-1)*100*dir,2):null;
  const distAlvo=px>0&&alvo>0?R(Math.abs(alvo-px)/px*100,1):null;
  const distStop=px>0&&o.stop>0?R(Math.abs(px-o.stop)/px*100,1):null;
  return {ticker:t.ticker,market:t.market||'BR',preco:px!=null?fmt(px,2):'—',retPct:ret,distAlvo,distStop};
 });
 const dia=new Date().toISOString().slice(0,10);
 return tgEnviarEvento({
  id:'boletim-quant-'+dia,tipo:'boletim_carteira',forcar,
  payload:{
   periodo:'Fechamento '+dia.split('-').reverse().join('/'),data:new Date().toISOString(),
   br:posM.length?{n:posM.length,retPct:retM,top:topM?topM.ticker+' ('+(N(topM.retornoPct)>=0?'+':'')+fmt(topM.retornoPct,1)+'%)':''}:null,
   us:posUS.length?{n:posUS.length,retPct:retUS,top:topUS?topUS.ticker+' ('+(N(topUS.retornoPct)>=0?'+':'')+fmt(topUS.retornoPct,1)+'%)':''}:null,
   swings:abertas,
   opcoesAtivas:(ops||[]).filter(o=>o?.status==='ativa').length
  }
 });
}
try{window.DiarioTelegramEvento=tgEnviarEvento;}catch(_){}
const normNota100=r=>{
 const raw=N(r?.score_quant_br??r?.score_quant_us??r?.raw?.score_quant_br??r?.raw?.score_quant_us);
 if(raw!==null)return raw<=5?raw*25:raw;
 const n=N(r?.nota);
 if(n===null)return null;
 return n<=5?n*25:n;
};
/* v1754: pilares da nota única. Só existem na linha brasileira certificada (DiarioDados.certificarLinha). */
const pilaresDaNota=r=>{const p=r?.raw?.pilares||(r?.pilares&&!Array.isArray(r.pilares)?r.pilares:null);return p&&p.qualidade!=null?p:null;};
const ehBanco=r=>{if(root.DiarioScreenersInteligencia?.financialSubtype)return root.DiarioScreenersInteligencia.financialSubtype(r)===true;return /financ|banc|segur|bank|insur/i.test(String(r?.setor||r?.sector||'')+' '+String(r?.segmento||''));};
const raizCodigo=tk=>{
 const s=String(tk||'').toUpperCase().trim();
 const m=s.match(/^([A-Z]{4})\d{1,2}[A-Z]?$/);
 if(m)return m[1];
 if(s==='GOOG'||s==='GOOGL')return 'GOOG';
 if(s==='FOXA'||s==='FOX')return 'FOX';
 if(s==='NWSA'||s==='NWS')return 'NWS';
 return s.replace(/[.\-][AB]$/,'');
};
const dedupPorRaiz=list=>{
 const byRoot=new Map();
 for(const item of (list||[])){
  const tk=String(item?.ticker||'').toUpperCase();
  if(!tk)continue;
  const rz=raizCodigo(tk);
  const prev=byRoot.get(rz);
  if(!prev){byRoot.set(rz,item);continue;}
  const liqA=N(item?.liquidez??item?.liquidez_diaria_brl??item?.liquidez_diaria_usd)||0;
  const liqB=N(prev?.liquidez??prev?.liquidez_diaria_brl??prev?.liquidez_diaria_usd)||0;
  const scA=N(item?.scoreMensal??item?.score)??0,scB=N(prev?.scoreMensal??prev?.score)??0;
  // Prefere a classe mais líquida (ex: PETR4 sobre PETR3, ITUB4 sobre ITUB3); empate vai para maior score
  if(liqA>liqB*1.05||(Math.abs(liqA-liqB)<=liqB*0.05&&scA>scB))byRoot.set(rz,item);
 }
 return [...byRoot.values()];
};
const OPCOES_LIQUIDAS=new Set(['PETR4','PETR3','VALE3','BBAS3','ITUB4','B3SA3','BBDC4','BBDC3','WEGE3','PRIO3','VBBR3','RENT3','ABEV3','GGBR4','GOAU4','EMBJ3','SBSP3','AXIA3','SUZB3','CSNA3','LREN3','RADL3','ITSA4','BBSE3','CMIG4','CPLE3','CSAN3','CYRE3','EQTL3','HAPV3','HYPE3','JBSS32','KLBN11','MGLU3','MBRF3','MULT3','NATU3','PSSA3','RAIL3','RDOR3','SANB11','TIMS3','TOTS3','UGPA3','USIM5','VIVT3','ASAI3','ENGI11','FLRY3','SAPR11','GMAT3','BOVA11','SMAL11','IVVB11','BRAV3','BEEF3','COGN3','CVCB3','BHIA3','AZUL3','IRBR3','YDUQ3','ECOR3','MOTV3','CPFE3','EGIE3','TAEE11','ISAE4','CMIN3','DXCO3','MRVE3','EZTC3','JHSF3','ALOS3','IGTI11','PCAR3','LWSA3','CASH3','INTB3','POMO4','AURE3','RAIZ4','SMTO3','SLCE3','TEND3','DIRR3','CURY3','VAMO3','MOVI3','AZZA3','CEAB3','VIVA3','CXSE3','BPAC11','BRAP4','CSMG3','ENEV3','ALPA4','RECV3','RAPT4','TUPY3','UNIP6','SMFT3','AURA33']);

function lsGet(k,def){try{const raw=localStorage.getItem(k);return raw?JSON.parse(raw):def}catch{return def}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}

/* ---------- v1287: PULLBACK COM GATILHO NA MÁXIMA DO ÚLTIMO CANDLE DA CORREÇÃO ----------
   Regra: tendência de alta no diário + impulso + correção fraca até a região (MM20 ou Fibo 38,2–61,8%).
   A entrada acontece no momento em que o preço rompe a máxima do candle anterior (sem esperar o fechamento).
   Stop logo abaixo do fundo da correção; alvo 1 no topo anterior; alvo 2 na projeção do impulso.
   Só arma se o alvo 2 pagar pelo menos 2 vezes o risco. Cálculo 100% determinístico no aparelho. */
const PB_CACHE_KEY='diario-pullback-setups-v1291';
const PB_RR_MIN=2;
const PB_TOL_GAP=0.01; // até 1% acima do gatilho conta como execução no gatilho; acima disso entra no preço atual
const pbMedia=(arr,ini,fim)=>{let s=0,n=0;for(let i=Math.max(0,ini);i<=fim;i++){const v=arr[i];if(Number.isFinite(v)){s+=v;n++;}}return n?s/n:null;};
const pbDataLocal=(ms,tz)=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));}catch{return new Date(ms).toISOString().slice(0,10);}};
const pbMinLocal=(ms,tz)=>{try{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return Number(p.hour)*60+Number(p.minute);}catch{return 0;}};
const pbTz=mkt=>String(mkt||'BR').toUpperCase()==='US'?'America/New_York':'America/Sao_Paulo';
const pbFechamentoMin=mkt=>String(mkt||'BR').toUpperCase()==='US'?16*60+15:18*60;
/** Remove o candle do dia ainda em formação (o gatilho sempre usa candle FECHADO). */
function candlesFechados(cs,mkt='BR',nowMs=Date.now()){
 const arr=(Array.isArray(cs)?cs:[]).filter(x=>x&&N(x.h)>0&&N(x.l)>0&&N(x.c)>0&&N(x.o)>0);
 if(!arr.length)return arr;
 const tz=pbTz(mkt),ult=arr[arr.length-1];
 if(Number.isFinite(N(ult.t))&&pbDataLocal(ult.t,tz)===pbDataLocal(nowMs,tz)&&pbMinLocal(nowMs,tz)<pbFechamentoMin(mkt))return arr.slice(0,-1);
 return arr;
}
/** Chave de referência do dia: muda 1x antes do pregão e 1x depois do fechamento (no máximo 2 buscas/dia por ativo). */
function pbRefDia(mkt='BR',nowMs=Date.now()){
 const tz=pbTz(mkt);
 return pbDataLocal(nowMs,tz)+'|'+(pbMinLocal(nowMs,tz)>=pbFechamentoMin(mkt)?'pos':'pre');
}
/**
 * Detecta pullback de compra em candles diários FECHADOS.
 * Retorna {ok:true,...plano} ou {ok:false,motivo}.
 */
function detectarPullbackCompra(csIn,opts={}){
 const cs=(Array.isArray(csIn)?csIn:[]).filter(x=>x&&N(x.h)>0&&N(x.l)>0&&N(x.c)>0);
 return pbDetectarNucleo(cs,{tick:N(opts.tick)||0.01,dir:'buy'});
}
/** v1291: pullback de VENDA — espelho exato da compra (repique fraco em tendência de baixa; gatilho na perda da mínima do candle anterior). */
function detectarPullbackVenda(csIn,opts={}){
 const cs=(Array.isArray(csIn)?csIn:[]).filter(x=>x&&N(x.h)>0&&N(x.l)>0&&N(x.c)>0);
 // Espelha os preços (máxima vira -mínima) e roda a mesma regra; depois desespelha o plano
 const esp=cs.map(x=>({t:x.t,o:-N(x.o||x.c),h:-x.l,l:-x.h,c:-x.c,v:x.v}));
 return pbDetectarNucleo(esp,{tick:N(opts.tick)||0.01,dir:'sell'});
}
/** Detecção de pullback (sempre no sentido "compra" sobre candles possivelmente espelhados). */
function pbDetectarNucleo(cs,{tick=0.01,dir='buy'}={}){
 const venda=dir==='sell',sg=venda?-1:1,real=v=>R(sg*v,2);
 const n=cs.length;
 if(n<60)return {ok:false,motivo:'historico_curto'};
 const H=cs.map(x=>x.h),L=cs.map(x=>x.l),C=cs.map(x=>x.c),V=cs.map(x=>N(x.v)||0);
 const last=n-1;
 const mm20=pbMedia(C,last-19,last),mm20Ant=pbMedia(C,last-24,last-5),mm50=pbMedia(C,last-49,last);
 const mm200=n>=200?pbMedia(C,last-199,last):null;
 let trS=0,trN=0;
 for(let i=Math.max(1,n-14);i<n;i++){trS+=Math.max(H[i]-L[i],Math.abs(H[i]-C[i-1]),Math.abs(L[i]-C[i-1]));trN++;}
 const atr=trN?trS/trN:null;
 if(!(atr>0))return {ok:false,motivo:'sem_atr'};
 // 1) Contexto: tendência a favor
 if(!(mm20>mm50&&mm20>mm20Ant))return {ok:false,motivo:venda?'sem_tendencia_baixa':'sem_tendencia_alta'};
 if(mm200!==null&&!(C[last]>mm200))return {ok:false,motivo:venda?'acima_mm200':'abaixo_mm200'};
 // 2) Extremo do impulso nos últimos 20 candles, com 2 a 12 candles de correção depois dele
 let topoIdx=last-19;
 for(let i=last-19;i<=last;i++)if(H[i]>=H[topoIdx])topoIdx=i;
 const barrasCorrecao=last-topoIdx;
 if(barrasCorrecao<2)return {ok:false,motivo:'sem_correcao'};
 if(barrasCorrecao>12)return {ok:false,motivo:'correcao_longa'};
 const topo=H[topoIdx];
 let fundoIdx=Math.max(0,topoIdx-20);
 for(let i=Math.max(0,topoIdx-20);i<=topoIdx;i++)if(L[i]<=L[fundoIdx])fundoIdx=i;
 const fundoImpulso=L[fundoIdx],impulso=topo-fundoImpulso;
 if(!(impulso>=2*atr))return {ok:false,motivo:'impulso_fraco'};
 let corrIdx=topoIdx+1;
 for(let i=topoIdx+1;i<=last;i++)if(L[i]<=L[corrIdx])corrIdx=i;
 const fundoCorrecao=L[corrIdx];
 const retr=(topo-fundoCorrecao)/impulso;
 if(retr<0.236)return {ok:false,motivo:'correcao_rasa'};
 if(retr>0.70)return {ok:false,motivo:'correcao_funda'};
 // 3) Correção fraca: candles menores OU volume menor que no impulso
 const ampArr=cs.map(x=>x.h-x.l);
 const ampImp=pbMedia(ampArr,fundoIdx+1,topoIdx),ampCor=pbMedia(ampArr,topoIdx+1,last);
 const volImp=pbMedia(V,fundoIdx+1,topoIdx),volCor=pbMedia(V,topoIdx+1,last);
 const candlesMenores=ampImp>0&&ampCor<=ampImp*1.05;
 const volumeMenor=volImp>0&&volCor>0&&volCor<volImp;
 if(!candlesMenores&&!volumeMenor)return {ok:false,motivo:'correcao_forte'};
 // 4) Local: fim da correção na MM20 ou na zona Fibo 38,2–61,8%
 const naMM20=fundoCorrecao<=mm20+0.5*atr&&fundoCorrecao>=mm20-1.0*atr;
 const naFibo=retr>=0.382&&retr<=0.618;
 if(!naMM20&&!naFibo)return {ok:false,motivo:'fora_da_regiao'};
 // 5) Gatilho na máxima (compra) / mínima (venda) do candle anterior; stop além do extremo da correção
 const ref=cs[last];
 const gatilhoE=ref.h+tick;
 const stopE=fundoCorrecao-Math.max(tick,0.1*atr);
 const risco=gatilhoE-stopE;
 if(!(risco>0))return {ok:false,motivo:'risco_invalido'};
 const gatilho=real(gatilhoE),stop=real(stopE);
 const riscoPct=Math.abs(gatilho-stop)/Math.abs(gatilho)*100;
 if(riscoPct>9)return {ok:false,motivo:'stop_largo'};
 if(riscoPct<0.8)return {ok:false,motivo:'stop_curto'};
 // 6) Alvos: extremo anterior (parcial) e projeção do impulso a partir do fim da correção (final)
 const alvo1E=topo,alvo2E=fundoCorrecao+impulso;
 if(!(alvo1E>gatilhoE))return {ok:false,motivo:venda?'gatilho_abaixo_do_fundo':'gatilho_acima_do_topo'};
 const rr=(alvo2E-gatilhoE)/risco;
 if(rr<PB_RR_MIN)return {ok:false,motivo:'alvo_nao_paga_2x',rr:R(rr,2)};
 const confluencias=[];
 if(naMM20)confluencias.push((venda?'Topo do repique':'Fundo da correção')+' na MM20 ('+fmt(Math.abs(mm20))+')');
 if(naFibo)confluencias.push('Retração de '+fmt(retr*100,1)+'% do '+(venda?'movimento de queda':'impulso')+' (zona Fibo 38,2–61,8%)');
 if(candlesMenores)confluencias.push(ampCor<ampImp?'Candles da correção '+fmt((1-ampCor/ampImp)*100,0)+'% menores que no impulso':'Correção sem candles maiores que os do impulso');
 if(volumeMenor)confluencias.push('Volume da correção '+fmt((1-volCor/volImp)*100,0)+'% abaixo do impulso');
 if(mm200!==null)confluencias.push((venda?'Abaixo':'Acima')+' da MM200 ('+(venda?'−':'+')+fmt(Math.abs((C[last]/mm200-1)*100),1)+'%)');
 const refReal=venda?{t:N(ref.t),o:real(ref.o),h:real(ref.l),l:real(ref.h),c:real(ref.c)}:{t:N(ref.t),o:R(ref.o,2),h:R(ref.h,2),l:R(ref.l,2),c:R(ref.c,2)};
 return {
  ok:true,tipoSetup:'pullback',variante:'swing_estruturado_mm20',dir,
  gatilho,stop,alvo1:real(alvo1E),alvo2:real(alvo2E),rr:R(rr,2),riscoPct:R(riscoPct,1),
  // Em venda: "topo" = fundo anterior (extremo do impulso de queda) e "fundoCorrecao" = topo do repique
  topo:real(topo),fundoImpulso:real(fundoImpulso),fundoCorrecao:real(fundoCorrecao),
  retracaoPct:R(retr*100,1),barrasCorrecao,atr14:R(atr,2),mm20:real(mm20),mm50:real(mm50),mm200:mm200!==null?real(mm200):null,
  candleRef:refReal,
  confluencias
 };
}
/** Plano de entrada quando o preço vivo chega no gatilho. Entrada atrasada (alvo < 2x o risco) é descartada. */
function executarGatilhoPullback(setup,px){
 const p=N(px);
 if(!setup||!(p>0))return {status:'aguardando'};
 const venda=setup.dir==='sell',sg=venda?-1:1;
 if((p-setup.stop)*sg<=0)return {status:'invalidado',motivo:(venda?'Passou do topo do repique':'Perdeu o fundo da correção')+' ('+fmt(setup.stop)+') antes do gatilho'};
 if((p-setup.gatilho)*sg<0)return {status:'aguardando'};
 const entrada=Math.abs(p-setup.gatilho)<=setup.gatilho*PB_TOL_GAP?setup.gatilho:R(p,2);
 const risco=(entrada-setup.stop)*sg;
 const rr=risco>0?((setup.alvo2-entrada)*sg)/risco:0;
 if(rr<PB_RR_MIN)return {status:'atrasado',motivo:'Preço passou do gatilho e o alvo deixou de pagar 2 vezes o risco ('+fmt(rr,2)+'x)',rr:R(rr,2)};
 return {status:'executar',entrada,rr:R(rr,2)};
}
/* v1478: preço VIVO para a Mesa executar e marcar operações simuladas.
   Antes, o gatilho do swing, o stop/alvo das teses ativas, os setups manuais e as travas de opções usavam o
   preço das linhas do screener (preco_referencia do snapshot do Cloudflare, que é o fechamento de um pregão
   anterior). GOAU4 "entrou" em 11,39 com o snapshot em 11,44 e o preço real em 11,17 (máxima do dia 11,24).
   Agora só vale a cotação ao vivo (DiarioPreco: Profit fresco primeiro, depois a mesma leitura da barra e a
   rota /v1/cotacoes-ativos), com horário conhecido e recente. Sem preço vivo, a Mesa não executa nem marca. */
const PRECO_VIVO_MAX_MS=20*60000;     // pregão aberto: negócio de no máximo 20 min
const PRECO_FECHADO_MAX_MS=4*864e5;   // bolsa fechada (só marcação/estimativa): último preço de até 4 dias
function precoVivoMesa(tk,mkt='BR',nowMs=Date.now(),opts={}){
 const k=String(tk||'').toUpperCase();
 if(!k)return null;
 const ext=opts&&opts.precoVivo;
 if(ext){
  try{
   const q=typeof ext==='function'?ext(k,mkt,nowMs):(ext instanceof Map?ext.get(k):ext[k]);
   const px=N(q&&typeof q==='object'?q.px:q);
   return px>0?{px:R(px,2),src:(q&&q.src)||'teste',at:(q&&q.at)||new Date(nowMs).toISOString()}:null;
  }catch{return null;}
 }
 const maxIdade=opts&&opts.bolsaFechada?PRECO_FECHADO_MAX_MS:PRECO_VIVO_MAX_MS;
 const okHora=at=>{const h=Date.parse(at||'');return Number.isFinite(h)&&h<=nowMs+60000&&nowMs-h<=maxIdade;};
 try{
  const DP=typeof window!=='undefined'&&window.DiarioPreco?window.DiarioPreco:root.DiarioPreco;
  if(DP&&typeof DP.get==='function'&&!/USDT$|-USD$/.test(k)){
   const q=DP.get(k,String(mkt||'BR').toUpperCase(),nowMs); // também registra o ativo para a próxima busca da rota
   if(q&&N(q.px)>0&&okHora(q.at))return {px:R(N(q.px),2),src:q.src||q.fonte||'',at:q.at};
  }
 }catch{}
 try{
  const cq=typeof CQ!=='undefined'&&CQ?CQ:root.CQ;
  const p=cq?.pf?.[k],at=p?.at||p?.horarioPreco||p?.em||p?.dado_em;
  if(p&&N(p.px)>0&&okHora(at))return {px:R(N(p.px),2),src:'Profit',at};
 }catch{}
 return null;
}
/** Mapa {get(tk)} com preço vivo (memoizado por varredura). */
function mapaPrecoVivo(mkt,nowMs,opts={}){
 const memo=new Map();
 return {get(tk){const k=String(tk||'').toUpperCase();if(!memo.has(k))memo.set(k,precoVivoMesa(k,mkt,nowMs,opts));const q=memo.get(k);return q?q.px:null;},info(tk){this.get(tk);return memo.get(String(tk||'').toUpperCase())||null;}};
}
function pbCacheLer(){const c=lsGet(PB_CACHE_KEY,{});return c&&typeof c==='object'?c:{};}
function pbCacheSetup(tk,mkt,nowMs=Date.now()){
 const c=pbCacheLer()[String(tk).toUpperCase()+'|'+mkt];
 return c&&c.ref===pbRefDia(mkt,nowMs)?c:null;
}
const __pbEmVoo=new Set();
/** Busca candles diários (Cloudflare, cache de borda) só dos candidatos sem setup do dia; nunca usa o Supabase. */
async function prepararPullbacks(tickers,mkt='BR',aoTerminar){
 if(typeof fetch!=='function')return 0;
 const ref=pbRefDia(mkt);
 const fila=[...new Set((tickers||[]).map(t=>String(t||'').toUpperCase()).filter(Boolean))]
  .filter(tk=>!__pbEmVoo.has(tk+'|'+mkt)&&!pbCacheSetup(tk,mkt));
 if(!fila.length)return 0;
 fila.forEach(tk=>__pbEmVoo.add(tk+'|'+mkt));
 let novos=0;
 try{
  for(const tk of fila){
   try{
    const r=await fetch(TG_API+'/v1/telegram/candles?tk='+encodeURIComponent(tk)+'&mkt='+encodeURIComponent(mkt));
    const j=await r.json().catch(()=>null);
    const cs=candlesFechados(Array.isArray(j?.candles)?j.candles:[],mkt);
    if(cs.length<60)continue;
    const setup=detectarPullbackCompra(cs);
    const setupVenda=detectarPullbackVenda(cs);
    const cache=pbCacheLer();
    // v1501: guarda também a vol. realizada de 20 pregões (precifica as estruturas de opções sem nova busca)
    const hv20=volOpcMod()?.hv?.(cs.map(c=>N(c.c)).filter(x=>x>0));
    cache[tk+'|'+mkt]={ref,em:new Date().toISOString(),setup,setupVenda,hv20:hv20>0?R(hv20,4):null};
    const ks=Object.keys(cache);
    if(ks.length>60)ks.sort((a,b)=>String(cache[a].em).localeCompare(String(cache[b].em))).slice(0,ks.length-60).forEach(k=>delete cache[k]);
    lsSet(PB_CACHE_KEY,cache);
    novos++;
   }catch{}
  }
 }finally{fila.forEach(tk=>__pbEmVoo.delete(tk+'|'+mkt));}
 if(novos&&typeof aoTerminar==='function'){try{aoTerminar();}catch{}}
 return novos;
}

let __ultCloudSave=0;
function hidratarNuvemMesa(){
 try{
  const S=root.S;if(!S||!S.ax||!S.ax.mesaQuant)return false;
  const mq=S.ax.mesaQuant;
  // v1480: depois do recomeço, a cópia antiga da nuvem não volta a encher as carteiras zeradas.
  if(recomecoEstado()?.feitoEm&&mq.recomeco!==RECOMECO_ID)return false;
  const locM=lsGet(K.MENSAL,null);
  const tsNuv=Date.parse(mq.atualizadoEm||0)||0;
  const tsLoc=Date.parse(locM?.atualizadaEm||0)||0;
  if(tsNuv>tsLoc&&mq.mensal&&Array.isArray(mq.mensal.posicoes)){
   lsSet(K.MENSAL,mq.mensal);
   if(Array.isArray(mq.opcoes))lsSet(K.OPCOES,mq.opcoes);
   if(mq.fiis&&Array.isArray(mq.fiis.posicoes))lsSet(K.FIIS,mq.fiis);
   if(mq.etfs&&Array.isArray(mq.etfs.posicoes))lsSet(K.ETFS,mq.etfs);
   if(mq.us&&Array.isArray(mq.us.posicoes))lsSet(K.US,mq.us);
   if(mq.regime)lsSet(K.REGIME,mq.regime);
   return true;
  }
 }catch{}
 return false;
}
function salvarNuvemMesa(forcar=false){
 try{
  const S=root.S;if(!S)return;
  const now=Date.now();
  if(!forcar&&now-__ultCloudSave<20000)return;
  __ultCloudSave=now;
  S.ax=S.ax||{};
  S.ax.mesaQuant={
   atualizadoEm:new Date().toISOString(),
   recomeco:recomecoEstado()?.feitoEm?RECOMECO_ID:undefined,
   mensal:lsGet(K.MENSAL,null),
   opcoes:(lsGet(K.OPCOES,[])||[]).slice(0,40),
   fiis:lsGet(K.FIIS,null),
   etfs:lsGet(K.ETFS,null),
   us:lsGet(K.US,null),
   regime:lsGet(K.REGIME,null)
  };
  if(typeof root.save==='function')root.save();
 }catch{}
}

/* ---------- v1480: RECOMEÇO DAS CARTEIRAS DO RESEARCH (UMA VEZ POR APARELHO) ----------
 * Pedido do Luciano em 11/12/2026: zerar todas as carteiras modelo e as entradas simuladas da Mesa
 * Quantitativa e recomeçar com o preço de agora, mantendo todas as configurações.
 * 1) Guarda uma cópia das chaves apagadas no aparelho (botão Baixar cópia na Visão Geral) e nos
 *    arquivos privados do Cloudflare (bucket backups). Nada vai para o Supabase.
 * 2) Só apaga depois que a cópia ficou guardada em algum lugar.
 * 3) A cópia antiga da nuvem (S.ax.mesaQuant sem a marca do recomeço) deixa de valer.
 * 4) Segura no Telegram os avisos de entrada e de rebalanceamento da remontagem até a primeira
 *    rodada com pregão aberto no Brasil e nos EUA (no máximo 5 dias); guarda a lista do que segurou. */
const RECOMECO_ID='recomeco-mesa-20261211';
const RECOMECO_KEY='diario-recomeco-mesa-v1480';
const RECOMECO_BKP_KEY='diario-recomeco-copia-v1480';
const RECOMECO_PAPER_KEY='diario-paper-trades-v1';
const RECOMECO_SEGURA_MS=5*864e5;
const RECOMECO_CHAVES=()=>[K.TEC,K.FUND,K.DUPLA,K.FWD,K.MEM,K.EV,K.MENSAL,K.OPCOES,K.FIIS,K.ETFS,K.US,K.MANUAL,RECOMECO_PAPER_KEY];
let __recomecoNuvem=null;
function recomecoEstado(){const m=lsGet(RECOMECO_KEY,null);return m&&m.id===RECOMECO_ID?m:null;}
function recomecoMesa(agora=Date.now(),{ignorarTeste=false}={}){
 // Fora do app publicado (localhost, ?demo=1, testes) não apaga nada.
 if(!ignorarTeste&&tgEhTeste())return {feito:false,teste:true};
 const feito=recomecoEstado();
 if(feito&&feito.feitoEm)return {feito:true,ja:true,estado:feito};
 let lsRef;try{lsRef=root.localStorage||localStorage;}catch{return {feito:false,erro:'sem_armazenamento'};}
 const chaves={};let tem=false;
 for(const k of RECOMECO_CHAVES()){const raw=lsRef.getItem(k);if(raw!=null){chaves[k]=raw;tem=true;}}
 const patr=lsGet(K.PATR,null);
 const iso=new Date(agora).toISOString();
 const base={id:RECOMECO_ID,versao:1480,criadoEm:feito?.criadoEm||iso};
 if(!tem){
  const est={...base,feitoEm:iso,copia:'sem_dados',br:false,us:false,retidos:[]};
  lsSet(RECOMECO_KEY,est);recomecoReiniciarPatrimonio(patr,iso);
  return {feito:true,estado:est};
 }
 const copia=JSON.stringify({id:RECOMECO_ID,criadoEm:iso,origem:'Research › Carteiras (Mesa Quant)',patrimonioInicio:patr?.inicio||null,chaves});
 let local=false;
 try{lsRef.setItem(RECOMECO_BKP_KEY,copia);local=lsRef.getItem(RECOMECO_BKP_KEY)===copia;}catch{local=false;}
 const nuvemOk=feito?.nuvem==='ok';
 if(!local&&!nuvemOk){
  // Sem espaço no aparelho: só apaga depois que a cópia chegar ao Cloudflare.
  if(!feito)lsSet(RECOMECO_KEY,{...base,nuvem:'pendente'});
  recomecoEnviarNuvem(copia,true);
  return {feito:false,aguardandoCopia:true};
 }
 for(const k of Object.keys(chaves)){try{lsRef.removeItem(k);}catch{}}
 const est={...base,feitoEm:iso,copia:local?'aparelho':'nuvem',nuvem:nuvemOk?'ok':'pendente',chavesApagadas:Object.keys(chaves).length,br:false,us:false,retidos:[]};
 lsSet(RECOMECO_KEY,est);
 recomecoReiniciarPatrimonio(patr,iso);
 if(!nuvemOk)recomecoEnviarNuvem(copia,false);
 return {feito:true,estado:est};
}
/** O patrimônio (valor, aporte e divisão) fica; só o início volta para hoje, para a renda fixa contar do recomeço. */
function recomecoReiniciarPatrimonio(patr,iso){
 if(!patr||typeof patr!=='object')return;
 lsSet(K.PATR,{...patr,inicio:String(iso).slice(0,10)});
}
function recomecoEnviarNuvem(copia,apagarDepois){
 if(__recomecoNuvem)return __recomecoNuvem;
 const api=root.DiarioArquivos;
 let uid=null,token=null;
 try{uid=typeof SESS!=='undefined'?SESS?.uid:null;token=typeof SESS!=='undefined'?SESS?.at:null;}catch{}
 if(!api||typeof api.put!=='function'||!uid||!token||typeof Blob==='undefined')return null;
 const chave=uid+'/research-carteiras-antes-do-recomeco-'+RECOMECO_ID.slice(-8)+'-'+Date.now()+'.json';
 __recomecoNuvem=api.put('backups',chave,new Blob([copia],{type:'application/json'}),token)
  .then(()=>{const m=recomecoEstado()||{id:RECOMECO_ID};lsSet(RECOMECO_KEY,{...m,nuvem:'ok',nuvemEm:new Date().toISOString()});if(apagarDepois)recomecoMesa();return true;})
  .catch(e=>{const m=recomecoEstado()||{id:RECOMECO_ID};lsSet(RECOMECO_KEY,{...m,nuvem:'erro',nuvemErro:String(e?.message||e).slice(0,120)});return false;})
  .finally(()=>{__recomecoNuvem=null;});
 return __recomecoNuvem;
}
/** Avisos de entrada/rebalanceamento ficam retidos até a 1ª rodada com pregão aberto no BR e nos EUA (máx. 5 dias). */
function recomecoSegurandoTelegram(agora=Date.now()){
 const m=recomecoEstado();
 if(!m||!m.feitoEm||(m.br&&m.us))return false;
 return agora-Date.parse(m.feitoEm)<RECOMECO_SEGURA_MS;
}
function recomecoReter(id,tipo,payload){
 const m=recomecoEstado();if(!m)return;
 const lista=Array.isArray(m.retidos)?m.retidos:[];
 if(id&&lista.some(x=>x.id===id))return;
 lista.push({id:id||null,tipo,ticker:payload?.ticker||null,categoria:payload?.categoria||null,carteira:payload?.carteira||null,em:new Date().toISOString()});
 lsSet(RECOMECO_KEY,{...m,retidos:lista.slice(-200)});
}
function recomecoMarcarRodada(mkt){
 const m=recomecoEstado();if(!m||!m.feitoEm||m[mkt])return;
 lsSet(RECOMECO_KEY,{...m,[mkt]:new Date().toISOString()});
}
function recomecoBaixarCopia(){
 try{
  const raw=localStorage.getItem(RECOMECO_BKP_KEY);if(!raw)return false;
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='research-carteiras-antes-do-recomeco.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
  return true;
 }catch{return false;}
}
function renderAvisoRecomeco(){
 const m=recomecoEstado();if(!m||!m.feitoEm)return '';
 const dia=String(m.feitoEm).slice(0,10).split('-').reverse().join('/');
 let temLocal=false;try{temLocal=!!localStorage.getItem(RECOMECO_BKP_KEY);}catch{}
 const onde=m.copia==='sem_dados'?'Este aparelho não tinha carteiras antigas.':
  'Cópia das carteiras antigas guardada'+(temLocal?' neste aparelho':'')+(m.nuvem==='ok'?(temLocal?' e no Cloudflare':' no Cloudflare'):'')+'.';
 const ret=Array.isArray(m.retidos)?m.retidos.length:0;
 return '<p class="rtq-meta" role="note" style="margin:4px 0 8px">Carteiras recomeçadas em '+E(dia)+' com o preço do momento. '+E(onde)+
  (recomecoSegurandoTelegram()?' Os avisos de entrada da remontagem estão retidos no Telegram'+(ret?' ('+ret+' até agora)':'')+'.':'')+
  (temLocal?' <button type="button" class="btn s" data-rtq-recomeco-baixar>Baixar cópia</button>':'')+'</p>';
}
/** v1480: posição nova fica com o preço vivo do momento (Profit primeiro, depois TradingView/Yahoo/Finnhub).
 * Se na montagem só havia o preço do screener, a entrada é acertada uma única vez quando o preço vivo chegar,
 * desde que a posição tenha menos de 2 horas. Depois disso fica a do screener, marcada como tal. */
function ancorarEntradasVivas(chave,mk,agora=Date.now()){
 const c=lsGet(chave,null);
 if(!c||!Array.isArray(c.posicoes)||!c.posicoes.length)return c;
 let mudou=false;
 for(const p of c.posicoes){
  if(!p||p.entradaFonte||!p.ticker)continue;
  const t0=Date.parse(p.entradaEm||'');
  if(!Number.isFinite(t0))continue;
  if(agora-t0>2*36e5){
   // Posições antigas (de antes desta regra) ficam como estão; só as novas ganham a marca.
   if(recomecoEstado()?.feitoEm&&t0>=Date.parse(recomecoEstado().feitoEm)){p.entradaFonte='screener';mudou=true;}
   continue;
  }
  // Mesma régua da v1478: Profit fresco primeiro; no pregão, negócio de até 20 min; bolsa fechada, o último preço.
  let aberto=true;try{aberto=janelaExecucaoAberta(mk==='US'?'US':'BR',agora,true);}catch{}
  const v=precoVivoMesa(p.ticker,mk,agora,{bolsaFechada:!aberto});
  if(!v||!(N(v.px)>0))continue;
  p.precoEntrada=R(v.px,2);p.precoAtual=R(v.px,2);p.entradaFonte=v.src||'vivo';
  p.retornoPct=0;if('retornoTotalPct' in p)p.retornoTotalPct=0;if('dyCarryPct' in p)p.dyCarryPct=0;
  mudou=true;
 }
 if(mudou)lsSet(chave,c);
 return c;
}

function strategyIdOf(r,x,dir){
 if(!x||typeof x!=='object'||!x.valid)return null;
 const ev=root.DiarioTecnicoEngine?.evaluateStrategySignal;
 const ok=(id)=>ev?ev(id,x,{dir}).matched:false;
 if(ev){
  for(const id of ['minervini','fibo','pisani','elliott','pocket','oneil','stormer-trap','stormer','lemos','pring','tchacabum','squeeze','pisani_rompimento']){
   if(ok(id))return id;
  }
  return null;
 }
 if(x.minervini?.score===8&&x.vcp===true&&x.vcpDetail?.squat!==true)return 'minervini';
 if(x.fib?.zone&&x.turn?.confirmed&&x.turn?.cisd)return 'fibo';
 if(x.pisani?.breakout&&x.metrics?.obvConfirmed&&x.pisani?.pullback)return 'pisani';
 if(x.elliott?.valid&&x.metrics?.obvConfirmed)return 'elliott';
 if(dir==='buy'&&x.institutional?.pocket?.armed)return 'pocket';
 if(dir==='buy'&&x.institutional?.canSlim?.fullConfirmed&&(x.institutional?.cupHandle?.armed||x.institutional?.flatBase?.armed||x.institutional?.doubleBottom?.armed))return 'oneil';
 if(x.institutional?.stormer?.trap?.armed)return 'stormer-trap';
 if(x.institutional?.stormer?.setup91?.armed||x.institutional?.stormer?.setup92?.armed||x.institutional?.stormer?.setup93?.armed||x.institutional?.stormer?.pfr?.armed)return 'stormer';
 if(x.institutional?.lemos?.ema921?.armed||x.institutional?.lemos?.reversal123?.armed)return 'lemos';
 if(x.institutional?.pring?.armed)return 'pring';
 if(x.institutional?.tchacabum?.armed)return 'tchacabum';
 if(x.bollinger?.squeeze||x.bollinger?.breakout)return 'squeeze';
 if(x.pisani?.breakout&&x.metrics?.obvConfirmed)return 'pisani_rompimento';
 return null;
}

function confluencesOf(x){
 const c=[];
 if(x.metrics?.obvConfirmed)c.push(x.metrics.obvSignal||'OBV confirmado');
 if(x.metrics?.mtf===true)c.push('MTF alinhado');
 if(x.fib?.cluster)c.push('Cluster Fibonacci');
 if(x.fib?.zone)c.push('Zona de retração');
 if(x.vcp)c.push('VCP');
 if(x.minervini?.score>=7)c.push('Minervini '+x.minervini.score+'/8');
 if(x.turn?.confirmed)c.push('RMC confirmado');
 if(x.metrics?.rvol>=1.3)c.push('RVOL '+fmt(x.metrics.rvol,2)+'x');
 return c;
}

function pushAureaEvent(ev){
 const list=lsGet(K.EV,[]);
 const key=ev.tipo+'|'+ev.ticker+'|'+String(ev.teseId||'');
 if(list.some(x=>x.key===key&&Date.now()-Date.parse(x.em||0)<12*3600000))return;
 list.unshift({...ev,key,id:'ev-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),em:new Date().toISOString()});
 lsSet(K.EV,list.slice(0,120));
}

/* ---------- ETAPA 3: TESES TÉCNICAS AUTOMÁTICAS + ETAPA 9: MEMÓRIA + ETAPA 6: FORWARD ---------- */
function syncFromTechnicalScan(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0,memoria:0};
 try{guardarSinaisTecnico(rows,opts);}catch{}
 const tf=String(opts.tf||'1d'),agora=new Date().toISOString();
 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]);
 let criadas=0,memoria=0;

 for(const r of rows){
  const mkt=String(r.market||opts.market||'BR').toUpperCase();
  for(const [dir,x] of [['buy',r.buy],['sell',r.sell]]){
   if(!x?.valid||!x.plan)continue;
   const pl=x.plan,rr=N(pl.rr),entry=N(pl.entry),stop=N(pl.stop),t1=N(pl.target1),t2=N(pl.target2a)||N(pl.target2);
   const strat=strategyIdOf(r,x,dir);
   const stratLabel=strat||'nao_identificada';
   const okPrices=entry>0&&stop>0&&t1>0&&(dir==='buy'?stop<entry&&t1>entry:stop>entry&&t1<entry);
   const confirmado=Boolean(strat&&x.eligible&&x.closedValidated&&x.barCount>=250&&(x.flags||[]).length===0&&okPrices&&rr!==null&&rr>=1.5);

   if(!confirmado){
    // Etapa 9: Memória de Oportunidades (separada das operações simuladas)
    const interessante=Boolean(x.radars?.falsoRompimento||x.radars?.preRompimento||x.radars?.obvAntecipador||(N(x.score)>=6.0));
    if(interessante){
     const mKey=r.ticker+'|'+stratLabel+'|'+dir+'|'+tf+'|'+agora.slice(0,10);
     if(!mems.some(m=>m.dedup===mKey)){
      const motivo=x.radars?.falsoRompimento?'Falso rompimento / armadilha'
       :(x.flags||[]).length?'Filtro: '+x.flags.join(', ')
       :!strat?'Sem estratégia canônica identificada'
       :rr===null||rr<1.5?'Retorno abaixo do mínimo (1,5 vez o risco)'
       :'Sinal incompleto / aguardando confirmação';
      mems.unshift({
       id:'mem-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),
       dedup:mKey,ticker:r.ticker,market:mkt,tf,estrategia:stratLabel,dir,
       motivoDescarte:motivo,nota:R(x.score,1),cotacaoDescarte:R(x.price,2),
       cotacaoAtual:R(x.price,2),variacaoPct:0,registradaEm:agora
      });
      memoria++;
     }
    }
    continue;
   }

   // v1507: fora do pregão daquele mercado não nasce entrada (cripto segue 24h).
   if(pregaoFechadoParaSinal(mkt))continue;
   // Deduplicação estrita por ativo + estratégia + direção + setup enquanto ativa
   const dedupKey=r.ticker+'|'+strat+'|'+dir+'|'+tf;
   if(tecs.some(t=>t.dedup===dedupKey&&t.status==='ativa'))continue;

   const validadeDias=tf==='1d'?20:tf==='1h'?5:2;
   const expiraEm=new Date(Date.now()+validadeDias*86400000).toISOString();
   const costBps=COST_BPS[mkt]||28,slipBps=SLIP_BPS[mkt]||12;
   const slipFactor=1+(dir==='buy'?1:-1)*(slipBps/10000);
   const entradaSimulada=R(entry*slipFactor,2);
   const id='tec-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
   const tese={
    id,tipo:'tecnica',dedup:dedupKey,status:'ativa',simulada:true,
    ticker:r.ticker,market:mkt,tf,estrategia:strat,dir,
    criadaEm:agora,expiraEm,validadeDias,
    cotacaoConfirmacao:R(x.price,2),cotacaoAtual:R(x.price,2),
    // Parâmetros originais IMUTÁVEIS
    originais:Object.freeze({
     entrada:entradaSimulada,gatilho:entry,stop,
     alvos:[t1,t2,N(pl.targetFinal)].filter(v=>v!==null),
     rr:R(rr,2),nota:R(x.score,1),costBps,slipBps
    }),
    confluencias:confluencesOf(x),
    estrutura:x.structure?.dow?.trend||x.elliott?.label||'Estrutura confirmada',
    sparkline:Array.isArray(x.sparkline)?x.sparkline.slice(-30):[],
    ajustes:[],// Qualquer ajuste futuro registrado separadamente
    mfeR:0,maeR:0,resultadoR:null,motivoEncerramento:null,encerradaEm:null
   };
   tecs.unshift(tese);
   // Etapa 6: Registra imediatamente no Forward Test prospectivo (imutável)
   fwds.unshift({
    id:'fwd-'+id,teseId:id,ticker:r.ticker,market:mkt,tf,estrategia:strat,dir,
    regime:x.structure?.dow?.trend||'indefinido',
    abertaEm:agora,encerradaEm:null,status:'aberta',
    entrada:entradaSimulada,stop,alvo:t2||t1,costBps,slipBps,
    mfeR:0,maeR:0,resultadoR:null,saida:null,motivo:null,duracaoDias:0
   });
   pushAureaEvent({
    tipo:'confirmacao_entrada',ticker:r.ticker,teseId:id,
    titulo:'Entrada confirmada ('+(dir==='buy'?'Compra':'Venda')+') · '+r.ticker,
    detalhe:'Estratégia '+strat+' em '+tf+' com nota '+fmt(x.score,1)+'/10 e retorno de '+fmt(rr,1)+' vezes o risco.'
   });
   criadas++;
  }
 }

 lsSet(K.TEC,tecs.slice(0,250));
 lsSet(K.FWD,fwds.slice(0,400));
 lsSet(K.MEM,mems.slice(0,300));
 return {criadas,memoria};
}

/* Monitora teses técnicas + Forward Test + Memória contra candles/cotações (stop-first em conflito) */
function monitorWithQuote(ticker,quote){
 const px=N(quote?.c??quote?.px??quote);
 if(!(px>0))return;
 const hi=N(quote?.h)??px,lo=N(quote?.l)??px,op=N(quote?.o)??px;
 const tk=String(ticker||'').toUpperCase(),agoraMs=Date.now(),agora=new Date(agoraMs).toISOString();

 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]),mems=lsGet(K.MEM,[]);
 let chT=false,chF=false,chM=false;

 for(const t of tecs){
  if(t.ticker!==tk||t.status!=='ativa')continue;
  t.cotacaoAtual=R(px,2);chT=true;
  const o=t.originais,dir=t.dir==='buy'?1:-1;
  const risk=Math.abs(o.entrada-o.stop)+(o.entrada*(o.costBps||28)/10000);
  if(!(risk>0))continue;
  const fav=(dir===1?(hi-o.entrada):(o.entrada-lo))/risk;
  const adv=(dir===1?(o.entrada-lo):(hi-o.entrada))/risk;
  if(fav>(t.mfeR||0))t.mfeR=R(fav,2);
  if(adv>(t.maeR||0))t.maeR=R(adv,2);

  const alvoPrincipal=o.alvos[1]||o.alvos[0];
  let exitPx=null,motivo=null;
  // v1285: Só dispara saídas (stop/alvo/prazo) dentro da janela de execução ao vivo do mercado
  if(janelaExecucaoAberta(t.market||'BR')){
   // Gap de abertura contra stop
   if((op-o.stop)*dir<=0){exitPx=op;motivo='gap_stop';}
   else{
    // Regra conservadora stop-first quando stop e alvo ocorrem no mesmo candle
    const hitStop=dir===1?lo<=o.stop:hi>=o.stop;
    const hitAlvo=alvoPrincipal!=null&&(dir===1?hi>=alvoPrincipal:lo<=alvoPrincipal);
    if(hitStop){exitPx=o.stop;motivo='stop';}
    else if(hitAlvo){exitPx=alvoPrincipal;motivo='alvo';}
    else if(Date.parse(t.expiraEm)<=agoraMs){exitPx=px;motivo='prazo';}
   }
  }
  if(exitPx!==null){
   const cost=o.entrada*(o.costBps||28)/10000;
   const pnl=(exitPx-o.entrada)*dir-cost;
   t.status=motivo==='alvo'?'alvo_atingido':motivo==='prazo'?'expirada':'stopada';
   t.resultadoR=R(pnl/risk,2);t.motivoEncerramento=motivo;t.encerradaEm=agora;
   const fw=fwds.find(f=>f.teseId===t.id&&f.status==='aberta');
   if(fw){
    fw.status='encerrada';fw.saida=R(exitPx,2);fw.motivo=motivo;fw.resultadoR=t.resultadoR;
    fw.mfeR=t.mfeR;fw.maeR=t.maeR;fw.encerradaEm=agora;
    fw.duracaoDias=R(Math.max(0.1,(agoraMs-Date.parse(fw.abertaEm))/86400000),1);
    chF=true;
   }
   pushAureaEvent({
    tipo:motivo==='alvo'?'alvo_atingido':motivo==='prazo'?'prazo_encerrado':'stop_atingido',
    ticker:tk,teseId:t.id,
    titulo:(motivo==='alvo'?'Alvo atingido':motivo==='prazo'?'Tese encerrada por prazo':'Stop acionado')+' · '+tk,
    detalhe:'Resultado simulado: '+(t.resultadoR>=0?'+':'')+fmt(t.resultadoR,2)+'× risco (MFE '+fmt(t.mfeR,2)+'× risco / MAE '+fmt(t.maeR,2)+'× risco).'
   });
   tgEnviarEvento({
    id:'swg-out-'+t.id,tipo:'saida',
    payload:{
     categoria:'swing',ticker:tk,market:t.market||'BR',criadaEm:t.criadaEm,encerradaEm:agora,
     duracaoDias:fw?.duracaoDias??R(Math.max(0.1,(agoraMs-Date.parse(t.criadaEm||agora))/86400000),1),
     entrada:o.entrada,saida:R(exitPx,2),stop:o.stop,alvo:alvoPrincipal,
     dir:t.dir||'buy',resultadoR:t.resultadoR,retornoPct:o.entrada>0?R(((exitPx/o.entrada)-1)*100*dir,2):null,
     mfeR:t.mfeR,maeR:t.maeR,motivo,explicacaoOriginal:t.explicacao||'',
     pulso:root.__pulsoSnap||null
    }
   });
  }else{
   const distAlvoPct=alvoPrincipal!=null&&px>0?Math.abs(alvoPrincipal-px)/px*100:null;
   const distStopPct=o.stop!=null&&px>0?Math.abs(px-o.stop)/px*100:null;
   if(alvoPrincipal!=null){
    const distAlvo=Math.abs(alvoPrincipal-px)/Math.abs(alvoPrincipal-o.entrada);
    if(distAlvo<=0.18){
     pushAureaEvent({tipo:'aproximacao_alvo',ticker:tk,teseId:t.id,titulo:'Aproximação de alvo · '+tk,detalhe:'Cotação atual '+fmt(px,2)+' próxima ao alvo '+fmt(alvoPrincipal,2)+'.'});
    }
   }
   if(janelaExecucaoAberta(t.market||'BR')){
    const ladoProx=distAlvoPct!=null&&distAlvoPct<=1.2?'alvo':(distStopPct!=null&&distStopPct<=1.2?'stop':null);
    if(ladoProx){
     const diaHoje=agora.slice(0,10);
     const idProx='prox-'+t.id+'-'+ladoProx+'-'+diaHoje;
     if(!tgJaEnviado(idProx)){
      tgEnviarEvento({
       id:idProx,tipo:'proximidade',
       payload:{
        ticker:tk,market:t.market||'BR',lado:ladoProx,data:agora,
        precoAtual:R(px,2),nivel:R(ladoProx==='alvo'?alvoPrincipal:o.stop,2),
        distPct:R(ladoProx==='alvo'?distAlvoPct:distStopPct,2),
        entrada:o.entrada,retPct:o.entrada>0?R(((px/o.entrada)-1)*100*dir,2):null
       }
      });
     }
    }
   }
  }
 }
 for(const m of mems){
  if(m.ticker!==tk||!(m.cotacaoDescarte>0))continue;
  m.cotacaoAtual=R(px,2);
  m.variacaoPct=R(((px/m.cotacaoDescarte)-1)*100*(m.dir==='buy'?1:-1),2);
  chM=true;
 }
 if(chT)lsSet(K.TEC,tecs);
 if(chF)lsSet(K.FWD,fwds);
 if(chM)lsSet(K.MEM,mems);
}

/* ---------- ETAPA 4: TESES FUNDAMENTALISTAS AUTOMÁTICAS ---------- */
function syncFromFundamentalRows(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0,deterioradas:0};
 const mkt=String(opts.market||'BR').toUpperCase(),agora=new Date().toISOString();
 const list=lsGet(K.FUND,[]);
 let criadas=0,deterioradas=0;

 for(const r of rows){
  const tk=String(r.ticker||'').toUpperCase();
  const px=N(r.preco??r.price),justo=N(r.justo??r.valorJusto??r.graham??r.bazin);
  const nota=normNota100(r);
  const roe=N(r.roe),pl=N(r.pl),pvp=N(r.pvp),dy=N(r.dy),dlEb=N(r.div_liq_ebitda??r.dl_ebitda??r.divida_ebitda);
  if(!tk||!(px>0))continue;

  const existente=list.find(t=>t.ticker===tk&&t.status==='ativa');
  const calcMS=(j,p)=>{const fn=root.DiarioScreenersInteligencia?.calcMargemSeguranca;if(typeof fn==='function')return fn(j,p);return j>0&&p>0?((j-p)/j)*100:null;};
  const margem=calcMS(justo,px);
  const upside=justo>0&&px>0?((justo/px)-1)*100:null;
  if(existente){
   existente.cotacaoAtual=R(px,2);
   existente.margemAtual=margem!==null?R(margem,1):existente.margemAtual;
   existente.upsideAtual=upside!==null?R(upside,1):existente.upsideAtual;
   // Monitorar deterioração de fundamentos ou perda de margem
   const deteriorou=(roe!==null&&roe<6)||(!ehBanco(r)&&dlEb!==null&&dlEb>4.5)||(pl!==null&&pl<0);
   if(deteriorou&&!existente.alertaDeterioracao){
    existente.alertaDeterioracao='Atenção: deterioração nos fundamentos monitorados (ROE/Alavancagem/Lucro).';
    deterioradas++;
    pushAureaEvent({tipo:'deterioracao_fundamentos',ticker:tk,teseId:existente.id,titulo:'Alerta fundamentalista · '+tk,detalhe:existente.alertaDeterioracao});
   }
   continue;
  }

  // Critérios rigorosos: NÃO basta nota alta ou múltiplo baixo isolado
  const qualidadeOk=nota!==null&&nota>=62&&roe!==null&&roe>=12&&(ehBanco(r)||dlEb===null||dlEb<=3.2)&&(pl===null||(pl>2&&pl<=28));
  const valuationOk=margem!==null&&margem>=15;
  if(!qualidadeOk||!valuationOk)continue;

  const id='fnd-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const riscos=[];
  if(!ehBanco(r)&&dlEb!==null&&dlEb>2.2)riscos.push('Alavancagem moderada (Dív.Líq/EBITDA '+fmt(dlEb,2)+'x)');
  if(pl!==null&&pl<5)riscos.push('Múltiplo baixo exige verificação de ciclicidade / value trap');
  if(!riscos.length)riscos.push('Risco setorial, execução operacional e revisão de margem');
  list.unshift({
   id,tipo:'fundamentalista',status:'ativa',simulada:true,
   ticker:tk,empresa:String(r.empresa||r.name||tk),setor:String(r.setor||'—'),market:mkt,
   criadaEm:agora,horizonte:'12 a 36 meses',
   precoInicial:R(px,2),cotacaoAtual:R(px,2),valorJusto:R(justo,2),
   margemSeguranca:R(margem,1),margemAtual:R(margem,1),upside:upside!==null?R(upside,1):null,upsideAtual:upside!==null?R(upside,1):null,nota:R(nota,1),
   fundamentos:{roe:R(roe,1),pl:R(pl,1),pvp:R(pvp,2),dy:R(dy,1),dl_ebitda:R(dlEb,2)},
   premissas:'Qualidade (ROE ≥ 12%, alavancagem controlada) + margem de segurança ≥ 15% sobre valor justo estimado.',
   motivos:['Nota quantitativa '+fmt(nota,1),'Margem de segurança '+fmt(margem,1)+'%','ROE '+fmt(roe,1)+'%'],
   riscos,alertaDeterioracao:null
  });
  criadas++;
 }
 lsSet(K.FUND,list.slice(0,120));
 return {criadas,deterioradas};
}

/* ---------- ETAPA 5: RADAR DE DUPLA CONFLUÊNCIA ---------- */
function classificarDuplaConfluencia(fundRows,tecRows){
 const fMap=new Map((fundRows||[]).map(r=>[String(r.ticker||'').toUpperCase(),r]));
 const tMap=new Map((tecRows||[]).map(r=>[String(r.ticker||'').toUpperCase(),r]));
 const allTickers=new Set([...fMap.keys(),...tMap.keys()]);
 const out={dupla_confirmada:[],fund_aguardando:[],apenas_tecnica:[],insuficiente:[]};
 const duplasSalvas=lsGet(K.DUPLA,[]);
 const agora=new Date().toISOString();

 for(const tk of allTickers){
  const f=fMap.get(tk),t=tMap.get(tk);
  const fNota=normNota100(f);
  const fJusto=N(f?.justo),fPx=N(f?.preco);
  const DC=root.DiarioDuplaConfluencia,fQual=Boolean(f&&(DC?DC.fundamentoOk({nota:fNota,roe:f.roe,justo:fJusto,preco:fPx}):(fNota>=62&&N(f.roe)>=10&&(fJusto&&fPx?fJusto>fPx*1.1:true)))); // v1526: regra única (dupla-confluencia-v1526.js)
  const tBuy=t?.buy?.valid&&t.buy.eligible;
  const tSell=t?.sell?.valid&&t.sell.eligible;
  const tConf=Boolean(tBuy||tSell);
  const dir=tBuy?'buy':tSell?'sell':'buy';
  const x=dir==='buy'?t?.buy:t?.sell;

  if(fQual&&tConf){
   const item={ticker:tk,categoria:'dupla_confirmada',notaFund:R(fNota,1),notaTec:R(x.score,1),dir,preco:R(x.price||fPx,2),justo:R(fJusto,2),rr:R(x.plan?.rr,2),market:t.market||'BR'};
   out.dupla_confirmada.push(item);
   if(!duplasSalvas.some(d=>d.ticker===tk&&d.status==='ativa')){
    duplasSalvas.unshift({
     id:'dup-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),
     tipo:'dupla',status:'ativa',simulada:true,ticker:tk,market:item.market,dir,
     criadaEm:agora,notaFund:item.notaFund,notaTec:item.notaTec,
     precoInicial:item.preco,valorJusto:item.justo,
     entrada:R(x.plan?.entry,2),stop:R(x.plan?.stop,2),alvo:R(x.plan?.target2a||x.plan?.target1,2),rr:item.rr
    });
   }
  }else if(fQual&&!tConf){
   out.fund_aguardando.push({ticker:tk,categoria:'fund_aguardando',notaFund:R(fNota,1),notaTec:R(t?.buy?.score,1),preco:R(fPx,2),justo:R(fJusto,2),market:'BR'});
  }else if(!fQual&&tConf){
   out.apenas_tecnica.push({ticker:tk,categoria:'apenas_tecnica',notaFund:R(fNota,1),notaTec:R(x.score,1),dir,preco:R(x.price,2),rr:R(x.plan?.rr,2),market:t.market||'BR'});
  }else{
   out.insuficiente.push({ticker:tk,categoria:'insuficiente'});
  }
 }
 lsSet(K.DUPLA,duplasSalvas.slice(0,80));
 return out;
}

/* ---------- ETAPA 6: MÉTRICAS DO FORWARD TEST ---------- */
function calcularMetricasForward(lista){
 const all=Array.isArray(lista)?lista:lsGet(K.FWD,[]);
 const closed=all.filter(x=>x.status==='encerrada'&&N(x.resultadoR)!==null);
 const open=all.filter(x=>x.status==='aberta');
 const wins=closed.filter(x=>x.resultadoR>0),losses=closed.filter(x=>x.resultadoR<=0);
 const n=closed.length;
 const grossW=wins.reduce((a,x)=>a+x.resultadoR,0),grossL=Math.abs(losses.reduce((a,x)=>a+x.resultadoR,0));
 const totalR=R(closed.reduce((a,x)=>a+x.resultadoR,0),2)||0;
 let eq=0,peak=0,maxDd=0;
 for(const tr of [...closed].reverse()){eq+=tr.resultadoR;if(eq>peak)peak=eq;const dd=peak-eq;if(dd>maxDd)maxDd=dd;}
 const avgDays=n?R(closed.reduce((a,x)=>a+(N(x.duracaoDias)||0),0)/n,1):null;
 const mfe=n?R(closed.reduce((a,x)=>a+(N(x.mfeR)||0),0)/n,2):null;
 const mae=n?R(closed.reduce((a,x)=>a+(N(x.maeR)||0),0)/n,2):null;
 return {
  total:all.length,abertas:open.length,encerradas:n,
  winRate:n?R((wins.length/n)*100,1):null,
  expectancyR:n?R(totalR/n,3):null,
  profitFactor:grossL>0?R(grossW/grossL,2):(grossW>0?9.99:null),
  maxDrawdownR:n?R(maxDd,2):0,
  totalR,tempoMedioDias:avgDays,mfeMedioR:mfe,maeMedioR:mae
 };
}

function resumoPorEstrategia(stratId){
 const fwds=lsGet(K.FWD,[]).filter(x=>x.estrategia===stratId);
 return calcularMetricasForward(fwds);
}

/* ---------- ETAPA 7: RANKING DE ESTRATÉGIAS ---------- */
function rankingEstrategias(){
 const fwds=lsGet(K.FWD,[]);
 const ids=root.DiarioEstrategiasBiblioteca?.list?.().map(x=>({id:x.id,nome:x.nome,regime:x.favoravel?.[0]||'—'}))||
  [{id:'fibo',nome:'Fibonaccing'},{id:'pisani',nome:'Pisani'},{id:'minervini',nome:'Minervini'},{id:'oneil',nome:'O\'Neil'},{id:'pocket',nome:'Pocket Pivot'},{id:'stormer',nome:'Stormer'},{id:'lemos',nome:'Lemos'},{id:'pring',nome:'Pring'},{id:'tchacabum',nome:'Tchacabum (MMA21)'}];
 return ids.map(st=>{
  const m=calcularMetricasForward(fwds.filter(x=>x.estrategia===st.id));
  const consistencia=m.encerradas>=10&&m.expectancyR>0&&m.maxDrawdownR<6?'Alta':m.encerradas>=5?'Em formação':'Amostra inicial';
  return {id:st.id,nome:st.nome,regimeFavoravel:st.regime,prospectivo:m,consistencia};
 }).sort((a,b)=>(b.prospectivo.expectancyR??-99)-(a.prospectivo.expectancyR??-99)||b.prospectivo.total-a.prospectivo.total);
}

/* ---------- ETAPA 8: CARTEIRAS VIRTUAIS SIMULADAS ---------- */
function carteirasVirtuais(){
 const capInicial=100000,riscoPct=0.01;
 const fwds=lsGet(K.FWD,[]),funds=lsGet(K.FUND,[]),duplas=lsGet(K.DUPLA,[]);
 const calcTec=list=>{
  const closed=list.filter(x=>x.status==='encerrada'&&N(x.resultadoR)!==null);
  let cap=capInicial,peak=capInicial,dd=0;
  for(const tr of [...closed].reverse()){
   cap+=cap*riscoPct*tr.resultadoR;
   if(cap>peak)peak=cap;
   const d=(peak-cap)/peak*100;if(d>dd)dd=d;
  }
  const abertas=list.filter(x=>x.status==='aberta').length;
  return {capitalInicial:capInicial,capitalAtual:R(cap,2),retornoPct:R((cap/capInicial-1)*100,2),drawdownPct:R(dd,2),posicoesAbertas:abertas,encerradas:closed.length,exposicaoPct:R(Math.min(100,abertas*10),1),benchmark:'IBOV / S&P 500'};
 };
 const calcFund=list=>{
  const ativas=list.filter(x=>x.status==='ativa'&&x.precoInicial>0);
  const ret=ativas.length?ativas.reduce((a,x)=>a+(((x.cotacaoAtual||x.precoInicial)/x.precoInicial)-1)*100,0)/ativas.length:0;
  return {capitalInicial:capInicial,capitalAtual:R(capInicial*(1+ret/100),2),retornoPct:R(ret,2),drawdownPct:0,posicoesAbertas:ativas.length,encerradas:list.length-ativas.length,exposicaoPct:R(Math.min(100,ativas.length*8),1),benchmark:'IBOV'};
 };
 const base=[
  {id:'cart-tec',nome:'Carteira Virtual Swing Trade',regra:'Risco 1% por sinal confirmado · Stop-first · Custos/slippage',isolada:true,...calcTec(fwds)},
  {id:'cart-fund',nome:'Carteira Virtual Fundamentalista',regra:'Peso igualitário · Qualidade + Margem ≥ 15%',isolada:true,...calcFund(funds)},
  {id:'cart-dupla',nome:'Carteira Virtual Dupla Confluência',regra:'Somente ativos aprovados em Fundamentos + Técnico',isolada:true,...calcFund(duplas)}
 ];
 if(!arguments[0]?.incluirMesa)return base;
 const mens=lsGet(K.MENSAL,null);
 const mRet=mens&&mens.posicoes?.length?R(mens.posicoes.reduce((s,p)=>s+(p.retornoPct||0),0)/mens.posicoes.length,2):0;
 const ops=lsGet(K.OPCOES,[]);
 const oAtv=ops.filter(o=>o.status==='ativa');
 const oRet=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,2):0;
 return [
  {id:'cart-mensal',nome:'Carteira Mensal Quant (Top 12)',regra:'Pesos iguais · Saúde ≥ 2,8/5 + F-Score + Magic Formula · Histerese mensal',isolada:true,capitalInicial:capInicial,capitalAtual:R(capInicial*(1+mRet/100),2),retornoPct:mRet,drawdownPct:mens?.bench?.maxDdPct||0,posicoesAbertas:mens?.posicoes?.length||0,encerradas:mens?.historico?.length||0,exposicaoPct:mens?.posicoes?.length?100:0,benchmark:'IBOV'},
  base[0],
  {id:'cart-opcoes',nome:'Carteira Virtual de Opções',regra:'Somente risco definido (Trav. Alta/Baixa/Collar) · Zero venda descoberta',isolada:true,capitalInicial:capInicial,capitalAtual:R(capInicial*(1+(oRet*0.15)/100),2),retornoPct:oRet,drawdownPct:0,posicoesAbertas:oAtv.length,encerradas:ops.length-oAtv.length,exposicaoPct:R(Math.min(25,oAtv.length*3),1),benchmark:'CDI / IBOV'},
  base[1],
  base[2]
 ];
}

/* ---------- v1186: TRAVA DE CALENDÁRIO DE BALANÇOS (EARNINGS GAP) ---------- */
function proximoBalancoDias(ticker,opts={}){
 const tk=String(ticker||'').toUpperCase(),rz=raizCodigo(tk);
 const nowMs=Number.isFinite(opts.nowMs)?opts.nowMs:Date.now();
 const cal=opts.calendarioBalancos||root.DiarioCalendarioBalancos||null;
 if(!cal)return {bloqueado:false,diasAteBalanco:null,dataBalanco:null};
 let dataStr=null;
 if(Array.isArray(cal)){
  const hit=cal.find(x=>{
   const t=String(x?.ticker||x?.codigo||'').toUpperCase();
   return t===tk||(rz&&raizCodigo(t)===rz);
  });
  dataStr=hit?.data||hit?.date||hit?.divulgacao||null;
 }else if(typeof cal==='object'){
  dataStr=cal[tk]||cal[rz]||null;
 }
 if(!dataStr)return {bloqueado:false,diasAteBalanco:null,dataBalanco:null};
 const dtMs=Date.parse(String(dataStr).length===10?dataStr+'T12:00:00Z':dataStr);
 if(!Number.isFinite(dtMs))return {bloqueado:false,diasAteBalanco:null,dataBalanco:null};
 const dias=Math.ceil((dtMs-nowMs)/86400000);
 const janela=Number.isFinite(opts.janelaBalancoDias)?opts.janelaBalancoDias:5;
 return {bloqueado:dias>=0&&dias<=janela,diasAteBalanco:dias,dataBalanco:String(dataStr).slice(0,10)};
}

/* ---------- v1122/v1186: MODELOS QUANTITATIVOS (SAÚDE 0–5, PIOTROSKI 0–9, MAGIC FORMULA, ACCRUALS & RS) ---------- */
function avaliarQuantAcao(rRaw,opts={}){
 const mktOpt=String(opts?.market||rRaw?.mercado||rRaw?.market||'BR').toUpperCase();
 const r=mktOpt==='US'&&typeof root?.DiarioDataRecovery?.mesclarComScreener==='function'?root.DiarioDataRecovery.mesclarComScreener(rRaw,mktOpt):rRaw;
 // v1652: preço único (DiarioDados.px) e P/L, P/VP, EV/EBITDA, DY refeitos por ele (DiarioDados.multiplos, com os LIMITES).
 const D1652=DD1652(),px0=N(r?.preco??r?.price??r?.preco_referencia);
 const px1652=D1652?.px&&r?.ticker?N(D1652.px(r.ticker,mktOpt==='US'?'US':'BR',px0)):null;
 const mm1652=D1652?.multiplos&&px1652>0&&px0>0?D1652.multiplos({...r,preco_base1652:px0},px1652):null; // base = o preço a que os múltiplos da linha se referem
 const px=px1652>0?px1652:px0,pl=mm1652&&nn1652(r?.pl)!=null?mm1652.pl:N(r?.pl),pvp=mm1652&&nn1652(r?.pvp)!=null?mm1652.pvp:N(r?.pvp),ev=mm1652&&nn1652(r?.ev_ebitda)!=null?mm1652.ev_ebitda:N(r?.ev_ebitda),dy=mm1652&&nn1652(r?.dy??r?.dividend_yield)!=null?mm1652.dy:N(r?.dy??r?.dividend_yield);
 const roe=N(r?.roe),roic=N(r?.roic),ml=N(r?.margem_liquida??r?.margem_liq),fcf=N(r?.fcf_yield);
 const dl=N(r?.div_liq_ebitda??r?.net_debt_ebitda??r?.dl_ebitda??r?.divida_ebitda),pay=N(r?.payout??r?.payout_implicito);
 const mom=N(r?.momentum??r?.momentum_12_1??r?.mom),mm200=N(r?.mm200??r?.dist_mm200_pct),rsi=N(r?.rsi??r?.rsi_14);
 const g1=N(r?.g1),cagr3=N(r?.cagr3),peg=N(r?.pegC??r?.peg);
 const justo=N(r?.justo??r?.graham??r?.bazin);
 const margem=(()=>{const fn=root.DiarioScreenersInteligencia?.calcMargemSeguranca;if(typeof fn==='function')return fn(justo,px);return justo>0&&px>0?((justo-px)/justo)*100:null;})();
 const upside=justo>0&&px>0?((justo/px)-1)*100:null;
 const banco=ehBanco(r);

 // v1186: Qualidade de caixa (Accruals: FCF Yield vs Earnings Yield), idade do balanço e Força Relativa (RS)
 const eyPL=pl!==null&&pl>0?(100/pl):null;
 let conversaoCaixa=null,qualidadeCaixa='neutra';
 if(!banco&&fcf!==null&&eyPL!==null&&eyPL>0){
  conversaoCaixa=R(fcf/eyPL,2);
  if(conversaoCaixa>=0.8)qualidadeCaixa='alta';
  else if(conversaoCaixa<0.35||fcf<0)qualidadeCaixa='baixa';
 }
 const balRaw=r?.balanco||r?.data_competencia_balanco||r?.fundamentais_em||null;
 const nowMs=Number.isFinite(opts?.nowMs)?opts.nowMs:Date.now();
 const balMs=balRaw?Date.parse(String(balRaw).length===10?balRaw+'T12:00:00Z':balRaw):NaN;
 const balancoDias=Number.isFinite(balMs)?Math.max(0,Math.floor((nowMs-balMs)/86400000)):null;
 const balancoDefasado=balancoDias!==null&&balancoDias>120;
 const rsIndicePct=N(r?.rs_ibov??r?.rsIndicePct)??(opts?.momIndice!=null&&mom!==null?R(mom-opts.momIndice,1):null);

 // 1. F-Score (0 a 9). v1754: o de Piotroski, com o balanço oficial da CVM. A conta aproximada só vale onde não há ficha (EUA).
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const pil=pilaresDaNota(r),fOficial=N(r?.f_score??r?.raw?.f_score),fDe=N(r?.f_score_de??r?.raw?.f_score_de);
 let fscore=0;
 if(pil)fscore=fOficial!==null&&fDe>=6?Math.round(fOficial/fDe*9):null;
 else{
  if(pl!==null&&pl>0)fscore++;
  if(roe!==null&&roe>=12)fscore++;
  if((banco&&roe!==null&&roe>=15)||(roic!==null&&roic>=10))fscore++;
  if(fcf!==null&&fcf>=4&&qualidadeCaixa!=='baixa')fscore++;
  if(ml!==null&&ml>=8)fscore++;
  if(banco||(dl!==null&&dl<=2.5))fscore++;
  if((g1!==null&&g1>0)||(cagr3!==null&&cagr3>0))fscore++;
  if(pay===null||(pay>=15&&pay<=90))fscore++;
  if((mm200!==null&&mm200>0)||(mom!==null&&mom>0))fscore++;
 }

 // 2. Saúde financeira (0 a 5). v1754: média dos pilares Qualidade, Caixa, Solidez e Crescimento da nota única.
 const pVal=pl!==null&&pl>0?clamp((22-pl)/16,0,1)*5:1.5;
 let saude5;
 if(pil){const v=[pil.qualidade,pil.caixa,pil.solidez,pil.crescimento].filter(x=>x!=null);saude5=R(v.reduce((a,b)=>a+b,0)/v.length/20,2);}
 else{
  const pRent=roe!==null?clamp((roe-4)/20,0,1)*5:2.2;
  const pCaixa=fcf!==null?clamp(fcf/12,0,1)*5:(ml!==null?clamp(ml/20,0,1)*5:2.3);
  const pDiv=banco?3.6:(dl!==null?clamp((4.5-dl)/4.5,0,1)*5:2.8);
  const pMom=mom!==null?clamp((mom+20)/60,0,1)*5:2.4;
  saude5=R((pRent*0.28+pCaixa*0.24+pDiv*0.20+pVal*0.18+pMom*0.10),2);
 }

 // 3. Magic Formula (Greenblatt: Earnings Yield + ROIC)
 const ey=ev!==null&&ev>1?(100/ev):(pl!==null&&pl>1?(100/pl):0);
 const magicScore=R(clamp(ey*2.2,0,50)+clamp((roic??roe??0)*2.0,0,50),1);

 // v1182: Avaliação setorial com régua dura (8 perfis econômicos + detector de Value Trap)
 const SI=root.DiarioScreenersInteligencia;
 const reguaDura=SI?.sectorRiskAssessment?SI.sectorRiskAssessment(r,root.DiarioMacroFiscal||{}):null;
 const prof=reguaDura?.profile||null;

 // 4. Score Mensal Composto (0 a 100) com ajuste setorial, accruals, balanço e força relativa
 const sBase=normNota100(r)??50;
 const sVal=margem!==null?clamp(50+margem*1.1,0,100):(pVal*20);
 const sMom=clamp(50+(mom??0)*0.7+(mm200!==null&&mm200>0?8:0),0,100);
 const penSetor=prof?Number(prof.penalidadeScore||0):0;
 const penTrap=reguaDura?.valueTrap?.risco==='alto'?-15:reguaDura?.valueTrap?.risco==='moderado'?-5:0;
 /* v1232: Régua institucional nas Carteiras Quant — FCF/Lucro, Criação de Valor (ROIC − WACC) e Desconto vs Pares */
 const ajCaixa=qualidadeCaixa==='alta'?3:qualidadeCaixa==='baixa'?-7:0;
 const isUs=N(r?.market_cap_usd)>0||String(r?.exchange||'').match(/NYSE|NASDAQ/i);
 const waccRef=isUs?9:(r?.porte==='Large'?13:r?.porte==='Mid'?14:15);
 const spreadRoic=!banco&&roic!==null?roic-waccRef:null;
 const ajRoicWacc=spreadRoic!==null?(spreadRoic>=3?4:spreadRoic<-2?-6:0):0;
 const dRelSetor=N(r?.descontoEVSetorPct??r?.descontoPLSetorPct);
 const ajComps=dRelSetor!==null?(dRelSetor<=-15?4:(dRelSetor>=35&&!(roe!==null&&roe>=18)?-3:0)):0;
 const ajBal=balancoDefasado?-2:0;
 const ajRs=rsIndicePct!==null?(rsIndicePct>=8?2:rsIndicePct<=-12?-2:0):0;
 const tkUp=String(r?.ticker||'').toUpperCase();
 const insCvm=opts?.insidersCache?.porTicker?.[tkUp]??root.DiarioInsidersCache?.porTicker?.[tkUp]??null;
 const ajIns=insCvm?(insCvm.liquido>=1e6?3:insCvm.liquido<=-2e6?-3:0):0;
 /* v1234: Ajuste qualitativo disciplinado pelo tom dos releases oficiais CVM (IPE) */
 const cvmRel=root.DiarioCvmReleases?.itens?.[tkUp]||null;
 const ajTom=cvmRel&&cvmRel.deltaTom!=null?(cvmRel.deltaTom>=10?2:cvmRel.deltaTom<=-10?-3:0):0;
 /* v1236/v1238: Consenso Sell-Side (BR + Wall Street US) + Aluguel de Ações BTC (B3 BDI) */
 const cons=(isUs?root.DiarioConsensoBtc?.consenso_us?.[tkUp]:root.DiarioConsensoBtc?.consenso?.[tkUp])||root.DiarioConsensoBtc?.consenso?.[tkUp]||root.DiarioConsensoBtc?.consenso_us?.[tkUp]||null;
 const btc=!isUs?(root.DiarioConsensoBtc?.btc?.[tkUp]||null):null;
 /* v1318: usava a variável inexistente `preco` (ReferenceError "preco is not defined" no Ranking EUA quando havia consenso). */
 const pxCons=px??N(r?.preco_referencia);
 const consUpside=cons?.alvoMedio&&pxCons>0?R(((cons.alvoMedio/pxCons)-1)*100,1):null;
 const capVal=N(r?.cap??r?.valor_mercado??r?.market_cap_brl);
 const btcPctCap=btc?.volBrl>0&&capVal>0?R((btc.volBrl/capVal)*100,2):null;
 const ajCons=cons?(consUpside!=null&&consUpside>=15&&(cons.recChave==='strong_buy'||cons.recChave==='buy')?3:(cons.recChave==='sell'||cons.recChave==='strong_sell'||(consUpside!=null&&consUpside<=-10)?-4:0)):0;
 const ajEps=cons?.epsSurpresaPct!=null?(cons.epsSurpresaPct>=5?2:cons.epsSurpresaPct<=-5?-3:0):0;
 const ajRev=cons?.rev30dPct!=null?(cons.rev30dPct>=5?3:cons.rev30dPct<=-5?-3:0):0;
 const ajBtc=btcPctCap!=null?(btcPctCap>=6?-4:btcPctCap>=4?-2:0):0;
 /* v1754: no Brasil a carteira ordena pela nota única do app menos o risco (setor, armadilha de valor, balanço velho). Consenso, aluguel, tom e
  * compras de diretores aparecem como sinais e não mexem na ordem. Nos EUA segue a composição anterior. */
 const scoreMensal=pil?R(clamp(sBase+penSetor+penTrap+ajBal,0,100),1):R(clamp(sBase*0.25+(saude5*20)*0.30+magicScore*0.20+sVal*0.15+sMom*0.10+penSetor+penTrap+ajCaixa+ajRoicWacc+ajComps+ajBal+ajRs+ajIns+ajTom+ajCons+ajEps+ajRev+ajBtc,0,100),1);

 // 5. Justificativa objetiva em 1 linha (zero adjetivo sem número)
 const tags=[];
 if(pil)tags.push('Nota '+fmt(sBase,0)+'/100');
 tags.push('Saúde '+fmt(saude5,2)+'/5');
 if(fscore!==null)tags.push('F-Score '+fscore+'/9');
 if(fcf!==null&&fcf>0)tags.push('FCF '+fmt(fcf,1)+'%');
 else if(roe!==null)tags.push('ROE '+fmt(roe,1)+'%');
 if(ev!==null&&ev>0)tags.push('EV/EBITDA '+fmt(ev,1)+'x');
 else if(pl!==null&&pl>0)tags.push('P/L '+fmt(pl,1)+'x');
 if(peg!==null&&peg>0&&peg<2.5)tags.push('PEG '+fmt(peg,2));
 if(margem!==null&&margem>0)tags.push('Margem +'+fmt(margem,0)+'%');
 if(dy!==null&&dy>=5)tags.push('DY '+fmt(dy,1)+'%');
 if(spreadRoic!==null&&spreadRoic>=3)tags.push('ROIC>WACC');
 else if(spreadRoic!==null&&spreadRoic<-2)tags.push('ROIC<WACC');
 if(dRelSetor!==null&&dRelSetor<=-15)tags.push('Desconto vs pares');
 if(consUpside!==null&&consUpside>=12)tags.push('Consenso +'+fmt(consUpside,0)+'%');
 if(cons?.epsSurpresaPct!=null&&cons.epsSurpresaPct>=5)tags.push('EPS Beat +'+fmt(cons.epsSurpresaPct,1)+'%');
 if(cons?.rev30dPct!=null&&cons.rev30dPct>=5)tags.push('Rev. 30d +'+fmt(cons.rev30dPct,1)+'%');
 if(btcPctCap!==null&&btcPctCap>=4)tags.push('⚠ Short BTC '+fmt(btcPctCap,1)+'%');
 if(cvmRel?.deltaTom>=10)tags.push('Tom CVM +'+cvmRel.deltaTom);
 else if(cvmRel?.deltaTom<=-10)tags.push('Tom defensivo CVM');
 if(insCvm&&insCvm.liquido>=1e6)tags.push('Insider compra (CVM)');
 else if(insCvm&&insCvm.liquido<=-2e6)tags.push('Insider venda (CVM)');
 if(qualidadeCaixa==='baixa')tags.push('Alerta FCF/Lucro');
 if(balancoDefasado)tags.push('Balanço >120d');
 if(rsIndicePct!==null&&rsIndicePct>=5)tags.push('RS +'+fmt(rsIndicePct,0)+'%');
 if(prof&&prof.riscoNivel>=3)tags.push(prof.riscoRotulo);
 if(reguaDura?.valueTrap?.risco==='alto')tags.push('Alerta Value Trap');

 // 6. Explicação humanizada em português de analista sênior ("Por que foi escolhida")
 const raz=[],caut=[];
 if(roe!==null&&roe>=15)raz.push('negócio rentável (ROE '+fmt(roe,1)+'%'+(roic>=12?', ROIC '+fmt(roic,1)+'%':'')+')');
 if(fcf!==null&&fcf>=6)raz.push('gera caixa de verdade (FCF '+fmt(fcf,1)+'%)');
 else if(ml!==null&&ml>=15)raz.push('margem líquida sólida ('+fmt(ml,1)+'%)');
 if(dRelSetor!==null&&dRelSetor<=-15)raz.push('negocia '+fmt(Math.abs(dRelSetor),0)+'% abaixo dos pares do setor');
 else if(margem!==null&&margem>=10)raz.push('tem '+fmt(margem,0)+'% de margem frente ao valor justo ('+(isUs?'US$ ':'R$ ')+fmt(justo)+')');
 else if(pl!==null&&pl>0&&pl<=12)raz.push('preço atrativo (P/L '+fmt(pl,1)+'x)');
 if(consUpside!==null&&consUpside>=12)raz.push('consenso dos analistas projeta +'+fmt(consUpside,0)+'% (alvo '+(isUs?'US$ ':'R$ ')+fmt(cons.alvoMedio)+')');
 if(cons?.epsSurpresaPct!=null&&cons.epsSurpresaPct>=5)raz.push('bateu o consenso de lucro no último trimestre (+'+fmt(cons.epsSurpresaPct,1)+'%)');
 if(cons?.rev30dPct!=null&&cons.rev30dPct>=5)raz.push('alvo revisado para cima (+'+fmt(cons.rev30dPct,1)+'% em 30d)');
 if(dy!==null&&dy>=6)raz.push('bom carrego de dividendos ('+fmt(dy,1)+'% a.a.)');
 if(insCvm&&insCvm.liquido>=1e6)raz.push('diretoria comprando na CVM 44');
 if(cvmRel?.deltaTom>=10)raz.push('gestão mais confiante no último release');
 if(banco)raz.push('avaliada por ROE × P/VP ('+fmt(pvp,2)+'x)');
 else if(dl!==null&&dl<=1.5)raz.push('dívida sob controle ('+fmt(dl,1)+'x EBITDA)');

 if(btcPctCap!==null&&btcPctCap>=4)caut.push('aluguel de ações (BTC) elevado em '+fmt(btcPctCap,1)+'% do valor de mercado');
 if(cons?.epsSurpresaPct!=null&&cons.epsSurpresaPct<=-5)caut.push('frustrou o consenso de lucro no último trimestre ('+fmt(cons.epsSurpresaPct,1)+'%)');
 if(cons?.rev30dPct!=null&&cons.rev30dPct<=-5)caut.push('alvo de consenso revisado para baixo ('+fmt(cons.rev30dPct,1)+'% em 30d)');
 if(qualidadeCaixa==='baixa')caut.push('conversão de caixa abaixo do lucro');
 if(spreadRoic!==null&&spreadRoic<-2)caut.push('ROIC abaixo do custo de capital');
 if(cvmRel?.deltaTom<=-10)caut.push('tom mais defensivo no último release CVM');
 if(insCvm&&insCvm.liquido<=-2e6)caut.push('venda relevante de insiders');
 const tkU=String(r?.ticker||'').toUpperCase();
 const explicacao=(raz.length?'Entrou porque combina '+raz.slice(0,3).join(', ')+'.':'Equilíbrio sólido entre qualidade operacional e preço.')+(caut.length?' Ponto de atenção: '+caut[0]+'.':'');

 return {
  ticker:tkU,raiz:raizCodigo(tkU),
  empresa:String(r?.empresa||r?.company_name||r?.ticker||''),
  setor:String(r?.setor||r?.sector||'Outros'),
  profId:prof?.id||'outros',profNome:prof?.nome||'Diversos',
  riscoNivel:prof?.riscoNivel??2,maxNaCarteira:prof?.maxNaCarteira??2,
  limiteDivida:prof?prof.limiteDivida:3.8,minSaudeSetor:prof?.minSaude??2.7,
  minFScoreSetor:prof?.minFScore??5,exigeFcfPositivo:!!prof?.exigeFcfPositivo,
  vereditoReguaDura:reguaDura?.vereditoReguaDura||'aprovado',
  valueTrapRisco:reguaDura?.valueTrap?.risco||'baixo',
  conversaoCaixa,qualidadeCaixa,balancoDias,balancoDefasado,rsIndicePct,
  preco:R(px,2),justo:R(justo,2),margem:R(margem,1),
  liquidez:N(r?.liquidez??r?.liquidez_diaria_brl)||0,
  pl:R(pl,1),ev:R(ev,1),roe:R(roe,1),roic:R(roic,1),fcf:R(fcf,1),dy:R(dy,1),dl:R(dl,2),
  mom:R(mom,1),mm200:R(mm200,1),rsi:R(rsi,1),
  fscore,saude5,magicScore,scoreMensal,banco,ke:waccRef,
  motivo:tags.slice(0,5).join(' · '),explicacao
 };
}

/* ---------- v1148: FILTRO DE REGIME DE MERCADO (BREADTH B3 + MOMENTUM) ---------- */
function detectarRegimeMercado(rows){
 const base=(Array.isArray(rows)?rows:[]).filter(r=>(N(r?.liquidez??r?.liquidez_diaria_brl)||0)>=3e6&&N(r?.preco??r?.price)>0);
 if(!base.length)return {codigo:'neutro',rotulo:'Neutro / Seletivo',pctAcimaMM200:50,momMediana:0,regra:'Critério padrão de qualidade e valuation.'};
 const comMM=base.filter(r=>N(r?.mm200??r?.dist_mm200_pct)!==null);
 const acima=comMM.filter(r=>N(r?.mm200??r?.dist_mm200_pct)>0).length;
 const pctAcima=comMM.length?R((acima/comMM.length)*100,1):50;
 const moms=base.map(r=>N(r?.momentum??r?.momentum_12_1??r?.mom)).filter(v=>v!==null).sort((a,b)=>a-b);
 const momMed=moms.length?R(moms[Math.floor(moms.length/2)],1):0;
 let codigo='neutro',rotulo='Neutro / Seletivo',regra='Equilíbrio entre valor, qualidade e momentum.';
 if(pctAcima>=58&&momMed>=4){
  codigo='risco_on';rotulo='Risco On (Alta)';regra='Tendência favorável: prioridade para crescimento com qualidade + Travas de Alta.';
 }else if(pctAcima<=38||momMed<=-6){
  codigo='defensivo';rotulo='Defensivo (Proteção)';regra='Mercado pressionado: filtro reforçado (Saúde ≥ 3,3/5, DY e baixa dívida) + foco em Travas de Baixa (Put).';
 }
 const out={codigo,rotulo,pctAcimaMM200:pctAcima,momMediana:momMed,regra,em:new Date().toISOString()};
 lsSet(K.REGIME,out);
 return out;
}

/* ---------- v1184: BENCHMARK REAL (SELIC/IBOV), TOTAL RETURN E MÉTRICAS DE RISCO ---------- */
/* v1637: DiarioMacroFiscal pode ser a função de analises.js ou o objeto do JSON; ler .brasil direto da função dava undefined. */
function macroFiscalObj(){try{const m=root.DiarioMacroFiscal;const o=typeof m==='function'?m():m;return o&&typeof o==='object'?o:null}catch{return null}}
function cdiDiarioPct(opts={}){
 // v1652: Selic do módulo central (DiarioDados.macro.valor('selic')).
 const selic=N(opts.selicAnual??opts.cdiAnual??macroValor1652('selic')??macroFiscalObj()?.brasil?.selic_meta?.valor);
 if(selic===null)return {selicAnual:null,cdiDiaPct:0,semTaxa:true}; // v1699: sem a Selic oficial o CDI fica parado, não inventado
 const s=Math.max(0.5,Math.min(40,selic));
 return {selicAnual:R(s,2),cdiDiaPct:R((Math.pow(1+s/100,1/252)-1)*100,5)};
}
function ibovDiaPct(rows,opts={}){
 const direto=N(opts.ibovDiaPct??root.DiarioPanorama?.indices?.ibov?.varPct??root.DiarioMercadoGlobal?.ibov?.varPct);
 if(direto!==null)return {pct:R(direto,3),fonte:'IBOV real'};
 const list=Array.isArray(rows)?rows:[];
 const idxRow=list.find(r=>/^(IBOV|\^BVSP|BOVA11)$/i.test(String(r?.ticker||'')));
 const vIdx=idxRow?N(idxRow.d1??idxRow.var_1d):null;
 if(vIdx!==null)return {pct:R(vIdx,3),fonte:String(idxRow.ticker).toUpperCase()};
 const liqs=list.filter(r=>N(r?.d1??r?.var_1d)!==null&&(N(r?.liquidez??r?.liquidez_diaria_brl)||0)>=10e6);
 if(!liqs.length)return {pct:0,fonte:'Sem variação'};
 let num=0,den=0;
 for(const r of liqs){
  const w=Math.max(1,Math.log10(Math.max(10,N(r.liquidez??r.liquidez_diaria_brl)||10e6)));
  num+=(N(r.d1??r.var_1d)||0)*w;den+=w;
 }
 return {pct:den?R(num/den,3):0,fonte:'Proxy líquido'};
}
function retornoTotalPosicao(p,nowMs=Date.now()){
 const retPreco=p.precoEntrada>0&&p.precoAtual>0?((p.precoAtual/p.precoEntrada)-1)*100:(p.retornoPct||0);
 const dy=N(p.dy);
 const entMs=Date.parse(p.entradaEm||0);
 const dias=entMs>0&&nowMs>entMs?Math.min(3650,(nowMs-entMs)/86400000):0;
 const dyCarry=dy&&dy>0&&dias>0?R((dy*(dias/365)),2):0;
 return {retornoPct:R(retPreco,2),dyCarryPct:dyCarry,retornoTotalPct:R(retPreco+dyCarry,2)};
}
function calcularMetricasRisco(histBench){
 const arr=Array.isArray(histBench)?histBench:[];
 let pico=100,maxDd=0;
 for(const pt of arr){
  const v=Number(pt?.cart||100);
  if(v>pico)pico=v;
  if(pico>0){const dd=((pico-v)/pico)*100;if(dd>maxDd)maxDd=dd;}
 }
 if(arr.length<3){
  return {dias:arr.length,volAnualPct:null,downsideVolPct:null,sharpe:null,sortino:null,beta:null,infoRatio:null,maxDdPct:R(maxDd,2)};
 }
 const rC=[],rI=[],rD=[];
 for(let i=1;i<arr.length;i++){
  const c0=Number(arr[i-1]?.cart),c1=Number(arr[i]?.cart);
  const i0=Number(arr[i-1]?.ibov),i1=Number(arr[i]?.ibov);
  const d0=Number(arr[i-1]?.cdi),d1=Number(arr[i]?.cdi);
  if(c0>0&&c1>0&&i0>0&&i1>0&&d0>0&&d1>0){
   rC.push((c1/c0)-1);rI.push((i1/i0)-1);rD.push((d1/d0)-1);
  }
 }
 const n=rC.length;
 if(n<2){
  return {dias:arr.length,volAnualPct:null,downsideVolPct:null,sharpe:null,sortino:null,beta:null,infoRatio:null,maxDdPct:R(maxDd,2)};
 }
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const mC=mean(rC),mI=mean(rI);
 const varC=rC.reduce((s,x)=>s+(x-mC)*(x-mC),0)/(n-1);
 const varI=rI.reduce((s,x)=>s+(x-mI)*(x-mI),0)/(n-1);
 const covCI=rC.reduce((s,x,k)=>s+(x-mC)*(rI[k]-mI),0)/(n-1);
 const stdC=Math.sqrt(Math.max(0,varC));
 const excCdi=rC.map((x,k)=>x-rD[k]);
 const mExcCdi=mean(excCdi);
 const negSq=excCdi.reduce((s,x)=>s+(x<0?x*x:0),0)/n;
 const downStd=Math.sqrt(Math.max(0,negSq));
 const excIbov=rC.map((x,k)=>x-rI[k]);
 const mExcIbov=mean(excIbov);
 const varTe=excIbov.reduce((s,x)=>s+(x-mExcIbov)*(x-mExcIbov),0)/(n-1);
 const teStd=Math.sqrt(Math.max(0,varTe));
 const sq252=Math.sqrt(252);
 const volAnualPct=R(stdC*sq252*100,2);
 const downsideVolPct=R(downStd*sq252*100,2);
 const sharpe=stdC>1e-9?R((mExcCdi/stdC)*sq252,2):null;
 const sortino=downStd>1e-9?R((mExcCdi/downStd)*sq252,2):null;
 const beta=varI>1e-12?R(covCI/varI,2):null;
 const infoRatio=teStd>1e-9?R((mExcIbov/teStd)*sq252,2):null;
 return {dias:arr.length,volAnualPct,downsideVolPct,sharpe,sortino,beta,infoRatio,maxDdPct:R(maxDd,2)};
}

/** v1694 — Cota encadeada (base 100). Antes a curva era "média do retorno de quem está na carteira hoje": quem saía com
 *  prejuízo sumia da conta. Agora cada troca fecha a cota do período e a carteira nova parte dela. Só preço, sem dividendo estimado. */
function cotaCarteira(cart){
 const cb=cart?.cotaBase,pos=Array.isArray(cart?.posicoes)?cart.posicoes:[];
 if(!cb||!(cb.v>0))return null;
 const rs=pos.map(p=>{const b=N(cb.px?.[p.ticker]),a=N(p.precoAtual);return b>0&&a>0?a/b-1:null}).filter(x=>x!==null);
 return rs.length?cb.v*(1+rs.reduce((x,y)=>x+y,0)/rs.length):cb.v;
}
function fixarCotaBase(cart,v){cart.cotaBase={v,em:new Date().toISOString().slice(0,10),px:Object.fromEntries((cart.posicoes||[]).map(p=>[p.ticker,N(p.precoAtual)??N(p.precoEntrada)]))};return cart}
function atualizarCurvaBenchmark(cart,retMensal,rows,opts={}){
 const hoje=new Date().toISOString().slice(0,10);
 const hist=Array.isArray(cart.histBench)?[...cart.histBench]:[];
 const ib=ibovDiaPct(rows,opts);
 const cdi=cdiDiarioPct(opts);
 const pos=Array.isArray(cart.posicoes)?cart.posicoes:[];
 const dyCarryMed=pos.length?R(pos.reduce((s,p)=>s+(p.dyCarryPct||0),0)/pos.length,2):0;
 if(!cart.cotaBase)fixarCotaBase(cart,N(hist[hist.length-1]?.cart)||100);
 const valCart=R(cotaCarteira(cart)??100,2);
 if(!hist.length){
  hist.push({d:hoje,cart:valCart,ibov:100,cdi:100});
 }else{
  const ult=hist[hist.length-1];
  if(ult.d===hoje)ult.cart=valCart;
  else hist.push({d:hoje,cart:valCart,ibov:R(ult.ibov*(1+ib.pct/100),2),cdi:R(ult.cdi*(1+cdi.cdiDiaPct/100),2)});
 }
 cart.histBench=hist.slice(-90);
 const p0=cart.histBench[0],pN=cart.histBench[cart.histBench.length-1];
 const rIbov=p0&&pN&&p0.ibov?R(((pN.ibov/p0.ibov)-1)*100,2):0;
 const rCdi=p0&&pN&&p0.cdi?R(((pN.cdi/p0.cdi)-1)*100,2):0;
 const totalReturnPct=p0?.cart>0?R(((pN.cart/p0.cart)-1)*100,2):0;
 const risco=calcularMetricasRisco(cart.histBench);
 cart.bench={
  ibovPct:rIbov,cdiPct:rCdi,
  ibovFonte:ib.fonte,selicRef:cdi.selicAnual,
  dyCarryPct:dyCarryMed,totalReturnPct,
  alphaIbov:R(totalReturnPct-rIbov,2),
  alphaCdi:R(totalReturnPct-rCdi,2),
  maxDdPct:risco.maxDdPct,
  volAnualPct:risco.volAnualPct,
  sharpe:risco.sharpe,sortino:risco.sortino,
  beta:risco.beta,infoRatio:risco.infoRatio
 };
}

const MODELO_VER='v1241';
function rebalancearCarteiraMensal(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return lsGet(K.MENSAL,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.MENSAL,null);
 const regime=opts.regime||detectarRegimeMercado(rows);
 // Se a carteira salva anteriormente tiver códigos da mesma raiz (ex: PETR4 + PETR3) ou for de versão antiga do modelo, força saneamento automático
 const temRaizDup=atual?.posicoes?.length?(new Set(atual.posicoes.map(p=>raizCodigo(p.ticker))).size<atual.posicoes.length):false;
 const migrarModelo=atual?.modeloVer!==MODELO_VER;
 const zerarHist=!!opts.zerarHisterese||migrarModelo;
 const forcar=!!opts.forcar||temRaizDup||migrarModelo;
 const minSaude=regime.codigo==='defensivo'?3.2:2.7;

 // Deduplica por raiz (4 letras) ANTES de ranquear — nunca entra PETR4 e PETR3 juntas
 // v1182: Régua dura por setor — bloqueia Value Trap alto, alavancagem acima do teto setorial e exige saúde/F-Score do perfil
 const avaliadosBruto=dedupPorRaiz(rows.map(avaliarQuantAcao)).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=1e6&&a.pl>0&&a.pl<=35&&
  a.vereditoReguaDura!=='reprovado'&&a.valueTrapRisco!=='alto'&&
  a.saude5>=Math.max(minSaude,a.minSaudeSetor||minSaude)&&
  (a.fscore===null||a.fscore>=(a.minFScoreSetor||5))&&
  (!a.exigeFcfPositivo||a.fcf===null||a.fcf>0)&&
  (a.banco||a.limiteDivida===null||a.dl===null||a.dl<=a.limiteDivida)
 );
 // No regime defensivo, dá bônus a DY e baixa dívida no ordenamento
 const avaliados=avaliadosBruto.sort((a,b)=>{
  const bonus=x=>regime.codigo==='defensivo'?((x.dy||0)*0.6+(x.saude5>=3.8?4:0)):0;
  return (b.scoreMensal+bonus(b))-(a.scoreMensal+bonus(a));
 });
 const mapaAtual=new Map(avaliados.map((a,idx)=>[a.ticker,{...a,rank:idx+1}]));
 const mapaBruto=new Map(rows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.preco??r?.price??r?.preco_referencia)]));

 // Se já existe carteira neste mês, sem raízes duplicadas e sem forçar: apenas atualiza cotações, Total Return e benchmark
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar){
  for(const p of atual.posicoes){
   const px=mapaBruto.get(p.ticker)??mapaAtual.get(p.ticker)?.preco;
   const av=mapaAtual.get(p.ticker);
   if(av&&av.dy!=null)p.dy=av.dy;
   if(px>0){
    p.precoAtual=R(px,2);
    const rt=retornoTotalPosicao(p,agora.getTime());
    p.retornoPct=rt.retornoPct;p.dyCarryPct=rt.dyCarryPct;p.retornoTotalPct=rt.retornoTotalPct;
   }
   if(av){p.explicacao=av.explicacao;p.motivo=av.motivo;p.scoreMensal=av.scoreMensal;}
  }
  const retM=R(atual.posicoes.reduce((s,p)=>s+(p.retornoPct||0),0)/atual.posicoes.length,2);
  atualizarCurvaBenchmark(atual,retM,rows,opts);
  atual.regime=regime.codigo;
  atual.atualizadaEm=agoraIso;
  lsSet(K.MENSAL,atual);
  return atual;
 }

 // Montagem da 1ª carteira ou Rebalanceamento mensal com Histerese + 1 ação por raiz + teto dinâmico por perfil setorial
 const alvoN=opts.topN||12,maxSetor=opts.maxSetor||3;
 const escolhidas=[],setorCnt={},profCnt={},raizesUsadas=new Set();
 const hist=Array.isArray(atual?.historico)?[...atual.historico]:[];
 const logRebal=Array.isArray(atual?.rebalanceamentos)?[...atual.rebalanceamentos]:[];
 const podeEntrarSetor=av=>{
  const tetoProf=av.profId==='outros'?Infinity:Math.min(maxSetor,av.maxNaCarteira||maxSetor);
  return (setorCnt[av.setor]||0)<maxSetor&&(profCnt[av.profId]||0)<tetoProf;
 };
 const marcarSetor=av=>{
  setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
  profCnt[av.profId]=(profCnt[av.profId]||0)+1;
 };

 // v1367: Mapa das posições anteriores para preservar entrada original e só registrar saída no histórico se o ativo REALMENTE saiu da carteira final
 const prevByTicker=new Map();
 if(atual?.posicoes?.length){
  for(const p of atual.posicoes){
   if(p?.ticker&&!prevByTicker.has(p.ticker))prevByTicker.set(p.ticker,p);
  }
 }
 const montarMantida=(p,av,px,rz)=>{
  const rt=retornoTotalPosicao({...p,precoAtual:px,dy:av?.dy??p.dy},agora.getTime());
  return {...p,raiz:rz,precoAtual:R(px,2),dy:av.dy??p.dy,retornoPct:rt.retornoPct,dyCarryPct:rt.dyCarryPct,retornoTotalPct:rt.retornoTotalPct,saude5:av.saude5,fscore:av.fscore,justo:av.justo??p.justo,roe:av.roe,roic:av.roic,fcf:av.fcf,ke:av.ke,banco:av.banco,mm200:av.mm200,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:av.explicacao,mantida:true};
 };
 const entradasNovas=[];

 if(zerarHist){
  // Rebalanceamento direto (sem histerese): monta o Top N efetivo respeitando teto setorial e 1 por raiz;
  // quem já estava na carteira e continua no Top N efetivo é mantido (sem saída fantasma nem reset de entrada)
  for(const av of avaliados){
   if(escolhidas.length>=alvoN)break;
   if(raizesUsadas.has(av.raiz))continue;
   if(!podeEntrarSetor(av))continue;
   raizesUsadas.add(av.raiz);
   marcarSetor(av);
   const prev=prevByTicker.get(av.ticker);
   if(prev){
    const px=mapaBruto.get(prev.ticker)??av.preco??prev.precoAtual??prev.precoEntrada;
    escolhidas.push(montarMantida(prev,av,px,av.raiz));
   }else{
    escolhidas.push({
     ticker:av.ticker,raiz:av.raiz,empresa:av.empresa,setor:av.setor,dy:av.dy,
     entradaEm:agoraIso,mesEntrada:mesRef,
     precoEntrada:av.preco,precoAtual:av.preco,retornoPct:0,dyCarryPct:0,retornoTotalPct:0,
     justo:av.justo,margem:av.margem,saude5:av.saude5,fscore:av.fscore,roe:av.roe,roic:av.roic,fcf:av.fcf,ke:av.ke,banco:av.banco,mm200:av.mm200,
     magicScore:av.magicScore,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:av.explicacao,mantida:false
    });
    entradasNovas.push(av.ticker);
   }
  }
 }else{
  // 1) Preservar posições existentes saudáveis, no Top 25 e sem duplicar raiz
  const maxRankKeep=25;
  if(atual?.posicoes?.length){
   for(const p of atual.posicoes){
    const rz=raizCodigo(p.ticker);
    const av=mapaAtual.get(p.ticker);
    const px=mapaBruto.get(p.ticker)??av?.preco??p.precoAtual??p.precoEntrada;
    if(!raizesUsadas.has(rz)&&av&&av.rank<=maxRankKeep&&av.saude5>=2.8&&podeEntrarSetor(av)&&escolhidas.length<alvoN){
     raizesUsadas.add(rz);
     marcarSetor(av);
     escolhidas.push(montarMantida(p,av,px,rz));
    }
   }
  }
  // 2) Preencher vagas abertas com melhores do ranking (1 por raiz, teto dinâmico por perfil setorial)
  for(const av of avaliados){
   if(escolhidas.length>=alvoN)break;
   if(raizesUsadas.has(av.raiz))continue;
   if(!podeEntrarSetor(av))continue;
   raizesUsadas.add(av.raiz);
   marcarSetor(av);
   const prev=prevByTicker.get(av.ticker);
   if(prev){
    const px=mapaBruto.get(prev.ticker)??av.preco??prev.precoAtual??prev.precoEntrada;
    escolhidas.push(montarMantida(prev,av,px,av.raiz));
   }else{
    escolhidas.push({
     ticker:av.ticker,raiz:av.raiz,empresa:av.empresa,setor:av.setor,dy:av.dy,
     entradaEm:agoraIso,mesEntrada:mesRef,
     precoEntrada:av.preco,precoAtual:av.preco,retornoPct:0,dyCarryPct:0,retornoTotalPct:0,
     justo:av.justo,margem:av.margem,saude5:av.saude5,fscore:av.fscore,roe:av.roe,roic:av.roic,fcf:av.fcf,ke:av.ke,banco:av.banco,mm200:av.mm200,
     magicScore:av.magicScore,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:av.explicacao,mantida:false
    });
    entradasNovas.push(av.ticker);
   }
  }
 }

 // 3) Só registra saída no histórico para ativos que DE FATO saíram da lista final de posições
 const finaisSet=new Set(escolhidas.map(p=>p.ticker));
 const saidasNovas=[];
 if(atual?.posicoes?.length){
  const maxRankLabel=zerarHist?alvoN:25;
  const raizesFinais=new Set(escolhidas.map(p=>raizCodigo(p.ticker)));
  for(const p of atual.posicoes){
   if(finaisSet.has(p.ticker))continue;
   const rz=raizCodigo(p.ticker);
   const av=mapaAtual.get(p.ticker);
   const px=mapaBruto.get(p.ticker)??av?.preco??p.precoAtual??p.precoEntrada;
   const rt=retornoTotalPosicao({...p,precoAtual:px,dy:av?.dy??p.dy},agora.getTime());
   const mot=raizesFinais.has(rz)?'Removida por duplicidade de código-raiz ('+rz+')':av?'Saiu do Top '+maxRankLabel+' efetivo (rank #'+av.rank+') ou teto setorial/saúde '+fmt(av.saude5,1)+'/5':'Reprovada pela régua dura setorial/fundamentos';
   hist.unshift({ticker:p.ticker,empresa:p.empresa,entradaEm:p.entradaEm,saidaEm:agoraIso,precoEntrada:p.precoEntrada,precoSaida:R(px,2),retornoPct:R(rt.retornoTotalPct-0.4,2),motivoSaida:mot});
   saidasNovas.push(p.ticker);
  }
 }

 logRebal.unshift({mes:mesRef,em:agoraIso,entradas:entradasNovas,saidas:saidasNovas,total:escolhidas.length,regime:regime.codigo});
 const nova={
  mesRef,modeloVer:MODELO_VER,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,regime:regime.codigo,
  posicoes:escolhidas,historico:hist.slice(0,120),rebalanceamentos:logRebal.slice(0,36),
  ultimoRebal:{mes:mesRef,em:agoraIso,entradas:entradasNovas,saidas:saidasNovas},
  histBench:Array.isArray(atual?.histBench)?atual.histBench:[]
 };
 /* v1694: fecha a cota da carteira que sai, com o preço de hoje de TODAS as posições (inclusive as que saíram). */
 const velha=atual?.posicoes?.length?{posicoes:atual.posicoes.map(p=>({...p,precoAtual:mapaBruto.get(p.ticker)||p.precoAtual||p.precoEntrada})),cotaBase:atual.cotaBase}:null;
 fixarCotaBase(nova,(velha?cotaCarteira(velha):null)??N(nova.histBench[nova.histBench.length-1]?.cart)??100);
 const retTot=escolhidas.length?R(escolhidas.reduce((s,p)=>s+(p.retornoPct||0),0)/escolhidas.length,2):0;
 atualizarCurvaBenchmark(nova,retTot,rows,opts);
 lsSet(K.MENSAL,nova);
 if(entradasNovas.length){
  pushAureaEvent({
   tipo:'carteira_mensal',ticker:entradasNovas[0],teseId:'mensal-'+mesRef,
   titulo:'Carteira Mensal Quant ('+mesRef+') montada com '+escolhidas.length+' ações únicas',
   detalhe:'Entradas: '+entradasNovas.slice(0,6).join(', ')+(entradasNovas.length>6?' (+'+(entradasNovas.length-6)+')':'')+'.'
  });
 }
 return nova;
}

/* ---------- v1148: SWING TRADE AUTOMÁTICO (1 POR RAIZ + EXPLICAÇÃO CLARA) ---------- */
function syncSwingOportunidades(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return {criadas:0};
 const mkt=String(opts.market||'BR').toUpperCase(),agora=new Date().toISOString();
 const nowMs=Number.isFinite(opts.nowMs)?opts.nowMs:Date.now();
 const cur=CURR[mkt]||'R$';
 const tecs=lsGet(K.TEC,[]);
 const ativasHoje=tecs.filter(t=>t.status==='ativa');
 let criadas=0;

 // v1478: execução, stop/alvo e setups manuais usam só o preço VIVO (nunca o preço do snapshot do screener)
 const pxMap=mapaPrecoVivo(mkt,nowMs,opts);
 const podeExecutar=janelaExecucaoAberta(mkt);
 // v1295: setups manuais (Livermore) entram antes da varredura, para a dedup por raiz valer também para eles
 let criadasManuais=0;
 try{criadasManuais=processarSetupsManuais(mkt,pxMap,podeExecutar&&opts.manuais!==false);}catch{}
 if(podeExecutar){
  for(const t of ativasHoje){
   const px=pxMap.get(t.ticker);
   if(px>0)monitorWithQuote(t.ticker,{c:px,h:px,l:px,o:px});
  }
 }

 // v1287/v1291: candidatos de compra (tendência de alta) e de venda (tendência de baixa); quem decide a entrada é o PULLBACK no diário
 const avaliados=dedupPorRaiz(rows.map(r=>avaliarQuantAcao(r,opts)));
 // v1297: teses ativas sem Saúde (abertas antes do cálculo ou por setup manual) herdam a nota atual do Research
 try{
  const saudeMap=new Map(avaliados.filter(a=>a.ticker&&N(a.saude5)!==null).map(a=>[String(a.ticker).toUpperCase(),a.saude5]));
  const tecsS=lsGet(K.TEC,[]);let mudouS=false;
  for(const t of tecsS){if(t&&t.status==='ativa'&&t.market===mkt&&(t.saude5==null)&&saudeMap.has(String(t.ticker).toUpperCase())){t.saude5=saudeMap.get(String(t.ticker).toUpperCase());mudouS=true;}}
  if(mudouS)lsSet(K.TEC,tecsS);
 }catch{}
 // v1295: só opera quem tem volume financeiro médio diário acima do mínimo escolhido pelo usuário (padrão R$ 20 mi)
 const liqMin=Math.max(3e6,N(opts.liqMinSwing)??getCapitalOp().liqMinSwing);
 const foraLiquidez=avaliados.filter(a=>a.ticker&&a.liquidez<liqMin).length;
 const raizesAt=new Set(lsGet(K.TEC,[]).filter(t=>t.status==='ativa').map(t=>raizCodigo(t.ticker)));
 const candsBruto=avaliados.filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=liqMin&&a.saude5>=2.8&&
  a.mm200!==null&&a.mm200>0&&a.mm200<25&&
  (a.rsi===null||(a.rsi>=35&&a.rsi<=68))
 ).sort((a,b)=>b.scoreMensal-a.scoreMensal);
 const candsVendaBruto=avaliados.filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=liqMin&&
  a.mm200!==null&&a.mm200<0&&a.mm200>-25&&
  (a.rsi===null||(a.rsi>=32&&a.rsi<=65))
 ).sort((a,b)=>(N(a.mom)??0)-(N(b.mom)??0));
 let bloqueadasBalanco=0;
 const filtrarBalanco=(lista,max)=>{const out=[];for(const a of lista){if(proximoBalancoDias(a.ticker,opts).bloqueado){bloqueadasBalanco++;continue;}out.push(a);if(out.length>=max)break;}return out;};
 const cands=[...filtrarBalanco(candsBruto,12).map(a=>({a,dir:'buy'})),...filtrarBalanco(candsVendaBruto,8).map(a=>({a,dir:'sell'}))];

 // Setup de cada candidato: candles injetados (testes) ou cache do dia; o que faltar é buscado em segundo plano
 const injetados=opts.candles&&typeof opts.candles==='object'?opts.candles:null;
 const faltando=new Set();
 const setups=new Map();
 for(const {a,dir} of cands){
  const k=a.ticker+'|'+dir;
  if(injetados){
   const cs=injetados[a.ticker];
   if(Array.isArray(cs))setups.set(k,dir==='sell'?detectarPullbackVenda(cs):detectarPullbackCompra(cs));
   continue;
  }
  const c=pbCacheSetup(a.ticker,mkt,nowMs);
  if(c)setups.set(k,dir==='sell'?c.setupVenda:c.setup);else faltando.add(a.ticker);
 }
 if(faltando.size&&!opts.__semBusca){
  prepararPullbacks([...faltando],mkt,()=>{
   try{syncSwingOportunidades(rows,{...opts,__semBusca:true});}catch{}
   try{if(typeof document!=='undefined')document.dispatchEvent(new CustomEvent('diario:pullbacks-armados',{detail:{market:mkt}}));}catch{}
  });
 }

 // Lista "Pullbacks armados": setup válido aguardando o rompimento do candle anterior
 const obsAnt=lsGet(K.OBS,[])||[];
 const antPorTk=new Map(obsAnt.filter(x=>x&&x.market===mkt&&x.tipoSetup==='pullback').map(x=>[x.ticker+'|'+(x.dir||'buy'),x]));
 // v1478: "Atual" do armado mostra a cotação ao vivo (com a bolsa fechada, o último negócio); o snapshot só se não houver nenhuma
 const pxFechado=mapaPrecoVivo(mkt,nowMs,{...opts,bolsaFechada:true});
 const pxArm=a=>pxMap.get(a.ticker)??pxFechado.get(a.ticker)??a.preco;
 let armados=cands.filter(({a,dir})=>setups.get(a.ticker+'|'+dir)?.ok&&!raizesAt.has(a.raiz)).map(({a,dir})=>{
  const s=setups.get(a.ticker+'|'+dir);
  const ant=antPorTk.get(a.ticker+'|'+dir);
  const mesmoCandle=ant&&ant.candleRef?.t===s.candleRef?.t;
  const venda=dir==='sell',plural=s.barrasCorrecao>1?'s':'';
  const explicacao=venda
   ?'Pullback de venda em tendência de baixa: repique de '+s.barrasCorrecao+' candle'+plural+' (retração de '+fmt(s.retracaoPct,1)+'% da queda) até '+cur+' '+fmt(s.fundoCorrecao)+'. '+
    'Entrada vendida quando perder a mínima do candle anterior, sem esperar o fechamento ('+cur+' '+fmt(s.gatilho)+'). '+
    'Stop acima do topo do repique ('+cur+' '+fmt(s.stop)+', +'+fmt(s.riscoPct,1)+'%), alvo 1 no fundo anterior ('+cur+' '+fmt(s.alvo1)+') e alvo 2 na projeção da queda ('+cur+' '+fmt(s.alvo2)+'), '+fmt(s.rr,2)+' vezes o risco.'
   :'Pullback em tendência de alta: correção de '+s.barrasCorrecao+' candle'+plural+' (retração de '+fmt(s.retracaoPct,1)+'% do impulso) até '+cur+' '+fmt(s.fundoCorrecao)+'. '+
    'Entrada no rompimento da máxima do candle anterior, sem esperar o fechamento ('+cur+' '+fmt(s.gatilho)+'). '+
    'Stop abaixo do fundo da correção ('+cur+' '+fmt(s.stop)+', −'+fmt(s.riscoPct,1)+'%), alvo 1 no topo anterior ('+cur+' '+fmt(s.alvo1)+') e alvo 2 na projeção do impulso ('+cur+' '+fmt(s.alvo2)+'), '+fmt(s.rr,2)+' vezes o risco.';
  return {
   id:'pb-'+mkt+'-'+a.ticker+(venda?'-sell':''),tipoSetup:'pullback',dir,ticker:a.ticker,raiz:a.raiz,empresa:a.empresa||a.ticker,market:mkt,
   criadaEm:mesmoCandle?ant.criadaEm:agora,armadoEm:ant?.armadoEm||agora,precoAtual:pxArm(a),
   gatilho:s.gatilho,rompimento:s.gatilho,distRompPct:pxArm(a)>0?R(((s.gatilho/pxArm(a))-1)*100,1):null,
   stop:s.stop,alvo1:s.alvo1,alvo2:s.alvo2,rr:s.rr,riscoPct:s.riscoPct,
   topo:s.topo,fundoCorrecao:s.fundoCorrecao,retracaoPct:s.retracaoPct,barrasCorrecao:s.barrasCorrecao,
   atr14:s.atr14,mm20:s.mm20,candleRef:s.candleRef,confluencias:s.confluencias,
   saude5:a.saude5,mm200:a.mm200,mom:a.mom,rsi:a.rsi,scoreMensal:a.scoreMensal,explicacao
  };
 }).slice(0,14);

 // Sem candles ainda (primeira abertura do dia): mantém os armados anteriores do mercado até a busca terminar
 if(!injetados&&!setups.size&&faltando.length)armados=[...antPorTk.values()];

 if(!podeExecutar){
  lsSet(K.OBS,[...armados,...obsAnt.filter(x=>x&&x.market!==mkt)].slice(0,30));
  return {criadas:criadasManuais,manuais:criadasManuais,bloqueadasBalanco,armados:armados.length,foraJanela:true,liqMin,foraLiquidez};
 }

 // Dentro do pregão: confere cada armado contra o preço vivo
 const tecs2=lsGet(K.TEC,[]),fwds2=lsGet(K.FWD,[]);
 const raizesAtivas=new Set(tecs2.filter(t=>t.status==='ativa').map(t=>raizCodigo(t.ticker)));
 const ficam=[];
 for(const o of armados){
  const px=pxMap.get(o.ticker);
  // v1478: sem cotação ao vivo com horário recente, o armado continua esperando (não entra pelo preço do snapshot)
  if(!(px>0)){ficam.push({...o,semPrecoVivo:true});continue;}
  const ex=executarGatilhoPullback(o,px);
  if(ex.status==='aguardando'){ficam.push({...o,semPrecoVivo:false,precoAtual:R(px,2),distRompPct:R(((o.gatilho/px)-1)*100,1)});continue;}
  const vendaO=o.dir==='sell';
  if(ex.status==='invalidado'||ex.status==='atrasado'){
   pushAureaEvent({tipo:'pullback_'+ex.status,ticker:o.ticker,titulo:(ex.status==='invalidado'?'Pullback invalidado':'Entrada atrasada descartada')+' · '+o.ticker,detalhe:ex.motivo+'.'});
   continue;
  }
  const dedupKey=o.ticker+'|pullback|'+(vendaO?'sell':'buy')+'|1d';
  if(raizesAtivas.has(o.raiz)||tecs2.some(t=>t.dedup===dedupKey&&t.status==='ativa'))continue;
  raizesAtivas.add(o.raiz);
  const entry=ex.entrada,stop=o.stop,t1=o.alvo1,t2=o.alvo2,rr=ex.rr;
  const explicacao=vendaO
   ?'Pullback de venda confirmado: o preço perdeu a mínima do candle anterior ('+cur+' '+fmt(o.gatilho)+')'+(entry<o.gatilho?' com abertura abaixo, entrada em '+cur+' '+fmt(entry):'')+'. '+
    'O repique durou '+o.barrasCorrecao+' candle'+(o.barrasCorrecao>1?'s':'')+' e devolveu '+fmt(o.retracaoPct,1)+'% da queda, com topo em '+cur+' '+fmt(o.fundoCorrecao)+'. '+
    'Stop logo acima desse topo ('+cur+' '+fmt(stop)+'); alvo 1 no fundo anterior ('+cur+' '+fmt(t1)+') e alvo 2 em '+cur+' '+fmt(t2)+', '+fmt(rr,2)+' vezes o risco.'
   :'Pullback confirmado: o preço rompeu a máxima do último candle da correção ('+cur+' '+fmt(o.gatilho)+')'+(entry>o.gatilho?' com abertura acima, entrada em '+cur+' '+fmt(entry):'')+'. '+
    'A correção durou '+o.barrasCorrecao+' candle'+(o.barrasCorrecao>1?'s':'')+' e devolveu '+fmt(o.retracaoPct,1)+'% do impulso, com fundo em '+cur+' '+fmt(o.fundoCorrecao)+'. '+
    'Stop logo abaixo desse fundo ('+cur+' '+fmt(stop)+'); alvo 1 no topo anterior ('+cur+' '+fmt(t1)+') e alvo 2 em '+cur+' '+fmt(t2)+', '+fmt(rr,2)+' vezes o risco.';
  const id='swg-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const tese={
   id,tipo:'tecnica',dedup:dedupKey,status:'ativa',simulada:true,
   ticker:o.ticker,raiz:o.raiz,market:mkt,tf:'1d',estrategia:'pullback',dir:vendaO?'sell':'buy',
   criadaEm:agora,expiraEm:new Date(Date.now()+25*86400000).toISOString(),validadeDias:25,
   cotacaoConfirmacao:entry,cotacaoAtual:entry,
   originais:{entrada:entry,gatilho:o.gatilho,stop,alvos:[t1,t2],rr,nota:R((o.scoreMensal||0)/10,1),costBps:COST_BPS[mkt]||28,slipBps:SLIP_BPS[mkt]||12},
   setup:{tipo:'pullback',dir:vendaO?'sell':'buy',candleRef:o.candleRef,topo:o.topo,fundoCorrecao:o.fundoCorrecao,retracaoPct:o.retracaoPct,barrasCorrecao:o.barrasCorrecao,atr14:o.atr14,mm20:o.mm20},
   saude5:o.saude5??null,mm200:o.mm200??null,
   confluencias:[...(o.confluencias||[]),(vendaO?'Gatilho: mínima do candle de referência ':'Gatilho: máxima do candle de referência ')+fmt(o.gatilho)],
   estrutura:vendaO?'Pullback de venda · gatilho na mínima do candle anterior':'Pullback · gatilho na máxima do candle anterior',explicacao,
   sparkline:[],ajustes:[],mfeR:0,maeR:0,resultadoR:null,motivoEncerramento:null,encerradaEm:null,
   manualV16:(()=>{try{const c=canonicasOpc();if(!c)return null;const sig=Array.isArray(o.candles)&&o.candles.length>=25?c.avaliarSinalCanonico('pisani',o.candles,{timeframe:'1d'}):null;return sig?c.consumirParaSwing(sig,getCapitalOp().capital,getCapitalOp().riscoPct/100):{versaoManual:c.VERSAO_MANUAL,estrategiaOficial:'pisani',estado:c.ESTADOS.ACIONADO};}catch(_){return null;}})()
  };
  tecs2.unshift(tese);
  fwds2.unshift({
   id:'fwd-'+id,teseId:id,ticker:o.ticker,market:mkt,tf:'1d',estrategia:'pullback',dir:vendaO?'sell':'buy',
   regime:vendaO?'tendencia_baixa':'tendencia_alta',abertaEm:agora,encerradaEm:null,status:'aberta',
   entrada:entry,stop,alvo:t2,costBps:COST_BPS[mkt]||28,slipBps:SLIP_BPS[mkt]||12,mfeR:0,maeR:0,resultadoR:null,saida:null,motivo:null,duracaoDias:0
  });
  tgEnviarEvento({
   id:'swg-in-'+mkt+'-'+o.ticker+(vendaO?'-v':'')+'-'+agora.slice(0,10),tipo:'entrada',
   payload:{
    categoria:'swing',dir:vendaO?'sell':'buy',ticker:o.ticker,empresa:o.empresa||o.ticker,market:mkt,criadaEm:agora,
    entrada:entry,gatilho:o.gatilho,stop,alvo1:t1,alvo2:t2,rr,saude5:o.saude5,mom:o.mom,mm200:o.mm200,rsi:o.rsi,
    setup:tese.setup,confluencias:tese.confluencias,explicacao,regime:opts.regime?.rotulo||'',pulso:root.__pulsoSnap||null
   }
  });
  criadas++;
 }
 lsSet(K.OBS,[...ficam,...obsAnt.filter(x=>x&&x.market!==mkt)].slice(0,30));
 if(criadas){
  lsSet(K.TEC,tecs2.slice(0,250));
  lsSet(K.FWD,fwds2.slice(0,400));
 }
 return {criadas:criadas+criadasManuais,manuais:criadasManuais,bloqueadasBalanco,armados:ficam.length,liqMin,foraLiquidez};
}

/* ---------- v1263: SWING TRADE DE CRIPTOMOEDAS (US$ · 24/7) ---------- */
function syncSwingCripto(opts={}){
 const rawItens=root.CQ?.d?.cri?.itens||root.CQ?.d?.cripto?.itens||[];
 if(!Array.isArray(rawItens)||!rawItens.length)return {criadas:0};
 const CRI_LISTA=new Set(['BTC','ETH','SOL','BNB','XRP','AVAX','LINK','ADA','SUI']);
 const agora=new Date().toISOString();
 const itens=rawItens.map(x=>{
  const tk=String(x?.c||x?.tk||x?.s||'').toUpperCase().replace(/USDT$|USD$|^BINANCE:/g,'').trim();
  const px=N(x?.px??x?.preco??x?.c);
  const d1=N(x?.d1??x?.chp??0);
  return {tk,nome:String(x?.n||tk),px,d1};
 }).filter(x=>CRI_LISTA.has(x.tk)&&x.px>0);
 if(!itens.length)return {criadas:0};

 const tecs=lsGet(K.TEC,[]);
 for(const t of tecs.filter(x=>x.status==='ativa'&&x.market==='CRYPTO')){
  const hit=itens.find(i=>i.tk===t.ticker);
  if(hit?.px>0)monitorWithQuote(t.ticker,{c:hit.px,h:hit.px,l:hit.px,o:hit.px});
 }

 const tecs2=lsGet(K.TEC,[]),fwds2=lsGet(K.FWD,[]);
 const ativasCri=tecs2.filter(x=>x.status==='ativa'&&x.market==='CRYPTO');
 if(ativasCri.length>=3)return {criadas:0};
 const jaCri=new Set(ativasCri.map(x=>x.ticker));
 const cands=itens.filter(x=>!jaCri.has(x.tk)&&x.d1>=1.5&&x.d1<=14).sort((a,b)=>b.d1-a.d1).slice(0,3-ativasCri.length);
 let criadas=0;
 for(const a of cands){
  const entry=R(a.px,a.px>=100?2:4);
  const stop=R(entry*0.92,a.px>=100?2:4);
  const t1=R(entry*1.15,a.px>=100?2:4);
  const t2=R(entry*1.25,a.px>=100?2:4);
  const rr=R((t2-entry)/(entry-stop),2);
  const explicacao='Entrada de Swing Trade em Cripto ('+a.tk+' · US$) com aceleração de momentum (+'+fmt(a.d1,1)+'% nas últimas 24h), gestão assimétrica de risco (-8% stop técnico) buscando alvos em US$ '+fmt(t1)+' e US$ '+fmt(t2)+' (retorno de '+fmt(rr,1)+' vezes o risco).';
  const id='swg-cri-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const tese={
   id,tipo:'tecnica',dedup:a.tk+'|cripto|buy|1d',status:'ativa',simulada:true,
   ticker:a.tk,raiz:a.tk,empresa:a.nome,market:'CRYPTO',tf:'1d',estrategia:'momentum_cripto',dir:'buy',
   criadaEm:agora,expiraEm:new Date(Date.now()+20*86400000).toISOString(),validadeDias:20,
   cotacaoConfirmacao:entry,cotacaoAtual:entry,
   originais:{entrada:entry,gatilho:entry,stop,alvos:[t1,t2],rr,nota:7.5,costBps:COST_BPS.CRYPTO,slipBps:SLIP_BPS.CRYPTO},
   confluencias:['Momentum 24h +'+fmt(a.d1,1)+'%','Liquidez global 24/7','Retorno '+fmt(rr,1)+' vezes o risco'],
   estrutura:'Momentum Cripto 24/7 · Stop Técnico -8%',explicacao,
   sparkline:[],ajustes:[],mfeR:0,maeR:0,resultadoR:null,motivoEncerramento:null,encerradaEm:null
  };
  tecs2.unshift(tese);
  fwds2.unshift({
   id:'fwd-'+id,teseId:id,ticker:a.tk,market:'CRYPTO',tf:'1d',estrategia:'momentum_cripto',dir:'buy',
   regime:'momentum_cripto',abertaEm:agora,encerradaEm:null,status:'aberta',
   entrada:entry,stop,alvo:t2,costBps:COST_BPS.CRYPTO,slipBps:SLIP_BPS.CRYPTO,mfeR:0,maeR:0,resultadoR:null,saida:null,motivo:null,duracaoDias:0
  });
  tgEnviarEvento({
   id:'swg-in-CRYPTO-'+a.tk+'-'+agora.slice(0,10),tipo:'entrada',
   payload:{
    categoria:'swing',ticker:a.tk,empresa:a.nome,market:'CRYPTO',criadaEm:agora,
    entrada:entry,stop,alvo1:t1,alvo2:t2,rr,mom:a.d1,
    confluencias:tese.confluencias,explicacao,regime:opts.regime?.rotulo||'',pulso:root.__pulsoSnap||null
   }
  });
  criadas++;
 }
 if(criadas){
  lsSet(K.TEC,tecs2.slice(0,250));
  lsSet(K.FWD,fwds2.slice(0,400));
 }
 return {criadas};
}

/* ---------- v1148: CARTEIRA & RADAR DE OPÇÕES (PUXA GRADE REAL DO PROFIT OPG.rows + FALLBACK) ---------- */
function proximoVencimentoOpcoes(){
 const d=new Date();
 let y=d.getFullYear(),m=d.getMonth()+1;
 if(m>11){m=0;y++}
 let fridays=0;
 for(let day=1;day<=28;day++){
  const dt=new Date(y,m,day);
  if(dt.getDay()===5){fridays++;if(fridays===3)return dt.toISOString().slice(0,10);}
 }
 return new Date(y,m,19).toISOString().slice(0,10);
}
function passoStrike(px){return px>=50?1:px>=15?0.5:0.25}
function roundStrike(px){const s=passoStrike(px);return R(Math.round(px/s)*s,2)}

function montarTravaProfit(opgRow,tipo,opts={}){
 if(!opgRow||!Array.isArray(opgRow.series)||!(Number(opgRow.spot)>0))return null;
 const spot=Number(opgRow.spot);
 const today=new Date().toISOString().slice(0,10);
 const tp=tipo==='alta'?'C':'P';
 const hv20=Number(opts.hv20)>0?Number(opts.hv20):null;
 const minVol=Number(opts.minVol)>0?Number(opts.minVol):0;
 const minOi=Number(opts.minOi)>0?Number(opts.minOi):0;
 const exigirIv=opts.exigirFiltroIv===true&&opts.ignorarFiltroIv!==true;
 const validas=opgRow.series.filter(s=>{
  if(!s||s.t!==tp||typeof s.v!=='string'||s.v<=today)return false;
  if(!(Number(s.k)>0&&Number(s.b)>0&&Number(s.a)>=Number(s.b)))return false;
  if((Number(s.a)-Number(s.b))/((Number(s.a)+Number(s.b))/2)>0.35)return false;
  // C7: quando filtro de volume ou OI é obrigatório (>0), dado ausente (null/undefined/0) NÃO é aprovado
  if(minVol>0&&!(s.vol!=null&&Number.isFinite(Number(s.vol))&&Number(s.vol)>=minVol))return false;
  if(minOi>0&&!(s.oi!=null&&Number.isFinite(Number(s.oi))&&Number(s.oi)>=minOi))return false;
  return true;
 });
 if(validas.length<2)return null;
 // Agrupa por vencimento e escolhe vencimento ideal (15 a 65 dias) ou o mais próximo disponível
 const byVenc=new Map();
 for(const s of validas){if(!byVenc.has(s.v))byVenc.set(s.v,[]);byVenc.get(s.v).push(s);}
 const vencs=[...byVenc.keys()].sort((a,b)=>{
  const da=(Date.parse(a)-Date.now())/86400000,db=(Date.parse(b)-Date.now())/86400000;
  const sc=d=>(d>=15&&d<=65)?Math.abs(d-32):Math.abs(d-32)+100;
  return sc(da)-sc(db);
 });
 const bs=bsOpcao();
 const taxaObj=typeof taxaOpc==='function'?taxaOpc(opts):{r:0.1375};
 const rSelic=Number.isFinite(taxaObj?.r)?taxaObj.r:Math.log(1+(macroValor1652('selic')??0)/100); // v1652: Selic central
 let melhor=null;
 for(const v of vencs.slice(0,3)){
  const diasCorr=Math.max(1,Math.round((Date.parse(v)-Date.now())/86400000));
  const arr=byVenc.get(v).sort((a,b)=>Math.abs(a.k-spot)-Math.abs(b.k-spot)).slice(0,20);
  for(const buy of arr){
   for(const sell of arr){
    if(buy.c===sell.c)continue;
    if(tipo==='alta'?(buy.k>=sell.k||buy.k<spot*0.95||buy.k>spot*1.05||sell.k>spot*1.16):(buy.k<=sell.k||buy.k>spot*1.05||buy.k<spot*0.95||sell.k<spot*0.84))continue;
    const ivCompra=Number(buy.ivp)>0?R(Number(buy.ivp)>3?Number(buy.ivp):Number(buy.ivp)*100,1):null;
    const ivVenda=Number(sell.ivp)>0?R(Number(sell.ivp)>3?Number(sell.ivp):Number(sell.ivp)*100,1):null;
    const ivHvRatio=ivCompra&&hv20?R(ivCompra/hv20,2):null;
    // C7: quando validação IV/HV é exigida na trava de débito, ausência de IV ou HV20 NÃO aprova silenciosamente
    if(exigirIv&&ivHvRatio===null)continue;
    // Filtro IV/HV para trava de débito: evita pagar volatilidade excessivamente cara (>1,45x HV20)
    if(ivHvRatio!==null&&ivHvRatio>1.45&&opts.ignorarFiltroIv!==true)continue;
    const largura=R(Math.abs(sell.k-buy.k),2);
    const debito=R(Number(buy.a)-Number(sell.b),2);
    if(!(debito>0.03)||!(largura>debito))continue;
    const ganhoMax=R(largura-debito,2);
    const payoff=R(ganhoMax/debito,2);
    if(payoff<1.0||payoff>8.0)continue;
    const be=tipo==='alta'?R(buy.k+debito,2):R(buy.k-debito,2);
    const spRel=(buy.a-buy.b)/((buy.a+buy.b)/2)+(sell.a-sell.b)/((sell.a+sell.b)/2);
    const score=payoff*10-spRel*8-Math.abs(buy.k-spot)/spot*20;
    if(!melhor||score>melhor.score){
     const ageMin=opgRow.updated_at?(Date.now()-Date.parse(opgRow.updated_at))/60000:999;
     let gregas=null;
     const sigC=ivCompra?ivCompra/100:(hv20?hv20/100:null);
     const sigV=ivVenda?ivVenda/100:sigC;
     if(bs&&sigC){
      const gC=bs({tipo:tp==='C'?'call':'put',S:spot,K:Number(buy.k),dias:diasCorr,base:'corridos',r:rSelic,sigma:sigC,hv:hv20?hv20/100:null});
      const gV=bs({tipo:tp==='C'?'call':'put',S:spot,K:Number(sell.k),dias:diasCorr,base:'corridos',r:rSelic,sigma:sigV,hv:hv20?hv20/100:null});
      if(gC&&gV){
       gregas={
        delta:R(gC.delta-gV.delta,4),gamma:R(gC.gamma-gV.gamma,4),
        thetaDia:R(gC.thetaDia-gV.thetaDia,4),vega:R(gC.vega-gV.vega,4),
        ivUsada:ivCompra,hv20,ivHvRatio,ivVerificada:ivCompra!==null,taxaSelic:rSelic,baseDias:365
       };
      }
     }
     const statusIv=opts.ignorarFiltroIv===true?'inspecao_manual':ivHvRatio!==null?'validada':'indisponivel';
     const liqOk=buy.vol!=null&&sell.vol!=null&&Number(buy.vol)>0&&Number(sell.vol)>0&&buy.oi!=null&&sell.oi!=null&&Number(buy.oi)>0&&Number(sell.oi)>0;
     melhor={
      score,spot:R(spot,2),vencimento:v,dte:diasCorr,
      codCompra:String(buy.c),codVenda:String(sell.c),
      strikeCompra:R(buy.k,2),strikeVenda:R(sell.k,2),
      premioCompra:R(buy.a,2),premioVenda:R(sell.b,2),
      ivCompra,ivVenda,ivHvRatio,ivVerificada:ivCompra!==null,statusIv,gregas,
      liquidezVerificada:liqOk,
      margemB3:'Risco máximo travado no débito pago (sem chamada adicional de margem)',
      largura,debito,riscoMax:debito,ganhoMax,breakeven:be,payoff,
      fonte:ageMin<=15?'Profit ao vivo':'Profit · fechamento',
      profitUpdatedAt:opgRow.updated_at||null
     };
    }
   }
  }
 }
 return melhor;
}

/* ---------- v1501: QUATRO ESTRATÉGIAS DE OPÇÕES COM RISCO DEFINIDO (além das travas com débito) ----------
   Decisão do dono do app (v1501): além da Trava de Alta (Call) e da Trava de Baixa (Put) com débito, a carteira
   de Opções do Research monta (1) trava com crédito, (2) borboleta, (3) condor de ferro e (4) strangle comprado
   antes do balanço. Toda estrutura tem perda máxima conhecida na montagem (nenhuma venda descoberta).
   Código calcula (prêmio teórico por Black-Scholes, perda e ganho máximos, equilíbrios, distâncias); a IA só
   interpreta pelo motor "derivativos" (sem stop, alvo ou parcial). */
const EST_OPC=Object.freeze({
 CREDITO_PUT:'Trava de Alta com Crédito (Put)',
 CREDITO_CALL:'Trava de Baixa com Crédito (Call)',
 BORBOLETA_CALL:'Borboleta com Calls',
 BORBOLETA_PUT:'Borboleta com Puts',
 CONDOR:'Condor de Ferro',
 STRANGLE:'Strangle Comprado (pré-balanço)'
});
const FAMILIAS_OPC=Object.freeze({credito:'Trava com crédito',borboleta:'Borboleta',condor:'Condor de ferro',strangle:'Strangle pré-balanço'});
/* Condor de ferro só em séries com mercado de opções de verdade: primeiro estes, depois a grade do Profit e a lista líquida. */
const CONDOR_PRIORIDADE=Object.freeze(['BOVA11','PETR4','VALE3','ITUB4','BBAS3','BBDC4','B3SA3','PRIO3','ABEV3','WEGE3']);
/* Regras numéricas (documentadas no card e no motor): */
const REGRAS_OPC=Object.freeze({
 creditoMinPctLargura:20,   // crédito mínimo = 20% da largura (abaixo disso o risco fica 4× o ganho ou pior)
 borboletaMinGanhoRisco:1.5,// borboleta: ganho máximo ≥ 1,5 vez a perda máxima
 strangleDiasMin:2,strangleDiasMax:10, // balanço entre 2 e 10 dias corridos
 strangleIvHvMax:1.5,       // implícita até 1,5× a realizada (acima disso o strangle já está caro)
 vendaIvHvMin:1.0,          // vender prêmio (crédito, condor) só com a implícita ≥ a realizada, quando as duas existem
 lateralMm200:5,lateralMom:6,       // borboleta: preço a até 5% da MM200 e momentum entre −6% e +6%
 condorMm200:8,condorMom:10         // condor: até 8% da MM200 e momentum entre −10% e +10%
});
let _bsOpc=null,_volOpc=null;
/** Black-Scholes do Quant Lab (v1363). No navegador vem de window.DiarioQuantLab; no Node, do próprio arquivo. */
function bsOpcao(){
 if(_bsOpc)return _bsOpc;
 const ql=root.DiarioQuantLab;
 if(ql&&typeof ql.blackScholes==='function')return (_bsOpc=ql.blackScholes);
 if(typeof require==='function'){try{const m=require('../shared/quant-lab-v1363.js');if(m&&typeof m.blackScholes==='function')return (_bsOpc=m.blackScholes);}catch(_){}}
 return null;
}
/** Volatilidade realizada da Grade (v1305): hv(fechamentos) = desvio-padrão de 20 retornos × √252. */
function volOpcMod(){
 if(_volOpc)return _volOpc;
 const vo=root.DiarioVolOpc;
 if(vo&&typeof vo.hv==='function')return (_volOpc=vo);
 if(typeof require==='function'){try{const m=require('../shared/vol-opcoes-v1305.js');if(m&&typeof m.hv==='function')return (_volOpc=m);}catch(_){}}
 return null;
}
function passoStrikeOpc(px){return passoStrike(px);}
function arredPasso(v,step){return R(Math.max(step,Math.round(v/step)*step),2);}
/** Largura (ou asa) da estrutura: pct do spot no passo de strike da B3, com no mínimo 2 passos. */
function larguraOpc(S,pct,step){const l=arredPasso(S*pct,step);return l<step*2?R(step*2,2):l;}
/** Terceira sexta-feira do mês (vencimento mensal de opções na B3), em AAAA-MM-DD. */
function terceiraSextaOpc(ano,mes0){
 let n=0;
 for(let d=1;d<=28;d++){const dt=new Date(Date.UTC(ano,mes0,d));if(dt.getUTCDay()===5&&++n===3)return dt.toISOString().slice(0,10);}
 return new Date(Date.UTC(ano,mes0,19)).toISOString().slice(0,10);
}
/** Primeiro vencimento mensal com pelo menos `folgaDias` corridos depois de `isoRef`. */
function vencimentoAposOpc(isoRef,folgaDias=3){
 const ref=Date.parse(String(isoRef).slice(0,10)+'T12:00:00Z');
 if(!Number.isFinite(ref))return proximoVencimentoOpcoes();
 const d=new Date(ref);
 for(let i=0;i<4;i++){
  const v=terceiraSextaOpc(d.getUTCFullYear(),d.getUTCMonth()+i);
  if(Date.parse(v+'T12:00:00Z')-ref>=folgaDias*86400000)return v;
 }
 return proximoVencimentoOpcoes();
}
function diasCorridosAte(venc,nowMs=Date.now()){
 const t=Date.parse(String(venc||'').slice(0,10)+'T20:00:00Z');
 return Number.isFinite(t)?Math.max(1,(t-nowMs)/86400000):null;
}
/** Valor no vencimento por opção (1 ação-objeto), descontado o prêmio de cada perna. */
function payoffEstrutura(pernas,S){
 let v=0;
 for(const p of (pernas||[])){
  const q=N(p.qtd)||1,k=N(p.k),pr=N(p.premio)||0;
  const intr=p.tipo==='C'?Math.max(0,S-k):Math.max(0,k-S);
  v+=(p.lado>0?1:-1)*q*(intr-pr);
 }
 return v;
}
/** Perda máxima, ganho máximo e pontos de equilíbrio da estrutura no vencimento (função linear por trechos). */
function analisarPayoff(pernas){
 const ps=(pernas||[]).filter(p=>p&&(p.tipo==='C'||p.tipo==='P')&&N(p.k)>0);
 if(!ps.length)return null;
 const z=v=>Math.abs(v)<1e-9?0:v;
 const ks=[...new Set(ps.map(p=>N(p.k)))].sort((a,b)=>a-b);
 const custo=ps.reduce((s,p)=>s+(p.lado>0?1:-1)*(N(p.qtd)||1)*(N(p.premio)||0),0);
 const pts=[0,...ks],vals=pts.map(x=>z(payoffEstrutura(ps,x)));
 const incl=ps.reduce((s,p)=>s+(p.tipo==='C'?(p.lado>0?1:-1)*(N(p.qtd)||1):0),0);
 const kMax=ks[ks.length-1],vk=vals[vals.length-1];
 const eq=[];
 for(let i=0;i<pts.length-1;i++){
  const a=vals[i],b=vals[i+1];
  if(a===0&&i>0)eq.push(pts[i]);
  else if((a<0&&b>0)||(a>0&&b<0))eq.push(pts[i]+(-a)*(pts[i+1]-pts[i])/(b-a));
 }
 if(vk===0&&!(incl===0&&vals[vals.length-2]===0))eq.push(kMax);
 else if(incl!==0&&vk!==0&&Math.sign(vk)!==Math.sign(incl))eq.push(kMax-vk/incl);
 const maxV=Math.max(...vals),minV=Math.min(...vals);
 const ganhoIlimitado=incl>0,perdaIlimitada=incl<0;
 const equilibrios=[...new Set(eq.map(x=>R(x,2)))].filter(x=>x>0).sort((a,b)=>a-b);
 return {
  custo:R(custo,2),debito:custo>0?R(custo,2):0,credito:custo<0?R(-custo,2):0,
  perdaMax:perdaIlimitada?null:R(Math.max(0,-minV),2),
  ganhoMax:ganhoIlimitado?null:R(Math.max(0,maxV),2),
  ganhoIlimitado,perdaIlimitada,
  ganhoNaQuedaMax:R(Math.max(0,vals[0]),2),
  equilibrios
 };
}
function canonicasOpc(){
 if(root.DiarioEstrategiasCanonicas)return root.DiarioEstrategiasCanonicas;
 if(typeof require==='function'){try{const m=require('./estrategias-canonicas-v1585.js');if(m&&typeof m.avaliarSinalCanonico==='function')return m;}catch(_){}}
 return null;
}
const MAPA_FAMILIA_MANUAL_OPC={
 credito_put:'bull_put_spread',
 credito_call:'bear_call_spread',
 borboleta:'iron_butterfly_short',
 condor:'iron_condor',
 strangle:'long_strangle'
};
/** Vol. realizada (20 pregões) já disponível no aparelho: candles da varredura, cache do Swing ou da Grade (sem rede). */
function hvDoAtivoOpc(tk,opts={},nowMs=Date.now()){
 const T=String(tk||'').toUpperCase(),vo=volOpcMod();
 const ov=opts.volatilidades&&typeof opts.volatilidades==='object'?opts.volatilidades[T]:null;
 if(ov&&typeof ov==='object'&&N(ov.hv)>0)return {hv:N(ov.hv),fonte:'vol. realizada de 20 pregões'};
 const cs=opts.candles&&Array.isArray(opts.candles[T])?opts.candles[T]:null;
 if(cs&&vo){const h=vo.hv(cs.map(c=>N(c?.c)).filter(x=>x>0));if(h>0)return {hv:h,fonte:'vol. realizada de 20 pregões'};}
 const pb=lsGet(PB_CACHE_KEY,{})?.[T+'|BR'];
 if(pb&&N(pb.hv20)>0&&Date.parse(pb.em||0)>nowMs-5*86400000)return {hv:N(pb.hv20),fonte:'vol. realizada de 20 pregões'};
 if(vo){
  try{
   const m=vo._mem?.get?.(T);let c=Array.isArray(m?.c)?m.c:null;
   if(!c){const x=JSON.parse(localStorage.getItem('vo1305:'+T)||'null');if(x&&Array.isArray(x.c)&&Date.parse(String(x.d)+'T12:00:00Z')>nowMs-5*86400000)c=x.c;}
   const h=c?vo.hv(c):null;
   if(h>0)return {hv:h,fonte:'vol. realizada de 20 pregões'};
  }catch(_){}
 }
 return null;
}
/** Volatilidade da precificação: implícita ATM da grade do Profit; sem ela, a realizada de 20 pregões. */
function volatilidadeOpcao(tk,opgRow,opts={},nowMs=Date.now()){
 const T=String(tk||'').toUpperCase();
 const ov=opts.volatilidades&&typeof opts.volatilidades==='object'?opts.volatilidades[T]:null;
 let iv=ov&&typeof ov==='object'&&N(ov.iv)>0?N(ov.iv):(typeof ov==='number'&&ov>0?ov:null);
 if(iv===null&&opgRow&&Array.isArray(opgRow.series)&&N(opgRow.spot)>0){
  const s=N(opgRow.spot);
  const v=opgRow.series.filter(x=>x&&N(x.ivp)>0&&N(x.k)>0).sort((a,b)=>Math.abs(N(a.k)-s)-Math.abs(N(b.k)-s)).slice(0,4)
   .map(x=>N(x.ivp)>3?N(x.ivp)/100:N(x.ivp)).sort((a,b)=>a-b);
  if(v.length)iv=v[Math.floor((v.length-1)/2)];
 }
 const h=hvDoAtivoOpc(T,opts,nowMs),hv=h?h.hv:null;
 const sigma=iv??hv;
 return {sigma:sigma>0?R(sigma,4):null,iv:iv>0?R(iv,4):null,hv:hv>0?R(hv,4):null,razao:iv>0&&hv>0?R(iv/hv,2):null,
  fonte:iv>0?'implícita ATM da grade do Profit':hv>0?h.fonte:null};
}
/** Taxa livre de risco (Selic meta do app, contínua) para o Black-Scholes. */
function taxaOpc(opts={}){const s=cdiDiarioPct(opts).selicAnual;return {r:Math.log(1+(s??0)/100),selic:s};}
function seriesGradeOpc(opgRow,venc){
 if(!opgRow||!Array.isArray(opgRow.series))return [];
 return opgRow.series.filter(s=>s&&(s.t==='C'||s.t==='P')&&s.v===venc&&N(s.k)>0&&N(s.b)>0&&N(s.a)>=N(s.b)&&(N(s.a)-N(s.b))/((N(s.a)+N(s.b))/2)<=0.35);
}
/** Vencimento da grade mais perto de 32 dias (15 a 65), como as travas; null se a grade não tem séries futuras. */
function vencGradeOpc(opgRow,nowMs=Date.now(),minIso=null){
 if(!opgRow||!Array.isArray(opgRow.series))return null;
 const hoje=new Date(nowMs).toISOString().slice(0,10);
 const vs=[...new Set(opgRow.series.filter(s=>s&&typeof s.v==='string'&&s.v>hoje&&(!minIso||s.v>minIso)).map(s=>s.v))];
 if(!vs.length)return null;
 if(minIso)return vs.sort()[0];
 const sc=v=>{const d=(Date.parse(v)-nowMs)/86400000;return (d>=15&&d<=65)?Math.abs(d-32):Math.abs(d-32)+100;};
 return vs.sort((a,b)=>sc(a)-sc(b))[0];
}
/** Precifica as pernas: Bid/Ask real da grade do Profit quando todas existem; senão, prêmio teórico de Black-Scholes. */
function precificarPernasOpc(defs,ctx){
 const {S,sigma,dias,r,venc,opgRow}=ctx;
 const grade=seriesGradeOpc(opgRow,venc);
 if(grade.length){
  const step=passoStrikeOpc(S),pernas=[];let ok=true;
  for(const d of defs){
   const s=grade.filter(x=>x.t===d.tipo).sort((a,b)=>Math.abs(N(a.k)-d.k)-Math.abs(N(b.k)-d.k))[0];
   if(!s||Math.abs(N(s.k)-d.k)>Math.max(step*1.01,S*0.02)){ok=false;break;}
   pernas.push({tipo:d.tipo,lado:d.lado,qtd:d.qtd||1,k:R(N(s.k),2),premio:R(d.lado>0?N(s.a):N(s.b),2),cod:String(s.c||'')||null});
  }
  // a geometria tem de sobreviver ao "encaixe" nos strikes da grade (nada de duas pernas no mesmo strike)
  if(ok){const ord=defs.map((d,i)=>[d.k,pernas[i].k]).sort((a,b)=>a[0]-b[0]);for(let i=1;i<ord.length;i++)if(ord[i][0]>ord[i-1][0]&&!(ord[i][1]>ord[i-1][1]))ok=false;}
  if(ok)return {pernas,real:true};
 }
 const bs=bsOpcao();
 if(!bs||!(sigma>0)||!(S>0))return null;
 const pernas=defs.map(d=>{
  const p=bs({tipo:d.tipo==='P'?'put':'call',S,K:d.k,dias,r,sigma});
  return {tipo:d.tipo,lado:d.lado,qtd:d.qtd||1,k:R(d.k,2),premio:p&&Number.isFinite(p.preco)?Math.max(0.01,R(p.preco,2)):null,cod:null};
 });
 if(pernas.some(p=>!(p.premio>0)))return null;
 return {pernas,real:false};
}
function txtPerna(p){return (p.lado>0?'Compra ':'Venda ')+(N(p.qtd)>1?p.qtd+' ':'')+(p.tipo==='C'?'call':'put')+' K '+fmt(p.k)+' a R$ '+fmt(p.premio);}
/**
 * Monta uma estrutura v1501 a partir do spot e da volatilidade. familia: credito_put | credito_call | borboleta | condor | strangle.
 * ctx = {ticker,S,sigma,venc,nowMs,opgRow,r,selic,volFonte,iv,hv,dataBalanco}. Retorna {ok:true,est} ou {ok:false,erro}.
 */
function montarEstruturaOpcoes(familia,ctx={}){
 const S=N(ctx.S),sigma=N(ctx.sigma),nowMs=Number.isFinite(ctx.nowMs)?ctx.nowMs:Date.now();
 if(!(S>0))return {ok:false,erro:'Sem spot ao vivo.'};
 const venc=ctx.venc||proximoVencimentoOpcoes();
 const dias=diasCorridosAte(venc,nowMs)||30;
 const tx=Number.isFinite(ctx.r)?{r:ctx.r,selic:ctx.selic??null}:taxaOpc(ctx);
 const step=passoStrikeOpc(S),atm=roundStrike(S);
 const sd=sigma>0?S*sigma*Math.sqrt(dias/365):S*0.06;
 const pc={S,sigma,dias,r:tx.r,venc,opgRow:ctx.opgRow||null};
 let defs,estrutura,direcao,fam;
 if(familia==='credito_put'){
  const kV=Math.min(roundStrike(S-0.5*sd),R(atm-step,2)),larg=larguraOpc(S,0.04,step);
  defs=[{tipo:'P',lado:1,k:R(kV-larg,2)},{tipo:'P',lado:-1,k:kV}];estrutura=EST_OPC.CREDITO_PUT;direcao='alta';fam='credito';
 }else if(familia==='credito_call'){
  const kV=Math.max(roundStrike(S+0.5*sd),R(atm+step,2)),larg=larguraOpc(S,0.04,step);
  defs=[{tipo:'C',lado:-1,k:kV},{tipo:'C',lado:1,k:R(kV+larg,2)}];estrutura=EST_OPC.CREDITO_CALL;direcao='baixa';fam='credito';
 }else if(familia==='borboleta'){
  const tp=atm>=S?'C':'P',asa=larguraOpc(S,0.04,step);
  defs=[{tipo:tp,lado:1,k:R(atm-asa,2)},{tipo:tp,lado:-1,k:atm,qtd:2},{tipo:tp,lado:1,k:R(atm+asa,2)}];
  estrutura=tp==='C'?EST_OPC.BORBOLETA_CALL:EST_OPC.BORBOLETA_PUT;direcao='neutra';fam='borboleta';
 }else if(familia==='condor'){
  const kVp=Math.min(roundStrike(S-0.75*sd),R(atm-step,2)),kVc=Math.max(roundStrike(S+0.75*sd),R(atm+step,2));
  const larg=larguraOpc(S,0.03,step);
  defs=[{tipo:'P',lado:1,k:R(kVp-larg,2)},{tipo:'P',lado:-1,k:kVp},{tipo:'C',lado:-1,k:kVc},{tipo:'C',lado:1,k:R(kVc+larg,2)}];
  estrutura=EST_OPC.CONDOR;direcao='neutra';fam='condor';
 }else if(familia==='strangle'){
  const kP=Math.min(roundStrike(S-0.35*sd),R(atm-step,2)),kC=Math.max(roundStrike(S+0.35*sd),R(atm+step,2));
  defs=[{tipo:'P',lado:1,k:kP},{tipo:'C',lado:1,k:kC}];estrutura=EST_OPC.STRANGLE;direcao='volatilidade';fam='strangle';
 }else return {ok:false,erro:'Estrutura desconhecida.'};
 if(defs.some(d=>!(d.k>0)))return {ok:false,erro:'Strike inválido para este preço.'};
 const pr=precificarPernasOpc(defs,pc);
 if(!pr)return {ok:false,erro:'Sem volatilidade para o prêmio teórico (nem implícita do Profit nem realizada de 20 pregões).'};
 const pernas=pr.pernas,an=analisarPayoff(pernas);
 if(!an)return {ok:false,erro:'Pernas inválidas.'};
 const ks=pernas.map(p=>p.k),largura=fam==='credito'?R(Math.abs(ks[1]-ks[0]),2):fam==='borboleta'?R(ks[1]-ks[0],2):fam==='condor'?R(Math.max(ks[1]-ks[0],ks[3]-ks[2]),2):null;
 // filtros de qualidade calculados
 if(fam==='credito'||fam==='condor'){
  if(!(an.credito>0.03))return {ok:false,erro:'Crédito líquido nulo ou negativo.'};
  const pctLarg=largura>0?an.credito/largura*100:0;
  if(pctLarg<REGRAS_OPC.creditoMinPctLargura)return {ok:false,erro:'Crédito de '+fmt(pctLarg,1)+'% da largura (mínimo '+REGRAS_OPC.creditoMinPctLargura+'%).'};
 }else{
  if(!(an.debito>0.02))return {ok:false,erro:'Débito líquido nulo.'};
 }
 if(fam==='borboleta'&&an.ganhoMax/an.perdaMax<REGRAS_OPC.borboletaMinGanhoRisco)return {ok:false,erro:'Ganho máximo de '+fmt(an.ganhoMax/an.perdaMax,2)+' vezes o risco (mínimo '+fmt(REGRAS_OPC.borboletaMinGanhoRisco,1)+').'};
 if(an.perdaMax===null||!(an.perdaMax>0))return {ok:false,erro:'Perda máxima indefinida: estrutura recusada.'};
 const ageMin=ctx.opgRow?.updated_at?(nowMs-Date.parse(ctx.opgRow.updated_at))/60000:999;
 const fonte=pr.real?(ageMin<=15?'Profit ao vivo':'Profit · fechamento'):'Prêmio teórico (Black-Scholes)';
 const eq=an.equilibrios;
 const distEq=eq.map(x=>R((x/S-1)*100,1));
 const ganhoRisco=an.ganhoMax!=null&&an.perdaMax>0?R(an.ganhoMax/an.perdaMax,2):null;
 const vencBr=String(venc).split('-').reverse().join('/');
 const sgPct=sigma>0?fmt(sigma*100,1)+'%':'N/D';
 const fx=v=>(v>=0?'+':'−')+fmt(Math.abs(v),1)+'%';
 let entrada,invalidacao,tese;
 if(fam==='credito'){
  const kv=pernas.find(p=>p.lado<0).k,kc=pernas.find(p=>p.lado>0).k,alta=direcao==='alta';
  tese='Vende '+(alta?'put':'call')+' K '+fmt(kv)+' / Compra '+(alta?'put':'call')+' K '+fmt(kc)+' · crédito R$ '+fmt(an.credito);
  entrada='Crédito de R$ '+fmt(an.credito)+' = '+fmt(an.credito/largura*100,1)+'% da largura de R$ '+fmt(largura)+' (mínimo '+REGRAS_OPC.creditoMinPctLargura+'%); strike vendido a '+fx((kv/S-1)*100)+' do spot.';
  invalidacao='A tese perde validade com fechamento '+(alta?'abaixo':'acima')+' de R$ '+fmt(kv)+' (strike vendido); a perda cresce até R$ '+fmt(an.perdaMax)+' por opção em R$ '+fmt(kc)+'.';
 }else if(fam==='borboleta'){
  tese=pernas.map(txtPerna).join(' / ');
  entrada='Preço perto do strike central R$ '+fmt(pernas[1].k)+' ('+fx((pernas[1].k/S-1)*100)+' do spot); ganho máximo de '+fmt(ganhoRisco,2)+' vezes o risco se fechar no centro no vencimento.';
  invalidacao='A tese perde validade com fechamento fora da faixa de equilíbrio R$ '+fmt(eq[0])+' a R$ '+fmt(eq[eq.length-1])+'.';
 }else if(fam==='condor'){
  const kp=pernas[1].k,kc=pernas[2].k;
  tese='Vende put K '+fmt(kp)+' e call K '+fmt(kc)+' / Compra put K '+fmt(pernas[0].k)+' e call K '+fmt(pernas[3].k)+' · crédito R$ '+fmt(an.credito);
  entrada='Crédito de R$ '+fmt(an.credito)+' = '+fmt(an.credito/largura*100,1)+'% da asa de R$ '+fmt(largura)+'; ganho máximo com o preço entre R$ '+fmt(kp)+' e R$ '+fmt(kc)+' ('+fx((kp/S-1)*100)+' e '+fx((kc/S-1)*100)+').';
  invalidacao='A tese perde validade com fechamento fora dos strikes vendidos (R$ '+fmt(kp)+' ou R$ '+fmt(kc)+'); a perda para em R$ '+fmt(an.perdaMax)+' por opção nas asas compradas.';
 }else{
  const db=ctx.dataBalanco?String(ctx.dataBalanco).slice(0,10).split('-').reverse().join('/'):'—';
  tese='Compra put K '+fmt(pernas[0].k)+' e call K '+fmt(pernas[1].k)+' · débito R$ '+fmt(an.debito);
  entrada='Balanço em '+db+'; precisa de movimento além de '+fx(distEq[0])+' ou '+fx(distEq[distEq.length-1])+' até o vencimento.';
  invalidacao='Saída por tempo: desmontar no 1º pregão depois do balanço (a implícita costuma cair após a divulgação). Perda máxima = débito de R$ '+fmt(an.debito)+'.';
 }
 const est={
  familia:fam,estrutura,direcao,vencimento:venc,diasAteVenc:R(dias,0),
  spot:R(S,2),pernas,largura,
  debito:an.debito,credito:an.credito,custoLiquido:an.custo,
  riscoMax:an.perdaMax,perdaMax:an.perdaMax,ganhoMax:an.ganhoMax,ganhoIlimitado:an.ganhoIlimitado,ganhoNaQuedaMax:fam==='strangle'?an.ganhoNaQuedaMax:null,
  equilibrios:eq,equilibriosDistPct:distEq,breakeven:eq[0]??null,payoff:ganhoRisco,
  // trava com crédito é vertical: strike comprado e vendido têm sentido (gráfico e motor); nas outras, as pernas mandam
  strikeCompra:fam==='credito'?pernas.find(p=>p.lado>0).k:null,strikeVenda:fam==='credito'?pernas.find(p=>p.lado<0).k:null,
  codCompra:fam==='credito'?(pernas.find(p=>p.lado>0).cod||null):null,codVenda:fam==='credito'?(pernas.find(p=>p.lado<0).cod||null):null,
  sigma:sigma>0?R(sigma,4):null,volFonte:ctx.volFonte||null,iv:ctx.iv??null,hv:ctx.hv??null,selic:tx.selic,
  fonte,precoReal:pr.real,
  criterioEntrada:entrada,invalidacao,tese,
  dataBalanco:fam==='strangle'?(ctx.dataBalanco||null):null,
  premioTxt:pr.real?'Bid/Ask da grade do Profit (compra no Ask, venda no Bid).':'Black-Scholes com vol. '+sgPct+' ('+(ctx.volFonte||'sem fonte')+'), Selic '+fmt(tx.selic,2)+'% e '+fmt(dias,0)+' dias corridos até '+vencBr+'.'
 };
 try{
  const canon=canonicasOpc();
  const estId=MAPA_FAMILIA_MANUAL_OPC[familia];
  if(canon&&estId&&typeof canon.avaliarEstruturaOpcoesManual==='function'){
   est.manualCanonica=canon.avaliarEstruturaOpcoesManual(estId,{
    S,sigma:sigma>0?sigma:0.30,r:tx.r,dias:Math.max(1,R(dias,0)),
    cadeiaDisponivel:Boolean(ctx.opgRow),
    bidAskValido:Boolean(pr.real),
    multiplicador:100,
    pernas:pernas.map(p=>({tipo:p.tipo,lado:p.lado,k:p.k,dias:Math.max(1,R(dias,0)),qtd:p.qtd||1,premio:p.premio}))
   });
  }
 }catch(_){}
 return {ok:true,est};
}
/** Lê a agenda de balanços que o app já tem: calendário injetado, Balanços B3 (CVM/TradingView, "diario-bal") e consenso. */
function agendaBalancosOpc(opts={}){
 const out={};
 const add=(tk,d)=>{const t=String(tk||'').toUpperCase().trim(),ds=String(d||'').slice(0,10);if(!t||!/^\d{4}-\d{2}-\d{2}$/.test(ds))return;if(!out[t]||ds<out[t])out[t]=ds;};
 const cal=opts.calendarioBalancos||root.DiarioCalendarioBalancos||null;
 if(Array.isArray(cal))cal.forEach(x=>add(x?.ticker||x?.codigo||x?.tk,x?.data||x?.date||x?.divulgacao||x?.d));
 else if(cal&&typeof cal==='object')Object.entries(cal).forEach(([k,v])=>add(k,v));
 if(!opts.calendarioBalancos){
  const bal=lsGet('diario-bal',null);
  (Array.isArray(bal?.proximos)?bal.proximos:[]).forEach(x=>add(x?.tk,x?.d));
  try{const cb=root.DiarioConsensoBtc?.dados?.()||root.DiarioConsensoBtc||null;const c=cb?.consenso_br;if(c&&typeof c==='object')for(const [k,v] of Object.entries(c))if(v&&v.proxBalanco)add(k,v.proxBalanco);}catch(_){}
 }
 return out;
}
function balancoDoAtivoOpc(tk,agenda,nowMs=Date.now()){
 const T=String(tk||'').toUpperCase(),rz=raizCodigo(T);
 let d=agenda[T]||null;
 if(!d)for(const [k,v] of Object.entries(agenda))if(raizCodigo(k)===rz&&(!d||v<d))d=v;
 if(!d)return null;
 const t=Date.parse(d+'T12:00:00Z');
 return Number.isFinite(t)?{data:d,dias:Math.ceil((t-nowMs)/86400000)}:null;
}
/**
 * Gera as ideias v1501 (pura, sem gravar): quem entra em cada estrutura e por quê.
 * avaliados: saída de avaliarQuantAcao (já sem duplicidade de raiz). ctx: {opgMap, spot(tk), regime, nowMs, opts, elegivel(a)}.
 * Retorna {ideias:[{a,familia,est,motivo}], semVol:[tickers], recusadas:[{ticker,familia,erro}]}.
 */
function ideiasEstrategiasOpcoes(avaliados,ctx={}){
 const opts=ctx.opts||{},nowMs=Number.isFinite(ctx.nowMs)?ctx.nowMs:Date.now();
 const opgMap=ctx.opgMap||new Map(),spotDe=typeof ctx.spot==='function'?ctx.spot:(()=>null);
 const regime=ctx.regime||{codigo:'neutro'},def=regime.codigo==='defensivo';
 const agenda=agendaBalancosOpc(opts);
 const tx=taxaOpc(opts);
 const liquidoOpc=a=>opgMap.has(a.ticker)||OPCOES_LIQUIDAS.has(a.ticker);
 const elegivel=typeof ctx.elegivel==='function'?ctx.elegivel:(a=>a.preco>=5&&(liquidoOpc(a)||a.liquidez>=15e6)&&a.saude5>=2.4);
 const ideias=[],semVol=new Set(),recusadas=[];
 const usados=new Set(ctx.usados||[]);
 const tenta=(a,familia,motivo,extra={})=>{
  const chave=a.raiz+'|'+({credito_put:'alta',credito_call:'baixa',borboleta:'neutra',condor:'neutra',strangle:'volatilidade'}[familia]);
  if(usados.has(chave))return false;
  const opgRow=opgMap.get(a.ticker)||null;
  const S=opgRow&&N(opgRow.spot)>0?N(opgRow.spot):spotDe(a.ticker);
  if(!(S>0))return false;
  const vol=volatilidadeOpcao(a.ticker,opgRow,opts,nowMs);
  if(extra.checaVol&&!extra.checaVol(vol))return false;
  const venc=extra.venc||vencGradeOpc(opgRow,nowMs)||proximoVencimentoOpcoes();
  const r=montarEstruturaOpcoes(familia,{S,sigma:vol.sigma,venc,nowMs,opgRow,r:tx.r,selic:tx.selic,volFonte:vol.fonte,iv:vol.iv,hv:vol.hv,dataBalanco:extra.dataBalanco});
  if(!r.ok){if(!(vol.sigma>0)&&!(opgRow&&seriesGradeOpc(opgRow,venc).length))semVol.add(a.ticker);else recusadas.push({ticker:a.ticker,familia,erro:r.erro});return false;}
  usados.add(chave);
  let manualV16=null;
  try{
   const canon=canonicasOpc();
   if(canon&&Array.isArray(a.candles)&&a.candles.length>=25){
    const sCan=canon.avaliarSinalCanonico('pisani',a.candles,{timeframe:'1d'});
    manualV16=canon.consumirParaOpcoes(sCan,{
     S,sigma:vol.sigma||0.30,iv:vol.iv,hv:vol.hv,
     cadeiaDisponivel:Boolean(opgRow),bidAskValido:Boolean(r.est?.precoReal),
     multiplicador:100,estruturaPreferida:MAPA_FAMILIA_MANUAL_OPC[familia]
    });
   }
  }catch(_){}
  ideias.push({a,familia,est:r.est,vol,motivo:motivo(vol,r.est),manualV16});
  return true;
 };
 const fmtV=v=>v.razao!=null?' Implícita ÷ realizada: '+fmt(v.razao,2)+'×.':v.fonte?' Volatilidade: '+v.fonte+' '+fmt(v.sigma*100,1)+'%.':'';
 const vendeOk=v=>v.razao===null||v.razao>=REGRAS_OPC.vendaIvHvMin;
 const pc=(v,d=1)=>v===null?'N/D':(v>=0?'+':'−')+fmt(Math.abs(v),d)+'%';
 const ord=(a,b)=>((opgMap.has(b.ticker)?15:0)+(N(b.scoreMensal)||0))-((opgMap.has(a.ticker)?15:0)+(N(a.scoreMensal)||0));
 const base=(Array.isArray(avaliados)?avaliados:[]).filter(a=>a&&a.ticker);
 const semBal=base.filter(a=>elegivel(a)&&!proximoBalancoDias(a.ticker,{...opts,calendarioBalancos:opts.calendarioBalancos||Object.entries(agenda).map(([ticker,data])=>({ticker,data})),nowMs}).bloqueado);
 // 1) Trava com crédito: put vendida na tendência de alta; call vendida na de baixa (vende prêmio só com implícita ≥ realizada)
 const nPut=def?1:2,nCall=def?2:1;
 let c=0;
 for(const a of semBal.filter(a=>a.saude5>=3.1&&a.mm200!==null&&a.mm200>0&&a.mom!==null&&a.mom>=0).sort(ord)){
  if(c>=nPut)break;
  if(tenta(a,'credito_put',(v)=>'Tendência de alta: preço '+pc(a.mm200)+' da MM200, momentum '+pc(a.mom)+' e Saúde '+fmt(a.saude5,1)+'/5.'+fmtV(v),{checaVol:vendeOk}))c++;
 }
 c=0;
 for(const a of semBal.filter(a=>a.mm200!==null&&a.mm200<-6&&a.mom!==null&&a.mom<-8).sort((x,y)=>(N(x.scoreMensal)||0)-(N(y.scoreMensal)||0))){
  if(c>=nCall)break;
  if(tenta(a,'credito_call',(v)=>'Tendência de baixa: preço '+pc(a.mm200)+' da MM200 e momentum '+pc(a.mom)+'.'+fmtV(v),{checaVol:vendeOk}))c++;
 }
 // 2) Condor de ferro: lateral e em ativos com mercado de opções líquido (BOVA11, PETR4, VALE3… primeiro)
 const prio=t=>{const i=CONDOR_PRIORIDADE.indexOf(t);return i<0?99:i;};
 c=0;
 for(const a of semBal.filter(a=>liquidoOpc(a)&&a.mm200!==null&&Math.abs(a.mm200)<=REGRAS_OPC.condorMm200&&a.mom!==null&&Math.abs(a.mom)<=REGRAS_OPC.condorMom)
  .sort((x,y)=>prio(x.ticker)-prio(y.ticker)||(opgMap.has(y.ticker)?1:0)-(opgMap.has(x.ticker)?1:0)||(N(y.liquidez)||0)-(N(x.liquidez)||0))){
  if(c>=2)break;
  if(tenta(a,'condor',(v)=>'Lateral: preço '+pc(a.mm200)+' da MM200 e momentum '+pc(a.mom)+' (limites ±'+REGRAS_OPC.condorMm200+'% e ±'+REGRAS_OPC.condorMom+'%); opções líquidas'+(opgMap.has(a.ticker)?' na grade do Profit':'')+'.'+fmtV(v),{checaVol:vendeOk}))c++;
 }
 // 3) Borboleta: lateral mais estreita (aposta no preço parado perto do strike central)
 c=0;
 for(const a of semBal.filter(a=>a.mm200!==null&&Math.abs(a.mm200)<=REGRAS_OPC.lateralMm200&&a.mom!==null&&Math.abs(a.mom)<=REGRAS_OPC.lateralMom).sort(ord)){
  if(c>=2)break;
  if(tenta(a,'borboleta',(v)=>'Lateral estreita: preço '+pc(a.mm200)+' da MM200 e momentum '+pc(a.mom)+' (limites ±'+REGRAS_OPC.lateralMm200+'% e ±'+REGRAS_OPC.lateralMom+'%).'+fmtV(v)))c++;
 }
 // 4) Strangle comprado antes do balanço (agenda Balanços B3 / CVM): balanço em 2 a 10 dias e vencimento depois dele
 c=0;
 const comBal=base.filter(a=>a.preco>=5&&liquidoOpc(a)).map(a=>({a,b:balancoDoAtivoOpc(a.ticker,agenda,nowMs)}))
  .filter(x=>x.b&&x.b.dias>=REGRAS_OPC.strangleDiasMin&&x.b.dias<=REGRAS_OPC.strangleDiasMax)
  .sort((x,y)=>x.b.dias-y.b.dias||(N(y.a.liquidez)||0)-(N(x.a.liquidez)||0));
 for(const {a,b} of comBal){
  if(c>=2)break;
  const opgRow=opgMap.get(a.ticker)||null;
  const minIso=new Date(Date.parse(b.data+'T12:00:00Z')+2*86400000).toISOString().slice(0,10);
  const venc=vencGradeOpc(opgRow,nowMs,minIso)||vencimentoAposOpc(b.data,3);
  if(tenta(a,'strangle',(v)=>'Balanço em '+b.data.split('-').reverse().join('/')+' ('+b.dias+' dias corridos).'+fmtV(v)+(v.razao===null?' Sem implícita da grade: o prêmio teórico com a realizada tende a sair abaixo do preço de tela antes do balanço.':''),
   {venc,dataBalanco:b.data,checaVol:v=>v.razao===null||v.razao<=REGRAS_OPC.strangleIvHvMax}))c++;
 }
 return {ideias,semVol:[...semVol],recusadas};
}
/** Valor de desmontagem por opção agora: Bid/Ask da grade quando todas as pernas têm código; senão Black-Scholes. */
function valorAtualEstrutura(o,S,opgRow,nowMs=Date.now()){
 const ps=Array.isArray(o.pernas)?o.pernas:[];
 if(opgRow&&Array.isArray(opgRow.series)&&ps.length&&ps.every(p=>p.cod)){
  let v=0,ok=true;
  for(const p of ps){
   const s=opgRow.series.find(x=>x&&x.c===p.cod);
   const px=s?(p.lado>0?N(s.b):N(s.a)):null;
   if(!(px>=0)||(p.lado<0&&!(px>0))){ok=false;break;}
   v+=(p.lado>0?1:-1)*(N(p.qtd)||1)*px;
  }
  if(ok)return {valor:v,fonte:'Profit ao vivo'};
 }
 const bs=bsOpcao(),dias=diasCorridosAte(o.vencimento,nowMs);
 if(bs&&N(o.sigma)>0&&dias){
  const r=taxaOpc({}).r;let v=0;
  for(const p of ps){const q=bs({tipo:p.tipo==='P'?'put':'call',S,K:p.k,dias,r,sigma:N(o.sigma)});v+=(p.lado>0?1:-1)*(N(p.qtd)||1)*(q?.preco||0);}
  return {valor:v,fonte:'Prêmio teórico (Black-Scholes)'};
 }
 // sem modelo: valor intrínseco (equivale ao vencimento hoje)
 return {valor:payoffEstrutura(ps,S)+ps.reduce((s,p)=>s+(p.lado>0?1:-1)*(N(p.qtd)||1)*(N(p.premio)||0),0),fonte:'valor intrínseco'};
}
/** Retorno sobre a perda máxima (o risco da estrutura), em %. */
function retornoEstruturaPct(o,valorAtual){
 const custo=N(o.custoLiquido)??((o.pernas||[]).reduce((s,p)=>s+(p.lado>0?1:-1)*(N(p.qtd)||1)*(N(p.premio)||0),0));
 const risco=N(o.perdaMax??o.riscoMax);
 return risco>0?R(((valorAtual-custo)/risco)*100,1):0;
}

/** Campos extras das estruturas v1501 para o Telegram e para o motor derivativos (nada de stop, alvo ou parcial). */
function camposEstruturaTg(op){
 if(!op||!Array.isArray(op.pernas)||!op.pernas.length)return {};
 return {familia:op.familia,pernas:op.pernas.map(p=>({tipo:p.tipo,lado:p.lado,qtd:p.qtd||1,k:p.k,premio:p.premio,cod:p.cod||null})),
  perdaMax:op.perdaMax,credito:op.credito,custoLiquido:op.custoLiquido,ganhoIlimitado:!!op.ganhoIlimitado,ganhoNaQuedaMax:op.ganhoNaQuedaMax,
  equilibrios:op.equilibrios,criterioEntrada:op.criterioEntrada,invalidacao:op.invalidacao,dataBalanco:op.dataBalanco||null,sigma:op.sigma,volFonte:op.volFonte};
}
/** Marcação diária das estruturas com pernas: valor de desmontagem (grade ou Black-Scholes), vencimento e saída do strangle após o balanço. */
function marcarEstruturaPernas(o,px,opgRow,nowMs,agora){
 const v=valorAtualEstrutura(o,px,opgRow,nowMs);
 o.retornoPct=retornoEstruturaPct(o,v.valor);
 o.marcacao=v.fonte;
 if(v.fonte==='Profit ao vivo')o.fonte='Profit ao vivo';
 const venceu=Date.parse(o.vencimento)<=nowMs;
 // strangle pré-balanço: saída por tempo no 1º pregão depois da divulgação (fim do dia seguinte ao balanço, 17h de Brasília)
 const posBalanco=o.familia==='strangle'&&o.dataBalanco&&nowMs>=Date.parse(String(o.dataBalanco).slice(0,10)+'T20:00:00Z')+86400000;
 if(!venceu&&!posBalanco)return;
 let valorFinal=v.valor,motivo='saída por tempo após o balanço';
 if(venceu){
  valorFinal=payoffEstrutura(o.pernas,px)+(N(o.custoLiquido)||0);
  o.retornoPct=retornoEstruturaPct(o,valorFinal);
  motivo='vencimento';
 }
 o.status='encerrada';o.encerradaEm=agora;o.motivoEncerramento=motivo;o.valorFinal=R(valorFinal,2);
 tgEnviarEvento({
  id:'opc-out-'+o.id,tipo:'saida',
  payload:{
   categoria:'opcoes',ticker:o.ticker,market:'BR',estrutura:o.estrutura,vencimento:o.vencimento,
   criadaEm:o.criadaEm,encerradaEm:agora,
   duracaoDias:R(Math.max(1,(nowMs-Date.parse(o.criadaEm||agora))/86400000),1),
   spotEntrada:o.spotEntrada,spotSaida:px,debito:o.debito,valorIntrinseco:R(valorFinal,2),
   retornoPct:o.retornoPct,motivo,explicacaoOriginal:o.explicacao||'',
   ...camposEstruturaTg(o),
   pulso:root.__pulsoSnap||null
  }
 });
}

/* v1515: Adaptador reutilizável para o componente visual DiarioCarteiraCards (preserva 100% dos dados, cálculos e botões). */
function ccApi(){return root.DiarioCarteiraCards||null;}
function ccSeries(item){
 if(Array.isArray(item?.sparkline)&&item.sparkline.length>=2)return item.sparkline;
 if(Array.isArray(item?.hist)&&item.hist.length>=2)return item.hist.map(x=>typeof x==='number'?x:N(x?.c??x?.v??x?.p)).filter(v=>v>0);
 return null;
}
function ccFmtSignMoney(v,cur='R$'){
 if(v==null||!Number.isFinite(Number(v)))return '—';
 const n=Number(v);return (n>=0?'+':'−')+cur+' '+fmt(Math.abs(n),2);
}
function ccFmtSignPct(v,dec=2){
 if(v==null||!Number.isFinite(Number(v)))return '—';
 const n=Number(v);return (n>=0?'+':'−')+fmt(Math.abs(n),dec)+'%';
}

let __diagEstOpc=null;
/* v1501: badge CALL/PUT padronizada (CLAUDE.md §2): verde-escuro translúcido para CALL, vermelho-escuro para PUT, sem reticências. */
function badgeOpc(tipo){return tipo==='P'?'<span class="rtq-opt-badge put">PUT</span>':'<span class="rtq-opt-badge call">CALL</span>';}
/** Card das estruturas com pernas (trava com crédito, borboleta, condor de ferro, strangle pré-balanço). */
function cardEstruturaOpc(o,{logoTk,realMap,dimOp,ctxAvOp,isProf}){
 const vencBr=String(o.vencimento||'').split('-').reverse().join('/');
 const eqs=(o.equilibrios||[]).map((x,i)=>'R$ '+fmt(x)+(o.equilibriosDistPct?.[i]!=null?' <small>('+(o.equilibriosDistPct[i]>=0?'+':'−')+fmt(Math.abs(o.equilibriosDistPct[i]),1)+'%)</small>':'')).join(' · ');
 const cred=N(o.credito)>0;
 const ganho=o.ganhoIlimitado?'Sem teto na alta'+(N(o.ganhoNaQuedaMax)>0?' · até R$ '+fmt(o.ganhoNaQuedaMax)+' na queda':''):'R$ '+fmt(o.ganhoMax)+(o.payoff!=null?' <small>('+fmt(o.payoff,2)+' vezes o risco)</small>':'');
 const pernas='<ul class="rtq-pernas" aria-label="Pernas da estrutura">'+o.pernas.map(p=>
  '<li>'+badgeOpc(p.tipo)+'<b>'+(p.lado>0?'Compra':'Venda')+(N(p.qtd)>1?' '+p.qtd+'×':'')+'</b><span>K '+fmt(p.k)+'</span><span>R$ '+fmt(p.premio)+'</span>'+(p.cod?'<code>'+E(p.cod)+'</code>':'')+'</li>').join('')+'</ul>';
 const d=o.status==='ativa'&&dimOp?.porId?.get(o.id);
 const fam=FAMILIAS_OPC[o.familia]||'Estrutura';
 const cc=ccApi();
 const actsOpc='<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(o.ticker)+'" data-rtq-tipo="opcoes">Avaliar c/ Áurea</button><button type="button" class="btn s" data-rtq-diario-op="'+E(o.id)+'" title="Abrir no seu Diário (Trades) pré-preenchido">✍ Diário</button><button type="button" class="btn s" data-rtq-tg-op="'+E(o.id)+'">✈ Telegram</button>';
 const extraOpc=pernas+
  '<p class="rtq-meta">'+E(fam)+' · '+E(o.fonte||'')+(o.marcacao&&o.marcacao!==o.fonte?' · marcação: '+E(o.marcacao):'')+' · '+E(o.premioTxt||'')+'</p>'+
  (d?'<p class="rtq-meta rtq-dim">💼 Pelo capital: '+(d.lotes?'<b>'+d.lotes+' lote'+(d.lotes>1?'s':'')+' ('+d.qtd+' opções por perna)</b> · perda máxima total R$ '+fmt(d.alocado,2)+(o.ganhoIlimitado?'':' · ganho máx. R$ '+fmt(d.ganhoMax,2)):E(d.motivo))+'</p>':'')+
  (o.status==='ativa'?avisosMesaHtml(avisosMesaCard(o,'opcoes',ctxAvOp)):'')+
  (o.criterioEntrada?'<p class="rtq-meta"><b>Entrada:</b> '+E(o.criterioEntrada)+'</p>':'')+
  (o.invalidacao?'<p class="rtq-meta"><b>Invalidação:</b> '+E(o.invalidacao)+'</p>':'')+
  (o.status!=='ativa'&&o.motivoEncerramento?'<p class="rtq-meta" role="status">Encerrada: '+E(o.motivoEncerramento)+'.</p>':'');
 if(cc){
  const strikes=(o.pernas||[]).map(p=>fmt(p.k)).join(' / ');
  return cc.renderCard({
   modalidade:'opcoes',cardClass:'rtq-card-opcoes',
   logoHtml:logoTk(o.ticker,36),ticker:o.ticker,company:o.estrutura,
   subline:'Venc. '+vencBr+(o.criadaEm?' · Ent. '+fmtDataCurta(o.criadaEm):''),
   categoryHtml:'<span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · '+(isProf?'PROFIT':'TEÓRICO')+'</span>',
   badgesHtml:seloCarteiraReal(o.ticker,realMap,'R$'),
   price:'R$ '+fmt(o.spotAtual),pctLabel:ccFmtSignPct(o.retornoPct||0,1),isPos:(o.retornoPct||0)>=0,
   finRes:(cred?'Crédito ':'Débito ')+'R$ '+fmt(cred?o.credito:o.debito),finResTone:'neu',
   sparkline:ccSeries(o),
   kpis:[
    {label:'Tipo',value:fam},
    {label:'Strike',value:strikes||'—'},
    {label:'Vencimento',value:vencBr},
    {label:'Prêmio',value:'R$ '+fmt(cred?o.credito:o.debito)},
    {label:'Débito / Crédito',value:cred?'Crédito':'Débito'},
    {label:'Risco máx.',value:'R$ '+fmt(o.perdaMax),tone:'neg'},
    {label:'Ganho máx.',html:ganho,tone:'pos'},
    {label:'Breakeven',html:eqs||'—'},
    {label:'Payoff',value:o.payoff!=null?fmt(o.payoff,2)+'×':'—'}
   ],
   extraHtml:extraOpc,whyText:o.explicacao||o.tese||'',actionsHtml:actsOpc
  });
 }
 return '<article class="rtq-card rtq-card-opcoes"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(o.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · '+(isProf?'PROFIT':'TEÓRICO')+'</span> '+seloCarteiraReal(o.ticker,realMap,'R$')+' <b>'+E(o.ticker)+'</b> <small>'+E(o.estrutura)+' · Venc. '+E(vencBr)+(o.criadaEm?' · Ent. '+E(fmtDataCurta(o.criadaEm)):'')+'</small></div></div><span class="rtq-pill '+(o.retornoPct>=0?'ativa':'stopada')+'">'+(o.retornoPct>=0?'+':'−')+fmt(Math.abs(o.retornoPct||0),1)+'%</span></div>'+
  extraOpc+'<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(o.explicacao||o.tese||'')+'</div><div class="rtq-acts">'+actsOpc+'</div></article>';
}
/** Resumo por estratégia (quantas ativas de cada) e o que ficou de fora na última varredura, com o motivo calculado. */
function renderResumoEstrategiasOpc(ops){
 const atv=(ops||[]).filter(o=>o&&o.status==='ativa');
 const cnt=k=>atv.filter(o=>k==='trava'?!(Array.isArray(o.pernas)&&o.pernas.length):o.familia===k).length;
 const itens=[['trava','Trava com débito'],['credito',FAMILIAS_OPC.credito],['borboleta',FAMILIAS_OPC.borboleta],['condor',FAMILIAS_OPC.condor],['strangle',FAMILIAS_OPC.strangle]];
 const dg=__diagEstOpc;
 const fora=dg?[
  dg.semVol?.length?'Sem volatilidade no aparelho (nem implícita do Profit nem realizada de 20 pregões): '+dg.semVol.slice(0,8).join(', ')+(dg.semVol.length>8?' e mais '+(dg.semVol.length-8):'')+'. A vol. realizada é buscada uma vez por dia e a varredura refeita.':'',
  dg.recusadas?.length?'Recusadas pelos filtros: '+dg.recusadas.slice(0,5).map(x=>x.ticker+' ('+(FAMILIAS_OPC[{credito_put:'credito',credito_call:'credito'}[x.familia]||x.familia]||x.familia)+': '+x.erro.replace(/\.$/,'')+')').join('; ')+'.':''
 ].filter(Boolean):[];
 return '<section class="rtq-desk-banner rtq-opc-familias" aria-label="Estratégias de opções"><div class="rtq-opc-chips">'+itens.map(([k,l])=>'<span class="rtq-pill">'+E(l)+' · <b>'+cnt(k)+'</b></span>').join('')+'</div>'+
  '<p class="rtq-meta">Entrada: trava com crédito na tendência (put vendida na alta, call vendida na baixa) com crédito ≥ '+REGRAS_OPC.creditoMinPctLargura+'% da largura; condor de ferro no preço lateral (até ±'+REGRAS_OPC.condorMm200+'% da MM200) em ativos com opções líquidas, começando por '+CONDOR_PRIORIDADE.slice(0,3).join(', ')+'; borboleta na lateral estreita (±'+REGRAS_OPC.lateralMm200+'%) com ganho máximo ≥ '+fmt(REGRAS_OPC.borboletaMinGanhoRisco,1)+' vez o risco; strangle comprado com balanço em '+REGRAS_OPC.strangleDiasMin+' a '+REGRAS_OPC.strangleDiasMax+' dias (agenda Balanços B3) e implícita até '+fmt(REGRAS_OPC.strangleIvHvMax,1)+'× a realizada. Venda de prêmio só com implícita ≥ realizada, quando as duas existem. Sem entrada na semana de balanço, exceto o strangle.</p>'+
  (fora.length?fora.map(x=>'<p class="rtq-meta">'+E(x)+'</p>').join(''):'')+'</section>';
}
function syncRadarOpcoes(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return lsGet(K.OPCOES,[]);
 const agora=new Date().toISOString(),vencFallback=proximoVencimentoOpcoes();
 const ops=lsGet(K.OPCOES,[]);
 const regime=opts.regime||lsGet(K.REGIME,null)||{codigo:'neutro'};
 const opgRows=Array.isArray(opts.opgRows)?opts.opgRows:(typeof root.OPG!=='undefined'&&Array.isArray(root.OPG.rows)?root.OPG.rows:[]);
 const opgMap=new Map(opgRows.filter(r=>r&&r.ativo).map(r=>[String(r.ativo).toUpperCase(),r]));
 // v1478: spot das travas vem da grade do Profit ou da cotação ao vivo; nunca do preço do snapshot do screener
 const nowMsOp=Number.isFinite(opts.nowMs)?opts.nowMs:Date.now();
 const pxMap=mapaPrecoVivo('BR',nowMsOp,{...opts,bolsaFechada:!janelaExecucaoAberta('BR',nowMsOp)});

 // 1) Atualizar marcação das estruturas abertas (prefere Bid/Ask real do Profit quando disponível)
 for(const o of ops){
  const opgRow=opgMap.get(o.ticker);
  const px=opgRow&&Number(opgRow.spot)>0?Number(opgRow.spot):pxMap.get(o.ticker);
  if(!(px>0))continue;
  o.spotAtual=R(px,2);
  if(o.status!=='ativa')continue;
  // v1501: estruturas com pernas (crédito, borboleta, condor, strangle) marcam pelo valor de desmontagem de todas as pernas
  if(Array.isArray(o.pernas)&&o.pernas.length){marcarEstruturaPernas(o,px,opgRow,nowMsOp,agora);continue;}
  let marcouProfit=false;
  if(opgRow&&Array.isArray(opgRow.series)&&o.codCompra&&o.codVenda&&o.debito>0){
   const sC=opgRow.series.find(s=>s.c===o.codCompra);
   const sV=opgRow.series.find(s=>s.c===o.codVenda);
   if(sC&&sV&&Number(sC.b)>0&&Number(sV.a)>0){
    const valLiq=Math.max(0,Number(sC.b)-Number(sV.a));
    o.retornoPct=R(((valLiq/o.debito)-1)*100,1);
    o.fonte='Profit ao vivo';
    marcouProfit=true;
   }
  }
  if(!marcouProfit&&o.debito>0){
   const intr=o.estrutura==='Trava de Alta (Call)'
    ?Math.max(0,Math.min(o.largura,px-o.strikeCompra))
    :Math.max(0,Math.min(o.largura,o.strikeCompra-px));
   const valEst=Math.max(0,intr*0.85+(o.debito*0.25));
   o.retornoPct=R(((valEst/o.debito)-1)*100,1);
  }
  if(Date.parse(o.vencimento)<=Date.now()){
   o.status='encerrada';
   const intr=o.estrutura==='Trava de Alta (Call)'
    ?Math.max(0,Math.min(o.largura,px-o.strikeCompra))
    :Math.max(0,Math.min(o.largura,o.strikeCompra-px));
   o.retornoPct=o.riscoMax>0?R(((intr-o.debito)/o.riscoMax)*100,1):0;
   o.encerradaEm=agora;
   tgEnviarEvento({
    id:'opc-out-'+o.id,tipo:'saida',
    payload:{
     categoria:'opcoes',ticker:o.ticker,market:'BR',estrutura:o.estrutura,vencimento:o.vencimento,
     criadaEm:o.criadaEm,encerradaEm:agora,
     duracaoDias:R(Math.max(1,(Date.now()-Date.parse(o.criadaEm||agora))/86400000),1),
     spotEntrada:o.spotEntrada,spotSaida:px,debito:o.debito,valorIntrinseco:R(intr,2),
     retornoPct:o.retornoPct,motivo:'vencimento',explicacaoOriginal:o.explicacao||'',
     pulso:root.__pulsoSnap||null
    }
   });
  }
 }

 // 2) Selecionar oportunidades únicas por raiz (prioriza sinal canônico do Técnico, grade do Profit e bloqueia semana de balanço)
 const sinaisTec=Array.isArray(opts.sinaisTecnico)?opts.sinaisTecnico:lsGet(K.SINAIS_TEC,[]);
 const sigMap=new Map();
 for(const sg of (Array.isArray(sinaisTec)?sinaisTec:[])){
  if(!sg||!sg.ticker||!sg.dir)continue;
  const dirOp=sg.dir==='sell'?'baixa':'alta';
  const k=String(sg.ticker).toUpperCase()+'|'+dirOp;
  if(!sigMap.has(k)||sg.confirmado)sigMap.set(k,sg);
 }
 const elegiveis=dedupPorRaiz(rows.map(r=>avaliarQuantAcao(r,opts))).filter(a=>
  a.preco>=5&&(opgMap.has(a.ticker)||OPCOES_LIQUIDAS.has(a.ticker)||a.liquidez>=15e6)&&a.saude5>=2.4&&!proximoBalancoDias(a.ticker,opts).bloqueado
 );
 const rankAlta=(a,b)=>((sigMap.has(b.ticker+'|alta')?25:0)+(opgMap.has(b.ticker)?15:0)+b.scoreMensal)-((sigMap.has(a.ticker+'|alta')?25:0)+(opgMap.has(a.ticker)?15:0)+a.scoreMensal);
 const rankBaixa=(a,b)=>((sigMap.has(b.ticker+'|baixa')?25:0)+(opgMap.has(b.ticker)?15:0)-b.scoreMensal)-((sigMap.has(a.ticker+'|baixa')?25:0)+(opgMap.has(a.ticker)?15:0)-a.scoreMensal);
 const nAltas=regime.codigo==='defensivo'?2:4;
 const nBaixas=regime.codigo==='defensivo'?4:2;
 const altas=elegiveis.filter(a=>sigMap.has(a.ticker+'|alta')||(a.saude5>=3.1&&(a.mm200===null||a.mm200>-3)&&(a.mom===null||a.mom>=0))).sort(rankAlta).slice(0,nAltas);
 const baixas=elegiveis.filter(a=>sigMap.has(a.ticker+'|baixa')||(a.mm200!==null&&a.mm200<-6&&a.mom!==null&&a.mom<-8)).sort(rankBaixa).slice(0,nBaixas);

 const raizesOpsAtivas=new Set(ops.filter(x=>x.status==='ativa').map(x=>raizCodigo(x.ticker)+'|'+x.direcao));
 const notificarNovaOp=(op)=>{
  tgEnviarEvento({
   id:'opc-in-'+op.dedup,tipo:'entrada',
   payload:{
    categoria:'opcoes',ticker:op.ticker,empresa:op.empresa,market:'BR',criadaEm:op.criadaEm,
    estrutura:op.estrutura,vencimento:op.vencimento,fonte:op.fonte,
    codCompra:op.codCompra,codVenda:op.codVenda,strikeCompra:op.strikeCompra,strikeVenda:op.strikeVenda,
    spotEntrada:op.spotEntrada,riscoMax:op.riscoMax,ganhoMax:op.ganhoMax,breakeven:op.breakeven,
    payoff:op.payoff,ivCompra:op.ivCompra,tese:op.tese,explicacao:op.explicacao,
    direcao:op.direcao,largura:op.largura,debito:op.debito,saude5:op.saude5,mm200:op.mm200,
    ...camposEstruturaTg(op),
    regime:regime?.rotulo||'',pulso:root.__pulsoSnap||null
   }
  });
 };
 const metaOpcaoComum=({sinalSubjacente,ivVerificada=false,statusIv='indisponivel',gregas=null,liquidezVerificada=false,margemB3='Risco máximo travado no débito pago (sem chamada adicional de margem)'})=>({
  sinalSubjacente,ivVerificada,statusIv,gregas,liquidezVerificada,margemB3
 });
 const resolverHv20=(tk)=>{
  const dirHv=Number(opts.hvMap?.[tk]);
  if(Number.isFinite(dirHv)&&dirHv>0)return dirHv;
  try{
   const vo=volOpcMod();
   const hvA=Number(vo?.hvAtual?.(tk));
   if(Number.isFinite(hvA)&&hvA>0)return hvA;
   const cs=typeof candlesFechados==='function'?candlesFechados(tk,'BR',opts):null;
   if(Array.isArray(cs)&&cs.length>=21&&typeof vo?.hv==='function'){
    const calc=Number(vo.hv(cs.map(x=>x.c)));
    if(Number.isFinite(calc)&&calc>0)return calc>3?calc:R(calc*100,1);
   }
  }catch{}
  return null;
 };
 const criarEstrutura=(a,tipo)=>{
  const opgRow=opgMap.get(a.ticker);
  const sgCanon=sigMap.get(a.ticker+'|'+tipo)||null;
  const sinalSubjacente=sgCanon
   ?{origem:'tecnico_canonico',dir:sgCanon.dir,estagio:sgCanon.estagio,nota:sgCanon.nota,gatilho:sgCanon.gatilho,stop:sgCanon.stop,alvo1:sgCanon.alvo1,rr:sgCanon.rr,confirmado:!!sgCanon.confirmado,geradoEm:sgCanon.geradoEm||sgCanon.em||null}
   :{origem:'screener_fallback',motivo:'Sem sinal canônico recente do Técnico para este ativo/direção'};
  const hv20=resolverHv20(a.ticker);
  const real=montarTravaProfit(opgRow,tipo,{hv20,minVol:opts.minVol,minOi:opts.minOi,exigirFiltroIv:opts.exigirFiltroIv,ignorarFiltroIv:opts.ignorarFiltroIv});
  const venc=real?real.vencimento:vencFallback;
  const dedup=a.ticker+'|'+tipo+'|'+venc;
  if(ops.some(x=>x.dedup===dedup)||raizesOpsAtivas.has(a.raiz+'|'+tipo))return;
  raizesOpsAtivas.add(a.raiz+'|'+tipo);

  if(real){
   const est=tipo==='alta'?'Trava de Alta (Call)':'Trava de Baixa (Put)';
   const explicacao='Montada com prêmios reais da grade do seu Profit ('+real.codCompra+' a R$ '+fmt(real.premioCompra)+' / '+real.codVenda+' a R$ '+fmt(real.premioVenda)+'). Risco máximo travado em R$ '+fmt(real.riscoMax)+' para ganho potencial de R$ '+fmt(real.ganhoMax)+' (payoff '+fmt(real.payoff,2)+'x)'+(real.ivCompra?' · IV '+fmt(real.ivCompra,1)+'%':'')+(sgCanon?' · Sinal canônico Técnico ('+sgCanon.estagio+', nota '+fmt(sgCanon.nota,1)+')':'')+'. '+a.motivo+'.';
   const op={
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,estrutura:est,direcao:tipo,status:'ativa',simulada:true,saude5:a.saude5,mm200:a.mm200,
    fonte:real.fonte,codCompra:real.codCompra,codVenda:real.codVenda,ivCompra:real.ivCompra,ivVenda:real.ivVenda,ivHvRatio:real.ivHvRatio,
    ...metaOpcaoComum({sinalSubjacente,ivVerificada:real.ivVerificada,statusIv:real.statusIv,gregas:real.gregas,liquidezVerificada:real.liquidezVerificada,margemB3:real.margemB3}),
    criadaEm:agora,vencimento:venc,dte:real.dte,spotEntrada:real.spot,spotAtual:real.spot,
    strikeCompra:real.strikeCompra,strikeVenda:real.strikeVenda,largura:real.largura,
    debito:real.debito,riscoMax:real.riscoMax,ganhoMax:real.ganhoMax,breakeven:real.breakeven,
    payoff:real.payoff,retornoPct:0,
    tese:'Compra '+real.codCompra+' (K '+fmt(real.strikeCompra)+') / Venda '+real.codVenda+' (K '+fmt(real.strikeVenda)+')',
    explicacao
   };
   ops.unshift(op);
   notificarNovaOp(op);
   return;
  }

  if(opts.soPrecoReal){raizesOpsAtivas.delete(a.raiz+'|'+tipo);return;} // v1752: o app não abre mais trava com prêmio estimado
  // v1478: estimativa sem Profit usa o spot ao vivo; sem cotação ao vivo, não monta (tenta na próxima varredura)
  const spot=pxMap.get(a.ticker);
  if(!(spot>0)){raizesOpsAtivas.delete(a.raiz+'|'+tipo);return;}
  a={...a,preco:spot};
  const step=passoStrike(a.preco);
  const metaEst=metaOpcaoComum({sinalSubjacente,ivVerificada:false,statusIv:'indisponivel',gregas:null,liquidezVerificada:false});
  if(tipo==='alta'){
   const k1=roundStrike(a.preco),k2=roundStrike(a.preco+Math.max(step*2,a.preco*0.06));
   const largura=R(k2-k1,2);if(!(largura>0))return;
   const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2),be=R(k1+debito,2),payoff=R(ganhoMax/debito,2);
   const op={
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,estrutura:'Trava de Alta (Call)',direcao:'alta',status:'ativa',simulada:true,saude5:a.saude5,mm200:a.mm200,
    fonte:'Estimativa (conecte Profit)',codCompra:null,codVenda:null,ivCompra:null,
    ...metaEst,
    criadaEm:agora,vencimento:venc,spotEntrada:a.preco,spotAtual:a.preco,
    strikeCompra:k1,strikeVenda:k2,largura,debito,riscoMax:debito,ganhoMax,breakeven:be,
    payoff,retornoPct:0,
    tese:'Compra Call K '+fmt(k1)+' / Venda Call K '+fmt(k2),
    explicacao:'Trava de Alta de risco definido escolhida pela confluência de Saúde '+fmt(a.saude5,2)+'/5 e tendência positiva. Risco máximo travado em R$ '+fmt(debito)+' para payoff estimado de '+fmt(payoff,2)+'x acima de R$ '+fmt(be)+' (abra a Grade do Profit para prêmios exatos de tela).'
   };
   ops.unshift(op);
   notificarNovaOp(op);
  }else{
   const k1=roundStrike(a.preco),k2=roundStrike(a.preco-Math.max(step*2,a.preco*0.06));
   const largura=R(k1-k2,2);if(!(largura>0))return;
   const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2),be=R(k1-debito,2),payoff=R(ganhoMax/debito,2);
   const op={
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,estrutura:'Trava de Baixa (Put)',direcao:'baixa',status:'ativa',simulada:true,saude5:a.saude5,mm200:a.mm200,
    fonte:'Estimativa (conecte Profit)',codCompra:null,codVenda:null,ivCompra:null,
    ...metaEst,
    criadaEm:agora,vencimento:venc,spotEntrada:a.preco,spotAtual:a.preco,
    strikeCompra:k1,strikeVenda:k2,largura,debito,riscoMax:debito,ganhoMax,breakeven:be,
    payoff,retornoPct:0,
    tese:'Compra Put K '+fmt(k1)+' / Venda Put K '+fmt(k2),
    explicacao:'Trava de Baixa (proteção/tendência de queda) escolhida por negociar '+fmt(a.mm200,1)+'% abaixo da MM200 com momentum '+fmt(a.mom,1)+'%. Risco limitado ao débito de R$ '+fmt(debito)+' com breakeven em R$ '+fmt(be)+'.'
   };
   ops.unshift(op);
   notificarNovaOp(op);
  }
 };
 if(janelaExecucaoAberta('BR')){
  altas.forEach(a=>criarEstrutura(a,'alta'));
  baixas.forEach(a=>criarEstrutura(a,'baixa'));
  // v1501: trava com crédito, condor de ferro, borboleta e strangle pré-balanço (mesma janela, mesma dedup por raiz)
  const avaliados=dedupPorRaiz(rows.map(r=>avaliarQuantAcao(r,opts)));
  const res=ideiasEstrategiasOpcoes(avaliados,{
   opts,nowMs:nowMsOp,opgMap,regime,usados:[...raizesOpsAtivas],
   spot:tk=>pxMap.get(tk),
   elegivel:a=>a.preco>=5&&(opgMap.has(a.ticker)||OPCOES_LIQUIDAS.has(a.ticker)||a.liquidez>=15e6)&&a.saude5>=2.4
  });
  for(const {a,est,motivo} of res.ideias){
   if(opts.soPrecoReal&&!/^Profit/.test(String(est.fonte||'')))continue;
   const dedup=a.ticker+'|'+est.familia+'|'+est.direcao+'|'+est.vencimento;
   if(ops.some(x=>x.dedup===dedup)||raizesOpsAtivas.has(a.raiz+'|'+est.direcao))continue;
   raizesOpsAtivas.add(a.raiz+'|'+est.direcao);
   const op={
    id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup,
    ticker:a.ticker,raiz:a.raiz,empresa:a.empresa,status:'ativa',simulada:true,saude5:a.saude5,mm200:a.mm200,
    ...est,ivCompra:est.iv?R(est.iv*100,1):null,
    criadaEm:agora,spotEntrada:est.spot,spotAtual:est.spot,retornoPct:0,
    explicacao:motivo+' '+est.criterioEntrada+' Perda máxima R$ '+fmt(est.perdaMax)+' por opção; ganho máximo '+(est.ganhoIlimitado?'sem teto na alta':'R$ '+fmt(est.ganhoMax))+'. Prêmio: '+est.premioTxt
   };
   delete op.spot;
   ops.unshift(op);
   notificarNovaOp(op);
  }
  __diagEstOpc={em:agora,semVol:res.semVol,recusadas:res.recusadas.slice(0,12),criadas:res.ideias.length};
  // sem volatilidade no aparelho: busca os candles diários (Cloudflare, 1×/dia por ativo) e refaz a varredura
  if(res.semVol.length&&!opts.__semBuscaVol&&!opts.candles&&!tgEhTeste()){
   prepararPullbacks(res.semVol.slice(0,8),'BR',()=>{try{syncRadarOpcoes(rows,{...opts,__semBuscaVol:true});}catch{}});
  }
 }

 lsSet(K.OPCOES,ops.slice(0,80));
 return ops;
}

/* ---------- v1149: CARTEIRA FIIs (TOP 8 · RENDA MENSAL · TIJOLO + PAPEL) ---------- */
/** v1634: entrada de uma posição que continua na carteira depois de um rebalanceamento (EUA e FIIs).
 * Fica a data, o preço e a fonte da entrada original; só o preço atual e o retorno mudam. Posição nova entra pelo preço de agora. */
function entradaMantida(prev,px,agoraIso){
 const at=N(px)>0?R(N(px),2):null;
 if(prev&&N(prev.precoEntrada)>0){
  const atual=at??(N(prev.precoAtual)>0?N(prev.precoAtual):null);
  const o={entradaEm:prev.entradaEm||agoraIso,precoEntrada:prev.precoEntrada,precoAtual:atual,retornoPct:atual>0?R(((atual/prev.precoEntrada)-1)*100,2):(N(prev.retornoPct)||0)};
  if(prev.entradaFonte)o.entradaFonte=prev.entradaFonte;
  return o;
 }
 return {entradaEm:agoraIso,precoEntrada:at,precoAtual:at,retornoPct:0};
}
function rebalancearCarteiraFiis(fiiRows,opts={}){
 if(!Array.isArray(fiiRows)||!fiiRows.length)return lsGet(K.FIIS,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.FIIS,null);
 const ntnb=macroValor1652('ntnb')??N(opts.ntnb);
 const forcar=!!opts.forcar;

 const pxMap=new Map(fiiRows.map(r=>[String(r?.ticker||'').toUpperCase(),N(r?.cotacao??r?.preco)]));
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar){
  for(const p of atual.posicoes){
   const px=pxMap.get(p.ticker);
   if(px>0){p.precoAtual=R(px,2);p.retornoPct=R(((px/p.precoEntrada)-1)*100,2);}
  }
  atual.atualizadaEm=agoraIso;
  lsSet(K.FIIS,atual);
  return atual;
 }

 const cands=dedupPorRaiz(fiiRows.map(r=>{
  const tk=String(r?.ticker||'').toUpperCase();
  const px=N(r?.cotacao??r?.preco),pvp=N(r?.p_vp??r?.pvp),dy=N(r?.dy);
  const spread=N(r?.spread_ntnb)??(dy!==null&&ntnb!==null?R(dy-ntnb,2):null);
  const vac=N(r?.vacancia),liq=N(r?.liquidez)||0,sc=N(r?.score)??60;
  const tipo=String(r?.tipo||'Híbrido'),seg=String(r?.segmento||'Diversificado');
  const descPvp=pvp!==null&&pvp<1?R((1-pvp)*100,0):0;
  const raz=[];
  if(pvp!==null&&pvp<1)raz.push('negocia com desconto patrimonial de '+descPvp+'% (P/VP '+fmt(pvp,2)+'x)');
  else if(pvp!==null)raz.push('P/VP equilibrado ('+fmt(pvp,2)+'x)');
  if(dy!==null)raz.push('DY 12m de '+fmt(dy,1)+'% (~'+fmt(dy/12,2)+'%/mês isento de IR)');
  if(spread!==null&&spread>0)raz.push('spread real de +'+fmt(spread,2)+'pp sobre NTN-B');
  if(tipo==='Tijolo'&&vac!==null)raz.push('vacância física controlada em '+fmt(vac,1)+'%');
  const explicacao='FII de '+tipo+' ('+seg+') com nota '+fmt(sc,0)+': '+raz.slice(0,3).join('; ')+'.';
  return {ticker:tk,raiz:raizCodigo(tk),tipo,segmento:seg,preco:R(px,2),pvp:R(pvp,2),dy:R(dy,2),spread:R(spread,2),vacancia:vac!==null?R(vac,1):null,liquidez:liq,score:sc,explicacao};
 })).filter(a=>
  a.ticker&&a.preco>0&&a.liquidez>=400000&&
  a.pvp!==null&&a.pvp>=0.62&&a.pvp<=1.12&&
  a.dy!==null&&a.dy>=7.0&&a.dy<=17.0&&
  (a.tipo!=='Tijolo'||a.vacancia===null||a.vacancia<=16)
 ).sort((a,b)=>(b.score+(b.spread||0)*2-(b.pvp||1)*8)-(a.score+(a.spread||0)*2-(a.pvp||1)*8));

 const alvoN=opts.topN||8,escolhidas=[],segCnt={},raizes=new Set();
 const prevFii=new Map((atual?.posicoes||[]).filter(p=>p&&p.ticker).map(p=>[p.ticker,p]));
 let nPapel=0,nTijolo=0;
 for(const a of cands){
  if(escolhidas.length>=alvoN)break;
  if(raizes.has(a.raiz))continue;
  if((segCnt[a.segmento]||0)>=2)continue;
  const ehPapel=/papel|receb|cri/i.test(a.tipo);
  if(ehPapel&&nPapel>=4)continue;
  if(!ehPapel&&nTijolo>=5)continue;
  raizes.add(a.raiz);
  segCnt[a.segmento]=(segCnt[a.segmento]||0)+1;
  if(ehPapel)nPapel++;else nTijolo++;
  escolhidas.push({
   ticker:a.ticker,raiz:a.raiz,tipo:a.tipo,segmento:a.segmento,
   ...entradaMantida(prevFii.get(a.ticker),a.preco,agoraIso), // v1634: FII que continua mantém a entrada original
   pvp:a.pvp,dy:a.dy,dyMensal:R((a.dy||0)/12,2),spread:a.spread,vacancia:a.vacancia,
   liquidez:a.liquidez,score:a.score,explicacao:a.explicacao
  });
 }
 const dyMedio=escolhidas.length?R(escolhidas.reduce((s,p)=>s+(p.dy||0),0)/escolhidas.length,2):0;
 const pvpMedio=escolhidas.length?R(escolhidas.reduce((s,p)=>s+(p.pvp||0),0)/escolhidas.length,2):0;
 const nova={mesRef,ntnb,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,dyMedio,pvpMedio,posicoes:escolhidas};
 lsSet(K.FIIS,nova);
 return nova;
}

/* ---------- v1149: CARTEIRA ETFs (ALL WEATHER · PESOS DINÂMICOS POR REGIME) ---------- */
const ETFS_FALLBACK=[
 {tk:'IVVB11',nome:'iShares S&P 500 BRL',cat:'EUA · Dólar',tx:'0,23%',quad:'Crescimento ↑ · Dólar',desc:'Replica o S&P 500 com exposição cambial ao dólar.'},
 {tk:'WRLD11',nome:'Investo FTSE Global (VT)',cat:'Global · Dólar',tx:'0,30%',quad:'Crescimento ↑ · Diversificação',desc:'Mais de 9.000 empresas globais (EUA, Europa, Ásia e emergentes).'},
 {tk:'NASD11',nome:'Trend Nasdaq 100',cat:'Tech EUA · Dólar',tx:'0,30%',quad:'Crescimento ↑ · Juros ↓',desc:'As 100 maiores não-financeiras da Nasdaq em dólar.'},
 {tk:'BOVA11',nome:'iShares Ibovespa',cat:'Brasil · Ações',tx:'0,10%',quad:'Crescimento ↑ · Brasil',desc:'Replica o índice Ibovespa com altíssima liquidez na B3.'},
 {tk:'DIVO11',nome:'It Now IDIV Dividendos',cat:'Brasil · Dividendos',tx:'0,50%',quad:'Estabilidade · Renda',desc:'Empresas pagadoras de dividendos da B3 (reinveste proventos).'},
 {tk:'GOLD11',nome:'Trend Ouro (IAU)',cat:'Ouro · Proteção',tx:'0,30%',quad:'Inflação ↑ · Crise Geopolítica',desc:'Ouro físico em dólar — proteção clássica do All Weather de Dalio.'},
 {tk:'B5P211',nome:'It Now IMA-B5 P2',cat:'Renda Fixa · IPCA+',tx:'0,20%',quad:'Inflação ↑ · Curto Prazo',desc:'Tesouro IPCA+ até 5 anos com alíquota fixa de 15% e sem come-cotas.'},
 {tk:'IMAB11',nome:'It Now IMA-B',cat:'Renda Fixa · IPCA+',tx:'0,25%',quad:'Inflação ↑ · Juros ↓',desc:'Cesta completa de NTN-Bs (Tesouro IPCA+ curto e longo).'},
 {tk:'HASH11',nome:'Hashdex Nasdaq Crypto',cat:'Cripto · Dólar',tx:'1,30%',quad:'Liquidez Global ↑',desc:'Cesta regulada na B3 liderada por Bitcoin e Ethereum.'}
];

function rebalancearCarteiraEtfs(etfList,opts={}){
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const regime=opts.regime||lsGet(K.REGIME,null)||{codigo:'neutro',rotulo:'Neutro / Seletivo'};
 const atual=lsGet(K.ETFS,null);
 const base=(Array.isArray(etfList)&&etfList.length?etfList:ETFS_FALLBACK);
 const mapa=new Map(base.map(e=>[String(e.tk||e.ticker||'').toUpperCase(),e]));

 const modelos={
  risco_on:[['IVVB11',20],['NASD11',15],['BOVA11',15],['DIVO11',10],['B5P211',15],['IMAB11',5],['GOLD11',15],['HASH11',5]],
  neutro:[['IVVB11',20],['WRLD11',15],['DIVO11',15],['BOVA11',5],['B5P211',15],['IMAB11',10],['GOLD11',20]],
  defensivo:[['B5P211',25],['IMAB11',10],['GOLD11',25],['IVVB11',15],['WRLD11',10],['DIVO11',15]]
 };
 const alvo=modelos[regime.codigo]||modelos.neutro;
 const prevMap=new Map((atual?.posicoes||[]).map(p=>[p.ticker,p]));

 const posicoes=alvo.map(([tk,peso])=>{
  const info=mapa.get(tk)||{tk,nome:tk,cat:'Global',tx:'—',quad:'All Weather',desc:''};
  const prev=prevMap.get(tk);
  const px=N(info.px??info.preco);
  const ent=prev?.precoEntrada||(px>0?R(px,2):null);
  const at=px>0?R(px,2):(prev?.precoAtual||null);
  const ret=ent&&at?R(((at/ent)-1)*100,2):0;
  const explicacao='Peso de '+peso+'% no regime '+regime.rotulo+' para cobrir o quadrante "'+info.quad+'" ('+info.cat+', taxa '+info.tx+'). '+info.desc;
  return {
   ticker:tk,nome:info.nome,cat:info.cat,tx:info.tx,quad:info.quad,pesoPct:peso,
   entradaEm:prev?.entradaEm||agoraIso,precoEntrada:ent,precoAtual:at,d1:N(info.d1),retornoPct:ret,explicacao
  };
 });
 const retPond=R(posicoes.reduce((s,p)=>s+(p.retornoPct||0)*(p.pesoPct/100),0),2);
 const nova={mesRef,regime:regime.codigo,regimeRotulo:regime.rotulo,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,retornoPct:retPond,posicoes};
 lsSet(K.ETFS,nova);
 return nova;
}

/* ---------- v1149: CARTEIRA AÇÕES AMERICANAS (TOP 10 · US$ · S&P / NASDAQ) ---------- */
function rebalancearCarteiraUS(usRows,opts={}){
 if(!Array.isArray(usRows)||!usRows.length)return lsGet(K.US,null);
 const agora=new Date(),mesRef=agora.toISOString().slice(0,7),agoraIso=agora.toISOString();
 const atual=lsGet(K.US,null);
 const forcar=!!opts.forcar;

 const normUS=usRows.filter(r=>r&&r.ticker).map(r=>{
  // v1652: preço único (DiarioDados.px, mercado US) e P/L, P/VP, DY refeitos por ele; LPA e VPA não mudam.
  const px0=N(r.preco_referencia??r.preco??r.price),D1652=DD1652();
  const pxU=D1652?.px?N(D1652.px(r.ticker,'US',px0>0?px0:null)):null,px=pxU>0?pxU:px0;
  const fU=px0>0&&px>0?px/px0:1;
  const pl=nn1652(r.pl)!=null?N(r.pl)*fU:null,pvp=nn1652(r.pvp)!=null?N(r.pvp)*fU:null,dy=nn1652(r.dividend_yield??r.dy)!=null?N(r.dividend_yield??r.dy)/fU:null;
  const lpa=px&&pl>0?px/pl:null,vpa=px&&pvp>0?px/pvp:null;
  const graham=root.DiarioScreenersInteligencia?.grahamValor?root.DiarioScreenersInteligencia.grahamValor(lpa,vpa):null; // v1436: fonte única
  return {
   ...r,
   ticker:String(r.ticker).toUpperCase(),
   empresa:r.company_name||r.empresa||r.ticker,
   setor:r.sector||r.setor||'US Equity',
   preco:px,
   justo:N(r.justo)??(graham?R(graham,2):null),
   dy,
   div_liq_ebitda:N(r.net_debt_ebitda??r.div_liq_ebitda),
   g1:N(r.eps_growth_yoy??r.g1),
   liquidez:N(r.avg_daily_volume_usd??r.liquidez_diaria_usd??r.liquidez)
  };
 });

 const pxMap=new Map(normUS.map(r=>[r.ticker,r.preco]));
 const temDup=atual?.posicoes?.length?(new Set(atual.posicoes.map(p=>raizCodigo(p.ticker))).size<atual.posicoes.length):false;
 const migrarUs=atual?.modeloVer!==MODELO_VER;
 if(atual&&atual.mesRef===mesRef&&atual.posicoes?.length&&!forcar&&!temDup&&!migrarUs){
  for(const p of atual.posicoes){
   const px=pxMap.get(p.ticker);
   if(px>0){p.precoAtual=R(px,2);p.retornoPct=R(((px/p.precoEntrada)-1)*100,2);}
  }
  atual.atualizadaEm=agoraIso;
  lsSet(K.US,atual);
  return atual;
 }

 const avaliados=dedupPorRaiz(normUS.map(avaliarQuantAcao)).filter(a=>
  a.ticker&&a.preco>=5&&a.pl>0&&a.pl<=45
  &&a.vereditoReguaDura!=='reprovado'
  &&a.valueTrapRisco!=='alto'
  &&a.saude5>=Math.max(2.8,a.minSaudeSetor||2.8)
  &&(a.fscore===null||a.fscore>=(a.minFScoreSetor||5))
  &&(!a.exigeFcfPositivo||a.fcf===null||a.fcf>0)
  &&(a.banco||a.limiteDivida===null||a.dl===null||a.dl<=a.limiteDivida)
 ).sort((a,b)=>b.scoreMensal-a.scoreMensal);

 const alvoN=opts.topN||10,maxSetor=3,escolhidas=[],setorCnt={},profCnt={},raizes=new Set();
 const prevUS=new Map((atual?.posicoes||[]).filter(p=>p&&p.ticker).map(p=>[p.ticker,p]));
 for(const av of avaliados){
  if(escolhidas.length>=alvoN)break;
  if(raizes.has(av.raiz))continue;
  if((setorCnt[av.setor]||0)>=maxSetor)continue;
  const tetoProf=av.profId==='outros'?Infinity:Math.min(maxSetor,av.maxNaCarteira||maxSetor);
  if((profCnt[av.profId]||0)>=tetoProf)continue;
  raizes.add(av.raiz);
  setorCnt[av.setor]=(setorCnt[av.setor]||0)+1;
  profCnt[av.profId]=(profCnt[av.profId]||0)+1;
  const expUS=av.explicacao.replace(/R\$/g,'US$');
  // v1634: quem continua na carteira mantém a entrada original (antes, Atualizar/Rebalancear e a virada do mês
  // recomeçavam todas as posições pelo preço do momento e o P&L voltava a 0%).
  const ent=entradaMantida(prevUS.get(av.ticker),av.preco,agoraIso);
  escolhidas.push({
   ticker:av.ticker,raiz:av.raiz,empresa:av.empresa,setor:av.setor,profId:av.profId,setorRisco:av.setorRisco,market:'US',
   ...ent,
   justo:av.justo,margem:av.margem,saude5:av.saude5,fscore:av.fscore,roe:av.roe,roic:av.roic,fcf:av.fcf,ke:av.ke,banco:av.banco,mm200:av.mm200,
   magicScore:av.magicScore,scoreMensal:av.scoreMensal,motivo:av.motivo,explicacao:expUS
  });
 }
 if(!escolhidas.length&&atual?.posicoes?.length)return {...atual,ultimaFalha:'Nenhuma empresa elegível no novo snapshot; carteira anterior preservada.'};
 const nova={mesRef,modeloVer:MODELO_VER,criadaEm:atual?.criadaEm||agoraIso,atualizadaEm:agoraIso,reference:opts.reference||null,posicoes:escolhidas};
 lsSet(K.US,nova);
 return nova;
}

/* ---------- v1149: RELATÓRIO SEMANAL E MENSAL CONSOLIDADO (6 CARTEIRAS) ---------- */
function gerarRelatorioPeriodo(periodo='semanal'){
 const dias=periodo==='mensal'?30:7;
 const corte=Date.now()-dias*86400000;
 const mens=lsGet(K.MENSAL,null),fwds=lsGet(K.FWD,[]),ops=lsGet(K.OPCOES,[]),funds=lsGet(K.FUND,[]);
 const fiis=lsGet(K.FIIS,null),etfs=lsGet(K.ETFS,null),us=lsGet(K.US,null);
 const regime=lsGet(K.REGIME,null);
 const posM=mens?.posicoes||[];
 const retMensal=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
 const ordM=[...posM].sort((a,b)=>(b.retornoPct||0)-(a.retornoPct||0));
 const melhores=ordM.slice(0,3),piores=ordM.slice(-3).reverse();
 const bench=mens?.bench||{ibovPct:0,cdiPct:0,alphaIbov:retMensal,alphaCdi:retMensal,maxDdPct:0};

 const posUS=us?.posicoes||[];
 const retUS=posUS.length?R(posUS.reduce((s,p)=>s+(p.retornoPct||0),0)/posUS.length,2):0;
 const posFii=fiis?.posicoes||[];
 const retFii=posFii.length?R(posFii.reduce((s,p)=>s+(p.retornoPct||0),0)/posFii.length,2):0;
 const posEtf=etfs?.posicoes||[];
 const retEtf=etfs?.retornoPct||0;

 const fwdPer=fwds.filter(f=>Date.parse(f.abertaEm||0)>=corte||Date.parse(f.encerradaEm||0)>=corte);
 const metSwing=calcularMetricasForward(fwdPer.length?fwdPer:fwds);
 const opsAtv=ops.filter(o=>o.status==='ativa'),opsEnc=ops.filter(o=>o.status==='encerrada');
 const opsProfit=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
 const retOps=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,2):0;
 const dataStr=new Date().toLocaleDateString('pt-BR');

 const texto=[
  'DIÁRIO TRADER · RELATÓRIO '+(periodo==='mensal'?'MENSAL':'SEMANAL')+' DA MESA QUANT ('+dataStr+')',
  '==================================================',
  'REGIME DE MERCADO: '+(regime?.rotulo||'Neutro / Seletivo')+(regime?' ('+fmt(regime.pctAcimaMM200,0)+'% acima MM200 · Mom mediano '+fmt(regime.momMediana,1)+'%)':''),
  '1) CARTEIRA MENSAL QUANT BR ('+(mens?.mesRef||'—')+' · '+posM.length+' ações únicas · pesos iguais)',
  '   Retorno acumulado: '+(retMensal>=0?'+':'')+fmt(retMensal,2)+'% (Total c/ DY: '+(bench.totalReturnPct>=0?'+':'')+fmt(bench.totalReturnPct??retMensal,2)+'%) | IBOV ('+(bench.ibovFonte||'proxy')+'): '+(bench.ibovPct>=0?'+':'')+fmt(bench.ibovPct,2)+'% | CDI (Selic '+fmt(bench.selicRef,2)+'%): +'+fmt(bench.cdiPct,2)+'%',
  '   Alpha vs IBOV: '+(bench.alphaIbov>=0?'+':'')+fmt(bench.alphaIbov,2)+'pp | Max DD: '+fmt(bench.maxDdPct,2)+'%'+(bench.volAnualPct!=null?' | Vol: '+fmt(bench.volAnualPct,1)+'% | Sharpe: '+(bench.sharpe!=null?fmt(bench.sharpe,2):'N/D')+' | Beta: '+(bench.beta!=null?fmt(bench.beta,2):'N/D'):''),
  '   Destaques de alta: '+(melhores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—'),
  '   Maiores quedas (transparência): '+(piores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—'),
  '2) CARTEIRA AÇÕES EUA ('+posUS.length+' ações em US$ · pesos iguais)',
  '   Retorno acumulado: '+(retUS>=0?'+':'')+fmt(retUS,2)+'% · Top: '+(posUS.slice(0,4).map(x=>x.ticker).join(', ')||'—'),
  '3) CARTEIRA FIIs B3 ('+posFii.length+' fundos · DY médio '+fmt(fiis?.dyMedio||0,2)+'% a.a. · P/VP '+fmt(fiis?.pvpMedio||0,2)+'x)',
  '   Variação de cota: '+(retFii>=0?'+':'')+fmt(retFii,2)+'% · Renda est.: ~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês',
  '4) CARTEIRA ETFs ALL WEATHER ('+posEtf.length+' ETFs · regime '+(etfs?.regimeRotulo||'Neutro')+')',
  '   Retorno ponderado: '+(retEtf>=0?'+':'')+fmt(retEtf,2)+'% · Alocação: '+(posEtf.slice(0,5).map(x=>x.ticker+' '+x.pesoPct+'%').join(', ')||'—'),
  '5) SWING TRADE & FORWARD TEST',
  '   Sinais: '+metSwing.total+' ('+metSwing.abertas+' abertos · '+metSwing.encerradas+' encerrados)',
  '   Acerto: '+(metSwing.winRate!=null?fmt(metSwing.winRate,1)+'%':'N/D')+' · Expectativa: '+(metSwing.expectancyR!=null?fmt(metSwing.expectancyR,2)+'× risco':'N/D')+' · Profit Factor: '+(metSwing.profitFactor!=null?fmt(metSwing.profitFactor,2):'N/D'),
  '6) CARTEIRA DE OPÇÕES (RISCO DEFINIDO · '+opsProfit+' c/ grade Profit)',
  '   Estruturas: '+opsAtv.length+' ativas · '+opsEnc.length+' encerradas · Retorno médio: '+(retOps>=0?'+':'')+fmt(retOps,1)+'%',
  '7) TESES FUNDAMENTALISTAS MONITORADAS: '+funds.length+' ativa(s)',
  'Observação: ambiente 100% simulado e auditável; desempenho passado não garante retorno futuro.'
 ].join('\n');

 return {periodo,dataStr,mesRef:mens?.mesRef||'—',retMensal,retUS,retFii,retEtf,bench,regime,posM,posUS,posFii,posEtf,melhores,piores,metSwing,opsAtv,opsEnc,opsProfit,retOps,fundsCount:funds.length,texto};
}

let __ultRows=null,__ultOpts={},__rebalMsg=null;
function syncMesaQuant(rows,opts={}){
 if(!Array.isArray(rows)||!rows.length)return null;
 __ultRows=rows;
 __ultOpts={...__ultOpts,...opts};
 recomecoMesa();
 hidratarNuvemMesa();
 const regime=detectarRegimeMercado(rows);
 const o2={...__ultOpts,regime};
 const f=syncFromFundamentalRows(rows,o2);
 const m=rebalancearCarteiraMensal(rows,o2);
 const s=syncSwingOportunidades(rows,o2);
 const sUs=Array.isArray(o2.us)&&o2.us.length?syncSwingOportunidades(o2.us,{...o2,market:'US'}):{criadas:0};
 const sCri=syncSwingCripto(o2);
 const o=syncRadarOpcoes(rows,{...o2,soPrecoReal:!tgEhTeste()});
 const fiiRows=Array.isArray(o2.fiis)?o2.fiis:(typeof root.DiarioFiis==='function'?root.DiarioFiis()?.rows:null);
 const fi=fiiRows&&fiiRows.length?rebalancearCarteiraFiis(fiiRows,{...o2,ntnb:o2.ntnb}):lsGet(K.FIIS,null);
 const et=rebalancearCarteiraEtfs(o2.etfs,o2);
 const us=Array.isArray(o2.us)&&o2.us.length?rebalancearCarteiraUS(o2.us,o2):lsGet(K.US,null);
 // v1284: Disparo automático de rebalanceamento + PDF no Telegram SOMENTE na janela de pregão (até 17:30/16:30) e quando houver trocas reais
 try{
  if(janelaExecucaoAberta('BR')&&m&&m.mesRef&&Array.isArray(m.posicoes)&&m.posicoes.length){
   const ent=m.ultimoRebal?.entradas||[],sai=m.ultimoRebal?.saidas||[];
   if(ent.length||sai.length){
    const idRb='rebal-br-'+m.mesRef+'-'+ent.join(',')+'-'+sai.join(',');
    if(!tgJaEnviado(idRb)){
     tgEnviarEvento({
      id:idRb,tipo:'rebalanceamento',
      payload:{
       carteira:'Carteira Mensal Quant BR (Top 12)',mesRef:m.mesRef,data:new Date().toISOString(),
       regime:regime?.rotulo||'',pctAcimaMM200:regime?.pctAcimaMM200,
       retornoPct:m.retornoAcumuladoPct??null,
       entradas:ent.map(tk=>{const p=m.posicoes.find(x=>x.ticker===tk);return p?{ticker:tk,saude5:p.saude5,fscore:p.fscore,justo:p.justo,preco:p.precoAtual||p.precoEntrada,roe:p.roe,roic:p.roic,fcf:p.fcf,ke:p.ke,banco:p.banco,motivo:p.explicacao||p.motivo}:tk;}),
       saidas:sai,
       posicoes:m.posicoes.map(x=>({ticker:x.ticker,preco:x.precoAtual||x.precoEntrada,saude5:x.saude5,retPct:x.retornoPct}))
      }
     }).then(r=>{
      if(r?.ok&&!r.duplicado)gerarPdfBinarioDossie('mensal').then(pdf=>{
       if(pdf?.base64)tgEnviarPdf({id:'pdf-br-'+m.mesRef,filename:pdf.filename,caption:'<b>📑 Carteira Mensal Quant BR (Top 12) · '+m.mesRef+'</b>',pdfBase64:pdf.base64});
      }).catch(()=>{});
     }).catch(()=>{});
    }
   }
  }
  if(janelaExecucaoAberta('US')&&us&&us.mesRef&&Array.isArray(us.posicoes)&&us.posicoes.length){
   const entU=us.ultimoRebal?.entradas||[],saiU=us.ultimoRebal?.saidas||[];
   if(entU.length||saiU.length){
    const idRbU='rebal-us-'+us.mesRef+'-'+entU.join(',')+'-'+saiU.join(',');
    if(!tgJaEnviado(idRbU)){
     tgEnviarEvento({
      id:idRbU,tipo:'rebalanceamento',
      payload:{
       carteira:'Carteira Internacional EUA (Top 10 · Wall St.)',mesRef:us.mesRef,data:new Date().toISOString(),
       regime:regime?.rotulo||'',retornoPct:us.retornoAcumuladoPct??null,
       entradas:entU.map(tk=>{const p=us.posicoes.find(x=>x.ticker===tk);return p?{ticker:tk,saude5:p.saude5,justo:p.justo,preco:p.precoAtual||p.precoEntrada,roe:p.roe,roic:p.roic,fcf:p.fcf,ke:p.ke,banco:p.banco,market:'US',motivo:p.explicacao||p.motivo}:tk;}),
       saidas:saiU,
       posicoes:us.posicoes.map(x=>({ticker:x.ticker,preco:x.precoAtual||x.precoEntrada,retPct:x.retornoPct}))
      }
     }).then(r=>{
      if(r?.ok&&!r.duplicado)gerarPdfBinarioDossie('us').then(pdf=>{
       if(pdf?.base64)tgEnviarPdf({id:'pdf-us-'+us.mesRef,filename:pdf.filename,caption:'<b>📑 Carteira Internacional EUA (Top 10) · '+us.mesRef+'</b>',pdfBase64:pdf.base64});
      }).catch(()=>{});
     }).catch(()=>{});
    }
   }
  }
 }catch{}
 // v1480: entradas novas com o preço vivo do momento
 try{ancorarEntradasVivas(K.MENSAL,'BR');ancorarEntradasVivas(K.FIIS,'BR');ancorarEntradasVivas(K.ETFS,'BR');ancorarEntradasVivas(K.US,'US');}catch{}
 // v1480: a 1ª rodada com pregão aberto depois do recomeço encerra a retenção dos avisos daquele mercado
 try{if(janelaExecucaoAberta('BR'))recomecoMarcarRodada('br');if(janelaExecucaoAberta('US')&&Array.isArray(o2.us)&&o2.us.length)recomecoMarcarRodada('us');}catch{}
 __ultOpts.forcar=false;__ultOpts.zerarHisterese=false;
 salvarNuvemMesa(!!opts.forcar);
 return {regime,fund:f,mensal:m,swing:{criadas:(s?.criadas||0)+(sUs?.criadas||0)+(sCri?.criadas||0)},opcoes:o,fiis:fi,etfs:et,us};
}

/* ---------- v1198: GRÁFICO COMPARATIVO CARTEIRA MENSAL × IBOV × CDI ---------- */
function renderBenchmarkSvg(hist){
 if(!Array.isArray(hist)||hist.length<1)return '';
 const last=hist[hist.length-1];
 const dCart=R((N(last?.cart)??100)-100,2),dIbov=R((N(last?.ibov)??100)-100,2),dCdi=R((N(last?.cdi)??100)-100,2);
 if(hist.length<3){
  const maxAbs=Math.max(1,Math.abs(dCart),Math.abs(dIbov),Math.abs(dCdi));
  const bar=(lbl,val,cls)=>{
   const w=Math.max(4,Math.min(100,Math.round((Math.abs(val)/maxAbs)*100)));
   return '<div class="rtq-bbar-row"><span>'+lbl+'</span><div class="rtq-bbar-track"><i class="rtq-bbar-fill '+cls+'" style="width:'+w+'%"></i></div><b class="'+(val>=0?'ap-g':'ap-r')+'">'+(val>=0?'+':'')+fmt(val,2)+'%</b></div>';
  };
  return '<div class="rtq-bench-box"><div class="rtq-bench-hd"><b>Curva Comparativa (Base 100)</b><small class="ap-mut">Curva diária aparece a partir do 3º pregão</small></div>'+
   '<div class="rtq-bbar-list">'+bar('Carteira Mensal',dCart,'cart')+bar('IBOV',dIbov,'ibov')+bar('CDI',dCdi,'cdi')+'</div>'+
   '<svg width="0" height="0" aria-hidden="true" style="position:absolute"></svg></div>';
 }
 const pts=hist;
 const W=620,H=168,PL=42,PR=54,PT=14,PB=24;
 const all=pts.flatMap(p=>[p.cart,p.ibov,p.cdi]).filter(Number.isFinite);
 const mn=Math.min(...all,99),mx=Math.max(...all,101),span=Math.max(1,mx-mn);
 const sx=i=>R(PL+(i/(pts.length-1))*(W-PL-PR),1);
 const sy=v=>R(H-PB-((v-mn)/span)*(H-PT-PB),1);
 const path=k=>pts.map((p,i)=>(i?'L':'M')+sx(i)+','+sy(p[k])).join(' ');
 const areaCart=path('cart')+' L'+sx(pts.length-1)+','+(H-PB)+' L'+sx(0)+','+(H-PB)+' Z';
 const ticks=[mn,mn+span/2,mx];
 const fmtD=s=>String(s||'').slice(5,10).split('-').reverse().join('/');
 const midIdx=Math.floor((pts.length-1)/2);
 return '<div class="rtq-bench-box"><div class="rtq-bench-hd"><b>Curva Comparativa (Base 100)</b><span><i class="rtq-dot rtq-dot-cart"></i>Carteira ('+(dCart>=0?'+':'')+fmt(dCart,2)+'%) <i class="rtq-dot rtq-dot-ibov"></i>IBOV ('+(dIbov>=0?'+':'')+fmt(dIbov,2)+'%) <i class="rtq-dot rtq-dot-cdi"></i>CDI ('+(dCdi>=0?'+':'')+fmt(dCdi,2)+'%)</span></div>'+
  '<svg viewBox="0 0 '+W+' '+H+'" class="rtq-bench-svg" role="img" aria-label="Curva Carteira Mensal versus IBOV e CDI">'+
  '<defs><linearGradient id="rtq-cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f59e0b" stop-opacity=".22"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></linearGradient></defs>'+
  ticks.map(v=>'<line x1="'+PL+'" y1="'+sy(v)+'" x2="'+(W-PR)+'" y2="'+sy(v)+'" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 3"/><text x="'+(PL-6)+'" y="'+(sy(v)+3)+'" text-anchor="end" font-size="10" fill="currentColor" opacity=".55">'+fmt(v,1)+'</text>').join('')+
  '<path d="'+areaCart+'" fill="url(#rtq-cg)"/>'+
  '<path d="'+path('cdi')+'" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="4 3"/>'+
  '<path d="'+path('ibov')+'" fill="none" stroke="#38bdf8" stroke-width="1.9"/>'+
  '<path d="'+path('cart')+'" fill="none" stroke="#f59e0b" stroke-width="2.5"/>'+
  '<circle cx="'+sx(pts.length-1)+'" cy="'+sy(last.cart)+'" r="3.5" fill="#f59e0b"/>'+
  '<text x="'+(W-PR+6)+'" y="'+(sy(last.cart)+3)+'" font-size="10" font-weight="700" fill="#f59e0b">'+fmt(last.cart,1)+'</text>'+
  '<text x="'+PL+'" y="'+(H-6)+'" font-size="10" fill="currentColor" opacity=".55">'+E(fmtD(pts[0].d))+'</text>'+
  '<text x="'+sx(midIdx)+'" y="'+(H-6)+'" text-anchor="middle" font-size="10" fill="currentColor" opacity=".55">'+E(fmtD(pts[midIdx].d))+'</text>'+
  '<text x="'+(W-PR)+'" y="'+(H-6)+'" text-anchor="end" font-size="10" fill="currentColor" opacity=".55">'+E(fmtD(last.d))+'</text>'+
  '</svg></div>';
}

function exportarDossieCarteirasPdf(escopo='todas'){
 if(typeof window==='undefined')return null;
 const mens=lsGet(K.MENSAL,null),us=lsGet(K.US,null),fiis=lsGet(K.FIIS,null),etfs=lsGet(K.ETFS,null);
 const tecs=(lsGet(K.TEC,[])||[]).filter(t=>t&&t.status==='ativa');
 const reg=lsGet(K.REGIME,null);
 const dataStr=new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
 const mesRef=mens?.mesRef||us?.mesRef||new Date().toISOString().slice(0,7);
 const consBr=root.DiarioConsensoBtc?.consenso||{},consUs=root.DiarioConsensoBtc?.consenso_us||{},btcB3=root.DiarioConsensoBtc?.btc||{};
 const cardAtivo=(p,cur='R$',tipo='br')=>{
  const tk=String(p.ticker||'').toUpperCase();
  const px=N(p.precoAtual??p.precoEntrada);
  const cons=tipo==='us'?consUs[tk]:tipo==='br'?consBr[tk]:null;
  const alvoCons=cons?.alvoMedio?cur+' '+fmt(cons.alvoMedio,2):null;
  const upCons=cons?.alvoMedio&&px>0?R(((cons.alvoMedio/px)-1)*100,1):null;
  const btc=tipo==='br'?btcB3[tk]:null;
  const ret=N(p.retornoTotalPct??p.retornoPct);
  const tags=[
   p.saude5!=null?'Saúde '+fmt(p.saude5,2)+'/5':'',
   p.fscore!=null?'F-Score '+p.fscore+'/9':'',
   p.scoreMensal!=null?'Score '+fmt(p.scoreMensal,0)+'/100':'',
   p.dy!=null?'DY '+fmt(p.dy,1)+'%':'',
   p.justo>0?'Justo '+cur+' '+fmt(p.justo,2):'',
   alvoCons?'Consenso '+alvoCons+(upCons!=null?' ('+(upCons>=0?'+':'')+fmt(upCons,0)+'%)':''):'',
   cons?.epsSurpresaPct!=null?'EPS '+(cons.epsSurpresaPct>=0?'Beat +':'Miss ')+fmt(cons.epsSurpresaPct,1)+'%':'',
   btc?.volBrl>0?'BTC R$ '+(btc.volBrl>=1e9?fmt(btc.volBrl/1e9,2)+' bi':fmt(btc.volBrl/1e6,0)+' mi'):''
  ].filter(Boolean);
  return '<article class="at-card"><div class="at-hd"><div><strong>'+E(tk)+'</strong> <span class="at-emp">'+E(p.empresa||p.nome||'')+'</span><div class="at-sec">'+E(p.setor||p.cat||p.segmento||'')+'</div></div><div class="at-px"><b>'+(px>0?cur+' '+fmt(px,2):'—')+'</b>'+(ret!=null?'<small class="'+(ret>=0?'up':'dn')+'">'+(ret>=0?'+':'')+fmt(ret,2)+'%</small>':'')+'</div></div>'+
   (tags.length?'<div class="at-tags">'+tags.map(t=>'<span>'+E(t)+'</span>').join('')+'</div>':'')+
   '<p class="at-exp"><b>Relatório da Tese:</b> '+E(p.explicacao||p.motivo||'Selecionada pelos critérios quantitativos e fundamentalistas da régua institucional.')+'</p></article>';
 };
 const secHtml=(titulo,sub,lista,cur,tipo)=>{
  if(!Array.isArray(lista)||!lista.length)return '';
  return '<section class="sec"><h2>'+E(titulo)+' <small>('+lista.length+' ativos)</small></h2><p class="sec-sub">'+E(sub)+'</p><div class="at-grid">'+lista.map(p=>cardAtivo(p,cur,tipo)).join('')+'</div></section>';
 };
 const swingSec=()=>{
  if(!tecs.length)return '';
  return '<section class="sec"><h2>Swing Trade Técnico · BR / EUA / Cripto <small>('+tecs.length+' ativos)</small></h2><p class="sec-sub">Setups ativos com data de entrada, gatilho, stop técnico e alvos.</p><div class="at-grid">'+tecs.map(t=>{
   const o=t.originais||{},cur=CURR[t.market]||'R$';
   const px=t.cotacaoAtual??t.precoAtual??o.entrada;
   return '<article class="at-card"><div class="at-hd"><div><strong>'+E(t.ticker)+'</strong> <span class="at-emp">'+E(t.market||'BR')+(t.criadaEm?' · Ent. '+E(fmtDataCurta(t.criadaEm)):'')+'</span></div><div class="at-px"><b>'+(px?cur+' '+fmt(px,2):'—')+'</b></div></div><div class="at-tags"><span>Entrada '+cur+' '+fmt(o.entrada,2)+'</span><span>Stop '+cur+' '+fmt(o.stop,2)+'</span>'+(o.alvos?.[0]?'<span>Alvo 1 '+cur+' '+fmt(o.alvos[0],2)+'</span>':'')+'</div><p class="at-exp"><b>Setup:</b> '+E(t.explicacao||t.motivo||'Setup técnico validado.')+'</p></article>';
  }).join('')+'</div></section>';
 };
 const titulos={todas:'Dossiê Institucional Completo · Todas as Carteiras',mensal:'Carteira Mensal Quant BR (Top 12)',us:'Carteira Ações Americanas (Top 10 · Wall St.)',fiis:'Carteira de Fundos Imobiliários (FIIs)',etfs:'Carteira All Weather (ETFs)',tec:'Carteira Swing Trade Técnico'};
 let corpo='';
 if(escopo==='todas'||escopo==='mensal')corpo+=secHtml('1. Carteira Mensal Quant BR (Top 12)','Seleção mensal automática com FCF/Lucro, ROIC − WACC, Pares, Consenso Sell-Side, BTC B3, CVM Releases e Insiders.',mens?.posicoes,'R$','br');
 if(escopo==='todas'||escopo==='us')corpo+=secHtml('2. Carteira Internacional EUA (Top 10 · NYSE / Nasdaq)','Seleção mensal em USD com WACC 9%, ROIC, Rule of 40, Consenso de Wall Street, EPS Beat/Miss e SEC EDGAR.',us?.posicoes,'US$','us');
 if(escopo==='todas'||escopo==='fiis')corpo+=secHtml('3. Carteira de Fundos Imobiliários (FIIs)','Seleção de renda imobiliária por DY, P/VP, liquidez e diversificação por segmento.',fiis?.posicoes,'R$','fii');
 if(escopo==='todas'||escopo==='etfs')corpo+=secHtml('4. Carteira Macro / All Weather (ETFs)','Alocação estrutural em ETFs conforme o regime de mercado atual.',etfs?.posicoes,'R$','etf');
 if(escopo==='todas'||escopo==='tec')corpo+=swingSec();
 if(!corpo)corpo='<p>Nenhuma posição encontrada para exportar. Abra a carteira desejada para carregar os ativos primeiro.</p>';

 // v1263: Modal dentro do próprio app (respeita safe-area do iPhone, tem ← Voltar, Salvar/Compartilhar PDF real via pdf-lib e Enviar p/ Telegram)
 const tituloDoc=titulos[escopo]||titulos.todas;
 document.getElementById('rtq-pdf-modal')?.remove();
 const modal=document.createElement('div');
 modal.id='rtq-pdf-modal';
 modal.setAttribute('data-noclaro','1');
 modal.style.cssText='position:fixed;inset:0;z-index:99999;background:#0b1120;display:flex;flex-direction:column;overflow:hidden';
 modal.innerHTML=
  '<div style="flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 10px;background:rgb(var(--gf-nv3,15 23 42)/1);border-bottom:1px solid rgba(148,163,184,.22)">'+
   '<button type="button" data-rtq-pdf-x="1" style="min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(148,163,184,.3);background:rgba(255,255,255,.06);color:#f8fafc;font:700 13px system-ui;cursor:pointer">← Voltar</button>'+
   '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end">'+
    '<button type="button" data-rtq-pdf-tg="1" style="min-height:40px;padding:0 12px;border-radius:10px;border:1px solid rgba(56,189,248,.45);background:rgba(56,189,248,.14);color:#7dd3fc;font:700 12.5px system-ui;cursor:pointer">✈ Telegram</button>'+
    '<button type="button" data-rtq-pdf-save="1" style="min-height:40px;padding:0 14px;border-radius:10px;border:0;background:#fbbf24;color:#0f172a;font:700 13px system-ui;cursor:pointer">⬇ Salvar PDF</button>'+
   '</div>'+
  '</div>'+
  '<div id="rtq-pdf-st" style="display:none;padding:8px 14px;background:rgb(var(--gf-nv4,30 41 59)/1);color:var(--gf-amb-tx,#fde68a);font:600 12px system-ui;border-bottom:1px solid rgba(148,163,184,.16)"></div>'+
  '<div style="flex:1 1 auto;overflow:auto;-webkit-overflow-scrolling:touch;background:#fff;color:#0f172a;padding:18px 14px calc(env(safe-area-inset-bottom,0px) + 28px)">'+
   '<style>#rtq-pdf-modal .rtq-doc{max-width:900px;margin:0 auto;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.45}#rtq-pdf-modal .capa{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px}#rtq-pdf-modal .kicker{font-size:10.5px;font-weight:700;letter-spacing:.08em;color:#0284c7;text-transform:uppercase;margin:0 0 4px}#rtq-pdf-modal h1{font-size:19px;margin:0 0 4px;color:#0f172a}#rtq-pdf-modal .meta{font-size:12px;color:#475569;margin:0}#rtq-pdf-modal .reg{font-size:11.5px;background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;border-radius:8px;text-align:right;color:#0f172a}#rtq-pdf-modal .sec{margin-bottom:22px}#rtq-pdf-modal .sec h2{font-size:15px;margin:0 0 3px;color:#0f172a;border-left:4px solid #0284c7;padding-left:9px}#rtq-pdf-modal .sec h2 small{font-weight:500;color:#64748b;font-size:12px}#rtq-pdf-modal .sec-sub{font-size:12px;color:#475569;margin:0 0 10px 13px}#rtq-pdf-modal .at-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}#rtq-pdf-modal .at-card{border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;background:#f8fafc}#rtq-pdf-modal .at-hd{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}#rtq-pdf-modal .at-hd strong{font-size:14px;color:#0f172a}#rtq-pdf-modal .at-emp{font-size:11.5px;color:#334155}#rtq-pdf-modal .at-sec{font-size:10.5px;color:#64748b}#rtq-pdf-modal .at-px{text-align:right;white-space:nowrap}#rtq-pdf-modal .at-px b{font-size:13px;display:block;color:#0f172a}#rtq-pdf-modal .at-px small{font-size:11px;font-weight:700}#rtq-pdf-modal .up{color:#059669}#rtq-pdf-modal .dn{color:#dc2626}#rtq-pdf-modal .at-tags{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}#rtq-pdf-modal .at-tags span{font-size:10px;padding:2px 6px;border-radius:99px;background:#e2e8f0;color:#1e293b;font-weight:600}#rtq-pdf-modal .at-exp{font-size:11.5px;color:#1e293b;margin:6px 0 0}#rtq-pdf-modal .foot{margin-top:22px;padding-top:10px;border-top:1px solid #cbd5e1;font-size:10.5px;color:#64748b;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between}</style>'+
   '<div class="rtq-doc"><header class="capa"><div><p class="kicker">DIÁRIO DE TRADER · RESEARCH INSTITUCIONAL ('+E(MODELO_VER)+')</p><h1>'+E(tituloDoc)+'</h1><p class="meta">Competência '+E(mesRef)+' · Gerado em '+E(dataStr)+' · Rebalanceamento mensal automático</p></div>'+(reg?'<div class="reg"><b>Regime: '+E(reg.rotulo)+'</b><div>'+fmt(reg.pctAcimaMM200,0)+'% acima MM200</div></div>':'')+'</header>'+corpo+'<footer class="foot"><span>Diário de Trader · Mesa Quantitativa &amp; Equity Research</span><span>Material analítico educacional / simulado — não constitui oferta ou recomendação individualizada.</span></footer></div>'+
  '</div>';
 document.body.appendChild(modal);
 const setSt=(msg)=>{const el=modal.querySelector('#rtq-pdf-st');if(!el)return;el.style.display=msg?'block':'none';el.textContent=msg||'';};
 modal.querySelector('[data-rtq-pdf-x]')?.addEventListener('click',()=>modal.remove());
 modal.querySelector('[data-rtq-pdf-save]')?.addEventListener('click',async(ev)=>{
  const btn=ev.currentTarget;btn.disabled=true;setSt('Preparando PDF institucional (logos e gráficos)…');
  try{
   const pdf=await gerarPdfBinarioDossie(escopo,setSt);
   if(!pdf||!pdf.bytes)throw new Error('Biblioteca PDF indisponível.');
   const blob=new Blob([pdf.bytes],{type:'application/pdf'});
   const file=new File([blob],pdf.filename,{type:'application/pdf'});
   if(navigator.canShare&&navigator.canShare({files:[file]})){
    await navigator.share({files:[file],title:tituloDoc});
    setSt('✓ PDF institucional compartilhado / salvo.');
   }else{
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=pdf.filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
    setSt('✓ PDF institucional baixado ('+pdf.filename+').');
   }
  }catch(err){
   if(String(err?.name||'')==='AbortError')setSt('');
   else setSt('Não foi possível gerar o PDF: '+String(err?.message||err));
  }finally{btn.disabled=false;}
 });
 modal.querySelector('[data-rtq-pdf-tg]')?.addEventListener('click',async(ev)=>{
  const btn=ev.currentTarget;btn.disabled=true;setSt('Gerando PDF institucional e enviando ao Telegram…');
  try{
   const pdf=await gerarPdfBinarioDossie(escopo,setSt);
   if(!pdf||!pdf.base64)throw new Error('Não foi possível gerar o PDF.');
   setSt('Enviando PDF ao grupo do Telegram…');
   const r=await tgEnviarPdf({id:'manual-'+escopo+'-'+Date.now(),filename:pdf.filename,caption:'<b>📑 '+E(tituloDoc)+' · '+E(mesRef)+'</b>\n<i>Relatório Institucional com logos e mini-gráficos · '+E(dataStr)+'</i>',pdfBase64:pdf.base64,forcar:true});
   if(r?.ok)setSt('✓ PDF institucional enviado para o seu grupo no Telegram!');
   else if(r?.motivo==='telegram_nao_configurado')setSt('Configure TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID no Cloudflare Worker para ativar o envio.');
   else setSt('Falha no envio ao Telegram: '+String(r?.erro||'erro desconhecido'));
  }catch(err){setSt('Erro ao enviar: '+String(err?.message||err));}
  finally{btn.disabled=false;}
 });
 return true;
}

async function gerarPdfBinarioDossie(escopo='todas',onProgress){
 const prog=m=>{try{if(typeof onProgress==='function')onProgress(m);}catch{}};
 if(!root.PDFLib&&typeof document!=='undefined'){
  prog('Carregando motor PDF…');
  await new Promise((ok,err)=>{
   const s=document.createElement('script');
   s.src='pdf-lib.min.js';
   s.onload=ok;
   s.onerror=()=>err(new Error('Falha ao carregar pdf-lib.min.js'));
   document.head.appendChild(s);
  }).catch(()=>{});
 }
 const PL=root.PDFLib;
 if(!PL||!PL.PDFDocument)return null;
 const mens=lsGet(K.MENSAL,null),us=lsGet(K.US,null),fiis=lsGet(K.FIIS,null),etfs=lsGet(K.ETFS,null);
 const tecs=(lsGet(K.TEC,[])||[]).filter(t=>t&&t.status==='ativa');
 const ops=(lsGet(K.OPCOES,[])||[]).filter(o=>o&&o.status==='ativa');
 const fwds=(lsGet(K.FWD,[])||[]).filter(f=>f&&f.status==='encerrada');
 const reg=lsGet(K.REGIME,null);
 const mesRef=mens?.mesRef||us?.mesRef||new Date().toISOString().slice(0,7);
 const dataStr=new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
 const titulos={
  todas:'Dossie Institucional Completo - Todas as Carteiras',
  mensal:'Carteira Mensal Quant BR (Top 12)',
  us:'Carteira Internacional EUA (Top 10 - Wall St.)',
  fiis:'Carteira de Fundos Imobiliarios (FIIs)',
  etfs:'Carteira All Weather (ETFs Globais)',
  tec:'Carteira Swing Trade Tecnico (BR / EUA / Cripto)'
 };
 const safe=s=>String(s??'').replace(/[–—]/g,'-').replace(/[•·]/g,'|').replace(/[×]/g,'x').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\x20-\x7E\xA0-\xFF]/g,' ').replace(/\s+/g,' ').trim();

 const doc=await PL.PDFDocument.create();
 const font=await doc.embedFont(PL.StandardFonts.Helvetica);
 const bold=await doc.embedFont(PL.StandardFonts.HelveticaBold);
 /* v1528: o dossiê usa o kit visual padrão (cabeçalho escuro, seções douradas, tabelas reais, rodapé numerado); sem o kit, o desenho antigo continua. */
 const serifDossie=await doc.embedFont(PL.StandardFonts.TimesRomanBold);
 const KP=root.DiarioPDFKit?.criar?.(doc,PL,{sans:font,bold,serif:serifDossie},{kicker:'RESEARCH QUANTITATIVO  /  MESA QUANT & EQUITY RESEARCH',rodape:'Diário de Trader  •  Research Quantitativo  •  Ambiente simulado educacional, não constitui recomendação individualizada'})||null;

 // Coleta lista única de ativos para logos + mini-gráficos
 const itensGraf=[];
 const addGraf=(tk,mkt)=>{
  const u=String(tk||'').toUpperCase().trim();
  if(!u)return;
  const k=u+'|'+(mkt||'BR');
  if(!itensGraf.some(x=>x.k===k))itensGraf.push({k,tk:u,mkt:mkt||'BR'});
 };
 if(escopo==='todas'||escopo==='mensal')(mens?.posicoes||[]).forEach(p=>addGraf(p.ticker,'BR'));
 if(escopo==='todas'||escopo==='us')(us?.posicoes||[]).forEach(p=>addGraf(p.ticker,'US'));
 if(escopo==='todas'||escopo==='fiis')(fiis?.posicoes||[]).forEach(p=>addGraf(p.ticker,'BR'));
 if(escopo==='todas'||escopo==='etfs')(etfs?.posicoes||[]).forEach(p=>addGraf(p.ticker,'BR'));
 if(escopo==='todas'||escopo==='tec')tecs.forEach(t=>addGraf(t.ticker,t.market||'BR'));
 if(escopo==='todas')ops.forEach(o=>addGraf(o.ticker,'BR'));

 // 1) Carrega logos oficiais em lotes de 35 via DiarioPDFLogos
 prog('Carregando logos oficiais ('+itensGraf.length+' ativos)…');
 const logoMap=new Map();
 if(root.DiarioPDFLogos?.carregar){
  const tks=itensGraf.map(x=>x.tk);
  for(let i=0;i<tks.length;i+=35){
   try{
    const m=await root.DiarioPDFLogos.carregar(doc,tks.slice(i,i+35),7000);
    if(m)m.forEach((v,k)=>logoMap.set(k,v));
   }catch{}
  }
 }

 // 2) Carrega séries diárias (edge-cached na Cloudflare, zero egress Supabase) em lotes paralelos de 8
 const candlesMap=new Map();
 const tInicioGraf=Date.now();
 let grafDone=0;
 if(!tgEhTeste()){
  for(let i=0;i<itensGraf.length;i+=8){
   if(Date.now()-tInicioGraf>9500)break;
   const lote=itensGraf.slice(i,i+8);
   prog('Carregando mini-gráficos ('+Math.min(i+lote.length,itensGraf.length)+'/'+itensGraf.length+')…');
   await Promise.all(lote.map(async it=>{
    try{
     const cs=await Promise.race([tgBuscarCandles(it.tk,it.mkt),new Promise(r=>setTimeout(()=>r(null),3800))]);
     if(Array.isArray(cs)&&cs.length>=8)candlesMap.set(it.k,cs.slice(-60));
    }catch{}
    grafDone++;
   }));
  }
 }

 prog('Diagramando relatório institucional…');
 const W=595.28,H=841.89,M=KP?KP.M:34,maxW=KP?KP.CW:W-M*2,FOOT_H=26;
 const cNavy=KP?KP.C.ink:PL.rgb(0.043,0.075,0.141);
 const cGold=KP?KP.C.gold:PL.rgb(0.831,0.686,0.216);
 const cDark=KP?KP.C.ink:PL.rgb(0.06,0.09,0.16);
 const cSub=KP?KP.C.text:PL.rgb(0.24,0.30,0.39);
 const cMut=KP?KP.C.muted:PL.rgb(0.42,0.48,0.56);
 const cBgCard=KP?KP.C.paper:PL.rgb(0.976,0.984,0.994);
 const cBgAlt=KP?KP.C.panel:PL.rgb(0.945,0.962,0.982);
 const cBorder=KP?KP.C.rule:PL.rgb(0.84,0.88,0.93);
 const cWhite=PL.rgb(1,1,1);
 const cGreen=KP?KP.C.green:PL.rgb(0.05,0.58,0.38);
 const cRed=KP?KP.C.red:PL.rgb(0.82,0.18,0.22);
 const cChartBg=PL.rgb(0.067,0.094,0.153);
 const cChartGrid=PL.rgb(0.14,0.19,0.28);
 const cChartMm=PL.rgb(0.22,0.74,0.97);
 const cChartUp=PL.rgb(0.06,0.73,0.51);
 const cChartDn=PL.rgb(0.94,0.27,0.27);
 const cAmber=PL.rgb(0.96,0.62,0.04);
 const cOrange=PL.rgb(0.98,0.45,0.09);

 const MESAS_COR={
  br:PL.rgb(0.01,0.41,0.63),
  us:PL.rgb(0.31,0.27,0.90),
  fii:PL.rgb(0.02,0.47,0.34),
  etf:PL.rgb(0.71,0.33,0.04),
  sw:PL.rgb(0.43,0.16,0.85),
  op:PL.rgb(0.05,0.45,0.56)
 };

 let page=KP?null:doc.addPage([W,H]),y=H-M;
 /* Ponte com o kit: o kit conta o Y a partir do topo; este código, a partir da base. */
 const viaKit=fn=>{KP.y=H-y;fn();page=KP.pg;y=H-KP.y;};
 const novaPagina=()=>{
  if(KP){KP.pagina();page=KP.pg;y=H-KP.y;return;}
  page=doc.addPage([W,H]);
  // Faixa superior discreta nas páginas internas
  page.drawRectangle({x:0,y:H-24,width:W,height:24,color:cNavy});
  page.drawRectangle({x:0,y:H-25.5,width:W,height:1.5,color:cGold});
  page.drawText(safe('DIARIO DE TRADER | RESEARCH QUANTITATIVO'),{x:M,y:H-16,size:7.5,font:bold,color:cGold});
  const rTxt=safe((titulos[escopo]||titulos.todas)+' | '+mesRef);
  page.drawText(rTxt,{x:W-M-font.widthOfTextAtSize(rTxt,7.5),y:H-16,size:7.5,font,color:PL.rgb(0.78,0.83,0.90)});
  y=H-42;
 };
 const checkY=(need=24)=>{if(KP?(y-need<H-778):(y-need<M+FOOT_H))novaPagina();};

 const wrapW=(txt,f,sz,w)=>{
  const words=safe(txt).split(' '),lines=[];let cur='';
  for(const wd of words){
   if(!wd)continue;
   const test=cur?cur+' '+wd:wd;
   if(f.widthOfTextAtSize(test,sz)<=w)cur=test;
   else{
    if(cur)lines.push(cur);
    cur=wd;
   }
  }
  if(cur)lines.push(cur);
  return lines;
 };

 const drawLogo=(tk,x,yTop,sz,cor)=>{
  const drawn=root.DiarioPDFLogos?.desenhar?root.DiarioPDFLogos.desenhar(page,logoMap,tk,x,H-yTop,sz,H):0;
  if(drawn>0)return drawn;
  page.drawRectangle({x,y:yTop-sz,width:sz,height:sz,color:cor||cNavy});
  const ini=safe(tk).slice(0,2).toUpperCase()||'DT';
  const tw=bold.widthOfTextAtSize(ini,sz*0.42);
  page.drawText(ini,{x:x+(sz-tw)/2,y:yTop-sz*0.66,size:sz*0.42,font:bold,color:cWhite});
  return sz+5;
 };

 // Mini-gráfico vetorial de candlesticks (60 pregões + MM20 + níveis de referência)
 const drawMiniChart=(candles,x,yBot,w,h,opts={})=>{
  page.drawRectangle({x,y:yBot,width:w,height:h,color:cChartBg,borderColor:PL.rgb(0.20,0.26,0.36),borderWidth:0.75});
  if(!Array.isArray(candles)||candles.length<6){
   const msg='Serie 1D em atualizacao';
   const mw=font.widthOfTextAtSize(msg,7);
   page.drawText(msg,{x:x+(w-mw)/2,y:yBot+h/2-3,size:7,font,color:PL.rgb(0.55,0.62,0.72)});
   return;
  }
  const vis=candles.slice(-55);
  const refs=(opts.niveis||[]).filter(n=>n&&N(n.px)>0);
  let lo=Math.min(...vis.map(c=>c.l),...refs.map(n=>n.px));
  let hi=Math.max(...vis.map(c=>c.h),...refs.map(n=>n.px));
  const sp=Math.max(hi-lo,(vis[vis.length-1].c||1)*0.03);
  lo-=sp*0.08;hi+=sp*0.12;
  const pL=6,pR=34,pT=13,pB=6;
  const pw=w-pL-pR,ph=h-pT-pB;
  const xOf=i=>x+pL+(i+0.5)*(pw/vis.length);
  const yOf=p=>yBot+pB+((p-lo)/(hi-lo))*ph;

  // Cabeçalho micro do gráfico
  page.drawText(safe(opts.titulo||'60D | 1D | MM20'),{x:x+6,y:yBot+h-9.5,size:5.8,font:bold,color:PL.rgb(0.60,0.68,0.78)});
  // Grade horizontal
  for(let g=0;g<=2;g++){
   const gy=yBot+pB+(ph/2)*g;
   page.drawLine({start:{x:x+pL,y:gy},end:{x:x+w-pR,y:gy},thickness:0.4,color:cChartGrid});
  }
  // Candles OHLC vetoriais
  const cw=Math.max(1.2,Math.min(3.2,(pw/vis.length)*0.65));
  for(let i=0;i<vis.length;i++){
   const c=vis[i],cx=xOf(i),up=c.c>=c.o,col=up?cChartUp:cChartDn;
   page.drawLine({start:{x:cx,y:yOf(c.l)},end:{x:cx,y:yOf(c.h)},thickness:0.55,color:col});
   const yo=yOf(c.o),yc=yOf(c.c),yb=Math.min(yo,yc),bh=Math.max(0.9,Math.abs(yc-yo));
   page.drawRectangle({x:cx-cw/2,y:yb,width:cw,height:bh,color:col});
  }
  // Média móvel 20 períodos
  let prevMm=null;
  for(let i=0;i<vis.length;i++){
   if(i<5)continue;
   const ini=Math.max(0,i-19);
   let s=0;for(let j=ini;j<=i;j++)s+=vis[j].c;
   const mm=s/(i-ini+1),mx=xOf(i),my=yOf(mm);
   if(prevMm)page.drawLine({start:{x:prevMm.x,y:prevMm.y},end:{x:mx,y:my},thickness:0.85,color:cChartMm});
   prevMm={x:mx,y:my};
  }
  // Níveis horizontais de referência (Valor Justo, Entrada, Stop, Alvo)
  const usadosY=[];
  for(const n of refs){
   const ny=yOf(n.px);
   page.drawLine({start:{x:x+pL,y:ny},end:{x:x+w-pR+2,y:ny},thickness:0.8,color:n.cor||cAmber,dashArray:n.dash?[3,2]:undefined});
   let ly=ny;
   for(const uy of usadosY){if(Math.abs(ly-uy)<7.5)ly=uy+(ly>=uy?7.5:-7.5);}
   ly=Math.max(yBot+5,Math.min(yBot+h-14,ly));
   usadosY.push(ly);
   page.drawText(safe(n.lbl),{x:x+w-pR+4,y:ly-2,size:5.5,font:bold,color:n.cor||cAmber});
  }
  // Último preço
  const ult=vis[vis.length-1].c,uy=yOf(ult);
  page.drawCircle({x:xOf(vis.length-1),y:uy,size:1.8,color:cWhite});
  const ultTxt=fmt(ult,ult>=100?1:2);
  page.drawText(ultTxt,{x:x+w-font.widthOfTextAtSize(ultTxt,5.8)-4,y:yBot+h-9.5,size:5.8,font:bold,color:cWhite});
 };

 /* ---------- PÁGINA 1: CAPA & SUMÁRIO EXECUTIVO ---------- */
 const CAPA_H=118;
 if(KP){
  KP.pagina(titulos[escopo]||titulos.todas,'Competencia '+mesRef+'  |  Gerado em '+dataStr+'  |  Logos & Mini-graficos 1D  |  '+MODELO_VER);
  page=KP.pg;y=H-KP.y;
  if(reg)viaKit(()=>KP.destaque('Regime de mercado',safe(reg.rotulo||'Neutro').slice(0,40)+'  |  '+safe(fmt(reg.pctAcimaMM200,0)+'% acima da MM200')));
 }else{
 page.drawRectangle({x:0,y:H-CAPA_H,width:W,height:CAPA_H,color:cNavy});
 page.drawRectangle({x:0,y:H-CAPA_H-3,width:W,height:3,color:cGold});
 page.drawText(safe('DIARIO DE TRADER | MESA QUANTITATIVA & EQUITY RESEARCH ('+MODELO_VER+')'),{x:M,y:H-28,size:8,font:bold,color:cGold});
 const titLines=wrapW(titulos[escopo]||titulos.todas,bold,18,maxW-130);
 let ty=H-52;
 for(const tl of titLines.slice(0,2)){page.drawText(tl,{x:M,y:ty,size:18,font:bold,color:cWhite});ty-=21;}
 page.drawText(safe('Competencia '+mesRef+'  |  Gerado em '+dataStr+'  |  Logos & Mini-graficos 1D'),{x:M,y:H-102,size:8.5,font,color:PL.rgb(0.75,0.82,0.90)});
 if(reg){
  const rx=W-M-132,ry=H-92;
  page.drawRectangle({x:rx,y:ry,width:132,height:54,color:PL.rgb(0.09,0.14,0.24),borderColor:cGold,borderWidth:0.9});
  page.drawText('REGIME DE MERCADO',{x:rx+8,y:ry+40,size:6.5,font:bold,color:cGold});
  page.drawText(safe(reg.rotulo||'Neutro').slice(0,22),{x:rx+8,y:ry+24,size:9,font:bold,color:cWhite});
  page.drawText(safe(fmt(reg.pctAcimaMM200,0)+'% acima da MM200'),{x:rx+8,y:ry+10,size:7.5,font,color:PL.rgb(0.75,0.82,0.90)});
 }
 y=H-CAPA_H-20;
 }

 // Painel Executivo de 6 KPIs
 const retAvg=arr=>{
  if(!Array.isArray(arr)||!arr.length)return null;
  return R(arr.reduce((s,p)=>s+(N(p.retornoTotalPct??p.retornoPct)||0),0)/arr.length,2);
 };
 const kpiData=[
  {tit:'CARTEIRA BR (TOP 12)',val:(mens?.posicoes?.length||0)+' ativos',sub:(retAvg(mens?.posicoes)!=null?((retAvg(mens?.posicoes)>=0?'+':'')+fmt(retAvg(mens?.posicoes),2)+'% ret. medio'):'Quant + Histerese'),cor:MESAS_COR.br},
  {tit:'ACOES EUA (TOP 10)',val:(us?.posicoes?.length||0)+' ativos',sub:(retAvg(us?.posicoes)!=null?((retAvg(us?.posicoes)>=0?'+':'')+fmt(retAvg(us?.posicoes),2)+'% em US$'):'Wall St. Quality'),cor:MESAS_COR.us},
  {tit:'FIIS B3 (RENDA)',val:(fiis?.posicoes?.length||0)+' fundos',sub:(fiis?.dyMedio?('DY '+fmt(fiis.dyMedio,1)+'% a.a. | P/VP '+fmt(fiis.pvpMedio,2)):'Tijolo + Papel'),cor:MESAS_COR.fii},
  {tit:'ALL WEATHER (ETFS)',val:(etfs?.posicoes?.length||0)+' ETFs',sub:(etfs?.regimeRotulo||'Alocacao Macro'),cor:MESAS_COR.etf},
  {tit:'SWING TRADE ATIVO',val:tecs.length+' abertas',sub:'BR / EUA / Cripto (Stop-First)',cor:MESAS_COR.sw},
  {tit:'OPCOES (TRAVAS)',val:ops.length+' ativas',sub:'100% risco definido',cor:MESAS_COR.op}
 ];
 const kw=(maxW-16)/3,kh=46;
 if(KP)checkY(kh*2+30);
 for(let i=0;i<kpiData.length;i++){
  const colIdx=i%3,rowIdx=Math.floor(i/3);
  const kx=M+colIdx*(kw+8),ky=y-rowIdx*(kh+8)-kh;
  const kd=kpiData[i];
  page.drawRectangle({x:kx,y:ky,width:kw,height:kh,color:cBgCard,borderColor:cBorder,borderWidth:0.8});
  page.drawRectangle({x:kx,y:ky+kh-3,width:kw,height:3,color:KP?cGold:kd.cor});
  page.drawText(safe(kd.tit),{x:kx+8,y:ky+kh-14,size:6.8,font:bold,color:KP?cGold:kd.cor});
  page.drawText(safe(kd.val),{x:kx+8,y:ky+18,size:12,font:bold,color:cDark});
  page.drawText(safe(kd.sub).slice(0,28),{x:kx+8,y:ky+6,size:7.2,font,color:cMut});
 }
 y-=(kh*2+22);

 // Nota Editorial do Comitê Quantitativo
 const notaTxt='Metodologia Institucional (v1604): este dossie consolida as carteiras quantitativas (Acoes BR com limite setorial e histerese Top 25, Acoes EUA em dolar, FIIs com spread real sobre NTN-B e ETFs All Weather ajustados ao regime), alem do Motor Vivo unificado (8 estrategias canonicas, Price Action Pin Bar/Engolfo/Armadilha/Bipolaridade, filtro Anti-FOMO 2 sigma, hierarquia 1D de 3 alvos vs. 1 alvo de repique, checklist do piloto de 6 itens, Elliott/ZigZag resistentes a gaps), operacoes taticas de Swing Trade e travas verticais de Opcoes (Call/Put) com risco 100% definido.';
 if(KP)viaKit(()=>KP.destaque('Nota do Comitê Quantitativo & Metodologia',notaTxt));
 else{
 const notaLines=wrapW(notaTxt,font,8,maxW-18);
 const notaH=notaLines.length*11+22;
 page.drawRectangle({x:M,y:y-notaH,width:maxW,height:notaH,color:cBgAlt,borderColor:cBorder,borderWidth:0.8});
 page.drawRectangle({x:M,y:y-notaH,width:3,height:notaH,color:cGold});
 page.drawText('NOTA DO COMITE QUANTITATIVO & METODOLOGIA',{x:M+10,y:y-13,size:7.8,font:bold,color:cNavy});
 let ny=y-25;
 for(const ln of notaLines){page.drawText(ln,{x:M+10,y:ny,size:8,font,color:cSub});ny-=11;}
 y-=notaH+14;
 }

 // Helper: Faixa de Seção + Tabela Resumo Executiva
 const drawSectionHeader=(titulo,sub,cor)=>{
  if(KP){checkY(96);viaKit(()=>{KP.secao(titulo,2);if(sub)KP.paragrafo(sub,{size:8,color:KP.C.muted,depois:4});});return;}
  checkY(64);
  const sh=26;
  page.drawRectangle({x:M,y:y-sh,width:maxW,height:sh,color:cor});
  page.drawText(safe(titulo),{x:M+10,y:y-16,size:10.5,font:bold,color:cWhite});
  if(sub){
   const sw=font.widthOfTextAtSize(safe(sub),8);
   page.drawText(safe(sub),{x:M+maxW-sw-10,y:y-16,size:8,font,color:PL.rgb(0.92,0.96,1)});
  }
  y-=sh+8;
 };

 /* Tabela no desenho do kit (cabeçalho escuro, linhas alternadas, números à direita); só as colunas de texto longo encolhem, para "R$ 17.500,00" não quebrar. */
 const tabelaKP=(cab,rows)=>viaKit(()=>{
  const n=cab.length,sz=8.2,pad=7,CWk=KP.CW,Mk=KP.M,sf=v=>safe(v);
  const num=v=>/^[\s(+\-]*(R\$|US\$|\$)?\s*[+\-]?\d[\d.,]*\s*(%|x|pp|p\.p\.)?[\s)]*$/i.test(v)||/^(N\/D|-|—)$/i.test(v.trim());
  const nat=Array.from({length:n},(_,j)=>Math.max(bold.widthOfTextAtSize(sf(cab[j]).toUpperCase(),sz-0.6),...rows.map(r=>font.widthOfTextAtSize(sf(r[j]),sz)))+pad*2+3);
  const soma=nat.reduce((a,b)=>a+b,0),larga=w=>w>120,fixo=nat.filter(w=>!larga(w)).reduce((a,b)=>a+b,0),elast=nat.filter(larga).reduce((a,b)=>a+b,0);
  let cols;
  if(soma<=CWk)cols=nat.map((w,j)=>j===0?w+(CWk-soma):w);
  else if(elast>0&&CWk-fixo>elast*0.3)cols=nat.map(w=>larga(w)?w*((CWk-fixo)/elast):w);
  else cols=nat.map(w=>w/soma*CWk);
  const dir=Array.from({length:n},(_,j)=>j>0&&rows.length>0&&rows.every(r=>!r[j]||num(sf(r[j]))));
  const cabeca=()=>{
   KP.garantir(42);
   KP.rect(Mk,KP.y,CWk,22,KP.C.ink);let x=Mk;
   for(let j=0;j<n;j++){KP.escrever(sf(cab[j]).toUpperCase(),dir[j]?x+cols[j]-pad:x+pad,KP.y+7,{font:'bold',size:sz-0.6,color:j?KP.C.gold:KP.C.white,right:dir[j]});x+=cols[j];}
   KP.y=KP.y+22;
  };
  cabeca();
  rows.forEach((r,i)=>{
   const partes=r.map((c,j)=>KP.quebrar(sf(c),cols[j]-pad*2,{size:sz}).slice(0,4));
   const h=Math.max(1,...partes.map(q=>q.length))*(sz+3.6)+9;
   if(KP.y+h>780){KP.pagina();cabeca();}
   KP.rect(Mk,KP.y,CWk,h,i%2?KP.C.paper:KP.C.panel);let x=Mk;
   for(let j=0;j<n;j++){(partes[j]||[]).forEach((l,q)=>KP.escrever(l,dir[j]?x+cols[j]-pad:x+pad,KP.y+5+q*(sz+3.6),{size:sz,font:j===0?'bold':undefined,right:dir[j],color:j===0?KP.C.ink:KP.C.text}));x+=cols[j];}
   KP.regua(Mk,KP.y+h,Mk+CWk,KP.C.rule,0.4);KP.y=KP.y+h;
  });
  KP.y=KP.y+12;
 });

 const drawSummaryTable=(headers,rowsData,colWidths)=>{
  if(!rowsData.length)return;
  if(KP){tabelaKP(headers.map(h=>String(h)),rowsData.map(row=>row.map(cell=>String(typeof cell==='object'&&cell?cell.t:(cell??'')))));return;}
  const rowH=15,headH=17;
  checkY(headH+Math.min(rowsData.length,4)*rowH+8);
  const drawHead=()=>{
   page.drawRectangle({x:M,y:y-headH,width:maxW,height:headH,color:cNavy});
   let cx=M+6;
   for(let i=0;i<headers.length;i++){
    page.drawText(safe(headers[i]),{x:cx,y:y-12,size:7.2,font:bold,color:cWhite});
    cx+=colWidths[i];
   }
   y-=headH;
  };
  drawHead();
  for(let r=0;r<rowsData.length;r++){
   if(y-rowH<M+FOOT_H){novaPagina();drawHead();}
   const row=rowsData[r];
   page.drawRectangle({x:M,y:y-rowH,width:maxW,height:rowH,color:r%2===0?cWhite:cBgCard,borderColor:PL.rgb(0.90,0.93,0.96),borderWidth:0.4});
   let cx=M+6;
   for(let i=0;i<row.length;i++){
    const cell=row[i];
    const txt=safe(typeof cell==='object'?cell.t:cell);
    const col=typeof cell==='object'&&cell.c?cell.c:(i===0?cDark:cSub);
    const fn=i===0||(typeof cell==='object'&&cell.b)?bold:font;
    page.drawText(txt.slice(0,34),{x:cx,y:y-10.5,size:7.3,font:fn,color:col});
    cx+=colWidths[i];
   }
   y-=rowH;
  }
  y-=10;
 };

 // Helper: Card Institucional Completo com Logo + Métricas + Mini-Gráfico + Tese + Saída
 const drawAssetCard=(cfg)=>{
  const chartW=172,chartH=82,leftW=maxW-chartW-22;
  const teseLines=wrapW('Por que entrou: '+(cfg.tese||'Selecionado pelos criterios quantitativos da mesa.'),font,7.6,leftW).slice(0,4);
  const riscoLines=wrapW('Saida / Risco: '+(cfg.risco||'Revisao mensal na regua dura setorial e histerese.'),font,7.3,leftW).slice(0,2);
  const bodyTextH=(teseLines.length*10)+(riscoLines.length*9.5)+6;
  const cardH=Math.max(114,56+bodyTextH+10);
  checkY(cardH+8);

  const cardTop=y,cardBot=y-cardH;
  page.drawRectangle({x:M,y:cardBot,width:maxW,height:cardH,color:cWhite,borderColor:cBorder,borderWidth:0.85});
  page.drawRectangle({x:M,y:cardBot,width:3.5,height:cardH,color:KP?cGold:(cfg.cor||cNavy)});

  // Cabeçalho do card (Logo + Ticker + Empresa + Preço/Var)
  const hx=M+10,hy=cardTop-8;
  const logoAdv=drawLogo(cfg.ticker,hx,hy,20,KP?cNavy:cfg.cor);
  page.drawText(safe(cfg.ticker),{x:hx+logoAdv,y:hy-9,size:10.5,font:bold,color:cDark});
  const subHead=safe((cfg.empresa||'')+(cfg.tag?' | '+cfg.tag:'')).slice(0,44);
  page.drawText(subHead,{x:hx+logoAdv,y:hy-19,size:7.2,font,color:cMut});

  // Preço e variação alinhados à direita da coluna esquerda
  if(cfg.precoStr){
   const pw=bold.widthOfTextAtSize(safe(cfg.precoStr),9.5);
   page.drawText(safe(cfg.precoStr),{x:M+10+leftW-pw,y:hy-9,size:9.5,font:bold,color:cDark});
  }
  if(cfg.varStr){
   const vw=bold.widthOfTextAtSize(safe(cfg.varStr),7.6);
   page.drawText(safe(cfg.varStr),{x:M+10+leftW-vw,y:hy-19,size:7.6,font:bold,color:cfg.varPos===false?cRed:cfg.varPos===true?cGreen:cMut});
  }

  // Faixa de 4 métricas-chave
  const mets=(cfg.metricas||[]).slice(0,4);
  if(mets.length){
   const mw=(leftW-(mets.length-1)*4)/mets.length,mh=24,my=hy-26-mh;
   for(let i=0;i<mets.length;i++){
    const mx=hx+i*(mw+4);
    page.drawRectangle({x:mx,y:my,width:mw,height:mh,color:cBgCard,borderColor:PL.rgb(0.89,0.92,0.95),borderWidth:0.5});
    page.drawText(safe(mets[i][0]),{x:mx+5,y:my+15,size:6.2,font:bold,color:cMut});
    page.drawText(safe(mets[i][1]).slice(0,16),{x:mx+5,y:my+5,size:7.8,font:bold,color:cDark});
   }
  }

  // Texto da tese + critério de saída
  let ty2=hy-58;
  for(const ln of teseLines){page.drawText(ln,{x:hx,y:ty2,size:7.6,font,color:cSub});ty2-=10;}
  ty2-=2;
  for(const ln of riscoLines){page.drawText(ln,{x:hx,y:ty2,size:7.3,font,color:cMut});ty2-=9.5;}

  // Mini-gráfico vetorial à direita
  const gx=M+maxW-chartW-8,gy=cardBot+(cardH-chartH)/2;
  drawMiniChart(cfg.candles,gx,gy,chartW,chartH,{titulo:cfg.chartTit||'60D | 1D | MM20',niveis:cfg.niveis||[]});

  y=cardBot-8;
 };

 /* ---------- SEÇÃO 1: CARTEIRA BR (TOP 12) ---------- */
 if((escopo==='todas'||escopo==='mensal')&&mens?.posicoes?.length){
  const list=mens.posicoes;
  drawSectionHeader('1. CARTEIRA MENSAL QUANT BR (TOP 12)',list.length+' ativos | Pesos iguais | Histerese Top 25',MESAS_COR.br);
  drawSummaryTable(
   ['ATIVO','EMPRESA','PRECO','VAR.','SAUDE','VALOR JUSTO'],
   list.map(p=>{
    const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoTotalPct??p.retornoPct);
    return [p.ticker,p.empresa||'-',px>0?'R$ '+fmt(px,2):'-',{t:ret!=null?((ret>=0?'+':'')+fmt(ret,2)+'%'):'-',c:ret!=null?(ret>=0?cGreen:cRed):cMut,b:true},p.saude5!=null?fmt(p.saude5,2)+'/5':'-',p.justo>0?'R$ '+fmt(p.justo,2):'-'];
   }),
   [58,162,72,62,62,110]
  );
  for(const p of list){
   const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoTotalPct??p.retornoPct);
   const marg=p.justo>0&&px>0?R(((p.justo/px)-1)*100,0):null;
   drawAssetCard({
    ticker:p.ticker,empresa:p.empresa,tag:p.setor||'B3',cor:MESAS_COR.br,
    precoStr:px>0?'R$ '+fmt(px,2):'',
    varStr:ret!=null?((ret>=0?'+':'')+fmt(ret,2)+'%'):'',varPos:ret!=null?ret>=0:null,
    metricas:[
     ['SAUDE QUANT',p.saude5!=null?fmt(p.saude5,2)+' / 5':'-'],
     ['PIOTROSKI',p.fscore!=null?p.fscore+' / 9':'-'],
     ['VALOR JUSTO',p.justo>0?'R$ '+fmt(p.justo,2):'-'],
     ['MARGEM / DY',(marg!=null?(marg>=0?'+':'')+marg+'%':'-')+(p.dy?' | DY '+fmt(p.dy,1)+'%':'')]
    ],
    tese:p.explicacao||p.motivo,
    risco:'Sai no rebalanceamento mensal se cair abaixo do Top 25, perder Saude < 2,8/5 ou falhar na regua dura setorial.',
    candles:candlesMap.get(String(p.ticker||'').toUpperCase()+'|BR'),
    chartTit:p.ticker+' | 1D | MM20',
    niveis:[p.justo>0?{px:p.justo,lbl:'JUSTO',cor:cAmber,dash:true}:null,p.precoEntrada>0?{px:p.precoEntrada,lbl:'ENT',cor:cChartMm,dash:true}:null]
   });
  }
 }

 /* ---------- SEÇÃO 2: CARTEIRA INTERNACIONAL EUA (TOP 10) ---------- */
 if((escopo==='todas'||escopo==='us')&&us?.posicoes?.length){
  const list=us.posicoes;
  drawSectionHeader('2. CARTEIRA INTERNACIONAL EUA (TOP 10)',list.length+' ativos em US$ | S&P 500 & Nasdaq',MESAS_COR.us);
  drawSummaryTable(
   ['TICKER','EMPRESA','PRECO (US$)','VAR.','SAUDE','VALOR JUSTO'],
   list.map(p=>{
    const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoTotalPct??p.retornoPct);
    return [p.ticker,p.empresa||'-',px>0?'US$ '+fmt(px,2):'-',{t:ret!=null?((ret>=0?'+':'')+fmt(ret,2)+'%'):'-',c:ret!=null?(ret>=0?cGreen:cRed):cMut,b:true},p.saude5!=null?fmt(p.saude5,2)+'/5':'-',p.justo>0?'US$ '+fmt(p.justo,2):'-'];
   }),
   [58,162,72,62,62,110]
  );
  for(const p of list){
   const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoTotalPct??p.retornoPct);
   const marg=p.justo>0&&px>0?R(((p.justo/px)-1)*100,0):null;
   drawAssetCard({
    ticker:p.ticker,empresa:p.empresa,tag:(p.setor||'Wall St.')+' | US$',cor:MESAS_COR.us,
    precoStr:px>0?'US$ '+fmt(px,2):'',
    varStr:ret!=null?((ret>=0?'+':'')+fmt(ret,2)+'%'):'',varPos:ret!=null?ret>=0:null,
    metricas:[
     ['SAUDE QUANT',p.saude5!=null?fmt(p.saude5,2)+' / 5':'-'],
     ['PIOTROSKI',p.fscore!=null?p.fscore+' / 9':'-'],
     ['VALOR JUSTO',p.justo>0?'US$ '+fmt(p.justo,2):'-'],
     ['MARGEM',marg!=null?((marg>=0?'+':'')+marg+'%'):'-']
    ],
    tese:p.explicacao||p.motivo,
    risco:'Exposicao dolarizada: revisada mensalmente por qualidade de caixa (FCF), ROIC e multiplo frente aos pares EUA.',
    candles:candlesMap.get(String(p.ticker||'').toUpperCase()+'|US'),
    chartTit:p.ticker+' | NYSE/NDQ | MM20',
    niveis:[p.justo>0?{px:p.justo,lbl:'JUSTO',cor:cAmber,dash:true}:null,p.precoEntrada>0?{px:p.precoEntrada,lbl:'ENT',cor:cChartMm,dash:true}:null]
   });
  }
 }

 /* ---------- SEÇÃO 3: CARTEIRA DE FIIs ---------- */
 if((escopo==='todas'||escopo==='fiis')&&fiis?.posicoes?.length){
  const list=fiis.posicoes;
  drawSectionHeader('3. CARTEIRA DE FUNDOS IMOBILIARIOS (FIIs)',list.length+' fundos | DY medio '+fmt(fiis.dyMedio,1)+'% | P/VP '+fmt(fiis.pvpMedio,2),MESAS_COR.fii);
  drawSummaryTable(
   ['FII','SEGMENTO','COTA','P/VP','DY 12M','SPREAD NTN-B'],
   list.map(p=>{
    const px=N(p.precoAtual??p.precoEntrada);
    return [p.ticker,(p.tipo||'')+' '+(p.segmento||''),px>0?'R$ '+fmt(px,2):'-',p.pvp?fmt(p.pvp,2)+'x':'-',p.dy?fmt(p.dy,1)+'%':'-',p.spread!=null?((p.spread>=0?'+':'')+fmt(p.spread,2)+'pp'):'-'];
   }),
   [62,158,72,62,68,104]
  );
  for(const p of list){
   const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoPct);
   drawAssetCard({
    ticker:p.ticker,empresa:(p.tipo||'FII')+' - '+(p.segmento||'Multicategoria'),tag:'Isento IR',cor:MESAS_COR.fii,
    precoStr:px>0?'R$ '+fmt(px,2):'',
    varStr:p.dy?'DY '+fmt(p.dy,1)+'% a.a.':'',varPos:true,
    metricas:[
     ['P/VP',p.pvp?fmt(p.pvp,2)+'x':'-'],
     ['DY 12M',p.dy?fmt(p.dy,1)+'%':'-'],
     ['RENDA / MES',p.dyMensal?'~'+fmt(p.dyMensal,2)+'%':'-'],
     ['SPREAD NTN-B',p.spread!=null?((p.spread>=0?'+':'')+fmt(p.spread,2)+'pp'):'-']
    ],
    tese:p.explicacao||'Selecionado por desconto patrimonial, liquidez e spread real positivo sobre a NTN-B.',
    risco:'Sai se o P/VP perder margem de seguranca, a vacancia subir acima do teto ou o spread sobre NTN-B comprimir.',
    candles:candlesMap.get(String(p.ticker||'').toUpperCase()+'|BR'),
    chartTit:p.ticker+' | 1D | MM20',
    niveis:[p.precoEntrada>0?{px:p.precoEntrada,lbl:'ENT',cor:cAmber,dash:true}:null]
   });
  }
 }

 /* ---------- SEÇÃO 4: CARTEIRA ALL WEATHER (ETFs) ---------- */
 if((escopo==='todas'||escopo==='etfs')&&etfs?.posicoes?.length){
  const list=etfs.posicoes;
  drawSectionHeader('4. CARTEIRA ALL WEATHER (ETFs)',list.length+' ETFs | Alocacao dinamica por regime',MESAS_COR.etf);
  drawSummaryTable(
   ['ETF','NOME / QUADRANTE','COTA','PESO','TAXA','VAR.'],
   list.map(p=>{
    const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoPct);
    return [p.ticker,(p.nome||p.empresa||'')+'',px>0?'R$ '+fmt(px,2):'-',p.pesoPct!=null?fmt(p.pesoPct,0)+'%':'-',p.taxa!=null?fmt(p.taxa,2)+'%':'-',{t:ret!=null?((ret>=0?'+':'')+fmt(ret,2)+'%'):'-',c:ret!=null?(ret>=0?cGreen:cRed):cMut,b:true}];
   }),
   [62,196,72,56,60,80]
  );
  for(const p of list){
   const px=N(p.precoAtual??p.precoEntrada),ret=N(p.retornoPct);
   drawAssetCard({
    ticker:p.ticker,empresa:p.nome||p.empresa||'ETF Global',tag:p.quadrante||'All Weather',cor:MESAS_COR.etf,
    precoStr:px>0?'R$ '+fmt(px,2):'',
    varStr:p.pesoPct!=null?'Peso '+fmt(p.pesoPct,0)+'%':'',varPos:null,
    metricas:[
     ['PESO REGIME',p.pesoPct!=null?fmt(p.pesoPct,0)+'%':'-'],
     ['TAXA ADM.',p.taxa!=null?fmt(p.taxa,2)+'% a.a.':'-'],
     ['RETORNO',ret!=null?((ret>=0?'+':'')+fmt(ret,2)+'%'):'-'],
     ['QUADRANTE',String(p.quadrante||'Macro').slice(0,14)]
    ],
    tese:p.explicacao||'Componente estrutural All Weather para equilibrar risco entre inflacao, juros, dolar e crescimento.',
    risco:'Pesos ajustados automaticamente quando o regime de mercado alterna entre Defensivo, Neutro e Expansao.',
    candles:candlesMap.get(String(p.ticker||'').toUpperCase()+'|BR'),
    chartTit:p.ticker+' | 1D | MM20',
    niveis:[p.precoEntrada>0?{px:p.precoEntrada,lbl:'ENT',cor:cAmber,dash:true}:null]
   });
  }
 }

 /* ---------- SEÇÃO 4B: RENDA FIXA (RESERVA & DIVISÃO DE TÍTULOS) ---------- */
 if(escopo==='todas'||escopo==='rf'){
  const ptRf=getPatrimonio(),divRf=divisaoPatrimonio(ptRf),rfCfg=getRfSimCfg(divRf.valores.rf);
  const perfRf=RF_PERFIS[rfCfg.perfil]||RF_PERFIS.equilibrado;
  const cdiRf=cdiAtualAnual(),ipcaRf=ipca12Atual()??macroValor1652('ipca12')??0; // v1652: reserva do módulo central
  drawSectionHeader('RENDA FIXA - DIVISAO POR CLASSE DE TITULO','Perfil: '+perfRf.nome+' | Total R$ '+fmt(rfCfg.valor,2),MESAS_COR.fii);
  drawSummaryTable(
   ['CLASSE / TITULO','TIPO','PESO','VALOR (R$)','TAXA LIQ. EST.'],
   perfRf.pesos.map(it=>{
    const vF=R(rfCfg.valor*it.pct/100,2);
    const txL=it.id==='lci'?R(cdiRf*0.90,2):it.id==='ipca'?R((ipcaRf+6.2)*0.85,2):it.id==='pre'?R((cdiRf+0.5)*0.85,2):R(cdiRf*0.85,2);
    return [it.nome.slice(0,32),it.tipo,it.pct+'%','R$ '+fmt(vF,2),fmt(txL,2)+'% a.a.'];
   }),
   [176,105,46,96,104]
  );
 }

 /* ---------- SEÇÃO 5: SWING TRADE TÉCNICO (BRASIL vs EXTERIOR) ---------- */
 if((escopo==='todas'||escopo==='tec')&&tecs.length){
  const tecsBr=tecs.filter(t=>(t.market||'BR')==='BR');
  const tecsExt=tecs.filter(t=>(t.market||'BR')!=='BR');
  const renderGrupoSwPdf=(titSw,subSw,arrSw)=>{
   if(!arrSw.length)return;
   drawSectionHeader(titSw,subSw,MESAS_COR.sw);
   drawSummaryTable(
    ['ATIVO','MERC.','ENTRADA (DATA)','ENT.','STOP','ALVO / RETORNO'],
    arrSw.map(t=>{
     const o=t.originais||{},cur=CURR[t.market]||'R$';
     return [t.ticker,t.market||'BR',fmtDataCurta(t.criadaEm)||'-',cur+' '+fmt(o.entrada,2),cur+' '+fmt(o.stop,2),cur+' '+fmt(o.alvos?.[1]||o.alvos?.[0],2)+' ('+fmt(o.rr,2)+'x)'];
    }),
    [62,48,108,76,76,156]
   );
   for(const t of arrSw){
    const o=t.originais||{},cur=CURR[t.market]||'R$';
    const cv=cotVivo(t.ticker,t.cotacaoAtual),pxAt=cv.px??t.cotacaoAtual??o.entrada;
    const varPct=o.entrada>0&&pxAt>0?R(((pxAt/o.entrada)-1)*100,2):null;
    const a1=o.alvos?.[0],a2=o.alvos?.[1]||a1;
    drawAssetCard({
     ticker:t.ticker,empresa:'Swing Trade '+(t.market||'BR')+' | '+t.tf+' | '+t.estrategia,
     tag:'Ent. '+fmtDataCurta(t.criadaEm),cor:MESAS_COR.sw,
     precoStr:pxAt>0?cur+' '+fmt(pxAt,2):'',
     varStr:varPct!=null?((varPct>=0?'+':'')+fmt(varPct,2)+'%'):'',varPos:varPct!=null?varPct>=0:null,
     metricas:[
      ['ENTRADA TRAV.',cur+' '+fmt(o.entrada,2)],
      ['STOP LOSS',cur+' '+fmt(o.stop,2)],
      ['ALVO 1 / 2',cur+' '+fmt(a1,2)+(a2&&a2!==a1?' / '+fmt(a2,2):'')],
      ['RISCO/RETORNO',fmt(o.rr,2)+'x | '+diasEmAberto(t.criadaEm)+'d']
     ],
     tese:t.explicacao||t.motivo||'Setup tecnico validado com tendencia primaria de alta e momentum.',
     risco:'Invalidacao objetiva abaixo de '+cur+' '+fmt(o.stop,2)+' (regra conservadora Stop-First durante o pregao).',
     candles:candlesMap.get(String(t.ticker||'').toUpperCase()+'|'+(t.market||'BR')),
     chartTit:t.ticker+' | SWING 1D',
     niveis:[
      a2>0?{px:a2,lbl:'ALVO',cor:cChartUp}:null,
      o.entrada>0?{px:o.entrada,lbl:'ENT',cor:cAmber}:null,
      o.stop>0?{px:o.stop,lbl:'STOP',cor:cOrange}:null
     ]
    });
   }
  };
  renderGrupoSwPdf('5A. SWING TRADE BRASIL - B3 (EM ABERTO)',tecsBr.length+' operacoes travadas | Stop-First',tecsBr);
  renderGrupoSwPdf('5B. SWING TRADE EXTERIOR - EUA & CRIPTO (EM ABERTO)',tecsExt.length+' operacoes travadas | Stop-First',tecsExt);
 }

 /* ---------- SEÇÃO 6: OPÇÕES (TRAVAS DE RISCO DEFINIDO) ---------- */
 if(escopo==='todas'&&ops.length){
  drawSectionHeader('6. OPCOES - ESTRUTURAS DE RISCO DEFINIDO',ops.length+' estruturas ativas | Zero venda descoberta',MESAS_COR.op);
  for(const o of ops){
   const comPernas=Array.isArray(o.pernas)&&o.pernas.length;
   if(comPernas){
    const eqs=(o.equilibrios||[]).map(x=>fmt(x,2)).join(' e ');
    drawAssetCard({
     ticker:o.ticker,empresa:o.estrutura+' | Venc. '+String(o.vencimento||'').split('-').reverse().join('/'),
     tag:'Ent. '+fmtDataCurta(o.criadaEm),cor:MESAS_COR.op,
     precoStr:'Spot R$ '+fmt(o.spotAtual??o.spotEntrada,2),
     varStr:(o.retornoPct>=0?'+':'')+fmt(o.retornoPct,1)+'%',varPos:o.retornoPct>=0,
     metricas:[
      ['PERNAS',o.pernas.map(p=>(p.lado>0?'C ':'V ')+(N(p.qtd)>1?p.qtd+'x ':'')+(p.tipo==='C'?'CALL ':'PUT ')+fmt(p.k,2)).join(' | ')],
      [N(o.credito)>0?'CREDITO':'DEBITO','R$ '+fmt(N(o.credito)>0?o.credito:o.debito,2)],
      ['PERDA / GANHO MAX.','R$ '+fmt(o.perdaMax,2)+' / '+(o.ganhoIlimitado?'sem teto':'R$ '+fmt(o.ganhoMax,2))],
      ['EQUILIBRIO',eqs||'N/D']
     ],
     tese:o.explicacao||o.tese||'',
     risco:'Perda maxima de R$ '+fmt(o.perdaMax,2)+' por opcao, conhecida na montagem. '+(o.invalidacao||''),
     candles:candlesMap.get(String(o.ticker||'').toUpperCase()+'|BR'),
     chartTit:o.ticker+' | OPCOES 1D',
     niveis:[
      ...(o.equilibrios||[]).slice(0,2).map(x=>({px:x,lbl:'EQ.',cor:cChartMm,dash:true})),
      o.spotEntrada>0?{px:o.spotEntrada,lbl:'SPOT',cor:cAmber}:null
     ]
    });
    continue;
   }
   drawAssetCard({
    ticker:o.ticker,empresa:o.estrutura+' | Venc. '+String(o.vencimento||'').split('-').reverse().join('/'),
    tag:'Ent. '+fmtDataCurta(o.criadaEm),cor:MESAS_COR.op,
    precoStr:'Spot R$ '+fmt(o.spotAtual??o.spotEntrada,2),
    varStr:(o.retornoPct>=0?'+':'')+fmt(o.retornoPct,1)+'%',varPos:o.retornoPct>=0,
    metricas:[
     ['STRIKES C/V',fmt(o.strikeCompra,2)+' / '+fmt(o.strikeVenda,2)],
     ['RISCO MAX.', 'R$ '+fmt(o.riscoMax,2)],
     ['GANHO MAX.','R$ '+fmt(o.ganhoMax,2)],
     ['PAYOFF / BE',fmt(o.payoff,2)+'x | '+fmt(o.breakeven,2)]
    ],
    tese:o.explicacao||o.tese||'Trava vertical com risco maximo travado no debito pago.',
    risco:'Perda maxima limitada ao debito de R$ '+fmt(o.riscoMax,2)+'; liquidacao/revisao ate o vencimento '+o.vencimento+'.',
    candles:candlesMap.get(String(o.ticker||'').toUpperCase()+'|BR'),
    chartTit:o.ticker+' | OPCOES 1D',
    niveis:[
     o.strikeVenda>0?{px:o.strikeVenda,lbl:'STK V',cor:cChartUp}:null,
     o.breakeven>0?{px:o.breakeven,lbl:'B.E.',cor:cChartMm,dash:true}:null,
     o.spotEntrada>0?{px:o.spotEntrada,lbl:'SPOT',cor:cAmber}:null
    ]
   });
  }
 }

 /* ---------- SEÇÃO 7: HISTÓRICO DE TROCAS / ENCERRADAS ---------- */
 const histBr=Array.isArray(mens?.historico)?mens.historico.slice(0,12):[];
 if((escopo==='todas'||escopo==='mensal')&&histBr.length){
  drawSectionHeader('HISTORICO DE TROCAS DA CARTEIRA BR',histBr.length+' registros auditados',cNavy);
  drawSummaryTable(
   ['ATIVO','ENTRADA','SAIDA','RETORNO','MOTIVO OBJETIVO'],
   histBr.map(h=>{
    const r=N(h.retornoPct);
    return [h.ticker,'R$ '+fmt(h.precoEntrada,2),'R$ '+fmt(h.precoSaida,2),{t:r!=null?((r>=0?'+':'')+fmt(r,2)+'%'):'-',c:r!=null?(r>=0?cGreen:cRed):cMut,b:true},h.motivoSaida||'-'];
   }),
   [60,72,72,62,260]
  );
 }
 if((escopo==='todas'||escopo==='tec')&&fwds.length){
  const histSw=fwds.slice(0,12);
  drawSectionHeader('HISTORICO DE SWING TRADE ENCERRADAS',histSw.length+' operacoes fechadas',cNavy);
  drawSummaryTable(
   ['ATIVO','ENTRADA','SAIDA','RESULT. (× RISCO)','MOTIVO'],
   histSw.map(h=>{
    const r=N(h.resultadoR);
    return [h.ticker,fmt(h.entrada,2),fmt(h.saida,2),{t:r!=null?((r>=0?'+':'')+fmt(r,2)+'×'):'-',c:r!=null?(r>=0?cGreen:cRed):cMut,b:true},h.motivo||'-'];
   }),
   [66,80,80,76,224]
  );
 }

 /* ---------- SEÇÃO 8 (v1295): OPERAÇÕES ENCERRADAS — DESEMPENHO, EVOLUÇÃO E BACKTEST ---------- */
 const capPdf=getCapitalOp();
 const blocosBt=[];
 if(escopo==='todas'||escopo==='tec'){
  const lst=swingEncerradas(lsGet(K.TEC,[]),lsGet(K.FWD,[]));
  blocosBt.push({nome:'SWING TRADE (B3)',cor:MESAS_COR.sw,lista:lst,curva:curvaCapital(lst,capPdf.swing.capital,capPdf.swing.riscoPct,'swing'),regra:'Risco de '+fmt(capPdf.swing.riscoPct,2)+'% do capital por operacao; resultado = R x risco; reinvestido.'});
 }
 if(escopo==='todas'){
  const lst=opcoesEncerradas(lsGet(K.OPCOES,[]));
  blocosBt.push({nome:'OPCOES (TRAVAS)',cor:MESAS_COR.op,lista:lst,curva:curvaCapital(lst,capPdf.opcoes.capital,capPdf.opcoes.riscoPct,'opcoes'),regra:'Verba de '+fmt(capPdf.opcoes.riscoPct,1)+'% do capital por trava (debito = perda maxima); reinvestido.'});
 }
 const drawCurvaPdf=(curva,x,yBot,w,h,cor)=>{
  page.drawRectangle({x,y:yBot,width:w,height:h,color:cChartBg,borderColor:PL.rgb(0.20,0.26,0.36),borderWidth:0.75});
  const pts=curva.pontos.map(p=>p.equity);
  if(pts.length<2){
   const msg='Sem operacoes encerradas ainda';
   page.drawText(msg,{x:x+(w-font.widthOfTextAtSize(msg,7.5))/2,y:yBot+h/2-3,size:7.5,font,color:PL.rgb(0.55,0.62,0.72)});
   return;
  }
  const lo=Math.min(...pts),hi=Math.max(...pts),sp=(hi-lo)||Math.max(1,hi*0.02);
  const pL=8,pR=46,pT=14,pB=10,pw=w-pL-pR,ph=h-pT-pB;
  const xOf=i=>x+pL+i/(pts.length-1)*pw,yOf=v=>yBot+pB+((v-lo)/sp)*ph;
  page.drawText('CURVA DE CAPITAL (R$) | '+curva.n+' encerradas',{x:x+8,y:yBot+h-10,size:6.2,font:bold,color:PL.rgb(0.60,0.68,0.78)});
  const yb=yOf(curva.capitalInicial);
  page.drawLine({start:{x:x+pL,y:yb},end:{x:x+w-pR,y:yb},thickness:0.6,color:cChartGrid,dashArray:[3,2]});
  if(Math.abs(yb-yOf(pts[pts.length-1]))>=9)page.drawText(safe(fmt(curva.capitalInicial,0)),{x:x+w-pR+4,y:yb-2,size:5.8,font,color:PL.rgb(0.60,0.68,0.78)});
  for(let i=1;i<pts.length;i++)page.drawLine({start:{x:xOf(i-1),y:yOf(pts[i-1])},end:{x:xOf(i),y:yOf(pts[i])},thickness:1.2,color:cor});
  const ult=pts[pts.length-1];
  page.drawCircle({x:xOf(pts.length-1),y:yOf(ult),size:1.9,color:cWhite});
  page.drawText(safe(fmt(ult,0)),{x:x+w-pR+4,y:Math.min(yBot+h-20,Math.max(yBot+4,yOf(ult)-2)),size:6.2,font:bold,color:cWhite});
 };
 if(blocosBt.length){
  drawSectionHeader('OPERACOES ENCERRADAS | DESEMPENHO E BACKTEST',blocosBt.reduce((s,b)=>s+b.curva.n,0)+' operacoes fechadas',cNavy);
  for(const b of blocosBt){
   const c=b.curva;
   checkY(190);
   if(KP)viaKit(()=>{KP.secao(b.nome,3);KP.paragrafo(b.regra,{size:8,color:KP.C.muted,depois:4});});
   else{
   page.drawText(safe(b.nome),{x:M,y:y-10,size:9.5,font:bold,color:b.cor});
   page.drawText(safe(b.regra),{x:M,y:y-21,size:7,font,color:cMut});
   y-=30;
   }
   const sinal=v=>(v>=0?'+':'-')+fmt(Math.abs(v),2);
   const kp=[
    ['CAPITAL INICIAL','R$ '+fmt(c.capitalInicial,0)],
    ['CAPITAL FINAL','R$ '+fmt(c.capitalFinal,0)],
    ['RESULTADO',(c.resultado>=0?'+':'-')+'R$ '+fmt(Math.abs(c.resultado),0)+' ('+sinal(c.retornoPct)+'%)'],
    ['QUEDA MAXIMA','-'+fmt(c.maxDrawdownPct,2)+'%'],
    ['ACERTO',c.acertoPct!=null?fmt(c.acertoPct,1)+'%':'-'],
    ['PAYOFF | PF',(c.payoff!=null?fmt(c.payoff,2)+'x':'-')+' | '+(c.profitFactor!=null?fmt(c.profitFactor,2):'-')],
    ['EXPECTATIVA',c.expectativa!=null?(c.expectativa>=0?'+':'-')+'R$ '+fmt(Math.abs(c.expectativa),0)+'/op.':'-'],
    ['PERDAS SEGUIDAS',String(c.maxPerdasSeguidas)]
   ];
   const kw2=(maxW-21)/4,kh2=30;
   if(KP){
    viaKit(()=>{KP.tabela(kp.slice(0,4).map(x=>x[0]),[kp.slice(0,4).map(x=>x[1])]);KP.tabela(kp.slice(4).map(x=>x[0]),[kp.slice(4).map(x=>x[1])]);});
    checkY(112);
   }else{
   for(let i=0;i<kp.length;i++){
    const kx=M+(i%4)*(kw2+7),ky=y-Math.floor(i/4)*(kh2+6)-kh2;
    page.drawRectangle({x:kx,y:ky,width:kw2,height:kh2,color:cBgCard,borderColor:cBorder,borderWidth:0.7});
    page.drawText(safe(kp[i][0]),{x:kx+6,y:ky+kh2-10,size:6,font:bold,color:cMut});
    const isRes=kp[i][0]==='RESULTADO';
    page.drawText(safe(kp[i][1]).slice(0,30),{x:kx+6,y:ky+7,size:8.6,font:bold,color:isRes?(c.resultado>=0?cGreen:cRed):cDark});
   }
   y-=kh2*2+14;
   }
   drawCurvaPdf(c,M,y-92,maxW,92,c.resultado>=0?cChartUp:cChartDn);
   y-=102;
   const avisos=[];
   if(c.amostraPequena)avisos.push('Amostra pequena ('+c.n+' operacoes; menos de 30): frequencia historica nao e probabilidade garantida.');
   if(c.excluidasUsd)avisos.push(c.excluidasUsd+' operacoes em US$ ficaram fora da curva em reais (sem cambio explicito).');
   if(c.melhor&&c.n)avisos.push('Melhor: '+c.melhor.ticker+' '+(c.melhor.pnl>=0?'+':'-')+'R$ '+fmt(Math.abs(c.melhor.pnl),0)+' | Pior: '+c.pior.ticker+' '+(c.pior.pnl>=0?'+':'-')+'R$ '+fmt(Math.abs(c.pior.pnl),0)+'.');
   if(KP){if(avisos.length)viaKit(()=>KP.destaque('Leitura da amostra',avisos.join(' ')));}
   else{
   for(const av of avisos){for(const ln of wrapW(av,font,7.4,maxW)){checkY(12);page.drawText(ln,{x:M,y:y-8,size:7.4,font,color:cSub});y-=10;}}
   y-=4;
   }
   if(b.lista.length){
    const ultimas=c.pontos.slice(1).slice(-14).reverse();
    drawSummaryTable(
     ['DATA','ATIVO',b.cor===MESAS_COR.op?'RETORNO':'RESULT. (× RISCO)','P&L (R$)','CAPITAL APOS'],
     ultimas.map(p=>[
      p.t?fmtDataCurta(p.t)||'-':'-',p.ticker,
      {t:p.ret!=null?((p.ret>=0?'+':'')+fmt(p.ret,2)+(b.cor===MESAS_COR.op?'%':'R')):'-',c:p.ret!=null?(p.ret>=0?cGreen:cRed):cMut,b:true},
      {t:(p.pnl>=0?'+':'-')+fmt(Math.abs(p.pnl),2),c:p.pnl>=0?cGreen:cRed,b:true},
      fmt(p.equity,2)
     ]),
     [70,90,96,110,160]
    );
   }else y-=6;
  }
 }

 // v1699: certificado das ações das carteiras (FIIs e ETFs não têm balanço de empresa)
 try{const CP=root.DiarioCertificadoPDF,f=CP?await CP.fotografar(itensGraf.map(x=>x.tk)):null;CP?.anexar(doc,PL,{sans:font,bold,serif:serifDossie},f,{rodape:false})}catch{}
 // Rodapé editorial em TODAS as páginas com paginação X de Y
 const pages=doc.getPages(),totalPgs=pages.length;
 if(KP)KP.rodapes(0);
 else for(let i=0;i<totalPgs;i++){
  const pg=pages[i];
  pg.drawLine({start:{x:M,y:M+14},end:{x:W-M,y:M+14},thickness:0.6,color:cBorder});
  pg.drawText(safe('Diario de Trader | Research Quantitativo | Ambiente simulado educacional - nao constitui recomendacao individualizada.'),{x:M,y:M+4,size:6.8,font,color:cMut});
  const pgTxt='Pagina '+(i+1)+' de '+totalPgs;
  pg.drawText(pgTxt,{x:W-M-bold.widthOfTextAtSize(pgTxt,7),y:M+4,size:7,font:bold,color:cSub});
 }

 const bytes=await doc.save();
 let bin='';const chunk=0x8000;
 for(let i=0;i<bytes.length;i+=chunk)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+chunk));
 const base64=btoa(bin);
 const filename='diario-trader-'+escopo+'-'+mesRef+'.pdf';
 return {bytes,base64,filename};
}
function exportarRelatorioPdf(periodo){
 return exportarDossieCarteirasPdf('todas');
}

/* ---------- v1150: CRUZAMENTO CARTEIRA REAL, SIMULADOR DE APORTE E HISTÓRICO AUDITÁVEL ---------- */
function carteiraRealMap(){
 const m=new Map();
 try{
  const snap=typeof root.pfCalc==='function'?root.pfCalc():null;
  const pos=Array.isArray(snap?.pos)?snap.pos:[];
  for(const p of pos){
   const tk=String(p?.tk||p?.ativo||'').toUpperCase().trim();
   const q=N(p?.q)??0;
   if(!tk||!(q>0))continue;
   const custo=N(p?.custo)??0,v=N(p?.v)??0;
   const info={tk,q,v,pm:custo>0?R(custo/q,2):null};
   m.set(tk,info);
   const rz=raizCodigo(tk);
   if(!m.has('R:'+rz))m.set('R:'+rz,info);
  }
 }catch{}
 return m;
}
function seloCarteiraReal(tk,realMap,cur='R$'){
 if(!realMap||!realMap.size)return '';
 const u=String(tk||'').toUpperCase();
 const hit=realMap.get(u)||realMap.get('R:'+raizCodigo(u));
 if(hit){
  return '<span class="rtq-own-pill" title="Ativo presente na sua aba Carteira">Na sua carteira'+(hit.pm?' · PM '+cur+' '+fmt(hit.pm):'')+'</span>';
 }
 return '<span class="rtq-new-pill">Nova</span>';
}
function getAportes(){
 return Object.assign({br:10000,us:5000,fiis:10000,etfs:10000},lsGet(K.APORTE,{}));
}
/* ---------- v1187: EXPOSIÇÃO POR FATOR MACRO, STRESS TEST E VOLATILIDADE INVERSA ---------- */
function mapearFatorMacro(p){
 if(!p)return 'juros_domestico';
 if(String(p.market||'').toUpperCase()==='US')return 'dolar_export';
 const profId=String(p.profId||p.setorPerfil?.id||'').toLowerCase();
 const txt=(String(p.setor||'')+' '+String(p.empresa||'')+' '+String(p.ticker||'')).toLowerCase();
 if(profId==='commodities_ciclicas'||/petr|miner|sider|papel|celul|agro|frigor|commodit|vale|prio|suzano|klabin|gerdau/.test(txt))return 'commodities_china';
 if(profId==='industria_bens_capital'||profId==='tech_software'||/weg|embraer|export|tech|software|ti\b/.test(txt))return 'dolar_export';
 if(profId==='utilities_perenes'||profId==='bancos_seguros'||profId==='saude_nao_ciclico'||/energ|eletric|saneam|telecom|banco|segur|saude|saúde|financ|itau|bradesco|engie|taesa|sabesp/.test(txt))return 'defensivo_utilities';
 return 'juros_domestico';
}
/* ---------- v1190: VOLATILIDADE REALIZADA, MATRIZ DE CORRELAÇÃO REAL & IV RANK (OPÇÕES) ---------- */
function calcularVolECorrelacaoReal(seriesPorTicker,janela=60){
 const src=seriesPorTicker&&typeof seriesPorTicker==='object'?seriesPorTicker:{};
 const retMap=new Map();
 const volPorTicker={};
 for(const [tkRaw,closes] of Object.entries(src)){
  const tk=String(tkRaw||'').toUpperCase();
  if(!Array.isArray(closes)||closes.length<5)continue;
  if(Array.isArray(closes[0])){ // v1737: [[data, fechamento]] permite casar por data
   const m=new Map(closes.filter(x=>x&&Number(x[1])>0).map(x=>[String(x[0]).slice(0,10),Number(x[1])]));
   const c=[...m.keys()].sort().slice(-(janela+1)).map(d=>m.get(d)),r=c.slice(1).map((x,i)=>x/c[i]-1);if(r.length<4)continue;
   const me=r.reduce((s,x)=>s+x,0)/r.length;volPorTicker[tk]=R(Math.sqrt(r.reduce((s,x)=>s+(x-me)**2,0)/(r.length-1))*Math.sqrt(252)*100,2);
   r.preco=m;retMap.set(tk,r);continue;
  }
  const slice=closes.slice(-(janela+1)).map(Number).filter(x=>Number.isFinite(x)&&x>0);
  if(slice.length<5)continue;
  const rets=[];
  for(let i=1;i<slice.length;i++)rets.push((slice[i]/slice[i-1])-1);
  if(rets.length<4)continue;
  const m=rets.reduce((s,x)=>s+x,0)/rets.length;
  const v=rets.reduce((s,x)=>s+(x-m)*(x-m),0)/(rets.length-1);
  volPorTicker[tk]=R(Math.sqrt(Math.max(0,v))*Math.sqrt(252)*100,2);
  retMap.set(tk,rets);
 }
 const ativos=[...retMap.keys()].filter(k=>!/^(IBOV|\^BVSP|BOVA11)$/.test(k));
 const casados=(a,b)=>{ // v1737: datas comuns primeiro, retorno entre elas depois
  if(!a.preco||!b.preco)return [a,b];const k=[...a.preco.keys()].filter(d=>b.preco.has(d)).sort().slice(-(janela+1));
  return [a,b].map(x=>k.slice(1).map((d,i)=>x.preco.get(d)/x.preco.get(k[i])-1));
 };
 const pearson=(a,b)=>{
  [a,b]=casados(a,b);const n=Math.min(a.length,b.length);
  if(n<4)return null;
  const sa=a.slice(-n),sb=b.slice(-n);
  const ma=sa.reduce((s,x)=>s+x,0)/n,mb=sb.reduce((s,x)=>s+x,0)/n;
  let num=0,da=0,db=0;
  for(let i=0;i<n;i++){const xa=sa[i]-ma,xb=sb[i]-mb;num+=xa*xb;da+=xa*xa;db+=xb*xb;}
  return da>1e-12&&db>1e-12?R(num/Math.sqrt(da*db),2):null;
 };
 const matriz={};
 const paresAltos=[];
 let somaCorr=0,cntCorr=0;
 for(let i=0;i<ativos.length;i++){
  const a=ativos[i];matriz[a]=matriz[a]||{};matriz[a][a]=1;
  for(let j=i+1;j<ativos.length;j++){
   const b=ativos[j];
   const c=pearson(retMap.get(a),retMap.get(b));
   if(c!==null){
    matriz[a][b]=c;matriz[b]=matriz[b]||{};matriz[b][a]=c;
    somaCorr+=c;cntCorr++;
    if(c>=0.70)paresAltos.push({a,b,corr:c});
   }
  }
 }
 paresAltos.sort((x,y)=>y.corr-x.corr);
 // Beta realizado vs IBOV/BOVA11 se presente no mapa
 const ibovKey=['IBOV','^BVSP','BOVA11'].find(k=>retMap.has(k));
 const betaPorTicker={};
 if(ibovKey){
  const rI=retMap.get(ibovKey);
  for(const tk of ativos){
   const [rA,rJ]=casados(retMap.get(tk),rI);
   const n=Math.min(rA.length,rJ.length);
   if(n<4)continue;
   const sa=rA.slice(-n),si=rJ.slice(-n);
   const ma=sa.reduce((s,x)=>s+x,0)/n,mi=si.reduce((s,x)=>s+x,0)/n;
   let cov=0,vi=0;
   for(let i=0;i<n;i++){cov+=(sa[i]-ma)*(si[i]-mi);vi+=(si[i]-mi)*(si[i]-mi);}
   if(vi>1e-12)betaPorTicker[tk]=R(cov/vi,2);
  }
 }
 return {
  volPorTicker,betaPorTicker,matriz,
  correlMedia:cntCorr?R(somaCorr/cntCorr,2):null,
  paresAltos
 };
}

function ivRankHistorico(ivAtual,serieIv){
 const cur=N(ivAtual);
 const arr=(Array.isArray(serieIv)?serieIv:[]).map(Number).filter(x=>Number.isFinite(x)&&x>0);
 if(cur===null||!(cur>0)||arr.length<5){
  return {ivAtual:cur,ivRank:null,ivPercentile:null,regime:'indisponivel',bloqueiaDebito:false};
 }
 const min=Math.min(...arr),max=Math.max(...arr);
 const rank=max>min?R(((cur-min)/(max-min))*100,1):50;
 const abaixo=arr.filter(x=>x<cur).length;
 const pct=R((abaixo/arr.length)*100,1);
 const regime=rank>=70?'esticada':rank<=30?'baixa':'neutra';
 return {
  ivAtual:R(cur,1),ivMin:R(min,1),ivMax:R(max,1),
  ivRank:Math.max(0,Math.min(100,rank)),
  ivPercentile:pct,regime,
  bloqueiaDebito:rank>=75
 };
}

function calcularPesosInvVol(posicoes,volRealMap=null){
 const list=Array.isArray(posicoes)?posicoes:[];
 const out=new Map();
 if(!list.length)return out;
 const vols=list.map(p=>{
  const vReal=volRealMap&&typeof volRealMap==='object'?N(volRealMap[p.ticker]):null;
  const vDir=vReal??N(p.volAnualPct);
  if(vDir!==null&&vDir>0&&vDir<=250)return Math.max(6,vDir);
  const f=mapearFatorMacro(p);
  const base=f==='defensivo_utilities'?20:f==='dolar_export'?27:f==='commodities_china'?34:42;
  const est=N(p.mm200)!=null?Math.min(10,Math.abs(N(p.mm200))*0.2):0;
  return base+est;
 });
 const invs=vols.map(v=>1/Math.max(10,v));
 const soma=invs.reduce((s,x)=>s+x,0)||1;
 list.forEach((p,i)=>{out.set(p.ticker,R((invs[i]/soma)*100,2));});
 return out;
}
function analisarExposicaoFatores(posicoes,pesosMap=null){
 const list=Array.isArray(posicoes)?posicoes:[];
 const rotulos={
  commodities_china:'Commodities / China',
  dolar_export:'Dólar / Exportadoras',
  defensivo_utilities:'Defensivo / Bancos & Utilities',
  juros_domestico:'Juros / Doméstico'
 };
 const acc={commodities_china:0,dolar_export:0,defensivo_utilities:0,juros_domestico:0};
 if(!list.length){
  return {fatores:acc,rotulos,alertas:[],stress:{di_mais_100bps:0,dolar_mais_10pct:0,ibov_menos_10pct:0}};
 }
 let somaPeso=0;
 for(const p of list){
  const w=pesosMap?.get?.(p.ticker)??(N(p.pesoPct)>0?N(p.pesoPct):(100/list.length));
  const f=mapearFatorMacro(p);
  acc[f]+=w;somaPeso+=w;
 }
 for(const k of Object.keys(acc))acc[k]=somaPeso>0?R((acc[k]/somaPeso)*100,1):0;
 const alertas=[];
 for(const [k,v] of Object.entries(acc)){
  if(v>=45)alertas.push('Concentração elevada em '+rotulos[k]+' ('+fmt(v,1)+'%) — risco correlacionado.');
 }
 const sDI={commodities_china:-0.5,dolar_export:0.3,defensivo_utilities:-1.2,juros_domestico:-4.5};
 const sUSD={commodities_china:5.5,dolar_export:7.5,defensivo_utilities:-0.3,juros_domestico:-2.5};
 const sIBOV={commodities_china:-10.5,dolar_export:-8.5,defensivo_utilities:-6.5,juros_domestico:-12.5};
 const calcStress=mapa=>R(Object.keys(acc).reduce((s,k)=>s+(acc[k]/100)*mapa[k],0),2);
 return {
  fatores:acc,rotulos,alertas,
  stress:{
   di_mais_100bps:calcStress(sDI),
   dolar_mais_10pct:calcStress(sUSD),
   ibov_menos_10pct:calcStress(sIBOV)
  }
 };
}
function atribuicaoPerformance(posicoes){
 const list=Array.isArray(posicoes)?posicoes:[];
 if(!list.length)return {retornoTotalPct:0,porSetor:[]};
 const n=list.length;
 const mapa=new Map();
 let total=0;
 for(const p of list){
  const set=String(p.setor||'Outros');
  const ret=N(p.retornoTotalPct??p.retornoPct)||0;
  const contrib=ret/n;
  total+=contrib;
  const cur=mapa.get(set)||{setor:set,qtd:0,pesoPct:0,contribuicaoPp:0};
  cur.qtd++;cur.pesoPct+=100/n;cur.contribuicaoPp+=contrib;
  mapa.set(set,cur);
 }
 const porSetor=[...mapa.values()].map(x=>({
  setor:x.setor,qtd:x.qtd,pesoPct:R(x.pesoPct,1),contribuicaoPp:R(x.contribuicaoPp,2)
 })).sort((a,b)=>b.contribuicaoPp-a.contribuicaoPp);
 return {retornoTotalPct:R(total,2),porSetor};
}
function renderBlocoFatoresStress(posicoes){
 if(!Array.isArray(posicoes)||!posicoes.length)return '';
 const ex=analisarExposicaoFatores(posicoes);
 const at=atribuicaoPerformance(posicoes);
 const itens=Object.entries(ex.fatores).map(([k,v])=>'<div class="rtq-kpi"><span>'+E(ex.rotulos[k])+'</span><b>'+fmt(v,1)+'%</b></div>').join('');
 const st=ex.stress;
 const stHtml='<div class="rtq-meta" style="margin-top:6px"><b>Stress Test estimado:</b> DI +100 bps: <b>'+(st.di_mais_100bps>=0?'+':'')+fmt(st.di_mais_100bps,2)+'%</b> · Dólar +10%: <b>'+(st.dolar_mais_10pct>=0?'+':'')+fmt(st.dolar_mais_10pct,2)+'%</b> · IBOV -10%: <b>'+fmt(st.ibov_menos_10pct,2)+'%</b></div>';
 const atHtml=at.porSetor.length?'<div class="rtq-meta" style="margin-top:4px"><b>Atribuição por setor:</b> '+at.porSetor.slice(0,5).map(x=>E(x.setor)+' '+(x.contribuicaoPp>=0?'+':'')+fmt(x.contribuicaoPp,2)+'pp').join(' · ')+'</div>':'';
 const alHtml=ex.alertas.length?'<div class="rtq-meta" style="margin-top:4px;color:var(--warn,var(--gf-amb-tx,#d97706))">'+ex.alertas.map(a=>E(a)).join(' · ')+'</div>':'';
 return '<div class="rtq-bench-box" style="margin-top:10px"><div class="rtq-bench-hd"><b>Exposição por Fator Macro, Atribuição &amp; Stress Test</b><span>Carteira Mensal</span></div><div class="rtq-kpis" style="margin-top:6px">'+itens+'</div>'+stHtml+atHtml+alHtml+'</div>';
}

/* v1231 (v1295: no nível do módulo — o PDF e o botão Encerrar também usam): cotação ao vivo com prioridade Ponte Profit (CQ.pf / CQ.saved) -> Mercado/TradingView (CQ.d) -> fallback snapshot */
// v1314: mesma regra das Cotações (v945/v946). Profit só vale se o negócio for recente (≤ 3 min) ou se for
// comprovadamente mais novo que a cotação de mercado. Antes, um preço velho gravado do Profit vencia sempre
// (BRAV3 mostrava R$ 13,46 com o fechamento real em R$ 11,76).
// v1454: preço único — a mesma leitura ao vivo de todas as telas (barra, Mercado, Carteira).
// Antes procurava CQ.d[ticker], mas CQ.d é organizado por lista (br, us…): nunca achava o mercado
// e caía no preço gravado no último rebalanceamento, sem etiqueta de fonte.
const cotVivo=(tk,fb,agora=Date.now(),mk)=>{
 const k=String(tk||'').toUpperCase();
 // v1652: preço único = DiarioDados.preco (mesma regra de todas as telas); a cadeia antiga fica só como reserva.
 try{const D=DD1652();if(D?.preco&&k&&!/USDT$|-USD$/.test(k)){const q=D.preco(k,mk,agora);if(q&&Number(q.px)>0)return {px:Number(q.px),src:q.fonte==='Profit'?'Profit':(q.src||'TV')};}}catch{}
 try{
  const DP=typeof window!=='undefined'?window.DiarioPreco:globalThis.DiarioPreco;
  if(DP&&k&&!/USDT$|-USD$/.test(k)){const q=DP.get(k,mk,agora);if(q&&Number(q.px)>0)return {px:Number(q.px),src:q.src||'TV'};}
 }catch{}
 try{
  if(typeof CQ!=='undefined'&&CQ){
   const hora=o=>Date.parse(o?.em||o?.horarioPreco||o?.dado_em||'');
   const p=CQ.pf?.[k],hp=hora(p);
   if(p&&Number(p.px)>0&&Number.isFinite(hp)&&hp<=agora+60000&&agora-hp<180000)return {px:Number(p.px),src:'Profit'};
   const lista=()=>{for(const a of ['br','us','adr']){const r=(CQ.d?.[a]?.itens||[]).find(x=>x&&(x.c===k||String(x.s||'').split(':').pop()===k));if(r)return r;}return null;};
   const m=(CQ.d?.[k]&&!Array.isArray(CQ.d[k].itens)?CQ.d[k]:null)||lista(),mp=Number(m?.px??m?.ult),hm=hora(m);
   const u=[CQ.saved?.[k],p].filter(o=>o&&Number(o.px)>0&&Number.isFinite(hora(o))&&hora(o)<=agora+60000&&agora-hora(o)<6*864e5).sort((a,b)=>hora(b)-hora(a))[0];
   if(u&&(!(mp>0)||(Number.isFinite(hm)&&hora(u)>hm+60000)))return {px:Number(u.px),src:'Profit'};
   if(mp>0)return {px:mp,src:'TV'};
  }
 }catch{}
 return {px:N(fb),src:''};
};
/* ---------- v1295: CAPITAL OPERACIONAL (Swing e Opções), LIQUIDEZ MÍNIMA E CURVA DE EVOLUÇÃO ---------- */
// Tudo calculado no aparelho (zero Supabase). Capital e risco em R$; operações em US$ (EUA/Cripto) ficam
// fora do dimensionamento em R$ e da curva para não misturar moedas sem câmbio explícito.
const CAPITAL_PADRAO=Object.freeze({
 swing:Object.freeze({capital:20000,riscoPct:1,maxPosPct:20}),
 opcoes:Object.freeze({capital:10000,riscoPct:5}),
 liqMinSwing:20e6
});
const LIQ_SWING_PRESETS=[5e6,10e6,20e6,50e6,100e6];
const temNum=v=>v!=null&&v!==''&&N(v)!==null;
const limitar=(v,min,max,pad)=>{const n=temNum(v)?N(v):null;return n===null?pad:Math.min(max,Math.max(min,n));};
function getCapitalOp(){
 const c=lsGet(K.CAPOP,null)||{};
 const sw={...(c.swing||{})},op={...(c.opcoes||{})};
 // v1297: com o patrimônio da mesa definido (divisão fechando 100%), Swing e Opções usam a parte deles como capital
 let dePatrimonio=false;
 try{const d=divisaoPatrimonio();if(d.ok){sw.capital=d.valores.tec;op.capital=d.valores.opcoes;dePatrimonio=true;}}catch{}
 return {dePatrimonio,
  swing:{
   capital:limitar(sw.capital,0,1e9,CAPITAL_PADRAO.swing.capital),
   riscoPct:limitar(sw.riscoPct,0.1,5,CAPITAL_PADRAO.swing.riscoPct),
   maxPosPct:limitar(sw.maxPosPct,5,100,CAPITAL_PADRAO.swing.maxPosPct)
  },
  opcoes:{
   capital:limitar(op.capital,0,1e9,CAPITAL_PADRAO.opcoes.capital),
   riscoPct:limitar(op.riscoPct,0.5,20,CAPITAL_PADRAO.opcoes.riscoPct)
  },
  liqMinSwing:limitar(c.liqMinSwing,0,5e9,CAPITAL_PADRAO.liqMinSwing)
 };
}
function setCapitalOp(caminho,valor){
 const c=lsGet(K.CAPOP,null)||{};
 const [a,b]=String(caminho||'').split('.');
 if(!a)return getCapitalOp();
 if(b){c[a]={...(c[a]||{}),[b]:N(valor)};}else c[a]=N(valor);
 lsSet(K.CAPOP,c);
 return getCapitalOp();
}
const fmtMi=v=>{const n=N(v)||0;return n>=1e9?fmt(n/1e9,1)+' bi':n>=1e6?fmt(n/1e6,0)+' mi':fmt(n/1e3,0)+' mil';};

/** Swing: dimensiona pelas regras de risco fixo (risco% do capital ÷ distância até o stop), com teto por posição e caixa. */
function dimensionarSwing(abertas,cfg=getCapitalOp().swing,capitalAtual=null){
 const cap=capitalAtual!=null&&temNum(capitalAtual)?N(capitalAtual):N(cfg.capital)||0;
 const out=new Map();
 let caixa=cap,riscoTotal=0,alocadoTotal=0;
 const lista=(Array.isArray(abertas)?abertas:[]).filter(t=>t&&t.status==='ativa')
  .slice().sort((a,b)=>Date.parse(a.criadaEm||0)-Date.parse(b.criadaEm||0));
 for(const t of lista){
  const o=t.originais||{},mkt=String(t.market||'BR').toUpperCase();
  if(mkt!=='BR'){out.set(t.id,{qtd:0,motivo:'Operação em US$: dimensione em dólar (capital da mesa está em R$).'});continue;}
  const ent=N(o.entrada),stop=N(o.stop);
  const dist=ent>0&&stop>0?Math.abs(ent-stop):0;
  if(!(dist>0)){out.set(t.id,{qtd:0,motivo:'Sem stop definido para medir o risco.'});continue;}
  const riscoAlvo=cap*cfg.riscoPct/100;
  const qRisco=Math.floor(riscoAlvo/dist);
  const qTeto=Math.floor((cap*cfg.maxPosPct/100)/ent);
  const qCaixa=Math.floor(Math.max(0,caixa)/ent);
  const qtd=Math.max(0,Math.min(qRisco,qTeto,qCaixa));
  const alocado=R(qtd*ent,2),risco=R(qtd*dist,2);
  caixa-=alocado;riscoTotal+=risco;alocadoTotal+=alocado;
  const limitante=qtd===qCaixa&&qCaixa<Math.min(qRisco,qTeto)?'caixa':qtd===qTeto&&qTeto<qRisco?'teto por posição':'risco';
  out.set(t.id,{qtd,alocado,risco,riscoPct:cap>0?R(risco/cap*100,2):0,limitante,motivo:qtd?'':'Capital livre insuficiente para 1 ação.'});
 }
 return {porId:out,capital:R(cap,2),alocado:R(alocadoTotal,2),caixa:R(Math.max(0,caixa),2),riscoAberto:R(riscoTotal,2),riscoAbertoPct:cap>0?R(riscoTotal/cap*100,2):0};
}
/** Opções: cada estrutura recebe risco% do capital; a perda máxima (débito nas travas e no strangle, largura − crédito
 * nas travas com crédito e no condor) é o que cada lote arrisca. Lote padrão B3 = 100 opções. */
function dimensionarOpcoes(abertas,cfg=getCapitalOp().opcoes,capitalAtual=null){
 const cap=capitalAtual!=null&&temNum(capitalAtual)?N(capitalAtual):N(cfg.capital)||0;
 const out=new Map();
 let caixa=cap,alocadoTotal=0;
 const lista=(Array.isArray(abertas)?abertas:[]).filter(o=>o&&o.status==='ativa')
  .slice().sort((a,b)=>Date.parse(a.criadaEm||0)-Date.parse(b.criadaEm||0));
 for(const o of lista){
  const deb=Array.isArray(o.pernas)&&o.pernas.length?N(o.perdaMax??o.riscoMax):N(o.debito);
  if(!(deb>0)){out.set(o.id,{lotes:0,motivo:'Sem perda máxima calculada.'});continue;}
  const porLote=deb*100;
  const verba=Math.min(cap*cfg.riscoPct/100,Math.max(0,caixa));
  const lotes=Math.floor(verba/porLote);
  const alocado=R(lotes*porLote,2);
  caixa-=alocado;alocadoTotal+=alocado;
  out.set(o.id,{lotes,qtd:lotes*100,alocado,porLote:R(porLote,2),ganhoMax:R(lotes*100*(N(o.ganhoMax)||0),2),motivo:lotes?'':'1 lote '+(Array.isArray(o.pernas)&&o.pernas.length?'arrisca':'custa')+' R$ '+fmt(porLote,2)+'; acima da verba por estrutura.'});
 }
 return {porId:out,capital:R(cap,2),alocado:R(alocadoTotal,2),caixa:R(Math.max(0,caixa),2),riscoAberto:R(alocadoTotal,2),riscoAbertoPct:cap>0?R(alocadoTotal/cap*100,2):0};
}
/** Lista única de Swing encerradas (forward + teses fechadas sem forward), em ordem de saída. */
function swingEncerradas(tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[])){
 const out=[],ids=new Set();
 for(const f of (Array.isArray(fwds)?fwds:[])){
  if(!f||f.status!=='encerrada'||!temNum(f.resultadoR))continue;
  ids.add(f.teseId);
  out.push({ticker:f.ticker,market:String(f.market||'BR').toUpperCase(),entrada:N(f.entrada),saida:N(f.saida),resultadoR:N(f.resultadoR),motivo:f.motivo||'',abertaEm:f.abertaEm||null,encerradaEm:f.encerradaEm||null});
 }
 for(const t of (Array.isArray(tecs)?tecs:[])){
  if(!t||t.status==='ativa'||ids.has(t.id)||!temNum(t.resultadoR))continue;
  out.push({ticker:t.ticker,market:String(t.market||'BR').toUpperCase(),entrada:N(t.originais?.entrada),saida:N(t.cotacaoAtual),resultadoR:N(t.resultadoR),motivo:t.motivoEncerramento||t.status,abertaEm:t.criadaEm||null,encerradaEm:t.encerradaEm||null});
 }
 return out.sort((a,b)=>(Date.parse(a.encerradaEm||0)||0)-(Date.parse(b.encerradaEm||0)||0));
}
function opcoesEncerradas(ops=lsGet(K.OPCOES,[])){
 return (Array.isArray(ops)?ops:[]).filter(o=>o&&o.status==='encerrada'&&temNum(o.retornoPct))
  .map(o=>({ticker:o.ticker,estrutura:o.estrutura||'',debito:N(o.debito),retornoPct:N(o.retornoPct),motivo:o.motivoEncerramento&&o.motivoEncerramento!=='vencimento'?'Saída por tempo após o balanço':'Vencimento '+(o.vencimento||''),abertaEm:o.criadaEm||null,encerradaEm:o.encerradaEm||o.vencimento||null}))
  .sort((a,b)=>(Date.parse(a.encerradaEm||0)||0)-(Date.parse(b.encerradaEm||0)||0));
}
/**
 * Curva de capital (backtest das operações encerradas, juros compostos sobre o capital da mesa).
 * swing: resultado em R × (risco% do capital no momento). opcoes: retorno% sobre a verba (risco%) da trava.
 */
function curvaCapital(trades,capitalInicial,riscoPct,tipo='swing'){
 const cap0=Math.max(0,N(capitalInicial)||0),rp=(N(riscoPct)||0)/100;
 const lista=(Array.isArray(trades)?trades:[]).filter(t=>t&&(tipo==='opcoes'?temNum(t.retornoPct):(temNum(t.resultadoR)&&String(t.market||'BR').toUpperCase()==='BR')));
 let eq=cap0,pico=cap0,maxDd=0,ganhos=0,perdas=0,nW=0,nL=0,seqL=0,maxSeqL=0;
 let melhor=null,pior=null;
 const pontos=[{t:null,equity:R(cap0,2),pnl:0,ticker:''}];
 for(const t of lista){
  const verba=eq*rp;
  const pnl=tipo==='opcoes'?verba*(N(t.retornoPct)/100):verba*N(t.resultadoR);
  eq=Math.max(0,eq+pnl);
  if(pnl>0){ganhos+=pnl;nW++;seqL=0;}else if(pnl<0){perdas+=-pnl;nL++;seqL++;maxSeqL=Math.max(maxSeqL,seqL);}
  pico=Math.max(pico,eq);
  if(pico>0)maxDd=Math.max(maxDd,(pico-eq)/pico*100);
  const p={t:t.encerradaEm||null,equity:R(eq,2),pnl:R(pnl,2),ticker:t.ticker,ret:tipo==='opcoes'?N(t.retornoPct):N(t.resultadoR)};
  if(!melhor||p.pnl>melhor.pnl)melhor=p;
  if(!pior||p.pnl<pior.pnl)pior=p;
  pontos.push(p);
 }
 const n=lista.length;
 const mediaW=nW?ganhos/nW:null,mediaL=nL?perdas/nL:null;
 return {
  tipo,n,capitalInicial:R(cap0,2),capitalFinal:R(eq,2),resultado:R(eq-cap0,2),
  retornoPct:cap0>0?R((eq/cap0-1)*100,2):0,maxDrawdownPct:R(maxDd,2),
  acertoPct:n?R(nW/n*100,1):null,payoff:mediaW!=null&&mediaL?R(mediaW/mediaL,2):null,
  profitFactor:perdas>0?R(ganhos/perdas,2):null,
  expectativa:n?R((ganhos-perdas)/n,2):null,maxPerdasSeguidas:maxSeqL,
  melhor,pior,pontos,amostraPequena:n<30,
  excluidasUsd:tipo==='swing'?(Array.isArray(trades)?trades.filter(t=>t&&String(t.market||'BR').toUpperCase()!=='BR'&&temNum(t.resultadoR)).length:0):0
 };
}
/** Mini-curva SVG acessível (sem animação, sem desfoque). */
function svgCurvaCapital(curva,largura=320,altura=64){
 const pts=(curva?.pontos||[]).map(p=>p.equity);
 if(pts.length<2)return '';
 const lo=Math.min(...pts),hi=Math.max(...pts),sp=hi-lo||1;
 const xy=pts.map((v,i)=>[R(i/(pts.length-1)*(largura-4)+2,1),R(altura-4-((v-lo)/sp)*(altura-8),1)]);
 const cor=curva.resultado>=0?'#10B981':'#EF4444';
 const base=R(altura-4-((curva.capitalInicial-lo)/sp)*(altura-8),1);
 return '<svg class="rtq-curva" viewBox="0 0 '+largura+' '+altura+'" preserveAspectRatio="none" role="img" aria-label="Curva de capital: de R$ '+E(fmt(curva.capitalInicial,0))+' para R$ '+E(fmt(curva.capitalFinal,0))+' em '+curva.n+' operações encerradas">'+
  '<line x1="2" x2="'+(largura-2)+'" y1="'+base+'" y2="'+base+'" stroke="rgba(148,163,184,.35)" stroke-dasharray="3 3"/>'+
  '<polyline fill="none" stroke="'+cor+'" stroke-width="1.8" points="'+xy.map(p=>p.join(',')).join(' ')+'"/></svg>';
}
function renderPainelCapital(tipo,cfgAll,dim,curva,extraHtml=''){
 const cfg=cfgAll[tipo],isSw=tipo==='swing';
 const sinal=v=>(v>=0?'+':'−')+fmt(Math.abs(v),2);
 const kpis=[
  ['Capital inicial','R$ '+fmt(curva.capitalInicial,0)],
  ['Capital atual','R$ '+fmt(curva.capitalFinal,0)],
  ['Resultado',(curva.resultado>=0?'+':'−')+'R$ '+fmt(Math.abs(curva.resultado),0)+' ('+sinal(curva.retornoPct)+'%)'],
  ['Queda máx.','−'+fmt(curva.maxDrawdownPct,2)+'%'],
  ['Acerto',curva.acertoPct!=null?fmt(curva.acertoPct,1)+'%':'Sem encerradas'],
  ['Payoff',curva.payoff!=null?fmt(curva.payoff,2)+'×':'Sem perdas ainda'],
  ['Em uso / livre','R$ '+fmt(dim.alocado,0)+' / '+fmt(dim.caixa,0)],
  [isSw?'Risco aberto':'Débito em risco','R$ '+fmt(dim.riscoAberto,0)+' ('+fmt(dim.riscoAbertoPct,1)+'%)']
 ];
 const pctRisco=Math.min(100,isSw?dim.riscoAbertoPct/(cfg.riscoPct*6)*100:dim.riscoAbertoPct);
 const corRisco=pctRisco<=50?'#10B981':pctRisco<=80?'#F59E0B':'#EF4444';
 return '<section class="rtq-capital" aria-label="Capital da mesa '+(isSw?'Swing Trade':'Opções')+'">'+
  // v1480: o capital de cada mesa é definido só na Visão Geral (Patrimônio da mesa); aqui fica só a leitura.
  '<p class="rtq-meta">'+(cfgAll.dePatrimonio
   ?'Capital: <b class="tech-num">R$ '+fmt(cfg.capital,0)+'</b>, a parte desta mesa no patrimônio (muda na Visão Geral).'
   :'Capital de referência: <b class="tech-num">R$ '+fmt(cfg.capital,0)+'</b>. Para usar a sua divisão, preencha o patrimônio na Visão Geral.')+
   ' '+(isSw?'Risco por operação '+fmt(cfg.riscoPct,2)+'% · teto por posição '+fmt(cfg.maxPosPct,0)+'%.':'Verba por trava '+fmt(cfg.riscoPct,1)+'% do capital.')+'</p>'+
  (isSw?'<div class="rtq-aporte-bar"><div class="rtq-aporte-ctrl"><span class="rtq-meta" id="rtq-liq-lbl">Só opera ação com volume financeiro médio diário de pelo menos:</span><div class="rtq-aporte-chips" role="group" aria-labelledby="rtq-liq-lbl">'+
   LIQ_SWING_PRESETS.map(v=>'<button type="button" class="'+(cfgAll.liqMinSwing===v?'on':'')+'" aria-pressed="'+(cfgAll.liqMinSwing===v)+'" data-rtq-liqmin="'+v+'">R$ '+fmtMi(v)+'</button>').join('')+
   '</div></div></div>':'')+
  '<div class="rtq-kpis">'+kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  '<div class="rtq-risco-barra" role="progressbar" aria-label="'+(isSw?'Risco aberto em relação ao teto de 6 operações cheias':'Capital em risco nas travas')+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+R(pctRisco,0)+'"><i style="width:'+R(pctRisco,1)+'%;background:'+corRisco+'"></i></div>'+
  (curva.n?svgCurvaCapital(curva):'')+
  '<p class="rtq-meta">'+(curva.n
   ?'Backtest das '+curva.n+' operações encerradas'+(isSw?' na B3':'')+', reinvestindo o resultado: cada '+(isSw?'operação arrisca '+fmt(cfg.riscoPct,2)+'% do capital do momento (resultado em R × risco)':'trava usa '+fmt(cfg.riscoPct,1)+'% do capital do momento (o débito é a perda máxima)')+'. Maior sequência de perdas: '+curva.maxPerdasSeguidas+'.'+(curva.amostraPequena?' Amostra pequena (menos de 30 operações): o resultado ainda não mede a estratégia com segurança.':'')+(curva.excluidasUsd?' '+curva.excluidasUsd+' operações em US$ ficaram fora da curva em reais.':'')
   :'Ainda não há operações encerradas. A curva de capital começa a ser desenhada na primeira saída (stop, alvo, prazo ou vencimento).')+'</p>'+
  extraHtml+'</section>';
}

/* ---------- v1297: PATRIMÔNIO DA MESA (DIVIDIDO ENTRE AS CARTEIRAS) + RENDA FIXA (RESERVA DE EMERGÊNCIA) ---------- */
const CARTEIRAS_PATR=Object.freeze([['rf','Renda Fixa (reserva)'],['mensal','Ações BR'],['us','Ações EUA'],['fiis','FIIs'],['etfs','ETFs All Weather'],['tec','Swing Trade'],['opcoes','Opções']]);
const PATR_PADRAO=Object.freeze({total:0,aporteMensal:0,anos:10,alocacao:Object.freeze({rf:20,mensal:25,us:15,fiis:15,etfs:10,tec:10,opcoes:5}),rf:Object.freeze({gastoMensal:0,mesesMeta:6,produto:'selic',pctCdi:100,janelaMeses:36})});
const RF_PRODUTOS=Object.freeze({
 selic:Object.freeze({nome:'Tesouro Selic',ir:true,pctCdi:100,custodiaB3:0.2,isencaoCustodia:10000,liquidez:'D+1'}),
 cdb:Object.freeze({nome:'CDB com liquidez diária',ir:true,pctCdi:100,custodiaB3:0,isencaoCustodia:0,liquidez:'D+0'}),
 /* v1690: Lei 15.588/2026 — emitidas a partir de 1º/1/2027 pagam 5%; até 31/12/2026 seguem isentas */
 lci:Object.freeze({nome:'LCI/LCA (IR de 5% nas novas)',ir:false,irNovas:0.05,pctCdi:90,custodiaB3:0,isencaoCustodia:0,liquidez:'carência'})
});
function getPatrimonio(){
 const p=lsGet(K.PATR,null)||{};
 const a=p.alocacao||{},rf=p.rf||{};
 const alocacao={};
 for(const [k] of CARTEIRAS_PATR)alocacao[k]=limitar(a[k],0,100,PATR_PADRAO.alocacao[k]);
 const produto=RF_PRODUTOS[rf.produto]?rf.produto:PATR_PADRAO.rf.produto;
 return {
  total:limitar(p.total,0,1e10,0),aporteMensal:limitar(p.aporteMensal,0,1e8,0),anos:limitar(p.anos,1,40,PATR_PADRAO.anos),
  alocacao,somaAlocacao:R(Object.values(alocacao).reduce((s,v)=>s+v,0),2),
  inicio:typeof p.inicio==='string'?p.inicio:null,
  rf:{gastoMensal:limitar(rf.gastoMensal,0,1e7,0),mesesMeta:limitar(rf.mesesMeta,1,36,PATR_PADRAO.rf.mesesMeta),produto,
   pctCdi:limitar(rf.pctCdi,50,150,RF_PRODUTOS[produto].pctCdi),janelaMeses:[12,36,60,120].includes(N(rf.janelaMeses))?N(rf.janelaMeses):PATR_PADRAO.rf.janelaMeses}
 };
}
function setPatrimonio(caminho,valor){
 const p=lsGet(K.PATR,null)||{};
 const [a,b]=String(caminho||'').split('.');
 if(!a)return getPatrimonio();
 const v=a==='rf'&&b==='produto'?String(valor):N(valor);
 if(b){p[a]={...(p[a]||{}),[b]:v};if(a==='rf'&&b==='produto'&&RF_PRODUTOS[v])p.rf.pctCdi=RF_PRODUTOS[v].pctCdi;}
 else p[a]=v;
 if(a==='total'&&N(valor)>0&&!p.inicio)p.inicio=new Date().toISOString().slice(0,10);
 lsSet(K.PATR,p);
 return getPatrimonio();
}
/** Valor que cada carteira recebe do patrimônio (só quando a divisão soma 100%). */
function divisaoPatrimonio(pt=getPatrimonio()){
 const ok=pt.total>0&&Math.abs(pt.somaAlocacao-100)<0.01;
 const out={};
 for(const [k] of CARTEIRAS_PATR)out[k]=ok?R(pt.total*pt.alocacao[k]/100,2):null;
 return {ok,valores:out};
}
/** IR regressivo da renda fixa (dias corridos). */
function aliquotaIrRf(dias){return dias<=180?22.5:dias<=360?20:dias<=720?17.5:15;}
/** Acumula o CDI diário (base 252) entre duas datas a partir da série em degrau do Banco Central ([epoch_s, % a.a.]).
 * Conta só dias úteis: calendário da B3 quando coberto (2026–2027), senão segunda a sexta. */
function acumularCdi(pontos,iniIso,fimIso,pctCdi=100){
 const serie=(Array.isArray(pontos)?pontos:[]).filter(p=>Array.isArray(p)&&Number.isFinite(+p[0])&&Number.isFinite(+p[1])).map(p=>[+p[0]*1000,+p[1]]).sort((a,b)=>a[0]-b[0]);
 if(!serie.length)return null;
 const ini=Date.parse(iniIso+'T12:00:00Z'),fim=Date.parse(fimIso+'T12:00:00Z');
 if(!(fim>ini)||serie[0][0]>ini+40*86400000)return null;
 const ds=root.DiarioSessoes;
 let fator=1,j=0,dias=0;const curva=[];
 for(let t=ini+86400000;t<=fim;t+=86400000){
  const d=new Date(t),iso=d.toISOString().slice(0,10),w=d.getUTCDay();
  let util=w!==0&&w!==6;
  try{const v=ds?.tradingDay?.('B3',iso);if(v===true||v===false)util=v;}catch{}
  while(j+1<serie.length&&serie[j+1][0]<=t)j++;
  if(!util)continue;
  const taxa=serie[j][1]*(pctCdi/100);
  fator*=Math.pow(1+taxa/100,1/252);dias++;
  if(dias%5===0)curva.push({t:iso,f:fator});
 }
 return {fator,diasUteis:dias,curva,taxaAtual:serie[serie.length-1][1]};
}
/** IPCA acumulado entre duas datas (série mensal [epoch_s, % no mês]); meses parciais entram inteiros. */
function acumularIpca(pontos,iniIso,fimIso){
 const ini=iniIso.slice(0,7),fim=fimIso.slice(0,7);
 const meses=(Array.isArray(pontos)?pontos:[]).map(p=>[new Date(+p[0]*1000).toISOString().slice(0,7),+p[1]]).filter(p=>p[0]>ini&&p[0]<=fim&&Number.isFinite(p[1]));
 if(!meses.length)return null;
 return {pct:R((meses.reduce((f,p)=>f*(1+p[1]/100),1)-1)*100,2),meses:meses.length,ultimoMes:meses[meses.length-1][0]};
}
/** Backtest da reserva: quanto o valor aplicado há N meses teria hoje, líquido de IR e custódia, e o ganho real (IPCA). */
function backtestRendaFixa({valor,janelaMeses,produto,pctCdi,cdi,ipca,hojeIso}){
 const prod=RF_PRODUTOS[produto]||RF_PRODUTOS.selic;
 const v0=N(valor)||0;
 const hoje=hojeIso||new Date().toISOString().slice(0,10);
 const d=new Date(hoje+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-(N(janelaMeses)||36));
 const ini=d.toISOString().slice(0,10);
 const ac=acumularCdi(cdi,ini,hoje,N(pctCdi)||prod.pctCdi);
 if(!ac||!(v0>0))return null;
 const diasCorridos=Math.round((Date.parse(hoje)-Date.parse(ini))/86400000);
 const bruto=v0*ac.fator,ganho=bruto-v0;
 const custodia=prod.custodiaB3>0?Math.max(0,(v0+bruto)/2-prod.isencaoCustodia)*prod.custodiaB3/100*(diasCorridos/365):0;
 const aliq=prod.ir?aliquotaIrRf(diasCorridos):ini>='2027-01-01'?(prod.irNovas||0)*100:0;
 const ir=Math.max(0,ganho-custodia)*aliq/100;
 const liquido=bruto-custodia-ir;
 const inf=acumularIpca(ipca,ini,hoje);
 const retLiq=(liquido/v0-1)*100;
 const real=inf?R(((1+retLiq/100)/(1+inf.pct/100)-1)*100,2):null;
 return {
  inicio:ini,fim:hoje,diasUteis:ac.diasUteis,diasCorridos,produto:prod.nome,pctCdi:N(pctCdi)||prod.pctCdi,
  valorInicial:R(v0,2),bruto:R(bruto,2),custodia:R(custodia,2),aliquotaIr:aliq,ir:R(ir,2),liquido:R(liquido,2),
  retornoBrutoPct:R((ac.fator-1)*100,2),retornoLiquidoPct:R(retLiq,2),ipcaPct:inf?.pct??null,mesesIpca:inf?.meses??0,retornoRealPct:real,
  taxaAtualCdi:ac.taxaAtual,pontos:[{t:ini,equity:R(v0,2)},...ac.curva.map(c=>({t:c.t,equity:R(v0*c.f,2)}))]
 };
}
/** Taxa líquida anual estimada da reserva hoje (CDI atual × % do CDI, IR de longo prazo 15% ou isento). */
function taxaLiquidaRf(cdiAnual,produto,pctCdi){
 const prod=RF_PRODUTOS[produto]||RF_PRODUTOS.selic;
 const bruta=(N(cdiAnual)||0)*(N(pctCdi)||prod.pctCdi)/100;
 return {bruta:R(bruta,2),liquida:R(bruta*(1-(prod.ir?0.15:prod.irNovas||0)),2)};
}
/** Retorno registrado de cada carteira (simulado, posições atuais ou operações encerradas). */
function retornosCarteiras(){
 const media=c=>{const p=c?.posicoes||[];return p.length?R(p.reduce((s,x)=>s+(N(x.retornoTotalPct)??N(x.retornoPct)??0),0)/p.length,2):null;};
 const cap=getCapitalOp();
 const cSw=curvaCapital(swingEncerradas(),100,cap.swing.riscoPct,'swing');
 const cOp=curvaCapital(opcoesEncerradas(),100,cap.opcoes.riscoPct,'opcoes');
 const etfs=lsGet(K.ETFS,null);
 return {
  mensal:{ret:media(lsGet(K.MENSAL,null)),base:'posições atuais desde a entrada'},
  us:{ret:media(lsGet(K.US,null)),base:'posições atuais desde a entrada (em US$)'},
  fiis:{ret:media(lsGet(K.FIIS,null)),base:'posições atuais com dividendos'},
  etfs:{ret:N(etfs?.retornoPct),base:'alocação atual'},
  tec:{ret:cSw.n?cSw.retornoPct:null,base:cSw.n+' operações encerradas'},
  opcoes:{ret:cOp.n?cOp.retornoPct:null,base:cOp.n+' travas encerradas'}
 };
}
/** Projeção do patrimônio com aporte mensal. Renda fixa = CDI líquido atual; renda variável = premissa explícita (CDI + prêmio). */
function projetarPatrimonio({total,aporteMensal,anos,alocacao,cdiAnual,taxaRfLiquida,ipcaAnual}){
 const t0=N(total)||0,ap=N(aporteMensal)||0,n=Math.round((N(anos)||10)*12);
 const pesoRf=(N(alocacao?.rf)||0)/100;
 const cdi=N(cdiAnual)||0,rfL=N(taxaRfLiquida)??cdi*0.85;
 const cen=[['conservador',-3],['base',3],['otimista',6]].map(([nome,premio])=>{
  const rvL=Math.max(-20,(cdi+premio)*0.85); // IR de 15% sobre o ganho como aproximação
  const anual=pesoRf*rfL+(1-pesoRf)*rvL;
  const m=Math.pow(1+anual/100,1/12)-1;
  let v=t0;const pts=[{t:0,equity:R(v,2)}];
  for(let i=1;i<=n;i++){v=v*(1+m)+ap;if(i%3===0||i===n)pts.push({t:i,equity:R(v,2)});}
  const aportado=t0+ap*n;
  const realF=N(ipcaAnual)!=null?Math.pow(1+N(ipcaAnual)/100,n/12):null;
  return {nome,premioRv:premio,taxaAnualPct:R(anual,2),final:R(v,2),aportado:R(aportado,2),ganho:R(v-aportado,2),finalReal:realF?R(v/realF,2):null,pontos:pts};
 });
 return {meses:n,cdiAnual:R(cdi,2),rfLiquida:R(rfL,2),ipcaAnual:N(ipcaAnual),cenarios:cen};
}
let __rfSeries=null,__rfSeriesBusca=false;
/* v1314: o Banco Central recusa a Cloudflare (HTTP 403). A série vem primeiro do arquivo público gerado pelo
 * GitHub Actions (dados-publicos/rf-series.json, mesmo formato); o Worker fica como reserva. */
const RF_SERIES_URLS=['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/rf-series.json','./dados-publicos/rf-series.json'];
async function rfSeriesArquivo(f=root.fetch){
 for(const u of RF_SERIES_URLS){
  try{const r=await f(u,{cache:'no-cache'});if(!r.ok)continue;const j=await r.json();if(Array.isArray(j?.cdi)&&j.cdi.length&&Array.isArray(j?.ipca))return {cdi:j.cdi,ipca:j.ipca,em:j.atualizadoEm||null,fonte:j.fonte||'Banco Central do Brasil'};}catch{}
 }
 return null;
}
function rfSeries(){
 if(__rfSeries||__rfSeriesBusca)return __rfSeries;
 __rfSeriesBusca=true;
 const desde=new Date().getUTCFullYear()-11;
 const viaWorker=()=>typeof root.DiarioPublico?.get==='function'
  ?Promise.all([root.DiarioPublico.get('/v1/series?serie=cdi&desde='+desde,{ttl:6*36e5}),root.DiarioPublico.get('/v1/series?serie=ipca&desde='+desde,{ttl:6*36e5})]).then(([c,i])=>({cdi:c?.pontos||[],ipca:i?.pontos||[],em:c?.consultadoEm||null}))
  :Promise.reject(new Error('sem worker'));
 rfSeriesArquivo().then(a=>a||viaWorker())
  .then(x=>{__rfSeries=x?.cdi?.length?x:{cdi:[],ipca:[],erro:true};})
  .catch(()=>{__rfSeries={cdi:[],ipca:[],erro:true};})
  .finally(()=>{__rfSeriesBusca=false;try{document.dispatchEvent(new CustomEvent('diario:pullbacks-armados',{detail:{market:'RF'}}));}catch{}});
 return null;
}
/* ---------- v1314: CARTEIRA DE RENDA FIXA MONTADA PELO CÓDIGO ----------
 * Igual às outras carteiras: o código escolhe os títulos, explica o porquê com números e divide o valor.
 * Regras fixas (nada de IA):
 * 1. Reserva = min(valor da renda fixa, meta em meses de gasto) no produto escolhido (liquidez D+0/D+1, sem marcação).
 * 2. O que passar da meta: Tesouro IPCA+ quando o juro real de hoje está no percentil ≥ 60 do histórico mensal
 *    (CDI ÷ IPCA 12 meses) → 30% do excedente; percentil ≥ 80 → 50%. Sem histórico: juro real ≥ 6% → 30%.
 * 3. Tesouro Prefixado (~2 anos) só se a taxa do DI desse prazo pagar ≥ 50 pb acima do CDI de hoje → 20% do excedente.
 * 4. O resto do excedente fica pós-fixado (Tesouro Selic). Sem gasto mensal informado, tudo fica na reserva. */
let __rfJuros=null,__rfJurosBusca=false;
function rfJuros(){
 if(__rfJuros||__rfJurosBusca||typeof root.DiarioPublico?.get!=='function')return __rfJuros;
 __rfJurosBusca=true;
 root.DiarioPublico.get('/v1/juros',{ttl:36e5}).then(j=>{__rfJuros=j&&typeof j==='object'?j:{erro:true};}).catch(()=>{__rfJuros={erro:true};})
  .finally(()=>{__rfJurosBusca=false;try{document.dispatchEvent(new CustomEvent('diario:pullbacks-armados',{detail:{market:'RF'}}));}catch{}});
 return null;
}
/** Juro real mensal histórico (CDI do mês ÷ IPCA 12 meses) e o percentil do juro real de hoje. */
function percentilJuroReal(cdi,ipca,realHoje){
 const C=(Array.isArray(cdi)?cdi:[]).map(p=>[+p[0]*1000,+p[1]]).filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])).sort((a,b)=>a[0]-b[0]);
 const I=(Array.isArray(ipca)?ipca:[]).map(p=>[+p[0]*1000,+p[1]]).filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])).sort((a,b)=>a[0]-b[0]);
 if(C.length<2||I.length<24||!Number.isFinite(realHoje))return null;
 const reais=[];let j=0;
 for(let k=11;k<I.length;k++){
  const t=I[k][0],i12=(I.slice(k-11,k+1).reduce((f,p)=>f*(1+p[1]/100),1)-1)*100;
  if(t<C[0][0])continue;
  while(j+1<C.length&&C[j+1][0]<=t)j++;
  reais.push(((1+C[j][1]/100)/(1+i12/100)-1)*100);
 }
 if(reais.length<24)return null;
 const abaixo=reais.filter(v=>v<realHoje).length;
 const ini=new Date(I[11][0]).toISOString().slice(0,7),fim=new Date(I[I.length-1][0]).toISOString().slice(0,7);
 return {pct:Math.round(abaixo/reais.length*100),n:reais.length,ini,fim,mediana:R([...reais].sort((a,b)=>a-b)[Math.floor(reais.length/2)],2)};
}
function montarCarteiraRf({alocado,meta,mesesMeta=6,produto='selic',pctCdi,juros,series}={}){
 const v=N(alocado)||0;if(!(v>0))return null;
 const prod=RF_PRODUTOS[produto]||RF_PRODUTOS.selic;
 // v1652: sem a leitura de /v1/juros, Selic, CDI e IPCA 12 m do módulo central (CDI sem o do dia = regra única de DiarioDados.macro.cdi).
 const selic=nn1652(juros?.selic?.v)??macroV1652('selic'),cdi=nn1652(juros?.cdi?.v)??macroV1652('cdi')??(selic!=null?R(selic-0.1,2):null),ipca12=nn1652(juros?.ipca12?.v)??macroV1652('ipca12');
 const real=selic!=null&&ipca12!=null?R(((1+selic/100)/(1+ipca12/100)-1)*100,2):null;
 const itens=[],avisos=[];
 const reserva=meta>0?Math.min(v,meta):v;
 itens.push({id:'reserva',titulo:prod.nome+(produto==='selic'?'':' ('+fmt(N(pctCdi)||prod.pctCdi,0)+'% do CDI)'),tipo:'Pós-fixado · reserva',valor:R(reserva,2),
  motivo:meta>0?'Cobre '+fmt(reserva/(meta/mesesMeta),1)+' de '+fmt(mesesMeta,0)+' meses de gasto. Liquidez '+prod.liquidez+' e sem oscilação de preço: é o dinheiro dos imprevistos.'
   :'Sem gasto mensal informado, todo o valor fica na reserva (liquidez '+prod.liquidez+'). Informe o gasto para o código separar reserva e excedente.'});
 let exc=R(v-reserva,2);
 if(exc>0){
  const pr=series?.cdi?.length?percentilJuroReal(series.cdi,series.ipca,real):null;
  let pesoIpca=0,motIpca='';
  if(pr){pesoIpca=pr.pct>=80?0.5:pr.pct>=60?0.3:0;motIpca='Juro real de hoje '+fmt(real,2)+'% (Selic '+fmt(selic,2)+'% ÷ IPCA 12 meses '+fmt(ipca12,2)+'%) está no percentil '+pr.pct+' de '+pr.n+' meses ('+pr.ini.split('-').reverse().join('/')+' a '+pr.fim.split('-').reverse().join('/')+'; mediana '+fmt(pr.mediana,2)+'%). ';}
  else if(real!=null){pesoIpca=real>=6?0.3:0;motIpca='Juro real de hoje '+fmt(real,2)+'% (Selic ÷ IPCA 12 meses); sem histórico para o percentil, a regra usa o corte fixo de 6%. ';avisos.push('Histórico do CDI indisponível agora: o peso do IPCA+ usa o corte fixo, não o percentil.');}
  if(pesoIpca>0){const val=R(exc*pesoIpca,2);itens.push({id:'ipca',titulo:'Tesouro IPCA+ (vencimento de 5 a 10 anos)',tipo:'Inflação + juro real',valor:val,motivo:motIpca+'Trava esse juro acima da inflação. O preço oscila até o vencimento (marcação a mercado): só para dinheiro que não é da reserva.'});}
  else if(motIpca)avisos.push(motIpca+'Abaixo do corte do IPCA+ (percentil 60): o excedente fica pós-fixado.');
  const curva=Array.isArray(juros?.curva)?juros.curva:[];
  const v2=curva.filter(x=>N(x.du)>0&&N(x.taxa)>0).sort((a,b)=>Math.abs(a.du-504)-Math.abs(b.du-504))[0];
  if(v2&&cdi!=null){
   const premio=Math.round((v2.taxa-cdi)*100);
   if(premio>=50){const val=R(exc*0.2,2);itens.push({id:'pre',titulo:'Tesouro Prefixado (~'+String(v2.rotulo||v2.venc||'')+')',tipo:'Prefixado',valor:val,motivo:'O DI de ~2 anos ('+E(v2.cod||'')+') paga '+fmt(v2.taxa,2)+'% a.a., '+premio+' pb acima do CDI de hoje ('+fmt(cdi,2)+'%). Ganha do pós-fixado se o CDI médio até o vencimento ficar abaixo de '+fmt(v2.taxa,2)+'%.'});}
   else avisos.push('Prefixado fora: o DI de ~2 anos ('+(v2.cod||'')+', '+fmt(v2.taxa,2)+'%) paga '+premio+' pb sobre o CDI de hoje, abaixo do mínimo de 50 pb.');
  }else avisos.push('Sem a curva de DI agora: o prefixado não entra.');
  const usado=itens.slice(1).reduce((s0,x)=>s0+x.valor,0),resto=R(exc-usado,2);
  if(resto>0)itens.push({id:'pos',titulo:'Tesouro Selic (excedente)',tipo:'Pós-fixado',valor:resto,motivo:'O que sobra do excedente segue o CDI'+(cdi!=null?' ('+fmt(cdi,2)+'% a.a. hoje)':'')+', sem oscilação de preço.'});
 }
 for(const x of itens)x.pct=R(x.valor/v*100,1);
 return {itens,avisos,total:R(v,2),selic,cdi,ipca12,real,cdiEstimado:!!juros?.cdi?.estimado,fonteJuros:juros?.selic?.fonte||'Banco Central'};
}
function renderCarteiraRf(alocado,meta,rf){
 const j=rfJuros(),series=__rfSeries;
 if(!(alocado>0))return '';
 if(!j)return '<h4>Carteira de títulos</h4><p class="rtq-meta">Buscando Selic, IPCA e curva de DI…</p>';
 const c=montarCarteiraRf({alocado,meta,mesesMeta:rf.mesesMeta,produto:rf.produto,pctCdi:rf.pctCdi,juros:j,series});
 if(!c)return '';
 return '<h4>Carteira de títulos</h4><p class="rtq-meta">Montada pelo código com as regras abaixo; muda sozinha quando a Selic, o IPCA ou a curva mudam.</p>'+
  '<div class="rtq-rf-cart">'+c.itens.map(x=>'<div class="rtq-rf-item"><div class="rtq-rf-top"><b>'+E(x.titulo)+'</b><span class="rtq-rf-val">'+E(reais(x.valor))+' <small>'+fmt(x.pct,1)+'%</small></span></div><small class="rtq-rf-tipo">'+E(x.tipo)+'</small><p>'+x.motivo+'</p></div>').join('')+'</div>'+
  (c.avisos.length?'<p class="rtq-meta">'+c.avisos.map(E).join(' ')+'</p>':'')+
  '<p class="rtq-meta">Dados: Selic '+(c.selic!=null?fmt(c.selic,2)+'%':'—')+' ('+E(c.fonteJuros)+'), IPCA 12 meses '+(c.ipca12!=null?fmt(c.ipca12,2)+'%':'—')+', CDI '+(c.cdi!=null?fmt(c.cdi,2)+'%':'—')+(c.cdiEstimado?' (estimado: meta − 0,10 pp)':'')+'. Regras: reserva primeiro; IPCA+ com juro real no percentil ≥ 60 do histórico; prefixado com prêmio ≥ 50 pb sobre o CDI. Simulação; não é recomendação.</p>';
}
function cdiAtualAnual(){
 const c1652=macroV1652('cdi');if(c1652!=null)return c1652; // v1652: CDI do módulo central (o mesmo de todas as telas)
 const s=__rfSeries?.cdi;
 if(Array.isArray(s)&&s.length)return N(s[s.length-1][1]);
 return cdiDiarioPct().selicAnual;
}
function ipca12Atual(){
 const i1652=macroV1652('ipca12');if(i1652!=null)return i1652; // v1652: IPCA 12 m do módulo central
 const s=__rfSeries?.ipca;
 if(Array.isArray(s)&&s.length>=12)return R((s.slice(-12).reduce((f,p)=>f*(1+(+p[1])/100),1)-1)*100,2);
 return N(macroFiscalObj()?.brasil?.ipca_12m?.valor)??macroValor1652('ipca12')??null;
}
const reais=v=>(v<0?'−':'')+'R$ '+fmt(Math.abs(v),2);
const sinalPct=v=>v==null?'—':(v>=0?'+':'−')+fmt(Math.abs(v),2)+'%';
function svgSerie(pontos,rotulo,largura=320,altura=64){
 const c={pontos:pontos.map(p=>({equity:p.equity})),capitalInicial:pontos[0]?.equity||0,capitalFinal:pontos[pontos.length-1]?.equity||0,resultado:(pontos[pontos.length-1]?.equity||0)-(pontos[0]?.equity||0),n:pontos.length};
 return svgCurvaCapital(c,largura,altura).replace(/aria-label="[^"]*"/,'aria-label="'+E(rotulo)+'"');
}
/* v1298 — Exposição por país e setor, rebalanceamento e dinheiro parado. Tudo calculado aqui (código), sobre os valores da divisão. */
const arrV1298=a=>Array.isArray(a)?a:[];
const ETF_EXPOSICAO=Object.freeze({IVVB11:['EUA','Ações EUA (S&P 500)'],NASD11:['EUA','Tecnologia EUA'],WRLD11:['Global','Ações globais'],BOVA11:['Brasil','Ações BR (Ibovespa)'],
 DIVO11:['Brasil','Ações BR (dividendos)'],B5P211:['Brasil','Renda fixa (IPCA+)'],IMAB11:['Brasil','Renda fixa (IPCA+)'],GOLD11:['Global','Ouro'],HASH11:['Global','Cripto']});
const PAIS_PADRAO=Object.freeze({rf:'Brasil',mensal:'Brasil',us:'EUA',fiis:'Brasil',etfs:'Global',tec:'Brasil',opcoes:'Brasil'});
/** valores: {carteira: R$}. Pesos dentro de cada carteira: peso declarado (ETFs) ou igual entre posições; Swing/Opções: valor alocado pelo dimensionamento e o resto como caixa. */
function exposicaoPatrimonio(valores){
 const pais=new Map(),setor=new Map();let total=0;
 const add=(m,k,v)=>{if(v>0)m.set(k,(m.get(k)||0)+v);};
 const nomeDe=k=>(CARTEIRAS_PATR.find(x=>x[0]===k)||[k,k])[1];
 const distribuir=(v,itens)=>{const soma=itens.reduce((s,x)=>s+x.peso,0);if(!(soma>0))return false;for(const x of itens){const parte=v*x.peso/soma;add(pais,x.pais,parte);add(setor,x.setor,parte);}return true;};
 const cap=getCapitalOp();
 for(const [k] of CARTEIRAS_PATR){
  const v=N(valores?.[k]);if(!(v>0))continue;total+=v;
  let itens=[];
  if(k==='rf')itens=[{pais:'Brasil',setor:'Renda fixa (reserva)',peso:1}];
  else if(k==='etfs')itens=arrV1298(lsGet(K.ETFS,null)?.posicoes).map(p=>{const m=ETF_EXPOSICAO[String(p.ticker||'').toUpperCase()]||['Global','ETFs (outros)'];return {pais:m[0],setor:m[1],peso:N(p.pesoPct)>0?N(p.pesoPct):1};});
  else if(k==='fiis')itens=arrV1298(lsGet(K.FIIS,null)?.posicoes).map(()=>({pais:'Brasil',setor:'Imobiliário (FIIs)',peso:1}));
  else if(k==='mensal'||k==='us')itens=arrV1298(lsGet(k==='mensal'?K.MENSAL:K.US,null)?.posicoes).map(p=>({pais:k==='us'?'EUA':'Brasil',setor:String(p.setor||'').trim()&&p.setor!=='—'?String(p.setor).trim():'Setor não informado',peso:N(p.pesoPct)>0?N(p.pesoPct):1}));
  else{
   const abertas=k==='tec'?lsGet(K.TEC,[]):lsGet(K.OPCOES,[]);
   const dim=k==='tec'?dimensionarSwing(abertas,cap.swing,v):dimensionarOpcoes(abertas,cap.opcoes,v);
   for(const t of arrV1298(abertas).filter(x=>x&&x.status==='ativa')){
    const al=N(dim.porId.get(t.id)?.alocado);if(!(al>0))continue;
    itens.push({pais:String(t.market||'BR').toUpperCase()==='US'?'EUA':'Brasil',setor:k==='opcoes'?'Opções (travas)':(String(t.setor||'').trim()||'Setor não informado'),peso:al});
   }
   const usado=itens.reduce((s,x)=>s+x.peso,0);
   if(v-usado>0.005)itens.push({pais:'Brasil',setor:'Caixa de '+nomeDe(k),peso:v-usado});
  }
  if(!distribuir(v,itens))distribuir(v,[{pais:PAIS_PADRAO[k],setor:nomeDe(k)+' (sem posições)',peso:1}]);
 }
 if(!(total>0))return null;
 const ordenar=m=>[...m.entries()].map(([nome,valor])=>({nome,valor:R(valor,2),pct:R(valor/total*100,1)})).sort((a,b)=>b.valor-a.valor);
 const setores=ordenar(setor);
 const risco=setores.filter(x=>!/^Renda fixa|^Caixa de|sem posições|não informado/.test(x.nome));
 return {total:R(total,2),paises:ordenar(pais),setores,maiorSetor:risco[0]||null,concentrado:!!(risco[0]&&risco[0].pct>25)};
}
/** Desvio de cada carteira para a % alvo. Fora do alvo quando |desvio| ≥ limite (p.p.). O aporte vai primeiro para quem está abaixo. */
function sugerirRebalanceamento(pt,atuais,limitePp=5){
 const tot=CARTEIRAS_PATR.reduce((s,[k])=>s+(N(atuais?.[k])||0),0);
 if(!(tot>0))return null;
 const itens=CARTEIRAS_PATR.map(([k,nome])=>{const v=N(atuais?.[k])||0,atualPct=v/tot*100,alvo=N(pt.alocacao[k])||0;
  return {k,nome,valor:R(v,2),atualPct:R(atualPct,1),alvoPct:alvo,desvioPp:R(atualPct-alvo,1),ajuste:R(alvo/100*tot-v,2)};});
 const fora=itens.filter(x=>Math.abs(x.desvioPp)>=limitePp);
 const abaixo=itens.filter(x=>x.ajuste>0),faltaTotal=abaixo.reduce((s,x)=>s+x.ajuste,0);
 const ap=N(pt.aporteMensal)||0;
 const aporte=ap>0&&faltaTotal>0?abaixo.map(x=>({k:x.k,nome:x.nome,valor:R(ap*x.ajuste/faltaTotal,2)})).sort((a,b)=>b.valor-a.valor):[];
 return {total:R(tot,2),limitePp,itens,fora,precisa:fora.length>0,aporte,mesesParaCorrigir:ap>0&&faltaTotal>0?Math.ceil(faltaTotal/ap):null};
}
/** Capital de Swing e Opções que não está em operação: quanto renderia num pós-fixado (100% do CDI, IR de 22,5% até 180 dias). */
function dinheiroParado(cdiAnual=cdiAtualAnual()){
 const cap=getCapitalOp();
 const sw=dimensionarSwing(lsGet(K.TEC,[]),cap.swing),op=dimensionarOpcoes(lsGet(K.OPCOES,[]),cap.opcoes);
 const parado=R((N(sw.caixa)||0)+(N(op.caixa)||0),2),capital=(N(sw.capital)||0)+(N(op.capital)||0);
 const bruta=N(cdiAnual)||0,liquida=R(bruta*(1-0.225),2);
 const mes=R(parado*(Math.pow(1+liquida/100,1/12)-1),2);
 return {swing:R(N(sw.caixa)||0,2),opcoes:R(N(op.caixa)||0,2),parado,capital:R(capital,2),pctParado:capital>0?R(parado/capital*100,1):null,
  cdiAnual:R(bruta,2),taxaLiquida:liquida,rendimentoMes:mes,rendimentoAno:R(parado*liquida/100,2),dePatrimonio:cap.dePatrimonio};
}
function barrasExposicao(lista0,rotulo,max=8){
 const L=lista0.slice(0,max);
 return '<ul class="rtq-exp" aria-label="'+E(rotulo)+'">'+L.map(x=>'<li><span class="rtq-exp-nome">'+E(x.nome)+'</span><span class="rtq-exp-trilho" role="img" aria-label="'+E(x.nome+': '+fmt(x.pct,1)+'% do patrimônio')+'"><i style="width:'+Math.max(1,Math.min(100,x.pct))+'%"></i></span><b class="tech-num">'+fmt(x.pct,1)+'%</b></li>').join('')+
  (lista0.length>max?'<li class="rtq-meta">+ '+(lista0.length-max)+' outros ('+fmt(lista0.slice(max).reduce((s,x)=>s+x.pct,0),1)+'%)</li>':'')+'</ul>';
}
function renderExtrasPatrimonio(pt,atuais){
 const exp=exposicaoPatrimonio(atuais),reb=sugerirRebalanceamento(pt,atuais),dp=dinheiroParado();
 let h='';
 if(exp){
  h+='<div class="rtq-patr-bloco"><h4>Exposição do patrimônio</h4><div class="rtq-exp-grid">'+
   '<div><p class="rtq-meta">Por país</p>'+barrasExposicao(exp.paises,'Exposição por país')+'</div>'+
   '<div><p class="rtq-meta">Por setor</p>'+barrasExposicao(exp.setores,'Exposição por setor')+'</div></div>'+
   (exp.maiorSetor?'<p class="'+(exp.concentrado?'rtq-warn':'rtq-meta')+'">Maior setor de risco: <b>'+E(exp.maiorSetor.nome)+'</b> com '+fmt(exp.maiorSetor.pct,1)+'% do patrimônio'+(exp.concentrado?' — acima de 25%: uma notícia ruim do setor mexe com a mesa inteira.':' (até 25% é o limite de concentração usado aqui).')+'</p>':'')+
   '<p class="rtq-meta">Pesos: declarados nos ETFs, iguais entre as posições das carteiras de ações e FIIs, e o valor de cada operação em Swing e Opções (o resto é caixa).</p></div>';
 }
 if(reb){
  h+='<div class="rtq-patr-bloco"><h4>Rebalanceamento</h4>'+
   (reb.precisa?'<p class="rtq-warn" role="status">'+reb.fora.length+' carteira'+(reb.fora.length>1?'s':'')+' a '+fmt(reb.limitePp,0)+' p.p. ou mais do alvo:</p><ul class="rtq-reb">'+reb.fora.map(x=>'<li><b>'+E(x.nome)+'</b>: '+fmt(x.atualPct,1)+'% hoje × '+fmt(x.alvoPct,0)+'% alvo ('+(x.desvioPp>0?'+':'−')+fmt(Math.abs(x.desvioPp),1)+' p.p.) → '+(x.ajuste>0?'colocar ':'tirar ')+'<span class="tech-num">'+E(reais(Math.abs(x.ajuste)))+'</span></li>').join('')+'</ul>'
    :'<p class="rtq-meta" role="status">Todas as carteiras estão a menos de '+fmt(reb.limitePp,0)+' p.p. do alvo. Nada a fazer.</p>')+
   (reb.aporte.length?'<p class="rtq-meta">Sem vender (e sem IR): o próximo aporte de '+E(reais(pt.aporteMensal))+' vai para '+reb.aporte.slice(0,3).map(x=>E(x.nome)+' '+E(reais(x.valor))).join(', ')+(reb.mesesParaCorrigir?'. No ritmo atual, '+reb.mesesParaCorrigir+(reb.mesesParaCorrigir>1?' aportes corrigem':' aporte corrige')+' todo o desvio.':'.')+'</p>':'')+
   '</div>';
 }
 if(dp&&dp.capital>0){
  h+='<div class="rtq-patr-bloco"><h4>Dinheiro parado em Swing e Opções</h4><div class="rtq-kpis">'+[
   ['Fora de operação',reais(dp.parado)+(dp.pctParado!=null?' ('+fmt(dp.pctParado,1)+'%)':'')],
   ['Swing · Opções',reais(dp.swing)+' · '+reais(dp.opcoes)],
   ['Renderia por mês',reais(dp.rendimentoMes)],
   ['Em 12 meses',reais(dp.rendimentoAno)]
  ].map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<p class="rtq-meta">Enquanto espera o gatilho, o caixa pode ficar num pós-fixado com liquidez diária (Tesouro Selic ou CDB 100% do CDI): CDI de '+fmt(dp.cdiAnual,2)+'% a.a., líquido de '+fmt(dp.taxaLiquida,2)+'% a.a. com IR de 22,5% (aplicações de até 180 dias). Estimativa, sem custódia.</p></div>';
 }
 return h;
}
function renderPatrimonioGeral(){
 const pt=getPatrimonio(),div=divisaoPatrimonio(pt),rets=retornosCarteiras();
 rfSeries();
 const somaOk=Math.abs(pt.somaAlocacao-100)<0.01;
 let atual=0,temAtual=false;const atuais={};
 const linhas=CARTEIRAS_PATR.map(([k,nome])=>{
  const v=div.valores[k];
  let ret=k==='rf'?null:rets[k]?.ret,base=k==='rf'?'CDI desde o início do patrimônio':rets[k]?.base;
  if(k==='rf'&&pt.inicio&&__rfSeries?.cdi?.length){
   const ac=acumularCdi(__rfSeries.cdi,pt.inicio,new Date().toISOString().slice(0,10),pt.rf.pctCdi);
   ret=ac?R((ac.fator-1)*100,2):0;
  }
  const va=v!=null?R(v*(1+(ret||0)/100),2):null;
  if(va!=null){atual+=va;temAtual=true;atuais[k]=va;}
  return '<tr><th scope="row">'+E(nome)+'</th>'+
   '<td><label class="rtq-sr" for="rtq-patr-'+k+'">Porcentagem para '+E(nome)+'</label><input id="rtq-patr-'+k+'" type="number" inputmode="decimal" min="0" max="100" step="1" value="'+E(pt.alocacao[k])+'" data-rtq-patr="alocacao.'+k+'"></td>'+
   '<td class="tech-num">'+(v!=null?reais(v):'—')+'</td>'+
   '<td class="tech-num">'+(ret!=null?sinalPct(ret):'sem histórico')+'</td>'+
   '<td class="tech-num">'+(va!=null?reais(va):'—')+'</td>'+
   '<td class="rtq-meta">'+E(base||'')+'</td></tr>';
 }).join('');
 const res=temAtual&&pt.total>0?R((atual/pt.total-1)*100,2):null;
 const cdi=cdiAtualAnual(),ipca=ipca12Atual();
 const tx=taxaLiquidaRf(cdi,pt.rf.produto,pt.rf.pctCdi);
 const proj=pt.total>0||pt.aporteMensal>0?projetarPatrimonio({total:pt.total,aporteMensal:pt.aporteMensal,anos:pt.anos,alocacao:pt.alocacao,cdiAnual:cdi,taxaRfLiquida:tx.liquida,ipcaAnual:ipca}):null;
 const base=proj?.cenarios.find(c=>c.nome==='base');
 return '<section class="rtq-patr" aria-labelledby="rtq-patr-tit">'+
  '<h3 id="rtq-patr-tit">Patrimônio da mesa</h3>'+
  '<p class="rtq-meta">Um valor único dividido entre as carteiras. Cada carteira usa a parte dela como capital; é aqui, e só aqui, que o capital é definido. Tudo simulado no aparelho.</p>'+
  '<div class="rtq-aporte-bar"><div class="rtq-aporte-ctrl">'+
   '<label>Patrimônio (R$): <input type="number" inputmode="decimal" min="0" step="1000" value="'+E(pt.total||'')+'" placeholder="ex.: 100000" data-rtq-patr="total"></label>'+
   '<label>Aporte mensal (R$): <input type="number" inputmode="decimal" min="0" step="100" value="'+E(pt.aporteMensal||'')+'" placeholder="ex.: 1000" data-rtq-patr="aporteMensal"></label>'+
   '<label>Projeção (anos): <input type="number" inputmode="numeric" min="1" max="40" step="1" value="'+E(pt.anos)+'" data-rtq-patr="anos"></label>'+
  '</div></div>'+
  '<p class="'+(somaOk?'rtq-meta':'rtq-warn')+'" role="'+(somaOk?'status':'alert')+'" aria-live="polite">Divisão: '+fmt(pt.somaAlocacao,0)+'% '+(somaOk?'(fecha 100%)':'— ajuste até somar 100% para valer')+'</p>'+
  '<div class="scr-table-wrap rtq-patr-tab"><table class="tech-table"><thead><tr><th>Carteira</th><th>%</th><th>Alocado</th><th>Retorno</th><th>Valor estimado</th><th>Base do retorno</th></tr></thead><tbody>'+linhas+'</tbody></table></div>'+
  (pt.total>0?'<div class="rtq-kpis">'+[
   ['Patrimônio inicial',reais(pt.total)],
   ['Valor estimado hoje',temAtual?reais(atual):'—'],
   ['Resultado',res!=null?sinalPct(res):'—'],
   ['Desde',pt.inicio?pt.inicio.split('-').reverse().join('/'):'—']
  ].map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>':'')+
  (temAtual&&somaOk?renderExtrasPatrimonio(pt,atuais):'')+
  (proj&&base?'<div class="rtq-patr-proj"><h4>Projeção em '+fmt(pt.anos,0)+' anos (aporte de '+reais(pt.aporteMensal)+'/mês)</h4>'+
   '<div class="rtq-kpis">'+proj.cenarios.map(c=>'<div class="rtq-kpi"><span>'+E(c.nome[0].toUpperCase()+c.nome.slice(1))+' · '+fmt(c.taxaAnualPct,2)+'% a.a.</span><b>'+E(reais(c.final))+'</b><small>'+(c.finalReal!=null?'em reais de hoje: '+E(reais(c.finalReal)):'')+'</small></div>').join('')+'</div>'+
   svgSerie(base.pontos,'Projeção do cenário base: de '+reais(pt.total)+' para '+reais(base.final)+' em '+fmt(pt.anos,0)+' anos')+
   '<p class="rtq-meta">Premissas (código, não IA): renda fixa a '+fmt(tx.liquida,2)+'% a.a. líquido (CDI '+fmt(proj.cdiAnual,2)+'% × '+fmt(pt.rf.pctCdi,0)+'%'+(RF_PRODUTOS[pt.rf.produto].ir?', IR 15%':', IR 5%')+'); renda variável a CDI −3 / +3 / +6 p.p. ao ano menos IR de 15%, sem garantia; total aportado '+E(reais(base.aportado))+(ipca!=null?'; inflação de '+fmt(ipca,2)+'% a.a. (IPCA 12 meses) para o valor em reais de hoje':'')+'.</p></div>':'')+
 '</section>';
}
const RF_PERFIS=Object.freeze({
 conservador:{nome:'Reserva & Liquidez',desc:'Prioriza caixa imediato e IR menor, com pequena parcela em IPCA+.',pesos:[
  {id:'liq',nome:'Liquidez Diária (Tesouro Selic / CDB 100% CDI)',pct:60,tipo:'Pós-fixado · D+0',ir:true,obs:'Dinheiro dos imprevistos e oportunidades de bolsa; zero marcação a mercado.'},
  {id:'lci',nome:'LCI / LCA (IR de 5% · ~90% CDI)',pct:25,tipo:'IR reduzido · 9–12m',ir:false,obs:'Emitida a partir de 2027 paga 5% de IR; a de até 31/12/2026 é isenta. 90% do CDI com IR de 5% equivale a cerca de 107% a 110% do CDI num CDB de até 1 ano.'},
  {id:'ipca',nome:'Tesouro IPCA+ (5 a 10 anos)',pct:15,tipo:'Inflação + Juro Real',ir:true,obs:'Protege o poder de compra acima da inflação no médio/longo prazo.'}
 ]},
 equilibrado:{nome:'Equilibrado (Pós + IPCA+ + LCI)',desc:'Divide entre liquidez, proteção contra inflação (IPCA+), LCI/LCA com IR menor e prefixado.',pesos:[
  {id:'liq',nome:'Liquidez Diária (Tesouro Selic / CDB 100% CDI)',pct:35,tipo:'Pós-fixado · D+0',ir:true,obs:'Base de segurança e caixa tático para aproveitar quedas na bolsa.'},
  {id:'ipca',nome:'Tesouro IPCA+ (5 a 10 anos)',pct:35,tipo:'Inflação + Juro Real',ir:true,obs:'Trava juro real alto acima da inflação; atenção à marcação a mercado se vender antes.'},
  {id:'lci',nome:'LCI / LCA / CRI / CRA (IR de 5%)',pct:20,tipo:'IR reduzido · 12–24m',ir:false,obs:'Paga 5% de IR nas emissões a partir de 2027, contra 15% a 22,5% do CDB. CRI e CRA não têm FGC.'},
  {id:'pre',nome:'Tesouro Prefixado / CDB Pré (2–3 anos)',pct:10,tipo:'Taxa Travada',ir:true,obs:'Ganha se a Selic cair abaixo da taxa travada até o vencimento.'}
 ]},
 juro_real:{nome:'Foco Juro Real (IPCA+ Pesado)',desc:'Para capital de médio/longo prazo focado em travar juros reais altos acima da inflação.',pesos:[
  {id:'ipca',nome:'Tesouro IPCA+ (5 a 15 anos)',pct:50,tipo:'Inflação + Juro Real',ir:true,obs:'Núcleo de longo prazo: garante ganho real acima do IPCA se levado ao vencimento.'},
  {id:'liq',nome:'Liquidez Diária (Tesouro Selic / CDB)',pct:20,tipo:'Pós-fixado · D+0',ir:true,obs:'Colchão de liquidez para nunca precisar vender IPCA+ no prejuízo.'},
  {id:'lci',nome:'LCI / LCA (IPCA+ ou CDI)',pct:15,tipo:'IR reduzido · 12–36m',ir:false,obs:'IR de 5% nas emissões a partir de 2027. Compare sempre a taxa já descontada com a do CDB.'},
  {id:'pre',nome:'Tesouro Prefixado (2–5 anos)',pct:15,tipo:'Taxa Travada',ir:true,obs:'Captura queda futura de juros nominais com prêmio sobre o CDI.'}
 ]}
});
function getRfSimCfg(alocadoPadrao){
 const s=lsGet('diario-rf-sim-v1322',null)||{};
 return {
  perfil:RF_PERFIS[s.perfil]?s.perfil:'equilibrado',
  valor:N(s.valor)>0?N(s.valor):(N(alocadoPadrao)>0?N(alocadoPadrao):50000)
 };
}
function renderAlocadorRfAvancado(alocadoPadrao,cdi,ipca){
 const cfg=getRfSimCfg(alocadoPadrao);
 const perf=RF_PERFIS[cfg.perfil];
 // v1480: o valor dividido é a parte da renda fixa no patrimônio (Visão Geral); sem patrimônio, R$ 50 mil de referência.
 const doPatrimonio=N(alocadoPadrao)>0;
 const val=doPatrimonio?N(alocadoPadrao):50000;
 const ipcaBase=nn1652(ipca)??macroValor1652('ipca12')??0; // v1652: reserva do módulo central
 const txLiqItem=it=>{
  if(it.id==='liq')return R(cdi*0.85,2);
  if(it.id==='lci')return R(cdi*0.90*0.95,2);
  if(it.id==='ipca')return R((ipcaBase+6.2)*0.85,2);
  if(it.id==='pre')return R((cdi+0.5)*0.85,2);
  return R(cdi*0.85,2);
 };
 const linhas=perf.pesos.map(it=>{
  const vFatia=R(val*it.pct/100,2);
  const txL=txLiqItem(it);
  const rMes=R(vFatia*(Math.pow(1+txL/100,1/12)-1),2);
  const rAno=R(vFatia*(txL/100),2);
  return {...it,valor:vFatia,txLiq:txL,rendMes:rMes,rendAno:rAno};
 });
 const totMes=R(linhas.reduce((s,x)=>s+x.rendMes,0),2);
 const totAno=R(linhas.reduce((s,x)=>s+x.rendAno,0),2);
 const txPond=val>0?R((totAno/val)*100,2):0;
 const eqCdb90=R(90*0.95/0.85,1),eqCdb95=R(95*0.95/0.85,1);
 return '<section class="rtq-desk-banner" style="margin:12px 0;border-color:rgba(16,185,129,.35);background:linear-gradient(135deg,rgba(16,185,129,.08),rgb(var(--gf-nv3,15 23 42)/0.35))">'+
  '<div><span class="rtq-desk-tag" style="background:rgba(16,185,129,.16);color:#34d399;border:1px solid rgba(16,185,129,.35)">DIVISÃO DA RENDA FIXA · PÓS · IPCA+ · LCI/LCA · PRÉ</span><strong>Simulador de Divisão por Classe de Título</strong></div>'+
  '<p>'+E(perf.desc)+' Escolha o perfil para ver exatamente quanto colocar em cada classe.</p>'+
  '<p class="rtq-meta">'+(doPatrimonio?'Valor dividido: '+E(reais(val))+', a parte da renda fixa no patrimônio (muda na Visão Geral).':'Valor de referência: '+E(reais(val))+'. Para usar a sua divisão, preencha o patrimônio na Visão Geral.')+'</p>'+
  '<div class="rtq-aporte-bar" style="margin-top:8px">'+
  '<div class="rtq-aporte-ctrl" style="margin-top:6px"><span class="rtq-meta">Perfil de divisão:</span><div class="rtq-aporte-chips">'+
   Object.entries(RF_PERFIS).map(([k,p])=>'<button type="button" class="'+(cfg.perfil===k?'on':'')+'" data-rtq-rfsim-perfil="'+k+'">'+E(p.nome)+'</button>').join('')+
  '</div></div></div>'+
  '<div class="rtq-kpis" style="margin:8px 0">'+[['Total dividido',reais(val)],['Taxa líq. média est.',fmt(txPond,2)+'% a.a.'],['Renda líq. est. / mês',reais(totMes)],['Renda líq. est. / ano',reais(totAno)]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  '<div class="rtq-rf-cart">'+linhas.map(x=>'<div class="rtq-rf-item"><div class="rtq-rf-top"><b>'+E(x.nome)+'</b><span class="rtq-rf-val">'+E(reais(x.valor))+' <small>'+fmt(x.pct,0)+'%</small></span></div><small class="rtq-rf-tipo">'+E(x.tipo)+' · líq. est. '+fmt(x.txLiq,2)+'% a.a. (~'+E(reais(x.rendMes))+'/mês)</small><p>'+E(x.obs)+'</p></div>').join('')+'</div>'+
  '<p class="rtq-meta" style="margin-top:8px"><b>Regra prática (LCI/LCA × CDB):</b> acima de 2 anos (CDB com IR de 15%), uma LCI/LCA nova, com IR de 5%, a <b>90% CDI</b> equivale a um CDB de <b>'+fmt(eqCdb90,1)+'% CDI</b>; a <b>95% CDI</b> equivale a <b>'+fmt(eqCdb95,1)+'% CDI</b>. As emitidas até 31/12/2026 seguem isentas (Lei 15.588/2026). Simulação educacional.</p></section>';
}
function renderRendaFixa(){
 const pt=getPatrimonio(),div=divisaoPatrimonio(pt),rf=pt.rf,prod=RF_PRODUTOS[rf.produto];
 const series=rfSeries();
 const alocado=div.valores.rf;
 const cdi=cdiAtualAnual(),ipca12=ipca12Atual(),tx=taxaLiquidaRf(cdi,rf.produto,rf.pctCdi);
 const meta=rf.gastoMensal>0?rf.gastoMensal*rf.mesesMeta:null;
 const cobertura=rf.gastoMensal>0&&alocado!=null?R(alocado/rf.gastoMensal,1):null;
 const pctMeta=meta&&alocado!=null?Math.min(100,alocado/meta*100):null;
 const corMeta=pctMeta==null?'#64748B':pctMeta>=100?'#10B981':pctMeta>=50?'#F59E0B':'#EF4444';
 const rendMes=alocado!=null?R(alocado*(Math.pow(1+tx.liquida/100,1/12)-1),2):null;
 const bt=series?.cdi?.length&&alocado>0?backtestRendaFixa({valor:alocado,janelaMeses:rf.janelaMeses,produto:rf.produto,pctCdi:rf.pctCdi,cdi:series.cdi,ipca:series.ipca}):null;
 // v1480: capital inicial e atual da reserva (CDI acumulado desde o início do patrimônio)
 let atualRf=null;
 if(alocado!=null&&pt.inicio&&series?.cdi?.length){const ac=acumularCdi(series.cdi,pt.inicio,new Date().toISOString().slice(0,10),rf.pctCdi);atualRf=R(alocado*(ac?ac.fator:1),2);}
 const kpis=[
  ['Capital inicial',alocado!=null?reais(alocado):'Defina o patrimônio na Visão Geral'],
  ['Capital atual',atualRf!=null?reais(atualRf):alocado!=null?reais(alocado):'—'],
  ['Meta ('+fmt(rf.mesesMeta,0)+' meses de gasto)',meta!=null?reais(meta):'Informe o gasto mensal'],
  ['Cobertura',cobertura!=null?fmt(cobertura,1)+' meses':'—'],
  ['Falta para a meta',meta!=null&&alocado!=null?(alocado>=meta?'Meta atingida':reais(meta-alocado)):'—'],
  ['Taxa líquida hoje',fmt(tx.liquida,2)+'% a.a.'],
  ['Rendimento líquido/mês',rendMes!=null?reais(rendMes):'—']
 ];
 return '<section class="rtq-rf" aria-labelledby="rtq-rf-tit">'+
  '<h3 id="rtq-rf-tit">Renda Fixa · reserva de emergência e divisão de títulos</h3>'+
  '<p class="rtq-meta">Fica com '+fmt(pt.alocacao.rf,0)+'% do patrimônio da mesa. Combina liquidez para imprevistos com IPCA+, LCI/LCA e prefixado.</p>'+
  renderAlocadorRfAvancado(alocado,cdi,ipca12)+
  '<div class="rtq-aporte-bar"><div class="rtq-aporte-ctrl">'+
   '<label>Gasto mensal (R$): <input type="number" inputmode="decimal" min="0" step="100" value="'+E(rf.gastoMensal||'')+'" placeholder="ex.: 5000" data-rtq-patr="rf.gastoMensal"></label>'+
   '<label>% do CDI: <input type="number" inputmode="decimal" min="50" max="150" step="1" value="'+E(rf.pctCdi)+'" data-rtq-patr="rf.pctCdi"></label>'+
  '</div>'+
  '<div class="rtq-aporte-ctrl"><span class="rtq-meta" id="rtq-rf-meses">Meta em meses de gasto:</span><div class="rtq-aporte-chips" role="group" aria-labelledby="rtq-rf-meses">'+
   [3,6,12].map(m=>'<button type="button" class="'+(rf.mesesMeta===m?'on':'')+'" aria-pressed="'+(rf.mesesMeta===m)+'" data-rtq-patr-set="rf.mesesMeta" data-rtq-val="'+m+'">'+m+' meses</button>').join('')+'</div></div>'+
  '<div class="rtq-aporte-ctrl"><span class="rtq-meta" id="rtq-rf-prod">Onde fica a reserva:</span><div class="rtq-aporte-chips" role="group" aria-labelledby="rtq-rf-prod">'+
   Object.entries(RF_PRODUTOS).map(([k,p])=>'<button type="button" class="'+(rf.produto===k?'on':'')+'" aria-pressed="'+(rf.produto===k)+'" data-rtq-patr-set="rf.produto" data-rtq-val="'+k+'">'+E(p.nome)+'</button>').join('')+'</div></div></div>'+
  '<div class="rtq-kpis">'+kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  (pctMeta!=null?'<div class="rtq-risco-barra" role="progressbar" aria-label="Reserva em relação à meta" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+R(pctMeta,0)+'"><i style="width:'+R(pctMeta,1)+'%;background:'+corMeta+'"></i></div>':'')+
  renderCarteiraRf(alocado,meta,rf)+
  '<h4>Se você tivesse feito isso</h4>'+
  '<div class="rtq-aporte-ctrl"><span class="rtq-meta" id="rtq-rf-jan">Aplicado há:</span><div class="rtq-aporte-chips" role="group" aria-labelledby="rtq-rf-jan">'+
   [12,36,60,120].map(m=>'<button type="button" class="'+(rf.janelaMeses===m?'on':'')+'" aria-pressed="'+(rf.janelaMeses===m)+'" data-rtq-patr-set="rf.janelaMeses" data-rtq-val="'+m+'">'+(m/12)+(m===12?' ano':' anos')+'</button>').join('')+'</div></div>'+
  (bt?'<p class="rtq-meta">'+E(reais(bt.valorInicial))+' em '+E(bt.produto)+' ('+fmt(bt.pctCdi,0)+'% do CDI) em '+bt.inicio.split('-').reverse().join('/')+' viraria <b>'+E(reais(bt.liquido))+'</b> líquido hoje ('+sinalPct(bt.retornoLiquidoPct)+'), depois de IR de '+fmt(bt.aliquotaIr,1)+'%'+(bt.custodia>0?' e custódia B3 de '+E(reais(bt.custodia)):'')+'. '+(bt.ipcaPct!=null?'Inflação (IPCA) de '+sinalPct(bt.ipcaPct)+' em '+bt.mesesIpca+' meses: ganho real de '+sinalPct(bt.retornoRealPct)+'.':'')+'</p>'+
   '<div class="rtq-kpis">'+[['Bruto',reais(bt.bruto)],['IR',reais(-bt.ir)],['Líquido',reais(bt.liquido)],['Dias úteis',fmt(bt.diasUteis,0)]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   svgSerie(bt.pontos,'Evolução de '+reais(bt.valorInicial)+' para '+reais(bt.bruto)+' bruto desde '+bt.inicio)+
   '<p class="rtq-meta">Fonte: CDI diário do Banco Central (série SGS 4389) e IPCA (SGS 433), arquivo público atualizado nos dias úteis. Taxa de hoje: CDI '+fmt(bt.taxaAtualCdi,2)+'% a.a. Calendário da B3 quando disponível; fora dele, segunda a sexta.</p>'
  :'<p class="rtq-meta">'+(alocado>0?(series?.erro?'O histórico do CDI ainda não chegou (o Banco Central bloqueia a Cloudflare; o arquivo público é atualizado nos dias úteis às 15h30). A taxa de hoje acima usa a Selic do mercado.':'Carregando o CDI histórico do Banco Central…'):'Defina o patrimônio e a % da renda fixa na Visão Geral para ver o backtest.')+'</p>')+
  '<p class="rtq-meta">'+E(prod.nome)+': liquidez '+E(prod.liquidez)+(prod.ir?', IR regressivo (22,5% até 180 dias … 15% acima de 720 dias)':', IR de 5% nas emissões a partir de 2027 e isento nas anteriores')+(prod.custodiaB3?', custódia B3 de 0,20% a.a. sobre o que passar de R$ 10 mil':'')+'. Simulação; não é recomendação.</p>'+
 '</section>';
}

/* ---------- v1295: SETUP MANUAL (Livermore → Swing Trade): gatilho, stop, alvos e confirmação opcional do OBV ---------- */
// Fica numa lista própria (a varredura automática regrava K.OBS e não pode apagar o que o usuário montou).
const MANUAL_MAX=20;
/* v1299 — Sinais do Research › Técnico ligados ao Swing e às Opções.
 * O scan do Técnico (cálculo no aparelho) guarda aqui os melhores sinais com plano completo; o Swing mostra cada um com
 * "Armar no Swing" (vira setup com gatilho, aberto só quando o preço romper no pregão) e as Opções sugerem a trava
 * vertical que vai do gatilho ao alvo 1 (prêmios reais da grade do Profit quando houver; senão, estimativa). */
const ESTAGIOS_SINAL=Object.freeze({confirmado:'Confirmado',pre_rompimento:'Pré-rompimento',pullback:'Pullback',em_formacao:'Em formação'});
function registrarLogSinaisTec(novos,rows){
 try{
  const log=lsGet(K.SINAIS_LOG,[]);
  const arr=Array.isArray(log)?[...log]:[];
  const pxMap=new Map();
  for(const r of (Array.isArray(rows)?rows:[])){
   const tk=String(r?.ticker||'').toUpperCase();
   const px=N(r?.buy?.price??r?.sell?.price??r?.preco??r?.price);
   if(tk&&px>0)pxMap.set(tk,R(px,2));
  }
  const agora=new Date().toISOString();
  // Atualiza cotação atual e status de assertividade dos sinais já registrados no histórico
  for(const it of arr){
   const px=pxMap.get(it.ticker);
   if(px>0){
    it.ultimaCotacao=px;it.atualizadoEm=agora;
    if(!it.desfecho){
     const vd=it.dir==='sell';
     if(vd?(px<=it.alvo1):(px>=it.alvo1)){it.desfecho='alvo';it.desfechoEm=agora;it.desfechoPx=px;it.desfechoPct=N(it.gatilho)>0?R(Math.abs(it.alvo1-it.gatilho)/it.gatilho*100,2):null;}
     else if(vd?(px>=it.stop):(px<=it.stop)){it.desfecho='stop';it.desfechoEm=agora;it.desfechoPx=px;it.desfechoPct=N(it.gatilho)>0?R(-Math.abs(it.stop-it.gatilho)/it.gatilho*100,2):null;}
    }
   }
  }
  // v1640: a chave inclui o tempo gráfico, para o sinal de 1H não apagar o de 1D do mesmo dia no placar.
  const idxMap=new Map(arr.map((it,i)=>[it.ticker+'|'+it.dir+'|'+String(it.tf||'1d')+'|'+String(it.geradoEm||'').slice(0,10),i]));
  for(const x of (Array.isArray(novos)?novos:[])){
   const k=x.ticker+'|'+x.dir+'|'+String(x.tf||'1d')+'|'+String(x.geradoEm||x.em||agora).slice(0,10);
   if(idxMap.has(k)){
    const cur=arr[idxMap.get(k)];
    cur.ultimaCotacao=x.preco;cur.atualizadoEm=agora;cur.nota=Math.max(cur.nota||0,x.nota||0);
   }else{
    arr.unshift({
     id:'slog-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),
     ticker:x.ticker,market:x.market,dir:x.dir,tf:x.tf||'1d',estagio:x.estagio,nota:x.nota,
     precoSinal:x.preco,ultimaCotacao:x.preco,gatilho:x.gatilho,stop:x.stop,alvo1:x.alvo1,alvo2:x.alvo2,rr:x.rr,
     geradoEm:x.geradoEm||x.em||agora,atualizadoEm:agora,desfecho:null,desfechoEm:null,desfechoPx:null
    });
    idxMap.set(k,0);
   }
  }
  lsSet(K.SINAIS_LOG,arr.slice(0,300));
 }catch{}
}
/** v1640 — Placar dos sinais: confere cada sinal aberto com a máxima e a mínima dos candles fechados depois dele
 * (mapa 'TICKER|tf' → candles do IndexedDB do Técnico). Stop e alvo no mesmo candle contam como stop. Tudo no aparelho. */
function aplicarDesfechosCandles(mapa){
 const ev=root.DiarioEvidenciasEngine||(typeof require==='function'?(()=>{try{return require('./evidencias-engine.js')}catch{return null}})():null);
 if(!ev?.desfechoPorCandles||!mapa)return 0;
 const get=k=>typeof mapa.get==='function'?mapa.get(k):mapa[k];
 const l=lsGet(K.SINAIS_LOG,[]);const arr=Array.isArray(l)?l:[];let mud=0;
 for(const it of arr){
  if(!it||it.desfecho)continue;
  const cs=get(String(it.ticker||'').toUpperCase()+'|'+String(it.tf||'1d'));
  if(!Array.isArray(cs)||!cs.length)continue;
  const r=ev.desfechoPorCandles(it,cs);
  if(r){Object.assign(it,r);mud++;}
 }
 if(mud)lsSet(K.SINAIS_LOG,arr);
 return mud;
}
/* v1643 — Placar dos sinais = carteiras Swing e Opções do Teses & Quant (uma fonte só para o Motor Vivo e as carteiras).
 * Swing: forward test e teses técnicas (o mesmo conjunto de swingEncerradas). Opções: travas da carteira de Opções.
 * Resultado em "vezes o risco": no Swing, o resultado sobre a distância entrada–stop; nas Opções, o retorno sobre o débito
 * (o débito é o risco máximo da trava). Operação aberta fora do pregão (B3/EUA) fica fora da conta e é contada à parte. */
function placarCarteiras(filtro={}){
 const mk=x=>String(x||'BR').toUpperCase();
 const okMk=m=>!Array.isArray(filtro.markets)||filtro.markets.includes(m);
 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]),ops=lsGet(K.OPCOES,[]);
 const tecById=new Map((Array.isArray(tecs)?tecs:[]).filter(t=>t&&t.id).map(t=>[t.id,t]));
 const itens=[];let foraPregao=0,semResultado=0;
 const sinal=d=>d==='sell'?-1:1;
 const pctDe=(entrada,saida,dir,resR,stop)=>{
  if(entrada>0&&saida>0)return R((saida/entrada-1)*100*sinal(dir),2);
  if(entrada>0&&stop>0&&temNum(resR))return R(resR*Math.abs(entrada-stop)/entrada*100,2);
  return null;
 };
 const vistos=new Set();
 for(const f of (Array.isArray(fwds)?fwds:[])){
  if(!f||!f.ticker||f.status!=='encerrada')continue;
  const m=mk(f.market);if(!okMk(m))continue;
  if(f.teseId)vistos.add(f.teseId);
  if(foiCriadaForaDoPregao(f.abertaEm,m)){foraPregao++;continue;}
  if(!temNum(f.resultadoR)){semResultado++;continue;}
  const t=tecById.get(f.teseId),dir=f.dir||t?.dir||'buy',ent=N(f.entrada)??N(t?.originais?.entrada),st=N(f.stop)??N(t?.originais?.stop);
  itens.push({carteira:'Swing',id:f.id,ticker:String(f.ticker).toUpperCase(),market:m,dir,tf:f.tf||'1d',abertaEm:f.abertaEm||null,encerradaEm:f.encerradaEm||null,
   status:'encerrada',entrada:ent,stop:st,saida:N(f.saida),resultadoRisco:N(f.resultadoR),resultadoPct:pctDe(ent,N(f.saida),dir,N(f.resultadoR),st),motivo:f.motivo||'',porCandle:!!f.porCandle});
 }
 for(const t of (Array.isArray(tecs)?tecs:[])){
  if(!t||!t.ticker||vistos.has(t.id))continue;
  const m=mk(t.market);if(!okMk(m))continue;
  if(foiCriadaForaDoPregao(t.criadaEm,m)){foraPregao++;continue;}
  const o=t.originais||{},aberta=t.status==='ativa';
  if(!aberta&&!temNum(t.resultadoR)){semResultado++;continue;}
  itens.push({carteira:'Swing',id:t.id,ticker:String(t.ticker).toUpperCase(),market:m,dir:t.dir||'buy',tf:t.tf||'1d',abertaEm:t.criadaEm||null,encerradaEm:aberta?null:(t.encerradaEm||null),
   status:aberta?'aberta':'encerrada',entrada:N(o.entrada),stop:N(o.stop),alvo:N(o.alvos?.[1]??o.alvos?.[0]),saida:aberta?null:N(t.saidaPx),
   resultadoRisco:aberta?null:N(t.resultadoR),resultadoPct:aberta?null:pctDe(N(o.entrada),N(t.saidaPx),t.dir,N(t.resultadoR),N(o.stop)),motivo:aberta?'':(t.motivoEncerramento||t.status),porCandle:!!t.porCandle});
 }
 // Swing aberto que já tem forward aberto: a tese ativa entra acima (vistos só guarda forwards encerrados).
 for(const o of (Array.isArray(ops)?ops:[])){
  if(!o||!o.ticker)continue;
  const m='BR';if(!okMk(m))continue;
  if(foiCriadaForaDoPregao(o.criadaEm,m)){foraPregao++;continue;}
  const aberta=o.status==='ativa',fech=o.status==='encerrada';
  if(!aberta&&!fech)continue;
  if(fech&&!temNum(o.retornoPct)){semResultado++;continue;}
  itens.push({carteira:'Opções',id:o.id,ticker:String(o.ticker).toUpperCase(),market:m,dir:o.direcao==='baixa'?'sell':'buy',tf:'1d',abertaEm:o.criadaEm||null,
   encerradaEm:fech?(o.encerradaEm||o.vencimento||null):null,status:fech?'encerrada':'aberta',estrutura:o.estrutura||'',
   resultadoRisco:fech?R(N(o.retornoPct)/100,2):null,resultadoPct:fech?R(N(o.retornoPct),2):null,
   motivo:fech?(o.motivoEncerramento&&o.motivoEncerramento!=='vencimento'?'Saída por tempo':'Vencimento'):''});
 }
 return {itens,foraPregao,semResultado};
}
/** v1643 — Confere as teses de Swing abertas com os candles diários fechados depois da entrada (mapa 'TICKER|1d' → candles).
 * Mesmas regras do monitor ao vivo: gap contra o stop sai na abertura, stop antes do alvo no mesmo candle, alvo principal = T2
 * (ou T1), prazo vencido sai na abertura do candle seguinte. Só altera a carteira simulada; não manda nada ao Telegram. */
function conferirSwingComCandles(mapa){
 const get=k=>mapa&&typeof mapa.get==='function'?mapa.get(k):mapa?.[k];
 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]);
 const res={conferidas:0,alvo:0,stop:0,prazo:0,semCandles:0,abertas:0};
 if(!Array.isArray(tecs))return res;
 let mud=false;
 const tsDe=k=>{const t=Number(Array.isArray(k)?k[0]:(k?.t??k?.time));return t<1e12?t*1000:t;};
 const ohlc=k=>Array.isArray(k)?{o:N(k[1]),h:N(k[2]),l:N(k[3]),c:N(k[4])}:{o:N(k?.o??k?.open),h:N(k?.h??k?.high),l:N(k?.l??k?.low),c:N(k?.c??k?.close)};
 for(const t of tecs){
  if(!t||t.status!=='ativa'||!t.ticker)continue;
  if(String(t.tf||'1d')!=='1d')continue;
  const cs=get(String(t.ticker).toUpperCase()+'|1d');
  if(!Array.isArray(cs)||!cs.length){res.semCandles++;continue;}
  res.conferidas++;
  const o=t.originais||{},dir=t.dir==='sell'?-1:1,e=N(o.entrada),st=N(o.stop);
  const alvo=N(o.alvos?.[1]??o.alvos?.[0]);
  const t0=Date.parse(t.criadaEm||''),fim=Date.parse(t.expiraEm||'');
  if(!(e>0&&st>0)||!Number.isFinite(t0)){res.abertas++;continue;}
  const risk=Math.abs(e-st)+e*(N(o.costBps)||28)/10000;
  let exit=null,motivo=null,quando=null;
  for(const k of cs){
   const ts=tsDe(k);if(!(ts>t0))continue;
   const q=ohlc(k);if(!(q.h>0&&q.l>0&&q.o>0))continue;
   if(Number.isFinite(fim)&&ts>=fim){exit=q.o;motivo='prazo';quando=ts;break;}
   if((q.o-st)*dir<=0){exit=q.o;motivo='gap_stop';quando=ts;break;}
   if(dir===1?q.l<=st:q.h>=st){exit=st;motivo='stop';quando=ts;break;}
   if(alvo!=null&&(dir===1?q.h>=alvo:q.l<=alvo)){exit=alvo;motivo='alvo';quando=ts;break;}
  }
  if(exit===null){res.abertas++;continue;}
  const cost=e*(N(o.costBps)||28)/10000,pnl=(exit-e)*dir-cost,em=new Date(quando).toISOString();
  t.status=motivo==='alvo'?'alvo_atingido':motivo==='prazo'?'expirada':'stopada';
  t.resultadoR=R(pnl/risk,2);t.motivoEncerramento=motivo;t.encerradaEm=em;t.saidaPx=R(exit,4);t.porCandle=true;
  const fw=(Array.isArray(fwds)?fwds:[]).find(f=>f&&f.teseId===t.id&&f.status==='aberta');
  if(fw){fw.status='encerrada';fw.saida=R(exit,4);fw.motivo=motivo;fw.resultadoR=t.resultadoR;fw.encerradaEm=em;fw.porCandle=true;
   fw.duracaoDias=R(Math.max(0.1,(quando-Date.parse(fw.abertaEm||t.criadaEm))/86400000),1);}
  res[motivo==='gap_stop'?'stop':motivo]++;mud=true;
 }
 if(mud){lsSet(K.TEC,tecs);lsSet(K.FWD,fwds);}
 return res;
}
function historicoSinaisTecnico(filtro={}){
 const l=lsGet(K.SINAIS_LOG,[]);
 return (Array.isArray(l)?l:[]).filter(x=>x&&x.ticker&&(!filtro.market||x.market===filtro.market)&&(!filtro.markets||filtro.markets.includes(x.market)));
}
/* v1752: antes desta versão o sinal de 15 minutos ou 1 hora era descartado aqui e a lista do Day trade nunca enchia.
 * Vale só no dia em que nasceu (na cripto, 24 horas). */
const diaBr1752=ts=>new Date((Number.isFinite(ts)?ts:Date.now())-3*36e5).toISOString().slice(0,10);
const vivoDt1752=x=>x&&x.ticker&&(x.market==='CRYPTO'?Date.now()-Date.parse(x.geradoEm||x.em)<864e5:diaBr1752(Date.parse(x.geradoEm||x.em))===diaBr1752(Date.now()));
function guardarSinaisDayTrade(novos,rows,tf){
 const ant=lsGet(K.SINAIS_DT,[]),vistos=new Set((Array.isArray(rows)?rows:[]).map(r=>String(r?.ticker||'').toUpperCase())),velhos=(Array.isArray(ant)?ant:[]).filter(vivoDt1752),nasceu=new Map(velhos.map(x=>[x.ticker+'|'+x.dir+'|'+x.tf,x.geradoEm]));
 const lista=novos.map(x=>({...x,geradoEm:nasceu.get(x.ticker+'|'+x.dir+'|'+x.tf)||x.em})).concat(velhos.filter(x=>!(x.tf===tf&&vistos.has(x.ticker)))).sort((a,b)=>(b.confirmado-a.confirmado)||(b.nota-a.nota)).slice(0,60);
 lsSet(K.SINAIS_DT,lista);return lista;
}
function guardarSinaisTecnico(rows,opts={}){
 const tf=String(opts.tf||'1d');
 const agora=new Date().toISOString(),novos=[];
 const ant=lsGet(K.SINAIS_TEC,[]);
 const antArr=Array.isArray(ant)?ant:[];
 const chave=x=>x.ticker+'|'+x.dir;
 const antMap=new Map(antArr.filter(x=>x&&x.ticker).map(x=>[chave(x),x]));
 for(const r of (Array.isArray(rows)?rows:[])){
  const mkt=String(r?.market||opts.market||'BR').toUpperCase();
  if(!r?.ticker)continue;
  // v1507: com o pregão fechado (sábado, domingo, noite) a varredura não gera sinal novo de B3 nem de EUA.
  if(pregaoFechadoParaSinal(mkt))continue;
  for(const [dir,x] of [['buy',r.buy],['sell',r.sell]]){
   if(!x?.valid||!x.plan)continue;
   const st=String(x.stage||'');
   if(!ESTAGIOS_SINAL[st]||!(N(x.score)>=5))continue;
   const pl=x.plan,g=N(pl.entry),stop=N(pl.stop),a1=N(pl.target1),a2=N(pl.target2a)??N(pl.target2);
   const venda=dir==='sell';
   if(!(g>0&&stop>0&&a1>0)||(venda?!(stop>g&&a1<g):!(stop<g&&a1>g)))continue;
   const risco=Math.abs(g-stop),rr=N(pl.rr)!=null?R(N(pl.rr),2):risco>0?R(Math.abs(a1-g)/risco,2):null; // mesmo R/R do card do Técnico
   const alertas=[...(Array.isArray(x.flags)?x.flags:[])].map(String);
   if(x.radars?.falsoRompimento)alertas.push('Falso rompimento');
   if(rr!==null&&rr<1.5)alertas.push('Retorno de '+fmt(rr,1)+' vezes o risco, abaixo de 1,5');
   const tkU=String(r.ticker).toUpperCase();
   const prev=antMap.get(tkU+'|'+dir);
   const geradoEm=prev?.geradoEm||prev?.em||agora;
   novos.push({ticker:tkU,market:mkt,dir,tf,estagio:st,nota:R(x.score,1),preco:R(x.price,2),
    gatilho:R(g,2),stop:R(stop,2),alvo1:R(a1,2),alvo2:a2>0&&(venda?a2<=a1:a2>=a1)?R(a2,2):null,rr,riscoPct:R(risco/g*100,2),
    confirmado:!!(x.eligible&&!alertas.length),alertas:alertas.slice(0,4),
    obv:!!x.metrics?.obvConfirmed,mtf:x.metrics?.mtf===true,geradoEm,em:agora});
  }
 }
 // Sempre registra no histórico de assertividade (inclusive 1h/15m e mesmo que não vá pro Swing)
 // v1643: um sinal herdado de uma varredura antiga fora do pregão não entra no histórico (cripto segue 24h).
 registrarLogSinaisTec(novos.filter(x=>!foiCriadaForaDoPregao(x.geradoEm,x.market)),rows);
 if(tf!=='1d'){guardarSinaisDayTrade(novos,rows,tf);return null;} // Swing e Opções trabalham no diário; o intraday tem lista própria (v1752)
 const mercados=new Set(novos.map(x=>x.market).concat(opts.market?[String(opts.market).toUpperCase()]:[]));
 const mapa=new Map(antArr.filter(x=>x&&x.ticker&&!(mercados.has(x.market)&&Date.now()-Date.parse(x.em||0)>3*86400e3)).map(x=>[chave(x),x]));
 // Ativo reanalisado sem sinal válido sai da lista (o estágio mudou ou o plano foi invalidado).
 // v1507: fora do pregão a lista daquele mercado fica como estava (a varredura do fim de semana não apaga nem cria).
 for(const r of (Array.isArray(rows)?rows:[])){if(pregaoFechadoParaSinal(String(r?.market||opts.market||'BR').toUpperCase()))continue;for(const d of ['buy','sell'])mapa.delete(String(r?.ticker||'').toUpperCase()+'|'+d);}
 for(const x of novos)mapa.set(chave(x),x);
 const lista=[...mapa.values()].sort((a,b)=>(b.confirmado-a.confirmado)||(b.nota-a.nota)).slice(0,60);
 lsSet(K.SINAIS_TEC,lista);
 return lista;
}
function sinaisTecnico(filtro={}){
 const l=lsGet(K.SINAIS_TEC,[]);
 const teste=tgEhTeste();
 // v1507: sinais de B3/EUA gerados com o pregão fechado (os de sábado das versões antigas) não aparecem.
 return (Array.isArray(l)?l:[]).filter(x=>x&&x.ticker&&(teste||!foiCriadaForaDoPregao(x.geradoEm||x.em,x.market||'BR'))&&(!filtro.market||x.market===filtro.market)&&(!filtro.dir||x.dir===filtro.dir));
}
/** Situação do sinal no Swing: já em operação, armado (setup aguardando gatilho) ou livre. */
function situacaoSinalSwing(x,tecs=lsGet(K.TEC,[]),manuais=setupsManuais()){
 const raiz=raizCodigo(x.ticker);
 if((Array.isArray(tecs)?tecs:[]).some(t=>t&&t.status==='ativa'&&raizCodigo(t.ticker)===raiz))return 'operacao';
 if(manuais.some(o=>o.ticker===x.ticker&&o.dir===x.dir))return 'armado';
 return 'livre';
}
function armarSinalNoSwing(ticker,dir){
 const x=sinaisTecnico().find(y=>y.ticker===String(ticker||'').toUpperCase()&&y.dir===dir);
 if(!x)return {ok:false,erro:'Sinal não encontrado. Rode o Técnico de novo.'};
 return adicionarSetupManual({ticker:x.ticker,market:x.market,dir:x.dir,gatilho:x.gatilho,stop:x.stop,alvo1:x.alvo1,alvo2:x.alvo2,
  precoAtual:x.preco,origem:'Técnico · '+(ESTAGIOS_SINAL[x.estagio]||x.estagio)});
}
/** Trava vertical do gatilho ao alvo 1. Compra → trava de alta com calls; venda → trava de baixa com puts. */
function travaDoSinal(x,opgRow=null){
 if(!x||x.market!=='BR')return null;
 const alta=x.dir==='buy',tp=alta?'C':'P',hoje=new Date().toISOString().slice(0,10);
 const series=Array.isArray(opgRow?.series)?opgRow.series.filter(o=>o&&o.t===tp&&typeof o.v==='string'&&o.v>hoje&&N(o.k)>0&&N(o.b)>0&&N(o.a)>=N(o.b)&&(N(o.a)-N(o.b))/((N(o.a)+N(o.b))/2)<=0.35):[];
 if(series.length>=2){
  const dias=v=>(Date.parse(v)-Date.now())/86400000;
  const vencs=[...new Set(series.map(o=>o.v))].sort((a,b)=>{const sc=d=>d>=15&&d<=65?Math.abs(d-32):Math.abs(d-32)+100;return sc(dias(a))-sc(dias(b));});
  for(const v of vencs.slice(0,3)){
   const arr=series.filter(o=>o.v===v);
   const perto=alvo=>arr.slice().sort((a,b)=>Math.abs(N(a.k)-alvo)-Math.abs(N(b.k)-alvo))[0];
   const buy=perto(x.gatilho),sell=perto(x.alvo1);
   if(!buy||!sell||buy.c===sell.c||(alta?!(N(sell.k)>N(buy.k)):!(N(sell.k)<N(buy.k))))continue;
   const largura=R(Math.abs(N(sell.k)-N(buy.k)),2),debito=R(N(buy.a)-N(sell.b),2);
   if(!(debito>0.02)||!(largura>debito))continue;
   const ganhoMax=R(largura-debito,2);
   return {fonte:'Profit · grade de opções',estimativa:false,vencimento:v,codCompra:String(buy.c),codVenda:String(sell.c),strikeCompra:R(N(buy.k),2),strikeVenda:R(N(sell.k),2),
    largura,debito,riscoMax:debito,ganhoMax,payoff:R(ganhoMax/debito,2),breakeven:R(alta?N(buy.k)+debito:N(buy.k)-debito,2),estrutura:alta?'Trava de Alta (Call)':'Trava de Baixa (Put)',direcao:alta?'alta':'baixa'};
  }
 }
 const k1=roundStrike(x.gatilho),k2=roundStrike(x.alvo1);
 const largura=R(Math.abs(k2-k1),2);
 if(!(largura>0)||(alta?k2<=k1:k2>=k1))return null;
 const debito=R(largura*0.38,2),ganhoMax=R(largura-debito,2);
 return {fonte:'Estimativa (sem grade do Profit para este ativo)',estimativa:true,vencimento:proximoVencimentoOpcoes(),codCompra:null,codVenda:null,strikeCompra:k1,strikeVenda:k2,
  largura,debito,riscoMax:debito,ganhoMax,payoff:R(ganhoMax/debito,2),breakeven:R(alta?k1+debito:k1-debito,2),estrutura:alta?'Trava de Alta (Call)':'Trava de Baixa (Put)',direcao:alta?'alta':'baixa'};
}
function opgDe(ticker){
 const rows=typeof root.OPG!=='undefined'&&Array.isArray(root.OPG.rows)?root.OPG.rows:[];
 return rows.find(r=>r&&String(r.ativo||'').toUpperCase()===ticker)||null;
}
function adicionarTravaDoSinal(ticker,dir){
 const x=sinaisTecnico({market:'BR'}).find(y=>y.ticker===String(ticker||'').toUpperCase()&&y.dir===dir);
 if(!x)return {ok:false,erro:'Sinal não encontrado. Rode o Técnico de novo.'};
 const tr=travaDoSinal(x,opgDe(x.ticker));
 if(!tr)return {ok:false,erro:'Sem strikes entre o gatilho e o alvo 1 para montar a trava.'};
 const ops=lsGet(K.OPCOES,[]),raiz=raizCodigo(x.ticker);
 if(ops.some(o=>o&&o.status==='ativa'&&raizCodigo(o.ticker)===raiz&&o.direcao===tr.direcao))return {ok:false,erro:'Já existe trava ativa de '+raiz+' nessa direção.'};
 const agora=new Date().toISOString();
 const op={id:'opc-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,5),dedup:x.ticker+'|'+tr.direcao+'|'+tr.vencimento,
  ticker:x.ticker,raiz,empresa:x.ticker,estrutura:tr.estrutura,direcao:tr.direcao,status:'ativa',simulada:true,origem:'tecnico',
  fonte:tr.fonte,codCompra:tr.codCompra,codVenda:tr.codVenda,ivCompra:null,criadaEm:agora,vencimento:tr.vencimento,spotEntrada:x.preco,spotAtual:x.preco,
  strikeCompra:tr.strikeCompra,strikeVenda:tr.strikeVenda,largura:tr.largura,debito:tr.debito,riscoMax:tr.riscoMax,ganhoMax:tr.ganhoMax,breakeven:tr.breakeven,payoff:tr.payoff,retornoPct:0,
  tese:(tr.direcao==='alta'?'Compra Call K ':'Compra Put K ')+fmt(tr.strikeCompra)+' / Venda K '+fmt(tr.strikeVenda),
  explicacao:'Sinal do Técnico ('+(ESTAGIOS_SINAL[x.estagio]||x.estagio)+', nota '+fmt(x.nota,1)+'/10): '+(tr.direcao==='alta'?'rompimento de':'perda de')+' R$ '+fmt(x.gatilho)+' com alvo 1 em R$ '+fmt(x.alvo1)+
   '. A trava vai do strike '+fmt(tr.strikeCompra)+' ao '+fmt(tr.strikeVenda)+': risco máximo R$ '+fmt(tr.riscoMax)+' por opção, ganho máximo R$ '+fmt(tr.ganhoMax)+' ('+fmt(tr.payoff,2)+'×), breakeven R$ '+fmt(tr.breakeven)+'. Fonte: '+tr.fonte+'.'};
 ops.unshift(op);
 lsSet(K.OPCOES,ops.slice(0,80));
 return {ok:true,op};
}
function cardSinalTec(x,corpo,acoes){
 const cur=CURR[x.market]||'R$',vd=x.dir==='sell';
 const cv=cotVivo(x.ticker,x.preco),px=cv.px??x.preco;
 const dist=px>0?R(((x.gatilho/px)-1)*100,1):null;
 const dtGer=fmtDataCurta(x.geradoEm||x.em);
 const mktLbl=x.market==='CRYPTO'?'CRIPTO 24/7':x.market==='US'?'EUA (US$)':'BRASIL (B3)';
 return '<article class="rtq-card rtq-card-sinal"><div class="rtq-card-top"><div class="rtq-id-row">'+(root.DiarioLogos?.html?.(String(x.ticker).replace(/USDT$/,''),30)||'')+'<div>'+
  '<span class="rtq-desk-tag rtq-tag-sinal">TÉCNICO · '+(vd?'VENDA':'COMPRA')+' · '+E(ESTAGIOS_SINAL[x.estagio]||x.estagio)+'</span> <b>'+E(x.ticker)+'</b> <small>'+E(mktLbl)+'</small></div></div>'+
  '<span class="rtq-pill'+(x.confirmado?' ativa':'')+'">Nota '+fmt(x.nota,1)+'/10</span></div>'+
  (dtGer?'<p class="rtq-meta" style="margin:4px 0 6px">📅 Sinal gerado em <b>'+E(dtGer)+'</b></p>':'')+
  '<div class="rtq-kv"><div><span>Atual'+(cv.src?' · '+E(cv.src):'')+'</span><b>'+(px>0?cur+' '+fmt(px):'—')+'</b></div><div><span>'+(vd?'Gatilho (perder)':'Gatilho (romper)')+'</span><b>'+cur+' '+fmt(x.gatilho)+(dist!=null?' <small>('+(dist>0?'+':dist<0?'−':'')+fmt(Math.abs(dist),1)+'%)</small>':'')+'</b></div>'+
  '<div><span>Stop</span><b>'+cur+' '+fmt(x.stop)+'</b></div><div><span>Alvo 1</span><b>'+cur+' '+fmt(x.alvo1)+'</b></div><div><span>Retorno/risco</span><b>'+(x.rr!=null?fmt(x.rr,1)+'x':'—')+'</b></div><div><span>Risco até o stop</span><b>'+(x.riscoPct!=null?fmt(x.riscoPct,2)+'%':'—')+'</b></div></div>'+
  (x.alertas?.length?'<p class="rtq-warn">⚠ '+x.alertas.map(E).join(' · ')+'</p>':'')+
  (x.obv||x.mtf?'<p class="rtq-meta">'+[x.obv?'OBV confirmado':'',x.mtf?'Tempos gráficos alinhados':''].filter(Boolean).join(' · ')+'</p>':'')+
  corpo+'<div class="rtq-acts">'+acoes+'<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(x.ticker)+'">Terminal</button></div></article>';
}
function renderSinaisSwing(cabe=()=>true){
 const lista=sinaisTecnico().filter(cabe);
 const tecs=lsGet(K.TEC,[]),man=setupsManuais();
 const br=lista.filter(x=>x.market==='BR');
 const us=lista.filter(x=>x.market==='US');
 const cr=lista.filter(x=>x.market==='CRYPTO');
 const ext=[...us,...cr];
 const head='<section class="rtq-desk-banner rtq-sinais-banner"><div class="rtq-sinais-top"><span class="rtq-desk-tag rtq-tag-sinal">📡 SINAIS DO TÉCNICO</span><strong>Oportunidades da varredura técnica ('+lista.length+' · Brasil '+br.length+' · Exterior '+ext.length+')</strong></div>'+
  '<p>Vêm de Research › Técnico (Brasil e EUA &amp; Cripto, candles diários). "Armar no Swing" cria o setup com gatilho: a operação só abre se o preço romper durante a janela do mercado.</p></section>';
 if(!lista.length)return head+'<p class="rtq-empty">Nenhum sinal guardado. Abra Research › Técnico (Brasil ou EUA &amp; Cripto) e rode a varredura; os pullbacks, pré-rompimentos e setups confirmados com nota 5 ou mais aparecem aqui separados por mercado.</p>';
 const renderGrupo=(subTit,arr)=>arr.length?('<h4 style="margin:12px 0 8px;font-size:13px;letter-spacing:.02em;color:var(--tx)">'+subTit+' ('+arr.length+')</h4><div class="rtq-grid">'+arr.slice(0,18).map(x=>{
  const sit=situacaoSinalSwing(x,tecs,man);
  const corpo=sit==='operacao'?'<p class="rtq-meta" role="status">✓ Já há operação aberta de '+E(raizCodigo(x.ticker))+' no Swing.</p>':sit==='armado'?'<p class="rtq-meta" role="status">✓ Armado: aguardando o gatilho em Setups manuais.</p>':'';
  const acoes=sit==='livre'?'<button type="button" class="btn s" data-rtq-sinal-armar="'+E(x.ticker+'|'+x.dir)+'">Armar no Swing</button>':'';
  return cardSinalTec(x,corpo,acoes);
 }).join('')+'</div>'):'';
 return head+
  renderGrupo('🇧🇷 Brasil (B3)',br)+
  renderGrupo('🇺🇸 Exterior · Ações EUA (US$)',us)+
  renderGrupo('₿ Exterior · Cripto (24/7)',cr);
}
function renderSinaisOpcoes(){
 const lista=sinaisTecnico({market:'BR'});
 const ops=lsGet(K.OPCOES,[]);
 const head='<section class="rtq-desk-banner rtq-sinais-banner"><div class="rtq-sinais-top"><span class="rtq-desk-tag rtq-tag-sinal">📡 TRAVAS A PARTIR DO TÉCNICO</span><strong>Sinais da B3 com trava sugerida ('+lista.length+')</strong></div>'+
  '<p>Para cada sinal do Técnico, a trava vertical vai do gatilho ao alvo 1: compra vira trava de alta com calls; venda, trava de baixa com puts. Risco máximo = débito.</p></section>';
 if(!lista.length)return head+'<p class="rtq-empty">Nenhum sinal da B3 guardado. Abra Research › Técnico › Brasil e rode a varredura.</p>';
 return head+'<div class="rtq-grid">'+lista.slice(0,12).map(x=>{
  const tr=travaDoSinal(x,opgDe(x.ticker));
  const raiz=raizCodigo(x.ticker);
  const ja=tr&&ops.some(o=>o&&o.status==='ativa'&&raizCodigo(o.ticker)===raiz&&o.direcao===tr.direcao);
  let corpo;
  if(!tr)corpo='<p class="rtq-meta">Gatilho e alvo 1 caem no mesmo strike: sem largura para uma trava.</p>';
  else{
   const beAntes=tr.direcao==='alta'?tr.breakeven<x.alvo1:tr.breakeven>x.alvo1;
   corpo='<div class="rtq-kv rtq-kv-trava"><div><span>Estrutura</span><b>'+E(tr.estrutura)+'</b></div><div><span>Strikes (C / V)</span><b>'+fmt(tr.strikeCompra)+' / '+fmt(tr.strikeVenda)+'</b></div>'+
    '<div><span>Débito (risco máx.)</span><b>R$ '+fmt(tr.debito)+'</b></div><div><span>Ganho máx.</span><b>R$ '+fmt(tr.ganhoMax)+' ('+fmt(tr.payoff,2)+'×)</b></div>'+
    '<div><span>Breakeven</span><b>R$ '+fmt(tr.breakeven)+'</b></div><div><span>Vencimento</span><b>'+E(String(tr.vencimento).split('-').reverse().join('/'))+'</b></div></div>'+
    (tr.codCompra?'<p class="rtq-meta">Contratos: <b>'+E(tr.codCompra)+'</b> (compra) / <b>'+E(tr.codVenda)+'</b> (venda) · '+E(tr.fonte)+'</p>':'<p class="rtq-meta">'+E(tr.fonte)+': débito estimado em 38% da largura. Confira os prêmios na grade antes de montar.</p>')+
    (beAntes?'':'<p class="rtq-warn">⚠ O breakeven passa do alvo 1: a trava só paga se o preço for além do alvo.</p>')+
    (ja?'<p class="rtq-meta" role="status">✓ Já há trava ativa de '+E(raiz)+' nessa direção na carteira.</p>':'');
  }
  const acoes=tr&&!ja?'<button type="button" class="btn s" data-rtq-sinal-trava="'+E(x.ticker+'|'+x.dir)+'">Adicionar à carteira de Opções</button>':'';
  return cardSinalTec(x,corpo,acoes);
 }).join('')+'</div>';
}
function setupsManuais(){const l=lsGet(K.MANUAL,[]);return Array.isArray(l)?l.filter(x=>x&&x.ticker):[];}
function validarSetupManual(x){
 const tk=String(x?.ticker||'').toUpperCase().trim();
 const venda=x?.dir==='sell';
 const g=N(x?.gatilho),st=N(x?.stop),a1=N(x?.alvo1),a2=temNum(x?.alvo2)?N(x.alvo2):null;
 const erros={};
 if(!/^[A-Z0-9.\-]{2,16}$/.test(tk))erros.ticker='Informe o código do ativo.';
 if(!(g>0))erros.gatilho='Informe o preço de rompimento (gatilho).';
 if(!(st>0))erros.stop='Informe o stop.';
 else if(g>0&&(venda?st<=g:st>=g))erros.stop=venda?'Na venda, o stop fica acima do gatilho.':'Na compra, o stop fica abaixo do gatilho.';
 if(!(a1>0))erros.alvo1='Informe o alvo 1.';
 else if(g>0&&(venda?a1>=g:a1<=g))erros.alvo1=venda?'Na venda, o alvo 1 fica abaixo do gatilho.':'Na compra, o alvo 1 fica acima do gatilho.';
 if(a2!==null&&a1>0&&(venda?a2>a1:a2<a1))erros.alvo2=venda?'O alvo 2 fica no alvo 1 ou abaixo dele.':'O alvo 2 fica no alvo 1 ou acima dele.';
 const risco=g>0&&st>0?Math.abs(g-st):0;
 const rr=risco>0?R(Math.abs((a2??a1)-g)/risco,2):null;
 return {ok:!Object.keys(erros).length,erros,ticker:tk,dir:venda?'sell':'buy',gatilho:R(g,2),stop:R(st,2),alvo1:R(a1,2),alvo2:a2!==null?R(a2,2):null,rr,riscoPct:g>0?R(risco/g*100,2):null};
}
function adicionarSetupManual(x){
 const v=validarSetupManual(x);
 if(!v.ok)return v;
 const mkt=String(x.market||(/^[A-Z]{4}\d{1,2}$/.test(v.ticker)?'BR':'US')).toUpperCase();
 const agora=new Date().toISOString();
 const item={
  id:'man-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),tipoSetup:'manual',origem:String(x.origem||'Livermore (manual)').slice(0,40),
  ticker:v.ticker,raiz:raizCodigo(v.ticker),market:mkt,dir:v.dir,gatilho:v.gatilho,stop:v.stop,alvo1:v.alvo1,alvo2:v.alvo2,rr:v.rr,riscoPct:v.riscoPct,
  exigeObv:!!x.exigeObv,obv:x.obv&&typeof x.obv==='object'?x.obv:null,obvEm:x.obv?agora:null,
  esticamento:x.esticamento&&typeof x.esticamento==='object'?x.esticamento:null,
  precoAtual:N(x.precoAtual),criadaEm:agora,status:'aguardando'
 };
 const lista=setupsManuais().filter(o=>!(o.ticker===item.ticker&&o.dir===item.dir));
 lista.unshift(item);
 lsSet(K.MANUAL,lista.slice(0,MANUAL_MAX));
 return {...v,ok:true,item};
}
function removerSetupManual(id){const l=setupsManuais();const n=l.filter(o=>o.id!==id);lsSet(K.MANUAL,n);return l.length!==n.length;}
/** Sugestão editável a partir do gráfico diário (Cloudflare, cache de borda): gatilho no extremo do último candle,
 * stop no extremo dos 5 últimos candles, alvo 1 na máxima/mínima de 20 pregões (ou 1,5× o risco) e alvo 2 em 2× o risco. */
async function sugerirSetupManual(tk,mkt,dir='buy'){
 const T=String(tk||'').toUpperCase(),M=String(mkt||(/^[A-Z]{4}\d{1,2}$/.test(T)?'BR':'US')).toUpperCase();
 const {candles,tecnico}=await tgBuscarCandlesEAnalise(T,M);
 if(!Array.isArray(candles)||candles.length<25)return {ok:false,erro:'Sem candles diários suficientes para sugerir níveis.'};
 const venda=dir==='sell',ult=candles[candles.length-1],u5=candles.slice(-5),u20=candles.slice(-20);
 const tick=M==='BR'?0.01:0.01;
 const gatilho=R(venda?ult.l-tick:ult.h+tick,2);
 const stop=R(venda?Math.max(...u5.map(c=>c.h))+tick:Math.min(...u5.map(c=>c.l))-tick,2);
 const risco=Math.abs(gatilho-stop);
 const ext=venda?Math.min(...u20.map(c=>c.l)):Math.max(...u20.map(c=>c.h));
 const alvo1=R(venda?(ext<gatilho*0.997?ext:gatilho-1.5*risco):(ext>gatilho*1.003?ext:gatilho+1.5*risco),2);
 const alvo2=R(venda?Math.min(alvo1,gatilho-2*risco):Math.max(alvo1,gatilho+2*risco),2);
 return {ok:true,ticker:T,market:M,dir:venda?'sell':'buy',gatilho,stop,alvo1,alvo2,precoAtual:R(ult.c,2),obv:tecnico?.obv||null,esticamento:tecnico?.esticamento||null,
  rr:risco>0?R(Math.abs(alvo2-gatilho)/risco,2):null};
}
const __obvEmVoo=new Set();
/** Atualiza o OBV dos setups que exigem confirmação (no máximo a cada 4 h por ativo; leitura pública com cache). */
function atualizarObvManuais(mkt){
 if(typeof fetch!=='function'||tgEhTeste())return;
 const agora=Date.now();
 for(const o of setupsManuais()){
  if(!o.exigeObv||o.market!==mkt||__obvEmVoo.has(o.id))continue;
  if(o.obvEm&&agora-Date.parse(o.obvEm)<4*3600e3)continue;
  __obvEmVoo.add(o.id);
  tgBuscarCandlesEAnalise(o.ticker,o.market).then(r=>{
   const l=setupsManuais(),x=l.find(y=>y.id===o.id);
   if(x&&r?.tecnico){x.obv=r.tecnico.obv||null;x.esticamento=r.tecnico.esticamento||x.esticamento;x.obvEm=new Date().toISOString();lsSet(K.MANUAL,l);}
  }).catch(()=>{}).finally(()=>__obvEmVoo.delete(o.id));
 }
}
const obvOk=o=>!o.exigeObv||!!(o.obv&&(o.dir==='sell'?o.obv.venda:o.obv.compra));
/** Dentro do pregão: confere cada setup manual contra o preço vivo e abre a operação no Swing quando dispara. */
function processarSetupsManuais(mkt,pxMap,podeExecutar){
 const lista=setupsManuais();
 if(!lista.length)return 0;
 atualizarObvManuais(mkt);
 const cur=CURR[mkt]||'R$',agora=new Date().toISOString();
 const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]);
 const raizesAt=new Set(tecs.filter(t=>t.status==='ativa').map(t=>raizCodigo(t.ticker)));
 let criadas=0,mudou=false;
 const ficam=[];
 for(const o of lista){
  const px=o.market===mkt?pxMap.get(o.ticker):null;
  if(!(px>0)){ficam.push(o);continue;}
  const venda=o.dir==='sell',sg=venda?-1:1;
  if(R(px,2)!==o.precoAtual){o.precoAtual=R(px,2);mudou=true;}
  if(!podeExecutar){ficam.push(o);continue;}
  if((px-o.stop)*sg<=0){
   pushAureaEvent({tipo:'manual_invalidado',ticker:o.ticker,titulo:'Setup manual invalidado · '+o.ticker,detalhe:'O preço '+(venda?'passou do stop':'perdeu o stop')+' ('+cur+' '+fmt(o.stop)+') antes do gatilho.'});
   mudou=true;continue;
  }
  if((px-o.gatilho)*sg<0){if(o.status!=='aguardando'){o.status='aguardando';mudou=true;}ficam.push(o);continue;}
  if((px-o.alvo1)*sg>=0){
   pushAureaEvent({tipo:'manual_atrasado',ticker:o.ticker,titulo:'Setup manual descartado · '+o.ticker,detalhe:'O preço já passou do alvo 1 ('+cur+' '+fmt(o.alvo1)+') sem entrada.'});
   mudou=true;continue;
  }
  if(!obvOk(o)){if(o.status!=='aguardando_obv'){o.status='aguardando_obv';mudou=true;}ficam.push(o);continue;}
  if(raizesAt.has(o.raiz)){ficam.push(o);continue;}
  const entrada=Math.abs(px-o.gatilho)<=o.gatilho*PB_TOL_GAP?o.gatilho:R(px,2);
  const risco=Math.max(0.01,(entrada-o.stop)*sg);
  const alvos=[o.alvo1,o.alvo2??o.alvo1];
  const rr=R(((alvos[1]-entrada)*sg)/risco,2);
  const id='swg-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const explicacao=(venda?'Setup manual de venda: o preço perdeu ':'Setup manual de compra: o preço rompeu ')+cur+' '+fmt(o.gatilho)+(entrada!==o.gatilho?' com abertura além, entrada em '+cur+' '+fmt(entrada):'')+'. '+
   'Stop em '+cur+' '+fmt(o.stop)+', alvo 1 em '+cur+' '+fmt(o.alvo1)+(o.alvo2?' e alvo 2 em '+cur+' '+fmt(o.alvo2):'')+', '+fmt(rr,2)+' vezes o risco.'+
   (o.exigeObv?' OBV confirmou ('+(venda?'abaixo da MM20 e caindo':'acima da MM20 e subindo')+' em 5 pregões).':'')+' Origem: '+o.origem+'.';
  tecs.unshift({
   id,tipo:'tecnica',dedup:o.ticker+'|manual|'+o.dir+'|1d',status:'ativa',simulada:true,
   ticker:o.ticker,raiz:o.raiz,market:o.market,tf:'1d',estrategia:'manual',dir:o.dir,
   criadaEm:agora,expiraEm:new Date(Date.now()+25*86400000).toISOString(),validadeDias:25,
   cotacaoConfirmacao:entrada,cotacaoAtual:entrada,
   originais:{entrada,gatilho:o.gatilho,stop:o.stop,alvos,rr,nota:null,costBps:COST_BPS[o.market]||28,slipBps:SLIP_BPS[o.market]||12},
   setup:{tipo:'manual',dir:o.dir,origem:o.origem,exigeObv:o.exigeObv},saude5:null,mm200:o.esticamento?.mm200?.dist_pct??null,
   confluencias:['Setup manual ('+o.origem+')'].concat(o.exigeObv?['OBV confirmado']:[]),estrutura:'Setup manual · gatilho definido pelo usuário',explicacao,
   sparkline:[],ajustes:[],mfeR:0,maeR:0,resultadoR:null,motivoEncerramento:null,encerradaEm:null
  });
  fwds.unshift({id:'fwd-'+id,teseId:id,ticker:o.ticker,market:o.market,tf:'1d',estrategia:'manual',dir:o.dir,regime:'manual',abertaEm:agora,encerradaEm:null,status:'aberta',
   entrada,stop:o.stop,alvo:alvos[1],costBps:COST_BPS[o.market]||28,slipBps:SLIP_BPS[o.market]||12,mfeR:0,maeR:0,resultadoR:null,saida:null,motivo:null,duracaoDias:0});
  raizesAt.add(o.raiz);criadas++;mudou=true;
 }
 if(mudou)lsSet(K.MANUAL,ficam);
 if(criadas){lsSet(K.TEC,tecs.slice(0,250));lsSet(K.FWD,fwds.slice(0,400));}
 return criadas;
}
// v1476: pu no escopo do módulo. renderSetupsManuais (Swing e Carteiras) usava pu, que só existia dentro de renderCentralTeses, e a tela quebrava com "Can't find variable: pu".
const pu=(tk,mk,campo,extra)=>{try{const DP=typeof window!=='undefined'?window.DiarioPreco:null;return DP&&tk&&!/USDT$|-USD$/i.test(String(tk))?DP.attrs(tk,mk,campo,extra):'';}catch{return '';}};
function renderSetupsManuais(realMap,cabe=()=>true){
 const lista=setupsManuais().filter(cabe);
 const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
 const head='<section class="rtq-desk-banner rtq-manual-banner"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="rtq-desk-tag rtq-tag-manual">✍ SETUPS MANUAIS · LIVERMORE</span><strong>Seus níveis aguardando o gatilho ('+lista.length+')</strong></div><p>Montados por você no Conselho (Livermore → Enviar para o Swing). Durante o pregão, a operação abre quando o preço rompe o gatilho; se perder o stop antes, o setup é descartado. Com OBV exigido, só entra com o OBV acima da própria MM20 e subindo em 5 pregões (na venda, abaixo e caindo).</p></section>';
 if(!lista.length)return head+'<p class="rtq-empty">Nenhum setup manual. No Conselho, peça a leitura técnica de um ativo ao Livermore e toque em "Enviar para o Swing".</p>';
 return head+'<div class="rtq-grid">'+lista.map(o=>{
  const cur=CURR[o.market]||'R$',vd=o.dir==='sell',cv=cotVivo(o.ticker,o.precoAtual),px=cv.px??o.precoAtual;
  const dist=px>0?R(((o.gatilho/px)-1)*100,1):null;
  const obvTxt=!o.exigeObv?'Não exigido':!o.obv?'Aguardando leitura':(vd?o.obv.venda:o.obv.compra)?'✓ Confirmado':'✗ Ainda não confirma';
  const st=o.status==='aguardando_obv'?'No gatilho · aguardando OBV':dist!=null?((dist>0?'+':'')+fmt(dist,1)+'% p/ gatilho'):'Aguardando';
  const es=o.esticamento?.esticado&&((o.esticamento.esticado==='acima'&&!vd)||(o.esticamento.esticado==='abaixo'&&vd))?'<p class="rtq-warn">⚠ '+E(o.esticamento.texto)+'</p>':'';
  return '<article class="rtq-card rtq-card-manual"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(o.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-manual">MANUAL · '+(vd?'VENDA':'COMPRA')+' · '+E(o.market)+'</span> '+seloCarteiraReal(o.ticker,realMap,cur)+' <b>'+E(o.ticker)+'</b> <small>'+E(o.origem)+' · desde '+E(fmtDataCurta(o.criadaEm)||'—')+'</small></div></div><span class="rtq-pill">'+E(st)+'</span></div>'+
   '<div class="rtq-kv"><div><span>Atual'+(cv.src?' · '+E(cv.src):'')+'</span><b'+(px>0?pu(o.ticker,o.market,'px',{cur}):'')+'>'+(px>0?cur+' '+fmt(px):'Último fechamento indisponível')+'</b></div><div><span>'+(vd?'Gatilho (perder)':'Gatilho (romper)')+'</span><b>'+cur+' '+fmt(o.gatilho)+'</b></div><div><span>Stop</span><b>'+cur+' '+fmt(o.stop)+(o.riscoPct!=null?' <small>'+(vd?'+':'−')+fmt(o.riscoPct,1)+'%</small>':'')+'</b></div><div><span>Alvo 1 / 2</span><b>'+cur+' '+fmt(o.alvo1)+(o.alvo2?' / '+fmt(o.alvo2):'')+'</b></div><div><span>Ganho / risco</span><b>'+(o.rr!=null?fmt(o.rr,2)+' vezes':'—')+'</b></div><div><span>OBV</span><b>'+E(obvTxt)+'</b></div></div>'+
   es+
   '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-del-man="'+E(o.id)+'" aria-label="Remover setup manual de '+E(o.ticker)+'">✕ Remover</button></div></article>';
 }).join('')+'</div>';
}
/** v1635: quantidade de ações para mostrar: inteira sem casas; fração (EUA) com até 4 casas. */
function fmtQtd(q){const n=N(q)||0;return Number.isInteger(n)?String(n):n.toLocaleString('pt-BR',{maximumFractionDigits:4});}
function simularAporte(posicoes,valorTotal,modoPeso='igual',opts={}){
 const val=Math.max(0,N(valorTotal)||0);
 const porTicker=new Map();
 if(!Array.isArray(posicoes)||!posicoes.length||!(val>0)){
  return {valor:val,totalInvestido:0,sobra:val,rendaMensalTotal:0,porTicker};
 }
 const n=posicoes.length;
 const invVolMap=modoPeso==='inv_vol'?calcularPesosInvVol(posicoes):null;
 let totalInvestido=0,rendaMensalTotal=0;
 for(const p of posicoes){
  const peso=modoPeso==='peso'?(N(p.pesoPct)||0)/100:modoPeso==='inv_vol'?((invVolMap.get(p.ticker)||0)/100):(1/n);
  const alvo=val*peso;
  const px=N(p.precoAtual??p.precoEntrada);
  // v1635: nos EUA a corretora compra fração de ação (até 4 casas); no Brasil fica a ação inteira.
  const qtd=px>0?(opts&&opts.fracao?Math.floor((alvo/px)*1e4)/1e4:Math.floor(alvo/px)):0;
  const alocado=px>0?R(qtd*px,2):0;
  const dyM=N(p.dyMensal)??(N(p.dy)?p.dy/12:0);
  const rendaMensal=dyM>0?R(alocado*(dyM/100),2):0;
  totalInvestido+=alocado;
  rendaMensalTotal+=rendaMensal;
  porTicker.set(p.ticker,{qtd,alocado,alvo:R(alvo,2),pesoPct:R(peso*100,2),rendaMensal});
 }
 totalInvestido=R(totalInvestido,2);
 return {valor:val,totalInvestido,sobra:R(Math.max(0,val-totalInvestido),2),rendaMensalTotal:R(rendaMensalTotal,2),porTicker};
}
/** v1480: dólar do momento (USD/BRL) nas listas de cotação; null quando não houver leitura plausível. */
function dolarHoje(){
 try{
  const d=(typeof CQ!=='undefined'&&CQ?CQ:root.CQ)?.d||{};
  for(const aba of Object.keys(d)){
   const r=(d[aba]?.itens||[]).find(x=>x&&(x.c==='USDBRL'||/USDBRL$/.test(String(x.s||''))||x.c==='USD/BRL'));
   const px=N(r?.px??r?.ult);if(px>2&&px<15)return px;
  }
 }catch{}
 return null;
}
/** v1480: capital de cada carteira vem do Patrimônio da mesa (Visão Geral). Sem patrimônio, usa um valor de referência. */
function capitalCarteira(k){
 const ref={mensal:10000,us:10000,fiis:10000,etfs:10000};
 let v=null,ret=null,base='';
 try{const div=divisaoPatrimonio();v=div.ok?div.valores[k]:null;const r=retornosCarteiras()[k];ret=r?.ret??null;base=r?.base||'';}catch{}
 const dePatrimonio=N(v)>0;
 const inicial=dePatrimonio?N(v):ref[k]||10000;
 const atual=R(inicial*(1+(N(ret)||0)/100),2);
 return {dePatrimonio,inicial:R(inicial,2),atual,resultado:R(atual-inicial,2),ret,base};
}
function renderCapitalCarteira(k,sim,mostrarRenda=false,nota=''){
 const c=capitalCarteira(k);
 const sinal=v=>(v>=0?'+':'−')+'R$ '+fmt(Math.abs(v),0);
 const kpis=[['Capital inicial','R$ '+fmt(c.inicial,0)],['Capital atual','R$ '+fmt(c.atual,0)],['Resultado',sinal(c.resultado)+(c.ret!=null?' ('+(c.ret>=0?'+':'−')+fmt(Math.abs(c.ret),2)+'%)':'')]];
 if(sim)kpis.push(['Em ações / sobra',(sim.cur||'R$')+' '+fmt(sim.totalInvestido,0)+' / '+fmt(sim.sobra,0)]);
 if(sim&&mostrarRenda)kpis.push(['Renda mensal est.','R$ '+fmt(sim.rendaMensalTotal,2)+'/mês']);
 return '<section class="rtq-capital" aria-label="Capital da carteira">'+
  '<div class="rtq-kpis">'+kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b class="tech-num">'+E(v)+'</b></div>').join('')+'</div>'+
  '<p class="rtq-meta">'+(c.dePatrimonio?'Capital desta carteira: a parte dela no patrimônio (muda na Visão Geral).':'Capital de referência de R$ '+fmt(c.inicial,0)+'. Para usar a sua divisão, preencha o patrimônio na Visão Geral.')+(nota?' '+E(nota):'')+'</p></section>';
}
function renderBarraAporte(deskKey,valor,cur,sim,mostrarRenda=false){
 const presets=cur==='US$'?[1000,2500,5000,10000,25000]:[5000,10000,25000,50000,100000];
 return '<div class="rtq-aporte-bar">'+
  '<div class="rtq-aporte-ctrl"><label>Simular aporte ('+E(cur)+'): <input type="number" min="0" step="500" value="'+E(valor)+'" data-rtq-aporte-inp="'+E(deskKey)+'" aria-label="Valor do aporte simulado"></label>'+
  '<div class="rtq-aporte-chips">'+presets.map(v=>'<button type="button" class="'+(Number(valor)===v?'on':'')+'" data-rtq-aporte-preset="'+E(deskKey)+'" data-rtq-val="'+v+'">'+(v>=1000?(v/1000)+'k':v)+'</button>').join('')+'</div></div>'+
  '<div class="rtq-aporte-res"><span>Alocado: <b>'+E(cur)+' '+fmt(sim.totalInvestido,2)+'</b></span><span>Sobra: <b>'+E(cur)+' '+fmt(sim.sobra,2)+'</b></span>'+(mostrarRenda?'<span>Renda mensal est.: <b class="rtq-pos">'+E(cur)+' '+fmt(sim.rendaMensalTotal,2)+'/mês</b></span>':'')+'</div></div>';
}
function renderHistoricoTrocas(lista,titulo,cur='R$'){
 const arr=Array.isArray(lista)?lista:[];
 if(!arr.length)return '<details class="rtq-hist-box"><summary>'+E(titulo)+' (0 encerradas ainda)</summary><p class="rtq-meta" style="margin:8px 0 0">As trocas de rebalanceamento e operações encerradas serão registradas aqui com data, preços e motivo objetivo.</p></details>';
 return '<details class="rtq-hist-box"><summary>'+E(titulo)+' ('+arr.length+' registro'+(arr.length>1?'s':'')+')</summary>'+
  '<div class="scr-table-wrap" style="margin-top:8px;overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%"><table class="tech-table" style="min-width:460px"><thead><tr><th>Ativo</th><th>Entrada</th><th>Saída</th><th>Retorno</th><th>Motivo objetivo</th></tr></thead><tbody>'+
  arr.slice(0,40).map(h=>{
   const ret=N(h.retornoPct??h.resultadoR);
   const suf=h.retornoPct!=null?'%':'R';
   return '<tr><th>'+E(h.ticker)+'</th><td class="tech-num">'+cur+' '+fmt(h.precoEntrada??h.entrada)+'</td><td class="tech-num">'+cur+' '+fmt(h.precoSaida??h.saida)+'</td><td class="tech-num">'+(ret!=null?((ret>=0?'+':'')+fmt(ret,2)+suf):'—')+'</td><td>'+E(h.motivoSaida||h.motivo||'—')+'</td></tr>';
  }).join('')+'</tbody></table></div></details>';
}

/* ---------- ETAPA 11: UI DA CENTRAL INTELIGENTE DE TESES ---------- */
function sinaisDayTrade1604(cabe=()=>true){
 const l=lsGet(K.SINAIS_DT,[]);return (Array.isArray(l)?l:[]).filter(vivoDt1752).filter(cabe);
}
/** v1752: só os sinais que o aparelho achou hoje. O resultado das operações vem do robô (mesas-tecnicas.json); a conta virtual de R$ 10 mil que a tela
 * antiga anunciava nunca foi ligada e saiu. */
function renderDayTrade1604(cabe){
 const sinais=sinaisDayTrade1604(cabe);
 if(!sinais.length)return '<p class="rtq-empty">Nenhum sinal intraday achado neste aparelho hoje. Com o pregão aberto, toque em "Varrer agora em 15 minutos".</p>';
 return '<div class="rtq-grid">'+sinais.slice(0,24).map(x=>cardSinalTec(x,'<p class="rtq-meta">Gráfico de <b>'+E(String(x.tf||'15m').replace('m',' minutos').replace('h',' hora'))+'</b>. Encerrar no mesmo dia.</p>','')).join('')+'</div>';
}

/* v1752: Swing, Opções e Day trade moram em Research › Técnico (src/analysis/mesas-tecnicas-ui-v1752.js). Aqui ficam só as carteiras.
 * Os dados do aparelho continuam nas mesmas chaves; as mesas pedem o miolo por renderMesaTecnica, separado por mercado. */
const MESAS_1752=['tec','opcoes','dt'];
function redesenhar1752(){
 if(typeof document!=='undefined'&&document.querySelector('#an-root [data-mesa1752]')){root.DiarioTecnico?.refazer?.();return;}
 if(typeof root.DiarioAnalisesPlus?.enter==='function')root.DiarioAnalisesPlus.enter('teses');
}
function renderMesaTecnica(sub,mercados){return MESAS_1752.includes(sub)?renderCentralTeses('',{sub,mercados}):'';}
function renderCentralTeses(manualHtml,mesa=null){
 try{recomecoMesa();}catch{}
 const daMesa=x=>!mesa||mesa.mercados.includes(x?.market||'BR');
 if(!mesa&&MESAS_1752.includes(lsGet(K.SUB,'geral')))lsSet(K.SUB,'geral');
 let sub=mesa?mesa.sub:lsGet(K.SUB,'geral');
 let relP=lsGet(K.REL,'semanal');
 // v1159: se o usuário ficou salvo no antigo Bom Dia/Fechamento (movido para Mercado -> Jornal), volta para Visão Geral (6 carteiras)
 if(sub==='rel'&&['bomdia','fechamento'].includes(relP)){
  sub='geral';relP='semanal';
  lsSet(K.SUB,'geral');lsSet(K.REL,'semanal');
 }
 const mens=lsGet(K.MENSAL,null),ops=lsGet(K.OPCOES,[]).filter(daMesa);
 const fiis=lsGet(K.FIIS,null),etfs=lsGet(K.ETFS,null),us=lsGet(K.US,null);
 const tecs=lsGet(K.TEC,[]).filter(daMesa),funds=lsGet(K.FUND,[]),duplas=lsGet(K.DUPLA,[]),fwds=lsGet(K.FWD,[]).filter(daMesa),mems=lsGet(K.MEM,[]),evs=lsGet(K.EV,[]);
 const regime=lsGet(K.REGIME,null);
 const realMap=carteiraRealMap();
 const aportes=getAportes();
 const agora=new Date(),mesHoje=agora.toISOString().slice(0,7);
 const avisoVirada=mens&&mens.mesRef&&mens.mesRef!==mesHoje
  ?'Novo mês detectado ('+mesHoje+'): clique em "Atualizar / Rebalancear" para rodar o rebalanceamento mensal com histerese.'
  :(agora.getDay()===1?'Segunda-feira: seu Relatório Semanal (7d) está pronto na aba Relatórios para revisão e exportação em PDF.':'');

 const nav=[
  ['geral','Visão Geral'],
  ['modelo','Escolhas do app'],
  ['mensal','Carteira BR ('+(mens?.posicoes?.length||0)+')'],
  ['us','EUA ('+(us?.posicoes?.length||0)+')'],
  ['fiis','FIIs ('+(fiis?.posicoes?.length||0)+')'],
  ['etfs','ETFs ('+(etfs?.posicoes?.length||0)+')'],
  ['rf','Renda Fixa'],
  ['lab','Laboratório'],
  ['rel','Relatórios']
 ];
 const navSec=[
  ['fund','Fundamentalistas ('+funds.length+')'],
  ['dupla','Dupla Confluência ('+duplas.length+')'],
  ['fwd','Forward & Ranking'],
  ['manual','Teses Manuais']
 ];
 const emSec=navSec.some(([k])=>k===sub);
 const regCls=regime?.codigo==='defensivo'?'stopada':regime?.codigo==='risco_on'?'ativa':'';
 const head='<div class="rtq-shell">'+
  '<header class="rtq-head"><div><p class="rtq-kicker">MESA QUANT · CARTEIRAS SIMULADAS (MODELO)</p><h2>Carteiras de ações, FIIs, ETFs e renda fixa</h2><p class="rtq-sub">Carteiras modelo determinísticas (separadas da sua aba Carteira Real) · Saúde 0–5 · Piotroski · All Weather · Grade Profit.</p>'+
  (regime?'<div class="rtq-regime-bar"><span class="rtq-pill '+regCls+'">Regime: '+E(regime.rotulo)+'</span><small>'+E(fmt(regime.pctAcimaMM200,0)+'% acima MM200 · '+regime.regra)+'</small></div>':'')+
  '</div>'+
  '<div class="rtq-hacts">'+(sub!=='geral'?'<button type="button" class="btn s" data-rtq-sub="geral">← Visão Geral</button>':'')+
  '<button type="button" class="btn s" data-rtq-dossie-pdf="todas" title="Gera Dossiê PDF Unificado de todas as carteiras com relatório de cada ativo">Dossiê PDF</button>'+
  (['mensal','us','fiis','etfs'].includes(sub)?'<button type="button" class="btn s" data-rtq-dossie-pdf="'+E(sub)+'" title="Gera PDF apenas desta carteira">PDF desta</button>':'')+
  '<button type="button" class="btn s" data-rtq-rebal="1" title="Rebalanceamento mensal é automático; clique aqui para recalcular do zero agora">Rebalancear</button>'+
  '<button type="button" class="btn s" data-rtq-tg-toggle="1" title="Liga ou desliga o envio automático de entradas/saídas/rebalanceamentos para o grupo do Telegram">'+(tgAutoOn()?'Telegram: ON':'Telegram: OFF')+'</button>'+
  '<button type="button" class="btn s" data-rtq-tg-boletim="1" title="Envia o Boletim de Fechamento da Mesa Quant (BR, EUA, Swing Trades e Opções) para o Telegram">Boletim Telegram</button>'+
  '<button type="button" class="btn s" data-eb-open="fibo">Estratégias</button></div></header>'+
  (__rebalMsg&&Date.now()-__rebalMsg.ts<45000?'<div role="status" style="margin:0 0 10px;padding:8px 12px;border-radius:10px;background:rgba(16,185,129,.14);border:1px solid rgba(16,185,129,.4);color:#10b981;font-size:12.5px;font-weight:600">'+E(__rebalMsg.txt)+'</div>':'')+
  '<div class="rtq-tabs" role="tablist" aria-label="Sub-abas da Mesa Quant">'+nav.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(sub===k)+'" class="'+(sub===k?'on':'')+'" data-rtq-sub="'+k+'">'+E(lbl)+'</button>').join('')+'</div>'+
  '<details class="rtq-sec-nav" style="margin:4px 0 10px"'+(emSec?' open':'')+'><summary style="cursor:pointer;font-size:12px;color:var(--mut);padding:4px 2px">Mais mesas e auditoria (Fundamentalistas · Dupla · Forward · Manuais)</summary><div class="rtq-tabs" style="margin-top:6px" role="tablist" aria-label="Sub-abas secundárias da Mesa Quant">'+navSec.map(([k,lbl])=>'<button type="button" role="tab" aria-selected="'+(sub===k)+'" class="'+(sub===k?'on':'')+'" data-rtq-sub="'+k+'">'+E(lbl)+'</button>').join('')+'</div></details>';

 // v1454: valores "Atual" marcados para seguir a cotação ao vivo no lugar (sem redesenhar a tela).
 const tagSrc=(src,tk,mk)=>{const a=tk?pu(tk,mk,'src'):'';return src||a?' <small style="font-size:9.5px;opacity:.72"'+a+'>'+(src?'· '+src:'')+'</small>':'';};
 let body='';
 if(sub==='geral'){
  const posM=mens?.posicoes||[],posUS=us?.posicoes||[],posF=fiis?.posicoes||[],posE=etfs?.posicoes||[];
  const retM=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
  const retUS=posUS.length?R(posUS.reduce((s,p)=>s+(p.retornoPct||0),0)/posUS.length,2):0;
  const retF=posF.length?R(posF.reduce((s,p)=>s+(p.retornoPct||0),0)/posF.length,2):0;
  const retE=etfs?.retornoPct||0;
  const metSw=calcularMetricasForward(fwds);
  const opsAtv=ops.filter(o=>o.status==='ativa');
  const opsProf=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
  const retOps=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,1):0;
  const todosAtivos=[...posM,...posUS,...posF,...posE];
  const nNaCarteira=realMap.size?todosAtivos.filter(p=>realMap.has(p.ticker)||realMap.has('R:'+raizCodigo(p.ticker))).length:0;

  const desks=[
   (()=>{const pt=getPatrimonio(),v=divisaoPatrimonio(pt).valores.rf,g=pt.rf.gastoMensal;return {k:'rf',cls:'rf',tag:'RENDA FIXA · RESERVA',nome:RF_PRODUTOS[pt.rf.produto].nome,ret:fmt(taxaLiquidaRf(cdiAtualAnual(),pt.rf.produto,pt.rf.pctCdi).liquida,2)+'% a.a. líq.',ok:true,m1:v!=null?reais(v)+' ('+fmt(pt.alocacao.rf,0)+'%)':fmt(pt.alocacao.rf,0)+'% do patrimônio',m2:g>0&&v!=null?fmt(v/g,1)+' meses de gasto':'Informe o gasto mensal',top:'Reserva de emergência'};})(),
   {k:'mensal',cls:'mensal',tag:'CARTEIRA BR',nome:'Ações Brasil (Top 12)',ret:(retM>=0?'+':'')+fmt(retM,2)+'%',ok:retM>=0,m1:posM.length+' ações únicas',m2:'Alpha IBOV '+(mens?.bench?.alphaIbov>=0?'+':'')+fmt(mens?.bench?.alphaIbov||0,2)+'pp',top:posM.slice(0,4).map(x=>x.ticker).join(', ')||'—'},
   {k:'us',cls:'us',tag:'AÇÕES EUA · US$',nome:'Ações Americanas (Top 10)',ret:(retUS>=0?'+':'')+fmt(retUS,2)+'%',ok:retUS>=0,m1:posUS.length+' ações em US$',m2:'S&P / Nasdaq Quant',top:posUS.slice(0,4).map(x=>x.ticker).join(', ')||'Carregando…'},
   {k:'fiis',cls:'fiis',tag:'CARTEIRA FIIs',nome:'Fundos Imobiliários (Top 8)',ret:'DY '+fmt(fiis?.dyMedio||0,1)+'%',ok:true,m1:posF.length+' fundos (Tijolo+Papel)',m2:'Renda ~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês · P/VP '+fmt(fiis?.pvpMedio||0,2)+'x',top:posF.slice(0,4).map(x=>x.ticker).join(', ')||'Carregando…'},
   {k:'etfs',cls:'etfs',tag:'ETFs ALL WEATHER',nome:'Alocação Macro ('+(etfs?.regimeRotulo||'Neutro')+')',ret:(retE>=0?'+':'')+fmt(retE,2)+'%',ok:retE>=0,m1:posE.length+' ETFs (100%)',m2:'Dólar + IPCA+ + Ouro + BR',top:posE.slice(0,4).map(x=>x.ticker+' '+x.pesoPct+'%').join(', ')||'—'}
  ];

  const ccG=ccApi();
  let resumoInteiraHtml='';
  if(ccG){
   const pt=getPatrimonio(),div=divisaoPatrimonio(pt);
   const patTot=div.total>0?reais(div.total):'Não informado';
   const retsValidos=[retM,retUS,retF,retE].filter(v=>Number.isFinite(v));
   const retAcum=retsValidos.length?R(retsValidos.reduce((a,b)=>a+b,0)/retsValidos.length,2):0;
   const d1List=todosAtivos.map(p=>N(p.varDiaPct??p.d1)).filter(v=>Number.isFinite(v)&&v!==0);
   const retDia=d1List.length?R(d1List.reduce((a,b)=>a+b,0)/d1List.length,2):null;
   const expExt=N(pt.alocacao?.us)+N(pt.alocacao?.etfs)*0.5;
   const expBr=Math.max(0,100-expExt);
   const classesDist=[
    {nome:'Renda Fixa',pct:N(pt.alocacao?.rf),pctTxt:fmt(N(pt.alocacao?.rf),0)+'%'},
    {nome:'Ações Brasil',pct:N(pt.alocacao?.mensal),pctTxt:fmt(N(pt.alocacao?.mensal),0)+'%'},
    {nome:'Ações EUA',pct:N(pt.alocacao?.us),pctTxt:fmt(N(pt.alocacao?.us),0)+'%'},
    {nome:'FIIs',pct:N(pt.alocacao?.fiis),pctTxt:fmt(N(pt.alocacao?.fiis),0)+'%'},
    {nome:'ETFs All Weather',pct:N(pt.alocacao?.etfs),pctTxt:fmt(N(pt.alocacao?.etfs),0)+'%'},
    {nome:'Swing & Opções',pct:N(pt.alocacao?.tec)+N(pt.alocacao?.opcoes),pctTxt:fmt(N(pt.alocacao?.tec)+N(pt.alocacao?.opcoes),0)+'%'}
   ].filter(c=>c.pct>0);
   const partPos=todosAtivos.slice(0,10).map(p=>({ticker:p.ticker,classe:p.segmento?'FII':p.quad?'ETF':p.market==='US'?'EUA':'BR',pesoTxt:p.pesoPct?fmt(p.pesoPct,1)+'%':fmt(100/Math.max(1,todosAtivos.length),1)+'%'}));
   resumoInteiraHtml=ccG.renderResumoCarteiraInteira({
    patrimonio:patTot,resultadoAcum:ccFmtSignPct(retAcum,2),resAcumPos:retAcum>=0,
    resultadoDia:retDia!=null?ccFmtSignPct(retDia,2):'Aguardando pregão',resDiaPos:(retDia??0)>=0,
    expBrPct:expBr,expExtPct:expExt,classes:classesDist,posicoes:partPos,
    badge:todosAtivos.length+' ativos · '+opsAtv.length+' opções'
   });
  }
  body=renderAvisoRecomeco()+renderPatrimonioGeral()+resumoInteiraHtml+'<div class="rtq-kpis">'+
   [['Carteiras ativas','5 carteiras'],['Ativos monitorados',todosAtivos.length+opsAtv.length],['Na sua Carteira real',realMap.size?(nNaCarteira+' em comum'):'Sem posições'],['Relatórios','Semanal + Mensal']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<div class="rtq-grid">'+desks.map(d=>ccG?ccG.renderCard({
    modalidade:'geral',cardClass:'rtq-card-'+d.cls,
    ticker:d.nome,company:'Destaques: '+d.top,
    categoryHtml:'<span class="rtq-desk-tag rtq-tag-'+d.cls+'">'+E(d.tag)+'</span>',
    pctLabel:d.ret,isPos:d.ok,
    kpis:[{label:'Cobertura',value:d.m1},{label:'Métrica chave',value:d.m2}],
    actionsHtml:'<button type="button" class="btn s" data-rtq-sub="'+d.k+'">Abrir mesa</button>'
   }):'<article class="rtq-card rtq-card-'+d.cls+'"><div class="rtq-card-top"><div><span class="rtq-desk-tag rtq-tag-'+d.cls+'">'+E(d.tag)+'</span> <b>'+E(d.nome)+'</b></div><span class="rtq-pill '+(d.ok?'ativa':'stopada')+'">'+E(d.ret)+'</span></div>'+
    '<div class="rtq-kv"><div><span>Cobertura</span><b>'+E(d.m1)+'</b></div><div><span>Métrica chave</span><b>'+E(d.m2)+'</b></div></div>'+
    '<p class="rtq-meta">Destaques: '+E(d.top)+'</p>'+
    '<div class="rtq-acts"><button type="button" class="btn s" data-rtq-sub="'+d.k+'">Abrir mesa</button></div></article>').join('')+'</div>'+
   (realMap.size?(()=>{
    const alin=todosAtivos.filter(p=>realMap.has(p.ticker)||realMap.has('R:'+raizCodigo(p.ticker))).map(p=>p.ticker);
    const falt=[...posM,...posUS,...posF].filter(p=>!realMap.has(p.ticker)&&!realMap.has('R:'+raizCodigo(p.ticker))).slice(0,8).map(p=>p.ticker);
    const histSai=(mens?.historico||[]).filter(h=>realMap.has(h.ticker)||realMap.has('R:'+raizCodigo(h.ticker))).slice(0,6).map(h=>h.ticker);
    return '<section class="rtq-desk-banner" style="margin-top:12px"><div><span class="rtq-desk-tag">RAIO-X · CARTEIRA REAL VS MESA QUANT</span><strong>Comparativo direto com suas posições reais</strong></div>'+
     '<div class="rtq-kv" style="margin-top:8px"><div><span>Em comum ('+alin.length+')</span><b>'+(alin.length?E(alin.slice(0,8).join(', ')):'Nenhum ainda')+'</b></div>'+
     '<div><span>Na Mesa fora da sua carteira</span><b>'+(falt.length?E(falt.join(', ')):'Carteira 100% alinhada')+'</b></div>'+
     '<div><span>Atenção: saíram da Mesa</span><b>'+(histSai.length?E(histSai.join(', ')):'Nenhum alerta')+'</b></div></div></section>';
   })():'');
 }else if(sub==='modelo'){
  body=root.DiarioEscolhas?.html?.()||'<p class="rtq-meta">As carteiras do app ainda estão carregando.</p>';
 }else if(sub==='rf'){
  body=renderRendaFixa();
 }else if(sub==='manual'){
  body=manualHtml||'<p class="rtq-empty">Nenhuma tese manual cadastrada.</p>';
 }else if(sub==='mensal'){
  const pos=mens?.posicoes||[];
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const mediaSaude=pos.length?R(pos.reduce((s,p)=>s+(p.saude5||0),0)/pos.length,2):0;
  const bench=mens?.bench||{ibovPct:0,cdiPct:0,alphaIbov:retTot,alphaCdi:retTot,maxDdPct:0};
  const retTr=bench.totalReturnPct!=null?bench.totalReturnPct:retTot;
  const riscoTxt=bench.volAnualPct!=null?('Sharpe '+(bench.sharpe!=null?fmt(bench.sharpe,2):'—')+' · Vol '+fmt(bench.volAnualPct,1)+'%'):('Max DD '+fmt(bench.maxDdPct||0,2)+'%');
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  const capBr=capitalCarteira('mensal'),sim=simularAporte(pos,capBr.atual,'igual');
  body='<section class="rtq-desk-banner rtq-desk-mensal"><div><span class="rtq-desk-tag rtq-tag-mensal">CARTEIRA MENSAL</span><strong>Posição Mensal Quant BR (Top 12 · Pesos Iguais)</strong></div><p>Horizonte mensal com rebalanceamento no 1º pregão, limite de 1 código por empresa (sem PETR4+PETR3) e máx. 3 ações por setor.</p></section>'+
   '<div class="rtq-kpis">'+
   [['Mês referência',mens?.mesRef||'—'],['Ações únicas',pos.length+' (pesos iguais)'],['Neste aparelho vs IBOV',(retTr>=0?'+':'')+fmt(retTr,2)+'% vs '+(bench.ibovPct>=0?'+':'')+fmt(bench.ibovPct,2)+'%'],['Alpha vs IBOV',(bench.alphaIbov>=0?'+':'')+fmt(bench.alphaIbov,2)+'pp'],['Risco (Sharpe · Vol)',riscoTxt],['Saúde média',fmt(mediaSaude,2)+' / 5']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderCapitalCarteira('mensal',sim,false)+
   renderTesteCarteira()+
   (renderPlacarOficial()||renderBenchmarkSvg(mens?.histBench))+
   renderBlocoFatoresStress(pos)+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker),cv=cotVivo(p.ticker,p.precoAtual),pxAt=cv.px??p.precoAtual,retAt=p.precoEntrada>0&&pxAt>0?R(((pxAt/p.precoEntrada)-1)*100,2):(p.retornoPct||0);
    const cc=ccApi();
    const actsM='<button type="button" class="btn s" data-fa-abrir="'+E(p.ticker)+'">Ficha</button><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button>';
    if(cc){
     const qtd=ap?.qtd||0,inv=ap?.alocado||0,vm=qtd>0&&pxAt>0?R(qtd*pxAt,2):inv;
     const plAb=qtd>0&&p.precoEntrada>0&&pxAt>0?R((pxAt-p.precoEntrada)*qtd,2):null;
     const d1Pct=N(p.varDiaPct??p.d1),plDia=qtd>0&&pxAt>0&&d1Pct!==0?R(vm*(d1Pct/100),2):null;
     return cc.renderCard({
      modalidade:'mensal',cardClass:'rtq-card-mensal',
      logoHtml:logoTk(p.ticker,36),rank:idx+1,ticker:p.ticker,
      company:(p.empresa||p.ticker)+(p.setor?' · '+p.setor:''),
      subline:ap?(ap.qtd+' ações | R$ '+fmt(vm,2)):'Saúde '+fmt(p.saude5,2)+'/5'+(p.fscore!=null?' · F-Score '+p.fscore+'/9':''),
      categoryHtml:'<span class="rtq-desk-tag rtq-tag-mensal">CARTEIRA BR</span>',
      badgesHtml:seloCarteiraReal(p.ticker,realMap,'R$'),
      priceHtml:'R$ '+fmt(pxAt),priceAttr:pu(p.ticker,'BR','px',{cur:'R$'}),
      pctLabel:ccFmtSignPct(retAt,2),pctAttr:(p.precoEntrada>0?pu(p.ticker,'BR','var',{base:p.precoEntrada,dec:2,pill:1}):''),isPos:retAt>=0, // v1634: selo segue o preço vivo, como na EUA
      finRes:plAb!=null?ccFmtSignMoney(plAb,'R$'):'',
      sparkline:ccSeries(p),
      kpis:[
       {label:'Qtd ações',value:ap?String(ap.qtd):'—'},
       {label:'Preço médio',value:'R$ '+fmt(p.precoEntrada)},
       {label:'Preço atual',labelHtml:tagSrc(cv.src,p.ticker,'BR'),html:'R$ '+fmt(pxAt),valAttr:pu(p.ticker,'BR','px',{cur:'R$'})},
       {label:'P&L aberto',value:ccFmtSignMoney(plAb,'R$'),tone:plAb!=null?(plAb>=0?'pos':'neg'):'neu'},
       {label:'P&L dia',value:plDia!=null?ccFmtSignMoney(plDia,'R$'):'—',tone:plDia!=null?(plDia>=0?'pos':'neg'):'neu'},
       {label:'P&L total',value:ccFmtSignMoney(plAb,'R$'),tone:plAb!=null?(plAb>=0?'pos':'neg'):'neu'},
       {label:'Valor investido',value:inv>0?'R$ '+fmt(inv,2):'—'},
       {label:'Valor mercado',value:vm>0?'R$ '+fmt(vm,2):'—'}
      ],
      extraHtml:'<p class="rtq-meta">Valor Justo: <b>'+(p.justo?'R$ '+fmt(p.justo):'—')+'</b> · Saúde <b>'+fmt(p.saude5,2)+'/5</b> · F-Score <b>'+(p.fscore!=null?p.fscore+'/9':'—')+'</b> · Score <b>'+fmt(p.scoreMensal,1)+'</b></p>',
      whyText:p.explicacao||p.motivo,actionsHtml:actsM
     });
    }
    return '<article class="rtq-card rtq-card-mensal"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(p.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-mensal">CARTEIRA MENSAL</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.empresa)+' · '+E(p.setor)+'</small></div></div><span class="rtq-pill '+(retAt>=0?'ativa':'stopada')+'">'+(retAt>=0?'+':'')+fmt(retAt,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada ('+E((p.entradaEm||'').slice(5,10).split('-').reverse().join('/'))+')</span><b>R$ '+fmt(p.precoEntrada)+'</b></div><div><span>Atual'+tagSrc(cv.src,p.ticker,'BR')+'</span><b'+pu(p.ticker,'BR','px',{cur:'R$'})+'>R$ '+fmt(pxAt)+'</b></div><div><span>Valor Justo</span><b>'+(p.justo?'R$ '+fmt(p.justo):'—')+'</b></div><div><span>Saúde · F-Score</span><b>'+fmt(p.saude5,2)+'/5 · '+p.fscore+'/9</b></div><div><span>Magic · Score</span><b>'+fmt(p.magicScore,0)+' · '+fmt(p.scoreMensal,1)+'</b></div><div><span>Posição</span><b>'+(ap?ap.qtd+' ações · R$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(p.explicacao||p.motivo)+'</div>'+
     '<div class="rtq-acts">'+actsM+'</div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Clique em "Atualizar / Rebalancear" acima para montar automaticamente a 1ª Carteira Mensal Quant (Top 12 da B3).</p>')+
   renderHistoricoTrocas(mens?.historico,'Histórico de trocas da Carteira Mensal','R$');
 }else if(sub==='us'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  const estado=root.DiarioAnalisesPlus?.estadoUS?.()||{},pos=us?.posicoes||[];
  const msgUS=estado.loading?'Consultando base americana…':estado.error?'Não foi possível atualizar a base americana. '+(pos.length?'Carteira anterior mantida. ':'')+'Tente Atualizar / Rebalancear.':estado.rows&&!pos.length?'Base recebida: '+estado.rows+' ativos; '+(estado.comPrecoPL===0?'faltam preço e P/L na base pública.':'nenhum atende aos critérios atuais.'):estado.reference?'Base de referência: '+String(estado.reference).slice(0,10)+' · '+estado.rows+' ativos consultados.':'Aguardando consulta à base americana.';
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const mediaSaude=pos.length?R(pos.reduce((s,p)=>s+(p.saude5||0),0)/pos.length,2):0;
  const capUs=capitalCarteira('us'),fx=dolarHoje(),sim=fx?simularAporte(pos,R(capUs.atual/fx,2),'igual',{fracao:true}):null;
  if(sim)sim.cur='US$';
  body='<section class="rtq-desk-banner rtq-desk-us"><div><span class="rtq-desk-tag rtq-tag-us">AÇÕES EUA · US$</span><strong>Carteira Americana Quant (Top 10 · Dólar · S&amp;P / Nasdaq)</strong></div><p>Seleção em dólar por Saúde Financeira (0–5), Piotroski F-Score e Magic Formula, com 1 classe por empresa (sem GOOG+GOOGL) e máx. 3 por setor.</p></section>'+
   '<div class="rtq-kpis">'+
   [['Mês referência',us?.mesRef||'—'],['Ações EUA',pos.length+' (pesos iguais)'],['Retorno (US$)',pos.length?(retTot>=0?'+':'')+fmt(retTot,2)+'%':'—'],['Saúde média',pos.length?fmt(mediaSaude,2)+' / 5':'—']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<p class="rtq-empty" role="status">'+E(msgUS)+'</p>'+renderCapitalCarteira('us',sim,false,fx?'Convertido a US$ '+fmt(fx,2)+' por dólar.':'Sem cotação do dólar agora: a quantidade de ações aparece quando ela chegar.')+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim?.porTicker.get(p.ticker),cv=cotVivo(p.ticker,p.precoAtual),pxAt=cv.px??p.precoAtual,retAt=p.precoEntrada>0&&pxAt>0?R(((pxAt/p.precoEntrada)-1)*100,2):(p.retornoPct||0);
    const cc=ccApi();
    const actsU='<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button>';
    if(cc){
     const qtd=ap?.qtd||0,inv=ap?.alocado||0,vm=qtd>0&&pxAt>0?R(qtd*pxAt,2):inv;
     const plAb=qtd>0&&p.precoEntrada>0&&pxAt>0?R((pxAt-p.precoEntrada)*qtd,2):null;
     const d1Pct=N(p.varDiaPct??p.d1),plDia=qtd>0&&pxAt>0&&d1Pct!==0?R(vm*(d1Pct/100),2):null;
     return cc.renderCard({
      modalidade:'us',cardClass:'rtq-card-us',
      logoHtml:logoTk(p.ticker,36),rank:idx+1,ticker:p.ticker,
      company:(p.empresa||p.ticker)+(p.setor?' · '+p.setor:''),
      subline:ap?(fmtQtd(ap.qtd)+' ações | US$ '+fmt(vm,2)):'Saúde '+fmt(p.saude5,2)+'/5'+(p.fscore!=null?' · F-Score '+p.fscore+'/9':''),
      categoryHtml:'<span class="rtq-desk-tag rtq-tag-us">CARTEIRA EUA</span>',
      badgesHtml:seloCarteiraReal(p.ticker,realMap,'US$'),
      priceHtml:'US$ '+fmt(pxAt),priceAttr:pu(p.ticker,'US','px',{cur:'US$'}),
      pctLabel:ccFmtSignPct(retAt,2),pctAttr:(p.precoEntrada>0?pu(p.ticker,'US','var',{base:p.precoEntrada,dec:2,pill:1}):''),isPos:retAt>=0,
      finRes:plAb!=null?ccFmtSignMoney(plAb,'US$'):'',
      sparkline:ccSeries(p),
      kpis:[
       {label:'Qtd ações',value:ap?fmtQtd(ap.qtd):'—'},
       {label:'Preço médio',value:'US$ '+fmt(p.precoEntrada)},
       {label:'Preço atual',labelHtml:tagSrc(cv.src,p.ticker,'US'),html:'US$ '+fmt(pxAt),valAttr:pu(p.ticker,'US','px',{cur:'US$'})},
       {label:'P&L aberto',value:ccFmtSignMoney(plAb,'US$'),tone:plAb!=null?(plAb>=0?'pos':'neg'):'neu'},
       {label:'P&L dia',value:plDia!=null?ccFmtSignMoney(plDia,'US$'):'—',tone:plDia!=null?(plDia>=0?'pos':'neg'):'neu'},
       {label:'P&L total',value:ccFmtSignMoney(plAb,'US$'),tone:plAb!=null?(plAb>=0?'pos':'neg'):'neu'},
       {label:'Valor investido',value:inv>0?'US$ '+fmt(inv,2):'—'},
       {label:'Valor mercado',value:vm>0?'US$ '+fmt(vm,2):'—'}
      ],
      extraHtml:'<p class="rtq-meta">Valor Justo: <b>'+(p.justo?'US$ '+fmt(p.justo):'—')+'</b> · Saúde <b>'+fmt(p.saude5,2)+'/5</b> · F-Score <b>'+(p.fscore!=null?p.fscore+'/9':'—')+'</b> · Score <b>'+fmt(p.scoreMensal,1)+'</b></p>',
      whyText:p.explicacao||p.motivo,actionsHtml:actsU
     });
    }
    return '<article class="rtq-card rtq-card-us"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(p.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-us">AÇÕES EUA</span> '+seloCarteiraReal(p.ticker,realMap,'US$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.empresa)+' · '+E(p.setor)+'</small></div></div><span class="rtq-pill '+(retAt>=0?'ativa':'stopada')+'"'+(p.precoEntrada>0?pu(p.ticker,'US','var',{base:p.precoEntrada,dec:2,pill:1}):'')+'>'+(retAt>=0?'+':'')+fmt(retAt,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Entrada</span><b>US$ '+fmt(p.precoEntrada)+'</b></div><div><span>Atual'+tagSrc(cv.src,p.ticker,'US')+'</span><b'+pu(p.ticker,'US','px',{cur:'US$'})+'>US$ '+fmt(pxAt)+'</b></div><div><span>Valor Justo</span><b>'+(p.justo?'US$ '+fmt(p.justo):'—')+'</b></div><div><span>Saúde · F-Score</span><b>'+fmt(p.saude5,2)+'/5 · '+p.fscore+'/9</b></div><div><span>Magic · Score</span><b>'+fmt(p.magicScore,0)+' · '+fmt(p.scoreMensal,1)+'</b></div><div><span>Posição</span><b>'+(ap?fmtQtd(ap.qtd)+' ações · US$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(p.explicacao||p.motivo)+'</div>'+
     '<div class="rtq-acts">'+actsU+'</div></article>';
   }).join('')+'</div>'
    :'');
 }else if(sub==='fiis'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  const pos=fiis?.posicoes||[];
  const retTot=pos.length?R(pos.reduce((s,p)=>s+(p.retornoPct||0),0)/pos.length,2):0;
  const capFi=capitalCarteira('fiis'),sim=simularAporte(pos,capFi.atual,'igual');
  body='<section class="rtq-desk-banner rtq-desk-fiis"><div><span class="rtq-desk-tag rtq-tag-fiis">CARTEIRA FIIs</span><strong>Fundos Imobiliários Quant (Top 8 · Renda Mensal Isenta)</strong></div><p>Equilíbrio automático entre Tijolo e Papel (máx. 2 por segmento), P/VP entre 0,62× e 1,12×, DY saudável (7%–17%) e spread positivo sobre NTN-B.</p></section>'+
   '<div class="rtq-kpis">'+
   [['FIIs selecionados',pos.length+' (Tijolo + Papel)'],['DY médio 12m',fmt(fiis?.dyMedio||0,2)+'% a.a.'],['Renda mensal est.','~'+fmt((fiis?.dyMedio||0)/12,2)+'%/mês'],['P/VP médio',fmt(fiis?.pvpMedio||0,2)+'x'],['Var. cota',(retTot>=0?'+':'')+fmt(retTot,2)+'%']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderCapitalCarteira('fiis',sim,true)+
   (pos.length?'<div class="rtq-grid">'+pos.map((p,idx)=>{
    const ap=sim.porTicker.get(p.ticker),cv=cotVivo(p.ticker,p.precoAtual),pxAt=cv.px??p.precoAtual;
    const cc=ccApi();
    const actsF='<button type="button" class="btn s" data-ap-fiiabrir="'+E(p.ticker)+'">Ficha FII</button><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(p.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button>';
    if(cc){
     const qtd=ap?.qtd||0,inv=ap?.alocado||0,vm=qtd>0&&pxAt>0?R(qtd*pxAt,2):inv;
     const resFin=qtd>0&&p.precoEntrada>0&&pxAt>0?R((pxAt-p.precoEntrada)*qtd,2):null;
     const retCota=p.precoEntrada>0&&pxAt>0?R(((pxAt/p.precoEntrada)-1)*100,2):(p.retornoPct||0);
     const divRec=ap?.rendaMensal>0?R(ap.rendaMensal*12,2):null;
     return cc.renderCard({
      modalidade:'fiis',cardClass:'rtq-card-fiis',
      logoHtml:logoTk(p.ticker,36),rank:idx+1,ticker:p.ticker,
      company:p.segmento||p.tipo||'Fundo Imobiliário',
      subline:ap?(ap.qtd+' cotas | R$ '+fmt(vm,2)):'P/VP '+fmt(p.pvp,2)+'x · DY '+fmt(p.dy,1)+'%',
      categoryHtml:'<span class="rtq-desk-tag rtq-tag-fiis">FII · '+E(p.tipo)+'</span>',
      badgesHtml:seloCarteiraReal(p.ticker,realMap,'R$'),
      priceHtml:'R$ '+fmt(pxAt),priceAttr:pu(p.ticker,'BR','px',{cur:'R$'}),
      pctLabel:'DY '+fmt(p.dy,1)+'%',isPos:true,
      finRes:ap&&ap.rendaMensal>0?('~R$ '+fmt(ap.rendaMensal,2)+'/mês'):(retCota?ccFmtSignPct(retCota,2):''),
      sparkline:ccSeries(p),
      kpis:[
       {label:'Qtd cotas',value:ap?String(ap.qtd):'—'},
       {label:'Preço médio',value:'R$ '+fmt(p.precoEntrada)},
       {label:'Cotação atual',labelHtml:tagSrc(cv.src,p.ticker,'BR'),html:'R$ '+fmt(pxAt),valAttr:pu(p.ticker,'BR','px',{cur:'R$'})},
       {label:'Valor investido',value:inv>0?'R$ '+fmt(inv,2):'—'},
       {label:'Resultado fin.',value:ccFmtSignMoney(resFin,'R$'),tone:resFin!=null?(resFin>=0?'pos':'neg'):'neu'},
       {label:'Dividendos (12m est.)',value:divRec!=null?'R$ '+fmt(divRec,2):'—',tone:'pos'},
       {label:'Dividend Yield',value:fmt(p.dy,1)+'%',tone:'pos'},
       {label:'Rend. mensal',value:ap&&ap.rendaMensal>0?'R$ '+fmt(ap.rendaMensal,2):'~'+fmt(p.dyMensal,2)+'%',tone:'pos'}
      ],
      extraHtml:'<p class="rtq-meta">P/VP: <b>'+fmt(p.pvp,2)+'x</b> · Spread NTN-B: <b>'+(p.spread!=null?(p.spread>=0?'+':'')+fmt(p.spread,2)+'pp':'—')+'</b> · Vacância: <b>'+(p.vacancia!=null?fmt(p.vacancia,1)+'%':'—')+'</b></p>',
      whyText:p.explicacao,actionsHtml:actsF
     });
    }
    return '<article class="rtq-card rtq-card-fiis"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(p.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-fiis">FII · '+E(p.tipo)+'</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>#'+(idx+1)+' '+E(p.ticker)+'</b> <small>'+E(p.segmento)+'</small></div></div><span class="rtq-pill ativa">DY '+fmt(p.dy,1)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Cota ent. / atual'+tagSrc(cv.src,p.ticker,'BR')+'</span><b>R$ '+fmt(p.precoEntrada)+' / <span'+pu(p.ticker,'BR','px')+'>'+fmt(pxAt)+'</span></b></div><div><span>P/VP</span><b>'+fmt(p.pvp,2)+'x</b></div><div><span>Renda/mês est.</span><b>'+(ap&&ap.rendaMensal>0?'R$ '+fmt(ap.rendaMensal,2):'~'+fmt(p.dyMensal,2)+'%')+'</b></div><div><span>Spread NTN-B</span><b>'+(p.spread!=null?(p.spread>=0?'+':'')+fmt(p.spread,2)+'pp':'—')+'</b></div><div><span>Vacância</span><b>'+(p.vacancia!=null?fmt(p.vacancia,1)+'%':'—')+'</b></div><div><span>Posição</span><b>'+(ap?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'—')+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhido:</b> '+E(p.explicacao)+'</div>'+
     '<div class="rtq-acts">'+actsF+'</div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Carregando base de Fundos Imobiliários da B3… Clique em "Atualizar / Rebalancear" se precisar.</p>');
 }else if(sub==='etfs'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  const pos=etfs?.posicoes||[];
  const capEt=capitalCarteira('etfs'),sim=simularAporte(pos,capEt.atual,'peso');
  body='<section class="rtq-desk-banner rtq-desk-etfs"><div><span class="rtq-desk-tag rtq-tag-etfs">CARTEIRA ETFs · ALL WEATHER</span><strong>Alocação Macro por Regime ('+E(etfs?.regimeRotulo||'Neutro / Seletivo')+')</strong></div><p>Combina EUA/Global (dólar), Brasil, Renda Fixa IPCA+ e Ouro com pesos ajustados automaticamente ao regime de mercado (Dalio / Markowitz).</p></section>'+
   '<div class="rtq-kpis">'+
   [['ETFs na carteira',pos.length+' (100% alocado)'],['Regime ativo',etfs?.regimeRotulo||'Neutro'],['Retorno ponderado',(etfs?.retornoPct>=0?'+':'')+fmt(etfs?.retornoPct||0,2)+'%'],['Rebalanceamento','Dinâmico por regime']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderCapitalCarteira('etfs',sim,false)+
   (pos.length?'<div class="rtq-grid">'+pos.map(p=>{
    const ap=sim.porTicker.get(p.ticker),cv=cotVivo(p.ticker,p.precoAtual),pxAt=cv.px??p.precoAtual;
    const cc=ccApi();
    const actsE='<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(p.ticker)+'">Terminal</button><button type="button" class="btn s" data-ap-etf-conselho="'+E(p.ticker)+'">Dalio &amp; Markowitz</button>';
    if(cc){
     return cc.renderCard({
      modalidade:'etfs',cardClass:'rtq-card-etfs',
      logoHtml:logoTk(p.ticker,36),ticker:p.ticker,company:p.nome+' · '+p.cat,
      subline:ap?(ap.qtd?ap.qtd+' cotas | R$ '+fmt(ap.alocado,2):'Alvo R$ '+fmt(ap.alvo,2)):'Peso alvo '+p.pesoPct+'%',
      categoryHtml:'<span class="rtq-desk-tag rtq-tag-etfs">ETF · '+p.pesoPct+'%</span>',
      badgesHtml:seloCarteiraReal(p.ticker,realMap,'R$'),
      priceHtml:pxAt?'R$ '+fmt(pxAt):'—',priceAttr:pxAt?pu(p.ticker,'BR','px',{cur:'R$'}):'',
      pctLabel:ccFmtSignPct(p.retornoPct||0,2),isPos:(p.retornoPct||0)>=0,
      sparkline:ccSeries(p),
      kpis:[
       {label:'Peso alvo',value:p.pesoPct+'%'},
       {label:'Cotação',labelHtml:tagSrc(cv.src,p.ticker,'BR'),html:pxAt?'R$ '+fmt(pxAt):'—',valAttr:pxAt?pu(p.ticker,'BR','px',{cur:'R$'}):''},
       {label:'Posição',value:ap?(ap.qtd?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'Alvo R$ '+fmt(ap.alvo,0)):'—'},
       {label:'Taxa · Quadrante',value:p.tx+' · '+p.quad}
      ],
      whyText:p.explicacao,actionsHtml:actsE
     });
    }
    return '<article class="rtq-card rtq-card-etfs"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(p.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-etfs">ETF · '+p.pesoPct+'%</span> '+seloCarteiraReal(p.ticker,realMap,'R$')+' <b>'+E(p.ticker)+'</b> <small>'+E(p.nome)+' · '+E(p.cat)+'</small></div></div><span class="rtq-pill '+(p.retornoPct>=0?'ativa':'stopada')+'">'+(p.retornoPct>=0?'+':'')+fmt(p.retornoPct,2)+'%</span></div>'+
     '<div class="rtq-kv"><div><span>Peso alvo</span><b>'+p.pesoPct+'%</b></div><div><span>Cotação'+tagSrc(cv.src,p.ticker,'BR')+'</span><b'+(pxAt?pu(p.ticker,'BR','px',{cur:'R$'}):'')+'>'+(pxAt?'R$ '+fmt(pxAt):'—')+'</b></div><div><span>Posição</span><b>'+(ap?(ap.qtd?ap.qtd+' cotas · R$ '+fmt(ap.alocado,0):'Alvo R$ '+fmt(ap.alvo,0)):'—')+'</b></div><div><span>Taxa · Quadrante</span><b>'+E(p.tx)+' · '+E(p.quad)+'</b></div></div>'+
     '<div class="rtq-why"><b>Por que foi escolhido:</b> '+E(p.explicacao)+'</div>'+
     '<div class="rtq-acts">'+actsE+'</div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Clique em "Atualizar / Rebalancear" para montar a carteira All Weather de ETFs.</p>');
 }else if(sub==='opcoes'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  const atv=ops.filter(o=>o.status==='ativa'),enc=ops.filter(o=>o.status==='encerrada');
  const retM=ops.length?R(ops.reduce((s,o)=>s+(o.retornoPct||0),0)/ops.length,1):0;
  const nProf=ops.filter(o=>String(o.fonte||'').startsWith('Profit')).length;
  const ctxAvOp=contextoMotor('opcoes');
  const capCfg=getCapitalOp();
  const curvaOp=curvaCapital(opcoesEncerradas(ops),capCfg.opcoes.capital,capCfg.opcoes.riscoPct,'opcoes');
  const dimOp=dimensionarOpcoes(atv,capCfg.opcoes,curvaOp.capitalFinal);
  const opgCob=(typeof root.OPG!=='undefined'&&Array.isArray(root.OPG.rows)?root.OPG.rows:[]).filter(r=>r&&Array.isArray(r.series)&&r.series.some(x=>N(x.n)>0));
  const cobHtml='<p class="rtq-meta">Grade de opções do Profit: '+(opgCob.length?'<b>'+opgCob.length+' empresas</b> com séries negociadas hoje. A ponte cobre as 24 mais líquidas e as demais do Research que tiverem negócios.':'aguardando a ponte do Profit enviar a grade; enquanto isso as travas usam prêmio estimado por modelo.')+'</p>';
  body='<section class="rtq-desk-banner rtq-desk-opcoes"><div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · RISCO DEFINIDO</span><strong>Radar &amp; Carteira de Opções de Risco Definido (Grade do seu Profit)</strong></div><p>Travas com débito, travas com crédito, borboletas, condores de ferro e strangle comprado antes do balanço. Puxa strikes, códigos e prêmios reais (Bid/Ask) da ponte do Profit quando conectada; sem ela, o prêmio é teórico (Black-Scholes). Toda venda tem uma compra que limita a perda: zero venda descoberta.</p><div class="rtq-hacts" style="margin-top:8px"><button type="button" class="btn s" data-rtq-profit-opc="1">Puxar Grade do Profit</button><button type="button" class="btn s" data-an-sub="opcoes">Abrir Grade ao Vivo</button></div></section>'+
   '<div class="rtq-kpis">'+
   [['Estruturas ativas',atv.length],['Com grade Profit',nProf+' / '+ops.length],['Retorno médio',(retM>=0?'+':'')+fmt(retM,1)+'%'],['Regra de risco','100% risco definido']].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   renderPainelCapital('opcoes',capCfg,dimOp,curvaOp,cobHtml)+
   renderResumoEstrategiasOpc(ops)+
   (ops.length?'<div class="rtq-grid">'+ops.slice(0,24).map(o=>{
    const isProf=String(o.fonte||'').startsWith('Profit');
    if(Array.isArray(o.pernas)&&o.pernas.length)return cardEstruturaOpc(o,{logoTk,realMap,dimOp,ctxAvOp,isProf});
    const tpTrava=o.direcao==='baixa'||/put/i.test(String(o.estrutura||''))?'P':'C';
    const cc=ccApi();
    const vencBr=String(o.vencimento||'').split('-').reverse().join('/');
    const actsOT='<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(o.ticker)+'" data-rtq-tipo="opcoes">Avaliar c/ Áurea</button><button type="button" class="btn s" data-rtq-diario-op="'+E(o.id)+'" title="Abrir no seu Diário (Trades) pré-preenchido">✍ Diário</button><button type="button" class="btn s" data-rtq-tg-op="'+E(o.id)+'">✈ Telegram</button>';
    const extraOT=(o.codCompra&&o.codVenda?'<p class="rtq-meta">Contratos Profit: <b>'+E(o.codCompra)+'</b> (Compra) / <b>'+E(o.codVenda)+'</b> (Venda) · '+E(o.fonte)+'</p>':'<p class="rtq-meta">'+E(o.tese)+' · '+E(o.fonte||'Estimativa')+'</p>')+
     (o.status==='ativa'&&dimOp.porId.has(o.id)?(d=>'<p class="rtq-meta rtq-dim">💼 Pelo capital: '+(d.lotes?'<b>'+d.lotes+' lote'+(d.lotes>1?'s':'')+' ('+d.qtd+' opções)</b> · débito total R$ '+fmt(d.alocado,2)+' · ganho máx. R$ '+fmt(d.ganhoMax,2):E(d.motivo))+'</p>')(dimOp.porId.get(o.id)):'')+
     (o.status==='ativa'?avisosMesaHtml(avisosMesaCard(o,'opcoes',ctxAvOp)):'');
    if(cc){
     return cc.renderCard({
      modalidade:'opcoes',cardClass:'rtq-card-opcoes',
      logoHtml:logoTk(o.ticker,36),ticker:o.ticker,company:o.estrutura,
      subline:'Venc. '+vencBr+(o.criadaEm?' · Ent. '+fmtDataCurta(o.criadaEm):''),
      categoryHtml:'<span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · '+(isProf?'PROFIT':'ESTIMATIVA')+'</span>',
      badgesHtml:badgeOpc(tpTrava)+' '+seloCarteiraReal(o.ticker,realMap,'R$'),
      price:'R$ '+fmt(o.spotAtual),pctLabel:ccFmtSignPct(o.retornoPct||0,1),isPos:(o.retornoPct||0)>=0,
      finRes:'Débito R$ '+fmt(o.riscoMax),finResTone:'neu',
      sparkline:ccSeries(o),
      kpis:[
       {label:'Tipo',value:o.estrutura||'Trava'},
       {label:'Strike (C / V)',value:fmt(o.strikeCompra)+' / '+fmt(o.strikeVenda)},
       {label:'Vencimento',value:vencBr},
       {label:'Prêmio (Débito)',value:'R$ '+fmt(o.riscoMax)},
       {label:'Débito / Crédito',value:'Débito'},
       {label:'Risco máx.',value:'R$ '+fmt(o.riscoMax),tone:'neg'},
       {label:'Ganho máx.',value:'R$ '+fmt(o.ganhoMax),tone:'pos'},
       {label:'Breakeven',value:'R$ '+fmt(o.breakeven)},
       {label:'Payoff'+(o.ivCompra?' · IV':''),value:fmt(o.payoff,2)+'×'+(o.ivCompra?' · '+fmt(o.ivCompra,0)+'%':''),tone:'pos'}
      ],
      extraHtml:extraOT,whyText:o.explicacao||o.tese,actionsHtml:actsOT
     });
    }
    return '<article class="rtq-card rtq-card-opcoes"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(o.ticker,30)+'<div><span class="rtq-desk-tag rtq-tag-opcoes">OPÇÕES · '+(isProf?'PROFIT':'ESTIMATIVA')+'</span> '+badgeOpc(tpTrava)+' '+seloCarteiraReal(o.ticker,realMap,'R$')+' <b>'+E(o.ticker)+'</b> <small>'+E(o.estrutura)+' · Venc. '+E(vencBr)+(o.criadaEm?' · Ent. '+E(fmtDataCurta(o.criadaEm)):'')+'</small></div></div><span class="rtq-pill '+(o.retornoPct>=0?'ativa':'stopada')+'">'+(o.retornoPct>=0?'+':'')+fmt(o.retornoPct,1)+'%</span></div>'+
     extraOT+'<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(o.explicacao||o.tese)+'</div><div class="rtq-acts">'+actsOT+'</div></article>';
   }).join('')+'</div>'
    :'<p class="rtq-empty">Nenhuma estrutura de opções simulada ainda. Clique em "Puxar Grade do Profit" ou "Atualizar / Rebalancear".</p>')+
   renderSinaisOpcoes()+
   renderHistoricoTrocas(enc.map(o=>({ticker:o.ticker,precoEntrada:N(o.debito)>0?o.debito:(N(o.credito)||o.debito),precoSaida:o.spotAtual,retornoPct:o.retornoPct,motivoSaida:o.motivoEncerramento&&o.motivoEncerramento!=='vencimento'?'Saída após o balanço':'Vencimento '+o.vencimento})),'Histórico de opções encerradas','R$');
 }else if(sub==='dt'){
  body=renderDayTrade1604(daMesa);
 }else if(sub==='tec'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  const tecsAbertas=tecs.filter(t=>t&&t.status==='ativa');
  const ctxAvSw=contextoMotor('swing');
  const capCfgSw=getCapitalOp();
  const curvaSw=curvaCapital(swingEncerradas(tecs,fwds),capCfgSw.swing.capital,capCfgSw.swing.riscoPct,'swing');
  const dimSw=dimensionarSwing(tecsAbertas,capCfgSw.swing,curvaSw.capitalFinal);
  const tecsForaPregao=tecsAbertas.filter(t=>foiCriadaForaDoPregao(t.criadaEm,t.market||'BR'));
  const encSw=[...fwds.filter(f=>f.status==='encerrada')];
  const encIds=new Set(encSw.map(f=>f.teseId));
  for(const t of tecs){
   if(t&&t.status!=='ativa'&&!encIds.has(t.id)){
    encSw.push({ticker:t.ticker,entrada:t.originais?.entrada,saida:t.cotacaoAtual,resultadoR:t.resultadoR,motivo:t.motivoEncerramento||t.status});
   }
  }
  const obsList=lsGet(K.OBS,[]).filter(daMesa);
  const janBr=janelaExecucaoAberta('BR'),corteBr=janelaCorteBr();
  const janBadge=janBr
   ?'<span class="rtq-pill ativa" style="margin-left:auto">🟢 Execução BR aberta até '+E(corteBr)+'</span>'
   :'<span class="rtq-pill" style="margin-left:auto;background:rgba(245,158,11,.15);color:var(--gf-amb-tx,#fbbf24);border:1px solid rgba(245,158,11,.35)">⏸ Fora do pregão · Execução BR até '+E(corteBr)+' · Cripto 24/7</span>';
  const limparForaBtn=tecsForaPregao.length
   ?'<div class="rtq-hacts" style="margin-top:8px"><button type="button" class="btn s" data-rtq-limpar-fora="1" style="border-color:rgba(245,158,11,.45);color:var(--gf-amb-tx,#fbbf24)">Limpar '+tecsForaPregao.length+' entrada'+(tecsForaPregao.length>1?'s':'')+' antiga'+(tecsForaPregao.length>1?'s':'')+' fora do pregão</button></div>'
   :'';
  const obsHtml='<section class="rtq-desk-banner" style="margin-top:14px;border-color:rgba(56,189,248,.35);background:linear-gradient(135deg,rgba(14,165,233,.10),rgb(var(--gf-nv3,15 23 42)/0.45))"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="rtq-desk-tag" style="background:rgba(56,189,248,.18);color:var(--gf-tx,#38bdf8);border:1px solid rgba(56,189,248,.35)">🎯 PULLBACKS ARMADOS · AGUARDANDO GATILHO</span><strong>Correções prontas para entrada · '+obsList.filter(o=>o.dir!=='sell').length+' de compra · '+obsList.filter(o=>o.dir==='sell').length+' de venda</strong></div><p><b>Compra:</b> entra quando o preço romper a máxima do candle anterior. <b>Venda:</b> entra quando o preço perder a mínima do candle anterior. Nos dois casos, sem esperar o fechamento e só dentro da janela de execução (até '+E(corteBr)+' na B3). Se o preço passar do extremo da correção antes, o setup é descartado; se passar do gatilho e o alvo não pagar mais 2 vezes o risco, a entrada é atrasada e não é feita. A cada candle novo da correção, o gatilho passa para o novo candle.</p></section>'+
   (obsList.length?'<div class="rtq-grid">'+obsList.slice(0,18).map(o=>{
    const cur=CURR[o.market]||'R$';
    const cv=cotVivo(o.ticker,o.precoAtual),pxAt=cv.px??o.precoAtual;
    const gat=o.gatilho??o.rompimento;
    const dist=pxAt>0&&gat>0?R(((gat/pxAt)-1)*100,1):o.distRompPct;
    const ehPb=o.tipoSetup==='pullback',vd=o.dir==='sell';
    return '<article class="rtq-card" style="border-color:rgba(56,189,248,.28)"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(o.ticker,30)+'<div><span class="rtq-desk-tag" style="background:rgba(56,189,248,.16);color:var(--gf-tx,#38bdf8)">'+(ehPb?(vd?'PULLBACK · VENDA':'PULLBACK · COMPRA'):'RADAR')+' · '+E(o.market||'BR')+'</span> '+seloCarteiraReal(o.ticker,realMap,cur)+' <b>'+E(o.ticker)+'</b> <small>'+(o.empresa&&o.empresa!==o.ticker?E(o.empresa)+' · ':'')+(ehPb?o.barrasCorrecao+(vd?' candles de repique':' candles de correção'):'Saúde '+fmt(o.saude5,1)+'/5')+'</small></div></div><span class="rtq-pill" style="background:rgba(56,189,248,.16);color:#38bdf8">'+((vd?dist<0:dist>0)?(dist>0?'+':'')+fmt(dist,1)+'% p/ gatilho':'No gatilho!')+'</span></div>'+
     '<div class="rtq-kv"><div><span>Atual'+tagSrc(cv.src,o.ticker,o.market)+'</span><b'+pu(o.ticker,o.market,'px',{cur})+'>'+cur+' '+fmt(pxAt)+'</b></div><div><span>'+(vd?'Gatilho (mín. candle)':'Gatilho (máx. candle)')+'</span><b>'+cur+' '+fmt(gat)+'</b></div><div><span>'+(vd?'Stop (topo repique)':'Stop (fundo correção)')+'</span><b>'+cur+' '+fmt(o.stop)+(o.riscoPct!=null?' <small style="font-size:10.5px;color:#f87171">'+(vd?'+':'−')+fmt(o.riscoPct,1)+'%</small>':'')+'</b></div><div><span>Alvo 1 / 2</span><b>'+cur+' '+fmt(o.alvo1)+' / '+fmt(o.alvo2)+'</b></div><div><span>Ganho / risco</span><b>'+fmt(o.rr,2)+' vezes</b></div><div><span>'+(ehPb?'Retração · MM20':'MM200 · RSI')+'</span><b>'+(ehPb?fmt(o.retracaoPct,1)+'% · '+fmt(o.mm20):(o.mm200!=null?((o.mm200>=0?'+':'')+fmt(o.mm200,1)+'%'):'—')+(o.rsi!=null?' · '+fmt(o.rsi,0):''))+'</b></div></div>'+
     (ehPb&&o.candleRef?'<p class="rtq-meta" style="margin:6px 0 0">Candle de referência ('+E(o.candleRef.t?new Date(o.candleRef.t).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'último fechado')+'): máx. '+fmt(o.candleRef.h)+' · mín. '+fmt(o.candleRef.l)+' · fech. '+fmt(o.candleRef.c)+'</p>':'')+
     '<div class="rtq-why"><b>Plano:</b> '+E(o.explicacao||(vd?'Aguardar a perda da mínima do candle anterior durante o pregão.':'Aguardar o rompimento da máxima do candle anterior durante o pregão.'))+'</div>'+
     (ehPb&&(o.confluencias||[]).length?'<p class="rtq-meta">'+(o.confluencias||[]).map(E).join(' · ')+'</p>':'')+
     '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(o.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(o.ticker)+'" data-rtq-tipo="tecnica">Parecer Áurea</button><button type="button" class="btn s" data-rtq-tg-obs="'+E(o.id)+'">✈ Telegram</button></div></article>';
   }).join('')+'</div>':'<p class="rtq-empty">Nenhum pullback armado agora. A busca roda sobre os ativos em tendência de alta; quando algum corrigir até a MM20 ou à zona de 38,2–61,8% do impulso, aparece aqui com o gatilho.</p>');
  const renderCardSw=t=>{
   const o=t.originais||{},cur=CURR[t.market]||'R$';
   const cv=cotVivo(t.ticker,t.cotacaoAtual),pxAt=cv.px??t.cotacaoAtual;
   const varPct=o.entrada>0&&pxAt>0?R(((pxAt/o.entrada)-1)*100*(t.dir==='sell'?-1:1),2):null;
   const diasAb=diasEmAberto(t.criadaEm);
   const foraLegacy=foiCriadaForaDoPregao(t.criadaEm,t.market||'BR');
   const avSw=avisosMesaHtml(avisosMesaCard({...t,saude5:t.saude5,mm200:t.mm200},'swing',ctxAvSw));
   const why=t.explicacao||('Setup '+t.estrategia+' confirmado com confluências: '+((t.confluencias||[]).join(', ')||'estrutura de tendência')+' e retorno de '+fmt(o.rr)+' vezes o risco.');
   const cc=ccApi();
   const dCap=dimSw.porId.get(t.id);
   const actsSw='<button type="button" class="btn s" data-dt815="foco" data-tk="'+E(t.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="tecnica">Áurea</button><button type="button" class="btn s" data-rtq-diario-sw="'+E(t.id)+'" title="Abrir no seu Diário (Trades) pré-preenchido">✍ Diário</button><button type="button" class="btn s" data-rtq-tg-sw="'+E(t.id)+'">✈ Telegram</button><button type="button" class="btn s" data-rtq-fechar-sw="'+E(t.id)+'">✓ Encerrar</button><button type="button" class="btn s" data-rtq-del-sw="'+E(t.id)+'" title="Remover entrada da lista">✕</button>';
   const extraSw='<p class="rtq-meta" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span>🔒 Entrada travada: <b>'+E(fmtDataCurta(t.criadaEm)||'—')+'</b> a <b>'+cur+' '+fmt(o.entrada)+'</b> · '+diasAb+'d em aberto</span>'+(foraLegacy?'<span style="padding:1px 6px;border-radius:999px;font-size:10.5px;background:rgba(245,158,11,.15);color:var(--gf-amb-tx,#fbbf24);border:1px solid rgba(245,158,11,.35)">⚠ Criada fora do pregão (legada)</span>':'')+'</p>'+avSw+
    (dCap?'<p class="rtq-meta rtq-dim">💼 Pelo capital: '+(dCap.qtd?'<b>'+dCap.qtd+' ações</b> · R$ '+fmt(dCap.alocado,2)+' · risco R$ '+fmt(dCap.risco,2)+' ('+fmt(dCap.riscoPct,2)+'%)'+(dCap.limitante!=='risco'?' · limitado pelo '+E(dCap.limitante):''):E(dCap.motivo))+'</p>':'');
   if(cc){
    const riscoStopPct=o.entrada>0&&o.stop>0?R(Math.abs((o.stop-o.entrada)/o.entrada)*100,1):null;
    const resFinSw=dCap?.qtd&&o.entrada>0&&pxAt>0?R((pxAt-o.entrada)*dCap.qtd*(t.dir==='sell'?-1:1),2):null;
    return cc.renderCard({
     modalidade:'swing',cardClass:'rtq-card-swing',
     logoHtml:logoTk(String(t.ticker).replace(/USDT$/,''),36),ticker:t.ticker,
     company:(t.tf||'')+' · '+(t.estrategia||'')+(t.dir==='sell'?' de venda':''),
     subline:dCap?.qtd?(dCap.qtd+' ações | R$ '+fmt(dCap.alocado,2)):'Em aberto · '+diasAb+'d',
     categoryHtml:'<span class="rtq-desk-tag rtq-tag-swing">SWING · '+(t.dir==='sell'?'VENDA · ':'')+E(t.market||'BR')+'</span>',
     badgesHtml:seloCarteiraReal(t.ticker,realMap,cur),
     priceHtml:cur+' '+fmt(pxAt),priceAttr:pu(t.ticker,t.market,'px',{cur}),
     pctLabel:varPct!=null?ccFmtSignPct(varPct,1):('Aberto · '+diasAb+'d'),
     pctAttr:varPct!=null?pu(t.ticker,t.market,'var',{base:o.entrada,sinal:t.dir==='sell'?-1:1}):'',
     isPos:(varPct??0)>=0,
     finRes:resFinSw!=null?ccFmtSignMoney(resFinSw,cur):'',
     sparkline:ccSeries(t),
     kpis:[
      {label:'Entrada',value:cur+' '+fmt(o.entrada)},
      {label:'Atual',labelHtml:tagSrc(cv.src,t.ticker,t.market),html:cur+' '+fmt(pxAt),valAttr:pu(t.ticker,t.market,'px',{cur})},
      {label:'Gatilho',value:cur+' '+fmt(o.gatilho??o.entrada),tone:'accent'},
      {label:'Stop',value:cur+' '+fmt(o.stop),tone:'neg'},
      {label:'Alvo 1 / 2',value:cur+' '+fmt(o.alvos?.[0])+(o.alvos?.[1]?' / '+fmt(o.alvos[1]):''),tone:'pos'},
      {label:'Retorno/risco',value:fmt(o.rr,2)+'× · Nota '+fmt(o.nota,1)},
      {label:'Risco p/ stop',value:riscoStopPct!=null?('−'+fmt(riscoStopPct,1)+'%'):'—',tone:'neg'},
      {label:'Resultado',value:varPct!=null?ccFmtSignPct(varPct,1):'Em aberto',tone:varPct!=null?(varPct>=0?'pos':'neg'):'neu'}
     ],
     extraHtml:extraSw,whyText:why,actionsHtml:actsSw
    });
   }
   return '<article class="rtq-card rtq-card-swing"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(String(t.ticker).replace(/USDT$/,''),30)+'<div><span class="rtq-desk-tag rtq-tag-swing">SWING · '+(t.dir==='sell'?'VENDA · ':'')+E(t.market||'BR')+'</span> '+seloCarteiraReal(t.ticker,realMap,cur)+' <b>'+E(t.ticker)+'</b> <small>'+E(t.tf)+' · '+E(t.estrategia)+(t.dir==='sell'?' de venda':'')+'</small></div></div><span class="rtq-pill ativa">Em aberto · '+diasAb+'d</span></div>'+
    extraSw+'<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(why)+'</div><div class="rtq-acts">'+actsSw+'</div></article>';
  };
  const swBr=tecsAbertas.filter(t=>(t.market||'BR')==='BR');
  const swExt=tecsAbertas.filter(t=>(t.market||'BR')!=='BR');
  const swAbertasHtml=tecsAbertas.length
   ?(swExt.length
     ?(swBr.length?'<h4 style="margin:12px 0 8px;font-size:13px;color:var(--tx)">🇧🇷 Swing Trade Brasil · B3 ('+swBr.length+')</h4><div class="rtq-grid">'+swBr.slice(0,30).map(renderCardSw).join('')+'</div>':'')+
      '<h4 style="margin:14px 0 8px;font-size:13px;color:var(--tx)">🌎 Swing Trade Exterior · EUA &amp; Cripto ('+swExt.length+')</h4><div class="rtq-grid">'+swExt.slice(0,30).map(renderCardSw).join('')+'</div>'
     :'<div class="rtq-grid">'+tecsAbertas.slice(0,40).map(renderCardSw).join('')+'</div>')
   :'<p class="rtq-empty">Nenhuma operação de Swing Trade em aberto no momento. Durante o pregão (até '+E(corteBr)+' na B3) a entrada abre quando um pullback armado rompe o gatilho; acompanhe a lista abaixo.</p>';
  body='<section class="rtq-desk-banner rtq-desk-swing"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="rtq-desk-tag rtq-tag-swing">SWING TRADE · BR · EUA · CRIPTO</span><strong>Operações em Aberto ('+tecsAbertas.length+' · Brasil '+swBr.length+' · Exterior '+swExt.length+') · Preço e Data de Entrada Travados</strong>'+janBadge+'</div><p>Entrada só por pullback, sem esperar o fechamento: compra quando o preço rompe a máxima do candle anterior; venda quando perde a mínima do candle anterior. Stop além do extremo da correção, alvo 1 no topo/fundo anterior e alvo 2 com pelo menos 2 vezes o risco. Preço e data de entrada ficam travados até Stop, Alvo ou Prazo. Entradas e saídas só disparam durante o pregão (até '+E(corteBr)+' na B3).</p>'+limparForaBtn+'</section>'+
   renderPainelCapital('swing',capCfgSw,dimSw,curvaSw)+
   swAbertasHtml+
   renderSetupsManuais(realMap,daMesa)+
   renderSinaisSwing(daMesa)+
   obsHtml+
   renderHistoricoTrocas(encSw,'Histórico de operações Swing Trade encerradas','R$');
 }else if(sub==='fund'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  body=funds.length?'<div class="rtq-grid">'+funds.slice(0,40).map(t=>{const cv=cotVivo(t.ticker,t.cotacaoAtual),pxAt=cv.px??t.cotacaoAtual;return '<article class="rtq-card"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(t.ticker,30)+'<div>'+seloCarteiraReal(t.ticker,realMap,'R$')+' <b>'+E(t.ticker)+'</b> <small>'+E(t.empresa)+' · '+E(t.setor)+'</small></div></div><span class="rtq-pill ativa">Margem '+fmt(t.margemSeguranca,1)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Preço inicial</span><b>R$ '+fmt(t.precoInicial)+'</b></div><div><span>Atual'+tagSrc(cv.src,t.ticker,'BR')+'</span><b'+pu(t.ticker,'BR','px',{cur:'R$'})+'>R$ '+fmt(pxAt)+'</b></div><div><span>Valor justo</span><b>R$ '+fmt(t.valorJusto)+'</b></div><div><span>ROE / P/L</span><b>'+fmt(t.fundamentos?.roe,1)+'% / '+fmt(t.fundamentos?.pl,1)+'</b></div></div>'+
   '<div class="rtq-why"><b>Por que foi escolhida:</b> '+E(t.premissas)+'</div><p class="rtq-meta">Riscos: '+E((t.riscos||[]).join(' · '))+'</p>'+
   (t.alertaDeterioracao?'<p class="rtq-warn">'+E(t.alertaDeterioracao)+'</p>':'')+
   '<div class="rtq-acts"><button type="button" class="btn s" data-fa-abrir="'+E(t.ticker)+'">Ficha</button><button type="button" class="btn s" data-rtq-aurea="'+E(t.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>';}).join('')+'</div>'
   :'<p class="rtq-empty">Nenhuma tese fundamentalista automática gerada ainda. Clique em "Atualizar / Rebalancear" para sincronizar.</p>';
 }else if(sub==='dupla'){
  const logoTk=(tk,sz=28)=>root.DiarioLogos?.html?.(tk,sz)||'';
  body=duplas.length?'<div class="rtq-grid">'+duplas.map(d=>'<article class="rtq-card"><div class="rtq-card-top"><div class="rtq-id-row">'+logoTk(d.ticker,30)+'<div><b>'+E(d.ticker)+'</b> <small>Dupla Confluência · '+E(d.market)+'</small></div></div><span class="rtq-pill ativa">Fund. '+fmt(d.notaFund,1)+' · Téc. '+fmt(d.notaTec,1)+'</span></div>'+
   '<div class="rtq-kv"><div><span>Entrada</span><b>'+fmt(d.entrada)+'</b></div><div><span>Stop</span><b>'+fmt(d.stop)+'</b></div><div><span>Alvo Téc.</span><b>'+fmt(d.alvo)+'</b></div><div><span>Valor Justo</span><b>'+fmt(d.valorJusto)+'</b></div></div>'+
   '<div class="rtq-acts"><button type="button" class="btn s" data-dt815="foco" data-tk="'+E(d.ticker)+'">Terminal</button><button type="button" class="btn s" data-rtq-aurea="'+E(d.ticker)+'" data-rtq-tipo="munger">Munger Crítico</button></div></article>').join('')+'</div>'
   :'<p class="rtq-empty">Nenhum ativo com Dupla Confluência confirmada no momento (exige aprovação simultânea em Qualidade/Valuation Fundamentalista + Setup Técnico confirmado).</p>';
 }else if(sub==='fwd'||sub==='cart'||sub==='rank'||sub==='mem'){
  const m=calcularMetricasForward(fwds),cs=carteirasVirtuais({incluirMesa:true}),rk=rankingEstrategias();
  body='<div class="rtq-kpis">'+
   [['Sinais prospectivos',m.total],['Em aberto',m.abertas],['Encerradas',m.encerradas],['Acerto',m.winRate!=null?fmt(m.winRate,1)+'%':'N/D'],['Expectativa',m.expectancyR!=null?fmt(m.expectancyR,3)+'× risco':'N/D'],['Profit Factor',m.profitFactor!=null?fmt(m.profitFactor,2):'N/D'],['Max Drawdown',fmt(m.maxDrawdownR,2)+'× risco'],['Memória descartes',mems.length]].map(([l,v])=>'<div class="rtq-kpi"><span>'+l+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   '<div class="rtq-grid" style="margin:12px 0">'+cs.map(c=>'<article class="rtq-card"><div class="rtq-card-top"><div><b>'+E(c.nome)+'</b><small>'+E(c.regra)+'</small></div><span class="rtq-pill ativa">'+(c.retornoPct>=0?'+':'')+fmt(c.retornoPct,2)+'%</span></div>'+
   '<div class="rtq-kv"><div><span>Capital virtual</span><b>R$ '+fmt(c.capitalAtual,0)+'</b></div><div><span>Posições</span><b>'+c.posicoesAbertas+' ab. / '+c.encerradas+' enc.</b></div><div><span>Benchmark</span><b>'+E(c.benchmark)+'</b></div></div></article>').join('')+'</div>'+
   '<div class="scr-table-wrap"><table class="tech-table"><thead><tr><th>Estratégia</th><th>Amostra Fwd</th><th>Acerto</th><th>Exp. (R)</th><th>PF</th><th>DD Máx</th><th>Consistência</th></tr></thead><tbody>'+
   rk.map(r=>'<tr><th>'+E(r.nome)+'</th><td class="tech-num">'+r.prospectivo.total+' ('+r.prospectivo.encerradas+' enc.)</td><td class="tech-num">'+(r.prospectivo.winRate!=null?fmt(r.prospectivo.winRate,1)+'%':'N/D')+'</td><td class="tech-num">'+(r.prospectivo.expectancyR!=null?fmt(r.prospectivo.expectancyR,3)+'× risco':'N/D')+'</td><td class="tech-num">'+(r.prospectivo.profitFactor!=null?fmt(r.prospectivo.profitFactor,2):'N/D')+'</td><td class="tech-num">'+fmt(r.prospectivo.maxDrawdownR,2)+'R</td><td>'+E(r.consistencia)+'</td></tr>').join('')+'</tbody></table></div>'+
   (evs.length?'<section class="rtq-events"><h4>Acompanhamento Inteligente da Áurea ('+evs.length+' eventos)</h4>'+evs.slice(0,6).map(ev=>'<div class="rtq-ev"><b>'+E(ev.titulo)+'</b><span>'+E(ev.detalhe)+'</span></div>').join('')+'</section>':'');
 }else if(sub==='lab'){
  /* v1445: Laboratório de estratégias (src/analysis/laboratorio-estrategias.js) — compara os backtests que o app já tem com a mesma régua. */
  const labHtml=root.DiarioLaboratorio?.html?.()||'<p class="rtq-empty">O Laboratório de estratégias não carregou. Recarregue o app.</p>';
  /* v1494: Meus Estudos (src/analysis/meus-estudos.js) vira uma segunda aba do Laboratório; as estratégias continuam iguais. */
  body=root.DiarioMeusEstudos?.laboratorio?.(labHtml)||labHtml;
 }else if(sub==='rel'){
  const modoRel=relP==='mensal'?'mensal':'semanal';
  const pubCfg=getPubConfig(),dimLbl=pubCfg.formato==='stories'?'1080×1920':'1080×1350';
  const navRel='<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-sub="geral">← Ver as carteiras</button>'+
   '<button type="button" class="btn s'+(modoRel==='semanal'?' on':'')+'" data-rtq-relp="semanal">Boletim Semanal (7d)</button>'+
   '<button type="button" class="btn s'+(modoRel==='mensal'?' on':'')+'" data-rtq-relp="mensal">Boletim Mensal (30d)</button></div>'+
   renderBarraEstudio(pubCfg);
  const rel=gerarRelatorioPeriodo(modoRel);
  body='<section class="rtq-desk-banner rtq-desk-us"><div><span class="rtq-desk-tag rtq-tag-us">ESTÚDIO · MESA QUANT</span><strong>Boletim '+(modoRel==='mensal'?'Mensal (30d)':'Semanal (7d)')+' Consolidado (6 Carteiras)</strong></div><p>Texto estruturado com altas e quedas (transparência total), pronto para WhatsApp, Thread X, Card PNG, Carrossel (5 slides) ou PDF.</p></section>'+
   navRel+
   '<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="'+E(modoRel)+'">Copiar p/ WhatsApp</button>'+
   '<button type="button" class="btn s" data-rtq-thread-rel="'+E(modoRel)+'">Copiar Thread X</button>'+
   '<button type="button" class="btn s" data-rtq-png-rel="'+E(modoRel)+'">Card PNG ('+dimLbl+')</button>'+
   '<button type="button" class="btn s" data-rtq-carrossel-rel="'+E(modoRel)+'">Carrossel (5 PNGs)</button>'+
   '<button type="button" class="btn s" data-rtq-pdf-rel="'+E(modoRel)+'">Exportar PDF</button></div>'+
   '<div class="rtq-kpis">'+
   [['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs (cota)',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%'],['Swing Trade',rel.metSwing.total+' ('+rel.metSwing.abertas+' ab.)'],['Opções ('+rel.opsProfit+' Profit)',(rel.retOps>=0?'+':'')+fmt(rel.retOps,1)+'%']].map(([l,v],i)=>{/* v1533: cada cartão do boletim abre a carteira dele (antes era só texto e o toque não fazia nada). */const k=['mensal','us','fiis','etfs','tec','opcoes'][i];return '<button type="button" class="rtq-kpi rtq-kpi-link" data-rtq-sub="'+k+'" aria-label="Abrir '+E(l)+'"><span>'+l+'</span><b>'+E(v)+'</b></button>'}).join('')+'</div>'+
   '<pre class="rtq-rel-pre">'+E(rel.texto)+'</pre>';
 }
 if(mesa)return '<div class="rtq-shell"><div class="rtq-body">'+body+'</div></div>';
 const seloMesa=['mensal','us','fiis','etfs'].includes(sub)?(root.DiarioMesasTecnico?.selo?.(sub)||''):'';
 return head+'<div class="rtq-body">'+seloMesa+body+'</div></div>';
}

/* ---------- v1156: RENDERIZADOR DO ESTÚDIO DENTRO DE MERCADO -> JORNAL DO PREGÃO ---------- */
/* v1805: o estúdio sai marcado (data-rtq-estudio) para se repintar onde estiver: Jornal do Pregão,
   gaveta "Ler completo" e modo Bom Dia da Central de Notícias (mesa-tv-v1244.js). */
function renderEstudioJornal(modo='bomdia'){
 const m=modo==='fechamento'?'fechamento':'bomdia';
 return '<div class="rtq-estudio" data-rtq-estudio="'+m+'">'+corpoEstudioJornal(m)+'</div>';
}
function corpoEstudioJornal(modo='bomdia'){
 const pubCfg=getPubConfig(),dimLbl=pubCfg.formato==='stories'?'1080×1920':'1080×1350';
 if(modo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  return '<section class="rtq-desk-banner rtq-desk-swing"><div><span class="rtq-desk-tag rtq-tag-swing">FECHAMENTO DO PREGÃO · 18H30</span><strong>Resumo do dia na B3, maiores altas/baixas e gatilhos da Mesa</strong></div><p>Consolida fechamento de IBOV, Dólar, destaques do pregão e status de Swing Trade + Opções. Revê as hipóteses do Bom Dia de hoje e mostra quem somou e quem tirou pontos do Ibovespa.</p></section>'+
   renderBarraEstudio(pubCfg)+
   '<div class="rtq-hacts" style="margin-bottom:10px">'+
   '<button type="button" class="btn s" data-rtq-bd-refresh="1">Atualizar agora</button>'+
   '<button type="button" class="btn s" data-rtq-copiar-rel="fechamento">Copiar p/ WhatsApp</button>'+
   '<button type="button" class="btn s" data-rtq-thread-rel="fechamento">Copiar Thread X</button>'+
   '<button type="button" class="btn s" data-rtq-png-rel="fechamento">Card PNG ('+dimLbl+')</button></div>'+
   '<div class="rtq-kpis">'+fc.kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
   edAvisos(fc.editorial)+
   '<pre class="rtq-rel-pre">'+E(fc.textoWhatsapp)+'</pre>';
 }
 const bd=gerarBomDiaMercado(__bdCache);
 return '<section class="rtq-desk-banner rtq-desk-mensal"><div><span class="rtq-desk-tag rtq-tag-mensal">BOM DIA MERCADO · ABERTURA</span><strong>Notas estilo Broadcast prontas p/ WhatsApp, X e Instagram</strong></div><p>Dados ao vivo da borda Cloudflare e cotações do app (Ásia completa, Exterior, Dólar, Agenda e Manchetes), com o contexto da Rádio: pontos do Ibovespa no pregão anterior, hipóteses do dia e sentimento.</p></section>'+
  renderBarraEstudio(pubCfg)+
  '<div class="rtq-hacts" style="margin-bottom:10px">'+
  '<button type="button" class="btn s" data-rtq-bd-refresh="1">Atualizar agora</button>'+
  '<button type="button" class="btn s" data-rtq-copiar-rel="bomdia">Copiar p/ WhatsApp</button>'+
  '<button type="button" class="btn s" data-rtq-thread-rel="bomdia">Copiar Thread X</button>'+
  '<button type="button" class="btn s" data-rtq-png-rel="bomdia">Card PNG ('+dimLbl+')</button></div>'+
  '<div class="rtq-kpis">'+bd.kpis.map(([l,v])=>'<div class="rtq-kpi"><span>'+E(l)+'</span><b>'+E(v)+'</b></div>').join('')+'</div>'+
  edAvisos(bd.editorial)+
  '<pre class="rtq-rel-pre">'+E(bd.textoWhatsapp)+'</pre>';
}

/* ---------- v1153: CONFIGURAÇÃO DA MARCA/@ E FORMATO (FEED 4:5 vs STORIES 9:16) ---------- */
function getPubConfig(){
 const raw=lsGet(K.PUB,{})||{};
 const marca=String(raw.marca||'Diário de Trader').trim().slice(0,48)||'Diário de Trader';
 const arroba=String(raw.arroba||'').trim().slice(0,32);
 const formato=raw.formato==='stories'?'stories':'feed';
 return {marca,arroba,formato};
}
function assinaturaPub(){
 const c=getPubConfig();
 return c.marca+(c.arroba?' · '+(c.arroba.startsWith('@')?c.arroba:'@'+c.arroba):'');
}
function renderBarraEstudio(cfg){
 const c=cfg||getPubConfig();
 return '<div class="rtq-aporte-bar"><div class="rtq-aporte-ctrl">'+
  '<label>Marca: <input type="text" maxlength="40" value="'+E(c.marca)+'" data-rtq-pub-inp="marca" placeholder="Diário de Trader" style="width:140px"></label>'+
  '<label>Seu @: <input type="text" maxlength="28" value="'+E(c.arroba)+'" data-rtq-pub-inp="arroba" placeholder="@seuperfil" style="width:120px"></label></div>'+
  '<div class="rtq-aporte-chips">'+
  '<button type="button" class="'+(c.formato==='feed'?'on':'')+'" data-rtq-pub-fmt="feed">Feed 4:5 (1080×1350)</button>'+
  '<button type="button" class="'+(c.formato==='stories'?'on':'')+'" data-rtq-pub-fmt="stories">Stories 9:16 (1080×1920)</button></div></div>';
}

/* ---------- v1151: BOM DIA MERCADO & ESTÚDIO DE PUBLICAÇÃO (100% CLOUDFLARE + CANVAS 2D · ZERO SUPABASE) ---------- */
let __bdCache=null,__bdAt=0,__bdBusy=false;
async function carregarDadosBomDia(forcar=false){
 if(__bdBusy)return __bdCache;
 if(!forcar&&__bdCache&&Date.now()-__bdAt<15*60000)return __bdCache;
 if(typeof fetch!=='function')return __bdCache;
 __bdBusy=true;
 const out={macro:null,noticias:null,em:new Date().toISOString()};
 // v1501: contexto editorial da Rádio (pontos do Ibov, sentimento, sazonalidade na hora certa) em paralelo com o macro.
 const edP=root.DiarioEditorialEstudio?.coletar?Promise.resolve(root.DiarioEditorialEstudio.coletar({tipo:'diario'})).catch(()=>null):null;
 // v1805: as listas da barra (DiarioMarketData, Profit primeiro) entram antes do macro; espera no máximo 6 s.
 let mdT=0;
 const mdP=root.DiarioMarketData?.refresh?Promise.race([Promise.resolve().then(()=>root.DiarioMarketData.refresh()).catch(()=>null),new Promise(ok=>{mdT=setTimeout(ok,6000)})]).finally(()=>clearTimeout(mdT)):null;
 try{
  const [rM,rN]=await Promise.allSettled([
   fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/macro',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(9000)}).then(r=>r.ok?r.json():null),
   fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/noticias',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null)
  ]);
  if(rM.status==='fulfilled'&&rM.value)out.macro=rM.value;
  // v1314: /v1/macro fora do ar (erro 1101) deixava o Bom Dia com números velhos da memória (dólar R$ 5,59 com R$ 5,70 no mercado).
  if(!out.macro){try{const r=await fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/mercado',{method:'GET',mode:'cors',credentials:'omit',cache:'default',signal:AbortSignal.timeout(9000)});if(r.ok)out.macro=await r.json();}catch{}}
  if(rN.status==='fulfilled'&&rN.value)out.noticias=rN.value;
  if(edP){const ed=await edP;if(ed)out.editorial=ed;}
  if(mdP)await mdP;
  __bdCache=out;
  __bdAt=Date.now();
 }catch{}
 __bdBusy=false;
 // v1805: a leitura da Central de Notícias (gaveta "Ler completo") não se repintava sozinha e ficava em N/D.
 try{repintarEstudios();}catch{}
 return __bdCache;
}

/* v1805: mesmo preço da barra do topo (DiarioMarketData: Profit, depois TradingView/Yahoo), símbolo exato. */
const BD_MD={nikkei:'^N225',kospi:'^KS11',taiex:'^TWII',xangai:'000001.SS',shenzhen:'399001.SZ',hangseng:'^HSI',sp500:'^GSPC',nasdaq:'^IXIC',dax:'^GDAXI',dolar:'BRL=X',brent:'BZ=F',minerio:'TIO=F',ouro:'GC=F',vix:'^VIX'};
function cotaBarra(k,rotulo){
 try{
  const q=root.DiarioMarketData?.get?.(BD_MD[k]);
  const p=N(q?.px),v=N(q?.d1);
  return p!=null&&p>0?{nome:rotulo,p,v}:null;
 }catch{return null;}
}
function extrairIndicesMacro(macro){
 const itens=[];
 const pushArr=arr=>{if(Array.isArray(arr))arr.forEach(x=>{if(x&&(x.n||x.nome||x.s))itens.push(x)});};
 if(Array.isArray(macro?.grupos))macro.grupos.forEach(g=>pushArr(g?.itens));
 if(Array.isArray(macro?.mercados?.grupos))macro.mercados.grupos.forEach(g=>pushArr(g?.itens));
 if(Array.isArray(macro?.itens))pushArr(macro.itens);
 if(Array.isArray(macro?.indices))pushArr(macro.indices);
 // Fallback em memória: lê MDO.v, IMG.cotacoesPublicas e CQ.d do próprio app (evita N/D na abertura)
 try{
  const mdo=(typeof MDO!=='undefined'?MDO:root.MDO);
  if(Array.isArray(mdo?.v?.mercados?.grupos))mdo.v.mercados.grupos.forEach(g=>pushArr(g?.itens));
 }catch{}
 try{
  const img=(typeof IMG!=='undefined'?IMG:root.IMG);
  if(Array.isArray(img?.cotacoesPublicas))pushArr(img.cotacoesPublicas);
 }catch{}
 try{
  // v1805: CQ é const do núcleo (não está no window, §8.2) e guarda listas por aba: CQ.d.idx.itens.
  const cq=(typeof CQ!=='undefined'?CQ:root.CQ);
  if(cq?.d)Object.values(cq.d).forEach(l=>pushArr(l?.itens));
 }catch{}
 const find=rx=>itens.find(x=>{
  const ok=rx.test(String(x.n||x.nome||'')+' '+String(x.s||x.c||''));
  if(!ok)return false;
  return N(x.v??x.var??x.d1??x.pct)!=null||N(x.p??x.ult??x.px??x.preco)!=null;
 });
 const pick=(rx,rotulo,k)=>{
  const bar=cotaBarra(k,rotulo);if(bar)return bar;
  const it=find(rx);if(!it)return null;
  const v=N(it.v??it.var??it.d1??it.pct),p=N(it.p??it.ult??it.px??it.preco);
  return {nome:rotulo||it.n||it.s,p,v};
 };
 return {
  nikkei:pick(/nikkei|n225|ni225/i,'Nikkei (Japão)','nikkei'),
  kospi:pick(/kospi|ks11/i,'Kospi (Seul)','kospi'),
  taiex:pick(/taiex|twii/i,'Taiex (Taiwan)','taiex'),
  xangai:pick(/xangai|shanghai|000001\.ss|shcomp/i,'Xangai','xangai'),
  shenzhen:pick(/shenzhen|399001/i,'Shenzhen','shenzhen'),
  hangseng:pick(/hang ?seng|hsi/i,'Hang Seng (HK)','hangseng'),
  sp500:pick(/s&p ?500|s&p fut|gspc|spx|es=f/i,'S&P 500','sp500'),
  nasdaq:pick(/nasdaq|ixic|ndx|nq=f/i,'Nasdaq','nasdaq'),
  dax:pick(/\bdax\b|gdaxi/i,'DAX','dax'),
  dolar:pick(/d[oó]lar|brl=x|usdbrl|usd\/brl/i,'Dólar','dolar'),
  brent:pick(/brent|bz=f|brn1/i,'Petróleo Brent','brent'),
  minerio:pick(/min[eé]rio|fef2|tio=f|dalian|dce:i/i,'Minério de Ferro','minerio'),
  ouro:pick(/ouro|gold|gc=f/i,'Ouro','ouro'),
  vix:pick(/\bvix\b/i,'VIX','vix')
 };
}

function filtrarManchetesPtBr(newsRaw){
 const arr=Array.isArray(newsRaw)?newsRaw:[];
 const ruído=/\b(52 semanas|52-week|target price|price target|reitera compra|downgrades?|upgrades?|oil prices|stocks?|shares?|fed's|trump's|sec filing|form 4|insider|dividendo extraordin[aá]rio da)\b/i;
 const macroRe=/\b(brasil|ibovespa|b3|d[oó]lar|juros|selic|copom|bc\b|banco central|focus|ipca|infla[cç][aã]o|pib|fiscal|fazenda|lula|haddad|trabuco|governo|petrobras|vale|petr[oó]leo|opep|min[eé]rio|china|fed\b|payroll|eua|wall street|europa|alemanha|bolsas?|c[aâ]mbio|tesouro)\b/i;
 const inglesRe=/\b(the |and |for |with |from |after |says |amid |as |set for |rises |falls |drops )\b/i;
 const scored=arr.map(n=>{
  const t=String(n?.t||n?.titulo||'').trim();
  if(!t||t.length<18)return null;
  let score=0;
  if(macroRe.test(t))score+=5;
  if(/[ãõçáéíóúâêô]/i.test(t))score+=3;
  if(inglesRe.test(t)&&!/[ãõçáéíóúâêô]/i.test(t))score-=8;
  if(ruído.test(t))score-=6;
  return {t,score};
 }).filter(x=>x&&x.score>=0).sort((a,b)=>b.score-a.score);
 const out=[];
 for(const s of scored){
  if(out.length>=3)break;
  if(!out.some(p=>p.slice(0,24).toLowerCase()===s.t.slice(0,24).toLowerCase()))out.push(s.t);
 }
 return out;
}

/* v1501: Bom Dia e Fechamento do Estúdio com o mesmo contexto editorial da Rádio (src/intelligence/editorial-estudio-v1501.js).
   O código monta as seções com amostra e período; sem dado a seção some (aviso só na tela). Sem o módulo, a edição sai como antes. */
function edEstudio(tipo,dados,agora,manchete){
 const M=root.DiarioEditorialEstudio;
 if(!M?.montar)return null;
 try{
  let agenda=Array.isArray(dados?.macro?.agenda)?dados.macro.agenda:[];
  try{const ag=(typeof AG!=='undefined'?AG:root.AG);if(!agenda.length&&Array.isArray(ag?.v?.eventos))agenda=ag.v.eventos;}catch{}
  const m=M.montar(tipo,{editorial:dados?.editorial||null,agenda},{agora:+agora});
  try{M.registrar(m,{agora:+agora,manchete});}catch{}
  return m;
 }catch{return null;}
}
const edLinhas=m=>{try{return root.DiarioEditorialEstudio?.texto?.(m)||[];}catch{return [];}};
const edAvisos=m=>{try{return root.DiarioEditorialEstudio?.avisosHtml?.(m)||'';}catch{return '';}};

function resumoMotorJornal1604(){
 try{
  const mv=root.DiarioMotorVivo;
  const sin=typeof sinaisTecnico==='function'?sinaisTecnico():[];
  const buys=sin.filter(x=>x&&x.dir==='buy').slice(0,4).map(x=>x.ticker+' ('+(x.nota!=null?x.nota:'A')+')');
  const sells=sin.filter(x=>x&&x.dir==='sell').slice(0,4).map(x=>x.ticker+' ('+(x.nota!=null?x.nota:'A')+')');
  return {versao:mv?.VERSAO||'v1604',compras:buys,vendas:sells,total:sin.length};
 }catch(_){return {versao:'v1604',compras:[],vendas:[],total:0};}
}
function gerarBomDiaMercado(dados,agora=new Date()){
 const d=agora;
 // v1314: sábado e domingo não têm pregão — o texto fala do fechamento de sexta e da agenda da semana.
 const fds=d.getDay()===0||d.getDay()===6;
 const sexta=new Date(d);sexta.setDate(d.getDate()-(d.getDay()===0?2:1));
 const sextaTxt=String(sexta.getDate()).padStart(2,'0')+'/'+String(sexta.getMonth()+1).padStart(2,'0');
 const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=String(d.getFullYear()).slice(-2);
 const dataCurta=dd+'/'+mm+'/'+yy,dataStr=d.toLocaleDateString('pt-BR');
 const idx=extrairIndicesMacro(dados?.macro);
 const fmtVar=x=>x&&x.v!=null?(x.v>=0?'+':'')+fmt(x.v,2)+'%':'N/D';
 const asiaList=[idx.kospi,idx.taiex,idx.nikkei,idx.xangai,idx.shenzhen,idx.hangseng].filter(x=>x&&x.v!=null);
 const altas=asiaList.filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
 const baixas=asiaList.filter(x=>x.v<0).sort((a,b)=>a.v-b.v);
 const estaveis=asiaList.filter(x=>x.v===0);
 const movimento=x=>x.nome+' '+(x.v>0?'subiu ':x.v<0?'recuou ':'ficou estável')+(x.v?fmt(Math.abs(x.v),2)+'%':'');
 const listar=grupo=>new Intl.ListFormat('pt-BR',{type:'conjunction'}).format(grupo.map(movimento));
 let tomAsia='Bolsas da Ásia no radar da abertura';
 if(fds)tomAsia='Fim de semana: mercados fechados, o que ficou de sexta ('+sextaTxt+')';
 else if(altas.length&&baixas.length)tomAsia='Bolsas da Ásia têm sessão mista, com alta em '+altas[0].nome+' e queda em '+baixas[0].nome;
 else if(altas.length)tomAsia=altas.every(x=>x.v>=0.9)&&altas.length>=3?'Bolsas da Ásia fecham com fortes ganhos':'Ásia registra alta nos índices acompanhados';
 else if(baixas.length)tomAsia='Índices asiáticos acompanhados recuam';
 else if(estaveis.length)tomAsia='Índices asiáticos acompanhados ficam estáveis';
 const paragrafosAsia=[];
 if(altas.length)paragrafosAsia.push('Entre as altas, '+listar(altas)+'.');
 if(baixas.length)paragrafosAsia.push('Do lado das quedas, '+listar(baixas)+'.');
 if(estaveis.length)paragrafosAsia.push(listar(estaveis)+'.');
 const noticiaAsia=filtrarManchetesPtBr((dados?.noticias?.itens||[]).filter(n=>/coreia|seul|taiwan|china|hong kong|xangai|shenzhen|japão|tóquio|ásia/i.test(n?.t||n?.titulo||'')))[0];
 if(noticiaAsia)paragrafosAsia.push(noticiaAsia.replace(/[.!?]?$/,'.'));
 const corpoAsia=fds
  ?(paragrafosAsia.length?'Último fechamento da Ásia (sexta): '+paragrafosAsia.join(' '):'Bolsas fechadas no fim de semana; os números abaixo são o último fechamento de sexta ('+sextaTxt+').')
  :(paragrafosAsia.join('\n\n')||'As cotações asiáticas ainda estão em atualização.');
 const extList=[idx.sp500,idx.nasdaq,idx.dax].filter(x=>x&&x.v!=null);
 const corpoExt=extList.length
  ?(fds?'Fechamento de sexta no Ocidente: ':'No Ocidente, os índices apontam ')+extList.map(x=>x.nome+' ('+fmtVar(x)+')').join(', ')+'. '
  :'';
 const ativosTerm=[];
 if(idx.dolar&&idx.dolar.p!=null)ativosTerm.push('Dólar a R$ '+fmt(idx.dolar.p,2)+(idx.dolar.v!=null?' ('+fmtVar(idx.dolar)+')':''));
 if(idx.brent&&idx.brent.p!=null)ativosTerm.push('Brent a US$ '+fmt(idx.brent.p,2)+(idx.brent.v!=null?' ('+fmtVar(idx.brent)+')':''));
 if(idx.minerio&&idx.minerio.v!=null)ativosTerm.push('Minério '+fmtVar(idx.minerio));
 if(idx.ouro&&idx.ouro.p!=null)ativosTerm.push('Ouro em US$ '+fmt(idx.ouro.p,0)+(idx.ouro.v!=null?' ('+fmtVar(idx.ouro)+')':''));
 if(idx.vix&&idx.vix.p!=null)ativosTerm.push('VIX em '+fmt(idx.vix.p,1));
 const corpoTerm=ativosTerm.length?'Termômetro: '+ativosTerm.join(' · ')+'.':'';

 // Agenda real (Cloudflare + AG.v do app em memória)
 const hojeIso=d.toISOString().slice(0,10);
 let agendaRaw=Array.isArray(dados?.macro?.agenda)?dados.macro.agenda:[];
 try{
  const ag=(typeof AG!=='undefined'?AG:root.AG);
  if(!agendaRaw.length&&Array.isArray(ag?.v?.eventos))agendaRaw=ag.v.eventos;
 }catch{}
 const iso=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');
 const seg=new Date(d);seg.setDate(d.getDate()+(d.getDay()===6?2:1));
 const fimSemana=new Date(seg);fimSemana.setDate(seg.getDate()+4);
 const agendaHoje=fds
  ?agendaRaw.filter(a=>a.em&&String(a.em).slice(0,10)>=iso(seg)&&String(a.em).slice(0,10)<=iso(fimSemana)).sort((a,b)=>String(a.em).localeCompare(String(b.em))).slice(0,6)
  :agendaRaw.filter(a=>!a.em||String(a.em).slice(0,10)===hojeIso).slice(0,4);
 const DSEM=['dom','seg','ter','qua','qui','sex','sáb'];
 const agendaTxt=fds
  ?(agendaHoje.length?'Na agenda da semana: '+agendaHoje.map(a=>{const em=new Date(a.em);return DSEM[em.getDay()]+' '+(String(a.em).includes('T')?em.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' ':'')+(a.p?a.p+' · ':'')+a.t;}).join('; ')+'. ':'A agenda da semana que vem ainda não foi publicada pela fonte; ela aparece aqui quando sair. ')
  :agendaHoje.length
  ?'Na agenda de hoje: '+agendaHoje.map(a=>{
   const hr=a.em&&String(a.em).includes('T')?new Date(a.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
   return (hr?hr+' ':'')+(a.p?a.p+' · ':'')+a.t+(a.proj?' (proj. '+a.proj+')':'');
  }).join('; ')+'. '
  :'Na agenda de hoje, atenção à abertura da curva de juros futuros (DI), câmbio e fluxo estrangeiro na B3. ';

 // Fluxo estrangeiro B3 em memória (FE.v)
 let fluxoTxt='';
 try{
  const fe=(typeof FE!=='undefined'?FE:root.FE);
  if(fe?.v?.ultimo&&Number.isFinite(Number(fe.v.ultimo.est))){
   const vDia=Number(fe.v.ultimo.est),vMes=Number(fe.v.mes);
   const fmtBi=v=>(v>=0?'+R$ ':'-R$ ')+fmt(Math.abs(v)/1e3,2)+' bi';
   fluxoTxt='Fluxo estrangeiro na B3: '+(vDia>=0?'entrada de ':'saída de ')+fmtBi(vDia)+' no último pregão'+(Number.isFinite(vMes)?' ('+fmtBi(vMes)+' no mês)':'')+'. ';
  }
 }catch{}

 const newsRaw=Array.isArray(dados?.noticias?.itens)?dados.noticias.itens:[];
 const manchetes=filtrarManchetesPtBr(newsRaw).filter(t=>t!==noticiaAsia);
 const newsTxt=manchetes.length
  ?'No radar da manhã: '+manchetes.join(' · ')+'.'
  :'';

 const regime=lsGet(K.REGIME,null);
 const editorial=edEstudio('bomdia',dados,d,tomAsia);

 const textoWhatsapp=[
  '*'+tomAsia+'*',
  '',
  '['+dataCurta+'] '+[corpoAsia,(corpoExt+corpoTerm).trim()].filter(Boolean).join('\n\n'),
  '',
  fds?'*Semana que vem: Brasil, Agenda e Destaques*':'*Vai rolar hoje: Brasil, Agenda e Destaques*',
  '',
  '['+dataCurta+'] '+agendaTxt+fluxoTxt+newsTxt,
  ...edLinhas(editorial),
  '',
  '_'+assinaturaPub()+' · '+(fds?'Bom Dia de Fim de Semana':'Bom Dia Mercado')+' (informativo e educativo)_'
 ].join('\n');

 const kpis=[
  ['Nikkei',fmtVar(idx.nikkei)],
  ['Hang Seng',fmtVar(idx.hangseng)],
  ['S&P 500',fmtVar(idx.sp500)],
  ['Dólar',idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2):'N/D'],
  ['Regime B3',regime?.rotulo||'Neutro']
 ];
 return {dataCurta,dataStr,tomAsia,kpis,textoWhatsapp,manchetes,agendaHoje,fds,editorial};
}

/* ---------- v1152: FECHAMENTO DO PREGÃO (18H30), THREAD X/LINKEDIN E CARROSSEL (5 PNGs) ---------- */
function gerarFechamentoPregao(rows,dados){
 const d=new Date();
 const dd=String(d.getDate()).padStart(2,'0'),mm=String(d.getMonth()+1).padStart(2,'0'),yy=String(d.getFullYear()).slice(-2);
 const dataCurta=dd+'/'+mm+'/'+yy,dataStr=d.toLocaleDateString('pt-BR');
 const idx=extrairIndicesMacro(dados?.macro);
 const findIbov=()=>{
  const arr=[];
  if(Array.isArray(dados?.macro?.grupos))dados.macro.grupos.forEach(g=>{if(Array.isArray(g?.itens))arr.push(...g.itens)});
  const it=arr.find(x=>/ibovespa|bvsp/i.test(String(x.n||'')+' '+String(x.s||'')));
  return it?{p:N(it.p??it.ult),v:N(it.v??it.var)}:null;
 };
 const ibov=findIbov();
 const fmtVar=x=>x&&x.v!=null?(x.v>=0?'+':'')+fmt(x.v,2)+'%':'N/D';
 const liqs=(Array.isArray(rows)?rows:[]).filter(r=>r&&r.ticker&&N(r.d1??r.var_1d)!==null&&(N(r.liquidez??r.liquidez_diaria_brl)||0)>=5e6);
 const ord=[...liqs].sort((a,b)=>(N(b.d1??b.var_1d)||0)-(N(a.d1??a.var_1d)||0));
 const altas=ord.slice(0,3).map(r=>({ticker:String(r.ticker).toUpperCase(),v:N(r.d1??r.var_1d)}));
 const quedas=ord.slice(-3).reverse().map(r=>({ticker:String(r.ticker).toUpperCase(),v:N(r.d1??r.var_1d)}));

 const mens=lsGet(K.MENSAL,null),tecs=lsGet(K.TEC,[]),ops=lsGet(K.OPCOES,[]);
 const posM=mens?.posicoes||[];
 const retM=posM.length?R(posM.reduce((s,p)=>s+(p.retornoPct||0),0)/posM.length,2):0;
 const swAtv=tecs.filter(t=>t.status==='ativa').length,opAtv=ops.filter(o=>o.status==='ativa').length;
 const fmtLista=a=>a.length?a.map(x=>x.ticker+' ('+(x.v>=0?'+':'')+fmt(x.v,2)+'%)').join(', '):'aguardando cotações do dia';

 const tom=ibov&&ibov.v!=null?(ibov.v>=1?'Ibovespa fecha em forte alta':'Ibovespa fecha no campo '+(ibov.v>=0?'positivo':'negativo')):'Fechamento do Pregão B3';
 const editorial=edEstudio('fechamento',dados,d,tom);
 const textoWhatsapp=[
  '*'+tom+' · Resumo do Pregão*',
  '',
  '['+dataCurta+'] Ibovespa: '+(ibov&&ibov.p!=null?fmt(ibov.p,0)+' pts ('+fmtVar(ibov)+')':fmtVar(ibov))+' · Dólar: '+(idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2)+' ('+fmtVar(idx.dolar)+')':'N/D')+' · S&P 500: '+fmtVar(idx.sp500)+'.',
  '',
  '*Destaques da B3 (alta liquidez)*',
  'Maiores altas: '+fmtLista(altas)+'.',
  'Maiores quedas: '+fmtLista(quedas)+'.',
  '',
  '*Mesa Quantitativa no fechamento*',
  'Carteira Mensal BR: '+(retM>=0?'+':'')+fmt(retM,2)+'% ('+posM.length+' ações) · Swing Trade: '+swAtv+' abertas · Opções (risco definido): '+opAtv+' travas ativas.',
  ...edLinhas(editorial),
  '',
  '_'+assinaturaPub()+' · Fechamento do Pregão (informativo e educativo)_'
 ].join('\n');

 const kpis=[
  ['Ibovespa',fmtVar(ibov)],
  ['Dólar',idx.dolar&&idx.dolar.p!=null?'R$ '+fmt(idx.dolar.p,2):'N/D'],
  ['Carteira BR',(retM>=0?'+':'')+fmt(retM,2)+'%'],
  ['Swing / Opções',swAtv+' / '+opAtv]
 ];
 return {dataCurta,dataStr,tom,kpis,altas,quedas,textoWhatsapp,editorial};
}

function formatarThreadX(modo='semanal'){
 const cortes=[];
 if(modo==='bomdia'){
  const bd=gerarBomDiaMercado(__bdCache);
  cortes.push('1/3 '+bd.tomAsia+' ('+bd.dataCurta+'): '+bd.kpis.slice(0,4).map(([l,v])=>l+' '+v).join(' | '));
  cortes.push('2/3 Agenda e destaques da manhã: '+(bd.agendaHoje.map(a=>a.t).join('; ')||'juros futuros, câmbio e fluxo estrangeiro')+(bd.manchetes[0]?'. Radar: '+bd.manchetes[0]:'')+'.');
  cortes.push('3/3 Regime da Mesa Quant: '+(bd.kpis[4]?.[1]||'Neutro')+'. Acompanhamento 100% quantitativo e educativo. #MercadoFinanceiro #B3');
 }else if(modo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  cortes.push('1/3 Fechamento B3 ('+fc.dataCurta+'): '+fc.kpis.map(([l,v])=>l+' '+v).join(' | '));
  cortes.push('2/3 Destaques líquidos do dia — Altas: '+(fc.altas.map(x=>x.ticker+' +'+fmt(x.v,1)+'%').join(', ')||'—')+' | Quedas: '+(fc.quedas.map(x=>x.ticker+' '+fmt(x.v,1)+'%').join(', ')||'—')+'.');
  cortes.push('3/3 Resumo auditável gerado no Diário de Trader (ambiente simulado e educativo). #Ibovespa #B3');
 }else{
  const rel=gerarRelatorioPeriodo(modo);
  const tit=modo==='mensal'?'Boletim Mensal (30d)':'Boletim Semanal (7d)';
  cortes.push('1/5 '+tit+' da Mesa Quant ('+rel.dataStr+') — Regime: '+(rel.regime?.rotulo||'Neutro')+'. Carteira BR: '+(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'% (Alpha IBOV '+(rel.bench.alphaIbov>=0?'+':'')+fmt(rel.bench.alphaIbov,2)+'pp).');
  cortes.push('2/5 Destaques de alta na Carteira BR: '+(rel.melhores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—')+'. Seleção por Saúde 0–5, Piotroski e Magic Formula.');
  cortes.push('3/5 Transparência total — Maiores quedas no período: '+(rel.piores.map(x=>x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%)').join(', ')||'—')+'.');
  cortes.push('4/5 Multi-Ativo: Ações EUA '+(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'% · FIIs cota '+(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'% · ETFs All Weather '+(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%.');
  cortes.push('5/5 Tático: Swing Trade ('+rel.metSwing.total+' sinais · '+rel.metSwing.abertas+' ab.) e Opções de risco definido ('+rel.opsAtv.length+' travas ativas). Ambiente simulado e educativo. #Quant #B3');
 }
 return cortes.map(t=>t.length>280?t.slice(0,277)+'…':t).join('\n\n');
}

function desenharSlideCanvas({kicker,dataStr,titulo,kpis,paragrafos,slideInfo,filename,textoIntegral=false}){
 if(typeof document==='undefined')return false;
 const pub=getPubConfig(),isStories=pub.formato==='stories';
 const W=1080;
 let H=isStories?1920:1350;
 const cv=document.createElement('canvas');
 cv.width=W;cv.height=H;
 const ctx=cv.getContext('2d');
 if(!ctx)return false;

 const ehCabecalho=s=>/^\d\)|^REGIME|^Vai rolar|^Bolsas da Ásia|^Destaques|^Mesa Quant|^Slide /i.test(s);
 const linhas=txt=>{
  const resultado=[];
  let linha='';
  for(const palavra of String(txt||'').trim().split(/\s+/)){
   const proxima=linha?linha+' '+palavra:palavra;
   if(linha&&ctx.measureText(proxima).width>W-144){resultado.push(linha);linha=palavra;}
   else linha=proxima;
  }
  if(linha)resultado.push(linha);
  return resultado;
 };
 if(textoIntegral){
  ctx.font='800 '+(isStories?46:40)+'px Inter, system-ui, sans-serif';
  let altura=(isStories?180:102)+64+linhas(titulo).length*(isStories?58:50)+(isStories?28:16);
  if(kpis?.length)altura+=isStories?178:158;
  for(const p of paragrafos){
   const cab=ehCabecalho(p);
   ctx.font=(cab?'700 '+(isStories?28:25):'500 '+(isStories?26:23))+'px Inter, system-ui, sans-serif';
   altura+=linhas(p).length*(isStories?42:35)+(cab?10:14);
  }
  H=Math.max(H,altura+(isStories?130:98));
  cv.height=H;
 }
 const grad=ctx.createLinearGradient(0,0,0,H);
 grad.addColorStop(0,'#070b14');grad.addColorStop(0.55,'#0e172a');grad.addColorStop(1,'#060911');
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#d4af6a';ctx.fillRect(0,0,W,10);
 ctx.strokeStyle='rgba(212,175,106,0.32)';ctx.lineWidth=2;
 ctx.strokeRect(36,36,W-72,H-72);

 const topPad=isStories?180:102;
 const kickerFinal=String(kicker||pub.marca).replace(/^DIÁRIO DE TRADER/i,pub.marca.toUpperCase());
 ctx.fillStyle='#d4af6a';
 ctx.font='700 22px Inter, system-ui, sans-serif';
 ctx.fillText(kickerFinal,72,topPad);

 ctx.fillStyle='#94a3b8';
 ctx.font='600 20px Inter, system-ui, sans-serif';
 const dtLbl=String(dataStr||'');
 ctx.fillText(dtLbl,W-72-ctx.measureText(dtLbl).width,topPad);

 const wrap=(txt,x,y,maxW,lh,maxLines)=>{
  const todas=linhas(txt);
  for(const linha of (textoIntegral?todas:todas.slice(0,maxLines))){
   ctx.fillText(linha,x,y);y+=lh;
  }
  return y;
 };

 ctx.fillStyle='#f8fafc';
 ctx.font='800 '+(isStories?46:40)+'px Inter, system-ui, sans-serif';
 let y=wrap(titulo,72,topPad+64,W-144,isStories?58:50,2)+(isStories?28:16);

 if(Array.isArray(kpis)&&kpis.length){
  const list=kpis.slice(0,4);
  const kw=(W-144-(list.length-1)*12)/list.length;
  list.forEach(([lbl,val],i)=>{
   const x=72+i*(kw+12);
   ctx.fillStyle='rgba(255,255,255,0.05)';ctx.fillRect(x,y,kw,118);
   ctx.strokeStyle='rgba(255,255,255,0.12)';ctx.lineWidth=1.5;ctx.strokeRect(x,y,kw,118);
   ctx.fillStyle='#94a3b8';ctx.font='600 18px Inter, system-ui, sans-serif';ctx.fillText(String(lbl),x+16,y+40);
   ctx.fillStyle='#f8fafc';ctx.font='800 26px Inter, system-ui, sans-serif';ctx.fillText(String(val),x+16,y+88);
  });
  y+=isStories?178:158;
 }

 const bodyFont=isStories?26:23,headFont=isStories?28:25,lh=isStories?42:35;
 for(const p of (paragrafos||[])){
  if(!textoIntegral&&y>H-(isStories?190:140))break;
  const s=String(p||'').trim();if(!s)continue;
  const isHead=ehCabecalho(s);
  ctx.fillStyle=isHead?'#f5d07a':'#cbd5e1';
  ctx.font=(isHead?'700 '+headFont:'500 '+bodyFont)+'px Inter, system-ui, sans-serif';
  y=wrap(s,72,y,W-144,lh,isStories?6:4)+(isHead?10:14);
 }

 const footY=H-(isStories?130:98);
 ctx.strokeStyle='rgba(255,255,255,0.12)';ctx.beginPath();ctx.moveTo(72,footY);ctx.lineTo(W-72,footY);ctx.stroke();
 ctx.fillStyle='#94a3b8';ctx.font='600 18px Inter, system-ui, sans-serif';
 ctx.fillText(assinaturaPub()+' · Simulado e educativo (não é recomendação).',72,footY+38);
 if(slideInfo){
  ctx.fillStyle='#d4af6a';ctx.font='700 20px Inter, system-ui, sans-serif';
  ctx.fillText(slideInfo,W-72-ctx.measureText(slideInfo).width,footY+38);
 }

 const dataUrl=cv.toDataURL('image/png');
 const fn=filename||('diario-trader-'+new Date().toISOString().slice(0,10)+'.png');
 const outName=isStories?fn.replace(/\.png$/,'-stories.png'):fn;
 if(slideInfo){
  const a=document.createElement('a');a.href=dataUrl;a.download=outName;a.click();
  return true;
 }
 mostrarPreviewPngModal(dataUrl,outName);
 return true;
}

function mostrarPreviewPngModal(dataUrl,filename){
 if(typeof document==='undefined')return;
 document.getElementById('rtq-png-modal')?.remove();
 const ov=document.createElement('div');
 ov.id='rtq-png-modal';
 ov.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(4,7,14,.96);display:flex;flex-direction:column;align-items:center;padding:max(14px,env(safe-area-inset-top)) 14px max(20px,env(safe-area-inset-bottom));overflow:auto;-webkit-overflow-scrolling:touch;gap:12px';
 ov.innerHTML='<div style="width:100%;max-width:480px;display:flex;gap:10px;align-items:center">'+
  '<button type="button" data-rtq-png-close="1" style="min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgb(var(--gf-nv2,22 27 38)/1);color:#f8fafc;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">← Voltar</button>'+
  '<button type="button" data-rtq-png-share="1" style="flex:1;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(212,175,105,.55);background:linear-gradient(180deg,rgb(var(--gf-nv4,38 45 61)/1),rgb(var(--gf-nv2,21 25 35)/1));color:var(--gf-amb-tx,#fde68a);font:700 14px Inter,system-ui,sans-serif;cursor:pointer">Compartilhar / salvar</button></div>'+
  '<img src="'+dataUrl+'" alt="Card PNG" style="width:100%;max-width:480px;height:auto;border-radius:14px;border:1px solid rgba(255,255,255,.14);box-shadow:0 18px 48px rgba(0,0,0,.6)">'+
  '<p style="margin:0;max-width:480px;text-align:center;font:500 12.5px/1.4 Inter,system-ui,sans-serif;color:#94a3b8">No iPhone: toque em Compartilhar / salvar → Salvar imagem, ou segure o dedo sobre o card.</p>';
 ov.addEventListener('click',async ev=>{
  if(ev.target.closest('[data-rtq-png-close]')||ev.target===ov){ov.remove();return;}
  if(ev.target.closest('[data-rtq-png-share]')){
   try{
    const res=await fetch(dataUrl);
    const blob=await res.blob();
    const file=new File([blob],filename,{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
     await navigator.share({files:[file],title:'Diário de Trader'});
     return;
    }
   }catch(err){if(err&&err.name==='AbortError')return;}
   const a=document.createElement('a');a.href=dataUrl;a.download=filename;a.click();
  }
 });
 document.body.appendChild(ov);
}

function gerarCardPublicacaoPng(tipo='bomdia'){
 const dtIso=new Date().toISOString().slice(0,10);
 if(tipo==='bomdia'){
  const bd=gerarBomDiaMercado(__bdCache);
  return desenharSlideCanvas({
   textoIntegral:true, kicker:'DIÁRIO DE TRADER · BOM DIA MERCADO',dataStr:bd.dataStr,titulo:bd.tomAsia,
   kpis:bd.kpis.slice(0,4),
   paragrafos:bd.textoWhatsapp.replace(/[*_]/g,'').split('\n').filter(l=>l.trim()),
   filename:'bom-dia-mercado-'+dtIso+'.png'
  });
 }
 if(tipo==='fechamento'){
  const fc=gerarFechamentoPregao(__ultRows,__bdCache);
  return desenharSlideCanvas({
   kicker:'DIÁRIO DE TRADER · FECHAMENTO DO PREGÃO',dataStr:fc.dataStr,titulo:fc.tom,
   kpis:fc.kpis,
   paragrafos:fc.textoWhatsapp.replace(/[*_]/g,'').split('\n').filter(l=>l.trim()),
   filename:'fechamento-pregao-'+dtIso+'.png'
  });
 }
 const rel=gerarRelatorioPeriodo(tipo);
 return desenharSlideCanvas({
  kicker:'DIÁRIO DE TRADER · MESA QUANTITATIVA',dataStr:rel.dataStr,
  titulo:tipo==='mensal'?'Boletim Mensal · 6 Carteiras Quant':'Boletim Semanal · 6 Carteiras Quant',
  kpis:[['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs B3',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs Macro',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%']],
  paragrafos:rel.texto.split('\n').filter(l=>l.trim()&&!/^={5,}/.test(l.trim())),
  filename:'mesa-quant-'+tipo+'-'+dtIso+'.png'
 });
}

function gerarCarrosselPng(modo='semanal'){
 const rel=gerarRelatorioPeriodo(modo==='mensal'?'mensal':'semanal');
 const dtIso=new Date().toISOString().slice(0,10);
 const pref='carrossel-'+modo+'-'+dtIso;
 const slides=[
  {
   kicker:'MESA QUANTITATIVA · CAPA',titulo:(modo==='mensal'?'Boletim Mensal':'Boletim Semanal')+' · 6 Carteiras Auditáveis',
   kpis:[['Carteira BR',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['Alpha IBOV',(rel.bench.alphaIbov>=0?'+':'')+fmt(rel.bench.alphaIbov,2)+'pp'],['Ações EUA',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['Regime',rel.regime?.rotulo||'Neutro']],
   paragrafos:['Seleção 100% determinística por código: Saúde Financeira 0–5, Piotroski F-Score, Magic Formula e All Weather.','Deslize para ver as maiores altas, as quedas (transparência total) e o radar tático de Swing Trade e Opções.']
  },
  {
   kicker:'CARTEIRA BR · DESTAQUES DE ALTA',titulo:'Top 3 Maiores Altas do Período',
   kpis:rel.melhores.map(x=>[x.ticker,(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,1)+'%']),
   paragrafos:rel.melhores.length?rel.melhores.map((x,i)=>(i+1)+') '+x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,2)+'%) — '+(x.explicacao||x.motivo)):['Carteira recém-montada aguardando próximos pregões.']
  },
  {
   kicker:'TRANSPARÊNCIA · GESTÃO DE RISCO',titulo:'Maiores Quedas e Drawdown Controlado',
   kpis:[['Max Drawdown',fmt(rel.bench.maxDdPct,2)+'%'],['IBOV',(rel.bench.ibovPct>=0?'+':'')+fmt(rel.bench.ibovPct,2)+'%'],['CDI','+'+fmt(rel.bench.cdiPct,2)+'%']],
   paragrafos:rel.piores.length?rel.piores.map((x,i)=>(i+1)+') '+x.ticker+' ('+(x.retornoPct>=0?'+':'')+fmt(x.retornoPct,2)+'%) — Monitorada pela regra de histerese mensal (sai apenas se perder Top 25 ou Saúde < 2,5).'):['Sem quedas registradas até o momento.']
  },
  {
   kicker:'RADAR TÁTICO · SWING TRADE & OPÇÕES',titulo:'Forward Test e Travas de Risco Definido',
   kpis:[['Sinais Swing',rel.metSwing.total],['Abertas',rel.metSwing.abertas],['Travas Opções',rel.opsAtv.length],['Profit',rel.opsProfit+' reais']],
   paragrafos:['Swing Trade: acerto '+(rel.metSwing.winRate!=null?fmt(rel.metSwing.winRate,1)+'%':'em formação')+' · Expectativa '+(rel.metSwing.expectancyR!=null?fmt(rel.metSwing.expectancyR,2)+'× risco':'N/D')+' (regra stop-first conservadora).','Opções: 100% travas verticais de risco definido (Call/Put) — zero venda descoberta.']
  },
  {
   kicker:'MULTI-ATIVO · RESUMO EXECUTIVO',titulo:'Todas as 6 Carteiras em Um Só Painel',
   kpis:[['BR (12)',(rel.retMensal>=0?'+':'')+fmt(rel.retMensal,2)+'%'],['EUA (10)',(rel.retUS>=0?'+':'')+fmt(rel.retUS,2)+'%'],['FIIs (8)',(rel.retFii>=0?'+':'')+fmt(rel.retFii,2)+'%'],['ETFs',(rel.retEtf>=0?'+':'')+fmt(rel.retEtf,2)+'%']],
   paragrafos:['1) Ações BR: Top 12 pesos iguais · 1 código por empresa.','2) Ações EUA: Top 10 em dólar (S&P / Nasdaq).','3) FIIs B3: Top 8 Tijolo + Papel com renda mensal isenta.','4) ETFs All Weather: alocação macro ajustada ao regime de mercado.']
  }
 ];
 slides.forEach((sl,idx)=>{
  setTimeout(()=>{
   desenharSlideCanvas({...sl,dataStr:rel.dataStr,slideInfo:(idx+1)+' / '+slides.length,filename:pref+'-slide-'+(idx+1)+'.png'});
  },idx*180);
 });
 return slides.length;
}

function listarOportunidadesPorEstrategia(stratId){
 return lsGet(K.TEC,[]).filter(t=>t.status==='ativa'&&t.estrategia===stratId).map(t=>({
  ticker:t.ticker,market:t.market,tf:t.tf,score:t.originais?.nota,rr:t.originais?.rr
 }));
}

/** v1805: repinta todo estúdio que está na tela (o botão "Atualizar agora" da gaveta ficava em "Atualizando…"). Volta quantos repintou. */
function repintarEstudios(){
 if(typeof document==='undefined'||!document.querySelectorAll)return 0;
 let n=0;
 for(const el of document.querySelectorAll('[data-rtq-estudio]')){
  const m=el.dataset?.rtqEstudio==='fechamento'?'fechamento':'bomdia';
  el.innerHTML=corpoEstudioJornal(m);n++;
 }
 return n;
}
function repintarEstudioUi(){
 const host=typeof document!=='undefined'?document.getElementById('jr-estudio-host'):null;
 if(host&&!host.hidden&&host.dataset.jrModo){
  host.innerHTML=renderEstudioJornal(host.dataset.jrModo);
  return;
 }
 if(repintarEstudios())return;
 redesenhar1752();
}

if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{
  const pubInp=e.target?.closest?.('[data-rtq-pub-inp]');
  if(pubInp){
   const cfg=getPubConfig();
   cfg[pubInp.dataset.rtqPubInp]=String(pubInp.value||'').trim();
   lsSet(K.PUB,cfg);
   repintarEstudioUi();
   return;
  }
  const patInp=e.target?.closest?.('[data-rtq-patr]');
  if(patInp){
   setPatrimonio(patInp.dataset.rtqPatr,Math.max(0,Number(patInp.value)||0));
   redesenhar1752();
   return;
  }
  const capInp=e.target?.closest?.('[data-rtq-capop]');
  if(capInp){
   setCapitalOp(capInp.dataset.rtqCapop,Math.max(0,Number(capInp.value)||0));
   redesenhar1752();
   return;
  }
  const rfVal=e.target?.closest?.('[data-rtq-rfsim-val]');
  if(rfVal){
   const cur=getRfSimCfg();cur.valor=Math.max(100,Number(rfVal.value)||50000);
   lsSet('diario-rf-sim-v1322',cur);
   redesenhar1752();
   return;
  }
  const inp=e.target?.closest?.('[data-rtq-aporte-inp]');
  if(!inp)return;
  const k=inp.dataset.rtqAporteInp,v=Math.max(0,Number(inp.value)||0);
  const ap=getAportes();ap[k]=v;lsSet(K.APORTE,ap);
  redesenhar1752();
 });
 document.addEventListener('click',e=>{
  const el=e.target?.closest?.('[data-rtq-rfsim-preset],[data-rtq-rfsim-perfil],[data-rtq-tg-toggle],[data-rtq-tg-boletim],[data-rtq-diario-sw],[data-rtq-diario-op],[data-rtq-sinal-armar],[data-rtq-sinal-trava],[data-rtq-patr-set],[data-rtq-sub],[data-rtq-aurea],[data-rtq-rebal],[data-rtq-dossie-pdf],[data-rtq-tg-op],[data-rtq-tg-sw],[data-rtq-tg-obs],[data-rtq-limpar-fora],[data-rtq-fechar-sw],[data-rtq-del-sw],[data-rtq-relp],[data-rtq-copiar-rel],[data-rtq-thread-rel],[data-rtq-pdf-rel],[data-rtq-png-rel],[data-rtq-carrossel-rel],[data-rtq-bd-refresh],[data-rtq-profit-opc],[data-rtq-aporte-preset],[data-rtq-pub-fmt],[data-rtq-liqmin],[data-rtq-del-man],[data-rtq-recomeco-baixar]');
  if(!el)return;
  e.preventDefault();
  if(el.hasAttribute('data-rtq-recomeco-baixar')){recomecoBaixarCopia();return;}
  if(el.dataset.rtqRfsimPreset||el.dataset.rtqRfsimPerfil){
   const cur=getRfSimCfg();
   if(el.dataset.rtqRfsimPreset)cur.valor=Math.max(100,Number(el.dataset.rtqRfsimPreset)||50000);
   if(el.dataset.rtqRfsimPerfil&&RF_PERFIS[el.dataset.rtqRfsimPerfil])cur.perfil=el.dataset.rtqRfsimPerfil;
   lsSet('diario-rf-sim-v1322',cur);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqTgToggle){
   try{localStorage.setItem(TG_AUTO_KEY,tgAutoOn()?'0':'1');}catch{}
   if(typeof root.toast==='function')root.toast(tgAutoOn()?'Envio automático ao Telegram ativado.':'Envio automático ao Telegram pausado.');
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqTgBoletim){
   tgSyncWatchlistCvm();
   el.disabled=true;const txt0=el.textContent;el.textContent='Enviando…';
   tgEnviarBoletimCarteira(true).then(r=>{
    el.disabled=false;
    el.textContent=r?.ok?'Boletim enviado!':(r?.motivo==='telegram_nao_configurado'?'Config. secrets':'Erro');
    setTimeout(()=>{el.textContent=txt0;},2800);
   }).catch(()=>{el.disabled=false;el.textContent=txt0;});
   return;
  }
  if(el.dataset.rtqDiarioSw){
   const t=(lsGet(K.TEC,[])||[]).find(x=>x&&x.id===el.dataset.rtqDiarioSw);
   if(!t)return;
   const o=t.originais||{};
   try{
    if(typeof root.showSheet==='function'){
     const dtNow=typeof root.loc==='function'?root.loc().slice(0,16):new Date().toISOString().slice(0,16);
     root.AUTO=0;root.isNew=1;root.QM=0;
     root.T={id:Date.now().toString(36),tipo:'A',dt:dtNow,ativo:t.ticker,side:t.dir==='sell'?'V':'C',entry:String(o.entrada||''),stop:String(o.stop||''),target:String(o.alvos?.[1]||o.alvos?.[0]||''),exit:'',qty:'',pv:'1',rules:'',err:'Nenhum',estr:'Swing · '+(t.estrategia||'Mesa Quant')};
     root.orig={};
     root.showSheet();
    }else if(typeof root.toast==='function')root.toast('Abra a aba Trades para lançar '+t.ticker+'.');
   }catch{}
   return;
  }
  if(el.dataset.rtqDiarioOp){
   const op=(lsGet(K.OPCOES,[])||[]).find(x=>x&&x.id===el.dataset.rtqDiarioOp);
   if(!op)return;
   try{
    if(typeof root.showSheet==='function'){
     const dtNow=typeof root.loc==='function'?root.loc().slice(0,16):new Date().toISOString().slice(0,16);
     const tp=Array.isArray(op.pernas)&&op.pernas.length?op.pernas[0].tipo:op.direcao==='baixa'?'P':'C';
     // v1501: estruturas com pernas levam cada perna com o próprio prêmio (borboleta: a perna central vale 2 lotes)
     const legs=Array.isArray(op.pernas)&&op.pernas.length
      ?op.pernas.map((p,i)=>({id:'l'+Date.now().toString(36)+i,tp:p.tipo,lado:p.lado>0?'C':'V',k:p.k,venc:op.vencimento,pr:p.premio,q:100*(p.qtd||1)}))
      :[
      {id:'l'+Date.now().toString(36)+'0',tp,lado:'C',k:op.strikeCompra,venc:op.vencimento,pr:op.debito,q:100},
      {id:'l'+Date.now().toString(36)+'1',tp,lado:'V',k:op.strikeVenda,venc:op.vencimento,pr:0,q:100}
     ];
     root.AUTO=0;root.isNew=1;root.QM=0;
     root.T={id:Date.now().toString(36),tipo:'O',dt:dtNow,ativo:op.codCompra||op.ticker,sub:op.ticker,side:N(op.credito)>0?'V':'C',ot:tp,strike:String(op.strikeCompra||legs[0].k||''),venc:op.vencimento||'',spot:String(op.spotAtual||op.spotEntrada||''),entry:String((N(op.credito)>0?op.credito:op.debito)||''),stop:'',target:String(op.ganhoMax??''),exit:'',qty:'100',pv:'1',rules:'',err:'Nenhum',estr:op.estrutura||'Trava Mesa Quant',legs};
     root.orig={};
     root.showSheet();
    }else if(typeof root.toast==='function')root.toast('Abra a aba Trades para lançar a trava de '+op.ticker+'.');
   }catch{}
   return;
  }
  if(el.dataset.rtqSinalArmar||el.dataset.rtqSinalTrava){
   const [tk,dir]=String(el.dataset.rtqSinalArmar||el.dataset.rtqSinalTrava).split('|');
   const r=el.dataset.rtqSinalArmar?armarSinalNoSwing(tk,dir):adicionarTravaDoSinal(tk,dir);
   const msg=r.ok?(el.dataset.rtqSinalArmar?tk+' armado no Swing: entra se romper o gatilho no pregão.':'Trava de '+tk+' adicionada à carteira de Opções.'):(r.erro||Object.values(r.erros||{})[0]||'Não foi possível.');
   if(typeof root.toast==='function')root.toast(msg);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqDelMan){
   const o=setupsManuais().find(x=>x.id===el.dataset.rtqDelMan);
   if(o&&typeof confirm==='function'&&!confirm('Remover o setup manual de '+o.ticker+'?'))return;
   removerSetupManual(el.dataset.rtqDelMan);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqPatrSet){
   setPatrimonio(el.dataset.rtqPatrSet,el.dataset.rtqVal);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqLiqmin){
   setCapitalOp('liqMinSwing',Number(el.dataset.rtqLiqmin)||CAPITAL_PADRAO.liqMinSwing);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqLimparFora){
   const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]);
   const idsRemover=new Set(tecs.filter(t=>t&&t.status==='ativa'&&foiCriadaForaDoPregao(t.criadaEm,t.market||'BR')).map(t=>t.id));
   if(idsRemover.size){
    lsSet(K.TEC,tecs.filter(t=>!idsRemover.has(t.id)));
    lsSet(K.FWD,fwds.filter(f=>!idsRemover.has(f.teseId)));
    redesenhar1752();
   }
   return;
  }
  if(el.dataset.rtqDelSw){
   const id=el.dataset.rtqDelSw;
   lsSet(K.TEC,(lsGet(K.TEC,[])||[]).filter(t=>t&&t.id!==id));
   lsSet(K.FWD,(lsGet(K.FWD,[])||[]).filter(f=>f&&f.teseId!==id));
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqFecharSw){
   const id=el.dataset.rtqFecharSw;
   const tecs=lsGet(K.TEC,[]),fwds=lsGet(K.FWD,[]);
   const t=tecs.find(x=>x&&x.id===id&&x.status==='ativa');
   if(!t)return;
   const o=t.originais||{},cv=cotVivo(t.ticker,t.cotacaoAtual);
   const exitPx=R(cv.px??t.cotacaoAtual??o.entrada,2);
   const agora=new Date().toISOString(),agoraMs=Date.now();
   const dir=t.dir==='sell'?-1:1;
   const cost=(o.entrada||0)*(o.costBps||28)/10000;
   const risk=Math.max(0.01,Math.abs((o.entrada||0)-(o.stop||0))+cost);
   const pnl=(exitPx-(o.entrada||exitPx))*dir-cost;
   t.status='encerrada_manual';t.cotacaoAtual=exitPx;t.resultadoR=R(pnl/risk,2);t.motivoEncerramento='manual';t.encerradaEm=agora;
   const fw=fwds.find(f=>f.teseId===t.id&&f.status==='aberta');
   if(fw){
    fw.status='encerrada';fw.saida=exitPx;fw.motivo='manual';fw.resultadoR=t.resultadoR;fw.encerradaEm=agora;
    fw.duracaoDias=R(Math.max(0.1,(agoraMs-Date.parse(fw.abertaEm||t.criadaEm||agora))/86400000),1);
   }
   lsSet(K.TEC,tecs);lsSet(K.FWD,fwds);
   tgEnviarEvento({
    id:'swg-man-out-'+t.id+'-'+agoraMs,tipo:'saida',forcar:true,
    payload:{
     categoria:'swing',ticker:t.ticker,market:t.market||'BR',criadaEm:t.criadaEm,encerradaEm:agora,
     duracaoDias:fw?.duracaoDias??R(Math.max(0.1,(agoraMs-Date.parse(t.criadaEm||agora))/86400000),1),
     entrada:o.entrada,saida:exitPx,stop:o.stop,alvo:o.alvos?.[1]||o.alvos?.[0],
     resultadoR:t.resultadoR,retornoPct:o.entrada>0?R(((exitPx/o.entrada)-1)*100,2):null,
     mfeR:t.mfeR,maeR:t.maeR,motivo:'manual',explicacaoOriginal:t.explicacao||'',
     pulso:root.__pulsoSnap||null
    }
   });
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqTgObs){
   const obs=(lsGet(K.OBS,[])||[]).find(x=>x.id===el.dataset.rtqTgObs);
   if(!obs)return;
   el.disabled=true;el.textContent='Enviando…';
   const reg=lsGet(K.REGIME,null);
   tgEnviarEvento({
    id:'obs-man-'+obs.id+'-'+Date.now(),tipo:'observacao',forcar:true,
    payload:{
     categoria:'observacao',ticker:obs.ticker,empresa:obs.empresa||obs.ticker,market:obs.market||'BR',criadaEm:obs.criadaEm,
     precoAtual:obs.precoAtual,rompimento:obs.rompimento,gatilho:obs.gatilho??obs.rompimento,distRompPct:obs.distRompPct,
     stop:obs.stop,alvo1:obs.alvo1,alvo2:obs.alvo2,rr:obs.rr,
     dir:obs.dir||'buy',
     setup:obs.tipoSetup==='pullback'?{tipo:'pullback',dir:obs.dir||'buy',candleRef:obs.candleRef,topo:obs.topo,fundoCorrecao:obs.fundoCorrecao,retracaoPct:obs.retracaoPct,barrasCorrecao:obs.barrasCorrecao,atr14:obs.atr14,mm20:obs.mm20}:null,
     explicacao:obs.explicacao||'',regime:reg?.rotulo||'',pulso:root.__pulsoSnap||null
    }
   }).then(r=>{
    el.textContent=r?.ok?'✓ Enviado!':(r?.motivo==='telegram_nao_configurado'?'Config. secrets':'Erro');
    setTimeout(()=>{el.disabled=false;el.textContent='✈ Telegram';},2800);
   });
   return;
  }
  if(el.dataset.rtqTgOp){
   const op=(lsGet(K.OPCOES,[])||[]).find(x=>x.id===el.dataset.rtqTgOp);
   if(!op)return;
   el.disabled=true;el.textContent='Enviando…';
   const reg=lsGet(K.REGIME,null);
   tgEnviarEvento({
    id:'opc-man-'+op.id+'-'+Date.now(),tipo:'entrada',forcar:true,
    payload:{
     categoria:'opcoes',ticker:op.ticker,empresa:op.empresa,market:'BR',criadaEm:op.criadaEm,
     estrutura:op.estrutura,vencimento:op.vencimento,fonte:op.fonte,
     codCompra:op.codCompra,codVenda:op.codVenda,strikeCompra:op.strikeCompra,strikeVenda:op.strikeVenda,
     spotEntrada:op.spotEntrada,riscoMax:op.riscoMax,ganhoMax:op.ganhoMax,breakeven:op.breakeven,
     payoff:op.payoff,ivCompra:op.ivCompra,tese:op.tese,explicacao:op.explicacao,
     direcao:op.direcao,debito:op.debito,...camposEstruturaTg(op),
     regime:reg?.rotulo||'',pulso:root.__pulsoSnap||null
    }
   }).then(r=>{
    el.textContent=r?.ok?'✓ Enviado!':(r?.motivo==='telegram_nao_configurado'?'Config. secrets':'Erro');
    setTimeout(()=>{el.disabled=false;el.textContent='✈ Telegram';},2800);
   });
   return;
  }
  if(el.dataset.rtqTgSw){
   const t=(lsGet(K.TEC,[])||[]).find(x=>x.id===el.dataset.rtqTgSw);
   if(!t)return;
   el.disabled=true;el.textContent='Enviando…';
   const o=t.originais||{},reg=lsGet(K.REGIME,null);
   tgEnviarEvento({
    id:'swg-man-'+t.id+'-'+Date.now(),tipo:'entrada',forcar:true,
    payload:{
     categoria:'swing',ticker:t.ticker,empresa:t.empresa||t.ticker,market:t.market||'BR',criadaEm:t.criadaEm,
     entrada:o.entrada,stop:o.stop,alvo1:o.alvos?.[0],alvo2:o.alvos?.[1]||o.alvos?.[0],rr:o.rr,
     confluencias:t.confluencias||[],explicacao:t.explicacao||t.motivo||'',
     regime:reg?.rotulo||'',pulso:root.__pulsoSnap||null
    }
   }).then(r=>{
    el.textContent=r?.ok?'✓ Enviado!':(r?.motivo==='telegram_nao_configurado'?'Config. secrets':'Erro');
    setTimeout(()=>{el.disabled=false;el.textContent='✈ Telegram';},2800);
   });
   return;
  }
  if(el.dataset.rtqDossiePdf){
   exportarDossieCarteirasPdf(el.dataset.rtqDossiePdf);
   return;
  }
  if(el.dataset.rtqPubFmt){
   const cfg=getPubConfig();
   cfg.formato=el.dataset.rtqPubFmt==='stories'?'stories':'feed';
   lsSet(K.PUB,cfg);
   repintarEstudioUi();
   return;
  }
  if(el.dataset.rtqBdRefresh){
   el.textContent='Atualizando...';
   carregarDadosBomDia(true).finally(()=>{repintarEstudioUi()});
   return;
  }
  if(el.dataset.rtqPngRel){
   gerarCardPublicacaoPng(el.dataset.rtqPngRel);
   return;
  }
  if(el.dataset.rtqCarrosselRel){
   gerarCarrosselPng(el.dataset.rtqCarrosselRel);
   el.textContent='Baixando 5 PNGs...';
   setTimeout(()=>{el.textContent='Carrossel (5 PNGs)'},2200);
   return;
  }
  if(el.dataset.rtqThreadRel){
   const txt=formatarThreadX(el.dataset.rtqThreadRel);
   try{navigator.clipboard.writeText(txt);el.textContent='Thread copiada';setTimeout(()=>{el.textContent='Copiar Thread X'},1800)}catch{prompt('Copie a Thread:',txt)}
   return;
  }
  if(el.dataset.rtqAportePreset){
   const k=el.dataset.rtqAportePreset,v=Math.max(0,Number(el.dataset.rtqVal)||0);
   const ap=getAportes();ap[k]=v;lsSet(K.APORTE,ap);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqSub){
   if(MESAS_1752.includes(el.dataset.rtqSub)){root.DiarioTecnico?.abrirMesa?.('br',{tec:'swing',opcoes:'opcoes',dt:'dt'}[el.dataset.rtqSub]);return;}
   lsSet(K.SUB,el.dataset.rtqSub);
   if(el.dataset.rtqSub==='opcoes'&&typeof root.opgCarrega==='function'&&(!root.OPG?.rows||!root.OPG.rows.length)){
    Promise.resolve(root.opgCarrega(false)).finally(()=>{
     if(__ultRows&&__ultRows.length)syncRadarOpcoes(__ultRows,{market:'BR'});
     redesenhar1752();
    });
   }
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqProfitOpc){
   const run=()=>{
    if(__ultRows&&__ultRows.length)syncRadarOpcoes(__ultRows,{market:'BR'});
    salvarNuvemMesa(true);
    redesenhar1752();
   };
   if(typeof root.opgCarrega==='function'){
    el.textContent='Sincronizando Profit...';
    Promise.resolve(root.opgCarrega(true)).finally(run);
   }else{run();}
   return;
  }
  if(el.dataset.rtqRelp){
   lsSet(K.REL,el.dataset.rtqRelp);
   redesenhar1752();
   return;
  }
  if(el.dataset.rtqCopiarRel){
   const modo=el.dataset.rtqCopiarRel;
   const txt=modo==='bomdia'?gerarBomDiaMercado(__bdCache).textoWhatsapp
    :modo==='fechamento'?gerarFechamentoPregao(__ultRows,__bdCache).textoWhatsapp
    :gerarRelatorioPeriodo(modo).texto;
   try{navigator.clipboard.writeText(txt);el.textContent='Copiado p/ WhatsApp';setTimeout(()=>{el.textContent='Copiar p/ WhatsApp'},1800)}catch{prompt('Copie o texto:',txt)}
   return;
  }
  if(el.dataset.rtqPdfRel){
   exportarRelatorioPdf(el.dataset.rtqPdfRel);
   return;
  }
  if(el.dataset.rtqRebal){
   const somenteUS=lsGet(K.SUB,'geral')==='us';
   const origTxt=el.textContent;
   el.disabled=true;el.textContent='Atualizando…';
   const hora=()=>new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
   const finalizar=()=>{el.disabled=false;el.textContent=origTxt;};
   const tarefas=[];
   if(typeof root.DiarioAnalisesPlus?.carregarConsensoBtc==='function')tarefas.push(Promise.resolve(root.DiarioAnalisesPlus.carregarConsensoBtc(true)).catch(()=>null));
   if(typeof root.DiarioAnalisesPlus?.carregarCvmReleases==='function')tarefas.push(Promise.resolve(root.DiarioAnalisesPlus.carregarCvmReleases(true)).catch(()=>null));
   if(typeof root.DiarioAnalisesPlus?.carregarUS==='function')tarefas.push(Promise.resolve(root.DiarioAnalisesPlus.carregarUS(true)).catch(()=>null));
   if(typeof root.cqPonte==='function'&&((typeof SESS!=='undefined'&&SESS)||root.SESS)?.uid)tarefas.push(Promise.resolve(root.cqPonte()).catch(()=>null));
   if(typeof root.opgCarrega==='function'&&(!root.OPG?.rows||!root.OPG.rows.length))tarefas.push(Promise.resolve(root.opgCarrega(false)).catch(()=>null));
   const timeout=new Promise(res=>setTimeout(res,4000));
   Promise.race([Promise.allSettled(tarefas),timeout]).finally(()=>{
    if(typeof root.DiarioAnalisesPlus?.aplicaProfit==='function')root.DiarioAnalisesPlus.aplicaProfit();
    const usRows=root.DiarioAnalisesPlus?.estadoUS?.()?.rows||__ultOpts?.us||null;
    let resM=null,resUS=null;
    if(Array.isArray(usRows)&&usRows.length)resUS=rebalancearCarteiraUS(usRows,{forcar:true,zerarHisterese:true});
    if(!somenteUS&&__ultRows&&__ultRows.length){
     resM=syncMesaQuant(__ultRows,{market:'BR',forcar:true,zerarHisterese:true,us:usRows||undefined});
    }
    const ent=resM?.mensal?.rebalanceamentos?.[0]?.entradas?.length||0;
    const sai=resM?.mensal?.rebalanceamentos?.[0]?.saidas?.length||0;
    const trocas=Math.max(ent,sai);
    const nBr=resM?.mensal?.posicoes?.length??(lsGet(K.MENSAL,null)?.posicoes?.length||0);
    const nUs=resUS?.posicoes?.length??(lsGet(K.US,null)?.posicoes?.length||0);
    __rebalMsg={ts:Date.now(),txt:'✓ Rebalanceado às '+hora()+' · BR: '+nBr+' posições ('+(trocas?trocas+' troca(s)':'Top 12 inalterado · 0 trocas')+') · EUA: '+nUs+' posições · Consenso, BTC, CVM e Profit atualizados.'};
    if(!somenteUS&&(!__ultRows||!__ultRows.length)&&typeof root.DiarioAnalisesPlus?.garantirDados==='function'){
     root.DiarioAnalisesPlus.garantirDados().then(()=>{redesenhar1752()}).finally(finalizar);
    }else{
     redesenhar1752();
     finalizar();
    }
   });
   return;
  }
  if(el.dataset.rtqAurea&&typeof root.DiarioConselhoIA==='function'){
   const tk=el.dataset.rtqAurea,tipo=el.dataset.rtqTipo||'ativo';
   const ed=tipo==='munger'?'munger':tipo==='opcoes'?'livermore':'ativo';
   const pr=tipo==='munger'
    ?'Faça avaliação crítica rigorosa (inversão de risco, falhas estruturais, qualidade do lucro e gatilho de invalidação) para a tese monitorada de '+tk+'.'
    :tipo==='opcoes'
    ?'Avalie a trava vertical de risco definido montada em '+tk+': spot, strike comprado, breakeven e strike vendido com as distâncias em %, débito como risco máximo e dias úteis até o vencimento. Sem venda descoberta.'
    :'Faça parecer objetivo de acompanhamento da tese técnica monitorada de '+tk+' (estrutura, força relativa, risco/retorno e condição de invalidação).';
   const mc=dadosMotorCard(tk,tipo,lsGet(K.SUB,'geral'));
   const titulo=(tipo==='munger'?'Munger Crítico · ':tipo==='opcoes'?'Opções · ':'Acompanhamento Áurea · ')+tk;
   // v1293: no Swing, a Áurea recebe o mesmo técnico do Telegram (volume relativo, ATR, pivôs) — leitura pública com cache na Cloudflare.
   if(mc&&mc.motor==='tecnico'&&!el.disabled){
    const rot=el.textContent;el.disabled=true;el.textContent='Lendo gráfico…';
    const d=mc.dados,limite=new Promise(res=>setTimeout(()=>res({tecnico:null}),8000));
    Promise.race([tgBuscarCandlesEAnalise(d.ticker,d.market||'BR',d.entrada??d.gatilho??d.rompimento,d.stop,d.alvo1,d.alvo2),limite])
     .then(r=>{if(r?.tecnico)d.tecnico=r.tecnico;})
     .catch(()=>{})
     .finally(()=>{el.disabled=false;el.textContent=rot;root.DiarioConselhoIA(ed,titulo,pr,undefined,mc);});
    return;
   }
   root.DiarioConselhoIA(ed,titulo,pr,undefined,mc);
  }
 });
}

/* ---------- v1188: PAINEL EXECUTIVO — RESUMO DA MESA (TOP 3 CONVICÇÕES + ALERTAS + MUDANÇAS) ---------- */
function resumoExecutivoMesa(opts={}){
 const mens=opts.mensal||lsGet(K.MENSAL,null);
 const tecs=opts.tecs||lsGet(K.TEC,[]);
 const regime=opts.regime||lsGet(K.REGIME,null)||{codigo:'neutro',rotulo:'Neutro / Seletivo'};
 const posM=Array.isArray(mens?.posicoes)?mens.posicoes:[];
 const tecAtv=(Array.isArray(tecs)?tecs:[]).filter(t=>t&&t.status==='ativa');
 const swMap=new Map(tecAtv.map(t=>[String(t.ticker||'').toUpperCase(),t]));

 // 1) Top 3 Convicções (prioriza ativos da Carteira Mensal com saúde forte e/ou confluência técnica)
 const conviccoes=[...posM].filter(p=>p&&p.ticker&&(p.saude5==null||p.saude5>=3.0)).sort((a,b)=>{
  const ca=swMap.has(a.ticker)?12:0,cb=swMap.has(b.ticker)?12:0;
  return (cb+(b.scoreMensal||0))-(ca+(a.scoreMensal||0));
 }).slice(0,3).map(p=>{
  const sw=swMap.get(p.ticker);
  const px=N(p.precoAtual??p.precoEntrada)||0;
  const inv=sw?.originais?.stop??(px>0?R(px*0.93,2):null);
  return {
   ticker:p.ticker,empresa:p.empresa||p.ticker,setor:p.setor||'',
   preco:px,justo:p.justo||null,saude5:p.saude5??null,fscore:p.fscore??null,
   dupla:!!sw,gatilho:sw?.originais?.entrada??px,invalidacao:inv,
   resumo:p.motivo||('Saúde '+fmt(p.saude5,2)+'/5')
  };
 });

 // 2) Top 3 Alertas (Carteira Real + Quant: concentração macro, balanço em 5d, queda >= 10% ou Value Trap)
 const alertas=[];
 const ex=posM.length?analisarExposicaoFatores(posM):null;
 if(ex?.alertas?.length){
  for(const al of ex.alertas)alertas.push({tipo:'concentracao',ticker:'CARTEIRA',texto:al});
 }
 const realMap=opts.realMap||carteiraRealMap();
 const tickersMonitor=[...new Set([...realMap.keys(),...posM.map(p=>p.ticker)])];
 for(const tk of tickersMonitor){
  const bal=proximoBalancoDias(tk,opts);
  if(bal.bloqueado){
   alertas.push({tipo:'balanco',ticker:tk,texto:tk+': divulgação de balanço em '+bal.diasAteBalanco+' dia(s) ('+bal.dataBalanco+') — risco de gap.'});
  }
 }
 for(const p of posM){
  if(N(p.retornoPct)!==null&&p.retornoPct<=-10){
   alertas.push({tipo:'drawdown',ticker:p.ticker,texto:p.ticker+': queda acumulada de '+fmt(p.retornoPct,1)+'% na posição — revisar tese e invalidação.'});
  }
 }

 // 3) Mudanças da Semana (último rebalanceamento e trocas recentes)
 const ultReb=Array.isArray(mens?.rebalanceamentos)&&mens.rebalanceamentos.length?mens.rebalanceamentos[0]:null;
 const saidasRec=Array.isArray(mens?.historico)?mens.historico.slice(0,3).map(h=>({ticker:h.ticker,motivo:h.motivoSaida||'Troca mensal',retornoPct:h.retornoPct})):[];
 const mudancas={
  mesRef:mens?.mesRef||null,
  entradas:Array.isArray(ultReb?.entradas)?ultReb.entradas.slice(0,5):[],
  saidas:saidasRec
 };
 return {
  regime:regime.rotulo||'Neutro / Seletivo',
  conviccoes,
  alertas:alertas.slice(0,3),
  mudancas,
  bench:mens?.bench||null
 };
}

/* ---------- v1191: TRACK RECORD AUDITÁVEL VIA GIT (dados-publicos/quant-track-record.json) ---------- */
let __trCache=null,__trBusca=false,__trEm=0;
/** Placar oficial: a mesma carteira para todos os aparelhos, calculada no servidor. Nunca grava por cima da carteira do aparelho. */
async function carregarTrackRecordAuditavel(url){
 if(__trCache&&Date.now()-__trCache.em<30*60000)return __trCache.d;
 if(typeof fetch!=='function'||__trBusca||Date.now()-__trEm<60000)return null;
 __trBusca=true;__trEm=Date.now();
 try{
  for(const u of url?[url]:['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/quant-track-record.json','./dados-publicos/quant-track-record.json'])try{
   const r=await fetch(u,{credentials:'omit'});if(!r.ok)continue;
   const d=await r.json();if(!placarValido(d))continue;
   __trCache={em:Date.now(),d};return d;
  }catch{}
  return null;
 }finally{__trBusca=false}
}
const placarValido=d=>!!d&&Number(String(d.versao||'').replace(/\D/g,''))>=1694&&Array.isArray(d.histBench)&&d.histBench.length>1&&d.histBench.every(p=>p.cart>0&&p.ibov>0&&p.cdi>0);
function renderPlacarOficial(){
 if(!__trCache&&typeof document!=='undefined'&&!root.DIARIO_DEMO)carregarTrackRecordAuditavel().then(d=>{if(d)try{document.dispatchEvent(new CustomEvent('diario:pullbacks-armados',{detail:{market:'BR'}}))}catch{}});
 const d=__trCache?.d;if(!d)return '';
 const h=d.histBench,a=h[0],z=h[h.length-1],q=k=>a?.[k]>0&&z?.[k]>0?R((z[k]/a[k]-1)*100,2):null,c=q('cart'),i=q('ibov'),dc=q('cdi'),sg=v=>v==null?'—':(v>=0?'+':'')+fmt(v,2)+'%',dt=x=>String(x||'').split('-').reverse().join('/'),pg=h.length-1;
 return '<section class="rtq-desk-banner" data-rtq-placar="1"><div><span class="rtq-desk-tag rtq-tag-mensal">PLACAR OFICIAL</span><strong>Desde '+E(dt(a.d))+': carteira '+sg(c)+', Ibovespa '+sg(i)+', CDI '+sg(dc)+'</strong></div>'+
  '<p>'+(pg<120?'<b>'+pg+' pregões ainda não provam nada.</b> Antes de uns 6 meses, a diferença pode ser só sorte. ':'')+'Só variação de preço, sem dividendos, custos e imposto. Quem sai da carteira continua contando no resultado. O Ibovespa já inclui dividendos.</p></section>'+renderBenchmarkSvg(h);
}

/* v1695 — Teste da carteira em vários anos (scripts/backtest-nota-carteira.mjs): o mesmo código do app, mês a mês. */
let __tesCart=null,__tesEm=0;
function carregarTesteCarteira(){
 if(__tesCart||typeof fetch!=='function'||typeof document==='undefined'||root.DIARIO_DEMO||Date.now()-__tesEm<60000)return;__tesEm=Date.now();
 (async()=>{for(const u of ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/backtest-carteira.json','./dados-publicos/backtest-carteira.json'])try{const r=await fetch(u,{credentials:'omit'});if(!r.ok)continue;const d=await r.json();if(d?.carteira&&d.ibovespa){__tesCart=d;document.dispatchEvent(new CustomEvent('diario:pullbacks-armados',{detail:{market:'BR'}}));return}}catch{}})();
}
function renderTesteCarteira(d=__tesCart){
 carregarTesteCarteira();if(!d?.carteira)return '';
 const s=(v,c=1)=>v==null?'—':(v>0?'+':v<0?'−':'')+fmt(Math.abs(v),c)+'%',mes=x=>String(x).slice(5,7)+'/'+String(x).slice(0,4),c=d.carteira,b=d.ibovespa,j=d.cdi,m=d.media_das_acoes,g=(a,z,n)=>a>z?'ganhou '+n:'perdeu '+n,q=d.quintos_ao_ano||[],p=d.poder?.scoreMensal;
 const frase=(c.ao_ano>b.ao_ano)===(c.ao_ano>j.ao_ano)?(c.ao_ano>b.ao_ano?'ganhou do Ibovespa e do CDI':'perdeu do Ibovespa e do CDI'):g(c.ao_ano,b.ao_ano,'do Ibovespa')+' e '+g(c.ao_ano,j.ao_ano,'do CDI');
 const lin=(n,x)=>'<div role="row"><span role="cell">'+n+'</span><span role="cell"><b>'+s(x.ao_ano)+'</b></span><span role="cell">'+s(x.acumulado)+'</span><span role="cell">'+s(x.maior_queda)+'</span></div>';
 return '<style>.rtq-desk-banner>.rtq-tt,.rtq-tt{display:block!important;width:100%;margin:10px 0;font-size:14px;font-variant-numeric:tabular-nums}.rtq-tt>div{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:6px;padding:8px 0;border-top:1px solid var(--gf-bd);color:var(--gf-tx)}.rtq-tt>div>span+span{text-align:right}.rtq-tt>.rtq-th{border:0;font-size:12.5px;color:var(--gf-tx2)}[data-rtq-teste] p{margin:8px 0;color:var(--gf-tx2)}[data-rtq-teste] summary{min-height:40px;display:flex;align-items:center;cursor:pointer;font-weight:600}</style><section class="rtq-desk-banner" data-rtq-teste="1"><div><span class="rtq-desk-tag rtq-tag-mensal">TESTE EM VÁRIOS ANOS</span><strong>De '+mes(d.periodo.de)+' a '+mes(d.periodo.ate)+', a carteira '+frase+'</strong></div>'+
  '<div role="table" class="rtq-tt"><div role="row" class="rtq-th"><span role="columnheader"></span><span role="columnheader">Ao ano</span><span role="columnheader">Total</span><span role="columnheader">Pior queda</span></div>'+lin('Carteira',c)+lin('Ibovespa',b)+lin('CDI',j)+lin('Média da Bolsa',m)+'</div>'+
  '<p>'+(Math.abs(c.t)<2?'A diferença para o Ibovespa <b>ainda pode ser sorte</b>: ganhou em '+c.meses_acima+' de '+d.periodo.meses+' meses.':'A diferença para o Ibovespa é grande demais para ser só sorte: ganhou em '+c.meses_acima+' de '+d.periodo.meses+' meses.')+'</p>'+
  (q.length===5?'<p><b>Onde a nota ajuda:</b> as 20% de ações com maior nota renderam '+s(q[0])+' ao ano; as 20% com menor nota, '+s(q[4])+'.'+(p&&p.t>=2?' Ela serviu mais para fugir das piores do que para achar a melhor.':'')+'</p>':'')+
  '<details><summary>Ano a ano e limites do teste</summary><div role="table" class="rtq-tt"><div role="row" class="rtq-th"><span role="columnheader">Ano</span><span role="columnheader">Carteira</span><span role="columnheader">Ibovespa</span><span role="columnheader">CDI</span></div>'+(d.por_ano||[]).map(a=>'<div role="row"><span role="cell">'+a.ano+(a.meses<12?' ('+a.meses+' meses)':'')+'</span><span role="cell">'+s(a.cart)+'</span><span role="cell">'+s(a.bova)+'</span><span role="cell">'+s(a.cdi)+'</span></div>').join('')+'</div><p>Ibovespa pelo BOVA11. Com proventos e custo de '+fmt(d.custo_por_troca_pct,1)+'% em cada compra e venda. '+(d.limites||[]).map(E).join(' ')+'</p></details></section>';
}
const api=Object.freeze({
 renderTesteCarteira,
 VERSION:'v1291',syncFromTechnicalScan,monitorWithQuote,syncFromFundamentalRows,
 classificarDuplaConfluencia,calcularMetricasForward,resumoPorEstrategia,
 rankingEstrategias,carteirasVirtuais,renderCentralTeses,renderEstudioJornal,listarOportunidadesPorEstrategia,
 avaliarQuantAcao,rebalancearCarteiraMensal,syncSwingOportunidades,detectarPullbackCompra,detectarPullbackVenda,executarGatilhoPullback,candlesFechados,precoVivoMesa,tgBuscarCandlesEAnalise,syncRadarOpcoes,gerarRelatorioPeriodo,syncMesaQuant,
 rebalancearCarteiraFiis,rebalancearCarteiraEtfs,rebalancearCarteiraUS,
 raizCodigo,dedupPorRaiz,detectarRegimeMercado,montarTravaProfit,strategyIdOf,renderBenchmarkSvg,exportarRelatorioPdf,
 cdiDiarioPct,ibovDiaPct,retornoTotalPosicao,calcularMetricasRisco,proximoBalancoDias,
 mapearFatorMacro,analisarExposicaoFatores,atribuicaoPerformance,calcularPesosInvVol,calcularVolECorrelacaoReal,ivRankHistorico,resumoExecutivoMesa,carregarTrackRecordAuditavel,placarValido,cotaCarteira,
 gerarPdfBinarioDossie,setupsManuais,validarSetupManual,adicionarSetupManual,removerSetupManual,sugerirSetupManual,processarSetupsManuais,esticamentoMedias,obvConfirmacao,simularAporte,getPatrimonio,setPatrimonio,divisaoPatrimonio,aliquotaIrRf,acumularCdi,acumularIpca,backtestRendaFixa,taxaLiquidaRf,projetarPatrimonio,renderRendaFixa,renderPatrimonioGeral,exposicaoPatrimonio,guardarSinaisTecnico,sinaisTecnico,historicoSinaisTecnico,aplicarDesfechosCandles,placarCarteiras,conferirSwingComCandles,situacaoSinalSwing,armarSinalNoSwing,travaDoSinal,adicionarTravaDoSinal,sinaisDayTrade:sinaisDayTrade1604,renderMesaTecnica,renderSinaisSwing,renderSinaisOpcoes,sugerirRebalanceamento,dinheiroParado,getCapitalOp,setCapitalOp,cotVivo,recomecoMesa,recomecoEstado,hidratarNuvemMesa,recomecoSegurandoTelegram,recomecoMarcarRodada,ancorarEntradasVivas,capitalCarteira,renderCapitalCarteira,RECOMECO_ID,RECOMECO_KEY,RECOMECO_BKP_KEY,tgEnviarEvento,montarCarteiraRf,percentilJuroReal,dimensionarSwing,dimensionarOpcoes,swingEncerradas,opcoesEncerradas,curvaCapital,svgCurvaCapital,CAPITAL_PADRAO,
 carteiraRealMap,carregarDadosBomDia,extrairIndicesMacro,repintarEstudios,gerarBomDiaMercado,gerarFechamentoPregao,formatarThreadX,gerarCardPublicacaoPng,gerarCarrosselPng,
 getPubConfig,assinaturaPub,
 EST_OPC,REGRAS_OPC,CONDOR_PRIORIDADE,payoffEstrutura,analisarPayoff,montarEstruturaOpcoes,ideiasEstrategiasOpcoes,volatilidadeOpcao,agendaBalancosOpc,vencimentoAposOpc,valorAtualEstrutura,retornoEstruturaPct
});
if(typeof module==='object'&&module.exports)module.exports=api;
else{
 root.DiarioResearchTeses=api;root.DiarioResearchForward=api;
 if(typeof document!=='undefined'){
  let _pbRaf=0;
  document.addEventListener('diario:pullbacks-armados',()=>{
   if(_pbRaf)return;
   if(!document.querySelector('#ap-root .rtq-shell,#an-root [data-mesa1752]'))return;
   if(document.activeElement?.closest?.('#ap-root')?.matches?.('input,textarea,select'))return;
   _pbRaf=requestAnimationFrame(()=>{_pbRaf=0;try{redesenhar1752()}catch{}});
  });
  // v1356: diario:profit-cotacoes já é tratado com throttle e diff de HTML em analises-plus.js (evita rajada de enter('teses') e piscadas).
 }
}
})(typeof window!=='undefined'?window:globalThis);
