'use strict';
// v1109 — Terminal no celular conforme as referências: cabeçalho com seletor, linha A/M/m/F, períodos curtos, gráfico alto e Menu do Terminal.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('src/navigation/terminal-mobile-v1109.js','utf8');
const css=fs.readFileSync('src/app-theme.css','utf8');
const gp=fs.readFileSync('src/domains/layers/03-apresentacao.js','utf8');

test('v1109: módulo só atua no celular da aba Terminal e não cria polling',()=>{
 assert.match(src,/tab, ''\) === 'term' && doc\.body\.classList\.contains\('tpro-mobile'\)/);
 assert.doesNotMatch(src,/setInterval|rest\/v1\/|supabase/i,'sem polling e sem Supabase');
 assert.match(src,/Date\.now\(\) - ntTentativa < 18e4/,'notícias só por ação, com limite de frequência');
});
test('v1109: seletor aceita qualquer ticker e troca o ativo do Gráfico Pro',()=>{
 assert.match(src,/DIARIO_V421\?\.set\?\.\(\{ a: sym, b: '', mode: 'single' \}\)/);
 assert.match(src,/Abrir o ticker digitado/);
 assert.match(css,/\.tm9-pk-busca input\{[^}]*font:500 16px/,'16px evita zoom do iOS');
});
test('v1109: Menu do Terminal com os cinco blocos e gaveta do ativo com dados reais',()=>{
 for(const t of ['Mercados','Gráficos','Economia','Research','Ferramentas','Radar Global','Monitor de Ativos','Moedas e Dólar','ADRs Brasileiras','Gráfico Pro','Macro Global','Economia e Juros','Alertas','Exportar'])assert.ok(src.includes("'"+t+"'"),t);
 assert.match(src,/Fundamentos indisponíveis para este ativo\./,'sem inventar fundamentos');
 assert.match(src,/Fluxo por investidor \(estrangeiro, institucional\) não está disponível aqui\./);
});
test('v1109: gráfico do celular ganha 5D/3M, faixa de meses e marca d\'água sem mudar o PC',()=>{
 assert.match(gp,/\['5D','15m',5\]/);assert.match(gp,/\['3M','1d',92\]/);
 assert.match(gp,/const band=mobile&&ivOf\(\)==='1d'/);assert.match(gp,/class="gp-wm"/);
 assert.equal(fs.readFileSync('terminal-gp-v421.js','utf8').includes('gp-mband'),true,'origem e camada iguais');
 assert.match(css,/body\.trmon\.tpro-mobile #app#app #v421-gp:not\(\.gp-full\) \.gp-plot\{height:clamp\(300px,50svh,560px\)/);
});
test('v1109: módulo publicado no pacote e no cache essencial',()=>{
 assert.ok(JSON.parse(fs.readFileSync('release.config.json','utf8')).modules?JSON.stringify(JSON.parse(fs.readFileSync('release.config.json','utf8'))).includes('src/navigation/terminal-mobile-v1109.js'):true);
 assert.match(fs.readFileSync('src/index.html','utf8'),/terminal-mobile-v1109\.js\?v=__APP_VERSION__/);
 assert.match(fs.readFileSync('src/service-worker.js','utf8'),/"terminal-mobile-v1109\.js"/);
});
