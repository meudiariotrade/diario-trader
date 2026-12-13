// v1531 — motor central de indicadores: mesma série => mesmos IFR/RVOL/OBV em todos os módulos.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const IC=require('../src/shared/indicadores-centrais-v1531.js');
const ENG=require('../src/analysis/tecnico-engine.js');

/* ---------- utilitários ---------- */
const DIA=86400;
function serie(n,{t0=Date.UTC(2025,0,1)/1000,volume=i=>1000+(i*37)%500}={}){
 const rows=[];let p=40;
 for(let i=0;i<n;i++){p=40+8*Math.sin(i/15)+i*0.01+Math.sin(i*1.7);rows.push([t0+i*DIA,p,p+0.6,p-0.6,p+0.1*Math.cos(i),volume(i)]);}
 return rows;
}
function moduleAt(file,extra={}){
 const src=fs.readFileSync(__dirname+'/../supabase/functions/pesquisa/'+file,'utf8').replace(/^import .*;\s*$/gm,'').replace(/export /g,'');
 const ctx={console,URL,Date,Intl,JSON,Math,Map,Set,Array,Number,String,Object,Error,AbortSignal,Response,Request,...extra};
 vm.createContext(ctx);vm.runInContext(stripTypeScriptTypes(src,{mode:'transform'}),ctx);return ctx;
}
const conta=fs.readFileSync(__dirname+'/../src/domains/core/07-conta-e-integracoes.js','utf8');
const pick=n=>{const i=conta.indexOf('function '+n+'(');let d=0,j=conta.indexOf('{',i);for(;j<conta.length;j++){if(conta[j]=='{')d++;else if(conta[j]=='}'){d--;if(!d)break;}}return conta.slice(i,j+1);};
function dossieCtx(comCentral=true){
 const ctx={};vm.createContext(ctx);if(comCentral)ctx.DiarioIndicadoresCentrais=IC;
 vm.runInContext(['aureaObvV1051','aureaZigZagV1051','aureaDossieCalcV1048','aureaDossieTextoV1048'].map(pick).join('\n'),ctx);return ctx;
}
const cutlerAntigo=c=>{let g=0,l=0;for(let i=c.length-14;i<c.length;i++){const d=c[i]-c[i-1];if(d>0)g+=d;else l-=d;}return l===0?100:100-100/(1+g/l);};
// IFR de Wilder escrito de forma independente (médias de ganho/perda guardadas em vetores), para conferir o motor.
function wilderReferencia(closes,n){
 const ganho=[],perda=[];for(let i=1;i<closes.length;i++){const d=closes[i]-closes[i-1];ganho.push(d>0?d:0);perda.push(d<0?-d:0);}
 const mg=[ganho.slice(0,n).reduce((a,b)=>a+b)/n],ml=[perda.slice(0,n).reduce((a,b)=>a+b)/n];
 for(let i=n;i<ganho.length;i++){mg.push((mg.at(-1)*(n-1)+ganho[i])/n);ml.push((ml.at(-1)*(n-1)+perda[i])/n);}
 const rs=mg.at(-1)/ml.at(-1);return ml.at(-1)===0?100:100-100/(1+rs);
}

