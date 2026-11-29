const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
test('v1097: catálogo desktop é diálogo sob demanda; catálogo e comandos preservados',()=>{const s=read('terminal-inicio.js');new vm.Script(s);assert.match(s,/d\.showModal\(\)/);assert.match(s,/t\.querySelector\('#terminal-inicio'\)\?\.remove\(\)/);assert.match(s,/closePalette/);assert.match(s,/Object\.entries\(root\.TRM\?\.FN/);});
test('v1097: busca e gráfico reaproveitados; controles não implementados sinalizados',()=>{const b=read('terminal-bbg.js'),g=read('src/navigation/terminal-gp-paineis.js');new vm.Script(b);new vm.Script(g);assert.match(b,/DiarioTerminalInicio\.open\(\)/);assert.match(g,/tools\.dataset\.html !== toolHtml/);assert.match(g,/disabled aria-disabled/);assert.match(g,/lastSig = '';\s*stage =/);assert.match(g,/DIARIO_GP421\?\.indicatorData/);assert.match(g,/computeObv\(history\)\.slice\(start,end\)/);});

test('diretório desktop: abre busca, encontra WMAP e executa comando sem substituir a tela de fundo',async()=>{
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><body class="trmon tpro-clean-chrome"><main id="app"><div id="tf413"><div class="tf415-nav"><button data-tf415-nav="GP">Gráficos</button></div><div id="original">gráfico preservado</div></div></main></body>',{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 try{const w=dom.window,d=w.document;const commands=[];w.matchMedia=()=>({matches:true});w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};w.TRM={FN:{WMAP:'Mapa mundial interativo',ECO:'Agenda econômica'}};w.DiarioTerminalTools={run:c=>commands.push(c)};w.TraderTerminalV413={view:()=>{}};w.eval(read('terminal-inicio.js'));w.DiarioTerminalInicio.mount();w.DiarioTerminalInicio.open();const dialog=d.querySelector('.ti539-palette-dialog');assert(dialog?.open);assert(d.getElementById('original'));const input=dialog.querySelector('input');input.value='mapa mundial';input.dispatchEvent(new w.Event('input',{bubbles:true}));const item=dialog.querySelector('[data-ti539-item="WMAP"]');assert(item);item.click();assert.deepEqual(commands,['WMAP']);assert(!d.querySelector('.ti539-palette-dialog'));assert(d.getElementById('original'));}finally{dom.window.close()}
});

test('v1100: ambientes Pro isolam a mesa original e retornam ao workspace clássico',()=>{
 const source=read('src/domains/core/17-fontes-e-balancos.js');const start=source.indexOf('  const proViews = '),end=source.indexOf('  function Be(E, P)',start);assert(start>0&&end>start);
 const state={ws:'u1',wss:{u1:{n:'Mesa pessoal',p:['PETR4 G','TOP'],g:[{x:0,y:0,w:6,h:26},{x:6,y:0,w:6,h:26}]},tpro_macro:{n:'Nome reservado pelo usuário',p:['MON'],g:[{x:0,y:0,w:12,h:26}]}}};
 const old=JSON.stringify(state.wss),e={foco:0,mob:0,max:-1};let renders=0,saves=0,advanced=false;
 const ctx=vm.createContext({tab:'term',window:{TraderTerminalV413:{view:()=>{advanced=true;renders++}}},document:{body:{classList:{contains:()=>advanced}}},r:()=>state,e,a:(x,y,w,h)=>({x,y,w,h}),ue:{WMAP:{},GC:{},PESQ:{}},Pe:{},save:()=>saves++,render:()=>renders++});
 vm.runInContext(source.slice(start,end)+'\nthis.open=openProWorkspace;',ctx);
 assert(ctx.open('macro'));const id=state.ws;assert.notEqual(id,'tpro_macro');assert.deepEqual(Array.from(state.wss[id].p),['WMAP']);assert.equal(JSON.stringify({u1:state.wss.u1,tpro_macro:state.wss.tpro_macro}),old);
 const count=Object.keys(state.wss).length;assert(ctx.open('macro'));assert.equal(Object.keys(state.wss).length,count);assert.equal(renders,1);
 assert(ctx.open('eco'));assert.deepEqual(Array.from(state.wss[state.ws].p),['GC']);
 assert(ctx.open('classic'));assert.equal(state.ws,'u1');assert.equal(JSON.stringify({u1:state.wss.u1,tpro_macro:state.wss.tpro_macro}),old);
 assert(ctx.open('saved',id));assert.equal(state.ws,id);assert(!ctx.open('saved','ausente'));assert.equal(saves,4);
});

test('v1101: menu mobile usa diálogo sobre o gráfico; não monta o diretório antigo',()=>{
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><body class="trmon tpro-clean-chrome tpro-mobile"><main id="app"><div id="tf413"><div class="tf415-nav"><button data-tf415-nav="GP">Gráfico</button></div><div id="v421-gp">gráfico original</div></div></main></body>',{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 try{const w=dom.window,d=w.document;w.matchMedia=()=>({matches:false});w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};w.TRM={FN:{WMAP:'Mapa mundial',ECO:'Agenda'}};w.eval(read('terminal-inicio.js'));w.DiarioTerminalInicio.mount();assert(!d.querySelector('#terminal-inicio'));w.DiarioTerminalInicio.open();assert(d.querySelector('dialog[open]'));assert(d.querySelector('.ti539-mobile-quick'));assert(d.querySelector('#v421-gp'));assert.equal(d.querySelectorAll('dialog').length,1);w.DiarioTerminalInicio.close();assert(!d.querySelector('dialog'));}finally{dom.window.close()}
});

test('v1102: montagem estável do Terminal não realimenta observador de classe',()=>{
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<!doctype html><body class="trmon tpro-clean-chrome tpro-mobile"><main id="app"><div id="tf413" class="ti539-start"><div class="tf415-nav"></div></div></main></body>',{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  const w=dom.window,d=w.document,t=d.getElementById('tf413');
  w.matchMedia=()=>({matches:false});w.TRM={FN:{}};
  w.eval(read('terminal-inicio.js'));
  w.DiarioTerminalInicio.mount();
  assert(!t.classList.contains('ti539-start'));
  const obs=new w.MutationObserver(()=>{});
  obs.observe(t,{attributes:true,attributeFilter:['class']});
  for(let i=0;i<10;i++)w.DiarioTerminalInicio.mount();
  assert.equal(obs.takeRecords().length,0,'mount sem mudança não deve reativar MutationObserver');
  obs.disconnect();
 }finally{dom.window.close()}
});

