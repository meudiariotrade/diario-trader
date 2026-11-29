'use strict';
// v1111 — Fibonacci multiestrutural e ciclo de vida. Caso FLRY3 como regressão (série sintética; nada hardcoded no motor).
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../src/analysis/tecnico-engine.js');
const G=require('../src/analysis/livermore-graficos.js');
function serie(pontos){ // interpola entre [indice, preço] e marca pavios exatos nos pivôs
 const out=[],t0=Date.UTC(2025,0,2);
 for(let k=1;k<pontos.length;k++){const [i0,p0]=pontos[k-1],[i1,p1]=pontos[k];for(let i=i0;i<i1;i++){const p=p0+(p1-p0)*(i-i0)/(i1-i0);out.push(p)}}
 out.push(pontos.at(-1)[1]);
 const c=out.map((p,i)=>({t:t0+i*864e5,o:+p.toFixed(3),h:+(p+.005).toFixed(3),l:+(p-.005).toFixed(3),c:+p.toFixed(2),v:1e6}));
 for(let k=0;k<pontos.length;k++){const [i,p]=pontos[k],ant=k?pontos[k-1][1]:p,pos=k<pontos.length-1?pontos[k+1][1]:p;if(p<=ant&&p<=pos){c[i].l=p;c[i].c=Math.max(c[i].c,p)}else if(p>=ant&&p>=pos){c[i].h=p;c[i].c=Math.min(c[i].c,p)}}
 return c;
}
const FLRY=[[0,16.5],[10,15.91],[30,19.30],[40,17.88],[80,28.65],[120,19.23],[135,21.41],[145,20.57],[170,24.30]];
const pivos=(pts,dirAlta)=>pts.slice(1,-1).map(([i,p],k,arr)=>{const prev=k?arr[k-1][1]:pts[0][1];return {i,p,d:p>prev?1:-1}});

