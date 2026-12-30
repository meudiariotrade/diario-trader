/* v1434: o risco agora vem do motor único DiarioRiscoCarteira (câmbio, vol, CVaR, drawdown, sensibilidade, liquidez, crises reais).
 * v868 — Início: abertura do dia (mapa de calor da carteira, maiores altas/baixas, referências)
 * e risco da carteira (concentração, setores, correlação e perda provável em um dia).
 * Lê preços já na memória do app (TRM.melhorPx). Correlação e perda provável só com toque em "Calcular",
 * usando candles diários servidos pela Cloudflare; cálculo no aparelho. Nenhuma consulta ao Supabase. */
;(function(w,d){
'use strict';
if(!d)return;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=(v,c=2)=>v==null||!Number.isFinite(+v)?'—':(+v).toLocaleString('pt-BR',{minimumFractionDigits:c,maximumFractionDigits:c});
const P=(v,c=1)=>v==null||!Number.isFinite(+v)?'—':((v>0?'+':'')+N(v,c))+'%';
const ehBR=tk=>/^[A-Z]{4}\d{1,2}$/.test(tk);
const RC=()=>w.DiarioRiscoCarteira;/* v1434: motor único de risco (src/portfolio/risco-carteira.js) */
let risco=null,calculando=false,riscoIdentidade=null,estresse=null,estressando=false,ctrl=null;
const riscoKey=()=>JSON.stringify([typeof SESS!=='undefined'?SESS?.uid||'local':'local',pos().map(p=>[p.tk,p.mk,p.v]).sort()]);
function riscoConselho(){return risco&&!risco.erro&&riscoIdentidade===riscoKey()&&Date.now()-risco.em<86400000?{pares:risco.pares,n:risco.n,amostra:risco.amostra,ate:risco.ate,base:risco.base,coberturaPct:risco.coberturaPct,volCarteiraAnualPct:risco.volCarteira,perdaProvavel1dPct:risco.var95Pct,perdaMediaPioresDiasPct:risco.cvar95Pct,maiorQuedaPct:risco.drawdown?.pct,dolarPct:risco.usdPct,maisPesamNoRisco:(risco.ativos||[]).slice().sort((x,y)=>(y.pesoRisco??0)-(x.pesoRisco??0)).slice(0,5).map(x=>[x.tk,x.pesoValor,x.pesoRisco]),sensibilidade:(risco.sens||[]).filter(x=>!x.erro).map(x=>[x.nome,x.beta,x.r2,x.fraca?'fraca':'ok']),alertas:(risco.alertas||[]).map(x=>x.texto).slice(0,6)}:null;}
// v1652: TRM.melhorPx já devolve o preço único (DiarioPreco) para ações; sem TRM, o próprio DiarioPreco.
const px=tk=>{try{const q=w.TRM?.melhorPx?.(tk);if(q&&q.px>0)return q}catch{}try{const q=w.DiarioPreco?.get?.(tk);return q&&q.px>0?q:null}catch{return null}};
function pos(){try{return (w.pfCalc?.().pos||[]).filter(p=>+p.q>0&&+p.v>0).map(p=>({tk:String(p.tk||'').toUpperCase().replace(/\.SA$/,''),v:+p.v,peso:+p.peso||0,setor:p.setor||'Sem setor',mk:p.mk,cl:p.cl,moeda:p.moeda,q:+p.q}))}catch{return []}}
const cor=pct=>pct<=50?'#10B981':pct<=80?'#F59E0B':'#EF4444';
function calor(L){
 if(!L.length)return '<p class="pc-mut">Cadastre posições na Carteira para ver o mapa.</p>';
 const tot=L.reduce((s,p)=>s+p.v,0)||1;
 return '<div class="pc-heat">'+L.slice().sort((a,b)=>b.v-a.v).slice(0,16).map(p=>{const q=px(p.tk),d1=q?.d1;const a=Math.min(1,Math.abs(d1||0)/3);
  const bg=d1==null?'#181C28':d1>=0?'rgba(16,185,129,'+(.18+a*.6)+')':'rgba(239,68,68,'+(.18+a*.6)+')';
  return '<button type="button" class="pc-tile" data-fa-abrir="'+E(p.tk)+'" style="flex:'+Math.max(1,p.v/tot*100).toFixed(1)+' 1 '+Math.max(64,p.v/tot*600).toFixed(0)+'px;background:'+bg+'"><b>'+E(p.tk)+'</b><span>'+(d1==null?'sem preço':P(d1,2))+'</span></button>'}).join('')+'</div>';
}
function movers(L){
 // v1805: sem posição na Carteira não há "sua carteira" para listar; alta só com % positivo e baixa só com % negativo.
 if(!L.length)return '';
 let obs=[];try{obs=JSON.parse(localStorage.getItem('dt-observar-v847')||'[]')}catch{}
 const tks=[...new Set([...L.map(p=>p.tk),...obs,...(()=>{try{return w.TRM?.TS?.().mon||[]}catch{return []}})()].map(x=>String(x).toUpperCase()))];
 const q=tks.map(tk=>({tk,q:px(tk)})).filter(x=>x.q&&Number.isFinite(x.q.d1)).sort((a,b)=>b.q.d1-a.q.d1);
 if(q.length<2)return '';
 const altas=q.filter(x=>x.q.d1>0).slice(0,3),baixas=q.filter(x=>x.q.d1<0).slice(-3).reverse();
 if(!altas.length&&!baixas.length)return '';
 const li=x=>'<li><button type="button" data-fa-abrir="'+E(x.tk)+'"><span>'+E(x.tk)+'</span><b class="'+(x.q.d1>=0?'pc-pos':'pc-neg')+'">'+P(x.q.d1,2)+'</b></button></li>';
 const lista=(t,a,vazio)=>'<div><small>'+t+'</small>'+(a.length?'<ul>'+a.map(li).join('')+'</ul>':'<p class="pc-mut">'+vazio+'</p>')+'</div>';
 return '<div class="pc-mov">'+lista('Maiores altas',altas,'Nenhuma em alta agora.')+lista('Maiores baixas',baixas,'Nenhuma em queda agora.')+'</div>';
}
function refs(){
 const L=[['IBOV','Ibovespa'],['USDBRL','Dólar'],['WIN','Mini índice'],['WDO','Mini dólar'],['SPX','S&P 500']].map(([k,n])=>({n,q:px(k)})).filter(x=>x.q);
 return L.length?'<div class="pc-refs">'+L.map(x=>'<span>'+E(x.n)+' <b>'+N(x.q.px,x.q.px>1000?0:2)+'</b> <i class="'+((x.q.d1||0)>=0?'pc-pos':'pc-neg')+'">'+P(x.q.d1,2)+'</i></span>').join('')+'</div>':'';
}
function concentracao(L){
 if(!L.length)return '';
 const s=L.slice().sort((a,b)=>b.peso-a.peso),top=s[0],top3=s.slice(0,3).reduce((a,p)=>a+p.peso,0);
 const setores={};for(const p of L)setores[p.setor]=(setores[p.setor]||0)+p.peso;
 const st=Object.entries(setores).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const barra=(l,v,ref)=>{const pct=Math.min(100,v/ref*100);return '<div class="pc-bar"><span>'+E(l)+'</span><i><em style="width:'+pct.toFixed(0)+'%;background:'+cor(pct)+'"></em></i><b>'+N(v,1)+'%</b></div>'};
 return barra('Maior posição ('+top.tk+')',top.peso,25)+barra('3 maiores juntas',top3,60)+'<small class="pc-mut">Barras em relação a limites prudentes: 25% numa ação, 60% nas três maiores, 40% num setor.</small>'+
  '<div class="pc-set">'+st.map(([k,v])=>barra(k,v,40)).join('')+'</div>'+distribuicao(L);
}
/* v1434: país e moeda da exposição econômica (BDR conta como dólar, mesmo cotado em reais) */
function distribuicao(L){
 const ex=RC()?.exposicao?.(L);if(!ex||!ex.n)return '';
 const linha=(l,v)=>'<div class="pc-bar"><span>'+E(l)+'</span><i><em style="width:'+Math.min(100,v).toFixed(0)+'%;background:#64748B"></em></i><b>'+N(v,1)+'%</b></div>';
 return '<div class="pc-set"><small class="pc-mut">Por país</small>'+ex.porPais.slice(0,5).map(([k,v])=>linha(k,v)).join('')+'<small class="pc-mut">Por moeda (exposição econômica: BDR conta como dólar)</small>'+ex.porMoeda.map(([k,v])=>linha(k==='USD'?'Dólar (USD)':'Real (BRL)',v)).join('')+'</div>';
}
const dataBR=x=>x?String(x).split('-').reverse().join('/'):'—';
const RS=v=>v==null||!Number.isFinite(+v)?'—':'R$ '+N(v,0);
function sensTexto(x){
 if(x.erro)return E(x.nome)+': '+E(x.erro)+'.';
 const b=x.beta,dir=b>=0?'subir':'cair';
 return E(x.nome)+': '+(x.fraca?'relação fraca, a carteira não segue esse fator de forma consistente':'a carteira costuma '+dir+' '+N(Math.abs(b),2)+'% '+E(x.leitura))+' (R² '+N(x.r2,2)+', '+x.n+' pregões).';
}
function riscoHtml(){
 if(riscoIdentidade!==riscoKey()){risco=null;estresse=null}
 if(calculando)return '<p class="pc-mut">Calculando com candles diários…</p>';
 if(!RC())return '<p class="pc-mut">O cálculo de risco ainda está carregando. Tente de novo em instantes.</p>';
 if(!risco)return '<button type="button" class="pc-btn" data-pc-risco="1">Calcular risco da carteira</button><p class="pc-mut">Usa 1 ano de fechamentos diários das suas 15 maiores posições. Ativos em dólar entram convertidos pelo câmbio de cada dia.</p>';
 if(risco.erro)return '<p class="pc-mut">'+E(risco.erro)+'</p><button type="button" class="pc-btn" data-pc-risco="1">Tentar de novo</button>';
 const r=risco,alertas=[...(r.exposicao?.alertas||[]),...(r.alertas||[]),...(r.mudancas||[])];
 const fora=[[r.semSerie,'sem histórico de preço (renda fixa ou fora da cobertura)'],[r.curtas,'histórico curto'],[r.semCambio,'sem câmbio agora']].filter(([l])=>l&&l.length).map(([l,t])=>E(l.slice(0,6).join(', '))+(l.length>6?' e mais '+(l.length-6):'')+' ('+t+')');
 const top=(r.ativos||[]).slice().sort((a,b)=>(b.pesoRisco??0)-(a.pesoRisco??0)).slice(0,5);
 const liq=(r.liquidez||[]).filter(x=>Number.isFinite(x.dias)).slice(0,3);
 return '<div class="pc-kvs">'+
   '<div><span>Perda provável em 1 dia (95%)</span><b class="pc-neg">'+RS(r.var95)+'</b><small>'+N(r.var95Pct,2)+'% do valor calculado</small></div>'+
   '<div><span>Perda média nos 5% piores dias</span><b class="pc-neg">'+RS(r.cvar95)+'</b><small>'+N(r.cvar95Pct,2)+'%</small></div>'+
   '<div><span>Oscilação anual (volatilidade)</span><b>'+N(r.volCarteira,1)+'%</b><small>'+(r.diversificacaoPct!=null?'diversificação reduz '+N(r.diversificacaoPct,0)+'% do risco somado':'')+'</small></div>'+
   '<div><span>Maior queda no período</span><b class="pc-neg">'+N(r.drawdown?.pct,1)+'%</b><small>'+dataBR(r.drawdown?.pico)+' a '+dataBR(r.drawdown?.vale)+'</small></div></div>'+
  (alertas.length?'<ul class="pc-alertas">'+alertas.slice(0,6).map(x=>'<li class="pc-al-'+E(x.nivel)+'">'+E(x.texto)+'</li>').join('')+'</ul>':'<small class="pc-mut">Nenhum alerta de risco com os limites atuais.</small>')+
  (r.raioX?'<h4 class="pc-h4">Raio-X contra o Ibovespa</h4>'+(w.DiarioRaioX?.htmlCarteira(r.raioX)||''):'')+
  '<h4 class="pc-h4">Quem mais pesa no risco</h4>'+top.map(x=>'<div class="pc-bar"><span>'+E(x.tk)+'</span><i><em style="width:'+Math.max(0,Math.min(100,x.pesoRisco||0)).toFixed(0)+'%;background:'+((x.pesoRisco??0)-(x.pesoValor??0)>=10?'#EF4444':'#F59E0B')+'"></em></i><b>'+N(x.pesoRisco,1)+'%</b></div>').join('')+
  '<small class="pc-mut">Fatia de cada ativo no risco da carteira, comparada à fatia no valor ('+top.map(x=>E(x.tk)+' '+N(x.pesoValor,1)+'% do valor').join(' · ')+').</small>'+
  (r.pares.length?'<small class="pc-mut">Andam muito juntos (correlação ≥ 0,7): '+r.pares.slice(0,4).map(p=>E(p[0])+' e '+E(p[1])+' ('+N(p[2],2)+')').join(' · ')+'</small>':'<small class="pc-mut">Nenhum par com correlação alta entre as posições calculadas.</small>')+
  '<h4 class="pc-h4">Sensibilidade a dólar, juros e inflação</h4>'+(r.sens||[]).map(x=>'<small class="pc-mut">'+sensTexto(x)+'</small>').join('')+
  (liq.length?'<h4 class="pc-h4">Liquidez</h4>'+liq.map(x=>'<small class="pc-mut">'+E(x.tk)+': cerca de '+N(x.dias,1)+' pregões para zerar usando 20% do volume médio de '+RS(x.volumeMedioBRL)+' por dia.</small>').join(''):'')+
  '<small class="pc-mut pc-fonte">Base: '+r.amostra+' pregões, de '+dataBR(r.de)+' a '+dataBR(r.ate)+'. Cobre '+N(r.coberturaPct,1)+'% do valor da carteira ('+r.n+' ativos).'+(fora.length?' Fora do cálculo: '+fora.join('; ')+'.':'')+' '+E(r.base)+' Perda provável: em 95% dos dias do período, a carteira de hoje teria perdido menos que isso. Não é garantia.</small>'+
  '<div data-pc-estresse-box>'+estresseHtml()+'</div>';
}
function estresseHtml(){
 if(estressando)return '<p class="pc-mut">Buscando os preços das crises…</p>';
 if(!estresse)return '<button type="button" class="pc-btn" data-pc-estresse="1">Testar crises reais</button><p class="pc-mut">Aplica à carteira de hoje a queda que cada ativo teve de verdade em 2008, no Joesley Day, na Covid e no estresse de juros do fim de 2024.</p>';
 if(estresse.erro)return '<p class="pc-mut">'+E(estresse.erro)+'</p><button type="button" class="pc-btn" data-pc-estresse="1">Tentar de novo</button>';
 return '<h4 class="pc-h4">Crises reais com a carteira de hoje</h4>'+estresse.cenarios.map(c=>'<div class="pc-crise"><span>'+E(c.nome)+'</span>'+(c.pct==null?'<b class="pc-mut">sem preço histórico dos seus ativos</b>':'<b class="'+(c.pct<0?'pc-neg':'pc-pos')+'">'+P(c.pct,1)+' ('+RS(c.valor)+')</b>')+'<small>'+(c.ibovPct!=null?'Ibovespa '+P(c.ibovPct,1)+' · ':'')+'cobre '+N(c.coberturaPct,0)+'% do valor'+(c.itens.length?' · pior: '+E(c.itens[0].tk)+' '+P(c.itens[0].pct,1):'')+'</small></div>').join('')+
  '<small class="pc-mut">Preços reais de fechamento (Yahoo Finance via Cloudflare). Só entram ativos que já tinham preço na época; os demais ficam de fora, sem estimativa. O valor em reais vale para a parte coberta.</small>';
}
async function calcularRisco(){
 const identidade=riscoKey();riscoIdentidade=identidade;
 if(!RC()){risco={erro:'O cálculo de risco ainda está carregando. Tente de novo em instantes.'};return}
 ctrl?.abort();ctrl=new AbortController();const sig=ctrl.signal;
 const r=await RC().calcular(pos(),{signal:sig});
 if(sig.aborted||identidade!==riscoKey())return;
 risco=r.erro&&!r.semSerie&&!r.curtas?{erro:r.erro}:r;
}
async function testarEstresse(){
 const identidade=riscoKey();
 ctrl?.abort();ctrl=new AbortController();const sig=ctrl.signal;
 const r=await RC().testarCrises(pos(),{signal:sig});
 if(sig.aborted||identidade!==riscoKey())return;
 estresse=r.cenarios.every(c=>c.pct==null)?{erro:'Não consegui os preços históricos agora. Tente de novo em instantes.'}:r;
}
function html(){
 const L=pos(),h=new Date().getHours();
 return '<header><h2>'+(h<10?'Abertura do dia':'Sua carteira hoje')+'</h2><span class="ui-badge">toque num ativo para a ficha</span></header>'+refs()+(w.DiarioCentralUI?.htmlPainel?.()||'')/* v1446: resumo executivo do cérebro central */+calor(L)+movers(L)+
  (L.length?'<h3 class="pc-h3">Risco da carteira</h3>'+concentracao(L)+'<div data-pc-risco-box>'+riscoHtml()+'</div>'+(w.DiarioCentralUI?.htmlPrecedentes?.(L.slice().sort((a,b)=>b.v-a.v).map(p=>p.tk).slice(0,10),{modulo:'carteira',titulo:'Já aconteceu antes? (sua carteira)',vazio:'Nenhum ativo da sua carteira foi investigado na Máquina do Tempo ainda.'})||''):'')+(w.DiarioCvmCarteira?.html?.(L)||'')+(w.DiarioTeses?.htmlInicio?.()||'')+(w.DiarioRadarEventos?.htmlInicio?.({excluir:L.map(p=>p.tk)})||'');/* v1308: comunicados da CVM · v1437: teses que pedem nova avaliação */
}
/* v1308: o Início é redesenhado sem evento (laço inicial do layout troca o conteúdo do .v4-panel); vigia só os filhos diretos do painel. */
const vigiados=new WeakSet();
function vigiar(alvo){if(vigiados.has(alvo))return;vigiados.add(alvo);new MutationObserver(()=>{if(typeof tab!=='undefined'&&tab==='home'&&alvo.isConnected&&!d.getElementById('pc868'))montar()}).observe(alvo,{childList:true})}
function montar(){
 try{if(typeof tab==='undefined'||tab!=='home')return;const alvo=d.querySelector('#app .v829-home .v829-split>.ui-main');if(!alvo)return;
  let el=d.getElementById('pc868');if(!el){el=d.createElement('section');el.id='pc868';el.className='ui-card pc868';alvo.insertBefore(el,alvo.firstChild?.nextSibling||null)}
  vigiar(alvo.closest('.v4-panel')||alvo);
  el.innerHTML=html();
 }catch{}
}
d.addEventListener('click',e=>{const b=e.target.closest?.('[data-pc-risco]');if(!b)return;e.preventDefault();if(calculando)return;calculando=true;risco=null;
 const box=()=>d.querySelector('[data-pc-risco-box]');if(box())box().innerHTML=riscoHtml();
 calcularRisco().catch(()=>{risco={erro:'Falha ao calcular agora.'}}).finally(()=>{calculando=false;if(box())box().innerHTML=riscoHtml()})});
d.addEventListener('click',e=>{const b=e.target.closest?.('[data-pc-estresse]');if(!b||!RC())return;e.preventDefault();if(estressando)return;estressando=true;estresse=null;
 const box=()=>d.querySelector('[data-pc-estresse-box]');if(box())box().innerHTML=estresseHtml();
 testarEstresse().catch(()=>{estresse={erro:'Falha ao buscar as crises agora.'}}).finally(()=>{estressando=false;if(box())box().innerHTML=estresseHtml()})});
const agenda=()=>{if(typeof tab!=='undefined'&&tab!=='home'&&ctrl){ctrl.abort();ctrl=null}setTimeout(montar,350);setTimeout(montar,1500)};
w.addEventListener('diario:render',agenda);d.addEventListener('diario:render',agenda);
// O Início é redesenhado pelo painel de sessão sem evento: recoloca se o cartão sumir (só observa a raiz do app).
let obsT=0;new MutationObserver(()=>{if(typeof tab!=='undefined'&&tab==='home'&&!d.getElementById('pc868')){clearTimeout(obsT);obsT=setTimeout(montar,200)}}).observe(d.getElementById('app')||d.body,{childList:true,subtree:false});
const css=d.createElement('style');css.textContent=`
.pc868{font-variant-numeric:tabular-nums}.pc868 header{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.pc868 h2{margin:0;font-size:16px}
.pc-h3{font-size:13px;margin:14px 0 6px;color:var(--ui-tx-2,#E2E8F0)}
.pc-refs{display:flex;flex-wrap:wrap;gap:6px 14px;margin:8px 0;font-size:13px;color:#64748B}.pc-refs b{color:var(--ui-tx-1,#fff)}.pc-refs i{font-style:normal}
.pc-heat{display:flex;flex-wrap:wrap;gap:3px;margin:8px 0}.pc868 .pc-tile{min-height:52px;padding:6px;border-radius:4px;border:0;color:#fff;text-align:left;display:flex;flex-direction:column;justify-content:space-between;min-width:0}.pc-tile b{font-size:13px;white-space:nowrap}.pc-tile span{font-size:12px}
.pc-mov{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:6px 0}.pc-mov small{color:#64748B}.pc-mov ul{list-style:none;margin:4px 0 0;padding:0}.pc868 .pc-mov button{width:100%;display:flex;justify-content:space-between;min-height:40px;background:transparent;border:0;border-bottom:1px solid #1E232E;color:inherit;padding:4px 0}
.pc-pos{color:#10B981}.pc-neg{color:#EF4444}.pc-mut{display:block;color:#64748B;font-size:12px;margin:6px 0}
.pc-bar{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto;gap:8px;align-items:center;font-size:13px;margin:4px 0}.pc-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pc-bar i{height:6px;background:#181C28;border-radius:3px;overflow:hidden}.pc-bar em{display:block;height:100%}.pc-bar b{text-align:right;min-width:52px}
.pc-set{margin-top:6px}.pc-kvs{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:8px 0}.pc-kvs span{display:block;color:#64748B;font-size:12px}.pc-kvs b{font-size:16px}.pc-kvs small{display:block;color:#64748B;font-size:11px}
.pc-h4{font-size:12px;margin:12px 0 4px;color:var(--ui-tx-2,#E2E8F0)}.pc-alertas{list-style:none;margin:8px 0;padding:0;font-size:13px}.pc-alertas li{padding:6px 8px;border-left:3px solid #64748B;margin:4px 0;background:#11141C}.pc-alertas .pc-al-alto{border-color:#EF4444}.pc-alertas .pc-al-medio{border-color:#F59E0B}
.pc-crise{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;font-size:13px;padding:6px 0;border-bottom:1px solid #1E232E}.pc-crise small{grid-column:1/-1;color:#64748B;font-size:11px}
.pc868 .pc-btn{min-height:44px;padding:8px 14px;border-radius:4px;border:1px solid #F59E0B;background:transparent;color:#F59E0B;margin-top:8px}`;
d.head.appendChild(css);
w.DiarioPainelCarteira=Object.freeze({montar,riscoConselho});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
