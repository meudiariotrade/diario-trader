const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {withApp}=require('./helpers/app.cjs');
test('Cards educativos: comparativo, conceitos, três proporções, preview integrado no Estúdio',{timeout:150000},async()=>withApp(async(browser,base)=>{
 const material={titulo:'Tendência de alta x tendência de baixa',resumo:'A tendência descreve a direção predominante do preço. Compare topos e fundos para compreender a estrutura.',slides:[{titulo:'Comparação',texto:'Estruturas de preço',matriz:{esq_titulo:'Alta',dir_titulo:'Baixa',linhas:[{item:'Definição',esq:'Topos e fundos ascendentes.',dir:'Topos e fundos descendentes.'},{item:'Sinais comuns',esq:'Rompimentos com continuação e fundos mais altos.',dir:'Perda de suportes e topos mais baixos.'},{item:'Exemplo',esq:'Correção seguida de retomada da alta.',dir:'Repique seguido de retomada da queda.'}]}}],conceitos:[['Tendência','Direção predominante do preço.']],observar:['Nenhum sinal garante resultado. Confirme com contexto e gestão de risco.']};
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});await p.route('https://**',r=>r.abort());
  try{
   await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden'});
   const info=await p.evaluate(m=>{const C=window.DiarioCardsEducativos;
    const out=Object.entries(C.FORMATOS).map(([f,size])=>{const cv=C.canvas(m,f),ctx=cv.getContext('2d');return {f,actual:[cv.width,cv.height],size,png:cv.toDataURL().length,pixel:[...ctx.getImageData(50,50,1,1).data]}});return {out,model:C.modelo(m),other:C.modelo({...m,slides:[]}),neutral:C.modelo({...m,slides:[{matriz:{...m.slides[0].matriz,esq_titulo:'Call',dir_titulo:'Put'}}]})}},material);
   assert.equal(info.model.tipo,'comparativo');assert.equal(info.model.colunas[0].pal[2],'up');assert.equal(info.model.colunas[1].pal[2],'down');assert.equal(info.other.tipo,'conceito');assert.equal(info.neutral.colunas[0].pal[2],'compare');
   for(const x of info.out){assert.deepEqual(x.actual,x.size);assert.ok(x.png>15000);assert.equal(x.pixel[3],255)}
   await p.evaluate(m=>{tab='estudos';ESV='estd';render();const CP=window.CentralPratica;CP._estado.material=CP._normaliza(m,{id:'teste-cards',tipo:'estudio',nivel:'ini'});CP._estado.voltar='estd';CP._estado.aba='cards';CP._repinta()},material);
   const root=p.locator('.ca-root.de-editorial.cp-mat');await root.waitFor({state:'visible'});
   assert.match(await root.innerText(),/CARDS PARA COMPARTILHAR/);
   for(const f of ['retrato','quad','story']){
    await root.locator('.ca-corpo [data-cp-png="'+f+'"]').click();
    const modal=p.locator('#de-png-preview');await modal.waitFor({state:'visible'});
    await modal.locator('img').evaluate(im=>im.decode());
    const size=await modal.locator('img').evaluate(im=>[im.naturalWidth,im.naturalHeight]);assert.deepEqual(size,info.out.find(x=>x.f===f).size);
    await modal.locator('button').first().click();assert.equal(await modal.count(),0);
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await p.close()}
 }
}));
