/* v1502 — Analista IA no gráfico do Técnico (Research › Técnico).
 * Áurea (estrategista: cenário, macro, fundamentos e tendência principal) e Livermore (técnico: price action,
 * estrutura e plano operacional) analisam o mesmo ativo com os mesmos candles, cada um com o próprio método,
 * as próprias marcações e a própria camada no gráfico. A análise de um nunca apaga a do outro.
 * - O gráfico do modo Analista IA é o TradingView Lightweight Charts™ (Apache-2.0, arquivo local
 *   lightweight-charts-v5.js), carregado só quando o modo é ligado. O widget do TradingView continua sendo o
 *   gráfico normal do Técnico; o widget público não tem API de desenho, por isso o modo usa este gráfico próprio.
 * - Toda marcação vem do motor determinístico (DiarioAnalistaMotor) a partir dos candles reais. A IA (Worker
 *   /v1/analista-grafico) só escolhe e explica entre as candidatas, pelo id; nenhum preço sai da IA.
 * - Desenho por camada programática (primitivas do gráfico), sem simular cliques nem coordenadas de tela.
 *   Se a pessoa mexer no gráfico, o enquadramento automático para.
 * - Análises guardadas só neste aparelho (IndexedDB 'diario-analista-ia-v1502'), separadas por conta, ativo e
 *   período. Nada vai ao Supabase. Nenhuma ordem é enviada e nada em carteiras ou operações é alterado.
 * - Tempo real: regras determinísticas sobre o preço ao vivo (Profit primeiro). A IA só é chamada por toque. */
