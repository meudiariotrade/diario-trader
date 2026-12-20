import {autenticarUsuario} from './auth-jwks-v924.mjs';
import {generate} from './aurea-resumao-v904.mjs';
import '../../src/shared/sessoes-mercado.js';
import '../../src/shared/estado-mercado.js';

/* v1407 — Cérebro da Rádio do Pregão 2.0 integrado ao Schwartz 2.0 (Cloudflare Worker, fora do Supabase).
 * Fonte única de verdade: consome as análises estruturadas já produzidas pelo Schwartz 2.0 (/v1/dados-saiu)
 * e adapta para locução jornalística estilo Bloomberg, 100% em português brasileiro, sem reinterpretar nem
 * contradizer os números, classificações ou conclusões do Schwartz.
 */
const ORIGIN='https://meudiariotrade.github.io';
const respond=(value,status=200)=>Response.json(value,{status,headers:{
 'Cache-Control':'private, no-store','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','X-Content-Type-Options':'nosniff'}});
const plain=(v,n)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);

const PROGRAMAS={
 abertura:{
  nome:'Abertura do Pregão',
  foco:'Foque no panorama geral dos mercados abertos, níveis de preço e variação dos índices, humor global, futuros americanos, dólar, Ibovespa, commodities, cripto, análises do Schwartz já disponíveis hoje e os horários críticos da agenda que ainda vão sair.'
 },
 boletim:{
  nome:'Boletim do Pregão',
  foco:'Foque nos movimentos em andamento agora com níveis de preço e variação, incorpore obrigatoriamente os indicadores econômicos já analisados pelo Schwartz durante o pregão (preservando números, surpresa, reação, classificação e conclusão), explique quem puxa o humor, destaque divergências entre à vista e futuros e prepare o trader para os próximos eventos críticos (como Fed e Copom).'
 },
 plantao:{
  nome:'Plantão de Notícias',
  foco:'Estilo plantão extraordinário e objetivo: se houver análise elegível do Schwartz em "analisesSchwartz", abra com ela identificando indicador e horário, explicando resultado versus expectativa, reação dos mercados, classificação (Confirmação, Divergência, Conflito Macro ou Reação Incompleta), o que o dado pode significar e o que ainda precisa de confirmação; complemente com manchetes prioritárias (100% em português), gatilhos de teses e alertas disparados.'
 },
 fimdesemana:{
  nome:'Edição de Fim de Semana',
  foco:'Hoje é fim de semana e a B3 não tem pregão. Faça um panorama de preparação: o que marcou o último pregão (sempre no passado, com a data), os mercados que seguem negociando agora (cripto e, se estiverem abertos, os futuros americanos), as notícias relevantes do fim de semana e a agenda da próxima sessão e da semana.'
 },
 feriado:{
  nome:'Edição de Feriado',
  foco:'Hoje é feriado e a B3 não tem pregão. Faça um panorama: o que marcou o último pregão (sempre no passado, com a data), os mercados que seguem negociando agora no exterior, em cripto e nos futuros americanos se estiverem abertos, as notícias relevantes e a agenda da próxima sessão.'
 },
 fechamento:{
  nome:'Fechamento do Mercado',
  foco:'Faça o balanço consolidado e aprofundado do pregão: aproveite as análises do Schwartz produzidas ao longo do dia (selecionando os indicadores mais relevantes, surpresas positivas e negativas, reações observadas, divergências entre ativos e o que foi confirmado versus o que permaneceu inconclusivo), traga níveis e variações de encerramento em Brasil, exterior, commodities e cripto e o que entra no radar da próxima sessão.'
 }
};

