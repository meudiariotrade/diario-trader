'use strict';
/* v1275 — Terminal: cada tempo gráfico mostra o período certo e rótulos legíveis (celular e PC). */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
for(const f of ['src/domains/layers/03-apresentacao.js','terminal-gp-v421.js']){
 const s=fs.readFileSync(f,'utf8');
 test(f+': 1M intradiário conta dias corridos; Hoje e 5D contam pregões no dia de Brasília',()=>{
  assert.match(s,/if\(p\[1\]!=='1d'&&p\[2\]<=5\)\{const dia=t=>new Date\(t\*1000\)\.toLocaleDateString\('sv-SE',\{timeZone:'America\/Sao_Paulo'\}\)/);
 });
 test(f+': margem no futuro de até 25% e marca d\'água diz Hoje',()=>{
  assert.match(s,/Math\.floor\(count\*\.25\)/);
  assert.match(s,/st\.per==='1D'\?'Hoje':st\.per/);
 });
 test(f+': rótulos do eixo: hora no Hoje, dia/mês + hora em vários dias, dia/mês até 4 meses, bordas ancoradas',()=>{
  assert.match(s,/umDia\?d\.toLocaleTimeString/);
  assert.match(s,/const curto=iv==='1d'&&xs\.length>1&&\(xs\[xs\.length-1\]-xs\[0\]\)\/86400<=125;/);
  assert.match(s,/text-anchor="\$\{i===0\?'start':i===nX-1\?'end':'middle'\}"/);
  assert.match(s,/const nD=Math\.min\(mobile\?4:5,xs\.length\);/);
 });
}
