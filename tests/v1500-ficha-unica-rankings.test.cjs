'use strict';
/* v1500 — Ficha do ativo única: as áreas da ficha viram sub-abas do detalhe do ativo em Research › Rankings,
 * e abrir a ficha de qualquer lugar (toque longo, botões "Ficha", Mercado) leva para essa tela. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const R=f=>fs.readFileSync(f,'utf8');
const F=R('src/shared/ficha-ativo.js'),A=R('src/analysis/analises-plus.js'),C=R('analises.css');

test('a ficha desenha num host: folha ou detalhe do Rankings, sem seletor preso ao #fa-sheet',()=>{
 assert.match(F,/let host=null;/);
 assert.match(F,/const \$h=sel=>host\?host\.querySelector\(sel\):null;/);
 for(const k of ['confin','justoin','tecin','px','posin','comp'])assert.doesNotMatch(F,new RegExp("d\\.querySelector\\('#fa-sheet \\[data-fa-"+k));
 assert.match(F,/function montarEm\(el,tk\)\{/);
 assert.match(F,/el\.setAttribute\('data-fa-host',''\)/);
 assert.match(F,/w\.DiarioFicha=Object\.freeze\(\{abrir,fechar,montarEm,soltar,hostAtual:/);
 /* API antiga continua exposta */
 for(const k of ['vigia:vig','conferir','fundamentosLocais','futuro:futDe','FUTUROS:FUT','confluenciaDe','sinalDe','ctxRecente','temPar'])assert.ok(F.includes(k),k);
});

