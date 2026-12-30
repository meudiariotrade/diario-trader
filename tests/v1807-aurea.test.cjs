/* v1806 — Áurea: chat com prazo do próprio cliente, pergunta que falha fica no histórico, Briefing 30s preso à agenda,
 * às taxas e às regras de risco do app. Tudo com dados simulados (sem rede). */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const raiz=path.join(__dirname,'..'),ler=f=>fs.readFileSync(path.join(raiz,f),'utf8');
const imp=f=>import(path.join(raiz,f));

/* ---------- 1. Prazo da IA no Worker ---------- */
const respostaEco={resultado:{titulo:'t',resposta_direta:'d',resumo:'r',explicacao:['e'],fatos:[],impactos:[],cenarios:[],o_que_observar:[],visoes:[],glossario:[],confianca:'média'}};
function geminiLento(ms,urls,corpos){
  return async (url,o={})=>{
    urls&&urls.push(String(url));corpos&&corpos.push(o.body?JSON.parse(o.body):null);
    if(!/generativelanguage/.test(String(url)))return new Response('{}',{status:503});
    await new Promise((ok,erro)=>{const t=setTimeout(ok,ms);o.signal?.addEventListener('abort',()=>{clearTimeout(t);const e=new Error('timeout');e.name='TimeoutError';erro(e);},{once:true});});
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(respostaEco)}]}}]});
  };
}
async function comFetch(f,fn){const antigo=globalThis.fetch;globalThis.fetch=f;try{return await fn();}finally{globalThis.fetch=antigo;}}

