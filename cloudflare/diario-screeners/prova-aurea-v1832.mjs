/* v1832 — Prova da Áurea: a mesma pergunta, os mesmos dados congelados, para medir se uma mudança melhorou a leitura.
 * GET /v1/aurea-prova?caso=<id>&r=<1|2>: roda UM caso de prova/prova.json (publicado no repositório, sem dado pessoal) pelo
 * mesmo caminho do Conselho (dadosDoConselheiroV1831 + promptParecerV1831) e devolve o parecer e as letras marcadas.
 * Só responde caso publicado, por isso dispensa login. Cada pedido idêntico é feito uma vez e fica no D1 (HISTORICO): prompt
 * que não mudou não gasta cota de novo; prompt que mudou (versão nova) é uma prova nova. O gabarito (prova/gabarito.json) não
 * é lido aqui e nunca vai para a IA: quem corrige é scripts/prova-aurea.mjs. */
import {generate as gerarPadrao} from './aurea-resumao-v904.mjs';
import {dadosDoConselheiroV1831,promptParecerV1831,parecerDaRespostaV1831,parecerValidoV1831,motivoDasTentativasV1831,MODELOS_V1831,PRAZO_PARECER_V1831} from './conselho-partes-v1831.mjs';
import {conferirNumerosV1048} from './aurea-qualidade-v1048.mjs';

const PROVA='https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/cloudflare/diario-screeners/prova/prova.json';
export const LETRAS_V1832=Object.freeze(['a','b','c','d','n']);

/** O pedido inteiro de um caso: o parecer de sempre e, no fim, as questões fechadas. */
export function promptProvaV1832(caso){
 const dados=dadosDoConselheiroV1831(caso.lente,caso.ctx||{});
 const qs=caso.questoes.map(q=>q.id+') '+q.pergunta+' '+Object.entries(q.opcoes).map(([l,t])=>l+') '+t).join(' | ')).join('\n');
 return {dados,prompt:promptParecerV1831(caso.lente,dados)
  +'\n\nDepois do parecer, responda às questões abaixo com a letra da melhor resposta, coerente com o seu parecer. '
  +'Use "n" quando os dados recebidos não permitem responder: marcar "n" é melhor do que chutar. '
  +'Dentro de "resultado", ao lado de "parecer", inclua "prova":{'+caso.questoes.map(q=>'"'+q.id+'":"letra"').join(',')+'}.\n'+qs};
}
export function respostaValidaV1832(caso){
 const tks=(caso.ctx?.finalistas||[]).map(f=>f.ticker),p=parecerValidoV1831(caso.lente,tks);
 return r=>p(r)&&caso.questoes.every(q=>LETRAS_V1832.includes(String(r?.prova?.[q.id]||'').toLowerCase().trim()));
}
/** Números do parecer que não estavam nos dados (o mesmo conferidor do app). */
export function semLastroV1832(texto,dados){
 const n=s=>(String(s).match(/\(nº não conferido\)/g)||[]).length;
 return n(conferirNumerosV1048(String(texto||''),JSON.stringify(dados)));
}
export async function marcaProvaV1832(s){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(h)].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('');}

let pronta=null;
const tabela=db=>(pronta||=db.prepare('CREATE TABLE IF NOT EXISTS aurea_prova_v1832 (k TEXT PRIMARY KEY, ts TEXT NOT NULL, caso TEXT, modelo TEXT, resposta TEXT)').run().catch(e=>{pronta=null;throw e;}));

export async function provaAureaV1832(url,env,request,json,deps={}){
 const caso=url.searchParams.get('caso')||'',r=Number(url.searchParams.get('r')||1);
 if(request.method!=='GET'||!/^[a-z]\d{1,2}$/.test(caso)||![1,2].includes(r))return json({error:'caso_invalido'},400);
 const db=env?.HISTORICO;if(!db)return json({error:'sem_registro'},503);
 const buscar=deps.fetch||fetch;
 const pr=await buscar(PROVA,{signal:AbortSignal.timeout(10000)}).then(x=>x.ok?x.json():null).catch(()=>null);
 const c=pr?.casos?.find(x=>x.id===caso);if(!c)return json({error:'caso_nao_publicado'},404);
 const {dados,prompt}=promptProvaV1832(c),mk=await marcaProvaV1832(prompt),k=mk+':'+r;
 /* `so=marca`: diz qual versão do pedido está no ar, sem chamar a IA (o corretor espera a versão certa). */
 if(url.searchParams.get('so')==='marca')return json({ok:true,caso,marca:mk});
 try{
  await tabela(db);
  const g=await db.prepare('SELECT resposta FROM aurea_prova_v1832 WHERE k=?').bind(k).first();
  if(g?.resposta)return json({...JSON.parse(g.resposta),guardada:true});
 }catch{return json({error:'registro_indisponivel'},503);}
 if(env.VOZ_LIMIT){const l=await env.VOZ_LIMIT.limit({key:'aurea-prova'});if(!l.success)return json({error:'muitos_pedidos'},429);}
 const registro=[],ini=Date.now(),i=r-1,modelos=[...MODELOS_V1831.slice(i),...MODELOS_V1831.slice(0,i)];
 const g=await (deps.generate||gerarPadrao)(env,prompt,'central',respostaValidaV1832(c),{json:true,chave:'aurea',registro,prazo:PRAZO_PARECER_V1831,modelos,maxTokens:3000,limiteTexto:18000}).catch(()=>null);
 let res=null;if(g&&!g.error&&g.text){try{res=JSON.parse(g.text)?.resultado||null;}catch{}}
 if(!res)return json({error:'ia_nao_respondeu',motivo:motivoDasTentativasV1831(registro)},503);
 const p=parecerDaRespostaV1831(res,c.lente),leitura=String(p?.leitura||'').slice(0,2400);
 const out={ok:true,caso,r,marca:mk,lente:c.lente,modelo:String(g.model||'').slice(0,60),ms:Date.now()-ini,em:new Date().toISOString(),
  prova:Object.fromEntries(c.questoes.map(q=>[q.id,String(res.prova[q.id]).toLowerCase().trim()])),postura:p?.postura||'',leitura,sem_lastro:semLastroV1832(leitura,dados)};
 try{await db.prepare('INSERT OR IGNORE INTO aurea_prova_v1832 (k,ts,caso,modelo,resposta) VALUES (?,?,?,?,?)').bind(k,out.em,caso,out.modelo,JSON.stringify(out)).run();}catch{}
 return json(out);
}