test('fórmulas: retração B−(B−A)·r e projeção C+(B−A)·r, espelhadas na baixa',()=>{
 const c=serie(FLRY),sw=pivos(FLRY);
 const fb=E.fibo(c,-1,sw);
 const r=fb.retracement;assert.equal(r.anchors.A.price,28.65);assert.equal(r.anchors.B.price,19.23);
 const lv=Object.fromEntries(r.levels.map(l=>[l.ratio,l.price]));
 for(const [k,v] of [[.236,21.45],[.382,22.83],[.5,23.94],[.618,25.05],[.786,26.63]])assert.ok(Math.abs(lv[k]-v)<0.015,'retração '+k+' = '+lv[k]);
 assert.ok(0 in lv&&1 in lv,'0% e 100% presentes');
});
test('FLRY3: projeção compradora operacional 19,23→21,41→20,57 reconhecida como concluída',()=>{
 const c=serie(FLRY),sw=pivos(FLRY);
 const f=E.fibo(c,1,sw),p=f.projection;
 assert.equal(p.anchors.A.price,19.23);assert.equal(p.anchors.B.price,21.41);assert.equal(p.anchors.C.price,20.57);
 const lv=Object.fromEntries(p.levels.map(l=>[l.ratio,l.price]));
 for(const [k,v] of [[.618,21.92],[1,22.75],[1.272,23.34],[1.414,23.65],[1.618,24.1]])assert.ok(Math.abs(lv[k]-v)<0.015,'projeção '+k);
 assert.equal(p.status,'concluida');assert.equal(p.operationalActive,false);
 assert.ok(p.targetsHit.includes(1.618));assert.ok(f.structures.macro&&f.structures.operacional);
 assert.notEqual(p.anchors.A.price,15.91,'nunca a onda antiga');
 const txt=G.chartReading('projection','FLRY3',{dir:1,price:24.3,fib:f,metrics:{},structure:{}},c);
 assert.match(txt,/CONCLUÍDA/);assert.match(txt,/sem antecipar pivôs/);
});
test('ponto C fica entre B e o rompimento de B (não usa onda posterior)',()=>{
 const pts=[[0,10],[10,10],[25,15],[35,13],[50,18],[70,11.5],[80,12]];
 const c=serie(pts),sw=pivos(pts);
 const L=E.lifecycle(c,1,{i:10,p:10},{i:25,p:15},5);
 assert.equal(+L.cPrice.toFixed(2),13);assert.ok(L.breakIdx>35&&L.breakIdx<50);
 assert.equal(L.status,'projecao_invalidada','perda de C depois do rompimento');
});
test('estados: em correção, potencial, confirmada, parcialmente realizada',()=>{
 const base=[[0,20],[10,20],[25,30],[35,26]];
 const pot=serie([...base,[40,26.5]]),L1=E.lifecycle(pot,1,{i:10,p:20},{i:25,p:30},10);assert.equal(L1.status,'potencial');
 const parc=serie([...base,[45,36.5]]),L2=E.lifecycle(parc,1,{i:10,p:20},{i:25,p:30},10);assert.equal(L2.status,'parcialmente_realizada');assert.ok(L2.hits.includes(1)&&!L2.hits.includes(1.272));
 const conf=serie([...base,[45,31]]),L3=E.lifecycle(conf,1,{i:10,p:20},{i:25,p:30},10);assert.equal(L3.status,'confirmada');
 const inv=serie([...base,[45,19]]),L4=E.lifecycle(inv,1,{i:10,p:20},{i:25,p:30},10);assert.equal(L4.status,'invalidada');
});
test('não antecipação: cortar o futuro não muda pivôs já confirmados',()=>{
 const c=serie(FLRY),sw=pivos(FLRY);
 const cut=c.slice(0,131),swCut=sw.filter(x=>x.i<=128);
 const f=E.fibo(cut,-1,swCut);
 assert.equal(f.retracement.anchors.A.price,28.65);assert.equal(f.retracement.anchors.B.price,19.23);
 assert.ok(f.retracement.anchors.C===null||f.retracement.anchors.C.index<=130,'C só com candles já existentes');
});
test('ZigZag adaptativo: três escalas, último pivô provisório e pivôs confirmados estáveis',()=>{
 const c=serie(FLRY);
 const op=E.zigzagAdaptativo(c,{escala:'operacional'}),ma=E.zigzagAdaptativo(c,{escala:'macro'});
 assert.ok(op.pivots.length>=ma.pivots.length,'escala operacional enxerga mais pivôs');
 assert.equal(op.pivots.at(-1).confirmado,false);assert.ok(op.pivots.slice(0,-1).every(p=>p.confirmado));
 assert.ok(ma.pivots.some(p=>p.p===28.65)&&ma.pivots.some(p=>p.p===19.23),'macro acha 28,65 e 19,23');
 const cedo=E.zigzagAdaptativo(c.slice(0,150),{escala:'macro'});
 const conf=cedo.pivots.filter(p=>p.confirmado);
 for(const p of conf)assert.ok(ma.pivots.some(q=>q.i===p.i&&q.p===p.p),'pivô confirmado não muda com candles futuros');
 for(let k=1;k<op.pivots.length;k++)assert.ok(op.pivots[k].i>op.pivots[k-1].i&&op.pivots[k].d!==op.pivots[k-1].d,'cronologia e alternância');
});
test('integridade: detecta desdobramento provável e lacunas, sem criar candles',()=>{
 const c=serie(FLRY).map(x=>({...x}));
 for(let i=100;i<c.length;i++){c[i]={...c[i],o:c[i].o/2,h:c[i].h/2,l:c[i].l/2,c:c[i].c/2}}
 c[100].o=c[99].c/2;
 const r=E.integridade(c);
 assert.equal(r.ok,false);assert.ok(r.alertas.some(a=>a.tipo==='possivel_evento_societario'&&/1:2|2:1/.test(a.detalhe)));
 assert.equal(r.candles,c.length);
 const g=serie(FLRY).filter((_,i)=>i<50||i>60);const r2=E.integridade(g);assert.ok(r2.alertas.some(a=>a.tipo==='lacuna'));
});
test('v1112: PDF sem painel de tabelas e com conclusão bilateral; alvo concluído não vira objetivo',()=>{
 const pdf=require('node:fs').readFileSync('src/analysis/tecnico-pdf.js','utf8');
 assert.doesNotMatch(pdf,/PAINEL DE REFERÊNCIAS|MAPA DE CONFLUÊNCIAS/);assert.match(pdf,/SÍNTESE DA ANÁLISE/);assert.match(pdf,/Conclusão técnica · /);
 const src=require('node:fs').readFileSync('src/analysis/livermore-graficos.js','utf8');
 assert.match(src,/proj\.operationalActive!==false\?proj\.levels\.filter\(l=>!l\.hit/);
});
test('v1113: objeto de análise único e orquestrador sem viés forçado',()=>{
 const c=serie(FLRY).map(x=>({...x}));
 const a1=G.analise({ticker:'FLRY3',candles:c,tf:'1d'}),a2=G.analise({ticker:'FLRY3',candles:c,tf:'1d'});
 assert.equal(a1.ok,true);assert.equal(a1.snapshot,a2.snapshot);assert.strictEqual(a1.compra,a2.compra,'mesmo snapshot reaproveita o mesmo cálculo');
 const o=a1.orquestrador;assert.ok(['comprador','vendedor','indefinido'].includes(o.vies));
 assert.ok(o.evidencias.every(e=>e.motor&&['comprador','vendedor','neutro'].includes(e.lado)));
 assert.match(o.texto,/Confluência dos motores/);
 const b=G.renderAll({ticker:'FLRY3',candles:c,tf:'1d',theme:'dark'});assert.strictEqual(b.central.compra,a1.compra,'gráficos e síntese usam o objeto central');
 const lat=serie([[0,10],[40,10.2],[80,9.9],[120,10.1],[160,10]]);const ol=G.analise({ticker:'X',candles:lat}).orquestrador;
 assert.equal(ol.vies,'indefinido','lateral não força conclusão');
});
