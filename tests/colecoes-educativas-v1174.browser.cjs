const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {withApp}=require('./helpers/app.cjs');
const C=require('../src/studies/colecoes-educativas-v1174.js');
const material={titulo:'Fibonacci e tendências',resumo:'A retração mede a devolução de um movimento anterior.',conceitos:[['Retração','Mede a devolução do impulso.'],['Projeção','Projeta uma amplitude a partir de uma terceira âncora.']],slides:[{titulo:'Retração',texto:'Marque as extremidades do impulso.'},{titulo:'Erros comuns',layout:'armadilhas',texto:'Não escolha âncoras arbitrárias.'},{titulo:'Mitos e verdades',texto:'Nenhum nível garante uma reversão.'}],quiz:[['Qual o objetivo da retração?',['Medir volume','Prever certezas','Medir devolução','Calcular dividendos','Medir inflação'],2,'Mede a devolução do impulso.']],flash:[]};
test('Coleções: conteúdo original, tipos, numeração, cinco alternativas e ausência honesta de conteúdo',()=>{
 assert.equal(C.montar(material,'aula').length,4);assert.equal(C.montar(material,'glossario').length,2);assert.equal(C.montar(material,'erros').length,1);assert.equal(C.montar(material,'mitos').length,1);
 const q=C.montar(material,'exercicios');assert.equal(q.length,2);assert.equal(q[0].material.conceitos.length,5);assert.equal(q[0].material.conceitos[4][1],'Medir inflação');assert.equal(q[1].material.resumo,'C) Medir devolução');
 assert.deepEqual(q.map(x=>[x.numero,x.total]),[[1,2],[2,2]]);assert.deepEqual(C.montar({titulo:'Vazio'},'mitos'),[]);
 assert.equal(C.crc32(new TextEncoder().encode('123456789')),0xcbf43926);
});
test('Coleções: navegação e ZIP íntegro com PNGs reais nos três formatos', {timeout:150000},async()=>withApp(async(browser,base)=>{
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},serviceWorkers:'block',acceptDownloads:true});await p.route('https://**',r=>r.abort());
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dt1174-'));
  try{
   await p.goto(base+'/?demo=1');await p.locator('#splash').waitFor({state:'hidden'});
   await p.evaluate(m=>{tab='estudos';ESV='estd';render();const CP=window.CentralPratica;CP._estado.material=CP._normaliza(m,{id:'teste-colecao',tipo:'estudio',nivel:'ini'});CP._estado.voltar='estd';CP._estado.aba='colecoes';CP._repinta()},material);
   const root=p.locator('.ca-root.de-editorial.cp-mat');await root.waitFor({state:'visible'});assert.match(await root.innerText(),/CARD 1 DE 4/);
   await root.locator('[data-cp-col-move="1"]').click();assert.match(await root.innerText(),/CARD 2 DE 4/);
   await root.locator('[data-cp-col-index="3"]').click();assert.match(await root.innerText(),/CARD 4 DE 4/);
   for(const tipo of ['glossario','erros','mitos','exercicios']){await root.locator('[data-cp-col-tipo="'+tipo+'"]').click();assert.equal(await root.locator('.cp-col-preview').count(),1)}
   for(const [fmt,size] of Object.entries({quad:[1080,1080],retrato:[1080,1350],story:[1080,1920]})){
    await root.locator('[data-cp-col-fmt="'+fmt+'"]').click();assert.deepEqual(await root.locator('.cp-col-preview').evaluate(async im=>{await im.decode();return [im.naturalWidth,im.naturalHeight]}),size);
   }
   await root.locator('[data-cp-col-move="1"]').click();assert.match(await root.innerText(),/Resposta 1/);
   await root.locator('[data-cp-col-preview]').click();let modal=p.locator('#de-png-preview');await modal.waitFor({state:'visible'});await modal.locator('button').first().click();
   await root.locator('[data-cp-col-zip]').click();await modal.waitFor({state:'visible'});assert.match(await modal.innerText(),/2 imagens PNG/);
   const download=p.waitForEvent('download');await modal.locator('button').nth(1).click();const file=await download;const zip=path.join(dir,'cards.zip');await file.saveAs(zip);
   execFileSync('unzip',['-t',zip]);const names=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n');assert.deepEqual(names,['card-01-story.png','card-02-story.png']);
   for(const name of names){const png=execFileSync('unzip',['-p',zip,name]);assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),1080);assert.equal(png.readUInt32BE(20),1920)}
   await modal.locator('button').first().click();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await p.close();fs.rmSync(dir,{recursive:true,force:true})}
 }
}));
