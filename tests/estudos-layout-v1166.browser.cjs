const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {withApp}=require('./helpers/app.cjs');
test('Estúdio, Academia e Editorial: desktop e mobile, tema claro/escuro e rolagem horizontal',{timeout:260000},async()=>withApp(async(browser,base)=>{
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
   await root.locator('[data-cp-secao="academia"]').click();await root.locator('[data-ac-trilha="tecnica"]').first().click();await root.locator('[data-ac-aula="tecnica-medias"]:not(.cu-pv)').click();assert.match(await root.innerText(),/Médias móveis/);
   await root.locator('.cg-cap[data-capitulo="tecnica-medias"]').waitFor({state:'visible'});assert.equal(await root.locator('.cg-cap .cg svg').count(),2);/* v1686: capítulo completo no lugar da aula curta */await root.locator('.cu-ferr summary').click();assert.equal(await root.locator('[data-ac-professor]').count(),4);assert.match(await root.locator('.cu-num').innerText(),/Capítulo 6 de 12/);
   /* v1692: cards do capítulo têm desenho e prévia próprios. */
   await root.locator('[data-cm-img="retrato"]').click();const cm=p.locator('#cm-previa');await cm.waitFor({state:'visible'});await cm.locator('img').evaluate(im=>im.decode());assert.deepEqual(await cm.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]),[1080,1350]);await cm.locator('button').first().click();const pm=p.locator('#de-png-preview');
   await root.locator('[data-ac-grafico="alta"]').click();await pm.waitFor({state:'visible'});await pm.locator('img').evaluate(im=>im.decode());assert.equal(await pm.locator('img').evaluate(im=>im.naturalWidth),1400);await pm.locator('button').first().click();
   await root.locator('[data-cm-img="carrossel"]').click();await cm.waitFor({state:'visible'});assert.equal(await cm.locator('img').count(),6);await cm.locator('button').first().click();
   await root.locator('[data-ac-concluir="tecnica-medias"]').click();assert.match(await root.innerText(),/Capítulo concluído/);
   /* v1689: o curso tem cabeçalho próprio; o Estúdio volta pela Biblioteca. v1690: o curso aberto pelo Estúdio fica em Aulas. */
   assert.equal(await p.evaluate(()=>ESV),'curso');
   await p.evaluate(()=>{ESV='estd';window.CentralPratica._estado.academia={trilha:'todos',aula:null};render()});
   await root.locator('[data-cp-secao="editorial"]').click();await root.locator('[data-ce-planejar]').click();assert.equal(await root.locator('[data-ce-gerar]').count(),7);
   const pos=await p.evaluate(()=>{const b=document.querySelector('.de-secoes');b.scrollLeft=b.scrollWidth;const x=b.scrollLeft;window.CentralPratica._repinta();return [x,document.querySelector('.de-secoes').scrollLeft]});assert.equal(pos[0],pos[1]);
   await p.evaluate(()=>{window.DiarioIdentidadeEditorial.previewPNG('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/XioAAAAASUVORK5CYII=')});
   await p.locator('#de-png-preview').waitFor({state:'visible'});await p.locator('#de-png-preview button').first().click();assert.equal(await p.locator('#de-png-preview').count(),0);
   await p.evaluate(()=>{tab='estudos';ESV='econ';window.CentralAprendizado._ui.modo='trilha';window.CentralAprendizado._ui.tema='micro-macro';render()});
   const lesson=p.locator('.ca-root.ca-tema-page');await lesson.waitFor({state:'visible'});assert.equal(await lesson.locator('.pa-bloco').count(),4);assert.equal(await lesson.locator('[data-ca-professor]').count(),4);
   await lesson.locator('[data-ca-card="story"]').click();await pm.waitFor({state:'visible'});await pm.locator('img').evaluate(im=>im.decode());assert.deepEqual(await pm.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]),[1080,1920]);await pm.locator('button').first().click();
   await lesson.locator('[data-ca-aba="quiz"]').click();assert.ok(await lesson.locator('.ca-corpo').innerText());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.evaluate(()=>{const S=window.CentralPratica._estado,now=Date.now();S.noticias=[{t:'Inflação e expectativas de juros',d:new Date(now-60000).toISOString(),tema:'macro',l:'https://example.com/noticia'}];S.agenda=[{t:'IPCA',p:'BR',em:new Date(now+3600000).toISOString(),proj:0,ant:0,imp:3}];S.panoramaPublico={coleta:new Date(now).toISOString(),ativos:[{nome:'Ibovespa',grupo:'Brasil',preco:135000,variacao:0,priceAt:new Date(now-60000).toISOString()}]};S.praticaEm=now;window.CentralAprendizado._ui.modo='pratica';tab='estudos';ESV='econ';render()});
   const mercado=p.locator('.ca-root[aria-label="Mercado na prática"]');await mercado.waitFor({state:'visible'});
   for(const [tipo,fmt,size] of [['noticia','quad',[1080,1080]],['evento','retrato',[1080,1350]],['panorama','story',[1080,1920]]]){
    await mercado.locator('[data-cp-pratica-fmt="'+fmt+'"]').click();
    await mercado.locator('[data-cp-pratica-card="'+tipo+':0"]').click();
    const modal=p.locator('#de-png-preview');await modal.waitFor({state:'visible'});await modal.locator('img').evaluate(im=>im.decode());assert.deepEqual(await modal.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]),size);await modal.locator('button').first().click();
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await p.close()}
 }
}));
