'use strict';
// v1139 — período e tamanho do candle claros; enquadramento salvo nunca reabre deslocado para o futuro.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('marca d\'água mostra período e tipo de candle; restauração não guarda espaço vazio à direita',()=>{
 for(const f of ['src/domains/layers/03-apresentacao.js','terminal-gp-v421.js']){const s=fs.readFileSync(f,'utf8');
  assert.match(s,/class="gp-wm1">\$\{esc\(labelA\)\} · \$\{esc\(st\.per==='1D'\?'Hoje':st\.per\)\}/);assert.match(s,/candles \$\{iv==='1d'/);
  assert.match(s,/gpView\.offset=Math\.max\(0,Number\(v\.offset\)\|\|0\)/)}
});
test('linha de cotação do celular: "3M · diário" e classe do ativo (Cripto, Câmbio, B3…)',()=>{
 const s=fs.readFileSync('src/navigation/terminal-mobile-v1109.js','utf8');
 assert.match(s,/return \(per === '1D' \? 'Hoje' : per\) \+ ' · ' \+ vela/); // v1272: "1D" aparece como "Hoje"assert.match(s,/CRIPTO\.test\(sym\) \? 'Cripto'/);
});
