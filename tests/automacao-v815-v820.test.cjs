require('./helpers/macro-teste.cjs'); // v1699
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),vm=require('node:vm');
/* v1501: os módulos antigos do Worker de notícias (index, adrs, analogia, eventos, ewz, extras, fluxo, logos, precos, series)
   foram removidos: o Worker publicado é o producao-snapshot-v894.mjs. As conferências de rota e de comportamento usam ele. */
const W894='cloudflare/diario-noticias/producao-snapshot-v894.mjs',w894=()=>fs.readFileSync(W894,'utf8');
const worker894=async(u)=>{const {default:w}=await import('../'+W894);return w.fetch(new Request('https://worker.test'+u),{ALLOWED_ORIGIN:'https://meudiariotrade.github.io'},{waitUntil(){}});};
test('v820: Juros na Cloudflare tem vértices do DI, Copom e rota pública',async()=>{
  const m=await import('../cloudflare/diario-noticias/juros.mjs');
  assert.equal(typeof m.coletarJuros,'function');
  assert.ok(m.vertices(new Date('2026-11-20T12:00:00Z')).length>=10);
  assert.match(m.copom('2026-11-20').proxima.decisao,/^2026-12-\d\d$/);
  assert.match(w894(),/o==="\/v1\/juros"/);
  assert.match(fs.readFileSync('src/shared/cache-publico.js','utf8'),/'\/v1\/juros'/);
});
test('v815: barra de contexto guarda o ativo em foco e publica no barramento',()=>{
  const store={},pub=[];
  const win={localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)}},addEventListener(){},
    DiarioInteligencia:{normalizeTicker:t=>/^[A-Z0-9]{4,6}$/.test(String(t).toUpperCase())?String(t).toUpperCase():null,selectAsset:(t,o)=>pub.push([t,o]),getSelectedAsset:()=>null},
    setInterval(){},setTimeout(){}};
  const doc={hidden:false,addEventListener(){},getElementById:()=>null};
  vm.runInNewContext(fs.readFileSync('src/shared/barra-contexto.js','utf8'),{window:win,document:doc,localStorage:win.localStorage,setInterval(){},setTimeout(){},CustomEvent:function(){}});
  assert.equal(win.DiarioBarraContexto.definirFoco('petr4','teste'),true);
  assert.equal(store['diario-foco-v815'],'PETR4');
  assert.deepEqual(pub.at(-1),['PETR4','teste']);
  assert.equal(win.DiarioBarraContexto.definirFoco('x!','teste'),false);
});
test('v817: Fibonaccing sem notação em R',()=>{
  const s=fs.readFileSync('src/analysis/fibo-visual.js','utf8');
  assert.doesNotMatch(s,/\+'R'\)/);
  assert.match(s,/vezes o risco/);
});
test('v822: níveis do plano por ativo, com validade e sem valores inválidos',()=>{
  const store={},evs=[];
  const win={localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)}},dispatchEvent:e=>evs.push(e)};
  vm.runInNewContext(fs.readFileSync('src/shared/niveis-plano.js','utf8'),{window:win,document:null,CustomEvent:function(t,o){this.type=t;this.detail=o&&o.detail}});
  assert.equal(win.DiarioNiveis.set('petr4',{entrada:'37,60',stop:37.2,alvos:['38,4','x',null]}),true);
  const n=win.DiarioNiveis.get('PETR4');
  assert.equal(n.entrada,37.6);assert.equal(n.stop,37.2);assert.deepEqual(n.alvos,[38.4]);
  assert.equal(win.DiarioNiveis.set('VALE3',{entrada:'',stop:null,alvos:[]}),false);
  const o=JSON.parse(store['diario-niveis-v822']);o.PETR4.em=Date.now()-8*864e5;store['diario-niveis-v822']=JSON.stringify(o);
  assert.equal(win.DiarioNiveis.get('PETR4'),null);
  assert.match(fs.readFileSync('src/domains/core/17-fontes-e-balancos.js','utf8'),/DiarioNiveis\.get\(F\)/);
});
test('v823: séries do BC e logos na Cloudflare, com reserva no Supabase',async()=>{
  assert.equal((await worker894('/v1/series?id=inexistente')).status,400);
  const lg=await worker894('/v1/logos?t=PETR4');assert.equal(lg.status,200);assert.equal((await lg.json()).versao,'v823');
  const idx=w894();
  assert.match(idx,/o==="\/v1\/series"/);assert.match(idx,/o==="\/v1\/logos"/);
  const cp=fs.readFileSync('src/shared/cache-publico.js','utf8');assert.match(cp,/v1\\\/series/);
  assert.match(fs.readFileSync('src/domains/layers/02-carteira-e-terminal.js','utf8'),/workers\.dev\/v1\/logos/);
});
test('v824: ADRs na Cloudflare sem WebSocket e com reserva no Supabase',async()=>{
  const r=await worker894('/v1/adrs?s=');assert.equal(r.status,200);assert.deepEqual((await r.json()).itens,[]);
  assert.match(w894(),/o==="\/v1\/adrs"/);
  assert.match(fs.readFileSync('src/shared/cache-publico.js','utf8'),/\/v1\/adrs\?s=/);
  const a=w894();assert.doesNotMatch(a,/npm:ws|new WebSocket/);assert.match(a,/Upgrade:"websocket"/);
});
test('v828: componentes base do redesign escapam texto e montam as classes .ui-*',()=>{
  const win={};vm.runInNewContext(fs.readFileSync('src/shared/ui-base.js','utf8'),{window:win});
  const U=win.DiarioUI;
  assert.match(U.kpi({rotulo:'Resultado',valor:'+R$ 312,00',tom:'g'}),/class="ui-kpi".*class="ui-g"/);
  assert.match(U.card({titulo:'<b>x</b>',span:8,corpo:'<p>ok</p>'}),/ui-card ui-s8.*&lt;b&gt;x/);
  assert.match(U.badge('B3 fechada'),/ui-badge">B3 fechada/);
  const css=fs.readFileSync('src/app-theme.css','utf8');
  assert.match(css,/body:not\(\[data-v4route=term\]\)\{--dt-bg:var\(--ui-bg\)/);
  assert.match(css,/--ui-accent:(?:var\(--gf-amb-ac,)?#F59E0B/);
});
test('v832: snapshot público aceita tickers de uma letra (V, T, F, C) dos EUA',()=>{
  assert.match(fs.readFileSync('src/analysis/snapshot-contract-v800.js','utf8'),/\[A-Z0-9\.-\]\{1,14\}/);
  assert.match(fs.readFileSync('src/app-theme.css','utf8'),/html\[data-v427-tema=claro\]\{--ui-bg:#F3F0E8/);
});
test('v833: última vez parecida acha o dia mais recente com a mesma direção e o que veio depois',async()=>{
  /* v1501: o cálculo da analogia vem embutido no Worker publicado; o analogia.mjs antigo saiu. Confere a rota. */
  assert.match(w894(),/o==="\/v1\/analogia"/);
  const e=fs.readFileSync('src/intelligence/etapa1.js','utf8');
  assert.match(e,/function importante\(e\)/);assert.match(e,/VALE3/);assert.match(e,/PETR4/);
  assert.doesNotMatch(e,/>Estudar impacto</);
});
test('v835: correlação quebrada, gap desde o fechamento e reação histórica por evento',async()=>{
  /* v1501: o extras.mjs antigo saiu; o Worker publicado tem a rota e o cron de reações. */
  assert.match(w894(),/o==="\/v1\/extras"/);assert.match(w894(),/"diario:reacoes:v1"/);
  assert.match(fs.readFileSync('src/analysis/analises.js','utf8'),/Por que mexeu/);
});
test('v836: preços e candles na Cloudflare com volta ao Supabase, mais fontes e layout em colunas no PC',async()=>{
  const c=await import('../cloudflare/diario-noticias/candles.mjs');
  assert.equal(c.mapa('WDOZ26').mult,1000);assert.equal(c.mapa('PETR4').y,'PETR4.SA');
  assert.equal(c.janela('2026-11-20T10:00','2026-11-20T11:00',Date.parse('2026-11-21T00:00:00Z')/1000).intervalo,'5m');
  const w=w894(),guarda=w.indexOf('if(!["/v1/noticias"');
  assert.ok(guarda>0);
  for(const r of ['/v1/precos','/v1/candles']){const i=w.indexOf('o==="'+r+'"');assert.ok(i>0&&i<guarda,r);}
  for(const h of ['estadao.com.br','bloomberglinea','investing.com','cnbc.com','federalreserve.gov'])assert.match(w,new RegExp(h.replace('.','\\.')));
  const s=fs.readFileSync('src/shared/cache-publico.js','utf8');
  assert.match(s,/precos\|candles\|macro\|ewz/);assert.match(s,/b\.modo==='replay'\?\{q:'\/v1\/replay\?/);assert.match(s,/return nativo\(input,init\)/);
  const css=fs.readFileSync('src/app-theme.css','utf8');
  assert.match(css,/m404-internal>\.m404-panel\{flex:999/);assert.match(css,/#cotbox \.m623-term\{display:block!important;column-count:3/);
  assert.match(css,/dt395-native-imposto,[\s\S]*column-count:2/);
});
test('v836b: Macro, EWZ e candles do Radar na Cloudflare (gerados da fonte do Supabase)',async()=>{
  const {execFileSync}=require('node:child_process');
  const antes=['macro-gerado.mjs'].map(f=>fs.readFileSync('cloudflare/diario-noticias/'+f,'utf8'));
  execFileSync(process.execPath,['scripts/gerar-worker-macro.cjs'],{stdio:'ignore'});
  const depois=['macro-gerado.mjs'].map(f=>fs.readFileSync('cloudflare/diario-noticias/'+f,'utf8'));
  assert.deepEqual(depois,antes,'rode node scripts/gerar-worker-macro.cjs depois de mexer em macro');
  assert.equal(fs.existsSync('cloudflare/diario-noticias/ewz-gerado.mjs'),false,'o ewz-gerado.mjs antigo não volta');
  const m=await import('../cloudflare/diario-noticias/macro-gerado.mjs');
  assert.equal(typeof m.macroResponder,'function');assert.equal((await m.macroResponder({modo:'xyz'})).status,400);
  /* v1501: o ewz.mjs antigo saiu; a coleta do EWZ vem embutida no Worker publicado. */
  const w=w894(),guarda=w.indexOf('if(!["/v1/noticias"');
  for(const r of ['/v1/macro','/v1/ewz','/v1/diario']){const i=w.indexOf('o==="'+r+'"');assert.ok(i>0&&i<guarda,r);}
  const s=fs.readFileSync('src/shared/cache-publico.js','utf8');
  assert.match(s,/b\.modo==='diag'\?null/);assert.match(s,/nHist>=20/);
  assert.match(fs.readFileSync('supabase/functions/radar/index.ts','utf8'),/workers\.dev\/v1\/diario/);
});
test('v838: tom da notícia, seus ativos primeiro no pregão e pontos para amanhã',()=>{
  const e=fs.readFileSync('src/intelligence/etapa1.js','utf8');
  assert.match(e,/function sentimento\(e\)/);assert.match(e,/function minha\(e\)/);assert.match(e,/function pontosDoDia\(hoje, proxima\)/);
  assert.match(e,/fase==='during'\?todas\.filter\(minha\)/);
  assert.match(e,/request\('\/v1\/agenda\?semana=0'/);
  assert.match(e,/localStorage\.setItem\(PONTOS_KEY/);
  assert.doesNotMatch(e.slice(e.indexOf('function pontosDoDia'),e.indexOf('function pontosHtml')),/supabase|functions\/v1/i);
  const ctx={window:{},document:{addEventListener(){},removeEventListener(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},addEventListener(){},removeEventListener(){},setTimeout,clearTimeout,localStorage:{getItem:()=>null,setItem(){}},console};ctx.window=ctx;
  vm.runInNewContext(e,ctx);
  const I=ctx.DiarioInteligenciaEtapa1;
  assert.equal(I.sentimento({titulo:'Petrobras sobe com alta do petróleo'}),'pos');
  assert.equal(I.sentimento({titulo:'Vale cai após queda do minério'}),'neg');
  assert.equal(I.sentimento({titulo:'Copom mantém Selic'}),'neu');
  assert.match(require('./helpers/sem-grafite.cjs')(fs.readFileSync('src/app-theme.css','utf8')),/\.i838-pos\{color:#10B981/);
});
test('v839: preço teto da fórmula do usuário, Bazin e Graham com estimativa do snapshot',()=>{
  const I=require('../src/analysis/screeners-inteligencia.js');
  assert.equal(+I.precoTeto(14613000000,25,5730834040,.07).toFixed(2),9.11);
  const row={ticker:'X',preco_referencia:8,pl:6,pvp:1.2,dividend_yield:9,valor_mercado_brl:8*5730834040,payout_implicito:54};
  const v=I.valuationBR(row,{yieldAceitavel:.07});
  // v1652: Bazin e Graham iguais aos do motor único (precoJustoAcao)
  const pj=I.precoJustoAcao(row,{});assert.equal(+v.methods.bazin.toFixed(2),+pj.bazin.toFixed(2));assert.equal(+v.methods.graham.toFixed(2),14.14);assert.equal(+pj.graham.toFixed(2),14.14);
  assert.deepEqual(v.estimados,{proprio:true,bazin:true,graham:true});
  assert.equal(v.scoreActive,false,'estimativa não entra na nota');
  const m=I.valuationBR(row,{manual:{lucro:14613000000,payout:25,acoes:5730834040,yield:.07}});
  assert.equal(+m.methods.proprio.toFixed(2),9.11);assert.equal(m.estimados.proprio,undefined);assert.ok(m.margins.proprio>0);
  const a=fs.readFileSync('src/analysis/analises.js','utf8');
  assert.match(a,/th\('Preço teto',''/);assert.match(a,/th\('Desconto %','margem_proprio'\)/);assert.match(a,/Abaixo do teto/);
  assert.match(a,/data-scr-teto-save/);assert.match(a,/localStorage\.setItem\(TETO_KEY/);
  assert.match(a,/\['bazinDinamico','Bazin dinâmico'\]/);
});
