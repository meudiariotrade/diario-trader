/* Mercado na prática: evidências públicas, sessões e notícias sem acesso a dados privados. */
;(function(w,factory){const api=factory(w);if(typeof module==='object'&&module.exports)module.exports=api;else w.DiarioMercadoPratica=api;})(typeof window==='undefined'?globalThis:window,function(w){
 'use strict';
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 const clean=(s,max=400)=>String(s??'').trim().slice(0,max);
 const val=e=>[e?.atual,e?.at,e?.saiu,e?.real].find(has)??'';
 const has=v=>(typeof v==='string'&&v.trim()!=='')||(typeof v==='number'&&Number.isFinite(v));
 function fase(e,now=Date.now()){
  const t=Date.parse(e?.em);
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
   if(!x||typeof x!=='object')return;
   const d=x.d1??x.chp;
   if(typeof x.px!=='number'||!Number.isFinite(x.px)||x.px<=0||typeof d!=='number'||!Number.isFinite(d)||Math.abs(d)>60)return;
   if(!x.s||!dataValida(x.priceAt,now)||now-Date.parse(x.priceAt)>7*86400000)return;
   out.push({nome:clean(x.n||x.s,70),simbolo:clean(x.s,30),grupo:clean(g,40),preco:x.px,variacao:d,priceAt:x.priceAt});
  };
  groups.forEach(g=>{if(Array.isArray(g?.itens))g.itens.forEach(x=>add(x,g.g))});
  const ad=raw?.ad?.itens??raw?.adrs;if(Array.isArray(ad))ad.forEach(x=>add(x,'ADRs'));
  if(!out.length)return null;
  return {coleta:new Date(t).toISOString(),ativos:out.slice(0,24)};
 }
 function entradaPanorama(p){
  return ['Snapshot público histórico, com atraso; não é cotação ao vivo. Data de coleta: '+p.coleta,'Os percentuais são variações do feed, não retornos semanais. Não inferir horário ou estado da sessão a partir da coleta. Não atribuir causalidade nem efeito futuro sem evidências.',...p.ativos.map(a=>a.nome+' ('+a.simbolo+') | '+a.grupo+' | preço '+a.preco+' | variação '+a.variacao+'% | instante do preço '+a.priceAt)].join('\n');
 }
 function entradaEvento(e,now=Date.now()){
  const f=fase(e,now),div=['durante','depois'].includes(f)&&has(val(e));
  return ['Evento: '+clean(e.t),'País: '+clean(e.p),'Data agendada: '+clean(e.em),'Período: '+clean(e.per),has(e.proj)?'Projeção: '+clean(e.proj):'',has(e.ant)?'Anterior: '+clean(e.ant):'',f==='antes'?'Divulgação futura; não tratar como resultado realizado.':div?'Resultado informado: '+clean(val(e)):'Resultado ainda não confirmado na agenda. Não inferir surpresa nem reação.', 'Fase: '+f].filter(Boolean).join('\n');
 }
 function entradaNoticia(n){return ['Apenas manchete pública, não conteúdo integral. Não afirme que leu o artigo nem invente causas ou números. Explique o mecanismo em termos condicionais.','Título: '+clean(n.t,500),n.fonte?'Veículo: '+clean(n.fonte,80):'','Data: '+clean(n.d,50),n.l?'Link de referência não consultado: '+clean(n.l,400):''].filter(Boolean).join('\n')}
 // v1175 — cards rápidos: fatos da entrada, mecanismo geral e limites em blocos separados.
 const dataBR=v=>{const t=Date.parse(v);return Number.isFinite(t)?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(t):'Data não informada'};
 const numero=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:4}):clean(v,80);
 function mecanismo(titulo){
  const t=norm(titulo);
  if(/\b(selic|copom|fed|fomc|juros|taxa de juros|bce|banco central)\b/.test(t))return ['Juros e ativos','Juros mais altos tendem a elevar o custo de financiamento e a taxa de desconto. A reação depende do que já estava precificado.'];
  if(/\b(ipca|inpc|inflacao|cpi|ppi|pce)\b/.test(t))return ['Inflação e expectativas','A inflação influencia o poder de compra e as expectativas de juros. Compare a divulgação com o consenso e observe a composição do índice.'];
  if(/\b(payroll|emprego|desemprego|caged)\b/.test(t))return ['Mercado de trabalho','Emprego e salários influenciam a demanda e as expectativas de política monetária. Um dado isolado não determina a direção dos ativos.'];
  if(/\b(pib|gdp|atividade|industria|varejo|pmi)\b/.test(t))return ['Atividade econômica','A atividade ajuda a avaliar a demanda e a perspectiva de receitas. A reação depende também de inflação, juros e expectativas.'];
  if(/\b(petroleo|brent|wti|minerio|commodities)\b/.test(t))return ['Oferta e demanda','Mudanças na oferta, demanda e estoques podem alterar preços e custos. A exposição de cada empresa é diferente.'];
  if(/\b(dolar|cambio|moeda|real)\b/.test(t))return ['Câmbio e transmissão','O câmbio afeta importações, exportações e custos em moeda estrangeira. O impacto depende da exposição e das proteções de cada empresa.'];
  return ['Como estudar o evento','Identifique o fato, o mecanismo econômico e as expectativas anteriores. Separe hipóteses de efeitos já observados.'];
 }
 function materialRapido(tipo,dado,now=Date.now()){
  const base={tipo:tipo==='noticia'?'noticia':tipo==='evento'?'evento':'estudio',nivel:'ini',slides:[]};
  if(tipo==='noticia'){
   if(!dado?.t||!dataValida(dado.d,now))throw Error('Manchete sem data válida.');
   return {...base,titulo:'Notícia explicada',resumo:clean(dado.t,500),conceitos:[['Manchete publicada',dataBR(dado.d)],mecanismo(dado.t)],observar:['Leitura educativa da manchete, não do artigo completo. O mecanismo é geral; não confirma causas nem reações de mercado.']};
  }
  if(tipo==='evento'){
   if(!dado?.t)throw Error('Evento indisponível.');
   const f=fase(dado,now),labels={antes:'Aguardando divulgação',pendente:'Resultado não confirmado',durante:'Resultado divulgado recentemente',depois:'Resultado divulgado',indefinido:'Data indefinida'};
   const values=[has(dado.proj)?'Projeção: '+numero(dado.proj):'',has(dado.ant)?'Anterior: '+numero(dado.ant):'',(f==='durante'||f==='depois')&&has(val(dado))?'Resultado: '+numero(val(dado)):''].filter(Boolean);
   return {...base,titulo:clean(dado.t,140),resumo:[labels[f],clean(dado.p,50),dataBR(dado.em),clean(dado.per,50)].filter(Boolean).join(' · '),conceitos:[...(values.length?[['Dados informados',values.join(' | ')]]:[]),mecanismo(dado.t)],observar:[f==='antes'||f==='pendente'||f==='indefinido'?'Não há resultado confirmado para interpretar. Não antecipe surpresa nem reação.':'Compare resultado, projeção e anterior quando disponíveis. Não deduza a reação dos ativos apenas do indicador.']};
  }
  if(tipo==='panorama'){
   const stamp=Date.parse(dado?.coleta);if(!Number.isFinite(stamp)||stamp>now+300000||now-stamp>30*60000)throw Error('Snapshot anterior ou inválido. Atualize antes de criar.');
   const ativos=(Array.isArray(dado.ativos)?dado.ativos:[]).filter(a=>a&&typeof a.preco==='number'&&Number.isFinite(a.preco)&&a.preco>0&&typeof a.variacao==='number'&&Number.isFinite(a.variacao)&&Math.abs(a.variacao)<=60&&dataValida(a.priceAt,now)&&now-Date.parse(a.priceAt)<=7*86400000).slice(0,3);
   if(!ativos.length)throw Error('Nenhum ativo com dados válidos.');
   return {...base,titulo:'Panorama de mercado',resumo:'Recorte de '+ativos.length+' ativos · coleta em '+dataBR(dado.coleta)+' · snapshot com atraso.',conceitos:ativos.map(a=>[clean(a.nome||a.simbolo,70),numero(a.preco)+' | '+(a.variacao>0?'+':'')+numero(a.variacao)+'% · preço de '+dataBR(a.priceAt)]),observar:['Variações informadas pelo feed, não retornos semanais. Cada ativo tem seu próprio horário. Não são cotações ao vivo nem previsão.']};
  }
  throw Error('Tipo de card inválido.');
 }
 function entradaImportada(texto,periodo){
  const label=periodo==='semanal'?'Panorama semanal importado': 'Panorama diário importado';
  return label+'. Texto fornecido pelo usuário, não verificado externamente. Preserve datas, períodos e unidades expressos no texto. Não transforme variação diária em semanal, não afirme cotação ao vivo e não invente números, causas ou eventos. Se o intervalo não estiver explícito, indique a lacuna.\n'+clean(texto,6000);
 }
 return Object.freeze({fase,valorEvento:val,has,noticias,panorama,entradaPanorama,entradaEvento,entradaNoticia,mecanismo,materialRapido,entradaImportada});
});
