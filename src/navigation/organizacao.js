/* Registro único de destinos, contexto, preparo e diagnóstico; substitui regras dispersas. */
(function(w,d){'use strict';
 const M=w.DiarioDominios,C=w.DiarioContexto,E=w.DiarioAnalisesModelo.escape;
 let currentOwner=C.owner(),restored=false,lastRoute='',allowGate=false,pendingRender=false;
 function current(){return tab==='dia'&&w.DiarioOrganizacao?.modo==='hist'?'ops:historico':tab==='stats'?'ops:desempenho':tab==='mercado'?'mercado:'+MKT.tab:tab}
 /* Rota única: todo pedido de troca de tela passa por aqui (menu, barra inferior, atalhos e abas do Mercado). */
 let navTroca=null;
 function fechaGaveta(){const drawer=d.getElementById('dt394-drawer');if(drawer&&!drawer.hidden){drawer.hidden=true;d.body.classList.remove('dt394-menu-open','dt394-drawer-open')}}
 /* opts.manter: troca interna (atalhos, cartões, comandos) — mantém subaba e estado da tela de destino. */
 function navigate(destination,opts){if(opts&&opts.manter){const [m,sub]=String(destination).split(':');fechaGaveta();tab=m;if(m==='mercado'&&sub)MKT.tab=sub;render();return}const route=M.route(destination),[main,sub]=route.split(':');allowGate=false;d.getElementById('gateov')?.remove();if(main==='ops'&&sub==='historico'){fechaGaveta();w.DiarioOrganizacao?.historico();return}/* v1482: o Diário do menu abre o Histórico e fecha a gaveta */if(w.DiarioOrganizacao?.interno){tab=main;render();return}w.DiarioOrganizacao?.reset();const drawer=d.getElementById('dt394-drawer');if(drawer){drawer.hidden=true;d.body.classList.remove('dt394-menu-open','dt394-drawer-open')}if(navTroca&&!(main==='ops'&&sub==='desempenho')&&main!=='dia'){navTroca(route);return}if(main==='ops'&&sub==='desempenho')tab='stats';else if(main==='dia'){tab='dia';DV='ed';if(sub==='pre')w.DiarioContexto.set('dia.passo','1')}else if(main==='mercado'){tab='mercado';MKT.tab=sub||'cq'}else tab=main;render();scrollTo(0,0)/* v1483: tela aberta pelo menu começa no topo */}
 w.DiarioRotas={registro:M.routes,resolve:M.route,navigate,current};
 function saveContext(){const route=current();C.set('rota',route);C.set('filtros',{periodo:PER,modalidade:LT,mercado:MKT.tab,dia:DV});if(lastRoute&&lastRoute!==route)lastRoute=route}
 function dayLabels(){if(!['home','dia'].includes(tab))return;const a=d.querySelector('#app:not(.v503-fantasma)');if(!a)return;const day=S.days?.[loc().slice(0,10)]||{},state=M.dayState(day,S.rules||[]);let banner=d.getElementById('rotina-estado');
  /* v829: o estado do preparo é do Meu dia; o Início é a tela do mercado. */
  if(tab==='home'||a.querySelector('.dt975-rot-hero')){banner?.remove();return}if(!banner){banner=d.createElement('section');banner.id='rotina-estado';banner.className='card';banner.setAttribute('aria-label','Estado do dia');a.prepend(banner)}const html=`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><div class="sm"><b>${E(state.preparo.rotulo)}</b> · ${E(state.regras.rotulo)}</div><button type="button" class="btn s" data-rotina-preparo style="min-height:36px;padding:4px 10px">Checklist do dia</button></div>`;if(banner.innerHTML!==html)banner.innerHTML=html;for(const node of a.querySelectorAll('.v508-grupo,.checklist-progress,.simple-day-summary'))for(const text of [...node.childNodes])if(text.nodeType===3&&/Checklist\s+\d/.test(text.textContent))text.textContent=text.textContent.replace(/Checklist(?=\s+\d)/,'Regras opcionais')}
 function statusPanel(){if(tab!=='status'&&tab!=='mais')return;const a=d.querySelector('#app:not(.v503-fantasma)');if(!a||a.querySelector('#diagnostico-contexto'))return;const box=d.createElement('details');box.id='diagnostico-contexto';box.className='card';/* v1805: além dos incidentes de consulta, entram as falhas que o app já anota (erro de tela, promessa sem tratamento e
  console.error, de erLista) e as rotas da nuvem que o disjuntor pôs em pausa. Antes só havia os incidentes (quase nenhuma
  tela os grava) e a caixa dizia "Sem incidentes" com painéis falhando. */
 const inc=w.DiarioDiagnostico.list().slice(0,30),idsInc=new Set(inc.map(x=>String(x.mensagem||'')));
 let errs=[];try{errs=(typeof erLista==='function'?erLista():[]).filter(x=>x&&Date.now()-x.ts<7*864e5&&!idsInc.has(String(x.msg||''))).slice(-20).reverse()}catch(_){}
 let pausa=[];try{pausa=w.DiarioNuvem?.uso?.()?.em_pausa||[]}catch(_){}
 const hm=t=>new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});
 const htmlInc=inc.map(x=>`<div class="card sm"><b>${E(x.estado)} · ${E(x.ativo||x.endpoint||x.tela)}</b><p>${E(x.mensagem)}</p><small>${hm(x.ultimo)} · v${E(x.versao)} · ${x.vezes} ocorrência(s) · tentativa ${x.tentativa}</small></div>`).join('');
 const htmlErr=errs.map(x=>`<div class="card sm"><b>erro de tela · ${E(x.tela||'?')}</b><p>${E(x.msg)}</p><small>${hm(x.ts)}${x.ver?' · v'+E(x.ver):''} · ${x.n||1} ocorrência(s)</small></div>`).join('');
 const htmlPausa=pausa.map(x=>`<div class="card sm"><b>rota em pausa · ${E(x.rota)}</b><p>Falhou seguidas vezes; o app espera antes de tentar de novo.</p><small>volta a tentar às ${E(new Date(x.ate).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}))}</small></div>`).join('');
 box.innerHTML=`<summary>Diagnóstico de fontes e processamento${inc.length+errs.length+pausa.length?' · '+(inc.length+errs.length+pausa.length)+' aviso(s)':''}</summary><p class="sm mut">Incidentes de consulta, erros de tela dos últimos 7 dias e rotas da nuvem em pausa, deste aparelho e desta conta. Cancelamentos esperados não são registrados. A recuperação atualiza o incidente.</p>${htmlInc+htmlPausa+htmlErr||'<p>Sem incidentes, erros de tela ou rotas em pausa neste aparelho.</p>'}<p class="sm">Recursos de tela ativos: ${w.DiarioCiclos.stats.escopos.reduce((sum,s)=>sum+s.recursos,0)}</p>`;a.append(box)}
 function disclosures(){const a=d.querySelector('#app:not(.v503-fantasma)');if(!a)return;for(const item of a.querySelectorAll('details[id]:not(#rebalanceamento-carteira-v694)')){const value=C.get('details:'+current()+':'+item.id);if(value!==null)item.open=value}}
 // Mini-calculadora exclusivamente visual da rota Operações. Nenhum dado é gravado.
 const posicaoTrade={ativo:'WDO',risco:'',stop:'',entrada:'',precoStop:'',modo:'direto',stopUnidade:'pontos',lado:'C',aba:'tamanho',ativoParcial:'WDO',ladoParcial:'C',total:'',medio:'',parcial:'',saida:'',aberto:false};
 const posicaoValorPonto={WDO:1000n,WIN:20n,ACOES:100n}; // centavos por ponto/R$ de variação
 function posicaoDecimal(valor){
  let texto=String(valor??'').trim().replace(/\s|R\$/g,'');
  if(texto.includes(','))texto=texto.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(?:\.\d{3})+$/.test(texto))texto=texto.replace(/\./g,'');
  if(!/^(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/.test(texto))return null;
  const [inteiro,fracao='']=texto.split('.');
  return BigInt(inteiro||'0')*1000000n+BigInt((fracao+'000000').slice(0,6));
 }

 function posicaoAtualiza(painel){
  const esc=1000000n,ativo=posicaoTrade.ativo,centavos=posicaoValorPonto[ativo],
    risco=posicaoDecimal(posicaoTrade.risco),ent=posicaoDecimal(posicaoTrade.entrada),
    st=posicaoDecimal(posicaoTrade.precoStop),direto=posicaoDecimal(posicaoTrade.stop);
  const fmt=(n,casas=2)=>Number.isFinite(n)?n.toLocaleString('pt-BR',{minimumFractionDigits:casas,maximumFractionDigits:6}):'—';
  const reais=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—';
  let dist=posicaoTrade.modo==='preco'?(ent!==null&&st!==null&&ent>0n&&st>0n?(ent>=st?ent-st:st-ent):null)
    :(direto!==null&&direto>0n?(posicaoTrade.stopUnidade==='reais'?direto*100n/centavos:direto):null);
  if(dist===0n)dist=null;
  const quantidade=risco!==null&&risco>0n&&dist!==null&&dist>0n?(risco*100n)/(dist*centavos):null;
  painel.querySelector('[data-posicao-resultado]').textContent=quantidade===null?'—':quantidade.toLocaleString('pt-BR');
  painel.querySelector('[data-posicao-unidade]').textContent=ativo==='ACOES'?'ações':'contratos';
  painel.querySelector('[data-posicao-stop-label]').textContent=ativo==='ACOES'?'Stop por ação (R$)':'Tamanho do Stop (pontos)';
  painel.querySelector('[data-posicao-valor-ponto]').textContent=ativo==='WDO'?'R$ 10,00/ponto':ativo==='WIN'?'R$ 0,20/ponto':'R$ 1,00 por R$ 1,00 de variação';
  const alvos=painel.querySelector('[data-posicao-alvos]');
  if(alvos){
   if(quantidade===null)alvos.textContent='Informe risco e stop para calcular o lote.';
   else{
    const perda=Number(quantidade*dist*centavos)/1e8;
    let html='<div>Distância do stop: <b>'+fmt(Number(dist)/1e6)+'</b> · perda prevista '+reais(perda)+'</div>';
    if(quantidade>0n&&ent!==null&&ent>0n){
     const sinal=posicaoTrade.lado==='C'?1n:-1n;
     const alvo=k=>fmt(Number(ent+sinal*BigInt(k)*dist)/1e6,ativo==='WIN'?0:2);
     html+='<div class="p673-alvos"><div><small>Alvo 2:1 · '+(sinal===1n?'Compra':'Venda')+'</small><b>'+alvo(2)+'</b><small>Lucro potencial '+reais(perda*2)+'</small></div>'+
       '<div><small>Alvo 3:1 · '+(sinal===1n?'Compra':'Venda')+'</small><b>'+alvo(3)+'</b><small>Lucro potencial '+reais(perda*3)+'</small></div></div>';
     if(posicaoTrade.modo==='preco'&&st!==null&&((sinal===1n&&st>=ent)||(sinal===-1n&&st<=ent)))
       html+='<small class="p673-alerta">Confira o lado do stop: abaixo da entrada na compra, acima na venda.</small>';
    }else html+='<small>'+(quantidade===0n?'Nenhum contrato/ação permitido com esse risco.':'Informe a entrada para os preços exatos dos alvos.')+'</small>';
    alvos.innerHTML=html;
   }
  }
  const res=painel.querySelector('[data-posicao-parcial-res]');
  if(!res)return;
  const q=Number(posicaoTrade.total),p=Number(posicaoTrade.parcial),
    entrada=posicaoDecimal(posicaoTrade.medio),saida=posicaoDecimal(posicaoTrade.saida),
    ponto=posicaoValorPonto[posicaoTrade.ativoParcial];
  if(!/^\d+$/.test(posicaoTrade.total)||!/^\d+$/.test(posicaoTrade.parcial)||
    !Number.isSafeInteger(q)||!Number.isSafeInteger(p)||q<=0||p<=0||p>q||
    entrada===null||saida===null||entrada<=0n||saida<=0n){
     res.textContent='Informe quantidade total, preço médio, quantidade e preço da parcial (quantidades inteiras).';
     return;
  }
  const sinal=posicaoTrade.ladoParcial==='C'?1n:-1n,resto=q-p,
    lucro=Number((saida-entrada)*BigInt(p)*ponto*sinal)/1e8;
  let html='<div class="p673-linha"><span>Lucro realizado na parcial</span><b class="'+(lucro<0?'p673-neg':'p673-pos')+'">'+reais(lucro)+'</b></div>'+
    '<div class="p673-linha"><span>Quantidade restante</span><b>'+resto+'</b></div>';
  if(resto){
    const medio=Number(entrada)/1e6;
    // Preço de equilíbrio econômico da operação completa; não altera PM contábil.
    const zero=medio-Number(saida-entrada)/1e6*p/resto;
    const tick=posicaoTrade.ativoParcial==='WIN'?5:posicaoTrade.ativoParcial==='WDO'?.5:.01;
    const executavel=(sinal===1n?Math.ceil(zero/tick-1e-9):Math.floor(zero/tick+1e-9))*tick;
    html+='<div class="p673-linha"><span>Médio contábil do saldo</span><b>'+fmt(medio)+'</b></div>'+
      '<div class="p673-linha"><span>Novo preço médio ajustado</span><b>'+fmt(zero,4)+'</b></div>'+
      '<div class="p673-linha"><span>Ponto teórico de risco zero</span><b>'+fmt(zero,4)+'</b></div>'+
      '<small>Preço favorável ao equilíbrio no tick: <b>'+fmt(executavel)+'</b></small>';
  }else html+='<small>Posição totalmente encerrada: sem saldo aberto para calcular risco zero.</small>';
  res.innerHTML=html;
 }
 function posicaoMini(){
  if(tab!=='ops')return;
  const raiz=d.querySelector('#app:not(.v503-fantasma)');
  if(!raiz||raiz.querySelector('[data-posicao-painel]'))return;
  const painel=d.createElement('details');
  painel.dataset.posicaoPainel='';
  painel.open=posicaoTrade.aberto;
  painel.style.cssText='background:#11141B;border:1px solid #1E232E;border-radius:4px;padding:0 12px;margin:0 0 12px;min-width:0';
  const campo='width:100%;box-sizing:border-box;min-height:44px;font-size:16px;font-variant-numeric:tabular-nums;background:#181C26;color:#E6E8EE;border:1px solid #1E232E;border-radius:4px;padding:8px 10px;margin-top:5px';
  painel.innerHTML='<summary style="cursor:pointer;min-height:44px;box-sizing:border-box;padding:12px 0;color:var(--gf-amb-tx,#D4A017);font-weight:600">Calculadora de Tamanho de Posição <span class="sm mut" style="font-weight:400">· risco por trade</span></summary>'
   +'<div style="border-top:1px solid rgb(var(--gf-nvb,30 35 46)/1);padding:10px 0">'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">'
   +'<label style="display:block;min-width:0;color:#C9CDD6;font-size:12px">Ativo<select data-posicao-campo="ativo" style="'+campo+'"><option value="WDO">WDO · Mini dólar</option><option value="WIN">WIN · Mini índice</option><option value="ACOES">Ações</option></select></label>'
   +'<label style="display:block;min-width:0;color:#C9CDD6;font-size:12px">Risco Máximo por Trade (R$)<input data-posicao-campo="risco" type="number" min="0" step="any" inputmode="decimal" placeholder="Ex.: 200,00" style="'+campo+'"></label>'
   +'<label style="display:block;min-width:0;color:#C9CDD6;font-size:12px"><span data-posicao-stop-label>Tamanho do Stop (pontos)</span><input data-posicao-campo="stop" type="number" min="0" step="any" inputmode="decimal" placeholder="Ex.: 10" style="'+campo+'"></label></div>'
   +'<div style="display:flex;align-items:baseline;flex-wrap:wrap;justify-content:space-between;gap:6px;border-top:1px solid rgb(var(--gf-nvb,30 35 46)/1);margin-top:10px;padding-top:9px">'
   +'<span style="font-size:12px;color:#C9CDD6">Quantidade máxima <span class="mut">· <span data-posicao-valor-ponto>R$ 10,00/ponto</span></span></span>'
   +'<strong style="font-size:23px;font-variant-numeric:tabular-nums;color:#10B981"><output data-posicao-resultado aria-live="polite">—</output> <small data-posicao-unidade style="font-size:12px;color:#C9CDD6">contratos</small></strong></div>'
   +'<p class="sm mut" style="margin:6px 0 0;font-size:11px">Cálculo pelo stop informado; não inclui custos, derrapagem nem limites de margem.</p></div>';

  // Reutiliza o details existente que aparece em Operações > Hoje.
  const body=painel.querySelector('summary').nextElementSibling;
  const sec=d.createElement('section');sec.dataset.posicaoSecao='tamanho';
  while(body.firstChild)sec.appendChild(body.firstChild);
  const nav=d.createElement('div');nav.className='p673-tabs';nav.setAttribute('role','tablist');
  nav.innerHTML='<button type="button" data-posicao-aba="tamanho" aria-selected="true" role="tab">Tamanho de Posição</button>'+
    '<button type="button" data-posicao-aba="parcial" aria-selected="false" role="tab">Parcial &amp; Risco Zero</button>';
  const mode=d.createElement('div');mode.className='p673-tabs';
  mode.innerHTML='<button type="button" data-posicao-modo="direto" aria-pressed="true">Modo Direto</button>'+
    '<button type="button" data-posicao-modo="preco" aria-pressed="false">Modo Preço</button>';
  sec.prepend(mode);
  const stopLabel=sec.querySelector('[data-posicao-campo="stop"]').closest('label');
  stopLabel.dataset.posicaoDireto='';
  const extra=d.createElement('div');extra.className='p673-grade';
  extra.innerHTML='<label>Operação<select data-posicao-campo="lado"><option value="C">Compra</option><option value="V">Venda</option></select></label>'+
    '<label>Preço de Entrada<input data-posicao-campo="entrada" inputmode="decimal" type="text" placeholder="Ex.: 130250"></label>'+
    '<label data-posicao-preco hidden>Preço do Stop<input data-posicao-campo="precoStop" inputmode="decimal" type="text" placeholder="Ex.: 130100"></label>'+
    '<label data-posicao-direto>Unidade do Stop<select data-posicao-campo="stopUnidade"><option value="pontos">Pontos / R$ de variação</option><option value="reais">R$ por contrato/ação</option></select></label>';
  sec.querySelector('[data-posicao-resultado]').closest('div').before(extra);
  sec.insertAdjacentHTML('beforeend','<output class="p673-result" data-posicao-alvos aria-live="polite"></output>');
  const par=d.createElement('section');par.dataset.posicaoSecao='parcial';par.hidden=true;
  par.innerHTML='<div class="p673-grade">'+
    '<label>Ativo<select data-posicao-campo="ativoParcial"><option value="WDO">WDO · Mini dólar</option><option value="WIN">WIN · Mini índice</option><option value="ACOES">Ações</option></select></label>'+
    '<label>Operação<select data-posicao-campo="ladoParcial"><option value="C">Compra</option><option value="V">Venda</option></select></label>'+
    '<label>Quantidade Total<input data-posicao-campo="total" type="number" min="1" step="1" inputmode="numeric"></label>'+
    '<label>Preço Médio de Entrada<input data-posicao-campo="medio" type="text" inputmode="decimal"></label>'+
    '<label>Quantidade da Parcial<input data-posicao-campo="parcial" type="number" min="1" step="1" inputmode="numeric"></label>'+
    '<label>Preço da Parcial<input data-posicao-campo="saida" type="text" inputmode="decimal"></label></div>'+
    '<output class="p673-result" data-posicao-parcial-res aria-live="polite"></output>'+
    '<small>O médio contábil permanece na entrada. O médio ajustado considera o resultado realizado. Sem custos, corretagem e slippage.</small>';
  const style=d.createElement('style');
  style.textContent='[data-posicao-painel] .p673-tabs,[data-posicao-painel] .p673-grade{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0 12px}'+
    '[data-posicao-painel] .p673-tabs button{min-height:44px;min-width:0;border:1px solid #1E232E;border-radius:4px;background:#181C26;color:#C9CDD6;padding:6px;font-weight:600}'+
    '[data-posicao-painel] .p673-tabs button[aria-selected=true],[data-posicao-painel] .p673-tabs button[aria-pressed=true]{border-color:#D4A017;color:#D4A017}'+
    '[data-posicao-painel] .p673-grade label{display:grid;gap:5px;min-width:0;color:#C9CDD6;font-size:12px}'+
    '[data-posicao-painel] .p673-grade :is(input,select){width:100%;min-width:0;min-height:44px;box-sizing:border-box;padding:8px;background:#181C26;border:1px solid #1E232E;border-radius:4px;color:#E6E8EE;font-size:16px;font-variant-numeric:tabular-nums}'+
    '[data-posicao-painel] [hidden]{display:none!important}'+
    '[data-posicao-painel] .p673-result{display:block;margin-top:8px;padding-top:8px;border-top:1px solid #1E232E;font-variant-numeric:tabular-nums;color:#C9CDD6;font-size:12px}'+
    '[data-posicao-painel] .p673-alvos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}'+
    '[data-posicao-painel] .p673-alvos>div{display:grid;gap:3px}'+
    '[data-posicao-painel] .p673-alvos b{font-size:17px;color:#D4A017}'+
    '[data-posicao-painel] .p673-alvos small{color:#10B981}'+
    '[data-posicao-painel] .p673-linha{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid #1E232E}'+
    '[data-posicao-painel] .p673-linha b{text-align:right;color:#D4A017}'+
    '[data-posicao-painel] .p673-linha b.p673-pos{color:#10B981}'+
    '[data-posicao-painel] .p673-linha b.p673-neg{color:#EF4444}'+
    '[data-posicao-painel] .p673-alerta{color:#D4A017}'+
    '@media(max-width:350px){[data-posicao-painel] .p673-grade{grid-template-columns:1fr}}';
  body.append(style,nav,sec,par);
  const stopInput=sec.querySelector('[data-posicao-campo="stop"]');stopInput.type='text';stopInput.removeAttribute('step');
  const riskInput=sec.querySelector('[data-posicao-campo="risco"]');riskInput.type='text';riskInput.removeAttribute('step');
  for(const [key,value] of Object.entries(posicaoTrade)){
    const node=painel.querySelector('[data-posicao-campo="'+key+'"]');if(node)node.value=value;
  }
  const refresh=()=>{
    painel.querySelectorAll('[data-posicao-secao]').forEach(el=>el.hidden=el.dataset.posicaoSecao!==posicaoTrade.aba);
    painel.querySelectorAll('[data-posicao-aba]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.posicaoAba===posicaoTrade.aba)));
    painel.querySelectorAll('[data-posicao-modo]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.posicaoModo===posicaoTrade.modo)));
    painel.querySelector('[data-posicao-preco]').hidden=posicaoTrade.modo!=='preco';
    painel.querySelectorAll('[data-posicao-direto]').forEach(el=>el.hidden=posicaoTrade.modo==='preco');
    stopLabel.hidden=posicaoTrade.modo==='preco';
  };
  refresh();

  const slot=raiz.querySelector('.dt975-calc-slot');
  if(slot)slot.append(painel);else raiz.prepend(painel);
  posicaoAtualiza(painel);
 }
 function posicaoCampoAlterado(evento){
  const campo=evento.target.closest?.('[data-posicao-campo]');
  const painel=campo?.closest('[data-posicao-painel]');
  if(!painel)return;
  const key=campo.dataset.posicaoCampo;
  if(!Object.hasOwn(posicaoTrade,key)||['aba','modo','aberto'].includes(key))return;
  if(['ativo','ativoParcial'].includes(key)&&!Object.hasOwn(posicaoValorPonto,campo.value))return;
  posicaoTrade[key]=campo.value;posicaoAtualiza(painel);
 }
 d.addEventListener('input',posicaoCampoAlterado);
 d.addEventListener('change',posicaoCampoAlterado);
 d.addEventListener('click',evento=>{
  const tog=evento.target.closest?.('[data-dt975-calc-toggle]');
  if(tog){
   evento.preventDefault();
   const p=d.querySelector('#app:not(.v503-fantasma) [data-posicao-painel]');
   if(p){p.open=!p.open;posicaoTrade.aberto=p.open;if(p.open)p.scrollIntoView({behavior:'smooth',block:'nearest'});}
   return;
  }
  const btn=evento.target.closest?.('[data-posicao-aba],[data-posicao-modo]');
  const painel=btn?.closest('[data-posicao-painel]');
  if(!painel)return;
  evento.preventDefault();
  if(btn.dataset.posicaoAba)posicaoTrade.aba=btn.dataset.posicaoAba;
  if(btn.dataset.posicaoModo)posicaoTrade.modo=btn.dataset.posicaoModo;
  painel.querySelectorAll('[data-posicao-secao]').forEach(el=>el.hidden=el.dataset.posicaoSecao!==posicaoTrade.aba);
  painel.querySelectorAll('[data-posicao-aba]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.posicaoAba===posicaoTrade.aba)));
  painel.querySelectorAll('[data-posicao-modo]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.posicaoModo===posicaoTrade.modo)));
  painel.querySelector('[data-posicao-preco]').hidden=posicaoTrade.modo!=='preco';
  painel.querySelectorAll('[data-posicao-direto]').forEach(el=>el.hidden=posicaoTrade.modo==='preco');
  posicaoAtualiza(painel);
 });
 d.addEventListener('toggle',evento=>{if(evento.target.matches?.('[data-posicao-painel]'))posicaoTrade.aberto=evento.target.open},true);
 function rendered(){pendingRender=false;const uid=C.owner();if(uid!==currentOwner){currentOwner=uid;restored=false;lastRoute='';PER='all';LT='trades';DV='ed';MKT.tab='cq';d.dispatchEvent(new CustomEvent('diario:contexto'));w.DiarioAnalises?.syncAccount()}if(!restored&&typeof db!=='undefined'&&db){restored=true;const f=C.get('filtros',{});if(f.periodo)PER=f.periodo;if(f.modalidade)LT=f.modalidade;if(f.mercado)MKT.tab=f.mercado;if(f.dia)DV=f.dia;const r=C.get('rota',current());if(r!==current()&&!new URLSearchParams(location.search).has('terminal')){navigate(r);return}}
  const route=current();w.DiarioCiclos.enter(route);if(lastRoute!==route){const abriu=!lastRoute;lastRoute=route;fechaGaveta();scrollTo(0,abriu?C.get('scroll:'+route,0):0)/* v1483: só volta à rolagem guardada quando o app abre; trocar de tela começa no topo */}if(restored)saveContext();dayLabels();statusPanel();posicaoMini();disclosures();if(tab==='analises'){const a=d.querySelector('#app:not(.v503-fantasma)');if(a){a.dataset.tela='analises';a.style.animation='none';if(!a.querySelector('#an-root'))a.innerHTML=w.DiarioAnalises.view();const title=d.querySelector('.dt393-title');if(title&&!w.DiarioAnalisesPlus?.ativoAberto?.())title.textContent='Research';w.DiarioAnalises.enter()}}d.dispatchEvent(new CustomEvent('diario:render',{detail:{route}}))}
 /* v1458: no celular, a troca de aba passa por document.startViewTransition, que desenha a tela nova depois.
    O aviso "diario:render" saía antes disso e os ajustes (barra Hoje/Histórico/Desempenho, título, menu de baixo)
    eram aplicados na tela velha e sumiam. Agora o aviso espera o desenho real da tela (evento na janela). */
 let esperaDesenho=0;
 w.addEventListener('diario:render',()=>{if(esperaDesenho){clearTimeout(esperaDesenho);esperaDesenho=0;queueMicrotask(rendered)}});
 const previous=render;render=function(){const result=previous.apply(this,arguments);if(!pendingRender){pendingRender=true;if(w.__dtDesenhoAdiado)esperaDesenho=setTimeout(()=>{esperaDesenho=0;rendered()},1500);else queueMicrotask(rendered)}return result};
 const rawGate=gateEstado;gateEstado=function(){return allowGate?rawGate.apply(this,arguments):null};
 w.DiarioRotina={get estado(){return M.dayState(S.days?.[loc().slice(0,10)]||{},S.rules||[])},get exigeRegistro(){return allowGate}};
 d.addEventListener('click',e=>{const button=e.target.closest('[data-rotina-preparo],[data-rotina-consultar]');if(!button)return;e.preventDefault();if(button.hasAttribute('data-rotina-consultar'))return navigate('mercado:cq');allowGate=true;gateAtualiza();const box=d.querySelector('#gateov .gc');if(box&&!box.querySelector('[data-rotina-consultar]'))box.insertAdjacentHTML('beforeend','<button type="button" class="btn s" data-rotina-consultar>Continuar consultando o mercado</button>');if(!box)abreChecklist()});
 /* v1458: fora da janela da trava (antes das 8h, depois das 17h, fim de semana ou preparo já concluído) o
    "Abrir Checklist" não abria nada. Agora leva ao checklist da Rotina e põe o foco na primeira regra. */
 function abreChecklist(){const acha=()=>d.querySelector('#app:not(.v503-fantasma) .dt393-checklist');if(!acha())navigate('dia');let parar=false;const para=()=>{parar=true};for(const ev of ['wheel','touchstart','keydown'])w.addEventListener(ev,para,{once:true,passive:true});const leva=()=>{if(parar)return;const l=acha();if(!l)return;(l.closest('section')||l).querySelectorAll('details:not([open])').forEach(x=>x.open=true);const topo=Math.max(0,d.querySelector('#dt393-global-head')?.getBoundingClientRect().bottom||0);const t=l.getBoundingClientRect().top;if(Math.abs(t-topo-56)>24)scrollTo({top:Math.max(0,t+scrollY-topo-56),behavior:'instant'})};/* a tela pode se redesenhar logo depois (dados chegando): confere de novo por 2 s */const aoDesenhar=()=>requestAnimationFrame(leva);d.addEventListener('diario:render',aoDesenhar);/* v1460: aparelho lento pode redesenhar depois de 2 s; acompanha por 6 s (para se a pessoa mexer) */setTimeout(()=>{d.removeEventListener('diario:render',aoDesenhar);for(const ev of ['wheel','touchstart','keydown'])w.removeEventListener(ev,para)},6000);requestAnimationFrame(()=>{leva();for(const ms of [120,400,900,1600,2500,4000,5800])setTimeout(leva,ms);const l=acha();const alvo=l?.querySelector('input[data-chk]:not(:checked)')||l?.querySelector('input[data-chk]');alvo?.focus({preventScroll:true})})}
 w.addEventListener('click',e=>{const b=e.target.closest?.('[data-dt393-route],[data-navroute],[data-tab],[data-org-hist],[data-dt414-go],[data-a="new"]');if(!b)return;if(b.matches('[data-a="new"]')){if(w.DIARIO_DEMO)return;const state=rawGate();if(state?.tipo==='manha'){e.preventDefault();e.stopImmediatePropagation();allowGate=true;gateAtualiza();const box=d.querySelector('#gateov .gc');box?.insertAdjacentHTML('beforeend','<button type="button" class="btn s" data-rotina-consultar>Continuar consultando o mercado</button>');return}allowGate=false;return}if(b.hasAttribute('data-org-hist'))return;const dest=b.dataset.dt393Route||b.dataset.navroute||b.dataset.tab||b.dataset.dt414Go;if(!dest)return;const canonical=M.route(dest);if(canonical!==dest||dest==='analises'||dest==='dia:hist'){e.preventDefault();e.stopImmediatePropagation();navigate(dest==='dia:hist'?'ops:historico':canonical)}else{allowGate=false;d.getElementById('gateov')?.remove()}},true);
 d.addEventListener('toggle',e=>{const node=e.target;if(node.matches?.('#app:not(.v503-fantasma) details[id]:not(#rebalanceamento-carteira-v694)')&&node.isConnected)C.set('details:'+current()+':'+node.id,node.open)},true);
 let scrollScheduled=false;w.addEventListener('scroll',()=>{if(scrollScheduled)return;scrollScheduled=true;requestAnimationFrame(()=>{scrollScheduled=false;C.set('scroll:'+current(),Math.max(0,scrollY))})},{passive:true});
 d.addEventListener('visibilitychange',()=>{if(d.hidden)saveContext()});
 const original=w.DIARIO_NAV?.navigate;if(original){navTroca=r=>original.call(w.DIARIO_NAV,r);w.DIARIO_NAV.navigate=function(route){return navigate(route==='dia:hist'?'ops:historico':route)}}
 try{if(typeof jrVer==='function'){const originalEdition=jrVer;jrVer=function(){const value=originalEdition.apply(this,arguments);return value?w.DiarioRelatorios.capture('jornal',value).conteudo:value}}}catch(e){}
 d.addEventListener('keydown',e=>{const b=e.target.closest?.('[role=tablist] [role=tab]');if(!b||!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;const tabs=[...b.closest('[role=tablist]').querySelectorAll('[role=tab]:not([hidden])')];if(!tabs.length)return;const i=tabs.indexOf(b),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;e.preventDefault();tabs[next].focus();tabs[next].click()});
 rendered();gateAtualiza();
})(window,document);
