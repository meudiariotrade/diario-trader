import {autenticarUsuario} from './auth-jwks-v924.mjs';
import {generate} from './aurea-resumao-v904.mjs';

/* v1406 — Cérebro da Rádio do Pregão 2.0 (Cloudflare Worker, fora do Supabase).
 * Transforma os dados já coletados pelo Diário de Trader em narrativa jornalística estilo Bloomberg.
 * Programação inteligente: abertura, boletim, plantao e fechamento; formatos: boletim curto e programa completo.
 */
const ORIGIN='https://meudiariotrade.github.io';
const respond=(value,status=200)=>Response.json(value,{status,headers:{
 'Cache-Control':'private, no-store','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','X-Content-Type-Options':'nosniff'}});
const plain=(v,n)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);

const PROGRAMAS={
 abertura:{
  nome:'Abertura do Pregão',
  foco:'Foque no panorama geral dos mercados abertos, expectativas para a sessão, humor global, futuros americanos, dólar, Ibovespa e eventos-chave da agenda do dia.'
 },
 boletim:{
  nome:'Boletim do Pregão',
  foco:'Foque nas atualizações dos movimentos mais importantes em andamento agora, destacando quem puxa o humor, eventuais divergências entre à vista e futuros e o viés atual.'
 },
 plantao:{
  nome:'Plantão de Notícias',
  foco:'Estilo plantão urgente e objetivo: priorize manchetes de alta prioridade, gatilhos de teses, alertas disparados, divergências fortes e o próximo dado crítico da agenda.'
 },
 fechamento:{
  nome:'Fechamento do Mercado',
  foco:'Faça o balanço consolidado do pregão: como encerraram Brasil, exterior, commodities e cripto, qual foi o tom dominante do dia e o que já entra no radar da próxima sessão.'
 }
};

