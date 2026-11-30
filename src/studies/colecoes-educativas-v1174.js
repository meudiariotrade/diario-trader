/* Coleções v1174: somente dados do material aberto, sem geração de novas afirmações. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.DiarioColecoesEducativas=api})(typeof window==='undefined'?globalThis:window,function(w){
'use strict';
const TIPOS=Object.freeze({aula:'Carrossel da aula',glossario:'Dicionário visual',exercicios:'Perguntas e respostas',erros:'Erros comuns',mitos:'Mitos e verdades'});
const FORMATOS=Object.freeze({retrato:'Retrato 4:5',quad:'Quadrado 1:1',story:'Stories 9:16'});
const arr=x=>Array.isArray(x)?x:[];
const txt=x=>typeof x==='string'?x.trim():'';
const norm=x=>txt(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function montar(m,tipo='aula'){
 if(!m||!Object.hasOwn(TIPOS,tipo))return [];
 const out=[],base={tipo:m.tipo,nivel:m.nivel};
 function add(titulo,resumo='',conceitos=[],nota='',slide=null){
  const t=txt(titulo)||txt(m.titulo)||'Estudo',c=arr(conceitos).filter(a=>Array.isArray(a)&&txt(a[0])&&txt(a[1])).map(a=>[txt(a[0]),txt(a[1])]);
  if(!txt(resumo)&&!c.length&&!slide?.matriz&&!arr(slide?.fluxo).length&&!arr(slide?.pilares).length)return;
  out.push({titulo:t,material:{...base,titulo:t,resumo:txt(resumo),conceitos:c,observar:txt(nota)?[txt(nota)]:[],slides:slide?[slide]:[]}});
 }
 function slideCard(s){
  const c=arr(s.pilares).map(p=>[p.titulo,p.detalhe]);
  if(!c.length&&arr(s.fluxo).length>1)c.push(...s.fluxo.map((p,i)=>['Etapa '+(i+1),p]));
  if(!c.length&&s.aprofundamento)c.push(['Aprofundamento',s.aprofundamento]);
  add(s.titulo||m.titulo,s.texto,c,s.destaque,s);
 }
 if(tipo==='aula'){
  if(txt(m.resumo))add(m.titulo,m.resumo);
  for(const s of arr(m.slides).slice(0,12)){
   if(!s)continue;
   if(norm(s.titulo)===norm(m.titulo)&&txt(s.texto)===txt(m.resumo)&&!s.matriz&&!arr(s.pilares).length&&!arr(s.fluxo).length&&!txt(s.destaque)&&!txt(s.aprofundamento))continue;
   slideCard(s);
  }
  if(!out.length)for(const c of arr(m.conceitos).slice(0,12))add(c[0],c[1]);
 }else if(tipo==='glossario'){
  for(const c of arr(m.conceitos).slice(0,12))if(Array.isArray(c))add(c[0],c[1]);
 }else if(tipo==='exercicios'){
  const quiz=arr(m.quiz).filter(q=>Array.isArray(q)&&txt(q[0])&&Array.isArray(q[1])&&q[1].length>=2&&q[1].every(a=>txt(a))&&Number.isInteger(q[2])&&q[2]>=0&&q[2]<q[1].length).slice(0,6);
  if(quiz.length)quiz.forEach((q,i)=>{
   add('Exercício '+(i+1),q[0],q[1].slice(0,3).map((a,j)=>[String.fromCharCode(65+j),a]),q[1].length>3?'As demais alternativas constam no material completo.':'');
   // A pergunta conserva todas as alternativas, inclusive D/E, no resumo quando necessário.
   const last=out.at(-1);if(q[1].length>3){last.material.resumo=q[0]+' '+q[1].map((a,j)=>String.fromCharCode(65+j)+') '+a).join(' · ');last.material.conceitos=[];last.material.observar=[]}
   add('Resposta '+(i+1),String.fromCharCode(65+q[2])+') '+q[1][q[2]],txt(q[3])?[['Explicação',q[3]]]:[]);
  });
  else arr(m.flash).slice(0,6).forEach((f,i)=>{if(Array.isArray(f)&&txt(f[0])&&txt(f[1])){add('Pergunta '+(i+1),f[0]);add('Resposta '+(i+1),f[1])}});
 }else{
  const re=tipo==='erros'?/\b(erros?|armadilhas?|equivocos?|enganos?)\b/:/\b(mitos?|verdades?|fatos ou ficcao)\b/;
  for(const s of arr(m.slides).filter(s=>s&&(re.test(norm(s.titulo))||(tipo==='erros'&&s.layout==='armadilhas'))).slice(0,12))slideCard(s);
 }
 return out.slice(0,13).map((x,i,a)=>({...x,numero:i+1,total:a.length}));
}
function render(item,fmt='retrato',doc=w.document,estilo='auto',config={}){
 if(!item||!Object.hasOwn(FORMATOS,fmt))throw Error('Card ou formato inválido.');
 return w.DiarioCardsEducativos.canvas(item.material,fmt,doc,estilo,null,{...config,sequencia:item.numero+'/'+item.total,resumoCompleto:true});
}
const CRC_TABLE=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):c>>>1;return c>>>0});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=CRC_TABLE[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
// ZIP STORE padrão, sem biblioteca adicional. PNG já é comprimido.
function zip(entries){
 if(!entries.length||entries.length>13)throw Error('Coleção vazia ou acima do limite.');
 const locals=[],central=[];let offset=0,cs=0;const enc=new TextEncoder();
 for(const {nome,bytes} of entries){
  if(!/^[a-z0-9-]+\.png$/.test(nome)||!(bytes instanceof Uint8Array))throw Error('Arquivo inválido.');
  const name=enc.encode(nome),crc=crc32(bytes),h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,name.length,true);h.set(name,30);
  const c=new Uint8Array(46+name.length),d=new DataView(c.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint32(16,crc,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);c.set(name,46);
  locals.push(h,bytes);central.push(c);offset+=h.length+bytes.length;cs+=c.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,cs,true);e.setUint32(16,offset,true);
 return new Blob([...locals,...central,end],{type:'application/zip'});
}
async function preparar(items,fmt,doc,estilo,config,onProgress=()=>{},valid=()=>true){
 const entries=[];
 for(const item of items){
  if(!valid())throw Error('Material alterado durante a exportação.');
  const cv=render(item,fmt,doc,estilo,config);
  const blob=await new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(Error('Não foi possível gerar o PNG.')),'image/png'));
  entries.push({nome:'card-'+String(item.numero).padStart(2,'0')+'-'+fmt+'.png',bytes:new Uint8Array(await blob.arrayBuffer())});
  cv.width=cv.height=1;onProgress(entries.length,items.length);
 }
 if(!valid())throw Error('Material alterado durante a exportação.');
 return zip(entries);
}
return Object.freeze({TIPOS,FORMATOS,montar,render,crc32,zip,preparar});
});
