const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const SI=require('../src/analysis/screeners-inteligencia.js');
const G=require('../src/analysis/livermore-graficos.js');

function read(p){return fs.readFileSync(p,'utf8');}

function loadRelatorio(){
 const src=read('supabase/functions/pesquisa/relatorio.ts').replace(/^import .*;\s*$/gm,'').replace(/export /g,'');
 const ctx={Math,Number,String,Date,JSON,Intl,Array,Object,Map,Set,Error};
 vm.createContext(ctx);
 vm.runInContext(stripTypeScriptTypes(src,{mode:'transform'}),ctx);
 return ctx;
}

test('v1071 Etapa 1: BBAS3 (split 2:1 em 2024) normalizado por acoesAtual evita inflar Bazin Dinamico',()=>{
 const cvm=JSON.parse(read('dados-publicos/cvm-historico.json'));
 const cnpj=cvm.tickers.BBAS3;
 const anosObj=cvm.empresas[cnpj].a;
 const anos=Object.keys(anosObj).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).slice(-5);
 const acoesAtual=Number(anosObj[String(anos.at(-1))].acoes);
 const histSemAjuste=anos.map(ano=>({ano,dpa:anosObj[String(ano)].dvd/anosObj[String(ano)].acoes}));
 const histAjustado=anos.map(ano=>({ano,dpa:anosObj[String(ano)].dvd/acoesAtual}));
 const vSem=SI.valuationBR({ticker:'BBAS3',preco_referencia:25,dividendos_anuais:histSemAjuste});
 const vCom=SI.valuationBR({ticker:'BBAS3',preco_referencia:25,dividendos_anuais:histAjustado});
 assert.ok(vCom.methods.bazinDinamico>0,'Bazin Dinamico ajustado deve ser positivo');
 assert.ok(vCom.methods.bazinDinamico<vSem.methods.bazinDinamico,'Normalizacao por acoesAtual deve eliminar distorcao pre-split');
 assert.match(read('src/analysis/analises.js'),/const acoesAtual=Number\(anosObj\[String\(anos\.at\(-1\)\)\]\?\.acoes\)/);
});

test('v1071 Etapa 1 + 3: Ciclicas usam mediana de FCL, DCF gera 3 cenarios e bancos bloqueiam DCF/EV-EBITDA',()=>{
 const R=loadRelatorio();
 // 1. Cíclica (PETR4) com 1 ano de pico (200bi) mas mediana de 90bi
 const petr={
  ticker:'PETR4',mercado:'B3',moeda:'BRL',moeda_balanco:'BRL',etf:false,preco:42,setor:'Energy',industria:'Oil & Gas Integrated',
  lpa:8.5,vpa:32,dividendos_12m:4.2,acoes:12.89e9,fcl:200e9,fco:180e9,divida_total:280e9,caixa:70e9,
  anual:{freeCashFlow:[{data:'2022-12-31',valor:140e9},{data:'2023-12-31',valor:90e9},{data:'2024-12-31',valor:85e9},{data:'2025-12-31',valor:95e9}]}
 };
 const vPetr=R.valuation(petr,null);
 assert.equal(vPetr.ciclico,true);
 assert.equal(vPetr.dcf.ciclico,true,'Ciclica deve usar mediana historica de FCL');
 assert.ok(vPetr.dcf.fcl<120e9,'Mediana deve evitar pico de 200bi');
 assert.ok(vPetr.dcf.faixa.conservador<vPetr.dcf.faixa.base&&vPetr.dcf.faixa.base<vPetr.dcf.faixa.otimista,'Faixa 3 cenarios deve ser crescente');
 // 2. Banco (ITUB4) bloqueia DCF e EV/EBITDA
 const itub={ticker:'ITUB4',mercado:'B3',moeda:'BRL',etf:false,preco:42,setor:'Financial Services',industria:'Banks - Regional',lpa:4.1,vpa:20,dividendos_12m:2.8,acoes:9.8e9,fcl:50e9};
 const vItub=R.valuation(itub,null);
 assert.equal(vItub.financeiro,true);
 assert.equal(vItub.dcf,null);
 // 3. ETF (BOVA11) não inventa valuation
 assert.equal(R.valuation({ticker:'BOVA11',mercado:'B3',moeda:'BRL',etf:true,preco:130},null),null);
 // 4. Anti-value trap: baixa conversão de caixa + alta alavancagem + moeda divergente
 const trap=R.qualidadeLucro({lpa:5,acoes:1e9,fco:2e9,divida_total:12e9,caixa:1e9,moeda:'BRL',moeda_balanco:'USD'});
 assert.ok(trap.conversaoCaixa<0.7);
 assert.ok(trap.divLiqFco>3.5);
 assert.equal(trap.alertas.length,3,'Deve disparar os 3 alertas de qualidade');
});

