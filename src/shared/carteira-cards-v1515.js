/* v1515 — Componente visual reutilizável dos cards da aba Carteira (Swing Trade, Opções, Carteira Brasil, Carteira EUA, FIIs, ETFs e Carteira Inteira).
 * Adaptação automática entre Tema Escuro (verde-petróleo profundo) e Tema Claro (identidade clara do Diário Trader) via variáveis CSS.
 * Não altera cálculos, estratégias, agentes de IA ou ações dos botões existentes. */
(function(root){
'use strict';

function E(s){
 return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

let __sparkId=0;

function sparklineSvg(series,isPos){
 const pts=Array.isArray(series)?series.map(Number).filter(Number.isFinite):[];
 if(pts.length<2)return '';
 const min=Math.min(...pts),max=Math.max(...pts),span=max-min||1;
 const W=96,H=34,padX=2,padY=4;
 const coords=pts.map((v,i)=>{
  const x=padX+(i/(pts.length-1))*(W-padX*2);
  const y=H-padY-((v-min)/span)*(H-padY*2);
  return [x.toFixed(1),y.toFixed(1)];
 });
 const line=coords.map(c=>c.join(',')).join(' ');
 const area=coords[0][0]+','+(H-1)+' '+line+' '+coords[coords.length-1][0]+','+(H-1);
 const cls=isPos?'pos':'neg';
 const gid='ccsp'+(++__sparkId);
 return '<div class="cc-spark '+cls+'" aria-hidden="true">'+
  '<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" width="'+W+'" height="'+H+'">'+
  '<defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1">'+
  '<stop offset="0%" stop-color="currentColor" stop-opacity="0.28"/>'+
  '<stop offset="100%" stop-color="currentColor" stop-opacity="0.01"/>'+
  '</linearGradient></defs>'+
  '<polygon points="'+area+'" fill="url(#'+gid+')"/>'+
  '<polyline points="'+line+'" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'+
  '</svg></div>';
}

function renderWhyBlock(texto,titulo='Por que foi escolhida?'){
 const raw=String(texto||'').trim();
 if(!raw)return '';
 const LIMIT=185;
 if(raw.length<=LIMIT){
  return '<div class="rtq-why cc-why"><div class="cc-why-hd"><b>'+E(titulo)+'</b></div><p class="cc-why-txt">'+E(raw)+'</p></div>';
 }
 const cut=raw.slice(0,LIMIT).replace(/\s+\S*$/,'');
 return '<div class="rtq-why cc-why"><div class="cc-why-hd"><b>'+E(titulo)+'</b></div>'+
  '<details class="cc-why-details"><summary class="cc-why-summary"><span class="cc-why-preview">'+E(cut)+'…</span><span class="cc-why-toggle">Ver completa</span></summary>'+
  '<p class="cc-why-full">'+E(raw)+'</p></details></div>';
}

function renderCard(cfg){
 const mod=cfg.modalidade||'mensal';
 const clsExtra=cfg.cardClass?(' '+cfg.cardClass):'';
 const styleAttr=cfg.cardStyle?(' style="'+E(cfg.cardStyle)+'"'):'';
 const isPos=cfg.isPos!==undefined?!!cfg.isPos:true;
 const pctCls=cfg.pctTone||(isPos?'pos':'neg');
 const sparkHtml=sparklineSvg(cfg.sparkline,isPos);
 const kpis=(Array.isArray(cfg.kpis)?cfg.kpis:[]).filter(k=>k&&k.label&&(k.value!==undefined||k.html!==undefined));
 const colsClass=kpis.length>=5?'cc-grid-5':kpis.length===4?'cc-grid-4':'cc-grid-3';

 const logoHtml=cfg.logoHtml
  ?'<div class="cc-logo-wrap">'+cfg.logoHtml+'</div>'
  :'<div class="cc-logo-wrap cc-logo-fallback"><span>'+E(String(cfg.ticker||'').slice(0,4))+'</span></div>';

 const rightBlock=
  '<div class="cc-right">'+
   (cfg.priceHtml!==undefined
    ?'<div class="cc-price"'+ (cfg.priceAttr||'') +'>'+cfg.priceHtml+'</div>'
    :(cfg.price?'<div class="cc-price"'+ (cfg.priceAttr||'') +'>'+E(cfg.price)+'</div>':''))+
   (cfg.pctLabel?'<span class="rtq-pill cc-pct-pill '+pctCls+' '+(pctCls==='pos'?'ativa':pctCls==='neg'?'stopada':'')+'"'+(cfg.pctAttr||'')+'>'+E(cfg.pctLabel)+'</span>':'')+
   (cfg.finRes?'<div class="cc-fin-res '+(cfg.finResTone||pctCls)+'">'+E(cfg.finRes)+'</div>':'')+
  '</div>';

 const headHtml=
  '<div class="cc-head">'+
   '<div class="cc-id">'+
    logoHtml+
    '<div class="cc-titles">'+
     '<div class="cc-title-row">'+
      (cfg.rank?'<span class="cc-rank">#'+E(cfg.rank)+'</span>':'')+
      '<strong class="cc-ticker">'+E(cfg.ticker||'')+'</strong>'+
      (cfg.categoryHtml||'')+
      (cfg.badgesHtml||'')+
     '</div>'+
     (cfg.company?'<div class="cc-company">'+E(cfg.company)+'</div>':'')+
     (cfg.sublineHtml?'<div class="cc-subline">'+cfg.sublineHtml+'</div>':(cfg.subline?'<div class="cc-subline">'+E(cfg.subline)+'</div>':''))+
    '</div>'+
   '</div>'+
   '<div class="cc-mid-right">'+sparkHtml+rightBlock+'</div>'+
  '</div>';

 const gridHtml=kpis.length
  ?'<div class="cc-div" role="separator"></div><div class="rtq-kv cc-grid '+colsClass+'">'+kpis.map(k=>{
   const valCls=k.tone==='pos'?' cc-val-pos':k.tone==='neg'?' cc-val-neg':k.tone==='accent'?' cc-val-acc':'';
   const valHtml=k.html!==undefined?k.html:E(k.value);
   return '<div class="cc-kpi"><span class="cc-kpi-lbl">'+E(k.label)+(k.labelHtml||'')+'</span><b class="cc-kpi-val'+valCls+'"'+(k.valAttr||'')+'>'+valHtml+'</b></div>';
  }).join('')+'</div>'
  :'';

 const extraHtml=cfg.extraHtml?('<div class="cc-extra">'+cfg.extraHtml+'</div>'):'';
 const whyHtml=cfg.whyText?renderWhyBlock(cfg.whyText,cfg.whyTitle||'Por que foi escolhida?'):'';
 const actsHtml=cfg.actionsHtml?('<div class="rtq-acts cc-acts">'+cfg.actionsHtml+'</div>'):'';

 return '<article class="rtq-card cc-card cc-mod-'+E(mod)+clsExtra+'"'+styleAttr+'>'+
  headHtml+gridHtml+extraHtml+whyHtml+actsHtml+
 '</article>';
}

function renderResumoCarteiraInteira(cfg){
 const classes=Array.isArray(cfg.classes)?cfg.classes:[];
 const expBr=Number(cfg.expBrPct)||0,expExt=Number(cfg.expExtPct)||0;
 const posicoes=Array.isArray(cfg.posicoes)?cfg.posicoes:[];
 return '<section class="cc-overview" aria-label="Resumo consolidado da Carteira Inteira">'+
  '<div class="cc-ov-head"><div><span class="cc-cat">CARTEIRA INTEIRA · CONSOLIDADO</span><h3>Painel Consolidado de Patrimônio</h3></div>'+
   (cfg.badge?'<span class="cc-pct-pill '+(cfg.resAcumPos!==false?'pos':'neg')+'">'+E(cfg.badge)+'</span>':'')+'</div>'+
  '<div class="cc-ov-kpis">'+
   '<div class="cc-kpi"><span class="cc-kpi-lbl">Patrimônio total</span><b class="cc-kpi-val">'+E(cfg.patrimonio||'—')+'</b></div>'+
   '<div class="cc-kpi"><span class="cc-kpi-lbl">Resultado acumulado</span><b class="cc-kpi-val '+(cfg.resAcumPos!==false?'cc-val-pos':'cc-val-neg')+'">'+E(cfg.resultadoAcum||'—')+'</b></div>'+
   '<div class="cc-kpi"><span class="cc-kpi-lbl">Resultado do dia</span><b class="cc-kpi-val '+(cfg.resDiaPos!==false?'cc-val-pos':'cc-val-neg')+'">'+E(cfg.resultadoDia||'—')+'</b></div>'+
   '<div class="cc-kpi"><span class="cc-kpi-lbl">Exposição BR / Exterior</span><b class="cc-kpi-val">'+E(expBr.toFixed(0)+'% BR · '+expExt.toFixed(0)+'% Ext.')+'</b></div>'+
  '</div>'+
  (classes.length?'<div class="cc-div"></div><div class="cc-dist-block"><span class="cc-kpi-lbl">Distribuição por classe de ativo</span><div class="cc-dist-bars">'+
   classes.map(c=>'<div class="cc-dist-item"><div class="cc-dist-row"><span>'+E(c.nome)+'</span><b>'+E(c.pctTxt)+'</b></div><div class="cc-dist-track"><i style="width:'+Math.max(2,Math.min(100,Number(c.pct)||0))+'%"></i></div></div>').join('')+
  '</div></div>':'')+
  (posicoes.length?'<div class="cc-div"></div><div class="cc-part-block"><span class="cc-kpi-lbl">Participação percentual por posição (Top '+posicoes.length+')</span><div class="cc-part-chips">'+
   posicoes.map(p=>'<span class="cc-part-chip"><b>'+E(p.ticker)+'</b> <small>'+E(p.classe)+'</small> <em>'+E(p.pesoTxt)+'</em></span>').join('')+
  '</div></div>':'')+
 '</section>';
}

const api={renderCard,renderWhyBlock,sparklineSvg,renderResumoCarteiraInteira};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.DiarioCarteiraCards=api;
})(typeof window!=='undefined'?window:globalThis);
