const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const src=fs.readFileSync('supabase/functions/_shared/ai-router.ts','utf8');
const carregar=(tag)=>import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src,{mode:'transform'})+'\n// '+tag).toString('base64'));
const env=k=>({IA_DESLIGAR:'gemini,groq,openrouter,cerebras,mistral,huggingface,deepseek,pollinations'}[k]);
const fetcher=async()=>new Response('{}',{status:500});
function aiLento(ms,pedidos){return {run:(modelo,corpo)=>{pedidos.push({modelo,max:corpo.max_tokens});return new Promise(r=>setTimeout(()=>r({response:'{"ok":true}'}),ms));}};}

test('v1645: Jornal dá ao Workers AI tokens e tempo além dos 18 s padrão', {timeout:40000}, async()=>{
  const api=await carregar('longo');
  const pedidos=[]; globalThis.__CF_AI_V1410=aiLento(19000,pedidos);
  const out=await api.gerarTexto('Jornal','Dados',{env,fetcher,json:true,cfMaxTokens:6000,porTentativaMs:12000,ate:Date.now()+30000});
  assert.equal(out.provedor,'Cloudflare Workers AI');
  assert.equal(pedidos[0].max,6000);
});

test('v1645: outras abas seguem com 2400 tokens e corte em 18 s', {timeout:40000}, async()=>{
  const api=await carregar('curto');
  const pedidos=[]; globalThis.__CF_AI_V1410=aiLento(19000,pedidos);
  await assert.rejects(api.gerarTexto('Tela','Dados',{env,fetcher,json:true,ate:Date.now()+21000}),/Nenhum provedor de IA respondeu/);
  assert.equal(pedidos[0].max,2400);
  globalThis.__CF_AI_V1410=null;
});

test('v1645: Jornal pede Cloudflare logo depois do Groq e o motivo não culpa o Google quando a reserva falha', ()=>{
  const a=fs.readFileSync('supabase/functions/analise/index.ts','utf8');
  assert.match(a,/preferir:\['groq','cloudflare'\], excluir:\['gemini'\]/);
  assert.match(a,/temp: 0\.55, cfMaxTokens: 6000 \}/);
  const corpo=a.slice(a.indexOf('function jrMotivo'),a.indexOf('async function modelosReserva'));
  const jrMotivo=new Function('return '+stripTypeScriptTypes(corpo,{mode:'transform'}).replace(/^function jrMotivo/,'function'))();
  assert.match(jrMotivo('Os modelos Gemini estão temporariamente sem capacidade · Roteador: Nenhum provedor de IA respondeu. Cloudflare Workers AI x: HTTP 503 — timeout'),/IAs reserva/);
  assert.match(jrMotivo('Nenhum provedor de IA respondeu. Cloudflare Workers AI x: HTTP 503 — timeout'),/IAs reserva/);
  assert.match(jrMotivo('Gemini 503: UNAVAILABLE'),/Google está sobrecarregada/);
});