test('v1071 Etapa 4: Livermore detecta salto nao ajustado (split), calcula RVOL e inclinacao semanal',()=>{
 const start=Date.UTC(2025,0,2);
 const bars=[];
 for(let i=0;i<240;i++){
  const splitFactor=i>=200?0.5:1;
  const base=(60+Math.sin(i/8)*3+i*0.04)*splitFactor;
  bars.push({t:start+i*86400000,o:base-0.3,h:base+0.8,l:base-0.8,c:base,v:i===239?2500000:1000000});
 }
 const bundle=G.renderAll({ticker:'TEST4',candles:bars,tf:'1d',theme:'dark'});
 assert.ok(bundle.synthesis.splitAlert,'Deve detectar salto abrupto de -50% sem volume proporcional');
 assert.match(bundle.synthesis.fechamento,/variação abrupta/);
 assert.match(bundle.charts[1].reading,/Alerta de série/);
 assert.ok(bundle.synthesis.rvol>=2,'RVOL deve refletir volume de 2.5x');
 assert.match(bundle.charts[0].reading,/volume relativo/i);
 assert.match(bundle.charts[0].reading,/\((subindo|caindo|lateral)\)/);
});

test('v1071 Etapa 5: Bateria de auditoria CVM cobre blue chips B3 sem N/D no Bazin Dinamico ajustado',()=>{
 const cvm=JSON.parse(read('dados-publicos/cvm-historico.json'));
 for(const tk of ['PETR4','VALE3','ITUB4','BBAS3','WEGE3','SUZB3','ABEV3']){
  const cnpj=cvm.tickers[tk];
  assert.ok(cnpj,tk+' presente no cvm-historico.json');
  const anosObj=cvm.empresas[cnpj].a;
  const anos=Object.keys(anosObj).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).slice(-5);
  const acoesAtual=Number(anosObj[String(anos.at(-1))].acoes);
  const hist=anos.map(ano=>({ano,dpa:anosObj[String(ano)].dvd/acoesAtual}));
  const val=SI.valuationBR({ticker:tk,preco_referencia:30,dividendos_anuais:hist});
  assert.ok(Number.isFinite(val.methods.bazinDinamico)&&val.methods.bazinDinamico>0,tk+' Bazin Dinamico valido');
 }
});

test('v1073: rodape m623-src limpo sem provedores e CVM conectada direto no Worker de Pesquisa Cloudflare',()=>{
 const diag=read('src/domains/core/13-diagnostico-e-relatorios.js');
 const line=diag.split('\n').find(l=>l.includes('class="m623-src"'))||'';
 assert.ok(line.length>0,'Linha m623-src deve existir');
 assert.ok(!/TradingView|Profit|Finnhub|Binance/i.test(line),'m623-src nao deve citar nomes de provedores');
 const dados=read('supabase/functions/pesquisa/dados.ts');
 assert.match(dados,/async function cvmHistoricoB3/);
 assert.match(dados,/cvm-historico\.json/);
 assert.match(dados,/cvm_divergencia/);
 const R=loadRelatorio();
 const ql=R.qualidadeLucro({cvm_divergencia:'Lucro diverge 40% da CVM'});
 assert.ok(ql.alertas.some(a=>a.includes('Lucro diverge 40% da CVM')));
});

test('v1074: card Inicio sem nomes de provedores e Por que importa detalhado por tema nas noticias',()=>{
 const e1=read('src/intelligence/etapa1.js');
 assert.ok(!/fontesPulso/.test(e1),'Card Inicio nao deve listar fontes/provedores');
 assert.ok(!/hipótese sem causalidade demonstrada/.test(e1),'Por que importa nao deve usar frase robotica generica');
 assert.match(e1,/Altera a precificação da curva de juros/);
 assert.match(e1,/Mexe no custo de importação/);
 assert.match(e1,/Sinaliza apetite a risco e direção do fluxo de capital internacional/);
});
