'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');

test('v1059 Etapa 06: Conselho suporta modos Objetivo e Completo com debate e divergência real sem duplicar interface',()=>{
 const debate=read('cloudflare/diario-screeners/aurea-debate-v1013.mjs');
 assert.match(debate,/MODO COMPLETO:/);
 assert.match(debate,/MODO OBJETIVO:/);
 assert.match(debate,/divergências materiais/);
 assert.match(debate,/return json\(\{ok:true,modo,resultado/);

 const ui=read('src/shared/ui-aurea.js');
 assert.match(ui,/data-uim-modo="objetivo"/);
 assert.match(ui,/data-uim-modo="completo"/);
 assert.match(ui,/modoConselho/);
 assert.match(ui,/anexarGraficosLivermore/);
 assert.doesNotMatch(ui,/\sonclick=/i);

 const core=read('src/domains/core/07-conta-e-integracoes.js');
 assert.match(core,/DiarioAureaUI\?\.modoConselho\?\.\(\)/);
});

test('v1697: os geradores antigos (Graham e Dossiê de 18 capítulos), sem uso e com texto genérico, saíram do app',()=>{
 assert.doesNotMatch(read('src/analysis/pesquisa-pdf.js'),/buildGraham|buildDossie18|DOSSIE_18/);
});