(function(w,d){
 'use strict';
 const M=()=>w.DiarioAnalistaMotor;
 const T=()=>w.DiarioTecnico;
 const DB='diario-analista-ia-v1502',STORE='analises',MAX_POR_CHAVE=30;
 const TF_NOME={'15m':'15 min','1h':'60 min','1d':'Diário'};
 const ACOES_UI={
  livermore:[['analisar','Analisar gráfico'],['sr','Marcar suportes e resistências'],['tendencia','Identificar tendência'],['padroes','Identificar padrões gráficos'],['plano','Marcar entrada, stop e alvos'],['completa','Fazer análise completa']],
  aurea:[['analisar','Ler o cenário'],['sr','Marcar regiões estratégicas'],['tendencia','Tendência principal'],['padroes','Acumulação e distribuição'],['plano','Teses e invalidação'],['completa','Análise estratégica completa']]
 };
 const AGS=['livermore','aurea'];
 const REUSO_MS=15*60e3;
 const STATUS_NOME={atual:'Atualizada',antiga:'Antiga',invalidada:'Invalidada',limpa:'Removida do gráfico'};
 const fin=v=>typeof v==='number'&&Number.isFinite(v);
 const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const br=(v,n=2)=>fin(v)?v.toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n}):'N/D';
 const quando=t=>{try{return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(t))}catch{return ''}};
 const reduzido=()=>{try{return w.matchMedia('(prefers-reduced-motion: reduce)').matches}catch{return false}};

 const st={
  agente:null,ligado:false,chave:'',tf:'',ativo:null,
  chart:null,velas:null,vol:null,prim:null,linhas:[],medias:[],marcadores:null,chartEl:null,
  ctx:null,tMs:[],carregando:false,abort:null,abortIa:null,erro:'',
  analises:{aurea:null,livermore:null},camada:null,destaque:null,comparacao:null,ctxAurea:null,ocultas:false,detalhe:lerDetalhe(),usuarioMexeu:false,programatico:0,
  historico:[],status:'',avisos:[],eventosNovos:[],ultimoMon:0,ultimoPx:null,timer:null,ultimaBusca:0,
  menuAberto:false
 };
 /* st.analise é sempre a análise do agente no controle; cada agente tem a sua vaga. */
 Object.defineProperty(st,'analise',{enumerable:true,get(){return st.agente?st.analises[st.agente]:null},set(v){if(st.agente)st.analises[st.agente]=v}});

 /* ---------------- sessão e dono ---------------- */
 function sess(){try{/* eslint-disable-next-line no-undef */return (typeof SESS!=='undefined'&&SESS)||w.SESS||null}catch{return w.SESS||null}}
 function dono(){const s=sess();return String(s?.uid||s?.user?.id||'local')}
 function token(){const s=sess();const t=String(s?.at||s?.access_token||'');return t.length>20?t:''}
 function edgeBase(){
  try{const o=String(localStorage.getItem('diario.edge.base')||'').trim();if(/^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(o))return o}catch{}
  return 'https://diario-screeners-quant.lucianosilva43567.workers.dev';
 }
 function tema(){return d.documentElement?.dataset?.v427Tema==='claro'||d.documentElement?.dataset?.theme==='light'||d.body?.classList?.contains('light')?'claro':'escuro'}

 /* ---------------- IndexedDB local ---------------- */
 let dbP=null;
 function abrirDb(){
  if(dbP)return dbP;
  dbP=new Promise(res=>{
   try{
    if(!w.indexedDB)return res(null);
    const rq=w.indexedDB.open(DB,1);
    rq.onupgradeneeded=()=>{const db=rq.result;if(!db.objectStoreNames.contains(STORE)){const os=db.createObjectStore(STORE,{keyPath:'id'});os.createIndex('chave','chave')}};
    rq.onsuccess=()=>res(rq.result);rq.onerror=()=>res(null);rq.onblocked=()=>res(null);
   }catch{res(null)}
  });
  return dbP;
 }
 async function tx(modo,fn){
  const db=await abrirDb();if(!db)return null;
  return new Promise(res=>{try{const t=db.transaction(STORE,modo);const os=t.objectStore(STORE);let out=null;const r=fn(os);if(r&&'onsuccess' in r)r.onsuccess=()=>{out=r.result};t.oncomplete=()=>res(out);t.onerror=()=>res(null);t.onabort=()=>res(null)}catch{res(null)}});
 }
 const listar=chave=>tx('readonly',os=>os.index('chave').getAll(chave)).then(v=>(v||[]).sort((a,b)=>b.em-a.em));
 const gravar=rec=>tx('readwrite',os=>os.put(rec));
 const apagar=id=>tx('readwrite',os=>os.delete(id));
 async function guardar(rec){
  const lista=await listar(rec.chave);
  for(const r of lista)if(r.id!==rec.id&&r.agente===rec.agente&&r.status==='atual'){r.status='antiga';await gravar(r)}
  await gravar(rec);
  const sobra=(await listar(rec.chave)).slice(MAX_POR_CHAVE);
  for(const r of sobra)await apagar(r.id);
  st.historico=await listar(rec.chave);
 }
 const chaveDe=a=>dono()+'|'+a.market+'|'+a.ticker+'|'+st.tf;

 /* ---------------- biblioteca do gráfico ---------------- */
 let libP=null;
 function carregarLib(){
  if(w.LightweightCharts?.createChart)return Promise.resolve(w.LightweightCharts);
  if(libP)return libP;
  libP=new Promise((res,rej)=>{
   const s=d.createElement('script');
   s.src='lightweight-charts-v5.js?v='+encodeURIComponent(w.DIARIO_RELEASE?.version||'1502');
   s.async=true;s.onload=()=>w.LightweightCharts?.createChart?res(w.LightweightCharts):rej(Error('Biblioteca do gráfico não carregou.'));
   s.onerror=()=>{libP=null;rej(Error('Não consegui carregar o gráfico do Analista IA. Confira a conexão e toque de novo.'))};
   d.head.appendChild(s);
  });
  return libP;
 }

 /* ---------------- tempo: candle ↔ eixo do gráfico ---------------- */
 function ymdUTC(t){const x=new Date(t);return x.getUTCFullYear()+'-'+String(x.getUTCMonth()+1).padStart(2,'0')+'-'+String(x.getUTCDate()).padStart(2,'0')}
 /* Diário: a data do pregão (UTC). Intraday: horário de Brasília no eixo (o gráfico mostra o tempo em UTC). */
 const tempo=t=>st.tf==='1d'?ymdUTC(t):Math.floor(t/1000)-10800;
 function idxDe(t){
  const a=st.tMs,n=a.length;if(!n||!fin(t))return null;
  if(t>=a[n-1]){const passo=n>1?a[n-1]-a[n-2]:1;return n-1+(t-a[n-1])/Math.max(1,passo)}
  if(t<=a[0])return 0;
  let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(a[m]<=t)lo=m;else hi=m}
  return t-a[lo]<a[hi]-t?lo:hi;
 }

 /* ---------------- cores (tema) ---------------- */
 function cores(){
  const claro=tema()==='claro';
  return {
   texto:claro?'#1E293B':'#E2E8F0',sec:claro?'#475569':'#94A3B8',grade:claro?'rgba(15,23,42,.07)':'rgba(148,163,184,.08)',
   sup:'#38BDF8',res:'#F472B6',lt:claro?'#334155':'#E2E8F0',canal:claro?'#64748B':'#94A3B8',fibo:'#A78BFA',padrao:'#FB923C',cons:claro?'#64748B':'#94A3B8',
   gatilho:'#F59E0B',stop:'#EF4444',alvo:'#10B981',liq:claro?'#B45309':'#FCD34D',mm:{20:'#7DD3FC',50:'#C4B5FD',200:claro?'#475569':'#CBD5E1'},
   aurea:'#A78BFA',livermore:'#38BDF8'
  };
 }
 const alpha=(hex,a)=>{const h=hex.replace('#','');const n=parseInt(h.length===3?h.split('').map(c=>c+c).join(''):h,16);return 'rgba('+(n>>16&255)+','+(n>>8&255)+','+(n&255)+','+a+')'};
 function corDe(m){
  const c=cores();
  switch(m.tipo){
   case 'suporte':return c.sup;case 'resistencia':return c.res;case 'linha_tendencia':return c.lt;case 'canal':return c.canal;
   case 'fibonacci':return c.fibo;case 'padrao':return c.padrao;case 'consolidacao':return c.cons;case 'gatilho':return c.gatilho;
   case 'stop':case 'invalidacao':return c.stop;case 'alvo1':case 'alvo2':case 'alvo3':return c.alvo;case 'liquidez':case 'poc':return c.liq;
   case 'topo':return c.res;case 'fundo':return c.sup;case 'rompimento':case 'pullback':return c.gatilho;
   default:return c.sec;
  }
 }

 /* ---------------- camada de desenho (primitiva do gráfico) ---------------- */
 function criarCamada(){
  const camada={chart:null,series:null,req:null,formas:[],
   attached(p){this.chart=p.chart;this.series=p.series;this.req=p.requestUpdate},
   detached(){this.chart=null;this.series=null;this.req=null},
   updateAllViews(){},
   atualizar(f){this.formas=f;this.req?.()},
   paneViews(){const self=this;return [{zOrder:()=>'normal',renderer:()=>({draw(target){target.useMediaCoordinateSpace(({context:g,mediaSize})=>desenhar(self,g,mediaSize))}})}]}
  };
  return camada;
 }
 function desenhar(cam,g,tam){
  if(!cam.chart||!cam.series||st.ocultas)return;
  const ts=cam.chart.timeScale(),se=cam.series;
  const X=t=>{const i=idxDe(t);return i==null?null:ts.logicalToCoordinate(i)};
  const Y=p=>fin(p)?se.priceToCoordinate(p):null;
  const dir=tam.width;
  const fonte='600 11px system-ui,-apple-system,Segoe UI,sans-serif';
  const rotulo=(txt,x,y,cor,alinha='right')=>{
   if(!txt||!fin(x)||!fin(y))return;const peq=txt.length<=3;g.font=peq?'600 9px system-ui,-apple-system,Segoe UI,sans-serif':fonte;const w0=g.measureText(txt).width+(peq?6:10);let x0=alinha==='right'?x-w0-4:x+4;x0=Math.max(2,Math.min(dir-w0-2,x0));
   g.fillStyle=tema()==='claro'?'rgba(255,255,255,.88)':'rgba(11,18,32,.82)';g.fillRect(x0,y-(peq?6:8),w0,peq?12:16);g.fillStyle=cor;g.textBaseline='middle';g.fillText(txt,x0+(peq?3:5),y)};
  const seg=(a,b,cor,larg=1.5,tr=[])=>{const x1=X(a.t),y1=Y(a.p),x2=X(b.t),y2=Y(b.p);if([x1,y1,x2,y2].some(v=>v==null))return null;g.strokeStyle=cor;g.lineWidth=larg;g.setLineDash(tr);g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.setLineDash([]);return {x2,y2}};
  for(const f of cam.formas){
   const m=f.m,cor=f.cor,tr=f.outro?[5,4]:[];
   const fraco=m.status==='invalidada'||m.status==='rompida'?0.45:1;g.globalAlpha=fraco;
   if(m.forma==='zona'){
    const y1=Y(m.precoMax),y2=Y(m.precoMin);if(y1==null||y2==null)continue;
    const x0=m.tipo==='invalidacao'?Math.max(0,X(m.t)??0):Math.max(0,X(m.t)??0);
    g.fillStyle=alpha(cor,m.tipo==='invalidacao'?0.16:0.12);g.fillRect(x0,Math.min(y1,y2),dir-x0,Math.max(2,Math.abs(y2-y1)));
    g.strokeStyle=alpha(cor,0.7);g.lineWidth=1;g.setLineDash(tr);g.strokeRect(x0,Math.min(y1,y2),dir-x0,Math.max(2,Math.abs(y2-y1)));g.setLineDash([]);
    rotulo(f.curto,dir-(f.curto.length<=3?40:62),Math.min(y1,y2)+(f.curto.length<=3?7:8),cor);
   }else if(m.forma==='retangulo'){
    const x1=X(m.p1.t),x2=X(m.p2.t),y1=Y(m.precoMax),y2=Y(m.precoMin);if([x1,x2,y1,y2].some(v=>v==null))continue;
    g.fillStyle=alpha(cor,0.1);g.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1)||4,Math.abs(y2-y1)||2);
    g.strokeStyle=cor;g.lineWidth=1;g.setLineDash([4,3]);g.strokeRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1)||4,Math.abs(y2-y1)||2);g.setLineDash([]);
    rotulo(f.curto,Math.min(x1,x2),Math.min(y1,y2)-10,cor,'left');
   }else if(m.forma==='segmento'){
    const fim=seg(m.p1,m.p2,cor,2,tr);if(fim)rotulo(f.curto,fim.x2,fim.y2-12,cor);
   }else if(m.forma==='canal'){
    const a={t:m.p1.t,p:m.p1.p+m.desloc},b={t:m.p2.t,p:m.p2.p+m.desloc};
    seg(a,b,cor,1.2,[6,4]);
    const xa=X(m.p1.t),xb=X(m.p2.t),ya1=Y(m.p1.p),yb1=Y(m.p2.p),ya2=Y(a.p),yb2=Y(b.p);
    if(![xa,xb,ya1,yb1,ya2,yb2].some(v=>v==null)){g.fillStyle=alpha(cor,0.06);g.beginPath();g.moveTo(xa,ya1);g.lineTo(xb,yb1);g.lineTo(xb,yb2);g.lineTo(xa,ya2);g.closePath();g.fill()}
   }else if(m.forma==='fibo'){
    const x0=X(m.p1.t);if(x0==null)continue;
    seg(m.p1,m.p2,alpha(cor,0.6),1,[3,3]);
    for(const n of m.niveis||[]){const y=Y(n.preco);if(y==null)continue;g.strokeStyle=alpha(cor,0.65);g.lineWidth=1;g.setLineDash([2,3]);g.beginPath();g.moveTo(Math.max(0,x0),y);g.lineTo(dir,y);g.stroke();g.setLineDash([]);
     if(st.detalhe==='completo')rotulo(n.rotulo+' '+br(n.preco),dir-62,y,cor)}
   }else if(m.forma==='padrao'){
    for(const q of [m.p1,m.p2]){const x=X(q.t),y=Y(q.p);if(x==null||y==null)continue;g.strokeStyle=cor;g.lineWidth=2;g.beginPath();g.arc(x,y,6,0,Math.PI*2);g.stroke()}
    const x1=X(m.p1.t),y=Y(m.linhaPreco);if(x1!=null&&y!=null){g.strokeStyle=cor;g.lineWidth=1.5;g.setLineDash([6,3]);g.beginPath();g.moveTo(x1,y);g.lineTo(dir,y);g.stroke();g.setLineDash([]);rotulo(f.curto,dir-62,y-12,cor)}
   }else if(m.forma==='triangulo'){
    seg(m.sup.p1,m.sup.p2,cor,1.5,tr);const fim=seg(m.res.p1,m.res.p2,cor,1.5,tr);if(fim)rotulo(f.curto,fim.x2,fim.y2-12,cor);
   }else if(m.forma==='regiao'){
    /* regiões do plano: risco (gatilho → stop) e retorno (gatilho → alvo 1) à frente do último candle */
    const x0=X(m.t),x1=Math.min(dir,(x0??dir)+Math.max(60,dir*0.12));if(x0==null)continue;
    const ye=Y(m.entrada),ys=Y(m.stop),ya=Y(m.alvo);
    if(ye!=null&&ys!=null){g.fillStyle=alpha(cores().stop,0.14);g.fillRect(x0,Math.min(ye,ys),x1-x0,Math.abs(ys-ye))}
    if(ye!=null&&ya!=null){g.fillStyle=alpha(cores().alvo,0.14);g.fillRect(x0,Math.min(ye,ya),x1-x0,Math.abs(ya-ye))}
   }
   g.globalAlpha=1;
  }
  g.globalAlpha=1;g.setLineDash([]);
 }

 /* ---------------- marcações → gráfico ---------------- */
 /* v1502: gráfico limpo. No modo essencial só entram as marcações que decidem a leitura de cada método; o resto
  * fica na lista abaixo do gráfico e volta com "Mostrar tudo". Linhas não repetem o preço, que já está no eixo. */
 const PLANO_CURTO={gatilho:'Entrada',stop:'Stop',alvo1:'Alvo 1',alvo2:'Alvo 2',alvo3:'Alvo 3',tese_confirmacao:'Tese otimista',tese_invalidacao:'Tese pessimista'};
 function lerDetalhe(){try{return localStorage.getItem('diario.aia.detalhe')==='completo'?'completo':'essencial'}catch{return 'essencial'}}
 function curto(m){
  const enxuto=st.detalhe!=='completo';
  if(m.tipo==='gatilho'&&m.status==='aguardando')return 'Confirmação';
  if(m.grupo==='plano'&&PLANO_CURTO[m.tipo])return PLANO_CURTO[m.tipo];
  if(m.tipo==='suporte')return enxuto?'S':'S '+br(m.precoMin)+'–'+br(m.precoMax);
  if(m.tipo==='resistencia')return enxuto?'R':'R '+br(m.precoMin)+'–'+br(m.precoMax);
  let r=String(m.rotulo||'');
  if(m.forma==='linha'||m.forma==='zona')r=r.replace(/\s*[\d.,]+(\s*[–-]\s*[\d.,]+)?\s*$/,'');
  const max=enxuto?18:34;
  return r.length>max?r.slice(0,max-1)+'…':r;
 }
 /* Modo essencial: o que decide a leitura de cada método. Áurea: teses, região de interesse e regiões
  * estratégicas; Livermore: entrada (ou a linha de confirmação), stop, alvo e o nível mais próximo. */
 function visiveis(a){
  const ms=(a?.marcas||[]).filter(m=>m.forma!=='info');
  if(st.detalhe==='completo')return ms;
  const ref=fin(st.ultimoPx)?st.ultimoPx:(st.ctx?.indicadores?.preco??a?.preco);
  const ok=new Set(),add=m=>{if(m)ok.add(m.id)},de=t=>ms.filter(m=>m.tipo===t);
  const perto=k=>{if(!fin(ref))return;
   ms.filter(m=>m.tipo==='suporte'&&m.preco<=ref).sort((x,y)=>y.preco-x.preco).slice(0,k).forEach(add);
   ms.filter(m=>m.tipo==='resistencia'&&m.preco>=ref).sort((x,y)=>x.preco-y.preco).slice(0,k).forEach(add)};
  if(a?.agente==='aurea'){
   if(a.acao==='sr')perto(2);
   else if(a.acao==='tendencia'){ms.filter(m=>m.tipo==='media_movel').forEach(add);add(de('linha_tendencia')[0])}
   else if(a.acao==='padroes'){add(de('zona_valor')[0]);add(de('regiao_interesse')[0])}
   else{add(de('tese_confirmacao')[0]);add(de('tese_invalidacao')[0]);add(de('regiao_interesse')[0]);if(a.acao==='analisar')add(de('linha_tendencia')[0])}
  }else{
   if(a?.acao==='sr')perto(2);
   else if(a?.acao==='tendencia'){ms.filter(m=>m.tipo==='media_movel'&&m.evidencia?.n!==200).forEach(add);add(de('linha_tendencia')[0])}
   else if(a?.acao==='padroes')ms.filter(m=>m.grupo==='padroes'&&m.forma!=='ponto'&&m.tipo!=='pullback').slice(0,2).forEach(add);
   else{const g=de('gatilho').find(m=>m.grupo==='plano');add(g);if(g?.status!=='aguardando')['stop','alvo1'].forEach(t=>add(de(t).find(m=>m.grupo==='plano')));add(de('quebra_estrutura')[0]);perto(1)}
  }
  /* Pedido do Luciano: no essencial ficam também os topos e fundos recentes (só T e F), os suportes e
   * resistências mais próximos (só S e R) e o Fibonacci (sem o texto dos níveis). */
  if(a?.acao!=='tendencia'){
   ms.filter(m=>m.forma==='ponto'&&(m.tipo==='topo'||m.tipo==='fundo')).sort((x,y)=>y.t-x.t).slice(0,6).forEach(add);
   perto(2);add(de('fibonacci')[0]);
  }
  if(st.destaque)add(ms.find(m=>m.id===st.destaque));
  if(!ok.size)ms.filter(m=>m.forma!=='serie').slice(0,4).forEach(add);
  return ms.filter(m=>ok.has(m.id));
 }
 function alternarDetalhe(){
  st.detalhe=st.detalhe==='completo'?'essencial':'completo';
  try{localStorage.setItem('diario.aia.detalhe',st.detalhe)}catch{}
  desenharAnalise();st.prim?.req?.();
  st.status=st.detalhe==='completo'?'Todas as marcações à mostra.':'Só as marcações essenciais no gráfico. As outras continuam na lista.';
  pinta();
 }
 function limparDesenho(){
  try{for(const l of st.linhas)st.velas?.removePriceLine(l)}catch{}st.linhas=[];
  try{for(const s of st.medias)st.chart?.removeSeries(s)}catch{}st.medias=[];
  try{st.marcadores?.setMarkers([])}catch{}
  st.prim?.atualizar([]);
 }
 /* Camadas: cada agente desenha na própria camada. Sem escolha da pessoa, a camada segue o agente no controle. */
 const CAMADAS=[['aurea','Só Áurea'],['livermore','Só Livermore'],['ambos','Os dois'],['nenhum','Nenhum']];
 const camadaEf=()=>st.camada||st.agente||'nenhum';
 const agentesVisiveis=()=>{const c=camadaEf();return c==='ambos'?['livermore','aurea']:c==='nenhum'?[]:[c]};
 function escolherCamada(c){
  if(!CAMADAS.some(([id])=>id===c))return;
  st.camada=c;desenharAnalise();st.prim?.req?.();
  const n={aurea:'Só as marcações da Áurea no gráfico.',livermore:'Só as marcações do Livermore no gráfico.',ambos:'Marcações dos dois no gráfico: Á para Áurea (tracejado) e L para Livermore.',nenhum:'Nenhuma marcação no gráfico. As análises continuam guardadas.'}[c];
  const faltam=agentesVisiveis().filter(g=>!st.analises[g]||st.analises[g].status==='limpa').map(g=>M().AGENTES[g].nome);
  st.status=n+(faltam.length?' Ainda não há análise de '+faltam.join(' nem de ')+' neste ativo e período.':'');
  pinta();
 }
 function desenharAnalise(){
  limparDesenho();
  if(!st.chart||!st.velas||st.ocultas)return;
  const L=w.LightweightCharts;
  const vis=agentesVisiveis(),dois=vis.length===2;
  const grupos=vis.map(g=>st.analises[g]).filter(a=>a&&a.status!=='limpa');
  const formas=[],marc=[];
  for(const a of grupos){
   const pre=dois?(a.agente==='aurea'?'Á ':'L '):'';
   const tracejado=dois&&a.agente==='aurea';
   for(const m of visiveis(a)){
    const cor=corDe(m);
    if(m.forma==='linha'){
     try{st.linhas.push(st.velas.createPriceLine({price:m.preco,color:cor,lineWidth:m.tipo==='gatilho'||m.tipo==='stop'?2:1,lineStyle:tracejado||m.status==='aguardando'?2:(m.tipo==='liquidez'||m.tipo==='poc'?3:m.tipo==='pullback'?1:0),axisLabelVisible:true,title:pre+curto(m)}))}catch{}
    }else if(m.forma==='ponto'){
     const alta=m.tipo==='fundo'||(m.tipo==='rompimento'&&/cima/.test(m.rotulo));
     marc.push({time:tempo(m.t),position:m.tipo==='topo'||(m.tipo==='rompimento'&&!alta)?'aboveBar':'belowBar',shape:m.tipo==='topo'?'arrowDown':m.tipo==='fundo'?'arrowUp':'circle',color:dois?cores()[a.agente]:cor,text:pre+(m.tipo==='topo'||m.tipo==='fundo'?(st.detalhe!=='completo'?(m.tipo==='topo'?'T':'F'):(m.evidencia?.seq||m.rotulo.split(' ')[0])):'Romp.'),_t:m.t});
    }else if(m.forma==='serie'){
     try{const s=st.chart.addSeries(L.LineSeries,{color:cores().mm[m.evidencia?.n]||cor,lineWidth:1.5,lineType:2/* v1650: média em curva suave */,lineStyle:tracejado?2:0,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,title:dois?pre.trim():''});
      const vistos=new Set();s.setData(m.pontos.map(q=>({time:tempo(q.t),value:q.p})).filter(q=>{const k=String(q.time);if(vistos.has(k))return false;vistos.add(k);return true}));st.medias.push(s)}catch{}
    }else if(m.forma!=='info'){
     formas.push({m,cor,outro:tracejado,curto:pre+curto(m),destaque:m.id===st.destaque});
    }
   }
   if(a.agente==='livermore'&&st.detalhe==='completo'){
    const pl=(a.marcas||[]).filter(m=>m.grupo==='plano');
    const g=pl.find(m=>m.tipo==='gatilho'),s=pl.find(m=>m.tipo==='stop'),a1=pl.find(m=>m.tipo==='alvo1');
    if(g&&s)formas.unshift({m:{forma:'regiao',tipo:'regiao',t:g.t,entrada:g.preco,stop:s.preco,alvo:a1?.preco},cor:cores().gatilho});
   }
  }
  try{marc.sort((x,y)=>x._t-y._t);const lista=marc.map(({_t,...x})=>x);
   if(!st.marcadores)st.marcadores=L.createSeriesMarkers(st.velas,lista);else st.marcadores.setMarkers(lista)}catch{}
  st.prim?.atualizar(formas);
 }

 /* ---------------- enquadramento sem brigar com a pessoa ---------------- */
 function enquadrar(modo,forcar,opc={}){
  if(!st.chart||!st.ctx||!M())return;
  if(st.usuarioMexeu&&!forcar)return;
  const marcas=visiveis(opc.analise||st.analise).filter(m=>m.forma!=='serie');
  let f=M().faixaEnquadrar(st.ctx,marcas,modo||'estrutura',opc);
  if(st.detalhe!=='completo'&&(modo==='recente'||modo==='estrutura'||!modo)&&!Number.isInteger(opc.zoom)){
   /* Essencial: janela que cabe os topos e fundos à mostra, de 60 a 150 candles, com folga à direita. */
   const bs=st.ctx.bars,n=bs.length,passo=n>1?bs[n-1].t-bs[n-2].t:1,lim=bs[Math.max(0,n-150)].t,minI=bs[Math.max(0,n-60)].t;
   const tp=marcas.filter(m=>m.forma==='ponto'&&fin(m.t)&&m.t>=lim).map(m=>m.t);
   f={de:Math.max(lim,Math.min(minI,...tp)-passo*3),ate:bs[n-1].t+passo*6};
  }
  const de=idxDe(f.de),ate=idxDe(f.ate);if(de==null||ate==null)return;
  st.programatico++;
  try{st.chart.timeScale().setVisibleLogicalRange({from:Math.max(-2,de-3),to:ate})}catch{}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{st.programatico=Math.max(0,st.programatico-1)}));
  if(forcar)st.usuarioMexeu=false;
 }
 const padraoEnq=ag=>ag==='aurea'?'estrutura':'recente';
 function enquadrarAnalise(a,forcar){
  if(!a)return;
  const foco=a.ia?.foco?(a.marcas||[]).find(m=>m.id===a.ia.foco):null;
  const modo=a.ia?.enquadrar||padraoEnq(a.agente);
  enquadrar(modo==='foco'&&!foco?padraoEnq(a.agente):modo,forcar,{marca:foco,zoom:a.ia?.zoom??undefined,analise:a});
 }
 /* "Ver no gráfico": centraliza uma marcação pelo preço e pelo tempo e a destaca. */
 function focar(id){
  const a=['livermore','aurea'].map(g=>st.analises[g]).find(x=>x?.marcas?.some(m=>m.id===id));if(!a)return;
  const m=a.marcas.find(x=>x.id===id);
  if(!agentesVisiveis().includes(a.agente))st.camada=camadaEf()==='nenhum'?a.agente:'ambos';
  st.destaque=id;desenharAnalise();st.prim?.req?.();
  enquadrar('foco',true,{marca:m});
  /* O painel muda de altura ao renderizar; reaplica o foco no quadro seguinte para o gráfico não voltar à faixa anterior. */
  requestAnimationFrame(()=>{if(st.destaque===id)enquadrar('foco',true,{marca:m})});
  st.status=M().AGENTES[a.agente].nome+': '+m.rotulo+' no centro do gráfico.';
  pinta();
 }

 /* ---------------- dados e gráfico ---------------- */
 /* v1650: o zoom que a pessoa deu no gráfico volta quando ela sai e retorna à tela (por ativo e período). */
 const zoomSalvo=new Map();
 function destruirGrafico(){
  try{if(st.chart&&st.usuarioMexeu&&st.ctx?.ticker){const r=st.chart.timeScale().getVisibleLogicalRange();if(r){zoomSalvo.set(st.ctx.ticker+'|'+st.tf,{from:r.from,to:r.to});if(zoomSalvo.size>20)zoomSalvo.delete(zoomSalvo.keys().next().value)}}}catch{}
  try{st.abort?.abort()}catch{}st.abort=null;
  try{st.chart?.remove()}catch{}
  st.chart=null;st.velas=null;st.vol=null;st.prim=null;st.linhas=[];st.medias=[];st.marcadores=null;st.chartEl=null;st.tMs=[];
 }
 async function montarGrafico(el){
  const L=await carregarLib();
  if(!el.isConnected)return false;
  destruirGrafico();
  const c=cores();
  const chart=L.createChart(el,{autoSize:true,
   layout:{background:{type:'solid',color:'transparent'},textColor:c.texto,fontSize:11,attributionLogo:true},
   grid:{vertLines:{color:c.grade},horzLines:{color:c.grade}},
   rightPriceScale:{borderVisible:false,scaleMargins:{top:0.08,bottom:0.2}},
   timeScale:{borderVisible:false,timeVisible:st.tf!=='1d',secondsVisible:false,rightOffset:8},
   localization:{locale:'pt-BR',priceFormatter:p=>br(p)}
  });
  const velas=chart.addSeries(L.CandlestickSeries,{upColor:'#10B981',downColor:'#EF4444',borderVisible:false,wickUpColor:'#10B981',wickDownColor:'#EF4444'});
  const vol=chart.addSeries(L.HistogramSeries,{priceFormat:{type:'volume'},priceScaleId:'vol',lastValueVisible:false,priceLineVisible:false});
  chart.priceScale('vol').applyOptions({scaleMargins:{top:0.84,bottom:0}});
  const prim=criarCamada();velas.attachPrimitive(prim);
  /* Só gesto da pessoa (arrastar, pinçar, rolar, teclado) trava o enquadramento automático. */
  const mexeu=()=>{if(!st.usuarioMexeu){st.usuarioMexeu=true;if(st.analise)pinta()}};
  for(const ev of ['pointerdown','wheel','touchstart','keydown'])el.addEventListener(ev,mexeu,{passive:true});
  Object.assign(st,{chart,velas,vol,prim,chartEl:el});
  return true;
 }
 function aplicarDados(){
  if(!st.velas||!st.ctx)return;
  const vistos=new Map();
  for(const b of st.ctx.bars){const k=String(tempo(b.t));vistos.set(k,b)}
  const bars=[...vistos.values()].sort((a,b)=>a.t-b.t);
  st.tMs=bars.map(b=>b.t);
  const pos=tema()==='claro'?'rgba(16,185,129,.35)':'rgba(16,185,129,.28)',neg=tema()==='claro'?'rgba(239,68,68,.35)':'rgba(239,68,68,.28)';
  st.velas.setData(bars.map(b=>({time:tempo(b.t),open:b.o,high:b.h,low:b.l,close:b.c})));
  st.vol.setData(bars.map(b=>({time:tempo(b.t),value:b.v||0,color:b.c>=b.o?pos:neg})));
 }
 async function carregarDados(silencioso){
  const a=st.ativo;if(!a||!T()?.candles||!M())return;
  try{st.abort?.abort()}catch{}
  const ac=new AbortController();st.abort=ac;
  if(!silencioso){st.carregando=true;st.erro='';pinta()}
  try{
   const r=await T().candles({ticker:a.ticker,market:a.market},st.tf,ac.signal);
   if(ac.signal.aborted||st.ativo?.ticker!==a.ticker||st.ativo?.market!==a.market)return;
   const ctx=M().preparar({candles:r?.candles||[],ticker:a.ticker,mercado:a.market,bolsa:a.market==='BR'?'B3':a.market==='US'?'EUA':'Cripto',tf:st.tf,fonte:r?.source||'',
    precoVivo:a.precoVivo,plano:st.tf===a.tf?a.plan:null,dir:a.dir==='sell'?'short':'long',agora:Date.now()});
   st.ultimaBusca=Date.now();
   if(!ctx.ok){st.ctx=null;st.erro=ctx.erro||'Sem dados para analisar.';return}
   const antes=st.ctx;st.ctx=ctx;
   if(!antes||antes.dados?.ate!==ctx.dados?.ate||antes.ticker!==ctx.ticker)aplicarDados();
   if(!antes||antes.ticker!==ctx.ticker){desenharAnalise();if(st.analise)enquadrarAnalise(st.analise);else enquadrar(padraoEnq(st.agente))}
   if(!antes){const z=zoomSalvo.get(ctx.ticker+'|'+st.tf);if(z&&st.chart){st.programatico++;try{st.chart.timeScale().setVisibleLogicalRange(z)}catch{}requestAnimationFrame(()=>requestAnimationFrame(()=>{st.programatico=Math.max(0,st.programatico-1)}));st.usuarioMexeu=true}}
  }catch(e){
   if(ac.signal.aborted)return;
   const msg=String(e?.message||e);
   /* Índices (IBOV, SPX) não têm histórico homologado no Técnico: o TradingView continua mostrando, mas o analista precisa de um ativo da lista. */
   st.erro=/homologado/i.test(msg)&&!/\d/.test(a.ticker)&&a.market!=='CRYPTO'?'O Técnico não tem candles homologados de '+a.ticker+'. Escolha um ativo da lista para o Analista IA; o gráfico do TradingView continua igual.':'Não consegui carregar os candles de '+a.ticker+' agora: '+msg.slice(0,140);
  }finally{if(st.abort===ac){st.carregando=false;pinta()}}
 }

 /* ---------------- contexto da Áurea (dados que o app já tem) ---------------- */
 async function contextoAurea(tk){
  const ctx={macro:[],eventos:[],fundamentos:{},research:[],sessao:''};
  try{const mf=typeof w.DiarioMacroFiscal==='function'?w.DiarioMacroFiscal():w.DiarioMacroFiscal;const b=mf?.brasil||{};
   for(const [k,n] of [['selic_meta','Selic meta'],['ipca_12m','IPCA 12 meses'],['ntnb_real','NTN-B juro real']]){const v=Number(b[k]?.valor);if(fin(v))ctx.macro.push({nome:n,valor:v,data:String(b[k]?.data||'').slice(0,20)})}}catch{}
  try{if(w.DiarioTerminalSnapshot?.carregar){const snap=await Promise.race([w.DiarioTerminalSnapshot.carregar({force:true}),new Promise(r=>setTimeout(()=>r(null),2500))]);
   if(snap){const seenM=new Set(ctx.macro.map(m=>String(m.nome||'').toLowerCase()));const add=(nome,s)=>{const k=String(nome||'').toLowerCase();if(s&&s.disponivel&&fin(s.valor)&&!seenM.has(k)){seenM.add(k);ctx.macro.push({nome:nome+(s.vencido?' (vencido)':''),valor:s.valor,data:String(s.ts||'').slice(0,20),fonte:s.fonte||''})}};
    add('DXY',snap.macroGlobal?.dxy);add('Treasury 10A (US10Y)',snap.macroGlobal?.us10y);add('S&P 500',snap.macroGlobal?.sp500);add('VIX',snap.macroGlobal?.vix);
    add('DI Curto ('+(snap.brasil?.diCurto?.vertice||'DI')+')',snap.brasil?.diCurto);add('DI Longo ('+(snap.brasil?.diLongo?.vertice||'DI')+')',snap.brasil?.diLongo);
    add('Brent',snap.commodities?.brent);add('Minério de Ferro',snap.commodities?.minerio);
    add('Termômetro Fiscal (score)',snap.fiscal?.score);add('Sentimento B3',snap.sentimento?.b3);add('Sentimento EUA',snap.sentimento?.eua);
    add('Fluxo Estrangeiro B3 (último mi)',snap.fluxo?.estrangeiroUltimo);add('EWZ (NY)',snap.fluxo?.ewzSpot);
    if(snap.resumoCompacto)ctx.terminalSnapshot=snap.resumoCompacto();}}}catch{}
  try{const ev=w.DiarioAgendaAtivos?.proximos?.(tk,{dias:30,max:5})||[];
   for(const e of ev)ctx.eventos.push({quando:String(e.at||'').slice(0,30),titulo:String((Array.isArray(e.titulos)?e.titulos.join(' · '):e.titulos)||e.tema||'').slice(0,120),tema:String(e.tema||'').slice(0,40)})}catch{}
  try{const f=await Promise.race([Promise.resolve(w.DiarioFicha?.fundamentosLocais?.(tk)),new Promise(r=>setTimeout(()=>r(null),2500))]);
   if(f&&typeof f==='object')for(const k of ['pl','pvp','ev_ebitda','roe','roic','dividend_yield','fcf_margin','revenue_growth_yoy','divida_liquida_ebitda','margem_liquida']){const v=Number(f[k]);if(fin(v))ctx.fundamentos[k]=v}}catch{}
  try{const lista=await Promise.race([Promise.resolve(w.DiarioMeusEstudos?.carregar?.()),new Promise(r=>setTimeout(()=>r(null),2500))]);
   for(const e of (Array.isArray(lista)?lista:[]).filter(e=>String(e?.tk||'').toUpperCase()===tk).slice(0,2)){
    const av=(e.avaliacoes||[]).at(-1);const l=av?.leitura||{};
    for(const k of ['principal','invalida','regioes'])if(l[k])ctx.research.push(('Meu estudo · '+k+': '+String(l[k])).slice(0,200));
   }}catch{}
  const agora=new Date();const h=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',hour:'2-digit',hour12:false}).format(agora));
  const dia=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',weekday:'short'}).format(agora);
  ctx.sessao=/Sat|Sun/.test(dia)?'fim de semana, bolsa fechada':h>=10&&h<18?'pregão aberto (horário de Brasília)':'fora do horário do pregão';
  return ctx;
 }

 /* ---------------- ações ---------------- */
 const camposIA=(ia,v,agente)=>{
  const base={resumo:ia.resumo,conclusao:ia.conclusao||'',faltam:ia.faltam||[],enquadrar:v.enquadrar,foco:v.foco,zoom:v.zoom,sugerirPeriodo:v.sugerirPeriodo};
  if(agente==='aurea')return {...base,cenario:ia.cenario||'',teses:ia.teses||{},perspectiva:ia.perspectiva||{},macro:ia.macro||[],fundamentos:ia.fundamentos||[],mercado:ia.mercado||[],riscos:ia.riscos||[]};
  return {...base,tendencia:ia.tendencia||null,estrutura:ia.estrutura||'',leitura:ia.leitura||[],plano:ia.plano||{},cenarios:ia.cenarios||{},oportunidade:ia.oportunidade||null};
 };
 function resumoAgente(ctx,agente){
  const q=ctx.porAgente?.[agente];if(!q)return null;
  return agente==='aurea'?{regime:q.regime,vies:q.vies}:{estrutura:q.tendencia?.estrutura,oportunidade:!q.plano?'sem_setup':q.confirmacao?.ok?'confirmada':'aguardando'};
 }
 async function executar(acao){
  if(!st.ctx||!M()||!st.agente){st.status=st.erro||'Aguarde os candles carregarem.';pinta();return}
  const ctx=st.ctx,agente=st.agente,a=st.ativo,nomeAg=M().AGENTES[agente].nome;
  const rotuloAcao=M().ACOES_AGENTE[agente][acao]?.rotulo||acao;
  try{st.abortIa?.abort()}catch{}
  const ac=new AbortController();st.abortIa=ac;
  st.usuarioMexeu=false;st.destaque=null;st.status=nomeAg+' está analisando '+a.ticker+'…';st.ocupado=acao;pinta();
  const cand=M().candidatasDaAcao(ctx,acao,agente);
  if(!cand.length){st.ocupado=null;st.status=nomeAg+' não encontrou, pelo próprio método, marcações deste tipo em '+a.ticker+' ('+TF_NOME[st.tf]+'). Nada foi desenhado.';pinta();return}
  /* Custo: a mesma pergunta ao mesmo agente, com os mesmos candles, nos últimos 15 minutos volta do aparelho. */
  const tk=token();
  const reuso=tk?st.historico.find(r=>r.agente===agente&&r.acao===acao&&r.ia&&r.dados?.ate===ctx.dados?.ate&&Date.now()-r.em<REUSO_MS):null;
  if(reuso){
   if(reuso.status==='limpa'){reuso.status='atual';await gravar(reuso)}
   st.analises[agente]=reuso;st.ocupado=null;ajustarCamada(agente);
   st.status=nomeAg+' já analisou '+a.ticker+' com estes mesmos candles há '+Math.max(1,Math.round((Date.now()-reuso.em)/60e3))+' min. Mostrei essa análise sem chamar a IA de novo.';
   desenharAnalise();enquadrarAnalise(reuso,true);pinta();return;
  }
  let ia=null,soMotor=false,aviso='',restantes=null,modelo='';
  /* O contexto da Áurea (macro, agenda, fundamentos, estudos) já está no app; o Livermore não recebe contexto. */
  const contexto=agente==='aurea'?await contextoAurea(a.ticker):undefined;
  if(ac.signal.aborted)return;
  if(agente==='aurea')st.ctxAurea=contexto;
  if(!tk){soMotor=true;aviso='Entre na sua conta para receber a interpretação da IA. A leitura abaixo é só do método de '+nomeAg+' no motor técnico.'}
  else{
   try{
    const corpo=M().resumoParaIA(ctx,acao,agente,contexto);
    const rs=await fetch(edgeBase()+'/v1/analista-grafico',{method:'POST',credentials:'omit',signal:ac.signal,headers:{'content-type':'application/json',Authorization:'Bearer '+tk},body:JSON.stringify(corpo)});
    const j=await rs.json().catch(()=>({}));
    restantes=fin(j?.restantes)?j.restantes:null;
    if(rs.ok&&j?.ok&&j.resultado){ia=j.resultado;modelo=String(j.modelo||'')}
    else{soMotor=true;aviso=rs.status===401?'Sua sessão expirou. Entre de novo para receber a interpretação da IA; o motor técnico fez a leitura do método de '+nomeAg+'.':String(j?.erro||'A IA não respondeu agora. A leitura abaixo é do método de '+nomeAg+' no motor técnico, sem interpretação.')}
   }catch(e){
    if(ac.signal.aborted)return;
    soMotor=true;aviso='Sem conexão com a IA agora. A leitura abaixo é do método de '+nomeAg+' no motor técnico, sem interpretação.';
   }
  }
  if(st.ctx!==ctx||st.agente!==agente||st.ativo?.ticker!==a.ticker){st.ocupado=null;return}
  const v=M().validarAcoes(ia||{},ctx,acao,agente);
  const ids=new Set(soMotor?cand.map(m=>m.id):v.ids);
  const marcas=cand.filter(m=>ids.has(m.id)).map(m=>({...m,justificativaIA:soMotor?'':(v.justificativas[m.id]||''),status:m.status||'ativa'}));
  const anterior=st.historico.find(r=>r.agente===agente&&r.status!=='limpa'&&r.acao===acao)||null;
  const dif=anterior?M().diferenca(anterior.marcas,marcas,(ctx.indicadores.atr14Regra??ctx.indicadores.atr14)):null;
  const rec={id:'aia-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),chave:chaveDe(a),owner:dono(),ticker:a.ticker,mercado:a.market,tf:st.tf,agente,acao,rotuloAcao,em:Date.now(),
   dados:ctx.dados,frescor:ctx.frescor,preco:ctx.indicadores.preco,indicadores:ctx.indicadores,metodo:resumoAgente(ctx,agente),
   leitura:M().leitura(ctx,agente,contexto),
   marcas,soMotor,aviso,modelo,restantes,status:'atual',eventos:[],
   ia:soMotor?null:camposIA(ia,v,agente),
   mudou:dif&&(dif.novas.length||dif.movidas.length||dif.saiu.length)?dif.texto:[]};
  st.analises[agente]=rec;st.ocupado=null;ajustarCamada(agente);
  if(st.comparacao)st.comparacao=M().compararAgentes(ctx,st.ctxAurea);
  st.status=nomeAg+' desenhou '+(soMotor?'pelo próprio método (sem IA) ':'')+rotuloAcao.toLowerCase()+' em '+a.ticker+': '+marcas.length+(marcas.length===1?' marcação.':' marcações.');
  desenharAnalise();
  if(!st.usuarioMexeu)enquadrarAnalise(rec);
  checarAoVivo(true);
  await guardar(rec);
  pinta();
 }
 /* A camada segue a pessoa: se ela escolheu ver só o outro agente, a análise nova entra ao lado, sem esconder a do outro. */
 function ajustarCamada(agente){
  const c=st.camada;if(!c)return;
  if(c==='nenhum')st.camada=agente;
  else if(c!=='ambos'&&c!==agente)st.camada='ambos';
 }
 async function limpar(){
  const a=st.analise,nome=M().AGENTES[st.agente]?.nome||'';
  if(!a){st.status='Não há marcações de '+nome+' neste gráfico.';pinta();return}
  a.status='limpa';await gravar(a);st.historico=await listar(a.chave);
  st.analises[a.agente]=null;st.destaque=null;desenharAnalise();
  const outro=a.agente==='aurea'?'livermore':'aurea';
  st.status='Marcações de '+nome+' removidas do gráfico'+(st.analises[outro]?'; as de '+M().AGENTES[outro].nome+' continuam':'')+'. A análise fica em Análises anteriores.';pinta();
 }
 function alternarOcultas(){st.ocultas=!st.ocultas;desenharAnalise();if(!st.ocultas)st.prim?.req?.();st.status=st.ocultas?'Marcações ocultas.':'Marcações à mostra.';pinta()}
 async function abrirRegistro(id){
  const r=st.historico.find(x=>x.id===id);if(!r)return;
  if(r.status==='limpa'){r.status='antiga';await gravar(r)}
  st.analises[r.agente]=r;
  if(r.agente!==st.agente){const c=camadaEf();st.camada=c==='nenhum'?r.agente:c==='ambos'||c===r.agente?c:'ambos'}
  st.status='Análise de '+M().AGENTES[r.agente].nome+' de '+quando(r.em)+' de volta ao gráfico.';
  desenharAnalise();enquadrarAnalise(r,true);pinta();
 }
 async function remover(id){
  await apagar(id);
  for(const g of AGS)if(st.analises[g]?.id===id)st.analises[g]=null;
  desenharAnalise();st.historico=await listar(chaveDe(st.ativo));st.status='Análise removida deste aparelho.';pinta();
 }
 /* Comparação: os dois métodos sobre os mesmos candles deste ativo e período, cada um com a própria justificativa. */
 async function compararAgentes(){
  if(st.comparacao){st.comparacao=null;st.status='Comparação fechada.';pinta();return}
  if(!st.ctx||!M()){st.status='Aguarde os candles carregarem.';pinta();return}
  const ctx=st.ctx;
  if(!st.ctxAurea)st.ctxAurea=await contextoAurea(st.ativo.ticker);
  if(st.ctx!==ctx)return;
  st.comparacao=M().compararAgentes(ctx,st.ctxAurea);
  st.camada='ambos';desenharAnalise();
  const c=st.comparacao;
  st.status='Áurea × Livermore em '+st.ativo.ticker+' ('+TF_NOME[st.tf]+'), mesmos candles: '+c.concordancias.length+(c.concordancias.length===1?' ponto em comum, ':' pontos em comum, ')+c.discordancias.length+(c.discordancias.length===1?' divergência.':' divergências.');
  pinta();
 }

 /* ---------------- tempo real (determinístico) ---------------- */
 function checarAoVivo(semAviso){
  if(!st.ctx||!M())return;
  const viv=T()?.ativoAnalista?.();if(!viv||viv.ticker!==st.ctx.ticker)return;
  const px=Number(viv.precoVivo);if(!(px>0))return;
  st.ultimoPx=px;
  const todos=[];
  for(const g of AGS){
   const a=st.analises[g];if(!a||a.ticker!==viv.ticker||a.status==='limpa')continue;
   const dir=g==='livermore'?(st.ctx.porAgente?.livermore?.plano?.dir||st.ctx.plano?.dir||'compra'):'compra';
   const ev=M().monitorar(a.marcas,px,dir,Date.now(),(st.ctx.indicadores.atr14Regra??st.ctx.indicadores.atr14));
   if(!ev.length)continue;
   for(const e of ev){const m=a.marcas.find(x=>x.id===e.id);if(m)m.status=e.para;a.eventos.push(e);todos.push(M().AGENTES[g].nome+': '+e.texto)}
   if(ev.some(e=>e.para==='invalidada'))a.status='invalidada';
   a.eventos=a.eventos.slice(-30);
   void gravar(a);
  }
  if(!todos.length)return;
  if(!semAviso){st.eventosNovos=todos;st.status='O cenário mudou. '+todos.join(' ')}
  desenharAnalise();pinta();
 }
 function atualizarVela(){
  const viv=T()?.ativoAnalista?.();if(!viv||!st.velas||!st.ctx||viv.ticker!==st.ctx.ticker)return;
  const px=Number(viv.precoVivo);if(!(px>0)||viv.fontePreco==='Candle')return;
  const b=st.ctx.bars.at(-1);if(!b)return;
  try{st.velas.update({time:tempo(b.t),open:b.o,high:Math.max(b.h,px),low:Math.min(b.l,px),close:px})}catch{}
 }
 let tmAoVivo=null;
 function aoVivo(){
  if(!st.ligado||d.hidden)return;
  if(tmAoVivo)return;
  tmAoVivo=setTimeout(()=>{tmAoVivo=null;atualizarVela();checarAoVivo(false)},1500);
 }
 function relogio(){
  clearInterval(st.timer);
  st.timer=setInterval(()=>{
   if(!st.ligado||d.hidden)return;
   const passo=st.tf==='1d'?30*60e3:st.tf==='1h'?5*60e3:2*60e3;
   if(Date.now()-st.ultimaBusca>passo&&!st.carregando)void carregarDados(true);
  },60e3);
 }

 /* ---------------- interface ---------------- */
 function painelEl(){return d.getElementById('aia-painel')}
 function htmlMenu(){
  const it=id=>'<button type="button" role="menuitemradio" aria-checked="'+(st.agente===id&&st.ligado)+'" class="aia-item" data-aia-agente="'+id+'"><strong>'+E(M()?.AGENTES[id]?.nome||id)+'</strong><span>'+E(M()?.AGENTES[id]?.papel||'')+'</span></button>';
  return it('aurea')+it('livermore')+
   (st.ligado?'<button type="button" role="menuitem" class="aia-item aia-item-sair" data-aia-encerrar="1" data-no-hold="1"><strong>Encerrar controle do gráfico</strong><span>Volta ao gráfico do TradingView</span></button>':'');
 }
 function abrirMenu(btn){
  const painel=btn.closest('.tech-tv-panel');if(!painel)return;
  let menu=d.getElementById('aia-menu');
  if(!menu){menu=d.createElement('div');menu.id='aia-menu';menu.className='aia-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Escolha o analista');}
  if(menu.parentElement!==painel)painel.insertBefore(menu,painel.querySelector('#tech-tv-mount'));
  menu.innerHTML=htmlMenu();menu.hidden=false;st.menuAberto=true;st.menuBtn=btn;btn.setAttribute('aria-expanded','true');
  (menu.querySelector('[aria-checked="true"]')||menu.querySelector('.aia-item'))?.focus();
 }
 function fecharMenu(focar){
  const menu=d.getElementById('aia-menu');if(menu)menu.hidden=true;st.menuAberto=false;
  const btn=d.querySelector('[data-aia-abrir]');btn?.setAttribute('aria-expanded','false');
  if(focar)btn?.focus();
 }
 function escolherAgente(id){
  fecharMenu(false);
  const mudou=st.agente!==id;st.agente=id;
  if(!st.ligado){st.ligado=true;T()?.analistaModo?.(true);relogio()}
  if(mudou){
   st.destaque=null;
   /* A camada de um agente só, escolhida pela pessoa, passa a seguir o agente no controle; "os dois" e "nenhum" ficam. */
   if(st.camada==='aurea'||st.camada==='livermore')st.camada=null;
   if(!st.analises[id])st.analises[id]=st.historico.find(r=>r.agente===id&&r.status!=='limpa')||null;
   desenharAnalise();
  }
  st.status=M()?.AGENTES[id]?(M().AGENTES[id].nome+' está no controle do gráfico. Escolha uma ação.'):'';
  sincronizar();
  setTimeout(()=>painelEl()?.querySelector('[data-aia-acao="completa"]')?.focus(),60);
 }
 function encerrar(){
  fecharMenu(false);
  st.ligado=false;clearInterval(st.timer);st.timer=null;
  try{st.abortIa?.abort()}catch{}
  destruirGrafico();painelEl()?.remove();
  st.ctx=null;st.analises={aurea:null,livermore:null};st.comparacao=null;st.camada=null;st.destaque=null;st.chave='';st.status='';
  T()?.analistaModo?.(false);
  setTimeout(()=>d.querySelector('[data-aia-abrir]')?.focus(),60);
 }
 function htmlFrescor(){
  const c=st.ctx;if(!c)return '';
  const f=c.frescor||{},ate=c.dados?.ate;
  const txt=f.estado==='atrasado'?'Dados atrasados · último candle '+quando(ate):'Último candle '+quando(ate);
  return '<span class="aia-fresco'+(f.estado==='atrasado'?' atrasado':'')+'">'+E(txt)+(c.dados?.fonte?' · '+E(c.dados.fonte):'')+'</span>';
 }
 const lis=arr=>(arr||[]).filter(Boolean).map(x=>'<li>'+E(x)+'</li>').join('');
 const OPORT={confirmada:'Oportunidade técnica confirmada',aguardando:'Aguardando confirmação técnica',sem_setup:'Sem setup técnico agora'};
 function htmlLeitura(l,aberto){
  if(!l?.secoes?.length)return '';
  return '<details class="aia-leitura" data-aia-det="leitura"'+(aberto?' open':'')+'><summary>Leitura do método de '+E(M().AGENTES[l.agente].nome)+(aberto?' (motor técnico, sem IA)':'')+'</summary>'+
   '<p class="aia-sub">'+E(l.pergunta)+'</p>'+l.secoes.map(s=>'<p class="aia-sub">'+E(s.titulo)+'</p><ul>'+lis(s.linhas)+'</ul>').join('')+
   '<p><strong>Conclusão:</strong> '+E(l.conclusao)+'</p></details>';
 }
 function htmlIA(a){
  const ia=a.ia;if(!ia)return '';
  let h='<div class="aia-ia aia-ia-'+E(a.agente)+'"><span class="aia-selo">Interpretação da IA · '+E(M().AGENTES[a.agente].nome)+'</span><p>'+E(ia.resumo)+'</p>';
  if(a.agente==='aurea'){
   if(ia.cenario)h+='<p class="aia-sub">Cenário</p><p>'+E(ia.cenario)+'</p>';
   const t=ia.teses||{};
   if(t.otimista||t.neutra||t.pessimista)h+='<dl class="aia-cen">'+(t.otimista?'<dt>Tese otimista</dt><dd>'+E(t.otimista)+'</dd>':'')+(t.neutra?'<dt>Tese neutra</dt><dd>'+E(t.neutra)+'</dd>':'')+(t.pessimista?'<dt>Tese pessimista</dt><dd>'+E(t.pessimista)+'</dd>':'')+'</dl>';
   const p=ia.perspectiva||{};
   if(p.medio||p.longo)h+='<dl class="aia-cen">'+(p.medio?'<dt>Médio prazo</dt><dd>'+E(p.medio)+'</dd>':'')+(p.longo?'<dt>Longo prazo</dt><dd>'+E(p.longo)+'</dd>':'')+'</dl>';
   for(const [k,n] of [['macro','Macro'],['fundamentos','Fundamentos'],['mercado','Mercado'],['riscos','O que pode mudar a perspectiva']])if(ia[k]?.length)h+='<p class="aia-sub">'+n+'</p><ul>'+lis(ia[k])+'</ul>';
  }else{
   if(ia.oportunidade)h+='<p class="aia-op aia-op-'+E(ia.oportunidade)+'"><strong>'+E(OPORT[ia.oportunidade]||'')+'</strong></p>';
   if(ia.estrutura)h+='<p class="aia-sub">Estrutura</p><p>'+E(ia.estrutura)+'</p>';
   if(ia.leitura?.length)h+='<ul>'+lis(ia.leitura)+'</ul>';
   const pl=ia.plano||{};
   if(pl.gatilho||pl.stop||pl.alvos)h+='<dl class="aia-cen">'+(pl.gatilho?'<dt>Gatilho</dt><dd>'+E(pl.gatilho)+'</dd>':'')+(pl.stop?'<dt>Stop</dt><dd>'+E(pl.stop)+'</dd>':'')+(pl.alvos?'<dt>Alvos</dt><dd>'+E(pl.alvos)+'</dd>':'')+(pl.relacao?'<dt>Retorno sobre o risco</dt><dd>'+E(pl.relacao)+'</dd>':'')+'</dl>';
   const c=ia.cenarios||{};
   if(c.rompimento||c.invalidacao)h+='<dl class="aia-cen">'+(c.rompimento?'<dt>Rompimento</dt><dd>'+E(c.rompimento)+'</dd>':'')+(c.invalidacao?'<dt>Invalidação</dt><dd>'+E(c.invalidacao)+'</dd>':'')+'</dl>';
  }
  if(ia.conclusao)h+='<p><strong>Conclusão:</strong> '+E(ia.conclusao)+'</p>';
  if(ia.faltam?.length)h+='<p class="aia-nota">Faltam dados: '+E(ia.faltam.join('; '))+'</p>';
  if(ia.sugerirPeriodo&&ia.sugerirPeriodo!==st.tf)h+='<button type="button" class="btn s" data-aia-tf="'+E(ia.sugerirPeriodo)+'">'+E(M().AGENTES[a.agente].nome)+' sugere ver em '+E(TF_NOME[ia.sugerirPeriodo])+'</button>';
  return h+'</div>';
 }
 function htmlResultado(){
  const a=st.analise,nomeAtual=M().AGENTES[st.agente]?.nome||'';
  if(!a)return '<p class="aia-vazio">Escolha uma ação. '+E(nomeAtual)+' lê os candles reais de '+E(st.ativo?.ticker||'')+' pelo próprio método; a IA escolhe e explica.</p>';
  const nome=M().AGENTES[a.agente].nome;
  let h='<div class="aia-res-cab"><span class="aia-cor aia-cor-ag" style="background:'+E(cores()[a.agente])+'" aria-hidden="true"></span><strong>'+E(nome)+'</strong> · '+E(a.rotuloAcao||M().ACOES_AGENTE[a.agente]?.[a.acao]?.rotulo||'')+' · '+E(TF_NOME[a.tf]||a.tf)+' · '+E(quando(a.em))+' <span class="aia-st aia-st-'+E(a.status)+'">'+E(STATUS_NOME[a.status]||a.status)+'</span></div>';
  if(a.dados&&st.ctx&&a.dados.ate!==st.ctx.dados?.ate)h+='<p class="aia-nota">Feita com candles até '+E(quando(a.dados.ate))+'. As marcações ficam nos preços e datas originais; toque na ação de novo para atualizar.</p>';
  if(a.soMotor)h+='<p class="aia-nota">'+E(a.aviso||'Só motor técnico, sem interpretação da IA.')+'</p>';
  h+=htmlIA(a);
  h+=htmlLeitura(a.leitura,!a.ia);
  if(a.mudou?.length)h+='<div class="aia-mudou"><p class="aia-sub">O que mudou desde a análise anterior de '+E(nome)+'</p><ul>'+lis(a.mudou)+'</ul></div>';
  if(a.eventos?.length)h+='<div class="aia-mudou"><p class="aia-sub">Desde a análise, pelo preço ao vivo</p><ul>'+a.eventos.slice(-5).reverse().map(e=>'<li>'+E(quando(e.em))+' · '+E(e.texto)+'</li>').join('')+'</ul>'+
   '<button type="button" class="btn s" data-aia-acao="'+E(a.acao)+'">Reanalisar com '+E(nome)+'</button></div>';
  const vis=(a.marcas||[]);
  h+='<details class="aia-marcas"'+(st.abertoMarcas?' open':'')+' data-aia-det="marcas"><summary>Marcações de '+E(nome)+' ('+vis.length+')</summary><ul>'+vis.map(m=>{
   const conf=fin(m.confianca)?' · confiança '+Math.round(m.confianca*100)+'%':'';
   const stt=m.status&&m.status!=='ativa'?' · '+m.status:'';
   const focavel=m.forma!=='info'&&m.forma!=='serie';
   return '<li><span class="aia-cor" style="background:'+E(corDe(m))+'" aria-hidden="true"></span><div><strong>'+E(m.rotulo)+'</strong><span class="aia-meta">'+E(conf+stt)+'</span><p>'+E(m.justificativa)+'</p>'+(m.justificativaIA?'<p class="aia-just-ia"><span class="aia-selo">IA</span> '+E(m.justificativaIA)+'</p>':'')+
    (focavel?'<button type="button" class="btn s" data-aia-focar="'+E(m.id)+'" aria-label="Ver no gráfico: '+E(m.rotulo)+'">Ver no gráfico</button>':'')+'</div></li>'}).join('')+'</ul></details>';
  return h;
 }
 function htmlComparacao(){
  const c=st.comparacao;if(!c)return '';
  const item=x=>'<li><strong>'+E(x.tema)+'</strong><p><span class="aia-tag aia-tag-aurea">Áurea</span> '+E(x.aurea)+'</p><p><span class="aia-tag aia-tag-livermore">Livermore</span> '+E(x.livermore)+'</p></li>';
  const so=(arr,nome)=>arr.length?'<p class="aia-sub">Só '+nome+' marcou</p><ul>'+arr.slice(0,6).map(m=>'<li>'+E(m.rotulo)+'</li>').join('')+'</ul>':'';
  return '<div class="aia-comp" role="region" aria-label="Comparação Áurea e Livermore"><p class="aia-sub">Áurea × Livermore · mesmos candles até '+E(quando(c.mesmosDados?.ate))+(c.mesmosDados?.fonte?' · '+E(c.mesmosDados.fonte):'')+'</p>'+
   '<p class="aia-sub">Onde concordam ('+c.concordancias.length+')</p>'+(c.concordancias.length?'<ul>'+c.concordancias.map(item).join('')+'</ul>':'<p>Nenhum ponto em comum.</p>')+
   '<p class="aia-sub">Onde divergem ('+c.discordancias.length+')</p>'+(c.discordancias.length?'<ul>'+c.discordancias.map(item).join('')+'</ul>':'<p>Nenhuma divergência.</p>')+
   so(c.soAurea,'Áurea')+so(c.soLivermore,'Livermore')+
   '<p><span class="aia-tag aia-tag-aurea">Áurea</span> '+E(c.conclusoes.aurea)+'</p><p><span class="aia-tag aia-tag-livermore">Livermore</span> '+E(c.conclusoes.livermore)+'</p>'+
   '<p class="aia-nota">Comparação do motor técnico, pelo método de cada um. Toque em uma ação para receber a interpretação da IA de cada agente.</p></div>';
 }
 function htmlHistorico(){
  const lista=st.historico;if(!lista.length)return '';
  return '<details class="aia-hist"'+(st.abertoHist?' open':'')+' data-aia-det="hist"><summary>Análises anteriores ('+lista.length+')</summary>'+
   '<ul>'+lista.slice(0,12).map(r=>{const na=st.analises[r.agente]?.id===r.id;return '<li><span>'+E(quando(r.em))+' · '+E(M().AGENTES[r.agente].nome)+' · '+E(r.rotuloAcao||M().ACOES_AGENTE[r.agente]?.[r.acao]?.rotulo||r.acao)+' · <span class="aia-st aia-st-'+E(r.status)+'">'+E(STATUS_NOME[r.status]||r.status)+'</span>'+(na?' · no gráfico':'')+'</span>'+
    '<span class="aia-hist-b"><button type="button" class="btn s" data-aia-ver="'+E(r.id)+'" aria-label="Mostrar no gráfico a análise de '+E(M().AGENTES[r.agente].nome)+' de '+E(quando(r.em))+'">Ver</button><button type="button" class="btn s" data-aia-remover="'+E(r.id)+'" aria-label="Remover deste aparelho a análise de '+E(quando(r.em))+'">Remover</button></span></li>'}).join('')+'</ul></details>';
 }
 function htmlCamadas(){
  const c=camadaEf();
  return '<div class="aia-camadas" role="group" aria-label="Marcações no gráfico">'+CAMADAS.map(([id,r])=>{
   const n=id==='ambos'?AGS.filter(g=>st.analises[g]&&st.analises[g].status!=='limpa').length:id==='nenhum'?null:(st.analises[id]&&st.analises[id].status!=='limpa'?1:0);
   return '<button type="button" class="btn s aia-cam aia-cam-'+id+'" data-aia-camada="'+id+'" aria-pressed="'+(c===id)+'">'+E(r)+(n===0?' (sem análise)':'')+'</button>'}).join('')+'</div>';
 }
 function htmlPainel(){
  const ag=M()?.AGENTES[st.agente];if(!ag)return '';
  const outro=st.agente==='aurea'?'livermore':'aurea';
  const acoes=ACOES_UI[st.agente].map(([id,r])=>'<button type="button" class="btn s'+(id==='completa'?' aia-pri':'')+'" data-aia-acao="'+id+'"'+(st.ocupado?' disabled':'')+(st.ocupado===id?' aria-busy="true"':'')+'>'+r+'</button>').join('');
  const tfs=['15m','1h','1d'].map(t=>'<button type="button" class="btn s" data-aia-tf="'+t+'" aria-pressed="'+(st.tf===t)+'">'+E(TF_NOME[t])+'</button>').join('')+(st.ativo?.ticker?'<button type="button" class="btn s" data-abrir-grafico="'+E(st.ativo.ticker)+'">Gráfico completo</button>':'');
  const vis=agentesVisiveis().map(g=>st.analises[g]).filter(a=>a&&a.status!=='limpa');
  const total=vis.reduce((s,a)=>s+(a.marcas||[]).filter(m=>m.forma!=='info').length,0);
  return '<div class="aia-cab aia-ag-'+E(st.agente)+'"><div><span class="aia-cor aia-cor-ag" style="background:'+E(cores()[st.agente])+'" aria-hidden="true"></span><strong>'+E(ag.nome)+'</strong> <span class="aia-papel">'+E(ag.papel)+'</span><div class="aia-ativo">'+E(st.ativo?.ticker||'')+' · '+E(TF_NOME[st.tf]||st.tf)+(st.ativo?.precoVivo>0?' · '+E(br(st.ativo.precoVivo))+(st.ativo.fontePreco&&st.ativo.fontePreco!=='Candle'?' ('+E(st.ativo.fontePreco)+')':''):'')+' '+htmlFrescor()+'</div></div>'+
   '<button type="button" class="btn s" data-aia-agente="'+outro+'">Trocar para '+E(M().AGENTES[outro].nome)+'</button></div>'+
   '<div class="aia-acoes" role="group" aria-label="Ações de '+E(ag.nome)+'">'+acoes+'</div>'+
   htmlCamadas()+
   '<div class="aia-ctrl"><div class="aia-tfs" role="group" aria-label="Período do gráfico do analista">'+tfs+'</div>'+
   '<button type="button" class="btn s" data-aia-limpar="1">Limpar marcações de '+E(ag.nome)+'</button>'+
   '<button type="button" class="btn s" data-aia-ocultar="1" aria-pressed="'+st.ocultas+'">'+(st.ocultas?'Exibir marcações':'Ocultar marcações')+'</button>'+
   (vis.length?'<button type="button" class="btn s" data-aia-detalhe="1" aria-pressed="'+(st.detalhe==='completo')+'">'+(st.detalhe==='completo'?'Só o essencial':'Mostrar tudo ('+total+')')+'</button>':'')+
   (st.ctx?'<button type="button" class="btn s" data-aia-comparar="1" aria-pressed="'+(!!st.comparacao)+'">'+(st.comparacao?'Fechar comparação':'Comparar Áurea × Livermore')+'</button>':'')+
   (st.usuarioMexeu&&st.analise?'<button type="button" class="btn s" data-aia-enquadrar="1">Enquadrar a análise</button>':'')+
   '<button type="button" class="btn s" data-aia-encerrar="1" data-no-hold="1">Encerrar controle do gráfico</button></div>'+
   '<p class="aia-status" role="status" aria-live="polite">'+E(st.carregando?'Carregando candles de '+(st.ativo?.ticker||'')+'…':st.erro||st.status)+'</p>'+
   htmlComparacao()+
   '<div class="aia-res">'+htmlResultado()+'</div>'+htmlHistorico()+
   '<p class="aia-rodape">Hipóteses para estudo, não recomendação; nenhuma ordem é enviada. Gráfico: <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a>.</p>';
 }
 function pinta(){
  const p=painelEl();if(!p||!st.ligado)return;
  for(const det of p.querySelectorAll('details[data-aia-det]')){const k={marcas:'abertoMarcas',hist:'abertoHist'}[det.dataset.aiaDet];if(k)st[k]=det.open}
  const html=htmlPainel();if(p._h===html)return;
  const foco=d.activeElement&&p.contains(d.activeElement)?d.activeElement:null;
  const sel=foco?['data-aia-acao','data-aia-tf','data-aia-limpar','data-aia-ocultar','data-aia-detalhe','data-aia-encerrar','data-aia-agente','data-aia-ver','data-aia-remover','data-aia-comparar','data-aia-enquadrar','data-aia-camada','data-aia-focar'].find(k=>foco.hasAttribute(k)):null;
  const val=sel?foco.getAttribute(sel):'';
  p.innerHTML=html;p._h=html;
  if(sel){const n=p.querySelector('['+sel+'="'+(w.CSS?.escape?CSS.escape(val):val)+'"]');n?.focus?.({preventScroll:true})}
 }
 function garantirPainel(){
  const mount=d.getElementById('tech-tv-mount');if(!mount)return null;
  let p=painelEl();
  if(!p||p.previousElementSibling!==mount){p?.remove();p=d.createElement('div');p.id='aia-painel';p.className='aia-painel';p.setAttribute('role','region');p.setAttribute('aria-label','Analista IA');mount.after(p)}
  return p;
 }

 /* ---------------- sincronização com o Técnico ---------------- */
 let sincP=null;
 function sincronizar(){
  const btn=d.querySelector('[data-aia-abrir]');
  if(btn){btn.setAttribute('aria-pressed',String(st.ligado));btn.classList.toggle('on',st.ligado)}
  const on=!!T()?.analistaAtivo?.();
  /* De volta à aba com o modo ainda ligado no Técnico: retoma com o último analista escolhido. */
  if(on&&!st.ligado){if(st.agente&&M()){st.ligado=true;relogio()}else{T()?.analistaModo?.(false);return}}
  if(!on){if(st.chart||painelEl()){destruirGrafico();painelEl()?.remove()}if(st.ligado){st.ligado=false;clearInterval(st.timer)}return}
  if(sincP)return;
  sincP=Promise.resolve().then(async()=>{
   const a=T().ativoAnalista?.();if(!a?.ticker)return;
   if(!st.tf)st.tf=['15m','1h','1d'].includes(a.tf)?a.tf:'1d';
   const el=d.querySelector('[data-aia-mount] [data-aia-chart]');if(!el)return;
   const chave=chaveDe(a);
   /* Só troca de ativo ou período limpa o gráfico. A sessão que termina de carregar (ou renova) muda o dono
    * da chave, mas não deve apagar a análise que está na tela: aí só relê o histórico desse dono. */
   const semDono=k=>k.slice(k.indexOf('|')+1);
   const trocouAtivo=!st.chave||semDono(chave)!==semDono(st.chave);
   st.ativo=a;
   if(!trocouAtivo&&chave!==st.chave){
    st.chave=chave;st.historico=await listar(chave);
    for(const g of AGS)if(!st.analises[g])st.analises[g]=st.historico.find(r=>r.agente===g&&r.status!=='limpa')||null;
   }
   if(trocouAtivo){
    st.chave=chave;st.ctx=null;st.analises={aurea:null,livermore:null};st.comparacao=null;st.ctxAurea=null;st.destaque=null;st.eventosNovos=[];st.erro='';st.ultimoPx=null;
    limparDesenho();
    st.historico=await listar(chave);
    /* Cada agente volta com a própria análise mais recente deste ativo e período. */
    for(const g of AGS)st.analises[g]=st.historico.find(r=>r.agente===g&&r.status!=='limpa')||null;
   }
   garantirPainel();
   if(st.chartEl!==el||!st.chart){
    try{await montarGrafico(el)}catch(e){st.erro=String(e?.message||e);pinta();return}
    st.ctx=null;
   }
   if(!st.ctx||trocouAtivo)await carregarDados(false);
   else{atualizarVela();checarAoVivo(true)}
   pinta();
  }).finally(()=>{sincP=null});
 }
 function trocarTf(tf){
  if(!['15m','1h','1d'].includes(tf)||tf===st.tf)return;
  st.tf=tf;st.chave='';st.ctx=null;
  if(st.chart)st.chart.applyOptions({timeScale:{timeVisible:tf!=='1d'}});
  sincronizar();
 }
 function sair(){
  clearInterval(st.timer);st.timer=null;clearTimeout(tmAoVivo);tmAoVivo=null;
  try{st.abortIa?.abort()}catch{}
  fecharMenu(false);destruirGrafico();painelEl()?.remove();
  st.ligado=false;st.ctx=null;st.chave='';st.analises={aurea:null,livermore:null};st.comparacao=null;st.camada=null;st.destaque=null;
 }

 /* ---------------- eventos ---------------- */
 d.addEventListener('click',e=>{
  const t=e.target.closest?.('[data-aia-abrir],[data-aia-agente],[data-aia-encerrar],[data-aia-acao],[data-aia-tf],[data-aia-limpar],[data-aia-ocultar],[data-aia-detalhe],[data-aia-ver],[data-aia-remover],[data-aia-comparar],[data-aia-enquadrar],[data-aia-camada],[data-aia-focar]');
  if(!t){if(st.menuAberto&&!e.target.closest?.('#aia-menu'))fecharMenu(false);return}
  e.preventDefault();
  if(t.hasAttribute('data-aia-abrir')){st.menuAberto?fecharMenu(true):abrirMenu(t);return}
  if(t.hasAttribute('data-aia-agente'))return escolherAgente(t.getAttribute('data-aia-agente'));
  if(t.hasAttribute('data-aia-encerrar'))return encerrar();
  if(t.hasAttribute('data-aia-acao'))return void executar(t.getAttribute('data-aia-acao'));
  if(t.hasAttribute('data-aia-tf'))return trocarTf(t.getAttribute('data-aia-tf'));
  if(t.hasAttribute('data-aia-limpar'))return void limpar();
  if(t.hasAttribute('data-aia-ocultar'))return alternarOcultas();
  if(t.hasAttribute('data-aia-detalhe'))return alternarDetalhe();
  if(t.hasAttribute('data-aia-ver'))return void abrirRegistro(t.getAttribute('data-aia-ver'));
  if(t.hasAttribute('data-aia-camada'))return escolherCamada(t.getAttribute('data-aia-camada'));
  if(t.hasAttribute('data-aia-focar'))return focar(t.getAttribute('data-aia-focar'));
  if(t.hasAttribute('data-aia-remover'))return void remover(t.getAttribute('data-aia-remover'));
  if(t.hasAttribute('data-aia-comparar'))return void compararAgentes();
  if(t.hasAttribute('data-aia-enquadrar')){st.destaque=null;desenharAnalise();enquadrarAnalise(st.analise,true);pinta()}
 },true);
 d.addEventListener('keydown',e=>{
  if(!st.menuAberto)return;
  const menu=d.getElementById('aia-menu');if(!menu)return;
  if(e.key==='Escape'){e.preventDefault();fecharMenu(true);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   const itens=[...menu.querySelectorAll('.aia-item')];const i=itens.indexOf(d.activeElement);
   const n=itens[(i+(e.key==='ArrowDown'?1:-1)+itens.length)%itens.length];if(n){e.preventDefault();n.focus()}
  }
  if(e.key==='Tab'&&menu.contains(d.activeElement))fecharMenu(false);
 });
 d.addEventListener('diario:profit-cotacoes',aoVivo);
 d.addEventListener('visibilitychange',()=>{if(!d.hidden&&st.ligado)aoVivo()});

 w.DiarioAnalistaIA=Object.freeze({VERSAO:1502,sincronizar,sair,_st:st,_desenhar:desenharAnalise,_visiveis:visiveis,_agentesVisiveis:agentesVisiveis,_camada:escolherCamada,_focar:focar,_faixa:()=>{try{return st.chart?.timeScale().getVisibleLogicalRange()}catch{return null}}});
})(window,document);
