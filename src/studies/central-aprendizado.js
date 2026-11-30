/* v1079 — Central de Aprendizado (Estudos › Biblioteca › Economia).
 * Renderizador único e vetorial (SVG/HTML/CSS) para: aula por nível, slides em tela cheia, mapa mental com
 * zoom e arraste, flashcards, questionário com revisão de erros e exportação PNG (9:16, 1:1, 4:5, 16:9).
 * Conteúdo pré-preparado (CentralEcoConteudo): nenhuma chamada de IA ao abrir. A Áurea Mentora só é usada
 * quando o usuário pede (a pergunta é preenchida no chat e ele decide enviar).
 * Progresso, favoritos e acertos ficam no Diário (S.centralEstudos), que já sincroniza entre aparelhos.
 * Sem timers, sem polling; listeners delegados; o mapa remove os próprios listeners ao sair.
 */
;(function(w,d){
'use strict';
if(!d||w.CentralAprendizado)return;
const ESV_ID='econ';
const C=()=>w.CentralEcoConteudo;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IC={
 voltar:'<path d="M15 18l-6-6 6-6"/>',prox:'<path d="M9 18l6-6-6-6"/>',
 slides:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 mapa:'<circle cx="12" cy="12" r="3"/><circle cx="4" cy="5" r="2"/><circle cx="20" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="19" r="2"/><path d="M6 6l4 4M18 6l-4 4M6 18l4-4M18 18l-4-4"/>',
 cards:'<rect x="3" y="5" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
 quiz:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
 aula:'<path d="M4 5h11a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z"/><path d="M8 9h6M8 13h6"/>',
 estrela:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
 ok:'<path d="M5 12l5 5 9-11"/>',chat:'<path d="M4 5h16v11H9l-5 4z"/>',
 baixar:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',tela:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
 mais:'<path d="M12 5v14M5 12h14"/>',menos:'<path d="M5 12h14"/>',reset:'<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>',fechar:'<path d="M6 6l12 12M18 6L6 18"/>'
};
const ic=(n,s=18)=>'<svg class="ca-ic" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IC[n]||'')+'</svg>';

/* ---------- estado e progresso ---------- */
const UI={tema:null,aba:'aula',mod:'todos',slide:0,flash:0,virado:false,quiz:{},nivel:null};
function prog(){
 let p=null;
 try{if(typeof S!=='undefined'&&S){if(!S.centralEstudos||typeof S.centralEstudos!=='object')S.centralEstudos={};p=S.centralEstudos;}}catch(_){}
 if(!p){try{p=JSON.parse(localStorage.getItem('diario-central-estudos-v1079')||'{}')}catch(_){p={}}}
 p.feitos=p.feitos||{};p.fav=p.fav||{};p.quiz=p.quiz||{};p.nivel=p.nivel||'ini';
 return p;
}
function grava(){
 const p=prog();
 try{if(typeof S!=='undefined'&&S&&typeof save==='function'){save();return;}}catch(_){}
 try{localStorage.setItem('diario-central-estudos-v1079',JSON.stringify(p))}catch(_){}
}
const nivel=()=>UI.nivel||prog().nivel||'ini';
const pct=(a,b)=>b?Math.round(a/b*100):0;

/* ---------- vistas ---------- */
function vistaTrilha(){
 const c=C(),p=prog(),temas=c.temas,feitos=temas.filter(t=>p.feitos[t.id]).length;
 const acertos=Object.values(p.quiz).reduce((s,q)=>s+(q.acertos||0),0),total=Object.values(p.quiz).reduce((s,q)=>s+(q.total||0),0);
 const revisar=temas.filter(t=>(p.quiz[t.id]?.erros||[]).length);
 const proximo=temas.find(t=>!p.feitos[t.id]);
 const mods=[['todos','Todos']].concat(c.modulos.map(m=>[m[0],m[1]]));
 const lista=temas.filter(t=>UI.mod==='todos'||t.mod===UI.mod);
 return '<div class="ca-root de-editorial" role="region" aria-label="Economia do zero">'+
  modoToggle()+'<div class="ca-head"><small>ESTUDOS / ECONOMIA DO ZERO</small><div class="ca-h" role="heading" aria-level="2">Trilha de economia</div>'+
  '<p>Do básico ao avançado, em português claro. Cada tema tem aula, slides, mapa mental, flashcards e questionário.</p></div>'+
  '<div class="ca-kpis">'+
   '<div class="ca-kpi"><small>Temas concluídos</small><b>'+feitos+' de '+temas.length+'</b><span class="ca-bar"><i style="width:'+pct(feitos,temas.length)+'%"></i></span></div>'+
   '<div class="ca-kpi"><small>Acertos nos questionários</small><b>'+(total?pct(acertos,total)+'%':'—')+'</b><span class="ca-sub">'+acertos+' de '+total+' questões</span></div>'+
   '<div class="ca-kpi"><small>Para revisar</small><b>'+revisar.length+'</b><span class="ca-sub">'+(revisar.length?'temas com erros':'nenhum erro pendente')+'</span></div>'+
  '</div>'+
  (proximo?'<button type="button" class="ca-continuar" data-ca-tema="'+esc(proximo.id)+'">'+ic('prox')+'<span><small>PRÓXIMO TEMA</small><b>'+esc(proximo.titulo)+'</b></span></button>':'')+
  nivelSeletor()+
  '<div class="ca-chips" role="group" aria-label="Módulos">'+mods.map(([id,n])=>'<button type="button" data-ca-mod="'+id+'" class="'+(UI.mod===id?'on':'')+'" aria-pressed="'+(UI.mod===id)+'">'+esc(n)+'</button>').join('')+'</div>'+
  '<div class="ca-grid">'+lista.map(t=>{const m=c.modulos.find(x=>x[0]===t.mod),q=p.quiz[t.id];
   return '<button type="button" class="ca-tema'+(p.feitos[t.id]?' feito':'')+'" data-ca-tema="'+esc(t.id)+'">'+
    '<small>'+esc(m?m[1]:'')+'</small>'+(w.DiarioProfessorAurea?.icone(t.mod)||'')+'<b>'+esc(t.titulo)+'</b><span>'+esc(t.um)+'</span>'+
    '<em>'+(p.feitos[t.id]?ic('ok',14)+' Concluído':'Não iniciado')+(q&&q.total?' · '+pct(q.acertos,q.total)+'% no quiz':'')+(p.fav[t.id]?' · Favorito':'')+'</em></button>';}).join('')+'</div>'+
  '<p class="ca-nota">Conteúdo didático preparado com base em fontes oficiais (BCB, IBGE, Tesouro Nacional, Federal Reserve, BLS, BEA). Exemplos são ilustrativos e não são recomendação de investimento.</p>'+
 '</div>';
}
function nivelSeletor(){
 return '<div class="ca-nivel" role="radiogroup" aria-label="Nível">'+C().niveis.map(([id,n])=>'<button type="button" role="radio" data-ca-nivel="'+id+'" class="'+(nivel()===id?'on':'')+'" aria-checked="'+(nivel()===id)+'">'+n+'</button>').join('')+'</div>';
}
function vistaTema(t){
 const p=prog(),c=C(),m=c.modulos.find(x=>x[0]===t.mod),N=t.niveis[nivel()]||t.niveis.ini;
 const abas=[['aula','Aula','aula'],['slides','Slides','slides'],['mapa','Mapa mental','mapa'],['flash','Flashcards','cards'],['quiz','Questionário','quiz']];
 let corpo='';
 if(UI.aba==='aula')corpo=aula(t,N);
 else if(UI.aba==='slides')corpo=slidesInline(t);
 else if(UI.aba==='mapa')corpo=mapaInterativoHtml(t,false);
 else if(UI.aba==='flash')corpo=flash(t);
 else corpo=quiz(t);
 return '<div class="ca-root de-editorial ca-tema-page" role="region" aria-label="'+esc(t.titulo)+'">'+
  '<button type="button" class="ca-voltar" data-ca-voltar="1">'+ic('voltar')+' Trilha de economia</button>'+
  (w.DiarioProfessorAurea?.capa(t.mod,t.titulo,'ECONOMIA DO ZERO / '+(m?m[1]:''),t.um)||'<div class="ca-head"><div class="ca-h">'+esc(t.titulo)+'</div><p>'+esc(t.um)+'</p></div>')+
  nivelSeletor()+
  '<div class="ca-abas" role="group" aria-label="Formatos">'+abas.map(([id,n,i])=>'<button type="button" data-ca-aba="'+id+'" class="'+(UI.aba===id?'on':'')+'" aria-pressed="'+(UI.aba===id)+'">'+ic(i,16)+'<span>'+n+'</span></button>').join('')+'</div>'+
  '<div class="ca-corpo">'+corpo+'</div>'+(UI.aba==='aula'?(w.DiarioProfessorAurea?.painel('ca')||'')+'<div class="ca-card"><small>COMPARTILHAR A AULA</small><div class="ca-chips"><button type="button" data-ca-card="retrato">Card 4:5</button><button type="button" data-ca-card="quad">Card 1:1</button><button type="button" data-ca-card="story">Stories 9:16</button><button type="button" data-ca-colecao="1">Carrossel da aula</button></div></div>':'')+
  '<div class="ca-acoes">'+
   '<button type="button" class="ca-btn-prim" data-ca-feito="'+esc(t.id)+'">'+ic('ok',16)+(p.feitos[t.id]?' Concluído':' Marcar como concluído')+'</button>'+
   '<button type="button" data-ca-fav="'+esc(t.id)+'" aria-pressed="'+!!p.fav[t.id]+'">'+ic('estrela',16)+(p.fav[t.id]?' Favorito':' Favoritar')+'</button>'+
   '<button type="button" data-ca-aurea="'+esc(t.id)+'">'+ic('chat',16)+' Perguntar à Áurea</button>'+
   '<button type="button" data-ca-exportar="'+esc(t.id)+'">'+ic('baixar',16)+' Exportar</button>'+
  '</div>'+
  '<div class="ca-export" hidden data-ca-export-box="1"><b>Exportar imagem</b><div class="ca-chips">'+
   [['story','Vertical 9:16'],['quad','Quadrada 1:1'],['retrato','Retrato 4:5'],['wide','Horizontal 16:9'],['mapa','Mapa mental']].map(([f,n])=>'<button type="button" data-ca-png="'+f+'">'+n+'</button>').join('')+
   '</div><small>A imagem leva só o conteúdo educativo e a marca Diário Trader; nenhum dado seu, patrimônio ou operação.</small></div>'+
 '</div>';
}
function aula(t,N){
 const P=w.DiarioProfessorAurea,bloco=(k,tit,num)=>P?P.bloco(num,tit,N[k]):'<div class="ca-card"><small>'+tit+'</small><p>'+esc(N[k])+'</p></div>';
 return '<div class="ca-resumo"><small>RESUMO EM UM MINUTO</small><p>'+esc(t.um)+'</p></div>'+
  '<div class="pa-roteiro"><span>Entender</span><span>Aplicar</span><span>Revisar</span></div><div class="pa-blocos">'+bloco('conceito','O que é','01')+bloco('importa','Por que importa','02')+bloco('exemplo','Exemplo do dia a dia','03')+bloco('mercado','Impacto no mercado','04')+'</div>'+
  '<details class="ca-gloss" open><summary>Glossário</summary><dl>'+t.glossario.map(([a,b])=>'<dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd>').join('')+'</dl></details>';
}
function slidesDe(t){
 const N=t.niveis[nivel()]||t.niveis.ini,c=C(),m=c.modulos.find(x=>x[0]===t.mod),nv=(c.niveis.find(x=>x[0]===nivel())||[])[1];
 return [
  {k:'ECONOMIA DO ZERO / '+(m?m[1]:'').toUpperCase(),t:t.titulo,b:t.um,capa:true,nv},
  {k:'O QUE É',t:t.titulo,b:N.conceito},
  {k:'POR QUE IMPORTA',t:'Por que isso importa',b:N.importa},
  {k:'EXEMPLO',t:'No dia a dia',b:N.exemplo},
  {k:'MERCADO',t:'Possíveis impactos',b:N.mercado},
  {k:'MAPA',t:t.mapa.centro,mapa:true},
  {k:'REVISÃO',t:'Para fixar',lista:t.flash.slice(0,3).map(f=>f[0]+' — '+f[1])}
 ];
}
const CORES_RAMO=[
 {k:'ambar',bd:'rgba(245,158,11,.55)',bg:'rgba(245,158,11,.10)',tx:'#FBBF24',st:'#F59E0B'},
 {k:'indigo',bd:'rgba(99,102,241,.55)',bg:'rgba(99,102,241,.11)',tx:'#818CF8',st:'#6366F1'},
 {k:'esmeralda',bd:'rgba(16,185,129,.55)',bg:'rgba(16,185,129,.10)',tx:'#34D399',st:'#10B981'},
 {k:'coral',bd:'rgba(244,63,94,.55)',bg:'rgba(244,63,94,.10)',tx:'#FB7185',st:'#F43F5E'},
 {k:'ciano',bd:'rgba(6,182,212,.55)',bg:'rgba(6,182,212,.10)',tx:'#22D3EE',st:'#06B6D4'},
 {k:'violeta',bd:'rgba(168,85,247,.55)',bg:'rgba(168,85,247,.10)',tx:'#C084FC',st:'#A855F7'}
];
const corDe=c=>CORES_RAMO.find(x=>x.k===c)||CORES_RAMO[0];
const PILAR_IC=[
 '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>',
 '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 19h16"/><path d="M7 15v-5"/><path d="M12 15V7"/><path d="M17 15v-3"/></svg>',
 '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
 '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l8 4v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7l8-4z"/></svg>'
];
function barraSegmentada(i,total){
 const n=Math.max(1,total);
 return '<span class="ca-segs" aria-label="Slide '+(i+1)+' de '+n+'">'+Array.from({length:n},(_,k)=>'<i class="'+(k<=i?'on':'')+(k===i?' cur':'')+'"></i>').join('')+'</span>';
}
function autoPilaresDeTexto(txt){
 const sents=String(txt||'').split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(Boolean);
 if(sents.length<2)return null;
 return sents.slice(0,3).map((fr,idx)=>({titulo:['Ponto-chave','Mecanismo','Impacto prático'][idx]||('Ponto '+(idx+1)),detalhe:fr,cor:CORES_RAMO[idx%CORES_RAMO.length].k}));
}
function slideHtml(s,t){
 const badge=esc(s.k||'SLIDE')+(s.nv?' · '+esc(s.nv):'');
 let corpo='';
 if(s.mapa){
  corpo=mapaSvg(t,false);
 }else if(s.matriz&&Array.isArray(s.matriz.linhas)&&s.matriz.linhas.length){
  const m=s.matriz;
  corpo='<div class="ca-s-matrix"><div class="ca-sm-col esq"><b>'+esc(m.esq_titulo||'Cenário A')+'</b>'+
   m.linhas.slice(0,5).map(l=>'<div class="ca-sm-row"><span>'+esc(l.item)+'</span><em>'+esc(l.esq)+'</em></div>').join('')+'</div>'+
   '<div class="ca-sm-col dir"><b>'+esc(m.dir_titulo||'Cenário B')+'</b>'+
   m.linhas.slice(0,5).map(l=>'<div class="ca-sm-row"><span>'+esc(l.item)+'</span><em>'+esc(l.dir)+'</em></div>').join('')+'</div></div>';
 }else if(Array.isArray(s.fluxo)&&s.fluxo.length>=2){
  corpo='<div class="ca-s-flow">'+s.fluxo.slice(0,5).map((p,idx)=>'<div class="ca-sf-step"><span class="ca-sf-n">0'+(idx+1)+'</span><b>'+esc(p)+'</b></div>').join('')+'</div>'+
   (s.b?'<p class="ca-s-sub">'+esc(s.b)+'</p>':'');
 }else if(Array.isArray(s.pilares)&&s.pilares.length){
  corpo='<div class="ca-s-pilares">'+s.pilares.slice(0,4).map((p,idx)=>{
   const c=corDe(p.cor||CORES_RAMO[idx%CORES_RAMO.length].k);
   return '<div class="ca-sp-card" style="border-color:'+c.bd+';background:'+c.bg+'"><span class="ca-sp-ic" style="color:'+c.tx+';border-color:'+c.bd+'">'+PILAR_IC[idx%PILAR_IC.length]+'</span><div><b>'+esc(p.titulo)+'</b><span>'+esc(p.detalhe)+'</span></div></div>';
  }).join('')+'</div>';
 }else if(Array.isArray(s.lista)&&s.lista.length){
  corpo='<div class="ca-s-pilares">'+s.lista.slice(0,4).map((x,idx)=>{
   const parts=String(x).split(/\s+[—–:]\s+/),c=CORES_RAMO[idx%CORES_RAMO.length];
   return '<div class="ca-sp-card" style="border-color:'+c.bd+';background:'+c.bg+'"><span class="ca-sp-ic" style="color:'+c.tx+';border-color:'+c.bd+'">'+PILAR_IC[idx%PILAR_IC.length]+'</span><div><b>'+esc(parts[0])+'</b>'+(parts[1]?'<span>'+esc(parts.slice(1).join(' — '))+'</span>':'')+'</div></div>';
  }).join('')+'</div>';
 }else{
  const auto=!s.capa?autoPilaresDeTexto(s.b):null;
  if(auto){
   corpo='<div class="ca-s-pilares">'+auto.map((p,idx)=>{
    const c=corDe(p.cor);
    return '<div class="ca-sp-card" style="border-color:'+c.bd+';background:'+c.bg+'"><span class="ca-sp-ic" style="color:'+c.tx+';border-color:'+c.bd+'">'+PILAR_IC[idx%PILAR_IC.length]+'</span><div><b>'+esc(p.titulo)+'</b><span>'+esc(p.detalhe)+'</span></div></div>';
   }).join('')+'</div>';
  }else{
   corpo='<p class="ca-s-lead">'+esc(s.b||'')+'</p>';
  }
 }
 const deep=(s.destaque||s.aprofundamento)?
  (s.aprofundamento
   ?'<details class="ca-s-deep"><summary><b>'+(s.destaque?esc(s.destaque):'Aprofundamento técnico')+'</b><span>Toque para detalhar</span></summary><p>'+esc(s.aprofundamento)+'</p></details>'
   :'<div class="ca-s-callout"><b>Ponto-chave:</b> '+esc(s.destaque)+'</div>'):'';
 return '<div class="ca-slide ca-slide-pro'+(s.capa?' capa':'')+'" data-ca-swipe="1"><span class="ca-s-badge">'+badge+'</span><h3>'+esc(s.t)+'</h3>'+corpo+deep+'<div class="ca-rodape">Diário Trader · Central de Aprendizado</div></div>';
}
function slidesInline(t){
 const L=slidesDe(t),i=Math.max(0,Math.min(UI.slide,L.length-1));
 return '<div class="ca-slides">'+slideHtml(L[i],t)+
  '<div class="ca-slides-nav"><button type="button" data-ca-slide="-1" aria-label="Anterior" '+(i===0?'disabled':'')+'>'+ic('voltar')+'</button>'+
  '<button type="button" data-ca-slide="1" aria-label="Próximo" '+(i===L.length-1?'disabled':'')+'>'+ic('prox')+'</button>'+
  barraSegmentada(i,L.length)+'<span class="ca-num">'+(i+1)+'/'+L.length+'</span>'+
  '<button type="button" data-ca-tela="1" aria-label="Tela cheia">'+ic('tela')+'</button></div></div>';
}
function ligarSlides(){
 const el=d.querySelector('.ca-slide[data-ca-swipe]');if(!el||el.__sw)return;el.__sw=1;
 let x0=null;
 el.addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});
 el.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)<45)return;
  const dir=dx<0?'1':'-1';
  const btn=d.querySelector('[data-ca-slide="'+dir+'"],[data-cp-slide="'+dir+'"]');
  if(btn&&!btn.disabled)btn.click();
 },{passive:true});
}
function flash(t){
 const i=((UI.flash%t.flash.length)+t.flash.length)%t.flash.length,f=t.flash[i];
 return '<div class="ca-flash"><button type="button" class="ca-flash-card'+(UI.virado?' virado':'')+'" data-ca-virar="1" aria-label="Virar cartão">'+
  '<small>'+(UI.virado?'RESPOSTA':'PERGUNTA')+' · '+(i+1)+' de '+t.flash.length+'</small><b>'+esc(UI.virado?f[1]:f[0])+'</b><em>'+(UI.virado?'Toque para ver a pergunta':'Toque para ver a resposta')+'</em></button>'+
  '<div class="ca-slides-nav"><button type="button" data-ca-flash="-1" aria-label="Anterior">'+ic('voltar')+'</button><span class="ca-num">'+(i+1)+' / '+t.flash.length+'</span><button type="button" data-ca-flash="1" aria-label="Próximo">'+ic('prox')+'</button></div></div>';
}
function quiz(t){
 const p=prog(),R=UI.quiz[t.id]||{},hist=p.quiz[t.id];
 const respondidas=Object.keys(R).length;
 return '<div class="ca-quiz">'+(hist&&hist.total?'<p class="ca-sub">Última tentativa: '+hist.acertos+' de '+hist.total+' ('+pct(hist.acertos,hist.total)+'%).'+((hist.erros||[]).length?' Revise as questões marcadas.':'')+'</p>':'')+
  t.quiz.map((q,qi)=>{const r=R[qi],erroAntes=(hist?.erros||[]).includes(qi);
   return '<fieldset class="ca-q'+(erroAntes&&r==null?' revisar':'')+'"><legend>'+(qi+1)+'. '+esc(q[0])+(erroAntes&&r==null?' <span class="ca-tag">revisar</span>':'')+'</legend>'+
    q[1].map((op,oi)=>{const cls=r==null?'':oi===q[2]?' certa':oi===r?' errada':'';
     return '<button type="button" class="ca-op'+cls+'" data-ca-resp="'+qi+':'+oi+'" '+(r!=null?'disabled':'')+'>'+esc(op)+'</button>';}).join('')+
    (r!=null?'<p class="ca-exp'+(r===q[2]?' ok':'')+'">'+(r===q[2]?'Correto. ':'Resposta: '+esc(q[1][q[2]])+'. ')+esc(q[3])+'</p>':'')+'</fieldset>';}).join('')+
  (respondidas===t.quiz.length?'<button type="button" class="ca-btn-sec" data-ca-refazer="'+esc(t.id)+'">'+ic('reset',16)+' Refazer questionário</button>':'')+'</div>';
}

