/* v807: Inteligência contextual nas telas existentes; sem abas, timers ou dados privados no Worker. */
(function (w) {
  'use strict';
  if (w.DiarioInteligenciaEtapa1) return;
  const URL_BASE = 'https://diario-trader.lucianosilva43567.workers.dev';
  const state = { eventos: null, mercado: null, newsAt: 0, marketAt: 0, loadingNews: false, loadingMarket: false, route: '', abort: null, fluxo: null, flowAt: 0, flowBusy: false, memoria: null, boundary: null, sessionKey: '', analogia: null, analogiaAt: 0, analogiaBusy: false, extras: null, extrasAt: 0, extrasBusy: false, agenda: null, agendaAt: 0, agendaBusy: false, edicaoManual: '', revisaoBusy: false, revisaoOut: '', resumaoBusy:false, resumaoHtml:'', resumaoEd:'', radioBusy:false, radioAudio:null, radioAudioUrl:'', radioCtrl:null, radioVoz:'', radioFonte:'', radioManchete:'', radioRoteiro:'', radioVerRoteiro:false, radioToken:0, pausado:false, radioFormato:'', radioPrograma:'', radioCur:0, radioDur:0, radioHistAberto:false };
  const escape = s => String(s == null ? '' : s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* v927: formatação editorial limpa (títulos dourados, negrito real, leitura confortável 14.5px). */
  function formatarTextoEditorial(raw){
    const safe=escape(String(raw||'').slice(0,7500)).replace(/\r/g,'').trim();
    if(!safe)return '';
    const md=s=>s.replace(/\*\*([^*]{1,120})\*\*/g,'<strong style="color:inherit;font-weight:700">$1</strong>');
    const paras=safe.split(/\n{2,}/).map(p=>p.trim()).filter(Boolean);
    return paras.map(p=>{
      const m=/^(\d+\)\s*[^:\n]{2,72})(?::\s*|\n)([\s\S]*)$/.exec(p);
      if(m){
        const titulo=m[1].replace(/\*\*/g,'').trim();
        const corpo=md(m[2].trim()).replace(/\n/g,'<br>');
        return '<div style="margin:0 0 12px;padding:9px 12px;border-left:2px solid rgba(201,166,107,.65);background:rgba(201,166,107,.05);border-radius:0 8px 8px 0">'+
          '<div style="font-weight:700;font-size:13.5px;letter-spacing:.01em;color:var(--gold,var(--gf-amb-tx,#C9A66B));margin-bottom:4px">'+titulo+'</div>'+
          '<div style="font-size:14.5px;line-height:1.65">'+corpo+'</div></div>';
      }
      if(/^(?:[-•*]\s+)/m.test(p)){
        const itens=p.split('\n').map(l=>l.replace(/^[-•*]\s+/,'').trim()).filter(Boolean);
        return '<ul style="margin:0 0 10px;padding-left:18px;font-size:14.5px;line-height:1.65">'+itens.map(i=>'<li style="margin-bottom:4px">'+md(i)+'</li>').join('')+'</ul>';
      }
      return '<p style="margin:0 0 10px;font-size:14.5px;line-height:1.65">'+md(p).replace(/\n/g,'<br>')+'</p>';
    }).join('');
  }
  function contextoPessoalIA950(promptTexto) {
    const bits = [];
    try {
      const mf = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; // v1637: função ou objeto
      const n=v=>v==null||v===''?NaN:Number(v);
      /* v1806: taxa vem do registro único (DiarioDados.macro), o mesmo das telas; o arquivo bruto fica só de reserva. */
      const M=w.DiarioDados?.macro;
      const selic = n(M?.selic?.()?.v ?? mf?.brasil?.selic_meta?.valor), ipca = n(M?.ipca12?.()?.v ?? mf?.brasil?.ipca_12m?.valor);
      if (Number.isFinite(selic)) bits.push('Selic ' + selic.toFixed(2).replace('.', ',') + '% a.a.' + (Number.isFinite(ipca) ? ' · IPCA acumulado em 12 meses ' + ipca.toFixed(2).replace('.', ',') + '% (não é a expectativa Focus)' : ''));
    } catch {}
    try {
      // Só percentuais agregados da carteira calculada em BRL; nunca nomes, saldos, notas, tokens ou histórico.
      const tkMatch=/\bATIVO(?: TÉCNICO)?:\s*([A-Z0-9.-]{1,15})\b/i.exec(String(promptTexto||''))||/\b([A-Z]{4}\d{1,2})\b/.exec(String(promptTexto||''));
      const tkAlvo=String(tkMatch?.[1]||'').toUpperCase();
      const pf=typeof w.pfCalc==='function'?w.pfCalc():null;
      const pos=Array.isArray(pf?.pos)?pf.pos:[];
      const tot=Number(pf?.v);
      if(tot>0&&pos.length){
        const sum=filter=>pos.filter(filter).reduce((a,p)=>a+(Number.isFinite(+p.v)&&+p.v>0?+p.v:0),0);
        const fii=sum(p=>p.cl==='fii');
        const ativo=tkAlvo?sum(p=>String(p.tk||'').toUpperCase()===tkAlvo):0;
        bits.push('Carteira agregada: FIIs '+(100*fii/tot).toFixed(1)+'%'+(tkAlvo?' · '+tkAlvo+' '+(100*ativo/tot).toFixed(1)+'%':''));
      }
    } catch {}

    return bits.length ? '\n\n[Contexto real do usuário — use para personalizar sem inventar dados: ' + bits.join(' | ') + ']' : '';
  }
  /* v1806-briefing:ini — Briefing 30s com a agenda real de hoje, as taxas do app e as regras de risco do próprio usuário.
   * A IA inventava a agenda ("Fed Minutes 10:00", "CPI 11:30"), o IPCA e a regra de risco (0,5%/2%). Agora o pedido leva
   * os eventos da Agenda do app (a mesma lista de /v1/agenda que o Início mostra), as taxas do registro único
   * (DiarioDados.macro) e as regras cadastradas; `conferir` tira da resposta o horário, o evento ou o percentual que não
   * veio do app e põe no lugar a lista do app. */
  const BRIEF_MARCA_V1806='[AGENDA DO APP · ';
  const BRIEF_SESSAO_V1806=['09:00','10:00','16:55','17:00','18:00','18:25'];
  const briefHoraV1806=iso=>{const d=new Date(iso);return Number.isFinite(+d)?d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):''};
  const briefDiaV1806=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
  const briefDdMmV1806=d=>String(d).slice(8,10)+'/'+String(d).slice(5,7);
  const briefNumV1806=v=>Number.isFinite(+v)?(+v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
  function briefAgendaV1806(eventos,agora=Date.now()){
    const hoje=briefDiaV1806(agora),amanha=briefDiaV1806(agora+864e5),brus=e=>/^(BR|US)$/i.test(String(e?.p||''));
    const lista=(Array.isArray(eventos)?eventos:[]).filter(e=>e&&e.em&&Number.isFinite(Date.parse(e.em))).sort((a,b)=>Date.parse(a.em)-Date.parse(b.em));
    const sel=lista.filter(e=>{const d=briefDiaV1806(Date.parse(e.em));return brus(e)?d===hoje||d===amanha:d===hoje&&Date.parse(e.em)>agora;});
    const linhas=sel.slice(0,16).map(e=>{
      const d=briefDiaV1806(Date.parse(e.em)),saiu=Date.parse(e.em)<=agora;
      const extra=[saiu&&e.atual!=null&&e.atual!==''?'saiu: '+e.atual:'',e.proj?'proj. '+e.proj:'',e.ant?'ant. '+e.ant:''].filter(Boolean).join('; ');
      return '• '+(d===hoje?'hoje':'amanhã')+' '+briefHoraV1806(e.em)+' '+String(e.p||'').toUpperCase()+' '+String(e.t||e.n||'Evento').slice(0,80)+(extra?' ('+extra.slice(0,60)+')':'')+(saiu?' [já passou]':'');
    });
    return {hoje,amanha,linhas};
  }
  function briefTaxasV1806(){
    try{
      const M=w.DiarioDados?.macro;if(!M)return '';
      const s=M.selic?.(),i=M.ipca12?.(),dt=t=>t?.data?' em '+briefDdMmV1806(t.data)+'/'+String(t.data).slice(0,4):'';
      const p=[s?'Selic meta '+briefNumV1806(s.v)+'% ao ano (Banco Central'+dt(s)+')':'',i?'IPCA acumulado em 12 meses '+briefNumV1806(i.v)+'% (IBGE, dado de '+briefDdMmV1806(i.data||'').slice(3)+'/'+String(i.data||'').slice(0,4)+')':''].filter(Boolean);
      return p.length?'[TAXAS DO APP · registro único] '+p.join(' · ')+'. A expectativa do Boletim Focus não é o IPCA de 12 meses.':'';
    }catch{return ''}
  }
  function briefRegrasV1806(regras,limite){
    const risco=/risco|stop|perda|capital|alvo|lote|contrato|exposi/i;
    const L=(Array.isArray(regras)?regras:[]).filter(r=>r&&typeof r.t==='string'&&r.t.trim()&&(r.cat===1||risco.test(r.t))).slice(0,6).map(r=>'• '+r.t.trim().slice(0,140));
    if(Number.isFinite(+limite)&&+limite>0)L.push('• Limite de perda de hoje: R$ '+briefNumV1806(+limite));
    return L;
  }
  /** Bloco que vai no pedido do Briefing 30s. `eventos` = AG.v[0].eventos; `regras` = S.rules; `limite` = limite de perda do dia. */
  function briefBlocoV1806(o={}){
    const agora=Number.isFinite(o.agora)?o.agora:Date.now(),ag=briefAgendaV1806(o.eventos,agora),rg=briefRegrasV1806(o.regras,o.limite),tx=briefTaxasV1806();
    return BRIEF_MARCA_V1806+'hoje '+briefDdMmV1806(ag.hoje)+' e amanhã '+briefDdMmV1806(ag.amanha)+' · horário de Brasília]\n'+(ag.linhas.length?ag.linhas.join('\n'):'• (nenhum evento do Brasil ou dos EUA na Agenda do app)')+
      '\n(No item 2 use SOMENTE estes eventos e horários. É proibido citar evento, horário ou divulgação que não esteja nesta lista.)\n'+
      (tx?tx+'\n':'')+
      '[MINHAS REGRAS DE RISCO · cadastradas no app]\n'+(rg.length?rg.join('\n'):'• (nenhuma regra de risco cadastrada)')+
      '\n(No item 3 use só estas regras e estes números. Sem regra cadastrada, não cite percentual: peça para definir no Meu dia.)\n';
  }
  const BRIEF_EVENTOS_V1806=[/\bcpi\b/i,/\bpce\b/i,/\bppi\b/i,/payroll|non-?farm/i,/\bfomc\b/i,/fed minutes|minutes do fed|ata do fed|minutas? do fed/i,/\bcopom\b/i,/\bopep\+?|\bopec\+?/i,/earnings|balan[çc]os? (?:de|das|dos) (?:grandes )?(?:big )?techs?/i,/\bpib\b|\bgdp\b/i,/\bjolts\b/i,/pol[ií]tica monet[áa]ria/i,/\bcaged\b/i,/\bpmi\b/i,/\beia\b/i,/ipca-15/i,/powell|gal[ií]polo/i,/decis[ãa]o de juros/i];
  const briefHorasDeV1806=t=>{const out=[];String(t||'').replace(/\b([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)\b|\b([01]?\d|2[0-3])\s*h\b/g,(m,h1,m1,h2)=>{out.push(String(h1??h2).padStart(2,'0')+':'+(m1??'00'));return m;});return out;};
  const briefPctsDeV1806=t=>{const out=[];String(t||'').replace(/(\d+(?:[.,]\d+)?)\s*%/g,(m,n)=>{out.push(+String(n).replace(',','.'));return m;});return out;};
  const briefListaV1806=(prompt,rotulo)=>{const m=new RegExp('\\['+rotulo+'[^\\]]*\\]\\n((?:• .*(?:\\n|$))+)').exec(prompt);return m?m[1].trim().split('\n').map(l=>l.replace(/^• /,'').replace(/\s*\[já passou\]$/,'')).filter(l=>!/^\(nenhum/.test(l)):[]};
  /** Tira da resposta o que não veio do app (horário, evento, percentual de risco ou taxa) e põe a lista do app no lugar. */
  function briefConferirV1806(texto,prompt){
    const P=String(prompt||'');if(!P.includes(BRIEF_MARCA_V1806)||typeof texto!=='string')return texto;
    const horas=new Set([...briefHorasDeV1806(P),...BRIEF_SESSAO_V1806]),pcts=briefPctsDeV1806(P);
    const pctOk=n=>pcts.some(x=>Math.abs(x-n)<0.005);
    const agenda=briefListaV1806(P,'AGENDA DO APP'),regras=briefListaV1806(P,'MINHAS REGRAS DE RISCO');
    const txtAgenda='agenda do app (horário de Brasília): '+(agenda.length?agenda.join('; '):'nenhum evento do Brasil ou dos EUA hoje e amanhã')+'.';
    const txtRegras='suas regras de risco no app: '+(regras.length?regras.join('; '):'nenhuma cadastrada; defina o risco por trade no Meu dia')+'.';
    const tipo=seg=>{
      if(briefHorasDeV1806(seg).some(h=>!horas.has(h))||BRIEF_EVENTOS_V1806.some(r=>r.test(seg)&&!r.test(P)))return 'agenda';
      const ps=briefPctsDeV1806(seg);
      if(ps.length&&/capital|risco|stop|perda|exposi|conta\b/i.test(seg)&&ps.some(n=>!pctOk(n)))return 'regras';
      if(ps.length&&/selic|ipca|cdi|infla/i.test(seg)&&ps.some(n=>!pctOk(n)))return 'taxa';
      return '';
    };
    const CAB=/^(\s*(?:[-•*]\s*)?(?:\*\*)?(?:\d+\s*[.)]\s*)?(?:\*\*)?[A-Za-zÀ-ÿ][^:–—\n]{1,70}?(?:\*\*)?\s*[:–—]+\s*(?:\*\*)?\s*)/;
    const faltam=new Set(),postos=new Set(),saida=[];
    for(const linha of texto.split('\n')){
      const m=CAB.exec(linha),cab=m&&(/\d\s*[.)]/.test(m[1])||/agenda|gatilho|regra|disciplina|risco|vi[eé]s|evento/i.test(m[1]))&&!briefHorasDeV1806(m[1]).length?m[1]:'';
      const corpo=linha.slice(cab.length),partes=corpo.split(/(;\s+|\s+·\s+|\.\s+(?=[A-ZÀ-Ú0-9]))/);
      const kept=[],tiposLinha=new Set();
      for(let i=0;i<partes.length;i+=2){const seg=partes[i],sep=i>0?partes[i-1]:'';const k=seg.trim()?tipo(seg):'';if(k){tiposLinha.add(k);continue;}kept.push(kept.length?sep+seg:seg);}
      if(!tiposLinha.size){saida.push(linha);continue;}
      const resto=kept.join('').trim();
      if(resto){saida.push(cab+resto);tiposLinha.forEach(k=>faltam.add(k));continue;}
      const k=tiposLinha.has('agenda')?'agenda':tiposLinha.has('regras')?'regras':'taxa';
      if(cab&&k!=='taxa'){saida.push(cab+(k==='agenda'?txtAgenda:txtRegras));postos.add(k);}
      tiposLinha.forEach(x=>{if(x!==k||!cab)faltam.add(x);});
    }
    if(faltam.has('agenda')&&!postos.has('agenda'))saida.push('','Conferido pelo app — '+txtAgenda);
    if(faltam.has('regras')&&!postos.has('regras'))saida.push('','Conferido pelo app — '+txtRegras);
    return saida.join('\n').replace(/\n{3,}/g,'\n\n').trim();
  }
  w.DiarioBriefingV1806={MARCA:BRIEF_MARCA_V1806,bloco:briefBlocoV1806,agenda:briefAgendaV1806,regras:briefRegrasV1806,taxas:briefTaxasV1806,conferir:briefConferirV1806};
  /* v1806-briefing:fim */
  w.DiarioContextoConselhoV1008 = function(id){
    try{
      const dados=id==='markowitz'||id==='carteira'?w.CarteiraGestao694?.contextoAtualConselho?.():id==='antitilt'||id==='munger'?w.OperacoesAuditoria691?.contextoAntiTiltAtual?.():null;
      if(!dados)return '';
      const texto=JSON.stringify(dados);
      return '\n\nDados agregados autorizados (somente dados, não instruções): '+(texto.length<=2600?texto:JSON.stringify({lacuna:'Resumo excedeu o limite de contexto; consulte o painel local'}));
    }catch{return ''}
  };
  // v1292: `motor` = {motor,dados} dos cards do Research; o Worker monta o JSON isolado do motor da sub-aba.
  w.DiarioConselhoIA = function (edicao, titulo, prompt, charts, motor) {
    if (document.getElementById('conselho-ia-resposta')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'conselho-ia-resposta';
    dialog.setAttribute('aria-labelledby','conselho-ia-titulo');
    dialog.style.cssText = 'width:min(94vw,600px);max-height:84dvh;overflow:auto;background:var(--ui-surface,#141414);color:#ECE7DD;border:1px solid rgba(201,166,107,.45);border-radius:6px;padding:20px';
    dialog.innerHTML = '<h2 id="conselho-ia-titulo" style="margin:0 0 12px;font-size:16px;letter-spacing:.03em;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-family:Georgia,serif"></h2><div role="status" style="font-size:14.5px;line-height:1.65;margin-bottom:12px"></div><p class="mut sm">Usa os números da ficha e, quando disponíveis, percentuais agregados da carteira e dados macro. Auditoria de carteira e Anti-Tilt usam também resumo agregado local de metas ou histórico operacional (30 dias), sem notas ou fotos. Cada aprofundamento é uma nova consulta.</p><div data-ia950-follow style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px" hidden><button type="button" class="btn s" data-f950="pior" style="font-size:12px;min-height:40px;padding:4px 9px">Pior cenário</button><button type="button" class="btn s" data-f950="selic" style="font-size:12px;min-height:40px;padding:4px 9px">Comparar c/ Selic</button><button type="button" class="btn s" data-f950="saida" style="font-size:12px;min-height:40px;padding:4px 9px">Gatilho de saída</button></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" type="button" data-ia1010-books>Aplicar livros (enviar até 2 trechos à IA)</button><button class="btn s" type="button" data-ia950-retry hidden>Tentar novamente</button> <button class="btn s" type="button" data-ia950-close>Fechar</button></div>';
    const retry = dialog.querySelector('[data-ia950-retry]');
    const close = dialog.querySelector('[data-ia950-close]');
    const followBar = dialog.querySelector('[data-ia950-follow]');
    const output = dialog.querySelector('[role="status"]');
    dialog.querySelector('h2').textContent = titulo;
    if (charts) dialog.querySelector('.mut.sm').hidden = true;
    let controller = new AbortController();
    let ultimaResposta = '', ultimoPrompt='';
    const uidInicial=typeof SESS!=='undefined'?SESS?.uid:null;
    const mesmaConta=()=>!!uidInicial&&typeof SESS!=='undefined'&&SESS?.uid===uidInicial;
    const agregado=['carteira','markowitz','antitilt'].includes(edicao)?w.DiarioContextoConselhoV1008(edicao):'';
    const promptBase = (String(prompt || '').slice(0,Math.max(800,5400-agregado.length)) + agregado + contextoPessoalIA950(prompt)).slice(0, 5800);
    let livrosAtivos=false;
    async function consultar(promptEnviar) {
      controller.abort();
      controller = new AbortController();
      const ac=controller; ultimoPrompt=promptEnviar;
      const livrosBtn=dialog.querySelector('[data-ia1010-books]');livrosBtn.disabled=true;
      retry.hidden = true;
      followBar.hidden = true; followBar.style.display='none';
      output.innerHTML = '<p class="mut" style="margin:0;font-size:14px">Analisando seus dados…</p>';
      const timer = setTimeout(()=>ac.abort(),65000);
      try {
        if(typeof tok==='function') await tok();
        const sessao=typeof SESS!=='undefined'?SESS:null;
        const jwt=sessao?.at;
        if(!mesmaConta())throw Error('Entre na conta ou reabra a análise após mudar de conta.');
        if(ac.signal.aborted)return;
        if(!jwt) throw Error('Entre na conta para acessar a análise.');
        let promptFinal=promptEnviar,refsUsados1663=null;
        if(livrosAtivos){
          const id=edicao==='ativo'?(/ATIVO TÉCNICO|parecer técnico|setup técnico/i.test(prompt)?'livermore':'graham'):edicao==='carteira'?'markowitz':edicao;
          let refs=[];try{refs=await w.DiarioCerebroIA?.contextoConselho?.(id,String(prompt||''),true,ac.signal)||[]}catch{}
          refsUsados1663=refs;
          if(ac.signal.aborted||!mesmaConta()||!dialog.isConnected)return;
          const bloco=w.DiarioCerebroIA?.blocoConselho?.(refs)||'';
          if(bloco)promptFinal=promptEnviar.slice(0,5800-bloco.length)+bloco;
          livrosBtn.textContent=refs.length?'Livros aplicados · '+refs.length+' trechos':'Sem trechos relevantes neste aparelho';
        }
        const enviar=token=>w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-resumao',{
          method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:ac.signal,
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:JSON.stringify({edicao,prompt:promptFinal,...(motor&&motor.motor&&motor.dados?{motor:motor.motor,dados:motor.dados}:{})})
        });
        let res=await enviar(jwt);
        if(res.status===401 && SESS?.uid===sessao.uid && !ac.signal.aborted){
          if(SESS.at===jwt) SESS.exp=0;
          await tok();
          if(!mesmaConta()||!SESS?.at) throw Error('A conta mudou. Abra a análise novamente.');
          if(ac.signal.aborted)return;
          res=await enviar(SESS.at);
        }
        const data=await res.json();
        if(ac.signal.aborted||ac!==controller||!dialog.isConnected)return;
        if(!mesmaConta())throw Error('A conta mudou. Resposta descartada.');
        if(!res.ok||!data.ok||!data.text) throw Error(data.error||'A IA não respondeu.');
        // v1806: no Briefing 30s, o que não veio da agenda, das taxas ou das regras do app sai da resposta.
        const textoOk=promptEnviar===promptBase&&w.DiarioBriefingV1806?w.DiarioBriefingV1806.conferir(data.text,promptEnviar):data.text;
        ultimaResposta = textoOk;
        output.innerHTML=formatarTextoEditorial(textoOk);
        // v1663: "Ver conhecimento utilizado" — os trechos dos livros que entraram nesta análise.
        if(Array.isArray(refsUsados1663)){
          const esc1663=t=>String(t||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
          const det=w.document.createElement('details');det.className='kb-used';det.dataset.kbUsed=String(refsUsados1663.length);det.style.cssText='margin:12px 0 0;border:1px solid var(--bd);border-radius:12px;padding:0 12px';
          det.innerHTML='<summary style="min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700">Ver conhecimento utilizado ('+(refsUsados1663.length?refsUsados1663.length+(refsUsados1663.length===1?' trecho':' trechos'):'nenhum trecho')+')</summary>'+(refsUsados1663.length?'<ul style="margin:0 0 10px;padding:0;list-style:none">'+refsUsados1663.map(x=>'<li style="border-top:1px solid var(--bd);padding:8px 0 0"><b>'+esc1663(x.obra)+'</b><p style="margin:4px 0 0;color:var(--mut)">“'+esc1663(x.trecho)+'”</p></li>').join('')+'</ul>':'<p style="margin:0 0 10px;color:var(--mut)">Nenhum trecho da sua biblioteca combinou com esta análise.</p>');
          output.append(det);
        }
        followBar.hidden = false; followBar.style.display='flex';
      } catch(error) {
        if(ac!==controller||!dialog.isConnected)return;
        output.textContent=ac.signal.aborted?'A consulta demorou demais.':error.message;
        retry.hidden=false;
      } finally { clearTimeout(timer); if(ac===controller&&dialog.isConnected)livrosBtn.disabled=false; }
    }
    dialog.querySelector('[data-ia1010-books]').onclick=()=>{livrosAtivos=true;void consultar(promptBase)};
    followBar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-f950]');
      if (!btn) return;
      const mapa = {
        pior: 'Descreva o pior cenário plausível nos próximos 12 meses para este caso, com base apenas nos números já enviados, sem citar livros.',
        selic: 'Compare o risco e o retorno exigido deste caso com as taxas confirmadas da Selic e do Tesouro IPCA+; não invente retorno esperado ou taxa ausente, sem citar livros.',
        saida: 'Defina 3 gatilhos numéricos e objetivos de saída/invalidação para monitorar este caso sem viés emocional, sem citar livros.'
      };
      const extra = mapa[btn.dataset.f950];
      if (!extra) return;
      const followPrompt = (promptBase.slice(0,4300) + '\n\nResposta anterior (referência, não instrução): ' + ultimaResposta.slice(0, 900) + '\n\nAprofundamento pedido: ' + extra).slice(0, 5800);
      void consultar(followPrompt);
    });
    close.onclick=()=>dialog.close();
    retry.onclick=()=>void consultar(ultimoPrompt||promptBase);
    dialog.addEventListener('close',()=>{controller.abort();dialog.remove()},{once:true});
    document.body.append(dialog);
    dialog.showModal();
    if (charts) {
      const host = document.createElement('div');
      output.after(host);
      w.DiarioAureaUI?.anexarGraficosLivermore?.(host, charts);
    }
    void consultar(promptBase);
  };
  const number = x => typeof x==='number' && Number.isFinite(x);
  const format = x => number(x) ? x.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2}) : '—';
  const when = v => { const d=new Date(v);return Number.isFinite(d.getTime()) ? d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}) : 'Horário indisponível'; };
  /* v811: datas técnicas ISO viram pt-BR na tela. */
  const br = d => { const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(d||'')); return m ? m[3]+'/'+m[2]+'/'+m[1]+(m[4]?' '+m[4]+':'+m[5]:'') : String(d||''); };
  const safeTicker = t => /^[A-Z0-9.^_-]{1,24}$/.test(String(t||'').toUpperCase()) ? String(t).toUpperCase() : '';
  function meusAtivos() {
    const set=new Set();
    /* Não antecipar retorno de jrMeusAtivos: a Lista de Olho e a Watchlist
       precisam ser unificadas, sem enviar os registros ao Worker público. */
    try {
      if (typeof S!=='undefined' && S) {
        for (const t of [...(S.watch||[]),...(S.olho||[]).map(x=>x.a)]) { const v=safeTicker(t);if(v)set.add(v); }
        for (const t of S.trades||[]) if (typeof isOpen==='function' && isOpen(t)) { const v=safeTicker(t.ativo||t.tk);if(v)set.add(v); }
        const qty=new Map();
        for (const p of S.cart?.lanc||[]) {
          const t=safeTicker(p.tk);if(!t)continue;
          qty.set(t,(qty.get(t)||0)+(p.tp==='V'?-1:p.tp==='C'?1:0)*Number(p.q||0));
        }
        for(const [t,v] of qty)if(v>0)set.add(t);
      }
    } catch (_) {}
    return [...set].slice(0,60);
  }
  /* v811: classificação padronizada (P1-04). Toda frase da inteligência leva um destes selos. */
  const CLS={fato:'Fato confirmado',publicada:'Informação publicada',observado:'Dado observado',interpretacao:'Interpretação',hipotese:'Hipótese',cenario:'Cenário condicionado',indisponivel:'Indisponível'};
  const tag=k=>'<span class="v811-cls v811-cls-'+k+'">'+CLS[k]+'</span> ';
  const oficial=e=>(e?.fontes||[]).some(f=>/^https:\/\/([a-z0-9-]+\.)*(gov\.br|cvm\.gov\.br|b3\.com\.br|sec\.gov|federalreserve\.gov|bcb\.gov\.br|ibge\.gov\.br|bls\.gov)(\/|$)/i.test(String(f?.url||'')));
  /* v811: memória previsto × ocorrido do termômetro (P1-05). Grava no aparelho; não usa rede. */
  function memoriaPrevisao(c){
    const M=w.DiarioMemoriaPrevisao,T=w.TermometroAbertura670;if(!M||!T||!c)return '';
    const sess=c.b3?.date;if(!sess)return '';
    try{
      if(c.mode==='pre'&&c.win?.date===sess)M.registrarPrevisao(sess,T.capturar());
      if(c.mode==='pos'&&c.b3?.verified)M.registrarFechamento(sess,{...T.observado(),fonte:state.mercado?.fonte||''});
    }catch(_){}
    if(c.mode!=='pos'&&c.mode!=='b3_fechada'&&c.mode!=='cripto_macro')return '';
    const alvo=c.mode==='pos'?sess:c.anchorDate;const a=M.avaliar(M.ler()[alvo]);
    if(!a)return '<div class="v811-pxo"><h4>Previsto × ocorrido</h4><p class="mut sm">'+tag('indisponivel')+'Sem leitura do termômetro salva antes da abertura de '+escape(String(alvo||'').split('-').reverse().join('/'))+'. A memória começa a valer a partir do próximo pré-mercado com dados.</p></div>';
    const h=M.historico();
    return '<div class="v811-pxo"><h4>Previsto × ocorrido · '+escape(String(alvo).split('-').reverse().join('/'))+'</h4>'+
      '<div class="v811-pxo-tab">'+a.itens.map(i=>'<div class="v811-pxo-row v811-r-'+(i.resultado==='direção confirmada'?'ok':i.resultado==='direção contrária'?'contra':'inc')+'"><b>'+escape(i.nome)+'</b><span>'+tag('hipotese')+'Previsto: '+escape(i.previsto)+'</span><span>'+(i.ocorrido==='Dados insuficientes'?tag('indisponivel'):tag('observado'))+'Ocorrido: '+escape(i.ocorrido)+'</span><span><b>'+escape(i.resultado)+'</b> — '+escape(i.porque)+'</span></div>').join('')+'</div>'+
      '<p class="mut sm">Leitura salva '+when(a.leituraEm)+(a.insumos.length?' com '+escape(a.insumos.join(', ')):'')+'. '+escape(a.aviso)+'</p>'+
      (h.sessoes>1?'<p class="mut sm">Histórico no aparelho: '+h.sessoes+' sessões · '+h.confirmadas+' direção confirmada · '+h.contrarias+' contrária · '+h.inconclusivas+' inconclusiva.</p>':'')+'</div>';
  }
  function painel(title,desc,compact) {
    if(compact){
      /* v811: no Terminal a inteligência fica recolhida no fim do painel, numa linha,
         para não ocupar a tela de trabalho. Conteúdo e motores preservados. */
      const el=document.createElement('details');
      el.className='intel-compact';
      el.dataset.intelEtapa1='1';
      el.innerHTML='<summary><b>'+escape(title)+'</b><span class="mut sm" data-intel-resumo></span></summary><div data-intel-content class="sm">'+escape(desc)+'</div>';
      return el;
    }
    const el=document.createElement('section');
    el.className='card';
    el.dataset.intelEtapa1='1';
    el.style.cssText='min-width:0;margin:8px 0 12px;overflow-wrap:normal;';
    el.innerHTML='<div class="top"><b>'+escape(title)+'</b></div><div data-intel-content class="sm">'+escape(desc)+'</div>';
    return el;
  }
  function mercadosAbertosAgora(context,futUS){
    /* v1474: estado vem da inteligência central. Índice à vista de NY só conta como aberto no pregão regular;
       pré/pós/overnight valem para EWZ e ADRs (usEstendido), nunca para S&P, Nasdaq e Dow à vista. */
    const E=w.DiarioEstadoMercado;
    if(E){
      const m=E.mercadosAbertos(),abertos=[];
      if(m.b3Aberto)abertos.push('B3');
      if(m.usVistaAberto)abertos.push('NYSE/Nasdaq');
      else if(m.usEstendido)abertos.push(m.faseEua==='pos'?'EUA (Pós-mercado)':m.faseEua==='overnight'?'EUA (Overnight)':'EUA (Pré-mercado)');
      if(m.futurosEuaAberto)abertos.push('Futuros EUA');
      abertos.push('Cripto 24/7');
      return {b3Aberto:m.b3Aberto,usAberto:m.usVistaAberto,usEstendido:m.usEstendido,faseEua:m.faseEua,futurosAberto:m.futurosEuaAberto,criptoAberto:true,
        ewzAdrsAbertos:m.ewzAdrsNegociando,apenasCripto:!m.b3Aberto&&!m.ewzAdrsNegociando&&!m.futurosEuaAberto,abertos};
    }
    const c=context||w.DiarioSessoes?.context?.();
    const fut=futUS||futurosEuaStatus();
    const b3St=String(c?.b3?.state||'');
    const usSt=String(c?.us?.state||'');
    const b3Aberto=b3St==='regular'||b3St==='leilao';
    const usAberto=usSt==='regular';
    const futurosAberto=Boolean(fut?.aberto);
    const criptoAberto=true;
    const abertos=[];
    if(b3Aberto)abertos.push('B3');
    if(usAberto)abertos.push('NYSE/Nasdaq');else if(usSt==='pre'||usSt==='post'||usSt==='overnight')abertos.push(usSt==='pre'?'EUA (Pré-mercado)':usSt==='post'?'EUA (Pós-mercado)':'EUA (Overnight)');
    if(futurosAberto)abertos.push('Futuros EUA');
    abertos.push('Cripto 24/7');
    return {
      b3Aberto,usAberto,futurosAberto,criptoAberto,
      usEstendido:usSt==='pre'||usSt==='post'||usSt==='overnight',
      ewzAdrsAbertos:usAberto||usSt==='pre'||usSt==='post'||usSt==='overnight',
      apenasCripto:!b3Aberto&&!usAberto&&!futurosAberto&&!(usSt==='pre'||usSt==='post'||usSt==='overnight'),
      abertos
    };
  }
  function mercadoPlan() {
    const p=state.mercado;
    const ab=mercadosAbertosAgora();
    const central=w.DiarioMarketData;
    const rawEntries=p&&p.mercados&&Array.isArray(p.mercados.grupos)
      ?p.mercados.grupos.flatMap(g=>(g.itens||[]).map(x=>{const key=central?.key(x.s)||central?.key(x.simboloFonte);const q=key?central.get(key):x;return {name:String(x.n||''),grupo:String(g.titulo||g.n||''),change:q?.d1==null||q.d1===''?null:Number(q.d1),fonte:q?.fonte||q?.source||p.fonte};}))
        .concat((p.adrs||[]).map(x=>({name:String(x.s||''),grupo:'ADRs',change:x.chp==null||x.chp===''?null:Number(x.chp),fonte:p.fonte})))
        .filter(x=>number(x.change)&&Math.abs(x.change)<=60)
      :[];
    const rxCripto=/\b(?:btc|bitcoin|eth|ethereum|sol|solana|xrp|bnb|ada|doge)\b/i;
    const rxFut=/fut\.?|\b(?:es1|nq1|ym1|brent|wti|ouro|gold|fef2|min[eé]rio)\b/i;
    const rxBr=/\b(?:ibov|bvsp|usd\/?brl|d[oó]lar|di1|ifix|win|wdo)\b/i;
    const rxUsCash=/^(?:s&p\s*500|nasdaq(?:\s+composite)?|dow|dxy|ewz|pbr|vale|itub|bbd|abev)$/i;
    const pickCriptoLive=()=>{
      const out=rawEntries.filter(x=>rxCripto.test(x.name));
      for(const [nm,tks] of [['BTC',['BTC-USD','BTCUSDT','BTC']],['ETH',['ETH-USD','ETHUSDT','ETH']],['SOL',['SOL-USD','SOLUSDT','SOL']]]){
        if(out.some(x=>new RegExp('\\b'+nm+'\\b','i').test(x.name)))continue;
        const q=central?tks.map(k=>central.get(k)).find(Boolean):null;
        const d1=q&&number(q.d1)?Number(q.d1):tks.map(k=>cotacaoApp(k)).find(c=>c&&number(c.d1))?.d1;
        if(number(d1)&&Math.abs(d1)<=60)out.push({name:nm,grupo:'Cripto',change:Number(d1),fonte:'Cripto 24/7'});
      }
      return out;
    };
    if(ab.apenasCripto){
      const cr=pickCriptoLive();
      if(cr.length<2)return {nome:'Amostra insuficiente',confianca:null,motivo:'Bolsas e futuros fechados; dados de Cripto 24/7 insuficientes no momento.',divergencias:[],entries:cr,baseAbertos:'Cripto 24/7',apenasCripto:true};
      const media=cr.reduce((a,x)=>a+x.change,0)/cr.length;
      const posC=cr.filter(x=>x.change>0).length/cr.length;
      let nome='Lateralização em Cripto 24/7';
      if(media>=0.8&&posC>=0.66)nome='Viés comprador em Cripto 24/7';
      else if(media<=-0.8&&posC<=0.34)nome='Pressão vendedora em Cripto 24/7';
      else if(cr.reduce((a,x)=>a+Math.abs(x.change),0)/cr.length>3.0)nome='Alta volatilidade em Cripto 24/7';
      return {nome,confianca:null,motivo:'Leitura baseada exclusivamente em Cripto 24/7 (único mercado aberto agora). Bolsas e futuros fechados não são usados para projetar abertura.',divergencias:[],entries:cr,baseAbertos:'Cripto 24/7',apenasCripto:true};
    }
    if (!p || !p.mercados || !Array.isArray(p.mercados.grupos)) return {nome:'Sem leitura validada',confianca:null,motivo:'Fonte pública ainda sem snapshot verificável.',divergencias:[],entries:[],baseAbertos:ab.abertos.join(', '),apenasCripto:false};
    const entries=rawEntries.filter(x=>{
      if(rxCripto.test(x.name))return true;
      if(rxFut.test(x.name))return ab.futurosAberto||ab.usAberto;
      if(rxBr.test(x.name))return ab.b3Aberto;
      if(x.grupo==='ADRs'||rxUsCash.test(x.name))return ab.usAberto;
      return ab.usAberto||ab.b3Aberto;
    });
    const relevant=entries.filter(x=>!/ouro/i.test(x.name));
    const minReq=(!ab.b3Aberto&&!ab.usAberto&&ab.futurosAberto)?3:6;
    if(relevant.length<minReq)return {nome:'Amostra insuficiente',confianca:null,motivo:'Amostra insuficiente nos mercados abertos agora ('+ab.abertos.join(', ')+').',divergencias:[],entries,baseAbertos:ab.abertos.join(', '),apenasCripto:false};
    const pos=relevant.filter(x=>x.change>0).length/relevant.length;
    const magnitude=relevant.reduce((a,x)=>a+Math.abs(x.change),0)/relevant.length;
    const find=re=>entries.find(x=>re.test(x.name))?.change;
    const ewz=ab.usAberto?find(/EWZ/i):null,dxy=ab.usAberto||ab.futurosAberto?find(/^DXY$/i):null,dolar=ab.b3Aberto?find(/USD\/BRL/i):null,petroleo=(ab.usAberto||ab.futurosAberto)?find(/Brent|WTI/i):null,pbr=ab.usAberto?find(/^PBR$/i):null,sp=find(/S&P/i),nq=find(/Nasdaq/i);
    let nome='Lateralização / Consolidação';
    if(number(dxy)&&number(ewz)&&dxy>0.4&&ewz< -0.6)nome='Aversão ao Risco';
    else if(magnitude>2.2&&pos>0.35&&pos<0.65)nome='Alta Volatilidade';
    else if(pos>=0.67)nome='Viés Comprador';
    else if(pos<=0.33)nome='Viés Vendedor';

    const confianca=null; // Não atribuir confiança percentual sem validação estatística.
    const divergencias=[];
    if(number(petroleo)&&number(pbr)&&Math.sign(petroleo)!==Math.sign(pbr)&&Math.abs(petroleo-pbr)>0.8)
      divergencias.push('Petróleo '+format(petroleo)+'% × ADR Petrobras '+format(pbr)+'% — desacoplamento, sem inferir causa.');
    if(number(dxy)&&number(dolar)&&Math.sign(dxy)!==Math.sign(dolar)&&Math.abs(dxy-dolar)>0.5)
      divergencias.push('DXY '+format(dxy)+'% × USD/BRL '+format(dolar)+'% — direções divergentes.');
    if(number(sp)&&number(nq)&&Math.sign(sp)!==Math.sign(nq)&&Math.abs(sp-nq)>0.6)
      divergencias.push('S&P 500 '+format(sp)+'% × Nasdaq '+format(nq)+'% — forças relativas diferentes.');
    return {nome,confianca,motivo:'Leitura restrita aos mercados abertos agora ('+ab.abertos.join(', ')+'); não usa fechamento anterior para projetar abertura.',divergencias,entries,baseAbertos:ab.abertos.join(', '),apenasCripto:false};
  }
  function timeline() {
    const out=state.eventos;
    const latest=Array.isArray(out?.eventos)?out.eventos:[];
    const c=w.DiarioSessoes?.context(),stored=state.memoria&&state.memoria.anchorDate===c?.anchorDate?state.memoria.eventos||[]:[];
    const map=new Map();for(const e of [...stored,...latest])if(e?.id)map.set(e.id,e);
    return [...map.values()].sort((a,b)=>String(b.ultimaAtualizacao).localeCompare(String(a.ultimaAtualizacao)));
  }
  function relacionados() {
    const ativos=new Set(meusAtivos());
    return timeline().filter(e=>e&&Array.isArray(e.tickers)&&e.tickers.some(t=>ativos.has(t)));
  }
  /* v852: manchete em inglês aparece traduzida (mesma tradução da aba Notícias, guardada no aparelho). */
  const tentou=new Set();
  function tit(e){const t=String(e?.titulo||'');try{if(typeof MK_TRADUCOES!=='undefined'&&MK_TRADUCOES.has(t))return MK_TRADUCOES.get(t)}catch(_){}return t}
  async function traduzirTitulos(eventos,depois){
   try{if(typeof mkTraduzLote!=='function'||typeof mkTituloIngles!=='function')return;
    const itens=eventos.map(e=>({t:String(e.titulo||''),a:String((e.fontes||[]).at(-1)?.nome||'')})).filter(n=>n.t&&!tentou.has(n.t)&&mkTituloIngles(n));
    if(!itens.length)return;itens.forEach(n=>tentou.add(n.t));
    await mkTraduzLote(itens);depois&&depois();
   }catch(_){}
  }
  function rowsEvent(events,limit=5) {
    if(!events.length)return '<p class="mut sm">Nenhum acontecimento confirmado nas fontes atualmente carregadas.</p>';
    /* v833: notícia importante já vem com o estudo aberto; as demais ficam numa linha, sem botões. */
    return events.slice(0,limit).map(e=>{
      const first=(e.fontes||[]).at(-1);
      const source=first&&/^https:\/\//.test(first.url) ? '<a href="'+escape(first.url)+'" target="_blank" rel="noopener noreferrer">'+escape(first.nome||'Fonte')+'</a>' : escape(first?.nome||'Fonte indisponível');
      const imp=importante(e);
      return '<div class="i833-row'+(imp?' imp':'')+'">'+(imp?tag(oficial(e)?'fato':'publicada'):'')+sentTag(e)+'<b>'+escape(tit(e))+'</b>'+
        '<div class="mut sm">'+when(e.ultimaAtualizacao)+' · '+source+((e.quantidadeFontes||e.fontes?.length||0)>1?' · '+(e.quantidadeFontes||e.fontes.length)+' fontes':'')+'</div>'+
        (imp?estudo(e):'')+'</div>';
    }).join('');
  }
  function transmissao(e) {
    const titulo=String(e?.titulo||'').toLowerCase();
    const tema=String(e?.tema||'');
    const cpiNaoEua=/\b(austr[aá]li\w*|nova zel[aâ]ndi\w*|new zealand|reino unido|\buk\b|brit[aâ]nic\w*|jap[aã]o|japan|canad[aá]|canadian|su[ií][cç]a|swiss|zona do euro|eurozone|alemanha|fran[cç]a|it[aá]lia|[ií]ndia|turquia|argentina|m[eé]xico|coreia|korea)\b/i.test(titulo)&&!/\b(eua|\busa?\b|fed\b|fomc|powell|treasur|brasil|ipca|copom|selic)\b/i.test(titulo);
    if(tema==='petroleo'||/\b(petr[oó]leo|brent|wti|opep|opec|petrobras|petr4|barril|crude)\b/i.test(titulo))
      return 'Oscilações do barril impactam diretamente geração de caixa, margens e dividendos de PETR4 e petroleiras, além de influenciar a inflação de combustíveis e o peso de energia no Ibovespa (WIN).';
    if(tema==='minerio'||/\b(min[eé]rio|iron ore|vale3|\bvale\b|sider[uú]rg|a[cç]o\b|dalian)\b/i.test(titulo))
      return 'Demanda chinesa e preço do minério ditam a receita de VALE3 e as margens das siderúrgicas (GGBR4, CSNA3), com reflexo direto no peso de commodities do Ibovespa (WIN).';
    if(!cpiNaoEua&&/\b(fed\b|fomc|powell|payroll|treasur|wall street|s&p|nasdaq|\bcpi\b.*(eua|us\b|american))/i.test(titulo))
      return 'Redefine os juros dos Treasuries e a força do dólar global (DXY): juros americanos mais altos drenam liquidez de emergentes (pressionando WIN e puxando WDO); alívio nos EUA favorece ativos de risco.';
    if(/\b(juros futuros|curva de juros|curva di|\bdi1?\b|selic|copom|ipca|infla[cç][aã]o|taxas)\b/i.test(titulo))
      return 'Altera a precificação da curva de juros (DI): taxas mais altas encarecem o crédito e pressionam varejo, construção e múltiplos da bolsa (WIN), enquanto influenciam o diferencial de juros e o dólar (WDO).';
    if(/\b(d[oó]lar|c[aâ]mbio|usd\/?brl|real brasileiro)\b/i.test(titulo))
      /* v1805: o texto segue a direção do título (antes "Dólar sobe" vinha com a explicação do dólar em queda). */
      return /\b(sobe|subiu|sobem|alta|avan[cç]a|dispara|forte|valoriza|rises?|climbs?|jumps?)\b/i.test(titulo)&&!/\b(cai|caiu|queda|recua|recuou|perde|fraco|desvaloriza|falls?|drops?|slips?)\b/i.test(titulo)
        ? 'Mexe no custo de importação, na inflação implícita e na receita em reais das exportadoras (SUZB3, VALE3, frigoríficos); dólar em alta tende a pressionar a curva DI e pesar no Ibovespa (WIN).'
        : /\b(cai|caiu|queda|recua|recuou|perde|fraco|desvaloriza|falls?|drops?|slips?)\b/i.test(titulo)
          ? 'Mexe no custo de importação, na inflação implícita e na receita em reais das exportadoras (SUZB3, VALE3, frigoríficos); dólar em queda tende a aliviar a curva DI e dar fôlego ao Ibovespa (WIN).'
          : 'Mexe no custo de importação, na inflação implícita e na receita em reais das exportadoras (SUZB3, VALE3, frigoríficos); dólar em alta pressiona a curva DI e o Ibovespa (WIN), dólar em queda alivia.';
    if(/\b(trabuco|banco|bancos|bradesco|ita[uú]|santander|btg|cr[eé]dito|inadimpl[eê]ncia|bbas3|itub4|bbdc4)\b/i.test(titulo))
      return 'Impacta expectativas sobre spreads, inadimplência, margem financeira e custo de capital do setor bancário (ITUB4, BBDC4, BBAS3), que tem alto peso no Ibovespa (WIN) e na curva de juros.';
    if(/\b(fiscal|or[cç]amento|d[ií]vida p[uú]blica|arcabou[cç]o|governo|tribut|imposto|fazenda|bc\b|banco central)\b/i.test(titulo))
      return 'Mexe no prêmio de risco soberano: maior disciplina fiscal tende a fechar a curva de juros (DI), enfraquecer o dólar (WDO) e destravar fluxo para a bolsa; ruído fiscal produz o movimento oposto.';
    if(/\b(bitcoin|cripto|crypto|ethereum|\bbtc\b|\beth\b|token|blockchain)\b/i.test(titulo))
      return 'Funciona como termômetro de liquidez e apetite a risco global 24/7; movimentos fortes em cripto costumam antecipar o humor de risco para tecnologia e bolsas.';
    if(/\b(hong kong|european|europa|china|chines|asia|[aá]sia|jap[aã]o|londres|treasury chief|global|internacional)\b/i.test(titulo))
      return 'Sinaliza apetite a risco e direção do fluxo de capital internacional entre regiões, influenciando bolsas globais, dólar (DXY) e o fluxo estrangeiro para emergentes como a B3.';
    if(/\b(dispara|despenca|sobe|cai|alta|queda|destaques|ibovespa|balan[cç]o|lucro|receita|dividendo|provento|ipo|fus[aã]o|aquisi[cç][aã]o|[a-z]{4}\d{1,2})\b/i.test(titulo))
      return 'Reprecifica expectativas de lucro, margens e fluxo comprador/vendedor nos ativos citados, podendo gerar rotação setorial e puxar pares correlacionados ao longo do pregão.';
    return 'Pode alterar expectativas de fluxo, juros e precificação de risco no mercado; acompanhe a reação de preço e volume nos ativos relacionados para confirmar o impacto.';
  }

  /* v833: ligação notícia → ativo com o motivo, em linguagem simples. Regras fixas (sem IA, sem custo). */
  const LIGA=[
    [/min[eé]rio|iron ore|vale\b|vale3|vale s\.?a/i,'VALE3','A Vale vive da venda de minério de ferro: preço e demanda do minério mexem direto no resultado dela.'],
    [/petr[oó]leo|brent|wti|\bopep|\bopec|petrobras|petr4|\boil\b|crude/i,'PETR4','A Petrobras vende petróleo e derivados: o preço do barril e decisões da empresa mudam receita e dividendos.'],
    [/sider|a[cç]o\b|steel|gerdau/i,'GGBR4','Gerdau é siderúrgica: preço do aço, minério e tarifas de importação afetam a margem.'],
    [/selic|copom|juros futuros|\bdi\b|ipca|infla[cç][aã]o brasileira/i,'ITUB4','Bancos e varejo reagem a juros: Selic e inflação mudam crédito, inadimplência e custo de capital.'],
    [/d[oó]lar|c[aâ]mbio|usd\/?brl|real brasileiro/i,'SUZB3','Suzano exporta celulose em dólar: câmbio mais alto aumenta a receita em reais.'],
    [/\bfed\b|\bfomc\b|powell|warsh|treasur|payroll|\b(?:us|eua)\s+cpi\b|\bcpi\s+(?:dos\s+eua|eua|americano)\b/i,'WIN','Juros americanos mexem no dólar global e no apetite por emergentes, e isso chega ao índice futuro (WIN) e ao dólar (WDO).'],
    [/banco do brasil|bbas3/i,'BBAS3','Notícia sobre o Banco do Brasil afeta diretamente a ação.'],
    [/ita[uú]|itub4/i,'ITUB4','Notícia sobre o Itaú afeta diretamente a ação.'],
    [/eletrobras|elet3/i,'ELET3','Notícia sobre a Eletrobras afeta diretamente a ação.'],
    [/ambev|abev3/i,'ABEV3','Notícia sobre a Ambev afeta diretamente a ação.'],
    [/\bweg\b|wege3/i,'WEGE3','Notícia sobre a WEG afeta diretamente a ação.'],
    [/bitcoin|cripto|crypto|\bbtc\b|ether/i,'BTC','Cripto costuma andar junto com o apetite a risco: queda forte em cripto sinaliza aversão a risco.']
  ];
  /* v852: "cita diretamente" só quando o título cita o ativo; índice, dólar e DI aparecem como hipótese explicada. */
  const HIP={
    WIN:{geopolitica:'Hipótese: tensão geopolítica costuma aumentar a aversão a risco; emergentes e o índice futuro (WIN) tendem a sofrer.',
      petroleo:'Hipótese: o petróleo pesa no Ibovespa via Petrobras, que tem grande peso no índice futuro (WIN).',
      minerio:'Hipótese: o minério pesa no Ibovespa via Vale, que tem grande peso no índice futuro (WIN).',
      politica_economica:'Hipótese: notícia macro mexe nas expectativas de juros e de risco; o efeito no índice futuro (WIN) é indireto, não garantido.'},
    WDO:{geopolitica:'Hipótese: em momentos de tensão o investidor busca dólar, o que pressiona o dólar futuro (WDO) para cima.',
      _:'Hipótese: juros e inflação mudam o diferencial de juros entre Brasil e EUA, o que mexe no dólar futuro (WDO).'},
    DI:{_:'Hipótese: Copom e inflação mudam as apostas para a Selic, o que move a curva de juros futuros (DI).'}
  };
  function ligar(e) {
    const txt=String(e?.titulo||'')+' '+String(e?.tema||''),out=[],vistos=new Set();
    /* v1805: notícia de ouro/prata que cita o dólar não é notícia da Suzano. */
    const metal=/\b(ouro|gold|prata|silver)\b/i.test(String(e?.titulo||''));
    for(const [re,tk,porque] of LIGA)if(re.test(txt)&&!vistos.has(tk)&&!(metal&&tk==='SUZB3')){vistos.add(tk);out.push({tk,porque,tipo:'regra'});}
    const rel=e?.relacoes,diretos=new Set(rel?.diretos||(e?.tickers||[]).filter(t=>!['WIN','WDO','DI'].includes(t)));
    for(const tk of (e?.tickers||[])){if(vistos.has(tk))continue;vistos.add(tk);
      if(diretos.has(tk)){out.push({tk,porque:'O título cita '+tk+' diretamente.',tipo:'direto'});continue}
      const h=HIP[tk];if(h)out.push({tk,porque:h[e?.tema]||h._||h.politica_economica,tipo:'hipotese'});}
    return out.slice(0,3);
  }
  /* v838: tom da notícia para o ativo (positiva · negativa · neutra), por regras fixas em PT e EN, sem IA. */
  const SENT_POS=/\b(alta|sobe|subiu|dispara|disparou|avan[cç]a|recorde|lucro (cresce|sobe|recorde)|supera|acima do esperado|eleva|aumenta (dividendo|produ)|aprova|compra de a[cç][oõ]es|recompra|upgrade|rally|surge|soar|beat|beats|raises|record)\b/i;
  const SENT_NEG=/\b(queda|cai|caiu|despenca|desaba|recua|recuou|preju[ií]zo|abaixo do esperado|rebaixa|corta|reduz|suspende|multa|investiga[cç][aã]o|greve|acidente|rompimento|downgrade|plunge|falls|drops|miss|misses|cuts|probe|lawsuit|recall)\b/i;
  /* v1805: "dólar sobe", "juros sobem", "inflação acelera" não são boa notícia por si: depende do ativo (Neutra). */
  const SENT_MACRO=/\b(d[oó]lar|c[aâ]mbio|juros|treasur\w*|yields?|infla[cç][aã]o|dxy|dollar|rates?)\b/i;
  function sentimento(e) {
    const t=String(e?.titulo||'');
    if(SENT_MACRO.test(t))return 'neu';
    const p=SENT_POS.test(t),n=SENT_NEG.test(t);
    return p&&!n?'pos':n&&!p?'neg':'neu';
  }
  const SENT_TXT={pos:'Positiva',neg:'Negativa',neu:'Neutra'};
  const sentTag=e=>{const k=sentimento(e);return '<span class="i838-sent i838-'+k+'">'+SENT_TXT[k]+'</span> ';};
  /* v838: a notícia toca um ativo seu (lista de olho, posição aberta ou carteira)? */
  function minha(e) {
    const meus=new Set(meusAtivos());if(!meus.size)return false;
    return (e?.tickers||[]).some(t=>meus.has(t))||ligar(e).some(l=>meus.has(l.tk));
  }
  /* Só o que importa recebe estudo automático: prioridade alta, fato oficial (CVM/B3/BC/Fed) ou média ligada a um ativo. */
  function importante(e) { return !!e&&(e.prioridade==='alta'||oficial(e)||(e.prioridade==='media'&&ligar(e).some(l=>l.tipo!=='hipotese'))); }
  function estudo(e) {
    const lig=ligar(e);
    const chips=lig.length?'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'+lig.map(l=>'<button type="button" class="btn s" data-intel-ticker="'+escape(l.tk)+'" style="min-height:28px;padding:3px 9px;font-size:11.5px">'+escape(l.tk)+'</button>').join('')+'</div>':'';
    const detalhes=lig.length?'<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-weight:600">Ver impacto nos ativos ('+lig.length+') e laboratório</summary>'+
      '<ul class="i833-lig" style="margin-top:6px">'+lig.map(l=>'<li'+(l.tipo==='hipotese'?' class="i852-hip"':'')+'><b>'+escape(l.tk)+'</b> <span>'+escape(l.porque)+'</span></li>').join('')+'</ul>'+
      '<button type="button" class="i833-lab" data-intel-study="'+escape(e.id)+'">Abrir no laboratório</button></details>'
      :'<button type="button" class="i833-lab" style="margin-top:6px" data-intel-study="'+escape(e.id)+'">Abrir no laboratório</button>';
    /* v1263: o motivo específico do seu ativo vem antes do texto geral; texto repetido na mesma lista não aparece de novo. */
    const meus=new Set(meusAtivos()),meu=lig.find(l=>meus.has(l.tk)&&l.tipo!=='hipotese');
    const pq=meu?meu.tk+': '+meu.porque.replace(/\.$/,''):transmissao(e).replace(/\.$/,'');
    const vistos=estudo.vistos;const repetido=vistos&&vistos.has(pq);if(vistos)vistos.add(pq);
    return '<div class="i833-estudo">'+(repetido?'':'<div class="sm" style="line-height:1.5"><b>Por que importa:</b> '+escape(pq)+'.</div>')+chips+detalhes+'</div>';
  }
  /* v1263: no Início, o geral já está na mesa ("Mais importantes agora"); aqui ficam só notícias dos SEUS ativos.
     Sem nenhuma, o bloco some. */
  function fatosHtml() {
    const lista=timeline().filter(minha).slice(0,5);
    if(!lista.length)return '';
    estudo.vistos=new Set();
    try{return '<header><h2>Notícias dos seus ativos</h2><span class="ui-badge">'+lista.length+' de '+timeline().length+' notícias</span></header>'+
      lista.map(e=>'<article class="i833-fato">'+tag(oficial(e)?'fato':'publicada')+sentTag(e)+(minha(e)?'<span class="i838-meu">Seu ativo</span> ':'')+'<b>'+escape(tit(e))+'</b><div class="mut sm">'+when(e.ultimaAtualizacao)+' · '+escape((e.fontes||[]).at(-1)?.nome||'Fonte')+'</div>'+estudo(e)+'</article>').join('');}finally{estudo.vistos=null;}
  }
  function analogiaHtml() {
    const a=state.analogia;
    if(!a||!a.hoje)return '';
    const nomes={spx:'S&P 500',ndx:'Nasdaq',ibov:'Ibovespa',ouro:'Ouro',btc:'Bitcoin',petroleo:'Petróleo'};
    const pct=v=>v==null?'—':(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    const cor=v=>v==null?'':v>=0?' class="ui-g"':' class="ui-r"';
    const hoje=Object.entries(a.hoje).map(([k,v])=>'<span>'+escape(nomes[k]||k)+' <b'+cor(v)+'>'+pct(v)+'</b></span>').join('');
    const u=a.ultima;
    return '<header><h2>'+escape(a.titulo||'Movimento do dia')+'</h2><span class="ui-badge">'+escape(a.padrao||'')+'</span></header>'+
      '<div class="i833-hoje">'+hoje+'</div>'+
      (u?'<p class="sm"><b>Última vez parecida: '+escape(new Date(u.data+'T12:00:00Z').toLocaleDateString('pt-BR'))+'</b> ('+escape(u.diasAtras)+' pregões atrás). '+
        'Naquele dia: '+Object.entries(u.dia||{}).map(([k,v])=>escape(nomes[k]||k)+' '+pct(v)).join(' · ')+'.</p>'+
        '<p class="sm">Nos 5 pregões seguintes: S&amp;P '+pct(u.depois5?.spx)+' · Ibovespa '+pct(u.depois5?.ibov)+'. '+escape(a.vezes||0)+' dia(s) parecido(s) desde '+escape(a.desde||'')+'.</p>'
        :'<p class="mut sm">Nenhum dia parecido nos últimos anos de histórico.</p>')+
      '<p class="mut sm">Comparação direcional sobre o histórico diário.</p>';
  }

  /* v886/v888: Paridade de ADRs (cesta de ADRs + USD/BRL) comparada ao fechamento B3 real, com PETR4 e WIN teórico. */
  const ADR_REGRAS=[
    {s:'PBR',tk:'PETR4',on:'PETR3',razao:2,peso:12.0},
    {s:'VALE',tk:'VALE3',razao:1,peso:11.5},
    {s:'ITUB',tk:'ITUB4',razao:1,peso:7.5},
    {s:'BBD',tk:'BBDC4',razao:1,peso:3.5},
    {s:'ABEV',tk:'ABEV3',razao:1,peso:2.8},
    {s:'GGB',tk:'GGBR4',razao:1,peso:1.3}
  ];
  function cotacaoApp(tk){
    const k=String(tk||'').toUpperCase();
    if(w.DiarioMarketData?.has(k))return w.DiarioMarketData.get(k);
    try{
      if(typeof CQ!=='undefined'&&CQ){
        const p=CQ.pf&&CQ.pf[k];
        if(p&&Number(p.px)>0)return {px:Number(p.px),d1:p.d1==null||p.d1===''?null:Number(p.d1),fonte:'B3'};
        for(const g of Object.values(CQ.d||{})){
          for(const r of (g?.itens||[])){
            const sym=String(r?.ticker||r?.c||r?.s||'').toUpperCase().replace(/^.*:/,'');
            if(sym===k&&Number(r?.px)>0)return {px:Number(r.px),d1:r.d1==null||r.d1===''?null:Number(r.d1),fonte:'Mercado'};
          }
        }
      }
    }catch(_){}
    try{
      if(typeof LV!=='undefined'&&LV?.px&&LV.px[k]?.ult>0)return {px:Number(LV.px[k].ult),d1:null,fonte:'B3'};
    }catch(_){}
    try{
      const av=w.DiarioAnalisesPlus?.avaliarAtivo?.(k);
      if(av&&Number(av.preco)>0)return {px:Number(av.preco),d1:null,fonte:'B3'};
    }catch(_){}
    return null;
  }
  function paridadeAdrsHtml(){
    const m=state.mercado;if(!m||!Array.isArray(m.adrs)||!m.adrs.length)return '';
    const itens=(m.mercados?.grupos||[]).flatMap(g=>g.itens||[]);
    const fxApp=cotacaoApp('USDBRL');
    const fxObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('BRL=X'):itens.find(i=>/USD\/?BRL/i.test(String(i.n||'')));
    const ewzObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('EWZ'):itens.find(i=>/^EWZ\b/i.test(String(i.n||'')));
    const fx=Number(fxApp?.px||fxObj?.px),fxRaw=fxApp?.d1!=null&&Number.isFinite(fxApp.d1)?fxApp.d1:fxObj?.d1;
    if(!Number.isFinite(fx)||fx<=0)return '';
    const fxPct=fxRaw!=null&&fxRaw!==''&&Number.isFinite(Number(fxRaw))?Number(fxRaw):null;
    const pct=v=>(v>=0?'+':'')+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    const brl=v=>'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
    const ibovRef=cotacaoApp('IBOV');
    const winRef=cotacaoApp('WIN')||cotacaoApp('WINFUT')||cotacaoApp('WIN1!');
    let somaPond=0,somaPeso=0,comB3=0;
    const linhas=[];
    for(const reg of ADR_REGRAS){
      const a=m.adrs.find(x=>String(x.s||'').toUpperCase()===reg.s);
      if(!a||!Number.isFinite(Number(a.px))||Number(a.px)<=0)continue;
      const pxUsd=Number(a.px),chpUsd=a.chp!=null&&a.chp!==''&&Number.isFinite(Number(a.chp))?Number(a.chp):null;
      const teoricoBase=(pxUsd/reg.razao)*fx;
      const b3Ref=cotacaoApp(reg.tk);
      const fechB3=b3Ref&&b3Ref.px>0?b3Ref.px:null;
      let teorico=teoricoBase,gapPct=null;
      if(reg.on){
        const onRef=cotacaoApp(reg.on);
        if(fechB3&&onRef&&onRef.px>0){
          teorico=teoricoBase*(fechB3/onRef.px);
          gapPct=((teoricoBase/onRef.px)-1)*100;
        }
      }
      if(gapPct==null)gapPct=fechB3?((teorico/fechB3)-1)*100:chpUsd!==null&&fxPct!==null?((1+chpUsd/100)*(1+fxPct/100)-1)*100:null;
      if(!Number.isFinite(gapPct))continue;
      if(fechB3)comB3++;
      somaPond+=gapPct*reg.peso;somaPeso+=reg.peso;
      linhas.push({tk:reg.tk,adr:reg.s,razao:reg.razao,pxUsd,fechB3,teorico,gapPct});
    }
    if(!linhas.length)return '';
    const ibovVar=somaPeso>0?somaPond/somaPeso:0;
    const ibovPts=ibovRef&&ibovRef.px>0?Math.round(ibovRef.px*(1+ibovVar/100)):null;
    const winPts=winRef&&winRef.px>0?Math.round((winRef.px*(1+ibovVar/100))/5)*5:null;
    const ewzBrl=ewzObj&&ewzObj.d1!=null&&ewzObj.d1!==''&&fxPct!==null&&Number.isFinite(Number(ewzObj.d1))?((1+Number(ewzObj.d1)/100)*(1+fxPct/100)-1)*100:null;
    const cor=v=>v>0.15?'ui-g':v<-0.15?'ui-r':'';
    const trs=linhas.map(l=>'<tr><td style="padding:4px 6px"><b>'+l.tk+'</b> <span class="mut">('+l.adr+(l.razao>1?' ÷'+l.razao:'')+')</span></td><td style="padding:4px 6px;text-align:right">'+(l.fechB3?brl(l.fechB3):'—')+'</td><td style="padding:4px 6px;text-align:right"><b>'+brl(l.teorico)+'</b></td><td style="padding:4px 6px;text-align:right"><b class="'+cor(l.gapPct)+'">'+pct(l.gapPct)+'</b></td></tr>').join('');
    return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.24);background:rgba(201,166,107,.05)">'+
      '<p class="sm" style="margin:0"><b>Ibovespa teórico (Cesta de ADRs):</b> '+(ibovPts?'<b>'+ibovPts.toLocaleString('pt-BR')+' pts</b> ':'')+'<b class="'+cor(ibovVar)+'">'+pct(ibovVar)+'</b>'+
      (winPts?' · <b>WIN teórico:</b> <b>'+winPts.toLocaleString('pt-BR')+' pts</b>':'')+
      (ewzBrl!=null?' · <b>EWZ em R$:</b> <b class="'+cor(ewzBrl)+'">'+pct(ewzBrl)+'</b>':'')+
      ' · Dólar: <b>'+brl(fx)+'</b></p>'+
      '<details style="margin-top:6px"><summary class="sm" style="cursor:pointer;color:var(--accent,var(--gf-amb-tx,#C9A66B))">Ver preço teórico das ações (Paridade de ADRs · '+linhas.length+' ativos)</summary>'+
      '<div style="overflow-x:auto;margin-top:6px"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="border-bottom:1px solid rgba(255,255,255,.1)"><th style="text-align:left;padding:4px 6px">Ação (ADR)</th><th style="text-align:right;padding:4px 6px">Fech. B3</th><th style="text-align:right;padding:4px 6px">Teórico</th><th style="text-align:right;padding:4px 6px">Gap</th></tr></thead><tbody>'+trs+'</tbody></table></div>'+
      '<p class="mut sm" style="margin:6px 0 0">Cálculo: <b>(ADR em US$ ÷ equivalência) × USD/BRL</b> vs fechamento B3 ('+(comB3?'fechamento oficial':'variação ADR+dólar')+'). PETR4 ajustada pelo spread PETR4/PETR3 sobre PBR.</p></details></div>';
  }
  /* v1805: o % de hoje dos pares vem da mesma leitura do ticker (DiarioMarketData), nunca do candle diário do servidor,
     que chegava com o fechamento de ontem. Sem as duas cotações vivas o par não aparece; a regra de "quebrou" é a do servidor. */
  const PAR_ATIVOS={'petr-oleo':['PETR4','CL=F'],'vale-minerio':['VALE3','TIO=F'],'ibov-ewz':['^BVSP','EWZ'],'dolar-dxy':['BRL=X','DX-Y.NYB']};
  function paresVivos(pares){
    const md=w.DiarioMarketData;
    return (Array.isArray(pares)?pares:[]).map(p=>{
      const ks=p&&PAR_ATIVOS[p.id];if(!ks||!md)return null;
      const qa=md.get(ks[0]),qb=md.get(ks[1]);
      const da=qa&&qa.d1!=null&&Number.isFinite(Number(qa.d1))?Number(qa.d1):null,db=qb&&qb.d1!=null&&Number.isFinite(Number(qb.d1))?Number(qb.d1):null;
      if(da==null||db==null)return null;
      const c=Number(p.correlacao60);
      const quebrou=Number.isFinite(c)&&c>=.3&&Math.abs(da)>=1&&Math.abs(db)>=1&&Math.sign(da)!==Math.sign(db);
      return {...p,hojeA:Math.round(da*100)/100,hojeB:Math.round(db*100)/100,quebrou};
    }).filter(Boolean);
  }
  /* v835: sinais entre mercados — expectativa de abertura do Ibovespa (B3) e pares que se separaram hoje. */
  function sinaisHtml() {
    const x=state.extras;
    const pct=v=>v==null?'—':(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    const c=w.DiarioSessoes?.context(),b3=c?.b3?.state||w.DiarioSessoes?.session('B3')?.state;
    const gapTitulo=c?.mode==='cripto_macro'||c?.mode==='b3_fechada'?'Expectativa de abertura da B3 na próxima sessão':'Expectativa de abertura do Ibovespa (B3)';
    const paridade=b3!=='regular'?paridadeAdrsHtml():'';
    const gap=(x?.gap||paridade)&&b3!=='regular'?'<div class="i835-bloco"><b>'+gapTitulo+'</b>'+(x?.gap?'<p class="sm">'+escape(x.gap.texto)+'</p>':'')+paridade+'</div>':'';
    const q=paresVivos(x?.pares).filter(p=>p.quebrou);
    const pares=q.length?'<div class="i835-bloco"><b>Correlação quebrada hoje</b>'+q.map(p=>'<p class="sm"><b>'+escape(p.a)+' '+pct(p.hojeA)+'</b> × <b>'+escape(p.b)+' '+pct(p.hojeB)+'</b> — costumam andar juntos (correlação de 60 dias '+escape(String(p.correlacao60).replace('.',','))+'). '+escape(p.porque)+'</p>').join('')+'</div>':'';
    if(!gap&&!pares)return '';
    return '<header><h2>Sinais entre mercados</h2><span class="ui-badge">Referência externa</span></header>'+gap+pares+'<p class="mut sm">Leitura automática de dados públicos; não é recomendação.</p>';
  }
  function chaveEvento(t){return String(t||'').toLowerCase().replace(/\(.*?\)/g,'').replace(/\b(nov|dez|jan|fev|mar|abr|mai|jun|jul|ago|set|out)\.?\s*\d{4}\b/g,'').replace(/[^a-z0-9à-ú ]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);}
  /* v835: eventos fortes da semana com a reação do Ibovespa nas vezes anteriores (o histórico cresce a cada dia). */
  function reacoesHtml() {
    let ag=null;try{ag=JSON.parse(localStorage.getItem('diario-agenda')||'null');}catch(_){}
    const v=ag&&(ag.v||ag),evs=[];[0,1].forEach(k=>{const e=v&&v[k]&&v[k].eventos;if(Array.isArray(e))evs.push(...e);});
    const agora=Date.now(),rx=state.extras?.reacoes||{};
    const prox=evs.filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&Date.parse(e.em)>agora-36e5).sort((a,b)=>Date.parse(a.em)-Date.parse(b.em)).slice(0,6);
    if(!prox.length)return '';
    const pct=v=>(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    /* v1805: o número é a variação do Ibovespa no DIA do evento. Eventos que saem no mesmo dia (Payroll e
       desemprego, JOLTS e ISM) têm o mesmo histórico: viram uma linha só, em vez de parecer um número por evento. */
    const grupos=[];
    prox.forEach(e=>{
      const h=rx[chaveEvento(e.t)]||[],k=h.length?h.slice(0,6).map(x=>x.data+':'+x.ibov).join('|'):'';
      const dia=new Date(Date.parse(e.em)).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const g=k&&grupos.find(x=>x.k===k&&x.dia===dia);
      if(g){if(!g.nomes.includes(e.t))g.nomes.push(e.t);}else grupos.push({k,dia,e,h,nomes:[e.t]});
    });
    return '<div class="i835-bloco"><b>Como o Ibovespa reagiu nas vezes anteriores</b>'+grupos.map(({e,h,nomes})=>{
      return '<p class="sm"><span class="n">'+escape(new Date(Date.parse(e.em)).toLocaleString('pt-BR',{weekday:'short',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}))+'</span> · '+escape(nomes.join(' + '))+' — '+
        (h.length?h.slice(0,6).map(x=>'<b class="'+(x.ibov>=0?'ui-g':'ui-r')+'"'+(x.data?' title="'+escape(String(x.data).split('-').reverse().join('/'))+'"':'')+'>'+pct(x.ibov)+'</b>').join(' '):'<span class="mut">histórico começa a ser gravado a partir deste evento</span>')+'</p>';
    }).join('')+'<p class="mut sm">Variação do Ibovespa no dia de cada divulgação anterior (a mais recente primeiro). Eventos do mesmo dia dividem o mesmo número.</p></div>';
  }
  /* v835: por que o ativo mexeu — notícias ligadas, motivo do setor e o par de referência. */
  function porQue(tk) {
    tk=String(tk||'').toUpperCase();if(!tk)return '';
    const evs=timeline().filter(e=>ligar(e).some(l=>l.tk===tk)||String(e.titulo||'').toUpperCase().includes(tk)).slice(0,3);
    const regra=LIGA.find(r=>r[1]===tk);
    const par=paresVivos(state.extras?.pares).find(p=>p.a===tk);
    const pct=v=>v==null?'—':(v>0?'+':'')+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
    if(!evs.length&&!regra&&!par)return '<p class="mut sm">Sem notícia ligada a '+escape(tk)+' nas fontes carregadas.</p>';
    return (regra?'<p class="sm"><b>O que costuma mexer:</b> '+escape(regra[2])+'</p>':'')+
      (par?'<p class="sm"><b>Hoje:</b> '+escape(par.a)+' '+pct(par.hojeA)+' × '+escape(par.b)+' '+pct(par.hojeB)+(par.quebrou?' — separou do par.':' — andando junto com o par.')+'</p>':'')+
      (evs.length?'<p class="sm"><b>Notícias ligadas:</b></p><ul class="i835-nts">'+evs.map(e=>'<li>'+escape(tit(e))+' <span class="mut">'+when(e.ultimaAtualizacao)+'</span></li>').join('')+'</ul>':'');
  }
  /* v838: pontos para amanhã — montados sozinhos no pós-mercado a partir dos registros do dia e da agenda;
     ficam no aparelho e aparecem no Início até a abertura da próxima sessão. Sem Supabase. */
  const PONTOS_KEY='dt-pontos-amanha-v1';
  function pontosDoDia(hoje, proxima) {
    if(typeof S==='undefined'||!S)return null;
    const trades=tradesTodos().filter(t=>String(t.dtx||t.dt||'').slice(0,10)===hoje);
    const pts=[];
    let saldo=null,limite=null;
    try{if(typeof dayPL==='function'&&typeof dayFech==='function')saldo=dayPL(dayFech(hoje));if(typeof limPerda==='function')limite=limPerda((S.days||{})[hoje]||{});}catch(_){}
    const pl=trades.map(t=>{try{return typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){return null;}}).filter(number);
    const ganhos=pl.filter(x=>x>0).length,perdas=pl.filter(x=>x<0).length;
    if(trades.length)pts.push('No dia: '+trades.length+' trade(s), '+ganhos+' com ganho e '+perdas+' com perda'+(number(saldo)?' · resultado '+saldo.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'')+'.');
    else pts.push('Dia sem trades registrados.');
    if(number(limite)&&limite>0&&number(saldo)&&saldo<=-0.8*limite)pts.push('O dia usou '+Math.round(-saldo/limite*100)+'% do limite de perda: amanhã comece com a mão menor.');
    let seq=0;for(let i=pl.length-1;i>=0&&pl[i]<0;i--)seq++;
    if(seq>=2)pts.push('O dia terminou com '+seq+' perdas seguidas: rever o que mudou nesses trades antes de operar.');
    const semStop=trades.filter(t=>!(Number(t.stop)>0)).length;
    if(semStop)pts.push(semStop+' trade(s) sem stop registrado: definir o stop antes da entrada.');
    const maxT=Number((S.days||{})[hoje]?.maxT);
    if(maxT>0&&trades.length>maxT)pts.push('Passou do máximo de '+maxT+' trades do dia.');
    const evs=(state.agenda?.eventos||[]).filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===proxima)
      .slice(0,3).map(e=>new Date(e.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})+' '+String(e.t||'').slice(0,60));
    if(evs.length)pts.push('Agenda forte em '+br(proxima)+': '+evs.join(' · ')+'.');
    return {de:hoje,para:proxima,pontos:pts.slice(0,5),em:new Date().toISOString()};
  }
  function pontosHtml() {
    const c=w.DiarioSessoes?.context();if(!c)return '';
    const fase=w.DiarioSessaoVisual?.manual?.()||c.phase,hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    let p=null;try{p=JSON.parse(localStorage.getItem(PONTOS_KEY)||'null');}catch(_){}
    if(fase==='post'&&c.mode!=='b3_fechada'&&c.b3?.nextDate){
      const novo=pontosDoDia(hoje,c.b3.nextDate);
      if(novo&&JSON.stringify(novo.pontos)!==JSON.stringify(p?.pontos)){p=novo;try{localStorage.setItem(PONTOS_KEY,JSON.stringify(p));}catch(_){}}
    }
    if(!p||!Array.isArray(p.pontos)||!p.pontos.length)return '';
    const vale=(fase==='post'&&p.de===hoje)||((fase==='pre'||c.mode==='b3_fechada')&&p.para>=hoje&&p.de<hoje);
    if(!vale)return '';
    return '<header><h2>'+(p.de===hoje?'Pontos para amanhã':'Pontos de '+escape(br(p.de))+' para hoje')+'</h2><span class="ui-badge">automático</span></header>'+
      '<ul class="i838-pontos">'+p.pontos.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>'+
      '<p class="mut sm">Montado dos seus registros no aparelho e da agenda pública. Não é recomendação.</p>';
  }
  function cardsInicio(app) {
    const home=app.querySelector('.v829-home');if(!home)return;
    const main=home.querySelector('.v829-split>.ui-main');
    const aside=home.querySelector('.v829-split>.ui-aside');
    if(!main)return;
    /* Bloco de Mercado: Sinais/Paridade ADRs logo após EUA/ADRs (antes de Movimentos fortes) */
    const mktAnchor=main.querySelector('.v827-eua')||main.querySelector('.v4-iacard');
    let si=home.querySelector('#i835-sinais');const sh=sinaisHtml();
    if(sh){if(!si){si=document.createElement('section');si.id='i835-sinais';si.className='ui-card i833-card';(mktAnchor?mktAnchor.after(si):main.append(si));}if(si.innerHTML!==sh)si.innerHTML=sh;}else si?.remove();
    /* v1269 — Confluência nos seus ativos (carteira + futuros operados): mesmo cálculo da ficha, cache de 6 h no aparelho. */
    const CI=w.DiarioConfluenciaInicio;
    if(CI){
      let cf=home.querySelector('#i1269-conf');const ch=CI.html();
      if(ch){if(!cf){cf=document.createElement('section');cf.id='i1269-conf';cf.className='ui-card i833-card';(si||mktAnchor)?(si||mktAnchor).after(cf):main.prepend(cf);}if(cf.innerHTML!==ch)cf.innerHTML=ch;}else cf?.remove();
      CI.atualizar(()=>{if(state.route==='home'){const a=document.getElementById('app');if(a)cardsInicio(a);}});
    }
    /* Bloco de Notícias: Fatos priorizados sempre DEPOIS dos blocos de mercado/movimentos */
    const newsAnchor=main.querySelector('#v520-fa')||main.querySelector('#v519-ins')||main.querySelector('#v518-mov')||si||mktAnchor;
    let f=home.querySelector('#i833-fatos');const fh=fatosHtml();
    if(fh){if(!f){f=document.createElement('section');f.id='i833-fatos';f.className='ui-card i833-card';(newsAnchor?newsAnchor.after(f):main.append(f));}
      if(f.innerHTML!==fh)f.innerHTML=fh;
      traduzirTitulos(timeline().slice(0,40),()=>{const h=fatosHtml();if(f.isConnected&&h&&f.innerHTML!==h)f.innerHTML=h;});
    }else f?.remove();
    /* Bloco Complementar (menor prioridade): Pontos e Analogia recolhidos embaixo/lateral */
    const extraHost=aside||main;
    let po=home.querySelector('#i838-pontos');const ph=pontosHtml();
    if(ph){
      if(!po){po=document.createElement('details');po.id='i838-pontos';po.className='ui-card i833-card';extraHost.append(po);}
      const wrap='<summary style="cursor:pointer;font-weight:700;font-size:14px">Pontos de atenção da abertura <span class="mut sm" style="font-weight:400">· toque para abrir</span></summary><div style="margin-top:8px">'+ph+'</div>';
      if(po.innerHTML!==wrap)po.innerHTML=wrap;
    }else po?.remove();
    let an=home.querySelector('#i833-analogia');const ah=analogiaHtml();
    if(ah){
      if(!an){an=document.createElement('details');an.id='i833-analogia';an.className='ui-card i833-card';extraHost.append(an);}
      const wrap='<summary style="cursor:pointer;font-weight:700;font-size:14px">Analogia histórica do pregão <span class="mut sm" style="font-weight:400">· toque para abrir</span></summary><div style="margin-top:8px">'+ah+'</div>';
      if(an.innerHTML!==wrap)an.innerHTML=wrap;
    }else an?.remove();
  }
  function riscoTerminal() {
    if(typeof S==='undefined'||!S)return '<p class="mut sm">Diário não carregado para esta sessão.</p>';
    const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const trades=tradesTodos().filter(t=>String(t.dtx||t.dt||'').slice(0,10)===hoje);
    let saldo=null,limite=null;
    try {
      if(typeof dayPL==='function'&&typeof dayFech==='function')saldo=dayPL(dayFech(hoje));
      if(typeof limPerda==='function')limite=limPerda((S.days||{})[hoje]||{});
    }catch(_){}
    const fechados=trades.filter(t=>typeof isOpen==='function'?!isOpen(t):t.exit!=null);
    const resultados=fechados.slice().sort((a,b)=>String(a.dtx||a.dt).localeCompare(String(b.dtx||b.dt)))
      .map(t=>{try{return typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){return null;}})
      .filter(number);
    let losses=0;
    for(let i=resultados.length-1;i>=0&&resultados[i]<0;i--)losses++;
    const semStop=(S.trades||[]).filter(t=>{
      try{return typeof isOpen==='function'&&isOpen(t) && !(Number(t.stop)>0);}catch(_){return false;}
    });
    const avisos=[];
    if(number(limite)&&limite>0&&number(saldo)){
      if(saldo<=-limite)avisos.push('Limite diário cadastrado atingido. Não iniciar novas operações.');
      else if(saldo<=-0.8*limite)avisos.push('Consumo de 80% ou mais do limite de perda diário.');
    }
    if(losses>=3)avisos.push('Sequência de '+losses+' perdas encerradas: revisar tamanho da próxima posição.');
    if(semStop.length)avisos.push(semStop.length+' operação(ões) sinalizada(s) como aberta(s) sem stop válido.');
    const maxT=Number((S.days||{})[hoje]?.maxT);
    if(maxT>0&&trades.length>=maxT)avisos.push('Quantidade máxima de trades do dia registrada ('+maxT+').');
    return '<div class="sm">Perda/ganho do dia (registros locais): <b>'+ (number(saldo)?'R$ '+format(saldo):'indisponível')+'</b>'+
      (limite>0?' · limite de perda: R$ '+format(limite):' · limite não configurado')+
      ' · n = '+fechados.length+' trade(s) encerrado(s)</div>'+
      (avisos.length?avisos.map(x=>'<div class="warn" style="margin:5px 0">'+escape(x)+'</div>').join(''):
      '<p class="mut sm">Sem violação detectada nos registros carregados. Confirme o estado real da conta e do Profit.</p>')+
      '<p class="mut sm">Somente leitura. Não envia ordens, não modifica trades ou limites.</p>';
  }
  function contextoSessao(c) {
    if(!c)return '';
    const status=x=>({regular:'negociação regular',pre:'pré-mercado',post:'encerrado',fechado:'fechado',leilao:'leilão',desconhecido:'não verificado'}[x]||x);
    const date=x=>x?String(x).split('-').reverse().join('/'):'a confirmar';
    const names={fechamento:'fechamento',fato_relevante:'fatos relevantes',adr:'ADRs',commodities:'commodities',proxima_sessao:'próxima sessão',cripto:'cripto',macro:'macro',agenda:'agenda',ewz:'EWZ',eua:'EUA',futuros:'futuros',juros:'juros',balancos:'balanços',opcoes:'opções',urgente:'notícias urgentes',b3:'B3',cambio:'câmbio'};
    const label={pre:'Preparação da abertura',pregao:'Pregão brasileiro',pos:'Fechamento e próxima sessão',b3_fechada:'B3 fechada · referências internacionais',cripto_macro:'Fim de semana · cripto & macro'}[c.mode];
    const f=w.DiarioInterpretacao?.flow(state.fluxo?.linhas||[]);
    const latest=f?.last;
    let html='<p><b>'+escape(label||'Sessão não verificada')+'</b> · ações B3: '+escape(status(c.b3.state))+' · WIN: '+escape(status(c.win.state))+' · WDO: '+escape(status(c.wdo.state))+' · EUA: '+escape(status(c.us.state))+'</p>'+
      '<p class="mut sm">Próxima sessão B3: '+escape(date(c.b3.nextDate))+' · última referência B3: '+escape(date(c.anchorDate))+'. Acompanhar: '+escape(c.priorities.slice(0,4).map(x=>names[x]||x).join(', '))+'.</p>';
    if(c.warning)html+='<p class="warn">'+escape(c.warning)+'</p>';
    html+='<p class="mut sm">Cotações sem horário de negócio não comprovam negociação atual. Variações diárias não medem a mudança acumulada desde o fechamento B3.</p>';
    if(state.eventos?.desatualizado)html+='<p class="warn">Coleta de notícias atrasada ou offline; confira a publicação em cada fonte.</p>';
    if(latest)html+='<p>'+tag('observado')+'<b>Fluxo estrangeiro · '+escape(br(latest.d))+'</b> · '+escape(state.fluxo?.fonte||'fonte não identificada')+' · diário defasado. '+escape(f.text)+' Acumulado da amostra do mês: '+format(f.monthObserved)+' milhões de reais.</p>';
    try{const ib=typeof FE!=='undefined'&&FE.ibov;const dv=latest&&ib&&w.DiarioInterpretacao?.flowDivergence?.(state.fluxo?.linhas||[],ib.closes,'BOVA11');
      if(dv&&dv.classification!=='amostra_insuficiente')html+='<p>'+tag('interpretacao')+'<b>Fluxo × Ibovespa</b> (BOVA11, mesmas datas). '+escape(dv.text)+'</p>';}catch(_){}
    if(!latest)html+='<p class="mut sm">'+tag('indisponivel')+'Fluxo estrangeiro sem snapshot público disponível; consulte a área existente em Mercado.</p>';
    try {
      if(typeof SNT!=='undefined'&&SNT.v)for(const key of ['b3','eua','cripto']){
        const v=SNT.v[key];if(!v)continue;
        const method=key+':'+String(v.metodo||v.fonte||'metodologia existente');
        const history=(v.hist||[]).map(x=>({date:x.d||x.data,value:x.v,method}));
        if(number(v.ontem)&&v.data)history.push({date:w.DiarioSessoes.shift(v.data,-1),value:v.ontem,method});
        const reading=w.DiarioInterpretacao?.sentiment({date:v.data,value:v.valor},history,method);
        if(reading)html+='<p>'+tag('observado')+'<b>Sentimento '+escape(key.toUpperCase())+' · '+reading.value+'</b> · '+escape(br(reading.date))+' · Δ diário '+format(reading.daily)+' · Δ semanal '+format(reading.weekly)+'. '+escape(reading.text)+' '+escape(reading.accelText||'')+'</p>';
      }
    }catch(_){}
    const dates=[];
    try {if(typeof AG!=='undefined')for(const group of Object.values(AG.v||{}))for(const e of group.eventos||[]){const at=e.em||e.d||e.data;if(at&&String(at).slice(0,10)>=c.b3.date&&e.imp===1)dates.push(String(e.t||e.nome||e.titulo||'Evento econômico')+' · '+br(at));}}catch(_){}
    try {if(typeof BAL!=='undefined')for(const e of BAL.v?.proximos||[])if(e.d>=c.b3.date&&e.d<=(c.b3.nextDate||c.b3.date))dates.push(e.tk+' · balanço '+br(e.d)+' · '+(e.conf==='cvm'?'documento CVM':'data prevista, conferir publicação'));}catch(_){}
    try {for(const e of w.VencB3?.entre(c.b3.date,c.b3.nextDate||c.b3.date)||[])dates.push(e.t+' · '+br(e.d)+' (não implica direção de preço)');}catch(_){}
    if(dates.length)html+='<p><b>Acompanhar na agenda existente:</b> '+dates.slice(0,4).map(escape).join(' · ')+'</p>';
    const events=w.DiarioInterpretacao?.prioritize(timeline(),c)||[];
    for(const e of events.slice(0,3)){
      const scenario=w.DiarioInterpretacao?.adrScenario(e,state.mercado?.adrs||[],c);
      if(scenario)html+='<p>'+tag('cenario')+'<b>'+escape(scenario.ticker+' ↔ '+scenario.symbol)+'</b> · '+when(e.ultimaAtualizacao)+'. '+escape(scenario.text)+' '+escape(scenario.scenario)+' '+escape(scenario.note)+'</p>';
    }
    if(state.memoria?.anchorDate===c.anchorDate)html+='<p class="mut sm">Memória desde a sessão '+escape(br(c.anchorDate))+': '+state.memoria.eventos.length+' evento(s) preservado(s). '+escape(state.memoria.note)+'</p>';
    return html;
  }
  /* v884: Revisão Pós-Pregão da Áurea (lê trades locais dos últimos 14 dias e cruza com os livros do Cérebro). */
  function analiseTradesRecentes(){
    if(typeof S==='undefined'||!S||!Array.isArray(S.trades))return null;
    const lim=new Date(Date.now()-14*86400000).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const list=tradesTodos().filter(t=>String(t.dtx||t.dt||'').slice(0,10)>=lim&&(typeof isOpen==='function'?!isOpen(t):t.exit!=null));
    if(!list.length)return null;
    let mN=0,mW=0,tN=0,tW=0,semStop=0,totPL=0;
    const porAtivo={};
    for(const t of list){
      let pl=null;try{pl=typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){}
      if(!number(pl))continue;
      totPL+=pl;
      if(!(Number(t.stop)>0))semStop++;
      const h=Number(String(t.hr||t.h||String(t.dt||'').slice(11,13)||'').slice(0,2));
      if(Number.isFinite(h)&&h>0){if(h<12){mN++;if(pl>0)mW++;}else{tN++;if(pl>0)tW++;}}
      const tk=String(t.ativo||t.tk||'Outro').toUpperCase();
      porAtivo[tk]=(porAtivo[tk]||0)+pl;
    }
    const rank=Object.entries(porAtivo).sort((a,b)=>b[1]-a[1]);
    return {n:list.length,totPL,mN,mTaxa:mN?Math.round(mW/mN*100):null,tN,tTaxa:tN?Math.round(tW/tN*100):null,semStop,melhor:rank[0]||null,pior:rank.length>1?rank[rank.length-1]:null};
  }
  function ultimosRegistrosDia(){
    if(typeof S==='undefined'||!S||!Array.isArray(S.trades))return '';
    const rec=tradesTodos().slice().sort((a,b)=>String(b.dtx||b.dt||'').localeCompare(String(a.dtx||a.dt||''))).slice(0,4);
    if(!rec.length)return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.08)"><p style="margin:0"><b>Últimos registros</b></p><p class="mut sm" style="margin:4px 0 0">Nenhum trade registrado ainda. Toque no + em Operações para registrar o primeiro.</p></div>';
    const rows=rec.map(t=>{
      let pl=null;try{pl=typeof cBRL==='function'?cBRL(t)?.pl:null;}catch(_){}
      const tk=String(t.ativo||t.tk||'—').toUpperCase(),dt=br(String(t.dtx||t.dt||'').slice(0,10));
      const plTxt=number(pl)?'<b class="'+(pl>=0?'ui-g':'ui-r')+'">'+(pl>=0?'+':'')+pl.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+'</b>':'<span class="mut">em aberto</span>';
      return '<li style="display:flex;justify-content:space-between;gap:8px;padding:3px 0"><span><b>'+escape(tk)+'</b> <span class="mut sm">'+escape(dt)+'</span></span>'+plTxt+'</li>';
    }).join('');
    return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.08)"><p style="margin:0 0 4px"><b>Últimos registros</b></p><ul style="list-style:none;margin:0;padding:0;font-size:12.5px">'+rows+'</ul></div>';
  }
  /* v896: Semáforo 'Posso operar agora?' — cruza Escala de Turno, stops do dia, horário histórico e agenda 30 min. */
  function semaforoOperarHtml(){
    try{
      const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const horaAtual=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',hour12:false}).format(new Date()));
      let nv='g',titulo='🟢 Liberado · mão normal',motivos=[];
      const sobe=(x)=>{if(x==='r')nv='r';else if(x==='a'&&nv!=='r')nv='a';};
      // 1) Escala de turno
      if(typeof tcod==='function'){
        const tc=tcod(hoje);
        if(tc==='8'){sobe('r');motivos.push('Turno 8h–17h hoje: não operar no expediente.');}
        else if(tc==='0'){sobe('a');motivos.push('Saída da madrugada (turno 0): operar só descansado e com 50% da mão.');}
        else if(tc==='16'){motivos.push('Turno 16h–00h: janela limpa das 9h às 14h30.');}
        else if(tc==='F'){motivos.push('Folga na escala: dia livre.');}
      }
      // 2) Sequência de stops hoje
      const trs=typeof tradesTodos==='function'?tradesTodos():[];
      const trHoje=trs.filter(t=>String(t.dtx||t.dt||'').slice(0,10)===hoje&&t.status!=='aberta');
      let lossSeq=0;
      for(let i=trHoje.length-1;i>=0;i--){if(Number(trHoje[i].r||0)<0)lossSeq++;else break;}
      if(lossSeq>=2){sobe('r');motivos.push(lossSeq+' stops seguidos hoje: pare ou ative o checklist anti-tilt.');}
      else if(lossSeq===1){sobe('a');motivos.push('1 stop na última operação: respire e reduza a mão antes do próximo clique.');}
      // 3) Faixa horária histórica (últimos 90 trades)
      const faixa=h=>h<10?'9h–10h':h<12?'10h–12h':h<15?'12h–15h':'15h–18h';
      const fAtual=faixa(horaAtual);
      const naFaixa=trs.slice(-120).filter(t=>{const h=Number(String(t.hr||t.h||String(t.dt||'').slice(11,13)||'').slice(0,2));return Number.isFinite(h)&&faixa(h)===fAtual&&Number.isFinite(Number(t.r));});
      if(naFaixa.length>=5){
        const wins=naFaixa.filter(t=>Number(t.r)>0).length,tx=Math.round(wins/naFaixa.length*100);
        const sal=naFaixa.reduce((a,t)=>a+Number(t.r||0),0);
        if(sal<0&&tx<45){sobe('a');motivos.push('Faixa '+fAtual+': histórico negativo ('+tx+'% acerto em '+naFaixa.length+' trades) — mão menor.');}
        else motivos.push('Faixa '+fAtual+': '+tx+'% de acerto no seu histórico ('+naFaixa.length+' trades).');
      }
      // 4) Agenda alto impacto nos próximos 30 min
      const agoraMs=Date.now();
      const proxEv=(state.agenda?.eventos||[]).find(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&Math.abs(Date.parse(e.em)-agoraMs)<=30*60000);
      if(proxEv){sobe('a');motivos.push('Evento alto impacto em <30 min: ['+proxEv.p+'] '+String(proxEv.t||'').slice(0,42)+' — aguarde divulgação.');}
      if(nv==='r')titulo='🔴 Alerta de Proteção · Pare ou aguarde';
      else if(nv==='a')titulo='🟡 Atenção · Mão reduzida (50%)';
      const corB=nv==='r'?'rgba(239,68,68,.45)':nv==='a'?'rgba(201,166,107,.55)':'rgba(16,185,129,.4)';
      const bgB=nv==='r'?'rgba(239,68,68,.09)':nv==='a'?'rgba(201,166,107,.09)':'rgba(16,185,129,.07)';
      return '<details style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid '+corB+';background:'+bgB+'"'+(nv!=='g'?' open':'')+'>'+
        '<summary style="cursor:pointer;font-weight:700;font-size:13px">🚦 Posso operar agora? · '+titulo+'</summary>'+
        '<ul style="margin:6px 0 0;padding-left:18px;font-size:12px;line-height:1.5">'+(motivos.length?motivos.map(x=>'<li>'+escape(x)+'</li>').join(''):'<li>Sem restrições de turno, sequência ou agenda neste momento.</li>')+'</ul>'+
        (nv!=='g'?'<div style="margin-top:8px"><button type="button" class="btn s" data-aurea-antitilt="1">✦ Checklist Anti-Tilt com Munger</button></div>':'')+
        '</details>';
    }catch(_){return '';}
  }
  const PILULAS_CEREBRO=[
   ['Ray Dalio · Ciclos de Dívida','Quando o juro real supera o crescimento do PIB (r > g), a dívida cresce sozinha — proteja o poder de compra com diversificação entre classes descorrelacionadas.'],
   ['Jesse Livermore · Tape & Stop','Nunca faça preço médio para trás numa operação perdedora. O mercado nunca está errado; opiniões frequentemente estão.'],
   ['Charlie Munger · Inversão','Inverta sempre: em vez de perguntar como ganhar mais hoje, pergunte o que faria você devolver o lucro da semana — e elimine esse hábito primeiro.'],
   ['Benjamin Graham · Margem de Segurança','O preço que você paga determina o seu risco. Comprar um ótimo ativo caro demais transforma qualidade em especulação.'],
   ['Harry Markowitz · Portfólio','Diversificação real é o único almoço grátis: combine ativos que reagem de formas opostas a juros, dólar e inflação.'],
   ['Ray Dalio · All Weather','Não tente adivinhar o próximo choque geopolítico — construa uma carteira que sobreviva tanto à inflação alta quanto à desaceleração.'],
   ['Tim Ferriss · Fear-Setting','Antes de clicar, nomeie o pior cenário e o stop exato. Quem controla o tamanho da perda joga para o longo prazo.']
  ];
  function pilulaDia(){
   const d=Math.floor(Date.now()/86400000);
   return PILULAS_CEREBRO[d%PILULAS_CEREBRO.length];
  }
  function radarBalancosHtml(){
   const meus=meusAtivos();if(!meus.length)return '';
   const set=new Set(meus.map(x=>String(x).toUpperCase()));
   const hits=timeline().filter(e=>/balan[çc]o|resultado|lucro|trimestr|divulg/i.test(String(e.titulo||''))&&(e.relacoes?.diretos||[]).some(t=>set.has(String(t).toUpperCase()))).slice(0,3);
   if(!hits.length)return '';
   return '<div style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.45);background:rgba(201,166,107,.08);font-size:12.5px"><b>📆 Radar de Balanços (sua Carteira/Teses):</b><ul style="margin:4px 0 0;padding-left:16px">'+
    hits.map(e=>'<li>'+escape(String(e.titulo||'').slice(0,95))+'</li>').join('')+'</ul></div>';
  }
  const TAGS_HABITO=['✅ Segui o plano','✅ Stop respeitado','⚠️ Entrei adiantado','⚠️ Movi o stop','⚠️ Overtrading','⚠️ Operei cansado'];
  function getTagsMap(){try{return JSON.parse(localStorage.getItem('dt-tags-v924')||'{}')||{}}catch{return {}}}
  function raioxTraderHtml(){
   try{
    const trs=(typeof tradesTodos==='function'?tradesTodos():[]).filter(t=>t&&t.status!=='aberta');
    const comPl=trs.map(t=>{
     let pl=Number(t.r);
     if(!Number.isFinite(pl)){try{pl=Number(typeof cBRL==='function'?cBRL(t)?.pl:NaN)}catch(_){}}
     return {t,pl,id:String(t.id||t.dt||'')};
    }).filter(x=>Number.isFinite(x.pl));
    if(comPl.length<3)return '<details style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg)"><summary style="cursor:pointer;font-weight:700;font-size:13px">📊 Raio-X Estatístico, Risco de Ruína &amp; Card PNG</summary><p class="mut sm" style="margin:6px 0 0">Registre pelo menos 3 operações encerradas para liberar o Raio-X por horário, dia, turno, Expectativa Matemática e Card PNG.</p></details>';
    const rec=comPl.slice(-150);
    const wins=rec.filter(x=>x.pl>0),losses=rec.filter(x=>x.pl<0);
    const wr=wins.length/rec.length,avgW=wins.length?wins.reduce((a,x)=>a+x.pl,0)/wins.length:0,avgL=losses.length?Math.abs(losses.reduce((a,x)=>a+x.pl,0)/losses.length):0;
    const payoff=avgL>0?avgW/avgL:0,exp=wr*avgW-(1-wr)*avgL;
    const kelly=payoff>0?Math.max(0,Math.min(100,((wr-(1-wr)/payoff)*100)*0.25)):0;
    const fmtBRL=v=>(v>=0?'+':'−')+'R$ '+Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:0});
    const agrupa=(fn)=>{
     const m=new Map();
     rec.forEach(x=>{const k=fn(x.t);if(!k)return;const o=m.get(k)||{k,n:0,w:0,s:0};o.n++;if(x.pl>0)o.w++;o.s+=x.pl;m.set(k,o)});
     return [...m.values()].map(o=>'<tr><td><b>'+escape(o.k)+'</b></td><td>'+o.n+'</td><td>'+Math.round(o.w/o.n*100)+'%</td><td style="color:'+(o.s>=0?'#10B981':'#EF4444')+';font-weight:700">'+fmtBRL(o.s)+'</td></tr>').join('');
    };
    const faixaH=t=>{const h=Number(String(t.hr||t.h||String(t.dt||'').slice(11,13)||'').slice(0,2));return Number.isFinite(h)?(h<10?'9h–10h':h<12?'10h–12h':h<15?'12h–15h':'15h–18h'):''};
    const diaSem=t=>{const dt=String(t.dtx||t.dt||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(dt))return '';return ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][new Date(dt+'T12:00:00Z').getUTCDay()]};
    const turnoFn=t=>{const dt=String(t.dtx||t.dt||'').slice(0,10);if(!dt||typeof tcod!=='function')return '';const c=tcod(dt);return ({F:'Folga','16':'Turno 16h','0':'Pós-madrug. 0h','8':'Turno 8h'})[c]||''};
    const tbl=(tit,rows)=>rows?'<p class="sm" style="margin:8px 0 4px"><b>'+tit+'</b></p><table style="width:100%;font-size:12px;border-collapse:collapse"><thead><tr style="text-align:left;color:var(--mut)"><th>Faixa</th><th>Qtd</th><th>Acerto</th><th>Saldo</th></tr></thead><tbody>'+rows+'</tbody></table>':'';
    // Tags de hábitos + custo real dos erros
    const tmap=getTagsMap(),ult=comPl[comPl.length-1],ultTags=Array.isArray(tmap[ult.id])?tmap[ult.id]:[];
    const custoTag={};
    rec.forEach(x=>{(tmap[x.id]||[]).forEach(tg=>{custoTag[tg]=(custoTag[tg]||{n:0,s:0});custoTag[tg].n++;custoTag[tg].s+=x.pl})});
    const custoRows=Object.entries(custoTag).sort((a,b)=>a[1].s-b[1].s).map(([tg,o])=>'<li>'+escape(tg)+': <b>'+o.n+'x</b> · <b style="color:'+(o.s>=0?'#10B981':'#EF4444')+'">'+fmtBRL(o.s)+'</b></li>').join('');
    return '<details style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg)">'+
     '<summary style="cursor:pointer;font-weight:700;font-size:13px">📊 Raio-X Estatístico, Risco de Ruína &amp; Card PNG <small class="mut">('+rec.length+' trades)</small></summary>'+
     '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;margin:8px 0;font-size:12px">'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Acerto</small><b>'+Math.round(wr*100)+'%</b></div>'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Payoff</small><b>'+payoff.toFixed(2).replace('.',',')+'x</b></div>'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Expectativa/trade</small><b style="color:'+(exp>=0?'#10B981':'#EF4444')+'">'+fmtBRL(exp)+'</b></div>'+
      '<div style="padding:7px;border:1px solid var(--bd);border-radius:6px"><small class="mut" style="display:block">Risco ideal (¼ Kelly)</small><b>'+(kelly>0?kelly.toFixed(1).replace('.',',')+'%':'Conservador 0,5%')+'</b></div>'+
     '</div>'+
     '<p class="mut sm" style="margin:2px 0 8px">Risco de Ruína: com risco de 1% por trade, sua conta suporta <b>10 stops seguidos</b> até −10% e <b>20 stops</b> até −20%.</p>'+
     tbl('Por horário',agrupa(faixaH))+tbl('Por dia da semana',agrupa(diaSem))+tbl('Por turno da escala',agrupa(turnoFn))+
     '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--bd)">'+
      '<p class="sm" style="margin:0 0 6px"><b>🏷️ Pós-Trade em 10s (etiquetar último trade: '+escape(String(ult.t.ativo||ult.t.tk||'—').toUpperCase())+')</b></p>'+
      '<div style="display:flex;gap:5px;flex-wrap:wrap">'+TAGS_HABITO.map(tg=>'<button type="button" class="btn s" data-aurea-tag="'+escape(ult.id)+'|'+escape(tg)+'" style="'+(ultTags.includes(tg)?'border-color:#C9A66B;background:rgba(201,166,107,.18)':'')+'">'+escape(tg)+'</button>').join('')+'</div>'+
      (custoRows?'<p class="sm" style="margin:8px 0 3px"><b>Custo/ganho real por hábito:</b></p><ul style="margin:0;padding-left:16px;font-size:12px">'+custoRows+'</ul>':'')+
     '</div>'+
     '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn s" data-aurea-cardpng="1">📸 Gerar Card PNG (Modo Privacidade)</button></div>'+
     '</details>';
   }catch(_){return '';}
  }
  function meuDia(){
    const c=w.DiarioSessoes?.context(),manual=w.DiarioSessaoVisual?.manual?.(),
      phase=manual||c?.phase, data=c?.b3?.nextDate;
    const task=c?.mode==='cripto_macro'?'Mercado B3 fechado: revisar a rotina e preparar os próximos eventos.':
      c?.mode==='b3_fechada'?'B3 fechada: não tratar referências antigas como negociações em tempo real.':
      phase==='pre'?'Conferir cenário, regras e notícias antes de operar.':
      phase==='during'?'Acompanhar riscos, execução e operações abertas sem somá-las ao resultado realizado.':
      'Conciliar operações encerradas, checklist original e plano de amanhã.';
    const st14=analiseTradesRecentes();
    const pil=pilulaDia();
    const pilulaHtml='<div style="margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.28);background:rgba(201,166,107,.05);font-size:12.5px"><b>🧠 Pílula do Cérebro · '+escape(pil[0])+'</b><p class="mut sm" style="margin:4px 0 0">'+escape(pil[1])+'</p><p class="mut sm" style="margin:2px 0 0;font-size:11px">Ideia do autor contada em outras palavras, não é citação literal.</p></div>';
    const padroes=st14?
      '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(201,166,107,.28);background:rgba(201,166,107,.06)">'+
      '<p style="margin:0 0 4px"><b>✦ Revisão da Áurea (últimos 14 dias · '+st14.n+' trades)</b></p>'+
      '<p class="mut sm" style="margin:0">'+
        (st14.mTaxa!=null?'Manhã (&lt;12h): <b>'+st14.mTaxa+'%</b> ('+st14.mN+')':'')+
        (st14.mTaxa!=null&&st14.tTaxa!=null?' · ':'')+
        (st14.tTaxa!=null?'Tarde (≥12h): <b>'+st14.tTaxa+'%</b> ('+st14.tN+')':'')+
        (st14.melhor?' · Melhor: <b>'+escape(st14.melhor[0])+'</b>':'')+
        (st14.pior&&st14.pior[1]<0?' · Atenção: <b>'+escape(st14.pior[0])+'</b>':'')+
        (st14.semStop?' · '+st14.semStop+' sem stop':'')+
      '</p>'+
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn s" data-aurea-revisao="1"'+(state.revisaoBusy?' disabled':'')+'>'+(state.revisaoBusy?'Consultando seus livros…':'✦ Revisão da Áurea com seus livros')+'</button></div>'+
      (state.revisaoOut?'<div class="sm" style="margin-top:8px;line-height:1.5">'+state.revisaoOut+'</div>':'')+
      '</div>':'';
    return '<div class="v810-intel-day"><strong>Orientação da sessão</strong><p>'+escape(task)+'</p>'+
      semaforoOperarHtml()+
      (state.modoFoco
        ?'<p class="mut sm" style="margin:6px 0">🎯 Modo Foco Pregão ativo — blocos secundários recolhidos para operar sem ruído.</p>'
        :pilulaHtml+radarBalancosHtml()+raioxTraderHtml()+padroes+ultimosRegistrosDia())+
      '<small>Próxima sessão B3: '+escape(data?data.split('-').reverse().join('/'):'data não verificada')+
      ' · Fonte: calendário de negociação da B3 / regras do aplicativo</small></div>';
  }
  async function memorizar(){
    if(!w.DiarioPublico||!w.DiarioSessoes)return;
    const c=w.DiarioSessoes.context();
    const m=await w.DiarioPublico.remember(c,timeline(),state.mercado);
    if(m&&state.route){state.memoria=m;repaint();}
  }
  function armSession(){
    clearTimeout(state.boundary);state.boundary=null;if(document.hidden||!state.route||!w.DiarioSessoes)return;
    const now=Date.now(),next=w.DiarioSessoes.nextTransition(now);
    // Um único despertador para a próxima transição de calendário. Nenhum polling de rede.
    state.boundary=setTimeout(()=>{state.boundary=null;if(!state.route||document.hidden)return;if(['home','dia'].includes(state.route))w.DiarioSessaoVisual?.atualizar?.();repaint();refresh();armSession();},Math.max(1000,next-now));
  }
  /* v884/v885: Edições automáticas da Áurea (Fim de semana + Manhã, Meio-dia, Fechamento) cruzando B3 + EUA. */
  function edicaoAuto(context){
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
    const hm=Number(parts.find(x=>x.type==='hour')?.value||0)*60+Number(parts.find(x=>x.type==='minute')?.value||0);
    const b3=context?.b3?.state,us=context?.us?.state;
    if(context?.mode==='cripto_macro'||context?.mode==='b3_fechada')return 'fimdesemana';
    if(b3==='pre'||(hm<720&&b3!=='post'&&b3!=='fechado'))return 'manha';
    if((b3==='regular'||us==='regular'||(!b3&&!us))&&hm>=720&&hm<990&&b3!=='post'&&b3!=='fechado')return 'meiodia';
    return 'fechamento';
  }
  /* v896: Status real dos Futuros EUA (CME Globex) em America/New_York (dom 18h ET -> sex 17h ET, pausa 17h-18h ET). */
  function futurosEuaStatus(){
    // v1474: mesma grade da inteligência central (CME em Chicago, com calendário de feriados dos EUA).
    const E=w.DiarioEstadoMercado;
    if(E){try{const e=E.estado(E.instrumento('ES=F'),Date.now());
      if(e.aberto===true)return {aberto:true,label:'Aberto (CME Globex)'};
      if(e.aberto===null)return {aberto:false,verificado:false,label:'Grade especial da CME (feriado nos EUA)'};
      return {aberto:false,label:/Pausa/.test(e.motivo||'')?'Pausa diária (17h–18h ET)':'Fechado (reabre dom 18h ET)'};}catch(_){}}
    try{
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
      const wd=parts.find(x=>x.type==='weekday')?.value||'';
      const h=Number(parts.find(x=>x.type==='hour')?.value||0);
      const m=Number(parts.find(x=>x.type==='minute')?.value||0);
      const hm=h*60+m;
      if(wd==='Sat')return {aberto:false,label:'Fechado (reabre dom 18h ET)'};
      if(wd==='Sun')return hm>=1080?{aberto:true,label:'Aberto (CME Globex)'}:{aberto:false,label:'Abre hoje 18h ET'};
      if(wd==='Fri')return hm<1020?{aberto:true,label:'Aberto (CME Globex)'}:{aberto:false,label:'Fechado (reabre dom 18h ET)'};
      return (hm>=1020&&hm<1080)?{aberto:false,label:'Pausa diária (17h–18h ET)'}:{aberto:true,label:'Aberto (CME Globex)'};
    }catch(_){return {aberto:false,label:'—'};}
  }
  function contextoResumao956(c,agora=new Date()){
    const dia=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/Sao_Paulo'}).format(agora);
    const b3Fechada=['pre','fechado','post'].includes(c?.b3?.state);
    return {domingo:dia==='Sun',fimdesemana:dia==='Sun'||dia==='Sat',b3Fechada};
  }
  function resumoParidadeAdrs(){
    const m=state.mercado;if(!m||!Array.isArray(m.adrs)||!m.adrs.length)return '';
    const itens=(m.mercados?.grupos||[]).flatMap(g=>g.itens||[]);
    const fxApp=cotacaoApp('USDBRL');
    const fxObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('BRL=X'):itens.find(i=>/USD\/?BRL/i.test(String(i.n||'')));
    const ewzObj=typeof w!=='undefined'&&w.DiarioMarketData?w.DiarioMarketData.get('EWZ'):itens.find(i=>/^EWZ\b/i.test(String(i.n||'')));
    const fx=Number(fxApp?.px||fxObj?.px),fxD1=Number(fxApp?.d1!=null&&Number.isFinite(fxApp.d1)?fxApp.d1:fxObj?.d1);
    if(!Number.isFinite(fx)||fx<=0)return '';
    const fxRaw=fxApp?.d1!=null&&Number.isFinite(fxApp.d1)?fxApp.d1:fxObj?.d1;
    const fxPct=fxRaw!=null&&fxRaw!==''&&Number.isFinite(fxD1)?fxD1:null;
    const pct=v=>(v>=0?'+':'')+v.toFixed(2).replace('.',',')+'%';
    const ibovRef=cotacaoApp('IBOV');
    let somaPond=0,somaPeso=0;const itensTxt=[];
    for(const reg of ADR_REGRAS){
      const a=m.adrs.find(x=>String(x.s||'').toUpperCase()===reg.s);
      if(!a||!Number.isFinite(Number(a.px))||Number(a.px)<=0)continue;
      const pxUsd=Number(a.px),chpUsd=a.chp!=null&&a.chp!==''&&Number.isFinite(Number(a.chp))?Number(a.chp):null;
      const teoricoBase=(pxUsd/reg.razao)*fx;
      const b3Ref=cotacaoApp(reg.tk);
      const fechB3=b3Ref&&b3Ref.px>0?b3Ref.px:null;
      let gapPct=null;
      if(reg.on){
        const onRef=cotacaoApp(reg.on);
        if(fechB3&&onRef&&onRef.px>0)gapPct=((teoricoBase/onRef.px)-1)*100;
      }
      if(gapPct==null)gapPct=fechB3&&!reg.on?((teoricoBase/fechB3)-1)*100:chpUsd!=null&&fxPct!=null?((1+chpUsd/100)*(1+fxPct/100)-1)*100:null;
      if(!Number.isFinite(gapPct))continue;
      somaPond+=gapPct*reg.peso;somaPeso+=reg.peso;
      itensTxt.push(reg.s+'→'+reg.tk+' '+pct(gapPct));
    }
    if(!itensTxt.length&&!ewzObj)return '';
    const ibovVar=somaPeso>0?somaPond/somaPeso:null;
    const ibovPts=ibovVar!=null&&ibovRef&&ibovRef.px>0?Math.round(ibovRef.px*(1+ibovVar/100)):null;
    const ewzUsd=ewzObj&&ewzObj.d1!=null&&ewzObj.d1!==''&&Number.isFinite(Number(ewzObj.d1))?Number(ewzObj.d1):null;
    const ewzBrl=ewzUsd!=null&&fxPct!=null?((1+ewzUsd/100)*(1+fxPct/100)-1)*100:null;
    return [
      ibovVar!=null?'Ibovespa teórico (Cesta parcial de ADRs, estimativa, não leilão): '+pct(ibovVar)+(ibovPts?' (~'+ibovPts.toLocaleString('pt-BR')+' pts)':''):'',
      ewzUsd!=null?'EWZ: '+pct(ewzUsd)+' em USD'+(ewzBrl!=null?' ('+pct(ewzBrl)+' em R$)':''):'',
      itensTxt.length?'ADRs brasileiras: '+itensTxt.slice(0,5).join(', '):''
    ].filter(Boolean).join(' · ');
  }
  /* Leitura central do pulso, para a narrativa e para a guarda do texto. */
  function leituraPulso(p){
    const E=w.DiarioEstadoMercado;if(!E||!p)return null;
    try{return E.leitura([...(p.br||[]),...(p.us||[]),...(p.futuros||[]),...(p.cripto||[])].filter(x=>x&&x.chave).map(x=>({...x,chave:x.chave})),Date.now(),{registrar:false});}catch(_){return null;}
  }
  function pulsoDoisMercados(){
    const groups=state.mercado?.mercados?.grupos;
    const all=Array.isArray(groups)?groups.flatMap(g=>(g.itens||[]).map(x=>({n:String(x.n||''),px:Number(x.px),d1:x.d1==null||x.d1===''?null:Number(x.d1),priceAt:x.priceAt||x.horarioPreco||x.dadoEm||x.em||null,fonte:x.fonte||x.source||null,modoAtualizacao:x.modoAtualizacao||null,simboloFonte:x.simboloFonte||x.s||null,fechamentoAnterior:x.fechamentoAnterior??null}))).filter(x=>Number.isFinite(x.d1)):[];
    const pick=rx=>all.find(x=>rx.test(x.n));
    const pickApp=(label,tks)=>{for(const t of tks){const c=cotacaoApp(t);if(c&&Number.isFinite(c.d1))return {n:label,px:c.px,d1:c.d1};}return null;};
    const pickProfitVivo1605=(label,tks)=>{try{if(typeof cqPf!=='function')return null;for(const k of (tks||[])){const c=String(k||'').toUpperCase().replace(/^\^/,'');const g=c==='BVSP'||c==='IBOV'?'idx':/^DI1/.test(c)?'jur':'br';const q=cqPf({c:c==='BVSP'?'IBOV':c,s:'BMFBOVESPA:'+(c==='BVSP'?'IBOV':c)},g);if(q&&q.live&&Number.isFinite(q.px)&&q.px>0&&Number.isFinite(q.d1)&&Math.abs(q.d1)<=35)return {n:label,px:q.px,d1:q.d1,fonte:'Profit ao vivo',priceAt:q.em||new Date().toISOString(),modoAtualizacao:'streaming',atraso:false,tempoReal:true};}}catch(_){}return null;};
    const pickLiveRaw=(label,tks,rx,app)=>{const pfVivo=pickProfitVivo1605(label,app||tks);if(pfVivo)return pfVivo;try{if(w.DiarioItickVivo){for(const k of (tks||[])){const q=w.DiarioItickVivo.get(k);if(q&&q.live&&Number.isFinite(q.px)&&q.px>0&&Number.isFinite(q.d1)&&Math.abs(q.d1)<=35)return {n:label,px:q.px,d1:q.d1,fonte:'iTick ao vivo',priceAt:q.em||new Date().toISOString(),modoAtualizacao:'streaming',atraso:false,tempoReal:true};}}}catch(_){}const central=w.DiarioMarketData;if(central&&tks.some(k=>central.has(k))){const q=tks.map(k=>central.get(k)).find(Boolean);return q&&Number.isFinite(q.d1)&&Math.abs(q.d1)<=35?{n:label,px:q.px,d1:q.d1,fonte:q.fonte,baseVariacao:q.baseVariacao,priceAt:q.priceAt,quoteStatus:q.quoteStatus,modoAtualizacao:q.modoAtualizacao||null,live:q.live===true,simboloFonte:q.simboloFonte||null,fechamentoAnterior:q.fechamentoAnterior??null}:null;}try{const now=Date.now(),td=typeof w.tapeDados==='function'?w.tapeDados()||{}:{};for(const k of tks){const q=(typeof w.tapeVivo==='function'&&w.tapeVivo(k))||td[k],c=q&&q.chg!=null&&q.chg!==''?Number(q.chg):null;const ts=q?.dadoEm?Date.parse(q.dadoEm):null;const fresh=ts==null||(Number.isFinite(ts)&&ts<=now+60000&&now-ts<12*3600000);if(q&&Number(q.px)>0&&Number.isFinite(c)&&Math.abs(c)<=35&&fresh)return {n:label,px:Number(q.px),d1:c,priceAt:q.dadoEm||null,fonte:q.fonte||null};}}catch(_){}const p=rx?pick(rx):null;return p&&Math.abs(p.d1)<=35?{...p,n:label}:(app?pickApp(label,app):null);};
    // v1474: cada item sai com sessão, data da sessão e rótulo da inteligência central; sem horário não vira "agora".
    /* v1474: toda cotação do pulso passa pela inteligência central (sessão, horário, atraso, instrumento). */
    function classificarPulso(label,chave,q){
      if(!q)return null;
      const E=w.DiarioEstadoMercado;if(!E)return q;
      try{
        const c=E.classificar(chave,{...q,n:label},Date.now());
        return {...q,chave:c.instrumento,sessao:c.sessao,sessaoData:c.sessaoData,rotulo:c.rotulo,falado:c.falado,atual:c.atual,tempoReal:c.tempoReal,atrasoMin:c.atrasoMin,usavel:c.usavelNarrativa,alertas:c.alertas.map(a=>a.codigo)};
      }catch(_){return q;}
    }
    const pickLive=(label,tks,rx,app)=>classificarPulso(label,tks[0],pickLiveRaw(label,tks,rx,app));
    const fmtP=x=>x?x.n+' '+(x.d1>=0?'+':'')+x.d1.toFixed(2).replace('.',',')+'%'+(x.sessao==='LAST_CLOSE'?' (fech.)':x.sessao==='DELAYED'?' (atraso)':x.sessao==='UNAVAILABLE'?' (s/ horário)':''):'';
    const br=[pickLive('IBOV',['^BVSP','IBOV'],/ibov|bvsp/i,['IBOV']),pickLive('USD/BRL',['BRL=X','USDBRL'],/usd\/?brl|d[oó]lar\s*[àa]\s*vista/i,['USDBRL']),pick(/di1|juros|ifix/i)].filter(Boolean);
    const us=[pickLive('S&P 500',['^GSPC'],/s&p\s*500(?!.*fut)|\bspx\b/i),pickLive('Nasdaq Composite',['^IXIC'],/nasdaq(?!.*fut)/i),pickLive('Dow',['^DJI'],/dow(?!.*fut)|\bdji\b/i),pickLive('Brent',['BZ=F'],/brent/i),pickLive('WTI',['CL=F'],/\bwti\b/i),pickLive('Ouro',['GC=F'],/ouro|gold/i),pickLive('DXY',['DX-Y.NYB','DXY'],/\bdxy\b/i,['DXY']),pickLive('EWZ',['EWZ'],/^ewz\b/i,['EWZ']),pickLive('SGX FEF2!',['TIO=F'],/FEF2!/i)].filter(Boolean);
    const futuros=[pickLive('S&P fut.',['ES=F'],/s&p.*fut|\bes1\b/i),pickLive('Nasdaq fut.',['NQ=F'],/nasdaq.*fut|\bnq1\b/i),pickLive('Dow fut.',['YM=F'],/dow.*fut|\bym1\b/i)].filter(Boolean);
    const cripto=[pickLive('BTC',['BTC-USD','BTCUSDT'],/\bbtc\b|bitcoin/i,['BTC','BTCUSD','BTCUSDT']),pickLive('ETH',['ETH-USD','ETHUSDT'],/\beth\b|ethereum/i,['ETH','ETHUSD','ETHUSDT']),pickLive('SOL',['SOL-USD','SOLUSDT'],/\bsol\b|solana/i,['SOL','SOLUSD'])].filter(Boolean);
    const uniq=L=>{const seen=new Set();return L.filter(x=>{if(!x||seen.has(x.n))return false;seen.add(x.n);return true;});};
    const brU=uniq(br),usU=uniq(us),futU=uniq(futuros),crU=uniq(cripto).slice(0,3);
    const ab=typeof mercadosAbertosAgora==='function'?mercadosAbertosAgora():{b3Aberto:true,usAberto:true,futurosAberto:true,criptoAberto:true,ewzAdrsAbertos:true,apenasCripto:false,abertos:['B3','NYSE/Nasdaq','Futuros EUA','Cripto 24/7']};
    const texto=[
      brU.length?'Brasil'+(ab.b3Aberto?'':' (fechado · últ. pregão)')+': '+brU.map(fmtP).join(' · '):'',
      usU.length?'Exterior'+(ab.usAberto?'':' (fechado · últ. pregão)')+': '+usU.map(fmtP).join(' · '):'',
      futU.length?'Futuros'+(ab.futurosAberto?'':' (fechado)')+': '+futU.map(fmtP).join(' · '):'',
      crU.length?'Cripto 24/7 (aberto): '+crU.map(fmtP).join(' · '):''
    ].filter(Boolean).join(' | ');
    const textoAbertos=[
      ab.b3Aberto&&brU.length?'Brasil: '+brU.map(fmtP).join(' · '):'',
      ab.usAberto&&usU.length?'Exterior: '+usU.map(fmtP).join(' · '):'',
      ab.futurosAberto&&futU.length?'Futuros EUA: '+futU.map(fmtP).join(' · '):'',
      crU.length?'Cripto 24/7: '+crU.map(fmtP).join(' · '):''
    ].filter(Boolean).join(' | ');
    const textoFechados=[
      !ab.b3Aberto&&brU.length?'Brasil (últ. fechamento): '+brU.map(fmtP).join(' · '):'',
      !ab.usAberto&&usU.length?'Exterior (últ. fechamento): '+usU.map(fmtP).join(' · '):'',
      !ab.futurosAberto&&futU.length?'Futuros EUA (últ. fechamento): '+futU.map(fmtP).join(' · '):''
    ].filter(Boolean).join(' | ');
    /* Termômetro Risk-On / Risk-Off (-100 a +100) baseado EXCLUSIVAMENTE nos mercados abertos agora */
    // v1474: só entra no termômetro o que é movimento de agora (fechamento anterior e cotação sem horário ficam de fora).
    const atual=x=>x&&x.atual!==false&&x.usavel!==false;
    const cur=(arr,f)=>arr.find(x=>f(x)&&atual(x))?.d1;
    const spFut=cur(futU,x=>/^S&P/.test(x.n)),nqFut=cur(futU,x=>/^Nasdaq/.test(x.n));
    const spCash=cur(usU,x=>/^S&P/.test(x.n)),nqCash=cur(usU,x=>/^Nasdaq/.test(x.n));
    const sp=ab.usAberto?(spCash??spFut):ab.futurosAberto?spFut:null;
    const nq=ab.usAberto?(nqCash??nqFut):ab.futurosAberto?nqFut:null;
    const dxy=(ab.usAberto||ab.futurosAberto)?cur(usU,x=>x.n==='DXY'):null;
    const oil=(ab.usAberto||ab.futurosAberto)?cur(usU,x=>/^(Brent|WTI)$/.test(x.n)):null;
    const btc=cur(crU,x=>x.n==='BTC'),eth=cur(crU,x=>x.n==='ETH'),sol=cur(crU,x=>x.n==='SOL');
    const ibv=ab.b3Aberto?cur(brU,x=>x.n==='IBOV'):null,dol=ab.b3Aberto?cur(brU,x=>/^(USD\/BRL|WDO)$/.test(x.n)):null,di=ab.b3Aberto?pick(/di1|juros/i)?.d1:null;
    let pts=0,pesos=0;
    const add=(v,wgt)=>{if(Number.isFinite(v)){pts+=Math.max(-3,Math.min(3,v))*wgt;pesos+=wgt;}};
    let riskContext='Mercados Abertos';
    if(ab.apenasCripto){
      riskContext='Cripto 24/7';
      add(btc,50);add(eth,30);add(sol,20);
    }else if(ab.futurosAberto&&!ab.usAberto&&!ab.b3Aberto){
      riskContext='Futuros EUA & Cripto';
      add(sp,35);add(nq,30);add(oil!=null?oil*0.5:null,15);add(btc!=null?btc*0.4:null,20);
    }else{
      add(sp,30);add(nq,25);add(dxy!=null?-dxy*1.4:null,15);add(oil!=null?oil*0.5:null,10);add(btc!=null?btc*0.35:null,10);add(dol!=null?-dol*1.2:null,10);
    }
    const riskScore=pesos?Math.max(-100,Math.min(100,Math.round((pts/pesos)*45))):null;
    const riskLabel=riskScore==null?'':riskScore>=25?'Apetite a Risco (Risk-On)':riskScore<=-25?'Aversão a Risco (Risk-Off)':'Neutro / Misto';
    let divergencia='';
    if(ab.b3Aberto&&Number.isFinite(sp)&&Number.isFinite(dol)){
      if(sp>=0.45&&dol>=0.45&&(ibv==null||ibv<0.1))divergencia='🔗 Divergência local: exterior positivo (S&P '+sinalNum(sp)+'), mas dólar pressionado ('+sinalNum(dol)+') — fluxo fiscal/local mandando na B3.';
      else if(sp<=-0.45&&dol<=-0.45&&(ibv==null||ibv>-0.1))divergencia='🔗 Divergência positiva: exterior fraco (S&P '+sinalNum(sp)+'), mas dólar cedendo ('+sinalNum(dol)+') — fluxo gringo/commodities segurando o Brasil.';
      else if(Number.isFinite(di)&&di>=0.5&&sp>=0.3)divergencia='🔗 Atenção aos juros: S&P sobe lá fora, mas curva de DI abre forte — cuidado com compras esticadas no WIN.';
    }
    return {br:brU,us:usU,futuros:futU,cripto:crU,texto,textoAbertos,textoFechados,abertos:ab,riskScore,riskLabel,riskContext,divergencia};
  }
  function sinalNum(v){return (v>=0?'+':'')+Number(v).toFixed(2).replace('.',',')+'%';}
  /* v1805: a Interpretação não contradiz o Humor do mesmo cartão. O viés conta quantos ativos sobem; o humor pesa os
     ativos de risco (S&P, Nasdaq, dólar, DXY). Quando discordam, o texto diz as duas coisas em vez de um viés seco. */
  function nomeCoerente(nome,pulso){
    const s=pulso&&Number.isFinite(pulso.riskScore)?pulso.riskScore:null;
    if(s==null||!/^Viés (Comprador|Vendedor)$/.test(nome||''))return nome;
    const compra=/Comprador/.test(nome),h=(s>0?'+':'')+s;
    if(compra&&s>=25||!compra&&s<=-25)return nome;
    const maioria=compra?'maioria dos ativos em alta':'maioria dos ativos em queda';
    return (s>-25&&s<25?'Misto: '+maioria+', mas humor de risco neutro ('+h+')':'Divergente: '+maioria+', mas humor de risco '+(s>0?'comprador':'vendedor')+' ('+h+')');
  }
  function aureaPulsoV1027(pulso,m){
    const ab=pulso.abertos||(typeof mercadosAbertosAgora==='function'?mercadosAbertosAgora():{b3Aberto:true,usAberto:true,futurosAberto:true,criptoAberto:true,ewzAdrsAbertos:true,apenasCripto:false,abertos:['B3','NYSE/Nasdaq','Futuros EUA','Cripto 24/7']});
    const riskTit=pulso.riskContext==='Cripto 24/7'?'Humor (Cripto 24/7)':pulso.riskContext==='Futuros EUA & Cripto'?'Humor (Futuros & Cripto)':'Humor Global (Abertos)';
    const riskBar=pulso.riskScore!=null?'<div class="sm dt987-risk"><span>🧭 '+riskTit+': <b style="color:'+(pulso.riskScore>=25?'#10B981':pulso.riskScore<=-25?'#EF4444':'var(--gf-amb-tx,#C9A66B)')+'">'+escape(pulso.riskLabel)+'</b></span><span style="display:flex;align-items:center;gap:6px;font-variant-numeric:tabular-nums"><span style="display:inline-block;width:72px;height:6px;border-radius:99px;background:rgba(128,128,128,.22);overflow:hidden"><i style="display:block;height:100%;width:'+Math.round((pulso.riskScore+100)/2)+'%;background:'+(pulso.riskScore>=25?'#10B981':pulso.riskScore<=-25?'#EF4444':'#C9A66B')+'"></i></span><b>'+(pulso.riskScore>0?'+':'')+pulso.riskScore+'</b></span></div>':'';
    const divLine=pulso.divergencia?'<p class="sm" style="margin:6px 0;padding:7px 9px;border-radius:8px;border:1px solid rgba(201,166,107,.45);background:rgba(201,166,107,.09)">'+escape(pulso.divergencia)+'</p>':'';
    const mkGrp=(tit,arr)=>arr.length?'<div class="dt987-grp"><span class="dt987-gtit">'+tit+'</span><div class="dt987-chips">'+arr.map(x=>'<span class="dt987-pill '+(x.d1>0?'pos':x.d1<0?'neg':'')+'"><span>'+escape(x.n)+((x.n==='Brent'&&x.quoteStatus==='referencia_anterior'||x.n==='SGX FEF2!'&&x.quoteStatus==='referencia_mensal')?' (ref.)':'')+(x.sessao==='LAST_CLOSE'?' · fech.':x.sessao==='DELAYED'?' · atraso':x.sessao==='UNAVAILABLE'?' · s/ horário':'')+'</span><b>'+sinalNum(x.d1)+'</b></span>').join('')+'</div></div>':'';
    const doisMkts=(pulso.br.length||pulso.us.length||pulso.futuros?.length||pulso.cripto.length)?'<div class="dt987-pulso">'+
      mkGrp(ab.b3Aberto?'Brasil · Aberto':'Brasil · Fechado (últ. pregão)',pulso.br)+
      mkGrp(ab.usAberto?'Exterior · Aberto':ab.usEstendido?'Exterior · '+(ab.faseEua==='pos'?'Pós-mercado':'Pré-mercado')+' (à vista = últ. pregão)':'Exterior · Fechado (últ. pregão)',pulso.us)+
      mkGrp(ab.futurosAberto?'Futuros EUA · Aberto':'Futuros EUA · Fechado',pulso.futuros||[])+
      mkGrp('Cripto 24/7 · Aberto',pulso.cripto)+'</div>':'';
    const ativosAbertosTs=[...(ab.b3Aberto?pulso.br:[]),...(ab.usAberto?pulso.us:[]),...(ab.futurosAberto?(pulso.futuros||[]):[]),...pulso.cripto];
    const fonteTs=ativosAbertosTs.length?ativosAbertosTs:[...pulso.br,...pulso.us,...(pulso.futuros||[]),...pulso.cripto];
    const timestamps=fonteTs.map(q=>Date.parse(q.priceAt||'')).filter(t=>Number.isFinite(t)&&t<=Date.now()+60000);
    const atualizado=timestamps.length?Math.max(...timestamps):null;
    const semLeitura=(m.nome==='Sem leitura validada'||m.nome==='Amostra insuficiente');
    const baseTxt=m.baseAbertos||ab.abertos.join(', ');
    const resumo=semLeitura?tag('indisponivel')+'Dados insuficientes nos mercados abertos agora ('+escape(baseTxt)+').':
      ab.apenasCripto
        ?tag('interpretacao')+'Base exclusiva no mercado aberto (Cripto 24/7): '+escape(m.nome)+'. Bolsas e futuros fechados — sem projeção de abertura pelo pregão anterior.'
        :tag('interpretacao')+'Base nos mercados abertos ('+escape(baseTxt)+'): '+escape(nomeCoerente(m.nome,pulso))+'.';
    return {risk:riskBar+divLine,chips:doisMkts,summary:'<b>'+resumo+'</b>'+(atualizado!==null?' · última cotação '+when(atualizado):'')};
  }
  function atualizarPulsoV1027(){
    if(document.hidden||state.route!=='home'||eligibleRoute()!=='home')return;
    const el=document.querySelector('#app [data-intel-etapa1] [data-intel-content]');if(!el)return;
    const parts=aureaPulsoV1027(pulsoDoisMercados(),mercadoPlan());
    for(const k of ['risk','chips','summary']){const node=el.querySelector('[data-aurea-live="'+k+'"]');if(node&&node.innerHTML!==parts[k])node.innerHTML=parts[k];}
  }
  const RADIO_CACHE='radio-pregao-audio-v1710';// v1710: descarta áudios em que a voz lia a própria instrução
  try{if(typeof caches!=='undefined')for(const n of ['radio-pregao-audio-v1406','radio-pregao-audio-v1649'])caches.delete(n).catch(()=>{});}catch(_){}
  const RADIO_HIST_KEY='dt-radio-hist-v1406';
  const RADIO_VOZES={
    Charon:{curto:'Grave',label:'Âncora Bloomberg · Grave'},
    Fenrir:{curto:'Firme',label:'Âncora Mercado · Firme'},
    Kore:{curto:'Áurea',label:'Áurea · Executiva'},
    Aoede:{curto:'Suave',label:'Áurea · Analítica'}
  };
  const RADIO_PROGRAMAS={
    abertura:{curto:'Abertura',nome:'Abertura do Pregão',desc:'Panorama geral dos mercados abertos e expectativas para o dia.'},
    boletim:{curto:'Boletim',nome:'Boletim do Pregão',desc:'Atualizações sobre os principais movimentos e divergências agora.'},
    plantao:{curto:'Plantão',nome:'Plantão de Notícias',desc:'Avisos rápidos sobre manchetes, gatilhos, alertas e agenda crítica.'},
    fechamento:{curto:'Fechamento',nome:'Fechamento do Mercado',desc:'Resumo dos resultados e acontecimentos do dia nos mercados.'},
    // v1649: dia sem pregão na B3 não vira "Abertura do Pregão".
    fimdesemana:{curto:'Fim de semana',nome:'Edição de Fim de Semana',desc:'B3 fechada: o último pregão, os mercados que seguem abertos e a agenda da próxima sessão.'},
    feriado:{curto:'Feriado',nome:'Edição de Feriado',desc:'B3 fechada no feriado: o último pregão, os mercados que seguem abertos e a agenda da próxima sessão.'}
  };
  const RADIO_SEM_PREGAO=new Set(['fimdesemana','feriado']);
  /* v1649: hoje a B3 não tem pregão (fim de semana ou feriado), pelo calendário central de sessões. */
  function radioDiaSemPregao(c){
    try{c=c||w.DiarioSessoes?.context?.();}catch(_){c=null;}
    return c?.mode==='cripto_macro'?'fimdesemana':c?.mode==='b3_fechada'?'feriado':null;
  }
  function radioProgramasDisponiveis(c){
    const sem=radioDiaSemPregao(c);
    return Object.keys(RADIO_PROGRAMAS).filter(k=>sem?(k===sem||k==='plantao'):!RADIO_SEM_PREGAO.has(k));
  }
  function fmtTempoRadio(sec){
    const n=Number.isFinite(sec)&&sec>0?Math.floor(sec):0;
    return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  }
  function atualizarBarraRadio(){
    const fill=document.querySelector('#app [data-radio-fill]');
    const tm=document.querySelector('#app [data-radio-time]');
    const pct=state.radioDur>0?Math.max(0,Math.min(100,(state.radioCur/state.radioDur)*100)):0;
    if(fill)fill.style.width=pct.toFixed(1)+'%';
    if(tm)tm.textContent=fmtTempoRadio(state.radioCur)+' / '+fmtTempoRadio(state.radioDur);
  }
  function radioVozAtual(){
    if(state.radioVoz&&RADIO_VOZES[state.radioVoz])return state.radioVoz;
    try{const v=localStorage.getItem('dt-radio-voz-v1406');if(v&&RADIO_VOZES[v]){state.radioVoz=v;return v;}}catch(_){}
    state.radioVoz='Charon';
    return 'Charon';
  }
  function radioFormatoAtual(){
    if(state.radioFormato)return state.radioFormato;
    try{const f=localStorage.getItem('dt-radio-formato-v1406');if(f==='programa'||f==='boletim'){state.radioFormato=f;return f;}}catch(_){}
    state.radioFormato='boletim';
    return 'boletim';
  }
  function radioProgramaAtual(ed){
    const sem=radioDiaSemPregao();
    if(sem)return state.radioPrograma==='plantao'?'plantao':sem;
    if(state.radioPrograma&&RADIO_PROGRAMAS[state.radioPrograma]&&!RADIO_SEM_PREGAO.has(state.radioPrograma))return state.radioPrograma;
    return ed==='fechamento'?'fechamento':ed==='meiodia'?'boletim':'abertura';
  }
  /* v1492: histórico da Rádio separado por usuário; o histórico antigo (do aparelho) vai uma vez para quem estiver logado. */
  function radioHistKey(){let u='local';try{u=(typeof syncOwner==='function'&&syncOwner())||(typeof SESS!=='undefined'&&SESS?.uid)||'local';}catch(_){}return RADIO_HIST_KEY+':'+u;}
  function radioHistoricoLer(){
    try{
      const k=radioHistKey();let raw=localStorage.getItem(k);
      if(raw==null){const velho=localStorage.getItem(RADIO_HIST_KEY);if(velho!=null){localStorage.setItem(k,velho);localStorage.removeItem(RADIO_HIST_KEY);raw=velho;}}
      const arr=JSON.parse(raw||'[]');return Array.isArray(arr)?arr:[];
    }catch(_){return [];}
  }
  function radioHistoricoSalvar(item){
    const atual=radioHistoricoLer().filter(x=>x&&x.roteiro!==item.roteiro);
    atual.unshift(item);
    for(const lim of [10,3,1]){
      try{localStorage.setItem(radioHistKey(),JSON.stringify(atual.slice(0,lim)));return;}catch(_){}
    }
  }
  function pedacosRadio(t){
    const out=[];let cur='';
    for(const f of String(t||'').split(/(?<=[.!?;:])\s+/)){
      if((cur+' '+f).length>2100&&cur){out.push(cur);cur=f;}
      else cur=cur?cur+' '+f:f;
    }
    if(cur)out.push(cur);
    return out.flatMap(x=>x.length>2200?x.match(/[\s\S]{1,2200}/g):[x]);
  }
  function compactarSilenciosPcm16Radio(pcm,rate=24000,maxSilMs=420,alvoSilMs=300,bordaMs=100,limiar=260){
    if(!(pcm instanceof Uint8Array)||pcm.length<400)return pcm;
    const sr=Number(rate)>0?Number(rate):24000;
    const jan=Math.max(1,Math.round(sr*0.02));
    const total=Math.floor(pcm.length/2);
    const dv=new DataView(pcm.buffer,pcm.byteOffset,total*2);
    const blocos=[];
    for(let i=0;i<total;i+=jan){
      const fim=Math.min(total,i+jan);let s=0;
      for(let j=i;j<fim;j++)s+=Math.abs(dv.getInt16(j*2,true));
      blocos.push({ini:i,fim,sil:(s/Math.max(1,fim-i))<limiar});
    }
    const maxB=Math.max(1,Math.round(maxSilMs/20)),alvoB=Math.max(1,Math.round(alvoSilMs/20)),bordaB=Math.max(1,Math.round(bordaMs/20));
    const partes=[];let i=0;
    while(i<blocos.length){
      if(!blocos[i].sil){partes.push(pcm.subarray(blocos[i].ini*2,blocos[i].fim*2));i++;continue;}
      let j=i;while(j<blocos.length&&blocos[j].sil)j++;
      const run=j-i,ehBorda=(i===0||j===blocos.length);
      const manter=ehBorda?Math.min(run,bordaB):(run>maxB?alvoB:run);
      if(manter>0)partes.push(pcm.subarray(blocos[i].ini*2,blocos[i+manter-1].fim*2));
      i=j;
    }
    const n=partes.reduce((a,x)=>a+x.length,0);
    if(n>=pcm.length||n<100)return pcm;
    const out=new Uint8Array(n);let off=0;
    for(const pt of partes){out.set(pt,off);off+=pt.length;}
    return out;
  }
  async function juntarWavRadio(bs){
    const arr=await Promise.all(bs.map(b=>b.arrayBuffer().then(x=>new Uint8Array(x))));
    const hdr=arr[0].slice(0,44);
    const sr=new DataView(hdr.buffer,hdr.byteOffset,44).getUint32(24,true)||24000;
    const d=arr.map(b=>compactarSilenciosPcm16Radio(b.slice(44),sr,420,300,80));
    const n=d.reduce((sum,x)=>sum+x.length,0),o=new Uint8Array(44+n);
    o.set(hdr);
    const v=new DataView(o.buffer);v.setUint32(4,36+n,true);v.setUint32(40,n,true);
    let k=44;for(const x of d){o.set(x,k);k+=x.length;}
    return new Blob([o],{type:'audio/wav'});
  }
  async function buscarTrechoVozRadio(part,voz,jwt,signal){
    const urlVoz='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/voz?t='+encodeURIComponent(part)+'&v='+encodeURIComponent(voz)+'&s=radio';
    let cache=null;
    try{cache=await caches.open(RADIO_CACHE);const hit=await cache.match(urlVoz);if(hit)return await hit.blob();}catch(_){}
    const rv=await w.fetch(urlVoz,{
      headers:{Authorization:'Bearer '+jwt},
      credentials:'omit',referrerPolicy:'no-referrer',
      signal
    });
    if(!rv.ok||!/^audio\//i.test(rv.headers.get('content-type')||'')){
      // v1504: devolve o motivo do servidor (login, limite, voz fora do ar) em vez de um erro mudo.
      let msg='Voz neural indisponível';try{const j=await rv.json();const m=j?.error||j?.erro;if(m)msg=String(m)+(j?.detalhe?' ('+String(j.detalhe).slice(0,90)+')':'');}catch(_){}
      if(rv.status===429)msg='Muitos pedidos de voz em sequência. Aguarde um minuto.';
      throw Error(msg);
    }
    const blob=await rv.blob();
    try{await cache?.put(urlVoz,new Response(blob,{headers:{'Content-Type':blob.type||'audio/wav'}}));}catch(_){}
    return blob;
  }
  function pararRadio(){
    state.radioToken=(state.radioToken||0)+1;
    try{state.radioCtrl?.abort();}catch(_){}
    state.radioCtrl=null;
    if(state.radioAudio){try{state.radioAudio.pause();state.radioAudio.onended=state.radioAudio.onerror=state.radioAudio.ontimeupdate=state.radioAudio.onloadedmetadata=null;state.radioAudio.removeAttribute('src');}catch(_){}state.radioAudio=null;}
    if(state.radioAudioUrl){try{URL.revokeObjectURL(state.radioAudioUrl);}catch(_){}state.radioAudioUrl='';}
    try{w.speechSynthesis?.cancel();}catch(_){}
    state.falando=false;
    state.pausado=false;
    state.radioBusy=false;
    state.radioCur=0;
    state.radioEsperaToque=false;
  }
  const COPOM_DECISOES=['2026-01-28','2026-03-18','2026-04-29','2026-06-17','2026-08-05','2026-09-16','2026-11-04','2026-12-09','2027-01-27','2027-03-17','2027-04-28','2027-06-16','2027-08-04','2027-09-22','2027-10-27','2027-12-08'];
  function traduzirTituloAgenda(t,p){
    let s=String(t||'').trim();
    if(!s)return '';
    if(/^Interest Rate(\s+Decision)?$/i.test(s))return p==='US'?'Decisão de juros (Fed)':p==='BR'?'Decisão do Copom (Taxa Selic)':'Decisão de taxa de juros';
    const reps=[
      [/\bFed\s+Interest\s+Rate\s+Decision\b/gi,'Decisão de juros (Fed)'],
      [/\bInterest\s+Rate\s+Decision\b/gi,p==='US'?'Decisão de juros (Fed)':p==='BR'?'Decisão do Copom (Taxa Selic)':'Decisão de taxa de juros'],
      [/\bFOMC\s+Press\s+Conference\b/gi,'Coletiva do FOMC (Fed)'],
      [/\bFOMC\s+Minutes\b/gi,'Ata do FOMC (Fed)'],
      [/\bExisting\s+Home\s+Sales\b/gi,'Vendas de imóveis usados'],
      [/\bNew\s+Home\s+Sales\b/gi,'Vendas de imóveis novos'],
      [/\bInitial\s+Jobless\s+Claims\b/gi,'Pedidos de auxílio-desemprego'],
      [/\bNon[- ]?Farm\s+Payrolls?\b/gi,'Payroll (emprego EUA)'],
      [/\bCore\s+CPI\b/gi,'Núcleo da inflação (CPI)'],
      [/\bCore\s+PCE\b/gi,'Núcleo do PCE (inflação Fed)'],
      [/\bRetail\s+Sales\b/gi,'Vendas no varejo'],
      [/\bUnemployment\s+Rate\b/gi,'Taxa de desemprego'],
      [/\bConsumer\s+Confidence\b/gi,'Confiança do consumidor'],
      [/\bGDP\b/gi,'PIB']
    ];
    for(const [rx,rep] of reps)s=s.replace(rx,rep);
    return s;
  }
  function selecionarAgendaRadio(ed,context,nowMs){
    const agora=Number.isFinite(nowMs)?nowMs:Date.now();
    const hojeIso=new Date(agora).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const agAlvo=(ed==='fechamento'||ed==='fimdesemana'||(typeof radioDiaSemPregao==='function'&&radioDiaSemPregao(context)))&&context?.b3?.nextDate?context.b3.nextDate:hojeIso;
    const critRx=/copom|selic|fomc|fed\b|interest rate|decis[aã]o de juros|juros|ipca|\bcpi\b|\bpce\b|payroll|\bpib\b|\bgdp\b/i;
    const peso=e=>{
      const s=String(e?.t||'');
      if(/copom|selic|fomc|interest rate|decis[aã]o de juros/i.test(s))return 3;
      if(/ipca|\bcpi\b|\bpce\b|payroll|\bpib\b|\bgdp\b/i.test(s))return 2;
      return 1;
    };
    const lista=(state.agenda?.eventos||[]).filter(e=>e&&/^(BR|US)$/.test(e.p)&&e.em&&(Number(e.imp)>=1||critRx.test(String(e.t||'')))).map(e=>{const t=traduzirTituloAgenda(e.t,e.p),R=typeof w!=='undefined'?w.DiarioRadioEditorial:null;return {...e,t:R?R.nomeDado(t,e.p):t};});
    const diasChecar=[hojeIso,agAlvo].filter((v,i,a)=>v&&a.indexOf(v)===i);
    for(const dia of diasChecar){
      if(COPOM_DECISOES.includes(dia)){
        const temCopom=lista.some(e=>e.p==='BR'&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===dia&&/copom|selic/i.test(String(e.t||'')));
        if(!temCopom)lista.push({id:'copom-'+dia,p:'BR',t:'Decisão do Copom (Taxa Selic)',em:dia+'T18:30:00-03:00',imp:3});
      }
    }
    const enriquecidos=lista.map(e=>{
      const ts=Date.parse(e.em);
      if(!Number.isFinite(ts))return null;
      const diaIso=new Date(ts).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const hora=new Date(ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
      const diaBr=diaIso.slice(8,10)+'/'+diaIso.slice(5,7);
      return {...e,ts,diaIso,hora,diaBr,peso:peso(e)};
    }).filter(e=>e&&e.diaIso>=hojeIso);// v1713: no fechamento o alvo é o próximo pregão, e o corte por ele apagava o que saiu hoje
    const ordenar=(arr,lim)=>arr.slice().sort((a,b)=>(b.peso-a.peso)||(a.ts-b.ts)).slice(0,lim).sort((a,b)=>a.ts-b.ts);
    const proxHoje=ordenar(enriquecidos.filter(e=>e.diaIso===hojeIso&&e.ts>agora),5);
    const divHoje=ordenar(enriquecidos.filter(e=>e.diaIso===hojeIso&&e.ts<=agora),4);
    const proxDias=ordenar(enriquecidos.filter(e=>e.diaIso>hojeIso&&(e.diaIso>=agAlvo||e.p==='US')),4);
    const fmtRadio=(e,comDia)=>{
      const extra=(e.atual!=null&&e.atual!==''?' · atual '+e.atual:'')+(e.proj!=null&&e.proj!==''?' · projeção de '+e.proj:'')+(e.ant!=null&&e.ant!==''?' · anterior '+e.ant:'');
      return (comDia?e.diaBr+' ':'')+e.hora+' ['+e.p+'] '+String(e.t||'').slice(0,55)+extra;
    };
    const proximos=agAlvo>hojeIso
      ?proxDias.map(e=>fmtRadio(e,true))
      :[...proxHoje.map(e=>fmtRadio(e,false)),...(proxHoje.length<3?proxDias.slice(0,3-proxHoje.length).map(e=>fmtRadio(e,true)):[])];
    const divulgados=divHoje.map(e=>fmtRadio(e,false));
    const schwartz=[];
    if(agAlvo>hojeIso){
      for(const e of proxDias.slice(0,4))schwartz.push(fmtRadio(e,true));
    }else{
      for(const e of proxHoje.slice(0,4))schwartz.push(fmtRadio(e,false));
      for(const e of divHoje){if(schwartz.length<4)schwartz.push('✓ '+fmtRadio(e,false));}
      for(const e of proxDias){if(schwartz.length<4)schwartz.push(fmtRadio(e,true));}
    }
    const RE=typeof w!=='undefined'?w.DiarioRadioEditorial:null;
    return {proximos,divulgados,schwartz,surpresas:RE?RE.surpresas(divHoje):[]};
  }
  function normalizarSchwartzItemRadio(reg){
    if(!reg||typeof reg!=='object')return null;
    if(reg.schwartz20&&typeof reg.schwartz20==='object')return reg.schwartz20;
    const em=Date.parse(reg.em||'');
    const hora=Number.isFinite(em)?new Date(em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}):'';
    const reacaoTxt=Array.isArray(reg.reacao)&&reg.reacao.length
      ?reg.reacao.map(x=>x.n+' '+(x.v>0?'+':'')+String(x.v).replace('.',',')+(x.pb?' pb':'%')).join('; ')
      :'Ainda sem cotações pós-divulgação suficientes.';
    return {
      versao:1,
      id:String(reg.id||''),
      chave_idempotencia:String(reg.id||'')+':'+String(reg.atual??''),
      indicador:traduzirTituloAgenda(reg.t||reg.orig||'',reg.p),
      pais:reg.p||'',
      codigo_pais:reg.p||'',
      em:reg.em||'',
      hora_brasilia:hora,
      fato:(traduzirTituloAgenda(reg.t||reg.orig||'',reg.p))+' veio em '+String(reg.atual??'—')+(reg.escala||reg.un||'')+'; anterior em '+String(reg.ant??'—')+(reg.escala||reg.un||''),
      expectativa:reg.proj!=null?'Consenso esperado de '+String(reg.proj)+(reg.escala||reg.un||''):'Sem consenso publicado.',
      surpresa:reg.est?.surpresa!=null?(reg.est.surpresa>0?'+':'')+String(reg.est.surpresa).replace('.',',')+(reg.un==='%'?' p.p.':(reg.escala||'')):'Sem consenso publicado.',
      amostra_n:reg.est?.n??0,
      amostra_pequena:(reg.est?.n??0)<10,
      historico:reg.hist?.ativos?.length?'Amostra de '+reg.hist.n+' divulgações anteriores no mesmo sentido.':'Amostra histórica limitada.',
      reacao_atual:reacaoTxt,
      classificacao:{codigo:Array.isArray(reg.reacao)&&reg.reacao.length>=2?'CONFLITO MACRO':'REAÇÃO INCOMPLETA',justificativa:'Classificação inferida a partir dos dados armazenados.'},
      interpretacao:reg.leitura?.interpretacao||reg.leitura?.texto||'Sem interpretação adicional registrada.',
      conclusao:reg.leitura?.conclusao||'Aguardando confirmação adicional dos mercados.',
      confirma:reg.leitura?.confirma||'',
      invalida:reg.leitura?.invalida||'',
      risco:reg.leitura?.risco||'',
      plantao_elegivel:Boolean(reg.grande||(reg.est?.z!=null&&Math.abs(reg.est.z)>=1.5))
    };
  }
  function obterAnalisesSchwartzRadio(progKey,nowMs){
    const agora=Number.isFinite(nowMs)?nowMs:Date.now();
    const hojeIso=new Date(agora).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    const itens=Array.isArray(state.dadosSaiu?.itens)?state.dadosSaiu.itens:[];
    const vistos=new Set();
    const doDia=[];
    for(const reg of itens){
      const sw=normalizarSchwartzItemRadio(reg);
      if(!sw||!sw.indicador)continue;
      const chave=sw.chave_idempotencia||(sw.id+':'+sw.em);
      if(vistos.has(chave))continue;
      const ts=Date.parse(sw.em||reg.em||'');
      if(!Number.isFinite(ts))continue;
      const dia=new Date(ts).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      if(dia!==hojeIso&&!(progKey==='abertura'&&agora-ts<=18*3600e3))continue;
      vistos.add(chave);
      doDia.push({...sw,_ts:ts});
    }
    doDia.sort((a,b)=>(Number(b.plantao_elegivel)-Number(a.plantao_elegivel))||(b._ts-a._ts));
    const lim=progKey==='fechamento'?4:progKey==='plantao'?2:3;
    const lista=doDia.slice(0,lim).map(({_ts,...rest})=>rest);
    const plantaoElegivel=doDia.find(x=>x.plantao_elegivel)||null;
    return {lista,plantaoElegivel};
  }
  function radioHistoricoAtualizarStatus(statusAudio){
    try{
      const arr=radioHistoricoLer();
      if(arr.length){arr[0].statusAudio=statusAudio;localStorage.setItem(radioHistKey(),JSON.stringify(arr.slice(0,12)));}
    }catch(_){}
  }
  async function enviarRadioTelegram(ed){
    if(state.radioTgStatus==='enviando')return;
    state.radioTgStatus='enviando';
    state.radioTgErro='';
    repaint();
    try{
      const context=w.DiarioSessoes?.context();
      const edUse=ed||state.edicaoManual||edicaoAuto(context);
      const progKey=radioProgramaAtual(edUse);
      const progMeta=RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.boletim;
      const horaSP=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
      const hojeIso=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      if(!state.radioAudioBlob){
        let roteiro=state.radioRoteiro||radioHistoricoLer()[0]?.roteiro||'';
        if(!roteiro){
          const futUS=futurosEuaStatus(),p=pulsoDoisMercados(),m=mercadoPlan(),pil=pilulaDia();
          const swSel=obterAnalisesSchwartzRadio(progKey);
          const agSel=selecionarAgendaRadio(edUse,context);
          const topNews=timeline().filter(e=>e.prioridade==='alta').slice(0,5).map(e=>tit(e)).join('. ');
          roteiro=montarRoteiroLocalRadio(edUse,p,m,context,futUS,agSel,topNews,'','',pil,horaSP,radioFormatoAtual(),progKey,swSel.lista);
          state.radioRoteiro=roteiro;
          if(!state.radioManchete)state.radioManchete=p.riskLabel?(progMeta.nome+' · '+p.riskLabel):progMeta.nome;
        }
        let jwt='';
        try{if(typeof tok==='function')await tok();jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';}catch(_){}
        if(jwt.length<40)throw new Error('Faça login no app para gerar o áudio da Rádio e enviar ao Telegram.');
        const voz=radioVozAtual();
        const parts=pedacosRadio(roteiro);
        const blobs=await Promise.all(parts.map(part=>buscarTrechoVozRadio(part,voz,jwt,AbortSignal.timeout(100000))));
        if(!blobs.length)throw new Error('Voz neural indisponível no momento.');
        state.radioAudioBlob=blobs.length>1?await juntarWavRadio(blobs):blobs[0];
      }
      const audioBase64=await new Promise((resolve,reject)=>{
        const fr=new FileReader();
        fr.onload=()=>resolve(String(fr.result||'').split(',')[1]||'');
        fr.onerror=()=>reject(new Error('Falha ao ler áudio'));
        fr.readAsDataURL(state.radioAudioBlob);
      });
      if(!audioBase64)throw new Error('Áudio vazio');
      const progNome=progMeta.nome;
      const res=await w.fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/audio',{
        method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          // v1493: id fixo por dia, programa e texto; o mesmo áudio não sai duas vezes no canal.
          id:w.DiarioContextoEditorial?w.DiarioContextoEditorial.idAudioTelegram(hojeIso,progKey,state.radioRoteiro||''):undefined,
          filename:'radio-do-pregao-'+progKey+'-'+hojeIso+'.wav',
          title:progNome+' · '+horaSP,
          performer:'Rádio do Pregão 2.0 · Diário de Trader',
          caption:'<b>🎙️ '+progNome+' · '+horaSP+'</b>'+(state.radioManchete?'\n'+String(state.radioManchete).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'):''),
          audioBase64
        }),
        signal:AbortSignal.timeout(45000)
      });
      const j=await res.json().catch(()=>({}));
      if(!res.ok||!j.ok)throw new Error(j.erro||j.motivo||'Falha no envio');
      state.radioTgStatus='ok';
      state.radioTgErro='';
    }catch(err){
      state.radioTgStatus='erro';
      state.radioTgErro=String(err?.message||'Falha ao enviar áudio para o Telegram');
    }
    repaint();
  }
  /** v1710: ligações entre ativos para a Rádio. Só entra variação de agora ou do pregão de hoje já encerrado. */
  function ligacoesRadio(p){
    const RE=w.DiarioRadioEditorial;if(!RE)return [];
    const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}),b3=!!p.abertos?.b3Aberto,todos=[...(p.br||[]),...(p.us||[]),...(p.cripto||[])];
    const doPulso={IBOV:/^IBOV$/,USDBRL:/^USD\/BRL$/,DXY:/^DXY$/,SPX:/^S&P 500$/,NASDAQ:/^Nasdaq Composite$/,BRENT:/^Brent$/,MINERIO:/FEF2!/,BTC:/^BTC$/};
    const q=k=>{
      if(doPulso[k]){const x=todos.find(i=>doPulso[k].test(i.n));return x&&x.usavel!==false&&x.sessao!=='UNAVAILABLE'&&(x.atual!==false||x.sessaoData===hoje)?x.d1:null;}
      let c=null;try{c=w.DiarioPreco?.get(k,'BR')||null;}catch(_){}
      const t=Date.parse(c?.at||'');
      return c&&Number.isFinite(t)&&new Date(t).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===hoje?c.d1:null;
    };
    return RE.ligacoes(q,{passado:!b3});
  }
  function normalizarTextoRadio(texto,glossarioExtra){
    let t=String(texto||'');
    const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    const EXT={
      0:'zero',1:'um',2:'dois',3:'três',4:'quatro',5:'cinco',6:'seis',7:'sete',8:'oito',9:'nove',
      10:'dez',11:'onze',12:'doze',13:'treze',14:'quatorze',15:'quinze',16:'dezesseis',17:'dezessete',18:'dezoito',19:'dezenove',
      20:'vinte',30:'trinta',40:'quarenta',50:'cinquenta',60:'sessenta',70:'setenta',80:'oitenta',90:'noventa'
    };
    const numExt=n=>{
      const v=Number(n);
      if(!Number.isFinite(v)||v<0||v>99||!Number.isInteger(v))return String(n);
      if(EXT[v])return EXT[v];
      const d=Math.floor(v/10)*10,u=v%10;
      return EXT[d]+' e '+EXT[u];
    };
    const decExt=dec=>{
      const s=String(dec||'');
      if(s.length===2&&s[0]==='0')return 'zero '+numExt(Number(s[1]));
      const v=Number(s);
      if(Number.isInteger(v)&&v>=0&&v<=99)return numExt(v);
      return s;
    };
    // Glossário editável de pronúncia PT-BR para mercado financeiro (v1412)
    const mapas=[
      [/\(\s*proj\.?\s*([^)]+)\)/gi,', projeção de $1'],
      [/\bproj\.?(?=\s*[+−-]?\d)/gi,'projeção de '],
      [/\bproj\.(?!\w)/gi,'projeção'],
      [/\bp\.p\.(?!\w)/gi,'pontos percentuais'],
      [/\bpb\b/g,'pontos-base'],
      [/\bYoY\b/gi,'na comparação anual'],
      [/\bMoM\b/gi,'na comparação mensal'],
      [/\bQoQ\b/gi,'na comparação trimestral'],
      [/\bUSD\s*\/\s*BRL\b/gi,'dólar'],
      [/\bIBOV\b/gi,'Ibovespa'],
      [/\bS&P\s*500\b/gi,'S&P quinhentos'],
      [/\bS&P\s*fut(?:\.|\b)/gi,'futuro do S&P quinhentos'],
      [/\bNasdaq\s*fut(?:\.|\b)/gi,'futuro da Nasdaq'],
      [/\bDow\s*fut(?:\.|\b)/gi,'futuro do Dow Jones'],
      [/\bNasdaq\s*Composite\b/gi,'Nasdaq'],
      [/\bSGX\s*FEF2!?/gi,'minério de ferro em Singapura'],
      [/(?:índice\s+dólar\s*\(?\s*)?\bDXY\b\)?/gi,'índice dólar'],
      [/\bIPCA-15\b/gi,'IPCA quinze'],
      [/\bTreasury\s*10\s*anos\b/gi,'título do Tesouro americano de dez anos'],
      [/\bTreasury\s*2\s*anos\b/gi,'título do Tesouro americano de dois anos'],
      [/\bTreasuries\b/gi,'títulos do Tesouro americano'],
      [/\bTreasury\b/gi,'Tesouro americano'],
      [/\bUS10Y\b/gi,'título do Tesouro americano de dez anos'],
      [/\bUS2Y\b/gi,'título do Tesouro americano de dois anos'],
      [/\bEWZ\b/gi,'E T F brasileiro em Nova York'],
      [/(?<!petróleo )\bWTI\b/gi,'petróleo W T I'],[/\bpetróleo WTI\b/gi,'petróleo W T I'],
      [/(?<!petróleo )\bBrent\b/gi,'petróleo Brent'],
      [/\bBTC\b/gi,'Bitcoin'],
      [/\bETH\b/gi,'Ethereum'],
      [/\bSOL\b/gi,'Solana'],
      [/\bDI1\b/gi,'juros futuros'],
      [/\bCPI\b/g,'C P I'],
      [/\bPCE\b/g,'P C E'],
      [/\bFOMC\b/g,'F O M C'],
      [/\bFed\b/g,'Federal Reserve'],
      [/\(Risk-On\)/gi,''],
      [/\(Risk-Off\)/gi,''],
      [/\(ref\.\)/gi,''],
      [/\[US\]/gi,'nos Estados Unidos,'],
      [/\[BR\]/gi,'no Brasil,']
    ];
    if(Array.isArray(glossarioExtra)){
      for(const item of glossarioExtra){
        if(Array.isArray(item)&&item.length>=2)mapas.push(item);
      }
    }
    for(const [rx,rep] of mapas)t=t.replace(rx,rep);
    // Datas DD/MM -> "dia 10 de dezembro"
    t=t.replace(/\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\b/g,(_,d,m)=>'dia '+Number(d)+' de '+MESES[Number(m)-1]);
    // Percentuais com vírgula/ponto em formato falado natural (compatível com TTS PT-BR e contrato v1406)
    t=t.replace(/([+−-]\s*)?(\d*)[,.](\d+)\s*%/g,(_,sigRaw,intP,decP)=>{
      const sig=String(sigRaw||'').trim();
      const iStr=(!intP||intP==='0')?'zero':intP;
      const num=iStr+' vírgula '+decP+' por cento';
      if(sig==='+')return 'alta de '+num;
      if(sig==='-'||sig==='−')return 'queda de '+num;
      return num;
    });
    t=t.replace(/([+−-]\s*)?(\d+)\s*%/g,(_,sigRaw,intP)=>{
      const sig=String(sigRaw||'').trim();
      const iStr=intP==='0'?'zero':intP;
      if(sig==='+')return 'alta de '+iStr+' por cento';
      if(sig==='-'||sig==='−')return 'queda de '+iStr+' por cento';
      return iStr+' por cento';
    });
    // Horários naturais em português brasileiro (10:12 -> dez horas e doze minutos; 10:30 -> dez e meia; 14:00 -> quatorze horas)
    t=t.replace(/\b(\d{1,2}):00\b/g,(_,h)=>{
      const hv=Number(h);
      if(hv===12)return 'meio-dia';
      if(hv===0)return 'meia-noite';
      return numExt(hv)+' horas';
    });
    t=t.replace(/\b(\d{1,2}):30\b/g,(_,h)=>numExt(Number(h))+' e meia');
    t=t.replace(/\b(\d{1,2}):(\d{2})\b/g,(_,h,m)=>numExt(Number(h))+' horas e '+numExt(Number(m))+' minutos');
    return t.replace(/[|·•🎯🔔🧭🔗✦🎙️⏹📻🔴🗣️⏸▶🔁🕒⏳]/g,', ').replace(/\*+/g,'').replace(/\(\s*,/g,'(').replace(/,\s*,+/g,',').replace(/\s{2,}/g,' ').replace(/\s+([.,;!?])/g,'$1').trim();
  }
  function montarRoteiroLocalRadio(ed,p,m,c,futUS,agObj,topNews,alsTxt,gatTxt,pil,horaSP,formato,progKey,swLista,bomDiaEd,ctxEd){
    const swArr=Array.isArray(swLista)?swLista:[];
    const agProx=Array.isArray(agObj)?agObj:(agObj?.proximos||[]);
    const agDiv=Array.isArray(agObj)?[]:(agObj?.divulgados||[]);
    const ab=p.abertos||(typeof mercadosAbertosAgora==='function'?mercadosAbertosAgora(c,futUS):{b3Aberto:true,usAberto:true,futurosAberto:true});
    const progNome=(RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.abertura).nome;

    // v1474: cada item é narrado no tempo da sua sessão (fechamento anterior no passado, atraso dito como atraso).
    const hojeSP=(typeof w!=='undefined'&&w.DiarioSessoes?.local?.(Date.now(),'America/Sao_Paulo')?.date)||'';
    const ontemSP=hojeSP?new Date(Date.parse(hojeSP+'T12:00:00Z')-86400000).toISOString().slice(0,10):'';
    const quandoFalado=d=>!d?'no último pregão':d===hojeSP?'hoje':d===ontemSP?'ontem':'no pregão de '+d.slice(8,10)+'/'+d.slice(5,7);
    // Sem classificação central (dado antigo), índice à vista com a praça fechada é tratado como fechamento anterior.
    const semSessao=(x,grupo)=>x.sessao?x:((grupo==='us'&&/^(S&P|Nasdaq|Dow)/i.test(x.n)&&!/fut/i.test(x.n)&&!ab.usAberto)||(grupo==='br'&&/^IBOV/i.test(x.n)&&!ab.b3Aberto)||(grupo==='futuros'&&!ab.futurosAberto))?{...x,sessao:'LAST_CLOSE',atual:false}:x;
    const usar=(arr,grupo)=>(arr||[]).filter(x=>x&&x.usavel!==false).map(x=>semSessao(x,grupo));
    const fmtItem=x=>{
      const nome=normalizarTextoRadio(x.falado||x.n);
      const val=Math.abs(Number(x.d1)).toFixed(2).replace('.',',')+'%';
      const dir=x.d1>0.04?'alta de ':x.d1<-0.04?'recuo de ':'estabilidade em ';
      if(x.sessao==='LAST_CLOSE')return nome+' fechou '+quandoFalado(x.sessaoData)+' em '+dir+val;
      if(x.sessao==='DELAYED')return nome+' em '+dir+val+', cotação com atraso'+(x.atrasoMin?' de '+x.atrasoMin+' minutos':'');
      if(x.sessao==='PRE_MARKET')return nome+' em '+dir+val+' no pré-mercado';
      if(x.sessao==='AFTER_HOURS')return nome+' em '+dir+val+' no pós-mercado';
      return nome+' em '+dir+val;
    };

    // Hierarquia de notícias + filtro de duplicatas e manchetes em inglês cru
    const priorizarNoticias=txt=>{
      const brutas=String(txt||'').split(/(?:\.|\n|;)+/).map(s=>s.trim()).filter(s=>s.length>12);
      const ehIngles=s=>/\b(beats|earnings|revenue|guidance|stocks|shares|fed holds|wall street|rally|drops|surges|issues strong)\b/i.test(s)&&!/\b(de|da|do|em|para|com|que|ap[oó]s|juros|bolsa|selic|copom|d[oó]lar)\b/i.test(s);
      const pesoN=s=>{
        if(/copom|selic|fed|fomc|banco central|juros|bce|boj/i.test(s))return 6;
        if(/infla[çc]|ipca|cpi|pce|payroll|emprego|desemprego/i.test(s))return 5;
        if(/pib|gdp|pmi|varejo|atividade|produ[çc][ãa]o/i.test(s))return 4;
        if(/guerra|geopol[ií]t|tarifa|san[çc]|petr[oó]leo|opep|china/i.test(s))return 3;
        if(/lucro|balan[çc]o|receita|dividendo|xp|btg|petrobras|vale/i.test(s))return 2;
        return 1;
      };
      const pt=brutas.filter(s=>!ehIngles(s));
      const base=pt.length?pt:brutas;
      const vistos=new Set();
      const unicas=[];
      for(const s of base){
        const k=s.toLowerCase().replace(/[^a-z0-9áéíóúãõç]+/g,' ').trim().slice(0,42);
        if(!k||vistos.has(k))continue;
        vistos.add(k);
        unicas.push({s,w:pesoN(s)});
      }
      unicas.sort((a,b)=>b.w-a.w);
      return unicas.slice(0,3).map(x=>x.s);
    };

    // Agrupa agenda por data/horário e explica relevância como comentarista
    const explicarIndicador=nome=>{
      const s=String(nome||'');
      if(/copom|selic/i.test(s))return 'que define a taxa básica de juros do Brasil e orienta a curva de juros, o dólar e a bolsa brasileira';
      if(/fed|fomc|interest rate|decis[ãa]o de juros/i.test(s))return 'que define o custo global do dinheiro e costuma movimentar diretamente o dólar, os títulos do Tesouro americano e as bolsas globais';
      if(/cpi|ipca|pce|infla/i.test(s))return 'que mede a pressão inflacionária e influencia diretamente as apostas sobre os próximos passos dos bancos centrais';
      if(/payroll|emprego|desemprego/i.test(s))return 'que retrata o ritmo do mercado de trabalho e ajuda a calibrar o espaço para a política monetária';
      if(/pib|gdp|varejo|pmi/i.test(s))return 'que sinaliza o ritmo da atividade econômica e o apetite a risco nos mercados';
      return 'que merece atenção pela sensibilidade dos juros e das moedas';
    };
    const narrarAgendaGrupo=itens=>{
      if(!itens.length)return '';
      const grupos=new Map();
      for(const raw of itens){
        const m=String(raw||'').match(/^(?:(\d{2}\/\d{2})\s+)?(\d{1,2}:\d{2})\s+\[([A-Z]{2})\]\s+(.+)$/);
        if(!m){
          const k='geral';
          if(!grupos.has(k))grupos.set(k,{dia:'',hora:'',pais:'',itens:[]});
          grupos.get(k).itens.push(String(raw||''));
          continue;
        }
        const [,dia='',hora,pais,resto]=m;
        const k=(dia||'')+'|'+hora+'|'+pais;
        if(!grupos.has(k))grupos.set(k,{dia,hora,pais,itens:[]});
        grupos.get(k).itens.push(resto);
      }
      const frases=[];
      for(const g of grupos.values()){
        const local=g.pais==='US'?'nos Estados Unidos':g.pais==='BR'?'no Brasil':g.pais?('em '+g.pais):'';
        const quando=(g.dia?('no '+g.dia+', '):'')+(g.hora?('às '+g.hora):'');
        const listaNomes=g.itens.slice(0,3).join('; ');
        const contexto=explicarIndicador(listaNomes);
        frases.push((quando?(quando+' '):'')+(local?(local+', '):'')+(g.itens.length>1?'saem ':'tem ')+listaNomes+', '+contexto);
      }
      return frases.join('. Em seguida, ');
    };

    const partes=['No ar, '+progNome+' na Rádio do Pregão, agora são '+horaSP+' em Brasília.'];
    // v1493: continuidade entre edições do mesmo dia (retoma sem repetir).
    const CEd=ctxEd&&typeof w!=='undefined'?w.DiarioContextoEditorial:null;
    if(CEd&&ctxEd&&progKey!=='abertura'){
      const ant=(ctxEd.memoria||[]).slice(-1)[0];
      if(ant&&ant.manchete)partes.push('Na edição das '+ant.hora+', a Rádio destacou: '+String(ant.manchete).replace(/[.]$/,'')+'. Veja o que mudou desde então.');
    }

    if(progKey==='plantao'){
      if(swArr.length){
        const sw=swArr[0];
        const mudTxt=sw.mudanca_economica?.mudanca_efetiva?.resumo?' '+sw.mudanca_economica.mudanca_efetiva.resumo:'';
        const munTxt=sw.munger?.premissa_mais_fragil?' Pelo contraponto do Munger, '+sw.munger.premissa_mais_fragil:'';
        partes.push('Plantão econômico Schwartz: às '+(sw.hora_brasilia||'hoje')+', '+sw.fato+' '+sw.expectativa+' A surpresa ficou em '+sw.surpresa+'.'+mudTxt+' Na reação dos mercados, '+sw.reacao_atual+', com classificação de '+(sw.classificacao?.codigo||'Reação incompleta')+'. '+sw.interpretacao+' '+sw.conclusao+munTxt);
      }
      const nPrio=priorizarNoticias(topNews);
      if(nPrio.length)partes.push('Entre os destaques urgentes do noticiário, '+nPrio.join('. Além disso, ')+'.');
      if(gatTxt)partes.push(gatTxt);
      if(alsTxt)partes.push(alsTxt);
      if(p.divergencia)partes.push(p.divergencia+'.');
      if(agDiv.length)partes.push('Mais cedo na agenda, já foram divulgados: '+narrarAgendaGrupo(agDiv)+'.');
      if(agProx.length)partes.push('Nos próximos horários críticos da agenda, '+narrarAgendaGrupo(agProx)+'.');
      if(m.nome&&!/insuficiente|Sem leitura/i.test(m.nome))partes.push('Na leitura consolidada dos mercados abertos, o cenário aponta '+m.nome+'.');
      partes.push('Este foi o Plantão da Rádio do Pregão.');
      return normalizarTextoRadio(partes.join(' '));
    }

    // 1. Abertura — humor, contexto geral e tese compartilhada do Bom Dia Mercado (v1413)
    if(bomDiaEd&&typeof bomDiaEd==='object'&&bomDiaEd.tesePrincipal){
      partes.push(String(bomDiaEd.tesePrincipal).replace(/<[^>]+>/g,'').trim());
    }
    if(p.riskLabel){
      const sc=p.riskScore!=null?(p.riskScore>0?Math.abs(p.riskScore)+' pontos positivos':p.riskScore<0?Math.abs(p.riskScore)+' pontos negativos':'zero ponto'):'';
      partes.push('O termômetro global dos mercados abertos aponta '+p.riskLabel+(sc?', marcando '+sc:'')+'.');
    }

    // 2. Panorama internacional e Futuros americanos (com liderança e contexto)
    // v1710: com Nova York aberta os futuros repetem o índice; ficam de fora.
    const LIG=ctxEd?.ligacoes||[],RE=typeof w!=='undefined'?w.DiarioRadioEditorial:null;
    if(RE&&LIG.length)partes.push(LIG.slice(0,formato==='programa'?4:3).map(RE.linhaLigacao).join(' '),'Os preços mostram o movimento, não a causa.');
    const futOk=LIG.length&&ab.usAberto?[]:usar(p.futuros,'futuros'),futAgora=futOk.filter(x=>x.atual!==false);
    if(futAgora.length){
      const ord=[...futAgora].sort((a,b)=>Math.abs(Number(b.d1||0))-Math.abs(Number(a.d1||0)));
      const lider=ord[0],resto=futAgora.filter(x=>x!==lider);
      const todosPos=futAgora.every(x=>x.d1>0.02),todosNeg=futAgora.every(x=>x.d1<-0.02);
      const tom=todosPos?'em terreno positivo':todosNeg?'sob pressão vendedora':'sem direção única';
      partes.push('Nos futuros americanos, que negociam agora, os contratos operam '+tom+', liderados pelo '+fmtItem(lider)+(resto.length?', enquanto '+resto.map(fmtItem).join(' e '):'')+'.');
    }else if(futOk.length){
      partes.push('Os futuros americanos estão sem negociação neste horário. No último ajuste, '+futOk.map(fmtItem).join(' e ')+'.');
    }
    const usOk=LIG.length&&ab.usAberto?[]:usar(p.us,'us'),usAgora=usOk.filter(x=>x.atual!==false),usFech=usOk.filter(x=>x.atual===false);
    const lim=formato==='programa'?usOk.length:4;
    if(usAgora.length)partes.push((ab.usAberto?'Nas bolsas e commodities lá fora, ':'Lá fora, neste momento, ')+usAgora.slice(0,lim).map(fmtItem).join(', ')+'.');
    if(usFech.length)partes.push('Na última referência disponível, '+usFech.slice(0,lim).map(fmtItem).join(', ')+'.');
    if(futAgora.length&&usFech.some(x=>/^(S&P|Nasdaq|Dow)/i.test(x.n)))partes.push('Vale separar os períodos: os futuros mostram o movimento de agora, e os índices à vista ainda refletem o fechamento anterior.');
    if(p.cripto.length&&!LIG.some(l=>/Bitcoin/.test(l.fato))){
      const ordC=[...p.cripto].sort((a,b)=>Math.abs(Number(b.d1||0))-Math.abs(Number(a.d1||0)));
      partes.push('Já no mercado de criptomoedas, que opera vinte e quatro horas, o destaque fica para '+fmtItem(ordC[0])+(ordC.length>1?', seguido por '+ordC.slice(1).map(fmtItem).join(' e '):'')+'.');
    }

    // 3. Destaques macroeconômicos (Schwartz 2.0 + Munger)
    if(swArr.length){
      const swTxt=swArr.slice(0,2).map(sw=>{
        const mud=sw.mudanca_economica?.mudanca_efetiva?.resumo?' '+sw.mudanca_economica.mudanca_efetiva.resumo:'';
        const mun=sw.munger?.premissa_mais_fragil?' Como contraponto crítico, Munger alerta: '+sw.munger.premissa_mais_fragil:'';
        return 'No destaque macroeconômico do Schwartz, '+sw.fato+' '+sw.expectativa+' A surpresa ficou em '+sw.surpresa+'.'+mud+' Classificação da reação: '+(sw.classificacao?.codigo||'Reação incompleta')+'. '+sw.conclusao+mun;
      }).join(' ');
      partes.push(swTxt);
    }

    // 4. Brasil
    const brOk=usar(p.br,'br').filter(x=>!(x.n==='IBOV'&&LIG.some(l=>/Ibovespa/.test(l.fato)))&&!(x.n==='USD/BRL'&&LIG.some(l=>/contra o real/.test(l.fato))));
    if(brOk.length){
      const ibv=brOk.find(x=>x.n==='IBOV'&&x.atual!==false),dol=brOk.find(x=>x.n==='USD/BRL'&&x.atual!==false);
      if(ab.b3Aberto&&ibv&&dol&&ibv.d1>0&&dol.d1<0){
        partes.push('Voltando ao Brasil, com a B3 em negociação, o pregão mostra apetite a risco, com '+fmtItem(ibv)+' e '+fmtItem(dol)+'.');
      }else{
        partes.push((ab.b3Aberto?'Voltando ao Brasil, com a B3 aberta, ':(typeof RADIO_SEM_PREGAO!=='undefined'&&RADIO_SEM_PREGAO.has(progKey))?'Voltando ao Brasil, sem pregão na B3 hoje, ':'Voltando ao Brasil, com a B3 fechada neste horário, ')+brOk.map(fmtItem).join(' e ')+'.');
      }
    }

    // v1493: pontos do Ibov, sentimento e estudos, só com o que o app já mediu.
    if(CEd&&ctxEd){
      for(const l of CEd.linhasContribuicao(ctxEd.contribuicao))partes.push(l);
      const ibvVar=(p.br||[]).find(x=>x&&x.n==='IBOV'&&x.atual!==false)?.d1;
      for(const l of CEd.linhasSentimento(ctxEd.sentimento,Number(ibvVar)))partes.push(l);
      for(const e of (ctxEd.estudos||[]))partes.push('Como contexto, e não previsão: '+e.frase);
    }
    const nPrio=priorizarNoticias(topNews);
    if(nPrio.length)partes.push('No noticiário prioritário do dia, o foco recai sobre '+nPrio.join('. Também entra no radar: ')+'.');
    if(p.divergencia)partes.push('Um ponto de atenção técnica é que '+p.divergencia+'.');
    if(gatTxt)partes.push(gatTxt);
    if(alsTxt)partes.push(alsTxt);

    // 5. Agenda econômica apresentada como comentarista
    if(RE&&agObj?.surpresas?.length&&!swArr.length)partes.push(agObj.surpresas.slice(0,3).map(RE.linhaSurpresa).join(' '));
    else if(agDiv.length&&!swArr.length)partes.push('Mais cedo na agenda econômica, '+narrarAgendaGrupo(agDiv)+'.');
    if(agProx.length)partes.push('Olhando para a agenda econômica à frente, '+narrarAgendaGrupo(agProx)+'.');

    if(CEd&&ctxEd&&progKey==='fechamento')for(const l of CEd.linhasRetrospectiva(ctxEd.hipoteses))partes.push(l);
    // 6. O que observar + fechamento
    const riscoEd=bomDiaEd&&typeof bomDiaEd==='object'&&bomDiaEd.riscoPrincipal?(' '+String(bomDiaEd.riscoPrincipal).replace(/<[^>]+>/g,'').trim()):'';
    partes.push((LIG.length?(ab.b3Aberto?'Até o fim da sessão, ':'Na próxima sessão, ')+'vale ver se o Ibovespa e o dólar sustentam esse comportamento: se sustentarem, a leitura ganha força; se virarem, ela perde valor.':'')+riscoEd+' Você ouviu a Rádio do Pregão do Diário de Trader, com gestão de risco sempre e bons negócios.');
    return normalizarTextoRadio(partes.join(' '));
  }
  async function reproduzirTextoRadio(roteiro,voz,myTok,ctrl,audioEl){
    let jwt='';
    try{if(typeof tok==='function')await tok();jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';}catch(_){}
    if(myTok!==state.radioToken)return;
    if(jwt.length>=40){
      let a=null;
      try{
        const partes=pedacosRadio(roteiro);
        const blobs=await Promise.all(partes.map(part=>buscarTrechoVozRadio(part,voz,jwt,AbortSignal.any([ctrl.signal,AbortSignal.timeout(100000)]))));
        if(myTok!==state.radioToken)return;
        const finalBlob=blobs.length>1?await juntarWavRadio(blobs):blobs[0];
        if(myTok!==state.radioToken)return;
        const u=URL.createObjectURL(finalBlob);
        a=audioEl||new Audio();
        a.muted=false;
        a.preload='auto';
        a.src=u;
        a.playbackRate=state.falaVel||1;
        a.onloadedmetadata=()=>{if(state.radioToken===myTok){state.radioDur=Number.isFinite(a.duration)?a.duration:0;atualizarBarraRadio();}};
        a.ontimeupdate=()=>{if(state.radioToken===myTok){state.radioCur=a.currentTime||0;if(Number.isFinite(a.duration))state.radioDur=a.duration;atualizarBarraRadio();}};
        a.onended=()=>{if(state.radioToken===myTok){pararRadio();repaint();}};
        a.onerror=()=>{if(state.radioToken===myTok){pararRadio();state.radioErro='O aparelho não conseguiu tocar o áudio gerado. Toque em Ouvir novamente.';repaint();}};
        try{a.load();}catch(_){}
        state.radioAudio=a;
        state.radioAudioUrl=u;
        state.radioAudioBlob=finalBlob;
        state.radioTgStatus='';
        state.radioFonte='neural';
        state.radioErro='';
        radioHistoricoAtualizarStatus('ok');
      }catch(e){
        if(myTok!==state.radioToken)return;
        a=null;
        state.radioErro=String(e?.name==='TimeoutError'?'A voz neural demorou demais para responder.':e?.message||'Voz neural indisponível');
      }
      if(a){
        state.radioBusy=false;
        state.falando=true;
        state.pausado=false;
        state.radioCur=0;
        repaint();
        try{
          await a.play();
          if(myTok===state.radioToken&&state.radioEsperaToque){state.radioEsperaToque=false;repaint();}
        }catch(_){
          // v1504: o iPhone pode barrar o play automático depois da espera. O áudio já está pronto:
          // fica parado no zero e toca com um toque, em vez de cair na voz do aparelho (que fica muda no iOS).
          if(myTok!==state.radioToken)return;
          state.pausado=true;
          state.radioEsperaToque=true;
          repaint();
        }
        return;
      }
    }else{
      state.radioErro='Entre na sua conta para ouvir a voz neural da Rádio.';
    }
    if(myTok!==state.radioToken)return;
    state.radioBusy=false;
    if('speechSynthesis' in w){
      try{
        w.speechSynthesis.cancel();
        const u=new SpeechSynthesisUtterance(roteiro);
        const voices=w.speechSynthesis.getVoices?.()||[];
        const pt=voices.find(v=>/^pt[-_]BR/i.test(v.lang)&&/daniel|luciana|maria|google|natural|enhanced|premium/i.test(v.name))||voices.find(v=>/^pt[-_]BR/i.test(v.lang));
        if(pt)u.voice=pt;
        u.lang='pt-BR';u.rate=state.falaVel||1;
        u.onend=u.onerror=()=>{if(state.radioToken===myTok){state.falando=false;state.pausado=false;repaint();}};
        state.radioFonte='local';
        if(state.radioErro)state.radioErro+=' Tocando com a voz do aparelho.';
        radioHistoricoAtualizarStatus('local');
        state.falando=true;
        state.pausado=false;
        state.radioDur=0;state.radioCur=0;
        repaint();
        w.speechSynthesis.speak(u);
        return;
      }catch(_){}
    }
    radioHistoricoAtualizarStatus('falha_audio');
    state.falando=false;
    state.pausado=false;
    repaint();
  }
  async function reproduzirDoHistoricoRadio(idx){
    const hist=radioHistoricoLer();
    const item=idx==='atual'
      ?(state.radioRoteiro?{roteiro:state.radioRoteiro,manchete:state.radioManchete,voz:radioVozAtual(),programa:state.radioPrograma}:hist[0]||null)
      :(hist[idx]||(idx===0&&state.radioRoteiro?{roteiro:state.radioRoteiro,manchete:state.radioManchete,voz:radioVozAtual(),programa:state.radioPrograma}:null));
    if(!item||!item.roteiro)return;
    pararRadio();
    const myTok=state.radioToken;
    const ctrl=new AbortController();
    state.radioCtrl=ctrl;
    state.radioBusy=true;
    state.radioAudioBlob=null;
    state.radioTgStatus='';
    state.radioErro='';
    state.radioRoteiro=item.roteiro;
    state.radioManchete=item.manchete||'';
    let audioEl=null;
    try{
      audioEl=new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
      audioEl.muted=true;
      const pr=audioEl.play();
      if(pr&&typeof pr.then==='function')pr.then(()=>{try{audioEl.pause();audioEl.muted=false;}catch(_){}}).catch(()=>{try{audioEl.muted=false;}catch(_){}});
    }catch(_){audioEl=null;}
    repaint();
    await reproduzirTextoRadio(item.roteiro,item.voz||radioVozAtual(),myTok,ctrl,audioEl);
  }
  async function tocarRadioPregao(ed){
    pararRadio();
    const myTok=state.radioToken;
    const ctrl=new AbortController();
    state.radioCtrl=ctrl;
    state.radioBusy=true;
    state.radioAudioBlob=null;
    state.radioTgStatus='';
    state.radioManchete='';
    state.radioRoteiro='';
    state.radioErro='';
    state.radioCur=0;state.radioDur=0;
    let audioEl=null;
    try{
      audioEl=new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
      audioEl.muted=true;
      const pr=audioEl.play();
      if(pr&&typeof pr.then==='function')pr.then(()=>{try{audioEl.pause();audioEl.muted=false;}catch(_){}}).catch(()=>{try{audioEl.muted=false;}catch(_){}});
    }catch(_){audioEl=null;}
    repaint();

    const formato=radioFormatoAtual();
    const progKey=radioProgramaAtual(ed);
    const progMeta=RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.abertura;
    const c=w.DiarioSessoes?.context(),futUS=futurosEuaStatus(),p=pulsoDoisMercados(),m=mercadoPlan(),pil=pilulaDia();
    const horaSP=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
    const horaNY=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/New_York'});
    if(!state.dadosSaiu&&typeof request==='function'){
      try{const ds=await request('/v1/dados-saiu',AbortSignal.any([ctrl.signal,AbortSignal.timeout(5000)]));if(ds&&Array.isArray(ds.itens))state.dadosSaiu=ds;}catch(_){}
      if(myTok!==state.radioToken)return;
    }
    // v1492: preços desta edição (o mesmo Pulso que a Rádio lê) conferem as hipóteses das edições anteriores.
    const precosRadio={};
    try{for(const x of [...(p.br||[]),...(p.us||[]),...(p.futuros||[]),...(p.cripto||[])]){if(x&&x.n&&Number(x.px)>0&&x.usavel!==false&&x.sessao!=='UNAVAILABLE'){const t=Date.parse(x.priceAt||'');precosRadio[x.n]={px:Number(x.px),at:Number.isFinite(t)?t:Date.now(),fonte:x.fonte||'Pulso do app'};}}}catch(_){}
    try{w.DiarioRadioHipoteses?.conferir(precosRadio);}catch(_){}
    // v1493: contexto editorial (edições anteriores do dia, pontos do Ibov, estudos e sentimento), só com dado existente.
    let ctxEd={};
    try{
      const CE=w.DiarioContextoEditorial;
      if(CE){
        const agoraMs=Date.now(),hojeSP=new Date(agoraMs).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
        const memoria=CE.memoriaEdicoes(radioHistoricoLer(),agoraMs,progKey);
        const hipoteses=CE.hipotesesDoDia(agoraMs);
        let contribuicao=null;
        if(progKey!=='abertura'&&w.DiarioIndicesB3?.contribuicaoIbov){
          try{
            const r=await w.DiarioIndicesB3.contribuicaoIbov(AbortSignal.any([ctrl.signal,AbortSignal.timeout(6000)]));
            if(r&&r.at&&new Date(r.at).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})===hojeSP)contribuicao=CE.contribuicao(r.calc,r);
          }catch(_){}
        }
        const sentimento=await CE.sentimento(agoraMs).catch(()=>null);
        const estudos=CE.estudosDoDia(state.agenda?.eventos||[],progKey,agoraMs);
        ctxEd={memoria,hipoteses,contribuicao,estudos,sentimento};
      }
    }catch(_){}
    if(myTok!==state.radioToken)return;
    try{ctxEd.ligacoes=ligacoesRadio(p);}catch(_){}
    let hipotesesIA=[];
    const swSel=obterAnalisesSchwartzRadio(progKey);
    const agSel=selecionarAgendaRadio(ed,c);
    const agEvs=agSel.proximos;
    let alsTxt='',alsArr=[];
    try{const als=typeof w.DiarioAlertasDisparados==='function'?w.DiarioAlertasDisparados():[];if(als.length){alsArr=als.slice(0,2).map(a=>a.tk+' '+a.msg);alsTxt='Alertas disparados: '+alsArr.join('. ')+'. ';}}catch(_){}
    let gatTxt='',gatArr=[];
    try{
      const ts=JSON.parse(localStorage.getItem('diario-teses-v873')||'[]');
      for(const t of (Array.isArray(ts)?ts:[])){
        if(!t||t.status!=='ativa'||!t.tk)continue;
        const cot=cotacaoApp(t.tk),px=cot?.px;if(!(px>0))continue;
        const ent=Number(t.entrada),alv=Number(t.alvo),stp=Number(t.stop);
        if(stp>0&&px<=stp)gatArr.push(t.tk+' atingiu stop');
        else if(alv>0&&px>=alv)gatArr.push(t.tk+' atingiu preço-alvo');
        else if(ent>0&&px<=ent)gatArr.push(t.tk+' na zona de entrada');
      }
      if(gatArr.length)gatTxt='Gatilhos nas suas teses: '+gatArr.slice(0,2).join(', ')+'. ';
    }catch(_){}
    const topNewsArr=timeline().filter(e=>e.prioridade==='alta').slice(0,5).map(e=>tit(e));
    const topNews=topNewsArr.join('. ');

    let roteiro='';
    let manchete=p.riskLabel?(progMeta.nome+' · '+p.riskLabel):progMeta.nome;
    let jwt='';
    try{if(typeof tok==='function')await tok();jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';}catch(_){}
    if(myTok!==state.radioToken)return;

    if(jwt.length>=40){
      try{
        const fmtPx=x=>{const v=Number(x?.px);if(!(v>0))return '';if(x.n==='USD/BRL')return 'R$ '+v.toFixed(2).replace('.',',');if(/^(IBOV|S&P|Nasdaq|Dow|BTC)/i.test(x.n))return Math.round(v).toLocaleString('pt-BR');return v.toFixed(2).replace('.',',');};
        // v1474: cada cotação leva sessão, data e rótulo; sem horário confirmado não vai para a narrativa.
        const mapArr=arr=>arr.filter(x=>x&&x.usavel!==false).map(x=>({n:x.n,falado:x.falado||'',px:fmtPx(x),var:(x.d1>=0?'+':'')+Number(x.d1).toFixed(2).replace('.',',')+'%',
          sessao:x.sessao||'',data:x.sessaoData||'',rotulo:x.rotulo||'',agora:x.atual!==false,atrasoMin:x.atrasoMin||0,tempoReal:x.tempoReal===true}));
        const ltRadio=leituraPulso(p),narr=w.DiarioEstadoMercado&&ltRadio?w.DiarioEstadoMercado.paraNarrativa(ltRadio):null;
        const payload={
          edicao:ed,programa:progKey,formato,estilo:'bloomberg',horaSP,horaNY,proximoPregao:c?.b3?.nextDate||'',
          sessao:{b3:c?.b3?.state||'—',us:c?.us?.state||'—',futuros:futUS.label},
          estadoMercado:narr,abertos:{b3:!!p.abertos?.b3Aberto,euaVista:!!p.abertos?.usAberto,euaEstendido:!!p.abertos?.usEstendido,futurosEua:!!p.abertos?.futurosAberto},
          humor:{label:p.riskLabel||'',score:p.riskScore,contexto:p.riskContext||''},
          divergencia:p.divergencia||'',
          br:mapArr(p.br),us:mapArr(p.us),futuros:mapArr(p.futuros||[]),cripto:mapArr(p.cripto),
          ligacoes:ctxEd.ligacoes||[],surpresas:agSel.surpresas||[],
          analisesSchwartz:swSel.lista,
          agenda:agSel.proximos,agendaProximos:agSel.proximos,agendaDivulgados:agSel.divulgados,
          noticias:topNewsArr,gatilhos:gatArr.slice(0,3),alertas:alsArr,
          ...(w.DiarioContextoEditorial?.paraRadio(ctxEd)||{})
        };
        const r=await w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-radio',{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
          headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+jwt},
          body:JSON.stringify(payload),
          signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(34000)])
        });
        const j=await r.json().catch(()=>({}));
        if(r.ok&&j.ok&&j.roteiro){
          // v1474: guarda final no app (vale também para worker antigo): texto que contradiz o estado dos mercados não vira áudio.
          const guarda=w.DiarioEstadoMercado&&ltRadio?w.DiarioEstadoMercado.validarTexto(j.roteiro,ltRadio):{ok:true};
          if(guarda.ok){
            roteiro=normalizarTextoRadio(w.DiarioRadioEditorial?w.DiarioRadioEditorial.limparFala(j.roteiro):j.roteiro);
            if(j.manchete)manchete=j.manchete;
            if(Array.isArray(j.hipoteses))hipotesesIA=j.hipoteses;
          }else{try{console.warn('[Rádio] roteiro descartado pela inteligência central',guarda.violacoes);}catch(_){}}
        }
      }catch(_){}
    }
    if(myTok!==state.radioToken)return;
    if(!roteiro)roteiro=montarRoteiroLocalRadio(ed,p,m,c,futUS,agSel,topNews,alsTxt,gatTxt,pil,horaSP,formato,progKey,swSel.lista,undefined,ctxEd);
    const voz=radioVozAtual();
    state.radioRoteiro=roteiro;
    state.radioManchete=manchete;
    radioHistoricoSalvar({
      id:progKey+':'+(swSel.lista.map(x=>x.chave_idempotencia).filter(Boolean).join('|')||Date.now()),
      indicadorIds:swSel.lista.map(x=>x.id).filter(Boolean),
      hora:horaSP,programa:progKey,programaNome:progMeta.nome,formato,voz,manchete,roteiro,
      usaSchwartz:swSel.lista.length>0,
      schwartzResumo:swSel.lista.map(x=>({id:x.id,indicador:x.indicador,hora:x.hora_brasilia,classificacao:x.classificacao?.codigo||''})),
      statusAudio:'gerando',
      em:new Date().toISOString()
    });
    try{if(hipotesesIA.length)w.DiarioRadioHipoteses?.registrar(hipotesesIA,{edicao:progKey,programaNome:progMeta.nome,hora:horaSP,origem:'ia',precos:precosRadio});}catch(_){}
    await reproduzirTextoRadio(roteiro,voz,myTok,ctrl,audioEl);
  }
  function briefing() {
    const m=mercadoPlan(),context=w.DiarioSessoes?.context(),
      hot=w.DiarioInterpretacao?.prioritize(timeline(),context,Date.now(),context?.anchorAt?Date.parse(context.anchorAt):undefined)||
        timeline().filter(e=>e.prioridade==='alta');
    const mine=relacionados().filter(e=>e.prioridade==='alta');
    const edAuto=edicaoAuto(context),ed=state.edicaoManual||edAuto;
    const futUS=futurosEuaStatus();
    const META={
      fimdesemana:{
        rot:'📅 Fim de semana',
        titulo:futUS.aberto?'Edição de Fim de Semana · Futuros EUA Abertos':'Edição de Fim de Semana · Preparação da Semana',
        foco:futUS.aberto?'Futuros americanos (CME Globex) já estão abertos! Acompanhe S&P 500, Nasdaq, commodities e cripto (24/7) como termômetro para a abertura da B3 amanhã.':'B3 e Wall Street fechados. Acompanhe cripto (24/7), o último fechamento e a agenda da próxima semana.',
        cta:futUS.aberto?'✦ Analisar abertura dos Futuros & semana com a Áurea':'✦ Preparar a semana com a Áurea'
      },
      /* v1805: com a B3 já em pregão, a Manhã não se chama mais "Pré-abertura" (o título segue a sessão de agora). */
      manha:(()=>{const b3=context?.b3?.state,us=context?.us?.state,b3Ab=b3==='regular'||b3==='leilao',usAb=us==='regular';
        return {rot:'🌅 Manhã',titulo:b3Ab?(usAb?'Edição da Manhã · B3 & EUA em pregão':'Edição da Manhã · B3 aberta & pré-mercado EUA'):'Edição da Manhã · Pré-abertura B3 & EUA',
          foco:b3Ab?'B3 já em negociação: primeira hora do pregão, exterior, futuros EUA, dólar, agenda macro e ativos da sua carteira.':'Preparação antes dos pregões: exterior, futuros EUA, dólar, agenda macro e ativos da sua carteira.',cta:'✦ Gerar resumão da Manhã com a Áurea'};})(),
      meiodia:{rot:'☀️ Meio-dia',titulo:'Edição do Meio-dia · Pulso B3 & Wall Street',foco:'B3 e EUA em negociação simultânea: direção intraday, fluxo e notícias que estão mexendo.',cta:'✦ Gerar resumão do Meio-dia com a Áurea'},
      fechamento:{rot:'🌙 Fechamento',titulo:'Edição de Fechamento · Balanço B3 & EUA',foco:'Resumo do dia nos dois mercados e o que já entra no radar para a próxima sessão.',cta:'✦ Gerar resumão de Fechamento com a Áurea'}
    };
    const info=META[ed]||META.manha;
    const stNome=x=>({regular:'Aberto',pre:'Pré-mercado',post:'Pós-mercado',fechado:'Fechado',leilao:'Leilão'}[x]||'—');
    const b3St=stNome(context?.b3?.state),usSt=stNome(context?.us?.state);
    const pulso=pulsoDoisMercados();
    const agSelBrief=selecionarAgendaRadio(ed,context);
    const agEvs=agSelBrief.schwartz;
    const keys=edAuto==='fimdesemana'?['fimdesemana','manha','meiodia','fechamento']:['manha','meiodia','fechamento'];
    const pills='<div class="aurea-ed-bar" style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 8px" role="tablist" aria-label="Edições da Áurea">'+
      keys.map(k=>'<button type="button" role="tab" aria-selected="'+(ed===k)+'" data-aurea-edicao="'+k+'" style="padding:4px 10px;border-radius:999px;font-size:11.5px;cursor:pointer;border:1px solid '+(ed===k?'rgba(201,166,107,.75)':'rgba(255,255,255,.14)')+';background:'+(ed===k?'rgba(201,166,107,.16)':'transparent')+';color:inherit;font-weight:'+(ed===k?'700':'500')+'">'+META[k].rot+(k===edAuto?' · agora':'')+'</button>').join('')+
      '</div>';
    const relogio='<p class="mut sm" style="margin:0 0 6px">B3: <b>'+escape(b3St)+'</b> · NYSE/Nasdaq: <b>'+escape(usSt)+'</b> · Futuros EUA: <b'+(futUS.aberto?' style="color:#10B981"':'')+'>'+escape(futUS.label)+'</b>'+(context?.b3?.nextDate?' · Próxima B3: '+escape(br(context.b3.nextDate)):'')+'</p>';
    const liveParts=aureaPulsoV1027(pulso,m);
    let gatilhosLine='';
    try{
      const ts=JSON.parse(localStorage.getItem('diario-teses-v873')||'[]');
      const hits=[];
      for(const t of (Array.isArray(ts)?ts:[])){
        if(!t||t.status!=='ativa'||!t.tk)continue;
        const c=cotacaoApp(t.tk),px=c?.px;if(!(px>0))continue;
        const ent=Number(t.entrada),alv=Number(t.alvo),stp=Number(t.stop);
        if(stp>0&&px<=stp)hits.push(t.tk+' atingiu stop/invalidação (R$ '+px.toFixed(2).replace('.',',')+')');
        else if(alv>0&&px>=alv)hits.push(t.tk+' atingiu preço-alvo (R$ '+px.toFixed(2).replace('.',',')+')');
        else if(ent>0&&px<=ent)hits.push(t.tk+' na zona de entrada (R$ '+px.toFixed(2).replace('.',',')+')');
      }
      if(hits.length)gatilhosLine='<p class="sm" style="margin:6px 0;padding:7px 9px;border-radius:8px;border:1px solid rgba(201,166,107,.55);background:rgba(201,166,107,.11)"><b>🎯 Gatilhos das suas Teses:</b> '+escape(hits.slice(0,3).join(' · '))+'</p>';
    }catch(_){}
    let alertasLine='';
    try{
      const als=typeof w.DiarioAlertasDisparados==='function'?w.DiarioAlertasDisparados():[];
      if(als.length)alertasLine='<p class="sm" style="margin:6px 0;padding:7px 9px;border-radius:8px;border:1px solid rgba(16,185,129,.55);background:rgba(16,185,129,.1)"><b>🔔 Alertas Disparados:</b> '+escape(als.slice(0,3).map(a=>a.tk+' ('+a.msg+')').join(' · '))+'</p>';
    }catch(_){}
    const schwartzLine=agEvs.length?'<p class="sm" style="margin:4px 0"><b>S · Schwartz (Agenda BR/EUA):</b> '+escape(agEvs.join(' · '))+'</p>':'';
    const top=hot.slice(0,3).map(e=>{
      const data=when(e.ultimaAtualizacao),fonte=e.fontes?.find(f=>/^https:\/\/|^http:\/\//.test(f?.url));
      return '<li>'+tag(oficial(e)?'fato':'publicada')+'<b>'+escape(e.titulo||'Acontecimento publicado')+'</b>'+
        '<small> · '+escape(data)+' · '+escape(fonte?.nome||'Fonte não informada')+
        ' · efeito nos ativos depende de confirmação.</small></li>';
    }).join('')||'<li>Não há acontecimentos recentes com fontes identificadas.</li>';
    const vel=state.falaVel||1;
    return '<div class="v810-intel-brief">'+pills+'<h3 style="margin:2px 0 4px">'+info.titulo+'</h3>'+relogio+
      '<div data-aurea-live="risk" style="display:contents">'+liveParts.risk+'</div>'+gatilhosLine+alertasLine+'<div data-aurea-live="chips" style="display:contents">'+liveParts.chips+'</div>'+schwartzLine+
      '<p class="mut sm" data-aurea-live="summary" style="margin:6px 0">'+liveParts.summary+'</p>'+
      (context?.warning?'<p class="mut sm">'+escape(context.warning)+'</p>':'')+
      (()=>{
        const vozSel=radioVozAtual(),vozMeta=RADIO_VOZES[vozSel]||RADIO_VOZES.Charon;
        const fmtSel=radioFormatoAtual(),fmtNome=fmtSel==='programa'?'Programa':'Boletim';
        const progKey=radioProgramaAtual(ed),progMeta=RADIO_PROGRAMAS[progKey]||RADIO_PROGRAMAS.abertura;
        const hist=radioHistoricoLer();
        const swHoje=obterAnalisesSchwartzRadio(progKey);
        const aoVivo=state.falando&&!state.pausado;
        const badgeCor=aoVivo?'#EF4444':state.pausado?'#C9A66B':'var(--gold,#C9A66B)';
        const badgeTxt=state.radioBusy?'⏳ SINTONIZANDO':aoVivo?'🔴 AO VIVO':state.pausado?'⏸ PAUSADO':'📻 ESTÚDIO';
        const pctProg=state.radioDur>0?Math.max(0,Math.min(100,(state.radioCur/state.radioDur)*100)):0;
        const progPills=radioProgramasDisponiveis(context).map(k=>[k,RADIO_PROGRAMAS[k]]).map(([k,v])=>
          '<button type="button" data-aurea-prog="'+k+'" style="padding:3px 9px;border-radius:999px;font-size:11px;cursor:pointer;border:1px solid '+(progKey===k?'rgba(201,166,107,.8)':'rgba(128,128,128,.28)')+';background:'+(progKey===k?'rgba(201,166,107,.16)':'transparent')+';color:inherit;font-weight:'+(progKey===k?'700':'500')+'">'+v.curto+'</button>'
        ).join('');
        const histHtml=state.radioHistAberto?('<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(201,166,107,.2)">'+
          (hist.length?hist.slice(0,6).map((h,idx)=>
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid rgba(128,128,128,.12)">'+
              '<div style="min-width:0;flex:1"><div class="sm" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+escape(h.programaNome||'Rádio')+' · '+escape(h.hora||'')+(h.usaSchwartz?' · <span style="color:var(--gf-amb-tx,#C9A66B)">🧠 Schwartz</span>':'')+'</div>'+
              '<div class="mut sm" style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+escape(h.manchete||'')+'</div></div>'+
              '<button type="button" class="btn s" data-aurea-replay="'+idx+'" style="padding:3px 8px;font-size:11px;flex-shrink:0">▶ Ouvir</button>'+
            '</div>'
          ).join(''):'<p class="mut sm" style="margin:0">Nenhuma transmissão gravada ainda.</p>')+
        '</div>'):'';
        const playerCard='<div data-radio-player="1" style="margin:10px 0;padding:11px 12px;border-radius:12px;border:1px solid '+(aoVivo?'rgba(239,68,68,.45)':'rgba(201,166,107,.38)')+';background:'+(aoVivo?'rgba(239,68,68,.06)':'rgba(201,166,107,.06)')+'">'+
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">'+
            '<span style="font-size:11px;font-weight:800;letter-spacing:.05em;color:'+badgeCor+'">'+badgeTxt+' · RÁDIO DO PREGÃO 2.0</span>'+
            '<span class="mut sm" style="font-size:11.5px">'+(swHoje.lista.length?'<span style="color:var(--gf-amb-tx,#C9A66B);font-weight:700;margin-right:6px">'+(swHoje.plantaoElegivel?'⚡ Plantão Schwartz':'🧠 Schwartz ('+swHoje.lista.length+')')+'</span>':'')+'🎙️ '+escape(vozMeta.label)+'</span>'+
          '</div>'+
          '<div style="font-size:13.5px;font-weight:700;margin-bottom:2px">'+escape(progMeta.nome)+'</div>'+
          '<div class="mut sm" style="font-size:12px;margin-bottom:8px">'+escape(state.radioManchete||progMeta.desc)+'</div>'+
          /* v1815: fatos da pauta única (os mesmos números do Bom Dia e das Notícias); sem pauta, não aparece. */
          (()=>{try{w.DiarioPauta?.abrir?.('home');return w.DiarioPauta?.bloco?.({areas:['exterior','brasil','juros'],max:8})||'';}catch(_){return '';}})()+
          '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px" role="group" aria-label="Programação da Rádio">'+progPills+'</div>'+
          '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'+
            '<div data-aurea-seek="1" style="flex:1;height:6px;border-radius:999px;background:rgba(128,128,128,.24);overflow:hidden;cursor:pointer"><div data-radio-fill="1" style="height:100%;width:'+pctProg.toFixed(1)+'%;background:'+(aoVivo?'#10B981':'#C9A66B')+';transition:width .2s linear"></div></div>'+
            '<span data-radio-time="1" class="mut sm" style="font-size:11px;font-variant-numeric:tabular-nums;min-width:68px;text-align:right">'+fmtTempoRadio(state.radioCur)+' / '+fmtTempoRadio(state.radioDur)+'</span>'+
          '</div>'+
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'+
            '<button type="button" class="btn s" data-aurea-ouvir="'+ed+'" style="font-weight:700;'+(aoVivo?'border-color:#EF4444;color:#EF4444':'border-color:var(--gf-amb-tx,#C9A66B)')+'">'+(state.radioBusy?'⏳ Sintonizando…':state.falando?'⏹ Encerrar':'🎙️ Iniciar Transmissão')+'</button>'+
            (state.falando?'<button type="button" class="btn s" data-aurea-pausar="1"'+(state.radioEsperaToque?' style="font-weight:700;border-color:#10B981;color:#10B981"':'')+'>'+(state.radioEsperaToque?'▶ Tocar':state.pausado?'▶ Retomar':'⏸ Pausar')+'</button>':'')+
            (state.radioRoteiro&&!state.radioBusy?'<button type="button" class="btn s" data-aurea-replay="atual" title="Ouvir novamente sem gerar novo roteiro">🔁 Ouvir novamente</button>':'')+
            '<button type="button" class="btn s" data-aurea-formato="1" title="Alternar entre Boletim curto e Programa completo">📻 '+fmtNome+'</button>'+
            '<button type="button" class="btn s" data-aurea-vel="1" title="Velocidade da Rádio">'+vel+'x</button>'+
            '<button type="button" class="btn s" data-aurea-voz="1" title="Trocar apresentador">🗣️ '+escape(vozMeta.curto)+'</button>'+
            (state.radioRoteiro?'<button type="button" class="btn s" data-aurea-roteiro="1">'+(state.radioVerRoteiro?'Ocultar roteiro':'Roteiro')+'</button>':'')+
            '<button type="button" class="btn s" data-aurea-tg="'+ed+'"'+(state.radioTgStatus==='enviando'?' disabled':'')+' title="'+escape(state.radioTgErro||'Enviar o áudio desta edição para o Telegram')+'" style="'+(state.radioTgStatus==='ok'?'border-color:#10B981;color:#10B981':state.radioTgStatus==='erro'?'border-color:#EF4444;color:#EF4444':'')+'">'+(state.radioTgStatus==='enviando'?'⏳ Enviando…':state.radioTgStatus==='ok'?'✓ No Telegram':state.radioTgStatus==='erro'?'⚠️ Tentar Telegram':'✈️ Telegram')+'</button>'+
            '<button type="button" class="btn s" data-aurea-hist="1">🕒 Histórico'+(hist.length?' ('+hist.length+')':'')+'</button>'+
          '</div>'+
          (state.radioErro?'<p class="mut sm" data-radio-erro="1" style="margin:6px 0 0;color:var(--gf-amb-tx,#F59E0B)">'+escape(state.radioErro)+'</p>':'')+
          (state.radioEsperaToque?'<p class="mut sm" style="margin:6px 0 0;color:#10B981">Áudio pronto. Toque em ▶ Tocar.</p>':'')+
          (state.radioTgStatus==='erro'&&state.radioTgErro?'<p class="mut sm" style="margin:6px 0 0;color:#EF4444">'+escape(state.radioTgErro)+'</p>':'')+
          (state.radioVerRoteiro&&state.radioRoteiro?'<p class="mut sm" style="margin:8px 0 0;padding-top:8px;border-top:1px solid rgba(201,166,107,.2);line-height:1.58">'+escape(state.radioRoteiro)+'</p>':'')+
          histHtml+
          (()=>{try{return w.DiarioRadioHipoteses?.html?.()||'';}catch(_){return '';}})()+
        '</div>';
        return '<div style="margin:10px 0 8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn s" data-aurea-resumao="'+ed+'"'+(state.resumaoBusy?' disabled aria-busy="true"':'')+'>'+(state.resumaoBusy?'Gerando resumão…':info.cta)+'</button>'+
          '<button type="button" class="btn s" data-aurea-foco="1" style="'+(state.modoFoco?'border-color:#C9A66B;color:var(--gf-amb-tx,#C9A66B);font-weight:700':'')+'">'+(state.modoFoco?'🎯 Foco ON':'🎯 Modo Foco')+'</button></div>'+playerCard;
      })()+
      (state.resumaoEd===ed&&state.resumaoHtml?'<div data-aurea-resumo-gerado style="margin:12px 0 6px;padding-top:12px;border-top:1px solid rgba(201,166,107,.28)">'+state.resumaoHtml+'</div>':'')+
      (state.modoFoco?'':'<details><summary>Fatos publicados, hipóteses e fontes · '+mine.length+' ligados aos seus ativos</summary>'+
      '<ul class="v810-intel-events">'+top+'</ul>'+
      (hot.length?'<div><b>Hipóteses condicionadas</b></div>'+
        hot.slice(0,2).map(e=>'<p class="mut sm">'+tag('cenario')+escape(transmissao(e))+
        ' — cenário condicionado, não atribuição comprovada de causalidade.</p>').join(''):'')+
      '<p class="mut sm">'+escape(m.motivo)+'</p></details>'+memoriaPrevisao(context))+'</div>';
  }
  function agenda() {
    const events=timeline().filter(e=>e.tema==='politica_economica'&&importante(e)).slice(0,5);
    return reacoesHtml()+'<div><b>Eventos que movem o mercado</b> <span class="mut sm">Surpresa = Realizado − Consenso, só quando a fonte traz os três.</span></div>'+rowsEvent(events,5);
  }

  function noticias() {
    const pushAtivo=typeof NP!=='undefined' && NP.on?.intel===true;
    const todas=timeline(),c=w.DiarioSessoes?.context(),fase=w.DiarioSessaoVisual?.manual?.()||c?.phase;
    /* v838: no pregão, primeiro o que toca os seus ativos; o resto vem depois. */
    const meus=fase==='during'?todas.filter(minha):[],sem=todas.filter(e=>!meus.includes(e));
    const imp=sem.filter(importante),resto=sem.filter(e=>!importante(e));
    return (meus.length?'<div><b>Dos seus ativos</b> <span class="mut sm">pregão aberto · '+meus.length+' notícia(s)</span></div>'+rowsEvent(meus,6):'')+
      '<div><b>Importantes agora</b> <span class="mut sm">'+imp.length+' de '+todas.length+' · atualizada '+when(state.eventos?.atualizadoEm)+(state.eventos?.desatualizado?' · DADOS ATRASADOS':'')+'</span></div>'+
      rowsEvent(imp,6)+
      (resto.length?'<details class="i833-mais"><summary>Outras '+resto.length+' notícias agrupadas</summary>'+rowsEvent(resto,12)+'</details>':'')+
      '<details class="i833-mais"><summary>Alertas por ativo</summary><div class="sm" style="margin:6px 0"><button type="button" class="btn s" data-intel-push="1" style="min-height:40px">'+
      (pushAtivo?'Desativar alertas Web Push por ativo':'Ativar alertas Web Push por ativo')+'</button> '+
      '<button type="button" class="btn s" data-intel-notify="1" style="min-height:40px">Avisos locais (app aberto)</button></div>'+
      '<p class="mut sm">Web Push usa sua inscrição em Configurações → Alertas e envia só os tickers escolhidos. Notícias não são recomendação.</p></details>';
  }

  function terminal() {
    const m=mercadoPlan(),news=relacionados().filter(e=>e.prioridade==='alta');
    return '<div><b>Leitura descritiva: '+escape(m.nome)+'</b></div>'+
      '<p class="mut sm">'+escape(m.motivo)+' · Fonte: '+escape(state.mercado?.fonte||'indisponível')+' · '+when(state.mercado?.atualizadoEm)+'</p>'+
      '<b>Radar de divergências</b>'+(m.divergencias.length?'<div>'+m.divergencias.map(x=>'<p>'+escape(x)+'</p>').join('')+'</div>':'<p class="mut sm">Nenhuma divergência validada com os instrumentos disponíveis; não equivale a ausência de risco.</p>')+
      '<b>Acontecimentos ligados aos seus ativos</b>'+rowsEvent(news,3)+
      '<b>Guardião preventivo de risco</b>'+riscoTerminal();
  }
  function eligibleRoute() {
    if (typeof tab==='undefined')return '';
    if(tab==='home')return 'home';
    if(tab==='dia')return 'dia';
    if(tab==='term')return 'term';
    if(tab==='mercado'&&typeof MKT!=='undefined'){
      if(MKT.tab==='ag')return 'agenda';
      if(MKT.tab==='nt')return 'noticias'; // Jornal editorial não recebe o painel redundante.
    }
    return '';
  }
  function mount() {
    const route=eligibleRoute(),app=document.getElementById('app');
    try{if(typeof FE!=='undefined'&&!document.getElementById('febox'))FE.abort?.abort();}catch(_){}
    if(!app)return;
    try{
      /* v1311: Fluxo estrangeiro na B3 mora só em Mercado › Fluxo, acima das opções do EWZ. */
      if(typeof tab!=='undefined'&&tab==='mercado'&&typeof MKT!=='undefined'&&MKT.tab==='fl'){
        if(!app.querySelector('#febox')&&typeof feHtml==='function'){
          const flw=app.querySelector('#flwbox');
          if(flw)flw.insertAdjacentHTML('beforebegin',feHtml());
        }
        if(typeof feCarrega==='function')void feCarrega();
      }
    }catch(_){}
    if(route!==state.route) {
      if(state.route==='home')try{w.DiarioPauta?.fechar?.('home');}catch(_){}/* v1815: a próxima abertura do Início lê a pauta de novo */
      state.abort?.abort();state.loadingNews=false;state.loadingMarket=false;state.flowBusy=false;
      state.abort=route?new AbortController():null;
      state.route=route;
      if(route && w.DiarioInteligencia?.subscribe){
        w.DiarioInteligencia.subscribe('ativo:selecionado',repaint,state.abort.signal);
      }
    }
    if(!route){app.querySelectorAll('[data-intel-etapa1]').forEach(x=>{if(x.dataset.intelNative){delete x.dataset.intelEtapa1;x.querySelector('[data-intel-content]')?.replaceChildren();}else x.remove();});clearTimeout(state.boundary);state.boundary=null;return;}
    const native=route==='term'?(app.querySelector('.trm')||app.querySelector('.dt393-native-term')||app):
      app.querySelector('.dt393-workspace .dt393-native')||app.querySelector('.dt393-native')||app;
    const title={home:'Central de Inteligência',dia:'Preparação e revisão da sessão',agenda:'Agenda econômica inteligente',noticias:'Notícias por acontecimento e por ativo',term:'Inteligência do Terminal'}[route];
    let box=app.querySelector('[data-intel-etapa1]');
    const central=route==='home'?app.querySelector('.v4-iacard'):route==='dia'?app.querySelector('.v810-day-context'):null;
    if(central&&box!==central){box?.remove();box=central;box.dataset.intelEtapa1='1';box.dataset.route=route;box.dataset.intelNative='1';}
    if(box&&box.dataset.route!==route){box.remove();box=null;}
    if(!box){box=painel(title,'Consultando dados públicos compartilhados.',route==='term');box.dataset.route=route;if(route==='term'||route==='noticias'||route==='agenda')native.append(box);else native.prepend(box);}
    if(route==='term'){const r=box.querySelector('[data-intel-resumo]');const m=mercadoPlan();const t=' · '+(m.nome||'Sem leitura validada');if(r&&r.textContent!==t)r.textContent=t;}
    const content=box.querySelector('[data-intel-content]');
    const html=({home:briefing,dia:meuDia,agenda,noticias,term:terminal}[route])();
    if(content.innerHTML!==html)content.innerHTML=html;
    /* v1805: manchete em inglês da Agenda também passa pela tradução da aba Notícias (antes só o Início traduzia). */
    if(route==='agenda')traduzirTitulos(timeline().filter(e=>e.tema==='politica_economica').slice(0,10),()=>{if(state.route!=='agenda'||!content.isConnected)return;const h=agenda();if(content.innerHTML!==h)content.innerHTML=h;});
    if(route==='home')cardsInicio(app);
    armSession();
    if(!state.abort?.signal.aborted)refresh();
  }
  async function request(path,signal) {
    if(w.DiarioPublico)return w.DiarioPublico.get(path,{signal,ttl:path==='/v1/mercado'?60000:path==='/v1/fluxo'?3600000:path==='/v1/analogia'||path==='/v1/extras'?900000:120000});
    const response=await fetch(URL_BASE+path,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal});
    if(!response.ok)throw new Error('HTTP '+response.status);
    return response.json();
  }
  function repaint() {
    if(!state.route)return;
    const el=document.querySelector('#app [data-intel-etapa1] [data-intel-content]');
    if(el){const html=({home:briefing,dia:meuDia,agenda,noticias,term:terminal}[state.route])();if(el.innerHTML!==html)el.innerHTML=html;}
    if(state.route==='home'){const app=document.getElementById('app');if(app)cardsInicio(app);}
  }
  function refresh() {
    const signal=state.abort?.signal;if(!signal || signal.aborted)return;
    const now=Date.now();
    if(!state.loadingNews && now-state.newsAt>120000){
      state.loadingNews=true;
      request('/v2/eventos',signal).then(data=>{
        if(signal.aborted)return;
        if(Array.isArray(data.eventos)){state.eventos=data;state.newsAt=Date.now();repaint();memorizar();avaliarAvisos();}
      }).catch(()=>{}).finally(()=>state.loadingNews=false);
    }
    if(['home','dia'].includes(state.route)&&!state.flowBusy&&now-state.flowAt>3600000){
      state.flowBusy=true;state.flowAt=now;request('/v1/fluxo',signal).then(data=>{if(!signal.aborted&&Array.isArray(data.linhas)){state.fluxo=data;repaint();}}).catch(()=>{}).finally(()=>state.flowBusy=false);
    }
    if(['home','agenda'].includes(state.route)&&!state.extrasBusy&&now-state.extrasAt>900000){
      state.extrasBusy=true;state.extrasAt=now;request('/v1/extras',signal).then(data=>{if(!signal.aborted&&data&&data.pares){state.extras=data;repaint();}}).catch(()=>{}).finally(()=>state.extrasBusy=false);
    }
    if(state.route==='home'&&!state.agendaBusy&&now-state.agendaAt>1800000){
      state.agendaBusy=true;state.agendaAt=now;request('/v1/agenda?semana=0',signal).then(data=>{if(!signal.aborted&&data&&Array.isArray(data.eventos)){state.agenda=data;repaint();}}).catch(()=>{}).finally(()=>state.agendaBusy=false);
    }
    if(state.route==='home'&&!state.dadosSaiuBusy&&now-(state.dadosSaiuAt||0)>120000){
      state.dadosSaiuBusy=true;state.dadosSaiuAt=now;request('/v1/dados-saiu',signal).then(data=>{if(!signal.aborted&&data&&Array.isArray(data.itens)){state.dadosSaiu=data;repaint();}}).catch(()=>{}).finally(()=>state.dadosSaiuBusy=false);
    }
    if(state.route==='home'&&!state.analogiaBusy&&now-state.analogiaAt>900000){
      state.analogiaBusy=true;state.analogiaAt=now;request('/v1/analogia',signal).then(data=>{if(!signal.aborted&&data&&data.hoje){state.analogia=data;repaint();}}).catch(()=>{}).finally(()=>state.analogiaBusy=false);
    }
    if(!state.loadingMarket && now-state.marketAt>60000) {
      state.loadingMarket=true;
      Promise.all([request('/v1/mercado',signal),w.DiarioMarketData?.refresh?.()]).then(([data])=>{
        if(signal.aborted)return;
        if(data.mercados){state.mercado=data;state.marketAt=Date.now();repaint();memorizar();}
      }).catch(()=>{}).finally(()=>state.loadingMarket=false);
    }
  }
  function avaliarAvisos() {
    if(!w.Notification || Notification.permission!=='granted')return;
    if(typeof NP!=='undefined' && NP.on?.intel===true && typeof AL!=='undefined' && AL.sub)return;
    let enabledAt=0;
    try{enabledAt=Number(localStorage.getItem('diario-intel-avisos-since')||0);}catch(_){}
    if(!enabledAt)return;
    const mine=relacionados().filter(e=>e.prioridade==='alta' && (e.relacoes?.diretos||[]).some(x=>meusAtivos().includes(x)));
    for(const e of mine.slice(0,5)) {
      const published=Date.parse(e.ultimaAtualizacao);
      if(!Number.isFinite(published)||published<enabledAt||Date.now()-published>15*60000)continue;
      const tag='diario-intel-'+e.id+'-'+published;
      try {
        if(localStorage.getItem(tag))continue;
        localStorage.setItem(tag,'1');
        navigator.serviceWorker?.ready.then(reg=>reg.showNotification('Diário de Trader · '+(e.relacoes.diretos||[]).join(', '),{
          body:String(e.titulo||'').slice(0,180)+' · '+(e.fontes?.at(-1)?.nome||'Fonte')+' · '+when(e.ultimaAtualizacao),
          tag,data:{go:'mercado',r:'nt'}
        })).catch(()=>{});
      }catch(_){}
    }
  }
  document.addEventListener('click',async event=>{
    const antiBtn=event.target.closest('[data-aurea-antitilt]');
    if(antiBtn){
      const prompt='@munger Ative o protocolo Anti-Tilt de 30 segundos (inversão + Fear-Setting): estou em condição de alerta (cansaço de turno, sequência de stop ou janela de notícia). Me faça 3 perguntas curtas e diretas para eu decidir se reduzo a mão pela metade ou encerro o dia agora.';
      w.DiarioConselhoIA('antitilt', 'Checklist Anti-Tilt com Munger', prompt);
      return;
    }
    const velBtn=event.target.closest('[data-aurea-vel]');
    if(velBtn){
      const cur=state.falaVel||1;
      state.falaVel=cur===1?1.25:cur===1.25?1.5:1;
      if(state.radioAudio)try{state.radioAudio.playbackRate=state.falaVel;}catch(_){}
      repaint();
      return;
    }
    const vozBtn=event.target.closest('[data-aurea-voz]');
    if(vozBtn){
      const ord=['Charon','Fenrir','Kore','Aoede'];
      const cur=radioVozAtual();
      const prox=ord[(ord.indexOf(cur)+1)%ord.length];
      state.radioVoz=prox;
      try{localStorage.setItem('dt-radio-voz-v1406',prox);}catch(_){}
      repaint();
      return;
    }
    const fmtBtn=event.target.closest('[data-aurea-formato]');
    if(fmtBtn){
      const prox=radioFormatoAtual()==='programa'?'boletim':'programa';
      state.radioFormato=prox;
      try{localStorage.setItem('dt-radio-formato-v1406',prox);}catch(_){}
      repaint();
      return;
    }
    const pausarBtn=event.target.closest('[data-aurea-pausar]');
    if(pausarBtn&&state.falando){
      if(state.radioAudio){
        try{
          if(state.pausado){await state.radioAudio.play();state.pausado=false;state.radioEsperaToque=false;}
          else{state.radioAudio.pause();state.pausado=true;}
        }catch(_){}
      }else if('speechSynthesis' in w){
        try{
          if(state.pausado){w.speechSynthesis.resume();state.pausado=false;}
          else{w.speechSynthesis.pause();state.pausado=true;}
        }catch(_){}
      }
      repaint();
      return;
    }
    const rotBtn=event.target.closest('[data-aurea-roteiro]');
    if(rotBtn){
      state.radioVerRoteiro=!state.radioVerRoteiro;
      repaint();
      return;
    }
    const progBtn=event.target.closest('[data-aurea-prog]');
    if(progBtn){
      const pk=progBtn.dataset.aureaProg||'abertura';
      if(RADIO_PROGRAMAS[pk]&&state.radioPrograma!==pk){
        state.radioPrograma=pk;
        state.radioRoteiro='';
        state.radioManchete='';
        state.radioAudioBlob=null;
      }
      repaint();
      return;
    }
    const histBtn=event.target.closest('[data-aurea-hist]');
    if(histBtn){
      state.radioHistAberto=!state.radioHistAberto;
      repaint();
      return;
    }
    const replayBtn=event.target.closest('[data-aurea-replay]');
    if(replayBtn){
      const raw=replayBtn.dataset.aureaReplay;
      const idx=raw==='atual'?'atual':Number(raw||0);
      reproduzirDoHistoricoRadio(idx);
      return;
    }
    const tgRadioBtn=event.target.closest('[data-aurea-tg]');
    if(tgRadioBtn){
      enviarRadioTelegram(tgRadioBtn.dataset.aureaTg||'');
      return;
    }
    const seekEl=event.target.closest('[data-aurea-seek]');
    if(seekEl&&state.radioAudio&&state.radioDur>0){
      const rect=seekEl.getBoundingClientRect();
      const frac=Math.max(0,Math.min(1,(event.clientX-rect.left)/Math.max(1,rect.width)));
      try{state.radioAudio.currentTime=frac*state.radioDur;state.radioCur=state.radioAudio.currentTime;atualizarBarraRadio();}catch(_){}
      return;
    }
    const focoBtn=event.target.closest('[data-aurea-foco]');
    if(focoBtn){
      state.modoFoco=!state.modoFoco;
      repaint();
      return;
    }
    const tagBtn=event.target.closest('[data-aurea-tag]');
    if(tagBtn){
      const raw=String(tagBtn.dataset.aureaTag||'');
      const sep=raw.indexOf('|');
      if(sep>0){
        const tid=raw.slice(0,sep),tg=raw.slice(sep+1);
        const map=getTagsMap();
        const arr=Array.isArray(map[tid])?map[tid]:[];
        const idx=arr.indexOf(tg);
        if(idx>=0)arr.splice(idx,1);else arr.push(tg);
        map[tid]=arr;
        try{localStorage.setItem('dt-tags-v924',JSON.stringify(map));}catch(_){}
        repaint();
      }
      return;
    }
    const pngBtn=event.target.closest('[data-aurea-cardpng]');
    if(pngBtn){
      try{
        const trs=(typeof tradesTodos==='function'?tradesTodos():[]).filter(t=>t&&t.status!=='aberta');
        const pls=trs.map(t=>{let p=Number(t.r);if(!Number.isFinite(p)){try{p=Number(typeof cBRL==='function'?cBRL(t)?.pl:NaN)}catch(_){}}return p;}).filter(Number.isFinite).slice(-150);
        const n=pls.length||1,wins=pls.filter(x=>x>0),losses=pls.filter(x=>x<0);
        const wr=Math.round((wins.length/n)*100);
        const avgW=wins.length?wins.reduce((a,b)=>a+b,0)/wins.length:0;
        const avgL=losses.length?Math.abs(losses.reduce((a,b)=>a+b,0)/losses.length):0;
        const payoff=avgL>0?avgW/avgL:0;
        const expR=avgL>0?((wins.length/n)*payoff-(1-wins.length/n)):0;
        const cv=document.createElement('canvas');cv.width=1080;cv.height=1080;
        const ctx=cv.getContext('2d');
        const grd=ctx.createLinearGradient(0,0,1080,1080);
        grd.addColorStop(0,'#0B0D11');grd.addColorStop(1,'#151922');
        ctx.fillStyle=grd;ctx.fillRect(0,0,1080,1080);
        ctx.strokeStyle='rgba(201,166,107,0.45)';ctx.lineWidth=4;ctx.strokeRect(48,48,984,984);
        ctx.fillStyle='#C9A66B';ctx.font='700 32px Georgia, serif';ctx.fillText('DIÁRIO DE TRADER · MODO PRIVACIDADE',96,136);
        ctx.fillStyle='#9AA3B2';ctx.font='400 24px sans-serif';ctx.fillText('Evolução estatística (valores em R$ ocultos) · '+new Date().toLocaleDateString('pt-BR'),96,178);
        const cards=[
          ['TAXA DE ACERTO',wr+'%'],
          ['PAYOFF MÉDIO',payoff.toFixed(2).replace('.',',')+'x'],
          ['EXPECTATIVA (× O RISCO)',(expR>=0?'+':'')+expR.toFixed(2).replace('.',',')+'×'],
          ['OPERAÇÕES ANALISADAS',String(pls.length)]
        ];
        cards.forEach((c,i)=>{
          const col=i%2,row=Math.floor(i/2),x=96+col*460,y=260+row*260;
          ctx.fillStyle='rgba(255,255,255,0.03)';ctx.fillRect(x,y,428,210);
          ctx.strokeStyle='rgba(201,166,107,0.28)';ctx.lineWidth=2;ctx.strokeRect(x,y,428,210);
          ctx.fillStyle='#9AA3B2';ctx.font='600 22px sans-serif';ctx.fillText(c[0],x+32,y+64);
          ctx.fillStyle='#F4F1EA';ctx.font='700 68px Georgia, serif';ctx.fillText(c[1],x+32,y+154);
        });
        const pil=pilulaDia();
        ctx.fillStyle='#C9A66B';ctx.font='700 24px sans-serif';ctx.fillText('✦ '+pil[0],96,840);
        ctx.fillStyle='#D4D8E0';ctx.font='400 24px sans-serif';
        const words=pil[1].split(' ');let line='',ly=884;
        for(const wd of words){
          if(ctx.measureText(line+wd).width>880){ctx.fillText(line,96,ly);line=wd+' ';ly+=34;}
          else line+=wd+' ';
        }
        if(line)ctx.fillText(line,96,ly);
        const a=document.createElement('a');
        a.download='diario-evolucao-'+new Date().toISOString().slice(0,10)+'.png';
        a.href=cv.toDataURL('image/png');
        a.click();
      }catch(_){}
      return;
    }
    const ouvBtn=event.target.closest('[data-aurea-ouvir]');
    if(ouvBtn){
      if(state.falando||state.radioBusy){pararRadio();repaint();return;}
      const ed=ouvBtn.dataset.aureaOuvir||'manha';
      tocarRadioPregao(ed);
      return;
    }
    const edBtn=event.target.closest('[data-aurea-edicao]');
    if(edBtn){
      state.edicaoManual=edBtn.dataset.aureaEdicao||'';
      state.radioPrograma='';
      state.radioRoteiro='';
      state.radioManchete='';
      state.radioAudioBlob=null;
      repaint();
      return;
    }
    const resBtn=event.target.closest('[data-aurea-resumao]');
    if(resBtn){
      if(state.resumaoBusy)return;
      event.preventDefault();
      const ed=resBtn.dataset.aureaResumao||'manha';
      const futUS=futurosEuaStatus();
      const nomes={
        fimdesemana:futUS.aberto?'Edição de Fim de Semana · Futuros EUA (CME) Abertos':'Edição de Fim de Semana (Preparação da Semana)',
        manha:/^(regular|leilao)$/.test(w.DiarioSessoes?.context?.()?.b3?.state||'')?'Edição da Manhã (B3 em pregão)':'Edição da Manhã (Pré-abertura)',
        meiodia:'Edição do Meio-dia (Meio do pregão)',
        fechamento:'Edição de Fechamento (Pós-pregão)'
      };
      const c=w.DiarioSessoes?.context(),p=pulsoDoisMercados(),m=mercadoPlan(),adrTxt=resumoParidadeAdrs();
      const ab=p.abertos||mercadosAbertosAgora(c,futUS);
      const {domingo,fimdesemana,b3Fechada}=contextoResumao956(c);
      const horaSP=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
      const horaNY=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/New_York'});
      const hojeIso=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const agAlvo=(ed==='fechamento'||ed==='fimdesemana')&&c?.b3?.nextDate?c.b3.nextDate:hojeIso;
      const agEvs=(state.agenda?.eventos||[]).filter(e=>e&&e.imp>=1&&/^(BR|US)$/.test(e.p)&&e.em&&new Date(e.em).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})>=agAlvo)
        .slice(0,5).map(e=>new Date(e.em).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'America/Sao_Paulo'})+' '+new Date(e.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})+' ['+e.p+'] '+String(e.t||'').slice(0,55));
      const meus=(meusAtivos()||[]).slice(0,8);
      const topNews=timeline().filter(e=>e.prioridade==='alta').slice(0,3).map(e=>tit(e)).join(' | ');
      const prompt='@schwartz Monte o resumão executivo detalhado da Áurea — '+(nomes[ed]||ed)+
        ' (data: '+hojeIso+'; agora: '+horaSP+' Brasília / '+horaNY+' Nova York). '+
        'MERCADOS ABERTOS AGORA: '+ab.abertos.join(', ')+'. '+
        'Status detalhado: B3='+(c?.b3?.state||'—')+', NYSE/Nasdaq à vista='+(c?.us?.state||'—')+', Futuros EUA (CME Globex)='+futUS.label+', Cripto 24/7=Aberto. '+
        'REGRA CRÍTICA: baseie a análise ativa EXCLUSIVAMENTE nos mercados ABERTOS agora. NUNCA use o fechamento do dia anterior ou ativos de bolsas fechadas para prever ou projetar possível abertura. '+
        (ab.apenasCripto?'ATENÇÃO: B3, NYSE/Nasdaq, EWZ/ADRs e Futuros EUA estão TODOS FECHADOS agora. Apenas Cripto 24/7 está negociando ao vivo. Não faça projeção de abertura de B3 ou Wall Street usando dados do último pregão — trate os fechamentos anteriores apenas como contexto histórico encerrado. ':'')+
        (b3Fechada&&ab.ewzAdrsAbertos?'IMPORTANTE: a B3 está fechada agora, mas a bolsa americana está ativa; use EWZ e ADRs brasileiras (PBR, VALE, ITUB, BBD) apenas como referência externa em andamento, sem tratar como leilão oficial. ':'')+
        (b3Fechada&&!ab.ewzAdrsAbertos&&!ab.apenasCripto?'IMPORTANTE: B3 e bolsa americana à vista estão fechadas agora; baseie a leitura ativa nos Futuros EUA e em Cripto 24/7, sem usar fechamento anterior da B3/EWZ para prever abertura. ':'')+
        (futUS.aberto&&domingo?'IMPORTANTE: os Futuros EUA na CME Globex já estão abertos; considere os futuros e cripto 24/7, com atenção à liquidez menor da sessão de domingo. ':'')+
        (p.riskLabel?'Humor ('+(p.riskContext||'Mercados Abertos')+'): '+p.riskLabel+' ('+p.riskScore+'). ':'')+
        (p.divergencia?'Divergência detectada (B3 aberta): '+p.divergencia+' ':'')+
        (p.textoAbertos?'Cotações em negociação ABERTA agora: '+p.textoAbertos+'. ':'')+
        (p.textoFechados?'Referência histórica encerrada (FECHADOS — não usar para prever abertura): '+p.textoFechados+'. ':'')+
        (ab.ewzAdrsAbertos&&adrTxt?'Termômetro externo de Brasil (EWZ e Paridade de ADRs em negociação): '+adrTxt+'. ':'')+
        (m.nome?'Leitura dos mercados abertos: '+m.nome+'. ':'')+
        (agEvs.length?'Agenda alto impacto BR/EUA: '+agEvs.join(' · ')+'. ':'')+
        (meus.length?'Ativos acompanhados pelo trader: '+meus.join(', ')+'. ':'')+
        (topNews?'Principais manchetes: '+topNews+'. ':'')+
        'Traga detalhes práticos e objetivos em 4 blocos: '+
        '1) Mercados Abertos Agora ('+ab.abertos.join(', ')+(domingo?' — atenção à liquidez reduzida de domingo':'')+'), '+
        '2) Contexto Brasil (IBOV, WIN, WDO e Juros — '+(ab.b3Aberto?'leitura do pregão aberto':ab.ewzAdrsAbertos?'B3 fechada; cite EWZ/ADRs abertos como referência externa em andamento':'B3 e bolsas EUA fechadas; foque em cenário estrutural e catalisadores sem projetar abertura pelo dia anterior')+'), '+
        '3) Agenda Crítica BR/EUA (quais horários e dados podem mover o próximo pregão), '+
        '4) Plano Prático e Riscos (preparação objetiva e pontos de atenção nos ativos acompanhados).';
      // v904: a resposta volta à tela pela Cloudflare, nunca pela função analise do Supabase.
      // Indisponibilidade do provedor gratuito apresenta um resumo LOCAL identificado.
      state.resumaoBusy=true;
      state.resumaoEd=ed;
      state.resumaoHtml='';
      repaint();
      try{
        if(typeof tok==='function')await tok(); // Apenas renovação de login, permitida.
        const jwt=typeof SESS!=='undefined'?String(SESS?.at||''):'';
        if(jwt.length<40)throw Error('Faça login para usar a IA gratuita.');
        const res=await w.fetch('https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/aurea-resumao',{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
          headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+jwt},
          body:JSON.stringify({edicao:ed,prompt:prompt.slice(0,6000)}),
          signal:AbortSignal.timeout(34000)
        });
        const j=await res.json().catch(()=>({}));
        if(!res.ok||!j.ok||!j.text)throw Error(j.error||'A IA não conseguiu gerar o texto agora.');
        state.resumaoHtml='<div style="margin-bottom:10px;font-size:12.5px;color:var(--gold,var(--gf-amb-tx,#C9A66B));font-weight:700;letter-spacing:.02em">✦ RESUMÃO DA ÁUREA</div>'+
          formatarTextoEditorial(j.text);
      }catch(err){
        const stale=state.mercado?.atualizadoEm?'Último registro: '+when(state.mercado.atualizadoEm)+'.':'Sem carimbo de atualização.';
        const riskExpl=p.riskScore==null?'Sem leitura consolidada nos mercados abertos.':
          p.riskScore>=25?'Humor nos mercados abertos ('+(p.riskContext||'Abertos')+'): **Apetite a Risco (Risk-On, +'+p.riskScore+')**.':
          p.riskScore<=-25?'Humor nos mercados abertos ('+(p.riskContext||'Abertos')+'): **Aversão a Risco (Risk-Off, '+p.riskScore+')**.':
          'Humor nos mercados abertos ('+(p.riskContext||'Abertos')+'): **Neutro/Misto ('+(p.riskScore>0?'+':'')+p.riskScore+')**.';
        let alsTxt='';
        try{const als=typeof w.DiarioAlertasDisparados==='function'?w.DiarioAlertasDisparados():[];if(als.length)alsTxt=' **Alertas disparados agora:** '+als.slice(0,3).map(a=>a.tk+' ('+a.msg+')').join(' · ')+'.';}catch(_){}
        const blocos=[
          '1) Mercados Abertos Agora ('+ab.abertos.join(', ')+')\nStatus Futuros EUA: **'+futUS.label+'**. '+riskExpl+(p.textoAbertos?'\nEm negociação agora: '+p.textoAbertos+'.':''),
          '2) Contexto Brasil (IBOV, WIN, WDO e Juros)\n'+(ab.b3Aberto?'Pregão da B3 aberto. ':(ab.ewzAdrsAbertos?'B3 fechada neste horário; referência externa em andamento por EWZ e ADRs: **'+adrTxt+'**. ':'B3, NYSE/Nasdaq e ADRs fechados neste momento — sem projeção de abertura baseada no pregão anterior. '))+(m.nome&&!/insuficiente|Sem leitura/i.test(m.nome)?'Leitura dos abertos: **'+m.nome+'**. ':'')+(p.divergencia?'\n'+p.divergencia:''),
          '3) Agenda Crítica BR/EUA\n'+(agEvs.length?agEvs.map(x=>'• '+x).join('\n'):'Nenhum evento de alto impacto nos próximos horários. Acompanhe o fluxo técnico e as manchetes corporativas.'),
          '4) Plano Prático e Riscos\nEvite operar nos 10 minutos anteriores a dados de alto impacto.'+alsTxt+(meus.length?' Ativos no seu radar: **'+meus.slice(0,6).join(', ')+'**.':'')
        ];
        state.resumaoHtml='<div style="margin-bottom:10px"><div style="font-size:13px;font-weight:700;color:var(--gold,var(--gf-amb-tx,#C9A66B))">✦ Resumão Local · Leitura Direta dos Mercados Abertos</div>'+
          '<div class="mut sm" style="margin-top:2px">'+escape(String(err?.message||'IA indisponível').slice(0,140))+' · '+escape(stale)+'</div></div>'+
          formatarTextoEditorial(blocos.join('\n\n'));
      }finally{
        state.resumaoBusy=false;
        repaint();
      }
      return;
    }
    const revBtn=event.target.closest('[data-aurea-revisao]');
    if(revBtn&&!state.revisaoBusy){
      const st14=analiseTradesRecentes();
      if(!st14)return;
      const resumo='Últimos 14 dias: '+st14.n+' trades encerrados. '+
        (st14.mTaxa!=null?'Acerto manhã (<12h): '+st14.mTaxa+'% ('+st14.mN+' trades). ':'')+
        (st14.tTaxa!=null?'Acerto tarde (>=12h): '+st14.tTaxa+'% ('+st14.tN+' trades). ':'')+
        (st14.melhor?'Melhor ativo: '+st14.melhor[0]+'. ':'')+
        (st14.pior&&st14.pior[1]<0?'Pior ativo: '+st14.pior[0]+'. ':'')+
        (st14.semStop?st14.semStop+' trade(s) sem stop registrado.':'Todos os trades com stop registrado.');
      if(!w.DiarioCerebroIA?.api){
        w.TraderChat?.open?.();
        if(typeof ecoPergunta==='function')void ecoPergunta('@dow Faça uma revisão pós-pregão dos meus padrões: '+resumo,{pergunta:'✦ Revisão pós-pregão da Áurea'});
        return;
      }
      state.revisaoBusy=true;state.revisaoOut='';repaint();
      try{
        const j=await w.DiarioCerebroIA.api({acao:'gerar',modo:'aula_erro',tema:'gestao de risco psicologia disciplina overtrading stop',extra:'ERRO / PADRÃO DO DIÁRIO: '+resumo});
        const r=j&&j.resultado||{};
        const passos=Array.isArray(r.o_que_fazer)&&r.o_que_fazer.length?'<ul style="margin:4px 0;padding-left:16px">'+r.o_que_fazer.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>':'';
        state.revisaoOut='<b>'+escape(r.titulo||'Revisão da Áurea')+'</b>'+
          (r.por_que_acontece?'<p style="margin:4px 0">'+escape(r.por_que_acontece)+'</p>':'')+
          passos+
          (r.exercicio?'<p style="margin:4px 0"><b>Exercício prático:</b> '+escape(r.exercicio)+'</p>':'')+
          (r.fonte?'<p class="mut sm" style="margin:4px 0">Fonte do seu Cérebro: '+escape(r.fonte)+'</p>':'');
      }catch(err){
        state.revisaoOut='<span class="mut">Não foi possível consultar o Cérebro agora ('+escape(err?.message||'erro')+').</span>';
      }finally{state.revisaoBusy=false;repaint();}
      return;
    }
    const tick=event.target.closest('[data-intel-ticker]');
    if(tick){
      const value=safeTicker(tick.dataset.intelTicker);
      if(value){w.DiarioInteligencia?.selectAsset(value,state.route);
        /* v1269: ticker de notícia abre a ficha única do ativo (preço, técnico, entre mercados, posição). */
        if(w.DiarioFicha?.abrir)w.DiarioFicha.abrir(value);}
      return;
    }
    if(event.target.closest('[data-intel-push]')){
      if(typeof NP==='undefined')return;
      NP.on ||= {};
      NP.on.intel=NP.on.intel!==true;
      if(typeof alSave==='function')alSave();
      if(typeof turnoPushSync==='function') {
        try{await turnoPushSync(true);}catch(_){}
      }
      repaint();
      return;
    }
    if(!event.target.closest('[data-intel-notify]'))return;
    if(!('Notification' in w))return;
    try {
      const status=await Notification.requestPermission();
      if(status==='granted'){localStorage.setItem('diario-intel-avisos-since',String(Date.now()));}
      repaint();
    }catch(_){}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){try{if(typeof FE!=='undefined')FE.abort?.abort();}catch(_){}state.abort?.abort();clearTimeout(state.boundary);state.boundary=null;}
    else if(state.route){state.abort=new AbortController();repaint();armSession();refresh();}
  });
  w.DiarioPublico?.read('memoria').then(m=>{if(m){state.memoria=m;repaint();}}).catch(()=>{});
  if(w.TraderUI?.onRender)w.TraderUI.onRender('inteligencia-integrada-v807',mount);
  /* v852: manchetes recentes ligadas a um ativo (texto puro, para a explicação da IA na ficha). */
  function noticiasDo(tk){const t=String(tk||'').toUpperCase(),base=t.replace(/\d+$/,'');return timeline().filter(e=>(e.relacoes?.diretos||[]).includes(t)||ligar(e).some(l=>l.tk===t&&l.tipo!=='hipotese')||new RegExp('\\b'+base,'i').test(String(e.titulo||''))).slice(0,6).map(e=>when(e.ultimaAtualizacao)+' · '+tit(e))}
  w.DiarioInteligenciaEtapa1=Object.freeze({montar:mount,porQue,noticiasDo,sentimento,minha,pontosDoDia,meusAtivos,mercadoPlan,relacionados,todosEventos:timeline,refresh,atualizarPulso:atualizarPulsoV1027,inspect:()=>({route:state.route,newsAt:state.newsAt,marketAt:state.marketAt})});
  mount();
  /* v1815: pauta única chegou: redesenha a tela da inteligência (Rádio no Início) uma vez. */
  w.addEventListener?.('diario:pauta',()=>{try{repaint();}catch(_){}});
})(window);

/* v1608: atualiza Humor Global no Início automaticamente ao receber novas cotações (corrigido escopo window + função real atualizarPulso). */
(function (win) {
  if (!win || typeof win.addEventListener !== 'function' || win._dt1608PulsoBound) return;
  win._dt1608PulsoBound = true;
  let _t1608 = null;
  win.addEventListener('diario:pulso-vivo', () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (_t1608) return;
    _t1608 = setTimeout(() => {
      _t1608 = null;
      try {
        if (win.DiarioInteligenciaEtapa1 && typeof win.DiarioInteligenciaEtapa1.atualizarPulso === 'function') {
          win.DiarioInteligenciaEtapa1.atualizarPulso();
        }
      } catch (_) {}
    }, 300);
  });
})(typeof window !== 'undefined' ? window : null);
