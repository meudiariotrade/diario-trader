/* Central Editorial: planejamento e revisão local por conta. Não envia mensagens nem publica automaticamente. */
;(function(w,factory){const api=factory(w);if(typeof module==='object'&&module.exports)module.exports=api;else w.DiarioCentralEditorial=api})(typeof window==='undefined'?globalThis:window,function(w){
 'use strict';
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clean=(x,n)=>String(x??'').trim().slice(0,n);
 const series=Object.freeze([['mercado','Mercado Explicado'],['grafico','O Gráfico Ensina'],['economia','Economia sem Complicação'],['mestres','Lições dos Grandes Mestres'],['disciplina','Além do Operacional']]);
 const labels=Object.freeze({pauta:'Pauta',rascunho:'Rascunho',revisao:'Em revisão',pronto:'Revisado',publicado:'Publicado'});
 const checks=Object.freeze([['conceito','Conceitos, fórmulas e números conferidos'],['contexto','Datas, sessões e exemplos simulados identificados'],['equilibrio','Limites e contrapontos apresentados; sem promessas'],['original','Texto original, sem trechos protegidos ou dados pessoais']]);
 const pautas=Object.freeze([
 ['grafico','Como identificar uma tendência?'],['grafico','Médias móveis: o que elas mostram e o que não mostram'],['grafico','Retração e projeção de Fibonacci: qual a diferença?'],['grafico','OBV: quando o volume não confirma o preço'],['grafico','Polaridade e falsos rompimentos'],['grafico','Topos, fundos e confirmação de pivôs'],
 ['mercado','Como funciona o livro de ofertas?'],['mercado','O que o spread revela sobre liquidez?'],['mercado','ADRs e EWZ: o que realmente muda entre sessões?'],['mercado','Como interpretar a volatilidade?'],
 ['economia','Por que juros futuros afetam a bolsa?'],['economia','Inflação: por que importa para o mercado?'],['economia','Como o câmbio afeta diferentes setores?'],['economia','O que é surpresa em um indicador econômico?'],
 ['mestres','Dow: a importância da estrutura do preço'],['mestres','Livermore: paciência e confirmação'],['mestres','Munger: por que inverter uma hipótese?'],
 ['disciplina','Expectativa matemática além da taxa de acerto'],['disciplina','Como calcular o risco por operação?'],['disciplina','Drawdown e recuperação de capital'],['disciplina','FOMO e decisões impulsivas'],['disciplina','O papel do diário na disciplina']
 ]);
 const semana=[['mercado',0],['grafico',1],['economia',0],['mestres',0],['disciplina',0],['grafico',2],['economia',1]];
 const key=owner=>'diario-editorial-v1142:'+encodeURIComponent(String(owner||'local'));
 const idOK=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
 const dateOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
 function hoje(now=new Date()){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const o=Object.fromEntries(p.map(x=>[x.type,x.value]));return o.year+'-'+o.month+'-'+o.day}
 function somar(d,n){const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
 function segunda(d){const x=new Date(d+'T12:00:00Z');return somar(d,-((x.getUTCDay()+6)%7))}
 function vazio(){return {pautas:[],materiais:{},historico:[]}}
 function ler(owner){try{const s=JSON.parse(w.localStorage.getItem(key(owner))||'null');if(s&&Array.isArray(s.pautas)&&s.materiais&&typeof s.materiais==='object')return {...s,historico:Array.isArray(s.historico)?s.historico:[]}}catch{}return vazio()}
 function gravar(owner,s){try{w.localStorage.setItem(key(owner),JSON.stringify(s));return s}catch{throw Error('Não foi possível salvar o planejamento neste aparelho.')}}
 function nomeSerie(id){return series.find(s=>s[0]===id)?.[1]||series[0][1]}
 function cadastrar(owner,{tema,serie,data},id){
  tema=clean(tema,180);if(tema.length<3||!dateOK(data)||!series.some(s=>s[0]===serie))throw Error('Informe tema, série e data válidos.');
  const s=ler(owner);if(s.pautas.length>=200)throw Error('Limite de 200 pautas. Remova pautas antigas.');
  if(s.pautas.some(p=>p.data===data&&p.tema.toLocaleLowerCase('pt-BR')===tema.toLocaleLowerCase('pt-BR')))throw Error('Já existe essa pauta na data.');
  const p={id:idOK(id)?id:w.crypto.randomUUID(),tema,serie,data,materialId:''};s.pautas.push(p);gravar(owner,s);return p;
 }
 function planejarSemana(owner,d){
  if(!dateOK(d))throw Error('Data inválida.');
  const s=ler(owner),inicio=segunda(d);let adicionadas=0;
  for(let i=0;i<7;i++){
   const [serie,index]=semana[i],candidatas=pautas.filter(p=>p[0]===serie),usadas=new Set(s.pautas.map(p=>p.tema)),tema=(candidatas.slice(index).concat(candidatas.slice(0,index)).find(p=>!usadas.has(p[1]))||candidatas[index])[1],data=somar(inicio,i);
   if(s.pautas.some(p=>p.data===data))continue;
   if(s.pautas.length>=200)break;
   s.pautas.push({id:w.crypto.randomUUID(),tema,serie,data,materialId:''});adicionadas++;
  }
  gravar(owner,s);return adicionadas;
 }
 // Fingerprint local detecta alterações acidentais no texto; não é mecanismo de segurança.
 function versaoTexto(t){let h=2166136261;for(const c of String(t||'')){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return String(t||'').length+':'+(h>>>0).toString(16)}
 function registro(s,id,text){const r=s.materiais[id],v=versaoTexto(text);if(!r||r.versao!==v)return {status:'rascunho',versao:v,checks:[],publicadoEm:''};return r}
 function estado(owner,id,text){return registro(ler(owner),id,text)}
 function revisar(owner,id,text,marcados){
  if(!idOK(id)||!clean(text,6000))throw Error('Salve um texto antes de revisar.');
  const s=ler(owner),r=registro(s,id,text),selecionados=checks.map(x=>x[0]).filter(k=>marcados.includes(k));
  if(r.status==='publicado')throw Error('O texto publicado já está registrado.');
  s.materiais[id]={...r,status:selecionados.length===checks.length?'pronto':'revisao',checks:selecionados};gravar(owner,s);return s.materiais[id];
 }
 function publicado(owner,id,text,agora=new Date(),titulo=''){
  const s=ler(owner),r=registro(s,id,text);
  if(r.status!=='pronto'||r.checks.length!==checks.length)throw Error('Conclua a revisão do texto salvo antes de registrar publicação.');
  s.materiais[id]={...r,status:'publicado',publicadoEm:agora.toISOString()};s.historico.unshift({id,versao:r.versao,titulo:clean(titulo,140)||'Publicação',data:agora.toISOString()});s.historico=s.historico.slice(0,300);gravar(owner,s);return s.materiais[id];
 }
 function vincular(owner,pautaId,materialId,text){
  if(!idOK(materialId)||!clean(text,6000))throw Error('Material sem publicação.');
  const s=ler(owner),p=s.pautas.find(x=>x.id===pautaId);if(!p)throw Error('Pauta não encontrada.');
  p.materialId=materialId;s.materiais[materialId]=registro(s,materialId,text);gravar(owner,s);return p;
 }
 function remover(owner,id){const s=ler(owner);s.pautas=s.pautas.filter(p=>p.id!==id);gravar(owner,s)}
 function invalidate(owner,id,text){if(!idOK(id))return;const s=ler(owner);s.materiais[id]=registro(s,id,text);gravar(owner,s)}
 function estadoPauta(s,p,itens){if(!p.materialId)return 'pauta';if(!itens.some(x=>x.id===p.materialId))return 'pauta';return s.materiais[p.materialId]?.status||'rascunho'}
 function painel(owner,ui,itens){
  const s=ler(owner),d=dateOK(ui.data)?ui.data:hoje(),ini=segunda(d),fim=somar(ini,6),pubs=itens.filter(i=>i.publicacao||s.materiais[i.id]),sem=s.pautas.filter(p=>p.data>=ini&&p.data<=fim).sort((a,b)=>a.data.localeCompare(b.data));
  const status=i=>s.materiais[i.id]?.status||'rascunho';
  const dateLabel=x=>x.slice(8,10)+'/'+x.slice(5,7);
  return '<div class="ca-head"><small>ESTÚDIO / CENTRAL EDITORIAL</small><div class="ca-h">Do conhecimento à publicação</div><p>Organize pautas, revise os materiais e registre o que realmente compartilhou. Nada é enviado automaticamente.</p></div>'+
  '<div class="ca-kpis">'+[['Pautas na semana',sem.length],['Rascunhos e revisão',pubs.filter(i=>['rascunho','revisao'].includes(status(i))).length],['Publicados',pubs.filter(i=>status(i)==='publicado').length]].map(([a,b])=>'<div class="ca-kpi"><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>'+
  '<div class="ca-card"><small>CALENDÁRIO EDITORIAL · '+dateLabel(ini)+' a '+dateLabel(fim)+'</small><div class="ca-chips"><button type="button" data-ce-semana="-7">Anterior</button><button type="button" data-ce-semana="0">Esta semana</button><button type="button" data-ce-semana="7">Próxima</button><button type="button" data-ce-planejar="1">Sugerir semana</button></div>'+
  Array.from({length:7},(_,i)=>{const dia=somar(ini,i),ps=sem.filter(p=>p.data===dia);return '<div class="cp-item"><div><b>'+['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'][i]+' · '+dateLabel(dia)+'</b>'+(!ps.length?'<span class="cp-meta">Sem pauta</span>':'')+'</div></div>'+ps.map(p=>'<div class="cp-item"><div><b>'+esc(p.tema)+'</b><span class="cp-meta">'+esc(nomeSerie(p.serie))+' · '+labels[estadoPauta(s,p,itens)]+'</span></div>'+(p.materialId&&itens.some(x=>x.id===p.materialId)?'<button type="button" data-cp-abrir="'+esc(p.materialId)+'">Abrir</button>':'<button type="button" data-ce-gerar="'+esc(p.id)+'">Criar rascunho</button>')+'<button type="button" data-ce-remover="'+esc(p.id)+'" aria-label="Remover pauta">Remover</button></div>').join('')}).join('')+'</div>'+
  '<div class="ca-card"><small>NOVA PAUTA</small><label>Tema<input class="cp-in" data-ce-tema maxlength="180" placeholder="Ex.: O que é tendência?"></label><label>Série<select data-ce-serie>'+series.map(([id,n])=>'<option value="'+id+'">'+esc(n)+'</option>').join('')+'</select></label><label>Data<input type="date" data-ce-data value="'+d+'"></label><button type="button" data-ce-adicionar="1">Adicionar pauta</button></div>'+
  '<details class="ca-card"><summary>Banco de ideias · '+pautas.length+' pautas</summary>'+pautas.map(([id,t],i)=>'<div class="cp-item"><div><b>'+esc(t)+'</b><span class="cp-meta">'+esc(nomeSerie(id))+'</span></div><button type="button" data-ce-ideia="'+i+'">Usar pauta</button></div>').join('')+'</details>'+
  '<div class="ca-card"><small>PUBLICAÇÕES DA BIBLIOTECA</small>'+(pubs.length?pubs.map(i=>'<div class="cp-item"><div><b>'+esc(i.titulo)+'</b><span class="cp-meta">'+labels[status(i)]+(s.materiais[i.id]?.publicadoEm?' · '+esc(s.materiais[i.id].publicadoEm.slice(0,10)):'')+'</span></div><button type="button" data-cp-abrir="'+esc(i.id)+'">Abrir</button></div>').join(''):'<p class="ca-nota">Crie uma publicação ou abra uma anterior na biblioteca para iniciar a revisão.</p>')+'</div><details class="ca-card"><summary>Histórico de publicações · '+s.historico.length+'</summary>'+(s.historico.length?s.historico.map(h=>'<div class="cp-item"><div><b>'+esc(h.titulo)+'</b><span class="cp-meta">'+esc(h.data.slice(0,10))+' · Registro manual</span></div></div>').join(''):'<p class="ca-nota">Nenhuma publicação registrada.</p>')+'</details><p class="ca-nota">Calendário e revisão ficam neste aparelho, separados da biblioteca privada sincronizada.</p>';
 }
 function painelRevisao(owner,m){
  const r=estado(owner,m.id,m.publicacao),locked=r.status==='publicado';
  return '<div class="ca-card"><small>REVISÃO EDITORIAL · '+labels[r.status]+'</small><p>Salve o texto antes de revisar. Confirme cada item com sua própria leitura.</p>'+checks.map(([id,t])=>'<label style="display:block;margin:8px 0"><input type="checkbox" data-ce-check="'+id+'" '+(r.checks.includes(id)?'checked ':'')+(locked?'disabled':'')+'> '+esc(t)+'</label>').join('')+(locked?'<p>Publicação registrada manualmente em '+esc(r.publicadoEm.slice(0,10))+'.</p>':'<div class="ca-chips"><button type="button" data-ce-revisar="1">Salvar checklist</button><button type="button" data-ce-publicado="1" '+(r.status==='pronto'?'':'disabled')+'>Já compartilhei · registrar</button></div>')+'</div>';
 }
 return Object.freeze({series,pautas,checks,labels,hoje,somar,segunda,ler,cadastrar,planejarSemana,estado,revisar,publicado,vincular,remover,invalidate,painel,painelRevisao});
});