/* ---------- mapa mental (Árvore Vertical-First + SVG Horizontal Colorido) ---------- */
const MAP_UI={modo:null,abertos:new Set([0]),sel:null};
const modoMapa=()=>{if(MAP_UI.modo)return MAP_UI.modo;return (typeof innerWidth==='number'&&innerWidth<=760)?'tree':'svg'};
function mapaArvoreHtml(t,comAprof){
 const R=t.mapa.ramos||[];
 const sel=(MAP_UI.sel&&MAP_UI.sel.centro===t.mapa.centro)?MAP_UI.sel:null;
 const ramosHtml=R.map((r,i)=>{
  const c=CORES_RAMO[i%CORES_RAMO.length],it=Array.isArray(r[3])?r[3]:[],aberto=MAP_UI.abertos.has(i);
  const selAqui=sel&&sel.ri===i;
  const pills=aberto&&it.length?'<div class="ca-mt-sub">'+it.map((f,k)=>{
   const on=selAqui&&sel.si===k;
   return '<button type="button" class="ca-mt-pill'+(on?' on':'')+'" style="border-color:'+(on?c.st:c.bd)+'" data-ca-msel="'+i+':'+k+'" aria-expanded="'+on+'">'+esc(f[0])+'</button>';
  }).join('')+'</div>':'';
  const drawer=selAqui?'<div class="ca-mt-inline" style="border-color:'+c.bd+'"><b>'+esc(sel.titulo)+'</b><p>'+esc(sel.texto||'Sem descrição detalhada neste material.')+'</p>'+
   (comAprof?'<div class="ca-mt-dacts"><button type="button" class="ca-mt-dbtn" data-cp-expand-map="'+i+(Number.isInteger(sel.si)?':'+sel.si:'')+'">+ Expandir linhas no mapa</button></div>':'')+'</div>':'';
  const expandBtn=(aberto&&!selAqui&&comAprof)?'<div class="ca-mt-dacts"><button type="button" class="ca-mt-dbtn" data-cp-expand-map="'+i+'">+ Expandir linhas</button></div>':'';
  return '<div class="ca-mt-branch'+(selAqui?' sel':'')+'" style="--mc:'+c.st+';--mbg:'+c.bg+';--mbd:'+c.bd+';--mtx:'+c.tx+'">'+
   '<div class="ca-mt-node"><button type="button" class="ca-mt-main" data-ca-msel="'+i+'" aria-expanded="'+(aberto||selAqui)+'"><b>'+esc(r[0])+'</b>'+(r[1]?'<span>'+esc(r[1])+'</span>':'')+'</button>'+
   '<button type="button" class="ca-mt-tog" data-ca-mtog="'+i+'" aria-expanded="'+aberto+'" aria-label="'+(aberto?'Recolher ramo':'Expandir ramo')+'">'+(aberto?'Fechar':(it.length?'+'+it.length:'Abrir'))+'</button>'+
   '</div>'+pills+drawer+expandBtn+'</div>';
 }).join('');
 return '<div class="ca-mtree"><div class="ca-mt-root"><b>'+esc(t.mapa.centro)+'</b><small>Mapa mental interativo · '+R.length+' ramos · toque nos blocos para abrir</small></div><div class="ca-mt-list">'+ramosHtml+'</div></div>';
}
function mapaInterativoHtml(t,comAprof){
 const m=modoMapa();
 const sel=(m==='svg'&&MAP_UI.sel&&MAP_UI.sel.centro===t.mapa.centro)?MAP_UI.sel:null;
 const svgDet=sel?'<div class="ca-mt-detail" style="margin:10px 12px 12px"><b>'+esc(sel.titulo)+'</b><p>'+esc(sel.texto||'Toque em outro ramo do mapa para ler os detalhes.')+'</p>'+
  (comAprof?'<div class="ca-mt-dacts"><button type="button" class="ca-mt-dbtn" data-cp-expand-map="'+sel.ri+'">+ Expandir linhas no mapa</button></div>':'')+'</div>':'';
 return '<div class="ca-mapa-wrap ca-mapa-pro" data-ca-mapa-box="1"><div class="ca-mapa-tools">'+
  '<button type="button" class="ca-mtool-txt'+(m==='tree'?' on':'')+'" data-ca-mapmode="tree" aria-label="Modo árvore vertical">Vertical</button>'+
  '<button type="button" class="ca-mtool-txt'+(m==='svg'?' on':'')+'" data-ca-mapmode="svg" aria-label="Modo mapa horizontal">Mapa</button>'+
  '<button type="button" class="ca-mtool-txt" data-ca-map-png="1" aria-label="Exportar mapa mental em imagem PNG">Exportar PNG</button>'+
  (m==='svg'?'<button type="button" data-ca-zoom="1" aria-label="Aproximar">'+ic('mais')+'</button><button type="button" data-ca-zoom="-1" aria-label="Afastar">'+ic('menos')+'</button><button type="button" data-ca-zoom="0" aria-label="Centralizar">'+ic('reset')+'</button>':'')+
  '</div>'+(m==='tree'?mapaArvoreHtml(t,comAprof):mapaSvg(t,true)+svgDet+'<p class="ca-dica">Toque em um ramo para detalhar; arraste para mover ou amplie com dois dedos.</p>')+'</div>';
}
function quebra(s,n){const out=[];let l='';for(const p of String(s).split(/\s+/)){if((l+' '+p).trim().length>n&&l){out.push(l);l=p}else l=(l+' '+p).trim()}if(l)out.push(l);return out.slice(0,3)}
function mapaSvg(t,interativo){
 const R=t.mapa.ramos,comItens=R.some(r=>Array.isArray(r[3])&&r[3].length);
 const W=comItens?1620:900,bw=comItens?250:220,cw=260,ch=30,gap=36;
 const meio=Math.ceil(R.length/2),lados=[R.slice(0,meio),R.slice(meio)];
 const altBloco=r=>Math.max(comItens?96:130,comItens?((r[3]||[]).length*gap+24):0);
 const altLado=L=>L.reduce((a,r)=>a+altBloco(r),0);
 const H=Math.max(560,Math.max(altLado(lados[0]),altLado(lados[1]))+80),cx=W/2,cy=H/2;
 const pos=[];lados.forEach((L,ld)=>{const lado=ld?1:-1;let y=cy-altLado(L)/2;for(const r of L){const h=altBloco(r);pos.push({x:cx+lado*(comItens?330:300),y:y+h/2,lado});y+=h}});
 const linhas=pos.map((p,i)=>{const c=CORES_RAMO[i%CORES_RAMO.length];return '<path d="M'+cx+' '+cy+' C '+(cx+(p.x-cx)*0.5)+' '+cy+', '+(cx+(p.x-cx)*0.5)+' '+p.y+', '+p.x+' '+p.y+'" class="ca-ln" style="stroke:'+c.st+'"/>'}).join('');
 let filhos='';
 const nos=R.map((r,i)=>{const p=pos[i],c=CORES_RAMO[i%CORES_RAMO.length],tl=quebra(r[0],24),sl=quebra(r[1],30).slice(0,2),bh=Math.max(64,22+tl.length*18+sl.length*16+12);
  const it=comItens?(r[3]||[]):[];
  it.forEach((f,k)=>{const yy=p.y+(k-(it.length-1)/2)*gap,x0=p.x+p.lado*bw/2,xc=p.x+p.lado*(bw/2+60+cw/2),x1=xc-p.lado*cw/2;
   filhos+='<path d="M'+x0+' '+p.y+' C '+(x0+p.lado*30)+' '+p.y+', '+(x1-p.lado*30)+' '+yy+', '+x1+' '+yy+'" class="ca-ln ca-ln2" style="stroke:'+c.st+'"/>'+
    '<g transform="translate('+(xc-cw/2)+','+(yy-ch/2)+')"><rect width="'+cw+'" height="'+ch+'" rx="8" class="ca-no2" style="stroke:'+c.bd+'"/><text x="12" y="20" class="ca-no2-t">'+esc(quebra(f[0],32)[0])+'</text></g>'});
  return '<g data-ca-ramo="'+i+'" transform="translate('+(p.x-bw/2)+','+(p.y-bh/2)+')"><rect width="'+bw+'" height="'+bh+'" rx="12" class="ca-no" style="stroke:'+c.st+';fill:'+c.bg+'"/><rect width="4" height="'+(bh-16)+'" x="2" y="8" rx="2" fill="'+c.st+'"/>'+
   tl.map((l,k)=>'<text x="16" y="'+(26+k*18)+'" class="ca-no-t">'+esc(l)+'</text>').join('')+
   sl.map((l,k)=>'<text x="16" y="'+(26+tl.length*18+4+k*16)+'" class="ca-no-s">'+esc(l)+'</text>').join('')+'</g>';}).join('');
 const ct=quebra(t.mapa.centro,16);
 const centro='<g transform="translate('+(cx-94)+','+(cy-36)+')"><rect width="188" height="72" rx="14" class="ca-centro"/>'+ct.map((l,k)=>'<text x="94" y="'+(42-((ct.length-1)*10)+k*20)+'" text-anchor="middle" class="ca-centro-t">'+esc(l)+'</text>').join('')+'</g>';
 return '<svg class="ca-mapa'+(interativo?' interativo':'')+'" viewBox="0 0 '+W+' '+H+'" '+(interativo?'data-ca-mapa="1" data-vb="0 0 '+W+' '+H+'"':'')+' role="img" aria-label="Mapa mental: '+esc(t.mapa.centro)+'" xmlns="http://www.w3.org/2000/svg" font-family="Inter, system-ui, sans-serif">'+linhas+filhos+nos+centro+'</svg>';
}
function vb(svg){return (svg.getAttribute('viewBox')||'0 0 900 560').split(/\s+/).map(Number)}
function zoom(svg,f,px,py){const [x,y,ww,hh]=vb(svg),nw=Math.min(1800,Math.max(220,ww/f)),nh=nw*hh/ww,cxp=px==null?x+ww/2:px,cyp=py==null?y+hh/2:py;
 svg.setAttribute('viewBox',[cxp-(cxp-x)*nw/ww,cyp-(cyp-y)*nh/hh,nw,nh].join(' '))}
