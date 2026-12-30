/* Aba principal: pesquisa, histórico recuperável e estudo. Credenciais ficam na sessão existente.
 * Onda E (E1): as sub-abas legadas de UI `screenTab` ('br'/'us') não possuem mais botão no menu ativo
 * (substituídas por Research › Rankings em analises-plus.js); manter apenas a camada de dados `DiarioScreeners`
 * (top10, enriquecerSEC, universo, observados, abaixoDoTeto) consumida pelos módulos ativos. */
(function(w,d){'use strict';
 const M=w.DiarioAnalisesModelo,E=M.escape,owner=()=>typeof SESS!=='undefined'&&SESS?SESS.uid:'local';
 let valuationRows=null,valuationLoading=false;
 let screenTab='pesquisa'; let account=owner(),jobs=[],current=null,busy=false,message='',input='ANALISE PETR4',loading=false,controller=null,loadedFor='',runId=0,premissas={wacc:'',crescimento:'',perpetuidade:'',anos:'5'};
 const context=()=>w.DiarioContexto;
 const fmt=t=>t?new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não informado';
 // v621: logos circulares (AssetLogo) e carteira automática
 const logos=(tks,tam)=>(Array.isArray(tks)?tks:[]).slice(0,4).map(t=>{try{return w.DiarioLogos?w.DiarioLogos.html(t,tam):''}catch{return ''}}).join('');
 function comCarteira(txt){const t=String(txt||'').trim();if(!/^CARTEIRA\s*$/i.test(t))return t;let tks=[];try{tks=[...new Set((pfCalc().pos||[]).map(p=>String(p.tk||'').toUpperCase().replace(/\.SA$/,'').replace(/F$/,'')).filter(x=>/^[A-Z]{4}\d{1,2}$/.test(x)||/^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(x)))].slice(0,12)}catch{}if(!tks.length)throw Error('Sua aba Carteira não tem ativos. Escreva, por exemplo: CARTEIRA IAU, BOVA11, PETR4.');return 'CARTEIRA '+tks.join(', ')}
 const update=()=>{if(typeof tab!=='undefined'&&tab==='analises'){const root=d.querySelector('#an-root');if(root){/* v1687: quem está digitando não perde o campo quando os dados chegam e a tela redesenha */const at=d.activeElement,foco=at?.id&&root.contains(at)&&at.matches('input,textarea')?{id:at.id,v:at.value,a:at.selectionStart,b:at.selectionEnd}:null;w.DiarioScrollAbas?.capture(root);root.outerHTML=view();w.DiarioScrollAbas?.restore(d.getElementById('an-root'));const novo=foco&&d.getElementById(foco.id);if(novo){novo.focus({preventScroll:true});try{if(novo.value===foco.v&&foco.a!=null)novo.setSelectionRange(foco.a,foco.b)}catch(_){}}}afterRender();try{d.dispatchEvent(new CustomEvent('diario:analises-render'))}catch(_){}}};
 function syncAccount(){const now=owner();if(now===account)return;controller?.abort();runId++;account=now;jobs=[];current=null;busy=false;loading=false;loadedFor='';input=context()?.get('analises.comando')||'ANALISE PETR4';message='';premissas=context()?.get('analises.premissas')||{wacc:'',crescimento:'',perpetuidade:'',anos:'5'}}
 const PESQUISA_EDGE='https://diario-trader.lucianosilva43567.workers.dev/v1/pesquisa';
 // v1063: a Pesquisa roda só na Cloudflare (sem reserva no Supabase, a pedido do dono do app).
 async function pesquisaDestino(c,signal){if(signal.aborted)throw new DOMException('Abortado','AbortError');return PESQUISA_EDGE}
 async function api(body){const uid=owner(),c=cfg();if(!SESS||!c)throw Error('Entre na sua conta (Mais → Conta) para pesquisar e salvar o histórico.');await tok();if(uid!==owner())throw Error('A conta mudou. A resposta foi descartada.');const ac=new AbortController();controller=ac;const timer=setTimeout(()=>ac.abort(),65000);try{const destino=await pesquisaDestino(c,ac.signal);if(uid!==owner())throw Error('A conta mudou. A resposta foi descartada.');const r=await fetch(destino,{method:'POST',headers:{'Content-Type':'application/json',apikey:c.key,Authorization:'Bearer '+SESS.at},body:JSON.stringify(body),signal:ac.signal});const value=await r.json();if(uid!==owner())throw Error('A conta mudou. A resposta foi descartada.');if(!r.ok)throw Object.assign(Error(value.erro||'Não foi possível consultar a pesquisa.'),{status:r.status});w.DiarioDiagnostico?.recover({endpoint:'pesquisa'});return value}finally{clearTimeout(timer);if(controller===ac)controller=null}}
 /* v1696: o relatório usa o mesmo preço, yield e setor que o app mostra nessa hora. */
 async function foto1696(tks){const l=(tks||[]).slice(0,12);if(!l.length||!w.DiarioAnalisesPlus?.precosAgora)return null;await w.DiarioAnalisesPlus.precosAgora(l);const o={};
  for(const t of l){const br=/^[A-Z]{4}\d{1,2}$/.test(t);let q=null,av=null,us=null;if(!br)try{us=await w.DiarioAnalisesPlus.linhaUS?.(t)}catch(_){}try{q=w.DiarioDados?.preco?.(t,br?'BR':'US')||null}catch(_){}try{av=br?w.DiarioAnalisesPlus.avaliarAtivo(t):null}catch(_){}
   if(!(q?.px>0))continue;o[t]={px:q.px,em:q.at||null,d1:Number.isFinite(q.d1)?q.d1:null,fonte:String(q.fonte||'').slice(0,20)};if(av?.reguaDura){o[t].fin=av.setorPerfil?.id==='bancos_seguros';o[t].setor=String(av.setorPerfil?.nome||'').slice(0,40);if(Number.isFinite(av.dy))o[t].dy=av.dy}
   /* v1697: os fundamentos dos Rankings vão junto; assim os dois PDFs saem da mesma base. */
   const b=av?.raw||us,n=v=>{const x=Number(v);return v!=null&&Number.isFinite(x)?x:null};if(b&&(av?.reguaDura||us)){const pb=n(b.preco_referencia),k=us&&pb>0?q.px/pb:1,mul=(v,f)=>n(v)==null?null:n(v)*f;
    o[t].fund={pl:mul(b.pl,k),pvp:mul(b.pvp,k),ev:n(b.ev_ebitda),roe:n(b.roe),roic:n(b.roic),ml:n(b.margem_liquida??b.net_margin),me:n(b.margem_ebitda??b.ebitda_margin),de:n(b.div_liq_ebitda??b.net_debt_ebitda),base:String(b.data_competencia_balanco||b.updated_at||'').slice(0,10),med:w.DiarioAnalisesPlus.medianasSetor?.(t)||null};
    if(br)try{const FC=w.DiarioFichasCompletas;await FC?.carregar?.('br');/* v1697: proventos oficiais da B3 pela data com, 12 meses */const hj=new Date().toISOString().slice(0,10),de=new Date(Date.now()-365*864e5).toISOString().slice(0,10),L=(FC?.proventosBr?.(t)||[]).filter(p=>p.com>de&&p.com<=hj&&p.v>0);if(L.length&&Date.now()-Date.parse(FC.dados?.br?.gerado_em||0)<10*864e5)o[t].prov12=Math.round(L.reduce((s,p)=>s+p.v,0)*1e4)/1e4}catch(_){}
    /* v1699: a ficha oficial vai junto; o servidor refaz os indicadores e as provas com ela. */
    if(br)try{await w.DiarioDados?.carregarFiscal?.();const f=w.DiarioDados?.fichaFiscal?.(t);if(f&&w.DiarioFiscal)o[t].cert={ficha:w.DiarioFiscal.limparFicha(f),tv:w.DiarioFiscal.segundaFonte(b)}}catch(_){}
    else if(w.DiarioFiscal&&us){o[t].us=w.DiarioCertificadoPDF?.linhaUS?.(us)||null;const f=w.DiarioDados?.fichaFiscalUS?.(t);if(f&&w.DiarioFiscal.fichaServe(f,o[t].us))o[t].usf=w.DiarioFiscal.limparFicha(f)}
    if(us&&!o[t].setor)o[t].setor=String(us.setor||'').slice(0,40);if(us&&n(us.dividend_yield)!=null)o[t].dy=n(us.dividend_yield)/k}}
  try{const M=w.DiarioDados?.macro,v=k=>{const x=Number(M?.[k]?.()?.v);return Number.isFinite(x)?x:null};o._macro={selic:v('selic'),ipca12:v('ipca12'),fed:v('fed'),us10y:v('us10y')};const T=M?.taxas?.();if(T)o._taxas=Object.fromEntries(Object.entries(T).map(([k,t])=>[k,{v:t.v,data:t.data,st:t.st}]))}catch(_){}
  return Object.keys(o).some(k=>k[0]!=='_')?o:null}
 function remember(job){if(!job)return;current=job;jobs=[job,...jobs.filter(x=>x.id!==job.id)].slice(0,30);context()?.set('analises.trabalho',job.id)}
 async function history(){syncAccount();if(loading||!SESS||w.DIARIO_DEMO)return;loading=true;update();try{const r=await api({acao:'listar'});jobs=r.trabalhos||[];if(!current){const id=context()?.get('analises.trabalho');current=jobs.find(x=>x.id===id)||null}loadedFor=owner();message=''}catch(e){message=e.message}finally{loading=false;update()}}
 async function run(id){if(busy)return;syncAccount();if(conselhoModo==='especialistas')cmdOrigem1507='';busy=true;message='';const seq=++runId;update();try{let job;if(id){const r=await api({acao:'status',id});job=r.trabalho}else{const cmdTxt=comCarteira(input);const pc1531=M.command(cmdTxt);if(pc1531.auditoria){/* v1531: auditoria não cria trabalho no servidor */message='';void perguntarNaAba1507(String(input||'').trim(),{titulo:'Auditoria técnica: '+pc1531.tickers[0]});return}const newId=crypto.randomUUID(),foto=await foto1696(pc1531.tickers);const r=await api({acao:'criar',id:newId,comando:cmdTxt,...(foto?{foto}:{}),premissas:['wacc','crescimento','perpetuidade'].some(k=>premissas[k]!=='')?Object.fromEntries(Object.entries(premissas).filter(([,v])=>v!=='').map(([k,v])=>[k,k==='anos'?Number(v):Number(String(v).replace(',','.'))/100])):{}});job=r.trabalho}remember(job);update();let count=0;while(!['concluido','cancelado'].includes(job.status)&&count++<18&&seq===runId){const r=await api({acao:'avancar',id:job.id});if(r.ocupado){message='Esta etapa já está sendo processada. O histórico permite atualizar e retomar.';break}job=r.trabalho;remember(job);update()}if(job.status==='concluido')message='Análise salva. Confira a data dos dados e as lacunas.'}catch(e){if(seq!==runId)return;message=e.name==='AbortError'?'A conexão foi interrompida. Use Atualizar histórico e Retomar; as etapas salvas permanecem disponíveis.':e.message;if(current&&current.status!=='concluido')remember({...current,status:'falhou',erro:message});w.DiarioDiagnostico?.incident({endpoint:'pesquisa',ativo:current?.comando?.tickers?.join(','),tentativa:current?.tentativas||1,mensagem:message,estado:'falhou'})}finally{if(seq===runId){busy=false;update()}}}
 function quiz(result){const q=result.questao,a=result.avaliacao;return `<section class="an-section"><p class="an-kicker">QUESTÃO ORIGINAL · ${E(q.modulo)} · ${E(q.tema||'Prática')}</p><h3>${E(q.enunciado)}</h3><div class="an-answers">${q.alternativas.map((text,i)=>`<button type="button" data-an-answer="${i}" ${a||busy?'disabled':''} class="${a?.correta===i?'an-correct':''}"><b>${'ABCDE'[i]}</b><span>${E(text)}</span></button>`).join('')}</div>${a?`<div role="status"><h3>${a.acertou?'Resposta correta':'Vamos revisar este ponto'}</h3><p>Gabarito: ${'ABCDE'[a.correta]} · sua resposta: ${'ABCDE'[a.resposta]}</p>${M.markdown(a.explicacao)}${a.calculo?`<p><b>Cálculo</b></p>${M.markdown(a.calculo)}`:''}</div><button class="btn" type="button" data-an-next="${E(q.modulo)}">Próxima questão</button>`:'<p>Escolha uma alternativa. A correção aparece depois da resposta.</p>'}</section>`}
 function performance(){const graded=jobs.filter(x=>x.resultado?.avaliacao);if(!graded.length)return '';const rows=['CB','CG1','CT1'].map(mod=>{const set=graded.filter(x=>x.resultado.questao?.modulo===mod),hit=set.filter(x=>x.resultado.avaliacao.acertou).length;return {mod,n:set.length,hit,rate:set.length?hit/set.length:null}});const weak=rows.filter(x=>x.n&&x.rate<.7);return `<details class="an-section"><summary>Desempenho por módulo · histórico recente</summary><div class="an-table"><table><thead><tr><th>Módulo</th><th>Acertos</th><th>Aproveitamento</th></tr></thead><tbody>${rows.map(x=>`<tr><th>${x.mod}</th><td>${x.hit}/${x.n}</td><td>${x.n?Math.round(x.rate*100)+'%':'Sem respostas'}</td></tr>`).join('')}</tbody></table></div><p>${weak.length?'Pontos para revisar: '+weak.map(x=>x.mod).join(', '):'Continue respondendo para identificar seus pontos de revisão.'} · Amostra: até 30 trabalhos recentes.</p></details>`}
 /* v1295: Livermore → Swing Trade. O usuário define gatilho, stop, alvos e se exige o OBV; o Research monitora no pregão. */
 const SWF={};
 function swingForm(job){
  const modo=String(job?.comando?.modo||'').toUpperCase(),tks=job?.comando?.tickers||[];
  if(modo!=='TECNICO'||tks.length!==1||!w.DiarioResearchTeses?.adicionarSetupManual)return '';
  const tk=String(tks[0]).toUpperCase(),f=SWF[tk]||{dir:'buy'},er=f.erros||{};
  const campo=(k,lbl,ph)=>`<label for="an-swf-${k}">${lbl}<input id="an-swf-${k}" type="number" inputmode="decimal" step="0.01" min="0" data-an-swf="${k}" value="${E(f[k]??'')}" placeholder="${E(ph)}"${er[k]?` aria-invalid="true" aria-describedby="an-swf-${k}-erro"`:''}></label>${er[k]?`<small id="an-swf-${k}-erro" class="an-swf-erro" role="alert">${E(er[k])}</small>`:''}`;
  const venda=f.dir==='sell';
  const es=f.esticamento?.esticado&&((f.esticamento.esticado==='acima'&&!venda)||(f.esticamento.esticado==='abaixo'&&venda))?`<p class="an-swf-aviso">⚠ ${E(f.esticamento.texto)}</p>`:'';
  return `<section class="an-section an-swf" aria-labelledby="an-swf-tit" data-an-swf-tk="${E(tk)}"><h3 id="an-swf-tit">Enviar ${E(tk)} para o Swing Trade</h3><p class="an-swf-sub">Você define os níveis; o Research abre a operação quando o preço ${venda?'perder':'romper'} o gatilho durante o pregão e descarta o setup se o stop for atingido antes.</p>
<div class="an-swf-dir" role="group" aria-label="Direção"><button type="button" class="${!venda?'on':''}" aria-pressed="${!venda}" data-an-swf-dir="buy">Compra</button><button type="button" class="${venda?'on':''}" aria-pressed="${venda}" data-an-swf-dir="sell">Venda</button></div>
<div class="an-swf-grid">${campo('gatilho',venda?'Gatilho: perder (R$)':'Gatilho: romper (R$)','ex.: 16,30')}${campo('stop','Stop (R$)','ex.: 15,40')}${campo('alvo1','Alvo 1 (R$)','ex.: 17,60')}${campo('alvo2','Alvo 2 (R$, opcional)','ex.: 18,60')}</div>
<label class="an-swf-obv"><input type="checkbox" data-an-swf="exigeObv"${f.exigeObv?' checked':''}> Só entrar com confirmação do OBV (${venda?'abaixo da MM20 e caindo':'acima da MM20 e subindo'} em 5 pregões)</label>
${f.obv?`<p class="an-swf-sub">OBV agora: ${(venda?f.obv.venda:f.obv.compra)?'✓ confirma':'✗ não confirma'} (${f.obv.acima_mm20?'acima':'abaixo'} da MM20, ${f.obv.subindo_5d?'subindo':'caindo'} em 5 pregões).</p>`:''}${es}
<div class="an-swf-acts"><button type="button" class="btn s" data-an-swf-sugerir ${f.busy?'disabled':''}>${f.busy==='sugerir'?'Lendo gráfico…':'Sugerir níveis pelo gráfico'}</button><button type="button" class="btn an-conselho-cta" data-noclaro data-an-swf-enviar ${f.busy?'disabled':''}>Enviar para o Swing</button>${f.enviado?'<button type="button" class="btn s" data-an-swf-abrir>Abrir Swing Trade</button>':''}</div>
<p class="an-swf-status" role="status" aria-live="polite">${E(f.msg||'')}</p></section>`;
 }
 function vereditoMotorConselho1604(tk){
 try{
  const t=String(tk||'').toUpperCase().trim();if(!t)return '';
  const sin=w.DiarioResearchTeses?.sinaisTecnico?.()||[];
  const m=sin.find(x=>x&&String(x.ticker||'').toUpperCase()===t);
  if(!m)return '';
  const cor=m.dir==='buy'?'#4ade80':'#f87171',lbl=m.dir==='buy'?'▲ COMPRA':'▼ VENDA';
  return '<div class="an-notice" style="border-left:3px solid '+cor+';margin:8px 0"><b>Fonte única · Motor Vivo:</b> <span style="color:'+cor+';font-weight:700">'+lbl+'</span> '+E(t)+' · Nota '+E(m.nota??'—')+' · Gatilho '+E(m.gatilho??'—')+' · Stop '+E(m.stop??'—')+' · Alvo 1 '+E(m.alvo1??'—')+'</div>';
 }catch(_){return '';}
}
function report(){
  const job=activeJob();
  if(!job){
   const m=membroAtivo();
   return `<p class="an-empty-slim">Nenhum parecer de <b>${E(m.nome)}</b> aberto agora. Faça uma consulta acima ou abra o <b>Histórico de pareceres</b> abaixo.</p>`;
  }
  const result=job.resultado,st=w.DiarioDominios.jobState(job);
  const cleanReport=(txt)=>{
   let out=String(txt||'').replace(/^.*(?:_IA:|Referências do Cérebro usadas:|Leitura automática do código|A leitura da IA não foi validada)[^\n]*$/gim,'');
   const modo=String(job?.comando?.modo||'').toUpperCase();
   const cmdTxt=String(job?.comando?.texto||'').toUpperCase();
   const isFund=(modo==='ANALISE'||modo==='RESULTADO'||(conselhoId==='graham'&&modo!=='TECNICO'))&&!/\bT[EÉ]CNIC/i.test(cmdTxt);
   if(isFund){
    out=out.replace(/(?:^|\n)#{2,4}\s*(?:\d+\.\s*)?(?:Teoria de Dow|Ondas de Elliott|Price action|An[aá]lise t[eé]cnica|Contexto para op[cç][oõ]es)[^\n]*[\s\S]*?(?=\n#{1,4}\s|\n---|\nData dos dados:|$)/gi,'\n');
   }
   if(modo==='TECNICO'||conselhoId==='livermore'){
    out=out
     .replace(/(?:^|\n)#{2,4}\s*(?:Indicadores\s*\(motor central\)|Fibonacci rotulado|Fibonacci do motor central[^\n]*|Confer[eê]ncia entre m[oó]dulos)\s*\n[\s\S]*?(?=\n#{1,4}\s|\nData dos dados:|$)/gi,'\n')
     .replace(/^.*(?:_Assinatura da s[eé]rie:|https?:\/\/query[12]\.finance\.yahoo\.com\/\S+|\{"A"\s*:\s*[\d.-]+\s*,\s*"B"\s*:\s*[\d.-]+\}).*$/gim,'');
   }
   return out.replace(/\n{3,}/g,'\n\n').trim();
  };
  const reportMd=result?.texto?cleanReport(result.texto):'';
  return `<section class="an-section an-current"><div class="an-result-head"><div><p class="an-kicker">${E(st.estado.toUpperCase())}</p><h3 class="an-title-logos">${logos(job.comando?.tickers,26)}<span>${E(job.comando?.texto||'Análise')}</span></h3><small>Atualizado em ${fmt(job.atualizado)} · horário de Brasília</small></div><div class="an-actions">${reportMd?'<button class="btn s" type="button" data-an-export="md">Salvar texto</button><button class="btn s" type="button" data-an-export="print">Imprimir / PDF</button>':''}${!st.terminal&&!busy?'<button class="btn s" type="button" data-an-resume>Retomar</button><button class="btn s" type="button" data-an-cancel>Cancelar trabalho</button>':''}</div></div>${!result?`<ol class="an-steps">${['Coletar dados reais (B3/EUA)','Calcular indicadores','Redigir e salvar'].map((label,i)=>`<li class="${job.etapa>i?'done':job.etapa===i?'active':''}">${label}${i===1?' · um ativo por etapa':''}</li>`).join('')}</ol><p>${E(job.erro||'As etapas concluídas são salvas para retomada. A consulta pode levar alguns minutos.')}</p>${!busy?'<button class="btn" type="button" data-an-resume>Retomar esta análise</button>':''}`:result.questao?quiz(result):`<p class="an-data-note">Pesquisa: ${fmt(result.consultado_em)} · geração: ${fmt(result.gerado_em)}</p><div class="an-report">${M.markdown(reportMd)}${(job?.comando?.tickers||[]).map(t=>w.DiarioInteligenciaEtapa2?.fundamental?.(String(t).toUpperCase())||'').join('')}</div>${swingForm(job)}`}${result?.sugestoes?'<div id="an-search-suggestions"></div>':''}</section>`}
 let conselhoId='graham',cerebroBusy=false,cerebroOut='',cerebroFor='',conselhoModo='especialistas',cmdOrigem1507='',aureaAba1507=null,mesaReuniao1507=null,rascunho1507={},mesaTk='PETR4',dueloA='PETR4',dueloB='VALE3',histOpen=false,histOnlyMember=true;
 const CONSELHO=w.DiarioConselhoCatalogo?.MAPA||{
  graham:{id:'graham',mono:'G',nome:'Graham',papel:'Analista Fundamentalista',titulo:'Graham — Dossiê de Empresas',sub:'Balanços, valuation e margem de segurança. Fontes e datas auditáveis em cada parecer.',cmd:'ANALISE PETR4',cta:'Consultar Graham',tema:'valuation margem de segurança balanço dividendos preço justo Graham'},
  helmer:{id:'helmer',mono:'H',nome:'Helmer',papel:'Estratégia · 7 Powers',titulo:'Helmer — 7 Powers & Vantagem Competitiva',sub:'Framework 7 Powers de Hamilton Helmer: identifica quais dos 7 poderes protegem o lucro (Benefício + Barreira) e o risco de erosão.',cmd:'@helmer Analise os 7 Powers (benefício, barreira e risco de erosão) de WEGE3',cta:'Consultar Helmer',tema:'Hamilton Helmer 7 Powers vantagem competitiva fosso moat economias de escala efeito de rede custos de troca contraposicionamento marca recurso exclusivo poder de processo'},
  livermore:{id:'livermore',mono:'L',nome:'Livermore',papel:'Estrategista Técnico',titulo:'Livermore — Leitura Técnica & Fear-Setting',sub:'Tendência, médias móveis, RSI, suportes, resistências e gestão de risco com Fear-Setting (Definir · Prevenir · Reparar).',cmd:'TÉCNICO PETR4',cta:'Consultar Livermore',tema:'análise técnica tendência média móvel 200 RSI momentum rompimento suporte resistência stop gestão de risco'},
  munger:{id:'munger',mono:'M',nome:'Munger',papel:'Crítico de Teses',titulo:'Munger — Advogado do Diabo & Fear-Setting',sub:'Inversão, vieses, negação otimista e Fear-Setting (Pior cenário · Prevenir · Reparar · Custo da inação).',cmd:'ANALISE PETR4',cta:'Testar com Munger',tema:'modelos mentais riscos ocultos margem de segurança crítica de tese Munger fear setting'},
  markowitz:{id:'markowitz',mono:'Mk',nome:'Markowitz',papel:'Gestor de Portfólio',titulo:'Markowitz — Diagnóstico da Carteira',sub:'Risco, correlação, concentração setorial e equilíbrio entre ativos.',cmd:'CARTEIRA',cta:'Consultar Markowitz',tema:'alocação de carteira diversificação risco correlação Markowitz'},
  schwartz:{id:'schwartz',mono:'S',nome:'Schwartz',papel:'Economista Macro',titulo:'Schwartz — Cenário & Agenda',sub:'Juros, inflação, liquidez, câmbio e decisões de bancos centrais.',cmd:'AGENDA',cta:'Consultar Schwartz',tema:'política monetária juros inflação bancos centrais cenário macroeconômico'},
  dalio:{id:'dalio',mono:'R',nome:'Dalio',papel:'Geopolítica & Dívida',titulo:'Dalio — Geopolítica, Macro/Micro & Dívida Pública',sub:'Grandes ciclos de dívida pública (Brasil e Mundo), geopolítica, microeconomia setorial e efeito dominó — 100% técnico e sem viés político.',cmd:'@dalio Analise a dívida pública do Brasil e dos EUA hoje e o impacto nos juros e setores',cta:'Consultar Dalio',tema:'Ray Dalio ciclos de dívida pública ordem mundial geopolítica macroeconomia microeconomia juros reais inflação'},
  dow:{id:'dow',mono:'D',nome:'Dow',papel:'Mentor de Estudos',titulo:'Dow — Formação & Simulados',sub:'Teoria de mercado, conceitos financeiros e questões no padrão CNPI.',cmd:'MODO PROVA CT1',cta:'Estudar com Dow',tema:'teoria de Dow ciclos de mercado educação financeira fundamentos'}
 };
 let macroFiscal=null,mfLoading=false;
 try{macroFiscal=JSON.parse(localStorage.getItem('dt-macro-fiscal-v914')||'null')}catch(_){}
 async function carregarMacroFiscal(force){
  if(mfLoading)return macroFiscal;
  if(!force&&macroFiscal?.brasil?.cdi_mensal?.length&&Date.now()-(macroFiscal._at||0)<6*3600000)return macroFiscal;
  mfLoading=true;
  const urls=['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-fiscal.json','./dados-publicos/macro-fiscal.json','https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/macro-fiscal'];
  for(const u of urls){
   try{const r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok)continue;const j=await r.json();
    if(j?.versao>=1&&j.brasil){macroFiscal={...j,_at:Date.now()};try{localStorage.setItem('dt-macro-fiscal-v914',JSON.stringify(macroFiscal))}catch(_){}mfLoading=false;update();return macroFiscal}}catch(_){}
  }
  mfLoading=false;return macroFiscal;
 }
 w.DiarioMacroFiscal=()=>macroFiscal;
 setTimeout(()=>carregarMacroFiscal(false),1500);
 function detectMember(cmd){
  const t=String(cmd||'').trim().toUpperCase();
  if(/^@DALIO\b/.test(t))return 'dalio';
  if(/^@HELMER\b/.test(t))return 'helmer';
  if(/^T[EÉ]CNICO\b/.test(t))return 'livermore';
  if(/^CARTEIRA\b/.test(t))return 'markowitz';
  if(/^AGENDA\b/.test(t))return 'schwartz';
  if(/^(MODO PROVA|EXPLIQUE)\b/.test(t))return 'dow';
  return conselhoId==='munger'?'munger':conselhoId==='dalio'?'dalio':conselhoId==='helmer'?'helmer':'graham';
 }
 function jobOwner(job){
  const t=String(job?.comando?.texto||'').trim().toUpperCase();
  if(/^T[EÉ]CNICO\b/.test(t))return 'livermore';
  if(/^CARTEIRA\b/.test(t))return 'markowitz';
  if(/^AGENDA\b/.test(t))return 'schwartz';
  if(/^(MODO PROVA|EXPLIQUE)\b/.test(t)||job?.resultado?.questao)return 'dow';
  return 'graham';
 }
 function jobMatchesMember(job,id){
  if(!job)return false;
  const o=jobOwner(job);
  if(id==='munger')return o==='graham';
  return o===id;
 }
 function activeJob(){
  /* v1507: pedido feito no Duelo ou na Mesa Redonda abre o parecer na própria tela. */
  if(conselhoModo!=='especialistas')return cmdOrigem1507&&cmdOrigem1507===conselhoModo?current:null;
  return jobMatchesMember(current,conselhoId)?current:null;
 }
 const membroAtivo=()=>CONSELHO[conselhoId]||CONSELHO.graham;
 function conselhoBar(){
  return '<div class="an-conselho-bar" role="group" aria-label="Especialistas do Conselho">'+Object.values(CONSELHO).map(m=>
   '<button type="button" class="an-c-pill'+(conselhoModo==='especialistas'&&conselhoId===m.id?' on':'')+'" data-an-membro="'+m.id+'"><span class="an-mono sm">'+m.mono+'</span><span><b>'+m.nome+'</b><small>'+m.papel.split(' ')[0]+'</small></span></button>'
  ).join('')+
  '<button type="button" class="an-c-pill'+(conselhoModo==='mesa'?' on':'')+'" data-an-cmodo="mesa"><span class="an-mono sm">✦</span><span><b>Mesa Redonda</b><small>Debate 3 em 1</small></span></button>'+
  '<button type="button" class="an-c-pill'+(conselhoModo==='duelo'?' on':'')+'" data-an-cmodo="duelo"><span class="an-mono sm">×</span><span><b>Duelo</b><small>Ativo vs Ativo</small></span></button>'+
  '<button type="button" class="an-c-pill" data-inv-abrir="1" title="Áurea Intelligence — Investigação Inteligente de Investimentos (BR + EUA)"><span class="an-mono sm">✦</span><span><b>Investigação</b><small>Áurea · BR + EUA</small></span></button>'+
  '<button type="button" class="an-c-pill" data-dhc-abrir="1" title="Data Health Center — Diagnóstico e Recuperação de Dados Fundamentalistas"><span class="an-mono sm">H</span><span><b>Saúde Dados</b><small>Recovery Engine</small></span></button>'+
  '</div>';
 }
 function mesaRedondaCard(){
  pedirPreco1696([mesaTk]);
  const av=w.DiarioAnalisesPlus?.avaliarAtivo?.(mesaTk);
  const badge=v=>'<span class="an-ver '+(v==='Favorável'?'ok':v==='Cautela'?'warn':'neu')+'">'+E(v)+'</span>';
  const fs=av?.fearSetting;
  const fsHtml=fs?'<div class="an-duelo-sum"><p class="an-kicker" style="margin:0">FEAR-SETTING (TIM FERRISS) · LIVERMORE &amp; MUNGER</p>'+
   '<p><b>1. Definir pior cenário:</b> '+E(fs.definir)+'</p>'+
   '<p><b>2. Prevenir:</b> '+E(fs.prevenir)+'</p>'+
   '<p><b>3. Reparar:</b> '+E(fs.reparar)+'</p>'+
   '<p><b>4. Custo da inação / Assimetria:</b> '+E(fs.inacao)+'</p></div>':'';
  const rg=av?.reguaDura||null,prof=av?.setorPerfil||rg?.profile||null;
  const reguaBadge=r=>{
   if(!r)return '';
   const v=r.vereditoReguaDura,cls=v==='aprovado'?'ok':v==='reprovado'?'warn':'neu';
   const lbl=v==='aprovado'?'Régua Dura: Aprovado':v==='reprovado'?'Régua Dura: Reprovado':'Régua Dura: Ressalvas';
   const vm=r.ventoMacro==='favoravel'?'Vento Macro: Favorável':r.ventoMacro==='contra'?'Vento Macro: Contra':'Vento Macro: Neutro';
   const vt=r.valueTrap?.risco==='alto'?' · <span class="an-ver warn">⚠ Value Trap ('+r.valueTrap.score+'/100)</span>':'';
   return '<p class="an-mesa-consenso" style="margin-top:4px"><span class="an-ver '+cls+'">'+E(lbl)+'</span> · <b>'+E(r.profile?.nome||'')+'</b> ('+E(r.profile?.riscoRotulo||'')+') · '+E(vm)+vt+'</p>';
  };
  const ctxSetor=rg?(' Enquadramento setorial: '+rg.resumo+'. Regras do setor: '+(prof?.resumo||'')+'.'):'';
  const body=!w.DiarioAnalisesPlus?.briefing?.()?'<p class="mut">Carregando dados de Rankings e Radar…</p>':
   !av?'<p class="mut">Ativo <b>'+E(mesaTk)+'</b> não encontrado na base B3 carregada. Tente um ticker como PETR4, VALE3, ITUB4 ou WEGE3.</p>':
   '<div class="an-mesa-head"><div><h3>'+logos([av.ticker],22)+'<span>'+E(av.ticker)+'</span> <small>'+E(av.empresa||'')+' · '+E(av.setor||'')+' · '+precoVivo1696(av)+'</small></h3>'+
   '<p class="an-mesa-consenso">✦ <b>Placar Áurea:</b> '+av.aurea.fav+' Favorável · '+av.aurea.neu+' Neutro · '+av.aurea.cau+' Cautela — '+E(av.aurea.resumo)+'</p>'+reguaBadge(rg)+'</div>'+
   '<div class="an-br-acts"><button type="button" class="btn s" data-an-br-cmd="ANALISE '+E(av.ticker)+'">Dossiê completo</button><button type="button" class="btn s" data-an-aurea-prompt="@helmer Analise os 7 Powers (Hamilton Helmer) de '+E(av.ticker)+' ('+E(av.empresa||av.setor||'')+') com régua dura de analista sênior:'+E(ctxSetor)+' Classifique cada um dos 7 poderes (Presente/Parcial/Ausente), explique Benefício + Barreira e o principal risco de erosão nos próximos 3 a 5 anos.">7 Powers (Helmer)</button><button type="button" class="btn s" data-an-aurea-prompt="@munger Faça o Fear-Setting completo (Definir 1-10, Prevenir, Reparar e Custo da Inação) para '+E(av.ticker)+' com régua dura de gestor de carteira:'+E(ctxSetor)+' Considere '+E(av.graham.fatos.join(', '))+'; '+E(av.livermore.fatos.join(', '))+'.">Fear-Setting (Munger)</button><button type="button" class="btn s" data-an-mesa-pdf="'+E(av.ticker)+'">PDF</button></div></div>'+
   '<div class="an-mesa-grid">'+
    '<article class="an-mesa-col"><header><b>G · Graham</b>'+badge(av.graham.veredito)+'</header><ul>'+(av.graham.fatos.map(f=>'<li>'+E(f)+'</li>').join('')||'<li>Sem múltiplos carregados.</li>')+'</ul></article>'+
    '<article class="an-mesa-col"><header><b>L · Livermore</b>'+badge(av.livermore.veredito)+'</header><ul>'+(av.livermore.fatos.map(f=>'<li>'+E(f)+'</li>').join('')||'<li>Sem indicadores técnicos carregados.</li>')+'</ul></article>'+
    '<article class="an-mesa-col"><header><b>M · Munger</b>'+badge(av.munger.veredito)+'</header><ul>'+av.munger.riscos.map(f=>'<li>'+E(f)+'</li>').join('')+'</ul></article>'+
   '</div>'+fsHtml;
  /* v1507: "Reunir O Conselho" mostra na hora que a mesa foi reunida e leva até o resultado. */
  const rn=mesaReuniao1507&&mesaReuniao1507.tk===mesaTk?mesaReuniao1507:null;
  const reuniao=rn?'<p class="an-status an-mesa-reuniao" role="status" aria-live="polite">'+(!w.DiarioAnalisesPlus?.briefing?.()?'Reunindo o Conselho sobre <b>'+E(mesaTk)+'</b>… carregando os dados.':!av?'Não achei <b>'+E(mesaTk)+'</b> na base carregada.':'✓ Conselho reunido sobre <b>'+E(av.ticker)+'</b> às '+E(new Date(rn.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}))+'. Veja a leitura de Graham, Livermore e Munger abaixo.')+'</p>':'';
  return '<section class="an-section an-briefing"><header class="an-br-head"><div><p class="an-kicker">MESA REDONDA DO CONSELHO · DEBATE 3 EM 1</p><h3>Graham, Livermore e Munger sobre o mesmo ativo</h3></div>'+
   '<div class="an-mesa-form"><input id="an-mesa-tk" value="'+E(rascunho1507['an-mesa-tk']??mesaTk)+'" placeholder="PETR4" maxlength="10" autocapitalize="characters"><button type="button" class="btn s" data-an-mesa-run="1">Reunir O Conselho</button></div></header>'+reuniao+body+
   '<p class="an-br-nota">'+(av?notaPreco1696(av):'')+'Leitura instantânea com enquadramento setorial e régua dura sobre os dados carregados no app.</p></section>';
 }
 /* v1696: preço do Conselho. Ao abrir, trocar de ativo ou gerar PDF, busca o preço de agora desses ativos; não depende de passar por Mercado. */
 const px1696={k:'',em:0};
 const hora1696=t=>{const x=Date.parse(t||'');return Number.isFinite(x)?new Date(x).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}).replace(',',''):''};
 function precoVivo1696(av){const m=av?.moeda||'R$',v=Number(av?.preco||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),A=w.DiarioPreco?.attrs;
  return A&&av?.ticker&&m==='R$'?'<span'+A(av.ticker,'BR','px',{cur:'R$'})+'>R$ '+v+'</span>':E(m+' '+v)}
 function pedirPreco1696(tks){const k=tks.join(','),n=Date.now();if(px1696.k===k&&n-px1696.em<30000)return;px1696.k=k;px1696.em=n;
  void w.DiarioAnalisesPlus?.precosAgora?.(tks)?.then?.(novo=>{if(novo&&(conselhoModo==='duelo'||conselhoModo==='mesa'||conselhoModo==='especialistas'&&['graham','livermore','munger'].includes(conselhoId)))update()})}
 function notaPreco1696(...l){const t=l.map(x=>x?.precoEm).filter(Boolean).sort()[0],tec=l.map(x=>x?.tecnicoEm).filter(Boolean).sort()[0];return t?'Preço de '+hora1696(t)+(l[0]?.precoFonte?' ('+E(l[0].precoFonte)+')':'')+(tec?'. RSI da coleta de '+hora1696(tec):'')+'. ':''}
 function dueloCard(){
  pedirPreco1696([dueloA,dueloB]);
  const d=w.DiarioAnalisesPlus?.dueloAtivos?.(dueloA,dueloB);
  const badge=v=>'<span class="an-ver '+(v==='Favorável'?'ok':v==='Cautela'?'warn':'neu')+'">'+E(v)+'</span>';
  const seloSetor=av=>{
   const r=av?.reguaDura;if(!r)return '';
   const v=r.vereditoReguaDura,cls=v==='aprovado'?'ok':v==='reprovado'?'warn':'neu';
   return '<p><b>Setor:</b> <span class="an-ver '+cls+'">'+E(v.toUpperCase())+'</span> <small>'+E(r.profile?.nome||'')+(r.valueTrap?.risco==='alto'?' · ⚠ Value Trap':'')+'</small></p>';
  };
  const body=!w.DiarioAnalisesPlus?.briefing?.()?'<p class="mut">Carregando dados da B3…</p>':
   !d?'<p class="mut">Informe dois tickers (ex.: PETR4 e PRIO3) para duelar.</p>':
   d.pendente?'<div class="an-duelo-pend">'+d.pendente.map(p=>'<p class="mut">'+(p.estado==='carregando'?'Carregando o histórico de <b>'+E(p.ticker)+'</b>…':p.estado==='invalido'?'<b>'+E(p.ticker||'?')+'</b> não é um ticker válido.':'<b>'+E(p.ticker)+'</b>: '+E(p.motivo||'sem dados para comparar')+'. Confira o código (ex.: PRIO3, B3SA3, AAPL).')+'</p>').join('')+'</div>':
   '<div class="an-duelo-grid">'+
    '<div class="an-mesa-col"><header><b>'+logos([d.a.ticker],18)+'<span>'+E(d.a.ticker)+'</span></b><small>'+precoVivo1696(d.a)+'</small></header>'+seloSetor(d.a)+'<p><b>Graham:</b> '+badge(d.a.graham.veredito)+'<br><small>'+E(d.a.graham.fatos.slice(0,4).join(' · '))+'</small></p><p><b>Livermore:</b> '+badge(d.a.livermore.veredito)+'<br><small>'+E(d.a.livermore.fatos.join(' · '))+'</small></p></div>'+
    '<div class="an-mesa-col"><header><b>'+logos([d.b.ticker],18)+'<span>'+E(d.b.ticker)+'</span></b><small>'+precoVivo1696(d.b)+'</small></header>'+seloSetor(d.b)+'<p><b>Graham:</b> '+badge(d.b.graham.veredito)+'<br><small>'+E(d.b.graham.fatos.slice(0,4).join(' · '))+'</small></p><p><b>Livermore:</b> '+badge(d.b.livermore.veredito)+'<br><small>'+E(d.b.livermore.fatos.join(' · '))+'</small></p></div>'+
   '</div>'+
   '<div class="an-duelo-sum"><p><b>G · Fundamentos:</b> vantagem <b>'+E(d.vencedorGraham)+'</b> · <b>L · Técnico:</b> vantagem <b>'+E(d.vencedorLivermore)+'</b></p><p><b>Mk · Markowitz (sua Carteira):</b> '+E(d.markowitz)+'</p>'+
   '<div class="an-br-acts"><button type="button" class="btn s" data-an-duelo-pdf="'+E(d.a.ticker)+','+E(d.b.ticker)+'">PDF Comparativo</button><button type="button" class="btn s" data-an-br-cmd="COMPARE '+E(d.a.ticker)+' '+E(d.b.ticker)+'">Comparação completa com IA</button><button type="button" class="btn s" data-an-aurea-prompt="@helmer Compare os 7 Powers (Hamilton Helmer) de '+E(d.a.ticker)+' ('+E(d.a.reguaDura?.resumo||d.a.setor)+') vs '+E(d.b.ticker)+' ('+E(d.b.reguaDura?.resumo||d.b.setor)+') com régua dura de gestor: qual possui fosso mais durável, menor risco setorial nos próximos 3–5 anos e qual métrica financeira comprova essa vantagem?">7 Powers: '+E(d.a.ticker)+' × '+E(d.b.ticker)+' (Helmer)</button></div></div>';
  return '<section class="an-section an-briefing"><header class="an-br-head"><div><p class="an-kicker">DUELO DE ATIVOS · GRAHAM × LIVERMORE × MARKOWITZ</p><h3>Compare dois ativos lado a lado</h3></div>'+
   '<form class="an-duelo-form" data-an-duelo-form="1" autocomplete="off"><input id="an-duelo-a" value="'+E(rascunho1507['an-duelo-a']??dueloA)+'" placeholder="PETR4" maxlength="12" autocapitalize="characters" spellcheck="false" list="an-duelo-lista" aria-label="Primeiro ativo"><button type="button" class="an-duelo-troca" data-an-duelo-troca="1" aria-label="Inverter os ativos" title="Inverter">⇄</button><input id="an-duelo-b" value="'+E(rascunho1507['an-duelo-b']??dueloB)+'" placeholder="VALE3" maxlength="12" autocapitalize="characters" spellcheck="false" list="an-duelo-lista" aria-label="Segundo ativo"><button type="submit" class="btn s an-duelo-go" data-an-duelo-run="1">Duelar</button></form>'+
   '<datalist id="an-duelo-lista">'+(w.DiarioAnalisesPlus?.tickersBase?.()||[]).map(t=>'<option value="'+E(t)+'">').join('')+'</datalist></header>'+body+
   '<p class="an-br-nota">'+(d&&d.a?notaPreco1696(d.a,d.b):'')+'Cruza fundamentos, risco setorial, momento gráfico e diversificação da sua Carteira.</p></section>';
 }
 function dalioBriefingCard(){
  if(!macroFiscal&&!mfLoading)setTimeout(()=>carregarMacroFiscal(false),0);
  const mf=macroFiscal,b=mf?.brasil||{},mu=mf?.mundo||{};
  const f1=(v,suf='%')=>v==null?'—':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+suf;
  const kpi=(rot,val,sub)=>'<div style="padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:var(--bg)"><small style="display:block;font-size:11px;color:var(--mut)">'+rot+'</small><b style="font-size:15px;font-variant-numeric:tabular-nums">'+val+'</b>'+(sub?'<small style="display:block;font-size:10.5px;color:var(--mut)">'+sub+'</small>':'')+'</div>';
  // v1652: Selic, IPCA 12 m, juro real (Fisher) e Treasury 10 anos do módulo central (DiarioDados.macro), os mesmos das outras telas.
  const MU1652=w.DiarioDados?.macro,mv1652=k=>{try{const x=MU1652?.[k]?.();return x&&x.v!=null?x:null}catch{return null}};
  const sSel=mv1652('selic'),sIpca=mv1652('ipca12'),sJr=mv1652('juroReal'),sUs10=mv1652('us10y');
  // v1818: cada número diz de quando é (mês, dia) e quando foi atualizado; fora do prazo da série, VELHO; sem data, "data a conferir".
  const MD=w.DiarioMacroData,dt=(id,ref,extra)=>MD?MD.html(MD.rotulo({id,ref:ref??null,atualizado:mf?.gerado_em}))+(extra?' · '+E(extra):''):E([ref,extra].filter(Boolean).join(' · '));
  const grid=mf?'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0">'+
   kpi('Selic Meta (BCB)',f1(sSel?.v??b.selic_meta?.valor),dt('selic',sSel?.data??b.selic_meta?.data))+
   kpi('IPCA 12m (BCB)',f1(sIpca?.v??b.ipca_12m?.valor),dt('ipca12',sIpca?.data??b.ipca_12m?.data))+
   kpi('Juro Real ex-post',f1(sJr?.v??b.juro_real_expost),dt('juroReal',sJr?.data??b.ipca_12m?.data,sJr?'Selic e IPCA 12m (Fisher)':'Selic vs IPCA'))+
   kpi('Dívida Bruta/PIB BR',f1(b.divida_bruta_pib?.valor),dt('divida_bruta',b.divida_bruta_pib?.data))+
   kpi('Dívida Líquida/PIB BR',f1(b.divida_liquida_pib?.valor),dt('divida_liquida',b.divida_liquida_pib?.data))+
   kpi('Reservas BR',b.reservas_usd_bi?.valor!=null?'US$ '+b.reservas_usd_bi.valor+' bi':'—',dt('reservas',b.reservas_usd_bi?.data))+
   kpi('US Treasury 10Y',f1(sUs10?.v??mu.us_10y?.valor),dt('us10y',sUs10?.data??mu.us_10y?.data,sUs10?.fonte||'Ref. global'))+
   kpi('DXY (Dólar Global)',mu.dxy?.valor!=null?f1(mu.dxy.valor,''):'—',dt('dolar',mu.dxy?.data,'Índice dólar'))+
   '</div>'+
   (Array.isArray(mu.divida_pib_ref)?'<p class="mut sm" style="margin:4px 0 10px"><b>Dívida/PIB Mundo (ref. FMI):</b> '+mu.divida_pib_ref.map(x=>E(x.pais)+' '+x.pct+'%').join(' · ')+'</p>':''):
   '<p class="mut">Carregando Termômetro Fiscal oficial (BCB / Global)…</p>';
  const cenarios=[
   ['🏛️ Dívida/PIB BR & Juro Real','@dalio Analise a dinâmica atual da Dívida Bruta/PIB e Dívida Líquida/PIB do Brasil com juro real elevado (relação r > g), sem viés político. Mostre o efeito dominó na curva DI, no dólar, nos bancos, no varejo e nos FIIs, aplicando Dois Lados da Moeda.'],
   ['🇺🇸 Dívida EUA & Treasury 10Y','@dalio Analise a trajetória da dívida pública dos EUA e o nível do Treasury 10Y. Qual o efeito dominó se o juro longo americano superar 5% sobre o dólar global (DXY), emergentes e B3?'],
   ['🛢️ Choque Geopolítico / Petróleo','@dalio Simule um choque geopolítico que eleve o petróleo em +20% (Oriente Médio / tarifas EUA x China). Desenhe o efeito dominó em 4 passos: 1) Inflação e bancos centrais, 2) Juros e câmbio, 3) Microeconomia setorial (ganhadores e perdedores na B3), 4) Como proteger a carteira.'],
   ['🏭 Microeconomia: Setores & FIIs','@dalio Pela ótica microeconômica (custo de capital, crédito, demanda e margens), quais setores da B3 e tipos de FIIs (Tijolo vs Papel) sofrem mais e quais se beneficiam com o juro real atual?']
  ];
  const ipca=Number(b.ipca_12m?.valor),jReal=Number(b.juro_real_expost),us10=Number(mu.us_10y?.valor);
  const quadBR=(ipca>4.5)?(jReal>=7?'inf_down':'inf_up'):(jReal>=7?'gro_down':'gro_up');
  const quadUS=(us10>=4.4)?'inf_up':'gro_up';
  const quads=[
   ['gro_up','📈 Crescimento ↑ · Inflação ↓','Ações · FIIs Tijolo · Small Caps · S&P 500 (IVVB11)'],
   ['inf_up','🔥 Inflação ↑ · Juros Pressionados','FIIs Papel (IPCA+) · Ouro (GOLD11) · Commodities · B5P211'],
   ['inf_down','⚖️ Inflação Persistente · Juro Real Alto','CDI / Tesouro Selic · FIIs Papel CDI+ · Bancos · Dólar'],
   ['gro_down','🛡️ Desaceleração · Juros Caindo','Tesouro IPCA+ Longo (IMAB11) · FIIs Tijolo Descontados · Elétricas']
  ];
  const allWeatherHtml='<div style="margin:12px 0"><p class="an-kicker" style="margin:0 0 6px">🧭 MATRIZ ALL WEATHER DE DALIO (4 QUADRANTES · CRESCIMENTO × INFLAÇÃO)</p>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px">'+
   quads.map(([k,tit,cls])=>{
    const brHit=quadBR===k,usHit=quadUS===k,on=brHit||usHit;
    return '<div style="padding:9px 10px;border-radius:8px;border:1px solid '+(on?'rgba(201,166,107,.7)':'var(--bd)')+';background:'+(on?'rgba(201,166,107,.10)':'var(--bg)')+'">'+
     '<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;margin-bottom:4px"><b style="font-size:12.5px">'+tit+'</b>'+
     '<span>'+(brHit?'<span style="font-size:10px;padding:2px 6px;border-radius:99px;background:#C9A66B;color:#111;font-weight:700">BR HOJE</span> ':'')+(usHit?'<span style="font-size:10px;padding:2px 6px;border-radius:99px;border:1px solid #C9A66B;color:var(--gf-amb-tx,#C9A66B);font-weight:700">EUA</span>':'')+'</span></div>'+
     '<small style="color:var(--mut);font-size:11.5px;line-height:1.4;display:block">'+cls+'</small></div>';
   }).join('')+'</div></div>';
  return '<section class="an-section an-briefing"><header class="an-br-head"><div><p class="an-kicker">TERMÔMETRO FISCAL &amp; DÍVIDA PÚBLICA · BCB OFICIAL + MUNDO (SEM VIÉS POLÍTICO)</p><h3>Panorama Estrutural de Dalio</h3><p class="mut">Mecânica econômica pura: dívida pública, juro real vs crescimento, geopolítica e microeconomia setorial.</p></div>'+
   '<div class="an-br-acts"><button type="button" class="btn s an-br-cer" data-an-cerebro="dalio"'+(cerebroBusy?' disabled':'')+'>'+(cerebroBusy?'Consultando livros…':'📚 Aplicar seus livros (Dalio / Cérebro)')+'</button></div></header>'+
   grid+allWeatherHtml+
   '<div style="margin-top:8px"><p class="an-kicker" style="margin:0 0 6px">🔗 SIMULADOR EFEITO DOMINÓ (1 CLIQUE · PROTOCOLO DOIS LADOS DA MOEDA)</p>'+
   '<div class="an-br-acts" style="flex-wrap:wrap;gap:6px">'+cenarios.map(([lab,pr])=>'<button type="button" class="btn s" data-an-aurea-prompt="'+E(pr)+'">'+lab+'</button>').join('')+'</div></div>'+
   (cerebroOut&&cerebroFor==='dalio'?'<div class="an-cerebro-out"><p class="an-kicker">LEITURA DO CÉREBRO (SEUS LIVROS DE RAY DALIO + DADOS FISCAIS ATUAIS)</p><div class="an-report">'+M.markdown(cerebroOut)+'</div></div>':'')+
   '<p class="an-br-nota">Leitura macro estrutural consolidada sobre indicadores oficiais e mercado global.</p></section>';
 }
 function helmerBriefingCard(){
  const poderes=[
   ['1. Economias de Escala','Scale Economies','Custo unitário cai com volume; concorrente menor sangra para igualar preço.'],
   ['2. Efeito de Rede','Network Economies','Cada novo usuário aumenta o valor para todos; barreira de migração coletiva.'],
   ['3. Contraposicionamento','Counter-Positioning','Modelo novo superior que o incumbente não copia sem canibalizar o próprio lucro.'],
   ['4. Custos de Troca','Switching Costs','Migrar gera perda financeira, operacional ou risco; garante retenção e pricing power.'],
   ['5. Marca (Branding)','Branding','Histórico acumulado permite cobrar prêmio por produto equivalente com menor incerteza.'],
   ['6. Recurso Exclusivo','Cornered Resource','Acesso preferencial a ativo cobiçado (patente, mina, licença, talento ou rede única).'],
   ['7. Poder de Processo','Process Power','Cultura e organização complexas que reduzem custo/elevam qualidade e levam anos para replicar.']
  ];
  const br=w.DiarioAnalisesPlus?.briefing?.();
  const topTks=(br?.graham?.avaliar||[]).slice(0,3).map(x=>x.ticker);
  const picks=[...new Set([...topTks,'WEGE3','ITUB4','PETR4','NVDA'])].slice(0,5);
  const grid='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin:10px 0 12px">'+
   poderes.map(([tit,en,desc])=>'<div style="padding:9px 10px;border-radius:10px;border:1px solid var(--bd);background:var(--bg)">'+
    '<div style="display:flex;justify-content:space-between;gap:6px;align-items:baseline;margin-bottom:3px"><b style="font-size:12.5px">'+tit+'</b><small style="font-size:10px;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-weight:700">'+en+'</small></div>'+
    '<small style="color:var(--mut);font-size:11.5px;line-height:1.4;display:block">'+desc+'</small></div>').join('')+'</div>';
  const btns=picks.map(tk=>'<button type="button" class="btn s" data-an-aurea-prompt="@helmer Faça o diagnóstico completo dos 7 Powers (Hamilton Helmer) para '+E(tk)+': classifique cada um dos 7 poderes (Presente/Parcial/Ausente), detalhe Benefício + Barreira, estágio (Originação/Decolagem/Estabilidade), maior risco de erosão em 3–5 anos e qual indicador financeiro comprova o fosso.">7 Powers · '+E(tk)+'</button>').join('');
  return '<section class="an-section an-briefing"><header class="an-br-head"><div><p class="an-kicker">ESTRATÉGIA COMPETITIVA · HAMILTON HELMER (7 POWERS)</p><h3>Mapa de Fosso &amp; Vantagem Durável</h3><p class="mut">Poder real = <b>Benefício</b> (margem/ROIC superior) + <b>Barreira</b> (por que concorrentes não conseguem copiar).</p></div>'+
   '<div class="an-br-acts"><button type="button" class="btn s an-br-cer" data-an-cerebro="helmer"'+(cerebroBusy?' disabled':'')+'>'+(cerebroBusy?'Consultando livros…':'Aplicar livros do Cérebro')+'</button></div></header>'+
   grid+
   '<div style="margin-top:6px"><p class="an-kicker" style="margin:0 0 6px">DIAGNÓSTICO 7 POWERS EM 1 CLIQUE</p><div class="an-br-acts" style="flex-wrap:wrap;gap:6px">'+btns+'</div></div>'+
   (cerebroOut&&cerebroFor==='helmer'?'<div class="an-cerebro-out"><p class="an-kicker">LEITURA DO CÉREBRO (SEUS LIVROS + 7 POWERS)</p><div class="an-report">'+M.markdown(cerebroOut)+'</div></div>':'')+
   '<p class="an-br-nota">Complementa Graham (preço justo) e Munger (inversão e Fear-Setting) com a lente estrutural de vantagem competitiva. Não é recomendação.</p></section>';
 }
 /* v1507: perguntas à Áurea feitas nos botões do Conselho respondem na própria aba (antes abriam o chat). */
 const chaveAba1507=()=>conselhoModo==='especialistas'?'esp:'+conselhoId:conselhoModo;
 const ecoChat1507=()=>{try{/* eslint-disable-next-line no-undef */if(typeof ECO!=='undefined'&&ECO)return ECO}catch(_){}return w.ECO||null};
 const rolarPara1507=sel=>w.requestAnimationFrame?.(()=>{try{d.querySelector(sel)?.scrollIntoView({behavior:'smooth',block:'start'})}catch(_){}});
 async function perguntarNaAba1507(prompt,opt){
  prompt=String(prompt||'').trim();opt=opt||{};if(prompt.length<3)return false;
  if(opt.aba==='mesa'&&conselhoModo!=='mesa')return false;
  if(opt.mesaTk){mesaTk=String(opt.mesaTk).toUpperCase();delete rascunho1507['an-mesa-tk']}
  const chave=chaveAba1507(),titulo=String(opt.titulo||'Resposta da Áurea'),tk={};
  const fn=typeof w.ecoPergunta==='function'?w.ecoPergunta:(typeof ecoPergunta==='function'?ecoPergunta:null);
  const eco=ecoChat1507();
  if(w.DIARIO_DEMO){aureaAba1507={chave,titulo,q:prompt,err:'No modo demonstração a Áurea não responde.'};update();return true}
  if(!fn||!eco||!Array.isArray(eco.l)){aureaAba1507={chave,titulo,q:prompt,err:'A Áurea ainda está carregando. Tente de novo em instantes.'};update();return true}
  if(eco.busy){aureaAba1507={chave,titulo,q:prompt,err:'A Áurea está terminando outra resposta. Tente de novo em instantes.'};update();rolarPara1507('#an-aurea-aba-1507');return true}
  const ultimo=eco.l[eco.l.length-1];
  aureaAba1507={chave,titulo,q:prompt,busy:true,tk};update();rolarPara1507('#an-aurea-aba-1507');
  let falha='';
  try{await fn(prompt,{pergunta:prompt})}catch(e){falha=String(e?.message||e)}
  if(aureaAba1507?.tk!==tk)return true;
  const l=ecoChat1507()?.l||[];
  let novo=null;for(let i=l.length-1;i>=0;i--){if(l[i]===ultimo)break;if(l[i]?.q===prompt){novo=l[i];break}}
  aureaAba1507=novo?{chave,titulo,q:prompt,r:novo.r||{},em:novo.em}:{chave,titulo,q:prompt,err:falha||ecoChat1507()?.err||'A Áurea não respondeu desta vez. Tente novamente.'};
  update();rolarPara1507('#an-aurea-aba-1507');return true;
 }
 w.DiarioConselhoAba1507=Object.freeze({perguntar:(p,o)=>perguntarNaAba1507(p,o),aba:()=>chaveAba1507()});
 function aureaPainel1507(){
  const a=aureaAba1507;if(!a||a.chave!==chaveAba1507())return '';
  const r=a.r||{},txt=x=>x==null?'':typeof x==='string'||typeof x==='number'?String(x):String(x.texto||x.descricao||x.resumo||x.argumento||x.rotulo||x.nome||'');
  const ul=(t,xs)=>Array.isArray(xs)&&xs.length?'<h4>'+t+'</h4><ul>'+xs.map(x=>'<li>'+E(txt(x))+'</li>').join('')+'</ul>':'';
  const expl=Array.isArray(r.explicacao)?r.explicacao:r.explicacao?[r.explicacao]:[];
  const corpo=a.busy?'<p class="mut" role="status">A Áurea está preparando a resposta aqui nesta aba…</p>':
   (!a.err&&r.multi_v1530&&w.DiarioConselhoMultiV1530)?w.DiarioConselhoMultiV1530.html(r,E):
   a.err?'<p class="an-aurea-err" role="alert">'+E(a.err)+'</p>':
   (r.titulo?'<p><b>'+E(r.titulo)+'</b>'+(r.confianca?' <small class="mut">· confiança '+E(r.confianca)+'</small>':'')+'</p>':'')+
   (r.resposta_direta?'<div class="an-aurea-direta" role="note" style="margin:8px 0;padding:10px 12px;border-radius:12px;background:rgba(251,191,36,.10);border:1px solid rgba(251,191,36,.35)"><b class="sm" style="letter-spacing:.04em;text-transform:uppercase">Resposta direta</b><p style="margin:4px 0 0">'+E(txt(r.resposta_direta))+'</p></div>':'')+
   (r.resumo?'<p class="an-aurea-res">'+E(txt(r.resumo))+'</p>':'')+
   expl.map(x=>'<p>'+E(txt(x))+'</p>').join('')+
   (r.veredito?'<p><b>Veredito:</b> '+E(txt(r.veredito))+'</p>':'')+
   ul('Fatos confirmados',r.fatos)+
   (Array.isArray(r.visoes)&&r.visoes.length?'<h4>Como cada escola lê</h4>'+r.visoes.map(v=>'<p><b>'+E(txt(v.escola)||'Visão')+':</b> '+E(txt(v.argumento||v.leitura||v))+'</p>').join(''):'')+
   (Array.isArray(r.cenarios)&&r.cenarios.length?'<h4>Cenários</h4><ul>'+r.cenarios.map(c=>'<li><b>'+E(txt(c.nome))+(c.probabilidade_pct!=null?' · '+E(c.probabilidade_pct)+'%':'')+'</b> '+E(txt(c.descricao))+'</li>').join('')+'</ul>':'')+
   ul('Riscos',r.riscos)+ul('O que observar',r.o_que_observar)+((r.livermore_v1531||r.auditoria_v1531)?ul('Lacunas',r.lacunas):'')+
   (r.contraponto?'<p><b>Contraponto:</b> '+E(txt(r.contraponto))+'</p>':'')+
   (w.DiarioLivermoreTecnico1531?w.DiarioLivermoreTecnico1531.blocoHtml(r,E):'')+
   (!r.resumo&&!expl.length&&!r.titulo?'<p class="mut">A Áurea respondeu sem texto. Tente de novo.</p>':'');
  const hora=a.em?new Date(a.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'';
  return '<section class="an-section an-briefing an-aurea-aba" id="an-aurea-aba-1507" aria-live="polite"><header class="an-br-head"><div><p class="an-kicker">ÁUREA · RESPOSTA NESTA ABA'+(hora?' · '+E(hora):'')+'</p><h3>'+E(a.titulo)+'</h3></div>'+(a.busy?'':'<div class="an-br-acts"><button type="button" class="btn s" data-an-aurea-fechar="1">Fechar</button></div>')+'</header><div class="an-report">'+corpo+'</div><p class="an-br-nota">A resposta também fica salva no histórico da Áurea. Não é recomendação.</p></section>';
 }
 function briefingCard(){return briefingCardBase1507()+aureaPainel1507()}
 function briefingCardBase1507(){
  if(conselhoModo==='mesa')return mesaRedondaCard();
  if(conselhoModo==='duelo')return dueloCard();
  const id=conselhoId;
  if(id==='dalio')return dalioBriefingCard();
  if(id==='helmer')return helmerBriefingCard();
  if(id!=='graham'&&id!=='livermore'&&id!=='munger')return '';
  const br=w.DiarioAnalisesPlus?.briefing?.();
  if(!br)return '<section class="an-section an-briefing"><p class="mut">Carregando levantamento automático do mercado…</p></section>';
  const isTec=id==='livermore';
  /* v1805: o briefing pede o preço dos destaques ao módulo central, como Rankings, Mesa e Duelo. Sem isso, ativo sem
     cotação carregada (WIZC3) ficava no retrato do screener (R$ 5,74, DY 23,8%) enquanto Rankings já mostrava 5,94 e 23,0%. */
  pedirPreco1696([...new Set([...br.graham.avaliar,...br.graham.cautela,...br.livermore.alta,...br.livermore.alertas].map(x=>x.ticker))]);
  const fPx=v=>v==null?'—':'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  /* Etapa 1: o mesmo ativo não pode ter dois preços sem explicação. Usa a cotação viva
     (a mesma do ticker); sem ela, mostra o preço do snapshot com a data da referência. */
  const refDia=(()=>{const t=Date.parse(br.ref||'');return Number.isFinite(t)?new Date(t).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',timeZone:'America/Sao_Paulo'}):'';})();
  // v1652: preço único (DiarioDados.preco, a mesma regra do Research e do Terminal); sem ele, o retrato com a data.
  const pxAtivo=x=>{let q=null;try{q=w.DiarioDados?.preco?.(x.ticker,'BR')||w.DiarioMarketData?.get(x.ticker);}catch(_){}return q&&q.px>0?fPx(q.px):fPx(x.preco)+(x.preco!=null?' · ref.'+(refDia?' '+refDia:''):'');};
  const listHtml=(items,verb,tone)=>items.length?items.map(x=>'<div class="an-br-item '+tone+'"><div class="an-br-l"><b>'+logos([x.ticker],18)+'<span>'+E(x.ticker)+'</span></b><small>'+E(x.setor)+' · '+pxAtivo(x)+'</small><p>'+E(x.motivo)+'</p></div><button type="button" class="btn s" data-an-br-cmd="'+verb+' '+E(x.ticker)+'">'+(verb==='TÉCNICO'?'Técnico':'Dossiê')+'</button></div>').join(''):'<p class="mut">Nenhum destaque neste critério agora.</p>';
  const topTks=(isTec?br.livermore.alta:br.graham.avaliar).slice(0,3).map(x=>x.ticker);
  const fullCmd=isTec?(topTks[0]?'TÉCNICO '+topTks[0]:'TÉCNICO PETR4'):(topTks.length>=2?'COMPARE '+topTks.join(' '):'ANALISE '+(topTks[0]||'PETR4'));
  const fsBtn=(id==='livermore'||id==='munger')?'<button type="button" class="btn s" data-an-aurea-prompt="@'+id+' Aplique o Fear-Setting (Tim Ferriss: 1. Definir pior cenário 1-10, 2. Prevenir, 3. Reparar, 4. Custo da inação) para o destaque de hoje: '+E(topTks[0]||'PETR4')+'">Fear-Setting ('+(id==='livermore'?'Livermore':'Munger')+')</button>':'';
  // v1805: sinal e vírgula do português; setor que caiu não aparece como "em alta" (dava "Telecom +-1.9%").
  const pctSetor=v=>(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
  const rotLista=(l,cls,vazio)=>l.length?l.map(s=>'<b>'+E(s.setor)+' <em class="'+cls+'">'+pctSetor(s.m1)+'</em></b>').join(' · '):'<b>'+vazio+'</b>';
  const rotHtml=!isTec&&(br.graham.setoresFortes.length||br.graham.setoresFracos.length)?'<div class="an-br-rot"><div><span>Setores em alta (1M):</span> '+rotLista(br.graham.setoresFortes,'an-up','nenhum setor subiu no mês')+'</div><div><span>Setores pressionados (1M):</span> '+rotLista(br.graham.setoresFracos,'an-dn','nenhum setor caiu no mês')+'</div></div>':'';
  return '<section class="an-section an-briefing"><header class="an-br-head"><div><p class="an-kicker">LEVANTAMENTO AUTOMÁTICO · '+br.total+' ATIVOS B3</p><h3>'+(isTec?'Briefing Técnico de Livermore':'Briefing Fundamentalista de '+(id==='munger'?'Munger':'Graham'))+'</h3><p class="mut">'+(isTec?'Cruzamento instantâneo de tendência, MM200, momentum e RSI do universo monitorado.':'Cruzamento instantâneo de Rankings, Radar, nota do app, preço justo e Rotação Setorial.')+'</p></div>'+
   '<div class="an-br-acts"><button type="button" class="btn s an-br-cer" data-an-cerebro="'+id+'"'+(cerebroBusy?' disabled':'')+'>'+(cerebroBusy?'Consultando Cérebro…':'Aplicar livros do Cérebro')+'</button>'+fsBtn+'<button type="button" class="btn s" data-an-br-cmd="'+E(fullCmd)+'">'+(isTec?'Leitura técnica do destaque':'Relatório com notícias e fatos')+'</button></div></header>'+
   '<div class="an-br-grid"><div><h4>'+(isTec?'Tendência saudável':'Bons para avaliar hoje')+'</h4>'+listHtml(isTec?br.livermore.alta:br.graham.avaliar,isTec?'TÉCNICO':'ANALISE','ok')+'</div>'+
   '<div><h4>'+(isTec?'Sobrevendidos &amp; alertas técnicos':'Sinais de cautela')+'</h4>'+listHtml(isTec?br.livermore.alertas:br.graham.cautela,isTec?'TÉCNICO':'ANALISE','warn')+'</div></div>'+
   rotHtml+
   (cerebroOut&&cerebroFor===id?'<div class="an-cerebro-out"><p class="an-kicker">LEITURA DO CÉREBRO (SEUS LIVROS + DADOS DE HOJE)</p><div class="an-report">'+M.markdown(cerebroOut)+'</div></div>':'')+
   '<p class="an-br-nota">Filtros objetivos para estudo — clique em Dossiê/Técnico para cruzar com fatos relevantes, notícias e cenário do setor. Não é recomendação.</p></section>';
 }
 async function rodarCerebro(id){
  if(cerebroBusy)return;
  const br=w.DiarioAnalisesPlus?.briefing?.();if(!br&&id!=='dalio'&&id!=='helmer')return;
  if(!w.DiarioCerebroIA?.api){cerebroFor=id;cerebroOut='Abra **Estudos → Cérebro** uma vez para ativar seus livros na IA.';update();return}
  cerebroBusy=true;cerebroFor=id;cerebroOut='';update();
  const m=CONSELHO[id]||CONSELHO.graham,isTec=id==='livermore';
  const mf=macroFiscal,b=mf?.brasil||{},mu=mf?.mundo||{};
  const fatos=id==='dalio'?
   'Como aplicar os princípios dos meus livros de Ray Dalio (grandes ciclos de dívida e ordem mundial) ao cenário atual sem viés político? Dados oficiais BCB/Global: Selic '+b.selic_meta?.valor+'%, IPCA 12m '+b.ipca_12m?.valor+'%, Juro Real '+b.juro_real_expost+'%, Dívida Bruta/PIB BR '+b.divida_bruta_pib?.valor+'%, Dívida Líquida/PIB BR '+b.divida_liquida_pib?.valor+'%, US Treasury 10Y '+mu.us_10y?.valor+'%, DXY '+mu.dxy?.valor+'.':
   id==='helmer'?
   'Como aplicar os 7 Powers de Hamilton Helmer (Economias de Escala, Efeito de Rede, Contraposicionamento, Custos de Troca, Marca, Recurso Exclusivo e Poder de Processo) combinados aos meus livros do Cérebro nos destaques de hoje? '+(br?'Bons para avaliar: '+br.graham.avaliar.map(x=>x.ticker+' ['+x.setor+']').join(', ')+'.':'Use exemplos práticos da B3 e EUA.'):
   isTec?
   'Como aplicar os conceitos dos meus livros de análise técnica aos destaques de hoje? Tendência saudável: '+br.livermore.alta.map(x=>x.ticker+' ('+x.motivo+')').join('; ')+'. Alertas técnicos: '+br.livermore.alertas.map(x=>x.ticker+' ('+x.motivo+')').join('; ')+'.':
   'Como aplicar os conceitos dos meus livros aos destaques de hoje ('+m.nome+')? Bons para avaliar: '+br.graham.avaliar.map(x=>x.ticker+' ['+x.setor+'] '+x.motivo).join('; ')+'. Sinais de cautela: '+br.graham.cautela.map(x=>x.ticker+' ['+x.setor+'] '+x.motivo).join('; ')+'. Setores fortes 1M: '+br.graham.setoresFortes.map(s=>s.setor+' '+s.m1.toFixed(1)+'%').join(', ')+'.';
  try{
   const j=await w.DiarioCerebroIA.api({acao:'gerar',modo:'briefing',tema:m.tema,extra:fatos});
   const res=j&&j.resultado&&typeof j.resultado==='object'?j.resultado:null;
   if(res){
    const parts=[];
    if(res.resposta)parts.push(String(res.resposta));
    if(res.tendencia)parts.push('**Tendência & momento**\n'+String(res.tendencia));
    if(res.cenario)parts.push('**Cenário & fundamentos**\n'+String(res.cenario));
    if(Array.isArray(res.citacoes)&&res.citacoes.length)parts.push('**Trechos dos seus livros**\n'+res.citacoes.map(c=>'- **'+(c.obra||'Livro')+':** '+(c.trecho||'')).join('\n'));
    if(Array.isArray(res.riscos)&&res.riscos.length)parts.push('**Riscos mapeados**\n'+res.riscos.map(r=>'- **'+(r.risco||'Risco')+':** '+(r.por_que||'')).join('\n'));
    if(Array.isArray(res.o_que_observar)&&res.o_que_observar.length)parts.push('**O que observar**\n'+res.o_que_observar.map(x=>'- '+x).join('\n'));
    if(res.lacuna)parts.push('**Lacuna na biblioteca:** '+String(res.lacuna));
    if(!parts.length){
     for(const [k,v] of Object.entries(res)){
      if(k==='fontes'||!v)continue;
      if(typeof v==='string'&&v.trim())parts.push(v.trim());
      else if(Array.isArray(v)&&v.length)parts.push(v.map(x=>typeof x==='string'?'- '+x:'- '+JSON.stringify(x)).join('\n'));
     }
    }
    const fts=[...new Set([...(Array.isArray(j.fontes)?j.fontes:[]),...(Array.isArray(res.fontes)?res.fontes:[])].filter(Boolean))];
    if(fts.length)parts.push('**Fontes do seu Cérebro:** '+fts.join(' · '));
    cerebroOut=parts.join('\n\n')||'O Cérebro não retornou texto para esta consulta.';
   }else{
    cerebroOut=j?.texto||j?.resposta||j?.resumo||'O Cérebro não retornou texto para esta consulta.';
   }
  }catch(err){cerebroOut='Não foi possível consultar o Cérebro agora: '+(err?.message||String(err))}
  finally{cerebroBusy=false;update()}
 }
 function subnav(forcar){
  /* v1195: Barra consolidada (Rankings unifica BR/EUA/FIIs/ETFs, Teses -> Carteiras, zero <nav> interno). */
  const PLUS=['rankpro','radar','teses','guia'],tela=forcar?forcar:PLUS.includes(screenTab)?screenTab:screenTab==='pesquisa'?'pesquisa':screenTab.startsWith('tecnico-')?'tecnico':'ranking',eua=screenTab==='us'||screenTab==='tecnico-world';
  const alvo=(t,e)=>t==='pesquisa'?'pesquisa':t==='tecnico'?(e?'tecnico-world':'tecnico-br'):(e?'us':'br');
  const bt=(sub,rot,on,label,cls)=>'<button type="button" role="tab" data-an-sub="'+sub+'" class="'+(on?'selected':'')+(cls?' '+cls:'')+'" aria-selected="'+(on?'true':'false')+'"'+(label?' aria-label="'+label+'" title="'+label+'"':'')+'>'+rot+'</button>';
  return '<div class="an-subs an830-bar" role="navigation" aria-label="Telas de Research"><div class="an830-seg" role="tablist" aria-label="Tela">'+
   bt('rankpro','Rankings',tela==='rankpro'||screenTab==='br'||screenTab==='us','Rankings completos: Ações BR, EUA, FIIs e ETFs')+bt('radar','Radar',tela==='radar','Radar, dispersão visual e distorções')+bt(alvo('tecnico',eua),'Técnico',tela==='tecnico',eua?'Técnico EUA &amp; Cripto':'Técnico Brasil')+bt('teses','Teses & Quant',tela==='teses','Teses, Carteiras Quant e Track Record')+bt('opcoes','Opções',tela==='opcoes','Opções B3 — grade ao vivo pela ponte do Profit')+bt('pesquisa','Conselho',tela==='pesquisa','O Conselho — especialistas de mercado (Graham, Livermore, Munger, Markowitz, Schwartz e Dow)')+
   '</div>'+(tela==='tecnico'?'<div class="an830-seg" role="tablist" aria-label="Mercado">'+bt(alvo(tela,false),'Brasil',!eua)+bt(alvo(tela,true),'EUA e cripto',eua)+'</div>':'')+
   bt('guia',tela==='guia'?'✕':'?',tela==='guia',tela==='guia'?'Fechar guia de indicadores':'Entenda os dados — guia de indicadores','an881-guia-btn').replace('role="tab" ','').replace('aria-selected=','aria-pressed=')+'</div>'}
 /* v830: ficha do ativo em foco ao lado da lista (clique numa linha para trocar). */
 function ficha(){
  const tk=w.DiarioBarraContexto?.focoAtual?.()||'',niv=tk&&w.DiarioNiveis?.get(tk);
  const f=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  if(!tk)return '<section class="ui-card an830-ficha" id="an830-ficha"><header><h2>Ficha do ativo</h2></header><p class="an830-vazio">Clique numa linha do ranking ou do técnico para abrir a ficha aqui.</p></section>';
  return '<section class="ui-card an830-ficha" id="an830-ficha" aria-live="polite"><header><h2>'+(w.DiarioLogos?.html?.(String(tk).replace(/USDT$/,''),22)||'')+E(tk)+'</h2><span class="ui-badge">Ativo em foco</span></header>'+
   (niv?'<div class="an830-niv"><div><span>Entrada</span><b>'+f(niv.entrada)+'</b></div><div><span>Stop</span><b class="ui-r">'+f(niv.stop)+'</b></div><div><span>Alvo</span><b class="ui-g">'+f((niv.alvos||[])[0])+'</b></div></div>':'<p class="an830-vazio">Sem níveis no plano. Use "Levar para o plano" no plano técnico.</p>')+
   '<div class="an835-porque"><b>Por que mexeu</b>'+(w.DiarioInteligenciaEtapa1?.porQue?.(tk)||'<p class="mut sm">Carregando notícias…</p>')+'</div>'+
   '<div class="an830-acoes"><button type="button" class="ui-cta" data-dt815="foco" data-tk="'+E(tk)+'">Abrir gráfico no Terminal</button>'+(/^[A-Z]{4}\d{1,2}$/.test(tk)||((screenTab==='us'||screenTab==='tecnico-world')&&/^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(tk))?'<button type="button" class="btn s" data-hf-abrir="'+E(tk)+'" data-hf-market="'+(/^[A-Z]{4}\d{1,2}$/.test(tk)?'BR':'US')+'">Avaliação histórica (10 anos)</button>':'')+(/^[A-Z]{4}\d{1,2}$/.test(tk)?'<button type="button" class="btn s" data-an-sub="rankpro" data-ap-abrir="'+E(tk)+'">Página do ativo</button>':'')+'<button type="button" class="btn s" data-an830-ia="'+E(tk)+'">'+(screenTab.startsWith('tecnico-')?'Leitura de Livermore':'Parecer de Graham')+'</button><button type="button" class="btn s" data-an-aurea-prompt="@helmer Analise os 7 Powers (Hamilton Helmer) de '+E(tk)+': classifique os 7 poderes (Presente/Parcial/Ausente), explique Benefício + Barreira e o principal risco de erosão em 3–5 anos.">7 Powers (Helmer)</button>'+(screenTab==='br'||screenTab==='us'?'<button type="button" class="btn s" data-scr-detail="'+E(tk)+'">Por que está no ranking?</button>':'')+'</div></section>';
 }
 function historyDrawer(){
  const m=membroAtivo();
  const vis=histOnlyMember&&conselhoModo==='especialistas'?jobs.filter(j=>jobMatchesMember(j,conselhoId)):jobs;
  const totalTxt=jobs.length?`${vis.length} de ${jobs.length}`:'vazio';
  return `<details class="an-history an-section an-history-drawer" id="an-history-drawer"${histOpen?' open':''}><summary class="an-history-summary"><span>Histórico de pareceres</span><small>${E(totalTxt)}</small></summary><div class="an-history-body"><div class="an-history-tools">${conselhoModo==='especialistas'?`<button class="btn s" type="button" data-an-hist-filter="1">${histOnlyMember?'Só de '+E(m.nome)+' (ver todos)':'Todos (filtrar '+E(m.nome)+')'}</button>`:''}${jobs.some(j=>['falhou','cancelado'].includes(j.status))?`<button class="btn s" type="button" data-an-clean ${loading||busy?'disabled':''}>Limpar falhas</button>`:''}<button class="btn s" type="button" data-an-history ${loading||busy?'disabled':''}>${loading?'Carregando…':'Atualizar'}</button></div>${vis.map(job=>`<div class="an-history-row"><button type="button" class="an-history-item ${current?.id===job.id?'on':''}" data-an-open="${E(job.id)}"><b>${logos(job.comando?.tickers,18)}<span>${E(job.comando?.texto||'Análise')}</span></b><span>${E(w.DiarioDominios.jobState(job).estado)} · ${fmt(job.atualizado)}</span></button><button type="button" class="an-history-del" data-an-del="${E(job.id)}" aria-label="Excluir esta análise" title="Excluir" ${busy?'disabled':''}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`).join('')||'<p class="mut">Nenhum parecer salvo'+(histOnlyMember&&conselhoModo==='especialistas'?' para '+E(m.nome):'')+'.</p>'}</div></details>`;
 }
 function resumoExecutivoCard(){
  const res=w.DiarioResearchTeses?.resumoExecutivoMesa?.();
  if(!res||(!res.conviccoes?.length&&!res.alertas?.length))return '';
  const f=v=>v==null?'—':'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const convHtml=res.conviccoes.length
   ?'<ul>'+res.conviccoes.map(c=>'<li><b>'+E(c.ticker)+'</b>'+(c.dupla?' <span class="an-ver ok">Dupla</span>':'')+' · '+E(f(c.preco))+(c.invalidacao?' · Stop '+E(f(c.invalidacao)):'')+'<br><small>'+E(c.resumo)+'</small></li>').join('')+'</ul>'
   :'<p class="mut">Atualize a Mesa Quant para gerar as convicções.</p>';
  const alHtml=res.alertas.length
   ?'<ul>'+res.alertas.map(a=>'<li><b>'+E(a.ticker)+'</b>: '+E(a.texto)+'</li>').join('')+'</ul>'
   :'<p class="mut">Sem alertas críticos de concentração, balanço ou drawdown.</p>';
  const mudHtml=(res.mudancas?.entradas?.length||res.mudancas?.saidas?.length)
   ?'<p class="mut sm" style="margin:6px 0 0"><b>Mudanças ('+E(res.mudancas.mesRef||'atual')+'):</b> '+(res.mudancas.entradas.length?'Entradas: '+E(res.mudancas.entradas.join(', ')):'Sem novas entradas')+(res.mudancas.saidas.length?' · Saídas: '+E(res.mudancas.saidas.map(s=>s.ticker).join(', ')):'')+'</p>'
   :'';
  return '<section class="an-section an-briefing an-exec-mesa"><header class="an-br-head"><div><p class="an-kicker">RESUMO DA MESA · REGIME '+E(String(res.regime||'Neutro').toUpperCase())+'</p><h3>Decisão rápida: Convicções &amp; Alertas</h3></div>'+
   '<div class="an-br-acts"><button type="button" class="btn s" data-an-sub="teses">Abrir Mesa Quant</button></div></header>'+
   '<div class="an-mesa-grid"><article class="an-mesa-col"><header><b>Top 3 Convicções</b></header>'+convHtml+'</article>'+
   '<article class="an-mesa-col"><header><b>Alertas de Risco</b></header>'+alHtml+'</article></div>'+mudHtml+'</section>';
 }
 function view(){syncAccount();if(w.DiarioAnalisesPlus?.TABS.includes(screenTab)){const fullAtivo=!!w.DiarioAnalisesPlus?.ativoAberto?.();return '<main id="an-root" class="an-page an830 an873'+(fullAtivo?' an-ativo-full':'')+'">'+(fullAtivo?'':'<div class="an-screener-switch">'+subnav()+'</div>')+w.DiarioAnalisesPlus.view(screenTab)+'</main>';}if(screenTab!=='pesquisa'){const ehTec=screenTab.startsWith('tecnico-'),tecM=screenTab==='tecnico-br'?'br':'world';return '<main id="an-root" class="an-page an830'+(ehTec?' an830-tech-ws':'')+'"><div class="an-screener-switch">'+subnav()+'</div><div class="ui-split an830-split"><div class="ui-main">'+(ehTec?(w.DiarioTecnico?.view(tecM)||'<p>Carregando análise técnica…</p>'):(w.DiarioScreeners?.view(screenTab)||'<p>Carregando Screener…</p>'))+'</div><aside class="ui-aside an830-aside'+(ehTec?' an830-aside-tech':'')+'">'+ficha()+(ehTec?(w.DiarioTecnico?.sidebarView?.(tecM)||''):'')+'</aside></div></main>';}const demo=w.DIARIO_DEMO,m=membroAtivo(),ehEsp=conselhoModo==='especialistas',fiboHtml=ehEsp&&conselhoId==='livermore'?(w.DiarioFiboVisual?.view('pesquisa')||''):'';const espHero=ehEsp?`<header class="an-header an-conselho-hero"><span class="an-mono lg" aria-hidden="true">${m.mono}</span><div><p class="an-kicker">O CONSELHO · ${E(m.papel.toUpperCase())}</p><h1 id="an-title">${E(m.titulo)}</h1><p>${E(m.sub)}</p></div></header>`:'';const espBody=ehEsp?`${briefingCard()}${resumoExecutivoCard()}${fiboHtml}<section class="an-section an-compose"><form id="an-form"><label for="an-command">O que você quer consultar com ${E(m.nome)}?</label><div class="an-command-line"><input id="an-command" name="comando" value="${E(input)}" placeholder="${E(m.cmd)}" maxlength="2400" autocomplete="off" spellcheck="false" ${busy?'readonly':''}><button class="btn an-conselho-cta" data-noclaro type="submit" ${busy||demo?'disabled':''}>${busy?'Processando…':E(m.cta)}</button></div><details class="an847-mais"><summary>Mais opções: atalhos, comandos e premissas</summary><div class="an-modebar" role="group" aria-label="Comandos de análise">${[['ANALISE PETR4','G · Dossiê'],['RESULTADO PETR4','G · Resultados'],['TÉCNICO PETR4','L · Técnica'],['COMPARE PETR4 PBR','G · Comparar'],['CARTEIRA','Mk · Carteira'],['AGENDA','S · Agenda'],['MODO PROVA','D · Estudar']].map(([value,label])=>`<button type="button" data-an-example="${E(value)}">${label}</button>`).join('')}</div><small>Comandos: ANALISE, RESULTADO, COMPARE, TÉCNICO, CARTEIRA, AGENDA, MODO PROVA e EXPLIQUE. Ativos da B3 (PETR4, BOVA11) e dos EUA (AAPL, IVV). CARTEIRA sozinho usa os ativos da sua aba Carteira.</small><details class="an-assumptions"><summary>Premissas de DCF · opcionais</summary><p>São hipóteses suas para o modelo, não dados observados. Em branco, o app usa premissas padrão (B3: WACC 14%, crescimento 5%, perpetuidade 4%; EUA: 9%, 6% e 2,5%) e informa quais foram usadas. Bancos e ETFs não usam DCF.</p><div class="an-modebar">${[["wacc","WACC anual (%)"],["crescimento","Crescimento anual (%)"],["perpetuidade","Crescimento na perpetuidade (%)"],["anos","Anos de projeção"]].map(([key,label])=>`<label>${label}<input type="number" data-an-assumption="${key}" value="${E(premissas[key])}" step="${key==='anos'?'1':'0.1'}" ${busy?'disabled':''}></label>`).join('')}</div></details></details></form>${demo?'<p class="an-notice">Demonstração: pesquisas externas desativadas. Entre no aplicativo para usar dados reais.</p>':!SESS?'<p class="an-notice">Entre na sua conta (Mais → Conta) para pesquisar e retomar análises em outros aparelhos.</p>':''}<p class="an-status" role="status" aria-live="polite">${E(message)}</p></section>${report()}${valuationStudy()}${conselhoId==='dow'?performance():''}${historyDrawer()}`:`${briefingCard()}${message?'<p class="an-status" role="status" aria-live="polite">'+E(message)+'</p>':''}${activeJob()?report():''}`;return `<main id="an-root" class="an-page" aria-labelledby="an-title"><div class="an-screener-switch">${subnav()}</div>${conselhoBar()}${espHero}<div class="an-layout"><div class="an-main">${espBody}<p class="an-disclaimer">${E(M.disclaimer)} A ferramenta não possui certificação profissional.</p></div></div></main>`}

  // v781/v1070 — Quadro de valuation da Pesquisa enriquecido com histórico oficial CVM (dividendos anuais 5a) para Bazin Dinâmico.
 function valuationStudy(){
  const job=activeJob();
  const tickers=(job?.comando?.tickers||[]).map(t=>String(t||'').toUpperCase().replace(/\.SA$/,''));
  if(!tickers.length||!valuationRows||!w.DiarioScreenersInteligencia?.valuationBR)return '';
  const rows=tickers.slice(0,4).map(ticker=>valuationRows.find(x=>x.ticker===ticker)).filter(Boolean);
  if(!rows.length)return '';
  const n=x=>x==null?'—':'R$ '+x.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  return '<section class="an-section"><h3>Preço justo / teto · Brasil</h3>'+
   '<p class="an-notice">Estimativas condicionais de valuation para referência, cruzando múltiplos atuais com o histórico anual de proventos da CVM quando disponível.</p>'+
   '<div class="an-table"><table><thead><tr><th>Ativo</th><th>Próprio · 7%</th><th>Bazin</th><th>Bazin hist.</th><th>Graham</th><th>Justo</th></tr></thead><tbody>'+
   rows.map(row=>{const SI=w.DiarioScreenersInteligencia,v=SI.valuationBR(row);
    // v1429: Bazin, Graham e o preço justo da mesma fonte dos Rankings e dos PDFs.
    const pj=SI.precoJustoAcao?SI.precoJustoAcao(row,w.DiarioMacroFiscal||{}):{},rk=w.DiarioAnalisesPlus?.precoJustoAtivo?.(row.ticker);
    const val={proprio:v.methods.proprio,bazin:rk?.bazin??pj.bazin??null,bazinHistorico:pj.bazinHistorico??null,graham:rk?.graham??pj.graham??null,justo:rk?.justo??pj.justo??null};
    // v1651: margem pelo mesmo preço do resto do app (Research → Profit/TradingView), não pela base do snapshot.
    // v1652: preço único do módulo central (DiarioDados.px); o do Research e o retrato só como reserva.
    const pxv=Number(w.DiarioDados?.px?.(row.ticker,'BR',Number(rk?.preco)>0?Number(rk.preco):null))||Number(rk?.preco)||Number(w.DiarioPreco?.get?.(row.ticker,'br')?.px),px=pxv>0?pxv:Number(row.preco_referencia)>0?Number(row.preco_referencia):null;
    return '<tr><th>'+E(row.ticker)+'</th>'+['proprio','bazin','bazinHistorico','graham','justo'].map(k=>{const f=val[k],mg=f>0&&px?(f-px)/f*100:null;
     return '<td>'+E(n(f))+'<small> '+(mg===null?'—':mg.toFixed(1)+'%')+'</small></td>'}).join('')+'</tr>';
   }).join('')+'</tbody></table></div></section>';
 }
 async function loadValuationLocal(){
  if(valuationRows!==null||valuationLoading||!w.indexedDB)return;
  valuationLoading=true;
  let base=null;
  try{
   base=await new Promise(resolve=>{const req=indexedDB.open('diario-screeners-publicos-v1',1);
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);req.onupgradeneeded=()=>resolve(null)});
   let rows=[];
   if(base?.objectStoreNames.contains('snapshots')){
    rows=await new Promise(resolve=>{const tx=base.transaction('snapshots','readonly'),req=tx.objectStore('snapshots').get('BR');
     req.onsuccess=()=>resolve(req.result?.data?.universe_rows||req.result?.data?.rows||[]);
     req.onerror=()=>resolve([])});
   }
   rows=Array.isArray(rows)?rows.map(r=>({...r})):[];
   try{
    const cvmResp=await fetch('dados-publicos/cvm-historico.json',{cache:'force-cache'});
    if(cvmResp.ok){
     const cvm=await cvmResp.json();
     const tMap=cvm?.tickers||{},emps=cvm?.empresas||{};
     for(const r of rows){
      if(Array.isArray(r.dividendos_anuais)&&r.dividendos_anuais.length>=3)continue;
      const cnpj=tMap[String(r.ticker||'').toUpperCase()];
      const anosObj=cnpj&&emps[cnpj]?.a;
      if(!anosObj)continue;
      const anos=Object.keys(anosObj).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).slice(-5);
      const acoesAtual=Number(anosObj[String(anos.at(-1))]?.acoes)||Number(r.total_acoes)||(Number(r.valor_mercado_brl)>0&&Number(r.preco_referencia)>0?Number(r.valor_mercado_brl)/Number(r.preco_referencia):0);
      const hist=[];
      for(const ano of anos){
       const rec=anosObj[String(ano)];
       const dvd=Number(rec?.dvd);
       const acoes=acoesAtual>0?acoesAtual:Number(rec?.acoes);
       if(Number.isFinite(dvd)&&dvd>=0&&Number.isFinite(acoes)&&acoes>0){
        hist.push({ano,dpa:dvd/acoes});
       }
      }
      if(hist.length>=3)r.dividendos_anuais=hist;
     }
    }
   }catch{}
   valuationRows=rows;
  }catch{valuationRows=[]}
  finally{base?.close();valuationLoading=false;update()}
 }

 function afterRender(){const target=d.getElementById('an-search-suggestions'),html=current?.resultado?.sugestoes;if(target&&html){const frame=d.createElement('iframe');frame.title='Sugestões da Pesquisa Google';frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');frame.referrerPolicy='no-referrer';frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src https: data:">'+html;frame.className='an-search-frame';target.replaceChildren(frame)}}
 function enter(){syncAccount();afterRender();if(w.DiarioAnalisesPlus?.TABS.includes(screenTab)){w.DiarioAnalisesPlus.enter(screenTab);return}if(screenTab==='pesquisa'){void loadValuationLocal();if(!w.DiarioAnalisesPlus?.briefing?.())w.DiarioAnalisesPlus?.garantirDados?.().then(()=>update())}if(screenTab!=='pesquisa'){if(screenTab.startsWith('tecnico-'))void w.DiarioTecnico?.enter(screenTab==='tecnico-br'?'br':'world');else w.DiarioScreeners?.load(screenTab);return;}if(loadedFor!==owner()&&!loading&&SESS&&!w.DIARIO_DEMO)void history()}
 d.addEventListener('input',e=>{if(e.target.id==='an-mesa-tk'||e.target.id==='an-duelo-a'||e.target.id==='an-duelo-b'){/* v1511: o que a pessoa digitou não volta ao ativo anterior quando a tela redesenha com os dados que chegaram */rascunho1507[e.target.id]=e.target.value;return}if(e.target.id==='an-command'){input=e.target.value;conselhoId=detectMember(input);context()?.set('analises.comando',input)}if(e.target.dataset.anAssumption){premissas[e.target.dataset.anAssumption]=e.target.value;context()?.set('analises.premissas',premissas)}});
 d.addEventListener('submit',e=>{if(e.target.id==='an-form'){e.preventDefault();if(w.DIARIO_DEMO)return;{/* v1531: pedido de auditoria dos números ("AUDITORIA PRIO3", "TÉCNICO PRIO3 apenas auditoria") é exclusivo: vai direto à conferência, sem relatório nem IA. */const qA=String(input||'').trim(),tkA=(qA.toUpperCase().match(/\b[A-Z]{4}\d{1,2}\b/)||[])[0];if(tkA&&w.DiarioLivermoreTecnico1531?.detectarAuditoria?.(qA)){void perguntarNaAba1507(qA,{titulo:'Auditoria técnica: '+tkA});return}}{/* v1530: dois ou mais especialistas no mesmo pedido vão à Áurea, uma chamada por especialista. */const ids=w.DiarioConselhoMultiV1530?.detectar?.(input)||[];if(ids.length>=2){const q=String(input||'').trim();void perguntarNaAba1507(q,{titulo:'Conselho: '+ids.map(i=>w.DiarioConselhoMultiV1530.NOMES[i]).join(', ')});return}}if(conselhoId==='dalio'||/^\s*@dalio\b/i.test(input)){const q=String(input||'').trim();if(q.length<3)return;const pr=/^\s*@dalio\b/i.test(q)?q:'@dalio '+q;void perguntarNaAba1507(pr,{titulo:'Dalio responde: '+q.replace(/^\s*@dalio\b\s*/i,'').slice(0,90)});return;}if(conselhoId==='helmer'||/^\s*@helmer\b/i.test(input)){const q=String(input||'').trim();if(q.length<3)return;const pr=/^\s*@helmer\b/i.test(q)?q:'@helmer '+q;void perguntarNaAba1507(pr,{titulo:'Helmer responde: '+q.replace(/^\s*@helmer\b\s*/i,'').slice(0,90)});return;}void run()}});
 d.addEventListener('toggle',e=>{if(e.target?.id==='an-history-drawer')histOpen=!!e.target.open},true);

 // v888: relatório vetorial local, compatível com o compartilhamento nativo do iPhone/PWA.
 async function compartilharMesaPDF(av,ticket){
  if(!w.DiarioPDFiOS?.deliver)throw Error('Compartilhamento PDF indisponível neste dispositivo.');
  const load=file=>w.DiarioChunks?.load?w.DiarioChunks.load(file):new Promise((ok,no)=>{const s=d.createElement('script');s.src=file;s.onload=ok;s.onerror=()=>no(Error('Motor PDF indisponível: '+file));d.head.appendChild(s)});
  if(!w.PDFLib)await load('pdf-lib.min.js');
  if(!w.fontkit)await load('fontkit.umd.min.js');
  const P=w.PDFLib;if(!P||!w.fontkit)throw Error('Bibliotecas PDF indisponíveis.');
  const pdf=await P.PDFDocument.create();pdf.registerFontkit(w.fontkit);
  const [normal,bold,serif]=await Promise.all(['pdf-sans.ttf','pdf-sans-bold.ttf','pdf-serif-bold.ttf'].map(async file=>{const r=await fetch(file,{cache:'force-cache'});if(!r.ok){if(file==='pdf-serif-bold.ttf')return null;throw Error('Fonte PDF indisponível: '+file)}return pdf.embedFont(new Uint8Array(await r.arrayBuffer()),{subset:true})}));
  pdf.setTitle('Mesa Redonda — '+String(av.ticker||'')+' — Diário de Trader');pdf.setAuthor('Diário de Trader');
  /* v1528: Mesa Redonda no desenho padrão dos PDFs (kit visual); o código antigo segue como alternativa se o kit faltar. */
  const K=w.DiarioPDFKit?.criar?.(pdf,P,{sans:normal,bold,serif:serif||bold},{kicker:'MESA REDONDA  /  O CONSELHO',rodape:'Diário de Trader  •  Mesa Redonda  •  '+new Date().toLocaleDateString('pt-BR')+'  •  Estudo educacional, não recomendação de investimento'})||null;
  if(K){
   const fs=av.fearSetting||{},aurea=av.aurea||{},graham=av.graham||{},livermore=av.livermore||{},munger=av.munger||{};
   const preco=Number(av.preco),valor=Number.isFinite(preco)&&preco>0?'R$ '+preco.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'sem preço confirmado';
   K.pagina('Mesa Redonda · '+String(av.ticker||'').slice(0,20),[av.empresa||av.ticker,av.setor||'Setor não informado',valor+(av.precoEm?' às '+hora1696(av.precoEm):''),'Gerado em '+new Date().toLocaleString('pt-BR')].join('  ·  '));
   K.secao('Placar Áurea');
   K.tabela(['Favorável','Neutro','Cautela'],[[String(aurea.fav||0),String(aurea.neu||0),String(aurea.cau||0)]]);
   K.paragrafo(aurea.resumo||'Placar sem conclusão disponível.');
   if(av.reguaDura){
    const rg=av.reguaDura;
    K.secao('Enquadramento setorial e régua dura');
    K.kv([['Perfil',[rg.profile?.nome||av.setor,rg.profile?.riscoRotulo||''].filter(Boolean).join(' · ')],['Veredito',String(rg.vereditoReguaDura||'').toUpperCase()],['Vento macro',String(rg.ventoMacro??'')],['Risco Value Trap',rg.valueTrap?.risco+' ('+rg.valueTrap?.score+'/100)']]);
    if(rg.profile?.resumo)K.paragrafo(rg.profile.resumo,{color:K.C.muted});
   }
   const fatos=(arr)=>{const it=Array.isArray(arr)?arr.slice(0,12).map(String):[];if(it.length)K.lista(it);else K.destaque('Atenção','Informações insuficientes para emitir parecer.')};
   K.secao('Graham · '+String(graham.veredito||'Indeterminado'));fatos(graham.fatos);
   K.secao('Livermore · '+String(livermore.veredito||'Indeterminado'));fatos(livermore.fatos);
   K.secao('Munger · '+String(munger.veredito||'Indeterminado'));fatos(munger.riscos);
   K.secao('Fear-setting · Livermore e Munger');
   K.tabela(['Etapa','Resposta'],[['1. Pior cenário',fs.definir],['2. Prevenir',fs.prevenir],['3. Reparar',fs.reparar],['4. Custo da inação',fs.inacao]].map(([a,b])=>[a,String(b||'Não informado')]));
   {const CP=w.DiarioCertificadoPDF,f=CP?await CP.fotografar([av.ticker],{[String(av.ticker||'').toUpperCase()]:{px:preco,em:av.precoEm||null}}).catch(()=>null):null;CP?.anexar(pdf,P,{sans:normal,bold,serif:serif||bold},f,{rodape:false})} // v1699
   K.rodapes(0);
  }else{
  const W=595.28,H=841.89,M=42,maxW=W-M*2,ink=P.rgb(.13,.15,.19),muted=P.rgb(.39,.42,.48),gold=P.rgb(.70,.50,.23),paper=P.rgb(.97,.96,.93);
  let page,y;
  const next=()=>{page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-57,width:W,height:57,color:ink});page.drawText('DIÁRIO DE TRADER  /  O CONSELHO',{x:M,y:H-37,font:bold,size:10,color:P.rgb(1,.95,.84)});y=H-88};
  const line=(str,size=9,strong=false,color=ink,leading=size*1.5)=>{
   if(y<64)next();
   page.drawText(String(str||' '),{x:M,y,font:strong?bold:normal,size,color});y-=leading;
  };
  const wrap=(val,size=9,strong=false,color=ink)=>{
   const font=strong?bold:normal,txt=String(val??'Não informado').replace(/\s+/g,' ').trim(),terms=txt.split(' ');let cur='';
   const emit=()=>{if(cur){line(cur,size,strong,color);cur=''}};
   for(let word of terms){
    if(!word)continue;
    if(font.widthOfTextAtSize(word,size)>maxW){
     emit();
     while(word&&font.widthOfTextAtSize(word,size)>maxW){let n=1;while(n<word.length&&font.widthOfTextAtSize(word.slice(0,n+1),size)<=maxW)n++;line(word.slice(0,n),size,strong,color);word=word.slice(n)}
    }
    const test=cur?cur+' '+word:word;
    if(cur&&font.widthOfTextAtSize(test,size)>maxW)emit();
    cur=cur?cur+' '+word:word;
   }
   emit();y-=4;
  };
  const section=name=>{y-=11;if(y<92)next();line(name,11,true,gold,18)};
  const facts=(arr)=>{const items=Array.isArray(arr)?arr:[];if(!items.length)wrap('Informações insuficientes para emitir parecer.',8.7,false,muted);else for(const f of items.slice(0,12))wrap('• '+f,8.7)};
  const fs=av.fearSetting||{},aurea=av.aurea||{},graham=av.graham||{},livermore=av.livermore||{},munger=av.munger||{};
  next();line('MESA REDONDA  ·  '+String(av.ticker||'').slice(0,20),17,true,ink,25);
  wrap(av.empresa||av.ticker,11,true);
  const preco=Number(av.preco),valor=Number.isFinite(preco)&&preco>0?'R$ '+preco.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'sem preço confirmado';
  wrap([av.setor||'Setor não informado',valor,'Gerado em '+new Date().toLocaleString('pt-BR')].join('  ·  '),8,false,muted);
  section('PLACAR ÁUREA');
  wrap([aurea.fav||0,'Favorável ·',aurea.neu||0,'Neutro ·',aurea.cau||0,'Cautela'].join(' '),10,true);
  wrap(aurea.resumo||'Placar sem conclusão disponível.',9);
  if(av.reguaDura){
   const rg=av.reguaDura;
   section('ENQUADRAMENTO SETORIAL E RÉGUA DURA');
   wrap([rg.profile?.nome||av.setor,rg.profile?.riscoRotulo||'', 'Veredito: '+String(rg.vereditoReguaDura||'').toUpperCase(), 'Vento macro: '+rg.ventoMacro, 'Risco Value Trap: '+rg.valueTrap?.risco+' ('+rg.valueTrap?.score+'/100)'].filter(Boolean).join(' · '),8.8,true);
   if(rg.profile?.resumo)wrap(rg.profile.resumo,8.5,false,muted);
  }
  section('GRAHAM  ·  '+String(graham.veredito||'Indeterminado'));facts(graham.fatos);
  section('LIVERMORE  ·  '+String(livermore.veredito||'Indeterminado'));facts(livermore.fatos);
  section('MUNGER  ·  '+String(munger.veredito||'Indeterminado'));facts(munger.riscos);
  section('FEAR-SETTING  ·  LIVERMORE E MUNGER');
  for(const [label,value] of [['1. Pior cenário',fs.definir],['2. Prevenir',fs.prevenir],['3. Reparar',fs.reparar],['4. Custo da inação',fs.inacao]]){line(label,8.9,true);wrap(value||'Não informado',8.7)}
  for(const p of pdf.getPages()){p.drawRectangle({x:M,y:35,width:maxW,height:1,color:paper});p.drawText('Diário de Trader  ·  Mesa Redonda  ·  '+new Date().toLocaleDateString('pt-BR'),{x:M,y:22,size:7,font:normal,color:muted})}
  }
  const file={blob:new Blob([await pdf.save()],{type:'application/pdf'}),name:'Mesa-Redonda-'+String(av.ticker||'ativo').replace(/[^A-Z0-9-]/gi,'').slice(0,20)+'-'+new Date().toISOString().slice(0,10)+'.pdf',pages:pdf.getPageCount()};
  return w.DiarioPDFiOS.deliver(file,'Mesa Redonda '+String(av.ticker||'')+' — Diário de Trader',ticket);
 }
 d.addEventListener('submit',e=>{if(!e.target?.matches?.('[data-an-duelo-form]'))return;e.preventDefault();const a=d.getElementById('an-duelo-a')?.value?.trim().toUpperCase(),c=d.getElementById('an-duelo-b')?.value?.trim().toUpperCase();if(a)dueloA=a;if(c)dueloB=c;delete rascunho1507['an-duelo-a'];delete rascunho1507['an-duelo-b'];update()});
 d.addEventListener('diario:duelo-pronto',()=>{if(conselhoModo==='duelo')update()});
 d.addEventListener('click',async e=>{const b=e.target.closest('[data-an-duelo-pdf],[data-an-duelo-troca],[data-an-mesa-pdf],[data-an-hist-filter],[data-an-cmodo],[data-an-mesa-run],[data-an-duelo-run],[data-an-aurea-prompt],[data-an-aurea-fechar],[data-an-membro],[data-an-br-cmd],[data-an-cerebro],[data-an-example],[data-an-history],[data-an-open],[data-an-resume],[data-an-answer],[data-an-next],[data-an-export],[data-an-cancel],[data-an-del],[data-an-clean]');if(!b)return;e.preventDefault();if(b.dataset.anDueloPdf){const [ta,tb]=String(b.dataset.anDueloPdf).split(',');if(!w.DiarioScreenersRelatorio?.share)return;const ticket=w.DiarioPDFiOS?.prepare?.();try{await w.DiarioAnalisesPlus?.precosAgora?.([ta,tb]);const dd=w.DiarioAnalisesPlus?.dueloAtivos?.(ta,tb);if(!dd||!dd.a||!dd.b)throw Error('faltam dados de um dos ativos');const toRow=av=>{const base=av.raw||w.DiarioAnalisesPlus?.rowsMap?.()?.get?.(String(av.ticker||'').toUpperCase())?.raw||{},us=av.moeda==='US$';return {...base,mercado1697:us?'US':'BR',ticker:av.ticker,empresa:av.empresa||base.empresa||base.company_name||av.ticker,setor:av.setor||base.setor||base.sector||'',preco_referencia:us?base.preco_referencia??av.preco:av.preco??base.preco_referencia,updated_at:base.updated_at||new Date().toISOString().slice(0,10),pontos_positivos:av.graham?.fatos||[],pontos_negativos:av.munger?.riscos||[],tecnico:av.livermore||null}};const rA=toRow(dd.a),rB=toRow(dd.b);const mk=rA.mercado1697===rB.mercado1697?rA.mercado1697:'MISTO';if([dd.a,dd.b].some(x=>x.soTecnico))throw Error('um dos ativos não tem balanço na base, só o lado técnico');await w.DiarioScreenersRelatorio.share(mk,[rA,rB],{comparativo:true},ticket);message='PDF comparativo '+rA.ticker+' × '+rB.ticker+' preparado para salvar ou compartilhar.'}catch(err){ticket?.close?.();message='PDF indisponível: '+String(err?.message||err).slice(0,140)}update();return}if(b.dataset.anMesaPdf){const ticket=w.DiarioPDFiOS?.prepare?.();try{await w.DiarioAnalisesPlus?.precosAgora?.([b.dataset.anMesaPdf]);const av=w.DiarioAnalisesPlus?.avaliarAtivo?.(b.dataset.anMesaPdf);if(!av)throw Error('ativo fora da base');await compartilharMesaPDF(av,ticket);message='PDF da Mesa Redonda preparado para salvar ou compartilhar.'}catch(err){ticket?.close?.();message='PDF indisponível: '+String(err?.message||err).slice(0,140)}update();return}if(b.dataset.anHistFilter){histOnlyMember=!histOnlyMember;histOpen=true;update();return}if(b.dataset.anCmodo){conselhoModo=b.dataset.anCmodo;update();if(!w.DiarioAnalisesPlus?.briefing?.())w.DiarioAnalisesPlus?.garantirDados?.().then(()=>update());return}if(b.dataset.anMesaRun){const v=d.getElementById('an-mesa-tk')?.value?.trim().toUpperCase();if(v)mesaTk=v;delete rascunho1507['an-mesa-tk'];mesaReuniao1507={tk:mesaTk,em:Date.now()};update();rolarPara1507('.an-mesa-reuniao');if(!w.DiarioAnalisesPlus?.briefing?.())w.DiarioAnalisesPlus?.garantirDados?.().then(()=>{update();rolarPara1507('.an-mesa-reuniao')});return}if(b.dataset.anDueloTroca){const a=d.getElementById('an-duelo-a')?.value?.trim().toUpperCase()||dueloA,c=d.getElementById('an-duelo-b')?.value?.trim().toUpperCase()||dueloB;dueloA=c;dueloB=a;delete rascunho1507['an-duelo-a'];delete rascunho1507['an-duelo-b'];update();return}if(b.dataset.anDueloRun){const a=d.getElementById('an-duelo-a')?.value?.trim().toUpperCase(),c=d.getElementById('an-duelo-b')?.value?.trim().toUpperCase();if(a)dueloA=a;if(c)dueloB=c;delete rascunho1507['an-duelo-a'];delete rascunho1507['an-duelo-b'];update();return}if(b.dataset.anAureaFechar){aureaAba1507=null;update();return}if(b.dataset.anAureaPrompt){const p=b.dataset.anAureaPrompt;void perguntarNaAba1507(p,{titulo:b.dataset.anAureaTitulo||b.textContent.trim()});return}if(b.dataset.anMembro){const id=b.dataset.anMembro;if(CONSELHO[id]){conselhoModo='especialistas';conselhoId=id;input=CONSELHO[id].cmd;context()?.set('analises.comando',input);update();if(!w.DiarioAnalisesPlus?.briefing?.())w.DiarioAnalisesPlus?.garantirDados?.().then(()=>update())}return}if(b.dataset.anCerebro){void rodarCerebro(b.dataset.anCerebro);return}if(b.dataset.anBrCmd){const naTela1507=conselhoModo!=='especialistas'&&!!b.closest('.an-briefing');if(naTela1507)cmdOrigem1507=conselhoModo;else conselhoModo='especialistas';input=b.dataset.anBrCmd;conselhoId=detectMember(input);context()?.set('analises.comando',input);update();if(!naTela1507)d.getElementById('an-command')?.focus();if(SESS&&!w.DIARIO_DEMO&&!busy)void run();return}if(b.dataset.anDel&&!busy){const id=b.dataset.anDel;busy=true;update();try{await api({acao:'excluir',id});jobs=jobs.filter(x=>x.id!==id);if(current?.id===id)current=null;message='Análise excluída do histórico.'}catch(err){message=err.message}finally{busy=false;update()}return}if(b.hasAttribute('data-an-clean')&&!busy){busy=true;update();try{const r=await api({acao:'limpar_falhas'});jobs=jobs.filter(x=>!['falhou','cancelado'].includes(x.status));if(current&&['falhou','cancelado'].includes(current.status))current=null;message=(r.removidos||0)+' análise(s) com falha removida(s).'}catch(err){message=err.message}finally{busy=false;update()}return}if(b.dataset.anExample){input=b.dataset.anExample;conselhoId=detectMember(input);context()?.set('analises.comando',input);update();d.getElementById('an-command')?.focus();return}if(b.hasAttribute('data-an-history'))return void history();if(b.dataset.anOpen){current=jobs.find(x=>x.id===b.dataset.anOpen);if(current){conselhoModo='especialistas';conselhoId=jobOwner(current);histOpen=false;}context()?.set('analises.trabalho',current?.id);update();return}if(b.hasAttribute('data-an-resume'))return void run(current?.id);if(b.hasAttribute('data-an-cancel')&&current&&!busy){busy=true;try{const r=await api({acao:'cancelar',id:current.id});remember(r.trabalho);message='Trabalho cancelado. O histórico foi preservado.'}catch(err){message=err.message}finally{busy=false;update()}return}if(b.dataset.anNext!==undefined){input='MODO PROVA '+b.dataset.anNext;conselhoId='dow';current=null;return void run()}if(b.dataset.anAnswer!==undefined&&current&&!busy){busy=true;update();try{const r=await api({acao:'responder',id:current.id,resposta:Number(b.dataset.anAnswer)});remember({...current,resultado:{...current.resultado,avaliacao:r.avaliacao}});message='Resposta registrada.'}catch(err){message=err.message}finally{busy=false;update()}return}if(b.dataset.anExport){const data=current?.resultado;if(!data?.texto)return;if(b.dataset.anExport==='print'){
 const job=current,ticket=w.DiarioPDFiOS?.prepare();message='Preparando PDF…';update();
 try{const r=await w.DiarioPesquisaPDF.share(job,ticket);message=r.cancelled?'Compartilhamento cancelado.':'PDF preparado para salvar ou compartilhar.'}
 catch(e){ticket?.close?.();message='PDF indisponível: '+String(e.message||e).slice(0,130)}
 update();return;
}const body=data.texto+'\n\nFontes:\n'+(data.fontes||[]).map(x=>x.titulo+' — '+x.url).join('\n')+'\n\nPesquisa: '+data.consultado_em+'\nID: '+current.id;const url=URL.createObjectURL(new Blob([body],{type:'text/markdown;charset=utf-8'})),a=d.createElement('a');a.href=url;a.download='Analise-'+current.id.slice(0,8)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}});
 d.addEventListener('click',function(ev){const b=ev.target.closest('[data-an830-ia]');if(!b)return;const isTec=screenTab.startsWith('tecnico-');w.DiarioAnalises?.command((isTec?'TÉCNICO ':'ANALISE ')+b.dataset.an830Ia,isTec?'livermore':'graham')});
 w.DiarioInteligencia?.subscribe('ativo:selecionado',function(){if(typeof tab==='undefined'||tab!=='analises')return;const a=d.getElementById('an830-ficha');if(a)a.outerHTML=ficha()});
 let prevScreenTab='rankpro';
 d.addEventListener('click',function(ev){const b=ev.target.closest('[data-an-sub]');if(!b)return;ev.preventDefault();const alvoSub=b.dataset.anSub;if(alvoSub==='opcoes'){if(typeof irPara==='function'){irPara('opgrade');scrollTo(0,0)}return}if(alvoSub==='voltar_guia'||(alvoSub==='guia'&&screenTab==='guia')){const dest=prevScreenTab&&prevScreenTab!=='guia'?prevScreenTab:'rankpro';screenTab=dest;update();if(screenTab.startsWith('tecnico-'))void w.DiarioTecnico?.enter(screenTab==='tecnico-br'?'br':'world');else if(w.DiarioAnalisesPlus?.TABS.includes(screenTab))w.DiarioAnalisesPlus.enter(screenTab);else if(screenTab==='pesquisa'){if(!w.DiarioAnalisesPlus?.briefing?.())w.DiarioAnalisesPlus?.garantirDados?.().then(()=>update())}else w.DiarioScreeners?.load(screenTab);return}if(typeof tab!=='undefined'&&tab!=='analises'&&typeof irPara==='function'){if(screenTab.startsWith('tecnico-'))w.DiarioTecnico?.leave();if(screenTab!=='guia')prevScreenTab=screenTab;screenTab=alvoSub;irPara('analises');scrollTo(0,0);return}if(!['pesquisa','br','us','tecnico-br','tecnico-world','rankpro','radar','teses','guia'].includes(alvoSub)||screenTab===alvoSub)return;if(screenTab.startsWith('tecnico-'))w.DiarioTecnico?.leave();if(alvoSub==='guia'&&screenTab!=='guia')prevScreenTab=screenTab;screenTab=alvoSub;update();if(screenTab.startsWith('tecnico-'))void w.DiarioTecnico?.enter(screenTab==='tecnico-br'?'br':'world');else if(w.DiarioAnalisesPlus?.TABS.includes(screenTab))w.DiarioAnalisesPlus.enter(screenTab);else if(screenTab==='pesquisa'){if(!w.DiarioAnalisesPlus?.briefing?.())w.DiarioAnalisesPlus?.garantirDados?.().then(()=>update())}else w.DiarioScreeners?.load(screenTab)});
 d.addEventListener('input',function(ev){const i=ev.target.closest?.('[data-an-swf]');if(!i)return;const tk=i.closest('[data-an-swf-tk]')?.dataset.anSwfTk;if(!tk)return;const f=SWF[tk]||(SWF[tk]={dir:'buy'});f[i.dataset.anSwf]=i.type==='checkbox'?i.checked:i.value;if(f.erros&&f.erros[i.dataset.anSwf]){delete f.erros[i.dataset.anSwf];}});
 d.addEventListener('change',function(ev){const i=ev.target.closest?.('[data-an-swf="exigeObv"]');if(!i)return;const tk=i.closest('[data-an-swf-tk]')?.dataset.anSwfTk;if(tk){(SWF[tk]||(SWF[tk]={dir:'buy'})).exigeObv=i.checked;}});
 d.addEventListener('click',function(ev){
  const b=ev.target.closest?.('[data-an-swf-dir],[data-an-swf-sugerir],[data-an-swf-enviar],[data-an-swf-abrir]');if(!b)return;
  const tk=b.closest('[data-an-swf-tk]')?.dataset.anSwfTk;if(!tk)return;ev.preventDefault();
  const f=SWF[tk]||(SWF[tk]={dir:'buy'}),RT=w.DiarioResearchTeses;
  if(b.dataset.anSwfDir){f.dir=b.dataset.anSwfDir;f.erros={};f.msg='';update();return}
  if(b.hasAttribute('data-an-swf-abrir')){try{localStorage.setItem('diario-teses-subtab-v1083',JSON.stringify('tec'))}catch{}const ir=d.querySelector('[data-an-sub="teses"]');if(ir)ir.click();return}
  if(b.hasAttribute('data-an-swf-sugerir')){
   f.busy='sugerir';f.msg='';update();
   RT.sugerirSetupManual(tk,null,f.dir).then(r=>{
    if(!r?.ok){f.msg=r?.erro||'Não foi possível ler o gráfico agora.';return}
    Object.assign(f,{gatilho:r.gatilho,stop:r.stop,alvo1:r.alvo1,alvo2:r.alvo2,obv:r.obv,esticamento:r.esticamento,precoAtual:r.precoAtual,erros:{}});
    f.msg='Sugestão pelo gráfico diário (último fechamento R$ '+String(r.precoAtual).replace('.',',')+'): ajuste os níveis se quiser antes de enviar.';
   }).catch(()=>{f.msg='Não foi possível ler o gráfico agora.'}).finally(()=>{f.busy=false;update()});
   return;
  }
  const r=RT.adicionarSetupManual({ticker:tk,dir:f.dir,gatilho:f.gatilho,stop:f.stop,alvo1:f.alvo1,alvo2:f.alvo2===''?null:f.alvo2,exigeObv:!!f.exigeObv,obv:f.obv,esticamento:f.esticamento,precoAtual:f.precoAtual,origem:'Livermore (manual)'});
  if(!r.ok){f.erros=r.erros;f.msg='Corrija os campos destacados.';f.enviado=false;update();const p=Object.keys(r.erros)[0];d.getElementById('an-swf-'+p)?.focus();return}
  f.erros={};f.enviado=true;f.msg=tk+' foi para o Swing Trade › Setups manuais: '+(f.dir==='sell'?'venda ao perder':'compra ao romper')+' R$ '+String(r.gatilho).replace('.',',')+', stop R$ '+String(r.stop).replace('.',',')+(r.rr!=null?', '+String(r.rr).replace('.',',')+' vezes o risco':'')+(f.exigeObv?', com OBV exigido':'')+'.';
  update();
 });
 w.DiarioAnalises={view,enter,refresh:()=>update(),subnavOpcoes:()=>subnav('opcoes'),syncAccount,history,abrirBusca949(tipo,id){if(!w.DiarioAnalisesPlus?.prepararBusca949(tipo,id))return false;if(screenTab.startsWith('tecnico-'))w.DiarioTecnico?.leave();screenTab=tipo==='tese'?'teses':'rankpro';if(typeof tab!=='undefined'&&tab==='analises'){update();w.DiarioAnalisesPlus.enter(screenTab)}return true},command:function(value,membro){input=String(value||'');conselhoId=membro&&CONSELHO[membro]?membro:detectMember(input);screenTab='pesquisa';context()?.set('analises.comando',input);update();d.getElementById('an-command')?.focus()}};
})(window,document);