test('v1103: menu e barra do Terminal não agendam frames em outras abas',async()=>{
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><body><main id="app"></main></body>',{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  const w=dom.window,d=w.document,frames=[],renders={};
  w.tab='inicio';w.matchMedia=()=>({matches:true});w.requestAnimationFrame=fn=>{frames.push(fn);return frames.length};
  w.TraderUI={onRender:(name,fn)=>renders[name]=fn};
  w.eval(read('terminal-inicio.js'));w.eval(read('terminal-bbg.js'));
  for(let i=0;i<10;i++){d.getElementById('app').append(d.createElement('div'));Object.values(renders).forEach(fn=>fn())}
  await Promise.resolve();assert.equal(frames.length,0,'fora do Terminal nenhum frame deve ser agendado');
  w.tab='term';d.body.classList.add('trmon');Object.values(renders).forEach(fn=>fn());
  assert.equal(frames.length,2,'ao entrar os dois módulos devem montar');
  while(frames.length)frames.shift()();
  w.tab='inicio';d.body.classList.remove('trmon');Object.values(renders).forEach(fn=>fn());
  assert.equal(frames.length,1,'ao sair a barra ainda precisa limpar o estado');
  while(frames.length)frames.shift()();
  assert(!d.body.classList.contains('tpro-mobile'));assert(!d.body.classList.contains('tpro-clean-chrome'));
  Object.values(renders).forEach(fn=>fn());await Promise.resolve();assert.equal(frames.length,0);
 }finally{dom.window.close()}
});

