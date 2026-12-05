'use strict';
// v1295 — Capital da mesa no Swing e nas Opções, liquidez mínima no Swing, curva de capital (backtest das encerradas)
// e opções do universo do Research na ponte do Profit.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const mem=new Map();
global.localStorage={getItem:k=>(mem.has(k)?mem.get(k):null),setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),clear:()=>mem.clear()};
const T=require('../src/analysis/research-teses-quant.js');
const KEY='diario-capital-operacional-v1295';

test('capital: padrão, limites e gravação local',()=>{
 mem.clear();
 const c=T.getCapitalOp();
 assert.equal(c.swing.capital,20000);assert.equal(c.swing.riscoPct,1);assert.equal(c.opcoes.riscoPct,5);assert.equal(c.liqMinSwing,20e6);
 T.setCapitalOp('swing.riscoPct',50);
 assert.equal(T.getCapitalOp().swing.riscoPct,5,'risco por operação limitado a 5%');
 T.setCapitalOp('liqMinSwing',50e6);
 assert.equal(T.getCapitalOp().liqMinSwing,50e6);
 assert.ok(JSON.parse(mem.get(KEY)).swing);
});

test('swing: tamanho pelo risco, teto por posição e caixa; US$ fica fora do R$',()=>{
 const abertas=[
  {id:'a',status:'ativa',market:'BR',criadaEm:'2026-11-01',originais:{entrada:10,stop:9.5}}, // risco 0,50
  {id:'b',status:'ativa',market:'BR',criadaEm:'2026-11-02',originais:{entrada:50,stop:49.9}}, // stop curto → teto
  {id:'c',status:'ativa',market:'US',criadaEm:'2026-11-03',originais:{entrada:100,stop:95}}
 ];
 const d=T.dimensionarSwing(abertas,{capital:20000,riscoPct:1,maxPosPct:20});
 const a=d.porId.get('a');
 assert.equal(a.qtd,400,'R$ 200 de risco ÷ R$ 0,50 = 400 ações (R$ 4.000 ≤ teto de R$ 4.000)');
 assert.equal(a.risco,200);
 const b=d.porId.get('b');
 assert.equal(b.qtd,80,'teto de 20% = R$ 4.000 ÷ R$ 50');
 assert.equal(b.limitante,'teto por posição');
 assert.equal(d.porId.get('c').qtd,0);
 assert.match(d.porId.get('c').motivo,/US\$/);
 assert.equal(d.alocado,8000);assert.equal(d.caixa,12000);
});

test('opções: verba por trava em lotes de 100 e débito como perda máxima',()=>{
 const d=T.dimensionarOpcoes([{id:'x',status:'ativa',debito:0.8,ganhoMax:1.2,criadaEm:'2026-11-01'},{id:'y',status:'ativa',debito:9,criadaEm:'2026-11-02'}],{capital:10000,riscoPct:5});
 assert.equal(d.porId.get('x').lotes,6,'R$ 500 ÷ R$ 80 por lote = 6 lotes');
 assert.equal(d.porId.get('x').alocado,480);
 assert.equal(d.porId.get('x').ganhoMax,720);
 assert.equal(d.porId.get('y').lotes,0);
 assert.match(d.porId.get('y').motivo,/1 lote custa R\$ 900/);
});

