/* v543 — Terminal no estilo Bloomberg: teclas de mercado, menu do ativo, número + GO, tecla Menu, barra de status,
   tela cheia e as funções HP (histórico de preços) e FXC (matriz de moedas). Só acrescenta; reutiliza os comandos existentes. */
(function(root,doc){
 'use strict';
 if(root.DiarioTerminalBBG)return;
 const g=(f,d)=>{try{const v=f();return v===undefined?d:v}catch{return d}};
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const app=()=>doc.querySelector('#app:not(.v503-fantasma)');
 const noTerminal=()=>g(()=>tab,'')==='term';
 const permitido=c=>!root.TerminalCommandPolicy||root.TerminalCommandPolicy.allows(c);
 const nf=(v,c=2)=>Number.isFinite(+v)?(+v).toLocaleString('pt-BR',{minimumFractionDigits:c,maximumFractionDigits:c}):'—';

 /* ---------- funções novas ---------- */
 const PARES=[['BRL','FX_IDC:USDBRL',0],['EUR','FX_IDC:EURUSD',1],['GBP','FX_IDC:GBPUSD',1],['JPY','FX_IDC:USDJPY',0],['CHF','FX_IDC:USDCHF',0],['CAD','FX_IDC:USDCAD',0],['AUD','FX_IDC:AUDUSD',1],['MXN','FX_IDC:USDMXN',0],['CNY','FX_IDC:USDCNH',0]];
 const FXS={s:PARES.map(p=>p[1])};
 function registra(){
  const T=root.TRM;if(!T||!T.FN||!T.EXT||!T.FN_TK||T.EXT.HP)return;
  T.FN_TK.HP='Histórico de preços (tabela diária)';
  T.EXT.HP={tk:true,load:async q=>{await T.trCandles(q.tk,'1d')},body:q=>{
   const d=g(()=>T.TR.dados['cd|'+q.tk+'|1d'].v,null),erro=g(()=>T.TR.err['cd|'+q.tk+'|1d'],'');
   if(!d||!Array.isArray(d.candles)||!d.candles.length)return T.carregando(erro||'Buscando histórico de '+q.tk+'…');
   const L=d.candles.slice(-61),linhas=[];let max=-Infinity,min=Infinity;
   for(let i=L.length-1;i>=1;i--){const [t,o,h,l,c,v]=L[i],ant=L[i-1][4],var1=ant?(c/ant-1)*100:NaN;max=Math.max(max,h);min=Math.min(min,l);
    linhas.push(`<tr><td>${new Date(t*1000).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})}</td><td class="num">${nf(o)}</td><td class="num">${nf(h)}</td><td class="num">${nf(l)}</td><td class="num"><b>${nf(c)}</b></td><td class="num ${var1>0?'tg':var1<0?'tr':''}">${Number.isFinite(var1)?(var1>0?'+':'')+nf(var1)+'%':'—'}</td><td class="num">${v?Math.round(v).toLocaleString('pt-BR'):'—'}</td></tr>`)}
   const ini=L[1]?.[4],fim=L[L.length-1][4],per=ini?(fim/ini-1)*100:NaN;
   return T.cabAtivo(q.tk)+`<div class="trsec">Histórico de preços · ${linhas.length} pregões</div><p class="trnote">Máxima ${nf(max)} · mínima ${nf(min)} · no período ${Number.isFinite(per)?(per>0?'+':'')+nf(per)+'%':'—'}</p>`+T.tabela(['Data','Abertura','Máxima','Mínima','Fechamento','Var.','Volume'],linhas,'hp-'+q.tk)+`<p class="trnote">${esc(d.fonte||'Yahoo Finance')} (com atraso)${d.nota?' · '+esc(d.nota):''}</p>`;
  }};
  T.FN.FXC='Matriz de moedas: quanto vale cada moeda nas outras';
  T.EXT.FXC={vivo:true,load:async()=>{if(!doc.hidden)await T.trFn('cot',FXS,3e4)},body:()=>{
   const r=T.trGet('cot',FXS),it=r.v?.itens;if(!it)return T.carregando(r.err||'Consultando moedas…');
   const usd={USD:1};for(const [m,s,inv]of PARES){const x=it.find(i=>i.pedido===s||i.s===s),px=+x?.px;if(px>0)usd[m]=inv?1/px:px}
   const M=Object.keys(usd);if(M.length<3)return T.carregando('Moedas indisponíveis agora.');
   const linhas=M.map(a=>`<tr><td class="tk">1 ${a}</td>${M.map(b=>a===b?'<td class="num mut">—</td>':`<td class="num">${nf(usd[b]/usd[a],usd[b]/usd[a]>=20?2:4)}</td>`).join('')}</tr>`);
   return `<div class="trsec">Matriz de moedas</div><p class="trnote">Leia na linha: 1 unidade da moeda da esquerda vale quanto em cada coluna.</p>`+T.tabela(['',...M],linhas,'fxc')+`<p class="trnote">Calculado a partir dos pares contra o dólar · TradingView</p>`;
  }};
  if(T.ALIAS){T.ALIAS.WEIF=T.ALIAS.WEIF||'WEI';T.ALIAS.MATRIZ=T.ALIAS.MATRIZ||'FXC'}
 }

 /* ---------- menus numerados (v1091: 9 categorias definitivas no próprio #bbg-keys) ---------- */
 const SETORES=[
  ['MERCADOS',[['GLOBAL','Radar global'],['WMAP','Mapa mundial interativo'],['WEI','Bolsas do mundo e futuros'],['MON','Monitor de ativos'],['MOST','Mais negociadas'],['MOST ALTA','Maiores altas'],['MOST BAIXA','Maiores baixas'],['FX','Moedas e dólar'],['FXC','Matriz cambial'],['ADR','ADRs brasileiras'],['CMDTY','Commodities'],['CRYP','Criptomoedas ao vivo'],['IMAP','Mapa de calor da B3'],['@action:@radar','Configurar lista do radar']]],
  ['GRÁFICOS',[['@mode:GP','Gráfico principal (GP)'],['COMP','Comparar ativos'],['HP','Histórico de preços'],['TECH','Análise técnica e S/R'],['HIST','Histórico e sazonalidade'],['SAZSENT','Sazonalidade e sentimento'],['TM','Máquina do tempo']]],
  ['ECONOMIA',[['ECO','Agenda econômica'],['ECST','Indicadores econômicos (6 países)'],['DIFUT','Curva DI'],['GC','Curvas de juros (DI e Treasuries)'],['BTMM','Juros e mercado monetário'],['ECFC','Projeções do Focus'],['CENB','Bancos centrais (Copom e Fed)'],['WIRP','Probabilidades Copom e Fed'],['TD','Tesouro Direto']]],
  ['RESEARCH',[['PESQ','Pesquisa empresarial'],['EQS','Filtro de ações'],['SETORES','Comparação entre setores'],['PORT','Carteira aberta'],['OMON','Grade de opções'],['OV','Precificação de opções'],['TECH','Scanner técnico (S/R)']]],
  ['INTELIGÊNCIA',[['IA','Central de inteligência'],['ASKB','Pergunte à IA'],['BI','Relatório setorial'],['REL','Relações entre mercados'],['CEN','Cenários condicionais'],['EVT','Eventos relevantes'],['PANO','Foto automática do panorama']]],
  ['NOTÍCIAS',[['NEWS','Central de notícias'],['TOP','Manchetes'],['NEWSBR','Brasil'],['NEWSUS','EUA e mundo'],['FIRST','Agências'],['EVT','Fatos e eventos relevantes']]],
  ['FERRAMENTAS',[['ALRT','Alertas de preço'],['ALC','Alertas combinados'],['CALC','Calculadora de posição'],['AUTO','Automações'],['@action:@plan','Planejar sessão'],['@action:@focus','Modo foco']]],
  ['WORKSPACES',[['@mode:WORKSPACES','Retomar painéis (Workspaces)'],['MESA','Trocar de espaço'],['@action:@manage','Gerenciar espaços'],['@action:@organize','Organizar painéis'],['@action:@add','Adicionar painel'],['@action:@favorite','Favoritar painel atual'],['@action:@layout','Layouts por horário'],['@action:@auto','Troca automática de layout']]],
  ['SISTEMA',[['DQ','Central de dados'],['STAT','Status das fontes'],['AUD','Auditoria dos dados'],['VARR','Varredura'],['PERFIL','Perfil de uso'],['HELP','Ajuda e comandos'],['@action:@commands','Busca universal de comandos']]],
 ];
 const DO_ATIVO=['DES','GP','GIP','N','FA','ERN','DVD','HP','ANR','RV','OMON','OV','TRAN'];
 let menu=null;
 const ehAtivo=v=>{const s=String(v||'').trim().toUpperCase();if(!/^([A-Z]{4}\d{1,2}|WINFUT|WDOFUT|INDFUT|DOLFUT)$/.test(s))return '';const T=root.TRM;return T&&(T.FN[s]||T.ALIAS?.[s]||T.EXT[s])?'':s};
 function menuAtivo(tk){
  const T=root.TRM,nomes=T?.FN_TK||{};
  menu={titulo:tk,sub:'Funções do ativo',tk,itens:DO_ATIVO.filter(f=>nomes[f]&&permitido(tk+' '+f)).map(f=>({code:tk+' '+f,sigla:f,label:String(nomes[f]).split(' · ')[0]}))};
  g(()=>T.trFn('cot',{s:[tk]},15e3).then(()=>{if(menu&&menu.tk===tk)desenhaMenu()}));
  desenhaMenu();
 }
 function menuSetor(i){
  const [nome,L]=SETORES[i],T=root.TRM,A=root.TerminalAcoes;
  const itens=L.filter(([c])=>{
   if(c.startsWith('@mode:'))return true;
   if(c.startsWith('@action:')){const id=c.slice(8);return !root.TerminalCommandPolicy||root.TerminalCommandPolicy.allowsAction(id)}
   const k=c.split(' ')[0];
   return T&&(T.FN[k]||T.EXT[k]||T.FN_TK?.[k])&&permitido(c);
  }).map(([c,l])=>({code:c,sigla:c.startsWith('@mode:')?c.slice(6):c.startsWith('@action:')?'AÇÃO':c,label:l}));
  menu={titulo:nome,sub:'Diário Terminal',setor:i,itens};
  desenhaMenu();
 }
 function fechaMenu(){menu=null;desenhaMenu()}
 function desenhaMenu(){
  const a=app(),trm=a?.querySelector('.trm');let box=doc.getElementById('bbg-menu');
  if(!menu||!trm||!noTerminal()){box?.remove();for(const b of doc.querySelectorAll('#bbg-keys [data-bbg-setor]'))b.setAttribute('aria-pressed','false');return}
  if(!box){box=el('section',null,'bbg-menu');box.id='bbg-menu';box.setAttribute('aria-live','polite')}
  const alvo=trm.querySelector('#bbg-keys');if(box.previousElementSibling!==alvo)alvo?alvo.after(box):trm.prepend(box);
  let cot='';if(menu.tk){const T=root.TRM,r=g(()=>T.trGet('cot',{s:[menu.tk]}),null),x=r?.v?.itens?.[0];if(x&&x.px!=null)cot=`<span class="bbg-cot"><b>${nf(x.px)}</b> <i class="${x.d1>0?'up':x.d1<0?'dn':''}">${Number.isFinite(+x.d1)?(x.d1>0?'+':'')+nf(x.d1)+'%':''}</i> <small>${esc(x.n||'')}</small></span>`}
  box.innerHTML=`<header><div><small>${esc(menu.sub)}</small><h3>${esc(menu.titulo)}</h3>${cot}</div><button type="button" class="bbg-x" data-bbg-fecha aria-label="Fechar menu">MENU ✕</button></header>
<div class="bbg-lista">${menu.itens.map((it,i)=>`<button type="button" class="bbg-item" data-bbg-item="${i}"><span class="bbg-n">${i+1})</span><span class="bbg-l">${esc(it.label)}</span><span class="bbg-c">${esc(it.sigla)}</span></button>`).join('')||'<p class="bbg-vazio">Nenhuma função disponível.</p>'}</div>
<footer>Digite o número e GO, ou toque na linha · Esc fecha</footer>`;
  for(const b of doc.querySelectorAll('#bbg-keys [data-bbg-setor]'))b.setAttribute('aria-pressed',String(menu.setor===+b.dataset.bbgSetor));
 }
 function openWorkspace(kind, id){
  const api=root.TRM;
  const commands={macro:'WMAP',eco:'GC',res:'PESQ'};
  if(commands[kind])return root.TerminalCommandPolicy?.open?.(commands[kind])===true;
  if(!api||!['classic','saved'].includes(kind))return false;
  const entries=(kind==='saved'?api.TS()?.wss?.[id]?.p:api.layAtual()?.p)?.filter(cmd=>root.TerminalCommandPolicy?.allows(cmd));
  const panel=entries?.find(cmd=>!root.TerminalCommandPolicy.graphRequest(cmd));
  return panel?root.TerminalCommandPolicy.open(panel,entries):root.TerminalCommandPolicy?.openGraph?.(entries?.[0]||'GP')===true;
 }
 function roda(code){
  fechaMenu();
  if(!String(code).startsWith('@')&&root.TerminalCommandPolicy?.open?.(code))return true;
  const view=typeof code==='string'?(code.startsWith('@workspace:')?code.slice(11):/^WMAP$/i.test(code.trim())?'macro':null):null;
  if(view&&openWorkspace(view)){agenda();return true}
  if(typeof code==='string'&&code.startsWith('@mode:')){
   if(code==='@mode:GP')return root.TerminalCommandPolicy?.openGraph?.('GP');
   if(code==='@mode:WORKSPACES')return openWorkspace('classic');
   return;
  }
  if(typeof code==='string'&&code.startsWith('@action:')){
   const id=code.slice(8),A=root.TerminalAcoes;
   if(id!=='@plan'&&id!=='@commands')g(()=>root.TraderTerminalV413?.view('advanced'));
   if(A?.disponivel?.(id)){A.executar(id);return}
   const map={'@manage':'[data-ws321-open]','@organize':'[data-tr="org"]','@add':'[data-tr="addp"]','@focus':'[data-tr327-focus]','@plan':'[data-pre328]','@favorite':'.trquick-strip .trquick-chip[aria-pressed]','@commands':'[data-quick-open]','@radar':'[data-radar-picker]','@layout':'[data-auto322-open]','@auto':'[data-t369-auto]'};
   app()?.querySelector(map[id])?.click();
   return;
  }
  g(()=>root.TraderTerminalV413?.view('advanced'));
  if(root.DiarioTerminalTools?.run)root.DiarioTerminalTools.run(code);else g(()=>root.TRM.roda(code));
 }
 /* número + GO: escolhe a linha do menu aberto ou do Menu de funções */
 function porNumero(n){
  if(menu){const it=menu.itens[n-1];if(it){roda(it.code);return true}return false}
  const linhas=[...(app()?.querySelectorAll('#terminal-inicio .ti539-row')||[])].filter(b=>b.offsetParent&&+b.querySelector('.ti539-number')?.textContent===n);
  if(linhas[0]){linhas[0].click();return true}return false;
 }
 /* devolve true quando o comando foi tratado aqui */
 function trata(valor){
  const v=String(valor||'').trim();if(!v)return false;
  if(/^\d{1,2}$/.test(v))return porNumero(+v);
  if(/^(MENU|VOLTAR)$/i.test(v)&&menu){fechaMenu();return true}
  const m=/^(\S+)\s+MENU$/i.exec(v),tk=ehAtivo(m?m[1]:v);
  if(tk){menuAtivo(tk);return true}
  return false;
 }

 /* ---------- faixa de teclas + janela independente + densidade Profit Pro ---------- */
 const CHEIA='diario-bbg-cheia';
 const DENS='diario-term-density';
 const cheia=()=>g(()=>localStorage.getItem(CHEIA)==='1',false);
 const dens=()=>g(()=>localStorage.getItem(DENS)||'compact','compact');
 const applyDens=()=>{const d=dens();if(doc.documentElement.dataset.termDensity!==d)doc.documentElement.dataset.termDensity=d};
 function teclas(trm){
  applyDens();
  const mobile=root.matchMedia?.('(max-width: 860px)').matches&&!root.DIARIO_DEMO;
  if(mobile){
   trm.querySelector('#bbg-keys')?.remove();trm.querySelector('#bbg-wsbar')?.remove();
   let bar=trm.querySelector('#bbg-mobile');if(!bar){bar=el('div',null,'bbg-mobile');bar.id='bbg-mobile';bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','Terminal');
    const chart=el('button','Gráfico','bbg-mobile-chart');chart.type='button';chart.dataset.bbgWs='@mode:GP';
    const title=el('span','Terminal Pro','bbg-mobile-title');
    const menuBtn=el('button',null,'bbg-mobile-menu');menuBtn.type='button';menuBtn.dataset.bbgVoltar='1';menuBtn.setAttribute('aria-label','Menu do Terminal');menuBtn.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>Menu</span>';
    bar.append(chart,title,menuBtn);trm.prepend(bar);
   }return;
  }
  trm.querySelector('#bbg-mobile')?.remove();
  let k=trm.querySelector('#bbg-keys');
  if(!k){
   k=el('div',null,'bbg-keys');k.id='bbg-keys';k.setAttribute('role','toolbar');k.setAttribute('aria-label','Mercados e comandos');
   const brand=el('span',null,'bbg-brand');
   brand.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#D4A017" stroke-width="2" aria-hidden="true"><path d="M4 18V8M10 18V4M16 18v-7M21 18v-4"/></svg><b>DIÁRIO TERMINAL PRO</b>';
   k.append(brand);
   const m=el('button','Buscar','bbg-k bbg-menu-k');m.type='button';m.dataset.bbgVoltar='1';m.title='Buscar funções e comandos (Ctrl+K)';k.append(m);
   const categoriesToggle=el('button','Categorias','bbg-k bbg-category-toggle');categoriesToggle.type='button';categoriesToggle.dataset.bbgCategoriesToggle='1';categoriesToggle.setAttribute('aria-expanded','false');categoriesToggle.setAttribute('aria-controls','bbg-categories');k.append(categoriesToggle);
   const categories=el('div',null,'bbg-categories');categories.id='bbg-categories';
   SETORES.forEach(([nome],i)=>{const b=el('button',nome,'bbg-k bbg-amarela');b.type='button';b.dataset.bbgSetor=i;b.setAttribute('aria-pressed','false');categories.append(b)});k.append(categories);
   const f=el('form',null,'bbg-cmdw');f.setAttribute('role','search');
   const inp=el('input',null,'bbg-cmd');inp.id='bbg-cmd';inp.autocomplete='off';inp.spellcheck=false;inp.setAttribute('autocapitalize','characters');inp.setAttribute('aria-label','Linha de comando');inp.placeholder='Buscar ativo, função ou comando… Ctrl+K';inp.setAttribute('list','bbg-lista-cmd');
   const go=el('button','GO','bbg-go');go.type='submit';f.append(inp,go);k.append(f);
   const dn=el('button','','bbg-k bbg-dens');dn.type='button';dn.dataset.bbgDens='1';dn.title='Alternar densidade (Compacta / Normal / Confortável)';k.append(dn);
   const wn=el('button','','bbg-k bbg-win');wn.type='button';wn.dataset.bbgWin='1';k.append(wn);
   const cp=el('button','Link','bbg-k bbg-copy');cp.type='button';cp.dataset.bbgCopy='1';cp.title='Copiar endereço direto (?terminal=1)';k.append(cp);
   const t=el('button','','bbg-k bbg-cheia');t.type='button';t.dataset.bbgCheia='1';k.append(t);
   const dl=el('datalist');dl.id='bbg-lista-cmd';k.append(dl);
  }
  const nav=trm.querySelector('#tf413 .tf415-nav');if(nav){if(k.previousElementSibling!==nav)nav.after(k)}else if(!k.isConnected)trm.prepend(k);
  // Faixa de Workspaces (#bbg-wsbar) inspirada nas referências institucionais
  let ws=trm.querySelector('#bbg-wsbar');
  if(!ws){
   ws=el('div',null,'bbg-wsbar');ws.id='bbg-wsbar';ws.setAttribute('role','tablist');ws.setAttribute('aria-label','Workspaces do Terminal');
   const tabs=[
    ['@mode:GP','Gráfico Pro','gp'],
    ['@workspace:macro','Macro Global','macro'],
    ['@workspace:eco','Economia e Juros','eco'],
    ['@workspace:res','Research','res'],
    ['@workspace:classic','Meus painéis','ws']
   ];
   tabs.forEach(([cmd,lbl,id])=>{
    const b=el('button',lbl,'bbg-wst');b.type='button';b.dataset.bbgWs=cmd;b.dataset.bbgWsid=id;ws.append(b);
   });
   const chooser=el('select',null,'bbg-saved');chooser.dataset.bbgSaved='1';chooser.setAttribute('aria-label','Meus workspaces');ws.append(chooser);
   const manage=el('button','Gerenciar','bbg-wst');manage.type='button';manage.dataset.bbgWs='@action:@manage';ws.append(manage);
   const au=el('button','Áurea','bbg-wst bbg-ws-aurea');au.type='button';au.dataset.bbgAurea='1';ws.append(au);
  }
  if(ws.previousElementSibling!==k)k.after(ws);
  const inGp=Boolean(trm.querySelector('#v421-gp')&&!trm.querySelector('#v421-gp').hidden&&getComputedStyle(trm.querySelector('#v421-gp')).display!=='none');
  const state=g(()=>root.TRM?.TS?.(),null),current=state?.wss?.[state.ws],advanced=doc.body.classList.contains('tf413-advanced');
  const view=advanced?(current?.proView||'ws'):inGp?'gp':'';
  if(trm.dataset.bbgWorkspace!==view)trm.dataset.bbgWorkspace=view;
  const single=advanced&&current?.p?.length===1&&current.p[0]==='WMAP';
  trm.classList.toggle('bbg-map-single',Boolean(single));
  ws.querySelectorAll('[data-bbg-wsid]').forEach(b=>{
   const active=b.dataset.bbgWsid===view;
   b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active));
  });
  const chooser=ws.querySelector('[data-bbg-saved]');
  if(chooser){
   const entries=Object.entries(state?.wss||{}),sig=JSON.stringify(entries.map(([id,x])=>[id,x.n]));
   if(chooser.dataset.sig!==sig){chooser.dataset.sig=sig;chooser.replaceChildren(el('option','Meus workspaces'));chooser.firstChild.value='';for(const [id,x]of entries){const o=el('option',x.n||id);o.value=id;chooser.append(o)}}
   const val=advanced&&state?.ws?state.ws:'';if(chooser.value!==val)chooser.value=val;
  }
  const dn=k.querySelector('[data-bbg-dens]');
  if(dn){const lbl={compact:'Compacta',normal:'Normal',comfortable:'Confortável'}[dens()]||'Compacta';if(dn.textContent!==lbl)dn.textContent=lbl}
  const wn=k.querySelector('[data-bbg-win]'),cp=k.querySelector('[data-bbg-copy]'),ded=g(()=>root.DiarioTerminalWindow?.isDedicated?.(),false);
  if(wn){const lbl=ded?'← Voltar ao Diário':'↗ Nova aba';if(wn.textContent!==lbl)wn.textContent=lbl;wn.title=ded?'Retornar ao Diário de Trader':'Abrir Terminal em nova aba dedicada em tela cheia (?terminal=1)'}
  if(cp)cp.hidden=!ded;
  const t=k.querySelector('[data-bbg-cheia]'),ehCheia=cheia();
  const fsIco=ehCheia?'<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" style="vertical-align:-2px;margin-right:4px"><path d="M3 3l10 10M13 3L3 13"/></svg>Sair':'<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" style="vertical-align:-2px;margin-right:4px"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>Tela cheia';
  if(t.dataset.bbgState!==(ehCheia?'1':'0')){t.dataset.bbgState=ehCheia?'1':'0';t.innerHTML=fsIco;}
  const dl=k.querySelector('datalist');
  if(!dl.childElementCount&&root.TRM?.FN){for(const [c,d]of Object.entries(root.TRM.FN)){if(typeof d!=='string'||!permitido(c))continue;const o=el('option');o.value=c;o.label=d.split(' · ')[0];dl.append(o)}}
 }
 /* ---------- barra de status ---------- */
 const hm=(tz)=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:tz,weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());const o={};for(const x of p)o[x.type]=x.value;return{d:o.weekday,m:(+o.hour)*60+(+o.minute)}};
 const aberto=(tz,ini,fim)=>{const x=hm(tz);return !/Sat|Sun/.test(x.d)&&x.m>=ini&&x.m<fim};
 function status(trm){
  let s=trm.querySelector('#bbg-status');
  if(!s){s=el('div',null,'bbg-status');s.id='bbg-status';s.setAttribute('role','status');s.append(el('span','','bbg-hora'),el('span','','bbg-b3'),el('span','','bbg-ny'),el('span','','bbg-fontes'),el('span','Ctrl+K busca · Esc menu','bbg-dica'));trm.append(s)}
  const [hora,b3,ny,fontes]=s.children;
  const agora=new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})+' BRT';if(hora.textContent!==agora)hora.textContent=agora;
  const S=root.DiarioSessoes,sB3=S?S.session('B3').state==='regular':aberto('America/Sao_Paulo',600,1075),sNY=S?S.session('NYSE').state==='regular':aberto('America/New_York',570,960);
  const tb='B3 '+(sB3?'ABERTA':'FECHADA'),tn='NY '+(sNY?'ABERTA':'FECHADA');
  if(b3.textContent!==tb)b3.textContent=tb;b3.className='bbg-b3 '+(sB3?'on':'off');if(ny.textContent!==tn)ny.textContent=tn;ny.className='bbg-ny '+(sNY?'on':'off');
  const f=String(g(()=>root.TRM.statusFontes(),'')).replace(/<button[\s\S]*?<\/button>/g,'').replace(/<[^>]+>/g,'').replace(/\s*·\s*·\s*/g,' · ').replace(/^\s*·\s*|\s*·\s*$/g,'').replace(/\s+/g,' ').trim();if(fontes.textContent!==f)fontes.textContent=f;
 }

 /* ---------- montagem ---------- */
 let fila=false,autoGpDone=false;
 let wasTerminal=false,validationLoad=null;
 function loadClassicValidation(trm){
  if(validationLoad||!trm?.querySelector('#trgrid')||!root.DiarioChunks?.load)return;
  if(!doc.body.classList.contains('tf413-advanced')&&root.DIARIO_V428?.page!=='WORKSPACES'&&!root.DIARIO_DEMO)return;
  validationLoad=root.DiarioChunks.load('validacao-terminal.js').catch(()=>{validationLoad=null});
 }
 function monta(){
  fila=false;registra();
  const on=noTerminal(),a=app(),trm=on?a?.querySelector('.trm'):null;
  const mobile=on&&root.matchMedia?.('(max-width: 860px)').matches&&!root.DIARIO_DEMO;
  wasTerminal=on;
  if(doc.body.classList.contains('tpro-mobile')!==Boolean(mobile))doc.body.classList.toggle('tpro-mobile',Boolean(mobile));
  const full=on&&cheia();if(doc.body.classList.contains('bbg-full')!==full)doc.body.classList.toggle('bbg-full',full);
  const clean=on&&!root.DIARIO_DEMO;
  if(!on)autoGpDone=false;
  if(doc.body.classList.contains('tpro-clean-chrome')!==clean)doc.body.classList.toggle('tpro-clean-chrome',clean);
  if(!trm){if(menu){menu=null;doc.getElementById('bbg-menu')?.remove()}return}
  if(!trm.classList.contains('bbg'))trm.classList.add('bbg');
  loadClassicValidation(trm);
  teclas(trm);if(mobile){trm.querySelector('#bbg-status')?.remove();if(menu)fechaMenu()}else{status(trm);if(menu&&!doc.getElementById('bbg-menu'))desenhaMenu()}
  // Seção 7: Ao abrir o Terminal (fora de demo/testes), iniciar diretamente em Gráfico Pro (GP)
  if(clean&&!autoGpDone){
   const gpBtn=trm.querySelector('[data-tf415-nav="GP"]');
   if(gpBtn&&root.DIARIO_V428){
    autoGpDone=true;
    if(root.DIARIO_V428.page!=='GP'||doc.body.classList.contains('tf413-advanced')||!trm.querySelector('#v421-gp'))gpBtn.click();
   }else if(g(()=>root.DiarioTerminalWindow?.isDedicated?.(),false)){
    setTimeout(agenda,250);
   }
  }
 }
 const agenda=()=>{if(!noTerminal()&&!wasTerminal)return;if(!fila){fila=true;requestAnimationFrame(monta)}};
 root.matchMedia?.('(max-width: 860px)').addEventListener?.('change',agenda);

 doc.addEventListener('click',e=>{
  if(menu&&!e.target.closest?.('#bbg-menu,#bbg-keys,#bbg-mobile'))fechaMenu();
  const t=e.target.closest?.('[data-bbg-categories-toggle],[data-bbg-setor],[data-bbg-item],[data-bbg-fecha],[data-bbg-voltar],[data-bbg-cheia],[data-bbg-dens],[data-bbg-win],[data-bbg-copy],[data-bbg-ws],[data-bbg-aurea]');if(!t)return;
  if(t.dataset.bbgCategoriesToggle){const open=t.getAttribute('aria-expanded')==='true';t.setAttribute('aria-expanded',String(!open));if(open&&menu)fechaMenu();return;}
  if(t.dataset.bbgSetor!=null){const i=+t.dataset.bbgSetor;menu&&menu.setor===i?fechaMenu():menuSetor(i)}
  else if(t.dataset.bbgItem!=null){const it=menu?.itens[+t.dataset.bbgItem];if(it)roda(it.code)}
  else if(t.dataset.bbgFecha)fechaMenu();
  else if(t.dataset.bbgVoltar){if(menu)fechaMenu();else if(root.DiarioTerminalInicio?.open)root.DiarioTerminalInicio.open();else app()?.querySelector('[data-tf415-nav="HOME"]')?.click()}
  else if(t.dataset.bbgCheia){try{localStorage.setItem(CHEIA,cheia()?'0':'1')}catch{}monta()}
  else if(t.dataset.bbgDens){const order=['compact','normal','comfortable'],nxt=order[(order.indexOf(dens())+1)%order.length];try{localStorage.setItem(DENS,nxt)}catch{}monta()}
  else if(t.dataset.bbgWin){const W=root.DiarioTerminalWindow;if(W){W.isDedicated()?W.backToApp():W.open()}}
  else if(t.dataset.bbgCopy){root.DiarioTerminalWindow?.copyUrl?.()}
  else if(t.dataset.bbgWs){roda(t.dataset.bbgWs)}
  else if(t.dataset.bbgAurea){const sym=g(()=>root.DIARIO_GP421?.state?.().a,'IBOV');root.DiarioConselhoIA?.('livermore','Terminal Pro · '+sym,'Análise técnica e contextual completa para '+sym+'.')}
 });
 doc.addEventListener('change',e=>{const sel=e.target.closest?.('[data-bbg-saved]');if(sel?.value&&openWorkspace('saved',sel.value))agenda()});
 /* linha de comando própria (aparece em Gráficos) */
 doc.addEventListener('submit',e=>{
  const f=e.target;if(!f.matches?.('.bbg-cmdw'))return;e.preventDefault();
  const inp=f.querySelector('input'),v=inp.value.trim();if(!v)return;inp.value='';
  if(!trata(v))roda(v);
 });
 /* número + GO e ativo sozinho também nas linhas de comando que já existiam (Início e Painéis) */
 root.addEventListener('submit',e=>{
  const f=e.target;if(!f.matches?.('.ti539-search')||!noTerminal())return;
  const inp=f.querySelector('input');if(inp&&trata(inp.value)){e.preventDefault();e.stopImmediatePropagation();root.DiarioTerminalInicio?.close?.();inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}))}
 },true);
 root.addEventListener('keydown',e=>{
  if(!noTerminal())return;
  if(e.key==='Escape'&&menu){e.preventDefault();fechaMenu();return}
  if(e.key==='Enter'&&e.target.id==='trcmd'&&trata(e.target.value)){e.preventDefault();e.stopImmediatePropagation();e.target.value='';e.target.dispatchEvent(new Event('input',{bubbles:true}))}
 },true);
 root.addEventListener('click',e=>{
  const go=e.target.closest?.('[data-tr="go"]');if(!go||!noTerminal())return;
  const inp=doc.getElementById('trcmd');if(inp&&trata(inp.value)){e.preventDefault();e.stopImmediatePropagation();inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}))}
 },true);
 new MutationObserver(agenda).observe(doc.body,{childList:true,subtree:true});
 new MutationObserver(agenda).observe(doc.body,{attributes:true,attributeFilter:['class']});
 if(root.TraderUI?.onRender)root.TraderUI.onRender('terminal-bbg',agenda);
 setInterval(()=>{if(noTerminal()&&!doc.hidden)agenda()},20000);
 root.DiarioTerminalBBG={monta,menuAtivo,menuSetor,fechaMenu,trata,registra,openWorkspace:(kind,id)=>{if(openWorkspace(kind,id)){fechaMenu();agenda();return true}return false}};registra();agenda();
})(window,document);