function ligarMapa(){
 ligarSlides();
 const svg=d.querySelector('svg[data-ca-mapa]');if(!svg||svg.__ca)return;svg.__ca=1;
 const pts=new Map();let ultimo=null,dist0=0;
 const pt=(e)=>{const r=svg.getBoundingClientRect(),[x,y,ww,hh]=vb(svg);return [x+(e.clientX-r.left)/r.width*ww,y+(e.clientY-r.top)/r.height*hh]};
 svg.addEventListener('pointerdown',e=>{svg.setPointerCapture?.(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);ultimo=[e.clientX,e.clientY];
  if(pts.size===2){const [a,b]=[...pts.values()];dist0=Math.hypot(a[0]-b[0],a[1]-b[1])}});
 svg.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===2){const [a,b]=[...pts.values()],dd=Math.hypot(a[0]-b[0],a[1]-b[1]);if(dist0>0){zoom(svg,dd/dist0);dist0=dd}return}
  const r=svg.getBoundingClientRect(),[x,y,ww,hh]=vb(svg);const dx=(e.clientX-ultimo[0])/r.width*ww,dy=(e.clientY-ultimo[1])/r.height*hh;ultimo=[e.clientX,e.clientY];
  svg.setAttribute('viewBox',[x-dx,y-dy,ww,hh].join(' '))});
 const fim=e=>{pts.delete(e.pointerId);dist0=0;if(pts.size===1)ultimo=[...pts.values()][0]};
 svg.addEventListener('pointerup',fim);svg.addEventListener('pointercancel',fim);
 svg.addEventListener('wheel',e=>{e.preventDefault();const [px,py]=pt(e);zoom(svg,e.deltaY<0?1.15:1/1.15,px,py)},{passive:false});
}

