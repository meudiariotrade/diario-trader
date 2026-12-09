import {autenticarUsuario} from './auth-jwks-v924.mjs';
import {generate} from './aurea-resumao-v904.mjs';
import {LENTES} from './aurea-debate-v1013.mjs';
import {PROTOCOLO_EDITORIAL_V1057} from './aurea-qualidade-v1048.mjs';

const ORIGIN='https://meudiariotrade.github.io';
const MAX_BODY=36000;
const CORS={
 'Access-Control-Allow-Origin':ORIGIN,
 'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Access-Control-Allow-Headers':'authorization,content-type',
 'Vary':'Origin'
};
const json=(data,status=200)=>Response.json(data,{
 status,
 headers:{...CORS,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
});
const txt=(v,max=600)=>typeof v==='string'?v.trim().slice(0,max):'';
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const IDS_VALIDOS=Object.keys(LENTES);

/** Seleciona apenas especialistas relevantes para a pergunta, filtros e estágio (nunca todos sem necessidade). */
export function selecionarEspecialistasV1407({pergunta='',filtros=[],estagio='triagem',finalistas=[],solicitados=[]}={}){
 const escolhidos=new Set();
 const q=(String(pergunta)+' '+filtros.map(f=>f?.label||f?.campo||'').join(' ')).toLowerCase();
 const add=id=>{if(IDS_VALIDOS.includes(id))escolhidos.add(id)};

 // Solicitação explícita do usuário
 for(const s of (Array.isArray(solicitados)?solicitados:[]))add(String(s).toLowerCase());

 // Base fundamentalista + crítica de teses
 add('graham');
 if(estagio==='debate'||estagio==='final'||finalistas.length<=10||/risco|armadilha|contest|munger|duvid|pior/i.test(q)){
  add('munger');
 }
 if(/vantag|fosso|moat|margem|poder|helmer|concorr|marca|escala|setor|qualidade/i.test(q)||estagio==='final'){
  add('helmer');
 }
 if(/macro|juro|selic|fed|infla|cambio|dolar|dxy|agenda|schwartz|cpi|ipca|copom/i.test(q)){
  add('schwartz');
 }
 if(/ciclo|divida|geopolit|global|eua|brasil|dalio|moeda|pais|emergent/i.test(q)||(finalistas.some(f=>f?.mercado==='BR')&&finalistas.some(f=>f?.mercado==='US'))){
  add('dalio');
 }
 if(/preco|tecnic|tenden|momento|grafico|pivo|entrada|suporte|resist|livermore|mm200|rsi/i.test(q)){
  add('livermore');
 }
 if(/carteira|diversif|correlac|peso|alocac|risco|markowitz|concentrac|portfol/i.test(q)){
  add('markowitz');
 }
 if(/explic|conceit|como funciona|ensina|estudo|dow|formula|metodo/i.test(q)){
  add('dow');
 }

 // Garante pelo menos 2 e no máximo 5 especialistas focados
 if(escolhidos.size<2)add('munger');
 return [...escolhidos].slice(0,5);
}

/** Normaliza e valida a saída estruturada da IA para evitar alucinações ou formato quebrado. */
export function normalizarInvestigacaoV1407(raw,especialistasSelecionados=[]){
 if(!obj(raw))return null;
 const sintese=txt(raw.sintese_aurea,1800);
 if(sintese.length<20)return null;
 const permitidos=new Set(especialistasSelecionados.length?especialistasSelecionados:IDS_VALIDOS);

 const pareceres=(Array.isArray(raw.pareceres)?raw.pareceres:[]).slice(0,8).flatMap(p=>{
  const id=String(p?.id||'').toLowerCase();
  if(!permitidos.has(id))return [];
  const leitura=txt(p.leitura,900);
  if(leitura.length<15)return [];
  return [{
   id,
   especialista:LENTES[id]||id,
   foco:txt(p.foco,120)||'Análise especializada',
   leitura,
   evidencias_citadas:(Array.isArray(p.evidencias_citadas)?p.evidencias_citadas:[]).slice(0,5).map(x=>txt(x,220)).filter(Boolean),
   lacunas:(Array.isArray(p.lacunas)?p.lacunas:[]).slice(0,4).map(x=>txt(x,220)).filter(Boolean)
  }];
 });
 if(!pareceres.length)return null;

 const contestacaoMunger=obj(raw.contestacao_munger)?{
  tese_mais_fragil:txt(raw.contestacao_munger.tese_mais_fragil,500),
  riscos_ocultos:(Array.isArray(raw.contestacao_munger.riscos_ocultos)?raw.contestacao_munger.riscos_ocultos:[]).slice(0,5).map(x=>txt(x,280)).filter(Boolean),
  condicao_invalidacao:txt(raw.contestacao_munger.condicao_invalidacao,400)
 }:null;

 const concordancias=(Array.isArray(raw.concordancias)?raw.concordancias:[]).slice(0,5).map(x=>txt(x,350)).filter(Boolean);
 const divergencias=(Array.isArray(raw.divergencias)?raw.divergencias:[]).slice(0,5).flatMap(d=>{
  if(typeof d==='string'&&d.trim().length>=15)return [{tema:'Divergência de leitura',lado_a:'',lado_b:'',resumo:txt(d,400)}];
  if(!obj(d))return [];
  const resumo=txt(d.resumo||d.motivo,400);
  if(resumo.length<12)return [];
  return [{
   tema:txt(d.tema,140)||'Ponto de divergência',
   lado_a:txt(d.lado_a,280),
   lado_b:txt(d.lado_b,280),
   resumo
  }];
 });

 const riscosNaoResolvidos=(Array.isArray(raw.riscos_nao_resolvidos)?raw.riscos_nao_resolvidos:[]).slice(0,6).map(x=>txt(x,280)).filter(Boolean);
 const comparativo=(Array.isArray(raw.comparativo_dimensoes)?raw.comparativo_dimensoes:[]).slice(0,8).flatMap(c=>{
  const ticker=txt(c?.ticker,16).toUpperCase();
  if(!ticker)return [];
  return [{
   ticker,
   qualidade_empresa:txt(c.qualidade_empresa,220)||'Sem dados suficientes',
   qualidade_financeira:txt(c.qualidade_financeira,220)||'Sem dados suficientes',
   preco_acao:txt(c.preco_acao,220)||'Sem dados suficientes',
   potencial_crescimento:txt(c.potencial_crescimento,220)||'Sem dados suficientes',
   atratividade:txt(c.atratividade,220)||'Inconclusiva sem dados completos'
  }];
 });

 const perguntas=(Array.isArray(raw.perguntas_sugeridas)?raw.perguntas_sugeridas:[]).slice(0,5).map(x=>txt(x,180)).filter(s=>s.length>=8);

 return {
  sintese_aurea:sintese,
  especialistas_acionados:pareceres.map(p=>p.id),
  pareceres,
  contestacao_munger:contestacaoMunger,
  concordancias,
  divergencias,
  riscos_nao_resolvidos:riscosNaoResolvidos,
  comparativo_dimensoes:comparativo,
  perguntas_sugeridas:perguntas,
  rotulo_interpretacao:'INTERPRETAÇÃO DA IA'
 };
}

/** Fallback determinístico quando provedores de IA estão fora do ar — 100% baseado nos dados reais. */
export function gerarFallbackDeterministicoV1407({pergunta='',filtros=[],finalistas=[],especialistas=[],cobertura={}}={}){
 const n=finalistas.length;
 const nomes=finalistas.slice(0,5).map(f=>`${f.ticker} (${f.mercado})`).join(', ');
 const filtrosTxt=filtros.length?filtros.map(f=>f.label||f.campo).join(' · '):'nenhum filtro restritivo aplicado';
 const mercadosTxt=cobertura?.descricao||'Brasil (CVM/B3) e Estados Unidos (SEC EDGAR/NYSE/Nasdaq)';

 const pareceres=especialistas.map(id=>{
  if(id==='graham'){
   const comPl=finalistas.filter(f=>Number.isFinite(f.pl));
   return {
    id,especialista:LENTES[id],foco:'Fundamentos e margem de segurança',
    leitura:n?`Triagem quantitativa local encontrou ${n} finalista(s) (${nomes}) dentro de ${mercadosTxt}. ${comPl.length} empresa(s) possuem P/L informado para checagem de valuation; onde múltiplos ou caixa estiverem ausentes, tratar como lacuna antes de concluir margem de segurança.`:'Nenhuma empresa atendeu simultaneamente aos filtros ativos. Considere flexibilizar um critério para comparar candidatas.',
    evidencias_citadas:finalistas.slice(0,3).map(f=>`${f.ticker}: ROE ${f.roe!=null?f.roe+'%':'n/d'}, Margem Líq. ${f.margem_liquida!=null?f.margem_liquida+'%':'n/d'}`),
    lacunas:['Síntese qualitativa de IA indisponível no momento; leitura baseada nos indicadores quantitativos reais.']
   };
  }
  if(id==='munger'){
   return {
    id,especialista:LENTES[id],foco:'Inversão e riscos ocultos',
    leitura:n?`Mesmo entre as ${n} finalistas filtradas, consistência histórica de lucros não garante persistência futura. Verifique se há concentração setorial, dados incompletos (DADO INCOMPLETO) ou alavancagem oculta antes de avançar.`:'Sem candidatas restantes; valide se o filtro não eliminou empresas por ausência de dado (DADO INDISPONÍVEL) em vez de fundamento fraco.',
    evidencias_citadas:[`Filtros ativos: ${filtrosTxt}`],
    lacunas:['Análise qualitativa de governança e concorrência depende de reativação do provedor de IA ou leitura manual de RI.']
   };
  }
  return {
   id,especialista:LENTES[id]||id,foco:'Leitura condicional',
   leitura:`Provedor de IA temporariamente indisponível para aprofundamento qualitativo sob a lente ${LENTES[id]||id}. Os dados quantitativos reais do dossiê permanecem íntegros para filtragem progressiva.`,
   evidencias_citadas:[`Universo auditado: ${mercadosTxt}`],
   lacunas:['Aprofundamento narrativo pendente de reconexão da IA.']
  };
 });

 return {
  sintese_aurea:n
   ? `Investigação preservada em modo determinístico (IA temporariamente indisponível). ${n} empresa(s) seguem ativas (${nomes}) sob os critérios: ${filtrosTxt}. Todas as métricas exibidas na Matriz de Evidências vêm diretamente das bases CVM, SEC EDGAR e Screeners do app.`
   : `Nenhuma empresa permaneceu após os filtros ativos (${filtrosTxt}). Você pode desfazer o último filtro ou remover um critério para recuperar candidatas.`,
  especialistas_acionados:especialistas,
  pareceres,
  contestacao_munger:{
   tese_mais_fragil:'Risco de confundir consistência passada com proteção futura ou eliminar boas empresas por lacuna de dados.',
   riscos_ocultos:['Ausência de avaliação qualitativa de IA durante a indisponibilidade temporária.','Verificar dados marcados como DADO INCOMPLETO ou DADO INDISPONÍVEL na Matriz de Evidências.'],
   condicao_invalidacao:'Deterioração de margens operacionais, aumento relevante da dívida líquida ou perda de geração de caixa livre.'
  },
  concordancias:['Triagem executada exclusivamente sobre dados reais disponíveis nas bases do aplicativo.'],
  divergencias:[],
  riscos_nao_resolvidos:['Reexecutar o debate qualitativo do Conselho quando o provedor de IA estiver disponível.'],
  comparativo_dimensoes:finalistas.slice(0,5).map(f=>({
   ticker:f.ticker,
   qualidade_empresa:f.setor?`Setor ${f.setor} (${f.mercado})`:`Mercado ${f.mercado}`,
   qualidade_financeira:`ROE ${f.roe!=null?f.roe+'%':'n/d'} · Margem Líq. ${f.margem_liquida!=null?f.margem_liquida+'%':'n/d'}`,
   preco_acao:`P/L ${f.pl!=null?f.pl+'x':'n/d'} · P/VP ${f.pvp!=null?f.pvp+'x':'n/d'}`,
   potencial_crescimento:`Cresc. Receita ${f.crescimento_receita!=null?f.crescimento_receita+'%':'n/d'} · Anos lucro cresc. ${f.anos_lucro_crescente!=null?f.anos_lucro_crescente:'n/d'}`,
   atratividade:'Requer leitura qualitativa + checagem de preço justo (sem recomendação automática).'
  })),
  perguntas_sugeridas:[
   'Filtrar apenas empresas com dívida líquida controlada ou baixa alavancagem?',
   'Comparar as top 3 finalistas separando qualidade financeira e preço?',
   'Ver quais empresas foram eliminadas no último filtro e por quê?'
  ],
  rotulo_interpretacao:'MODO DETERMINÍSTICO (IA INDISPONÍVEL)',
  fallback_deterministico:true
 };
}

async function lerCorpoLimitado(request){
 if(Number(request.headers.get('Content-Length')||0)>MAX_BODY)throw Error('size');
 const reader=request.body?.getReader();if(!reader)throw Error('json');
 const dec=new TextDecoder();let total=0,out='';
 try{
  for(;;){
   const r=await reader.read();if(r.done)break;
   total+=r.value.byteLength;
   if(total>MAX_BODY){await reader.cancel();throw Error('size');}
   out+=dec.decode(r.value,{stream:true});
  }
  return JSON.parse(out+dec.decode());
 }finally{reader.releaseLock();}
}

const SYS_INVESTIGACAO='Você é Áurea, estrategista-chefe do Conselho do Diário de Trader, conduzindo uma Investigação Inteligente de Investimentos. Responda EXCLUSIVAMENTE em português do Brasil e SOMENTE um JSON válido {"resultado":{...}}. '
 +'REGRAS INEGOCIÁVEIS: '
 +'1) NUNCA invente números, receitas, lucros, múltiplos, margens, ROE, ROIC, dívida, datas ou cobertura de mercado. Use APENAS os dados fornecidos no payload. '
 +'2) Quando um indicador estiver nulo, ausente ou marcado como DADO INDISPONÍVEL / DADO INCOMPLETO, declare explicitamente a lacuna — nunca preencha com memória. '
 +'3) Separe fatos confirmados (números fornecidos) de INTERPRETAÇÃO DA IA. '
 +'4) Nunca faça votação artificial nem force consenso entre especialistas. Divergências reais devem citar a evidência de cada lado. '
 +'5) Munger deve contestar ativamente as teses das finalistas apontando riscos ocultos e a premissa mais frágil. '
 +'6) Separe claramente: qualidade da empresa, qualidade financeira, preço da ação, potencial de crescimento e atratividade do investimento (uma ótima empresa pode estar cara). '
 +'7) Nas perguntas_sugeridas, sugira de 3 a 4 próximos passos coerentes com os filtros JÁ aplicados — NUNCA sugira um filtro que já está ativo. '
 +'8) Nunca dê ordem de compra ou venda nem prometa retorno. '
 +PROTOCOLO_EDITORIAL_V1057;

export async function investigacaoAureaV1407(request,env,deps={}){
 if(request.headers.get('Origin')!==ORIGIN)return json({erro:'Origem não autorizada'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...CORS,'Access-Control-Max-Age':'600'}});
 if(request.method!=='POST')return json({erro:'Use POST'},405);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({erro:'Envie JSON'},415);

 let user;
 try{user=await (deps.auth||autenticarUsuario)(env,request)}catch{return json({erro:'Login indisponível'},503)}
 if(!user)return json({erro:'Entre na sua conta novamente'},401);

 let body;
 try{body=await lerCorpoLimitado(request)}catch(e){return json({erro:'Corpo inválido ou grande demais'},e.message==='size'?413:400)}

 const pergunta=txt(body?.pergunta,1500);
 if(pergunta.length<3)return json({erro:'Pergunta obrigatória'},400);

 const filtros=Array.isArray(body?.filtros)?body.filtros.slice(0,12).map(f=>({
  id:txt(f?.id,40),campo:txt(f?.campo,40),label:txt(f?.label,120)
 })):[];
 const finalistas=Array.isArray(body?.finalistas)?body.finalistas.slice(0,10):[];
 const estagio=['triagem','refinamento','debate','final'].includes(body?.estagio)?body.estagio:'triagem';
 const cobertura=obj(body?.cobertura)?body.cobertura:{descricao:'Brasil (CVM/B3) e EUA (SEC EDGAR/NYSE/Nasdaq)'};
 const especialistas=selecionarEspecialistasV1407({
  pergunta,filtros,estagio,finalistas,solicitados:body?.especialistas
 });

 // Rate limit diário em SCREENER_CACHE
 if(env.SCREENER_CACHE){
  try{
   const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user+':inv:v1407'));
   const id=[...new Uint8Array(h)].slice(0,12).map(v=>v.toString(16).padStart(2,'0')).join('');
   const key='aurea-inv:v1407:'+id+':'+new Date().toISOString().slice(0,10);
   const n=Number(await env.SCREENER_CACHE.get(key)||0);
   if(n>=24)return json({erro:'Limite diário de rodadas de investigação atingido (24/dia)'},429);
   await env.SCREENER_CACHE.put(key,String(n+1),{expirationTtl:86400});
  }catch{}
 }

 const payload={
  pergunta,
  estagio,
  cobertura_real:cobertura,
  filtros_ativos:filtros,
  total_encontradas:Number(body?.total_encontradas||finalistas.length),
  total_eliminadas:Number(body?.total_eliminadas||0),
  especialistas_acionados:especialistas.map(id=>({id,nome:LENTES[id]})),
  finalistas:finalistas.slice(0,8)
 };

 const contrato='Contrato JSON obrigatório em "resultado": {'
  +'"sintese_aurea":"síntese objetiva da Áurea integrando cobertura real, filtros ativos e leitura das finalistas",'
  +'"pareceres":[{"id":"graham|munger|helmer|schwartz|dalio|livermore|markowitz|dow","foco":"tema","leitura":"análise fundamentada nos dados fornecidos","evidencias_citadas":["fato real"],"lacunas":["dado ausente"]}],'
  +'"contestacao_munger":{"tese_mais_fragil":"...","riscos_ocultos":["..."],"condicao_invalidacao":"..."},'
  +'"concordancias":["ponto convergente com base nos dados"],'
  +'"divergencias":[{"tema":"...","lado_a":"especialista A + argumento","lado_b":"especialista B + argumento","resumo":"por que divergem"}],'
  +'"riscos_nao_resolvidos":["..."],'
  +'"comparativo_dimensoes":[{"ticker":"...","qualidade_empresa":"...","qualidade_financeira":"...","preco_acao":"...","potencial_crescimento":"...","atratividade":"..."}],'
  +'"perguntas_sugeridas":["próxima pergunta contextual que NÃO repete filtros já ativos"]'
  +'}.';

 const validar=raw=>normalizarInvestigacaoV1407(raw,especialistas);
 let gen=null;
 try{
  gen=await (deps.generate||generate)(
   env,
   SYS_INVESTIGACAO+'\n'+contrato+'\nDados da Investigação (use APENAS estes dados):\n'+JSON.stringify(payload),
   'central',
   validar,
   {json:true}
  );
 }catch{gen=null;}

 if(!gen||gen.error||!gen.text){
  const fb=gerarFallbackDeterministicoV1407({pergunta,filtros,finalistas,especialistas,cobertura});
  return json({ok:true,resultado:fb,modelo:'deterministico-local',fallback_deterministico:true});
 }

 let rawObj=null;
 try{rawObj=JSON.parse(gen.text)?.resultado}catch{}
 const resultado=validar(rawObj);
 if(!resultado){
  const fb=gerarFallbackDeterministicoV1407({pergunta,filtros,finalistas,especialistas,cobertura});
  return json({ok:true,resultado:fb,modelo:'deterministico-local',fallback_deterministico:true});
 }

 return json({
  ok:true,
  resultado,
  modelo:txt(gen.model,100),
  fallback_deterministico:false
 });
}