/* ---------- A: mesma série, mesmo número em todos os módulos ---------- */
test('A: IFR, RVOL e OBV iguais no motor central, tecnico-engine, pesquisa e dossiê do chat',()=>{
 const rows=serie(300),closes=rows.map(r=>r[4]);
 const pk=IC.pacote(rows,{ativo:'PRIO3',fonte:'teste',agora:'2026-12-13T12:00:00Z'});
 assert.equal(pk.parcial,false);
 const engRsi=ENG.rsi(ENG.normalize(rows));
 const tec=moduleAt('tecnico.ts',{DiarioIndicadoresCentrais:IC});
 const tecSemCentral=moduleAt('tecnico.ts');
 const est=moduleAt('estrutura.ts',{DiarioIndicadoresCentrais:IC});
 const d=dossieCtx().aureaDossieCalcV1048('PRIO3',rows,'teste');
 const v=[pk.ifr.valor,engRsi,tec.ifr(closes),tecSemCentral.ifr(closes),est.B(rows),d.ifr14,wilderReferencia(closes,14)];
 for(const x of v)assert.ok(Math.abs(x-v[0])<=0.01,'IFR divergente: '+v.join(' | '));
 // RVOL e OBV: motor de estratégia (one) vs central vs dossiê
 const uno=ENG.one(rows,1,{});
 assert.equal(uno.valid,true);
 assert.ok(Math.abs(uno.metrics.rvol-pk.rvol.valor)<=0.01,'RVOL '+uno.metrics.rvol+' x '+pk.rvol.valor);
 assert.ok(Math.abs(d.rvol.valor-pk.rvol.valor)<=0.01);
 const obvEng=ENG.obv(ENG.normalize(rows)).at(-1);
 assert.equal(pk.obv.ultimo,obvEng);assert.equal(d.obv.ultimo,obvEng);assert.equal(Math.round(uno.metrics.obv),Math.round(obvEng));
 // pesquisa: estudo() usa o mesmo IFR e traz o pacote com a mesma assinatura da série
 const e=est.estudo(rows,[],{ativo:'PRIO3',fonte:'teste'});
 assert.ok(Math.abs(e.rsi-pk.ifr.valor)<=0.01);assert.equal(e.central.assinatura,pk.assinatura);
 assert.equal(d.pacote_v1531.assinatura,pk.assinatura);
 // sem o motor central o dossiê continua calculando IFR de Wilder (fallback local)
 const dSem=dossieCtx(false).aureaDossieCalcV1048('PRIO3',rows,'teste');
 assert.ok(Math.abs(dSem.ifr14-pk.ifr.valor)<=0.01);assert.equal(dSem.pacote_v1531,null);
});

