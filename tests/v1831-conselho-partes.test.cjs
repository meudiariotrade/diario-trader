/* v1831 — Conselho em partes, Saúde da Áurea, chave própria, 5 empresas e login renovado.
 * Tudo com dados simulados (sem rede). */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const raiz=path.join(__dirname,'..'),ler=f=>fs.readFileSync(path.join(raiz,f),'utf8');
const imp=f=>import(path.join(raiz,f));
async function comFetch(f,fn){const antigo=globalThis.fetch;globalThis.fetch=f;try{return await fn();}finally{globalThis.fetch=antigo;}}
const TKS=['BMOB3','TOTS3','QUSW3','CTCA3','EMBJ3'];
const req=(b)=>new Request('https://x/v1/aurea-investigacao',{method:'POST',headers:{Origin:'https://meudiariotrade.github.io','Content-Type':'application/json',Authorization:'Bearer t'},body:JSON.stringify(b)});
const corpo={pergunta:'Conselho, analise as 5 finalistas',estagio:'equity_research',especialistas:['graham','munger','helmer','dalio'],finalistas:TKS.map(t=>({ticker:t,mercado:'BR',pl:13,roe:16}))};
const leitura='BMOB3 tem P/L de 13,16x e ROE de 16,6%; TOTS3 negocia a 30x com margem maior. CTCA3, QUSW3 e EMBJ3 têm dados parciais; na comparação, BMOB3 é a mais barata pelo P/L.';

/* IA de mentira: responde cada parte pelo contrato v1831; `falha` diz quais partes não respondem. */
function iaFalsa({falha=[],semSintese=false,prompts=[]}={}){
  return async(env,p,ed,val,o)=>{
    prompts.push({p,o});
    let res;
    if(p.includes('Monte só a Investigação estruturada'))res={investigacao_estruturada:{pergunta_central:'Quais das 5?',o_que_aconteceu:'As 5 de tecnologia têm ROE entre 10% e 20%.',conclusao_fundamentada:'TOTS3 tem a maior margem entre as 5, com P/L de 30x.'}};
    else if(p.includes('Os conselheiros já escreveram')){if(semSintese){o.registro?.push({provedor:'Gemini',modelo:'m',ms:1,resultado:'passou do tempo'});return {error:'Timeout'};}res={sintese_aurea:'Graham vê TOTS3 cara (P/L 30x) e BMOB3 barata (P/L 13x); Munger contesta o crescimento.',conclusao_evidencia:'parcialmente_sustentada'};}
    else{
      const id=(p.match(/com id "([a-z]+)"/)||[])[1];
      if(falha.includes(id)){o.registro?.push({provedor:'Gemini',modelo:'gemini-3.5-flash-lite',ms:3,resultado:'cota do Google acabou (aurea)'});return {error:'Limite'};}
      res={parecer:{id,foco:'Leitura',leitura,postura:'neutra',ativos:['BMOB3','PETR4']}};
    }
    if(val&&!val(res))return {error:'invalido'};
    return {text:JSON.stringify({resultado:res}),model:o.modelos[0]};
  };
}