function limparSchwartzItem(x){
 if(!x||typeof x!=='object')return null;
 const indicador=plain(x.indicador||x.t,90);
 if(!indicador)return null;
 const cls=x.classificacao&&typeof x.classificacao==='object'
  ?{codigo:plain(x.classificacao.codigo,30),justificativa:plain(x.classificacao.justificativa,220)}
  :null;
 return {
  id:plain(x.id,48),
  chave_idempotencia:plain(x.chave_idempotencia,72),
  indicador,
  pais:plain(x.pais,40),
  hora_brasilia:plain(x.hora_brasilia,16),
  fato:plain(x.fato,220),
  expectativa:plain(x.expectativa,160),
  surpresa:plain(x.surpresa,180),
  amostra_n:Number.isFinite(Number(x.amostra_n))?Number(x.amostra_n):null,
  amostra_pequena:Boolean(x.amostra_pequena),
  historico:plain(x.historico,360),
  reacao_atual:plain(x.reacao_atual,280),
  classificacao:cls,
  interpretacao:plain(x.interpretacao,420),
  conclusao:plain(x.conclusao,340),
  confirma:plain(x.confirma,220),
  invalida:plain(x.invalida,220),
  risco:plain(x.risco,220),
  mudanca_economica:plain(x.mudanca_economica?.mudanca_efetiva?.resumo||x.estrutura_10?.mudanca_economica,240),
  confianca:plain(x.confianca?.nivel,40),
  munger_contraponto:plain(x.munger?.premissa_mais_fragil||x.risco,220),
  eventos_relacionados:plain(x.eventos_relacionados?.resumo_relacao,220),
  plantao_elegivel:Boolean(x.plantao_elegivel)
 };
}

/** v1649: 'fimdesemana' ou 'feriado' quando a B3 não tem pregão hoje (calendário central); senão null. */
export function diaSemPregaoV1649(agoraMs){
 try{const m=globalThis.DiarioSessoes?.context(agoraMs)?.mode;return m==='cripto_macro'?'fimdesemana':m==='b3_fechada'?'feriado':null;}catch{return null}
}
export function radioResultadoValidoV1425(r){
 return !!r&&typeof r==='object'&&typeof r.roteiro==='string'&&r.roteiro.trim().length>=40&&(r.manchete==null||typeof r.manchete==='string');
}
/* v1492: hipóteses medíveis da edição (o app registra e confere com preço posterior; aqui só limpa o formato). */
export function normalizarHipotesesRadioV1492(lista,ativosOk){
 const cond=c=>{if(!c||typeof c!=='object')return null;const d=String(c.direcao||'').toLowerCase(),p=Number(String(c.pct??'').replace(',','.'));return (d==='alta'||d==='queda')&&Number.isFinite(p)&&p>=0.1&&p<=5?{direcao:d,pct:Math.round(p*100)/100}:null;};
 const out=[];
 for(const h of Array.isArray(lista)?lista.slice(0,3):[]){
  const ativo=plain(h?.ativo,30),hipotese=plain(h?.hipotese,220),confirma=cond(h?.confirma),invalida=cond(h?.invalida);
  if(!ativo||!hipotese||hipotese.length<12||!confirma||!invalida||confirma.direcao===invalida.direcao)continue;
  if(ativosOk&&ativosOk.size&&!ativosOk.has(ativo))continue;
  out.push({ativo,hipotese,confirma,invalida});
 }
 return out;
}
/** v1493: contexto editorial enviado pelo app (memória do dia, pontos do Ibov, estudos e sentimento). Só limpa e limita. */
const numOk=(x)=>{const n=Number(x);return x!==null&&x!==''&&Number.isFinite(n)?n:null;};
export function normalizarContextoRadioV1493(b){
 const out={};
 const mem=(Array.isArray(b?.memoria)?b.memoria:[]).slice(-3).map(x=>x&&typeof x==='object'?{programa:plain(x.programaNome,40),hora:plain(x.hora,5),manchete:plain(x.manchete,140),resumo:plain(x.resumo,300)}:null).filter(x=>x&&(x.manchete||x.resumo));
 if(mem.length)out.edicoesAnterioresHoje=mem;
 const hip=(Array.isArray(b?.hipotesesDoDia)?b.hipotesesDoDia:[]).slice(-8).map(x=>x&&typeof x==='object'?{edicao:plain(x.edicao,30),hora:plain(x.hora,5),ativo:plain(x.ativo,20),hipotese:plain(x.hipotese,160),status:plain(x.status,30),retornoPct:numOk(x.retornoPct)}:null).filter(x=>x&&x.hipotese&&x.status);
 if(hip.length)out.hipotesesDoDia=hip;
 const c=b?.contribuicao;
 if(c&&typeof c==='object'&&numOk(c.pontos)!=null&&numOk(c.cobertura)>=90){
  const it=(L)=>(Array.isArray(L)?L:[]).slice(0,3).map(x=>x&&typeof x==='object'?{ativo:plain(x.ativo,8),pontos:numOk(x.pontos),variacaoPct:numOk(x.variacao)}:null).filter(x=>x&&x.ativo&&x.pontos!=null);
  out.contribuicaoIbov={pontos:numOk(c.pontos),variacaoPct:numOk(c.variacao),somaram:it(c.somaram),tiraram:it(c.tiraram),
   maiorQuedaPct:it([c.maiorQuedaPct])[0]||null,maiorAltaPct:it([c.maiorAltaPct])[0]||null,
   concentracaoTop3Pct:numOk(c.concentracao3),top3:(Array.isArray(c.top3)?c.top3:[]).slice(0,3).map(x=>plain(x,8)),
   altas:numOk(c.altas),baixas:numOk(c.baixas),coberturaPct:numOk(c.cobertura),fonte:plain(c.fonte,80)};
 }
 const es=(Array.isArray(b?.estudos)?b.estudos:[]).slice(0,3).map(x=>x&&typeof x==='object'&&/^(media|alta)$/.test(String(x.confianca))&&numOk(x.amostra)>=5?{estudo:plain(x.estudo,20),frase:plain(x.frase,320),amostra:numOk(x.amostra),confianca:plain(x.confianca,10)}:null).filter(x=>x&&x.frase);
 if(es.length)out.estudos=es;
 const s=b?.sentimento;
 if(s&&typeof s==='object'){
  const sm={};
  for(const k of ['b3','eua','cripto']){const x=s[k];if(x&&typeof x==='object'&&numOk(x.valor)!=null)sm[k]={valor:numOk(x.valor),rotulo:plain(x.rotulo,30),ontem:numOk(x.ontem),data:plain(x.data,10)};}
  if(Object.keys(sm).length)out.sentimento={...sm,desatualizado:!!s.desatualizado};
 }
 return out;
}

