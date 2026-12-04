'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {foraDoAr}=require('../scripts/verificar-producao-v1169.cjs');
test('v1256: queda dos dois espelhos oficiais da CVM/B3 vira aviso',()=>{
 assert.equal(foraDoAr('CVM/B3 enet.b3.com.br: HTTP 526 | www.rad.cvm.gov.br: HTTP 521'),true);
 assert.equal(foraDoAr('CVM/B3 enet.b3.com.br: timeout | www.rad.cvm.gov.br: HTTP 503'),true);
});
test('v1256: erro nosso continua falhando',()=>{
 assert.equal(foraDoAr(''),false);
 assert.equal(foraDoAr(undefined),false);
 assert.equal(foraDoAr('CVM/B3 enet.b3.com.br: HTTP 404 | www.rad.cvm.gov.br: HTTP 521'),false);
 assert.equal(foraDoAr('CVM/B3 enet.b3.com.br: HTTP 526 | www.rad.cvm.gov.br: JSON inválido'),false);
 assert.equal(foraDoAr('TypeError: x is not a function'),false);
});
