/* v1080 — Central de Aprendizado, etapas 3 a 5.
 * - Economia na prática: notícias e agenda reais (cache público da Cloudflare) viram estudo com
 *   fatos x interpretações x hipóteses, cenários condicionais e antes/durante/depois.
 * - Estúdio de conhecimento: pergunta ou texto → material (mapa, slides, cards, cenários, linha do tempo,
 *   flashcards, questionário), com nível, edição, aprofundamento e biblioteca pessoal.
 * - Livros do Cérebro IA: aulas por obra e por tópico, só com os trechos da biblioteca do usuário.
 * - Compartilhamento: PNG (9:16, 1:1, 4:5, 16:9), PDF e link com acesso revogável.
 * IA só por ação explícita (Cérebro na Cloudflare, roteador com fallback). Cada material é guardado
 * (área privada na Cloudflare + cópia no aparelho para uso offline) e não é gerado de novo.
 * Nada novo no Supabase; sem timers ou polling; fetch com AbortController.
 */
;(function(w,d){
'use strict';
if(!d||w.CentralPratica)return;
const K=()=>w.CentralAprendizado&&w.CentralAprendizado.kit;
const SYNC='https://diario-sync.lucianosilva43567.workers.dev';
const CF='https://diario-trader.lucianosilva43567.workers.dev';
const APP='https://meudiariotrade.github.io/diario-trader/';
const MATERIAL='https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/material-estudo';
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=(n,s)=>K()?K().ic(n,s):'';
const ST={cardEstilo:'auto',cardDraft:null,editorial:{data:null},modo:'estudo',praticaModo:'estudo',praticaCardFmt:'retrato',panoramaPublico:null,secao:'criar',academia:{trilha:'todos',aula:null},material:null,voltar:null,aba:'resumo',slide:0,flash:0,virado:false,quiz:{},editar:false,carregando:'',erro:'',
 noticias:null,agenda:null,praticaEm:0,obras:null,indice:null,links:null,nivel:'ini',formato:'Mapa mental',aprofundar:''};
let ctrl=null;
const owner=()=>{try{return typeof SESS!=='undefined'&&SESS&&SESS.uid?String(SESS.uid):'local'}catch(_){return 'local'}};
let donoEstado=owner();
function verificarTitular(){const atual=owner();if(donoEstado===atual)return false;donoEstado=atual;ctrl?.abort();Object.assign(ST,{praticaCardFmt:'retrato',cardEstilo:'auto',cardDraft:null,material:null,voltar:null,indice:null,obras:null,links:null,imagem:null,quiz:{},erro:'',carregando:'',editar:false,aba:'resumo',editorial:{data:null},academia:{trilha:'todos',aula:null},secao:'criar'});return true}
const logado=()=>{try{return typeof SESS!=='undefined'&&!!(SESS&&SESS.at)}catch(_){return false}};
async function token(){if(!logado())throw Error('Entre na sua conta para usar esta função.');try{if(typeof tok==='function')await tok()}catch(_){}return SESS.at}
const txt=(x,n)=>String(x==null?'':x).replace(/\s+/g,' ').trim().slice(0,n);
const arr=(x,n)=>Array.isArray(x)?x.slice(0,n):[];
const FORMATOS=['Mapa mental','Slides','Cards educativos','Infográfico','Resumo ilustrado','Flashcards','Questionário','Linha do tempo','Mapa de cenários'];
const NIVEIS=[['ini','Iniciante'],['int','Intermediário'],['adv','Avançado']];
const TIPOS={noticia:'Notícia explicada',evento:'Evento econômico',livro:'Aula do livro',estudio:'Estúdio'};

/* ---------- normalização e validação do material ---------- */
function normaliza(v,meta){
 v=v&&typeof v==='object'?v:{};
 const m={id:meta.id||'',titulo:txt(v.titulo,140)||'Material de estudo',tipo:meta.tipo||'estudio',nivel:meta.nivel||'ini',criado:meta.criado||new Date().toISOString(),
  origem:{tema:txt(meta.tema,200),obra:txt(meta.obra,160),fonte:txt(meta.fonte,120),data:txt(meta.data,40),link:/^https:\/\//.test(meta.link||'')?txt(meta.link,400):''},
  publicacao:String(v.publicacao||'').trim().slice(0,6000),resumo:txt(v.resumo,1400),fatos:arr(v.fatos,10).map(x=>txt(x,320)).filter(Boolean),interpretacoes:arr(v.interpretacoes,8).map(x=>txt(x,320)).filter(Boolean),
  hipoteses:arr(v.hipoteses,8).map(x=>txt(x,320)).filter(Boolean),
  conceitos:arr(v.conceitos,12).map(c=>Array.isArray(c)?[txt(c[0],60),txt(c[1],260)]:[txt(c&&c.termo,60),txt(c&&c.definicao,260)]).filter(c=>c[0]&&c[1]),
  slides:arr(v.slides,12).map(s=>{
   if(!s||typeof s!=='object')return null;
   const o={titulo:txt(s.titulo,90),texto:txt(s.texto,520)};
   if(s.layout)o.layout=txt(s.layout,24);
   if(s.kicker)o.kicker=txt(s.kicker,40);
   if(Array.isArray(s.pilares)){const p=s.pilares.slice(0,4).map(x=>({titulo:txt(x&&x.titulo,60),detalhe:txt(x&&x.detalhe,180),cor:txt(x&&x.cor,16)})).filter(x=>x.titulo||x.detalhe);if(p.length)o.pilares=p}
   if(Array.isArray(s.fluxo)){const f=s.fluxo.slice(0,5).map(x=>txt(x,80)).filter(Boolean);if(f.length>=2)o.fluxo=f}
   if(s.matriz&&Array.isArray(s.matriz.linhas)){const ls=s.matriz.linhas.slice(0,5).map(l=>({item:txt(l&&l.item,50),esq:txt(l&&l.esq,120),dir:txt(l&&l.dir,120)})).filter(l=>l.item&&(l.esq||l.dir));if(ls.length)o.matriz={esq_titulo:txt(s.matriz.esq_titulo,50)||'Cenário A',dir_titulo:txt(s.matriz.dir_titulo,50)||'Cenário B',linhas:ls}}
   if(s.destaque)o.destaque=txt(s.destaque,180);
   if(s.aprofundamento)o.aprofundamento=txt(s.aprofundamento,600);
   return (o.titulo||o.texto||o.pilares||o.fluxo||o.matriz)?o:null;
  }).filter(Boolean),
  cenarios:arr(v.cenarios,4).map(c=>({nome:txt(c&&c.nome,80),condicao:txt(c&&c.condicao,260),efeitos:txt(c&&c.efeitos,320),invalidacao:txt(c&&c.invalidacao,220)})).filter(c=>c.nome&&(c.condicao||c.efeitos)),
  impactos:arr(v.impactos,8).map(i=>({mercado:txt(i&&i.mercado,40),efeito:txt(i&&i.efeito,260)})).filter(i=>i.mercado&&i.efeito),
  observar:arr(v.observar,8).map(x=>txt(x,240)).filter(Boolean),antes:txt(v.antes,700),durante:txt(v.durante,700),depois:txt(v.depois,700),
  linha:arr(v.linha_do_tempo||v.linha,12).map(l=>({quando:txt(l&&l.quando,40),fato:txt(l&&l.fato,240)})).filter(l=>l.fato),
  flash:arr(v.flash,8).map(f=>Array.isArray(f)?[txt(f[0],200),txt(f[1],320)]:[txt(f&&f.pergunta,200),txt(f&&f.resposta,320)]).filter(f=>f[0]&&f[1]),
  quiz:arr(v.quiz,6).map(q=>{if(Array.isArray(q))return q;const al=arr(q&&q.alternativas,5).map(a=>txt(a,160));const c=Number(q&&q.correta);return [txt(q&&q.pergunta,260),al,c,txt(q&&q.explicacao,320)]})
   .filter(q=>q[0]&&Array.isArray(q[1])&&q[1].length>=2&&q[1].every(Boolean)&&Number.isInteger(q[2])&&q[2]>=0&&q[2]<q[1].length),
  lacunas:txt(v.lacunas,400),fontes:arr(meta.fontes||v.fontes,8).map(x=>txt(x,120)).filter(Boolean),editado:!!v.editado};
 // v1110: cada ramo = [título, subtítulo, explicação, subtópicos [[nome, definição]]] — mapa em dois níveis e guia por ramo.
 const itens=x=>arr(x,12).map(f=>Array.isArray(f)?[txt(f[0],50),txt(f[1],240)]:[txt(f&&(f.nome||f.termo||f.titulo),50),txt(f&&(f.definicao||f.explicacao||f.sub),240)]).filter(f=>f[0]).slice(0,12);
 const ramos=(v.mapa&&Array.isArray(v.mapa.ramos)?v.mapa.ramos:[]).map(r=>Array.isArray(r)?[txt(r[0],40),txt(r[1],70),txt(r[2],520),itens(r[3])]:[txt(r&&r.titulo,40),txt(r&&r.sub,70),txt(r&&(r.explicacao||r.descricao),520),itens(r&&(r.itens||r.filhos||r.subtopicos))]).filter(r=>r[0]).slice(0,8);
 m.mapa={centro:txt(v.mapa&&v.mapa.centro,40)||m.titulo.slice(0,40),ramos:ramos.length>=3?ramos:m.conceitos.slice(0,6).map(c=>[c[0],c[1].slice(0,68),c[1],[]])};
 // Materiais antigos sem explicação: usa só o que o próprio material já traz (glossário com o mesmo nome).
 const chave=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,'').trim();
 for(const r of m.mapa.ramos){if(r[2])continue;const k=chave(r[0]);const c=m.conceitos.find(c=>{const n=chave(c[0]);return n&&k&&(n===k||n.includes(k)||k.includes(n))});if(c)r[2]=c[1]}
 if(!m.slides.length){m.slides=[{titulo:m.titulo,texto:m.resumo}].concat(m.fatos.slice(0,3).map(f=>({titulo:'Fato',texto:f})));}
 return m;
}
/* v1110: guia do mapa — cada ramo explicado, com os subtópicos definidos (nada fora do material). */
function guiaMapa(m){
 const R=m.mapa.ramos||[];if(!R.length)return '';
 const faltam=R.filter(r=>!r[2]&&!(r[3]||[]).length).length;
 return '<section class="cp-guia" aria-label="Guia do mapa"><h3>Guia do mapa: '+esc(m.mapa.centro)+'</h3>'+
  '<p class="ca-nota">Leia do centro para fora: cada ramo é uma parte do tema; os itens à direita detalham o ramo.</p>'+
  R.map((r,i)=>'<details class="cp-ramo"'+(i===0?' open':'')+'><summary><span class="cp-ramo-n">'+(i+1)+'</span><b>'+esc(r[0])+'</b>'+(r[1]?'<small>'+esc(r[1])+'</small>':'')+'</summary>'+
   (r[2]?'<p>'+esc(r[2])+'</p>':'')+
   ((r[3]||[]).length?'<dl>'+r[3].map(f=>'<dt>'+esc(f[0])+'</dt>'+(f[1]?'<dd>'+esc(f[1])+'</dd>':'')).join('')+'</dl>':'')+
   (!r[2]&&!(r[3]||[]).length?'<p class="ca-nota">Este material não traz explicação para este ramo. Use "Aprofundar" para gerar um estudo só dele.</p>':'')+
  '</details>').join('')+
  (faltam?'<p class="ca-nota">Materiais gerados antes desta versão têm mapa resumido; gere de novo para ter os subtópicos.</p>':'')+'</section>';
}
/* Só conteúdo educativo vai para links e arquivos (sem a entrada original, conta ou dados do diário). */
function publico(m){const c=normaliza(m,{tipo:m.tipo,nivel:m.nivel,fontes:[],data:m.origem?.data});delete c.id;delete c.criado;delete c.editado;delete c.fontes;c.origem={data:c.origem.data};return c}

/* ---------- IA: Cérebro na Cloudflare (roteador com fallback) ---------- */
async function trechosEstudo(params){
 const api=w.DiarioCerebroIA?.api;
 if(!api)throw Error('Biblioteca local indisponível.');
 const j=await api({acao:'buscar_estudio',consulta:((params.obra||'')+' '+(params.tema||params.entrada||'')).slice(0,480),obra:params.obra||'',obra_id:params.obra_id||''});
 const trechos=j.trechos||[];
 if(params.tipo==='livro'&&!trechos.length)throw Error('Nenhum trecho relevante da obra neste aparelho.');
 return trechos;
}
async function gerar(params){
 const titular=owner(),at=await token();
 ctrl?.abort();ctrl=new AbortController();
 const trechos=params.trechos||await trechosEstudo(params);
 if(owner()!==titular)throw Error('A conta mudou durante a consulta.');
 const r=await fetch(MATERIAL,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+at},
  body:JSON.stringify({acao:'material',tipo:params.tipo,nivel:params.nivel,tema:params.tema||'',entrada:params.entrada||'',obra:params.obra||'',formato:params.formato||'',modo:params.modo||'estudo',trechos,...(params.imagem?{imagem:params.imagem}:{})}),signal:AbortSignal.any?AbortSignal.any([ctrl.signal,AbortSignal.timeout(100000)]):ctrl.signal});
 const j=await r.json().catch(()=>({}));
 if(owner()!==titular)throw Error('A conta mudou durante a consulta.');
 if(!r.ok)throw Error(j.erro||j.error||'Não foi possível gerar agora.');
 return normaliza(j.resultado,{...params,fontes:j.fontes});
}
async function idDe(p){const b=new TextEncoder().encode(JSON.stringify(['v1140',p.tipo,p.nivel,p.tema||'',p.entrada||'',p.obra||'',p.obra_id||'',p.formato||'',p.modo||'estudo',p.imagem||'',p.trechos||[]]));
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',b));return [...h].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('')}

/* ---------- biblioteca pessoal (Cloudflare privado + cópia offline) ---------- */
const LK=()=>'diario-aprender-v1080:'+owner();
function local(){try{const v=JSON.parse(localStorage.getItem(LK())||'null');if(v&&v.indice)return v}catch(_){}return {indice:{itens:[]},mats:{}}}
function gravaLocal(v){const ids=v.indice.itens.map(i=>i.id).slice(0,25);const mats={};for(const id of ids)if(v.mats[id])mats[id]=v.mats[id];
 try{localStorage.setItem(LK(),JSON.stringify({indice:v.indice,mats}))}catch(_){try{localStorage.setItem(LK(),JSON.stringify({indice:v.indice,mats:{}}))}catch(__){}}}
async function arquivo(nome,metodo,corpo){const titular=owner(),at=await token();if(owner()!==titular)throw Error('Conta alterada.');
 const r=await fetch(SYNC+'/v1/files/aprender/'+encodeURIComponent(nome),{method:metodo||'GET',headers:{Authorization:'Bearer '+at,...(corpo?{'Content-Type':'application/json'}:{})},body:corpo,mode:'cors',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(metodo==='PUT'){if(!r.ok)throw Error('Não foi possível salvar na nuvem (HTTP '+r.status+').');return true}
 if(r.status===404)return null;if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
async function carregarIndice(forcar){
 verificarTitular();const titular=owner();
 if(ST.indice&&!forcar)return ST.indice;const L=local();ST.indice=L.indice;
 if(logado()){try{const remoto=await arquivo('indice.json');if(owner()!==titular)throw Error('Conta alterada.');if(remoto&&Array.isArray(remoto.itens)){ST.indice=remoto;L.indice=remoto;gravaLocal(L)}}catch(_){/* offline: fica com a cópia local */}}
 if(owner()!==titular)throw Error('Conta alterada.');return ST.indice}
async function salvarMaterial(m){
 verificarTitular();const titular=owner();
 const L=local();L.mats[m.id]=m;const it={id:m.id,titulo:m.titulo,tipo:m.tipo,nivel:m.nivel,criado:m.criado,publicacao:!!m.publicacao,fav:!!(ST.indice&&ST.indice.itens.find(i=>i.id===m.id)?.fav),quiz:ST.indice?.itens.find(i=>i.id===m.id)?.quiz||null};
 const idx=(ST.indice||L.indice);idx.itens=[it].concat((idx.itens||[]).filter(i=>i.id!==m.id)).slice(0,300);ST.indice=idx;L.indice=idx;gravaLocal(L);
 if(logado()){await arquivo(m.id+'.json','PUT',JSON.stringify(m));if(owner()!==titular)throw Error('Conta alterada.');await arquivo('indice.json','PUT',JSON.stringify(idx))}
}
async function salvarIndice(){const L=local();L.indice=ST.indice;gravaLocal(L);if(logado())await arquivo('indice.json','PUT',JSON.stringify(ST.indice))}
async function abrirMaterial(id){verificarTitular();const titular=owner(),L=local();if(L.mats[id])return L.mats[id];const m=await arquivo(id+'.json');if(owner()!==titular)throw Error('Conta alterada.');if(!m||!m.titulo)throw Error('Material indisponível offline.');L.mats[id]=m;gravaLocal(L);return m}
async function removerMaterial(id){ST.indice.itens=ST.indice.itens.filter(i=>i.id!==id);const L=local();delete L.mats[id];L.indice=ST.indice;gravaLocal(L);
 if(logado()){await arquivo('indice.json','PUT',JSON.stringify(ST.indice));await arquivo(id+'.json','PUT','{"removido":true}')}}
async function obterOuGerar(params){
 const titular=owner();params={...params,trechos:await trechosEstudo(params)};
 if(owner()!==titular)throw Error('A conta mudou durante a consulta.');
 const id=await idDe(params);await carregarIndice();if(owner()!==titular)throw Error('Conta alterada.');
 if(ST.indice.itens.some(i=>i.id===id)){try{return await abrirMaterial(id)}catch(_){}}
 const m=await gerar(params);if(owner()!==titular)throw Error('Conta alterada.');m.id=id;await salvarMaterial(m).catch(e=>{ST.erro='Material criado, mas não salvo na nuvem: '+e.message});return m}

/* ---------- links compartilháveis (revogáveis) ---------- */
async function compartilhar(m){
 if(!confirm('O link mostra este material para quem o receber: título, resumo, slides, mapa, cenários e questões. Não inclui seu diário, patrimônio, operações nem dados da conta. Criar o link?'))return null;
 const at=await token();
 const r=await fetch(SYNC+'/v1/aprender/compartilhar',{method:'POST',headers:{Authorization:'Bearer '+at,'Content-Type':'application/json'},body:JSON.stringify({material:publico(m)}),mode:'cors',credentials:'omit',signal:AbortSignal.timeout(20000)});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error==='limite_de_links'?'Limite de links atingido; revogue algum em Minha biblioteca.':'Não foi possível criar o link.');
 const url=APP+'#aprender='+j.id;ST.links=null;
 try{if(navigator.share){await navigator.share({title:m.titulo,text:'Material de estudo · Diário Trader',url});return url}}catch(e){if(e&&e.name==='AbortError')return url}
 try{await navigator.clipboard.writeText(url);alert('Link copiado: '+url)}catch(_){prompt('Copie o link:',url)}
 return url}
async function listarLinks(){const at=await token();const r=await fetch(SYNC+'/v1/aprender/compartilhar',{headers:{Authorization:'Bearer '+at},mode:'cors',credentials:'omit',signal:AbortSignal.timeout(15000)});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error('HTTP '+r.status);return j.links||[]}
async function revogar(id){const at=await token();const r=await fetch(SYNC+'/v1/aprender/compartilhar/'+id,{method:'DELETE',headers:{Authorization:'Bearer '+at},mode:'cors',credentials:'omit',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Não foi possível revogar.')}

/* ---------- exportações ---------- */
// Rascunhos permanecem apenas em memória, por material e conta.
function cardDraft(m){
 if(ST.cardDraft?.material!==m)ST.cardDraft={material:m,config:{},edicoes:Object.create(null)};
 return ST.cardDraft;
}
function colecaoState(m){
 const D=cardDraft(m);
 if(!D.colecao)D.colecao={tipo:'aula',fmt:'retrato',i:0,busy:false};
 return D.colecao;
}
function colecaoPainel(m){
 const C=w.DiarioColecoesEducativas,S=colecaoState(m),D=cardDraft(m),items=C.montar(m,S.tipo);
 S.i=Math.max(0,Math.min(S.i,items.length-1));
 const opts=Object.entries(C.TIPOS).map(([k,n])=>'<button type="button" data-cp-col-tipo="'+k+'" class="'+(S.tipo===k?'on':'')+'" aria-pressed="'+(S.tipo===k)+'">'+esc(n)+'</button>').join('');
 const formatos=Object.entries(C.FORMATOS).map(([k,n])=>'<button type="button" data-cp-col-fmt="'+k+'" class="'+(S.fmt===k?'on':'')+'" aria-pressed="'+(S.fmt===k)+'">'+esc(n)+'</button>').join('');
 let preview='';
 if(items.length){
  const item=items[S.i];let png='';
  try{const cv=C.render(item,S.fmt,d,ST.cardEstilo,D.config);png=cv.toDataURL('image/png');cv.width=cv.height=1}catch(e){preview='<p class="ca-nota">'+esc(e.message)+'</p>'}
  preview='<div class="ca-card"><small>CARD '+item.numero+' DE '+item.total+'</small><h3>'+esc(item.titulo)+'</h3>'+(png?'<img class="cp-col-preview" alt="Prévia do card '+item.numero+'" src="'+png+'">':preview)+'<div class="ca-chips"><button type="button" data-cp-col-move="-1"'+(!S.i?' disabled':'')+'>Anterior</button><button type="button" data-cp-col-preview="1"'+(!png?' disabled':'')+'>Compartilhar este card</button><button type="button" data-cp-col-move="1"'+(S.i===items.length-1?' disabled':'')+'>Próximo</button></div><ol class="cp-col-list">'+items.map((x,i)=>'<li><button type="button" data-cp-col-index="'+i+'" aria-current="'+(i===S.i?'true':'false')+'">'+esc(x.titulo)+'</button></li>').join('')+'</ol><button type="button" data-cp-col-zip="1"'+(S.busy?' disabled':'')+'>Exportar todos os '+items.length+' cards (ZIP)</button><p data-cp-col-status role="status" class="ca-nota"></p></div>';
 }else preview='<p class="ca-nota">Este material não contém conteúdo explícito para esta coleção. Escolha outro tipo ou gere uma aula com esse assunto.</p>';
 return '<div class="ca-card"><small>COLEÇÕES E CARROSSÉIS</small><h2>'+esc(m.titulo)+'</h2><p>Uma sequência numerada de imagens, a partir do conteúdo da aula, sem nova geração por IA. Escolha o tipo e revise os cards antes de compartilhar.</p><div class="ca-chips">'+opts+'</div><small>FORMATO DA COLEÇÃO</small><div class="ca-chips">'+formatos+'</div><p class="ca-nota">Estilo e cores seguem a configuração de Cards educativos. A coleção usa o conteúdo original da aula; as edições de um card avulso não são copiadas.</p></div>'+preview;
}
function cardEditor(m){
 const C=w.DiarioCardsEducativos,D=cardDraft(m),style=C.selecionarEstilo(m,ST.cardEstilo),base=C.modeloEstilo(m,style),edit=C.aplicarEdicao(base,D.edicoes[style]),o=C.opcoes(D.config);
 const field=(label,key,val,max,multi=false)=>'<label>'+esc(label)+(multi?'<textarea class="cp-in" rows="3" maxlength="'+max+'" data-cp-card-field="'+key+'">'+esc(val||'')+'</textarea>':'<input class="cp-in" maxlength="'+max+'" data-cp-card-field="'+key+'" value="'+esc(val||'')+'">')+'</label>';
 const select=(label,key,options,value)=>'<label>'+label+' <select class="cp-in" data-cp-card-option="'+key+'">'+Object.entries(options).map(([k,n])=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
 let body=field('Título','titulo',edit.titulo,180)+field('Resumo','resumo',edit.resumo,900,true)+field('Ponto de atenção','nota',edit.nota,400,true);
 if(edit.tipo==='comparativo')body+=edit.colunas.map((col,i)=>'<div class="ca-card">'+field('Título da coluna '+(i+1),'c'+i,col.titulo,80)+col.itens.map(([k,v],j)=>field('Rótulo','c'+i+'-'+j+'-0',k,80)+field('Explicação / exemplo','c'+i+'-'+j+'-1',v,300,true)).join('')+'</div>').join('');
 else body+=edit.itens.map(([k,v],i)=>'<div class="ca-card">'+field('Conceito '+(i+1),'i'+i+'-0',k,80)+field('Explicação / exemplo','i'+i+'-1',v,350,true)+'</div>').join('');
 return '<details class="ca-card" data-cp-card-editor><summary><b>Personalizar card</b></summary><p class="ca-nota">Edite apenas a imagem de compartilhamento. A aula original não é alterada. Revise a versão final antes de enviar.</p>'+body+select('Cor de destaque','cor',C.PALETAS,o.cor)+select('Tamanho das letras','tamanho',C.TAMANHOS,o.tamanho)+'<label><input type="checkbox" data-cp-card-option="assinatura"'+(o.assinatura?' checked':'')+'> Exibir assinatura Diário de Trader</label><div class="ca-chips"><button type="button" data-cp-card-save="1">Aplicar e fechar</button><button type="button" data-cp-card-reset="1">Restaurar original</button></div></details>';
}
function salvarCardDraft(m,host){
 const panel=host?.querySelector('[data-cp-card-editor]');if(!panel)return;
 const C=w.DiarioCardsEducativos,D=cardDraft(m),style=C.selecionarEstilo(m,ST.cardEstilo),base=C.modeloEstilo(m,style);
 const get=k=>panel.querySelector('[data-cp-card-field="'+k+'"]')?.value;
 const ed={titulo:get('titulo'),resumo:get('resumo'),nota:get('nota')};
 if(base.tipo==='comparativo')ed.colunas=base.colunas.map((col,i)=>({titulo:get('c'+i),itens:col.itens.map((_,j)=>[get('c'+i+'-'+j+'-0'),get('c'+i+'-'+j+'-1')])}));
 else ed.itens=base.itens.map((_,i)=>[get('i'+i+'-0'),get('i'+i+'-1')]);
 D.edicoes[style]=ed;D.config=C.opcoes({cor:panel.querySelector('[data-cp-card-option="cor"]')?.value,tamanho:panel.querySelector('[data-cp-card-option="tamanho"]')?.value,assinatura:panel.querySelector('[data-cp-card-option="assinatura"]')?.checked});
}
async function exportarPng(m,fmt,btn){const k=K();
 const graf=fmt==='grafico-card'?['',0,'retrato']:/^grafico-(\d+)-(quad|retrato|story)$/.exec(fmt);
 if(graf){
  const graficos=w.DiarioGraficosEditorais?.graficosDe(m)||[],g=graficos[Number(graf[1])],titular=owner();
  if(!g)throw Error('Gere primeiro o gráfico na aba Gráficos.');
  const article=btn?.closest('article'),title=article?.querySelector('[data-eg-ed-title]')?.value,reading=article?.querySelector('[data-eg-ed-reading]')?.value;
  const edit={titulo:title,reading},config=cardDraft(m).config;
  const cv=await w.DiarioExportacoesEditoriais.cardGrafico(m,g,d,graf[2],ST.cardEstilo,edit,config);
  if(owner()!==titular||ST.material!==m)throw Error('Material alterado durante a exportação.');
  return k.salvarCanvas(cv,'diario-trader-grafico-'+(Number(graf[1])+1)+'-'+graf[2]+'.png',m.titulo);
 }
 if(w.DiarioCardsEducativos?.FORMATOS[fmt]){const C=w.DiarioCardsEducativos,D=cardDraft(m),cv=C.canvas(m,fmt,d,ST.cardEstilo,D.edicoes[C.selecionarEstilo(m,ST.cardEstilo)],D.config);return k.salvarCanvas(cv,'diario-trader-card-'+w.DiarioCardsEducativos.selecionarEstilo(m,ST.cardEstilo)+'-'+fmt+'.png',m.titulo)}
 const cv=fmt==='mapa'?await k.pngMapa(m):k.cardCanvas({kicker:TIPOS[m.tipo]||'Central de Aprendizado',titulo:m.titulo,blocos:[['Resumo',m.resumo,fmt==='quad'?5:8],
  m.fatos.length?['Fatos',m.fatos.slice(0,3).join(' · '),fmt==='story'?6:3]:null,m.cenarios.length?['Cenários',m.cenarios.map(c=>c.nome+': '+c.condicao).join(' · '),fmt==='story'?7:3]:null,
  m.impactos.length&&fmt!=='quad'?['Possíveis impactos',m.impactos.map(i=>i.mercado+': '+i.efeito).join(' · '),4]:null].filter(Boolean)},fmt);
 return k.salvarCanvas(cv,'diario-trader-'+(m.id||'material').slice(0,12)+'-'+fmt+'.png',m.titulo)}
async function carregarScript(src,global){if(w[global])return w[global];await new Promise((ok,err)=>{const s=d.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>err(Error('Não consegui carregar '+src+'.'));d.head.appendChild(s)});if(!w[global])throw Error('Biblioteca indisponível.');return w[global]}
/* v1081: apresentação PPTX editável (PptxGenJS, MIT), gerada no aparelho; textos, mapa e cenários são objetos editáveis. */
async function exportarPptx(m){
 const P=await carregarScript('pptxgen.bundle.js','PptxGenJS'),pres=new P();pres.layout='LAYOUT_16x9';pres.author='Diário Trader';pres.company='Diário Trader';pres.title=m.titulo;
 const F='Arial',BG='10151F',AM='D5AD61',TX='E2E8F0',MU='94A3B8';
 const base=(kicker,titulo)=>{const sl=pres.addSlide();sl.background={color:BG};sl.addShape(pres.ShapeType.rect,{x:0.5,y:0.42,w:0.5,h:0.05,fill:{color:AM},line:{color:AM}});
  sl.addText(String(kicker||'').toUpperCase(),{x:0.5,y:0.55,w:9,h:0.3,fontFace:F,fontSize:10,bold:true,color:MU});
  sl.addText(titulo||'',{x:0.5,y:0.85,w:9,h:0.9,fontFace:F,fontSize:26,bold:true,color:'FFFFFF',valign:'top',fit:'shrink'});
  sl.addText('Diário Trader · Central de Aprendizado',{x:0.5,y:5.2,w:6,h:0.3,fontFace:F,fontSize:9,color:'64748B'});return sl};
 const corpo=(sl,t,y)=>sl.addText(t||'',{x:0.5,y:y||1.85,w:9,h:3.2,fontFace:F,fontSize:16,color:TX,valign:'top',fit:'shrink',paraSpaceAfter:6});
 const editorial=w.DiarioExportacoesEditoriais;if(!editorial)throw Error('Exportação editorial indisponível.');
 const paginas=editorial.paginas(m,w.DiarioGraficosEditorais?.graficosDe(m)||[]);
 editorial.pptxPaginas(pres,m,paginas);
 if(m.mapa.ramos.length){const sl=base('Mapa mental',m.mapa.centro),cx=5,cy=3.35,R=m.mapa.ramos,meio=Math.ceil(R.length/2);
  R.forEach((r,i)=>{const esq=i<meio,idx=esq?i:i-meio,n=esq?meio:R.length-meio,x=esq?0.5:7.0,y=cy-((n-1)/2)*0.95+idx*0.95-0.35;
   sl.addShape(pres.ShapeType.line,{x:esq?x+2.5:cx+0.95,y:Math.min(y+0.35,cy),w:esq?cx-0.95-(x+2.5):x-(cx+0.95),h:Math.abs(y+0.35-cy)||0.01,line:{color:'5B8FB9',width:1.25},flipV:(y+0.35)>cy?false:true});
   sl.addText([{text:r[0],options:{bold:true,color:'F1F5F9',fontSize:12,breakLine:true}},{text:r[1]||'',options:{color:MU,fontSize:10}}],{x,y,w:2.5,h:0.7,fontFace:F,shape:pres.ShapeType.roundRect,rectRadius:0.08,fill:{color:'16202F'},line:{color:'2B3A52'},valign:'middle',margin:6})});
  sl.addText(m.mapa.centro,{x:cx-0.95,y:cy-0.32,w:1.9,h:0.64,fontFace:F,fontSize:14,bold:true,color:'1B1204',align:'center',valign:'middle',shape:pres.ShapeType.roundRect,rectRadius:0.08,fill:{color:AM},line:{color:AM}})}
 const blob=await pres.write({outputType:'blob'}),nome='diario-trader-'+(m.id||'material').slice(0,12)+'.pptx',file=new File([blob],nome,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
 try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:m.titulo});return}}catch(e){if(e&&e.name==='AbortError')return}
 const a=d.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;d.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
async function carregarPdfLib(){if(w.PDFLib)return w.PDFLib;await new Promise((ok,err)=>{const s=d.createElement('script');s.src='pdf-lib.min.js';s.onload=ok;s.onerror=()=>err(Error('Não consegui carregar o gerador de PDF.'));d.head.appendChild(s)});return w.PDFLib}
async function exportarPdf(m){
 const P=await carregarPdfLib(),pdf=await P.PDFDocument.create(),k=K(),editorial=w.DiarioExportacoesEditoriais;
 if(!editorial)throw Error('Exportação editorial indisponível.');
 const paginas=editorial.paginas(m,w.DiarioGraficosEditorais?.graficosDe(m)||[]);
 for(const pg of paginas){const cv=await editorial.canvas(pg,m,k,d);const bytes=await new Promise((resolve,reject)=>cv.toBlob(b=>b?b.arrayBuffer().then(resolve,reject):reject(Error('Não foi possível exportar a página.')),'image/png'));const img=await pdf.embedPng(bytes);const p=pdf.addPage([960,540]);p.drawImage(img,{x:0,y:0,width:960,height:540});cv.width=1;cv.height=1}
 pdf.setTitle(m.titulo);pdf.setCreator('Diário Trader · Central de Aprendizado');pdf.setProducer('Diário Trader');
 const blob=new Blob([await pdf.save()],{type:'application/pdf'}),nome='diario-trader-'+(m.id||'material').slice(0,12)+'.pdf',file=new File([blob],nome,{type:'application/pdf'});
 try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:m.titulo});return}}catch(e){if(e&&e.name==='AbortError')return}
 const a=d.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;d.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}

/* ---------- vistas ---------- */
const nivelSel=()=>'<div class="ca-nivel" role="radiogroup" aria-label="Nível">'+NIVEIS.map(([id,n])=>'<button type="button" role="radio" data-cp-nivel="'+id+'" class="'+(ST.nivel===id?'on':'')+'" aria-checked="'+(ST.nivel===id)+'">'+n+'</button>').join('')+'</div>';
const aviso=()=>(ST.carregando?'<p class="cp-status" role="status">'+esc(ST.carregando)+'</p>':'')+(ST.erro?'<p class="cp-erro" role="alert">'+esc(ST.erro)+'</p>':'');
const lista=(t,itens)=>itens.length?'<div class="ca-card"><small>'+t+'</small><ul class="cp-ul">'+itens.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'';
function vistaMaterial(m,o={}){
 const abas=[['resumo','Resumo','aula'],['slides','Slides','slides'],['mapa','Mapa mental','mapa']];
 if(!o.publico&&w.DiarioCardsEducativos)abas.push(['cards','Cards educativos','cards']);
 if(!o.publico&&w.DiarioColecoesEducativas)abas.push(['colecoes','Coleções','cards']);
 if(!o.publico&&w.DiarioGraficosEditorais)abas.push(['graficos','Gráficos','aula']);
 if(m.publicacao)abas.unshift(['publicacao','Publicação','aula']);
 if(m.cenarios.length||m.impactos.length)abas.push(['cenarios','Cenários','quiz']);
 if(m.antes||m.durante||m.depois)abas.push(['evento','Antes, durante e depois','aula']);
 if(m.linha.length)abas.push(['linha','Linha do tempo','aula']);
 if(m.flash.length)abas.push(['flash','Flashcards','cards']);if(m.quiz.length)abas.push(['quiz','Questionário','quiz']);
 if(!abas.some(a=>a[0]===ST.aba))ST.aba='resumo';
 let corpo='';
 if(ST.editar&&!o.publico)corpo=editor(m);
 else if(ST.aba==='colecoes'&&w.DiarioColecoesEducativas)corpo=colecaoPainel(m);
 else if(ST.aba==='cards'){const C=w.DiarioCardsEducativos,modelo=C.modelo(m),estilo=C.selecionarEstilo(m,ST.cardEstilo);corpo='<div class="ca-card"><small>CARDS PARA COMPARTILHAR</small><h2>'+esc(m.titulo)+'</h2><p>'+esc(modelo.tipo==='comparativo'?'Comparativo visual.':'Explicação visual de conceitos.')+'</p><small>ESTILO VISUAL</small><div class="ca-chips">'+[['auto',{nome:'Automático'}],...Object.entries(C.ESTILOS)].map(([id,v])=>'<button type="button" data-cp-card-estilo="'+id+'" class="'+(ST.cardEstilo===id?'on':'')+'" aria-pressed="'+(ST.cardEstilo===id)+'">'+esc(v.nome)+'</button>').join('')+'</div><p class="ca-nota">'+esc((ST.cardEstilo==='auto'?'Estilo sugerido: ':'Estilo selecionado: ')+C.ESTILOS[estilo].nome+' — '+C.ESTILOS[estilo].desc)+'</p><small>FORMATO</small><div class="ca-chips">'+[['retrato','Retrato 4:5 · recomendado'],['quad','Quadrado 1:1'],['story','Stories 9:16']].map(([f,n])=>'<button type="button" data-cp-png="'+f+'">'+esc(n)+'</button>').join('')+'</div><p class="ca-nota">Revise o conteúdo na prévia antes de compartilhar. Para incluir um gráfico real ou simulado, abra Gráficos. Selecione qualquer gráfico e exporte no formato desejado.</p><button type="button" data-cp-aba="graficos">'+ic('aula',16)+' Criar card com gráfico</button></div>'+cardEditor(m)}
 else if(ST.aba==='graficos')corpo=w.DiarioGraficosEditorais.painel(m.titulo,m);
 else if(ST.aba==='publicacao')corpo='<div class="ca-card"><small>CONTEÚDO EDITORIAL</small><p style="white-space:pre-wrap;line-height:1.7">'+esc(m.publicacao)+'</p>'+(!o.publico?'<p class="ca-nota">Revise antes de compartilhar. Exemplos simulados devem estar identificados.</p><textarea class="cp-in" data-cp-ed-publicacao="1" rows="12" maxlength="6000" aria-label="Editar publicação">'+esc(m.publicacao)+'</textarea><div class="ca-chips"><button type="button" data-cp-salvar-publicacao="1">Salvar revisão</button><button type="button" data-cp-copiar-publicacao="1">Copiar texto</button></div>':'')+'</div>'+(!o.publico&&w.DiarioCentralEditorial?w.DiarioCentralEditorial.painelRevisao(owner(),m):'');
 else if(ST.aba==='resumo')corpo=(m.resumo?'<div class="ca-resumo"><small>EM POUCAS PALAVRAS</small><p>'+esc(m.resumo)+'</p></div>':'')+
  '<div class="ca-cards">'+lista('FATOS (divulgado)',m.fatos)+lista('INTERPRETAÇÕES',m.interpretacoes)+lista('HIPÓTESES (pode acontecer)',m.hipoteses)+lista('O QUE OBSERVAR',m.observar)+'</div>'+
  (m.conceitos.length?'<details class="ca-gloss" open><summary>Conceitos e glossário</summary><dl>'+m.conceitos.map(c=>'<dt>'+esc(c[0])+'</dt><dd>'+esc(c[1])+'</dd>').join('')+'</dl></details>':'')+
  (m.lacunas?'<p class="ca-nota">O que o material não cobre: '+esc(m.lacunas)+'</p>':'')
 else if(ST.aba==='slides'){const L=slidesDe(m),i=Math.max(0,Math.min(ST.slide,L.length-1));
  corpo='<div class="ca-slides">'+K().slideHtml(L[i],m)+'<div class="ca-slides-nav"><button type="button" data-cp-slide="-1" aria-label="Anterior" '+(i===0?'disabled':'')+'>'+ic('voltar')+'</button><button type="button" data-cp-slide="1" aria-label="Próximo" '+(i===L.length-1?'disabled':'')+'>'+ic('prox')+'</button>'+K().barraSegmentada(i,L.length)+'<span class="ca-num">'+(i+1)+'/'+L.length+'</span><button type="button" data-cp-tela="1" aria-label="Tela cheia">'+ic('tela')+'</button></div></div>'}
 else if(ST.aba==='mapa')corpo=K().mapaInterativoHtml(m,!o.publico)+guiaMapa(m)
 else if(ST.aba==='cenarios')corpo='<p class="ca-nota">Cenários são condicionais e didáticos: não são previsão nem recomendação. A reação depende do que já estava no preço.</p>'+
  '<div class="ca-cards">'+m.cenarios.map(c=>'<div class="ca-card"><small>'+esc(c.nome.toUpperCase())+'</small><p><b>Condição:</b> '+esc(c.condicao)+'</p><p><b>Possíveis efeitos:</b> '+esc(c.efeitos)+'</p>'+(c.invalidacao?'<p><b>O que invalida:</b> '+esc(c.invalidacao)+'</p>':'')+'</div>').join('')+'</div>'+
  (m.impactos.length?'<div class="cp-tabela" role="table" aria-label="Possíveis impactos">'+m.impactos.map(i=>'<div role="row"><span role="cell">'+esc(i.mercado)+'</span><span role="cell">'+esc(i.efeito)+'</span></div>').join('')+'</div>':'')+
  '<div class="cp-transm" aria-label="Mapa de transmissão">'+['Surpresa','Juros','Câmbio e risco','Ativos e setores'].map((x,i)=>(i?'<span aria-hidden="true">'+ic('prox',16)+'</span>':'')+'<b>'+x+'</b>').join('')+'</div>'
 else if(ST.aba==='evento')corpo='<div class="ca-cards">'+[['ANTES',m.antes],['DURANTE',m.durante],['DEPOIS',m.depois]].filter(x=>x[1]).map(([t,v])=>'<div class="ca-card"><small>'+t+'</small><p>'+esc(v)+'</p></div>').join('')+'</div>'
 else if(ST.aba==='linha')corpo='<ol class="cp-linha">'+m.linha.map(l=>'<li><b>'+esc(l.quando||'')+'</b><span>'+esc(l.fato)+'</span></li>').join('')+'</ol>'
 else if(ST.aba==='flash'){const i=((ST.flash%m.flash.length)+m.flash.length)%m.flash.length,f=m.flash[i];
  corpo='<div class="ca-flash"><button type="button" class="ca-flash-card'+(ST.virado?' virado':'')+'" data-cp-virar="1"><small>'+(ST.virado?'RESPOSTA':'PERGUNTA')+' · '+(i+1)+' de '+m.flash.length+'</small><b>'+esc(ST.virado?f[1]:f[0])+'</b><em>Toque para virar</em></button><div class="ca-slides-nav"><button type="button" data-cp-flash="-1" aria-label="Anterior">'+ic('voltar')+'</button><span class="ca-num">'+(i+1)+' / '+m.flash.length+'</span><button type="button" data-cp-flash="1" aria-label="Próximo">'+ic('prox')+'</button></div></div>'}
 else if(ST.aba==='quiz'){const R=ST.quiz[m.id||'pub']||{};
  corpo='<div class="ca-quiz">'+m.quiz.map((q,qi)=>{const r=R[qi];return '<fieldset class="ca-q"><legend>'+(qi+1)+'. '+esc(q[0])+'</legend>'+q[1].map((op,oi)=>'<button type="button" class="ca-op'+(r==null?'':oi===q[2]?' certa':oi===r?' errada':'')+'" data-cp-resp="'+qi+':'+oi+'" '+(r!=null?'disabled':'')+'>'+esc(op)+'</button>').join('')+(r!=null?'<p class="ca-exp'+(r===q[2]?' ok':'')+'">'+(r===q[2]?'Correto. ':'Resposta: '+esc(q[1][q[2]])+'. ')+esc(q[3])+'</p>':'')+'</fieldset>'}).join('')+'</div>'}
 const meta=[TIPOS[m.tipo],(NIVEIS.find(n=>n[0]===m.nivel)||[])[1],m.origem.fonte,m.origem.data].filter(Boolean).join(' · ');
 return '<div class="ca-root de-editorial cp-mat" role="region" aria-label="'+esc(m.titulo)+'">'+(o.topo||'')+
  (o.publico?'':'<button type="button" class="ca-voltar" data-cp-fechar="1">'+ic('voltar')+' Voltar</button>')+
  '<div class="ca-head"><small>'+esc(meta.toUpperCase())+'</small><div class="ca-h" role="heading" aria-level="2">'+esc(m.titulo)+'</div>'+
  (m.fontes.length?'<p>Base: '+esc(m.fontes.join(', '))+'</p>':'')+(m.origem.link?'<p><a href="'+esc(m.origem.link)+'" target="_blank" rel="noopener noreferrer">Ver a fonte original</a></p>':'')+'</div>'+aviso()+
  '<div class="ca-abas" role="group" aria-label="Formatos">'+abas.map(([id,n,i])=>'<button type="button" data-cp-aba="'+id+'" class="'+(ST.aba===id&&!ST.editar?'on':'')+'" aria-pressed="'+(ST.aba===id)+'">'+ic(i,16)+'<span>'+n+'</span></button>').join('')+'</div>'+
  '<div class="ca-corpo">'+corpo+'</div>'+
  (o.publico?'':'<div class="ca-acoes">'+
   '<button type="button" data-cp-editar="1">'+ic('aula',16)+(ST.editar?' Fechar edição':' Editar')+'</button>'+
   '<button type="button" data-cp-aprof="1">'+ic('mapa',16)+' Aprofundar</button>'+
   '<button type="button" data-cp-aurea="1">'+ic('chat',16)+' Perguntar à Áurea</button>'+
   '<button type="button" data-cp-exp="1">'+ic('baixar',16)+' Exportar</button>'+
   '<button type="button" data-cp-link="1">'+ic('prox',16)+' Compartilhar link</button></div>'+
   '<div class="ca-export" hidden data-cp-aprof-box="1"><b>Aprofundar um tópico</b><div class="ca-chips">'+m.mapa.ramos.concat(m.conceitos.map(c=>[c[0]])).slice(0,10).map(r=>'<button type="button" data-cp-aprofundar="'+esc(r[0])+'">'+esc(r[0])+'</button>').join('')+'</div><small>Gera um novo material salvo na sua biblioteca.</small></div>'+
   '<div class="ca-export" hidden data-cp-exp-box="1"><b>Exportar</b><div class="ca-chips">'+[['story','Vertical 9:16'],['quad','Quadrada 1:1'],['retrato','Retrato 4:5'],['wide','Horizontal 16:9'],['mapa','Mapa mental'],['grafico-card','Primeiro gráfico (4:5)'],['pdf','PDF completo'],['pptx','PowerPoint editável']].map(([f,n])=>'<button type="button" data-cp-png="'+f+'">'+n+'</button>').join('')+
   '</div><small>Leva só o conteúdo educativo e a marca Diário Trader. PDF e PowerPoint incluem explicações completas, estruturas dos slides e os gráficos gerados neste material. Os cards PNG são resumos; o PowerPoint mantém textos e mapa editáveis.</small></div>')+
 '</div>';
}
function slidesDe(m){
 const nv=(NIVEIS.find(n=>n[0]===m.nivel)||[])[1]||'';
 const base=[{k:TIPOS[m.tipo]||'Central de Aprendizado',nv,t:m.titulo,b:m.resumo,capa:true}].concat(
  m.slides.map((s,i)=>({
   k:s.kicker||('SLIDE '+(i+1)),nv,t:s.titulo||m.titulo,b:s.texto,
   layout:s.layout,pilares:s.pilares,fluxo:s.fluxo,matriz:s.matriz,destaque:s.destaque,aprofundamento:s.aprofundamento
  })),
  m.mapa.ramos.length?[{k:'MAPA',nv,t:m.mapa.centro,mapa:true}]:[]
 );
 if(m.cenarios.length>=2){
  const [c1,c2]=m.cenarios;
  base.push({k:'MATRIZ',nv,t:'Cenários condicionais',matriz:{
   esq_titulo:c1.nome,dir_titulo:c2.nome,
   linhas:[
    {item:'Condição',esq:c1.condicao,dir:c2.condicao},
    {item:'Possíveis efeitos',esq:c1.efeitos,dir:c2.efeitos},
    ...(c1.invalidacao||c2.invalidacao?[{item:'Invalidação',esq:c1.invalidacao||'—',dir:c2.invalidacao||'—'}]:[])
   ]
  },destaque:'Cenários condicionais não são previsão; a reação depende do que já está no preço.'});
 }else if(m.cenarios.length===1){
  base.push({k:'CENÁRIOS',nv,t:'Cenário condicional',lista:m.cenarios.map(c=>c.nome+' — '+c.condicao)});
 }
 if(m.antes&&m.durante&&m.depois){
  base.push({k:'CRONOLOGIA',nv,t:'Antes, durante e depois',fluxo:['Antes: '+m.antes.slice(0,75),'Durante: '+m.durante.slice(0,75),'Depois: '+m.depois.slice(0,75)],aprofundamento:'Antes: '+m.antes+' Durante: '+m.durante+' Depois: '+m.depois});
 }
 return base;
}
function editor(m){
 return '<div class="cp-editor" data-cp-editor="1"><label>Título<input data-cp-ed="titulo" value="'+esc(m.titulo)+'" maxlength="140"></label>'+
  '<label>Resumo<textarea data-cp-ed="resumo" rows="4" maxlength="1400">'+esc(m.resumo)+'</textarea></label>'+
  '<b>Slides</b>'+m.slides.map((s,i)=>'<div class="cp-ed-item"><input data-cp-ed="slide-t-'+i+'" value="'+esc(s.titulo)+'" maxlength="90" aria-label="Título do slide '+(i+1)+'"><textarea data-cp-ed="slide-x-'+i+'" rows="3" maxlength="520" aria-label="Texto do slide '+(i+1)+'">'+esc(s.texto)+'</textarea>'+
   '<div class="ca-chips"><button type="button" data-cp-mover="'+i+':-1" '+(i===0?'disabled':'')+'>Subir</button><button type="button" data-cp-mover="'+i+':1" '+(i===m.slides.length-1?'disabled':'')+'>Descer</button><button type="button" data-cp-tirar="'+i+'">Remover</button></div></div>').join('')+
  '<b>Ramos do mapa</b>'+m.mapa.ramos.map((r,i)=>'<div class="cp-ed-item cp-ed-2"><input data-cp-ed="ramo-t-'+i+'" value="'+esc(r[0])+'" maxlength="40" aria-label="Ramo '+(i+1)+'"><input data-cp-ed="ramo-s-'+i+'" value="'+esc(r[1])+'" maxlength="60" aria-label="Detalhe do ramo '+(i+1)+'"></div>').join('')+
  '<button type="button" class="ca-btn-prim" data-cp-salvar-ed="1">'+ic('ok',16)+' Salvar alterações</button></div>';
}
function lerEditor(m){const v=k=>d.querySelector('[data-cp-ed="'+k+'"]')?.value??'';
 m.titulo=txt(v('titulo'),140)||m.titulo;m.resumo=txt(v('resumo'),1400);
 m.slides=m.slides.map((s,i)=>({...s,titulo:txt(v('slide-t-'+i),90),texto:txt(v('slide-x-'+i),520)})).filter(s=>s.titulo||s.texto||s.pilares||s.fluxo||s.matriz);
 m.mapa.ramos=m.mapa.ramos.map((r,i)=>[txt(v('ramo-t-'+i),40),txt(v('ramo-s-'+i),70),r[2]||'',Array.isArray(r[3])?r[3]:[]]).filter(r=>r[0]);m.editado=true;return m}

/* Economia na prática: agenda e notícias reais */
const hora=iso=>{try{return new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(_){return ''}};
function fase(e){return w.DiarioMercadoPratica?.fase(e)||'indefinido'}
const valorEvento=e=>e.atual??e.at??e.saiu??e.real??'';
async function carregarPratica(){
 if(Date.now()-ST.praticaEm<5*60e3&&ST.noticias&&ST.agenda)return;
 ST.carregando='Carregando agenda e notícias…';K().repinta();
 const sinal=AbortSignal.timeout(15000);
 const obter=async path=>{const r=await fetch(CF+path,{credentials:'omit',signal:sinal});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
 const [ag,no,pa]=await Promise.allSettled([obter('/v1/macro?modo=agenda&semana=0'),obter('/v1/noticias'),obter('/v1/panorama')]);
 ST.panoramaPublico=pa.status==='fulfilled'?w.DiarioMercadoPratica?.panorama(pa.value)||null:null;
 ST.noticiasAntigas=no.status==='fulfilled'&&(no.value?.desatualizado===true||!Number.isFinite(Date.parse(no.value?.atualizadoEm))||Date.now()-Date.parse(no.value.atualizadoEm)>15*60000);
 ST.agenda=ag.status==='fulfilled'&&Array.isArray(ag.value?.eventos)?ag.value.eventos:[];
 ST.noticias=no.status==='fulfilled'&&Array.isArray(no.value?.itens)?w.DiarioMercadoPratica.noticias(no.value.itens):[];
 ST.praticaEm=Date.now();ST.carregando='';if(!ST.agenda.length&&!ST.noticias.length)ST.erro='Agenda e notícias indisponíveis agora. Você ainda pode colar uma notícia abaixo.';
 if(K().ativoKit())K().repinta()}
function vistaPratica(){
 verificarTitular();
 if(ST.material&&ST.voltar==='pratica')return vistaMaterial(ST.material,{topo:K().modoToggle()});
 if(!ST.agenda&&!ST.carregando)setTimeout(()=>carregarPratica().catch(()=>{}),0);
 const evs=(ST.agenda||[]).filter(e=>e&&e.t&&e.em).sort((a,b)=>(Number(b.imp)||0)-(Number(a.imp)||0)||Date.parse(a.em)-Date.parse(b.em)).slice(0,10).sort((a,b)=>Date.parse(a.em)-Date.parse(b.em));
 const ECON=/macro|economia|politica_economica|juros|infla|fiscal|cambio|commodit|bancos?_centra|mercado/i;
 const nots=w.DiarioMercadoPratica.noticias((ST.noticias||[]).filter(n=>n&&n.t&&(!n.tema||ECON.test(n.tema))).map(n=>{let titulo=n.t;try{if(typeof MK_TRADUCOES!=='undefined')titulo=MK_TRADUCOES.get(n.t)||n.t}catch(_){}return {...n,t:titulo}})).slice(0,12);
 ST._evs=evs;ST._nots=nots;
 const F={antes:'Agendado',durante:'Divulgado recentemente',depois:'Divulgado',pendente:'Sem resultado confirmado',indefinido:'Data indefinida'};
 const cardButton=(tipo,idx=0)=>'<button type="button" data-cp-pratica-card="'+tipo+':'+idx+'">Card rápido</button>';
 const modo=ST.praticaModo==='publicacao'?'Publicar':'Estudar',P=ST.panoramaPublico&&Date.now()-Date.parse(ST.panoramaPublico.coleta)<=30*60000?ST.panoramaPublico:null;
 return '<div class="ca-root de-editorial" role="region" aria-label="Mercado na prática">'+K().modoToggle()+
  '<div class="ca-head"><small>ESTUDOS / MERCADO NA PRÁTICA</small><div class="ca-h" role="heading" aria-level="2">Aprenda com o que está acontecendo</div><p>Transforme notícias, indicadores, panoramas e movimentos de mercado em estudos ou publicações educativas. Separe fatos confirmados de hipóteses.</p></div>'+
  nivelSel()+aviso()+
  '<div class="ca-card"><small>FINALIDADE</small><div class="ca-chips">'+[['estudo','Estudar'],['publicacao','Publicar']].map(([id,t])=>'<button type="button" data-cp-pratica-modo="'+id+'" class="'+(ST.praticaModo===id?'on':'')+'" aria-pressed="'+(ST.praticaModo===id)+'">'+t+'</button>').join('')+'<button type="button" data-cp-pratica-refresh="1">Atualizar</button></div></div>'+
  '<div class="ca-card"><small>CARDS DO MERCADO</small><p>Crie uma imagem com fatos disponíveis e uma explicação econômica geral, sem gerar uma nova análise. Escolha o formato:</p><div class="ca-chips">'+[['retrato','Retrato 4:5'],['quad','Quadrado 1:1'],['story','Stories 9:16']].map(([id,n])=>'<button type="button" data-cp-pratica-fmt="'+id+'" class="'+(ST.praticaCardFmt===id?'on':'')+'" aria-pressed="'+(ST.praticaCardFmt===id)+'">'+n+'</button>').join('')+'</div></div>'+
  '<div class="ca-card"><small>PANORAMA DE MERCADO</small>'+(P?'<p>Snapshot com atraso · '+esc(hora(P.coleta))+' · '+P.ativos.length+' ativos com horário de preço identificado.</p><div class="cp-lista">'+P.ativos.slice(0,6).map(a=>'<div class="cp-item"><div><b>'+esc(a.nome)+'</b><span class="cp-meta">'+esc(a.grupo)+'</span></div><span>'+esc(a.variacao.toFixed(2).replace('.',','))+'%</span></div>').join('')+'</div><button type="button" data-cp-panorama="1">'+modo+' panorama</button>'+cardButton('panorama'):'<p class="ca-nota">Snapshot recente indisponível. Você pode colar abaixo o panorama diário ou de fim de semana.</p>')+'<label>Período do texto importado <select class="cp-in" data-cp-pratica-periodo><option value="diario">Diário</option><option value="semanal">Semanal / fim de semana</option></select></label><textarea class="cp-in" data-cp-panorama-texto="1" rows="4" maxlength="6000" placeholder="Cole o panorama com a data, sessão e contexto."></textarea><button type="button" data-cp-panorama-colar="1">'+modo+' panorama importado</button></div>'+
  '<div class="ca-card"><small>EVENTOS DA SEMANA</small>'+(evs.length?'<div class="cp-lista">'+evs.map((e,i)=>{const f=fase(e),v=valorEvento(e);return '<div class="cp-item"><div><b>'+esc(e.t)+'</b><span class="cp-meta">'+esc([e.p,hora(e.em),e.per].filter(Boolean).join(' · '))+'</span>'+
   '<span class="cp-num">'+[w.DiarioMercadoPratica.has(e.proj)?'Proj. '+esc(e.proj):'',w.DiarioMercadoPratica.has(e.ant)?'Ant. '+esc(e.ant):'',w.DiarioMercadoPratica.has(v)&&['durante','depois'].includes(f)?'Saiu '+esc(v):''].filter(Boolean).join(' · ')+'</span></div><span class="cp-fase f-'+f+'">'+F[f]+'</span><button type="button" data-cp-evento="'+i+'">'+modo+'</button>'+cardButton('evento',i)+'</div>'}).join('')+'</div>':'<p class="ca-nota">'+(ST.carregando?'Carregando…':'Sem eventos na agenda desta semana.')+'</p>')+'</div>'+
  '<div class="ca-card"><small>NOTÍCIAS ECONÔMICAS</small>'+(ST.noticiasAntigas?'<p class="ca-nota">Cache anterior: confira a data das manchetes. Não são notícias ao vivo.</p>':'')+(nots.length?'<div class="cp-lista">'+nots.map((n,i)=>'<div class="cp-item"><div><b>'+esc(n.t)+'</b><span class="cp-meta">'+esc([n.fonte,hora(n.d)].filter(Boolean).join(' · '))+'</span></div><button type="button" data-cp-noticia="'+i+'">'+modo+'</button>'+cardButton('noticia',i)+'</div>').join('')+'</div>':'<p class="ca-nota">'+(ST.carregando?'Carregando…':'Nenhuma notícia econômica agora.')+'</p>')+'</div>'+
  '<div class="ca-card"><small>COLAR NOTÍCIA OU TEXTO</small><textarea class="cp-in" data-cp-colar="1" rows="4" maxlength="6000" placeholder="Cole a manchete ou o texto de uma notícia econômica"></textarea><button type="button" class="ca-btn-prim" data-cp-colar-ir="1">'+ic('ok',16)+' Explicar esta notícia</button></div>'+
  '</div>';
}

/* Estúdio de conhecimento */
function vistaEstudio(){
 verificarTitular();
 if(ST.material&&ST.voltar==='estd')return vistaMaterial(ST.material);
 const segs=[['criar','Criar'],['academia','Academia de Mercado'],['editorial','Central Editorial'],['livros','Livros do Cérebro'],['biblioteca','Minha biblioteca']];
 let corpo='';
 if(ST.secao==='criar')corpo='<div class="ca-card"><small>FINALIDADE</small><div class="ca-chips">'+[['estudo','Estudar'],['publicacao','Publicar']].map(([id,t])=>'<button type="button" data-cp-modo="'+id+'" class="'+(ST.modo===id?'on':'')+'" aria-pressed="'+(ST.modo===id)+'">'+t+'</button>').join('')+'</div><p class="ca-nota">Publicar prepara um texto educativo completo para o grupo, junto dos materiais de estudo.</p></div><div class="ca-card"><small>PERGUNTA, TEMA OU TEXTO</small><textarea class="cp-in" data-cp-pergunta="1" rows="5" maxlength="6000" placeholder="Ex.: Como a Selic afeta o dólar? Cole também um texto ou o conteúdo de uma notícia."></textarea>'+
  '<div class="ca-chips">'+['O que é uma tendência?','Como funcionam as médias móveis?','O que é um falso rompimento?','Como a Selic afeta o dólar?'].map(x=>'<button type="button" data-cp-exemplo="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div></div>'+
  '<div class="ca-card"><small>FORMATO PRINCIPAL</small><div class="ca-chips">'+FORMATOS.map(f=>'<button type="button" data-cp-formato="'+esc(f)+'" class="'+(ST.formato===f?'on':'')+'">'+esc(f)+'</button>').join('')+'</div></div>'+nivelSel()+
  '<div class="ca-card"><small>IMAGEM, GRÁFICO OU PRINT (OPCIONAL)</small><div class="cp-anexo-row"><label class="cp-anexo"><input type="file" accept="image/png,image/jpeg,image/webp" data-cp-imagem="1"><span>'+ic('baixar',16)+(ST.imagem?' Trocar imagem':' Anexar imagem')+'</span></label><small class="ca-nota">A IA lê só o que estiver legível (textos, eixos, números) e não inventa valores.</small></div>'+(ST.imagem?'<div class="cp-thumb"><img src="'+ST.imagem+'" alt="Imagem anexada"><button type="button" data-cp-tirar-img="1">Remover</button></div>':'')+'</div>'+
  '<button type="button" class="ca-btn-prim cp-gerar" data-cp-gerar="1">'+ic('ok',16)+(ST.modo==='publicacao'?' Criar publicação':' Criar material')+'</button>'+
  '<p class="ca-nota">Cada material inclui resumo, slides, mapa mental, flashcards e questionário; o formato escolhido recebe prioridade. A imagem anexada é reduzida no aparelho antes do envio e não é guardada.</p>';
 else if(ST.secao==='editorial'){if(!ST.indice&&!ST.carregando)setTimeout(()=>carregarIndice().then(()=>repinta()).catch(()=>{}),0);corpo=w.DiarioCentralEditorial?.painel(owner(),ST.editorial,ST.indice?.itens||[])||'<p>Central Editorial indisponível.</p>'}
 else if(ST.secao==='academia')corpo=(ST.academia.aula&&!emCurso()&&!w.DiarioCursos?.tem(ST.academia.aula)?'<div class="ca-card"><small>NÍVEL DO MATERIAL A GERAR</small>'+nivelSel()+'</div>':'')+(w.DiarioAcademiaMercado?.painel(owner(),emCurso()?Object.assign({},ST.academia,{daAula:true}):ST.academia)||'<p class="ca-nota">Academia indisponível.</p>');
 else if(ST.secao==='livros'){
  if(!ST.obras&&!ST.carregando)setTimeout(()=>carregarObras(),0);
  corpo='<p class="ca-nota">As aulas usam somente os trechos que você importou no Cérebro IA. Cadastre o sumário de cada livro (um capítulo por linha) para gerar uma aula por capítulo. Nada é inventado; se faltar material, a aula diz o que não cobre.</p>'+
   (ST.obras&&ST.obras.length?'<div class="cp-lista">'+ST.obras.map((o,i)=>'<div class="cp-item cp-obra"><div><b>'+esc(o.titulo_obra)+'</b><span class="cp-meta">'+esc([o.autor,(o.categoria||'').replace(/_/g,' '),o.blocos+' trechos'].filter(Boolean).join(' · '))+'</span>'+
    capitulosHtml(o,i)+'<input class="cp-in" data-cp-topico="'+i+'" maxlength="160" placeholder="Outro tópico (opcional)" aria-label="Tópico de '+esc(o.titulo_obra)+'"></div><button type="button" data-cp-obra="'+i+'">Gerar aula</button></div>').join('')+'</div>':
    '<p class="ca-nota">'+(ST.carregando?'Carregando seus livros…':logado()?'Nenhum livro no Cérebro ainda. Importe em Estudos › Cérebro IA.':'Entre na sua conta para ver seus livros.')+'</p>');
 }else{
  if(!ST.indice&&!ST.carregando)setTimeout(()=>carregarIndice().then(()=>repinta()).catch(()=>{}),0);
  const it=(ST.indice&&ST.indice.itens)||[],fav=it.filter(i=>i.fav),comQuiz=it.filter(i=>i.quiz&&i.quiz.t),ac=comQuiz.reduce((s,i)=>s+i.quiz.a,0),tot=comQuiz.reduce((s,i)=>s+i.quiz.t,0);
  const trilha=(w.CentralAprendizado&&w.CentralAprendizado.progresso())||{feitos:{},quiz:{}},revisar=Object.entries(trilha.quiz||{}).filter(([,q])=>(q.erros||[]).length).map(([id])=>id);
  const T=w.CentralEcoConteudo,proximo=T&&T.temas.find(t=>!trilha.feitos[t.id]);
  corpo='<div class="ca-kpis"><div class="ca-kpi"><small>Materiais criados</small><b>'+it.length+'</b></div><div class="ca-kpi"><small>Acertos nos materiais</small><b>'+(tot?Math.round(ac/tot*100)+'%':'—')+'</b><span class="ca-sub">'+ac+' de '+tot+'</span></div>'+
   '<div class="ca-kpi"><small>Trilha de economia</small><b>'+Object.keys(trilha.feitos||{}).length+(T?' de '+T.temas.length:'')+'</b><span class="ca-sub">temas concluídos</span></div></div>'+
   '<div class="ca-card"><small>RECOMENDADO PARA VOCÊ</small><ul class="cp-ul">'+[proximo?'Próximo tema da trilha: '+proximo.titulo:'Trilha de economia concluída.',revisar.length?'Revisar erros em '+revisar.length+' tema(s) da trilha.':'Nenhum erro pendente na trilha.',fav.length?'Favoritos: '+fav.slice(0,3).map(f=>f.titulo).join(', '):'Marque materiais como favoritos para revê-los.'].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>'+
   (it.length?'<div class="cp-lista">'+it.map(i=>'<div class="cp-item"><div><b>'+esc(i.titulo)+'</b><span class="cp-meta">'+esc([TIPOS[i.tipo],(NIVEIS.find(n=>n[0]===i.nivel)||[])[1],(i.criado||'').slice(0,10).split('-').reverse().join('/'),i.quiz&&i.quiz.t?i.quiz.a+'/'+i.quiz.t+' no quiz':''].filter(Boolean).join(' · '))+'</span></div>'+
    '<button type="button" data-cp-fav="'+i.id+'" aria-pressed="'+!!i.fav+'">'+ic('estrela',16)+(i.fav?' Favorito':' Favoritar')+'</button><button type="button" data-cp-abrir="'+i.id+'">Abrir</button><button type="button" data-cp-remover="'+i.id+'">Remover</button></div>').join('')+'</div>':'<p class="ca-nota">Sua biblioteca está vazia. Crie um material no Estúdio ou transforme uma notícia em estudo.</p>')+
   '<div class="ca-card"><small>LINKS COMPARTILHADOS</small>'+(ST.links?ST.links.length?'<div class="cp-lista">'+ST.links.map(l=>'<div class="cp-item"><div><b>'+esc(l.titulo||'Material')+'</b><span class="cp-meta">'+esc((l.criado||'').slice(0,10).split('-').reverse().join('/'))+'</span></div><button type="button" data-cp-copiar="'+esc(l.id)+'">Copiar link</button><button type="button" data-cp-revogar="'+esc(l.id)+'">Revogar</button></div>').join('')+'</div>':'<p class="ca-nota">Nenhum link ativo.</p>':'<button type="button" data-cp-links="1">Ver links ativos</button>')+'</div>';
 }
 /* v1686: curso aberto = só o curso na tela, sem o cabeçalho do Estúdio. */
 if(ST.secao==='academia'&&emCurso()){try{w.localStorage.setItem(CURSO_ABERTO,JSON.stringify({trilha:ST.academia.trilha,aula:ST.academia.aula||null}))}catch(_){}}
 if(ST.secao==='academia'&&(emCurso()||w.DiarioCursos?.daTrilha(ST.academia.trilha)))return '<div class="ca-root de-editorial cu-raiz" role="region" aria-label="Curso"><div class="ca-corpo">'+corpo+'</div></div>';
 return '<div class="ca-root de-editorial" role="region" aria-label="Estúdio de conhecimento"><div class="ca-head"><small>ESTUDOS / ESTÚDIO</small><div class="ca-h" role="heading" aria-level="2">Estúdio de conhecimento</div><p>Aprenda, organize suas pautas e transforme conhecimento em publicações. Crie materiais a partir de temas, livros ou acontecimentos do mercado.</p></div>'+
  '<div class="ca-chips de-secoes" role="group" aria-label="Seções do Estúdio">'+segs.map(([id,n])=>'<button type="button" data-cp-secao="'+id+'" class="'+(ST.secao===id?'on':'')+'" aria-pressed="'+(ST.secao===id)+'">'+n+'</button>').join('')+'</div>'+aviso()+corpo+'</div>';
}
/* v1081: sumário informado pelo usuário (um capítulo por linha), guardado no Diário sincronizado. */
function sumarios(){const p=w.CentralAprendizado&&w.CentralAprendizado.progresso();if(!p)return {};p.sumarios=p.sumarios||{};return p.sumarios}
function capitulosHtml(o,i){const caps=sumarios()[o.titulo_obra]||[];
 return (caps.length?'<div class="ca-chips cp-caps" role="group" aria-label="Capítulos">'+caps.map((c,k)=>'<button type="button" data-cp-cap="'+i+':'+k+'">'+esc(c)+'</button>').join('')+'</div>':'')+
  '<details class="cp-sumario"><summary>'+(caps.length?'Editar sumário ('+caps.length+' capítulos)':'Cadastrar sumário')+'</summary><textarea class="cp-in" data-cp-sum="'+i+'" rows="5" maxlength="4000" placeholder="Capítulo 1 — Introdução&#10;Capítulo 2 — ...">'+esc(caps.join('\n'))+'</textarea><button type="button" data-cp-sum-salvar="'+i+'">Salvar sumário</button></details>'}
async function carregarObras(){
 ST.carregando='Carregando seus livros…';repinta();
 try{const titular=owner(),api=w.DiarioCerebroIA?.api;if(!api)throw Error('Biblioteca local indisponível.');
  const j=await api({acao:'obras_estudio'});
  if(owner()!==titular)throw Error('A conta mudou durante a consulta.');
  ST.obras=(j.obras||[]).filter(o=>o&&o.titulo_obra).slice(0,80);
 }catch(e){ST.obras=[];ST.erro='Não foi possível carregar os livros: '+e.message}
 ST.carregando='';repinta()}

/* ---------- integração ---------- */
// v1690: a vista "curso" (curso aberto dentro de Aulas) funciona como o Estúdio por baixo.
const esv=()=>{try{return typeof tab!=='undefined'&&tab==='estudos'&&typeof ESV!=='undefined'?(ESV==='curso'?'estd':ESV):''}catch(_){return ''}};
const emCurso=()=>{try{return typeof tab!=='undefined'&&tab==='estudos'&&typeof ESV!=='undefined'&&ESV==='curso'}catch(_){return false}};
const CURSO_ABERTO='diario-curso-aberto-v1690';
function repinta(){if(esv()==='econ')return K().repinta();const raiz=d.querySelector('.ca-root');if(!raiz||esv()!=='estd'){try{if(typeof render==='function')render()}catch(_){}return}
 if(w.DiarioIdentidadeEditorial)return w.DiarioIdentidadeEditorial.repor(raiz,vistaEstudio(),()=>K().ligarMapa());
 const y=w.scrollY,tmp=d.createElement('div');tmp.innerHTML=vistaEstudio();raiz.replaceWith(tmp.firstElementChild);K().ligarMapa();try{w.scrollTo(0,y)}catch(_){}}
const original=typeof vEstudos==='function'?vEstudos:null;
if(original){vEstudos=function(){if(esv()!=='estd')return original.apply(this,arguments);
 // v1690: curso aberto em Aulas. Sem curso na memória (app reaberto), volta o que estava aberto; se nada, a lista de Aulas.
 if(emCurso())verificarTitular();
 if(emCurso()&&!(ST.secao==='academia'&&ST.academia&&ST.academia.trilha&&ST.academia.trilha!=='todos')){let u=null;try{u=JSON.parse(w.localStorage.getItem(CURSO_ABERTO)||'null')}catch(_){}
  if(u&&u.trilha){ST.material=null;ST.secao='academia';ST.academia={trilha:u.trilha,aula:u.aula||null}}else{ESV='aul';return original.apply(this,arguments)}}setTimeout(()=>K()&&K().ligarMapa(),0);return '<h1>Estudos</h1>'+vistaEstudio()}}
async function executar(params,voltar,pautaId){
 const titular=owner();
 ST.erro='';ST.carregando='Preparando o material… isso leva até um minuto na primeira vez.';repinta();
 try{const m=await obterOuGerar(params);if(owner()!==titular)throw Error('A conta mudou durante a geração.');if(pautaId&&m.publicacao)w.DiarioCentralEditorial.vincular(titular,pautaId,m.id,m.publicacao);ST.cardEstilo='auto';ST.cardDraft=null;ST.material=m;ST.voltar=voltar;ST.aba=params.formato==='Cards educativos'?'cards':m.publicacao?'publicacao':'resumo';ST.slide=0;ST.flash=0;ST.editar=false}
 catch(e){if(e&&e.name==='AbortError'){ST.carregando='';return}ST.erro=e.message||'Não foi possível gerar agora.'}
 ST.carregando='';repinta();try{d.querySelector('.ca-root')?.scrollIntoView({block:'start'})}catch(_){}}
async function expandirMapaRamo(m,ri,si){
 const r=m&&m.mapa&&m.mapa.ramos&&m.mapa.ramos[ri];if(!r)return;
 const sub=Number.isInteger(si)&&Array.isArray(r[3])&&r[3][si]?r[3][si][0]:'';
 const exist=(Array.isArray(r[3])?r[3]:[]).map(x=>x[0]);
 ST.erro='';ST.carregando='Expandindo novas linhas em "'+(sub||r[0])+'"…';repinta();
 try{
  const at=await token();
  ctrl?.abort();ctrl=new AbortController();
  let novos=[];
  const trechos=await trechosEstudo({tema:m.titulo+' '+r[0]+' '+sub});
  const res=await fetch(MATERIAL,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+at},
   body:JSON.stringify({acao:'expandir_mapa',tema:m.titulo,ramo:r[0],subtopico:sub,nivel:m.nivel||ST.nivel,existentes:exist,trechos}),
   signal:AbortSignal.any?AbortSignal.any([ctrl.signal,AbortSignal.timeout(65000)]):ctrl.signal});
  const j=await res.json().catch(()=>({}));
  if(res.ok&&Array.isArray(j.itens)&&j.itens.length){
   novos=j.itens.map(x=>[txt(x.nome||x.titulo,50),txt(x.definicao||x.explicacao,240)]).filter(x=>x[0]);
  }else if(res.status===400&&/desconhecida/i.test(String(j.erro||''))){
   // Fallback caso a Edge Function ainda não tenha sido republicada com acao=expandir_mapa
   const m2=await gerar({tipo:'estudio',nivel:m.nivel||ST.nivel,tema:'Subtópicos práticos de "'+(sub||r[0])+'" em '+m.titulo,entrada:m.resumo.slice(0,500),formato:'Mapa mental'});
   novos=(m2.mapa?.ramos||[]).slice(0,4).map(x=>[txt(x[0],50),txt(x[2]||x[1],240)]).filter(x=>x[0]);
  }else{
   throw Error(j.erro||j.error||'Não foi possível expandir este ramo agora.');
  }
  const vistos=new Set(exist.map(x=>x.toLowerCase()));
  const add=novos.filter(x=>!vistos.has(x[0].toLowerCase()));
  if(!add.length)throw Error('Nenhum subtópico novo retornado para este ramo.');
  r[3]=(Array.isArray(r[3])?r[3]:[]).concat(add).slice(0,12);
  K()?.abrirRamoMapa?.(ri);
  if(m.id&&m.id!=='pub')await salvarMaterial(m).catch(()=>{});
 }catch(e){
  if(e&&e.name==='AbortError'){ST.carregando='';return}
  ST.erro=e.message||'Não foi possível expandir este ramo agora.';
 }
 ST.carregando='';repinta();
}
d.addEventListener('click',async e=>{
 const b=e.target.closest&&e.target.closest('[data-ce-semana],[data-ce-planejar],[data-ce-adicionar],[data-ce-ideia],[data-ce-gerar],[data-ce-remover],[data-ce-revisar],[data-ce-publicado],[data-cp-pratica-fmt],[data-cp-pratica-card],[data-cp-pratica-modo],[data-cp-pratica-refresh],[data-cp-panorama],[data-cp-panorama-colar],[data-ac-trilha],[data-ac-aula],[data-ac-voltar],[data-ac-concluir],[data-ac-professor],[data-ac-card],[data-ac-colecao],[data-ac-grafico],[data-ac-gerar],[data-cp-modo],[data-cp-salvar-publicacao],[data-cp-copiar-publicacao],[data-cp-nivel],[data-cp-sum-salvar],[data-cp-cap],[data-cp-tirar-img],[data-cp-evento],[data-cp-noticia],[data-cp-colar-ir],[data-cp-secao],[data-cp-exemplo],[data-cp-formato],[data-cp-gerar],[data-cp-obra],[data-cp-abrir],[data-cp-remover],[data-cp-fav],[data-cp-links],[data-cp-copiar],[data-cp-revogar],[data-cp-fechar],[data-cp-aba],[data-cp-slide],[data-cp-tela],[data-cp-virar],[data-cp-flash],[data-cp-resp],[data-cp-editar],[data-cp-salvar-ed],[data-cp-mover],[data-cp-tirar],[data-cp-aprof],[data-cp-aprofundar],[data-cp-expand-map],[data-cp-aurea],[data-cp-exp],[data-cp-col-tipo],[data-cp-col-fmt],[data-cp-col-move],[data-cp-col-index],[data-cp-col-preview],[data-cp-col-zip],[data-cp-card-estilo],[data-cp-card-save],[data-cp-card-reset],[data-cp-png],[data-cp-link]');
 if(!b)return;const pub=!!b.closest('.cp-publico');if(!pub){const noCurso=emCurso();if(verificarTitular()){
  // v1706: a conta termina de entrar depois da primeira pintura. Capítulo de curso é conteúdo público: o toque segue, só o que era da conta anterior é limpo.
  const alvo=noCurso&&b.dataset.acAula&&w.DiarioAcademiaMercado?.get(b.dataset.acAula);
  if(!alvo){repinta();return}ST.secao='academia';ST.academia={trilha:alvo.trilha,aula:null}}}if(!pub&&!['econ','estd'].includes(esv()))return;
 const ds=b.dataset,m=pub?w.__cpPublico:ST.material,voltar=esv()==='econ'?'pratica':'estd';
 const rp=()=>pub?pintaPublico():repinta();
 try{
  if(!pub&&esv()==='estd'&&ST.secao==='academia'&&!ST.material&&w.DiarioAcademiaMercado){
   const A=w.DiarioAcademiaMercado;
   // v1690: curso aberto pelo Estúdio passa para Aulas, o mesmo lugar do cartão do curso.
   const praAulas=()=>{if(emCurso()||typeof ESV==='undefined')return false;ESV='curso';try{if(typeof render==='function')render();w.scrollTo(0,0)}catch(_){}return true};
   if(ds.acTrilha){ST.academia.trilha=ds.acTrilha;ST.academia.aula=null;if(ds.acTrilha!=='todos'&&praAulas())return;rp();return}
   if(ds.acAula){const a=A.get(ds.acAula);if(a){ST.academia.aula=a.id;ST.academia.trilha=a.trilha;if(praAulas()){if(w.DiarioCursos?.tem(a.id))w.DiarioCursos.noTopo(ds.cursoProva);return}rp();if(w.DiarioCursos?.tem(a.id))w.DiarioCursos.noTopo(ds.cursoProva)}return}
   if(ds.acVoltar){const cu=w.DiarioCursos?.tem(ST.academia.aula);ST.academia.aula=null;rp();if(cu)w.DiarioCursos.noTopo();return}
   if(ds.acConcluir){if(!A.marcar(owner(),ds.acConcluir))ST.erro='Não foi possível guardar o progresso neste aparelho.';rp();return}
   if(ds.acProfessor||ds.acCard||ds.acColecao||ds.acGrafico){
    const a=A.get(ST.academia.aula),P=w.DiarioProfessorAurea;if(!a||!P)return;const mat=P.materialAcademia(a),titular=owner();
    if(ds.acProfessor)return K().aureaTexto(P.pergunta(mat,ds.acProfessor));
    if(ds.acCard)return K().salvarCanvas(w.DiarioCardsEducativos.canvas(mat,ds.acCard,d,'auto',null,{resumoCompleto:true}),'diario-trader-'+a.id+'-'+ds.acCard+'.png',a.titulo);
    if(ds.acGrafico){const kind=P.grafico(a.id);if(!kind)return;b.disabled=true;try{await w.DiarioGraficosEditorais.carregarMotor();if(owner()!==titular||ST.academia.aula!==a.id||ST.secao!=='academia'||esv()!=='estd')return;const g=w.DiarioGraficosEditorais.desenhar(kind,ds.acGrafico,d);return w.DiarioIdentidadeEditorial.previewPNG(g.png,'diario-trader-'+a.id+'-'+ds.acGrafico+'.png')}finally{b.disabled=false}}
    if(ds.acColecao){b.disabled=true;try{const C=w.DiarioColecoesEducativas,items=C.montar(mat,'aula'),valid=()=>owner()===titular&&ST.academia.aula===a.id&&ST.secao==='academia'&&esv()==='estd';const blob=await C.preparar(items,'retrato',d,'auto',{},()=>{},valid);if(valid())w.DiarioIdentidadeEditorial.previewZIP(blob,'diario-trader-'+a.id+'.zip',items.length)}finally{b.disabled=false}return}
   }
   if(ds.acGerar){const a=A.get(ds.acId);if(!a||ST.carregando)return;return executar({tipo:'estudio',nivel:ST.nivel,tema:a.titulo,entrada:A.entrada(a),formato:ST.formato,modo:ds.acGerar==='publicacao'?'publicacao':'estudo'},'estd')}
  }
  const CE=w.DiarioCentralEditorial;
  if(!pub&&CE&&esv()==='estd'&&ST.secao==='editorial'&&!m){
   if(ds.ceSemana!=null){const n=Number(ds.ceSemana);ST.editorial.data=n?CE.somar(ST.editorial.data||CE.hoje(),n):CE.hoje();rp();return}
   if(ds.cePlanejar){CE.planejarSemana(owner(),ST.editorial.data||CE.hoje());rp();return}
   if(ds.ceIdeia!=null){const p=CE.pautas[Number(ds.ceIdeia)];if(p){d.querySelector('[data-ce-tema]').value=p[1];d.querySelector('[data-ce-serie]').value=p[0];d.querySelector('[data-ce-tema]').focus()}return}
   if(ds.ceAdicionar){const get=k=>d.querySelector('[data-ce-'+k+']')?.value;const p=CE.cadastrar(owner(),{tema:get('tema'),serie:get('serie'),data:get('data')});ST.editorial.data=p.data;rp();return}
   if(ds.ceRemover){if(confirm('Remover esta pauta? O material criado permanece na biblioteca.')){CE.remover(owner(),ds.ceRemover);rp()}return}
   if(ds.ceGerar){const p=CE.ler(owner()).pautas.find(x=>x.id===ds.ceGerar);if(!p||ST.carregando)return;return executar({tipo:'estudio',nivel:ST.nivel,tema:p.tema,entrada:'Série editorial: '+CE.series.find(s=>s[0]===p.serie)?.[1]+'. Explique o tema com exemplos, limitações e erros comuns.',formato:ST.formato,modo:'publicacao'},'estd',p.id)}
  }
  if(!pub&&m&&CE&&(ds.ceRevisar||ds.cePublicado)){
   const atual=d.querySelector('[data-cp-ed-publicacao]')?.value.trim();
   if(atual!==m.publicacao)throw Error('Salve as alterações do texto antes da revisão.');
   if(ds.ceRevisar){CE.revisar(owner(),m.id,m.publicacao,[...d.querySelectorAll('[data-ce-check]:checked')].map(x=>x.dataset.ceCheck));rp();return}
   if(ds.cePublicado&&confirm('Confirma que você já compartilhou este texto fora do app?')){CE.publicado(owner(),m.id,m.publicacao,new Date(),m.titulo);rp();return}
  }
  if(ds.cpModo){ST.modo=ds.cpModo==='publicacao'?'publicacao':'estudo';d.querySelectorAll('[data-cp-modo]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b))});const btn=d.querySelector('[data-cp-gerar]');if(btn)btn.textContent=ST.modo==='publicacao'?'Criar publicação':'Criar material';return}
  if(ds.cpSalvarPublicacao&&m&&!pub){const texto=String(d.querySelector('[data-cp-ed-publicacao]')?.value||'').trim().slice(0,6000);if(!texto)throw Error('O texto não pode ficar vazio.');m.publicacao=texto;await salvarMaterial(m);CE?.invalidate(owner(),m.id,texto);rp();return}
  if(ds.cpCopiarPublicacao&&m&&!pub){const texto=String(d.querySelector('[data-cp-ed-publicacao]')?.value||m.publicacao||'').trim();if(!texto)return;if(texto!==m.publicacao)throw Error('Salve o texto antes de copiar.');if(CE&&!['pronto','publicado'].includes(CE.estado(owner(),m.id,texto).status))throw Error('Conclua o checklist de revisão antes de copiar.');await navigator.clipboard.writeText(texto);return}
  if(ds.cpNivel){ST.nivel=ds.cpNivel;rp();return}
  if(ds.cpSecao){ST.secao=ds.cpSecao;if(ST.secao==='livros')ST.obras=null;ST.erro='';rp();return}
  if(ds.cpExemplo){const t=d.querySelector('[data-cp-pergunta]');if(t)t.value=ds.cpExemplo;return}
  if(ds.cpFormato){ST.formato=ds.cpFormato;d.querySelectorAll('[data-cp-formato]').forEach(x=>x.classList.toggle('on',x===b));return}
  if(ds.cpGerar){const q=(d.querySelector('[data-cp-pergunta]')?.value||'').trim();if(q.length<3&&!ST.imagem){ST.erro='Escreva uma pergunta, cole um texto ou anexe uma imagem.';rp();return}
   const img=ST.imagem;ST.imagem=null;return executar({tipo:'estudio',nivel:ST.nivel,tema:(q||'Explique a imagem anexada').length<=400?(q||'Explique a imagem anexada'):q.slice(0,120),entrada:q.length>400?q:'',formato:ST.formato,modo:ST.modo,...(img?{imagem:img}:{})},'estd')}
  if(ds.cpTirarImg){ST.imagem=null;rp();return}
  if(ds.cpPraticaModo){ST.praticaModo=ds.cpPraticaModo==='publicacao'?'publicacao':'estudo';rp();return}
  if(ds.cpPraticaRefresh){if(ST.carregando)return;ST.praticaEm=0;ST.erro='';await carregarPratica();return}
  if(ds.cpPraticaFmt){if(Object.hasOwn(w.DiarioCardsEducativos.FORMATOS,ds.cpPraticaFmt)){ST.praticaCardFmt=ds.cpPraticaFmt;rp()}return}
  if(ds.cpPraticaCard){const [tipo,idx]=ds.cpPraticaCard.split(':'),i=Number(idx),dado=tipo==='panorama'?ST.panoramaPublico:tipo==='evento'?ST._evs?.[i]:tipo==='noticia'?ST._nots?.[i]:null;
   const mat=w.DiarioMercadoPratica.materialRapido(tipo,dado),fmt=ST.praticaCardFmt,cv=w.DiarioCardsEducativos.canvas(mat,fmt,d,'editorial',null,{resumoCompleto:true});
   return K().salvarCanvas(cv,'diario-trader-mercado-'+tipo+'-'+fmt+'.png',mat.titulo)}
  if(ds.cpPanorama){const P=ST.panoramaPublico;if(!P||ST.carregando)return;if(Date.now()-Date.parse(P.coleta)>30*60000){ST.erro='Snapshot anterior. Atualize antes de gerar.';rp();return}return executar({tipo:'estudio',nivel:ST.nivel,tema:'Panorama de mercado',entrada:w.DiarioMercadoPratica.entradaPanorama(P),formato:'Cards educativos',modo:ST.praticaModo,data:hora(P.coleta)},'pratica')}
  if(ds.cpPanoramaColar){const q=(d.querySelector('[data-cp-panorama-texto]')?.value||'').trim();if(q.length<40){ST.erro='Cole o panorama com data e contexto (mínimo 40 caracteres).';rp();return}return executar({tipo:'estudio',nivel:ST.nivel,tema:d.querySelector('[data-cp-pratica-periodo]')?.value==='semanal'?'Panorama semanal explicado':'Panorama diário explicado',entrada:w.DiarioMercadoPratica.entradaImportada(q,d.querySelector('[data-cp-pratica-periodo]')?.value),formato:'Cards educativos',modo:ST.praticaModo},'pratica')}
  if(ds.cpEvento!=null){const ev=ST._evs&&ST._evs[Number(ds.cpEvento)];if(!ev||ST.carregando)return;
   return executar({tipo:'evento',nivel:ST.nivel,tema:ev.t,entrada:w.DiarioMercadoPratica.entradaEvento(ev),formato:'Cards educativos',fonte:'Agenda econômica',data:hora(ev.em),modo:ST.praticaModo},'pratica')}
  if(ds.cpNoticia!=null){const n=ST._nots&&ST._nots[Number(ds.cpNoticia)];if(!n||ST.carregando)return;
   return executar({tipo:'noticia',nivel:ST.nivel,tema:n.t.slice(0,300),entrada:w.DiarioMercadoPratica.entradaNoticia(n),formato:'Cards educativos',fonte:n.fonte,data:hora(n.d),link:n.l,modo:ST.praticaModo},'pratica')}
  if(ds.cpColarIr){const q=(d.querySelector('[data-cp-colar]')?.value||'').trim();if(q.length<20||/^https?:\/\/\S+$/.test(q)){ST.erro='Cole a manchete ou texto da notícia, não apenas o link.';rp();return}
   return executar({tipo:'noticia',nivel:ST.nivel,tema:q.slice(0,200),entrada:q,modo:ST.praticaModo},'pratica')}
  if(ds.cpSumSalvar!=null){const o=ST.obras&&ST.obras[Number(ds.cpSumSalvar)];if(!o)return;const v=(d.querySelector('[data-cp-sum="'+ds.cpSumSalvar+'"]')?.value||'');
   const caps=[...new Set(v.split(/\n+/).map(x=>txt(x,160)).filter(Boolean))].slice(0,80);const S=sumarios();if(caps.length)S[o.titulo_obra]=caps;else delete S[o.titulo_obra];w.CentralAprendizado.grava();rp();return}
  if(ds.cpCap){const [oi,ci]=ds.cpCap.split(':').map(Number),o=ST.obras&&ST.obras[oi],c=o&&(sumarios()[o.titulo_obra]||[])[ci];if(!c)return;
   return executar({tipo:'livro',nivel:ST.nivel,tema:c,obra:o.titulo_obra,obra_id:o.obra_id},'estd')}
  if(ds.cpObra!=null){const o=ST.obras&&ST.obras[Number(ds.cpObra)];if(!o)return;const top=(d.querySelector('[data-cp-topico="'+ds.cpObra+'"]')?.value||'').trim();
   return executar({tipo:'livro',nivel:ST.nivel,tema:top||('Visão geral de '+o.titulo_obra),obra:o.titulo_obra,obra_id:o.obra_id},'estd')}
  if(ds.cpAbrir){const titular=owner();ST.carregando='Abrindo…';rp();const mm=await abrirMaterial(ds.cpAbrir);if(owner()!==titular)throw Error('Conta alterada.');ST.cardEstilo='auto';ST.cardDraft=null;ST.material=mm;ST.voltar='estd';ST.aba=mm.publicacao?'publicacao':'resumo';ST.slide=0;ST.carregando='';rp();return}
  if(ds.cpRemover){if(!confirm('Remover este material da sua biblioteca?'))return;await removerMaterial(ds.cpRemover);rp();return}
  if(ds.cpFav){const it=ST.indice.itens.find(i=>i.id===ds.cpFav);if(it){it.fav=!it.fav;await salvarIndice()}rp();return}
  if(ds.cpLinks){ST.links=await listarLinks();rp();return}
  if(ds.cpCopiar){const u=APP+'#aprender='+ds.cpCopiar;try{await navigator.clipboard.writeText(u);alert('Link copiado.')}catch(_){prompt('Copie o link:',u)}return}
  if(ds.cpRevogar){if(!confirm('Revogar o link? Quem tiver o endereço não verá mais o material.'))return;await revogar(ds.cpRevogar);ST.links=await listarLinks();rp();return}
  if(ds.cpFechar){ST.cardDraft=null;ST.material=null;ST.editar=false;ST.erro='';rp();return}
  if(ds.cpAba){if(m&&!pub)salvarCardDraft(m,b.closest('.ca-root'));ST.aba=ds.cpAba;ST.editar=false;ST.virado=false;rp();return}
  if(ds.cpSlide){ST.slide+=Number(ds.cpSlide);rp();return}
  if(ds.cpTela&&m){K().abrirTela(m,slidesDe(m));return}
  if(ds.cpVirar){ST.virado=!ST.virado;rp();return}
  if(ds.cpFlash){ST.flash+=Number(ds.cpFlash);ST.virado=false;rp();return}
  if(ds.cpResp&&m){const [qi,oi]=ds.cpResp.split(':').map(Number),k=m.id||'pub',R=ST.quiz[k]=ST.quiz[k]||{};R[qi]=oi;
   if(!pub&&Object.keys(R).length===m.quiz.length&&ST.indice){const it=ST.indice.itens.find(i=>i.id===m.id);if(it){it.quiz={a:m.quiz.filter((q,i)=>R[i]===q[2]).length,t:m.quiz.length};salvarIndice().catch(()=>{})}}
   rp();return}
  if(ds.cpEditar){ST.editar=!ST.editar;rp();return}
  if(ds.cpMover&&m){lerEditor(m);const [i,dlt]=ds.cpMover.split(':').map(Number),j=i+dlt;if(j>=0&&j<m.slides.length){const x=m.slides[i];m.slides[i]=m.slides[j];m.slides[j]=x}rp();return}
  if(ds.cpTirar&&m){lerEditor(m);m.slides.splice(Number(ds.cpTirar),1);rp();return}
  if(ds.cpSalvarEd&&m){lerEditor(m);ST.editar=false;ST.carregando='Salvando…';rp();await salvarMaterial(m);ST.carregando='';rp();return}
  if(ds.cpAprof){const x=d.querySelector('[data-cp-aprof-box]');if(x)x.hidden=!x.hidden;return}
  if(ds.cpAprofundar&&m){return executar({tipo:'estudio',nivel:ST.nivel,tema:'Aprofundar "'+ds.cpAprofundar+'" no contexto de: '+m.titulo,entrada:m.resumo.slice(0,800)},voltar)}
  if(ds.cpExpandMap!=null&&m&&!pub){const pts=String(ds.cpExpandMap).split(':');return expandirMapaRamo(m,Number(pts[0]),pts.length>1?Number(pts[1]):null)}
  if(ds.cpAurea&&m){K().aureaTexto('Estou estudando "'+m.titulo+'". Resumo: '+m.resumo.slice(0,300)+' Pode me explicar melhor e dar outro exemplo?');return}
  if(ds.cpExp){const x=d.querySelector('[data-cp-exp-box]');if(x)x.hidden=!x.hidden;return}
  if(m&&!pub&&w.DiarioColecoesEducativas&&(ds.cpColTipo||ds.cpColFmt||ds.cpColMove||ds.cpColIndex!==undefined||ds.cpColPreview||ds.cpColZip)){
   const C=w.DiarioColecoesEducativas,S=colecaoState(m),D=cardDraft(m),items=C.montar(m,S.tipo),titular=owner(),valid=()=>owner()===titular&&ST.material===m&&ST.aba==='colecoes'&&K().ativoKit();
   if(S.busy)return;
   if(ds.cpColTipo&&Object.hasOwn(C.TIPOS,ds.cpColTipo)){S.tipo=ds.cpColTipo;S.i=0;rp();return}
   if(ds.cpColFmt&&Object.hasOwn(C.FORMATOS,ds.cpColFmt)){S.fmt=ds.cpColFmt;rp();return}
   if(ds.cpColMove||ds.cpColIndex!==undefined){const i=ds.cpColIndex!==undefined?Number(ds.cpColIndex):S.i+Number(ds.cpColMove);if(Number.isInteger(i))S.i=Math.max(0,Math.min(items.length-1,i));rp();return}
   if(ds.cpColPreview&&items[S.i]){const item=items[S.i],cv=C.render(item,S.fmt,d,ST.cardEstilo,D.config);return K().salvarCanvas(cv,'diario-trader-card-'+String(item.numero).padStart(2,'0')+'-'+S.fmt+'.png',item.titulo)}
   if(ds.cpColZip&&items.length){
    S.busy=true;b.disabled=true;const status=b.closest('.ca-card')?.querySelector('[data-cp-col-status]');
    try{if(status)status.textContent='Preparando '+items.length+' imagens…';const blob=await C.preparar(items,S.fmt,d,ST.cardEstilo,D.config,(n,total)=>{if(status)status.textContent=n+' de '+total+' cards preparados.'},valid);if(!valid())throw Error('Material alterado durante a exportação.');w.DiarioIdentidadeEditorial.previewZIP(blob,'diario-trader-'+S.tipo+'-'+S.fmt+'.zip',items.length)}
    finally{S.busy=false;b.disabled=false}
    return;
   }
  }
  if((ds.cpCardSave||ds.cpCardReset)&&m&&!pub){const D=cardDraft(m);if(ds.cpCardReset){delete D.edicoes[w.DiarioCardsEducativos.selecionarEstilo(m,ST.cardEstilo)];D.config={};rp()}else{salvarCardDraft(m,b.closest('.ca-root'));b.closest('details').open=false}return}
  if(ds.cpCardEstilo&&m&&!pub){salvarCardDraft(m,b.closest('.ca-root'));if(ds.cpCardEstilo==='auto'||Object.hasOwn(w.DiarioCardsEducativos.ESTILOS,ds.cpCardEstilo)){ST.cardEstilo=ds.cpCardEstilo;rp()}return}
  if(ds.cpPng&&m){if(!pub)salvarCardDraft(m,b.closest('.ca-root'));b.disabled=true;try{ds.cpPng==='pdf'?await exportarPdf(m):ds.cpPng==='pptx'?await exportarPptx(m):await exportarPng(m,ds.cpPng,b)}finally{b.disabled=false}return}
  if(ds.cpLink&&m){if(m.publicacao&&CE&&!['pronto','publicado'].includes(CE.estado(owner(),m.id,m.publicacao).status))throw Error('Revise a publicação antes de criar um link público.');b.disabled=true;try{await compartilhar(m)}finally{b.disabled=false}return}
 }catch(err){ST.carregando='';ST.erro=err.message||'Falha na operação.';rp()}
},true);

/* v1081: imagem anexada no Estúdio — reduzida no aparelho (máx. 1280 px, JPEG) antes de enviar. */
async function reduzirImagem(file){
 if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('Use uma imagem PNG, JPEG ou WEBP.');
 if(file.size>15*1024*1024)throw Error('Imagem muito grande (máximo 15 MB).');
 const bmp=await createImageBitmap(file),esc=Math.min(1,1280/Math.max(bmp.width,bmp.height)),cv=d.createElement('canvas');
 cv.width=Math.round(bmp.width*esc);cv.height=Math.round(bmp.height*esc);const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(bmp,0,0,cv.width,cv.height);bmp.close?.();
 let q=0.85,url=cv.toDataURL('image/jpeg',q);while(url.length>1100000&&q>0.4){q-=0.15;url=cv.toDataURL('image/jpeg',q)}
 if(url.length>1150000)throw Error('Não foi possível reduzir a imagem o suficiente.');return url}
d.addEventListener('change',async e=>{const el=e.target;if(!el||!el.matches||!el.matches('[data-cp-imagem]')||esv()!=='estd')return;const f=el.files&&el.files[0];if(!f)return;
 const q=d.querySelector('[data-cp-pergunta]')?.value||'';
 try{ST.imagem=await reduzirImagem(f);ST.erro=''}catch(err){ST.erro=err.message}repinta();const t=d.querySelector('[data-cp-pergunta]');if(t&&q)t.value=q});

/* ---------- visualizador público de link compartilhado (sem login) ---------- */
function pintaPublico(){const el=d.getElementById('cp-publico');if(!el||!w.__cpPublico)return;
 el.querySelector('.cp-pub-corpo').innerHTML=vistaMaterial(w.__cpPublico,{publico:true});K()&&K().ligarMapa()}
async function abrirPublico(){
 const mm=/#aprender=([a-f0-9]{32})\b/.exec(location.hash||'');if(!mm||!K())return;
 d.getElementById('cp-publico')?.remove();
 const el=d.createElement('div');el.id='cp-publico';el.className='cp-publico';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Material compartilhado');
 el.innerHTML='<div class="cp-pub-top"><b>Material compartilhado · Diário Trader</b><button type="button" data-cp-pub-fechar="1" aria-label="Fechar">'+ic('fechar',20)+'</button></div><div class="cp-pub-corpo"><p class="cp-status">Carregando…</p></div>';
 d.body.appendChild(el);
 el.addEventListener('click',ev=>{if(ev.target.closest('[data-cp-pub-fechar]')){el.remove();try{history.replaceState(null,'',location.pathname+location.search)}catch(_){}}});
 try{const r=await fetch(SYNC+'/v1/aprender/publico/'+mm[1],{credentials:'omit',mode:'cors',signal:AbortSignal.timeout(15000)});const j=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(r.status===404?'Este link foi revogado ou não existe.':'Não foi possível abrir o material.');
  w.__cpPublico=normaliza(j.material,{tipo:j.material.tipo,nivel:j.material.nivel,fontes:j.material.fontes,fonte:j.material.origem?.fonte,data:j.material.origem?.data,link:j.material.origem?.link,obra:j.material.origem?.obra});
  w.__cpPublico.id='pub';ST.aba='resumo';pintaPublico()}
 catch(e){el.querySelector('.cp-pub-corpo').innerHTML='<p class="cp-erro">'+esc(e.message)+'</p>'}}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',()=>setTimeout(abrirPublico,600));else setTimeout(abrirPublico,600);
w.addEventListener('hashchange',()=>{if(/#aprender=/.test(location.hash||''))abrirPublico()});

const css=d.createElement('style');css.id='cp1080-css';css.textContent=`
.cp-guia{margin-top:12px;display:grid;gap:8px}.cp-guia h3{margin:0;font-size:15px;color:#E2E8F0}
.cp-ramo{border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07));border-radius:12px;background:var(--lg-l2,rgba(255,255,255,.035));padding:0 12px}
.cp-ramo>summary{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:44px;cursor:pointer;list-style:none}.cp-ramo>summary::-webkit-details-marker{display:none}
.cp-ramo>summary b{font-size:14px;color:#E2E8F0}.cp-ramo>summary small{flex-basis:100%;margin:-6px 0 8px 32px;font-size:12px;color:#94A3B8}
.cp-ramo-n{width:22px;height:22px;border-radius:999px;display:inline-grid;place-items:center;font-size:12px;font-weight:700;color:#1B1204;background:#FBBF24;font-variant-numeric:tabular-nums}
.cp-ramo p{margin:0 0 10px;font-size:13.5px;line-height:1.55;color:#CBD5E1}.cp-ramo dl{margin:0 0 12px;display:grid;gap:6px}
.cp-ramo dt{font-size:13px;font-weight:700;color:#E2E8F0}.cp-ramo dd{margin:0 0 4px;font-size:13px;line-height:1.5;color:#94A3B8}
.cp-status{margin:0;color:#94A3B8;font-size:13px}.cp-erro{margin:0;color:#FCA5A5;font-size:13px}
.cp-lista{display:grid;gap:8px;margin-top:8px}
.cp-item{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:12px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07));background:var(--lg-l2,rgba(255,255,255,.035));min-width:0}
.cp-item>div{flex:1 1 260px;min-width:0;display:grid;gap:3px}.cp-item b{font-size:14px;line-height:1.4;color:#E2E8F0;word-break:normal}
.cp-meta{font-size:12px;color:#64748B}.cp-num{font-size:12px;color:#94A3B8;font-variant-numeric:tabular-nums}
.cp-fase{font-size:11px;font-weight:700;letter-spacing:.04em;border-radius:999px;padding:3px 10px;white-space:nowrap;border:1px solid rgba(255,255,255,.14);color:#CBD5E1}
.cp-fase.f-durante{border-color:rgba(251,191,36,.5);color:#FDE68A}.cp-fase.f-depois{color:#94A3B8}
.ca-root .cp-in{width:100%;box-sizing:border-box;min-height:44px;margin-top:8px;padding:10px 12px;border-radius:10px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.12));background:rgba(0,0,0,.18);color:#E2E8F0;font:inherit;font-size:16px;resize:vertical}
.cp-ul{margin:6px 0 0;padding-left:18px;display:grid;gap:6px;color:#CBD5E1;line-height:1.5}
.cp-tabela{display:grid;gap:6px;margin-top:10px}.cp-tabela>div{display:grid;grid-template-columns:minmax(90px,160px) 1fr;gap:12px;padding:8px 12px;border-radius:10px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07))}
.cp-tabela span:first-child{font-weight:700;color:#E2E8F0;text-transform:capitalize}.cp-tabela span:last-child{color:#CBD5E1}
.cp-transm{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;font-size:13px;color:#CBD5E1}.cp-transm b{padding:6px 10px;border-radius:10px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.1));font-weight:600}
.cp-linha{list-style:none;margin:0;padding:0 0 0 14px;border-left:2px solid rgba(251,191,36,.4);display:grid;gap:12px}.cp-linha li{display:grid;gap:2px}.cp-linha b{color:#FDE68A;font-size:12px;font-variant-numeric:tabular-nums}.cp-linha span{color:#CBD5E1;line-height:1.5}
.cp-editor{display:grid;gap:10px}.cp-editor label{display:grid;gap:4px;font-size:12px;color:#94A3B8}
.cp-editor input,.cp-editor textarea{width:100%;box-sizing:border-box;min-height:40px;padding:8px 10px;border-radius:10px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.12));background:rgba(0,0,0,.18);color:#E2E8F0;font:inherit;font-size:16px}
.cp-ed-item{display:grid;gap:6px;padding:10px;border-radius:12px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.07))}.cp-ed-2{grid-template-columns:1fr 1fr}
.cp-gerar{justify-self:start;min-height:46px;padding:0 22px}
.cp-anexo-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:8px}.cp-anexo-row .ca-nota{margin:0;flex:1 1 200px}
.cp-anexo{display:inline-flex}.cp-anexo input{position:absolute;opacity:0;width:1px;height:1px}.cp-anexo span{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.12));cursor:pointer;color:#CBD5E1;white-space:nowrap}
.cp-thumb{display:flex;align-items:center;gap:10px;margin-top:8px}.cp-thumb img{max-width:160px;max-height:110px;border-radius:10px;border:1px solid var(--lg-stroke-2,rgba(255,255,255,.12))}
.cp-sumario summary{cursor:pointer;min-height:40px;display:flex;align-items:center;font-size:13px;color:#FDE68A}.cp-caps{margin-top:6px}
.cp-publico{position:fixed;inset:0;z-index:2147482000;background:#0B0F17;overflow:auto;padding:max(12px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom))}
.cp-pub-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 auto 12px;max-width:1100px;color:#E2E8F0}.cp-pub-top button{width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:transparent;color:#E2E8F0;display:inline-flex;align-items:center;justify-content:center}
.cp-pub-corpo{max-width:1100px;margin:0 auto}
@media (max-width:640px){.cp-ed-2{grid-template-columns:1fr}.cp-item button{min-height:40px}.cp-gerar{width:100%;justify-content:center}}
html[data-v427-tema=claro] .cp-item{background:#fff;border-color:#E2E8F0}html[data-v427-tema=claro] .cp-item b,html[data-v427-tema=claro] .cp-tabela span:first-child{color:#0F172A}
html[data-v427-tema=claro] .ca-root .cp-in,html[data-v427-tema=claro] .cp-editor input,html[data-v427-tema=claro] .cp-editor textarea{background:#fff;color:#0F172A;border-color:#CBD5E1}
html[data-v427-tema=claro] .cp-ul,html[data-v427-tema=claro] .cp-tabela span:last-child,html[data-v427-tema=claro] .cp-linha span{color:#334155}`;
(d.head||d.documentElement).appendChild(css);
/** v1692: a primeira abertura do dia zera o Estúdio (troca de conta). Zera antes, guarda o curso depois. */
function abrirCurso(trilha){verificarTitular();ST.material=null;ST.secao='academia';ST.academia={trilha,aula:null};try{w.localStorage.setItem(CURSO_ABERTO,JSON.stringify({trilha,aula:null}))}catch(_){}}
w.CentralPratica=Object.freeze({versao:1114,abrirCurso,vistaPratica,vistaEstudio,_normaliza:normaliza,_publico:publico,_estado:ST,_idDe:idDe,_repinta:()=>d.getElementById('cp-publico')?pintaPublico():repinta(),_atual:()=>d.getElementById('cp-publico')?w.__cpPublico:ST.material});
})(window,document);
