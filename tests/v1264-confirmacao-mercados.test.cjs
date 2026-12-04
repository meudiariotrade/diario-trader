'use strict';
// v1264 — Confirmação entre mercados (B3 × ADR × câmbio × fator): cálculo determinístico, sem look-ahead, com amostra.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const e=require('../src/analysis/evidencias-engine.js');
const DIA=86400;
/* Série sintética: oscila entre 95 e 105 (suporte em ~95 tocado várias vezes) e termina caindo até perto de 95. */
function serie(n,fase=0,escala=1,base=Date.UTC(2025,0,2)/1000){
 const out=[];for(let i=0;i<n;i++){const c=(100+5*Math.sin((i+fase)/6))*escala;out.push([base+i*DIA,c,c*1.01,c*0.99,c,1000]);}
 return out;
}
test('pares ADR conhecidos e funções exportadas',()=>{
 assert.equal(e.PARES_ADR.VALE3.adr,'VALE');assert.equal(e.PARES_ADR.PETR4.adr,'PBR');
 for(const f of ['analyzeCrossMarket','renderCrossMarketHtml','estadosSuporte'])assert.equal(typeof e[f],'function');
});
test('histórico curto não calcula e explica por quê',()=>{
 const x=e.analyzeCrossMarket({local:serie(50),adr:serie(50),ticker:'VALE3',adrTicker:'VALE'});
 assert.equal(x.valido,false);assert.match(x.motivo,/insuficiente/i);
 assert.match(e.renderCrossMarketHtml(x),/insuficiente/i);
});
test('mesmas oscilações nos dois mercados: suporte com toques, efeito câmbio ~0 e estudo com amostra',()=>{
 const local=serie(400),adr=serie(400,0,0.18);
 const x=e.analyzeCrossMarket({local,adr,ticker:'VALE3',adrTicker:'VALE',fatores:[{ticker:'BHP',candles:serie(400,3)}],fatorNome:'Mineradoras'});
 assert.equal(x.valido,true);assert.equal(x.pregoesComuns,400);
 assert.ok(Math.abs(x.efeitoCambioPp)<0.01,'mesma variação em R$ e US$ ⇒ câmbio ~0');
 assert.ok(x.estudo.comAdr.ocorrencias>0,'achou eventos com ADR no suporte');
 assert.ok(x.estudo.comAdr.qualidade?.aviso,'sempre informa a qualidade da amostra');
 assert.equal(x.fatores[0].ticker,'BHP');
 const h=e.renderCrossMarketHtml(x);
 assert.match(h,/Confirmação entre mercados · VALE3 × VALE/);assert.match(h,/não é recomendação/);assert.match(h,/class="num"/);
});
test('sem look-ahead: o estado no candle i não muda quando o futuro muda',()=>{
 const a=e.estadosSuporte(e.analyzeCrossMarket?serie(300).map(x=>({t:x[0]*1000,o:x[1],h:x[2],l:x[3],c:x[4],v:x[5]})):[]);
 const fut=serie(300).map(x=>({t:x[0]*1000,o:x[1],h:x[2],l:x[3],c:x[4],v:x[5]}));
 for(let i=250;i<300;i++){fut[i]={...fut[i],l:1,c:2,h:3,o:2};}
 const b=e.estadosSuporte(fut);
 for(let i=20;i<248;i++)assert.deepEqual(b[i],a[i],'candle '+i+' igual mesmo trocando o futuro');
});
test('Research chama o motor e mostra o bloco depois das evidências',()=>{
 const ui=fs.readFileSync('src/analysis/tecnico-ui.js','utf8');
 assert.match(ui,/PARES_ADR\?\.\[ticker\]/);assert.match(ui,/analyzeCrossMarket\(\{local:data\.candles/);
 assert.match(ui,/renderEvidenceHtml\?\.\(r\.evidencias\)\|\|''\)\+\s*\(w\.DiarioEvidenciasEngine\?\.renderCrossMarketHtml\?\.\(r\.entreMercados\)/);
 const css=fs.readFileSync('analises.css','utf8');assert.match(css,/\.ev-cross-tab \.num\{text-align:right;font-variant-numeric:tabular-nums\}/);
});
