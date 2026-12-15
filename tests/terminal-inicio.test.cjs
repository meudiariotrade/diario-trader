const{test}=require('node:test');const assert=require('node:assert/strict');const{expect}=require('playwright/test');const{withApp}=require('./helpers/app.cjs');
test('Aba Terminal v1563 exibe launcher independente, oculta modo antigo e monta URLs Bloomberg',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const app=p.locator('#app:not(.v503-fantasma)');
 await p.goto(base+'/?demo=1');
 await p.locator('#splash').waitFor({state:'hidden'});
 await p.locator('[data-dt393-action="menu"]').first().click();
 await p.locator('#dt394-drawer [data-dt393-route="term"]').first().click();
 await expect(p.locator('body')).toHaveClass(/dt1563-term-clean/);
 await expect(p.locator('#dt1563-launcher')).toBeVisible();
 await expect(app.locator('#trgrid')).toBeHidden();
 await expect(app.locator('#v421-gp')).toBeHidden();
 for(const fn of ['GIP','LAUNCHPAD','HS','MAPA','PULSO','FICHA','BIBLIOTECA','COPOM','REL','HIST','CEN','PESQ']){
  await expect(p.locator(`#dt1563-launcher [data-dt1563-open="${fn}"]`).first()).toBeVisible();
 }
 const url=await p.evaluate(()=>window.DiarioTerminalV1563.buildUrl({fn:'GIP',tk:'PETR4'}));
 assert.match(url,/terminal\.html\?.*fn=GIP.*tk=PETR4/);
 assert.deepEqual(errors,[]);
}));

test('Launcher v1563 no mobile preserva layout sem estouro horizontal e sem modo antigo',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const p=await browser.newPage({viewport:{width:390,height:900}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const app=p.locator('#app:not(.v503-fantasma)');
 await p.goto(base+'/?demo=1');
 await p.locator('#splash').waitFor({state:'hidden'});
 await p.locator('[data-dt393-action="menu"]').first().click();
 await p.locator('#dt394-drawer [data-dt393-route="term"]').first().click();
 await expect(p.locator('#dt1563-launcher')).toBeVisible();
 await expect(app.locator('#v421-gp')).toBeHidden();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
}));
