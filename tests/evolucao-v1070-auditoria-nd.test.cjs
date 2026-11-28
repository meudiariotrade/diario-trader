const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const SI=require('../src/analysis/screeners-inteligencia.js');

function read(p){return fs.readFileSync(p,'utf8');}

test('v1070: trimestres() calcula QoQ e YoY antes de fatiar os ultimos 5 trimestres (zero n/d artificial)',()=>{
 const src=read('supabase/functions/pesquisa/relatorio.ts').replace(/^import .*;\s*$/gm,'').replace(/export /g,'');
 const ctx={Math,Number,String,Date,JSON,Intl,Array,Object,Map,Set,Error};
 vm.createContext(ctx);
 vm.runInContext(stripTypeScriptTypes(src,{mode:'transform'}),ctx);
 const dates=['2024-03-31','2024-06-30','2024-09-30','2024-12-31','2025-03-31','2025-06-30','2025-09-30','2025-12-31','2026-03-31'];
 const f={trimestral:{
  totalRevenue:dates.map((d,i)=>({data:d,valor:100e9+i*5e9})),
  netIncome:dates.map((d,i)=>({data:d,valor:10e9+i*1e9}))
 }};
 const rows=ctx.trimestres(f);
 assert.equal(rows.length,5);
 for(const r of rows){
  assert.equal(typeof r.qoq,'number','QoQ deve ser numerico em todas as 5 linhas');
  assert.equal(typeof r.yoy,'number','YoY deve ser numerico em todas as 5 linhas');
 }
});

test('v1070: CVM 5 anos (cvm-historico.json) alimenta Bazin Dinamico real para blue chips B3 sem N/D',()=>{
 const cvm=JSON.parse(read('dados-publicos/cvm-historico.json'));
 for(const tk of ['PETR4','VALE3','ITUB4','WEGE3','BBAS3']){
  const cnpj=cvm.tickers[tk];
  assert.ok(cnpj,tk+' deve existir no cvm-historico.json');
  const anosObj=cvm.empresas[cnpj]?.a||{};
  const anos=Object.keys(anosObj).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).slice(-5);
  const hist=anos.map(ano=>({ano,dpa:anosObj[String(ano)].dvd/anosObj[String(ano)].acoes}));
  assert.ok(hist.length>=4,tk+' deve ter ao menos 4 anos de DPA oficial CVM');
  const val=SI.valuationBR({ticker:tk,preco_referencia:40,dividendos_anuais:hist});
  assert.ok(Number.isFinite(val.methods.bazinDinamico)&&val.methods.bazinDinamico>0,tk+' deve calcular Bazin Dinamico > 0');
  assert.ok(Number.isFinite(val.margins.bazinDinamico),tk+' deve calcular margem Bazin Dinamico');
 }
});

test('v1070: analises.js cruza snapshot local com cvm-historico.json e dados.ts mantem 12 trimestres + fallbacks contabeis',()=>{
 const an=read('src/analysis/analises.js');
 const dados=read('supabase/functions/pesquisa/dados.ts');
 assert.match(an,/dados-publicos\/cvm-historico\.json/);
 assert.match(an,/r\.dividendos_anuais=hist/);
 assert.match(dados,/\.slice\(-12\)/);
 assert.match(dados,/div12 > 0 && preco > 0 \? div12 \/ preco/);
 assert.match(dados,/plRaw && plRaw > 0 \? preco \/ plRaw/);
});
