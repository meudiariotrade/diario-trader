/* Conferência de cobertura, sem alterar alíquotas ou somar bases diferentes. */
(function(w,d){'use strict';
 // v1805: mês na tela como 12/2026 (aparecia "Mês 2026-12" e "Vendido (2026-12)").
 const mesBR=m=>/^\d{4}-\d{2}$/.test(String(m||''))?String(m).slice(5,7)+'/'+String(m).slice(0,4):String(m||'');
 w.irCobertura=function(month){return w.DiarioDominios.fiscalCoverage(month,S.trades||[],S.ir?.notas||[],S.ir?.conferencia?.[month]||{})};
 function html(){const notes=S.ir?.notas||[],months=[...new Set([...notes.map(n=>String(n.d||'').slice(0,7)),...(S.trades||[]).map(t=>String(t.dtx||t.dt||'').slice(0,7))])].filter(m=>/^\d{4}-\d{2}$/.test(m)).sort().reverse().slice(0,12);return `<section class="card" id="ir-cobertura"><h2>Base da apuração</h2><p class="sm mut">Importar uma nota não confirma a cobertura do mês. A estimativa do diário e as notas importadas são bases independentes e não são somadas. Alíquotas e cálculos existentes foram preservados.</p>${months.map(m=>{const s=w.irCobertura(m);return `<div class="card"><b>${esc(mesBR(m))} · ${esc(s.estado)}</b><p class="sm">${s.notas} nota(s) · ${s.operacoes} operação(ões) no diário${s.semVinculo.length?' · '+s.semVinculo.length+' sem vínculo explícito a uma nota':''}</p>${s.notas&&!s.conferida?`<button class="btn s" type="button" data-ir-conferir="${m}">Ver cobertura e conferir</button>`:''}</div>`}).join('')||'<p>Importe as notas e confira o período antes de tratar valores como apuração conferida.</p>'}</section>`}
 // Indicador exclusivamente visual: reutiliza irCalc().out (mesma base da Apuração mensal).
 let mesIsencao='';
 function barraIsencao(){
   const hoje=loc().slice(0,7),apuracoes=irCalc().out;
   const meses=[...new Set([hoje,...apuracoes.map(x=>x.m)])].sort().reverse();
   if(!meses.includes(mesIsencao))mesIsencao=hoje;
   const apuracao=apuracoes.find(x=>x.m===mesIsencao);
   const vendas=Math.max(0,Number(apuracao?.rows?.find(x=>x.k==='A')?.vendas||0));
   const restante=Math.max(0,20000-vendas),acima=vendas>20000;
   const percentual=Math.min(100,vendas/20000*100);
   const cor=acima?'#EF4444':vendas>16000?'#C9A66B':'#10B981';
   const opcoes=meses.map(m=>{const nome=new Date(m+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'short',year:'numeric'});return '<option value="'+m+'"'+(m===mesIsencao?' selected':'')+'>'+esc(nome)+'</option>'}).join('');
   return '<section aria-label="Isenção Swing Trade Ações" style="background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:8px;padding:12px;margin:0 0 12px;min-width:0">'
     +'<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px"><b style="font-size:13px">Isenção Swing Trade Ações (Teto R$ 20.000/mês)</b>'
     +'<label class="sm" style="display:flex;align-items:center;gap:6px">Mês <select data-ir-isencao-mes style="min-height:40px;min-width:180px;max-width:220px;font-variant-numeric:tabular-nums">'+opcoes+'</select></label></div>'
     +'<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;margin:8px 0;font-variant-numeric:tabular-nums;font-size:12px">'
     +'<span>Vendido no mês <b>'+money(vendas)+'</b></span><span>Margem isenta <b>'+money(restante)+'</b></span></div>'
     +'<div role="progressbar" aria-label="Vendas de ações à vista no mês em relação ao teto de R$ 20 mil" aria-valuemin="0" aria-valuemax="20000" aria-valuenow="'+Math.min(20000,vendas)+'" style="height:7px;background:var(--bg);border:1px solid var(--bd);border-radius:4px;overflow:hidden">'
     +'<div style="height:100%;width:'+percentual.toFixed(2)+'%;background:'+cor+';border-radius:4px"></div></div>'
     +(acima?'<div class="sm" style="color:#EF4444;margin-top:6px">Teto ultrapassado: mês sem isenção nas vendas de ações à vista.</div>':'')
     +'</section>';
 }
 function blocoExterior(){
   const trades=Array.isArray(S.trades)?S.trades:[];
   const ano=String(mesIsencao||loc().slice(0,7)).slice(0,4);
   const mes=String(mesIsencao||loc().slice(0,7));
   const ehCripto=t=>/USDT$|USD$|^BTC|^ETH|^SOL|^BNB|^XRP/i.test(String(t?.ativo||''));
   const ehEua=t=>!ehCripto(t)&&/^[A-Z]{1,5}$/.test(String(t?.ativo||'').toUpperCase())&&!/^(WIN|WDO|IND|DOL|DI1)/i.test(String(t?.ativo||''));
   let pnlEua=0,nEua=0,vendasCr=0,pnlCr=0,nCr=0;
   for(const t of trades){
     const d=String(t.dtx||t.dt||'');
     const c=typeof calc==='function'?calc(t):{net:0};
     const net=Number(c?.net||0),vol=Math.abs(Number(t.exit||t.entry||0)*Number(t.qty||0));
     if(ehEua(t)&&d.slice(0,4)===ano){nEua++;pnlEua+=net;}
     if(ehCripto(t)&&d.slice(0,7)===mes){nCr++;pnlCr+=net;if(Number(t.exit)>0)vendasCr+=vol;}
   }
   const irEuaEst=pnlEua>0?pnlEua*0.15:0;
   const pctCr=Math.min(100,(vendasCr/35000)*100),corCr=vendasCr>35000?'#EF4444':vendasCr>28000?'#C9A66B':'#10B981';
   return '<section aria-label="Imposto Exterior e Cripto" style="background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:8px;padding:12px;margin:0 0 12px;min-width:0">'
     +'<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px"><b style="font-size:13px">Exterior (EUA · Lei 14.754) &amp; Criptomoedas</b><span class="sm mut">Ano '+esc(ano)+' · Mês '+esc(mesBR(mes))+'</span></div>'
     +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:8px;font-size:12px">'
     +'<div style="padding:8px;border:1px solid var(--bd);border-radius:6px"><b>EUA · Ações/ETFs (15% anual)</b><div class="sm mut" style="margin:3px 0">Apuração anual na Declaração (sem isenção mensal de R$ 35k; compensa prejuízo no exterior).</div>'
     +'<div>Operações ('+esc(ano)+'): <b>'+nEua+'</b> · Resultado: <b>'+money(pnlEua)+'</b> · IR est. 15%: <b>'+money(irEuaEst)+'</b></div></div>'
     +'<div style="padding:8px;border:1px solid var(--bd);border-radius:6px"><b>Cripto · Isenção R$ 35.000/mês (BR)</b><div class="sm mut" style="margin:3px 0">Corretoras nacionais isentas até R$ 35k vendidos/mês; corretoras no exterior seguem 15% anual (Lei 14.754).</div>'
     +'<div>Vendido ('+esc(mesBR(mes))+'): <b>'+money(vendasCr)+'</b> ('+nCr+' op.) · Resultado: <b>'+money(pnlCr)+'</b></div>'
     +'<div style="height:6px;background:var(--bg);border:1px solid var(--bd);border-radius:4px;overflow:hidden;margin-top:5px"><div style="height:100%;width:'+pctCr.toFixed(1)+'%;background:'+corCr+'"></div></div></div>'
     +'</div></section>';
 }
 d.addEventListener('change',e=>{const campo=e.target.closest?.('[data-ir-isencao-mes]');if(campo){mesIsencao=campo.value;render()}});
 const original=vImposto;vImposto=function(){const result=original.apply(this,arguments);if((w.VW?.IR||VW.IR||'ap')!=='ap')return result;/* v599: a base da apuração fica logo abaixo do painel de prejuízos */const marca='<!--ir-painel-fim-->';return barraIsencao()+blocoExterior()+(result.includes(marca)?result.replace(marca,marca+html()):html()+result)};
 d.addEventListener('click',e=>{const b=e.target.closest('[data-ir-conferir],[data-ir-confirmar]');if(!b)return;e.preventDefault();if(b.dataset.irConferir){const month=b.dataset.irConferir,notes=(S.ir?.notas||[]).filter(n=>String(n.d).slice(0,7)===month),trades=(S.trades||[]).filter(t=>String(t.dtx||t.dt||'').slice(0,7)===month);const dialog=d.createElement('dialog');dialog.className='wf-dialog';dialog.innerHTML=`<h2>Conferir ${esc(mesBR(month))}</h2><p>Compare com suas notas e extratos completos do mês. A confirmação é uma declaração sua de cobertura, não uma validação tributária automática.</p><h3>Notas importadas</h3><ul>${notes.map(n=>`<li>${esc(n.d)} · ${esc(n.cor||n.corretora||'Corretora não informada')} · ${esc(n.id||n.numero||'Sem número')}</li>`).join('')}</ul><h3>Operações no diário</h3><ul>${trades.map(t=>`<li>${esc(String(t.dtx||t.dt).slice(0,10))} · ${esc(t.ativo)} · ${esc(t.qty)} unidade(s)</li>`).join('')}</ul><label><input type="checkbox" id="ir-declaracao"> Conferi que todas as operações e custos do mês estão nas notas importadas.</label><p class="sm">Uma nova importação ou edição invalida esta confirmação.</p><div class="wf-actions"><button class="btn" type="button" data-ir-confirmar="${month}" disabled>Confirmar cobertura do mês</button><button class="btn s" type="button" data-ir-fechar>Voltar</button></div>`;dialog.addEventListener('close',()=>dialog.remove());dialog.querySelector('#ir-declaracao').addEventListener('change',event=>dialog.querySelector('[data-ir-confirmar]').disabled=!event.target.checked);dialog.querySelector('[data-ir-fechar]').onclick=()=>dialog.close();d.body.append(dialog);dialog.showModal();return}const month=b.dataset.irConfirmar,dialog=b.closest('dialog');if(!dialog?.querySelector('#ir-declaracao')?.checked)return;const state=w.irCobertura(month);if(!state.notas)return;S.ir??={};S.ir.conferencia??={};S.ir.conferencia[month]={fingerprint:state.fingerprint,conferido_em:new Date().toISOString(),por:'declaracao_usuario'};save();dialog.close();render()});
})(window,document);