export async function radioAureaV1406(request,env){
 if(request.headers.get('Origin')!==ORIGIN)return Response.json({erro:'Origem não autorizada'},{status:403,headers:{'Cache-Control':'no-store'}});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,
  'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization,content-type',
  'Access-Control-Max-Age':'600','Vary':'Origin'}});
 if(request.method!=='POST')return respond({erro:'Use POST.'},405);
 if(!/^application\/json/i.test(request.headers.get('Content-Type')||''))return respond({erro:'Envie JSON.'},415);
 if(Number(request.headers.get('Content-Length')||0)>12000)return respond({erro:'Dados grandes demais.'},413);
 let uid=null;try{uid=await autenticarUsuario(env,request)}catch{return respond({erro:'Login temporariamente indisponível.'},503)}
 if(!uid)return respond({erro:'Entre na sua conta novamente.'},401);
 let b;try{const txt=await request.text();if(txt.length>12000)return respond({erro:'Dados grandes demais.'},413);b=JSON.parse(txt)}
 catch{return respond({erro:'JSON inválido.'},400)}

 const dg=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid+':radio:v1406'));
 const hash=[...new Uint8Array(dg)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('');
 const key='ia-radio:v1406:'+hash+':'+new Date().toISOString().slice(0,10);
 const kv=env.SCREENER_CACHE;
 const used=kv?Number(await kv.get(key)||0):0;
 if(used>=40)return respond({erro:'Limite diário de transmissões da Rádio atingido.'},429);
 if(kv)await kv.put(key,String(used+1),{expirationTtl:86400});

 const edicao=plain(b.edicao,40)||'manha';
 const programaKey=Object.prototype.hasOwnProperty.call(PROGRAMAS,b.programa)?b.programa:(edicao==='fechamento'?'fechamento':edicao==='meiodia'?'boletim':'abertura');
 const programa=PROGRAMAS[programaKey];
 const formato=b.formato==='programa'?'programa':'boletim';
 const estilo=b.estilo==='energetica'?'energetica':b.estilo==='analitica'?'analitica':'bloomberg';
 const horaSP=plain(b.horaSP,16),horaNY=plain(b.horaNY,16);
 const sessao=b.sessao&&typeof b.sessao==='object'?b.sessao:{};
 const humor=b.humor&&typeof b.humor==='object'?b.humor:{};
 const fmtLista=arr=>Array.isArray(arr)?arr.slice(0,12).map(x=>plain(x?.n,32)+': '+plain(x?.var,24)).filter(Boolean).join('; '):'';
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
  divergencia:plain(b.divergencia,240),
  brasil:fmtLista(b.br),
  exterior:fmtLista(b.us),
  futurosEua:fmtLista(b.futuros),
  cripto:fmtLista(b.cripto),
  interpretacao:plain(b.interpretacao,180),
  agenda:(Array.isArray(b.agenda)?b.agenda:[]).slice(0,4).map(x=>plain(x,90)).filter(Boolean),
  noticias:(Array.isArray(b.noticias)?b.noticias:[]).slice(0,3).map(x=>plain(x,120)).filter(Boolean),
  gatilhos:(Array.isArray(b.gatilhos)?b.gatilhos:[]).slice(0,2).map(x=>plain(x,100)).filter(Boolean),
  alertas:(Array.isArray(b.alertas)?b.alertas:[]).slice(0,2).map(x=>plain(x,100)).filter(Boolean),
  pilula:plain(b.pilula,200)
 };

 const perfil={
  bloomberg:'Você é o âncora titular da Rádio do Pregão, jornalista financeiro sênior estilo Bloomberg em português brasileiro: sóbrio, preciso, elegante e com autoridade de mesa institucional.',
  energetica:'Você é a voz titular da Rádio do Pregão, locutor energético de rádio de mercado em português brasileiro: ritmo vivo, dinâmico e envolvente.',
  analitica:'Você é o apresentador da Rádio do Pregão: calmo, sofisticado, analítico e didático em português brasileiro.'
 }[estilo];

 const regraTamanho=formato==='programa'
  ?'Escreva um PROGRAMA COMPLETO de rádio ('+programa.nome+') com começo, meio e fim, entre 240 e 330 palavras (1m30 a 2m de locução). '+programa.foco
  :'Escreva um BOLETIM CURTO ao vivo ('+programa.nome+') de 110 a 165 palavras (35 a 55 segundos de locução). '+programa.foco;

 const sistemaMotor=
  perfil+' '+regraTamanho+' '+
  'NARRATIVA JORNALÍSTICA (OBRIGATÓRIO): Interprete o CONJUNTO dos dados como uma emissora financeira profissional — conecte Brasil, exterior, futuros, commodities, cripto e agenda em frases fluidas em vez de recitar uma lista mecânica de cotações. Destaque os vetores principais e contrastes (por exemplo, bolsa à vista positiva enquanto futuros americanos recuam). '+
  'REGRAS DE PRONÚNCIA PARA VOZ NEURAL (OBRIGATÓRIO): '+
  '1) NUNCA use símbolos crus como %, +, -, /, |, ·, [US], [BR] ou abreviações truncadas. '+
  '2) Escreva variações de forma natural e falada: por exemplo, "+0,48%" vira "alta de zero vírgula quarenta e oito por cento" (ou "alta próxima de meio por cento"); "+4,13%" vira "alta de quatro vírgula treze por cento"; "-0,22%" vira "recuo de zero vírgula vinte e dois por cento". '+
  '3) Traduza siglas para fala fluida: "IBOV" = "Ibovespa"; "USD/BRL" = "dólar"; "S&P 500" = "S&P quinhentos"; "S&P fut." = "futuro do S&P"; "Nasdaq fut." = "futuro da Nasdaq"; "Dow fut." = "futuro do Dow Jones"; "SGX FEF2!" = "minério de ferro em Singapura"; "DXY" = "índice dólar"; "EWZ" = "E T F brasileiro em Nova York"; "BTC" = "Bitcoin"; "ETH" = "Ethereum"; "SOL" = "Solana". '+
  '4) Horários falados: "12:00" = "meio-dia", "10:30" = "dez e meia da manhã", "16:00" = "quatro da tarde". '+
  '5) Use EXCLUSIVAMENTE os números e fatos recebidos; nunca invente cotações, horários ou recomendações de compra/venda. '+
  'Responda SOMENTE com JSON válido: {"manchete":"frase jornalística curta de até 75 caracteres","roteiro":"texto corrido pronto para locução"}.';

 const prompt='Dados ao vivo do Diário de Trader para '+programa.nome+' ('+formato+'):\n'+JSON.stringify(dados);
 const output=await generate(env,prompt,'radio',null,{sistemaMotor,json:true});
 if(output.error)return respond({erro:'Não foi possível gerar a transmissão da Rádio agora.'},503);

 let obj=null;
 try{
  const raw=String(output.text||'').replace(/^```json\s*/i,'').replace(/```$/,'').trim();
  obj=JSON.parse(raw);
 }catch{}
 const roteiro=plain(obj?.roteiro,3600);
 const manchete=plain(obj?.manchete,90)||programa.nome+' · Rádio do Pregão';
 if(!roteiro||roteiro.length<40)return respond({erro:'Roteiro da Rádio veio incompleto.'},502);
 return respond({ok:true,programa:programaKey,programaNome:programa.nome,formato,manchete,roteiro,modelo:output.model,gerado:new Date().toISOString()});
}