/* Screeners Quant BR/EUA: componente isolado na aba Análises. Carteira é apenas leitura. */
;(function(w,d){'use strict';
const E=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fmt=(n,dg=1)=>n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('pt-BR',{minimumFractionDigits:dg,maximumFractionDigits:dg});
const pct=(x)=>x==null||!Number.isFinite(Number(x))?'—':fmt(x,1)+'%';
/* v1652: preço único (DiarioDados.px: Profit → o mais novo) e múltiplos centrais (DiarioDados.multiplos, com os
 * mesmos LIMITES de todas as telas) para a tabela, a ficha, o simulador e o "Abaixo do teto". O retrato é a reserva. */
function pxUnico1652(row,m){const p0=Number(row?.preco_referencia??row?.preco??row?.price),r=p0>0?p0:null;try{const v=Number(w.DiarioDados?.px?.(row?.ticker,String(m).toLowerCase()==='us'?'US':'BR',r));return v>0?v:r}catch{return r}}
function multUnico1652(row,m){
 const px=pxUnico1652(row,m),D=w.DiarioDados;
 const p0=Number(row?.preco_referencia??row?.preco??row?.price);
 let mm=null;try{mm=D?.multiplos&&p0>0?D.multiplos({...row,preco_base1652:p0},px):null}catch{mm=null}
 if(mm)return {preco:px,pl:mm.pl,pvp:mm.pvp,dy:mm.dy,ev_ebitda:mm.ev_ebitda,cap:mm.cap,fator:mm.fator};
 const nn=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
 return {preco:px,pl:nn(row?.pl),pvp:nn(row?.pvp),dy:nn(row?.dividend_yield??row?.dy),ev_ebitda:nn(row?.ev_ebitda),cap:nn(row?.valor_mercado_brl)};
}
// v1652: cópia só para exibir (preço único + múltiplos centrais). A valuação recebe a linha original.
function linhaVis1652(row,m){const mm=multUnico1652(row,m);if(!row||!(mm.preco>0))return row;return {...row,preco_referencia:mm.preco,pl:mm.pl,pvp:mm.pvp,dividend_yield:mm.dy,...(row.dividendo_pago!=null&&mm.fator>0?{dividendo_pago:row.dividendo_pago/mm.fator}:{}),ev_ebitda:mm.ev_ebitda,valor_mercado_brl:mm.cap}}
const mny=(x,usd)=>x==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:usd?'USD':'BRL',maximumFractionDigits:0,notation:'compact'}).format(Number(x));
const state={br:{},us:{}},cache=new Map();let timer=null,reqId=0;
function init(m){const s=state[m]||(state[m]={});if(s.preset===undefined)Object.assign(s,{search:'',sector:'',custody:'todos',liquidity:'0',cap:'all',preset:'top',order:'score',tgLP:'0',tgDiv:'0',tgMag:'0',yieldAceitavel:'0.07',safetyMethod:'todos',page:0,chart:'auto',zoom:1,panX:0,panY:0,focus:'',detailTicker:'',selected:[],selectedRows:{},rows:null,data:null,loading:false,error:'',pdfBusy:false,pdfError:'',topData:null,topBusy:false,topError:'',topPdfBusy:false,topPdfMessage:'',requested:''});const uid=owner();if(s.account!==uid){s.account=uid;s.selected=[];s.selectedRows={};s.detailTicker='';s.focus='';s.data=null;s.topData=null;s.topError='';s.topBusy=false;s.topPdfMessage='';}return s}
let holdingsCache=[],holdingsAt=0,holdingsOwner='';function holdings(){const uid=typeof SESS!=='undefined'&&SESS?.uid?SESS.uid:'local';if(holdingsOwner===uid&&Date.now()-holdingsAt<5000)return holdingsCache;try{const snapshot=w.pfCalc();holdingsCache=(snapshot.pos||[]).filter(p=>+p.q>0&&+p.v>0).map(p=>({ticker:String(p.tk||'').toUpperCase().replace(/\.SA$/,''),market:p.mk,pct:Number(p.peso)||0,sector:p.setor||'',value:Number(p.v)||0}));holdingsAt=Date.now();holdingsOwner=uid;return holdingsCache}catch{return []}}
function owner(){return typeof SESS!=='undefined'&&SESS?.uid?SESS.uid:'local'}
function owned(){return [...new Set(holdings().map(p=>p.ticker))].slice(0,80)}
function ownRow(row){const k=String(row?.ticker||'').toUpperCase(),b=String(row?.bdr_ticker||'').toUpperCase();return holdings().find(p=>p.ticker===k||(b&&p.ticker===b))||null}
function options(list,value){return list.map(([v,label])=>'<option value="'+E(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+E(label)+'</option>').join('')}
const labels={br:{roe:'ROE mediano',dy:'DY mediano',payout:'Payout implícito mediano',momentum:'Momentum 12-1 mediano'},us:{roic:'ROIC mediano',forward_pe:'Forward P/E mediano',total_yield:'Total Yield mediano',momentum:'Momentum 12-1 mediano'}};
function opts(m,s){const presets=m==='br'?[['top','Top Score BR'],['dividendos','Vacas Leiteiras (DY + FCF)'],['valor','Qualidade Descontada (ROIC + Value)'],['bancos','Bancos & Seguros (ROE x P/VP)']]:
[['top','Top Score US'],['compounders','Compounders'],['garp','GARP'],['rule40','Tech Rule of 40'],['buybacks','Shareholder Cannibals']];
const sectors=(s.data?.sectors||[]).filter(Boolean).sort((a,b)=>a.localeCompare(b));
return '<div class="scr-filters"><label>Buscar ticker ou empresa<input type="search" data-scr-search="'+m+'" value="'+E(s.search)+'" placeholder="Ticker / empresa" autocomplete="off"></label>'+
'<label>Setor<select data-scr-filter="sector">'+options([['','Todos os setores'],...sectors.map(x=>[x,x])],s.sector)+'</select></label>'+
'<label>Custódia<select data-scr-filter="custody">'+options([['todos','Todos'],['carteira','Na Minha Carteira'],['fora','Fora da Carteira'],['observados','Só observados']],s.custody)+'</select></label>'+
(m==='br'?'<label>Liquidez<select data-scr-filter="liquidity">'+options([['0','Todas'],['1000000','> R$ 1M/dia'],['5000000','> R$ 5M/dia'],['20000000','> R$ 20M/dia']],s.liquidity)+'</select></label>':
'<label>Capitalização<select data-scr-filter="cap">'+options([['all','All Stocks'],['large','Large Cap'],['mid','Mid Cap'],['small','Small Cap']],s.cap)+'</select></label>')+
'<label>Estratégia<select data-scr-filter="preset">'+options(presets,s.preset)+'</select></label>'+(m==='br'?'<label>Yield aceito<select data-scr-filter="yieldAceitavel">'+options([['0.06','6%'],['0.07','7%'],['0.08','8%']],s.yieldAceitavel)+'</select></label>':'')+
(m==='br'?'<label>Comprar abaixo de<select data-scr-filter="safetyMethod">'+options([['todos','Todos'],['proprio','Preço teto (sua fórmula)'],['bazin','Bazin 6%'],['bazinDinamico','Bazin dinâmico'],['graham','Graham']],s.safetyMethod)+'</select></label>':'')+'</div>';
}
function coverage(m,s){const c=s.data?.coverage||{},total=Number(s.data?.total||0),scores=Number(c.com_score||0);
const scorePct=total?((scores/total)*100).toFixed(1).replace('.',','):'0';
return '<div class="scr-coverage" role="status">'+
'<span><b>'+fmt(total,0)+'</b> ativos filtrados</span>'+
'<span><b>'+fmt(Number(c.cobertura_media_pct)||0,1)+'%</b> cobertura média dos indicadores</span>'+
'<span><b>'+fmt(scores,0)+'</b> scores completos ('+scorePct+'%)</span>'+
'<span class="scr-coverage-note">Métricas ausentes ficam como “—”. Os scores só aparecem quando todas as famílias necessárias têm dados.</span>'+
'</div>'}
function kpis(m,s){const v=s.data?.medians||{};return '<div class="scr-kpis">'+Object.entries(labels[m]).map(([key,label])=>'<div class="scr-kpi"><span>'+E(label)+'</span><b>'+((key==='forward_pe')?fmt(v[key],1):pct(v[key]))+'</b></div>').join('')+'</div>'}
function stats(m,s){
 const arr=s.data?.scatter||[], scored=arr.filter(r=>r.score!=null);
 const byScore=[...scored].sort((a,b)=>b.score-a.score)[0];
 const byRoic=[...arr].filter(r=>r.roic!=null&&r.roic>0).sort((a,b)=>b.roic-a.roic)[0];
 const pageRows=(s.data?.rows||[]).map(r=>({ticker:r.ticker,dy:r.dividend_yield,fcf_margin:r.fcf_margin}));
 const candidates=[...arr,...pageRows];
 const dy=[...candidates].filter(r=>r.dy!=null&&r.dy>0&&
   (m==='br'?r.payout!=null&&r.payout>=20&&r.payout<=90&&r.fcf_yield!=null&&r.fcf_yield>0:
     r.fcf_margin!=null&&r.fcf_margin>0)).sort((a,b)=>b.dy-a.dy)[0];
 const byDy=[...candidates].filter(r=>r.dy!=null&&r.dy>0).sort((a,b)=>b.dy-a.dy)[0];
 const momentum=[...arr].filter(r=>r.momentum!=null).sort((a,b)=>b.momentum-a.momentum)[0];
 const cards=[[(byScore?'Maior score':'Maior ROIC (parcial)'),byScore||byRoic,byScore?'score':'roic','Não equivale a preço-alvo ou assimetria.'],
   [(dy?'DY com FCF positivo':'Maior DY (não validado)'),dy||byDy,'dy','Histórico; não garante pagamento futuro.'],
   ['Líder de momentum',momentum,'momentum','Reflete preço passado, não previsão.']];
 return '<section class="scr-highlights">'+cards.map(([label,r,k,note])=>
  '<div class="scr-highlight"><span>'+E(label)+'</span><b>'+(r?E(r.ticker):'Sem dados suficientes')+'</b>'+
  '<small>'+(r?(k==='score'?'Score '+fmt(r.score,1):pct(r[k])):E(note))+'</small></div>').join('')+
 '</section><p class="scr-hint">Destaques apenas da amostra exibida pelos Rankings (até 300 ativos); não é ranking de todo o mercado.</p>';
}
function chart(m,s){
 const view=w.DiarioScreenersGrafico?.plot(m,s,ownRow);
 return view||'<section class="scr-panel"><p>Gráfico indisponível. Atualize o aplicativo.</p></section>';
}
/* v846: gráficos fundamentalistas da ficha — desenhados no aparelho (SVG), sem nova consulta. */
const MENOR_MELHOR=new Set(['pl','pvp','ev_ebitda','div_liq_ebitda','forward_pe','peg_ratio','divida_liquida_ebitda','p_l','p_vp','net_debt_ebitda','ev_fcf','short_interest_pct']);
function graficoValuation(row,v){
 // v1651: preço atual (Profit → TradingView) quando houver; senão a base do snapshot.
 // v1652: preço único do módulo central (DiarioDados.px); Research e retrato como reserva.
 const pv=Number(w.DiarioDados?.px?.(row?.ticker,'BR',null))||Number(w.DiarioAnalisesPlus?.precoJustoAtivo?.(row?.ticker)?.preco)||Number(w.DiarioPreco?.get?.(row?.ticker,'br')?.px),preco=pv>0?pv:Number(row?.preco_referencia);if(!v||!(preco>0))return '';
 // v1652: Bazin do motor único (yield dinâmico), não mais 6% fixo.
 const itens=[['proprio','Sua fórmula'],['bazin','Bazin '+fmt((v.config?.yieldBazin||.06)*100,1).replace(/,0$/,'')+'%'],['bazinDinamico','Bazin dinâmico'],['graham','Graham']].map(([k,l])=>[l,Number(v.methods?.[k])]).filter(x=>x[1]>0);
 if(!itens.length)return '';
 const max=Math.max(preco,...itens.map(x=>x[1]))*1.12,W=320,lin=26,H=itens.length*lin+30,x0=104,larg=W-x0-8,px=x=>x0+larg*x/max;
 const barras=itens.map(([l,val],i)=>{const y=8+i*lin,acima=val>=preco;return '<text x="0" y="'+(y+13)+'" class="rot">'+l+'</text><rect x="'+x0+'" y="'+(y+2)+'" width="'+Math.max(2,px(val)-x0).toFixed(1)+'" height="14" rx="2" class="'+(acima?'ok':'neg')+'"/><text x="'+Math.min(W-2,px(val)+4).toFixed(1)+'" y="'+(y+13)+'" class="val"'+(px(val)>W-60?' text-anchor="end" dx="-8"':'')+'>'+fmt(val,2)+'</text>'}).join('');
 const xp=px(preco).toFixed(1);
 return '<figure class="scr846-fig"><figcaption>Preço × valor justo</figcaption><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Preço atual comparado aos valores justos">'+barras+
  '<line x1="'+xp+'" x2="'+xp+'" y1="2" y2="'+(H-16)+'" class="px"/><text x="'+xp+'" y="'+(H-3)+'" text-anchor="middle" class="pxt">preço R$ '+fmt(preco,2)+'</text></svg>'+
  '<p class="scr-hint">Verde: valor justo acima do preço (margem de segurança). Vermelho: abaixo do preço.</p></figure>';
}
function graficoPosicao(row,meta,s){
 const linhas=(s.data?.rows||[]).concat(s.topData?.rows||[]),vistos=new Set(),todos=linhas.filter(r=>r&&!vistos.has(r.ticker)&&vistos.add(r.ticker));
 /* v847: compara primeiro com empresas do mesmo setor (banco com banco); com poucas no setor, usa todo o ranking. */
 const setor=row.setor||row.sector||'',doSetor=setor?todos.filter(r=>(r.setor||r.sector)===setor):[],base=doSetor.length>=6?doSetor:todos,ref=doSetor.length>=6?'do setor '+setor:'do ranking';
 if(base.length<6)return '';
 const ms=meta.parts.flatMap(p=>p.metrics).filter(x=>x.number!=null).slice(0,10);
 const itens=ms.map(x=>{const vals=base.map(r=>Number(r[x.key])).filter(Number.isFinite);if(vals.length<6)return null;
  const abaixo=vals.filter(v=>v<x.number).length,iguais=vals.filter(v=>v===x.number).length,pct=(abaixo+iguais/2)/vals.length*100;
  return {label:x.label,valor:x.number,unit:x.unit,p:MENOR_MELHOR.has(x.key)?100-pct:pct}}).filter(Boolean);
 if(itens.length<2)return '';
 return '<figure class="scr846-fig"><figcaption>Posição '+E(ref)+' por indicador</figcaption><div class="scr846-pos">'+itens.map(x=>
  '<div class="scr846-li"><span>'+E(x.label)+' <small>'+fmt(x.valor,1)+(x.unit==='%'?'%':x.unit==='x'?'x':'')+'</small></span><span class="scr846-bar" title="Melhor que '+Math.round(x.p)+'% dos ativos listados"><i style="width:'+Math.round(x.p)+'%" class="'+(x.p>=66?'ok':x.p>=33?'at':'neg')+'"></i></span><b>'+Math.round(x.p)+'</b></div>').join('')+
  '</div><p class="scr-hint">0 a 100: quanto maior, melhor o ativo neste indicador em relação aos '+base.length+' ativos '+E(ref)+' carregados (P/L, P/VP e dívida contam ao contrário).</p></figure>';
}
function tecnicoFicha(row,m){
 const n=k=>row[k]==null||row[k]===''?NaN:Number(row[k]);
 const mm0=n('dist_mm200_pct'),mom=n('momentum_12_1'),rsi=n('rsi_14'),preco0=n('preco_referencia'),moeda=m==='us'?'US$':'R$';
 // v1652: preço único; a MM200 continua a do retrato e a distância é refeita com ela (mesma conta de antes).
 const preco=(typeof pxUnico1652==='function'?pxUnico1652(row,m):null)??preco0,mm=Number.isFinite(mm0)&&preco0>0&&preco>0&&Math.abs(preco-preco0)>1e-9?(preco/(preco0/(1+mm0/100))-1)*100:mm0;
 if(![mm,mom,rsi].some(Number.isFinite))return '';
 const alta=Number.isFinite(mm)&&mm>=0,tend=Number.isFinite(mm)?(alta?['Alta','ok']:['Baixa','neg']):['Sem dado',''];
 const mm200=Number.isFinite(mm)&&preco>0?preco/(1+mm/100):null,abs=Math.abs(mm);
 const L=[];
 /* v852: explicação em linguagem simples, montada no aparelho a partir dos números da ficha. */
 if(Number.isFinite(mm))L.push('<b>Média de 200 dias:</b> é o preço médio de quase um ano'+(mm200?' (≈ '+moeda+' '+fmt(mm200,2)+')':'')+'. O preço está '+fmt(abs,1)+'% '+(alta?'acima':'abaixo')+' dela. '+
  (alta?'Em média, quem comprou no último ano está no lucro, e a média costuma funcionar como suporte nas correções.':'Em média, quem comprou no último ano está no prejuízo; quando o preço volta perto da média, muita gente vende para sair no zero a zero, e ela vira resistência.')+
  ' '+(abs>=20?'Distância grande: o movimento é forte e longo.':abs>=5?'Distância moderada: tendência definida, sem exagero.':'Perto da média: a tendência ainda está indefinida.'));
 if(Number.isFinite(mom))L.push('<b>Momentum 12-1:</b> retorno de 12 meses sem contar o último mês ('+(mom>0?'+':'')+fmt(mom,1)+'%). '+
  (mom>15?'Ano forte.':mom>3?'Ano levemente positivo.':mom>=-3?'Ano praticamente de lado.':mom>=-15?'Ano levemente negativo.':'Ano fraco.')+
  (Number.isFinite(mm)&&mm<0&&mom>0?' Como o ano ainda está positivo e o preço está abaixo da média, a queda aconteceu nos últimos meses e foi rápida.':Number.isFinite(mm)&&mm>0&&mom<0?' O preço já recuperou a média, mas o ano ainda está negativo: recuperação recente.':''));
 if(Number.isFinite(rsi))L.push('<b>RSI '+fmt(rsi,0)+':</b> '+(rsi<=30?'sobrevendido. A queda recente foi forte e pode haver um repique, mas em tendência de baixa o RSI pode ficar abaixo de 30 por semanas; sozinho não é sinal de compra.':rsi>=70?'sobrecomprado. A alta recente foi forte; correções são comuns, mas em tendência de alta ele pode ficar acima de 70 por um tempo.':'neutro: nem euforia nem pânico no curto prazo.'));
 const virar=alta?'A tendência de alta perde força se o preço fechar abaixo da média de 200'+(mm200?' (≈ '+moeda+' '+fmt(mm200,2)+')':'')+' e fizer topos mais baixos.':
  'Para a tendência virar para alta, o preço precisa voltar e fechar acima da média de 200'+(mm200?' (≈ '+moeda+' '+fmt(mm200,2)+')':'')+', fazer um fundo mais alto que o anterior e o RSI passar de 50.';
 return '<div class="scr847-tec"><b>Momento técnico</b><span class="'+tend[1]+'">Tendência de '+tend[0]+'</span>'+
  '<ul class="scr852-exp">'+L.map(x=>'<li>'+x+'</li>').join('')+'<li><b>O que mudaria o quadro:</b> '+virar+'</li></ul>'+
  '<small class="mut">'+(tend[1]==='ok'?'Valuation barato com tendência de alta é a combinação mais favorável.':'Preço barato em tendência de baixa pode ficar mais barato: espere o gráfico confirmar.')+'</small>'+
  '<div class="scr852-ia" data-scr852-ia="'+E(row.ticker)+'">'+(()=>{let c=null;try{c=JSON.parse(sessionStorage.getItem(iaChave(row.ticker,m))||'null')}catch{}return c?iaHtml(c):'<button type="button" class="btn s" data-scr-ia="'+E(row.ticker)+'">✦ Explicar cenário com a IA</button>'})()+'</div></div>';
}
/* v852: riscos com o porquê, a partir dos números da ficha (sem IA). */
const ESTATAIS=new Set(['BBAS3','PETR3','PETR4','CMIG3','CMIG4','CSMG3','SAPR3','SAPR4','SAPR11','BRSR3','BRSR5','BRSR6','BAZA3','BNBR3','CEEB3','CEEB5','CEBR3','CEBR5','CEBR6','CASN3','CASN4','BEES3','BEES4','BGIP3','BGIP4','BMEB3','BMEB4']);
/* v853: quando Graham, Bazin e a fórmula por lucro enganam. */
function avisoValuation(row,valuation){
 const set=String(row.setor||row.sector||''),A=[];
 if(/banc|financ|segur|bank|insur/i.test(set))A.push('Banco/seguradora: Graham e Bazin usam lucro e patrimônio contábeis, que em banco dependem de provisões para calote. Compare P/VP e ROE com outros bancos, não com empresas comuns.');
 if(/petr|oil|gas|miner|mining|sider|steel|metal|papel|celulose|paper|pulp|qu[ií]mic|chemic|commodit/i.test(set))A.push('Setor cíclico: o lucro sobe e desce com o preço da commodity. Valor justo calculado com o lucro de um ano bom fica alto demais (e o de um ano ruim, baixo demais); prefira a média de vários anos na Avaliação histórica.');
 if(valuation?.estimados?.proprio)A.push('Seu preço teto está estimado pelo snapshot (P/L e payout implícito), não por lucro projetado. Preencha os campos da sua fórmula ou use "Pedir à IA (Pesquisa)" antes de usar o desconto.');
 return A.length?'<div class="scr853-aviso"><b>Cuidado com o valor justo</b><ul>'+A.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></div>':'';
}
function riscosExplicados(row,meta,valuation,m,s){
 const R=[],n=k=>{const raw=row[k],v=Number(raw);return raw!=null&&raw!==''&&Number.isFinite(v)?v:null},med=medianasMercado(m)||s.data?.medians||{},banco=/banc|financ|segur|bank|insur/i.test(String(row.setor||row.sector||''));
 const roe=n('roe'),pvp=n('pvp'),pl=n('pl'),dy=n('dividend_yield'),pay=n('payout_implicito'),dv=n(m==='us'?'net_debt_ebitda':'div_liq_ebitda'),mom=n('momentum_12_1'),mm=n('dist_mm200_pct');
 if(roe!=null&&med.roe!=null&&roe<med.roe)R.push(['Rentabilidade abaixo dos pares','ROE de '+fmt(roe,1)+'% contra mediana de '+fmt(med.roe,1)+'%: a empresa gera menos lucro para cada real de patrimônio. Quando o ROE cai, o mercado costuma pagar menos pela ação.']);
 if(pvp!=null&&pvp>0&&pvp<0.7)R.push(['Mercado desconfia do patrimônio','P/VP de '+fmt(pvp,2)+'x: a ação vale menos que o patrimônio contábil. Isso costuma refletir medo de lucro em queda'+(banco?', de inadimplência e de mais provisões para calote':' ou de ativos que valem menos do que o balanço mostra')+'. Barato por P/VP pode continuar barato se o lucro não voltar.']);
 if(ESTATAIS.has(String(row.ticker).toUpperCase()))R.push(['Controle estatal','O governo é o controlador: decisões de preço, crédito, dividendos ou investimentos podem atender a objetivos políticos e não só ao acionista. Esse risco costuma aumentar o desconto da ação.']);
 if(banco)R.push(['Risco de crédito','Em banco, o lucro depende de quanto dos empréstimos é pago: alta da inadimplência obriga a provisionar perdas, o que reduz o lucro e os dividendos.']);
 if(pl!=null&&pl<=0)R.push(['Prejuízo','P/L negativo: a empresa teve prejuízo nos últimos 12 meses. Valuation por lucro (Bazin, Graham, sua fórmula) fica frágil até o lucro voltar.']);
 if(dy!=null&&dy>8&&pay!=null&&pay>90)R.push(['Dividendo pode não se repetir','DY de '+fmt(dy,1)+'% com payout de '+fmt(pay,0)+'%: a empresa distribui quase tudo o que lucra; qualquer queda de lucro tende a cortar o dividendo.']);
 if(dv!=null&&dv>3)R.push(['Dívida alta','Dívida líquida de '+fmt(dv,1)+'x o EBITDA: com juros altos, boa parte do caixa vai para pagar a dívida, sobrando menos para crescer e distribuir.']);
 if(mm!=null&&mm<0&&mom!=null)R.push(['Tendência contra','Preço '+fmt(Math.abs(mm),1)+'% abaixo da média de 200 dias'+(mom<0?' e ano negativo':'')+': mesmo barata, a ação pode seguir caindo enquanto o fluxo vendedor não acabar.']);
 const mg=valuation?.margins?.proprio;if(mg!=null&&mg<0)R.push(['Acima do seu preço teto','Pela sua fórmula o preço está '+fmt(Math.abs(mg),1)+'% acima do teto'+(valuation?.estimados?.proprio?' (teto estimado pelo snapshot; confirme lucro projetado e payout)':'')+'.']);
 return R.slice(0,7);
}
const iaChave=(tk,m)=>'scr957-ia|'+owner()+'|'+m+'|'+tk+'|'+new Date().toISOString().slice(0,10);
function iaHtml(r){
 if(r?.texto)return '<div class="scr852-res" style="font-size:14px;line-height:1.6">'+String(r.texto).split(/\n{2,}/).map(p=>'<p style="margin:0 0 8px">'+E(p).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s.,;:!?])/g,'$1<em>$2</em>').replace(/^\*+|\*+$/gm,'').replace(/\n/g,'<br>')+'</p>').join('')+'<p class="scr-hint">Análise direta gerada pela IA com os números desta ficha. Não é recomendação.</p></div>';
 const v=r?.resultado||{};return '<div class="scr852-res"><p><b>Tendência:</b> '+E(v.tendencia)+'</p><p><b>Por que está nesse cenário:</b> '+E(v.cenario)+'</p>'+
  (Array.isArray(v.riscos)&&v.riscos.length?'<b>Riscos</b><ul>'+v.riscos.map(x=>'<li><b>'+E(x.risco)+':</b> '+E(x.por_que)+'</li>').join('')+'</ul>':'')+
  (Array.isArray(v.o_que_observar)&&v.o_que_observar.length?'<b>O que observar</b><ul>'+v.o_que_observar.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>':'')+
  '<p class="scr-hint">Análise gerada pela IA com os números desta ficha. Não é recomendação.</p></div>';
}
function fatosFicha950(tk,m,s,row){
 const meta=w.DiarioScreenersInteligencia?.diagnostics(m.toUpperCase(),row),v=m==='br'?vBR(row,s):null,num=k=>row[k]==null?'sem dado':fmt(Number(row[k]),2);
 const mmVal=row.dist_mm200_pct==null?null:Number(row.dist_mm200_pct);
 const mmTxt=mmVal==null||!Number.isFinite(mmVal)?'sem dado':fmt(mmVal,2)+'% ('+(mmVal>=0?'preço ACIMA da MM200':'preço ABAIXO da MM200')+')';
 const tsy=row.total_shareholder_yield??row.totalYield;
 const usExtras=m==='us'?' · Total Shareholder Yield (dividendos+recompras): '+(tsy==null?'sem dado':fmt(Number(tsy),2)+'%')+(row.fcf_yield!=null?' · FCF yield: '+fmt(Number(row.fcf_yield),2)+'%':''):'';
 const regraMkt=m==='us'
  ?'REGRAS DO MERCADO EUA: empresa listada nos EUA (USD, NYSE/Nasdaq). Juro de referência = Fed Funds / Treasury 10Y (NUNCA citar Selic nem B3 como risco da empresa). Avaliar retorno ao acionista por ROIC, FCF, margens e recompras (Total Shareholder Yield) — NÃO cobrar dividendo alto ou payout de empresas americanas de tecnologia/semicondutores/crescimento (dividendos EUA têm 30% de IR na fonte).'
  :'REGRAS DO MERCADO BR: empresa listada na B3 (BRL). Juro de referência = Selic / curva DI.';
 return ['ATIVO: '+tk+' ('+(m==='us'?'EUA':'BR')+') · '+(row.empresa||row.company_name||'')+' · setor '+(row.setor||row.sector||'não informado'),
  regraMkt,
  'Preço de referência: '+num('preco_referencia')+(m==='us'?' USD':' BRL')+' · snapshot: '+(s.data?.last_update||s.topData?.last_update||'data não informada'),
  'Posição vs MM200: '+mmTxt+' · Momentum 12-1: '+num('momentum_12_1')+'% · RSI 14: '+num('rsi_14'),
  'ROE: '+num('roe')+'% · ROIC: '+num('roic')+'% · P/L: '+num('pl')+' · P/VP: '+num('pvp')+' · DY: '+num('dividend_yield')+'% · Payout: '+num('payout_implicito')+'%'+usExtras+' · Dívida/EBITDA: '+num(m==='us'?'net_debt_ebitda':'div_liq_ebitda'),
  meta?'Nota '+(meta.score==null?'sem dado':fmt(meta.score,0)+'/100')+' · pilares: '+meta.parts.map(p=>p.name+' '+(p.points==null?'—':fmt(p.points,1)+'/'+fmt(p.weight,1))).join('; '):'',
  v?'Preço teto: '+(v.methods.proprio==null?'sem dado':fmt(v.methods.proprio,2))+' · margem '+(v.margins.proprio==null?'—':fmt(v.margins.proprio,1)+'%')+' · Graham '+(v.methods.graham==null?'—':fmt(v.methods.graham,2))+' · Bazin '+(v.methods.bazin==null?'—':fmt(v.methods.bazin,2)):'',
  (()=>{const full=medianasMercado(m),md=full||s.data?.medians||{};return (full?'Medianas do mercado inteiro'+(md.n?' ('+md.n+' ações)':''):'Medianas da amostra disponível')+': ROE '+(md.roe==null?'—':fmt(md.roe,1)+'%')+' · DY '+(md.dy==null?'—':fmt(md.dy,1)+'%')+(m==='us'?' · Total shareholder yield '+((md.total_yield??md.totalYield)==null?'—':fmt(md.total_yield??md.totalYield,1)+'%'):'')})()].filter(Boolean).join('\n');
}
async function explicarIA(tk,m,s,box){
 const row=(s.data?.rows||[]).find(x=>x.ticker===tk)||(s.topData?.rows||[]).find(x=>x.ticker===tk)||s.selectedRows[tk]||(s.data?.universe_rows||[]).find(x=>x.ticker===tk);if(!row||!box)return;
 const chave=iaChave(tk,m),uid=owner();
 let r=null;try{r=JSON.parse(sessionStorage.getItem(chave)||'null')}catch{}
 const desenha=r=>{if(uid!==owner())return;const alvo=box.isConnected?box:[...d.querySelectorAll('#an-root [data-scr852-ia]')].find(e=>e.dataset.scr852Ia===tk);if(alvo)alvo.innerHTML=iaHtml(r)};
 if(r)return desenha(r);
 box.innerHTML='<p class="scr-hint">Analisando os números desta ficha…</p>';
 try{
 const fatos=fatosFicha950(tk,m,s,row);
 const prompt='Explique de forma objetiva o cenário atual deste ativo em 3 pontos curtos (Tendência/Momentum, Qualidade/Valuation e Principais Riscos + o que mudaria o quadro), usando apenas estes números, respeitando estritamente o mercado do ativo (EUA vs BR), sem citar livros e sem usar asteriscos de itálico:\n'+fatos;
  if(typeof tok==='function')await tok();
  if(uid!==owner())return;
  const jwt=typeof SESS!=='undefined'?SESS?.at:'';
  if(!jwt)throw Error('Entre na conta para usar a IA.');
  const enviar=token=>w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-resumao',{
   method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000),
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({edicao:'ativo',prompt:prompt.slice(0,5800)})
  });
  let res=await enviar(jwt);
  if(res.status===401&&uid===owner()&&typeof tok==='function'){if(SESS.at===jwt)SESS.exp=0;await tok();if(uid!==owner()||!SESS?.at)return;res=await enviar(SESS.at)}
  const data=await res.json().catch(()=>({}));
  if(uid!==owner())return;
  if(!res.ok||!data.ok||!data.text)throw Error(data.error||'A IA não respondeu.');
  const j={texto:data.text};
  try{sessionStorage.setItem(chave,JSON.stringify(j))}catch{}
  desenha(j);
 }catch(e){box.innerHTML='<p class="scr-hint">Não foi possível explicar agora: '+E(String(e.message||e).slice(0,140))+'</p><button type="button" class="btn s" data-scr-ia="'+E(tk)+'">Tentar de novo</button>'}
}
/* v852: logotipo do ativo (mesmo componente de Mercado). */
const logo=(tk,t=18)=>{try{return w.DiarioLogos?.html?.(String(tk||''),t)||''}catch{return ''}};
/* v847: lista de observação neste aparelho (sem servidor). */
const OBS_KEY='dt-observar-v847';
function observados(){try{const v=JSON.parse(localStorage.getItem(OBS_KEY)||'[]');return Array.isArray(v)?v.filter(x=>/^[A-Z0-9.]{3,12}$/.test(x)).slice(0,60):[]}catch{return []}}
function alternaObs(tk){const l=observados(),i=l.indexOf(tk);if(i>=0)l.splice(i,1);else l.unshift(tk);try{localStorage.setItem(OBS_KEY,JSON.stringify(l.slice(0,60)))}catch{}}
function estrela(tk){const on=observados().includes(tk);return '<button type="button" class="scr847-star'+(on?' on':'')+'" data-scr-obs="'+E(tk)+'" aria-pressed="'+on+'" aria-label="'+(on?'Tirar da':'Pôr na')+' lista de observação" title="Lista de observação">'+(on?'★':'☆')+'</button>'}
/* v1388: Card IPCA + X% & Prêmio vs. CDI + Gráfico Ação vs. CDI Acumulado (BCB SGS 4391 · zero Supabase) */
const cdiHistCache=new Map();
function macroRef1388(){
 const mf=typeof w.DiarioMacroFiscal==='function'?w.DiarioMacroFiscal():null;
 const br=mf?.brasil||{};
 // v1652: Selic, CDI, IPCA 12 m, juro real e US 10Y do módulo central (DiarioDados.macro: valor(), cdi(), us10y()),
 // com a mesma reserva de todas as telas; os números fixos antigos só valem sem o módulo.
 const MU=w.DiarioDados?.macro;
 if(MU?.valor){
  const v=k=>{try{return Number(MU.valor(k))}catch{return NaN}};
  let ntnbC=null;try{ntnbC=Number(MU.ntnb?.()?.v)}catch{}
  const selic=v('selic'),cdi=v('cdi'),ipca=v('ipca12'),jr=v('juroReal'),us10y=v('us10y');
  return {selic,cdi,ipca,ntnb:Number.isFinite(ntnbC)&&ntnbC>0?ntnbC:jr,us10y,cdiMensal:Array.isArray(br.cdi_mensal)?br.cdi_mensal:[]};
 }
 const oficial=v=>{const n=Number(v);return v!=null&&Number.isFinite(n)?n:NaN}; // v1699: taxa ausente não vira número fixo
 const selic=oficial(br.selic_meta?.valor);
 const cdi=+(selic-0.1).toFixed(2);
 const ipca=oficial(br.ipca_12m?.valor);
 const ntnb=Number(br.ntnb_real?.valor)||oficial(br.juro_real_expost);
 const us10y=oficial(mf?.mundo?.us_10y?.valor);
 const cdiMensal=Array.isArray(br.cdi_mensal)?br.cdi_mensal:[];
 return {selic,cdi,ipca,ntnb,us10y,cdiMensal};
}
function cardPremioCdiIpca(row,m,valuation){
 const tk=String(row.ticker||'').toUpperCase();
 // v1652: preço único e P/L/DY centrais (DiarioDados.multiplos) — o mesmo número do Research e do Terminal.
 const mu1652=multUnico1652(row,m);
 const px=Number(mu1652.preco);
 const pl=mu1652.pl==null?NaN:Number(mu1652.pl);
 const dy=mu1652.dy==null?NaN:Number(mu1652.dy);
 if(!(px>0))return '';
 const ref=macroRef1388();
 const isUs=m==='us';
 const ey=Number.isFinite(pl)&&pl>0?+(100/pl).toFixed(2):null;
 /* Retorno real implícito: Earnings Yield (1/P/L) — aproximação padrão de gestores quando lucros acompanham inflação */
 const rReal=ey;
 const rNom=rReal!=null?+(((1+rReal/100)*(1+(isUs?2.5:ref.ipca)/100)-1)*100).toFixed(2):null;
 const premioCdi=rNom!=null?+(((1+rNom/100)/(1+(isUs?ref.us10y:ref.cdi)/100)-1)*100).toFixed(2):null;
 const premioRf=rReal!=null?+(rReal-(isUs?ref.us10y-2.5:ref.ntnb)).toFixed(2):null;
 const faixa=rReal==null?['Sem P/L positivo','']:(rReal>=10?['Atrativo (≥ IPCA+10%)','ok']:rReal>=7?['Neutro (IPCA+7% a 10%)','at']:['Caro vs. Renda Fixa','neg']);
 const alvoSug=valuation?.methods?.proprio>0?valuation.methods.proprio:(valuation?.methods?.graham>0?valuation.methods.graham:+(px*1.18).toFixed(2));
 const fmtS=(v,s='%')=>v==null?'N/D':((v>0?'+':v<0?'−':'')+fmt(Math.abs(v),2)+s);
 return '<div class="scr1388-box" style="margin:12px 0;padding:12px 14px;border-radius:14px;border:1px solid var(--bd,rgba(148,163,184,.25));background:var(--bg2,rgb(var(--gf-nv3,15 23 42)/0.04))">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+
   '<b style="font-size:13.5px">'+(isUs?'💵 Retorno Implícito vs. Treasury EUA':'🎯 Retorno Real (IPCA + X%) & Prêmio vs. CDI')+'</b>'+
   '<span class="scr1388-badge '+faixa[1]+'" style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;border:1px solid currentColor">'+E(faixa[0])+'</span>'+
  '</div>'+
  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin-bottom:10px">'+
   '<div style="padding:8px 10px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.2))"><div style="font-size:10px;font-weight:700;opacity:.7;text-transform:uppercase">Earnings Yield (1/P/L)</div><div style="font-size:17px;font-weight:900;margin:2px 0">'+(ey!=null?fmt(ey,2)+'% a.a.':'N/D')+'</div><div style="font-size:10.5px;opacity:.72">'+(Number.isFinite(pl)&&pl>0?'P/L '+fmt(pl,1)+'x':'P/L negativo/N/D')+(Number.isFinite(dy)&&dy>0?' · DY '+fmt(dy,1)+'%':'')+'</div></div>'+
   '<div style="padding:8px 10px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.2))"><div style="font-size:10px;font-weight:700;opacity:.7;text-transform:uppercase">'+(isUs?'Retorno Real (USD)':'Retorno Real Implícito')+'</div><div style="font-size:17px;font-weight:900;margin:2px 0">'+(rReal!=null?(isUs?'CPI + ':'IPCA + ')+fmt(rReal,1)+'%':'N/D')+'</div><div style="font-size:10.5px;opacity:.72">Nominal est.: '+(rNom!=null?fmt(rNom,1)+'% a.a.':'N/D')+'</div></div>'+
   '<div style="padding:8px 10px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.2))"><div style="font-size:10px;font-weight:700;opacity:.7;text-transform:uppercase">'+(isUs?'Prêmio vs. US 10Y':'Prêmio sobre CDI (12m)')+'</div><div style="font-size:17px;font-weight:900;margin:2px 0;color:'+(premioCdi!=null&&premioCdi>=0?'#16A34A':'#DC2626')+'">'+fmtS(premioCdi,'%')+'</div><div style="font-size:10.5px;opacity:.72">'+(isUs?'US 10Y: '+fmt(ref.us10y,2)+'%':'CDI ref.: '+fmt(ref.cdi,2)+'% · Fisher')+'</div></div>'+
   '<div style="padding:8px 10px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.2))"><div style="font-size:10px;font-weight:700;opacity:.7;text-transform:uppercase">'+(isUs?'Spread Real vs. T-10Y':'Prêmio vs. NTN-B')+'</div><div style="font-size:17px;font-weight:900;margin:2px 0;color:'+(premioRf!=null&&premioRf>=3?'#16A34A':premioRf!=null&&premioRf>=0?'var(--gf-amb-tx,#D97706)':'#DC2626')+'">'+fmtS(premioRf,' p.p.')+'</div><div style="font-size:10.5px;opacity:.72">'+(isUs?'Real EUA ~'+fmt(ref.us10y-2.5,1)+'%':'IPCA+ ref.: '+fmt(ref.ntnb,2)+'%')+'</div></div>'+
  '</div>'+
  '<div class="scr1388-sim" data-sim1388-px="'+px+'" data-sim1388-dy="'+(Number.isFinite(dy)&&dy>0?dy:0)+'" data-sim1388-ipca="'+(isUs?2.5:ref.ipca)+'" data-sim1388-cdi="'+(isUs?ref.us10y:ref.cdi)+'" data-sim1388-us="'+(isUs?1:0)+'" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-top:8px;border-top:1px dashed var(--bd,rgba(148,163,184,.25));font-size:12px">'+
   '<label style="display:inline-flex;align-items:center;gap:6px;font-weight:700">Simular Preço-Alvo 12m ('+(isUs?'US$':'R$')+') <input type="number" step="0.1" min="0.1" data-scr1388-alvo="1" value="'+alvoSug.toFixed(2)+'" style="width:92px;padding:4px 8px;border-radius:8px;border:1px solid var(--bd,rgba(148,163,184,.35));background:transparent;color:inherit;font-weight:800"></label>'+
   '<span data-scr1388-out="1" style="font-weight:700;opacity:.92"></span>'+
  '</div>'+
 '</div>';
}
function atualizarSim1388(box){
 if(!box)return;
 const MR1652=w.DiarioDados?.macro,px=Number(box.dataset.sim1388Px),dy=Number(box.dataset.sim1388Dy)||0,ipca=Number(box.dataset.sim1388Ipca)||Number(MR1652?.valor?.('ipca12')),cdi=Number(box.dataset.sim1388Cdi)||Number(MR1652?.valor?.('cdi')), /* v1652: reserva do módulo central */isUs=box.dataset.sim1388Us==='1';
 const alvo=Number(box.querySelector('[data-scr1388-alvo]')?.value);
 const out=box.querySelector('[data-scr1388-out]');if(!out)return;
 if(!(alvo>0&&px>0)){out.textContent='Informe um preço-alvo válido.';return}
 const rNom=((alvo/px-1)*100)+dy;
 const rReal=((1+rNom/100)/(1+ipca/100)-1)*100;
 const vsCdi=((1+rNom/100)/(1+cdi/100)-1)*100;
 const sgn=v=>(v>0?'+':v<0?'−':'')+fmt(Math.abs(v),1)+'%';
 out.innerHTML='→ Retorno 12m (c/ DY): <b>'+sgn(rNom)+'</b> · <b>'+(isUs?'CPI ':'IPCA ')+sgn(rReal)+'</b> · <b style="color:'+(vsCdi>=0?'#16A34A':'#DC2626')+'">'+sgn(vsCdi)+' '+(isUs?'vs. US10Y':'vs. CDI')+'</b>';
}
function blocoAcaoVsCdi(row,m){
 const tk=String(row.ticker||'').toUpperCase();
 return '<div class="scr1388-cdi" data-scr1388-cdi-box="'+E(tk)+'" data-scr1388-mkt="'+E(m)+'" style="margin:12px 0;padding:12px 14px;border-radius:14px;border:1px solid var(--bd,rgba(148,163,184,.25));background:var(--bg2,rgb(var(--gf-nv3,15 23 42)/0.04))">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+
   '<b style="font-size:13.5px">📈 '+E(tk)+(m==='us'?' vs. S&amp;P 500 (USD)':' vs. CDI Acumulado (BCB SGS 4391)')+'</b>'+
   '<div style="display:flex;gap:4px">'+['1A','3A','5A'].map(j=>'<button type="button" class="btn s" data-scr1388-jan="'+j+'" style="min-height:28px;padding:3px 9px;font-size:11.5px;font-weight:800'+(j==='5A'?';outline:2px solid #F59E0B':'')+'">'+j+'</button>').join('')+'</div>'+
  '</div>'+
  '<div data-scr1388-svg="1" style="min-height:190px;display:grid;place-items:center;font-size:12px;opacity:.75">Carregando histórico de '+E(tk)+(m==='us'?' vs. S&amp;P 500':' vs. CDI')+'…</div>'+
 '</div>';
}
/* v1507: rótulos do fim das linhas sem sobrepor. Rótulos com o mesmo texto na mesma altura viram um só
 * (com uma bolinha de cada cor); os demais são afastados no mínimo "gap" px, sem sair da área do gráfico. */
