'use strict';
/* v1528 — PDFs de análise (Graham, Dossiê 18, Histórico 10 anos, Técnico Top 10 e Livermore) no kit visual único. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {withApp}=require('./helpers/app.cjs');
const R=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('v1528: os quatro geradores usam DiarioPDFKit e mantêm o desenho antigo como fallback',()=>{
 for(const [file,min] of [['src/analysis/pesquisa-pdf.js',3],['src/analysis/historico-pdf.js',1],['src/analysis/tecnico-pdf.js',2]]){
  const src=R(file);
  assert.ok((src.match(/DiarioPDFKit\?\.criar/g)||[]).length>=min,file+' deve criar o kit em '+min+' ponto(s)');
  assert.match(src,/K\.rodapes\(/,file+' deve numerar o rodapé pelo kit');
  assert.match(src,/K\.tabela\(/,file+' deve usar tabelas reais');
 }
 assert.match(R('src/analysis/pesquisa-pdf.js'),/DIÁRIO DE TRADER'/,'fallback antigo preservado');
 assert.match(R('src/analysis/tecnico-pdf.js'),/function newPage/,'fallback antigo preservado');
 assert.match(R('src/analysis/historico-pdf.js'),/const nova=\(\)=>/,'fallback antigo preservado');
});

test('v1528: PDFs de análise são gerados no navegador com o kit, sem erros e com rodapé numerado',{timeout:240000},async()=>withApp(async(browser,base)=>{
 const page=await browser.newPage();
 const erros=[];page.on('pageerror',e=>erros.push(e.message));
 await page.route('https://**',r=>r.abort());
 await page.goto(base+'/?demo=1');await page.waitForTimeout(2000);
 const out=await page.evaluate(async()=>{
  const ld=f=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=f;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  for(const f of ['pesquisa-pdf.js','historico-pdf.js','tecnico-pdf.js'])if(!window.DiarioPesquisaPDF||f!=='pesquisa-pdf.js')await ld(f);
  const txt=async b=>{const t=await b.text();return t.slice(0,8)};
  const r={kit:!!window.DiarioPDFKit};
  const lorem='Leitura estruturada conforme evidências disponíveis, com conferência dos demonstrativos originais antes de qualquer decisão. ';
  const g=await DiarioPesquisaPDF.buildGraham({ticker:'PETR4',secoes:[['TESE',lorem.repeat(6)],['RISCOS',lorem.repeat(3)]]});
  r.graham={pages:g.pages,head:await txt(g.blob)};
  const d=await DiarioPesquisaPDF.buildDossie18({ticker:'PETR4',tipo:'acao_br',capitulos:{1:lorem.repeat(4)}});
  r.dossie={pages:d.pages,head:await txt(d.blob)};
  const anos={};for(let y=2016;y<=2025;y++){const k=y-2015;anos[y]={rec:(80+k*9)*1e9,luc:(10+k*3)*1e9,pl:(100+k*8)*1e9,div:60e9,cx:20e9,acoes:13e9,dvd:(5+k)*1e9,fco:(15+k*3)*1e9,ebit:(20+k*3)*1e9,da:8e9}}
  const meses=[],divs=[];for(let i=0;i<120;i++){const t=1451606400+i*30.4*86400;meses.push([Math.round(t),20+i*.15+Math.sin(i/5)*3,20+i*.18]);if(i%3===0)divs.push([Math.round(t),.5])}
  const c=DiarioHistoricoFundamentos.calcular({anos},{meses,dividendos:divs});
  const h=await DiarioHistoricoPDF.gerar('PETR4',c,{nome:'Petrobras',setor:'Petróleo e Gás',exercicios:[2016,2025]},{q:100});
  r.hist={pages:h.pages,head:await txt(h.blob)};
  const candles=Array.from({length:300},(_,i)=>{const p=28+i*.09+Math.sin(i/7)*.65;return [1700000000+i*86400,p-.15,p+1,p-1,p,150000+i*500]});
  const pillars=[['A',30],['B',30],['C',20],['D',20]].map(([name,weight])=>({name,weight,score:.75}));
  const side={eligible:true,valid:true,score:7.5,barCount:300,price:candles.at(-1)[4],pillars,flags:[],metrics:{mtf:true,obvConfirmed:true,rs:90,rvol:1.4,hvWeek:4.5,sma20:52,sma50:50,sma150:45,sma200:42},pisani:{pullback:true},minervini:{score:7},
   fib:{cluster:true,defense:[49,51],levels:[{r:0,price:55},{r:.5,price:51},{r:1,price:47.6},{r:1.272,price:58}]},turn:{},elliott:{label:'Indeterminada',reason:'x',valid:false},plan:{entry:55,stop:52,target1:56.2,target2a:58,target2:60,targetFinal:62,rr:1.5,rrNet:1.3,costEstimateBps:12}};
  const rows=Array.from({length:10},(_,i)=>({ticker:'T'+String(i).padStart(3,'0')+'3',chartCandles:candles,updatedAt:'2026-11-18',pdfSide:'buy',buy:side,sell:{eligible:false,score:0}}));
  const t=await DiarioTecnicoPDF.build('br',rows,'1d');
  r.tecnico={pages:t.pages,head:await txt(t.blob)};
  return r;
 });
 assert.equal(out.kit,true);
 for(const k of ['graham','dossie','hist','tecnico']){assert.match(out[k].head,/%PDF-/,k);assert.ok(out[k].pages>=1,k)}
 assert.equal(out.tecnico.pages,42,'capa + 10 fichas + 30 gráficos + metodologia (cada ficha em uma página)');
 assert.deepEqual(erros,[]);
 await page.close();
}));