/* ---------- slides em tela cheia ---------- */
let telaAberta=null;
function abrirTela(t,lista){
 fecharTela();const L=lista||slidesDe(t);let i=Math.max(0,Math.min(UI.slide,L.length-1));
 const el=d.createElement('div');el.className='ca-fs';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Slides: '+t.titulo);
 const pinta=()=>{el.innerHTML='<div class="ca-fs-in">'+slideHtml(L[i],t)+'</div><div class="ca-fs-nav"><button type="button" data-fs="-1" aria-label="Anterior" '+(i===0?'disabled':'')+'>'+ic('voltar',22)+'</button><span class="ca-num">'+(i+1)+' / '+L.length+'</span><span class="ca-bar"><i style="width:'+pct(i+1,L.length)+'%"></i></span><button type="button" data-fs="1" aria-label="Próximo" '+(i===L.length-1?'disabled':'')+'>'+ic('prox',22)+'</button><button type="button" data-fs="x" aria-label="Fechar">'+ic('fechar',22)+'</button></div>';UI.slide=i};
 const tecla=e=>{if(e.key==='ArrowRight'&&i<L.length-1){i++;pinta()}else if(e.key==='ArrowLeft'&&i>0){i--;pinta()}else if(e.key==='Escape')fecharTela()};
 el.addEventListener('click',e=>{const b=e.target.closest('[data-fs]');if(!b)return;const v=b.dataset.fs;if(v==='x')return fecharTela();i=Math.max(0,Math.min(L.length-1,i+Number(v)));pinta()});
 let x0=null;el.addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});
 el.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>50){i=Math.max(0,Math.min(L.length-1,i+(dx<0?1:-1)));pinta()}},{passive:true});
 d.addEventListener('keydown',tecla);pinta();d.body.appendChild(el);
 telaAberta={el,tecla};try{el.requestFullscreen?.().catch(()=>{})}catch(_){}
}
function fecharTela(){if(!telaAberta)return;d.removeEventListener('keydown',telaAberta.tecla);try{if(d.fullscreenElement)d.exitFullscreen?.()}catch(_){}telaAberta.el.remove();telaAberta=null;if(ativo())repinta()}

