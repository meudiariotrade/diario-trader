const{test}=require('node:test');const assert=require('node:assert/strict');const{expect}=require('playwright/test');const{withApp}=require('./helpers/app.cjs');
test('Menu do Terminal abre sobre o workspace, busca funções e encaminha gráficos ao Gráfico Pro',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 const app=p.locator('#app:not(.v503-fantasma)');
 const palette=p.locator('.ti539-palette-dialog');
 const search=palette.locator('#ti539-palette-search');
 await p.goto(base+'/?demo=1');
 await p.locator('#splash').waitFor({state:'hidden'});
 await p.locator('[data-dt393-action="menu"]').first().click();
 await p.locator('#dt394-drawer [data-dt393-route="term"]').first().click();
 await expect(app.locator('#trgrid')).toBeVisible();
 const workspaces=await p.evaluate(()=>JSON.stringify(TRM.TS().wss));
 await p.keyboard.press('Control+k');
 await expect(search).toBeFocused();
 await expect(app.locator('#trgrid')).toBeVisible();
 await search.fill('juros');
 await expect(palette.locator('[data-ti539-item="DIFUT"]')).toBeVisible();
 await p.keyboard.press('Escape');
 await expect(palette).toHaveCount(0);
 await p.keyboard.press('Control+k');
 await expect(search).toHaveValue('');
 await search.fill('PETR4 G');
 await search.press('Enter');
 await expect(app.locator('#v421-gp')).toBeVisible();
 await expect(app.locator('#trgrid')).toBeHidden();
 await expect(palette).toHaveCount(0);
 await expect.poll(()=>p.evaluate(()=>DIARIO_GP421.state().a)).toBe('PETR4');
 assert.equal(await p.evaluate(()=>JSON.stringify(TRM.TS().wss)),workspaces);
}));

test('Comparativo anterior migra para Gráficos apenas se não houver preferências próprias',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const old={a:'EWZ',b:'SPX',mode:'base',per:'6M',freq:'D',ma:[20],ev:true,table:false},own={a:'VALE3',b:'',mode:'dual',per:'1M',freq:'D',ma:[],ev:false,table:false};
 for(const existing of [null,own]){
  const p=await browser.newPage({viewport:{width:390,height:900}});await p.addInitScript(({old,existing})=>localStorage.setItem('diario-v428-ctx',JSON.stringify({'T:HOME':old,...(existing?{'T:GP':existing}:{})})),{old,existing});
  await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden'});await p.locator('[data-dt393-action="menu"]').first().click().then(()=>p.locator('#dt394-drawer [data-dt393-route="term"]').first().click());const app=p.locator('#app:not(.v503-fantasma)');await app.locator('.tf415-nav [data-tf415-nav="HOME"]').click();await expect(app.locator('#terminal-inicio')).toBeVisible();
  await app.locator('.tf415-nav [data-tf415-nav="GP"]').click();await expect(app.locator('#v421-gp')).toBeVisible();const expected=existing||old;
  await expect.poll(()=>p.evaluate(()=>{const s=DIARIO_GP421.state();return{a:s.a,b:s.b,per:s.per,ma:s.ma}})).toEqual({a:expected.a,b:expected.b,per:expected.per,ma:expected.ma});
  const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('diario-v428-ctx')));assert.deepEqual(stored['T:HOME'],old);await p.close();
 }
}));
