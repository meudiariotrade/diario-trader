const{test}=require('node:test');const assert=require('node:assert/strict');const{expect}=require('playwright/test');const{withApp}=require('./helpers/app.cjs');
test('Terminal alterna Gráfico Pro e painéis sem sobreposição no PC e no celular',{timeout:120000},async()=>withApp(async(browser,base)=>{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 const app=p.locator('#app:not(.v503-fantasma)');
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await p.goto(base+'/?demo=1');
 await p.locator('#splash').waitFor({state:'hidden'});
 await p.locator('[data-dt393-action="menu"]').first().click();
 await p.locator('#dt394-drawer [data-dt393-route="term"]').first().click();
 const layouts=await p.evaluate(()=>JSON.stringify(TRM.TS().wss));
 for(const width of [1440,1920,390,320]){
  await p.setViewportSize({width,height:900});
  await expect(app.locator('#trgrid')).toBeVisible();
  await expect(app.locator('#v421-gp')).toBeHidden();
  await p.keyboard.press('Control+k');
  const palette=p.locator('.ti539-palette-dialog');
  await expect(palette).toBeVisible();
  const search=palette.locator('#ti539-palette-search');
  await search.fill('dados');
  await expect(palette.locator('[data-ti539-item="DQ"]')).toBeVisible();
  await search.fill('PETR4 G');
  await search.press('Enter');
  await expect(app.locator('#v421-gp')).toBeVisible();
  await expect(app.locator('#trgrid')).toBeHidden();
  await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await app.locator('.tf415-nav [data-tf415-nav="WORKSPACES"]').evaluate(button=>button.click());
  await expect(app.locator('#v421-gp')).toBeHidden();
 }
 for(const [width,height] of [[1440,900],[390,844]]){
  await p.setViewportSize({width,height});
  await p.evaluate(()=>TerminalCommandPolicy.openGraph('PETR4 G'));
  const gp=app.locator('#v421-gp');
  for(const [query,code,title] of [['monitor','MON','Monitor de Ativos'],['radar global','GLOBAL','Radar Global'],['mapa mundial','WMAP','Mapa Mundial']]){
   await p.keyboard.press('Control+k');
   const palette=p.locator('.ti539-palette-dialog');
   await palette.locator('input').fill(query);
   await palette.locator('[data-ti539-item="'+code+'"]').click();
   await expect(gp.locator('.gp-pro-main .gp-pro-command h2')).toHaveText(title);
   await expect(gp.locator('.gp-plot')).toBeHidden();
   await expect(app.locator('#trgrid')).toBeHidden();
   await expect(palette).toHaveCount(0);
   await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
  }
  const map=gp.locator('.gp-pro-command');
  const filter=map.locator('[data-g9^="mmodo|moeda"]');
  await filter.click();
  await expect(filter).toHaveClass(/ on/);
  await map.getByRole('button',{name:'Voltar ao gráfico'}).click();
  await expect(gp.locator('.gp-pro-command')).toHaveCount(0);
  await expect(gp.locator('.gp-plot')).toBeVisible();
  assert.equal(await p.evaluate(()=>DIARIO_GP421.state().a),'PETR4');
 }
 const audit=await p.evaluate(()=>{
  const failures=[];
  for(const command of Object.keys(TRM.FN).filter(TerminalCommandPolicy.allows)){
   const opened=TerminalCommandPolicy.open(command);
   const panel=document.querySelector('#v421-gp .gp-pro-command');
   if(!opened||(!TerminalCommandPolicy.graphRequest(command)&&panel?.dataset.command!==command)
     ||document.body.classList.contains('tf413-advanced'))failures.push(command);
  }
  return failures;
 });
 assert.deepEqual(audit,[]);
 assert.equal(await p.evaluate(()=>JSON.stringify(TRM.TS().wss)),layouts);
 // Os cartões não acompanham o usuário para Notícias, Agenda, Análises ou Jornal.
 await p.locator('[data-dt393-action="menu"]').first().click().then(()=>p.locator('#dt394-drawer [data-dt393-route="mercado"]').first().click());
 for(const page of ['nt','ag','lab','jr']){
  await p.evaluate(()=>{for(const id of ['v518-mov','v519-ins','v520-fa']){const n=document.createElement('details');n.id=id;document.querySelector('#app:not(.v503-fantasma) .dt395-native-mercado').append(n)}});
  await p.evaluate(page=>{MKT.tab=page;render()},page); // v549: Análises e Jornal ficam no menu Mais
  await expect(app.locator('#v518-mov,#v519-ins,#v520-fa')).toHaveCount(0);
 }
 assert.deepEqual(errors,[]);
}));