function separarRotulos1507(itens,gap,minY,maxY){
 const grupos=[];
 for(const it of itens.slice().sort((a,b)=>a.y-b.y)){
  const g=grupos.find(x=>x.txt===it.txt&&Math.abs(x.y0-it.y)<gap);
  if(g)g.cores.push(it.cor);else grupos.push({txt:it.txt,y0:it.y,y:it.y,cores:[it.cor]});
 }
 grupos.sort((a,b)=>a.y-b.y);
 for(let i=1;i<grupos.length;i++)if(grupos[i].y-grupos[i-1].y<gap)grupos[i].y=grupos[i-1].y+gap;
 const n=grupos.length;
 if(n&&grupos[n-1].y>maxY){grupos[n-1].y=maxY;for(let i=n-2;i>=0;i--)if(grupos[i+1].y-grupos[i].y<gap)grupos[i].y=grupos[i+1].y-gap}
 if(n&&grupos[0].y<minY){grupos[0].y=minY;for(let i=1;i<n;i++)if(grupos[i].y-grupos[i-1].y<gap)grupos[i].y=grupos[i-1].y+gap}
 return grupos;
}
/* v1507: o contêiner centraliza só o aviso "Carregando…"; com o gráfico pronto ele volta a ser bloco normal,
 * sem opacidade (antes a legenda encolhia numa coluna estreita no meio e as cores ficavam apagadas). */
