'use strict';
/* v1288 — Acessibilidade (WCAG 2.1 AA): trava as correções da auditoria axe-core. CLAUDE.md §11. */
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const ler=p=>fs.readFileSync(p,'utf8');

test('zoom do usuário liberado: nenhuma fonte trava o viewport',()=>{
 for(const p of ['src/index.html','src/domains/core/06-risco-e-tecnico.js'])assert.doesNotMatch(ler(p),/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/,p);
});
test('ARIA coerente: tab só em tablist, aria-selected só em tab, toggle com aria-pressed',()=>{
 const tv=ler('src/navigation/mesa-tv-v1244.js');
 assert.match(tv,/class="mtv-canais" role="group" aria-label="Canais de TV"/);assert.match(tv,/data-mtv-canal="\$\{esc\(x\.id\)\}" aria-pressed=/);
 assert.match(ler('src/intelligence/etapa1.js'),/role="tablist" aria-label="Edições da Áurea"[\s\S]{0,200}role="tab" aria-selected=/);
 assert.match(ler('src/analysis/analises.js'),/an881-guia-btn'\)\.replace\('role="tab" ',''\)\.replace\('aria-selected=','aria-pressed='\)/);
 assert.match(ler('src/domains/layers/03-apresentacao.js'),/l\.getAttribute\("role"\) === "tab" && l\.setAttribute\("aria-selected"/);
 assert.match(ler('src/domains/core/13-diagnostico-e-relatorios.js'),/class="m623-tb"\$\{itens\.length \? ' role="table"' : ""\}/);
});
test('nome acessível: barra de risco e botões de ícone da Carteira',()=>{
 assert.match(ler('src/shared/orcamento-risco-v1276.js'),/role="progressbar" aria-label="Risco consumido do período"/);
 const c=ler('src/domains/core/17-fontes-e-balancos.js');
 assert.match(c,/data-pf="att" aria-label="Atualizar cotações da carteira"/);assert.match(c,/data-pf="aba\|ia" aria-label=/);
});
test('camada CSS: contraste, toque ≥ 40px no celular, foco visível e movimento reduzido',()=>{
 const css=require('./helpers/sem-grafite.cjs')(ler('src/app-theme.css'));const i=css.indexOf('v1288 — Acessibilidade');assert.ok(i>0);const b=css.slice(i);
 assert.match(b,/\.cqn small[^{]*\{color:#7A8494!important;opacity:1!important\}/);
 assert.match(b,/@media \(max-width:900px\)[\s\S]*\.v518-mov>button[^{]*\{min-height:40px!important\}/);
 /* v1289: lista fechada — regra genérica (:is(button,summary,.btn…)) encolhia botões de 44–80px, e .btn.s do Jornal precisa de 44px. */
 assert.doesNotMatch(b,/:is\(button,summary,\.btn/);assert.doesNotMatch(b,/#app#app#app#app \.btn\.s[,{]/);
 assert.match(b,/\.dt949-av::after\{content:"";position:absolute;inset:-6px/);
 assert.match(b,/@media \(prefers-reduced-motion:reduce\)/);
 assert.match(b,/:focus-visible\{outline:2px solid #F59E0B/);
 assert.match(ler('estilo-v560.css'),/v1288 — Acessibilidade/,'build gerou o CSS publicado');
});
test('CLAUDE.md traz a seção 11 de acessibilidade',()=>{
 const md=ler('CLAUDE.md');assert.match(md,/## 11\. Acessibilidade e UX de Interação \(WCAG 2\.1 AA/);assert.match(md,/zero violações/);
});
