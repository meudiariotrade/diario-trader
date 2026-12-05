'use strict';
/* v1272 — Terminal: período escolhido sempre mostra o período inteiro, rótulos de data legíveis, "1D" vira "Hoje". */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const s=fs.readFileSync('src/domains/layers/03-apresentacao.js','utf8');

test('zoom salvo vale 30 min e escolher período limpa o zoom',()=>{
 assert.match(s,/const ZOOM_VALE_MS=30\*60e3;/);
 assert.match(s,/!\(v\.savedAt>=Date\.now\(\)-ZOOM_VALE_MS\)\)return false;/);
 assert.strictEqual(fs.readFileSync('terminal-gp-v421.js','utf8').includes('ZOOM_VALE_MS'),true,'cópia raiz do gráfico acompanha');
 assert.match(s,/if\(t\.dataset\.gpPer\)\{st\.per=t\.dataset\.gpPer;periodoEscolhido\(\);/);
 assert.match(s,/set:o=>\{Object\.assign\(st,o\|\|\{\}\);if\(o&&o\.per\)periodoEscolhido\(\);/);
});

test('eixo do tempo: dia/mês até 4 meses, mês/ano acima; bordas sem corte',()=>{
 assert.match(s,/diasVis>125\?/);
 assert.match(s,/text-anchor="\$\{i===0\?'start':i===nD-1\?'end':'middle'\}"/);
});

test('"1D" aparece como "Hoje" e cada botão explica período e candle',()=>{
 assert.match(s,/\$\{p==='1D'\?'Hoje':p\}/);
 assert.match(s,/'1A':'1 ano'/);
 assert.match(fs.readFileSync('src/navigation/terminal-mobile-v1109.js','utf8'),/per === '1D' \? 'Hoje' : per/);
});

test('mira desligada não deixa caixa cinza vazia',()=>{
 assert.match(fs.readFileSync('src/app-theme.css','utf8'),/#v421-gp \.gp-cross\[hidden\]\{display:none!important\}/);
});
