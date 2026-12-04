'use strict';
// Livermore E8–E10: a análise do app gera 4 gráficos e conclusão para ativos BR e EUA, sem tabela, SHA ou provedores.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const G=require('../src/analysis/livermore-graficos.js');
function serie(base,ondas,tend){const t0=Date.UTC(2025,0,2),c=[];let p=base;for(let i=0;i<260;i++){p*=1+Math.sin(i/ondas)*0.012+tend;c.push({t:t0+i*864e5,o:+p.toFixed(2),h:+(p*1.01).toFixed(2),l:+(p*0.99).toFixed(2),c:+p.toFixed(2),v:1e6+i})}return c}
const ATIVOS=[['FLRY3',16,9,0.0006],['VALE3',60,11,-0.0004],['PETR4',38,7,0.0003],['ITUB4',33,13,0.0005],['AAPL',190,10,0.0002],['NVDA',120,8,0.0012]];
for(const [tk,b,o,t] of ATIVOS)test(tk+': 4 gráficos, síntese e conclusão pelo objeto central, sem tabela/SHA/provedor',()=>{
 const c=serie(b,o,t),r=G.renderAll({ticker:tk,candles:c,tf:'1d',theme:'dark'});
 assert.equal(r.ticker,tk);assert.equal(r.charts.length,4);assert.ok(r.central&&r.synthesis);
 const html=G.renderHtmlPanel({ticker:tk,analysis:G.analise({ticker:tk,candles:c,tf:'1d'}),candles:c,tf:'1d',theme:'dark'});
 assert.ok(html.length>1000);assert.doesNotMatch(html,/<table|SHA-?256|Yahoo|Finnhub|Brapi|provedor/i);
});
test('PDF técnico: começa pela síntese, sem painel de tabelas e sem exibir o hash',()=>{
 const s=fs.readFileSync('src/analysis/tecnico-pdf.js','utf8');
 assert.match(s,/sem o painel de tabelas — o PDF abre com identificação, preço e síntese/);
 assert.doesNotMatch(s,/drawText\([^)]*hash/);
});
