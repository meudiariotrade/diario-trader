/* v573–v575 — organização das abas (fases 1, 2 e 3 da vistoria + Histórico, modalidades em chips, Importar).
   Só reorganiza e esconde: nenhum dado, aba ou conteúdo é apagado. */
(function(root,doc){
 'use strict';
 if(root.DiarioOrganizacao573)return;root.DiarioOrganizacao573=true;
 const $=(s,c=doc)=>c.querySelector(s),$$=(s,c=doc)=>[...c.querySelectorAll(s)];
 const app=()=>$('#app:not(.v503-fantasma)');
 const el=(tag,cls,txt)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
 const SVG={home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',dia:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',ops:'M4 8h13l-3-3M20 16H7l3 3',mercado:'M5 20V10M12 20V4M19 20v-7',estudos:'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5',analises:'M4 19V5M4 19h16M7 14l4-4 4 2 5-7',term:'M3 5h18v12H3zM8 21h8M12 17v4',carteiras:'M3 7h18v12H3zM16 13h2M3 7l3-3h12l3 3',imposto:'M6 3h9l4 4v14H6zM9 12h6M9 16h6',mais:'M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4'};
 const ico=k=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SVG[k]}"/></svg>`;
 const GRUPOS=[['Principal',[['home','Início'],['dia','Rotina'],['ops','Trades'],['mercado','Mercado'],['analises','Research'],['estudos','Financial Academy']]],['Ferramentas',[['term','Terminal']]],['Mais',[['carteiras','Carteira'],['imposto','Imposto de renda'],['mais','Configurações']]]];

 /* ---------- estilos ---------- */
 const css=`
html body .org-grp{font-size:12px;font-weight:600;letter-spacing:0;text-transform:none;color:var(--ui-label,#64748B);margin:18px 12px 6px}
html body .org-grp:first-child{margin-top:4px}
html body .org-oculto,html body #dt394-market-search{display:none!important}
html body #app #mkt565-ctx[data-k^="Análises"],html body #app #mkt565-ctx[data-k^="Fluxo de opções"]{display:none!important}
html body .dt394-nav-list.org-buscando .org-grp{display:none}
/* cabeçalho do celular em 1 linha */
@media (max-width:760px){
 html body .dt393-topbar{flex-wrap:nowrap!important;min-height:56px!important;row-gap:0!important}
 html body.org-fora-inicio #dt393-global-head .dt393-brand{display:none!important}
 html body.org-fora-inicio #dt393-global-head .dt393-topbar .dt393-title.dt393-title{order:0!important;flex:1 1 auto!important;flex-basis:auto!important;font-size:20px!important;font-weight:700!important;color:#e8e6e1!important;padding-left:8px!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}
}
/* PC: barra lateral fixa */
#org-side{display:none}
@media (min-width:1100px){
 html body.org-side-on nav#org-side{display:flex!important;flex-direction:column;position:fixed;left:0;top:var(--org-top,0px);bottom:0;width:232px;padding:16px;gap:4px;overflow-y:auto;background:var(--ui-chrome,#0C0E14);border-right:1px solid var(--ui-card-line,rgba(255,255,255,.06));z-index:40;box-sizing:border-box}
 #org-side .org-brand{font-weight:700;font-size:15px;color:var(--ui-num,#fff);padding:4px 8px 10px}
 html body nav#org-side button{display:flex!important;align-items:center;gap:12px;height:40px!important;min-height:40px!important;margin:0!important;flex:none!important;padding:0 12px;border:0;border-radius:6px;background:none;color:#94A3B8;font:inherit;font-size:14px;text-align:left;cursor:pointer;width:100%}
 #org-side button:hover{background:var(--ui-sub,#181C28);color:var(--ui-title,#E2E8F0)}
 #org-side button.on{background:var(--ui-sub,#181C28);color:var(--ui-num,#fff);font-weight:600;box-shadow:inset 2px 0 0 var(--ui-accent,#F59E0B)}
 #org-side button.on svg{color:var(--ui-accent,#F59E0B)}
 html body.org-side-on{padding-left:232px!important}
 html body.org-side-on #dt393-global-head nav.dt394-quicknav.dt394-quicknav,html body.org-side-on .ms-mais{display:none!important}
 html body.org-side-on #dt393-global-head .dt393-brand{display:none!important}
 html body.org-side-on #dt393-global-head .dt393-topbar .dt393-title.dt393-title{border-left:0!important;padding-left:0!important;font-size:24px!important;color:#e8e6e1!important;max-width:none!important}
 html body.org-side-on #fabm,html body.org-side-on #fab{display:none!important}
 /* v607 — barra lateral retrátil */
 #org-side .org-brand{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
 #org-side .org-brand>span{white-space:nowrap;overflow:hidden;min-width:0}
 html body nav#org-side button.org-colapsa{width:32px!important;height:32px!important;min-height:32px!important;flex:none!important;justify-content:center;padding:0!important;border-radius:4px;color:#8b8a86;font-size:16px;line-height:1}
 html body nav#org-side button.org-colapsa:hover{color:#D4A017;background:#181C26}
 html body nav#org-side{transition:width .18s ease}
 html body.org-side-on.org-side-mini nav#org-side{width:64px;padding:16px 8px;overflow-x:hidden}
 html body.org-side-term nav#org-side button.org-colapsa{display:none!important}
 html body.org-side-on.org-side-mini{padding-left:64px!important}
 html body.org-side-mini #org-side .org-brand{justify-content:center;padding:4px 0 8px}
 html body.org-side-mini #org-side .org-brand>span{display:none}
 html body.org-side-mini #org-side .org-grp{font-size:0;height:1px;margin:10px 8px;background:#1E232E;overflow:hidden}
 html body.org-side-mini nav#org-side button:not(.org-colapsa){justify-content:center;padding:0!important;gap:0}
 html body.org-side-mini nav#org-side button:not(.org-colapsa)>span{display:none}
}
/* Meu dia (modo simples): 1 nível — Antes / Durante / Depois */
html body.modo-simples #app[data-tela=dia] .dt393-phase-inner{display:none!important}
html body.modo-simples #app[data-ms-passo-atual] .v4-day>section.v4-card[data-ms-passo="1"]:has(.dt393-checklist){display:block!important}
html body.modo-simples #app[data-tela=dia] #v508-falta .v508-grupo{display:none!important}
html body #app[data-tela=dia] #v4-subnav .v4-primary{padding:0!important;border:0!important;background:none!important;gap:8px!important;margin-bottom:8px!important}
html body #app[data-tela=dia] #v4-subnav .v4-primary button{height:32px!important;min-height:32px!important;padding:0 16px!important;border-radius:999px!important;border:1px solid #2a2b2f!important;background:none!important;color:#cfcdc8!important;font-size:13px!important}
html body #app[data-tela=dia] #v4-subnav .v4-primary button.on{border-color:#d4a85a!important;color:#d4a85a!important}
html body #app[data-tela=dia] #v4-subnav .v4-secondary button{font-size:13px!important;padding:4px 8px!important;min-height:32px!important}
@media (max-width:420px){html body .ms-passo{grid-template-rows:auto!important}html body .ms-passo b{grid-row:auto!important}}
/* Operações: Hoje / Desempenho */
.org-opsnav{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 16px}
.org-opsnav button{height:40px;border-radius:8px;border:1px solid #2a2b2f;background:#0f1011;color:#cfcdc8;font:inherit;font-weight:650;cursor:pointer}
.org-opsnav button.on{background:#d4a85a;border-color:#d4a85a;color:#111}
@media (min-width:761px){.org-opsnav{max-width:480px}}
html body #app[data-tela=ops] .v4-two:not(:has(>:nth-child(2))){grid-template-columns:1fr!important}
html body #app[data-tela=stats] .v4-journal>section:has(.dt393-phase){display:none!important}
html body #app[data-tela=stats]:not(.org-stats-mod) #v4-subnav .v4-back{display:none!important}
/* v574: Histórico dentro de Operações */
html body #app[data-tela=dia]:not(.org-hist) #v4-subnav .v4-secondary [data-v4p="3"]{display:none!important}
html body #app.org-hist #v4-subnav .v4-secondary,html body #app.org-hist #ms-passos{display:none!important}
.org-opsnav{grid-template-columns:repeat(3,1fr)!important}
@media (min-width:761px){.org-opsnav{max-width:600px!important}}
/* v574: modalidades em chips, sem cortar */
html body #app[data-tela=stats]:not(.org-stats-mod) #v4-subnav .v4-primary{display:flex!important;flex-wrap:wrap!important;overflow:visible!important;gap:6px!important;padding:0!important;border:0!important;background:none!important;width:auto!important;margin:0 0 8px!important}
html body #app[data-tela=stats]:not(.org-stats-mod) #v4-subnav .v4-primary button{flex:none!important;width:auto!important;height:32px!important;min-height:32px!important;padding:0 12px!important;border-radius:999px!important;border:1px solid #2a2b2f!important;background:none!important;color:#cfcdc8!important;font-size:13px!important;box-shadow:none!important}
html body #app[data-tela=stats]:not(.org-stats-mod) #v4-subnav .v4-primary button.on{border-color:#d4a85a!important;color:#d4a85a!important}
html body #app[data-tela=stats]:not(.org-stats-mod) #v4-subnav .v4-primary [data-v4p="5"]{order:-1}
html body #app[data-tela=stats] #v4-subnav .v4-secondary{flex-wrap:wrap!important;overflow:visible!important}
html body #app[data-tela=ops] .v4-tools-head .v4-tabs button{flex:1 1 auto!important;width:auto!important}

/* v575 — fase 4: espaçamento (8pt: 24 no PC, 16 no celular) */
html body #app[data-tela=mercado] .m550-card{padding:24px!important}
html body #app .v4-head h2{font-size:20px!important}
html body #app .v4-sub{font-size:14px!important}
@media (max-width:760px){
 html body #app#app:not(.v503-fantasma):not([data-tela=estudos]):not([data-tela=term]){padding-left:16px!important;padding-right:16px!important;padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))!important}
 html body #app .v4-card,html body #app[data-tela=mercado] .m550-card,html body #app .v4-tools-ws{padding:16px!important}
}
html body:not(.org-rolou) #btop{display:none!important}
/* v575 — fase 5: Carteira com 4 abas; Análise IA e Histórico como botões */
html body #app[data-tela=carteiras] .dt395-native-carteiras>.pro-subtabs{display:none!important}
.org-pfextra{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 16px}
.org-pfextra button{height:32px!important;min-height:32px!important;padding:0 12px!important;border-radius:999px!important;border:1px solid #2a2b2f!important;background:none!important;color:#cfcdc8!important;font-size:13px!important;width:auto!important;flex:none!important}
.org-pfextra button.on{border-color:#d4a85a!important;color:#d4a85a!important}
html body #app[data-tela=carteiras] .pftabs{flex-wrap:wrap!important;overflow:visible!important}

/* v578/v954 — Áurea chat: tela cheia limpa no celular, rolagem única na conversa e compositor fixo sem sobreposição */
html body #wf-chat-panel.wf-chat-panel:not([hidden]){display:flex!important;flex-direction:column!important;overflow:hidden!important}
html body #wf-chat-panel[hidden]{display:none!important}
html body #wf-chat-panel>header{flex:0 0 auto!important;z-index:2}
html body #wf-chat-panel .wf-chat-history{flex:1 1 0%!important;min-height:0!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch;padding:14px 16px 20px!important;overscroll-behavior:contain}
html body #wf-chat-panel .simple-questions{display:flex!important;gap:8px!important;overflow-x:auto!important;flex-wrap:nowrap!important;padding:8px 16px!important;margin:0!important;flex:0 0 auto!important}
html body #wf-chat-panel .simple-questions>b{display:none!important}
html body #wf-chat-panel .simple-questions button{flex:none!important;white-space:nowrap!important;width:auto!important;min-height:32px!important;height:32px!important;padding:0 12px!important;border-radius:999px!important;font-size:13px!important;margin:0!important}
html body #wf-chat-panel:has(.wf-chat-history>:not(.wf-chat-empty)) .simple-questions{display:none!important}
html body #wf-chat-panel:has(.wf-chat-history>:not(.wf-chat-empty)) .wf-chat-empty{display:none!important}
html body #wf-chat-panel form{flex:0 0 auto!important;max-height:none!important;overflow:visible!important;background:var(--dt-s1,#141416)!important;border-top:1px solid var(--dt-line,rgba(255,255,255,.1))!important;padding:8px 12px calc(env(safe-area-inset-bottom,0px) + 10px)!important;position:relative;z-index:2}
html[data-v427-tema="claro"] body #wf-chat-panel form{background:#FAF8F4!important;border-top-color:#DDD8CC!important}
html body #wf-chat-panel .wf-chat-input-label{display:block!important;font-size:0!important;margin:0!important}
html body #wf-chat-panel .wf-chat-input-label textarea{font-size:16px!important;min-height:44px!important;height:44px!important;max-height:92px!important;padding:10px 12px!important;margin:0!important;line-height:1.35!important;width:100%!important;box-sizing:border-box!important;resize:none}
html body #wf-chat-panel .wf-chat-context-label{display:flex!important;align-items:center!important;gap:6px!important;font-size:11.5px!important;line-height:1.25!important;margin:0 0 6px!important;opacity:.85}
html body #wf-chat-panel .wf-chat-context-label input{margin-top:0!important}
html body #wf-chat-panel .wf-chat-actions{margin:6px 0 0!important;gap:8px!important}
html body #wf-chat-panel .wf-chat-actions button{min-height:38px!important;padding:6px 14px!important}
html body #wf-chat-panel form>small{display:none!important}
@media (max-width:760px){
 html body #wf-chat-panel.wf-chat-panel:not([hidden]){position:fixed!important;inset:0!important;left:0!important;right:0!important;top:0!important;bottom:0!important;max-height:100dvh!important;height:100dvh!important;width:100%!important;border-radius:0!important;border:0!important;z-index:1000!important}
 html body #wf-chat-panel>header{padding:calc(env(safe-area-inset-top,0px) + 10px) 16px 10px!important}
}
html body #economista-flutuante:has(#wf-chat-panel:not([hidden])) .wf-chat-launcher{display:none!important}

/* v1004 — Áurea: um único histórico rolável, compositor compacto fora da rolagem. */
html:root body #wf-chat-panel.wf-chat-panel:not([hidden]){display:flex!important;flex-direction:column!important;box-sizing:border-box!important;overflow:hidden!important;min-height:0!important}
html:root body #wf-chat-panel.wf-chat-panel:not([hidden])>header{flex:0 0 auto!important;position:relative!important}
html:root body #wf-chat-panel.wf-chat-panel:not([hidden]) .wf-chat-history{flex:1 1 0%!important;height:0!important;min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;touch-action:pan-y}
html:root body #wf-chat-panel.wf-chat-panel:not([hidden]) .wf-chat-status{flex:0 0 auto!important;max-height:60px!important;overflow-wrap:anywhere;font-size:12px}
html:root body #wf-chat-panel.wf-chat-panel:not([hidden]) form{flex:0 0 auto!important;max-height:none!important;min-height:0!important;overflow:hidden!important;margin:0!important;position:relative!important;padding:7px 10px calc(env(safe-area-inset-bottom,0px) + 8px)!important}
html:root body #wf-chat-panel .wf-chat-head-actions{display:flex!important;align-items:center;gap:6px;flex:none}
html:root body #wf-chat-panel .wf-chat-head-actions button{display:grid!important;place-items:center;width:44px!important;min-width:44px!important;height:44px!important;padding:0!important}
html:root body #wf-chat-panel .wf-chat-composer{display:flex;gap:6px;align-items:flex-end;min-width:0}
html:root body #wf-chat-panel .wf-chat-input-label{flex:1 1 0%;min-width:0!important;margin:0!important}
html:root body #wf-chat-panel .wf-chat-input-label textarea{font-size:16px!important;height:var(--wf-input-h,44px)!important;min-height:44px!important;max-height:92px!important;border-radius:22px!important;line-height:1.3!important;padding:10px 12px!important;display:block!important;overflow-y:auto!important}
html:root body #wf-chat-panel .wf-chat-composer button{flex:0 0 44px!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;display:grid!important;place-items:center;padding:0!important;border-radius:50%!important;background:transparent!important;border:0!important}
html:root body #wf-chat-panel .wf-chat-composer button[type=submit]{background:#c6a56b!important;color:#141414!important}
html:root body #wf-chat-panel .wf-chat-context-label{font-size:11px!important;margin:0 0 5px!important;min-height:24px!important}
html:root body #wf-chat-panel .wf-chat-context{max-height:48px!important;overflow:auto!important;margin:0 0 4px!important;font-size:11px!important}
html:root body #wf-chat-panel .wf-chat-attachment[hidden],html:root body #wf-chat-panel input[type=file][hidden]{display:none!important}
html:root body #wf-chat-panel .wf-chat-attachment{display:flex;align-items:center;gap:8px;border:1px solid var(--bd);border-radius:6px;padding:6px;margin:0 0 6px;max-height:76px;overflow:hidden}
html:root body #wf-chat-panel .wf-chat-attachment img{width:58px;height:58px;object-fit:contain;border-radius:4px}
html:root body #wf-chat-panel .wf-chat-attachment div{min-width:0;flex:1;font-size:12px}
html:root body #wf-chat-panel .wf-chat-attachment small{display:block;font-size:10px;color:var(--mut)}
html:root body #wf-chat-panel .wf-chat-attachment button{flex:none;width:44px;min-width:44px;height:44px;padding:0}
html:root body #wf-chat-panel .wf-chat-sent-image{margin:5px 0;max-width:100%}
html:root body #wf-chat-panel .wf-chat-sent-image img{display:block;max-width:100%;max-height:260px;object-fit:contain;border:1px solid var(--bd);border-radius:6px}
html:root body #wf-chat-panel .wf-chat-parecer{padding:10px 0;border-top:1px solid var(--bd);overflow-wrap:anywhere}
html:root body #wf-chat-panel .wf-chat-parecer>b{color:#c6a56b}
html:root[data-v427-tema="claro"] body #wf-chat-panel .wf-chat-parecer>b{color:#856326}
@media(max-width:760px){
 html:root body.dt414-chat-open #wf-chat-panel.wf-chat-panel:not([hidden]),html:root body #wf-chat-panel.wf-chat-panel:not([hidden]){position:fixed!important;inset:auto!important;top:var(--wf-chat-top,0px)!important;left:0!important;right:0!important;bottom:auto!important;width:100%!important;height:var(--wf-chat-vh,100dvh)!important;max-height:var(--wf-chat-vh,100dvh)!important;border:0!important;border-radius:0!important}
 html:root body.dt414-chat-open #wf-chat-panel.wf-chat-panel:not([hidden])>header,html:root body #wf-chat-panel.wf-chat-panel:not([hidden])>header{padding:calc(env(safe-area-inset-top,0px) + 6px) 10px 6px!important}
}

/* v579 — Mercado: Análises abre direto; Movimentos fortes só em Cotações; abas de Por modalidade sem cortar */
html body #app[data-tela=mercado] :has(>[data-mkt549-ir]){display:none!important}
html body #app[data-tela=mercado]:not(:has([data-navroute="mercado:cq"].on)) #v518-mov,html body #app[data-tela=mercado]:has([data-mkt549="mais"].mkt549-on) #v518-mov{display:none!important}
html body #app[data-tela=ops] .v4-tools-head .v4-tabs{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important;overflow:visible!important}
html body #app[data-tela=ops] .v4-tools-head .v4-tabs button{width:auto!important;min-width:0!important;padding:0 8px!important;font-size:13px!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}
/* v574: Importar sem as abas de Configurações */
html body #app[data-tela=import] .pro-subtabs{display:none!important}
html body #app[data-tela=import] #dt414-back{margin-top:8px!important}
html body #app[data-tela=import] .dt395-native-import>h1{font-size:20px!important;line-height:1.3!important;margin:24px 0 8px!important}

`;
 const st=el('style');st.id='org-v573-css';st.textContent=css;doc.head.append(st);

 /* ---------- menu ☰ em 3 grupos ---------- */
 function menu(){
  const lista=$('#dt394-drawer .dt394-nav-list');if(!lista||lista.dataset.org573)return;
  const sec=r=>{const b=$(r==='mais'?'[data-dt414-go="mais"]':`[data-dt393-route="${r}"]`,lista);return b?.closest('.v420-menu-sec')||b};
  if(!sec('home')||!sec('mais'))return;
  lista.dataset.org573='1';
  for(const [nome,itens] of GRUPOS){lista.append(el('div','org-grp',nome));for(const [r] of itens){const s=sec(r);if(s)lista.append(s)}}
  const diario=sec('stats');if(diario){diario.classList.add('org-oculto');lista.append(diario)}
  const busca=$('#dt394-nav-search');busca?.addEventListener('input',()=>lista.classList.toggle('org-buscando',!!busca.value.trim()));
 }

 /* ---------- barra lateral no PC ---------- */
 let side=null;
 function lateral(){
  if(!side){
   side=el('nav');side.id='org-side';side.setAttribute('aria-label','Navegação');
   const marca=el('div','org-brand');marca.append(el('span','','Diário de Trader'));
   const tg=el('button','org-colapsa');tg.type='button';marca.append(tg);
   const mini=()=>doc.body.classList.contains('org-side-mini');
   const rotulo=()=>{tg.textContent=mini()?'»':'«';tg.setAttribute('aria-label',mini()?'Expandir menu lateral':'Recolher menu lateral');tg.title=tg.getAttribute('aria-label');tg.setAttribute('aria-expanded',String(!mini()))};
   tg.addEventListener('click',()=>{const m=!mini();doc.body.classList.toggle('org-side-mini',m);try{root.localStorage.setItem('diario-org-side-mini',m?'1':'0')}catch{}rotulo();try{root.dispatchEvent(new Event('resize'))}catch{}});
   try{doc.body.classList.toggle('org-side-mini',root.localStorage.getItem('diario-org-side-mini')==='1')}catch{}
   rotulo();side.append(marca);
   for(const [nome,itens] of GRUPOS){side.append(el('div','org-grp',nome));for(const [r,t] of itens){const b=el('button');b.type='button';b.dataset.orgRota=r;if(r==='mais')b.dataset.dt414Go='mais';else b.dataset.dt393Route=r;b.innerHTML=ico(r)+'<span></span>';b.lastChild.textContent=t;b.title=t;b.setAttribute('aria-label',t);side.append(b)}}
   doc.body.append(side);
  }
  /* v1054 (CLAUDE.md §7): o Terminal também tem a barra lateral no desktop, sempre recolhida
     (64px, só ícones) para não roubar área dos painéis. A preferência salva vale fora dele. */
  const largo=root.innerWidth>=1100,noTerm=app()?.dataset.tela==='term';
  doc.body.classList.toggle('org-side-on',largo);
  doc.body.classList.toggle('org-side-term',largo&&noTerm);
  if(largo&&noTerm)doc.body.classList.add('org-side-mini');
  else{try{doc.body.classList.toggle('org-side-mini',root.localStorage.getItem('diario-org-side-mini')==='1')}catch{}}
  const tape=$('#tape');const topo=tape&&getComputedStyle(tape).display!=='none'?Math.max(0,tape.getBoundingClientRect().bottom):0;
  side.style.setProperty('--org-top',topo+'px');
  const a=app(),tela=a?.dataset.tela||'';
  const rota=tela==='stats'||tela==='import'||(tela==='dia'&&modo==='hist')?'ops':tela;
  for(const b of $$('button',side)){const selected=b.dataset.orgRota===rota;b.classList.toggle('on',selected);if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 }

 /* ---------- Meu dia: Antes/Durante/Depois comandam o checklist ---------- */
 const FASE={1:'pre',2:'during',3:'post'};
 function meuDia(a){
  if(!doc.body.classList.contains('modo-simples')||!a.querySelector('.v4-day'))return;
  const f=FASE[a.dataset.msPassoAtual];if(!f)return;
  const b=a.querySelector(`.dt393-phase-inner [data-dt393-action="checkphase"][data-phase="${f}"]`);
  if(b&&!b.classList.contains('active')&&a.dataset.org573Fase!==f){a.dataset.org573Fase=f;b.click()}
  else if(b?.classList.contains('active'))a.dataset.org573Fase=f;
 }

 /* ---------- Operações: Hoje | Desempenho ---------- */
 let modo=root.DiarioContexto?.get('ops.modo','dia')||'dia';
 let interno=false;
 root.DiarioOrganizacao={get modo(){return modo},get interno(){return interno},historico:irHistorico,reset(){modo='dia';root.DiarioContexto?.set('ops.modo',modo)}};
 const solta=e=>{if(!e.isTrusted)return;const t=e.target.closest?.('[data-dt393-route],[data-dt414-go],[data-org-hist]');if(t&&!t.dataset.orgHist){modo='dia';root.DiarioContexto?.set('ops.modo',modo)}};
 for(const ev of ['pointerdown','click'])root.addEventListener(ev,solta,true);
 function irHistorico(){modo='hist';root.DiarioContexto?.set('ops.modo',modo);const b=$('#v4-bnav [data-dt393-route="dia"]')||$('[data-dt393-route="dia"]');interno=true;try{b?.click()}finally{interno=false}agenda()}
 function navOps(a,ativa){
  const velho=a.querySelector(':scope>.org-opsnav');if(velho&&velho.dataset.ativa===ativa)return;velho?.remove();
  const n=el('div','org-opsnav');n.setAttribute('role','tablist');n.dataset.ativa=ativa;
  for(const [r,t] of [['ops','Hoje'],['hist','Histórico'],['stats','Desempenho']]){const b=el('button',r===ativa?'on':'',t);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(r===ativa));
   if(r!==ativa){if(r==='hist'){b.dataset.orgHist='1';b.addEventListener('click',irHistorico)}else b.dataset.dt393Route=r}n.append(b)}
  a.prepend(n);
 }
 function historico(a){
  const hist=a.querySelector('#v4-subnav .v4-secondary [data-v4p="3"]'),dia=a.querySelector('#v4-subnav .v4-secondary [data-v4p="2"]');
  if(modo==='hist'){
   a.classList.add('org-hist');navOps(a,'hist');
   if(hist&&!hist.classList.contains('on'))hist.click();
   const t=$('.dt393-title');if(t&&t.textContent!=='Trades')t.textContent='Trades';
   const h=[...a.querySelectorAll('h1,h2,h3')].find(x=>[...x.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()==='Meu dia'));if(h)for(const n of h.childNodes)if(n.nodeType===3&&n.textContent.trim()==='Meu dia')n.textContent=n.textContent.replace('Meu dia','Histórico');
   for(const b of $$('#v4-bnav [data-dt393-route]'))b.classList.toggle('on',b.dataset.dt393Route==='ops');
  }else{
   a.classList.remove('org-hist');a.querySelector(':scope>.org-opsnav')?.remove();
   if(hist?.classList.contains('on')&&dia)dia.click();
  }
 }
 function operacoes(a){
  navOps(a,'ops');
  const ops=a.querySelector('.v4-page.v4-ops');if(!ops)return;
  const reg=[...ops.querySelectorAll(':scope>.v4-two>section')].find(s=>s.querySelector('[data-dt393-action="newtrade"]'));
  if(reg&&reg.parentElement!==ops){ops.prepend(reg);const h=reg.querySelector('h2 span');if(h)h.textContent='Registrar'}
  const imp=a.querySelector('[data-v563-import]');if(imp&&imp.textContent.trim()!=='Importar'){imp.textContent='Importar';imp.setAttribute('aria-label','Importar do Profit')}
  const ws=a.querySelector('.v4-tools-head h2 span');if(ws&&ws.textContent!=='Por modalidade')ws.textContent='Por modalidade';
 }
 /* v1458: "Números" e "Geral" abertos de dentro de uma modalidade (Day trade, Swing…) continuam com a cara
    da modalidade: mesmo título e abas, sem a barra Hoje/Histórico/Desempenho. Pela aba Desempenho, fica como antes. */
 const MODS=new Set(['trades','swing','opc','fx','futuros']);let viaMod=false;
 root.addEventListener('click',e=>{const t=e.target.closest?.('#v4-subnav button,[data-dt393-route],[data-dt414-go],[data-org-hist]');if(!t)return;
  if(t.closest('#v4-subnav')){const tela=app()?.dataset.tela;if(tela!=='stats')viaMod=MODS.has(tela)}else viaMod=false},true);
 function desempenho(a){
  a.classList.toggle('org-stats-mod',viaMod);
  if(viaMod){
   a.querySelector(':scope>.org-opsnav')?.remove();
   const k=a.querySelector('#v4-subnav .v4-primary button.on[data-v4p]')?.dataset.v4p;
   const nome={1:'Day trade',2:'Swing trade',3:'Opções',4:'EUA e Forex'}[k]||'Trades';
   const t=$('.dt393-title');if(t&&t.textContent!==nome)t.textContent=nome;
   return;
  }
  navOps(a,'stats');
  const NOMES={1:'Day',2:'Swing',4:'EUA/FX',5:'Todas'};
  for(const [k,v] of Object.entries(NOMES)){const b=a.querySelector(`#v4-subnav .v4-primary [data-v4p="${k}"]`);if(b&&b.textContent!==v)b.textContent=v}
  const t=$('.dt393-title');if(t&&t.textContent!=='Desempenho')t.textContent='Desempenho';
 }

 function carteira(a){
  const tabs=a.querySelector('.pftabs');if(!tabs)return;
  let extra=tabs.nextElementSibling;if(!extra?.classList.contains('org-pfextra')){extra=el('div','org-pfextra');extra.setAttribute('role','tablist');extra.setAttribute('aria-label','Relatórios e histórico da carteira');tabs.after(extra)}
  const NOMES={'aba|ativos':'Ativos','aba|ia':'✦ Markowitz','aba|hist':'Histórico'};
  for(const k of ['aba|ia','aba|hist']){const b=tabs.querySelector(`[data-pf="${k}"]`);if(b)extra.append(b)}
  for(const [k,v] of Object.entries(NOMES)){const b=a.querySelector(`[data-pf="${k}"]`);const sp=b?.querySelector('span')||b;if(sp&&sp.textContent!==v)sp.textContent=v}
 }
 /* ---------- ciclo ---------- */
 let agendado=false;
 function aplica(){
  agendado=false;
  try{
   const a=app();
   doc.body.classList.toggle('org-fora-inicio',!!a&&a.dataset.tela!=='home'&&!a.classList.contains('home-view'));
   if(a){const t=a.dataset.tela;if(t!=='dia')a.classList.remove('org-hist');if(t!=='stats')a.classList.remove('org-stats-mod');if(t==='dia'){historico(a);meuDia(a)}else if(t==='ops')operacoes(a);else if(t==='stats')desempenho(a);else if(t==='carteiras')carteira(a);}
   menu();lateral();
  }catch(e){console.warn('[org v573]',e)}
 }
 const agenda=()=>{if(!agendado){agendado=true;requestAnimationFrame(aplica)}};
 doc.addEventListener('diario:render',aplica);
 doc.addEventListener('diario:contexto',()=>{modo=root.DiarioContexto?.get('ops.modo','dia')||'dia';aplica()});
 root.addEventListener('resize',agenda);
 root.addEventListener('click',e=>{const m=e.target.closest?.('#app [data-mkt549="mais"]');if(!m)return;const lab=$('#app:not(.v503-fantasma) [data-mkt549-ir="lab"]');if(!lab)return;e.preventDefault();e.stopImmediatePropagation();lab.click()},true);
 root.addEventListener('scroll',()=>doc.body.classList.toggle('org-rolou',root.scrollY>600),{passive:true});
 doc.readyState==='loading'?doc.addEventListener('DOMContentLoaded',agenda):agenda();
})(window,document);