test('v1104: validação clássica carrega uma vez sob demanda e permanece no cache offline',()=>{
 const html=read('src/index.html'),sw=read('src/service-worker.js'),source=read('terminal-bbg.js');
 assert.doesNotMatch(html,/<script[^>]+src="validacao-terminal\.js/);
 assert.match(sw,/"validacao-terminal\.js"/);
 const start=source.indexOf(' let wasTerminal=false,validationLoad=null;'),end=source.indexOf(' function monta(){',start);
 assert(start>=0&&end>start);
 const loads=[],classes=new Set(),ctx=vm.createContext({doc:{body:{classList:{contains:k=>classes.has(k)}}},root:{DIARIO_V428:{page:'GP'},DiarioChunks:{load:file=>{loads.push(file);return Promise.resolve()}}}});
 vm.runInContext(source.slice(start,end)+'\nthis.load=loadClassicValidation;',ctx);
 const grid={querySelector:()=>({})};
 ctx.load(grid);assert.equal(loads.length,0);
 classes.add('tf413-advanced');ctx.load({querySelector:()=>null});assert.equal(loads.length,0);
 ctx.load(grid);ctx.load(grid);assert.deepEqual(loads,['validacao-terminal.js']);
});

test('v1105: categorias desktop permanecem acessíveis e botão alterna expansão',()=>{
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><body class="trmon"><main id="app"><div class="trm"><div id="tf413"><div class="tf415-nav"></div><div id="v421-gp"></div></div></div></main></body>',{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  const w=dom.window,d=w.document;w.tab='term';w.matchMedia=()=>({matches:false});
  w.eval(read('terminal-bbg.js'));w.DiarioTerminalBBG.monta();
  const toggle=d.querySelector('[data-bbg-categories-toggle]'),categories=d.getElementById('bbg-categories');
  assert(toggle&&categories);assert(categories.querySelectorAll('[data-bbg-setor]').length>=7);
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  toggle.click();assert.equal(toggle.getAttribute('aria-expanded'),'true');
  toggle.click();assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(d.querySelectorAll('#bbg-categories').length,1);
 }finally{dom.window.close()}
});

test('v1127: comandos de gráfico explícitos convergem para o GP sem capturar dados e tabelas',()=>{
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><body class="trmon"><main id="app"><button data-trgo="PETR4 G">Gráfico</button></main></body>',{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  const w=dom.window,seen=[],legacy=[];w.tab='term';w.TRM={FN:{FX:'Moedas',MON:'Monitor',ECO:'Agenda'},EXT:{},ALIAS:{},roda:c=>legacy.push(c)};
  w.DIARIO_V428={openGraph:o=>{seen.push(o);return true}};w.trRoda=c=>legacy.push(c);w.DiarioTerminalTools={run:c=>legacy.push(c)};
  w.eval(read('terminal-comandos.js'));w.TRM.roda('PETR4 GP');w.trRoda('BTCUSD G');w.DiarioTerminalTools.run('VALE3 GIP');w.document.querySelector('button').click();w.TRM.roda('COMP');
  assert.equal(seen.length,5);assert.equal(seen[0].symbol,'PETR4');assert.equal(seen[1].symbol,'BTCUSD');assert.equal(seen[2].intraday,true);assert.equal(seen[3].symbol,'PETR4');assert.equal(seen[4].compare,true);
  for(const cmd of ['FX','MON','ECO','PETR4 HP','PETR4 DES'])w.TRM.roda(cmd);
  assert.deepEqual(legacy,['FX','MON','ECO','PETR4 HP','PETR4 DES']);
  assert.equal(w.TerminalCommandPolicy.graphRequest('PETR4'),null);
  assert.equal(w.TerminalCommandPolicy.graphRequest('GRAF'),null);
  w.document.body.classList.remove('trmon');w.tab='home';w.trRoda('PETR4 G');assert.equal(legacy.at(-1),'PETR4 G');
 }finally{dom.window.close()}
});

test('v1128: volume mantém unidade e OBV não transforma lacuna em zero',()=>{
 const {volumePresentation,computeObv,computeRsi,fmtVol}=require('../src/navigation/terminal-gp-paineis.js');
 const bars=[[1,40,41,39,40,100],[2,40,44,40,43,120],[3,43,43,41,42,90],[4,42,43,41,42,70]];
 assert.deepEqual(volumePresentation(bars,{}).vals,[100,120,90,70]);
 assert.equal(volumePresentation(bars,{}).title,'Volume');
 assert.deepEqual(volumePresentation(bars,{volume:{kind:'quote',currency:'USD'},volumeValues:[100,120,90,70]}).vals,[100,120,90,70]);
 assert.equal(volumePresentation(bars,{volume:{kind:'estimate',currency:'BRL'},volumeValues:[4000,5160,3780,2940]}).estimated,true);
 assert.deepEqual(computeObv(bars),[0,120,30,30]);
 assert.deepEqual(computeObv([bars[0],[2,40,44,40,43,null]]),[null,null]);
 assert.equal(computeRsi(Array.from({length:20},(_,i)=>[i,1,1,1,i+1,1])).at(-1),100);
 assert.equal(fmtVol(null),'—');assert.equal(fmtVol(0.25),'0,25');assert.match(fmtVol(2596350836173906),/T$/);
});
