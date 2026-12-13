'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const plus=fs.readFileSync('src/analysis/analises-plus.js','utf8');
const ini=plus.indexOf('function apMantem('),fim=plus.indexOf('function render(suave)',ini);
assert.ok(ini>=0&&fim>ini,'ajuste no lugar disponível');
function setup(html){
 const dom=new JSDOM('<div id="ap-root">'+html+'</div>');
 const c={document:dom.window.document};vm.createContext(c);vm.runInContext(plus.slice(ini,fim),c);
 const el=dom.window.document.getElementById('ap-root');
 const aplica=novo=>{const t=dom.window.document.createElement('template');t.innerHTML=novo;c.apMorph(el,t.content)};
 return {el,aplica};
}
const card=(px,v)=>'<article class="ap-mcard" data-ap-ativo="PETR4"><div class="ap-mc-id"><b><img src="logo/PETR4.png">PETR4</b></div><div class="ap-mc-px"><b>'+px+'</b><small class="'+(v<0?'neg':'pos')+'">'+v+'%</small></div></article>';
test('v1475: tique de cotação muda só preço e % sem recriar o cartão nem a logo',()=>{
 const {el,aplica}=setup(card('R$ 30,10',1.2)+card('R$ 12,00',-0.5));
 const cartao=el.querySelector('article'),logo=el.querySelector('img'),px=el.querySelector('.ap-mc-px b');
 aplica(card('R$ 30,25',1.7)+card('R$ 12,00',-0.5));
 assert.equal(el.querySelector('article'),cartao,'cartão é o mesmo nó');
 assert.equal(el.querySelector('img'),logo,'logo não é recriada');
 assert.equal(el.querySelector('.ap-mc-px b'),px);
 assert.equal(px.textContent,'R$ 30,25');
 assert.equal(el.querySelector('.ap-mc-px small').textContent,'1.7%');
 aplica(card('R$ 30,00',-0.2)+card('R$ 12,00',-0.5));
 assert.equal(el.querySelector('.ap-mc-px small').className,'neg','cor segue a variação');
});
test('v1475: lista nova ou ordem diferente ainda monta a tela certa',()=>{
 const {el,aplica}=setup(card('R$ 30,10',1.2));
 aplica(card('R$ 30,10',1.2)+card('R$ 9,00',0.1));
 assert.equal(el.querySelectorAll('article').length,2);
 assert.equal(el.innerHTML,card('R$ 30,10',1.2)+card('R$ 9,00',0.1));
});
test('v1475: mantém seções abertas e blocos já carregados; botão desabilitado volta ao normal',()=>{
 const {el,aplica}=setup('<details><summary>Filtros</summary><p>a</p></details><div data-scr1388-cdi-box="1"><p>vazio</p></div><button disabled>›</button>');
 el.querySelector('details').open=true;
 const box=el.querySelector('[data-scr1388-cdi-box]');box.dataset.scr1388Init='1';box.innerHTML='<svg></svg>';
 aplica('<details><summary>Filtros</summary><p>b</p></details><div data-scr1388-cdi-box="1"><p>vazio</p></div><button>›</button>');
 assert.equal(el.querySelector('details').open,true);
 assert.equal(el.querySelector('details p').textContent,'b');
 assert.ok(box.querySelector('svg'),'gráfico já carregado continua');
 assert.equal(el.querySelector('button').hasAttribute('disabled'),false);
});
test('v1475: cotação do Profit usa o ajuste no lugar; navegação continua montando a tela',()=>{
 assert.match(plus,/profitRenderPendente=false;render\('cotacao'\)/);
 assert.match(plus,/if\(\(?suave==='cotacao'(?:\|\|\(apFocado\(\)&&el\.contains\(apFocado\(\)\)\)\))?&&el\.childElementCount>0\)\{[^}]*apMorph\(el,t\.content\)/);
 assert.match(plus,/carregar\(\)\.then\(render\)/);
});
const rIni=plus.indexOf('function pregaoB3('),rFim=plus.indexOf('\n}\n',rIni)+3;
const aIni=plus.indexOf('function diaSP('),aFim=plus.indexOf('const URL_SCREENER_US=',aIni);
function rot(iso,rows,R){
 const t=Date.parse(iso);class Clock extends Date{constructor(...a){super(...(a.length?a:[t]))}static now(){return t}}
 const c={Date:Clock,Intl};vm.createContext(c);vm.runInContext(plus.slice(rIni,rFim)+plus.slice(aIni,aFim)+';'+plus.match(/const PER=\[[^\n]*?\]\];/)[0],c);
 return c.rotacaoArquivo({porSetor:{Finance:rows}},{gerado_em:'2026-12-11T11:00:00Z',retornos:R});
}
const R={ITUB4:{'1D':-0.8,'7D':2,data:'2026-12-10'},BBAS3:{'1D':-1.5,'7D':1,data:'2026-12-10'}};
test('v1475: no pregão o 1D do setor é só de hoje (Profit), sem misturar o fechamento de ontem',()=>{
 const rows=[{ticker:'ITUB4',cap:100,profit:1,d1:0.6},{ticker:'BBAS3',cap:100,profit:0,d1:null}];
 const o=rot('2026-12-11T15:00:00Z',rows,R).s.Finance;
 assert.equal(o['1D'],0.6,'só a ação com variação de hoje entra');
 assert.equal(o['7D'],1.5,'demais períodos seguem o arquivo');
});
test('v1475: sem nenhuma variação de hoje no pregão o 1D fica vazio; fora do pregão usa o arquivo',()=>{
 const rows=[{ticker:'ITUB4',cap:100,profit:0,d1:null},{ticker:'BBAS3',cap:100,profit:0,d1:null}];
 assert.equal(rot('2026-12-11T15:00:00Z',rows,R).s.Finance['1D'],null);
 assert.equal(rot('2026-12-11T23:30:00Z',rows,R).s.Finance['1D'],-1.15);
});
test('v1475: fechamento do Profit ou mercado de hoje vale para o 1D; o de ontem não',()=>{
 const rows=[{ticker:'ITUB4',cap:100,profitFechado:1,d1:1,precoEm:'2026-12-11T20:07:00Z'},{ticker:'BBAS3',cap:100,precoFonte:'Mercado / TV',d1:3,precoEm:'2026-12-10T20:07:00Z'}];
 assert.equal(rot('2026-12-11T23:30:00Z',rows,R).s.Finance['1D'],-0.25,'ITUB4 hoje (+1) e BBAS3 do arquivo (−1,5)');
});
test('v1475: setores aparecem em português e o filtro continua pela chave original',()=>{
 assert.match(plus,/'Distribution Services':'Distribuição'/);
 assert.match(plus,/<td>'\+E\(setorPT\(s\)\)\+'<\/td>/);
 assert.match(plus,/data-ap-setor="'\+E\(s\)\+'"/);
 assert.match(plus,/<option value="'\+E\(s\)\+'"/);
});
