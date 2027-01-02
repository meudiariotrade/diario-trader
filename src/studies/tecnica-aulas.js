/* Estudos > Aulas, extensão isolada; sem escrita no servidor ou substituição de aulas. */
;(function(){
'use strict';
const T=window.TecnicaPratica,E=T.escape,names=['Contexto','Gatilho de Entrada','Stop Técnico','Alvo Projetado'];
let aulaSubaba='tradicionais',selected=null,step=0,visual=false,playing=false,loading=false,status='',owner='',progress={},storageOK=true,run=0,controller=null,audio=null,objectURL='',utterance=null,bridgeFailed=false,videoFailed=false,film=null,videoFormat='16x9';
const active=()=>typeof tab!=='undefined'&&tab==='estudos'&&typeof ESV!=='undefined'&&ESV==='aul';
const currentOwner=()=>typeof SESS!=='undefined'&&SESS?.uid?String(SESS.uid):'visitante';
const key=()=>`diario:tecnica-pratica:v1:${owner}`;
function readOwner(){const next=currentOwner();if(next===owner)return;stop();owner=next;selected=null;visual=false;step=0;progress={};try{const p=JSON.parse(localStorage.getItem(key())||'{}');if(p&&typeof p==='object'&&!Array.isArray(p))progress=p;for(const l of T.lessons){const r=progress[l.id];if(!r||typeof r!=='object')continue;r.answers=Array.isArray(r.answers)?r.answers.map(a=>Number.isInteger(a)&&a>=0&&a<3?a:null):[];r.viewed=Array.isArray(r.viewed)?r.viewed.filter(s=>Number.isInteger(s)&&s>=0&&s<=3):[];}storageOK=true;}catch{storageOK=false;}}
function save(){try{localStorage.setItem(key(),JSON.stringify(progress));storageOK=true;}catch{storageOK=false;}}
function record(l){let r=progress[l.id];if(!r||typeof r!=='object'||!Array.isArray(r.answers))r=progress[l.id]={step:0,answers:[],viewed:[]};if(!Array.isArray(r.viewed))r.viewed=[];return r;}
function passed(l){const r=progress[l.id];return !!r&&l.questions.every((q,i)=>r.answers?.[i]===q.answer)&&[0,1,2,3].every(s=>r.viewed?.includes(s));}
function asset(name){return 'avatar-'+name;}
const FS_SVG='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" style="vertical-align:-2px;margin-right:5px"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>';
function mentor(){const image=visual?asset('mentor-chart.png'):asset('mentor.png');return `<aside class="tp-mentor ${visual?'tp-pip':''} ${playing?'tp-speaking':''}" aria-label="Avatar Mentor"><div class="tp-mentor-halo" aria-hidden="true"></div><img src="${image}" alt="Mentor 3D ${visual?'apontando para um gráfico':'no estúdio de podcast'}" data-tp-image="1"><div class="tp-avatar-fallback" hidden><b>MENTOR</b><span>Acompanhe o gráfico e o roteiro da aula</span></div>${(playing||visual)&&!videoFailed?`<video data-tp-video="1" src="${asset('talking.mp4')}" autoplay loop muted playsinline preload="none" aria-label="Gestos do mentor"></video>`:''}<small>${playing?'Mentor narrando':loading?'Preparando voz':'Mentor 3D'}</small></aside>`;}
/* v870: modo palco 16:9 split-screen — gráfico vetorial animado à esquerda + cards de regras com spotlight dourado à direita,
 * legendas com termos destacados, timeline clicável por capítulos e controles na paleta champanhe. */
let telaCheia=false,modoQuadro='figura';
function frases(t){return String(t||'').split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(Boolean)}
function highlight(t){return window.AulaAnimada?.destacarTermos?window.AulaAnimada.destacarTermos(t):E(t)}
function regrasDaEtapa(l){
 const v=l?.visuals?.[step];
 if(v&&Array.isArray(v.items)&&v.items.length)return v.items.slice(0,4);
 const fs=frases(l?.stages?.[step]||'');
 return fs.length?fs.slice(0,4):['Observe a estrutura principal de tendência.','Aguarde confirmação no gatilho antes de entrar.','Defina o stop técnico na zona de invalidação.'];
}
function player(l){
 const figs=window.MentorFiguras?.pronta(l);if(!figs&&window.MentorFiguras&&l.pdf)window.MentorFiguras.todas(l).then(()=>{if(active()&&selected===l.id&&visual)paint()}).catch(()=>{});
 const fig=figs?.[step],usaFig=fig&&modoQuadro==='figura',temFig=!!figs?.some(Boolean);
 const svgGraf=l.pdf&&window.AulaAnimada?.palcoVetorial?window.AulaAnimada.palcoVetorial(l.stageNames?.[step]||l.title,step):T.chart(l,step);
 const quadro=usaFig?`<figure class="tp-fig"><img src="${fig.url}" alt="Figura do seu PDF, página ${E(fig.pagina)}"></figure>`:`<div class="tp-chart">${svgGraf}</div>`;
 const regras=regrasDaEtapa(l);
 const cardsRegras=`<aside class="tp-rules" aria-label="Regras da etapa"><div class="tp-rules-hd">Regras-chave · Etapa ${step+1}</div>${regras.map((r,i)=>`<div class="tp-rule ${i===0?'on':''}" data-tp-rule="${i}"><span class="tp-rnum">0${i+1}</span><p>${highlight(r)}</p></div>`).join('')}</aside>`;
 const fs=frases(l.roteiroVoz?.etapas?.[step]||l.stages[step]),primeira=highlight(fs[0]||'');
 const caps=(l.stageNames||names).map((n,i)=>`<button type="button" class="tp-cap ${i<step?'done':''} ${i===step?'on':''}" data-tp-step="${i}" aria-current="${i===step?'step':'false'}"><span>${i+1}</span><small>${E(n)}</small></button>`).join('');
 return `<div class="tp-player ${telaCheia?'tp-fs':''} ${playing?'tocando':''}" data-tp-player="1"><div class="tp-prog" aria-hidden="true"><i style="width:${((step+0.15)/4*100).toFixed(1)}%"></i></div>
 <div class="tp-ptop">${usaFig?`<span class="tp-tag">Figura do PDF · pág. ${E(fig.pagina)}</span>`:'<span class="tp-tag">Palco vetorial 60fps</span>'}<span class="tp-wave ${playing?'on':''}" aria-label="${playing?'Mentor falando':'Mentor em áudio'}">${'<i></i>'.repeat(12)}<b>${playing?'Narrando':'Mentor em áudio'}</b></span></div>
 <div class="tp-stage tp-split"><div class="tp-split-left">${quadro}</div>${cardsRegras}</div>
 <div class="tp-legenda" aria-live="polite"><b>${step+1}. ${E((l.stageNames||names)[step])}</b><span data-tp-frase>${playing||loading?primeira:highlight(l.stages[step]||'')}</span></div>
 <div class="tp-chapters" role="navigation" aria-label="Capítulos da aula">${caps}</div>
 <div class="tp-pctl"><button type="button" class="tp-pri" data-tp-action="${playing||loading?'pause':'listen'}">${playing||loading?'❚❚ Pausar':'▶ Ouvir'}</button><button type="button" data-tp-action="prev" ${step===0?'disabled':''} aria-label="Etapa anterior">←</button><button type="button" data-tp-action="next" ${step===3?'disabled':''} aria-label="Próxima etapa">→</button>${temFig?`<button type="button" data-tp-action="quadro">${modoQuadro==='figura'?'Ver gráfico':'Figura do PDF'}</button>`:figs===null&&l.pdf?'<span class="tp-pinfo">Buscando figuras…</span>':''}<button type="button" data-tp-action="tela">${telaCheia?'✕ Sair da tela cheia':FS_SVG+'Tela cheia'}</button></div></div>`;
}
function catalog(){
 const lessons=T.lessons.filter(l=>l.pdf),done=lessons.filter(passed).length;
 return `<header class="tp-head"><span>MENTOR 3D · AULAS CRIADAS COM SEUS PDFs</span><h2>Minhas aulas do Mentor</h2><p>Suas aulas geradas a partir dos PDFs enviados. O histórico é exclusivo da sua conta; nenhuma lição demonstrativa aparece aqui.</p></header>`+
 (lessons.length?`<div class="tp-progress"><progress max="${lessons.length}" value="${done}" aria-label="Progresso das minhas aulas"></progress><b>${done}/${lessons.length} concluídas</b></div><div class="tp-modules" aria-label="Minhas aulas geradas">${lessons.map(l=>`<div class="tp-row-wrap"><button type="button" data-tp-lesson="${E(l.id)}" class="tp-lesson-row"><span>${passed(l)?'✓ ':''}${E(l.title)}</span><small>${progress[l.id]?.answers?.filter(Number.isInteger).length||0}/3 respostas · ${l.minutes||3} min</small></button><button type="button" class="tp-del" data-tp-del="${E(l.id)}" aria-label="Apagar a aula ${E(l.title)}">Apagar</button></div>`).join('')}</div>`:
 '<div class="tp-empty" role="status"><strong>Nenhuma aula gerada ainda</strong><p>Use o gerador abaixo para enviar um PDF, escolher até 150 páginas e criar sua primeira aula com o Mentor 3D.</p></div>');
}

function quiz(l){const r=record(l);return `<section class="tp-check" aria-label="Mini-check de fixação"><h3>Mini-check de fixação</h3><p>Três perguntas. O feedback aparece ao responder; você pode tentar novamente.</p>${l.questions.map((q,i)=>{const a=r.answers[i],answered=Number.isInteger(a)&&a>=0&&a<q.options.length,ok=a===q.answer;return `<fieldset><legend>${i+1}. ${E(q.q)}</legend>${q.options.map((o,j)=>`<label class="${answered&&a===j?(ok?'tp-correct':'tp-wrong'):''}"><input type="radio" name="tp-${l.id}-${i}" data-tp-question="${i}" value="${j}" ${answered&&a===j?'checked':''}>${E(o)}</label>`).join('')}<p class="tp-feedback" data-tp-feedback="${i}" role="status">${answered?(ok?'Correto. ':'Reveja. ')+E(q.why):''}</p></fieldset>`;}).join('')}<p class="tp-result" role="status">${passed(l)?'✓ Lição concluída: quatro etapas vistas e três respostas corretas.':`Etapas vistas: ${[0,1,2,3].filter(s=>r.viewed.includes(s)).length}/4 · Acertos: ${l.questions.filter((q,i)=>r.answers[i]===q.answer).length}/3`}</p></section>`;}
function bridgeDetails(){return `<details class="tp-bridge" ${film?'open':''}><summary>Vídeo com voz neural · Ponte Vídeo</summary><p>Os vídeos ficam no IndexedDB. No PC, a ponte local entrega o MP4 sem Supabase. No iPhone, importe o arquivo/backup; a ponte do PC não é acessível por 127.0.0.1 do iPhone.</p><div class="tp-controls">${['16x9','9x16','1x1'].map(f=>`<button type="button" data-tp-film="${f}">Assistir ${f.replace('x',':')}</button>`).join('')}</div><div class="tp-controls"><label>Formato<select data-tp-film-format><option value="16x9">16:9</option><option value="9x16">9:16</option><option value="1x1">1:1</option></select></label><label>Importar MP4<input type="file" data-tp-film-file accept=".mp4,video/mp4"></label><button type="button" data-tp-generate>Gerar vídeo na ponte do PC</button><button type="button" data-tp-film-migrate>Migrar vídeo antigo da nuvem</button></div>${film?`<video class="tp-full-video" data-tp-film-player controls playsinline preload="none" src="${E(film)}" aria-label="Videoaula narrada da trilha"></video><button type="button" data-tp-action="close-film">Fechar vídeo</button>`:''}<p>Ouvir Aula utiliza exclusivamente a voz configurada na Ponte Vídeo do PC. Sem substituição pela voz do navegador.</p></details>`;}
async function salvarVideoLocal(chave,blob,meta){
 const store=window.EstudosLocal;
 if(typeof store?.put!=='function')return false;
 try{await store.put('mentor-video',chave,blob,meta);return true;}
 catch{return false;}
}
async function openFilm(format,fromCloud=false){
 stop();const token=run,l=T.lessons.find(l=>l.id===selected);if(!l)return;
 if(typeof SESS==='undefined'||!SESS?.uid){status='Entre na sua conta para assistir ao vídeo da ponte.';paint();return;}
 videoFormat=format;status='Buscando vídeo neste aparelho…';loading=true;paint();
 const localKey=(l.videoId||'tecnica-v1-'+l.id)+'-'+format;
 try{const cached=await window.EstudosLocal?.get('mentor-video',localKey);if(token!==run)return;if(cached?.blob?.size){film=URL.createObjectURL(cached.blob);loading=false;status='Vídeo carregado do aparelho.';paint();return;}}catch{}
 if(!fromCloud){
  // No PC o servidor vinculado somente à interface de loopback serve mídia diretamente.
  // iPhone usa importação MP4/backup: 127.0.0.1 no iPhone NÃO acessa o PC.
  const source='http://127.0.0.1:8766/video/'+encodeURIComponent(localKey)+'.mp4';
  try{
   const ctl=new AbortController(),ttl=setTimeout(()=>ctl.abort(),3500);
   let response;
   try{response=await fetch(source,{method:'GET',signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'});}
   finally{clearTimeout(ttl);}
   if(response?.ok&&/^video\/mp4/i.test(response.headers?.get('content-type')||'')){
    const bytes=Number(response.headers.get('content-length')||0);
    if(bytes>350*1024*1024)throw Error('MP4 muito grande para armazenar no aparelho.');
    const data=await response.blob();
    if(!data.size||data.size>350*1024*1024)throw Error('MP4 inválido ou grande demais.');
    if(token!==run||currentOwner()!==owner||!active())return;
    const salvo=await salvarVideoLocal(localKey,data,{formato:format,aula:l.id,origem:'ponte-local'});
    film=URL.createObjectURL(data);loading=false;
    status=salvo?'Vídeo recebido diretamente da ponte do PC e salvo neste aparelho.':'Vídeo disponível nesta sessão; armazenamento local indisponível.';paint();return;
   }
  }catch{}
  if(token!==run)return;
  loading=false;status='Sem vídeo local. No PC, ligue o servidor da ponte; no iPhone, importe o MP4 ou um backup JSON.';paint();return;
 }
 const ctl=controller=new AbortController(),timeout=setTimeout(()=>ctl.abort(),10000);
 try{
  await tok();if(token!==run||currentOwner()!==owner)return;
  const c=cfg(),path=encodeURIComponent(SESS.uid)+'/'+(l.videoId||'tecnica-v1-'+l.id)+'-'+format+'.mp4';
  const res=await fetch(c.url+'/storage/v1/object/sign/aulas-videos/'+path,{method:'POST',headers:{'Content-Type':'application/json',apikey:c.key,Authorization:'Bearer '+SESS.at},body:JSON.stringify({expiresIn:3600}),signal:ctl.signal});
  const data=await res.json();if(token!==run||currentOwner()!==owner||!active())return;
  if(!res.ok||!data.signedURL)throw Error('missing');
  const url=new URL(c.url+'/storage/v1'+data.signedURL);
  if(url.origin!==new URL(c.url).origin||!url.pathname.startsWith('/storage/v1/object/sign/aulas-videos/'+path))throw Error('invalid');
  const dataVideo=await fetch(url.href,{signal:ctl.signal});if(!dataVideo.ok)throw Error('Falha na migração do vídeo.');
   const blob=await dataVideo.blob();if(!blob.size||blob.size>350*1024*1024)throw Error('Vídeo inválido ou muito grande.');
   const salvo=await salvarVideoLocal(localKey,blob,{formato:format,aula:l.id});if(token!==run)return;
   film=URL.createObjectURL(blob);loading=false;
   status=salvo?'Vídeo migrado. Agora ficará no aparelho.':'Vídeo disponível nesta sessão; armazenamento local indisponível.';paint();
 }catch{if(token!==run)return;loading=false;status='Vídeo ainda indisponível neste formato. Para o iPhone, importe o arquivo MP4 do PC; não é enviado ao Supabase. O áudio somente será reproduzido pela ponte de voz configurada no PC.';paint();}
 finally{clearTimeout(timeout);if(controller===ctl)controller=null;}
}
async function gerarVideoNaPonte(){
 const l=T.lessons.find(x=>x.id===selected);if(!l?.pdf){status='Escolha uma aula do Mentor criada a partir de PDF.';paint();return;}
 const formato=videoFormat,base='http://127.0.0.1:8766';
 status='Enviando apenas o roteiro à ponte local do PC…';paint();
 try{
  const id=String(l.videoId||l.id),aula={id,roteiro:{mentor:l}};
  const res=await fetch(base+'/aula',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({aula,formato}),credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6500)});
  if(!res.ok)throw Error('Ponte local não recebeu a aula.');
  status='Roteiro entregue ao PC. A ponte está gerando o MP4 localmente; toque em Assistir depois de terminar.';paint();
 }catch{
  status='Ponte local não encontrada. No PC, abra INICIAR SERVIDOR LOCAL.bat ou LIGAR AUTOMATICO.bat.';paint();
 }
}
function lesson(l){const idx=T.lessons.indexOf(l),r=record(l);const previewSvg=window.AulaAnimada?.palcoVetorial?window.AulaAnimada.palcoVetorial(l.title,step):T.chart(l,step);return `<header class="tp-head"><button type="button" data-tp-action="catalog">← Todas as lições</button><button type="button" class="tp-del" data-tp-del="${E(l.id)}">Apagar aula</button><span>ANÁLISE TÉCNICA NA PRÁTICA · ${idx+1}/${T.lessons.length}</span><h2 tabindex="-1" id="tp-title">${E(l.title)}</h2><p>${l.minutes||3} min de leitura · ${E(T.modules.find(m=>m.id===l.module).reference)}</p></header><div class="tp-class ${visual?'tp-visual':''}"><div class="tp-main"><p class="tp-summary">${E(l.summary)}</p><div class="tp-controls"><button type="button" class="tp-pri" data-tp-action="listen" ${loading?'disabled':''}>${loading?'Preparando…':playing?'Reiniciar etapa':visual?'Ouvir etapa':'▶ Ouvir Aula'}</button><button type="button" data-tp-action="pause" ${!playing&&!loading?'disabled':''}>Pausar</button><button type="button" data-tp-action="visual">${visual?'Voltar à abertura':'Explorar o exemplo'}</button></div><p class="tp-status" role="status" aria-live="polite">${E(status)}</p>${visual?`${player(l)}<details class="tp-script"><summary>Texto completo da etapa</summary><p>${E(l.stages[step])}</p></details>`:`<div class="tp-open-stage"><div class="tp-chart">${previewSvg}</div><p class="tp-intro">Ouça a explicação com etapas sincronizadas ou explore o palco interativo no seu ritmo. Os níveis de preço são didáticos e não representam uma operação em andamento.</p></div>`}</div>${visual?'':mentor()}</div>${visual?quiz(l):''}<div class="tp-footer"><button type="button" data-tp-lesson="${T.lessons[Math.max(0,idx-1)].id}" ${idx===0?'disabled':''}>← Lição anterior</button><button type="button" data-tp-lesson="${T.lessons[Math.min(T.lessons.length-1,idx+1)].id}" ${idx===T.lessons.length-1?'disabled':''}>Próxima lição →</button></div>${bridgeDetails()}<p class="tp-note">${l.pdf?'Aula gerada a partir do PDF selecionado. Confira o conteúdo com o material original.':'Exemplo autoral hipotético, inspirado em conceitos clássicos. Não reproduz uma página do livro.'} ${!storageOK?'O navegador bloqueou o armazenamento: progresso somente nesta sessão.':''}</p>`;}
function markup(){readOwner();const pdfControls=T.pdfControls?.()||'',voiceControls=T.voiceControls?.()||'';const l=T.lessons.find(l=>l.id===selected&&l.pdf);return `<section id="tp-root" class="tp-root ${visual&&l?'tp-is-visual':''}" aria-label="Aulas geradas pelo Mentor 3D">${l?lesson(l)+voiceControls+pdfControls:pdfControls+catalog()+voiceControls}</section>`;}
/* v1843: carga que termina no meio do toque trocava o botão debaixo do dedo, e o toque se perdia. O desenho espera soltar.
   Quem estava digitando continua no mesmo campo, no mesmo ponto do texto. */
let apertado=false,pendente=null,soltando=0;
const soltar=()=>{clearTimeout(soltando);apertado=false;const f=pendente;pendente=null;if(!f||disposed)return;if(f.tudo&&typeof render==='function')render();else paint(f.focus);};
document.addEventListener('pointerdown',e=>{apertado=!!e.target.closest?.('#tp-root');},true);
document.addEventListener('click',()=>{apertado=false;if(pendente)setTimeout(soltar,0);},true);
for(const ev of ['pointerup','pointercancel'])window.addEventListener(ev,()=>{if(apertado){clearTimeout(soltando);soltando=setTimeout(soltar,120);}},true); // no iPhone o clique chega um pouco depois de soltar
window.addEventListener('blur',()=>{if(apertado)soltar();});
const campoEm=root=>{const el=document.activeElement;if(!el||!root.contains(el)||!el.matches('input,textarea,select')||el.type==='file')return null;const at=[...el.attributes].find(x=>x.name.startsWith('data-tp-'));if(!at)return null;let ini=null,fim=null;try{ini=el.selectionStart;fim=el.selectionEnd;}catch{}return {sel:'#tp-root ['+at.name+(at.value?'="'+CSS.escape(at.value)+'"':'')+']',valor:el.value,ini,fim};};
const campoVolta=c=>{const el=c&&document.querySelector(c.sel);if(!el||el.disabled)return;if(el.value!==c.valor&&el.type!=='checkbox'&&el.tagName!=='SELECT')el.value=c.valor;el.focus({preventScroll:true});if(c.ini!=null)try{el.setSelectionRange(c.ini,c.fim);}catch{}};
function paint(focus=false){const root=document.getElementById('tp-root');if(!root||!active())return;
 if(apertado){pendente={...pendente,focus:focus||!!pendente?.focus};return;}
 pendente=null;const campo=focus?null:campoEm(root);
 // Conserva o elemento <video> com seus buffers ao atualizar controles,
 // evitando repetir os downloads de vários MB a cada repaint.
 const oldPlayer=root.querySelector('[data-tp-film-player]');
 const keepPlayer=oldPlayer&&film&&oldPlayer.getAttribute('src')===film;
 if(keepPlayer)oldPlayer.remove();
 /* v1689: o PDF já escolhido continua no campo quando a tela se refaz */
 const oldPdf=root.querySelector('[data-tp-pdf-file]');
 root.outerHTML=markup();
 const novoPdf=oldPdf?.files?.length&&document.querySelector('#tp-root [data-tp-pdf-file]');if(novoPdf){oldPdf.disabled=novoPdf.disabled;novoPdf.replaceWith(oldPdf);}
 if(keepPlayer)document.querySelector('#tp-root [data-tp-film-player]')?.replaceWith(oldPlayer);
 campoVolta(campo);
 // v862: em tela cheia o quadro vai para o <body>, acima do topo e da barra inferior do app.
 document.getElementById('tp-fs-host')?.remove();
 if(telaCheia){const pl=document.querySelector('#tp-root .tp-player');if(pl){const h=document.createElement('div');h.id='tp-fs-host';h.appendChild(pl);document.body.appendChild(h)}}
 const v=document.querySelector('#tp-root [data-tp-video],#tp-fs-host [data-tp-video]');if(v){v.muted=true;v.defaultMuted=true;}if(v)v.play().catch(()=>{videoFailed=true;v.remove();});dock();animarEtapa();if(focus)document.getElementById('tp-title')?.focus({preventScroll:true});}
/* v854: gráfico da etapa desenhado em sequência (motion graphics), retomando do ponto certo a cada redesenho. */
let chaveAnim='';
function animarEtapa(){try{const l=T.lessons.find(x=>x.id===selected),svg=document.querySelector('#tp-root .tp-chart svg,#tp-fs-host .tp-chart svg');if(!l||!svg||!window.AulaAnimada)return;
 const k=l.id+':'+step;if(k!==chaveAnim){window.AulaAnimada.reiniciar(k);chaveAnim=k}window.AulaAnimada.tocar(svg,k)}catch{}}
function dock(){const root=document.getElementById('tp-root'),mentor=root?.querySelector('.tp-pip');if(!root||!mentor)return;const rect=root.getBoundingClientRect();root.style.setProperty('--tp-right',Math.max(16,window.innerWidth-rect.right+16)+'px');mentor.style.visibility=window.innerWidth>=1000&&(rect.bottom<110||rect.top>window.innerHeight-80)?'hidden':'';}
let dockFrame=0;function scheduleDock(){if(dockFrame)return;dockFrame=requestAnimationFrame(()=>{dockFrame=0;dock();});}
window.addEventListener('scroll',scheduleDock,{passive:true});window.addEventListener('resize',scheduleDock,{passive:true});
/* v870: o avatar reage à própria voz (Web Audio API) — ondas de voz ao redor do avatar + spotlight nos cards de regras. */
let actx=null,raf=0;
function prepararAudio(){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume?.().catch(()=>{})}catch{}}
function acompanhar(a){
 const l=T.lessons.find(x=>x.id===selected);const fs=frases(l?.roteiroVoz?.etapas?.[step]||l?.stages?.[step]);
 const tam=fs.map(f=>Math.max(1,f.length)),tot=tam.reduce((x,y)=>x+y,0)||1,marcos=[];let acc=0;for(const t of tam){marcos.push(acc/tot);acc+=t}
 let atual=-1;const st=step;
 a.addEventListener('timeupdate',()=>{if(audio!==a)return;const f=a.duration>0?a.currentTime/a.duration:0;
  const raiz=document.querySelector('#tp-fs-host .tp-player,#tp-root .tp-player');if(!raiz)return;
  const bar=raiz.querySelector('.tp-prog i');if(bar)bar.style.width=(((st+f)/4)*100).toFixed(1)+'%';
  const rules=raiz.querySelectorAll('[data-tp-rule]');
  if(rules.length){const rIdx=Math.min(rules.length-1,Math.floor(f*rules.length));rules.forEach((el,idx)=>el.classList.toggle('on',idx===rIdx));}
  let i=0;while(i+1<marcos.length&&f>=marcos[i+1])i++;if(i!==atual){atual=i;const el=raiz.querySelector('[data-tp-frase]');if(el)el.innerHTML=highlight(fs[i]||'')}});
}
function reagir(a){cancelAnimationFrame(raf);try{if(typeof a?.addEventListener==='function')acompanhar(a)}catch{}try{if(!actx||actx.state!=='running')return;
 const src=actx.createMediaElementSource(a),an=actx.createAnalyser();an.fftSize=64;an.smoothingTimeConstant=.72;src.connect(an);an.connect(actx.destination);
 const buf=new Uint8Array(an.frequencyBinCount);
 const loop=()=>{if(audio!==a)return;an.getByteFrequencyData(buf);
  const wave=document.querySelector('#tp-fs-host .tp-wave,#tp-root .tp-wave');wave?.classList.add('ao-vivo');const bars=wave?wave.querySelectorAll('i'):[];
  let sum=0;
  bars.forEach((el,k)=>{const v=buf[Math.min(buf.length-1,2+k)]/255;sum+=v;el.style.transform='scaleY('+(0.15+v*0.85).toFixed(3)+')'});
  const lvl=bars.length?(sum/bars.length):0;
  const mEl=document.querySelector('#tp-root .tp-mentor');if(mEl)mEl.style.setProperty('--tp-level',lvl.toFixed(3));
  raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop);}catch{}}
function releaseAudio(){cancelAnimationFrame(raf);document.querySelectorAll('.tp-wave i').forEach(el=>el.style.transform='');if(audio){audio.onended=audio.onerror=audio.onplaying=audio.onpause=null;audio.pause();audio.removeAttribute('src');audio.load();audio=null;}if(objectURL){URL.revokeObjectURL(objectURL);objectURL='';}}
function stop(){document.querySelector('#tp-root [data-tp-video]')?.pause();const player=document.querySelector('#tp-root [data-tp-film-player]');if(player){player.pause();player.removeAttribute('src');player.load();}if(film?.startsWith('blob:'))URL.revokeObjectURL(film);film=null;run++;controller?.abort();controller=null;releaseAudio();if(utterance){utterance.onend=utterance.onerror=utterance.onstart=null;window.speechSynthesis?.cancel();utterance=null;}playing=false;loading=false;}
function mark(){const l=T.lessons.find(l=>l.id===selected);if(!l||!visual)return;const r=record(l);r.step=step;if(!r.viewed.includes(step))r.viewed.push(step);save();}
function validEndpoint(s){try{const u=new URL(s);if(u.username||u.password||u.hash)return false;return ['http:','https:'].includes(u.protocol);}catch{return false;}}
function vozChave(l,etapa,texto){
 let h=2166136261;
 for(let i=0;i<texto.length;i++){h^=texto.charCodeAt(i);h=Math.imul(h,16777619);}
 return 'diario:mentor-voz:v706:'+currentOwner()+':'+l.id+':'+etapa+':'+(h>>>0).toString(16);
}
async function vozCacheLer(chave){
 if(typeof idb!=='function')return null;
 try{const b=await idb('kv','get',chave);return b instanceof Blob&&b.size>0?b:null;}catch{return null;}
}
async function vozCacheSalvar(chave,blob){
 if(typeof idb!=='function'||blob.size>10*1024*1024)return;
 try{await idb('kv','put',blob,chave);}catch{}
}
const PONTE_LOCAL_VOZ='http://127.0.0.1:8766/voz',VOZ_BORDA='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/voz';let fonteVoz='';
function iosAparelho(){return /iPad|iPhone|iPod/.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function pedacosVoz(t){const out=[];let cur='';for(const f of String(t).split(/(?<=[.!?;:])\s+/)){if((cur+' '+f).length>1800&&cur){out.push(cur);cur=f}else cur=cur?cur+' '+f:f}if(cur)out.push(cur);return out.flatMap(x=>x.length>2400?x.match(/[\s\S]{1,2400}/g):[x])}
async function juntarWav(partes){const bs=await Promise.all(partes.map(b=>b.arrayBuffer().then(x=>new Uint8Array(x))));const dados=bs.map(b=>b.slice(44)),n=dados.reduce((s,d)=>s+d.length,0),out=new Uint8Array(44+n);out.set(bs[0].slice(0,44),0);const v=new DataView(out.buffer);v.setUint32(4,36+n,true);v.setUint32(40,n,true);let o=44;for(const d of dados){out.set(d,o);o+=d.length}return new Blob([out],{type:'audio/wav'})}
function configuredBridge(){let stored='';try{stored=localStorage.getItem('diario:ponte-video:voz-url')||'';}catch{}const candidate=window.DIARIO_PONTE_VIDEO?.vozUrl||stored;return candidate&&validEndpoint(candidate)?candidate:'';}
function finishScene(token){if(token!==run||!active()||currentOwner()!==owner)return;playing=false;loading=false;utterance=null;releaseAudio();if(step<3){step++;mark();paint();speak();}else{status='Narração concluída. Responda ao mini-check abaixo.';paint();}}
async function speak(){
 const l=T.lessons.find(l=>l.id===selected);if(!l||!active())return;
 stop();bridgeFailed=false;const token=run;visual=true;loading=true;status='Preparando narração da etapa…';window.AulaAnimada?.reiniciar(l.id+':'+step);chaveAnim=l.id+':'+step;mark();paint();
 const text=T.normalizarTextoParaVoz(`${step+1}. ${(l.stageNames||names)[step]}. ${l.roteiroVoz?.etapas?.[step]||l.stages[step]}`);
 const key=vozChave(l,step,text),endpoint=configuredBridge();
 let blob=await vozCacheLer(key);if(token!==run)return;
 // v860: ordem das fontes de voz — ponte configurada → ponte local do PC (127.0.0.1, só no computador)
 // → voz neural na borda Cloudflare (funciona no iPhone, sem a ponte). Sempre a mesma voz neural, nunca robótica.
 if(!blob){
  const fontes=[];
  if(endpoint)fontes.push({url:endpoint,post:true,ms:15000});
  if(!iosAparelho()&&endpoint!==PONTE_LOCAL_VOZ)fontes.push({url:PONTE_LOCAL_VOZ,post:true,ms:15000});
  fontes.push({borda:true,ms:120000});
  for(const f of fontes){
   const ctl=controller=new AbortController(),timeout=setTimeout(()=>ctl.abort(),f.ms);
   try{
    let partes=[];
    if(f.borda){for(const pedaco of pedacosVoz(text)){
      const tk=(typeof SESS!=='undefined'&&SESS?.at)||'';const res=await fetch(VOZ_BORDA+'?t='+encodeURIComponent(pedaco)+'&v=Charon',{headers:tk?{Authorization:'Bearer '+tk}:{},signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!res.ok||!/^audio\//i.test(res.headers.get('content-type')||''))throw Error('Voz da borda indisponível');
      partes.push(await res.blob());}}
    else{const res=await fetch(f.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,lang:'pt-BR',lesson_id:l.id,stage:step}),signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
     if(!res.ok||!/^audio\//i.test(res.headers.get('content-type')||''))throw Error('Resposta de áudio inválida');
     partes=[await res.blob()];}
    blob=partes.length>1&&/wav/i.test(partes[0].type||'')?await juntarWav(partes):new Blob(partes,{type:partes[0]?.type||'audio/mpeg'});if(!blob.size||blob.size>30*1024*1024)throw Error('Áudio vazio ou grande demais');
    if(token!==run)return;
    fonteVoz=f.borda?'voz por IA (Cloudflare)':'Ponte Vídeo do PC';
    await vozCacheSalvar(key,blob);break;
   }catch{if(token!==run)return;releaseAudio();bridgeFailed=true;blob=null;}
   finally{clearTimeout(timeout);if(controller===ctl)controller=null;}
  }
 }
 if(blob&&token===run){
  try{
   objectURL=URL.createObjectURL(blob);audio=new Audio(objectURL);audio.preload='auto';reagir(audio);
   audio.onplaying=()=>{if(token!==run)return;playing=true;loading=false;status='Narrando'+(fonteVoz?' · '+fonteVoz:' · áudio salvo neste aparelho')+'.';fonteVoz='';paint();};
   audio.onpause=()=>{if(token!==run||!playing)return;playing=false;status='Áudio pausado. Toque em Ouvir etapa para reiniciá-la.';paint();};
   audio.onended=()=>finishScene(token);
   audio.onerror=()=>{if(token!==run)return;releaseAudio();bridgeFailed=true;playing=false;loading=false;status='Áudio da ponte interrompido. Confira a ponte no PC e tente novamente.';paint();};
   await audio.play();return;
  }catch{if(token!==run)return;releaseAudio();bridgeFailed=true;}
 }
 loading=false;playing=false;
 status='Não consegui gerar a voz agora (sem internet ou serviço de voz fora do ar). Tente de novo em instantes; áudios já ouvidos tocam offline.';
 paint();
}
function aulasTabs(){return `<div class="tp-aulas-nav" role="tablist" aria-label="Tipos de aulas"><button type="button" role="tab" data-tp-aula-sub="tradicionais" aria-selected="${aulaSubaba==='tradicionais'}" class="${aulaSubaba==='tradicionais'?'on':''}">Aulas Tradicionais</button><button type="button" role="tab" data-tp-aula-sub="mentor" aria-selected="${aulaSubaba==='mentor'}" class="${aulaSubaba==='mentor'?'on':''}">Mentor 3D</button></div>`;}
const previous=typeof vEstudos==='function'?vEstudos:null;
if(previous)vEstudos=function(){
 const html=previous.apply(this,arguments);
 if(!active())return html;
 const nav=aulasTabs();
 // Montagem exclusiva: a sub-aba não selecionada não fica escondida no DOM.
 if(aulaSubaba==='mentor')return '<h1>Estudos</h1>'+nav+markup();
 return /<h1[^>]*>Estudos<\/h1>/.test(html)?html.replace(/<h1[^>]*>Estudos<\/h1>/,s=>s+nav):nav+html;
};
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-tp-aula-sub]');
 if(!b||!active())return;
 e.preventDefault();e.stopImmediatePropagation();
 const next=b.dataset.tpAulaSub;
 if(!['tradicionais','mentor'].includes(next)||next===aulaSubaba)return;
 stop();document.dispatchEvent(new Event('au-study-pause'));aulaSubaba=next;selected=null;visual=false;status='';
 if(typeof render==='function')render();
},true);
document.addEventListener('click',e=>{
 const b=e.target.closest?.('#tp-root button,#tp-fs-host button');if(!b||!active())return;if(b.dataset.tpDict||b.dataset.tpPdf||b.dataset.tpBackup||b.closest('[data-tp-pdf-form]'))return;e.preventDefault();e.stopPropagation();readOwner();
 if(b.hasAttribute('data-tp-generate')){document.dispatchEvent(new Event('au-study-pause'));gerarVideoNaPonte();return;}
 if(b.dataset.tpFilm){document.dispatchEvent(new Event('au-study-pause'));openFilm(b.dataset.tpFilm);return;}
 if(b.hasAttribute('data-tp-film-migrate')){document.dispatchEvent(new Event('au-study-pause'));openFilm(videoFormat,true);return;}
 if(b.dataset.tpLesson){stop();selected=b.dataset.tpLesson;step=0;visual=false;status='';bridgeFailed=false;paint(true);document.getElementById('tp-root')?.scrollIntoView({block:'start'});return;}
 if(b.dataset.tpDel){const id=b.dataset.tpDel,l=T.lessons.find(x=>x.id===id);if(!l||!confirm('Apagar a aula “'+l.title+'” deste aparelho? As figuras e vídeos dela também saem. Não dá para desfazer.'))return;stop();if(selected===id){selected=null;visual=false}T.pdf?.remover(id).then(()=>{status='Aula apagada.';paint()}).catch(err=>{status=err.message;paint()});return;}
 if(b.hasAttribute('data-tp-step')){stop();step=Number(b.dataset.tpStep);status='';mark();paint();return;}
 switch(b.dataset.tpAction){
 case 'close-film':stop();status='Vídeo fechado.';paint();break;
 case 'catalog':stop();selected=null;visual=false;telaCheia=false;document.getElementById('tp-fs-host')?.remove();document.body.classList.remove('tp-fs-on');status='';paint();break;
 case 'listen':prepararAudio();document.dispatchEvent(new Event('au-study-pause'));speak();break;
 case 'pause':stop();status='Pausado. Ouvir etapa reinicia a etapa atual.';paint();break;
 case 'visual':stop();visual=!visual;telaCheia=false;document.body.classList.remove('tp-fs-on');status='';mark();paint();break;
 case 'quadro':modoQuadro=modoQuadro==='figura'?'grafico':'figura';paint();break;
 case 'tela':telaCheia=!telaCheia;document.body.classList.toggle('tp-fs-on',telaCheia);if(telaCheia){try{screen.orientation?.lock?.('landscape').catch(()=>{})}catch{}}else{try{screen.orientation?.unlock?.()}catch{}}paint();break;
 case 'prev':case 'next':stop();step=Math.max(0,Math.min(3,step+(b.dataset.tpAction==='next'?1:-1)));status='';mark();paint();break;

 }
},true);
document.addEventListener('change',e=>{const el=e.target.closest?.('#tp-root [data-tp-film-format],#tp-root [data-tp-film-file]');if(!el||!active())return;
 if(el.matches('[data-tp-film-format]')){videoFormat=el.value;return;}
 const f=el.files?.[0],l=T.lessons.find(l=>l.id===selected);if(!l||!f)return;
 if(f.size>350*1024*1024||!(/\.mp4$/i.test(f.name)||f.type==='video/mp4')){status='Escolha MP4 até 350 MB.';paint();return;}
 const format=videoFormat;status='Salvando vídeo no aparelho…';paint();
 window.EstudosLocal?.put('mentor-video',(l.videoId||'tecnica-v1-'+l.id)+'-'+format,f,{nome:f.name,formato:format,aula:l.id}).then(()=>openFilm(format)).catch(err=>{status=err.message;paint();});
});
document.addEventListener('change',e=>{
 const el=e.target.closest?.('#tp-root [data-tp-question]');if(!el||!active())return;
 readOwner();const l=T.lessons.find(l=>l.id===selected);if(!l)return;
 const i=Number(el.dataset.tpQuestion),answer=Number(el.value);if(!l.questions[i]||!Number.isInteger(answer)||answer<0||answer>2)return;
 record(l).answers[i]=answer;save();
 const field=el.closest('fieldset'),q=l.questions[i];field.querySelectorAll('label').forEach(label=>label.classList.remove('tp-correct','tp-wrong'));el.closest('label').classList.add(answer===q.answer?'tp-correct':'tp-wrong');field.querySelector('.tp-feedback').textContent=(answer===q.answer?'Correto. ':'Reveja. ')+q.why;
 const r=record(l);document.querySelector('#tp-root .tp-result').textContent=passed(l)?'✓ Lição concluída: quatro etapas vistas e três respostas corretas.':`Etapas vistas: ${[0,1,2,3].filter(s=>r.viewed.includes(s)).length}/4 · Acertos: ${l.questions.filter((q,i)=>r.answers[i]===q.answer).length}/3`;
});
document.addEventListener('error',e=>{
 const el=e.target;if(!el.closest?.('#tp-root'))return;
 if(el.matches('[data-tp-image]')){el.hidden=true;const fallback=el.parentElement.querySelector('.tp-avatar-fallback');if(fallback)fallback.hidden=false;}
 if(el.matches('[data-tp-film-player]')){status='Não foi possível reproduzir o vídeo. Consulte novamente para renovar o acesso.';stop();paint();}
 if(el.matches('[data-tp-video]')){videoFailed=true;el.remove();}
},true);
// A desmontagem da aba e a troca de conta cancelam áudio, fetch e gestos imediatamente.
const observer=new MutationObserver(()=>{if(telaCheia&&(!active()||!document.getElementById('tp-root'))){telaCheia=false;document.body.classList.remove('tp-fs-on');document.getElementById('tp-fs-host')?.remove()}if((playing||loading||film)&&(!active()||!document.getElementById('tp-root')||currentOwner()!==owner)){stop();status='';}if(currentOwner()!==owner&&document.getElementById('tp-root')&&active()){readOwner();paint();}});observer.observe(document.body,{childList:true,subtree:true});
document.addEventListener('visibilitychange',()=>{if(film)return;if(document.hidden&&(playing||loading)){stop();status='Pausado ao sair da tela. Ouvir etapa reinicia a etapa atual.';paint();}});
window.addEventListener('pagehide',()=>stop());
// Evita duas narrações simultâneas ao abrir uma aula antiga.
document.addEventListener('click',e=>{if(e.target.closest?.('[data-auopen]')&&(playing||loading||film)){stop();status='Pausado ao abrir outra aula.';paint();}},true);
// A lista antiga sincroniza a cada 30 s e chama render(). Não desmontar mídia
// da mesma conta/aba; a lista atualizada aparecerá ao fechar o vídeo ou sair.
const previousRender=typeof render==='function'?render:null;
let disposed=false;
function renderWithPlayback(){
 if(!disposed&&(playing||loading||film)){
  if(active()&&currentOwner()===owner&&document.getElementById('tp-root'))return;
  stop();
 }
 const raiz=!disposed&&active()&&document.getElementById('tp-root');
 if(raiz&&apertado&&currentOwner()===owner){pendente={...pendente,tudo:1};return;}
 const campo=raiz?campoEm(raiz):null,r=previousRender?.apply(this,arguments);campoVolta(campo);return r;
}
if(previousRender)render=renderWithPlayback;
T.view={markup,stop,refresh:paint,isMediaActive:()=>!!(playing||loading||film),dispose(){disposed=true;T.pdf?.dispose();stop();if(typeof render==='function'&&render===renderWithPlayback)render=previousRender;observer.disconnect();cancelAnimationFrame(dockFrame);window.removeEventListener('scroll',scheduleDock);window.removeEventListener('resize',scheduleDock);}};
})();
