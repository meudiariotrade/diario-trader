const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {expect}=require('playwright/test');
const {withApp}=require('./helpers/app.cjs');
const ID='12345678-1234-4234-8234-123456789abc';
const row={id:ID,user_id:'test-video',roteiro:{tipo:'mentor-pdf-v1',mentor:{
 id:ID,title:'Circuitos na prática',summary:'Aula criada com o PDF selecionado.',
 stageNames:['Conceito','Exemplo','Erro comum','Revisão'],
 stages:['Texto sobre MM200 e contexto.','Aplicação do conceito.','Erro a evitar.','Revisão final.'],
 visuals:Array.from({length:4},(_,i)=>({title:'Etapa '+(i+1),items:['Conceito no material','Aplicação prática']})),
 roteiroVoz:{abertura:'Vamos entender o conceito.',etapas:Array(4).fill('A MM200 ajuda na leitura do contexto.')},
 questions:Array.from({length:3},()=>({q:'Qual conceito foi usado?',options:['A','B','C'],answer:0,why:'A primeira opção está no material.'}))
}}};
const um=(rate)=>withApp(async(browser,base)=>{
 const page=await browser.newPage({viewport:{width:390,height:1000}});
 await page.addInitScript(()=>{window.testNativeFetch=window.fetch.bind(window)});
 let sent;const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate});await page.addInitScript(()=>{window.LG=[];const _L=LG;addEventListener('DOMContentLoaded',()=>{const vig=setInterval(()=>{if(typeof render==='function'&&!render.__zz&&window.DIARIO_PRONTO){const r=render;render=function(){_L.push('render@'+Math.round(performance.now())+' '+(new Error().stack||'').split('\n').slice(2,6).map(x=>x.trim().slice(0,90)).join('<'));return r.apply(this,arguments)};render.__zz=1}const u=typeof SESS!=='undefined'&&SESS&&SESS.uid||null;if(u!==window.__u){_L.push('uid '+window.__u+'→'+u+'@'+Math.round(performance.now()));window.__u=u}},10)});for(const t of ['pointerdown','click','submit','invalid'])document.addEventListener(t,e=>LG.push(t+':'+(e.target.tagName||'')+(e.target.name||'')+[...e.target.attributes||[]].map(a=>a.name).join(',').slice(0,50)+'@'+Math.round(performance.now())),true)});
 await page.route('**/functions/v1/aulas',route=>{sent=route.request().postDataJSON();return route.fulfill({json:{aula:row,local:true}})});
 await page.route('**/rest/v1/aulas?**',route=>route.fulfill({json:[]}));
 await page.goto(base+'/?demo=1');await page.locator('#splash').waitFor({state:'hidden'});await page.waitForFunction(()=>window.DIARIO_PRONTO===true);/* v1306: espera o boot restaurar a sessão antes de injetar a de teste */
 await page.evaluate(()=>{
  tab='estudos';ESV='aul';SESS={uid:'test-video',at:'test',exp:Date.now()+3600000,projectUrl:location.origin};
  window.SUPA_URL=location.origin;window.SUPA_KEY='public';
  const demoFetch=window.fetch;
  window.fetch=(url,options)=>(String(url).startsWith(location.origin+'/functions/')||String(url).startsWith(location.origin+'/rest/'))?window.testNativeFetch(url,options):demoFetch(url,options);
  ntLib=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:2,getPage:async()=>({getTextContent:async()=>({items:[{str:'Um circuito e sua leitura técnica. '.repeat(20)}]}),cleanup(){}}),destroy:async()=>{}}),destroy(){}})});
  render();
 });
 await page.locator('[data-tp-aula-sub="mentor"]').click();
 await page.evaluate(()=>{
  const root=document.querySelector('.tp-voice-dict');root.open=true;
  const input=root.querySelector('[data-tp-dictionary]');
  input.value='XYZ = xis especial';
  root.querySelector('[data-tp-dict="save"]').click();
 });
 assert.equal(await page.evaluate(()=>DiarioVoz.normalizarTextoParaVoz('XYZ')),'xis especial');
 await page.locator('.tp-pdf > summary').click();
 await page.locator('[data-tp-pdf-file]').setInputFiles({name:'apostila.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nfixture')});
 await page.locator('[data-tp-pdf-theme]').fill('Circuitos');
 await page.locator('[data-tp-pdf-last]').fill('2');
 const pdf={name:'apostila.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nfixture')},campo=page.locator('[data-tp-pdf-file]');
 /* v1689: a carga inicial ainda pode trocar a tela inteira; escolhe com ela parada. Daí em diante, refazer a seção não perde o PDF. */
 await expect(async()=>{await campo.setInputFiles(pdf);await page.waitForTimeout(250);assert.equal(await campo.evaluate(i=>i.files.length),1)}).toPass({timeout:15000});
 await page.evaluate(()=>TecnicaPratica.view.refresh());
 await expect(page.locator('.tp-pdf')).toHaveAttribute('open','');
 assert.equal(await campo.evaluate(i=>i.files.length),1,'PDF escolhido continua depois de refazer a seção');
 await page.locator('[data-tp-pdf-form] button[type="submit"]').click();
 try{await expect(page.locator('[data-tp-pdf-status]')).toContainText('Aula salva',{timeout:9000})}catch(e){console.log('FALHOU',rate,JSON.stringify(await page.evaluate(()=>({lg:LG.slice(-40),uid:typeof SESS!=='undefined'&&SESS&&SESS.uid,tab,ESV,form:[...document.querySelectorAll('[data-tp-pdf-form] input')].map(i=>[i.type,i.value,i.disabled,i.validationMessage]),btn:document.querySelector('[data-tp-pdf-form]').innerText.slice(0,300),now:performance.now()}))));return}console.log('ok',rate);return;
 assert.equal(sent.paginas,'1–2');
 await page.locator('[data-tp-lesson]').click();
 await expect(page.locator('#tp-title')).toHaveText('Circuitos na prática');
 await page.locator('[data-tp-action="visual"]').click();
 await expect(page.locator('.tp-chart svg')).toBeVisible();
 await expect(page.locator('.tp-script')).toContainText('MM200');
});
(async()=>{for(const r of process.argv.slice(2).map(Number))await um(r).catch(e=>console.log('ERR',r,String(e.message).slice(0,200)))})();