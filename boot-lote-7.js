/* Lote de boot (2 módulos) · SHA256 b671f84d9d6771638fe6028e4bbcc09f2447ff5c4b68de415b2e635c630220c3 */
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
})(typeof window!=='undefined'?window:globalThis);
;
/* === acoes-fortes-v529.js === */
/* Diário de Trader v529 — Alertas: liga/desliga e limite das ações da B3 com puxada forte. Só acrescenta. */
(function(root){
'use strict';
try{if(typeof NP!=='undefined'&&!NP._v529){NP._v529=1;NP.on=NP.on||{};if(NP.on.acs===undefined)NP.on.acs=true;alSave();setTimeout(()=>{try{alPush()}catch(e){}},7000)}}catch(e){}
try{const ant=alAbHtml;alAbHtml=function(e){const L=(typeof NP!=='undefined'&&NP.movLim&&NP.movLim.ACOES)||5;return ant.apply(this,arguments)+`${e('acs','Ações da B3 com puxada forte, com o motivo')}<div class="sm mut" style="margin-bottom:6px">Qualquer ação com mais de R$ 30 mi negociados. As que você opera avisam a partir de 3%.</div><div class="v518-lim"><label>Ações<span><input type="number" inputmode="decimal" step="0.5" min="1" max="20" data-v529lim value="${L}">%</span></label></div>`}}catch(e){}
root.document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('[data-v529lim]');if(!i)return;const v=parseFloat(String(i.value).replace(',','.'));try{NP.movLim=NP.movLim||{};if(isFinite(v)&&v>0&&v!==5)NP.movLim.ACOES=v;else delete NP.movLim.ACOES;alSave();alPush()}catch(er){}},true);
})(typeof window!=='undefined'?window:globalThis);
;