/* ---------- exportação PNG (Canvas, no aparelho) ---------- */
const FORMATOS={story:[1080,1920],quad:[1080,1080],retrato:[1080,1350],wide:[1920,1080]};
function linhasCanvas(ctx,txt,max){const out=[];let l='';for(const p of String(txt).split(/\s+/)){const t=(l+' '+p).trim();if(ctx.measureText(t).width>max&&l){out.push(l);l=p}else l=t}if(l)out.push(l);return out}
/** Cartão editorial genérico: {kicker,titulo,blocos:[[rótulo,texto,maxLinhas]]}. */
function cardCanvas(c,fmt){
 const [W,H]=FORMATOS[fmt],cv=d.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d'),pad=Math.round(W*0.08);
 g.fillStyle='#0E1420';g.fillRect(0,0,W,H);
 const grad=g.createLinearGradient(0,0,W,H);grad.addColorStop(0,'rgba(251,191,36,0.10)');grad.addColorStop(1,'rgba(99,102,241,0.06)');g.fillStyle=grad;g.fillRect(0,0,W,H);
 g.fillStyle='#FBBF24';g.fillRect(pad,pad,64,6);
 let y=pad+60;g.fillStyle='#94A3B8';g.font='600 '+Math.round(W*0.022)+'px Inter, system-ui, sans-serif';g.fillText(String(c.kicker||'').toUpperCase().slice(0,60),pad,y);
 y+=Math.round(W*0.075);g.fillStyle='#FFFFFF';const ft=Math.round(W*(fmt==='wide'?0.04:0.062));g.font='800 '+ft+'px Inter, system-ui, sans-serif';
 for(const l of linhasCanvas(g,c.titulo||'',W-pad*2).slice(0,3)){g.fillText(l,pad,y);y+=Math.round(ft*1.18)}
 for(const [rot,txt,maxL] of c.blocos||[]){if(!txt)continue;if(y>H-pad-140)break;
  y+=Math.round(W*0.03);g.fillStyle='#FBBF24';g.font='700 '+Math.round(W*0.02)+'px Inter, system-ui, sans-serif';g.fillText(String(rot).toUpperCase(),pad,y);y+=Math.round(W*0.04);
  const fs=Math.round(W*(fmt==='wide'?0.02:0.03));g.fillStyle='#E2E8F0';g.font='400 '+fs+'px Inter, system-ui, sans-serif';
  for(const l of linhasCanvas(g,txt,W-pad*2).slice(0,maxL||6)){if(y>H-pad-80)break;g.fillText(l,pad,y);y+=Math.round(fs*1.42)}}
 g.fillStyle='#64748B';g.font='600 '+Math.round(W*0.018)+'px Inter, system-ui, sans-serif';g.fillText('Diário Trader · Central de Aprendizado · conteúdo educativo',pad,H-pad);
 return cv;
}
async function pngCard(t,fmt){
 const N=t.niveis[nivel()]||t.niveis.ini,m=C().modulos.find(x=>x[0]===t.mod);
 return cardCanvas({kicker:'Economia do zero / '+(m?m[1]:''),titulo:t.titulo,blocos:[['O que é',N.conceito,fmt==='quad'?5:8],fmt==='story'?['Por que importa',N.importa,5]:null,fmt!=='quad'?['Exemplo',N.exemplo,4]:null,['Impacto no mercado',N.mercado,fmt==='story'?6:3]].filter(Boolean)},fmt);
}
function rrect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
async function pngMapa(t){
 const R=t.mapa&&Array.isArray(t.mapa.ramos)?t.mapa.ramos:[];
 const W=1240,pad=56,trunkX=pad+24,cardX=trunkX+34,cardW=W-cardX-pad;
 const tmp=d.createElement('canvas');tmp.width=W;tmp.height=100;const mg=tmp.getContext('2d');
 // Medir altura dinâmica de cada ramo para caber 100% sem cortes
 const medidas=R.map((r,i)=>{
  const c=CORES_RAMO[i%CORES_RAMO.length],it=Array.isArray(r[3])?r[3]:[];
  mg.font='700 28px Inter, system-ui, sans-serif';const tl=linhasCanvas(mg,r[0]||'',cardW-48).slice(0,2);
  mg.font='400 20px Inter, system-ui, sans-serif';const sl=r[1]?linhasCanvas(mg,r[1],cardW-48).slice(0,2):[];
  mg.font='400 18px Inter, system-ui, sans-serif';const el=r[2]?linhasCanvas(mg,r[2],cardW-48).slice(0,3):[];
  // Calcular linhas de pílulas (quadradinhos)
  mg.font='600 18px Inter, system-ui, sans-serif';
  let px=0,rows=it.length?1:0;const pills=[];
  for(const f of it){
   const pw=Math.min(cardW-48,Math.ceil(mg.measureText(f[0]).width)+32);
   if(px>0&&px+pw>cardW-48){px=0;rows++}
   pills.push({txt:f[0],x:px,row:rows-1,w:pw});px+=pw+10;
  }
  const h=26+tl.length*34+(sl.length?sl.length*26+6:0)+(el.length?el.length*24+10:0)+(rows?rows*44+16:0)+18;
  return {c,tl,sl,el,pills,h};
 });
 const rootH=124,gap=22,totalH=pad+rootH+34+medidas.reduce((s,m)=>s+m.h+gap,0)+76;
 const cv=d.createElement('canvas');cv.width=W;cv.height=Math.max(820,totalH);const g=cv.getContext('2d');
 // Fundo obsidiana + grade de pontos
 g.fillStyle='#080B12';g.fillRect(0,0,cv.width,cv.height);
 g.fillStyle='rgba(255,255,255,0.05)';
 for(let y=24;y<cv.height;y+=28)for(let x=24;x<W;x+=28)g.fillRect(x,y,2,2);
 // Nó raiz âmbar
 rrect(g,pad,pad,W-pad*2,rootH,20);
 const rg=g.createLinearGradient(pad,pad,pad,pad+rootH);rg.addColorStop(0,'rgba(245,158,11,0.28)');rg.addColorStop(1,'rgba(245,158,11,0.10)');
 g.fillStyle=rg;g.fill();g.strokeStyle='rgba(245,158,11,0.75)';g.lineWidth=2;g.stroke();
 g.fillStyle='#FFFFFF';g.font='800 36px Inter, system-ui, sans-serif';g.textAlign='center';
 g.fillText(String(t.mapa.centro||t.titulo||'Mapa mental').slice(0,48),W/2,pad+58);
 g.fillStyle='#FDE68A';g.font='600 18px Inter, system-ui, sans-serif';
 g.fillText('Mapa mental interativo · '+R.length+' ramos',W/2,pad+92);
 g.textAlign='left';
 // Tronco vertical
 const yStart=pad+rootH+34;
 const yEnd=yStart+medidas.reduce((s,m)=>s+m.h+gap,0)-gap-20;
 if(medidas.length){g.strokeStyle='rgba(245,158,11,0.45)';g.lineWidth=3;g.beginPath();g.moveTo(trunkX,pad+rootH);g.lineTo(trunkX,yEnd);g.stroke()}
 // Ramos e quadradinhos
 let y=yStart;
 for(const m of medidas){
  g.strokeStyle=m.c.st;g.lineWidth=3;g.beginPath();g.moveTo(trunkX,y+36);g.lineTo(cardX,y+36);g.stroke();
  rrect(g,cardX,y,cardW,m.h,18);g.fillStyle=m.c.bg;g.fill();g.strokeStyle=m.c.bd;g.lineWidth=1.5;g.stroke();
  rrect(g,cardX+4,y+12,5,m.h-24,3);g.fillStyle=m.c.st;g.fill();
  let cy=y+42;
  g.fillStyle='#FFFFFF';g.font='700 28px Inter, system-ui, sans-serif';
  for(const l of m.tl){g.fillText(l,cardX+24,cy);cy+=34}
  if(m.sl.length){cy+=2;g.fillStyle='#CBD5E1';g.font='400 20px Inter, system-ui, sans-serif';for(const l of m.sl){g.fillText(l,cardX+24,cy);cy+=26}}
  if(m.el.length){cy+=6;g.fillStyle='#94A3B8';g.font='400 18px Inter, system-ui, sans-serif';for(const l of m.el){g.fillText(l,cardX+24,cy);cy+=24}}
  if(m.pills.length){
   cy+=10;g.font='600 18px Inter, system-ui, sans-serif';
   for(const p of m.pills){
    const py=cy+p.row*44;
    rrect(g,cardX+24+p.x,py,p.w,36,10);g.fillStyle='rgba(8,11,18,0.72)';g.fill();g.strokeStyle=m.c.bd;g.lineWidth=1.2;g.stroke();
    g.fillStyle='#E2E8F0';g.fillText(p.txt,cardX+24+p.x+16,py+24);
   }
  }
  y+=m.h+gap;
 }
 g.fillStyle='#64748B';g.font='600 18px Inter, system-ui, sans-serif';
 g.fillText('Diário Trader · Central de Aprendizado · Mapa Mental',pad,cv.height-28);
 return cv;
}
async function exportar(t,fmt){
 const cv=fmt==='mapa'?await pngMapa(t):await pngCard(t,fmt);
 return salvarCanvas(cv,'diario-trader-'+t.id+'-'+fmt+'.png',t.titulo);
}
async function salvarCanvas(cv,nome,titulo){
 if(w.DiarioIdentidadeEditorial)return w.DiarioIdentidadeEditorial.previewPNG(cv.toDataURL('image/png'),nome);
 const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob)throw Error('Não foi possível gerar a imagem.');
 const file=new File([blob],nome,{type:'image/png'});
 try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:titulo});return}}catch(e){if(e&&e.name==='AbortError')return}
 const a=d.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;d.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
}

/* ---------- Áurea Mentora (sob demanda) ---------- */
function perguntarAurea(t){
 const N=t.niveis[nivel()]||t.niveis.ini,nv=(C().niveis.find(x=>x[0]===nivel())||[])[1]||'Iniciante';
 aureaTexto('Estou estudando "'+t.titulo+'" (nível '+nv.toLowerCase()+'). Resumo que li: '+N.conceito.slice(0,280)+' Pode me explicar com outro exemplo e dizer o que observar no mercado?');
}
function aureaTexto(txt){
 const abre=d.querySelector('[data-ia-topo]')||d.querySelector('#economista-flutuante .wf-chat-launcher');
 const painel=d.getElementById('wf-chat-panel');
 if(painel&&painel.hidden&&abre)abre.click();else if(!painel&&abre)abre.click();
 let n=0;const tenta=()=>{const ta=d.querySelector('#wf-chat-panel textarea');if(ta){ta.value=txt;ta.dispatchEvent(new Event('input',{bubbles:true}));ta.focus();return}if(++n<10)requestAnimationFrame(tenta)};tenta();
}

