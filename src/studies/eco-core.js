/* v657 · Laboratório de Economia, apenas Estudos. */
;(function(){
'use strict';
const L=window.EconomiaLab=window.EconomiaLab||{views:{},events:{},state:{}};
const S=L.state;Object.assign(S,{tool:'mon',meta:3,infl:4.5,neutro:2.5,hiato:0,fiscal:0,selic:0,externo:0,x:'IBOV',y:'PETR4',periodo:252,disc:'macro',topico:'Regra de Taylor',qidx:0,resp:null,questoes:null,loading:false,erro:'',evento:0,series:{},busca:false,erroSerie:''});
L.esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','&#39;':'&#39;'}[c]||({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
L.f=(v,n=2)=>Number.isFinite(v)?v.toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
L.s=(v,n=2)=>(v>0?'+':'')+L.f(v,n);
L.card=(t,b)=>'<section class="eco-card"><h3>'+t+'</h3>'+b+'</section>';
L.kpi=(t,v)=>'<div class="eco-kpi"><small>'+t+'</small><b>'+v+'</b></div>';
L.note=v=>'<p class="eco-note">'+v+'</p>';
L.slider=(id,t,min,max,step,u)=>'<label class="eco-slider"><span>'+t+' <output data-eco-out="'+id+'">'+L.f(S[id],1)+u+'</output></span><input data-eco-range="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+S[id]+'"></label>';
L.label=(s)=>L.esc(s).slice(0,900);
const tabList=[['mon','Política monetária'],['mf','IS–LM–BP'],['eco','Econometria'],['quiz','Questões & ANPEC'],['tempo','Brasil pós-Real'],['ficha','Fichamentos'],['micro','Microeconomia'],['flash','Flashcards'],['series','Séries BCB / IBGE'],['revisao','Resumo de prova'],['port','Markowitz & Sharpe'],['real','Juro real & NTN-B'],['back','Backtester técnico'],['abnt','TCC & ABNT']];
function tabeco(){return '<nav class="eco-nav" aria-label="Ferramentas de economia">'+tabList.map(([id,n])=>'<button type="button" data-eco-tool="'+id+'" class="'+(S.tool===id?'on':'')+'">'+n+'</button>').join('')+'</nav>';}
function corpo(){return typeof L.views[S.tool]==='function'?L.views[S.tool]():'<p>Ferramenta indisponível.</p>';}
/* v1840: antes de redesenhar, guarda o que está nos campos da ficha; sem isso o texto digitado podia sumir. */
L.guardaCampos=()=>{const t=document.querySelector('#eco-body [data-uni-title]'),x=document.querySelector('#eco-body [data-uni-text]');if(t)S.uniTitle=t.value.slice(0,160);if(x)S.uniText=x.value.slice(0,60000);};
L.paint=()=>{if(typeof tab==='undefined'||tab!=='estudos'||typeof ESV==='undefined'||ESV!=='eco')return;const e=document.getElementById('eco-body');if(!e)return;L.guardaCampos();document.querySelectorAll('.eco-nav [data-eco-tool]').forEach(btn=>btn.classList.toggle('on',btn.dataset.ecoTool===S.tool));const at=document.activeElement,q=at&&e.contains(at)?(at.hasAttribute('data-uni-text')?'[data-uni-text]':at.hasAttribute('data-uni-title')?'[data-uni-title]':''):'',pos=q?[at.selectionStart,at.selectionEnd]:null;e.innerHTML=corpo();
 if(q){const n=e.querySelector(q);if(n){n.focus({preventScroll:true});n.setSelectionRange(pos[0],pos[1]);}}};
function viewEco(){
L.guardaCampos();
return '<h1>Estudos</h1><div class="eco-root"><header class="eco-head"><small>CIÊNCIAS ECONÔMICAS · FERRAMENTAS DIDÁTICAS</small><h2>Laboratório de Economia</h2><p>Quatorze ferramentas acadêmicas, sem alterações nas suas operações ou no banco de dados.</p></header>'+
'<div class="eco-storage"><span>Histórico guardado somente neste navegador</span><button type="button" data-eco-btn="uniExport">Exportar JSON</button><label>Importar JSON<input type="file" data-eco-history accept="application/json,.json"></label></div>'+
tabeco()+'<div id="eco-body" class="eco-body">'+corpo()+'</div></div>';
}
const original=typeof vEstudos==='function'?vEstudos:null;
if(!original)return;
// A barra de Biblioteca já é renderizada na shell principal de Estudos (v596).
// Não recriar seg/nav legado nem colocar botão ou banner no meio dos livros.
vEstudos=function(){
 return typeof ESV!=='undefined'&&ESV==='eco'?viewEco():original.apply(this,arguments);
};
document.addEventListener('click',async e=>{
 const t=e.target.closest&&e.target.closest('[data-eco-tool],[data-eco-btn]');
 if(!t)return;
 if(typeof tab==='undefined'||tab!=='estudos'||ESV!=='eco')return;
 if(t.hasAttribute('data-eco-tool')){
  S.tool=t.dataset.ecoTool;L.paint();
  const action=L.events.enter&&L.events.enter[S.tool];if(action)action();return;
 }
 if(t.hasAttribute('data-eco-btn')){
  const fn=L.events[t.dataset.ecoBtn];if(typeof fn==='function')await fn(t);return;
 }
},true);
document.addEventListener('input',e=>{
 if(typeof ESV==='undefined'||ESV!=='eco')return;
 const el=e.target.closest&&e.target.closest('[data-eco-range]');if(!el)return;
 const id=el.dataset.ecoRange;if(!(id in S))return;
 S[id]=+el.value;
 const out=document.querySelector('[data-eco-out="'+id+'"]');
 if(out)out.textContent=L.f(S[id],1)+(id==='fiscal'?'':id==='hiato'||id==='selic'||id==='externo'?' pp':'%');
 // Mantém o elemento <input> montado enquanto é arrastado; troca somente os resultados.
 const raiz=document.getElementById('eco-body');if(!raiz)return;
 const painel=el.closest('.eco-card'),modelo=document.createElement('template');modelo.innerHTML=corpo();
 const atuais=[...raiz.children],novos=[...modelo.content.children];
 atuais.forEach((n,i)=>{if(n!==painel&&novos[i])n.replaceWith(novos[i]);});
});
document.addEventListener('change',e=>{
 if(typeof ESV==='undefined'||ESV!=='eco')return;
 const el=e.target;const chave=el.dataset.ecoSelect;
 if(chave&&L.events.change)L.events.change(chave,el.value);
});
})();
