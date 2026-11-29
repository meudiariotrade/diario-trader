'use strict';
// v1135 — Terminal no PC estilo Profit, eventos sem linhas verticais, notícias sob demanda, FRED oficial e KV do Screener.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('v1135: relógio de tempo gráfico e logo só no PC, sem timers',()=>{
 const s=fs.readFileSync('src/navigation/terminal-desktop-v1135.js','utf8');
 assert.match(s,/!doc\.body\.classList\.contains\('tpro-mobile'\)/);assert.match(s,/data-td9-abre/);assert.match(s,/'ind', 'Indicadores e camadas'/);assert.doesNotMatch(s,/setInterval/);
 assert.match(fs.readFileSync('src/index.html','utf8'),/terminal-desktop-v1135\.js\?v=__APP_VERSION__/);
});
test('v1135: eventos-chave sem linha vertical no gráfico e desligados por padrão',()=>{
 for(const f of ['src/domains/layers/03-apresentacao.js','terminal-gp-v421.js']){const s=fs.readFileSync(f,'utf8');
  assert.doesNotMatch(s,/class="gp-ev" data-gp-ev="\$\{i\}"><path/);assert.match(s,/ma:\[\],ev:false,table:false/)}
});
test('v1135: notícias do Terminal pedem o feed ao abrir, no máximo a cada 3 min',()=>{
 const s=fs.readFileSync('src/navigation/terminal-gp-paineis.js','utf8');
 assert.match(s,/Date\.now\(\)-newsAt<18e4/);assert.match(s,/root\.TRM\.trFn\('noticias',\{\},18e4\)/);
});
test('v1135: FRED pela API oficial quando houver chave; snapshot do Screener vai direto ao KV',()=>{
 assert.match(fs.readFileSync('supabase/functions/terminal/index.ts','utf8'),/api\.stlouisfed\.org\/fred\/series\/observations/);
 const k=require('../scripts/screeners-kv-push.cjs');assert.throws(()=>k.valida({ok:true,market:'BR'},'BR'));
 assert.match(fs.readFileSync('.github/workflows/screeners-publicos-v897.yml','utf8'),/node scripts\/screeners-kv-push\.cjs/);
 assert.match(fs.readFileSync('scripts/screeners-publicos-v897.cjs','utf8'),/const EXTRA_BR=\['PRIO3','B3SA3'/);
});
test('v1135: A/B/C validados nos pavios reais e níveis conferidos pela fórmula antes de desenhar',()=>{
 const E=require('../src/analysis/tecnico-engine.js'),G=require('../src/analysis/livermore-graficos.js');
 const pts=[[0,20],[10,20],[25,30],[35,26],[45,31]],out=[],t0=Date.UTC(2025,0,2);
 for(let k=1;k<pts.length;k++){const [i0,p0]=pts[k-1],[i1,p1]=pts[k];for(let i=i0;i<i1;i++)out.push(p0+(p1-p0)*(i-i0)/(i1-i0))}out.push(31);
 const c=out.map((p,i)=>({t:t0+i*864e5,o:p,h:p+.005,l:p-.005,c:p,v:1e6}));c[10].l=20;c[25].h=30;c[35].l=26;
 const f=E.fibo(c,1,[{i:10,p:20,d:-1},{i:25,p:30,d:1}]);
 assert.equal(G.validarAncoras(c,f.retracement,'retracement').ok,true);assert.equal(G.validarAncoras(c,f.projection,'projection').ok,true);
 const ruim={...f.projection,anchors:{...f.projection.anchors,C:{...f.projection.anchors.C,price:25}}};
 assert.equal(G.validarAncoras(c,ruim,'projection').ok,false,'C fora do pavio é rejeitado');
});
