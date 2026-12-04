'use strict';
/* v1268 — Confirmação entre mercados ampliada: futuros/CFDs com seus pares e ações dos EUA × ETF do setor. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const EV=require('../src/analysis/evidencias-engine.js');
const R=f=>fs.readFileSync(f,'utf8');
function serie(n,f,t0=Date.UTC(2024,0,2)){const o=[];for(let i=0;i<n;i++){const c=f(i);o.push({t:t0+i*864e5,o:c,h:c*1.004,l:c*0.996,c,v:100})}return o}

test('analyzeConfluencia valida histórico mínimo e alinha por data',()=>{
 assert.strictEqual(EV.analyzeConfluencia({alvo:serie(50,()=>10),par:serie(300,()=>10),ticker:'A',parTicker:'B'}).valido,false);
 const a=serie(300,i=>100+6*Math.sin(i/7)),b=serie(300,i=>50+3*Math.sin(i/7));
 const x=EV.analyzeConfluencia({alvo:a,par:b,ticker:'A',parTicker:'B',fatores:[{ticker:'C',candles:b}]});
 assert.strictEqual(x.valido,true);assert.strictEqual(x.pregoesComuns,300);
 for(const k of ['supCom','supSem','resCom','resSem'])assert.ok(x.estudo[k]&&'ocorrencias' in x.estudo[k],k);
 assert.ok(['suporte_confirmado','resistencia_confirmada','suporte_sozinho','resistencia_sozinha','neutro'].includes(x.sinal));
 assert.match(EV.renderConfluenciaHtml(x),/Confirmação entre mercados · A × B/);
});

test('par inverso: confirmação de suporte pede o par na resistência',()=>{
 const a=serie(300,i=>100+6*Math.sin(i/7)),b=serie(300,i=>50-3*Math.sin(i/7));
 const x=EV.analyzeConfluencia({alvo:a,par:b,ticker:'OURO',parTicker:'DXY',parInverso:true});
 assert.strictEqual(x.par.inverso,true);
 if(x.alvo.suporte?.perto)assert.strictEqual(x.sinal==='suporte_confirmado',!!x.par.resistencia?.perto);
});

test('suporte e resistência sobrepostos viram uma zona só, do lado certo do preço',()=>{
 /* lateral estreita: topos e fundos no mesmo lugar */
 const c=serie(300,i=>100+(i%4<2?0.3:-0.3));
 const n=EV.resumoNiveis(c,'Z');
 assert.ok(!(n.suporte&&n.resistencia&&n.resistencia.nivel<=n.suporte.nivel),'não pode haver resistência abaixo do suporte');
});

test('mapa de setores dos EUA e pares dos futuros',()=>{
 assert.strictEqual(EV.SETOR_EUA.NVDA.etf,'SMH');assert.strictEqual(EV.SETOR_EUA.JPM.etf,'XLF');assert.strictEqual(EV.SETOR_EUA.XOM.etf,'XLE');
 const s=R('src/shared/ficha-ativo.js');
 assert.match(s,/WIN:\{par:'US500'/);assert.match(s,/WDO:\{par:'DXY'/);assert.match(s,/USTEC:\{par:'US500'/);
 assert.match(s,/XAUUSD:\{par:'DXY',parNome:'índice do dólar \(DXY\)',inv:1/);
 assert.match(s,/sec\('conf','Confirmação entre mercados \(diário\)'/);
 assert.match(s,/const st=EV\.SETOR_EUA\?\.\[tk\],etf=st\?\.etf\|\|'SPY'/);
 /* referência rotulada quando o diário do WIN/WDO não é o contrato */
 assert.match(s,/no diário usa a referência pública/);
});
