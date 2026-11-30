const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {withApp}=require('./helpers/app.cjs');
test('Estúdio, Academia e Editorial: desktop e mobile, tema claro/escuro e rolagem horizontal',{timeout:150000},async()=>withApp(async(browser,base)=>{
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  await p.route('https://**',r=>r.abort());
  try{
   await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden'});
   await p.evaluate(()=>{tab='estudos';ESV='estd';render()});
   const root=p.locator('.ca-root.de-editorial');await root.waitFor({state:'visible'});
   for(const theme of ['escuro','claro']){
    await p.evaluate(t=>document.documentElement.setAttribute('data-v427-tema',t),theme);
    for(const sec of ['academia','editorial','criar']){
     await root.locator('[data-cp-secao="'+sec+'"]').click();
     await root.waitFor({state:'visible'});
     const bounds=await root.evaluate(el=>({root:el.getBoundingClientRect().width,scroll:document.documentElement.scrollWidth,view:innerWidth,over:[...el.querySelectorAll('.ca-card,.ca-kpi,.ca-grid,.cp-item')].filter(e=>e.scrollWidth>e.clientWidth+2).length}));
     assert.ok(bounds.scroll<=bounds.view+1,JSON.stringify({width,theme,sec,bounds}));assert.equal(bounds.over,0,JSON.stringify({width,theme,sec,bounds}));
    }
   }
   await root.locator('[data-cp-secao="academia"]').click();await root.locator('[data-ac-trilha="tecnica"]').first().click();await root.locator('[data-ac-aula="tecnica-medias"]').click();assert.match(await root.innerText(),/Médias móveis/);
   await root.locator('[data-ac-concluir="tecnica-medias"]').click();assert.match(await root.innerText(),/Marcar como não concluída/);
   await root.locator('[data-cp-secao="editorial"]').click();await root.locator('[data-ce-planejar]').click();assert.equal(await root.locator('[data-ce-gerar]').count(),7);
   const pos=await p.evaluate(()=>{const b=document.querySelector('.de-secoes');b.scrollLeft=b.scrollWidth;const x=b.scrollLeft;window.CentralPratica._repinta();return [x,document.querySelector('.de-secoes').scrollLeft]});assert.equal(pos[0],pos[1]);
   await p.evaluate(()=>{window.DiarioIdentidadeEditorial.previewPNG('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/XioAAAAASUVORK5CYII=')});
   await p.locator('#de-png-preview').waitFor({state:'visible'});await p.locator('#de-png-preview button').first().click();assert.equal(await p.locator('#de-png-preview').count(),0);
  }finally{await p.close()}
 }
}));
