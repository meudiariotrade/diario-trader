/* Lote de boot (4 módulos) · SHA256 0c61fb79b9a39774a448ec2b837b22127657d77a9d84bb9bc519e0e39c124efd */
/* === terminal-gestos-seguros.js === */
/* Diário Trader v522 — patch isolado de gestos de análise.
 * Não altera o Profit Pro, dados, ordens, rotas ou navegação intencional.
 * Mãozinha padrão: continua sendo controlada pelo gráfico existente (v418).
 * Modos Preço/Tempo: usam a API pública TRM.tec.chartView, com atualização incremental.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.TraderGestosSeguros) return;

  const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
  const modes = new Map();
  let drag = null, swipe = null, scheduled = false;
  const chartOf = el => el?.closest?.('svg[data-g9svg]');
  const validPanel = svg => {
    const n = Number(svg?.dataset?.g9svg);
    return svg?.dataset?.g9svg !== undefined && Number.isInteger(n) && n >= 0 ? n : null;
  };
  const send = (panel, action, value, anchor) => {
    if (typeof root.TRM?.tec?.chartView !== 'function') return false;
    try { root.TRM.tec.chartView(panel, action, value, anchor); return true; }
    catch (err) { root.console?.warn?.('[Terminal] gesto não aplicado:', err); return false; }
  };
  const modeOf = panel => modes.get(panel) || 'hand';
  const modeLabel = {hand:'✋ Mover',price:'↕ Preço',time:'↔ Tempo'};
  const protectionArea = target => {
    if (!target?.closest || !doc.getElementById('app')?.contains(target)) return null;
    const chart = target.closest('svg[data-g9svg], .g418-toolbar, #v421-gp .gp-svg');
    if (chart) return {kind:'grafico',element:chart};
    const season = target.closest('.us-rank, .us-events, .us-event-table, .us-rank-grid, .v357-extra, .v357-event, .v357-corr-grid, .m409-plot, [data-sazonalidade], [data-seasonality]');
    if (season) return {kind:'sazonalidade',element:season};
    const table = target.closest('table, .anxt, .dtval-table-scroll, .m403-table, .m409-table, .tblscroll, .table-scroll, [data-horizontal-scroll]');
    if (table) return {kind:'tabela',element:table};
    return null;
  };
  function info(panel, message) {
    const host = doc.querySelector('.g418-toolbar[data-g418-panel="'+panel+'"]');
    const sr = host?.querySelector('.g418-sr');
    if (sr) sr.textContent = message;
  }
  function updateControls(panel) {
    const sel = '.g522-tool[data-g522-panel="'+panel+'"]';
    for (const el of doc.querySelectorAll(sel)) {
      const summary = el.querySelector('summary');
      if (summary) summary.textContent = modeLabel[modeOf(panel)]+' ▾';
      for (const b of el.querySelectorAll('[data-g522-mode]'))
        b.setAttribute('aria-pressed', String(b.dataset.g522Mode === modeOf(panel)));
      const scale = el.querySelector('[data-g522-action="scale"]');
      if (scale) {
        let log = true;
        try { log = root.TerminalChart?.axis?.(panel)?.log !== false; } catch (_) {}
        scale.textContent = log ? 'Escala: logarítmica' : 'Escala: linear';
      }
    }
  }
  function addTools() {
    scheduled = false;
    for (const svg of doc.querySelectorAll('svg[data-g9svg]')) {
      const p = validPanel(svg), host = svg.closest('[data-trp],.trpb') || svg.parentElement;
      if (p === null || !host) continue;
      const toolbar = host.querySelector('.g418-toolbar[data-g418-panel="'+p+'"]');
      if (!toolbar || toolbar.querySelector('.g522-tool')) continue;
      const node = doc.createElement('details');
      node.className = 'g522-tool';
      node.dataset.g522Panel = String(p);
      node.innerHTML =
        '<summary aria-label="Modo de interação do gráfico">✋ Mover ▾</summary>'+
        '<div class="g522-menu" role="group" aria-label="Ajustes do gráfico">'+
        '<div class="g522-modes">'+
        '<button type="button" data-g522-mode="hand" aria-pressed="true">✋ Mãozinha</button>'+
        '<button type="button" data-g522-mode="price" aria-pressed="false">↕ Ajustar preço</button>'+
        '<button type="button" data-g522-mode="time" aria-pressed="false">↔ Ajustar tempo</button>'+
        '</div><p class="g522-hint">Escolha o modo e arraste no gráfico. No modo Mãozinha, mova preço e tempo juntos.</p>'+
        '<div class="g522-actions">'+
        '<button type="button" data-g522-action="zoom-in" title="Aproximar tempo">Zoom +</button>'+
        '<button type="button" data-g522-action="zoom-out" title="Afastar tempo">Zoom −</button>'+
        '<button type="button" data-g522-action="scale">Escala: logarítmica</button>'+
        '<button type="button" data-g522-action="latest">Ir ao ponto atual</button>'+
        '</div></div>';
      const reset = toolbar.querySelector('[data-g418-action="reset"]');
      toolbar.insertBefore(node,reset||toolbar.firstChild);
      updateControls(p);
    }
  }
  function queueTools() {
    if (scheduled) return;
    scheduled = true;
    root.requestAnimationFrame?.(addTools) || addTools();
  }

  doc.addEventListener('click', e => {
    const button = e.target.closest?.('[data-g522-mode], [data-g522-action]');
    if (!button) return;
    const host = button.closest('.g522-tool');
    if (!host) return;
    e.preventDefault();
    e.stopPropagation();
    const panel = Number(host.dataset.g522Panel);
    if (!Number.isInteger(panel) || panel < 0) return;
    if (button.hasAttribute('data-g522-mode')) {
      if (drag) { drag = null; }
      const mode = button.dataset.g522Mode;
      if (!Object.hasOwn(modeLabel,mode)) return;
      modes.set(panel,mode);
      info(panel,'Modo '+modeLabel[mode]);
      updateControls(panel);
      host.open = false;
      return;
    }
    const action = button.dataset.g522Action;
    if (action === 'scale') send(panel,'scale',0);
    if (action === 'latest') send(panel,'latest',0);
    if (action === 'zoom-in') send(panel,'zoom',.8,.5);
    if (action === 'zoom-out') send(panel,'zoom',1.25,.5);
    updateControls(panel);
    info(panel, action === 'latest'?'Voltou ao ponto atual':action==='scale'?'Escala alterada':'Zoom ajustado');
    if (action !== 'scale') host.open = false;
  },true);

  // Janela/captura executa antes do handler legado registrado em document.
  // Somente os modos explícitos Preço e Tempo interceptam pointer events.
  function down(e) {
    const svg = chartOf(e.target);
    if (!svg || e.button > 0) return;
    const panel = validPanel(svg);
    if (panel === null || modeOf(panel) === 'hand') return;
    const box = svg.getBoundingClientRect();
    if (box.width < 20 || box.height < 20) return;
    if (!drag || drag.panel!==panel) drag = {
      id:e.pointerId,panel,mode:modeOf(panel),box,
      points:new Map(),start:new Map(),multi:false,pinchStart:null,pinchEnd:null,
      pendingX:0,pendingY:0,frame:0,moved:false
    };
    drag.points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    drag.start.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(drag.points.size === 2){
      drag.multi = true;
      drag.pendingX=0;drag.pendingY=0;
      if(drag.frame)root.cancelAnimationFrame?.(drag.frame);
      drag.frame=0;
      drag.pinchStart=[...drag.points.values()].map(p=>({...p}));
    }
    if(e.cancelable)e.preventDefault();
    e.stopImmediatePropagation();
  }
  function flush(g) {
    if (!g || g.multi) return;
    const dx=g.pendingX,dy=g.pendingY;
    g.pendingX=0;g.pendingY=0;g.frame=0;
    if(Math.abs(dx)+Math.abs(dy)<.3) return;
    if(g.mode==='price') send(g.panel,'pricepan',clamp(dy/g.box.height,-.75,.75));
    if(g.mode==='time') send(g.panel,'page',clamp(dx/g.box.width,-.75,.75));
  }
  function move(e) {
    const g=drag;
    if(!g||!g.points.has(e.pointerId))return;
    const prev=g.points.get(e.pointerId), p={x:e.clientX,y:e.clientY};
    g.points.set(e.pointerId,p);
    if(e.cancelable)e.preventDefault();
    e.stopImmediatePropagation();
    if(g.multi){if(g.points.size===2)g.pinchEnd=[...g.points.values()].map(a=>({...a}));return;}
    g.pendingX+=p.x-prev.x;g.pendingY+=p.y-prev.y;
    if(Math.hypot(p.x-prev.x,p.y-prev.y)>2)g.moved=true;
    if(!g.frame)g.frame=root.requestAnimationFrame?root.requestAnimationFrame(()=>flush(g)):0;
    if(!root.requestAnimationFrame)flush(g);
  }
  function finish(e,cancelled) {
    const g=drag;
    if(!g||!g.points.has(e.pointerId))return;
    g.points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(e.cancelable)e.preventDefault();
    e.stopImmediatePropagation();
    if(g.multi&&g.points.size===2)g.pinchEnd=[...g.points.values()].map(p=>({...p}));
    g.points.delete(e.pointerId);
    if(g.points.size)return;
    if(g.frame)root.cancelAnimationFrame?.(g.frame);
    g.frame=0;
    drag=null;
    if(cancelled)return;
    if(g.multi&&g.pinchStart&&g.pinchEnd){
      const dist=a=>Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);
      const start=dist(g.pinchStart),end=dist(g.pinchEnd);
      if(start>20&&end>20&&Math.abs(end/start-1)>.05){
        const zoom=clamp(start/end,.45,2.3);
        send(g.panel,'zoom',zoom,clamp(((g.pinchStart[0].x+g.pinchStart[1].x)/2-g.box.left)/g.box.width,0,1));
        send(g.panel,'pricezoom',zoom);
      }
    } else flush(g);
    info(g.panel,g.multi?'Pinça aplicada':g.mode==='price'?'Preço deslocado':'Tempo deslocado');
  }
  root.addEventListener('pointerdown',down,true);
  root.addEventListener('pointermove',move,{capture:true,passive:false});
  root.addEventListener('pointerup',e=>finish(e,false),true);
  root.addEventListener('pointercancel',e=>finish(e,true),true);
  root.addEventListener('blur',()=>{if(drag?.frame)root.cancelAnimationFrame?.(drag.frame);drag=null;swipe=null;});

  // Protege gestos internos sem impedir a rolagem NATIVA de tabelas/sazonalidade.
  // Deixa a área externa e os seletores de abas livres para navegação intencional.
  root.addEventListener('touchstart',e=>{
    if(e.touches?.length!==1){swipe=null;return;}
    const area=protectionArea(e.target);
    if(!area){swipe=null;return;}
    const t=e.touches[0];
    swipe={area:area.kind,x:t.clientX,y:t.clientY,protected:false};
  },{capture:true,passive:true});
  root.addEventListener('touchmove',e=>{
    if(!swipe)return;
    if(e.touches?.length!==1){swipe=null;return;}
    const t=e.touches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y;
    if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.35)swipe.protected=true;
    if(swipe.protected){
      // Não usar preventDefault aqui: Safari precisa receber a rolagem horizontal.
      e.stopPropagation();
    }
  },{capture:true,passive:true});
  root.addEventListener('touchend',e=>{
    if(!swipe)return;
    const locked=swipe.protected,area=swipe.area;
    swipe=null;
    if(locked){
      e.stopPropagation();
      try{root.dispatchEvent(new CustomEvent('dt:gesto-interno',{detail:{area,at:new Date().toISOString()}}));}catch(_){}
    }
  },{capture:true,passive:true});
  root.addEventListener('touchcancel',()=>{swipe=null},{capture:true,passive:true});

  function ready(){
    addTools();
    const target=doc.getElementById('app')||doc.body;
    if(root.MutationObserver&&target)new MutationObserver(queueTools).observe(target,{childList:true,subtree:true});
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',ready,{once:true});
  else ready();
  root.TraderGestosSeguros=Object.freeze({version:'v522-patch525',modeOf,protectionArea});
})(window,document);;
/* === terminal-fonte-v533.js === */
/* Gerado de src/navigation/terminal-fonte.js · SHA256 2606c556fb4b486f3a1170f9cd436840a6fe44ceee8a091ea7592facbf1a4408 */
(function(root,doc){"use strict";if(!root||!doc||root.DIARIO_FONTE_GP533)return;const style=doc.createElement("style");style.textContent=["#v421-gp .gp533-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 12px;background:#0e0f10;border-top:1px solid #2f3136;color:#d6d3cd;font:500 11px/1.4 system-ui,-apple-system,sans-serif}",'#v421-gp .gp533-status[data-health="error"]{background:#302612;color:#dfc79a}','#v421-gp .gp533-status[data-health="empty"]{color:#c7d0ce}','#v421-gp .gp533-status[data-health="stale"]{color:#dfc79a}',"#v421-gp .gp533-status button{margin-left:auto;min-height:40px;padding:4px 8px;border-radius:6px;border:1px solid #4a4e55;background:#212226;color:#efeeeb;font:600 11px system-ui;touch-action:manipulation}","#v421-gp .gp533-status button:disabled{opacity:.5;cursor:wait}","@media(max-width:690px){#v421-gp .gp533-status{padding:8px 8px;gap:4px 8px}#v421-gp .gp533-status button{margin-left:0}}"].join("\n");(doc.head||doc.documentElement).appendChild(style);const safe=(fn,fallback)=>{try{return fn()}catch(_){return fallback}};const fmt=stamp=>{try{return new Date(stamp*1e3).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"})}catch(_){return"data indisponível"}};let pending=false;function snapshot(){const state=safe(()=>root.DIARIO_GP421?.state?.(),null),tec=root.TRM?.tec;if(!state||!tec)return null;const symbol=String(state.a||"").toUpperCase(),period=String(state.per||"1A");const interval=["1D","1d","3D","3d","1M","1m","5D","5d"].includes(period)?"5m":"1d";const candidates=[interval,"1d","5m"];let rows=[],iv=interval;for(const item of candidates){const data=safe(()=>tec.velas?.(symbol,item)?.L,[]);if(Array.isArray(data)&&data.length){rows=data;iv=item;break}}const valid=rows.filter(r=>Array.isArray(r)&&Number.isFinite(Number(r[0]))&&Number(r[0])>0&&Number.isFinite(Number(r[4]))&&Number(r[4])>0);const latest=valid.reduce((max,r)=>Math.max(max,Number(r[0])),0);const errors=[interval,"1d","5m"].map(x=>safe(()=>tec.erroVelas?.(symbol,x),"")).filter(Boolean);const error=String(errors[0]||"").slice(0,170);const age=latest?Date.now()/1e3-latest:Infinity;const stale=latest&&age>(iv==="1d"?7*86400:3*86400);const code=/yahoo404|yahoo.{0,15}404|404.{0,15}yahoo|http.?404|not found/i.test(error)?"Yahoo 404":null;return{symbol:symbol,period:period,interval:iv,count:valid.length,latest:latest,error:error,code:code,stale:!!stale,catalogo:root.DiarioDominios?.asset(symbol)||null}}function render(){const host=doc.getElementById("v421-gp");if(!host)return;const plot=host.querySelector("[data-gp-plot]");if(!plot)return;let bar=host.querySelector(".gp533-status");if(!bar){bar=doc.createElement("div");bar.className="gp533-status";bar.setAttribute("role","status");bar.setAttribute("aria-live","polite");const label=doc.createElement("span");label.className="gp533-label";const action=doc.createElement("button");action.type="button";action.textContent="↻ Tentar novamente";action.addEventListener("click",async()=>{if(pending)return;pending=true;action.disabled=true;action.textContent="Atualizando…";try{await(root.DIARIO_GP421?.load?.(true))}catch(_){}finally{pending=false;render()}});bar.append(label,action);plot.after(bar)}const data=snapshot();if(!data){bar.hidden=true;return}bar.hidden=false;const label=bar.querySelector(".gp533-label"),button=bar.querySelector("button");bar.dataset.health=data.error?"error":!data.latest?"empty":data.stale?"stale":"ok";let message="";if(data.error){message="🔴 Indisponível · "+data.symbol;if(data.latest)message+=" · último registro: "+fmt(data.latest)}else if(!data.latest)message="🔴 Indisponível · "+data.symbol;else message=(data.stale?"🟠 Atrasada":"Último registro")+" · "+data.symbol+" · "+fmt(data.latest)+" · "+(data.interval==="1d"?"diário":"intradiário");if(data.error)root.DiarioDiagnostico?.incident({endpoint:"Yahoo",ativo:data.symbol,mensagem:data.error,tentativa:pending?2:1,estado:"falhou"});else if(data.latest)root.DiarioDiagnostico?.recover({endpoint:"Yahoo",ativo:data.symbol});if(label.textContent!==message)label.textContent=message;button.disabled=pending;button.textContent=pending?"Atualizando…":"↻ Tentar novamente"}let timer=null;function start(){render();if(timer!==null)return;if(root.DiarioCiclos){if(root.DiarioCiclos.stats.tela!=="term")return;const scope=root.DiarioCiclos.scope("tela:term:fontes");timer=scope.interval(render,12e3);scope.add(()=>timer=null)}else timer=root.setInterval(()=>{if(!doc.hidden)render()},12e3)}doc.addEventListener("diario:tela",start);doc.addEventListener("diario:render",start);if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",start,{once:true});else start();root.DIARIO_FONTE_GP533={snapshot:snapshot,render:render}})(window,document);;
/* === estudos-rolagem-v528.js === */
/* Diário de Trader v523 — Estudos: ao abrir uma lição/capítulo a tela vai para o começo do conteúdo (não para o topo da página)
   e, ao voltar, a lista volta para onde você estava. Só acrescenta. */
(function(root){
'use strict';
const doc=root.document;if(!doc)return;
const g=(f,d)=>{try{const v=f();return v===undefined?d:v}catch(e){return d}};
const orig=root.scrollTo.bind(root);
let volta=null;const pos={};
function painel(){
  const b=[...doc.querySelectorAll('#app button,#app a')].find(x=>x.offsetParent&&/Voltar para Estudos/.test(x.textContent));
  return b?(b.closest('.card,section,.dt397-panel')||b.parentElement):null;
}
function topoCab(){const h=doc.querySelector('.dt393-top,.app-top,header');return h?Math.min(140,h.getBoundingClientRect().bottom):80}
root.scrollTo=function(a,b){
  try{
    const zero=(a===0&&(b===0||b===undefined))||(a&&typeof a==='object'&&!a.top);
    if(zero&&g(()=>tab,'')==='estudos'){
      if(volta!=null){const y=volta;volta=null;return orig(0,y)}
      const p=painel();
      if(p){const y=Math.max(0,p.getBoundingClientRect().top+root.scrollY-topoCab()-8);return orig(0,y)}
    }
  }catch(e){}
  return orig.apply(root,arguments);
};
root.addEventListener('click',e=>{
  if(g(()=>tab,'')!=='estudos')return;
  if(e.target.closest&&e.target.closest('[data-e2at],[data-dt393-route],[data-dt397-view],[data-ep]'))pos.aberto=0;
  const t=e.target.closest&&e.target.closest('[data-e2cap],[data-e2bib],[data-e2fc],[data-e2estr]');if(!t)return;
  if(t.dataset.e2cap||t.dataset.e2fc||t.dataset.e2estr){if(!pos.aberto)pos.lista=root.scrollY;pos.aberto=1}
  else if(t.dataset.e2bib!==undefined&&pos.aberto){volta=pos.lista;pos.aberto=0;setTimeout(()=>{volta=null},800)}
},true);
root.DIARIO_V523={painel};
})(typeof window!=='undefined'?window:globalThis);;
/* === acoes-fortes-v529.js === */
/* Diário de Trader v529 — Alertas: liga/desliga e limite das ações da B3 com puxada forte. Só acrescenta. */
(function(root){
'use strict';
try{if(typeof NP!=='undefined'&&!NP._v529){NP._v529=1;NP.on=NP.on||{};if(NP.on.acs===undefined)NP.on.acs=true;alSave();setTimeout(()=>{try{alPush()}catch(e){}},7000)}}catch(e){}
try{const ant=alAbHtml;alAbHtml=function(e){const L=(typeof NP!=='undefined'&&NP.movLim&&NP.movLim.ACOES)||5;return ant.apply(this,arguments)+`${e('acs','Ações da B3 com puxada forte, com o motivo')}<div class="sm mut" style="margin-bottom:6px">Qualquer ação com mais de R$ 30 mi negociados. As que você opera avisam a partir de 3%.</div><div class="v518-lim"><label>Ações<span><input type="number" inputmode="decimal" step="0.5" min="1" max="20" data-v529lim value="${L}">%</span></label></div>`}}catch(e){}
root.document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('[data-v529lim]');if(!i)return;const v=parseFloat(String(i.value).replace(',','.'));try{NP.movLim=NP.movLim||{};if(isFinite(v)&&v>0&&v!==5)NP.movLim.ACOES=v;else delete NP.movLim.ACOES;alSave();alPush()}catch(er){}},true);
})(typeof window!=='undefined'?window:globalThis);;
