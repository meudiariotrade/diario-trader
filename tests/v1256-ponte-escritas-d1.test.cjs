'use strict';
// v1256 — A ponte estourou o limite diário de escritas do D1 (grade recusada com 409). Menos escritas, só o que mudou.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const p=fs.readFileSync('bridge-profit/ponte_profit_cloudflare.py','utf8');
test('ponte: intervalos e lotes cabem no limite diário do D1',()=>{
 assert.match(p,/^INTERVALO_FLUXO_S = 300\.0/m);
 assert.match(p,/^INTERVALO_OPCOES_S = 180\.0/m);
 assert.match(p,/^MAX_LOTE_CANDLES = 60\b/m);
 assert.match(p,/^MAX_NEGOCIOS_ENVIO = 40\b/m);
});
test('ponte: fluxo e grade só regravam o que mudou, e só marcam depois de o D1 aceitar',()=>{
 assert.match(p,/if self\._enviado\.get\(tk\) == assinatura:\s*continue/);
 assert.match(p,/if ok_f:\s*fluxo\.confirmar\(f_rows\)/);
 assert.match(p,/grade_enviada\.get\(g\["ativo"\]\) != assinatura_grade\(g\)/);
 assert.match(p,/if ok_o:\s*for g in grades:\s*grade_enviada\[g\["ativo"\]\] = assinatura_grade\(g\)/);
 // v1501: o título usa a versão da ponte (PONTE_VERSAO), que o app confere
 assert.match(p,/CLOUDFLARE \(v\{PONTE_VERSAO\}\)/);assert.ok(Number(/^PONTE_VERSAO = (\d+)$/m.exec(p)[1])>=1472);
});