function soltarConteiner1507(el){if(el){el.style.display='block';el.style.placeItems='';el.style.opacity='1';el.style.minHeight=''}}
function desenharSvgAcaoCdi(tk,candles,cdiMensal,janela,ref=null){
 /* v1527: nos EUA a linha de comparação é o S&P 500 (ref = candles do ^GSPC); no Brasil continua o CDI. */
 const nomeRef=ref?'S&P 500':'CDI',letraRef=ref?'S':'C';
 const anos=janela==='1A'?1:janela==='3A'?3:5;
 const corte=Date.now()-anos*365.25*86400000;
 const pts=candles.filter(c=>c[0]*1000>=corte&&Number(c[4])>0);
 if(pts.length<10)return '<p class="scr-hint">Histórico insuficiente para o período '+E(janela)+'.</p>';
 /* Mapa de taxa mensal do CDI (BCB SGS 4391) -> retorno acumulado diário proporcional no mês */
 const cdiMap=new Map((cdiMensal||[]).map(x=>[String(x[0]),Number(x[1])||0]));
 const byMes=new Map();
 pts.forEach(c=>{const ym=new Date(c[0]*1000).toISOString().slice(0,7);byMes.set(ym,(byMes.get(ym)||0)+1)});
 const basePx=Number(pts[0][4]);
 let cdiFator=1;
 const serie=[];
 const refPts=ref?ref.filter(c=>Number(c[4])>0).sort((x,y)=>x[0]-y[0]):[];let rj=0,refBase=null;
 if(ref&&refPts.length<10)return '<p class="scr-hint">Histórico do S&amp;P 500 indisponível agora.</p>';
 for(let i=0;i<pts.length;i++){
  const ts=pts[i][0]*1000,iso=new Date(ts).toISOString().slice(0,10),ym=iso.slice(0,7);
  if(ref){
   while(rj<refPts.length-1&&refPts[rj+1][0]<=pts[i][0])rj++;
   const rp=refPts[rj]&&refPts[rj][0]<=pts[i][0]+86400?Number(refPts[rj][4]):null;
   if(rp>0&&refBase==null)refBase=rp;
   serie.push({iso,acao:((Number(pts[i][4])/basePx)-1)*100,cdi:rp>0&&refBase>0?((rp/refBase)-1)*100:(serie.length?serie[serie.length-1].cdi:0)});
   continue;
  }
  if(i>0){
   const txMes=cdiMap.get(ym)??0.85;
   const nDias=Math.max(1,byMes.get(ym)||21);
   cdiFator*=Math.pow(1+txMes/100,1/nDias);
  }
  serie.push({iso,acao:((Number(pts[i][4])/basePx)-1)*100,cdi:(cdiFator-1)*100});
 }
 /* Amostra para no máximo ~180 pontos para SVG leve */
 const step=serie.length>180?Math.ceil(serie.length/180):1;
 const sPts=serie.filter((_,i)=>i%step===0||i===serie.length-1);
 const W=680,H=220,PL=46,PR=64,PT=16,PB=26;
 const allY=sPts.flatMap(p=>[p.acao,p.cdi]);
 const minY=Math.min(0,...allY),maxY=Math.max(5,...allY),span=Math.max(10,maxY-minY);
 const toX=i=>PL+(i/Math.max(1,sPts.length-1))*(W-PL-PR);
 const toY=v=>PT+((maxY-v)/span)*(H-PT-PB);
 const pathA=sPts.map((p,i)=>(i===0?'M':'L')+toX(i).toFixed(1)+','+toY(p.acao).toFixed(1)).join(' ');
 const pathC=sPts.map((p,i)=>(i===0?'M':'L')+toX(i).toFixed(1)+','+toY(p.cdi).toFixed(1)).join(' ');
 const ult=sPts[sPts.length-1],spread=ult.acao-ult.cdi;
 const ticksY=[minY,minY+span*0.33,minY+span*0.66,maxY];
 const grid=ticksY.map(v=>{const y=toY(v).toFixed(1);return '<line x1="'+PL+'" y1="'+y+'" x2="'+(W-PR)+'" y2="'+y+'" stroke="currentColor" stroke-opacity=".12"/><text x="'+(PL-6)+'" y="'+(Number(y)+3)+'" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".65">'+(v>=0?'+':'')+Math.round(v)+'%</text>'}).join('');
 const ticksX=[0,Math.floor(sPts.length*0.33),Math.floor(sPts.length*0.66),sPts.length-1].map(i=>'<text x="'+toX(i).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity=".65">'+sPts[i].iso.slice(0,7)+'</text>').join('');
 const corA=ult.acao>=ult.cdi?'#10B981':'#3B82F6';
 return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block;overflow:visible">'+
  grid+ticksX+
  '<line x1="'+PL+'" y1="'+toY(0).toFixed(1)+'" x2="'+(W-PR)+'" y2="'+toY(0).toFixed(1)+'" stroke="currentColor" stroke-opacity=".28" stroke-dasharray="3 3"/>'+
  '<path d="'+pathC+'" fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="5 4"/>'+
  '<path d="'+pathA+'" fill="none" stroke="'+corA+'" stroke-width="2.4"/>'+
  separarRotulos1507([{y:toY(ult.acao),txt:'A',cor:corA},{y:toY(ult.cdi),txt:letraRef,cor:'#D97706'}],20,PT,H-PB).map(g=>{const v=g.txt==='A'?ult.acao:ult.cdi;return '<rect x="'+(W-PR+4)+'" y="'+(g.y-9).toFixed(1)+'" width="58" height="18" rx="4" fill="'+g.cores[0]+'"/><text x="'+(W-PR+33)+'" y="'+(g.y+3.5).toFixed(1)+'" text-anchor="middle" font-size="10" font-weight="800" fill="#FFFFFF">'+(v>=0?'+':'')+v.toFixed(0)+'%</text>'}).join('')+
 '</svg>'+
 '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;font-size:11.5px;margin-top:6px;padding-top:6px;border-top:1px solid var(--bd,rgba(148,163,184,.2))">'+
  '<span><b style="color:'+corA+'">● '+E(tk)+': '+(ult.acao>=0?'+':'')+fmt(ult.acao,1)+'%</b> · <b style="color:var(--gf-amb-tx,#D97706)">-- '+nomeRef+': '+(ult.cdi>=0?'+':'')+fmt(ult.cdi,1)+'%</b> · Spread: <b style="color:'+(spread>=0?'#16A34A':'#DC2626')+'">'+(spread>=0?'+':'')+fmt(spread,1)+' p.p.</b></span>'+
  '<span style="opacity:.68;font-size:10.5px">'+(ref?'Preço nominal em US$ (Yahoo/Cloudflare) vs. S&amp;P 500 (^GSPC, sem dividendos)':'Com proventos reinvestidos, mês a mês (Yahoo) vs. CDI (BCB SGS 4391)')+' · '+E(janela)+(pts[0][0]*1000>corte+60*86400000?' · dados desde '+E(serie[0].iso.slice(0,7)):'')+'</span>'+
 '</div>';
}
/* v1527: 5 anos diários ('1d5a'); se a borda ainda não tiver essa rota, cai para '1d' (2 anos).
 * Qualquer falha (rede, resposta ou desenho) troca o "Carregando…" por um aviso com "Tentar de novo". */
async function velas1527(tk){
 if(cdiHistCache.has(tk))return cdiHistCache.get(tk);
 const base='https://diario-trader.lucianosilva43567.workers.dev/v1/candles?ativo='+encodeURIComponent(tk)+'&intervalo=';
 for(const iv of ['1d5a','1d']){
  try{
   const r=await fetch(base+iv,{signal:AbortSignal.timeout(12000),credentials:'omit'});
   const j=r.ok?await r.json():null;
   const c=Array.isArray(j?.candles)?j.candles.filter(x=>Array.isArray(x)&&Number(x[4])>0):[];
   if(c.length>=10){cdiHistCache.set(tk,c);return c}
  }catch{}
 }
 return [];
}
async function mensais1754(tk){
 if(cdiHistCache.has(tk))return cdiHistCache.get(tk);
 const j=await w.DiarioHistoricoFundamentos?.precos?.(tk,'BR').catch(()=>null),c=(j?.meses||[]).filter(m=>m[2]>0).map(m=>[m[0],0,0,0,m[2]]);
 if(c.length>=10)cdiHistCache.set(tk,c);return c;
}
async function carregarGraficoCdi(box,janela='5A'){
 if(!box||!box.isConnected)return;
 const tk=box.dataset.scr1388CdiBox,m=box.dataset.scr1388Mkt||'br';
 const alvo=box.querySelector('[data-scr1388-svg]');if(!alvo||!tk)return;
 box.dataset.janela1527=janela;
 box.querySelectorAll('[data-scr1388-jan]').forEach(b=>{b.style.outline=b.dataset.scr1388Jan===janela?'2px solid #F59E0B':'none';b.setAttribute('aria-pressed',b.dataset.scr1388Jan===janela?'true':'false')});
 const us=m==='us';
 const falha=msg=>{if(!box.isConnected)return;alvo.innerHTML='<p class="scr-hint">'+msg+'</p><button type="button" class="btn s" data-scr1388-retry="1" style="min-height:40px">Tentar de novo</button>';soltarConteiner1507(alvo);box.dataset.scr1388Done='1'};
 try{
  delete box.dataset.scr1388Done;
  if(!cdiHistCache.has(tk)||(us&&!cdiHistCache.has('SPX')))alvo.innerHTML='<span style="opacity:.75">Carregando histórico de '+E(tk)+(us?' vs. S&amp;P 500':' vs. CDI')+'…</span>';
  /* v1754: no Brasil a ação entra com os proventos reinvestidos (preço mensal ajustado). Sem isso ela perdia do CDI por comparar preço seco com juro cheio. */
  const [candles,ref]=await Promise.all([us?velas1527(tk):mensais1754(tk),us?velas1527('SPX'):Promise.resolve(null)]);
  if(!box.isConnected)return;
  if(!candles.length)return falha('Histórico de cotações indisponível para '+E(tk)+' agora.');
  if(us&&!ref?.length)return falha('Histórico do S&amp;P 500 indisponível agora.');
  alvo.innerHTML=desenharSvgAcaoCdi(tk,candles,us?[]:macroRef1388().cdiMensal,janela,us?ref:null);
  soltarConteiner1507(alvo);
  box.dataset.scr1388Done='1';
 }catch(e){falha('Não foi possível montar o gráfico de '+E(tk)+'.')}
}
/* v1390: Gráfico 2 — Fluxo dos Grandes Fundos BR na Ação (CVM CDA oficial · zero Supabase) */
let fundosCvmCache=null,fundosCvmProm=null;
async function carregarBaseFundosCvm(){
 if(fundosCvmCache)return fundosCvmCache;
 if(fundosCvmProm)return fundosCvmProm;
 fundosCvmProm=(async()=>{
  for(const u of ['https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/fundos-cvm.json','./dados-publicos/fundos-cvm.json']){
   try{const r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok)continue;const j=await r.json();if(j?.ativos){fundosCvmCache=j;return j}}catch{}
  }
  return null;
 })();
 return fundosCvmProm;
}
function blocoFundosCvm(row,m){
 if(m!=='br')return '';
 const tk=String(row.ticker||'').toUpperCase();
 return '<div class="scr1390-cvm" data-scr1390-cvm-box="'+E(tk)+'" style="margin:12px 0;padding:12px 14px;border-radius:14px;border:1px solid var(--bd,rgba(148,163,184,.25));background:var(--bg2,rgb(var(--gf-nv3,15 23 42)/0.04))">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+
   '<b style="font-size:13.5px">🏦 Fluxo dos Grandes Fundos BR · '+E(tk)+' (CVM CDA)</b>'+
   '<span data-scr1390-meta="1" style="font-size:11px;font-weight:700;opacity:.75">Carregando base CVM…</span>'+
  '</div>'+
  '<div data-scr1390-svg="1" style="min-height:140px;display:grid;place-items:center;font-size:12px;opacity:.75">Carregando carteiras públicas da CVM para '+E(tk)+'…</div>'+
 '</div>';
}
function desenharSvgFundosCvm(tk,info,meses){
 const fundos=Array.isArray(info?.f)?info.f:[];
 if(!fundos.length)return '<p class="scr-hint">Sem dados de fundos institucionais (PL ≥ R$ 50 mi) para '+E(tk)+' nos últimos 4 meses abertos da CVM.</p>';
 const cores=['#22C55E','#F59E0B','#3B82F6','#EC4899','#A855F7'];
 const W=680,H=200,PL=44,PR=54,PT=16,PB=26;
 const allY=fundos.flatMap(f=>f.p||[]);
 const maxY=Math.max(4,Math.ceil(Math.max(...allY)/4)*4);
 const nM=Math.max(2,meses.length);
 const toX=i=>PL+(i/(nM-1))*(W-PL-PR);
 const toY=v=>PT+((maxY-v)/maxY)*(H-PT-PB);
 const ticksY=[0,maxY*0.33,maxY*0.66,maxY];
 const grid=ticksY.map(v=>{const y=toY(v).toFixed(1);return '<line x1="'+PL+'" y1="'+y+'" x2="'+(W-PR)+'" y2="'+y+'" stroke="currentColor" stroke-opacity=".12"/><text x="'+(PL-6)+'" y="'+(Number(y)+3)+'" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".65">'+v.toFixed(1).replace('.',',')+'%</text>'}).join('');
 const ticksX=meses.map((lbl,i)=>'<text x="'+toX(i).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" font-size="10.5" font-weight="700" fill="currentColor" fill-opacity=".7">'+E(lbl)+'</text>').join('');
 const lines=fundos.map((f,idx)=>{
  const cor=cores[idx%cores.length],pts=(f.p||[]).slice(0,nM);
  const dPath=pts.map((v,i)=>(i===0?'M':'L')+toX(i).toFixed(1)+','+toY(v).toFixed(1)).join(' ');
  const dots=pts.map((v,i)=>'<circle cx="'+toX(i).toFixed(1)+'" cy="'+toY(v).toFixed(1)+'" r="3.5" fill="'+cor+'"/>').join('');
  const ult=pts[pts.length-1]??0;
  return '<path d="'+dPath+'" fill="none" stroke="'+cor+'" stroke-width="2.4"/>'+dots;
 }).join('');
 const rotulos=separarRotulos1507(fundos.map((f,idx)=>{const pts=(f.p||[]).slice(0,nM),ult=pts[pts.length-1]??0;return {y:toY(ult),txt:ult.toFixed(1).replace('.',',')+'%',cor:cores[idx%cores.length]}}),12,PT,H-PB).map(g=>{
  /* Mesmo valor em mais de uma linha: um rótulo só, com uma bolinha de cada cor antes do número. */
  const bol=g.cores.length>1?g.cores.map((c,i)=>'<circle cx="'+(W-PR+9+i*7)+'" cy="'+g.y.toFixed(1)+'" r="3" fill="'+c+'"/>').join(''):'';
  const x=W-PR+6+(g.cores.length>1?g.cores.length*7+2:0);
  return bol+'<text x="'+x+'" y="'+(g.y+3.5).toFixed(1)+'" font-size="10" font-weight="800" fill="'+(g.cores.length>1?'currentColor':g.cores[0])+'">'+g.txt+'</text>';
 }).join('');
 const leg=fundos.map((f,idx)=>{
  const cor=cores[idx%cores.length],ult=(f.p||[])[(f.p||[]).length-1]??0,dPp=Number(f.d)||0;
  return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 8px;border-radius:8px;border:1px solid var(--bd,rgba(148,163,184,.2));font-size:11px">'+
   '<span style="display:inline-flex;align-items:center;gap:5px;min-width:0"><i style="width:9px;height:9px;border-radius:50%;background:'+cor+';flex:0 0 auto"></i><b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+E(f.n)+'</b></span>'+
   '<span style="font-family:ui-monospace,monospace;white-space:nowrap"><b>'+ult.toFixed(1).replace('.',',')+'%</b> <span style="color:'+(dPp>0?'#16A34A':dPp<0?'#DC2626':'inherit')+'">('+(dPp>0?'+':'')+dPp.toFixed(1).replace('.',',')+' p.p.)</span></span>'+
  '</div>';
 }).join('');
 return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block;overflow:visible">'+grid+ticksX+lines+rotulos+'</svg>'+
  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-top:8px">'+leg+'</div>'+
  '<p class="scr-hint" style="margin-top:6px">Peso (% do PL) nos 5 fundos ativos de maior alta/convicção (PL ≥ R$ 50 mi, exclui mono-ação/FGTS). Fonte: CVM Dados Abertos (CDA · defasagem legal de 3 meses · '+E(meses[0])+'→'+E(meses[meses.length-1])+').</p>';
}
async function carregarBlocoFundosCvm(box){
 if(!box||!box.isConnected)return;
 const tk=box.dataset.scr1390CvmBox;
 const alvo=box.querySelector('[data-scr1390-svg]'),meta=box.querySelector('[data-scr1390-meta]');
 if(!alvo||!tk)return;
 const base=await carregarBaseFundosCvm();
 if(!box.isConnected)return;
 const info=base?.ativos?.[tk];
 if(!info){
  if(meta)meta.textContent='Sem posição relevante (CVM)';
  alvo.innerHTML='<p class="scr-hint">Menos de 3 fundos institucionais (PL ≥ R$ 50 mi) com posição aberta em '+E(tk)+' na última janela pública da CVM.</p>';
  box.dataset.scr1390Done='1';
  return;
 }
 if(meta)meta.innerHTML='<b>'+info.nf+' fundos</b> · R$ '+fmt(info.vm,1)+' mi em '+E((base.meses||[]).slice(-1)[0]||'');
 alvo.innerHTML=desenharSvgFundosCvm(tk,info,base.meses||[]);
 soltarConteiner1507(alvo);
 box.dataset.scr1390Done='1';
}
function hidratarFicha1388(rootEl){
 const root=rootEl||d.getElementById('scr-detail');if(!root)return;
 root.querySelectorAll('.scr1388-sim').forEach(atualizarSim1388);
 root.querySelectorAll('[data-scr1388-cdi-box]').forEach(box=>{
  if(!box.dataset.scr1388Init){box.dataset.scr1388Init='1';void carregarGraficoCdi(box,'5A')}
 });
 root.querySelectorAll('[data-scr1390-cvm-box]').forEach(cvmBox=>{
  if(!cvmBox.dataset.scr1390Init){cvmBox.dataset.scr1390Init='1';void carregarBlocoFundosCvm(cvmBox)}
 });
}
w.DiarioFichaExtras1390={
 html(row,m='br',valuation=null){
  if(!row||!row.ticker)return '';
  const norm={
   ticker:row.ticker,
   preco_referencia:row.preco_referencia??row.preco??row.price,
   pl:row.pl??row.forward_pe,
   dividend_yield:row.dividend_yield??row.dy??row.total_shareholder_yield
  };
  return cardPremioCdiIpca(norm,m,valuation)+blocoAcaoVsCdi(norm,m)+blocoFundosCvm(norm,m);
 },
 hidratar(rootEl){hidratarFicha1388(rootEl)},
 /* v1507: para os testes de tela (rótulos do fim das linhas). */
 separarRotulos:separarRotulos1507,
 svgFundos:desenharSvgFundosCvm
};
function detail(m,s){
 const tk=s.detailTicker;if(!tk)return '';
 const row=(s.data?.rows||[]).find(x=>x.ticker===tk)||(s.topData?.rows||[]).find(x=>x.ticker===tk)||s.selectedRows[tk]||(s.data?.universe_rows||[]).find(x=>x.ticker===tk);
 if(!row)return '';
 const meta=w.DiarioScreenersInteligencia?.diagnostics(m.toUpperCase(),row,Date.now(),s.topData?.medians||s.data?.medians||null);
 if(!meta)return '';
 const owned=ownRow(row);
 const valuation=m==='br'?vBR(row,s):null;
 const valuationHTML=valuation?'<div class="scr-detail-groups" aria-label="Quatro preços justos e teto">' +
 [['proprio','Preço teto (sua fórmula)'],['bazin','Bazin '+fmt((valuation.config?.yieldBazin||.06)*100,1).replace(/,0$/,'')+'%'],['bazinDinamico','Bazin dinâmico'],['graham','Graham']].map(([key,label])=> // v1652: Bazin do motor único

 '<div class="scr-detail-group"><div><b>'+label+(valuation.estimados?.[key]?' <span class="scr839-est">estimado</span>':'')+'</b><span>'+(
 valuation.methods[key]==null?'N/D':'R$ '+fmt(valuation.methods[key],2))+'</span></div><small>'+
 (valuation.margins[key]==null?'Margem N/D':'Margem '+fmt(valuation.margins[key],1)+'%')+
 (valuation.reasons[key]?' · '+E(valuation.reasons[key]):'')+'</small></div>').join('')+
 '</div><p class="scr-hint">Margem composta: '+(valuation.compositeMargin===null?'N/D':fmt(valuation.compositeMargin,1)+'%')+
  '. '+(valuation.scoreActive?'Aplicada a 20% do pilar Valuation.':'Sem inclusão na nota até auditoria dos quatro métodos.')+
  ' Base da fórmula própria: '+E(valuation.lucroBase||'N/D')+
  '. O cálculo da nota usa yield padrão de 7%; seletor de yield altera apenas a simulação exibida. Preço-teto é estimativa condicional, não cotação-alvo.</p>':'';
 const ins=valuation?.insumosProprio||{},man=m==='br'?tetoManual(row.ticker):null,yv=man?.yield||ins.yield||Number(s.yieldAceitavel)||.07;
 const calcHTML=m==='br'?'<div class="scr839-calc"><div class="scr839-calc-h"><b>Sua fórmula · preço teto</b><span class="mut sm">(lucro projetado × payout ÷ nº de ações) ÷ yield desejado'+(man?' · valores seus salvos neste aparelho':' · pré-preenchido com o snapshot')+'</span></div>'+
  '<div class="scr839-grid"><label>Lucro projetado (R$)<input inputmode="decimal" data-teto="lucro" value="'+(ins.lucro?Math.round(ins.lucro).toLocaleString('pt-BR'):'')+'"></label>'+
  '<label>Payout (%)<input inputmode="decimal" data-teto="payout" value="'+(ins.payout?fmt(ins.payout*100,1):'')+'"></label>'+
  '<label>Nº de ações<input inputmode="numeric" data-teto="acoes" value="'+(ins.acoes?Math.round(ins.acoes).toLocaleString('pt-BR'):'')+'"></label>'+
  '<label>Yield desejado<select data-teto="yield">'+[.05,.06,.07,.08,.09,.1].map(y=>'<option value="'+y+'"'+(Math.abs(y-yv)<1e-9?' selected':'')+'>'+fmt(y*100,0)+'%</option>').join('')+'</select></label></div>'+
  '<div class="scr839-acoes"><button type="button" class="btn s" data-scr-teto-save="'+E(row.ticker)+'">Calcular e salvar</button>'+
  '<button type="button" class="btn s" data-scr-analyze="'+E(row.ticker)+'" title="A Pesquisa traz lucro projetado, payout e número de ações com fontes">Pedir à IA (Pesquisa)</button>'+
  (man?'<button type="button" class="btn s" data-scr-teto-clear="'+E(row.ticker)+'">Voltar ao snapshot</button>':'')+'</div>'+
  (ins.lucro>0&&ins.acoes>0?'<div class="scr847-sim" data-sim-lucro="'+ins.lucro+'" data-sim-acoes="'+ins.acoes+'" data-sim-preco="'+(pxUnico1652(row,m)||'')+'"><b>Simulador “e se”</b>'+
   '<label>Lucro <output data-sim-out="l">0%</output><input type="range" min="-50" max="50" step="5" value="0" data-scr-sim="l"></label>'+
   '<label>Payout <output data-sim-out="p">'+fmt((ins.payout||.25)*100,0)+'%</output><input type="range" min="10" max="100" step="5" value="'+Math.round((ins.payout||.25)*100)+'" data-scr-sim="p"></label>'+
   '<label>Yield desejado <output data-sim-out="y">'+fmt(yv*100,1)+'%</output><input type="range" min="4" max="12" step="0.5" value="'+(yv*100)+'" data-scr-sim="y"></label>'+
   '<p class="scr847-sim-res" data-sim-res="1">—</p></div>':'')+
  '<p class="scr-hint">Exemplo do seu caderno: R$ 14,613 bi × 25% ÷ 5.730.834.040 ações = R$ 0,6375 por ação; ÷ 7% = <b>R$ 9,11</b>. Comprar só abaixo do preço teto. Estimativa, não recomendação.</p></div>':'';
 requestAnimationFrame(hidratarFicha1388);
 return '<section class="scr-detail" id="scr-detail" aria-live="polite">'+
 '<div class="scr-head"><div><p class="an-kicker">VALIDAÇÃO DO ATIVO</p><h3>'+estrela(row.ticker)+logo(row.ticker,22)+E(row.ticker)+' · '+E(meta.company)+'</h3></div>'+
 '<button type="button" data-scr-detail-close="1" aria-label="Fechar explicação">Fechar</button></div>'+
 '<div class="scr-score-line"><strong>'+(meta.score==null?'Nota indisponível':fmt(meta.score,0)+'/100')+'</strong>'+
 '<span class="'+(meta.validated?'is-ok':'is-review')+'">'+E(meta.level)+'</span>'+
 '<span>'+fmt(meta.coverage,0)+'% dos critérios disponíveis</span></div>'+
 '<div class="sm" data-fundamental-history="'+E(tk)+'">'+(w.DiarioInteligenciaEtapa2?.fundamental?.(tk)||'')+'</div>'+
'<p class="scr-detail-note">'+E(meta.interpretation)+'</p>'+cardPremioCdiIpca(row,m,valuation)+blocoAcaoVsCdi(row,m)+blocoFundosCvm(row,m)+tecnicoFicha(row,m)+'<div class="scr846-graficos">'+graficoValuation(row,valuation)+graficoPosicao(row,meta,s)+'</div>'+valuationHTML+avisoValuation(row,valuation)+calcHTML+
 '<div class="scr-detail-groups">'+meta.parts.map(p=>
 '<div class="scr-detail-group"><div><b>'+E(p.name)+'</b><span>'+(p.points==null?'Não calculado':fmt(p.points,1)+' / '+fmt(p.weight,1)+' pontos')+'</span></div>'+
 '<div class="scr-meter"><i style="width:'+(p.points==null?0:p.points/p.weight*100)+'%"></i></div>'+
 '<small>'+E(p.metrics.filter(x=>x.number!=null).map(x=>x.label+': '+fmt(x.number,1)+(x.unit==='%'?'%':x.unit==='x'?'x':'')).join(' · ')||'Sem dados para este critério')+'</small></div>').join('')+'</div>'+
 '<details class="scr-why" open><summary>Por que este resultado exige atenção?</summary>'+
 '<div class="scr-detail-columns"><div><b>O que favorece</b>'+
 (meta.positives.length?'<ul>'+meta.positives.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>':'<p>Sem evidência suficiente para apontar forças no score.</p>')+
 '</div><div><b>Limitações e riscos</b>'+
 '<ul class="scr852-riscos">'+riscosExplicados(row,meta,valuation,m,s).map(([t,p])=>'<li><b>'+E(t)+':</b> '+E(p)+'</li>').join('')+(meta.risks.length?meta.risks:['Confirmar valuation, preço, setor e risco.']).map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></div></div></details>'+
 '<p class="scr-hint">Fonte: '+E(meta.source)+' · Fundamentos: '+E(meta.fundamentals_at||'sem data')+
 ' · Técnico: '+E(meta.technical_at||'sem data')+' · Snapshot: '+E(meta.updated_at||'sem data')+
 (owned?' · Carteira: '+pct(owned.pct):'')+'</p>'+
 '<div class="scr853-print-head"><b>Ficha educativa · '+E(row.ticker)+' · '+E(meta.company)+'</b><span>Gerada em '+new Date().toLocaleString('pt-BR')+' pelo Diário de Trader. Material para estudo entre amigos: não é recomendação de compra ou venda. Fontes e datas no rodapé da ficha.</span></div>'+
 '<div class="scr-detail-footer"><button type="button" data-scr-conselho="ativo" data-scr-tk="'+E(row.ticker)+'">✦ Parecer da Mesa</button><button type="button" data-scr-conselho="munger" data-scr-tk="'+E(row.ticker)+'">Testar com Munger</button><button type="button" data-fa-abrir="'+E(row.ticker)+'">Ficha completa</button><button type="button" data-scr-pdf-ficha="1">Salvar ficha em PDF</button>'+'<button type="button" data-hf-abrir="'+E(row.ticker)+'" data-hf-market="'+(m==='us'?'US':'BR')+'">Avaliação histórica (10 anos)</button>'+'<button type="button" data-scr-analyze="'+E(row.ticker)+'">Abrir pesquisa completa</button>'+
 '<button type="button" data-scr-detail-close="1">Voltar ao ranking</button></div>'+
 '</section>';
}
/* Top 10 geral calculado a partir da primeira página do ranking global de scores.
 * Não há varredura por ticker; uma consulta de 50 linhas já é usada no Screener. */
function isGlobalTopQuery(s){
 return s.tgLP!=='1'&&s.tgDiv!=='1'&&s.tgMag!=='1'&&!s.search&&!s.sector&&s.custody==='todos'&&Number(s.liquidity)===0&&
 s.cap==='all'&&s.preset==='top'&&s.order==='score'&&s.safetyMethod==='todos'&&s.page===0;
}
function topTen(m,s){
 const top=s.topData,alg=w.DiarioScreenersTop10;
 const ranks=top&&alg?.generate(m,top.rows||[],w.DiarioScreenersInteligencia,top.medians);
 const found=Number(top?.coverage?.com_score||0),total=Number(top?.total||0);
 return '<section class="scr-panel scr-top-ten" id="scr-top-ten">'+
 '<div class="scr-top-ten-head"><div><p class="an-kicker">RANKING AUTOMÁTICO · '+(m==='br'?'BRASIL':'ESTADOS UNIDOS')+'</p>'+
 '<h3>10 empresas com as maiores notas verificáveis</h3>'+
 '<p>Nota de 0 a 100 · pilares de peso igual. Uma empresa por posição.</p></div>'+
 '<div class="scr-top-ten-buttons"><button type="button" data-scr-top-refresh="1" '+(s.topBusy?'disabled':'')+'>'+(s.topBusy?'Consultando…':top?'Atualizar Top 10':'Montar Top 10')+'</button>'+
 '<button type="button" data-scr-top-pdf="1" '+(s.topPdfBusy?'disabled':'')+'>'+(s.topPdfBusy?'Gerando…':'PDF do Top 10')+'</button></div></div>'+
 (!top?'<p class="scr-top-ten-empty">'+(s.topBusy?'Conferindo as notas do catálogo…':
 E(s.topError||'O ranking será montado com os dados já carregados ou em uma única consulta, sem monitoramento contínuo.'))+'</p>':
 !ranks.entries.length?'<p class="scr-top-ten-empty">Ainda não há empresas com os critérios completos para um Top 10 confiável. '+
 fmt(found,0)+' de '+fmt(total,0)+' ativos possuem score no banco. As ações sem nota ficam fora do PDF até a validação dos fundamentos.</p>':
 '<div class="scr-top-ten-list">'+ranks.entries.map(item=>{
  const d=item.diagnosis,row=item.row;
  const observed=d.parts.filter(x=>x.score!==null).sort((a,b)=>b.points/b.weight-a.points/a.weight);
  const why=observed.slice(0,2).map(x=>x.name+': '+fmt(x.points,1)+'/'+fmt(x.weight,1)).join(' · ');
  return '<article class="scr-top-ten-row"><span class="scr-top-ten-rank">'+String(item.rank).padStart(2,'0')+'</span>'+
  '<div class="scr-top-ten-company"><b>'+logo(row.ticker,22)+E(row.ticker)+'</b><small>'+E(d.company)+'</small>'+
  '<p>Por que entrou: '+E(why||'Critérios calculados')+'</p>'+
  '<span class="scr-top-ten-caution">A conferir: '+E(item.caution)+'</span></div>'+
  '<div class="scr-top-ten-grade"><b>'+fmt(item.score,0)+'</b><small>/ 100</small></div>'+
  '<button type="button" data-scr-top-detail="'+E(row.ticker)+'" aria-label="Detalhes da nota de '+E(row.ticker)+'">Detalhes</button></article>';
 }).join('')+'</div>'+
 '<p class="scr-hint">'+ranks.entries.length+' empresas elegíveis no Top 10; '+fmt(found,0)+' com score entre '+
 fmt(total,0)+' ativos catalogados no mercado. '+E(ranks.reason)+
 ' Mesmo as notas verificáveis não são recomendações de compra.</p>')+
 (top?._historical_cache?'<p class="scr-alert" role="alert">Modo Histórico / Desatualizado — PDF Top 10 homologado indisponível.</p>':'')+(s.topPdfMessage?'<p class="scr-hint" role="status">'+E(s.topPdfMessage)+'</p>':'')+
 '</section>';
}
function selections(m,s){
 const count=s.selected.length;
 return '<section class="scr-selections" aria-label="Seleção para relatório">'+
 '<div class="scr-selections-head"><div><b>Seleção para estudo</b><span>'+count+' / 10 ações · permanece ao mudar páginas e filtros</span></div>'+
 '<button type="button" data-scr-pdf="1" '+(s.pdfBusy?'disabled':'')+'>'+(s.pdfBusy?'Preparando PDF…':'Gerar PDF / Compartilhar')+'</button></div>'+
 (count?'<div class="scr-chips">'+s.selected.map(t=>
  '<button type="button" data-scr-remove="'+E(t)+'" aria-label="Remover '+E(t)+'">'+E(t)+' <span aria-hidden="true">×</span></button>').join('')+'</div>':'')+
 '<p class="scr-hint">Escolha até 10 ativos. O PDF detalha score, contribuições, qualidade das fontes e o que precisa ser conferido. A comparação aprofundada na Pesquisa continua limitada a 2–4 ativos.</p>'+
 (s.pdfError?'<p class="scr-alert" role="alert">'+E(s.pdfError)+'</p>':'')+
 '</section>';
}
/* v839: preço teto da sua fórmula — (lucro projetado × payout ÷ nº de ações) ÷ yield desejado.
   Valores que você (ou a IA na Pesquisa) definir ficam no aparelho, por ativo. */
const TETO_KEY='dt-teto-v1';
function tetos(){try{return JSON.parse(localStorage.getItem(TETO_KEY)||'{}')||{}}catch{return {}}}
function tetoManual(tk){const t=tetos()[tk];return t&&typeof t==='object'?t:null}
function vBR(row,s){return w.DiarioScreenersInteligencia?.valuationBR(row,{yieldAceitavel:Number(s?.yieldAceitavel||.07),manual:tetoManual(row?.ticker)})||null}
function tetoCel(row,s){const v=vBR(row,s),f=v?.methods?.proprio,mg=v?.margins?.proprio;if(f==null)return ['—','—'];
 const est=v.estimados?.proprio?' <span class="scr839-est" title="Estimado do snapshot (P/L, payout implícito)">est.</span>':'';
 return ['R$ '+fmt(f,2)+est,'<span class="scr839-mg '+(mg>0?'ok':'neg')+'">'+(mg>0?'+':'')+fmt(mg,1)+'%</span>'+(mg>0?' <span class="scr839-compra">Abaixo do teto</span>':'')]}
/* v821: nota com barra na célula (verde ≥ 7, âmbar ≥ 5). */
function scoreCel(v){const n=Number(v);if(!isFinite(n))return '—';const c=n>=70?'ok':n>=50?'at':'';return '<span class="scr821-score '+c+'"><i style="width:'+Math.max(0,Math.min(100,n)).toFixed(0)+'%"></i></span><b>'+fmt(n,0)+'</b>'}
function table(m,s){const all=s.data?.rows||[],us=m==='us',rk=rankings(m);
/* v849: tabela densa — preço justo, desconto, rankings e barras dentro da célula; cabeçalho ordena. */
const barra=(v,max,inv)=>{if(v==null||!Number.isFinite(v))return '<span class="scr849-na">N/A</span>';const pos=inv?v<=0:v>0,w=Math.min(100,Math.abs(v)/max*100);return '<span class="scr849-bar '+(pos?'ok':'neg')+'"><i style="width:'+w.toFixed(0)+'%"></i><b>'+fmt(v,2)+'</b></span>'};
const posi=v=>v?'<span class="scr849-rk">'+v+'º</span>':'<span class="scr849-na">—</span>';
const divChip=row=>{const d=Number(us?row.net_debt_ebitda:row.div_liq_ebitda);if(!Number.isFinite(d))return '<span class="scr849-na">—</span>';const c=d<=1?'ok':d<=3?'at':'neg';return '<span class="scr849-chip '+c+'" title="Dívida líquida / EBITDA">'+fmt(d,1)+'x</span>'};
const banco=row=>/banc|financ|segur|bank|insur/i.test(String(row.setor||row.sector||''))?'<span class="scr849-banco" title="Banco ou seguradora (fora da Fórmula Mágica)">🏛</span>':'';
const COB=['cobertura_pct','Cobertura'];
const consCel=r=>r&&r.cons?posi(r.cons)+'<small class="scr849-na" style="display:block;font-variant-numeric:tabular-nums" title="Média dos percentis em '+r.consListas+' listas">'+fmt(r.consPct*100,0)+'% · '+r.consListas+' listas</small>':'<span class="scr849-na" title="Precisa estar em 3+ listas">—</span>';
const conf=row=>{try{const d=w.DiarioScreenersInteligencia?.diagnostics(m.toUpperCase(),row);return d&&!d.validated?' <span class="scr853-conf" title="'+E(d.level)+': confira fonte e documento antes de usar">!</span>':''}catch{return ''}};
const th=(lbl,ord,title)=>'<th'+(ord?' class="scr849-ord'+(s.order===ord?' on':'')+'"':'')+(title?' title="'+title+'"':'')+'>'+(ord?'<button type="button" data-scr-sort="'+ord+'">'+lbl+(s.order===ord?' ↓':'')+'</button>':lbl)+'</th>';
const heads=us?[th('Ticker'),th('Empresa'),th('Cotação'),th('Nota','score'),th('Ranking','rk'),th('F. Mágica','mag','Greenblatt: ROIC alto + lucro barato'),th('P/L×ROE','plroe','Soma das posições em P/L (menor) e ROE (maior), só valores positivos'),th('Consolidado','cons','Média dos percentis em Ranking, F. Mágica, Rank yield e P/L×ROE; só quem está em 3+ listas'),th('ROIC %','roic'),th('Fwd P/E','forward_pe'),th('Rank yield','rkdy'),th('Total yield %','yield'),th('Momentum %','momentum'),th('Dív/EBITDA'),th(COB[1],'','Parte dos critérios do score com dado')]
 :[th('Ticker'),th('Cotação'),th('Preço teto','','Preço teto da sua fórmula (o preço justo médio fica nos Rankings e no PDF)'),th('Desconto %','margem_proprio'),th('Ranking','rk'),th('F. Mágica','mag','Greenblatt: ROIC alto + lucro barato'),th('P/L×ROE','plroe','Soma das posições em P/L (menor) e ROE (maior), só valores positivos'),th('Consolidado','cons','Média dos percentis em Ranking, F. Mágica, Rank DY e P/L×ROE; só quem está em 3+ listas'),th('ROE %','roe'),th('Rank DY','rkdy'),th('DY %','dy'),th('Nota','score'),th('Dív/EBITDA'),th(COB[1],'','Parte dos critérios do score com dado'),th('')];
return '<section class="scr-panel"><div class="scr-head"><h3>Ranking · '+fmt(s.data?.total||0,0)+' ações</h3><div class="scr-actions"><label>Ordenação <select data-scr-filter="order">'+options(us?[['score','Score'],['rk','Ranking geral'],['mag','Fórmula Mágica'],['plroe','P/L × ROE'],['cons','Ranking consolidado'],['rkdy','Ranking de yield'],['roic','ROIC'],['forward_pe','Forward P/E'],['yield','Total Yield'],['momentum','Momentum']]:[['score','Score'],['rk','Ranking geral'],['mag','Fórmula Mágica'],['plroe','P/L × ROE'],['cons','Ranking consolidado'],['rkdy','Ranking DY'],['margem_proprio','Desconto (preço teto)'],['roe','ROE'],['dy','DY'],['pvp','P/VP'],['momentum','Momentum'],['margem_bazin','Margem Bazin'],['margem_graham','Margem Graham']],s.order)+'</select></label>'+
'<button class="btn s" data-scr-bulk="1" '+(s.selected.length<2||s.selected.length>4?'disabled':'')+'>Comparar na Pesquisa (até 4)</button></div></div>'+
'<div class="scr849-tg" role="group" aria-label="Filtros rápidos">'+[['tgLP',us?'Lucro positivo':'Lucro e patrimônio positivos'],['tgDiv',us?'Paga dividendos ou recompra':'Paga dividendos'],['tgMag','Entre as 30 da Fórmula Mágica']].map(([k,l])=>'<label class="scr849-sw"><input type="checkbox" data-scr-tg="'+k+'"'+(s[k]==='1'?' checked':'')+'><span>'+l+'</span></label>').join('')+'</div>'+
'<div class="scr-scroll"><table class="scr-table scr849-table"><thead><tr><th class="scr849-sel">Sel.</th>'+heads.join('')+'<th>Ações</th></tr></thead><tbody>'+
all.map(row=>{const own=ownRow(row),tk=E(row.ticker),r=rk.get(row.ticker)||{},score=us?row.score_quant_us:row.score_quant_br,v=us?null:vBR(row,s),teto=v?.methods?.proprio,mg=v?.margins?.proprio,mu1652=multUnico1652(row,us?'us':'br'),preco=Number(mu1652.preco); // v1652: preço único e múltiplos centrais

 const cel=us?[logo(row.ticker)+'<b>'+tk+'</b>',E(row.company_name),Number.isFinite(preco)&&preco>0?'US$ '+fmt(preco,2):'—',scoreCel(score)+conf(row),posi(r.rk),posi(r.mag),posi(r.plroe),consCel(r),barra(Number(row.roic),40),row.forward_pe==null?'—':fmt(row.forward_pe,1),posi(r.rdy),barra(Number(row.total_shareholder_yield),10),barra(Number(row.momentum_12_1),60),divChip(row),row[COB[0]]==null?'—':pct(row[COB[0]])]
  :[logo(row.ticker)+'<b>'+tk+'</b>',Number.isFinite(preco)&&preco>0?fmt(preco,2):'—',teto==null?'<span class="scr849-na">—</span>':(v.estimados?.proprio?'<span class="scr853-est" title="Estimado do snapshot (P/L e payout implícito); confira lucro projetado e payout na ficha">≈ '+fmt(teto,2)+'</span>':fmt(teto,2)),v?.estimados?.proprio?'<span class="scr849-bar est" title="Desconto sobre teto estimado: confirme na ficha"><i style="width:'+Math.min(100,Math.abs(mg||0)).toFixed(0)+'%"></i><b>'+(mg==null?'N/A':'≈ '+fmt(mg,1))+'</b></span>':barra(mg,100),posi(r.rk),posi(r.mag),posi(r.plroe),consCel(r),barra(Number(row.roe),40),posi(r.rdy),barra(mu1652.dy==null?NaN:Number(mu1652.dy),15),scoreCel(score)+conf(row),divChip(row),row[COB[0]]==null?'—':pct(row[COB[0]]),banco(row)];
 return '<tr data-tk="'+tk+'"'+(own?' class="scr849-own" title="Na carteira · peso '+fmt(own.pct)+'%"':'')+'><td class="scr849-sel"><input type="checkbox" data-scr-select="'+tk+'" '+(s.selected.includes(row.ticker)?'checked':'')+' aria-label="Selecionar '+tk+'">'+estrela(row.ticker)+'</td>'+cel.map(c=>'<td>'+c+'</td>').join('')+
 '<td class="scr-buttons"><button data-scr-detail="'+tk+'">Ficha</button><button data-scr-analyze="'+tk+'">Analisar</button><button data-dt815="foco" data-tk="'+tk+'" title="Abrir no Terminal">Terminal</button><button data-scr-add="'+tk+'" title="Adicionar à carteira">+</button></td></tr>'}).join('')+
'</tbody></table></div>'+
(all.length?'':'<p class="scr-empty">Nenhuma ação neste filtro. Se os dados fundamentais ainda não estiverem preenchidos, escolha Todos os ativos.</p>')+
'<div class="scr-pager"><button class="btn s" data-scr-page="-1" '+(s.page<=0?'disabled':'')+'>Anterior</button><span>Página '+(s.page+1)+' de '+Math.max(1,Math.ceil((s.data?.total||0)/50))+'</span><button class="btn s" data-scr-page="1" '+((s.page+1)*50>=(s.data?.total||0)?'disabled':'')+'>Próxima</button></div></section>';
}
/* v1518: backtest anual do preço justo (Bazin, Bazin dinâmico, novo Bazin e Graham) — JSON gerado no GitHub Actions
 * (scripts/backtest-preco-justo.mjs); aqui só lê o arquivo quando o usuário abre o bloco e desenha com o módulo puro. */
const BT18={j:undefined,busy:false,aberto:false};
function bt1518Corpo(){const B=w.DiarioBacktestPrecoJusto;if(!B)return '<p class="mut sm">Módulo do backtest indisponível nesta versão.</p>';if(BT18.busy)return '<p class="mut sm">Carregando o backtest…</p>';if(BT18.j===undefined)return '<p class="mut sm">Abra para carregar.</p>';return B.html(BT18.j)}
function bt1518Html(){return '<details class="scr-panel bt1518-box" data-bt1518'+(BT18.aberto?' open':'')+'><summary><b>Backtest do preço justo</b> <span class="mut sm">Bazin, Bazin dinâmico, novo Bazin e Graham com os balanços anuais da CVM</span></summary><div id="bt1518-corpo" aria-live="polite">'+bt1518Corpo()+'</div></details>'}
function bt1518Carrega(){if(BT18.busy||BT18.j!==undefined)return;BT18.busy=true;const pinta=()=>{const el=document.getElementById('bt1518-corpo');el&&(el.innerHTML=bt1518Corpo())};pinta();
 fetch('dados-publicos/backtest-preco-justo.json',{cache:'no-cache',credentials:'omit'}).then(r=>r.status===404?null:r.ok?r.json():Promise.reject(Error('HTTP '+r.status))).then(j=>{BT18.j=j&&j.metodos?j:null}).catch(()=>{BT18.j=null}).finally(()=>{BT18.busy=false;pinta()})}
document.addEventListener('toggle',ev=>{const d=ev.target;if(!d||!d.matches||!d.matches('[data-bt1518]'))return;BT18.aberto=d.open;d.open&&bt1518Carrega()},true);
function view(m){const s=init(m);return '<div data-cl-src="scr-'+m+'"><header class="an-header"><div><p class="an-kicker">SCREENING QUANTITATIVO · '+(m==='br'?'B3':'NYSE / NASDAQ')+'</p><h1 id="an-title" class="cl-head">'+(w.DiarioColorLink?.chip('scr-'+m)||'')+'Rankings '+(m==='br'?'Brasil':'EUA')+'</h1><p>Universo dinâmico, indicadores com fontes e datas. Não representa recomendação de compra ou venda.</p></div><span class="an-badge">'+(s.data?.total||0)+' no filtro</span></header>'+
opts(m,s)+
'<div class="scr-top"><span role="status">'+(s.loading?'Consultando snapshot compartilhado…':s.error?E(s.error):(s.data?'Snapshot: '+(s.data.last_update?new Date(s.data.last_update).toLocaleString('pt-BR'):'sem atualização'):'Abra para consultar dados'))+'</span><button class="btn s" data-scr-refresh="1" '+(s.loading?'disabled':'')+'>Atualizar</button></div>'+
(s.data?coverage(m,s)+kpis(m,s)+topTen(m,s)+detail(m,s)+selections(m,s)+stats(m,s)+chart(m,s)+table(m,s)+(m==='br'?bt1518Html():''):'<section class="scr-panel scr-empty">'+(s.loading?'Carregando indicadores…':E(s.error||'Aguardando dados do catálogo.'))+'</section>')+'</div>';
}
function render(){try{if(typeof tab==='undefined'||tab!=='analises')return;const root=d.getElementById('an-root');if(!root)return;const active=d.activeElement,searchFocused=!!active?.matches?.('[data-scr-search]'),ss=searchFocused?{pos:active.selectionStart,end:active.selectionEnd}:null;
w.DiarioScrollAbas?.capture(root);root.outerHTML=w.DiarioAnalises.view();w.DiarioScrollAbas?.restore(d.getElementById('an-root'));try{d.dispatchEvent(new CustomEvent('diario:analises-render'))}catch(_){}d.querySelectorAll('.scr847-sim').forEach(b=>{try{simula(b)}catch{}});if(searchFocused){const target=d.querySelector('[data-scr-search]');if(target){target.focus();if(ss?.pos!=null)try{target.setSelectionRange(ss.pos,ss.end)}catch{}}}}catch(e){console.warn('Screener render',e)}}

/* Cache v753: snapshot público por mercado, persistido em IndexedDB (sem dados de custódia).
 * Filtros são calculados somente quando o universo elegível completo foi obtido. */
const GLOBAL_TTL=15*60000,GLOBAL_OFFLINE_SLA=6*3600000,snapshotMemory=new Map(),snapshotPending=new Map();
function openScreenersDB(){
 if(!('indexedDB' in w))return Promise.resolve(null);
 return new Promise(resolve=>{
  try{const req=indexedDB.open('diario-screeners-publicos-v1',1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('snapshots'))req.result.createObjectStore('snapshots',{keyPath:'market'})};
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);req.onblocked=()=>resolve(null);
  }catch{resolve(null)}
 });
}
async function snapshotDB(m,record){
 const db=await openScreenersDB();if(!db)return null;
 return new Promise(resolve=>{
  try{const tx=db.transaction('snapshots',record?'readwrite':'readonly'),store=tx.objectStore('snapshots');
   const req=record?store.put(record):store.get(m.toUpperCase());
   req.onsuccess=()=>resolve(record||req.result||null);req.onerror=()=>resolve(null);
   tx.oncomplete=()=>db.close();tx.onerror=()=>db.close();
  }catch{db.close();resolve(null)}
 });
}
async function getGlobalSnapshot(m,refresh=false){
 const data=await getGlobalSnapshotRaw(m,refresh);
 return m.toUpperCase()==='US'?enriquecerSEC(data):certificarBR(data);
}
/* v1754: a lista brasileira passa pela ficha oficial e pela nota única antes de qualquer uso. É a mesma linha dos Rankings, das carteiras e do Terminal. */
const brFeito=new WeakMap();
async function certificarBR(data){
 const D=w.DiarioDados;if(!data||typeof data!=='object'||typeof D?.certificarLinha!=='function')return data;
 const pronto=brFeito.get(data);if(pronto)return pronto;
 await D.carregarFiscal?.().catch(()=>null);if(!D.fiscal?.()?.br)return data;
 const um=r=>D.certificarLinha(r,'BR'),sc=r=>Number(r?.score_quant_br)||-1,out={...data};
 if(Array.isArray(data.universe_rows))out.universe_rows=data.universe_rows.map(um).sort((a,b)=>sc(b)-sc(a));
 if(Array.isArray(data.rows))out.rows=data.rows.map(um);
 brFeito.set(data,out);return out;
}
/* v858: EUA — fundamentos anuais do SEC EDGAR XBRL (arquivo público gerado no GitHub Actions).
 * Substitui crescimento, margem FCF e Total Yield por valores do 10-K com prova (protocolo, conceito, período)
 * e recalcula a nota no aparelho. Uma leitura por 12 h; falha mantém o snapshot original. */
