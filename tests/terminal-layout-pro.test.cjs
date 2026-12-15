const {test}=require('node:test');
const assert=require('node:assert/strict');
const {expect}=require('playwright/test');
const {withApp}=require('./helpers/app.cjs');

test('Terminal Pro v1563 standalone: tela independente preta, gráfico protagonista e mobile sem estouro',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const page=await browser.newPage({viewport:{width:1600,height:950}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await page.goto(base+'/terminal.html?fn=GIP&tk=PETR4');
 await expect(page.locator('#bbg-root')).toBeVisible();
 await expect(page.locator('#bbg-fn-bar')).toBeVisible();
 await expect(page.locator('#bbg-cmd-input')).toBeVisible();
 await expect(page.locator('#bbg-workspace')).toBeVisible();
 // Sem menus ou fita de cotações do Diário normal
 await expect(page.locator('#dt393-global-head')).toHaveCount(0);
 const bg=await page.evaluate(()=>getComputedStyle(document.body).backgroundColor);
 assert.equal(bg,'rgb(0, 0, 0)');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 // Mobile responsivo sem estouro lateral
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('#bbg-workspace')).toBeVisible();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
}));
