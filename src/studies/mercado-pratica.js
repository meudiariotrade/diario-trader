/* Mercado na prática: evidências públicas, sessões e notícias sem acesso a dados privados. */
;(function(w,factory){const api=factory(w);if(typeof module==='object'&&module.exports)module.exports=api;else w.DiarioMercadoPratica=api;})(typeof window==='undefined'?globalThis:window,function(w){
 'use strict';
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 const clean=(s,max=400)=>String(s??'').trim().slice(0,max);
 const val=e=>e.atual??e.at??e.saiu??e.real??'';
 const has=v=>v!==null&&v!==undefined&&String(v).trim()!=='';
 function fase(e,now=Date.now()){
  const t=Date.parse(e.em);
  if(!Number.isFinite(t))return 'indefinido';
  if(now<t)return 'antes';
  if(!has(val(e)))return 'pendente';
  return now-t<10800000?'durante':'depois';
 }
 function dataValida(v,now){const t=Date.parse(v);return Number.isFinite(t)&&t<=now+300000}
 function urlKey(s){try{const u=new URL(s);if(!['http:','https:'].includes(u.protocol))return '';return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')}catch{return ''}}
 function noticias(rows,now=Date.now()){
  const selected=[],titles=new Set(),urls=new Set();
  for(const n of (Array.isArray(rows)?rows:[]).filter(n=>n&&n.t&&dataValida(n.d,now)).sort((a,b)=>Date.parse(b.d)-Date.parse(a.d))){
   const t=norm(n.t),u=urlKey(n.l);
   if(!t||titles.has(t)||(u&&urls.has(u)))continue;
   titles.add(t);if(u)urls.add(u);selected.push(n);
  }
  return selected;
 }
 function panorama(raw,now=Date.now()){
  const stamp=raw?.geradoEm??raw?.atualizadoEm,t=Date.parse(stamp);
  if(!dataValida(stamp,now)||now-t>30*60000)return null;
  const groups=raw?.mdo?.mercados?.grupos??raw?.mercados?.grupos;
  if(!Array.isArray(groups))return null;
  const out=[];
  const add=(x,g)=>{
   const d=x.d1??x.chp;
   if(typeof x.px!=='number'||!Number.isFinite(x.px)||x.px<=0||typeof d!=='number'||!Number.isFinite(d)||Math.abs(d)>60)return;
   if(!x.s||!dataValida(x.priceAt,now)||now-Date.parse(x.priceAt)>7*86400000)return;
   out.push({nome:clean(x.n||x.s,70),simbolo:clean(x.s,30),grupo:clean(g,40),preco:x.px,variacao:d,priceAt:x.priceAt});
  };
  groups.forEach(g=>{if(Array.isArray(g.itens))g.itens.forEach(x=>add(x,g.g))});
  (raw?.ad?.itens||raw?.adrs||[]).forEach(x=>add(x,'ADRs'));
  if(!out.length)return null;
  return {coleta:new Date(t).toISOString(),ativos:out.slice(0,24)};
 }
 function entradaPanorama(p){
  return ['Snapshot público histórico, com atraso; não é cotação ao vivo. Data de coleta: '+p.coleta,'Os percentuais são variações do feed, não retornos semanais. Não inferir horário ou estado da sessão a partir da coleta. Não atribuir causalidade nem efeito futuro sem evidências.',...p.ativos.map(a=>a.nome+' ('+a.simbolo+') | '+a.grupo+' | preço '+a.preco+' | variação '+a.variacao+'% | instante do preço '+a.priceAt)].join('\n');
 }
 function entradaEvento(e,now=Date.now()){
  const f=fase(e,now),div=has(val(e));
  return ['Evento: '+clean(e.t),'País: '+clean(e.p),'Data agendada: '+clean(e.em),'Período: '+clean(e.per),has(e.proj)?'Projeção: '+clean(e.proj):'',has(e.ant)?'Anterior: '+clean(e.ant):'',f==='antes'?'Divulgação futura; não tratar como resultado realizado.':div?'Resultado informado: '+clean(val(e)):'Resultado ainda não confirmado na agenda. Não inferir surpresa nem reação.', 'Fase: '+f].filter(Boolean).join('\n');
 }
 function entradaNoticia(n){return ['Apenas manchete pública, não conteúdo integral. Não afirme que leu o artigo nem invente causas ou números. Explique o mecanismo em termos condicionais.','Título: '+clean(n.t,500),n.fonte?'Veículo: '+clean(n.fonte,80):'','Data: '+clean(n.d,50),n.l?'Link de referência não consultado: '+clean(n.l,400):''].filter(Boolean).join('\n')}
 return Object.freeze({fase,valorEvento:val,has,noticias,panorama,entradaPanorama,entradaEvento,entradaNoticia});
});
