'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');

test('v1432: CVM DFC 6.01 vira o caixa operacional (fco), com sinal e escala MIL', ()=>{
 const m=require('../scripts/cvm-historico.cjs');
 const H='CNPJ_CIA;DT_REFER;VERSAO;MOEDA;ESCALA_MOEDA;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA\n';
 const L=(cd,ds,val)=>'33.000.167/0001-01;2024-12-31;1;REAL;MIL;ÚLTIMO;2024-01-01;2024-12-31;'+cd+';'+ds+';'+val+'\n';
 const emps=new Map([['33000167000101',{anos:{},grupo:{}}]]);
 m.aplicaDRE(H+L('3.11','Lucro',50),emps,2024,'con');
 m.aplicaDFC(H+L('6.01','Caixa Líquido Atividades Operacionais',-12)+L('6.01.01','Caixa Gerado nas Operações',30),emps,2024,'con');
 assert.equal(emps.get('33000167000101').anos[2024].fco,-12000);
});

test('v1432: Graham com lucro médio de 5 anos e qualidade do lucro', ()=>{
 const H=require('../src/analysis/historico-fundamentos.js');
 const anos={};for(let a=2016;a<=2025;a++){const i=a-2016;anos[a]={rec:1000,luc:100+20*i,pl:1000,cx:50,div:250-10*i,dvd:50,acoes:100,fco:(100+20*i)*1.1,ebit:200,da:50}}
 const t0=Date.UTC(2016,0,31)/1000,meses=[...Array(120)].map((_,k)=>[t0+k*30.44*86400,10+k*0.1,10+k*0.12]);
 const c=H.calcular({anos},{meses,dividendos:[]});
 const lucMedio=(200+220+240+260+280)/5;
 assert.equal(c.anosLucroMedio,5);
 assert.ok(Math.abs(c.grahamMedio-Math.sqrt(22.5*lucMedio*1000)/100)<1e-9);
 assert.ok(c.grahamMedio<c.atual.intrinseco,'lucro médio abaixo do último suaviza o valor');
 assert.ok(Math.abs(c.qualidade.conversaoCaixa-1.1)<1e-9);
 assert.equal(c.qualidade.leituraCaixa,'lucro sustentado por caixa');
 assert.equal(c.qualidade.divida.anoIni,2021);
 assert.equal(c.qualidade.divida.tendencia,'caindo');
 assert.ok(Math.abs(c.qualidade.divida.alavFim-(160-50)/250)<1e-9);
});

test('v1432: sem caixa operacional não inventa qualidade; lucro médio negativo não gera Graham', ()=>{
 const H=require('../src/analysis/historico-fundamentos.js');
 const anos={};for(let a=2019;a<=2025;a++)anos[a]={rec:1000,luc:a<2024?-300:50,pl:1000,cx:50,div:250,acoes:100};
 const c=H.calcular({anos},{meses:[],dividendos:[]});
 assert.equal(c.grahamMedio,null);
 assert.equal(c.qualidade.conversaoCaixa,null);
});

test('v1432: tela, PDF e SEC mostram os novos campos', ()=>{
 const h=fs.readFileSync('src/analysis/historico-fundamentos.js','utf8'),p=fs.readFileSync('src/analysis/historico-pdf.js','utf8'),wk=fs.readFileSync('cloudflare/diario-screeners/index.mjs','utf8');
 assert.match(h,/Graham com lucro médio/);assert.match(h,/Qualidade do lucro e da dívida/);
 assert.match(p,/Com lucro médio de /);assert.match(p,/Caixa operacional ÷ lucro/);
 assert.match(wk,/NetCashProvidedByUsedInOperatingActivities/);
});
