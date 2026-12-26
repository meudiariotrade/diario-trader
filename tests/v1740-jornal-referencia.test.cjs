const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const a=fs.readFileSync('supabase/functions/analise/index.ts','utf8');
const ini=a.indexOf('async function jrPrepToken'),fim=a.indexOf('/** O calendário de balanços que o app já tem');
const js=stripTypeScriptTypes(a.slice(ini,fim),{mode:'transform'});
const prepK=a.slice(a.indexOf('async function jrPrep('),a.indexOf('async function jrPrep(')+200).match(/`(jornal:prep:\$\{E\.dia\}:\$\{E\.ed\}:v\d+)`/)[1];

test('v1740: a parte acha a referência gravada pelo preparo da edição',async()=>{
  const E={dia:'2026-12-21',ed:'manha'},token='1734775800000';
  const salvo={};
  const chaveGravada=new Function('E','return `'+prepK+'`')(E)+':'+token; // mesma chave que jrPrep grava
  salvo[chaveGravada]={dados:{pedido:'ok',prep_id:token}};
  const cacheGet=async(k)=>salvo[k]||null;
  const jrPrep=async()=>{throw new Error('não devia refazer o preparo');};
  const jrPrepToken=new Function('cacheGet','jrPrep',js+'\nreturn jrPrepToken;')(cacheGet,jrPrep);
  const P=await jrPrepToken(E,new Date(),token);
  assert.equal(P.prep_id,token);
  await assert.rejects(jrPrepToken(E,new Date(),'1734775899999'),/Referência da edição/);
});
