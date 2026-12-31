/* Lote de boot (32 módulos) · SHA256 dec76c86362e3366050e59216f269d0c6804e53005aa0b8f6a2f31c81be84269 */
/* === terminal-bbg.js === */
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
;
/* === modo-simples.js === */
/* Gerado de src/navigation/modo-simples.js · SHA256 324089fe39b80bcf9da02a28175691d86eb39f7b32d2395002da6bbce6ce35a1 */
(function(root,doc){"use strict";if(root.DiarioModoSimples)return;const KEY="diario-modo-interface";const g=(f,d)=>{try{const v=f();return v===undefined?d:v}catch{return d}};const uid=()=>g(()=>typeof SESS!=="undefined"&&SESS&&SESS.uid,"")||"local";const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};const app=()=>doc.querySelector("#app:not(.v503-fantasma)");const esteTab=()=>g(()=>tab,"");function lido(){try{const j=JSON.parse(localStorage.getItem(KEY)||"{}");return j&&typeof j==="object"?j:{}}catch{return{}}}function modo(){const salvo=lido()[uid()];if(salvo==="simples"||salvo==="completo")return salvo;if(root.DIARIO_DEMO)return"completo";const n=g(()=>S.trades.length,null);if(n==null)return"completo";return n?"completo":"simples"}function define(v){const j=lido();j[uid()]=v==="simples"?"simples":"completo";try{localStorage.setItem(KEY,JSON.stringify(j))}catch{}aplica();g(()=>toast(v==="simples"?"Modo simples ligado: só o essencial na tela.":"Modo completo ligado: todas as áreas e ferramentas."))}const simples=()=>modo()==="simples";const ir=rota=>{const b=[...doc.querySelectorAll('[data-dt393-route="'+rota+'"]')].find(x=>x.offsetParent)||doc.querySelector('[data-dt393-route="'+rota+'"]');if(b)b.click();else g(()=>{tab=rota;render()})};const PRINCIPAIS=new Set(["home","dia","ops","mercado","estudos"]);function menuPC(){const nav=doc.querySelector("nav.dt394-quicknav");if(!nav)return;let mais=nav.querySelector(".ms-mais");if(!simples()){mais?.remove();for(const b of nav.querySelectorAll("[data-ms-extra]"))delete b.dataset.msExtra;return}for(const b of nav.querySelectorAll("button[data-dt393-route]"))if(!PRINCIPAIS.has(b.dataset.dt393Route))b.dataset.msExtra="1";if(!mais){mais=el("button","Mais ▾","ms-mais");mais.type="button";mais.setAttribute("aria-expanded","false");mais.addEventListener("click",()=>{const aberto=doc.body.classList.toggle("ms-nav-aberto");mais.setAttribute("aria-expanded",String(aberto));mais.textContent=aberto?"Menos ▴":"Mais ▾"});nav.append(mais)}const atual=nav.querySelector("button.active[data-ms-extra]");doc.body.classList.toggle("ms-nav-atual-extra",!!atual)}const PASSOS=[["1","Antes","Plano e checklist"],["2","Durante","Risco, mercado e notas"],["3","Depois","Fechar o dia"]];let passoEscolhido=root.DiarioContexto?.get("dia.passo")||null;const passoDaHora=()=>{const h=(new Date).getHours();return h<10?"1":h<18?"2":"3"};function meuDia(a){const dia=a.querySelector(".v4-page.v4-day"),velho=a.querySelector("#ms-passos");if(!simples()||!dia||dia.querySelector(".dt975-rot-step,.dt975-rot-hero")){velho?.remove();for(const n of a.querySelectorAll("[data-ms-passo]"))delete n.dataset.msPasso;delete a.dataset.msPassoAtual;return}const filhos=[...dia.children],duplas=filhos.filter(n=>n.classList.contains("v4-two"));const marca=(n,p)=>{if(n&&n.dataset.msPasso!==p)n.dataset.msPasso=p};marca(dia.querySelector(":scope>.v4-plan"),"1");marca(filhos.find(n=>n.matches("section.v4-card:not(.v4-plan)")),"1");marca(duplas[0],"2");marca(duplas[1],"2");const etapas=duplas[1]&&[...duplas[1].children].find(n=>/Etapas do dia/.test(n.querySelector("h2,h3")?.textContent||""));marca(etapas,"0");marca(a.querySelector(":scope>#dt393-workspace"),"3");const atual=root.DiarioContexto?.get("dia.passo")||passoEscolhido||passoDaHora();if(a.dataset.msPassoAtual!==atual)a.dataset.msPassoAtual=atual;let barra=velho;if(!barra){barra=el("div",null,"ms-passos");barra.id="ms-passos";barra.setAttribute("role","tablist");barra.setAttribute("aria-label","Passos do dia");for(const[id,nome,sub]of PASSOS){const b=el("button",null,"ms-passo");b.type="button";b.dataset.msIr=id;b.setAttribute("role","tab");b.append(el("b",id),el("span",nome),el("small",sub));barra.append(b)}(a.querySelector(":scope>#v508-ontem")||a.querySelector(":scope>#v4-subnav"))?.after(barra);if(!barra.isConnected)a.prepend(barra)}for(const b of barra.children){const on=b.dataset.msIr===atual;b.classList.toggle("on",on);b.setAttribute("aria-selected",String(on))}}function proximo(a){const foto=a.querySelector(":scope>#v508-ontem button");if(foto)return{t:"Colocar a foto que falta",s:"Sem a foto do trade anterior o app não deixa registrar um novo.",f:()=>foto.click()};const h=(new Date).getHours(),d=(new Date).getDay(),util=d>0&&d<6;if(!util)return{t:"Revisar a semana",s:"Fim de semana: veja o que funcionou e prepare a próxima.",f:()=>ir("dia")};if(h<10)return{t:"Preparar o dia",s:"Plano e checklist antes da abertura.",f:()=>{passoEscolhido="1";ir("dia")}};if(h<18)return{t:"Registrar trade",s:"Pregão aberto. Anote a operação assim que entrar.",f:()=>{const b=doc.querySelector('[data-dt393-action="newtrade"]');b?b.click():ir("ops")}};return{t:"Fechar o dia",s:"Pregão encerrado: resultado, disciplina e o que aprendeu.",f:()=>{passoEscolhido="3";ir("dia")}}}function inicio(a){a.querySelector("#ms-tudo")?.remove();for(const n of a.querySelectorAll("[data-ms-extra-inicio]"))delete n.dataset.msExtraInicio;delete a.dataset.msInicioTudo;const d=a.querySelector(".v4-page.v4-day"),velho=a.querySelector("#ms-proximo");if(!simples()||!d||d.querySelector(".dt975-rot-hero")){velho?.remove();return}const p=proximo(a);let card=velho;if(!card||!d.contains(card)){card?.remove();card=el("section",null,"v4-card ms-proximo");card.id="ms-proximo";card.append(el("small","Próximo passo"),el("h2",""),el("p",""),el("button","","ms-acao"));card.querySelector("button").type="button";const kp=d.querySelector(":scope>.v829-kpis");kp?kp.after(card):d.prepend(card)}const[,titulo,sub,botao]=card.children;if(titulo.textContent!==p.t)titulo.textContent=p.t;if(sub.textContent!==p.s)sub.textContent=p.s;if(botao.textContent!==p.t)botao.textContent=p.t;botao.onclick=p.f}const abertos=new Set;function config(a){const c=a.querySelector(".dt395-native-mais");if(!c)return;let card=c.querySelector("#ms-modo");if(!card){card=el("section",null,"card ms-modo");card.id="ms-modo";card.append(el("h2","Modo do aplicativo"),el("p","Simples mostra só o essencial. Completo mostra todas as áreas e ferramentas. Nada é apagado ao trocar.","mut sm"));const seg=el("div",null,"seg ms-seg");for(const[v,t]of[["simples","Simples"],["completo","Completo"]]){const b=el("button",t);b.type="button";b.dataset.msModo=v;seg.append(b)}card.append(seg);c.prepend(card)}for(const b of card.querySelectorAll("[data-ms-modo]")){const on=b.dataset.msModo===modo();b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on))}let chave=null;for(const n of c.children){if(n.tagName==="H2"){chave=n.textContent.trim();if(simples()){n.dataset.msGrupo=chave;n.setAttribute("role","button");n.tabIndex=0;n.setAttribute("aria-expanded",String(abertos.has(chave)))}else{delete n.dataset.msGrupo;n.removeAttribute("role");n.removeAttribute("tabindex");n.removeAttribute("aria-expanded")}continue}if(chave&&simples()){const f=abertos.has(chave)?"0":"1";if(n.dataset.msFechado!==f)n.dataset.msFechado=f}else if(n.dataset.msFechado)delete n.dataset.msFechado}}const ESSENCIAL=["m","n","trv","tr","pt","lemb","ir","mov"];const DAYTRADE=[...ESSENCIAL,"ab","ol","ev","coach","rel","div","flx","fla","acs","avi"];function presets(){try{if(typeof alAbHtml!=="function"||alAbHtml.__msPresets)return;const antigo=alAbHtml;alAbHtml=function(){return'<div class="ms-presets"><b>Escolha rápida</b><span class="mut sm">Liga um conjunto pronto. Depois ajuste um a um abaixo, se quiser.</span><div class="ms-presets-b"><button type="button" data-ms-preset="ess">Essencial</button><button type="button" data-ms-preset="day">Day trade</button><button type="button" data-ms-preset="all">Tudo</button></div></div>'+antigo.apply(this,arguments)};alAbHtml.__msPresets=true}catch{}}function preset(qual){try{NP.on=NP.on||{};const lista=qual==="ess"?ESSENCIAL:qual==="day"?DAYTRADE:null;for(const k of Object.keys(NP.on))NP.on[k]=lista?lista.includes(k):true;if(lista)for(const k of lista)NP.on[k]=true;alSave();g(()=>alPush());g(()=>render());g(()=>toast(qual==="ess"?"Alertas: só os essenciais.":qual==="day"?"Alertas de day trade ligados.":"Todos os alertas ligados."))}catch{}}let fila=false;function aplica(){fila=false;presets();const s=simples();if(doc.body.classList.contains("modo-simples")!==s)doc.body.classList.toggle("modo-simples",s);if(!s)doc.body.classList.remove("ms-nav-aberto","ms-nav-atual-extra");menuPC();const a=app();if(!a)return;const t=esteTab();meuDia(a);inicio(a);if(t==="mais")config(a)}const agenda=()=>{if(!fila){fila=true;requestAnimationFrame(aplica)}};doc.addEventListener("click",e=>{const t=e.target.closest?.("[data-ms-ir],[data-ms-modo],[data-ms-preset],[data-ms-grupo]");if(!t)return;if(t.dataset.msIr){passoEscolhido=t.dataset.msIr;root.DiarioContexto?.set("dia.passo",passoEscolhido);aplica();const a=app();a&&root.scrollTo({top:Math.max(0,a.querySelector("#ms-passos").getBoundingClientRect().top+root.scrollY-150)})}else if(t.dataset.msModo)define(t.dataset.msModo);else if(t.dataset.msPreset)preset(t.dataset.msPreset);else if(t.dataset.msGrupo){const k=t.dataset.msGrupo;abertos.has(k)?abertos.delete(k):abertos.add(k);aplica()}});doc.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches?.("h2[data-ms-grupo]")){e.preventDefault();e.target.click()}});doc.addEventListener("diario:render",aplica);doc.addEventListener("diario:contexto",()=>{passoEscolhido=root.DiarioContexto?.get("dia.passo")||null;aplica()});if(root.TraderUI?.onRender)root.TraderUI.onRender("modo-simples",aplica);root.DiarioModoSimples={modo:modo,define:define,aplica:aplica};agenda()})(window,document);
;
/* === plano-operacional.js === */
/* v545 — plano operacional distribuído no checklist do dia (antes/durante/depois) e em Regras;
   conflitos internos do diário resolvidos sem poluir a tela; botão das videoaulas com login claro. */
(function (root, doc) {
  'use strict';
  if (root.PlanoOperacional) return;
  const VER = 1;
  // [id, fase, categoria (0 plano, 1 risco, 2 rotina, 3 psicologia), texto]
  const RULES = [
    ['po-pre-stop', 'pre', 1, 'Stop diário de R$ 200 por contrato operado travado no Profit (Negociação → Gestão de Risco → Perda total na conta). Índice e dólar juntos somam no mesmo limite.'],
    ['po-pre-margem', 'pre', 1, 'Margem de R$ 1.000 por contrato (índice ou dólar) disponível para a mão de hoje.'],
    ['po-pre-agenda', 'pre', 0, 'Horários de notícia de hoje anotados: nesses momentos não opero.'],
    ['po-pre-acoes', 'pre', 0, 'Ações de peso no radar: ITUB4, PETR4, VALE3, AXIA3 e SBSP3, com o monitor de mercado aberto (Ferramentas → Monitor de mercado).'],
    ['po-pre-correl', 'pre', 0, 'Correlações do dólar no radar: DI31, DXY (dlindex) e petróleo (correlação inversa).'],
    ['po-pre-zonas', 'pre', 0, 'VWAP, média de 200 e Ajuste (PriorCote Ajuste) marcados no gráfico como zonas para evitar entrada.'],
    ['po-pre-tempos', 'pre', 0, 'Gráficos prontos: 1 min (ajuste fino), 2 min (confirmação de tendência ou reversão) e 5 min (visão geral).'],
    ['po-pre-offset', 'pre', 1, 'Offsets na boleta: índice 15 pontos; dólar 0,5 ponto na entrada e até 3 pontos no stop.'],
    ['po-dur-abertura', 'during', 2, 'Esperei 1 minuto após a abertura do à vista brasileiro e do americano.'],
    ['po-dur-noticia', 'during', 0, 'Não operei em horário de notícia.'],
    ['po-dur-10h', 'during', 0, 'Antes das 10h, só entrei em padrão clássico.'],
    ['po-dur-zonas', 'during', 0, 'Não entrei perto da VWAP, da média de 200 ou do Ajuste.'],
    ['po-dur-indice', 'during', 0, 'No índice, a entrada foi confirmada pelas ações de peso (prioridade: índice com o à vista aberto).'],
    ['po-dur-stop', 'during', 1, 'Stop definido antes de entrar: média 8/9 (vale stop cutucada), fixo (índice 300 pts / dólar 6 pts, conforme volatilidade) ou candle de gatilho / barra de ignição.'],
    ['po-dur-folga', 'during', 1, 'Stop em barra com folga, nunca exatamente no tick: índice 3 a 5 ticks além; dólar 1 tick.'],
    ['po-dur-parcial', 'during', 1, 'Primeira parcial de 30% no alvo (índice 200 pts / dólar 5 pts) e stop no zero a zero.'],
    ['po-dur-carregar', 'during', 1, 'Restante carregado: índice buscando mais 200 pts barra a barra; dólar pela média 8/9 ou barra a barra.'],
    ['po-pos-stop', 'post', 1, 'Fiquei dentro do stop diário de R$ 200 por contrato.'],
    ['po-pos-setup', 'post', 0, 'Cada trade registrado com o setup certo (Índice ou Dólar) e o checklist da operação marcado.'],
    ['po-pos-horarios', 'post', 2, 'Revisei os horários: 1 minuto após as aberturas, fora de notícia e só padrão clássico antes das 10h.'],
    ['po-pos-gestao', 'post', 1, 'Revisei a gestão: parcial de 30%, zero a zero e condução feitos como planejado.']
  ];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const has = () => { try { return typeof S !== 'undefined' && S && Array.isArray(S.rules); } catch { return false; } };

  function seed() {
    if (!has()) return 0;
    S.ax ??= {};
    if ((S.ax.planoOp || 0) >= VER) return 0;
    if (!S.ax.planoOpAceito) return 0; // v554: plano modelo só entra se o usuário escolher.
    const del = S.del || {}, now = Date.now(); let n = 0;
    for (const [id, phase, cat, t] of RULES) {
      if (del[id] || S.rules.some(r => r.id === id)) continue;
      S.rules.push({ id, cat, t, phase, u: now }); n++;
    }
    S.ax.planoOp = VER;
    if (n) { try { save(); } catch {} }
    return n;
  }

  const TABELA = [
    ['Stop diário', 'R$ 200 por contrato (soma índice + dólar), travado no Profit', 'idem'],
    ['Margem', 'R$ 1.000 por contrato', 'R$ 1.000 por contrato'],
    ['Stop', 'Média 8/9 (cutucada), 300 pts fixo ou candle de gatilho', '6 pts fixo, barra de ignição ou média 8/9'],
    ['Folga do stop em barra', '3 a 5 ticks', '1 tick'],
    ['1º alvo', '200 pts · parcial de 30%', '5 pts · parcial de 30%'],
    ['Depois do 1º alvo', 'Stop no zero a zero; +200 pts barra a barra', 'Stop no zero a zero; média 8/9 ou barra a barra'],
    ['Offset', '15 pts', 'Entrada 0,5 pt · stop até 3 pts'],
    ['Confirmação', 'ITUB4, PETR4, VALE3, AXIA3, SBSP3 + monitor', 'DI31, DXY e petróleo (inverso)']
  ];
  function regrasHtml() {
    return `<section class="card po-regras" aria-label="Parâmetros de operação"><h3>Parâmetros de operação</h3><p class="sm mut">Referência rápida. Valores ajustáveis conforme a volatilidade.</p><div class="po-tab" role="table"><div class="po-row po-head" role="row"><span role="columnheader"></span><span role="columnheader">Índice</span><span role="columnheader">Dólar</span></div>${TABELA.map(([k, a, b]) => `<div class="po-row" role="row"><b role="rowheader">${esc(k)}</b><span role="cell">${esc(a)}</span><span role="cell">${esc(b)}</span></div>`).join('')}</div><h4>Proibições</h4><ul class="po-lista"><li>Operar em horário de notícia.</li><li>Entrar no 1º minuto da abertura do à vista e do americano.</li><li>Entrar perto da VWAP, da média de 200 ou do Ajuste.</li><li>Antes das 10h, entrar fora de padrão clássico.</li><li>Stop exatamente no tick da barra.</li></ul><h4>Tempos gráficos</h4><ul class="po-lista"><li><b>1 min</b> ajuste fino da entrada.</li><li><b>2 min</b> confirmação de tendência ou reversão.</li><li><b>5 min</b> visão geral do movimento.</li></ul></section>`;
  }
  function ofertaHtml() {
    return `<section class="card po-oferta" aria-label="Plano modelo"><h3>Plano modelo para Índice e Dólar</h3><p class="sm mut">Adiciona ${RULES.length} itens ao checklist (antes, durante e depois do pregão), os setups de Índice e Dólar e um quadro de parâmetros. Você pode editar ou excluir depois.</p><button type="button" class="btn" data-po-aceitar>Adicionar plano modelo</button></section>`;
  }
  function installRegras() {
    if (typeof vRegras !== 'function' || vRegras.__po) return;
    const original = vRegras;
    vRegras = function () {
      const html = original.apply(this, arguments);
      try { const ok = (S.ax || {}).planoOp; return html.replace(/(<h1>Minhas regras<\/h1>)/, '$1' + (ok ? regrasHtml() : ofertaHtml())); } catch { return html; }
    };
    vRegras.__po = 1;
  }

  // Conflitos de sincronização: o app já aplica a versão mais recente; aqui só arquiva e limpa o aviso.
  function limparConflitos() {
    try {
      if (!root.DiarioDiasSync || typeof S === 'undefined' || !S?.days) return 0;
      let n = 0; const arq = ((S.ax ??= {}).conflitosArq ??= []);
      for (const [date, day] of Object.entries(S.days)) {
        for (const c of (day?._conflicts || []).slice()) {
          const idx = (c.versions || []).length - 1; if (idx < 0) continue;
          const meta = (c.path || []).some(k => String(k).startsWith('_')) || ['at', 'u'].includes(String((c.path || []).at(-1)));
          if (!meta) arq.push({ date, path: c.path, versions: c.versions, em: Date.now() });
          if (root.DiarioDiasSync.resolve(day, c.id, idx)) n++;
        }
      }
      while (arq.length > 50) arq.shift();
      if (n) { try { save(); } catch {} }
      return n;
    } catch { return 0; }
  }

  // Botão "Gerar videoaulas": sessão vencida vira botão de login; dados do curso carregam antes.
  async function gerarAulas(btn) {
    const st = doc.querySelector('#v512-ar-st'); if (!st) return;
    let sess = null; try { sess = SESS; } catch {}
    if (sess) { try { await tok(); sess = SESS; } catch { sess = null; } }
    if (!sess) {
      st.innerHTML = 'Sua sessão expirou neste aparelho. <button type="button" class="btn s" data-dt393-route="conta" data-po-login>Entrar na minha conta</button>';
      return;
    }
    if (!root.EST_DATA?.BIB_AR) {
      st.textContent = 'Carregando o conteúdo do curso…';
      await new Promise(ok => { const s = doc.createElement('script'); s.src = 'estudos.js?v=522'; s.onload = s.onerror = ok; doc.head.appendChild(s); });
      if (!root.EST_DATA?.BIB_AR) { st.textContent = 'Não consegui carregar o conteúdo do curso. Verifique a internet e toque de novo.'; return; }
    }
    btn.disabled = true;
    try { await root.DIARIO_V512.arGerar(st); } finally { btn.disabled = false; }
  }
  doc.addEventListener('click', event => {
    const btn = event.target.closest('#v512-ar .v512-go');
    if (btn && root.DIARIO_V512?.arGerar) { event.preventDefault(); event.stopImmediatePropagation(); gerarAulas(btn); return; }
    if (event.target.closest('[data-po-aceitar]')) { try { (S.ax ??= {}).planoOpAceito = 1; seed(); root.Projeto2027?.ensure(); save(); render(); } catch {} return; }
    if (event.target.closest('[data-po-login]')) { try { tab = 'conta'; render(); scrollTo(0, 0); } catch {} }
  }, true);

  function tick() { seed(); limparConflitos(); doc.querySelectorAll('.diary-conflicts').forEach(e => e.remove()); }
  installRegras();
  if (typeof render === 'function' && !render.__po) {
    const r = render;
    render = function () { try { tick(); } catch {} return r.apply(this, arguments); };
    render.__po = 1;
  }
  new MutationObserver(() => { const c = doc.querySelector('.diary-conflicts'); if (c) c.remove(); }).observe(doc.body, { childList: true, subtree: true });
  root.PlanoOperacional = Object.freeze({ RULES, seed, regrasHtml, limparConflitos });
  try { tick(); } catch {}
})(window, document);
;
/* === estudos-mercado-v546.js === */
/* v546 — Estudos e Mercado mais simples: menos cabeçalho repetido, nomes claros, técnico recolhido. */
(function (root, doc) {
  'use strict';
  if (root.EstudosMercado546) return;
  const app = () => doc.querySelector('#app:not(.v503-fantasma)');
  const txt = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
  const getTab = () => { try { return tab; } catch { return ''; } };
  const getEsv = () => { try { return ESV; } catch { return ''; } };
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

  // Mercado abre em Cotações uma vez por sessão (depois respeita a última aba escolhida).
  try { if (!sessionStorage.getItem('m546-cq') && typeof MKT !== 'undefined' && MKT) { MKT.tab = 'cq'; sessionStorage.setItem('m546-cq', '1'); } } catch {}

  const NOMES = { 'Vídeos': 'Aulas', 'Vídeo aula': 'Aulas', 'Vídeo aulas': 'Aulas', 'Checklist de leitura': 'Plano de estudo' };
  const DUPLICADOS = new Set(['Biblioteca', 'Simulados', 'Simulado', 'Hoje', 'Ciclo', 'Ciclo de estudos']);

  function estudos(a) {
    const page = a.querySelector('.dt397-studies'); if (!page) return;
    const interno = page.classList.contains('dt-est-interno');
    // Nomes
    page.querySelectorAll('[data-dt397-view] , .dt397-native-mount > header h2').forEach(el => {
      const strong = el.querySelector('strong, b, h3') || (el.children.length ? null : el);
      const alvo = strong || el.querySelector('span');
      if (alvo && NOMES[norm(alvo.textContent)]) txt(alvo, NOMES[norm(alvo.textContent)]);
    });
    page.querySelectorAll('.dt397-library [data-dt397-view="pl"] p, .dt397-library [data-dt397-view="pl"] small').forEach(el => txt(el, 'Organize o que estudar em cada semana'));
    // Meta da semana: só em Hoje, fechada.
    const meta = page.querySelector('#v514-meta');
    if (meta) {
      const naHoje = getEsv() === 'est';
      if (meta.hidden === naHoje) meta.hidden = !naHoje;
    }
    // Segunda navegação: tira só o que repete as abas principais.
    page.querySelectorAll('.estchips button, .e2row button').forEach(b => {
      const dup = DUPLICADOS.has(norm(b.textContent).replace(/^[^\p{L}]+/u, ''));
      if (dup && !b.classList.contains('on') && !b.hidden) b.hidden = true;
    });
    if (interno && getEsv() === 'aul') aulas(page);
  }

  function aulas(page) {
    const nat = page.querySelector('.dt395-native-estudos'); if (!nat) return;
    const intro = nat.querySelector('.au-intro');
    if (intro) txt(intro, 'Aulas narradas dos seus livros, com vídeo e legenda.');
    const sync = nat.querySelector('#aulas-sync');
    const precisaLogin = sync && !sync.querySelector('[data-aulas-login]')?.hidden;
    // Um aviso de login só: se o aviso principal existe, o card de sincronização sai.
    const aviso = [...nat.querySelectorAll('.card.warn')].find(c => /Entre na sua conta/.test(c.textContent));
    if (sync) { const esconder = !!aviso && precisaLogin; if (sync.hidden !== esconder) sync.hidden = esconder; }
    // Cards de aula parada: título e texto curtos.
    nat.querySelectorAll('.au-stale').forEach(c => {
      c.querySelectorAll('p.sm.mut').forEach((p, i) => { if (i === 0) txt(p, p.textContent.replace(/ O roteiro pode ter sido interrompido\. Isso é diferente da geração de áudio ou vídeo pela ponte\./, '')); else if (/Para completar/.test(p.textContent)) txt(p, 'Continue no aparelho que começou ou crie em Nova aula os capítulos que faltam.'); });
    });
    // Itens técnicos vão para "Gerenciar aulas", no fim.
    let box = nat.querySelector(':scope details.e546-gerenciar');
    if (!box) { box = doc.createElement('details'); box.className = 'card e546-gerenciar'; box.innerHTML = '<summary>Gerenciar aulas</summary><div class="e546-corpo"></div>'; nat.append(box); }
    const corpo = box.querySelector('.e546-corpo');
    const mover = [];
        nat.querySelectorAll(':scope details').forEach(d => { if (d !== box && !box.contains(d) && /PDFs antigos|voz de narração|voz da narração/i.test(d.querySelector('summary')?.textContent || '')) mover.push(d); });
    const dash = nat.querySelector('.au-dashboard'); if (dash) dash.querySelectorAll('p').forEach(p => { if (!p.hidden) p.hidden = true; });
    for (const el of mover) if (el.parentElement !== corpo) corpo.append(el);
    box.hidden = !corpo.children.length;
    if (box.nextElementSibling) nat.append(box);
    // Busca de livros não pertence à tela de aulas.
    nat.querySelectorAll('.est-book-search, .est-book-list').forEach(el => { if (!el.hidden) el.hidden = true; });
  }

  function mercado(a) {
    const m = a.querySelector('.dt395-native-mercado') || a;
    m.querySelectorAll('.m403-primary-tabs button').forEach(b => { if (norm(b.textContent) === 'Cotações e Panorama') txt(b.querySelector('span') || b, 'Cotações'); });
    const box = m.querySelector('#cqbox'); if (!box) return;
    const work = box.querySelector('.m408-workspace');
    if (work) {
      let ref = work;
      for (const sel of ['details.simple-comparison', 'details.simple-market-sources']) {
        const d = box.querySelector(sel);
        if (d && d.previousElementSibling !== ref && d.parentElement === work.parentElement) ref.after(d);
        if (d && d.parentElement === work.parentElement) ref = d;
      }
    }
  }

  let q = false;
  function run() {
    q = false;
    const a = app(); if (!a) return;
    try { if (getTab() === 'estudos') estudos(a); } catch (e) { console.warn('v546 estudos', e); }
    try { if (getTab() === 'mercado' || a.querySelector('.dt395-native-mercado')) mercado(a); } catch (e) { console.warn('v546 mercado', e); }
  }
  const agenda = () => { if (!q) { q = true; requestAnimationFrame(run); } };
  new MutationObserver(agenda).observe(doc.body, { childList: true, subtree: true });
  root.EstudosMercado546 = Object.freeze({ run });
  agenda();
})(window, document);
;
/* === mercado-simples-v549.js === */
/* v549 — Mercado simples: 3 abas + Mais, categorias enxutas, uma ordenação, extras recolhidos.
   Nada é apagado: os botões originais ficam escondidos e são acionados pelos atalhos novos. */
(function (root, doc) {
  'use strict';
  if (root.MercadoSimples549) return;
  const $ = (s, el = doc) => el.querySelector(s);
  const $$ = (s, el = doc) => [...el.querySelectorAll(s)];
  const mk = () => $('#app:not(.v503-fantasma) .dt395-native-mercado');
  const st = { mais: false, outros: false, mostrar: '' };
  doc.body.classList.add('mkt549');

  // Abre em Futuros uma vez por sessão (WIN/WDO primeiro).
  try { if (!sessionStorage.getItem('m549-fut') && typeof CQ !== 'undefined' && CQ) { CQ.aba = 'fut'; sessionStorage.setItem('m549-fut', '1'); } } catch {}

  const PRINCIPAIS = new Set(['fav', 'fut', 'br', 'idx']);
  const ORDEM = [['lista', 'Ordem padrão'], ['alta', 'Maiores altas'], ['baixa', 'Maiores quedas']];
  const MAIS = [
    ['lab', 'Pulso', 'Medo e ganância, sazonalidade, correlação e cenários'],
    ['jr', 'Jornal do dia', 'Resumo do pregão e giro de notícias'],
    ['ls', 'Long & Short', 'Pares de ações e acompanhamento'],
    ['radar', 'Movimentos, insiders e fluxo', 'Ações que se moveram forte e quem comprou ou vendeu'],
    ['mapa', 'Mapa de calor', 'Visão em blocos da categoria aberta'],
    ['comparar', 'Comparar históricos', 'Dois ativos no mesmo gráfico'],
    ['fontes', 'Fontes e atualização', 'De onde vêm os preços e o horário de cada consulta']
  ];
  const sub = () => { try { return MKT.tab; } catch { return ''; } };
  const ir = t => { try { MKT.tab = t; try { localStorage.setItem('diario-mkt-tab', t); } catch {} render(); scrollTo(0, 0); } catch {} };

  function abas(m) {
    const nav = $('nav.m403-primary-tabs', m); if (!nav) return;
    let mais = $('[data-mkt549="mais"]', nav);
    if (!mais) {
      mais = doc.createElement('button'); mais.type = 'button'; mais.dataset.mkt549 = 'mais'; mais.textContent = 'Mais';
      mais.setAttribute('aria-expanded', 'false'); nav.append(mais);
    }
    const emMais = ['lab', 'jr', 'al', 'pn', 'giro'].includes(sub());
    mais.classList.toggle('mkt549-on', emMais || st.mais);
    mais.setAttribute('aria-expanded', String(st.mais));
    if (mais.nextElementSibling) nav.append(mais);
    let painel = $('#mkt549-mais', m);
    if (!painel) {
      painel = doc.createElement('div'); painel.id = 'mkt549-mais'; painel.setAttribute('role', 'menu');
      painel.innerHTML = MAIS.map(([k, t, d]) => `<button type="button" role="menuitem" data-mkt549-ir="${k}"><b>${t}</b><small>${d}</small></button>`).join('');
      nav.after(painel);
    } else if (painel.previousElementSibling !== nav) nav.after(painel);
    painel.hidden = !st.mais;
    const temRadar = !!$('#v518-mov, #v519-ins, #v520-fa', m);
    const r = $('[data-mkt549-ir="radar"]', painel); if (r) r.hidden = !temRadar;
  }

  function radar(m) {
    const itens = $$('#v519-ins, #v520-fa', m);
    let box = $('#mkt549-radar', m);
    if (!itens.length) { if (box) box.hidden = true; return; }
    if (!box) {
      box = doc.createElement('section'); box.id = 'mkt549-radar'; box.setAttribute('aria-label', 'Movimentos, insiders e fluxo');
      box.innerHTML = '<div class="mkt549-radar-top"><b>Movimentos, insiders e fluxo</b><button type="button" data-mkt549-fechar>Fechar</button></div>';
    }
    const ref = $('#mkt549-mais', m) || $('nav.m403-primary-tabs', m);
    if (ref && box.previousElementSibling !== ref) ref.after(box);
    for (const id of ['v519-ins', 'v520-fa']) { const el = itens.find(x => x.id === id); if (el && el.parentElement !== box) box.append(el); }
    box.hidden = st.mostrar !== 'radar';
  }

  function cotacoes(m) {
    const box = $('#cqbox, #cotbox', m); if (!box || box.classList.contains('market-quotes')) return;
    // Categorias: 4 principais + Outros.
    const seg = $('.cqtabs', box);
    if (seg) {
      let outros = $('[data-mkt549-outros]', seg);
      if (!outros) { outros = doc.createElement('button'); outros.type = 'button'; outros.dataset.mkt549Outros = '1'; seg.append(outros); }
      $$('button[data-cqa]', seg).forEach(b => { const extra = !PRINCIPAIS.has(b.dataset.cqa); b.classList.toggle('mkt549-extra', extra); });
      const ativoExtra = $$('button[data-cqa].on', seg).some(b => !PRINCIPAIS.has(b.dataset.cqa));
      seg.classList.toggle('mkt549-outros-abertos', st.outros);
      const txt = st.outros ? 'Menos' : (ativoExtra ? 'Outros ✓' : 'Outros');
      if (outros.textContent !== txt) outros.textContent = txt;
      outros.setAttribute('aria-expanded', String(st.outros));
      if (outros.nextElementSibling) seg.append(outros);
    }
    // Atualizar vira ícone dentro da busca.
    const busca = $('label.m403-searchbar, .cq388-searchbar', box), refresh = $('[data-m408-refresh]', box);
    if (busca && refresh && !$('[data-mkt549-refresh]', busca)) {
      const b = doc.createElement('button'); b.type = 'button'; b.dataset.mkt549Refresh = '1'; b.setAttribute('aria-label', 'Atualizar preços'); b.title = 'Atualizar preços';
      b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
      busca.append(b);
    }
    const inp = $('input[data-m403-search], input[data-cq388-search]', box); if (inp && inp.placeholder !== 'Buscar ativo') inp.placeholder = 'Buscar ativo';
    // Uma ordenação só (botão que alterna).
    const ctr = $('.m408-controls', box);
    if (ctr) {
      let ord = $('[data-mkt549-ordem]', ctr);
      if (!ord) { ord = doc.createElement('button'); ord.type = 'button'; ord.dataset.mkt549Ordem = '1'; ctr.prepend(ord); }
      const atual = ($('.m408-sort-left [data-cqo].on', ctr) || {}).dataset?.cqo || 'lista';
      const label = '⇅ ' + (ORDEM.find(o => o[0] === atual) || ORDEM[0])[1];
      if (ord.textContent !== label) ord.textContent = label;
      const mapa = !!$('.m408-sort-right [data-cqv="mapa"].on', ctr);
      ctr.classList.toggle('mkt549-mapa', mapa);
    }
    // Extras recolhidos, abertos pelo menu Mais.
    for (const [k, sel] of [['comparar', 'details.simple-comparison'], ['fontes', 'details.simple-market-sources']]) {
      const d = $(sel, box) || $(sel, m); if (d) d.classList.toggle('mkt549-visivel', st.mostrar === k);
    }
    // Card de ADRs: só o essencial.
    const adr = $('#adr', box);
    if (adr) $$(':scope > p.sm.mut, :scope > div.sm.mut', adr).forEach((p, i) => p.classList.toggle('mkt549-oculto', i > 0));
  }

  function run() {
    const m = mk(); if (!m) return;
    try { radar(m); cotacoes(m); } catch (e) { console.warn('v549 mercado', e); }
  }
  let q = false;
  const agenda = () => { if (!q) { q = true; requestAnimationFrame(() => { q = false; run(); }); } };

  doc.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-mkt549="mais"]')) { e.preventDefault(); st.mais = !st.mais; agenda(); return; }
    const it = t.closest('[data-mkt549-ir]');
    if (it) {
      e.preventDefault(); const k = it.dataset.mkt549Ir; st.mais = false;
      if (k === 'lab' || k === 'jr') { st.mostrar = ''; ir(k); return; }
      if (k === 'ls') { st.mostrar = ''; const b = doc.getElementById('v512-lsbtn') || $('#app:not(.v503-fantasma) [data-v512="ls"]'); b?.click(); agenda(); return; }
      if (sub() !== 'cq') ir('cq');
      if (k === 'mapa') { st.mostrar = ''; $('#app:not(.v503-fantasma) :is(#cqbox,#cotbox) [data-cqv="mapa"]')?.click(); agenda(); return; }
      st.mostrar = k; agenda();
      setTimeout(() => {
        const alvo = k === 'radar' ? $('#app:not(.v503-fantasma) #mkt549-radar') : $(`#app:not(.v503-fantasma) ${k === 'comparar' ? 'details.simple-comparison' : 'details.simple-market-sources'}`);
        if (alvo) { if (alvo.tagName === 'DETAILS') alvo.open = true; alvo.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      }, 120);
      return;
    }
    if (t.closest('[data-mkt549-fechar]')) { st.mostrar = ''; agenda(); return; }
    if (t.closest('[data-mkt549-outros]')) { e.preventDefault(); st.outros = !st.outros; agenda(); return; }
    if (t.closest('[data-mkt549-refresh]')) { e.preventDefault(); $('#app:not(.v503-fantasma) :is(#cqbox,#cotbox) [data-m408-refresh]')?.click(); return; }
    if (t.closest('[data-mkt549-ordem]')) {
      e.preventDefault();
      const atual = ($('#app:not(.v503-fantasma) .m408-sort-left [data-cqo].on') || {}).dataset?.cqo || 'lista';
      const prox = ORDEM[(ORDEM.findIndex(o => o[0] === atual) + 1) % ORDEM.length][0];
      $(`#app:not(.v503-fantasma) .m408-sort-left [data-cqo="${prox}"]`)?.click(); agenda(); return;
    }
    if (t.closest('#app .m403-primary-tabs [data-navroute]')) { st.mais = false; st.mostrar = ''; }
    if (t.closest('.cqtabs button[data-cqa]')) st.outros = false;
    if (st.mais && !t.closest('#mkt549-mais')) { st.mais = false; agenda(); }
  }, true);
  doc.addEventListener('keydown', e => { if (e.key === 'Escape' && st.mais) { st.mais = false; agenda(); } });
  new MutationObserver(agenda).observe(doc.body, { childList: true, subtree: true });
  if (root.TraderUI?.onRender) root.TraderUI.onRender('mercado-simples-v549', run);
  doc.addEventListener('diario:render', run);
  root.MercadoSimples549 = Object.freeze({ run, estado: st });
  agenda();
})(window, document);
;
/* === melhorias-v550.js === */
/* v550 — destaque WIN/WDO, Análises recolhidas, Jornal junto de Notícias, primeiro acesso em 3 passos,
   "Continuar" em Estudos e revisão de regras repetidas/contraditórias. Nada é apagado sem o usuário tocar. */
(function (root, doc) {
  'use strict';
  if (root.Melhorias550) return;
  const $ = (s, el = doc) => el.querySelector(s);
  const $$ = (s, el = doc) => [...el.querySelectorAll(s)];
  const app = () => $('#app:not(.v503-fantasma)');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch { return d; } };
  const salvar = () => { try { save(); } catch {} };
  const ax = () => (g(() => S, null) ? (S.ax ??= {}) : {});

  /* ---------------- Mercado: Análises em blocos recolhidos ---------------- */
  const abertos = new Set();
  function analises(m) {
    const grid = $('.sw9grid', m); if (!grid) return;
    $$(':scope > div', grid).forEach((bloco, i) => {
      const tit = $(':scope > .sw9t', bloco); if (!tit) return;
      const chave = (tit.childNodes[0]?.textContent || tit.textContent).trim().slice(0, 60);
      if (!bloco.classList.contains('m550-sanf')) {
        bloco.classList.add('m550-sanf');
        tit.setAttribute('role', 'button'); tit.tabIndex = 0;
        if (i === 0 && !abertos.size) abertos.add(chave);
      }
      const aberto = abertos.has(chave);
      if (bloco.classList.contains('m550-aberto') !== aberto) bloco.classList.toggle('m550-aberto', aberto);
      const exp = String(aberto);
      if (tit.getAttribute('aria-expanded') !== exp) tit.setAttribute('aria-expanded', exp);
      if (tit.dataset.m550Chave !== chave) tit.dataset.m550Chave = chave;
    });
  }
  function alternaBloco(tit) {
    const k = tit.dataset.m550Chave; if (!k) return;
    abertos.has(k) ? abertos.delete(k) : abertos.add(k);
    const m = $('#app:not(.v503-fantasma) .dt395-native-mercado'); if (m) analises(m);
    setTimeout(() => root.dispatchEvent(new Event('resize')), 50);
  }

  /* ---------------- Mercado: Jornal do dia dentro de Notícias ---------------- */
  function jornal(m) {
    // v617: uma barra só — Notícias | Balanços da B3 | Jornal do Pregão.
    // "Jornal do dia" era o mesmo que "Jornal do Pregão"; o segundo nível confundia o destaque ativo.
    $$('[data-m550-ntnav]', m).forEach(b => b.remove());
    const aba = g(() => MKT.tab, '');
    const btn = (attr, val, txt) => { const b = doc.createElement('button'); b.type = 'button'; b.className = 'm406-switch-button'; b.dataset[attr] = val; b.setAttribute('aria-pressed', 'false'); b.textContent = txt; return b; };
    if (aba === 'jr') {
      $$('[data-m550-jornal],[data-m550-bomdia]', m).forEach(b => b.remove());
      const tabs = $('.m406-section-switch[data-m406-switch="jr"] .m406-switch-tabs', m);
      if (tabs && !$('[data-m550-nt]', tabs)) { tabs.setAttribute('aria-label', 'Seção de Notícias'); tabs.prepend(btn('m550Nt', 'noticias', 'Notícias'), btn('m550Nt', 'balancos', 'Balanços da B3')); }
      return;
    }
    if (aba !== 'nt') { $$('[data-m550-jornal],[data-m550-bomdia]', m).forEach(b => b.remove()); return; }
    const sw = $('.m406-section-switch[data-m406-switch="nt"]', m); if (!sw || $('[data-m550-jornal]', sw)) return;
    const tabs = $('.m406-switch-tabs', sw) || sw;
    tabs.append(btn('m550Jornal', 'jornal', 'Jornal do Pregão'), btn('m550Bomdia', 'bomdia', 'Bom Dia'));
  }

  /* ---------------- Início: primeiro acesso em 3 passos ---------------- */
  const PASSOS = [
    ['stop', 'Defina seu stop diário', 'Quanto você aceita perder no dia. O app avisa quando chegar perto.', 'Definir stop'],
    ['setup', 'Escolha seu setup', 'Veja o checklist de Índice e Dólar e as regras de operação.', 'Ver regras'],
    ['trade', 'Registre o primeiro trade', 'Entrada, stop, saída e a foto do gráfico. Leva um minuto.', 'Registrar trade']
  ];
  function guia(a) {
    const home = $('.v4-page.v4-home', a);
    const st = ax().guia550 ||= {};
    const semTrades = !(g(() => tradesTodos(), []) || []).length;
    // v1054: quem já usa o app (3+ dias de diário) não vê o guia de primeiro acesso.
    const veterano = Object.keys(g(() => S.days, {}) || {}).length >= 3;
    if (veterano && !st.forcar && !st.fim) { st.fim = Date.now(); salvar(); }
    let card = $('#m550-guia', a);
    if (!home || st.fim || (!semTrades && !st.forcar)) { card?.remove(); return; }
    if (!semTrades) st.trade = 1;
    if (PASSOS.every(p => st[p[0]])) { st.fim = Date.now(); salvar(); card?.remove(); return; }
    if (!card) { card = doc.createElement('section'); card.id = 'm550-guia'; card.className = 'v4-card'; card.setAttribute('aria-label', 'Primeiros passos'); }
    if (home.firstElementChild !== card) home.prepend(card);
    const feitos = PASSOS.filter(p => st[p[0]]).length;
    const html = `<div class="m550-guia-top"><h2>Comece em 3 passos</h2><button type="button" data-m550-pular>Pular</button></div><p class="m550-guia-sub">${feitos} de 3 feitos</p><ol>${PASSOS.map(([k, t, s, b]) => `<li class="${st[k] ? 'feito' : ''}"><div><b>${t}</b><small>${s}</small></div>${st[k] ? '<span class="m550-ok" aria-label="Feito">✓</span>' : `<button type="button" data-m550-passo="${k}">${b}</button>`}</li>`).join('')}</ol>`;
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
  }
  function irPasso(k) {
    const st = ax().guia550 ||= {};
    if (k !== 'trade') { st[k] = 1; salvar(); }
    if (k === 'stop') { const b = $('#app:not(.v503-fantasma) [data-dt414-go="painel"]'); if (b) b.click(); else { try { tab = 'painel'; render(); } catch {} } }
    if (k === 'setup') { try { tab = 'regras'; render(); scrollTo(0, 0); } catch {} }
    if (k === 'trade') { const b = $('[data-dt393-action="newtrade"]'); if (b) b.click(); else { try { tab = 'ops'; render(); } catch {} } }
  }

  /* ---------------- Estudos: continuar de onde parou ---------------- */
  function lembrar(tipo, id, titulo) { const a = ax(); a.estUltimo = { tipo, id, titulo: String(titulo || '').slice(0, 90), em: Date.now() }; salvar(); }
  function continuar(a) {
    const page = $('.dt397-studies', a);
    let card = $('#m550-continuar', a);
    const ult = ax().estUltimo;
    /* v596: o card entra em Hoje > Continuar último estudo. */
    const alvo = page && $('.v596-continuar .dt397-panel-head', page);
    if (!alvo || !ult?.titulo) { card?.remove(); return; }
    if (!card) { card = doc.createElement('section'); card.id = 'm550-continuar'; card.setAttribute('aria-label', 'Continuar estudo'); }
    if (card.previousElementSibling !== alvo) alvo.after(card);
    const html = `<div><small>${ult.tipo === 'aula' ? 'Última aula' : 'Último livro'}</small><b>${esc(ult.titulo)}</b></div><button type="button" data-m550-continuar>Continuar</button>`;
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
  }
  function abrirUltimo() {
    const u = ax().estUltimo; if (!u) return;
    if (u.tipo === 'livro') { const b = doc.createElement('button'); b.dataset.a = 'openbook'; b.dataset.id = u.id; b.hidden = true; ($('#app:not(.v503-fantasma)') || doc.body).append(b); b.click(); b.remove(); return; }
    const v = $('#app:not(.v503-fantasma) [data-dt397-view="aul"]'); v?.click();
    let n = 0; const t = setInterval(() => { const it = $(`#app:not(.v503-fantasma) [data-auopen="${CSS.escape(u.id)}"]`); if (it || ++n > 20) { clearInterval(t); it?.click(); } }, 150);
  }

  /* ---------------- Regras: repetidas e contraditórias ---------------- */
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const CONFLITOS = [
    [/\b3\s*(r|vezes o risco)\b|pelo menos 3r/i, 'O seu plano usa stop de 300 pts e 1º alvo de 200 pts no índice: um alvo mínimo de 3 vezes o risco não bate com ele.'],
    [/\b1% do capital\b/i, 'O seu plano usa stop diário de R$ 200 por contrato: confira se o limite de 1% do capital ainda vale.'],
    [/5 minutos antes e depois de noticia/i, 'O plano diz para não operar em horário de notícia; confira se os 5 minutos continuam valendo.']
  ];
  function revisar() {
    const rules = g(() => S.rules, []) || [], ok = ax().regrasOk || {};
    const itens = [], vistos = new Map();
    for (const r of rules) {
      const k = norm(r.t); if (!k) continue;
      if (vistos.has(k) && !ok[r.id]) itens.push({ r, motivo: 'Repete: "' + vistos.get(k).t + '"' });
      else vistos.set(k, r);
    }
    const temPlano = rules.some(r => String(r.id).startsWith('po-'));
    if (temPlano) for (const r of rules) { if (ok[r.id] || String(r.id).startsWith('po-')) continue; const c = CONFLITOS.find(([re]) => re.test(r.t)); if (c && !itens.some(i => i.r === r)) itens.push({ r, motivo: c[1] }); }
    return itens;
  }
  function regras(a) {
    if (g(() => tab, '') !== 'regras') return;
    const alvo = $('.po-regras', a) || $('h1', a); if (!alvo) return;
    const itens = revisar();
    let card = $('#m550-regras', a);
    if (!itens.length) { card?.remove(); return; }
    if (!card) { card = doc.createElement('section'); card.id = 'm550-regras'; card.className = 'card'; }
    if (alvo.nextElementSibling !== card) alvo.after(card);
    const html = `<h3>Regras para revisar (${itens.length})</h3><p class="sm mut">Algumas regras se repetem ou não batem com o seu plano. Nada é removido sem você tocar.</p>${itens.map(({ r, motivo }) => `<div class="m550-rv"><div><b>${esc(r.t)}</b><small>${esc(motivo)}</small></div><div class="m550-rv-acoes"><button type="button" data-m550-remover="${esc(r.id)}">Remover</button><button type="button" data-m550-manter="${esc(r.id)}">Manter</button></div></div>`).join('')}`;
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
  }
  function removerRegra(id) {
    const b = doc.createElement('button'); b.dataset.a = 'delrule'; b.dataset.id = id; b.hidden = true;
    ($('#app:not(.v503-fantasma)') || doc.body).append(b); b.click(); b.remove();
  }

  /* ---------------- ciclo ---------------- */
  function run() {
    const a = app(); if (!a) return;
    const t = g(() => tab, '');
    try {
      const m = $('.dt395-native-mercado', a);
      if (m) { const sub = g(() => MKT.tab, ''); if (sub === 'lab') analises(m); if (sub === 'nt' || sub === 'jr') jornal(m); }
      if (t === 'home') guia(a);
      if (t === 'estudos') continuar(a);
      regras(a);
    } catch (e) { console.warn('v550', e); }
  }
  let q = false;
  const agenda = () => { if (!q) { q = true; requestAnimationFrame(() => { q = false; run(); }); } };
  doc.addEventListener('click', e => {
    const t = e.target;
    let el;
    if ((el = t.closest('.m550-sanf > .sw9t'))) { alternaBloco(el); return; }
    const ntv = t.closest('[data-m550-nt]');
    if (ntv) { e.preventDefault(); e.stopPropagation(); try { ntv.dataset.m550Nt === 'balancos' ? GOR.bal() : GOR.noticias ? GOR.noticias() : ((MKT.tab = 'nt'), render()); scrollTo(0, 0); } catch {} return; }
    if ((el = t.closest('[data-m550-jornal]'))) { e.preventDefault(); e.stopPropagation(); try { sessionStorage.setItem('diario-mercado-jornal-secao', 'jornal'); } catch {} try { root.DiarioJornalModo?.('edicao'); MKT.tab = 'jr'; render(); scrollTo(0, 0); } catch {} return; }
    if ((el = t.closest('[data-m550-bomdia]'))) { e.preventDefault(); e.stopPropagation(); try { sessionStorage.setItem('diario-mercado-jornal-secao', 'jornal'); } catch {} try { root.DiarioJornalModo?.('bomdia'); MKT.tab = 'jr'; render(); scrollTo(0, 0); } catch {} return; }
    if ((el = t.closest('[data-m550-passo]'))) { e.preventDefault(); irPasso(el.dataset.m550Passo); agenda(); return; }
    if (t.closest('[data-m550-pular]')) { const st = ax().guia550 ||= {}; st.fim = Date.now(); salvar(); agenda(); return; }
    if (t.closest('[data-m550-continuar]')) { e.preventDefault(); abrirUltimo(); return; }
    if ((el = t.closest('[data-m550-remover]'))) { e.preventDefault(); removerRegra(el.dataset.m550Remover); agenda(); return; }
    if ((el = t.closest('[data-m550-manter]'))) { e.preventDefault(); (ax().regrasOk ||= {})[el.dataset.m550Manter] = Date.now(); salvar(); agenda(); return; }
    if ((el = t.closest('[data-a="openbook"][data-id]')) && !el.hidden) { const tt = el.querySelector('b')?.textContent; if (tt) lembrar('livro', el.dataset.id, tt); }
    if ((el = t.closest('[data-auopen]'))) { const tt = el.querySelector('b, strong, h3')?.textContent || el.textContent; lembrar('aula', el.dataset.auopen, tt.trim()); }
  }, true);
  doc.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.m550-sanf > .sw9t')) { e.preventDefault(); alternaBloco(e.target.closest('.m550-sanf > .sw9t')); } });
  new MutationObserver(agenda).observe(doc.body, { childList: true, subtree: true });
  root.Melhorias550 = Object.freeze({ run, revisar });
  agenda();
})(window, document);
;
/* === profit-cotacoes-v552.js === */
/* v552 — com a ponte ao vivo, as cotações da B3 vêm do Profit.
   A ponte publica os contratos como WINFUT/WDOFUT/INDFUT/DOLFUT; a versão anterior só aceitava WINZ26 etc. */
(function (root, doc) {
  'use strict';
  if (root.ProfitCotacoes552 || typeof cqPonte !== 'function') return;
  const FUT = /^(WIN|WDO|IND|DOL)(?:FUT|[FGHJKMNQUVXZ]\d\d|\$N?)$/;
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch { return d; } };
  // v945: a data de atualização da ponte não substitui a hora do último negócio.
  // O Profit pode republicar o fechamento horas depois sem novo trade.
  const horarioNegocio = row => {
    const data = String(row?.dat || '').trim();
    const hora = String(row?.hor || '').trim();
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data);
    const hm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(hora);
    if (!match || !hm) return null;
    const [,dia,mes,ano] = match;
    const time = ano+'-'+mes+'-'+dia+'T'+hm[1]+':'+hm[2]+':'+(hm[3] || '00')+'-03:00';
    const n = Date.parse(time);
    return Number.isFinite(n) && n <= Date.now()+60000 &&
      new Date(n).toLocaleDateString('en-GB',{timeZone:'America/Sao_Paulo'}) ===
      dia+'/'+mes+'/'+ano ? new Date(n).toISOString() : null;
  };
  const EDGE='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/profit-quotes';
  let edgePending=null,pontePending=null,projeto=null;
  let amostra=new Map();
  // v1683: B3 e Nova York fechadas, 5 min (o Profit não manda preço novo); perto da abertura volta a 2 s.
  const parado=()=>(root.DiarioNuvem?.nivel?.()||0)>0;
  const edgeInterval=()=>{try{if(parado())return 300000;const s=root.DiarioSessoes?.session?.('WIN');return s?.verified&&!s.tradable?30000:2000;}catch{return 2000}};
  // O wrapper nunca volta ao polling antigo do Supabase após falha local.
  async function atualizaPonte(force, edgeOnly) {
    try {
      const owner = SESS?.uid;
      const destino = SESS?.projectUrl || '';
      if (CQ.owner !== owner || projeto !== destino) {
        if(edgePending)edgePending.abort();
        amostra=new Map();
        Object.assign(CQ,{pf:{},saved:{},pfTs:0,cloudTs:0,edgeTs:0,legacyTs:0,edgeOk:false,edgeOwner:null,ponte:null,owner});
        projeto=destino;
      }
      if (!owner) return;
      const mesmaSessao=()=>SESS?.uid===owner&&(SESS?.projectUrl||'')===destino;
      const configured = root.DIARIO_PONTE_LOCAL?.cotacoesUrl || '';
      // v945: consultas automáticas ao Supabase seguem a cada 15min.
      // Ação explícita de Atualizar pode revalidar antes, limitada a uma vez a cada 15s.
      const manual = force === true;
      let linhas = null, edge=false;
      // Apenas o canal privado Cloudflare é consultado em segundos. A sessão já existente é reutilizada.
      if (SESS.at && !root.DIARIO_DEMO && CQ.edgeOk && Date.now()-(CQ.edgeTs||0)<edgeInterval())return;
      if (SESS.at && !root.DIARIO_DEMO && Date.now()-(CQ.edgeTs||0)>=(CQ.edgeOk||parado()?edgeInterval():30000)) {
        if(edgePending) return;
        const controller=new AbortController();edgePending=controller;CQ.edgeTs=Date.now();
        try {
          if(typeof tok==='function'&&Number(SESS.exp)-Date.now()<60000)await tok();
          if(!mesmaSessao()||controller.signal.aborted)return;
          const response=await fetch(EDGE,{headers:{Authorization:'Bearer '+SESS.at},credentials:'omit',cache:'no-store',redirect:'manual',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(3500)])});
          if(response.ok){
            const result=await response.json(), age=Date.now()-Date.parse(result.received_at);
            if(result.ok===true&&Array.isArray(result.cotacoes)&&result.cotacoes.length&&age>=-60000&&age<=45000){linhas=result.cotacoes;edge=true}
            // v1501: versão que a ponte do PC informou (só quando o canal já conhece o campo; sem bloquear nada).
            if(result.ok===true&&result.ponte&&typeof result.ponte==='object'&&mesmaSessao()){CQ.ponte={versao:Number.isSafeInteger(result.ponte.versao)?result.ponte.versao:null,em:result.ponte.em||null};try{root.DiarioPonteVersao?.registrar?.(CQ.ponte)}catch{}}
          }
          if(mesmaSessao())CQ.edgeOk=edge;
        }catch{if(controller.signal.aborted)return;if(mesmaSessao())CQ.edgeOk=false}
        finally{if(edgePending===controller)edgePending=null}
      }
      if(!mesmaSessao())return;
      if(edgeOnly&&!edge&&!configured)return;
      if(!edge && Date.now() - ((CQ.edgeOwner===owner?CQ.legacyTs:CQ.pfTs) || 0) < (configured ? 2000 : manual ? 15e3 : 15 * 6e4)) return;
      CQ.pfTs = Date.now();if(!edge)CQ.legacyTs=CQ.pfTs;
      if (!edge && configured) {
        try {
          const url = new URL(configured);
          if (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)) {
            const response = await fetch(url.href,{signal:AbortSignal.timeout(4000),cache:'no-store',credentials:'omit'});
            if (response.ok) { const result = await response.json(); linhas = Array.isArray(result) ? result : result.cotacoes; }
          }
        } catch { /* servidor local indisponível; último fechamento permanece disponível */ }
      }
      // Apenas snapshot de reserva: no máximo uma consulta a cada 15 minutos, nunca por segundo.
      if (!mesmaSessao()) return;
      if (!Array.isArray(linhas)) {
        if(edgeOnly)return;
        if (Date.now() - (CQ.cloudTs || 0) < (manual ? 15e3 : 15 * 6e4)) return;
        CQ.cloudTs = Date.now();
        linhas = await (await rq('/rest/v1/cotacoes?select=ticker,ult,var,updated_at,dat,hor,abe,max,min,fec,neg&limit=250&user_id=eq.' + encodeURIComponent(owner),{
          signal:AbortSignal.timeout(4000),cacheRefresh:manual,consultaOpcional:!manual
        })).json();
      }
      if (!mesmaSessao() || !Array.isArray(linhas)) return;
      const t = {}, saved = {}, vig = { WIN: codFut('WIN'), WDO: codFut('WDO'), IND: codFut('IND'), DOL: codFut('DOL') };
      const atual = new Map();
      (linhas || []).forEach(o => {
        const s = String(o.ticker || '').toUpperCase();
        if (!(+o.ult > 0) || !Number.isFinite(Date.parse(o.updated_at)) || Date.parse(o.updated_at) > Date.now()+60000) return;
        const real=horarioNegocio(o);
        if(edge&&!real)return;
        const negociadoEm = real || o.updated_at;
        const anterior = amostra.get(s);
        const linha = atual.get(s);
        if (!linha || Date.parse(negociadoEm) >= Date.parse(linha.updated_at)) {
          atual.set(s, anterior && Date.parse(anterior.updated_at) > Date.parse(negociadoEm)
            ? anterior : {...o,ticker:s,updated_at:negociadoEm});
        }
        const n = { px: +o.ult, d1: o.var != null && isFinite(+o.var) ? +o.var : null,
          tk: s, em: negociadoEm, recebidoEm: o.updated_at };
        // v1675: abertura, máxima, mínima, fechamento anterior e negócios do Profit (caixinha ao passar o mouse).
        for (const [k, de] of [["abe","abe"],["max","max"],["min","min"],["fec","fec"],["neg","neg"]]) { const v = +o[de]; if (o[de] != null && isFinite(v) && v > 0) n[k] = v; }
        const older = saved[s];
        if (!older || Date.parse(n.em) > Date.parse(older.em)) saved[s] = n;
        const stale = Date.now() - Date.parse(n.em) > 3 * 6e4;
        if (!stale) t[s] = n;
        const r = FUT.exec(s);
        // Contrato vigente tem prioridade; depois o contínuo (WINFUT); depois qualquer outro.
        if (r) {
          const k = '@' + r[1];
          // Never use an expired contract as the generic current future.
          if (s !== vig[r[1]] && !/FUT$/.test(s)) return;
          for (const target of stale ? [saved] : [saved,t]) {
            const current = target[k];
            if (!current || (s === vig[r[1]] && current.tk !== vig[r[1]]) || (s === current.tk && Date.parse(n.em)>Date.parse(current.em))) target[k] = n;
          }
        }
      });
      // A reserva nunca apaga um negócio do canal de borda comprovadamente mais novo.
      if(!edge&&CQ.edgeOwner===owner){
        for(const [s,n] of Object.entries(CQ.saved||{})){
          if(Date.parse(n.em)>(Date.parse(saved[s]?.em)||0)){
            saved[s]=n;delete t[s];
          }
        }
      }
      if(edge)CQ.edgeOwner=owner;
      for(const s of Object.keys(saved)){
        if(!s.startsWith('@')&&!atual.has(s)&&amostra.has(s))atual.set(s,amostra.get(s));
      }
      amostra=atual;
      const sig=o=>JSON.stringify(Object.entries(o||{}).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,v.px,v.d1,v.em]));
      const mudou=sig(CQ.pf)!==sig(t)||sig(CQ.saved)!==sig(saved);
      CQ.pf = t; CQ.saved = saved;if(mudou)CQ.profitRevision1022=(CQ.profitRevision1022||0)+1;
      // v946: notifica consumidores em memória (Research/Terminal) apenas após
      // snapshot válido; sem criar novas consultas, polling ou divulgar preços.
      if (mudou && typeof doc.dispatchEvent === 'function' && typeof root.CustomEvent === 'function')
        doc.dispatchEvent(new root.CustomEvent('diario:profit-cotacoes',{
          detail:{uid:owner,aoVivo:Object.keys(t).length,fechamento:Object.keys(saved).length}
        }));
    } catch { return; /* falha da ponte não religa consultas rápidas do legado */ }
  }
  cqPonte = function(force=false,edgeOnly=false) {
    if(!pontePending)pontePending=atualizaPonte(force,edgeOnly).finally(()=>{pontePending=null});
    return pontePending;
  };
  // Ação humana no botão Atualizar, sem criar polling rápido no Supabase.
  doc.addEventListener('click', event => {
    if (!event.target?.closest?.('[data-cqr]')) return;
    Promise.resolve().then(() => cqPonte(true)).then(() => cqPinta()).catch(() => {});
  });
  // Ciclo de vida: timer só com uma tela consumidora visível, encerrado na saída.
  let tickerTimer=null,tickBusy=false;
  const market=()=>g(()=>tab,'')==='mercado'&&g(()=>MKT.tab,'')==='cq';
  const home=()=>g(()=>tab,'')==='home';
  // v1780: Rotina e Trades com posição aberta; sem posição aberta, essas telas não consultam.
  const trades=()=>g(()=>lvNaTela(),false);
  const active=()=>!doc.hidden&&!!g(()=>SESS?.uid&&SESS?.at,null)&&(home()||market()||trades()||g(()=>tab,'')==='live'||g(()=>tab,'')==='terminal'||g(()=>tab,'')==='term'||!!doc.getElementById?.('ap-root'));
  async function tick(){
    if(tickBusy||!active())return;
    tickBusy=true;
    try{
      const antes=g(()=>CQ.profitRevision1022,0);await cqPonte(false,home()||trades());
      if(!active()||!market()||g(()=>CQ.profitRevision1022,0)===antes||doc.activeElement?.matches?.('#cotbox input, #cqbox input'))return;
      if(typeof cqMorph==='function')cqMorph();else cqPinta();
    }catch{}finally{tickBusy=false}
  }
  function ciclo(){
    if(!active()){
      if(tickerTimer!==null){clearInterval(tickerTimer);tickerTimer=null}
      if(edgePending)edgePending.abort();
      return;
    }
    if(tickerTimer===null){tickerTimer=setInterval(tick,2000);void tick()}
  }
  doc.addEventListener('visibilitychange',ciclo);
  doc.addEventListener('diario:tela',()=>requestAnimationFrame(ciclo));
  // Linha de fonte curta no lugar do parágrafo longo.
  function fonte() {
    const box = doc.querySelector('#app:not(.v503-fantasma) #cotbox'); if (!box || box.classList.contains('market-quotes')) return;
    const p = [...box.querySelectorAll(':scope > div.sm.mut')].find(d => /^Fonte:/.test(d.textContent.trim()));
    if (!p) return;
    const vivo = Object.keys(g(() => CQ.pf, {}) || {}).length > 0;
    const txt = vivo ? 'Preços da B3 ao vivo pelo Profit. Exterior, moedas e cripto pelo TradingView.' : 'Ponte do Profit desligada: preços do TradingView, B3 com até 15 min de atraso.';
    p.classList.add('m552-fonte', 'v552-fonte');
    if (p.textContent !== txt) p.textContent = txt;
  }
  let q = false;
  new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(() => { q = false; fonte(); ciclo(); }); } }).observe(doc.body, { childList: true, subtree: true });
  root.ProfitCotacoes552 = Object.freeze({
    FUT,
    async ler(edgeOnly=false) {
      const owner=g(()=>SESS?.uid,null), destino=g(()=>SESS?.projectUrl,'')||'';
      if(!owner||root.DIARIO_DEMO)return [];
      await cqPonte(false,edgeOnly);
      return owner===SESS?.uid&&owner===CQ.owner&&(SESS?.projectUrl||'')===destino&&projeto===destino
        ? [...amostra.values()] : [];
    }
  });
  ciclo();
})(window, document);
;
/* === tape-live.js === */
/* Gerado de src/market/tape-live.js · SHA256 1fec1c985512f6eb559ca8dc6430f3b3f939c4b8799b4e7434a79e486d768e60 */
(function(root,doc){"use strict";if(root.TapeLiveQuote)return;const BIN=Object.freeze({"BTC-USD":"btcusdt","ETH-USD":"ethusdt","SOL-USD":"solusdt","XRP-USD":"xrpusdt"});const PF=Object.freeze({"^BVSP":["IBOV","BVSP","IBOVESPA","^BVSP","IBOV.SA"],"BRL=X":["USDBRL"],"DX-Y.NYB":["DXY"],"^GSPC":["SPX"],"^IXIC":["NDX","NASDAQ"],"^DJI":["DJI","DOW"],"CL=F":["WTI"],"GC=F":["OURO"],EWZ:["EWZ"]});const ultimo=new Map;const numero=x=>x===null||x===undefined||x===""?null:Number.isFinite(Number(x))?Number(x):null;function instante(x){if(typeof x==="number"&&Number.isFinite(x))return x>1e12?x:x>1e9?x*1e3:x;const data=Date.parse(x||"");return Number.isFinite(data)?data:0}function monta(dado,fonte,agora,ttl,natureza){if(!dado)return null;const px=numero(dado.px==null?dado.ult:dado.px);const ts=instante(dado.ts||dado.up||dado.em||dado.updated_at||dado.horarioPreco);if(!(px>0)||!ts||ts>agora+6e4||agora-ts>ttl)return null;let chg=numero(dado.d1==null?dado.var:dado.d1);if(chg==null&&numero(dado.fec)>0)chg=(px/numero(dado.fec)-1)*100;return{px:px,chg:chg,fonte:fonte,dadoEm:new Date(ts).toISOString(),natureza:natureza,fechado:false}}function profit(chave,agora){const nomes=PF[chave]||(/^[A-Z]{4}\d{1,2}$/.test(chave)?[chave]:[]);if(!nomes.length)return null;const terminal=root.TRM?.TR;let local=null;try{local=typeof CQ==="object"?CQ.pf:null}catch{}for(const nome of nomes){for(const cache of[local,terminal?.profit]){const q=monta(cache?.[nome],"Profit · ponte",agora,9e4,"pregão");if(q)return q}const q=monta(root.TRM?.profitDe?.(nome),"Profit · ponte",agora,9e4,"pregão");if(q)return q}return null}function cripto(chave,agora){const par=BIN[chave];if(!par)return null;return monta(root.TRM?.TR?.px?.["BIN:"+par],"Binance · USDT (24h)",agora,45e3,"24h")}function finnhub(chave,agora){const simbolo=chave==="EWZ"?"EWZ":null;if(!simbolo)return null;const dado=root.TRM?.TR?.px?.["FH:"+simbolo];const q=monta(dado,"Finnhub · negociação",agora,9e4,"pregão");if(!q)return null;q.chg=null;if(dado?.horarioPreco){const horaFonte=instante(dado.horarioPreco);if(!horaFonte||horaFonte>agora+6e4||agora-horaFonte>9e4)return null;q.dadoEm=new Date(horaFonte).toISOString()}return q}function acaoUnica(chave,agora){const P=root.DiarioPreco;if(!/^[A-Z]{4}\d{1,2}$/.test(chave)||typeof P?.get!=="function")return undefined;let q=null;try{q=P.get(chave,"BR",agora)}catch{}const px=numero(q?.px);if(!(px>0))return null;const at=instante(q.at);return{px:px,chg:numero(q.d1),fechamentoAnterior:numero(q.ant),fonte:q.fonte||(q.src==="Profit"?"Profit":"TradingView"),dadoEm:at?new Date(at).toISOString():null,horarioPreco:at?new Date(at).toISOString():null,fechado:false}}function consulta(chave,agora=Date.now()){if(!root.DIARIO_DEMO){const u=acaoUnica(chave,agora);if(u!==undefined)return u}const central=root.DiarioMarketData;if(central?.has(chave)&&!root.DIARIO_DEMO)return central.get(chave);if(chave==="EWZ"){let adr=null;try{adr=root.DiarioEwzCotacao?.()||null}catch{}if(adr&&Number.isFinite(adr.px)&&adr.px>0&&typeof adr.chg==="number"&&Number.isFinite(adr.chg)){ultimo.set(chave,adr);return adr}}const q=profit(chave,agora)||cripto(chave,agora)||finnhub(chave,agora);if(q){ultimo.set(chave,q);return q}const dadosBackup=root.tapeDados?.();const anterior=ultimo.get(chave);return!dadosBackup?.[chave]&&anterior?{...anterior,fechado:true}:null}root.tapeVivo=consulta;function conexoes(){if(doc.hidden||typeof navigator!=="undefined"&&navigator.onLine===false||root.DIARIO_DEMO)return;try{if(typeof tab!=="undefined"&&["home","dia"].includes(tab))root.DiarioInteligenciaEtapa1?.refresh?.();root.QuoteConnection?.sockets?.();if(typeof SESS!=="undefined"&&SESS?.at)root.TRM?.trBinance?.(["btcusdt","ethusdt","solusdt","xrpusdt"],"tape")}catch{}}async function ponte(){if(doc.hidden||root.DIARIO_DEMO||!root.DIARIO_PONTE_LOCAL?.cotacoesUrl||typeof cqPonte!=="function")return;try{await cqPonte();root.tapeRedraw?.()}catch{}}let ultimaBordaV1027=0;function desenha(){if(doc.hidden)return;root.tapeRedraw?.();root.DiarioPreco?.ciclo?.();try{root.DiarioHoverCotacao?.dia?.()}catch{}try{root.DiarioMeusEstudos?.vigiar?.()}catch{}if(typeof tab==="undefined")return;const painel=["home","dia"].includes(tab);if(painel)root.DiarioInteligenciaEtapa1?.atualizarPulso?.();if(tab==="home")root.DiarioVivo?.atualizarInicio?.();if(tab==="home")root.__dt1469RadarVivo?.();if(tab==="mercado")root.DiarioIndicesB3?.vivo?.();if(tab==="mercado"){try{root.__dt962Pulso?.()}catch{}}if(!painel&&tab!=="mercado")return;if(root.DIARIO_DEMO||typeof navigator!=="undefined"&&navigator.onLine===false)return;if(Date.now()-ultimaBordaV1027<1e4)return;ultimaBordaV1027=Date.now();root.DiarioMarketData?.refresh?.().then(()=>{if(!doc.hidden){root.tapeRedraw?.();root.DiarioInteligenciaEtapa1?.atualizarPulso?.();root.DiarioVivo?.atualizarInicio?.()}}).catch(()=>{})}setTimeout(conexoes,700);setInterval(conexoes,6e4);setInterval(ponte,15e3);setInterval(desenha,2e3);doc.addEventListener("visibilitychange",()=>{if(!doc.hidden){ultimaBordaV1027=0;conexoes();ponte();desenha()}});doc.addEventListener("diario:tela",()=>{if(!doc.hidden&&typeof tab!=="undefined"&&["home","dia"].includes(tab)){ultimaBordaV1027=0;desenha()}});root.addEventListener?.("online",()=>{ultimaBordaV1027=0;conexoes();ponte();desenha()});root.TapeLiveQuote=Object.freeze({consulta:consulta,monta:monta,instante:instante,fonte:"Profit/Finnhub/Binance"})})(window,document);
;
/* === src/market/relogio-ciclo-v1707.js === */
/* v1707 — Relógio do ciclo (Mercado › Tempo): condições financeiras × lucro das empresas, EUA e Brasil.
 * Dados prontos em dados-publicos/relogio-ciclo.json (scripts/atualizar-relogio-ciclo.mjs). As contas moram aqui e servem ao robô, à tela e aos testes.
 * Cada mês usa só o que já se sabia: o lucro entra com 3 meses de atraso (prazo do balanço). É alarme de risco, não sinal de compra ou venda. */
(function (root, fab) {
  const api = fab(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRelogio = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const FASES = {
    fs: { n: 'Frouxo, lucro subindo', c: 'Dinheiro fácil e lucro crescendo.' },
    as: { n: 'Apertado, lucro subindo', c: 'O lucro cresce, mas o dinheiro ficou caro.' },
    ac: { n: 'Apertado, lucro caindo', c: 'Fase de estresse: dinheiro caro e lucro menor.' },
    fc: { n: 'Frouxo, lucro caindo', c: 'O dinheiro já aliviou, o lucro ainda não.' }
  };
  const fase = (x, y) => (!fin(x) || !fin(y) ? null : (x >= 0 ? 'f' : 'a') + (y >= 0 ? 's' : 'c'));
  const soma = (ym, k) => { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + k; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); };
  const med = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const dp = (a) => { const m = med(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
  /** Quanto o último valor está acima ou abaixo da média da janela, em desvios. Sinal trocado: positivo = mais frouxo. */
  function folga(jan) { if (jan.length < 12 || jan.some((v) => !fin(v))) return null; const s = dp(jan); return s > 0 ? -(jan[jan.length - 1] - med(jan)) / s : null; }
  /** 12 meses seguintes a partir do fechamento do mês: variação e maior queda abaixo daquele preço. Mês sem 12 meses completos fica fora. */
  function seguinte(diario, ym) {
    const ate = soma(ym, 12), ult = diario[diario.length - 1]?.[0].slice(0, 7); if (!ult || ult <= ate) return null;
    let i = -1, f = -1; for (let k = 0; k < diario.length; k++) { const m = diario[k][0].slice(0, 7); if (m <= ym) i = k; if (m <= ate) f = k; else break; }
    if (i < 0 || diario[i][0].slice(0, 7) !== ym) return null; let mn = 0; for (let k = i; k <= f; k++) mn = Math.min(mn, diario[k][1] / diario[i][1] - 1);
    return { r: (diario[f][1] / diario[i][1] - 1) * 100, q: mn * 100 };
  }
  /** pontos: [{ m, x, y, r?, q? }] → média por fase, com meses e episódios (vezes em que a fase começou). */
  function porFase(pts) {
    const o = {}, t = { n: 0, r: 0, q: 0 }; let ant = null;
    for (const p of pts) { const f = fase(p.x, p.y); if (!f || !fin(p.q)) { ant = null; continue; } const a = (o[f] = o[f] || { n: 0, ep: 0, r: 0, q: 0 }); a.n++; a.r += p.r; a.q += p.q; if (f !== ant) a.ep++; ant = f; t.n++; t.r += p.r; t.q += p.q; }
    for (const a of [...Object.values(o), t]) if (a.n) { a.r /= a.n; a.q /= a.n; }
    /* "Separou" só quando a fase de estresse teve a pior queda média e passou da média geral em 3 pontos ou mais. */
    const pior = Object.entries(o).sort((a, b) => a[1].q - b[1].q)[0];
    return { fases: o, todos: t, separa: !!pior && pior[0] === 'ac' && t.q - pior[1].q >= 3 };
  }
  /** Meses mais parecidos com hoje: distância nas duas medidas, um por ano, a pelo menos 24 meses de hoje. */
  function parecidos(pts, q = 6) {
    const h = pts[pts.length - 1], lim = soma(h.m, -24), base = pts.filter((p) => fin(p.x) && fin(p.y)), cy = (v) => Math.max(-60, Math.min(60, v)), sx = dp(base.map((p) => p.x)), sy = dp(base.map((p) => cy(p.y))), anos = new Set();
    return base.filter((p) => p.m <= lim && fin(p.r)).map((p) => ({ ...p, d: Math.hypot((p.x - h.x) / sx, (cy(p.y) - cy(h.y)) / sy) })).sort((a, b) => a.d - b.d).filter((p) => { const a = p.m.slice(0, 4); if (anos.has(a)) return false; anos.add(a); return true; }).slice(0, q).sort((a, b) => a.m.localeCompare(b.m));
  }

  /* ---------- tela ---------- */
  const api30 = { pintor: null }; // v1730: no Terminal, quem redesenha é a janela dele
  const d = w.document, ST = { pais: 'eua', i: -1, tm: 0, dados: null, voo: null, volta: 0, erro: false };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mes = (m) => MES[+m.slice(5) - 1] + '/' + m.slice(2, 4);
  const nb = (v, c = 1) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—'), pc = (v, c = 1) => (fin(v) ? (v > 0 ? '+' : '') + nb(v, c) + '%' : '—');
  const W = 640, H = 460, M = 66, X = (x) => M + ((Math.max(-3.5, Math.min(3.5, x)) + 3.5) / 7) * (W - M - 14), Y = (y) => 14 + ((60 - Math.max(-60, Math.min(60, y))) / 120) * (H - 56);
  const caminho = (p, a, b) => { let s = ''; for (let i = Math.max(0, a); i <= b; i++) s += (s ? 'L' : 'M') + X(p[i].x).toFixed(1) + ' ' + Y(p[i].y).toFixed(1); return s; };
  const CSS = `.rc{display:grid;gap:16px;min-width:0}.rc>*,.rc-duo>*{min-width:0}.rc-duo{display:grid;gap:16px;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}.rc section{background:var(--gf-l1);border:1px solid var(--gf-bd);border-radius:var(--tm-raio,16px);padding:16px;color:var(--gf-tx)}.rc.rc.rc h3{font-size:16px!important;margin:0 0 4px!important;padding:0;color:var(--gf-tx)}.rc p{margin:0 0 8px;color:var(--gf-tx2);font-size:14px;line-height:1.5}.rc small{color:var(--gf-mut);font-size:12px;line-height:1.5}.rc-seg{display:inline-flex;gap:4px;background:var(--gf-l2);border-radius:var(--tm-raio,999px);padding:4px}.rc .rc-seg button,.rc .rc-play{min-height:40px;border-radius:var(--tm-raio,999px)!important;border:0!important;padding:0 18px!important;font-weight:600;font-size:14px!important;background:transparent!important;color:var(--gf-tx)!important;cursor:pointer;box-shadow:none!important}.rc .rc-seg button[aria-pressed=true],.rc .rc-play{background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important}.rc svg text{fill:var(--gf-tx2);font-size:14px}.rc svg .q{font-weight:700;fill:var(--gf-tx)}.rc-ctl{display:flex;gap:12px;align-items:center;margin-top:10px}.rc-ctl input{flex:1;min-width:0;height:40px;accent-color:var(--gf-ac)}.rc-mes{font:700 22px/1.1 var(--gf-mono);min-width:86px;text-align:right;font-variant-numeric:tabular-nums}.rc-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.rc-kpi div{background:var(--gf-l2);border-radius:var(--tm-raio,12px);padding:10px 12px}.rc-kpi b{display:block;font:700 20px/1.3 var(--gf-mono);font-variant-numeric:tabular-nums}.rc-fase{font-size:22px;font-weight:700;line-height:1.25;margin:2px 0 4px}.rc-b{display:grid;grid-template-columns:minmax(0,170px) minmax(0,1fr) 64px;gap:10px;align-items:center;font-size:14px;padding:7px 0;border-top:1px solid var(--gf-bd)}.rc-b i{display:block;height:14px;border-radius:var(--tm-raio,4px);background:var(--gf-mut)}.rc-b.rc-hoje i{background:var(--gf-ac)}.rc-b.rc-hoje b{color:var(--gf-tx)}.rc-b span:last-child{text-align:right;font-family:var(--gf-mono);font-variant-numeric:tabular-nums}.rc.rc.rc table{width:100%;min-width:0!important;border-collapse:collapse;font-size:14px}.rc.rc.rc th{font-size:12px!important;color:var(--gf-mut)!important;background:none!important;text-transform:none!important;letter-spacing:0!important;font-weight:600;text-align:right!important;padding:6px 4px!important;white-space:normal!important;position:static!important}.rc.rc.rc td{background:none!important;box-shadow:none!important;text-align:right;padding:8px 4px!important;white-space:nowrap;border-top:1px solid var(--gf-bd);font-family:var(--gf-mono);font-variant-numeric:tabular-nums}.rc.rc.rc th:first-child,.rc.rc.rc td:first-child{text-align:left!important}.rc-vivo{display:flex;flex-wrap:wrap;gap:8px}.rc-vivo span{background:var(--gf-l2);border-radius:var(--tm-raio,12px);padding:8px 12px;font-size:13px;color:var(--gf-tx2)}.rc-vivo b{font-family:var(--gf-mono);color:var(--gf-tx);font-variant-numeric:tabular-nums;margin-left:6px}.rc-aviso{background:var(--gf-l2);border-radius:var(--tm-raio,12px);padding:12px;margin-top:14px}.rc-aviso p{margin:0}.rc button:focus-visible,.rc input:focus-visible{outline:2px solid var(--gf-ac);outline-offset:2px}@media(max-width:900px){.rc-duo{grid-template-columns:minmax(0,1fr)}}@media(max-width:520px){.rc svg text{font-size:23px}.rc-b{grid-template-columns:minmax(0,120px) minmax(0,1fr) 58px}}`;
  function carregar() {
    if (ST.dados || ST.voo || Date.now() < ST.volta) return; // falhou: só tenta de novo depois de 20 s
    ST.erro = false;
    ST.voo = w.fetch('dados-publicos/relogio-ciclo.json').then((r) => { if (!r.ok) throw Error('HTTP'); return r.json(); }).then((j) => { ST.dados = j; }, () => { ST.erro = true; ST.volta = Date.now() + 20000; }).then(() => { ST.voo = null; repinta(); });
  }
  const P = () => ST.dados?.[ST.pais], atual = (p) => (ST.i < 0 || ST.i >= p.pontos.length ? p.pontos.length - 1 : ST.i);
  function relogio(p) {
    const n = p.pontos, i = atual(p), u = n[i], cx = X(0), cy = Y(0), v = [-40, -20, 0, 20, 40];
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Relógio do ciclo, ${mes(u.m)}: ${FASES[fase(u.x, u.y)].n}" data-gp-off style="width:100%;display:block">
      <rect x="${M}" y="14" width="${W - M - 14}" height="${H - 56}" rx="8" fill="var(--gf-l2)"/><rect x="${M}" y="${cy}" width="${cx - M}" height="${Y(-60) - cy}" fill="var(--gf-perda,#ef4444)" opacity=".1"/>
      ${v.map((q) => `<text x="${M - 6}" y="${Y(q) + 5}" text-anchor="end">${nb(q, 0)}%</text>`).join('')}<line x1="${M}" x2="${W - 14}" y1="${cy}" y2="${cy}" stroke="var(--gf-mut)"/><line x1="${cx}" x2="${cx}" y1="14" y2="${Y(-60)}" stroke="var(--gf-mut)"/>
      <path d="${caminho(n, 0, n.length - 1)}" fill="none" stroke="var(--gf-mut)" stroke-width="1" opacity=".38"/>
      <path data-rc-rastro d="${caminho(n, i - 24, i)}" fill="none" stroke="var(--gf-ac)" stroke-width="2.6" stroke-linejoin="round"/><circle data-rc-ponto cx="${X(u.x)}" cy="${Y(u.y)}" r="7" fill="var(--gf-ac)" stroke="var(--gf-l1)" stroke-width="2"/>
      <text class="q" x="${M + 10}" y="36">Apertado, lucro sobe</text><text class="q" x="${W - 24}" y="36" text-anchor="end">Frouxo, lucro sobe</text><text class="q" x="${M + 10}" y="${Y(-60) - 12}">Apertado, lucro cai</text><text class="q" x="${W - 24}" y="${Y(-60) - 12}" text-anchor="end">Frouxo, lucro cai</text>
      <text x="${cx}" y="${H - 12}" text-anchor="middle">← dinheiro mais caro · mais fácil →</text></svg>`;
  }
  /* v1708: preço único do app (DiarioMarketData e DiarioPreco; Treasury pelo registro de taxas). TRM.melhorPx não conhece índice, juro nem câmbio. */
  function precoVivo(k) {
    if (k === 'US10Y') { try { const r = ((typeof CQ !== 'undefined' ? CQ : w.CQ)?.d?.jur?.itens || []).find((x) => x.s === 'TVC:US10Y'); if (r?.px > 0) return { px: +r.px }; } catch {} const t = w.DiarioDados?.macro?.us10y?.(); return t?.v > 0 ? { px: t.v } : null; }
    if (/^DI1/.test(k)) { // v1710: a lista de juros de Cotações traz o contrato como DI1F28 ou DI1F2028
      try { const L = (typeof CQ !== 'undefined' ? CQ : w.CQ)?.d?.jur?.itens || [], longo = k.slice(0, 4) + '20' + k.slice(4), r = L.find((x) => [x.c, x.s].some((v) => { const t = String(v || '').toUpperCase().split(':').pop(); return t === k || t === longo; })); if (r?.px > 0) return { px: +r.px }; } catch {}
    }
    for (const f of [w.DiarioMarketData, w.DiarioPreco]) { try { const q = f?.get?.(k); if (q?.px > 0) return { px: +q.px, d1: [q.d1, q.var, q.chg].find((v) => v != null && v !== '' && Number.isFinite(+v)) }; } catch {} }
    return null;
  }
  /* v1710: abrindo direto no relógio, os juros ainda não tinham sido pedidos por nenhuma tela. Uma vez por abertura, pelos leitores que o app já tem. */
  let pediuJuros = false;
  function pedirJuros() {
    if (pediuJuros || w.DIARIO_DEMO) return; pediuJuros = true;
    const v = []; try { v.push(w.DiarioDados?.carregar?.()); } catch {} try { if (typeof cqCarrega === 'function') v.push(cqCarrega('jur', false)); } catch {}
    Promise.allSettled(v).then(repinta);
  }
  function vivo() {
    pedirJuros();
    const L = ST.pais === 'eua' ? [['S&P 500', '^GSPC', 0], ['VIX', '^VIX', 2], ['Juro de 10 anos', 'US10Y', 2, '%'], ['Dólar (DXY)', 'DX-Y.NYB', 2]] : [['Ibovespa', '^BVSP', 0], ['Dólar', 'BRL=X', 3], ['DI jan/28', 'DI1F28', 2, '%'], ['DI jan/31', 'DI1F31', 2, '%']];
    return L.map(([n, k, c, u]) => { const q = precoVivo(k), v = q && !u && q.d1 != null ? +q.d1 : null; return q ? `<span>${n}<b>${nb(q.px, c)}${u || ''}</b>${v != null ? `<b class="${v >= 0 ? 'g' : 'r'}">${pc(v, 2)}</b>` : ''}</span>` : ''; }).join('');
  }
  function muda(p) {
    const u = p.pontos[p.pontos.length - 1], f = fase(u.x, u.y), a = [];
    a.push(u.y >= 0 ? `o lucro de 12 meses passar a cair (hoje ${pc(u.y)})` : `o lucro de 12 meses voltar a crescer (hoje ${pc(u.y)})`);
    a.push(`o índice de condições ${u.x < 0 ? 'cair abaixo' : 'subir acima'} de ${nb(p.vira, 2)} (hoje ${nb(p.nivel, 2)})`);
    return `<p><b style="color:var(--gf-tx)">Muda de fase se:</b> ${a.join(', ou se ')}.${f === 'as' ? ' O alarme é o lucro cair com o dinheiro ainda apertado.' : ''}</p>`;
  }
  const corSeg = (on) => `border-radius:var(--tm-raio,999px)!important;background:var(${on ? '--gf-ac' : '--gf-l2'})!important;color:var(${on ? '--gf-ac-ink' : '--gf-tx'})!important`;
  function html() {
    carregar(); const p = P();
    if (!p) return `<style>${CSS}</style><div class="rc"><section><p>${ST.erro ? 'Não consegui abrir o relógio. Confira a internet e toque em Atualizar.' : 'Carregando o relógio do ciclo…'}</p></section></div>`;
    const br = ST.pais === 'br', n = p.pontos, u = n[n.length - 1], i = atual(p), F = p.teste, f = fase(u.x, u.y), mx = Math.min(...Object.values(F.fases).map((x) => x.q)), v = vivo(), ini = n.find((x) => fin(x.q)), fim = [...n].reverse().find((x) => fin(x.q));
    return `<style>${CSS}</style><div class="rc" data-rc-raiz data-noclaro>
      <div><div class="rc-seg" role="group" aria-label="País"><button type="button" data-rc-pais="eua" aria-pressed="${!br}" style="${corSeg(!br)}">Estados Unidos</button><button type="button" data-rc-pais="br" aria-pressed="${br}" style="${corSeg(br)}">Brasil</button></div></div>
      <div class="rc-duo"><section><h3>Relógio do ciclo · ${br ? 'Brasil' : 'Estados Unidos'}</h3><p>Lucro das empresas em 12 meses (altura) e condições financeiras (lado), mês a mês desde ${n[0].m.slice(0, 4)}.</p>${relogio(p)}
        <div class="rc-ctl"><button type="button" class="rc-play" style="background:var(--gf-ac)!important;color:var(--gf-ac-ink)!important;border-radius:var(--tm-raio,999px)!important" data-rc-play aria-label="Tocar a linha do tempo">${ST.tm ? 'Pausar' : 'Tocar'}</button><input type="range" min="0" max="${n.length - 1}" value="${i}" data-rc-barra aria-label="Mês do relógio" aria-valuetext="${mes(n[i].m)}"><span class="rc-mes" data-rc-mes>${mes(n[i].m)}</span></div>
        <small data-rc-leg>${legenda(n[i])}</small></section>
      <section><small>FASE DE HOJE · ${mes(u.m)}</small><div class="rc-fase">${FASES[f].n}</div><p>${FASES[f].c}</p>
        <div class="rc-kpi"><div><small>Lucro em 12 meses</small><b>${pc(u.y)}</b><small>até ${p.lucroAte}</small></div><div><small>Condições financeiras</small><b>${nb(u.x, 2)}</b><small>${u.x < 0 ? 'mais apertadas' : 'mais frouxas'} que a média de 12 meses</small></div></div>
        ${muda(p)}${br && fin(p.semPV) ? `<p>Sem Petrobras e Vale, o lucro ${p.semPV >= 0 ? 'sobe' : 'cai'} ${nb(Math.abs(p.semPV))}%.</p>` : ''}<div data-rc-agora${v ? '' : ' hidden'}><small>AGORA NO MERCADO</small><div class="rc-vivo" data-rc-vivo style="margin-top:6px">${v}</div></div><div class="rc-aviso"><h3>${F.separa ? 'Serve como alarme de risco' : 'Aqui o relógio só mostra a posição'}</h3><p>${F.separa ? `No histórico, a fase de estresse teve quedas maiores: ${nb(F.fases.ac.q)}% na média, contra ${nb(F.todos.q)}% de todos os meses. Ele não separa bem quanto a bolsa rende (${pc(F.fases.ac.r)} no estresse, ${pc(F.todos.r)} na média), só o tamanho do tombo.` : `Desde ${ini.m.slice(0, 4)}, a fase de estresse não teve as maiores quedas${F.fases.ac ? ` (${nb(F.fases.ac.q)}%, contra ${nb(F.todos.q)}% de todos os meses)` : ''}. Não use como alarme: são poucos ciclos para concluir.`}</p></div></section></div>
      <div class="rc-duo"><section><h3>Queda no caminho, por fase</h3><p>Maior queda ${br ? 'do Ibovespa' : 'do S&P 500'} nos 12 meses seguintes, na média. De ${mes(ini.m)} a ${mes(fim.m)}.</p>
        ${['fs', 'as', 'ac', 'fc'].map((k) => { const x = F.fases[k]; return x ? `<div class="rc-b${k === f ? ' rc-hoje' : ''}"><span><b>${FASES[k].n}</b><br><small>${x.n} meses, ${x.ep} ${x.ep === 1 ? 'vez' : 'vezes'}${k === f ? ' · fase de hoje' : ''}</small></span><i style="width:${Math.max(3, (x.q / mx) * 100)}%"></i><span>${nb(x.q)}%</span></div>` : ''; }).join('')}
        <div class="rc-b"><span>Todos os meses</span><i style="width:${(F.todos.q / mx) * 100}%;opacity:.5"></i><span>${nb(F.todos.q)}%</span></div></section>
      <section><h3>Meses parecidos com hoje</h3><p>O que a bolsa fez nos 12 meses seguintes. São ${p.parecidos.length} casos: mostra a dispersão, não uma previsão.</p><table><thead><tr><th scope="col">Mês</th><th scope="col">Lucro</th><th scope="col">Bolsa depois</th><th scope="col">Maior queda</th></tr></thead><tbody>${p.parecidos.map((x) => `<tr><td>${mes(x.m)}</td><td>${pc(x.y, 0)}</td><td class="${x.r >= 0 ? 'g' : 'r'}">${pc(x.r)}</td><td>${nb(x.q)}%</td></tr>`).join('')}</tbody></table></section></div>
      <section><h3>Como é feito</h3>
        <small>${p.metodo} Os meses se sobrepõem, então o número de vezes vale mais que o de meses. Não é recomendação de compra ou venda. Atualizado em ${new Date(ST.dados.gerado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Ideia do relógio: Raphael Figueredo; contas próprias com dados públicos.</small></section></div>`;
  }
  const legenda = (u) => `${FASES[fase(u.x, u.y)].n}. Lucro ${pc(u.y)}, condições ${nb(u.x, 2)}.${fin(u.r) ? ` Nos 12 meses seguintes a bolsa fez ${pc(u.r)}, com queda máxima de ${nb(u.q)}%.` : ''}`;
  function repinta() { try { if (api30.pintor) api30.pintor(); else w.DiarioExtremos?.repinta?.(); } catch {} }
  /** Move o ponto sem redesenhar a tela. */
  function mover(i) {
    const p = P(), r = d.querySelector('[data-rc-raiz]'); if (!p || !r) return parar(); ST.i = i; const u = p.pontos[i], q = (s) => r.querySelector(s);
    q('[data-rc-rastro]').setAttribute('d', caminho(p.pontos, i - 24, i)); const c = q('[data-rc-ponto]'); c.setAttribute('cx', X(u.x)); c.setAttribute('cy', Y(u.y)); q('[data-rc-mes]').textContent = mes(u.m); q('[data-rc-leg]').textContent = legenda(u);
    const b = q('[data-rc-barra]'); b.value = i; b.setAttribute('aria-valuetext', mes(u.m));
  }
  function parar() { clearInterval(ST.tm); ST.tm = 0; const b = d.querySelector('[data-rc-play]'); if (b) { b.textContent = 'Tocar'; b.setAttribute('aria-label', 'Tocar a linha do tempo'); } }
  function tocar() {
    const n = P().pontos.length; if (ST.tm) return parar(); if (ST.i < 0 || ST.i >= n - 1) mover(0);
    ST.tm = setInterval(() => { if (!d.querySelector('[data-rc-raiz]') || d.hidden) return parar(); const i = ST.i + 1; mover(i); if (i >= n - 1) { ST.i = -1; parar(); } }, 90); const b = d.querySelector('[data-rc-play]'); b.textContent = 'Pausar'; b.setAttribute('aria-label', 'Pausar a linha do tempo');
  }
  if (d?.addEventListener) {
    d.addEventListener('click', (e) => { const b = e.target.closest?.('[data-rc-pais],[data-rc-play]'); if (!b) return; if (b.dataset.rcPais) { parar(); ST.pais = b.dataset.rcPais; ST.i = -1; repinta(); d.querySelector(`[data-rc-pais="${ST.pais}"]`)?.focus({ preventScroll: true }); } else tocar(); });
    d.addEventListener('input', (e) => { if (!e.target.matches?.('[data-rc-barra]')) return; parar(); mover(+e.target.value); });
    /* Preço ao vivo só com a tela aberta; lê o que o app já tem na memória, sem pedido novo. */
    setInterval(() => { const v = d.hidden ? null : d.querySelector('[data-rc-vivo]'); if (!v) return; const h = vivo(); if (h && h !== v.__h) { v.__h = h; v.innerHTML = h; v.parentNode.hidden = false; } }, 5000);
  }
  return { VERSAO: 1707, FASES, fase, folga, seguinte, porFase, parecidos, soma, html, vivo, pintarCom: (f) => { api30.pintor = f; }, _st: ST };
});
;
/* === src/market/topo-grafico-v1776.js === */
/* v1776 — Gráfico das bolhas, no estilo do cartão antigo: velas de 6 meses do S&P 500 de verdade, bolhas marcadas, "e se repetir" e o cartão de Benner embaixo.
 * Só desenha: velas, topos e caminhos vêm prontos de bolha.json (scripts/bolha.cjs). Papel e tinta são fixos, no claro e no escuro, a pedido do dono.
 * O que está vazado é simulação: aplica no preço de agora a proporção do que aconteceu depois de 2000, 2007 ou 2016. */
(function (w) {
  'use strict';
  const d = w.document; if (!d) return;
  const G = { modo: 'preco', cen: '2000', anima: true }, PAPEL = '#e3c792', TINTA = '#2a1c10', ALTA = '#1f5a34', QUEDA = '#a3211c', LAPIS = '#d3170f';
  const N = (v, c = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−'), P = (v) => (v > 0 ? '+' : '') + N(v) + '%', ano = (m) => +m.slice(0, 4) + (+m.slice(5, 7) - 1) / 12;
  const CSS = `.tg-f{position:relative;overflow-x:auto;border-radius:var(--tm-raio,12px);background:radial-gradient(ellipse at 50% 45%,#ecd5a6,${PAPEL} 60%,#c9a76c);-webkit-overflow-scrolling:touch}.tg-f+.tg-f{margin-top:8px}.tp .tg-f svg text{fill:${TINTA};font-family:Georgia,'Times New Roman',serif!important}.tg-c{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}.tg-c [role=group]{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.tg-c span{font-size:13px;color:var(--gf-mut);margin-right:4px}
.tp.tp.tp .tg-c button{min-height:40px;padding:0 12px;border:1px solid var(--gf-bd);border-radius:var(--tm-raio,10px);background:var(--gf-l2);color:var(--gf-tx);font:600 13px/1 inherit;cursor:pointer}.tp.tp.tp .tg-c button[aria-pressed=true]{background:var(--gf-ac,#ffa028);color:var(--gf-ac-ink,#000)}
.tg-a .v{animation:tgv .25s both}.tg-a .r{animation:tgv .5s both}.tg-a .k{stroke-dasharray:1;animation:tgk .7s both}@keyframes tgv{from{opacity:0}}@keyframes tgk{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@media(prefers-reduced-motion:reduce){.tg-a *{animation:none!important}}@media(max-width:700px){.tg-b svg{min-width:820px}.tp .tg-f svg text{font-size:inherit}}`;
  const css = () => { if (d.getElementById('tg76-css')) return; const s = d.createElement('style'); s.id = 'tg76-css'; s.textContent = CSS; d.head.appendChild(s); };
  const T = (x, y, t, tam, op = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" style="font-size:${tam}px" ${op}>${t}</text>`, atraso = (s) => `style="animation-delay:${s.toFixed(2)}s"`;
  /** Risco vermelho de lápis em volta de um ponto. */
  const risco = (x, y, a, b, s) => `<path class="k" pathLength="1" ${atraso(s)} d="M${(x + a * 0.2).toFixed(1)} ${(y - b).toFixed(1)}C${(x - a * 1.3).toFixed(1)} ${(y - b * 1.15).toFixed(1)} ${(x - a * 1.2).toFixed(1)} ${(y + b * 1.1).toFixed(1)} ${x.toFixed(1)} ${(y + b).toFixed(1)}S${(x + a * 1.35).toFixed(1)} ${(y - b * 0.9).toFixed(1)} ${(x - a * 0.35).toFixed(1)} ${(y - b * 1.05).toFixed(1)}" fill="none" stroke="${LAPIS}" stroke-width="2.6" stroke-linecap="round"/>`;

  /** Velas que ainda não existem: o caminho de um topo antigo, a partir do preço de agora. */
  function simula(g, cen) { const c = g.cam[cen]; if (!c) return []; const u = g.velas.at(-1), t0 = ano(u[0]); return c.v.map((x, i) => [t0 + 0.5 * (i + 1), ...x.map((y) => y * u[4])]); }
  const maior = (v, a, b) => v.filter((x) => { const t = ano(x[0]); return t >= a && t < b; }).reduce((m, x) => (!m || x[2] > m[2] ? x : m), null);
  function velas(j) {
    const cel = w.innerWidth <= 700, W = cel ? 430 : 1000, H = cel ? 400 : 440, g = j.grafico[G.modo], sim = simula(g, G.cen), cape = G.modo === 'cape', f = cape ? (x) => x : Math.log, tudo = [...g.velas.map((x) => [ano(x[0]), ...x.slice(1)]), ...sim], lo = f(Math.min(...tudo.map((x) => x[3]))), hi = f(Math.max(...tudo.map((x) => x[2]))), x0 = 1973.6, x1 = Math.max(2034.4, tudo.at(-1)[0] + 0.8), topo = cel ? 86 : 104, X = (t) => 14 + ((t - x0) / (x1 - x0)) * (W - 28), Y = (v) => H - 40 - ((f(v) - lo) / (hi - lo || 1)) * (H - 40 - topo), larg = ((W - 28) / (x1 - x0)) * 0.5 * 0.66, tam = cel ? 12 : 17, dur = 3.2, seg = (i) => (i / g.velas.length) * dur;
    const vela = ([t, a, h, l, c], i, fut) => { const x = X(t + 0.25), cor = c >= a ? ALTA : QUEDA, y = Math.min(Y(a), Y(c)), alt = Math.max(1.2, Math.abs(Y(a) - Y(c))); return `<g class="v" ${atraso(fut ? dur + 1.2 + i * 0.25 : seg(i))}><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(h).toFixed(1)}" y2="${Y(l).toFixed(1)}" stroke="${fut ? TINTA : cor}" stroke-width="1.1"/><rect x="${(x - larg / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${larg.toFixed(1)}" height="${alt.toFixed(1)}" fill="${fut ? '#fff8e6' : cor}"${fut ? ` stroke="${TINTA}" stroke-width="1"` : ''}/></g>`; };
    const ult = ano(g.velas.at(-1)[0]), B = [[maior(g.velas, 1999, 2001.5), ['Bolha da', 'internet']], [maior(g.velas, 2007, 2008.5), ['Bolha dos', 'imóveis']], [maior(g.velas, ult - 3, ult + 1), ['Bolha', 'da IA?']]].filter((x) => x[0]);
    const marca = B.map(([v, n], i) => { const t = ano(v[0]), x = X(t + 0.25), y = Y(v[2]) - 9, s = seg(g.velas.indexOf(v)), tx = Math.min(x + (cel ? [-18, 22, 0][i] : 0), W - (cel ? 40 : 58)); return `<g class="r" ${atraso(s)}><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${cel ? 5 : 7}" fill="${QUEDA}"/>${n.map((l, k) => T(tx, y - (cel ? 26 : 34) + k * (tam + 1), l, tam, 'text-anchor="middle" font-weight="700" font-style="italic"')).join('')}</g>${risco(tx, y - (cel ? 23 : 29), cel ? 32 : 50, cel ? 19 : 27, dur + 0.1 + i * 0.35)}`; }).join('');
    const eixo = [1980, 1990, 2000, 2010, 2020, 2030].map((a) => T(X(a), H - 12, a, cel ? 11 : 14, 'text-anchor="middle"')).join(''), u = g.velas.at(-1), r = `S&amp;P 500${cape ? ': preço contra o lucro' : ''}`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${cape ? 'S&amp;P 500, preço contra o lucro,' : 'S&amp;P 500'} em velas de 6 meses desde 1974, agora em ${N(u[4], cape ? 1 : 0)}, com as bolhas da internet, dos imóveis e a possível bolha da inteligência artificial" data-gp-off>${T(16, cel ? 26 : 38, r, cel ? 18 : 28, 'font-weight="700"')}${T(16, cel ? 44 : 62, `Agora: ${N(u[4], cape ? 1 : 0)}${cape ? ' vezes' : ' pontos'}`, cel ? 13 : 16)}${eixo}${g.velas.map((x, i) => vela([ano(x[0]), ...x.slice(1)], i)).join('')}${sim.map((x, i) => vela(x, i, true)).join('')}${marca}</svg>`;
  }
  /** O cartão de Benner refeito em português, com os anos na posição certa do tempo. */
  function cartao(j) {
    const c = j.benner.cartao, W = 1000, H = 380, h = new Date().getFullYear(), X = (a) => 62 + ((a - 1922) / (2061 - 1922)) * (W - 84), yA = 112, yB = 206, yC = 314, dur = G.cen === 'nao' ? 4.4 : 6, ult = c.B.filter((a) => a <= h).at(-1);
    let z = `M${X(c.C[0]).toFixed(1)} ${yC}`; c.B.forEach((b, i) => { const a = c.A.find((y) => y >= b && y - b <= 3); z += `L${X(a || b).toFixed(1)} ${a ? yA : yB}L${X(c.C[i + 1]).toFixed(1)} ${yC}`; });
    const anos = (l, y) => l.map((a) => T(X(a), y, a, 16, `text-anchor="middle" font-style="italic"${a === ult ? ' font-weight="700"' : ''}`)).join(''), letra = (t, y) => `<circle cx="26" cy="${y}" r="15" fill="none" stroke="${TINTA}" stroke-width="1.6"/>${T(26, y + 6, t, 18, 'text-anchor="middle" font-weight="700"')}`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cartão de Benner: anos de pânico, de vender e de comprar, de 1924 a 2059. Marcados: 1999, 2007 e ${ult}, anos de vender" data-gp-off>${T(W / 2, 36, 'Quando ganhar dinheiro', 27, 'text-anchor="middle" font-weight="700"')}${T(52, 66, 'A. Anos de pânico, que voltam a acontecer', 15)}${T(52, 158, 'B. Tempos bons, preços altos: hora de vender', 15)}${T(52, 364, 'C. Tempos difíceis, preços baixos: hora de comprar e segurar até os tempos bons', 15)}<path d="${z}" fill="none" stroke="#7a5530" stroke-width="1.8"/><path d="M52 ${yA}H${W - 14}M52 ${yB}H${W - 14}M52 ${yC}H${W - 14}M52 ${yA}V${yC}M${W - 14} ${yA}V${yC}" stroke="${TINTA}" stroke-width="2.4" fill="none"/>${letra('A', yA)}${letra('B', yB)}${letra('C', yC)}${anos(c.A, yA - 12)}${anos(c.B, yB - 9)}${anos(c.C, yC + 20)}${[...new Set([1999, 2007, ult])].map((a, i) => risco(X(a), yB - 14, 27, 15, dur + i * 0.5)).join('')}</svg>`;
  }
  function nota(g) { const c = g.cam[G.cen], u = g.velas.at(-1)[4], cape = G.modo === 'cape', un = (v) => N(v, cape ? 1 : 0) + (cape ? ' vezes' : ' pontos'); if (!c) return '<p class="n">Só o que já aconteceu. Velas de 6 meses.</p>'; return `<p style="margin-top:12px"><b>Velas claras são simulação, não previsão.</b> ${G.cen === '2016' ? `2016 também era ano de vender no cartão, e a medida andou <b>${P(c.var)}</b> em ${c.meses} meses. Repetindo, iria a ${un(u * c.v.at(-1)[3])}.` : `Depois de ${G.cen}, andou <b>${P(c.var)}</b> em ${c.meses} meses. Repetindo a partir de agora, iria a ${un(u * c.v.at(-1)[3])}.`}</p>`; }
  function html(j) {
    css(); if (!j?.grafico?.preco?.velas?.length) return ''; const b = (k, v, t) => `<button type="button" data-tg-${k}="${v}" aria-pressed="${G[k] === v}">${t}</button>`, a = G.anima; G.anima = false;
    return `<section data-tg-raiz><h3>As bolhas e o cartão de Benner</h3><div class="tg-c"><button type="button" data-tg-toca>▶ Desenhar de novo</button><div role="group" aria-label="O que mostrar">${b('modo', 'preco', 'Preço')}${b('modo', 'cape', 'Caro ou barato')}</div><div role="group" aria-label="Simulação"><span>E se repetir</span>${b('cen', '2000', '2000')}${b('cen', '2007', '2007')}${b('cen', '2016', '2016')}${b('cen', 'nao', 'Nada')}</div></div><div class="tg-f${a ? ' tg-a' : ''}">${velas(j)}</div><div class="tg-f tg-b${a ? ' tg-a' : ''}" tabindex="0" role="region" aria-label="Cartão de Benner">${cartao(j)}</div><p class="n">No cartão: A é pânico, B é vender e C é comprar. Circulados, 1999, 2007 e o último ano de vender.</p>${nota(j.grafico[G.modo])}<p class="n">${G.modo === 'cape' ? 'Preço dividido pelo lucro médio de 10 anos. É a medida que mais parece com o desenho do vídeo.' : 'Preço em escala proporcional: a mesma altura é a mesma porcentagem.'} Cada vela tem 6 meses, e a última se atualiza sozinha.</p></section>`;
  }
  /** No celular o cartão rola de lado: começa mostrando os anos de agora. */
  function rola() { const e = d.querySelector('.tg-b'); if (e && e.scrollWidth > e.clientWidth && !e.scrollLeft) e.scrollLeft = e.scrollWidth * 0.75 - e.clientWidth / 2; }
  function clique(e) {
    const b = e.target.closest?.('[data-tg-modo],[data-tg-cen],[data-tg-toca]'); if (!b) return; const x = b.dataset, r = b.closest('[data-tg-raiz]'), j = w.DiarioTopo?._s.j; if (!r || !j) return; if (x.tgModo) G.modo = x.tgModo; if (x.tgCen) G.cen = x.tgCen; G.anima = 'tgToca' in x;
    const s = d.querySelector('.tg-b')?.scrollLeft || 0, sel = x.tgModo ? `[data-tg-modo="${x.tgModo}"]` : x.tgCen ? `[data-tg-cen="${x.tgCen}"]` : '[data-tg-toca]'; r.outerHTML = html(j); const n = d.querySelector('.tg-b'); if (n) n.scrollLeft = s; d.querySelector(sel)?.focus({ preventScroll: true });
  }
  d.addEventListener('click', clique);
  w.DiarioTopoGrafico = Object.freeze({ html, rola, simula, _g: G });
})(window);
;
/* === src/market/topo-v1775.js === */
/* v1775 — "É topo?" (Mercado › Tempo e comando TOPO no Terminal): oito sinais de exagero nos EUA, calendário de Benner testado e o que confere na tese da "grande distribuição".
 * Dados prontos em dados-publicos/bolha.json (scripts/bolha.cjs). Aqui só desenha. É leitura de risco, não sinal de venda. */
(function (w) {
  'use strict';
  const d = w.document, ST = { j: null, voo: null, volta: 0, erro: false, sel: 'conta', pintor: null }; if (!d) return;
  const E = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), fin = (v) => typeof v === 'number' && Number.isFinite(v), N = (v, c = 1) => (fin(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }).replace('-', '−') : '—'), P = (v) => (fin(v) ? (v > 0 ? '+' : '') + N(v) + '%' : '—');
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], mes = (m) => MES[+m.slice(5) - 1] + '/' + m.slice(0, 4), tri = (m) => Math.ceil(+m.slice(5) / 3) + 'º tri/' + m.slice(0, 4);
  const TRI = new Set(['buffett', 'familias', 'margem', 'fora', 'divida']), COR = { A: 'var(--gf-amb,#f59e0b)', B: 'var(--gf-perda,#fb7185)', C: 'var(--gf-ganho,#34d399)' }, NOME = { A: 'Pânico', B: 'Vender', C: 'Comprar' };
  const CSS = `.tp{display:grid;gap:16px;min-width:0;color:var(--gf-tx)}.tp>*{min-width:0}.tp section{background:var(--gf-l1);border:1px solid var(--gf-bd);border-radius:var(--tm-raio,16px);padding:16px;min-width:0}.tp.tp.tp h3{font-size:16px!important;margin:0 0 8px!important;padding:0;color:var(--gf-tx)}.tp p{margin:0 0 8px;font-size:14px;line-height:1.5;color:var(--gf-tx2)}.tp p.n{font-size:12.5px;color:var(--gf-mut);margin:8px 0 0}.tp b{color:var(--gf-tx)}
.tp-t{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:baseline}.tp-t strong{font:700 40px/1 var(--gf-mono,var(--mono,monospace));font-variant-numeric:tabular-nums}.tp-t span{font-size:15px}.tp-c{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}.tp-c div{background:var(--gf-l2);border:1px solid var(--gf-bd);border-radius:var(--tm-raio,12px);padding:10px 12px}.tp-c small{display:block;font-size:12.5px;color:var(--gf-mut)}.tp-c b{font:700 18px var(--gf-mono,var(--mono,monospace))}
.tp-r{overflow-x:auto}.tp table{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}.tp :is(th,td){padding:8px 6px;border-top:1px solid var(--gf-bd);text-align:right;vertical-align:top}.tp :is(th,td):first-child{text-align:left}.tp thead th{border:0;font-size:12.5px;color:var(--gf-mut);font-weight:600}.tp [role=rowheader]{font-weight:600;color:var(--gf-tx)}.tp td small{display:block;font-weight:400;font-size:12.5px;line-height:1.4;color:var(--gf-mut)}.tp.tp.tp td{white-space:nowrap;text-align:right!important}.tp.tp.tp th{text-align:right!important;white-space:normal!important}.tp.tp.tp th:first-child{text-align:left!important}.tp.tp.tp td[role=rowheader]{white-space:normal!important;text-align:left!important;min-width:0!important}.tp.tp.tp table{min-width:0!important}.tp.tp.tp .tp-b{background:none!important;padding:0!important;border:0!important;text-align:left}
.tp .on{color:var(--gf-perda,#fb7185);font-weight:700}.tp .of{color:var(--gf-tx2)}.tp .up{color:var(--gf-ganho,#34d399)}.tp .dn{color:var(--gf-perda,#fb7185)}.tp-b{all:unset;cursor:pointer;min-height:40px;display:inline-flex;align-items:center;text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--gf-mut)}.tp-b:focus-visible{outline:2px solid var(--gf-ac,#fff);outline-offset:2px}.tp svg{display:block;width:100%;height:auto}.tp svg text{font-size:13px;fill:var(--gf-mut)}.tp-l{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;color:var(--gf-tx2);margin-top:8px}
@media(max-width:700px){.tp-c{grid-template-columns:repeat(2,minmax(0,1fr))}.tp :is(th,td){padding:8px 4px}.tp svg text{font-size:24px}.tp.tp.tp .tp-x{display:none}}`;
  const css = () => { if (d.getElementById('tp75-css')) return; const s = d.createElement('style'); s.id = 'tp75-css'; s.textContent = CSS; d.head.appendChild(s); };
  const repinta = () => { if (ST.pintor) ST.pintor(); const e = d.querySelector('[data-topo-raiz]'); if (e) e.outerHTML = html(); };
  function carregar() { if (ST.j || ST.voo || Date.now() < ST.volta) return; ST.erro = false; ST.voo = w.fetch('dados-publicos/bolha.json').then((r) => { if (!r.ok) throw Error('HTTP'); return r.json(); }).then((j) => { if (!j?.sinais?.itens?.length || !j.benner) throw Error('formato'); ST.j = j; }).catch(() => { ST.erro = true; ST.volta = Date.now() + 20000; }).then(() => { ST.voo = null; repinta(); }); }

  /* ---------- gráficos ---------- */
  const W = 900, tempo = (m) => +m.slice(0, 4) + (+m.slice(5, 7) - 1) / 12;
  function grafBolsa(j) {
    const H = 330, s = j.bolsa.map(([m, v]) => [tempo(m), Math.log(v)]), x0 = 1924, x1 = 2036, lo = Math.min(...s.map((x) => x[1])), hi = Math.max(...s.map((x) => x[1])), X = (t) => 8 + ((t - x0) / (x1 - x0)) * (W - 16), Y = (v) => H - 46 - ((v - lo) / (hi - lo)) * (H - 86), em = (y) => { const t = y + 11 / 12; let b = null; for (const x of s) if (x[0] <= t + 0.01) b = x; return b; }, c = j.benner.cartao, fim = s.at(-1)[0];
    const pt = (k) => c[k].filter((y) => y >= x0 && y < x1).map((y) => { const f = y + 11 / 12 > fim + 0.01, q = em(y), cx = X(y + 11 / 12), cy = f ? 24 : Y(q[1]) + (k === 'C' ? 15 : -15), t = k === 'A' ? `<rect x="${(cx - 5).toFixed(1)}" y="${(cy - 19).toFixed(1)}" width="10" height="10"` : `<path d="M${(cx - 7).toFixed(1)} ${(cy + (k === 'C' ? 6 : -6)).toFixed(1)}h14l-7 ${k === 'C' ? -12 : 12}z"`; return `${t} fill="${COR[k]}"${f ? ' opacity=".55"' : ''}><title>${y}: ${NOME[k]}${f ? ' (ainda não chegou)' : ''}</title>${k === 'A' ? '</rect>' : '</path>'}`; }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bolsa americana sem inflação desde 1924, com os anos de comprar, vender e pânico do cartão de Benner" data-gp-off><path d="${s.map((x, i) => (i ? 'L' : 'M') + X(x[0]).toFixed(1) + ' ' + Y(x[1]).toFixed(1)).join('')}" fill="none" stroke="var(--gf-tx)" stroke-width="1.8"/>${pt('A')}${pt('B')}${pt('C')}${[1930, 1950, 1970, 1990, 2010].map((y) => `<text x="${X(y).toFixed(1)}" y="${H - 8}" text-anchor="middle">${y}</text>`).join('')}</svg>`;
  }
  function grafLinha(s, tit, un, deg, marcas) {
    const H = 250, v = s.map((x) => x[1]), lo = Math.min(...v, deg ? 0 : Infinity), hi = Math.max(...v, deg || -Infinity), x0 = tempo(s[0][0]), x1 = tempo(s.at(-1)[0]), X = (m) => 44 + ((tempo(m) - x0) / (x1 - x0)) * (W - 60), Y = (y) => H - 34 - ((y - lo) / (hi - lo || 1)) * (H - 78), casas = hi - lo < 10 && !deg ? 1 : 0;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(tit)}: ${N(v.at(-1), casas)} ${E(un)} agora" data-gp-off>${[lo, (lo + hi) / 2, hi].map((y) => `<line x1="44" x2="${W - 16}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}" stroke="var(--gf-bd)"/><text x="38" y="${(Y(y) + 5).toFixed(1)}" text-anchor="end">${N(y, casas)}</text>`).join('')}${marcas.map(([m, n]) => `<line x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="30" y2="${H - 34}" stroke="var(--gf-perda,#fb7185)" stroke-dasharray="4 4"/><text x="${X(m).toFixed(1)}" y="20" text-anchor="middle">${n}</text>`).join('')}<path d="${s.map((x, i) => (i ? (deg ? `H${X(x[0]).toFixed(1)}V` : 'L' + X(x[0]).toFixed(1) + ' ') : 'M' + X(x[0]).toFixed(1) + ' ') + Y(x[1]).toFixed(1)).join('')}" fill="none" stroke="var(--gf-tx)" stroke-width="2"/>${[1980, 1990, 2000, 2010, 2020].map((y) => `<text x="${X(y + '-01').toFixed(1)}" y="${H - 8}" text-anchor="middle">${y}</text>`).join('')}</svg>`;
  }

  /* ---------- blocos ---------- */
  function placar(s) {
    const a = s.igual, b = s.resto, q = s.topos[0], comp = s.hoje === q.conta ? 'O mesmo número do topo da internet' : s.hoje > q.conta ? 'Mais do que no topo da internet' : 'Menos do que no topo da internet';
    return `<section><h3>Sinais de topo na bolsa americana</h3><div class="tp-t"><strong>${s.hoje} de ${s.total}</strong><span>acesos em ${mes(s.mes)}. ${comp}, em março de 2000.</span></div><div class="tp-c">${[...s.topos.map((x) => [x.n, x.conta]), ['Agora', s.hoje]].map(([n, v]) => `<div><small>${E(n)}</small><b>${v} de ${s.total}</b></div>`).join('')}</div>
    <p style="margin-top:12px">${a.n >= 12 ? `Desde 1976, com ${s.corte} ou mais acesos, a bolsa estava mais baixa 3 anos depois em <b>${a.caiu3}%</b> das vezes, contra ${b.caiu3}% no resto do tempo. O ganho típico em 3 anos foi de <b>${P(a.med3)}</b>, contra ${P(b.med3)}.` : 'Isso aconteceu poucas vezes desde 1976 para dizer o que costuma vir depois.'}</p>
    <p class="n">Aqui caro quer dizer risco maior, não data marcada: em 1998 já havia 6 acesos e a bolsa ainda subiu mais de um ano. São ${a.n} meses em só ${a.ep} ${a.ep === 1 ? 'período' : 'períodos'}, uma amostra pequena. Variações sem inflação e sem dividendos.</p></section>`;
  }
  function tabela(s) {
    const x = s.itens.find((y) => y.k === ST.sel), g = x ? grafLinha(x.s, x.nome, x.un, 0, [['2000-03', '2000'], ['2007-10', '2007']]) : grafLinha(s.linha, 'Sinais acesos', 'de ' + s.total, s.total, [['2000-03', '2000'], ['2007-10', '2007']]);
    return `<section><h3>Os ${s.total} sinais</h3><div class="tp-r" tabindex="0" role="region" aria-label="Tabela dos sinais"><table data-tab-off><thead><tr><th scope="col">Sinal</th><th scope="col">Agora</th><th scope="col">Situação</th><th scope="col" class="tp-x">Em 2000</th><th scope="col" class="tp-x">Em 2007</th></tr></thead><tbody>${s.itens.map((i) => `<tr><td role="rowheader"><button type="button" class="tp-b" data-topo-sel="${i.k}" aria-pressed="${ST.sel === i.k}">${E(i.nome)}</button><small class="tp-x">${E(i.oque)}</small></td><td><b>${N(i.v)}</b><small>${E(i.un)}<br>${TRI.has(i.k) ? tri(i.d) : mes(i.d)}</small></td><td class="${i.aceso ? 'on' : 'of'}">${i.aceso ? '▲ aceso' : 'apagado'}<small>${i.pos >= 100 ? 'o maior<br>da história' : `acima de ${i.pos}%<br>da história`}</small></td>${i.topos.slice(0, 2).map((t) => `<td class="tp-x ${t.aceso ? 'on' : 'of'}">${N(t.v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h3 style="margin-top:16px!important">${x ? E(x.nome) + ', ' + E(x.un) : 'Quantos estavam acesos, mês a mês'}</h3>${x ? '<button type="button" class="tp-b" data-topo-sel="conta">Voltar para a contagem</button>' : ''}${x ? `<p>${E(x.oque)}</p>` : ''}${g}<p class="n">Regra igual para todos: acende entre os 10% mais altos da própria história até aquela data (no prêmio de risco, entre os 10% mais baixos). Toque no nome para ver o gráfico e o que ele mede.</p></section>`;
  }
  function benner(j) {
    const b = j.benner, r = b.resumo, h = new Date().getFullYear(), ult = 'BC'.split('').map((k) => [k, Math.max(...b.cartao[k].filter((y) => y <= h))]).sort((x, y) => y[1] - x[1])[0], prox = b.cartao[ult[0] === 'B' ? 'C' : 'B'].find((y) => y > ult[1]), [n, v] = b.sorte, l = b.anos.B.slice(-6).reverse(), de = (x, t) => `${x} de ${t}`;
    return `<section><h3>O calendário de Benner</h3><p>Pelo cartão, <b>${ult[1]}</b> foi ano de <b>${ult[0] === 'B' ? 'vender' : 'comprar'}</b>, e o próximo ano de ${ult[0] === 'B' ? 'comprar' : 'vender'} é ${prox}. O próximo de pânico é ${b.cartao.A.find((y) => y >= h)}.</p>${grafBolsa(j)}<div class="tp-l"><span style="color:${COR.B}">▼ vender</span><span style="color:${COR.C}">▲ comprar</span><span style="color:${COR.A}">■ pânico</span><span>Bolsa sem inflação, em escala proporcional. Marca apagada: ainda não chegou</span></div>
    <h3 style="margin-top:16px!important">Funcionou?</h3><div class="tp-r" tabindex="0" role="region" aria-label="Teste do calendário"><table data-tab-off><thead><tr><th scope="col">Depois do ano de…</th><th scope="col">Caiu em 1 ano</th><th scope="col">Caiu em 3 anos</th><th scope="col">Tombo de 20% ou mais</th></tr></thead><tbody>${[['Vender', r.B], ['Comprar', r.C], ['Pânico', r.A], ['Qualquer ano', r.todos]].map(([t, x]) => `<tr><td role="rowheader">${t}</td><td>${de(x.caiu1, x.n)}</td><td>${de(x.caiu3, x.n)}</td><td>${de(x.tombo, x.n)}</td></tr>`).join('')}</tbody></table></div>
    <p style="margin-top:12px"><b>De ${n.de} para cá, foi melhor que o acaso.</b> Entre comprar e vender, a bolsa rendeu ${N(n.dentro)}% ao ano acima da inflação; no resto, ${N(n.fora)}%. Dos ${n.total} começos possíveis para o mesmo calendário, este ficou em ${n.pos}º.</p><p><b>De ${v.de} a ${v.ate}, não funcionou:</b> ${N(v.dentro)}% dentro contra ${N(v.fora)}% fora, ${v.pos}º lugar de ${v.total}. Pode ser coincidência, ou o cartão pode ter sido ajustado depois.</p><p>Mesmo nos anos de "ficar fora", a bolsa ainda ganhou da inflação em média.</p>
    <h3 style="margin-top:16px!important">Os últimos anos de vender</h3><div class="tp-r" tabindex="0" role="region" aria-label="Últimos anos de vender"><table data-tab-off><thead><tr><th scope="col">Ano</th><th scope="col">1 ano depois</th><th scope="col">3 anos depois</th><th scope="col">Pior momento</th></tr></thead><tbody>${l.map((x) => `<tr><td role="rowheader">${x.y}</td><td class="${x.r1 < 0 ? 'dn' : 'up'}">${P(x.r1)}</td><td class="${x.r3 < 0 ? 'dn' : 'up'}">${P(x.r3)}</td><td>${x.q3 ? P(x.q3) : 'não caiu'}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  /** Horário de Brasília da sessão de 23 horas: muda 1 hora quando os EUA estão no horário de verão. */
  function horario(ms = Date.now()) { const h = (z) => +new Intl.DateTimeFormat('en-US', { timeZone: z, hour: 'numeric', hourCycle: 'h23' }).format(ms), dif = (h('America/Sao_Paulo') - h('America/New_York') + 24) % 24, f = (x, m = '') => ((x + dif) % 24) + 'h' + m; return [['Noite', f(21), f(4)], ['Pré-mercado', f(4), f(9, '30')], ['Pregão', f(9, '30'), f(16)], ['Depois do pregão', f(16), f(20)], ['Fechado', f(20), f(21)]]; }
  function tese(s) {
    const f = s.itens.find((x) => x.k === 'fora'), fam = s.itens.find((x) => x.k === 'familias'), dv = s.itens.find((x) => x.k === 'divida'), cr = s.itens.find((x) => x.k === 'credito');
    const L = [['Bolsas dos EUA abertas 23 horas por dia', 'ok', 'Desde 6/12/2026, de domingo à noite a sexta, na Nasdaq, na NYSE Arca e em outras três.'], ['Preços muito altos', s.itens[0].aceso ? 'ok' : 'nao', `Preço contra o lucro em ${N(s.itens[0].v)} vezes${s.itens[0].pos >= 100 ? ', o maior da história' : `, acima de ${s.itens[0].pos}% da história`}.`], ['Dívida pública em nível histórico', dv.aceso ? 'ok' : 'nao', `${N(dv.v)}% do PIB. Mas ela está alta há anos e a bolsa subiu mesmo assim.`], ['Estrangeiros comprando a bolsa americana', f.aceso ? 'ok' : 'nao', `Eles têm ${N(f.v)}% das ações, contra ${N(f.topos[0].v)}% em 2000. É a parte mais forte da tese, junto com as famílias já lotadas de ações (${N(fam.v)}% do que têm aplicado).`], ['2026 é ano de vender no Benner', 'ok', 'Está no cartão. O teste está logo acima.'], ['O gráfico do S&P 500 do vídeo', 'nao', 'É um desenho. Põe o topo da internet em 2003 ou 2004, quando foi em março de 2000, e já traz a queda futura desenhada.'], ['Wall Street combinou vender tudo para o mundo', 'talvez', 'Ninguém mostrou prova. Toda venda tem um comprador, em topo e em fundo.'], ['Medo no crédito', cr.aceso ? 'talvez' : 'nao', cr.aceso ? 'O prêmio de risco está muito baixo: ninguém espera calote.' : `O prêmio de risco está em ${N(cr.v)} ponto, normal. Antes de 2007 foi por aqui que o estresse apareceu primeiro.`]], R = { ok: ['Confere', 'up'], nao: ['Não confere', 'dn'], talvez: ['Sem prova', 'of'] }; L.at(-1)[1] = 'info'; R.info = ['De olho', 'of'];
    return `<section><h3>A tese da "grande distribuição", ponto a ponto</h3><div class="tp-r" tabindex="0" role="region" aria-label="O que confere na tese"><table data-tab-off><thead><tr><th scope="col">O que dizem</th><th scope="col">Situação</th></tr></thead><tbody>${L.map(([t, k, x]) => `<tr><td role="rowheader">${t}<small>${x}</small></td><td class="${R[k][1]}">${R[k][0]}</td></tr>`).join('')}</tbody></table></div></section><section><h3>A bolsa americana no horário de Brasília</h3><div class="tp-r"><table data-tab-off><thead><tr><th scope="col">Sessão</th><th scope="col">Começa</th><th scope="col">Termina</th></tr></thead><tbody>${horario().map(([a, b, c]) => `<tr><td role="rowheader">${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table></div><p class="n">À noite há menos gente negociando: a diferença entre compra e venda fica maior e o preço pula mais. Nem toda corretora oferece.</p></section>`;
  }
  function html() {
    css(); if (ST.j) setTimeout(() => w.DiarioTopoGrafico?.rola(), 60); if (!ST.j) { carregar(); return `<div class="tp" data-topo-raiz><section role="status"><p>${ST.erro ? 'Os dados não abriram agora. Tente de novo em alguns segundos.' : 'Abrindo os sinais…'}</p>${ST.erro ? '<button type="button" class="btn s" data-topo-tenta>Tentar novamente</button>' : ''}</section></div>`; }
    const j = ST.j; return `<div class="tp" data-topo-raiz>${w.DiarioTopoGrafico?.html(j) || ''}${placar(j.sinais)}${tabela(j.sinais)}${benner(j)}${tese(j.sinais)}<p class="n" style="margin:0">Fontes: ${E(j.fonte)}. Atualizado em ${new Date(j.gerado_em).toLocaleDateString('pt-BR')}. Leitura de risco, não recomendação de compra ou venda.</p></div>`;
  }
  d.addEventListener('click', (e) => { const b = e.target.closest?.('[data-topo-sel],[data-topo-tenta]'); if (!b) return; if (b.dataset.topoSel) ST.sel = b.dataset.topoSel; else { ST.volta = 0; carregar(); } const k = b.dataset.topoSel; repinta(); if (k) d.querySelector(`[data-topo-sel="${k}"]`)?.focus({ preventScroll: true }); });
  w.DiarioTopo = Object.freeze({ html, horario, carregar, pintarCom: (f) => { ST.pintor = f; }, _s: ST });
})(window);
;
/* === src/market/cenario-macro-v1818.js === */
/* v1818 — Cenário macro dentro de Mercado › Tempo › Juros & Cenários (sem aba nova).
 * Como juros (Selic/Copom, Fed/Treasury), inflação (IPCA, Focus) e fiscal (dívida/PIB) mexem no DI, no dólar e no WIN.
 * Código calcula (§9): cada ligação é medida mês a mês no histórico que o app já tem, com amostra e período:
 *   - Selic: CDI do Banco Central (dados-publicos/rf-series.json, SGS 4389), valor de fim de mês;
 *   - DI de 1 ano e DI longo: Tesouro Prefixado perto de 1 e de 5 anos (dados-publicos/macro-historica.json), régua pública da curva de DI;
 *   - IPCA 12 meses e dívida bruta/PIB: macro-historica.json (Banco Central); o IPCA entra no mês em que sai (um mês depois);
 *   - Treasury de 10 anos: dados-publicos/us10y-historia.json (FRED GS10);
 *   - Ibovespa (WIN) e dólar (WDO): retorno mensal da Sazonalidade do app (DiarioSazonalidade, IBOV e USDBRL), a mesma de Pulso › Sazonalidade.
 * A frase "o que costuma acontecer" sai da conta; amostra pequena ganha ressalva. Interpretação mostra os dois lados, sem opinião política.
 * Estado atual de cada peça: DiarioDados.macro (registro único de taxas) com a data de DiarioMacroData.
 * "Entender" abre o capítulo certo da Financial Academy (DiarioCursos), só se o capítulo existir.
 * Sem Supabase, sem KV, sem timer. Arquivos de dados-publicos vão ao GitHub (DiarioNuvem); IBOV e USDBRL usam o cache de 6 h da Sazonalidade. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.DiarioCenarioMacro = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1818;
  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const r2 = (x) => Math.round(x * 100) / 100;
  const ymMenos = (ym, n) => { let [a, m] = ym.split('-').map(Number); m -= n; while (m < 1) { m += 12; a -= 1; } while (m > 12) { m -= 12; a += 1; } return a + '-' + String(m).padStart(2, '0'); };
  const ymDe = (d) => {
    if (typeof d === 'number') return new Date(d > 1e12 ? d : d * 1000).toISOString().slice(0, 7);
    const s = String(d || ''); return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : null;
  };
  /** Pontos [data, valor] → Map ym → valor (último do mês), em ordem. */
  function porMes(pts) {
    const m = new Map();
    for (const p of pts || []) { if (!Array.isArray(p)) continue; const ym = ymDe(p[0]), v = Number(p[1]); if (ym && p[1] != null && Number.isFinite(v)) m.set(ym, v); }
    return new Map([...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  }
  /** Série em degraus (só os dias de mudança, como o CDI do Banco Central) → valor em vigor no fim de cada mês, até `ate`. */
  function escada(pts, ate) {
    const m = porMes(pts); if (!m.size) return m;
    const ks = [...m.keys()], fim = ate || ks[ks.length - 1], out = new Map();
    let ym = ks[0], v = null;
    while (ym <= fim) { if (m.has(ym)) v = m.get(ym); if (v != null) out.set(ym, v); ym = ymMenos(ym, -1); }
    return out;
  }
  /** Variação de um mês para o seguinte, só entre meses vizinhos (mês faltando não vira variação de dois meses). */
  function variacoes(m) {
    const out = new Map();
    for (const [ym, v] of m) { const a = m.get(ymMenos(ym, 1)); if (a != null) out.set(ym, r2(v - a)); }
    return out;
  }
  /** Variação de 12 meses tirada uma vez por ano, no mês `mes` (sem sobrepor anos). */
  function anual(m, mes) {
    const out = new Map();
    for (const [ym, v] of m) { if (ym.slice(5) !== mes) continue; const a = m.get(ymMenos(ym, 12)); if (a != null) out.set(ym.slice(0, 4), r2(v - a)); }
    return out;
  }
  /** Retorno do ano, juntando os 12 retornos mensais (só ano completo). */
  function retornoAno(ret) {
    const anos = new Map();
    for (const [ym, v] of ret) { const a = ym.slice(0, 4); if (!anos.has(a)) anos.set(a, []); anos.get(a).push(v); }
    const out = new Map();
    for (const [a, l] of anos) if (l.length === 12) out.set(a, r2((l.reduce((p, x) => p * (1 + x / 100), 1) - 1) * 100));
    return out;
  }
  /** Ibovespa e dólar da Sazonalidade: [[ym, rp, ...]] ou o corpo inteiro {meses}. Mês em andamento fica de fora. */
  function retornosSaz(x, hojeYm) {
    const l = Array.isArray(x) ? x : x?.meses || [];
    return porMes(l.filter((f) => Array.isArray(f) && fin(f[1]) && (!hojeYm || f[0] < hojeYm)).map((f) => [f[0], f[1]]));
  }

  /**
   * Liga X a Y nos meses (ou anos) que os dois têm. y no período t, x no período t − lag.
   * Volta { n, de, ate, corr, beta, sobe:{n, a_favor, pct, media}, cai:{...} }; sobe = x > lim, cai = x < −lim.
   */
  function ligar(x, y, o = {}) {
    const lim = o.lim ?? 0, lag = o.lag || 0, pares = [];
    for (const [t, vy] of y) { const tx = lag ? ymMenos(t, lag) : t, vx = x.get(tx); if (fin(vx) && fin(vy)) pares.push([t, vx, vy]); }
    pares.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const n = pares.length;
    if (!n) return { n: 0, de: null, ate: null, corr: null, beta: null, sobe: { n: 0 }, cai: { n: 0 } };
    const mx = pares.reduce((s, p) => s + p[1], 0) / n, my = pares.reduce((s, p) => s + p[2], 0) / n;
    let sxy = 0, sxx = 0, syy = 0; for (const [, a, b] of pares) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
    const grupo = (l, sobe) => { const k = l.length; if (!k) return { n: 0, a_favor: 0, pct: null, media: null }; const f = l.filter((p) => (sobe ? p[2] > 0 : p[2] < 0)).length; return { n: k, a_favor: f, pct: Math.round((f / k) * 100), media: r2(l.reduce((s, p) => s + p[2], 0) / k) }; };
    return {
      n, de: pares[0][0], ate: pares[n - 1][0],
      corr: sxx > 0 && syy > 0 ? Math.round((sxy / Math.sqrt(sxx * syy)) * 100) / 100 : null,
      beta: sxx > 0 ? Math.round((sxy / sxx) * 1000) / 1000 : null,
      sobe: grupo(pares.filter((p) => p[1] > lim), true),
      cai: grupo(pares.filter((p) => p[1] < -lim), false),
    };
  }

  /* ---------------------------------------------------------------- peças e ligações */
  /* Capítulos da Financial Academy (id do capítulo → título). O teste confere que cada um existe em cursos/<curso>/. */
  const CAPITULOS = Object.freeze({
    'economia-juros': 'Poupança, investimento e juros',
    'economia-moeda': 'Dinheiro, bancos e inflação',
    'economia-ciclo': 'Do dado ao preço: ciclo, Phillips e notícia',
    'intermercados-juros': 'Juros como centro de gravidade dos mercados',
    'intermercados-dolar': 'Dólar: o preço que liga o Brasil ao mundo',
    'mercado-di': 'DI futuro: taxa, preço unitário e curva',
    'mercado-indice': 'Mini índice e índice cheio na prática',
  });
  const ALVO = { di1a: { n: 'DI de 1 ano', u: 'p.p.', cap: 'mercado-di' }, dilongo: { n: 'DI longo (5 anos)', u: 'p.p.', cap: 'mercado-di' }, dolar: { n: 'Dólar (WDO)', u: '%', cap: 'intermercados-dolar' }, win: { n: 'Ibovespa (WIN)', u: '%', cap: 'mercado-indice' } };
  /* x: série que mexe; y: o que responde; lim: o tamanho mínimo do movimento de x para contar. */
  const LIGACOES = Object.freeze([
    { id: 'selic-di1a', peca: 'juros_br', x: 'dSelic', nx: 'a Selic', ux: 'p.p.', y: 'dDi1a', alvo: 'di1a', lim: 0.05 },
    { id: 'selic-dolar', peca: 'juros_br', x: 'dSelic', nx: 'a Selic', ux: 'p.p.', y: 'usd', alvo: 'dolar', lim: 0.05 },
    { id: 'selic-win', peca: 'juros_br', x: 'dSelic', nx: 'a Selic', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.05 },
    { id: 'us10y-dilongo', peca: 'juros_eua', x: 'dUs10y', nx: 'o Treasury de 10 anos', ux: 'p.p.', y: 'dDiLongo', alvo: 'dilongo', lim: 0.2 },
    { id: 'us10y-dolar', peca: 'juros_eua', x: 'dUs10y', nx: 'o Treasury de 10 anos', ux: 'p.p.', y: 'usd', alvo: 'dolar', lim: 0.2 },
    { id: 'us10y-win', peca: 'juros_eua', x: 'dUs10y', nx: 'o Treasury de 10 anos', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.2 },
    { id: 'ipca-di1a', peca: 'inflacao', x: 'dIpca', nx: 'o IPCA de 12 meses', ux: 'p.p.', y: 'dDi1a', alvo: 'di1a', lim: 0.1, lag: 1, nota: 'O IPCA entra no mês em que é divulgado (um mês depois do mês de referência).' },
    { id: 'ipca-win', peca: 'inflacao', x: 'dIpca', nx: 'o IPCA de 12 meses', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.1, lag: 1, nota: 'O IPCA entra no mês em que é divulgado (um mês depois do mês de referência).' },
    { id: 'divida-dilongo', peca: 'fiscal', x: 'aDivida', nx: 'a dívida bruta/PIB', ux: 'p.p.', y: 'aDiLongo', alvo: 'dilongo', lim: 0.5, anual: true, nota: 'Uma conta por ano: dívida de outubro contra outubro anterior (o mês que já saiu em dezembro) e DI longo de dezembro contra dezembro.' },
    { id: 'divida-dolar', peca: 'fiscal', x: 'aDivida', nx: 'a dívida bruta/PIB', ux: 'p.p.', y: 'aUsd', alvo: 'dolar', lim: 0.5, anual: true, nota: 'Uma conta por ano: dívida de outubro contra outubro anterior e dólar de janeiro a dezembro.' },
    { id: 'dilongo-win', peca: 'ponte', x: 'dDiLongo', nx: 'o DI longo', ux: 'p.p.', y: 'ibov', alvo: 'win', lim: 0.3 },
    { id: 'dilongo-dolar', peca: 'ponte', x: 'dDiLongo', nx: 'o DI longo', ux: 'p.p.', y: 'usd', alvo: 'dolar', lim: 0.3 },
  ]);
  const PECAS = Object.freeze([
    { id: 'juros_br', t: 'Juros no Brasil: Selic e Copom', cap: ['economia-juros'],
      lados: ['Juro mais alto atrai dinheiro de fora e tende a segurar o dólar; encarece o crédito e desconta o lucro futuro das empresas, o que pesa no índice.', 'Se a alta vem por medo de inflação ou de risco fiscal, o dólar pode subir junto; e uma alta que segura a inflação pode tirar risco mais à frente.'] },
    { id: 'juros_eua', t: 'Juros nos EUA: Fed e Treasury de 10 anos', cap: ['intermercados-juros'],
      lados: ['Treasury subindo puxa o juro dos emergentes e fortalece o dólar no mundo: costuma pesar no real e na bolsa daqui.', 'Quando o Treasury sobe porque a economia americana cresce, commodities e exportadoras podem segurar o índice brasileiro.'] },
    { id: 'inflacao', t: 'Inflação: IPCA e Focus', cap: ['economia-moeda', 'economia-ciclo'],
      lados: ['Inflação acima do esperado faz o mercado apostar em juro mais alto: o DI curto sobe.', 'Se o Banco Central já subiu antes, a mesma surpresa pode baixar a inflação esperada lá na frente e aliviar o DI longo.'] },
    { id: 'fiscal', t: 'Fiscal: dívida bruta/PIB', cap: ['economia-ciclo'],
      lados: ['Quem vê risco: dívida crescendo pede prêmio maior no juro longo e enfraquece o real.', 'Quem relativiza: pesa mais a trajetória esperada, o crescimento e o juro real; dívida alta com economia crescendo pressiona menos. A tela mede o que aconteceu; não diz qual política é melhor.'] },
    { id: 'ponte', t: 'A ponte: DI contra WIN e dólar', cap: ['mercado-di'],
      lados: ['DI longo é a taxa de desconto do lucro das empresas: subindo, o índice costuma cair.', 'Em choque externo tudo pode cair junto, e em alívio global o DI cai com a bolsa subindo; a ligação muda de força com o momento.'] },
  ]);
  const AMOSTRA_MIN = { mes: 24, ano: 10 };

  const nb = (v, c = 2) => (fin(v) ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '—');
  const sn = (v, u, c = 2) => (fin(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + nb(Math.abs(v), c) + (u === '%' ? '%' : ' ' + u) : '—');
  const mesAno = (ym) => (ym ? (ym.length === 4 ? ym : ym.slice(5, 7) + '/' + ym.slice(0, 4)) : '');

  /** Frase do que costuma acontecer, feita pela conta (nunca pela IA). */
  function frase(def, m) {
    const A = ALVO[def.alvo], per = def.anual ? 'anos' : 'meses', min = def.anual ? AMOSTRA_MIN.ano : AMOSTRA_MIN.mes;
    if (!m || !m.n) return { texto: 'Conferir: o histórico desta ligação ainda não carregou no aparelho.', costuma: null, pequena: true };
    const p = [], lado = (g, sobe) => {
      if (!g.n) return;
      const dir = g.pct >= 50 ? (sobe ? 'subiu' : 'caiu') : (sobe ? 'caiu' : 'subiu'), pct = g.pct >= 50 ? g.pct : 100 - g.pct;
      p.push('Nos ' + g.n + ' ' + per + ' em que ' + def.nx + (sobe ? ' subiu' : ' caiu') + ' mais de ' + nb(def.lim, def.lim < 0.1 ? 2 : 1) + ' ' + def.ux + ', ' + A.n.replace(/ \(.*\)$/, '') + ' ' + dir + ' em ' + pct + '% deles (média ' + sn(g.media, A.u) + ').');
    };
    lado(m.sobe, true); lado(m.cai, false);
    /* "Costuma" só com 65% ou mais dos casos no mesmo sentido; entre 36% e 64% não há direção firme. */
    const s = m.sobe, costuma = s.n >= 5 ? (s.pct >= 65 ? 'sobe' : s.pct <= 35 ? 'cai' : 'sem_direcao') : null;
    const pequena = s.n < min || m.cai.n < min, pre = pequena && costuma ? 'Em poucos casos, q' : 'Q';
    const cab = costuma === 'sobe' ? pre + 'uando ' + def.nx + ' sobe, ' + A.n + ' costuma subir.' : costuma === 'cai' ? pre + 'uando ' + def.nx + ' sobe, ' + A.n + ' costuma cair.' : costuma === 'sem_direcao' ? pre + 'uando ' + def.nx + ' sobe, ' + A.n + ' não tem direção firme.' : 'Poucos casos de alta de ' + def.nx + ' para dizer o que costuma acontecer.';
    const ress = pequena ? ' Amostra pequena (' + s.n + ' de alta e ' + m.cai.n + ' de queda): leia como exemplo, não como regra.' : '';
    const corr = fin(m.corr) ? ' Correlação em ' + m.n + ' ' + per + ': ' + nb(m.corr, 2) + (fin(m.beta) ? '; cada 1 ' + def.ux + ' de ' + def.nx.replace(/^(a|o) /, '') + ' veio com ' + sn(m.beta, A.u) + ' em média' : '') + '. Andar junto não prova causa.' : '';
    return { texto: cab + ' ' + p.join(' ') + corr + ress + ' Frequência do passado, não promessa.', costuma, pequena };
  }

  /**
   * Mede todas as ligações. fontes = { rf: rf-series.json, mh: macro-historica.json, us10y: us10y-historia.json,
   *   ibov: [[ym, ret%]] ou corpo da Sazonalidade, usd: idem, hojeYm: 'AAAA-MM' (mês em andamento fica de fora) }.
   */
  function medir(f = {}) {
    const hoje = f.hojeYm || null, S = f.mh?.series || {};
    const ultMes = (m) => { const k = [...m.keys()]; return k[k.length - 1] || null; };
    const di1a = porMes(S.preCurto), diLongo = porMes(S.preLongo), ipca = porMes(S.ipca12), div = porMes(S.divBruta);
    const fechado = (m) => new Map([...m].filter(([k]) => !hoje || k < hoje));
    const selic = fechado(escada(f.rf?.cdi, hoje ? ymMenos(hoje, 1) : ultMes(di1a) || undefined));
    const us10y = fechado(porMes((f.us10y?.pontos || []).map((p) => [p[0], p[1]])));
    const ibov = retornosSaz(f.ibov, hoje), usd = retornosSaz(f.usd, hoje);
    const X = {
      dSelic: variacoes(selic), dDi1a: variacoes(fechado(di1a)), dDiLongo: variacoes(fechado(diLongo)), dUs10y: variacoes(us10y), dIpca: variacoes(ipca),
      ibov, usd, aDivida: anual(div, '10'), aDiLongo: anual(fechado(diLongo), '12'), aUsd: retornoAno(usd),
    };
    const L = LIGACOES.map((def) => {
      const m = ligar(X[def.x], X[def.y], { lim: def.lim, lag: def.lag });
      const fz = frase(def, m);
      return { ...def, alvoNome: ALVO[def.alvo].n, uy: ALVO[def.alvo].u, cap: ALVO[def.alvo].cap, ...m, periodo: m.n ? mesAno(m.de) + ' a ' + mesAno(m.ate) : '', frase: fz.texto, costuma: fz.costuma, pequena: fz.pequena };
    });
    const ultimo = (m) => { const k = ultMes(m); return k ? { v: m.get(k), ym: k } : null; };
    return { versao: VERSAO, ligacoes: L, ultimos: { di1a: ultimo(di1a), diLongo: ultimo(diLongo), ipca12: ultimo(ipca), divBruta: ultimo(div), selic: ultimo(selic), us10y: ultimo(us10y) }, gerado_mh: f.mh?.gerado_em || null };
  }

  /* ---------------------------------------------------------------- estado atual (com a data de DiarioMacroData) */
  const MD = () => w.DiarioMacroData || (typeof require === 'function' ? (() => { try { return require('../shared/macro-data-v1818.js'); } catch { return null; } })() : null);
  const tx = (id) => { try { const t = w.DiarioDados?.macro?.[id]?.(); return t && fin(Number(t.v)) ? t : null; } catch { return null; } };
  const mfObj = () => { try { const g = typeof w.DiarioMacroFiscal === 'function' ? w.DiarioMacroFiscal() : w.DiarioMacroFiscal; return g?.brasil ? g : w.DiarioDados?._cache?.mf || null; } catch { return null; } };
  /** Linhas de estado de cada peça: [{n, v, r (rótulo de data)}]. Sem valor: "Conferir". */
  function estado(peca, med) {
    const M = MD(), l = [], mf = mfObj(), j = w.DiarioDados?._cache?.juros, carregadoEm = w.DiarioDados?._cache?.em || null;
    const taxa = (n, id, u = '%') => { const t = tx(id); l.push({ n, v: t ? nb(Number(t.v)) + u : null, r: M ? M.rotulo({ id, ref: t?.data ?? null, atualizado: carregadoEm }) : null, fonte: t?.fonte || '' }); };
    if (peca === 'juros_br') {
      taxa('Selic', 'selic');
      let p = null; try { p = w.DiarioBancosCentrais?.proxima?.('COPOM') || null; } catch {}
      l.push({ n: 'Próximo Copom', v: p ? (p.data ? p.data.split('-').reverse().join('/') : '') + (p.decisao ? ': ' + p.decisao + (fin(p.chance) ? ' (' + nb(p.chance, 0) + '% na curva de DI)' : '') : '') : null, r: null, fonte: p?.fonte || 'Placar dos Bancos Centrais' });
    } else if (peca === 'juros_eua') {
      const f = tx('fed'); l.push({ n: 'Fed (faixa)', v: f ? f.texto || nb(f.v) + '%' : null, r: M ? M.rotulo({ id: 'fed', ref: f?.data ?? null }) : null, fonte: f?.fonte || '' });
      taxa('Treasury de 10 anos', 'us10y');
    } else if (peca === 'inflacao') {
      taxa('IPCA em 12 meses', 'ipca12'); taxa('IPCA esperado em 12 meses (Focus)', 'focus12m');
    } else if (peca === 'fiscal') {
      const d = mf?.brasil?.divida_bruta_pib, u = med?.ultimos?.divBruta;
      const v = fin(Number(d?.valor)) ? Number(d.valor) : u?.v ?? null, ref = fin(Number(d?.valor)) ? d.data : u?.ym ?? null;
      l.push({ n: 'Dívida bruta do governo / PIB', v: fin(v) ? nb(v, 1) + '%' : null, r: M ? M.rotulo({ id: 'divida_bruta', ref, atualizado: mf?.gerado_em ?? med?.gerado_mh }) : null, fonte: 'Banco Central (SGS 13762)' });
    } else if (peca === 'ponte') {
      const a = med?.ultimos?.di1a, b = med?.ultimos?.diLongo;
      l.push({ n: 'DI de 1 ano (Tesouro Prefixado ~1 ano)', v: a ? nb(a.v) + '%' : null, r: M ? M.rotulo({ id: 'di1a', freq: 'mensal', ref: a?.ym ?? null, atualizado: med?.gerado_mh }) : null, fonte: 'Tesouro Nacional, fechamento do mês' });
      l.push({ n: 'DI longo (Tesouro Prefixado ~5 anos)', v: b ? nb(b.v) + '%' : null, r: M ? M.rotulo({ id: 'di1a', freq: 'mensal', ref: b?.ym ?? null, atualizado: med?.gerado_mh }) : null, fonte: 'Tesouro Nacional, fechamento do mês' });
      if (fin(Number(j?.curva_info?.taxa_1a))) l.push({ n: 'DI1 de 1 ano na B3 agora', v: nb(Number(j.curva_info.taxa_1a)) + '%', r: M ? M.rotulo({ id: 'di1a', ref: j.consultadoEm ?? j.em ?? j.gerado_em ?? null }) : null, fonte: 'Curva de DI (B3)' });
    }
    return l;
  }

  /* ---------------------------------------------------------------- carga (sob demanda, uma vez por sessão; 6 h) */
  const ST = { med: null, em: 0, voo: null, erro: '', ibov: null, usd: null, aoCarregar: null, abertas: new Set() };
  const jget = async (u) => { try { const r = await w.fetch(u, { credentials: 'omit' }); return r.ok ? await r.json() : null; } catch { return null; } };
  function carregar(forcar = false) {
    if (ST.voo) return ST.voo;
    if (!forcar && ST.med && Date.now() - ST.em < 6 * 36e5) return Promise.resolve(ST.med);
    if (w.DIARIO_DEMO || typeof w.fetch !== 'function') return Promise.resolve(null);
    try { w.DiarioDados?.carregar?.(); } catch {}
    const saz = (tk) => (w.DiarioSazonalidade?.obter ? w.DiarioSazonalidade.obter(tk).then((r) => r?.body || null).catch(() => w.DiarioSazonalidade.atual?.(tk)?.body || null) : Promise.resolve(null));
    ST.voo = Promise.all([jget('./dados-publicos/rf-series.json'), jget('./dados-publicos/macro-historica.json'), jget('./dados-publicos/us10y-historia.json'), saz('IBOV'), saz('USDBRL')])
      .then(([rf, mh, us10y, ibov, usd]) => {
        if (!mh && !rf) { ST.erro = 'Não consegui ler o histórico agora.'; return ST.med; }
        const hojeYm = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 7);
        ST.med = medir({ rf, mh, us10y, ibov, usd, hojeYm }); ST.em = Date.now(); ST.erro = '';
        ST.ibov = !!ibov; ST.usd = !!usd;
        return ST.med;
      }).finally(() => { ST.voo = null; try { ST.aoCarregar?.(); } catch {} });
    return ST.voo;
  }

  /* ---------------------------------------------------------------- tela */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const capOk = (id) => !!CAPITULOS[id] && (!w.DiarioCursos?.tem || !!w.DiarioCursos.tem(id));
  const entender = (id) => (capOk(id) ? '<button type="button" class="cm18-ent" data-cm1818-cap="' + esc(id) + '" aria-label="Entender: capítulo ' + esc(CAPITULOS[id]) + '">Entender: ' + esc(CAPITULOS[id]) + '</button>' : '');
  function linhaEstado(e) {
    const M = MD(), data = e.r && M ? M.html(e.r) : '';
    return '<div class="cm18-est"><span>' + esc(e.n) + '</span><b>' + (e.v == null ? 'Conferir' : esc(e.v)) + '</b><small>' + (e.v == null ? 'sem valor da fonte agora' : data) + (e.fonte && e.v != null ? ' · ' + esc(e.fonte) : '') + '</small></div>';
  }
  function linhaLigacao(L) {
    const cor = L.costuma === 'sobe' ? '▲' : L.costuma === 'cai' ? '▼' : '■';
    return '<li class="cm18-lig"><div class="cm18-lig-t"><b>' + esc(L.nx.replace(/^(a|o) /, '').replace(/^./, (c) => c.toUpperCase())) + ' → ' + esc(L.alvoNome) + '</b>' + (L.n ? '<small>' + L.n + (L.anual ? ' anos' : ' meses') + ' · ' + esc(L.periodo) + (L.pequena ? ' · <span class="cm18-peq">amostra pequena</span>' : '') + '</small>' : '') + '</div>'
      + (L.n ? '<div class="cm18-num" role="group" aria-label="Números da ligação"><span><small>' + esc(L.nx.replace(/^(a|o) /, '')) + ' subiu</small><b>' + (L.sobe.n ? L.sobe.n + ' casos · ' + esc(L.alvoNome.replace(/ \(.*\)$/, '')) + ' ' + (L.sobe.pct >= 50 ? '↑ ' + L.sobe.pct : '↓ ' + (100 - L.sobe.pct)) + '%' : '—') + '</b></span><span><small>' + esc(L.nx.replace(/^(a|o) /, '')) + ' caiu</small><b>' + (L.cai.n ? L.cai.n + ' casos · ' + esc(L.alvoNome.replace(/ \(.*\)$/, '')) + ' ' + (L.cai.pct >= 50 ? '↓ ' + L.cai.pct : '↑ ' + (100 - L.cai.pct)) + '%' : '—') + '</b></span><span><small>Correlação</small><b>' + (fin(L.corr) ? nb(L.corr) : '—') + '</b></span></div>' : '')
      + '<p><span aria-hidden="true">' + cor + '</span> ' + esc(L.frase) + (L.nota ? ' <small>' + esc(L.nota) + '</small>' : '') + '</p>' + entender(L.cap) + '</li>';
  }
  /** Bloco do cenário. opts.aoCarregar: quem redesenha a tela quando o histórico chega. */
  function html(opts = {}) {
    css();
    if (opts.aoCarregar) ST.aoCarregar = opts.aoCarregar;
    if (!ST.med && !ST.voo && !w.DIARIO_DEMO) void carregar();
    const med = ST.med, M = MD();
    const pecas = PECAS.map((p) => {
      const L = (med?.ligacoes || []).filter((x) => x.peca === p.id), est = estado(p.id, med);
      const aberto = ST.abertas.has(p.id);
      return '<details class="cm18-peca" data-cm1818-peca="' + p.id + '"' + (aberto ? ' open' : '') + '><summary><b>' + esc(p.t) + '</b><span class="cm18-mini">' + est.slice(0, 2).map((e) => esc(e.n.replace(/ \(.*\)$/, '')) + ' ' + (e.v == null ? 'Conferir' : esc(e.v)) + (e.r?.velho ? ' VELHO' : '')).join(' · ') + '</span></summary>'
        + '<div class="cm18-ests">' + est.map(linhaEstado).join('') + '</div>'
        + '<ul class="cm18-ligs">' + (L.length ? L.map(linhaLigacao).join('') : '<li class="cm18-lig"><p>' + (ST.voo ? 'Medindo no histórico…' : esc(ST.erro || 'Histórico ainda não carregou.')) + '</p></li>') + '</ul>'
        + '<div class="cm18-lados"><small>Duas leituras (interpretação, não conta)</small><ul>' + p.lados.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></div>'
        + '<div class="cm18-caps">' + p.cap.map(entender).join('') + '</div></details>';
    }).join('');
    const faltaSaz = med && (!ST.ibov || !ST.usd) ? '<p class="cm18-nota">Conferir: ' + [!ST.ibov && 'o Ibovespa', !ST.usd && 'o dólar'].filter(Boolean).join(' e ') + ' mês a mês ainda não chegou da Sazonalidade; as ligações com ' + (ST.ibov ? 'ele' : ST.usd ? 'ele' : 'eles') + ' ficam sem número até lá.</p>' : '';
    return '<section class="v4-card cm18" aria-label="Cenário macro">'
      + '<small class="ext1329-kick">CENÁRIO · JUROS, INFLAÇÃO E FISCAL</small><h3>Como cada peça mexe no DI, no dólar e no WIN</h3>'
      + '<p class="cm18-nota">Cada ligação foi medida mês a mês no histórico do app (Banco Central, Tesouro, FRED e a Sazonalidade do Ibovespa e do dólar). O DI vem do Tesouro Prefixado de prazo parecido, régua pública da curva da B3; WIN e WDO seguem o Ibovespa e o dólar à vista. Toque numa peça para abrir.</p>'
      + faltaSaz + '<div class="cm18-pecas">' + pecas + '</div>'
      + '<p class="cm18-nota">Fontes: Banco Central (SGS 4389, 13522, 13762), Tesouro Nacional, FRED (GS10), Yahoo (Ibovespa e dólar). Código calcula; o texto das duas leituras é explicação, não previsão.' + (med?.gerado_mh && M ? ' Histórico ' + M.texto(M.rotulo({ freq: 'diaria', ref: M.diaSp(med.gerado_mh) })) + '.' : '') + '</p></section>';
  }

  /* ---------------------------------------------------------------- capítulo da Academy em janela (Esc fecha e devolve o foco) */
  let voltaFoco = null;
  function abrirCapitulo(id, botao) {
    const d = w.document; if (!d || !capOk(id) || !w.DiarioCursos?.html) return false;
    fechar(); voltaFoco = botao || d.activeElement;
    const o = d.createElement('div'); o.className = 'cm18-modal'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Capítulo: ' + CAPITULOS[id]);
    o.innerHTML = '<div class="cm18-modal-box" tabindex="-1"><div class="cm18-modal-top"><b>' + esc(CAPITULOS[id]) + '</b><button type="button" class="cm18-fecha" data-cm1818-fecha="1">Fechar</button></div><div class="cm18-modal-corpo">' + w.DiarioCursos.html(id) + '</div></div>';
    d.body.appendChild(o); o.querySelector('.cm18-modal-box')?.focus();
    return true;
  }
  function fechar() { const o = w.document?.querySelector('.cm18-modal'); if (!o) return; o.remove(); try { voltaFoco?.focus?.(); } catch {} voltaFoco = null; }
  if (w.document?.addEventListener) {
    w.document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-cm1818-cap]'); if (b) { if (abrirCapitulo(b.dataset.cm1818Cap, b)) e.preventDefault(); return; }
      if (e.target.closest?.('[data-cm1818-fecha]') || e.target.classList?.contains('cm18-modal')) fechar();
    });
    w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && w.document.querySelector('.cm18-modal')) fechar(); });
    /* A peça aberta continua aberta quando a tela se redesenha (o histórico chega depois). */
    w.document.addEventListener('toggle', (e) => { const p = e.target?.dataset?.cm1818Peca; if (p) ST.abertas[e.target.open ? 'add' : 'delete'](p); }, true);
  }

  const E = 'html body .cm18';
  const ESTILO = `${E}{min-width:0}${E} h3{margin:2px 0 6px}${E} .cm18-nota{font-size:13px;color:var(--gf-tx2);margin:4px 0 10px;line-height:1.45}
${E} .cm18-pecas{display:grid;gap:8px}${E} .cm18-peca{border:1px solid var(--gf-bd);border-radius:12px;background:var(--gf-l2);padding:0}
${E} .cm18-peca>summary{cursor:pointer;min-height:44px;padding:10px 12px;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;list-style-position:inside}${E} .cm18-mini{font-size:13px;color:var(--gf-tx2);font-variant-numeric:tabular-nums}
${E} .cm18-ests{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;padding:0 12px 8px}${E} .cm18-est{min-width:0;border:1px solid var(--gf-bd);border-radius:10px;padding:8px 10px;background:var(--gf-l1)}
${E} .cm18-est span{display:block;font-size:12px;color:var(--gf-tx2)}${E} .cm18-est b{display:block;font-size:17px;font-family:var(--gf-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums}${E} .cm18-est small{display:block;font-size:12px;color:var(--gf-tx2);line-height:1.4}
${E} .cm18-ligs{list-style:none;margin:0;padding:0 12px 4px;display:grid;gap:8px}${E} .cm18-lig{border-top:1px solid var(--gf-bd);padding:8px 0 0;min-width:0}${E} .cm18-lig p{margin:6px 0;font-size:14px;line-height:1.5}
${E} .cm18-lig-t{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}${E} .cm18-lig-t small{color:var(--gf-tx2);font-size:12px}${E} .cm18-peq{font-weight:700;color:var(--gf-tx)}
${E} .cm18-num{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:6px;margin-top:6px}${E} .cm18-num span{border:1px solid var(--gf-bd);border-radius:10px;padding:6px 8px;background:var(--gf-l1)}${E} .cm18-num small{display:block;font-size:12px;color:var(--gf-tx2)}${E} .cm18-num b{font-variant-numeric:tabular-nums;font-size:14px}
${E} .cm18-lados{padding:6px 12px}${E} .cm18-lados small{font-size:12px;color:var(--gf-tx2)}${E} .cm18-lados ul{margin:4px 0 0;padding-left:18px;font-size:14px;line-height:1.5}
${E} .cm18-caps{display:flex;flex-wrap:wrap;gap:8px;padding:4px 12px 12px}${E} .cm18-ent{min-height:40px;padding:0 12px;border:1px solid var(--gf-bd);border-radius:10px;background:var(--gf-l1);color:var(--gf-tx);font-size:13px;cursor:pointer;text-align:left}
${E} .cm18-ent:focus-visible,${E} .cm18-peca>summary:focus-visible{outline:2px solid var(--gf-ac);outline-offset:2px}
.cm18-modal{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 16px) 12px calc(env(safe-area-inset-bottom,0px) + 16px)}
.cm18-modal-box{width:min(860px,100%);max-height:100%;overflow:auto;border:1px solid var(--gf-bd);border-radius:16px;background:var(--gf-bg);color:var(--gf-tx);outline:none}
.cm18-modal-top{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;background:var(--gf-l1);border-bottom:1px solid var(--gf-bd)}
.cm18-fecha{min-height:40px;padding:0 14px;border-radius:999px;border:0;background:var(--gf-ac);color:var(--gf-ac-ink);font-weight:700;cursor:pointer}.cm18-modal-corpo{padding:8px 14px 16px}`;
  function css() { const d = w.document; if (!d?.head || d.getElementById('cm1818')) return; const s = d.createElement('style'); s.id = 'cm1818'; s.textContent = ESTILO; d.head.appendChild(s); }

  return Object.freeze({ VERSAO, CAPITULOS, LIGACOES, PECAS, AMOSTRA_MIN, porMes, escada, variacoes, anual, retornoAno, retornosSaz, ligar, frase, medir, estado, carregar, html, abrirCapitulo, fechar, _st: ST });
});
;
/* === extremos-ui-v1329.js === */
/* Gerado de src/market/extremos-ui-v1329.js · SHA256 136963f47af94f26cff9854de291c247280ce6a101d04d7422f5d165269e168b */
(function(w,d){"use strict";if(!d||w.DiarioExtremos)return;const API="https://diario-trader.lucianosilva43567.workers.dev";const LS_KEY="diario-extremos-cache-v1456";const CACHE_MS=15*6e4;const ST={dados:null,loading:false,erro:"",selId:"btc_cap",grp:"todos",modo:"termometros",evCat:"todos",evSel:"",cicloTab:"selic",cicloSel:"",profit:{},marcosDados:null,marcosLoad:false,marcosGrp:"destaques",marcosAjuste:"descontado",valSel:"eem_spy",cvmDados:null,cvmLoad:false,setPreset:"educacao",setTickers:"CSED3, VTRU3, YDUQ3, COGN3",setMetricaBarra:"rec",setMetricaLinha:"margem_ebit",vcDados:null,vcLoad:false,vcErro:"",cmDados:null,cmLoad:false,cmErro:"",cmStep:1,bcTab:"COPOM",bcDados:null,bcLoad:false,bcForm:""};if(d.head&&!d.getElementById("ext1557-fix-css")){const st=d.createElement("style");st.id="ext1557-fix-css";st.textContent=`\n      .ext1329-fbar{display:flex!important;flex-wrap:wrap!important;gap:6px!important;max-width:100%}\n      .v4-tablewrap:has(.ext1329-tbl){overflow-x:auto!important;-webkit-overflow-scrolling:touch;max-width:100%;border-radius:10px}\n      .ext1329-tbl{width:100%;min-width:560px;border-collapse:collapse;table-layout:auto}\n      .ext1329-tbl th,.ext1329-tbl td{position:static!important;white-space:nowrap;padding:8px 10px;vertical-align:middle}\n      .ext1329-tbl th:first-child,.ext1329-tbl td:first-child{position:static!important;white-space:normal;min-width:165px;max-width:220px}\n      /* v1709: Cadeia Macro. Os degraus eram espremidos em 40 px por uma regra geral de botão; aqui a altura é do conteúdo. */\n      html:root body #app#app#app .cm-degraus{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin:0 0 12px;overflow:visible}\n      html:root body #app#app#app .cm-degraus .cm-degrau{display:flex!important;flex-direction:column;align-items:flex-start!important;justify-content:flex-start!important;gap:6px;min-width:0;height:auto!important;min-height:92px!important;padding:12px!important;border-radius:12px!important;border:1px solid var(--gf-bd)!important;background:var(--gf-l2)!important;color:var(--gf-tx)!important;-webkit-text-fill-color:currentColor!important;text-align:left;white-space:normal;line-height:1.3!important;cursor:pointer}\n      html:root body #app#app#app .cm-degraus .cm-degrau[aria-pressed=true]{border:2px solid var(--gf-ac)!important;padding:11px!important}\n      .cm-degrau b{font-size:14px;line-height:1.3;overflow-wrap:anywhere}.cm-num{font-size:12px;color:var(--gf-mut)}.cm-degrau .cm-selo{margin-top:auto}\n      .cm-selo{--c:#5f6066;display:inline-block;font-size:12px;font-weight:700;line-height:1.3;padding:2px 8px;border-radius:999px;white-space:nowrap;color:var(--c)!important;-webkit-text-fill-color:currentColor!important;border:1px solid color-mix(in srgb,var(--c) 45%,transparent);background:color-mix(in srgb,var(--c) 10%,transparent)}\n      .cm-folgado{--c:var(--gf-ganho,#34d399)}.cm-normal{--c:var(--gf-tx2)}.cm-aperto{--c:var(--gf-perda,#fb7185)}.cm-nd{--c:var(--gf-mut)}\n      .cm-metricas{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px}\n      .cm-metrica{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:12px;border-radius:12px;border:1px solid var(--gf-bd);background:var(--gf-l2)}\n      .cm-metrica small{display:block;font-size:12px;color:var(--gf-mut);line-height:1.4}.cm-metrica b{display:block;font-size:16px;color:var(--gf-tx);font-variant-numeric:tabular-nums}\n      @media(max-width:900px){html:root body #app#app#app .cm-degraus{grid-template-columns:repeat(2,minmax(0,1fr))}}\n      .ext1329-tbl td.num,.ext1329-tbl th.num{text-align:right;font-variant-numeric:tabular-nums}\n    `;d.head.appendChild(st)}const ico=d=>`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:6px">${d}</svg>`;const ICO={baixar:ico('<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>'),enviar:ico('<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>'),copiar:ico('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>'),aurea:ico('<path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4z"/>'),atualizar:ico('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>')};const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const temNum=v=>v!=null&&v!==""&&Number.isFinite(Number(v));const nBr=(v,c=1)=>temNum(v)?Number(v).toLocaleString("pt-BR",{minimumFractionDigits:c,maximumFractionDigits:c}):"—";const sinal=(v,c=2)=>temNum(v)?(Number(v)>0?"+":Number(v)<0?"−":"")+nBr(Math.abs(Number(v)),c)+"%":"—";const dataBr=t=>String(t??"").replace(/(\d{4})-(\d{2})-(\d{2})/g,(_,a,m,di)=>`${di}/${m}/${a.slice(2)}`);const corV=v=>temNum(v)?Number(v)>=0?"g":"r":"mut";function geradoTxt(iso){const t=Date.parse(iso||"");if(!Number.isFinite(t))return"";const o={timeZone:"America/Sao_Paulo"};return new Date(t).toLocaleDateString("pt-BR",{...o,day:"2-digit",month:"2-digit"})+" às "+new Date(t).toLocaleTimeString("pt-BR",{...o,hour:"2-digit",minute:"2-digit"})}function lerCache(){try{const raw=JSON.parse(localStorage.getItem(LS_KEY)||"null");if(raw&&Array.isArray(raw.indices)&&raw.indices.length)return raw}catch{}return null}function salvarCache(j){try{localStorage.setItem(LS_KEY,JSON.stringify({...j,_cachedAt:Date.now()}))}catch{}}let PROX_GATILHO=null,PROX_BUSCOU=false;async function carregarProximoGatilho(){if(PROX_BUSCOU)return;PROX_BUSCOU=true;try{const[r0,r1]=await Promise.all([fetch(API+"/v1/agenda?semana=0",{credentials:"omit",signal:AbortSignal.timeout(8e3)}).then(r=>r.ok?r.json():null).catch(()=>null),fetch(API+"/v1/agenda?semana=1",{credentials:"omit",signal:AbortSignal.timeout(8e3)}).then(r=>r.ok?r.json():null).catch(()=>null)]);const evs=[...r0?.eventos||[],...r1?.eventos||[]];const agora=Date.now(),lim=agora+14*864e5;const reAlvo=/\b(payroll|non[- ]?farm|cpi|infla[çc][aã]o|copom|selic|fomc|fed|interest rate)\b/i;const prox=evs.filter(e=>e?.em&&/^(BR|US)$/.test(String(e.p||""))&&reAlvo.test(String(e.t||"")+" "+String(e.orig||""))).map(e=>({...e,ts:Date.parse(e.em)})).filter(e=>Number.isFinite(e.ts)&&e.ts>=agora-36e5&&e.ts<=lim).sort((a,b)=>a.ts-b.ts)[0];if(prox){const dias=Math.max(0,Math.round((prox.ts-agora)/864e5));const t=String(prox.t||prox.orig||"").toLowerCase();const tag=/payroll|non[- ]?farm/.test(t)?"payroll":/cpi|infla/.test(t)?"cpi":/copom|selic/.test(t)?"copom":"fed";const dataBr=new Date(prox.ts).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit",timeZone:"America/Sao_Paulo"});const horaBr=new Date(prox.ts).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"});PROX_GATILHO={titulo:prox.t||prox.orig,pais:prox.p==="BR"?"🇧🇷":"🇺🇸",dataBr:dataBr,horaBr:horaBr,dias:dias,tag:tag};repinta()}}catch{}}async function carregar(forcar=false){if(ST.loading)return;if(!forcar){const c=ST.dados||lerCache();if(c&&(!c._cachedAt||Date.now()-c._cachedAt<CACHE_MS)){ST.dados=c;w.__mt1341Cache=ST.dados;repinta();void carregarProximoGatilho();return}}ST.loading=true;ST.erro="";repinta();try{const r=await fetch(API+"/v1/extremos"+(forcar?"?fresh=1":""),{credentials:"omit",cache:forcar?"no-store":"default",signal:AbortSignal.timeout(forcar?45e3:2e4)});if(!r.ok)throw new Error("HTTP "+r.status);const j=await r.json();if(!Array.isArray(j?.indices)||!j.indices.length)throw new Error("Série histórica vazia");ST.dados={...j,_cachedAt:Date.now()};w.__mt1341Cache=ST.dados;salvarCache(ST.dados);void carregarProximoGatilho()}catch(e){ST.dados=ST.dados||lerCache();if(ST.dados)w.__mt1341Cache=ST.dados;ST.erro=ST.dados?"":"Não foi possível carregar o Radar de Extremos agora ("+(e?.message||"rede")+")."}finally{ST.loading=false;repinta()}}function repinta(){const box=d.getElementById("ext1329-root");if(box)box.innerHTML=conteudoHtml()}function graficoSvg(idx,marcas=[]){const S=Array.isArray(idx?.serie)?idx.serie:[];if(S.length<4)return'<div class="sm mut" style="padding:20px">Série insuficiente para o gráfico.</div>';const W=920,H=370,padL=22,padR=54,padT=56,padB=34;const pw=W-padL-padR,ph=H-padT-padB;const vals=S.map(p=>Number(p.v)||0);const maxV=Math.max(10,Math.ceil(Math.max(...vals,30)*1.16/5)*5);const times=S.map(p=>Date.parse(p.d||"")||0);const tMin=times[0],tMax=Math.max(tMin+864e5,times[times.length-1]);const xOfT=t=>padL+(t-tMin)/(tMax-tMin)*pw;const yOf=v=>padT+ph-Math.max(0,v)/maxV*ph;const pts=S.map((p,i)=>[xOfT(times[i]),yOf(Number(p.v)||0)]);const lineD=pts.map(([x,y],i)=>(i===0?"M":"L")+x.toFixed(1)+","+y.toFixed(1)).join(" ");const areaD=lineD+` L${pts[pts.length-1][0].toFixed(1)},${(padT+ph).toFixed(1)} L${pts[0][0].toFixed(1)},${(padT+ph).toFixed(1)} Z`;const cor=idx.cor||"#22D3EE";const corSt=idx.status?.cor||"#EC4899";const[lx,ly]=pts[pts.length-1];const badgeY=Math.max(12,Math.min(ly-10,padT+ph-22));const steps=4;let grid="";for(let k=0;k<=steps;k++){const val=Math.round(maxV/steps*k);const y=yOf(val);grid+=`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W-padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3,4"/>`;if(Math.abs(y-(badgeY+10))>15){grid+=`<text x="${W-padR+8}" y="${(y+4).toFixed(1)}" fill="#64748B" font-size="11" font-family="ui-monospace,monospace">${val}</text>`}}const anoMin=new Date(tMin).getUTCFullYear();const anoMax=new Date(tMax).getUTCFullYear();const totalAnos=Math.max(1,anoMax-anoMin);const passoAno=totalAnos>14?2:1;let eixoX="";let lastTickX=-999;for(let ano=anoMin;ano<=anoMax;ano+=passoAno){const tJan=Date.UTC(ano,0,1);if(tJan<tMin||tJan>tMax)continue;const x=xOfT(tJan);if(x>padL+12&&x<W-padR-14&&x-lastTickX>=38){lastTickX=x;eixoX+=`<text x="${x.toFixed(1)}" y="${H-10}" fill="#64748B" font-size="11" text-anchor="middle" font-family="ui-monospace,monospace">${ano}</text>`}}const placed=[];const collides=(x,y,w,h)=>placed.some(b=>!(x+w+6<b.x||x>b.x+b.w+6||y+h+4<b.y||y>b.y+b.h+4));let curBox="";if((idx.percentil||0)>=85){const lbl=String(idx.status?.rot||"ESTRESSE ELEVADO");const sub=`Leitura atual: ${nBr(idx.valor,1)}${idx.unidade||""} · P${nBr(idx.percentil,0)}`;const bw=Math.max(176,lbl.length*7.8+26,sub.length*6.5+24);const bx=Math.max(padL+10,lx-bw-22);const by=Math.max(36,Math.min(ly-18,padT+ph-46));placed.push({x:bx,y:by,w:bw,h:36});curBox=`\n        <line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(bx+bw).toFixed(1)}" y2="${(by+17).toFixed(1)}" stroke="${corSt}" stroke-width="1.2" opacity="0.7"/>\n        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(0)}" height="36" rx="8" fill="rgba(10,12,24,0.94)" stroke="${corSt}" stroke-width="1.4"/>\n        <text x="${(bx+10).toFixed(1)}" y="${(by+14.5).toFixed(1)}" fill="${corSt}" font-size="10.5" font-weight="800" font-family="system-ui,sans-serif">${esc(lbl)}</text>\n        <text x="${(bx+10).toFixed(1)}" y="${(by+28).toFixed(1)}" fill="#CBD5E1" font-size="9.5" font-family="ui-monospace,monospace">${esc(sub)}</text>`}let callouts="";const crises=(idx.crises||[]).slice(0,5);crises.forEach(cr=>{const target=Date.parse(cr.d||"");let bestI=0,bestDiff=Infinity;S.forEach((p,i)=>{const df=Math.abs(times[i]-target);if(df<bestDiff){bestDiff=df;bestI=i}});const[cx,cy]=pts[bestI];const subTxt=`${cr.d.slice(0,7)} · ${nBr(cr.v,1)}`;const boxW=Math.max(114,cr.label.length*7.1+22,subTxt.length*6.3+20);const boxH=32;const rightX=Math.min(W-padR-boxW-6,cx+14);const leftX=Math.max(padL+6,cx-boxW-14);const preferLeft=cx>W-padR-boxW-32;const xCands=preferLeft?[leftX,rightX]:[rightX,leftX];const yOffsets=[-16,18,-54,54,-90,90];let chosen=null;for(const bx of xCands){for(const dy of yOffsets){const by=Math.max(36,Math.min(cy+dy,padT+ph-boxH-8));if(!collides(bx,by,boxW,boxH)){chosen={bx:bx,by:by};break}}if(chosen)break}if(!chosen)return;placed.push({x:chosen.bx,y:chosen.by,w:boxW,h:boxH});const anchorX=chosen.bx>cx?chosen.bx:chosen.bx+boxW;callouts+=`\n        <line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${anchorX.toFixed(1)}" y2="${(chosen.by+16).toFixed(1)}" stroke="rgba(148,163,184,0.45)" stroke-width="1"/>\n        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6" fill="${cor}" opacity="0.24"/>\n        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="#E2E8F0" stroke="${cor}" stroke-width="1.5"/>\n        <rect x="${chosen.bx.toFixed(1)}" y="${chosen.by.toFixed(1)}" width="${boxW.toFixed(0)}" height="${boxH}" rx="7" fill="rgba(8,14,26,0.92)" stroke="rgba(148,163,184,0.35)"/>\n        <text x="${(chosen.bx+8).toFixed(1)}" y="${(chosen.by+13).toFixed(1)}" fill="#F8FAFC" font-size="10.5" font-weight="700" font-family="system-ui,sans-serif">${esc(cr.label)}</text>\n        <text x="${(chosen.bx+8).toFixed(1)}" y="${(chosen.by+25).toFixed(1)}" fill="#94A3B8" font-size="9.5" font-family="ui-monospace,monospace">${esc(subTxt)}</text>`});let marcasSvg="";(Array.isArray(marcas)?marcas:[]).forEach((dt,i)=>{const t=Date.parse(dt||"");if(!Number.isFinite(t)||t<tMin||t>tMax)return;const x=xOfT(t);marcasSvg+=`<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${(padT+ph).toFixed(1)}" stroke="#A5B4FC" stroke-width="1.2" stroke-dasharray="4,4" opacity="0.75"/>\n        <circle cx="${x.toFixed(1)}" cy="${(padT-9).toFixed(1)}" r="8" fill="#1E1B4B" stroke="#A5B4FC" stroke-width="1.2"/>\n        <text x="${x.toFixed(1)}" y="${(padT-5.5).toFixed(1)}" fill="#E0E7FF" font-size="10" font-weight="700" text-anchor="middle" font-family="ui-monospace,monospace">${i+1}</text>`});const legenda=`\n      <line x1="${padL}" y1="22" x2="${padL+16}" y2="22" stroke="${cor}" stroke-width="2.2"/>\n      <text x="${padL+22}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Índice de Estresse</text>\n      <circle cx="${padL+132}" cy="22" r="3.5" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>\n      <text x="${padL+141}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Crises históricas</text>\n      <circle cx="${padL+244}" cy="22" r="4" fill="${corSt}" stroke="#FFF" stroke-width="1.2"/>\n      <text x="${padL+253}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Leitura atual</text>${marcasSvg?`\n      <line x1="${padL+340}" y1="16" x2="${padL+340}" y2="28" stroke="#A5B4FC" stroke-width="1.2" stroke-dasharray="3,3"/>\n      <text x="${padL+348}" y="25.5" fill="#94A3B8" font-size="10.5" font-family="system-ui,sans-serif">Semanas parecidas com hoje (1–3)</text>`:""}`;const curCallout=`\n      ${curBox}\n      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="13" fill="${corSt}" opacity="0.24"/>\n      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5.2" fill="${corSt}" stroke="#FFF" stroke-width="1.8"/>\n      <rect x="${W-padR+2}" y="${badgeY.toFixed(1)}" width="48" height="20" rx="5" fill="${corSt}"/>\n      <text x="${W-padR+26}" y="${(badgeY+13.5).toFixed(1)}" fill="#04070D" font-size="11" font-weight="800" text-anchor="middle" font-family="ui-monospace,monospace">${nBr(idx.valor,1)}</text>`;return`<svg viewBox="0 0 ${W} ${H}" class="ext1329-svg" role="img" aria-label="${esc(idx.titulo)}">\n      <defs>\n        <linearGradient id="extGrad-${esc(idx.id)}" x1="0" y1="0" x2="0" y2="1">\n          <stop offset="0%" stop-color="${cor}" stop-opacity="0.34"/>\n          <stop offset="100%" stop-color="${cor}" stop-opacity="0.01"/>\n        </linearGradient>\n      </defs>\n      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#04070D"/>\n      ${legenda}${grid}${eixoX}\n      <path d="${areaD}" fill="url(#extGrad-${esc(idx.id)})"/>\n      <path d="${lineD}" fill="none" stroke="${cor}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>\n      ${marcasSvg}${callouts}${curCallout}\n    </svg>`}async function gerarCardPng(idx){const cv=d.createElement("canvas");cv.width=1600;cv.height=900;const ctx=cv.getContext("2d");ctx.fillStyle="#04070D";ctx.fillRect(0,0,1600,900);const cor=idx.cor||"#22D3EE";const corSt=idx.status?.cor||"#EC4899";ctx.strokeStyle=cor;ctx.globalAlpha=.45;ctx.lineWidth=4;ctx.strokeRect(18,18,1564,864);ctx.globalAlpha=1;ctx.fillStyle=cor;ctx.font="700 20px system-ui,sans-serif";ctx.fillText("DIÁRIO DE TRADER · RADAR DE EXTREMOS HISTÓRICOS · "+String(idx.categoria||"").toUpperCase(),54,68);ctx.fillStyle="#F8FAFC";ctx.font="800 40px system-ui,sans-serif";ctx.fillText(idx.titulo||"Extremos Históricos",54,118);ctx.fillStyle="#94A3B8";ctx.font="400 21px system-ui,sans-serif";ctx.fillText(idx.subtitulo||"",54,152);const kpis=[{k:"LEITURA ATUAL",v:nBr(idx.valor,1)+(idx.unidade||""),c:corSt,x:882,w:184},{k:"STATUS · P"+nBr(idx.percentil,0),v:idx.status?.rot||"NORMAL",c:corSt,x:1078,w:226},{k:idx.precoLabel||"REFERÊNCIA",v:idx.precoTxt||"—",c:"#F8FAFC",x:1316,w:230}];kpis.forEach(kp=>{const ky=46;ctx.fillStyle="rgba(15,23,42,0.88)";ctx.fillRect(kp.x,ky,kp.w,92);ctx.strokeStyle="rgba(148,163,184,0.28)";ctx.lineWidth=1.5;ctx.strokeRect(kp.x,ky,kp.w,92);ctx.fillStyle="#94A3B8";ctx.font="700 13px system-ui,sans-serif";ctx.fillText(kp.k,kp.x+12,ky+28);ctx.fillStyle=kp.c;const valTxt=String(kp.v||"—");let fs=20;ctx.font=`800 ${fs}px ui-monospace,monospace`;while(fs>10&&ctx.measureText(valTxt).width>kp.w-22){fs-=1;ctx.font=`800 ${fs}px ui-monospace,monospace`}ctx.fillText(valTxt,kp.x+12,ky+66)});const svgStr=graficoSvg(idx).replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" width="1492" height="580" ');const img=new Image;const url="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svgStr);await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});ctx.drawImage(img,54,180,1492,600);ctx.fillStyle="#64748B";ctx.font="500 18px system-ui,sans-serif";ctx.fillText("Fonte: Yahoo Finance (séries semanais históricas) · Mede estresse estatístico, não é recomendação financeira.",54,848);ctx.fillStyle="#C9A66B";ctx.font="700 20px system-ui,sans-serif";ctx.fillText("Diário de Trader",1385,848);return cv.toDataURL("image/png")}const CAT_META={crise:{n:"CRISE",cor:"#EF4444"},juros:{n:"JUROS",cor:"#38BDF8"},guerra:{n:"GUERRA",cor:"#A855F7"},noticia:{n:"NOTÍCIA",cor:"#F59E0B"},eleicao:{n:"ELEIÇÃO",cor:"#10B981"}};const fmtMesAno=dStr=>{const meses=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];const p=String(dStr||"").split("-");if(p.length<2)return dStr||"";return`${meses[Math.max(0,Number(p[1])-1)]||p[1]}/${p[0]}`};const lerNotaEv=id=>{try{return String((w.S?.ax||{})["mt.nota."+id]||localStorage.getItem("mt-nota-"+id)||"")}catch{return""}};const salvarNotaEv=(id,txt)=>{try{localStorage.setItem("mt-nota-"+id,txt);if(w.S){(w.S.ax??(w.S.ax={}))["mt.nota."+id]=txt;typeof w.save==="function"&&w.save()}}catch{}};function graficoEventoSvg(ev){const C=Array.isArray(ev?.curva)?ev.curva:[];if(C.length<5)return"";const W=720,H=210,padL=16,padR=46,padT=22,padB=26;const pw=W-padL-padR,ph=H-padT-padB;const vals=C.map(p=>Number(p.v)||0);const minV=Math.min(-5,Math.floor(Math.min(...vals)*1.15));const maxV=Math.max(5,Math.ceil(Math.max(...vals)*1.15));const xOf=i=>padL+i/(C.length-1)*pw;const yOf=v=>padT+ph-(v-minV)/Math.max(1,maxV-minV)*ph;const pts=C.map((p,i)=>[xOf(i),yOf(Number(p.v)||0)]);const dLine=pts.map(([x,y],i)=>(i===0?"M":"L")+x.toFixed(1)+","+y.toFixed(1)).join(" ");const evI=Math.max(0,C.findIndex(p=>p.ev));const[ex,ey]=pts[evI]||pts[0];const yZero=yOf(0);let piorI=evI,piorV=Infinity;for(let i=evI;i<C.length;i++)if(C[i].v<piorV){piorV=C[i].v;piorI=i}const[px,py]=pts[piorI]||pts[evI];return`<svg viewBox="0 0 ${W} ${H}" class="ext1329-svg" role="img" aria-label="Antes e depois de ${esc(ev.titulo)}">\n      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#04070D"/>\n      <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${W-padR}" y2="${yZero.toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3,4"/>\n      <line x1="${ex.toFixed(1)}" y1="${padT}" x2="${ex.toFixed(1)}" y2="${H-padB}" stroke="rgba(245,158,11,0.55)" stroke-dasharray="3,3"/>\n      <path d="${dLine}" fill="none" stroke="#F59E0B" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>\n      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="#EF4444" stroke="#FFF" stroke-width="1.4"/>\n      <text x="${W-padR+6}" y="${(yZero+4).toFixed(1)}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">0%</text>\n      <text x="${W-padR+6}" y="${(padT+8).toFixed(1)}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">+${maxV}%</text>\n      <text x="${W-padR+6}" y="${(H-padB).toFixed(1)}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">${minV}%</text>\n      <text x="${padL+4}" y="${H-8}" fill="#64748B" font-size="10" font-family="ui-monospace,monospace">${esc(fmtMesAno(C[0].d))}</text>\n      <text x="${ex.toFixed(1)}" y="${H-8}" fill="#F59E0B" font-size="10" text-anchor="middle" font-family="ui-monospace,monospace">${esc(fmtMesAno(ev.d))}</text>\n      <text x="${W-padR-4}" y="${H-8}" fill="#64748B" font-size="10" text-anchor="end" font-family="ui-monospace,monospace">${esc(fmtMesAno(C[C.length-1].d))}</text>\n    </svg>`}function graficoCicloSvg(ciclo){const P=ciclo?.pontos||[];if(P.length<2)return"";const W=740,H=200,padL=18,padR=48,padT=22,padB=28;const pw=W-padL-padR,ph=H-padT-padB;const tMin=Date.parse(P[0].d),tMax=Math.max(tMin+864e5,Date.parse(P[P.length-1].d));const maxV=Math.max(6,Math.ceil(Math.max(...P.map(x=>x.v))*1.15));const xOf=dStr=>padL+(Date.parse(dStr)-tMin)/(tMax-tMin)*pw;const yOf=v=>padT+ph-v/maxV*ph;const bands=(ciclo.fases||[]).map(f=>{const x1=Math.max(padL,xOf(f.de)),x2=Math.min(W-padR,xOf(f.ate));const cor=f.tipo==="alta"?"rgba(239,68,68,0.13)":f.tipo==="corte"?"rgba(16,185,129,0.13)":"rgba(148,163,184,0.08)";return`<rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(2,x2-x1).toFixed(1)}" height="${ph}" fill="${cor}"/>`}).join("");const pts=P.map(p=>[xOf(p.d),yOf(p.v)]);const lineD=pts.map(([x,y],i)=>(i===0?"M":"L")+x.toFixed(1)+","+y.toFixed(1)).join(" ");const[lx,ly]=pts[pts.length-1];const anos=[2019,2021,2023,2025,2026].map(a=>{const x=xOf(`${a}-01-01`);return x>=padL&&x<=W-padR?`<text x="${x.toFixed(1)}" y="${H-8}" fill="#64748B" font-size="10" text-anchor="middle" font-family="ui-monospace,monospace">${a}</text>`:""}).join("");return`<svg viewBox="0 0 ${W} ${H}" class="ext1329-svg" role="img" aria-label="Ciclos ${esc(ciclo.nome)}">\n      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#04070D"/>\n      ${bands}\n      <path d="${lineD}" fill="none" stroke="#F59E0B" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>\n      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="8" fill="#F59E0B" opacity="0.24"/>\n      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4" fill="#FFF" stroke="#F59E0B" stroke-width="2"/>\n      <text x="${W-padR+6}" y="${(ly+4).toFixed(1)}" fill="#F59E0B" font-size="10.5" font-weight="700" font-family="ui-monospace,monospace">${esc(ciclo.taxaAtual)}</text>\n      ${anos}\n    </svg>`}function resumoTradesPeriodo(dataIso){try{const t0=Date.parse(String(dataIso||"")+"T12:00:00Z");if(!Number.isFinite(t0))return null;const de=t0-2*864e5,ate=t0+7*864e5;const trades=Array.isArray(w.S?.trades)?w.S.trades:[];let n=0,pl=0;for(const tr of trades){const dStr=String(tr?.dt||tr?.data||"").slice(0,10);const ts=Date.parse(dStr+"T12:00:00Z");if(!Number.isFinite(ts)||ts<de||ts>ate)continue;n++;pl+=Number(tr.pl??tr.res??0)||0}if(!n)return null;const plTxt=(pl>=0?"+":"−")+"R$ "+Math.abs(pl).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});return{n:n,pl:pl,plTxt:plTxt}}catch{return null}}function renderLinhaTempo(D){const evs=D?.maquina?.eventos||[];if(!evs.length)return'<div class="v4-card" style="padding:18px"><p class="mut">Toque em <b>Atualizar</b> para carregar a Linha do Tempo (2008–hoje).</p></div>';if(ST.evSel){const ev=evs.find(x=>x.id===ST.evSel);if(ev){const cm=CAT_META[ev.cat]||{n:"EVENTO",cor:"#94A3B8"};const nota=lerNotaEv(ev.id);const meus=resumoTradesPeriodo(ev.d);const linhas=(ev.reacoes||[]).map(r=>`<tr>\n          <td><b>${esc(r.n)}</b></td>\n          <td class="num ${corV(r.s1)}">${sinal(r.s1,1)}</td>\n          <td class="num ${corV(r.s4)}">${sinal(r.s4,1)}</td>\n          <td class="num ${corV(r.s12)}">${sinal(r.s12,1)}</td>\n          <td class="num ${temNum(r.pior)&&Number(r.pior)!==0?"r":"mut"}">${sinal(r.pior,1)}</td>\n          <td class="num">${esc(r.voltou)}</td>\n        </tr>`).join("");return`<section class="v4-card mt1341-det">\n          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">\n            <button type="button" class="btn s" data-mt-back="1">← Linha do Tempo</button>\n            <span class="mt1341-badge" style="color:${cm.cor};border-color:${cm.cor}44;background:${cm.cor}14">${cm.n} · ${esc(fmtMesAno(ev.d))}</span>\n          </div>\n          <h3 style="margin:0 0 6px;font-size:20px">${esc(ev.titulo)}</h3>\n          <p class="sm mut" style="margin:0 0 12px;line-height:1.5">${esc(ev.resumo)}</p>\n          ${meus?`<div class="mt1347-meu-trade ${meus.pl>=0?"g":"r"}">📓 <b>Você operou nessa semana:</b> ${meus.n} trade${meus.n>1?"s":""} · <b>${esc(meus.plTxt)}</b></div>`:""}\n          ${ev.curva?.length?`<div class="sm mut" style="margin-bottom:6px;letter-spacing:.05em;text-transform:uppercase">${esc(ev.refNome||"Ibovespa")} · antes e depois (semanas)</div><div class="ext1329-chartbox" style="margin-bottom:12px">${graficoEventoSvg(ev)}</div>`:""}\n          <div class="v4-tablewrap" style="overflow-x:auto;margin-bottom:12px">\n            <table class="v4-table ext1329-tbl">\n              <thead><tr><th>Ativo</th><th class="num">1 sem</th><th class="num">1 mês</th><th class="num">3 meses</th><th class="num">Pior mov.</th><th class="num">Voltou em</th></tr></thead>\n              <tbody>${linhas}</tbody>\n            </table>\n          </div>\n          <div class="mt1341-nota">\n            <label for="mt1341-nota-inp" class="sm mut" style="display:block;margin-bottom:6px"><b>MINHA ANOTAÇÃO</b> · O que eu faria diferente se acontecesse hoje?</label>\n            <textarea id="mt1341-nota-inp" data-mt-nota="${esc(ev.id)}" rows="3" placeholder="Registre sua regra de defesa, tamanho de mão ou oportunidade para eventos parecidos…">${esc(nota)}</textarea>\n          </div>\n          <div class="ext1329-acts" style="margin-top:10px">\n            <button type="button" class="btn s" data-mt-ev-png="${esc(ev.id)}">⬇ Card PNG</button>\n            <button type="button" class="btn s" data-mt-ev-tg="${esc(ev.id)}">✈ Enviar no Telegram</button>\n            ${window.DiarioHistoricoUI?`<button type="button" class="btn s" data-hist-ev="${esc(ev.id)}">🔎 Investigar: já aconteceu antes?</button>`:""}\n            <button type="button" class="btn" data-mt-modo="cenarios">Comparar com hoje →</button>\n          </div>\n        </section>`}}const filtrados=ST.evCat==="todos"?evs:evs.filter(x=>x.cat===ST.evCat);const chips=[["todos","Todos"],["crise","Crises"],["juros","Juros"],["guerra","Guerras"],["noticia","Notícias"],["eleicao","Eleições"]].map(([k,n])=>`<button type="button" class="btn s ${ST.evCat===k?"on":""}" data-mt-cat="${k}">${n}</button>`).join("");const itens=filtrados.map(ev=>{const cm=CAT_META[ev.cat]||{n:"EVENTO",cor:"#94A3B8"};const ib=ev.reacoes?.find(r=>r.k==="ibov");const sp=ev.reacoes?.find(r=>r.k==="spx");const rot=(n,r)=>!r?"":temNum(r.s4)?`${n} ${sinal(r.s4,1)} (1m)`:temNum(r.s1)?`${n} ${sinal(r.s1,1)} (1 sem)`:"";const resumeNums=[rot("IBOV",ib),rot("S&P",sp)].filter(Boolean).join(" · ")||(ib||sp?"Reação ainda em formação":"");const meus=resumoTradesPeriodo(ev.d);return`<button type="button" class="mt1341-ev" data-mt-ev="${esc(ev.id)}">\n        <span class="mt1341-dot" style="border-color:${cm.cor}"></span>\n        <div class="mt1341-ev-body">\n          <div class="mt1341-ev-top">\n            <small class="mut">${esc(fmtMesAno(ev.d))}</small>\n            <span class="mt1341-tag" style="color:${cm.cor}">${cm.n}</span>\n          </div>\n          <b>${esc(ev.titulo)}</b>\n          <p class="sm mut">${esc(ev.resumo)}</p>\n          ${resumeNums?`<small class="mt1341-nums">${esc(resumeNums)}</small>`:""}\n          ${meus?`<small class="mt1347-ev-tr ${meus.pl>=0?"g":"r"}">📓 Você operou aqui: ${meus.n} trade${meus.n>1?"s":""} (${esc(meus.plTxt)})</small>`:""}\n        </div>\n      </button>`}).join("");return`<section class="v4-card mt1341-tl-wrap">\n      <div class="ext1329-fbar" role="group" aria-label="Filtrar eventos">${chips}</div>\n      ${window.DiarioHistoricoUI?'<div style="margin:8px 0"><button type="button" class="btn s" data-hist-geral="1">🔎 Perguntar à memória histórica</button></div>':""}\n      <div class="mt1341-tl">${itens}</div>\n    </section>`}function renderJurosCenarios(D){const M=D?.maquina||{};const ciclos=M.ciclos||{};const ciclo=ciclos[ST.cicloTab]||ciclos.selic;const fasesHtml=(ciclo?.fases||[]).map(f=>{const isSel=ST.cicloSel===f.id||!ST.cicloSel&&f.atual;const cor=f.tipo==="alta"?"#EF4444":f.tipo==="corte"?"#10B981":"#94A3B8";const perfHtml=isSel&&f.perf?.length?`<div class="mt1341-perf">${f.perf.map(p=>`<span><small>${esc(p.n)}</small><b class="${corV(p.ret)}">${sinal(p.ret,1)}</b></span>`).join("")}</div>`:"";return`<button type="button" class="mt1341-fase ${isSel?"on":""}" data-mt-fase="${esc(f.id)}">\n        <div class="mt1341-fase-row">\n          <b style="color:${cor}">${f.tipo.toUpperCase()}${f.atual?" · HOJE":""}</b>\n          <small class="mut">${esc(fmtMesAno(f.de))} → ${esc(fmtMesAno(f.ate))}</small>\n          <span>${esc(f.txt)}</span>\n        </div>\n        ${perfHtml}\n      </button>`}).join("");const proxBanner=PROX_GATILHO?`<div class="mt1347-prox-banner">⏱️ <b>Próximo gatilho na agenda${PROX_GATILHO.dias===0?" (HOJE)":PROX_GATILHO.dias===1?" (amanhã)":` (em ${PROX_GATILHO.dias} dias)`}:</b> ${PROX_GATILHO.pais} ${esc(PROX_GATILHO.titulo)} · ${esc(PROX_GATILHO.dataBr)} às ${esc(PROX_GATILHO.horaBr)}</div>`:"";const ultHtml=(M.ultimaVez||[]).map(u=>{pedirProfit(u);const ehProx=PROX_GATILHO&&new RegExp(PROX_GATILHO.tag,"i").test(String(u.id||"")+" "+String(u.titulo||""));return`\n      <div class="mt1341-ult-card${ehProx?" mt1347-ult-prox":""}">\n        <div class="sm mut" style="letter-spacing:.05em;text-transform:uppercase;display:flex;justify-content:space-between;align-items:center;gap:6px">\n          <span>DA ÚLTIMA VEZ QUE… (${u.nCasos} casos)</span>\n          ${ehProx?'<span class="mt1347-prox-pill">PRÓXIMO NA AGENDA</span>':""}\n        </div>\n        <b style="display:block;margin:3px 0 2px">${esc(u.titulo)}</b>\n        <div class="sm mut" style="margin-bottom:8px;white-space:normal">${esc(u.sub)}</div>\n        <div class="v4-tablewrap" style="overflow-x:auto">\n          <table class="v4-table ext1329-tbl">\n            <thead><tr><th>Ativo</th><th class="num">1 sem</th><th class="num">1 mês</th></tr></thead>\n            <tbody>${u.linhas.map(l=>`<tr><td>${esc(String(l.ativo||"").replace(" (proxy WIN)"," (WIN)").replace(" (proxy WDO)"," (WDO)"))}</td><td class="num ${corV(l.s1)}">${sinal(l.s1,2)}</td><td class="num ${corV(l.s4)}">${sinal(l.s4,1)}</td></tr>`).join("")}</tbody>\n          </table>\n        </div>\n        ${profitHtml(u)}\n      </div>`}).join("");const compHtml=(M.hojeVsPassado||[]).map((c,i)=>{const chips=Object.values(c.depois||{}).map(x=>`<span><small>${esc(x.n)} (1m)</small><b class="${corV(x.s4)}">${sinal(x.s4,1)}</b></span>`).join("");return`<div class="mt1341-comp-row">\n        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">\n          <b><span class="mt1349-num" aria-label="Marca ${i+1} no gráfico">${i+1}</span> Semana de ${esc(fmtMesAno(c.d))} <small class="mut">(${esc(c.d)})</small></b>\n          <span class="mt1341-sim">${c.sim}% parecido${c.distPct!=null?` <small class="mut">(±${nBr(c.distPct,1)} p.p.)</small>`:""}</span>\n        </div>\n        <div class="mt1341-perf" style="margin-top:6px">${chips||'<small class="mut">Sem dados posteriores suficientes.</small>'}</div>\n      </div>`}).join("");const HVP=M.hojeVsPassado||[];const placar=[["ibov","Ibov"],["spx","S&P"],["brl","Dólar"],["ouro","Ouro"],["btc","BTC"]].map(([k,n])=>{const v=HVP.map(c=>c.depois?.[k]?.s4).filter(temNum).map(Number);if(!v.length)return"";const sub=v.filter(x=>x>0).length,cai=v.filter(x=>x<0).length;return`<span><small>${n} (1m)</small><b>${sub} ↑ · ${cai} ↓</b></span>`}).filter(Boolean).join("");const placarHtml=placar?`<div class="mt1341-placar">\n        <div class="sm mut" style="margin-bottom:6px">Placar das ${HVP.length} semanas (1 mês depois): quantas subiram ↑ e quantas caíram ↓</div>\n        <div class="mt1341-perf">${placar}</div>\n        <p class="sm mut" style="margin:8px 0 0">Amostra de ${HVP.length} casos: mostra o que já aconteceu, não é probabilidade. As linhas tracejadas 1–3 no gráfico dos Termômetros mostram onde cada semana fica.</p>\n      </div>`:"";const cenario1818=w.DiarioCenarioMacro?w.DiarioCenarioMacro.html({aoCarregar:()=>{if(ST.modo==="cenarios")repinta()}}):"";return`\n      ${cenario1818}\n      <section class="v4-card">\n        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">\n          <div>\n            <small class="ext1329-kick">CICLOS DE JUROS</small>\n            <h3 style="margin:2px 0 0">${esc(ciclo?.nome||"Selic / Fed")}</h3>\n            <small class="mut">${esc(ciclo?.statusAtual||"")}</small>\n            ${ciclo?.fonte?`<small class="mut" style="display:block">Fonte: ${esc(ciclo.fonte)}</small>`:""}\n          </div>\n          <div class="ext1329-fbar" style="margin:0">\n            <button type="button" class="btn s ${ST.cicloTab==="selic"?"on":""}" data-mt-ciclo="selic">Selic</button>\n            <button type="button" class="btn s ${ST.cicloTab==="fed"?"on":""}" data-mt-ciclo="fed">Fed</button>\n          </div>\n        </div>\n        ${ciclo?`<div class="ext1329-chartbox" style="margin-bottom:10px">${graficoCicloSvg(ciclo)}</div>`:""}\n        <div class="mt1341-fases">${fasesHtml||'<p class="mut sm">Toque em Atualizar para calcular os ciclos.</p>'}</div>\n      </section>\n      <section class="v4-card">\n        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">\n          <div>\n            <small class="ext1329-kick">HOJE × PASSADO</small>\n            <h3 style="margin:2px 0 0">3 semanas históricas mais parecidas com hoje</h3>\n            <small class="mut">Compara o percentil de cada termômetro com o de hoje (só semanas com todos eles) · semelhança = 100 − distância média em pontos de percentil · o que veio 1 mês depois</small>\n          </div>\n        </div>\n        <div class="mt1341-comp">${compHtml||'<p class="mut sm">Sem semanas comparáveis ainda.</p>'}</div>\n        ${placarHtml}\n        <div class="ext1329-acts" style="margin-top:10px">\n          <button type="button" class="btn s" data-mt-an-png="1">⬇ Card PNG</button>\n          <button type="button" class="btn s" data-mt-an-tg="1">✈ Telegram</button>\n          <button type="button" class="btn s" data-c561="analogia">🗞 Capa Revista</button>\n          <button type="button" class="btn" data-mt-aurea="1">${ICO.aurea}Pedir leitura à Áurea</button>\n        </div>\n      </section>\n      <section class="v4-card">\n        ${proxBanner}\n        <div class="mt1341-ult-grid">${ultHtml||'<p class="mut sm">Sem dados de choques macro.</p>'}</div>\n      </section>\n      ${renderBcScorecard()}`}const BC_LS_KEY="dt-bc-scorecard-v1677";const BC_JSON_URLS=["https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/bancos-centrais-scorecard.json","./dados-publicos/bancos-centrais-scorecard.json"];const BC_SCORE_META={right:{lbl:"Certo",cor:"#10b981",bg:"rgba(16,185,129,.12)",bd:"rgba(16,185,129,.42)"},partly:{lbl:"Parcial",cor:"#f59e0b",bg:"rgba(245,158,11,.12)",bd:"rgba(245,158,11,.42)"},wrong:{lbl:"Errado",cor:"#f43f5e",bg:"rgba(244,63,94,.12)",bd:"rgba(244,63,94,.42)"},pend:{lbl:"Pendente",cor:"#94a3b8",bg:"rgba(148,163,184,.10)",bd:"rgba(148,163,184,.30)"}};function normBcTxt(s){return String(s||"").trim().toLowerCase().replace(/\s+/g," ")}function pontuarBcPorCodigo(prev,real){const tPrev=Date.parse(prev?.travadoEm||"");const tReal=Date.parse(real?.divulgadoEm||"");const valido=Number.isFinite(tPrev)&&Number.isFinite(tReal)?tPrev<tReal:false;const decPrev=normBcTxt(prev?.decisao);const decReal=normBcTxt(real?.decisao);const plcPrev=String(prev?.placar||"").replace(/\s+/g,"");const plcReal=String(real?.placar||"").replace(/\s+/g,"");const decisaoScore=!decPrev||!decReal?"pend":decPrev===decReal?"right":"wrong";const placarScore=!plcPrev||!plcReal?"pend":plcPrev===plcReal?"right":"wrong";return{valido:valido,decisaoScore:decisaoScore,placarScore:placarScore}}function lerBcLocal(){try{const a=JSON.parse(localStorage.getItem(BC_LS_KEY)||"[]");return Array.isArray(a)?a:[]}catch{return[]}}function salvarBcLocal(arr){try{localStorage.setItem(BC_LS_KEY,JSON.stringify(arr.slice(0,40)))}catch{}}async function carregarBcScorecard(force=false){if(ST.bcLoad)return ST.bcDados;if(!force&&ST.bcDados)return ST.bcDados;ST.bcLoad=true;try{for(const u of BC_JSON_URLS){try{const url=force?u+(u.includes("?")?"&":"?")+"_t="+Date.now():u;const r=await fetch(url,{cache:force?"no-store":"default"});if(!r.ok)continue;const j=await r.json();if(Array.isArray(j?.reunioes)){ST.bcDados=j;return ST.bcDados}}catch{}}if(!ST.bcDados)ST.bcDados={schema:1,reunioes:[]}}finally{ST.bcLoad=false;if(ST.modo==="cenarios")repinta()}return ST.bcDados}function bcListaBanco(bc){const pub=(Array.isArray(ST.bcDados?.reunioes)?ST.bcDados.reunioes:[]).filter(r=>!r.auto);const loc=lerBcLocal();return[...loc,...pub].filter(r=>String(r?.banco||"").toUpperCase()===bc).sort((a,b)=>String(b?.dataReuniao||"").localeCompare(String(a?.dataReuniao||"")))}function pontuarTextoBc(prevTxt,realTxt){const a=normBcTxt(prevTxt);const b=normBcTxt(realTxt);if(!a||!b)return"pend";const stop=new Set(["para","com","que","uma","mais","menos","como","sobre","entre","apos","após","ante","pelo","pela","sendo","esta","está","esse","essa","isso"]);const tokens=[...new Set(a.replace(/[^a-z0-9áéíóúâêôãõç\s-]/gi," ").split(/\s+/).filter(t=>t.length>=4&&!stop.has(t)))];if(!tokens.length)return a===b?"right":"partly";const ratio=tokens.filter(t=>b.includes(t)).length/tokens.length;return ratio>=.6?"right":ratio>=.25?"partly":"wrong"}const BC_NOMES={COPOM:"Copom (BCB)",FOMC:"FOMC (Fed)",BOJ:"BoJ (Japão)",BCE:"BCE (Europa)",BOE:"BoE (Reino Unido)"};function renderBcScorecard(){if(!ST.bcDados&&!ST.bcLoad)setTimeout(()=>carregarBcScorecard(false),0);const bc=BC_NOMES[ST.bcTab]?ST.bcTab:"COPOM";const nomeBc=BC_NOMES[bc];const lista=bcListaBanco(bc);const rec=lista[0]||null;const taxaRef=ST.bcDados?.taxas_ref?.[bc]||null;let resumoHtml="";let tabelaHtml="";if(rec){const sc=rec.real?pontuarBcPorCodigo(rec.prev,rec.real):null;const argSc=rec.argScore||(rec.real?pontuarTextoBc(rec.prev?.argumentos,rec.real?.argumentos):"pend");const gatSc=rec.gatScore||(rec.real?pontuarTextoBc(rec.prev?.gatilhos,rec.real?.gatilhos||rec.real?.argumentos):"pend");const tomSc=rec.tomScore||(rec.real?pontuarTextoBc(rec.prev?.tom,rec.real?.tom):"pend");const linhas=[["Decisão",rec.prev?.decisao||"—",rec.real?.decisao||"Aguardando divulgação",sc?sc.decisaoScore:"pend","por código"],["Placar de votos",rec.prev?.placar||"—",rec.real?.placar||"Aguardando ata/comunicado",sc?sc.placarScore:"pend","por código"]];if(rec.prev?.argumentos||rec.real?.argumentos){linhas.push(["Argumentos centrais",rec.prev?.argumentos||"—",rec.real?.argumentos||"Aguardando",argSc,"texto"])}if(rec.prev?.gatilhos||rec.real?.gatilhos){linhas.push(["Gatilhos de mudança",rec.prev?.gatilhos||"—",rec.real?.gatilhos||"Aguardando",gatSc,"texto"])}if(rec.prev?.tom||rec.real?.tom){linhas.push(["Tom / Guidance",rec.prev?.tom||"—",rec.real?.tom||"Aguardando",tomSc,"texto"])}const cont={right:0,partly:0,wrong:0};linhas.forEach(l=>{if(cont[l[3]]!=null)cont[l[3]]+=1});resumoHtml=`<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0">\n        <span style="font-size:11.5px;font-weight:700">Reunião ${esc(rec.dataReuniao||"—")}</span>\n        ${sc?`<span style="font-size:10.5px;padding:2px 7px;border-radius:99px;border:1px solid ${sc.valido?"rgba(16,185,129,.4)":"rgba(244,63,94,.4)"};color:${sc.valido?"#10b981":"#f43f5e"}">${sc.valido?"✓ Travado antes da decisão":"⚠ Pós-data (não conta no histórico)"}</span>`:'<span class="mut" style="font-size:11px">Pré-reunião travada — aguardando resultado</span>'}\n        <small class="mut">${cont.right} certo(s) · ${cont.partly} parcial(is) · ${cont.wrong} errado(s)</small>\n      </div>`;tabelaHtml=`<div class="v4-tablewrap"><table class="ext1329-tbl">\n        <thead><tr><th>Ponto</th><th>O que dissemos antes</th><th>O que aconteceu</th><th>Placar</th></tr></thead>\n        <tbody>${linhas.map(([p,dito,real,k,tipo])=>{const m=BC_SCORE_META[k]||BC_SCORE_META.pend;return`<tr>\n            <td><b>${esc(p)}</b><small class="mut" style="display:block;font-size:10px">${esc(tipo)}</small></td>\n            <td class="sm">${esc(dito)}</td>\n            <td class="sm mut">${esc(real)}</td>\n            <td><span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:99px;color:${m.cor};background:${m.bg};border:1px solid ${m.bd}">${m.lbl}</span></td>\n          </tr>`}).join("")}</tbody>\n      </table></div>`}else{tabelaHtml=`<p class="sm mut" style="margin:8px 0 0">Nenhuma previsão travada ainda para <b>${esc(nomeBc)}</b>. O quadro acima já vem preenchido com o que o mercado espera. Se quiser registrar a sua aposta, toque em <b>+ Pré-reunião</b>.</p>`}const mk=w.DiarioBancosCentrais?.proxima?.(bc)||{};const formPre=ST.bcForm==="pre"?`\n      <div style="margin-top:10px;padding:12px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.25));display:grid;gap:8px">\n        <b style="font-size:12.5px">Travar pré-reunião · ${esc(nomeBc)}</b>\n        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">\n          <label class="sm">Data da reunião<input id="bc-pre-data" type="date" value="${esc(mk.data||(new Date).toISOString().slice(0,10))}"></label>\n          <label class="sm">Decisão esperada<input id="bc-pre-dec" value="${esc(mk.decisao||"")}" placeholder="ex.: manter, corte 25 bps"></label>\n          <label class="sm">Placar esperado<input id="bc-pre-plc" placeholder="ex.: 7-2 ou 9-0"></label>\n        </div>\n        <label class="sm">Argumentos centrais<input id="bc-pre-arg" value="${esc((mk.motivos||[]).join(". "))}" placeholder="Resumo curto do porquê"></label>\n        <label class="sm">Gatilhos de mudança<input id="bc-pre-gat" value="${esc((mk.gatilhos||[]).join(". "))}" placeholder="ex.: CPI > 3,8% ou IPCA serviços"></label>\n        <label class="sm">Tom esperado do comunicado<input id="bc-pre-tom" value="${esc(mk.tom||"")}" placeholder="ex.: neutro, hawkish, dovish"></label>\n        <div style="display:flex;gap:6px;flex-wrap:wrap">\n          <button type="button" class="btn s" data-bc-pre-save="1">Salvar e travar agora</button>\n          <button type="button" class="btn s" data-bc-form="">Cancelar</button>\n        </div>\n      </div>`:"";const formPos=ST.bcForm==="pos"&&rec?`\n      <div style="margin-top:10px;padding:12px;border-radius:10px;border:1px solid var(--bd,rgba(148,163,184,.25));display:grid;gap:8px">\n        <b style="font-size:12.5px">Conferir resultado oficial · ${esc(nomeBc)} (${esc(rec.dataReuniao||"")})</b>\n        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">\n          <label class="sm">Decisão real<input id="bc-pos-dec" value="${esc(rec.real?.decisao||"")}" placeholder="ex.: manter, corte 25 bps"></label>\n          <label class="sm">Placar real<input id="bc-pos-plc" value="${esc(rec.real?.placar||"")}" placeholder="ex.: 5-4"></label>\n          <label class="sm">Data/hora oficial (UTC)<input id="bc-pos-dt" type="text" value="${esc(rec.real?.divulgadoEm||(new Date).toISOString())}"></label>\n        </div>\n        <label class="sm">Resumo do comunicado / argumentos<input id="bc-pos-arg" value="${esc(rec.real?.argumentos||"")}" placeholder="O que o BC enfatizou de fato"></label>\n        <label class="sm">Tom / Guidance real<input id="bc-pos-tom" value="${esc(rec.real?.tom||"")}" placeholder="ex.: manteve porta aberta para alta"></label>\n        <div style="display:flex;gap:6px;flex-wrap:wrap">\n          <button type="button" class="btn s" data-bc-pos-save="1">Pontuar por código</button>\n          <button type="button" class="btn s" data-bc-form="">Cancelar</button>\n        </div>\n      </div>`:"";const tabsBc=[["COPOM","Copom"],["FOMC","FOMC"],["BOJ","BoJ"],["BCE","BCE"],["BOE","BoE"]].map(([id,lbl])=>`<button type="button" class="btn s ${bc===id?"on":""}" data-bc-tab="${id}" style="${bc===id?"background:var(--gf-ac);color:var(--gf-ac-ink);-webkit-text-fill-color:var(--gf-ac-ink);border-color:var(--gf-ac);font-weight:700":"color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))"}">${lbl}</button>`).join("");return`${w.DiarioBancosCentrais?.html?.()||""}\n      <details class="v4-card" style="padding:16px"${ST.bcForm||rec?" open":""}><summary style="min-height:40px;display:flex;align-items:center;font-weight:700;cursor:pointer">Registrar a minha própria previsão</summary>\n      <section>\n        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px">\n          <div>\n            <small class="ext1329-kick">A SUA PREVISÃO CONTRA A DECISÃO</small>\n            <h3 style="margin:2px 0 3px;font-size:15.5px">${esc(nomeBc)}</h3>\n            <small class="mut">Decisão e placar são pontuados por código; argumentos, gatilhos e tom por palavras-chave oficiais.${taxaRef?` · Taxa ref.: <b>${esc(taxaRef.taxa)}</b> (${esc(taxaRef.data||"")})`:""}</small>\n          </div>\n          <div style="display:flex;flex-wrap:wrap;gap:6px">${tabsBc}</div>\n        </div>\n        ${resumoHtml}\n        ${tabelaHtml}\n        ${formPre}\n        ${formPos}\n        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">\n          <button type="button" class="btn s" data-bc-form="pre" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45));font-weight:600">+ Pré-reunião</button>\n          ${rec?'<button type="button" class="btn s" data-bc-form="pos" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))">Conferir resultado</button>':""}\n          ${rec?`<button type="button" class="btn s" data-bc-png="1" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))">${ICO.baixar}Baixar card</button><button type="button" class="btn s" data-bc-tg="1" style="color:var(--fg,#1e293b);border-color:var(--bd,rgba(100,116,139,.45))">${ICO.enviar}Telegram</button>`:""}\n          ${rec&&rec.local?`<button type="button" class="btn s" data-bc-del="${esc(rec.id)}">Remover</button>`:""}\n        </div>\n      </section></details>`}function gerarCardBcScorecardPng(bc,rec){const W=1080,H=1350;const cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,"#0b1020");g.addColorStop(1,"#131d33");c.fillStyle=g;c.fillRect(0,0,W,H);const sc=rec.real?pontuarBcPorCodigo(rec.prev,rec.real):null;c.fillStyle="#c9a66b";c.font="700 22px ui-monospace,monospace";c.fillText(`DIÁRIO DE TRADER · ${bc} · PLACAR AUDITÁVEL`,64,86);c.fillStyle="#f8fafc";c.font="800 46px system-ui,sans-serif";c.fillText(`${bc==="FOMC"?"FOMC (Fed)":"Copom (BCB)"} · ${rec.dataReuniao||""}`,64,150);c.fillStyle="#94a3b8";c.font="600 22px system-ui,sans-serif";c.fillText(sc?sc.valido?"✓ Pré-reunião travada antes da decisão":"⚠ Registro pós-data":"Pré-reunião travada — aguardando decisão",64,194);const rows=[["Decisão",rec.prev?.decisao||"—",rec.real?.decisao||"Aguardando",sc?sc.decisaoScore:"pend"],["Placar",rec.prev?.placar||"—",rec.real?.placar||"Aguardando",sc?sc.placarScore:"pend"],["Argumentos",rec.prev?.argumentos||"—",rec.real?.argumentos||"Aguardando",rec.argScore||"pend"],["Tom",rec.prev?.tom||"—",rec.real?.tom||"Aguardando",rec.tomScore||"pend"]];let y=250;rows.forEach(([pt,dito,real,sk])=>{const m=BC_SCORE_META[sk]||BC_SCORE_META.pend;c.fillStyle="rgba(22,32,51,.92)";c.fillRect(64,y,W-128,210);c.strokeStyle=m.bd;c.lineWidth=2;c.strokeRect(64,y,W-128,210);c.fillStyle="#c9a66b";c.font="700 22px ui-monospace,monospace";c.fillText(pt.toUpperCase(),94,y+42);c.fillStyle=m.cor;c.font="700 22px ui-monospace,monospace";c.textAlign="right";c.fillText(m.lbl.toUpperCase(),W-94,y+42);c.textAlign="left";c.fillStyle="#cbd5e1";c.font="600 21px system-ui,sans-serif";c.fillText(`Previsto: ${String(dito).slice(0,62)}`,94,y+102);c.fillStyle="#f8fafc";c.font="600 21px system-ui,sans-serif";c.fillText(`Realizado: ${String(real).slice(0,62)}`,94,y+150);y+=238});c.fillStyle="#64748b";c.font="500 19px ui-monospace,monospace";c.fillText("Decisão e placar pontuados por código · Zero Supabase",64,H-56);return cv.toDataURL("image/png")}const SYNC="https://diario-sync.lucianosilva43567.workers.dev";const PROFIT_TTL=6*36e5;const brtData=tsSeg=>new Date(tsSeg*1e3-3*36e5).toISOString().slice(0,10);const dtBr=iso=>iso?iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(0,4):"";async function velasProfit(nomes,desdeSeg,sig){try{if(typeof tok==="function")await tok()}catch{}const at=typeof SESS!=="undefined"&&SESS?SESS.at:null;if(!at)return{semConta:true};for(const nome of nomes){const q=new URLSearchParams({ticker:nome,from:String(Math.floor(desdeSeg)),limit:"1000",offset:"0"});const r=await fetch(SYNC+"/v1/profit-candles?"+q,{headers:{Authorization:"Bearer "+at,Accept:"application/json"},credentials:"omit",cache:"no-store",signal:sig});if(!r.ok)continue;const j=await r.json().catch(()=>({}));const L=(Array.isArray(j.candles)?j.candles:[]).map(x=>({t:+x.t,o:+x.o,c:+x.c})).filter(x=>x.t>0&&x.c>0);if(L.length>=5)return{velas:L,nome:nome}}return{velas:[]}}async function reacaoProfit(raiz,data,sig){const d0=Date.parse(data+"T00:00:00-03:00")/1e3;const a=await velasProfit([raiz+"FUT",raiz],d0-4*86400,sig);if(a.semConta)return{semConta:true};const dias={};for(const v of a.velas||[])(dias[brtData(v.t)]=dias[brtData(v.t)]||[]).push(v);const doDia=dias[data];if(!doDia?.length)return null;const antes=Object.keys(dias).filter(k=>k<data).sort().pop();const base=antes?dias[antes][dias[antes].length-1].c:doDia[0].o;const baseRot=antes?"fechamento de "+dtBr(antes):"abertura do dia";const out={raiz:raiz,base:base,baseRot:baseRot,d0:doDia[doDia.length-1].c,fonte:a.nome};const b=await velasProfit([a.nome],d0+7*86400,sig).catch(()=>null);const dSem=(b?.velas||[]).length?brtData(b.velas[0].t):null;if(dSem){const doSem=b.velas.filter(v=>brtData(v.t)===dSem);out.sem=doSem[doSem.length-1].c;out.semData=dSem}return out}function pedirProfit(u){const data=u?.ultimaData;if(!data||ST.profit[u.id])return;const k="mt1349-profit-"+u.id+"-"+data;try{const c=JSON.parse(localStorage.getItem(k)||"null");if(c&&Date.now()-c.em<PROFIT_TTL){ST.profit[u.id]=c;return}}catch{}ST.profit[u.id]={status:"carregando",data:data};const ac=new AbortController;const tm=setTimeout(()=>ac.abort(),2e4);Promise.all([reacaoProfit("WIN",data,ac.signal),reacaoProfit("WDO",data,ac.signal)]).then(([win,wdo])=>{const semConta=win?.semConta||wdo?.semConta;const r={status:semConta?"semConta":win||wdo?"ok":"vazio",data:data,win:win?.semConta?null:win,wdo:wdo?.semConta?null:wdo,em:Date.now()};ST.profit[u.id]=r;if(r.status!=="semConta"){try{localStorage.setItem(k,JSON.stringify(r))}catch{}}}).catch(()=>{ST.profit[u.id]={status:"erro",data:data}}).finally(()=>{clearTimeout(tm);if(ST.modo==="cenarios")repinta()})}function profitHtml(u){const P=ST.profit[u.id];if(!u?.ultimaData||!P)return"";const cab=`<div class="sm mut" style="margin:10px 0 6px">Seu WIN/WDO real no caso mais recente (${esc(dtBr(u.ultimaData))}) · Profit 1 min</div>`;if(P.status==="carregando")return cab+'<p class="sm mut" style="margin:0">Buscando no histórico da ponte do Profit…</p>';if(P.status==="semConta")return cab+'<p class="sm mut" style="margin:0">Entre na conta para ver o WIN/WDO gravado pela sua ponte do Profit.</p>';if(P.status!=="ok")return cab+'<p class="sm mut" style="margin:0">A ponte do Profit não gravou WIN/WDO nesse dia. Os números acima usam Ibovespa e dólar à vista como referência.</p>';const linha=(x,n,dec)=>{if(!x)return`<tr><td>${n}</td><td class="num mut">—</td><td class="num mut">—</td></tr>`;const pct=v=>(v/x.base-1)*100;const pts=v=>{const d=v-x.base;return(d>0?"+":d<0?"−":"")+Math.abs(d).toLocaleString("pt-BR",{minimumFractionDigits:dec,maximumFractionDigits:dec})+" pts"};const cel=v=>temNum(v)?`<td class="num ${corV(pct(v))}">${pts(v)} <small>(${sinal(pct(v),2)})</small></td>`:'<td class="num mut">—</td>';return`<tr><td>${n} <small class="mut">desde o ${esc(x.baseRot)}</small></td>${cel(x.d0)}${cel(x.sem)}</tr>`};return cab+`<div class="v4-tablewrap" style="overflow-x:auto"><table class="v4-table ext1329-tbl">\n      <thead><tr><th>Contrato</th><th class="num">No dia</th><th class="num">1 sem</th></tr></thead>\n      <tbody>${linha(P.win,"WIN",0)}${linha(P.wdo,"WDO",1)}</tbody></table></div>\n      <p class="sm mut" style="margin:6px 0 0">1 caso real seu, não é média.</p>`}const REGRAS_HOJE=[{id:"payroll_fraco",nome:"Payroll dos EUA",p:"US",re:/non ?farm payrolls?|payroll|folha de pagamento n[ãa]o agr[íi]cola/i,nao:/productivity|produtividade|private|privad|adp/i},{id:"cpi_quente",nome:"CPI dos EUA",p:"US",re:/^(cpi|infla[çc][ãa]o ao consumidor \(cpi\)( mensal| anual)?)$/i,nao:/cleveland|n[úu]cleo|core/i},{id:"copom_hawk",nome:"Decisão do Copom",p:"BR",re:/decis[ãa]o de juros|copom|taxa selic/i,nao:null}];const LS_HOJE_FECHOU="mt1349-hoje-fechado";let agendaHoje=null,agendaCarregando=false;const hojeBrt=()=>new Date(Date.now()-3*36e5).toISOString().slice(0,10);async function carregarAgendaHoje(){if(agendaCarregando)return;agendaCarregando=true;try{const j=w.DiarioPublico?.get?await w.DiarioPublico.get("/v1/agenda?semana=0",{ttl:15*6e4}):await fetch(API+"/v1/agenda?semana=0",{credentials:"omit",signal:AbortSignal.timeout(15e3)}).then(r=>r.ok?r.json():null);const hoje=hojeBrt();const evs=Array.isArray(j?.eventos)?j.eventos:[];const achados=[];for(const R of REGRAS_HOJE){const e=evs.find(x=>x?.p===R.p&&String(x?.em||"")&&new Date(Date.parse(x.em)-3*36e5).toISOString().slice(0,10)===hoje&&(R.re.test(String(x.t||""))||R.re.test(String(x.orig||"")))&&!(R.nao&&(R.nao.test(String(x.t||""))||R.nao.test(String(x.orig||"")))));if(e)achados.push({...R,em:e.em})}agendaHoje={dia:hoje,achados:achados};if(achados.length&&!ST.dados)await carregar(false)}catch{agendaHoje={dia:hojeBrt(),achados:[]}}finally{agendaCarregando=false;montarAvisoHoje()}}function montarAvisoHoje(){const app=d.querySelector("#app:not(.v503-fantasma)");const ex=d.getElementById("mt1349-hoje");const t=typeof tab!=="undefined"?tab:"";if(!app||t!=="inicio"||w.DIARIO_DEMO){ex?.remove();return}if(!agendaHoje||agendaHoje.dia!==hojeBrt()){ex?.remove();void carregarAgendaHoje();return}const ult=ST.dados?.maquina?.ultimaVez||[];const itens=agendaHoje.achados.map(a=>({a:a,u:ult.find(u=>u.id===a.id)})).filter(x=>x.u);let fechado="";try{fechado=localStorage.getItem(LS_HOJE_FECHOU)||""}catch{}if(!itens.length||fechado===agendaHoje.dia){ex?.remove();return}const key=agendaHoje.dia+"|"+itens.map(x=>x.a.id).join(",");const el=ex||d.createElement("section");if(el.getAttribute("data-k")!==key){el.id="mt1349-hoje";el.className="v4-card mt1349-hoje";el.setAttribute("aria-label","Dado econômico importante hoje");el.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">\n          <div style="min-width:0"><small class="ext1329-kick">HOJE · MÁQUINA DO TEMPO</small>\n          <h3 style="margin:2px 0 0">${itens.map(x=>esc(x.a.nome)+" às "+new Date(Date.parse(x.a.em)).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"})).join(" · ")}</h3></div>\n          <button type="button" class="btn s" data-mt-hoje-fechar="1" aria-label="Dispensar aviso de hoje">${ico('<path d="M6 6l12 12M18 6L6 18"/>').replace("margin-right:6px","margin:0")}</button>\n        </div>\n        ${itens.map(({u:u})=>`<div style="margin-top:10px"><div class="sm mut" style="white-space:normal">Se repetir o padrão “${esc(u.titulo)}”: média de ${u.nCasos} casos anteriores (não é probabilidade)</div>\n          <div class="mt1341-perf" style="margin-top:6px">${u.linhas.map(l=>`<span><small>${esc(String(l.ativo||"").replace(/ \(proxy (WIN|WDO)\)/,""))} 1 sem</small><b class="${corV(l.s1)}">${sinal(l.s1,2)}</b></span>`).join("")}</div></div>`).join("")}\n        <div class="ext1329-acts" style="margin-top:10px"><button type="button" class="btn s" data-navroute="mercado:ext" data-mt-hoje-ir="1">Ver na Máquina do Tempo</button></div>`;el.setAttribute("data-k",key)}if(el.parentNode!==app){const liq=d.getElementById("liq-sys-banner");if(liq&&liq.parentNode===app)liq.after(el);else app.prepend(el)}}if(w.TraderUI?.onRender)w.TraderUI.onRender("mt1349-hoje",montarAvisoHoje);setTimeout(montarAvisoHoje,600);d.addEventListener("diario:render",montarAvisoHoje);d.addEventListener("click",ev=>{if(ev.target?.closest?.("[data-mt-hoje-ir]")){ST.modo="cenarios";ST.evSel="";return}if(ev.target?.closest?.("[data-mt-hoje-fechar]")){try{localStorage.setItem(LS_HOJE_FECHOU,hojeBrt())}catch{}d.getElementById("mt1349-hoje")?.remove()}},true);const PRESETS_SETORIAIS=Object.freeze({educacao:{n:"Educação",tks:"CSED3, VTRU3, YDUQ3, COGN3"},mineracao:{n:"Mineração & Siderurgia",tks:"VALE3, CSNA3, GGBR4, USIM5"},petroleo:{n:"Petróleo & Gás",tks:"PETR4, PRIO3, RECV3, BRAV3"},bancos:{n:"Bancos",tks:"ITUB4, BBAS3, BBDC4, SANB11"},varejo:{n:"Varejo & Consumo",tks:"LREN3, RADL3, ABEV3, MGLU3"},eletricas:{n:"Elétricas",tks:"AXIA3, EGIE3, EQTL3, TAEE11"}});const CORES_SET=["#22C55E","#38BDF8","#F97316","#A78BFA","#F43F5E","#EAB308"];const RAW_BASE_V1554="https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/";async function fetchPublicJsonV1554(relPath,timeoutMs=14e3){for(const url of[RAW_BASE_V1554+relPath,relPath]){try{const r=await fetch(url,{credentials:"omit",signal:AbortSignal.timeout(timeoutMs)});if(r.ok)return await r.json()}catch{}}return null}async function carregarMarcosV1552(forcar=false){if(ST.marcosDados&&!forcar||ST.marcosLoad)return;ST.marcosLoad=true;ST.marcosErro="";if(forcar)repinta();try{const j=await fetchPublicJsonV1554("dados-publicos/marcos-historicos.json",14e3);if(j&&Array.isArray(j.itens))ST.marcosDados=j;else ST.marcosErro="Não foi possível carregar os Marcos Históricos agora."}catch{ST.marcosErro="Erro de rede ao carregar Marcos Históricos."}finally{ST.marcosLoad=false;if(ST.modo==="marcos")repinta()}}async function carregarValuationCrisesV1579(forcar=false){if(ST.vcDados&&!forcar||ST.vcLoad)return;ST.vcLoad=true;ST.vcErro="";if(forcar)repinta();try{const j=await fetchPublicJsonV1554("dados-publicos/valuation-crises-b3.json",14e3);if(j&&j.base_atual)ST.vcDados=j;else ST.vcErro="Não foi possível carregar o Estudo Vivo P/L agora."}catch{ST.vcErro="Erro de rede ao carregar o Estudo Vivo P/L."}finally{ST.vcLoad=false;if(ST.modo==="valuation_crises")repinta()}}function calcValuationLiveV1579(vc){if(!vc||!vc.base_atual)return null;const b=vc.base_atual;const pfIbov=Number(ST.profit?.IBOV?.px||ST.profit?.["IBOV.SA"]?.px||0);const ibov=pfIbov>5e4?pfIbov:b.ibov;const factor=ibov/b.ibov;const plCheio=b.pl_cheio_1y*factor;const plEx=b.pl_ex_comm_mid*factor;const ey=100/Math.max(.1,plCheio);const MU=window.DiarioDados?.macro,ntnb=MU?.valor?.("ntnb")??b.ntnb_real;const erp=ey-ntnb;const topo=Math.max(vc.topo_historico?.ibov||209067,ibov);const dd=(ibov-topo)/topo*100;return{ibov:ibov,selic:MU?.valor?.("selic")??b.selic,ntnb:ntnb,plCheio:plCheio,plEx:plEx,ey:ey,erp:erp,dd:dd}}function renderValuationCrisesV1579(){if(!ST.vcDados){if(!ST.vcErro)void carregarValuationCrisesV1579(false);return`<div class="v4-card" style="padding:18px;margin-top:12px">\n        <p class="mut">${ST.vcLoad?"Carregando Estudo Vivo de Valuation & Crises B3…":esc(ST.vcErro||"Preparando Estudo Vivo P/L…")}</p>\n        ${ST.vcErro?'<button type="button" class="btn s" data-vc-retry="1">Tentar novamente</button>':""}\n      </div>`}const vc=ST.vcDados;const lv=calcValuationLiveV1579(vc);const pontos=vc.serie_historica_pontos||[];const marcos=vc.marcos_evolutivos||[];const corr=vc.correlacoes_historicas||[];const crises=vc.crises||[];return`\n      <div class="v4-card" style="padding:12px 10px;margin-top:10px;min-width:0;overflow:hidden">\n        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">\n          <div style="min-width:0">\n            <small class="ext1329-kick">ESTUDO VIVO · VALUATION & CRISES B3 (1994–2026+)</small>\n            <h3 style="margin:2px 0;font-size:16px">P/L Cheio vs. Ex-Commodities ao Longo das Crises</h3>\n            <small class="mut">${pontos.length} ponto(s) diário(s) gravado(s) · ${marcos.length} marco(s) evolutivo(s) · Atualiza todo dia às 19h15 BRT</small>\n          </div>\n          <div style="display:flex;gap:6px;flex-wrap:wrap">\n            <button type="button" class="btn s" data-vc-png="1">🖼 Gerar Card PNG</button>\n            <button type="button" class="btn s on" data-vc-tg="1">✈ Enviar Telegram</button>\n          </div>\n        </div>\n\n        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px">\n          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">\n            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">IBOV AO VIVO</small>\n            <div style="font-size:17px;font-weight:700;color:var(--gf-amb-tx,#F59E0B);margin:2px 0">${nBr(lv.ibov,0)}</div>\n            <small class="r" style="font-size:11px">${nBr(lv.dd,1)}% do topo</small>\n          </div>\n          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">\n            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">P/L CHEIO (1Y)</small>\n            <div style="font-size:17px;font-weight:700;color:#38BDF8;margin:2px 0">${nBr(lv.plCheio,2)}x</div>\n            <small class="mut" style="font-size:11px">Selic ${nBr(lv.selic,2)}%</small>\n          </div>\n          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">\n            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">P/L EX-COMM</small>\n            <div style="font-size:17px;font-weight:700;color:#22C55E;margin:2px 0">${nBr(lv.plEx,2)}x</div>\n            <small class="mut" style="font-size:11px">Piso: 8,2x–8,8x</small>\n          </div>\n          <div class="v4-card" style="padding:10px;margin:0;min-width:0;background:rgba(255,255,255,0.03)">\n            <small class="mut" style="display:block;font-size:10px;letter-spacing:.3px">EY · ERP</small>\n            <div style="font-size:17px;font-weight:700;color:#22C55E;margin:2px 0">${nBr(lv.ey,2)}%</div>\n            <small class="g" style="font-size:11px">+${nBr(lv.erp,2)} p.p. NTN-B</small>\n          </div>\n        </div>\n\n        ${corr.length?`<div style="display:grid;grid-template-columns:1fr;gap:6px;margin-bottom:12px">\n          ${corr.map(c=>`<div style="display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.025)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px"><b>${esc(c.label)}</b><span style="color:var(--gf-amb-tx,#F59E0B);font-weight:700;white-space:nowrap">${esc(c.afinidade_pct)}% correlação</span></div><small class="mut" style="font-size:11px;line-height:1.3">${esc(c.motivo)}</small></div>`).join("")}\n        </div>`:""}\n\n        <div class="v4-tablewrap" style="overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%">\n          <table class="ext1329-tbl" style="min-width:430px;width:100%">\n            <thead>\n              <tr>\n                <th>Episódio / Fundo</th>\n                <th class="num">Selic</th>\n                <th class="num">P/L Cheio</th>\n                <th class="num">Ex-Comm</th>\n                <th>Pós-12m</th>\n              </tr>\n            </thead>\n            <tbody>\n              <tr style="background:rgba(245,158,11,0.12)">\n                <td><b style="color:var(--gf-amb-tx,#F59E0B)">HOJE (Ao Vivo)</b><small class="mut" style="display:block;font-size:11px">Base evolutiva 15/12/2026</small></td>\n                <td class="num">${nBr(lv.selic,2)}%</td>\n                <td class="num"><b>${nBr(lv.plCheio,2)}x</b></td>\n                <td class="num"><b style="color:#22C55E">${nBr(lv.plEx,2)}x</b></td>\n                <td class="mut">Em acompanhamento</td>\n              </tr>\n              ${crises.slice().reverse().map(c=>`<tr>\n                <td><b>${esc(c.label)}</b><small class="mut" style="display:block;font-size:11px">${esc(c.sell_side||"")}</small></td>\n                <td class="num">${nBr(c.selic,2)}%</td>\n                <td class="num">${nBr(c.pl_cheio,1)}x</td>\n                <td class="num">${nBr(c.pl_ex,1)}x</td>\n                <td class="g"><b>${esc(c.pos_12m)}</b></td>\n              </tr>`).join("")}\n            </tbody>\n          </table>\n        </div>\n      </div>`}function gerarCardValuationCrisesPng(vc,lv){const cv=d.createElement("canvas");cv.width=1080;cv.height=1080;const ctx=cv.getContext("2d");ctx.fillStyle="#070A10";ctx.fillRect(0,0,1080,1080);ctx.fillStyle="#F59E0B";ctx.font="bold 24px Inter, sans-serif";ctx.fillText("DIÁRIO DE TRADER · ESTUDO VIVO DE VALUATION B3",56,72);ctx.fillStyle="#F8FAFC";ctx.font="bold 40px Inter, sans-serif";ctx.fillText("P/L Ibovespa: Hoje × Piores Crises (1994–2026)",56,124);ctx.fillStyle="#94A3B8";ctx.font="22px Inter, sans-serif";ctx.fillText(`Atualizado em ${(new Date).toLocaleDateString("pt-BR")} · ${(vc.serie_historica_pontos||[]).length} pontos gravados · ${(vc.marcos_evolutivos||[]).length} marcos`,56,162);const kpis=[["IBOV AO VIVO",nBr(lv.ibov,0),`${nBr(lv.dd,1)}% do topo`,"#F59E0B"],["P/L CHEIO (1Y)",`${nBr(lv.plCheio,2)}x`,`Selic ${nBr(lv.selic,2)}%`,"#38BDF8"],["P/L EX-COMM.",`${nBr(lv.plEx,2)}x`,"Piso década: 8,2x–8,8x","#22C55E"],["EARNINGS YIELD",`${nBr(lv.ey,2)}%`,`ERP +${nBr(lv.erp,2)} p.p. s/ NTN-B`,"#22C55E"]];kpis.forEach(([t,v,s,cor],i)=>{const x=56+i*244;ctx.fillStyle="#0F1520";ctx.fillRect(x,196,228,134);ctx.strokeStyle="#1E293B";ctx.strokeRect(x,196,228,134);ctx.fillStyle="#94A3B8";ctx.font="bold 17px Inter, sans-serif";ctx.fillText(t,x+16,228);ctx.fillStyle=cor;ctx.font="bold 36px Inter, sans-serif";ctx.fillText(v,x+16,276);ctx.fillStyle="#CBD5E1";ctx.font="16px Inter, sans-serif";ctx.fillText(s,x+16,308)});const itens=[...(vc.crises||[]).filter(c=>c.era==="pos2003"),{label:"HOJE",pl_cheio:lv.plCheio,pl_ex:lv.plEx,hoje:true}];const gx=56,gy=376,gw=968,gh=430;ctx.fillStyle="#0B1019";ctx.fillRect(gx,gy,gw,gh);ctx.strokeStyle="#1E293B";ctx.strokeRect(gx,gy,gw,gh);ctx.fillStyle="#E2E8F0";ctx.font="bold 20px Inter, sans-serif";ctx.fillText("Múltiplo P/L Projetado (Pós-2003 Comparáveis): Cheio (Azul) × Ex-Commodities (Verde/Âmbar)",gx+20,gy+36);const step=(gw-60)/itens.length;const baseLine=gy+gh-64;const scaleY=v=>Math.min(14,Math.max(0,v))*21;itens.forEach((it,idx)=>{const cx=gx+38+idx*step;const h1=scaleY(it.pl_cheio);const h2=scaleY(it.pl_ex);ctx.fillStyle=it.hoje?"#EF4444":"#2563EB";ctx.fillRect(cx,baseLine-h1,24,h1);ctx.fillStyle=it.hoje?"#F59E0B":"#10B981";ctx.fillRect(cx+28,baseLine-h2,24,h2);ctx.fillStyle=it.hoje?"#F59E0B":"#CBD5E1";ctx.font="bold 14px Inter, sans-serif";ctx.fillText(nBr(it.pl_ex,1)+"x",cx+10,baseLine-Math.max(h1,h2)-8);ctx.fillStyle=it.hoje?"#F8FAFC":"#94A3B8";ctx.font="13px Inter, sans-serif";ctx.fillText(String(it.label||"").slice(0,10),cx-2,baseLine+22)});ctx.fillStyle="#0F1520";ctx.fillRect(56,836,968,176);ctx.strokeStyle="#1E293B";ctx.strokeRect(56,836,968,176);ctx.fillStyle="#38BDF8";ctx.font="bold 22px Inter, sans-serif";ctx.fillText("CORRELAÇÕES HISTÓRICAS MAIS PRÓXIMAS",78,876);(vc.correlacoes_historicas||[]).slice(0,3).forEach((c,i)=>{ctx.fillStyle="#E2E8F0";ctx.font="20px Inter, sans-serif";ctx.fillText(`• ${c.label}: ${c.afinidade_pct}% de afinidade (${c.motivo})`,78,916+i*32)});return cv.toDataURL("image/png")}async function carregarCvmSetorialV1552(forcar=false){if(ST.cvmDados&&!forcar||ST.cvmLoad)return;ST.cvmLoad=true;ST.cvmErro="";if(forcar)repinta();try{const j=await fetchPublicJsonV1554("dados-publicos/cvm-historico.json",18e3);if(j&&j.empresas)ST.cvmDados=j;else ST.cvmErro="Não foi possível carregar a base CVM agora."}catch{ST.cvmErro="Erro de rede ao carregar a base CVM."}finally{ST.cvmLoad=false;if(ST.modo==="setorial")repinta()}}function graficoRazao20aSvg(obj){const S=Array.isArray(obj?.serie)?obj.serie:[];if(S.length<6)return"";const W=760,H=250,pL=54,pR=24,pT=20,pB=34;const vals=S.map(x=>x[1]);const minV=Math.min(...vals,obj.media||vals[0])*.94;const maxV=Math.max(...vals,obj.media||vals[0])*1.04;const span=Math.max(1e-6,maxV-minV);const xOf=i=>pL+i/Math.max(1,S.length-1)*(W-pL-pR);const yOf=v=>pT+(1-(v-minV)/span)*(H-pT-pB);const pts=S.map((x,i)=>`${xOf(i).toFixed(1)},${yOf(x[1]).toFixed(1)}`).join(" ");const yMed=yOf(obj.media);const yAtu=yOf(obj.atual);const anos=[];for(let i=0;i<S.length;i+=Math.max(1,Math.floor(S.length/6))){anos.push(`<text x="${xOf(i).toFixed(1)}" y="${H-10}" fill="#94A3B8" font-size="11" text-anchor="middle">${esc(String(S[i][0]).slice(0,4))}</text>`)}const fmtR=v=>v<.1?Number(v).toFixed(4):v<10?Number(v).toFixed(2):Math.round(v).toLocaleString("pt-BR");return`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv2,11 18 32)/1);border-radius:10px">\n      <line x1="${pL}" y1="${yMed.toFixed(1)}" x2="${W-pR}" y2="${yMed.toFixed(1)}" stroke="#94A3B8" stroke-dasharray="5 5" stroke-width="1.3"/>\n      <text x="${W-pR-4}" y="${(yMed-5).toFixed(1)}" fill="#94A3B8" font-size="11" text-anchor="end">Média 20a: ${fmtR(obj.media)}</text>\n      <line x1="${pL}" y1="${yAtu.toFixed(1)}" x2="${W-pR}" y2="${yAtu.toFixed(1)}" stroke="#F472B6" stroke-width="1.4" opacity="0.85"/>\n      <polyline fill="none" stroke="#38BDF8" stroke-width="2" points="${pts}"/>\n      <circle cx="${xOf(S.length-1).toFixed(1)}" cy="${yAtu.toFixed(1)}" r="4.2" fill="#F472B6"/>\n      <text x="${pL-6}" y="${pT+6}" fill="#94A3B8" font-size="10" text-anchor="end">${fmtR(maxV)}</text>\n      <text x="${pL-6}" y="${H-pB}" fill="#94A3B8" font-size="10" text-anchor="end">${fmtR(minV)}</text>\n      ${anos.join("")}\n    </svg>`}function precoVivoQualquerFonte(it){if(!it)return null;const raw=String(it.ticker||it.id||it.simbolo||"").toUpperCase().replace(/\.SA$/,"");const aliasMap={FEF2:["TIO=F","SGX:FEF2!","FEF2!","FEF"],"FEF2!":["TIO=F","SGX:FEF2!","FEF2!","FEF"],"SGX:FEF2!":["TIO=F","SGX:FEF2!","FEF2!","FEF"],DXY:["DX-Y.NYB","TVC:DXY","DXY"],USDBRL:["BRL=X","USD/BRL","USDBRL"],IBOV:["^BVSP","IBOV","BVSP","IBOVESPA"],SPX:["^GSPC","SPX"],NDX:["^NDX","^IXIC","NDX"],WTI:["CL=F","WTI"],BRENT:["BZ=F","BRENT"],OURO:["GC=F","GOLD","OURO"],GOLD:["GC=F","GOLD","OURO"],BTC:["BTC-USD","BTCUSDT","BTC"],ETH:["ETH-USD","ETHUSDT","ETH"]};const chaves=aliasMap[raw]||[raw];for(const k of chaves){try{const pf=ST.profit?.[k]||w.TRM?.profitDe?.(k);if(pf&&Number(pf.px||pf.ult)>0)return{px:Number(pf.px||pf.ult),fonte:"Profit"}}catch{}try{const b=w.bncQ?.(k.replace(/-USD$|USDT$/,""));if(b&&Number(b.px)>0)return{px:Number(b.px),fonte:"Binance"}}catch{}try{const fh=w.useFinnhubTicker?.get?.(k);if(fh&&Number(fh.px)>0)return{px:Number(fh.px),fonte:"Finnhub"}}catch{}try{const itk=w.DiarioItickVivo?.get?.(k);if(itk&&Number(itk.px)>0)return{px:Number(itk.px),fonte:itk.fonte||"iTick"}}catch{}try{const md=w.DiarioMarketData?.get?.(k);if(md&&Number(md.px)>0)return{px:Number(md.px),fonte:md.fonte||"TradingView"}}catch{}try{const tv=w.tapeVivo?.(k);if(tv&&Number(tv.px)>0)return{px:Number(tv.px),fonte:tv.fonte||"Ao vivo"}}catch{}}return null}function marcosListaAtiva(M){if(!M)return[];const base=ST.marcosAjuste==="nominal"&&Array.isArray(M.itens_nominal)&&M.itens_nominal.length?M.itens_nominal:Array.isArray(M.itens)?M.itens:[];return base.map(it=>{const q=w.DiarioMarcosVivo?.preco?.(it);return q?{...w.DiarioMarcosVivo.comPreco(it,q.px),_d1:q.d1,_vivoFonte:q.fonte}:it})}function gerarCardMarcosPng(M){const lista=marcosListaAtiva(M);const destAll=lista.filter(x=>x.destaque);const modoLbl=ST.marcosAjuste==="nominal"?"Gráfico não descontado (nominal)":"Gráfico descontado (proventos)";const W=1600,H=900;const cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#090D16");bg.addColorStop(1,"#111827");c.fillStyle=bg;c.fillRect(0,0,W,H);c.fillStyle="#38BDF8";c.font="700 22px ui-monospace,monospace";c.fillText("DIÁRIO DE TRADER · RADAR DE MARCOS HISTÓRICOS (20 ANOS)",64,72);c.fillStyle="#F8FAFC";c.font="800 44px system-ui,sans-serif";c.fillText("Ativos em nível não visto há anos",64,130);c.fillStyle="#94A3B8";c.font="500 22px system-ui,sans-serif";c.fillText(`${lista.length} ativos monitorados · ${destAll.length} em mínima ou máxima de ≥ 18 meses · ${modoLbl}`,64,168);const dest=destAll.slice(0,6);let y=212;for(const x of dest){c.fillStyle="#111827";c.fillRect(64,y,W-128,76);c.strokeStyle=x.tipo_marco==="minima"?"rgba(248,113,113,0.45)":"rgba(52,211,153,0.45)";c.lineWidth=2;c.strokeRect(64,y,W-128,76);c.fillStyle="#F8FAFC";c.font="800 24px system-ui,sans-serif";c.fillText(x.n,88,y+34,490);c.fillStyle="#94A3B8";c.font="500 17px system-ui,sans-serif";const sub=x.b3?.length?`${x.grp} · Impacto B3: ${x.b3.slice(0,4).join(", ")}`:x.grp;c.fillText(sub,88,y+60,490);c.fillStyle=x.tipo_marco==="minima"?"#F87171":"#34D399";c.font="700 21px system-ui,sans-serif";c.fillText(`${x.tipo_marco==="minima"?"⬇":"⬆"} ${x.rotulo}`,600,y+46,560);c.textAlign="right";c.fillStyle="#F8FAFC";c.font="800 24px ui-monospace,monospace";c.fillText(`${x.cur?x.cur+" ":""}${nBr(x.preco,x.casas)} · P${x.percentil}`,W-88,y+46,330);c.textAlign="left";y+=90}const vals=(M.valuation_contexto||[]).slice(0,3);if(vals.length){const bw=(W-128-32)/vals.length;vals.forEach((v,i)=>{const bx=64+i*(bw+16);c.fillStyle="#0B1220";c.fillRect(bx,764,bw,86);c.strokeStyle="rgba(56,189,248,0.35)";c.strokeRect(bx,764,bw,86);c.fillStyle="#94A3B8";c.font="600 16px system-ui,sans-serif";c.fillText(v.titulo,bx+16,794,bw-32);c.fillStyle=v.percentil<=15?"#F472B6":"#38BDF8";c.font="800 20px ui-monospace,monospace";c.fillText(`P${v.percentil} · ${sinal(v.vs_media_pct,1)} vs média 20a`,bx+16,832,bw-32)})}c.fillStyle="#64748B";c.font="500 18px ui-monospace,monospace";c.fillText("diariodetrader · Yahoo Finance / TradingView / CVM · passado não garante retorno futuro",64,H-20);return cv.toDataURL("image/png")}function gerarCardSetorialPng(empresas,anos,metricaBarra,metricaLinha){if(!metricaLinha&&metricaBarra){metricaLinha=metricaBarra;metricaBarra=ST.setMetricaBarra||"rec"}metricaBarra=metricaBarra||"rec";metricaLinha=metricaLinha||"margem_ebit";const W=1600,H=1080;const cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#090D16");bg.addColorStop(1,"#111827");c.fillStyle=bg;c.fillRect(0,0,W,H);const rotBar=metricaBarra==="rec"?"Receita (R$ bi)":metricaBarra==="luc"?"Lucro Líquido (R$ bi)":"Caixa Op. FCO (R$ bi)";const rotLin=metricaLinha==="margem_ebit"?"Margem EBIT (%)":metricaLinha==="margem_liq"?"Margem Líquida (%)":"ROE (%)";c.fillStyle="#38BDF8";c.font="700 22px ui-monospace,monospace";c.fillText("DIÁRIO DE TRADER · COMPARATIVO SETORIAL OFICIAL CVM (2021–2025)",64,66);c.fillStyle="#F8FAFC";c.font="800 40px system-ui,sans-serif";c.fillText(`${empresas.map(e=>e.tk).join(" × ")}`,64,120,W-128);let lx=64;empresas.forEach((emp,ei)=>{const cor=CORES_SET[ei%CORES_SET.length];c.fillStyle=cor;c.fillRect(lx,140,18,18);c.fillStyle="#E2E8F0";c.font="700 20px ui-monospace,monospace";c.fillText(emp.tk,lx+26,156);lx+=135});const bT=225,bH=320,bL=110,bR=80;c.fillStyle="#0B1220";c.fillRect(64,180,W-128,395);c.strokeStyle="rgba(148,163,184,0.22)";c.lineWidth=1.5;c.strokeRect(64,180,W-128,395);c.fillStyle="#FBBF24";c.font="700 20px system-ui,sans-serif";c.fillText(`1 · Escala financeira por exercício — ${rotBar}`,88,212);const bVals=[];for(const a of anos)for(const e of empresas){const v=e.dados[a]?.[metricaBarra];if(Number.isFinite(v))bVals.push(v)}const bMin=Math.min(0,...bVals.length?bVals:[0]),bMax=Math.max(.5,...bVals.length?bVals:[1])*1.15;const bSpan=Math.max(1e-6,bMax-bMin);const byOf=v=>bT+(1-(v-bMin)/bSpan)*bH;const by0=byOf(0);c.strokeStyle="rgba(148,163,184,0.25)";c.lineWidth=1;c.beginPath();c.moveTo(bL,by0);c.lineTo(W-bR,by0);c.stroke();const grpW=(W-bL-bR)/Math.max(1,anos.length);const barW=Math.min(46,(grpW-30)/Math.max(1,empresas.length));anos.forEach((ano,ai)=>{const gx=bL+ai*grpW+(grpW-barW*empresas.length)/2;empresas.forEach((emp,ei)=>{const v=emp.dados[ano]?.[metricaBarra];if(!Number.isFinite(v))return;const bx=gx+ei*barW;const yv=byOf(v);const top=Math.min(by0,yv),h=Math.max(3,Math.abs(yv-by0));c.fillStyle=CORES_SET[ei%CORES_SET.length];c.fillRect(bx,top,barW-4,h);c.fillStyle="#E2E8F0";c.font="700 15px ui-monospace,monospace";c.textAlign="center";c.fillText(nBr(v,1),bx+(barW-4)/2,top-6,barW+10)});c.fillStyle="#CBD5E1";c.font="700 18px ui-monospace,monospace";c.textAlign="center";c.fillText(ano,bL+ai*grpW+grpW/2,bT+bH+24)});c.textAlign="left";const pT=645,pH=315,pL=120,pR=240;c.fillStyle="#0B1220";c.fillRect(64,598,W-128,415);c.strokeStyle="rgba(148,163,184,0.22)";c.lineWidth=1.5;c.strokeRect(64,598,W-128,415);c.fillStyle="#22D3EE";c.font="700 20px system-ui,sans-serif";c.fillText(`2 · Evolução de margens e rentabilidade — ${rotLin}`,88,630);const vals=[];for(const a of anos)for(const e of empresas){const v=e.dados[a]?.[metricaLinha];if(Number.isFinite(v))vals.push(v)}const minV=vals.length?Math.min(...vals)-4:0,maxV=vals.length?Math.max(...vals)+4:50;const span=Math.max(1e-6,maxV-minV);const xOf=i=>pL+i/Math.max(1,anos.length-1)*(W-pL-pR);const yOf=v=>pT+(1-(v-minV)/span)*pH;c.strokeStyle="rgba(148,163,184,0.18)";c.lineWidth=1;for(let g=0;g<=4;g++){const v=minV+g/4*span,y=yOf(v);c.beginPath();c.moveTo(pL,y);c.lineTo(W-pR,y);c.stroke();c.fillStyle="#94A3B8";c.font="600 17px ui-monospace,monospace";c.textAlign="right";c.fillText(nBr(v,0)+"%",pL-14,y+6)}c.textAlign="center";anos.forEach((a,i)=>{c.fillStyle="#CBD5E1";c.font="700 18px ui-monospace,monospace";c.fillText(a,xOf(i),pT+pH+34)});c.textAlign="left";empresas.forEach((emp,ei)=>{const cor=CORES_SET[ei%CORES_SET.length];c.strokeStyle=cor;c.fillStyle=cor;c.lineWidth=4;c.beginPath();let started=false,ult=null;anos.forEach((a,i)=>{const v=emp.dados[a]?.[metricaLinha];if(!Number.isFinite(v))return;const x=xOf(i),y=yOf(v);if(!started){c.moveTo(x,y);started=true}else c.lineTo(x,y);ult={x:x,y:y,v:v}});c.stroke();anos.forEach((a,i)=>{const v=emp.dados[a]?.[metricaLinha];if(!Number.isFinite(v))return;c.beginPath();c.arc(xOf(i),yOf(v),6,0,Math.PI*2);c.fill()});if(ult){c.font="800 20px ui-monospace,monospace";c.fillText(`${emp.tk} ${nBr(ult.v,1)}%`,ult.x+14,ult.y+7,pR-30)}});c.fillStyle="#64748B";c.font="500 18px ui-monospace,monospace";c.fillText("diariodetrader · Demonstrações Financeiras Padronizadas (CVM DFP 2021–2025) · informativo",64,H-24);return cv.toDataURL("image/png")}function linhasMarcos(){const listaAtiva=marcosListaAtiva(ST.marcosDados);const filtrados=listaAtiva.filter(x=>{if(ST.marcosGrp==="destaques")return x.destaque;if(ST.marcosGrp==="todos")return true;return x.grp===ST.marcosGrp});return filtrados.map(x=>{const claro=d.documentElement.dataset.v427Tema==="claro",corBadge=x.tipo_marco==="minima"?claro?"#B42318":"#F87171":x.tipo_marco==="maxima"?claro?"#067647":"#34D399":claro?"#4B5563":"#94A3B8";const icone=x.tipo_marco==="minima"?"⬇":x.tipo_marco==="maxima"?"⬆":"•";const b3Html=Array.isArray(x.b3)&&x.b3.length?`<small class="mut" style="display:block;font-size:11px">Impacto B3: ${esc(x.b3.join(" · "))}</small>`:"";return`<tr data-mv-k="${esc(x.k)}" class="${x.destaque?"ext1329-row-ext":""}">\n        <td><b>${esc(x.n)}</b><small class="mut" style="display:block;font-size:11px">${esc(x.grp)} · desde ${esc(String(x.desde_serie||"").slice(0,4))}</small>${b3Html}</td>\n        <td class="num"><b>${esc(x.cur?x.cur+" ":"")}${nBr(x.preco,x.casas)}</b><small class="mut" style="display:block;font-size:11px">${x.vivo?(temNum(x._d1)?sinal(x._d1,2)+" · ":"")+"agora":"fech. "+esc(String(x.data||"").slice(8,10)+"/"+String(x.data||"").slice(5,7))}</small></td>\n        <td><span style="color:${corBadge};font-weight:700">${icone} ${esc(x.rotulo)}</span>${x.marco_velho?'<small class="mut" style="display:block;font-size:11px">marco do último fechamento</small>':""}</td>\n        <td class="num"><b>P${nBr(x.percentil,0)}</b></td>\n        <td class="num ${x.dist_topo_pct<=-25?"r":""}">${sinal(x.dist_topo_pct,1)}</td>\n      </tr>`}).join("")||'<tr><td colspan="5" class="mut">Nenhum ativo neste filtro.</td></tr>'}let marcosTm=0;function marcosAoVivo(){if(marcosTm||w.DIARIO_DEMO)return;const pede=()=>{const l=ST.marcosDados?.itens||[];w.DiarioPreco?.garantir?.(l.filter(x=>/\.SA$/.test(x.s)).map(x=>x.s.replace(".SA","")),"BR");w.DiarioPreco?.garantir?.(l.filter(x=>x.grp==="Ações EUA"||x.s==="EEM").map(x=>x.s),"US");w.DiarioPublico?.get?.("/v1/mercado",{ttl:6e4}).catch(()=>{})};pede();let k=0;marcosTm=setInterval(()=>{const box=d.getElementById("ext1329-root");if(!box?.isConnected||ST.modo!=="marcos"){clearInterval(marcosTm);marcosTm=0;return}if(d.hidden)return;if(++k%20===0)pede();const tb=box.querySelector("[data-mv-corpo]"),novo=linhasMarcos();if(tb&&tb.__h!==novo){tb.__h=novo;const t=d.createElement("tbody");t.innerHTML=novo;const a=[...tb.rows],b=[...t.rows];if(a.length===b.length&&a.every((r,i)=>r.dataset.mvK===b[i].dataset.mvK))a.forEach((r,i)=>{if(r.outerHTML!==b[i].outerHTML)r.replaceWith(b[i])});else tb.innerHTML=novo;const c=box.querySelector('[data-mh-grp="destaques"]'),n=marcosListaAtiva(ST.marcosDados).filter(x=>x.destaque).length;if(c)c.textContent=`Destaques ≥18m (${n})`}},3e3)}function renderMarcosValuation(){if(!ST.marcosDados){if(!ST.marcosErro)void carregarMarcosV1552(false);return`<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">${ST.marcosLoad?"Carregando 46 ativos globais e ações BR/EUA (20 anos)…":esc(ST.marcosErro||"Dados de Marcos Históricos indisponíveis no momento.")}</p>${ST.marcosErro?'<button type="button" class="btn s" data-mh-retry="1">Tentar novamente</button>':""}</div>`}const M=ST.marcosDados;const temNominal=Array.isArray(M.itens_nominal)&&M.itens_nominal.length>0;const listaAtiva=marcosListaAtiva(M);const totalDest=listaAtiva.filter(x=>x.destaque).length;const grupos=[["destaques",`Destaques ≥18m (${totalDest})`],["todos",`Todos (${listaAtiva.length})`],["Commodities","Commodities"],["Cripto","Cripto"],["Índices","Índices"],["Moedas & Juros","Moedas & Juros"],["Ações BR","Ações BR"],["Ações EUA","Ações EUA"]];const chips=grupos.map(([k,rot])=>`<button type="button" class="btn s ${ST.marcosGrp===k?"on":""}" data-mh-grp="${esc(k)}">${esc(rot)}</button>`).join("");const ajusteBtns=temNominal?`<div class="ext1329-fbar" role="group" aria-label="Tipo de ajuste do gráfico" style="margin-bottom:8px">\n          <button type="button" class="btn s ${ST.marcosAjuste!=="nominal"?"on":""}" data-mh-aj="descontado">Gráfico descontado (proventos)</button>\n          <button type="button" class="btn s ${ST.marcosAjuste==="nominal"?"on":""}" data-mh-aj="nominal">Não descontado (nominal)</button>\n        </div>`:"";const linhas=linhasMarcos();setTimeout(marcosAoVivo,0);const vals=M.valuation_contexto||[];const valObj=vals.find(v=>v.id===ST.valSel)||vals[0];const valBtns=vals.map(v=>`<button type="button" class="btn s ${valObj&&v.id===valObj.id?"on":""}" data-mh-val="${esc(v.id)}">${esc(v.titulo.split(" (")[0])}</button>`).join("");const cxMi=(M.top_caixa_cvm||[]).some(c=>c.receita_mi>5e6)?1e6:1e3;const topCx=(M.top_caixa_cvm||[]).slice(0,12).map(c=>`<tr>\n      <td><b>${esc(c.ticker)}</b><small class="mut" style="display:block;font-size:11px">${esc(String(c.nome||"").slice(0,34))}</small></td>\n      <td class="num">R$ ${nBr(c.receita_mi/cxMi,1)} bi</td>\n      <td class="num g">R$ ${nBr(c.fco_mi/cxMi,2)} bi</td>\n      <td class="num"><b>${nBr(c.fco_sobre_pl_pct,1)}%</b></td>\n      <td class="num">${nBr(c.margem_fco_pct,1)}%</td>\n      <td><small class="${/Checar/.test(c.alerta)?"r":"g"}">${esc(c.alerta)}</small></td>\n    </tr>`).join("");return`\n      <section class="v4-card">\n        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:8px">\n          <div>\n            <small class="ext1329-kick">RADAR DE MARCOS HISTÓRICOS · 20 ANOS</small>\n            <h3 style="margin:2px 0 4px">Ativos em nível não visto há anos</h3>\n          </div>\n          <div style="display:flex;gap:6px;flex-wrap:wrap">\n            <button type="button" class="btn s" data-mh-png="1">${ICO.baixar}Baixar Card PNG</button>\n            <button type="button" class="btn s on" data-mh-tg="1">${ICO.enviar}Enviar no Telegram</button>\n          </div>\n        </div>\n        <p class="sm mut" style="margin:0 0 10px">Monitoramento automático de <b>${listaAtiva.length} ativos</b> (Minério FEF2!, Petróleo Brent/WTI, Cobre, Ouro, BTC, ETH, Índices, Moedas e Ações líderes BR/EUA) considerando mínimas e máximas reais negociadas. Preço e marco se atualizam com o mercado. Envio automático no Telegram quando surge marco ≥ 18 meses.</p>\n        ${ajusteBtns}\n        <div class="ext1329-fbar" role="group" aria-label="Filtrar marcos históricos">${chips}</div>\n        <div class="v4-tablewrap" style="overflow-x:auto">\n          <table class="v4-table ext1329-tbl">\n            <thead><tr><th>Ativo</th><th class="num">Preço</th><th>Marco Histórico</th><th class="num">Percentil</th><th class="num">Vs. Topo</th></tr></thead>\n            <tbody data-mv-corpo="1">${linhas}</tbody>\n          </table>\n        </div>\n      </section>\n      ${valObj?`<section class="v4-card">\n        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">\n          <div>\n            <small class="ext1329-kick">VALUATION RELATIVO EM CONTEXTO · 20 ANOS</small>\n            <h3 style="margin:2px 0 0">${esc(valObj.titulo)}</h3>\n            <small class="mut">${esc(valObj.sub)} · Atual: <b>P${valObj.percentil}</b> (${sinal(valObj.vs_media_pct,1)} vs. média 20a)</small>\n          </div>\n          <div class="ext1329-fbar" style="margin:0">${valBtns}</div>\n        </div>\n        ${graficoRazao20aSvg(valObj)}\n      </section>`:""}\n      ${topCx?`<section class="v4-card">\n        <small class="ext1329-kick">GERAÇÃO DE CAIXA NO SPOT · CVM B3</small>\n        <h3 style="margin:2px 0 4px">Top geradoras de caixa operacional (FCO / PL · CVM)</h3>\n        <p class="sm mut" style="margin:0 0 8px">Empresas da B3 com receita ≥ R$ 500M e maior caixa operacional sobre patrimônio líquido no último exercício auditado CVM.</p>\n        <div class="v4-tablewrap" style="overflow-x:auto">\n          <table class="v4-table ext1329-tbl">\n            <thead><tr><th>Empresa</th><th class="num">Receita</th><th class="num">FCO</th><th class="num">FCO/PL</th><th class="num">Margem FCO</th><th>Qualidade</th></tr></thead>\n            <tbody>${topCx}</tbody>\n          </table>\n        </div>\n      </section>`:""}`}function graficoSetorialBarrasSvg(anos,empresas,metrica){const W=760,H=230,pL=56,pR=16,pT=22,pB=34;const vals=[];for(const a of anos)for(const e of empresas){const v=e.dados[a]?.[metrica];if(Number.isFinite(v))vals.push(v)}if(!vals.length)return'<p class="sm mut">Sem dados numéricos suficientes para barras.</p>';const minV=Math.min(0,...vals),maxV=Math.max(.1,...vals)*1.12;const span=Math.max(1e-6,maxV-minV);const yOf=v=>pT+(1-(v-minV)/span)*(H-pT-pB);const y0=yOf(0);const grpW=(W-pL-pR)/Math.max(1,anos.length);const barW=Math.min(26,(grpW-14)/Math.max(1,empresas.length));const bars=[];anos.forEach((ano,ai)=>{const gx=pL+ai*grpW+(grpW-barW*empresas.length)/2;empresas.forEach((emp,ei)=>{const v=emp.dados[ano]?.[metrica];if(!Number.isFinite(v))return;const bx=gx+ei*barW;const yv=yOf(v);const top=Math.min(y0,yv),h=Math.max(2,Math.abs(yv-y0));bars.push(`<rect x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${(barW-2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${CORES_SET[ei%CORES_SET.length]}"/>`);bars.push(`<text x="${(bx+barW/2-1).toFixed(1)}" y="${(top-4).toFixed(1)}" fill="#CBD5E1" font-size="9" text-anchor="middle">${nBr(v,1)}</text>`)});bars.push(`<text x="${(pL+ai*grpW+grpW/2).toFixed(1)}" y="${H-10}" fill="#94A3B8" font-size="11" text-anchor="middle">${esc(ano)}</text>`)});return`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv2,11 18 32)/1);border-radius:10px">\n      <line x1="${pL}" y1="${y0.toFixed(1)}" x2="${W-pR}" y2="${y0.toFixed(1)}" stroke="#334155" stroke-width="1"/>\n      ${bars.join("")}\n    </svg>`}function graficoSetorialLinhasSvg(anos,empresas,metrica){const W=760,H=230,pL=52,pR=64,pT=22,pB=34;const vals=[];for(const a of anos)for(const e of empresas){const v=e.dados[a]?.[metrica];if(Number.isFinite(v))vals.push(v)}if(!vals.length)return'<p class="sm mut">Sem dados numéricos suficientes para linhas.</p>';const minV=Math.min(...vals)-3,maxV=Math.max(...vals)+3;const span=Math.max(1e-6,maxV-minV);const xOf=i=>pL+i/Math.max(1,anos.length-1)*(W-pL-pR);const yOf=v=>pT+(1-(v-minV)/span)*(H-pT-pB);const linhas=[];empresas.forEach((emp,ei)=>{const cor=CORES_SET[ei%CORES_SET.length];const pts=[];let ult=null;anos.forEach((ano,ai)=>{const v=emp.dados[ano]?.[metrica];if(!Number.isFinite(v))return;const px=xOf(ai),py=yOf(v);pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);ult={px:px,py:py,v:v}});if(pts.length>=2)linhas.push(`<polyline fill="none" stroke="${cor}" stroke-width="2.2" points="${pts.join(" ")}"/>`);anos.forEach((ano,ai)=>{const v=emp.dados[ano]?.[metrica];if(Number.isFinite(v))linhas.push(`<circle cx="${xOf(ai).toFixed(1)}" cy="${yOf(v).toFixed(1)}" r="3.4" fill="${cor}"/>`)});if(ult)linhas.push(`<text x="${(ult.px+6).toFixed(1)}" y="${(ult.py+3).toFixed(1)}" fill="${cor}" font-size="10.5" font-weight="700">${esc(emp.tk)} ${nBr(ult.v,1)}%</text>`)});const xLbls=anos.map((ano,ai)=>`<text x="${xOf(ai).toFixed(1)}" y="${H-10}" fill="#94A3B8" font-size="11" text-anchor="middle">${esc(ano)}</text>`).join("");return`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv2,11 18 32)/1);border-radius:10px">\n      <text x="${pL-6}" y="${pT+6}" fill="#94A3B8" font-size="10" text-anchor="end">${nBr(maxV,0)}%</text>\n      <text x="${pL-6}" y="${H-pB}" fill="#94A3B8" font-size="10" text-anchor="end">${nBr(minV,0)}%</text>\n      ${linhas.join("")}\n      ${xLbls}\n    </svg>`}function resolverEmpresasSetoriaisV1554(){const H=ST.cvmDados;const anos=["2021","2022","2023","2024","2025"];if(!H)return{anos:anos,empresas:[]};const tks=String(ST.setTickers||"").toUpperCase().split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean).slice(0,6);const empresas=tks.map(tk=>{const cnpj=H.tickers?.[tk]||H.tickers?.[tk.replace(/\d+$/,"3")]||H.tickers?.[tk.replace(/\d+$/,"4")];const emp=cnpj?H.empresas?.[cnpj]:null;if(!emp?.a)return null;const dados={};for(const a of anos){const d=emp.a[a];if(!d)continue;dados[a]={rec:d.rec!=null?d.rec/1e9:null,luc:d.luc!=null?d.luc/1e9:null,fco:d.fco!=null?d.fco/1e9:null,margem_ebit:d.rec>0&&d.ebit!=null?d.ebit/d.rec*100:null,margem_liq:d.rec>0&&d.luc!=null?d.luc/d.rec*100:null,roe:d.pl>0&&d.luc!=null?d.luc/d.pl*100:null}}return{tk:tk,nome:emp.n,dados:dados}}).filter(Boolean);return{anos:anos,empresas:empresas}}function renderComparativoSetorial(){if(!ST.cvmDados){if(!ST.cvmErro)void carregarCvmSetorialV1552(false);return`<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">${ST.cvmLoad?"Carregando base oficial CVM (2016–2025)…":esc(ST.cvmErro||"Base CVM indisponível no momento.")}</p>${ST.cvmErro?'<button type="button" class="btn s" data-set-retry="1">Tentar novamente</button>':""}</div>`}const{anos:anos,empresas:empresas}=resolverEmpresasSetoriaisV1554();const presetsHtml=Object.entries(PRESETS_SETORIAIS).map(([k,p])=>`<button type="button" class="btn s ${ST.setPreset===k?"on":""}" data-set-preset="${esc(k)}">${esc(p.n)}</button>`).join("");const legenda=empresas.map((e,i)=>`<span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px;font-size:12px"><i style="width:10px;height:10px;border-radius:2px;background:${CORES_SET[i%CORES_SET.length]};display:inline-block"></i><b>${esc(e.tk)}</b></span>`).join("");const mbarBtns=[["rec","Receita (R$ bi)"],["luc","Lucro Líq. (R$ bi)"],["fco","Caixa Op. FCO (R$ bi)"]].map(([k,rot])=>`<button type="button" class="btn s ${ST.setMetricaBarra===k?"on":""}" data-set-mbar="${k}">${rot}</button>`).join("");const mlinBtns=[["margem_ebit","Margem EBIT (%)"],["margem_liq","Margem Líquida (%)"],["roe","ROE (%)"]].map(([k,rot])=>`<button type="button" class="btn s ${ST.setMetricaLinha===k?"on":""}" data-set-mlin="${k}">${rot}</button>`).join("");return`\n      <section class="v4-card">\n        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:6px">\n          <div>\n            <small class="ext1329-kick">COMPARATIVO SETORIAL · DADOS OFICIAIS CVM (2021–2025)</small>\n            <h3 style="margin:2px 0 0">Evolução comparada por empresa</h3>\n          </div>\n          ${empresas.length?`<div style="display:flex;gap:6px;flex-wrap:wrap">\n            <button type="button" class="btn s" data-set-png="1">${ICO.baixar}Baixar Card PNG</button>\n            <button type="button" class="btn s on" data-set-tg="1">${ICO.enviar}Enviar no Telegram</button>\n          </div>`:""}\n        </div>\n        <div class="ext1329-fbar" role="group" aria-label="Setores prontos">${presetsHtml}</div>\n        <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px">\n          <input id="set1552-inp" type="text" value="${esc(ST.setTickers)}" placeholder="Ex.: CSED3, VTRU3, YDUQ3, COGN3" style="flex:1;min-width:200px;padding:7px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx)"/>\n          <button type="button" class="btn s on" data-set-go="1">Comparar</button>\n        </div>\n        <div style="margin-bottom:10px">${legenda||'<span class="sm mut">Digite 2 a 6 tickers da B3 presentes na CVM.</span>'}</div>\n        ${empresas.length?`\n          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin:10px 0 6px">\n            <b class="sm">1 · Escala financeira por exercício (R$ bi)</b>\n            <div class="ext1329-fbar" style="margin:0">${mbarBtns}</div>\n          </div>\n          ${graficoSetorialBarrasSvg(anos,empresas,ST.setMetricaBarra)}\n          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin:16px 0 6px">\n            <b class="sm">2 · Evolução de margens e rentabilidade (%)</b>\n            <div class="ext1329-fbar" style="margin:0">${mlinBtns}</div>\n          </div>\n          ${graficoSetorialLinhasSvg(anos,empresas,ST.setMetricaLinha)}\n          <p class="sm mut" style="margin:10px 0 0">Fonte: Demonstrações Financeiras Padronizadas oficiais (CVM DFP 2021–2025).</p>\n        `:'<p class="sm mut">Nenhuma das empresas digitadas foi encontrada na base CVM.</p>'}\n      </section>`}const CM_URLS=["https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/macro-fiscal.json","https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/macro-fiscal","./dados-publicos/macro-fiscal.json"];const CM_ST={folgado:{lbl:"Folgada",short:"FOLGADO",cor:"#10b981",bg:"rgba(16,185,129,.12)",bd:"rgba(16,185,129,.42)"},normal:{lbl:"Neutra",short:"NEUTRO",cor:"#f59e0b",bg:"rgba(245,158,11,.12)",bd:"rgba(245,158,11,.42)"},aperto:{lbl:"Apertando",short:"APERTO",cor:"#f43f5e",bg:"rgba(244,63,94,.12)",bd:"rgba(244,63,94,.42)"},nd:{lbl:"Sem dado",short:"N/D",cor:"#94a3b8",bg:"rgba(148,163,184,.10)",bd:"rgba(148,163,184,.30)"}};async function carregarCadeiaMacro(force=false){if(ST.cmLoad)return ST.cmDados;if(!force&&ST.cmDados)return ST.cmDados;ST.cmLoad=true;ST.cmErro="";if(ST.modo==="cadeia_macro")repinta();try{if(!force&&w.DiarioLiquidezSistemica?.carregar){const lq=await w.DiarioLiquidezSistemica.carregar();if(lq?.itens){ST.cmDados=lq;return ST.cmDados}}for(const u of CM_URLS){try{const url=force?u+(u.includes("?")?"&":"?")+"_t="+Date.now():u;const r=await fetch(url,{cache:force?"no-store":"default"});if(!r.ok)continue;const j=await r.json();const lq=j?.liquidez_sistemica||(j?.itens?j:null);if(lq?.itens){ST.cmDados=lq;return ST.cmDados}}catch{}}if(!ST.cmDados)ST.cmErro="Não foi possível carregar os indicadores de liquidez agora."}catch{if(!ST.cmDados)ST.cmErro="Erro ao atualizar a Cadeia Macro."}finally{ST.cmLoad=false;if(ST.modo==="cadeia_macro")repinta()}return ST.cmDados}function anomPorRe(D,re){const arr=D?.anomalias||[];return arr.find(a=>re.test(`${a.id||""} ${a.nome||""} ${a.simbolo||""}`))||null}function precoVivoAnom(a){if(!a)return{px:null,fonte:""};try{const ov=typeof precoVivoQualquerFonte==="function"?precoVivoQualquerFonte({id:a.id,s:a.simbolo||a.nome,n:a.nome}):null;if(ov&&temNum(ov.px))return{px:Number(ov.px),fonte:ov.fonte||"Ao vivo"}}catch{}return{px:temNum(a.px)?Number(a.px):null,fonte:a.fonte||"Snapshot"}}function piorStatus(lista){const ok=lista.filter(s=>s&&s!=="nd");if(!ok.length)return"nd";if(ok.filter(s=>s==="aperto").length>=1)return ok.filter(s=>s==="aperto").length>=Math.ceil(ok.length/2)?"aperto":"normal";if(ok.includes("normal"))return"normal";return"folgado"}function calcCadeiaMacro(D){const lq=ST.cmDados||{};const it=lq.itens||{};const rrp=it.fed_rrp||null;const tga=it.us_tga||null;const repo=it.fed_repo||null;const sofr=it.sofr_iorb||null;const hy=it.hy_oas||null;const y102=it.us_10y2y||null;const fxBr=it.br_fluxo_cambial||null;const extras=ST.bcDados?.macro_extras||{};const sloos=extras.sloos||null;const jpVivo=(()=>{try{const r=((typeof CQ!=="undefined"?CQ:w.CQ)?.d?.jur?.itens||[]).find(x=>x.s==="TVC:JP10Y");return r?.px>0?{valor:+r.px,fonte:"Cotações"}:null}catch{return null}})();if(!jpVivo&&!w.DIARIO_DEMO&&!ST.cmJuros){ST.cmJuros=true;try{if(typeof cqCarrega==="function")Promise.resolve(cqCarrega("jur",false)).then(()=>{if(ST.modo==="cadeia_macro")repinta()}).catch(()=>{})}catch{}}const jgb=jpVivo||extras.jgb10y||null;const aDxy=anomPorRe(D,/dxy|d[oó]lar.*index|usdx/i);const aVix=anomPorRe(D,/\bvix\b/i);const aSp=anomPorRe(D,/s&p|sp500|spx|\bspy\b/i);const aIbov=anomPorRe(D,/ibov|bvsp/i);const aBtc=anomPorRe(D,/bitcoin|\bbtc\b/i);const aOuro=anomPorRe(D,/ouro|gold|xau/i);const aJpy=anomPorRe(D,/usdjpy|usd\/jpy|iene/i);const aUs10=anomPorRe(D,/us10y|10.*ano|treasury.*10|\btnx\b/i);const vDxy=precoVivoAnom(aDxy),vVix=precoVivoAnom(aVix),vSp=precoVivoAnom(aSp),vIbov=precoVivoAnom(aIbov),vBtc=precoVivoAnom(aBtc),vOuro=precoVivoAnom(aOuro),vJpy=precoVivoAnom(aJpy),vUs10=precoVivoAnom(aUs10);const stRrp=!temNum(rrp?.valor)?"nd":rrp.valor<15?"aperto":rrp.valor<100?"normal":"folgado";const stTga=!temNum(tga?.valor)?"nd":temNum(tga.anterior)&&tga.valor>tga.anterior+25?"aperto":tga.valor>850?"normal":"folgado";const stRepo=!temNum(repo?.valor)?"nd":repo.valor>15?"aperto":repo.valor>5?"normal":"folgado";const stSofr=!temNum(sofr?.valor)?"nd":sofr.valor>=5?"aperto":sofr.valor>=1?"normal":"folgado";const stHy=!temNum(hy?.valor)?"nd":hy.valor>=4.5?"aperto":hy.valor>=3.5?"normal":"folgado";const stSloos=!temNum(sloos?.valor)?"nd":sloos.valor>=20?"aperto":sloos.valor>0?"normal":"folgado";const stJgb=!temNum(jgb?.valor)?"nd":jgb.valor>=1.5?"aperto":jgb.valor>=1?"normal":"folgado";const st102=!temNum(y102?.valor)?"nd":y102.valor<0?"aperto":y102.valor<.25?"normal":"folgado";const stDxy=!aDxy?"nd":(aDxy.ret4s||0)>=2.5?"aperto":(aDxy.ret4s||0)>=.5?"normal":"folgado";const stVix=!temNum(vVix.px)?"nd":vVix.px>=25?"aperto":vVix.px>=18?"normal":"folgado";const stFxBr=!temNum(fxBr?.valor)?"nd":fxBr.valor<-2?"aperto":fxBr.valor<1?"normal":"folgado";const stSp=!aSp?"nd":(aSp.dd52||0)<=-10?"aperto":(aSp.dd52||0)<=-4?"normal":"folgado";const stIbov=!aIbov?"nd":(aIbov.dd52||0)<=-12?"aperto":(aIbov.dd52||0)<=-5?"normal":"folgado";const stBtc=!aBtc?"nd":(aBtc.dd52||0)<=-25?"aperto":(aBtc.dd52||0)<=-10?"normal":"folgado";const steps=[{num:1,title:"Política do BC",short:"BC",status:piorStatus([stRrp,stTga,stRepo]),desc:"Colchão de liquidez do Fed (ON RRP), conta do Tesouro (TGA) e uso da janela de Repo.",conselho:"Dalio & Schwartz",source:"FRED · liquidez-sistemica-v1221",metrics:[{name:"ON RRP (RRPONTSYD)",val:temNum(rrp?.valor)?`US$ ${nBr(rrp.valor,1)} bi`:"—",sub:rrp?.data?`Data: ${rrp.data}`:"Aguardando",st:stRrp},{name:"Conta Tesouro (TGA)",val:temNum(tga?.valor)?`US$ ${nBr(tga.valor,1)} bi`:"—",sub:tga?.anterior!=null?`Ant.: ${nBr(tga.anterior,1)} bi (${tga.data||""})`:tga?.data||"",st:stTga},{name:"Standing Repo",val:temNum(repo?.valor)?`US$ ${nBr(repo.valor,2)} bi`:"—",sub:repo?.data?`Data: ${repo.data}`:"",st:stRepo}]},{num:2,title:"Financiamento",short:"Funding",status:piorStatus([stSofr,st102,stJgb]),desc:"Custo do dinheiro no overnight (SOFR − IORB), curva americana (10Y − 2Y) e JGB 10Y (carry do iene).",conselho:"Schwartz",source:"FRED · Cotação ao vivo",metrics:[{name:"SOFR − IORB",val:temNum(sofr?.valor)?`${sofr.valor>0?"+":""}${nBr(sofr.valor,0)} bps`:"—",sub:sofr?.anterior!=null?`Ant.: ${nBr(sofr.anterior,0)} bps (${sofr.data||""})`:sofr?.data||"",st:stSofr},{name:"Curva EUA (10Y − 2Y)",val:temNum(y102?.valor)?`${y102.valor>0?"+":""}${nBr(y102.valor,2)} p.p.`:"—",sub:y102?.data?`Data: ${y102.data}`:"",st:st102},{name:"JGB 10Y (Japão)",val:temNum(jgb?.valor)?`${nBr(jgb.valor,2)}%`:"—",sub:jgb?.data?`FRED · ${jgb.data}`:jgb?.fonte||"Ainda sem dado",st:stJgb}]},{num:3,title:"Balanços & USD",short:"Balanços",status:piorStatus([stDxy,stVix]),desc:"Pressão do dólar global (DXY) e volatilidade implícita (VIX) refletindo apetite dos intermediários.",conselho:"Dalio & Markowitz",source:"Cotações ao vivo",metrics:[{name:"DXY (Dólar Global)",val:temNum(vDxy.px)?nBr(vDxy.px,2):"—",sub:aDxy?`4s: ${sinal(aDxy.ret4s,1)} · ${vDxy.fonte}`:"Sem feed",st:stDxy},{name:"VIX (Volatilidade)",val:temNum(vVix.px)?nBr(vVix.px,1):"—",sub:aVix?`P${nBr(aVix.percentil,0)} · ${vVix.fonte}`:"Sem feed",st:stVix},{name:"USD/JPY (Carry)",val:temNum(vJpy.px)?nBr(vJpy.px,2):"—",sub:aJpy?`4s: ${sinal(aJpy.ret4s,1)} · ${vJpy.fonte}`:"Opcional",st:"nd"}]},{num:4,title:"Crédito",short:"Crédito",status:piorStatus([stHy,stSloos]),desc:"Spreads de alto risco (HY OAS) e pesquisa SLOOS de critérios bancários. Historicamente o crédito se move antes das ações.",conselho:"Dalio & Munger",source:"FRED (BAMLH0A0HYM2 · DRTSCILM)",metrics:[{name:"High Yield OAS",val:temNum(hy?.valor)?`${nBr(hy.valor,2)}%`:"—",sub:hy?.anterior!=null?`Ant.: ${nBr(hy.anterior,2)}% (${hy.data||""})`:hy?.data||"",st:stHy},{name:"SLOOS (DRTSCILM)",val:temNum(sloos?.valor)?`${sloos.valor>0?"+":""}${nBr(sloos.valor,1)}%`:"—",sub:sloos?.data?`FRED · ${sloos.data}`:"Ainda sem dado",st:stSloos}]},{num:5,title:"Fluxo de Capital",short:"Fluxo",status:piorStatus([stFxBr,stVix]),desc:"Fluxo cambial Brasil e sinal de apetite global por risco.",conselho:"Markowitz",source:"BCB · Mercado",metrics:[{name:"Fluxo Cambial BR",val:temNum(fxBr?.valor)?`${fxBr.valor>0?"+":""}US$ ${nBr(fxBr.valor,2)} bi`:"—",sub:fxBr?.data?`Data: ${fxBr.data}`:"",st:stFxBr},{name:"Ouro (Abrigo)",val:temNum(vOuro.px)?nBr(vOuro.px,0):"—",sub:aOuro?`4s: ${sinal(aOuro.ret4s,1)} · ${vOuro.fonte}`:"",st:"nd"}]},{num:6,title:"Preço dos Ativos",short:"Preço",status:piorStatus([stSp,stIbov,stBtc]),desc:"Desempenho das classes de risco frente às máximas de 52 semanas (atualização ao vivo).",conselho:"Dow & Livermore",source:"Profit · TradingView · Binance",metrics:[{name:"S&P 500",val:temNum(vSp.px)?nBr(vSp.px,0):"—",sub:aSp?`DD 52s: ${nBr(aSp.dd52,1)}% · ${vSp.fonte}`:"",st:stSp},{name:"Ibovespa",val:temNum(vIbov.px)?nBr(vIbov.px,0):"—",sub:aIbov?`DD 52s: ${nBr(aIbov.dd52,1)}% · ${vIbov.fonte}`:"",st:stIbov},{name:"Bitcoin",val:temNum(vBtc.px)?`US$ ${nBr(vBtc.px,0)}`:"—",sub:aBtc?`DD 52s: ${nBr(aBtc.dd52,1)}% · ${vBtc.fonte}`:"",st:stBtc}]}];const sBc=steps[0].status,sFund=steps[1].status,sCred=steps[3].status,sPx=steps[5].status;let regime="Transição neutra",regSt="normal",headline="Os degraus estão mistos — sem sinal extremo de expansão nem de estresse sistêmico.",flip="SOFR − IORB voltar abaixo de 0 bps e HY OAS comprimir abaixo de 3,5%.";if(sCred==="aperto"&&(sFund==="aperto"||stVix==="aperto")&&sPx!=="folgado"){regime="BC apagando incêndio";regSt="aperto";headline="Estresse simultâneo em financiamento, crédito e risco — atenção à correlação próxima de 1.";flip="HY OAS recuar abaixo de 4,0% e VIX fechar abaixo de 22."}else if((sFund==="aperto"||sCred==="aperto"||sBc==="aperto")&&sPx==="folgado"){regime="Divergência silenciosa";regSt="aperto";headline="O preço ainda parece forte, mas os degraus anteriores (liquidez/funding/crédito) já pedem cautela.";flip="Liquidez estabilizar (RRP/TGA) e SOFR − IORB recuar para ≤ 0 bps."}else if(sBc==="folgado"&&sFund==="folgado"&&sCred==="folgado"){regime="Expansão saudável";regSt="folgado";headline="Liquidez, financiamento e crédito sustentam os ativos de risco sem sinal de aperto.";flip="SOFR − IORB superar +5 bps ou HY OAS romper +3,8%."}const forces=[["Liquidez","O dinheiro está expandindo ou contraindo?",piorStatus([sBc,sFund]),"Todos os mercados"],["Juros","Quanto vale o dinheiro no tempo?",st102,"Títulos e ações de crescimento"],["Crédito / Risco","Os spreads estão comprimindo ou abrindo?",piorStatus([sCred,stVix]),"Ações, FX e crédito"],["Dólar Global","O financiamento em USD está apertando?",stDxy,"Emergentes e commodities"],["Preço","O mercado já refletiu os degraus acima?",sPx,"Índices e cripto"]];return{steps:steps,regime:regime,regSt:regSt,headline:headline,flip:flip,forces:forces,atualizadoEm:lq.atualizado_em||D?.geradoEm||""}}function renderCadeiaMacro(D){if(!ST.cmDados&&!ST.cmLoad&&!ST.cmErro){setTimeout(()=>carregarCadeiaMacro(false),0)}if(!ST.bcDados&&!ST.bcLoad){setTimeout(()=>carregarBcScorecard(false),0)}const cm=calcCadeiaMacro(D);const rs=CM_ST[cm.regSt]||CM_ST.normal;const selIdx=Math.max(0,Math.min(cm.steps.length-1,Number(ST.cmStep)||0));const sel=cm.steps[selIdx];const sst=CM_ST[sel.status]||CM_ST.nd;const selo=(k,t)=>`<span class="cm-selo cm-${CM_ST[k]?k:"nd"}">${t}</span>`;const stepsHtml=cm.steps.map((s,idx)=>{const st=CM_ST[s.status]||CM_ST.nd;const on=idx===selIdx;return`<button type="button" class="cm-degrau" data-cm-step="${idx}" aria-pressed="${on}">\n        <span class="cm-num">${s.num}/6</span><b>${esc(s.title)}</b>${selo(s.status,st.lbl)}\n      </button>`}).join("");const metricsHtml=sel.metrics.map(m=>{const ms=CM_ST[m.st]||CM_ST.nd;return`<div class="cm-metrica">\n        <div style="min-width:0"><small>${esc(m.name)}</small><b>${esc(m.val)}</b>${m.sub?`<small>${esc(dataBr(m.sub))}</small>`:""}</div>\n        ${selo(m.st,ms.short)}\n      </div>`}).join("");const forcesHtml=cm.forces.map(([nome,perg,sk,sens])=>{const fst=CM_ST[sk]||CM_ST.nd;return`<tr>\n        <td><b>${esc(nome)}</b></td>\n        <td class="sm mut">${esc(perg)}</td>\n        <td>${selo(sk,fst.lbl)}</td>\n        <td class="sm mut">${esc(sens)}</td>\n      </tr>`}).join("");return`\n      <section class="v4-card cm-raiz" data-noclaro style="padding:16px;margin-top:10px">\n        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:12px">\n          <div style="min-width:0;flex:1 1 260px">\n            ${selo(cm.regSt,"● "+esc(cm.regime))}\n            <h3 style="margin:6px 0 3px;font-size:16px">Cadeia de Transmissão Macro</h3>\n            <p class="sm mut" style="margin:0">${esc(cm.headline)}</p>\n            <small class="mut" style="display:block;margin-top:4px">Virada: <b>${esc(cm.flip)}</b>${cm.atualizadoEm?` · Base liquidez: ${esc(geradoTxt(cm.atualizadoEm)||String(cm.atualizadoEm).slice(0,10))}`:""}</small>\n          </div>\n          <div style="display:flex;flex-wrap:wrap;gap:6px">\n            <button type="button" class="btn s" data-cm-refresh="1">${ST.cmLoad?"Atualizando…":ICO.atualizar+"Atualizar"}</button>\n            <button type="button" class="btn s" data-cm-png="1">${ICO.baixar}Baixar card</button>\n            <button type="button" class="btn s" data-cm-tg="1">${ICO.enviar}Telegram</button>\n          </div>\n        </div>\n        ${ST.cmErro&&!ST.cmDados?`<p class="sm" style="color:#f43f5e">${esc(ST.cmErro)}</p>`:""}\n        <div class="cm-degraus" role="group" aria-label="Degraus da cadeia">${stepsHtml}</div>\n        <div style="border-top:1px solid var(--gf-bd);padding-top:12px">\n          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px">\n            <div>\n              <b style="font-size:14px">Degrau ${sel.num}/6 · ${esc(sel.title)}</b>\n              ${selo(sel.status,sst.lbl)}\n              <p class="sm mut" style="margin:2px 0 0">${esc(sel.desc)}</p>\n            </div>\n            <small class="mut">Conselho: <b>${esc(sel.conselho)}</b> · ${esc(sel.source)}</small>\n          </div>\n          <div class="cm-metricas">${metricsHtml}</div>\n        </div>\n      </section>\n      <section class="v4-card" style="padding:16px;margin-top:10px">\n        <h3 style="margin:0 0 8px;font-size:14.5px">As 5 Forças Macro</h3>\n        <div class="v4-tablewrap">\n          <table class="ext1329-tbl">\n            <thead><tr><th>Força</th><th>Pergunta-chave</th><th>Leitura</th><th>Mais sensível</th></tr></thead>\n            <tbody>${forcesHtml}</tbody>\n          </table>\n        </div>\n        <p class="sm mut" style="margin:8px 0 0">Zero Supabase: liquidez via FRED/BCB (<code>macro-fiscal.json</code>) + preços ao vivo (Profit, TradingView, Finnhub e Binance).</p>\n      </section>\n      ${w.DiarioCicloPringUI?.html?.()||""}`}function gerarCardCadeiaMacroPng(D,cm){const W=1080,H=1350;const cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,"#0b1020");g.addColorStop(.55,"#131d33");g.addColorStop(1,"#0a0f1c");c.fillStyle=g;c.fillRect(0,0,W,H);const rs=CM_ST[cm.regSt]||CM_ST.normal;c.fillStyle="#c9a66b";c.font="700 22px ui-monospace,monospace";c.fillText("DIÁRIO DE TRADER · MERCADO › TEMPO",64,86);c.fillStyle="#f8fafc";c.font="800 50px system-ui,sans-serif";c.fillText("Cadeia de Transmissão Macro",64,152);c.fillStyle=rs.cor;c.font="700 26px ui-monospace,monospace";c.fillText(`● REGIME: ${cm.regime.toUpperCase()}`,64,200);const cw=(W-128-28)/2,ch=178;cm.steps.forEach((s,i)=>{const col=i%2,row=Math.floor(i/2);const x=64+col*(cw+28),y=248+row*(ch+24);const st=CM_ST[s.status]||CM_ST.nd;c.fillStyle="rgba(22,32,51,.92)";c.fillRect(x,y,cw,ch);c.strokeStyle=st.bd;c.lineWidth=2;c.strokeRect(x,y,cw,ch);c.fillStyle="#94a3b8";c.font="700 20px ui-monospace,monospace";c.fillText(`${s.num}/6`,x+26,y+40);c.fillStyle=st.cor;c.beginPath();c.arc(x+cw-36,y+32,10,0,Math.PI*2);c.fill();c.fillStyle="#f8fafc";c.font="800 29px system-ui,sans-serif";c.fillText(s.title,x+26,y+86);c.fillStyle=st.cor;c.font="700 20px ui-monospace,monospace";c.fillText(st.short,x+26,y+122);const m0=s.metrics[0];if(m0){c.fillStyle="#cbd5e1";c.font="500 20px system-ui,sans-serif";c.fillText(`${m0.name}: ${m0.val}`.slice(0,34),x+26,y+156)}});const ly=874;c.fillStyle="rgba(26,36,56,.88)";c.fillRect(64,ly,W-128,178);c.strokeStyle="rgba(201,166,107,.4)";c.lineWidth=2;c.strokeRect(64,ly,W-128,178);c.fillStyle="#c9a66b";c.font="700 21px ui-monospace,monospace";c.fillText("LEITURA PRINCIPAL",94,ly+44);c.fillStyle="#e2e8f0";c.font="500 25px system-ui,sans-serif";const words=cm.headline.split(" ");let line="",ty=ly+88;for(const wd of words){const tst=line?line+" "+wd:wd;if(c.measureText(tst).width>W-196&&line){c.fillText(line,94,ty);ty+=34;line=wd}else line=tst}if(line)c.fillText(line,94,ty);c.fillStyle="#94a3b8";c.font="600 21px system-ui,sans-serif";c.fillText("Condição de virada:",64,1126);c.fillStyle="#f8fafc";c.font="700 23px system-ui,sans-serif";c.fillText(cm.flip.slice(0,76),64,1164);c.fillStyle="#64748b";c.font="500 19px ui-monospace,monospace";c.fillText("FRED · BCB · Profit · TradingView · Binance · Zero Supabase",64,H-56);return cv.toDataURL("image/png")}let aulaPedida=false;function botaoAula(){const V=w.DiarioVideoaula;if(!V?.liberada)return"";if(V.liberada("tela-tempo"))return'<button type="button" class="btn s" data-videoaula="tela-tempo"'+(ST.modo==="topo"?' data-videoaula-parte="É topo?"':"")+">▶ Entender esta tela</button>";if(!aulaPedida){aulaPedida=true;Promise.resolve(V.indice?.()).then(()=>{if(V.liberada("tela-tempo"))repinta()}).catch(()=>{})}return""}function conteudoHtml(){const soTopo=ST.modo==="topo"&&w.DiarioTopo,soRelogio=soTopo||ST.modo==="relogio"&&w.DiarioRelogio;if(ST.loading&&!ST.dados&&!soRelogio){return'<div class="v4-card" style="padding:20px;text-align:center"><p class="mut">Calculando Máquina do Tempo (2007–hoje): termômetros, eventos e ciclos de juros…</p></div>'}if(ST.erro&&!ST.dados&&!soRelogio){return`<div class="v4-card" style="padding:18px"><p>${esc(ST.erro)}</p><button type="button" class="btn s" data-ext-refresh="1">Tentar novamente</button> ${w.DiarioRelogio?'<button type="button" class="btn s" data-mt-modo="relogio">Abrir o Relógio do Ciclo</button>':""} ${w.DiarioTopo?'<button type="button" class="btn s" data-mt-modo="topo">Abrir É topo?</button>':""}</div>`}const D=ST.dados||{indices:[],anomalias:[]};const indices=D.indices||[];const sel=indices.find(x=>x.id===ST.selId)||indices[0];if(!sel&&!soRelogio&&ST.modo!=="marcos"&&ST.modo!=="setorial"&&ST.modo!=="valuation_crises"&&ST.modo!=="cadeia_macro")return'<div class="v4-card" style="padding:18px"><p class="mut">Nenhum indicador disponível.</p></div>';const modoTabs=`\n      <div class="mt1341-subtabs" role="tablist" aria-label="Visões da Máquina do Tempo">\n        <button type="button" class="btn s ${ST.modo==="termometros"?"on":""}" data-mt-modo="termometros">Termômetros</button>\n        <button type="button" class="btn s ${ST.modo==="relogio"?"on":""}" data-mt-modo="relogio">Relógio do Ciclo</button>\n        <button type="button" class="btn s ${ST.modo==="topo"?"on":""}" data-mt-modo="topo">É topo?</button>\n        <button type="button" class="btn s ${ST.modo==="timeline"?"on":""}" data-mt-modo="timeline">Linha do Tempo</button>\n        <button type="button" class="btn s ${ST.modo==="cenarios"?"on":""}" data-mt-modo="cenarios">Juros &amp; Cenários</button>\n        <button type="button" class="btn s ${ST.modo==="marcos"?"on":""}" data-mt-modo="marcos">Marcos &amp; Valuation</button>\n        <button type="button" class="btn s ${ST.modo==="setorial"?"on":""}" data-mt-modo="setorial">Comparativo Setorial</button>\n        <button type="button" class="btn s ${ST.modo==="valuation_crises"?"on":""}" data-mt-modo="valuation_crises">Estudo Vivo P/L</button>\n        <button type="button" class="btn s ${ST.modo==="cadeia_macro"?"on":""}" data-mt-modo="cadeia_macro">Cadeia Macro</button>\n      </div>`;const cabecalho=`\n      <div class="ext1329-head">\n        <div>\n          <small class="ext1329-kick">MÁQUINA DO TEMPO · 2007–HOJE</small>\n          <h2 style="margin:2px 0 4px">O mercado já esteve assim?</h2>\n          <p class="sm mut" style="margin:0">Termômetros de estresse, ${(D.maquina?.eventos||[]).length||"os"} eventos históricos (crises, guerras, juros, notícias e eleições), ciclos de Selic/Fed e comparador Hoje × Passado.</p>\n          ${geradoTxt(D.geradoEm)?`<small class="mut" data-mt-gerado style="display:block;margin-top:4px">Dados de ${esc(geradoTxt(D.geradoEm))} · atualiza sozinho após cada reunião do Copom e do Fed</small>`:""}\n        </div>\n        <div class="ext1329-acoes" style="display:flex;flex-wrap:wrap;gap:8px">${botaoAula()}<button type="button" class="btn s" data-ext-refresh="1">${ST.loading?"Atualizando…":ICO.atualizar+"Atualizar"}</button></div>\n      </div>\n      ${modoTabs}`;if(soRelogio)return cabecalho+(soTopo?w.DiarioTopo:w.DiarioRelogio).html();if(ST.modo==="timeline")return cabecalho+renderLinhaTempo(D);if(ST.modo==="cenarios")return cabecalho+renderJurosCenarios(D);if(ST.modo==="marcos")return cabecalho+renderMarcosValuation();if(ST.modo==="setorial")return cabecalho+renderComparativoSetorial();if(ST.modo==="valuation_crises")return cabecalho+renderValuationCrisesV1579();if(ST.modo==="cadeia_macro")return cabecalho+renderCadeiaMacro(D);const tabs=indices.map(x=>`<button type="button" class="ext1329-tab ${x.id===sel.id?"on":""}" data-ext-sel="${esc(x.id)}">\n        <span>${esc(x.categoria)}</span>\n        <b style="color:${esc(x.status?.cor||"#E2E8F0")}">${nBr(x.valor,1)}</b>\n        <small>P${nBr(x.percentil,0)}</small>\n      </button>`).join("");const anoms=(D.anomalias||[]).filter(a=>{if(ST.grp==="todos")return true;if(ST.grp==="acoes")return/Ações|Volatilidade|Crédito/i.test(a.grupo);if(ST.grp==="moedas")return a.grupo==="Moedas";if(ST.grp==="cripto")return a.grupo==="Cripto";return/Commodities|Juros/i.test(a.grupo)});const linhasAnom=anoms.map(a=>{const zCls=Math.abs(a.z||0)>=2?"ext1329-z-ext":"";const rCls=(a.ret1s||0)>=0?"g":"r";return`<tr class="${a.extremo?"ext1329-row-ext":""}">\n        <td><b>${esc(a.nome)}</b><small class="mut" style="display:block;font-size:11px">${esc(a.grupo)}</small></td>\n        <td class="num">${esc(a.cur?a.cur+" ":"")}${nBr(a.px,a.casas)}</td>\n        <td class="num ${rCls}">${sinal(a.ret1s,2)}</td>\n        <td class="num">${sinal(a.ret4s,1)}</td>\n        <td class="num ${a.dd52<=-20?"r":""}">${nBr(a.dd52,1)}%</td>\n        <td class="num ${zCls}">${a.z>0?"+":""}${nBr(a.z,2)}σ</td>\n        <td class="num"><b>P${nBr(a.percentil,0)}</b></td>\n      </tr>`}).join("");return`\n      ${cabecalho}\n      <div class="ext1329-tabs" role="tablist">${tabs}</div>\n      <section class="v4-card ext1329-stage">\n        <div class="ext1329-topmeta">\n          <div>\n            <b style="font-size:17px">${esc(sel.titulo)}</b>\n            <div class="sm mut">${esc(sel.subtitulo)}</div>\n          </div>\n          <div class="ext1329-kpis">\n            <div><small>ÍNDICE</small><b style="color:${esc(sel.status?.cor||"#22D3EE")}">${nBr(sel.valor,1)}${esc(sel.unidade||"")}</b></div>\n            <div><small>STATUS · P${nBr(sel.percentil,0)}</small><b style="color:${esc(sel.status?.cor||"#22D3EE")}">${esc(sel.status?.rot||"NORMAL")}</b></div>\n            <div><small>${esc(sel.precoLabel||"REF")}</small><b>${esc(sel.precoTxt||"—")}</b></div>\n          </div>\n        </div>\n        <div class="ext1329-chartbox">${graficoSvg(sel,(D.maquina?.hojeVsPassado||[]).map(c=>c.d))}</div>\n        <div class="ext1329-editorial">\n          ${(sel.texto||[]).map((p,i)=>`<p class="${i===2?"sm mut":""}">${esc(p)}</p>`).join("")}\n        </div>\n        <div class="ext1329-acts">\n          <button type="button" class="btn s" data-ext-png="${esc(sel.id)}">${ICO.baixar}Baixar Card PNG</button>\n          <button type="button" class="btn s" data-ext-tg="${esc(sel.id)}">${ICO.enviar}Enviar no Telegram</button>\n          <button type="button" class="btn s" data-ext-copy="${esc(sel.id)}">${ICO.copiar}Copiar texto</button>\n        </div>\n      </section>\n      <section class="v4-card ext1329-anom">\n        <div class="v4-head" style="margin-bottom:8px">\n          <h3>Scanner de Anomalias · Ações, Moedas, Cripto, Commodities &amp; Juros</h3>\n          <span class="sm mut">Z-Score semanal histórico</span>\n        </div>\n        <div class="ext1329-fbar" role="group" aria-label="Filtrar classe de ativo">\n          ${[["todos","Todos"],["cripto","Cripto"],["acoes","Ações & Crédito"],["moedas","Moedas"],["comm","Commodities & Juros"]].map(([k,n])=>`<button type="button" class="btn s ${ST.grp===k?"on":""}" data-ext-grp="${k}">${n}</button>`).join("")}\n        </div>\n        <div class="v4-tablewrap" style="overflow-x:auto">\n          <table class="v4-table ext1329-tbl">\n            <thead><tr><th>Ativo</th><th class="num">Preço</th><th class="num">1 sem</th><th class="num">4 sem</th><th class="num">DD 52s</th><th class="num">Z-Score</th><th class="num">Percentil</th></tr></thead>\n            <tbody>${linhasAnom||'<tr><td colspan="7" class="mut">Sem ativos neste filtro.</td></tr>'}</tbody>\n          </table>\n        </div>\n      </section>`}function view(){if(!ST.dados&&!ST.loading)setTimeout(()=>carregar(false),0);return'<div id="ext1329-root" class="ext1329-root">'+conteudoHtml()+"</div>"}d.addEventListener("input",ev=>{const ta=ev.target?.closest?.("[data-mt-nota]");if(!ta)return;salvarNotaEv(ta.dataset.mtNota,ta.value)});async function baixarOuCompartilharPng(dataUrl,filename,titulo){const blob=await(await fetch(dataUrl)).blob();const file=typeof File==="function"?new File([blob],filename,{type:"image/png"}):null;if(file&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:titulo||"Máquina do Tempo"});w.toast?.("Card PNG pronto!");return}catch(err){if(err?.name==="AbortError")return}}const isIOS=/iPad|iPhone|iPod/i.test(navigator.userAgent||"")||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1;if(isIOS){let ov=d.getElementById("ext1338-png-ov");if(ov)ov.remove();ov=d.createElement("div");ov.id="ext1338-png-ov";ov.style.cssText="position:fixed;inset:0;z-index:2147483500;background:rgba(4,7,13,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px";ov.innerHTML=`<div style="color:#E2E8F0;font:600 13px system-ui,sans-serif;text-align:center">Segure a imagem abaixo e toque em <b>Salvar em Fotos</b></div>\n        <img src="${dataUrl}" alt="${esc(titulo||"Máquina do Tempo")}" style="max-width:100%;max-height:72vh;border-radius:12px;border:1px solid rgba(34,211,238,.35)"/>\n        <button type="button" class="btn s" style="min-width:140px">Fechar</button>`;ov.querySelector("button").onclick=()=>ov.remove();ov.onclick=e2=>{if(e2.target===ov)ov.remove()};d.body.appendChild(ov);return}const burl=URL.createObjectURL(blob);const a=d.createElement("a");a.href=burl;a.download=filename;a.style.display="none";d.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(burl)},1500);w.toast?.("Card PNG baixado!")}function wrapLines(ctx,txt,maxW,maxL){const words=String(txt||"").split(/\s+/).filter(Boolean),out=[];let cur="";for(const wd of words){const t=cur?cur+" "+wd:wd;if(ctx.measureText(t).width>maxW&&cur){out.push(cur);cur=wd}else cur=t}if(cur)out.push(cur);if(out.length>maxL){out.length=maxL;out[maxL-1]=out[maxL-1].replace(/\s+\S*$/,"")+"…"}return out}function gerarCardEventoPng(ev){const W=1080,H=1350,cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const cm=CAT_META[ev.cat]||{n:"EVENTO",cor:"#22D3EE"};const bg=c.createLinearGradient(0,0,0,H);bg.addColorStop(0,"#0B0F17");bg.addColorStop(1,"#06080E");c.fillStyle=bg;c.fillRect(0,0,W,H);c.strokeStyle="rgba(148,163,184,0.18)";c.lineWidth=2;c.strokeRect(24,24,W-48,H-48);c.fillStyle="#22D3EE";c.font="700 22px ui-monospace,monospace";c.fillText("DIÁRIO DE TRADER · MÁQUINA DO TEMPO",64,88);c.fillStyle=cm.cor;c.font="700 22px ui-monospace,monospace";c.textAlign="right";c.fillText(`${cm.n} · ${fmtMesAno(ev.d).toUpperCase()}`,W-64,88);c.textAlign="left";c.fillStyle="#F8FAFC";c.font="800 50px system-ui,-apple-system,sans-serif";let y=162;for(const ln of wrapLines(c,ev.titulo,W-128,3)){c.fillText(ln,64,y);y+=60}c.fillStyle="#94A3B8";c.font="500 26px system-ui,-apple-system,sans-serif";y+=8;for(const ln of wrapLines(c,ev.resumo,W-128,4)){c.fillText(ln,64,y);y+=36}const meus=resumoTradesPeriodo(ev.d);if(meus){y+=14;c.fillStyle=meus.pl>=0?"rgba(16,185,129,0.14)":"rgba(239,68,68,0.14)";c.fillRect(64,y,W-128,56);c.fillStyle=meus.pl>=0?"#34D399":"#F87171";c.font="700 24px system-ui,-apple-system,sans-serif";c.fillText(`Você operou nessa semana: ${meus.n} trade(s) · ${meus.plTxt}`,84,y+36);y+=74}y+=28;c.fillStyle="#111827";c.fillRect(64,y,W-128,56+(ev.reacoes||[]).length*64);c.strokeStyle="rgba(148,163,184,0.18)";c.strokeRect(64,y,W-128,56+(ev.reacoes||[]).length*64);c.fillStyle="#94A3B8";c.font="700 18px ui-monospace,monospace";c.fillText("ATIVO",86,y+36);c.textAlign="right";c.fillText("1 SEM",480,y+36);c.fillText("1 MÊS",630,y+36);c.fillText("3 MESES",785,y+36);c.fillText("PIOR",915,y+36);c.fillText("VOLTOU",W-82,y+36);(ev.reacoes||[]).forEach((r,i)=>{const ry=y+96+i*64;c.strokeStyle="rgba(148,163,184,0.1)";c.beginPath();c.moveTo(80,ry-38);c.lineTo(W-80,ry-38);c.stroke();c.textAlign="left";c.fillStyle="#F8FAFC";c.font="700 24px system-ui,sans-serif";c.fillText(r.n,86,ry);c.textAlign="right";c.font="700 22px ui-monospace,monospace";c.fillStyle=r.s1>=0?"#34D399":"#F87171";c.fillText(sinal(r.s1,1),480,ry);c.fillStyle=r.s4>=0?"#34D399":"#F87171";c.fillText(sinal(r.s4,1),630,ry);c.fillStyle=r.s12>=0?"#34D399":"#F87171";c.fillText(sinal(r.s12,1),785,ry);c.fillStyle="#F87171";c.fillText(sinal(r.pior,1),915,ry);c.fillStyle="#CBD5E1";c.fillText(String(r.voltou||"—"),W-82,ry)});c.textAlign="left";c.fillStyle="#64748B";c.font="500 20px ui-monospace,monospace";c.fillText("diariodetrader · dados semanais históricos (Yahoo Finance) · não é recomendação",64,H-56);return cv.toDataURL("image/png")}function gerarCardAnalogiaPng(D){const W=1080,H=1350,cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const bg=c.createLinearGradient(0,0,0,H);bg.addColorStop(0,"#0B0F17");bg.addColorStop(1,"#06080E");c.fillStyle=bg;c.fillRect(0,0,W,H);c.strokeStyle="rgba(148,163,184,0.18)";c.lineWidth=2;c.strokeRect(24,24,W-48,H-48);const an0=(D?.maquina?.hojeVsPassado||[])[0];const anoAn=an0?.d?String(an0.d).slice(0,4):"PASSADO";const anoHj=String((new Date).getFullYear());c.fillStyle="#22D3EE";c.font="700 22px ui-monospace,monospace";c.fillText("DIÁRIO DE TRADER · MÁQUINA DO TEMPO",64,88);c.fillStyle="#F8FAFC";c.font="900 72px system-ui,-apple-system,sans-serif";c.fillText(`HOJE × PASSADO (${anoAn} × ${anoHj})`,64,174);c.fillStyle="#94A3B8";c.font="500 25px system-ui,-apple-system,sans-serif";c.fillText("Os 5 termômetros de estresse hoje e as 3 semanas históricas mais parecidas",64,218);const inds=(D?.indices||[]).slice(0,5);let y=260;if(inds.length){const colW=(W-128)/inds.length;inds.forEach((x,i)=>{const bx=64+i*colW,bw=colW-12;c.fillStyle="#111827";c.fillRect(bx,y,bw,150);c.strokeStyle="rgba(148,163,184,0.2)";c.strokeRect(bx,y,bw,150);c.fillStyle="#94A3B8";c.font="700 16px ui-monospace,monospace";c.fillText(String(x.categoria||"").toUpperCase().slice(0,12),bx+14,y+34);c.fillStyle=x.status?.cor||"#22D3EE";c.font="800 44px ui-monospace,monospace";c.fillText(nBr(x.valor,1),bx+14,y+92);c.fillStyle="#CBD5E1";c.font="600 16px ui-monospace,monospace";c.fillText(`P${nBr(x.percentil,0)} · ${String(x.status?.rot||"").slice(0,10)}`,bx+14,y+130)});y+=186}for(const an of(D?.maquina?.hojeVsPassado||[]).slice(0,3)){c.fillStyle="#111827";c.fillRect(64,y,W-128,224);c.strokeStyle="rgba(34,211,238,0.26)";c.strokeRect(64,y,W-128,224);c.fillStyle="#F8FAFC";c.font="800 30px system-ui,sans-serif";c.fillText(`Semana de ${fmtMesAno(an.d)} (${an.d})`,88,y+48);c.textAlign="right";c.fillStyle="#22D3EE";c.font="700 26px ui-monospace,monospace";c.fillText(`${an.sim}% parecido`,W-88,y+48);c.textAlign="left";c.fillStyle="#94A3B8";c.font="600 18px ui-monospace,monospace";c.fillText("O QUE VEIO 1 MÊS DEPOIS:",88,y+92);const deps=Object.values(an.depois||{}).slice(0,5);const dw=(W-176)/Math.max(1,deps.length);deps.forEach((p,idx)=>{const px=88+idx*dw;c.fillStyle="#94A3B8";c.font="700 18px system-ui,sans-serif";c.fillText(p.n,px,y+138);c.fillStyle=p.s4>=0?"#34D399":"#F87171";c.font="800 32px ui-monospace,monospace";c.fillText(sinal(p.s4,1),px,y+184)});y+=248}c.fillStyle="#64748B";c.font="500 20px ui-monospace,monospace";c.fillText("diariodetrader · máquina do tempo · passado não garante retorno futuro",64,H-56);return cv.toDataURL("image/png")}d.addEventListener("click",async ev=>{const el=ev.target?.closest?.("[data-ext-sel],[data-ext-grp],[data-ext-refresh],[data-ext-png],[data-ext-tg],[data-ext-copy],[data-mt-modo],[data-mt-cat],[data-mt-ev],[data-mt-back],[data-mt-ciclo],[data-mt-fase],[data-mt-aurea],[data-mt-ev-png],[data-mt-ev-tg],[data-mt-an-png],[data-mt-an-tg],[data-mh-grp],[data-mh-aj],[data-mh-val],[data-mh-png],[data-mh-tg],[data-mh-retry],[data-set-preset],[data-set-mbar],[data-set-mlin],[data-set-go],[data-set-png],[data-set-tg],[data-set-retry],[data-vc-png],[data-vc-tg],[data-vc-retry],[data-cm-step],[data-cm-refresh],[data-cm-png],[data-cm-tg],[data-bc-tab],[data-bc-form],[data-bc-pre-save],[data-bc-pos-save],[data-bc-del],[data-bc-png],[data-bc-tg]");if(!el)return;ev.preventDefault();if(el.dataset.mtModo){ST.modo=el.dataset.mtModo;ST.evSel="";repinta();return}if(el.dataset.bcTab){ST.bcTab=BC_NOMES[el.dataset.bcTab]?el.dataset.bcTab:"COPOM";ST.bcForm="";repinta();return}if("bcForm"in el.dataset){ST.bcForm=el.dataset.bcForm||"";repinta();return}if(el.dataset.bcPreSave){const bc=BC_NOMES[ST.bcTab]?ST.bcTab:"COPOM";const dataReuniao=d.getElementById("bc-pre-data")?.value||(new Date).toISOString().slice(0,10);const decisao=(d.getElementById("bc-pre-dec")?.value||"").trim();const placar=(d.getElementById("bc-pre-plc")?.value||"").trim();if(!decisao){w.toast?.("Informe a decisão esperada (ex.: manter).");return}const novo={id:`${bc.toLowerCase()}-${Date.now()}`,banco:bc,local:true,dataReuniao:dataReuniao,prev:{decisao:decisao,placar:placar,argumentos:(d.getElementById("bc-pre-arg")?.value||"").trim(),gatilhos:(d.getElementById("bc-pre-gat")?.value||"").trim(),tom:(d.getElementById("bc-pre-tom")?.value||"").trim(),travadoEm:(new Date).toISOString()},real:null};const arr=lerBcLocal().filter(x=>!(x.banco===bc&&x.dataReuniao===dataReuniao));arr.unshift(novo);salvarBcLocal(arr);ST.bcForm="";repinta();w.toast?.("Pré-reunião travada com data/hora atual.");return}if(el.dataset.bcPosSave){const bc=BC_NOMES[ST.bcTab]?ST.bcTab:"COPOM";const decisao=(d.getElementById("bc-pos-dec")?.value||"").trim();const placar=(d.getElementById("bc-pos-plc")?.value||"").trim();const divulgadoEm=(d.getElementById("bc-pos-dt")?.value||"").trim()||(new Date).toISOString();const arr=lerBcLocal();const alvo=arr.find(x=>x.banco===bc);if(!alvo){w.toast?.("Salve primeiro a pré-reunião.");return}alvo.real={decisao:decisao,placar:placar,divulgadoEm:divulgadoEm,argumentos:(d.getElementById("bc-pos-arg")?.value||"").trim(),tom:(d.getElementById("bc-pos-tom")?.value||"").trim()};salvarBcLocal(arr);ST.bcForm="";repinta();const sc=pontuarBcPorCodigo(alvo.prev,alvo.real);w.toast?.(`Pontuado por código: decisão ${BC_SCORE_META[sc.decisaoScore].lbl} · placar ${BC_SCORE_META[sc.placarScore].lbl}.`);return}if(el.dataset.bcDel){salvarBcLocal(lerBcLocal().filter(x=>x.id!==el.dataset.bcDel));ST.bcForm="";repinta();w.toast?.("Registro local removido.");return}if(el.dataset.bcPng||el.dataset.bcTg){const bc=BC_NOMES[ST.bcTab]?ST.bcTab:"COPOM";const rec=bcListaBanco(bc)[0];if(!rec){w.toast?.("Nenhum registro para gerar card.");return}const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.bcTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardBcScorecardPng(bc,rec);const nomeArq=`placar-${bc.toLowerCase()}-${rec.dataReuniao||(new Date).toISOString().slice(0,10)}.png`;if(el.dataset.bcPng){await baixarOuCompartilharPng(dataUrl,nomeArq,`Placar ${bc}`)}else{const sc=rec.real?pontuarBcPorCodigo(rec.prev,rec.real):null;const cap=`🏛 <b>Placar ${bc} · ${esc(rec.dataReuniao||"")}</b>\nPrevisto: ${esc(rec.prev?.decisao||"—")} (${esc(rec.prev?.placar||"—")})${rec.real?`\nRealizado: ${esc(rec.real.decisao||"—")} (${esc(rec.real.placar||"—")})\nDecisão: <b>${BC_SCORE_META[sc.decisaoScore].lbl}</b> · Placar: <b>${BC_SCORE_META[sc.placarScore].lbl}</b>`:"\n<i>Pré-reunião travada — aguardando decisão.</i>"}`;const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`bc-card-${Date.now()}`,tipo:"placar_bc",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:nomeArq,caption:cap.slice(0,980)})}).then(res=>res.json());w.toast?.(r?.ok?`Card ${bc} enviado no Telegram!`:"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card do placar.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.cmStep!=null){ST.cmStep=Number(el.dataset.cmStep)||0;repinta();return}if(el.dataset.cmRefresh){await carregarCadeiaMacro(true);return}if(el.dataset.cmPng||el.dataset.cmTg){if(!ST.cmDados)await carregarCadeiaMacro(false);const cm=calcCadeiaMacro(ST.dados||{indices:[],anomalias:[]});const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.cmTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardCadeiaMacroPng(ST.dados||{},cm);const nomeArq=`cadeia-macro-${(new Date).toISOString().slice(0,10)}.png`;if(el.dataset.cmPng){await baixarOuCompartilharPng(dataUrl,nomeArq,"Cadeia de Transmissão Macro")}else{const ic=s=>s==="folgado"?"🟢":s==="normal"?"🟡":s==="aperto"?"🔴":"⚪";const linhas=cm.steps.map(s=>`${ic(s.status)} ${s.num}. ${s.title}: ${(CM_ST[s.status]||CM_ST.nd).lbl}`).join("\n");const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`cm-card-${Date.now()}`,tipo:"cadeia_macro",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:nomeArq,caption:`📡 <b>Cadeia de Transmissão Macro</b>\nRegime: <b>${esc(cm.regime)}</b>\n\n${linhas}\n\n💡 ${esc(cm.headline)}\n🎯 Virada: ${esc(cm.flip)}`.slice(0,980)})}).then(res=>res.json());w.toast?.(r?.ok?"Card da Cadeia Macro enviado no Telegram!":"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card da Cadeia Macro.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.mhGrp){ST.marcosGrp=el.dataset.mhGrp;repinta();return}if(el.dataset.mhAj){ST.marcosAjuste=el.dataset.mhAj==="nominal"?"nominal":"descontado";repinta();return}if(el.dataset.mhVal){ST.valSel=el.dataset.mhVal;repinta();return}if(el.dataset.mhRetry){carregarMarcosV1552(true);return}if(el.dataset.vcRetry){carregarValuationCrisesV1579(true);return}if(el.dataset.vcPng||el.dataset.vcTg){const vc=ST.vcDados;const lv=calcValuationLiveV1579(vc);if(!vc||!lv){w.toast?.("Estudo Vivo ainda carregando.");return}const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.vcTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardValuationCrisesPng(vc,lv);const nomeArq=`estudo-vivo-pl-b3-${(new Date).toISOString().slice(0,10)}.png`;if(el.dataset.vcPng){await baixarOuCompartilharPng(dataUrl,nomeArq,"Estudo Vivo Valuation B3")}else{const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`vc-card-${Date.now()}`,tipo:"valuation_crises_b3",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:nomeArq,caption:`📊 <b>Estudo Vivo P/L & Crises B3</b>\nIBOV ${nBr(lv.ibov,0)} (${nBr(lv.dd,1)}%) · P/L Cheio ${nBr(lv.plCheio,2)}x · Ex-Comm ${nBr(lv.plEx,2)}x · ERP +${nBr(lv.erp,2)} p.p.`.slice(0,980)})}).then(res=>res.json());w.toast?.(r?.ok?"Card do Estudo Vivo enviado no Telegram!":"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card do Estudo Vivo.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.setRetry){carregarCvmSetorialV1552(true);return}if(el.dataset.mhPng||el.dataset.mhTg){if(!ST.marcosDados)return;const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.mhTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardMarcosPng(ST.marcosDados);const nomeArq=`marcos-historicos-${ST.marcosAjuste}-${(new Date).toISOString().slice(0,10)}.png`;if(el.dataset.mhPng){await baixarOuCompartilharPng(dataUrl,nomeArq,"Marcos Históricos & Valuation")}else{const top=marcosListaAtiva(ST.marcosDados).filter(a=>a.destaque).slice(0,5);const modoTg=ST.marcosAjuste==="nominal"?"Não descontado (nominal)":"Descontado (proventos)";const resumo=top.map(a=>`• <b>${esc(a.n)}</b>: ${esc(a.rotulo)}`).join("\n");const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`mh-card-${Date.now()}`,tipo:"marcos_historicos",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:nomeArq,caption:`🎯 <b>Marcos Históricos & Valuation</b> · ${modoTg}${resumo?`\n${resumo}`:""}`.slice(0,980)})}).then(res=>res.json());w.toast?.(r?.ok?"Card de Marcos enviado no Telegram!":"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card de Marcos.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.setPng||el.dataset.setTg){const{anos:anos,empresas:empresas}=resolverEmpresasSetoriaisV1554();if(!empresas.length){w.toast?.("Nenhuma empresa encontrada para gerar card.");return}const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.setTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardSetorialPng(empresas,anos,ST.setMetricaBarra,ST.setMetricaLinha);const slug=empresas.map(e=>e.tk).join("-").toLowerCase().slice(0,40);const nomeArq=`comparativo-setorial-${slug||"cvm"}.png`;if(el.dataset.setPng){await baixarOuCompartilharPng(dataUrl,nomeArq,"Comparativo Setorial CVM")}else{const listaTks=empresas.map(e=>e.tk).join(", ");const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`set-card-${Date.now()}`,tipo:"comparativo_setorial",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:nomeArq,caption:`📊 <b>Comparativo Setorial CVM (${esc(listaTks)})</b>\nBalanços oficiais CVM DFP (2021–2025).`.slice(0,980)})}).then(res=>res.json());w.toast?.(r?.ok?"Comparativo enviado no Telegram!":"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card setorial.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.setPreset){const p=PRESETS_SETORIAIS[el.dataset.setPreset];if(p){ST.setPreset=el.dataset.setPreset;ST.setTickers=p.tks;repinta()}return}if(el.dataset.setMbar){ST.setMetricaBarra=el.dataset.setMbar;repinta();return}if(el.dataset.setMlin){ST.setMetricaLinha=el.dataset.setMlin;repinta();return}if(el.dataset.setGo){const inp=d.getElementById("set1552-inp");if(inp){ST.setTickers=inp.value;ST.setPreset="";repinta()}return}if(el.dataset.mtCat){ST.evCat=el.dataset.mtCat;ST.evSel="";repinta();return}if(el.dataset.mtEv){ST.evSel=el.dataset.mtEv;repinta();return}if(el.dataset.mtBack){ST.evSel="";repinta();return}if(el.dataset.mtCiclo){ST.cicloTab=el.dataset.mtCiclo;ST.cicloSel="";repinta();return}if(el.dataset.mtFase){ST.cicloSel=el.dataset.mtFase;repinta();return}if(el.dataset.mtEvPng||el.dataset.mtEvTg){const evObj=(ST.dados?.maquina?.eventos||[]).find(x=>x.id===(el.dataset.mtEvPng||el.dataset.mtEvTg));if(!evObj)return;const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.mtEvTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardEventoPng(evObj);if(el.dataset.mtEvPng){await baixarOuCompartilharPng(dataUrl,`maquina-tempo-${evObj.id}.png`,evObj.titulo)}else{const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`mt-ev-${evObj.id}-${Date.now()}`,tipo:"maquina_tempo",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:`maquina-tempo-${evObj.id}.png`,caption:`⏳ <b>Máquina do Tempo · ${esc(evObj.titulo)}</b> (${esc(fmtMesAno(evObj.d))})\n${esc(evObj.resumo)}`.slice(0,980)})}).then(res=>res.json());w.toast?.(r?.ok?"Evento enviado no Telegram!":"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.mtAnPng||el.dataset.mtAnTg){if(!ST.dados)return;const txt0=el.textContent;el.disabled=true;el.textContent=el.dataset.mtAnTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardAnalogiaPng(ST.dados);if(el.dataset.mtAnPng){await baixarOuCompartilharPng(dataUrl,`hoje-vs-passado-${(new Date).toISOString().slice(0,10)}.png`,"Máquina do Tempo · Hoje × Passado")}else{const an0=ST.dados?.maquina?.hojeVsPassado?.[0];const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`mt-an-${Date.now()}`,tipo:"maquina_tempo",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:`hoje-vs-passado-${(new Date).toISOString().slice(0,10)}.png`,caption:`⏳ <b>Máquina do Tempo · Hoje × Passado</b>${an0?.d?`\nSemana mais parecida: <b>${esc(an0.d)}</b> (${esc(an0.sim)}%)`:""}`})}).then(res=>res.json());w.toast?.(r?.ok?"Comparativo enviado no Telegram!":"Falha ao enviar ao Telegram.")}}catch{w.toast?.("Erro ao gerar card.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.mtAurea){const D=ST.dados||{};const M=D.maquina||{};const linhasT=(D.indices||[]).map(x=>`- ${x.titulo}: ${nBr(x.valor,1)} pts, percentil ${nBr(x.percentil,0)} da série desde ${String(x.serie?.[0]?.d||"").slice(0,4)||"?"} (${x.status?.rot||""})`).join("\n");const linhasC=["selic","fed"].map(k=>M.ciclos?.[k]).filter(Boolean).map(c=>`- ${c.nome}: ${c.taxaAtual} · ${c.statusAtual} (fonte: ${c.fonte||"n/d"})`).join("\n");const linhasH=(M.hojeVsPassado||[]).map(c=>`- Semana ${c.d}: ${c.sim}% parecida (distância média ${nBr(c.distPct,1)} p.p. de percentil). 1 mês depois: `+Object.values(c.depois||{}).map(x=>`${x.n} ${sinal(x.s4,1)}`).join(", ")).join("\n");const linhasU=(M.ultimaVez||[]).map(u=>`- ${u.titulo} (${u.nCasos} casos): `+u.linhas.map(l=>`${l.ativo} 1 sem ${sinal(l.s1,2)}, 1 mês ${sinal(l.s4,1)}`).join("; ")).join("\n");const prompt=`Leitura da Máquina do Tempo (dados calculados pelo app; use só estes números).\n\nTermômetros de estresse hoje:\n${linhasT}\n\nJuros:\n${linhasC}\n\n`+`Semanas históricas mais parecidas (amostra de 3, não é probabilidade):\n${linhasH||"- indisponível"}\n\nReação média a choques macro:\n${linhasU||"- indisponível"}\n\n`+`Explique em português simples: 1) o que o regime atual indica para WIN/WDO e para a gestão de risco; 2) o que as semanas parecidas mostram e o que as diferencia de hoje; `+`3) cenários condicionais com o que confirmaria e o que invalidaria cada um. Deixe claro que a amostra é pequena e não invente números.`;if(typeof w.DiarioConselhoIA==="function")w.DiarioConselhoIA("dalio","Máquina do Tempo · Áurea",prompt);else{try{await navigator.clipboard.writeText(prompt);w.toast?.("A Áurea não carregou: a leitura foi copiada para colar no chat.")}catch{w.toast?.("A Áurea não carregou agora. Tente de novo em instantes.")}}return}if(el.dataset.extSel){ST.selId=el.dataset.extSel;repinta();return}if(el.dataset.extGrp){ST.grp=el.dataset.extGrp;repinta();return}if(el.dataset.extRefresh){el.disabled=true;el.textContent="Atualizando…";try{await Promise.all([carregar(true),carregarMarcosV1552(true),carregarCvmSetorialV1552(true),carregarValuationCrisesV1579(true)]);w.toast?.("Dados atualizados!")}catch{w.toast?.("Falha ao atualizar alguns dados.")}finally{el.disabled=false;repinta()}return}const idx=(ST.dados?.indices||[]).find(x=>x.id===(el.dataset.extPng||el.dataset.extTg||el.dataset.extCopy));if(!idx)return;if(el.dataset.extCopy){const txt=`${idx.titulo.toUpperCase()}\n\n${(idx.texto||[]).join("\n\n")}`;try{await navigator.clipboard.writeText(txt);w.toast?.("Análise copiada!")}catch{w.toast?.("Não foi possível copiar.")}return}if(el.dataset.extPng){const txt0=el.textContent;el.disabled=true;el.textContent="Gerando PNG…";try{const dataUrl=await gerarCardPng(idx);await baixarOuCompartilharPng(dataUrl,`extremos-${idx.id}-${(new Date).toISOString().slice(0,10)}.png`,idx.titulo)}catch{w.toast?.("Erro ao gerar PNG.")}finally{el.disabled=false;el.textContent=txt0}return}if(el.dataset.extTg){const txt0=el.textContent;el.disabled=true;el.textContent="Enviando…";try{const dataUrl=await gerarCardPng(idx);const pngBase64=dataUrl.replace(/^data:image\/png;base64,/,"");const r=await fetch(API+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`ext-${idx.id}-${Date.now()}`,tipo:"extremo_historico",forcar:true,pngBase64:pngBase64,filename:`extremos-${idx.id}.png`,caption:`<b>🔥 ${esc(idx.titulo)}</b> · ${nBr(idx.valor,1)}${esc(idx.unidade||"")} (${esc(idx.status?.rot||"")})`,payload:{titulo:idx.titulo,valor:idx.valor,unidade:idx.unidade,status:idx.status?.rot,percentil:idx.percentil,precoTxt:idx.precoTxt,texto:idx.texto}})}).then(res=>res.json());el.textContent=r?.ok?"✓ Enviado!":"Erro";w.toast?.(r?.ok?"Gráfico e análise enviados no Telegram!":"Falha ao enviar ao Telegram.")}catch{el.textContent="Erro"}finally{setTimeout(()=>{el.disabled=false;el.textContent=txt0},2600)}}});w.DiarioExtremos=Object.freeze({view:view,carregar:carregar,repinta:repinta})})(window,document);
;
/* === mapa-calor-v1599.js === */
/* Gerado de src/market/mapa-calor-v1599.js · SHA256 10a944b4fb80a2fb6c043549e8f3322d92e0505a4ffc395ca3c263e1d2d72dd2 */
(function(root,doc){"use strict";if(!doc||root.DiarioMapaCalor)return;const WORKER_BASE="https://diario-trader.lucianosilva43567.workers.dev";const BINANCE_WS="wss://stream.binance.com:9443/stream?streams=";const BINANCE_REST="https://api.binance.com/api/v3/ticker/24hr?symbols=";const SETORES=[{id:"b3-bancos",market:"BR",label:"B3 · BANCOS & FINANÇAS",ativos:[{tk:"ITUB4",nome:"Itaú Unibanco",w:26},{tk:"BBAS3",nome:"Banco do Brasil",w:20},{tk:"BBDC4",nome:"Bradesco",w:18},{tk:"BPAC11",nome:"BTG Pactual",w:17},{tk:"ITSA4",nome:"Itaúsa",w:14},{tk:"B3SA3",nome:"B3",w:14},{tk:"SANB11",nome:"Santander BR",w:12},{tk:"BBSE3",nome:"BB Seguridade",w:11},{tk:"CXSE3",nome:"Caixa Seguridade",w:10},{tk:"IRBR3",nome:"IRB Re",w:8}]},{id:"b3-petroleo",market:"BR",label:"B3 · PETRÓLEO, GÁS & BIO",ativos:[{tk:"PETR4",nome:"Petrobras PN",w:32},{tk:"PETR3",nome:"Petrobras ON",w:24},{tk:"PRIO3",nome:"PRIO",w:16},{tk:"VBBR3",nome:"Vibra",w:12},{tk:"UGPA3",nome:"Ultrapar",w:11},{tk:"CSAN3",nome:"Cosan",w:10},{tk:"BRAV3",nome:"Brava Energia",w:9},{tk:"RECV3",nome:"PetroRecôncavo",w:8}]},{id:"b3-mineracao",market:"BR",label:"B3 · MINERAÇÃO & SIDER.",ativos:[{tk:"VALE3",nome:"Vale",w:34},{tk:"GGBR4",nome:"Gerdau",w:18},{tk:"CSNA3",nome:"CSN",w:13},{tk:"CMIN3",nome:"CSN Mineração",w:12},{tk:"GOAU4",nome:"Metal. Gerdau",w:11},{tk:"USIM5",nome:"Usiminas",w:10},{tk:"CBAV3",nome:"CBA",w:8},{tk:"AURA33",nome:"Aura Minerals",w:8}]},{id:"b3-energia",market:"BR",label:"B3 · ENERGIA & SANEAM.",ativos:[{tk:"AXIA3",nome:"Axia Energia ON",w:24},{tk:"EQTL3",nome:"Equatorial",w:19},{tk:"SBSP3",nome:"Sabesp",w:18},{tk:"ENEV3",nome:"Eneva",w:13},{tk:"CPLE3",nome:"Copel ON",w:12},{tk:"CMIG4",nome:"Cemig",w:12},{tk:"ENGI11",nome:"Energisa",w:11},{tk:"EGIE3",nome:"Engie Brasil",w:11},{tk:"CPFE3",nome:"CPFL Energia",w:10},{tk:"TAEE11",nome:"Taesa",w:10},{tk:"AURE3",nome:"Auren Energia",w:9},{tk:"SAPR11",nome:"Sanepar",w:8}]},{id:"b3-consumo",market:"BR",label:"B3 · CONSUMO & VAREJO",ativos:[{tk:"ABEV3",nome:"Ambev",w:26},{tk:"RADL3",nome:"Raia Drogasil",w:19},{tk:"ASAI3",nome:"Assaí",w:15},{tk:"LREN3",nome:"Lojas Renner",w:15},{tk:"SMFT3",nome:"Smart Fit",w:14},{tk:"MGLU3",nome:"Magalu",w:12},{tk:"VIVA3",nome:"Vivara",w:11},{tk:"CEAB3",nome:"C&A",w:10},{tk:"ALPA4",nome:"Alpargatas",w:9},{tk:"NATU3",nome:"Natura",w:9}]},{id:"b3-industria",market:"BR",label:"B3 · INDÚSTRIA & TRANSP.",ativos:[{tk:"WEGE3",nome:"WEG",w:28},{tk:"EMBJ3",nome:"Embraer",w:20},{tk:"RENT3",nome:"Localiza",w:17},{tk:"RAIL3",nome:"Rumo",w:15},{tk:"MOTV3",nome:"Motiva",w:13},{tk:"POMO4",nome:"Marcopolo",w:11},{tk:"ECOR3",nome:"EcoRodovias",w:9},{tk:"TUPY3",nome:"Tupy",w:9},{tk:"AZUL3",nome:"Azul",w:8}]},{id:"b3-agro",market:"BR",label:"B3 · AGRO, PROTEÍNA & PAPEL",ativos:[{tk:"SUZB3",nome:"Suzano",w:25},{tk:"KLBN11",nome:"Klabin",w:19},{tk:"JBSS32",nome:"JBS (BDR)",w:22},{tk:"MBRF3",nome:"MBRF Global Foods",w:20},{tk:"BEEF3",nome:"Minerva",w:11},{tk:"SLCE3",nome:"SLC Agrícola",w:11},{tk:"SMTO3",nome:"São Martinho",w:10}]},{id:"b3-saude",market:"BR",label:"B3 · SAÚDE & EDUCAÇÃO",ativos:[{tk:"RDOR3",nome:"Rede D'Or",w:26},{tk:"HAPV3",nome:"Hapvida",w:19},{tk:"HYPE3",nome:"Hypera",w:16},{tk:"FLRY3",nome:"Fleury",w:13},{tk:"COGN3",nome:"Cogna",w:11},{tk:"YDUQ3",nome:"Yduqs",w:10}]},{id:"b3-imob",market:"BR",label:"B3 · CONSTRUÇÃO & SHOPPINGS",ativos:[{tk:"CYRE3",nome:"Cyrela",w:22},{tk:"MULT3",nome:"Multiplan",w:20},{tk:"ALOS3",nome:"Allos",w:17},{tk:"IGTI11",nome:"Iguatemi",w:15},{tk:"DIRR3",nome:"Direcional",w:14},{tk:"MRVE3",nome:"MRV",w:12},{tk:"EZTC3",nome:"EZTEC",w:11}]},{id:"b3-tech",market:"BR",label:"B3 · TELECOM & TECH BR",ativos:[{tk:"VIVT3",nome:"Vivo",w:28},{tk:"TIMS3",nome:"TIM",w:22},{tk:"TOTS3",nome:"Totvs",w:22},{tk:"INTB3",nome:"Intelbras",w:14},{tk:"LWSA3",nome:"LWSA",w:11}]},{id:"us-bigtech",market:"US",label:"EUA · BIG TECH & IA",ativos:[{tk:"NVDA",nome:"NVIDIA",w:24},{tk:"AAPL",nome:"Apple",w:23},{tk:"MSFT",nome:"Microsoft",w:22},{tk:"AMZN",nome:"Amazon",w:19},{tk:"GOOGL",nome:"Alphabet",w:18},{tk:"META",nome:"Meta",w:17},{tk:"AVGO",nome:"Broadcom",w:15},{tk:"ORCL",nome:"Oracle",w:13},{tk:"NOW",nome:"ServiceNow",w:11},{tk:"IBM",nome:"IBM",w:10}]},{id:"us-semi",market:"US",label:"EUA · SEMICOND. & CLOUD",ativos:[{tk:"TSM",nome:"TSMC",w:24},{tk:"AMD",nome:"AMD",w:19},{tk:"QCOM",nome:"Qualcomm",w:16},{tk:"PLTR",nome:"Palantir",w:16},{tk:"CRM",nome:"Salesforce",w:15},{tk:"TXN",nome:"Texas Instr.",w:14},{tk:"MU",nome:"Micron",w:14},{tk:"AMAT",nome:"Applied Mat.",w:13},{tk:"LRCX",nome:"Lam Research",w:12},{tk:"KLAC",nome:"KLA Corp",w:11},{tk:"INTC",nome:"Intel",w:11},{tk:"SNOW",nome:"Snowflake",w:10}]},{id:"us-consumo",market:"US",label:"EUA · CONSUMO, VAREJO & AUTO",ativos:[{tk:"TSLA",nome:"Tesla",w:26},{tk:"WMT",nome:"Walmart",w:22},{tk:"COST",nome:"Costco",w:19},{tk:"HD",nome:"Home Depot",w:17},{tk:"PG",nome:"Procter & G.",w:16},{tk:"KO",nome:"Coca-Cola",w:15},{tk:"PEP",nome:"PepsiCo",w:14},{tk:"MCD",nome:"McDonald's",w:14},{tk:"LOW",nome:"Lowe's",w:12},{tk:"NKE",nome:"Nike",w:11},{tk:"SBUX",nome:"Starbucks",w:11},{tk:"TGT",nome:"Target",w:10}]},{id:"us-saude",market:"US",label:"EUA · SAÚDE & FARMA",ativos:[{tk:"LLY",nome:"Eli Lilly",w:28},{tk:"UNH",nome:"UnitedHealth",w:22},{tk:"JNJ",nome:"Johnson & J.",w:19},{tk:"ABBV",nome:"AbbVie",w:17},{tk:"MRK",nome:"Merck",w:15},{tk:"TMO",nome:"Thermo Fisher",w:14},{tk:"ABT",nome:"Abbott",w:13},{tk:"ISRG",nome:"Intuitive Surg.",w:12},{tk:"AMGN",nome:"Amgen",w:12},{tk:"PFE",nome:"Pfizer",w:11}]},{id:"us-fin",market:"US",label:"EUA · FINANCEIRO & PAGAM.",ativos:[{tk:"JPM",nome:"JPMorgan",w:26},{tk:"V",nome:"Visa",w:22},{tk:"MA",nome:"Mastercard",w:20},{tk:"BAC",nome:"Bank of America",w:18},{tk:"WFC",nome:"Wells Fargo",w:16},{tk:"GS",nome:"Goldman Sachs",w:15},{tk:"MS",nome:"Morgan Stanley",w:14},{tk:"BLK",nome:"BlackRock",w:14},{tk:"AXP",nome:"American Exp.",w:13},{tk:"C",nome:"Citigroup",w:12},{tk:"SCHW",nome:"Charles Schwab",w:11},{tk:"COIN",nome:"Coinbase",w:11}]},{id:"us-energia",market:"US",label:"EUA · ENERGIA & INDÚSTRIA",ativos:[{tk:"XOM",nome:"ExxonMobil",w:26},{tk:"CVX",nome:"Chevron",w:21},{tk:"GE",nome:"GE Aerospace",w:19},{tk:"CAT",nome:"Caterpillar",w:18},{tk:"RTX",nome:"RTX Corp",w:16},{tk:"UNP",nome:"Union Pacific",w:15},{tk:"HON",nome:"Honeywell",w:14},{tk:"COP",nome:"ConocoPhillips",w:14},{tk:"BA",nome:"Boeing",w:13},{tk:"SLB",nome:"SLB",w:11}]},{id:"us-midia",market:"US",label:"EUA · MÍDIA, CYBER & GROWTH",ativos:[{tk:"NFLX",nome:"Netflix",w:24},{tk:"DIS",nome:"Disney",w:19},{tk:"UBER",nome:"Uber",w:18},{tk:"PANW",nome:"Palo Alto",w:16},{tk:"CRWD",nome:"CrowdStrike",w:15},{tk:"SHOP",nome:"Shopify",w:15},{tk:"MELI",nome:"MercadoLibre",w:15},{tk:"SPOT",nome:"Spotify",w:14},{tk:"ABNB",nome:"Airbnb",w:13},{tk:"MSTR",nome:"Strategy",w:13}]},{id:"cr-majors",market:"CRYPTO",label:"CRIPTO · MAJORS 24H",ativos:[{tk:"BTC",pair:"BTCUSDT",nome:"Bitcoin",w:30},{tk:"ETH",pair:"ETHUSDT",nome:"Ethereum",w:23},{tk:"SOL",pair:"SOLUSDT",nome:"Solana",w:17},{tk:"BNB",pair:"BNBUSDT",nome:"BNB",w:15},{tk:"XRP",pair:"XRPUSDT",nome:"XRP",w:14},{tk:"ADA",pair:"ADAUSDT",nome:"Cardano",w:12},{tk:"TRX",pair:"TRXUSDT",nome:"TRON",w:11},{tk:"TON",pair:"TONUSDT",nome:"Toncoin",w:11},{tk:"BCH",pair:"BCHUSDT",nome:"Bitcoin Cash",w:10}]},{id:"cr-defi",market:"CRYPTO",label:"CRIPTO · DEFI & ORÁCULOS",ativos:[{tk:"LINK",pair:"LINKUSDT",nome:"Chainlink",w:24},{tk:"AAVE",pair:"AAVEUSDT",nome:"Aave",w:20},{tk:"UNI",pair:"UNIUSDT",nome:"Uniswap",w:17},{tk:"ENA",pair:"ENAUSDT",nome:"Ethena",w:15},{tk:"PENDLE",pair:"PENDLEUSDT",nome:"Pendle",w:14},{tk:"LDO",pair:"LDOUSDT",nome:"Lido",w:13},{tk:"INJ",pair:"INJUSDT",nome:"Injective",w:13},{tk:"MKR",pair:"MKRUSDT",nome:"Maker",w:12},{tk:"CRV",pair:"CRVUSDT",nome:"Curve",w:11}]},{id:"cr-l1",market:"CRYPTO",label:"CRIPTO · LAYER 1 & LAYER 2",ativos:[{tk:"SUI",pair:"SUIUSDT",nome:"Sui",w:22},{tk:"AVAX",pair:"AVAXUSDT",nome:"Avalanche",w:20},{tk:"NEAR",pair:"NEARUSDT",nome:"Near",w:17},{tk:"APT",pair:"APTUSDT",nome:"Aptos",w:15},{tk:"ARB",pair:"ARBUSDT",nome:"Arbitrum",w:14},{tk:"OP",pair:"OPUSDT",nome:"Optimism",w:13},{tk:"DOT",pair:"DOTUSDT",nome:"Polkadot",w:13},{tk:"ATOM",pair:"ATOMUSDT",nome:"Cosmos",w:12},{tk:"SEI",pair:"SEIUSDT",nome:"Sei",w:11}]},{id:"cr-ai",market:"CRYPTO",label:"CRIPTO · IA, RWA & ALTA BETA",ativos:[{tk:"ONDO",pair:"ONDOUSDT",nome:"Ondo",w:20},{tk:"RENDER",pair:"RENDERUSDT",nome:"Render",w:19},{tk:"FET",pair:"FETUSDT",nome:"Fetch AI",w:17},{tk:"TAO",pair:"TAOUSDT",nome:"Bittensor",w:17},{tk:"DOGE",pair:"DOGEUSDT",nome:"Dogecoin",w:20},{tk:"PEPE",pair:"PEPEUSDT",nome:"Pepe",w:16},{tk:"SHIB",pair:"SHIBUSDT",nome:"Shiba Inu",w:14},{tk:"WIF",pair:"WIFUSDT",nome:"dogwifhat",w:13},{tk:"TIA",pair:"TIAUSDT",nome:"Celestia",w:13}]}];const KNOWN_SET=new Set(SETORES.flatMap(s=>s.ativos.map(a=>a.tk)));const ALL_CRYPTO_PAIRS=SETORES.filter(s=>s.market==="CRYPTO").flatMap(s=>s.ativos.map(a=>a.pair)).filter(Boolean);const isDesktopInicial=()=>typeof root.innerWidth==="number"?root.innerWidth>=1024:false;const st={filtro:"ALL",densidade:isDesktopInicial()?"ALL":"TOP",busca:"",modoTV:false,quotes:new Map,extrasBR:new Map,extrasUS:new Map,fontesAtivas:new Set,ws:null,timer:null,lastFetch:0,busy:false,cssInjetado:false,largura:0,porLinhaUsado:0};const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));const num=v=>{if(typeof v==="number")return Number.isFinite(v)?v:null;if(typeof v==="string"&&v.trim()!==""){const n=Number(v.replace(",","."));return Number.isFinite(n)?n:null}return null};const fmtChg=v=>{if(!Number.isFinite(v))return"—";const s=v>0?"+":v<0?"−":"";return s+Math.abs(v).toFixed(2).replace(".",",")+"%"};const fmtPx=(v,mkt)=>{if(!Number.isFinite(v)||v<=0)return"";const dec=mkt==="CRYPTO"?v<.01?6:v<2?4:2:2;const pre=mkt==="BR"?"R$ ":"$";return pre+v.toLocaleString("pt-BR",{minimumFractionDigits:dec,maximumFractionDigits:dec})};function corTile(chg,mkt){if(!Number.isFinite(chg))return{bg:"#1a2230",fg:"#9aa7b8",bd:"rgba(148,163,184,.18)"};const cap=mkt==="CRYPTO"?6:3.5;const t=Math.max(-1,Math.min(1,chg/cap));if(Math.abs(chg)<.08)return{bg:"#262f3f",fg:"#e2e8f0",bd:"rgba(148,163,184,.22)"};if(t>0){const a=.24+t*.62;return{bg:`rgba(16, 185, 129, ${a.toFixed(2)})`,fg:t>.45?"#ecfdf5":"#d1fae5",bd:`rgba(52, 211, 153, ${(.28+t*.4).toFixed(2)})`}}const a=.24+Math.abs(t)*.62;return{bg:`rgba(239, 68, 68, ${a.toFixed(2)})`,fg:Math.abs(t)>.45?"#fef2f2":"#fee2e2",bd:`rgba(248, 113, 113, ${(.28+Math.abs(t)*.4).toFixed(2)})`}}const CODIGOS_ANTIGOS_BR=new Set(["EMBR3","ELET3","ELET6","CPLE6","BRFS3","JBSS3","MRFG3"]);function registrarExtra(tk,nome,mkt){if(!tk||KNOWN_SET.has(tk))return;if(mkt==="BR"&&CODIGOS_ANTIGOS_BR.has(tk))return;if(mkt==="BR"&&/^[A-Z]{4}(?:3|4|5|6|11)$/.test(tk)&&!st.extrasBR.has(tk)&&st.extrasBR.size<60){st.extrasBR.set(tk,{tk:tk,nome:nome||tk,w:10})}else if(mkt==="US"&&/^[A-Z]{1,5}$/.test(tk)&&!st.extrasUS.has(tk)&&st.extrasUS.size<60){st.extrasUS.set(tk,{tk:tk,nome:nome||tk,w:10})}}function setQuote(tk,px,chg,src,unico){const key=String(tk||"").toUpperCase().replace(/USDT$/,"");if(!key)return false;if(!unico&&st.unico&&st.unico.has(key))return false;const prev=st.quotes.get(key);const p=num(px);const c=num(chg);if(p===null&&c===null)return false;let dir=0;if(prev&&p!==null&&prev.px!==null&&p!==prev.px)dir=p>prev.px?1:-1;else if(prev&&c!==null&&prev.chg!==null&&c!==prev.chg)dir=c>prev.chg?1:-1;st.quotes.set(key,{px:p!==null?p:prev?.px??null,chg:c!==null?c:prev?.chg??null,src:src||prev?.src||"Worker",ts:Date.now(),dir:dir});if(src)st.fontesAtivas.add(src);return dir!==0||!prev}function lerCachesLocais(){let mudou=false;st.unico=new Map;try{const P=root.DiarioPreco;if(P&&typeof P.get==="function")for(const[tk,mk]of acoesDoMapa()){const q=P.get(tk,mk);if(q&&num(q.px)>0)st.unico.set(tk,q)}}catch{}try{const pfSources=[];if(typeof root.CQ==="object"&&root.CQ?.pf)pfSources.push(root.CQ.pf);if(root.TRM?.TR?.profit)pfSources.push(root.TRM.TR.profit);for(const bag of pfSources){for(const[k,row]of Object.entries(bag)){if(!row||String(k).startsWith("@"))continue;const tk=String(row.tk||row.ticker||k).toUpperCase();const px=num(row.px??row.ult);let d1=num(row.d1??row.var);if(d1===null&&px>0&&num(row.fec)>0)d1=(px/num(row.fec)-1)*100;if(px>0||d1!==null){registrarExtra(tk,row.n||row.nome||tk,"BR");if(setQuote(tk,px,d1,"Profit"))mudou=true}}}if(typeof root.TRM?.profitDe==="function"){for(const s of SETORES){if(s.market!=="BR")continue;for(const a of s.ativos){const row=root.TRM.profitDe(a.tk);if(!row)continue;const px=num(row.px??row.ult);let d1=num(row.d1??row.var);if(d1===null&&px>0&&num(row.fec)>0)d1=(px/num(row.fec)-1)*100;if(px>0||d1!==null){if(setQuote(a.tk,px,d1,"Profit"))mudou=true}}}}}catch{}try{const pxMap=root.TRM?.TR?.px||{};for(const s of SETORES){if(s.market!=="US")continue;for(const a of s.ativos){const fh=pxMap["FH:"+a.tk]||root.DiarioFinnhubAnalises?.get?.(a.tk);if(fh&&fh.d1==null&&fh.chg==null&&fh.px>0&&root.FH?.pc?.[a.tk]>0){fh.d1=(fh.px-root.FH.pc[a.tk])/root.FH.pc[a.tk]*100}if(!fh)continue;const px=num(fh.price??fh.px??fh.ult??fh.c);const prev=st.quotes.get(a.tk);let d1=num(fh.change_pct??fh.d1??fh.var);if(d1===null&&px>0&&prev?.px>0&&prev?.chg!==null){const openEst=prev.px/(1+prev.chg/100);if(openEst>0)d1=(px/openEst-1)*100}if(px>0){if(setQuote(a.tk,px,d1,"Finnhub"))mudou=true}}}}catch{}try{const d=root.CQ?.d||{};for(const[aba,bag]of Object.entries(d)){const itens=Array.isArray(bag?.itens)?bag.itens:[];const mkt=aba==="br"?"BR":aba==="us"?"US":null;for(const it of itens){const tk=String(it?.c||it?.tk||it?.ticker||"").toUpperCase().replace(/\.SA$/,"").replace(/-USD$/,"");if(!tk)continue;const px=num(it.px??it.ult??it.p);const d1=num(it.d1??it.var??it.chg);if(px>0||d1!==null){if(mkt)registrarExtra(tk,it.n||it.nome||tk,mkt);if(!st.quotes.has(tk)){if(setQuote(tk,px,d1,"Worker"))mudou=true}}}}}catch{}try{const md=root.DiarioMarketData;if(md&&typeof md.get==="function"){for(const s of SETORES){for(const a of s.ativos){const k=s.market==="CRYPTO"?a.tk+"-USD":a.tk;const q=md.get(k)||md.get(a.tk);if(q&&(num(q.px)>0||num(q.d1??q.chg)!==null)){if(!st.quotes.has(a.tk)||st.quotes.get(a.tk).src==="Worker"){if(setQuote(a.tk,q.px,q.d1??q.chg,q.fonte||"Worker"))mudou=true}}}}}}catch{}try{for(const[tk,q]of st.unico){if(setQuote(tk,q.px,q.d1,q.fonte==="Profit"?"Profit":q.fonte||"Preço único",true))mudou=true}}catch{}return mudou}function acoesDoMapa(){const l=new Map;for(const s of SETORES)if(s.market==="BR"||s.market==="US")for(const a of s.ativos)l.set(a.tk,s.market);for(const tk of st.extrasBR.keys())l.has(tk)||l.set(tk,"BR");for(const tk of st.extrasUS.keys())l.has(tk)||l.set(tk,"US");return[...l.entries()]}async function carregarRemoto(forca){if(st.busy)return;if(!forca&&Date.now()-st.lastFetch<25e3)return;st.busy=true;st.lastFetch=Date.now();try{const brEq=SETORES.filter(s=>s.market==="BR").flatMap(s=>s.ativos.map(a=>a.tk));const usEq=SETORES.filter(s=>s.market==="US").flatMap(s=>s.ativos.map(a=>a.tk));const urlsCot=[];const PU=root.DiarioPreco;const puPedido=PU&&typeof PU.garantir==="function"?Promise.all([PU.garantir([...new Set([...brEq,...st.extrasBR.keys()])],"BR"),PU.garantir([...new Set([...usEq,...st.extrasUS.keys()])],"US")]).catch(()=>null):null;if(!puPedido){for(let i=0;i<brEq.length;i+=50)urlsCot.push(`${WORKER_BASE}/v1/cotacoes-ativos?br=${encodeURIComponent(brEq.slice(i,i+50).join(","))}`);for(let i=0;i<usEq.length;i+=40)urlsCot.push(`${WORKER_BASE}/v1/cotacoes-ativos?us=${encodeURIComponent(usEq.slice(i,i+40).join(","))}`)}const reqs=[fetch(`${WORKER_BASE}/v1/macro?modo=cotacoes&aba=br`,{credentials:"omit",signal:AbortSignal.timeout(8e3)}).then(r=>r.ok?r.json():null).catch(()=>null),fetch(`${WORKER_BASE}/v1/macro?modo=cotacoes&aba=us`,{credentials:"omit",signal:AbortSignal.timeout(8e3)}).then(r=>r.ok?r.json():null).catch(()=>null),fetch(BINANCE_REST+encodeURIComponent(JSON.stringify(ALL_CRYPTO_PAIRS)),{credentials:"omit",signal:AbortSignal.timeout(7e3)}).then(r=>r.ok?r.json():null).catch(()=>null),...urlsCot.map(u=>fetch(u,{credentials:"omit",signal:AbortSignal.timeout(8500)}).then(r=>r.ok?r.json():null).catch(()=>null))];const[mBr,mUs,binArr,...cotLotes]=await Promise.all(reqs);if(puPedido)await puPedido;const ingerirLista=(lista,src,mktExtra)=>{if(!Array.isArray(lista))return;for(const it of lista){const tk=String(it?.c||it?.tk||it?.ticker||it?.symbol||"").toUpperCase().replace(/\.SA$/,"").replace(/-USD$/,"");if(!tk)continue;if(mktExtra)registrarExtra(tk,it.n||it.nome||tk,mktExtra);const prev=st.quotes.get(tk);if(prev&&prev.src==="Profit"&&Date.now()-prev.ts<6e4)continue;setQuote(tk,it.px??it.ult??it.p??it.price,it.d1??it.var??it.chg??it.changePct,src)}};ingerirLista(mBr?.itens,"Worker","BR");ingerirLista(mUs?.itens,"Worker","US");for(const cotAtivos of cotLotes){if(!cotAtivos)continue;if(Array.isArray(cotAtivos.itens))ingerirLista(cotAtivos.itens,"Worker",null);else{const mapa=(cotAtivos.itens&&typeof cotAtivos.itens==="object"?cotAtivos.itens:null)||cotAtivos.cotacoes||cotAtivos.ativos||cotAtivos.dados||(typeof cotAtivos==="object"?cotAtivos:null);if(mapa&&typeof mapa==="object"){for(const[rawTk,v]of Object.entries(mapa)){if(!v||typeof v!=="object")continue;const tk=String(rawTk).replace(/^(?:BR|US):/i,"").toUpperCase();const prev=st.quotes.get(tk);if(prev&&prev.src==="Profit"&&Date.now()-prev.ts<6e4)continue;const pxV=v?.px??v?.ult??v?.p??v?.price??v?.close;const d1V=v?.d1??v?.var??v?.chg??v?.changePct??v?.change;if(pxV!=null||d1V!=null)setQuote(tk,pxV,d1V,"Worker")}}}}if(Array.isArray(binArr)){for(const b of binArr){if(!b?.symbol)continue;setQuote(b.symbol,b.lastPrice,b.priceChangePercent,"Binance")}}const faltaCripto=ALL_CRYPTO_PAIRS.map(p=>p.replace(/USDT$/,"")).filter(tk=>{const q=st.quotes.get(tk);return!q||q.px==null&&q.chg==null});if(faltaCripto.length&&Date.now()-(st.tvTs||0)>=6e4){st.tvTs=Date.now();const tv=await fetch(`${WORKER_BASE}/v1/cripto-tv?s=${encodeURIComponent(faltaCripto.slice(0,40).join(","))}`,{credentials:"omit",signal:AbortSignal.timeout(9e3)}).then(r=>r.ok?r.json():null).catch(()=>null);for(const[tk,q]of Object.entries(tv?.itens||{}))setQuote(tk,q?.px,q?.d1,"TradingView")}lerCachesLocais();atualizarDOM()}finally{st.busy=false}}function iniciarBinanceWS(){if(st.ws||typeof root.WebSocket!=="function")return;try{const streams=ALL_CRYPTO_PAIRS.map(p=>p.toLowerCase()+"@miniTicker").join("/");const ws=new root.WebSocket(BINANCE_WS+streams);st.ws=ws;ws.onmessage=ev=>{if(st.ws!==ws||typeof ev?.data!=="string")return;let msg=null;try{msg=JSON.parse(ev.data)}catch{return}const d=msg?.data||msg;if(!d||d.e!=="24hrMiniTicker"||!d.s)return;const px=num(d.c),op=num(d.o);if(!(px>0)||!(op>0))return;const chg=(px/op-1)*100;if(setQuote(d.s,px,chg,"Binance")){atualizarTileIncremental(d.s.replace(/USDT$/,""))}};ws.onerror=()=>{};ws.onclose=()=>{if(st.ws===ws)st.ws=null}}catch{st.ws=null}}function pararStreams(){if(st.ws){try{st.ws.close()}catch{}st.ws=null}if(st.timer){clearInterval(st.timer);st.timer=null}}function montarSetoresComExtras(){const base=SETORES.slice();if(st.densidade==="ALL"){const comCotacao=m=>[...m.values()].filter(a=>{const q=st.quotes.get(a.tk);return q&&(q.px>0||Number.isFinite(q.chg))});const br=comCotacao(st.extrasBR),us=comCotacao(st.extrasUS);if(br.length)base.push({id:"b3-outros",market:"BR",label:"B3 · OUTROS ATIVOS",ativos:br});if(us.length)base.push({id:"us-outros",market:"US",label:"EUA · OUTROS ATIVOS",ativos:us})}return base}function totalAtivosCatalogo(){return SETORES.reduce((acc,s)=>acc+s.ativos.length,0)+st.extrasBR.size+st.extrasUS.size}function setoresVisiveis(){const q=String(st.busca||"").trim().toUpperCase();const lista=montarSetoresComExtras().filter(s=>st.filtro==="ALL"||s.market===st.filtro);return lista.map(sec=>{let ativos=sec.ativos;if(q){const secMatch=sec.label.toUpperCase().includes(q);if(!secMatch)ativos=ativos.filter(a=>a.tk.includes(q)||a.nome.toUpperCase().includes(q))}else if(st.densidade==="TOP"){ativos=ativos.slice(0,6)}return ativos.length?{...sec,ativos:ativos}:null}).filter(Boolean)}function calcularAmplitude(){let alta=0,baixa=0,soma=0,n=0;for(const s of setoresVisiveis()){for(const a of s.ativos){const q=st.quotes.get(a.tk);if(!q||!Number.isFinite(q.chg))continue;n++;soma+=q.chg;if(q.chg>.05)alta++;else if(q.chg<-.05)baixa++}}const pctAlta=alta+baixa>0?Math.round(alta/(alta+baixa)*100):0;const media=n>0?soma/n:null;return{alta:alta,baixa:baixa,n:n,pctAlta:pctAlta,media:media}}function injetarCSS(){if(st.cssInjetado||doc.getElementById("mc1599-css"))return;st.cssInjetado=true;const el=doc.createElement("style");el.id="mc1599-css";el.textContent=`\n.mc1599{margin:0;padding:0;color:var(--tx,#e6edf3)}\n.mc1599-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:8px 2px 6px;border-bottom:1px solid rgba(148,163,184,.14)}\n.mc1599-amp{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;flex-wrap:wrap}\n.mc1599-amp .up{color:#22c55e}.mc1599-amp .dn{color:#ef4444}.mc1599-amp .mut{color:var(--mut,#8b98a8);font-weight:500}\n.mc1599-srcs{display:flex;align-items:center;gap:4px;flex-wrap:wrap}\n.mc1599-src{font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:rgba(34,197,94,.12);color:#4ade80;border:1px solid rgba(34,197,94,.28);letter-spacing:.2px}\n.mc1599-src.idle{background:rgba(148,163,184,.1);color:#94a3b8;border-color:rgba(148,163,184,.2)}\n.mc1599-ctrl{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 0 4px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}\n.mc1599-ctrl::-webkit-scrollbar{display:none}\n.mc1599-pills{display:flex;align-items:center;gap:5px;flex-wrap:nowrap;flex-shrink:0}\n.mc1599-pill{background:rgba(255,255,255,.04);color:var(--tx,#cbd5e1);border:1px solid rgba(148,163,184,.2);border-radius:999px;padding:5px 10px;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer}\n.mc1599-pill.on{background:rgba(234,179,8,.16);color:#facc15;border-color:rgba(234,179,8,.65)}\n.mc1599-acts{display:flex;align-items:center;gap:5px;flex-shrink:0}\n.mc1599-btn{background:rgba(255,255,255,.05);color:var(--tx,#cbd5e1);border:1px solid rgba(148,163,184,.22);border-radius:8px;padding:5px 9px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer}\n.mc1599-btn.on{border-color:#facc15;color:#facc15;background:rgba(234,179,8,.14)}\n.mc1599-search-row{display:flex;align-items:center;gap:6px;padding:2px 0 6px}\n.mc1599-search{flex:1;background:rgba(255,255,255,.04);color:var(--tx,#e6edf3);border:1px solid rgba(148,163,184,.2);border-radius:8px;padding:6px 10px;font-size:12px;outline:none}\n.mc1599-search:focus{border-color:rgba(234,179,8,.6)}\n.mc1599-grid{display:grid;grid-template-columns:1fr;gap:8px;padding:4px 0 8px}\n@media(min-width:640px){.mc1599-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}\n@media(min-width:1024px){.mc1599-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}}\n@media(min-width:1400px){.mc1599-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}}\n/* v1647: no PC os blocos vão em colunas equilibradas (cada coluna empilha os seus), sem buracos. */\n@media(min-width:1024px){.mc1599-grid.mc1647-cols{grid-template-columns:repeat(var(--mc-cols,4),minmax(0,1fr));align-items:start}.mc1647-col{display:flex;flex-direction:column;gap:10px;min-width:0}}\n.mc1599-sec{background:rgba(15,20,30,.55);border:1px solid rgba(148,163,184,.14);border-radius:10px;padding:6px}\n.mc1599-shd{display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:800;letter-spacing:.5px;color:#94a3b8;padding:0 2px 5px;text-transform:uppercase}\n#mc1599-root .mc1599-tiles{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px!important;width:100%!important;box-sizing:border-box!important}\n@media(min-width:540px){#mc1599-root .mc1599-tiles{grid-template-columns:repeat(auto-fill,minmax(92px,1fr))!important}}\n#mc1599-root .mc1599-tile{min-width:0!important;width:100%!important;height:auto!important;min-height:66px!important;max-height:none!important;border-radius:9px!important;padding:8px 5px!important;border:1px solid transparent!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:2px!important;text-align:center!important;white-space:normal!important;line-height:1.15!important;cursor:pointer;transition:transform .12s,filter .12s;overflow:hidden!important;box-sizing:border-box!important;user-select:none;-webkit-tap-highlight-color:transparent}\n#mc1599-root .mc1599-tile:focus-visible{outline:2px solid #facc15;outline-offset:1px}\n#mc1599-root .mc1599-tile.lg{min-height:70px!important}\n#mc1599-root .mc1599-tk{display:block!important;font-size:12px!important;font-weight:800!important;line-height:1.15!important;white-space:nowrap!important}\n#mc1599-root .mc1599-chg{display:block!important;font-size:11px!important;font-weight:700!important;line-height:1.15!important;white-space:nowrap!important;margin-top:1px!important}\n#mc1599-root .mc1599-px{display:block!important;font-size:10px!important;opacity:.88!important;line-height:1.15!important;white-space:nowrap!important;margin-top:1px!important}\n/* v1606: submenu de Mercado sempre em 1 linha rolável no mobile */\nnav[aria-label*="Mercado"], .mkt-tabs, .subtabs:has([data-mkt]), div:has(> [data-mtab="mc"]), div:has(> button[data-mtab="mc"]){display:flex!important;flex-wrap:nowrap!important;overflow-x:auto!important;white-space:nowrap!important;gap:4px!important;scrollbar-width:none;-webkit-overflow-scrolling:touch}\nnav[aria-label*="Mercado"]::-webkit-scrollbar, .mkt-tabs::-webkit-scrollbar, div:has(> [data-mtab="mc"])::-webkit-scrollbar{display:none}\nnav[aria-label*="Mercado"] > button, .mkt-tabs > button, div:has(> [data-mtab="mc"]) > button{flex:0 0 auto!important;white-space:nowrap!important}\n.mc1599-tile:active{transform:scale(.97)}\n.mc1599-tile:hover{filter:brightness(1.12)}\n.mc1599-tk{font-size:12px;font-weight:800;letter-spacing:.2px;line-height:1.15}\n.mc1599-chg{font-size:11px;font-weight:700;margin-top:2px;line-height:1.1}\n.mc1599-px{font-size:9.5px;opacity:.82;margin-top:1px;line-height:1.1}\n.mc1599-tile.flash-up{box-shadow:0 0 0 2px rgba(74,222,128,.85) inset}\n.mc1599-tile.flash-dn{box-shadow:0 0 0 2px rgba(248,113,113,.85) inset}\n.mc1599-leg{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 2px 2px;font-size:10.5px;color:var(--mut,#8b98a8)}\n.mc1599-scale{flex:1;height:5px;border-radius:999px;background:linear-gradient(90deg,#dc2626 0%,#7f1d1d 35%,#334155 50%,#14532d 65%,#16a34a 100%)}\n.mc1599-tv{min-height:540px;border-radius:10px;overflow:hidden;border:1px solid rgba(148,163,184,.16);margin-top:6px}\n@media(max-width:639px){\n  .mc1599-sec{padding:5px 2px;border-left:0;border-right:0;border-radius:0;background:transparent}\n  .mc1599-grid{gap:4px}\n  .mc1599-tile{min-height:64px!important;padding:8px 5px!important}\n  .mc1599-tile.lg{min-height:68px!important}\n}\n`;doc.head.appendChild(el)}const TILE_MIN=92,TILE_GAP=6;function colunasPC(){const w=root.innerWidth||0;if(w<1024)return 0;return w>=1400?4:3}function larguraGrade(){if(st.largura>0)return st.largura;const app=doc.querySelector("#app:not(.v503-fantasma)")||doc.getElementById("app");const w=app?.getBoundingClientRect?.().width||(root.innerWidth||1440)-280;return Math.max(600,w-24)}function porLinha(cols){const colW=(larguraGrade()-(cols-1)*10)/cols;const interno=colW-14;return Math.max(2,Math.floor((interno+TILE_GAP)/(TILE_MIN+TILE_GAP)))}function gradeColunas(secs,cols,secHtml){const pl=porLinha(cols);st.porLinhaUsado=pl;const peso=n=>.45+Math.ceil(n/pl);const total=secs.reduce((a,s)=>a+peso(s.ativos.length),0);const alvo=total/cols;const maxLinhas=Math.max(3,Math.floor(alvo*.5));const pedacos=[];for(const sec of secs){const linhas=Math.ceil(sec.ativos.length/pl);if(linhas<=maxLinhas||cols<2){pedacos.push(sec);continue}const n=Math.ceil(linhas/maxLinhas);const porParte=Math.ceil(sec.ativos.length/n/pl)*pl;for(let i=0;i<n;i++){const ativos=sec.ativos.slice(i*porParte,(i+1)*porParte);if(ativos.length)pedacos.push({...sec,ativos:ativos,parte:[i+1,n]})}}const colunas=Array.from({length:cols},()=>({h:0,itens:[]}));pedacos.forEach((p,i)=>{p.ordem=i});for(const p of pedacos.slice().sort((a,b)=>peso(b.ativos.length)-peso(a.ativos.length)||a.ordem-b.ordem)){const c=colunas.reduce((m,x)=>x.h<m.h-.01?x:m,colunas[0]);c.itens.push(p);c.h+=peso(p.ativos.length)}for(const c of colunas)c.itens.sort((a,b)=>a.ordem-b.ordem);colunas.sort((a,b)=>(a.itens[0]?.ordem??1e9)-(b.itens[0]?.ordem??1e9));return`<div class="mc1599-grid mc1647-cols" style="--mc-cols:${cols}" data-mc-pl="${pl}">${colunas.map(c=>`<div class="mc1647-col">${c.itens.map(secHtml).join("")}</div>`).join("")}</div>`}function renderHtml(){injetarCSS();const secs=setoresVisiveis();const visCount=secs.reduce((a,s)=>a+s.ativos.length,0);const totCount=totalAtivosCatalogo();const amp=calcularAmplitude();const mediaCls=amp.media>0?"up":amp.media<0?"dn":"mut";const srcs=["Profit","Binance","Finnhub","Worker"].map(s=>{const ok=st.fontesAtivas.has(s);return`<span class="mc1599-src${ok?"":" idle"}">${ok?"● ":""}${s}</span>`}).join("");const filtros=[["ALL","Todos"],["BR","B3 Brasil"],["US","EUA · Wall St"],["CRYPTO","Cripto 24h"]].map(([id,rot])=>`<button type="button" class="mc1599-pill${st.filtro===id?" on":""}" data-mc-flt="${id}">${rot}</button>`).join("");const secHtml=sec=>{const medSec=(()=>{let s=0,c=0;for(const a of sec.ativos){const q=st.quotes.get(a.tk);if(q&&Number.isFinite(q.chg)){s+=q.chg;c++}}return c?s/c:null})();const sCls=medSec>0?"color:#4ade80":medSec<0?"color:#f87171":"";const nRot=sec.parte?`${sec.ativos.length} · parte ${sec.parte[0]}/${sec.parte[1]}`:sec.ativos.length;return`<section class="mc1599-sec" data-mc-sec="${sec.id}${sec.parte?"-"+sec.parte[0]:""}">\n              <div class="mc1599-shd"><span>${esc(sec.label)} (${nRot})</span><span style="${sCls}">${fmtChg(medSec)}</span></div>\n              <div class="mc1599-tiles" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;width:100%;box-sizing:border-box">${sec.ativos.map((a,idx)=>{const q=st.quotes.get(a.tk);const cor=corTile(q?.chg,sec.market);const lg=idx<2&&a.w>=22?" lg":"";const title=`${a.nome} (${a.tk})${q?.px?" · "+fmtPx(q.px,sec.market):""}${q?.src?" · "+q.src:""}`;return`<div role="button" tabindex="0" class="mc1599-tile${lg}" data-mc-tk="${esc(a.tk)}" data-mc-mkt="${sec.market}" title="${esc(title)}" style="background:${cor.bg};color:${cor.fg};border:1px solid ${cor.bd};border-radius:9px;min-height:${lg?70:66}px;padding:8px 5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center;cursor:pointer;overflow:hidden;box-sizing:border-box;width:100%;min-width:0;line-height:1.15">\n                  ${root.DiarioLogos?.html?.(String(a.tk||"").replace(/USDT$/i,""),18)||""}\n                  <span class="mc1599-tk" style="display:block;font-size:12px;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">${esc(a.tk)}</span>\n                  <span class="mc1599-chg" style="display:block;font-size:11px;font-weight:700;line-height:1.15;white-space:nowrap">${fmtChg(q?.chg)}</span>\n                  <span class="mc1599-px" style="display:block;font-size:10px;opacity:.88;line-height:1.15;white-space:nowrap">${q?.px?esc(fmtPx(q.px,sec.market)):""}</span>\n                </div>`}).join("")}</div>\n            </section>`};const pcCols=colunasPC();const grade=pcCols?gradeColunas(secs,pcCols,secHtml):`<div class="mc1599-grid">${secs.map(secHtml).join("")}</div>`;const corpo=st.modoTV?`<div class="mc1599-tv" id="mc1599-tv-slot"></div>`:secs.length?`${grade}\n          <div class="mc1599-leg"><span>−3%</span><div class="mc1599-scale"></div><span>+3%</span></div>\n          <div class="sm mut" style="text-align:center;font-size:11px;padding:4px 0 8px">Exibindo ${visCount} de ${totCount} ativos · Toque em qualquer bloco para abrir a Ficha · Profit, Binance, Finnhub e Worker.</div>`:`<div class="sm mut" style="padding:18px 8px;text-align:center">Nenhum ativo encontrado para "${esc(st.busca)}".</div>`;return`<div class="mc1599" id="mc1599-root">\n      <div class="mc1599-bar">\n        <div class="mc1599-amp">\n          <span>Amplitude: <b class="up">${amp.alta} ▲</b> / <b class="dn">${amp.baixa} ▼</b>${amp.n?` <span class="mut">(${amp.pctAlta}% alta)</span>`:""}</span>\n          <span>Média: <b class="${mediaCls}">${fmtChg(amp.media)}</b></span>\n        </div>\n        <div class="mc1599-srcs">${srcs}</div>\n      </div>\n      <div class="mc1599-ctrl">\n        <div class="mc1599-pills">${filtros}</div>\n        <div class="mc1599-acts">\n          <button type="button" class="mc1599-btn${st.densidade==="ALL"?" on":""}" data-mc-dens title="Alternar entre principais e todos os ativos">${st.densidade==="ALL"?`Todos (${totCount})`:`Principais · +${Math.max(0,totCount-visCount)}`}</button>\n          <button type="button" class="mc1599-btn${st.modoTV?" on":""}" data-mc-tv title="Alternar mapa TradingView">TV</button>\n          <button type="button" class="mc1599-btn" data-mc-rf title="Atualizar agora">↻</button>\n          <button type="button" class="mc1599-btn" data-mc-print title="Baixar Print PNG">Print</button>\n        </div>\n      </div>\n      ${st.modoTV?"":`<div class="mc1599-search-row"><input type="search" class="mc1599-search" data-mc-busca value="${esc(st.busca)}" placeholder="Filtrar ticker ou setor (ex.: PETR4, NVDA, BTC, Bancos…)" autocomplete="off"></div>`}\n      ${corpo}\n    </div>`}function arrumarGrade(){const grid=doc.querySelector("#mc1599-root .mc1599-grid");if(!grid)return;const w=grid.getBoundingClientRect().width;if(!(w>0))return;const mudouLargura=Math.abs((st.largura||0)-w)>8;st.largura=w;const cols=colunasPC();if(!cols||!mudouLargura)return;if(porLinha(cols)!==st.porLinhaUsado||!grid.classList.contains("mc1647-cols"))atualizarDOM(true)}let arrumarPend=0;const agendarGrade=()=>{if(arrumarPend)return;arrumarPend=1;(root.requestAnimationFrame||setTimeout)(()=>{arrumarPend=0;arrumarGrade()})};if(root.addEventListener)root.addEventListener("resize",()=>{st.largura=0;agendarGrade()});function atualizarDOM(preservarFocoBusca){const el=doc.getElementById("mc1599-root");if(!el)return;let selStart=null;if(preservarFocoBusca&&doc.activeElement?.matches?.("[data-mc-busca]")){selStart=doc.activeElement.selectionStart}const rolagem=root.scrollY||0;const tmp=doc.createElement("div");tmp.innerHTML=renderHtml();const novo=tmp.firstElementChild;if(novo)el.replaceWith(novo);if(Math.abs((root.scrollY||0)-rolagem)>1)root.scrollTo?.(root.scrollX||0,rolagem);if(selStart!==null){const inp=doc.querySelector("#mc1599-root [data-mc-busca]");if(inp){inp.focus();try{inp.setSelectionRange(selStart,selStart)}catch{}}}if(st.modoTV)montarWidgetTV();else agendarGrade()}function atualizarTileIncremental(tk){const tile=doc.querySelector(`#mc1599-root .mc1599-tile[data-mc-tk="${tk}"]`);if(!tile)return;const q=st.quotes.get(tk);if(!q)return;const mkt=tile.dataset.mcMkt||"CRYPTO";const cor=corTile(q.chg,mkt);tile.style.background=cor.bg;tile.style.color=cor.fg;tile.style.borderColor=cor.bd;const chgEl=tile.querySelector(".mc1599-chg");const pxEl=tile.querySelector(".mc1599-px");if(chgEl)chgEl.textContent=fmtChg(q.chg);if(pxEl)pxEl.textContent=q.px?fmtPx(q.px,mkt):"";if(q.dir!==0){const cls=q.dir>0?"flash-up":"flash-dn";tile.classList.remove("flash-up","flash-dn");void tile.offsetWidth;tile.classList.add(cls);setTimeout(()=>tile.classList.remove(cls),650)}}function montarWidgetTV(){const slot=doc.getElementById("mc1599-tv-slot");if(!slot)return;slot.innerHTML='<div class="tradingview-widget-container" style="height:540px;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>';const sc=doc.createElement("script");const isCripto=st.filtro==="CRYPTO";sc.src=isCripto?"https://s3.tradingview.com/external-embedding/embed-widget-crypto-coins-heatmap.js":"https://s3.tradingview.com/external-embedding/embed-widget-stock-heatmap.js";sc.async=true;sc.innerHTML=JSON.stringify({dataSource:isCripto?"Crypto":st.filtro==="BR"?"IBOV":"SPX500",blockSize:"market_cap_basic",blockColor:"change",grouping:"sector",locale:"br",colorTheme:"dark",hasTopBar:false,isZoomEnabled:true,hasSymbolTooltip:true,width:"100%",height:540});slot.firstChild.appendChild(sc)}function exportarPrintPNG(){try{const canvas=doc.createElement("canvas");canvas.width=1280;canvas.height=760;const ctx=canvas.getContext("2d");ctx.fillStyle="#0b0e14";ctx.fillRect(0,0,canvas.width,canvas.height);const amp=calcularAmplitude();ctx.fillStyle="#facc15";ctx.font="bold 24px system-ui, sans-serif";ctx.fillText("DIÁRIO DE TRADER · MAPA DE CALOR SETORIAL",28,42);ctx.fillStyle="#94a3b8";ctx.font="600 15px system-ui, sans-serif";const dt=(new Date).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});ctx.fillText(`Amplitude: ${amp.alta} ▲ / ${amp.baixa} ▼ (${amp.pctAlta}% alta) · Média ${fmtChg(amp.media)} · ${dt} BRT`,28,68);const secs=setoresVisiveis().slice(0,12);const cols=secs.length<=4?2:4;const rows=Math.ceil(secs.length/cols);const pad=16,startY=88;const cw=(canvas.width-pad*(cols+1))/cols;const ch=(canvas.height-startY-pad*(rows+1))/rows;secs.forEach((sec,i)=>{const col=i%cols,row=Math.floor(i/cols);const x=pad+col*(cw+pad),y=startY+row*(ch+pad);ctx.fillStyle="#131822";ctx.fillRect(x,y,cw,ch);ctx.strokeStyle="rgba(148,163,184,0.22)";ctx.strokeRect(x,y,cw,ch);ctx.fillStyle="#cbd5e1";ctx.font="bold 12px system-ui, sans-serif";ctx.fillText(sec.label,x+8,y+18);const ativos=sec.ativos.slice(0,6);const tCols=3,tRows=Math.ceil(ativos.length/tCols);const tw=(cw-16-(tCols-1)*4)/tCols;const th=(ch-32-(tRows-1)*4)/tRows;ativos.forEach((a,j)=>{const tc=j%tCols,tr=Math.floor(j/tCols);const tx=x+8+tc*(tw+4),ty=y+26+tr*(th+4);const q=st.quotes.get(a.tk);const cor=corTile(q?.chg,sec.market);ctx.fillStyle=cor.bg;ctx.fillRect(tx,ty,tw,th);ctx.fillStyle=cor.fg;ctx.font="bold 13px system-ui, sans-serif";ctx.textAlign="center";ctx.fillText(a.tk,tx+tw/2,ty+th/2-2);ctx.font="600 11px system-ui, sans-serif";ctx.fillText(fmtChg(q?.chg),tx+tw/2,ty+th/2+13);ctx.textAlign="left"})});canvas.toBlob(async blob=>{if(!blob)return;const nome=`mapa-calor-diario-trader-${Date.now()}.png`;try{if(navigator.share&&navigator.canShare){const file=new File([blob],nome,{type:"image/png"});if(navigator.canShare({files:[file]})){await navigator.share({files:[file],title:"Mapa de Calor Setorial"});return}}}catch{}const url=URL.createObjectURL(blob);const a=doc.createElement("a");a.href=url;a.download=nome;doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4e3)},"image/png")}catch{}}function abrirAtivo(tk,mkt){try{const limpo=String(tk||"").trim().toUpperCase().replace(/\.SA$/,"").replace(/USDT$/i,"");if(!limpo)return;if(mkt==="CRYPTO"){if(typeof root.DiarioCriptoFicha?.abrir==="function"){root.DiarioCriptoFicha.abrir(limpo);return}if(typeof root.DiarioAnalises?.abrirBusca949==="function"){root.DiarioAnalises.abrirBusca949("geral",limpo);return}}if(typeof root.DiarioAnalises?.abrirFicha==="function"){root.DiarioAnalises.abrirFicha(limpo);return}if(typeof root.DiarioAnalises?.abrirBusca949==="function"){const tipo=mkt==="US"?"us":"ativo";root.DiarioAnalises.abrirBusca949(tipo,limpo);return}if(typeof root.irPara==="function")root.irPara("analises")}catch{}}function view(){lerCachesLocais();return renderHtml()}function mount(){const ativo=doc.getElementById("mc1599-root");if(!ativo){pararStreams();return}lerCachesLocais();if(st.modoTV)montarWidgetTV();else{agendarGrade();carregarRemoto(false);iniciarBinanceWS();if(!st.timer){st.timer=setInterval(()=>{if(doc.hidden||!doc.getElementById("mc1599-root")){if(!doc.getElementById("mc1599-root"))pararStreams();return}if(lerCachesLocais())atualizarDOM(true);carregarRemoto(false)},12e3)}}}doc.addEventListener("input",ev=>{const inp=ev.target?.closest?.("#mc1599-root [data-mc-busca]");if(!inp)return;st.busca=inp.value||"";atualizarDOM(true)});doc.addEventListener("click",ev=>{const rootEl=ev.target?.closest?.("#mc1599-root");if(!rootEl)return;const flt=ev.target.closest("[data-mc-flt]");if(flt){st.filtro=flt.dataset.mcFlt||"ALL";atualizarDOM(false);return}const dens=ev.target.closest("[data-mc-dens]");if(dens){st.densidade=st.densidade==="ALL"?"TOP":"ALL";atualizarDOM(false);return}const tv=ev.target.closest("[data-mc-tv]");if(tv){st.modoTV=!st.modoTV;atualizarDOM(false);return}const rf=ev.target.closest("[data-mc-rf]");if(rf){lerCachesLocais();carregarRemoto(true);return}const pr=ev.target.closest("[data-mc-print]");if(pr){exportarPrintPNG();return}const tile=ev.target.closest("[data-mc-tk]");if(tile){abrirAtivo(tile.dataset.mcTk,tile.dataset.mcMkt)}});doc.addEventListener("keydown",ev=>{if(ev.key!=="Enter"&&ev.key!==" ")return;const tile=ev.target?.closest?.("#mc1599-root [data-mc-tk]");if(!tile)return;ev.preventDefault();abrirAtivo(tile.dataset.mcTk,tile.dataset.mcMkt)});const aoRender=()=>{setTimeout(mount,0)};root.TraderUI?.onRender?.("mapa-calor-v1599",aoRender);doc.addEventListener("diario:render",aoRender);root.DiarioMapaCalor=Object.freeze({VERSION:"v1599",SETORES:SETORES,totalAtivosCatalogo:totalAtivosCatalogo,view:view,mount:mount,pararStreams:pararStreams,lerCachesLocais:lerCachesLocais,calcularAmplitude:calcularAmplitude,corTile:corTile})})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
;
/* === rotas-clima-v1602.js === */
/* Gerado de src/market/rotas-clima-v1602.js · SHA256 ea38e1d481c3536d89c0d6f5d73fdf8ff35a82765252ab3955424c751f2b598a */
(function(root,factory){const api=factory(root);if(typeof module==="object"&&module.exports)module.exports=api;else root.DiarioRotasClima=api})(typeof window!=="undefined"?window:globalThis,function(w){"use strict";const VERSAO="v1602";const PORTOS_BR=Object.freeze([{id:"santos",nome:"Santos (SP)",lat:-23.96,lon:-46.3,carga:"Soja, Milho, Açúcar, Café, Farelo",nota:"Maior porto da América Latina; principal saída do Centro-Oeste."},{id:"paranagua",nome:"Paranaguá (PR)",lat:-25.51,lon:-48.51,carga:"Soja, Farelo, Milho, Açúcar, Pellets",nota:"Corredor de exportação APPA; referência de prêmio FOB."},{id:"barcarena",nome:"Barcarena (PA)",lat:-1.51,lon:-48.62,carga:"Soja, Milho (Arco Norte)",nota:"Saída estratégica via BR-163 / rio Tapajós."},{id:"itaqui",nome:"Itaqui (MA)",lat:-2.57,lon:-44.36,carga:"Soja, Milho, Minério",nota:"Escoamento do MATOPIBA pela Ferrovia Norte-Sul."},{id:"riogrande",nome:"Rio Grande (RS)",lat:-32.04,lon:-52.1,carga:"Soja, Trigo, Farelo",nota:"Principal porto graneleiro do extremo sul."},{id:"vitoria",nome:"Vitória / Tubarão (ES)",lat:-20.29,lon:-40.25,carga:"Minério de Ferro, Café, Celulose",nota:"Terminal Vale / EFVM."},{id:"itajai",nome:"Itajaí (SC)",lat:-26.9,lon:-48.66,carga:"Carnes / Frigoríficos, Contêineres",nota:"Polo exportador de proteína animal."},{id:"ilheus",nome:"Ilhéus (BA)",lat:-14.79,lon:-39.04,carga:"Cacau, Soja (Oeste BA)",nota:"Porto regional da Bahia."},{id:"fortaleza",nome:"Mucuripe / Fortaleza (CE)",lat:-3.71,lon:-38.48,carga:"Trigo (import.), Combustíveis",nota:"Hub nordestino de granéis."}]);const PORTOS_GLOBAIS=Object.freeze([{id:"xangai",nome:"Xangai (CN)",lat:31.23,lon:121.47,carga:"Maior importador global de grãos/minério"},{id:"qingdao",nome:"Qingdao (CN)",lat:36.07,lon:120.38,carga:"Polo de minério de ferro e soja"},{id:"rotterdam",nome:"Roterdã (NL)",lat:51.92,lon:4.48,carga:"Principal hub europeu de energia e grãos"},{id:"singapura",nome:"Cingapura (SG)",lat:1.26,lon:103.82,carga:"Hub de combustíveis e Estreito de Malaca"},{id:"nola",nome:"Nova Orleans / Golfo (EUA)",lat:29.95,lon:-90.07,carga:"Exportação milho/soja EUA (rio Mississippi)"},{id:"houston",nome:"Houston (EUA)",lat:29.74,lon:-95.27,carga:"Refino, WTI, diesel e petroquímica"},{id:"rosario",nome:"Rosário (AR)",lat:-32.95,lon:-60.65,carga:"Maior polo mundial de farelo e óleo de soja"},{id:"panama_p",nome:"Balboa / Panamá",lat:8.95,lon:-79.56,carga:"Acesso Pacífico–Atlântico para graneleiros"}]);const ZONAS_TENSAO=Object.freeze([{id:"ormuz",nome:"Estreito de Ormuz",lat:26.56,lon:56.25,nivel:"ALTO",impacto:"~20% do petróleo marítimo mundial. Risco eleva prêmio do Brent imediatamente."},{id:"suez",nome:"Canal de Suez / Mar Vermelho",lat:27.91,lon:33.99,nivel:"ALTO",impacto:"Desvios pelo Cabo da Boa Esperança elevam frete e atrasam entregas de cru e diesel."},{id:"panama",nome:"Canal do Panamá",lat:9.08,lon:-79.68,nivel:"MÉDIO",impacto:"Restrições hídricas limitam calado de graneleiros EUA → Ásia."},{id:"mar_negro",nome:"Mar Negro",lat:43.41,lon:34.29,nivel:"ALTO",impacto:"Corredor crítico de trigo, milho, óleo de girassol e petróleo russo/ucraniano."},{id:"malaca",nome:"Estreito de Malaca",lat:2.5,lon:101.2,nivel:"MÉDIO",impacto:"Principal gargalo energético entre Oriente Médio e China/Japão."}]);const ROTAS_MARITIMAS=Object.freeze([{id:"br_cn_cabo",nome:"Brasil → China (Cabo da Boa Esperança)",cor:"#22c55e",pts:[[-23.96,-46.3],[-34.5,-15],[-35.2,18.5],[-20,62],[1.26,103.82],[22,114.5],[31.23,121.47]]},{id:"br_eu",nome:"Brasil → Europa (Roterdã)",cor:"#38bdf8",pts:[[-23.96,-46.3],[-8,-32],[18,-22],[38,-10],[51.92,4.48]]},{id:"us_asia",nome:"Golfo EUA → Ásia (Panamá)",cor:"#f59e0b",pts:[[29.95,-90.07],[20,-83],[9.08,-79.68],[15,-110],[22,-160],[31.23,121.47]]},{id:"me_asia",nome:"Ormuz → China (Energia)",cor:"#ef4444",pts:[[26.56,56.25],[14,68],[6,80],[1.26,103.82],[31.23,121.47]]}]);const PRACAS_CLIMA=Object.freeze([{id:"sorriso",nome:"Sorriso (MT)",pais:"BR",lat:-12.54,lon:-55.72,cultura:"Soja / Milho 2ª"},{id:"rioverde",nome:"Rio Verde (GO)",pais:"BR",lat:-17.79,lon:-50.92,cultura:"Soja / Milho"},{id:"ribas",nome:"Ribas do Rio Pardo (MS)",pais:"BR",lat:-20.44,lon:-53.76,cultura:"Pecuária / Grãos"},{id:"passofundo",nome:"Passo Fundo (RS)",pais:"BR",lat:-28.26,lon:-52.4,cultura:"Soja / Trigo"},{id:"patosdeminas",nome:"Patos de Minas (MG)",pais:"BR",lat:-18.58,lon:-46.52,cultura:"Café / Milho"},{id:"vconquista",nome:"Vitória da Conquista (BA)",pais:"BR",lat:-14.86,lon:-40.84,cultura:"Café / Pecuária"},{id:"ames",nome:"Ames, Iowa (EUA)",pais:"US",lat:42.03,lon:-93.63,cultura:"Corn Belt (Milho/Soja)"}]);const ST={sub:"mapa",camadas:{rotas:true,tensao:true,portosBr:true,portosGl:true,eonet:true,usgs:true,satelite:false},eonet:[],usgs:[],clima:[],carregando:false,atualizadoEm:"",erro:"",focoMsg:"",_map:null,_layerGroup:null,_satLayer:null};const E=x=>String(x??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));const num=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;const fmt=(v,n=1)=>num(v)===null?"—":Number(v).toLocaleString("pt-BR",{minimumFractionDigits:n,maximumFractionDigits:n});function getCached(key,ttlMs){try{const raw=w.localStorage?.getItem("rc1602_"+key);if(!raw)return null;const obj=JSON.parse(raw);if(Date.now()-obj.ts>ttlMs)return null;return obj.data}catch(_){return null}}function setCached(key,data){try{w.localStorage?.setItem("rc1602_"+key,JSON.stringify({ts:Date.now(),data:data}))}catch(_){}}async function carregarDadosVivos(forcar=false){if(ST.carregando)return;ST.carregando=true;ST.erro="";const TTL=20*60*1e3;try{const jobs=[];const cEonet=!forcar&&getCached("eonet",TTL);if(cEonet)ST.eonet=cEonet;else jobs.push((async()=>{const r=await fetch("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=40",{signal:AbortSignal.timeout(9e3)});if(!r.ok)return;const j=await r.json();const evs=(Array.isArray(j?.events)?j.events:[]).map(ev=>{const g=Array.isArray(ev.geometry)?ev.geometry[ev.geometry.length-1]:null;const coords=g?.coordinates;if(!Array.isArray(coords)||coords.length<2)return null;return{id:String(ev.id||""),titulo:String(ev.title||"Evento").slice(0,80),cat:String(ev.categories?.[0]?.title||"Clima"),lat:Number(coords[1]),lon:Number(coords[0]),data:String(g?.date||"").slice(0,10)}}).filter(x=>x&&Number.isFinite(x.lat)&&Number.isFinite(x.lon));ST.eonet=evs;setCached("eonet",evs)})().catch(()=>{}));const cUsgs=!forcar&&getCached("usgs",TTL);if(cUsgs)ST.usgs=cUsgs;else jobs.push((async()=>{const r=await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",{signal:AbortSignal.timeout(9e3)});if(!r.ok)return;const j=await r.json();const quakes=(Array.isArray(j?.features)?j.features:[]).slice(0,45).map(f=>{const c=f?.geometry?.coordinates;if(!Array.isArray(c)||c.length<2)return null;return{id:String(f.id||""),mag:num(f.properties?.mag),lugar:String(f.properties?.place||"Sismo").slice(0,70),lat:Number(c[1]),lon:Number(c[0])}}).filter(x=>x&&Number.isFinite(x.lat)&&Number.isFinite(x.lon));ST.usgs=quakes;setCached("usgs",quakes)})().catch(()=>{}));const cClima=!forcar&&getCached("clima",45*60*1e3);if(cClima)ST.clima=cClima;else jobs.push((async()=>{const lats=PRACAS_CLIMA.map(p=>p.lat).join(",");const lons=PRACAS_CLIMA.map(p=>p.lon).join(",");const url=`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&current=soil_moisture_0_to_1cm,soil_moisture_9_to_27cm&timezone=auto&forecast_days=1`;const r=await fetch(url,{signal:AbortSignal.timeout(9e3)});if(!r.ok)return;const j=await r.json();const arr=Array.isArray(j)?j:[j];const rows=PRACAS_CLIMA.map((p,i)=>{const d=arr[i]||{};return{...p,tMin:num(d.daily?.temperature_2m_min?.[0]),tMax:num(d.daily?.temperature_2m_max?.[0]),chuvaMm:num(d.daily?.precipitation_sum?.[0]),soloSup:num(d.current?.soil_moisture_0_to_1cm),soloRaiz:num(d.current?.soil_moisture_9_to_27cm)}});ST.clima=rows;setCached("clima",rows)})().catch(()=>{}));await Promise.allSettled(jobs);ST.atualizadoEm=(new Date).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}catch(err){ST.erro=String(err?.message||"Erro ao atualizar dados ao vivo")}finally{ST.carregando=false}}let _leafletP=null;const LEAFLET_CDNS=[{css:"https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",js:"https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"},{css:"https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",js:"https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"}];function loadLeafletFrom(cdn){return new Promise(resolve=>{if(typeof document==="undefined")return resolve(null);if(w.L&&typeof w.L.map==="function")return resolve(w.L);let lk=document.getElementById("rc1602-leaflet-css");if(!lk){lk=document.createElement("link");lk.id="rc1602-leaflet-css";lk.rel="stylesheet";document.head.appendChild(lk)}lk.href=cdn.css;let settled=false;const done=val=>{if(settled)return;settled=true;clearTimeout(timer);resolve(val)};const timer=setTimeout(()=>done(null),7e3);const sc=document.createElement("script");sc.src=cdn.js;sc.async=true;sc.onload=()=>done(w.L&&typeof w.L.map==="function"?w.L:null);sc.onerror=()=>done(null);document.head.appendChild(sc)})}function ensureLeaflet(){if(w.L&&typeof w.L.map==="function")return Promise.resolve(w.L);if(_leafletP)return _leafletP;_leafletP=(async()=>{for(const cdn of LEAFLET_CDNS){const L=await loadLeafletFrom(cdn);if(L)return L}_leafletP=null;return null})();return _leafletP}function ensureCss(){if(typeof document==="undefined"||document.getElementById("rc1602-css"))return;const st=document.createElement("style");st.id="rc1602-css";st.textContent=`\n.rc16{color:#e8edf5;font-family:inherit;width:100%}\n.rc16-sub{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px}\n.rc16-sub button{border:1px solid var(--tm-d,#223045);background:var(--tm-b,#121b28);color:#94a3b8;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer}\n.rc16-sub button.on{border-color:#f59e0b;color:#fbbf24;background:rgba(245,158,11,.14)}\n.rc16-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:8px}\n.rc16-kpi{background:var(--tm-b,#121b28);border:1px solid var(--tm-d,#223045);border-radius:10px;padding:7px 6px;text-align:center}\n.rc16-kpi span{display:block;font-size:10px;color:#94a3b8;text-transform:uppercase;letter-spacing:.03em}\n.rc16-kpi b{display:block;font-size:15px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}\n.rc16-kpi.warn b{color:#fbbf24}.rc16-kpi.ok b{color:#4ade80}.rc16-kpi.dn b{color:#f87171}\n.rc16-map-grid{display:grid;grid-template-columns:1fr;gap:8px}\n@media(min-width:1024px){.rc16-map-grid{grid-template-columns:minmax(0,1fr) 230px;align-items:start}}\n.rc16-canvas{position:relative;height:420px;width:100%;border-radius:12px;overflow:hidden;border:1px solid var(--tm-d,#223045);background:var(--tm-a,#070d16)}\n@media(min-width:1024px){.rc16-canvas{height:520px}}\n.rc16-layers{background:var(--tm-b,#121b28);border:1px solid var(--tm-d,#223045);border-radius:12px;padding:10px}\n.rc16-layers h4{margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#fbbf24}\n.rc16-layers label{display:flex;align-items:center;gap:7px;font-size:12px;padding:4px 0;cursor:pointer;color:#cbd5e1}\n.rc16-layers input{accent-color:#f59e0b}\n.rc16-leg{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;font-size:11px;color:#94a3b8}\n.rc16-leg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}\n.rc16-tbl{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}\n.rc16-tbl th,.rc16-tbl td{padding:7px 6px;border-bottom:1px solid var(--tm-c,#1f2b3d);text-align:left}\n.rc16-tbl th{font-size:10px;text-transform:uppercase;color:#94a3b8}\n.rc16-cards{display:grid;grid-template-columns:1fr;gap:8px}\n@media(min-width:768px){.rc16-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}\n.rc16-card{background:var(--tm-b,#121b28);border:1px solid var(--tm-d,#223045);border-radius:12px;padding:11px}\n.rc16-card h4{margin:0 0 6px;font-size:13px;color:#fbbf24}\n.rc16 .leaflet-container{background:var(--tm-a,#070d16);font-family:inherit}\n.rc16 .leaflet-popup-content-wrapper,.rc16 .leaflet-popup-tip{background:var(--tm-b,#121b28);color:#e8edf5;border:1px solid var(--tm-d,#223045)}\n.rc16 .leaflet-control-attribution{background:rgba(7,13,22,.78)!important;color:#94a3b8!important;font-size:9px!important}\n.rc16 .leaflet-control-attribution a{color:#cbd5e1!important}\n`;document.head.appendChild(st)}function renderFallbackSvg(){const px=lon=>(lon+180)/360*1e3;const py=lat=>(90-lat)/180*460;const grid=[...[-60,-30,0,30,60].map(lat=>`<line x1="0" y1="${py(lat).toFixed(1)}" x2="1000" y2="${py(lat).toFixed(1)}" stroke="#162234" stroke-width="${lat===0?"1":"0.6"}" stroke-dasharray="${lat===0?"4 4":""}"/>`),...[-120,-60,0,60,120].map(lon=>`<line x1="${px(lon).toFixed(1)}" y1="0" x2="${px(lon).toFixed(1)}" y2="460" stroke="#162234" stroke-width="0.6"/>`)].join("");const land=["M65,58 L195,55 L268,95 L258,158 L205,192 L170,185 L142,148 L92,126 Z","M268,205 L335,212 L386,265 L358,342 L316,402 L292,385 L286,305 L255,252 Z","M452,72 L572,62 L615,112 L582,145 L515,152 L458,136 Z","M455,165 L555,162 L612,218 L585,318 L535,365 L498,325 L478,248 L442,215 Z","M582,68 L835,72 L875,135 L830,210 L752,228 L695,218 L645,192 L588,162 Z","M788,286 L888,288 L905,342 L855,365 L792,345 Z"].map(d=>`<path d="${d}" fill="#111c2c" stroke="#1e2f47" stroke-width="1"/>`).join("");const LABEL_POS={suez:{dx:-12,dy:4,anchor:"end",label:"Suez / Mar Vermelho"},ormuz:{dx:12,dy:14,anchor:"start",label:"Estreito de Ormuz"},mar_negro:{dx:12,dy:-4,anchor:"start",label:"Mar Negro"},panama:{dx:12,dy:4,anchor:"start",label:"Canal do Panamá"},malaca:{dx:12,dy:4,anchor:"start",label:"Estreito de Malaca"}};const lines=ST.camadas.rotas?ROTAS_MARITIMAS.map(r=>`<polyline fill="none" stroke="${r.cor}" stroke-width="2" stroke-dasharray="6 5" stroke-opacity="0.85" points="${r.pts.map(p=>`${px(p[1]).toFixed(1)},${py(p[0]).toFixed(1)}`).join(" ")}"/>`).join(""):"";const tensao=ST.camadas.tensao?ZONAS_TENSAO.map(z=>{const lp=LABEL_POS[z.id]||{dx:12,dy:4,anchor:"start",label:z.nome};const cx=px(z.lon),cy=py(z.lat);return`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="9" fill="rgba(239,68,68,0.28)" stroke="#ef4444" stroke-width="2"/><text x="${(cx+lp.dx).toFixed(1)}" y="${(cy+lp.dy).toFixed(1)}" text-anchor="${lp.anchor}" fill="#fca5a5" font-size="10.5" font-weight="700" stroke="#070d16" stroke-width="3" paint-order="stroke">${E(lp.label)}</text>`}).join(""):"";const br=ST.camadas.portosBr?PORTOS_BR.map(p=>`<circle cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" r="4.5" fill="#22c55e" stroke="#0c121b" stroke-width="1.5"/>`).join(""):"";const gl=ST.camadas.portosGl?PORTOS_GLOBAIS.map(p=>`<circle cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" r="4" fill="#f59e0b" stroke="#0c121b" stroke-width="1.5"/>`).join(""):"";const eo=ST.camadas.eonet?ST.eonet.slice(0,30).map(e=>`<circle cx="${px(e.lon).toFixed(1)}" cy="${py(e.lat).toFixed(1)}" r="3.8" fill="#38bdf8" stroke="#0c121b" stroke-width="1"/>`).join(""):"";const us=ST.camadas.usgs?ST.usgs.slice(0,30).map(q=>`<circle cx="${px(q.lon).toFixed(1)}" cy="${py(q.lat).toFixed(1)}" r="3.5" fill="#a855f7" stroke="#0c121b" stroke-width="1"/>`).join(""):"";return`<svg viewBox="0 0 1000 460" style="width:100%;height:100%;background:rgb(var(--gf-nv1,7 13 22)/1)">\n      <rect width="1000" height="460" fill="#070d16"/>\n      ${grid}${land}${lines}${gl}${br}${eo}${us}${tensao}\n      <text x="14" y="22" fill="#94a3b8" font-size="11">Carregando mapa interativo Leaflet…</text>\n    </svg>`}function renderHtml(){ensureCss();const nav=`<div class="rc16-sub">\n      <button type="button" class="${ST.sub==="mapa"?"on":""}" data-rc-sub="mapa">🗺️ Rotas &amp; Clima</button>\n      <button type="button" class="${ST.sub==="clima"?"on":""}" data-rc-sub="clima">🌦️ Clima &amp; Safra</button>\n      <button type="button" class="${ST.sub==="portos"?"on":""}" data-rc-sub="portos">🚢 Portos &amp; Basis</button>\n      <button type="button" style="margin-left:auto" data-rc-refresh="1">${ST.carregando?"Atualizando…":"↻ Atualizar"}</button>\n    </div>`;const kpis=`<div class="rc16-kpis">\n      <div class="rc16-kpi dn"><span>Tensão</span><b>${ZONAS_TENSAO.length}</b></div>\n      <div class="rc16-kpi ok"><span>Portos BR</span><b>${PORTOS_BR.length}</b></div>\n      <div class="rc16-kpi warn"><span>Eventos EONET</span><b data-rc-kpi="eonet">${ST.eonet.length||"—"}</b></div>\n      <div class="rc16-kpi"><span>Sismos M2.5+</span><b data-rc-kpi="usgs">${ST.usgs.length||"—"}</b></div>\n    </div>`;if(ST.sub==="clima"){const rows=ST.clima.length?ST.clima:PRACAS_CLIMA.map(p=>({...p,tMin:null,tMax:null,chuvaMm:null,soloSup:null,soloRaiz:null}));return`<section class="rc16" data-rc-root="1">${nav}${kpis}\n        <div class="rc16-cards" style="margin-bottom:10px">\n          <div class="rc16-card">\n            <h4>🌊 Ciclo ENSO (NOAA / CPC)</h4>\n            <p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.45">Monitoramento do índice ONI (El Niño / La Niña / Neutro). La Niña tende a elevar risco de estiagem no Sul do Brasil e Argentina; El Niño favorece chuvas no Sul e exige atenção na colheita.</p>\n            <p style="margin:6px 0 0;font-size:11px;color:#94a3b8"><a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank" rel="noopener" style="color:var(--gf-amb-tx,#fbbf24)">Abrir boletim oficial NOAA/CPC ↗</a></p>\n          </div>\n          <div class="rc16-card">\n            <h4>🌾 Janela &amp; Fontes Oficiais de Safra</h4>\n            <p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.45">Dados diários ao vivo via <b>Open-Meteo</b> (zero chave). Cruzar com <b>CONAB</b> (mensal BR) e <b>USDA WASDE / Crop Progress</b> (EUA).</p>\n            <p style="margin:6px 0 0;font-size:11px;color:#94a3b8">Atualizado: ${E(ST.atualizadoEm||"carregando…")}</p>\n          </div>\n        </div>\n        <div class="rc16-card" style="overflow-x:auto">\n          <h4>Clima &amp; Umidade do Solo nas Praças Produtoras (Ao Vivo · Open-Meteo)</h4>\n          <table class="rc16-tbl">\n            <thead><tr><th>Praça</th><th>Cultura</th><th>Mín</th><th>Máx</th><th>Chuva</th><th>Solo Sup.</th><th>Solo Raiz</th></tr></thead>\n            <tbody>\n              ${rows.map(r=>`<tr>\n                <td><b>${E(r.nome)}</b></td>\n                <td>${E(r.cultura)}</td>\n                <td>${r.tMin!==null?fmt(r.tMin,1)+"°C":"—"}</td>\n                <td>${r.tMax!==null?fmt(r.tMax,1)+"°C":"—"}</td>\n                <td>${r.chuvaMm!==null?fmt(r.chuvaMm,1)+" mm":"—"}</td>\n                <td>${r.soloSup!==null?fmt(r.soloSup*100,0)+"%":"—"}</td>\n                <td>${r.soloRaiz!==null?fmt(r.soloRaiz*100,0)+"%":"—"}</td>\n              </tr>`).join("")}\n            </tbody>\n          </table>\n        </div>\n      </section>`}if(ST.sub==="portos"){return`<section class="rc16" data-rc-root="1">${nav}${kpis}\n        <div class="rc16-cards">\n          <div class="rc16-card">\n            <h4>🚢 Line-up Portuário Brasil (Exportação)</h4>\n            <p style="margin:0 0 8px;font-size:12px;color:#cbd5e1">Acompanhe navios atracados, fila e tonelagem diária nos terminais de soja, milho, farelo e açúcar:</p>\n            <div style="display:flex;flex-wrap:wrap;gap:6px">\n              <a href="https://www.portosdoparana.pr.gov.br/Pagina/Line-Up" target="_blank" rel="noopener" style="color:var(--gf-amb-tx,#fbbf24);font-size:12px;border:1px solid rgb(var(--gf-nvb,34 48 69)/1);padding:5px 9px;border-radius:8px;text-decoration:none">Paranaguá (APPA) ↗</a>\n              <a href="https://www.portodesantos.com.br/" target="_blank" rel="noopener" style="color:var(--gf-amb-tx,#fbbf24);font-size:12px;border:1px solid rgb(var(--gf-nvb,34 48 69)/1);padding:5px 9px;border-radius:8px;text-decoration:none">Santos (SPA) ↗</a>\n            </div>\n          </div>\n          <div class="rc16-card">\n            <h4>⚓ Principais Corredores BR</h4>\n            <p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.45"><b>Centro-Oeste → Sudeste/Sul:</b> Santos (SP) e Paranaguá (PR).<br><b>Arco Norte / MATOPIBA:</b> Barcarena (PA) e Itaqui (MA).<br><b>Extremo Sul:</b> Rio Grande (RS).</p>\n          </div>\n        </div>\n        <div class="rc16-card" style="margin-top:8px;overflow-x:auto">\n          <h4>Portos Brasileiros Monitorados (${PORTOS_BR.length})</h4>\n          <table class="rc16-tbl">\n            <thead><tr><th>Porto</th><th>Principais Cargas</th><th>Nota Logística</th></tr></thead>\n            <tbody>\n              ${PORTOS_BR.map(p=>`<tr><td><b>${E(p.nome)}</b></td><td>${E(p.carga)}</td><td>${E(p.nota)}</td></tr>`).join("")}\n            </tbody>\n          </table>\n        </div>\n      </section>`}return`<section class="rc16" data-rc-root="1">${nav}${kpis}\n      <div class="rc16-map-grid">\n        <div>\n          <div class="rc16-canvas" id="rc1602-map">${renderFallbackSvg()}</div>\n          <div class="rc16-leg">\n            <span><i style="background:#ef4444"></i>Zona de Tensão</span>\n            <span><i style="background:#22c55e"></i>Portos Brasil</span>\n            <span><i style="background:#f59e0b"></i>Portos Globais</span>\n            <span><i style="background:#38bdf8"></i>Eventos NASA EONET</span>\n            <span><i style="background:#a855f7"></i>Terremotos USGS M2.5+</span>\n          </div>\n        </div>\n        <aside class="rc16-layers">\n          <h4>🗂️ Camadas</h4>\n          <label><input type="checkbox" data-rc-layer="rotas"${ST.camadas.rotas?" checked":""}> 🗺️ Rotas Estratégicas</label>\n          <label><input type="checkbox" data-rc-layer="tensao"${ST.camadas.tensao?" checked":""}> ⚠️ Zonas de Tensão</label>\n          <label><input type="checkbox" data-rc-layer="portosBr"${ST.camadas.portosBr?" checked":""}> ⚓ Portos Brasil (${PORTOS_BR.length})</label>\n          <label><input type="checkbox" data-rc-layer="portosGl"${ST.camadas.portosGl?" checked":""}> ⚓ Portos Globais (${PORTOS_GLOBAIS.length})</label>\n          <label><input type="checkbox" data-rc-layer="eonet"${ST.camadas.eonet?" checked":""}> 🌀 Eventos Clima (NASA)</label>\n          <label><input type="checkbox" data-rc-layer="usgs"${ST.camadas.usgs?" checked":""}> ⚡ Terremotos M2.5+</label>\n          <label style="border-top:1px solid rgb(var(--gf-nvb,34 48 69)/1);margin-top:6px;padding-top:6px"><input type="checkbox" data-rc-layer="satelite"${ST.camadas.satelite?" checked":""}> 🛰️ Satélite NASA (beta)</label>\n          <button type="button" data-rc-center="1" style="margin-top:8px;width:100%;padding:6px;border-radius:8px;border:1px solid rgb(var(--gf-nvb,34 48 69)/1);background:rgb(var(--gf-nv2,14 22 34)/1);color:var(--gf-amb-tx,#fbbf24);font-weight:700;font-size:11px;cursor:pointer">⌖ Centralizar</button>\n          <p style="margin:8px 0 0;font-size:10px;color:#94a3b8">Atualizado: <span data-rc-updated="1">${E(ST.atualizadoEm||"carregando…")}</span>. AIS/voos pagos fora do escopo (custo zero).</p>\n        </aside>\n      </div>\n    </section>`}function paintLeafletLayers(){const L=w.L;if(!L||!ST._map||!ST._layerGroup)return;ST._layerGroup.clearLayers();if(ST.camadas.satelite){if(!ST._satLayer){const d=new Date(Date.now()-864e5).toISOString().slice(0,10);ST._satLayer=L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${d}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,{opacity:.45,maxZoom:9})}if(!ST._map.hasLayer(ST._satLayer))ST._satLayer.addTo(ST._map)}else if(ST._satLayer&&ST._map.hasLayer(ST._satLayer)){ST._map.removeLayer(ST._satLayer)}if(ST.camadas.rotas){for(const r of ROTAS_MARITIMAS){L.polyline(r.pts,{color:r.cor,weight:2.2,dashArray:"6 5",opacity:.85}).bindPopup(`<b>${E(r.nome)}</b>`).addTo(ST._layerGroup)}}if(ST.camadas.tensao){for(const z of ZONAS_TENSAO){L.circleMarker([z.lat,z.lon],{radius:10,color:"#ef4444",fillColor:"#ef4444",fillOpacity:.35,weight:2}).bindPopup(`<b>⚠️ ${E(z.nome)}</b><br>Nível: ${E(z.nivel)}<br>${E(z.impacto)}`).addTo(ST._layerGroup)}}if(ST.camadas.portosBr){for(const p of PORTOS_BR){L.circleMarker([p.lat,p.lon],{radius:6,color:"#0c121b",fillColor:"#22c55e",fillOpacity:.95,weight:1.5}).bindPopup(`<b>⚓ ${E(p.nome)}</b><br>${E(p.carga)}<br><small>${E(p.nota)}</small>`).addTo(ST._layerGroup)}}if(ST.camadas.portosGl){for(const p of PORTOS_GLOBAIS){L.circleMarker([p.lat,p.lon],{radius:5.5,color:"#0c121b",fillColor:"#f59e0b",fillOpacity:.95,weight:1.5}).bindPopup(`<b>⚓ ${E(p.nome)}</b><br>${E(p.carga)}`).addTo(ST._layerGroup)}}if(ST.camadas.eonet){for(const ev of ST.eonet){L.circleMarker([ev.lat,ev.lon],{radius:5,color:"#0c121b",fillColor:"#38bdf8",fillOpacity:.9,weight:1}).bindPopup(`<b>🌀 ${E(ev.titulo)}</b><br>${E(ev.cat)} · ${E(ev.data)}`).addTo(ST._layerGroup)}}if(ST.camadas.usgs){for(const q of ST.usgs){L.circleMarker([q.lat,q.lon],{radius:Math.max(4,(q.mag||3)*1.4),color:"#0c121b",fillColor:"#a855f7",fillOpacity:.78,weight:1}).bindPopup(`<b>⚡ M${fmt(q.mag,1)}</b> · ${E(q.lugar)}`).addTo(ST._layerGroup)}}}async function mountLeaflet(){if(ST.sub!=="mapa"||typeof document==="undefined")return;const el=document.getElementById("rc1602-map");if(!el)return;const L=await ensureLeaflet();if(!L)return;if(ST._map){try{ST._map.remove()}catch(_){}ST._map=null;ST._satLayer=null}el.innerHTML="";const map=L.map(el,{zoomControl:true,worldCopyJump:true}).setView([10,-25],2);L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",{attribution:"Tiles &copy; Esri",maxZoom:14}).addTo(map);L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",{maxZoom:14,opacity:.72}).addTo(map);ST._map=map;ST._layerGroup=L.layerGroup().addTo(map);paintLeafletLayers();setTimeout(()=>{try{map.invalidateSize()}catch(_){}},150);setTimeout(()=>{try{map.invalidateSize()}catch(_){}},600)}function syncKpisDom(container){if(!container)return;const eo=container.querySelector('[data-rc-kpi="eonet"]');if(eo)eo.textContent=ST.eonet.length?String(ST.eonet.length):"—";const us=container.querySelector('[data-rc-kpi="usgs"]');if(us)us.textContent=ST.usgs.length?String(ST.usgs.length):"—";const up=container.querySelector('[data-rc-updated="1"]');if(up&&ST.atualizadoEm)up.textContent=ST.atualizadoEm}function mount(container){if(!container)return;const render=()=>{container.innerHTML=renderHtml();if(ST.sub==="mapa")void mountLeaflet()};render();if(!ST.atualizadoEm){void carregarDadosVivos(false).then(()=>{if(document.body.contains(container)){if(ST.sub==="mapa"&&ST._map){paintLeafletLayers();syncKpisDom(container)}else{render()}}})}if(!container._rcBound){container._rcBound=true;container.addEventListener("click",ev=>{const sub=ev.target.closest?.("[data-rc-sub]");if(sub){ST.sub=sub.dataset.rcSub;render();return}if(ev.target.closest?.("[data-rc-refresh]")){void carregarDadosVivos(true).then(()=>render());return}if(ev.target.closest?.("[data-rc-center]")&&ST._map){ST._map.setView([10,-25],2)}});container.addEventListener("change",ev=>{const cb=ev.target.closest?.("[data-rc-layer]");if(!cb)return;ST.camadas[cb.dataset.rcLayer]=!!cb.checked;if(ST._map)paintLeafletLayers();else render()})}}return Object.freeze({VERSAO:VERSAO,PORTOS_BR:PORTOS_BR,PORTOS_GLOBAIS:PORTOS_GLOBAIS,ZONAS_TENSAO:ZONAS_TENSAO,ROTAS_MARITIMAS:ROTAS_MARITIMAS,PRACAS_CLIMA:PRACAS_CLIMA,state:ST,carregarDadosVivos:carregarDadosVivos,renderHtml:renderHtml,mount:mount})});
;
/* === gex-vanna-charm-v1618.js === */
/* Gerado de src/market/gex-vanna-charm-v1618.js · SHA256 bb5517396c4996e85fc50e9446fdc75e6e4750fee9b0a20e41b25216143b7d98 */
(function(w){"use strict";const WORKER_DEFAULT="https://diario-trader.lucianosilva43567.workers.dev";const ATIVOS=[{id:"SPX",nome:"SPX · S&P 500"},{id:"SPY",nome:"SPY · ETF S&P"},{id:"QQQ",nome:"QQQ · Nasdaq"},{id:"EWZ",nome:"EWZ · Brasil NY"}];const DTES=[{id:"0dte",label:"0DTE"},{id:"0-1",label:"0–1 DTE"},{id:"1-5",label:"1–5 DTE"},{id:"all",label:"Todos (≤45d)"}];const GUIA_TABELA=[{strikeVsSpot:"Acima do Spot",vanna:"+ direita",charm:"− esquerda",dealers:"LONG opções (clientes venderam)",gex:"+ (Long Γ)",clock:"▲ COMPRA: puxa o spot pra cima até K",clockCls:"up",acao:"Ímã / Pin de cima: Long Gamma desacelera a aproximação e trava o preço ao encostar no strike (ex.: Call Wall)."},{strikeVsSpot:"Acima do Spot",vanna:"− esquerda",charm:"+ direita",dealers:"SHORT opções (clientes compraram)",gex:"− (Short Γ)",clock:"▼ VENDA: vende nos repiques abaixo de K",clockCls:"dn",acao:"Teto / Tampa (Lid) enquanto o preço fica abaixo; se romper com força, Short Gamma pode disparar squeeze e inverter para COMPRA."},{strikeVsSpot:"Abaixo do Spot",vanna:"− esquerda",charm:"+ direita",dealers:"LONG opções (clientes venderam)",gex:"+ (Long Γ)",clock:"▼ VENDA: puxa o spot pra baixo até K",clockCls:"dn",acao:"Ímã / Pin de baixo: atrai o preço de volta para o strike e amortece a queda."},{strikeVsSpot:"Abaixo do Spot",vanna:"+ direita",charm:"− esquerda",dealers:"SHORT opções (clientes compraram)",gex:"− (Short Γ)",clock:"▲ COMPRA: sustenta quedas acima de K",clockCls:"up",acao:"Piso / Suporte (Floor) enquanto segura; se perder o nível, vira teto (Regra da Virada) e Short Gamma acelera a queda."}];const E=s=>String(s==null?"":s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));const fmtMoney=v=>{if(v==null||!Number.isFinite(+v))return"—";const n=+v,abs=Math.abs(n),sig=n>=0?"+":"-";if(abs>=1e9)return`${sig}$${(abs/1e9).toFixed(2).replace(".",",")}B`;if(abs>=1e6)return`${sig}$${(abs/1e6).toFixed(1).replace(".",",")}M`;if(abs>=1e3)return`${sig}$${(abs/1e3).toFixed(0)}k`;return`${sig}$${Math.round(abs)}`};const fmtPx=v=>v!=null&&Number.isFinite(+v)?(+v).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";const fmtK=v=>v!=null&&Number.isFinite(+v)?(+v).toLocaleString("pt-BR",{maximumFractionDigits:2}):"—";function classificarStrike(k,spot,gex,vanna,charm){const distPct=spot>0?(k-spot)/spot:0;const atSpot=Math.abs(distPct)<.0012;const lado=atSpot?"AT_SPOT":k>spot?"ABOVE":"BELOW";const dealer=gex>=0?"LONG":"SHORT";const fluxoRelogio=charm<0?"BUY":charm>0?"SELL":"NEUTRAL";if(atSpot){return{lado:lado,dealer:dealer,fluxoRelogio:fluxoRelogio,papel:"No Spot (Meio da Virada)",resumo:"Vanna e Charm zeram no cruzamento; leia o feixe de GEX.",cor:"amb"}}if(lado==="ABOVE"&&dealer==="LONG"){return{lado:lado,dealer:dealer,fluxoRelogio:"BUY",papel:"Ímã / Pin de cima",resumo:"Dealers LONG Γ: absorvem movimentos e puxam devagar até colar no strike.",cor:"grn"}}if(lado==="ABOVE"&&dealer==="SHORT"){return{lado:lado,dealer:dealer,fluxoRelogio:"SELL",papel:"Teto / Tampa (Lid)",resumo:"Dealers SHORT Γ: Charm vende nos repiques; se romper, risco de squeeze.",cor:"red"}}if(lado==="BELOW"&&dealer==="LONG"){return{lado:lado,dealer:dealer,fluxoRelogio:"SELL",papel:"Ímã / Pin de baixo",resumo:"Dealers LONG Γ: puxam o preço para baixo até o strike e amortecem quedas.",cor:"grn"}}return{lado:lado,dealer:dealer,fluxoRelogio:"BUY",papel:"Piso / Suporte (Floor)",resumo:"Dealers SHORT Γ: sustenta quedas; se perder o nível, vira teto e acelera a queda.",cor:"red"}}function opiniaoSemDados(ativo,spot){const manchete=`${ativo}: sem contratos com Open Interest ou volume nesta janela, então não há regime para ler agora.`;return{vies:"SEM DADOS",manchete:manchete,faixa:null,pilares:{fechamento:"Sem paredes de gamma calculadas: falta Open Interest ou volume nos vencimentos desta janela.",relogio:"Fluxo do relógio (Charm) não calculado sem contratos.",vanna:"Vanna não calculado sem contratos.",invalidacao:"Toque em Atualizar no próximo pregão ou escolha Todos (≤45d)."},texto_post:[`$${ativo} · Leitura GEX / Vanna & Charm (Spot ${fmtK(spot)})`,"",manchete].join("\n")}}const CHAVE_ULTIMO=(ativo,dte)=>`dt1636:gex:${ativo}:${dte}`;function salvarUltimo(ativo,dte,j){try{if(!j?.strikes?.length||j.ultimo_salvo)return;const{opiniao:opiniao,...resto}=j;w.localStorage?.setItem(CHAVE_ULTIMO(ativo,dte),JSON.stringify(resto))}catch{}}function lerUltimo(ativo,dte){try{const j=JSON.parse(w.localStorage?.getItem(CHAVE_ULTIMO(ativo,dte))||"null");return j?.strikes?.length?j:null}catch{return null}}function quandoTxt(iso){const ms=Date.parse(iso||"");if(!Number.isFinite(ms))return"data desconhecida";return new Date(ms).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}function prepararResposta(j,ativo,dte){if(j?.strikes?.length){salvarUltimo(ativo,dte,j);return j}const salvo=lerUltimo(ativo,dte);if(salvo){return{...salvo,ultimo_salvo:true,opiniao:null,aviso:`FECHADO · sem contratos com Open Interest ou volume agora. Mostrando a última leitura salva neste aparelho (${quandoTxt(salvo.gerado)}).`}}return{...j,regime:"SEM DADOS",opiniao:opiniaoSemDados(j?.ativo||ativo,j?.spot)}}function gerarOpiniaoReal(calc){const{ativo:ativo,spot:spot,regime:regime,net_gex:net_gex,net_vanna:net_vanna,net_charm:net_charm,clock:clock,niveis:niveis,strikes:strikes=[]}=calc;if(!strikes.length||regime==="SEM DADOS")return opiniaoSemDados(ativo,spot);const cw=niveis?.call_wall;const pw=niveis?.put_wall;const flip=niveis?.gamma_flip;const above=strikes.filter(s=>s.k>spot).sort((a,b)=>Math.abs(b.gex)-Math.abs(a.gex))[0]||cw;const below=strikes.filter(s=>s.k<spot).sort((a,b)=>Math.abs(b.gex)-Math.abs(a.gex))[0]||pw;const isLong=regime==="LONG Γ";const clockBuy=clock?.direcao==="BUY";const clockSell=clock?.direcao==="SELL";const esTxt=clock?.es_hora?` (~${clock.es_hora.toLocaleString("pt-BR")} contratos ES/h)`:"";let manchete="";let vies="NEUTRO";if(above&&above.dealer==="LONG"&&clockBuy){manchete=`${ativo}: difícil fechar acima de ${fmtK(above.k)} — Charm puxa para cima, mas Long Γ absorve no alvo.`;vies="ALTA CONTROLADA (PIN)"}else if(above&&above.dealer==="SHORT"&&clockSell){manchete=`${ativo}: teto pesado em ${fmtK(above.k)} — Charm vende nos repiques (só estoura se romper com squeeze).`;vies="TETO / REJEIÇÃO"}else if(!isLong&&below&&below.dealer==="SHORT"){manchete=`${ativo} em Short Γ: se perder ${fmtK(below.k)}, o piso vira teto e o hedge acelera a queda.`;vies="ALERTA DE ACELERAÇÃO"}else if(isLong&&cw&&pw){manchete=`${ativo} travado em Long Γ entre ${fmtK(pw.k)} e ${fmtK(cw.k)} — mercado tende a oscilar contido na faixa.`;vies="FAIXA CONTROLADA"}else{manchete=`${ativo} em ${regime} (${fmtMoney(net_gex)}) com spot em ${fmtK(spot)}.`;vies=isLong?"LONG Γ":"SHORT Γ"}const fechamento=above?above.dealer==="LONG"?`O strike ${fmtK(above.k)} (${fmtMoney(above.gex)}) é um ímã Long Γ: conforme o preço encosta lá, os dealers vendem na subida para manter o hedge, travando o fechamento perto ou abaixo de ${fmtK(above.k)}.`:`O strike ${fmtK(above.k)} (${fmtMoney(above.gex)}) é uma tampa Short Γ: enquanto o preço fica abaixo, o relógio gera venda nos repiques. Só muda de figura se romper ${fmtK(above.k)} com volume (risco de squeeze).`:`Sem parede dominante acima do spot atual (${fmtK(spot)}).`;const relogio=clockBuy?`Fluxo do relógio (Charm) COMPRADOR (${fmtMoney(net_charm)}/d${esTxt}): só pelo passar das horas até o fechamento, os dealers precisam comprar futuros para ajustar o delta — criando pressão altista mecânica.`:clockSell?`Fluxo do relógio (Charm) VENDEDOR (${fmtMoney(net_charm)}/d${esTxt}): conforme o tempo passa, os dealers desovam futuros nos repiques, pesando contra qualquer tentativa de alta.`:`Fluxo do relógio (Charm) próximo de neutro no momento — direção depende mais do fluxo direcional e da volatilidade.`;const vannaTxt=net_vanna>0?`Vanna líquido positivo (${fmtMoney(net_vanna)}): queda da volatilidade (IV/VIX) ajuda a puxar compra adicional de hedge.`:net_vanna<0?`Vanna líquido negativo (${fmtMoney(net_vanna)}): alta da volatilidade (IV/VIX) pressiona venda adicional dos dealers.`:`Vanna próximo de neutro.`;const invalidacao=below?below.dealer==="SHORT"?`Risco / Regra da Virada: o strike ${fmtK(below.k)} (${fmtMoney(below.gex)}) funciona como piso enquanto segura. Se o preço perder ${fmtK(below.k)} (ou se compradores de opções realizarem lucro antes do fechamento), o piso vira teto e o Short Γ acelera a queda.`:`Suporte em ${fmtK(below.k)} (${fmtMoney(below.gex)}, Long Γ) amortece recuos.${flip?` Fique atento ao Gamma Flip em ${fmtK(flip)}: abaixo dele o mercado entra em regime mais volátil.`:""}`:flip?`Gamma Flip em ${fmtK(flip)}: cruzar esse ponto muda o regime de volatilidade do pregão.`:"Acompanhe mudança de volume/IV no strike mais próximo do spot.";const texto_post=[`$${ativo} · Leitura GEX / Vanna & Charm (Spot ${fmtK(spot)})`,"",manchete,"",`• Fechamento / Teto: ${fechamento}`,`• Fluxo do Relógio: ${relogio}`,`• Risco / Virada: ${invalidacao}`].join("\n");return{vies:vies,manchete:manchete,faixa:pw&&cw?`${fmtK(pw.k)} – ${fmtK(cw.k)}`:null,pilares:{fechamento:fechamento,relogio:relogio,vanna:vannaTxt,invalidacao:invalidacao},texto_post:texto_post}}function simularSpot(baseData,novoSpot){if(!baseData||!Array.isArray(baseData.strikes)||!Number.isFinite(+novoSpot))return baseData;const origSpot=baseData.spot;const strikes=baseData.strikes.map(s=>{const cruzou=s.k>origSpot&&s.k<novoSpot||s.k<origSpot&&s.k>novoSpot;const atNow=Math.abs((s.k-novoSpot)/novoSpot)<.0012;const vanna=atNow?0:cruzou?-(s.vanna||0):s.vanna||0;const charm=atNow?0:cruzou?-(s.charm||0):s.charm||0;const cls=classificarStrike(s.k,novoSpot,s.gex,vanna,charm);return{...s,vanna:vanna,charm:charm,cruzou:cruzou,distPts:+(s.k-novoSpot).toFixed(2),distPct:+((s.k-novoSpot)/novoSpot*100).toFixed(2),...cls}});const netVanna=strikes.reduce((a,s)=>a+s.vanna,0);const netCharm=strikes.reduce((a,s)=>a+s.charm,0);const pos=strikes.filter(s=>s.gex>0).sort((a,b)=>b.gex-a.gex);const neg=strikes.filter(s=>s.gex<0).sort((a,b)=>a.gex-b.gex);const callWall=strikes.filter(s=>s.k>=novoSpot&&s.gex>0).sort((a,b)=>b.gex-a.gex)[0]||pos[0];const putWall=strikes.filter(s=>s.k<=novoSpot&&s.gex<0).sort((a,b)=>a.gex-b.gex)[0]||neg[0];const clockDir=netCharm<0?"BUY":netCharm>0?"SELL":"NEUTRAL";const usdHora=Math.round(Math.abs(netCharm)/6.5);const esHora=baseData.clock?.es_hora!=null&&baseData.clock?.usd_hora>0?Math.round(usdHora/baseData.clock.usd_hora*baseData.clock.es_hora):null;const sim={...baseData,spot:+Number(novoSpot).toFixed(2),simulado:Math.abs(novoSpot-origSpot)>=.01,spot_original:origSpot,net_vanna:Math.round(netVanna),net_charm:Math.round(netCharm),clock:{direcao:clockDir,usd_hora:usdHora,es_hora:esHora},niveis:{...baseData.niveis,call_wall:callWall,put_wall:putWall,pos1:pos[0],pos2:pos[1],neg1:neg[0],neg2:neg[1]},strikes:strikes};sim.opiniao=gerarOpiniaoReal(sim);return sim}function exemploEstudo(){const spot=7170.04;const raw=[{k:7140,gex:-21e8,vanna:14e6,charm:-65e7,oiC:1200,oiP:4900},{k:7150,gex:-34e8,vanna:26e6,charm:-115e7,oiC:1850,oiP:7400},{k:7155,gex:-19e8,vanna:18e6,charm:-82e7,oiC:1400,oiP:4100},{k:7160,gex:-1021e7,vanna:58e6,charm:-245e7,oiC:14800,oiP:6200},{k:7165,gex:185e7,vanna:-12e6,charm:42e7,oiC:5100,oiP:2800},{k:7170,gex:418e7,vanna:4e6,charm:-15e7,oiC:9400,oiP:4200},{k:7175,gex:23e8,vanna:22e6,charm:-68e7,oiC:6100,oiP:2900},{k:7180,gex:16e8,vanna:34e6,charm:-95e7,oiC:5300,oiP:2100},{k:7185,gex:-423e7,vanna:-28e6,charm:85e7,oiC:8900,oiP:1900},{k:7190,gex:24e8,vanna:48e6,charm:-135e7,oiC:7200,oiP:1500},{k:7195,gex:285e7,vanna:62e6,charm:-165e7,oiC:8400,oiP:1200},{k:7200,gex:519e7,vanna:84e6,charm:-235e7,oiC:18200,oiP:1100},{k:7205,gex:195e7,vanna:38e6,charm:-92e7,oiC:6300,oiP:800},{k:7210,gex:12e8,vanna:21e6,charm:-45e7,oiC:4200,oiP:600}];const strikes=raw.map(r=>({...r,distPts:+(r.k-spot).toFixed(2),distPct:+((r.k-spot)/spot*100).toFixed(2),...classificarStrike(r.k,spot,r.gex,r.vanna,r.charm)}));const pos=strikes.filter(s=>s.gex>0).sort((a,b)=>b.gex-a.gex);const neg=strikes.filter(s=>s.gex<0).sort((a,b)=>a.gex-b.gex);const out={ok:true,modo_estudo:true,ativo:"SPX",nome:"S&P 500 (SPX) · Exemplo Didático",spot:spot,chg:.42,regime:"LONG Γ",base_calculo:"estudo_didatico",fonte:"Modo Estudo (Exemplo SPX 7.170 / 7.200 / 7.160)",gerado:(new Date).toISOString(),vencimentos:["0DTE (Estudo)"],net_gex:498e7,net_vanna:1121e5,net_charm:-421e7,clock:{direcao:"BUY",usd_hora:647e6,es_hora:1805},niveis:{call_wall:pos[0],put_wall:neg[0],gamma_flip:7165,pos1:pos[0],pos2:pos[1],neg1:neg[0],neg2:neg[1]},strikes:strikes};out.opiniao=gerarOpiniaoReal(out);return out}function getWorkerBase(){try{const cfg=w.DIARIO_CONFIG||w.CONFIG||{};if(cfg.cloudflareUrl)return String(cfg.cloudflareUrl).replace(/\/+$/,"");if(cfg.workerUrl)return String(cfg.workerUrl).replace(/\/+$/,"");if(w.DiarioCloudflare?.base)return String(w.DiarioCloudflare.base).replace(/\/+$/,"")}catch{}return WORKER_DEFAULT}function injectCss(){if(document.getElementById("gex-v1618-css"))return;const st=document.createElement("style");st.id="gex-v1618-css";st.textContent=`\n      .gex18-wrap{display:flex;flex-direction:column;gap:10px;height:100%;min-height:540px;color:#e2e8f0;font-family:Inter,system-ui,-apple-system,sans-serif}\n      .gex18-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;background:var(--tm-a,#0d1320);border:1px solid var(--tm-d,#1e293b);border-radius:8px}\n      .gex18-grp{display:inline-flex;gap:4px;align-items:center}\n      .gex18-sep{width:1px;height:18px;background:var(--tm-d,#1e293b);margin:0 4px}\n      .gex18-btn{background:var(--tm-b,#111827);color:#cbd5e1;border:1px solid var(--tm-d,#263248);border-radius:6px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;transition:.15s}\n      .gex18-btn:hover{border-color:#60a5fa;color:#fff}\n      .gex18-btn.on{background:#1d4ed8;border-color:#3b82f6;color:#fff}\n      .gex18-btn.purp.on{background:#6d28d9;border-color:#8b5cf6;color:#fff}\n      .gex18-btn.amb{border-color:#d97706;color:#fbbf24}\n      .gex18-btn.amb.on{background:#b45309;color:#fff}\n      .gex18-btn.grn{border-color:#059669;color:#34d399}\n      .gex18-btn.grn:hover{background:#065f46;color:#fff}\n      .gex18-meta{margin-left:auto;font-size:11px;color:#94a3b8;display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n      .gex18-opinion{background:linear-gradient(135deg,var(--tm-b,#0f172a) 0%,var(--tm-b,#131c31) 100%);border:1px solid #3b82f6;border-left:4px solid #38bdf8;border-radius:9px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}\n      .gex18-op-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}\n      .gex18-op-badge{display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:#1e3a8a;color:#93c5fd}\n      .gex18-op-head{font-size:15px;font-weight:800;color:#f8fafc;line-height:1.35}\n      .gex18-op-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}\n      .gex18-op-p{background:var(--tm-a,#0b111e);border:1px solid var(--tm-d,#1e293b);border-radius:7px;padding:8px 10px;font-size:11.5px;line-height:1.42;color:#cbd5e1}\n      .gex18-op-p b{color:#f8fafc;display:block;font-size:10px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:3px}\n      .gex18-sim{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;background:var(--tm-a,#0b111e);border:1px solid var(--tm-d,#263248);border-radius:8px;font-size:11px;color:#cbd5e1}\n      .gex18-sim input[type=range]{flex:1;min-width:160px;accent-color:#fbbf24;cursor:pointer}\n      .gex18-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px}\n      .gex18-kpi{background:var(--tm-a,#0b111e);border:1px solid var(--tm-d,#1e293b);border-radius:8px;padding:8px 10px}\n      .gex18-kpi-l{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8;font-weight:700}\n      .gex18-kpi-v{font-size:16px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}\n      .gex18-kpi-s{font-size:10px;color:#64748b;margin-top:2px}\n      .gex18-grn{color:#34d399}.gex18-red{color:#f87171}.gex18-amb{color:#fbbf24}.gex18-purp{color:#c084fc}.gex18-teal{color:#2dd4bf}\n      .gex18-main{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(270px,1fr);gap:10px;align-items:stretch}\n      @media (max-width:960px){.gex18-main{grid-template-columns:1fr}}\n      .gex18-card{background:var(--tm-a,#0b111e);border:1px solid var(--tm-d,#1e293b);border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:8px}\n      .gex18-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid var(--tm-d,#1e293b);padding-bottom:6px;font-size:11px;font-weight:800;letter-spacing:.04em;color:#cbd5e1;text-transform:uppercase}\n      .gex18-leg{display:flex;gap:10px;flex-wrap:wrap;font-size:10px;font-weight:600;text-transform:none;letter-spacing:0;color:#94a3b8}\n      .gex18-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:middle}\n      .gex18-svgwrap{position:relative;width:100%;overflow-x:auto}\n      .gex18-tip{background:var(--tm-b,#0f172a);border:1px solid var(--tm-e,#334155);border-radius:6px;padding:7px 9px;font-size:11px;color:#e2e8f0;min-height:42px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}\n      .gex18-lvl{background:var(--tm-b,#0f172a);border:1px solid var(--tm-d,#1e293b);border-radius:7px;padding:8px 10px;display:flex;flex-direction:column;gap:3px}\n      .gex18-lvl.grn{border-left:3px solid #10b981}.gex18-lvl.red{border-left:3px solid #ef4444}\n      .gex18-lvl-top{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:800}\n      .gex18-lvl-sub{font-size:11px;color:#94a3b8;line-height:1.35}\n      .gex18-banner{background:#1c1917;border:1px solid #d97706;border-radius:7px;padding:8px 10px;font-size:11px;color:#fde68a;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}\n      .gex18-guide{background:var(--tm-a,#0b111e);border:1px solid var(--tm-e,#334155);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:10px}\n      .gex18-tbl{width:100%;border-collapse:collapse;font-size:11px}\n      .gex18-tbl th{text-align:left;padding:6px 8px;background:var(--tm-b,#111827);color:#94a3b8;border-bottom:1px solid var(--tm-d,#1e293b);font-size:10px;text-transform:uppercase}\n      .gex18-tbl td{padding:7px 8px;border-bottom:1px solid var(--tm-c,#162032);vertical-align:top;line-height:1.35}\n      .gex18-hooks{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n      @media (max-width:760px){.gex18-hooks{grid-template-columns:1fr}}\n      .gex18-box{background:var(--tm-b,#0f172a);border:1px solid var(--tm-d,#1e293b);border-radius:7px;padding:9px 11px;font-size:11.5px;line-height:1.45;color:#cbd5e1}\n      .gex18-box b{color:#f8fafc}\n    `;document.head.appendChild(st)}function renderChartSvg(data){const strikes=Array.isArray(data?.strikes)?data.strikes:[];if(!strikes.length){const vencs=Array.isArray(data?.vencimentos)&&data.vencimentos.length?data.vencimentos.slice(0,3).join(", "):"";return`<div style="padding:28px 18px;text-align:center;color:#94a3b8;font-size:12px;display:grid;gap:10px;justify-items:center">\n        <b style="color:#f8fafc">Sem contratos com Open Interest ou volume nesta janela</b>\n        <span>${vencs?`O feed atrasado OPRA da TradingView retornou vencimentos (${E(vencs)}), mas sem OI nem volume publicados agora.`:"Nenhuma cadeia com OI ou volume retornou do provedor OPRA agora."}</span>\n        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">\n          <button type="button" class="gex18-btn" data-gex-refresh="1">↻ Atualizar agora</button>\n          <button type="button" class="gex18-btn amb" data-gex-estudo="1">🧪 Abrir Exemplo 7.200</button>\n        </div>\n      </div>`}const spot=data.spot;const sorted=[...strikes].sort((a,b)=>Math.abs(a.k-spot)-Math.abs(b.k-spot)).slice(0,26).sort((a,b)=>b.k-a.k);const W=640,rowH=22,padT=18,padB=22;const H=Math.max(320,padT+padB+sorted.length*rowH);const xLbl=58,xRight=W-18,plotW=xRight-xLbl,midX=xLbl+plotW/2,halfW=plotW/2-10;const maxGex=Math.max(1,...sorted.map(s=>Math.abs(s.gex||0)));const maxVan=Math.max(1,...sorted.map(s=>Math.abs(s.vanna||0)));const maxCha=Math.max(1,...sorted.map(s=>Math.abs(s.charm||0)));const yOf=i=>padT+i*rowH+rowH/2;const vanPts=sorted.map((s,i)=>`${(midX+(s.vanna||0)/maxVan*halfW*.92).toFixed(1)},${yOf(i).toFixed(1)}`);const chaPts=sorted.map((s,i)=>`${(midX+(s.charm||0)/maxCha*halfW*.92).toFixed(1)},${yOf(i).toFixed(1)}`);const yFirst=yOf(0).toFixed(1),yLast=yOf(sorted.length-1).toFixed(1);const vanPoly=`${midX.toFixed(1)},${yFirst} ${vanPts.join(" ")} ${midX.toFixed(1)},${yLast}`;const chaPoly=`${midX.toFixed(1)},${yFirst} ${chaPts.join(" ")} ${midX.toFixed(1)},${yLast}`;let spotY=yOf(Math.floor(sorted.length/2));if(spot>=sorted[0].k)spotY=yOf(0)-6;else if(spot<=sorted[sorted.length-1].k)spotY=yOf(sorted.length-1)+6;else{for(let i=0;i<sorted.length-1;i++){if(sorted[i].k>=spot&&sorted[i+1].k<=spot){const frac=(sorted[i].k-spot)/Math.max(1e-6,sorted[i].k-sorted[i+1].k);spotY=yOf(i)+frac*rowH;break}}}const cwK=data.niveis?.call_wall?.k;const pwK=data.niveis?.put_wall?.k;const flipK=data.niveis?.gamma_flip;const rowsSvg=sorted.map((s,i)=>{const y=yOf(i);const bw=Math.max(2,Math.abs(s.gex||0)/maxGex*halfW*.88);const isPos=(s.gex||0)>=0;const bx=isPos?midX:midX-bw;const fill=isPos?"#10b981":"#ef4444";const isCW=cwK!=null&&s.k===cwK;const isPW=pwK!=null&&s.k===pwK;const isFl=flipK!=null&&s.k===flipK;const tag=isCW?" +Γ1":isPW?" -Γ1":isFl?" FLIP":s.cruzou?" VIROU":"";const tagCol=isCW?"#34d399":isPW?"#f87171":"#fbbf24";return`<g class="gex18-row" data-k="${s.k}" style="cursor:pointer">\n        <rect x="0" y="${(y-rowH/2).toFixed(1)}" width="${W}" height="${rowH}" fill="transparent"></rect>\n        <line x1="${xLbl}" y1="${y.toFixed(1)}" x2="${xRight}" y2="${y.toFixed(1)}" stroke="#162032" stroke-width="1"></line>\n        <text x="${xLbl-6}" y="${(y+3.5).toFixed(1)}" text-anchor="end" fill="${tag?tagCol:"#94a3b8"}" font-size="10.5" font-weight="${tag?"800":"600"}">${fmtK(s.k)}</text>\n        <rect x="${bx.toFixed(1)}" y="${(y-6).toFixed(1)}" width="${bw.toFixed(1)}" height="12" rx="2" fill="${fill}" fill-opacity="0.82"></rect>\n        ${tag?`<text x="${(isPos?bx+bw+5:bx-5).toFixed(1)}" y="${(y+3.5).toFixed(1)}" text-anchor="${isPos?"start":"end"}" fill="${tagCol}" font-size="9.5" font-weight="800">${tag.trim()} ${fmtMoney(s.gex)}</text>`:""}\n      </g>`}).join("");return`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgb(var(--gf-nv1,7 12 22)/1);border-radius:6px;border:1px solid rgb(var(--gf-nvb,22 32 50)/1)">\n      <line x1="${midX.toFixed(1)}" y1="${padT-8}" x2="${midX.toFixed(1)}" y2="${H-padB+4}" stroke="#334155" stroke-width="1" stroke-dasharray="3,3"></line>\n      <text x="${(midX-10).toFixed(1)}" y="12" text-anchor="end" fill="#f87171" font-size="9.5" font-weight="700">◀ SHORT Γ / CHARM COMPRA (−)</text>\n      <text x="${(midX+10).toFixed(1)}" y="12" text-anchor="start" fill="#34d399" font-size="9.5" font-weight="700">LONG Γ / CHARM VENDA (+) ▶</text>\n      <polygon points="${vanPoly}" fill="#a855f7" fill-opacity="0.18" stroke="#c084fc" stroke-width="1.5"></polygon>\n      <polygon points="${chaPoly}" fill="#14b8a6" fill-opacity="0.16" stroke="#2dd4bf" stroke-width="1.5"></polygon>\n      ${rowsSvg}\n      <line x1="${xLbl}" y1="${spotY.toFixed(1)}" x2="${xRight}" y2="${spotY.toFixed(1)}" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="5,3"></line>\n      <rect x="${xLbl+4}" y="${(spotY-9).toFixed(1)}" width="${data.simulado?152:112}" height="16" rx="3" fill="${data.simulado?"#7c2d12":"#b45309"}"></rect>\n      <text x="${xLbl+10}" y="${(spotY+2.5).toFixed(1)}" fill="#fff" font-size="10" font-weight="800">${data.simulado?"SIMULADO ":"SPOT "}${fmtPx(spot)}</text>\n    </svg>`}function renderGuiaHtml(){return`<div class="gex18-guide">\n      <div class="gex18-hd">\n        <span>📖 Guia Didático · LR Vanna &amp; Charm (Decodificando cada Strike)</span>\n        <span style="font-size:10px;color:#94a3b8;text-transform:none">Baseado na tabela intraday de fluxo de dealers</span>\n      </div>\n      <div style="overflow-x:auto">\n        <table class="gex18-tbl">\n          <thead>\n            <tr>\n              <th>Strike vs Spot</th><th>Vanna</th><th>Charm</th><th>Posição Dealers</th><th>GEX</th><th>Fluxo do Relógio (Charm)</th><th>Como o preço tende a agir</th>\n            </tr>\n          </thead>\n          <tbody>\n            ${GUIA_TABELA.map(r=>`<tr>\n              <td><b>${E(r.strikeVsSpot)}</b></td>\n              <td class="gex18-purp"><b>${E(r.vanna)}</b></td>\n              <td class="gex18-teal"><b>${E(r.charm)}</b></td>\n              <td>${E(r.dealers)}</td>\n              <td class="${r.gex.startsWith("+")?"gex18-grn":"gex18-red"}"><b>${E(r.gex)}</b></td>\n              <td class="${r.clockCls==="up"?"gex18-grn":"gex18-red"}"><b>${E(r.clock)}</b></td>\n              <td>${E(r.acao)}</td>\n            </tr>`).join("")}\n          </tbody>\n        </table>\n      </div>\n      <div class="gex18-hooks">\n        <div class="gex18-box">\n          <b>Dois macetes de memória:</b><br>\n          • <span class="gex18-purp"><b>VANNA</b></span> do <b>mesmo lado do strike</b> (direita/+ acima do spot; esquerda/− abaixo) → dealers <b>LONG</b> (ímã). Lado oposto → dealers <b>SHORT</b>.<br>\n          • <span class="gex18-teal"><b>CHARM</b></span> à <b>esquerda (−)</b> → dealers <b>COMPRAM</b> conforme o relógio corre. À <b>direita (+)</b> → dealers <b>VENDEM</b>.<br>\n          • Strikes onde dealers estão <b>SHORT</b> também têm <b>GEX negativo</b> (o hedge persegue o movimento).\n        </div>\n        <div class="gex18-box">\n          <b>A Regra da Virada (Flip Rule) &amp; Como usar no pregão:</b><br>\n          • Quando o preço cruza um strike, <b>os dois lóbulos invertem de lado</b> sem ninguém operar (a opção mudou de OTM para ITM).<br>\n          • Use o <b>Simulador de Spot</b> acima para testar na hora o que acontece se um piso ou teto romper.<br>\n          • Strike <b>em cima do Spot</b> zera Vanna/Charm no meio da virada — olhe o feixe de <b>GEX</b>.\n        </div>\n      </div>\n    </div>`}function renderNivelCard(tag,item,cls){if(!item)return"";const dist=item.distPts!=null?`${item.distPts>=0?"+":""}${fmtK(item.distPts)} pts`:"";return`<div class="gex18-lvl ${cls}">\n      <div class="gex18-lvl-top">\n        <span><span class="${cls==="grn"?"gex18-grn":"gex18-red"}">${E(tag)}</span> · Strike ${fmtK(item.k)} <span style="color:#94a3b8;font-weight:600;font-size:11px">(${E(dist)})</span></span>\n        <span class="${cls==="grn"?"gex18-grn":"gex18-red"}">${fmtMoney(item.gex)}</span>\n      </div>\n      <div class="gex18-lvl-sub"><b>${E(item.papel)}</b> · ${E(item.resumo)}</div>\n    </div>`}function mount(container,opts={}){if(!container)return;injectCss();const st={ativo:(opts.ativo||"SPX").toUpperCase(),dte:opts.dte||"0-1",showGuide:false,modoEstudo:false,loading:false,erro:null,baseData:null,simSpot:null,copiado:false};function currentData(){if(!st.baseData)return null;if(st.simSpot!=null&&Math.abs(st.simSpot-st.baseData.spot)>=.01){return simularSpot(st.baseData,st.simSpot)}if(!st.baseData.opiniao)st.baseData.opiniao=gerarOpiniaoReal(st.baseData);return st.baseData}function draw(){const d=currentData();const op=d?.opiniao;const clockDir=d?.clock?.direcao||"NEUTRAL";const clockTxt=clockDir==="BUY"?"▲ COMPRA":clockDir==="SELL"?"▼ VENDA":"NEUTRO";const clockCls=clockDir==="BUY"?"gex18-grn":clockDir==="SELL"?"gex18-red":"gex18-amb";const esSub=d?.clock?.es_hora?`~${d.clock.es_hora.toLocaleString("pt-BR")} ES/h`:d?.clock?.usd_hora?`${fmtMoney(d.clock.usd_hora)}/h`:"Fluxo por hora";const ks=d?.strikes?.length?d.strikes.map(s=>s.k):[];const minK=ks.length?Math.min(...ks):d?.spot?d.spot*.98:0;const maxK=ks.length?Math.max(...ks):d?.spot?d.spot*1.02:100;const stepK=d?.spot>1e3?1:d?.spot>100?.5:.1;container.innerHTML=`<div class="gex18-wrap">\n        <div class="gex18-bar">\n          <div class="gex18-grp">\n            ${ATIVOS.map(a=>`<button type="button" class="gex18-btn${!st.modoEstudo&&st.ativo===a.id?" on":""}" data-gex-ativo="${a.id}">${a.id}</button>`).join("")}\n          </div>\n          <span class="gex18-sep"></span>\n          <div class="gex18-grp">\n            ${DTES.map(t=>`<button type="button" class="gex18-btn purp${st.dte===t.id?" on":""}" data-gex-dte="${t.id}">${t.label}</button>`).join("")}\n          </div>\n          <span class="gex18-sep"></span>\n          <button type="button" class="gex18-btn amb${!st.showGuide&&st.modoEstudo?" on":""}" data-gex-estudo="1">🧪 Exemplo 7.200</button>\n          <button type="button" class="gex18-btn${st.showGuide?" on":""}" data-gex-guia="1">📖 Tabela Guia</button>\n          <button type="button" class="gex18-btn" data-gex-refresh="1">${st.loading?"Carregando…":"↻ Atualizar"}</button>\n          <div class="gex18-meta">\n            <span>${E(d?.fonte||"OPRA · Black-Scholes")}</span>\n            ${d?.vencimentos?.length?`<span>Vencs: <b>${E(d.vencimentos.slice(0,3).join(", "))}</b></span>`:""}\n          </div>\n        </div>\n\n        ${st.erro?`<div class="gex18-banner">\n          <span>⚠️ ${E(st.erro)}</span>\n          ${st.modoEstudo?'<button type="button" class="gex18-btn amb" data-gex-refresh="1">↻ Tentar Ao Vivo</button>':'<button type="button" class="gex18-btn amb" data-gex-estudo="1">Abrir Exemplo 7.200</button>'}\n        </div>`:""}\n\n        ${!st.showGuide&&!st.erro&&d?.aviso?`<div class="gex18-banner" role="status"><span>${E(d.aviso)}</span></div>`:""}\n\n        ${st.showGuide?`<div style="margin-bottom:10px">${renderGuiaHtml()}<div style="margin-top:8px"><button type="button" class="gex18-btn amb" data-gex-estudo="1">← Voltar para Exemplo 7.200 / Fluxo</button></div></div>`:""}\n\n        ${!st.showGuide&&d&&op?`\n        <div class="gex18-opinion">\n          <div class="gex18-op-top">\n            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">\n              <span class="gex18-op-badge">🧠 Opinião Real · ${E(op.vies)}</span>\n              ${op.faixa?`<span style="font-size:11px;color:#94a3b8">Faixa provável: <b style="color:#f8fafc">${E(op.faixa)}</b></span>`:""}\n              ${d.simulado?`<span class="gex18-op-badge" style="background:#7c2d12;color:var(--gf-amb-tx,#fde68a)">🎯 Cenário Simulado (Spot ${fmtPx(d.spot)})</span>`:""}\n            </div>\n            <button type="button" class="gex18-btn grn" data-gex-copy="1">${st.copiado?"✓ Opinião copiada!":"📋 Copiar Opinião (Post / Nota)"}</button>\n          </div>\n          <div class="gex18-op-head">${E(op.manchete)}</div>\n          <div class="gex18-op-grid">\n            <div class="gex18-op-p"><b class="gex18-grn">1 · Fechamento / Teto</b>${E(op.pilares.fechamento)}</div>\n            <div class="gex18-op-p"><b class="gex18-teal">2 · Fluxo do Relógio (Charm)</b>${E(op.pilares.relogio)}</div>\n            <div class="gex18-op-p"><b class="gex18-purp">3 · Volatilidade (Vanna)</b>${E(op.pilares.vanna)}</div>\n            <div class="gex18-op-p"><b class="gex18-red">4 · Gatilho de Virada (Risco)</b>${E(op.pilares.invalidacao)}</div>\n          </div>\n        </div>\n\n        ${d.strikes?.length?`<div class="gex18-sim">\n          <span><b>🎯 Testar Regra da Virada (Simular Spot):</b></span>\n          <button type="button" class="gex18-btn" data-gex-step="-1">−${stepK*5}</button>\n          <input type="range" id="gex18-slider" min="${minK}" max="${maxK}" step="${stepK}" value="${d.spot}">\n          <button type="button" class="gex18-btn" data-gex-step="1">+${stepK*5}</button>\n          <span style="min-width:86px;text-align:right"><b class="gex18-amb">${fmtPx(d.spot)}</b></span>\n          ${d.simulado?`<button type="button" class="gex18-btn amb" data-gex-reset-spot="1">↺ Spot Real (${fmtPx(d.spot_original)})</button>`:""}\n        </div>`:""}\n\n        <div class="gex18-kpis">\n          <div class="gex18-kpi"><div class="gex18-kpi-l">SPOT (${E(d.ativo)})</div><div class="gex18-kpi-v gex18-amb">${fmtPx(d.spot)}</div><div class="gex18-kpi-s">${d.simulado?"Simulação ativa":d.modo_estudo?"Exemplo didático":d.ultimo_salvo?"Última leitura salva":!d.strikes?.length?"Sem OI nem volume":d.base_calculo==="open_interest"?"Base: Open Interest":"Base: Volume OPRA"}</div></div>\n          <div class="gex18-kpi"><div class="gex18-kpi-l">REGIME</div><div class="gex18-kpi-v ${d.regime==="LONG Γ"?"gex18-grn":d.regime==="SHORT Γ"?"gex18-red":"gex18-amb"}">${E(d.regime)}</div><div class="gex18-kpi-s">Net GEX: ${d.strikes?.length?fmtMoney(d.net_gex):"—"}</div></div>\n          <div class="gex18-kpi"><div class="gex18-kpi-l">CALL WALL (+Γ1)</div><div class="gex18-kpi-v gex18-grn">${fmtK(d.niveis?.call_wall?.k)}</div><div class="gex18-kpi-s">${d.niveis?.call_wall?fmtMoney(d.niveis.call_wall.gex):"—"}</div></div>\n          <div class="gex18-kpi"><div class="gex18-kpi-l">PUT WALL (−Γ1)</div><div class="gex18-kpi-v gex18-red">${fmtK(d.niveis?.put_wall?.k)}</div><div class="gex18-kpi-s">${d.niveis?.put_wall?fmtMoney(d.niveis.put_wall.gex):"—"}</div></div>\n          <div class="gex18-kpi"><div class="gex18-kpi-l">GAMMA FLIP</div><div class="gex18-kpi-v gex18-amb">${fmtK(d.niveis?.gamma_flip)}</div><div class="gex18-kpi-s">Divisor Long × Short Γ</div></div>\n          <div class="gex18-kpi"><div class="gex18-kpi-l">NET VANNA</div><div class="gex18-kpi-v gex18-purp">${d.strikes?.length?fmtMoney(d.net_vanna):"—"}</div><div class="gex18-kpi-s">$/ponto de IV</div></div>\n          <div class="gex18-kpi"><div class="gex18-kpi-l">RELÓGIO (CHARM)</div><div class="gex18-kpi-v ${clockCls}">${d.strikes?.length?clockTxt:"—"}</div><div class="gex18-kpi-s">${d.strikes?.length?`${E(esSub)} · ${fmtMoney(d.net_charm)}/d`:"Sem contratos"}</div></div>\n        </div>\n\n        <div class="gex18-main">\n          <div class="gex18-card">\n            <div class="gex18-hd">\n              <span>Perfil por Strike · GEX, Vanna &amp; Charm (${E(d.ativo)})</span>\n              <div class="gex18-leg">\n                <span><i class="gex18-dot" style="background:#10b981"></i>+GEX (Long Γ)</span>\n                <span><i class="gex18-dot" style="background:#ef4444"></i>−GEX (Short Γ)</span>\n                <span><i class="gex18-dot" style="background:#c084fc"></i>Vanna</span>\n                <span><i class="gex18-dot" style="background:#2dd4bf"></i>Charm</span>\n              </div>\n            </div>\n            <div class="gex18-svgwrap">${renderChartSvg(d)}</div>\n            <div class="gex18-tip" id="gex18-tip">Passe o mouse ou toque em qualquer strike do gráfico para ver GEX, Vanna, Charm e o papel do nível.</div>\n          </div>\n\n          <div class="gex18-card">\n            <div class="gex18-hd"><span>Maiores Níveis de Dealers (+Γ / −Γ)</span></div>\n            ${renderNivelCard("+Γ1",d.niveis?.pos1,"grn")}\n            ${renderNivelCard("+Γ2",d.niveis?.pos2,"grn")}\n            ${renderNivelCard("−Γ1",d.niveis?.neg1,"red")}\n            ${renderNivelCard("−Γ2",d.niveis?.neg2,"red")}\n          </div>\n        </div>`:!st.showGuide?`<div class="gex18-card" style="padding:36px;text-align:center;color:#94a3b8">${st.loading?"Calculando cadeia OPRA + Black-Scholes e gerando opinião real…":"Clique em Atualizar para carregar."}</div>`:""}\n      </div>`;container.querySelectorAll("[data-gex-ativo]").forEach(b=>{b.addEventListener("click",()=>{st.showGuide=false;st.modoEstudo=false;st.simSpot=null;st.ativo=b.getAttribute("data-gex-ativo");loadLive()})});container.querySelectorAll("[data-gex-dte]").forEach(b=>{b.addEventListener("click",()=>{st.showGuide=false;st.modoEstudo=false;st.simSpot=null;st.dte=b.getAttribute("data-gex-dte");loadLive()})});container.querySelectorAll("[data-gex-estudo]").forEach(bEst=>{bEst.addEventListener("click",()=>{if(st.showGuide){st.showGuide=false;st.modoEstudo=true;st.simSpot=null;st.baseData=exemploEstudo();draw();return}st.modoEstudo=!st.modoEstudo;st.simSpot=null;st.erro=null;if(st.modoEstudo){st.baseData=exemploEstudo();draw()}else{loadLive()}})});const bGuia=container.querySelector("[data-gex-guia]");if(bGuia){bGuia.addEventListener("click",()=>{st.showGuide=!st.showGuide;draw()})}container.querySelectorAll("[data-gex-refresh]").forEach(bRef=>{bRef.addEventListener("click",()=>{st.showGuide=false;st.modoEstudo=false;st.simSpot=null;loadLive()})});const bCopy=container.querySelector("[data-gex-copy]");if(bCopy&&op?.texto_post){bCopy.addEventListener("click",()=>{try{navigator.clipboard?.writeText(op.texto_post)}catch{}st.copiado=true;draw();setTimeout(()=>{st.copiado=false;draw()},2200)})}const slider=container.querySelector("#gex18-slider");if(slider){slider.addEventListener("input",ev=>{st.simSpot=Number(ev.target.value);draw()})}container.querySelectorAll("[data-gex-step]").forEach(b=>{b.addEventListener("click",()=>{if(!d)return;const dir=Number(b.getAttribute("data-gex-step"));st.simSpot=Math.max(minK,Math.min(maxK,d.spot+dir*stepK*5));draw()})});const bReset=container.querySelector("[data-gex-reset-spot]");if(bReset){bReset.addEventListener("click",()=>{st.simSpot=null;draw()})}const tip=container.querySelector("#gex18-tip");if(tip&&d?.strikes?.length){const byK=new Map(d.strikes.map(s=>[String(s.k),s]));container.querySelectorAll(".gex18-row").forEach(row=>{const show=()=>{const s=byK.get(row.getAttribute("data-k"));if(!s)return;tip.innerHTML=`<b>Strike ${fmtK(s.k)}</b> (${s.distPts>=0?"+":""}${fmtK(s.distPts)} pts) ·\n              GEX <b class="${s.gex>=0?"gex18-grn":"gex18-red"}">${fmtMoney(s.gex)}</b> ·\n              Vanna <b class="gex18-purp">${fmtMoney(s.vanna)}</b> ·\n              Charm <b class="gex18-teal">${fmtMoney(s.charm)}</b> ·\n              <span style="color:var(--gf-amb-tx,#fbbf24)"><b>${E(s.papel)}</b></span>`};row.addEventListener("mouseenter",show);row.addEventListener("click",show)})}}async function loadLive(){st.loading=true;st.erro=null;draw();try{const url=`${getWorkerBase()}/v1/gex-flow?ativo=${encodeURIComponent(st.ativo)}&dte=${encodeURIComponent(st.dte)}`;const r=await fetch(url,{signal:AbortSignal.timeout(12e3)});const j=await r.json().catch(()=>null);if(!r.ok||!j?.ok){const msg=r.status===404?"Rota /v1/gex-flow ainda não publicada no Worker da Cloudflare (rode wrangler deploy). Mostrando o Exemplo 7.200.":j?.erro||`Worker respondeu HTTP ${r.status}`;st.erro=msg;st.modoEstudo=true;st.baseData=exemploEstudo()}else{st.baseData=prepararResposta(j,st.ativo,st.dte)}}catch(err){st.erro=`Sem resposta do Worker (${err?.message||"rede"}). Mostrando o Exemplo 7.200.`;st.modoEstudo=true;st.baseData=exemploEstudo()}finally{st.loading=false;draw()}}loadLive()}w.DiarioGexFlow={mount:mount,classificarStrike:classificarStrike,gerarOpiniaoReal:gerarOpiniaoReal,simularSpot:simularSpot,exemploEstudo:exemploEstudo,prepararResposta:prepararResposta,opiniaoSemDados:opiniaoSemDados,GUIA_TABELA:GUIA_TABELA}})(typeof window!=="undefined"?window:globalThis);
;
/* === itick-vivo-v1605.js === */
/* Gerado de src/market/itick-vivo-v1605.js · SHA256 c192af9a19967297c379de0609566b83f80fbbd1ca5eb9d87b633e267b300bb2 */
(function(root){"use strict";const ALIAS={"^GSPC":"SPX","SP:SPX":"SPX","S&P 500":"SPX",SPX:"SPX","^NDX":"NDX","^IXIC":"NDX","NASDAQ:NDX":"NDX","NASDAQ 100":"NDX",NDX:"NDX","^DJI":"US30","DJ:DJI":"US30",DJI:"US30",US30:"US30",DOW:"US30","^VIX":"VIX","TVC:VIX":"VIX",VIX:"VIX","ES=F":"ES","ES1!":"ES","S&P FUT.":"ES",ES:"ES","NQ=F":"NQ","NQ1!":"NQ","NASDAQ FUT.":"NQ",NQ:"NQ","YM=F":"YM","YM1!":"YM","DOW FUT.":"YM",YM:"YM","CL=F":"CL","CL1!":"CL",WTI:"CL",CL:"CL","GC=F":"GC","GC1!":"GC",OURO:"GC",GOLD:"GC",GC:"GC"};const state={itens:{},em:"",temTokenItick:false,fontes:{},ts:0,loading:false};const baseUrl=()=>{try{return String(root.DIARIO_WORKER_URL||"https://diario-trader.lucianosilva43567.workers.dev").replace(/\/+$/,"")}catch(_){return"https://diario-trader.lucianosilva43567.workers.dev"}};async function atualizar(force){if(state.loading)return state;const vazio=state.lido&&!Object.keys(state.itens).length;if(!force&&state.lido&&Date.now()-state.lido<(vazio?6e5:55e3))return state;if(typeof document!=="undefined"&&document.hidden&&!force)return state;if(root.DIARIO_DEMO)return state;state.loading=true;state.lido=Date.now();try{const r=await fetch(baseUrl()+"/v1/itick-vivo",{method:"GET",credentials:"omit",headers:{accept:"application/json"},signal:typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(1e4):undefined});if(r.ok){const j=await r.json();if(j&&j.itens&&typeof j.itens==="object"){state.itens=j.itens;state.em=j.em||(new Date).toISOString();state.temTokenItick=!!j.temTokenItick;state.fontes=j.fontes||{};state.ts=Date.now();try{root.dispatchEvent(new CustomEvent("diario:pulso-vivo",{detail:{fonte:"itick",em:state.ts}}))}catch(_){}}}}catch(_){}finally{state.loading=false}return state}function get(rawKey){const k=ALIAS[String(rawKey||"").trim().toUpperCase()]||String(rawKey||"").trim().toUpperCase();const it=state.itens[k];if(!it||!(Number(it.px)>0))return null;if(state.ts&&Date.now()-state.ts>10*6e4)return null;return it}root.DiarioItickVivo=Object.freeze({get:get,atualizar:atualizar,status:()=>({em:state.em,temTokenItick:state.temTokenItick,fontes:state.fontes,ativos:Object.keys(state.itens).length}),cadeia:["iTick","TradingView","Yahoo"]});if(typeof setTimeout==="function"&&typeof setInterval==="function"&&!root.DIARIO_DEMO){setTimeout(()=>atualizar(false),4500);setInterval(()=>{if(typeof document==="undefined"||!document.hidden)atualizar(false)},6e4)}})(typeof window!=="undefined"?window:globalThis);
;
/* === cripto-ficha-v1607.js === */
/* Gerado de src/analysis/cripto-ficha-v1607.js · SHA256 93931d1a3fbaa4e5b26a3f15871afe0873a78bbfa182437185f04257e20ed971 */
(function(root){"use strict";const META={BTC:{nome:"Bitcoin",cat:"Reserva de Valor · L1",rede:"Bitcoin",supply:"21M máx.",nota:"Principal termômetro de liquidez global 24/7 e risco cripto."},ETH:{nome:"Ethereum",cat:"Contratos Inteligentes · L1",rede:"Ethereum",supply:"Dinâmico (burn)",nota:"Infraestrutura central de DeFi, L2s e tokenização."},SOL:{nome:"Solana",cat:"Alta Performance · L1",rede:"Solana",supply:"Dinâmico",nota:"Forte sensibilidade a fluxo de varejo, DeFi e memecoins."},BNB:{nome:"BNB",cat:"Exchange · Ecossistema",rede:"BNB Chain",supply:"Queima trimestral",nota:"Ativo âncora da Binance e da BNB Smart Chain."},XRP:{nome:"XRP",cat:"Pagamentos Globais · L1",rede:"XRP Ledger",supply:"100B máx.",nota:"Foco em liquidação transfronteiriça; alto peso regulatório."},ADA:{nome:"Cardano",cat:"Contratos Inteligentes · L1",rede:"Cardano",supply:"45B máx.",nota:"Desenvolvimento acadêmico e staking nativo."},DOGE:{nome:"Dogecoin",cat:"Meme · Liquidez",rede:"Dogecoin",supply:"Inflacionário",nota:"Termômetro de apetite a risco especulativo e redes sociais."},AVAX:{nome:"Avalanche",cat:"Contratos Inteligentes · L1",rede:"Avalanche",supply:"720M máx.",nota:"Arquitetura de subnets voltada a DeFi e instituições."},LINK:{nome:"Chainlink",cat:"Oráculos · Infra DeFi",rede:"Multi-chain",supply:"1B máx.",nota:"Infraestrutura líder de dados on-chain e RWA."},DOT:{nome:"Polkadot",cat:"Interoperabilidade · L0",rede:"Polkadot",supply:"Dinâmico",nota:"Conecta blockchains especializadas (parachains)."},SUI:{nome:"Sui",cat:"Contratos Inteligentes · L1",rede:"Sui",supply:"10B máx.",nota:"Linguagem Move e execução paralela de alto throughput."},TON:{nome:"Toncoin",cat:"Ecossistema Social · L1",rede:"TON",supply:"Dinâmico",nota:"Distribuição integrada ao ecossistema Telegram."},NEAR:{nome:"NEAR Protocol",cat:"L1 · IA & Sharding",rede:"NEAR",supply:"Dinâmico",nota:"Narrativa forte em agentes de IA e abstração de conta."},ARB:{nome:"Arbitrum",cat:"Escala · Layer 2",rede:"Ethereum L2",supply:"10B máx.",nota:"Principal rollup otimista por TVL em DeFi."},OP:{nome:"Optimism",cat:"Escala · Layer 2",rede:"Ethereum L2",supply:"4.29B máx.",nota:"Base da Superchain (OP Stack / Base)."},AAVE:{nome:"Aave",cat:"Empréstimos · DeFi",rede:"Multi-chain",supply:"16M máx.",nota:"Protocolo líder de mercado monetário on-chain."},UNI:{nome:"Uniswap",cat:"DEX · DeFi",rede:"Multi-chain",supply:"1B máx.",nota:"Maior exchange descentralizada por volume spot."},LTC:{nome:"Litecoin",cat:"Pagamentos · L1",rede:"Litecoin",supply:"84M máx.",nota:"Ativo clássico de pagamentos com ciclos de halving próprios."},BCH:{nome:"Bitcoin Cash",cat:"Pagamentos · L1",rede:"Bitcoin Cash",supply:"21M máx.",nota:"Fork do Bitcoin focado em blocos maiores e taxas baixas."},ATOM:{nome:"Cosmos",cat:"Interoperabilidade · L0",rede:"Cosmos IBC",supply:"Dinâmico",nota:"Hub central do ecossistema IBC de appchains."},PEPE:{nome:"Pepe",cat:"Meme · Alta Volatilidade",rede:"Ethereum",supply:"420.69T máx.",nota:"Beta elevado sobre Ethereum e sentimento cripto."},SHIB:{nome:"Shiba Inu",cat:"Meme · Ecossistema",rede:"Ethereum",supply:"Deflacionário (burn)",nota:"Memecoin consolidada com camada L2 própria (Shibarium)."},RENDER:{nome:"Render",cat:"IA & GPU · DePIN",rede:"Solana",supply:"Dinâmico",nota:"Rede descentralizada de processamento GPU para 3D e IA."},FET:{nome:"Fetch.ai (ASI)",cat:"IA & Agentes · L1",rede:"Multi-chain",supply:"Dinâmico",nota:"Um dos principais proxies de inteligência artificial cripto."}};const ST={open:false,coin:"",par:"",ticker:null,loading:false,err:"",timer:null,aba:"visao"};const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const num=v=>{if(v===null||v===undefined||v==="")return null;const n=Number(v);return Number.isFinite(n)?n:null};function normCoin(raw){let s=String(raw||"").trim().toUpperCase().replace(/^BINANCE:/,"").replace(/-USD$/,"").replace(/USDT$/,"").replace(/USD$/,"");s=s.replace(/[^A-Z0-9]/g,"");return s||"BTC"}function fmtPx(v){const n=num(v);if(n===null)return"—";const dp=n>=1e3?2:n>=10?2:n>=1?3:n>=.01?4:6;return"$ "+n.toLocaleString("pt-BR",{minimumFractionDigits:dp,maximumFractionDigits:dp})}function fmtUsdCompact(v){const n=num(v);if(n===null)return"—";if(n>=1e9)return"$ "+(n/1e9).toLocaleString("pt-BR",{maximumFractionDigits:2})+" bi";if(n>=1e6)return"$ "+(n/1e6).toLocaleString("pt-BR",{maximumFractionDigits:2})+" mi";if(n>=1e3)return"$ "+(n/1e3).toLocaleString("pt-BR",{maximumFractionDigits:1})+" mil";return"$ "+n.toLocaleString("pt-BR",{maximumFractionDigits:2})}function fmtPct(v){const n=num(v);if(n===null)return"—";return(n>=0?"+":"")+n.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})+"%"}function ensureCss(){if(typeof document==="undefined"||document.getElementById("cf1607-css"))return;const st=document.createElement("style");st.id="cf1607-css";st.textContent=`\n#cf1607-ov{position:fixed;inset:0;z-index:9990;background:rgba(4,8,14,.86);backdrop-filter:blur(6px);display:flex;justify-content:center;align-items:flex-end;padding:0}\n@media(min-width:720px){#cf1607-ov{align-items:center;padding:20px}}\n.cf16-sheet{width:100%;max-width:680px;max-height:92vh;background:var(--gf-l1,#0c121b);color:var(--gf-tx,#e8edf5);border:1px solid var(--gf-bd,#223045);border-radius:16px 16px 0 0;overflow-y:auto;box-shadow:0 20px 50px rgba(0,0,0,.6);font-family:inherit}\n@media(min-width:720px){.cf16-sheet{border-radius:16px;max-height:88vh}}\n.cf16-hd{position:sticky;top:0;z-index:10;background:var(--gf-l1,rgba(12,18,27,.97));backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--gf-bd,#1e293b)}\n.cf16-hd-l{display:flex;align-items:center;gap:10px;min-width:0}\n.cf16-back{background:var(--gf-l2,#121b28);border:1px solid var(--gf-bd,#2a3950);color:var(--gf-tx,#e2e8f0);border-radius:9px;padding:6px 12px;min-height:40px;min-width:40px;font-size:12px;font-weight:700;cursor:pointer;flex-shrink:0}\n.cf16-tit{font-size:16px;font-weight:800;line-height:1.15;display:flex;align-items:center;gap:7px}\n.cf16-sub{font-size:11px;color:var(--gf-tx2,#94a3b8);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.cf16-body{padding:14px}\n.cf16-hero{background:linear-gradient(135deg,var(--gf-l2,#121b28) 0%,var(--gf-l2,#0f1722) 100%);border:1px solid var(--gf-bd,#223045);border-radius:12px;padding:12px 14px;margin-bottom:12px}\n.cf16-px-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}\n.cf16-px{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.02em}\n.cf16-chg{font-size:14px;font-weight:800;padding:3px 9px;border-radius:999px;font-variant-numeric:tabular-nums}\n.cf16-chg.up{background:rgba(34,197,94,.16);color:#4ade80;border:1px solid rgba(34,197,94,.32)}\n.cf16-chg.dn{background:rgba(239,68,68,.16);color:#f87171;border:1px solid rgba(239,68,68,.32)}\n.cf16-rng{margin-top:10px}\n.cf16-rng-bar{position:relative;height:6px;background:var(--gf-bd,#1e293b);border-radius:999px;overflow:hidden}\n.cf16-rng-fill{position:absolute;top:0;bottom:0;left:0;background:linear-gradient(90deg,#ef4444,#f59e0b,#22c55e)}\n.cf16-rng-dot{position:absolute;top:50%;width:10px;height:10px;background:var(--gf-tx,#f8fafc);border:2px solid var(--gf-l1,#0c121b);border-radius:50%;transform:translate(-50%,-50%)}\n.cf16-rng-lbl{display:flex;justify-content:space-between;font-size:10px;color:var(--gf-tx2,#94a3b8);margin-top:4px;font-variant-numeric:tabular-nums}\n.cf16-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}\n@media(min-width:520px){.cf16-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}}\n.cf16-kpi{background:var(--gf-l2,#121b28);border:1px solid var(--gf-bd,#1e293b);border-radius:10px;padding:8px 10px}\n.cf16-kpi small{display:block;font-size:10px;color:var(--gf-tx2,#94a3b8);text-transform:uppercase;letter-spacing:.03em}\n.cf16-kpi b{display:block;font-size:13px;font-weight:800;margin-top:3px;font-variant-numeric:tabular-nums;color:var(--gf-tx,#f1f5f9)}\n.cf16-tabs{display:flex;gap:6px;margin-bottom:10px}\n.cf16-tabs button{flex:1;min-height:40px;padding:7px 10px;border-radius:9px;border:1px solid var(--gf-bd,#223045);background:var(--gf-l2,#121b28);color:var(--gf-tx2,#94a3b8);font-size:12px;font-weight:700;cursor:pointer}\n.cf16-tabs button.on{background:var(--gf-ac,#f59e0b)!important;border-color:var(--gf-ac,#f59e0b)!important;color:var(--gf-ac-ink,#111)!important}\n.cf16-card{background:var(--gf-l2,#121b28);border:1px solid var(--gf-bd,#1e293b);border-radius:12px;padding:12px;margin-bottom:10px;font-size:13px;line-height:1.45;color:var(--gf-tx2,#cbd5e1)}\n.cf16-card b{color:var(--gf-tx,#f8fafc)}\n.cf16-tv{width:100%;height:340px;border-radius:10px;overflow:hidden;border:1px solid var(--gf-bd,#1e293b);background:#090d14}\n.cf16-acts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px}\n.cf16-acts button{min-height:40px;padding:9px 10px;border-radius:9px;border:1px solid var(--gf-bd,#2a3950);background:var(--gf-l2,#141e2e);color:var(--gf-tx,#f1f5f9);font-size:12px;font-weight:700;cursor:pointer}\n.cf16-acts button.pri{background:var(--gf-ac,#f59e0b)!important;border-color:var(--gf-ac,#f59e0b)!important;color:var(--gf-ac-ink,#111)!important}\n.cf16-src{font-size:10px;color:var(--gf-tx2,#64748b);margin-top:8px;text-align:center}\nhtml[data-v427-tema=claro] .cf16-chg.up{color:#166534}html[data-v427-tema=claro] .cf16-chg.dn{color:#991b1b}\n`;document.head.appendChild(st)}function logoHtml(coin){try{if(root.DiarioLogos&&typeof root.DiarioLogos.html==="function"){const h=root.DiarioLogos.html(coin,28);if(h)return h}}catch(_){}return`<span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:rgba(245,158,11,.18);color:var(--gf-amb-tx,#fbbf24);font-size:11px;font-weight:800;border:1px solid rgba(245,158,11,.35)">${E(coin.slice(0,2))}</span>`}async function carregarBinance(){if(!ST.par)return;ST.loading=true;try{const r=await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(ST.par)}`,{credentials:"omit",signal:typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(7e3):undefined});if(!r.ok)throw new Error("Binance HTTP "+r.status);const j=await r.json();if(j&&j.symbol===ST.par){ST.ticker=j;ST.err=""}}catch(e){ST.err="sem conexão com a Binance agora; tentando de novo"}finally{ST.loading=false;if(ST.open)render()}}function tvUrl(par){return`https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent("BINANCE:"+par)}&interval=D&hidesidetoolbar=1&symboledit=0&saveimage=0&theme=${document.documentElement.dataset.v427Tema==="claro"?"light":"dark"}&style=1&timezone=America%2FSao_Paulo&locale=br`}function render(){if(typeof document==="undefined"||!ST.open)return;ensureCss();let ov=document.getElementById("cf1607-ov");if(!ov){ov=document.createElement("div");ov.id="cf1607-ov";ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");ov.setAttribute("aria-label","Ficha do Ativo Cripto");ov.addEventListener("click",ev=>{if(ev.target===ov||ev.target.closest("[data-cf-close]"))fechar();const tb=ev.target.closest("[data-cf-tab]");if(tb){ST.aba=tb.dataset.cfTab;render();return}if(ev.target.closest("[data-cf-rf]")){carregarBinance();return}if(ev.target.closest("[data-cf-motor]")){fechar();try{if(typeof root.irPara==="function")root.irPara("analises")}catch(_){}return}if(ev.target.closest("[data-cf-cot]")){fechar();try{if(typeof root.MKT!=="undefined")root.MKT.tab="cq";if(typeof root.CQ!=="undefined")root.CQ.aba="cri";if(typeof root.irPara==="function")root.irPara("mercado")}catch(_){}}});document.body.appendChild(ov)}const coin=ST.coin;const meta=META[coin]||{nome:coin,cat:"Criptoativo · Spot 24/7",rede:"Mercado Cripto",supply:"Variável",nota:"Ativo negociado 24/7 na Binance."};const t=ST.ticker;const px=num(t?.lastPrice);const chg=num(t?.priceChangePercent);const hi=num(t?.highPrice);const lo=num(t?.lowPrice);const open=num(t?.openPrice);const vwap=num(t?.weightedAvgPrice);const volUsd=num(t?.quoteVolume);const volCoin=num(t?.volume);const pos=hi!==null&&lo!==null&&hi>lo&&px!==null?Math.max(0,Math.min(100,(px-lo)/(hi-lo)*100)):50;const volat=hi!==null&&lo!==null&&lo>0?(hi-lo)/lo*100:null;const chgCls=chg===null?"":chg>=0?"up":"dn";const corpo=ST.aba==="grafico"?`<div class="cf16-tv"><iframe title="Gráfico ${E(ST.par)}" src="${tvUrl(ST.par)}" style="width:100%;height:100%;border:0" loading="lazy" referrerpolicy="no-referrer"></iframe></div>`:`<div class="cf16-card" data-cf-visao>\n          <div style="margin-bottom:6px"><b>Perfil:</b> ${E(meta.cat)}</div>\n          <div style="margin-bottom:6px"><b>Rede:</b> ${E(meta.rede)} · <b>Oferta:</b> ${E(meta.supply)}</div>\n          <div style="color:var(--gf-tx2,#94a3b8)">${E(meta.nota)}</div>\n        </div>\n        <div class="cf16-card" data-cf-leitura>\n          <b>Leitura rápida 24h:</b>\n          ${px!==null&&vwap!==null?` Preço negociando <b>${px>=vwap?"acima":"abaixo"}</b> do VWAP de 24h (${fmtPx(vwap)}). `:" Aguardando stream da Binance. "}\n          ${volat!==null?`Amplitude intraday de <b>${volat.toLocaleString("pt-BR",{maximumFractionDigits:2})}%</b>.`:""}\n        </div>`;const tela=`<div class="cf16-sheet">\n      <div class="cf16-hd">\n        <div class="cf16-hd-l">\n          <button type="button" class="cf16-back" data-cf-close>← Voltar</button>\n          ${logoHtml(coin)}\n          <div style="min-width:0">\n            <div class="cf16-tit">${E(coin)} <span style="font-size:11px;font-weight:700;color:var(--gf-amb-tx,#fbbf24);background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.35);padding:1px 6px;border-radius:6px">CRIPTO 24/7</span></div>\n            <div class="cf16-sub">${E(meta.nome)} · ${E(ST.par)}</div>\n          </div>\n        </div>\n        <button type="button" class="cf16-back" data-cf-rf aria-label="Atualizar">↻</button>\n      </div>\n      <div class="cf16-body">\n        <div class="cf16-hero">\n          <div class="cf16-px-row">\n            <div class="cf16-px">${ST.loading&&px===null?"Carregando…":fmtPx(px)}</div>\n            <span class="cf16-chg ${chgCls}">${fmtPct(chg)} (24h)</span>\n          </div>\n          <div class="cf16-rng">\n            <div class="cf16-rng-bar">\n              <div class="cf16-rng-fill" style="width:${pos.toFixed(1)}%"></div>\n              <div class="cf16-rng-dot" style="left:${pos.toFixed(1)}%"></div>\n            </div>\n            <div class="cf16-rng-lbl"><span>Mín 24h: ${fmtPx(lo)}</span><span>Máx 24h: ${fmtPx(hi)}</span></div>\n          </div>\n        </div>\n        <div class="cf16-kpis">\n          <div class="cf16-kpi"><small>Abertura 24h</small><b>${fmtPx(open)}</b></div>\n          <div class="cf16-kpi"><small>VWAP 24h</small><b>${fmtPx(vwap)}</b></div>\n          <div class="cf16-kpi"><small>Volume (USD)</small><b>${fmtUsdCompact(volUsd)}</b></div>\n          <div class="cf16-kpi"><small>Vol. (${E(coin)})</small><b>${volCoin!==null?volCoin.toLocaleString("pt-BR",{maximumFractionDigits:1}):"—"}</b></div>\n        </div>\n        <div class="cf16-tabs">\n          <button type="button" class="${ST.aba==="visao"?"on":""}" data-cf-tab="visao">Visão Geral</button>\n          <button type="button" class="${ST.aba==="grafico"?"on":""}" data-cf-tab="grafico">Gráfico ao Vivo</button>\n        </div>\n        ${corpo}\n        <div data-cf-extra></div>\n        <div class="cf16-acts">\n          <button type="button" class="pri" data-cf-motor>⚡ Ver no Motor Vivo</button>\n          <button type="button" data-cf-cot>📊 Cotações Cripto</button>\n        </div>\n        <div class="cf16-src">Fonte ao vivo: Binance Spot API (${E(ST.par)}) · Gráfico: TradingView${ST.err?" · "+E(ST.err):""}</div>\n      </div>\n    </div>`;const chave=coin+"|"+ST.aba;if(ov.__chave===chave){const t2=document.createElement("template");t2.innerHTML=tela;for(const q of[".cf16-hero",".cf16-kpis","[data-cf-leitura]",".cf16-src"]){const de=t2.content.querySelector(q),em=ov.querySelector(q);if(de&&em&&em.innerHTML!==de.innerHTML)em.innerHTML=de.innerHTML}return}ov.innerHTML=tela;ov.__chave=chave;const F=root.DiarioFichaExtras1593,ex=ov.querySelector("[data-cf-extra]");if(ex&&ST.aba==="visao"&&F?.htmlSlot){ex.innerHTML=F.htmlSlot(coin,"cripto");F.hidratar?.(ex)}ov.querySelector("[data-cf-tab].on")?.setAttribute("aria-pressed","true")}function abrir(rawTk){const coin=normCoin(rawTk);ST.coin=coin;ST.par=coin+"USDT";ST.ticker=null;ST.err="";ST.aba="visao";ST.open=true;ST.volta=typeof document!=="undefined"?document.activeElement:null;render();try{document.querySelector("#cf1607-ov [data-cf-close]")?.focus({preventScroll:true})}catch(_){}carregarBinance();if(ST.timer)clearInterval(ST.timer);ST.timer=setInterval(()=>{if(ST.open&&(typeof document==="undefined"||!document.hidden))carregarBinance()},15e3);return true}function fechar(){ST.open=false;if(ST.timer){clearInterval(ST.timer);ST.timer=null}const ov=typeof document!=="undefined"?document.getElementById("cf1607-ov"):null;if(ov){ov.remove();try{if(ST.volta?.isConnected)ST.volta.focus({preventScroll:true})}catch(_){}}}if(typeof document!=="undefined"&&document.addEventListener){document.addEventListener("keydown",e=>{if(e.key==="Escape"&&ST.open){e.stopPropagation();fechar()}},true);document.addEventListener("diario:tela",()=>{if(ST.open)fechar()})}root.DiarioCriptoFicha=Object.freeze({abrir:abrir,fechar:fechar,ehCripto:tk=>!!META[normCoin(tk)],normCoin:normCoin,META:META})})(typeof window!=="undefined"?window:globalThis);
;
/* === commodities-ficha-v1555.js === */
/* Gerado de src/market/commodities-ficha-v1555.js · SHA256 f1d7e31de2ec4a161d2321b1dbbd4378c428152dee16d2e035979c078bca0ddb */
(function(w,d){"use strict";if(!d)return;const RAW_URL="https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/commodities-intel.json";const API_TG="https://diario-trader.lucianosilva43567.workers.dev";const ALIAS_MAP=Object.freeze({"ICEEUR:BRN1!":"brent","BRN1!":"brent",BRN1:"brent",BRENT:"brent","BZ=F":"brent","NYMEX:CL1!":"wti","CL1!":"wti",CL1:"wti",WTI:"wti","CL=F":"wti","NYMEX:NG1!":"gas_natural","NG1!":"gas_natural",NG1:"gas_natural",NG:"gas_natural",GAS_NATURAL:"gas_natural","SGX:FEF2!":"minerio_sgx","FEF2!":"minerio_sgx",FEF2:"minerio_sgx",FEF:"minerio_sgx","TIO=F":"minerio_sgx","DCE:I1!":"minerio_dalian","I1!":"minerio_dalian",DCE:"minerio_dalian",MINERIO_DALIAN:"minerio_dalian","TVC:GOLD":"ouro",GOLD:"ouro",OURO:"ouro","GC1!":"ouro","GC=F":"ouro","TVC:SILVER":"prata",SILVER:"prata",PRATA:"prata","SI1!":"prata","SI=F":"prata","COMEX:HG1!":"cobre","HG1!":"cobre",HG1:"cobre",COBRE:"cobre",COPPER:"cobre","HG=F":"cobre","CBOT:ZC1!":"milho_cbot","ZC1!":"milho_cbot",ZC1:"milho_cbot",MILHO:"milho_cbot",CORN:"milho_cbot","BMFBOVESPA:CCM1!":"milho_b3","CCM1!":"milho_b3",CCM1:"milho_b3",CCMFUT:"milho_b3","CBOT:ZW1!":"trigo_cbot","ZW1!":"trigo_cbot",ZW1:"trigo_cbot",TRIGO:"trigo_cbot",WHEAT:"trigo_cbot","CBOT:ZS1!":"soja_cbot","ZS1!":"soja_cbot",ZS1:"soja_cbot",SOJA:"soja_cbot",SOY:"soja_cbot","ICEUS:KC1!":"cafe_ny","KC1!":"cafe_ny",KC1:"cafe_ny",CAFE:"cafe_ny","CAFÉ":"cafe_ny",COFFEE:"cafe_ny","BMFBOVESPA:ICF1!":"cafe_b3","ICF1!":"cafe_b3",ICF1:"cafe_b3",ICFFUT:"cafe_b3","ICEUS:SB1!":"acucar_ny","SB1!":"acucar_ny",SB1:"acucar_ny",ACUCAR:"acucar_ny","AÇÚCAR":"acucar_ny",SUGAR:"acucar_ny","ICEUS:CT1!":"algodao_ny","CT1!":"algodao_ny",CT1:"algodao_ny",ALGODAO:"algodao_ny","ALGODÃO":"algodao_ny",COTTON:"algodao_ny","CME:LE1!":"boi_cme","LE1!":"boi_cme",LE1:"boi_cme",BOI:"boi_cme",CATTLE:"boi_cme","BMFBOVESPA:BGI1!":"boi_b3","BGI1!":"boi_b3",BGI1:"boi_b3",BGIFUT:"boi_b3"});const ST={dados:null,carregando:false,erro:"",abertoId:"",aba:"geral",vivoOverride:null};const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const nBr=(v,c=2)=>v==null||!Number.isFinite(+v)?"—":(+v).toLocaleString("pt-BR",{minimumFractionDigits:c,maximumFractionDigits:c});const intBr=v=>v==null||!Number.isFinite(+v)?"—":Math.round(+v).toLocaleString("pt-BR");const sinal=(v,c=2,suf="%")=>v==null||!Number.isFinite(+v)?"—":`${+v>0?"+":""}${nBr(v,c)}${suf}`;const fmtDataBr=iso=>{if(!iso)return"—";const s=String(iso).slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s.split("-").reverse().join("/");if(/^\d{4}-\d{2}$/.test(s))return`${s.slice(5,7)}/${s.slice(0,4)}`;return s};function resolverCommodity(entrada){const raw=String(entrada||"").trim().toUpperCase();if(!raw)return null;if(ALIAS_MAP[raw])return ALIAS_MAP[raw];const semBolsa=raw.includes(":")?raw.split(":").pop():raw;if(ALIAS_MAP[semBolsa])return ALIAS_MAP[semBolsa];const porId=(ST.dados?.commodities||[]).find(c=>c.id.toUpperCase()===raw);return porId?porId.id:null}function ehCommodity(entrada){return!!resolverCommodity(entrada)}async function carregarDados(forcar=false){if(ST.dados&&!forcar)return ST.dados;if(ST.carregando)return null;ST.carregando=true;ST.erro="";repinta();try{let json=null;for(const url of[RAW_URL,"dados-publicos/commodities-intel.json"]){try{const r=await fetch(url,{cache:"no-store"});if(r.ok){json=await r.json();break}}catch{}}if(!json||!Array.isArray(json.commodities))throw new Error("Base de commodities indisponível no momento.");ST.dados=json;return json}catch(e){ST.erro=String(e?.message||"Erro ao carregar dados de commodities.");return null}finally{ST.carregando=false;repinta()}}function cotacaoEfetiva(item){const ov=ST.vivoOverride&&ST.vivoOverride.id===item.id?ST.vivoOverride:null;if(ov&&Number.isFinite(+ov.preco)&&+ov.preco>0){return{preco:+ov.preco,var_pct:ov.var_pct!=null&&Number.isFinite(+ov.var_pct)?+ov.var_pct:item.cotacao?.var_pct??null,data:ov.data||item.cotacao?.data||ST.dados?.atualizado_em?.slice(0,10)||null,fonte:ov.fonte||"Cotações ao vivo (Mercado)"}}if(item.cotacao&&Number.isFinite(+item.cotacao.preco))return item.cotacao;if(item.marco_20a?.preco!=null){return{preco:item.marco_20a.preco,var_pct:null,data:item.marco_20a.data_ref,fonte:"Fechamento de referência (Marcos 20a)"}}return null}function renderVisaoGeral(item,cot){const spot=item.referencia_fisica_spot;const isSpot=item.tipo_mercado==="spot_referencia";const irmas=(item.irmas||[]).map(id=>(ST.dados?.commodities||[]).find(x=>x.id===id)).filter(Boolean);return`\n      <div class="cmd-card cmd-regra">\n        <b>Integridade da cotação (${esc(item.tipo_rotulo)})</b>\n        <div class="cmd-kv-grid">\n          <div class="cmd-kv"><span>Tipo de mercado</span><b>${esc(item.tipo_rotulo)}</b></div>\n          <div class="cmd-kv"><span>Bolsa / Referência</span><b>${esc(item.bolsa)}</b></div>\n          <div class="cmd-kv"><span>Símbolo</span><b><code>${esc(item.simbolo)}</code></b></div>\n          <div class="cmd-kv"><span>Vencimento</span><b>${esc(item.vencimento_ref)}</b></div>\n          <div class="cmd-kv"><span>Unidade</span><b>${esc(item.unidade)}</b></div>\n          <div class="cmd-kv"><span>Moeda</span><b>${esc(item.moeda)}</b></div>\n          <div class="cmd-kv"><span>Fonte</span><b>${esc(cot?.fonte||"Sem cotação no momento")}</b></div>\n          <div class="cmd-kv"><span>Data da cotação</span><b>${esc(fmtDataBr(cot?.data))}</b></div>\n        </div>\n      </div>\n\n      <div class="cmd-card">\n        <h4>${isSpot?"Cotação Spot / À vista":"Separação Futuro × Referência Física / Spot"}</h4>\n        ${spot?`\n          <div class="cmd-kv-grid">\n            <div class="cmd-kv"><span>Série física / spot</span><b>${esc(spot.nome)}</b></div>\n            <div class="cmd-kv"><span>Valor</span><b>${nBr(spot.valor,2)} ${esc(spot.unidade)}</b></div>\n            <div class="cmd-kv"><span>Moeda · Frequência</span><b>${esc(spot.moeda)} · ${esc(spot.freq)}</b></div>\n            <div class="cmd-kv"><span>Fonte · Data</span><b>${esc(spot.fonte)} · ${esc(fmtDataBr(spot.data))}</b></div>\n          </div>\n          <p class="cmd-nota">Preço físico/spot é exibido separadamente do contrato futuro (${esc(item.simbolo)}) — atenção à diferença de unidade, moeda e periodicidade.</p>\n        `:`\n          <p class="cmd-nota">${isSpot?"Esta referência acompanha o mercado spot/à vista global. Para fluxo institucional em futuros, consulte a aba CFTC.":"Sem série física oficial integrada para este contrato — o preço exibido no topo é estritamente de contrato futuro ("+esc(item.bolsa_sigla)+"), nunca preço físico."}</p>\n        `}\n      </div>\n\n      ${irmas.length?`\n        <div class="cmd-card">\n          <h4>Contratos em outras bolsas / ativos relacionados</h4>\n          <p class="cmd-warn">Contratos de bolsas distintas (Chicago, NY, Londres, Singapura, Dalian e B3) têm unidade, moeda, padrão físico e vencimento próprios — não são equivalentes.</p>\n          <div class="cmd-irmas">\n            ${irmas.map(ir=>{const q=cotacaoEfetiva(ir);return`<button type="button" class="cmd-irma-btn" data-cmd-trocar="${esc(ir.id)}">\n                <div><b>${esc(ir.nome)}</b><small>${esc(ir.bolsa_sigla)} · ${esc(ir.simbolo)} · ${esc(ir.unidade)} (${esc(ir.moeda)})</small></div>\n                <div class="cmd-irma-px"><b>${q?nBr(q.preco,ir.casas):"—"}</b><small>${esc(ir.tipo_rotulo)}</small></div>\n              </button>`}).join("")}\n          </div>\n        </div>\n      `:""}\n\n      <div class="cmd-card">\n        <h4>Fatores fundamentais desta classe (${esc(item.classe_rotulo)})</h4>\n        <ul class="cmd-lista">${(item.drivers||[]).map(drv=>`<li>${esc(drv)}</li>`).join("")}</ul>\n      </div>\n    `}function renderCftc(item){const c=item.cftc;if(!c){return`\n        <div class="cmd-card">\n          <h4>Posicionamento Institucional (CFTC COT)</h4>\n          <p class="cmd-nota">${esc(item.cftc_nota||"Contrato fora da jurisdição da CFTC dos EUA (sem relatório Disaggregated COT).")}</p>\n        </div>\n      `}const netCls=c.mm_net>0?"pos":c.mm_net<0?"neg":"";const dCls=(c.mm_net_var_sem||0)>0?"pos":(c.mm_net_var_sem||0)<0?"neg":"";return`\n      <div class="cmd-card">\n        <h4>CFTC Disaggregated COT · Managed Money (Fundos)</h4>\n        <p class="cmd-meta">Contrato CFTC: <b>${esc(c.contrato_cftc)}</b> · Data oficial: <b>${esc(fmtDataBr(c.data))}</b> · Fonte: ${esc(c.fonte)}</p>\n        ${item.cftc_nota?`<p class="cmd-nota">${esc(item.cftc_nota)}</p>`:""}\n        <div class="cmd-kv-grid">\n          <div class="cmd-kv"><span>Posição líquida (Net)</span><b class="${netCls}">${c.mm_net>0?"+":""}${intBr(c.mm_net)} contratos</b></div>\n          <div class="cmd-kv"><span>Variação semanal</span><b class="${dCls}">${c.mm_net_var_sem==null?"—":`${c.mm_net_var_sem>0?"+":""}${intBr(c.mm_net_var_sem)}`}</b></div>\n          <div class="cmd-kv"><span>Fundos comprados (Long)</span><b>${intBr(c.mm_long)}</b></div>\n          <div class="cmd-kv"><span>Fundos vendidos (Short)</span><b>${intBr(c.mm_short)}</b></div>\n          <div class="cmd-kv"><span>Open Interest total</span><b>${intBr(c.open_interest)}</b></div>\n          <div class="cmd-kv"><span>Δ Semanal Open Interest</span><b>${c.oi_var_sem==null?"—":`${c.oi_var_sem>0?"+":""}${intBr(c.oi_var_sem)}`}</b></div>\n          <div class="cmd-kv"><span>Comerciais / Produtores (Net)</span><b>${c.prod_net==null?"—":`${c.prod_net>0?"+":""}${intBr(c.prod_net)}`}</b></div>\n          <div class="cmd-kv"><span>Swap Dealers (Net)</span><b>${c.swap_net==null?"—":`${c.swap_net>0?"+":""}${intBr(c.swap_net)}`}</b></div>\n        </div>\n        <div class="cmd-bar-wrap">\n          <div class="cmd-bar-head"><span>Percentil 52 semanas (${c.amostra_semanas} sem.)</span><b>P${c.mm_net_pct_52s}</b></div>\n          <div class="cmd-bar-bg"><div class="cmd-bar-fill" style="width:${Math.max(2,Math.min(100,c.mm_net_pct_52s))}%"></div></div>\n          <div class="cmd-bar-foot"><span>Mín 52s: ${intBr(c.mm_net_min_52s)}</span><span>Máx 52s: ${intBr(c.mm_net_max_52s)}</span></div>\n        </div>\n        <p class="cmd-leitura">${esc(c.leitura)}</p>\n      </div>\n    `}function renderOfertaFontes(item){const spot=item.referencia_fisica_spot;const fontes=item.fontes_oficiais||[];return`\n      <div class="cmd-card">\n        <h4>Série Física / Referência Oficial Integrada</h4>\n        ${spot?`\n          <div class="cmd-kv-grid">\n            <div class="cmd-kv"><span>Indicador</span><b>${esc(spot.nome)}</b></div>\n            <div class="cmd-kv"><span>Último valor</span><b>${nBr(spot.valor,2)} ${esc(spot.unidade)}</b></div>\n            <div class="cmd-kv"><span>Variação anterior</span><b>${spot.var_anterior_pct==null?"—":sinal(spot.var_anterior_pct,2)}</b></div>\n            <div class="cmd-kv"><span>Fonte · Data</span><b>${esc(spot.fonte)} · ${esc(fmtDataBr(spot.data))}</b></div>\n          </div>\n        `:`<p class="cmd-nota">Nenhuma série física mensal/diária integrada diretamente para este contrato no momento (dados não são estimados nem inventados).</p>`}\n      </div>\n      <div class="cmd-card">\n        <h4>Calendário & Relatórios Oficiais de Oferta e Demanda</h4>\n        <p class="cmd-nota">Consulte os relatórios primários oficiais para safras, estoques, produção e balanço físico:</p>\n        <ul class="cmd-links">\n          ${fontes.map(f=>`<li><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(f.nome)}</b><span>${esc(f.cadencia)} ↗</span></a></li>`).join("")}\n        </ul>\n      </div>\n    `}function renderSpreads(item){const todos=ST.dados?.spreads||[];const rel=todos.filter(s=>(s.ids||[]).includes(item.id));const lista=rel.length?rel:todos;return`\n      <div class="cmd-card">\n        <h4>${rel.length?"Spreads & Razões desta commodity":"Spreads & Razões monitorados"}</h4>\n        <p class="cmd-nota">Apenas relações matematicamente válidas (mesma unidade/base ou benchmarks explicitados).</p>\n        ${lista.map(s=>`\n          <div class="cmd-spread">\n            <div class="cmd-spread-top"><b>${esc(s.titulo)}</b><span>${nBr(s.valor,2)} <small>${esc(s.unidade)}</small></span></div>\n            <div class="cmd-meta">Fórmula: <code>${esc(s.formula)}</code> · Moeda: ${esc(s.moeda)} · Fonte: ${esc(s.fonte)} · Data: ${esc(fmtDataBr(s.data))}</div>\n            <p class="cmd-nota">${esc(s.nota)}</p>\n          </div>\n        `).join("")}\n      </div>\n    `}function renderMacro(item){const M=ST.dados?.painel_macro||{};return`\n      <div class="cmd-card">\n        <h4>Painel Macroeconômico para ${esc(item.classe_rotulo)}</h4>\n        <p class="cmd-nota">Reuso direto da base oficial do app (sem duplicar motores). Para Fed Watch em tempo real, veja o painel de Juros em Mercado.</p>\n        <div class="cmd-kv-grid">\n          <div class="cmd-kv"><span>Índice do Dólar (DXY)</span><b>${M.dxy?`${nBr(M.dxy.valor,2)} (${sinal(M.dxy.var_pct,2)})`:"—"}</b></div>\n          <div class="cmd-kv"><span>Fonte · Data DXY</span><b>${esc(M.dxy?.fonte||"—")} · ${esc(fmtDataBr(M.dxy?.data))}</b></div>\n          <div class="cmd-kv"><span>Dólar / Real (USD/BRL)</span><b>${M.usd_brl?`R$ ${nBr(M.usd_brl.valor,4)} (${sinal(M.usd_brl.var_pct,2)})`:"—"}</b></div>\n          <div class="cmd-kv"><span>Fonte · Data USD/BRL</span><b>${esc(M.usd_brl?.fonte||"—")} · ${esc(fmtDataBr(M.usd_brl?.data))}</b></div>\n          <div class="cmd-kv"><span>US 10Y Treasury</span><b>${M.us10y?`${nBr(M.us10y.valor,3)}%`:"—"}</b></div>\n          <div class="cmd-kv"><span>Juro Real EUA (Fisher)</span><b>${M.juro_real_eua?`${sinal(M.juro_real_eua.valor,2)} (CPI ${nBr(M.juro_real_eua.cpi_12m,2)}%)`:"—"}</b></div>\n          ${M.china?`\n            <div class="cmd-kv"><span>China · Juros (${esc(M.china.juros_per||"—")})</span><b>${nBr(M.china.juros,2)}% (${esc(M.china.juros_fonte)})</b></div>\n            <div class="cmd-kv"><span>China · Inflação (${esc(M.china.inflacao_per||"—")})</span><b>${nBr(M.china.inflacao,2)}% (${esc(M.china.inflacao_fonte)})</b></div>\n            <div class="cmd-kv"><span>China · PIB anual (${esc(M.china.pib_per||"—")})</span><b>${nBr(M.china.pib,1)}% (${esc(M.china.pib_fonte)})</b></div>\n          `:""}\n        </div>\n      </div>\n    `}function calcParidadeAgro(item){const list=ST.dados?.commodities||[];const byId=id=>list.find(x=>x.id===id)||null;const pxDe=id=>{const it=byId(id);const q=it?cotacaoEfetiva(it):null;return q&&Number.isFinite(+q.preco)?+q.preco:null};const fx=Number(ST.dados?.painel_macro?.usd_brl?.valor);const fxOk=Number.isFinite(fx)&&fx>0;const id=item.id;if(id==="milho_b3"||id==="milho_cbot"){const ccm=pxDe("milho_b3");const zc=pxDe("milho_cbot");const zcUsdBu=zc!=null?zc>25?zc/100:zc:null;const zcBrlSc=zcUsdBu!=null&&fxOk?zcUsdBu*2.3621*fx:null;const spotBrl=Number(byId("milho_b3")?.referencia_fisica_spot?.valor??item.referencia_fisica_spot?.valor);const basisB3=Number.isFinite(spotBrl)&&ccm!=null?spotBrl-ccm:null;const spreadInt=ccm!=null&&zcBrlSc!=null?ccm-zcBrlSc:null;return{titulo:"Basis Físico × B3 (CCM) × Paridade Chicago (ZC)",unidade:"R$/sc (60 kg)",localB3:ccm,localLbl:"Futuro B3 (CCM1!)",fisico:Number.isFinite(spotBrl)?spotBrl:null,fisicoLbl:"Físico CEPEA / Ref.",intlEquiv:zcBrlSc,intlLbl:`Chicago ZC equiv. (2,3621 bu/sc × USD ${fxOk?nBr(fx,4):"—"})`,basisB3:basisB3,spreadInt:spreadInt,sazonalidade:"1ª Safra (colheita fev–abr) · Safrinha/2ª Safra (plantio jan–mar, colheita jun–ago = pico de oferta e pressão de basis) · Entressafra (out–jan = firmeza de basis).",vencimentos:"B3 CCM: F (Jan), H (Mar), K (Mai), N (Jul), U (Set), X (Nov) · Lote: 450 sacas (60 kg).",portos:"Santos (SP), Paranaguá (PR), Barcarena (PA), Itaqui (MA) · Paridade FOB Santos vs CBOT + Frete Diesel interior."}}if(id==="boi_b3"||id==="boi_cme"){const bgi=pxDe("boi_b3");const le=pxDe("boi_cme");const leUsdLb=le!=null?le>10?le/100:le:null;const leBrlArr=leUsdLb!=null&&fxOk?leUsdLb*33.0693*fx:null;const spotBrl=Number(byId("boi_b3")?.referencia_fisica_spot?.valor??item.referencia_fisica_spot?.valor);const basisB3=Number.isFinite(spotBrl)&&bgi!=null?spotBrl-bgi:null;const spreadInt=bgi!=null&&leBrlArr!=null?bgi-leBrlArr:null;return{titulo:"Basis Físico × B3 (BGI) × Paridade Chicago (LE)",unidade:"R$/@ (15 kg)",localB3:bgi,localLbl:"Futuro B3 (BGI1!)",fisico:Number.isFinite(spotBrl)?spotBrl:null,fisicoLbl:"Físico CEPEA Boi",intlEquiv:leBrlArr,intlLbl:`CME Live Cattle equiv. (33,069 lb/@ × USD ${fxOk?nBr(fx,4):"—"})`,basisB3:basisB3,spreadInt:spreadInt,sazonalidade:"Safra de capim (jan–mai = maior oferta de pasto) · Seca/Entressafra (jun–out = entrada de confinamento e escala de abate mais curta) · Pico demanda fim de ano (nov–dez).",vencimentos:"B3 BGI: vencimentos mensais (F, G, H, J, K, M, N, Q, U, V, X, Z) · Lote: 330 arrobas líquidas.",portos:"Exportação de carne bovina (China/EUA/Oriente Médio) + Escala de abate frigoríficos + Preço da reposição (bezerro)."}}if(id==="soja_cbot"){const zs=pxDe("soja_cbot");const zsUsdBu=zs!=null?zs>40?zs/100:zs:null;const zsBrlSc=zsUsdBu!=null&&fxOk?zsUsdBu*2.2046*fx:null;const spotBrl=Number(item.referencia_fisica_spot?.valor);return{titulo:"Paridade Soja Chicago (ZS) × FOB Santos & Físico",unidade:"R$/sc (60 kg)",localB3:null,localLbl:"B3 SJC (ref. USD)",fisico:Number.isFinite(spotBrl)?spotBrl:null,fisicoLbl:"Físico Paranaguá / Ref.",intlEquiv:zsBrlSc,intlLbl:`Chicago ZS equiv. (2,2046 bu/sc × USD ${fxOk?nBr(fx,4):"—"})`,basisB3:Number.isFinite(spotBrl)&&zsBrlSc!=null?spotBrl-zsBrlSc:null,spreadInt:null,sazonalidade:"Plantio BR (set–dez) · Colheita BR (jan–abr = pico embarque Santos/Paranaguá) · Safra EUA (plantio abr–jun, clima jul–ago, colheita set–nov).",vencimentos:"CBOT ZS: F (Jan), H (Mar), K (Mai), N (Jul), Q (Ago), U (Set), X (Nov) · 5.000 bushels/contrato.",portos:"FOB Santos e Paranaguá (prêmio de porto em ¢/bu sobre Chicago) + Margem de esmagamento (Crush Spread)."}}if(id==="cafe_ny"||id==="cafe_b3"){const icf=pxDe("cafe_b3");const kc=pxDe("cafe_ny");const kcUsdSc=kc!=null?(kc>20?kc/100:kc)*132.277:null;return{titulo:"Arbitragem Café B3 (ICF) × Nova York (KC)",unidade:"US$/sc (60 kg)",localB3:icf,localLbl:"Futuro B3 (ICF1!)",fisico:null,fisicoLbl:"Físico Arábica CEPEA",intlEquiv:kcUsdSc,intlLbl:"ICE NY KC equiv. (132,28 lb/sc)",basisB3:null,spreadInt:icf!=null&&kcUsdSc!=null?icf-kcUsdSc:null,sazonalidade:"Colheita BR (mai–set) · Risco de geada (jun–ago) · Florada crítica Sul de MG/Cerrado (set–nov) · Ciclo bienal.",vencimentos:"B3 ICF: H (Mar), K (Mai), N (Jul), U (Set), Z (Dez) · Lote: 100 sacas (60 kg) em USD.",portos:"Porto de Santos (principal escoadouro mundial de arábica) + Estoques certificados ICE NY."}}return null}const SAZONAL_MAP=Object.freeze({milho_b3:["+","+","=","-","-","-","-","=","+","+","+","+"],milho_cbot:["+","+","+","+","=","-","-","-","-","=","+","+"],boi_b3:["-","-","-","-","=","+","+","+","+","+","+","="],boi_cme:["+","+","+","=","-","-","=","+","+","+","=","+"],soja_cbot:["+","+","=","-","-","+","+","-","-","=","+","+"],cafe_ny:["=","=","=","=","-","+","+","=","+","+","+","="],cafe_b3:["=","=","=","=","-","+","+","=","+","+","+","="],brent:["+","+","+","+","=","+","+","=","-","-","-","="],wti:["+","+","+","+","=","+","+","=","-","-","-","="],ouro:["+","=","=","=","=","=","+","+","=","=","+","+"]});const MESES_CURTOS=["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];const SETOR_NEWS_CFG=item=>{const id=item.id||"";if(id==="brent"||id==="wti"||id==="gas_natural"){return{setor:"Energia & Petróleo",fontesPref:"OilPrice · Bloomberg Línea · CNBC",re:/petroleo|brent|wti|crude|oil|opep|opec|eia|diesel|gasolina|petrobras|refino|ormuz|gas natural/i}}if(id==="milho_b3"||id==="milho_cbot"){return{setor:"Agro · Milho & Grãos",fontesPref:"Notícias Agrícolas · G1 Agro · Canal Rural",re:/milho|corn|safrinha|safra|conab|usda|wasde|cepea|etanol|graos|agro|el nino|la nina|santos/i}}if(id==="boi_b3"||id==="boi_cme"){return{setor:"Pecuária · Boi Gordo",fontesPref:"Notícias Agrícolas · Canal Rural · G1 Agro",re:/boi|gado|arroba|cattle|frigorifico|carne|abate|cepea|pecuaria|bezerro|agro/i}}if(id==="soja_cbot"||id==="cafe_ny"||id==="cafe_b3"||id==="acucar_ny"||id==="algodao_ny"||id==="trigo_cbot"){return{setor:"Agro · Softs & Grãos",fontesPref:"Notícias Agrícolas · G1 Agro · Canal Rural",re:/soja|soy|cafe|coffee|acucar|sugar|algodao|trigo|safra|conab|usda|wasde|biodiesel|agro|clima/i}}return{setor:"Metais & Mineração",fontesPref:"Bloomberg Línea · InfoMoney · Investing",re:/minerio|iron|vale|ouro|gold|prata|silver|cobre|copper|china|siderurgia|aco|metal/i}};function renderSazonalidadeCard(item){const arr=SAZONAL_MAP[item.id];if(!arr)return"";return`<div class="cmd-card">\n      <h4>🗓️ Mapa Sazonal Histórico (Jan–Dez)</h4>\n      <p class="cmd-nota">Tendência sazonal típica de oferta/demanda por mês (<b class="pos">+</b> suporte/entressafra · <b>=</b> neutro · <b class="neg">−</b> pressão de colheita/oferta).</p>\n      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:8px">\n        ${arr.map((s,i)=>{const bg=s==="+"?"rgba(16,185,129,.18);border-color:rgba(16,185,129,.45);color:#34d399":s==="-"?"rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#f87171":"rgba(148,163,184,.12);border-color:rgba(148,163,184,.3);color:#cbd5e1";return`<div style="border:1px solid;border-radius:6px;padding:6px 4px;text-align:center;font-size:12px;background:${bg}"><div>${MESES_CURTOS[i]}</div><b>${s==="+"?"Alta":s==="-"?"Pressão":"Neutro"}</b></div>`}).join("")}\n      </div>\n    </div>`}function renderNoticiasSetorCard(item){const cfg=SETOR_NEWS_CFG(item);const todas=Array.isArray(ST.noticiasCache)?ST.noticiasCache:[];const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"");const filtradas=todas.filter(n=>cfg.re.test(norm((n.t||n.titulo||"")+" "+(n.fonte||"")))).slice(0,6);if(!ST.noticiasCarregadas&&!ST.noticiasBuscando){ST.noticiasBuscando=true;fetch(API_TG+"/v1/noticias").then(r=>r.ok?r.json():null).then(j=>{ST.noticiasCache=Array.isArray(j?.itens)?j.itens:[];ST.noticiasCarregadas=true;ST.noticiasBuscando=false;if(ST.abertoId&&ST.aba==="inteligencia")repinta()}).catch(()=>{ST.noticiasCarregadas=true;ST.noticiasBuscando=false})}return`<div class="cmd-card">\n      <h4>📰 Notícias Preferenciais · ${esc(cfg.setor)}</h4>\n      <p class="cmd-nota">Fontes prioritárias do setor: <b>${esc(cfg.fontesPref)}</b></p>\n      ${filtradas.length?`<ul class="cmd-links">${filtradas.map(n=>`<li><a href="${esc(n.l||n.url||"#")}" target="_blank" rel="noopener noreferrer"><b>${esc(n.t||n.titulo)}</b><span>${esc(n.fonte||"")} ↗</span></a></li>`).join("")}</ul>`:`<p class="cmd-nota">${ST.noticiasBuscando?"Carregando manchetes do setor…":"Nenhuma manchete específica deste setor nas últimas 24h no feed atual."}</p>`}\n    </div>`}function renderInteligenciaAvancada(item,cot){const list=ST.dados?.commodities||[];const byId=id=>list.find(x=>x.id===id)||null;const pxDe=id=>{const it=byId(id);const q=it?cotacaoEfetiva(it):null;return q&&Number.isFinite(+q.preco)?+q.preco:null};const id=item.id;const isEnergia=id==="brent"||id==="wti"||id==="gas_natural";const isMetal=id==="ouro"||id==="prata"||id==="cobre"||id==="minerio_sgx"||id==="minerio_dalian";if(isEnergia){const brentPx=pxDe("brent");const wtiPx=pxDe("wti");const spreadBW=brentPx!=null&&wtiPx!=null?brentPx-wtiPx:null;const eia=item.eia||ST.dados?.eia||null;const crack=item.crack_spread||ST.dados?.crack_spread||null;const termo=item.estrutura_termo||null;return`\n        <div class="cmd-card">\n          <h4>🛢️ Petróleo EUA — Estoques Semanais (EIA) &amp; Margem de Refino</h4>\n          <p class="cmd-nota">Relatório semanal oficial da EIA (divulgado toda quarta-feira às 11h30/12h30 BRT) — um dos principais motores de curto prazo de Brent e WTI.</p>\n          <div class="cmd-kv-grid">\n            <div class="cmd-kv"><span>Petróleo Cru (Comercial)</span><b>${eia?.cru!=null?esc(eia.cru):"Aguardando feed EIA"}</b></div>\n            <div class="cmd-kv"><span>Destilados (Diesel)</span><b>${eia?.destilados!=null?esc(eia.destilados):"Aguardando feed EIA"}</b></div>\n            <div class="cmd-kv"><span>Gasolina Total</span><b>${eia?.gasolina!=null?esc(eia.gasolina):"Aguardando feed EIA"}</b></div>\n            <div class="cmd-kv"><span>Spread Brent − WTI (Ao Vivo)</span><b class="${spreadBW!=null&&spreadBW>0?"pos":""}">${spreadBW!=null?`US$ ${nBr(spreadBW,2)}/bbl`:"—"}</b></div>\n          </div>\n        </div>\n        <div class="cmd-card">\n          <h4>🔥 Crack Spread 3:2:1 (Margem de Refino) &amp; Estrutura a Termo</h4>\n          <div class="cmd-kv-grid">\n            <div class="cmd-kv"><span>Crack Spread 3:2:1</span><b>${crack?.valor!=null?`US$ ${nBr(crack.valor,2)}/bbl`:"Fórmula: (2×RBOB + 1×HO − 3×WTI) / 3"}</b></div>\n            <div class="cmd-kv"><span>Faixa Histórica Normal</span><b>US$ 10 – 30 / barril</b></div>\n            <div class="cmd-kv"><span>Estrutura a Termo (M1−M2)</span><b>${termo?`${esc(termo.regime)} (${nBr(termo.spread,2)})`:"Backwardation (>0) = físico apertado · Contango (<0) = frouxo"}</b></div>\n            <div class="cmd-kv"><span>Brasil / PPI &amp; Diesel</span><b>Impacto direto no frete do Agro e margens de refino (PETR4)</b></div>\n          </div>\n          <p class="cmd-nota">Acima de US$ 30/bbl no Crack Spread indica refino muito aquecido e demanda forte por derivados. Em Backwardation (M1 &gt; M2), há prêmio no disponível — sinal que costuma anteceder força no preço cheio.</p>\n        </div>\n        <div class="cmd-card">\n          <h4>🌍 Zonas Críticas &amp; Rotas Marítimas de Energia</h4>\n          <ul class="cmd-lista">\n            <li><b>Estreito de Ormuz:</b> ~20% do fluxo global de petróleo marítimo; prêmio geopolítico incide primeiro no Brent (marítimo).</li>\n            <li><b>Canal de Suez / Mar Vermelho:</b> desvio pelo Cabo da Boa Esperança eleva frete e alonga prazo de entrega de diesel e cru.</li>\n            <li><b>OPEP+ &amp; Bacia do Permiano (EUA):</b> balanço entre cortes voluntários OPEP+ e produção recorde de shale nos EUA.</li>\n          </ul>\n        </div>\n        ${renderSazonalidadeCard(item)}\n        ${renderNoticiasSetorCard(item)}\n      `}if(isMetal){const ouro=pxDe("ouro"),prata=pxDe("prata"),cobre=pxDe("cobre");const ratioAuAg=ouro!=null&&prata!=null&&prata>0?ouro/prata:null;const ratioCuAu=cobre!=null&&ouro!=null&&ouro>0?cobre/ouro*1e3:null;const juroReal=ST.dados?.painel_macro?.juro_real_eua?.valor;return`\n        <div class="cmd-card">\n          <h4>⚒️ Termômetros Intermercado de Metais &amp; Ciclo Global</h4>\n          <div class="cmd-kv-grid">\n            <div class="cmd-kv"><span>Razão Ouro / Prata (Au/Ag)</span><b>${ratioAuAg!=null?`${nBr(ratioAuAg,1)}x`:"—"}</b></div>\n            <div class="cmd-kv"><span>Razão Cobre / Ouro (×1000)</span><b>${ratioCuAu!=null?nBr(ratioCuAu,2):"—"}</b></div>\n            <div class="cmd-kv"><span>Juro Real EUA (Fisher)</span><b>${juroReal!=null?sinal(juroReal,2):"—"}</b></div>\n            <div class="cmd-kv"><span>Minério SGX vs Dalian</span><b>SGX (USD/t · 62% Fe) ≠ Dalian (CNY/t · mercado doméstico China)</b></div>\n          </div>\n          <p class="cmd-nota"><b>Leitura institucional:</b> Cobre/Ouro subindo historicamente acompanha expansão industrial e pressão altista em yields (US10Y); Ouro/Prata acima de 80x costuma refletir aversão a risco ou prata descontada.</p>\n        </div>\n        ${renderSazonalidadeCard(item)}\n        ${renderNoticiasSetorCard(item)}\n      `}const par=calcParidadeAgro(item);return`\n      ${par?`\n        <div class="cmd-card">\n          <h4>🌽 ${esc(par.titulo)}</h4>\n          <p class="cmd-nota">Conversão matemática explícita com câmbio USD/BRL oficial do painel macro — nunca mistura contratos sem ajustar unidade e moeda.</p>\n          <div class="cmd-kv-grid">\n            <div class="cmd-kv"><span>${esc(par.localLbl)}</span><b>${par.localB3!=null?`${nBr(par.localB3,2)} ${esc(par.unidade)}`:"—"}</b></div>\n            <div class="cmd-kv"><span>${esc(par.fisicoLbl)}</span><b>${par.fisico!=null?`${nBr(par.fisico,2)} ${esc(par.unidade)}`:"Aguardando série CEPEA"}</b></div>\n            <div class="cmd-kv"><span>${esc(par.intlLbl)}</span><b>${par.intlEquiv!=null?`${nBr(par.intlEquiv,2)} ${esc(par.unidade)}`:"—"}</b></div>\n            <div class="cmd-kv"><span>Basis Físico − Futuro B3</span><b class="${par.basisB3!=null?par.basisB3>=0?"pos":"neg":""}">${par.basisB3!=null?`${par.basisB3>=0?"+":""}${nBr(par.basisB3,2)} ${esc(par.unidade)}`:"—"}</b></div>\n            <div class="cmd-kv"><span>Spread B3 − Internacional equiv.</span><b class="${par.spreadInt!=null?par.spreadInt>=0?"pos":"neg":""}">${par.spreadInt!=null?`${par.spreadInt>=0?"+":""}${nBr(par.spreadInt,2)} ${esc(par.unidade)}`:"—"}</b></div>\n          </div>\n        </div>\n        <div class="cmd-card">\n          <h4>📅 Sazonalidade, Curva de Vencimentos &amp; Portos</h4>\n          <ul class="cmd-lista">\n            <li><b>Régua Sazonal:</b> ${esc(par.sazonalidade)}</li>\n            <li><b>Curva &amp; Carrego:</b> ${esc(par.vencimentos)}</li>\n            <li><b>Paridade &amp; Escoamento:</b> ${esc(par.portos)}</li>\n          </ul>\n        </div>\n      `:""}\n      <div class="cmd-card">\n        <h4>🌦️ Clima &amp; Safra Oficiais (NOAA ENSO · USDA WASDE · CONAB)</h4>\n        <div class="cmd-kv-grid">\n          <div class="cmd-kv"><span>Clima / Ciclo ENSO</span><b>NOAA ONI (El Niño / La Niña)</b></div>\n          <div class="cmd-kv"><span>Balanço Global</span><b>USDA WASDE (mensal) &amp; Crop Progress</b></div>\n          <div class="cmd-kv"><span>Safra Brasil</span><b>CONAB (progresso plantio/colheita)</b></div>\n          <div class="cmd-kv"><span>Comércio Exterior</span><b>MDIC / COMEX (embarques mensais)</b></div>\n        </div>\n        <p class="cmd-nota">Use a aba <b>Oferta &amp; Fontes</b> para abrir os relatórios oficiais primários e a aba <b>CFTC COT</b> para checar o posicionamento líquido dos fundos (percentil 52s).</p>\n      </div>\n      ${renderSazonalidadeCard(item)}\n      ${renderNoticiasSetorCard(item)}\n    `}function renderMarcos(item){const m=item.marco_20a;if(!m){return`\n        <div class="cmd-card">\n          <h4>Marcos Históricos (20 anos)</h4>\n          <p class="cmd-nota">Este contrato ainda não possui série contínua de 20 anos no Radar de Marcos Históricos (disponível para Petróleo Brent, WTI, Minério SGX, Ouro e Cobre).</p>\n        </div>\n      `}return`\n      <div class="cmd-card">\n        <h4>Posição no Histórico de 20 Anos</h4>\n        <div class="cmd-kv-grid">\n          <div class="cmd-kv"><span>Percentil 20 anos</span><b>P${nBr(m.percentil_20a,0)}</b></div>\n          <div class="cmd-kv"><span>Data de referência</span><b>${esc(fmtDataBr(m.data_ref))}</b></div>\n          <div class="cmd-kv"><span>Mínima 20 anos</span><b>${nBr(m.min_20a,item.casas)} ${esc(item.moeda)}</b></div>\n          <div class="cmd-kv"><span>Máxima 20 anos</span><b>${nBr(m.max_20a,item.casas)} ${esc(item.moeda)}</b></div>\n        </div>\n        ${m.marco?.ativo?`<p class="cmd-leitura">🎯 ${esc(m.marco.texto)}</p>`:'<p class="cmd-nota">Sem marco extremo (≥ 18 meses) ativo nesta data.</p>'}\n      </div>\n    `}function gerarCardPng(item){const cot=cotacaoEfetiva(item);const W=1080,H=1350;const cv=d.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,"#090D16");g.addColorStop(1,"#111827");c.fillStyle=g;c.fillRect(0,0,W,H);c.fillStyle="#F59E0B";c.font="700 22px ui-monospace,monospace";c.fillText(`DIÁRIO DE TRADER · INTELIGÊNCIA DE COMMODITIES · ${item.classe_rotulo.toUpperCase()}`,64,86);c.fillStyle="#F8FAFC";c.font="900 58px system-ui,-apple-system,sans-serif";c.fillText(item.nome,64,162);c.fillStyle="#94A3B8";c.font="600 24px ui-monospace,monospace";c.fillText(`${item.tipo_rotulo.toUpperCase()} · ${item.bolsa} · ${item.simbolo}`,64,206);c.fillStyle="#111827";c.fillRect(64,240,W-128,176);c.strokeStyle="rgba(245,158,11,0.35)";c.lineWidth=2;c.strokeRect(64,240,W-128,176);c.fillStyle="#F8FAFC";c.font="800 68px ui-monospace,monospace";c.fillText(cot?`${nBr(cot.preco,item.casas)}`:"—",92,330);c.fillStyle="#FBBF24";c.font="700 24px ui-monospace,monospace";c.fillText(`${item.unidade} (${item.moeda})`,92,378);c.textAlign="right";c.fillStyle=(cot?.var_pct||0)>=0?"#34D399":"#F87171";c.font="800 42px ui-monospace,monospace";c.fillText(cot?.var_pct!=null?sinal(cot.var_pct,2):"—",W-92,324);c.fillStyle="#94A3B8";c.font="600 20px ui-monospace,monospace";c.fillText(`${item.vencimento_ref}`,W-92,378);c.textAlign="left";let y=450;if(item.cftc){c.fillStyle="#111827";c.fillRect(64,y,W-128,220);c.strokeStyle="rgba(148,163,184,0.22)";c.strokeRect(64,y,W-128,220);c.fillStyle="#22D3EE";c.font="700 22px ui-monospace,monospace";c.fillText(`CFTC DISAGGREGATED COT · DATA ${fmtDataBr(item.cftc.data)}`,92,y+44);c.fillStyle="#F8FAFC";c.font="800 38px ui-monospace,monospace";c.fillText(`Fundos Net: ${item.cftc.mm_net>0?"+":""}${intBr(item.cftc.mm_net)} (P${item.cftc.mm_net_pct_52s} em 52s)`,92,y+104);c.fillStyle="#CBD5E1";c.font="600 22px system-ui,sans-serif";c.fillText(`Open Interest: ${intBr(item.cftc.open_interest)} · ${item.cftc.leitura}`,92,y+154);c.fillStyle="#94A3B8";c.font="500 20px ui-monospace,monospace";c.fillText(`Long: ${intBr(item.cftc.mm_long)} · Short: ${intBr(item.cftc.mm_short)} · Δ Sem: ${item.cftc.mm_net_var_sem!=null?intBr(item.cftc.mm_net_var_sem):"—"}`,92,y+194);y+=248}if(item.referencia_fisica_spot){const sp=item.referencia_fisica_spot;c.fillStyle="#111827";c.fillRect(64,y,W-128,140);c.strokeStyle="rgba(148,163,184,0.22)";c.strokeRect(64,y,W-128,140);c.fillStyle="#A78BFA";c.font="700 20px ui-monospace,monospace";c.fillText(`REFERÊNCIA FÍSICA / SPOT (${sp.fonte} · ${fmtDataBr(sp.data)})`,92,y+42);c.fillStyle="#F8FAFC";c.font="800 34px ui-monospace,monospace";c.fillText(`${sp.nome}: ${nBr(sp.valor,2)} ${sp.unidade}`,92,y+98);y+=168}const M=ST.dados?.painel_macro||{};c.fillStyle="#111827";c.fillRect(64,y,W-128,170);c.strokeStyle="rgba(148,163,184,0.22)";c.strokeRect(64,y,W-128,170);c.fillStyle="#34D399";c.font="700 20px ui-monospace,monospace";c.fillText("PAINEL MACRO DE SUPORTE",92,y+42);c.fillStyle="#E2E8F0";c.font="700 26px ui-monospace,monospace";c.fillText(`DXY: ${M.dxy?nBr(M.dxy.valor,2):"—"}   ·   USD/BRL: ${M.usd_brl?"R$ "+nBr(M.usd_brl.valor,4):"—"}`,92,y+96);c.fillText(`US 10Y: ${M.us10y?nBr(M.us10y.valor,2)+"%":"—"}   ·   Juro Real EUA: ${M.juro_real_eua?sinal(M.juro_real_eua.valor,2):"—"}`,92,y+140);c.fillStyle="#64748B";c.font="500 20px ui-monospace,monospace";c.fillText(`Fonte: ${cot?.fonte||"TradingView"} · Data: ${fmtDataBr(cot?.data)} · Contratos de bolsas distintas não são equivalentes`,64,H-56);return cv.toDataURL("image/png")}const CMD_CURTO_1594={brent:{curto:"BRENT",candle:"BZ=F"},wti:{curto:"WTI",candle:"CL=F"},gas_natural:{curto:"NG",candle:"NG=F"},minerio_sgx:{curto:"FEF",candle:"TIO=F"},minerio_dalian:{curto:"DCE",candle:"TIO=F"},ouro:{curto:"OURO",candle:"GC=F"},prata:{curto:"PRATA",candle:"SI=F"},cobre:{curto:"COBRE",candle:"HG=F"},soja:{curto:"SOJA",candle:"ZS=F"},milho:{curto:"MILHO",candle:"ZC=F"},trigo:{curto:"TRIGO",candle:"ZW=F"},boi_gordo:{curto:"BOI",candle:"LE=F"},cafe_ny:{curto:"CAFÉ",candle:"KC=F"},acucar_ny:{curto:"AÇÚCAR",candle:"SB=F"},algodao_ny:{curto:"ALGODÃO",candle:"CT=F"}};function paridadeBrlCurta(item,cot){const M=ST.dados?.painel_macro||{};const fx=Number(w.TRM?.melhorPx?.("USDBRL")?.px||w.CQ?.d?.["USD/BRL"]?.ult||w.CQ?.d?.USDBRL?.ult||M.usd_brl?.valor||0);if(!(cot?.preco>0&&fx>0)||String(item.moeda||"").toUpperCase()==="BRL")return null;const id=item.id;if(id==="brent"||id==="wti")return{v:cot.preco*fx,un:"R$/barril"};if(id==="ouro"||id==="prata")return{v:cot.preco*fx/31.1035,un:"R$/g"};if(id==="soja"||id==="trigo")return{v:cot.preco/100*2.20462*fx,un:"R$/sc 60kg"};if(id==="milho")return{v:cot.preco/100*2.36209*fx,un:"R$/sc 60kg"};if(id==="cafe_ny")return{v:cot.preco/100*132.277*fx,un:"R$/sc 60kg"};if(id==="acucar_ny")return{v:cot.preco/100*110.231*fx,un:"R$/sc 50kg"};if(id==="minerio_sgx")return{v:cot.preco*fx,un:"R$/t"};if(id==="cobre")return{v:cot.preco*2.20462*fx,un:"R$/kg"};return null}const CMD_ACOES_1593={brent:["PETR4","PRIO3","BRAV3","RECV3","XOM","CVX","COP"],wti:["PETR4","PRIO3","XOM","CVX","COP"],gas_natural:["PETR4","ENEV3","UGPA3","XOM"],minerio_sgx:["VALE3","CMIN3","CSNA3","GGBR4","USIM5","VALE"],minerio_dalian:["VALE3","CMIN3","CSNA3","GGBR4","VALE"],ouro:["AURA33","NEM","FCX"],prata:["AURA33","NEM","FCX"],cobre:["VALE3","FCX","GGBR4"],soja:["SLCE3","AGRO3","SOJA3","DE"],milho:["SLCE3","AGRO3","JBSS32","MBRF3","DE"],trigo:["MDIA3","SLCE3","DE"],boi_gordo:["JBSS32","BEEF3","MBRF3"],cafe_ny:["SBUX","NESTLE","SMTO3"].filter(x=>x!=="NESTLE"),acucar_ny:["SMTO3","RAIZ4","JALL3"],algodao_ny:["SLCE3","AGRO3"]};function renderParidadeEAcoesV1593(item,cot){const M=ST.dados?.painel_macro||{};const fx=Number(w.TRM?.melhorPx?.("USDBRL")?.px||w.CQ?.d?.["USD/BRL"]?.ult||w.CQ?.d?.USDBRL?.ult||M.usd_brl?.valor||0);let parHtml="";if(cot?.preco>0&&fx>0&&String(item.moeda||"").toUpperCase()!=="BRL"){const id=item.id;let valBrl=null,unBrl="";if(id==="brent"||id==="wti"){valBrl=cot.preco*fx;unBrl="R$ / barril"}else if(id==="ouro"){valBrl=cot.preco*fx/31.1035;unBrl="R$ / grama (ouro fino)"}else if(id==="prata"){valBrl=cot.preco*fx/31.1035;unBrl="R$ / grama"}else if(id==="soja"){valBrl=cot.preco/100*2.20462*fx;unBrl="R$ / saca 60 kg (CBOT equiv.)"}else if(id==="milho"){valBrl=cot.preco/100*2.36209*fx;unBrl="R$ / saca 60 kg (CBOT equiv.)"}else if(id==="trigo"){valBrl=cot.preco/100*2.20462*fx;unBrl="R$ / saca 60 kg (CBOT equiv.)"}else if(id==="cafe_ny"){valBrl=cot.preco/100*132.277*fx;unBrl="R$ / saca 60 kg (NY equiv.)"}else if(id==="acucar_ny"){valBrl=cot.preco/100*110.231*fx;unBrl="R$ / saca 50 kg (NY equiv.)"}else if(id==="minerio_sgx"){valBrl=cot.preco*fx;unBrl="R$ / tonelada"}else if(id==="cobre"){valBrl=cot.preco*2.20462*fx;unBrl="R$ / kg"}if(valBrl!=null&&Number.isFinite(valBrl)){parHtml=`<div class="cmd-card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><small style="color:#94a3b8;display:block">Paridade Estimada em Reais (USD/BRL ${nBr(fx,4)})</small><b style="font-size:18px;color:var(--gf-amb-tx,#fbbf24)">R$ ${nBr(valBrl,2)}</b> <small style="color:#94a3b8">${esc(unBrl)}</small></div><small style="color:var(--gf-mut,#64748b)">Conversão matemática de referência (sem prêmio porto/frete)</small></div></div>`}}const acoes=CMD_ACOES_1593[item.id]||[];const acHtml=acoes.length?`<div class="cmd-card" style="margin-bottom:10px"><small style="color:#94a3b8;display:block;margin-bottom:6px">🔗 Ações ligadas a ${esc(item.nome)} (toque para abrir a ficha)</small><div style="display:flex;flex-wrap:wrap;gap:6px">${acoes.map(tk=>`<button type="button" class="cmd-btn" data-cmd-ir-acao="${esc(tk)}">${esc(tk)} ↗</button>`).join("")}</div></div>`:"";return parHtml+acHtml}function repinta(){const el=ST.hostEl&&ST.hostEl.isConnected?ST.hostEl:d.getElementById("cmd-sheet");if(!el)return;const body=el.querySelector(".cmd-body");if(!body)return;if(ST.carregando&&!ST.dados){body.innerHTML='<div class="cmd-loading">Carregando Inteligência de Commodities…</div>';return}if(ST.erro&&!ST.dados){body.innerHTML=`<div class="cmd-card"><p class="cmd-warn">${esc(ST.erro)}</p><button type="button" class="cmd-btn" data-cmd-retry="1">Tentar novamente</button></div>`;return}const item=(ST.dados?.commodities||[]).find(x=>x.id===ST.abertoId);if(!item){body.innerHTML='<div class="cmd-card"><p class="cmd-nota">Commodity não encontrada no catálogo.</p></div>';return}const cot=cotacaoEfetiva(item);const abas=[["geral","Visão Geral"],["inteligencia","⚡ Inteligência"],["cftc","CFTC COT"],["oferta","Oferta & Fontes"],["spreads","Spreads"],["macro","Painel Macro"],["marcos","Marcos 20a"]];let conteudo="";if(ST.aba==="geral")conteudo=renderVisaoGeral(item,cot);else if(ST.aba==="inteligencia")conteudo=renderInteligenciaAvancada(item,cot);else if(ST.aba==="cftc")conteudo=renderCftc(item);else if(ST.aba==="oferta")conteudo=renderOfertaFontes(item);else if(ST.aba==="spreads")conteudo=renderSpreads(item);else if(ST.aba==="macro")conteudo=renderMacro(item);else if(ST.aba==="marcos")conteudo=renderMarcos(item);const meta1594=CMD_CURTO_1594[item.id]||{curto:item.simbolo||item.id.toUpperCase(),candle:item.simbolo||item.id};const parBrl=paridadeBrlCurta(item,cot);const chartHtml=ST.aba==="geral"?w.DiarioFichaExtras1593?.htmlSlot?.(meta1594.candle,"commodity")||"":"";const corVar=(cot?.var_pct||0)>0?"ap-g":(cot?.var_pct||0)<0?"ap-r":"";body.innerHTML=`\n      <header class="ap-hero">\n        <div class="ap-hero-l">\n          <div class="ap-hero-t">\n            <h2>${esc(meta1594.curto)}</h2>\n            <div class="ap-tags">\n              <span class="ap-tag">${esc(item.classe_rotulo)}</span>\n              <span class="ap-tag">${esc(item.bolsa_sigla)}</span>\n              <span class="ap-tag">${esc(item.tipo_rotulo)}</span>\n            </div>\n          </div>\n          <p class="ap-mut ap-hero-emp">${esc(item.nome)} · ${esc(item.simbolo)} · ${esc(item.vencimento_ref)}</p>\n          <div class="ap-hk">\n            <div>\n              <span>Cotação (${esc(item.unidade)})</span>\n              <b>${cot?nBr(cot.preco,item.casas):"—"} <small class="${corVar}">${cot?.var_pct!=null?sinal(cot.var_pct,2):""}</small></b>\n            </div>\n            <div>\n              <span>${parBrl?`Paridade (${esc(parBrl.un)})`:"Referência"}</span>\n              <b>${parBrl?"R$ "+nBr(parBrl.v,2):esc(fmtDataBr(cot?.data))}</b>\n            </div>\n          </div>\n        </div>\n        <div class="ap-acoes">\n          <button type="button" class="ui-cta" data-noclaro data-cmd-term="${esc(meta1594.candle)}">Gráfico no Terminal</button>\n          <div class="ap-acoes-sec">\n            <button type="button" class="btn s" data-cmd-png="1">📄 Card PNG</button>\n            <button type="button" class="btn s" data-cmd-tg="1">✈ Telegram</button>\n            <button type="button" class="btn s ap-btn-acc" data-cmd-aurea="1">🤖 Perguntar à Áurea</button>\n            <button type="button" class="btn s" data-fa-ir="estudos" data-fa-ir-tk="${esc(meta1594.curto)}">Meus estudos</button>\n          </div>\n        </div>\n      </header>\n\n      <div class="ap-subs" role="tablist" aria-label="Seções da commodity">\n        ${abas.map(([k,rot])=>`<button type="button" role="tab" class="${ST.aba===k?"on":""}" aria-selected="${ST.aba===k}" data-cmd-aba="${k}">${rot}</button>`).join("")}\n      </div>\n\n      <div class="cmd-content">${chartHtml}${ST.aba==="geral"?renderParidadeEAcoesV1593(item,cot):""}${conteudo}</div>\n    `;w.DiarioFichaExtras1593?.hidratar?.(body)}async function baixarOuCompartilharPngV1556(dataUrl,filename,titulo){const blob=await(await fetch(dataUrl)).blob();const file=typeof File==="function"?new File([blob],filename,{type:"image/png"}):null;if(file&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:titulo||"Inteligência de Commodities"});w.toast?.("Card PNG pronto!");return}catch(err){if(err?.name==="AbortError")return}}const isIOS=/iPad|iPhone|iPod/i.test(navigator.userAgent||"")||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1;if(isIOS){let ov=d.getElementById("cmd1556-png-ov");if(ov)ov.remove();ov=d.createElement("div");ov.id="cmd1556-png-ov";ov.style.cssText="position:fixed;inset:0;z-index:2147483500;background:rgba(4,7,13,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px";ov.innerHTML=`<div style="color:#E2E8F0;font:600 13px system-ui,sans-serif;text-align:center">Segure a imagem abaixo e toque em <b>Salvar em Fotos</b></div>\n        <img src="${dataUrl}" alt="${esc(titulo||"Inteligência de Commodities")}" style="max-width:100%;max-height:72vh;border-radius:12px;border:1px solid rgba(245,158,11,.4)"/>\n        <button type="button" class="cmd-btn" style="min-width:140px">Fechar</button>`;ov.querySelector("button").onclick=()=>ov.remove();ov.onclick=e2=>{if(e2.target===ov)ov.remove()};d.body.appendChild(ov);return}const burl=URL.createObjectURL(blob);const a=d.createElement("a");a.href=burl;a.download=filename;a.style.display="none";d.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(burl)},1500);w.toast?.("Card PNG baixado!")}function capturarCotacaoLinha(row){if(!row)return null;try{const txtPx=row.querySelector(".cqp b")?.textContent?.replace(/[^\d,.-]/g,"").replace(/\./g,"").replace(",",".");const txtVar=row.querySelector(".cqv")?.textContent?.replace(/[^\d,.-]/g,"").replace(",",".");if(txtPx&&Number.isFinite(Number(txtPx))&&Number(txtPx)>0){return{preco:Number(txtPx),var_pct:txtVar&&Number.isFinite(Number(txtVar))?Number(txtVar):null,data:(new Date).toISOString().slice(0,10),fonte:"Cotações ao vivo (Mercado)"}}}catch{}return null}function montarEm(el,simboloOuId,cotacaoViva=null){const id=resolverCommodity(simboloOuId);if(!el||!id)return false;const mesmo=ST.abertoId===id&&ST.hostEl===el;ST.hostEl=el;ST.abertoId=id;if(!mesmo)ST.aba="geral";if(cotacaoViva)ST.vivoOverride={...cotacaoViva,id:id};else if(ST.vivoOverride&&ST.vivoOverride.id!==id)ST.vivoOverride=null;if(!el.querySelector(".cmd-body"))el.innerHTML='<div class="cmd-body"></div>';repinta();if(!ST.dados)carregarDados();return true}function soltar(el){if(!el||ST.hostEl===el)ST.hostEl=null}function listarCatalogo(){if(Array.isArray(ST.dados?.commodities)&&ST.dados.commodities.length){return ST.dados.commodities.map(c=>({id:c.id,simbolo:CMD_CURTO_1594[c.id]?.curto||c.simbolo||c.id.toUpperCase(),nome:c.nome||c.id,classe:c.classe_rotulo||"Commodity"}))}return[{id:"brent",simbolo:"BRENT",nome:"Petróleo Brent (ICE)",classe:"Energia"},{id:"wti",simbolo:"WTI",nome:"Petróleo WTI (NYMEX)",classe:"Energia"},{id:"gas_natural",simbolo:"NG",nome:"Gás Natural (Henry Hub)",classe:"Energia"},{id:"minerio_sgx",simbolo:"FEF",nome:"Minério de Ferro (SGX)",classe:"Metais"},{id:"minerio_dalian",simbolo:"DCE",nome:"Minério de Ferro (Dalian)",classe:"Metais"},{id:"ouro",simbolo:"OURO",nome:"Ouro (COMEX GC)",classe:"Metais"},{id:"prata",simbolo:"PRATA",nome:"Prata (COMEX SI)",classe:"Metais"},{id:"cobre",simbolo:"COBRE",nome:"Cobre (COMEX HG)",classe:"Metais"},{id:"soja",simbolo:"SOJA",nome:"Soja (CBOT ZS)",classe:"Grãos"},{id:"milho",simbolo:"MILHO",nome:"Milho (CBOT ZC / B3 CCM)",classe:"Grãos"},{id:"trigo",simbolo:"TRIGO",nome:"Trigo (CBOT ZW)",classe:"Grãos"},{id:"cafe_ny",simbolo:"CAFÉ",nome:"Café Arábica (NY / B3 ICF)",classe:"Softs"},{id:"acucar_ny",simbolo:"AÇÚCAR",nome:"Açúcar #11 (ICE NY)",classe:"Softs"},{id:"algodao_ny",simbolo:"ALGODÃO",nome:"Algodão #2 (ICE NY)",classe:"Softs"},{id:"boi_gordo",simbolo:"BOI",nome:"Boi Gordo (B3 BGI)",classe:"Pecuária"}]}function abrir(simboloOuId,cotacaoViva=null,opts=null){const id=resolverCommodity(simboloOuId);if(!id)return false;ST.vivoOverride=cotacaoViva?{...cotacaoViva,id:id}:null;if(!(opts&&opts.modal)&&w.DiarioAnalisesPlus?.abrirFicha){try{const ok=w.DiarioAnalisesPlus.abrirFicha(id);if(ok===true)return true}catch{}}ST.hostEl=null;ST.abertoId=id;ST.aba="geral";let el=d.getElementById("cmd-sheet");if(!el){el=d.createElement("div");el.id="cmd-sheet";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","Inteligência de Commodities");el.innerHTML='<div class="cmd-fundo" data-cmd-fechar="1"></div><div class="cmd-painel"><div class="cmd-barra"><span>Inteligência de Commodities</span><button type="button" data-cmd-fechar="1" aria-label="Fechar">Fechar</button></div><div class="cmd-body"></div></div>';d.body.appendChild(el)}d.body.classList.add("cmd-on");repinta();if(!ST.dados)carregarDados();return true}function fechar(){const el=d.getElementById("cmd-sheet");if(el)el.remove();d.body.classList.remove("cmd-on");ST.hostEl=null;ST.abertoId=""}d.addEventListener("click",async ev=>{const btn=ev.target?.closest?.("[data-cmd-ficha],[data-cmd-fechar],[data-cmd-aba],[data-cmd-trocar],[data-cmd-retry],[data-cmd-png],[data-cmd-tg],[data-cmd-aurea],[data-cmd-term],[data-cmd-ir-acao]");if(!btn){const row=ev.target?.closest?.("#cotbox .cqr[data-market-symbol]");if(row&&!ev.target.closest("button, a, input, select, summary, details")){const sym=row.getAttribute("data-market-symbol")||"";if(ehCommodity(sym)){ev.preventDefault();ev.stopPropagation();abrir(sym,capturarCotacaoLinha(row))}}return}ev.preventDefault();ev.stopPropagation();if(btn.dataset.cmdFicha){abrir(btn.dataset.cmdFicha,capturarCotacaoLinha(btn.closest(".cqr")));return}if(btn.dataset.cmdFechar){fechar();return}if(btn.dataset.cmdAba){ST.aba=btn.dataset.cmdAba;repinta();return}if(btn.dataset.cmdTrocar){ST.abertoId=btn.dataset.cmdTrocar;ST.vivoOverride=null;ST.aba="geral";repinta();return}if(btn.dataset.cmdRetry){carregarDados(true);return}if(btn.dataset.cmdIrAcao){const tk=btn.dataset.cmdIrAcao;fechar();if(w.DiarioFicha?.abrir)w.DiarioFicha.abrir(tk);return}if(btn.dataset.cmdTerm){const sym=btn.dataset.cmdTerm;fechar();try{if(w.DiarioTerminalPro?.abrir)w.DiarioTerminalPro.abrir({fn:"GIP",tk:sym});else w.irPara?.("term")}catch{}return}if(btn.dataset.cmdAurea){const item=(ST.dados?.commodities||[]).find(x=>x.id===ST.abertoId);if(!item)return;const cot=cotacaoEfetiva(item);const M=ST.dados?.painel_macro||{};const prompt=[`Análise completa da commodity ${item.nome} (classe: ${item.classe_rotulo}).`,`Contrato: ${item.simbolo} · Bolsa: ${item.bolsa} · Tipo: ${item.tipo_rotulo} · Vencimento: ${item.vencimento_ref} · Unidade: ${item.unidade} (${item.moeda}).`,cot?`Cotação: ${nBr(cot.preco,item.casas)} ${item.unidade} (variação ${cot.var_pct!=null?sinal(cot.var_pct,2):"n/d"} · fonte ${cot.fonte} · data ${fmtDataBr(cot.data)}).`:"Cotação ao vivo indisponível.",item.referencia_fisica_spot?`Referência física/spot separada: ${item.referencia_fisica_spot.nome} = ${nBr(item.referencia_fisica_spot.valor,2)} ${item.referencia_fisica_spot.unidade} (${item.referencia_fisica_spot.fonte} · ${fmtDataBr(item.referencia_fisica_spot.data)}).`:"Sem série física oficial integrada (não confundir futuro com físico).",item.cftc?`CFTC Disaggregated COT (${fmtDataBr(item.cftc.data)}): Managed Money Net ${item.cftc.mm_net>0?"+":""}${intBr(item.cftc.mm_net)} (Δ sem ${item.cftc.mm_net_var_sem!=null?intBr(item.cftc.mm_net_var_sem):"n/d"} · percentil 52s P${item.cftc.mm_net_pct_52s} · Open Interest ${intBr(item.cftc.open_interest)}).`:item.cftc_nota||"Sem relatório CFTC.",`Painel macro: DXY ${M.dxy?nBr(M.dxy.valor,2):"n/d"} · USD/BRL ${M.usd_brl?nBr(M.usd_brl.valor,4):"n/d"} · US10Y ${M.us10y?nBr(M.us10y.valor,2)+"%":"n/d"} · Juro Real EUA ${M.juro_real_eua?sinal(M.juro_real_eua.valor,2):"n/d"}.`,"Regras: diferencie futuro de físico, nunca misture bolsas (Chicago, NY, Londres, SGX, Dalian, B3), respeite os critérios da classe ("+item.classe_rotulo+") e não invente dados de safra/estoque sem fonte."].join("\n");fechar();if(typeof w.DiarioConselhoIA==="function")w.DiarioConselhoIA("schwartz",`Commodities · ${item.nome}`,prompt);else w.toast?.("Abra a aba Áurea / Conselho para enviar a consulta.");return}if(btn.dataset.cmdPng||btn.dataset.cmdTg){const item=(ST.dados?.commodities||[]).find(x=>x.id===ST.abertoId);if(!item)return;const txt0=btn.textContent;btn.disabled=true;btn.textContent=btn.dataset.cmdTg?"Enviando…":"Gerando…";try{const dataUrl=gerarCardPng(item);const fname=`commodity-${item.id}-${(new Date).toISOString().slice(0,10)}.png`;if(btn.dataset.cmdPng){await baixarOuCompartilharPngV1556(dataUrl,fname,`Inteligência de Commodities · ${item.nome}`)}else{const cot=cotacaoEfetiva(item);const cap=`🌾 <b>${esc(item.nome)}</b> (${esc(item.tipo_rotulo)} · ${esc(item.bolsa_sigla)})\nPreço: <code>${cot?nBr(cot.preco,item.casas):"—"} ${esc(item.unidade)}</code> (${esc(item.moeda)})\nVencimento: ${esc(item.vencimento_ref)}${item.cftc?`\nCFTC Fundos Net: <b>${item.cftc.mm_net>0?"+":""}${intBr(item.cftc.mm_net)}</b> (P${item.cftc.mm_net_pct_52s} em 52s · ${fmtDataBr(item.cftc.data)})`:""}`;const resp=await fetch(API_TG+"/v1/telegram/foto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:`cmd-${item.id}-${Date.now()}`,tipo:"commodities_intel",somenteFoto:true,forcar:true,pngBase64:dataUrl.replace(/^data:image\/png;base64,/,""),filename:fname,caption:cap.slice(0,980)})});const r=await resp.json().catch(()=>null);w.toast?.(r?.ok?"Card da commodity enviado no Telegram!":`Falha ao enviar ao Telegram${r?.erro?` (${r.erro})`:""}.`)}}catch{w.toast?.("Erro ao gerar card da commodity.")}finally{btn.disabled=false;btn.textContent=txt0}}},true);d.addEventListener("keydown",e=>{if(e.key==="Escape"&&d.getElementById("cmd-sheet"))fechar()});const css=d.createElement("style");css.textContent=`\n#cmd-sheet{position:fixed;inset:0;z-index:2147482100}\n#cmd-sheet .cmd-fundo{position:absolute;inset:0;background:rgba(8,9,13,.6)}\n#cmd-sheet .cmd-painel{position:absolute;left:0;right:0;bottom:0;max-height:90vh;overflow:auto;background:#111520;color:#E2E8F0;border-top:1px solid rgba(245,158,11,.25);border-radius:16px 16px 0 0;padding:0 16px calc(18px + env(safe-area-inset-bottom));font-variant-numeric:tabular-nums;overscroll-behavior:contain}\n@media(min-width:900px){#cmd-sheet .cmd-painel{left:auto;top:0;bottom:0;width:540px;max-height:none;border-radius:0;border-left:1px solid rgba(245,158,11,.25);border-top:0;padding-top:env(safe-area-inset-top)}}\n.cmd-barra{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;background:#111520;padding:12px 0;border-bottom:1px solid #1E2433;z-index:2}.cmd-barra span{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#F59E0B}\n.cmd-barra button{min-height:36px;padding:6px 12px;border-radius:10px;border:1px solid #262E42;background:#181D2B;color:#E2E8F0;font-size:13px;cursor:pointer}\n.cmd-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;padding:14px 0 10px}\n.cmd-head h2{margin:6px 0 2px;font-size:20px;color:#fff;line-height:1.2}\n.cmd-sub{font-size:12px;color:#94A3B8;display:block}\n.cmd-badges{display:flex;flex-wrap:wrap;gap:6px}\n.cmd-badge{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px}\n.cmd-badge.cls{background:rgba(245,158,11,.16);color:#FBBF24;border:1px solid rgba(245,158,11,.35)}\n.cmd-badge.mkt{background:rgba(34,211,238,.14);color:#22D3EE;border:1px solid rgba(34,211,238,.3)}\n.cmd-badge.ex{background:rgba(148,163,184,.14);color:#CBD5E1;border:1px solid rgba(148,163,184,.25)}\n.cmd-px{text-align:right;flex-shrink:0}.cmd-px b{display:block;font-size:24px;color:#fff}.cmd-px .cmd-un{display:block;font-size:11px;color:#FBBF24}.cmd-px small{font-size:12px;color:#94A3B8}\n.cmd-px small.pos,.cmd-kv b.pos{color:#34D399}.cmd-px small.neg,.cmd-kv b.neg{color:#F87171}\n.cmd-acts{display:flex;gap:8px;flex-wrap:wrap;padding:0 0 12px}\n.cmd-btn{min-height:38px;padding:7px 12px;border-radius:10px;border:1px solid #262E42;background:#181D2B;color:#E2E8F0;font-size:13px;font-weight:600;cursor:pointer}\n.cmd-btn.pri{background:rgba(245,158,11,.15);border-color:rgba(245,158,11,.45);color:#FBBF24}\n.cmd-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 12px;border-bottom:1px solid #1E2433}\n.cmd-tabs button{min-height:34px;padding:5px 11px;border-radius:999px;border:1px solid #262E42;background:#161B28;color:#94A3B8;font-size:12px;font-weight:600;cursor:pointer}\n.cmd-tabs button[aria-selected="true"]{background:rgba(245,158,11,.16);border-color:rgba(245,158,11,.5);color:#FBBF24}\n.cmd-content{padding:12px 0;display:grid;gap:12px}\n.cmd-card{background:#161B28;border:1px solid #232A3C;border-radius:12px;padding:12px 14px}\n.cmd-card.cmd-regra{border-color:rgba(245,158,11,.28)}\n.cmd-card h4{margin:0 0 8px;font-size:13px;color:#F8FAFC;font-weight:700}\n.cmd-kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin-top:8px}\n@media(max-width:520px){.cmd-kv-grid{grid-template-columns:minmax(0,1fr)}}\n.cmd-kv{display:flex;flex-direction:column;gap:2px;font-size:12px}.cmd-kv span{color:#94A3B8;font-size:11px}.cmd-kv b{color:#F8FAFC;font-size:13px;word-break:break-word}\n.cmd-nota{margin:8px 0 0;font-size:12px;color:#94A3B8;line-height:1.45}\n.cmd-warn{margin:0 0 8px;font-size:12px;color:#FBBF24;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.25);border-radius:8px;padding:8px 10px;line-height:1.4}\n.cmd-meta{font-size:11.5px;color:#94A3B8;margin:4px 0 8px;line-height:1.4}\n.cmd-lista{margin:6px 0 0;padding-left:18px;font-size:12.5px;color:#CBD5E1;display:grid;gap:4px}\n.cmd-irmas{display:grid;gap:8px}\n.cmd-irma-btn{display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:left;width:100%;padding:10px 12px;border-radius:10px;border:1px solid #262E42;background:#111520;color:#E2E8F0;cursor:pointer}\n.cmd-irma-btn b{display:block;font-size:13px;color:#fff}.cmd-irma-btn small{display:block;font-size:11px;color:#94A3B8}\n.cmd-irma-px{text-align:right;flex-shrink:0}\n.cmd-bar-wrap{margin-top:12px}.cmd-bar-head,.cmd-bar-foot{display:flex;justify-content:space-between;font-size:11.5px;color:#94A3B8;margin:4px 0}.cmd-bar-head b{color:#22D3EE}\n.cmd-bar-bg{height:8px;border-radius:999px;background:#0B0F19;overflow:hidden}.cmd-bar-fill{height:100%;background:linear-gradient(90deg,#22D3EE,#F59E0B);border-radius:999px}\n.cmd-leitura{margin:10px 0 0;font-size:12.5px;font-weight:600;color:#FBBF24}\n.cmd-links{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}\n.cmd-links a{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 10px;border-radius:8px;background:#111520;border:1px solid #262E42;color:#E2E8F0;text-decoration:none;font-size:12.5px}\n.cmd-links a span{color:#22D3EE;font-size:11px;white-space:nowrap}\n.cmd-spread{padding:10px 0;border-top:1px solid #232A3C}.cmd-spread:first-of-type{border-top:0}\n.cmd-spread-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.cmd-spread-top b{font-size:13.5px;color:#fff}.cmd-spread-top span{font-size:16px;font-weight:800;color:#FBBF24}.cmd-spread-top small{font-size:11px;color:#94A3B8;font-weight:500}\n.cmd-loading{padding:32px 12px;text-align:center;color:#94A3B8;font-size:13px}\nbody.cmd-on{overflow:hidden}\nhtml.tema-claro #cmd-sheet .cmd-painel,body.light #cmd-sheet .cmd-painel{background:#F8FAFC;color:#0F172A}\nhtml.tema-claro #cmd-sheet .cmd-barra,body.light #cmd-sheet .cmd-barra{background:#F8FAFC;border-color:#E2E8F0}\nhtml.tema-claro #cmd-sheet .cmd-card,body.light #cmd-sheet .cmd-card{background:#FFFFFF;border-color:#E2E8F0}\nhtml.tema-claro #cmd-sheet .cmd-head h2,html.tema-claro #cmd-sheet .cmd-px b,html.tema-claro #cmd-sheet .cmd-kv b,html.tema-claro #cmd-sheet .cmd-card h4,body.light #cmd-sheet .cmd-head h2,body.light #cmd-sheet .cmd-px b,body.light #cmd-sheet .cmd-kv b,body.light #cmd-sheet .cmd-card h4{color:#0F172A}`;d.head.appendChild(css);w.DiarioCommoditiesFicha=Object.freeze({abrir:abrir,fechar:fechar,montarEm:montarEm,soltar:soltar,listarCatalogo:listarCatalogo,ehCommodity:ehCommodity,resolverCommodity:resolverCommodity,ALIAS_MAP:ALIAS_MAP})})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
;
/* === ajustes-v554.js === */
/* v554 — repaginada pelas 8 regras de interface:
   consistência (GANHO/PERDA, "Resultado do dia"), feedback, fechamento (trava não bloqueia o 1º trade),
   prevenção de erros (confirma descartar trade), desfazer (regra excluída), controle (avisos no lugar certo),
   memória (checklist só do pré-mercado na trava) e aba "Desempenho" na planilha. */
(function (root, doc) {
  'use strict';
  if (root.Ajustes554) return;
  const $ = (s, el = doc) => el.querySelector(s);
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch { return d; } };
  const salvar = () => { try { save(); } catch {} };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Regra 4/8 — trava: o checklist exigido é o do pré-mercado; sem nenhum trade ainda, não trava o primeiro registro. */
  if (typeof travaEstado === 'function' && !travaEstado.__v554) {
    const orig = travaEstado;
    travaEstado = function () {
      const r = orig.apply(this, arguments);
      try {
        const i = (r.resolver || []).findIndex(x => x.id === 'chk');
        if (i >= 0) {
          const semTrades = !(S.trades || []).length;
          const pre = (S.rules || []).filter(x => !x.phase || x.phase === 'pre');
          const dia = (S.days || {})[g(() => pHoje().td, '')] || {}, chk = dia.chk || {};
          const feitos = pre.filter(x => chk[x.id]).length;
          if (semTrades || !pre.length || feitos >= pre.length) r.resolver.splice(i, 1);
          else r.resolver[i] = { ...r.resolver[i], txt: `checklist do pré-mercado ${feitos}/${pre.length}`, acao: 'Marque os itens de Pré-mercado em Meu dia.' };
          r.travado = !!((r.duro || []).length || r.resolver.length || r.pausaAte);
        }
      } catch {}
      return r;
    };
    travaEstado.__v554 = 1;
  }

  /* Regra 1 — mesmo vocabulário: GANHO / PERDA no lugar de WIN / LOSS. */
  if (typeof trBadge === 'function' && !trBadge.__v554) {
    const ob = trBadge;
    trBadge = function () { return String(ob.apply(this, arguments)).replace('>WIN<', '>GANHO<').replace('>LOSS<', '>PERDA<'); };
    trBadge.__v554 = 1;
  }

  /* Regra 7 — demonstração não bloqueia "Novo trade" por falta de foto nos trades de exemplo. */
  function demoSemTrava() {
    const v = root.DIARIO_V506; if (!root.DIARIO_DEMO || !v || typeof v.diaInfo !== 'function' || v.diaInfo.__v554) return;
    const o = v.diaInfo; const w = function () { const r = o.apply(this, arguments); return r ? { ...r, semFoto: 0 } : r; }; w.__v554 = 1;
    try { v.diaInfo = w; } catch {}
  }

  /* Regra 6 — desfazer exclusão de regra. */
  let desfazRegra = null, timer = 0;
  function barraDesfazer(txt) {
    let bar = $('#v554-undo');
    if (!bar) { bar = doc.createElement('div'); bar.id = 'v554-undo'; bar.setAttribute('role', 'status'); doc.body.append(bar); }
    bar.innerHTML = `<span>${esc(txt)}</span><button type="button" data-v554-undo>Desfazer</button>`;
    bar.hidden = false; clearTimeout(timer); timer = setTimeout(() => { bar.hidden = true; desfazRegra = null; }, 7000);
  }

  /* Regra 5 — fechar o formulário de trade com dados digitados pede confirmação. */
  let mexeu = false;
  doc.addEventListener('input', e => { if (e.target.closest?.('#sh')) mexeu = true; }, true);

  doc.addEventListener('click', e => {
    const t = e.target;
    const del = t.closest('[data-a="delrule"][data-id]');
    if (del) {
      const id = del.dataset.id, lista = g(() => S.rules, []), idx = lista.findIndex(r => r.id === id);
      if (idx >= 0) { desfazRegra = { r: { ...lista[idx] }, idx }; setTimeout(() => barraDesfazer('Regra excluída.'), 0); }
      return;
    }
    if (t.closest('[data-v554-undo]') && desfazRegra) {
      const { r, idx } = desfazRegra; desfazRegra = null;
      try { if (!S.rules.some(x => x.id === r.id)) S.rules.splice(Math.min(idx, S.rules.length), 0, r); if (S.del) delete S.del[r.id]; salvar(); render(); } catch {}
      const bar = $('#v554-undo'); if (bar) bar.hidden = true; return;
    }
    const fechar = t.closest('#sh [data-a="close"], #sh .fx');
    if (fechar && mexeu && $('#sh [data-a="savetrade"]')) {
      if (!root.confirm('Descartar o que você digitou neste trade?')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      mexeu = false; return;
    }
    if (t.closest('#sh [data-a="savetrade"]')) mexeu = false;
    if (t.closest('[data-a="new"], [data-a="edit"], [data-dt393-action="newtrade"]')) mexeu = false;
  }, true);

  /* Regra 2 — Esc fecha a ficha aberta no PC. */
  doc.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const sh = $('#sh'); if (!sh || sh.hidden || !sh.offsetParent && getComputedStyle(sh).position !== 'fixed') return;
    const b = $('#sh [data-a="close"], #sh .fx, #sh [aria-label="Fechar"]'); if (b && b.offsetParent !== null) { b.click(); }
  });

  /* Textos e acessibilidade a cada render. */
  function ajustes() {
    const a = $('#app:not(.v503-fantasma)'); if (!a) return;
    a.querySelectorAll('[data-a="delrule"]').forEach(b => { if (b.getAttribute('aria-label') !== 'Excluir regra') { b.setAttribute('aria-label', 'Excluir regra'); b.title = 'Excluir regra'; } });
    a.querySelectorAll('.v4-kpis small, .kpi small, small').forEach(s => { if (s.textContent === 'P&L do dia') s.textContent = 'Resultado do dia'; });
    const t = g(() => tab, '');
    doc.body.classList.toggle('v554-pausa-fora', !['home', 'ops', 'dia', 'trades'].includes(t));
    // (demonstração mantém a exigência de foto: é o que mostra o recurso)
    // Setup pessoal não aparece como sugestão para contas novas.
    try { const x = 'Setup Michael Jackson', i = SETUPS_PADRAO.indexOf(x); if (i >= 0 && !(S.ax || {}).planoOp && !(S.trades || []).some(t => t.setup === x)) SETUPS_PADRAO.splice(i, 1); } catch {}
  }
  let q = false;
  new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(() => { q = false; ajustes(); }); } }).observe(doc.body, { childList: true, subtree: true });

  /* Planilha — aba "Desempenho". */
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const F = { money: '"R$" #,##0.00;-"R$" #,##0.00', vez: '+0.00"×";-0.00"×";0.00"×"', pct: '0%', int: '0', dec: '0.00' };
  function desempenho(trades) {
    const lin = (trades || []).map(t => ({ t, c: g(() => calc(t), {}) || {} })).filter(x => typeof x.c.pl === 'number' && isFinite(x.c.pl))
      .sort((a, b) => String(a.t.dt).localeCompare(String(b.t.dt)));
    if (!lin.length) return null;
    const pl = lin.map(x => x.c.pl), rs = lin.map(x => x.c.r).filter(v => typeof v === 'number' && isFinite(v));
    const gan = pl.filter(v => v > 0), per = pl.filter(v => v < 0);
    const soma = a => a.reduce((s, v) => s + v, 0), media = a => a.length ? soma(a) / a.length : null;
    let pico = 0, acc = 0, dd = 0, seqG = 0, seqP = 0, curG = 0, curP = 0;
    for (const v of pl) { acc += v; pico = Math.max(pico, acc); dd = Math.min(dd, acc - pico); if (v > 0) { curG++; curP = 0; } else if (v < 0) { curP++; curG = 0; } else { curG = curP = 0; } seqG = Math.max(seqG, curG); seqP = Math.max(seqP, curP); }
    const mg = media(gan), mp = media(per);
    const rows = [], H = {};
    const add = (cells, h) => { if (h) H[rows.length] = h; rows.push(cells); };
    add([{ v: 'Desempenho', s: 't' }], 26);
    add([{ v: `${lin.length} trades encerrados no período. × risco: +1,00× = ganhou o mesmo que arriscou.`, s: 'nota' }]);
    add(null);
    add([{ v: 'Visão geral', s: 'h' }, { v: '', s: 'h' }]);
    const kv = (k, v, fmt, s) => add([{ v: k }, v == null ? { v: '—', s: 'vz' } : { v, fmt, s: s || (typeof v === 'number' ? (v > 0 ? 'ok' : v < 0 ? 'ruim' : 'n') : 'n') }]);
    kv('Resultado total', soma(pl), F.money);
    kv('Trades', lin.length, F.int, 'n');
    kv('Taxa de acerto', gan.length / lin.length, F.pct, 'n');
    kv('Ganho médio', mg, F.money);
    kv('Perda média', mp, F.money);
    kv('Payoff (ganho médio ÷ perda média)', mg != null && mp ? Math.abs(mg / mp) : null, F.dec, 'n');
    kv('Expectativa por trade (× risco)', media(rs), F.vez);
    kv('Maior sequência de ganhos', seqG, F.int, 'n');
    kv('Maior sequência de perdas', seqP, F.int, 'n');
    kv('Maior rebaixamento (R$)', dd, F.money);
    add(null);
    const grupo = (titulo, chave) => {
      const m = new Map();
      for (const x of lin) { const k = chave(x) || '—'; const o = m.get(k) || { n: 0, w: 0, pl: 0, r: [] }; o.n++; if (x.c.pl > 0) o.w++; o.pl += x.c.pl; if (typeof x.c.r === 'number' && isFinite(x.c.r)) o.r.push(x.c.r); m.set(k, o); }
      add([{ v: titulo, s: 'h' }, { v: 'Trades', s: 'h' }, { v: 'Acerto', s: 'h' }, { v: 'Resultado', s: 'h' }, { v: 'Média × risco', s: 'h' }]);
      [...m.entries()].sort((a, b) => b[1].pl - a[1].pl).forEach(([k, o]) => add([{ v: k }, { v: o.n, fmt: F.int }, { v: o.w / o.n, fmt: F.pct }, { v: o.pl, fmt: F.money, s: o.pl > 0 ? 'ok' : o.pl < 0 ? 'ruim' : 'n' }, o.r.length ? { v: media(o.r), fmt: F.vez, s: media(o.r) > 0 ? 'ok' : media(o.r) < 0 ? 'ruim' : 'n' } : { v: '—', s: 'vz' }]));
      add(null);
    };
    grupo('Por setup', x => x.t.setup);
    grupo('Por ativo', x => String(x.t.ativo || '').toUpperCase());
    /* v592 — dias da semana: onde opero mais/menos e onde ganho/perco mais. */
    {
      const dw = x => new Date(String(x.t.dt).slice(0, 10) + 'T12:00').getDay();
      const ds = [1, 2, 3, 4, 5].concat([6, 0].filter(d => lin.some(x => dw(x) === d)));
      const tab = ds.map(d => { const l = lin.filter(x => dw(x) === d); const g = l.filter(x => x.c.pl > 0), p = l.filter(x => x.c.pl < 0); return { d, n: l.length, w: g.length, gan: soma(g.map(x => x.c.pl)), per: soma(p.map(x => x.c.pl)), pl: soma(l.map(x => x.c.pl)) }; });
      add([{ v: 'Por dia da semana', s: 'h' }, { v: 'Trades', s: 'h' }, { v: 'Acerto', s: 'h' }, { v: 'Ganhos', s: 'h' }, { v: 'Perdas', s: 'h' }, { v: 'Resultado', s: 'h' }]);
      const cor = v => v > 0 ? 'ok' : v < 0 ? 'ruim' : 'n';
      tab.forEach(o => add([{ v: DIAS[o.d] }, { v: o.n, fmt: F.int }, o.n ? { v: o.w / o.n, fmt: F.pct } : { v: '—', s: 'vz' }, { v: o.gan, fmt: F.money, s: cor(o.gan) }, { v: o.per, fmt: F.money, s: cor(o.per) }, { v: o.pl, fmt: F.money, s: cor(o.pl) }]));
      add(null);
      const com = tab.filter(o => o.n);
      const nomes = l => l.map(o => DIAS[o.d]).join(', ');
      const ext = (l, f, maior) => { if (!l.length) return []; const alvo = maior ? Math.max(...l.map(f)) : Math.min(...l.map(f)); return l.filter(o => f(o) === alvo); };
      const mais = ext(tab, o => o.n, true), menos = ext(tab, o => o.n, false);
      const ganha = ext(com.filter(o => o.pl > 0), o => o.pl, true), perde = ext(com.filter(o => o.pl < 0), o => o.pl, false);
      add([{ v: 'Resumo por dia da semana', s: 'h' }, { v: '', s: 'h' }, { v: '', s: 'h' }]);
      const linha = (k, l, txt, s) => add([{ v: k }, l.length ? { v: nomes(l), s: s || 'n' } : { v: '—', s: 'vz' }, l.length ? { v: txt(l[0]), s: s || 'n' } : { v: '', s: 'vz' }]);
      linha('Dia em que mais opero', mais, o => o.n + (o.n === 1 ? ' trade' : ' trades'));
      linha('Dia em que menos opero', menos, o => o.n + (o.n === 1 ? ' trade' : ' trades'));
      linha('Dia em que mais ganho', ganha, o => o.pl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), 'ok');
      linha('Dia em que mais perco', perde, o => o.pl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), 'ruim');
      add(null);
    }
    grupo('Por horário', x => { const h = String(x.t.dt).slice(11, 13); return h ? h + 'h' : ''; });
    /* v593 — tempo posicionado e estado emocional do dia (seletor do Meu dia). */
    const FAIXAS = ['Até 5 min', '5 a 15 min', '15 a 30 min', '30 a 60 min', 'Mais de 1 hora'];
    const faixa = x => { const a = Date.parse(x.t.dt), b = Date.parse(x.t.dtx); if (!isFinite(a) || !isFinite(b) || b < a) return ''; const m = (b - a) / 6e4; return m <= 5 ? FAIXAS[0] : m <= 15 ? FAIXAS[1] : m <= 30 ? FAIXAS[2] : m <= 60 ? FAIXAS[3] : FAIXAS[4]; };
    const fixo = (titulo, chave, ordem) => {
      const m = new Map();
      for (const x of lin) { const k = chave(x); if (!k) continue; const o = m.get(k) || { n: 0, w: 0, pl: 0, r: [] }; o.n++; if (x.c.pl > 0) o.w++; o.pl += x.c.pl; if (typeof x.c.r === 'number' && isFinite(x.c.r)) o.r.push(x.c.r); m.set(k, o); }
      if (!m.size) return;
      add([{ v: titulo, s: 'h' }, { v: 'Trades', s: 'h' }, { v: 'Acerto', s: 'h' }, { v: 'Resultado', s: 'h' }, { v: 'Média × risco', s: 'h' }]);
      ordem.filter(k => m.has(k)).forEach(k => { const o = m.get(k); add([{ v: k }, { v: o.n, fmt: F.int }, { v: o.w / o.n, fmt: F.pct }, { v: o.pl, fmt: F.money, s: o.pl > 0 ? 'ok' : o.pl < 0 ? 'ruim' : 'n' }, o.r.length ? { v: media(o.r), fmt: F.vez, s: media(o.r) > 0 ? 'ok' : media(o.r) < 0 ? 'ruim' : 'n' } : { v: '—', s: 'vz' }]); });
      add(null);
    };
    fixo('Por tempo posicionado', faixa, FAIXAS);
    const EMOS = [['calmo', 'Calmo'], ['focado', 'Focado'], ['ansioso', 'Ansioso'], ['cansado', 'Cansado'], ['euforico', 'Eufórico']];
    fixo('Por estado emocional do dia', x => { const e = g(() => S.days[String(x.t.dt).slice(0, 10)].emocao, ''); return (EMOS.find(([k]) => k === e) || [])[1] || ''; }, EMOS.map(e => e[1]));
    return { nome: 'Desempenho', rows, larg: [300, 90, 90, 130, 130, 130], semGrade: 1, alturas: H };
  }
  root.DIARIO_V554_DESEMP = desempenho;
  root.Ajustes554 = Object.freeze({ desempenho });
  ajustes();
})(window, document);
;
/* === relatorio-pdf-v560.js === */
/* v560 — Relatório de desempenho em PDF (publicação editorial, texto selecionável).
 * Não substitui nada: a exportação em planilha continua igual. O painel aparece dentro da
 * janela "Exportar" (#csvch), abaixo das opções de planilha.
 * Dados: S.trades + calc() do núcleo. Resultado em R$ e em "vezes o risco".
 */
(function (w, d) {
  'use strict';
  if (w.DiarioRelatorioPDF) return;

  /* ---------- formatação ---------- */
  const fx = (v, c = 2) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '');
  const money = v => v == null || !isFinite(v) ? '—' : sg(v) + 'R$ ' + fx(v);
  const vezes = v => v == null || !isFinite(v) ? '—' : sg(v) + fx(v) + '×';
  const pc = v => v == null || !isFinite(v) ? '—' : fx(v, 1) + '%';
  const br = s => s.split('-').reverse().join('/');
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MOD = { dt: 'Day trade', sw: 'Swing trade', op: 'Opções', ex: 'EUA e Forex' };
  const MOD_ABA = { dt: 'Day trade', sw: 'Swing trade', op: 'Opções', fx: 'Forex', us: 'EUA' }; // abas de Operações
  const isoLocal = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');

  /* ---------- dados ---------- */
  function fechados() {
    let lista = [];
    try { lista = (typeof S !== 'undefined' && Array.isArray(S.trades)) ? S.trades : []; } catch { lista = []; }
    const out = [];
    for (const t of lista) {
      let c = null;
      try { c = typeof calc === 'function' ? calc(t) : null; } catch { c = null; }
      if (!c || c.pl == null || !isFinite(c.pl)) continue;
      const dia = String(t.dtx || t.dt || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue;
      let mod = '';
      try { mod = typeof modDe === 'function' ? modDe(t) : ''; } catch { mod = ''; }
      const fino = mod === 'ex' ? ((t.forex || t.tipo === 'F') ? 'fx' : 'us') : mod;
      const hm = /T(\d{2}):(\d{2})/.exec(String(t.dt || '')); /* v600: hora da entrada, para a tabela por faixa de horário */
      out.push({ hora: hm ? +hm[1] * 60 + +hm[2] : null, modCod: fino, dia, ativo: String(t.ativo || '—'), setup: String(t.setup || 'Sem setup'), mod: MOD[mod] || 'Outros', pl: c.pl, risco: c.risk, r: c.r, semStop: !!c.semStop, regras: t.rules });
    }
    return out.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  }
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function janela(chave, hoje = new Date()) {
    const base = isoLocal(hoje), y = hoje.getFullYear();
    if (chave === 'mes' || chave === 'mes-ant') {
      const ref = new Date(y, hoje.getMonth() - (chave === 'mes-ant' ? 1 : 0), 1);
      const fim = chave === 'mes' ? base : isoLocal(new Date(ref.getFullYear(), ref.getMonth() + 1, 0));
      const nome = MESES_LONGOS[ref.getMonth()].replace(/^./, c => c.toUpperCase()) + ' de ' + ref.getFullYear();
      return { de: isoLocal(ref), ate: fim, nome: chave === 'mes' ? nome + ' (até hoje)' : nome, curto: nome, mensal: true };
    }
    const menos12 = new Date(hoje); menos12.setFullYear(y - 1); menos12.setDate(menos12.getDate() + 1);
    if (chave === 'ytd') return { de: y + '-01-01', ate: base, nome: 'Acumulado no ano', curto: 'Acumulado ' + y };
    if (chave === 'ano') return { de: (y - 1) + '-01-01', ate: (y - 1) + '-12-31', nome: 'Ano fechado ' + (y - 1), curto: 'Ano fechado ' + (y - 1) };
    if (chave === 'tudo') return { de: '0000-01-01', ate: base, nome: 'Todo o histórico', curto: 'Todo o histórico' };
    return { de: isoLocal(menos12), ate: base, nome: 'Últimos 12 meses', curto: 'Últimos 12 meses' };
  }
  function stats(ts) {
    const n = ts.length; if (!n) return { n: 0 };
    const g = ts.filter(t => t.pl > 0), p = ts.filter(t => t.pl < 0);
    const soma = ts.reduce((s, t) => s + t.pl, 0);
    const mg = g.length ? g.reduce((s, t) => s + t.pl, 0) / g.length : null, mp = p.length ? -p.reduce((s, t) => s + t.pl, 0) / p.length : null;
    let acc = 0, pico = 0, dd = 0, seq = 0, maxSeq = 0; const curva = [];
    for (const t of ts) { acc += t.pl; curva.push(acc); pico = Math.max(pico, acc); dd = Math.min(dd, acc - pico); seq = t.pl < 0 ? seq + 1 : 0; maxSeq = Math.max(maxSeq, seq); }
    const comR = ts.filter(t => t.r != null && isFinite(t.r));
    const mediaR = comR.length ? comR.reduce((s, t) => s + t.r, 0) / comR.length : null;
    const alemStop = p.filter(t => t.r != null && t.r < -1.05);
    const custoAlem = alemStop.reduce((s, t) => s + (t.pl + (t.risco || 0)), 0);
    const comRegra = ts.filter(t => t.regras === 's' || t.regras === 'n');
    return { n, soma, acerto: g.length / n * 100, ganhos: g.length, perdas: p.length, payoff: mg != null && mp ? mg / mp : null, mediaR, nR: comR.length, dd, maxSeq, curva,
      melhor: Math.max(...ts.map(t => t.pl)), pior: Math.min(...ts.map(t => t.pl)), alemStop: alemStop.length, custoAlem, semStop: ts.filter(t => t.semStop).length,
      seguiu: comRegra.length ? comRegra.filter(t => t.regras === 's').length / comRegra.length * 100 : null };
  }

  /* ---------- v600: disciplina do Meu dia (S.days + tabela estado_diario) ---------- */
  const FAIXAS = [['09:00–10:30', 540, 630], ['10:30–12:00', 630, 720], ['12:00–15:00', 720, 900], ['15:00–18:00', 900, 1080]];
  let estadoExtra = {};
  async function carregaEstado(de, ate) {
    try {
      if (typeof rq !== 'function' || typeof SESS === 'undefined' || !SESS || !SESS.uid) return;
      const q = '/rest/v1/estado_diario?select=dia,emotional_state,pre_concluido_em&dia=gte.' + (de === '0000-01-01' ? '2000-01-01' : de) + '&dia=lte.' + ate;
      const r = await Promise.race([rq(q).then(x => x.json()), new Promise((_, er) => setTimeout(() => er(new Error('tempo')), 4000))]);
      const m = {}; (Array.isArray(r) ? r : []).forEach(x => { m[x.dia] = { emo: x.emotional_state || '', pre: x.pre_concluido_em || '' }; });
      estadoExtra = m;
    } catch { /* sem conexão: usa só o que está no aparelho */ }
  }
  const hmSP = iso => { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)); const g = k => (p.find(x => x.type === k) || {}).value; return { dia: g('year') + '-' + g('month') + '-' + g('day'), min: +g('hour') * 60 + +g('minute') }; } catch { return null; } };
  function disciplina(ts) {
    let D = {}; try { D = (typeof S !== 'undefined' && S.days) || {}; } catch { D = {}; }
    const plDia = {}; ts.forEach(t => { plDia[t.dia] = (plDia[t.dia] || 0) + t.pl; });
    const pregoes = Object.keys(plDia);
    const out = { pregoes: pregoes.length, chkOk: 0, bom: { v: 0, n: 0 }, ruim: { v: 0, n: 0 } };
    for (const dia of pregoes) {
      const x = D[dia] || {}, e = estadoExtra[dia] || {};
      const pre = x.preOkEm || e.pre; if (pre) { const h = hmSP(pre); if (h && h.dia === dia && h.min <= 540) out.chkOk++; }
      const em = x.emocao || e.emo;
      if (em === 'calmo' || em === 'focado') { out.bom.v += plDia[dia]; out.bom.n++; } else if (em === 'ansioso' || em === 'cansado') { out.ruim.v += plDia[dia]; out.ruim.n++; }
    }
    return out;
  }
  function porFaixa(ts) { return FAIXAS.map(([nome, a, b]) => [nome, stats(ts.filter(t => t.hora != null && t.hora >= a && t.hora < b))]); }
  /* Maior desvio do período → 1 aula ou livro da aba Estudos (títulos, livro-base e capítulos). */
  const sem = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function desvio(ts, S1, Dd) {
    const semSetup = ts.filter(t => /^sem setup$/i.test(t.setup)), custoSemSetup = semSetup.reduce((s, t) => s + Math.min(0, t.pl), 0);
    const c = [];
    if (S1.alemStop) c.push({ peso: -S1.custoAlem + 1e6, tema: 'gestão de risco e disciplina com o stop', motivo: `${S1.alemStop} perdas além do stop planejado`, chaves: ['risco', 'gestao', 'gerenciamento', 'stop', 'disciplina', 'money management', 'position', 'super trader', 'tharp'] });
    if (semSetup.length) c.push({ peso: -custoSemSetup + (custoSemSetup < 0 ? 5e5 : 1e3), tema: 'setups e plano de trade', motivo: `${semSetup.length} trades sem setup`, chaves: ['setup', 'plano', 'entrada', 'price action', 'disciplina', 'estrategia'] });
    if (Dd.ruim.n && Dd.ruim.v < 0) c.push({ peso: -Dd.ruim.v + 4e5, tema: 'controle emocional', motivo: `dias Ansioso/Cansado com ${money(Dd.ruim.v)}`, chaves: ['psicologia', 'emocional', 'emocao', 'mental', 'disciplina', 'mindset', 'zona'] });
    if (S1.semStop) c.push({ peso: 3e5 + S1.semStop, tema: 'gestão de risco (stop em todo trade)', motivo: `${S1.semStop} trades sem stop registrado`, chaves: ['risco', 'stop', 'gestao', 'gerenciamento', 'money management'] });
    if (S1.seguiu != null && S1.seguiu < 80) c.push({ peso: 2e5 + (100 - S1.seguiu), tema: 'disciplina e regras', motivo: `regras seguidas em ${pc(S1.seguiu)} dos trades`, chaves: ['disciplina', 'regras', 'plano', 'rotina', 'psicologia'] });
    if (Dd.pregoes && Dd.chkOk / Dd.pregoes < .6) c.push({ peso: 1e5, tema: 'rotina de pré-mercado', motivo: `checklist pré-09:00 em ${Dd.chkOk} de ${Dd.pregoes} pregões`, chaves: ['rotina', 'plano', 'preparacao', 'disciplina', 'checklist'] });
    if (!c.length) return null;
    c.sort((a, b) => b.peso - a.peso); return c[0];
  }
  function recomendacao(dv) {
    if (!dv) return null;
    const itens = [];
    try { (w.AULAS && typeof w.AULAS.getLista === 'function' ? w.AULAS.getLista() : []).forEach(a => { if (a && a.status !== 'gerando') itens.push({ nome: 'a Aula ' + (a.numero || '') + ' · ' + (a.titulo || ''), txt: [a.titulo, a.livro, a.capitulos].join(' ') }); }); } catch { }
    try { (typeof S !== 'undefined' && Array.isArray(S.books) ? S.books : []).forEach(b => { let t = b.t; try { t = typeof tituloLivro === 'function' ? tituloLivro(b.t) || b.t : b.t; } catch { } itens.push({ nome: 'o livro “' + t + '”' + (b.a ? ' (' + b.a + ')' : ''), txt: [b.t, b.a].join(' ') }); }); } catch { }
    let melhor = null, nota = 0;
    for (const it of itens) { const t = sem(it.txt); const n = dv.chaves.reduce((s, k, i) => s + (t.includes(k) ? (dv.chaves.length - i) : 0), 0); if (n > nota) { nota = n; melhor = it; } }
    return { ...dv, item: melhor ? melhor.nome.replace(/\s+/g, ' ').trim() : null };
  }

  /* ---------- carregamento das bibliotecas já publicadas no app ---------- */
  const script = src => new Promise((ok, err) => { const s = d.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => err(new Error('Não consegui carregar ' + src + '.')); d.head.append(s); });
  async function libs() {
    if (!w.PDFLib) { if (typeof rpLib === 'function') await rpLib(); else await script('pdf-lib.min.js'); }
    if (!w.fontkit) await script('fontkit.umd.min.js');
    const fonte = async n => { const r = await fetch(n); if (!r.ok) throw new Error('Fonte indisponível: ' + n); return new Uint8Array(await r.arrayBuffer()); };
    const [sans, bold, serif] = await Promise.all(['pdf-sans.ttf', 'pdf-sans-bold.ttf', 'pdf-serif-bold.ttf'].map(fonte));
    return { PDFLib: w.PDFLib, fontkit: w.fontkit, sans, bold, serif };
  }

  /* ---------- PDF ---------- */
  async function gerar(chave = '12m', opts = {}) {
    const J = opts.de && opts.ate ? { de: opts.de, ate: opts.ate, nome: 'Semana de ' + br(opts.de).slice(0, 5) + ' a ' + br(opts.ate), curto: 'Semana ' + br(opts.ate).slice(0, 5), semanal: true } : janela(chave), filtroMod = opts.mod && MOD_ABA[opts.mod] ? opts.mod : null;
    const todos = fechados().filter(t => !filtroMod || t.modCod === filtroMod);
    const escopo = filtroMod ? MOD_ABA[filtroMod] : 'Todas as modalidades';
    const ts = todos.filter(t => t.dia >= J.de && t.dia <= J.ate);
    if (!ts.length) { const e = new Error('Não há trades encerrados ' + (filtroMod ? 'de ' + escopo.toLowerCase() + ' ' : '') + 'em ' + J.nome.toLowerCase() + '.'); e.vazio = true; throw e; }
    const S1 = stats(ts);
    await carregaEstado(J.de, J.ate);
    const Dd = disciplina(ts), Rec = recomendacao(desvio(ts, S1, Dd));
    const L = await libs();
    const { PDFDocument, rgb } = L.PDFLib;
    const doc = await PDFDocument.create();
    doc.registerFontkit(L.fontkit);
    const F = { r: await doc.embedFont(L.sans, { subset: true }), b: await doc.embedFont(L.bold, { subset: true }), s: await doc.embedFont(L.serif, { subset: true }) };
    const hoje = new Date(), dataBase = br(isoLocal(hoje));
    doc.setTitle('Diário Trader — Relatório de desempenho — ' + escopo + ' — ' + J.nome);
    doc.setSubject('Período ' + (J.de === '0000-01-01' ? 'completo' : br(J.de)) + ' a ' + br(J.ate) + ' · BRL');
    doc.setCreator('Diário Trader v560'); doc.setProducer('Diário Trader');
    const C = { paper: rgb(.953, .941, .91), ink: rgb(.102, .106, .118), mute: rgb(.435, .408, .345), line: rgb(.831, .804, .741), amb: rgb(.553, .424, .2), up: rgb(.122, .478, .302), dn: rgb(.702, .251, .18), gra: rgb(.09, .094, .106), ouro: rgb(.788, .631, .357) };
    const cor = v => (v > 0 ? C.up : v < 0 ? C.dn : C.ink);
    const W = 595.28, H = 841.89, M = 50;
    const pages = [];
    const nova = () => { const p = doc.addPage([W, H]); p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.paper }); pages.push(p); return p; };
    const txt = (p, s, x, y, o = {}) => { const f = o.f || F.r, z = o.z || 9; let X = x; if (o.dir) X = x - f.widthOfTextAtSize(s, z); p.drawText(String(s), { x: X, y, size: z, font: f, color: o.c || C.ink }); };
    const cab = (p, titulo) => {
      txt(p, 'DIÁRIO TRADER · RELATÓRIO DE DESEMPENHO', M, H - 40, { z: 7, c: C.mute });
      txt(p, (J.nome + ' · ' + escopo).toUpperCase(), W - M, H - 40, { z: 7, c: C.mute, dir: 1 });
      p.drawLine({ start: { x: M, y: H - 46 }, end: { x: W - M, y: H - 46 }, thickness: .6, color: C.line });
      txt(p, titulo, M, H - 84, { f: F.s, z: 18 });
      return H - 112;
    };
    const rot = (p, s, y) => { txt(p, s.toUpperCase(), M, y, { z: 7, c: C.amb, f: F.b }); return y - 16; };
    const para = (p, s, y, o = {}) => {
      const z = o.z || 9.2, lh = o.lh || 13.6, larg = o.w || (W - 2 * M), f = o.f || F.r; let linha = '';
      for (const pal of s.split(/\s+/)) { const t = linha ? linha + ' ' + pal : pal; if (f.widthOfTextAtSize(t, z) > larg && linha) { txt(p, linha, M, y, { z, f }); y -= lh; linha = pal; } else linha = t; }
      if (linha) { txt(p, linha, M, y, { z, f }); y -= lh; } return y - 4;
    };
    const tabela = (p, cols, linhas, y, cores) => {
      const total = cols.reduce((s, c) => s + c[1], 0); let x = M;
      for (const [t, l, al] of cols) { al === 'r' ? txt(p, t.toUpperCase(), x + l - 4, y, { z: 6.6, c: C.mute, dir: 1 }) : txt(p, t.toUpperCase(), x + 4, y, { z: 6.6, c: C.mute }); x += l; }
      y -= 6; p.drawLine({ start: { x: M, y }, end: { x: M + total, y }, thickness: .8, color: C.ink }); y -= 12;
      linhas.forEach((ln, i) => {
        x = M;
        ln.forEach((v, j) => { const [, l, al] = cols[j]; const c = cores && cores[i] && cores[i][j] || C.ink; al === 'r' ? txt(p, v, x + l - 4, y, { z: 8.2, c, dir: 1 }) : txt(p, v, x + 4, y, { z: 8.2, c }); x += l; });
        p.drawLine({ start: { x: M, y: y - 5 }, end: { x: M + total, y: y - 5 }, thickness: .5, color: C.line }); y -= 15;
      });
      return y - 8;
    };
    const curva = (p, cv, x0, y0, wd, ht, cLinha, cBase, rotulo = true) => {
      if (cv.length < 2) return;
      const mn = Math.min(0, ...cv), mx = Math.max(0, ...cv), rg = (mx - mn) || 1, X = i => x0 + i / (cv.length - 1) * wd, Y = v => y0 + (v - mn) / rg * ht;
      p.drawLine({ start: { x: x0, y: Y(0) }, end: { x: x0 + wd, y: Y(0) }, thickness: .6, color: cBase, dashArray: [3, 3] });
      for (let i = 1; i < cv.length; i++) p.drawLine({ start: { x: X(i - 1), y: Y(cv[i - 1]) }, end: { x: X(i), y: Y(cv[i]) }, thickness: 1.1, color: cLinha });
      if (rotulo) for (const v of (Math.abs(mn) < rg * .15 ? [mn, mx] : [mn, 0, mx])) txt(p, (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' mil', x0 + wd + 6, Y(v) - 2, { z: 6.5, c: C.mute });
    };

    /* Página 1 — capa e resumo executivo */
    let p = nova();
    p.drawRectangle({ x: 0, y: H - 190, width: W, height: 190, color: C.gra });
    txt(p, 'D I Á R I O   ·   T R A D E R', M, H - 60, { f: F.s, z: 13, c: C.ouro });
    txt(p, 'RELATÓRIO DE DESEMPENHO · ' + escopo.toUpperCase(), M, H - 76, { z: 7, c: rgb(.56, .54, .5) });
    curva(p, S1.curva, W * .45, H - 172, W * .45 - 40, 70, C.ouro, rgb(.23, .23, .25));
    let y = H - 238;
    txt(p, J.nome, M, y, { f: F.s, z: 28 }); y -= 18;
    txt(p, (J.de === '0000-01-01' ? 'Desde o primeiro registro' : br(J.de)) + ' a ' + br(J.ate) + ' · moeda BRL · data-base ' + dataBase, M, y, { z: 9, c: C.mute }); y -= 30;
    y = rot(p, 'Resumo executivo', y);
    p.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: .8, color: C.ink });
    const kw = (W - 2 * M) / 3;
    [['Resultado líquido', money(S1.soma), cor(S1.soma)], ['Trades encerrados', String(S1.n), C.ink], ['Média por trade', S1.mediaR == null ? '—' : vezes(S1.mediaR) + ' o risco', cor(S1.mediaR || 0)]].forEach(([l, v, c], i) => {
      const x = M + i * kw; if (i) p.drawLine({ start: { x, y: y - 46 }, end: { x, y }, thickness: .5, color: C.line });
      txt(p, l.toUpperCase(), x + 8, y - 14, { z: 6.8, c: C.mute }); txt(p, v, x + 8, y - 36, { z: 16, c, f: F.b });
    });
    y -= 46; p.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: .8, color: C.ink }); y -= 22;
    y = para(p, `${S1.n} trades com ${pc(S1.acerto)} de acerto (${S1.ganhos} ganhos e ${S1.perdas} perdas)` + (S1.payoff ? ` e payoff de ${fx(S1.payoff)}: o ganho médio foi ${fx(S1.payoff)} vezes a perda média.` : '.'), y);
    y = para(p, `O maior rebaixamento da curva foi de ${money(S1.dd)}, com até ${S1.maxSeq} perdas seguidas.`, y);
    y = para(p, S1.alemStop ? `${S1.alemStop} perdas passaram do stop planejado e custaram ${money(S1.custoAlem)} além do risco — é o ponto de maior ganho de disciplina.` : 'Nenhuma perda passou do stop planejado no período.', y);
    if (S1.semStop) y = para(p, `${S1.semStop} trades foram registrados sem stop; neles a medida “vezes o risco” não existe e aparece como —.`, y);
    if (Rec) y = para(p, `Recomendação de estudo: maior desvio — ${Rec.motivo}. ` + (Rec.item ? `Revise na aba Estudos ${Rec.item}, foco em ${Rec.tema}.` : `Revise na aba Estudos o material de ${Rec.tema}.`), y, { f: F.b });
    y -= 8; y = rot(p, 'Janelas de tempo', y);
    const linhasJ = [], coresJ = [];
    for (const k of ['ano', 'ytd', '12m']) {
      const j = janela(k), s = stats(todos.filter(t => t.dia >= j.de && t.dia <= j.ate));
      linhasJ.push([j.nome, br(j.de) + ' a ' + br(j.ate), s.n ? String(s.n) : '—', s.n ? pc(s.acerto) : '—', s.n ? money(s.soma) : '—', s.n && s.mediaR != null ? vezes(s.mediaR) : '—']);
      coresJ.push([null, C.mute, null, null, s.n ? cor(s.soma) : C.mute, s.n ? cor(s.mediaR || 0) : C.mute]);
    }
    y = tabela(p, [['Janela', 118, 'l'], ['Período', 128, 'l'], ['Trades', 46, 'r'], ['Acerto', 50, 'r'], ['Resultado', 82, 'r'], ['Média', 71, 'r']], linhasJ, y, coresJ);
    para(p, 'Ano fechado: 1º de janeiro a 31 de dezembro do último ano encerrado. Acumulado no ano: de 1º de janeiro até a data-base. Últimos 12 meses: os 365 dias anteriores à data-base. “—” indica ausência de trades, nunca resultado zero.', y, { z: 7.6, lh: 11 });

    /* Páginas de desempenho mês a mês (quebra automática, sem cortar tabelas) */
    const meses = {}; ts.forEach(t => (meses[t.dia.slice(0, 7)] = meses[t.dia.slice(0, 7)] || []).push(t));
    const chaves = Object.keys(meses).sort(); let acc = 0;
    const linhasM = [], coresM = [];
    for (const k of chaves) { const s = stats(meses[k]); acc += s.soma; linhasM.push([MES[+k.slice(5) - 1] + '/' + k.slice(2, 4), String(s.n), pc(s.acerto), money(s.soma), s.mediaR == null ? '—' : vezes(s.mediaR), money(acc)]); coresM.push([null, null, null, cor(s.soma), cor(s.mediaR || 0), null]); }
    const colsM = [['Mês', 70, 'l'], ['Trades', 60, 'r'], ['Acerto', 65, 'r'], ['Resultado', 105, 'r'], ['Média', 80, 'r'], ['Acumulado', 115, 'r']];
    for (let i = 0, primeira = true; i < linhasM.length || primeira; primeira = false) {
      p = nova(); y = cab(p, primeira ? 'Desempenho' : 'Desempenho (continuação)');
      if (primeira) { y = rot(p, 'Curva de resultado acumulado (R$)', y); curva(p, S1.curva, M, y - 130, W - 2 * M - 44, 120, C.ink, C.line); y -= 156; }
      y = rot(p, 'Mês a mês', y);
      const cabe = Math.max(1, Math.floor((y - 70) / 15) - 1);
      y = tabela(p, colsM, linhasM.slice(i, i + cabe), y, coresM.slice(i, i + cabe));
      i += cabe;
      if (i >= linhasM.length) break;
    }

    /* Risco e disciplina */
    p = nova(); y = cab(p, 'Risco e disciplina');
    y = rot(p, 'Risco', y);
    y = tabela(p, [['Medida', 300, 'l'], ['Valor', 195, 'r']], [
      ['Maior rebaixamento da curva', money(S1.dd)], ['Sequência máxima de perdas', String(S1.maxSeq)],
      ['Melhor trade', money(S1.melhor)], ['Pior trade', money(S1.pior)],
      ['Perdas além do stop planejado', S1.alemStop + ' · ' + money(S1.custoAlem)], ['Trades sem stop registrado', String(S1.semStop)],
      ['Trades com “vezes o risco” calculável', S1.nR + ' de ' + S1.n],
      ['Seguiu as regras (onde foi marcado)', S1.seguiu == null ? '—' : pc(S1.seguiu)],
      ['Checklist Pré-09:00 concluído', Dd.chkOk + ' de ' + Dd.pregoes + ' pregões'],
      ['Estado emocional: Calmo/Focado vs. Ansioso/Cansado', (Dd.bom.n ? money(Dd.bom.v) : '—') + ' vs. ' + (Dd.ruim.n ? money(Dd.ruim.v) : '—')],
    ], y, [[null, C.dn], [null, null], [null, C.up], [null, C.dn], [null, S1.alemStop ? C.dn : null], [null, null], [null, null], [null, null], [null, Dd.pregoes && Dd.chkOk < Dd.pregoes ? C.amb : C.up], [null, Dd.ruim.n && Dd.ruim.v < (Dd.bom.n ? Dd.bom.v : 0) ? C.dn : null]]);
    y = rot(p, 'Benchmark', y);
    y = para(p, 'O aplicativo não guarda a série histórica de um índice de referência no aparelho, então este relatório não compara o resultado com o Ibovespa. A comparação aparece como “—” em vez de um número inventado.', y);

    /* Fundamentos: setups, ativos e modalidades */
    p = nova(); y = cab(p, 'Fundamentos da operação');
    const grupo = chave => { const gm = {}; ts.forEach(t => (gm[t[chave]] = gm[t[chave]] || []).push(t)); return Object.entries(gm).map(([k, v]) => [k, stats(v)]).sort((a, b) => b[1].soma - a[1].soma); };
    const bloco = (titulo, chave, limite) => {
      y = rot(p, titulo, y);
      const gr = grupo(chave).slice(0, limite);
      y = tabela(p, [[titulo.replace('Por ', ''), 170, 'l'], ['Trades', 50, 'r'], ['Acerto', 55, 'r'], ['Payoff', 55, 'r'], ['Média', 70, 'r'], ['Resultado', 95, 'r']],
        gr.map(([k, s]) => [k.length > 32 ? k.slice(0, 31) + '…' : k, String(s.n), pc(s.acerto), s.payoff ? fx(s.payoff) : '—', s.mediaR == null ? '—' : vezes(s.mediaR), money(s.soma)]), y,
        gr.map(([, s]) => [null, null, null, null, cor(s.mediaR || 0), cor(s.soma)]));
    };
    if (!filtroMod) bloco('Por modalidade', 'mod', 6); bloco('Por setup', 'setup', 10); bloco('Por ativo', 'ativo', 10);
    { /* v600: faixa de horário da entrada (só trades com hora registrada) */
      const fx4 = porFaixa(ts);
      if (y < 150) { p = nova(); y = cab(p, 'Fundamentos da operação (continuação)'); }
      y = rot(p, 'Por faixa de horário', y);
      y = tabela(p, [['Faixa de horário', 170, 'l'], ['Trades', 50, 'r'], ['Acerto', 55, 'r'], ['Payoff', 55, 'r'], ['Média', 70, 'r'], ['Resultado', 95, 'r']],
        fx4.map(([k, s]) => s.n ? [k, String(s.n), pc(s.acerto), s.payoff ? fx(s.payoff) : '—', s.mediaR == null ? '—' : vezes(s.mediaR), money(s.soma)] : [k, '—', '—', '—', '—', '—']), y,
        fx4.map(([, s]) => s.n ? [null, null, null, null, cor(s.mediaR || 0), cor(s.soma)] : [null, C.mute, C.mute, C.mute, C.mute, C.mute]));
    }

    /* Metodologia */
    p = nova(); y = cab(p, 'Metodologia');
    for (const [t, s] of [
      ['Fonte', 'Trades encerrados registrados no Diário Trader deste aparelho/conta. Trades em aberto ficam de fora. Moeda: real (BRL). Data-base: ' + dataBase + '.'],
      ['Resultado', 'Diferença entre saída e entrada, vezes quantidade e valor por ponto, menos os custos informados no trade.'],
      ['Vezes o risco', 'Resultado do trade dividido pela perda planejada até o stop. Ganhar o dobro do que se arriscou aparece como +2,00×. Sem stop registrado, a medida não existe e aparece como —.'],
      ['Payoff', 'Ganho médio dos trades vencedores dividido pela perda média dos perdedores.'],
      ['Rebaixamento', 'Maior queda da curva de resultado acumulado a partir de um topo anterior.'],
      ['Limitações', 'Emolumentos e impostos só entram se tiverem sido lançados como custo no trade. A exportação em planilha continua disponível para análise detalhada.'],
    ]) { y = rot(p, t, y); y = para(p, s, y) - 4; }

    const total = pages.length;
    pages.forEach((pg, i) => {
      pg.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: .6, color: C.line });
      txt(pg, 'Diário Trader · ' + escopo + ' · BRL · data-base ' + dataBase + ' · ' + J.nome, M, 28, { z: 6.6, c: C.mute });
      txt(pg, 'Página ' + (i + 1) + ' de ' + total, W - M, 28, { z: 6.6, c: C.mute, dir: 1 });
    });
    const bytes = await doc.save();
    const rotulo = (filtroMod ? filtroMod + '-' : '') + (J.semanal ? 'semana-' + J.ate : J.mensal ? J.de.slice(0, 7) : chave === 'ano' ? String(hoje.getFullYear() - 1) : chave);
    return { resumo: resumoDe(ts, S1, Dd, Rec), bytes, nome: 'relatorio-desempenho-' + rotulo + '-' + isoLocal(hoje) + '.pdf', paginas: total, janela: J, trades: S1.n };
  }

  /* ---------- v600: resumo semanal salvo em weekly_reports (aba Operações > Desempenho) ---------- */
  const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;
  function resumoDe(ts, S1, Dd, Rec) {
    return { trades: S1.n, ganhos: S1.ganhos, perdas: S1.perdas, acerto: r2(S1.acerto), payoff: r2(S1.payoff), resultado: r2(S1.soma), media_vezes_risco: r2(S1.mediaR),
      maior_queda: r2(S1.dd), perdas_alem_stop: S1.alemStop, custo_alem_stop: r2(S1.custoAlem), sem_stop: S1.semStop, regras_seguidas: r2(S1.seguiu),
      pregoes: Dd.pregoes, checklist_pre_ok: Dd.chkOk, resultado_calmo_focado: Dd.bom.n ? r2(Dd.bom.v) : null, resultado_ansioso_cansado: Dd.ruim.n ? r2(Dd.ruim.v) : null,
      faixas: porFaixa(ts).map(([k, s]) => ({ faixa: k, trades: s.n || 0, acerto: s.n ? r2(s.acerto) : null, payoff: s.n ? r2(s.payoff) : null, media_vezes_risco: s.n ? r2(s.mediaR) : null, resultado: s.n ? r2(s.soma) : 0 })),
      recomendacao: Rec ? (Rec.item ? Rec.item + ' — ' + Rec.tema : Rec.tema) + ' (' + Rec.motivo + ')' : null };
  }
  async function salvarSemana(de, ate, origem = 'app') {
    if (typeof rq !== 'function' || typeof SESS === 'undefined' || !SESS || !SESS.uid) return 'sem conta';
    try { if (w.DIARIO_DEMO) return 'demo'; } catch { }
    const ts = fechados().filter(t => t.dia >= de && t.dia <= ate);
    if (!ts.length) return 'sem trades';
    await carregaEstado(de, ate);
    const S1 = stats(ts), Dd = disciplina(ts), corpo = { user_id: SESS.uid, semana_ini: de, semana_fim: ate, origem, gerado_em: new Date().toISOString(), ...resumoDe(ts, S1, Dd, recomendacao(desvio(ts, S1, Dd))) };
    await rq('/rest/v1/weekly_reports?on_conflict=user_id,semana_fim', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(corpo) });
    return 'salvo';
  }

  /* ---------- painel dentro da janela de exportação ---------- */
  let periodo = '12m', ultimo = null;
  function painel(box) {
    if (!box || box.querySelector('.rel560')) return;
    const sec = d.createElement('section'); sec.className = 'rel560'; sec.setAttribute('aria-labelledby', 'rel560-t');
    sec.innerHTML = `<div><h3 id="rel560-t">Relatório de desempenho (PDF)</h3><p>Publicação para leitura e revisão. A planilha acima continua igual, para enviar ao mentor.</p></div>
      <div class="rel560-per" role="group" aria-label="Período do relatório">
        <button type="button" data-p="12m">Últimos 12 meses</button><button type="button" data-p="ytd">Acumulado no ano</button><button type="button" data-p="ano">Ano fechado</button><button type="button" data-p="tudo">Tudo</button>
      </div>
      <div class="rel560-acoes"><button type="button" class="btn" data-rel560="gerar">Gerar relatório PDF</button></div>
      <div class="rel560-st" role="status" aria-live="polite"></div>`;
    const marca = () => sec.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === periodo)));
    marca();
    sec.addEventListener('click', async e => {
      const pb = e.target.closest('[data-p]'); if (pb) { periodo = pb.dataset.p; marca(); return; }
      const a = e.target.closest('[data-rel560]'); if (!a) return;
      e.stopPropagation();
      const st = sec.querySelector('.rel560-st'), acoes = sec.querySelector('.rel560-acoes');
      if (a.dataset.rel560 === 'gerar') {
        a.disabled = true; st.className = 'rel560-st'; st.textContent = 'Calculando e diagramando…';
        try {
          ultimo = await gerar(periodo);
          st.className = 'rel560-st ok';
          st.textContent = `Relatório pronto · ${ultimo.paginas} páginas · ${ultimo.trades} trades · ${ultimo.janela.nome}`;
          acoes.innerHTML = '<button type="button" class="btn" data-rel560="baixar">Baixar PDF</button><button type="button" class="btn s" data-rel560="abrir">Abrir</button><button type="button" class="btn s" data-rel560="gerar">Gerar de novo</button>';
        } catch (er) {
          st.className = 'rel560-st er'; st.textContent = er.vazio ? er.message : 'Não foi possível gerar: ' + (er.message || er) + ' Seus dados não foram alterados. Tente de novo.';
          a.disabled = false;
        }
      } else if (a.dataset.rel560 === 'baixar' && ultimo) {
        try { await saveFile(ultimo.nome, ultimo.bytes, 'application/pdf'); st.textContent = 'Arquivo enviado para Downloads: ' + ultimo.nome; }
        catch { st.className = 'rel560-st er'; st.textContent = 'O download foi bloqueado. Use “Abrir”.'; }
      } else if (a.dataset.rel560 === 'abrir' && ultimo) {
        const url = URL.createObjectURL(new Blob([ultimo.bytes], { type: 'application/pdf' }));
        const jan = w.open(url, '_blank'); if (!jan) { st.className = 'rel560-st er'; st.textContent = 'O navegador bloqueou a nova aba. Use “Baixar PDF”.'; }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    });
    const cancelar = box.querySelector('[data-csvm="x"]');
    (cancelar ? cancelar.before(sec) : box.append(sec));
  }
  /* Botões "PDF deste mês" / "PDF do mês passado" das abas de Operações: mesmo relatório editorial,
     filtrado pela modalidade da aba. Interceptados antes do gerador antigo (captura de tela). */
  d.addEventListener('click', async e => {
    const b = e.target.closest('[data-modpdf]'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (b.dataset.rel560Ocupado) return; b.dataset.rel560Ocupado = '1';
    let mod = null; try { mod = (typeof STMOD !== 'undefined' && STMOD) || (typeof modAtual === 'function' ? modAtual() : null); } catch { mod = null; }
    const aviso = (m, ms) => { try { toast(m, ms); } catch { } };
    const original = b.innerHTML; b.setAttribute('aria-busy', 'true'); b.textContent = 'Montando o PDF…';
    try {
      const r = await gerar(b.dataset.modpdf === 'ant' ? 'mes-ant' : 'mes', { mod });
      await saveFile(r.nome, r.bytes, 'application/pdf');
      aviso('PDF pronto · ' + r.paginas + ' páginas · ' + r.janela.curto, 3500);
    } catch (er) {
      aviso(er.vazio ? er.message : 'Não foi possível gerar o PDF. Tente de novo.', 4000);
    } finally { b.innerHTML = original; b.removeAttribute('aria-busy'); delete b.dataset.rel560Ocupado; }
  }, true);

  new MutationObserver(() => { const c = d.querySelector('#csvch .csvc'); if (c) painel(c); }).observe(d.documentElement, { childList: true, subtree: true });
  /* A janela de exportação fecha em qualquer clique em [data-csvm]; os botões do relatório não fecham. */
  w.DiarioRelatorioPDF = { gerar, stats, janela, fechados, salvarSemana, disciplina, porFaixa };
})(window, document);
;
/* === capas-v561.js === */
/* v971 — Capas Cinematográficas Inteligentes do Jornal do Pregão.
 * Motor editorial que cruza 4 sinais reais (clima_capa da IA, impacto.direcao, semântica ponderada
 * da manchete e cotações reais do pregão) para escolher automaticamente entre 10 cenas fotográficas
 * cinematográficas (WebP offline no PWA) e compor capas editoriais de revista (4:5, 1:1 e 9:16).
 */
(function (root, d) {
  'use strict';
  if (root.DiarioCapas561) return;

  const g = (f, v) => { try { const x = f(); return x === undefined ? v : x; } catch { return v; } };
  const FMT = { feed: [1080, 1350, '4:5'], quad: [1080, 1080, '1:1'], story: [1080, 1920, '9:16'] };
  const SANS = '"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const COND = '"Barlow Condensed","Arial Narrow","Helvetica Neue",system-ui,-apple-system,sans-serif';
  const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,"DejaVu Serif",serif';
  const MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,"DejaVu Sans Mono",monospace';

  const nf = (v, c) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const pct = (v) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), 2) + '%';
  const dataCurta = (dia) => {
    try {
      const dt = dia ? new Date(dia + 'T12:00:00') : new Date();
      return dt.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }).replace(/\./g, '').toUpperCase();
    } catch { return ''; }
  };

  /* ---------------- catálogo de 10 cenas cinematográficas ---------------- */
  const CENAS = {
    'bolsa-alta':    { url: 'assets/capas/bolsa-alta.webp',    rotulo: 'Touro · Ritmo comprador',    focusY: 0.24, syms: ['^BVSP', 'BRL=X', '^GSPC'] },
    'bolsa-baixa':   { url: 'assets/capas/bolsa-baixa.webp',   rotulo: 'Urso · Pressão vendedora',   focusY: 0.22, syms: ['^BVSP', 'BRL=X', '^GSPC'] },
    'bolsa-cautela': { url: 'assets/capas/bolsa-cautela.webp', rotulo: 'Faria Lima · Cautela',       focusY: 0.28, syms: ['^BVSP', 'BRL=X', '^GSPC'] },
    'juros':         { url: 'assets/capas/juros.webp',         rotulo: 'Juros & Política Monetária', focusY: 0.26, syms: ['^BVSP', 'BRL=X', '^GSPC'] },
    'dolar':         { url: 'assets/capas/dolar.webp',         rotulo: 'Dólar & Fluxo Cambial',      focusY: 0.34, syms: ['BRL=X', 'DX-Y.NYB', '^BVSP'] },
    'petroleo':      { url: 'assets/capas/petroleo.webp',      rotulo: 'Petróleo & Energia',         focusY: 0.24, syms: ['BZ=F', 'CL=F', '^BVSP'] },
    'minerio':       { url: 'assets/capas/minerio.webp',       rotulo: 'Minério, Aço & China',       focusY: 0.28, syms: ['TIO=F', '^BVSP', 'BRL=X'] },
    'eua':           { url: 'assets/capas/eua.webp',           rotulo: 'Wall Street & EUA',          focusY: 0.25, syms: ['^GSPC', '^IXIC', 'BRL=X'] },
    'balancos':      { url: 'assets/capas/balancos.webp',      rotulo: 'Balanços & Corporativo B3',  focusY: 0.26, syms: ['^BVSP', 'BRL=X', '^GSPC'] },
    'cripto':        { url: 'assets/capas/cripto.webp',        rotulo: 'Cripto & Ativos Digitais',   focusY: 0.22, syms: ['BTC-USD', '^IXIC', 'BRL=X'] },
  };

  const PALETA = {
    baixa:   { accent: '#e03a3e', accentSoft: '#ff6b6f', glow: 'rgba(198,28,38,.34)',  tag: 'PRESSÃO VENDEDORA', bg0: '#160709', bg1: '#090608' },
    alta:    { accent: '#dfba69', accentSoft: '#f6dc9c', glow: 'rgba(212,175,105,.28)', tag: 'RITMO COMPRADOR',  bg0: '#141109', bg1: '#08090c' },
    cautela: { accent: '#d99b38', accentSoft: '#f2c777', glow: 'rgba(217,155,56,.24)', tag: 'MERCADO EM CAUTELA', bg0: '#11131a', bg1: '#08090c' },
  };

  /* ---------------- cache e pré-carregamento das imagens ---------------- */
  const imgCache = new Map();
  const imgPend = new Map();
  function carregaCena(key) {
    const info = CENAS[key] || CENAS['bolsa-cautela'];
    if (imgCache.has(key)) return Promise.resolve(imgCache.get(key));
    if (imgPend.has(key)) return imgPend.get(key);
    const p = new Promise((resolve) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { imgCache.set(key, im); imgPend.delete(key); resolve(im); };
      im.onerror = () => { imgPend.delete(key); resolve(null); };
      im.src = info.url;
    });
    imgPend.set(key, p);
    return p;
  }
  const imgSync = (key) => imgCache.get(key) || null;
  function preload(keys) {
    const list = Array.isArray(keys) && keys.length ? keys : Object.keys(CENAS);
    return Promise.all(list.map(carregaCena));
  }

  /* ---------------- leitura de dados do Jornal e Cotações ---------------- */
  const ATIVOS = [
    ['^BVSP', 'Ibovespa', 0], ['BRL=X', 'Dólar', 4], ['BZ=F', 'Brent', 2], ['CL=F', 'WTI', 2],
    ['TIO=F', 'Minério', 2], ['GC=F', 'Ouro', 0], ['^GSPC', 'S&P 500', 0], ['^IXIC', 'Nasdaq', 0],
    ['ES=F', 'S&P Fut', 0], ['NQ=F', 'Nasdaq Fut', 0], ['DX-Y.NYB', 'DXY', 2], ['BTC-USD', 'Bitcoin', 0],
  ];
  const K_MAP = {
    ibov: ['^BVSP', 'Ibovespa', 0], win: ['^BVSP', 'WIN', 0],
    dolar: ['BRL=X', 'Dólar', 4], wdo: ['BRL=X', 'WDO', 2],
    brent: ['BZ=F', 'Brent', 2], wti: ['CL=F', 'WTI', 2],
    minerio: ['TIO=F', 'Minério', 2], ouro: ['GC=F', 'Ouro', 0],
    sp500: ['^GSPC', 'S&P 500', 0], spx: ['^GSPC', 'S&P 500', 0],
    nasdaq: ['^IXIC', 'Nasdaq', 0], dxy: ['DX-Y.NYB', 'DXY', 2], btc: ['BTC-USD', 'Bitcoin', 0],
  };

  const edicao = () => g(() => root.jrVer && root.jrVer(), null) || g(() => JRN.v, null);
  const noticias = (ed) => g(() => [ed.manchete, ...(ed.materias || [])].filter((x) => x && x.titulo), []);

  function cot(ed) {
    const out = [], seen = new Set();
    const push = (s, n, c, px, d1) => {
      if (!isFinite(+px) || seen.has(s)) return;
      seen.add(s);
      out.push({ s, n, c, px: +px, d1: isFinite(+d1) ? +d1 : null });
    };
    const e = ed || edicao();
    const edCots = e?.snapshot?.cotacoes || e?.cotacoes || [];
    for (const q of Array.isArray(edCots) ? edCots : []) {
      const k = String(q.k || '').toLowerCase();
      const hit = K_MAP[k];
      if (hit) push(hit[0], q.n || hit[1], hit[2], q.px, q.d1);
    }
    for (const [s, n, c] of ATIVOS) {
      const q = g(() => root.imgQ ? root.imgQ(s) : null, null);
      if (q && isFinite(+q.px)) push(s, n, c, q.px, q.d1);
    }
    return out;
  }

  /* ---------------- motor inteligente de classificação (Tema + Clima + Direção) ---------------- */
  const RE_BAIXA = /press[aã]o vendedora|tombo|despenca|derrete|\bcai\b|recua|queda|perde\b|suporte [aà] prova|avers[aã]o|estresse|risco fiscal|rombo|fuga|p[aâ]nico|sell[- ]?off|\bbaixa\b|pressiona|temor|alerta|crise|desaba|corrige|recess[aã]o|infla[cç][aã]o acelera|dispara juros|afunda|enfraquece|rompe suporte/i;
  const RE_ALTA = /\brali\b|avan[cç]a|\bsobe\b|\balta\b|recorde|rompe topo|otimism|al[ií]vio|impulsiona|valoriza|supera expectativas|(?:lucro|receita|ebitda|balan[cç]o|resultado)[^.]{0,35}acima do esperado|lucro salta|corte de juros|corte na selic|apetite|recupera|ganhos|dispara(?!.*(?:juro|d[oó]lar|risco|infla))/i;
  const RE_CAUTELA = /cautela|espera|aguarda|impasse|indefini|lateral|est[aá]vel|dividid|observa|decis[aã]o|antes do|v[eé]spera|volatilidade|incerteza|equil[ií]brio|misto|compasso/i;

  const RE_BOLSA_FOCO = /ibovespa|\bibov\b|\bbolsa\b|\bb3\b|\bwin\b|mini [ií]ndice|press[aã]o vendedora|suporte [aà] prova|rali na bolsa|preg[aã]o brasileiro/i;
  const RE_TEMAS = [
    ['petroleo', /petr[oó]le|petrobras|\bpetr[34]\b|\bpbr\b|brent|\bwti\b|opep|opec|combust[ií]vel|gasolina|diesel|\bprio3?\b|brava energia/i, 'BZ=F'],
    ['minerio',  /min[eé]rio|\bvale\b|\bvale3\b|sider[uú]rg|\ba[cç]o\b|gerdau|\bggbr4?\b|usiminas|\bcsn\b|csna3|dalian|ferro\b/i, 'TIO=F'],
    ['cripto',   /bitcoin|cripto|ethereum|\bbtc\b|\beth\b|blockchain|solana/i, 'BTC-USD'],
    ['balancos', /balan[cç]o|lucro l[ií]quido|ebitda|resultado(?:s)? do [1-4]t|\b[1-4]t2\d\b|trimestre|dividendo|jcp|provento|temporada de resultados/i, '^BVSP'],
    ['juros',    /selic|copom|\bfed\b|fomc|juro(?:s)?|ipca|infla[cç][aã]o|\bdi\b|curva de juros|treasur|banco central|powell|gal[ií]polo|pol[ií]tica monet[aá]ria|fiscal|arcabou[cç]o|contas p[uú]blicas/i, '^BVSP'],
    ['dolar',    /d[oó]lar|c[aâ]mbio|\bptax\b|\bwdo\b|\bdxy\b|moeda americana/i, 'BRL=X'],
    ['eua',      /\beua\b|wall street|nasdaq|s&p\s*500|dow jones|nova york|big tech|nvidia|apple|microsoft|payroll|\bcpi\b|tarifa/i, '^GSPC'],
  ];

  function classificar(n, ed, qts) {
    const e = ed || edicao();
    const qs = qts || cot(e);
    const tit = String(n?.titulo || '');
    const edtr = String(n?.editoria || '');
    const fina = String(n?.linha_fina || n?.por_que_importa || '');
    const full = `${tit} ${edtr} ${fina}`;
    const isManchete = !!(e && n && e.manchete && e.manchete.titulo === n.titulo);

    // 1. Detecta o tema com pontuação ponderada (Título > Editoria > Linha-fina)
    let temaKey = 'bolsa', anchorSym = '^BVSP', bestScore = 0;
    const bolsaNoTitulo = RE_BOLSA_FOCO.test(tit);
    for (const [k, re, sym] of RE_TEMAS) {
      let sc = 0;
      if (re.test(tit)) sc += 5;
      if (re.test(edtr)) sc += 3;
      if (re.test(fina)) sc += 1.5;
      // Se o título é explicitamente sobre Ibovespa/Bolsa/Suporte/Pressão, dá preferência às cenas icônicas Touro/Urso
      if (bolsaNoTitulo && (k === 'juros' || k === 'eua' || k === 'dolar') && sc < 6) sc *= 0.45;
      if (sc > bestScore) { bestScore = sc; temaKey = k; anchorSym = sym; }
    }
    if (bestScore < 2.5) { temaKey = 'bolsa'; anchorSym = '^BVSP'; }

    // 2. Detecta o clima/direção cruzando 4 sinais reais
    let clima = '';
    const bearTit = RE_BAIXA.test(tit), bullTit = RE_ALTA.test(tit), cautTit = RE_CAUTELA.test(tit);
    if (temaKey === 'dolar') {
      if (bullTit && !bearTit) clima = 'baixa';
      else if (bearTit && !bullTit) clima = 'alta';
    }
    if (!clima) {
      if (bearTit && !bullTit) clima = 'baixa';
      else if (bullTit && !bearTit) clima = 'alta';
      else if (cautTit && !bearTit && !bullTit) clima = 'cautela';
    }

    if (!clima && isManchete && ['alta', 'baixa', 'cautela'].includes(String(e?.clima_capa || '').toLowerCase())) {
      clima = String(e.clima_capa).toLowerCase();
    }
    if (!clima) {
      const dir = String(n?.impacto?.direcao || '').toLowerCase();
      if (dir === 'baixa') clima = 'baixa';
      else if (dir === 'alta') clima = 'alta';
      else if (dir === 'misto') clima = 'cautela';
    }
    if (!clima) {
      const bearFull = RE_BAIXA.test(full), bullFull = RE_ALTA.test(full);
      if (bearFull && !bullFull) clima = 'baixa';
      else if (bullFull && !bearFull) clima = 'alta';
    }
    if (!clima) {
      const qRef = qs.find((q) => q.s === anchorSym) || qs.find((q) => q.s === '^BVSP') || qs[0];
      if (qRef && qRef.d1 != null) {
        if (qRef.s === 'BRL=X') clima = qRef.d1 >= 0.6 ? 'baixa' : qRef.d1 <= -0.6 ? 'alta' : 'cautela';
        else clima = qRef.d1 <= -0.55 ? 'baixa' : qRef.d1 >= 0.55 ? 'alta' : 'cautela';
      } else {
        clima = 'cautela';
      }
    }

    // 3. Mapeia para a cena WebP exata
    const cena = temaKey === 'bolsa'
      ? (clima === 'baixa' ? 'bolsa-baixa' : clima === 'alta' ? 'bolsa-alta' : 'bolsa-cautela')
      : temaKey;

    const info = CENAS[cena] || CENAS['bolsa-cautela'];
    const pal = PALETA[clima] || PALETA.cautela;
    return { cena, tema: temaKey, clima, pal, rotulo: info.rotulo, url: info.url, focusY: info.focusY, syms: info.syms };
  }

  const tema = (n) => {
    const r = classificar(n);
    return [r.tema, /./, r.syms, r];
  };

  /* ---------------- utilitários gráficos de revista ---------------- */
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawCoverImage(c, im, x, y, w, h, focusY = 0.25) {
    if (!im || !im.naturalWidth) return false;
    const ir = im.naturalWidth / im.naturalHeight;
    const tr = w / h;
    let sw, sh, sx, sy;
    if (ir > tr) {
      sh = im.naturalHeight;
      sw = sh * tr;
      sx = (im.naturalWidth - sw) * 0.58; // favorece o sujeito no lado direito
      sy = 0;
    } else {
      sw = im.naturalWidth;
      sh = sw / tr;
      sx = 0;
      sy = Math.max(0, Math.min(im.naturalHeight - sh, (im.naturalHeight - sh) * focusY));
    }
    c.drawImage(im, sx, sy, sw, sh, x, y, w, h);
    return true;
  }

  function fundoCena(c, W, H, cenaKey, pal, opts = {}) {
    const info = CENAS[cenaKey] || CENAS['bolsa-cautela'];
    const im = imgSync(cenaKey);
    // Base dark fallback
    const bg = c.createRadialGradient(W * 0.72, H * 0.25, 20, W * 0.5, H * 0.5, Math.max(W, H));
    bg.addColorStop(0, pal.bg0);
    bg.addColorStop(1, pal.bg1);
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    if (im) {
      drawCoverImage(c, im, 0, 0, W, H, opts.focusY ?? info.focusY);
    }

    // Vinheta cinematográfica superior esquerda para destacar o masthead (sem linha de corte)
    const topL = c.createRadialGradient(W * 0.16, H * 0.12, 10, W * 0.22, H * 0.14, W * 0.78);
    topL.addColorStop(0, 'rgba(6,8,12,.72)');
    topL.addColorStop(0.55, 'rgba(6,8,12,.34)');
    topL.addColorStop(1, 'rgba(6,8,12,0)');
    c.fillStyle = topL;
    c.fillRect(0, 0, W, H);

    // Leve banho de cor emocional (crimson na baixa, ouro na alta)
    const tint = c.createLinearGradient(0, 0, W, H * 0.65);
    tint.addColorStop(0, pal.glow);
    tint.addColorStop(0.55, 'rgba(0,0,0,0)');
    c.fillStyle = tint;
    c.fillRect(0, 0, W, H);

    // Vinheta profunda na metade inferior (integração natural da manchete na cena)
    const cutStart = opts.cutStart ?? 0.38;
    const bot = c.createLinearGradient(0, H * cutStart, 0, H);
    bot.addColorStop(0, 'rgba(6,8,12,0)');
    bot.addColorStop(0.36, 'rgba(6,8,12,.56)');
    bot.addColorStop(0.68, 'rgba(6,8,12,.88)');
    bot.addColorStop(1, 'rgba(5,7,10,.97)');
    c.fillStyle = bot;
    c.fillRect(0, H * cutStart, W, H * (1 - cutStart));

    // Grão cinematográfico sutil
    c.save();
    c.globalAlpha = 0.025;
    let seed = 17;
    for (let i = 0; i < 1800; i++) {
      seed = (seed * 16807) % 2147483647;
      const gx = seed % W;
      seed = (seed * 16807) % 2147483647;
      const gy = seed % H;
      c.fillStyle = i % 2 ? '#fff' : '#000';
      c.fillRect(gx, gy, 1.4, 1.4);
    }
    c.restore();
  }

  function faseLabel(ed) {
    const f = String(ed?.edicao || '').toLowerCase();
    if (f === 'manha') return 'EDIÇÃO DA MANHÃ · PRÉ-PREGÃO';
    if (f === 'meio') return 'EDIÇÃO DA TARDE · PREGÃO AO VIVO';
    if (f === 'tarde') return 'FECHAMENTO DO PREGÃO';
    if (f === 'fds') return 'EDIÇÃO ESPECIAL · FIM DE SEMANA';
    return 'ANÁLISE DIÁRIA DO MERCADO';
  }

  function masthead(c, W, M, pal, ed, editoria) {
    const topY = M + 48;
    c.save();
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(0,0,0,.68)';
    c.shadowBlur = 18;
    c.shadowOffsetY = 3;

    // Título editorial estilo revista (inspirado na estética condensada de capa)
    c.fillStyle = '#f8fafc';
    c.font = `900 58px ${COND}`;
    c.fillText('JORNAL DO PREGÃO', M, topY);

    c.shadowBlur = 10;
    c.fillStyle = '#e2e8f0';
    c.font = `500 22px ${SANS}`;
    c.fillText(faseLabel(ed), M, topY + 32);

    // Barra vertical de acento + 2 linhas de contexto editorial
    const barY = topY + 52;
    c.shadowBlur = 0;
    c.fillStyle = pal.accent;
    c.fillRect(M, barY, 4.5, 42);

    c.fillStyle = '#f1f5f9';
    c.font = `700 18px ${SANS}`;
    c.fillText(`DIÁRIO TRADER · ${dataCurta(ed?.dia)}`, M + 16, barY + 17);
    c.fillStyle = pal.accentSoft;
    c.font = `700 17px ${MONO}`;
    c.fillText(String(editoria || pal.tag).toUpperCase().slice(0, 34), M + 16, barY + 39);
    c.restore();
  }

  function quebra(c, txt, w, max) {
    const ps = String(txt || '').trim().split(/\s+/).filter(Boolean), ls = [];
    let l = '';
    for (const p of ps) {
      const t = l ? l + ' ' + p : p;
      if (c.measureText(t).width > w && l) { ls.push(l); l = p; }
      else l = t;
    }
    if (l) ls.push(l);
    if (ls.length > max) { ls.length = max; ls[max - 1] = ls[max - 1].replace(/\s+\S*$/, '') + '…'; }
    return ls;
  }

  function drawHeadline(c, txt, cx, bottomY, maxW, maxSize, minSize, maxLines, align = 'center') {
    const clean = String(txt || '').trim().toUpperCase();
    let s = maxSize, ls = [];
    do {
      c.font = `800 ${s}px ${COND}`;
      ls = quebra(c, clean, maxW, 99);
      if (ls.length <= maxLines) break;
      s -= 3;
    } while (s > minSize);
    ls = quebra(c, clean, maxW, maxLines);
    const lh = Math.round(s * 1.12);
    const totalH = ls.length * lh;
    const startY = bottomY - totalH + s;

    c.save();
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    const gr = c.createLinearGradient(0, startY - s, 0, bottomY + 10);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.65, '#e5e9f0');
    gr.addColorStop(1, '#bcc4d0');
    c.fillStyle = gr;
    c.shadowColor = 'rgba(0,0,0,.85)';
    c.shadowBlur = 22;
    c.shadowOffsetY = 4;
    ls.forEach((line, i) => c.fillText(line, cx, startY + i * lh));
    c.restore();
    return { topY: startY - s, bottomY, lines: ls.length, fontSize: s };
  }

  function drawGlassQuotes(c, qs, M, y, W, pal) {
    const list = (qs || []).slice(0, 3);
    const boxW = W - 2 * M, boxH = 112;
    c.save();
    roundRectPath(c, M, y, boxW, boxH, 20);
    c.fillStyle = 'rgba(11,14,20,.78)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.14)';
    c.lineWidth = 1.4;
    c.stroke();
    // filete superior luminoso
    const hi = c.createLinearGradient(M, y, M + boxW, y);
    hi.addColorStop(0, 'rgba(255,255,255,0)');
    hi.addColorStop(0.5, pal.accent);
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hi;
    c.fillRect(M + 24, y, boxW - 48, 2);

    if (!list.length) {
      c.fillStyle = '#94a3b8';
      c.font = `500 22px ${SANS}`;
      c.textAlign = 'center';
      c.fillText('Edição Diária · Diário Trader', W / 2, y + 64);
      c.restore();
      return;
    }

    const colW = boxW / list.length;
    list.forEach((a, i) => {
      const cx = M + colW * i + colW / 2;
      if (i) {
        c.fillStyle = 'rgba(255,255,255,.1)';
        c.fillRect(M + colW * i, y + 20, 1.2, boxH - 40);
      }
      c.textAlign = 'center';
      c.fillStyle = '#94a3b8';
      c.font = `700 18px ${SANS}`;
      c.fillText(String(a.n || a.s).toUpperCase().slice(0, 14), cx, y + 32);

      c.fillStyle = '#f8fafc';
      c.font = `700 30px ${MONO}`;
      c.fillText(nf(a.px, a.c), cx, y + 68);

      const up = a.d1 > 0, dn = a.d1 < 0;
      c.fillStyle = up ? '#4ade80' : dn ? '#f87171' : '#94a3b8';
      c.font = `700 21px ${MONO}`;
      c.fillText((up ? '▲ ' : dn ? '▼ ' : '') + pct(a.d1), cx, y + 97);
    });
    c.restore();
  }

  function rodape(c, W, H, M, texto) {
    c.save();
    c.textAlign = 'center';
    c.fillStyle = 'rgba(203,213,225,.66)';
    c.font = `500 17px ${SANS}`;
    c.fillText(texto || 'diario-trader · edição de mercado · dados com atraso · não é recomendação', W / 2, H - M + 18);
    c.restore();
  }

  /* ---------------- modelos de capa (5 modelos cinematográficos) ---------------- */
  function mManchete(c, W, H, ctx) {
    const n = ctx.noticia; if (!n) return false;
    const ed = ctx.ed || edicao();
    const qsAll = cot(ed);
    const info = classificar(n, ed, qsAll);
    const M = 68, story = H / W > 1.6, quad = H === W;

    fundoCena(c, W, H, info.cena, info.pal, { cutStart: story ? 0.34 : 0.38 });
    masthead(c, W, M, info.pal, ed, n.editoria || info.pal.tag);

    // Barra de cotações no rodapé
    const barH = 112;
    const barY = H - M - barH - 22;
    const pick = info.syms.map((sym) => qsAll.find((q) => q.s === sym)).filter(Boolean);
    for (const q of qsAll) if (pick.length < 3 && !pick.some((x) => x.s === q.s)) pick.push(q);
    drawGlassQuotes(c, pick, M, barY, W, info.pal);

    // Subtítulo opcional (linha fina) acima da barra de cotações
    const fina = !quad ? String(n.linha_fina || n.por_que_importa || '').trim() : '';
    let headBottom = barY - 38;
    if (fina) {
      c.save();
      c.font = `500 ${story ? 28 : 23}px ${SANS}`;
      const fls = quebra(c, fina, W - 2 * M - 36, 2);
      const flh = story ? 36 : 30;
      const fy0 = barY - 34 - (fls.length - 1) * flh;
      c.textAlign = 'center';
      c.fillStyle = 'rgba(226,232,240,.84)';
      c.shadowColor = 'rgba(0,0,0,.75)';
      c.shadowBlur = 10;
      fls.forEach((ln, idx) => c.fillText(ln, W / 2, fy0 + idx * flh));
      c.restore();
      headBottom = fy0 - (story ? 44 : 34);
    }

    // Manchete forte de capa centralizada na zona escura inferior (estilo Revista Timing)
    drawHeadline(
      c,
      n.titulo,
      W / 2,
      headBottom,
      W - 2 * M - 24,
      story ? 74 : quad ? 54 : 62,
      story ? 46 : quad ? 36 : 40,
      story ? 4 : quad ? 3 : 4,
      'center',
    );

    rodape(c, W, H, M);
    ctx.meta = info;
    return true;
  }

  function mNumero(c, W, H, ctx) {
    const ed = ctx.ed || edicao();
    const qsAll = cot(ed);
    const mov = qsAll.filter((a) => a.d1 != null).sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1))[0];
    if (!mov) return false;
    const clima = mov.d1 >= 0 ? 'alta' : 'baixa';
    const cena = mov.s === 'BZ=F' || mov.s === 'CL=F' ? 'petroleo'
      : mov.s === 'TIO=F' ? 'minerio'
      : mov.s === 'BRL=X' || mov.s === 'DX-Y.NYB' ? 'dolar'
      : mov.s === 'BTC-USD' ? 'cripto'
      : mov.s === '^GSPC' || mov.s === '^IXIC' ? 'eua'
      : clima === 'baixa' ? 'bolsa-baixa' : 'bolsa-alta';
    const pal = PALETA[clima];
    const M = 68, story = H / W > 1.6;

    fundoCena(c, W, H, cena, pal, { cutStart: 0.28 });
    masthead(c, W, M, pal, ed, 'O NÚMERO DO DIA');

    const cy = H * (story ? 0.56 : 0.57);
    const txt = pct(mov.d1);
    c.save();
    c.textAlign = 'center';
    let s = story ? 220 : 196;
    c.font = `900 ${s}px ${COND}`;
    while (c.measureText(txt).width > W - 2 * M && s > 100) { s -= 8; c.font = `900 ${s}px ${COND}`; }
    c.shadowColor = 'rgba(0,0,0,.85)';
    c.shadowBlur = 28;
    c.shadowOffsetY = 8;
    const gr = c.createLinearGradient(0, cy - s, 0, cy + 10);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.6, mov.d1 >= 0 ? '#6ee7b7' : '#fca5a5');
    gr.addColorStop(1, mov.d1 >= 0 ? '#22c55e' : '#ef4444');
    c.fillStyle = gr;
    c.fillText(txt, W / 2, cy);

    c.shadowBlur = 12;
    c.fillStyle = '#f8fafc';
    c.font = `800 52px ${COND}`;
    c.fillText(String(mov.n || mov.s).toUpperCase(), W / 2, cy + 68);
    c.fillStyle = '#cbd5e1';
    c.font = `600 32px ${MONO}`;
    c.fillText(nf(mov.px, mov.c), W / 2, cy + 112);
    c.restore();

    const resto = qsAll.filter((a) => a.s !== mov.s).slice(0, 3);
    drawGlassQuotes(c, resto, M, H - M - 134, W, pal);
    rodape(c, W, H, M);
    ctx.meta = { cena, clima, rotulo: `Número do dia · ${mov.n}` };
    return true;
  }

  function mPontos(c, W, H, ctx) {
    const ed = ctx.ed || edicao();
    const ns = (ctx.lista || []).slice(0, H === W ? 2 : 3);
    if (ns.length < 2) return false;
    const info = classificar(ns[0], ed);
    const M = 68, story = H / W > 1.6;

    fundoCena(c, W, H, info.cena, info.pal, { cutStart: 0.22 });
    masthead(c, W, M, info.pal, ed, 'TRÊS PONTOS DO PREGÃO');

    let y = story ? H * 0.36 : H === W ? H * 0.35 : H * 0.34;
    const availH = H - M - 60 - y;
    const cardH = Math.min(story ? 260 : 196, (availH - (ns.length - 1) * 18) / ns.length);

    ns.forEach((n, i) => {
      c.save();
      roundRectPath(c, M, y, W - 2 * M, cardH, 22);
      c.fillStyle = 'rgba(11,14,20,.78)';
      c.fill();
      c.strokeStyle = i === 0 ? info.pal.accent : 'rgba(255,255,255,.14)';
      c.lineWidth = i === 0 ? 2 : 1.3;
      c.stroke();

      c.fillStyle = info.pal.accentSoft;
      c.font = `900 58px ${COND}`;
      c.fillText(String(i + 1), M + 28, y + 66);

      c.fillStyle = '#94a3b8';
      c.font = `700 17px ${MONO}`;
      c.fillText(String(n.editoria || 'MERCADOS').toUpperCase(), M + 86, y + 38);

      c.fillStyle = '#f8fafc';
      c.font = `700 ${story ? 36 : 30}px ${SANS}`;
      const ls = quebra(c, n.titulo, W - 2 * M - 114, 3);
      ls.forEach((ln, k) => c.fillText(ln, M + 86, y + 76 + k * (story ? 44 : 38)));
      c.restore();
      y += cardH + 18;
    });

    rodape(c, W, H, M);
    ctx.meta = info;
    return true;
  }

  function mVersus(c, W, H, ctx) {
    const ed = ctx.ed || edicao();
    const qsAll = cot(ed);
    const a = qsAll.find((x) => x.s === '^BVSP');
    const b = qsAll.find((x) => x.s === '^GSPC') || qsAll.find((x) => x.s === 'BRL=X');
    if (!a || !b) return false;
    const M = 68;
    const cenaBR = (a.d1 != null && a.d1 < -0.3) ? 'bolsa-baixa' : 'bolsa-alta';
    const pal = PALETA[(a.d1 != null && a.d1 < -0.3) ? 'baixa' : 'alta'];

    // Split cinema: Brasil à esquerda, EUA à direita
    c.save();
    c.beginPath(); c.rect(0, 0, W / 2, H); c.clip();
    const imL = imgSync(cenaBR);
    if (imL) drawCoverImage(c, imL, 0, 0, W / 2, H, 0.25);
    else { c.fillStyle = '#14110b'; c.fillRect(0, 0, W / 2, H); }
    c.restore();

    c.save();
    c.beginPath(); c.rect(W / 2, 0, W / 2, H); c.clip();
    const imR = imgSync('eua');
    if (imR) drawCoverImage(c, imR, W / 2, 0, W / 2, H, 0.25);
    else { c.fillStyle = '#0c111b'; c.fillRect(W / 2, 0, W / 2, H); }
    c.restore();

    // Vinheta + linha divisória dourada
    const ov = c.createLinearGradient(0, 0, 0, H);
    ov.addColorStop(0, 'rgba(6,8,12,.72)');
    ov.addColorStop(0.35, 'rgba(6,8,12,.22)');
    ov.addColorStop(0.62, 'rgba(6,8,12,.78)');
    ov.addColorStop(1, 'rgba(5,7,10,.96)');
    c.fillStyle = ov;
    c.fillRect(0, 0, W, H);

    c.fillStyle = 'rgba(212,175,105,.55)';
    c.fillRect(W / 2 - 1, H * 0.24, 2, H * 0.62);

    masthead(c, W, M, pal, ed, 'PLACAR · BRASIL × MUNDO');

    const cardY = H - M - 270, cardH = 220, halfW = (W - 2 * M - 24) / 2;
    [[a, M, 'BRASIL'], [b, M + halfW + 24, 'EXTERIOR']].forEach(([q, x, tag]) => {
      c.save();
      roundRectPath(c, x, cardY, halfW, cardH, 22);
      c.fillStyle = 'rgba(11,14,20,.82)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.15)';
      c.lineWidth = 1.4;
      c.stroke();

      const cx = x + halfW / 2;
      c.textAlign = 'center';
      c.fillStyle = '#dfba69';
      c.font = `700 18px ${MONO}`;
      c.fillText(tag, cx, cardY + 38);
      c.fillStyle = '#f8fafc';
      c.font = `800 40px ${COND}`;
      c.fillText(String(q.n).toUpperCase(), cx, cardY + 86);
      c.fillStyle = '#cbd5e1';
      c.font = `600 30px ${MONO}`;
      c.fillText(nf(q.px, q.c), cx, cardY + 132);
      c.fillStyle = q.d1 > 0 ? '#4ade80' : q.d1 < 0 ? '#f87171' : '#94a3b8';
      c.font = `800 42px ${MONO}`;
      c.fillText((q.d1 > 0 ? '▲ ' : q.d1 < 0 ? '▼ ' : '') + pct(q.d1), cx, cardY + 188);
      c.restore();
    });

    rodape(c, W, H, M);
    ctx.meta = { cena: cenaBR, clima: pal === PALETA.baixa ? 'baixa' : 'alta', rotulo: 'Placar Brasil × Mundo' };
    return true;
  }

  function mFechamento(c, W, H, ctx) {
    const dia = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const ts = g(() => S.trades, []).map((t) => ({ t, k: g(() => calc(t), null) }))
      .filter((x) => x.k && x.k.pl != null && String(x.t.dtx || x.t.dt || '').slice(0, 10) === dia);
    if (!ts.length) return false;
    const soma = ts.reduce((s, x) => s + x.k.pl, 0);
    const rs = ts.filter((x) => x.k.r != null).map((x) => x.k.r);
    const somaR = rs.length ? rs.reduce((a, b) => a + b, 0) : null;
    const acerto = ts.filter((x) => x.k.pl > 0).length / ts.length * 100;
    const regras = ts.filter((x) => x.t.rules === 's').length;

    const clima = soma >= 0 ? 'alta' : 'baixa';
    const cena = soma >= 0 ? 'bolsa-alta' : 'bolsa-baixa';
    const pal = PALETA[clima];
    const M = 68;

    fundoCena(c, W, H, cena, pal, { cutStart: 0.34 });
    masthead(c, W, M, pal, { dia }, 'MEU FECHAMENTO PESSOAL');

    const big = ctx.ocultar
      ? (somaR != null ? (somaR > 0 ? '+' : somaR < 0 ? '−' : '') + nf(Math.abs(somaR), 2) + '× RISCO' : (soma >= 0 ? 'DIA POSITIVO' : 'DIA NEGATIVO'))
      : (soma > 0 ? '+' : soma < 0 ? '−' : '') + 'R$ ' + nf(Math.abs(soma), 2);

    const cy = H - M - 260;
    c.save();
    c.textAlign = 'center';
    c.shadowColor = 'rgba(0,0,0,.85)';
    c.shadowBlur = 24;
    c.fillStyle = soma >= 0 ? '#4ade80' : '#f87171';
    c.font = `900 ${big.length > 11 ? 116 : 148}px ${COND}`;
    c.fillText(big, W / 2, cy);
    c.fillStyle = '#e2e8f0';
    c.font = `500 28px ${SANS}`;
    c.fillText(ctx.ocultar ? 'Múltiplo de risco somado no pregão' : (somaR != null ? nf(somaR, 2) + 'R somados no pregão' : 'Resultado líquido do pregão'), W / 2, cy + 46);
    c.restore();

    // 3 KPIs em vidro
    const kpiY = H - M - 150, kpiH = 110;
    roundRectPath(c, M, kpiY, W - 2 * M, kpiH, 20);
    c.fillStyle = 'rgba(11,14,20,.8)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.15)';
    c.lineWidth = 1.4;
    c.stroke();
    const fs = [['TRADES', String(ts.length)], ['ACERTO', nf(acerto, 0) + '%'], ['NAS REGRAS', `${regras}/${ts.length}`]];
    const cw = (W - 2 * M) / 3;
    fs.forEach(([l, v], i) => {
      const cx = M + cw * i + cw / 2;
      c.save();
      c.textAlign = 'center';
      c.fillStyle = '#94a3b8'; c.font = `700 18px ${SANS}`; c.fillText(l, cx, kpiY + 34);
      c.fillStyle = '#f8fafc'; c.font = `700 42px ${MONO}`; c.fillText(v, cx, kpiY + 84);
      c.restore();
    });

    rodape(c, W, H, M, 'diario-trader · fechamento pessoal · não é recomendação de investimento');
    ctx.meta = { cena, clima, rotulo: 'Meu fechamento' };
    return true;
  }

  /* ---------------- modelo 5: Hoje × Passado (Máquina do Tempo) ---------------- */
  function mAnalogia(c, W, H, ctx) {
    const mt = root.__mt1341Cache || ctx?.mt || null;
    const an = mt?.maquina?.hojeVsPassado?.[0];
    if (!an?.d) return false;
    const inds = Array.isArray(mt?.indices) ? mt.indices.slice(0, 5) : [];
    const anoAn = String(an.d).slice(0, 4);
    const anoHj = String(new Date().getFullYear());
    const avgStress = inds.length ? inds.reduce((a, x) => a + (Number(x.valor) || 0), 0) / inds.length : 50;
    const clima = avgStress >= 62 ? 'baixa' : avgStress <= 35 ? 'alta' : 'cautela';
    const cena = clima === 'baixa' ? 'bolsa-baixa' : clima === 'alta' ? 'bolsa-alta' : 'bolsa-cautela';
    const pal = PALETA[clima];
    const M = 64;
    fundoCena(c, W, H, cena, pal, { cutStart: 0.25 });
    masthead(c, W, M, pal, ctx?.ed || edicao(), 'MÁQUINA DO TEMPO · HOJE × PASSADO');

    // Título gigante "2022 × 2026"
    const heroY = Math.round(H * 0.36);
    c.save();
    c.textAlign = 'center';
    c.fillStyle = pal.accentSoft;
    c.font = `700 22px ${MONO}`;
    c.fillText(`SIMILARIDADE HISTÓRICA · ${an.sim}%`, W / 2, heroY - 96);

    const gr = c.createLinearGradient(0, heroY - 76, 0, heroY + 24);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.65, '#f1f5f9');
    gr.addColorStop(1, pal.accentSoft);
    c.fillStyle = gr;
    c.font = `900 118px ${COND}`;
    c.shadowColor = 'rgba(0,0,0,.85)';
    c.shadowBlur = 24;
    c.fillText(`${anoAn} × ${anoHj}`, W / 2, heroY);
    c.shadowBlur = 0;

    c.fillStyle = '#e2e8f0';
    c.font = `600 26px ${SANS}`;
    const sub = `Semana histórica mais parecida com hoje: ${an.d}`;
    quebra(c, sub, W - 2 * M, 2).forEach((ln, i) => c.fillText(ln, W / 2, heroY + 48 + i * 34));
    c.restore();

    // 5 Termômetros atuais em barras compactas
    let boxY = heroY + 132;
    if (inds.length) {
      const boxH = 190;
      roundRectPath(c, M, boxY, W - 2 * M, boxH, 20);
      c.fillStyle = 'rgba(11,14,20,.82)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.14)';
      c.lineWidth = 1.4;
      c.stroke();
      c.save();
      c.fillStyle = pal.accentSoft;
      c.font = `700 18px ${MONO}`;
      c.fillText('LEITURA ATUAL DOS 5 TERMÔMETROS', M + 28, boxY + 34);
      const colW = (W - 2 * M - 56) / inds.length;
      inds.forEach((x, i) => {
        const cx = M + 28 + colW * i + colW / 2;
        const v = Math.max(0, Math.min(100, Number(x.valor) || 0));
        const nm = String(x.categoria || x.titulo || x.id || '').replace(/ ·.*/, '').slice(0, 12).toUpperCase();
        c.textAlign = 'center';
        c.fillStyle = '#94a3b8'; c.font = `700 15px ${SANS}`; c.fillText(nm, cx, boxY + 74);
        c.fillStyle = '#f8fafc'; c.font = `800 34px ${MONO}`; c.fillText(nf(v, 0), cx, boxY + 116);
        const bw = Math.max(40, colW - 26), bx = cx - bw / 2, by = boxY + 134;
        c.fillStyle = 'rgba(255,255,255,.12)';
        roundRectPath(c, bx, by, bw, 8, 4); c.fill();
        c.fillStyle = v >= 70 ? '#f87171' : v >= 45 ? '#fbbf24' : '#4ade80';
        roundRectPath(c, bx, by, Math.max(6, bw * (v / 100)), 8, 4); c.fill();
        c.fillStyle = '#94a3b8'; c.font = `600 14px ${MONO}`; c.fillText(`P${x.percentil ?? '—'}%`, cx, boxY + 166);
      });
      c.restore();
      boxY += boxH + 26;
    }

    // O que veio depois (1 mês / 3 meses)
    const dep = an.depois || {};
    const linhasDep = [
      ['IBOVESPA', dep.ibov?.s4, dep.ibov?.s12],
      ['S&P 500', dep.spx?.s4, dep.spx?.s12],
      ['DÓLAR', dep.brl?.s4, dep.brl?.s12],
      ['OURO', dep.ouro?.s4, dep.ouro?.s12],
    ].filter((r) => Number.isFinite(Number(r[1])) || Number.isFinite(Number(r[2])));
    if (linhasDep.length) {
      const dh = 62 + linhasDep.length * 46 + 18;
      roundRectPath(c, M, boxY, W - 2 * M, dh, 20);
      c.fillStyle = 'rgba(11,14,20,.84)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.14)';
      c.lineWidth = 1.4;
      c.stroke();
      c.save();
      c.fillStyle = pal.accentSoft; c.font = `700 18px ${MONO}`;
      c.fillText('O QUE VEIO DEPOIS NAQUELA SEMANA', M + 28, boxY + 36);
      c.textAlign = 'right'; c.fillStyle = '#94a3b8'; c.font = `700 16px ${MONO}`;
      c.fillText('1 MÊS', W - M - 180, boxY + 36);
      c.fillText('3 MESES', W - M - 28, boxY + 36);
      const fmtR = (v) => Number.isFinite(Number(v)) ? (Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : '') + nf(Math.abs(Number(v)), 1) + '%' : '—';
      linhasDep.forEach(([nm, m1, m3], i) => {
        const ry = boxY + 80 + i * 46;
        c.textAlign = 'left'; c.fillStyle = '#f8fafc'; c.font = `700 22px ${SANS}`;
        c.fillText(nm, M + 28, ry);
        c.textAlign = 'right'; c.font = `700 22px ${MONO}`;
        c.fillStyle = Number(m1) > 0 ? '#4ade80' : Number(m1) < 0 ? '#f87171' : '#94a3b8';
        c.fillText(fmtR(m1), W - M - 180, ry);
        c.fillStyle = Number(m3) > 0 ? '#4ade80' : Number(m3) < 0 ? '#f87171' : '#94a3b8';
        c.fillText(fmtR(m3), W - M - 28, ry);
      });
      c.restore();
    }

    rodape(c, W, H, M, 'diario-trader · máquina do tempo · história não garante retorno futuro');
    ctx.meta = { cena, clima, rotulo: `Hoje × Passado (${anoAn} × ${anoHj})` };
    return true;
  }

  const MODELOS = [['manchete', mManchete], ['numero', mNumero], ['pontos', mPontos], ['versus', mVersus], ['analogia', mAnalogia]];

  /* ---------------- geração síncrona + assíncrona (aguarda WebP) ---------------- */
  const est = { fmt: 'feed', i: 0, ocultar: true, canvas: null, modelo: '', meta: null };

  function buildFila(ed) {
    const lista = noticias(ed);
    const fila = [];
    lista.forEach((n, i) => {
      fila.push(['manchete', { noticia: n, lista, ed }]);
      if (i === 0) {
        if (root.__mt1341Cache?.maquina?.hojeVsPassado?.length) fila.push(['analogia', { ed, mt: root.__mt1341Cache }]);
        fila.push(['numero', { ed }]);
        fila.push(['pontos', { lista, ed }]);
      }
      if (i === 1) fila.push(['versus', { ed }]);
    });
    if (!lista.length) {
      if (root.__mt1341Cache?.maquina?.hojeVsPassado?.length) fila.push(['analogia', { ed, mt: root.__mt1341Cache }]);
      fila.push(['numero', { ed }], ['versus', { ed }]);
    }
    return fila;
  }

  function cenasNecessarias(tipo, ed, idx) {
    if (tipo === 'dia' || tipo === 'analogia') return ['bolsa-alta', 'bolsa-baixa', 'bolsa-cautela'];
    const fila = buildFila(ed);
    const [nome, ctx] = fila[idx % fila.length] || [];
    if (nome === 'versus') return ['bolsa-alta', 'bolsa-baixa', 'eua'];
    if (nome === 'manchete' && ctx?.noticia) return [classificar(ctx.noticia, ed).cena];
    if (nome === 'pontos' && ctx?.lista?.[0]) return [classificar(ctx.lista[0], ed).cena];
    return ['bolsa-alta', 'bolsa-baixa', 'bolsa-cautela', 'eua', 'dolar', 'petroleo', 'minerio', 'cripto'];
  }

  function gerar(tipo) {
    const ed = edicao();
    const [W, H] = FMT[est.fmt] || FMT.feed;
    const cv = d.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); if (!c) return null;
    if (tipo === 'dia') {
      const ctx = { ocultar: est.ocultar };
      if (mFechamento(c, W, H, ctx)) { est.modelo = 'dia'; est.meta = ctx.meta; cv.__folga = 1; return cv; }
      return null;
    }
    if (tipo === 'analogia') {
      const ctx = { ed, mt: root.__mt1341Cache };
      if (mAnalogia(c, W, H, ctx)) { est.modelo = 'analogia'; est.meta = ctx.meta; cv.__folga = 1; return cv; }
      return null;
    }
    const fila = buildFila(ed);
    for (let k = 0; k < fila.length; k++) {
      const [nome, ctx] = fila[(est.i + k) % fila.length];
      c.clearRect(0, 0, W, H);
      try {
        const fn = MODELOS.find((m) => m[0] === nome)?.[1];
        if (fn && fn(c, W, H, ctx)) {
          est.i = (est.i + k) % fila.length;
          est.modelo = nome;
          est.meta = ctx.meta || null;
          cv.__folga = 1;
          return cv;
        }
      } catch (e) { console.warn('[capas v971]', nome, e); }
    }
    return null;
  }

  async function gerarAsync(fmt = 'feed', idx = 0, tipo = null) {
    const prevFmt = est.fmt, prevI = est.i;
    est.fmt = FMT[fmt] ? fmt : 'feed';
    if (typeof idx === 'number') est.i = idx;
    if (tipo === 'analogia' && !root.__mt1341Cache && typeof fetch === 'function') {
      try {
        const r = await fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/extremos', { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(8000) });
        if (r.ok) root.__mt1341Cache = await r.json();
      } catch {}
    }
    const ed = edicao();
    await preload(cenasNecessarias(tipo, ed, est.i));
    const cv = gerar(tipo);
    est.fmt = prevFmt;
    est.i = prevI;
    return cv;
  }

  /* ---------------- visor / estúdio de capas (#c561) ---------------- */
  function aviso(m) { try { toast(m, 3500); } catch {} }

  async function enviarCapaTelegram() {
    if (!est.canvas) return;
    const btn = d.querySelector('#c561 [data-c561="tg"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
    try {
      const dataUrl = est.canvas.toDataURL('image/png');
      const pngBase64 = dataUrl.split(',')[1] || '';
      const ed = edicao();
      const rot = est.meta?.rotulo || 'Jornal do Pregão';
      const man = ed?.manchete?.titulo ? `\n${ed.manchete.titulo}` : '';
      const caption = `🗞️ <b>Jornal do Pregão · ${rot}</b>${man ? `\n${man}` : ''}`.slice(0, 980);
      const r = await fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'capa_jornal',
          somenteFoto: true,
          filename: `capa-${est.modelo || 'jornal'}-${new Date().toISOString().slice(0, 10)}.png`,
          caption,
          pngBase64,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.erro || `HTTP ${r.status}`);
      aviso('Capa enviada para o Telegram.');
    } catch (err) {
      aviso('Falha ao enviar para o Telegram: ' + String(err?.message || err).slice(0, 80));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '✈ Enviar p/ Telegram'; }
    }
  }

  async function abre(tipo) {
    const ed = edicao();
    const isDia = tipo === 'dia';
    const isAn = tipo === 'analogia';
    if (isAn && !root.__mt1341Cache && typeof fetch === 'function') {
      try {
        const r = await fetch('https://diario-trader.lucianosilva43567.workers.dev/v1/extremos', { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(8000) });
        if (r.ok) root.__mt1341Cache = await r.json();
      } catch {}
    }
    await preload(cenasNecessarias(isDia ? 'dia' : isAn ? 'analogia' : null, ed, est.i));
    if (tipo !== 'mesmo') est.canvas = gerar(isDia ? 'dia' : isAn ? 'analogia' : null);
    if (!est.canvas) {
      aviso(isDia ? 'Registre ao menos um trade encerrado hoje para montar a capa do seu fechamento.' : isAn ? 'Aguarde os dados da Máquina do Tempo para montar a capa Hoje × Passado.' : 'Abra o Jornal do Pregão e aguarde a edição e as cotações para gerar a capa.');
      return;
    }
    let el = d.getElementById('c561');
    if (!el) {
      el = d.createElement('div');
      el.id = 'c561';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Capa do Jornal do Pregão');
      d.body.append(el);
    }
    const f = Object.entries(FMT).map(([k, v]) => `<button type="button" data-c561-fmt="${k}" aria-pressed="${k === est.fmt}">${v[2]}</button>`).join('');
    const badge = est.meta?.rotulo ? `<span class="c561-cena">${est.meta.rotulo}</span>` : '';
    el.innerHTML = `<div class="c561-bar"><button type="button" data-c561="x">Voltar</button><button type="button" data-c561="nova">Outra capa</button><button type="button" data-c561="analogia">Hoje × Passado</button><button type="button" data-c561="dia">Fechamento</button></div>
      <div class="c561-opc"><div class="c561-seg" role="group" aria-label="Formato">${f}</div>${badge}${est.modelo === 'dia' ? `<label class="c561-chk"><input type="checkbox" data-c561-ocultar ${est.ocultar ? 'checked' : ''}> Ocultar valores em R$</label>` : ''}</div>
      <div class="c561-img"><img alt="Capa gerada (${est.modelo})" src="${est.canvas.toDataURL('image/png')}"></div>
      <div style="display:flex;gap:8px;width:100%;max-width:460px"><button type="button" class="c561-pri" style="flex:1" data-c561="s">Compartilhar / salvar</button><button type="button" class="c561-pri" style="flex:1;background:rgba(37,99,235,.92)" data-c561="tg">✈ Enviar p/ Telegram</button></div>
      <p class="c561-nota">${est.modelo === 'dia' ? 'Seu fechamento de hoje. Confira antes de compartilhar.' : 'Cena escolhida automaticamente pelo tema e humor do pregão. “Outra capa” alterna entre notícias e modelos.'}</p>`;
    el.hidden = false;
    d.body.classList.add('c561-open');
    (el.querySelector('[data-c561="nova"]') || el).focus({ preventScroll: true });
  }

  function fecha() {
    const el = d.getElementById('c561');
    if (el) el.hidden = true;
    d.body.classList.remove('c561-open');
  }

  async function salva() {
    if (!est.canvas) return;
    const blob = await new Promise((r) => est.canvas.toBlob(r, 'image/png'));
    if (!blob) { aviso('Não consegui gerar a imagem.'); return; }
    const nome = 'capa-jornal-' + (est.modelo || 'dia') + '-' + est.fmt + '-' + new Date().toISOString().slice(0, 10) + '.png';
    try {
      const file = new File([blob], nome, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Jornal do Pregão' });
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await saveFile(nome, blob, 'image/png'); aviso('Imagem salva.'); }
    catch { aviso('Não foi possível salvar. Toque e segure a imagem.'); }
  }

  d.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-c561],[data-c561-fmt],[data-v429-capa],[data-v430-thumb],[data-v429],[data-jr971-capa]');
    if (!t) return;
    if (t.dataset.c561Fmt) { est.fmt = t.dataset.c561Fmt; void abre(est.modelo === 'dia' ? 'dia' : est.modelo === 'analogia' ? 'analogia' : 'mesmo-novo'); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    const a = t.dataset.c561 || t.dataset.v429 || 'nova';
    if (a === 'x') fecha();
    else if (a === 'dia') void abre('dia');
    else if (a === 'analogia') void abre('analogia');
    else if (a === 'tg') void enviarCapaTelegram();
    else if (a === 's') void salva();
    else if (a === 'nova' && d.body.classList.contains('c561-open')) { est.i++; void abre(); }
    else { est.i = 0; void abre(); }
  }, true);

  d.addEventListener('change', (e) => {
    if (e.target.matches?.('[data-c561-ocultar]')) { est.ocultar = e.target.checked; void abre('dia'); }
  });
  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && d.body.classList.contains('c561-open')) fecha();
  });

  // Atualiza miniatura antiga (se presente) apenas em renderizações (sem polling 2.5s)
  let ultimaThumb = '';
  const syncThumb = async () => {
    const img = d.querySelector('[data-v430-thumb] img');
    const ed = edicao();
    if (!img || !ed?.manchete) return;
    const k = String(ed.manchete.titulo || '') + '|' + String(ed.clima_capa || '');
    if (k === ultimaThumb && img.dataset.c561 === 'v971') return;
    ultimaThumb = k;
    const cv = await gerarAsync('feed', 0);
    if (cv && img.isConnected) { img.src = cv.toDataURL('image/jpeg', 0.86); img.dataset.c561 = 'v971'; }
  };
  root.addEventListener('diario:render', () => { void syncThumb(); });

  const arte = (n, w = 1200, h = 520) => {
    const info = classificar(n);
    const cv = d.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'); if (!c) return null;
    fundoCena(c, w, h, info.cena, info.pal, { cutStart: 0.35 });
    return cv;
  };

  root.DiarioCapas561 = {
    cenas: CENAS,
    classificar,
    preload,
    arte,
    gerar: (fmt = 'feed', i = 0, tipo) => {
      const f = est.fmt, j = est.i;
      est.fmt = FMT[fmt] ? fmt : 'feed';
      est.i = i;
      const cv = gerar(tipo);
      est.fmt = f; est.i = j;
      return cv;
    },
    gerarAsync,
    tema,
    abre,
  };
})(window, document);
;
/* === jornal-v561.js === */
/* v971 — Jornal do Pregão Híbrido:
 * - Manchete principal ganha capa cinematográfica inteligente (WebP real por tema + clima do pregão)
 *   com botão 1-toque para o estúdio de capas compartilháveis (4:5, 1:1, 9:16).
 * - Matérias secundárias ("Mais do dia") ficam limpas (sem banners repetitivos), com selos escaneáveis
 *   de direção (Alta/Baixa/Misto), ativos afetados e destaque automático "★ Na sua carteira".
 * - Novo bloco "Radar da Mesa (30s)" com leitura objetiva de WIN, WDO e DI logo após a manchete.
 */
(function (w, d) {
  'use strict';
  if (w.DiarioJornal561) return;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const nf = (v, dec = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });

  function getMeusAtivos() {
    const set = new Set();
    try {
      const lista = w.DiarioInteligenciaEtapa1?.meusAtivos?.() || [];
      for (const t of lista) if (t) set.add(String(t).toUpperCase().trim());
    } catch {}
    try {
      const cart = (typeof S !== 'undefined' && S?.carteira) || w.S?.carteira || [];
      for (const p of Array.isArray(cart) ? cart : []) {
        const tk = String(p?.tk || p?.ativo || p?.ticker || '').toUpperCase().trim();
        if (tk) set.add(tk);
      }
    } catch {}
    try {
      const pf = (typeof PF !== 'undefined' && PF?.pos) || w.PF?.pos || [];
      for (const p of Array.isArray(pf) ? pf : []) {
        const tk = String(p?.tk || p?.ativo || '').toUpperCase().trim();
        if (tk) set.add(tk);
      }
    } catch {}
    return set;
  }

  function formatRef(q, fallbackLabel) {
    if (!q || !isFinite(+q.px)) return { px: '', d1: null, nota: fallbackLabel };
    const dec = q.px > 1000 ? 0 : q.px < 10 ? 4 : 2;
    const d1 = isFinite(+q.d1) ? +q.d1 : null;
    const ses = q.dia_referencia ? `Sessão ${String(q.dia_referencia).split('-').reverse().slice(0, 2).join('/')}` : 'Última referência da edição';
    return {
      px: nf(q.px, dec),
      d1,
      nota: `${q.n || fallbackLabel} em ${nf(q.px, dec)}${d1 != null ? ` (${d1 > 0 ? '+' : ''}${nf(d1, 2)}%)` : ''} · ${ses}.`,
    };
  }

  function buildRadarHtml(ed) {
    const cots = ed?.snapshot?.cotacoes || ed?.cotacoes || [];
    const findQ = (re) => cots.find((q) => re.test(String(q?.k || '') + ' ' + String(q?.n || '')));
    const qWin = findQ(/\b(win|ibov)\b|ibovespa/i);
    const qWdo = findQ(/\b(wdo|dolar|usd)\b|d[oó]lar/i);
    const qDi = findQ(/\bdi\d|di\s*jan|juros/i);

    const rm = ed?.radar_mesa || null;
    const refWin = formatRef(qWin, 'Acompanhe abertura do Índice e curva externa.');
    const refWdo = formatRef(qWdo, 'Acompanhe fluxo cambial, DXY e Treasuries.');
    const refDi = formatRef(qDi, 'Acompanhe juros futuros, fiscal e agenda macro.');

    const items = [
      { k: 'WIN', nome: 'Índice', ref: refWin, txt: rm?.win || refWin.nota },
      { k: 'WDO', nome: 'Dólar',  ref: refWdo, txt: rm?.wdo || refWdo.nota },
      { k: 'DI',  nome: 'Juros',  ref: refDi,  txt: rm?.di  || refDi.nota },
    ];
    if (!rm && !qWin && !qWdo && !qDi) return '';

    return `<section class="jr971-radar" aria-label="Radar da Mesa">
      <div class="jr971-rh"><b>Radar da Mesa · 30s</b><span>${rm ? 'Leitura da edição' : 'Referências da edição'}</span></div>
      <div class="jr971-rgrid">${items.map((it) => {
        const d1 = it.ref.d1;
        const cls = d1 == null ? 'neu' : d1 > 0 ? 'up' : d1 < 0 ? 'dn' : 'neu';
        const varTxt = d1 != null ? `${d1 > 0 ? '▲ +' : d1 < 0 ? '▼ ' : ''}${nf(d1, 2)}%` : '';
        return `<div class="jr971-rc"><div class="jr971-rt"><span class="jr971-rk">${it.k}</span><small>${it.nome}</small>${varTxt ? `<i class="${cls}">${varTxt}</i>` : ''}</div><p>${esc(it.txt)}</p></div>`;
      }).join('')}</div>
    </section>`;
  }

  function buildMetaHtml(n, meus, omitDir) {
    const dir = omitDir ? '' : String(n?.impacto?.direcao || '').toLowerCase();
    const ativos = (Array.isArray(n?.impacto?.ativos) ? n.impacto.ativos : []).slice(0, 4);
    const hits = [];
    if (meus.size) {
      for (const a of ativos) {
        const up = String(a).toUpperCase().trim();
        if (meus.has(up) && !hits.includes(up)) hits.push(up);
      }
      if (!hits.length) {
        const txt = String(n?.titulo || '') + ' ' + String(n?.linha_fina || '');
        for (const tk of meus) {
          if (/^[A-Z]{4}\d{1,2}$/.test(tk) && new RegExp('\\b' + tk + '\\b').test(txt)) {
            hits.push(tk);
            if (hits.length >= 2) break;
          }
        }
      }
    }
    if (!dir && !ativos.length && !hits.length) return '';
    const dirTag = dir === 'alta' ? '<span class="jr971-dir up">▲ Alta</span>'
      : dir === 'baixa' ? '<span class="jr971-dir dn">▼ Baixa</span>'
      : dir === 'misto' ? '<span class="jr971-dir neu">◆ Misto</span>' : '';
    const cartTag = hits.length ? `<span class="jr971-cart">★ ${esc(hits.join(' · '))} · Carteira</span>` : '';
    const pills = ativos.filter((a) => !hits.includes(String(a).toUpperCase().trim())).slice(0, 3)
      .map((a) => `<span class="jr971-tk">${esc(a)}</span>`).join('');
    return `<div class="jr971-meta">${cartTag}${dirTag}${pills}</div>`;
  }

  let running = false;
  function aplica() {
    if (running) return;
    const box = d.getElementById('jrbox');
    if (!box) return;
    let ed = null;
    try { ed = (typeof jrVer === 'function' ? jrVer() : null) || (typeof JRN !== 'undefined' ? JRN.v : null); } catch { ed = null; }
    if (!ed || !ed.manchete) return;

    running = true;
    obs.disconnect();
    try {
      const meus = getMeusAtivos();
      const capas = w.DiarioCapas561;

      box.querySelectorAll('.jrart').forEach((art) => {
        const id = (art.id || '').replace('jra-', '');
        const isManchete = id === 'm' || art.classList.contains('jrman');
        const n = isManchete ? ed.manchete : (ed.materias || [])[+id];
        if (!n || !n.titulo) return;

        // Remove banners 3D legados (.jr561-arte) de TODAS as matérias
        art.querySelector(':scope > .jr561-arte')?.remove();

        if (isManchete) {
          const info = capas?.classificar ? capas.classificar(n, ed) : { cena: 'bolsa-cautela', clima: 'cautela', url: 'assets/capas/bolsa-cautela.webp', rotulo: 'Edição do dia' };
          const hKey = `${n.titulo}|${info.cena}|${info.clima}`;
          let hero = art.querySelector(':scope > .jr971-hero');
          if (!hero || hero.dataset.k !== hKey) {
            if (!hero) {
              hero = d.createElement('figure');
              hero.className = 'jr971-hero';
              art.prepend(hero);
            }
            hero.dataset.k = hKey;
            hero.dataset.clima = info.clima;
            const moodLbl = info.clima === 'baixa' ? '▼ Pressão vendedora' : info.clima === 'alta' ? '▲ Ritmo comprador' : '◆ Mercado em cautela';
            const ico = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
            hero.innerHTML = `<img src="${esc(info.url)}" alt="${esc(info.rotulo)}" loading="eager" decoding="async">` +
              `<div class="jr971-hshade" aria-hidden="true"></div>` +
              `<div class="jr971-htop"><span class="jr971-mood ${esc(info.clima)}">${moodLbl}</span><button type="button" class="jr971-cbtn" data-jr971-capa="1" aria-label="Abrir estúdio de capas do Jornal">${ico}<span>Capa</span></button></div>` +
              `<div class="jr971-hbot"><span class="jr971-hscene">${esc(info.rotulo)}</span></div>`;
          }
          // Também aplica selo de carteira + ativos na manchete (sem duplicar direção, já no selo da capa)
          const mHtml = buildMetaHtml(n, meus, true);
          let meta = art.querySelector(':scope > .jr971-meta-wrap');
          if (mHtml) {
            if (!meta || meta.dataset.k !== mHtml) {
              const chap = art.querySelector(':scope > .jrchap');
              if (!meta) { meta = d.createElement('div'); meta.className = 'jr971-meta-wrap'; (chap || hero).after(meta); }
              meta.dataset.k = mHtml;
              meta.innerHTML = mHtml;
            }
          } else if (meta) meta.remove();
        } else {
          // Matéria secundária (Híbrido): ZERO imagem repetitiva, só selos limpos e escaneáveis
          art.querySelector(':scope > .jr971-hero')?.remove();
          const mHtml = buildMetaHtml(n, meus, false);
          let meta = art.querySelector(':scope > .jr971-meta-wrap');
          if (mHtml) {
            if (!meta || meta.dataset.k !== mHtml) {
              const chap = art.querySelector(':scope > .jrchap');
              if (!meta) { meta = d.createElement('div'); meta.className = 'jr971-meta-wrap'; if (chap) chap.after(meta); else art.prepend(meta); }
              meta.dataset.k = mHtml;
              meta.innerHTML = mHtml;
            }
          } else if (meta) meta.remove();
        }
      });

      // Bloco "Radar da Mesa (30s)" logo após a manchete principal
      const manEl = box.querySelector('#jra-m, .jrart.jrman');
      if (manEl) {
        const rHtml = buildRadarHtml(ed);
        let radar = box.querySelector(':scope > .jr971-radar-wrap');
        if (rHtml) {
          if (!radar || radar.dataset.k !== rHtml) {
            if (!radar) { radar = d.createElement('div'); radar.className = 'jr971-radar-wrap'; manEl.after(radar); }
            radar.dataset.k = rHtml;
            radar.innerHTML = rHtml;
          } else if (manEl.nextElementSibling !== radar) {
            manEl.after(radar);
          }
        } else if (radar) radar.remove();
      }

      const cab = box.querySelector('.jrcab');
      if (cab && !cab.querySelector('.jr561-exp')) {
        const exp = d.createElement('div');
        exp.className = 'jr561-exp';
        exp.textContent = 'Diário Trader · edição do dia · não é recomendação de investimento';
        cab.append(exp);
      }
    } finally {
      running = false;
      obs.observe(d.documentElement, { childList: true, subtree: true });
    }
  }

  let t = 0;
  const sched = () => {
    if (running || t || !d.getElementById('jrbox')) return;
    t = setTimeout(() => { t = 0; aplica(); }, 80);
  };
  const obs = new MutationObserver(sched);
  obs.observe(d.documentElement, { childList: true, subtree: true });
  w.addEventListener('diario:render', aplica);
  if (w.TraderUI?.onRender) w.TraderUI.onRender('jornal-v971', { after: aplica });
  if (d.readyState !== 'loading') aplica();
  else d.addEventListener('DOMContentLoaded', aplica, { once: true });

  w.DiarioJornal561 = { aplica };
})(window, document);
;
/* === src/shared/placar-jornal-v1816.js === */
/* v1816 — Placar do Jornal do Pregão: o que o Jornal disse sobre WIN e WDO × o que o mercado fez.
 * Regras só por código (sem IA), usadas pela tela (Mercado › Notícias › Jornal) e pelo Worker diario-noticias
 * (que só guarda as velas). Mudou uma regra, suba REGRAS_VERSAO: conferência já gravada não é refeita.
 *
 * O que vale como previsão: o plano do Jornal do Pregão (viés, gatilho de alta, gatilho de baixa e níveis pelo
 * pivô clássico R2, R1, P, S1, S2). O Bom Dia não entra: ele só descreve o que move o mercado, sem viés nem nível.
 * Para qual pregão: edição da manhã (e a do meio do dia) vale para o próprio dia; edição da tarde/noite e a do
 * fim de semana valem para o pregão seguinte. Só conta a previsão registrada antes das 09:00 (Brasília) do pregão;
 * o registro é o horário em que a edição foi fechada no servidor (campo "gerado"), e, sem ele, quando o aparelho a viu.
 * Com várias previsões válidas para o mesmo pregão, vale a última antes das 09:00.
 *
 * Conferência com a vela diária do contrato (abertura, máxima, mínima e fechamento):
 * - viés "Alta" acerta se fechamento > abertura; "Baixa", se fechamento < abertura;
 * - viés "Neutro" acerta se o dia andou no máximo FAIXA_NEUTRO_PCT (0,25%) entre abertura e fechamento;
 * - gatilho: o nível sai do texto (R1, S1, pivô... ou um número perto do pivô). Alta é acionada se a máxima passou
 *   do nível; baixa, se a mínima passou. A entrada é o nível (ou a abertura, se o dia já abriu além dele). "A favor"
 *   vai da entrada até a máxima (alta) ou a mínima (baixa) do dia; com vela diária não se sabe a ordem dos movimentos;
 * - níveis: R1 tocado se a máxima chegou nele; S1, se a mínima chegou.
 * Dia sem vela fica "sem conferência" e não conta. Estatística: amostra e período sempre; com menos de AMOSTRA_MIN
 * pregões a tela avisa que a amostra é pequena; "acima do acaso" só com t ≥ 2 contra 50% (só viés de alta ou baixa).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.DiarioPlacarJornal) root.DiarioPlacarJornal = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const REGRAS_VERSAO = 1816;
  const FAIXA_NEUTRO_PCT = 0.25;
  const AMOSTRA_MIN = 20;
  const T_MIN = 2;
  const ABERTURA_MIN = 9 * 60; // 09:00 de Brasília
  const ATIVOS = Object.freeze(['win', 'wdo']);
  const NOME = Object.freeze({ win: 'WIN', wdo: 'WDO' });
  const CASAS = Object.freeze({ win: 0, wdo: 1 });
  const NIVEIS = Object.freeze(['R2', 'R1', 'P', 'S1', 'S2']);
  const EDICOES_MESMO_DIA = Object.freeze(['manha', 'meio']);
  const EDICOES_DIA_SEGUINTE = Object.freeze(['tarde', 'noite', 'fds']);

  const fin = (x) => typeof x === 'number' && Number.isFinite(x);
  const num = (x) => { const n = typeof x === 'string' && x.trim() === '' ? NaN : Number(x); return Number.isFinite(n) ? n : null; };
  const txt = (s, n = 200) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

  /** Data (AAAA-MM-DD), minuto do dia e dia da semana em Brasília. */
  function brasilia(ms) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { dia: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, w: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
  }
  const somaDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  /** Pregão da B3? Usa o calendário do app (DiarioSessoes, com feriados de 2026 e 2027); fora dele, segunda a sexta. */
  function ehPregao(dia) {
    if (!DIA_RE.test(String(dia || ''))) return false;
    try { const S = w && w.DiarioSessoes; if (S && typeof S.tradingDay === 'function') { const r = S.tradingDay('B3', dia); if (r === true || r === false) return r; } } catch (_) { /* segue sem calendário */ }
    const d = new Date(dia + 'T12:00:00Z').getUTCDay();
    return d !== 0 && d !== 6;
  }
  function proximoPregao(dia, eh = ehPregao) { for (let i = 1; i <= 14; i++) { const d = somaDias(dia, i); if (eh(d)) return d; } return null; }
  /** Horário (ms) da abertura que vale para o placar: 09:00 de Brasília (UTC−3, sem horário de verão desde 2019). */
  const abertura = (dia) => Date.parse(dia + 'T09:00:00-03:00');

  /** Pregão a que a edição se refere. */
  function alvoDaEdicao(dia, edicao, eh = ehPregao) {
    if (!DIA_RE.test(String(dia || ''))) return null;
    const ed = String(edicao || '').toLowerCase();
    if (EDICOES_MESMO_DIA.includes(ed)) return eh(dia) ? dia : proximoPregao(dia, eh);
    if (EDICOES_DIA_SEGUINTE.includes(ed)) return proximoPregao(dia, eh);
    return null;
  }

  const vies = (v) => (/^alta/i.test(String(v || '')) ? 'alta' : /^baixa/i.test(String(v || '')) ? 'baixa' : /^(neutr|lateral)/i.test(String(v || '')) ? 'neutro' : null);
  function niveisLimpos(n) {
    if (!n || typeof n !== 'object') return null;
    const o = {};
    for (const k of NIVEIS) { const v = num(n[k]); if (!(v > 0)) return null; o[k] = v; }
    if (!(o.R2 >= o.R1 && o.R1 >= o.P && o.P >= o.S1 && o.S1 >= o.S2)) return null;
    return o;
  }
  /** Número escrito em português ("129.850", "5.512,5", "129850"). */
  function numeroBr(s) {
    const t = String(s || '').trim();
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
    if (/^\d+,\d+$/.test(t)) return Number(t.replace(',', '.'));
    if (/^\d+(\.\d{1,2})?$/.test(t)) return Number(t);
    return null;
  }
  /** Nível de preço citado num gatilho: o PRIMEIRO que aparece no texto ("perda do pivô leva ao S1" → pivô), seja o nome
   * do nível (R1, S1, pivô...) ou um número a até 6% do pivô. Sem os níveis do dia não há como conferir: null. */
  function nivelDoGatilho(texto, niveis) {
    const s = String(texto || '');
    if (!niveis || !s.trim() || s.trim() === '–') return null;
    const achados = [];
    for (const m of s.matchAll(/\b(R2|R1|S1|S2)\b/gi)) achados.push({ i: m.index, nivel: niveis[m[1].toUpperCase()], de: m[1].toUpperCase() });
    // "P" só sozinho (não o do S&P); "pivô" com ou sem acento.
    for (const m of s.matchAll(/(^|[^\p{L}\d&])([Pp]iv[oô]|P)(?![\p{L}\d&])/gu)) achados.push({ i: m.index + m[1].length, nivel: niveis.P, de: 'pivô' });
    for (const m of s.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+|\d{3,}(?:\.\d{1,2})?/g)) {
      const v = numeroBr(m[0]);
      if (v > 0 && Math.abs(v / niveis.P - 1) <= 0.06) achados.push({ i: m.index, nivel: v, de: 'número' });
    }
    if (!achados.length) return null;
    achados.sort((a, b) => a.i - b.i);
    return { nivel: achados[0].nivel, de: achados[0].de };
  }

  /** Previsão normalizada a partir do JSON do Jornal do Pregão (função "mesa"). null se não houver nada conferível. */
  function normalizarPrevisao(m, vistoEm = Date.now(), eh = ehPregao) {
    if (!m || typeof m !== 'object') return null;
    const ch = /^jornal:(\d{4}-\d{2}-\d{2}):([a-z]+)$/.exec(String(m.chave || ''));
    const dia = ch ? ch[1] : String(m.dia || ''), edicao = ch ? ch[2] : String(m.edicao || '');
    const alvo = alvoDaEdicao(dia, edicao, eh);
    if (!alvo) return null;
    const g = Date.parse(m.gerado || ''), visto = fin(vistoEm) ? vistoEm : Date.now();
    const registro = fin(g) ? g : visto;
    const p = { k: `jornal:${dia}:${edicao}|${fin(g) ? new Date(g).toISOString() : 'v' + visto}`, dia, edicao, alvo, registro, registro_fonte: fin(g) ? 'servidor' : 'aparelho', visto, regras: REGRAS_VERSAO };
    let algum = false;
    for (const a of ATIVOS) {
      const pl = (m.plano && m.plano[a]) || {}, nv = niveisLimpos(m.niveis && m.niveis[a]);
      const ga = txt(pl.gatilho_alta, 200), gb = txt(pl.gatilho_baixa, 200), vi = vies(pl.vies);
      const x = { vies: vi, niveis: nv, gatilho_alta: ga && ga !== '–' ? ga : '', gatilho_baixa: gb && gb !== '–' ? gb : '' };
      x.nivel_alta = nivelDoGatilho(x.gatilho_alta, nv);
      x.nivel_baixa = nivelDoGatilho(x.gatilho_baixa, nv);
      if (vi || nv || x.nivel_alta || x.nivel_baixa) algum = true;
      p[a] = x;
    }
    return algum ? p : null;
  }
  /** Vale para o placar? (registrada antes das 09:00 do pregão-alvo) */
  const valida = (p) => !!p && fin(p.registro) && !!p.alvo && p.registro < abertura(p.alvo);

  /** A previsão que conta para o pregão: a última válida antes das 09:00. */
  function escolherPrevisao(previsoes, alvo) {
    let melhor = null;
    for (const p of Array.isArray(previsoes) ? previsoes : []) if (p && p.alvo === alvo && valida(p) && (!melhor || p.registro > melhor.registro)) melhor = p;
    return melhor;
  }

  /** Vela diária coerente: abertura, máxima, mínima e fechamento positivos, com a máxima e a mínima por fora. */
  function velaValida(v) {
    if (!v || typeof v !== 'object') return false;
    const o = num(v.o), h = num(v.h), l = num(v.l), c = num(v.c);
    return o > 0 && h > 0 && l > 0 && c > 0 && h >= l && h >= o && h >= c && l <= o && l <= c && DIA_RE.test(String(v.d || ''));
  }

  const r2 = (x) => Math.round(x * 100) / 100;
  function gatilho(lado, nv, v) {
    if (!nv || !(nv.nivel > 0)) return null;
    const L = nv.nivel;
    if (lado === 'alta') {
      const acionado = v.h > L, entrada = v.o > L ? v.o : L;
      return { lado, nivel: L, de: nv.de, acionado, entrada: acionado ? entrada : null, favor: acionado ? r2(v.h - entrada) : null, fech: acionado ? r2(v.c - entrada) : null };
    }
    const acionado = v.l < L, entrada = v.o < L ? v.o : L;
    return { lado, nivel: L, de: nv.de, acionado, entrada: acionado ? entrada : null, favor: acionado ? r2(entrada - v.l) : null, fech: acionado ? r2(entrada - v.c) : null };
  }

  /** Confere um ativo de uma previsão com a vela do pregão. Sem vela coerente: null (não conta). */
  function conferirAtivo(p, a, v) {
    if (!p || !p[a] || !velaValida(v) || v.d !== p.alvo) return null;
    const x = p[a], varPct = r2((v.c / v.o - 1) * 100);
    const r = { alvo: p.alvo, a, k: p.k, edicao: p.edicao, regras: REGRAS_VERSAO, vela: { o: v.o, h: v.h, l: v.l, c: v.c }, var_pct: varPct };
    if (x.vies) r.vies = { dito: x.vies, acertou: x.vies === 'alta' ? v.c > v.o : x.vies === 'baixa' ? v.c < v.o : Math.abs(varPct) <= FAIXA_NEUTRO_PCT };
    r.gat_alta = gatilho('alta', x.nivel_alta, v);
    r.gat_baixa = gatilho('baixa', x.nivel_baixa, v);
    if (x.niveis) r.niveis = { R1: x.niveis.R1, S1: x.niveis.S1, R2: x.niveis.R2, S2: x.niveis.S2, r1: v.h >= x.niveis.R1, s1: v.l <= x.niveis.S1, r2: v.h >= x.niveis.R2, s2: v.l <= x.niveis.S2 };
    if (!r.vies && !r.gat_alta && !r.gat_baixa && !r.niveis) return null;
    return r;
  }

  /** Conferências novas: pregões com vela e previsão válida que ainda não têm resultado gravado. O gravado não é refeito. */
  function conferirNovos(previsoes, velas, feitas) {
    const ja = new Set((Array.isArray(feitas) ? feitas : []).map((f) => f.alvo + '|' + f.a));
    const novas = [];
    for (const v of Array.isArray(velas) ? velas : []) {
      const a = String(v && v.a || '').toLowerCase();
      if (!ATIVOS.includes(a) || ja.has(v.d + '|' + a) || !velaValida(v)) continue;
      const p = escolherPrevisao(previsoes, v.d);
      const r = p ? conferirAtivo(p, a, v) : null;
      if (r) { novas.push(r); ja.add(v.d + '|' + a); }
    }
    return novas.sort((x, y) => x.alvo.localeCompare(y.alvo) || x.a.localeCompare(y.a));
  }

  /** t contra o acaso (50%): (acertos − n/2) / √(n/4). */
  const tAcaso = (k, n) => (n > 0 ? (k - n / 2) / Math.sqrt(n / 4) : null);
  const pct = (k, n) => (n > 0 ? Math.round((k / n) * 1000) / 10 : null);
  function rotulo(k, n) {
    const t = tAcaso(k, n), tt = t == null ? '' : 't = ' + t.toFixed(2).replace('.', ',');
    if (!n) return { nivel: 'vazio', texto: 'Ainda sem pregão conferido.' };
    if (n < AMOSTRA_MIN) return { nivel: 'pequena', texto: `Amostra pequena (${n} de ${AMOSTRA_MIN} pregões necessários): ainda não dá para separar do acaso (${tt}).` };
    if (t >= T_MIN) return { nivel: 'acima', texto: `Acima do acaso: ${tt} contra 50%, em ${n} pregões.` };
    if (t <= -T_MIN) return { nivel: 'abaixo', texto: `Abaixo do acaso: ${tt} contra 50%, em ${n} pregões (o contrário do viés acertou mais).` };
    return { nivel: 'acaso', texto: `Não dá para separar do acaso: ${tt} contra 50%, em ${n} pregões.` };
  }

  /** Placar de um ativo nas conferências gravadas (opcional: só de `de` a `ate`). Só entra a conferência feita com as
   * regras de agora: mudou REGRAS_VERSAO, o placar recomeça (o dia já conferido não é conferido de novo). */
  function placar(conferencias, a, { de = '', ate = '', regras = REGRAS_VERSAO } = {}) {
    const L = (Array.isArray(conferencias) ? conferencias : []).filter((r) => r && r.a === a && (r.regras == null || r.regras === regras) && (!de || r.alvo >= de) && (!ate || r.alvo <= ate));
    const dir = L.filter((r) => r.vies && r.vies.dito !== 'neutro'), neu = L.filter((r) => r.vies && r.vies.dito === 'neutro');
    const kDir = dir.filter((r) => r.vies.acertou).length, kNeu = neu.filter((r) => r.vies.acertou).length;
    const gats = (lado) => {
      const G = L.map((r) => r['gat_' + lado]).filter(Boolean), A = G.filter((g) => g.acionado);
      const media = A.length ? r2(A.reduce((s, g) => s + g.favor, 0) / A.length) : null;
      return { n: G.length, acionados: A.length, favor_medio: media, fechou_a_favor: A.filter((g) => g.fech > 0).length };
    };
    const N = L.filter((r) => r.niveis);
    const datas = L.map((r) => r.alvo).sort();
    return {
      a, nome: NOME[a], pregoes: L.length, de: datas[0] || null, ate: datas[datas.length - 1] || null,
      vies: { n: dir.length, acertos: kDir, pct: pct(kDir, dir.length), t: tAcaso(kDir, dir.length), rotulo: rotulo(kDir, dir.length) },
      neutro: { n: neu.length, acertos: kNeu, faixa_pct: FAIXA_NEUTRO_PCT },
      gatilho_alta: gats('alta'), gatilho_baixa: gats('baixa'),
      niveis: { n: N.length, r1: N.filter((r) => r.niveis.r1).length, s1: N.filter((r) => r.niveis.s1).length, nenhum: N.filter((r) => !r.niveis.r1 && !r.niveis.s1).length },
    };
  }

  /** Últimos `n` pregões até `hoje` (inclusive), do mais novo ao mais velho. */
  function ultimosPregoes(hoje, n = 5, eh = ehPregao) {
    const L = []; let d = hoje;
    for (let i = 0; i < 30 && L.length < n; i++) { if (eh(d)) L.push(d); d = somaDias(d, -1); }
    return L;
  }
  /** Linha da semana: para cada pregão e ativo, o que foi dito e o que aconteceu (ou por que não há conferência). */
  function semana(previsoes, conferencias, velas, agoraMs = Date.now(), eh = ehPregao) {
    const b = brasilia(agoraMs), dias = ultimosPregoes(b.dia, 5, eh);
    const temVela = new Set((Array.isArray(velas) ? velas : []).filter(velaValida).map((v) => v.d + '|' + String(v.a).toLowerCase()));
    return dias.map((d) => ({
      dia: d,
      ativos: ATIVOS.map((a) => {
        const c = (conferencias || []).find((r) => r.alvo === d && r.a === a);
        if (c) return { a, estado: 'conferido', c };
        const p = escolherPrevisao(previsoes, d);
        const tarde = (Array.isArray(previsoes) ? previsoes : []).some((x) => x && x.alvo === d && !valida(x));
        if (!p) return { a, estado: tarde ? 'depois_das_9' : 'sem_previsao' };
        if (d === b.dia && !temVela.has(d + '|' + a)) return { a, estado: 'aguardando', p: p[a] };
        return { a, estado: 'sem_vela', p: p[a] };
      }),
    }));
  }

  /** Linha só com números para o Telegram (ou qualquer resumo): "WIN: viés 6 de 10 (60%) · WDO: ...". */
  function linhaNumeros(conferencias, de, ate) {
    return ATIVOS.map((a) => { const p = placar(conferencias, a, { de, ate }); return `${NOME[a]}: viés ${p.vies.acertos} de ${p.vies.n}${p.vies.n ? ' (' + String(p.vies.pct).replace('.', ',') + '%)' : ''}`; }).join(' · ');
  }

  return Object.freeze({
    VERSION: 'v1816', REGRAS_VERSAO, FAIXA_NEUTRO_PCT, AMOSTRA_MIN, T_MIN, ABERTURA_MIN, ATIVOS, NOME, CASAS,
    brasilia, somaDias, ehPregao, proximoPregao, abertura, alvoDaEdicao, vies, niveisLimpos, numeroBr, nivelDoGatilho,
    normalizarPrevisao, valida, escolherPrevisao, velaValida, conferirAtivo, conferirNovos, tAcaso, rotulo, placar,
    ultimosPregoes, semana, linhaNumeros,
  });
});
;
/* === src/intelligence/placar-jornal-ui-v1816.js === */
/* v1816 — Placar do Jornal do Pregão na tela do Jornal (Mercado › Notícias › Jornal), logo abaixo do Plano do pregão.
 * Regras em src/shared/placar-jornal-v1816.js (DiarioPlacarJornal). Aqui: guardar no aparelho cada previsão que o
 * Jornal mostrou (uma vez por edição) e cada conferência (uma vez por pregão e contrato, nunca refeita), ler as velas
 * gravadas pelo Worker (/v1/placar-jornal, no máximo a cada 30 min, pelo DiarioNuvem) e desenhar o bloco.
 * O plano vem da função "mesa" que o Jornal já chama: nenhum pedido novo ao Supabase, nada no KV.
 * O dado é o mesmo para todo mundo (edição pública), então a memória é do aparelho, não da conta. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.DiarioPlacarJornalUI) root.DiarioPlacarJornalUI = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';
  const VERSAO = 1816;
  const LS = 'diario-placar-jornal-v1816';
  const ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/placar-jornal';
  const MAX_PREV = 60, MAX_CONF = 600, LER_CADA = 30 * 60000;
  const PJ = () => w.DiarioPlacarJornal || (typeof require === 'function' ? require('../shared/placar-jornal-v1816.js') : null);
  const st = { d: null, velas: [], lidoEm: 0, busy: false, err: '', gravou: true, fonte: '' };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (v, c) => (typeof v === 'number' && isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '–');
  const sinal = (v, c) => (typeof v === 'number' && isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), c) : '–');
  const dm = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? m[3] + '/' + m[2] : '–'; };
  const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const diaSem = (d) => DIAS[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + dm(d);
  const VIES = { alta: 'Alta', baixa: 'Baixa', neutro: 'Neutro' };

  function ler() {
    if (st.d) return st.d;
    let d = null;
    try { d = JSON.parse(w.localStorage?.getItem(LS) || 'null'); } catch (_) { d = null; }
    st.d = d && Array.isArray(d.prev) && Array.isArray(d.conf) ? d : { v: VERSAO, prev: [], conf: [] };
    return st.d;
  }
  function gravar() {
    const d = ler();
    // A previsão já conferida nos dois contratos (ou com mais de 20 dias) pode sair: a conferência guarda o que foi dito.
    if (d.prev.length > MAX_PREV) {
      const feitos = new Set(d.conf.map((r) => r.alvo + '|' + r.a));
      const limite = PJ().somaDias(PJ().brasilia(Date.now()).dia, -20);
      d.prev = d.prev.filter((p) => !(p.alvo < limite || PJ().ATIVOS.every((a) => feitos.has(p.alvo + '|' + a)))).slice(-MAX_PREV);
    }
    if (d.conf.length > MAX_CONF) d.conf = d.conf.slice(-MAX_CONF);
    st.gravou = false;
    try { if (w.localStorage) { w.localStorage.setItem(LS, JSON.stringify(d)); st.gravou = true; } } catch (_) { st.gravou = false; }
    return st.gravou;
  }

  /** Guarda a previsão de uma edição do Jornal do Pregão (JSON da função "mesa"). Uma vez por edição e horário. */
  function registrar(m, vistoEm = Date.now()) {
    const P = PJ(); if (!P || !m) return null;
    const p = P.normalizarPrevisao(m, vistoEm);
    if (!p) return null;
    const d = ler();
    const base = p.k.split('|')[0];
    // Mesma edição já guardada com o horário do servidor: não regrava (nem quando o aparelho a vê de novo).
    if (d.prev.some((x) => x.k === p.k || (p.registro_fonte === 'aparelho' && x.k.split('|')[0] === base))) return null;
    d.prev.push(p);
    gravar();
    conferir();
    return p;
  }

  /** Confere o que ainda não foi conferido. O resultado gravado não muda depois. */
  function conferir() {
    const P = PJ(); if (!P) return [];
    const d = ler();
    const novas = P.conferirNovos(d.prev, st.velas, d.conf);
    if (novas.length) { d.conf.push(...novas); gravar(); }
    return novas;
  }

  /** Velas gravadas pelo Worker. No máximo uma leitura a cada 30 min (a vela do dia sai uma vez, depois das 18h40). */
  async function carregar(forcar = false) {
    if (st.busy || (!forcar && Date.now() - st.lidoEm < LER_CADA) || typeof w.fetch !== 'function') return false;
    st.busy = true;
    try {
      const r = await w.fetch(ROTA, { credentials: 'omit' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(j.velas)) throw new Error(j.erro || 'HTTP ' + r.status);
      st.velas = j.velas; st.fonte = String(j.fonte || ''); st.err = ''; st.lidoEm = Date.now();
      conferir();
    } catch (e) { st.err = 'Velas indisponíveis agora (' + String(e?.message || e).slice(0, 60) + ').'; st.lidoEm = Date.now(); }
    finally { st.busy = false; }
    repinta();
    return true;
  }

  function linhaTotais(pl, a) {
    const P = PJ(), c = P.CASAS[a], L = [];
    const per = pl.de ? `de ${dm(pl.de)} a ${dm(pl.ate)}` : '';
    if (pl.vies.n) L.push(`<span class="pjr-big">Viés: acertou <b>${pl.vies.acertos} de ${pl.vies.n}</b> pregões (${nf(pl.vies.pct, 1)}%)${per ? ', ' + per : ''}</span>`);
    else L.push('<span class="pjr-big">Viés de alta ou baixa: nenhum pregão conferido ainda.</span>');
    L.push(`<span class="pjr-rot ${pl.vies.rotulo.nivel}">${esc(pl.vies.rotulo.texto)}</span>`);
    if (pl.neutro.n) L.push(`<span>Viés neutro: dia lateral (até ${nf(pl.neutro.faixa_pct, 2)}% entre abertura e fechamento) em <b>${pl.neutro.acertos} de ${pl.neutro.n}</b>.</span>`);
    for (const [lado, nome] of [['alta', 'Gatilho de alta'], ['baixa', 'Gatilho de baixa']]) {
      const g = pl['gatilho_' + lado];
      if (!g.n) continue;
      L.push(`<span>${nome}: acionado em <b>${g.acionados} de ${g.n}</b>` + (g.acionados ? `; depois andou em média <b>${sinal(g.favor_medio, c)}</b> pts a favor até a ${lado === 'alta' ? 'máxima' : 'mínima'}; fechou a favor em <b>${g.fechou_a_favor} de ${g.acionados}</b>.` : '.') + '</span>');
    }
    if (pl.niveis.n) L.push(`<span>Níveis: R1 tocado em <b>${pl.niveis.r1} de ${pl.niveis.n}</b>; S1 em <b>${pl.niveis.s1} de ${pl.niveis.n}</b>; nenhum dos dois em ${pl.niveis.nenhum}.</span>`);
    return L.join('');
  }

  function celula(x, a) {
    const c = PJ().CASAS[a];
    if (x.estado === 'conferido') {
      const r = x.c, L = [];
      if (r.vies) L.push(`<span class="l">${VIES[r.vies.dito]} → <b class="${r.var_pct > 0 ? 'up' : r.var_pct < 0 ? 'dn' : ''}">${sinal(r.var_pct, 2)}%</b> ${r.vies.acertou ? '<b class="up">✓ acertou</b>' : '<b class="dn">✗ errou</b>'}</span>`);
      else L.push(`<span class="l">Sem viés · fez ${sinal(r.var_pct, 2)}%</span>`);
      if (r.niveis) L.push(`<span class="l mut">R1 ${r.niveis.r1 ? 'tocado' : 'não tocado'} · S1 ${r.niveis.s1 ? 'tocado' : 'não tocado'}</span>`);
      const g = [];
      if (r.gat_alta) g.push('▲ ' + esc(r.gat_alta.de) + ' ' + nf(r.gat_alta.nivel, c) + (r.gat_alta.acionado ? ` acionado, ${sinal(r.gat_alta.favor, c)} pts a favor` : ' não acionado'));
      if (r.gat_baixa) g.push('▼ ' + esc(r.gat_baixa.de) + ' ' + nf(r.gat_baixa.nivel, c) + (r.gat_baixa.acionado ? ` acionado, ${sinal(r.gat_baixa.favor, c)} pts a favor` : ' não acionado'));
      if (g.length) L.push(`<span class="l mut">${g.join(' · ')}</span>`);
      return L.join('');
    }
    const dito = x.p && x.p.vies ? VIES[x.p.vies] + ' · ' : '';
    if (x.estado === 'aguardando') return `<span class="l">${dito}aguardando o fechamento</span>`;
    if (x.estado === 'sem_vela') return `<span class="l">${dito}<span class="mut">sem vela do contrato: Conferir (não conta)</span></span>`;
    if (x.estado === 'depois_das_9') return '<span class="l mut">Previsão feita depois das 9h: não conta</span>';
    return '<span class="l mut">Sem previsão guardada neste aparelho</span>';
  }

  /** HTML do bloco "Placar". Sem dados, diz por quê; nunca estima. */
  function blocoHtml(agoraMs = Date.now()) {
    const P = PJ(); if (!P) return '';
    const d = ler();
    if (!st.lidoEm && !st.busy) setTimeout(() => { carregar(false); }, 0);
    const sem = P.semana(d.prev, d.conf, st.velas, agoraMs);
    const tot = P.ATIVOS.map((a) => {
      const pl = P.placar(d.conf, a);
      return `<article class="m562-card pjr-card"><h3>${a === 'win' ? 'Mini índice · WIN' : 'Mini dólar · WDO'}</h3><div class="pjr-tot">${pl.pregoes ? linhaTotais(pl, a) : '<span>Ainda sem pregão conferido. O placar começa no primeiro pregão com previsão feita antes das 9h e vela gravada depois do fechamento.</span>'}</div></article>`;
    }).join('');
    const linhas = sem.map((s) => `<tr><th scope="row">${esc(diaSem(s.dia))}</th>${s.ativos.map((x) => `<td>${celula(x, x.a)}</td>`).join('')}</tr>`).join('');
    const fonte = st.err ? `<span class="dn">${esc(st.err)}</span>` : st.lidoEm ? 'Velas: ' + esc(st.fonte || 'TradingView') + '.' : 'Lendo as velas…';
    return `<div class="pjr" data-pjr="${VERSAO}"><h2 class="m562-st" id="pjr-h">Placar do Jornal</h2>
<p class="m562-nota">O que o Jornal do Pregão disse antes das 9h × o que o WIN e o WDO fizeram. Conferência por código, sem IA.</p>
<div class="m562-grid2">${tot}</div>
<h3 class="m562-h">Semana</h3>
<div class="m562-tw"><table class="pjr-sem" data-tab-off="1"><thead><tr><th scope="col">Pregão</th><th scope="col">WIN</th><th scope="col">WDO</th></tr></thead><tbody>${linhas}</tbody></table></div>
<p class="m562-nota">${fonte}${st.gravou ? '' : ' <span class="dn">Não consegui guardar o placar neste aparelho (memória cheia).</span>'}</p>
<details class="pjr-regras"><summary>Como é conferido</summary><ul>
<li>Viés de alta acerta se o fechamento ficou acima da abertura; de baixa, abaixo. Neutro acerta se o dia andou até ${nf(P.FAIXA_NEUTRO_PCT, 2)}% entre abertura e fechamento (cerca de 300 pontos no WIN e 15 no WDO).</li>
<li>Gatilho: o nível citado no texto (R1, S1, pivô ou o número). Acionado se a máxima (alta) ou a mínima (baixa) passou dele; "a favor" vai do nível até a máxima ou a mínima do dia. Com vela diária não dá para saber a ordem dos movimentos dentro do dia.</li>
<li>Só conta a previsão registrada antes das 9h do pregão (horário em que a edição foi fechada no servidor). A edição da tarde e a do fim de semana valem para o pregão seguinte. Dia sem vela do contrato não conta.</li>
<li>"Acima do acaso" só com ${P.AMOSTRA_MIN} pregões ou mais e t ≥ ${P.T_MIN} contra 50%. Frequência passada não garante o próximo pregão.</li>
<li>O Bom Dia não entra: ele descreve o que move o mercado, sem viés nem nível para conferir.</li>
<li>As previsões ficam neste aparelho (só as edições que o app abriu); as velas (WIN1! e WDO1!, contrato contínuo) são gravadas uma vez no servidor depois do fechamento.</li>
</ul></details></div>`;
  }

  function repinta() {
    const el = typeof document !== 'undefined' ? document.getElementById('pjr816') : null;
    if (!el) return;
    const h = blocoHtml();
    if (el.__pjr !== h) { el.innerHTML = h; el.__pjr = h; } // só escreve se mudou (§10.1)
  }
  /** Seção pronta para a tela do Jornal (mesa-v562.js põe logo depois do Plano do pregão). */
  const secao = () => `<section class="m562-sec" id="pjr816" aria-labelledby="pjr-h">${blocoHtml()}</section>`;

  return Object.freeze({ VERSAO, LS, ROTA, registrar, conferir, carregar, blocoHtml, secao, repinta, estado: () => ({ ...st, d: ler() }), _reset: () => { st.d = null; st.velas = []; st.lidoEm = 0; st.err = ''; st.busy = false; }, _velas: (v) => { st.velas = v; st.lidoEm = Date.now(); } });
});
;
/* === mesa-v562.js === */
/* v562 — Jornal do Pregão (Editor-Chefe de mesa proprietária).
   5 seções no topo do Jornal: Capa, Plano do Pregão, Macro, Radar Corporativo, Agenda & Coluna da Mesa.
   Os dados vêm da função "mesa" do Supabase, que reescreve a edição do Jornal já gerada.
   Sem dado → "–". A edição completa continua disponível logo abaixo. */
(function () {
  'use strict';
  var LS = 'diario-mesa562', LS_AB = 'diario-mesa562-completa';
  var M = { v: null, busy: false, err: '', tent: {}, aberta: false };
  try { M.v = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { M.v = null; }
  try { M.aberta = localStorage.getItem(LS_AB) === '1'; } catch (e) { /* sem storage */ }
  var demo = /[?&]demo=1\b/.test(location.search) && !navigator.webdriver;

  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var t = function (s) { var x = String(s == null ? '' : s).trim(); return x ? e(x) : '–'; };
  var nf = function (v, c) { return typeof v === 'number' && isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) : '–'; };
  var DEC = { ibov: 0, win: 0, wdo: 1, dolar: 4, dxy: 2, di29: 2, di33: 2, spx: 2, dji: 0, ndq: 0, es: 2, nq: 0, ewz: 2, sgx: 2 };
  var juro = function (k) { return /^di/.test(k); };
  var sinal = function (v) { return typeof v !== 'number' || !isFinite(v) ? '' : v > 0 ? 'up' : v < 0 ? 'dn' : ''; };
  var varTxt = function (k, v) {
    if (typeof v !== 'number' || !isFinite(v)) return '–';
    return (v > 0 ? '+' : '') + nf(v, juro(k) ? 2 : 2) + (juro(k) ? ' p.p.' : '%');
  };
  var tagsH = function (L) {
    if (!L || !L.length) return '';
    return '<span class="m562-tags">' + L.map(function (g) {
      var c = g.s === '+' ? 'up' : g.s === '-' ? 'dn' : 'eq';
      return '<span class="m562-tag ' + c + '">[' + (g.s === '-' ? '−' : e(g.s)) + ' ' + e(g.a) + ']</span>';
    }).join('') + '</span>';
  };

  function cfgSb() {
    try { if (typeof cfg === 'function') { var c = cfg(); if (c && c.url) return c; } } catch (x) { /* sem cfg */ }
    return null;
  }
  function sessao() { try { return typeof SESS !== 'undefined' && SESS && SESS.at ? SESS : null; } catch (x) { return null; } }
  function edAtual() { try { return typeof JRN !== 'undefined' && JRN.v ? JRN.v : null; } catch (x) { return null; } }

  async function carrega(force) {
    if (M.busy) return;
    var c = cfgSb(); if (!c || !sessao()) return;
    M.busy = true; M.err = ''; pinta();
    var ac = new AbortController(), to = setTimeout(function () { ac.abort(); }, 160000);
    try {
      try { if (typeof tok === 'function') await tok(); } catch (x) { /* segue com o token atual */ }
      var ed = edAtual();
      var corpo = { force: !!force };
      if (ed && ed.dia && ed.edicao) corpo.chave = 'jornal:' + ed.dia + ':' + ed.edicao;
      var r = await fetch(c.url + '/functions/v1/mesa', { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + sessao().at }, body: JSON.stringify(corpo) });
      var j = await r.json().catch(function () { return {}; });
      if (r.status === 404 && corpo.chave) { // edição local ainda não está no servidor: pega a mais recente
        r = await fetch(c.url + '/functions/v1/mesa', { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + sessao().at }, body: JSON.stringify({ force: !!force }) });
        j = await r.json().catch(function () { return {}; });
      }
      if (!r.ok || !j.capa) throw new Error(j.erro || ('Erro ' + r.status));
      M.v = j;
      placarRegistra(j); // v1816: guarda a previsão desta edição para o Placar do Jornal
      M.err = j.desatualizado ? j.avisoAtualizacao || 'Exibindo a edição salva enquanto a atualização está indisponível.' : '';
      try { localStorage.setItem(LS, JSON.stringify(j)); } catch (x) { /* cheio */ }
    } catch (x) {
      M.err = x && x.name === 'AbortError' ? 'Demorou demais. Tente de novo.' : String((x && x.message) || x);
    } finally { clearTimeout(to); M.busy = false; pinta(); }
  }

  // ---------- seções ----------
  function capa(v) {
    var c = v.capa || {}, cot = (v.cotacoes || []).filter(function (x) { return x && x.k; });
    var ordem = ['ibov', 'win', 'wdo', 'dolar', 'di29', 'di33', 'dxy', 'spx', 'ndq', 'ewz', 'sgx'];
    cot.sort(function (a, b) { return (ordem.indexOf(a.k) + 99) % 99 - (ordem.indexOf(b.k) + 99) % 99; });
    var tab = cot.length ? '<table class="m562-cot"><thead><tr><th>Ativo</th><th>Último</th><th>Var.</th></tr></thead><tbody>' + cot.slice(0, 11).map(function (x) {
      return '<tr><td>' + e(x.n || x.k) + '</td><td class="n">' + nf(x.px, DEC[x.k] == null ? 2 : DEC[x.k]) + '</td><td class="n ' + sinal(x.d1) + '">' + varTxt(x.k, x.d1) + '</td></tr>';
    }).join('') + '</tbody></table>' : '<p class="m562-vazio">Cotações: –</p>';
    var cinco = (c.cinco || []).length ? '<ol class="m562-5">' + c.cinco.map(function (x) { return '<li>' + t(x) + '</li>'; }).join('') + '</ol>' : '<p class="m562-vazio">–</p>';
    return '<section class="m562-sec m562-capa" aria-labelledby="m562-h1">' +
      '<div class="m562-kick"><span>' + t(v.titulo) + '</span><span class="n">' + dataBR(v.dia) + '</span></div>' +
      '<h2 id="m562-h1" class="m562-manchete">' + t(c.manchete) + '</h2>' +
      '<p class="m562-sub">' + t(c.subtitulo) + '</p>' +
      '<p class="m562-pq"><b>Por que importa</b>' + t(c.por_que_importa) + '</p>' +
      '<div class="m562-grid2"><div><h3 class="m562-h">Cotações</h3>' + tab + '</div>' +
      '<div><h3 class="m562-h">5 coisas para saber</h3>' + cinco + '</div></div></section>';
  }
  function escada(n, k) {
    if (!n) return '<div class="m562-esc vazio"><div><span>R2</span><b>–</b></div><div><span>R1</span><b>–</b></div><div class="p"><span>Pivô</span><b>–</b></div><div><span>S1</span><b>–</b></div><div><span>S2</span><b>–</b></div></div>';
    var d = k === 'wdo' ? 1 : 0;
    return '<div class="m562-esc">' + [['R2', n.R2, ''], ['R1', n.R1, ''], ['Pivô', n.P, 'p'], ['S1', n.S1, ''], ['S2', n.S2, '']].map(function (x) {
      return '<div class="' + x[2] + '"><span>' + x[0] + '</span><b>' + nf(x[1], d) + '</b></div>';
    }).join('') + '</div>';
  }
  function plano(v) {
    var P = v.plano || {}, N = v.niveis || {};
    var card = function (k, nome) {
      var p = P[k] || {}, vi = p.vies || '–', cl = vi === 'Alta' ? 'up' : vi === 'Baixa' ? 'dn' : 'eq';
      return '<article class="m562-card"><div class="m562-ct"><h3>' + nome + '</h3><span class="m562-vies ' + cl + '">Viés: ' + e(vi) + '</span></div>' +
        (p.leitura && p.leitura !== '–' ? '<p class="m562-lei">' + t(p.leitura) + '</p>' : '') +
        escada(N[k], k) +
        '<dl class="m562-gat"><div><dt class="up">Gatilho de alta</dt><dd>' + t(p.gatilho_alta) + '</dd></div><div><dt class="dn">Gatilho de baixa</dt><dd>' + t(p.gatilho_baixa) + '</dd></div></dl>' +
        tagsH(p.tags) + '</article>';
    };
    var base = N.win && N.win.base ? 'Pivô clássico da sessão de referência (máx., mín. e fechamento).' : 'Níveis sem dado da sessão de referência.';
    return '<section class="m562-sec"><h2 class="m562-st"><span class="n">2</span>Plano do pregão</h2><div class="m562-grid2">' + card('win', 'Mini índice · WIN') + card('wdo', 'Mini dólar · WDO') + '</div><p class="m562-nota">' + base + '</p></section>';
  }
  function bloco(b) {
    b = b || {};
    return '<article class="m562-card m562-bl"><h3>' + t(b.titulo) + '</h3><p><b>Fato.</b> ' + t(b.fato) + '</p><p><b>Número.</b> <span class="n">' + t(b.numero) + '</span></p><p><b>Impacto.</b> ' + t(b.impacto) + '</p>' + tagsH(b.tags) + '</article>';
  }
  function macro(v) {
    var m = v.macro || {};
    return '<section class="m562-sec"><h2 class="m562-st"><span class="n">3</span>Macro Brasil e exterior</h2><div class="m562-grid2">' + bloco(m.brasil) + bloco(m.exterior) + '</div></section>';
  }
  function radar(v) {
    var r = v.radar || {}, mv = v.movers || {};
    var lista = function (L, tit, cl) {
      return '<div class="m562-mov"><h3 class="m562-h">' + tit + '</h3>' + ((L || []).length ? '<ol>' + L.map(function (x) {
        return '<li><span>' + e(x.tk) + '</span><b class="n ' + cl + '">' + (x.var > 0 ? '+' : '') + nf(x.var, 2) + '%</b></li>';
      }).join('') + '</ol>' : '<p class="m562-vazio">–</p>') + '</div>';
    };
    var pl = r.placar || [];
    var tabela = pl.length ? '<div class="m562-tw"><table class="m562-plac"><thead><tr><th>Empresa</th><th>Receita</th><th>Lucro</th><th>Ebitda</th><th>Leitura</th></tr></thead><tbody>' + pl.map(function (x) {
      var cl = x.leitura === 'Acima' ? 'up' : x.leitura === 'Abaixo' ? 'dn' : '';
      return '<tr><td><b>' + t(x.tk) + '</b></td><td class="n">' + t(x.receita) + '</td><td class="n">' + t(x.lucro) + '</td><td class="n">' + t(x.ebitda) + '</td><td class="' + cl + '">' + t(x.leitura) + '</td></tr>';
    }).join('') + '</tbody></table></div>' + pl.map(function (x) {
      return '<p class="m562-emp"><b>' + t(x.tk) + '.</b> ' + t(x.texto) + ' ' + tagsH(x.tags) + '</p>';
    }).join('') : '<p class="m562-vazio">Sem balanços nesta edição.</p>';
    return '<section class="m562-sec"><h2 class="m562-st"><span class="n">4</span>Radar corporativo</h2>' +
      '<div class="m562-grid2">' + lista(mv.altas, 'Top 5 altas · Ibovespa', 'up') + lista(mv.baixas, 'Top 5 baixas · Ibovespa', 'dn') + '</div>' +
      (r.comentario_movers && r.comentario_movers !== '–' ? '<p class="m562-nota">' + t(r.comentario_movers) + '</p>' : '') +
      '<h3 class="m562-h">Placar de balanços</h3>' + tabela + '</section>';
  }
  function agenda(v) {
    var a = v.agenda || {}, ev = a.eventos || [];
    var tab = ev.length ? '<div class="m562-tw"><table class="m562-ag"><thead><tr><th>Hora</th><th>País</th><th>Evento</th><th>Relevância</th><th>Consenso</th><th>Anterior</th></tr></thead><tbody>' + ev.map(function (x) {
      return '<tr><td class="n">' + t(x.hora) + '</td><td>' + t(x.pais) + '</td><td>' + t(x.evento) + '</td><td><span class="m562-rel ' + (x.relevancia === 'Alta' ? 'a' : 'm') + '">' + t(x.relevancia) + '</span></td><td class="n">' + t(x.consenso) + '</td><td class="n">' + t(x.anterior) + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="m562-vazio">Agenda: –</p>';
    var corp = (a.corporativos || []).length ? '<ul class="m562-corp">' + a.corporativos.map(function (x) { return '<li>' + t(x) + '</li>'; }).join('') + '</ul>' : '<p class="m562-vazio">–</p>';
    var col = (a.coluna || []).length ? a.coluna.map(function (x) { return '<p>' + t(x) + '</p>'; }).join('') : '<p>–</p>';
    return '<section class="m562-sec"><h2 class="m562-st"><span class="n">5</span>Agenda e coluna da mesa</h2>' + tab +
      '<h3 class="m562-h">Eventos corporativos</h3>' + corp +
      '<div class="m562-col"><h3 class="m562-h">Coluna da mesa</h3>' + col + '</div>' +
      '<blockquote class="m562-psi">' + t(a.psicologia) + '</blockquote>' +
      '<p class="m562-aviso">' + t(v.aviso) + '</p></section>';
  }
  // v1816: Placar do Jornal (o que o plano disse × o que WIN e WDO fizeram). Regras em src/shared/placar-jornal-v1816.js.
  function placarRegistra(v) { try { if (v && window.DiarioPlacarJornalUI) window.DiarioPlacarJornalUI.registrar(v); } catch (x) { /* placar é opcional */ } }
  function placar() { try { return window.DiarioPlacarJornalUI ? window.DiarioPlacarJornalUI.secao() : ''; } catch (x) { return ''; } }
  function dataBR(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : '–'; }

  var falando = false;
  function textoResumo(v) {
    if (!v) return '';
    var c = v.capa || {}, P = v.plano || {}, partes = [];
    if (v.titulo) partes.push('Jornal do Pregão, ' + v.titulo + '.');
    if (c.manchete) partes.push(c.manchete + '.');
    if (c.subtitulo) partes.push(c.subtitulo + '.');
    if (c.por_que_importa) partes.push('Por que importa: ' + c.por_que_importa + '.');
    if (Array.isArray(c.cinco) && c.cinco.length) {
      partes.push('Cinco pontos para saber: ' + c.cinco.slice(0, 5).join('. ') + '.');
    }
    if (P.win && P.win.vies) {
      partes.push('Mini índice WIN, viés ' + P.win.vies + (P.win.leitura ? '. ' + P.win.leitura : '') + '.');
    }
    if (P.wdo && P.wdo.vies) {
      partes.push('Mini dólar WDO, viés ' + P.wdo.vies + (P.wdo.leitura ? '. ' + P.wdo.leitura : '') + '.');
    }
    return partes.join(' ').replace(/\s+/g, ' ').trim();
  }
  function alternarFala(v) {
    try {
      var sp = window.speechSynthesis;
      if (!sp) { if (typeof toast === 'function') toast('Este aparelho não lê em voz alta.'); return; }
      if (falando) { sp.cancel(); falando = false; pinta(); return; }
      var txt = textoResumo(v);
      if (!txt) return;
      var fr = txt.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || [txt];
      var voz = (sp.getVoices() || []).find(function (x) { return /^pt(-|_)BR/i.test(x.lang); });
      falando = true; pinta();
      var i = 0;
      var prox = function () {
        if (!falando || i >= fr.length) { falando = false; pinta(); return; }
        var u = new SpeechSynthesisUtterance(fr[i++].trim());
        u.lang = 'pt-BR';
        if (voz) u.voice = voz;
        u.rate = 1.02;
        u.onend = prox;
        u.onerror = function () { falando = false; pinta(); };
        sp.speak(u);
      };
      sp.cancel();
      prox();
    } catch (x) {
      falando = false;
      if (typeof toast === 'function') toast('Não consegui ler em voz alta.');
    }
  }
  function abrirAurea(v) {
    if (!v) return;
    var c = v.capa || {}, P = v.plano || {};
    var resumo = [
      'Edição: ' + (v.titulo || 'Jornal do Pregão') + ' (' + dataBR(v.dia) + ')',
      c.manchete ? 'Manchete: ' + c.manchete : '',
      c.por_que_importa ? 'Por que importa: ' + c.por_que_importa : '',
      Array.isArray(c.cinco) && c.cinco.length ? '5 pontos: ' + c.cinco.slice(0, 5).join(' | ') : '',
      P.win ? 'WIN viés ' + (P.win.vies || '–') + (P.win.gatilho_alta ? ' · alta: ' + P.win.gatilho_alta : '') + (P.win.gatilho_baixa ? ' · baixa: ' + P.win.gatilho_baixa : '') : '',
      P.wdo ? 'WDO viés ' + (P.wdo.vies || '–') + (P.wdo.gatilho_alta ? ' · alta: ' + P.wdo.gatilho_alta : '') + (P.wdo.gatilho_baixa ? ' · baixa: ' + P.wdo.gatilho_baixa : '') : ''
    ].filter(Boolean).join('\n');
    var prompt = '@schwartz Comente o Jornal do Pregão de hoje de forma objetiva: qual o principal vetor macro, onde está a assimetria em WIN/WDO e qual o risco de armadilha na sessão?\n\n' + resumo;
    try { if (window.TraderChat && typeof window.TraderChat.open === 'function') window.TraderChat.open(); } catch (x) {}
    if (typeof ecoPergunta === 'function') void ecoPergunta(prompt, { pergunta: '✦ Debater Jornal do Pregão (' + dataBR(v.dia) + ')' });
  }

  function html() {
    var v = M.v || (demo ? DEMO : null);
    var acoes = v
      ? '<div class="m562-acoes">' +
          '<button type="button" class="btn" data-jrpdf="1">📄 PDF do Jornal</button>' +
          '<button type="button" class="btn s" data-m562="fala">' + (falando ? '⏹ Parar' : '🔊 Ouvir') + '</button>' +
          '<button type="button" class="btn s" data-m562="aurea">✦ Áurea</button>' +
          '<button type="button" class="btn s" data-m562="ab" aria-expanded="' + (M.aberta ? 'true' : 'false') + '">' + (M.aberta ? 'Ocultar edição completa' : 'Edição completa') + '</button>' +
        '</div>'
      : '<button type="button" class="btn s" data-m562="ab" aria-expanded="' + (M.aberta ? 'true' : 'false') + '">' + (M.aberta ? 'Ocultar edição completa' : 'Edição completa') + '</button>';
    var bar = '<div class="m562-bar">' +
      (demo && !M.v ? '<span class="m562-demo">Exemplo fictício</span>' : '<span></span>') +
      acoes + '</div>';
    if (!v) {
      var msg = M.busy ? 'Montando o Jornal do Pregão a partir da edição de hoje…' : M.err ? e(M.err) : sessao() ? 'O Jornal do Pregão aparece aqui assim que a edição do dia estiver pronta.' : 'Entre na sua conta para ver o Jornal do Pregão.';
      return bar + '<p class="m562-estado" role="status">' + msg + '</p>';
    }
    if (M.v) placarRegistra(M.v);
    var ed = edAtual(), velha = !!M.v && ed && v.dia && ed.dia && (ed.dia !== v.dia || (ed.edicao && v.edicao && ed.edicao !== v.edicao));
    var ctaPdf = '<div class="m562-pdf-cta"><div><b>Leitura completa no PDF</b><p class="sm mut">Baixe o PDF da edição para ler todas as matérias, painel técnico EUA/cripto, fluxo EWZ, setores e fontes conferidas.</p></div><button type="button" class="btn" data-jrpdf="1">📄 Abrir PDF</button></div>';
    return bar + (M.err ? '<p class="m562-estado erro" role="alert">' + e(M.err) + '</p>' : '') +
      (velha && !M.busy ? '<p class="m562-estado">Há uma edição mais nova do Jornal. <button type="button" class="lnk" data-m562="rf">Montar agora</button></p>' : '') +
      capa(v) + plano(v) + placar() + macro(v) + radar(v) + agenda(v) + ctaPdf;
  }

  var pintando = false;
  function pinta() {
    var box = document.getElementById('jrbox'); if (!box) return;
    pintando = true;
    var el = box.querySelector(':scope > .m562');
    if (!el) { el = document.createElement('div'); el.className = 'm562'; }
    var cab = box.querySelector(':scope > .jrcab');
    if (cab) { if (cab.nextElementSibling !== el) cab.after(el); } else if (box.firstElementChild !== el) box.insertBefore(el, box.firstChild);
    el.innerHTML = html();
    box.classList.toggle('m562-so', !!(M.v || demo) && !M.aberta);
    pintando = false;
    // dispara a montagem quando a edição local é nova ou não há nada
    var ed = edAtual(), k = ed ? (ed.dia + ':' + (ed.edicao || '')) : 'ultima';
    var precisa = !M.v || (ed && ed.dia && (ed.dia !== M.v.dia || (ed.edicao && M.v.edicao && ed.edicao !== M.v.edicao)));
    if (precisa && sessao() && !M.busy && !M.tent[k] && !navigator.webdriver) { M.tent[k] = 1; setTimeout(function () { carrega(false); }, 0); }
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('[data-m562]'); if (!b) return;
    ev.preventDefault();
    var act = b.getAttribute('data-m562');
    var v = M.v || (demo ? DEMO : null);
    if (act === 'rf') carrega(true);
    else if (act === 'fala') alternarFala(v);
    else if (act === 'aurea') abrirAurea(v);
    else { M.aberta = !M.aberta; try { localStorage.setItem(LS_AB, M.aberta ? '1' : '0'); } catch (x) { /* sem storage */ } pinta(); }
  });

  var tm = 0;
  new MutationObserver(function () {
    if (pintando) return;
    clearTimeout(tm);
    tm = setTimeout(function () {
      var box = document.getElementById('jrbox');
      if (box && !box.querySelector(':scope > .m562')) pinta();
    }, 60);
  }).observe(document.documentElement, { childList: true, subtree: true });

  // exemplo para o modo demonstração (?demo=1): dados fictícios, sinalizados na tela
  var DEMO = {
    titulo: 'Antes da Abertura', dia: '2026-11-11', edicao: 'manha',
    capa: { manchete: 'Exemplo: juros futuros cedem e abrem espaço para o índice', subtitulo: 'Texto fictício para demonstração do layout. Os números abaixo não são de mercado.', por_que_importa: 'Exemplo de frase que explica o efeito no preço.', cinco: ['Item fictício 1', 'Item fictício 2', 'Item fictício 3', 'Item fictício 4', 'Item fictício 5'] },
    cotacoes: [{ k: 'ibov', n: 'Ibovespa', px: 100000, d1: 0.5 }, { k: 'win', n: 'Mini índice (WIN)', px: 101000, d1: 0.4 }, { k: 'wdo', n: 'Dólar futuro (WDO)', px: 5000, d1: -0.3 }, { k: 'di29', n: 'DI jan/29 (%)', px: 12, d1: -0.05 }],
    niveis: { win: { R2: 102000, R1: 101500, P: 101000, S1: 100500, S2: 100000 }, wdo: { R2: 5050, R1: 5025, P: 5000, S1: 4975, S2: 4950 } },
    plano: { win: { vies: 'Alta', leitura: 'Exemplo de leitura.', gatilho_alta: 'Exemplo: acima do R1.', gatilho_baixa: 'Exemplo: abaixo do pivô.', tags: [{ s: '+', a: 'WIN' }] }, wdo: { vies: 'Neutro', leitura: 'Exemplo de leitura.', gatilho_alta: 'Exemplo.', gatilho_baixa: 'Exemplo.', tags: [{ s: '=', a: 'WDO' }] } },
    macro: { brasil: { titulo: 'Fiscal e Banco Central', fato: 'Fato fictício.', numero: '–', impacto: 'Impacto fictício.', tags: [{ s: '-', a: 'DI' }] }, exterior: { titulo: 'EUA e commodities', fato: 'Fato fictício.', numero: '–', impacto: 'Impacto fictício.', tags: [] } },
    movers: { altas: [{ tk: 'AAAA3', var: 3.1 }, { tk: 'BBBB4', var: 2.4 }], baixas: [{ tk: 'CCCC3', var: -2.8 }, { tk: 'DDDD3', var: -1.9 }] },
    radar: { placar: [{ tk: 'AAAA3', receita: '–', lucro: '–', ebitda: '–', leitura: '–', texto: 'Empresa fictícia de exemplo.', tags: [] }], comentario_movers: '–' },
    agenda: { eventos: [{ hora: '10:00', pais: 'BR', evento: 'Evento fictício', relevancia: 'Alta', consenso: '–', anterior: '–' }], corporativos: ['Exemplo fictício'], coluna: ['Parágrafo fictício sobre sentimento.', 'Parágrafo fictício sobre assimetria.'], psicologia: 'Frase fictícia de psicologia do trader.' },
    aviso: 'Exemplo fictício para demonstração. Conteúdo informativo, sem recomendação de compra ou venda.',
  };

  window.DiarioMesa562 = { carrega: carrega, pinta: pinta, estado: function () { return M; } };
})();
;
/* === ajustes-v564.js === */
/* v564 — ajustes pedidos:
   - posições abertas e "Resultado do dia" ao vivo pelo Profit (ou trades lançados à mão), também na faixa de cotações;
   - "Ajustar" capital leva ao capital de Day trade, Swing e Opções em Operações;
   - sem as telas "Metas, posição e backup" e "Dimensionamento de contratos";
   - "Importar do Profit" dentro de Operações; Imposto de renda fora da Carteira (fica no menu);
   - Plano de transição só com o plano do trader (sem Gastos, Reserva e Casamento) e etapas até sair da CLT;
   - busca do menu volta ao estado inicial ao reabrir. */
(function (root, doc) {
  'use strict';
  if (root.DiarioAjustes564) return;
  var g = function (f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } };
  var aba = function () { return g(function () { return tab; }, ''); };
  var ir = function (t) { try { tab = t; render(); root.scrollTo && root.scrollTo(0, 0); } catch (e) { /* sem app */ } };
  var brl = function (v) { return (v < 0 ? '−' : v > 0 ? '+' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

  // ---------- capital: sempre no cartão de capital da modalidade, em Operações ----------
  function abreCapital() {
    try { CAPO = 1; } catch (e) { /* sem cartão */ }
    ir('trades');
    var n = 0, t = setInterval(function () {
      var d = doc.querySelector('#app #capd');
      if (d || ++n > 20) { clearInterval(t); if (d) { d.open = true; d.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }
    }, 100);
  }
  doc.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-dt414-go="painel"],[data-dt414-go="contratos"],[data-v563-capital]');
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    try { var dr = doc.getElementById('dt394-drawer'); if (dr) dr.hidden = true; doc.body.classList.remove('dt394-drawer-open'); } catch (x) { /* sem menu */ }
    abreCapital();
  }, true);

  // ---------- ao vivo: cotações do Profit para posições abertas, resultado do dia e faixa ----------
  var VP = { busy: 0, ts: 0 };
  function temSessao() { return g(function () { return typeof SESS !== 'undefined' && SESS && SESS.uid && root.CLOUD_OK; }, false); }
  async function poll() {
    if (VP.busy || doc.hidden || !temSessao()) return;
    VP.busy = 1;
    try {
      var rows = await (await rq('/rest/v1/cotacoes?select=*&user_id=eq.' + SESS.uid)).json();
      if (Array.isArray(rows)) {
        var t = {};
        rows.forEach(function (a) { t[String(a.ticker).toUpperCase()] = { ult: +a.ult, hor: a.hor, up: Date.parse(a.updated_at) || 0 }; });
        LV.px = Object.assign({}, LV.px || {}, t); LV.all = rows; LV.ts = Date.now(); VP.ts = Date.now();
      }
    } catch (e) { /* ponte desligada */ }
    VP.busy = 0;
    aplica();
  }
  setInterval(poll, 10000);
  setTimeout(poll, 2500);
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) poll(); });

  // Ibovespa da faixa também pela ponte (o Profit publica como IBOV).
  var vivoOrig = root.tapeVivo;
  root.tapeVivo = function (s) {
    if (s === '^BVSP') s = 'IBOV';
    if (s === 'IBOV') {
      var r = g(function () { return (LV.all || []).find(function (o) { return String(o.ticker).toUpperCase() === 'IBOV'; }); }, null);
      if (r && +r.ult > 0 && Date.now() - (Date.parse(r.updated_at) || 0) < 12e4) {
        var v = r.var != null && r.var !== '' && isFinite(+r.var) && Math.abs(+r.var) < 90 ? +r.var : +r.fec > 0 ? (+r.ult / +r.fec - 1) * 100 : null;
        if (v != null) return { px: +r.ult, chg: v };
      }
      return null;
    }
    return vivoOrig ? vivoOrig(s) : null;
  };

  function hojeISO() { return g(function () { return loc().slice(0, 10); }, new Date().toISOString().slice(0, 10)); }
  function fechadoHoje() {
    var d = hojeISO(), s = 0;
    g(function () {
      S.trades.forEach(function (t) {
        if (isOpen(t)) return;
        if (String(t.dtx || t.dt || '').slice(0, 10) !== d) return;
        var c = cBRL(t); if (c && isFinite(c.pl)) s += c.pl;
      });
    }, 0);
    return s;
  }
  function abertoVivo() { var ab = g(function () { return hojeAberto(); }, null); return ab && ab.n ? ab : null; }
  function notaTxt(ab) { return 'ao vivo · ' + brl(ab.pl) + ' em ' + ab.n + ' posição' + (ab.n === 1 ? '' : 'ões') + ' aberta' + (ab.n === 1 ? '' : 's'); }
  // Usados pelos cartões de resultado (Início e Meu dia) já na montagem: o valor sai certo, sem piscar.
  root.vivoDia = function (x) { var ab = abertoVivo(); return ab ? (+x || 0) + ab.pl : x; };
  root.vivoNota = function () { var ab = abertoVivo(); return ab ? '<em class="v563-vivo">' + notaTxt(ab) + '</em>' : ''; };
  // Entre uma montagem e outra, a cotação muda: atualiza só o número e a nota.
  function pintaResultado() {
    var t0 = aba(); if (t0 !== 'home' && t0 !== 'dia') return;
    var ab = abertoVivo();
    doc.querySelectorAll('#app:not(.v503-fantasma) [data-v568-base]').forEach(function (val) {
      if (!/\d/.test(val.textContent)) return; // valores escondidos (olho)
      var base = +val.getAttribute('data-v568-base') || 0, tot = ab ? base + ab.pl : base;
      if (val.dataset.v568Tot === String(tot)) return;
      if (val.dataset.v568Tot !== undefined || ab) {
        val.textContent = brl(tot);
        val.style.color = tot > 0 ? 'var(--ds-up)' : tot < 0 ? 'var(--ds-down)' : '';
      }
      val.dataset.v568Tot = String(tot);
      var box = val.parentElement, nota = box.querySelector('.v563-vivo');
      if (ab) { if (!nota) { nota = doc.createElement('em'); nota.className = 'v563-vivo'; val.after(nota); } var t2 = notaTxt(ab); if (nota.textContent !== t2) nota.textContent = t2; }
      else if (nota) nota.remove();
    });
  }
  function aplica() {
    try { if (typeof lvcPaint === 'function') lvcPaint(); } catch (e) { /* sem painel */ }
    try { if (root.tapeRedraw) root.tapeRedraw(); } catch (e) { /* sem faixa */ }
    try { if (typeof lvPaint === 'function' && aba() === 'live') lvPaint(); } catch (e) { /* sem tela */ }
    pintaResultado();
  }

  // ---------- telas ----------
  function operacoes(app) {
    if (aba() !== 'ops') return;
    // O cabeçalho v420 já cria Importar de forma estável; não injetar cópia após render.
    if (app.querySelector('[data-v4tool="import"][data-v4route="ops"]')) return;
    var ferr = app.querySelector('[data-v4tool="geral"]');
    if (!ferr || ferr.parentElement.querySelector('[data-v563-import]')) return;
    var b = doc.createElement('button');
    b.type = 'button'; b.className = ferr.className; b.dataset.dt393Route = 'import'; b.dataset.v563Import = '1';
    b.textContent = 'Importar'; b.setAttribute('aria-label', 'Importar do Profit');
    ferr.after(b);
  }
  function importar(app) {
    if (aba() !== 'import') return;
    var back = app.querySelector('#dt414-back button');
    if (back && back.dataset.dt414Go) { delete back.dataset.dt414Go; back.dataset.dt393Route = 'ops'; back.textContent = '← Operações'; back.setAttribute('aria-label', 'Voltar para Operações'); }
    var p = app.querySelector('.platform-area > p'); if (p && !/Operações/.test(p.textContent)) p.textContent = 'DIÁRIO DE TRADER / Operações';
  }
  function configuracoes(app) {
    app.querySelectorAll('.dt414-essentials [data-dt414-go="painel"],.dt414-essentials [data-dt414-go="contratos"],.dt414-essentials [data-dt414-go="import"]').forEach(function (b) { b.remove(); });
  }
  function carteira(app) {
    var t = aba();
    app.querySelectorAll('[data-navroute="imposto"]').forEach(function (b) {
      var faixa = b.parentElement;
      if (t === 'imposto') { if (faixa && faixa.style.getPropertyValue('display') !== 'none') faixa.style.setProperty('display', 'none', 'important'); } else b.remove();
    });
    if (t === 'imposto') {
      var back = app.querySelector('#dt414-back'); if (back) back.remove();
    }
  }
  function etapas(app) {
    var txt = function (re) {
      var rows = [].slice.call(app.querySelectorAll('div,li')).filter(function (d) { return /^[✓✗]/.test(d.textContent.trim()) && re.test(d.textContent) && d.textContent.length < 260; });
      if (!rows.length) return null;
      return /^✓/.test(rows[rows.length - 1].textContent.trim());
    };
    var E = [
      ['Disciplina', 'Seguir as regras em 90% dos trades dos últimos 90 dias.', txt(/Disciplina/)],
      ['Consistência', '12 meses positivos seguidos, sem mês negativo no meio.', txt(/meses positivos seguidos/)],
      ['Renda', 'Média dos últimos 6 meses na renda alvo e nenhum mês com perda maior que 1 mês de custo.', (function () { var a = txt(/renda alvo/), b = txt(/Nenhum mês/); return a == null && b == null ? null : !!a && !!b; })()],
      ['Segurança', 'Reserva de 12 meses de custo de vida guardada.', txt(/Reserva de 12/)],
    ];
    var atual = E.findIndex(function (x) { return !x[2]; });
    var html = '<h2>Etapas até sair da CLT</h2><p class="sm mut">Uma etapa de cada vez. A próxima só conta quando a anterior está cumprida.</p><ol class="v563-etapas">' +
      E.map(function (x, i) {
        var st = x[2] ? 'ok' : i === atual ? 'agora' : 'depois';
        return '<li class="' + st + '"><b>' + (i + 1) + '. ' + x[0] + '</b><span>' + x[1] + '</span><em>' + (x[2] ? 'cumprida' : i === atual ? 'etapa atual' : 'a seguir') + '</em></li>';
      }).join('') + '<li class="' + (atual < 0 ? 'ok' : 'depois') + '"><b>5. Transição</b><span>Pedir as contas com plano escrito, capital separado e salário do trader definido.</span><em>' + (atual < 0 ? 'liberada' : 'a seguir') + '</em></li></ol>';
    var card = app.querySelector('.v563-etapas-card');
    if (!card) {
      card = doc.createElement('div'); card.className = 'card v563-etapas-card';
      var hero = app.querySelector('.dt395-native-carreira .hero'); if (!hero) return;
      hero.after(card);
    }
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; }
  }
  function transicao(app) {
    if (aba() !== 'carreira') return;
    g(function () { if (FIN.t && FIN.t !== 'plano') { FIN.t = 'plano'; render(); } });
    app.querySelectorAll('.finchips').forEach(function (c) { c.remove(); });
    app.querySelectorAll('.crsai-c').forEach(function (c) { if (/^Casamento/.test(c.textContent.trim())) c.remove(); });
    etapas(app);
  }
  function redireciona() {
    var t = aba();
    if (t === 'painel' || t === 'contratos') abreCapital();
  }

  // ---------- menu: busca sempre volta ao início ao reabrir ----------
  function menuLimpo() {
    var dr = doc.getElementById('dt394-drawer'); if (!dr || dr.hidden) return;
    if (dr.dataset.v563Aberto === '1') return;
    dr.dataset.v563Aberto = '1';
    var inp = doc.getElementById('dt394-nav-search');
    if (inp && inp.value) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    dr.classList.remove('v512-busca');
    dr.querySelectorAll('.v420-menu-sec.v420-empty').forEach(function (n) { n.classList.remove('v420-empty'); });
    dr.querySelectorAll('.dt394-nav-list [hidden]').forEach(function (n) { if (n.id !== 'dt414-drawer-access' && n.id !== 'v419-drawer') n.hidden = false; });
    var nr = doc.getElementById('dt394-no-results'); if (nr) nr.hidden = true;
  }
  function menuFechado() { var dr = doc.getElementById('dt394-drawer'); if (dr && dr.hidden) dr.dataset.v563Aberto = ''; }

  var q = 0;
  function monta() {
    q = 0;
    var app = doc.querySelector('#app:not(.v503-fantasma)');
    menuFechado(); menuLimpo();
    if (!app) return;
    var t = aba();
    redireciona(); operacoes(app); importar(app); configuracoes(app); carteira(app); transicao(app); pintaResultado();
  }
  function fila() { if (!q) { q = 1; setTimeout(monta, 150); } }
  new MutationObserver(fila).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  fila();
  // v1723: na troca de tela aplica no mesmo desenho; 150 ms depois, o cabeçalho sumia e a tela pulava.
  doc.addEventListener('diario:render', function () { try { monta(); } catch (e) { fila(); } });
  // v570: limite de perda e meta de ganho do dia editáveis direto em "Capital e metas" (valores padrão de todo dia).
  function editorMetas() {
    var velho = doc.getElementById('v570-metas'); if (velho) velho.remove();
    var p = g(function () { return S.prop || {}; }, {});
    var d = doc.createElement('div'); d.id = 'v570-metas'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'v570-t');
    d.innerHTML = '<div class="v570-sh"><h2 id="v570-t">Limite e meta do dia</h2><p class="v570-sub">Valem para todos os dias. Se você definir outro valor no Plano do dia, o do dia vale só para ele.</p>' +
      '<label>Limite de perda por dia (R$)<input id="v570-perda" type="number" inputmode="decimal" step="any" min="0" placeholder="ex.: 600" value="' + (p.perdaDia > 0 ? p.perdaDia : '') + '"></label>' +
      '<label>Meta de ganho por dia (R$)<input id="v570-meta" type="number" inputmode="decimal" step="any" min="0" placeholder="ex.: 300" value="' + (p.metaDia > 0 ? p.metaDia : '') + '"></label>' +
      '<div class="v570-acoes"><button type="button" class="btn s" data-v570="x">Cancelar</button><button type="button" class="btn" data-v570="ok">Salvar</button></div></div>';
    doc.body.appendChild(d);
    setTimeout(function () { var i = doc.getElementById('v570-perda'); if (i) i.focus(); }, 30);
  }
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var b = t.closest('[data-v570]');
    if (b) {
      e.preventDefault();
      if (b.getAttribute('data-v570') === 'ok') {
        var num = function (id) { var v = parseFloat(String((doc.getElementById(id) || {}).value || '').replace(',', '.')); return isFinite(v) && v > 0 ? v : 0; };
        g(function () { S.prop = S.prop || {}; S.prop.perdaDia = num('v570-perda'); S.prop.metaDia = num('v570-meta'); save(); });
        try { toast('Limite e meta salvos'); } catch (x) { /* sem toast */ }
        try { render(); } catch (x) { /* sem app */ }
      }
      var dl = doc.getElementById('v570-metas'); if (dl) dl.remove();
      return;
    }
    if (t.id === 'v570-metas') { t.remove(); return; }
    var row = t.closest('#app .v4-rows > div');
    if (row && /Limite de perda \(dia\)|Meta de ganho \(dia\)/.test(row.textContent)) { e.preventDefault(); editorMetas(); }
  }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var dl = doc.getElementById('v570-metas'); if (dl) dl.remove(); } });

  // v568: aplica logo depois de cada render (antes da pintura) para o resultado ao vivo não piscar.
  function gancho() {
    if (typeof root.render0 !== 'function' || root.render0.__v568) return;
    var prev = root.render0;
    var f = function () { var r = prev.apply(this, arguments); try { pintaResultado(); } catch (e) { /* sem tela */ } return r; };
    Object.assign(f, prev); f.__v568 = 1; root.render0 = f; // v1681: herda as marcas (cada camada se instala uma vez)
  }
  gancho(); setInterval(gancho, 2000);
  root.DiarioAjustes564 = { poll: poll, abreCapital: abreCapital };
})(window, document);
;
/* === claro-v568.js === */
/* v568 — tema claro sem blocos pretos.
   Depois de cada troca de tela, procura fundos escuros (e textos claros) que vieram do tema escuro
   e troca pelos tokens do tema claro. Seleção (.on, ativo, pressionado) vira âmbar claro. Só roda no tema claro. */
(function (root, doc) {
  'use strict';
  if (root.DiarioClaro568) return;
  var visto = new WeakMap(), vtx = new WeakSet();
  var PULA = '.trm,#tf413,#terminal-inicio,img,svg,canvas,video,iframe,picture,#wf-demo-banner,.wf-chat-launcher,#capa,#c561,#splash,.v503-fantasma,[class*="tradingview"],.c561-arte,.jr561-arte,.dt397-cover,.pf-logo,.dl-logo,.cqm-logo,.ta-avatar,.m606-mxc,.m623-fat,.dt962-cart-btn,.dt962-pulso,#netbar,#tape,.tp-player,.tp-chart,[data-noclaro]';
  var SEL = '.on,.active,.ativo,.sel,.pri,[aria-pressed="true"],[aria-current],[aria-selected="true"]';
  function claro() { return doc.documentElement.getAttribute('data-v427-tema') === 'claro'; }
  function lum(c) {
    var m = c && c.match(/[\d.]+/g); if (!m || m.length < 3) return null;
    var a = m.length > 3 ? +m[3] : 1; if (a < 0.5) return null;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  }
  // v1374: 2 fases (leitura pura -> escrita em lote) para eliminar layout thrashing no PC em tema claro
  function passa(raiz) {
    if (!raiz) return;
    var todos = raiz.getElementsByTagName('*');
    var addBg = [], addOn = [], addTx = [];
    for (var i = 0; i < todos.length; i++) {
      var e = todos[i];
      var k = e.className && e.className.baseVal === undefined ? e.className : '';
      if (visto.get(e) === k) continue;
      if (e.matches(PULA) || e.closest(PULA)) { visto.set(e, k); continue; }
      var s = getComputedStyle(e);
      if (s.display === 'none') continue;
      var bg = lum(s.backgroundColor);
      if (bg !== null && bg < 0.32 && !/url\(/.test(s.backgroundImage)) {
        (e.matches(SEL) ? addOn : addBg).push(e);
      } else if (/gradient/.test(s.backgroundImage) && !/url\(/.test(s.backgroundImage) && e.matches('button,a,[role=button],.chip,.btn')) {
        (e.matches(SEL) ? addOn : addBg).push(e);
      } else {
        visto.set(e, k);
      }
      if (!vtx.has(e) && e.firstChild && e.childElementCount <= 3) {
        var tx = false;
        for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) { tx = true; break; }
        if (tx) {
          var l = lum(s.color);
          if (l !== null && l > 0.78) addTx.push(e);
        }
        vtx.add(e);
      }
    }
    for (var a = 0; a < addBg.length; a++) {
      var eb = addBg[a];
      eb.classList.remove('cl568-on'); eb.classList.add('cl568');
      visto.set(eb, eb.className && eb.className.baseVal === undefined ? eb.className : '');
    }
    for (var b = 0; b < addOn.length; b++) {
      var eo = addOn[b];
      eo.classList.remove('cl568'); eo.classList.add('cl568-on');
      visto.set(eo, eo.className && eo.className.baseVal === undefined ? eo.className : '');
    }
    for (var c = 0; c < addTx.length; c++) addTx[c].classList.add('cl568-tx');
  }
  var fila = 0;
  function roda() {
    fila = 0;
    if (!claro()) return;
    passa(doc.getElementById('app'));
    passa(doc.getElementById('dt394-drawer'));
    passa(doc.getElementById('wf-chat-panel'));
    passa(doc.getElementById('v4-bnav'));
  }
  function agenda() {
    if (fila || !claro()) return;
    fila = (root.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(roda);
  }
  function gancho() {
    if (typeof root.render0 !== 'function' || root.render0.__cl568) return;
    var prev = root.render0;
    var f = function () { var r = prev.apply(this, arguments); try { if (claro()) agenda(); } catch (e) { /* segue */ } return r; };
    Object.assign(f, prev); f.__cl568 = 1; root.render0 = f; // v1681
  }
  gancho();
  var _gInt = setInterval(function () { gancho(); if (root.render0 && root.render0.__cl568) clearInterval(_gInt); }, 1000);
  // v1374: coalesce mutações no próximo rAF (zero varredura síncrona por nó adicionado)
  // v1723: o que acabou de entrar é clareado antes de pintar. Esperar o quadro seguinte fazia os botões nascerem pretos e clarearem.
  new MutationObserver(function (lista) {
    if (!claro()) return;
    var onde = [];
    for (var i = 0; i < lista.length; i++) {
      var alvo = lista[i].addedNodes && lista[i].addedNodes.length && lista[i].target;
      if (alvo && alvo.isConnected && onde.indexOf(alvo) < 0) onde.push(alvo);
    }
    if (!onde.length) return;
    if (onde.length > 8) passa(doc.getElementById('app'));
    else for (var j = 0; j < onde.length; j++) if (!onde.some(function (o) { return o !== onde[j] && o.contains(onde[j]); })) passa(onde[j]);
    agenda();
  }).observe(doc.getElementById('app') || doc.body, { childList: true, subtree: true });
  new MutationObserver(function () { visto = new WeakMap(); vtx = new WeakSet(); agenda(); }).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-v427-tema'] });
  agenda();
  root.DiarioClaro568 = { roda: roda };
})(window, document);
;
/* === mercado-v565.js === */
/* v565 — Mercado: Terminal Grafite.
   Faixa de contexto (título da tela e selo de exemplo), item Panorama no menu "Mais",
   estado dos filtros para leitores de tela, avisos repetidos e travessão sem dado.
   Idempotente: compara antes de escrever no DOM; sem dado → "–". */
(function () {
  'use strict';
  var doc = document;
  doc.body.classList.add('mkt565');
  var TITULOS = { lab: 'Pulso', pn: 'Panorama', fl: 'Fluxo de opções', opc: 'Opções', rk: 'Altas e baixas' };
  var demo = /[?&]demo=1\b/.test(location.search);
  var agendado = 0;

  function sub() { try { return MKT.tab; } catch (e) { return ''; } }
  function setAttr(el, k, v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); }

  function faixa(m) {
    var ref = m.querySelector('#mkt549-mais') || m.querySelector('nav.m403-primary-tabs');
    if (!ref) return;
    var el = m.querySelector('#mkt565-ctx');
    if (!el) { el = doc.createElement('div'); el.id = 'mkt565-ctx'; }
    // só reposiciona se não estiver depois da referência (evita briga com outros módulos)
    // v811: âncora fora de .m403-section-header. Esse cabeçalho é reescrito por innerHTML
    // (02-carteira-e-terminal.js → V); inserir dentro dele criava um laço de ~120 trocas/s.
    var anchor = ref.closest('.m403-section-header') || ref;
    if (anchor.parentNode !== m) anchor = ref;
    if (el.parentNode !== m || el.previousElementSibling !== anchor && !(anchor.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) anchor.after(el);
    var t = TITULOS[sub()] || '';
    var html = '';
    if (t) html += '<button type="button" data-mkt565-voltar>‹ Mais</button><h2>' + t + '</h2>';
    if (demo) html += '<span class="mkt565-ex">EXEMPLO · dados fictícios</span>';
    var chave = t + '|' + (demo ? 1 : 0);
    if (el.getAttribute('data-k') !== chave) { el.innerHTML = html; el.setAttribute('data-k', chave); }
  }

  function menu(m) { /* v570: menu Mais só com Análises e Movimentos, insiders e fluxo (CSS). */ }

  function pressed(m) {
    m.querySelectorAll('button.btn[data-v]').forEach(function (b) { setAttr(b, 'aria-pressed', String(!b.classList.contains('s'))); });
    m.querySelectorAll('.cqtabs>button, .m406-switch-button').forEach(function (b) {
      setAttr(b, 'aria-pressed', String(b.classList.contains('on') || b.getAttribute('aria-selected') === 'true'));
    });
  }

  function dup(m) {
    m.querySelectorAll('.warn, .sm.am').forEach(function (n) {
      var eh = /^\s*Modo demonstrativo:/.test(n.textContent || '');
      if (n.classList.contains('mkt565-dup') !== eh) n.classList.toggle('mkt565-dup', eh);
    });
  }

  function travessao(m) {
    m.querySelectorAll('.sw9k b').forEach(function (b) {
      if (b.children.length === 0 && b.textContent.trim() === '—') b.textContent = '–';
    });
  }

  function run() {
    agendado = 0;
    var app = doc.querySelector('#app:not(.v503-fantasma)'); if (!app) return;
    var m = app.querySelector('.dt395-native-mercado');
    if (!m) return;
    if (!["cq","lab"].includes(sub())) faixa(m); menu(m); pressed(m); dup(m); travessao(m);
    // v572: Jornal pertence a Notícias (aba marcada é Notícias, não Mais).
    var jr = m.getAttribute('data-m403-sub') === 'jr';
    var nt = m.querySelector('nav.m403-primary-tabs [data-navroute="mercado:nt"]'), mais = m.querySelector('nav.m403-primary-tabs [data-mkt549="mais"]');
    if (nt) { nt.classList.toggle('on', jr || nt.classList.contains('on')); if (jr) nt.setAttribute('aria-current', 'page'); }
    if (mais && jr) { mais.classList.remove('on'); mais.removeAttribute('aria-current'); }
  }
  function agenda() { if (agendado) return; var em = false; try { em = tab === 'mercado'; } catch (e) { /* sem app */ } if (em) agendado = requestAnimationFrame(run); }

  doc.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    var ir = t.closest('[data-mkt565-ir]');
    if (ir && ir.closest('#app:not(.v503-fantasma)')) {
      try { MKT.tab = ir.getAttribute('data-mkt565-ir'); try { localStorage.setItem('diario-mkt-tab', MKT.tab); } catch (e) { /* sem storage */ } render(); scrollTo(0, 0); } catch (e) { /* sem app */ }
      return;
    }
    var v = t.closest('[data-mkt565-voltar]');
    if (v) { var mais = doc.querySelector('#app:not(.v503-fantasma) [data-mkt549="mais"]'); if (mais) mais.click(); }
  });

  new MutationObserver(agenda).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  if (window.TraderUI?.onRender) window.TraderUI.onRender('mercado-v565', run);
  doc.addEventListener('diario:render', run);
  window.Mercado565 = { run: run };
  agenda();
})();
;
/* === organizacao-v573.js === */
/* Gerado de src/navigation/organizacao-v573.js · SHA256 b5cfd902bca037487352c36cc401852817c1023ba1795b3c1a9a940a1ae2a386 */
(function(root,doc){"use strict";if(root.DiarioOrganizacao573)return;root.DiarioOrganizacao573=true;const $=(s,c=doc)=>c.querySelector(s),$$=(s,c=doc)=>[...c.querySelectorAll(s)];const app=()=>$("#app:not(.v503-fantasma)");const el=(tag,cls,txt)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};const SVG={home:"M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",dia:"M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",ops:"M4 8h13l-3-3M20 16H7l3 3",mercado:"M5 20V10M12 20V4M19 20v-7",estudos:"M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5",analises:"M4 19V5M4 19h16M7 14l4-4 4 2 5-7",term:"M3 5h18v12H3zM8 21h8M12 17v4",carteiras:"M3 7h18v12H3zM16 13h2M3 7l3-3h12l3 3",imposto:"M6 3h9l4 4v14H6zM9 12h6M9 16h6",mais:"M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4"};const ico=k=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SVG[k]}"/></svg>`;const GRUPOS=[["Principal",[["home","Início"],["dia","Rotina"],["ops","Trades"],["mercado","Mercado"],["analises","Research"],["estudos","Financial Academy"]]],["Ferramentas",[["term","Terminal"]]],["Mais",[["carteiras","Carteira"],["imposto","Imposto de renda"],["mais","Configurações"]]]];const css=`\nhtml body .org-grp{font-size:12px;font-weight:600;letter-spacing:0;text-transform:none;color:var(--ui-label,#64748B);margin:18px 12px 6px}\nhtml body .org-grp:first-child{margin-top:4px}\nhtml body .org-oculto,html body #dt394-market-search{display:none!important}\nhtml body #app #mkt565-ctx[data-k^="Análises"],html body #app #mkt565-ctx[data-k^="Fluxo de opções"]{display:none!important}\nhtml body .dt394-nav-list.org-buscando .org-grp{display:none}\n/* cabeçalho do celular em 1 linha */\n@media (max-width:760px){\n html body .dt393-topbar{flex-wrap:nowrap!important;min-height:56px!important;row-gap:0!important}\n html body.org-fora-inicio #dt393-global-head .dt393-brand{display:none!important}\n html body.org-fora-inicio #dt393-global-head .dt393-topbar .dt393-title.dt393-title{order:0!important;flex:1 1 auto!important;flex-basis:auto!important;font-size:20px!important;font-weight:700!important;color:#e8e6e1!important;padding-left:8px!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}\n}\n/* PC: barra lateral fixa */\n#org-side{display:none}\n@media (min-width:1100px){\n html body.org-side-on nav#org-side{display:flex!important;flex-direction:column;position:fixed;left:0;top:var(--org-top,0px);bottom:0;width:232px;padding:16px;gap:4px;overflow-y:auto;background:var(--ui-chrome,#0C0E14);border-right:1px solid var(--ui-card-line,rgba(255,255,255,.06));z-index:40;box-sizing:border-box}\n #org-side .org-brand{font-weight:700;font-size:15px;color:var(--ui-num,#fff);padding:4px 8px 10px}\n html body nav#org-side button{display:flex!important;align-items:center;gap:12px;height:40px!important;min-height:40px!important;margin:0!important;flex:none!important;padding:0 12px;border:0;border-radius:6px;background:none;color:#94A3B8;font:inherit;font-size:14px;text-align:left;cursor:pointer;width:100%}\n #org-side button:hover{background:var(--ui-sub,#181C28);color:var(--ui-title,#E2E8F0)}\n #org-side button.on{background:var(--ui-sub,#181C28);color:var(--ui-num,#fff);font-weight:600;box-shadow:inset 2px 0 0 var(--ui-accent,#F59E0B)}\n #org-side button.on svg{color:var(--ui-accent,#F59E0B)}\n html body.org-side-on{padding-left:232px!important}\n html body.org-side-on #dt393-global-head nav.dt394-quicknav.dt394-quicknav,html body.org-side-on .ms-mais{display:none!important}\n html body.org-side-on #dt393-global-head .dt393-brand{display:none!important}\n html body.org-side-on #dt393-global-head .dt393-topbar .dt393-title.dt393-title{border-left:0!important;padding-left:0!important;font-size:24px!important;color:#e8e6e1!important;max-width:none!important}\n html body.org-side-on #fabm,html body.org-side-on #fab{display:none!important}\n /* v607 — barra lateral retrátil */\n #org-side .org-brand{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}\n #org-side .org-brand>span{white-space:nowrap;overflow:hidden;min-width:0}\n html body nav#org-side button.org-colapsa{width:32px!important;height:32px!important;min-height:32px!important;flex:none!important;justify-content:center;padding:0!important;border-radius:4px;color:#8b8a86;font-size:16px;line-height:1}\n html body nav#org-side button.org-colapsa:hover{color:#D4A017;background:#181C26}\n html body nav#org-side{transition:width .18s ease}\n html body.org-side-on.org-side-mini nav#org-side{width:64px;padding:16px 8px;overflow-x:hidden}\n html body.org-side-term nav#org-side button.org-colapsa{display:none!important}\n html body.org-side-on.org-side-mini{padding-left:64px!important}\n html body.org-side-mini #org-side .org-brand{justify-content:center;padding:4px 0 8px}\n html body.org-side-mini #org-side .org-brand>span{display:none}\n html body.org-side-mini #org-side .org-grp{font-size:0;height:1px;margin:10px 8px;background:#1E232E;overflow:hidden}\n html body.org-side-mini nav#org-side button:not(.org-colapsa){justify-content:center;padding:0!important;gap:0}\n html body.org-side-mini nav#org-side button:not(.org-colapsa)>span{display:none}\n}\n/* Meu dia (modo simples): 1 nível — Antes / Durante / Depois */\nhtml body.modo-simples #app[data-tela=dia] .dt393-phase-inner{display:none!important}\nhtml body.modo-simples #app[data-ms-passo-atual] .v4-day>section.v4-card[data-ms-passo="1"]:has(.dt393-checklist){display:block!important}\nhtml body.modo-simples #app[data-tela=dia] #v508-falta .v508-grupo{display:none!important}\n@media (max-width:420px){html body .ms-passo{grid-template-rows:auto!important}html body .ms-passo b{grid-row:auto!important}}\n/* Operações: Hoje / Desempenho */\nhtml body #app[data-tela=ops] .v4-two:not(:has(>:nth-child(2))){grid-template-columns:1fr!important}\nhtml body #app[data-tela=stats] .v4-journal>section:has(.dt393-phase){display:none!important}\n/* v574: Histórico dentro de Operações */\nhtml body #app[data-tela=dia]:not(.org-hist) #v4-subnav .v4-secondary [data-v4p="3"]{display:none!important}\nhtml body #app.org-hist #v4-subnav .v4-secondary,html body #app.org-hist #ms-passos{display:none!important}\nhtml body #app[data-tela=stats] #v4-subnav .v4-secondary{flex-wrap:wrap!important;overflow:visible!important}\nhtml body #app[data-tela=ops] .v4-tools-head .v4-tabs button{flex:1 1 auto!important;width:auto!important}\n\n/* v575 — fase 4: espaçamento (8pt: 24 no PC, 16 no celular) */\nhtml body #app[data-tela=mercado] .m550-card{padding:24px!important}\nhtml body #app .v4-head h2{font-size:20px!important}\nhtml body #app .v4-sub{font-size:14px!important}\n@media (max-width:760px){\n html body #app#app:not(.v503-fantasma):not([data-tela=estudos]):not([data-tela=term]){padding-left:16px!important;padding-right:16px!important;padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))!important}\n html body #app .v4-card,html body #app[data-tela=mercado] .m550-card,html body #app .v4-tools-ws{padding:16px!important}\n}\nhtml body:not(.org-rolou) #btop{display:none!important}\n/* v575 — fase 5: Carteira com 4 abas; Análise IA e Histórico como botões */\nhtml body #app[data-tela=carteiras] .dt395-native-carteiras>.pro-subtabs{display:none!important}\n.org-pfextra{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 16px}\n.org-pfextra button{height:32px!important;min-height:32px!important;padding:0 12px!important;border-radius:999px!important;border:1px solid #2a2b2f!important;background:none!important;color:#cfcdc8!important;font-size:13px!important;width:auto!important;flex:none!important}\n.org-pfextra button.on{border-color:#d4a85a!important;color:#d4a85a!important}\nhtml body #app[data-tela=carteiras] .pftabs{flex-wrap:wrap!important;overflow:visible!important}\n\n/* v578/v954 — Áurea chat: tela cheia limpa no celular, rolagem única na conversa e compositor fixo sem sobreposição */\nhtml body #wf-chat-panel.wf-chat-panel:not([hidden]){display:flex!important;flex-direction:column!important;overflow:hidden!important}\nhtml body #wf-chat-panel[hidden]{display:none!important}\nhtml body #wf-chat-panel>header{flex:0 0 auto!important;z-index:2}\nhtml body #wf-chat-panel .wf-chat-history{flex:1 1 0%!important;min-height:0!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch;padding:14px 16px 20px!important;overscroll-behavior:contain}\nhtml body #wf-chat-panel .simple-questions{display:flex!important;gap:8px!important;overflow-x:auto!important;flex-wrap:nowrap!important;padding:8px 16px!important;margin:0!important;flex:0 0 auto!important}\nhtml body #wf-chat-panel .simple-questions>b{display:none!important}\nhtml body #wf-chat-panel .simple-questions button{flex:none!important;white-space:nowrap!important;width:auto!important;min-height:32px!important;height:32px!important;padding:0 12px!important;border-radius:999px!important;font-size:13px!important;margin:0!important}\nhtml body #wf-chat-panel:has(.wf-chat-history>:not(.wf-chat-empty)) .simple-questions{display:none!important}\nhtml body #wf-chat-panel:has(.wf-chat-history>:not(.wf-chat-empty)) .wf-chat-empty{display:none!important}\nhtml body #wf-chat-panel form{flex:0 0 auto!important;max-height:none!important;overflow:visible!important;background:var(--dt-s1,#141416)!important;border-top:1px solid var(--dt-line,rgba(255,255,255,.1))!important;padding:8px 12px calc(env(safe-area-inset-bottom,0px) + 10px)!important;position:relative;z-index:2}\nhtml[data-v427-tema="claro"] body #wf-chat-panel form{background:#FAF8F4!important;border-top-color:#DDD8CC!important}\nhtml body #wf-chat-panel .wf-chat-input-label{display:block!important;font-size:0!important;margin:0!important}\nhtml body #wf-chat-panel .wf-chat-input-label textarea{font-size:16px!important;min-height:44px!important;height:44px!important;max-height:92px!important;padding:10px 12px!important;margin:0!important;line-height:1.35!important;width:100%!important;box-sizing:border-box!important;resize:none}\nhtml body #wf-chat-panel .wf-chat-context-label{display:flex!important;align-items:center!important;gap:6px!important;font-size:11.5px!important;line-height:1.25!important;margin:0 0 6px!important;opacity:.85}\nhtml body #wf-chat-panel .wf-chat-context-label input{margin-top:0!important}\nhtml body #wf-chat-panel .wf-chat-actions{margin:6px 0 0!important;gap:8px!important}\nhtml body #wf-chat-panel .wf-chat-actions button{min-height:38px!important;padding:6px 14px!important}\nhtml body #wf-chat-panel form>small{display:none!important}\n@media (max-width:760px){\n html body #wf-chat-panel.wf-chat-panel:not([hidden]){position:fixed!important;inset:0!important;left:0!important;right:0!important;top:0!important;bottom:0!important;max-height:100dvh!important;height:100dvh!important;width:100%!important;border-radius:0!important;border:0!important;z-index:1000!important}\n html body #wf-chat-panel>header{padding:calc(env(safe-area-inset-top,0px) + 10px) 16px 10px!important}\n}\nhtml body #economista-flutuante:has(#wf-chat-panel:not([hidden])) .wf-chat-launcher{display:none!important}\n\n/* v1004 — Áurea: um único histórico rolável, compositor compacto fora da rolagem. */\nhtml:root body #wf-chat-panel.wf-chat-panel:not([hidden]){display:flex!important;flex-direction:column!important;box-sizing:border-box!important;overflow:hidden!important;min-height:0!important}\nhtml:root body #wf-chat-panel.wf-chat-panel:not([hidden])>header{flex:0 0 auto!important;position:relative!important}\nhtml:root body #wf-chat-panel.wf-chat-panel:not([hidden]) .wf-chat-history{flex:1 1 0%!important;height:0!important;min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;touch-action:pan-y}\nhtml:root body #wf-chat-panel.wf-chat-panel:not([hidden]) .wf-chat-status{flex:0 0 auto!important;max-height:60px!important;overflow-wrap:anywhere;font-size:12px}\nhtml:root body #wf-chat-panel.wf-chat-panel:not([hidden]) form{flex:0 0 auto!important;max-height:none!important;min-height:0!important;overflow:hidden!important;margin:0!important;position:relative!important;padding:7px 10px calc(env(safe-area-inset-bottom,0px) + 8px)!important}\nhtml:root body #wf-chat-panel .wf-chat-head-actions{display:flex!important;align-items:center;gap:6px;flex:none}\nhtml:root body #wf-chat-panel .wf-chat-head-actions button{display:grid!important;place-items:center;width:44px!important;min-width:44px!important;height:44px!important;padding:0!important}\nhtml:root body #wf-chat-panel .wf-chat-composer{display:flex;gap:6px;align-items:flex-end;min-width:0}\nhtml:root body #wf-chat-panel .wf-chat-input-label{flex:1 1 0%;min-width:0!important;margin:0!important}\nhtml:root body #wf-chat-panel .wf-chat-input-label textarea{font-size:16px!important;height:var(--wf-input-h,44px)!important;min-height:44px!important;max-height:92px!important;border-radius:22px!important;line-height:1.3!important;padding:10px 12px!important;display:block!important;overflow-y:auto!important}\nhtml:root body #wf-chat-panel .wf-chat-composer button{flex:0 0 44px!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;display:grid!important;place-items:center;padding:0!important;border-radius:50%!important;background:transparent!important;border:0!important}\nhtml:root body #wf-chat-panel .wf-chat-composer button[type=submit]{background:#c6a56b!important;color:#141414!important}\nhtml:root body #wf-chat-panel .wf-chat-context-label{font-size:11px!important;margin:0 0 5px!important;min-height:24px!important}\nhtml:root body #wf-chat-panel .wf-chat-context{max-height:48px!important;overflow:auto!important;margin:0 0 4px!important;font-size:11px!important}\nhtml:root body #wf-chat-panel .wf-chat-attachment[hidden],html:root body #wf-chat-panel input[type=file][hidden]{display:none!important}\nhtml:root body #wf-chat-panel .wf-chat-attachment{display:flex;align-items:center;gap:8px;border:1px solid var(--bd);border-radius:6px;padding:6px;margin:0 0 6px;max-height:76px;overflow:hidden}\nhtml:root body #wf-chat-panel .wf-chat-attachment img{width:58px;height:58px;object-fit:contain;border-radius:4px}\nhtml:root body #wf-chat-panel .wf-chat-attachment div{min-width:0;flex:1;font-size:12px}\nhtml:root body #wf-chat-panel .wf-chat-attachment small{display:block;font-size:10px;color:var(--mut)}\nhtml:root body #wf-chat-panel .wf-chat-attachment button{flex:none;width:44px;min-width:44px;height:44px;padding:0}\nhtml:root body #wf-chat-panel .wf-chat-sent-image{margin:5px 0;max-width:100%}\nhtml:root body #wf-chat-panel .wf-chat-sent-image img{display:block;max-width:100%;max-height:260px;object-fit:contain;border:1px solid var(--bd);border-radius:6px}\nhtml:root body #wf-chat-panel .wf-chat-parecer{padding:10px 0;border-top:1px solid var(--bd);overflow-wrap:anywhere}\nhtml:root body #wf-chat-panel .wf-chat-parecer>b{color:#c6a56b}\nhtml:root[data-v427-tema="claro"] body #wf-chat-panel .wf-chat-parecer>b{color:#856326}\n@media(max-width:760px){\n html:root body.dt414-chat-open #wf-chat-panel.wf-chat-panel:not([hidden]),html:root body #wf-chat-panel.wf-chat-panel:not([hidden]){position:fixed!important;inset:auto!important;top:var(--wf-chat-top,0px)!important;left:0!important;right:0!important;bottom:auto!important;width:100%!important;height:var(--wf-chat-vh,100dvh)!important;max-height:var(--wf-chat-vh,100dvh)!important;border:0!important;border-radius:0!important}\n html:root body.dt414-chat-open #wf-chat-panel.wf-chat-panel:not([hidden])>header,html:root body #wf-chat-panel.wf-chat-panel:not([hidden])>header{padding:calc(env(safe-area-inset-top,0px) + 6px) 10px 6px!important}\n}\n\n/* v579 — Mercado: Análises abre direto; Movimentos fortes só em Cotações; abas de Por modalidade sem cortar */\nhtml body #app[data-tela=mercado] :has(>[data-mkt549-ir]){display:none!important}\nhtml body #app[data-tela=mercado]:not(:has([data-navroute="mercado:cq"].on)) #v518-mov,html body #app[data-tela=mercado]:has([data-mkt549="mais"].mkt549-on) #v518-mov{display:none!important}\nhtml body #app[data-tela=ops] .v4-tools-head .v4-tabs{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important;overflow:visible!important}\nhtml body #app[data-tela=ops] .v4-tools-head .v4-tabs button{width:auto!important;min-width:0!important;padding:0 8px!important;font-size:13px!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}\n/* v574: Importar sem as abas de Configurações */\nhtml body #app[data-tela=import] .pro-subtabs{display:none!important}\nhtml body #app[data-tela=import] #dt414-back{margin-top:8px!important}\nhtml body #app[data-tela=import] .dt395-native-import>h1{font-size:20px!important;line-height:1.3!important;margin:24px 0 8px!important}\n\n`;const st=el("style");st.id="org-v573-css";st.textContent=css;doc.head.append(st);function menu(){const lista=$("#dt394-drawer .dt394-nav-list");if(!lista||lista.dataset.org573)return;const sec=r=>{const b=$(r==="mais"?'[data-dt414-go="mais"]':`[data-dt393-route="${r}"]`,lista);return b?.closest(".v420-menu-sec")||b};if(!sec("home")||!sec("mais"))return;lista.dataset.org573="1";for(const[nome,itens]of GRUPOS){lista.append(el("div","org-grp",nome));for(const[r]of itens){const s=sec(r);if(s)lista.append(s)}}const diario=sec("stats");if(diario){diario.classList.add("org-oculto");lista.append(diario)}const busca=$("#dt394-nav-search");busca?.addEventListener("input",()=>lista.classList.toggle("org-buscando",!!busca.value.trim()))}let side=null;function lateral(){if(!side){side=el("nav");side.id="org-side";side.setAttribute("aria-label","Navegação");const marca=el("div","org-brand");marca.append(el("span","","Diário de Trader"));const tg=el("button","org-colapsa");tg.type="button";marca.append(tg);const mini=()=>doc.body.classList.contains("org-side-mini");const rotulo=()=>{tg.textContent=mini()?"»":"«";tg.setAttribute("aria-label",mini()?"Expandir menu lateral":"Recolher menu lateral");tg.title=tg.getAttribute("aria-label");tg.setAttribute("aria-expanded",String(!mini()))};tg.addEventListener("click",()=>{const m=!mini();doc.body.classList.toggle("org-side-mini",m);try{root.localStorage.setItem("diario-org-side-mini",m?"1":"0")}catch{}rotulo();try{root.dispatchEvent(new Event("resize"))}catch{}});try{doc.body.classList.toggle("org-side-mini",root.localStorage.getItem("diario-org-side-mini")==="1")}catch{}rotulo();side.append(marca);for(const[nome,itens]of GRUPOS){side.append(el("div","org-grp",nome));for(const[r,t]of itens){const b=el("button");b.type="button";b.dataset.orgRota=r;if(r==="mais")b.dataset.dt414Go="mais";else b.dataset.dt393Route=r;b.innerHTML=ico(r)+"<span></span>";b.lastChild.textContent=t;b.title=t;b.setAttribute("aria-label",t);side.append(b)}}doc.body.append(side)}const largo=root.innerWidth>=1100,noTerm=app()?.dataset.tela==="term";doc.body.classList.toggle("org-side-on",largo);doc.body.classList.toggle("org-side-term",largo&&noTerm);if(largo&&noTerm)doc.body.classList.add("org-side-mini");else{try{doc.body.classList.toggle("org-side-mini",root.localStorage.getItem("diario-org-side-mini")==="1")}catch{}}const tape=largo&&$("#tape");const topo=tape&&getComputedStyle(tape).display!=="none"?Math.max(0,tape.getBoundingClientRect().bottom):0;if(side.style.getPropertyValue("--org-top")!==topo+"px")side.style.setProperty("--org-top",topo+"px");const a=app(),tela=a?.dataset.tela||"";const rota=tela==="stats"||tela==="rev"||DE_TRADES.has(tela)||tela==="import"||tela==="dia"&&modo==="hist"?"ops":tela;for(const b of $$("button",side)){const selected=b.dataset.orgRota===rota;b.classList.toggle("on",selected);if(selected)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}}const FASE={1:"pre",2:"during",3:"post"};function meuDia(a){if(!doc.body.classList.contains("modo-simples")||!a.querySelector(".v4-day"))return;const f=FASE[a.dataset.msPassoAtual];if(!f)return;const b=a.querySelector(`.dt393-phase-inner [data-dt393-action="checkphase"][data-phase="${f}"]`);if(b&&!b.classList.contains("active")&&a.dataset.org573Fase!==f){a.dataset.org573Fase=f;b.click()}else if(b?.classList.contains("active"))a.dataset.org573Fase=f}let modo=root.DiarioContexto?.get("ops.modo","dia")||"dia";let interno=false;root.DiarioOrganizacao={get modo(){return modo},get interno(){return interno},historico:irHistorico,reset(){modo="dia";root.DiarioContexto?.set("ops.modo",modo)}};const solta=e=>{if(!e.isTrusted)return;const t=e.target.closest?.("[data-dt393-route],[data-dt414-go],[data-org-hist]");if(t&&!t.dataset.orgHist){modo="dia";root.DiarioContexto?.set("ops.modo",modo)}};for(const ev of["pointerdown","click"])root.addEventListener(ev,solta,true);function irHistorico(){modo="hist";root.DiarioContexto?.set("ops.modo",modo);const b=$('#v4-bnav [data-dt393-route="dia"]')||$('[data-dt393-route="dia"]');interno=true;try{b?.click()}finally{interno=false}agenda()}function navOps(a,ativa){const velho=a.querySelector(":scope>.org-opsnav");if(velho&&velho.dataset.ativa===ativa)return;velho?.remove();const n=el("div","org-opsnav v4-tabs");n.setAttribute("role","tablist");n.dataset.ativa=ativa;for(const[r,t]of[["ops","Hoje"],["hist","Histórico"],["stats","Desempenho"]]){const b=el("button",r===ativa?"on":"",t);b.type="button";b.setAttribute("role","tab");b.setAttribute("aria-selected",String(r===ativa));if(r!==ativa){if(r==="hist"){b.dataset.orgHist="1";b.addEventListener("click",irHistorico)}else b.dataset.dt393Route=r}n.append(b)}a.prepend(n)}function historico(a){const hist=a.querySelector('#v4-subnav .v4-secondary [data-v4p="3"]'),dia=a.querySelector('#v4-subnav .v4-secondary [data-v4p="2"]');if(modo==="hist"){a.classList.add("org-hist");navOps(a,"hist");if(hist&&!hist.classList.contains("on"))hist.click();const t=$(".dt393-title");if(t&&t.textContent!=="Trades")t.textContent="Trades";const h=[...a.querySelectorAll("h1,h2,h3")].find(x=>[...x.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()==="Meu dia"));if(h)for(const n of h.childNodes)if(n.nodeType===3&&n.textContent.trim()==="Meu dia")n.textContent=n.textContent.replace("Meu dia","Histórico");for(const b of $$("#v4-bnav [data-dt393-route]"))b.classList.toggle("on",b.dataset.dt393Route==="ops")}else{a.classList.remove("org-hist");a.querySelector(":scope>.org-opsnav")?.remove();if(hist?.classList.contains("on")&&dia)dia.click()}}function operacoes(a){navOps(a,"ops");const ops=a.querySelector(".v4-page.v4-ops");if(!ops)return;const reg=[...ops.querySelectorAll(":scope>.v4-two>section")].find(s=>s.querySelector('[data-dt393-action="newtrade"]'));if(reg&&reg.parentElement!==ops){ops.prepend(reg);const h=reg.querySelector("h2 span");if(h)h.textContent="Registrar"}const imp=a.querySelector("[data-v563-import]");if(imp&&imp.textContent.trim()!=="Importar"){imp.textContent="Importar";imp.setAttribute("aria-label","Importar do Profit")}const ws=a.querySelector(".v4-tools-head h2 span");if(ws&&ws.textContent!=="Por modalidade")ws.textContent="Por modalidade"}const DE_TRADES=new Set(["trades","swing","opc","ativos","opfluxo","opcart","swbt","dtrpy"]);function tituloTrades(){const t=$(".dt393-title");if(t&&t.textContent!=="Trades")t.textContent="Trades"}function carteira(a){const tabs=a.querySelector(".pftabs");if(!tabs)return;let extra=tabs.nextElementSibling;if(!extra?.classList.contains("org-pfextra")){extra=el("div","org-pfextra");extra.setAttribute("role","tablist");extra.setAttribute("aria-label","Relatórios e histórico da carteira");tabs.after(extra)}const NOMES={"aba|ativos":"Ativos","aba|ia":"✦ Markowitz","aba|hist":"Histórico"};for(const k of["aba|ia","aba|hist"]){const b=tabs.querySelector(`[data-pf="${k}"]`);if(b)extra.append(b)}for(const[k,v]of Object.entries(NOMES)){const b=a.querySelector(`[data-pf="${k}"]`);const sp=b?.querySelector("span")||b;if(sp&&sp.textContent!==v)sp.textContent=v}}let agendado=false;function aplica(){agendado=false;try{const a=app();doc.body.classList.toggle("org-fora-inicio",!!a&&a.dataset.tela!=="home"&&!a.classList.contains("home-view"));if(a){const t=a.dataset.tela;if(t!=="dia")a.classList.remove("org-hist");if(t==="dia"){historico(a);meuDia(a)}else if(t==="ops"){operacoes(a);tituloTrades()}else if(t==="stats"||t==="rev"){navOps(a,"stats");tituloTrades()}else if(DE_TRADES.has(t)){navOps(a,"ops");tituloTrades()}else if(t==="carteiras")carteira(a)}menu();lateral()}catch(e){console.warn("[org v573]",e)}}const agenda=()=>{if(!agendado){agendado=true;requestAnimationFrame(aplica)}};doc.addEventListener("diario:render",aplica);doc.addEventListener("diario:contexto",()=>{modo=root.DiarioContexto?.get("ops.modo","dia")||"dia";aplica()});root.addEventListener("resize",agenda);root.addEventListener("click",e=>{const m=e.target.closest?.('#app [data-mkt549="mais"]');if(!m)return;const lab=$('#app:not(.v503-fantasma) [data-mkt549-ir="lab"]');if(!lab)return;e.preventDefault();e.stopImmediatePropagation();lab.click()},true);root.addEventListener("scroll",()=>doc.body.classList.toggle("org-rolou",root.scrollY>600),{passive:true});doc.readyState==="loading"?doc.addEventListener("DOMContentLoaded",agenda):agenda()})(window,document);
;
/* === relatorios-dados.js === */
/* Gerado de src/contracts/relatorios-dados.js · SHA256 a7ecc5c9d09303cc114fb7a22f3465682c42b838ee32be9a75e313cab98fc3b7 */
(function(w){"use strict";const snapshots=new Map;let account="";function freeze(value){if(value&&typeof value==="object"){Object.values(value).forEach(freeze);Object.freeze(value)}return value}function capture(kind,value){const uid=w.DiarioContexto?.owner()||"local";if(uid!==account){account=uid;snapshots.clear()}const raw=JSON.stringify(value),key=kind+":"+(value?.exec_id||value?.edicao_id||value?.id||value?.gerado||"atual"),previous=snapshots.get(key);if(previous?.raw===raw)return previous.value;const snap=freeze(w.DiarioDominios.snapshot(value,{tipo:kind,id:key,gerado:value?.gerado||value?.gerado_em||(new Date).toISOString()}));snapshots.set(key,{raw:raw,value:snap});while(snapshots.size>30)snapshots.delete(snapshots.keys().next().value);return snap}w.DiarioRelatorios={capture:capture,get size(){return snapshots.size}}})(window);
;
/* === fiscal-conferencia.js === */
/* Gerado de src/navigation/fiscal-conferencia.js · SHA256 cf6c7a19a9bfb4ed74f6305328c9e47aeb38ceda996989a29162ebfcc0726f25 */
(function(w,d){"use strict";const mesBR=m=>/^\d{4}-\d{2}$/.test(String(m||""))?String(m).slice(5,7)+"/"+String(m).slice(0,4):String(m||"");w.irCobertura=function(month){return w.DiarioDominios.fiscalCoverage(month,S.trades||[],S.ir?.notas||[],S.ir?.conferencia?.[month]||{})};function html(){const notes=S.ir?.notas||[],months=[...new Set([...notes.map(n=>String(n.d||"").slice(0,7)),...(S.trades||[]).map(t=>String(t.dtx||t.dt||"").slice(0,7))])].filter(m=>/^\d{4}-\d{2}$/.test(m)).sort().reverse().slice(0,12);return`<section class="card" id="ir-cobertura"><h2>Base da apuração</h2><p class="sm mut">Importar uma nota não confirma a cobertura do mês. A estimativa do diário e as notas importadas são bases independentes e não são somadas. Alíquotas e cálculos existentes foram preservados.</p>${months.map(m=>{const s=w.irCobertura(m);return`<div class="card"><b>${esc(mesBR(m))} · ${esc(s.estado)}</b><p class="sm">${s.notas} nota(s) · ${s.operacoes} operação(ões) no diário${s.semVinculo.length?" · "+s.semVinculo.length+" sem vínculo explícito a uma nota":""}</p>${s.notas&&!s.conferida?`<button class="btn s" type="button" data-ir-conferir="${m}">Ver cobertura e conferir</button>`:""}</div>`}).join("")||"<p>Importe as notas e confira o período antes de tratar valores como apuração conferida.</p>"}</section>`}let mesIsencao="";function barraIsencao(){const hoje=loc().slice(0,7),apuracoes=irCalc().out;const meses=[...new Set([hoje,...apuracoes.map(x=>x.m)])].sort().reverse();if(!meses.includes(mesIsencao))mesIsencao=hoje;const apuracao=apuracoes.find(x=>x.m===mesIsencao);const vendas=Math.max(0,Number(apuracao?.rows?.find(x=>x.k==="A")?.vendas||0));const restante=Math.max(0,2e4-vendas),acima=vendas>2e4;const percentual=Math.min(100,vendas/2e4*100);const cor=acima?"#EF4444":vendas>16e3?"#C9A66B":"#10B981";const opcoes=meses.map(m=>{const nome=new Date(m+"-15T12:00:00").toLocaleDateString("pt-BR",{month:"short",year:"numeric"});return'<option value="'+m+'"'+(m===mesIsencao?" selected":"")+">"+esc(nome)+"</option>"}).join("");return'<section aria-label="Isenção Swing Trade Ações" style="background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:8px;padding:12px;margin:0 0 12px;min-width:0">'+'<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px"><b style="font-size:13px">Isenção Swing Trade Ações (Teto R$ 20.000/mês)</b>'+'<label class="sm" style="display:flex;align-items:center;gap:6px">Mês <select data-ir-isencao-mes style="min-height:40px;min-width:180px;max-width:220px;font-variant-numeric:tabular-nums">'+opcoes+"</select></label></div>"+'<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;margin:8px 0;font-variant-numeric:tabular-nums;font-size:12px">'+"<span>Vendido no mês <b>"+money(vendas)+"</b></span><span>Margem isenta <b>"+money(restante)+"</b></span></div>"+'<div role="progressbar" aria-label="Vendas de ações à vista no mês em relação ao teto de R$ 20 mil" aria-valuemin="0" aria-valuemax="20000" aria-valuenow="'+Math.min(2e4,vendas)+'" style="height:7px;background:var(--bg);border:1px solid var(--bd);border-radius:4px;overflow:hidden">'+'<div style="height:100%;width:'+percentual.toFixed(2)+"%;background:"+cor+';border-radius:4px"></div></div>'+(acima?'<div class="sm" style="color:#EF4444;margin-top:6px">Teto ultrapassado: mês sem isenção nas vendas de ações à vista.</div>':"")+"</section>"}function blocoExterior(){const trades=Array.isArray(S.trades)?S.trades:[];const ano=String(mesIsencao||loc().slice(0,7)).slice(0,4);const mes=String(mesIsencao||loc().slice(0,7));const ehCripto=t=>/USDT$|USD$|^BTC|^ETH|^SOL|^BNB|^XRP/i.test(String(t?.ativo||""));const ehEua=t=>!ehCripto(t)&&/^[A-Z]{1,5}$/.test(String(t?.ativo||"").toUpperCase())&&!/^(WIN|WDO|IND|DOL|DI1)/i.test(String(t?.ativo||""));let pnlEua=0,nEua=0,vendasCr=0,pnlCr=0,nCr=0;for(const t of trades){const d=String(t.dtx||t.dt||"");const c=typeof calc==="function"?calc(t):{net:0};const net=Number(c?.net||0),vol=Math.abs(Number(t.exit||t.entry||0)*Number(t.qty||0));if(ehEua(t)&&d.slice(0,4)===ano){nEua++;pnlEua+=net}if(ehCripto(t)&&d.slice(0,7)===mes){nCr++;pnlCr+=net;if(Number(t.exit)>0)vendasCr+=vol}}const irEuaEst=pnlEua>0?pnlEua*.15:0;const pctCr=Math.min(100,vendasCr/35e3*100),corCr=vendasCr>35e3?"#EF4444":vendasCr>28e3?"#C9A66B":"#10B981";return'<section aria-label="Imposto Exterior e Cripto" style="background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:8px;padding:12px;margin:0 0 12px;min-width:0">'+'<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px"><b style="font-size:13px">Exterior (EUA · Lei 14.754) &amp; Criptomoedas</b><span class="sm mut">Ano '+esc(ano)+" · Mês "+esc(mesBR(mes))+"</span></div>"+'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:8px;font-size:12px">'+'<div style="padding:8px;border:1px solid var(--bd);border-radius:6px"><b>EUA · Ações/ETFs (15% anual)</b><div class="sm mut" style="margin:3px 0">Apuração anual na Declaração (sem isenção mensal de R$ 35k; compensa prejuízo no exterior).</div>'+"<div>Operações ("+esc(ano)+"): <b>"+nEua+"</b> · Resultado: <b>"+money(pnlEua)+"</b> · IR est. 15%: <b>"+money(irEuaEst)+"</b></div></div>"+'<div style="padding:8px;border:1px solid var(--bd);border-radius:6px"><b>Cripto · Isenção R$ 35.000/mês (BR)</b><div class="sm mut" style="margin:3px 0">Corretoras nacionais isentas até R$ 35k vendidos/mês; corretoras no exterior seguem 15% anual (Lei 14.754).</div>'+"<div>Vendido ("+esc(mesBR(mes))+"): <b>"+money(vendasCr)+"</b> ("+nCr+" op.) · Resultado: <b>"+money(pnlCr)+"</b></div>"+'<div style="height:6px;background:var(--bg);border:1px solid var(--bd);border-radius:4px;overflow:hidden;margin-top:5px"><div style="height:100%;width:'+pctCr.toFixed(1)+"%;background:"+corCr+'"></div></div></div>'+"</div></section>"}d.addEventListener("change",e=>{const campo=e.target.closest?.("[data-ir-isencao-mes]");if(campo){mesIsencao=campo.value;render()}});const original=vImposto;vImposto=function(){const result=original.apply(this,arguments);if((w.VW?.IR||VW.IR||"ap")!=="ap")return result;const marca="\x3c!--ir-painel-fim--\x3e";return barraIsencao()+blocoExterior()+(result.includes(marca)?result.replace(marca,marca+html()):html()+result)};d.addEventListener("click",e=>{const b=e.target.closest("[data-ir-conferir],[data-ir-confirmar]");if(!b)return;e.preventDefault();if(b.dataset.irConferir){const month=b.dataset.irConferir,notes=(S.ir?.notas||[]).filter(n=>String(n.d).slice(0,7)===month),trades=(S.trades||[]).filter(t=>String(t.dtx||t.dt||"").slice(0,7)===month);const dialog=d.createElement("dialog");dialog.className="wf-dialog";dialog.innerHTML=`<h2>Conferir ${esc(mesBR(month))}</h2><p>Compare com suas notas e extratos completos do mês. A confirmação é uma declaração sua de cobertura, não uma validação tributária automática.</p><h3>Notas importadas</h3><ul>${notes.map(n=>`<li>${esc(n.d)} · ${esc(n.cor||n.corretora||"Corretora não informada")} · ${esc(n.id||n.numero||"Sem número")}</li>`).join("")}</ul><h3>Operações no diário</h3><ul>${trades.map(t=>`<li>${esc(String(t.dtx||t.dt).slice(0,10))} · ${esc(t.ativo)} · ${esc(t.qty)} unidade(s)</li>`).join("")}</ul><label><input type="checkbox" id="ir-declaracao"> Conferi que todas as operações e custos do mês estão nas notas importadas.</label><p class="sm">Uma nova importação ou edição invalida esta confirmação.</p><div class="wf-actions"><button class="btn" type="button" data-ir-confirmar="${month}" disabled>Confirmar cobertura do mês</button><button class="btn s" type="button" data-ir-fechar>Voltar</button></div>`;dialog.addEventListener("close",()=>dialog.remove());dialog.querySelector("#ir-declaracao").addEventListener("change",event=>dialog.querySelector("[data-ir-confirmar]").disabled=!event.target.checked);dialog.querySelector("[data-ir-fechar]").onclick=()=>dialog.close();d.body.append(dialog);dialog.showModal();return}const month=b.dataset.irConfirmar,dialog=b.closest("dialog");if(!dialog?.querySelector("#ir-declaracao")?.checked)return;const state=w.irCobertura(month);if(!state.notas)return;S.ir??={};S.ir.conferencia??={};S.ir.conferencia[month]={fingerprint:state.fingerprint,conferido_em:(new Date).toISOString(),por:"declaracao_usuario"};save();dialog.close();render()})})(window,document);
;
