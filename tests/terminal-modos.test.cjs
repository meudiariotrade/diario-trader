const{test}=require('node:test');const assert=require('node:assert/strict');const{expect}=require('playwright/test');const{withApp}=require('./helpers/app.cjs');
test('Terminal v1563 alterna funções Bloomberg sem sobreposição no PC e no celular',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await p.goto(base+'/terminal.html?fn=GIP&tk=PETR4');
 await expect(p.locator('#bbg-root')).toBeVisible();
 await expect(p.locator('#bbg-workspace')).toBeVisible();
 for(const [width,height] of [[1440,900],[390,844]]){
  await p.setViewportSize({width,height});
  for(const cmd of ['LAUNCHPAD','MAPA','HS','REL','HIST','CEN','PESQ','GIP']){
   await p.locator('#bbg-cmd-input').fill(cmd);
   await p.locator('#bbg-cmd-go').click();
   await expect(p.locator('#bbg-workspace')).toBeVisible();
   await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
 }
 // No app principal, cartões auxiliares não vazam para Notícias, Agenda, Análises ou Jornal.
 const app=p.locator('#app:not(.v503-fantasma)');
 await p.goto(base+'/?demo=1');
 await p.locator('#splash').waitFor({state:'hidden'});
 await p.locator('[data-dt393-action="menu"]').first().click().then(()=>p.locator('#dt394-drawer [data-dt393-route="mercado"]').first().click());
 for(const page of ['nt','ag','lab','jr']){
  await p.evaluate(()=>{for(const id of ['v518-mov','v519-ins','v520-fa']){const n=document.createElement('details');n.id=id;document.querySelector('#app:not(.v503-fantasma) .dt395-native-mercado').append(n)}});
  await p.evaluate(page=>{MKT.tab=page;render()},page);
  await expect(app.locator('#v518-mov,#v519-ins,#v520-fa')).toHaveCount(0);
 }
 assert.deepEqual(errors,[]);
}));