test('curva de capital: juros compostos, queda máxima, acerto, payoff e amostra pequena',()=>{
 const tr=[
  {ticker:'AAA3',market:'BR',resultadoR:2,encerradaEm:'2026-10-01'},
  {ticker:'BBB3',market:'BR',resultadoR:-1,encerradaEm:'2026-10-05'},
  {ticker:'CCC3',market:'BR',resultadoR:-1,encerradaEm:'2026-10-09'},
  {ticker:'DDD3',market:'BR',resultadoR:3,encerradaEm:'2026-10-12'},
  {ticker:'AAPL',market:'US',resultadoR:5,encerradaEm:'2026-10-13'}
 ];
 const c=T.curvaCapital(tr,10000,1,'swing');
 assert.equal(c.n,4,'operação em US$ não entra na curva em R$');
 assert.equal(c.excluidasUsd,1);
 // 10000 → +200 → 10200 → −102 → 10098 → −100,98 → 9997,02 → +299,91 → 10296,93
 assert.equal(c.capitalFinal,10296.93);
 assert.equal(c.maxPerdasSeguidas,2);
 assert.equal(c.acertoPct,50);
 assert.ok(Math.abs(c.maxDrawdownPct-1.99)<0.01);
 assert.equal(c.amostraPequena,true);
 assert.equal(c.pontos.length,5);
 const o=T.curvaCapital([{ticker:'PETR4',retornoPct:100},{ticker:'VALE3',retornoPct:-100}],10000,5,'opcoes');
 assert.equal(o.capitalFinal,9975,'+500 depois −512,50 (5% de 10.500)');
 assert.match(T.svgCurvaCapital(o),/role="img" aria-label="Curva de capital/);
});

test('encerradas: forward + teses sem forward, em ordem de saída; opções só encerradas',()=>{
 const sw=T.swingEncerradas(
  [{id:'t1',status:'stopada',ticker:'X',resultadoR:-1,encerradaEm:'2026-10-03',originais:{entrada:10}},{id:'t2',status:'ativa',ticker:'Y'}],
  [{teseId:'t9',status:'encerrada',ticker:'Z',resultadoR:2,encerradaEm:'2026-10-01'}]
 );
 assert.deepEqual(sw.map(x=>x.ticker),['Z','X']);
 const op=T.opcoesEncerradas([{status:'encerrada',ticker:'A',retornoPct:10,encerradaEm:'2026-10-02'},{status:'ativa',ticker:'B',retornoPct:5}]);
 assert.deepEqual(op.map(x=>x.ticker),['A']);
});

test('swing: liquidez mínima escolhida pelo usuário barra empresa sem volume',()=>{
 const src=fs.readFileSync('src/analysis/research-teses-quant.js','utf8');
 assert.match(src,/const liqMin=Math\.max\(3e6,N\(opts\.liqMinSwing\)\?\?getCapitalOp\(\)\.liqMinSwing\)/);
 assert.equal((src.match(/a\.liquidez>=liqMin/g)||[]).length,2,'compra e venda usam o mesmo mínimo');
 assert.match(src,/data-rtq-liqmin/);
 assert.match(src,/aria-pressed="'\+\(cfgAll\.liqMinSwing===v\)/);
});

test('PDF: seção de encerradas com desempenho, curva e aviso de amostra',()=>{
 const src=fs.readFileSync('src/analysis/research-teses-quant.js','utf8');
 assert.match(src,/OPERACOES ENCERRADAS \| DESEMPENHO E BACKTEST/);
 assert.match(src,/CURVA DE CAPITAL \(R\$\)/);
 assert.match(src,/Amostra pequena \('\+c\.n\+' operacoes; menos de 30\)/);
});

test('ponte: opções do universo do Research, com ritmo e limite de escritas no D1',()=>{
 const p=fs.readFileSync('bridge-profit/ponte_profit_cloudflare.py','utf8');
 assert.match(p,/^MAX_ATIVOS_OPCOES = 180\b/m);
 assert.match(p,/^SERIES_POR_ATIVO_EXT = 4\b/m);
 assert.match(p,/^INTERVALO_OPCOES_EXT_S = 600\.0/m);
 assert.match(p,/def universo_opcoes_research\(\)/);
 assert.match(p,/for idx, ativo in enumerate\(universo_opcoes_research\(\)\)/);
 assert.match(p,/escolhidas = \[c for c in filtradas if c\[0\] > 0\]\[:SERIES_POR_ATIVO_EXT\]/);
 assert.match(p,/agora - grade_ext_ts\.get\(g\["ativo"\], 0\.0\) >= INTERVALO_OPCOES_EXT_S/);
 assert.match(p,/int\(cache\.get\("ver"\) or 0\) >= OPCOES_CACHE_VER/);
});