test('cada seção diz a sub-aba dela e o detalhe não repete o caixa real que já tem aba própria',()=>{
 /* v1501: + info, justo e conf (seções do futuro) */
 assert.match(F,/const ABA=\{central:'visao',memhist:'ev',pos:'ops',ops:'ops',ev:'ev',tec:'tec',fund:'fund',agenda:'div',dentro:'fund',news:'ev',vig:'tec',comp:'raiox',caixareal:'caixa',info:'visao',justo:'visao',conf:'tec'\};/);
 assert.match(F,/data-fa-aba="'\+\(aba\|\|ABA\[id\]\|\|''\)\+'"/);
 assert.match(F,/sec\('pos','Posição pelo risco','<div data-fa-posin><p class="fa-mut">Aguardando os níveis do técnico\.<\/p><\/div>','tec'\)/);
 assert.match(F,/w\.DiarioCaixaReal&&ehBR\(tk\)&&!emb\?sec\('caixareal'/);
 assert.match(F,/if\(ehBR\(tk\)&&!emb\)w\.DiarioCaixaReal\?\.pintarFicha/);
});

test('abrir leva tudo ao Rankings (v1501: futuros, índices, moedas e cripto também); a folha só de reserva',()=>{
 assert.match(F,/function abrir\(tk,o\)\{/);
 assert.match(F,/if\(!\(o&&o\.folha\)&&w\.DiarioAnalisesPlus\?\.abrirFicha\)/);
 assert.doesNotMatch(F,/!futDe\(t\)&&w\.DiarioAnalisesPlus/);
 assert.match(F,/r\.then\(ok=>\{if\(!ok\)abrirFolha\(t\)\},\(\)=>abrirFolha\(t\)\)/);
 assert.match(A,/function abrirFicha\(tk\)\{/);
 assert.match(A,/if\(\/\^\[A-Z\]\{4\}\\d\{1,2\}\$\/\.test\(t\)\)return irFicha\(t,st\.fiis\?\.rows\?\.some\(x=>x\.ticker===t\)\?'fii':'ativo'\);/);
 assert.match(A,/FA_NAO_ACAO=\/\^\(IBOV\|/);
 assert.match(A,/if\(tipo==='us'\)\{if\(!\/\^\[A-Z\]\{1,5\}/);
 assert.match(A,/prepararBusca949,abrirFicha,/);
 /* volta para a tela de onde veio */
 assert.match(A,/function bcOrigem\(\)\{return st\.origem\?'<button type="button" class="ap-link" data-ap-origem>← Voltar<\/button>/);
 assert.match(A,/if\('apOrigem' in ds\)\{const o=st\.origem;st\.origem='';st\.tk='';faSoltar\(\);try\{w\.DiarioCommoditiesFicha\?\.soltar\?\.\(\)\}catch\{\}try\{w\.DiarioRotas\?\.navigate\?\.\(o\)\}catch\{\}return\}/);
});

test('sub-abas novas no detalhe: Técnico e risco, Eventos e notícias, Suas operações, antes de Empresa',()=>{
 assert.match(A,/const FA_SUBS=\[\['tec','Técnico e risco'\],\['ev','Eventos e notícias'\],\['ops','Suas operações'\]\]/);
 assert.match(A,/out\.splice\(i<0\?out\.length:i,0,\.\.\.FA_SUBS\)/);
 assert.strictEqual((A.match(/subsHtml\(faSubs\(subs\)\)/g)||[]).length,2);
 assert.match(A,/role="tablist">'\+subs\.map\(\(\[k,t\]\)=>'<button type="button" role="tab" aria-selected="'/);
 assert.strictEqual((A.match(/if\(FA_K\.has\(st\.sub\)&&faOk\(\)\)body=faSlot\(st\.sub\);/g)||[]).length,2);
 assert.strictEqual((A.match(/if\(st\.sub==='visao'\|\|st\.sub==='raiox'\|\|st\.sub==='div'\)body\+=faSlot\(st\.sub\);/g)||[]).length,2);
 assert.match(A,/full\.slice\(0,i\)\+subsHtml\(subs\)/);
 assert.match(A,/if\(faOk\(\)\)return viewFichaGeral\(st\.tk\);/);
});

test('o elemento da ficha é encaixado a cada desenho e a cotação não o recria',()=>{
 assert.match(A,/function faEncaixa\(el\)\{/);
 assert.match(A,/el\.innerHTML=html;el\._apHtml=html;faEncaixa\(el\);/);
 assert.match(A,/faEncaixa\(el\);calcRun\(/);
 assert.match(A,/x\.hasAttribute\('data-fa-host'\)&&y\.hasAttribute\('data-fa-slot'\)/);
 assert.match(A,/Date\.now\(\)-\(h\._em\|\|0\)>10\*60000/);
 assert.doesNotMatch(A.slice(A.indexOf('function faHost'),A.indexOf('function viewAtivo')),/supabase|setInterval/i);
});

test('botões da ficha no topo do detalhe e ações da ficha sem fechar a tela',()=>{
 assert.match(A,/data-fa-ir="pesq" data-fa-ir-tk="'\+t\+'">Pesquisa com IA/);
 assert.match(A,/data-fa-ir="estudos" data-fa-ir-tk="'\+t\+'">Meus estudos/);
 assert.strictEqual((A.match(/'\+faAcoes\(/g)||[]).length,6);
 assert.match(F,/const irx=e\.target\.closest\?\.\('\[data-fa-ir\]\[data-fa-ir-tk\]'\);/);
 assert.match(F,/if\(ir\)\{const tk=aberto,to=ir\.dataset\.faIr;if\(s\.id==='fa-sheet'\)fechar\(\);irAcao\(to,tk\);return\}/);
 /* Esc só fecha a folha; no Rankings não há o que fechar */
 assert.match(F,/if\(e\.key==='Escape'&&d\.getElementById\('fa-sheet'\)\)fechar\(\)/);
 /* Visão integrada: o atalho "Eventos" troca de sub-aba no Rankings */
 assert.match(R('src/intelligence/central-ui.js'),/ir\.closest\('\[data-fa-host\]'\)/);
});

test('Mercado: segurar uma cotação abre a ficha (tocar continua abrindo o gráfico rápido)',()=>{
 assert.match(F,/#cotbox \.cqr\[data-market-symbol\]/);
 assert.match(F,/String\(a\.getAttribute\('data-market-symbol'\)\|\|''\)\.split\(':'\)\.pop\(\)/);
 assert.match(F,/a\.closest\('#fa-sheet,\[data-fa-host\]'\)/);
});

test('estilo do detalhe em analises.css: uma aba por vez, tema claro e toque de 40px',()=>{
 for(const a of ['visao','raiox','div','fund','tec','ev','ops'])assert.ok(C.includes('#ap-root .fa-emb[data-fa-aba~="'+a+'"] .fa-sec[data-fa-aba="'+a+'"]'),a);
 assert.match(C,/#ap-root \.fa-emb button\{min-height:40px/);
 assert.match(C,/#ap-root \.fa-emb \.fa-vig input\{font-size:16px/);
 assert.match(C,/html\[data-v427-tema=claro\] #ap-root \.fa-emb \.fa-vig input/);
 assert.match(F,/'<section class="fa-sec'\+\(emb\?' ap-card':''\)\+'"/);
});

test('v1500 caixa real aberto na sub-aba: sem botão nem tela por cima, campos e selos iguais', () => {
  const fs = require('node:fs');
  const ap = fs.readFileSync(require('node:path').resolve(__dirname, '../src/analysis/analises-plus.js'), 'utf8');
  const cx = fs.readFileSync(require('node:path').resolve(__dirname, '../src/shared/caixa-real-v1496.js'), 'utf8');
  assert.equal((ap.match(/htmlFicha\((tk|r\.ticker),\{aberto:true\}\)/g) || []).length, 2, 'as duas sub-abas Caixa real pedem o modo aberto');
  assert.match(cx, /if \(o\?\.aberto\) return intro \+ `<div data-cxr-ficha="\$\{esc\(tk\)\}" data-cxr-aberto="1">/);
  assert.match(cx, /function abertoHtml\(est\)[\s\S]{0,200}corpoHtml\(est\)/, 'mesmo corpo da tela por cima');
  assert.match(cx, /function folhaHtml\(est\)[\s\S]{0,600}corpoHtml\(est\)/);
  assert.match(cx, /raizDe = \(el\) => \{ const r = el\?\.closest\?\.\('\.cxr-ov,\[data-cxr-aberto\]'\)/);
});
