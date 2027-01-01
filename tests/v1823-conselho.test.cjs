/* v1823 — Conselho da Áurea (Investigação): a resposta grande da IA cabe no limite e no tempo; sem IA, uma linha diz que falhou.
 * Tudo com dados simulados (sem rede). */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const raiz=path.join(__dirname,'..'),ler=f=>fs.readFileSync(path.join(raiz,f),'utf8');
const imp=f=>import(path.join(raiz,f));
async function comFetch(f,fn){const antigo=globalThis.fetch;globalThis.fetch=f;try{return await fn();}finally{globalThis.fetch=antigo;}}
const grande={resultado:{sintese_aurea:'Síntese '+'x'.repeat(30),pareceres:Array.from({length:8},(_,i)=>({id:'graham',foco:'f'+i,leitura:'Leitura detalhada '.repeat(120)}))}};

test('v1823: generate aceita JSON grande e manda o teto de saída pedido; sem opção, o padrão segue igual',async()=>{
  const {generate}=await imp('cloudflare/diario-screeners/aurea-resumao-v904.mjs');
  const corpos=[];
  const f=async(url,o={})=>{if(!/generativelanguage/.test(String(url)))return new Response('{}',{status:503});corpos.push(JSON.parse(o.body));return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(grande)}]}}]});};
  assert.ok(JSON.stringify(grande).length>10000);
  const env={GEMINI_API_KEY:'k'};
  const padrao=await comFetch(f,()=>generate(env,'p','central',null,{json:true}));
  assert.ok(!padrao.text,'o padrão continua recusando mais de 10 mil caracteres');
  assert.equal(corpos[0].generationConfig.maxOutputTokens,2400);
  corpos.length=0;
  const ok=await comFetch(f,()=>generate(env,'p','central',null,{json:true,maxTokens:9000,limiteTexto:48000}));
  assert.ok(ok.text&&JSON.parse(ok.text).resultado.pareceres.length===8);
  assert.equal(corpos[0].generationConfig.maxOutputTokens,9000);
});

test('v1823→v1831: a Investigação vai em partes, cada uma com prazo, modelos e teto próprios, e o modo sem IA devolve o motivo',async()=>{
  const mod=await imp('cloudflare/diario-screeners/aurea-investigacao-v1407.mjs');
  const req=()=>new Request('https://x/v1/aurea-investigacao',{method:'POST',headers:{Origin:'https://meudiariotrade.github.io','Content-Type':'application/json',Authorization:'Bearer t'},
    body:JSON.stringify({pergunta:'Conselho, analise as 5 finalistas',estagio:'equity_research',finalistas:['BMOB3','TOTS3','QUSW3','CTCA3','EMBJ3'].map(t=>({ticker:t,mercado:'BR',pl:13,roe:16}))})});
  const opcoes=[];
  const r=await mod.investigacaoAureaV1407(req(),{},{auth:async()=>'u',generate:async(env,p,ed,val,o)=>{opcoes.push(o);return {error:'Timeout do provedor de IA (gemini-3.5-flash-lite)'};}});
  const j=await r.json();
  assert.ok(opcoes.length>=3,'um pedido por conselheiro e um da Investigação');
  for(const o of opcoes){
    assert.equal(o.json,true);assert.equal(o.chave,'aurea');
    assert.ok(o.maxTokens>=2000&&o.maxTokens<=6000,'resposta curta, que cabe');
    assert.ok(o.prazo.total+32000<=90000,'parte + síntese cabem nos 100 s do app');
  }
  assert.equal(new Set(opcoes.map(o=>o.modelos[0])).size>1,true,'conselheiros começam por modelos diferentes');
  assert.equal(j.fallback_deterministico,true);
  assert.match(j.motivo,/Timeout/);
  assert.equal(j.resultado.fallback_deterministico,true);
  assert.match(j.resultado.motivo_falha,/Timeout/);
});

test('v1823: no chat, o Conselho sem IA vira uma linha com o motivo e os números, sem repetir o parágrafo',()=>{
  const s=ler('src/shared/aurea-investigacao-v1407.js');
  const i=s.indexOf('function montarRespostaDebateChat');
  const corpo=s.slice(i,s.indexOf('\n  }\n',i)+4);
  const fn=new Function('return ('+corpo.replace(/^function montarRespostaDebateChat/,'function')+')')();
  const dossie={encontradas:['BMOB3','TOTS3'].map(t=>({ticker:t}))};
  const out={fallback_deterministico:true,motivo:'Timeout do provedor de IA.',resultado:{sintese_aurea:'Investigação preservada em modo determinístico (IA temporariamente indisponível).',fallback_deterministico:true,
    comparativo_dimensoes:[{ticker:'BMOB3',qualidade_financeira:'ROE 16.6% · Margem Líq. 8.2%',preco_acao:'P/L 13.2x · P/VP n/d'}],
    investigacao_estruturada:{pergunta_central:'p',o_que_aconteceu:'Investigação preservada',conclusao_fundamentada:'Investigação preservada'}}};
  const r=fn(dossie,out);
  assert.match(r.resumo,/^O Conselho não conseguiu analisar agora \(Timeout do provedor de IA\)\./);
  assert.deepEqual(r.explicacao,['BMOB3: ROE 16.6% · Margem Líq. 8.2% · P/L 13.2x · P/VP n/d']);
  assert.ok(!JSON.stringify(r).includes('modo determinístico'));
  assert.equal(r.o_que_observar.length,0);
});

test('v1823: no Research, o Conselho sem IA mostra uma linha e não os pareceres repetidos',()=>{
  const s=ler('src/shared/aurea-investigacao-v1407.js');
  assert.match(s,/if \(deb && deb\.fallback_deterministico\)[\s\S]{0,400}O Conselho não conseguiu analisar agora/);
});
