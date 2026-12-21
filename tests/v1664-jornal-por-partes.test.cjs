const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const rc=fs.readFileSync('supabase/functions/rotina-cron/index.ts','utf8');
const corpo=rc.slice(rc.indexOf('async function jornalAgendado'),rc.indexOf('// v1298: Jornal do Pregão (versão de mesa'));
function montar(respostas){
  const pedidos=[],logs=[];
  const fetch=async(url,init)=>{const b=JSON.parse(init.body);pedidos.push(b);return new Response(JSON.stringify(respostas(b)),{status:200});};
  const log=async(...a)=>{logs.push(a);};
  const js=stripTypeScriptTypes(corpo,{mode:'transform'});
  const fn=new Function('fetch','log','db','SB','SRK','CRON','ANON',js+'\nreturn jornalAgendado;')(fetch,log,async()=>'',"https://x.supabase.co",'srk','segredo-cron-de-teste','anon');
  return {fn,pedidos,logs};
}

test('v1664: Jornal programado pede uma parte por chamada e junta no fim',async()=>{
  const {fn,pedidos,logs}=montar((b)=>b.modo==='jornal'?{faltando:true,partes:['A','B1','B2','C','D'],snapshot_id:'1734700000000'}
    :b.modo==='jornal_parte'?(b.parte==='C'?{parte:'C',erro:'falhou'}:{parte:b.parte,ok:true,r:{p:b.parte}})
    :{manchete:{titulo:'ok'}});
  const out=await fn('2026-12-21');
  assert.equal(out.ok,true);
  assert.deepEqual(pedidos[0],{modo:'jornal',partes:true,force:false});
  assert.equal(pedidos.filter(p=>p.modo==='jornal_parte').length,5);
  const junta=pedidos.find(p=>p.modo==='jornal_junta');
  assert.deepEqual(Object.keys(junta.partes_prontas).sort(),['A','B1','B2','D']);
  assert.equal(junta.snapshot_id,'1734700000000');
  assert.match(logs[0][2],/edição pronta/);
});

test('v1664: edição já pronta não gera partes; sem nenhuma parte registra o motivo',async()=>{
  let m=montar(()=>({manchete:{titulo:'x'},cache:true}));
  assert.equal((await m.fn('2026-12-21')).ok,true);
  assert.equal(m.pedidos.length,1);
  m=montar((b)=>b.modo==='jornal'?{faltando:true,partes:['A'],snapshot_id:'1734700000000'}:{erro:'Motivo: teste'});
  assert.equal((await m.fn('2026-12-21')).ok,false);
  assert.ok(!m.pedidos.some(p=>p.modo==='jornal_junta'));
  assert.match(m.logs[0][2],/A: Motivo: teste/);
});

test('v1664: analise aceita as partes vindas do agendador e a agenda espera o Jornal', async()=>{
  const a=fs.readFileSync('supabase/functions/analise/index.ts','utf8');
  assert.match(a,/\['giro', 'jornal', 'jornal_parte', 'jornal_junta', 'plantao', 'carteira_auto'\]/);
  const ag=fs.readFileSync('cloudflare/diario-radar/agenda-v932.mjs','utf8');
  assert.match(ag,/TIMEOUT_JORNAL_V1647=290000/);
  assert.equal((ag.match(/AbortSignal\.timeout\(timeoutDe\(j\)\)/g)||[]).length,2);
});
