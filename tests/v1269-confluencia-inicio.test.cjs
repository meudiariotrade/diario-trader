'use strict';
/* v1269 — Alerta de confluência no Início + notícia abre a ficha. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const R=f=>fs.readFileSync(f,'utf8');

test('módulo do Início: cache de 6 h, até 8 ativos, sem polling, cancela ao sair do Início',()=>{
 const s=R('src/shared/confluencia-inicio.js');
 assert.match(s,/TTL=6\*3600e3,MAX=8/);
 assert.doesNotMatch(s,/setInterval|setTimeout/);
 assert.match(s,/ctrl\.abort\(\)/);
 assert.match(s,/d\.body\.dataset\.v4route!=='home'/);
 /* só mostra confirmações; sem card vazio */
 assert.match(s,/if\(!ok\.length\)return '';/);
 assert.match(s,/data-fa-abrir=/);
 assert.match(s,/Não é recomendação/);
});

test('Início desenha o card no cardsInicio (síncrono) e recalcula por evento',()=>{
 const s=R('src/intelligence/etapa1.js');
 assert.match(s,/#i1269-conf/);
 assert.match(s,/CI\.atualizar\(\(\)=>\{if\(state\.route==='home'\)/);
});

test('ticker de notícia abre a ficha; ficha expõe confluenciaDe e temPar',()=>{
 assert.match(R('src/intelligence/etapa1.js'),/if\(w\.DiarioFicha\?\.abrir\)w\.DiarioFicha\.abrir\(value\)/);
 const f=R('src/shared/ficha-ativo.js');
 assert.match(f,/async function confluenciaDe\(tk,sig\)/);
 assert.match(f,/confluenciaDe,[^}]*temPar:/);
});

test('script registrado no index e no service worker; botão Foco some sem ativo',()=>{
 assert.match(R('src/index.html'),/src\/shared\/confluencia-inicio\.js/);
 assert.match(R('src/service-worker.js'),/"src\/shared\/confluencia-inicio\.js"/);
 assert.match(R('src/shared/barra-contexto.js'),/fb2\.hidden = !d\.foco/);
});
