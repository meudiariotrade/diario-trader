/* v1166 — identidade visual exclusiva da Central de Estudos. Sem efeitos contínuos ou dependências externas. */
;(function(w,d){
 'use strict';
 const palette=Object.freeze({bg:'#10151f',panel:'#161e2b',line:'#2c3644',gold:'#d5ad61',text:'#e2e8f0',heading:'#f8fafc',muted:'#94a3b8'});
 function repor(root,html,ligar){
  const y=w.scrollY;const barras=['.de-secoes','.ca-abas','.ca-modo'];const pos=barras.map(sel=>root.querySelector(sel)?.scrollLeft||0);w.DiarioScrollAbas?.capture(root);
  const tmp=d.createElement('div');tmp.innerHTML=html;const next=tmp.firstElementChild;if(!next)return;
  root.replaceWith(next);w.DiarioScrollAbas?.restore(next);barras.forEach((sel,i)=>{const bar=next.querySelector(sel);if(bar)bar.scrollLeft=pos[i]});ligar?.();try{w.scrollTo(0,y)}catch(_){}
 }
 function previewPNG(src,nome='diario-trader.png'){
  if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src))throw Error('Imagem PNG inválida.');
  d.getElementById('de-png-preview')?.remove();
  const modal=d.createElement('div');modal.id='de-png-preview';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Prévia do material');
  const top=d.createElement('div'),back=d.createElement('button'),share=d.createElement('button'),img=d.createElement('img'),status=d.createElement('p');
  back.type=share.type='button';back.textContent='Voltar';share.textContent='Compartilhar / salvar';img.src=src;img.alt='Prévia do material educativo';status.setAttribute('role','status');
  top.append(back,share);modal.append(top,img,status);d.body.appendChild(modal);
  const anterior=d.activeElement;back.onclick=()=>{modal.remove();anterior?.focus?.()};
  modal.addEventListener('keydown',e=>{if(e.key==='Escape')back.click();if(e.key==='Tab'){e.preventDefault();(d.activeElement===back?share:back).focus()}});
  // Construir o File antes do clique, preservando a ativação transitória do Safari.
  const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0)),file=new File([bytes],nome,{type:'image/png'});
  share.onclick=async()=>{try{if(w.navigator.canShare?.({files:[file]})){await w.navigator.share({files:[file]});return}
   const a=d.createElement('a');a.href=src;a.download=nome;d.body.appendChild(a);a.click();a.remove();status.textContent='Se o download não abrir, mantenha a imagem pressionada para salvar.';
  }catch(e){if(e.name!=='AbortError')status.textContent='Não foi possível compartilhar. Mantenha a imagem pressionada para salvar.'}};
  back.focus();
 }
 function previewZIP(blob,nome,total){
  if(!(blob instanceof Blob)||blob.type!=='application/zip')throw Error('Coleção inválida.');
  d.getElementById('de-png-preview')?.remove();
  const modal=d.createElement('div');modal.id='de-png-preview';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Coleção pronta');
  const top=d.createElement('div'),back=d.createElement('button'),share=d.createElement('button'),heading=d.createElement('h2'),info=d.createElement('p'),status=d.createElement('p');
  back.type=share.type='button';back.textContent='Voltar';share.textContent='Compartilhar / salvar ZIP';heading.textContent='Coleção pronta';info.textContent=total+' imagens PNG numeradas em um arquivo ZIP.';status.setAttribute('role','status');
  top.append(back,share);modal.append(top,heading,info,status);d.body.appendChild(modal);
  const anterior=d.activeElement,file=new File([blob],nome,{type:'application/zip'});back.onclick=()=>{modal.remove();anterior?.focus?.()};
  modal.addEventListener('keydown',e=>{if(e.key==='Escape')back.click();if(e.key==='Tab'){e.preventDefault();(d.activeElement===back?share:back).focus()}});
  share.onclick=async()=>{try{if(w.navigator.canShare?.({files:[file]})){await w.navigator.share({files:[file]});return}
   const url=URL.createObjectURL(blob),a=d.createElement('a');a.href=url;a.download=nome;d.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status.textContent='ZIP preparado para download. Abra-o no app Arquivos para acessar os PNGs.';
  }catch(e){if(e.name!=='AbortError')status.textContent='Não foi possível salvar o ZIP neste navegador. Compartilhe os cards individualmente.'}};
  back.focus();
 }
 w.DiarioIdentidadeEditorial=Object.freeze({palette,repor,previewPNG,previewZIP});
 if(!d||d.getElementById('de-identidade-v1166'))return;
 const css=d.createElement('style');css.id='de-identidade-v1166';css.textContent=`
.ca-root.de-editorial{--de-bg:#10151f;--de-panel:#161e2b;--de-line:#2c3644;--de-gold:#d5ad61;--de-text:#e2e8f0;--de-title:#f8fafc;--de-muted:#a6b2c5;gap:14px;min-width:0;overflow-anchor:none;font-variant-numeric:tabular-nums}
html[data-v427-tema=claro] .ca-root.de-editorial{--de-bg:#f6f8fa;--de-panel:#fff;--de-line:#d5dce5;--de-gold:#78571e;--de-text:#334155;--de-title:#172234;--de-muted:#526276}
#app .ca-root.de-editorial,.ca-root.de-editorial{color:var(--de-text);max-width:100%!important}
.ca-root.de-editorial .ca-head{border-bottom:1px solid var(--de-line)!important;padding:4px 0 16px!important}
.ca-root.de-editorial .ca-h{color:var(--de-title)!important;line-height:1.25;letter-spacing:-.025em!important;font-weight:750}
.ca-root.de-editorial :is(.ca-head,.ca-card,.ca-kpi,.ca-tema)>small{color:var(--de-gold);font-weight:700;letter-spacing:.065em}
.ca-root.de-editorial :is(.ca-head p,.ca-nota,.cp-meta,.ca-sub,.ca-tema span,.ca-tema em){color:var(--de-muted);line-height:1.5}
.ca-root.de-editorial :is(.ca-card,.ca-kpi,.ca-tema,.cp-item,.cp-ramo){border:1px solid var(--de-line);background:var(--de-panel);border-radius:12px;box-shadow:none;min-width:0;max-width:100%;overflow-wrap:anywhere}
.ca-root.de-editorial :is(.ca-card p,.cp-ul,.cp-ramo p,.cp-linha span){color:var(--de-text)}
.ca-root.de-editorial :is(.ca-kpi b,.ca-tema b,.cp-item b,.ca-card h2,.cp-guia h3){color:var(--de-title);overflow-wrap:anywhere}
.ca-root.de-editorial .pa-aula{display:grid;gap:16px;min-width:0}
.ca-root.de-editorial .pa-aula>button{justify-self:start;min-height:44px;border:1px solid var(--de-line);border-radius:8px;background:var(--de-panel);color:var(--de-text);padding:8px 12px}
.ca-root.de-editorial .pa-capa{display:flex;align-items:center;gap:18px;min-width:0;padding:clamp(18px,4vw,32px);border-radius:16px;background:linear-gradient(135deg,#172a40,#0d1827);color:#f8fafc;border:1px solid #344b65}
.ca-root.de-editorial .pa-capa>div{min-width:0}.ca-root.de-editorial .pa-capa-icon{flex:0 0 64px;width:64px;height:64px;display:grid;place-items:center;background:#20364f;border-radius:12px}
.ca-root.de-editorial .pa-capa small{color:#e2c58d;font-size:11px;font-weight:700;letter-spacing:.075em}.ca-root.de-editorial .pa-capa h2{color:#fff;font-size:clamp(23px,4vw,34px);line-height:1.18;letter-spacing:-.02em;margin:6px 0;overflow-wrap:anywhere}.ca-root.de-editorial .pa-capa p{color:#d4e1ee;line-height:1.5;margin:8px 0 0}
.ca-root.de-editorial .pa-roteiro{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;text-align:center;color:var(--de-muted);font-size:12px}
.ca-root.de-editorial .pa-roteiro span{border-top:3px solid var(--de-gold);padding:9px 2px;background:var(--de-panel);border-radius:4px;overflow-wrap:anywhere}
.ca-root.de-editorial .pa-blocos{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}
.ca-root.de-editorial .pa-bloco{display:flex;align-items:flex-start;gap:12px;min-width:0;background:var(--de-panel);border:1px solid var(--de-line);border-radius:12px;padding:16px}
.ca-root.de-editorial .pa-bloco>div{min-width:0}.ca-root.de-editorial .pa-num{color:var(--de-gold);font-size:20px;font-weight:750;flex:none}
.ca-root.de-editorial .pa-bloco h3,.ca-root.de-editorial .pa-professor h3{margin:0 0 8px;color:var(--de-title);font-size:17px;text-transform:none;letter-spacing:normal}.ca-root.de-editorial .pa-bloco p{margin:0;color:var(--de-text);line-height:1.65;overflow-wrap:anywhere}
.ca-root.de-editorial .pa-professor{border-left:3px solid var(--de-gold)}.ca-root.de-editorial .pa-exercicio summary{cursor:pointer;min-height:44px;line-height:1.5;color:var(--de-title)}
.ca-root.de-editorial .ca-tema>svg{width:32px;height:32px;stroke:var(--de-gold);margin:4px 0}
@media(max-width:480px){.ca-root.de-editorial .pa-capa{align-items:flex-start;gap:12px;padding:16px}.ca-root.de-editorial .pa-capa-icon{width:48px;height:48px;flex-basis:48px}.ca-root.de-editorial .pa-capa-icon svg{width:32px;height:32px}}
.ca-root.de-editorial .ca-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));align-items:stretch}
.ca-root.de-editorial .ca-kpis{grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));align-items:stretch}
.ca-root.de-editorial .ca-cards{grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));align-items:stretch}
.ca-root.de-editorial :is(.ca-chips,.ca-nivel,.ca-abas,.ca-acoes){gap:8px;min-width:0;max-width:100%;position:static!important;visibility:visible!important;display:flex!important;flex-wrap:wrap}
.ca-root.de-editorial :is(.ca-chips,.ca-nivel,.ca-abas,.ca-acoes,.cp-item) button,.ca-root.de-editorial .ca-card>button{min-height:44px;max-width:100%;padding:8px 12px;border-radius:8px;border:1px solid var(--de-line);background:var(--de-panel);color:var(--de-text);font-size:13px;line-height:1.3;white-space:normal!important;text-align:center;overflow-wrap:anywhere}
.ca-root.de-editorial :is(.ca-chips,.ca-nivel,.ca-abas) button.on{border-color:var(--de-gold);color:var(--de-gold);background:color-mix(in srgb,var(--de-gold) 10%,var(--de-panel))}
.ca-root.de-editorial .ca-btn-prim{background:#d5ad61;color:#10151f;border:1px solid #d5ad61;border-radius:8px;min-height:46px;white-space:normal!important}
.ca-root.de-editorial .ca-continuar{color:var(--de-title);background:var(--de-panel);border-color:var(--de-gold);box-shadow:none}
.ca-root.de-editorial .ca-continuar small{color:var(--de-gold)}
.ca-root.de-editorial .cp-col-preview{display:block;width:min(100%,560px);height:auto;margin:14px auto;border-radius:8px;border:1px solid var(--de-line)}
.ca-root.de-editorial .cp-col-list{display:grid;gap:6px;padding-left:22px;color:var(--de-text)}
.ca-root.de-editorial .cp-col-list button{width:100%;text-align:left;padding:10px;min-height:44px;background:var(--de-panel);color:var(--de-text);border:1px solid var(--de-line);border-radius:8px}
.ca-root.de-editorial .cp-col-list button[aria-current=true]{border-color:var(--de-gold);color:var(--de-gold)}
.ca-root.de-editorial [data-cp-card-editor] summary,.ca-root.de-editorial [data-eg-result] details summary{cursor:pointer;min-height:44px;display:flex;align-items:center}
.ca-root.de-editorial [data-cp-card-editor] :is(input:not([type=checkbox]),textarea,select),.ca-root.de-editorial [data-eg-result] :is(input[data-eg-ed-title],textarea[data-eg-ed-reading]){display:block;width:100%;max-width:100%;box-sizing:border-box;margin:6px 0 10px;min-height:44px;background:var(--de-bg);color:var(--de-title);border:1px solid var(--de-line);border-radius:8px;padding:10px;font-size:16px}
.ca-root.de-editorial [data-cp-card-editor] input[type=checkbox]{width:20px;height:20px;vertical-align:middle;accent-color:var(--de-gold)}
.ca-root.de-editorial .ca-card label{display:block;max-width:100%;margin:8px 0;color:var(--de-text);line-height:1.5}
.ca-root.de-editorial :is(input:not([type=checkbox]):not([type=file]),select,textarea){width:100%;max-width:100%;min-width:0;min-height:44px;box-sizing:border-box;border:1px solid var(--de-line);border-radius:8px;background:var(--de-bg);color:var(--de-text);padding:10px;font-size:16px}
.ca-root.de-editorial input[type=checkbox]{width:18px;height:18px;vertical-align:middle;accent-color:#a87d37}
.ca-root.de-editorial :is(button,input,textarea,select):focus-visible{outline:2px solid var(--de-gold);outline-offset:2px}
.ca-root.de-editorial .ca-slide{background:#10151f;border:1px solid #2c3644;box-shadow:none;animation:none;min-width:0;overflow-wrap:anywhere}
.ca-root.de-editorial .ca-slide :is(h3,.ca-sp-card b){color:#f8fafc}
.ca-root.de-editorial .ca-slide :is(.ca-s-lead,.ca-s-sub,.ca-sp-card span){color:#e2e8f0}
.ca-root.de-editorial .cp-item>div{flex:1 1 200px}
.ca-root.de-editorial :is(img,canvas,svg){max-width:100%}
.ca-root.de-editorial .ca-gloss dl{grid-template-columns:minmax(0,1fr) minmax(0,2fr);overflow-wrap:anywhere}
.ca-root.de-editorial .ca-mapa-tools{max-width:calc(100% - 20px);flex-wrap:wrap}
.ca-root.de-editorial .ca-slides-nav{flex-wrap:wrap}
.ca-root.de-editorial [data-eg-result] article{border-top:1px solid var(--de-line);padding:14px 0}
.ca-root.de-editorial [data-eg-result] img{display:block;width:100%;height:auto;border-radius:8px}
#de-png-preview{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;gap:12px;background:#10151f;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));overflow:auto;color:#e2e8f0;overscroll-behavior:contain}
#de-png-preview>div{display:flex;justify-content:space-between;gap:8px}#de-png-preview button{min-height:44px;padding:8px 12px;background:#161e2b;color:#e2e8f0;border:1px solid #2c3644;border-radius:8px;font-size:14px}
#de-png-preview img{display:block;width:auto;max-width:100%;max-height:calc(100dvh - 125px);object-fit:contain;margin:auto}
@media(max-width:900px){.ca-root.de-editorial :is(.ca-card,.ca-kpi,.ca-tema,.cp-item,.ca-slide){backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation:none!important}
.ca-root.de-editorial :is(.de-secoes,.ca-abas){flex-wrap:nowrap!important;overflow-x:auto;overscroll-behavior-x:contain!important;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y!important;scrollbar-width:thin;padding:3px 0 6px}
.ca-root.de-editorial :is(.de-secoes,.ca-abas) button{white-space:nowrap!important;flex:0 0 auto!important}
.ca-root.de-editorial .ca-card{padding:12px}.ca-root.de-editorial .ca-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ca-root.de-editorial .ca-grid{grid-template-columns:1fr}
.ca-root.de-editorial .cp-item>div{flex-basis:100%}.ca-root.de-editorial .ca-gloss dl{grid-template-columns:1fr}.ca-root.de-editorial .ca-mapa-tools button{font-size:11px}
}
`;
 (d.head||d.documentElement).appendChild(css);
})(window,document);