const SEC_URL='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/sec-fundamentos',SEC_KEY='diario-sec-fund-v858',SEC_TTL=12*3600000;
let secMem=null,secPend=null;const secFeito=new WeakMap();
async function secFundamentos(){
 if(secMem&&Date.now()-secMem.when<SEC_TTL)return secMem.data;
 if(secPend)return secPend;
 secPend=(async()=>{
  let salvo=null;try{salvo=JSON.parse(localStorage.getItem(SEC_KEY)||'null')}catch{}
  if(salvo?.data&&Date.now()-salvo.when<SEC_TTL){secMem=salvo;return salvo.data}
  try{const r=await fetch(SEC_URL,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);
   const data=await r.json();if(!data?.tickers)throw Error('formato');
   secMem={when:Date.now(),data};try{localStorage.setItem(SEC_KEY,JSON.stringify(secMem))}catch{}return data;
  }catch{if(salvo?.data){secMem={...salvo,when:Date.now()-SEC_TTL+600000};return salvo.data}return null}
 })().finally(()=>{secPend=null});
 return secPend;
}
function mesclarSEC(row,sec,I){
 const f=sec.tickers?.[row?.ticker];if(!f)return row;
 const o={...row};
 for(const k of ['revenue_growth_yoy','eps_growth_yoy','eps_growth_qoq','eps_growth_yoy_q','eps_acceleration','eps_growth_annual_3y','eps_anos_positivos_3a','revenue_growth_qoq','revenue_growth_yoy_q','shares_outstanding','margin_expansion','catalysts','fcf_margin','buyback_yield','total_shareholder_yield'])if(f[k]!=null)o[k]=f[k];
 o.linhagem_indicadores=f.linhagem_indicadores||{};
 // Sem prova no 10-K, o indicador de fonte secundária sai da nota em vez de entrar sem conferência.
 for(const k of ['revenue_growth_yoy','eps_growth_yoy','fcf_margin'])if(!o.linhagem_indicadores[k])o[k]=null;o.sec_fundamentos_em=String(sec.gerado_em||'').slice(0,10);
 const d=I?.diagnostics('US',o,Date.now(),null);
 if(d&&d.modelScore!=null){o.score_quant_us=d.modelScore;o.score_origem='recalculado no aparelho com SEC XBRL'}
 return o;
}
async function enriquecerSEC(data){
 if(!data||typeof data!=='object')return data;
 const pronto=secFeito.get(data);if(pronto)return pronto;
 const sec=await secFundamentos(),I=w.DiarioScreenersInteligencia;
 if(!sec||!I)return data;
 const sc=r=>Number.isFinite(Number(r?.score_quant_us))&&r?.score_quant_us!=null?Number(r.score_quant_us):-1;
 const out={...data,sec_fundamentos:{gerado_em:sec.gerado_em,empresas:sec.empresas,fonte:sec.fonte}};
 if(Array.isArray(data.universe_rows))out.universe_rows=data.universe_rows.map(r=>mesclarSEC(r,sec,I)).sort((a,b)=>sc(b)-sc(a));
 if(Array.isArray(data.rows))out.rows=data.rows.map(r=>mesclarSEC(r,sec,I));
 secFeito.set(data,out);return out;
}
async function getGlobalSnapshotRaw(m,refresh=false){
 const market=m.toUpperCase(),local=snapshotMemory.get(market);
 if(!refresh&&local&&Date.now()-local.when<GLOBAL_TTL)return local.data;
 if(snapshotPending.has(market))return snapshotPending.get(market);
 const task=(async()=>{
  const stored=local||await snapshotDB(market);
  if(!refresh&&stored&&Date.now()-stored.when<GLOBAL_TTL){snapshotMemory.set(market,stored);return stored.data}
  // v799: GET de fundamento público SOMENTE via cache Cloudflare; falha usa IndexedDB.
  // Nunca disparar fallback automático por cliente contra Edge Function do Supabase.
  const configured=String(w.DIARIO_SCREENERS_EDGE_URL||
   'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners').trim();
  const fallback='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners';
  let edgeUrl=fallback;
  try{const dest=new URL(configured);
   if(dest.protocol==='https:'&&dest.hostname.endsWith('.workers.dev')&&
      dest.pathname==='/v1/screeners')edgeUrl=dest.origin+dest.pathname;
  }catch{}
  const path='?market='+market+'&snapshot=1&universe=1';
  const endpoints=[{url:edgeUrl+path,edge:true}];
  let lastError=null;
  for(const endpoint of endpoints){
   const headers={...(endpoint.edge?{}:{apikey:c.key}),...(stored?.etag?{'If-None-Match':stored.etag}:{})};
   try{
    const response=await fetch(endpoint.url,{method:'GET',headers,
     signal:AbortSignal.timeout(endpoint.edge?7000:15000)});
    if(response.status===304&&stored?.data){
     const record={...stored,when:Date.now()};snapshotMemory.set(market,record);
     void snapshotDB(market,record);return record.data;
    }
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.ok)throw Error(data.error||'Snapshot HTTP '+response.status);
    if(data.market&&data.market!==market)throw Error('Mercado incorreto no snapshot');
    const audit=w.DiarioSnapshotContrato?.check(data,{market,etag:response.headers.get('ETag')});
    if(!audit?.valid)throw Error('Contrato do snapshot: '+String(audit?.reason||'validador ausente'));
    if(response.headers.get('X-Snapshot-Stale')==='1'){
     data._historical_cache=true;data._snapshot_source='cloudflare-kv';data._offline_cache=false;
    }
    const record={market,when:Date.now(),etag:response.headers.get('ETag')||'',
     updatedAt:data.last_update||null,data};
    snapshotMemory.set(market,record);void snapshotDB(market,record);
    return data;
   }catch(e){lastError=e}
  }
  if(stored?.data){
    const age=Date.now()-Number(stored.when||0),historical=age>GLOBAL_OFFLINE_SLA;
    const data={...stored.data,_historical_cache:historical,_offline_cache:true,_cache_age_ms:age};
    snapshotMemory.set(market,{...stored,data});return data;
   }
  throw lastError||Error('Snapshot temporariamente indisponivel');
 })().finally(()=>snapshotPending.delete(market));
 snapshotPending.set(market,task);return task;
}
function rankedSnapshot(snapshot){
 // Ranking/PDF usa exclusivamente o universo elegível inteiro, ordenado por score na RPC.
 // A primeira página da tabela continua inalterada em snapshot.rows.
 if(snapshot?.universe_complete&&Array.isArray(snapshot.universe_rows)){
  const rec=w.DiarioDataRecovery?.mesclarListaScreener;
  if(typeof rec==='function'&&String(snapshot.market||'BR').toUpperCase()==='US')snapshot={...snapshot,universe_rows:rec(snapshot.universe_rows,String(snapshot.market||'BR').toUpperCase())};
  return {...snapshot,rows:snapshot.universe_rows.slice(0,250)};
 }
 return snapshot;
}
/* v849: rankings do universo inteiro, calculados no aparelho (posição geral, Fórmula Mágica e dividendos). */
const rankMemo=new WeakMap();
function rankings(m){
 const snap=snapshotMemory.get(m.toUpperCase())?.data,uni=Array.isArray(snap?.universe_rows)?snap.universe_rows:Array.isArray(snap?.rows)?snap.rows:null;
 if(!uni)return new Map();if(rankMemo.has(uni))return rankMemo.get(uni);
 const us=m==='us',n=x=>x==null||x===''?null:Number.isFinite(Number(x))?Number(x):null,score=us?'score_quant_us':'score_quant_br';
 const pos=(lista,val,desc=true)=>{const ok=lista.filter(r=>val(r)!=null).sort((a,b)=>desc?val(b)-val(a):val(a)-val(b));const mp=new Map();ok.forEach((r,i)=>mp.set(r.ticker,i+1));return mp};
 const rk=pos(uni,r=>n(r[score]));
 const dyK=us?'total_shareholder_yield':'dividend_yield',rdy=pos(uni,r=>{const v=n(r[dyK]);return v>0?v:null});
 /* Greenblatt: melhor retorno sobre capital + maior rendimento do lucro; bancos e seguradoras ficam de fora. */
 const elegiveis=uni.filter(r=>!/banc|financ|segur|bank|insur/i.test(String(r.setor||r.sector||'')));
 const roic=r=>{const v=n(r.roic)??n(r.roe);return v!=null?v:null},ey=r=>{const e=us?n(r.forward_pe):(n(r.ev_ebitda)>0?n(r.ev_ebitda):n(r.pl));return e>0?1/e:null};
 const rr=pos(elegiveis,roic),re=pos(elegiveis,ey),soma=elegiveis.filter(r=>rr.has(r.ticker)&&re.has(r.ticker)).map(r=>({t:r.ticker,s:rr.get(r.ticker)+re.get(r.ticker)})).sort((a,b)=>a.s-b.s);
 const mag=new Map(soma.map((x,i)=>[x.t,i+1]));
 /* v1518: P/L × ROE — soma das posições em P/L (menor, só positivo) e ROE (maior, só positivo); bancos entram. */
 const plv=r=>{const v=us?n(r.forward_pe):n(r.pl);return v>0?v:null},roev=r=>{const v=n(r.roe);return v>0?v:null};
 const rpl=pos(uni,plv,false),rroe=pos(uni,roev),spl=uni.filter(r=>rpl.has(r.ticker)&&rroe.has(r.ticker)).map(r=>({t:r.ticker,s:rpl.get(r.ticker)+rroe.get(r.ticker)})).sort((a,b)=>a.s-b.s||String(a.t).localeCompare(String(b.t)));
 const plroe=new Map(spl.map((x,i)=>[x.t,i+1]));
 /* v1518: consolidado — média dos percentis (N − posição + 1) / N nas listas Ranking geral, F. Mágica, Rank DY e P/L × ROE;
  * só entra quem está em 3+ listas, porque cada lista tem tamanho próprio. */
 const listas=[rk,mag,rdy,plroe].map(mp=>({mp,N:mp.size})).filter(x=>x.N>0);
 const medias=uni.map(r=>{const ps=listas.filter(x=>x.mp.has(r.ticker)).map(x=>(x.N-x.mp.get(r.ticker)+1)/x.N);return ps.length>=3?{t:r.ticker,m:ps.reduce((a,b)=>a+b,0)/ps.length,k:ps.length}:null}).filter(Boolean).sort((a,b)=>b.m-a.m||String(a.t).localeCompare(String(b.t)));
 const cons=new Map(medias.map((x,i)=>[x.t,{p:i+1,m:x.m,k:x.k}]));
 const out=new Map(uni.map(r=>{const c=cons.get(r.ticker);return [r.ticker,{rk:rk.get(r.ticker)||null,mag:mag.get(r.ticker)||null,rdy:rdy.get(r.ticker)||null,plroe:plroe.get(r.ticker)||null,cons:c?c.p:null,consPct:c?c.m:null,consListas:c?c.k:null}]}));
 rankMemo.set(uni,out);return out;
}
/* v853: medianas do mercado inteiro (não da lista filtrada), para comparar ROE e DY. */
function mediana953(rows,k){const v=rows.map(r=>r?.[k]).filter(x=>x!=null&&x!==''&&typeof x!=='boolean').map(Number).filter(Number.isFinite).sort((a,b)=>a-b);return v.length?(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2:null}
const medMemo=new WeakMap();
function medianasMercado(m){
 const snap=snapshotMemory.get(m.toUpperCase())?.data,uni=snap?.universe_complete===true&&Array.isArray(snap.universe_rows)?snap.universe_rows:null;if(!uni?.length)return null;
 if(medMemo.has(uni))return medMemo.get(uni);
 const md=k=>mediana953(uni,k);
 const o={roe:md('roe'),dy:md('dividend_yield'),total_yield:md('total_shareholder_yield'),roic:md('roic'),n:uni.length};medMemo.set(uni,o);return o;
}
function localScreener(m,s,global){
 if(!global?.universe_complete||!Array.isArray(global.universe_rows))return null;
 const usa=m==='us',ownSet=new Set(owned()),obsSet=new Set(observados()),rkm=(s.tgMag==='1'||['mag','rkdy','rk','plroe','cons'].includes(s.order))?rankings(m):null,v=x=>x==null||x===''?null:Number.isFinite(Number(x))?Number(x):null;
 let rows=global.universe_rows.filter(r=>{
  const text=String(s.search||'').trim().toUpperCase(),ticker=String(r.ticker||'').toUpperCase();
  if(text&&!ticker.includes(text)&&!String(r.empresa||r.company_name||'').toUpperCase().includes(text))return false;
  if(s.sector&&(r.setor||r.sector)!==s.sector)return false;
  const isOwned=ownSet.has(ticker)||!!(r.bdr_ticker&&ownSet.has(String(r.bdr_ticker).toUpperCase()));
  if(s.custody==='carteira'&&!isOwned||s.custody==='fora'&&isOwned)return false;
  if(s.custody==='observados'&&!obsSet.has(ticker))return false;
  if(s.tgLP==='1'&&!(usa?(v(r.roe)>0||v(r.forward_pe)>0):(v(r.pl)>0&&v(r.pvp)>0)))return false;
  if(s.tgDiv==='1'&&!(v(usa?r.total_shareholder_yield:r.dividend_yield)>0))return false;
  if(s.tgMag==='1'&&!(rkm?.get(r.ticker)?.mag<=30))return false;
  if(usa){const cap=v(r.market_cap_usd);if(s.cap==='large'&&!(cap>=1e10))return false;
   if(s.cap==='mid'&&!(cap>=2e9&&cap<1e10))return false;
   if(s.cap==='small'&&!(cap<2e9))return false;
   if(s.preset==='compounders'&&!(v(r.roic)>0&&v(r.eps_growth_yoy)>0))return false;
   if(s.preset==='garp'&&!(v(r.peg_ratio)>0&&v(r.peg_ratio)<2))return false;
   if(s.preset==='rule40'&&!(v(r.revenue_growth_yoy)!=null&&v(r.fcf_margin)!=null&&v(r.revenue_growth_yoy)+v(r.fcf_margin)>=40))return false;
   if(s.preset==='buybacks'&&!(v(r.buyback_yield)>0))return false;
  }else{
   if(Number(s.liquidity)>0&&!(v(r.liquidez_diaria_brl)>=Number(s.liquidity)))return false;
   if(s.safetyMethod!=='todos'&&!(vBR(r,s)?.margins?.[s.safetyMethod]>0))return false;
   if(s.preset==='dividendos'&&!((v(r.dividendo_pago)??v(r.dividend_yield))>0&&v(r.fcf_yield)>0&&v(r.payout_implicito)>=10&&v(r.payout_implicito)<=90))return false;
   if(s.preset==='valor'&&!(v(r.roic)>0&&(v(r.pl)>0||v(r.ev_ebitda)>0)))return false;
   if(s.preset==='bancos'&&!(v(r.roe)>0&&v(r.pvp)!=null&&/banc|financ|segur/i.test(r.setor||'')))return false;
  }
  return true;
 });
 const score=usa?'score_quant_us':'score_quant_br';
 const key=s.order==='dy'?'dividend_yield':s.order==='yield'?'total_shareholder_yield':
  s.order==='momentum'?'momentum_12_1':s.order==='score'?score:s.order;
 const asc=['pvp','forward_pe'].includes(s.order);
 const rkOrd={mag:'mag',rkdy:'rdy',rk:'rk',plroe:'plroe',cons:'cons'}[s.order];
 if(rkOrd){const mp=rkm||rankings(m);rows.sort((a,b)=>(mp.get(a.ticker)?.[rkOrd]||1e9)-(mp.get(b.ticker)?.[rkOrd]||1e9));}else
 rows.sort((a,b)=>{
  const method=s.order.startsWith('margem_')?s.order.slice(7):null;
  const va=method&&!usa?vBR(a,s)?.margins?.[method]:null;
  const vb=method&&!usa?vBR(b,s)?.margins?.[method]:null;
  const av=method?va:v(a[key]),bv=method?vb:v(b[key]);
  if(av!==null&&bv===null)return -1;if(av===null&&bv!==null)return 1;
  if(av!==null&&bv!==null&&av!==bv)return asc?av-bv:bv-av;
  return (v(b[score])??-1)-(v(a[score])??-1)||String(a.ticker).localeCompare(String(b.ticker));
 });
 const median=k=>mediana953(rows,k);
 const summary={
  com_score:rows.filter(r=>v(r[score])!==null).length,
  com_roic:rows.filter(r=>v(r.roic)!==null).length,
  com_roe:rows.filter(r=>v(r.roe)!==null).length,
  com_dividendos:rows.filter(r=>v(r.dividend_yield)!==null).length,
  com_momentum:rows.filter(r=>v(r.momentum_12_1)!==null).length,
  cobertura_media_pct:rows.length?rows.reduce((sum,r)=>sum+(v(r.cobertura_pct)||0),0)/rows.length:0
 };
 return {...global,total:rows.length,page:s.page,page_size:50,
  rows:rows.slice(s.page*50,(s.page+1)*50),coverage:summary,
  medians:{roe:median('roe'),roic:median('roic'),dy:median('dividend_yield'),
   payout:median('payout_implicito'),momentum:median('momentum_12_1'),
   forward_pe:median('forward_pe'),total_yield:median('total_shareholder_yield')},
  sectors:global.sectors||[],scatter:rows.slice(0,180).map(r=>({
   ticker:r.ticker,roe:r.roe,roic:r.roic,dy:r.dividend_yield,payout:r.payout_implicito,
   pvp:r.pvp,ev_ebitda:r.ev_ebitda,fcf_yield:r.fcf_yield,
   momentum:r.momentum_12_1,forward_pe:r.forward_pe,score:r[score],
   cap:usa?r.market_cap_usd:r.valor_mercado_brl,owned:!!ownRow(r)
  })),highlights:rows.slice(0,4)};
}
async function load(m,refresh=false){
 const s=init(m),u=owner();if(s.loading){s.refreshWhenDone=true;return}
 const body={market:m.toUpperCase(),search:s.search,sector:s.sector,custody:s.custody,owned:owned(),
  liquidity:Number(s.liquidity),cap:s.cap,preset:s.preset,order:s.order,page:s.page};
 const key=u+'|'+JSON.stringify(body)+'|'+s.tgLP+s.tgDiv+s.tgMag,previous=cache.get(key);
 if(!refresh&&previous&&Date.now()-previous.time<5*60000){s.data=previous.data;if(isGlobalTopQuery(s))s.topData=rankedSnapshot(previous.data);
  for(const row of s.data.rows||[])if(s.selected.includes(row.ticker))s.selectedRows[row.ticker]=row;
  s.error='';render();return}
 if(!SESS||!cfg()||w.DIARIO_DEMO){s.error='Entre na sua conta para consultar os Rankings.';render();return}
 s.loading=true;s.error='';const req=++reqId;render();
 try{
  const snapshot=await getGlobalSnapshot(m,refresh);
  const isTop=isGlobalTopQuery(s);
  let data=isTop?snapshot:localScreener(m,s,snapshot);
  if(!data)throw Error('Snapshot completo da Cloudflare indisponível. Tente novamente mais tarde.');
  if(u!==owner()||req!==reqId)return;
  s.data=data;if(isTop)s.topData=rankedSnapshot(snapshot);
  for(const row of data.rows||[])if(s.selected.includes(row.ticker))s.selectedRows[row.ticker]=row;
  cache.set(key,{time:Date.now(),data});if(cache.size>15)cache.delete(cache.keys().next().value);s.error='';
 }catch(e){if(req===reqId)s.error=String(e.message||'Não foi possível carregar.')}
 finally{s.loading=false;if(req===reqId){render();if(s.refreshWhenDone){s.refreshWhenDone=false;void load(m,true)}}}
}
/* Consulta sob demanda: retorna no máximo 50 linhas ordenadas do mercado inteiro.
 * Não consulta milhares de tickers, nem gera job, cron ou escrita. */
const topCache=new Map();
async function loadTopGlobal(m,refresh=false){
 const stateNow=init(m),uid=owner(),key=uid+'|'+m,stored=topCache.get(key);
 if(stateNow.topBusy)return;
 if(!refresh&&stored&&Date.now()-stored.when<GLOBAL_TTL){stateNow.topData=rankedSnapshot(stored.data);stateNow.topError='';render();return}
 if(!SESS||!cfg()||w.DIARIO_DEMO){stateNow.topError='Faça login para consultar o catálogo.';render();return}
 stateNow.topBusy=true;stateNow.topError='';render();
 try{
  const result=await getGlobalSnapshot(m,refresh);
  if(uid!==owner())return;
  stateNow.topData=rankedSnapshot(result);topCache.set(key,{when:Date.now(),data:result});
 }catch(e){stateNow.topError=String(e.message||e).slice(0,180)}
 finally{if(uid===owner()){stateNow.topBusy=false;render()}}
}
/* v866: color linking — screener abre a ficha do ativo vindo de outro painel do mesmo grupo. */
for(const m of ['br','us'])w.DiarioColorLink?.registrar('scr-'+m,{nome:'Rankings '+(m==='br'?'Brasil':'EUA'),aplicar(tk){const s=init(m),ok=[...(s.data?.rows||[]),...(s.topData?.rows||[]),...(s.data?.universe_rows||[])].some(x=>x.ticker===tk);if(!ok)return;s.detailTicker=tk;if(d.querySelector('[data-an-sub].selected')?.dataset.anSub===m)render()}});
w.DiarioColorLink?.registrar('pesquisa',{nome:'Pesquisa com IA',aplicar(tk){if(busy)return;input='ANALISE '+tk;context()?.set('analises.comando',input);const el=d.getElementById('an-command');if(el&&!el.matches(':focus'))el.value=input}});
function field(el){const m=d.querySelector('[data-an-sub].selected')?.dataset.anSub;if(m==='br'||m==='us')return [m,init(m)];return [null,null]}
function changeFilter(m,s,key,value){if(!(key in s))return;s[key]=value;if(key==='yieldAceitavel'||key==='safetyMethod'){s.data=null;const snapshot=snapshotMemory.get(m.toUpperCase())?.data;if(snapshot?.universe_complete){s.data=localScreener(m,s,snapshot);render();return}}s.page=0;s.panX=0;s.panY=0;s.zoom=1;s.focus='';if(key!=='chart'&&key!=='zoom'){s.data=null;clearTimeout(timer);timer=setTimeout(()=>load(m),110)}render()}
d.addEventListener('input',ev=>{const b=ev.target;if(!b?.hasAttribute?.('data-scr-search'))return;const [m,s]=field(b);if(!m)return;s.search=b.value;s.page=0;s.panX=0;s.panY=0;s.zoom=1;s.focus='';clearTimeout(timer);timer=setTimeout(()=>load(m),420)});
d.addEventListener('change',ev=>{
 const b=ev.target,[m,s]=field(b);if(!m||!b.closest('#an-root'))return;
 if(b.dataset.scrFilter){changeFilter(m,s,b.dataset.scrFilter,b.value);return}
 if(b.dataset.scrTg){changeFilter(m,s,b.dataset.scrTg,b.checked?'1':'0');return}
 if(b.hasAttribute('data-scr-chart')){s.chart=b.value;s.focus='';s.zoom=1;s.panX=0;s.panY=0;render();return}
 if(b.hasAttribute('data-scr-select')){
  const tk=b.dataset.scrSelect,row=(s.data?.rows||[]).find(r=>r.ticker===tk);
  if(b.checked&&!s.selected.includes(tk)){
   if(s.selected.length>=10){b.checked=false;s.pdfError='Limite de 10 ações por dossiê. Remova uma ação antes de adicionar outra.';render();return}
   if(!row){b.checked=false;return}
   s.selected.push(tk);s.selectedRows[tk]={...row};
  }else if(!b.checked){s.selected=s.selected.filter(x=>x!==tk);delete s.selectedRows[tk]}
  s.pdfError='';render();
 }
});
d.addEventListener('input',ev=>{
 const inp=ev.target.closest('[data-scr1388-alvo]');
 if(inp&&inp.closest('#an-root, #ap-root'))atualizarSim1388(inp.closest('.scr1388-sim'));
});
d.addEventListener('click',async ev=>{
 const janBt=ev.target.closest('[data-scr1388-jan]');
 if(janBt&&janBt.closest('#an-root, #ap-root')){ev.preventDefault();ev.stopPropagation();void carregarGraficoCdi(janBt.closest('[data-scr1388-cdi-box]'),janBt.dataset.scr1388Jan);return}
 const rtBt=ev.target.closest('[data-scr1388-retry]');
 if(rtBt){const bx=rtBt.closest('[data-scr1388-cdi-box]');if(bx){ev.preventDefault();ev.stopPropagation();void carregarGraficoCdi(bx,bx.dataset.janela1527||'5A')}return}
 const b=ev.target.closest('[data-scr-pdf-ficha],[data-scr-ia],[data-scr-conselho],[data-scr-sort],[data-scr-obs],[data-scr-teto-save],[data-scr-teto-clear],[data-scr-top-refresh],[data-scr-top-pdf],[data-scr-top-detail],[data-scr-analyze],[data-scr-add],[data-scr-page],[data-scr-refresh],[data-scr-bulk],[data-scr-compare],[data-scr-point],[data-scr-detail],[data-scr-detail-close],[data-scr-remove],[data-scr-pdf],[data-scr-zoom],[data-scr-pan],[data-scr-reset]');
 if(!b||!b.closest('#an-root'))return;
 ev.preventDefault();const [m,s]=field(b);if(!m)return;
 if(b.dataset.scrTetoSave||b.dataset.scrTetoClear){const tk=b.dataset.scrTetoSave||b.dataset.scrTetoClear,all=tetos();
  if(b.dataset.scrTetoClear)delete all[tk];
  else{const box=b.closest('.scr839-calc'),num=k=>{const v=String(box?.querySelector('[data-teto="'+k+'"]')?.value||'').replace(/\./g,'').replace(',','.');return Number(v)};
   const reg={lucro:num('lucro'),payout:num('payout'),acoes:num('acoes'),yield:Number(box?.querySelector('[data-teto="yield"]')?.value||.07),fonte:'manual',em:new Date().toISOString()};
   if(!(reg.lucro>0&&reg.payout>0&&reg.payout<=100&&reg.acoes>0))return;all[tk]=reg}
  try{localStorage.setItem(TETO_KEY,JSON.stringify(all))}catch{}if(s.data&&s.order==='margem_proprio'){const snap=snapshotMemory.get(m.toUpperCase())?.data;if(snap?.universe_complete)s.data=localScreener(m,s,snap)}render();return}
 if(b.hasAttribute('data-scr-top-refresh')){void loadTopGlobal(m,true);return}
 if(b.dataset.scrTopDetail){
  s.detailTicker=b.dataset.scrTopDetail;render();
  d.getElementById('scr-detail')?.scrollIntoView({behavior:'smooth',block:'start'});return;
 }
 if(b.hasAttribute('data-scr-top-pdf')){if(s.topData?._historical_cache){s.topPdfMessage='Modo Histórico / Desatualizado — PDF Top 10 homologado indisponível.';render();return}
  const ranking=w.DiarioScreenersTop10?.generate(m,s.topData?.rows||[],w.DiarioScreenersInteligencia,s.topData?.medians);
  if(s.topPdfBusy)return;
  if(!ranking?.entries.length){s.topPdfMessage='Nenhum ativo confirmado no cenário atual para gerar o PDF.';render();return}
  const ticket=w.DiarioPDFiOS?.prepare();s.topPdfBusy=true;s.topPdfMessage='';render();
  try{
   const rows=ranking.entries.map(x=>x.row);
   const result=await w.DiarioScreenersRelatorio.share(m.toUpperCase(),rows,{
    automatic:true,requireVerified:true,universe:s.topData?.total||0,scored:s.topData?.coverage?.com_score||0,
    method:ranking.reason,snapshot:s.topData?.last_update||null,medians:s.topData?.medians||null,yieldAceitavel:Number(s.yieldAceitavel)
    },ticket);
   if(!result.cancelled)s.topPdfMessage='Relatório automático pronto: '+rows.length+' empresas, '+result.pages+' páginas.';
  }catch(e){ticket?.close?.();s.topPdfMessage='Não foi possível gerar o Top 10: '+String(e.message||e).slice(0,160)}
  finally{s.topPdfBusy=false;render()}
  return;
 }
 if(b.dataset.scrPdfFicha){
  // v858: iPhone/PWA não imprime; gera o PDF de verdade (mesma ficha do dossiê) e abre o compartilhar.
  const tk=s.detailTicker,row=(s.data?.rows||[]).find(x=>x.ticker===tk)||(s.topData?.rows||[]).find(x=>x.ticker===tk)||s.selectedRows[tk];
  if(!row||!w.DiarioScreenersRelatorio||b.disabled)return;
  const ticket=w.DiarioPDFiOS?.prepare(),txt=b.textContent;b.disabled=true;b.textContent='Gerando PDF…';
  try{await w.DiarioScreenersRelatorio.share(m.toUpperCase(),[row],{medians:s.topData?.medians||s.data?.medians||null,
    snapshot:s.data?.last_update||null,yieldAceitavel:Number(s.yieldAceitavel)},ticket);b.textContent=txt}
  catch(e){ticket?.close?.();b.textContent='Não foi possível gerar o PDF';setTimeout(()=>{b.textContent=txt},4000)}
  finally{b.disabled=false}
  return}
 if(b.dataset.scrIa){void explicarIA(b.dataset.scrIa,m,s,b.closest('[data-scr852-ia]'));return}
 if(b.dataset.scrConselho){
  const tk=b.dataset.scrTk||s.detailTicker,ed=b.dataset.scrConselho;
  const row=(s.data?.rows||[]).find(x=>x.ticker===tk)||(s.topData?.rows||[]).find(x=>x.ticker===tk)||s.selectedRows[tk]||(s.data?.universe_rows||[]).find(x=>x.ticker===tk);
  if(row&&typeof w.DiarioConselhoIA==='function'){
   const fatos=fatosFicha950(tk,m,s,row);
   const titulo=ed==='munger'?'Munger (Crítico) · '+tk:'Parecer da Mesa · '+tk;
   const pr=(ed==='munger'?'Ataque esta tese no modo crítico/inversão (o que mata a tese, 3 riscos reais nos números, fatos vs lacunas e gatilho de invalidação) sem citar livros:\n':'Faça um parecer direto de mesa (valuation, qualidade operacional, momentum e principais riscos) sem citar livros:\n')+fatos;
   w.DiarioConselhoIA(ed,titulo,pr);
  }
  return;
 }
 if(b.dataset.scrSort){changeFilter(m,s,'order',b.dataset.scrSort);return}
 if(b.dataset.scrObs){ev.preventDefault();ev.stopPropagation();alternaObs(b.dataset.scrObs);if(s.custody==='observados')void load(m,true);else render();return}
 if(b.hasAttribute('data-scr-refresh')){void load(m,true);return}
 if(b.dataset.scrPage){s.page=Math.max(0,s.page+Number(b.dataset.scrPage));void load(m);return}
 if(b.dataset.scrZoom){const factor=b.dataset.scrZoom==='in'?1.6:1/1.6;s.zoom=Math.min(6,Math.max(1,(Number(s.zoom)||1)*factor));render();return}
 if(b.dataset.scrPan){s.panX=(Number(s.panX)||0)+(b.dataset.scrPan==='left'?-0.28:0.28);render();return}
 if(b.dataset.scrReset){s.zoom=1;s.panX=0;s.panY=0;s.focus='';render();return}
 if(b.dataset.scrPoint){s.focus=b.dataset.scrPoint;render();return}
 if(b.dataset.scrRemove){const tk=b.dataset.scrRemove;s.selected=s.selected.filter(x=>x!==tk);delete s.selectedRows[tk];s.pdfError='';render();return}
 if(b.dataset.scrDetail){s.detailTicker=s.detailTicker===b.dataset.scrDetail?'':b.dataset.scrDetail;render();if(s.detailTicker)d.getElementById('scr-detail')?.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(b.dataset.scrDetailClose){s.detailTicker='';render();return}
 if(b.hasAttribute('data-scr-pdf')){
  if(s.pdfBusy)return;if(!s.selected.length){s.pdfError='Nenhum ativo confirmado no cenário atual para gerar o PDF.';render();return}
  const rows=s.selected.map(t=>s.selectedRows[t]).filter(Boolean);
  if(rows.length!==s.selected.length){s.pdfError='Um ou mais ativos não têm snapshot salvo. Selecione-os novamente no ranking.';render();return}
  const ticket=w.DiarioPDFiOS?.prepare();s.pdfBusy=true;s.pdfError='';render();
  try{
   const res=await w.DiarioScreenersRelatorio.share(m.toUpperCase(),rows,{yieldAceitavel:Number(s.yieldAceitavel),comparativo:rows.length===2},ticket);
   if(!res.cancelled){s.pdfError='PDF pronto com '+res.pages+' páginas. '+(res.downloaded?'Abra em Arquivos/Downloads para compartilhar.':'Compartilhamento iniciado.')}
  }catch(e){ticket?.close?.();s.pdfError='Não foi possível gerar o PDF: '+String(e.message||e).slice(0,170)}
  finally{s.pdfBusy=false;render()}
  return;
 }
 if(b.dataset.scrAnalyze){w.DiarioAnalises.command('ANALISE '+b.dataset.scrAnalyze);return}
 if(b.hasAttribute('data-scr-bulk')){
  if(s.selected.length>=2&&s.selected.length<=4)w.DiarioAnalises.command('COMPARE '+s.selected.join(' '));
  return;
 }
 if(b.dataset.scrCompare){w.DiarioAnalises.command('COMPARE '+b.dataset.scrCompare.replace(',',' '));return}
 if(b.dataset.scrAdd){
  const ticker=b.dataset.scrAdd;
  try{if(typeof irPara==='function'){irPara('carteiras');setTimeout(()=>{
   const input=d.getElementById('c_tk');if(input){input.value=ticker;input.focus()}
   else w.alert('Para cadastrar '+ticker+', abra o formulário de compra na Carteira.')
  },100);return}}catch{}
  try{navigator.clipboard.writeText(ticker)}catch{}
  w.alert('Ticker '+ticker+' selecionado. Abra a aba Carteira para registrar uma compra; nenhum lançamento foi criado.');
 }
});
let graphDrag=null;
d.addEventListener('pointerdown',ev=>{
 if(ev.target.closest('[data-scr-point]'))return;
 const svg=ev.target.closest('svg.scr-svg');if(!svg||!svg.closest('#an-root'))return;
 const [m]=field(svg);if(m)graphDrag={m,x:ev.clientX,y:ev.clientY,width:svg.getBoundingClientRect().width};
});
d.addEventListener('pointerup',ev=>{
 if(!graphDrag)return;const drag=graphDrag;graphDrag=null;
 const [m,s]=field(ev.target);if(m!==drag.m)return;
 const dx=ev.clientX-drag.x;
 if(Math.abs(dx)>14){s.panX=(Number(s.panX)||0)-dx/Math.max(150,drag.width);render()}
});
d.addEventListener('pointercancel',()=>{graphDrag=null});
d.addEventListener('keydown',ev=>{
 if(ev.key!=='Enter'&&ev.key!==' ')return;
 const dot=ev.target.closest('[data-scr-point]');if(!dot)return;
 ev.preventDefault();dot.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
});
/* API pública e somente leitura para o radar fundamentalista da Carteira.
 * Reutiliza o snapshot existente via Cloudflare/IndexedDB; nenhum GET por ticker. */
async function metricasPublicas(m,tickers){
 const market=String(m||'').toUpperCase();
 if(market!=='BR'&&market!=='US')throw Error('Mercado não reconhecido');
 const wanted=new Set((Array.isArray(tickers)?tickers:[]).slice(0,30).map(t=>String(t||'').toUpperCase()));
 if(!wanted.size)return {market,reference:null,source:null,rows:[]};
 const data=await getGlobalSnapshot(market.toLowerCase());
 if(!data?.universe_complete||!Array.isArray(data.universe_rows))throw Error('Snapshot completo indisponível');
 const keys=['ticker','empresa','company_name','setor','sector','roe','roic','margem_ebitda','margem_liquida',
  'fcf_yield','divida_liquida_ebitda','pvp','pl','forward_pe','momentum_12_1','score_quant_br',
  'score_quant_us','fundamentals_at','balance_date','source','fonte'];
 const rows=data.universe_rows.filter(x=>wanted.has(String(x.ticker||'').toUpperCase()))
  .slice(0,30).map(x=>Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,x[k]])));
 return {market,reference:data.last_update||null,source:data.source||'Rankings públicos',rows,
  cacheHistorico:!!data._historical_cache,cacheOffline:!!data._offline_cache};
}
/* v847: simulador ao vivo (só no aparelho; não salva nada). */
function simula(box){if(!box)return;const g=k=>Number(box.querySelector('[data-scr-sim="'+k+'"]')?.value);
 const l=g('l'),p=g('p'),y=g('y'),lucro=Number(box.dataset.simLucro)*(1+l/100),acoes=Number(box.dataset.simAcoes),preco=Number(box.dataset.simPreco);
 const teto=lucro*(p/100)/acoes/(y/100),mg=preco>0?(teto/preco-1)*100:null;
 const o=k=>box.querySelector('[data-sim-out="'+k+'"]');if(o('l'))o('l').textContent=(l>0?'+':'')+fmt(l,0)+'%';if(o('p'))o('p').textContent=fmt(p,0)+'%';if(o('y'))o('y').textContent=fmt(y,1)+'%';
 const r=box.querySelector('[data-sim-res]');if(r)r.innerHTML='Preço teto simulado <b>R$ '+fmt(teto,2)+'</b>'+(mg==null?'':' · <span class="'+(mg>=0?'ok':'neg')+'">'+(mg>=0?'margem de ':'acima do teto em ')+fmt(Math.abs(mg),1)+'%</span>');}