test('v1831: a chave da Áurea vem do projeto próprio; robô com chave geral usa a antiga; cota acabada fica registrada',async()=>{
  const {generate}=await imp('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  const chaves=[];
  const f=async(url,o={})=>{if(/generativelanguage/.test(String(url))){chaves.push(o.headers['x-goog-api-key']);return new Response('{}',{status:429});}return new Response('{}',{status:503});};
  const env={GEMINI_API_KEY:'geral',GEMINI_API_KEY_AUREA:'aurea'};
  const registro=[];
  await comFetch(f,()=>generate(env,'p','central',null,{json:true,modelos:['gemini-3.5-flash-lite'],registro}));
  await comFetch(f,()=>generate(env,'p','central',null,{json:true,modelos:['gemini-3.5-flash-lite'],chave:'geral'}));
  await comFetch(f,()=>generate({GEMINI_API_KEY:'geral'},'p','central',null,{json:true,modelos:['gemini-3.5-flash-lite']}));
  assert.deepEqual(chaves,['aurea','geral','geral'],'sem a chave nova, segue a de sempre');
  assert.equal(registro[0].provedor,'Gemini');
  assert.match(registro[0].resultado,/cota do Google acabou \(aurea\)/);
  assert.ok(!JSON.stringify(registro).includes('"p"'),'o registro não guarda o pedido');
  assert.match(ler('cloudflare/diario-screeners/aula-geopolitica-v1806.mjs'),/chave: 'geral'/,'aula automática fica na chave geral');
});

test('v1831: cada conselheiro tem o próprio pedido, curto; um que falha não derruba os outros',async()=>{
  const mod=await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const prompts=[];
  const r=await mod.investigacaoAureaV1407(req(corpo),{},{auth:async()=>'u',skipGraham:true,generate:iaFalsa({falha:['dalio'],prompts})});
  const j=await r.json();
  assert.equal(j.fallback_deterministico,false);
  assert.deepEqual(j.resultado.pareceres.map(p=>p.id).sort(),['graham','helmer','munger']);
  assert.deepEqual(j.resultado.pareceres[0].ativos,['BMOB3'],'só empresa da rodada entra no placar');
  assert.equal(j.resultado.conselheiros_sem_resposta.length,1);
  assert.equal(j.resultado.conselheiros_sem_resposta[0].id,'dalio');
  assert.equal(j.resultado.conselheiros_sem_resposta[0].motivo,'a cota grátis do Google acabou');
  assert.match(j.resultado.sintese_aurea,/TOTS3 cara/);
  assert.match(j.resultado.investigacao_estruturada.conclusao_fundamentada,/maior margem/);
  assert.equal(j.diag.empresas,5);
  assert.equal(j.diag.partes.length,4);
  for(const {p} of prompts)assert.ok(p.length<20000,'pedido enxuto (antes cerca de 60 mil letras)');
  const pg=prompts.find(x=>x.p.includes('com id "graham"')).p;
  for(const t of TKS)assert.ok(pg.includes(t),'Graham recebe as 5 empresas: '+t);
  assert.ok(!prompts.some(x=>/EXEMPLOS DE PARECER BEM FEITO/.test(x.p)),'sem os 3 exemplos longos');
});

test('v1831: sem a síntese, os pareceres ficam e a Áurea diz que a síntese não saiu',async()=>{
  const mod=await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const r=await mod.investigacaoAureaV1407(req(corpo),{},{auth:async()=>'u',skipGraham:true,generate:iaFalsa({semSintese:true})});
  const j=await r.json();
  assert.equal(j.fallback_deterministico,false);
  assert.equal(j.resultado.pareceres.length,4);
  assert.equal(j.resultado.sintese_local,true);
  assert.match(j.resultado.sintese_aurea,/^A síntese da Áurea não saiu nesta rodada \(a IA passou do tempo\)\./);
});

test('v1831: refazer um conselheiro devolve só o parecer dele',async()=>{
  const mod=await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const prompts=[];
  const r=await mod.investigacaoAureaV1407(req({...corpo,somente:['dalio']}),{},{auth:async()=>'u',skipGraham:true,generate:iaFalsa({prompts})});
  const j=await r.json();
  assert.equal(j.parcial,true);
  assert.equal(prompts.length,1,'sem síntese nem Investigação de novo');
  assert.deepEqual(j.pareceres.map(p=>p.id),['dalio']);
});

test('v1831: resposta que só diz que não analisou não conta como parecer',async()=>{
  const {parecerValidoV1831}=await imp('cloudflare/diario-screeners/conselho-partes-v1831.mjs');
  const v=parecerValidoV1831('helmer',TKS);
  assert.equal(v({parecer:{id:'helmer',leitura:'Sem leitura qualitativa da IA nesta rodada, não é possível confirmar qual dos 7 Powers sustenta as margens observadas em BMOB3.'}}),false);
  assert.equal(v({parecer:{id:'helmer',leitura:'Efeito de rede e custo de troca seguram clientes, mas sem número nem empresa nenhuma citada nesta frase longa demais.'}}),false);
  assert.equal(v({parecer:{id:'helmer',leitura}}),true);
  assert.equal(v({pareceres:[{id:'helmer',leitura}]}),true,'aceita a lista se vier nesse formato');
});

test('v1831: as 5 finalistas carregam perfil e ficha (antes 3)',async()=>{
  const g=await imp('cloudflare/diario-screeners/graham-fundamentos-v1014.mjs');
  assert.equal(g.tickersGrahamV1014(TKS.join(' '),5).length,5);
  assert.equal(g.tickersGrahamV1014(TKS.join(' ')).length,3,'outras rotas seguem com 3');
  const ficha=TKS.map(t=>({ticker:t,mercado:'BR',indicadores:{preco_referencia:10,pl:12}}));
  assert.equal(g.normalizarFichaAppV1767(ficha,5).size,5);
  const mod=await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  let maxPedido=0;
  await mod.investigacaoAureaV1407(req(corpo),{},{auth:async()=>'u',carregarGraham:async(env,ctx,q,s,f,max)=>{maxPedido=max;return [];},generate:iaFalsa()});
  assert.equal(maxPedido,5);
  const cli=ler('src/shared/aurea-investigacao-v1407.js');
  assert.match(cli,/\.slice\(0, 5\); \/\* v1831: as 5 finalistas/);
});

test('v1831: cada rodada vai para o D1 sem pergunta nem resposta, e a Saúde resume os 7 dias',async()=>{
  const m=await imp('cloudflare/diario-screeners/conselho-partes-v1831.mjs');
  const linhas=[];
  const db={prepare:(sql)=>({bind:(...v)=>({run:async()=>{linhas.push({sql,v});},all:async()=>({results:linhas.filter(l=>/INSERT/.test(l.sql)).map(l=>Object.fromEntries(['ts','dia','rota','empresas','empresas_lidas','pedidos','ok','sintese','com_ia','ms','modelo','motivo','partes','tentativas'].map((k,i)=>[k,l.v[i]])))})}),run:async()=>{linhas.push({sql});}})};
  const mod=await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  await mod.investigacaoAureaV1407(req(corpo),{HISTORICO:db},{auth:async()=>'u',skipGraham:true,generate:iaFalsa({falha:['dalio']})});
  const ins=linhas.find(l=>/INSERT INTO aurea_rodadas_v1831/.test(l.sql));
  assert.ok(ins,'gravou a rodada');
  assert.ok(!JSON.stringify(ins.v).includes('analise as 5'),'pergunta não entra');
  assert.ok(!JSON.stringify(ins.v).includes('13,16x'),'resposta não entra');
  const s=await m.saudeAureaV1831(new Request('https://x/v1/aurea-saude',{headers:{Origin:'https://meudiariotrade.github.io'}}),{HISTORICO:db,GEMINI_API_KEY_AUREA:'k',AI:{}},{auth:async()=>'u'});
  const j=await s.json();
  assert.equal(j.total,1);assert.equal(j.pct_com_ia,100);assert.equal(j.pct_completas,0);
  assert.ok(j.motivos.some(x=>x.motivo==='a cota grátis do Google acabou'));
  assert.equal(j.chave_propria,true);assert.equal(j.reservas.cloudflare,true);assert.equal(j.reservas.mistral,false);
  const sem=await m.saudeAureaV1831(new Request('https://x/v1/aurea-saude'),{},{auth:async()=>null});
  assert.equal(sem.status,401);
  assert.match(ler('cloudflare/diario-screeners/index.mjs'),/\/v1\/aurea-saude'\)return saudeAureaV1831/);
  assert.match(ler('cloudflare/diario-screeners/wrangler.jsonc'),/"binding": "HISTORICO"/);
});

test('v1831: no app, o login é renovado antes da rodada e o prazo é de 100 s',()=>{
  const s=ler('src/shared/aurea-investigacao-v1407.js');
  const i=s.indexOf('async function solicitarDebateConselhoBaseV1831');
  const ini=s.slice(i,i+600);
  assert.ok(ini.indexOf("typeof tok === 'function') await tok()")>0&&ini.indexOf('tok()')<ini.indexOf('getToken()'),'tok() antes de ler o token');
  assert.match(s,/AbortSignal\.timeout\(100000\)/);
  assert.match(s,/if \(r\.ok && out\?\.ok && out\?\.parcial\) return out;/);
});

function fnsChat(){
  const s=ler('src/shared/aurea-investigacao-v1407.js');
  const pega=(nome)=>{const i=s.indexOf('function '+nome);return s.slice(i,s.indexOf('\n  }\n',i)+4);};
  return new Function(pega('seloConselhoTextoV1831')+'\n'+pega('montarRespostaDebateChat')+'\nreturn {selo:seloConselhoTextoV1831,chat:montarRespostaDebateChat};')();
}

test('v1831: no chat, a síntese abre, os pareceres vêm antes, quem faltou aparece e o selo fecha',()=>{
  const {chat}=fnsChat();
  const dossie={encontradas:TKS.map(t=>({ticker:t}))};
  const r=chat(dossie,{resultado:{sintese_aurea:'Graham vê TOTS3 cara.',pareceres:[{id:'graham',especialista:'Graham · Fundamentalista',leitura}],
    conselheiros_sem_resposta:[{id:'dalio',especialista:'Dalio · Geopolítica e dívida',motivo:'a cota grátis do Google acabou'}],
    investigacao_estruturada_local:true,investigacao_estruturada:{pergunta_central:'p',conclusao_fundamentada:'Frase de modelo'},
    diag_v1831:{ms:41000,empresas:5,empresas_lidas:5,partes:[{id:'graham',ok:true,modelo:'gemini-3.5-flash-lite'},{id:'dalio',ok:false}],sintese:{ok:true,modelo:'gemini-3.6-flash'}}}});
  assert.equal(r.resumo,'Graham vê TOTS3 cara.');
  assert.match(r.explicacao[1],/^Graham · Fundamentalista: BMOB3/);
  assert.match(r.explicacao[2],/^Dalio · Geopolítica e dívida não respondeu \(a cota grátis do Google acabou\)/);
  assert.ok(!JSON.stringify(r).includes('Frase de modelo'),'Investigação feita só por código não entra');
  assert.equal(r.explicacao.at(-1),'Analisado por IA · gemini-3.6-flash, gemini-3.5-flash-lite · 41 s · 1 de 2 conselheiros · 5 de 5 empresas com ficha completa.');
});

test('v1831: com a rodada nova falhando, a última análise com IA aparece com a data e o motivo',()=>{
  const {selo}=fnsChat();
  const l=selo({ultima_boa_v1831:{data:'2026-12-30T15:00:00Z',motivo_nova:'a cota grátis do Google acabou'}});
  assert.match(l[0],/^A rodada de agora não saiu \(a cota grátis do Google acabou\)\. Esta é a última análise com IA, de /);
  const s=ler('src/shared/aurea-investigacao-v1407.js');
  assert.match(s,/indexedDB\.open\(BANCO_ULTIMA_V1831/,'guardada no aparelho');
  assert.match(s,/data-inv-refazer-v1831/);
  assert.match(s,/data-inv-saude-v1831/);
});
