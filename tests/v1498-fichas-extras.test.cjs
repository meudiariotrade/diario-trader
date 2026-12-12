'use strict';
/* v1498 — Fichas extras B3: códigos antigos → atuais, ITR 12 meses, dívida, free float, acionistas,
   remuneração, assembleias e bancos (Bacen IF.data). Fontes públicas, JSON no GitHub, sem Supabase. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const vm=require('vm');
const R=f=>fs.readFileSync(f,'utf8');
const F=require('../scripts/fichas-extras-br.cjs');
const C='11.111.111/0001-11',CN='11111111000111';

test('códigos: mesmo CNPJ vira renome ou classe; fusão vem da lista conferida; sem irmão ativo fica de fora',()=>{
 const m=F.mapearCodigos(['CCRO3','RENT4','BRFS3','XYZW3','ELET6'],new Set(['MOTV3','RENT3','AXIA3','AXIA6']),{CCRO3:'1',MOTV3:'1',RENT4:'2',RENT3:'2',BRFS3:'3',ELET6:'4',AXIA3:'4',AXIA6:'4'});
 assert.deepStrictEqual(m.CCRO3,{atual:'MOTV3',tipo:'renome'});
 assert.deepStrictEqual(m.RENT4,{atual:'RENT3',tipo:'classe'});
 assert.strictEqual(m.BRFS3.tipo,'fusao');assert.strictEqual(m.BRFS3.atual,'MBRF3');
 assert.strictEqual(m.ELET6.atual,'AXIA6','preferencial vai para preferencial');
 assert.ok(!m.XYZW3);
});

const H='CNPJ_CIA;DT_REFER;VERSAO;ESCALA_MOEDA;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA\n';
const L=(o,ini,fim,cd,ds,v)=>C+';2026-09-30;1;MIL;'+o+';'+ini+';'+fim+';'+cd+';'+ds+';'+v+'\n';
const docs=()=>F.ultimosItr('CNPJ_CIA;DT_REFER;VERSAO;DENOM_CIA;CD_CVM;CATEG_DOC;ID_DOC;DT_RECEB;LINK_DOC\n'+C+';2026-09-30;1;X;1;ITR;9;2026-11-10;https://www.rad.cvm.gov.br/a\n'+C+';2026-06-30;2;X;1;ITR;8;2026-08-10;x\n');

test('ITR: fica o último documento e os 12 meses somam DFP + acumulado − mesmo período anterior',()=>{
 const d=docs();assert.strictEqual(d.get(CN).ref,'2026-09-30');
 const dre=H+L('ÚLTIMO','2026-01-01','2026-09-30','3.01','Receita',900)+L('PENÚLTIMO','2025-01-01','2025-09-30','3.01','Receita',800)
  +L('ÚLTIMO','2026-07-01','2026-09-30','3.01','Receita',300)
  +L('ÚLTIMO','2026-01-01','2026-09-30','3.11','Lucro/Prejuízo Consolidado do Período',90)+L('PENÚLTIMO','2025-01-01','2025-09-30','3.11','Lucro/Prejuízo Consolidado do Período',70);
 const acc=new Map();F.dreAcumulada(dre,d,'con',acc);
 const ltm=F.dozeMeses(acc.get(CN),{rec:1000000,luc:100000});
 assert.strictEqual(ltm.rec,1100000,'trimestre isolado (jul–set) não entra');
 assert.strictEqual(ltm.luc,120000);
 assert.deepStrictEqual(F.dozeMeses(acc.get(CN),null),{},'sem DFP anterior não inventa');
});

test('dívida: curto e longo prazo e debêntures só nas contas-folha',()=>{
 const bpp=H+L('ÚLTIMO','','2026-09-30','2.01.04','Empréstimos e Financiamentos',50)+L('ÚLTIMO','','2026-09-30','2.01.04.02','Debêntures',20)
  +L('ÚLTIMO','','2026-09-30','2.02.01','Empréstimos e Financiamentos',200)+L('ÚLTIMO','','2026-09-30','2.02.01.02','Debêntures',120)+L('ÚLTIMO','','2026-09-30','2.02.01.02.01','Debêntures série 1',120);
 const div=new Map();F.dividaBalanco(bpp,docs(),'con',div);
 assert.deepStrictEqual({c:div.get(CN).curto,l:div.get(CN).longo,d:div.get(CN).deb},{c:50000,l:200000,d:140000});
});

test('FRE: versão mais nova, free float por classe, tesouraria fora dos acionistas, sem CPF',()=>{
 const fre='CNPJ_Companhia;Data_Referencia;Versao;Quantidade_Acoes_Ordinarias_Circulacao;Quantidade_Acoes_Preferenciais_Circulacao;Quantidade_Total_Acoes_Circulacao;Percentual_Total_Acoes_Circulacao\n'+C+';2026-01-01;3;400;600;1000;45,5\n'+C+';2026-01-01;2;1;1;2;40\n';
 const v=F.versoesFre([fre]);const ff=new Map();F.freeFloat(fre,v,ff);
 assert.deepStrictEqual(ff.get(CN),{pct:45.5,acoes:1000,on:400,pn:600,data:'2026-01-01'});
 const pos='CNPJ_Companhia;Data_Referencia;Versao;Acionista;CPF_CNPJ_Acionista;ID_Acionista_Relacionado;Percentual_Total_Acoes_Circulacao;Acionista_Controlador\n'+C+';2026-01-01;3;Holding X;00.000.000/0001-00;;51;S\n'+C+';2026-01-01;3;Ações Tesouraria;;;1;N\n'+C+';2026-01-01;3;Sócio da Holding;123;55;30;N\n'+C+';2026-01-01;3;Fundo Y;;;7;N\n';
 const ac=new Map();F.acionistas(pos,F.versoesFre([pos]),ac);
 assert.deepStrictEqual(ac.get(CN),[{nome:'Holding X',pct:51,ctrl:1},{nome:'Fundo Y',pct:7}]);
 assert.doesNotMatch(JSON.stringify(ac.get(CN)),/cpf|00\.000/i);
 const rem='CNPJ_Companhia;Data_Referencia;Versao;Data_Fim_Exercicio_Social;Orgao_Administracao;Total_Remuneracao_Orgao;Numero_Membros_Remunerados\n'+C+';2026-01-01;3;2025-12-31;Diretoria Estatutária;1000,5;4\n'+C+';2026-01-01;3;2026-12-31;Diretoria Estatutária;9999;4\n';
 const rm=new Map();F.remuneracao(rem,F.versoesFre([rem]),rm,'2026-12-12');
 assert.deepStrictEqual(rm.get(CN),[{orgao:'Diretoria Estatutária',total:1001,membros:4,fim:'2025-12-31'}],'previsto do ano corrente fica de fora');
});

test('IPE: próxima assembleia convocada; passadas não contam',()=>{
 const ipe='CNPJ_Companhia;Data_Referencia;Categoria;Tipo;Especie;Assunto\n'+C+';2027-04-28;Assembleia;AGO;Edital de Convocação;x\n'+C+';2026-01-10;Assembleia;AGE;Edital de Convocação;x\n'+C+';2027-01-10;Fato Relevante;;;Convocação\n';
 const ag=new Map();F.assembleias(ipe,ag,'2026-12-12');
 assert.deepStrictEqual(ag.get(CN),{data:'2027-04-28',tipo:'AGO'});
});

test('Bacen IF.data: Basileia em %, eficiência antes da perda esperada, carteira em reais',()=>{
 const b=F.indicadoresBanco({'indice de basileia \n(n) = (e) / (j)':0.16,'indice de capital principal \n(l) = (a) / (j)':0.12},
  {'despesas de pessoal \n(o)':-40,'despesas administrativas \n(p)':-30,'resultado de intermediacao financeira \n(k) = (a)':130,'resultado com perda esperada \n(f)':-20,'outras rendas de prestacao de servicos \n(n)':30,'rendas de tarifas bancarias \n(m)':10,'resultado com transacoes de pagamento \n(l)':10},
  {'carteira de credito':1000});
 assert.deepStrictEqual(b,{basileia:16,capital_principal:12,eficiencia:35,carteira:1000});
 assert.deepStrictEqual(F.trimestres('2026-12-12').slice(0,2),['202609','202606']);
});

function carregarFicha(dados,cons){
 const src=R('src/analysis/analises-plus.js');
 const ini=src.indexOf('/* v1498: Fichas extras B3'),fim=src.indexOf('function getGestao(tk){');
 assert.ok(ini>0&&fim>ini);
 const fmt=(n,dg=2)=>n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('pt-BR',{minimumFractionDigits:dg,maximumFractionDigits:dg});
 const ctx={w:{DiarioFichasExtras:dados,DiarioConsensoBtc:{consenso:cons||{}}},d:{getElementById:()=>null},localStorage:{getItem:()=>null,setItem(){}},fetch:()=>Promise.reject(),render(){},
  E:x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt,pct:(n,dg=1)=>n==null?'—':fmt(n,dg)+'%',
  cmp:n=>n==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',notation:'compact',maximumFractionDigits:2}).format(n),Promise,JSON,Date,Number,String,Math,Intl};
 vm.runInNewContext(src.slice(ini,fim)+';this.api={fichaExtra,perfilExtrasKv,perfilExtrasBlocos,prazoCvm,mesAno};',ctx);
 return ctx.api;
}
const DADOS={tickers:{MOTV3:CN,ITUB4:'2'},codigos:{CCRO3:{atual:'MOTV3',tipo:'renome'}},empresas:{
 [CN]:{ltm:{ate:'2026-09-30',rec:2e10,luc:6e9,ebit:7e9},acoes:{n:2009939382,data:'2026-09-30'},divida:{data:'2026-09-30',curto:2e9,longo:38e9,deb:33e9,cx:10e9},ff:{pct:44.96},
  acionistas:[{nome:'Votorantim S.A',pct:18.73,ctrl:1},{nome:'<script>x</script>',pct:1}],remuneracao:[{orgao:'Diretoria Estatutária',total:48e6,membros:7.17,fim:'2025-12-31'}],assembleia:{data:'2027-04-28',tipo:'AGO'}},
 '2':{ltm:{ate:'2026-09-30',rec:4e11,luc:4.8e10},banco:{basileia:15.35,capital_principal:12.31,eficiencia:39.6,carteira:1.235e12,data:'2026-06'}}}};

test('ficha: linhas no mesmo formato chave → valor, com data da fonte, e prazo CVM quando não há consenso',()=>{
 const A=carregarFicha(DADOS);
 const kv=Object.fromEntries(A.perfilExtrasKv({ticker:'MOTV3'},A.fichaExtra('MOTV3')));
 assert.ok(kv['Receita 12m (ITR set/26)']);assert.ok(kv['Dívida longo prazo (set/26)']);
 assert.match(kv['Debêntures'],/83% da dívida/);
 assert.strictEqual(kv['Free float (FRE)'],'44,96%'.replace('44,96','45,0'));
 assert.strictEqual(kv['Próximo resultado'],'DFP 2026 até 31/03/2027 (prazo CVM)');
 assert.strictEqual(kv['Próxima assembleia'],'AGO em 28/04/2027');
 const banco=Object.fromEntries(A.perfilExtrasKv({ticker:'ITUB4',isBanco:true},A.fichaExtra('ITUB4')));
 assert.strictEqual(banco['Basileia (Bacen jun/26)'],'15,4%');assert.strictEqual(banco['Índice de eficiência'],'39,6%');
 assert.ok(!Object.keys(banco).some(k=>/Dívida/.test(k)),'banco não mostra dívida de empresa');
 const h=A.perfilExtrasBlocos(A.fichaExtra('MOTV3'));
 assert.match(h,/<h4>Principais acionistas \(FRE\)<\/h4><div class="ap-kv">/);
 assert.match(h,/Votorantim S\.A · controlador/);assert.doesNotMatch(h,/<script>/);
 assert.match(h,/Remuneração da administração \(2025\)/);
 assert.strictEqual(JSON.stringify(A.prazoCvm('2026-06-30')),JSON.stringify({form:'ITR 3T26',data:'2026-11-14'}));
});

test('ficha: consenso futuro vale como próximo resultado; data passada é ignorada',()=>{
 const A=carregarFicha(DADOS,{MOTV3:{proxBalanco:'2099-02-24'}});
 assert.strictEqual(Object.fromEntries(A.perfilExtrasKv({ticker:'MOTV3'},A.fichaExtra('MOTV3')))['Próximo resultado'],'24/02/2099');
 const B=carregarFicha(DADOS,{MOTV3:{proxBalanco:'2020-02-24'}});
 assert.match(Object.fromEntries(B.perfilExtrasKv({ticker:'MOTV3'},B.fichaExtra('MOTV3')))['Próximo resultado'],/prazo CVM/);
});

test('front e coletor: JSON público do GitHub, sem Supabase e sem timers; link só da CVM',()=>{
 const src=R('src/analysis/analises-plus.js');const ini=src.indexOf('/* v1498: Fichas extras B3'),bloco=src.slice(ini,src.indexOf('function getGestao(tk){'));
 assert.match(bloco,/raw\.githubusercontent\.com\/meudiariotrade\/diario-trader\/main\/dados-publicos\/fichas-extras-br\.json/);
 assert.doesNotMatch(bloco,/supabase\.co|\.from\(|edge|setInterval|setTimeout/i);
 assert.match(src,/rad\\\.cvm\\\.gov\\\.br/);
 assert.match(src,/agora negocia como/);assert.match(src,/data-ap-ativo="'\+E\(cod\.atual\)\+'"/);
 const col=R('scripts/fichas-extras-br.cjs');assert.doesNotMatch(col,/supabase\.co|createClient|SUPABASE_/);
 const wf=R('.github/workflows/fichas-extras-br.yml');assert.match(wf,/if: github\.ref == 'refs\/heads\/main'/);assert.doesNotMatch(wf,/SUPABASE/);
});
