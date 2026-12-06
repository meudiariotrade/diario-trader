const test=require('node:test');
const assert=require('node:assert/strict');
const worker=()=>import('../cloudflare/diario-sync/index.mjs');
const uid='11111111-1111-4111-8111-111111111111';
const origin='https://meudiariotrade.github.io';
const token='a'.repeat(32);
const envBase={ALLOWED_ORIGIN:origin,SUPABASE_URL:'https://sample.supabase.co',SUPABASE_ANON_KEY:'public'};
const req=(method,payload)=>new Request('https://diario-sync.test/v1/diario',{method,
  headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
// D1 falso com o mesmo CHECK de schema.sql: length(payload) > 1 AND length(payload) <= 1400000
function fakeDB(){
  const st={row:null};
  return {st,prepare(sql){let a=[];return{bind(...p){a=p;return this},
    async first(){return st.row?{...st.row}:null},
    async run(){
      const payload=sql.startsWith('INSERT')?a[2]:a[0];
      if(!(payload.length>1&&payload.length<=1400000))throw new Error('D1_ERROR: CHECK constraint failed: length(payload) > 1 AND length(payload) <= 1400000');
      if(sql.startsWith('INSERT')){if(st.row)return{meta:{changes:0}};st.row={revision:1,source_mt:a[1],payload,updated_at:'x'};return{meta:{changes:1}}}
      st.row={...st.row,payload,source_mt:a[1],revision:st.row.revision+1};return{meta:{changes:1}};
    }}}};
}
function diarioGrande(){
  const trades=[];
  for(let i=0;i<9500;i++)trades.push({id:'t'+i,ativo:['WINZ26','WDOZ26','PETR4'][i%3],preco:120000+i,qtd:1+i%5,nota:'Entrada no pullback da média de 21 com confirmação de volume no candle '+i,dia:'2026-'+String(1+i%12).padStart(2,'0')+'-'+String(1+i%28).padStart(2,'0')});
  return {mt:Date.now(),trades,days:{},rules:[]};
}
test('v1338: diário acima de 1,4 milhão de caracteres grava comprimido e volta idêntico',async()=>{
  const {default:w,empacotarSnapshot,desempacotarSnapshot,MAX_TEXTO_D1}=await worker();
  const data=diarioGrande(),json=JSON.stringify(data);
  assert.ok(json.length>1400000&&new TextEncoder().encode(json).length<1950000,'cenário da falha real: '+json.length);
  const z=await empacotarSnapshot(json);
  assert.ok(z.startsWith('gz1:')&&z.length<=MAX_TEXTO_D1);
  assert.equal(await desempacotarSnapshot(z),json);
  assert.equal(await empacotarSnapshot('{"mt":1}'),'{"mt":1}','pequeno continua em texto puro');
  const DB=fakeDB(),env={...envBase,DB};
  const fetchOriginal=global.fetch;global.fetch=async()=>Response.json({id:uid});
  try{
    const put=await w.fetch(req('PUT',{expected_revision:null,data}),env);
    assert.equal(put.status,200,await put.clone().text());
    assert.equal((await put.json()).saved,true);
    assert.ok(DB.st.row.payload.startsWith('gz1:'));
    const get=await w.fetch(req('GET'),env);
    assert.deepEqual((await get.json()).data,data);
    // atualização seguinte (revision 1 → 2) também passa pelo CHECK
    data.mt+=1;
    const up=await w.fetch(req('PUT',{expected_revision:1,data}),env);
    assert.equal(up.status,200,await up.clone().text());
  }finally{global.fetch=fetchOriginal}
});