/* ---------- B: Wilder contra referência, candle aberto x fechado, histórico insuficiente ---------- */
test('B: IFR de Wilder confere com cálculo à mão e com referência independente',()=>{
 // n=2, fechamentos 10,12,11,13,12: deltas +2,−1,+2,−1. Semente (+2,0)/2=1 e (0,1)/2=0,5; depois Wilder (n−1=1).
 //  d3=+2: ganho=(1·1+2)/2=1,5 perda=(0,5·1+0)/2=0,25  | d4=−1: ganho=1,5/2=0,75 perda=(0,25+1)/2=0,625 → RS=1,2 → 54,5454…
 const barras=[10,12,11,13,12].map((c,i)=>[Date.UTC(2025,0,1+i)/1000,c,c+.1,c-.1,c,100]);
 const r=IC.rsiWilder(barras,2);
 assert.ok(Math.abs(r.valor-100+100/2.2)<1e-9,String(r.valor));assert.ok(Math.abs(r.valor-54.5454545454)<1e-6);
 assert.equal(r.periodo,2);assert.match(r.metodo,/Wilder/);
 const closes=serie(120).map(x=>x[4]),ref=wilderReferencia(closes,14);
 assert.ok(Math.abs(IC.rsiWilder(serie(120),14).valor-ref)<1e-9);
 const s=IC.rsiWilder(serie(120),14,{serie:true}).serie;assert.equal(s[13],null);assert.ok(Number.isFinite(s[14]));
 assert.equal(IC.rsiWilder([[1,1,1,1,1,1]],14).valor,null);
});
test('B: candle do dia aberto fica fora por padrão e é rotulado quando incluído; B3 18:00 BRT e EUA 16:00 ET',()=>{
 const base=serie(40,{t0:Date.UTC(2026,10,2,13)/1000});            // 2026-11-02 … barras diárias às 13:00 UTC
 const ultimaData=new Date(base.at(-1)[0]*1000).toISOString().slice(0,10);
 const hojeAberto=ultimaData+'T15:00:00Z';                          // 12:00 BRT / 10:00 ET  → pregão aberto
 const hojeFechado=ultimaData+'T22:30:00Z';                         // 19:30 BRT / 17:30 ET  → fechado
 const aberto=IC.velas(base,{ativo:'PETR4',agora:hojeAberto}),fechado=IC.velas(base,{ativo:'PETR4',agora:hojeFechado});
 assert.equal(aberto.parcial,true);assert.equal(aberto.barras.at(-1).parcial,true);assert.equal(aberto.ultimaFechada,38);
 assert.equal(fechado.parcial,false);assert.equal(fechado.ultimaFechada,39);
 // B3 às 17:00 BRT (20:00Z) ainda aberto; EUA às 17:00 ET (22:00Z) já fechado
 assert.equal(IC.velas(base,{ativo:'PETR4',agora:ultimaData+'T20:00:00Z'}).parcial,true);
 assert.equal(IC.velas(base,{ativo:'AAPL',agora:ultimaData+'T20:00:00Z'}).parcial,true);   // 15:00 ET: aberto
 assert.equal(IC.velas(base,{ativo:'AAPL',agora:ultimaData+'T22:00:00Z'}).parcial,false);  // 17:00 ET: fechado
 // flags explícitas
 assert.equal(IC.velas(base,{ativo:'PETR4',agora:hojeFechado,mercadoAberto:true}).parcial,true);
 assert.equal(IC.velas(base,{ativo:'PETR4',agora:hojeAberto,mercadoAberto:false}).parcial,false);
 assert.equal(IC.velas(base,{ativo:'PETR4',agora:hojeFechado,fechamentoMercado:'23:00'}).parcial,true);
 // IFR: padrão exclui a parcial; usarParcial inclui e rotula
 const fora=IC.rsiWilder(aberto,5),dentro=IC.rsiWilder(aberto,5,{usarParcial:true}),ref=IC.rsiWilder(fechado.barras.slice(0,-1),5);
 assert.equal(fora.candle,'fechado');assert.equal(dentro.candle,'parcial');
 assert.equal(fora.valor,ref.valor);assert.notEqual(dentro.valor,fora.valor);assert.equal(fora.barras_usadas,39);assert.equal(dentro.barras_usadas,40);
 assert.equal(fora.data_referencia,aberto.barras[38].data);
});
test('B: histórico insuficiente devolve null + motivo (sem inventar número)',()=>{
 const r=IC.rsiWilder(serie(20),14);assert.equal(r.valor,null);assert.match(r.motivo,/insuficiente.*29/);
 assert.equal(IC.rsiWilder(serie(29),14).valor!==null,true);
 assert.equal(IC.rvol(serie(15)).valor,null);assert.match(IC.rvol(serie(15)).motivo,/insuficiente/);
 assert.equal(IC.atrWilder(serie(10)).valor,null);assert.equal(IC.sma(serie(10),20).valor,null);
 const pk=IC.pacote(serie(20),{ativo:'X',agora:'2026-12-13T12:00:00Z'});assert.equal(pk.ifr.valor,null);assert.ok(pk.ifr.motivo);
});

/* ---------- C: RVOL explícito ---------- */
test('C: RVOL = volume da última barra FECHADA ÷ média das 20 barras anteriores; parcial fora por padrão',()=>{
 const vols=[...Array(20).fill(100),250];               // 21 barras fechadas: referência = 250, janela = 20 de 100
 const t0=Date.UTC(2026,10,2,13)/1000;
 const rows=vols.map((v,i)=>[t0+i*DIA,10,10.5,9.5,10+(i%2?.2:-.2),v]);
 const hojeData=new Date((t0+21*DIA)*1000).toISOString().slice(0,10);
 rows.push([t0+21*DIA,10,10.5,9.5,10.1,40]);            // barra do dia, aberta, 40 de volume até agora
 const v=IC.velas(rows,{ativo:'PETR4',agora:hojeData+'T15:00:00Z'});
 assert.equal(v.parcial,true);
 const r=IC.rvol(v);
 assert.equal(r.numerador,250);assert.equal(r.denominador,100);assert.equal(r.valor,2.5);
 assert.equal(r.janela.n,20);assert.equal(r.janela.de,v.barras[0].data);assert.equal(r.janela.ate,v.barras[19].data);
 assert.equal(r.barra_referencia.data,v.barras[20].data);assert.equal(r.candle,'fechado');
 const p=IC.rvol(v,{usarParcial:true});          // referência = barra aberta; janela = 20 anteriores (1..20)
 assert.equal(p.candle,'parcial');assert.equal(p.numerador,40);assert.equal(p.denominador,(19*100+250)/20);
 assert.equal(p.janela.de,v.barras[1].data);assert.match(p.aviso,/parcial/);
 assert.ok(Math.abs(p.valor-40/107.5)<1e-12);
 // comportamento antigo (barra aberta no numerador) era 40/média(21 anteriores ao último) ≠ 2,5: a parcial distorcia o RVOL
 const oldStyle=40/(vols.slice(-20).reduce((a,b)=>a+b)/20);assert.ok(oldStyle<0.4);
 // financeiro é estimado e rotulado
 const vol=IC.volume(v);assert.equal(vol.negociado,250);assert.equal(vol.financeiro_estimado,250*v.barras[20].c);assert.match(vol.metodo,/ESTIMADO/);
});