test('v1806: generate respeita o prazo por chamada que o cliente passa (resposta lenta só passa com prazo maior)',async()=>{
  const {generate}=await imp('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  const env={GEMINI_API_KEY:'k'};
  const curto=await comFetch(geminiLento(700),()=>generate(env,'p','economista',null,{json:true,prazo:{total:1200,gemini:1000,chamada:300,reserva:100}}));
  assert.ok(curto.error,'com 300 ms por chamada a resposta de 700 ms não chega');
  const t0=Date.now();
  const longo=await comFetch(geminiLento(700),()=>generate(env,'p','economista',null,{json:true,prazo:{total:9000,gemini:8000,chamada:2000,reserva:100}}));
  assert.ok(longo.text,'com 2 s por chamada a mesma resposta chega');assert.ok(Date.now()-t0<3000);
});
test('v1806: com orçamento próprio, a lista de modelos do cliente manda (Flash-Lite primeiro); sem ela, a ordem antiga continua',async()=>{
  const {generate}=await imp('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  const env={GEMINI_API_KEY:'k'};
  const u1=[];await comFetch(geminiLento(1,u1),()=>generate(env,'p','economista',null,{json:true,prazo:{total:9000,gemini:8000,chamada:2000},modelos:['gemini-3.5-flash-lite','gemini-3.6-flash']}));
  assert.match(u1[0],/gemini-3\.5-flash-lite:generateContent/);
  const u2=[];await comFetch(geminiLento(1,u2),()=>generate(env,'p','economista',null,{json:true}));
  assert.match(u2[0],/gemini-3\.6-flash:generateContent/,'os clientes de 34 s não mudam');
});
test('v1806: o economista pede prazo de chat (22 s por modelo, total abaixo de 100 s) e o modelo mais rápido primeiro',async()=>{
  const {economistaV1532,PRAZO_IA_V1806,MODELOS_IA_V1806}=await imp('cloudflare/diario-screeners/economista-v1532.mjs');
  assert.ok(PRAZO_IA_V1806.chamada>=20000&&PRAZO_IA_V1806.total<=80000&&PRAZO_IA_V1806.gemini<PRAZO_IA_V1806.total);
  assert.equal(MODELOS_IA_V1806[0],'gemini-3.5-flash-lite');
  let opts=null;
  const req=new Request('https://x/v1/ia-economista',{method:'POST',headers:{Origin:'https://meudiariotrade.github.io','Content-Type':'application/json',Authorization:'Bearer t'},body:JSON.stringify({modo:'economista',texto:'O que da agenda econômica ainda pode mexer no pregão?'})});
  const env={SCREENER_CACHE:{get:async()=>null,put:async()=>{}}};
  const r=await economistaV1532(req,env,{autenticar:async()=>'u1',fetch:async()=>new Response('[]'),carregarFundamentos:false,carregarMacroCentral:false,
    generate:async(e,p,ed,val,o)=>{opts=o;return {text:JSON.stringify(respostaEco),model:'m'};}});
  assert.equal(r.status,200);
  assert.equal(opts.prazo,PRAZO_IA_V1806);assert.equal(opts.modelos,MODELOS_IA_V1806);
});
test('v1806: anxCall do chat espera mais que o orçamento do Worker (170 s > 75 s + montagem)',()=>{
  const c=ler('src/domains/core/04-analises-e-estudos.js');
  assert.match(c,/setTimeout\(\(\) => a\.abort\(\), 17e4\)/);
});
test('v1806: regra da agenda entra no sistema do Gemini quando o pedido traz o bloco do app',async()=>{
  const {generate,REGRA_AGENDA_V1806}=await imp('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  const corpos=[];
  await comFetch(async(url,o)=>{corpos.push(JSON.parse(o.body));return Response.json({candidates:[{content:{parts:[{text:'1) Viés: '+'x'.repeat(80)}]}}]});},
    ()=>generate({GEMINI_API_KEY:'k'},'p','schwartz',null,{regraExtra:REGRA_AGENDA_V1806}));
  assert.ok(corpos[0].systemInstruction.parts[0].text.endsWith(REGRA_AGENDA_V1806));
  assert.match(ler('cloudflare/diario-screeners/aurea-resumao-v904.mjs'),/prompt\.includes\(MARCA_AGENDA_V1806\)\?\{regraExtra:REGRA_AGENDA_V1806\}/);
});

/* ---------- 1b. Pergunta que falha não some ---------- */
test('v1806: pergunta sem resposta fica no histórico (marcada) e não vira contexto da IA',()=>{
  const core=ler('src/domains/core/07-conta-e-integracoes.js');
  const ini=core.indexOf('function aureaFiltrarHistV1534'),fim=core.indexOf('/* v1534: Nunca corta a pergunta');
  const ctx={};vm.runInNewContext(core.slice(ini,fim)+';this.f=aureaFiltrarHistV1534;',ctx);
  const l=[{q:'a',falhou:1,tickers:[]},{q:'b',tickers:[]}];
  assert.deepEqual(ctx.f(l,[],{}).map(x=>x.q),['b']);
  assert.match(core,/ECO\.l\.push\(\{id:Date\.now\(\)\.toString\(36\),q,em:new Date\(\)\.toISOString\(\),r:\{titulo:"Sem resposta",resumo:ECO\.err\},por:rota\.id,falhou:1/);
  assert.match(core,/ECO\.l=ECO\.l\.filter\(m=>!\(m\.falhou&&m\.q===q\)\); \/\/ v1806: respondida/);
  const ei=core.indexOf('function ecoResp(e) {'),ef=core.indexOf('const t = e.r || {}',ei);
  const c2={esc:s=>String(s)};vm.runInNewContext(core.slice(ei,ef)+'return "";}\nthis.f=ecoResp;',c2);
  const h=c2.f({id:'x',q:'Minha pergunta',em:'2026-12-30T15:10:00Z',falhou:1,r:{resumo:'A IA está indisponível agora.'}});
  assert.match(h,/Minha pergunta/);assert.match(h,/Sem resposta:<\/b> A IA está indisponível agora\./);
  const lay=ler('src/domains/layers/01-navegacao-e-fluxos.js');
  assert.match(lay,/if \(M\.falhou\) return `<article class="wf-chat-message wf-chat-falhou" data-aurea-message=/);
  assert.match(ler('src/shared/ui-aurea.js'),/encerrarEtapas\(p, a\.hasAttribute\('data-aurea-falhou'\) \? 'sem resposta' : ''\)/);
});

/* ---------- 2. Briefing 30s ---------- */
function briefing(w){
  const src=ler('src/intelligence/etapa1.js');
  const ini=src.indexOf('/* v1806-briefing:ini'),fim=src.indexOf('/* v1806-briefing:fim */');
  assert.ok(ini>0&&fim>ini);
  vm.runInNewContext('(function(w){'+src.slice(ini,fim)+'})(this.w);',{w});
  return w.DiarioBriefingV1806;
}
const AGORA=Date.parse('2026-12-30T15:10:00Z'); // 12h10 em Brasília
const EVENTOS=[ // a agenda real de 30/12/2026 (rota /v1/agenda do diario-noticias)
  {em:'2026-12-30T11:30:00Z',p:'BR',t:'Dívida líquida/bruta',imp:1},
  {em:'2026-12-30T14:45:00Z',p:'US',t:'Chicago PMI',imp:1,atual:'48,1',ant:'47,2'},
  {em:'2026-12-30T15:30:00Z',p:'US',t:'Estoques de petróleo EIA',imp:1},
  {em:'2026-12-30T17:30:00Z',p:'BR',t:'CAGED',imp:1,proj:'20K'},
  {em:'2026-12-31T01:30:00Z',p:'CN',t:'PMI industrial',imp:1},
  {em:'2026-12-29T13:00:00Z',p:'US',t:'Evento de ontem',imp:1},
  {em:'2027-01-02T13:00:00Z',p:'US',t:'Evento de sexta',imp:1}
];
const REGRAS=[{cat:0,t:'Só entro com setup do meu sistema'},{cat:1,t:'Risco máximo de 1% do capital por trade'},{cat:1,t:'Saio quando o stop é atingido'}];
const W=()=>({DiarioDados:{macro:{selic:()=>({v:13.75,data:'2026-12-29'}),ipca12:()=>({v:4.82,data:'2026-11-01'})}}});

test('v1806: o bloco do Briefing leva a agenda real de hoje e amanhã (Brasília), as taxas do registro e as regras do usuário',()=>{
  const B=briefing(W());
  const bl=B.bloco({eventos:EVENTOS,regras:REGRAS,limite:300,agora:AGORA});
  assert.ok(bl.startsWith(B.MARCA));
  for(const s of ['hoje 08:30 BR Dívida líquida/bruta','hoje 11:45 US Chicago PMI (saiu: 48,1; ant. 47,2) [já passou]','hoje 12:30 US Estoques de petróleo EIA','hoje 14:30 BR CAGED (proj. 20K)','hoje 22:30 CN PMI industrial'])assert.ok(bl.includes(s),s);
  assert.ok(!bl.includes('ontem')&&!bl.includes('sexta'));
  assert.match(bl,/Selic meta 13,75% ao ano \(Banco Central em 29\/12\/2026\)/);
  assert.match(bl,/IPCA acumulado em 12 meses 4,82% \(IBGE, dado de 11\/2026\)/);
  assert.match(bl,/• Risco máximo de 1% do capital por trade/);assert.match(bl,/• Limite de perda de hoje: R\$ 300,00/);
  assert.ok(!bl.includes('Só entro com setup'),'só regras de risco');
});
test('v1806: sem regra cadastrada, o bloco proíbe inventar percentual',()=>{
  const bl=briefing(W()).bloco({eventos:[],regras:[],agora:AGORA});
  assert.match(bl,/nenhum evento do Brasil ou dos EUA/);assert.match(bl,/nenhuma regra de risco cadastrada/);assert.match(bl,/não cite percentual/);
});
test('v1806: conferir tira a agenda inventada e a regra de risco inventada da resposta (caso de 30/12)',()=>{
  const B=briefing(W());
  const prompt='Faça meu Briefing 30s…\n'+B.bloco({eventos:EVENTOS,regras:REGRAS,agora:AGORA})+'Termômetro WIN +0.35%.';
  const ia=['1) Viés macro e abertura: WIN de lado, dólar firme. Selic 13,75% segura o real.',
    '2) Gatilhos/agenda crítica de hoje – 10:00 h: Fed Minutes; 11:30 h: US CPI (1 m); 14:00 h: OPEC+ reunião; 15:00 h: Banco Central do Brasil (Política Monetária); 16:30 h: relatórios de earnings de grandes techs',
    '3) Regra de disciplina: Stop de 0,5% do capital por trade; limite de 2% de risco total. Respeite o plano.',
    'IPCA 12m 5,21% pesa nos juros.'].join('\n\n');
  const out=B.conferir(ia,prompt);
  for(const proibido of ['Fed Minutes','CPI','OPEC','Política Monetária','earnings','0,5%','2% de risco','5,21%'])assert.ok(!out.includes(proibido),proibido+' saiu');
  assert.match(out,/2\) Gatilhos\/agenda crítica de hoje – agenda do app \(horário de Brasília\): hoje 08:30 BR Dívida líquida\/bruta; hoje 11:45 US Chicago PMI/);
  assert.match(out,/hoje 14:30 BR CAGED \(proj\. 20K\)/);
  assert.match(out,/3\) Regra de disciplina: Respeite o plano\./);
  assert.match(out,/Conferido pelo app — suas regras de risco no app: Risco máximo de 1% do capital por trade/);
  assert.match(out,/Selic 13,75% segura o real/,'número que veio do app fica');
});
test('v1806: resposta que só usa a agenda e as regras do app passa sem mudança; outro pedido nunca é mexido',()=>{
  const B=briefing(W());
  const prompt='x\n'+B.bloco({eventos:EVENTOS,regras:REGRAS,agora:AGORA});
  const boa='1) Viés: abertura às 9h com WIN estável.\n\n2) Agenda: 14:30 CAGED (proj. 20K); 12:30 EIA.\n\n3) Regra: risco máximo de 1% do capital por trade.';
  assert.equal(B.conferir(boa,prompt),boa);
  const fora='2) Agenda: 11:30 CPI.';assert.equal(B.conferir(fora,'pedido sem bloco'),fora);
});
test('v1806: o Briefing 30s do Início monta o bloco e o diálogo confere a resposta; taxas do contexto pessoal vêm do registro',()=>{
  const lay=ler('src/domains/layers/03-apresentacao.js');
  assert.match(lay,/window\.DiarioBriefingV1806\?\.bloco\?\.\(\{ eventos: H, regras: S\.rules, limite: i \}\)/);
  assert.match(lay,/3\. Regra de disciplina para meu estado atual, só com MINHAS REGRAS DE RISCO abaixo/);
  const e1=ler('src/intelligence/etapa1.js');
  assert.match(e1,/promptEnviar===promptBase&&w\.DiarioBriefingV1806\?w\.DiarioBriefingV1806\.conferir\(data\.text,promptEnviar\)/);
  assert.match(e1,/M\?\.ipca12\?\.\(\)\?\.v \?\? mf\?\.brasil\?\.ipca_12m\?\.valor/);
});
