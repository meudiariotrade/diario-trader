/* v1269 — Alerta de confluência no Início.
 * Acompanha os ativos da carteira que têm par (ações com ADR, ações dos EUA) e os futuros que você operou
 * nos últimos 90 dias. O cálculo é o mesmo da ficha do ativo (motor central + candles diários da Cloudflare),
 * feito no aparelho e guardado por 6 h. Sem polling: só recalcula quando o Início é desenhado e o cache venceu. */
;(function(w,d){
'use strict';
if(!d||w.DiarioConfluenciaInicio)return;
const KEY='dt-confluencia-inicio-v1269',TTL=6*3600e3,MAX=8;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let rodando=null,aviso=null;
function ler(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}}
function gravar(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}}
/* Lista acompanhada: carteira com par + futuros operados (90 dias). */
function lista(){
 const F=w.DiarioFicha,out=[];if(!F?.temPar)return out;
 const add=t=>{t=String(t||'').toUpperCase().replace(/\.SA$/,'').trim();if(!t)return;const k=F.futuro?.(t)||t;if(!out.includes(k)&&F.temPar(k))out.push(k)};
 try{(w.pfCalc?.().pos||[]).sort((a,b)=>(b.v||0)-(a.v||0)).forEach(p=>add(p.tk))}catch{}
 try{const lim=Date.now()-90*864e5;(typeof S!=='undefined'&&Array.isArray(S.trades)?S.trades:[]).forEach(t=>{const dt=Date.parse(String(t.dtx||t.dt||'').slice(0,10));if(dt>=lim&&F.futuro?.(t.ativo))add(t.ativo)})}catch{}
 return out.slice(0,MAX);
}
function sinalDe(r){
 if(!r?.valido)return null;
 if(r.tipo==='confluencia')return {sinal:r.sinal,leitura:r.leitura,par:r.parNome||r.parTicker};
 const s=r.b3?.emSuporte&&r.ny?.emSuporte?'suporte_confirmado':r.b3?.emSuporte?'suporte_sozinho':'neutro';
 return {sinal:s,leitura:r.leitura,par:r.adrTicker};
}
/* Dispara o cálculo se o cache venceu ou a lista mudou; ao terminar chama onPronto (redesenho síncrono do card). */
function atualizar(onPronto){
 if(onPronto)aviso=onPronto;
 const L=lista(),c=ler(),chave=L.join(',');
 if(!L.length||rodando||(c&&c.chave===chave&&Date.now()-c.em<TTL))return;
 const ctrl=new AbortController();
 rodando=(async()=>{
  const itens=[];
  for(const tk of L){
   if(ctrl.signal.aborted)break;
   try{const r=await w.DiarioFicha.confluenciaDe(tk,ctrl.signal);const s=sinalDe(r);if(s)itens.push({tk,...s})}catch{}
  }
  gravar({em:Date.now(),chave,itens});
 })().finally(()=>{rodando=null;w.removeEventListener('diario:render',sair);if(!ctrl.signal.aborted){try{aviso?.()}catch{}}});
 /* Sair do Início cancela o que estiver em andamento. */
 const sair=()=>{if(d.body?.dataset?.v4route&&d.body.dataset.v4route!=='home'){ctrl.abort();w.removeEventListener('diario:render',sair)}};
 w.addEventListener('diario:render',sair);
}
function html(){
 const c=ler();if(!c||!Array.isArray(c.itens))return '';
 const ok=c.itens.filter(x=>x.sinal==='suporte_confirmado'||x.sinal==='resistencia_confirmada');
 if(!ok.length)return '';
 const hora=new Date(c.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 return '<header><h2>Confluência nos seus ativos</h2><span class="ui-badge">diário · '+E(hora)+'</span></header>'+
  '<ul class="i1269-lista">'+ok.map(x=>'<li><button type="button" class="i1269-it" data-fa-abrir="'+E(x.tk)+'"><b>'+E(x.tk)+'</b><span class="i1269-tag '+(x.sinal==='suporte_confirmado'?'s':'r')+'">'+(x.sinal==='suporte_confirmado'?'Suporte confirmado':'Resistência confirmada')+'</span><small>'+E(x.leitura)+'</small></button></li>').join('')+'</ul>'+
  '<p class="mut sm">Mesmo cálculo da ficha do ativo (suporte/resistência com 2+ toques, par de outro mercado no nível que confirma). Toque para abrir a ficha com o histórico e a amostra. Não é recomendação.</p>';
}
const css=d.createElement('style');css.textContent=
 '.i1269-lista{list-style:none;margin:0;padding:0;display:grid;gap:6px}'+
 '.i1269-it{width:100%;display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:center;text-align:left;min-height:44px;padding:10px 12px;border-radius:12px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.06));background:var(--lg-l2,rgba(255,255,255,.035));color:inherit;font:inherit;cursor:pointer}'+
 '.i1269-it b{font-variant-numeric:tabular-nums;white-space:nowrap}.i1269-it small{grid-column:1/-1;color:#94A3B8;font-size:12px;line-height:1.35}'+
 '.i1269-tag{justify-self:start;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap}.i1269-tag.s{background:rgba(16,185,129,.14);color:#10B981}.i1269-tag.r{background:rgba(239,68,68,.14);color:#EF4444}';
d.head.appendChild(css);
w.DiarioConfluenciaInicio=Object.freeze({atualizar,html,lista,_ler:ler});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
