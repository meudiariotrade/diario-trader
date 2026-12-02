'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const SI=require('../src/analysis/screeners-inteligencia.js');

test('sectorProfile classifica corretamente os 8 perfis econômicos (B3 e EUA)',()=>{
 assert.equal(SI.sectorProfile({ticker:'ITUB4',setor:'Financeiro',empresa:'Itaú Unibanco'}).id,'bancos_seguros');
 assert.equal(SI.sectorProfile({ticker:'TAEE11',setor:'Utilidade Pública',empresa:'Taesa'}).id,'utilities_perenes');
 assert.equal(SI.sectorProfile({ticker:'MGLU3',setor:'Consumo Cíclico',empresa:'Magazine Luiza'}).id,'varejo_consumo_ciclico');
 assert.equal(SI.sectorProfile({ticker:'LREN3',setor:'Varejo',empresa:'Lojas Renner'}).id,'varejo_consumo_ciclico');
 assert.equal(SI.sectorProfile({ticker:'AZUL4',setor:'Bens Industriais',segmento:'Transporte Aéreo',empresa:'Azul'}).id,'construcao_aereas_educacao');
 assert.equal(SI.sectorProfile({ticker:'VALE3',setor:'Materiais Básicos',empresa:'Vale'}).id,'commodities_ciclicas');
 assert.equal(SI.sectorProfile({ticker:'WEGE3',setor:'Bens Industriais',empresa:'WEG'}).id,'industria_bens_capital');
 assert.equal(SI.sectorProfile({ticker:'RDOR3',setor:'Saúde',empresa:'Rede D\'Or'}).id,'saude_nao_ciclico');
 assert.equal(SI.sectorProfile({ticker:'TOTS3',setor:'Tecnologia',empresa:'Totvs'}).id,'tech_software');
 assert.equal(SI.sectorProfile({ticker:'NVDA',sector:'Technology',company_name:'NVIDIA'}).id,'tech_software');
});

test('régua dura reprova varejo alavancado em deterioração com juro alto e acende Value Trap alto',()=>{
 const res=SI.sectorRiskAssessment({
  ticker:'MGLU3',setor:'Consumo Cíclico',empresa:'Magazine Luiza',
  pl:6.5,div_liq_ebitda:2.8,fcf_yield:-3.2,margem_liquida:1.2,g1:-35,mm200:-28,momentum:-40
 },{selic:14.25,juroReal:9.0});
 assert.equal(res.profile.id,'varejo_consumo_ciclico');
 assert.equal(res.profile.risco,'muito_alto');
 assert.equal(res.profile.maxNaCarteira,1);
 assert.equal(res.ventoMacro,'contra');
 assert.equal(res.valueTrap.risco,'alto');
 assert.equal(res.vereditoReguaDura,'reprovado');
 assert.ok(res.flags.some(f=>/Alavancagem acima do limite/i.test(f)));
});

test('régua dura não pune injustamente elétrica previsível com DL/EBITDA 3,0x',()=>{
 const res=SI.sectorRiskAssessment({
  ticker:'TAEE11',setor:'Utilidade Pública',empresa:'Taesa',
  pl:9.5,div_liq_ebitda:3.0,fcf_yield:7.5,margem_liquida:42,g1:6,mm200:4,momentum:12
 },{selic:14.25,juroReal:9.0});
 assert.equal(res.profile.id,'utilities_perenes');
 assert.equal(res.profile.limiteDivida,3.5);
 assert.equal(res.valueTrap.risco,'baixo');
 assert.equal(res.vereditoReguaDura,'aprovado');
});

test('commodity com P/L muito comprimido gera alerta de possível pico de ciclo',()=>{
 const res=SI.sectorRiskAssessment({
  ticker:'VALE3',setor:'Materiais Básicos',empresa:'Vale',
  pl:4.8,div_liq_ebitda:0.9,fcf_yield:11,margem_liquida:24,g1:5,mm200:2
 },{selic:14.25,juroReal:9.0});
 assert.equal(res.profile.id,'commodities_ciclicas');
 assert.ok(res.flags.some(f=>/topo de lucros|ciclo/i.test(f)));
 assert.equal(res.vereditoReguaDura,'ressalvas');
});
