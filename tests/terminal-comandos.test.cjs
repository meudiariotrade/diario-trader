const{test}=require('node:test');const assert=require('node:assert/strict');const{expect}=require('playwright/test');const{withApp}=require('./helpers/app.cjs');
test('Terminal não oferece nem executa atalhos para telas externas, inclusive Fluxo EWZ e aliases',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const p=await browser.newPage({viewport:{width:390,height:1000}}),app=p.locator('#app:not(.v503-fantasma)'),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden'});await p.locator('[data-dt393-action="menu"]').first().click().then(()=>p.locator('#dt394-drawer [data-dt393-route="term"]').first().click());
 // v1563: aba Terminal exibe launcher limpo e oculta o modo antigo (.trm / #v421-gp)
 await expect(p.locator('body')).toHaveClass(/dt1563-term-clean/);
 await expect(p.locator('#dt1563-launcher')).toBeVisible();
 await expect(app.locator('#v421-gp')).toBeHidden();
 const removed=await p.evaluate(()=>TerminalCommandPolicy.blocked);
 const catalog=await p.evaluate(()=>DiarioTerminalInicio.catalog().map(i=>i.id));
 for(const code of removed)assert.ok(!catalog.includes(code),code+' ausente do diretório');
 for(const id of ['@flow','@research','@app','@window','@exit','@query'])assert.ok(!catalog.includes(id),id+' ausente do menu');
 const quick=await p.evaluate(()=>DiarioTerminalTools.catalog(''));
 for(const row of quick)assert.ok(await p.evaluate(cmd=>TerminalCommandPolicy.allows(cmd),row.cmd));
 for(const raw of [...removed,'HOJE','CAL','SAZON','ECOIA']){
  await p.evaluate(value=>{DiarioTerminalTools.run(value);TRM.roda(value);trRoda(value)},raw);
  assert.equal(await p.evaluate(()=>tab),'term',raw+' não sai do Terminal');
  assert.equal(await p.locator('dialog[open]').count(),0,raw+' não abre tela sobreposta');
 }
 await p.evaluate(()=>{TerminalResearch.open('fluxo');trTela('FLUXO');trAtivo?.('EWZ')});
 assert.equal(await p.locator('dialog[open]').count(),0);
 assert.equal(await p.evaluate(()=>tab),'term');
 await p.locator('#v4-bnav [data-dt393-action="menu"]').first().click().then(()=>p.locator('#dt394-drawer [data-dt393-route="mercado"]').first().click()); // v1573: head global oculto no Terminal mobile; menu pela barra inferior (Mais)
 await p.evaluate(()=>TerminalResearch.open('fluxo'));
 await expect(p.locator('dialog[open]')).toHaveCount(1);
 assert.deepEqual(errors,[]);
}));