/* ---------- integração com Estudos ---------- */
function modoToggle(){return '<div class="ca-chips ca-modo" role="group" aria-label="Economia">'+[['trilha','Trilha de economia'],['pratica','Mercado na prática']].map(([id,n])=>'<button type="button" data-ca-modo="'+id+'" class="'+((UI.modo||'trilha')===id?'on':'')+'" aria-pressed="'+((UI.modo||'trilha')===id)+'">'+n+'</button>').join('')+'</div>'}
function vista(){if(!C())return '<p class="ca-nota">Conteúdo indisponível.</p>';if(UI.modo==='pratica'&&w.CentralPratica)return w.CentralPratica.vistaPratica();const t=UI.tema&&C().tema(UI.tema);return t?vistaTema(t):vistaTrilha()}
function repinta(){
 const raiz=d.querySelector('.ca-root');if(!raiz){try{if(typeof render==='function')render()}catch(_){}return}
 if(w.DiarioIdentidadeEditorial)return w.DiarioIdentidadeEditorial.repor(raiz,vista(),ligarMapa);
 const y=w.scrollY;const tmp=d.createElement('div');tmp.innerHTML=vista();raiz.replaceWith(tmp.firstElementChild);ligarMapa();
 try{w.scrollTo(0,y)}catch(_){}
}
const ativo=()=>{try{return typeof tab!=='undefined'&&tab==='estudos'&&typeof ESV!=='undefined'&&ESV===ESV_ID}catch(_){return false}};
const ativoKit=()=>{try{return typeof tab!=='undefined'&&tab==='estudos'&&typeof ESV!=='undefined'&&(ESV===ESV_ID||ESV==='estd')}catch(_){return false}};
const original=typeof vEstudos==='function'?vEstudos:null;
if(original){vEstudos=function(){if(!ativo())return original.apply(this,arguments);setTimeout(ligarMapa,0);return '<h1>Estudos</h1>'+vista()}}
d.addEventListener('click',async e=>{
 const b=e.target.closest&&e.target.closest('[data-ca-tema],[data-ca-mod],[data-ca-nivel],[data-ca-aba],[data-ca-voltar],[data-ca-slide],[data-ca-tela],[data-ca-flash],[data-ca-virar],[data-ca-resp],[data-ca-refazer],[data-ca-feito],[data-ca-fav],[data-ca-aurea],[data-ca-professor],[data-ca-card],[data-ca-colecao],[data-ca-exportar],[data-ca-png],[data-ca-zoom],[data-ca-modo],[data-ca-mapmode],[data-ca-mtog],[data-ca-msel],[data-ca-map-png],[data-ca-ramo]');
 if(!b)return;
 const isPub=!!b.closest('.cp-publico');
 const repMap=()=>{if(isPub)w.CentralPratica?._repinta?.();else if(ativo())repinta();else w.CentralPratica?._repinta?.();};
 const srcMap=()=>(!isPub&&ativo()&&UI.modo!=='pratica')?(UI.tema&&C().tema(UI.tema)):w.CentralPratica?._atual?.();
 if(b.dataset.caMapmode&&(ativoKit()||isPub)){MAP_UI.modo=b.dataset.caMapmode;repMap();return}
 if(b.dataset.caMapPng&&(ativoKit()||isPub)){
  const src=srcMap();if(!src)return;
  b.disabled=true;
  try{const cv=await pngMapa(src);await salvarCanvas(cv,'diario-trader-mapa-'+(src.id||'mental').slice(0,12)+'.png',src.mapa?.centro||src.titulo||'Mapa mental')}
  catch(err){alert(err.message||'Não foi possível exportar o mapa agora.')}
  finally{b.disabled=false}
  return;
 }
 if(b.dataset.caMtog!=null&&(ativoKit()||isPub)){const i=Number(b.dataset.caMtog);if(MAP_UI.abertos.has(i))MAP_UI.abertos.delete(i);else MAP_UI.abertos.add(i);repMap();return}
 if((b.dataset.caMsel!=null||b.dataset.caRamo!=null)&&(ativoKit()||isPub)){
  const raw=b.dataset.caMsel!=null?String(b.dataset.caMsel):String(b.dataset.caRamo);
  const parts=raw.split(':'),ri=Number(parts[0]),si=parts.length>1?Number(parts[1]):null;
  const src=srcMap(),r=src&&src.mapa&&src.mapa.ramos&&src.mapa.ramos[ri];
  if(r){
   MAP_UI.abertos.add(ri);
   const same=MAP_UI.sel&&MAP_UI.sel.centro===src.mapa.centro&&MAP_UI.sel.ri===ri&&MAP_UI.sel.si===si;
   if(same){MAP_UI.sel=null}
   else{
    const sub=Number.isInteger(si)&&Array.isArray(r[3])?r[3][si]:null;
    MAP_UI.sel=sub?{centro:src.mapa.centro,ri,si,titulo:sub[0],texto:sub[1]||r[2]||r[1]||''}:{centro:src.mapa.centro,ri,si:null,titulo:r[0],texto:r[2]||r[1]||''};
   }
   repMap();
  }
  return;
 }
 if(b.dataset.caZoom!=null&&(ativoKit()||isPub)){const svg=d.querySelector('svg[data-ca-mapa]');if(!svg)return;const z=Number(b.dataset.caZoom);if(z===0)svg.setAttribute('viewBox',svg.dataset.vb);else zoom(svg,z>0?1.25:0.8);return}
 if(!ativo())return;
 const t=UI.tema&&C().tema(UI.tema),p=prog(),ds=b.dataset;
 if(ds.caTema){UI.tema=ds.caTema;UI.aba='aula';UI.slide=0;UI.flash=0;UI.virado=false;repinta();try{d.querySelector('.ca-root')?.scrollIntoView({block:'start'})}catch(_){}return}
 if(ds.caModo){UI.modo=ds.caModo;UI.tema=null;repinta();return}
 if(ds.caVoltar){UI.tema=null;repinta();return}
 if(ds.caMod){UI.mod=ds.caMod;repinta();return}
 if(ds.caNivel){UI.nivel=ds.caNivel;p.nivel=ds.caNivel;grava();repinta();return}
 if(ds.caAba){UI.aba=ds.caAba;UI.virado=false;repinta();return}
 if(ds.caSlide){UI.slide+=Number(ds.caSlide);repinta();return}
 if(ds.caTela&&t){abrirTela(t);return}
 if(ds.caFlash){UI.flash+=Number(ds.caFlash);UI.virado=false;repinta();return}
 if(ds.caVirar){UI.virado=!UI.virado;repinta();return}
 if(ds.caResp&&t){const [qi,oi]=ds.caResp.split(':').map(Number);const R=UI.quiz[t.id]=UI.quiz[t.id]||{};R[qi]=oi;
  if(Object.keys(R).length===t.quiz.length){const ac=t.quiz.filter((q,i)=>R[i]===q[2]).length;p.quiz[t.id]={acertos:ac,total:t.quiz.length,erros:t.quiz.map((q,i)=>R[i]===q[2]?null:i).filter(x=>x!=null),em:new Date().toISOString().slice(0,10)};grava()}
  repinta();return}
 if(ds.caRefazer){delete UI.quiz[ds.caRefazer];repinta();return}
 if(ds.caFeito){if(p.feitos[ds.caFeito])delete p.feitos[ds.caFeito];else p.feitos[ds.caFeito]=new Date().toISOString().slice(0,10);grava();repinta();return}
 if(ds.caFav){if(p.fav[ds.caFav])delete p.fav[ds.caFav];else p.fav[ds.caFav]=1;grava();repinta();return}
 if(ds.caAurea&&t){perguntarAurea(t);return}
 if(t&&(ds.caProfessor||ds.caCard||ds.caColecao)&&!isPub){const P=w.DiarioProfessorAurea,mat=P.materialEconomia(t,nivel());if(ds.caProfessor){aureaTexto(P.pergunta(mat,ds.caProfessor));return}b.disabled=true;try{if(ds.caCard){await salvarCanvas(w.DiarioCardsEducativos.canvas(mat,ds.caCard,d,'auto',null,{resumoCompleto:true}),'diario-trader-'+t.id+'-'+ds.caCard+'.png',t.titulo)}else{const C=w.DiarioColecoesEducativas,items=C.montar(mat,'aula'),owner=()=>typeof SESS!=='undefined'?SESS?.uid:'local',titular=owner(),valid=()=>ativo()&&UI.tema===t.id&&owner()===titular;const blob=await C.preparar(items,'retrato',d,'auto',{},()=>{},valid);if(valid())w.DiarioIdentidadeEditorial.previewZIP(blob,'diario-trader-'+t.id+'.zip',items.length)}}catch(err){alert(err.message||'Falha ao exportar.')}finally{b.disabled=false}return}
 if(ds.caExportar){const box=d.querySelector('[data-ca-export-box]');if(box)box.hidden=!box.hidden;return}
 if(ds.caPng&&t){b.disabled=true;try{await exportar(t,ds.caPng)}catch(err){alert(err.message||'Falha ao exportar.')}finally{b.disabled=false}return}
 if(ds.caZoom!=null){const svg=d.querySelector('svg[data-ca-mapa]');if(!svg)return;const z=Number(ds.caZoom);if(z===0)svg.setAttribute('viewBox',svg.dataset.vb);else zoom(svg,z>0?1.25:0.8);return}
},true);