d.addEventListener('input',ev=>{const i=ev.target.closest?.('[data-scr-sim]');if(i)simula(i.closest('.scr847-sim'))});
/* v847: ativos observados ou da carteira abaixo do preço teto — lido do snapshot já salvo no aparelho, sem rede. */
async function abaixoDoTeto(){
 const snap=snapshotMemory.get('BR')?.data||(await snapshotDB('BR'))?.data;const rows=Array.isArray(snap?.universe_rows)?snap.universe_rows:[];
 const alvo=new Set([...observados(),...owned()]);if(!rows.length||!alvo.size)return [];
 const s=init('br');return rows.filter(r=>alvo.has(String(r.ticker||'').toUpperCase())).map(r=>{const v=vBR(r,s),teto=v?.methods?.proprio,mg=v?.margins?.proprio;return {tk:r.ticker,teto,mg,preco:pxUnico1652(r,'br'),obs:observados().includes(r.ticker)} /* v1652: preço único; a margem do vBR já usa o mesmo preço */})
  .filter(x=>x.teto>0&&x.mg>0).sort((a,b)=>b.mg-a.mg).slice(0,6);
}
async function alertaInicio(){
 try{if(typeof tab==='undefined'||tab!=='home')return;const alvo=d.querySelector('#app .v829-home .v829-split>.ui-main');if(!alvo||d.getElementById('scr847-alerta'))return;
  const ls=await abaixoDoTeto();if(!ls.length||d.getElementById('scr847-alerta')||!alvo.isConnected)return;
  const el=d.createElement('section');el.id='scr847-alerta';el.className='ui-card scr847-alerta';
  el.innerHTML='<header><h2>Abaixo do preço teto</h2><span class="ui-badge">Carteira e observados</span></header>'+ls.map(x=>'<div class="scr847-al"><b>'+E(x.tk)+'</b><span>R$ '+fmt(x.preco,2)+' · teto R$ '+fmt(x.teto,2)+'</span><span class="ok">margem '+fmt(x.mg,1)+'%</span></div>').join('')+'<p class="mut sm">Pela sua fórmula de preço teto, com o último snapshot salvo neste aparelho. Estimativa, não recomendação.</p>';
  alvo.appendChild(el);
 }catch{}
}
d.addEventListener('diario:render',()=>{setTimeout(()=>void alertaInicio(),300)});
w.DiarioScreeners={top10:async(m,refresh)=>rankedSnapshot(await getGlobalSnapshot(String(m||'br').toLowerCase(),!!refresh)),enriquecerSEC,alternaObs,universo:async m=>{const x=await getGlobalSnapshot(m);return {reference:x?.last_update||null,rows:Array.isArray(x?.universe_rows)?x.universe_rows:Array.isArray(x?.rows)?x.rows:[]}},view,load,holdings,metricasPublicas,observados,abaixoDoTeto,alertaInicio};
})(window,document);