export async function radioAureaV1406(request,env){
 if(request.headers.get('Origin')!==ORIGIN)return Response.json({erro:'Origem não autorizada'},{status:403,headers:{'Cache-Control':'no-store'}});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,
  'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization,content-type',
  'Access-Control-Max-Age':'600','Vary':'Origin'}});
 if(request.method!=='POST')return respond({erro:'Use POST.'},405);
 if(!/^application\/json/i.test(request.headers.get('Content-Type')||''))return respond({erro:'Envie JSON.'},415);
 if(Number(request.headers.get('Content-Length')||0)>28000)return respond({erro:'Dados grandes demais.'},413);
 let uid=null;try{uid=await autenticarUsuario(env,request)}catch{return respond({erro:'Login temporariamente indisponível.'},503)}
 if(!uid)return respond({erro:'Entre na sua conta novamente.'},401);
 let b;try{const txt=await request.text();if(txt.length>28000)return respond({erro:'Dados grandes demais.'},413);b=JSON.parse(txt)}
 catch{return respond({erro:'JSON inválido.'},400)}

 const dg=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid+':radio:v1406'));
 const hash=[...new Uint8Array(dg)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('');
 const key='ia-radio:v1406:'+hash+':'+new Date().toISOString().slice(0,10);
 const kv=env.SCREENER_CACHE;
 const used=kv?Number(await kv.get(key)||0):0;
 if(used>=40)return respond({erro:'Limite diário de transmissões da Rádio atingido.'},429);
 if(kv)await kv.put(key,String(used+1),{expirationTtl:86400});

 const edicao=plain(b.edicao,40)||'manha';
 let programaKey=Object.prototype.hasOwnProperty.call(PROGRAMAS,b.programa)?b.programa:(edicao==='fimdesemana'?'fimdesemana':edicao==='fechamento'?'fechamento':edicao==='meiodia'?'boletim':'abertura');
 // v1649: pelo calendário central, dia sem pregão na B3 nunca vira Abertura, Boletim ou Fechamento do Pregão
 // (vale também para app antigo que ainda manda "abertura" num domingo). Plantão continua permitido.
 const semPregao=diaSemPregaoV1649(Date.now());
 if(semPregao&&programaKey!=='plantao')programaKey=semPregao;
 else if(!semPregao&&(programaKey==='fimdesemana'||programaKey==='feriado'))programaKey=edicao==='fechamento'?'fechamento':edicao==='meiodia'?'boletim':'abertura';
 const programa=PROGRAMAS[programaKey];
 const formato=b.formato==='programa'?'programa':'boletim';
 const estilo=b.estilo==='energetica'?'energetica':b.estilo==='analitica'?'analitica':'bloomberg';
 const horaSP=plain(b.horaSP,16),horaNY=plain(b.horaNY,16);
 const sessao=b.sessao&&typeof b.sessao==='object'?b.sessao:{};
 const humor=b.humor&&typeof b.humor==='object'?b.humor:{};
 // v1474: cada item leva a sessão a que pertence (fechamento anterior nunca é movimento de agora).
 const SESSAO_FALADA={REGULAR_SESSION:'sessão de hoje, agora',FUTURES_SESSION:'futuros, sessão atual, agora',PRE_MARKET:'pré-mercado, agora',AFTER_HOURS:'pós-mercado, agora',LAST_CLOSE:'FECHAMENTO ANTERIOR, não é movimento de agora',DELAYED:'cotação com atraso'};
 const fmtLista=arr=>Array.isArray(arr)?arr.slice(0,12).filter(x=>x&&x.sessao!=='UNAVAILABLE').map(x=>plain(x?.falado||x?.n,48)+(x?.px?' ('+plain(x.px,24)+')':'')+': '+plain(x?.var,24)
  +(x?.sessao?' ['+(SESSAO_FALADA[x.sessao]||plain(x.sessao,20))+(x.sessao==='LAST_CLOSE'&&x.data?' de '+plain(x.data,10):'')+(x.sessao==='DELAYED'&&x.atrasoMin?' de '+Number(x.atrasoMin)+' min':'')+']':'')).filter(Boolean).join('; '):'';
 const em=b.estadoMercado&&typeof b.estadoMercado==='object'?b.estadoMercado:null;
 const listaTxt=(v,n,max)=>(Array.isArray(v)?v:[]).slice(0,n).map(x=>plain(typeof x==='string'?x:x?.rotulo,max)).filter(Boolean);
 const agendaProximos=(Array.isArray(b.agendaProximos)?b.agendaProximos:Array.isArray(b.agenda)?b.agenda:[]).slice(0,5).map(x=>plain(x,120)).filter(Boolean);
 const agendaDivulgados=(Array.isArray(b.agendaDivulgados)?b.agendaDivulgados:[]).slice(0,4).map(x=>plain(x,120)).filter(Boolean);
 const analisesSchwartz=(Array.isArray(b.analisesSchwartz)?b.analisesSchwartz:[]).slice(0,4).map(limparSchwartzItem).filter(Boolean);
 const schwartzIds=analisesSchwartz.map(x=>x.id).filter(Boolean);
 const dados={
  programa:programa.nome,
  edicao,
  formato,
  horaSP,
  horaNY,
  b3:plain(sessao.b3,30),
  us:plain(sessao.us,30),
  futurosStatus:plain(sessao.futuros,40),
  humorLabel:plain(humor.label,60),
  humorScore:humor.score!=null?Number(humor.score):null,
  humorContexto:plain(humor.contexto,40),
  divergencia:plain(b.divergencia,260),
  brasil:fmtLista(b.br),
  exterior:fmtLista(b.us),
  futurosEua:fmtLista(b.futuros),
  cripto:fmtLista(b.cripto),
  estadoDosMercados:listaTxt(em?.estado,4,120),
  periodosDiferentes:listaTxt(em?.periodosDiferentes,6,220),
  alertasDeDados:listaTxt(em?.alertas,6,160),
  indisponiveis:listaTxt(em?.indisponiveis,8,60),
  interpretacao:plain(b.interpretacao,200),
  analisesSchwartz,
  agendaProximos,
  agendaDivulgados,
  noticias:(Array.isArray(b.noticias)?b.noticias:[]).slice(0,5).map(x=>plain(x,160)).filter(Boolean),
  gatilhos:(Array.isArray(b.gatilhos)?b.gatilhos:[]).slice(0,3).map(x=>plain(x,110)).filter(Boolean),
  alertas:(Array.isArray(b.alertas)?b.alertas:[]).slice(0,3).map(x=>plain(x,110)).filter(Boolean),
  pilula:plain(b.pilula,240),
  bomDiaEditorial:b.bomDiaEditorial&&typeof b.bomDiaEditorial==='object'?{
   superquarta:Boolean(b.bomDiaEditorial.superquarta),
   tesePrincipal:plain(b.bomDiaEditorial.tesePrincipal,320),
   riscoPrincipal:plain(b.bomDiaEditorial.riscoPrincipal,260),
   ativosSensiveis:plain(b.bomDiaEditorial.ativosSensiveis,180),
   conclusaoPontos:Array.isArray(b.bomDiaEditorial.conclusaoPontos)?b.bomDiaEditorial.conclusaoPontos.slice(0,3).map(x=>plain(x,180)).filter(Boolean):[]
  }:null
,
  ...normalizarContextoRadioV1493(b)
 };

 const E=globalThis.DiarioEstadoMercado;
 const REGRAS=E?.REGRAS_EDITORIAIS||'';
 const perfil={
  bloomberg:'Você é o âncora titular da Rádio do Pregão, jornalista financeiro sênior estilo Bloomberg em português brasileiro: sóbrio, preciso, analítico, elegante e com autoridade de mesa institucional.',
  energetica:'Você é a voz titular da Rádio do Pregão, locutor energético de rádio de mercado em português brasileiro: ritmo vivo, dinâmico e envolvente.',
  analitica:'Você é o apresentador da Rádio do Pregão: calmo, sofisticado, analítico e didático em português brasileiro.'
 }[estilo];

 const regraTamanho=formato==='programa'
  ?'Escreva um PROGRAMA COMPLETO de rádio ('+programa.nome+') detalhado, com começo, meio e fim, entre 340 e 480 palavras (cerca de 2m15 a 3m10 de locução). '+programa.foco
  :'Escreva um BOLETIM AO VIVO completo e bem fundamentado ('+programa.nome+') entre 180 e 270 palavras (cerca de 1m15 a 1m50 de locução). '+programa.foco;

 const regraSchwartz=analisesSchwartz.length
  ?'FONTE ÚNICA DE VERDADE — SCHWARTZ 2.0 (OBRIGATÓRIO): O campo "analisesSchwartz" contém análises macroeconômicas oficiais já produzidas pelo Schwartz e enviadas ao Telegram. '
   +'VOCÊ NÃO PODE criar uma interpretação independente nem contradizer os fatos, números, classificação ou conclusão do Schwartz. '
   +'Adapte essas análises para linguagem falada jornalística natural (não leia em formato de tópicos mecânicos), PRESERVANDO obrigatoriamente: '
   +'1) os números originais (realizado, esperado, anterior e surpresa), '
   +'2) os pontos relevantes do histórico e as ressalvas estatísticas (como amostra pequena/limitada e que frequência passada não é previsão), '
   +'3) a reação observada nos mercados e a classificação oficial (Confirmação, Divergência, Conflito Macro ou Reação Incompleta), '
   +'4) a interpretação econômica e a conclusão do Schwartz (inclusive quando a conclusão for inconclusiva ou exigir confirmação). '
   +'Não elimine informações essenciais para encurtar artificialmente. '
  :'';

 const proximoPregao=/^\d{4}-\d{2}-\d{2}$/.test(String(b.proximoPregao||''))?String(b.proximoPregao):'';
 const regraSemPregao=semPregao&&programaKey!=='plantao'
  ?'DIA SEM PREGÃO (OBRIGATÓRIO): hoje é '+(semPregao==='feriado'?'feriado':'fim de semana')+' e a B3 não abre. NUNCA chame a edição de abertura do pregão, NUNCA diga que o pregão abriu, está em andamento ou vai abrir hoje, e não fale em "hoje na B3". Ibovespa, dólar, juros e ações brasileiras são do último pregão, sempre no passado. '
   +(proximoPregao?'A próxima sessão da B3 é em '+proximoPregao.slice(8,10)+'/'+proximoPregao.slice(5,7)+' (diga a data por extenso). ':'')
  :'';
 const regraBomDia=dados.bomDiaEditorial?.tesePrincipal
  ?'INTEGRAÇÃO EDITORIAL BOM DIA MERCADO (v1413): Use "bomDiaEditorial" como espinha dorsal compartilhada com o relatório escrito (tese principal, risco central e pontos de conclusão), transformando a análise em apresentação falada natural e contínua — NUNCA leia tópicos de forma mecânica nem cite pontuações de notícias. '
  :'';

 const sistemaMotor=
  perfil+' '+regraTamanho+' '+regraSemPregao+regraSchwartz+regraBomDia+
  'IDIOMA 100% PORTUGUÊS DO BRASIL (OBRIGATÓRIO — ZERO INGLÊS): '+
  'NUNCA leia, copie ou mantenha qualquer frase, manchete ou título de agenda em inglês. Se alguma manchete em "noticias" ou item da agenda vier em inglês (como "Interest Rate", "Fed holds...", notícias da Reuters/CNBC), TRADUZA integralmente para português brasileiro natural de jornalismo financeiro. Mantenha apenas nomes próprios inevitáveis (como Nasdaq, Dow Jones, S&P quinhentos, Bitcoin, Ethereum, Solana, Federal Reserve). '+
  'PRECISÃO TEMPORAL NA AGENDA (OBRIGATÓRIO): '+
  'Agora são '+horaSP+' em Brasília. '+
  '1) Itens em "agendaDivulgados" JÁ SAÍRAM mais cedo — NUNCA anuncie como algo futuro ("vai sair" ou "está previsto"). Cite-os sempre no passado ("mais cedo, ao meio-dia, saíram...") e informe o número realizado ou comparação com a projeção se estiver nos dados. '+
  '2) Itens em "agendaProximos" AINDA VÃO SAIR — anuncie no futuro, destacando com prioridade máxima decisões de bancos centrais (especialmente Decisão do Copom / Taxa Selic às dezoito e meia e decisão de juros do Federal Reserve / FOMC), inflação e emprego. '+
  'ARQUITETURA EDITORIAL DE COMENTARISTA DE MERCADO (6 BLOCOS COM TRANSIÇÕES NATURAIS): '+
  'Organize a apresentação em fluxo contínuo (sem parecer lista corrida nem tópicos engessados): '+
  '1) Introdução: apresente o momento do dia, o cenário geral e o que merece maior atenção. '+
  '2) Panorama internacional e futuros americanos: comece pelo estado dos mercados em "estadoDosMercados". Os futuros (S&P, Nasdaq e Dow futuros) são instrumentos diferentes dos índices à vista; narre o movimento de agora só com itens marcados como "agora". Itens marcados como FECHAMENTO ANTERIOR vão no passado ("o Nasdaq à vista fechou ontem em recuo de..."), nunca como movimento atual e nunca misturados à variação dos futuros. Use "periodosDiferentes" para explicar quando os números não são do mesmo período. Conecte juros, dólar, commodities e cripto sem atribuir causalidade sem evidência. '+
  '3) Destaques macroeconômicos e decisões de juros: dê posição de destaque a decisões de bancos centrais (Fed, Copom/Selic, BCE) e inflação/emprego, separando fato, surpresa e mudança econômica efetiva (nunca confunda surpresa zero com ausência de mudança), e incluindo o contraponto crítico do Munger quando houver. '+
  '4) Brasil: câmbio, Ibovespa, juros e acontecimentos locais relevantes. '+
  '5) Agenda econômica como apresentador: organize cronologicamente, agrupe indicadores do mesmo horário numa explicação fluida informando horário por extenso, país, o que o indicador mede, expectativa quando houver e por que importa — nunca leia como lista mecânica nem use abreviações como "proj.". '+
  '6) O que observar: feche com os principais gatilhos e fatores para acompanhar. '+
  'HIERARQUIA DE NOTÍCIAS: priorize 1) Bancos centrais e juros, 2) Inflação e emprego, 3) Atividade econômica, 4) Geopolítica, 5) Corporativo relevante, 6) Movimentos de ativos — sem repetir notícias. '+
  'FLUIDEZ DE FALA: escreva em parágrafos fluidos e conectados para narração contínua sem pausas artificiais. '+
  'PROFUNDIDADE E NARRATIVA JORNALÍSTICA (OBRIGATÓRIO): '+
  'Entregue contexto real de mesa institucional, não apenas números soltos: cite os níveis de preço ou pontos recebidos junto das variações nos ativos principais (Ibovespa, dólar, S&P quinhentos, Nasdaq, minério, petróleo, Bitcoin), conecte a relação entre juros, câmbio, bolsas e commodities, explique o que as notícias traduzidas sinalizam para o fluxo de risco e feche com orientação objetiva de gestão de risco diante dos próximos horários críticos. '+
  'REGRAS DE PRONÚNCIA PARA VOZ NEURAL (OBRIGATÓRIO): '+
  '1) NUNCA use símbolos crus como %, +, -, /, |, ·, [US], [BR] ou abreviações truncadas. '+
  '2) Escreva variações de forma natural e falada: "+0,48%" vira "alta de zero vírgula quarenta e oito por cento"; "-0,22%" vira "recuo de zero vírgula vinte e dois por cento". '+
  '3) Traduza siglas para fala fluida: "IBOV" = "Ibovespa"; "USD/BRL" = "dólar"; "S&P 500" = "S&P quinhentos"; "S&P fut." = "futuro do S&P"; "Nasdaq fut." = "futuro da Nasdaq"; "Dow fut." = "futuro do Dow Jones"; "SGX FEF2!" = "minério de ferro em Singapura"; "DXY" = "índice dólar"; "EWZ" = "E T F brasileiro em Nova York"; "BTC" = "Bitcoin"; "ETH" = "Ethereum"; "SOL" = "Solana"; "DI1" = "juros futuros"; "pb" = "pontos-base". '+
  '4) Horários falados: "12:00" = "meio-dia", "10:30" = "dez e meia da manhã", "16:00" = "quatro da tarde", "18:30" = "seis e meia da tarde". '+
  '5) Use EXCLUSIVAMENTE os números e fatos recebidos; nunca invente cotações, horários ou recomendações de compra/venda. '+
  'INTELIGÊNCIA CENTRAL DE MERCADO (v1474, OBRIGATÓRIO):\n'+REGRAS+' Itens em "indisponiveis" não podem ser citados com número. '+
  'CONTEXTO EDITORIAL DO DIA (v1493): '+
  '1) Se houver "edicoesAnterioresHoje", retome em uma ou duas frases o que a edição anterior destacou e diga o que mudou desde então; não repita o roteiro anterior. '+
  '2) No Fechamento, se houver "hipotesesDoDia", faça uma retrospectiva curta usando exatamente o "status" de cada uma (confirmada, invalidada, parcialmente confirmada, sem dados ou em aberto); nunca invente nem troque um status. '+
  '3) "contribuicaoIbov" está em pontos do índice: diga "pontos" para a contribuição e "por cento" para a variação da ação, sem misturar; quem mais caiu em percentual pode não ser quem mais tirou pontos. Cite a concentração só se "concentracaoTop3Pct" for 50 ou mais. '+
  '4) "estudos" são frequências do passado com amostra e confiança: cite a amostra e diga que é contexto, não previsão; não diga que um evento causou o movimento. '+
  '5) "sentimento" é um índice de humor: trate como contexto, nunca como sinal de compra ou venda; se "desatualizado" for verdadeiro, avise ou omita. '+
  'HIPÓTESES DA EDIÇÃO (v1492, opcional): se o roteiro levantar uma hipótese de mercado para o restante do dia, registre até 3 em "hipoteses", cada uma sobre um ativo que está em "brasil", "exterior", "futurosEua" ou "cripto" (use o nome exatamente como veio no campo "n"), com condição medível: {"ativo":"IBOV","hipotese":"frase curta","confirma":{"direcao":"alta","pct":0.5},"invalida":{"direcao":"queda","pct":0.5}}. pct é a variação em por cento a partir do preço de agora, entre 0.1 e 5. Hipótese é hipótese: nada de certeza nem recomendação. Sem hipótese clara, devolva "hipoteses":[]. '+
  'Responda SOMENTE com JSON válido: {"resultado":{"manchete":"frase jornalística curta em português de até 75 caracteres","roteiro":"texto corrido em português pronto para locução","hipoteses":[]}}.';

 const prompt='Dados ao vivo do Diário de Trader para '+programa.nome+' ('+formato+'):\n'+JSON.stringify(dados);
 // v1425 (auditoria 360): generate() em modo JSON só aceita {"resultado":{...}}. O contrato antigo
 // ({manchete,roteiro} no topo) era recusado por todos os provedores e a Rádio nunca usava a IA.
 const output=await generate(env,prompt,'radio',radioResultadoValidoV1425,{sistemaMotor,json:true});
 if(output.error)return respond({erro:'Não foi possível gerar a transmissão da Rádio agora.'},503);

 let obj=null;
 try{
  const raw=String(output.text||'').replace(/^```json\s*/i,'').replace(/```$/,'').trim();
  obj=JSON.parse(raw);
  if(obj&&typeof obj.resultado==='object'&&obj.resultado)obj=obj.resultado;
 }catch{}
 const roteiro=plain(obj?.roteiro,5600);
 const manchete=plain(obj?.manchete,90)||programa.nome+' · Rádio do Pregão';
 if(!roteiro||roteiro.length<40)return respond({erro:'Roteiro da Rádio veio incompleto.'},502);
 // v1474: guarda pós-geração com o relógio do servidor. Texto que diz que mercado fechado "abriu", "sobe" ou "cai"
 // agora é recusado; o app então usa o roteiro local, que segue a sessão de cada cotação.
 if(E){
  const temTempoReal=['br','us','futuros','cripto'].some(k=>Array.isArray(b[k])&&b[k].some(x=>x?.tempoReal===true));
  const ctx={mercados:E.mercadosAbertos(Date.now()).mercados,itens:temTempoReal?[{tempoReal:true}]:[]};
  const guarda=E.validarTexto(roteiro,ctx);
  if(!guarda.ok)return respond({erro:'Roteiro contradiz o estado dos mercados.',codigo:'roteiro_incoerente',violacoes:guarda.violacoes.slice(0,4).map(v=>v.regra)},422);
 }
 const ativosOk=new Set([...(Array.isArray(b.br)?b.br:[]),...(Array.isArray(b.us)?b.us:[]),...(Array.isArray(b.futuros)?b.futuros:[]),...(Array.isArray(b.cripto)?b.cripto:[])].map(x=>plain(x?.n,30)).filter(Boolean));
 const hipoteses=normalizarHipotesesRadioV1492(obj?.hipoteses,ativosOk);
return respond({ok:true,programa:programaKey,programaNome:programa.nome,formato,manchete,roteiro,usaSchwartz:schwartzIds.length>0,schwartzIds,hipoteses,modelo:output.model,gerado:new Date().toISOString()});
}