/* ---------- estilos (tokens Liquid Glass; sem vidro dentro de vidro) ---------- */
const css=d.createElement('style');css.id='ca1079-css';css.textContent=`
.ca-root{display:grid;gap:16px;min-width:0;color:#E2E8F0;width:100%;max-width:none!important;box-sizing:border-box}
.ca-root>*{max-width:none!important;min-width:0}
#app .ca-root,.ca-root{width:100%!important;max-width:none!important;column-span:all!important;break-inside:avoid}
.ca-root button{white-space:nowrap!important;flex:0 0 auto!important;width:auto;word-break:normal!important}
.ca-root .ca-tema,.ca-root .ca-op,.ca-root .ca-continuar,.ca-root .ca-flash-card{white-space:normal!important;width:auto!important}
.ca-slide h3{text-transform:none!important;letter-spacing:normal!important}
.ca-root .ca-h{margin:4px 0 6px;font-size:clamp(20px,3.2vw,28px)!important;font-weight:800;letter-spacing:0!important;text-transform:none!important;color:#E2E8F0;line-height:1.2}
.ca-head{border:0!important;padding:0!important}
.ca-head small,.ca-card small,.ca-resumo small,.ca-slide small{font-size:11px;letter-spacing:.08em;font-weight:700;color:#64748B}
.ca-head p{margin:0;color:#94A3B8;max-width:72ch!important;line-height:1.5;border:0!important}
.ca-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
.ca-kpi{background:var(--lg-l2,rgba(255,255,255,.035));border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07));border-radius:12px;padding:12px 14px;display:grid;gap:6px;min-width:0}
.ca-kpi small,.ca-sub{color:#64748B;font-size:12px}.ca-kpi b{font-size:22px;color:#fff;font-variant-numeric:tabular-nums}
.ca-bar{display:block;height:6px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;flex:1;min-width:60px}.ca-bar i{display:block;height:100%;background:#10B981}
.ca-continuar{display:flex;align-items:center;gap:12px;text-align:left;min-height:56px;padding:12px 16px;border-radius:12px;border:1px solid rgba(251,191,36,.35);background:rgba(251,191,36,.08);color:#E2E8F0;cursor:pointer}
.ca-continuar small{display:block;color:#FBBF24;font-size:11px;letter-spacing:.08em;font-weight:700}.ca-continuar b{font-size:16px}
.ca-nivel,.ca-chips{display:flex;gap:8px;flex-wrap:wrap}
.ca-nivel button,.ca-chips button,.ca-abas button,.ca-acoes button,.ca-voltar,.ca-btn-sec{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.1));background:transparent;color:#CBD5E1;font:inherit;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.ca-nivel button.on,.ca-chips button.on,.ca-abas button.on{background:rgba(251,191,36,.14);border-color:rgba(251,191,36,.45);color:#FDE68A}
.ca-abas{display:flex!important;gap:8px;overflow-x:auto;padding-bottom:2px;visibility:visible!important}
.ca-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.ca-tema{display:grid;gap:6px;text-align:left;padding:14px;border-radius:12px;background:var(--lg-l2,rgba(255,255,255,.035));border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07));color:#E2E8F0;cursor:pointer;min-width:0}
.ca-tema small{color:#64748B;font-size:11px;letter-spacing:.06em;text-transform:uppercase}.ca-tema b{font-size:15px}.ca-tema span{color:#94A3B8;font-size:13px;line-height:1.45}
.ca-tema em{font-style:normal;font-size:12px;color:#64748B;display:inline-flex;gap:4px;align-items:center}.ca-tema.feito em{color:#10B981}
.ca-voltar{justify-self:start;border-radius:10px}
.ca-resumo{border-left:3px solid #FBBF24;padding:10px 14px;background:rgba(251,191,36,.06);border-radius:0 12px 12px 0}.ca-resumo p{margin:4px 0 0;line-height:1.55}
.ca-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.ca-card{background:var(--lg-l2,rgba(255,255,255,.035));border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07));border-radius:12px;padding:14px;min-width:0}.ca-card p{margin:6px 0 0;line-height:1.6;color:#CBD5E1}
.ca-gloss summary{cursor:pointer;font-weight:700;min-height:40px;display:flex;align-items:center}.ca-gloss dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 14px;margin:6px 0 0}.ca-gloss dt{font-weight:700;color:#E2E8F0}.ca-gloss dd{margin:0;color:#94A3B8}
.ca-slides{display:grid;gap:12px}
.ca-slide{width:100%;box-sizing:border-box;border-radius:20px;padding:clamp(18px,3.6vw,34px);background:radial-gradient(circle at 12% 8%,rgba(245,158,11,.14),transparent 42%),radial-gradient(circle at 92% 88%,rgba(99,102,241,.12),transparent 46%),linear-gradient(160deg,#111622,#090C12);border:1px solid rgba(255,255,255,.10);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 18px 40px rgba(0,0,0,.42);display:flex;flex-direction:column;gap:14px;overflow:hidden;position:relative;animation:caSlideIn .22s cubic-bezier(.22,1,.36,1)}
@keyframes caSlideIn{from{opacity:.5;transform:translateX(10px)}to{opacity:1;transform:none}}
.ca-slide.capa{background:radial-gradient(circle at 20% 10%,rgba(245,158,11,.20),transparent 48%),linear-gradient(155deg,#131D30,#090C12)}
.ca-s-badge{align-self:flex-start;padding:5px 12px;border-radius:999px;background:rgba(245,158,11,.16);border:1px solid rgba(245,158,11,.45);color:#FCD34D;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.ca-slide h3{margin:0;font-size:clamp(20px,3.2vw,30px);color:#FFF;line-height:1.18;font-weight:800;letter-spacing:-.02em}
.ca-s-lead{font-size:clamp(14.5px,1.8vw,18px);line-height:1.58;color:#CBD5E1;margin:0}
.ca-s-sub{font-size:13.5px;line-height:1.5;color:#94A3B8;margin:0}
.ca-s-pilares{display:grid;gap:10px}
.ca-sp-card{display:flex;align-items:flex-start;gap:12px;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.035)}
.ca-sp-ic{width:36px;height:36px;flex:0 0 36px;border-radius:10px;border:1px solid;display:inline-flex;align-items:center;justify-content:center;background:rgba(8,9,13,.45)}
.ca-sp-card b{display:block;font-size:14.5px;color:#F8FAFC;margin-bottom:3px;line-height:1.25}
.ca-sp-card span{display:block;font-size:13px;color:#CBD5E1;line-height:1.45}
.ca-s-matrix{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ca-sm-col{border-radius:14px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.03);overflow:hidden;display:flex;flex-direction:column}
.ca-sm-col>b{padding:8px 10px;font-size:11.5px;letter-spacing:.05em;text-transform:uppercase;text-align:center}
.ca-sm-col.esq>b{background:rgba(244,63,94,.16);color:#FDA4AF;border-bottom:1px solid rgba(244,63,94,.35)}
.ca-sm-col.dir>b{background:rgba(16,185,129,.16);color:#6EE7B7;border-bottom:1px solid rgba(16,185,129,.35)}
.ca-sm-row{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);display:flex;flex-direction:column;gap:2px}
.ca-sm-row:last-child{border-bottom:0}
.ca-sm-row span{font-size:12px;font-weight:700;color:#F1F5F9}
.ca-sm-row em{font-style:normal;font-size:12px;color:#CBD5E1;line-height:1.35}
.ca-s-flow{display:grid;gap:8px}
.ca-sf-step{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09)}
.ca-sf-n{width:26px;height:26px;border-radius:999px;background:rgba(245,158,11,.18);border:1px solid rgba(245,158,11,.5);color:#FCD34D;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex:0 0 26px}
.ca-sf-step b{font-size:13.5px;color:#F1F5F9;line-height:1.35}
.ca-s-callout{padding:10px 12px;border-radius:12px;background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.38);color:#FDE68A;font-size:12.5px;line-height:1.45}
.ca-s-deep{border-radius:12px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.42);padding:10px 12px}
.ca-s-deep summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;color:#FDE68A;font-size:12.5px}
.ca-s-deep summary::-webkit-details-marker{display:none}
.ca-s-deep summary span{font-size:11px;color:#FBBF24;white-space:nowrap}
.ca-s-deep p{margin:8px 0 0;font-size:13px;line-height:1.5;color:#E2E8F0;border-top:1px solid rgba(245,158,11,.22);padding-top:8px}
.ca-slide .ca-rodape{margin-top:auto;font-size:11px;color:#64748B;padding-top:4px}
.ca-slide .ca-mapa{flex:1;min-height:0}
.ca-slides-nav{display:flex;align-items:center;gap:8px}
.ca-slides-nav button,.ca-mapa-tools button{min-width:40px;height:40px;padding:0 10px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(20,24,36,.72);color:#E2E8F0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;font-weight:600}
.ca-slides-nav button:disabled{opacity:.35;cursor:default}
.ca-segs{display:flex;align-items:center;gap:4px;flex:1;min-width:60px}
.ca-segs i{flex:1;height:6px;border-radius:999px;background:rgba(255,255,255,.12);transition:background .18s}
.ca-segs i.on{background:rgba(245,158,11,.55)}
.ca-segs i.cur{background:#F59E0B}
.ca-num{font-variant-numeric:tabular-nums;color:#94A3B8;font-size:12.5px;white-space:nowrap}
.ca-mapa-wrap{position:relative;border-radius:16px;border:1px solid rgba(255,255,255,.09);background:#08090D;background-image:radial-gradient(rgba(255,255,255,.07) 1px,transparent 1px);background-size:18px 18px;overflow:hidden}
.ca-mapa-tools{position:absolute;top:10px;right:10px;display:flex;gap:5px;z-index:2}
.ca-mtool-txt{height:34px!important;padding:0 11px!important;font-size:11.5px!important}
.ca-mtool-txt.on{background:rgba(245,158,11,.18)!important;border-color:rgba(245,158,11,.55)!important;color:#FCD34D!important}
.ca-mapa{width:100%;height:auto;display:block}.ca-mapa.interativo{height:min(64vh,560px);touch-action:none;cursor:grab}
.ca-ln{fill:none;stroke:#5B8FB9;stroke-width:2.2;opacity:.82}.ca-no{fill:#16202F;stroke:#2B3A52;stroke-width:1.4}.ca-no-t{fill:#F8FAFC;font-size:17px;font-weight:700}.ca-no-s{fill:#CBD5E1;font-size:13px}
.ca-ln2{stroke-width:1.6;opacity:.6}.ca-no2{fill:#0E131D;stroke:#243246}.ca-no2-t{fill:#E2E8F0;font-size:13px}
.ca-centro{fill:#F59E0B}.ca-centro-t{fill:#1B1204;font-size:20px;font-weight:800}
.ca-mtree{padding:54px 12px 14px;display:grid;gap:14px;min-width:0}
.ca-mt-root{padding:14px 16px;border-radius:14px;text-align:center;background:linear-gradient(180deg,rgba(245,158,11,.22),rgba(245,158,11,.10));border:1px solid rgba(245,158,11,.6);box-shadow:0 0 28px rgba(245,158,11,.18);min-width:0}
.ca-mt-root b{display:block;font-size:18px;color:#FFF;font-weight:800;word-break:break-word}
.ca-mt-root small{display:block;font-size:11.5px;color:#FDE68A;margin-top:2px}
.ca-mt-list{display:grid;gap:10px;padding-left:12px;border-left:2px solid rgba(245,158,11,.35);min-width:0}
.ca-mt-branch{position:relative;border-radius:14px;border:1px solid var(--mbd);background:var(--mbg);padding:10px 12px;display:grid;gap:8px;min-width:0;box-sizing:border-box}
.ca-mt-branch.sel{border-color:var(--mc);box-shadow:0 0 0 1px var(--mbd)}
.ca-mt-branch::before{content:"";position:absolute;left:-13px;top:22px;width:12px;height:2px;background:var(--mc)}
.ca-mt-node{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;min-width:0}
.ca-mt-main{flex:1 1 0;min-width:0;text-align:left;background:transparent!important;border:0!important;padding:0!important;color:#F8FAFC;cursor:pointer;white-space:normal!important;overflow-wrap:anywhere}
.ca-mt-main b{display:block;font-size:15px;font-weight:700;color:#FFF}
.ca-mt-main span{display:block;font-size:12.5px;color:#CBD5E1;margin-top:2px;line-height:1.35}
.ca-mt-tog{flex:0 0 auto;min-height:30px;padding:0 10px;border-radius:999px;border:1px solid var(--mbd);background:rgba(8,9,13,.55);color:var(--mtx);font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}
.ca-mt-sub{display:flex;flex-wrap:wrap;gap:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,.07);min-width:0}
.ca-mt-pill{min-height:34px;padding:5px 11px;border-radius:10px;border:1px solid;background:rgba(8,9,13,.55);color:#E2E8F0;font-size:12.5px;font-weight:600;cursor:pointer;white-space:normal!important;text-align:left;max-width:100%}
.ca-mt-pill.on{background:var(--mbg);color:#FFF;box-shadow:0 0 0 1px var(--mc)}
.ca-mt-inline{padding:10px 12px;border-radius:10px;background:rgba(8,11,18,.78);border:1px solid;display:grid;gap:6px;min-width:0}
.ca-mt-inline b{font-size:13.5px;color:var(--mtx)}
.ca-mt-inline p{margin:0;font-size:13px;line-height:1.5;color:#E2E8F0}
.ca-mt-detail{padding:12px 14px;border-radius:14px;background:rgba(20,24,36,.88);border:1px solid rgba(255,255,255,.14);display:grid;gap:6px}
.ca-mt-detail b{font-size:14.5px;color:#FCD34D}
.ca-mt-detail p{margin:0;font-size:13px;line-height:1.5;color:#E2E8F0}
.ca-mt-dacts{display:flex;gap:8px;flex-wrap:wrap;margin-top:2px}
.ca-mt-dbtn{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid rgba(245,158,11,.45);background:rgba(245,158,11,.14);color:#FDE68A;font-size:12px;font-weight:700;cursor:pointer}
.ca-dica{margin:0;padding:8px 12px;font-size:12px;color:#64748B}
.ca-flash{display:grid;gap:10px}.ca-flash-card{min-height:220px;border-radius:12px;padding:20px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.1));background:var(--lg-l2,rgba(255,255,255,.035));color:#E2E8F0;display:grid;gap:12px;align-content:center;text-align:center;cursor:pointer;font:inherit}
.ca-flash-card.virado{border-color:rgba(16,185,129,.45);background:rgba(16,185,129,.06)}.ca-flash-card b{font-size:clamp(16px,2.4vw,22px);line-height:1.4}.ca-flash-card em{font-style:normal;color:#64748B;font-size:12px}.ca-flash-card small{color:#64748B;font-size:11px;letter-spacing:.08em}
.ca-quiz{display:grid;gap:12px}.ca-q{border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07));border-radius:12px;padding:12px 14px;display:grid;gap:8px;margin:0}
.ca-q.revisar{border-color:rgba(251,191,36,.45)}.ca-q legend{font-weight:700;padding:0 4px;line-height:1.45}
.ca-tag{font-size:11px;color:#FBBF24;border:1px solid rgba(251,191,36,.45);border-radius:999px;padding:1px 8px;margin-left:6px;font-weight:600}
.ca-op{min-height:44px;text-align:left;padding:8px 12px;border-radius:10px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.1));background:transparent;color:#CBD5E1;font:inherit;cursor:pointer}
html body #app .dt393-native .ca-root .ca-op.certa,.ca-root .ca-op.certa:disabled{border-color:rgba(16,185,129,.7)!important;background:rgba(16,185,129,.14)!important;color:#D1FAE5!important;opacity:1!important}html body #app .dt393-native .ca-root .ca-op.errada,.ca-root .ca-op.errada:disabled{border-color:rgba(239,68,68,.7)!important;background:rgba(239,68,68,.14)!important;color:#FEE2E2!important;opacity:1!important}.ca-root .ca-op:disabled{opacity:.6}.ca-btn-sec{justify-self:start}
html[data-v427-tema=claro] .ca-root .ca-op.certa{color:#065F46!important}html[data-v427-tema=claro] .ca-root .ca-op.errada{color:#991B1B!important}
.ca-exp{margin:0;font-size:13px;line-height:1.5;color:#FCA5A5}.ca-exp.ok{color:#6EE7B7}
.ca-acoes{display:flex;gap:8px;flex-wrap:wrap}.ca-btn-prim{background:linear-gradient(180deg,#FBBF24,#F59E0B)!important;color:#1B1204!important;border-color:transparent!important;font-weight:700!important}
.ca-export{display:grid;gap:8px;padding:12px 14px;border-radius:12px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07))}.ca-export small{color:#64748B}
.ca-nota{font-size:12px;color:#64748B;margin:0}
.ca-fs{position:fixed;inset:0;z-index:2147483000;background:#08090D;display:grid;grid-template-rows:1fr auto;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom))}
.ca-fs-in{display:grid;place-items:center;min-height:0;overflow-y:auto}.ca-fs-in .ca-slide{max-width:760px}
.ca-fs-nav{display:flex;align-items:center;gap:12px;justify-content:center;padding-top:12px}.ca-fs-nav button{width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:transparent;color:#E2E8F0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.ca-fs-nav button:disabled{opacity:.35}.ca-fs-nav .ca-bar{max-width:280px}
@media (max-width:640px){.ca-grid{grid-template-columns:1fr}.ca-gloss dl{grid-template-columns:1fr}.ca-s-matrix{grid-template-columns:1fr}}
html[data-v427-tema=claro] .ca-root{color:#1E293B}
html[data-v427-tema=claro] .ca-root .ca-h,html[data-v427-tema=claro] .ca-tema,html[data-v427-tema=claro] .ca-flash-card,html[data-v427-tema=claro] .ca-gloss dt{color:#0F172A}
html[data-v427-tema=claro] .ca-kpi,html[data-v427-tema=claro] .ca-tema,html[data-v427-tema=claro] .ca-card,html[data-v427-tema=claro] .ca-flash-card{background:#fff;border-color:#E2E8F0}
html[data-v427-tema=claro] .ca-kpi b{color:#0F172A}html[data-v427-tema=claro] .ca-card p,html[data-v427-tema=claro] .ca-op{color:#334155}
html[data-v427-tema=claro] .ca-nivel button,html[data-v427-tema=claro] .ca-chips button,html[data-v427-tema=claro] .ca-abas button,html[data-v427-tema=claro] .ca-acoes button,html[data-v427-tema=claro] .ca-voltar{color:#334155;border-color:#CBD5E1}
html[data-v427-tema=claro] .ca-nivel button.on,html[data-v427-tema=claro] .ca-chips button.on,html[data-v427-tema=claro] .ca-abas button.on{color:#7A5C32;background:rgba(201,166,107,.18);border-color:#C9A66B}
html[data-v427-tema=claro] .ca-continuar{color:#0F172A}
@media print{.ca-acoes,.ca-abas,.ca-nivel,.ca-chips{display:none}}`;
(d.head||d.documentElement).appendChild(css);
w.CentralAprendizado=Object.freeze({versao:1116,esv:ESV_ID,progresso:prog,grava,_ui:UI,_exportar:exportar,_slides:slidesDe,_mapa:mapaSvg,
 kit:Object.freeze({esc,ic,mapaSvg,mapaInterativoHtml,barraSegmentada,ligarMapa,ligarSlides,abrirTela,slideHtml,cardCanvas,salvarCanvas,pngMapa,aureaTexto,modoToggle,repinta,FORMATOS,ativoKit,abrirRamoMapa:i=>MAP_UI.abertos.add(i)})});
})(window,document);