/* ---------- D: OBV ---------- */
test('D: OBV é uma série só, iniciada na primeira barra recebida, igual no dossiê e no motor',()=>{
 const rows=serie(260);const nb=ENG.normalize(rows);
 const o=IC.obv(rows);
 assert.equal(o.serie.length,260);assert.equal(o.serie[0],0);assert.equal(o.inicio,new Date(rows[0][0]*1000).toISOString().slice(0,10));
 assert.deepEqual(o.serie,ENG.obv(nb));
 const ctx=dossieCtx();
 const bars=rows.map(r=>({t:r[0]*1000,date:new Date(r[0]*1000).toISOString().slice(0,10),o:r[1],h:r[2],l:r[3],c:r[4],v:r[5]}));
 assert.deepEqual([...ctx.aureaObvV1051(bars)],o.serie);
 assert.deepEqual([...dossieCtx(false).aureaObvV1051(bars)],o.serie);   // fallback local = mesma definição
 const d=ctx.aureaDossieCalcV1048('PRIO3',rows,'teste');
 assert.equal(d.obv.inicio,o.inicio);assert.equal(d.obv.ultimo,o.ultimo);
 // recorte diferente => início diferente, declarado (nunca misturar janelas sem dizer)
 const o160=IC.obv(rows.slice(-160));assert.notEqual(o160.inicio,o.inicio);assert.equal(o160.serie[0],0);
 assert.match(ctx.aureaDossieTextoV1048(d),/OBV .* \(acumulado desde 2025-01-01/);
});

/* ---------- E: Fibonacci ---------- */
function perna(ondas,{espelho=false}={}){
 const pts=[];for(let i=0;i<ondas.length-1;i++){const [i0,p0]=ondas[i],[i1,p1]=ondas[i+1];for(let k=i0;k<i1;k++)pts.push(p0+(p1-p0)*(k-i0)/(i1-i0));}
 pts.push(ondas.at(-1)[1]);
 return pts.map((c0,i)=>{const c=espelho?250-c0:c0;return [Date.UTC(2025,0,1+i)/1000,c,c+.5,c-.5,c,1000];});
}
const aprox=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m||'')+' '+a+' ≠ '+b);
test('E: Fibonacci de alta — âncoras A/B/C, fórmulas e confirmação só após fechamento além de B',()=>{
 const rows=perna([[0,110],[30,100],[60,140],[80,125],[109,135]]);
 const f=IC.fibonacci(rows,undefined,{dir:'alta',timeframe:'1d'});
 assert.equal(f.disponivel,true);assert.equal(f.direcao,'alta');assert.equal(f.timeframe,'1d');
 const A=99.5,B=140.5,C=124.5,L=B-A;
 aprox(f.ancoras.A.preco,A,'A');aprox(f.ancoras.B.preco,B,'B');aprox(f.ancoras.C.preco,C,'C');
 assert.equal(f.ancoras.A.data,'2025-01-31');assert.equal(f.ancoras.B.data,'2025-03-02');assert.equal(f.ancoras.C.data,'2025-03-22');
 assert.match(f.ancoras.A.base,/pavio \(mínima\)/);assert.match(f.ancoras.B.base,/pavio \(máxima\)/);
 const ret=r=>f.retracoes.find(x=>Math.abs(x.razao-r)<1e-9),ext=r=>f.extensoes.find(x=>Math.abs(x.razao-r)<1e-9),pro=r=>f.projecoes.find(x=>Math.abs(x.razao-r)<1e-9);
 aprox(ret(.618).preco,B-L*.618,'retração 61,8%');aprox(ret(.382).preco,B-L*.382);aprox(ret(.5).preco,B-L*.5);
 aprox(ext(1.272).preco,B+L*.272,'extensão 127,2%');aprox(ext(1.618).preco,B+L*.618);
 aprox(pro(1).preco,C+L,'projeção 100%');aprox(pro(1.618).preco,C+L*1.618);aprox(pro(.618).preco,C+L*.618);
 assert.equal(ret(.618).tipo,'retração');assert.equal(ext(1.272).tipo,'extensão');assert.equal(pro(1).tipo,'projeção');
 assert.match(ret(.618).formula,/B − ΔAB × 0,618 = 140,50 − 41,00 × 0,618 = 115,16/);assert.match(pro(1).formula,/124,50 \+ 41,00 × 1,000 = 165,50/);
 // sem fechamento além de B: projeção NÃO confirmada, sem evidência inventada
 assert.equal(f.projecao_confirmada,null);assert.equal(f.estado,'potencial');
 assert.match(f.confirmacao,/fechamento acima de B/);assert.match(f.invalidacao,/abaixo de C/);
 // padrão (sem dir) e sem estrutura de Dow definida: perna mais recente (a correção de baixa 140→125)
 assert.equal(IC.fibonacci(rows).direcao,'baixa');
 // rompimento: primeiro fechamento > B passa a ser a evidência
 const maior=perna([[0,110],[30,100],[60,140],[80,125],[109,135],[130,150]]);
 const f2=IC.fibonacci(maior,undefined,{dir:'alta'});
 const idx=maior.findIndex((r,i)=>i>80&&r[4]>B);
 assert.equal(f2.projecao_confirmada.data,new Date(maior[idx][0]*1000).toISOString().slice(0,10));aprox(f2.projecao_confirmada.fechamento,maior[idx][4]);
 assert.equal(f2.estado,'projecao_confirmada');aprox(f2.ancoras.C.preco,C,'C não muda após o rompimento');
 // barra parcial final não vira confirmação: última barra rompe B mas está aberta
 const parcial=maior.slice(0,idx+1);const hoje=new Date(parcial.at(-1)[0]*1000).toISOString().slice(0,10);
 const vp=IC.velas(parcial,{ativo:'PETR4',agora:hoje+'T15:00:00Z'});
 assert.equal(vp.parcial,true);assert.equal(IC.fibonacci(vp,undefined,{dir:'alta'}).projecao_confirmada,null);
});
test('E: Fibonacci de baixa (espelho) — retração B+(A−B)·r e projeção C−|B−A|·r',()=>{
 const rows=perna([[0,110],[30,100],[60,140],[80,125],[109,135]],{espelho:true});
 const f=IC.fibonacci(rows,undefined,{dir:'baixa'});
 assert.equal(f.direcao,'baixa');
 const A=150.5,B=109.5,C=125.5,L=A-B;
 aprox(f.ancoras.A.preco,A);aprox(f.ancoras.B.preco,B);aprox(f.ancoras.C.preco,C);
 assert.match(f.ancoras.A.base,/pavio \(máxima\)/);assert.match(f.ancoras.B.base,/pavio \(mínima\)/);
 aprox(f.retracoes.find(x=>x.razao===.618).preco,B+L*.618,'retração baixa');
 aprox(f.extensoes.find(x=>x.razao===1.272).preco,B-L*.272);
 aprox(f.projecoes.find(x=>x.razao===1).preco,C-L,'projeção 100% baixa');aprox(f.projecoes.find(x=>x.razao===1.618).preco,C-L*1.618);
 assert.match(f.confirmacao,/fechamento abaixo de B/);assert.equal(f.projecao_confirmada,null);
 // origem perdida invalida a perna: correção ultrapassa A
 const invalida=perna([[0,110],[30,100],[60,140],[80,95],[109,100]]);
 const g=IC.fibonacci(invalida,undefined,{dir:'alta'});assert.equal(g.disponivel,false);assert.match(g.motivo,/invalidada|Sem perna/);
 // texto rotulado traz âncoras e fórmulas
 const tx=IC.fibonacciTexto(f);assert.match(tx,/A 150,50 em 2025-01-31 \(pavio \(máxima\)\)/);assert.match(tx,/projeção 100% = 84,50 \[C − ΔAB × 1,000/);
});
test('E: pivôs e estrutura de Dow (HH/HL/LH/LL) com confirmação por barras fechadas',()=>{
 const rows=perna([[0,100],[20,120],[40,110],[60,130],[80,118],[100,135]]);
 const ps=IC.pivos(rows,{k:2});
 assert.deepEqual(ps.map(p=>p.tipo),['topo','fundo','topo','fundo']);assert.ok(ps.every(p=>p.confirmado&&/barras/.test(p.criterio)));
 const es=IC.estrutura(ps);assert.deepEqual(es.rotulos.map(r=>r.rotulo),['HH','HL']);assert.equal(es.tendencia,'alta');
 const baixa=IC.estrutura(IC.pivos(perna([[0,100],[20,120],[40,110],[60,130],[80,118],[100,135]],{espelho:true}),{k:2}));
 assert.equal(baixa.tendencia,'baixa');
 const cand=IC.pivos(rows.slice(0,89),{k:2,incluirCandidatos:true});assert.ok(cand.every(p=>typeof p.confirmado==='boolean'));
 const t=IC.tendencias(serie(400,{t0:Date.UTC(2024,0,1)/1000}),{agora:'2026-12-13T12:00:00Z'});
 assert.deepEqual(t.hierarquia,['mensal','semanal','diaria']);assert.ok(t.explicacao.length>10);assert.ok(t.diaria.barras_fechadas>0);
 assert.equal(IC.agregar(serie(40,{t0:Date.UTC(2026,10,2,13)/1000}),'semanal',{agora:'2026-12-13T12:00:00Z'}).at(-1).parcial,false);
});

/* ---------- validador ---------- */
test('validar: os cinco status, sem escolher vencedor',()=>{
 const L=(modulo,indicador,valor,extra={})=>({modulo,indicador,valor,timeframe:'1d',data_referencia:'2026-12-11',candle:'fechado',fonte:'Yahoo',...extra});
 const r=IC.validar([
  L('central','IFR14',41.68),L('dossiê','IFR14',41.68),                                  // CONFIRMADO
  L('central','OBV',1000),L('engine','OBV',1500),                                        // DIVERGENTE
  L('central','RVOL',1.2),                                                               // NÃO VERIFICÁVEL (uma fonte)
  L('central','MM20',10),L('livermore','MM20',10,{candle:'parcial'}),                    // DADO PARCIAL
  L('central','preço',20),L('pesquisa','preço',20.3,{data_referencia:'2026-12-10'}),     // DADO DESATUALIZADO
  L('central','MM50',9),L('engine','MM50',9,{timeframe:'1wk'}),                          // NÃO VERIFICÁVEL (timeframes diferentes)
 ]);
 const s=k=>r.indicadores[k].status;
 assert.equal(s('IFR14'),'CONFIRMADO');assert.equal(s('OBV'),'DIVERGENTE');assert.equal(s('RVOL'),'NÃO VERIFICÁVEL');
 assert.equal(s('MM20'),'DADO PARCIAL');assert.equal(s('preço'),'DADO DESATUALIZADO');assert.equal(s('MM50'),'NÃO VERIFICÁVEL');
 assert.match(r.indicadores.OBV.explicacao,/central = 1000.*engine = 1500.*Nenhum foi escolhido/);
 assert.equal(r.tudo_confirmado,false);assert.equal(r.resumo['DIVERGENTE'],1);assert.equal(r.resumo['DADO PARCIAL'],1);
 // 33,1 contra 41,68 (mesma data/timeframe) é DIVERGENTE, nunca "o certo é um deles"
 const d=IC.validar([L('chat/dossiê','IFR14',33.1),L('engine','IFR14',41.68)]);assert.equal(d.indicadores.IFR14.status,'DIVERGENTE');
 assert.ok(!('vencedor' in d.indicadores.IFR14)&&!('valor_correto' in d.indicadores.IFR14));
 // tolerância configurável, Fibonacci (objeto A/B) e timeframe/data como indicadores
 assert.equal(IC.validar([L('a','IFR14',41.60),L('b','IFR14',41.68)],{tolerancias:{ifr:.1}}).indicadores.IFR14.status,'CONFIRMADO');
 assert.equal(IC.validar([L('a','Fibonacci A/B',{A:99.5,B:140.5}),L('b','Fibonacci A/B',{A:99.5,B:140.5})]).indicadores['Fibonacci A/B'].status,'CONFIRMADO');
 assert.equal(IC.validar([L('a','Fibonacci A/B',{A:99.5,B:140.5}),L('b','Fibonacci A/B',{A:99.5,B:141})]).indicadores['Fibonacci A/B'].status,'DIVERGENTE');
 assert.equal(IC.validar([L('a','timeframe','1d'),L('b','timeframe','1wk')]).indicadores.timeframe.status,'DIVERGENTE');
 assert.equal(IC.validar([L('a','data_referencia','2026-12-11'),L('b','data_referencia','2026-12-09')]).indicadores.data_referencia.status,'DADO DESATUALIZADO');
});

/* ---------- integrações ---------- */
test('tecnico-engine: closedValidated só quando a última barra foi verificada como fechada',()=>{
 const rows=serie(300,{t0:Date.UTC(2025,0,1)/1000}),hoje=new Date(rows.at(-1)[0]*1000).toISOString().slice(0,10);
 // série antiga (última barra bem antes de "agora"): fechada e verificada
 const velho=ENG.one(rows,1,{agora:Date.UTC(2026,11,13)});assert.equal(velho.closedValidated,true);assert.equal(velho.candleMode,'fechado_referencia');
 // última barra é do dia corrente (sem motor central): não verificada
 const igual=ENG.one(rows,1,{agora:rows.at(-1)[0]*1000+3600e3});
 assert.equal(igual.closedValidated,false);assert.equal(igual.candleMode,'ultimo_candle_nao_verificado');assert.equal(igual.metrics.rvolCandle,'ultimo_candle_nao_verificado');
 // chamador declara fechada / descarta a em formação
 assert.equal(ENG.one(rows,1,{agora:rows.at(-1)[0]*1000+3600e3,ultimaBarraFechada:true}).closedValidated,true);
 assert.equal(ENG.one(rows,1,{dropLastForming:true,agora:rows.at(-1)[0]*1000+3600e3}).candleMode,'fechado_estrito');
 // pesquisa: com o motor central carregado a mesma série decide pelo horário do mercado (B3 18:00)
 globalThis.DiarioIndicadoresCentrais=IC;
 try{
  const aberto=ENG.one(rows,1,{ativo:'PETR4',agora:hoje+'T15:00:00Z'}),fechado=ENG.one(rows,1,{ativo:'PETR4',agora:hoje+'T22:00:00Z'});
  assert.equal(aberto.closedValidated,false);assert.equal(fechado.closedValidated,true);
 }finally{delete globalThis.DiarioIndicadoresCentrais;}
});
test('pesquisa: relatório TÉCNICO rotula níveis de Fibonacci com âncoras, tipo, timeframe e fórmula; avisa candle parcial',()=>{
 const rows=perna([[0,110],[30,100],[60,140],[80,125],[109,135]]).map(r=>[r[0]+400*DIA,...r.slice(1)]);
 const est=moduleAt('estrutura.ts',{DiarioIndicadoresCentrais:IC}),rel=moduleAt('relatorio.ts',{DiarioIndicadoresCentrais:IC});
 const e=est.estudo(rows,[],{ativo:'PETR4',fonte:'teste'});
 assert.equal(e.tech.fiboCentral.disponivel,true);assert.match(e.tech.perna.origem,/motor central/);
 const md=rel.ativoMd('TECNICO',{ticker:'PETR4',nome:'Teste',mercado:'B3',etf:false,moeda:'BRL',preco:135},{estudo:e});
 assert.match(md,/Fibonacci do motor central \(âncoras A\/B\/C\)/);assert.match(md,/retração \| 61,8% \| R\$ 134,39 \| B \+ ΔAB × 0,618 = 124,50 \+ 16,00 × 0,618/);
 assert.match(md,/projeção \| 100%/);assert.match(md,/pavio \(mínima\)/);assert.match(md,/IFR 14 \(Wilder/);
 // sem perna confirmada, o relatório diz que é referência aritmética da janela (não inventa âncora)
 const plano=Array.from({length:120},(_,i)=>[Date.UTC(2025,0,1+i)/1000,100,100.5,99.5,100+(i%2?.1:-.1),1000]);
 const e2=est.estudo(plano,[],{ativo:'PETR4',fonte:'teste'});assert.ok(/janela aritmética/.test(e2.tech.perna.origem));
});

/* ---------- investigação 33,1 × 41,68 ---------- */
test('IFR 33,1 (dossiê antigo, média simples dos 14 últimos deltas) × 41,68 (Wilder): como divergem',()=>{
 // Não foi possível baixar os candles reais de PRIO3 (sem rede): esta é a explicação por construção, não a série real.
 // Cutler (antigo): IFR só dos 14 últimos deltas. Wilder: memória longa (semente + suavização RMA), como Profit/TradingView.
 // Quando a série vinha em forte queda e os últimos 14 pregões foram mistos, Cutler cai (poucas altas na janela)
 // enquanto Wilder ainda carrega o histórico anterior e fica mais alto — exatamente o sentido da diferença 33,1 → 41,68.
 const closes=[];let p=60;for(let i=0;i<200;i++){p+=i<150?-0.25*(1+Math.sin(i)):0.25*Math.sin(i*.9);closes.push(p);}
 for(const d of [-.4,.5,-.9,-.3,.2,-.8,-.5,.3,-.7,-.2,.1,-.6,-.4,.2])closes.push(closes.at(-1)+d);
 const rows=closes.map((c,i)=>[Date.UTC(2025,0,1+i)/1000,c,c+.3,c-.3,c,1000]);
 const wilder=IC.rsiWilder(rows,14).valor,cutler=cutlerAntigo(closes);
 assert.ok(Math.abs(wilder-wilderReferencia(closes,14))<1e-9);
 assert.ok(Math.abs(wilder-cutler)>1,'Cutler '+cutler.toFixed(2)+' x Wilder '+wilder.toFixed(2));
 // o dossiê atual devolve o valor de Wilder, não o antigo
 const d=dossieCtx().aureaDossieCalcV1048('PRIO3',rows,'teste');
 assert.ok(Math.abs(d.ifr14-wilder)<=0.01);assert.ok(Math.abs(d.ifr14-cutler)>1);
 // texto do dossiê declara método/período/timeframe/fonte/horário
 const tx=dossieCtx().aureaDossieTextoV1048(d);
 assert.match(tx,/IFR14 [\d,]+ \(IFR de Wilder, 14 períodos, diário/);assert.match(tx,/Fonte dos candles: teste, timeframe 1d, consultado em \d{4}-/);assert.match(tx,/Assinatura da série ic1531-/);
});
test('dossiê com candle do dia parcial: indicadores só com barras fechadas e aviso no texto',()=>{
 // barra do dia corrente (UTC) com o relógio real: força parcial por flag explícita no motor via mercadoAberto
 const t0=Math.floor(Date.now()/1000/DIA)*DIA-259*DIA;
 const rows=serie(260,{t0});const hoje=new Date(rows.at(-1)[0]*1000).toISOString().slice(0,10);
 const velas=IC.velas(rows,{ativo:'PETR4',mercadoAberto:true,agora:hoje+'T15:00:00Z'});
 assert.equal(velas.parcial,true);
 // mesmo motor, com o relógio fixado em "pregão aberto" (o dossiê usa Date.now() por padrão)
 const ctx=dossieCtx();ctx.DiarioIndicadoresCentrais={...IC,velas:(c,o)=>IC.velas(c,{...o,agora:hoje+'T15:00:00Z'})};
 const d=ctx.aureaDossieCalcV1048('PETR4',rows,'teste');
 assert.equal(d.candle_parcial,true);assert.equal(d.ultimo_preco_parcial.data,hoje);
 assert.equal(d.data,new Date(rows.at(-2)[0]*1000).toISOString().slice(0,10));
 const txt=ctx.aureaDossieTextoV1048(d);assert.match(txt,/CANDLE DO DIA PARCIAL/);assert.match(txt,/usam só candles fechados/);
 assert.equal(d.rvol.data,d.data);
});
