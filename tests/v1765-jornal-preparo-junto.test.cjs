const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const a=fs.readFileSync('supabase/functions/analise/index.ts','utf8');
const js=stripTypeScriptTypes(a.slice(a.indexOf('async function jrPrepToken'),a.indexOf('/** O calendário de balanços que o app já tem')),{mode:'transform'});
const montar=(salvo={})=>new Function('cacheGet','jrPrep',js+'\nreturn jrPrepToken;')(async(k)=>salvo[k]||null,async()=>{throw new Error('não devia refazer');});

test('v1765: sem cópia guardada, a parte usa o preparo que o agendador mandou',async()=>{
  const E={dia:'2026-12-27',ed:'fds'},token='1798400000000';
  const P=await montar()(E,new Date(),token,null,{pedido:'ok',prep_id:token});
  assert.equal(P.pedido,'ok');
});
test('v1765: preparo de outra edição não serve, e sem nada continua o aviso',async()=>{
  const E={dia:'2026-12-27',ed:'fds'},token='1798400000000';
  await assert.rejects(montar()(E,new Date(),token,null,{pedido:'x',prep_id:'1798400000001'}),/Referência da edição/);
  await assert.rejects(montar()(E,new Date(),token,null,null),/Referência da edição/);
});
test('v1765: só o agendador manda o preparo, e ele vai para as partes e para a junção',()=>{
  assert.match(a,/ultima: await ultima\(\), \.\.\.\(doCron \? \{ prep: P \} : \{\}\) \}\)/);
  assert.match(a,/jrPrepToken\(E, sp, b\.snapshot_id, b\.bal, doCron \? b\.prep : null\)/);
  assert.match(a,/jrPrepToken\(E, sp, b\.snapshot_id, null, doCron \? b\.prep : null\)/);
  const rc=fs.readFileSync('supabase/functions/rotina-cron/index.ts','utf8');
  const corpo=rc.slice(rc.indexOf('async function jornalAgendado'),rc.indexOf('// v1298: Jornal do Pregão (versão de mesa'));
  const pedidos=[];
  const fetch=async(u,init)=>{const b=JSON.parse(init.body);pedidos.push(b);return new Response(JSON.stringify(b.modo==='jornal'?{faltando:true,partes:['A'],snapshot_id:'1798400000000',prep:{pedido:'p',prep_id:'1798400000000'}}:b.modo==='jornal_parte'?{r:{ok:1}}:{manchete:{titulo:'t'}}),{status:200});};
  return new Function('fetch','log','db','SB','SRK','CRON','ANON',stripTypeScriptTypes(corpo,{mode:'transform'})+'\nreturn jornalAgendado;')(fetch,async()=>{},async()=>'','https://x','s','segredo-de-teste-cron','a')('2026-12-27').then((r)=>{
    assert.equal(r.ok,true);
    assert.equal(pedidos.find(p=>p.modo==='jornal_parte').prep.pedido,'p');
    assert.equal(pedidos.find(p=>p.modo==='jornal_junta').prep.pedido,'p');
  });
});
